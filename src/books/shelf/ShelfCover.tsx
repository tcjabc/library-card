import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cachedCoverLook } from '../../staircase/coverCache';
import { fmt, strings } from '../../strings';
import { placeholderIndex } from '../../ui/coverTone';
import { coverBox, DEFAULT_ASPECT, type Box } from './shelfLayout';

interface ShelfCoverProps {
  title: string;
  coverUrl: string | null;
  /** Picks the placeholder colour when this device doesn't know the cover's own (the ISBN). */
  seed: string;
  /** The room the cover has: its cell, as tall as the row (CoverShelf). */
  room: Box;
  /** Load at once rather than when near the screen (the first rows). */
  eager?: boolean;
  /** More classes for the cover's box (a set's). */
  className?: string;
  /**
   * A sharper copy of the same cover (bookFocus.largerCoverUrl), faded in over it once loaded: the
   * spine shelf prototype's focus panel, where the cover is big.
   */
  largeUrl?: string | null;
  /** On the cover: read state, borrower, due chip, a set's badges. */
  children?: ReactNode;
  /** Told the shape the cover is drawn at (width over height), and again when it changes (its picture arrives). */
  onAspect?: (aspect: number) => void;
}

/**
 * One cover standing on the shelf (docs/layout.md): its own shape, as tall as the row (a wide one
 * as wide as its cell), on the bottom of its cell. Before its picture has arrived it shows in the
 * cover's own colour and shape when this device knows them (the Bookstack's caches, read only:
 * staircase/coverCache.ts), else a placeholder tone; the picture fades in over it
 * (--duration-crossfade), or shows at once when it was already loaded. With no picture (none, or it
 * failed) the title shows on the coloured card.
 */
export function ShelfCover({ title, coverUrl, seed, room, eager = false, largeUrl = null, className = '', children, onAspect }: ShelfCoverProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  /** The sharper copy, once it has loaded (one that fails is never shown). */
  const [largeShown, setLargeShown] = useState<string | null>(null);
  /** The picture that has loaded, its shape, and whether it was there at once (no fade). */
  const [loaded, setLoaded] = useState<{ url: string; aspect: number; instant: boolean } | null>(null);
  const img = useRef<HTMLImageElement>(null);
  const shown = loaded !== null && loaded.url === coverUrl;
  const picture = !!coverUrl && failedUrl !== coverUrl;
  const look = picture ? cachedCoverLook(coverUrl) : { colour: null, aspect: null };
  const aspect = shown ? loaded.aspect : look.aspect;
  const box = coverBox(aspect, room.width, room.height);
  const drawnAspect = aspect && aspect > 0 && Number.isFinite(aspect) ? aspect : DEFAULT_ASPECT;

  useLayoutEffect(() => {
    onAspect?.(drawnAspect);
  }, [onAspect, drawnAspect]);

  // A picture already in the browser's memory (seen before, or fetched ahead): shown before the first paint, without a fade.
  useLayoutEffect(() => {
    const el = img.current;
    if (!el || !coverUrl || !el.complete || el.naturalWidth === 0) return;
    setLoaded((prev) => (prev?.url === coverUrl ? prev : { url: coverUrl, aspect: el.naturalWidth / el.naturalHeight, instant: true }));
  }, [coverUrl]);

  const tone = look.colour ? '' : ` shelf-cover--tone-${placeholderIndex(seed)}`;
  return (
    <span
      className={`shelf-cover${picture ? '' : ' shelf-cover--empty'}${tone}${className ? ` ${className}` : ''}`}
      style={{ width: box.width, height: box.height, backgroundColor: look.colour ?? undefined }}
    >
      {picture ? (
        <img
          ref={img}
          className={`shelf-cover__img${shown ? ' shelf-cover__img--shown' : ''}${shown && loaded.instant ? ' shelf-cover__img--instant' : ''}`}
          src={coverUrl}
          alt={fmt(strings.common.coverAlt, { title })}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={(event) => {
            const { naturalWidth: w, naturalHeight: h } = event.currentTarget;
            const url = coverUrl;
            if (w > 0 && h > 0) setLoaded((prev) => (prev?.url === url ? prev : { url, aspect: w / h, instant: false }));
          }}
          onError={() => setFailedUrl(coverUrl)}
        />
      ) : (
        <span className="cover__title">{title}</span>
      )}
      {picture && largeUrl && (
        <img
          className={`shelf-cover__img shelf-cover__img--large${largeShown === largeUrl ? ' shelf-cover__img--shown' : ''}`}
          src={largeUrl}
          alt=""
          aria-hidden="true"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLargeShown(largeUrl)}
        />
      )}
      {children}
    </span>
  );
}
