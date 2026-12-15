import type { Band } from '../content-types';
import type { AdaptationEvent, SentenceSettings, SkillKind, SkillState, WindowEntry } from '../records';
import { DEFAULT_ADAPTATION, type AdaptationConfig } from './config';

export type WindowDecision = 'pending' | 'increase' | 'maintain' | 'decrease';

export function evaluateWindow(window: WindowEntry[], config: AdaptationConfig = DEFAULT_ADAPTATION): WindowDecision {
  if (window.length < config.windowSize) return 'pending';
  const recent = window.slice(-config.windowSize);
  const successes = recent.filter((entry) => entry.success).length;
  const unfinished = recent.filter((entry) => entry.unfinished).length;
  if (successes >= config.increaseMinSuccesses && unfinished < 2) return 'increase';
  if (successes >= config.maintainMinSuccesses) return 'maintain';
  return 'decrease';
}

export function clampBand(value: number): Band {
  return Math.min(4, Math.max(1, Math.round(value))) as Band;
}

export function stepExposure(msPerWord: number, direction: 'shorter' | 'longer', config: AdaptationConfig = DEFAULT_ADAPTATION): number {
  const factor = direction === 'shorter' ? 1 - config.exposureStepFraction : 1 + config.exposureStepFraction;
  const rounded = Math.round((msPerWord * factor) / 10) * 10;
  return Math.min(config.maxMsPerWord, Math.max(config.minMsPerWord, rounded));
}

export function createSkillState(profileId: string, skill: SkillKind, band: Band, sentence?: SentenceSettings): SkillState {
  return {
    id: `${profileId}:${skill}`,
    profileId,
    skill,
    band,
    sentence,
    window: [],
    recentUnfinished: [],
    history: [],
    manualOverride: false
  };
}

export interface AdaptResult {
  state: SkillState;
  event?: AdaptationEvent;
}

interface EventContext {
  nowIso: string;
  sessionId?: string;
}

function makeEvent(
  context: EventContext,
  change: AdaptationEvent['change'],
  variable: string,
  from: AdaptationEvent['from'],
  to: AdaptationEvent['to'],
  reason: string
): AdaptationEvent {
  return { at: context.nowIso, sessionId: context.sessionId, change, variable, from, to, reason };
}

function withEvent(state: SkillState, event: AdaptationEvent | undefined): AdaptResult {
  if (!event) return { state };
  return { state: { ...state, history: [...state.history, event] }, event };
}

export function adaptBandSkill(
  state: SkillState,
  entry: WindowEntry,
  context: EventContext,
  config: AdaptationConfig = DEFAULT_ADAPTATION
): AdaptResult {
  if (state.manualOverride) return { state };
  const window = [...state.window, entry];
  const decision = evaluateWindow(window, config);
  if (decision === 'pending') return { state: { ...state, window } };
  const successes = window.slice(-config.windowSize).filter((item) => item.success).length;
  const summary = `${successes} of ${config.windowSize} independent successes`;
  const reset: SkillState = { ...state, window: [] };
  if (decision === 'increase' && state.band < 4) {
    const band = clampBand(state.band + 1);
    return withEvent({ ...reset, band }, makeEvent(context, 'increase', 'band', state.band, band, summary));
  }
  if (decision === 'decrease' && state.band > 1) {
    const band = clampBand(state.band - 1);
    return withEvent({ ...reset, band }, makeEvent(context, 'decrease', 'band', state.band, band, summary));
  }
  return withEvent(reset, makeEvent(context, 'maintain', 'band', state.band, state.band, summary));
}

export function adaptSentenceSkill(
  state: SkillState,
  entry: WindowEntry,
  context: EventContext,
  config: AdaptationConfig = DEFAULT_ADAPTATION
): AdaptResult {
  const settings = state.sentence;
  if (!settings || state.manualOverride) return { state };

  const recentUnfinished = [...state.recentUnfinished, entry.unfinished].slice(-config.unfinishedLookback);
  const unfinishedCount = recentUnfinished.filter(Boolean).length;

  if (entry.unfinished && unfinishedCount >= config.unfinishedTrigger) {
    const msPerWord = stepExposure(settings.msPerWord, 'longer', config);
    const atCeiling = msPerWord >= config.maxMsPerWord;
    const next: SentenceSettings = atCeiling
      ? { ...settings, msPerWord, selfPaced: true, lastIncreased: undefined }
      : { ...settings, msPerWord, lastIncreased: undefined };
    const event = atCeiling
      ? makeEvent(context, 'support', 'selfPaced', false, true, 'Two "Couldn\'t finish" in the last three trials')
      : makeEvent(context, 'support', 'msPerWord', settings.msPerWord, msPerWord, 'Two "Couldn\'t finish" in the last three trials');
    return withEvent({ ...state, sentence: next, band: next.band, window: [], recentUnfinished: [] }, event);
  }

  const window = [...state.window, entry];
  const decision = evaluateWindow(window, config);
  if (decision === 'pending') return { state: { ...state, window, recentUnfinished } };

  const successes = window.slice(-config.windowSize).filter((item) => item.success).length;
  const summary = `${successes} of ${config.windowSize} first attempts correct`;
  const reset: SkillState = { ...state, window: [], recentUnfinished: [] };

  if (decision === 'increase') {
    if (settings.selfPaced) {
      const next = { ...settings, selfPaced: false };
      return withEvent({ ...reset, sentence: next }, makeEvent(context, 'increase', 'selfPaced', true, false, summary));
    }
    if (settings.band < 4) {
      const band = clampBand(settings.band + 1);
      const next: SentenceSettings = { ...settings, band, lastIncreased: 'band' };
      return withEvent({ ...reset, sentence: next, band }, makeEvent(context, 'increase', 'band', settings.band, band, summary));
    }
    if (settings.msPerWord > config.minMsPerWord) {
      const msPerWord = stepExposure(settings.msPerWord, 'shorter', config);
      const next: SentenceSettings = { ...settings, msPerWord, lastIncreased: 'exposure' };
      return withEvent({ ...reset, sentence: next }, makeEvent(context, 'increase', 'msPerWord', settings.msPerWord, msPerWord, summary));
    }
    return withEvent(reset, makeEvent(context, 'maintain', 'band', settings.band, settings.band, `${summary}; already at the top setting`));
  }

  if (decision === 'decrease') {
    if (settings.lastIncreased === 'band' && settings.band > 1) {
      const band = clampBand(settings.band - 1);
      const next: SentenceSettings = { ...settings, band, lastIncreased: undefined };
      return withEvent({ ...reset, sentence: next, band }, makeEvent(context, 'decrease', 'band', settings.band, band, summary));
    }
    if (!settings.selfPaced && settings.msPerWord < config.maxMsPerWord) {
      const msPerWord = stepExposure(settings.msPerWord, 'longer', config);
      const next: SentenceSettings = { ...settings, msPerWord, lastIncreased: undefined };
      return withEvent({ ...reset, sentence: next }, makeEvent(context, 'decrease', 'msPerWord', settings.msPerWord, msPerWord, summary));
    }
    if (settings.band > 1) {
      const band = clampBand(settings.band - 1);
      const next: SentenceSettings = { ...settings, band, lastIncreased: undefined };
      return withEvent({ ...reset, sentence: next, band }, makeEvent(context, 'decrease', 'band', settings.band, band, summary));
    }
    if (!settings.selfPaced) {
      const next: SentenceSettings = { ...settings, selfPaced: true, lastIncreased: undefined };
      return withEvent({ ...reset, sentence: next }, makeEvent(context, 'support', 'selfPaced', false, true, summary));
    }
  }

  return withEvent(reset, makeEvent(context, 'maintain', 'band', settings.band, settings.band, summary));
}

export interface CalibrationSample {
  readMs: number;
  wordCount: number;
}

export interface CalibrationResult {
  msPerWord: number;
  reliable: boolean;
}

export function calibrateMsPerWord(samples: CalibrationSample[], config: AdaptationConfig = DEFAULT_ADAPTATION): CalibrationResult {
  const perWord = samples
    .filter((sample) => sample.wordCount > 0 && sample.readMs >= 400 && sample.readMs <= 60000)
    .map((sample) => sample.readMs / sample.wordCount)
    .sort((a, b) => a - b);
  if (perWord.length < config.calibrationMinSamples) return { msPerWord: config.defaultMsPerWord, reliable: false };
  const middle = Math.floor(perWord.length / 2);
  const medianValue = perWord.length % 2 === 0 ? (perWord[middle - 1] + perWord[middle]) / 2 : perWord[middle];
  const buffered = Math.round((medianValue * config.calibrationBuffer) / 10) * 10;
  return { msPerWord: Math.min(config.maxMsPerWord, Math.max(config.minMsPerWord, buffered)), reliable: true };
}

export interface PassageEvidence {
  accuracyPct?: number;
  comprehensionCorrect: number;
  comprehensionTotal: number;
  coachComfort?: 'comfortable' | 'okay' | 'struggled';
}

export function evaluatePassageEvidence(evidence: PassageEvidence[]): WindowDecision {
  const recent = evidence.slice(-2);
  if (recent.length < 2) return 'pending';
  const struggled = recent.some(
    (item) =>
      (item.accuracyPct !== undefined && item.accuracyPct < 90) ||
      (item.comprehensionTotal > 0 && item.comprehensionCorrect / item.comprehensionTotal < 0.5) ||
      item.coachComfort === 'struggled'
  );
  if (struggled) return 'decrease';
  const strong = recent.every(
    (item) =>
      item.accuracyPct !== undefined &&
      item.accuracyPct >= 97 &&
      item.comprehensionTotal > 0 &&
      item.comprehensionCorrect / item.comprehensionTotal >= 0.66 &&
      item.coachComfort !== 'okay'
  );
  return strong ? 'increase' : 'maintain';
}

export function applyPassageDecision(state: SkillState, decision: WindowDecision, context: EventContext): AdaptResult {
  if (state.manualOverride || decision === 'pending' || decision === 'maintain') return { state };
  const band = clampBand(state.band + (decision === 'increase' ? 1 : -1));
  if (band === state.band) return { state };
  return withEvent(
    { ...state, band },
    makeEvent(context, decision, 'band', state.band, band, 'Accuracy, comprehension and coach comfort over the last two passages')
  );
}

export function applyOverride(state: SkillState, changes: { band?: Band; msPerWord?: number; selfPaced?: boolean }, context: EventContext): SkillState {
  let next: SkillState = { ...state, manualOverride: true, window: [], recentUnfinished: [] };
  const events: AdaptationEvent[] = [];
  if (changes.band !== undefined && changes.band !== state.band) {
    events.push(makeEvent(context, 'override', 'band', state.band, changes.band, 'Coach override'));
    next = { ...next, band: changes.band, sentence: next.sentence ? { ...next.sentence, band: changes.band } : undefined };
  }
  if (next.sentence && changes.msPerWord !== undefined && changes.msPerWord !== next.sentence.msPerWord) {
    events.push(makeEvent(context, 'override', 'msPerWord', next.sentence.msPerWord, changes.msPerWord, 'Coach override'));
    next = { ...next, sentence: { ...next.sentence, msPerWord: changes.msPerWord } };
  }
  if (next.sentence && changes.selfPaced !== undefined && changes.selfPaced !== next.sentence.selfPaced) {
    events.push(makeEvent(context, 'override', 'selfPaced', next.sentence.selfPaced, changes.selfPaced, 'Coach override'));
    next = { ...next, sentence: { ...next.sentence, selfPaced: changes.selfPaced } };
  }
  if (events.length === 0) events.push(makeEvent(context, 'override', 'auto', true, false, 'Coach paused automatic adjustment'));
  return { ...next, history: [...state.history, ...events] };
}

export function restoreAutomatic(state: SkillState, context: EventContext): SkillState {
  if (!state.manualOverride) return state;
  return {
    ...state,
    manualOverride: false,
    window: [],
    recentUnfinished: [],
    history: [...state.history, makeEvent(context, 'auto-restored', 'auto', false, true, 'Coach restored automatic adjustment')]
  };
}
