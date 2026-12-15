import { useState } from 'react';
import type { Profile } from '../../domain/records';
import { useApp } from '../app-context';
import { skipBaseline } from '../baseline-finalize';
import { newId, nowIso } from '../ids';
import { navigate } from '../router';
import { Screen } from '../components/Screen';

type Step = 'welcome' | 'mode' | 'name' | 'baseline';

export function OnboardingScreen() {
  const { profile, setProfile, repo, reloadSkills } = useApp();
  const [step, setStep] = useState<Step>(profile ? 'baseline' : 'welcome');
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);

  const createProfile = async () => {
    const next: Profile = {
      id: newId('profile'),
      nickname: nickname.trim().slice(0, 24),
      ageBand: '13-15',
      mode: 'coach',
      createdAt: nowIso(),
      topicPreferences: [],
      baselineStatus: 'pending',
      seenDemos: []
    };
    await setProfile(next);
    setStep('baseline');
  };

  const skip = async () => {
    if (!profile || busy) return;
    setBusy(true);
    await skipBaseline(repo, profile, setProfile);
    await reloadSkills();
    navigate({ name: 'home' }, true);
  };

  if (step === 'welcome') {
    return (
      <Screen>
        <section className="stack grow" style={{ justifyContent: 'center' }}>
          <div className="brand-mark" aria-hidden="true">
            RR
          </div>
          <h1 className="display">Read Reflex</h1>
          <p className="lead">Short daily training to make reading words, sentences and on-screen instructions faster and more automatic.</p>
          <div className="card soft small stack" style={{ gap: 6 }}>
            <span>✓ Accuracy first — speed follows</span>
            <span>✓ Everything stays on this device</span>
            <span>✓ No streaks, no leaderboards</span>
          </div>
          <button className="btn primary big" onClick={() => setStep('mode')}>
            Set up
          </button>
        </section>
      </Screen>
    );
  }

  if (step === 'mode') {
    return (
      <Screen title="How will you train?">
        <section className="stack">
          <button className="btn choice big" onClick={() => setStep('name')}>
            <strong>Coach mode</strong>
            <span className="muted small" style={{ display: 'block' }}>
              A reader plus a coach (parent, sibling, tutor) who listens and marks how it went. Includes oral reading.
            </span>
          </button>
          <button className="btn choice big" disabled>
            <strong>Solo mode</strong>
            <span className="muted small" style={{ display: 'block' }}>
              Coming later.
            </span>
          </button>
        </section>
      </Screen>
    );
  }

  if (step === 'name') {
    return (
      <Screen title="Reader's name">
        <section className="stack">
          <label className="field">
            <span>Nickname (optional)</span>
            <input value={nickname} onChange={(event) => setNickname(event.target.value)} maxLength={24} autoComplete="off" placeholder="e.g. Sam" />
          </label>
          <p className="muted small">Only stored on this device. Used on the home screen.</p>
          <button className="btn primary big" onClick={() => void createProfile()}>
            Continue
          </button>
        </section>
      </Screen>
    );
  }

  return (
    <Screen title="Starting check">
      <section className="stack">
        <div className="card stack">
          <p style={{ margin: 0 }}>
            About <strong>12 minutes</strong>. A few words, some sentences, a couple of game-style scenes, and a one-minute read out loud.
          </p>
          <p className="muted small" style={{ margin: 0 }}>
            It picks comfortable starting levels. It is not a test and does not diagnose anything. Levels keep adjusting as you train.
          </p>
        </div>
        <button className="btn primary big" onClick={() => navigate({ name: 'preview', routine: 'baseline' })}>
          Do the starting check
        </button>
        <button className="btn" onClick={() => void skip()} disabled={busy}>
          Skip — start at easy levels
        </button>
      </section>
    </Screen>
  );
}
