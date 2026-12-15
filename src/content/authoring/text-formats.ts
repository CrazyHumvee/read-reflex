import type { Band, Passage, Pool, Question, QuestionType, RecognitionItem, SentenceItem } from '../../domain/content-types';
import { hashString } from '../../domain/scheduling/rng';
import { normalizeForComparison, slugify, tokenizeParagraphs, tokenizeWords } from '../tokenize';

const QUESTION_TYPES: QuestionType[] = ['detail', 'main-idea', 'inference', 'instruction', 'negation', 'condition', 'sequence', 'cause'];
const CHOICE_IDS = ['a', 'b', 'c', 'd'];

export class AuthoringError extends Error {}

function parseBandHeader(line: string): Band | null {
  const match = /^##\s*band\s*([1-4])\s*$/i.exec(line);
  return match ? (Number(match[1]) as Band) : null;
}

function parseTopic(line: string): string | null {
  const match = /^@topic\s+(.+)$/i.exec(line);
  return match ? match[1].trim() : null;
}

function isComment(line: string): boolean {
  return line.startsWith('//') || (line.startsWith('#') && !line.startsWith('##'));
}

export function parseRecognition(source: string): RecognitionItem[] {
  let band: Band | null = null;
  let topic = 'general';
  const items: RecognitionItem[] = [];
  source.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line || isComment(line)) return;
    const header = parseBandHeader(line);
    if (header) {
      band = header;
      return;
    }
    const nextTopic = parseTopic(line);
    if (nextTopic) {
      topic = nextTopic;
      return;
    }
    if (!band) throw new AuthoringError(`recognition line ${index + 1}: item before any "## band N" header`);
    items.push({
      id: `rec-${slugify(line)}`,
      revision: 1,
      band,
      pool: 'practice',
      topic,
      locale: 'en-CA',
      source: 'original',
      kind: 'recognition',
      text: line,
      subtype: /\s/.test(line) ? 'phrase' : 'word'
    });
  });
  return items;
}

export function buildQuestion(questionId: string, fields: string[], where: string): Question {
  const typeIndex = fields.findIndex((field, index) => index >= 3 && QUESTION_TYPES.includes(field as QuestionType));
  if (typeIndex < 0) throw new AuthoringError(`${where}: missing question type (${QUESTION_TYPES.join(', ')})`);
  const [prompt, ...rest] = fields.slice(0, typeIndex);
  const answers = rest;
  if (answers.length < 2 || answers.length > 4) throw new AuthoringError(`${where}: needs 2-4 answers, found ${answers.length}`);
  const type = fields[typeIndex] as QuestionType;
  const explanation = fields[typeIndex + 1] ?? `Answer: ${answers[0]}.`;
  return {
    id: questionId,
    prompt,
    choices: answers.map((text, index) => ({ id: CHOICE_IDS[index], text })),
    correctChoiceId: 'a',
    explanation,
    type
  };
}

function splitFields(line: string): string[] {
  return line.split('|').map((field) => field.trim()).filter((field) => field.length > 0);
}

export function parseSentences(source: string): SentenceItem[] {
  let band: Band | null = null;
  let topic = 'general';
  const items: SentenceItem[] = [];
  source.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line || isComment(line)) return;
    const header = parseBandHeader(line);
    if (header) {
      band = header;
      return;
    }
    const nextTopic = parseTopic(line);
    if (nextTopic) {
      topic = nextTopic;
      return;
    }
    const where = `sentences line ${index + 1}`;
    if (!band) throw new AuthoringError(`${where}: item before any "## band N" header`);
    const [text, ...rest] = splitFields(line);
    const id = `sen-${hashString(normalizeForComparison(text)).toString(36)}`;
    items.push({
      id,
      revision: 1,
      band,
      pool: 'practice',
      topic,
      locale: 'en-CA',
      source: 'original',
      kind: 'sentence',
      text,
      wordCount: tokenizeWords(text).length,
      question: buildQuestion(`${id}-q1`, rest, where)
    });
  });
  return items;
}

export function parsePassages(source: string, pool: Pool): Passage[] {
  const passages: Passage[] = [];
  const chunks = source.split(/^===\s*/m).slice(1);
  for (const chunk of chunks) {
    const lines = chunk.split(/\r?\n/);
    const header = splitFields(lines[0]);
    const bandMatch = /^band\s*([1-4])$/i.exec(header[0] ?? '');
    if (!bandMatch || header.length < 3) throw new AuthoringError(`passage header "${lines[0]}" must be "=== band N | topic | Title"`);
    const band = Number(bandMatch[1]) as Band;
    const topic = header[1];
    const title = header.slice(2).join(' | ');
    const prefix = pool === 'assessment' ? 'asm' : 'pas';
    const id = `${prefix}-${slugify(title)}`;
    const paragraphs: string[] = [];
    const questions: Question[] = [];
    let current: string[] = [];
    const flush = () => {
      if (current.length > 0) paragraphs.push(current.join(' '));
      current = [];
    };
    for (const raw of lines.slice(1)) {
      const line = raw.trim();
      if (line.startsWith('?')) {
        flush();
        questions.push(buildQuestion(`${id}-q${questions.length + 1}`, splitFields(line.slice(1)), `passage ${id}`));
      } else if (!line) {
        flush();
      } else if (!isComment(line)) {
        current.push(line);
      }
    }
    flush();
    const wordTokens = tokenizeParagraphs(paragraphs);
    passages.push({
      id,
      revision: 1,
      band,
      pool,
      topic,
      locale: 'en-CA',
      source: 'original',
      kind: 'passage',
      title,
      paragraphs,
      wordCount: wordTokens.length,
      wordTokens,
      questions,
      comparableFormGroup: pool === 'assessment' ? `oral-b${band}` : undefined
    });
  }
  return passages;
}
