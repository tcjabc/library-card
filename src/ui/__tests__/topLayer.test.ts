import { describe, expect, it } from 'vitest';
import { topModal } from '../topLayer';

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
