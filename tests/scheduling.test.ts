import { describe, expect, it } from 'vitest';
import type { RecognitionItem, Passage, Band } from '../src/domain/content-types';
import type { ContentUsage, ReviewItem } from '../src/domain/records';
import { selectContent, selectAssessment, countUnseen } from '../src/domain/scheduling/selection';
import { buildRecognitionQueue, scheduleRepeat, updateReviewItem } from '../src/domain/scheduling/review';
import { seededShuffle } from '../src/domain/scheduling/rng';
import { orderChoices } from '../src/domain/scheduling/choices';

function recognition(id: string, band: Band = 1): RecognitionItem {
  return { id, revision: 1, band, pool: 'practice', topic: 'general', locale: 'en-CA', source: 'original', kind: 'recognition', text: id, subtype: 'word' };
}

function usage(contentId: string, lastSeenAt: string): ContentUsage {
  return { id: `p:${contentId}`, profileId: 'p', contentId, revision: 1, pool: 'practice', firstSeenAt: lastSeenAt, lastSeenAt, timesSeen: 1 };
}

function assessment(id: string, band: Band): Passage {
  return {
    id, revision: 1, band, pool: 'assessment', topic: 'x', locale: 'en-CA', source: 'original', kind: 'passage',
    title: id, paragraphs: ['a'], wordCount: 1, wordTokens: ['a'], questions: [], comparableFormGroup: `oral-b${band}`
  };
}

describe('content selection', () => {
  const items = Array.from({ length: 6 }, (_, index) => recognition(`r${index}`));

  it('prefers unseen items, then least recently seen', () => {
    const used = new Map([
      ['r0', usage('r0', '2026-01-02')],
      ['r1', usage('r1', '2026-01-01')],
      ['r2', usage('r2', '2026-01-03')],
      ['r3', usage('r3', '2026-01-04')]
    ]);
    const picked = selectContent(items, { band: 1, pool: 'practice', usage: used, count: 4, seed: 's' });
    expect(picked.slice(0, 2).map((entry) => entry.previouslySeen)).toEqual([false, false]);
    expect(picked.slice(2).map((entry) => entry.item.id)).toEqual(['r1', 'r0']);
  });

  it('is deterministic for a seed', () => {
    const a = selectContent(items, { band: 1, pool: 'practice', usage: new Map(), count: 3, seed: 'x' });
    const b = selectContent(items, { band: 1, pool: 'practice', usage: new Map(), count: 3, seed: 'x' });
    expect(a).toEqual(b);
  });

  it('never recycles assessment content as unseen', () => {
    const pool = [assessment('a1', 2), assessment('a2', 2)];
    const used = new Map([['a1', usage('a1', '2026-01-01')]]);
    expect(selectAssessment(pool, 'oral-b2', used, 's')).toMatchObject({ item: { id: 'a2' }, remainingInGroup: 0, exhausted: false });
    const allUsed = new Map([...used, ['a2', usage('a2', '2026-01-02')]]);
    expect(selectAssessment(pool, 'oral-b2', allUsed, 's')).toEqual({ item: null, remainingInGroup: 0, exhausted: true });
    expect(selectContent(pool, { band: 2, pool: 'assessment', usage: allUsed, count: 2, seed: 's' })).toEqual([]);
  });

  it('keeps four sessions in one visit on fresh assessment passages', () => {
    const pool = [1, 2, 3, 4, 5].map((n) => assessment(`a${n}`, 2));
    const used = new Map<string, ContentUsage>();
    const seenIds: string[] = [];
    for (let session = 0; session < 4; session += 1) {
      const pick = selectAssessment(pool, 'oral-b2', used, `session-${session}`);
      expect(pick.item).not.toBeNull();
      seenIds.push(pick.item!.id);
      used.set(pick.item!.id, usage(pick.item!.id, `2026-01-0${session + 1}`));
    }
    expect(new Set(seenIds).size).toBe(4);
    expect(countUnseen(pool, 'assessment', used)).toBe(1);
  });
});

describe('review scheduling', () => {
  it('creates review items only for hesitant or missed words', () => {
    expect(updateReviewItem(undefined, 'p', 'r1', 'smooth', 'now')).toBeNull();
    expect(updateReviewItem(undefined, 'p', 'r1', 'hesitant', 'now')?.status).toBe('hesitant');
  });

  it('marks an item learned after two smooth reads in a row', () => {
    let item = updateReviewItem(undefined, 'p', 'r1', 'needs-review', 't1')!;
    item = updateReviewItem(item, 'p', 'r1', 'smooth', 't2')!;
    expect(item.status).toBe('needs-review');
    item = updateReviewItem(item, 'p', 'r1', 'smooth', 't3')!;
    expect(item.status).toBe('learned');
  });

  it('mixes about 25% due review into a new visit', () => {
    const items = Array.from({ length: 40 }, (_, index) => recognition(`r${index}`));
    const reviews: ReviewItem[] = Array.from({ length: 10 }, (_, index) => ({
      id: `p:r${index}`, profileId: 'p', contentId: `r${index}`, status: 'needs-review', lastSeenAt: '2026-01-01', attempts: 1, smoothStreak: 0
    }));
    const used = new Map(items.slice(0, 10).map((item) => [item.id, usage(item.id, '2026-01-01')]));
    const queue = buildRecognitionQueue({ items, band: 1, usage: used, reviewItems: reviews, targetCount: 20, seed: 'v', sessionStartIso: '2026-02-01' });
    expect(queue).toHaveLength(20);
    expect(queue.filter((entry) => entry.fromReview)).toHaveLength(5);
    expect(new Set(queue.map((entry) => entry.item.id)).size).toBe(20);
  });

  it('reinserts a missed word 3 to 8 items later, at most twice', () => {
    const items = Array.from({ length: 20 }, (_, index) => recognition(`r${index}`));
    let queue = items.map((item) => ({ item, fromReview: false, repeatInSession: false, previouslySeen: false }));
    queue = scheduleRepeat(queue, 0, items[0], 'seed');
    const position = queue.findIndex((entry, index) => index > 0 && entry.item.id === 'r0');
    expect(position).toBeGreaterThanOrEqual(4);
    expect(position).toBeLessThanOrEqual(9);
    queue = scheduleRepeat(queue, position, items[0], 'seed');
    const capped = scheduleRepeat(queue, position + 1, items[0], 'seed');
    expect(capped.filter((entry) => entry.repeatInSession)).toHaveLength(2);
  });
});

describe('deterministic randomisation', () => {
  it('shuffles the same way for a seed and keeps all choices', () => {
    expect(seededShuffle([1, 2, 3, 4, 5], 'a')).toEqual(seededShuffle([1, 2, 3, 4, 5], 'a'));
    const question = {
      id: 'q', prompt: 'p', correctChoiceId: 'a', explanation: '', type: 'detail' as const,
      choices: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }]
    };
    const ordered = orderChoices(question, 'trial-1');
    expect(ordered.map((choice) => choice.id).sort()).toEqual(['a', 'b', 'c']);
    expect(orderChoices(question, 'trial-1')).toEqual(ordered);
  });
});
