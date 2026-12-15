import { useEffect, useRef, useState } from 'react';
import type { Band, RecognitionItem } from '../../domain/content-types';
import type { RecognitionRating, SkillState } from '../../domain/records';
import { adaptBandSkill, createSkillState } from '../../domain/adaptation/adapt';
import { buildRecognitionQueue, scheduleRepeat, updateReviewItem, type QueueEntry } from '../../domain/scheduling/review';
import { selectContent, warmupBand } from '../../domain/scheduling/selection';
import { DEFAULT_ADAPTATION } from '../../domain/adaptation/config';
import { nowIso } from '../ids';
import type { ExerciseProps } from './api';

const TARGET_ITEMS = 40;
const BASELINE_PER_BAND = 4;

const DEMO_ITEM: RecognitionItem = {
  id: 'demo-recognition',
  revision: 1,
  band: 1,
  pool: 'practice',
  topic: 'demo',
  locale: 'en-CA',
  source: 'original',
  kind: 'recognition',
  text: 'press start',
  subtype: 'phrase'
};

function baselineQueue(items: readonly RecognitionItem[], seed: string): QueueEntry[] {
  const empty = new Map();
  return ([1, 2, 3] as Band[]).flatMap((band) =>
    selectContent(items, { band, pool: 'practice', usage: empty, count: BASELINE_PER_BAND, seed: `${seed}:${band}` }).map((selected) => ({
      item: selected.item,
      fromReview: false,
      repeatInSession: false,
      previouslySeen: false
    }))
  );
}

export function RecognitionExercise({ api }: ExerciseProps) {
  const apiRef = useRef(api);
  apiRef.current = api;
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [index, setIndex] = useState(0);
  const [demo, setDemo] = useState(() => api.demoNeeded('recognition') && !api.isBaseline);
  const [correcting, setCorrecting] = useState<RecognitionRating | null>(null);
  const [busy, setBusy] = useState(false);
  const scoredCount = useRef(0);
  const trialId = useRef(api.newTrialId());

  useEffect(() => {
    const current = apiRef.current;
    const skill = current.skills.recognition ?? createSkillState(current.profile.id, 'recognition', 1);
    const band = current.warmup ? warmupBand(skill.band) : skill.band;
    const built = current.isBaseline
      ? baselineQueue(current.pack.recognition, current.seed)
      : buildRecognitionQueue({
          items: current.pack.recognition,
          band,
          usage: current.usage,
          reviewItems: current.reviewItems,
          targetCount: TARGET_ITEMS,
          seed: current.seed,
          sessionStartIso: current.session.startedAt
        });
    setQueue(built);
  }, []);

  const entry = queue[index];

  useEffect(() => {
    if (queue.length > 0 && index >= queue.length) apiRef.current.finishBlock();
  }, [index, queue.length]);

  const next = () => {
    trialId.current = apiRef.current.newTrialId();
    setCorrecting(null);
    if (apiRef.current.budgetReached()) {
      apiRef.current.finishBlock();
      return;
    }
    setIndex((value) => value + 1);
  };

  const record = async (rating: RecognitionRating, corrected: boolean) => {
    if (!entry || busy) return;
    setBusy(true);
    const current = apiRef.current;
    const at = nowIso();
    const existingReview = current.reviewItems.find((item) => item.contentId === entry.item.id);
    const review = updateReviewItem(existingReview, current.profile.id, entry.item.id, rating, at);
    const isWarmup = current.warmup && scoredCount.current < DEFAULT_ADAPTATION.warmupTrials && !entry.repeatInSession;
    const kind = entry.repeatInSession ? 'review-repeat' : isWarmup ? 'warmup' : 'scored';
    let skill: SkillState | undefined;
    if (kind === 'scored' && !entry.fromReview && !current.isBaseline) {
      const base = current.skills.recognition ?? createSkillState(current.profile.id, 'recognition', 1);
      const result = adaptBandSkill(base, { trialId: trialId.current, success: rating === 'smooth', unfinished: false }, { nowIso: at, sessionId: current.session.id });
      skill = result.state;
    }
    if (!entry.repeatInSession) scoredCount.current += 1;
    await current.recordTrial({
      id: trialId.current,
      contentId: entry.item.id,
      contentRevision: entry.item.revision,
      pool: 'practice',
      kind,
      valid: true,
      assisted: false,
      difficulty: { band: entry.item.band },
      outcome: { type: 'recognition', rating, corrected, repeatInSession: entry.repeatInSession, fromReview: entry.fromReview, band: entry.item.band },
      seen: [{ contentId: entry.item.id, revision: entry.item.revision, pool: 'practice' }],
      review,
      skill
    });
    if (rating !== 'smooth' && !current.isBaseline) setQueue((previous) => scheduleRepeat(previous, index, entry.item, current.seed));
    setBusy(false);
    next();
  };

  const rate = (rating: RecognitionRating) => {
    if (rating === 'needs-review') {
      setCorrecting(rating);
      return;
    }
    void record(rating, false);
  };

  if (demo) {
    return (
      <div className="stack grow">
        <span className="pill accent">Practice example · not scored</span>
        <div className="stimulus" aria-live="polite">
          {DEMO_ITEM.text}
        </div>
        <div className="card soft small">
          <strong>Learner:</strong> read it out loud.
          <br />
          <strong>Coach:</strong> tap <em>Smooth</em> if it came out easily, <em>Hesitant</em> if it was correct but took effort, or <em>Needs review</em> if it was
          wrong, skipped or needed help.
        </div>
        <div className="coach-panel">
          <button
            className="btn primary big"
            onClick={() => {
              setDemo(false);
              void apiRef.current.markDemoSeen('recognition');
            }}
          >
            Got it — start
          </button>
        </div>
      </div>
    );
  }

  if (!entry) {
    return <p className="muted">Preparing words…</p>;
  }

  return (
    <div className="stack grow">
      <div className="row">
        {entry.repeatInSession && <span className="pill warn">Second look</span>}
        {entry.fromReview && <span className="pill">Review</span>}
      </div>
      <div className="stimulus" aria-live="polite" lang="en-CA">
        {entry.item.text}
      </div>
      <div className="coach-panel">
        {correcting ? (
          <>
            <div className="card soft">
              <div className="coach-label">Coach</div>
              <p style={{ margin: 0 }}>Say it the right way, then have the learner read it again accurately.</p>
            </div>
            <button className="btn primary big" onClick={() => void record('needs-review', true)} disabled={busy}>
              Reread done ✓
            </button>
          </>
        ) : (
          <>
            <div className="coach-label">Coach: how did it go?</div>
            <div className="rating-buttons">
              <button className="btn" onClick={() => rate('smooth')} disabled={busy}>
                Smooth
                <small>easy, correct</small>
              </button>
              <button className="btn" onClick={() => rate('hesitant')} disabled={busy}>
                Hesitant
                <small>correct, effortful</small>
              </button>
              <button className="btn warn" onClick={() => rate('needs-review')} disabled={busy}>
                Needs review
                <small>wrong or helped</small>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
