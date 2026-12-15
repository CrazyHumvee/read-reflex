import { useEffect, useRef, useState } from 'react';
import type { Band, FunctionalTask, Passage } from '../../domain/content-types';
import type { OralReadingSample } from '../../domain/records';
import { selectAssessment } from '../../domain/scheduling/selection';
import { scoreSixtySecondSample, scoreTimedRead } from '../../domain/scoring/oral';
import { ActiveTimer } from '../../domain/timing/active-timer';
import { systemClock } from '../../domain/timing/clock';
import { beep, vibrate } from '../feedback';
import { newId } from '../ids';
import { navigate } from '../router';
import { Counter } from '../components/Counter';
import { PassageText } from '../components/PassageText';
import { ComprehensionQuestions, type ComprehensionAnswer } from './ComprehensionQuestions';
import { FunctionalTrial } from './FunctionalTrial';
import { pickHeldOut, recordFunctional } from './FunctionalExercise';
import type { ExerciseProps } from './api';

type Phase = 'intro' | 'running' | 'mark' | 'review' | 'questions' | 'observations' | 'scene' | 'exhausted';

const SAMPLE_MS = 60000;
const HELD_OUT_SCENES = 1;
const OBSERVATION_OPTIONS = ['Smooth overall', 'Frequent hesitation', 'Skipped or repeated lines', 'Visible discomfort', 'Unusual difficulty'];

export const DEFAULT_ASSESSMENT_BAND: Band = 2;

export function assessmentBandFor(api: ExerciseProps['api']): Band {
  return api.skills.passage?.assessmentBand ?? DEFAULT_ASSESSMENT_BAND;
}

export function AssessmentExercise({ api }: ExerciseProps) {
  const apiRef = useRef(api);
  apiRef.current = api;
  const band = assessmentBandFor(api);
  const formGroup = `oral-b${band}`;
  const [passage, setPassage] = useState<Passage | null>(null);
  const [remainingInGroup, setRemainingInGroup] = useState(0);
  const [phase, setPhase] = useState<Phase>('intro');
  const [errors, setErrors] = useState(0);
  const [lastWord, setLastWord] = useState<number | null>(null);
  const [durationMs, setDurationMs] = useState(0);
  const [finishedEarly, setFinishedEarly] = useState(false);
  const [interrupted, setInterrupted] = useState(false);
  const [sample, setSample] = useState<OralReadingSample | null>(null);
  const [observations, setObservations] = useState<string[]>([]);
  const [scene, setScene] = useState<FunctionalTask | null>(null);
  const [scenesDone, setScenesDone] = useState(0);
  const [, setTick] = useState(0);
  const timer = useRef(new ActiveTimer(systemClock));
  const usedScenes = useRef(new Set<string>());
  const excluded = useRef(new Set<string>());
  const seenInterruptions = useRef(api.interruptions);
  const sceneTrialId = useRef(api.newTrialId());

  const choosePassage = () => {
    const live = apiRef.current;
    const pick = selectAssessment(live.pack.passages, formGroup, live.usage, `${live.seed}:${excluded.current.size}`, excluded.current);
    setPassage(pick.item);
    setRemainingInGroup(pick.remainingInGroup);
    if (!pick.item) setPhase(live.session.mode === 'coach' ? 'exhausted' : 'scene');
  };

  useEffect(() => {
    if (apiRef.current.session.mode !== 'coach') {
      setPhase('scene');
      return;
    }
    choosePassage();
  }, []);

  useEffect(() => {
    if (phase !== 'running') return;
    const ticker = window.setInterval(() => {
      setTick((value) => value + 1);
      if (timer.current.elapsedMs() >= SAMPLE_MS) {
        timer.current.pause();
        setDurationMs(SAMPLE_MS);
        beep(apiRef.current.settings, 880, 300);
        vibrate(apiRef.current.settings, [200, 100, 200]);
        setPhase('mark');
      }
    }, 100);
    return () => window.clearInterval(ticker);
  }, [phase]);

  useEffect(() => {
    const changed = api.interruptions !== seenInterruptions.current;
    seenInterruptions.current = api.interruptions;
    if (changed && phase === 'running') {
      timer.current.pause();
      setInterrupted(true);
    }
  }, [api.interruptions]);

  useEffect(() => {
    if (phase !== 'running' || interrupted) return;
    if (api.paused) {
      timer.current.pause();
      setInterrupted(true);
    }
  }, [api.paused]);

  useEffect(() => {
    if (phase !== 'scene' || scene) return;
    if (scenesDone >= HELD_OUT_SCENES || apiRef.current.isBaseline) {
      apiRef.current.finishBlock();
      return;
    }
    const task = pickHeldOut(apiRef.current, usedScenes.current, `${apiRef.current.seed}:scene:${scenesDone}`);
    if (!task) {
      apiRef.current.finishBlock();
      return;
    }
    usedScenes.current.add(task.id);
    sceneTrialId.current = apiRef.current.newTrialId();
    setScene(task);
  }, [phase, scene, scenesDone]);

  const start = () => {
    setErrors(0);
    setLastWord(null);
    setFinishedEarly(false);
    setInterrupted(false);
    timer.current.reset();
    timer.current.start();
    setPhase('running');
  };

  const finishEarly = () => {
    timer.current.pause();
    setDurationMs(timer.current.elapsedMs());
    setFinishedEarly(true);
    if (passage) setLastWord(passage.wordCount - 1);
    setPhase('review');
  };

  const abandonInterrupted = async () => {
    if (!passage) return;
    const live = apiRef.current;
    await live.recordOral(
      {
        id: newId('oral'),
        passageId: passage.id,
        passageRevision: passage.revision,
        sampleType: 'assessment-60s',
        readNumber: 1,
        formGroup,
        band: passage.band,
        passageWordCount: passage.wordCount,
        attemptedWords: 0,
        errors: 0,
        durationMs: Math.round(timer.current.elapsedMs()),
        valid: false,
        incomplete: true,
        observations: ['Interrupted']
      },
      [{ contentId: passage.id, revision: passage.revision, pool: 'assessment' }]
    );
    excluded.current.add(passage.id);
    setInterrupted(false);
    setPhase('intro');
    choosePassage();
  };

  const attempted = lastWord === null ? 0 : lastWord + 1;
  const score = finishedEarly ? scoreTimedRead(attempted, errors, durationMs) : scoreSixtySecondSample(attempted, errors);

  const saveSample = async () => {
    if (!passage) return;
    const live = apiRef.current;
    const valid = score.valid;
    const record: Omit<OralReadingSample, 'profileId' | 'sessionId' | 'createdAt'> = {
      id: newId('oral'),
      passageId: passage.id,
      passageRevision: passage.revision,
      sampleType: finishedEarly ? 'assessment-short' : 'assessment-60s',
      readNumber: 1,
      formGroup,
      band: passage.band,
      passageWordCount: passage.wordCount,
      attemptedWords: attempted,
      errors,
      durationMs: Math.round(durationMs),
      valid,
      incomplete: false,
      wcpm: score.valid ? score.wcpm : undefined,
      accuracyPct: score.valid ? score.accuracyPct : undefined,
      observations: []
    };
    await live.recordOral(record, [{ contentId: passage.id, revision: passage.revision, pool: 'assessment' }]);
    setSample({ ...record, profileId: live.profile.id, sessionId: live.session.id, createdAt: new Date().toISOString() });
    setPhase('questions');
  };

  const saveQuestions = async (answers: ComprehensionAnswer[]) => {
    const live = apiRef.current;
    if (!passage || !sample) return;
    for (const answer of answers) {
      await live.recordTrial({
        id: live.newTrialId(),
        contentId: passage.id,
        contentRevision: passage.revision,
        pool: 'assessment',
        kind: 'scored',
        valid: true,
        assisted: answer.coachJudged,
        difficulty: { band: passage.band, formGroup },
        outcome: { type: 'comprehension', context: 'assessment', questionId: answer.question.id, answerChoiceId: answer.answerChoiceId, correct: answer.correct, coachJudged: answer.coachJudged }
      });
    }
    const updated = { ...sample, comprehensionCorrect: answers.filter((answer) => answer.correct).length, comprehensionTotal: answers.length };
    setSample(updated);
    await live.updateOral(updated);
    setPhase('observations');
  };

  const saveObservations = async () => {
    if (sample) await apiRef.current.updateOral({ ...sample, observations });
    setPhase('scene');
  };

  if (phase === 'exhausted') {
    return (
      <div className="stack grow">
        <div className="notice">
          <strong>No fresh passages left in this comparison group.</strong>
          <p className="small" style={{ margin: '6px 0 0' }}>
            Re-using a passage would make the score look better than it is, so the app will not do that. You can change the comparison level in Settings (new
            results will be charted as a separate group), or just do the scene check today.
          </p>
        </div>
        <button className="btn primary big" onClick={() => setPhase('scene')}>
          Continue to scene check
        </button>
        <button className="btn" onClick={() => navigate({ name: 'settings' })}>
          Open Settings
        </button>
      </div>
    );
  }

  if (phase === 'scene') {
    if (!scene) return <p className="muted">Loading…</p>;
    return (
      <FunctionalTrial
        key={scene.id}
        task={scene}
        paused={api.paused}
        label="New scene · check"
        onComplete={(result) => recordFunctional(apiRef.current, sceneTrialId.current, scene, result, { previouslySeen: false, warmup: false })}
        onNext={() => {
          setScene(null);
          setScenesDone((value) => value + 1);
        }}
      />
    );
  }

  if (!passage) return <p className="muted">Choosing a fresh passage…</p>;

  if (phase === 'questions') {
    return <ComprehensionQuestions questions={passage.questions} seed={api.seed} note="Informal check" onDone={(answers) => void saveQuestions(answers)} />;
  }

  if (phase === 'observations') {
    return (
      <div className="stack grow">
        <div className="card stack">
          <div className="coach-label">Coach · optional notes</div>
          <p className="small muted" style={{ margin: 0 }}>
            Tick anything you noticed. These are notes, not a diagnosis.
          </p>
          {OBSERVATION_OPTIONS.map((option) => (
            <label key={option} className="toggle-row">
              <span>{option}</span>
              <input
                type="checkbox"
                checked={observations.includes(option)}
                onChange={(event) =>
                  setObservations((previous) => (event.target.checked ? [...previous, option] : previous.filter((value) => value !== option)))
                }
              />
            </label>
          ))}
        </div>
        <button className="btn primary big" onClick={() => void saveObservations()}>
          Continue
        </button>
      </div>
    );
  }

  const elapsed = timer.current.elapsedMs();

  return (
    <div className="stack grow">
      <div className="row">
        <span className="pill accent">Fresh passage</span>
        <span className="pill">Group: band {band}</span>
        {remainingInGroup <= 3 && <span className="pill warn">{remainingInGroup} fresh left in this group</span>}
      </div>

      {phase === 'intro' && (
        <div className="card soft small stack" style={{ gap: 6 }}>
          <strong>Coach instructions</strong>
          <span>1. Tap Start the moment the first word is spoken.</span>
          <span>2. Count errors: misread, skipped, or words you had to say. Self-corrections within about 3 seconds are fine.</span>
          <span>3. At 60 seconds the app beeps. Tap the last word read.</span>
          <button className="btn ghost" onClick={() => navigate({ name: 'help' })}>
            Scoring rules
          </button>
        </div>
      )}

      {interrupted && (
        <div className="notice small">
          The one-minute read was interrupted, so it cannot be scored. This passage is now marked as used.
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn" onClick={() => void abandonInterrupted()}>
              Try a new passage
            </button>
            <button
              className="btn"
              onClick={async () => {
                await abandonInterrupted();
                setPhase('scene');
              }}
            >
              Skip to scene check
            </button>
          </div>
        </div>
      )}

      {phase === 'mark' && <div className="notice">⏱ Time! Tap the last word read.</div>}

      <PassageText
        passage={passage}
        onTapWord={phase === 'mark' || phase === 'review' ? (index) => setLastWord(index) : undefined}
        lastWordIndex={phase === 'mark' || phase === 'review' ? lastWord : null}
      />

      <div className="coach-panel">
        {phase === 'intro' && (
          <button className="btn primary big" onClick={start}>
            Start 1-minute read
          </button>
        )}
        {phase === 'running' && !interrupted && (
          <>
            <div className="row spread">
              <span className="coach-label">
                <span className="timer-dot" aria-hidden="true" /> Listening · {Math.max(0, Math.ceil((SAMPLE_MS - elapsed) / 1000))} s left
              </span>
            </div>
            <Counter label="Errors" value={errors} onChange={setErrors} />
            <button className="btn" onClick={finishEarly}>
              Finished the whole passage early
            </button>
          </>
        )}
        {phase === 'mark' && (
          <>
            <Counter label="Errors" value={errors} onChange={setErrors} />
            <button className="btn primary big" onClick={() => setPhase('review')} disabled={lastWord === null}>
              {lastWord === null ? 'Tap the last word read' : `Last word: #${lastWord + 1} — continue`}
            </button>
          </>
        )}
        {phase === 'review' && (
          <>
            <Counter label="Errors" value={errors} onChange={setErrors} max={Math.max(0, attempted)} />
            <div className="card soft small">
              {score.valid ? (
                <>
                  Words attempted: <strong>{attempted}</strong> · Correct words per minute: <strong>{score.wcpm}</strong> · Accuracy:{' '}
                  <strong>{score.accuracyPct}%</strong>
                  {finishedEarly && <div className="muted">Finished early: saved as a short read, charted separately from 60-second reads.</div>}
                </>
              ) : (
                <span>{score.reason}</span>
              )}
            </div>
            <button className="btn primary big" onClick={() => void saveSample()} disabled={!score.valid}>
              Save and ask questions
            </button>
          </>
        )}
      </div>
    </div>
  );
}
