import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import PaperJourney from '../../screens/journeys/paper/PaperJourney';
import { JOURNEYS } from '../journeys';
import type { ResolvedJourney } from '../resolve';

// The paper Redwood's track, rendered as markup (tests run in Node): what a screen reader is given.

const redwood = JOURNEYS.find((j) => j.id === 'redwood_tree')!;

const markup = (steps: number, progress: number) =>
  renderToStaticMarkup(
    createElement(PaperJourney, {
      journey: { ...redwood, steps } as ResolvedJourney,
      progress,
      readerId: 'r',
      recordId: 'j',
      avatar: '🦊',
      label: 'The track',
      row: (step: number) => ({ label: `Step ${step}`, stage: step === 2 ? 'Mossy roots' : null, cover: step <= progress ? 'cover' : null, filled: step <= progress, current: step === progress }),
      onFail: () => {},
    }),
  );

describe('the paper track', () => {
  it('is one labelled list with every step, at every length', () => {
    for (let steps = 3; steps <= 30; steps++) {
      const html = markup(steps, 2);
      expect(html.match(/<ol/g)).toHaveLength(1);
      expect(html).toContain('aria-label="The track"');
      expect(html.match(/<li/g)).toHaveLength(steps + 2);
      for (let step = 1; step <= steps; step++) expect(html).toContain(`aria-label="Step ${step}"`);
      expect(html.match(/aria-current="step"/g)).toHaveLength(1);
      expect(html.match(/paper-step--read/g)).toHaveLength(2);
      expect(html).toContain('🦊');
    }
  });

  it('says where the reader is before the first book', () => {
    const html = markup(8, 0);
    expect(html).not.toContain('aria-current');
    expect(html).toContain('visually-hidden');
  });
});
