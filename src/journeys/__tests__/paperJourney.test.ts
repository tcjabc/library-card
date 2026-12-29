import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PaperTrack } from '../../screens/journeys/paper/PaperJourney';
import { strings } from '../../strings';
import { journeySeenKey } from '../journeySeen';
import { JOURNEYS } from '../journeys';
import { standardJourneyDefinition } from '../resolve';
import { ARTS } from './paperArts';

// The paper journeys' tracks, rendered as markup (tests run in Node): what a screen reader is given.

describe.each(ARTS)('$name: the paper track', ({ art }) => {
  const builtIn = JOURNEYS.find((j) => j.theme === art.scene.theme)!;
  const markup = (steps: number, progress: number) => {
    const journey = steps === builtIn.steps ? builtIn : standardJourneyDefinition(builtIn.theme, steps);
    const stage = journey.stages[0];
    return renderToStaticMarkup(
      createElement(PaperTrack, {
        art,
        journey,
        progress,
        readerId: 'r',
        recordId: 'j',
        avatar: '🦊',
        label: 'The track',
        row: (step: number, hopped: number) => ({ label: `Step ${step}.`, stage: step === stage.step ? stage.label : null, cover: step <= hopped ? 'a cover' : null, filled: step <= hopped, current: step === hopped }),
        onFail: () => {},
      }),
    );
  };

  it('is one labelled list with every step in the page’s order, at every length', () => {
    for (let steps = 3; steps <= 30; steps++) {
      const html = markup(steps, 2);
      expect(html.match(/<ol/g)).toHaveLength(1);
      expect(html).toContain('aria-label="The track"');
      expect(html.match(/<li/g)).toHaveLength(steps + 2);
      const at = Array.from({ length: steps }, (_, i) => html.indexOf(`aria-label="Step ${i + 1}."`));
      expect(at.every((i) => i > 0)).toBe(true);
      expect(at[0] > at[1]).toBe(art.scene.direction === 'up');
      expect(html.match(/aria-current="step"/g)).toHaveLength(1);
      expect(html.match(/paper-step--read/g)).toHaveLength(2);
      expect(html).toContain('🦊');
      // Both ends are named, seen or only heard.
      expect(html).toContain(strings.journey.start);
      expect(html).toContain(art.scene.direction === 'up' ? strings.journey.finishUp : strings.journey.finishDown);
    }
  });

  afterEach(() => vi.unstubAllGlobals());

  it('opens at the last hopped step: a book whose hop is waiting looks not done', () => {
    vi.stubGlobal('window', { localStorage: { getItem: (key: string) => (key === journeySeenKey('r', 'j') ? '3' : null), setItem: () => {} } });
    const html = markup(8, 6);
    expect(html.match(/paper-step--read/g)).toHaveLength(3);
    expect(html.match(/a cover/g)).toHaveLength(3);
    expect(html).toMatch(/aria-label="Step 3\."[^>]*aria-current="step"|aria-current="step"[^>]*aria-label="Step 3\."/);
    // The seen step can be past an undone read.
    expect(markup(8, 2).match(/paper-step--read/g)).toHaveLength(2);
  });

  it('says where the reader is before the first book', () => {
    const html = markup(8, 0);
    expect(html).not.toContain('aria-current');
    expect(html).toContain(strings.journey.youAreHere);
  });
});
