import type { OralReadingSample, TrialRecord } from '../domain/records';
import type { Repository } from '../storage/repository';

export const BACKUP_FORMAT = 'read-reflex-backup';
export const BACKUP_VERSION = 1;

function csvCell(value: unknown): string {
  if (value === undefined || value === null) return '';
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers.join(','), ...rows.map((row) => row.map(csvCell).join(','))].join('\n');
}

export function trialsCsv(trials: TrialRecord[]): string {
  return toCsv(
    ['createdAt', 'sessionId', 'exercise', 'kind', 'valid', 'assisted', 'contentId', 'pool', 'outcome'],
    trials.map((trial) => [trial.createdAt, trial.sessionId, trial.exercise, trial.kind, trial.valid, trial.assisted, trial.contentId, trial.pool, trial.outcome])
  );
}

export function oralCsv(samples: OralReadingSample[]): string {
  return toCsv(
    ['createdAt', 'sampleType', 'formGroup', 'band', 'readNumber', 'passageId', 'attemptedWords', 'errors', 'durationMs', 'valid', 'wcpm', 'accuracyPct', 'comprehension'],
    samples.map((sample) => [
      sample.createdAt,
      sample.sampleType,
      sample.formGroup,
      sample.band,
      sample.readNumber,
      sample.passageId,
      sample.attemptedWords,
      sample.errors,
      sample.durationMs,
      sample.valid,
      sample.wcpm,
      sample.accuracyPct,
      sample.comprehensionTotal ? `${sample.comprehensionCorrect}/${sample.comprehensionTotal}` : ''
    ])
  );
}

export async function shareOrDownload(filename: string, content: string, type: string): Promise<void> {
  const file = new File([content], filename, { type });
  const nav = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file], title: filename });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function buildBackup(repo: Repository): Promise<string> {
  const data = await repo.dumpAll();
  return JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data });
}

export function parseBackup(text: string): Record<string, unknown[]> {
  const parsed = JSON.parse(text) as { format?: string; version?: number; data?: Record<string, unknown[]> };
  if (parsed.format !== BACKUP_FORMAT || !parsed.data) throw new Error('This file is not a Read Reflex backup.');
  if ((parsed.version ?? 0) > BACKUP_VERSION) throw new Error('This backup is from a newer version of the app.');
  return parsed.data;
}
