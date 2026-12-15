import type { RecognitionItem, Band } from '../content-types';
import type { RecognitionRating, ReviewItem } from '../records';
import { createRng, randomInt, seededShuffle } from './rng';
import { selectContent, type UsageMap } from './selection';

export const REVIEW_FRACTION = 0.25;
export const MAX_REPEATS_PER_SESSION = 2;

export function updateReviewItem(
  existing: ReviewItem | undefined,
  profileId: string,
  contentId: string,
  rating: RecognitionRating,
  nowIso: string
): ReviewItem | null {
  if (!existing && rating === 'smooth') return null;
  const base: ReviewItem = existing ?? {
    id: `${profileId}:${contentId}`,
    profileId,
    contentId,
    status: 'needs-review',
    lastSeenAt: nowIso,
    attempts: 0,
    smoothStreak: 0
  };
  const attempts = base.attempts + 1;
  if (rating === 'needs-review') return { ...base, status: 'needs-review', attempts, lastSeenAt: nowIso, smoothStreak: 0 };
  if (rating === 'hesitant') return { ...base, status: 'hesitant', attempts, lastSeenAt: nowIso, smoothStreak: 0 };
  const smoothStreak = base.smoothStreak + 1;
  return { ...base, attempts, lastSeenAt: nowIso, smoothStreak, status: smoothStreak >= 2 ? 'learned' : base.status };
}

export interface QueueEntry {
  item: RecognitionItem;
  fromReview: boolean;
  repeatInSession: boolean;
  previouslySeen: boolean;
}

export interface RecognitionQueueRequest {
  items: readonly RecognitionItem[];
  band: Band;
  usage: UsageMap;
  reviewItems: readonly ReviewItem[];
  targetCount: number;
  seed: string;
  sessionStartIso: string;
}

export function buildRecognitionQueue(request: RecognitionQueueRequest): QueueEntry[] {
  const byId = new Map(request.items.map((item) => [item.id, item]));
  const due = request.reviewItems
    .filter((review) => review.status !== 'learned' && review.lastSeenAt < request.sessionStartIso && byId.has(review.contentId))
    .sort((a, b) => (a.status === b.status ? a.lastSeenAt.localeCompare(b.lastSeenAt) : a.status === 'needs-review' ? -1 : 1));
  const reviewCount = Math.min(due.length, Math.round(request.targetCount * REVIEW_FRACTION));
  const reviewEntries: QueueEntry[] = due.slice(0, reviewCount).map((review) => ({
    item: byId.get(review.contentId)!,
    fromReview: true,
    repeatInSession: false,
    previouslySeen: true
  }));
  const exclude = new Set(reviewEntries.map((entry) => entry.item.id));
  const fresh = selectContent(request.items, {
    band: request.band,
    pool: 'practice',
    usage: request.usage,
    exclude,
    count: request.targetCount - reviewEntries.length,
    seed: request.seed
  }).map((selected) => ({ item: selected.item, fromReview: false, repeatInSession: false, previouslySeen: selected.previouslySeen }));
  const mixed = seededShuffle([...reviewEntries, ...fresh], `${request.seed}:mix`);
  return mixed;
}

export function scheduleRepeat(queue: readonly QueueEntry[], currentIndex: number, entry: RecognitionItem, seed: string): QueueEntry[] {
  const repeats = queue.filter((queued) => queued.item.id === entry.id && queued.repeatInSession).length;
  if (repeats >= MAX_REPEATS_PER_SESSION) return [...queue];
  const random = createRng(`${seed}:${entry.id}:${currentIndex}`);
  const gap = randomInt(random, 3, 8);
  const insertAt = Math.min(queue.length, currentIndex + 1 + gap);
  const next = [...queue];
  next.splice(insertAt, 0, { item: entry, fromReview: false, repeatInSession: true, previouslySeen: true });
  return next;
}
