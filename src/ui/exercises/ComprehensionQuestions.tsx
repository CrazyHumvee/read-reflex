import { useMemo, useState } from 'react';
import type { Question } from '../../domain/content-types';
import { orderChoices } from '../../domain/scheduling/choices';
import { Choices } from '../components/Choices';

export interface ComprehensionAnswer {
  question: Question;
  answerChoiceId?: string;
  correct: boolean;
  coachJudged: boolean;
}

interface Props {
  questions: Question[];
  seed: string;
  note?: string;
  onDone: (answers: ComprehensionAnswer[]) => void;
}

export function ComprehensionQuestions({ questions, seed, note, onDone }: Props) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<ComprehensionAnswer[]>([]);
  const [revealed, setRevealed] = useState<ComprehensionAnswer | null>(null);
  const question = questions[index];
  const choices = useMemo(() => (question ? orderChoices(question, seed) : []), [question, seed]);

  if (!question) return null;

  const answer = (entry: ComprehensionAnswer) => {
    setRevealed(entry);
    setAnswers((previous) => [...previous, entry]);
  };

  const next = () => {
    setRevealed(null);
    if (index + 1 >= questions.length) onDone(answers);
    else setIndex(index + 1);
  };

  return (
    <div className="stack">
      <div className="row spread">
        <span className="coach-label">
          Question {index + 1} of {questions.length}
        </span>
        {note && <span className="pill">{note}</span>}
      </div>
      <div className="card">
        <h2 style={{ margin: 0 }}>{question.prompt}</h2>
      </div>
      <Choices
        choices={choices}
        onSelect={(choiceId) => answer({ question, answerChoiceId: choiceId, correct: choiceId === question.correctChoiceId, coachJudged: false })}
        selectedId={revealed?.answerChoiceId}
        correctId={question.correctChoiceId}
        reveal={revealed !== null}
        disabled={revealed !== null}
      />
      {revealed === null ? (
        <details className="card soft">
          <summary>Coach: answered in their own words?</summary>
          <p className="muted small">Accept an answer that means the same thing as the correct choice.</p>
          <p className="small">
            Correct answer: <strong>{question.choices.find((choice) => choice.id === question.correctChoiceId)?.text}</strong>
          </p>
          <div className="grid-2">
            <button className="btn" onClick={() => answer({ question, correct: true, coachJudged: true })}>
              ✓ Right
            </button>
            <button className="btn" onClick={() => answer({ question, correct: false, coachJudged: true })}>
              ✕ Not right
            </button>
          </div>
        </details>
      ) : (
        <>
          <div className={`feedback ${revealed.correct ? 'good' : 'retry'}`} role="status">
            <div className="label">{revealed.correct ? '✓ Correct' : '→ Not quite'}</div>
            {!revealed.correct && <p className="small muted" style={{ margin: '6px 0 0' }}>{question.explanation}</p>}
          </div>
          <button className="btn primary big" onClick={next}>
            {index + 1 >= questions.length ? 'Done' : 'Next question'}
          </button>
        </>
      )}
    </div>
  );
}
