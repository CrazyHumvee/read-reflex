import type { Band, ContentBase, Pool } from '../content-types';
import type { ContentUsage } from '../records';
import { seededShuffle } from './rng';

export type UsageMap = ReadonlyMap<string, ContentUsage>;

export interface SelectionRequest {
  band: Band;
  pool: Pool;
  usage: UsageMap;
  exclude?: ReadonlySet<string>;
  count: number;
  seed: string;
  allowRepeats?: boolean;
}

export interface Selected<T> {
  item: T;
  previouslySeen: boolean;
}

function byLeastRecent(usage: UsageMap) {
  return (a: ContentBase, b: ContentBase) => {
    const aSeen = usage.get(a.id)?.lastSeenAt ?? '';
    const bSeen = usage.get(b.id)?.lastSeenAt ?? '';
    return aSeen.localeCompare(bSeen);
  };
}

export function selectContent<T extends ContentBase>(items: readonly T[], request: SelectionRequest): Selected<T>[] {
  const exclude = request.exclude ?? new Set<string>();
  const candidates = items.filter((item) => item.pool === request.pool && item.band === request.band && !exclude.has(item.id));
  const unseen = seededShuffle(
    candidates.filter((item) => !request.usage.has(item.id)),
    request.seed
  );
  const picked: Selected<T>[] = unseen.slice(0, request.count).map((item) => ({ item, previouslySeen: false }));
  const repeatsAllowed = request.allowRepeats ?? request.pool === 'practice';
  if (picked.length >= request.count || !repeatsAllowed) return picked;
  const seen = candidates.filter((item) => request.usage.has(item.id)).sort(byLeastRecent(request.usage));
  for (const item of seen) {
    if (picked.length >= request.count) break;
    picked.push({ item, previouslySeen: true });
  }
  return picked;
}

export interface AssessmentPick<T> {
  item: T | null;
  remainingInGroup: number;
  exhausted: boolean;
}

export function selectAssessment<T extends ContentBase & { comparableFormGroup?: string }>(
  items: readonly T[],
  formGroup: string,
  usage: UsageMap,
  seed: string,
  exclude: ReadonlySet<string> = new Set()
): AssessmentPick<T> {
  const fresh = items.filter(
    (item) => item.pool === 'assessment' && (item.comparableFormGroup ?? `band-${item.band}`) === formGroup && !usage.has(item.id) && !exclude.has(item.id)
  );
  if (fresh.length === 0) return { item: null, remainingInGroup: 0, exhausted: true };
  const [item] = seededShuffle(fresh, seed);
  return { item, remainingInGroup: fresh.length - 1, exhausted: false };
}

export function countUnseen<T extends ContentBase>(items: readonly T[], pool: Pool, usage: UsageMap, band?: Band): number {
  return items.filter((item) => item.pool === pool && (band === undefined || item.band === band) && !usage.has(item.id)).length;
}

export function warmupBand(band: Band): Band {
  return Math.max(1, band - 1) as Band;
}
