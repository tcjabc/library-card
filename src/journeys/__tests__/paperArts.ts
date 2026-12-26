import { readFileSync } from 'node:fs';
import { loadPaper } from '../../screens/journeys/paper/loadPaper';
import { PAPER_NAMES } from '../paperThemes';

/** Every paper journey's art, by its short name (its folder): the paper tests run over them all. */
export const ARTS = await Promise.all(Object.entries(PAPER_NAMES).map(async ([name, theme]) => ({ name, art: await loadPaper(theme) })));
export const artOf = (name: keyof typeof PAPER_NAMES) => ARTS.find((a) => a.name === name)!.art;

/** The views the finish and the journey screen are checked in: phones, the G Pad and iPads, both ways up. */
export const HEIGHTS = [390, 620, 844, 1100];
export const readSource = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
