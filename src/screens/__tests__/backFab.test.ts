import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { strings } from '../../strings';
import { BackFab } from '../BackFab';

// The round Back button fixed in the corner (src/screens/BackFab.tsx), on the journey screen since 1.38.0.
// Tests run in Node (no DOM), so this checks the rendered markup.

describe('BackFab', () => {
  it('is a link to the hub showing only an arrow, named "Back" for screen readers', () => {
    expect(renderToStaticMarkup(createElement(BackFab))).toBe(
      `<a class="back-fab" href="#/hub" aria-label="${strings.common.backToHub}"><span aria-hidden="true">←</span></a>`,
    );
  });
});
