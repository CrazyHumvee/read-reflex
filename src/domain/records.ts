import type { Band, Pool } from './content-types';

export type Mode = 'coach' | 'solo';
export type ExerciseKind = 'recognition' | 'repeated-reading' | 'sentence' | 'functional' | 'assessment';
export type SkillKind = 'recognition' | 'passage' | 'sentence' | 'functional';
export type RoutineId = 'default' | 'awareness' | 'quick' | 'baseline' | 'drill';

export interface Profile {
  id: string;
  nickname: string;
  ageBand: '13-15';
  mode: Mode;
  createdAt: string;
  topicPreferences: string[];
  baselineStatus: 'pending' | 'completed' | 'skipped';
  seenDemos: ExerciseKind[];
}

export type BlockStatus = 'pending' | 'active' | 'completed' | 'partial' | 'skipped';

export interface BlockRun {
  exercise: ExerciseKind;
  plannedMs: number;
  activeMs: number;
  status: BlockStatus;
  trialCount: number;
}

export type SessionStatus = 'active' | 'paused' | 'completed' | 'ended_early';

export interface SessionRecord {
  id: string;
  profileId: string;
  routineId: RoutineId;
  routineVersion: number;
  mode: Mode;
  startedAt: string;
  updatedAt: string;
  endedAt?: string;
  activeMs: number;
  status: SessionStatus;
  blocks: BlockRun[];
  currentBlockIndex: number;
  warmup: boolean;
  drillExercise?: ExerciseKind;
}

export type RecognitionRating = 'smooth' | 'hesitant' | 'needs-review';

export interface RecognitionOutcome {
  type: 'recognition';
  rating: RecognitionRating;
  corrected: boolean;
  repeatInSession: boolean;
  fromReview: boolean;
  band: Band;
}

export interface SentenceOutcome {
  type: 'sentence';
  timed: boolean;
  calibration: boolean;
  plannedExposureMs?: number;
  observedExposureMs?: number;
  selfPacedReadMs?: number;
  wordCount: number;
  band: Band;
  msPerWord?: number;
  answerChoiceId?: string;
  correct: boolean;
  unfinished: boolean;
}

export interface FunctionalAction {
  controlId: string;
  atMs: number;
  holdMs?: number;
  verdict: 'progress' | 'neutral' | 'incorrect' | 'too-short';
}

export interface FunctionalOutcome {
  type: 'functional';
  templateId: string;
  heldOut: boolean;
  independentSuccess: boolean;
  completed: boolean;
  incorrectActions: number;
  hintLevel: 0 | 1 | 2;
  latencyMs: number;
  actions: FunctionalAction[];
  band: Band;
  previouslySeen: boolean;
}

export interface ComprehensionOutcome {
  type: 'comprehension';
  context: 'repeated-reading' | 'assessment';
  questionId: string;
  answerChoiceId?: string;
  correct: boolean;
  coachJudged: boolean;
}

export type TrialOutcome = RecognitionOutcome | SentenceOutcome | FunctionalOutcome | ComprehensionOutcome;

export type TrialKind = 'scored' | 'demo' | 'retry' | 'warmup' | 'review-repeat';

export type InvalidReason = 'interrupted' | 'timing-out-of-tolerance' | 'skipped';

export interface TrialRecord {
  id: string;
  profileId: string;
  sessionId: string;
  blockIndex: number;
  exercise: ExerciseKind;
  mode: Mode;
  contentId: string;
  contentRevision: number;
  pool: Pool;
  createdAt: string;
  kind: TrialKind;
  retryOf?: string;
  valid: boolean;
  invalidReason?: InvalidReason;
  assisted: boolean;
  difficulty: Record<string, number | boolean | string>;
  outcome: TrialOutcome;
}

export type OralSampleType = 'practice-read' | 'assessment-60s' | 'assessment-short';

export interface OralReadingSample {
  id: string;
  profileId: string;
  sessionId: string;
  passageId: string;
  passageRevision: number;
  sampleType: OralSampleType;
  readNumber: number;
  formGroup?: string;
  band: Band;
  passageWordCount: number;
  attemptedWords: number;
  errors: number;
  durationMs: number;
  valid: boolean;
  incomplete: boolean;
  wcpm?: number;
  accuracyPct?: number;
  comprehensionCorrect?: number;
  comprehensionTotal?: number;
  observations: string[];
  createdAt: string;
}

export interface WindowEntry {
  trialId: string;
  success: boolean;
  unfinished: boolean;
}

export interface AdaptationEvent {
  at: string;
  sessionId?: string;
  change: 'increase' | 'decrease' | 'maintain' | 'support' | 'override' | 'auto-restored' | 'baseline';
  variable: string;
  from: number | boolean | string;
  to: number | boolean | string;
  reason: string;
}

export interface SentenceSettings {
  band: Band;
  msPerWord: number;
  selfPaced: boolean;
  lastIncreased?: 'band' | 'exposure';
}

export interface BandSettings {
  band: Band;
}

export interface SkillState {
  id: string;
  profileId: string;
  skill: SkillKind;
  sentence?: SentenceSettings;
  band: Band;
  window: WindowEntry[];
  recentUnfinished: boolean[];
  history: AdaptationEvent[];
  manualOverride: boolean;
  passageEvidence?: PassageEvidenceRecord[];
  assessmentBand?: Band;
}

export interface PassageEvidenceRecord {
  passageId: string;
  accuracyPct?: number;
  comprehensionCorrect: number;
  comprehensionTotal: number;
  coachComfort?: 'comfortable' | 'okay' | 'struggled';
}

export type ReviewStatus = 'needs-review' | 'hesitant' | 'learned';

export interface ReviewItem {
  id: string;
  profileId: string;
  contentId: string;
  status: ReviewStatus;
  lastSeenAt: string;
  attempts: number;
  smoothStreak: number;
}

export interface ContentUsage {
  id: string;
  profileId: string;
  contentId: string;
  revision: number;
  pool: Pool;
  firstSeenAt: string;
  lastSeenAt: string;
  timesSeen: number;
}

export type ObservationCategory = 'read independently' | 'needed prompt' | 'missed relevant text' | 'other';
export type ObservationContext = 'game' | 'video' | 'schoolwork' | 'everyday interface' | 'session' | 'other';

export interface Observation {
  id: string;
  profileId: string;
  sessionId?: string;
  createdAt: string;
  category: ObservationCategory;
  context: ObservationContext;
  note: string;
}

export type ThemePreference = 'system' | 'dark' | 'light';

export interface AppSettings {
  id: 'app';
  theme: ThemePreference;
  textScale: number;
  reducedMotion: boolean;
  highContrast: boolean;
  haptics: boolean;
  sound: boolean;
  untimedSentences: boolean;
  preferredRoutine: 'default' | 'awareness';
  activeProfileId?: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app',
  theme: 'system',
  textScale: 1,
  reducedMotion: false,
  highContrast: false,
  haptics: true,
  sound: true,
  untimedSentences: false,
  preferredRoutine: 'default'
};
