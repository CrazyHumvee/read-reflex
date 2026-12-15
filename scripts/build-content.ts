import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ContentPack } from '../src/domain/content-types';
import { parsePassages, parseRecognition, parseSentences } from '../src/content/authoring/text-formats';
import { SCHEMA_VERSION } from '../src/content/schemas/schema';
import { inventoryReport, validatePack } from '../src/content/schemas/validate';
import { functionalTasks } from '../content/functional';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file: string) => readFileSync(join(root, 'content', file), 'utf8');
const readAll = (prefix: string) =>
  readdirSync(join(root, 'content'))
    .filter((file) => file.startsWith(prefix) && file.endsWith('.txt'))
    .sort()
    .map(read)
    .join('\n');
const checkOnly = process.argv.includes('--check');
const strict = process.argv.includes('--strict');

const meta = JSON.parse(read('pack.json')) as { packId: string; packVersion: string };

const pack: ContentPack = {
  packId: meta.packId,
  schemaVersion: SCHEMA_VERSION,
  packVersion: meta.packVersion,
  recognition: parseRecognition(read('recognition.txt')),
  passages: [...parsePassages(readAll('passages-practice'), 'practice'), ...parsePassages(readAll('passages-assessment'), 'assessment')],
  sentences: parseSentences(read('sentences.txt')),
  functional: functionalTasks
};

const report = validatePack(pack);
const inventory = inventoryReport(pack);

for (const warning of report.warnings) console.warn(`warning: ${warning}`);
for (const error of report.errors) console.error(`error: ${error}`);
console.log('inventory:', JSON.stringify(inventory.counts));
if (inventory.shortfalls.length > 0) console.warn(`below MVP targets: ${inventory.shortfalls.join('; ')}`);

if (report.errors.length > 0 || (strict && inventory.shortfalls.length > 0)) {
  console.error(`content build failed: ${report.errors.length} errors`);
  process.exit(1);
}

if (!checkOnly) {
  const outFile = join(root, 'src', 'content', 'packs', 'core.json');
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(pack)}\n`);
  console.log(`wrote ${outFile}`);
}
