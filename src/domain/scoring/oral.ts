export type OralScore =
  | { valid: true; correctWords: number; wcpm: number; accuracyPct: number }
  | { valid: false; reason: string };

export const MAX_PLAUSIBLE_WCPM = 400;

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

function validateCounts(attemptedWords: number, errors: number): string | null {
  if (!Number.isInteger(attemptedWords) || attemptedWords <= 0) return 'Words attempted must be a whole number above 0.';
  if (!Number.isInteger(errors) || errors < 0) return 'Errors must be a whole number of 0 or more.';
  if (errors > attemptedWords) return 'Errors cannot exceed words attempted.';
  return null;
}

export function scoreSixtySecondSample(attemptedWords: number, errors: number): OralScore {
  const problem = validateCounts(attemptedWords, errors);
  if (problem) return { valid: false, reason: problem };
  const correctWords = attemptedWords - errors;
  return {
    valid: true,
    correctWords,
    wcpm: correctWords,
    accuracyPct: roundOne((100 * correctWords) / attemptedWords)
  };
}

export function scoreTimedRead(attemptedWords: number, errors: number, durationMs: number): OralScore {
  const problem = validateCounts(attemptedWords, errors);
  if (problem) return { valid: false, reason: problem };
  if (!Number.isFinite(durationMs) || durationMs <= 0) return { valid: false, reason: 'Duration must be above 0.' };
  const correctWords = attemptedWords - errors;
  const wcpm = roundOne((60 * correctWords) / (durationMs / 1000));
  if (wcpm > MAX_PLAUSIBLE_WCPM) return { valid: false, reason: 'The timing looks too short for that many words. Redo the timing.' };
  return {
    valid: true,
    correctWords,
    wcpm,
    accuracyPct: roundOne((100 * correctWords) / attemptedWords)
  };
}

export function practiceGain(firstWcpm: number | undefined, laterWcpm: number | undefined): number | null {
  if (firstWcpm === undefined || laterWcpm === undefined) return null;
  return roundOne(laterWcpm - firstWcpm);
}
