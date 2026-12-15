import { useEffect, useState } from 'react';
import type { SessionRecord } from '../../domain/records';
import { EXERCISE_SHORT_NAMES, ROUTINES, routineMinutes } from '../../domain/session/routines';
import { formatLocalDate, isLongGap } from '../../domain/timing/dates';
import { useApp } from '../app-context';
import { nowIso } from '../ids';
import { navigate } from '../router';
import { Screen } from '../components/Screen';

export function HomeScreen() {
  const { repo, profile, settings } = useApp();
  const [resumable, setResumable] = useState<SessionRecord | null>(null);
  const [lastSession, setLastSession] = useState<SessionRecord | null>(null);
  const [sessionCount, setSessionCount] = useState(0);

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    (async () => {
      const sessions = await repo.listSessions(profile.id);
      if (cancelled) return;
      const finished = sessions.filter((session) => session.status === 'completed' || session.status === 'ended_early');
      setSessionCount(finished.length);
      setLastSession(finished[finished.length - 1] ?? null);
      setResumable((await repo.findResumableSession(profile.id)) ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [repo, profile]);

  if (!profile) return null;

  const routine = ROUTINES[settings.preferredRoutine];
  const longGap = lastSession ? isLongGap(lastSession.endedAt ?? lastSession.updatedAt, nowIso()) : false;
  const greeting = profile.nickname ? `Hey ${profile.nickname}` : 'Ready when you are';

  return (
    <Screen
      title="Read Reflex"
      actions={
        <button className="btn ghost icon" onClick={() => navigate({ name: 'settings' })} aria-label="Settings">
          ⚙
        </button>
      }
    >
      <section className="stack">
        <p className="lead" style={{ margin: 0 }}>
          {greeting}
        </p>

        {profile.baselineStatus === 'pending' && (
          <div className="notice">
            <strong>Starting check not done yet.</strong>
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn primary" onClick={() => navigate({ name: 'onboarding' })}>
                Set starting levels
              </button>
            </div>
          </div>
        )}

        {resumable && (
          <button className="btn block" onClick={() => navigate({ name: 'session', id: resumable.id })}>
            ↻ Continue paused session
            <span className="muted small" style={{ display: 'block' }}>
              Started {formatLocalDate(resumable.startedAt)} · block {resumable.currentBlockIndex + 1} of {resumable.blocks.length}
            </span>
          </button>
        )}

        <button className="btn primary hero" onClick={() => navigate({ name: 'preview', routine: settings.preferredRoutine })}>
          <span className="hero-title">Start training</span>
          <span className="hero-sub">
            {routineMinutes(routine)} min · {routine.blocks.map((block) => EXERCISE_SHORT_NAMES[block.exercise]).join(' · ')}
          </span>
        </button>

        <div className="grid-2">
          <button className="btn big" onClick={() => navigate({ name: 'preview', routine: 'quick' })}>
            Quick practice
            <small>{routineMinutes(ROUTINES.quick)} min</small>
          </button>
          <button className="btn big" onClick={() => navigate({ name: 'drills' })}>
            Single drill
            <small>one exercise</small>
          </button>
        </div>

        <div className="grid-2">
          <button className="btn" onClick={() => navigate({ name: 'progress' })}>
            Progress
          </button>
          <button className="btn" onClick={() => navigate({ name: 'help' })}>
            Coach guide
          </button>
        </div>

        <p className="muted small center-text">
          {lastSession
            ? `Last session ${formatLocalDate(lastSession.endedAt ?? lastSession.updatedAt)} · ${sessionCount} total`
            : 'No sessions yet. About 30 minutes, 3–5 times a week works well.'}
        </p>
        {longGap && <p className="muted small center-text">It has been a while — the next session starts with a short warm-up.</p>}
      </section>
    </Screen>
  );
}
