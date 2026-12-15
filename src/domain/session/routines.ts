import type { ExerciseKind, RoutineId } from '../records';

export interface RoutineBlock {
  exercise: ExerciseKind;
  minutes: number;
}

export interface Routine {
  id: RoutineId;
  version: number;
  name: string;
  description: string;
  blocks: RoutineBlock[];
}

export const EXERCISE_NAMES: Record<ExerciseKind, string> = {
  recognition: 'Word and phrase recognition',
  'repeated-reading': 'Repeated reading',
  sentence: 'Quick sentences',
  functional: 'Spot the instruction',
  assessment: 'Fresh read check'
};

export const EXERCISE_SHORT_NAMES: Record<ExerciseKind, string> = {
  recognition: 'Words',
  'repeated-reading': 'Passage',
  sentence: 'Sentences',
  functional: 'Scenes',
  assessment: 'Check'
};

export const ROUTINES: Record<Exclude<RoutineId, 'drill'>, Routine> = {
  default: {
    id: 'default',
    version: 1,
    name: 'Standard training',
    description: 'Balanced routine across all five exercises.',
    blocks: [
      { exercise: 'recognition', minutes: 5 },
      { exercise: 'repeated-reading', minutes: 10 },
      { exercise: 'sentence', minutes: 5 },
      { exercise: 'functional', minutes: 5 },
      { exercise: 'assessment', minutes: 5 }
    ]
  },
  awareness: {
    id: 'awareness',
    version: 1,
    name: 'Text-awareness focus',
    description: 'More time on spotting and using on-screen text. Use when reading is accurate but instructions still get missed.',
    blocks: [
      { exercise: 'recognition', minutes: 3 },
      { exercise: 'repeated-reading', minutes: 7 },
      { exercise: 'sentence', minutes: 5 },
      { exercise: 'functional', minutes: 10 },
      { exercise: 'assessment', minutes: 5 }
    ]
  },
  quick: {
    id: 'quick',
    version: 1,
    name: 'Quick practice',
    description: 'About 10 minutes, no passage reading.',
    blocks: [
      { exercise: 'recognition', minutes: 3 },
      { exercise: 'sentence', minutes: 3 },
      { exercise: 'functional', minutes: 4 }
    ]
  },
  baseline: {
    id: 'baseline',
    version: 1,
    name: 'Starting check',
    description: 'About 12 minutes to pick comfortable starting levels.',
    blocks: [
      { exercise: 'recognition', minutes: 2 },
      { exercise: 'sentence', minutes: 3 },
      { exercise: 'functional', minutes: 3 },
      { exercise: 'assessment', minutes: 4 }
    ]
  }
};

export function drillRoutine(exercise: ExerciseKind): Routine {
  return {
    id: 'drill',
    version: 1,
    name: EXERCISE_NAMES[exercise],
    description: 'Single exercise practice.',
    blocks: [{ exercise, minutes: exercise === 'repeated-reading' ? 10 : 5 }]
  };
}

export function routineMinutes(routine: Routine): number {
  return routine.blocks.reduce((sum, block) => sum + block.minutes, 0);
}
