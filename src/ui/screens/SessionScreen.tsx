import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ContentUsage, ExerciseKind, ReviewItem, SessionRecord, SkillKind, SkillState } from '../../domain/records';
import { ActiveTimer } from '../../domain/timing/active-timer';
import { systemClock } from '../../domain/timing/clock';
import {
  closeCurrentBlock,
  endSessionEarly,
  incrementTrialCount,
  pauseSession,
  remainingMs,
  resumeSession,
  sessionPlannedMs,
  withActiveTime
} from '../../domain/session/engine';
import { EXERCISE_NAMES } from '../../domain/session/routines';
import { useApp } from '../app-context';
import { newId, nowIso } from '../ids';
import { navigate } from '../router';
import { ProgressBar } from '../components/ProgressBar';
import { Sheet } from '../components/Sheet';
import type { ExerciseApi } from '../exercises/api';
import { RecognitionExercise } from '../exercises/RecognitionExercise';
import { RepeatedReadingExercise } from '../exercises/RepeatedReadingExercise';
import { SentenceExercise } from '../exercises/SentenceExercise';
import { FunctionalExercise } from '../exercises/FunctionalExercise';
import { AssessmentExercise } from '../exercises/AssessmentExercise';
import { finalizeBaseline } from '../baseline-finalize';
import { unlockAudio } from '../feedback';

const BLOCK_INSTRUCTIONS: Record<ExerciseKind, string> = {
  recognition: 'Read each word or phrase out loud. The coach marks how it went.',
  'repeated-reading': 'Read a short passage out loud, talk through the tricky parts, then read it again.',
  sentence: 'A sentence shows up for a moment. Read it, then answer a question about what it means.',
  functional: 'Each screen has a goal. Work out how to reach it.',
  assessment: 'A fresh passage you have not seen before. Read it out loud for one minute.'
};

const CHECKPOINT_MS = 10000;

export function SessionScreen({ sessionId }: { sessionId: string }) {
  const app = useApp();
  const { repo, pack, settings, profile } = app;
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [skills, setSkills] = useState<Partial<Record<SkillKind, SkillState>>>({});
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);
  const [paused, setPaused] = useState(false);
  const [phase, setPhase] = useState<'intro' | 'running'>('intro');
  const [interruptions, setInterruptions] = useState(0);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [, setTick] = useState(0);
  const usageRef = useRef<Map<string, ContentUsage>>(new Map());
  const sessionRef = useRef<SessionRecord | null>(null);
  const sessionTimer = useRef(new ActiveTimer(systemClock));
  const blockTimer = useRef(new ActiveTimer(systemClock));
  const finishing = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await repo.getSession(sessionId);
      if (!loaded || !profile) {
        navigate({ name: 'home' }, true);
        return;
      }
      if (loaded.status === 'completed' || loaded.status === 'ended_early') {
        navigate({ name: 'summary', id: loaded.id }, true);
        return;
      }
      const [loadedSkills, loadedUsage, loadedReview] = await Promise.all([
        repo.getSkillStates(profile.id),
        repo.getUsageMap(profile.id),
        repo.listReviewItems(profile.id)
      ]);
      if (cancelled) return;
      usageRef.current = loadedUsage;
      sessionTimer.current.reset(loaded.activeMs);
      blockTimer.current.reset(loaded.blocks[loaded.currentBlockIndex].activeMs);
      const resumed = resumeSession(loaded, nowIso());
      sessionRef.current = resumed;
      setSkills(loadedSkills);
      setReviewItems(loadedReview);
      setSession(resumed);
    })();
    return () => {
      cancelled = true;
    };
  }, [repo, sessionId, profile]);

  const snapshot = useCallback((): SessionRecord | null => {
    const current = sessionRef.current;
    if (!current) return null;
    return withActiveTime(current, sessionTimer.current.elapsedMs(), blockTimer.current.elapsedMs(), nowIso());
  }, []);

  const commit = useCallback((next: SessionRecord) => {
    sessionRef.current = next;
    setSession(next);
  }, []);

  const checkpoint = useCallback(async () => {
    const next = snapshot();
    if (!next) return;
    commit(next);
    await repo.saveSession(next);
  }, [snapshot, commit, repo]);

  const pauseTiming = useCallback(() => {
    sessionTimer.current.pause();
    blockTimer.current.pause();
  }, []);

  const startTiming = useCallback(() => {
    sessionTimer.current.start();
    blockTimer.current.start();
  }, []);

  useEffect(() => {
    if (!session || phase !== 'running' || paused) return;
    startTiming();
    return () => pauseTiming();
  }, [session === null, phase, paused, startTiming, pauseTiming]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        pauseTiming();
        setInterruptions((count) => count + 1);
        setPaused(true);
        const current = snapshot();
        if (current) {
          const pausedSession = pauseSession(current, nowIso());
          commit(pausedSession);
          void repo.saveSession(pausedSession);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onVisibility);
    };
  }, [pauseTiming, snapshot, commit, repo]);

  useEffect(() => {
    if (phase !== 'running' || paused) return;
    const ticker = window.setInterval(() => setTick((value) => value + 1), 1000);
    const saver = window.setInterval(() => void checkpoint(), CHECKPOINT_MS);
    return () => {
      window.clearInterval(ticker);
      window.clearInterval(saver);
    };
  }, [phase, paused, checkpoint]);

  const goToSummary = useCallback(
    async (final: SessionRecord) => {
      if (final.routineId === 'baseline' && final.status === 'completed' && profile) {
        await finalizeBaseline(repo, profile, final, (next) => app.setProfile(next));
      }
      await app.reloadSkills();
      navigate({ name: 'summary', id: final.id }, true);
    },
    [app, profile, repo]
  );

  const advance = useCallback(
    async (reason: 'finished' | 'skipped') => {
      if (finishing.current) return;
      finishing.current = true;
      pauseTiming();
      const current = snapshot();
      if (!current) return;
      const closingReason = current.blocks[current.currentBlockIndex].trialCount === 0 ? 'skipped' : reason;
      const next = closeCurrentBlock(current, closingReason, nowIso());
      commit(next);
      await repo.saveSession(next);
      if (next.status === 'completed') {
        await goToSummary(next);
        return;
      }
      blockTimer.current.reset(next.blocks[next.currentBlockIndex].activeMs);
      setPhase('intro');
      setPaused(false);
      finishing.current = false;
    },
    [pauseTiming, snapshot, commit, repo, goToSummary]
  );

  const endEarly = useCallback(async () => {
    pauseTiming();
    const current = snapshot();
    if (!current) return;
    const ended = endSessionEarly(current, nowIso());
    commit(ended);
    await repo.saveSession(ended);
    await goToSummary(ended);
  }, [pauseTiming, snapshot, commit, repo, goToSummary]);

  const saveAndLeave = useCallback(async () => {
    pauseTiming();
    const current = snapshot();
    if (!current) return;
    const pausedSession = pauseSession(current, nowIso());
    await repo.saveSession(pausedSession);
    await app.reloadSkills();
    navigate({ name: 'home' }, true);
  }, [pauseTiming, snapshot, repo, app]);

  const api = useMemo<ExerciseApi | null>(() => {
    if (!session || !profile) return null;
    const blockIndex = session.currentBlockIndex;
    return {
      session,
      blockIndex,
      profile,
      pack,
      settings,
      skills,
      usage: usageRef.current,
      reviewItems,
      isBaseline: session.routineId === 'baseline',
      warmup: session.warmup,
      seed: `${session.id}:${blockIndex}`,
      interruptions,
      paused,
      budgetReached: () => blockTimer.current.elapsedMs() >= session.blocks[blockIndex].plannedMs,
      remainingMs: () => Math.max(0, session.blocks[blockIndex].plannedMs - blockTimer.current.elapsedMs()),
      activeNowMs: () => sessionTimer.current.elapsedMs(),
      newTrialId: () => newId('trial'),
      recordTrial: async (input) => {
        const current = snapshot();
        if (!current) return;
        const { seen, review, skill, ...trialFields } = input;
        const updated = incrementTrialCount(current);
        const trial = {
          ...trialFields,
          profileId: profile.id,
          sessionId: session.id,
          blockIndex,
          mode: session.mode,
          exercise: session.blocks[blockIndex].exercise,
          createdAt: nowIso()
        };
        const result = await repo.recordTrial({ trial, session: updated, seen, review, skill });
        if (result === 'duplicate') return;
        commit(updated);
        for (const item of seen ?? []) {
          const existing = usageRef.current.get(item.contentId);
          usageRef.current.set(item.contentId, {
            id: `${profile.id}:${item.contentId}`,
            profileId: profile.id,
            contentId: item.contentId,
            revision: item.revision,
            pool: item.pool,
            firstSeenAt: existing?.firstSeenAt ?? trial.createdAt,
            lastSeenAt: trial.createdAt,
            timesSeen: (existing?.timesSeen ?? 0) + 1
          });
        }
        if (skill) setSkills((previous) => ({ ...previous, [skill.skill]: skill }));
        if (review) setReviewItems((previous) => [...previous.filter((item) => item.id !== review.id), review]);
      },
      recordOral: async (sampleFields, seen, skill) => {
        const current = snapshot();
        if (!current) return;
        const updated = incrementTrialCount(current);
        const sample = { ...sampleFields, profileId: profile.id, sessionId: session.id, createdAt: nowIso() };
        const result = await repo.recordOralSample(sample, updated, seen, skill);
        if (result === 'duplicate') return;
        commit(updated);
        for (const item of seen) {
          usageRef.current.set(item.contentId, {
            id: `${profile.id}:${item.contentId}`,
            profileId: profile.id,
            contentId: item.contentId,
            revision: item.revision,
            pool: item.pool,
            firstSeenAt: usageRef.current.get(item.contentId)?.firstSeenAt ?? sample.createdAt,
            lastSeenAt: sample.createdAt,
            timesSeen: (usageRef.current.get(item.contentId)?.timesSeen ?? 0) + 1
          });
        }
        if (skill) setSkills((previous) => ({ ...previous, [skill.skill]: skill }));
      },
      updateOral: (sample) => repo.updateOralSample(sample),
      saveSkill: async (state) => {
        await repo.saveSkillState(state);
        setSkills((previous) => ({ ...previous, [state.skill]: state }));
      },
      markSeen: async (seen) => {
        const at = nowIso();
        await repo.markSeen(profile.id, seen, at);
        for (const item of seen) {
          const existing = usageRef.current.get(item.contentId);
          usageRef.current.set(item.contentId, {
            id: `${profile.id}:${item.contentId}`,
            profileId: profile.id,
            contentId: item.contentId,
            revision: item.revision,
            pool: item.pool,
            firstSeenAt: existing?.firstSeenAt ?? at,
            lastSeenAt: at,
            timesSeen: (existing?.timesSeen ?? 0) + 1
          });
        }
      },
      finishBlock: () => void advance('finished'),
      demoNeeded: (kind) => !profile.seenDemos.includes(kind),
      markDemoSeen: async (kind) => {
        if (profile.seenDemos.includes(kind)) return;
        await app.setProfile({ ...profile, seenDemos: [...profile.seenDemos, kind] });
      }
    };
  }, [session, profile, pack, settings, skills, reviewItems, interruptions, paused, snapshot, commit, repo, advance, app]);

  if (!session || !api) {
    return (
      <main className="screen center">
        <p className="muted">Loading session…</p>
      </main>
    );
  }

  const block = session.blocks[session.currentBlockIndex];
  const totalPlanned = sessionPlannedMs(session);
  const sessionFraction = Math.min(1, sessionTimer.current.elapsedMs() / totalPlanned);
  const blockFraction = Math.min(1, blockTimer.current.elapsedMs() / block.plannedMs);
  const blockLabel = `${session.currentBlockIndex + 1} of ${session.blocks.length}`;

  return (
    <main className="screen">
      <header className="session-header">
        <div className="row spread">
          <div>
            <div className="coach-label">Block {blockLabel}</div>
            <strong>{EXERCISE_NAMES[block.exercise]}</strong>
            {session.warmup && <span className="pill" style={{ marginLeft: 8 }}>Warm-up</span>}
          </div>
          <button
            className="btn"
            onClick={() => {
              pauseTiming();
              setPaused(true);
            }}
            aria-label="Pause session"
            style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            ❚❚ Pause
          </button>
        </div>
        <ProgressBar fraction={sessionFraction} label="Session progress" />
        {phase === 'running' && <ProgressBar fraction={blockFraction} label="Block progress" />}
      </header>

      {phase === 'intro' ? (
        <section className="stack grow" style={{ justifyContent: 'center' }}>
          <div className="card stack">
            <div className="coach-label">Next up</div>
            <h2 style={{ margin: 0 }}>{EXERCISE_NAMES[block.exercise]}</h2>
            <p style={{ margin: 0 }}>{BLOCK_INSTRUCTIONS[block.exercise]}</p>
            <p className="muted small" style={{ margin: 0 }}>
              About {Math.max(1, Math.round(remainingMs(block) / 60000))} min
            </p>
          </div>
          <button
            className="btn primary big"
            onClick={() => {
              unlockAudio(settings);
              setPhase('running');
            }}
          >
            Start
          </button>
          <button className="btn ghost" onClick={() => void advance('skipped')}>
            Skip this block
          </button>
        </section>
      ) : (
        <section className="stack grow" key={`${session.currentBlockIndex}`}>
          {block.exercise === 'recognition' && <RecognitionExercise api={api} />}
          {block.exercise === 'repeated-reading' && <RepeatedReadingExercise api={api} />}
          {block.exercise === 'sentence' && <SentenceExercise api={api} />}
          {block.exercise === 'functional' && <FunctionalExercise api={api} />}
          {block.exercise === 'assessment' && <AssessmentExercise api={api} />}
        </section>
      )}

      {paused && !confirmEnd && (
        <Sheet label="Paused" onDismiss={() => setPaused(false)}>
          <h2>Paused</h2>
          <p className="muted">Timing is stopped. Completed work is saved.</p>
          {interruptions > 0 && <p className="muted small">If a timed item was on screen, it will restart with a fresh one.</p>}
          <button
            className="btn primary big"
            onClick={() => {
              const current = sessionRef.current;
              if (current) commit(resumeSession(current, nowIso()));
              setPaused(false);
            }}
          >
            Resume
          </button>
          <button
            className="btn"
            onClick={() => {
              setPaused(false);
              void advance(block.trialCount > 0 ? 'finished' : 'skipped');
            }}
          >
            {block.trialCount > 0 ? 'Finish this block now' : 'Skip this block'}
          </button>
          <button className="btn" onClick={() => void saveAndLeave()}>
            Save and continue later
          </button>
          <button className="btn danger" onClick={() => setConfirmEnd(true)}>
            End session
          </button>
        </Sheet>
      )}

      {confirmEnd && (
        <Sheet label="End session?" onDismiss={() => setConfirmEnd(false)}>
          <h2>End the session now?</h2>
          <p className="muted">Everything finished so far is kept. Remaining blocks are marked as skipped.</p>
          <button className="btn danger big" onClick={() => void endEarly()}>
            End session
          </button>
          <button className="btn" onClick={() => setConfirmEnd(false)}>
            Go back
          </button>
        </Sheet>
      )}
    </main>
  );
}
