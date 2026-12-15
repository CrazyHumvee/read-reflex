import type { MonotonicClock } from './clock';

export class ActiveTimer {
  private accumulatedMs: number;
  private runningSince: number | null = null;

  constructor(
    private readonly clock: MonotonicClock,
    initialMs = 0
  ) {
    this.accumulatedMs = Math.max(0, initialMs);
  }

  get running(): boolean {
    return this.runningSince !== null;
  }

  start(): void {
    if (this.runningSince === null) this.runningSince = this.clock.now();
  }

  pause(): void {
    if (this.runningSince === null) return;
    const delta = this.clock.now() - this.runningSince;
    this.accumulatedMs += Math.max(0, delta);
    this.runningSince = null;
  }

  elapsedMs(): number {
    if (this.runningSince === null) return this.accumulatedMs;
    return this.accumulatedMs + Math.max(0, this.clock.now() - this.runningSince);
  }

  reset(initialMs = 0): void {
    this.accumulatedMs = Math.max(0, initialMs);
    this.runningSince = null;
  }
}
