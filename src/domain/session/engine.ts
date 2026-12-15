import type { BlockRun, BlockStatus, Mode, SessionRecord } from '../records';
import type { Routine } from './routines';

export interface CreateSessionInput {
  id: string;
  profileId: string;
  routine: Routine;
  mode: Mode;
  nowIso: string;
  warmup: boolean;
}

export function createSession(input: CreateSessionInput): SessionRecord {
  const blocks: BlockRun[] = input.routine.blocks.map((block) => ({
    exercise: block.exercise,
    plannedMs: block.minutes * 60000,
    activeMs: 0,
    status: 'pending',
    trialCount: 0
  }));
  blocks[0] = { ...blocks[0], status: 'active' };
  return {
    id: input.id,
    profileId: input.profileId,
    routineId: input.routine.id,
    routineVersion: input.routine.version,
    mode: input.mode,
    startedAt: input.nowIso,
    updatedAt: input.nowIso,
    activeMs: 0,
    status: 'active',
    blocks,
    currentBlockIndex: 0,
    warmup: input.warmup,
    drillExercise: input.routine.id === 'drill' ? input.routine.blocks[0].exercise : undefined
  };
}

export function isBudgetReached(block: BlockRun): boolean {
  return block.activeMs >= block.plannedMs;
}

export function remainingMs(block: BlockRun): number {
  return Math.max(0, block.plannedMs - block.activeMs);
}

export function withActiveTime(session: SessionRecord, sessionActiveMs: number, blockActiveMs: number, nowIso: string): SessionRecord {
  const blocks = session.blocks.map((block, index) => (index === session.currentBlockIndex ? { ...block, activeMs: blockActiveMs } : block));
  return { ...session, activeMs: sessionActiveMs, blocks, updatedAt: nowIso };
}

export function incrementTrialCount(session: SessionRecord): SessionRecord {
  const blocks = session.blocks.map((block, index) =>
    index === session.currentBlockIndex ? { ...block, trialCount: block.trialCount + 1 } : block
  );
  return { ...session, blocks };
}

export function finishedBlockStatus(block: BlockRun, reason: 'finished' | 'skipped' | 'ended'): BlockStatus {
  if (reason === 'finished') return 'completed';
  if (block.trialCount === 0) return 'skipped';
  return 'partial';
}

export function closeCurrentBlock(session: SessionRecord, reason: 'finished' | 'skipped', nowIso: string): SessionRecord {
  const index = session.currentBlockIndex;
  const blocks = session.blocks.map((block, blockIndex) =>
    blockIndex === index ? { ...block, status: finishedBlockStatus(block, reason) } : block
  );
  const nextIndex = index + 1;
  if (nextIndex >= blocks.length) {
    return { ...session, blocks, status: 'completed', endedAt: nowIso, updatedAt: nowIso, currentBlockIndex: blocks.length - 1 };
  }
  blocks[nextIndex] = { ...blocks[nextIndex], status: 'active' };
  return { ...session, blocks, currentBlockIndex: nextIndex, updatedAt: nowIso };
}

export function endSessionEarly(session: SessionRecord, nowIso: string): SessionRecord {
  const blocks = session.blocks.map((block) => {
    if (block.status === 'active') return { ...block, status: finishedBlockStatus(block, 'ended') };
    if (block.status === 'pending') return { ...block, status: 'skipped' as const };
    return block;
  });
  return { ...session, blocks, status: 'ended_early', endedAt: nowIso, updatedAt: nowIso };
}

export function pauseSession(session: SessionRecord, nowIso: string): SessionRecord {
  if (session.status !== 'active') return session;
  return { ...session, status: 'paused', updatedAt: nowIso };
}

export function resumeSession(session: SessionRecord, nowIso: string): SessionRecord {
  if (session.status !== 'paused') return session;
  return { ...session, status: 'active', updatedAt: nowIso };
}

export function isResumable(session: SessionRecord): boolean {
  return session.status === 'active' || session.status === 'paused';
}

export function sessionPlannedMs(session: SessionRecord): number {
  return session.blocks.reduce((sum, block) => sum + block.plannedMs, 0);
}

export function attemptedBlocks(session: SessionRecord): number {
  return session.blocks.filter((block) => block.status === 'completed' || block.status === 'partial').length;
}
