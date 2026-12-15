import { useCallback, useEffect, useRef, useState } from 'react';
import type { Band, FunctionalTask } from '../../domain/content-types';
import type { SkillState } from '../../domain/records';
import { adaptBandSkill, createSkillState } from '../../domain/adaptation/adapt';
import { DEFAULT_ADAPTATION } from '../../domain/adaptation/config';
import { selectContent, warmupBand } from '../../domain/scheduling/selection';
import { nowIso } from '../ids';
import type { ExerciseApi, ExerciseProps } from './api';
import { FunctionalTrial, type FunctionalResult } from './FunctionalTrial';

const BASELINE_SCENES = 5;

export function pickHeldOut(api: ExerciseApi, exclude: ReadonlySet<string>, seed: string): FunctionalTask | null {
  const skillBand = api.skills.functional?.band ?? 1;
  const bands: Band[] = [skillBand, Math.max(1, skillBand - 1) as Band, Math.min(4, skillBand + 1) as Band, 1, 2, 3, 4];
  for (const band of bands) {
    const picked = selectContent(api.pack.functional, { band, pool: 'assessment', usage: api.usage, exclude, count: 1, seed, allowRepeats: false })[0];
    if (picked) return picked.item;
  }
  return null;
}

export async function recordFunctional(
  api: ExerciseApi,
  trialId: string,
  task: FunctionalTask,
  result: FunctionalResult,
  options: { previouslySeen: boolean; warmup: boolean }
): Promise<void> {
  const heldOut = task.pool === 'assessment';
  let skill: SkillState | undefined;
  const kind = options.warmup ? 'warmup' : 'scored';
  if (!heldOut && kind === 'scored' && !api.isBaseline) {
    const base = api.skills.functional ?? createSkillState(api.profile.id, 'functional', 1);
    skill = adaptBandSkill(
      base,
      { trialId, success: result.outcome.independentSuccess, unfinished: false },
      { nowIso: nowIso(), sessionId: api.session.id }
    ).state;
  }
  await api.recordTrial({
    id: trialId,
    contentId: task.id,
    contentRevision: task.revision,
    pool: task.pool,
    kind,
    valid: true,
    assisted: false,
    difficulty: { band: task.band, template: task.templateId },
    outcome: { type: 'functional', templateId: task.templateId, heldOut, band: task.band, previouslySeen: options.previouslySeen, ...result.outcome },
    seen: [{ contentId: task.id, revision: task.revision, pool: task.pool }],
    skill
  });
}

export function FunctionalExercise({ api }: ExerciseProps) {
  const apiRef = useRef(api);
  apiRef.current = api;
  const [current, setCurrent] = useState<{ task: FunctionalTask; previouslySeen: boolean; trialId: string } | null>(null);
  const [exhausted, setExhausted] = useState(false);
  const [demoIntro, setDemoIntro] = useState(() => api.demoNeeded('functional') && !api.isBaseline);
  const used = useRef(new Set<string>());
  const count = useRef(0);

  const pickNext = useCallback(() => {
    const live = apiRef.current;
    count.current += 1;
    if (live.isBaseline) {
      if (count.current > BASELINE_SCENES) {
        setExhausted(true);
        return;
      }
      const task = pickHeldOut(live, used.current, `${live.seed}:${count.current}`);
      if (!task) {
        setExhausted(true);
        return;
      }
      used.current.add(task.id);
      setCurrent({ task, previouslySeen: false, trialId: live.newTrialId() });
      return;
    }
    const skillBand = live.skills.functional?.band ?? 1;
    const band = live.warmup && count.current <= DEFAULT_ADAPTATION.warmupTrials ? warmupBand(skillBand) : skillBand;
    const picked = selectContent(live.pack.functional, {
      band,
      pool: 'practice',
      usage: live.usage,
      exclude: used.current,
      count: 1,
      seed: `${live.seed}:${count.current}`
    })[0];
    if (!picked) {
      setExhausted(true);
      return;
    }
    used.current.add(picked.item.id);
    setCurrent({ task: picked.item, previouslySeen: picked.previouslySeen, trialId: live.newTrialId() });
  }, []);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    pickNext();
  }, [pickNext]);

  useEffect(() => {
    if (exhausted) apiRef.current.finishBlock();
  }, [exhausted]);

  if (demoIntro) {
    return (
      <div className="stack grow">
        <span className="pill accent">How this works</span>
        <div className="card stack">
          <p style={{ margin: 0 }}>You get a goal and a game-style screen. Tap or hold the controls to reach the goal.</p>
          <p className="muted small" style={{ margin: 0 }}>
            If you get stuck, tap Hint. Mistakes are fine — you can keep trying.
          </p>
        </div>
        <div className="coach-panel">
          <button
            className="btn primary big"
            onClick={() => {
              setDemoIntro(false);
              void apiRef.current.markDemoSeen('functional');
            }}
          >
            Start
          </button>
        </div>
      </div>
    );
  }

  if (!current) return <p className="muted">Loading scene…</p>;

  const isWarmup = api.warmup && !api.isBaseline && count.current <= DEFAULT_ADAPTATION.warmupTrials;

  return (
    <FunctionalTrial
      key={current.trialId}
      task={current.task}
      paused={api.paused}
      label={api.isBaseline ? 'New scene' : current.previouslySeen ? 'Seen before' : undefined}
      onComplete={(result) => recordFunctional(apiRef.current, current.trialId, current.task, result, { previouslySeen: current.previouslySeen, warmup: isWarmup })}
      onNext={() => {
        if (apiRef.current.budgetReached()) apiRef.current.finishBlock();
        else pickNext();
      }}
    />
  );
}
