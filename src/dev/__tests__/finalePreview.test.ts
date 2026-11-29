import { describe, expect, it } from 'vitest';
import { JOURNEYS } from '../../journeys/journeys';
import { finalePreviewJourney } from '../finalePreview';

// 1.27.0: developer tools → "Play finale" plays a pretend finished journey (nothing stored).

describe('finalePreviewJourney', () => {
  it('a journey’s own length plays the built-in itself', () => {
    for (const journey of JOURNEYS) expect(finalePreviewJourney(journey.id, journey.steps)).toBe(journey);
  });

  it('any other length plays it as a custom journey of that length, with the theme’s scene and direction', () => {
    for (const journey of JOURNEYS) {
      for (const steps of [3, 30]) {
        if (steps === journey.steps) continue;
        expect(finalePreviewJourney(journey.id, steps)).toMatchObject({ isCustom: true, theme: journey.id, steps, direction: journey.direction, emoji: journey.emoji });
      }
    }
  });
});
