import { Fragment } from 'react';
import type { Passage } from '../../domain/content-types';

interface PassageTextProps {
  passage: Passage;
  onTapWord?: (wordIndex: number) => void;
  lastWordIndex?: number | null;
}

const WORDLIKE = /[A-Za-z0-9]/;

export function PassageText({ passage, onTapWord, lastWordIndex }: PassageTextProps) {
  let wordIndex = -1;
  return (
    <article className={`passage ${onTapWord ? 'tappable' : ''}`} lang="en-CA">
      <h2>{passage.title}</h2>
      {passage.paragraphs.map((paragraph, paragraphIndex) => (
        <p key={paragraphIndex}>
          {paragraph.split(/\s+/).map((token, tokenIndex) => {
            const isWord = WORDLIKE.test(token);
            if (isWord) wordIndex += 1;
            const index = wordIndex;
            const isLast = isWord && lastWordIndex === index;
            const isAfter = isWord && lastWordIndex !== null && lastWordIndex !== undefined && index > lastWordIndex;
            return (
              <Fragment key={tokenIndex}>
                {tokenIndex > 0 && ' '}
                {isWord && onTapWord ? (
                  <span
                    className={`word ${isLast ? 'last' : ''} ${isAfter ? 'after' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`Word ${index + 1}: ${token}`}
                    onClick={() => onTapWord(index)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onTapWord(index);
                      }
                    }}
                  >
                    {token}
                  </span>
                ) : (
                  <span className={`word ${isLast ? 'last' : ''} ${isAfter ? 'after' : ''}`}>{token}</span>
                )}
              </Fragment>
            );
          })}
        </p>
      ))}
    </article>
  );
}
