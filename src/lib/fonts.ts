// Shared font definitions for per-block typography controls.
// Single source of truth for the font-key -> CSS family mapping and the
// picker option list used by block editors (Text, Bio), the Brand Kit AND the
// one page-level picker (the Fonts menu, FontsEditor.tsx: the name's font and
// the page's font).
//
// BRAND.1: besides the catalog keys below, a font key may be an uploaded
// user font of the form `custom:<Family Name>` — metadata lives in
// profiles.brand_json.fonts[] and the @font-face registration is handled by
// src/lib/user-fonts.ts. resolveFontFamily resolves both kinds.

export type FontKey =
  | 'inter' | 'system' | 'serif' | 'mono'
  | 'playfair' | 'bebas' | 'abril' | 'pacifico'
  | 'orbitron' | 'caveat' | 'archivo' | 'lora'
  | 'patrick' | 'space'
  | 'dmsans' | 'barlow' | 'sourceserif'
  | 'montserrat' | 'poppins' | 'anton' | 'cormorant'
  | 'cinzel' | 'dancing' | 'baloo';

export interface FontOption {
  // Catalog FontKey, or a `custom:<family>` key for an uploaded font.
  value: FontKey | (string & {});
  label: string;
  fontFamily: string;
}

// ── BRAND.1: uploaded user fonts ────────────────────────────────────────────

/** One uploaded font: display family name + public storage URL. */
export interface UserFont {
  family: string;
  url: string;
}

export const CUSTOM_FONT_PREFIX = 'custom:';

export function isCustomFontKey(key: string | undefined | null): boolean {
  return !!key && key.startsWith(CUSTOM_FONT_PREFIX);
}

/** Font key for an uploaded family (`custom:<family>`). */
export function customFontKey(family: string): string {
  return `${CUSTOM_FONT_PREFIX}${family}`;
}

/** The family name inside a `custom:` key ('' for non-custom keys). */
export function customFontFamily(key: string): string {
  return isCustomFontKey(key) ? key.slice(CUSTOM_FONT_PREFIX.length).trim() : '';
}

/** CSS family for an uploaded family name (quotes stripped — they would
 *  break the quoted CSS string). */
function customCssFamily(family: string): string {
  return `'${family.replace(/['"]/g, '')}', sans-serif`;
}

/** Picker options for uploaded fonts — the "Your fonts" group rendered above
 *  the catalog. */
export function userFontOptions(fonts: UserFont[]): FontOption[] {
  return fonts.map((f) => ({
    value: customFontKey(f.family),
    label: f.family,
    fontFamily: customCssFamily(f.family),
  }));
}

export const FONT_OPTIONS: FontOption[] = [
  { value: 'inter', label: 'Inter', fontFamily: "'Inter', sans-serif" },
  { value: 'system', label: 'System Default', fontFamily: 'system-ui, sans-serif' },
  { value: 'playfair', label: 'Playfair Display', fontFamily: "'Playfair Display', serif" },
  { value: 'bebas', label: 'Bebas Neue', fontFamily: "'Bebas Neue', cursive" },
  { value: 'abril', label: 'Abril Fatface', fontFamily: "'Abril Fatface', cursive" },
  { value: 'pacifico', label: 'Pacifico', fontFamily: "'Pacifico', cursive" },
  { value: 'orbitron', label: 'Orbitron', fontFamily: "'Orbitron', sans-serif" },
  { value: 'caveat', label: 'Caveat', fontFamily: "'Caveat', cursive" },
  { value: 'archivo', label: 'Archivo Black', fontFamily: "'Archivo Black', sans-serif" },
  { value: 'lora', label: 'Lora', fontFamily: "'Lora', serif" },
  { value: 'patrick', label: 'Patrick Hand', fontFamily: "'Patrick Hand', cursive" },
  { value: 'space', label: 'Space Grotesk', fontFamily: "'Space Grotesk', sans-serif" },
  { value: 'dmsans', label: 'DM Sans', fontFamily: "'DM Sans', sans-serif" },
  { value: 'barlow', label: 'Barlow Condensed', fontFamily: "'Barlow Condensed', sans-serif" },
  { value: 'sourceserif', label: 'Source Serif 4', fontFamily: "'Source Serif 4', serif" },
  { value: 'montserrat', label: 'Montserrat', fontFamily: "'Montserrat', sans-serif" },
  { value: 'poppins', label: 'Poppins', fontFamily: "'Poppins', sans-serif" },
  { value: 'anton', label: 'Anton', fontFamily: "'Anton', sans-serif" },
  { value: 'cormorant', label: 'Cormorant Garamond', fontFamily: "'Cormorant Garamond', serif" },
  { value: 'cinzel', label: 'Cinzel', fontFamily: "'Cinzel', serif" },
  { value: 'dancing', label: 'Dancing Script', fontFamily: "'Dancing Script', cursive" },
  { value: 'baloo', label: 'Baloo 2', fontFamily: "'Baloo 2', sans-serif" },
  { value: 'serif', label: 'Georgia (Serif)', fontFamily: 'Georgia, serif' },
  { value: 'mono', label: 'Monospace', fontFamily: 'monospace' },
];

/** A font's name on screen: font names stay as they are, "System Default" is words. */
export function fontLabel(f: Pick<FontOption, 'value' | 'label'>, t: (key: string) => string): string {
  if (f.value === 'mono') return t('design.monospace');
  return f.value === 'system' ? t('design.systemDefault') : f.label;
}

// Resolve a font key to a CSS font-family.
// Returns undefined for empty/unknown keys, so the block inherits the page's global font.
// BRAND.1: `custom:<family>` keys resolve to the uploaded family (its
// @font-face is registered separately by src/lib/user-fonts.ts).
export function resolveFontFamily(key: string | undefined | null): string | undefined {
  if (!key) return undefined;
  if (isCustomFontKey(key)) {
    const family = customFontFamily(key);
    return family ? customCssFamily(family) : undefined;
  }
  return FONT_OPTIONS.find((o) => o.value === key)?.fontFamily;
}

// ── FONTS.MENU.1: the page's font and the name's font ───────────────────────

/** The page font (typography.font) of a page that never chose one. */
export const DEFAULT_PAGE_FONT = 'inter';
/** The name's font (typography.display_font) of a page that never chose one. */
export const DEFAULT_NAME_FONT = 'playfair';
/** The @handle's family on every page, whatever the page's font is. */
export const HANDLE_FONT_FAMILY = "'Inter', sans-serif";

/** A key this app can render: a catalog key, or `custom:<family>` with a family in it. */
export function isKnownFontKey(key: unknown): key is string {
  return typeof key === 'string' && resolveFontFamily(key) !== undefined;
}

/** The page font a saved key stands for. A key that is not in the catalog
 *  (sign-up writes 'modern') has always rendered as Inter, so it IS 'inter'. */
export function pageFontKey(saved: unknown): string {
  return isKnownFontKey(saved) ? saved : DEFAULT_PAGE_FONT;
}

/**
 * FONTS.MENU.1a — does the page font reach everything (the link cards and the
 * block titles, not only the text that inherits it)? Only when the page says so
 * (typography.font_everywhere is exactly true) AND the font that actually
 * renders — `renderedFont`, after gatePageFont — is not the default. Pages from
 * before the key keep DM Sans cards and Playfair titles.
 */
export function pageFontEverywhere(renderedFont: string, fontEverywhere: unknown): boolean {
  return fontEverywhere === true && renderedFont !== DEFAULT_PAGE_FONT;
}

/** The typography with `font` picked as the page font (the Fonts menu, the
 *  Brand Kit): any other font goes everywhere, the default removes the key. */
export function writePageFont<T extends object>(typography: T, font: string): T & { font: string; font_everywhere?: true } {
  const next: T & { font: string; font_everywhere?: true } = { ...typography, font };
  if (pageFontKey(font) === DEFAULT_PAGE_FONT) delete next.font_everywhere;
  else next.font_everywhere = true;
  return next;
}

/** CSS family of the name. Playfair keeps the exact stack src/index.css gives
 *  every h1, so a page that never chose a name font renders as it always has. */
export function resolveNameFontFamily(key: string): string {
  const playfair = "'Playfair Display', Georgia, serif";
  return key === DEFAULT_NAME_FONT ? playfair : resolveFontFamily(key) ?? playfair;
}
