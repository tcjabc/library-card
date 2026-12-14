/** Placeholder colours rotate through the --cover-placeholder-* tokens (and cover--tone-* classes) by seed. */
const PLACEHOLDER_COLOURS = 4;

/** Which placeholder colour (1–4) a book gets, from its seed (the ISBN, or the title). */
export function placeholderIndex(seed: string): number {
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return (Math.abs(hash) % PLACEHOLDER_COLOURS) + 1;
}
