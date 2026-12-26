import { customJourneyIdOf, customJourneyRef, parseStandardJourneyId, standardJourneyId, type CustomJourney, type DataStore, type JourneyTheme, type ReaderJourney } from '../data';
import { fmt, strings } from '../strings';
import { getJourney, type Journey, type JourneyStage } from './journeys';

/**
 * One journey definition for any journey a reader can be on (1.25.0): a built-in one from
 * journeys.ts, or a household's custom journey ("custom:<id>", src/data CustomJourney) drawn from
 * a built-in theme at a length of its own. Everything that shows or checks a reader's journey goes
 * through here; the scene, art, colours, direction and poster art follow `theme`, never `id`.
 * docs/custom-journeys-plan.md.
 *
 * A built-in at another length (1.52.0) is a hidden custom journey underneath ("custom:std-…"), but
 * reads as the built-in: its title, never "Our journeys". Its definition comes from the id alone, so
 * it's right even before its row has synced.
 */
export interface ResolvedJourney extends Omit<Journey, 'id' | 'isCustom'> {
  /** The id a reader's journey_id holds: a built-in id, or "custom:<id>". */
  id: string;
  /** A length of its own (scaled stages and scene travel): a household's journey, or a standard one. */
  isCustom: boolean;
  /** A built-in journey at another length (1.52.0): shown and named as the built-in. */
  isStandard?: boolean;
  /** An archived custom journey still resolves: readers on it keep going, history keeps its name. */
  archived?: boolean;
  /** A custom journey's name, or its theme's when it has none: for a card that shows "N books" too. */
  shortTitle?: string;
}

/** "<Theme> · N books", for a custom journey with no name of its own. */
export function customJourneyDefaultName(themeTitle: string, steps: number): string {
  return fmt(strings.journey.customDefaultName, { theme: themeTitle, count: steps });
}

/**
 * A theme's stage labels at another length: each stage at stage × N / the theme's steps, rounded
 * (at least step 1); the last stage on the last step, and any other that lands on or past it, or on
 * a step already labelled, dropped.
 */
export function scaleStages(theme: Pick<Journey, 'steps' | 'stages'>, steps: number): JourneyStage[] {
  if (!theme.stages.length) return [];
  const last = theme.stages[theme.stages.length - 1];
  const out: JourneyStage[] = [];
  const taken = new Set<number>([steps]);
  for (const stage of theme.stages.slice(0, -1)) {
    const step = Math.max(1, Math.round((stage.share ?? stage.step / theme.steps) * steps));
    if (taken.has(step) || step > steps) continue;
    taken.add(step);
    out.push({ step, label: stage.label });
  }
  out.push({ step: steps, label: last.label });
  return out.sort((a, b) => a.step - b.step);
}

/** Books in a built-in journey unless a grown-up picks another length (1.52.0). */
export const STANDARD_LENGTH = 15;
/**
 * The shortest length offered when a length is chosen: a new journey, one of the household's own, a poster.
 * Not the data's rule: MIN_CUSTOM_JOURNEY_STEPS stays 3, so journeys of 3 and 4 books that exist go on working.
 */
export const MIN_NEW_JOURNEY_STEPS = 5;
/** The lengths offered in one tap (any from 5 to 30 with − and +). */
export const STANDARD_PRESETS = [5, 10, 15, 20, 30] as const;

/** A built-in journey at a length: its own definition at its own length, else the same with scaled stages. */
export function standardJourneyDefinition(themeId: JourneyTheme, steps: number = STANDARD_LENGTH): ResolvedJourney {
  const theme = getJourney(themeId)!;
  if (steps === theme.steps) return theme;
  return { ...theme, id: customJourneyRef(standardJourneyId(themeId, steps)), isCustom: true, isStandard: true, steps, stages: scaleStages(theme, steps) };
}

/** The built-in a journey_id shows as (at its own length or another), or null for a household's own journey or an unknown id. */
export function builtInThemeOf(journeyId: string): JourneyTheme | null {
  const builtIn = getJourney(journeyId);
  if (builtIn) return builtIn.id;
  const customId = customJourneyIdOf(journeyId);
  return (customId && parseStandardJourneyId(customId)?.theme) || null;
}

/** Times finished per built-in, every length together, from countCompletedJourneys(). */
export function completedByTheme(counts: Readonly<Record<string, number>>): Partial<Record<JourneyTheme, number>> {
  const out: Partial<Record<JourneyTheme, number>> = {};
  for (const [id, count] of Object.entries(counts)) {
    const theme = builtInThemeOf(id);
    if (theme) out[theme] = (out[theme] ?? 0) + count;
  }
  return out;
}

/** Starts a built-in journey at a length: under its own id at its own length, else the hidden standard one. */
export function startBuiltIn(store: Pick<DataStore, 'startJourney' | 'startStandardJourney'>, readerId: string, theme: JourneyTheme, steps: number): Promise<ReaderJourney> {
  return getJourney(theme)?.steps === steps ? store.startJourney(readerId, theme) : store.startStandardJourney(readerId, theme, steps);
}

/** The definition a journey id gives by itself, with no storage: a built-in, at its own length or another. */
function definitionFromId(id: string): ResolvedJourney | undefined {
  const customId = customJourneyIdOf(id);
  const standard = customId ? parseStandardJourneyId(customId) : null;
  // The reader's own journey_id is kept, whatever the length.
  return standard ? { ...standardJourneyDefinition(standard.theme, standard.steps), id } : getJourney(id);
}

/** A custom journey as a definition, or undefined if its theme isn't one this version has. */
export function customJourneyDefinition(custom: CustomJourney): ResolvedJourney | undefined {
  const theme = getJourney(custom.theme);
  if (!theme) return undefined;
  return {
    ...theme,
    id: `custom:${custom.id}`,
    isCustom: true,
    title: custom.name ?? customJourneyDefaultName(theme.title, custom.steps),
    shortTitle: custom.name ?? theme.title,
    steps: custom.steps,
    stages: scaleStages(theme, custom.steps),
    archived: custom.archived_at !== null,
  };
}

/**
 * The definition for a journey id: a built-in one as it is (unchanged), a "custom:<id>" one from
 * `customs` (archived ones too), or undefined for an id this version can't resolve.
 */
export function resolveJourney(id: string, customs: readonly CustomJourney[]): ResolvedJourney | undefined {
  const known = definitionFromId(id);
  if (known) return known;
  const customId = customJourneyIdOf(id);
  if (!customId) return undefined;
  const custom = customs.find((c) => c.id === customId);
  return custom ? customJourneyDefinition(custom) : undefined;
}

/**
 * resolveJourney for a screen that must not show a half-resolved journey (the celebration): a
 * built-in id is ready at once; a custom one only once `customs` has been read (undefined: still
 * loading), then its definition, or undefined if this device doesn't have it (or its theme).
 */
export function resolveWhenLoaded(
  id: string,
  customs: readonly CustomJourney[] | undefined,
): { ready: true; journey: ResolvedJourney | undefined } | { ready: false } {
  const known = definitionFromId(id);
  if (known) return { ready: true, journey: known };
  if (!customJourneyIdOf(id)) return { ready: true, journey: undefined };
  if (customs === undefined) return { ready: false };
  return { ready: true, journey: resolveJourney(id, customs) };
}

/** resolveJourney from storage: a built-in id needs no read at all; a custom one reads its record. */
export async function loadJourney(store: Pick<DataStore, 'getCustomJourney'>, id: string): Promise<ResolvedJourney | undefined> {
  const known = definitionFromId(id);
  if (known) return known;
  const customId = customJourneyIdOf(id);
  if (!customId) return undefined;
  const custom = await store.getCustomJourney(customId);
  return custom ? customJourneyDefinition(custom) : undefined;
}

/**
 * The custom journeys a list shows (the gallery, the posters), as definitions, oldest first:
 * archived ones are left out, except `keep` (the journey a reader is on, which stays in their view).
 * Standard ones never show here, even then: the built-in's own card does.
 */
export function listedCustomJourneys(customs: readonly CustomJourney[], keep?: string): ResolvedJourney[] {
  return customs
    .filter((c) => !parseStandardJourneyId(c.id) && (c.archived_at === null || `custom:${c.id}` === keep))
    .map(customJourneyDefinition)
    .filter((j): j is ResolvedJourney => j !== undefined);
}
