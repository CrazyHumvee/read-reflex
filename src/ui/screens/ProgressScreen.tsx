import { useEffect, useMemo, useState } from 'react';
import type { AdaptationEvent, Observation, OralReadingSample, ReviewItem, SessionRecord, SkillKind, TrialRecord } from '../../domain/records';
import { EXERCISE_SHORT_NAMES } from '../../domain/session/routines';
import { formatLocalDate, formatMinutes, isLongGap } from '../../domain/timing/dates';
import { useApp } from '../app-context';
import { buildMetricRows } from '../metric-rows';
import { MetricTable } from '../components/MetricTable';
import { ObservationForm } from '../components/ObservationForm';
import { OralChart } from '../components/OralChart';
import { Screen } from '../components/Screen';

type Tab = 'learner' | 'coach';

const SKILL_NAMES: Record<SkillKind, string> = { recognition: 'Words', passage: 'Passages', sentence: 'Sentences', functional: 'Scenes' };
const RECENT_DAYS = 28;

function routineLabel(session: SessionRecord): string {
  if (session.routineId === 'drill' && session.drillExercise) return `${EXERCISE_SHORT_NAMES[session.drillExercise]} drill`;
  return { default: 'Standard', awareness: 'Text-awareness', quick: 'Quick', baseline: 'Starting check', drill: 'Drill' }[session.routineId];
}

function describeEvent(event: AdaptationEvent): string {
  const verb =
    event.change === 'increase'
      ? 'Stepped up'
      : event.change === 'decrease'
        ? 'Stepped down'
        : event.change === 'support'
          ? 'Extra support'
          : event.change === 'override'
            ? 'Coach changed'
            : event.change === 'auto-restored'
              ? 'Automatic adjustment back on'
              : event.change === 'baseline'
                ? 'Starting level'
                : 'Kept the same';
  const variable = event.variable === 'msPerWord' ? 'exposure (ms/word)' : event.variable === 'selfPaced' ? 'timing' : event.variable;
  const show = (value: AdaptationEvent['to']) => (event.variable === 'selfPaced' ? (value === true ? 'untimed' : 'timed') : String(value));
  if (event.change === 'baseline') return `${verb}: ${variable} ${show(event.to)}`;
  return `${verb}: ${variable} ${show(event.from)} → ${show(event.to)}`;
}

export function ProgressScreen() {
  const { repo, profile, skills } = useApp();
  const [tab, setTab] = useState<Tab>('learner');
  const [trials, setTrials] = useState<TrialRecord[]>([]);
  const [oral, setOral] = useState<OralReadingSample[]>([]);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [review, setReview] = useState<ReviewItem[]>([]);
  const [observations, setObservations] = useState<Observation[]>([]);
  const [range, setRange] = useState<'recent' | 'all'>('recent');

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    (async () => {
      const [allTrials, samples, allSessions, reviewItems, notes] = await Promise.all([
        repo.listTrials(profile.id),
        repo.listOralSamples(profile.id),
        repo.listSessions(profile.id),
        repo.listReviewItems(profile.id),
        repo.listObservations(profile.id)
      ]);
      if (cancelled) return;
      setTrials(allTrials);
      setOral(samples);
      setSessions(allSessions);
      setReview(reviewItems);
      setObservations(notes);
    })();
    return () => {
      cancelled = true;
    };
  }, [repo, profile]);

  const cutoff = useMemo(() => new Date(Date.now() - RECENT_DAYS * 86400000).toISOString(), []);
  const scopedTrials = range === 'recent' ? trials.filter((trial) => trial.createdAt >= cutoff) : trials;
  const scopedOral = range === 'recent' ? oral.filter((sample) => sample.createdAt >= cutoff) : oral;
  const finished = sessions.filter((session) => session.status === 'completed' || session.status === 'ended_early');
  const totalActive = finished.reduce((sum, session) => sum + session.activeMs, 0);
  const learned = review.filter((item) => item.status === 'learned').length;
  const stillReviewing = review.filter((item) => item.status !== 'learned').length;
  const checks = oral.filter((sample) => sample.valid && sample.sampleType === 'assessment-60s');
  const formGroups = [...new Set(checks.map((sample) => sample.formGroup ?? 'other'))];
  const practiceGains = oral.filter((sample) => sample.sampleType === 'practice-read' && sample.valid && sample.wcpm !== undefined);
  const scenesSolved = trials.filter((trial) => trial.outcome.type === 'functional' && trial.outcome.completed).length;
  const events = (Object.keys(skills) as SkillKind[])
    .flatMap((skill) => (skills[skill]?.history ?? []).map((event) => ({ skill, event })))
    .sort((a, b) => b.event.at.localeCompare(a.event.at));
  const gaps = finished.slice(1).filter((session, index) => isLongGap(finished[index].endedAt ?? finished[index].updatedAt, session.startedAt));

  if (!profile) return null;

  return (
    <Screen title="Progress" back={{ name: 'home' }}>
      <div className="tabs" role="tablist" aria-label="View">
        <button role="tab" aria-selected={tab === 'learner'} className={tab === 'learner' ? 'active' : ''} onClick={() => setTab('learner')}>
          Reader
        </button>
        <button role="tab" aria-selected={tab === 'coach'} className={tab === 'coach' ? 'active' : ''} onClick={() => setTab('coach')}>
          Coach detail
        </button>
      </div>

      {tab === 'learner' ? (
        <section className="stack">
          <div className="stat-grid">
            <div className="stat">
              <span className="stat-value">{finished.length}</span>
              <span className="stat-label">sessions</span>
            </div>
            <div className="stat">
              <span className="stat-value">{formatMinutes(totalActive)}</span>
              <span className="stat-label">active practice</span>
            </div>
            <div className="stat">
              <span className="stat-value">{learned}</span>
              <span className="stat-label">tricky words now smooth</span>
            </div>
            <div className="stat">
              <span className="stat-value">{scenesSolved}</span>
              <span className="stat-label">scenes cleared</span>
            </div>
          </div>
          <div className="card stack" style={{ gap: 6 }}>
            <div className="coach-label">Current levels</div>
            {(['recognition', 'passage', 'sentence', 'functional'] as SkillKind[]).map((skill) => (
              <div key={skill} className="row spread">
                <span>{SKILL_NAMES[skill]}</span>
                <span className="level-dots" aria-label={`Band ${skills[skill]?.band ?? 1} of 4`}>
                  {[1, 2, 3, 4].map((band) => (
                    <span key={band} className={band <= (skills[skill]?.band ?? 1) ? 'on' : ''} />
                  ))}
                </span>
              </div>
            ))}
          </div>
          {formGroups.map((group) => (
            <div key={group} className="card">
              <OralChart samples={checks.filter((sample) => (sample.formGroup ?? 'other') === group)} title={`Fresh one-minute reads · ${group.replace('oral-b', 'band ')}`} />
            </div>
          ))}
          {checks.length === 0 && <p className="muted small">Fresh read checks show up here once a few are done.</p>}
        </section>
      ) : (
        <section className="stack">
          <div className="tabs small" role="tablist" aria-label="Time range">
            <button role="tab" aria-selected={range === 'recent'} className={range === 'recent' ? 'active' : ''} onClick={() => setRange('recent')}>
              Last 4 weeks
            </button>
            <button role="tab" aria-selected={range === 'all'} className={range === 'all' ? 'active' : ''} onClick={() => setRange('all')}>
              All time
            </button>
          </div>
          <div className="card">
            <MetricTable rows={buildMetricRows(scopedTrials, scopedOral)} empty="Nothing in this range yet." />
            <p className="muted small">
              First-attempt scores only. Hints, retries, untimed rereads and warm-ups are not counted. Practice-read gains ({practiceGains.length} reads) are on
              repeated passages and are not a fresh-reading score.
            </p>
            {stillReviewing > 0 && <p className="muted small">Words still in review: {stillReviewing}</p>}
          </div>

          <div className="card stack" style={{ gap: 6 }}>
            <div className="coach-label">Level changes</div>
            {events.length === 0 && <span className="muted small">None yet.</span>}
            {events.slice(0, 25).map(({ skill, event }, index) => (
              <div key={index} className="row spread small">
                <span>
                  <strong>{SKILL_NAMES[skill]}</strong> · {describeEvent(event)}
                </span>
                <span className="muted">{formatLocalDate(event.at)}</span>
              </div>
            ))}
            {(Object.keys(skills) as SkillKind[]).some((skill) => skills[skill]?.manualOverride) && (
              <span className="pill warn">Coach override active — automatic adjustment paused for some skills</span>
            )}
          </div>

          <div className="card stack" style={{ gap: 6 }}>
            <div className="coach-label">Sessions</div>
            {finished
              .slice(-12)
              .reverse()
              .map((session) => (
                <div key={session.id} className="row spread small">
                  <span>
                    {formatLocalDate(session.startedAt)} · {routineLabel(session)}
                    {session.status === 'ended_early' && ' · ended early'}
                    {session.warmup && ' · warm-up'}
                  </span>
                  <span className="muted">{formatMinutes(session.activeMs)}</span>
                </div>
              ))}
            {gaps.length > 0 && <span className="muted small">{gaps.length} break(s) of two weeks or more.</span>}
          </div>

          <div className="card stack">
            <div className="coach-label">Real-world notes</div>
            {observations.length === 0 && <span className="muted small">No notes yet.</span>}
            {observations
              .slice()
              .reverse()
              .map((note) => (
                <div key={note.id} className="row spread small">
                  <span>
                    <strong>{note.category}</strong> · {note.context}
                    {note.note && ` — ${note.note}`}
                  </span>
                  <button
                    className="btn ghost icon"
                    aria-label="Delete note"
                    onClick={async () => {
                      await repo.deleteObservation(note.id);
                      setObservations((previous) => previous.filter((item) => item.id !== note.id));
                    }}
                  >
                    ✕
                  </button>
                </div>
              ))}
            <details>
              <summary>Add a note</summary>
              <ObservationForm
                profileId={profile.id}
                onSave={async (observation) => {
                  await repo.addObservation(observation);
                  setObservations((previous) => [...previous, observation]);
                }}
              />
            </details>
          </div>
        </section>
      )}
    </Screen>
  );
}
