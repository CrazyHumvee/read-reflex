export interface Ratio {
  numerator: number;
  denominator: number;
}

export function ratio(numerator: number, denominator: number): Ratio {
  return { numerator, denominator };
}

export function formatRatio(value: Ratio): string {
  if (value.denominator === 0) return 'No data yet';
  return `${value.numerator} of ${value.denominator}`;
}

export function percent(value: Ratio): number | null {
  if (value.denominator === 0) return null;
  return Math.round((100 * value.numerator) / value.denominator);
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

export const MIN_POINTS_FOR_TREND = 3;

export function canShowTrend(pointCount: number): boolean {
  return pointCount >= MIN_POINTS_FOR_TREND;
}
