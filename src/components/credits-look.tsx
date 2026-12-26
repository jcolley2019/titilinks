// CREDITS.LOOK.1 — what the Credits look's pieces share. The look's CSS is the
// "CREDITS.LOOK.1" block in src/index.css.
//
//   • mediaFrame 'wide' (LOOK_OPTIONS.mediaFrame, a page-level look option):
//     the Featured Media block draws film cards and a filmstrip gallery draws
//     wide stills. EditableProfileView provides the value; a block outside a
//     page reads 'standard' and draws as it always did.
//   • roleLine 'above': the short line the owner typed, over the name.
//   • the Credits theme's first-load fade of its name section.

import { createContext, useContext, useEffect, useState } from 'react';
import type { LookValues } from '@/lib/page-look';

/** The page's media frame as it renders (gated at the owner's plan). */
export const MediaFrameContext = createContext<LookValues['mediaFrame']>('standard');
export const useMediaFrame = () => useContext(MediaFrameContext);

/** The Credits look's numbers. Lengths are px on a 390-wide page. */
export const CREDITS = {
  /** A film card's frame: the content column's width by 150 (about 2.39 to 1). */
  frameAspect: 358 / 150,
  /** A still: 250 by 105. */
  stillAspect: 250 / 105,
} as const;

/** The tile a wide still paints into, for srcset / sizes (GALLERY_TILE_BOX's shape). */
export const STILL_TILE_BOX = { cssWidth: 258, sizes: { column: 0.67, insetPx: 0 }, aspect: CREDITS.stillAspect } as const;

/**
 * The short line above the name (roleLine 'above'): small spaced capitals with
 * a hairline on each side. It takes no room of its own, so the name keeps its
 * place with or without it.
 */
export function RoleAbove({ text }: { text: string }) {
  return (
    <div data-role-above="" className="role-above">
      <p className="role-above-line"><span>{text}</span></p>
    </div>
  );
}

// One fade per page load: a re-render, a second mount and a refetch never replay it.
let entrancePlayed = false;
/** How long the attribute stays on: the last piece starts 0.36 s in and takes 0.5 s. */
const ENTRANCE_MS = 1400;

/**
 * True while the Credits name section may fade in: only on the first render of
 * a page that wears the theme, only outside the editor, and only until the fade
 * has run. The fade itself is CSS (opacity only), and CSS keeps it off under
 * prefers-reduced-motion.
 */
export function useCreditsEntrance(active: boolean): boolean {
  const [on, setOn] = useState(
    () => active && !entrancePlayed && typeof window !== 'undefined' && !window.location.pathname.startsWith('/dashboard'),
  );
  useEffect(() => {
    if (!on) return;
    entrancePlayed = true;
    const id = window.setTimeout(() => setOn(false), ENTRANCE_MS);
    return () => window.clearTimeout(id);
  }, [on]);
  return on;
}
