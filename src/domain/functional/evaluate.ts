import type { FunctionalTask } from '../content-types';
import type { FunctionalAction } from '../records';

export interface FunctionalProgress {
  completedSteps: number[];
}

export interface ActionInput {
  controlId: string;
  holdMs?: number;
}

export interface ActionResult {
  verdict: FunctionalAction['verdict'];
  progress: FunctionalProgress;
  complete: boolean;
}

export const EMPTY_PROGRESS: FunctionalProgress = { completedSteps: [] };

function candidateSteps(task: FunctionalTask, progress: FunctionalProgress): number[] {
  const remaining = task.requiredSequence.map((_, index) => index).filter((index) => !progress.completedSteps.includes(index));
  if (task.requiredSequence.some((step) => step.group !== undefined)) {
    const groupOf = (index: number) => task.requiredSequence[index].group ?? 0;
    const lowest = Math.min(...remaining.map(groupOf));
    return remaining.filter((index) => groupOf(index) === lowest);
  }
  if (task.orderMatters) {
    const next = progress.completedSteps.length;
    return next < task.requiredSequence.length ? [next] : [];
  }
  return remaining;
}

export function isTaskComplete(task: FunctionalTask, progress: FunctionalProgress): boolean {
  return progress.completedSteps.length >= task.requiredSequence.length;
}

export function evaluateAction(task: FunctionalTask, progress: FunctionalProgress, action: ActionInput): ActionResult {
  const steps = candidateSteps(task, progress);
  const matchingStep = steps.find((index) => task.requiredSequence[index].controlId === action.controlId);
  if (matchingStep !== undefined) {
    const step = task.requiredSequence[matchingStep];
    if (step.minHoldMs !== undefined && (action.holdMs ?? 0) < step.minHoldMs) {
      return { verdict: 'too-short', progress, complete: false };
    }
    const next = { completedSteps: [...progress.completedSteps, matchingStep] };
    return { verdict: 'progress', progress: next, complete: isTaskComplete(task, next) };
  }
  const alreadyDone = progress.completedSteps.some((index) => task.requiredSequence[index].controlId === action.controlId);
  const neutral = task.neutralControlIds.includes(action.controlId);
  if (neutral || alreadyDone) return { verdict: 'neutral', progress, complete: false };
  return { verdict: 'incorrect', progress, complete: false };
}

export function isErrorVerdict(verdict: FunctionalAction['verdict']): boolean {
  return verdict === 'incorrect' || verdict === 'too-short';
}

export function requiredHoldMs(task: FunctionalTask, controlId: string): number | undefined {
  const holds = task.requiredSequence.filter((step) => step.controlId === controlId && step.minHoldMs !== undefined);
  if (holds.length === 0) return undefined;
  return Math.max(...holds.map((step) => step.minHoldMs ?? 0));
}
