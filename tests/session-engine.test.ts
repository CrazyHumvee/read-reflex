import { describe, expect, it } from 'vitest';
import { createSession, closeCurrentBlock, endSessionEarly, incrementTrialCount, isBudgetReached, withActiveTime } from '../src/domain/session/engine';
import { ROUTINES, routineMinutes } from '../src/domain/session/routines';

const base = { id: 's1', profileId: 'p', mode: 'coach' as const, nowIso: '2026-12-15T10:00:00Z', warmup: false };

describe('routines', () => {
  it('default and awareness routines are 30 minutes', () => {
    expect(routineMinutes(ROUTINES.default)).toBe(30);
    expect(routineMinutes(ROUTINES.awareness)).toBe(30);
  });
});

describe('session engine', () => {
  it('walks through all five blocks to completion', () => {
    let session = createSession({ ...base, routine: ROUTINES.default });
    for (let index = 0; index < 5; index += 1) {
      session = incrementTrialCount(session);
      session = closeCurrentBlock(session, 'finished', base.nowIso);
    }
    expect(session.status).toBe('completed');
    expect(session.blocks.every((block) => block.status === 'completed')).toBe(true);
  });

  it('marks skipped and partial blocks explicitly', () => {
    let session = createSession({ ...base, routine: ROUTINES.default });
    session = closeCurrentBlock(session, 'skipped', base.nowIso);
    session = incrementTrialCount(session);
    session = closeCurrentBlock(session, 'skipped', base.nowIso);
    session = incrementTrialCount(session);
    session = endSessionEarly(session, base.nowIso);
    expect(session.blocks.map((block) => block.status)).toEqual(['skipped', 'partial', 'partial', 'skipped', 'skipped']);
    expect(session.status).toBe('ended_early');
  });

  it('reports the time budget per block', () => {
    let session = createSession({ ...base, routine: ROUTINES.default });
    session = withActiveTime(session, 299000, 299000, base.nowIso);
    expect(isBudgetReached(session.blocks[0])).toBe(false);
    session = withActiveTime(session, 300000, 300000, base.nowIso);
    expect(isBudgetReached(session.blocks[0])).toBe(true);
  });
});
