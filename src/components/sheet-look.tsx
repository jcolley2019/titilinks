// SHEET.LOOK.1 — the Sheet page style's own pieces, kept out of
// EditableProfileView: the panel's paint, its numbers, and the context that
// tells a block which premium theme the page is wearing.
//
// A Sheet page pins the photo full-screen exactly as a Full Screen page does
// (the same layer); its content is ONE panel that starts 45.5% of the way down
// the small viewport and travels up over the photo with ordinary scrolling. The
// panel is the page's background colour at 84% over a blur of the photo; where
// a browser has no backdrop blur it is that colour, solid (rules in index.css).

import { createContext, useContext, type CSSProperties } from 'react';
import type { LookThemeId, LookValues } from '@/lib/page-look';
import { sheetPanel } from '@/lib/surface';
import type { ThemeJson } from '@/lib/theme-defaults';

/** The premium theme the page renders in (null: none, or a plan without it).
 *  EditableProfileView provides it; a block outside a page reads null. */
export const LookThemeContext = createContext<LookThemeId | null>(null);
export const useLookTheme = () => useContext(LookThemeContext);

/** The Sheet's numbers, in px. */
export const SHEET = {
  /** The panel's side padding. */
  side: 16,
  /** From the panel's top edge down to the name. */
  nameTop: 13,
  /** The blocks' top margin under the header: with the default gap under the
   *  icons (16) the first card sits 12 under them, the cards' own spacing. */
  blocksTop: -4,
  /** The same on the edit canvas, whose cards carry their own gaps. */
  canvasBlocksTop: 6,
} as const;

const FADE_STEPS = 16;

/** Clear to the panel's colour in many fine eased steps, so no band shows. */
function fadeRamp(alpha: (opacity: number) => string): string {
  const stops = Array.from({ length: FADE_STEPS + 1 }, (_, i) => {
    const t = i / FADE_STEPS;
    const eased = t * t * (3 - 2 * t);
    return `${alpha(Number(eased.toFixed(3)))} ${Number((t * 100).toFixed(2))}%`;
  });
  return `linear-gradient(to bottom, ${stops.join(', ')})`;
}

/**
 * The panel's paint: a layer behind the panel's content (the panel itself stays
 * see-through, so nothing inside it is re-parented by the blur), and for the
 * fade edge the short strip above it. Rendered as the content panel's first
 * children.
 */
export function SheetBackdrop({ theme, edge }: { theme: ThemeJson; edge: LookValues['sheetEdge'] }) {
  const panel = sheetPanel(theme);
  return (
    <>
      {edge === 'fade' && (
        <div aria-hidden="true" data-sheet-fade="" className="sheet-fade" style={{ background: fadeRamp(panel.alpha) }} />
      )}
      <div
        aria-hidden="true"
        data-sheet-backdrop={edge}
        className="sheet-backdrop"
        style={{ '--sheet-solid': panel.solid, '--sheet-tint': panel.tint } as CSSProperties}
      />
    </>
  );
}
