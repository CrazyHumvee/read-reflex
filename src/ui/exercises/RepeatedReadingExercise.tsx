import { useEffect, useRef, useState } from 'react';
import type { Passage } from '../../domain/content-types';
import type { PassageEvidenceRecord, SkillState } from '../../domain/records';
import { applyPassageDecision, createSkillState, evaluatePassageEvidence } from '../../domain/adaptation/adapt';
import { selectContent } from '../../domain/scheduling/selection';
import { practiceGain, scoreTimedRead } from '../../domain/scoring/oral';
import { ActiveTimer } from '../../domain/timing/active-timer';
import { systemClock } from '../../domain/timing/clock';
import { formatDuration } from '../../domain/timing/dates';
import { newId, nowIso } from '../ids';
import { Counter } from '../components/Counter';
import { PassageText } from '../components/PassageText';
import { ComprehensionQuestions, type ComprehensionAnswer } from './ComprehensionQuestions';
import type { ExerciseProps } from './api';

type Step = 'read' | 'feedback' | 'questions' | 'comfort';
type TimerState = 'idle' | 'running' | 'review';

interface ReadResult {
  readNumber: number;
  wcpm?: number;
  accuracyPct?: number;
  incomplete: boolean;
  sampleId: string;
}

const MAX_READS = 3;
const THIRD_READ_MIN_REMAINING_MS = 150000;

export function RepeatedReadingExercise({ api }: ExerciseProps) {
  const apiRef = useRef(api);
  apiRef.current = api;
  const [passage, setPassage] = useState<Passage | null>(null);
  const [step, setStep] = useState<Step>('read');
  const [readNumber, setReadNumber] = useState(1);
  const [timerState, setTimerState] = useState<TimerState>('idle');
  const [errors, setErrors] = useState(0);
  const [incomplete, setIncomplete] = useState(false);
  const [lastWord, setLastWord] = useState<number | null>(null);
  const [durationMs, setDurationMs] = useState(0);
  const [reads, setReads] = useState<ReadResult[]>([]);
  const [answers, setAnswers] = useState<ComprehensionAnswer[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef(new ActiveTimer(systemClock));
  const seenInterruptions = useRef(api.interruptions);

  useEffect(() => {
    const live = apiRef.current;
    const band = live.skills.passage?.band ?? 1;
    const picked = selectContent(live.pack.passages, { band, pool: 'practice', usage: live.usage, count: 1, seed: live.seed })[0];
    if (!picked) {
      live.finishBlock();
      return;
    }
    setPassage(picked.item);
  }, []);

  useEffect(() => {
    const interrupted = api.interruptions !== seenInterruptions.current;
    seenInterruptions.current = api.interruptions;
    if (interrupted && timerState === 'running') {
      timer.current.reset();
      setTimerState('idle');
      setNotice('Timing was interrupted, so this read was not timed. Start the read again when ready.');
    }
  }, [api.interruptions]);

  useEffect(() => {
    if (timerState !== 'running') return;
    if (api.paused) timer.current.pause();
    else timer.current.start();
  }, [api.paused, timerState]);

  if (!passage) return <p className="muted">Choosing a passage…</p>;

  const startRead = () => {
    setNotice(null);
    setErrors(0);
    setIncomplete(false);
    setLastWord(null);
    timer.current.reset();
    timer.current.start();
    setTimerState('running');
  };

  const stopRead = () => {
    timer.current.pause();
    setDurationMs(timer.current.elapsedMs());
    setTimerState('review');
  };

  const attemptedWords = incomplete ? (lastWord === null ? 0 : lastWord + 1) : passage.wordCount;
  const reviewScore = scoreTimedRead(Math.max(1, attemptedWords), Math.min(errors, Math.max(1, attemptedWords)), durationMs);

  const saveRead = async () => {
    if (busy) return;
    setBusy(true);
    const live = apiRef.current;
    const score = scoreTimedRead(attemptedWords, errors, durationMs);
    const sampleId = newId('oral');
    const valid = score.valid && !incomplete;
    await live.recordOral(
      {
        id: sampleId,
        passageId: passage.id,
        passageRevision: passage.revision,
        sampleType: 'practice-read',
        readNumber,
        band: passage.band,
        passageWordCount: passage.wordCount,
        attemptedWords,
        errors,
        durationMs: Math.round(durationMs),
        valid,
        incomplete,
        wcpm: valid && score.valid ? score.wcpm : undefined,
        accuracyPct: score.valid ? score.accuracyPct : undefined,
        observations: []
      },
      readNumber === 1 ? [{ contentId: passage.id, revision: passage.revision, pool: 'practice' }] : []
    );
    setReads((previous) => [
      ...previous,
      { readNumber, wcpm: valid && score.valid ? score.wcpm : undefined, accuracyPct: score.valid ? score.accuracyPct : undefined, incomplete, sampleId }
    ]);
    setTimerState('idle');
    setBusy(false);
    setStep('feedback');
  };

  const skipTiming = async () => {
    setReads((previous) => [...previous, { readNumber, incomplete: true, sampleId: '' }]);
    if (readNumber === 1) await apiRef.current.markSeen([{ contentId: passage.id, revision: passage.revision, pool: 'practice' }]);
    setStep('feedback');
  };

  const saveQuestions = async (result: ComprehensionAnswer[]) => {
    setAnswers(result);
    const live = apiRef.current;
    for (const answer of result) {
      await live.recordTrial({
        id: live.newTrialId(),
        contentId: passage.id,
        contentRevision: passage.revision,
        pool: 'practice',
        kind: 'scored',
        valid: true,
        assisted: answer.coachJudged,
        difficulty: { band: passage.band },
        outcome: {
          type: 'comprehension',
          context: 'repeated-reading',
          questionId: answer.question.id,
          answerChoiceId: answer.answerChoiceId,
          correct: answer.correct,
          coachJudged: answer.coachJudged
        }
      });
    }
    setStep('comfort');
  };

  const finish = async (comfort: PassageEvidenceRecord['coachComfort']) => {
    const live = apiRef.current;
    const firstRead = reads.find((read) => read.readNumber === 1);
    const evidence: PassageEvidenceRecord = {
      passageId: passage.id,
      accuracyPct: firstRead?.accuracyPct,
      comprehensionCorrect: answers.filter((answer) => answer.correct).length,
      comprehensionTotal: answers.length,
      coachComfort: comfort
    };
    const base: SkillState = live.skills.passage ?? createSkillState(live.profile.id, 'passage', 1);
    const history = [...(base.passageEvidence ?? []), evidence].slice(-6);
    const decision = evaluatePassageEvidence(history.filter((item) => item.passageId !== undefined));
    const adapted = applyPassageDecision({ ...base, passageEvidence: history }, decision, { nowIso: nowIso(), sessionId: live.session.id });
    const nextState = adapted.event ? { ...adapted.state, passageEvidence: [] } : adapted.state;
    await live.saveSkill(nextState);
    live.finishBlock();
  };

  const first = reads.find((read) => read.readNumber === 1);
  const latest = reads[reads.length - 1];
  const gain = reads.length > 1 ? practiceGain(first?.wcpm, latest?.wcpm) : null;
  const canReadAgain = readNumber < MAX_READS && (readNumber < 2 || api.remainingMs() > THIRD_READ_MIN_REMAINING_MS);

  if (step === 'questions') {
    return <ComprehensionQuestions questions={passage.questions} seed={api.seed} onDone={(result) => void saveQuestions(result)} />;
  }

  if (step === 'comfort') {
    return (
      <div className="stack grow" style={{ justifyContent: 'center' }}>
        <div className="card stack">
          <div className="coach-label">Coach</div>
          <h2 style={{ margin: 0 }}>How did this passage feel for the reader?</h2>
          <p className="muted small" style={{ margin: 0 }}>
            Used with accuracy and answers to choose the next passage level.
          </p>
        </div>
        <button className="btn big" onClick={() => void finish('comfortable')}>
          Comfortable
        </button>
        <button className="btn big" onClick={() => void finish('okay')}>
          Okay — some effort
        </button>
        <button className="btn big" onClick={() => void finish('struggled')}>
          Struggled
        </button>
      </div>
    );
  }

  if (step === 'feedback') {
    return (
      <div className="stack grow">
        <div className="card stack">
          <div className="coach-label">Coach · after read {readNumber}</div>
          {readNumber === 1 ? (
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              <li>Point out any tricky words and say them clearly.</li>
              <li>Read one or two sentences aloud with natural phrasing and pauses at punctuation.</li>
              <li>Let the reader repeat any sentence that was hard.</li>
            </ul>
          ) : (
            <p style={{ margin: 0 }}>Mention one thing that went better and one thing to watch for. Keep it short.</p>
          )}
          {latest?.wcpm !== undefined && (
            <p className="small muted" style={{ margin: 0 }}>
              This read: {Math.round(latest.wcpm)} correct words per minute, {latest.accuracyPct}% accurate.
              {gain !== null && ` Practice gain since read 1: ${gain > 0 ? '+' : ''}${Math.round(gain)}.`}
            </p>
          )}
          {gain !== null && <p className="small muted" style={{ margin: 0 }}>Practice gain is on a passage already read, so it is not a fresh-reading score.</p>}
        </div>
        <PassageText passage={passage} />
        <div className="coach-panel">
          {canReadAgain && (
            <button
              className="btn primary big"
              onClick={() => {
                setReadNumber((value) => value + 1);
                setStep('read');
              }}
            >
              Read {readNumber + 1}
            </button>
          )}
          <button className={`btn ${canReadAgain ? '' : 'primary big'}`} onClick={() => setStep('questions')}>
            Go to questions
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack grow">
      <div className="row">
        <span className="pill">Read {readNumber}</span>
        <span className="pill">{passage.wordCount} words</span>
      </div>
      {notice && <div className="notice small">{notice}</div>}
      <PassageText
        passage={passage}
        onTapWord={timerState === 'review' && incomplete ? (index) => setLastWord(index) : undefined}
        lastWordIndex={timerState === 'review' && incomplete ? lastWord : null}
      />
      <div className="coach-panel">
        {timerState === 'idle' && (
          <>
            <div className="coach-label">Coach: tap Start when the first word is spoken</div>
            <button className="btn primary big" onClick={startRead}>
              Start read {readNumber}
            </button>
            <button className="btn ghost" onClick={() => void skipTiming()}>
              Read without timing
            </button>
          </>
        )}
        {timerState === 'running' && (
          <>
            <div className="row spread">
              <span className="coach-label">
                <span className="timer-dot" aria-hidden="true" /> Listening
              </span>
            </div>
            <Counter label="Errors (misread, skipped, or told)" value={errors} onChange={setErrors} />
            <button className="btn primary big" onClick={stopRead}>
              Stop — finished reading
            </button>
          </>
        )}
        {timerState === 'review' && (
          <>
            <div className="coach-label">Check before saving · {formatDuration(durationMs)}</div>
            <Counter label="Errors" value={errors} onChange={setErrors} max={passage.wordCount} />
            <label className="toggle-row">
              <span>Stopped before the end</span>
              <input type="checkbox" checked={incomplete} onChange={(event) => setIncomplete(event.target.checked)} />
            </label>
            {incomplete && <p className="small muted">Tap the last word that was read in the passage above. Incomplete reads are saved but not scored.</p>}
            {!incomplete && !reviewScore.valid && (
              <p className="small" role="status">
                {reviewScore.reason}
              </p>
            )}
            <div className="grid-2">
              <button className="btn" onClick={startRead}>
                Redo timing
              </button>
              <button className="btn primary" onClick={() => void saveRead()} disabled={busy || (incomplete ? lastWord === null : !reviewScore.valid)}>
                Save read
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
