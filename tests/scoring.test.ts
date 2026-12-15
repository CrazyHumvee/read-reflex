import { describe, expect, it } from 'vitest';
import { scoreSixtySecondSample, scoreTimedRead, practiceGain } from '../src/domain/scoring/oral';
import { median, canShowTrend } from '../src/domain/scoring/stats';

describe('oral scoring', () => {
  it('scores 120 attempted words with 3 errors as 117 WCPM and 97.5% accuracy', () => {
    expect(scoreSixtySecondSample(120, 3)).toEqual({ valid: true, correctWords: 117, wcpm: 117, accuracyPct: 97.5 });
  });

  it.each([
    [0, 0],
    [-5, 0],
    [10, -1],
    [10, 11],
    [10.5, 1]
  ])('rejects attempted=%s errors=%s', (attempted, errors) => {
    expect(scoreSixtySecondSample(attempted, errors).valid).toBe(false);
  });

  it('scales full-passage reads by duration', () => {
    const score = scoreTimedRead(150, 6, 90000);
    expect(score).toEqual({ valid: true, correctWords: 144, wcpm: 96, accuracyPct: 96 });
  });

  it('rejects zero and negative durations', () => {
    expect(scoreTimedRead(100, 0, 0).valid).toBe(false);
    expect(scoreTimedRead(100, 0, -10).valid).toBe(false);
    expect(scoreTimedRead(100, 0, Number.NaN).valid).toBe(false);
  });

  it('rejects implausibly fast timed reads', () => {
    expect(scoreTimedRead(122, 2, 3000).valid).toBe(false);
    expect(scoreTimedRead(400, 0, 60000).valid).toBe(true);
  });

  it('computes practice gain only when both reads exist', () => {
    expect(practiceGain(80, 95.5)).toBe(15.5);
    expect(practiceGain(undefined, 95)).toBeNull();
  });
});

describe('stats', () => {
  it('computes medians', () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });

  it('requires three comparable points before a trend', () => {
    expect(canShowTrend(2)).toBe(false);
    expect(canShowTrend(3)).toBe(true);
  });
});
