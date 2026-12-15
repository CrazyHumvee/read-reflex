export const MIN_EXPOSURE_MS = 2000;
export const MAX_TIMED_EXPOSURE_MS = 15000;

export function exposureToleranceMs(plannedMs: number): number {
  return Math.max(250, plannedMs * 0.1);
}

export function isExposureWithinTolerance(plannedMs: number, observedMs: number): boolean {
  if (!Number.isFinite(observedMs) || observedMs <= 0) return false;
  return Math.abs(observedMs - plannedMs) <= exposureToleranceMs(plannedMs);
}

export function roundTo100(ms: number): number {
  return Math.round(ms / 100) * 100;
}

export interface ExposurePlan {
  timed: boolean;
  plannedMs: number;
}

export function planExposure(wordCount: number, msPerWord: number, selfPaced: boolean): ExposurePlan {
  const raw = roundTo100(wordCount * msPerWord);
  const plannedMs = Math.max(MIN_EXPOSURE_MS, raw);
  if (selfPaced || plannedMs > MAX_TIMED_EXPOSURE_MS) return { timed: false, plannedMs };
  return { timed: true, plannedMs };
}
