import type { PaperScene } from '../../../journeys/paperScene';

/** The pictures a child's home shows of a journey (PaperHome.tsx): what's behind the track, and the traveller. */
export function homePictures(scene: PaperScene, steps: number): { behind: string[]; traveller: string[] } {
  const layers = scene.layers.flatMap((layer) => [
    ...(layer.repeat ? [layer.repeat.pic] : []),
    ...(layer.pieces?.(steps).flatMap((piece) => [piece.pic, ...(piece.on ? [piece.on.cap] : [])]) ?? []),
  ]);
  return { behind: [...new Set([scene.sky.pic, ...layers])], traveller: scene.traveller.art.map((art) => art.pic).filter((name) => !scene.later.includes(name)) };
}
