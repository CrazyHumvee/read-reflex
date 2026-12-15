export type Band = 1 | 2 | 3 | 4;
export const BANDS: readonly Band[] = [1, 2, 3, 4];
export type Pool = 'practice' | 'assessment';
export type QuestionType = 'detail' | 'main-idea' | 'inference' | 'instruction' | 'negation' | 'condition' | 'sequence' | 'cause';

export interface ContentBase {
  id: string;
  revision: number;
  band: Band;
  pool: Pool;
  topic: string;
  locale: 'en-CA';
  source: 'original' | 'licensed';
  attribution?: string;
}

export interface Choice {
  id: string;
  text: string;
}

export interface Question {
  id: string;
  prompt: string;
  choices: Choice[];
  correctChoiceId: string;
  explanation: string;
  type: QuestionType;
}

export interface RecognitionItem extends ContentBase {
  kind: 'recognition';
  text: string;
  subtype: 'word' | 'phrase';
}

export interface Passage extends ContentBase {
  kind: 'passage';
  title: string;
  paragraphs: string[];
  wordCount: number;
  wordTokens: string[];
  questions: Question[];
  comparableFormGroup?: string;
}

export interface SentenceItem extends ContentBase {
  kind: 'sentence';
  text: string;
  wordCount: number;
  question: Question;
}

export type InstructionPlacement =
  | 'top'
  | 'bottom'
  | 'center'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'banner'
  | 'caption'
  | 'toast';

export interface SceneText {
  id: string;
  text: string;
  placement: InstructionPlacement;
  role: 'instruction' | 'distractor' | 'label';
}

export type ControlLayout = 'row' | 'grid' | 'list' | 'dpad' | 'dialog' | 'switches' | 'keypad';

export type SceneTheme = 'facility' | 'arena' | 'phone' | 'snow' | 'sandbox' | 'creature' | 'rink' | 'field' | 'trail' | 'meme';

export interface FunctionalControl {
  id: string;
  label: string;
  action: 'tap' | 'hold';
  icon?: string;
  tone?: string;
}

export interface FunctionalScene {
  theme: SceneTheme;
  title: string;
  art: string[];
  hud: { label: string; value: string }[];
  texts: SceneText[];
  layout: ControlLayout;
}

export interface SequenceStep {
  controlId: string;
  minHoldMs?: number;
  group?: number;
}

export interface FunctionalTask extends ContentBase {
  kind: 'functional';
  templateId: string;
  objective: string;
  scene: FunctionalScene;
  controls: FunctionalControl[];
  requiredSequence: SequenceStep[];
  orderMatters: boolean;
  neutralControlIds: string[];
  hints: [string, string];
  explanation: string;
}

export type ContentItem = RecognitionItem | Passage | SentenceItem | FunctionalTask;

export interface ContentPack {
  packId: string;
  schemaVersion: number;
  packVersion: string;
  recognition: RecognitionItem[];
  passages: Passage[];
  sentences: SentenceItem[];
  functional: FunctionalTask[];
}
