import { useEffect, useMemo, useRef, useState } from 'react';
import type { FunctionalTask } from '../../domain/content-types';
import type { FunctionalAction, FunctionalOutcome } from '../../domain/records';
import { ActiveTimer } from '../../domain/timing/active-timer';
import { systemClock } from '../../domain/timing/clock';
import { EMPTY_PROGRESS, evaluateAction, isErrorVerdict, type FunctionalProgress } from '../../domain/functional/evaluate';
import { SceneView, type ControlState } from '../scenes/SceneView';

export interface FunctionalResult {
  outcome: Omit<FunctionalOutcome, 'type' | 'heldOut' | 'band' | 'previouslySeen' | 'templateId'>;
}

interface FunctionalTrialProps {
  task: FunctionalTask;
  paused: boolean;
  label?: string;
  onComplete: (result: FunctionalResult) => Promise<void> | void;
  onNext: () => void;
}

const MESSAGES = {
  neutral: 'Nothing happened.',
  wrong: 'That didn’t work.'
};

export function FunctionalTrial({ task, paused, label, onComplete, onNext }: FunctionalTrialProps) {
  const timer = useRef(new ActiveTimer(systemClock));
  const [progress, setProgress] = useState<FunctionalProgress>(EMPTY_PROGRESS);
  const [actions, setActions] = useState<FunctionalAction[]>([]);
  const [errors, setErrors] = useState(0);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [message, setMessage] = useState<string | null>(null);
  const [status, setStatus] = useState<'playing' | 'solved' | 'revealed'>('playing');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (paused || status !== 'playing') timer.current.pause();
    else timer.current.start();
  }, [paused, status]);

  const holdFillMs = useMemo(() => {
    const holds = task.requiredSequence.map((step) => step.minHoldMs ?? 0).filter((value) => value > 0);
    return holds.length > 0 ? Math.max(...holds) : null;
  }, [task]);

  const controlStates = useMemo(() => {
    const states: Record<string, ControlState> = {};
    for (const index of progress.completedSteps) states[task.requiredSequence[index].controlId] = 'done';
    if (status === 'revealed') for (const step of task.requiredSequence) states[step.controlId] = 'reveal';
    return states;
  }, [progress, status, task]);

  const finish = async (completed: boolean, finalActions: FunctionalAction[], finalErrors: number) => {
    timer.current.pause();
    setSaving(true);
    await onComplete({
      outcome: {
        independentSuccess: completed && finalErrors === 0 && hintLevel === 0,
        completed,
        incorrectActions: finalErrors,
        hintLevel,
        latencyMs: Math.round(timer.current.elapsedMs()),
        actions: finalActions
      }
    });
    setSaving(false);
  };

  const onAction = (controlId: string, holdMs: number) => {
    if (status !== 'playing' || saving) return;
    const result = evaluateAction(task, progress, { controlId, holdMs });
    const action: FunctionalAction = { controlId, atMs: Math.round(timer.current.elapsedMs()), holdMs, verdict: result.verdict };
    const nextActions = [...actions, action];
    setActions(nextActions);
    if (isErrorVerdict(result.verdict)) {
      const nextErrors = errors + 1;
      setErrors(nextErrors);
      setProgress(EMPTY_PROGRESS);
      setMessage(MESSAGES.wrong);
      return;
    }
    if (result.verdict === 'neutral') {
      setMessage(MESSAGES.neutral);
      return;
    }
    setProgress(result.progress);
    setMessage(null);
    if (result.complete) {
      setStatus('solved');
      void finish(true, nextActions, errors);
    }
  };

  const reveal = () => {
    setStatus('revealed');
    setMessage(null);
    void finish(false, actions, errors);
  };

  const independent = status === 'solved' && errors === 0 && hintLevel === 0;

  return (
    <div className="stack">
      <div className="card" style={{ padding: '12px 16px' }}>
        <div className="row spread">
          <span className="coach-label">Goal</span>
          {label && <span className="pill">{label}</span>}
        </div>
        <h2 style={{ margin: '4px 0 0' }}>{task.objective}</h2>
      </div>

      <SceneView
        task={task}
        highlightInstructions={hintLevel >= 2 || status !== 'playing'}
        controlStates={controlStates}
        holdFillMs={holdFillMs}
        disabled={status !== 'playing' || saving || paused}
        onAction={onAction}
        message={message}
      />

      {status === 'playing' && (
        <div className="stack" style={{ gap: 8 }}>
          {errors > 0 && (
            <div className="feedback retry small" role="status">
              Not scored any more on this one — keep trying, or take a hint.
            </div>
          )}
          {hintLevel >= 1 && (
            <div className="feedback small" role="status">
              💡 {hintLevel === 1 ? task.hints[0] : task.hints[1]}
            </div>
          )}
          <div className="row">
            {hintLevel < 2 ? (
              <button className="btn ghost grow" onClick={() => setHintLevel((level) => (level === 0 ? 1 : 2))}>
                Hint
              </button>
            ) : (
              <button className="btn ghost grow" onClick={reveal}>
                Show me the answer
              </button>
            )}
          </div>
        </div>
      )}

      {status !== 'playing' && (
        <div className="stack">
          <div className={`feedback ${independent ? 'good' : 'retry'}`} role="status">
            <div className="label">{independent ? '✓ Solved on your own' : status === 'solved' ? '✓ Solved' : '→ Here’s how'}</div>
            <p className="small" style={{ margin: '6px 0 0' }}>
              {task.explanation}
            </p>
          </div>
          <button className="btn primary big" onClick={onNext} disabled={saving}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}
