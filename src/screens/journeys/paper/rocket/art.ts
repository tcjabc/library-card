import type { PaperArt } from '../pictures';
import list from './pictures.json';
import { scene } from './scene';

export const art: PaperArt = { scene, list, urls: import.meta.glob<string>('./*.webp', { eager: true, query: '?url&no-inline', import: 'default' }) };
