export interface AdaptationConfig {
  windowSize: number;
  increaseMinSuccesses: number;
  maintainMinSuccesses: number;
  exposureStepFraction: number;
  minMsPerWord: number;
  maxMsPerWord: number;
  defaultMsPerWord: number;
  unfinishedLookback: number;
  unfinishedTrigger: number;
  calibrationBuffer: number;
  calibrationMinSamples: number;
  warmupTrials: number;
}

export const DEFAULT_ADAPTATION: AdaptationConfig = {
  windowSize: 10,
  increaseMinSuccesses: 9,
  maintainMinSuccesses: 7,
  exposureStepFraction: 0.1,
  minMsPerWord: 250,
  maxMsPerWord: 2000,
  defaultMsPerWord: 850,
  unfinishedLookback: 3,
  unfinishedTrigger: 2,
  calibrationBuffer: 1.3,
  calibrationMinSamples: 4,
  warmupTrials: 3
};
