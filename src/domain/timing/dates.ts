export const DAY_MS = 24 * 60 * 60 * 1000;

export function daysBetween(earlierIso: string, laterIso: string): number {
  const diff = Date.parse(laterIso) - Date.parse(earlierIso);
  if (!Number.isFinite(diff)) return 0;
  return diff / DAY_MS;
}

export const LONG_GAP_DAYS = 14;

export function isLongGap(lastSessionIso: string | undefined, nowIso: string): boolean {
  if (!lastSessionIso) return false;
  return daysBetween(lastSessionIso, nowIso) >= LONG_GAP_DAYS;
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds} s`;
  if (seconds === 0) return `${minutes} min`;
  return `${minutes} min ${seconds} s`;
}

export function formatMinutes(ms: number): string {
  return `${Math.round(ms / 60000)} min`;
}

export function formatLocalDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}
