import { describe, expect, it } from 'vitest';
import {
  adaptBandSkill,
  adaptSentenceSkill,
  applyOverride,
  calibrateMsPerWord,
  createSkillState,
  evaluatePassageEvidence,
  evaluateWindow,
  restoreAutomatic
} from '../src/domain/adaptation/adapt';
import { conservativeLevels, pickInitialLevels } from '../src/domain/adaptation/baseline';
import type { SkillState, WindowEntry } from '../src/domain/records';

const context = { nowIso: '2026-12-15T10:00:00Z', sessionId: 's1' };

function entries(successes: number, total = 10, unfinished = 0): WindowEntry[] {
  return Array.from({ length: total }, (_, index) => ({
    trialId: `t${index}`,
    success: index < successes,
    unfinished: index >= total - unfinished
  }));
}

function feed(state: SkillState, list: WindowEntry[], adapt: typeof adaptBandSkill) {
  let current = state;
  const events = [];
  for (const entry of list) {
    const result = adapt(current, entry, context);
    current = result.state;
    if (result.event) events.push(result.event);
  }
  return { state: current, events };
}

describe('evaluateWindow', () => {
  it('waits for 10 eligible attempts', () => {
    expect(evaluateWindow(entries(9, 9))).toBe('pending');
  });
  it('advances on 9/10, maintains on 7-8/10, reduces on 6/10', () => {
    expect(evaluateWindow(entries(9))).toBe('increase');
    expect(evaluateWindow(entries(10))).toBe('increase');
    expect(evaluateWindow(entries(8))).toBe('maintain');
    expect(evaluateWindow(entries(7))).toBe('maintain');
    expect(evaluateWindow(entries(6))).toBe('decrease');
  });
  it('does not advance with repeated unfinished trials', () => {
    const list = entries(10).map((entry, index) => ({ ...entry, unfinished: index < 2 }));
    expect(evaluateWindow(list)).toBe('maintain');
  });
});

describe('band skills', () => {
  it('advances one band on 9/10 and resets the window', () => {
    const { state, events } = feed(createSkillState('p', 'functional', 1), entries(9), adaptBandSkill);
    expect(state.band).toBe(2);
    expect(state.window).toHaveLength(0);
    expect(events).toHaveLength(1);
    expect(events[0].change).toBe('increase');
  });
  it('reduces on 6/10 but never below band 1', () => {
    expect(feed(createSkillState('p', 'functional', 3), entries(6), adaptBandSkill).state.band).toBe(2);
    expect(feed(createSkillState('p', 'functional', 1), entries(2), adaptBandSkill).state.band).toBe(1);
  });
  it('keeps history across windows', () => {
    const first = feed(createSkillState('p', 'recognition', 1), entries(10), adaptBandSkill);
    const second = feed(first.state, entries(10), adaptBandSkill);
    expect(second.state.band).toBe(3);
    expect(second.state.history).toHaveLength(2);
  });
  it('does not adapt under a coach override until restored', () => {
    const overridden = applyOverride(createSkillState('p', 'functional', 1), { band: 2 }, context);
    expect(overridden.band).toBe(2);
    expect(feed(overridden, entries(10), adaptBandSkill).state.band).toBe(2);
    const restored = restoreAutomatic(overridden, context);
    expect(feed(restored, entries(10), adaptBandSkill).state.band).toBe(3);
    expect(restored.history.map((event) => event.change)).toEqual(['override', 'auto-restored']);
  });
});

describe('sentence skill', () => {
  const sentenceState = (band: 1 | 2 | 3 | 4, msPerWord = 800, selfPaced = false) =>
    createSkillState('p', 'sentence', band, { band, msPerWord, selfPaced });

  it('raises complexity before shortening exposure', () => {
    const { state } = feed(sentenceState(1), entries(9), adaptSentenceSkill);
    expect(state.sentence).toMatchObject({ band: 2, msPerWord: 800, lastIncreased: 'band' });
  });

  it('shortens exposure by about 10% only at the top band', () => {
    const { state } = feed(sentenceState(4), entries(10), adaptSentenceSkill);
    expect(state.sentence).toMatchObject({ band: 4, msPerWord: 720, lastIncreased: 'exposure' });
  });

  it('changes only one variable per adaptation', () => {
    const { events } = feed(sentenceState(2), entries(10), adaptSentenceSkill);
    expect(events).toHaveLength(1);
  });

  it('reverts a band increase first when struggling', () => {
    const raised = feed(sentenceState(1), entries(10), adaptSentenceSkill).state;
    const lowered = feed(raised, entries(5), adaptSentenceSkill).state;
    expect(lowered.sentence).toMatchObject({ band: 1, msPerWord: 800 });
  });

  it('otherwise gives more exposure time when struggling', () => {
    const { state } = feed(sentenceState(2), entries(6), adaptSentenceSkill);
    expect(state.sentence).toMatchObject({ band: 2, msPerWord: 880 });
  });

  it('adds time immediately after two "Couldn\'t finish" in three trials', () => {
    const list: WindowEntry[] = [
      { trialId: 'a', success: false, unfinished: true },
      { trialId: 'b', success: true, unfinished: false },
      { trialId: 'c', success: false, unfinished: true }
    ];
    const { state, events } = feed(sentenceState(2), list, adaptSentenceSkill);
    expect(state.sentence?.msPerWord).toBe(880);
    expect(events[0].change).toBe('support');
    expect(state.window).toHaveLength(0);
  });

  it('falls back to self-paced at the exposure ceiling', () => {
    const list: WindowEntry[] = [
      { trialId: 'a', success: false, unfinished: true },
      { trialId: 'b', success: false, unfinished: true }
    ];
    const { state } = feed(sentenceState(1, 1950), list, adaptSentenceSkill);
    expect(state.sentence?.selfPaced).toBe(true);
  });

  it('returns from self-paced to timed after 9/10', () => {
    const { state } = feed(sentenceState(1, 900, true), entries(9), adaptSentenceSkill);
    expect(state.sentence).toMatchObject({ selfPaced: false, band: 1 });
  });
});

describe('calibration', () => {
  it('uses a buffered median per word', () => {
    const samples = [
      { readMs: 3500, wordCount: 7 },
      { readMs: 4200, wordCount: 7 },
      { readMs: 2800, wordCount: 7 },
      { readMs: 4900, wordCount: 7 },
      { readMs: 3500, wordCount: 7 }
    ];
    expect(calibrateMsPerWord(samples)).toEqual({ msPerWord: 650, reliable: true });
  });
  it('falls back to the default with too few usable samples', () => {
    expect(calibrateMsPerWord([{ readMs: 100, wordCount: 5 }, { readMs: 2000, wordCount: 5 }])).toEqual({ msPerWord: 850, reliable: false });
  });
});

describe('baseline', () => {
  it('uses conservative levels when skipped', () => {
    expect(conservativeLevels()).toMatchObject({ recognitionBand: 1, functionalBand: 1, passageBand: 1, sentence: { msPerWord: 850 } });
  });

  it('starts untimed when untimed comprehension is weak', () => {
    const levels = pickInitialLevels({
      recognition: [],
      sentences: Array.from({ length: 6 }, (_, index) => ({ readMs: 3000, wordCount: 6, correct: index < 2 })),
      functional: [],
      oral: undefined
    });
    expect(levels.sentence.selfPaced).toBe(true);
    expect(levels.notes.length).toBeGreaterThan(0);
  });

  it('places strong readers higher', () => {
    const levels = pickInitialLevels({
      recognition: [
        ...Array.from({ length: 4 }, () => ({ band: 3 as const, rating: 'smooth' as const })),
        ...Array.from({ length: 4 }, () => ({ band: 2 as const, rating: 'smooth' as const }))
      ],
      sentences: Array.from({ length: 8 }, () => ({ readMs: 2400, wordCount: 6, correct: true })),
      functional: Array.from({ length: 5 }, () => ({ independentSuccess: true })),
      oral: { accuracyPct: 98, comprehensionCorrect: 3, comprehensionTotal: 3 }
    });
    expect(levels).toMatchObject({ recognitionBand: 3, functionalBand: 2, passageBand: 3, sentence: { band: 2, selfPaced: false } });
  });
});

describe('passage evidence', () => {
  it('stays put with sparse evidence', () => {
    expect(evaluatePassageEvidence([{ accuracyPct: 99, comprehensionCorrect: 3, comprehensionTotal: 3 }])).toBe('pending');
  });
  it('steps down after a struggle and up after two strong reads', () => {
    const strong = { accuracyPct: 98, comprehensionCorrect: 3, comprehensionTotal: 3 };
    expect(evaluatePassageEvidence([strong, strong])).toBe('increase');
    expect(evaluatePassageEvidence([strong, { ...strong, accuracyPct: 88 }])).toBe('decrease');
    expect(evaluatePassageEvidence([strong, { ...strong, accuracyPct: 95 }])).toBe('maintain');
  });
});
