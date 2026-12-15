import type { Band } from '../content-types';
import type { RecognitionRating, SentenceSettings } from '../records';
import { calibrateMsPerWord, type CalibrationSample } from './adapt';
import { DEFAULT_ADAPTATION, type AdaptationConfig } from './config';

export interface BaselineInput {
  recognition: { band: Band; rating: RecognitionRating }[];
  sentences: (CalibrationSample & { correct: boolean })[];
  functional: { independentSuccess: boolean }[];
  oral?: { accuracyPct?: number; comprehensionCorrect: number; comprehensionTotal: number };
}

export interface InitialLevels {
  recognitionBand: Band;
  sentence: SentenceSettings;
  functionalBand: Band;
  passageBand: Band;
  notes: string[];
}

export function conservativeLevels(config: AdaptationConfig = DEFAULT_ADAPTATION): InitialLevels {
  return {
    recognitionBand: 1,
    sentence: { band: 1, msPerWord: config.defaultMsPerWord, selfPaced: false },
    functionalBand: 1,
    passageBand: 1,
    notes: ['Starting check skipped: using easy starting levels. They adjust automatically.']
  };
}

function recognitionBand(results: BaselineInput['recognition']): Band {
  for (const band of [3, 2] as Band[]) {
    const atBand = results.filter((result) => result.band === band);
    if (atBand.length < 3) continue;
    const smooth = atBand.filter((result) => result.rating === 'smooth').length;
    if (smooth / atBand.length >= 0.75) return band;
  }
  return 1;
}

export function pickInitialLevels(input: BaselineInput, config: AdaptationConfig = DEFAULT_ADAPTATION): InitialLevels {
  const notes: string[] = [];
  const calibration = calibrateMsPerWord(input.sentences, config);
  if (!calibration.reliable) notes.push('Not enough sentence timings: using the default exposure of about 6 seconds for 7 words.');
  const answered = input.sentences.length;
  const correct = input.sentences.filter((sample) => sample.correct).length;
  const sentenceAccuracy = answered === 0 ? 0 : correct / answered;
  const selfPaced = answered >= 4 && sentenceAccuracy < 0.6;
  if (selfPaced) notes.push('Sentence answers were often wrong even without a time limit: sentences start untimed. Extra coaching support may help.');
  const sentenceBand: Band = sentenceAccuracy >= 0.85 ? 2 : 1;

  const functionalSolved = input.functional.filter((result) => result.independentSuccess).length;
  const functionalBand: Band = input.functional.length >= 4 && functionalSolved / input.functional.length >= 0.8 ? 2 : 1;

  let passageBand: Band = 1;
  if (input.oral && input.oral.accuracyPct !== undefined) {
    const comprehension = input.oral.comprehensionTotal === 0 ? 0 : input.oral.comprehensionCorrect / input.oral.comprehensionTotal;
    if (input.oral.accuracyPct >= 97 && comprehension >= 0.66) passageBand = 3;
    else if (input.oral.accuracyPct >= 93) passageBand = 2;
    else notes.push('Oral reading accuracy was below 93%: passages start at the easiest band.');
  }

  return {
    recognitionBand: recognitionBand(input.recognition),
    sentence: { band: sentenceBand, msPerWord: calibration.msPerWord, selfPaced },
    functionalBand,
    passageBand,
    notes
  };
}
