import type { Band } from '../domain/content-types';
import type { Profile, SessionRecord, SkillState } from '../domain/records';
import { createSkillState } from '../domain/adaptation/adapt';
import { conservativeLevels, pickInitialLevels, type BaselineInput, type InitialLevels } from '../domain/adaptation/baseline';
import type { Repository } from '../storage/repository';
import { nowIso } from './ids';

function assessmentBandFor(passageBand: Band): Band {
  return passageBand >= 3 ? 3 : 2;
}

export function skillStatesFromLevels(profileId: string, levels: InitialLevels, sessionId: string | undefined, reason: string): SkillState[] {
  const at = nowIso();
  const event = (variable: string, to: number | boolean) => ({ at, sessionId, change: 'baseline' as const, variable, from: '-', to, reason });
  const recognition = createSkillState(profileId, 'recognition', levels.recognitionBand);
  const sentence = createSkillState(profileId, 'sentence', levels.sentence.band, levels.sentence);
  const functional = createSkillState(profileId, 'functional', levels.functionalBand);
  const passage = createSkillState(profileId, 'passage', levels.passageBand);
  return [
    { ...recognition, history: [event('band', levels.recognitionBand)] },
    { ...sentence, history: [event('band', levels.sentence.band), event('msPerWord', levels.sentence.msPerWord), event('selfPaced', levels.sentence.selfPaced)] },
    { ...functional, history: [event('band', levels.functionalBand)] },
    { ...passage, assessmentBand: assessmentBandFor(levels.passageBand), history: [event('band', levels.passageBand)] }
  ];
}

export async function buildBaselineInput(repo: Repository, session: SessionRecord): Promise<BaselineInput> {
  const trials = await repo.listSessionTrials(session.id);
  const oral = (await repo.listOralSamples(session.profileId)).filter((sample) => sample.sessionId === session.id && sample.valid);
  const input: BaselineInput = { recognition: [], sentences: [], functional: [] };
  for (const trial of trials) {
    const outcome = trial.outcome;
    if (outcome.type === 'recognition' && trial.kind === 'scored') input.recognition.push({ band: outcome.band, rating: outcome.rating });
    if (outcome.type === 'sentence' && trial.kind === 'scored' && trial.valid && outcome.selfPacedReadMs !== undefined)
      input.sentences.push({ readMs: outcome.selfPacedReadMs, wordCount: outcome.wordCount, correct: outcome.correct });
    if (outcome.type === 'functional' && trial.kind === 'scored') input.functional.push({ independentSuccess: outcome.independentSuccess });
  }
  const sample = oral[oral.length - 1];
  if (sample) {
    input.oral = {
      accuracyPct: sample.accuracyPct,
      comprehensionCorrect: sample.comprehensionCorrect ?? 0,
      comprehensionTotal: sample.comprehensionTotal ?? 0
    };
  }
  return input;
}

export async function finalizeBaseline(repo: Repository, profile: Profile, session: SessionRecord, setProfile: (profile: Profile) => Promise<void>): Promise<InitialLevels> {
  const input = await buildBaselineInput(repo, session);
  const levels = pickInitialLevels(input);
  await repo.saveSkillStates(skillStatesFromLevels(profile.id, levels, session.id, 'Starting check'));
  await setProfile({ ...profile, baselineStatus: 'completed' });
  return levels;
}

export async function skipBaseline(repo: Repository, profile: Profile, setProfile: (profile: Profile) => Promise<void>): Promise<void> {
  await repo.saveSkillStates(skillStatesFromLevels(profile.id, conservativeLevels(), undefined, 'Starting check skipped'));
  await setProfile({ ...profile, baselineStatus: 'skipped' });
}
