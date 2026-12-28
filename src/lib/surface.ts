// FS.SURFACE — Full Screen premium surface system (shared primitives).

import type { CSSProperties } from 'react';
import type { ThemeJson, PageId, PageStyle, PagesConfig, HeroConfig } from './theme-defaults';
import { DEFAULT_BLOCK_STYLE } from './theme-defaults';

/** Button variant union — mirrors ThemeJson buttons.variant. */
export type ButtonVariant = 'filled' | 'outline' | 'glass' | 'minimal' | 'fade';

/**
 * PAGES.STYLE.1 — THE one derivation of a page's effective layout style.
 * Everything downstream (page render, every editor menu's option set, every
 * default) keys off this, so switching the edited page re-derives the whole
 * app in one hop and a menu can never offer a look the active page won't
 * render.
 *
 * Takes the RAW theme_json, not a normalized ThemeJson: getThemeWithDefaults
 * drops the `pages` key by design (the theme editor never writes it), so a
 * normalized theme has no per-page style to find and would silently always
 * resolve to the profile fallback.
 *
 * Resolution order: the page's own `pages.<id>.style` → the profile-level
 * `pageStyle` → hero. A row saved before PAGES.STYLE.1 has no per-page value
 * at all, so it lands on the profile fallback = exactly its old behavior.
 * That's why this ships without a migration.
 */
export function resolveEffectivePageStyle(themeJson: unknown, activePageId: PageId): PageStyle {
  const t = (themeJson && typeof themeJson === 'object' ? themeJson : {}) as {
    pages?: PagesConfig;
    pageStyle?: PageStyle;
  };
  const own = t.pages?.[activePageId]?.style;
  // SHEET.LOOK.1: 'sheet' is a page's own style only (the Pages menu and the
  // Sheet theme both write it there); the profile-level fallback stays as it was.
  if (own === 'full_bleed' || own === 'hero' || own === 'sheet') return own;
  // STOREFRONT.LOOK.1: a Color band page is a hero page here, whatever the profile-level style.
  if (own === 'band') return 'hero';
  return t.pageStyle === 'full_bleed' ? 'full_bleed' : 'hero';
}

/**
 * STOREFRONT.LOOK.1 — true when the page's OWN stored style is 'band' (Color
 * band). A band page is a hero page in every way but its header, so
 * resolveEffectivePageStyle keeps answering 'hero' for it and every existing
 * consumer is untouched; the band itself is drawn by EditableProfileView,
 * which asks resolveLook (src/lib/page-look.ts) so the plan gate applies.
 */
export function isBandPage(themeJson: unknown, activePageId: PageId): boolean {
  const t = (themeJson && typeof themeJson === 'object' ? themeJson : {}) as { pages?: PagesConfig };
  return t.pages?.[activePageId]?.style === 'band';
}

/**
 * SHEET.LOOK.1 — true for the two page styles whose photo is pinned full-screen
 * behind the content: Full Screen and Sheet. This is the "pinned photo" half of
 * the census (the page header over the photo, the crop frame, the photo layer).
 * The "surface" half — isFullBleedTheme, coerceFullBleedVariant, fullBleedText,
 * cardSurface's glass — stays Full Screen only: a Sheet's cards sit on its
 * panel and are solid, like a hero page's.
 */
export function pinsPhotoStyle(style: PageStyle | null | undefined): boolean {
  return style === 'full_bleed' || style === 'sheet';
}

/**
 * PAGES.STYLE.1 — the swap. Returns a RENDER-ONLY theme whose `pageStyle` is
 * the ACTIVE page's effective style, so every existing `theme.pageStyle`
 * consumer (resolveButtonSurface, the full-bleed predicates, the Buttons-tab
 * option set) follows the edited page with no call-site of its own.
 *
 * NEVER persist the result. `pageStyle` on a stored theme is the profile-level
 * DEFAULT; this overwrites that slot with a resolved value. Writing one back
 * (DesignEditor.saveTheme spreads its theme over the raw json) would burn Page
 * 2's resolved style in as the profile default and flip Page 1. Writers keep
 * using the raw theme_json — see savePageStyle.
 */
export function withEffectivePageStyle<T extends ThemeJson>(
  theme: T,
  themeJson: unknown,
  activePageId: PageId
): T {
  return { ...theme, pageStyle: resolveEffectivePageStyle(themeJson, activePageId) };
}

/**
 * HERO.DEFAULTS.1 — THE one canonical dialed-in hero default set. Derived from
 * what the app's happy path actually produces, not invented: onboarding writes
 * no hero config, and BOTH seed sites (savePageStyle's entering-hero seed and
 * setPageEnabled's born-Page-2 seed) write exactly `{ fit: 'fill', posY: 25 }`.
 * Fill covers the hero window; posY 25 frames the crop to the top third so
 * faces live in the upper half and the standard dark card area + seam fade sit
 * below. Everything else (video/audio/playback/posX) is opt-in and never
 * defaulted here — posX stays center via each reader's own `?? 50`.
 */
export const HERO_DEFAULTS: HeroConfig = { fit: 'fill', posY: 25 };

/**
 * HERO.DEFAULTS.1 — read-time resolution of a page's effective hero config, the
 * exact sibling of resolveEffectivePageStyle: readers resolve, writers persist
 * only explicit choices. Stored fields win one-by-one; every ABSENT field fills
 * from HERO_DEFAULTS. So a page with NO stored hero config renders the full
 * dialed-in treatment with zero user action — this is what heals legacy /
 * pre-seed pages (Joey's Page 2) at read time, no migration — while a page
 * where the user tuned only posY keeps that posY and still inherits Fill.
 *
 * `pageId` selects the slot: page1 → `heroConfig`, page2 → `heroConfig_page2`.
 * An inheriting Page 2 mirrors Page 1's hero, so its call site passes 'page1'
 * (there is no separate inherit branch in here — the caller already owns that).
 *
 * Takes the RAW theme_json, not a normalized ThemeJson — same trap as
 * resolveEffectivePageStyle: getThemeWithDefaults drops these keys, so a
 * normalized theme would carry no stored hero config and silently always
 * resolve to the bare defaults.
 */
export function resolveHeroConfig(themeJson: unknown, pageId: PageId): HeroConfig {
  const t = (themeJson && typeof themeJson === 'object' ? themeJson : {}) as {
    heroConfig?: HeroConfig;
    heroConfig_page2?: HeroConfig;
  };
  const stored = (pageId === 'page2' ? t.heroConfig_page2 : t.heroConfig) || {};
  return { ...HERO_DEFAULTS, ...stored };
}

/**
 * Brand-gold action accent — the one sanctioned solid fill for action
 * buttons (email Subscribe, form submits) on ANY page style. A constant,
 * always-legible pair: ~7.9:1 contrast, no runtime coercion needed.
 */
export const ACTION_ACCENT = '#C9A55C';
export const ACTION_ACCENT_TEXT = '#0e0c09';

/** True when the page renders as a full-bleed photo layout. */
export function isFullBleedTheme(theme: ThemeJson): boolean {
  return theme.pageStyle === 'full_bleed';
}

/** SHEET.LOOK.1 — true when the page renders as a Sheet: the photo pinned
 *  full-screen, the content on one panel in the page's own colour. */
export function isSheetTheme(theme: ThemeJson | undefined): boolean {
  return theme?.pageStyle === 'sheet';
}

/**
 * SHEET.LOOK.1 — a Sheet page's panel, from the page's background colour (a
 * gradient's first colour; near-black when there is none to read):
 *   `solid`  the colour itself — the fade edge's opaque panel, and the fallback
 *            where the browser has no backdrop blur;
 *   `tint`   the same colour at 84%, drawn over the blurred photo;
 *   `light`  whether text on it is dark: the cards on a light panel are white
 *            at 74%, on a dark one white at 9% (cardSurface, panelSurface).
 */
export function sheetPanel(theme: ThemeJson | undefined): {
  solid: string;
  tint: string;
  light: boolean;
  /** The panel's colour at any opacity (the fade edge's ramp). */
  alpha: (opacity: number) => string;
} {
  const bg = theme?.background;
  const source = bg?.type === 'gradient' && bg.gradient_css ? bg.gradient_css : bg?.solid_color;
  const hex = typeof source === 'string' ? source.match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/i)?.[0] : undefined;
  const rgb = hexToRgb(hex ?? '') ?? { r: 14, g: 12, b: 9 };
  const of = (a: number) => `rgba(${rgb.r},${rgb.g},${rgb.b},${a})`;
  const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const luminance = 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
  return { solid: of(1), tint: of(0.84), light: luminance > 0.4, alpha: of };
}

/**
 * SHEET.LOOK.1 — the Sheet's secondary text (the @handle, a link's short line
 * and label): the page's text colour at 66%. A text colour that is not a hex
 * comes back as it is.
 */
export function sheetQuietText(theme: ThemeJson | undefined): string {
  const text = theme?.typography?.text_color || '#ffffff';
  const rgb = hexToRgb(text);
  return rgb ? `rgba(${rgb.r},${rgb.g},${rgb.b},0.66)` : text;
}

/** The Sheet's card: white at 74% on a light panel, at 9% on a dark one. */
const sheetCard = (theme: ThemeJson | undefined) => (sheetPanel(theme).light ? 'rgba(255,255,255,0.74)' : 'rgba(255,255,255,0.09)');

/**
 * FS.SURFACE spec 3b: full_bleed never renders a solid card surface.
 * Coerces a saved 'filled' variant to 'glass' at render so old data or
 * a hero→full_bleed style switch can never leak a solid. Hero pages
 * pass through untouched.
 */
export function coerceFullBleedVariant(theme: ThemeJson | undefined, variant: ButtonVariant): ButtonVariant {
  return theme?.pageStyle === 'full_bleed' && variant === 'filled' ? 'glass' : variant;
}

/**
 * FS.SURFACE.1d: the shared glass edit-affordance skin (dashed gold on
 * white glass). Call sites prepend their own width/rounding/margins.
 */
export const GLASS_AFFORDANCE =
  'border border-dashed border-[#C9A55C]/40 bg-white/10 backdrop-blur-md py-3 text-xs font-semibold text-[#C9A55C] hover:bg-[#C9A55C]/15 transition-colors';

/** FS.SURFACE.1d: the glass add-tile surface (gallery "+" tile). */
export const GLASS_TILE: CSSProperties = {
  backgroundColor: 'rgba(255,255,255,0.08)',
  backdropFilter: 'blur(12px)',
  border: '2px dashed rgba(201,165,92,0.45)',
};

/**
 * FS.SURFACE.1d: full-bleed-safe text style. A full-bleed photo isn't
 * guaranteed dark — the theme's text_color can be anything. Force
 * white + a soft shadow over photos; hero pages keep the fallback.
 */
export function fullBleedText(theme: ThemeJson, fallback: string): CSSProperties {
  return isFullBleedTheme(theme)
    ? { color: '#ffffff', textShadow: '0 1px 3px rgba(0,0,0,0.6)' }
    : { color: fallback };
}

/**
 * FS.SURFACE.2d — THE one derivation of effective button-surface state.
 * LinkButton renders from it and the Buttons-tab editor reads chip
 * state from it. Anywhere the two would diverge is a chip that lies or
 * a tap that silently mutates the design — deriving both from here
 * makes parity structural instead of hand-maintained.
 */
export interface ButtonSurface {
  /** Effective variant after full-bleed coercion. */
  variant: ButtonVariant;
  /** Outline the unified render pass draws. >0 = an explicit positive
   *  outline_width, or a legacy 'outline' variant's implied border.
   *  0 = the unified pass draws nothing; intrinsic variant skins
   *  (glass hairline, filled decor) still apply — material, not
   *  outline. */
  outlineWidth: number;
  /** Whether the drop shadow renders (theme flag gated by variant). */
  shadow: boolean;
  /** FS.SURFACE.2e: fade anchor. 'bottom' = tint pools at the base and
   *  dissolves upward (default); 'top' = inverted. Only meaningful when
   *  variant === 'fade'. */
  fadeDirection: 'bottom' | 'top';
}

export function resolveButtonSurface(
  theme: ThemeJson | undefined,
  blockStyle?: { variant?: ButtonVariant; border_width?: number }
): ButtonSurface {
  const buttons = theme?.buttons as
    | (ThemeJson['buttons'] & { outline_width?: number })
    | undefined;
  const raw: ButtonVariant =
    (buttons?.variant as ButtonVariant | undefined) ??
    blockStyle?.variant ??
    DEFAULT_BLOCK_STYLE.variant;
  // SHEET.LOOK.1: on a Sheet's panel nothing is glass; a glass button is solid.
  const variant = isSheetTheme(theme) && raw === 'glass' ? 'filled' : coerceFullBleedVariant(theme, raw);
  const explicit = buttons?.outline_width;
  const outlineWidth =
    explicit !== undefined && explicit > 0
      ? explicit
      : variant === 'outline'
        ? Math.max(blockStyle?.border_width ?? 1, 1)
        : 0;
  const shadow =
    (buttons?.shadow_enabled ?? false) &&
    variant !== 'minimal' &&
    variant !== 'fade';
  const fadeDirection: 'bottom' | 'top' =
    buttons?.fade_direction === 'top' ? 'top' : 'bottom';
  return { variant, outlineWidth, shadow, fadeDirection };
}

/** Local hex → {r,g,b}. Mirrors contrast.ts's private parseHex (kept local so
 *  surface.ts stays free of a cross-module color dependency); non-hex returns
 *  null so callers fall back to a neutral surface. */
function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('#')) return null;
  const h = hex.slice(1);
  const s = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  if (s.length !== 6) return null;
  const n = parseInt(s, 16);
  if (Number.isNaN(n)) return null;
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/**
 * TPL.5 — THE one content-card surface derivation. An applied layout owns the
 * look of EVERY content block, not just the button blocks (primary_cta / links,
 * which go through resolveButtonSurface). The card blocks — featured_media,
 * product_cards, video_feed — read their tint + hairline from here, so the
 * layout's brand fill (theme.buttons.fill_color) visibly reaches them from ONE
 * derivation, no per-preset data, matching how resolveButtonSurface centralizes
 * the button look.
 *
 *   hero       → a visible wash of the fill + a stronger same-color hairline;
 *                the layout's signature color reads as the card surface.
 *   full_bleed → a WHITE glass wash (a solid fill would hide the photo — the same
 *                rule coerceFullBleedVariant enforces for buttons) BUT a colored
 *                hairline, so the layout color still reads as a frame over the photo.
 *
 * A non-hex `fill_color` (gradient / keyword) can't be alpha-composited, so it
 * falls back to a neutral white glass — a card never renders opaque or broken.
 */
export interface CardSurface {
  /** Card background: a fill wash on hero, white glass on full_bleed. */
  background: string;
  /** Hairline/border color — always carries the layout fill when it's a hex. */
  borderColor: string;
}

export function cardSurface(theme: ThemeJson | undefined): CardSurface {
  // SHEET.LOOK.1: on a Sheet's panel every card is the same quiet solid, no frame.
  if (isSheetTheme(theme)) return { background: sheetCard(theme), borderColor: 'transparent' };
  const rgb = hexToRgb(theme?.buttons?.fill_color ?? '');
  const tint = (a: number) => (rgb ? `rgba(${rgb.r},${rgb.g},${rgb.b},${a})` : `rgba(255,255,255,${a})`);
  // full_bleed (or an unparseable fill): white glass body so the photo reads,
  // colored hairline so the layout still frames the card.
  if (theme?.pageStyle === 'full_bleed' || !rgb) {
    return { background: 'rgba(255,255,255,0.10)', borderColor: rgb ? tint(0.55) : 'rgba(255,255,255,0.22)' };
  }
  // hero: a genuine wash of the layout fill + a same-color hairline.
  return { background: tint(0.16), borderColor: tint(0.42) };
}

/**
 * LINK.STYLE.1 — ONE panel that holds several rows (the Grouped list), beside
 * cardSurface, which frames one piece of content each. A hero page gets a quiet
 * wash of its own text colour, so it reads on light and dark alike; over a
 * photo it is cardSurface's white glass.
 */
export function panelSurface(theme: ThemeJson): CSSProperties & { hairline: string } {
  const rgb = hexToRgb(theme.typography?.text_color ?? '') ?? { r: 255, g: 255, b: 255 };
  // SHEET.LOOK.1: the Sheet's card, and thin dividers in the page's text colour.
  if (isSheetTheme(theme)) return { background: sheetCard(theme), hairline: `rgba(${rgb.r},${rgb.g},${rgb.b},0.12)` };
  if (isFullBleedTheme(theme)) {
    return { background: cardSurface(theme).background, backdropFilter: 'blur(12px)', hairline: 'rgba(255,255,255,0.18)' };
  }
  const wash = (a: number) => `rgba(${rgb.r},${rgb.g},${rgb.b},${a})`;
  return { background: wash(0.075), hairline: wash(0.12) };
}
