import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { openModal, topModal } from '../topLayer';

// 1.38.1: a toast (and its Undo) goes inside the topmost open modal dialog, or it is hidden behind
// the sheet it was made in (a read inside a collection's set sheet). Confetti uses the same choice.

function dialog(name: string, modal: boolean | 'unknown' = true): Element {
  return {
    name,
    matches: (selector: string) => {
      if (modal === 'unknown') throw new DOMException(`'${selector}' is not a valid selector.`, 'SyntaxError');
      return selector === ':modal' && modal;
    },
  } as unknown as Element;
}

function page(...open: Element[]) {
  return {
    querySelectorAll: (selector: string) => {
      expect(selector).toBe('dialog[open]');
      return open as unknown as NodeListOf<Element>;
    },
  };
}

describe('topModal (where a toast shows)', () => {
  it('is the page (null) when no dialog is open', () => {
    expect(topModal(page())).toBeNull();
  });

  it('is the open sheet', () => {
    const sheet = dialog('set sheet');
    expect(topModal(page(sheet))).toBe(sheet);
  });

  it('is the last open modal dialog when one opened over another (the read sheet over a set sheet)', () => {
    const set = dialog('set sheet');
    const read = dialog('read sheet');
    expect(topModal(page(set, read))).toBe(read);
  });

  it('is the one opened last, even when it is earlier in the page (a focus view opened again under a celebration, 1.50.2)', () => {
    const opens = (name: string) => Object.assign(dialog(name), { showModal: vi.fn() }) as unknown as HTMLDialogElement;
    const focusView = opens('focus view');
    const celebration = opens('celebration');
    openModal(focusView);
    openModal(celebration);
    expect(topModal(page(focusView, celebration))).toBe(celebration);
    openModal(focusView);
    expect(focusView.showModal).toHaveBeenCalledTimes(2);
    expect(topModal(page(focusView, celebration))).toBe(focusView);
    // Closed, it no longer counts.
    expect(topModal(page(celebration))).toBe(celebration);
  });

  it('every dialog in the app opens with openModal, so the order is always known', () => {
    const src = join(process.cwd(), 'src');
    const direct = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.tsx?$/.test(f) && !f.includes('__tests__') && !f.endsWith('topLayer.ts'))
      .filter((f) => /\.showModal\(\);/.test(readFileSync(join(src, f), 'utf8')));
    expect(direct).toEqual([]);
  });

  it('skips an open dialog that is not modal', () => {
    const sheet = dialog('sheet');
    expect(topModal(page(sheet, dialog('inline', false)))).toBe(sheet);
    expect(topModal(page(dialog('inline', false)))).toBeNull();
  });

  it('counts an open dialog as modal where `:modal` is unknown (Chrome 103)', () => {
    const old = dialog('sheet', 'unknown');
    expect(topModal(page(old))).toBe(old);
  });
});
