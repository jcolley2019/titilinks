// TPL.1 — Preset schema + data module.
//
// Presets here are full PAGE COMPOSITIONS (theme + block arrangement + seeded
// demo content), NOT bare color schemes like template-gallery.ts. An applied
// preset should look ALIVE immediately.
//
// This module is FOUNDATION ONLY (TPL.1): the schema, one reference preset
// ('actriz'), and the pure `resolveTplVariant` resolver. Nothing imports it
// yet — the apply engine + gallery wiring are TPL.2/TPL.3 scope, so the app's
// runtime behavior is byte-identical while this lands.
//
// i18n conventions (mirrors template-gallery.ts + block-presets.ts):
//   • preset `name`  — English product name, by ruling (never a key).
//   • preset `description` — an i18n KEY ('tpl.desc.<id>'), resolved via t()
//     at the render sites TPL.2/3 add.
//   • TPL_CATEGORIES `label` — an i18n KEY ('tpl.category.<id>').
//   • seeded block `title` / item `label` / `subtitle` / `cta_label` — ENGLISH-
//     CANONICAL strings registered in src/lib/content-i18n.ts CONTENT_MAP and
//     translated at render time via translateContent(). Every new one is
//     registered there + in BOTH EN/ES dicts (useLanguage.tsx, guard 9 parity).

import type { ThemeJson, BlockStyleConfig } from './theme-defaults';
import type { PresetBlockType } from './block-presets';

export type TplCategory =
  | 'creator' | 'booking' | 'store' | 'music'
  | 'fitness' | 'local_business' | 'media' | 'minimal';

// TPL.PAGE.1 — localStorage handoff key. The Templates page "Start with this
// style" CTA stores a preset id here on the way into signup; the Editor reads
// it once on first mount and applies the preset through the normal TPL apply
// path (snapshot-guarded), then clears it. Shared so writer (Login) and reader
// (Editor) can never drift on the string.
export const PENDING_TEMPLATE_KEY = 'titilinks:pendingTemplate';

export interface TplItemSeed {
  label: string;              // English-canonical → CONTENT_MAP
  subtitle?: string;          // English-canonical → CONTENT_MAP
  url?: string;               // real placeholder URL ('' if none)
  /** The same link for an English creator, where `url` carries Spanish words. */
  url_en?: string;
  badge?: string;
  cta_label?: string;
  image_url?: string;         // '' for now; preview assets are TPL.4 scope
}

export interface TplBlockSeed {
  type: PresetBlockType;
  title: string;              // English-canonical → content-i18n
  items?: TplItemSeed[];
}

export interface TplStyleVariant {
  /** Theme overrides applied on top of the base theme when the target page
   *  is this style. Partial deep-merge semantics, same as template apply.
   *
   *  NOTE (TPL.1 self-flag): `Partial<ThemeJson>` is a ONE-LEVEL partial — its
   *  section values (`buttons`, `typography`, …) are still the FULL section
   *  interfaces. So an override that touches one section supplies that whole
   *  section (spread from the base section). This is exactly how the app's own
   *  `getThemeWithDefaults` layers overrides — whole-section spread merge, not
   *  a per-field DeepPartial — so no new merge semantics are invented here. */
  theme?: Partial<ThemeJson>;
  blockStyles?: Partial<BlockStyleConfig>;
}

export interface TplPreset {
  id: string;
  name: string;               // English product name
  category: TplCategory;
  description: string;        // i18n key: 'tpl.desc.<id>'
  theme: ThemeJson;           // base theme (both variants share it)
  blockStyles: Partial<BlockStyleConfig>;
  variants: { hero: TplStyleVariant; full_bleed: TplStyleVariant };
  composition: TplBlockSeed[];
}

// label = i18n key 'tpl.category.<id>', registered EN+ES in useLanguage.tsx.
export const TPL_CATEGORIES: { id: TplCategory; label: string }[] = [
  { id: 'creator', label: 'tpl.category.creator' },
  { id: 'booking', label: 'tpl.category.booking' },
  { id: 'store', label: 'tpl.category.store' },
  { id: 'music', label: 'tpl.category.music' },
  { id: 'fitness', label: 'tpl.category.fitness' },
  { id: 'local_business', label: 'tpl.category.local_business' },
  { id: 'media', label: 'tpl.category.media' },
  { id: 'minimal', label: 'tpl.category.minimal' },
];

// ── merge primitive ────────────────────────────────────────────────────────

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Recursive, non-mutating partial deep-merge: for every key in `override`, a
 * nested plain object recurses (cloning as it goes); anything else replaces.
 * Keys absent from `override` are inherited from `base`.
 *
 * ThemeJson is only two levels deep (section → scalars), so this is provably
 * identical to the app's per-section shallow spread (`{...base.buttons,
 * ...override.buttons}` in getThemeWithDefaults) — recursion just makes it
 * robust to shape and keeps inputs frozen-safe (no key of `base` or `override`
 * is ever written).
 */
function deepMerge<T>(base: T, override: unknown): T {
  if (!isPlainObject(override)) return base;
  const out: Record<string, unknown> = isPlainObject(base) ? { ...base } : {};
  for (const [k, v] of Object.entries(override)) {
    out[k] = isPlainObject(v)
      ? deepMerge(isPlainObject(out[k]) ? out[k] : {}, v)
      : v;
  }
  return out as T;
}

/**
 * Resolves a preset to its effective theme + blockStyles for a page style by
 * deep-merging the style variant's overrides on top of the shared base. Pure:
 * never mutates the preset. Mirrors the app's read-time resolvers
 * (resolveHeroConfig / resolveEffectivePageStyle) — readers resolve, the base
 * data stays canonical.
 */
export function resolveTplVariant(
  preset: TplPreset,
  pageStyle: 'hero' | 'full_bleed' | 'sheet'
): { theme: ThemeJson; blockStyles: Partial<BlockStyleConfig> } {
  // SHEET.LOOK.1: a Sheet's cards are solid on its panel, as on a hero page.
  const variant = preset.variants[pageStyle === 'full_bleed' ? 'full_bleed' : 'hero'];
  return {
    theme: deepMerge<ThemeJson>(preset.theme, variant.theme ?? {}),
    blockStyles: deepMerge<Partial<BlockStyleConfig>>(
      preset.blockStyles,
      variant.blockStyles ?? {}
    ),
  };
}

// ── reference preset: 'actriz' ──────────────────────────────────────────────
//
// Editorial near-black base (serif, pure #0a0a0a) — the strongest elegant/dark
// canvas for an ES-primary, agency-managed creator/actress page whose hero photos
// need high contrast and an editorial voice.
//
// TPL.3c: buttons are gold-FRAMED, not vogue-noir white. The frame is the brand
// gold #C9A55C — sourced from surface.ts ACTION_ACCENT (== midnight-gold /
// DEFAULT_THEME buttons; NOT invented). A SOLID 2px frame comes from
// theme.buttons.outline_width:2, which LinkButton's unified outline pass renders
// as `2px solid border_color` in EVERY variant — a glass hairline (0.12/0.35
// alpha) could not, which is the "not glass-faded" requirement. Hero renders the
// filled rendition (solid-leaning dark fill under the frame); full_bleed
// pre-declares glass (translucent frosted fill under the same frame) because
// coerceFullBleedVariant forbids solids there.
//   Self-flag: hero fill is opaque #141008 (a warm near-black from the gold family
//   — golden-hour's bg — so the button reads as a subtly-raised card, not dead
//   black; "solid-leaning" per the field report); full_bleed fill is translucent
//   (background_opacity 0.65, cooperating with FULLBLEED_BUTTON_OPACITY=0.65).
//   White serif text stays legible on the dark card AND over frosted/scrimmed
//   photos (LinkButton's contrast guard measures white on the near-black page bg).

const ACTRIZ_THEME: ThemeJson = {
  background: {
    type: 'solid',
    solid_color: '#0a0a0a',
    gradient_css: '',
    image_url: '',
    overlay_color: '#000000',
    overlay_opacity: 0,
    source: null,
  },
  buttons: {
    shape: 'square',
    fill_color: '#141008',      // warm near-black dark fill (gold family — golden-hour's bg)
    text_color: '#ffffff',      // white serif — legible on the dark card AND over hero/full-bleed photos
    border_enabled: true,
    border_color: '#C9A55C',    // BRAND GOLD — surface.ts ACTION_ACCENT / midnight-gold / DEFAULT_THEME
    shadow_enabled: false,      // hero variant turns this on to lift the card
    density: 'roomy',
    outline_width: 2,           // the gold frame: unified outline pass draws a SOLID 2px border in every variant
  },
  typography: {
    font: 'serif',
    text_color: '#ffffff',
  },
  motion: { enabled: true },
};

const ACTRIZ_BLOCK_STYLES: Partial<BlockStyleConfig> = {
  variant: 'filled',            // hero rendition (solid-leaning gold-framed dark button)
  font_style: 'serif',
  letter_spacing: 0.05,
  background_opacity: 1,
  border_width: 2,             // gold frame weight — aligns with the Buttons-tab 0/1/2/3 chips
  border_color: '#C9A55C',     // gold — bs.border_color feeds LinkButton's unified outline pass first
};

// ── TPL.4: the seven remaining presets ──────────────────────────────────────
//
// CONTENT, not engine: each preset borrows the strongest matching THEME from
// template-gallery.ts (values COPIED, that file untouched — self-flagged per
// preset), seeds an English-canonical composition (every title/label/subtitle/
// cta registered in content-i18n.ts + both dicts), and defines hero + full_bleed
// variants on actriz's proven pattern:
//   • hero      — the solid/opaque rendition; shadow lifts the card (except the
//                 deliberately-flat 'minimal').
//   • full_bleed— pre-declares GLASS (buttons.variant + blockStyles.variant) with
//                 background_opacity 0.65 (cooperating with FULLBLEED_BUTTON_OPACITY),
//                 because coerceFullBleedVariant forbids solid card fills. Any
//                 theme carrying an outline_width (e.g. entrena's orange frame,
//                 borrowed from energy-boost) keeps its SOLID frame through glass
//                 via LinkButton's unified outline pass (the 3c learning).
// WhatsApp links carry a real wa.me deep link with a URL-encoded Spanish prefill
// (exact encoded strings self-flagged at each url).

// reserva — borrowed theme: zen-wellness (warm-neutral, serif, calm-professional).
const RESERVA_THEME: ThemeJson = {
  background: { type: 'gradient', solid_color: '#f5f5f4', gradient_css: 'linear-gradient(180deg, #f5f5f4 0%, #e7e5e4 100%)', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null },
  buttons: { shape: 'rounded', fill_color: '#57534e', text_color: '#fafaf9', border_enabled: false, border_color: '#57534e', shadow_enabled: false, density: 'normal' },
  typography: { font: 'serif', text_color: '#292524' },
  motion: { enabled: true },
};
const RESERVA_BLOCK_STYLES: Partial<BlockStyleConfig> = { variant: 'filled', font_style: 'serif', letter_spacing: 0.01, background_opacity: 1 };

// tienda — borrowed theme: blush-boutique (boutique-commerce, pink, pill buttons).
const TIENDA_THEME: ThemeJson = {
  background: { type: 'gradient', solid_color: '#fdf2f8', gradient_css: 'linear-gradient(135deg, #fdf2f8 0%, #fce7f3 50%, #fbcfe8 100%)', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null },
  buttons: { shape: 'pill', fill_color: '#be185d', text_color: '#ffffff', border_enabled: false, border_color: '#be185d', shadow_enabled: true, density: 'normal' },
  typography: { font: 'inter', text_color: '#831843' },
  motion: { enabled: true },
};
const TIENDA_BLOCK_STYLES: Partial<BlockStyleConfig> = { variant: 'filled', font_style: 'normal', letter_spacing: 0, background_opacity: 1, border_width: 0 };

// musica — borrowed theme: edm-pulse (dark stage gradient, violet, mono).
const MUSICA_THEME: ThemeJson = {
  background: { type: 'gradient', solid_color: '#0a0a0a', gradient_css: 'linear-gradient(180deg, #0a0a0a 0%, #1e1b4b 50%, #4c1d95 100%)', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null },
  buttons: { shape: 'square', fill_color: '#a78bfa', text_color: '#0a0a0a', border_enabled: true, border_color: '#a78bfa', shadow_enabled: true, density: 'normal' },
  typography: { font: 'mono', text_color: '#e9d5ff' },
  motion: { enabled: true },
};
const MUSICA_BLOCK_STYLES: Partial<BlockStyleConfig> = { variant: 'filled', font_style: 'mono', letter_spacing: 0.05, background_opacity: 1 };

// entrena — borrowed theme: energy-boost (high-energy dark + orange 2px frame).
const ENTRENA_THEME: ThemeJson = {
  background: { type: 'solid', solid_color: '#0c0c0c', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null },
  buttons: { shape: 'square', fill_color: '#f97316', text_color: '#ffffff', border_enabled: false, border_color: '#f97316', shadow_enabled: true, density: 'roomy', variant: 'filled', outline_width: 2 },
  typography: { font: 'inter', text_color: '#ffffff' },
  motion: { enabled: true },
};
const ENTRENA_BLOCK_STYLES: Partial<BlockStyleConfig> = { variant: 'filled', font_style: 'normal', letter_spacing: 0.03, background_opacity: 0.25, border_width: 2, border_color: '#f97316' };

// negocio — borrowed theme: local-shop (friendly warm cream, terracotta, serif).
const NEGOCIO_THEME: ThemeJson = {
  background: { type: 'solid', solid_color: '#fef7ed', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null },
  buttons: { shape: 'rounded', fill_color: '#9a3412', text_color: '#ffffff', border_enabled: false, border_color: '#9a3412', shadow_enabled: false, density: 'normal' },
  typography: { font: 'serif', text_color: '#451a03' },
  motion: { enabled: true },
};
const NEGOCIO_BLOCK_STYLES: Partial<BlockStyleConfig> = { variant: 'filled', font_style: 'serif', letter_spacing: 0, background_opacity: 1 };

// estudio — borrowed theme: vinyl-records (studio-dark warm brown-black, amber, serif).
const ESTUDIO_THEME: ThemeJson = {
  background: { type: 'solid', solid_color: '#1c1917', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null },
  buttons: { shape: 'rounded', fill_color: '#fbbf24', text_color: '#1c1917', border_enabled: false, border_color: '#fbbf24', shadow_enabled: true, density: 'normal' },
  typography: { font: 'serif', text_color: '#fef3c7' },
  motion: { enabled: true },
};
const ESTUDIO_BLOCK_STYLES: Partial<BlockStyleConfig> = { variant: 'filled', font_style: 'serif', letter_spacing: 0.02, background_opacity: 1 };

// minimal — borrowed theme: pure-white (monochrome minimal, black pill, flat).
const MINIMAL_THEME: ThemeJson = {
  background: { type: 'solid', solid_color: '#ffffff', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null },
  buttons: { shape: 'pill', fill_color: '#000000', text_color: '#ffffff', border_enabled: false, border_color: '#000000', shadow_enabled: false, density: 'normal' },
  typography: { font: 'inter', text_color: '#000000' },
  motion: { enabled: false },
};
const MINIMAL_BLOCK_STYLES: Partial<BlockStyleConfig> = { variant: 'filled', font_style: 'normal', letter_spacing: 0, background_opacity: 1 };

export const TPL_PRESETS: TplPreset[] = [
  {
    id: 'actriz',
    name: 'Actriz',
    category: 'creator',
    description: 'tpl.desc.actriz',
    theme: ACTRIZ_THEME,
    blockStyles: ACTRIZ_BLOCK_STYLES,
    variants: {
      // Hero page: a solid-leaning gold-framed dark button on the dark card below
      // the hero photo — the opaque #141008 fill + the 2px gold frame + a soft
      // shadow that lifts it. filled is NOT full-bleed-coerced here, so the fill
      // stays solid. Complete `buttons` section (spread from base) because
      // Partial<ThemeJson> is one-level.
      hero: {
        theme: { buttons: { ...ACTRIZ_THEME.buttons, shadow_enabled: true } },
      },
      // Full-bleed page: solid card surfaces are forbidden (coerceFullBleedVariant),
      // so the preset pre-declares glass — the applied look matches what full-bleed
      // renders instead of relying on runtime coercion. The gold frame still draws
      // (outline_width:2 → unified pass) over a frosted translucent fill. Opacity
      // 0.65 (cooperating with FULLBLEED_BUTTON_OPACITY) rides blockStyles, not
      // theme.buttons — ThemeButtons has no background_opacity slot, and LinkButton
      // reads bs.background_opacity when the theme has none. blockStyles.variant
      // follows so the Buttons-tab chip can't lie about the surface.
      full_bleed: {
        theme: {
          buttons: { ...ACTRIZ_THEME.buttons, variant: 'glass' },
        },
        blockStyles: { variant: 'glass', background_opacity: 0.65 },
      },
    },
    composition: [
      {
        type: 'primary_cta',
        title: 'Booking',
        items: [
          {
            label: 'Book Me',
            subtitle: 'Collabs & appearances',
            cta_label: 'Contact',
            url: '',
          },
        ],
      },
      {
        type: 'links',
        title: 'Links',
        items: [
          { label: 'My Website', subtitle: 'Check out my website', url: '' },
          { label: 'Press Kit', subtitle: 'Media resources', url: '' },
          { label: 'WhatsApp', subtitle: 'Message me directly', url: 'https://wa.me/' },
        ],
      },
      { type: 'gallery', title: 'Gallery' },
      { type: 'video_feed', title: 'Videos' },
      { type: 'bio', title: 'About' },
    ],
  },

  // ── reserva ────────────────────────────────────────────────────────────────
  {
    id: 'reserva',
    name: 'Reserva',
    category: 'booking',
    description: 'tpl.desc.reserva',
    theme: RESERVA_THEME,
    blockStyles: RESERVA_BLOCK_STYLES,
    variants: {
      hero: { theme: { buttons: { ...RESERVA_THEME.buttons, shadow_enabled: true } } },
      full_bleed: {
        theme: { buttons: { ...RESERVA_THEME.buttons, variant: 'glass' } },
        blockStyles: { variant: 'glass', background_opacity: 0.65 },
      },
    },
    composition: [
      {
        type: 'primary_cta',
        title: 'Booking',
        items: [
          { label: 'Book an Appointment', subtitle: 'Fast response on WhatsApp', cta_label: 'Reserve', url: '' },
        ],
      },
      {
        type: 'links',
        title: 'Links',
        items: [
          // wa.me prefill: encodeURIComponent('Hola, me gustaría reservar una cita')
          { label: 'WhatsApp', subtitle: 'Message me directly', url: 'https://wa.me/?text=Hola%2C%20me%20gustar%C3%ADa%20reservar%20una%20cita', url_en: 'https://wa.me/?text=Hi%2C%20I%27d%20like%20to%20book%20an%20appointment' },
          { label: 'Location & Hours', url: '' },
          { label: 'Prices', url: '' },
        ],
      },
      { type: 'email_subscribe', title: 'Email Subscribe' },
      { type: 'bio', title: 'About' },
    ],
  },

  // ── tienda ─────────────────────────────────────────────────────────────────
  {
    id: 'tienda',
    name: 'Tienda',
    category: 'store',
    description: 'tpl.desc.tienda',
    theme: TIENDA_THEME,
    blockStyles: TIENDA_BLOCK_STYLES,
    variants: {
      hero: { theme: { buttons: { ...TIENDA_THEME.buttons, shadow_enabled: true } } },
      full_bleed: {
        theme: { buttons: { ...TIENDA_THEME.buttons, variant: 'glass' } },
        blockStyles: { variant: 'glass', background_opacity: 0.65 },
      },
    },
    composition: [
      {
        type: 'primary_cta',
        title: 'Primary CTA',
        items: [
          { label: 'Shop the Collection', subtitle: 'New drops every week', cta_label: 'Shop Now', url: '' },
        ],
      },
      {
        type: 'product_cards',
        title: 'Products',
        items: [
          { label: 'Product One', subtitle: 'Your best seller', url: '' },
          { label: 'Product Two', subtitle: 'New arrival', url: '' },
          { label: 'Product Three', subtitle: 'Fan favorite', url: '' },
        ],
      },
      {
        type: 'links',
        title: 'Links',
        items: [
          { label: 'My Website', subtitle: 'Check out my website', url: '' },
          { label: 'Size Guide', url: '' },
        ],
      },
      { type: 'email_subscribe', title: 'Email Subscribe' },
      { type: 'bio', title: 'About' },
    ],
  },

  // ── musica ─────────────────────────────────────────────────────────────────
  {
    id: 'musica',
    name: 'Música',
    category: 'music',
    description: 'tpl.desc.musica',
    theme: MUSICA_THEME,
    blockStyles: MUSICA_BLOCK_STYLES,
    variants: {
      hero: { theme: { buttons: { ...MUSICA_THEME.buttons, shadow_enabled: true } } },
      full_bleed: {
        theme: { buttons: { ...MUSICA_THEME.buttons, variant: 'glass' } },
        blockStyles: { variant: 'glass', background_opacity: 0.65 },
      },
    },
    composition: [
      {
        type: 'featured_media',
        title: 'Featured Media',
        items: [
          { label: 'Latest Release', subtitle: 'Listen everywhere', url: '' },
        ],
      },
      {
        type: 'links',
        title: 'Links',
        items: [
          { label: 'Spotify', url: '' },
          { label: 'YouTube', url: '' },
          { label: 'Tour Dates', url: '' },
        ],
      },
      { type: 'video_feed', title: 'Videos' },
      { type: 'email_subscribe', title: 'Email Subscribe' },
      { type: 'bio', title: 'About' },
    ],
  },

  // ── entrena ────────────────────────────────────────────────────────────────
  {
    id: 'entrena',
    name: 'Entrena',
    category: 'fitness',
    description: 'tpl.desc.entrena',
    theme: ENTRENA_THEME,
    blockStyles: ENTRENA_BLOCK_STYLES,
    variants: {
      // energy-boost carries outline_width:2 — the orange frame survives glass on
      // full_bleed via the unified outline pass (the 3c learning).
      hero: { theme: { buttons: { ...ENTRENA_THEME.buttons, shadow_enabled: true } } },
      full_bleed: {
        theme: { buttons: { ...ENTRENA_THEME.buttons, variant: 'glass' } },
        blockStyles: { variant: 'glass', background_opacity: 0.65 },
      },
    },
    composition: [
      {
        type: 'primary_cta',
        title: 'Primary CTA',
        items: [
          { label: 'Start Training', subtitle: '1:1 coaching & plans', cta_label: 'Book Me', url: '' },
        ],
      },
      {
        type: 'links',
        title: 'Links',
        items: [
          { label: 'Programs', url: '' },
          // wa.me prefill: encodeURIComponent('Hola, me interesa el entrenamiento')
          { label: 'WhatsApp', subtitle: 'Message me directly', url: 'https://wa.me/?text=Hola%2C%20me%20interesa%20el%20entrenamiento', url_en: 'https://wa.me/?text=Hi%2C%20I%27m%20interested%20in%20training' },
        ],
      },
      { type: 'gallery', title: 'Results' },
      { type: 'email_subscribe', title: 'Email Subscribe' },
      { type: 'bio', title: 'About' },
    ],
  },

  // ── negocio ────────────────────────────────────────────────────────────────
  {
    id: 'negocio',
    name: 'Negocio Local',
    category: 'local_business',
    description: 'tpl.desc.negocio',
    theme: NEGOCIO_THEME,
    blockStyles: NEGOCIO_BLOCK_STYLES,
    variants: {
      hero: { theme: { buttons: { ...NEGOCIO_THEME.buttons, shadow_enabled: true } } },
      full_bleed: {
        theme: { buttons: { ...NEGOCIO_THEME.buttons, variant: 'glass' } },
        blockStyles: { variant: 'glass', background_opacity: 0.65 },
      },
    },
    composition: [
      {
        type: 'primary_cta',
        title: 'Primary CTA',
        items: [
          { label: 'Order Now', subtitle: 'Fresh daily', url: '' },
        ],
      },
      {
        type: 'links',
        title: 'Links',
        items: [
          // wa.me prefill: encodeURIComponent('Hola, quiero hacer un pedido')
          { label: 'WhatsApp', subtitle: 'Message me directly', url: 'https://wa.me/?text=Hola%2C%20quiero%20hacer%20un%20pedido', url_en: 'https://wa.me/?text=Hi%2C%20I%27d%20like%20to%20place%20an%20order' },
          { label: 'Menu', url: '' },
          { label: 'Find Us', url: '' },
          { label: 'Hours', url: '' },
        ],
      },
      { type: 'gallery', title: 'Our Space' },
      { type: 'bio', title: 'About' },
    ],
  },

  // ── estudio ────────────────────────────────────────────────────────────────
  {
    id: 'estudio',
    name: 'Estudio',
    category: 'media',
    description: 'tpl.desc.estudio',
    theme: ESTUDIO_THEME,
    blockStyles: ESTUDIO_BLOCK_STYLES,
    variants: {
      hero: { theme: { buttons: { ...ESTUDIO_THEME.buttons, shadow_enabled: true } } },
      full_bleed: {
        theme: { buttons: { ...ESTUDIO_THEME.buttons, variant: 'glass' } },
        blockStyles: { variant: 'glass', background_opacity: 0.65 },
      },
    },
    composition: [
      {
        type: 'featured_media',
        title: 'Featured Media',
        items: [
          { label: 'Latest Episode', subtitle: 'Watch or listen', url: '' },
        ],
      },
      {
        type: 'links',
        title: 'Links',
        items: [
          { label: 'YouTube', url: '' },
          { label: 'Spotify', url: '' },
          { label: 'All Episodes', url: '' },
        ],
      },
      { type: 'video_feed', title: 'Videos' },
      { type: 'email_subscribe', title: 'Email Subscribe' },
      { type: 'bio', title: 'About' },
    ],
  },

  // ── minimal ────────────────────────────────────────────────────────────────
  {
    id: 'minimal',
    name: 'Minimal Pro',
    category: 'minimal',
    description: 'tpl.desc.minimal',
    theme: MINIMAL_THEME,
    blockStyles: MINIMAL_BLOCK_STYLES,
    variants: {
      // Deliberately flat — no shadow lift; a clean monochrome professional.
      hero: { theme: { buttons: { ...MINIMAL_THEME.buttons, shadow_enabled: false } } },
      full_bleed: {
        theme: { buttons: { ...MINIMAL_THEME.buttons, variant: 'glass' } },
        blockStyles: { variant: 'glass', background_opacity: 0.65 },
      },
    },
    composition: [
      {
        type: 'links',
        title: 'Links',
        items: [
          { label: 'My Website', subtitle: 'Check out my website', url: '' },
          { label: 'Work With Me', subtitle: 'Collaborations & partnerships', url: '' },
          { label: 'Contact', url: '' },
        ],
      },
      { type: 'bio', title: 'About' },
    ],
  },
];
