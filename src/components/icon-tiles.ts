// SHEET.LOOK.1 — the social icons as labelled tiles (look option iconsStyle
// 'tiles', on any page style): up to four across in equal columns, each tile
// the platform's icon in the accent colour over its name. The tiles' shape and
// sizes are the .icon-tiles / .icon-tile rules in index.css; this module gives
// the colours, which follow the page.
//
// The tile is the page's card surface (cardSurface: the Sheet's quiet solid, a
// hero page's wash of the button colour, glass over a Full Screen photo); the
// name is the page's text colour; the icon is the button colour where that
// reads on the page, else the text colour (pageAccent, the rule the link styles
// use).

import type { CSSProperties } from 'react';
import { pageAccent, pageInk } from '@/components/blocks/link-styles/shared';
import { cardSurface, isFullBleedTheme } from '@/lib/surface';
import type { ThemeJson } from '@/lib/theme-defaults';

/** Icons in one row of tiles. A fifth icon starts a second row. */
export const ICON_TILES_ACROSS = 4;
/** The icon's size in a tile, px. */
export const ICON_TILE_GLYPH_PX = 20;

export interface IconTileLook {
  /** The icon's colour. */
  accent: string;
  /** One tile's surface and text colour. */
  tile: CSSProperties;
  /** The grid: as many columns as there are icons, four at most, so fewer than
   *  four still fill the row. */
  grid: (count: number) => CSSProperties;
}

export function iconTileLook(theme: ThemeJson): IconTileLook {
  const glass = isFullBleedTheme(theme);
  return {
    accent: pageAccent(theme),
    tile: {
      background: cardSurface(theme).background,
      ...pageInk(theme),
      ...(glass ? { backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' } : {}),
    },
    grid: (count) => ({ '--tiles': Math.max(1, Math.min(count, ICON_TILES_ACROSS)) } as CSSProperties),
  };
}
