import type { ContentPack } from '../../domain/content-types';
import type {
  AppSettings,
  ContentUsage,
  ExerciseKind,
  OralReadingSample,
  Profile,
  ReviewItem,
  SessionRecord,
  SkillKind,
  SkillState,
  TrialRecord
} from '../../domain/records';
import type { ContentSeen } from '../../storage/repository';

export type TrialInput = Omit<TrialRecord, 'profileId' | 'sessionId' | 'blockIndex' | 'mode' | 'createdAt' | 'exercise'> & {
  seen?: ContentSeen[];
  review?: ReviewItem | null;
  skill?: SkillState;
};

export interface ExerciseApi {
  session: SessionRecord;
  blockIndex: number;
  profile: Profile;
  pack: ContentPack;
  settings: AppSettings;
  skills: Partial<Record<SkillKind, SkillState>>;
  usage: ReadonlyMap<string, ContentUsage>;
  reviewItems: readonly ReviewItem[];
  isBaseline: boolean;
  warmup: boolean;
  seed: string;
  interruptions: number;
  paused: boolean;
  budgetReached: () => boolean;
  remainingMs: () => number;
  activeNowMs: () => number;
  recordTrial: (input: TrialInput) => Promise<void>;
  recordOral: (sample: Omit<OralReadingSample, 'profileId' | 'sessionId' | 'createdAt'>, seen: ContentSeen[], skill?: SkillState) => Promise<void>;
  updateOral: (sample: OralReadingSample) => Promise<void>;
  saveSkill: (state: SkillState) => Promise<void>;
  markSeen: (seen: ContentSeen[]) => Promise<void>;
  finishBlock: () => void;
  demoNeeded: (kind: ExerciseKind) => boolean;
  markDemoSeen: (kind: ExerciseKind) => Promise<void>;
  newTrialId: () => string;
}

export interface ExerciseProps {
  api: ExerciseApi;
}
