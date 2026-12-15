import { useState } from 'react';
import type { Observation, ObservationCategory, ObservationContext } from '../../domain/records';
import { newId, nowIso } from '../ids';

const CATEGORIES: ObservationCategory[] = ['read independently', 'needed prompt', 'missed relevant text', 'other'];
const CONTEXTS: ObservationContext[] = ['game', 'video', 'schoolwork', 'everyday interface', 'session', 'other'];

interface Props {
  profileId: string;
  sessionId?: string;
  onSave: (observation: Observation) => Promise<void>;
}

export function ObservationForm({ profileId, sessionId, onSave }: Props) {
  const [category, setCategory] = useState<ObservationCategory>('read independently');
  const [context, setContext] = useState<ObservationContext>('game');
  const [note, setNote] = useState('');
  const [saved, setSaved] = useState(false);

  if (saved) {
    return (
      <div className="feedback good small" role="status">
        ✓ Note saved
      </div>
    );
  }

  return (
    <form
      className="stack"
      style={{ gap: 10 }}
      onSubmit={async (event) => {
        event.preventDefault();
        await onSave({ id: newId('obs'), profileId, sessionId, createdAt: nowIso(), category, context, note: note.trim().slice(0, 280) });
        setSaved(true);
      }}
    >
      <label className="field">
        <span>What happened</span>
        <select value={category} onChange={(event) => setCategory(event.target.value as ObservationCategory)}>
          {CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {value[0].toUpperCase() + value.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Where</span>
        <select value={context} onChange={(event) => setContext(event.target.value as ObservationContext)}>
          {CONTEXTS.map((value) => (
            <option key={value} value={value}>
              {value[0].toUpperCase() + value.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Note (optional)</span>
        <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} maxLength={280} placeholder="e.g. Read the quest text without asking" />
      </label>
      <button className="btn" type="submit">
        Save note
      </button>
    </form>
  );
}
