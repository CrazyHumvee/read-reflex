import { useEffect, useState } from 'react';
import type { OralReadingSample, SessionRecord, TrialRecord } from '../../domain/records';
import { EXERCISE_NAMES } from '../../domain/session/routines';
import { formatDuration } from '../../domain/timing/dates';
import { useApp } from '../app-context';
import { buildMetricRows } from '../metric-rows';
import { navigate } from '../router';
import { MetricTable } from '../components/MetricTable';
import { ObservationForm } from '../components/ObservationForm';
import { Screen } from '../components/Screen';

const STATUS_LABEL = { completed: 'Done', partial: 'Partly done', skipped: 'Skipped', pending: 'Not started', active: 'In progress' } as const;

export function SummaryScreen({ sessionId }: { sessionId: string }) {
  const { repo, profile, skills } = useApp();
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [trials, setTrials] = useState<TrialRecord[]>([]);
  const [oral, setOral] = useState<OralReadingSample[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await repo.getSession(sessionId);
      if (!loaded) {
        navigate({ name: 'home' }, true);
        return;
      }
      const [sessionTrials, samples] = await Promise.all([repo.listSessionTrials(sessionId), repo.listOralSamples(loaded.profileId)]);
      if (cancelled) return;
      setSession(loaded);
      setTrials(sessionTrials);
      setOral(samples.filter((sample) => sample.sessionId === sessionId));
    })();
    return () => {
      cancelled = true;
    };
  }, [repo, sessionId]);

  if (!session || !profile) return null;

  const rows = buildMetricRows(trials, oral);
  const isBaseline = session.routineId === 'baseline';
  const levelNotes = isBaseline
    ? [
        `Words: band ${skills.recognition?.band ?? 1}`,
        `Passages: band ${skills.passage?.band ?? 1}`,
        `Sentences: band ${skills.sentence?.sentence?.band ?? 1}, ${skills.sentence?.sentence?.selfPaced ? 'untimed' : `${skills.sentence?.sentence?.msPerWord ?? '-'} ms per word`}`,
        `Scenes: band ${skills.functional?.band ?? 1}`
      ]
    : [];

  return (
    <Screen title={isBaseline ? 'Starting levels set' : 'Session saved'}>
      <section className="stack">
        <div className="card stack" style={{ gap: 8 }}>
          <div className="row spread">
            <span className="coach-label">Active time</span>
            <strong>{formatDuration(session.activeMs)}</strong>
          </div>
          <ul className="list compact">
            {session.blocks.map((block, index) => (
              <li key={index} className="row spread">
                <span>{EXERCISE_NAMES[block.exercise]}</span>
                <span className={`pill ${block.status === 'completed' ? 'accent' : ''}`}>{STATUS_LABEL[block.status]}</span>
              </li>
            ))}
          </ul>
        </div>

        {isBaseline && (
          <div className="card stack" style={{ gap: 6 }}>
            <div className="coach-label">Starting levels</div>
            {levelNotes.map((note) => (
              <span key={note}>{note}</span>
            ))}
            <span className="muted small">These adjust automatically. The coach can change them in Settings.</span>
          </div>
        )}

        <div className="card">
          <div className="coach-label" style={{ marginBottom: 8 }}>
            This session
          </div>
          <MetricTable rows={rows} empty="No scored items in this session." />
        </div>

        <details className="card">
          <summary>Coach: add a real-world note (optional)</summary>
          <p className="muted small">Did reading show up anywhere else today — a game, a video, schoolwork?</p>
          <ObservationForm profileId={profile.id} sessionId={session.id} onSave={(observation) => repo.addObservation(observation)} />
        </details>

        <button className="btn primary big" onClick={() => navigate({ name: 'home' }, true)}>
          Done
        </button>
        <button className="btn ghost" onClick={() => navigate({ name: 'progress' })}>
          See progress
        </button>
      </section>
    </Screen>
  );
}
