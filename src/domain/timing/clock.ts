export interface MonotonicClock {
  now(): number;
}

export const systemClock: MonotonicClock = {
  now: () => performance.now()
};

export class FakeClock implements MonotonicClock {
  private current: number;

  constructor(start = 0) {
    this.current = start;
  }

  now(): number {
    return this.current;
  }

  advance(ms: number): void {
    if (ms < 0) throw new Error('FakeClock cannot move backwards');
    this.current += ms;
  }
}
