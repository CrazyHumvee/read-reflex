import type { TrialRecord, FunctionalOutcome, SentenceOutcome, RecognitionOutcome } from '../records';
import { ratio, median, type Ratio } from './stats';

export function isScoredFirstAttempt(trial: TrialRecord): boolean {
  return trial.kind === 'scored' && trial.valid && !trial.assisted;
}

function functionalOutcome(trial: TrialRecord): FunctionalOutcome | null {
  return trial.outcome.type === 'functional' ? trial.outcome : null;
}

function sentenceOutcome(trial: TrialRecord): SentenceOutcome | null {
  return trial.outcome.type === 'sentence' ? trial.outcome : null;
}

function recognitionOutcome(trial: TrialRecord): RecognitionOutcome | null {
  return trial.outcome.type === 'recognition' ? trial.outcome : null;
}

export interface FunctionalFilter {
  heldOut?: boolean;
  previouslySeen?: boolean;
  band?: number;
  templateId?: string;
}

function matchesFunctional(outcome: FunctionalOutcome, filter: FunctionalFilter): boolean {
  if (filter.heldOut !== undefined && outcome.heldOut !== filter.heldOut) return false;
  if (filter.previouslySeen !== undefined && outcome.previouslySeen !== filter.previouslySeen) return false;
  if (filter.band !== undefined && outcome.band !== filter.band) return false;
  if (filter.templateId !== undefined && outcome.templateId !== filter.templateId) return false;
  return true;
}

export function independentFunctionalSuccess(trials: TrialRecord[], filter: FunctionalFilter = {}): Ratio {
  let solved = 0;
  let total = 0;
  for (const trial of trials) {
    if (!isScoredFirstAttempt(trial)) continue;
    const outcome = functionalOutcome(trial);
    if (!outcome || !matchesFunctional(outcome, filter)) continue;
    total += 1;
    if (outcome.independentSuccess) solved += 1;
  }
  return ratio(solved, total);
}

export function functionalMedianLatencyMs(trials: TrialRecord[], filter: FunctionalFilter = {}): number | null {
  const latencies: number[] = [];
  for (const trial of trials) {
    if (!isScoredFirstAttempt(trial)) continue;
    const outcome = functionalOutcome(trial);
    if (!outcome || !matchesFunctional(outcome, filter) || !outcome.independentSuccess) continue;
    latencies.push(outcome.latencyMs);
  }
  return median(latencies);
}

export interface SentenceMetrics {
  timedCorrect: Ratio;
  comprehensionWhenRead: Ratio;
  unfinished: number;
  selfPacedCorrect: Ratio;
}

export function sentenceMetrics(trials: TrialRecord[]): SentenceMetrics {
  let timedCorrect = 0;
  let timedTotal = 0;
  let answeredCorrect = 0;
  let answeredTotal = 0;
  let unfinished = 0;
  let selfCorrect = 0;
  let selfTotal = 0;
  for (const trial of trials) {
    if (!isScoredFirstAttempt(trial)) continue;
    const outcome = sentenceOutcome(trial);
    if (!outcome || outcome.calibration) continue;
    if (outcome.timed) {
      timedTotal += 1;
      if (outcome.correct) timedCorrect += 1;
      if (outcome.unfinished) unfinished += 1;
      else {
        answeredTotal += 1;
        if (outcome.correct) answeredCorrect += 1;
      }
    } else {
      selfTotal += 1;
      if (outcome.correct) selfCorrect += 1;
    }
  }
  return {
    timedCorrect: ratio(timedCorrect, timedTotal),
    comprehensionWhenRead: ratio(answeredCorrect, answeredTotal),
    unfinished,
    selfPacedCorrect: ratio(selfCorrect, selfTotal)
  };
}

export interface RecognitionMetrics {
  initialCorrect: Ratio;
  smooth: Ratio;
}

export function recognitionMetrics(trials: TrialRecord[], options: { fromReview?: boolean } = {}): RecognitionMetrics {
  let correct = 0;
  let smooth = 0;
  let total = 0;
  for (const trial of trials) {
    if (trial.kind !== 'scored' || !trial.valid) continue;
    const outcome = recognitionOutcome(trial);
    if (!outcome) continue;
    if (options.fromReview !== undefined && outcome.fromReview !== options.fromReview) continue;
    total += 1;
    if (outcome.rating !== 'needs-review') correct += 1;
    if (outcome.rating === 'smooth') smooth += 1;
  }
  return { initialCorrect: ratio(correct, total), smooth: ratio(smooth, total) };
}

export function comprehensionRatio(trials: TrialRecord[], context: 'repeated-reading' | 'assessment'): Ratio {
  let correct = 0;
  let total = 0;
  for (const trial of trials) {
    if (trial.outcome.type !== 'comprehension' || trial.outcome.context !== context) continue;
    if (trial.kind !== 'scored' || !trial.valid) continue;
    total += 1;
    if (trial.outcome.correct) correct += 1;
  }
  return ratio(correct, total);
}
