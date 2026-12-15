import type { OralReadingSample, TrialRecord } from '../domain/records';
import {
  comprehensionRatio,
  functionalMedianLatencyMs,
  independentFunctionalSuccess,
  recognitionMetrics,
  sentenceMetrics
} from '../domain/scoring/metrics';
import { formatRatio, percent, type Ratio } from '../domain/scoring/stats';

export interface MetricRow {
  group: string;
  label: string;
  value: string;
  detail?: string;
}

function ratioValue(value: Ratio): { value: string; detail?: string } {
  const pct = percent(value);
  return { value: formatRatio(value), detail: pct === null ? undefined : `${pct}%` };
}

function seconds(ms: number | null): string {
  return ms === null ? 'No data yet' : `${(ms / 1000).toFixed(1)} s`;
}

export function buildMetricRows(trials: TrialRecord[], oral: OralReadingSample[]): MetricRow[] {
  const rows: MetricRow[] = [];
  const recognition = recognitionMetrics(trials, { fromReview: false });
  const review = recognitionMetrics(trials, { fromReview: true });
  if (recognition.initialCorrect.denominator > 0) {
    rows.push({ group: 'Words', label: 'Read correctly first time (new items)', ...ratioValue(recognition.initialCorrect) });
    rows.push({ group: 'Words', label: 'Smooth (new items)', ...ratioValue(recognition.smooth) });
  }
  if (review.initialCorrect.denominator > 0) rows.push({ group: 'Words', label: 'Review items read correctly', ...ratioValue(review.initialCorrect) });

  const practice = oral.filter((sample) => sample.sampleType === 'practice-read' && sample.valid);
  const firstReads = practice.filter((sample) => sample.readNumber === 1 && sample.accuracyPct !== undefined);
  if (firstReads.length > 0) {
    const errors = firstReads.reduce((sum, sample) => sum + sample.errors, 0);
    const words = firstReads.reduce((sum, sample) => sum + sample.attemptedWords, 0);
    rows.push({ group: 'Passages', label: 'First-read accuracy', value: `${words - errors} of ${words} words`, detail: `${Math.round((1000 * (words - errors)) / words) / 10}%` });
  }
  const passageComprehension = comprehensionRatio(trials, 'repeated-reading');
  if (passageComprehension.denominator > 0) rows.push({ group: 'Passages', label: 'Passage questions correct', ...ratioValue(passageComprehension) });

  const sentences = sentenceMetrics(trials);
  if (sentences.timedCorrect.denominator > 0) {
    rows.push({ group: 'Sentences', label: 'Timed sentences correct', ...ratioValue(sentences.timedCorrect) });
    rows.push({ group: 'Sentences', label: '“Couldn’t finish”', value: `${sentences.unfinished} of ${sentences.timedCorrect.denominator}` });
  }
  if (sentences.selfPacedCorrect.denominator > 0) rows.push({ group: 'Sentences', label: 'Untimed sentences correct', ...ratioValue(sentences.selfPacedCorrect) });

  const practiceScenes = independentFunctionalSuccess(trials, { heldOut: false });
  const freshPractice = independentFunctionalSuccess(trials, { heldOut: false, previouslySeen: false });
  const heldOut = independentFunctionalSuccess(trials, { heldOut: true });
  if (practiceScenes.denominator > 0) {
    rows.push({ group: 'Scenes', label: 'Solved first try, no hints (practice)', ...ratioValue(practiceScenes) });
    if (freshPractice.denominator > 0 && freshPractice.denominator !== practiceScenes.denominator)
      rows.push({ group: 'Scenes', label: '…of those, first time seeing the scene', ...ratioValue(freshPractice) });
    rows.push({ group: 'Scenes', label: 'Median time when solved', value: seconds(functionalMedianLatencyMs(trials, { heldOut: false })) });
  }
  if (heldOut.denominator > 0) {
    rows.push({ group: 'Scenes', label: 'New-scene checks solved first try', ...ratioValue(heldOut) });
    rows.push({ group: 'Scenes', label: 'Median time on new scenes', value: seconds(functionalMedianLatencyMs(trials, { heldOut: true })) });
  }

  const checks = oral.filter((sample) => sample.sampleType !== 'practice-read' && sample.valid && sample.wcpm !== undefined);
  for (const sample of checks) {
    rows.push({
      group: 'Fresh read check',
      label: sample.sampleType === 'assessment-60s' ? 'One-minute read' : 'Short read (finished early)',
      value: `${sample.wcpm} correct words/min`,
      detail: `${sample.attemptedWords - sample.errors} of ${sample.attemptedWords} words correct (${sample.accuracyPct}%)`
    });
  }
  const assessmentComprehension = comprehensionRatio(trials, 'assessment');
  if (assessmentComprehension.denominator > 0) rows.push({ group: 'Fresh read check', label: 'Questions correct', ...ratioValue(assessmentComprehension) });
  return rows;
}
