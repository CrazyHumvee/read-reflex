import type { Pool } from '../domain/content-types';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type ContentUsage,
  type Observation,
  type OralReadingSample,
  type Profile,
  type ReviewItem,
  type SessionRecord,
  type SkillKind,
  type SkillState,
  type TrialRecord
} from '../domain/records';
import { ALL_STORES, type AppDB } from './db';

export interface ContentSeen {
  contentId: string;
  revision: number;
  pool: Pool;
}

export interface TrialWrite {
  trial: TrialRecord;
  session: SessionRecord;
  seen?: ContentSeen[];
  review?: ReviewItem | null;
  skill?: SkillState;
}

export type WriteResult = 'recorded' | 'duplicate';

function usageKey(profileId: string, contentId: string): string {
  return `${profileId}:${contentId}`;
}

export class Repository {
  constructor(private readonly db: AppDB) {}

  async getSettings(): Promise<AppSettings> {
    return (await this.db.get('settings', 'app')) ?? DEFAULT_SETTINGS;
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    await this.db.put('settings', settings);
  }

  async getProfile(id: string): Promise<Profile | undefined> {
    return this.db.get('profiles', id);
  }

  async saveProfile(profile: Profile): Promise<void> {
    await this.db.put('profiles', profile);
  }

  async listProfiles(): Promise<Profile[]> {
    return this.db.getAll('profiles');
  }

  async saveSession(session: SessionRecord): Promise<void> {
    await this.db.put('sessions', session);
  }

  async getSession(id: string): Promise<SessionRecord | undefined> {
    return this.db.get('sessions', id);
  }

  async listSessions(profileId: string): Promise<SessionRecord[]> {
    const sessions = await this.db.getAllFromIndex('sessions', 'byProfile', profileId);
    return sessions.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  }

  async findResumableSession(profileId: string): Promise<SessionRecord | undefined> {
    const sessions = await this.listSessions(profileId);
    return sessions.reverse().find((session) => session.status === 'active' || session.status === 'paused');
  }

  async recordTrial(write: TrialWrite): Promise<WriteResult> {
    const tx = this.db.transaction(['trials', 'sessions', 'contentUsage', 'reviewItems', 'skillStates'], 'readwrite');
    const existing = await tx.objectStore('trials').get(write.trial.id);
    if (existing) {
      await tx.done;
      return 'duplicate';
    }
    await tx.objectStore('trials').add(write.trial);
    await tx.objectStore('sessions').put(write.session);
    for (const seen of write.seen ?? []) {
      const key = usageKey(write.trial.profileId, seen.contentId);
      const current = await tx.objectStore('contentUsage').get(key);
      const usage: ContentUsage = current
        ? { ...current, revision: seen.revision, lastSeenAt: write.trial.createdAt, timesSeen: current.timesSeen + 1 }
        : {
            id: key,
            profileId: write.trial.profileId,
            contentId: seen.contentId,
            revision: seen.revision,
            pool: seen.pool,
            firstSeenAt: write.trial.createdAt,
            lastSeenAt: write.trial.createdAt,
            timesSeen: 1
          };
      await tx.objectStore('contentUsage').put(usage);
    }
    if (write.review) await tx.objectStore('reviewItems').put(write.review);
    if (write.skill) await tx.objectStore('skillStates').put(write.skill);
    await tx.done;
    return 'recorded';
  }

  async markSeen(profileId: string, seen: ContentSeen[], nowIso: string): Promise<void> {
    const tx = this.db.transaction('contentUsage', 'readwrite');
    for (const item of seen) {
      const key = usageKey(profileId, item.contentId);
      const current = await tx.store.get(key);
      await tx.store.put(
        current
          ? { ...current, lastSeenAt: nowIso, timesSeen: current.timesSeen + 1 }
          : { id: key, profileId, contentId: item.contentId, revision: item.revision, pool: item.pool, firstSeenAt: nowIso, lastSeenAt: nowIso, timesSeen: 1 }
      );
    }
    await tx.done;
  }

  async recordOralSample(sample: OralReadingSample, session: SessionRecord, seen: ContentSeen[], skill?: SkillState): Promise<WriteResult> {
    const tx = this.db.transaction(['oralSamples', 'sessions', 'contentUsage', 'skillStates'], 'readwrite');
    if (await tx.objectStore('oralSamples').get(sample.id)) {
      await tx.done;
      return 'duplicate';
    }
    await tx.objectStore('oralSamples').add(sample);
    await tx.objectStore('sessions').put(session);
    for (const item of seen) {
      const key = usageKey(sample.profileId, item.contentId);
      const current = await tx.objectStore('contentUsage').get(key);
      await tx.objectStore('contentUsage').put(
        current
          ? { ...current, lastSeenAt: sample.createdAt, timesSeen: current.timesSeen + 1 }
          : {
              id: key,
              profileId: sample.profileId,
              contentId: item.contentId,
              revision: item.revision,
              pool: item.pool,
              firstSeenAt: sample.createdAt,
              lastSeenAt: sample.createdAt,
              timesSeen: 1
            }
      );
    }
    if (skill) await tx.objectStore('skillStates').put(skill);
    await tx.done;
    return 'recorded';
  }

  async updateOralSample(sample: OralReadingSample): Promise<void> {
    await this.db.put('oralSamples', sample);
  }

  async listTrials(profileId: string): Promise<TrialRecord[]> {
    const trials = await this.db.getAllFromIndex('trials', 'byProfile', profileId);
    return trials.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async listSessionTrials(sessionId: string): Promise<TrialRecord[]> {
    const trials = await this.db.getAllFromIndex('trials', 'bySession', sessionId);
    return trials.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async listOralSamples(profileId: string): Promise<OralReadingSample[]> {
    const samples = await this.db.getAllFromIndex('oralSamples', 'byProfile', profileId);
    return samples.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async getSkillStates(profileId: string): Promise<Partial<Record<SkillKind, SkillState>>> {
    const states = await this.db.getAllFromIndex('skillStates', 'byProfile', profileId);
    return Object.fromEntries(states.map((state) => [state.skill, state]));
  }

  async saveSkillState(state: SkillState): Promise<void> {
    await this.db.put('skillStates', state);
  }

  async saveSkillStates(states: SkillState[]): Promise<void> {
    const tx = this.db.transaction('skillStates', 'readwrite');
    for (const state of states) await tx.store.put(state);
    await tx.done;
  }

  async listReviewItems(profileId: string): Promise<ReviewItem[]> {
    return this.db.getAllFromIndex('reviewItems', 'byProfile', profileId);
  }

  async getUsageMap(profileId: string): Promise<Map<string, ContentUsage>> {
    const usage = await this.db.getAllFromIndex('contentUsage', 'byProfile', profileId);
    return new Map(usage.map((entry) => [entry.contentId, entry]));
  }

  async addObservation(observation: Observation): Promise<void> {
    await this.db.put('observations', observation);
  }

  async listObservations(profileId: string): Promise<Observation[]> {
    const observations = await this.db.getAllFromIndex('observations', 'byProfile', profileId);
    return observations.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async deleteObservation(id: string): Promise<void> {
    await this.db.delete('observations', id);
  }

  async dumpAll(): Promise<Record<(typeof ALL_STORES)[number], unknown[]>> {
    const entries = await Promise.all(ALL_STORES.map(async (store) => [store, await this.db.getAll(store)] as const));
    return Object.fromEntries(entries) as Record<(typeof ALL_STORES)[number], unknown[]>;
  }

  async restoreAll(data: Partial<Record<(typeof ALL_STORES)[number], unknown[]>>): Promise<void> {
    const tx = this.db.transaction([...ALL_STORES], 'readwrite');
    for (const store of ALL_STORES) {
      await tx.objectStore(store).clear();
      for (const value of data[store] ?? []) await tx.objectStore(store).put(value as never);
    }
    await tx.done;
  }

  async deleteAll(): Promise<void> {
    const tx = this.db.transaction([...ALL_STORES], 'readwrite');
    for (const store of ALL_STORES) await tx.objectStore(store).clear();
    await tx.done;
  }
}
