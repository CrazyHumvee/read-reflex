import { describe, expect, it } from 'vitest';
import { openAppDb } from '../src/storage/db';
import { Repository } from '../src/storage/repository';
import { createSession, incrementTrialCount } from '../src/domain/session/engine';
import { ROUTINES } from '../src/domain/session/routines';
import type { TrialRecord } from '../src/domain/records';

let counter = 0;
async function freshRepo() {
  counter += 1;
  const name = `test-db-${counter}-${Math.random()}`;
  return { name, repo: new Repository(await openAppDb(name)) };
}

function trial(id: string, sessionId: string): TrialRecord {
  return {
    id, profileId: 'p', sessionId, blockIndex: 2, exercise: 'sentence', mode: 'coach', contentId: 'sen-1', contentRevision: 1,
    pool: 'practice', createdAt: '2026-12-15T10:00:00Z', kind: 'scored', valid: true, assisted: false, difficulty: { band: 1 },
    outcome: { type: 'sentence', timed: true, calibration: false, wordCount: 6, band: 1, correct: true, unfinished: false }
  };
}

describe('repository', () => {
  it('records a trial atomically with session and content usage, and ignores duplicates', async () => {
    const { repo } = await freshRepo();
    const session = incrementTrialCount(createSession({ id: 's1', profileId: 'p', routine: ROUTINES.default, mode: 'coach', nowIso: '2026-12-15T10:00:00Z', warmup: false }));
    const write = { trial: trial('t1', 's1'), session, seen: [{ contentId: 'sen-1', revision: 1, pool: 'practice' as const }] };
    expect(await repo.recordTrial(write)).toBe('recorded');
    expect(await repo.recordTrial(write)).toBe('duplicate');
    expect(await repo.listTrials('p')).toHaveLength(1);
    expect((await repo.getUsageMap('p')).get('sen-1')?.timesSeen).toBe(1);
    expect((await repo.getSession('s1'))?.blocks[0].trialCount).toBe(1);
  });

  it('persists across reopening the database', async () => {
    const { name, repo } = await freshRepo();
    const session = createSession({ id: 's2', profileId: 'p', routine: ROUTINES.default, mode: 'coach', nowIso: '2026-12-15T10:00:00Z', warmup: false });
    await repo.recordTrial({ trial: trial('t2', 's2'), session });
    const reopened = new Repository(await openAppDb(name));
    expect(await reopened.listTrials('p')).toHaveLength(1);
    expect(await reopened.findResumableSession('p')).toMatchObject({ id: 's2' });
  });

  it('exports, deletes and restores everything', async () => {
    const { repo } = await freshRepo();
    const session = createSession({ id: 's3', profileId: 'p', routine: ROUTINES.default, mode: 'coach', nowIso: '2026-12-15T10:00:00Z', warmup: false });
    await repo.recordTrial({ trial: trial('t3', 's3'), session });
    const dump = await repo.dumpAll();
    await repo.deleteAll();
    expect(await repo.listTrials('p')).toHaveLength(0);
    await repo.restoreAll(dump);
    expect(await repo.listTrials('p')).toHaveLength(1);
  });
});
