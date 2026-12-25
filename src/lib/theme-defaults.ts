// Default theme structure for pages.theme_json

import { DEVICE_PRESETS, DEFAULT_DEVICE_ID } from '@/lib/device-presets';
import type { AnimationId } from '@/lib/animations';
import { normalizeHexColor } from '@/lib/hex-color';

export interface ThemeBackground {
  type: 'solid' | 'gradient' | 'image';
  solid_color: string;
  gradient_css: string;
  image_url: string;
  overlay_color: string;
  overlay_opacity: number;
  source: 'upload' | null;
}

export type HeaderLayout = 'overlay' | 'card' | 'split' | 'cinematic' | 'immersive';

export interface ThemeHeader {
  image_url: string;
  enabled: boolean;
  source: 'upload' | null;
  layout: HeaderLayout;
}

export interface ThemeButtons {
  shape: 'pill' | 'rounded' | 'square' | 'sharp' | 'ticket' | 'cut' | 'torn';
  fill_color: string;
  text_color: string;
  border_enabled: boolean;
  border_color: string;
  shadow_enabled: boolean;
  density: 'compact' | 'normal' | 'roomy';
  // Link button style. When absent, LinkButton falls back to 'glass'.
  // 'fade' (FS.SURFACE.2a): tint gradient dissolving to transparent.
  variant?: 'filled' | 'outline' | 'glass' | 'minimal' | 'fade';
  // FS.SURFACE.2a: explicit outline weight (None/Thin/Medium/Thick).
  // When undefined OR 0, LinkButton's intrinsic per-variant borders
  // apply (glass hairline = material, not outline).
  outline_width?: 0 | 1 | 2 | 3;
  // FS.SURFACE.2e: where the fade tint anchors. 'bottom' (default,
  // absent = bottom) pools at the base and dissolves upward, matching
  // product-tile scrims; 'top' is the deliberate inversion.
  fade_direction?: 'bottom' | 'top';
  // Reserved slot for the LinkButton visual direction (Phase 2 wires this up).
  // 'velvet' = frosted glass w/ gold hairline. 'obelisk' will be added later.
  variant_style?: 'velvet';
  // ANIM.2: page-level button animation — one choice animates EVERY button
  // surface (link cards, primary CTA, product_cards Buy pill, email_subscribe
  // button). Absent/'none' = still. Per-item values override it through
  // resolveAnimation(); TEMPLATE-STYLABLE — presets may set it (deliberately
  // NOT in tpl-apply's PRESERVED_THEME_KEYS).
  animation?: AnimationId;
}

export interface ThemeTypography {
  // A catalog FontKey ('inter' | 'playfair' | … — the canonical list lives in
  // src/lib/fonts.ts) OR, since BRAND.1, an uploaded font key of the form
  // `custom:<family>` (metadata in profiles.brand_json.fonts[], resolved by
  // resolveFontFamily, face registered by src/lib/user-fonts.ts).
  font: string;
  text_color: string;
  // FONTS.MENU.1 — the NAME's font, same keys as `font`. Absent = Playfair
  // Display. Resolved through src/lib/page-look.ts (nameFont).
  display_font?: string;
  // FONTS.MENU.1 — a page font this page may use on a plan without customFonts:
  // the font of the built-in design last applied to it (builtInDesignTypography).
  included_font?: string;
  // FONTS.MENU.1a — true = `font` also renders on the link cards and the block
  // titles. Absent on every page from before it. Read through pageFontEverywhere
  // and written through writePageFont (src/lib/fonts.ts).
  font_everywhere?: boolean;
}

/**
 * The typography a BUILT-IN design (a DesignEditor preset or Reset, a gallery
 * template, a layout) writes. `included_font` is the design's own font, so a
 * free design keeps looking as designed on every plan (gatePageFont in
 * src/lib/plan-gate.ts). `existing` is the page's saved typography: pass it to
 * keep the name's font the creator chose; leave it out to clear that choice.
 */
export function builtInDesignTypography<T extends { font?: string }>(design: T, existing?: unknown): T & { included_font?: string; display_font?: string } {
  const kept = existing && typeof existing === 'object' ? (existing as { display_font?: unknown }).display_font : undefined;
  return {
    ...design,
    ...(design.font ? { included_font: design.font } : {}),
    ...(typeof kept === 'string' ? { display_font: kept } : {}),
  };
}

export interface ThemeMotion {
  enabled: boolean;
}

// Per-block style variants for link/button blocks
export interface BlockStyleConfig {
  variant: 'filled' | 'outline' | 'glass' | 'minimal' | 'fade';
  border_width: number;
  border_color: string;
  background_opacity: number;
  font_style: 'normal' | 'mono' | 'serif';
  letter_spacing: number;
  // Velvet Link.me-style size + row layout (Phase 2 wires these up in LinkButton).
  // 'size' is per-block and distinct from ThemeButtons.density (which is global spacing).
  // When either is undefined, LinkButton renders at its current default (full-width, default height).
  size?: 'big' | 'medium' | 'small' | 'button';
  span?: 'full' | 'half';
  // ANIM.1: per-link motion effect id (none|pulse|shimmer|bounce|glow|shake).
  // The primary CTA stores its animation HERE (its appearance lives on this
  // JSON-in-title config). Per-link cards instead store it on
  // block_items.style_json.animation. Both feed LinkButton's `animation` prop.
  // ANIM.2: this is now an OVERRIDE of the page-level theme.buttons.animation —
  // absent = inherit the page value; an explicit 'none' = deliberately still.
  animation?: string;
}

export const DEFAULT_BLOCK_STYLE: BlockStyleConfig = {
  variant: 'filled',
  border_width: 0,
  border_color: '',
  background_opacity: 1,
  font_style: 'normal',
  letter_spacing: 0,
};

// Hero display config (HERO-1). Shared shape for Page 1 (`heroConfig`) and
// Page 2 (`heroConfig_page2`). All optional — components read via casts.
export interface HeroConfig {
  fit?: 'fill' | 'fit';
  posY?: number;
  // Horizontal crop anchor (0–100). Center-default; not part of the dialed-in
  // set (HERO_DEFAULTS) — read via `?? 50` at the call sites. Typed here because
  // the hero resolver returns HeroConfig and the render reads posX off it.
  posX?: number;
  video?: string;
  audio?: 'silent' | 'clip' | 'voiceover';
  playback?: 'once' | 'loop' | 'bounce';
  voiceover?: string;
  videoPos?: { scale?: number; posX?: number; posY?: number };
  // HERO.FIT.2 — the framed window, as writePictureFit stores it. `window` is
  // over the DISPLAY file and is what paints; `windowSource` is over the kept
  // original and only reopens the cropper. Read through picture-fit.ts
  // (pictureFitSeed) and hero-window.ts (resolveHeroWindowFraming), never by key.
  window?: unknown;
  windowSource?: unknown;
  // PHOTO.POLISH.1 — the Auto enhance baked into the display file
  // ({ strength, params }); absent = off. Read and written through
  // hero-enhance.ts (readHeroEnhance / writeHeroEnhance), never by key.
  enhance?: unknown;
}

/** Page layout style. The union is shared by the profile-level default and
 *  each page's own override (PAGES.STYLE.1). This is the RENDERED set — what
 *  resolveEffectivePageStyle can return and every consumer switches on.
 *  SHEET.LOOK.1: 'sheet' is the third — the photo pinned full-screen as on a
 *  Full Screen page, the content on one panel. It is Pro: a visitor surface
 *  renders it through resolveLook (src/lib/page-look.ts), which gives a plan
 *  without premium themes 'full_bleed'. */
export type PageStyle = 'hero' | 'full_bleed' | 'sheet';

/** TP.F0 — every page style a theme_json may STORE: the rendered set plus
 *  'band', the Pro page style typed ahead of its renderer (TP.M1). Until
 *  resolveEffectivePageStyle accepts it, a stored 'band' falls back exactly
 *  like any other unknown value does today. The brick that builds it moves it
 *  into PageStyle and handles every consumer the compiler names. */
export type StoredPageStyle = PageStyle | 'band';

/** The two pages a profile can have. Doubles as the key into PagesConfig and
 *  as the `activePageId` every effective-style derivation is keyed to. */
export type PageId = 'page1' | 'page2';

// Two-page feature. `enabled` gates the visitor switcher; each page carries an
// optional label, and Page 2 can mirror Page 1's hero via `heroInherit`.
// PAGES.STYLE.1: `style` is a page's own layout style. Absent = inherit the
// profile-level `pageStyle` — which is what every pre-PAGES.STYLE.1 row looks
// like, so the fallback IS the migration.
export interface PagesConfig {
  enabled?: boolean;
  page1?: { label?: string; style?: StoredPageStyle };
  page2?: { label?: string; heroInherit?: boolean; style?: StoredPageStyle };
}

/** DESK.STAGE.2 — the desktop stage's device, chosen by the page OWNER.
 *  `deviceId` is a DEVICE_PRESETS id; absent (or unknown) means DEFAULT_DEVICE_ID,
 *  so every page that predates this key renders exactly as it did. Structural,
 *  not visual: it survives a Layout/Style apply (see tpl-apply's preserved set). */
export interface DesktopStageConfig {
  deviceId?: string;
}

export interface ThemeJson {
  background: ThemeBackground;
  buttons: ThemeButtons;
  typography: ThemeTypography;
  motion: ThemeMotion;
  header?: ThemeHeader;
  auto_contrast?: boolean;
  online_indicator?: boolean;
  // Profile-level page layout style — the DEFAULT a page falls back to when
  // it has no `pages.<id>.style` of its own. 'full_bleed' pages restrict card
  // surfaces to the FS.SURFACE system (glass/clear/fade — never solid).
  // Absent → hero. PAGES.STYLE.1: never read this directly to decide what a
  // page looks like — go through resolveEffectivePageStyle(), which keys off
  // the ACTIVE page and treats this as the fallback it is.
  pageStyle?: StoredPageStyle;
  // Two-page feature + per-page hero. All optional; read via casts in components.
  pages?: PagesConfig;
  heroConfig?: HeroConfig;
  heroConfig_page2?: HeroConfig;
  avatar_url_page2?: string;
  avatar_original_url_page2?: string;
  // DESK.STAGE.2 — owner-chosen device for the desktop stage. Read through
  // resolveDesktopStageDeviceId(), never directly, so the fallback is uniform.
  desktopStage?: DesktopStageConfig;
}

/**
 * DESK.STAGE.2 — the device id the desktop stage should render at, from a page's
 * RAW theme_json. Total: anything missing, malformed, or unknown to the catalog
 * resolves to DEFAULT_DEVICE_ID silently, which is what every pre-DESK.STAGE.2
 * row looks like. Kept here (not in device-presets.ts) so the catalog stays a
 * pure table with no theme knowledge; the id is validated against that catalog.
 */
export function resolveDesktopStageDeviceId(themeJson: unknown): string {
  if (!themeJson || typeof themeJson !== 'object') return DEFAULT_DEVICE_ID;
  const cfg = (themeJson as Record<string, unknown>).desktopStage;
  if (!cfg || typeof cfg !== 'object') return DEFAULT_DEVICE_ID;
  const id = (cfg as Record<string, unknown>).deviceId;
  if (typeof id !== 'string') return DEFAULT_DEVICE_ID;
  return DEVICE_PRESETS.some((d) => d.id === id) ? id : DEFAULT_DEVICE_ID;
}

export const DEFAULT_HEADER: ThemeHeader = {
  image_url: '',
  enabled: false,
  source: null,
  layout: 'overlay',
};

export const DEFAULT_THEME: ThemeJson = {
  background: {
    type: 'solid',
    solid_color: '#0e0c09',
    gradient_css: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)',
    image_url: '',
    overlay_color: '#000000',
    overlay_opacity: 0.5,
    source: null,
  },
  buttons: {
    shape: 'rounded',
    fill_color: '#C9A55C',
    text_color: '#0e0c09',
    border_enabled: true,
    border_color: '#C9A55C',
    shadow_enabled: true,
    density: 'normal',
  },
  typography: {
    font: 'inter',
    text_color: '#ffffff',
  },
  motion: {
    enabled: true,
  },
  header: DEFAULT_HEADER,
  auto_contrast: false,
};

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  theme: ThemeJson;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'midnight-gold',
    name: 'Midnight Gold',
    description: 'Premium near-black with gold buttons',
    theme: {
      background: { type: 'solid', solid_color: '#0e0c09', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null },
      buttons: { shape: 'rounded', fill_color: '#C9A55C', text_color: '#0e0c09', border_enabled: true, border_color: '#C9A55C', shadow_enabled: true, density: 'normal' },
      typography: { font: 'serif', text_color: '#ffffff' },
      motion: { enabled: true },
    },
  },
  {
    id: 'ivory',
    name: 'Ivory',
    description: 'Minimalist warm white',
    theme: {
      background: { type: 'solid', solid_color: '#faf9f6', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null },
      buttons: { shape: 'pill', fill_color: '#1a1a1a', text_color: '#ffffff', border_enabled: false, border_color: '#1a1a1a', shadow_enabled: false, density: 'normal' },
      typography: { font: 'inter', text_color: '#1a1a1a' },
      motion: { enabled: true },
    },
  },
  {
    id: 'noir',
    name: 'Noir',
    description: 'High-contrast black with outline buttons',
    theme: {
      background: { type: 'solid', solid_color: '#000000', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null },
      buttons: { shape: 'square', fill_color: '#ffffff', text_color: '#000000', border_enabled: false, border_color: '#ffffff', shadow_enabled: false, density: 'normal' },
      typography: { font: 'bebas', text_color: '#ffffff' },
      motion: { enabled: true },
    },
  },
  {
    id: 'editorial',
    name: 'Editorial',
    description: 'Cream paper with serif type',
    theme: {
      background: { type: 'solid', solid_color: '#f3efe7', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null },
      buttons: { shape: 'rounded', fill_color: '#2b2b2b', text_color: '#ffffff', border_enabled: false, border_color: '#2b2b2b', shadow_enabled: false, density: 'normal' },
      typography: { font: 'playfair', text_color: '#2b2b2b' },
      motion: { enabled: true },
    },
  },
  {
    id: 'sunset',
    name: 'Sunset',
    description: 'Warm gradient with glass buttons',
    theme: {
      background: { type: 'gradient', solid_color: '#b45309', gradient_css: 'linear-gradient(to bottom, #b45309 0%, #d6336c 55%, #b24592 100%)', image_url: '', overlay_color: '#000000', overlay_opacity: 0.15, source: null },
      buttons: { shape: 'pill', fill_color: '#ffffff', text_color: '#b24592', border_enabled: false, border_color: 'rgba(255,255,255,0.35)', shadow_enabled: true, density: 'normal', variant: 'filled' },
      typography: { font: 'space', text_color: '#ffffff' },
      motion: { enabled: true },
    },
  },
  {
    id: 'velvet',
    name: 'Velvet',
    description: 'Deep plum with warm gold accents',
    theme: {
      background: { type: 'solid', solid_color: '#1a0f1f', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0.5, source: null },
      buttons: { shape: 'rounded', fill_color: '#C9A55C', text_color: '#1a0f1f', border_enabled: false, border_color: '#C9A55C', shadow_enabled: true, density: 'normal' },
      typography: { font: 'lora', text_color: '#f5e9d0' },
      motion: { enabled: true },
    },
  },
  {
    id: 'studio',
    name: 'Studio',
    description: 'Your photo as a full background',
    theme: {
      background: { type: 'image', solid_color: '#1a1a1a', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0.4, source: null },
      buttons: { shape: 'rounded', fill_color: '#ffffff', text_color: '#1a1a1a', border_enabled: true, border_color: 'rgba(255,255,255,0.3)', shadow_enabled: false, density: 'normal' },
      typography: { font: 'inter', text_color: '#ffffff' },
      motion: { enabled: true },
    },
  },
];

export function getThemeWithDefaults(themeJson: unknown): ThemeJson {
  if (!themeJson || typeof themeJson !== 'object') {
    return { ...DEFAULT_THEME };
  }

  const parsed = themeJson as Partial<ThemeJson>;

  const background = {
    ...DEFAULT_THEME.background,
    ...(parsed.background || {}),
  };
  const typography = {
    ...DEFAULT_THEME.typography,
    ...(parsed.typography || {}),
  };
  // FRAGILE.COLOR.1: repair on read. A mistyped colour already in the database
  // (`FFC0CB`, `#ffffff80`) renders as its normalised `#rrggbb`; a valid
  // six-digit value comes back byte-identical, and anything that does not
  // normalise (legacy gradient strings in solid_color) is left as stored.
  const bgHex = normalizeHexColor(background.solid_color);
  if (bgHex !== null) background.solid_color = bgHex;
  const textHex = normalizeHexColor(typography.text_color);
  if (textHex !== null) typography.text_color = textHex;

  return {
    background,
    buttons: {
      ...DEFAULT_THEME.buttons,
      ...(parsed.buttons || {}),
    },
    typography,
    motion: {
      ...DEFAULT_THEME.motion,
      ...(parsed.motion || {}),
    },
    header: {
      ...DEFAULT_HEADER,
      ...(parsed.header || {}),
    },
    auto_contrast: parsed.auto_contrast ?? DEFAULT_THEME.auto_contrast,
    pageStyle: parsed.pageStyle,
  };
}

/**
 * Applies auto-contrast adjustments to a theme when enabled.
 * - If background is image and overlay_opacity < 0.25, set overlay_opacity to 0.35
 * - Ensure typography text_color is white for readability
 */
export function applyAutoContrast(theme: ThemeJson): ThemeJson {
  if (!theme.auto_contrast) {
    return theme;
  }

  const adjustedTheme = { ...theme };

  // If background is image type
  if (theme.background.type === 'image') {
    // Ensure minimum overlay opacity for readability
    if (theme.background.overlay_opacity < 0.25) {
      adjustedTheme.background = {
        ...theme.background,
        overlay_opacity: 0.35,
      };
    }

    // Ensure text is white for contrast on image backgrounds
    adjustedTheme.typography = {
      ...theme.typography,
      text_color: '#ffffff',
    };
  }

  return adjustedTheme;
}
