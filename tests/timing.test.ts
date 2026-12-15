import { describe, expect, it } from 'vitest';
import { FakeClock } from '../src/domain/timing/clock';
import { ActiveTimer } from '../src/domain/timing/active-timer';
import { exposureToleranceMs, isExposureWithinTolerance, planExposure } from '../src/domain/timing/exposure';
import { isLongGap } from '../src/domain/timing/dates';

describe('ActiveTimer', () => {
  it('excludes paused time', () => {
    const clock = new FakeClock();
    const timer = new ActiveTimer(clock);
    timer.start();
    clock.advance(5000);
    timer.pause();
    clock.advance(60000);
    timer.start();
    clock.advance(2000);
    expect(timer.elapsedMs()).toBe(7000);
  });

  it('resumes from persisted time', () => {
    const clock = new FakeClock(1000);
    const timer = new ActiveTimer(clock, 30000);
    timer.start();
    clock.advance(500);
    expect(timer.elapsedMs()).toBe(30500);
  });

  it('ignores double start and double pause', () => {
    const clock = new FakeClock();
    const timer = new ActiveTimer(clock);
    timer.start();
    clock.advance(100);
    timer.start();
    clock.advance(100);
    timer.pause();
    timer.pause();
    expect(timer.elapsedMs()).toBe(200);
  });
});

describe('exposure', () => {
  it('uses the greater of 250 ms or 10% as tolerance', () => {
    expect(exposureToleranceMs(2000)).toBe(250);
    expect(exposureToleranceMs(6000)).toBe(600);
  });

  it('accepts boundaries and rejects just outside', () => {
    expect(isExposureWithinTolerance(2000, 2250)).toBe(true);
    expect(isExposureWithinTolerance(2000, 2251)).toBe(false);
    expect(isExposureWithinTolerance(6000, 5400)).toBe(true);
    expect(isExposureWithinTolerance(6000, 5399)).toBe(false);
    expect(isExposureWithinTolerance(6000, 0)).toBe(false);
  });

  it('is proportional to length with a 2 s floor', () => {
    expect(planExposure(7, 850, false)).toEqual({ timed: true, plannedMs: 6000 });
    expect(planExposure(2, 300, false)).toEqual({ timed: true, plannedMs: 2000 });
  });

  it('switches to self-paced above the 15 s cap instead of enforcing it', () => {
    expect(planExposure(20, 900, false)).toEqual({ timed: false, plannedMs: 18000 });
    expect(planExposure(5, 500, true).timed).toBe(false);
  });
});

describe('long gaps', () => {
  it('flags gaps of 14 days or more', () => {
    expect(isLongGap('2026-01-01T12:00:00Z', '2026-01-15T12:00:00Z')).toBe(true);
    expect(isLongGap('2026-01-01T12:00:00Z', '2026-01-14T11:00:00Z')).toBe(false);
    expect(isLongGap(undefined, '2026-01-15T12:00:00Z')).toBe(false);
  });
});
