import { useState } from 'react';
import type { ExerciseKind } from '../../domain/records';
import { createSession } from '../../domain/session/engine';
import { EXERCISE_NAMES, ROUTINES, drillRoutine, routineMinutes, type Routine } from '../../domain/session/routines';
import { isLongGap } from '../../domain/timing/dates';
import { useApp } from '../app-context';
import { newId, nowIso } from '../ids';
import { navigate } from '../router';
import { Screen } from '../components/Screen';

type PreviewRoutine = 'default' | 'awareness' | 'quick' | 'baseline' | ExerciseKind;

function resolveRoutine(id: PreviewRoutine): Routine {
  if (id === 'default' || id === 'awareness' || id === 'quick' || id === 'baseline') return ROUTINES[id];
  return drillRoutine(id);
}

export function PreviewScreen({ routine: routineId }: { routine: PreviewRoutine }) {
  const { repo, profile, settings, updateSettings } = useApp();
  const [busy, setBusy] = useState(false);
  const routine = resolveRoutine(routineId);
  const isMain = routineId === 'default' || routineId === 'awareness';

  const start = async () => {
    if (!profile || busy) return;
    setBusy(true);
    const sessions = await repo.listSessions(profile.id);
    const stale = sessions.filter((session) => session.status === 'active' || session.status === 'paused');
    const at = nowIso();
    for (const session of stale) await repo.saveSession({ ...session, status: 'ended_early', endedAt: session.updatedAt, updatedAt: at });
    const finished = sessions.filter((session) => session.status === 'completed' || session.status === 'ended_early');
    const last = finished[finished.length - 1];
    const warmup = routine.id !== 'baseline' && last !== undefined && isLongGap(last.endedAt ?? last.updatedAt, at);
    const session = createSession({ id: newId('session'), profileId: profile.id, routine, mode: profile.mode, nowIso: at, warmup });
    await repo.saveSession(session);
    navigate({ name: 'session', id: session.id }, true);
  };

  return (
    <Screen title={routine.name} back={{ name: 'home' }}>
      <section className="stack">
        <p className="muted" style={{ margin: 0 }}>
          {routine.description}
        </p>
        {isMain && (
          <div className="tabs" role="tablist" aria-label="Routine">
            {(['default', 'awareness'] as const).map((id) => (
              <button
                key={id}
                role="tab"
                aria-selected={routineId === id}
                className={routineId === id ? 'active' : ''}
                onClick={() => {
                  void updateSettings({ preferredRoutine: id });
                  navigate({ name: 'preview', routine: id }, true);
                }}
              >
                {ROUTINES[id].name}
              </button>
            ))}
          </div>
        )}
        <ol className="list">
          {routine.blocks.map((block, index) => (
            <li key={index} className="row spread">
              <span>{EXERCISE_NAMES[block.exercise]}</span>
              <span className="muted">{block.minutes} min</span>
            </li>
          ))}
        </ol>
        <p className="muted small" style={{ margin: 0 }}>
          About {routineMinutes(routine)} minutes of active time. You can pause any time — progress is saved after every item.
        </p>
        {settings.untimedSentences && <p className="muted small">Sentences are set to untimed in Settings.</p>}
        <button className="btn primary big" onClick={() => void start()} disabled={busy}>
          Start
        </button>
      </section>
    </Screen>
  );
}
