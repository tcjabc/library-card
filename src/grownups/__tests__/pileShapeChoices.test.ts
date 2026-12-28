import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PILE_SHAPES, type PileShape } from '../../staircase/pileShapeSetting';
import { strings } from '../../strings';
import { PileShapeChoices } from '../tabs/SkyDecorSection';

// Grown-ups → Settings → Motion and decoration → "Bookstack shape" (src/grownups/tabs/SkyDecorSection.tsx).

const t = strings.grownups.settings;
const render = (value: PileShape, needsFlat = false) => renderToStaticMarkup(createElement(PileShapeChoices, { value, needsFlat, onChange: () => {}, labelledBy: 'shape' }));

describe('Bookstack shape: three big choices', () => {
  it('shows Automatic, Spiral and Flat, the current one pressed, named by the heading', () => {
    for (const value of PILE_SHAPES) {
      const html = render(value);
      expect(html).toContain('aria-labelledby="shape"');
      expect([...html.matchAll(/class="choice__title">([^<]*)</g)].map((m) => m[1])).toEqual([t.pileShapeAuto, t.pileShapeSpiral, t.pileShapeFlat]);
      expect([...html.matchAll(/aria-pressed="(true|false)"/g)].map((m) => m[1])).toEqual(PILE_SHAPES.map((s) => String(s === value)));
    }
  });

  it('says so when Automatic has gone flat here', () => {
    expect(render('auto')).toContain(t.pileShapeAutoDetail);
    expect(render('auto', true)).toContain(t.pileShapeAutoFlat);
    expect(render('spiral', true)).not.toContain(t.pileShapeAutoFlat);
  });

  it('each button chooses its own shape, the current one too (a fresh try)', () => {
    const onChange = vi.fn();
    const group = PileShapeChoices({ value: 'auto', needsFlat: true, onChange }) as ReactElement<{ children: ReactElement<{ onClick: () => void }>[] }>;
    group.props.children.forEach((b) => b.props.onClick());
    expect(onChange.mock.calls.map((c) => c[0])).toEqual(['auto', 'spiral', 'flat']);
  });
});
