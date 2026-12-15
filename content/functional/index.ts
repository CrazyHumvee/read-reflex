import type { FunctionalTask } from '../../src/domain/content-types';
import { practiceA } from './practice-a';
import { practiceB } from './practice-b';
import { heldOut } from './heldout';

export const functionalTasks: FunctionalTask[] = [...practiceA, ...practiceB, ...heldOut];
