// TICKET.LOOK.1 — the Ticket look's own pieces, kept out of
// EditableProfileView: the outlined social icons, the context that tells a
// links block which example's stack colours the page wears, and the theme's
// numbers.
//
// A Ticket page is a hero page: the photo, its crop, the scroll and the fade
// are today's. The name sits on the photo in capitals (the moved name, in its
// one-word-per-line size), the @handle and the icons under it at the left, the
// links as a stack of passes (blocks/link-styles/PassStack) and the dates as
// ticket stubs (blocks/TicketStubs). The lettering and the spacing hang on
// data-look-theme="pase" (index.css).
//
// TICKET.LOOK.1a. Behind the name the photo fades into the page's colour: the
// theme's own shade, a layer of the content panel that index.css draws (no
// markup of its own). On it a default name is the page's text colour.

import { createContext, useContext, type CSSProperties } from 'react';
import { pageBase, pageInk } from '@/components/blocks/link-styles/shared';
import type { ThemeJson } from '@/lib/theme-defaults';

/** theme_json.look.palette as the page renders it: the id of the example a
 *  premium theme was applied in (null: none, or the page has no such theme).
 *  EditableProfileView provides it; a block outside a page reads null. */
export const LookPaletteContext = createContext<string | null>(null);
export const useLookPalette = () => useContext(LookPaletteContext);

/** A colour at an opacity: a hex as rgba(), anything else through color-mix. */
export function colorAt(color: string, opacity: number): string {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())?.[1];
  if (!hex) return `color-mix(in srgb, ${color} ${Math.round(opacity * 100)}%, transparent)`;
  const six = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  const n = parseInt(six, 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${opacity})`;
}

// ── Outlined icons (look option iconsStyle 'outlined', any page style) ──────
// Each icon is a 38px circle with a 1px ring in the page's text colour at 34%,
// the glyph 17px in the text colour. The ring's shape and the row's gap are the
// .icon-outlined rules in index.css; this gives the colours.

/** The glyph's size in an outlined circle, px. */
export const ICON_OUTLINE_GLYPH_PX = 17;
export const ICON_OUTLINE_CLASS = 'icon-outlined';

export interface IconOutlineLook {
  /** The glyph's colour: the page's text colour (white over a photo). */
  glyph: string;
  /** One circle's colours. */
  box: CSSProperties;
}

export function iconOutlineLook(theme: ThemeJson): IconOutlineLook {
  const ink = pageInk(theme).color;
  return { glyph: ink, box: { color: ink, borderColor: colorAt(ink, 0.34) } };
}

/** The Ticket theme's numbers, in px. */
export const TICKET = {
  /** How far the name, the @handle and the icons sit above today's header spot
   *  (the .ticket rules in index.css pull them up by this much): the moved
   *  name's own geometry has to know. */
  lift: 46,
} as const;

/** The @handle's colour under the theme: the page's text colour at 86%. */
export const ticketHandleColor = (theme: ThemeJson): string => colorAt(pageInk(theme).color, 0.86);

/** The @handle sits over the photo under the theme, above today's fade: on the
 *  theme's shade, with a soft halo in the page's own colour for what of the
 *  photo still shows through (index.css draws it, only where no Effects shadow
 *  or legibility shadow is in force). */
export function ticketHandleHalo(theme: ThemeJson): string {
  const page = pageBase(theme);
  return [1, 3, 6, 6, 10, 10, 16, 24].map((blur) => `0 0 ${blur}px ${page}`).join(', ');
}
