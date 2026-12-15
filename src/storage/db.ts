import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AppSettings,
  ContentUsage,
  Observation,
  OralReadingSample,
  Profile,
  ReviewItem,
  SessionRecord,
  SkillState,
  TrialRecord
} from '../domain/records';

export interface ReadReflexDB extends DBSchema {
  settings: { key: string; value: AppSettings };
  profiles: { key: string; value: Profile };
  sessions: { key: string; value: SessionRecord; indexes: { byProfile: string } };
  trials: { key: string; value: TrialRecord; indexes: { byProfile: string; bySession: string } };
  oralSamples: { key: string; value: OralReadingSample; indexes: { byProfile: string; bySession: string } };
  skillStates: { key: string; value: SkillState; indexes: { byProfile: string } };
  reviewItems: { key: string; value: ReviewItem; indexes: { byProfile: string } };
  contentUsage: { key: string; value: ContentUsage; indexes: { byProfile: string } };
  observations: { key: string; value: Observation; indexes: { byProfile: string } };
}

export type AppDB = IDBPDatabase<ReadReflexDB>;

export const DB_NAME = 'read-reflex';
export const DB_VERSION = 1;

type Migration = (db: IDBPDatabase<ReadReflexDB>) => void;

const MIGRATIONS: Record<number, Migration> = {
  1: (db) => {
    db.createObjectStore('settings', { keyPath: 'id' });
    db.createObjectStore('profiles', { keyPath: 'id' });
    db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('byProfile', 'profileId');
    const trials = db.createObjectStore('trials', { keyPath: 'id' });
    trials.createIndex('byProfile', 'profileId');
    trials.createIndex('bySession', 'sessionId');
    const oral = db.createObjectStore('oralSamples', { keyPath: 'id' });
    oral.createIndex('byProfile', 'profileId');
    oral.createIndex('bySession', 'sessionId');
    db.createObjectStore('skillStates', { keyPath: 'id' }).createIndex('byProfile', 'profileId');
    db.createObjectStore('reviewItems', { keyPath: 'id' }).createIndex('byProfile', 'profileId');
    db.createObjectStore('contentUsage', { keyPath: 'id' }).createIndex('byProfile', 'profileId');
    db.createObjectStore('observations', { keyPath: 'id' }).createIndex('byProfile', 'profileId');
  }
};

export function openAppDb(name = DB_NAME): Promise<AppDB> {
  return openDB<ReadReflexDB>(name, DB_VERSION, {
    upgrade(db, oldVersion, newVersion) {
      const target = newVersion ?? DB_VERSION;
      for (let version = oldVersion + 1; version <= target; version += 1) {
        const migrate = MIGRATIONS[version];
        if (!migrate) throw new Error(`Missing database migration for version ${version}`);
        migrate(db);
      }
    }
  });
}

export const ALL_STORES = [
  'settings',
  'profiles',
  'sessions',
  'trials',
  'oralSamples',
  'skillStates',
  'reviewItems',
  'contentUsage',
  'observations'
] as const;
