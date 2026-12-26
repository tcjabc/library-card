import type { Reader } from '../data';

/**
 * What starting a journey takes (1.52.0). A child asks, then a grown-up passes the check there and
 * then; a built-in also gets its length picked, one of the household's own keeps the length it was
 * made with. A grown-up reader needs no check. Pure, so it's unit-tested.
 */
export type StartStep = 'ask' | 'check' | 'length';

export function startSteps(reader: Pick<Reader, 'kind'>, kind: 'built-in' | 'own'): StartStep[] {
  return [...(reader.kind === 'grown_up' ? [] : (['ask', 'check'] as const)), ...(kind === 'built-in' ? (['length'] as const) : [])];
}
