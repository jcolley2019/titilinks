// BRAND.2 — the Brand Kit: brand colors + font choices on profiles.brand_json,
// and the one-tap apply that maps them onto the CURRENT page's theme.
//
// brandToThemePatch is a PURE mapping (unit-tested in scripts/brand.test.mjs):
// only the fields present in the kit produce patch keys, so a partial kit
// leaves every unmapped theme field untouched. applyBrandToPage runs the
// existing snapshot-guarded apply convention (SNAP.1c): auto safety-net
// capture FIRST, a capture failure aborts before any mutation — reusing
// captureSnapshot and the tpl-apply injectable-deps shape, not forking them.

import { contrastTextFor } from '@/lib/contrast';
import { can } from '@/lib/entitlements';
import { writePageFont, type UserFont } from '@/lib/fonts';
import { isPageFontLocked } from '@/lib/plan-gate';
import { fontsFromBrandJson } from '@/lib/user-fonts';
import type { ThemeBackground, ThemeButtons, ThemeTypography } from '@/lib/theme-defaults';

export interface BrandColors {
  primary?: string;
  accent?: string;
  background?: string;
}

export interface BrandKit {
  colors?: BrandColors;
  heading_font?: string;
  body_font?: string;
  /** BRAND.1 uploaded fonts — owned by useUserFonts, carried here so brand
   *  writes can preserve it (read-modify-write over the fresh row). */
  fonts?: UserFont[];
}

const isNonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/** Tolerant parse of profiles.brand_json — malformed values are dropped. */
export function parseBrandJson(raw: unknown): BrandKit {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const colorsRaw = (obj.colors && typeof obj.colors === 'object' && !Array.isArray(obj.colors))
    ? obj.colors as Record<string, unknown>
    : {};
  const colors: BrandColors = {};
  if (isNonEmpty(colorsRaw.primary)) colors.primary = colorsRaw.primary;
  if (isNonEmpty(colorsRaw.accent)) colors.accent = colorsRaw.accent;
  if (isNonEmpty(colorsRaw.background)) colors.background = colorsRaw.background;
  const kit: BrandKit = {};
  if (Object.keys(colors).length) kit.colors = colors;
  if (isNonEmpty(obj.heading_font)) kit.heading_font = obj.heading_font;
  if (isNonEmpty(obj.body_font)) kit.body_font = obj.body_font;
  const fonts = fontsFromBrandJson(obj.fonts);
  if (fonts.length) kit.fonts = fonts;
  return kit;
}

export interface BrandThemePatch {
  background?: Partial<ThemeBackground>;
  buttons?: Partial<ThemeButtons>;
  typography?: Partial<ThemeTypography>;
}

/**
 * Map a brand kit to a theme patch — only present fields map:
 * - primary   → buttons.fill_color, with the designed-pair legible text color
 *               (contrastTextFor — same convention the render layer coerces by)
 * - accent    → buttons.border_color (+ border_enabled), the only accent
 *               surface the theme models
 * - background→ background solid color
 * - fonts     → typography.font. The theme models ONE page font, so the
 *               heading font wins when both are set (it carries the name/
 *               heading identity); body_font maps when it's the only one.
 */
export function brandToThemePatch(brand: BrandKit): BrandThemePatch {
  const patch: BrandThemePatch = {};
  const { primary, accent, background } = brand.colors ?? {};
  if (isNonEmpty(primary)) {
    patch.buttons = { ...patch.buttons, fill_color: primary, text_color: contrastTextFor(primary) };
  }
  if (isNonEmpty(accent)) {
    patch.buttons = { ...patch.buttons, border_color: accent, border_enabled: true };
  }
  if (isNonEmpty(background)) {
    patch.background = { type: 'solid', solid_color: background };
  }
  const font = isNonEmpty(brand.heading_font) ? brand.heading_font
    : isNonEmpty(brand.body_font) ? brand.body_font
    : undefined;
  if (font) patch.typography = { font };
  return patch;
}

/** Spread-merge the patch over the RAW existing theme_json, section by
 *  section — the repo-wide theme-write rule: keys the patch doesn't carry
 *  (headerConfig, avatar_url_page2, pages, per-section leftovers) survive. */
export function mergeBrandPatch(existingThemeJson: unknown, patch: BrandThemePatch): Record<string, unknown> {
  const existing = (existingThemeJson && typeof existingThemeJson === 'object' && !Array.isArray(existingThemeJson))
    ? existingThemeJson as Record<string, unknown>
    : {};
  const merged: Record<string, unknown> = { ...existing };
  for (const section of ['background', 'buttons', 'typography'] as const) {
    const sectionPatch = patch[section];
    if (!sectionPatch) continue;
    const current = (existing[section] && typeof existing[section] === 'object')
      ? existing[section] as Record<string, unknown>
      : {};
    merged[section] = { ...current, ...sectionPatch };
  }
  // FONTS.MENU.1a: a written page font follows the Fonts menu's rule.
  if (patch.typography?.font) {
    merged.typography = writePageFont(merged.typography as Record<string, unknown>, patch.typography.font);
  }
  return merged;
}

export interface BrandApplyOptions {
  pageId: string;
  brand: BrandKit;
  /** The owner's plan (FONTS.MENU.1): without customFonts the brand font is
   *  left out unless this page may already use it. Undefined = not read yet:
   *  nothing is left out (the page's render gate still holds). */
  plan?: string | null;
  /** Localized auto-snapshot name; falls back to an English default. */
  autoSnapshotName?: string;
}

/** Injectable for unit tests — mirrors TplApplyDeps. */
export interface BrandApplyDeps {
  client?: unknown;
  capture?: (pageId: string, name: string, kind: 'auto') => Promise<unknown>;
}

export interface BrandApplyResult {
  /** False = a no-op: nothing captured, nothing written. */
  applied: boolean;
  /** The kit has a font the owner's plan can't put on this page; it was left out. */
  fontLeftOut: boolean;
}

/**
 * Apply the brand to the page. `applied` is false (nothing captured or written)
 * when there is nothing to apply; true after a successful write. Steps run in this
 * exact order; each throws on failure, and the capture failing ABORTS the
 * apply — we never mutate without the safety net first (SNAP.1c ruling).
 */
export async function applyBrandToPage(opts: BrandApplyOptions, deps: BrandApplyDeps = {}): Promise<BrandApplyResult> {
  const patch = brandToThemePatch(opts.brand);
  if (!patch.background && !patch.buttons && !patch.typography) return { applied: false, fontLeftOut: false };

  /* eslint-disable @typescript-eslint/no-explicit-any */
  const client: any = deps.client ?? (await import('@/integrations/supabase/client')).supabase;
  /* eslint-enable @typescript-eslint/no-explicit-any */
  const capture = deps.capture ?? (await import('@/lib/snapshots')).captureSnapshot;
  const readTheme = async (): Promise<unknown> => {
    const { data, error } = await client
      .from('pages')
      .select('theme_json')
      .eq('id', opts.pageId)
      .single();
    if (error) throw error;
    return data?.theme_json;
  };

  // FONTS.MENU.1: on a plan without customFonts the font goes in only when this
  // page may already use it; the colours go in either way. Decided before the
  // safety net, so a kit that is only a font takes no snapshot for nothing.
  let fontLeftOut = false;
  if (patch.typography && opts.plan !== undefined && !can(opts.plan, 'customFonts')) {
    const saved = (await readTheme()) as { typography?: { included_font?: string } } | null | undefined;
    const typography = { font: patch.typography.font, included_font: saved?.typography?.included_font };
    if (isPageFontLocked(opts.plan, typography)) {
      delete patch.typography;
      fontLeftOut = true;
      if (!patch.background && !patch.buttons) return { applied: false, fontLeftOut };
    }
  }

  // 1) Auto safety-net FIRST — a capture failure aborts everything below.
  await capture(opts.pageId, opts.autoSnapshotName ?? 'Before brand apply', 'auto');

  // 2) Read the raw theme, merge the patch over it, write it back whole.
  const merged = mergeBrandPatch(await readTheme(), patch);
  const { error: writeError } = await client
    .from('pages')
    .update({ theme_json: merged })
    .eq('id', opts.pageId);
  if (writeError) throw writeError;
  return { applied: true, fontLeftOut };
}
