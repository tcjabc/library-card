import { describe, expect, it } from 'vitest';
import { dragSpeed, FOCUS_SWIPE_DISTANCE, focusBackStep, largerCoverUrl, swipeCloses } from '../bookFocus';
import { readStateText } from '../readFlow';

// 1.39.0: the book focus view (src/ui/BookFocus.tsx; docs/layout.md, "The book focus view").

describe('largerCoverUrl (the sharper cover that fades in)', () => {
  it('turns an Open Library -M cover into its -L copy, keeping the query', () => {
    expect(largerCoverUrl('https://covers.openlibrary.org/b/isbn/9780141036144-M.jpg?default=false')).toBe(
      'https://covers.openlibrary.org/b/isbn/9780141036144-L.jpg?default=false',
    );
    expect(largerCoverUrl('https://covers.openlibrary.org/b/id/8237000-M.jpg')).toBe('https://covers.openlibrary.org/b/id/8237000-L.jpg');
    expect(largerCoverUrl('https://covers.openlibrary.org/b/olid/OL7353617M-M.jpg')).toBe('https://covers.openlibrary.org/b/olid/OL7353617M-L.jpg');
  });

  it('has none for a photo, another site, an -S or -L cover, or no cover', () => {
    for (const url of [
      'blob:https://example.test/1234',
      'data:image/jpeg;base64,AAAA',
      'https://books.google.com/books/content?id=x&printsec=frontcover&img=1&zoom=1',
      'https://covers.openlibrary.org/b/isbn/9780141036144-S.jpg',
      'https://covers.openlibrary.org/b/isbn/9780141036144-L.jpg',
      'http://covers.openlibrary.org/b/isbn/9780141036144-M.jpg',
      '',
      null,
    ]) {
      expect(largerCoverUrl(url), String(url)).toBeNull();
    }
  });
});

describe('swipeCloses (a swipe down closes the view)', () => {
  it('closes past the distance, or a third of a short card', () => {
    expect(swipeCloses(FOCUS_SWIPE_DISTANCE, 0, 800)).toBe(true);
    expect(swipeCloses(FOCUS_SWIPE_DISTANCE - 1, 0, 800)).toBe(false);
    expect(swipeCloses(100, 0, 300)).toBe(true);
    expect(swipeCloses(99, 0, 300)).toBe(false);
  });

  it('closes on a flick down once past the tap slop', () => {
    expect(swipeCloses(30, 0.5, 800)).toBe(true);
    expect(swipeCloses(30, 0.2, 800)).toBe(false);
    expect(swipeCloses(5, 2, 800)).toBe(false);
  });

  it('never on a drag up', () => {
    expect(swipeCloses(-200, -1, 800)).toBe(false);
    expect(swipeCloses(-200, 1, 800)).toBe(false);
  });

  it('measures the speed over the last ~100 ms of the drag', () => {
    expect(dragSpeed([])).toBe(0);
    expect(dragSpeed([{ t: 0, y: 0 }])).toBe(0);
    expect(dragSpeed([{ t: 0, y: 0 }, { t: 50, y: 10 }, { t: 400, y: 20 }, { t: 450, y: 70 }])).toBe(1);
    expect(dragSpeed([{ t: 0, y: 0 }, { t: 100, y: 50 }])).toBe(0.5);
  });
});

describe('focusBackStep (Back closes only the topmost dialog)', () => {
  it('stays while the view’s own history entry is current', () => {
    expect(focusBackStep(true, true)).toBe('stay');
    expect(focusBackStep(true, false)).toBe('stay');
  });

  it('closes the view when it is on top', () => {
    expect(focusBackStep(false, true)).toBe('close');
  });

  it('closes the dialog over it (the read sheet) instead, keeping the view', () => {
    expect(focusBackStep(false, false)).toBe('close-top');
  });
});

describe('readStateText (a cover’s read state, said)', () => {
  it('says nothing for an unread book, "Read" once, the count after that, and a waiting read', () => {
    expect(readStateText(0, false)).toBe('');
    expect(readStateText(1, false)).toBe('Read');
    expect(readStateText(3, false)).toBe('Read 3 times');
    expect(readStateText(0, true)).toBe('Waiting for a grown-up');
    expect(readStateText(2, true)).toBe('Read 2 times, Waiting for a grown-up');
  });
});
