import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ContentPack } from '../domain/content-types';
import { DEFAULT_SETTINGS, type AppSettings, type Profile, type SkillKind, type SkillState } from '../domain/records';
import { openAppDb } from '../storage/db';
import { Repository } from '../storage/repository';

export type SkillMap = Partial<Record<SkillKind, SkillState>>;

interface AppState {
  repo: Repository;
  pack: ContentPack;
  settings: AppSettings;
  profile: Profile | null;
  skills: SkillMap;
  updateSettings: (changes: Partial<AppSettings>) => Promise<void>;
  setProfile: (profile: Profile) => Promise<void>;
  reloadSkills: () => Promise<void>;
  reloadAll: () => Promise<void>;
}

const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside AppProvider');
  return value;
}

async function loadPack(): Promise<ContentPack> {
  const module = await import('../content/packs/core.json');
  return (module.default ?? module) as unknown as ContentPack;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [repo, setRepo] = useState<Repository | null>(null);
  const [pack, setPack] = useState<ContentPack | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [skills, setSkills] = useState<SkillMap>({});
  const [error, setError] = useState<string | null>(null);

  const loadFrom = useCallback(async (repository: Repository) => {
    const loadedSettings = await repository.getSettings();
    setSettings(loadedSettings);
    const profiles = await repository.listProfiles();
    const active = profiles.find((candidate) => candidate.id === loadedSettings.activeProfileId) ?? profiles[0] ?? null;
    setProfileState(active);
    setSkills(active ? await repository.getSkillStates(active.id) : {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [db, loadedPack] = await Promise.all([openAppDb(), loadPack()]);
        if (cancelled) return;
        const repository = new Repository(db);
        await loadFrom(repository);
        setPack(loadedPack);
        setRepo(repository);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadFrom]);

  useEffect(() => {
    const root = document.documentElement;
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
    const theme = settings.theme === 'system' ? (prefersDark ? 'dark' : 'light') : settings.theme;
    root.dataset.theme = theme;
    root.dataset.contrast = settings.highContrast ? 'high' : 'normal';
    root.dataset.motion = settings.reducedMotion ? 'reduced' : 'full';
    root.style.setProperty('--text-scale', String(settings.textScale));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#101418' : '#f6f7f9');
  }, [settings]);

  const value = useMemo<AppState | null>(() => {
    if (!repo || !pack) return null;
    return {
      repo,
      pack,
      settings,
      profile,
      skills,
      updateSettings: async (changes) => {
        const next = { ...settings, ...changes };
        setSettings(next);
        await repo.saveSettings(next);
      },
      setProfile: async (next) => {
        await repo.saveProfile(next);
        setProfileState(next);
        if (settings.activeProfileId !== next.id) {
          const nextSettings = { ...settings, activeProfileId: next.id };
          setSettings(nextSettings);
          await repo.saveSettings(nextSettings);
        }
      },
      reloadSkills: async () => {
        if (profile) setSkills(await repo.getSkillStates(profile.id));
      },
      reloadAll: async () => loadFrom(repo)
    };
  }, [repo, pack, settings, profile, skills, loadFrom]);

  if (error) {
    return (
      <main className="screen center">
        <h1>Something went wrong</h1>
        <p className="muted">The app could not open its local storage: {error}</p>
        <p className="muted">Private browsing modes can block storage. Try a normal window.</p>
      </main>
    );
  }
  if (!value) {
    return (
      <main className="screen center" aria-busy="true">
        <p className="muted">Loading…</p>
      </main>
    );
  }
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
