import type { ContentPack, FunctionalTask, Passage, Question } from '../../domain/content-types';
import { normalizeForComparison, tokenizeParagraphs, tokenizeWords } from '../tokenize';
import { packSchema } from './schema';

export interface ValidationReport {
  errors: string[];
  warnings: string[];
}

export const INVENTORY_TARGETS = {
  recognition: 400,
  practicePassages: 50,
  sentences: 300,
  practiceFunctional: 120,
  assessmentPassages: 40,
  assessmentFunctional: 40,
  functionalFamilies: 10
} as const;

export const SENTENCE_WORD_RANGES: Record<number, [number, number]> = {
  1: [3, 8],
  2: [6, 11],
  3: [9, 16],
  4: [11, 22]
};

function checkQuestion(question: Question, owner: string, report: ValidationReport): void {
  const ids = question.choices.map((choice) => choice.id);
  if (new Set(ids).size !== ids.length) report.errors.push(`${owner}: duplicate choice IDs in ${question.id}`);
  if (!ids.includes(question.correctChoiceId)) report.errors.push(`${owner}: correct answer ${question.correctChoiceId} is not a choice in ${question.id}`);
  const texts = question.choices.map((choice) => normalizeForComparison(choice.text));
  if (new Set(texts).size !== texts.length) report.errors.push(`${owner}: duplicate choice text in ${question.id}`);
}

function checkPassage(passage: Passage, report: ValidationReport): void {
  const tokens = tokenizeParagraphs(passage.paragraphs);
  if (tokens.length !== passage.wordCount) report.errors.push(`${passage.id}: wordCount ${passage.wordCount} does not match ${tokens.length} tokens`);
  if (tokens.join(' ') !== passage.wordTokens.join(' ')) report.errors.push(`${passage.id}: wordTokens do not match paragraph tokenization`);
  passage.questions.forEach((question) => checkQuestion(question, passage.id, report));
  if (passage.pool === 'assessment') {
    if (!passage.comparableFormGroup) report.errors.push(`${passage.id}: assessment passages need a comparableFormGroup`);
    if (/\d/.test(passage.paragraphs.join(' '))) report.errors.push(`${passage.id}: assessment passages must not contain numerals`);
    if (passage.wordCount < 170) report.errors.push(`${passage.id}: assessment passage has ${passage.wordCount} words; needs at least 170 so a fast reader does not finish early`);
  } else if (passage.wordCount < 90 || passage.wordCount > 260) {
    report.warnings.push(`${passage.id}: practice passage has ${passage.wordCount} words (target 120-250)`);
  }
}

function checkFunctional(task: FunctionalTask, report: ValidationReport): void {
  const controlIds = task.controls.map((control) => control.id);
  if (new Set(controlIds).size !== controlIds.length) report.errors.push(`${task.id}: duplicate control IDs`);
  for (const step of task.requiredSequence) {
    const control = task.controls.find((candidate) => candidate.id === step.controlId);
    if (!control) {
      report.errors.push(`${task.id}: required control ${step.controlId} does not exist`);
      continue;
    }
    if (step.minHoldMs !== undefined && control.action !== 'hold') report.errors.push(`${task.id}: ${step.controlId} needs a hold but is not a hold control`);
  }
  for (const neutral of task.neutralControlIds) {
    if (!controlIds.includes(neutral)) report.errors.push(`${task.id}: neutral control ${neutral} does not exist`);
    if (task.requiredSequence.some((step) => step.controlId === neutral)) report.errors.push(`${task.id}: ${neutral} cannot be both required and neutral`);
  }
  const wrongOptions = controlIds.filter((controlId) => !task.neutralControlIds.includes(controlId) && !task.requiredSequence.some((step) => step.controlId === controlId));
  const orderIsTheTest = task.orderMatters && task.requiredSequence.length > 1;
  if (wrongOptions.length === 0 && !orderIsTheTest) report.errors.push(`${task.id}: every control is correct or neutral, so the text is not needed`);
  if (!task.scene.texts.some((text) => text.role === 'instruction')) report.errors.push(`${task.id}: no instruction text in the scene`);
  const textIds = task.scene.texts.map((text) => text.id);
  if (new Set(textIds).size !== textIds.length) report.errors.push(`${task.id}: duplicate scene text IDs`);
}

function wordSet(text: string): Set<string> {
  return new Set(tokenizeWords(normalizeForComparison(text)));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  const union = a.size + b.size - shared;
  return union === 0 ? 0 : shared / union;
}

function checkTrainTestSeparation(pack: ContentPack, report: ValidationReport): void {
  const practicePassages = pack.passages.filter((passage) => passage.pool === 'practice').map((passage) => ({ id: passage.id, words: wordSet(passage.paragraphs.join(' ')) }));
  for (const passage of pack.passages.filter((item) => item.pool === 'assessment')) {
    const words = wordSet(passage.paragraphs.join(' '));
    for (const practice of practicePassages) {
      if (jaccard(words, practice.words) > 0.5) report.errors.push(`${passage.id}: too similar to practice passage ${practice.id}`);
    }
  }
  const practiceInstructions = new Map<string, string>();
  for (const task of pack.functional.filter((item) => item.pool === 'practice')) {
    for (const text of task.scene.texts.filter((item) => item.role === 'instruction')) practiceInstructions.set(normalizeForComparison(text.text), task.id);
  }
  for (const task of pack.functional.filter((item) => item.pool === 'assessment')) {
    for (const text of task.scene.texts.filter((item) => item.role === 'instruction')) {
      const twin = practiceInstructions.get(normalizeForComparison(text.text));
      if (twin) report.errors.push(`${task.id}: instruction duplicates practice task ${twin}`);
    }
  }
}

function checkAnswerLengthBias(questions: Question[], label: string, report: ValidationReport): void {
  let longest = 0;
  let counted = 0;
  for (const question of questions) {
    if (question.choices.length < 3) continue;
    counted += 1;
    const correct = question.choices.find((choice) => choice.id === question.correctChoiceId);
    if (!correct) continue;
    const others = question.choices.filter((choice) => choice.id !== question.correctChoiceId);
    if (others.every((choice) => correct.text.length > choice.text.length)) longest += 1;
  }
  if (counted > 0 && longest / counted > 0.45) {
    report.warnings.push(`${label}: the correct answer is the longest choice in ${longest} of ${counted} questions; vary distractor length`);
  }
}

export function validatePack(input: unknown): ValidationReport {
  const report: ValidationReport = { errors: [], warnings: [] };
  const parsed = packSchema.safeParse(input);
  if (!parsed.success) {
    for (const issue of parsed.error.issues.slice(0, 50)) report.errors.push(`schema: ${issue.path.join('.')} ${issue.message}`);
    return report;
  }
  const pack = parsed.data as ContentPack;
  const seen = new Set<string>();
  const all = [...pack.recognition, ...pack.passages, ...pack.sentences, ...pack.functional];
  for (const item of all) {
    if (seen.has(item.id)) report.errors.push(`duplicate ID ${item.id}`);
    seen.add(item.id);
  }
  const recognitionTexts = new Set<string>();
  for (const item of pack.recognition) {
    const key = normalizeForComparison(item.text);
    if (recognitionTexts.has(key)) report.errors.push(`${item.id}: duplicate recognition text "${item.text}"`);
    recognitionTexts.add(key);
    const expected = /\s/.test(item.text.trim()) ? 'phrase' : 'word';
    if (item.subtype !== expected) report.errors.push(`${item.id}: subtype should be ${expected}`);
  }
  for (const passage of pack.passages) checkPassage(passage, report);
  const sentenceTexts = new Set<string>();
  for (const sentence of pack.sentences) {
    const key = normalizeForComparison(sentence.text);
    if (sentenceTexts.has(key)) report.errors.push(`${sentence.id}: duplicate sentence text`);
    sentenceTexts.add(key);
    const count = tokenizeWords(sentence.text).length;
    if (count !== sentence.wordCount) report.errors.push(`${sentence.id}: wordCount ${sentence.wordCount} does not match ${count}`);
    const [min, max] = SENTENCE_WORD_RANGES[sentence.band];
    if (count < min || count > max) report.warnings.push(`${sentence.id}: ${count} words is outside band ${sentence.band} range ${min}-${max}`);
    checkQuestion(sentence.question, sentence.id, report);
  }
  for (const task of pack.functional) checkFunctional(task, report);
  checkTrainTestSeparation(pack, report);
  checkAnswerLengthBias(pack.sentences.map((sentence) => sentence.question), 'sentences', report);
  checkAnswerLengthBias(pack.passages.flatMap((passage) => passage.questions), 'passages', report);
  return report;
}

export interface InventoryReport {
  counts: Record<keyof typeof INVENTORY_TARGETS, number>;
  shortfalls: string[];
}

export function inventoryReport(pack: ContentPack): InventoryReport {
  const counts = {
    recognition: pack.recognition.length,
    practicePassages: pack.passages.filter((passage) => passage.pool === 'practice').length,
    sentences: pack.sentences.length,
    practiceFunctional: pack.functional.filter((task) => task.pool === 'practice').length,
    assessmentPassages: pack.passages.filter((passage) => passage.pool === 'assessment').length,
    assessmentFunctional: pack.functional.filter((task) => task.pool === 'assessment').length,
    functionalFamilies: new Set(pack.functional.map((task) => task.templateId)).size
  };
  const shortfalls = (Object.keys(INVENTORY_TARGETS) as (keyof typeof INVENTORY_TARGETS)[])
    .filter((key) => counts[key] < INVENTORY_TARGETS[key])
    .map((key) => `${key}: ${counts[key]} of ${INVENTORY_TARGETS[key]}`);
  return { counts, shortfalls };
}
