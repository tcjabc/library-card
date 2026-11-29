import { describe, expect, it } from 'vitest';
import { navigationTracker } from '../router';

// 1.27.0: the journey finale skips on Back, but not on the app's own redirects (the journey screen
// sending the reader to the gallery as the journey completes). navigate() tells the tracker which
// hash it is about to set; the router's hashchange listener hears every change first.

describe('navigationTracker: the app’s own hash changes vs Back / Forward', () => {
  it('a change to the hash navigate() set is the app’s', () => {
    const tracker = navigationTracker();
    tracker.expect('#/journeys');
    expect(tracker.heard('#/journeys')).toBe(true);
    expect(tracker.lastFromApp).toBe(true);
  });

  it('a change nobody announced (Back, Forward, a typed address) is the reader’s', () => {
    const tracker = navigationTracker();
    expect(tracker.heard('#/hub')).toBe(false);
    expect(tracker.lastFromApp).toBe(false);
  });

  it('an announcement counts once: Back afterwards, even to the same address, is the reader’s', () => {
    const tracker = navigationTracker();
    tracker.expect('#/journeys');
    tracker.heard('#/journeys');
    expect(tracker.heard('#/journeys')).toBe(false);
  });

  it('an announced change that lands somewhere else (Back pressed first) is the reader’s, and clears the announcement', () => {
    const tracker = navigationTracker();
    tracker.expect('#/journeys');
    expect(tracker.heard('#/shelf')).toBe(false);
    expect(tracker.heard('#/journeys')).toBe(false);
  });
});
