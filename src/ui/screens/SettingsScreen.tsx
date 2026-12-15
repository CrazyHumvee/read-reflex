import { useRef, useState } from 'react';
import type { Band } from '../../domain/content-types';
import type { AppSettings, SkillKind, SkillState } from '../../domain/records';
import { applyOverride, createSkillState, restoreAutomatic } from '../../domain/adaptation/adapt';
import { DEFAULT_ADAPTATION } from '../../domain/adaptation/config';
import { useApp } from '../app-context';
import { buildBackup, oralCsv, parseBackup, shareOrDownload, trialsCsv } from '../export';
import { nowIso } from '../ids';
import { navigate } from '../router';
import { Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';

const SKILL_LABELS: Record<SkillKind, string> = { recognition: 'Words', passage: 'Passages', sentence: 'Sentences', functional: 'Scenes' };
const BANDS: Band[] = [1, 2, 3, 4];

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="toggle-row">
      <span>
        {label}
        {hint && <span className="muted small" style={{ display: 'block' }}>{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

export function SettingsScreen() {
  const { repo, settings, updateSettings, profile, skills, reloadSkills, reloadAll, setProfile } = useApp();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const today = new Date().toISOString().slice(0, 10);

  const update = (changes: Partial<AppSettings>) => void updateSettings(changes);

  const skillState = (skill: SkillKind): SkillState =>
    skills[skill] ??
    createSkillState(profile?.id ?? 'none', skill, 1, skill === 'sentence' ? { band: 1, msPerWord: DEFAULT_ADAPTATION.defaultMsPerWord, selfPaced: false } : undefined);

  const override = async (skill: SkillKind, changes: { band?: Band; msPerWord?: number; selfPaced?: boolean }) => {
    await repo.saveSkillState(applyOverride(skillState(skill), changes, { nowIso: nowIso() }));
    await reloadSkills();
  };

  const restore = async (skill: SkillKind) => {
    await repo.saveSkillState(restoreAutomatic(skillState(skill), { nowIso: nowIso() }));
    await reloadSkills();
  };

  const setAssessmentBand = async (band: Band) => {
    await repo.saveSkillState({ ...skillState('passage'), assessmentBand: band });
    await reloadSkills();
  };

  const importBackup = async (file: File) => {
    try {
      const data = parseBackup(await file.text());
      await repo.restoreAll(data);
      await reloadAll();
      setMessage('Backup restored.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not read that file.');
    }
  };

  const deleteEverything = async () => {
    await repo.deleteAll();
    setConfirmDelete(false);
    await reloadAll();
    navigate({ name: 'onboarding' }, true);
  };

  return (
    <Screen title="Settings" back={{ name: 'home' }}>
      <section className="stack">
        <div className="card stack" style={{ gap: 4 }}>
          <div className="coach-label">Display</div>
          <label className="toggle-row">
            <span>Theme</span>
            <select value={settings.theme} onChange={(event) => update({ theme: event.target.value as AppSettings['theme'] })}>
              <option value="system">Match device</option>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
          </label>
          <label className="toggle-row">
            <span>Text size</span>
            <select value={settings.textScale} onChange={(event) => update({ textScale: Number(event.target.value) })}>
              <option value={0.9}>Smaller</option>
              <option value={1}>Normal</option>
              <option value={1.15}>Larger</option>
              <option value={1.3}>Largest</option>
            </select>
          </label>
          <Toggle label="High contrast" checked={settings.highContrast} onChange={(value) => update({ highContrast: value })} />
          <Toggle label="Reduce motion" checked={settings.reducedMotion} onChange={(value) => update({ reducedMotion: value })} />
          <Toggle label="Vibration" checked={settings.haptics} onChange={(value) => update({ haptics: value })} />
          <Toggle label="Sounds" hint="Beep at the end of the one-minute read" checked={settings.sound} onChange={(value) => update({ sound: value })} />
        </div>

        <div className="card stack" style={{ gap: 4 }}>
          <div className="coach-label">Training</div>
          <label className="toggle-row">
            <span>Main routine</span>
            <select value={settings.preferredRoutine} onChange={(event) => update({ preferredRoutine: event.target.value as AppSettings['preferredRoutine'] })}>
              <option value="default">Standard</option>
              <option value="awareness">Text-awareness focus</option>
            </select>
          </label>
          <Toggle
            label="Untimed sentences"
            hint="Turns off the time limit. Use if timing causes stress. Results are marked as assisted."
            checked={settings.untimedSentences}
            onChange={(value) => update({ untimedSentences: value })}
          />
        </div>

        {profile && (
          <details className="card">
            <summary>Coach: difficulty levels</summary>
            <p className="muted small">Levels change automatically. Setting one here pauses automatic changes for that skill until you restore them.</p>
            <div className="stack" style={{ gap: 12 }}>
              {(['recognition', 'passage', 'sentence', 'functional'] as SkillKind[]).map((skill) => {
                const state = skillState(skill);
                return (
                  <div key={skill} className="stack" style={{ gap: 6 }}>
                    <div className="row spread">
                      <strong>{SKILL_LABELS[skill]}</strong>
                      {state.manualOverride ? (
                        <button className="btn ghost small" onClick={() => void restore(skill)}>
                          Restore automatic
                        </button>
                      ) : (
                        <span className="muted small">Automatic</span>
                      )}
                    </div>
                    <div className="segmented" role="group" aria-label={`${SKILL_LABELS[skill]} band`}>
                      {BANDS.map((band) => (
                        <button key={band} className={state.band === band ? 'active' : ''} onClick={() => void override(skill, { band })}>
                          Band {band}
                        </button>
                      ))}
                    </div>
                    {skill === 'sentence' && state.sentence && (
                      <div className="row">
                        <button className="btn small" onClick={() => void override(skill, { msPerWord: Math.min(DEFAULT_ADAPTATION.maxMsPerWord, state.sentence!.msPerWord + 100) })}>
                          More time
                        </button>
                        <span className="small">{state.sentence.selfPaced ? 'Untimed' : `${state.sentence.msPerWord} ms/word`}</span>
                        <button className="btn small" onClick={() => void override(skill, { msPerWord: Math.max(DEFAULT_ADAPTATION.minMsPerWord, state.sentence!.msPerWord - 100) })}>
                          Less time
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
              <div className="stack" style={{ gap: 6 }}>
                <strong>Fresh read check level</strong>
                <p className="muted small" style={{ margin: 0 }}>
                  Checks are only compared within the same level. Change only when the current level feels clearly too easy or hard.
                </p>
                <div className="segmented" role="group" aria-label="Check level">
                  {BANDS.map((band) => (
                    <button key={band} className={(skills.passage?.assessmentBand ?? 2) === band ? 'active' : ''} onClick={() => void setAssessmentBand(band)}>
                      Band {band}
                    </button>
                  ))}
                </div>
              </div>
              {profile.baselineStatus !== 'pending' && (
                <button className="btn ghost" onClick={() => navigate({ name: 'preview', routine: 'baseline' })}>
                  Redo starting check
                </button>
              )}
            </div>
          </details>
        )}

        <div className="card stack" style={{ gap: 8 }}>
          <div className="coach-label">Your data</div>
          <p className="muted small" style={{ margin: 0 }}>
            Everything is stored only on this device. Nothing is sent anywhere. Back up before clearing browser data or switching phones.
          </p>
          <button className="btn" onClick={async () => shareOrDownload(`read-reflex-backup-${today}.json`, await buildBackup(repo), 'application/json')}>
            Back up (JSON)
          </button>
          {profile && (
            <div className="grid-2">
              <button className="btn" onClick={async () => shareOrDownload(`read-reflex-trials-${today}.csv`, trialsCsv(await repo.listTrials(profile.id)), 'text/csv')}>
                Items CSV
              </button>
              <button className="btn" onClick={async () => shareOrDownload(`read-reflex-reading-${today}.csv`, oralCsv(await repo.listOralSamples(profile.id)), 'text/csv')}>
                Reading CSV
              </button>
            </div>
          )}
          <button className="btn" onClick={() => fileInput.current?.click()}>
            Restore from backup
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importBackup(file);
              event.target.value = '';
            }}
          />
          {profile && (
            <label className="field">
              <span>Reader nickname</span>
              <input
                defaultValue={profile.nickname}
                maxLength={24}
                onBlur={(event) => {
                  const nickname = event.target.value.trim();
                  if (nickname !== profile.nickname) void setProfile({ ...profile, nickname });
                }}
              />
            </label>
          )}
          <button className="btn danger" onClick={() => setConfirmDelete(true)}>
            Delete all data
          </button>
          {message && (
            <p className="small" role="status">
              {message}
            </p>
          )}
        </div>

        <button className="btn ghost" onClick={() => navigate({ name: 'help' })}>
          Coach guide and privacy
        </button>
        <p className="muted small center-text">Read Reflex · works offline</p>
      </section>

      {confirmDelete && (
        <Sheet label="Delete all data" onDismiss={() => setConfirmDelete(false)}>
          <h2>Delete everything?</h2>
          <p className="muted">All sessions, scores, notes and settings on this device are removed. This cannot be undone unless you have a backup.</p>
          <label className="field">
            <span>Type DELETE to confirm</span>
            <input value={deleteText} onChange={(event) => setDeleteText(event.target.value)} autoComplete="off" />
          </label>
          <button className="btn danger big" disabled={deleteText.trim().toUpperCase() !== 'DELETE'} onClick={() => void deleteEverything()}>
            Delete all data
          </button>
          <button className="btn" onClick={() => setConfirmDelete(false)}>
            Cancel
          </button>
        </Sheet>
      )}
    </Screen>
  );
}
