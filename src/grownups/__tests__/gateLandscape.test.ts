import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LANDSCAPE_BAND, PHONE_LANDSCAPE_BAND } from '../../ui/layoutBands';
import { ParentGate } from '../ParentGate';
import type { DataStore } from '../../data';
import { NewPin } from '../pin/NewPin';
import { PinPad } from '../pin/PinPad';
import { PinPrompt } from '../pin/PinPrompt';

// 1.45.1: in the landscape band the gate and the PIN pad put what's asked on the left and the
// number pad on the right, so all four rows of keys show on a phone or tablet on its side
// (at 844x390 the pad used to run off the bottom). These guard the pieces that layout needs.

const base = readFileSync(new URL('../../ui/base.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The body of every top-level @media block with exactly this prelude, joined. */
function bandCss(band: string): string {
  let out = '';
  let at = 0;
  for (;;) {
    const start = base.indexOf(`@media ${band} {`, at);
    if (start < 0) return out;
    let depth = 0;
    let i = base.indexOf('{', start);
    const open = i;
    for (; i < base.length; i++) {
      if (base[i] === '{') depth++;
      else if (base[i] === '}' && --depth === 0) break;
    }
    out += base.slice(open + 1, i);
    at = i;
  }
}

/** The declarations of one rule (selector written exactly) in a piece of CSS. */
function rule(css: string, selector: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at, `no "${selector}" rule`).toBeGreaterThanOrEqual(0);
  return css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
}

describe('the gate and PIN pad in the landscape band', () => {
  const band = bandCss(LANDSCAPE_BAND);

  it('split into what is asked and the keys (markup)', () => {
    const gate = renderToStaticMarkup(createElement(ParentGate, { onPass: () => {}, onCancel: () => {}, title: 'Grown-ups only', reason: 'First' }));
    expect(gate).toMatch(/class="gate gate--pad"/);
    expect(gate).toMatch(/class="gate__info"><h1 class="kid-title gate__title">Grown-ups only<\/h1>/);
    expect(gate).toMatch(/class="gate__keys"><div class="numpad"/);

    const pin = renderToStaticMarkup(
      createElement(PinPad, { label: 'Enter the household PIN', onSubmit: () => {}, after: createElement('button', null, 'Forgot the PIN?') }),
    );
    expect(pin).toMatch(/class="gate gate--pad"/);
    expect(pin).toMatch(/class="gate__info">.*class="pin-dots"/);
    expect(pin).toMatch(/class="gate__keys"><div class="numpad"/);
    expect(pin).toMatch(/class="gate__after"><button>Forgot the PIN\?<\/button>/);
  });

  it('the PIN screen and choosing a PIN keep the heading beside the keys, as the pad’s own (nothing round it)', () => {
    const cancel = { label: 'Back', onCancel: () => {} };
    const prompt = renderToStaticMarkup(createElement(PinPrompt, { store: {} as DataStore, title: 'Grown-ups only', onPass: () => {}, onForgot: () => {}, cancel }));
    expect(prompt).toMatch(/^<div class="gate gate--pad"[^>]*><div class="gate__info"><h1 class="kid-title gate__title">Grown-ups only<\/h1>/);
    expect(prompt).toMatch(/class="gate__after">.*Forgot the PIN\?.*Back/);
    const choose = renderToStaticMarkup(createElement(NewPin, { title: 'Grown-ups only', reason: 'Why', onSave: async () => {} }));
    expect(choose).toMatch(/^<div class="gate gate--pad"[^>]*><div class="gate__info"><h1 class="kid-title gate__title">Grown-ups only<\/h1>/);
  });

  it('a pad under the Forgot the PIN sheet is off, so a keyboard can’t type a wrong PIN into it', () => {
    const pad = (covered: boolean) => renderToStaticMarkup(createElement(PinPad, { label: 'PIN', onSubmit: () => {}, covered }));
    const keys = (html: string) => html.match(/<button[^>]*numpad__key[^>]*>/g) ?? [];
    expect(keys(pad(true)).every((key) => key.includes('disabled'))).toBe(true);
    expect(keys(pad(false)).filter((key) => !key.includes('disabled'))).toHaveLength(10);
  });

  it('are two equal columns: what is asked beside the keys', () => {
    const pad = rule(band, '.gate--pad');
    expect(pad).toMatch(/display:\s*grid/);
    expect(pad).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(0,\s*1fr\)/);
    expect(rule(band, '.gate--pad > .gate__keys')).toMatch(/grid-area:\s*keys/);
    expect(rule(band, '.gate--pad > .gate__info')).toMatch(/grid-area:\s*info/);
  });

  it('keep every key at least the tap target, filling the gate screen’s height', () => {
    const pad = rule(band, '.gate-page .numpad');
    expect(pad).toMatch(/grid-template-rows:\s*repeat\(4,\s*minmax\(var\(--tap-target\),\s*1fr\)\)/);
    expect(pad).toMatch(/max-height:\s*calc\(4 \* var\(--numpad-key-max\)/);
    // The gate's screen is the visible screen (no vh: Chrome 103's is taller than the screen).
    expect(rule(band, '.gate-page')).toMatch(/position:\s*fixed/);
  });

  it('use no newer viewport units or range media queries (Chrome 103, Safari 15.4)', () => {
    const gateCss = band + bandCss(PHONE_LANDSCAPE_BAND);
    expect(gateCss).not.toMatch(/\d(?:d|s|l)?v[hw]\b/);
    expect(base).not.toMatch(/@media[^{]*(?:width|height)\s*[<>]=?/);
  });

  it('keep the typed answer and "Check the words" in view while longer content scrolls', () => {
    expect(rule(band, '.gate-page .gate__answer')).toMatch(/position:\s*sticky/);
    expect(rule(band, '.gate-page .gate--pad > .gate__info')).toMatch(/overflow-y:\s*auto/);
    expect(rule(band, '.forgot-words__action')).toMatch(/position:\s*sticky/);
  });
});
