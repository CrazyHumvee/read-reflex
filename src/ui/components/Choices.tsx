import type { Choice } from '../../domain/content-types';

interface ChoicesProps {
  choices: Choice[];
  onSelect: (choiceId: string) => void;
  selectedId?: string;
  correctId?: string;
  reveal?: boolean;
  disabled?: boolean;
}

export function Choices({ choices, onSelect, selectedId, correctId, reveal, disabled }: ChoicesProps) {
  return (
    <div className="choices" role="group" aria-label="Answer choices">
      {choices.map((choice) => {
        const isCorrect = reveal && choice.id === correctId;
        const isWrongPick = reveal && choice.id === selectedId && choice.id !== correctId;
        const mark = isCorrect ? '✓ ' : isWrongPick ? '✕ ' : '';
        return (
          <button
            key={choice.id}
            className={`btn choice ${isCorrect ? 'correct' : ''} ${isWrongPick ? 'incorrect' : ''}`}
            onClick={() => onSelect(choice.id)}
            disabled={disabled}
            aria-pressed={selectedId === choice.id}
          >
            {mark && <span aria-hidden="true">{mark}</span>}
            {choice.text}
            {isCorrect && <span className="sr-only"> (correct answer)</span>}
            {isWrongPick && <span className="sr-only"> (your answer)</span>}
          </button>
        );
      })}
    </div>
  );
}
