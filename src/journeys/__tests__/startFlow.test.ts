import { describe, expect, it } from 'vitest';
import { startSteps } from '../startFlow';

// 1.52.0: who confirms a journey's start, and who picks its length.
describe('starting a journey', () => {
  it('a child always needs a grown-up; only a built-in has a length to pick', () => {
    expect(startSteps({ kind: 'child' }, 'built-in')).toEqual(['ask', 'check', 'length']);
    expect(startSteps({ kind: 'child' }, 'own')).toEqual(['ask', 'check']);
  });

  it('a grown-up reader never does: the length for a built-in, nothing at all for the household’s own', () => {
    expect(startSteps({ kind: 'grown_up' }, 'built-in')).toEqual(['length']);
    expect(startSteps({ kind: 'grown_up' }, 'own')).toEqual([]);
  });
});
