// Shared shape for the Name & Handle hub's in-progress edits (TYPO.1e), and the
// Fonts menu's (FONTS.MENU.1 — `font` and `nameFont`).
//
// Page-scoped counterpart to the block-scoped draftItem/draftTitle mirrors in
// Editor.tsx: those pin a draft to the block being edited, but these values
// live on the page itself (pages.display_name + theme_json.headerConfig +
// theme_json.typography), so there's no block id to key them by.
//
// Every field is optional and undefined means "no override" — the preview
// falls back to the saved value. Nothing here is persisted; the hub commits on
// Save and drops the draft on Cancel.
import type { LookValues } from '@/lib/page-look';

/** TP.F4 — the Name & Handle hub's arrangement choices (theme_json.look.options),
 *  read by the canvas through resolveLookWithDraft. NAME.MOVE.1 adds the moved
 *  name: its placement, its height on the photo and its size. EDITOR.LINK.1 adds
 *  the Save contact button (the phone preview's header reads it the same way).
 *  POSTER.LOOK.1 adds the short line's words (the Name tab's "City or short line"). */
export type HeaderLookDraft = Partial<Pick<LookValues,
  'nameAlign' | 'showHandle' | 'handlePosition' | 'saveContact' | 'namePlacement' | 'nameY' | 'nameScale' | 'roleText'>>;

export interface HeaderDraft {
  displayName?: string;
  nameSize?: number;
  handleSize?: number;
  nameColor?: string;
  handleColor?: string;
  /** The page's font (Fonts menu → Rest of page). */
  font?: string;
  /** FONTS.MENU.1a — typography.font_everywhere as Save would leave it. Read
   *  only beside `font`. */
  fontEverywhere?: boolean;
  /** FONTS.MENU.1 — the name's font (Fonts menu → Your name). */
  nameFont?: string;
  textEffect?: {
    type: string;
    intensity?: number;
    width?: number;
    color?: string;
  };
  // HDR.SPACE.2 — live mirror of the hub's Spacing sliders. Same shape as the
  // persisted headerConfig.spacing; undefined keys fall back to the saved
  // values and then to the header constants.
  spacing?: {
    nameHandle?: number;
    handleIcons?: number;
    iconsContent?: number;
  };
  // TP.F4 — live mirror of the Layout tab and the handle rows on the Name tab.
  look?: HeaderLookDraft;
}
