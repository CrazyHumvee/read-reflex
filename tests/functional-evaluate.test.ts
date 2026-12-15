import { describe, expect, it } from 'vitest';
import type { FunctionalTask } from '../src/domain/content-types';
import { evaluateAction, EMPTY_PROGRESS } from '../src/domain/functional/evaluate';

function task(overrides: Partial<FunctionalTask>): FunctionalTask {
  return {
    id: 't', revision: 1, band: 1, pool: 'practice', topic: 'x', locale: 'en-CA', source: 'original', kind: 'functional',
    templateId: 'door-panel', objective: 'Open the door.',
    scene: { theme: 'facility', title: '', art: [], hud: [], texts: [], layout: 'row' },
    controls: [
      { id: 'blue', label: 'Blue', action: 'hold' },
      { id: 'red', label: 'Red', action: 'tap' },
      { id: 'map', label: 'Map', action: 'tap' }
    ],
    requiredSequence: [{ controlId: 'blue', minHoldMs: 1000 }],
    orderMatters: true,
    neutralControlIds: ['map'],
    hints: ['Check the screen for useful information.', 'Read the line near the buttons.'],
    explanation: '',
    ...overrides
  };
}

describe('functional evaluation', () => {
  it('requires the hold duration', () => {
    const subject = task({});
    expect(evaluateAction(subject, EMPTY_PROGRESS, { controlId: 'blue', holdMs: 400 }).verdict).toBe('too-short');
    const done = evaluateAction(subject, EMPTY_PROGRESS, { controlId: 'blue', holdMs: 1100 });
    expect(done).toMatchObject({ verdict: 'progress', complete: true });
  });

  it('treats neutral controls as exploration, others as incorrect', () => {
    const subject = task({});
    expect(evaluateAction(subject, EMPTY_PROGRESS, { controlId: 'map' }).verdict).toBe('neutral');
    expect(evaluateAction(subject, EMPTY_PROGRESS, { controlId: 'red' }).verdict).toBe('incorrect');
  });

  it('enforces order when required', () => {
    const subject = task({ requiredSequence: [{ controlId: 'red' }, { controlId: 'blue' }], orderMatters: true });
    expect(evaluateAction(subject, EMPTY_PROGRESS, { controlId: 'blue' }).verdict).toBe('incorrect');
    const first = evaluateAction(subject, EMPTY_PROGRESS, { controlId: 'red' });
    expect(evaluateAction(subject, first.progress, { controlId: 'red' }).verdict).toBe('neutral');
    expect(evaluateAction(subject, first.progress, { controlId: 'blue' }).complete).toBe(true);
  });

  it('accepts any order when order does not matter', () => {
    const subject = task({ requiredSequence: [{ controlId: 'red' }, { controlId: 'blue' }], orderMatters: false });
    const first = evaluateAction(subject, EMPTY_PROGRESS, { controlId: 'blue' });
    expect(first.verdict).toBe('progress');
    expect(evaluateAction(subject, first.progress, { controlId: 'red' }).complete).toBe(true);
  });
});

describe('grouped sequences', () => {
  it('allows any order inside a group but enforces group order', () => {
    const subject = task({
      controls: [
        { id: 'radio', label: 'Radio', action: 'tap' },
        { id: 'door', label: 'Door', action: 'tap' },
        { id: 'ask', label: 'Ask', action: 'tap' },
        { id: 'threaten', label: 'Threaten', action: 'tap' }
      ],
      requiredSequence: [
        { controlId: 'radio', group: 0 },
        { controlId: 'door', group: 0 },
        { controlId: 'ask', group: 1 }
      ],
      orderMatters: true,
      neutralControlIds: []
    });
    expect(evaluateAction(subject, EMPTY_PROGRESS, { controlId: 'ask' }).verdict).toBe('incorrect');
    const first = evaluateAction(subject, EMPTY_PROGRESS, { controlId: 'door' });
    expect(first.verdict).toBe('progress');
    const second = evaluateAction(subject, first.progress, { controlId: 'radio' });
    expect(evaluateAction(subject, second.progress, { controlId: 'ask' }).complete).toBe(true);
  });
});
