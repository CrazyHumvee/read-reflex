import type { Question, Choice } from '../content-types';
import { seededShuffle } from './rng';

export function orderChoices(question: Question, seed: string): Choice[] {
  return seededShuffle(question.choices, `${seed}:${question.id}`);
}
