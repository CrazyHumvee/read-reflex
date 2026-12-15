import type { ExerciseKind } from '../../domain/records';
import { EXERCISE_NAMES, drillRoutine, routineMinutes } from '../../domain/session/routines';
import { navigate } from '../router';
import { Screen } from '../components/Screen';

const DRILLS: { exercise: ExerciseKind; blurb: string }[] = [
  { exercise: 'recognition', blurb: 'Read words and short phrases out loud.' },
  { exercise: 'repeated-reading', blurb: 'Read a passage, talk it through, read it again.' },
  { exercise: 'sentence', blurb: 'Read a sentence fast, answer what it meant.' },
  { exercise: 'functional', blurb: 'Game-style screens: read the text to reach the goal.' },
  { exercise: 'assessment', blurb: 'One-minute fresh read. Best once a week or less.' }
];

export function DrillsScreen() {
  return (
    <Screen title="Single drill" back={{ name: 'home' }}>
      <section className="stack">
        {DRILLS.map(({ exercise, blurb }) => (
          <button key={exercise} className="btn choice" onClick={() => navigate({ name: 'preview', routine: exercise })}>
            <span className="row spread">
              <strong>{EXERCISE_NAMES[exercise]}</strong>
              <span className="muted small">{routineMinutes(drillRoutine(exercise))} min</span>
            </span>
            <span className="muted small" style={{ display: 'block' }}>
              {blurb}
            </span>
          </button>
        ))}
      </section>
    </Screen>
  );
}
