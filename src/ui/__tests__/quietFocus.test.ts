import { afterEach, describe, expect, it } from 'vitest';
import { countsAsKeyboard, focusQuietly, lastInput, QUIET_FOCUS, quietDialogStart, quietFocusWanted, trackLastInput } from '../quietFocus';

// 1.39.1: Safari on iPhone drew the focus ring on the ✕ a sheet focuses as it opens after a tap.
// Focus the app moves itself is "quiet" (no ring) unless the last input was a key press.

type Listener = (event: unknown) => void;

function fakePage() {
  const listeners = new Map<string, Listener>();
  const elements: FakeElement[] = [];
  const doc = {
    activeElement: null as FakeElement | null,
    addEventListener: (type: string, fn: Listener, capture: boolean) => {
      expect(capture).toBe(true);
      listeners.set(type, fn);
    },
    removeEventListener: (type: string) => listeners.delete(type),
    querySelectorAll: (selector: string) => {
      expect(selector).toBe(`[${QUIET_FOCUS}]`);
      return elements.filter((el) => el.attrs.has(QUIET_FOCUS));
    },
  };
  const element = (focusable = true, inside: FakeElement[] = []) => {
    const el: FakeElement = {
      attrs: new Set(),
      blur: [],
      ownerDocument: doc,
      hasAttribute: (name) => el.attrs.has(name),
      setAttribute: (name) => void el.attrs.add(name),
      removeAttribute: (name) => void el.attrs.delete(name),
      addEventListener: (type, fn) => {
        expect(type).toBe('blur');
        el.blur.push(fn);
      },
      focus: () => {
        if (!focusable) return;
        const was = doc.activeElement;
        if (was && was !== el) was.blur.splice(0).forEach((fn) => fn());
        doc.activeElement = el;
      },
      contains: (other) => other === el || inside.includes(other as FakeElement),
    };
    elements.push(el);
    return el;
  };
  const press = (type: 'keydown' | 'pointerdown', key = 'Tab', mods: Partial<KeyboardEvent> = {}) =>
    listeners.get(type)?.({ key, metaKey: false, ctrlKey: false, altKey: false, ...mods });
  return { doc, element, press, listeners };
}

interface FakeElement {
  attrs: Set<string>;
  blur: (() => void)[];
  ownerDocument: unknown;
  hasAttribute: (name: string) => boolean;
  setAttribute: (name: string) => void;
  removeAttribute: (name: string) => void;
  addEventListener: (type: string, fn: () => void) => void;
  focus: () => void;
  contains: (other: unknown) => boolean;
}

const asEl = (el: FakeElement) => el as unknown as HTMLElement;

let stop: (() => void) | null = null;
afterEach(() => {
  stop?.();
  stop = null;
});

describe('quietFocusWanted / countsAsKeyboard', () => {
  it('shows the ring only after a key press', () => {
    expect(quietFocusWanted('keyboard')).toBe(false);
    expect(quietFocusWanted('pointer')).toBe(true);
    // Nothing pressed yet (a celebration as the app opens): quiet.
    expect(quietFocusWanted(null)).toBe(true);
  });

  it('does not count a lone modifier or a shortcut as keyboard use', () => {
    const key = (k: string, mods: Partial<KeyboardEvent> = {}) => countsAsKeyboard({ key: k, metaKey: false, ctrlKey: false, altKey: false, ...mods });
    expect(key('Tab')).toBe(true);
    expect(key('Enter')).toBe(true);
    expect(key(' ')).toBe(true);
    expect(key('Escape')).toBe(true);
    expect(key('ArrowDown')).toBe(true);
    expect(key('Shift')).toBe(false);
    expect(key('Meta')).toBe(false);
    expect(key('Tab', { metaKey: true })).toBe(false);
    expect(key('Tab', { altKey: true })).toBe(false);
  });
});

describe('trackLastInput / focusQuietly / quietDialogStart', () => {
  it('after a tap: the focus moves, quietly; the mark goes when the focus leaves', () => {
    const { doc, element, press } = fakePage();
    stop = trackLastInput(doc as unknown as Document);
    press('pointerdown');
    expect(lastInput()).toBe('pointer');
    const cover = element();
    focusQuietly(asEl(cover));
    expect(doc.activeElement).toBe(cover);
    expect(cover.attrs.has(QUIET_FOCUS)).toBe(true);
    element().focus();
    expect(cover.attrs.has(QUIET_FOCUS)).toBe(false);
  });

  it('after a key press: the focus moves with the ring (no mark)', () => {
    const { doc, element, press } = fakePage();
    stop = trackLastInput(doc as unknown as Document);
    press('pointerdown');
    press('keydown', 'Enter');
    expect(lastInput()).toBe('keyboard');
    const cover = element();
    focusQuietly(asEl(cover));
    expect(doc.activeElement).toBe(cover);
    expect(cover.attrs.has(QUIET_FOCUS)).toBe(false);
  });

  it('a key press after a quiet focus brings the ring back (keyboard navigation from there)', () => {
    const { doc, element, press } = fakePage();
    stop = trackLastInput(doc as unknown as Document);
    press('pointerdown');
    const close = element();
    focusQuietly(asEl(close));
    press('keydown', 'Shift');
    expect(close.attrs.has(QUIET_FOCUS)).toBe(true);
    press('keydown', 'Tab');
    expect(close.attrs.has(QUIET_FOCUS)).toBe(false);
  });

  it('leaves no mark on an element that did not take the focus', () => {
    const { doc, element, press } = fakePage();
    stop = trackLastInput(doc as unknown as Document);
    press('pointerdown');
    const gone = element(false);
    focusQuietly(asEl(gone));
    expect(gone.attrs.has(QUIET_FOCUS)).toBe(false);
    focusQuietly(null);
  });

  it('marks the control showModal() focused, after a tap only', () => {
    const { doc, element, press } = fakePage();
    stop = trackLastInput(doc as unknown as Document);
    const close = element();
    const dialog = element(true, [close]);
    press('pointerdown');
    close.focus();
    quietDialogStart(dialog as unknown as HTMLDialogElement);
    expect(close.attrs.has(QUIET_FOCUS)).toBe(true);

    close.attrs.clear();
    press('keydown', 'Enter');
    quietDialogStart(dialog as unknown as HTMLDialogElement);
    expect(close.attrs.has(QUIET_FOCUS)).toBe(false);
  });

  it('does not mark the dialog itself or an element outside it', () => {
    const { doc, element, press } = fakePage();
    stop = trackLastInput(doc as unknown as Document);
    const outside = element();
    const dialog = element(true, []);
    press('pointerdown');
    outside.focus();
    quietDialogStart(dialog as unknown as HTMLDialogElement);
    expect(outside.attrs.has(QUIET_FOCUS)).toBe(false);
    dialog.focus();
    quietDialogStart(dialog as unknown as HTMLDialogElement);
    expect(dialog.attrs.has(QUIET_FOCUS)).toBe(false);
  });

  it('stops watching when told', () => {
    const { doc, press, listeners } = fakePage();
    stop = trackLastInput(doc as unknown as Document);
    press('keydown', 'Tab');
    stop();
    stop = null;
    expect(listeners.size).toBe(0);
    press('pointerdown');
    expect(lastInput()).toBe('keyboard');
  });
});
