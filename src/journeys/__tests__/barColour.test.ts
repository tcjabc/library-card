import { describe, expect, it } from 'vitest';
import { topColour } from '../barColour';

describe('topColour', () => {
  it('is the sky itself with nothing over it, or only clear sheets', () => {
    expect(topColour('rgb(111, 183, 196)', [])).toBe('rgb(111, 183, 196)');
    expect(topColour('rgb(111, 183, 196)', ['rgba(0, 0, 0, 0)'])).toBe('rgb(111, 183, 196)');
  });
  it('is the sky seen through the sheets, the lowest first', () => {
    expect(topColour('rgb(100, 200, 0)', ['rgba(0, 0, 100, 0.5)'])).toBe('rgb(50, 100, 50)');
    expect(topColour('rgb(100, 100, 100)', ['rgba(0, 0, 0, 0.5)', 'rgb(1, 2, 3)'])).toBe('rgb(1, 2, 3)');
  });
  it('gives up on a colour it cannot read', () => {
    expect(topColour('', [])).toBeNull();
    expect(topColour('rgb(1, 2, 3)', ['transparent'])).toBeNull();
  });
});
