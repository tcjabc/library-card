/**
 * The colour at the top of a paper finish, for the phone's status bar (docs/journeys.md, "The finish";
 * pure, unit-tested): the sky with whatever see-through sheets lie over it. As computed styles give them:
 * "rgb(…)" or "rgba(…)".
 */

type Rgba = readonly [number, number, number, number];

function parse(colour: string): Rgba | null {
  const v = colour.match(/[\d.]+/g)?.map(Number);
  if (!/^rgba?\(/.test(colour) || !v || v.length < 3) return null;
  return [v[0], v[1], v[2], v[3] ?? 1];
}

/** `sky` seen through `sheets`, the lowest first; or null when a colour can't be read. */
export function topColour(sky: string, sheets: readonly string[]): string | null {
  const all = [sky, ...sheets].map(parse);
  if (all.some((c) => c === null)) return null;
  const [base, ...rest] = all as Rgba[];
  const seen = rest.reduce<readonly number[]>((under, [r, g, b, a]) => [r, g, b].map((c, i) => c * a + under[i] * (1 - a)), base.slice(0, 3));
  return `rgb(${seen.map(Math.round).join(', ')})`;
}
