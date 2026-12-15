import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Band, SentenceItem } from '../../domain/content-types';
import type { SentenceSettings, SkillState } from '../../domain/records';
import { adaptSentenceSkill, createSkillState } from '../../domain/adaptation/adapt';
import { DEFAULT_ADAPTATION } from '../../domain/adaptation/config';
import { orderChoices } from '../../domain/scheduling/choices';
import { selectContent, warmupBand } from '../../domain/scheduling/selection';
import { isExposureWithinTolerance, planExposure } from '../../domain/timing/exposure';
import { nowIso } from '../ids';
import { Choices } from '../components/Choices';
import type { ExerciseProps } from './api';

type Phase = 'ready' | 'presenting' | 'question' | 'feedback' | 'retry-read' | 'retry-question' | 'retry-feedback';

const CALIBRATION_ITEMS = 10;

const DEMO_SENTENCE: SentenceItem = {
  id: 'demo-sentence',
  revision: 1,
  band: 1,
  pool: 'practice',
  topic: 'demo',
  locale: 'en-CA',
  source: 'original',
  kind: 'sentence',
  text: 'Press the green button to start the race.',
  wordCount: 8,
  question: {
    id: 'demo-sentence-q1',
    prompt: 'How do you start the race?',
    choices: [
      { id: 'a', text: 'Press the green button' },
      { id: 'b', text: 'Press the red button' },
      { id: 'c', text: 'Wait for a countdown' },
      { id: 'd', text: 'Tap the screen twice' }
    ],
    correctChoiceId: 'a',
    explanation: 'The sentence says the green button starts the race.',
    type: 'instruction'
  }
};

function defaultSettings(): SentenceSettings {
  return { band: 1, msPerWord: DEFAULT_ADAPTATION.defaultMsPerWord, selfPaced: false };
}

export function SentenceExercise({ api }: ExerciseProps) {
  const apiRef = useRef(api);
  apiRef.current = api;
  const [item, setItem] = useState<SentenceItem | null>(null);
  const [isDemo, setIsDemo] = useState(() => api.demoNeeded('sentence') && !api.isBaseline);
  const [phase, setPhase] = useState<Phase>('ready');
  const [answer, setAnswer] = useState<string | undefined>();
  const [retryAnswer, setRetryAnswer] = useState<string | undefined>();
  const [unfinished, setUnfinished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exhausted, setExhausted] = useState(false);
  const usedIds = useRef(new Set<string>());
  const counter = useRef(0);
  const scoredCount = useRef(0);
  const trialId = useRef(api.newTrialId());
  const shownAt = useRef<number | null>(null);
  const hiddenAt = useRef<number | null>(null);
  const tapAt = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const seenInterruptions = useRef(api.interruptions);

  const calibration = api.isBaseline;
  const settings = calibration ? defaultSettings() : (api.skills.sentence?.sentence ?? defaultSettings());
  const forcedUntimed = api.settings.untimedSentences;

  const exposure = useMemo(() => {
    if (!item) return { timed: false, plannedMs: 0 };
    if (calibration) return { timed: false, plannedMs: 0 };
    return planExposure(item.wordCount, settings.msPerWord, settings.selfPaced || forcedUntimed);
  }, [item, calibration, settings.msPerWord, settings.selfPaced, forcedUntimed]);

  const pickNext = useCallback(() => {
    const current = apiRef.current;
    const skillSettings = current.skills.sentence?.sentence ?? defaultSettings();
    let band: Band = skillSettings.band;
    if (current.isBaseline) band = counter.current < 5 ? 1 : 2;
    else if (current.warmup && scoredCount.current < DEFAULT_ADAPTATION.warmupTrials) band = warmupBand(band);
    counter.current += 1;
    const picked = selectContent(current.pack.sentences, {
      band,
      pool: 'practice',
      usage: current.usage,
      exclude: usedIds.current,
      count: 1,
      seed: `${current.seed}:${counter.current}`
    })[0];
    if (!picked) {
      setExhausted(true);
      return;
    }
    usedIds.current.add(picked.item.id);
    trialId.current = current.newTrialId();
    shownAt.current = null;
    hiddenAt.current = null;
    tapAt.current = null;
    setAnswer(undefined);
    setRetryAnswer(undefined);
    setUnfinished(false);
    setItem(picked.item);
    setPhase('ready');
  }, []);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (isDemo) {
      setItem(DEMO_SENTENCE);
      return;
    }
    pickNext();
  }, []);

  useEffect(() => {
    if (exhausted) apiRef.current.finishBlock();
  }, [exhausted]);

  const recordInvalid = useCallback(async () => {
    const current = apiRef.current;
    if (!item || isDemo) return;
    await current.recordTrial({
      id: trialId.current,
      contentId: item.id,
      contentRevision: item.revision,
      pool: 'practice',
      kind: 'scored',
      valid: false,
      invalidReason: 'interrupted',
      assisted: false,
      difficulty: { band: item.band, msPerWord: settings.msPerWord },
      outcome: { type: 'sentence', timed: exposure.timed, calibration, wordCount: item.wordCount, band: item.band, correct: false, unfinished: false },
      seen: [{ contentId: item.id, revision: item.revision, pool: 'practice' }]
    });
  }, [item, isDemo, settings.msPerWord, exposure.timed, calibration]);

  useEffect(() => {
    const interrupted = api.interruptions !== seenInterruptions.current || api.paused;
    seenInterruptions.current = api.interruptions;
    if (!interrupted || phase !== 'presenting') return;
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    void recordInvalid().then(() => {
      if (isDemo) setPhase('ready');
      else pickNext();
    });
  }, [api.interruptions, api.paused]);

  useLayoutEffect(() => {
    if (phase !== 'presenting') return;
    const frame = requestAnimationFrame((timestamp) => {
      shownAt.current = timestamp;
      if (exposure.timed) {
        timeoutRef.current = window.setTimeout(() => setPhase('question'), exposure.plannedMs);
      }
    });
    return () => {
      cancelAnimationFrame(frame);
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
  }, [phase, exposure.timed, exposure.plannedMs]);

  useLayoutEffect(() => {
    if (phase !== 'question' || hiddenAt.current !== null) return;
    const frame = requestAnimationFrame((timestamp) => {
      hiddenAt.current = timestamp;
    });
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  const choices = useMemo(() => (item ? orderChoices(item.question, trialId.current) : []), [item]);

  const finishFirstAttempt = async (choiceId: string | undefined, couldNotFinish: boolean) => {
    if (!item || busy) return;
    setBusy(true);
    const current = apiRef.current;
    const correct = !couldNotFinish && choiceId === item.question.correctChoiceId;
    setAnswer(choiceId);
    setUnfinished(couldNotFinish);
    if (!isDemo) {
      const observedExposureMs =
        exposure.timed && shownAt.current !== null && hiddenAt.current !== null ? Math.round(hiddenAt.current - shownAt.current) : undefined;
      const selfPacedReadMs = !exposure.timed && shownAt.current !== null && tapAt.current !== null ? Math.round(tapAt.current - shownAt.current) : undefined;
      const timingValid = !exposure.timed || (observedExposureMs !== undefined && isExposureWithinTolerance(exposure.plannedMs, observedExposureMs));
      const isWarmup = current.warmup && !calibration && scoredCount.current < DEFAULT_ADAPTATION.warmupTrials;
      scoredCount.current += 1;
      const kind = isWarmup ? 'warmup' : 'scored';
      let skill: SkillState | undefined;
      if (kind === 'scored' && timingValid && !calibration) {
        const base = current.skills.sentence ?? createSkillState(current.profile.id, 'sentence', 1, defaultSettings());
        skill = adaptSentenceSkill(
          base,
          { trialId: trialId.current, success: correct, unfinished: couldNotFinish },
          { nowIso: nowIso(), sessionId: current.session.id }
        ).state;
      }
      await current.recordTrial({
        id: trialId.current,
        contentId: item.id,
        contentRevision: item.revision,
        pool: 'practice',
        kind,
        valid: timingValid,
        invalidReason: timingValid ? undefined : 'timing-out-of-tolerance',
        assisted: current.settings.untimedSentences,
        difficulty: { band: item.band, msPerWord: settings.msPerWord, selfPaced: !exposure.timed },
        outcome: {
          type: 'sentence',
          timed: exposure.timed,
          calibration,
          plannedExposureMs: exposure.timed ? exposure.plannedMs : undefined,
          observedExposureMs,
          selfPacedReadMs,
          wordCount: item.wordCount,
          band: item.band,
          msPerWord: settings.msPerWord,
          answerChoiceId: choiceId,
          correct,
          unfinished: couldNotFinish
        },
        seen: [{ contentId: item.id, revision: item.revision, pool: 'practice' }],
        skill
      });
    }
    setBusy(false);
    setPhase('feedback');
  };

  const finishRetry = async (choiceId: string) => {
    if (!item || busy) return;
    setBusy(true);
    setRetryAnswer(choiceId);
    if (!isDemo) {
      await apiRef.current.recordTrial({
        id: apiRef.current.newTrialId(),
        contentId: item.id,
        contentRevision: item.revision,
        pool: 'practice',
        kind: 'retry',
        retryOf: trialId.current,
        valid: true,
        assisted: true,
        difficulty: { band: item.band },
        outcome: { type: 'sentence', timed: false, calibration, wordCount: item.wordCount, band: item.band, answerChoiceId: choiceId, correct: choiceId === item.question.correctChoiceId, unfinished: false }
      });
    }
    setBusy(false);
    setPhase('retry-feedback');
  };

  const goNext = () => {
    const current = apiRef.current;
    if (isDemo) {
      setIsDemo(false);
      void current.markDemoSeen('sentence');
      pickNext();
      return;
    }
    if (calibration && counter.current >= CALIBRATION_ITEMS) {
      current.finishBlock();
      return;
    }
    if (current.budgetReached()) {
      current.finishBlock();
      return;
    }
    pickNext();
  };

  if (!item) return <p className="muted">Preparing sentences…</p>;

  const correctFirst = answer === item.question.correctChoiceId && !unfinished;
  const modeLabel = calibration ? 'Untimed: tap when you have read it' : exposure.timed ? `Shown for ${(exposure.plannedMs / 1000).toFixed(1)} s` : 'Untimed';

  return (
    <div className="stack grow">
      <div className="row">
        {isDemo && <span className="pill accent">Practice example · not scored</span>}
        <span className="pill">{modeLabel}</span>
      </div>

      {phase === 'ready' && (
        <>
          <div className="stimulus sentence muted">Ready?</div>
          {isDemo && (
            <p className="muted small">
              {calibration || !exposure.timed
                ? 'A sentence appears. Read it, tap Done, then answer a question about it.'
                : 'A sentence appears for a few seconds, then disappears. Then answer a question about what it said. No time limit on answering.'}
            </p>
          )}
          <div className="coach-panel">
            <button className="btn primary big" onClick={() => setPhase('presenting')}>
              Show sentence
            </button>
          </div>
        </>
      )}

      {phase === 'presenting' && (
        <>
          <div className="stimulus sentence" aria-live="assertive">
            {item.text}
          </div>
          {!exposure.timed && (
            <div className="coach-panel">
              <button
                className="btn primary big"
                onClick={() => {
                  tapAt.current = performance.now();
                  setPhase('question');
                }}
              >
                Done reading
              </button>
            </div>
          )}
        </>
      )}

      {phase === 'question' && (
        <>
          <div className="card">
            <h2 style={{ margin: 0 }}>{item.question.prompt}</h2>
          </div>
          <Choices choices={choices} onSelect={(choiceId) => void finishFirstAttempt(choiceId, false)} disabled={busy} />
          {exposure.timed && (
            <button className="btn ghost" onClick={() => void finishFirstAttempt(undefined, true)} disabled={busy}>
              Couldn&rsquo;t finish reading
            </button>
          )}
        </>
      )}

      {(phase === 'feedback' || phase === 'retry-feedback') && (
        <>
          <div className="stimulus sentence">{item.text}</div>
          <div className="card stack" style={{ gap: 8 }}>
            <strong>{item.question.prompt}</strong>
            <Choices
              choices={choices}
              onSelect={() => undefined}
              selectedId={phase === 'retry-feedback' ? retryAnswer : answer}
              correctId={item.question.correctChoiceId}
              reveal
              disabled
            />
          </div>
          <div className={`feedback ${correctFirst ? 'good' : 'retry'}`} role="status">
            <div className="label">
              {phase === 'retry-feedback'
                ? retryAnswer === item.question.correctChoiceId
                  ? '✓ Got it on the reread'
                  : '→ Answer shown above'
                : correctFirst
                  ? '✓ Correct'
                  : unfinished
                    ? '→ No problem. Read it again without the timer.'
                    : '→ Not quite'}
            </div>
            <p className="muted small" style={{ margin: '6px 0 0' }}>
              {item.question.explanation}
            </p>
          </div>
          <div className="coach-panel">
            {phase === 'feedback' && !correctFirst && (
              <button className="btn" onClick={() => setPhase('retry-read')}>
                Read again (untimed)
              </button>
            )}
            <button className="btn primary big" onClick={goNext}>
              Next
            </button>
          </div>
        </>
      )}

      {phase === 'retry-read' && (
        <>
          <span className="pill">Untimed reread · not scored</span>
          <div className="stimulus sentence">{item.text}</div>
          <div className="coach-panel">
            <button className="btn primary big" onClick={() => setPhase('retry-question')}>
              Done reading
            </button>
          </div>
        </>
      )}

      {phase === 'retry-question' && (
        <>
          <div className="card">
            <h2 style={{ margin: 0 }}>{item.question.prompt}</h2>
          </div>
          <Choices choices={choices} onSelect={(choiceId) => void finishRetry(choiceId)} disabled={busy} />
        </>
      )}
    </div>
  );
}
