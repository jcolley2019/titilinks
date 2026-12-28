// PREMIUM.TAB.1 — the premium themes a creator applies from the Template
// Gallery's Premium tab: the registry, what applying one writes, and the apply
// path itself.
//
// A premium theme is a whole look written BY VALUE into what already exists
// (THEME.PREMIUM.3 plan, section B): theme_json.look, the colours and font in
// background / buttons / typography, the active page's style, and the display
// style of the page's links and events blocks. Nothing here is read back at
// render time, so a later change to a theme's defaults can never restyle a live
// page behind its owner's back.
//
// Five themes today: 'cartel', shown as "Poster", (SHEET.LOOK.1) 'hoja', shown
// as "Sheet", (TICKET.LOOK.1) 'pase', shown as "Ticket", and (CREDITS.LOOK.1)
// 'creditos', shown as "Credits", (SHOWCASE.LOOK.1) 'vitrina', shown as
// "Showcase", and (STOREFRONT.LOOK.1) 'mostrador', shown as "Storefront". The
// last one is an entry to add to PREMIUM_THEMES; nothing else in this file
// names a theme.
//
// The two builders are pure, and the Preview (Editor.tsx's try-on) hands their
// result straight to the visitor view, so a preview is exactly what Apply saves.
// applyPremiumTheme carries the plan check INSIDE it: no caller can skip it.
//
// No React. The supabase client and captureSnapshot are loaded lazily (the
// tpl-apply.ts pattern), so this module imports under tsx:
// scripts/premium-themes.test.mjs.

import { can } from '@/lib/entitlements';
import { parseEventsBlockConfig, withEventsLook, type EventsDisplay } from '@/lib/event-fields';
import { STACK_COLORS, featuredLinkOf, writeFeaturedCard, writeLinkStyle, type LinkStyle } from '@/lib/link-styles';
import { resolveLook, writeLookTheme, type LookOptionsPatch, type LookThemeId } from '@/lib/page-look';
import { firstWhatsAppLinkId, findDockedLink, writeProductLayout, type DockBlock, type ProductLayout } from '@/lib/showcase';
import type { PageId, StoredPageStyle } from '@/lib/theme-defaults';

/** The gallery layouts a block's title JSON can name ('full' is the absent value). */
export type GalleryLayout = 'full' | 'filmstrip' | 'grid';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** One example of a theme: its colours, and nothing else. Two (Poster), or
 *  three with an accent of its own (SHEET.LOOK.1). */
export interface PremiumExample {
  id: string;
  /** useLanguage key of the example's name ("Musician"). */
  nameKey: string;
  /** The page background. */
  tint: string;
  /** The text, and the button fill of an example without an accent. */
  ink: string;
  /** The button fill, where it is a third colour, and the text on it.
   *  Absent: the buttons are the ink with the tint on them. */
  accent?: string;
  onAccent?: string;
  /** TICKET.LOOK.1 — the four colours of the example's stack of passes
   *  (STACK_COLORS in link-styles.ts, which the page reads by the example's id). */
  stack?: readonly string[];
}

export interface PremiumTheme {
  /** The name stored in theme_json.look.theme. */
  id: LookThemeId;
  /** The theme's name in English: the auto snapshot's default name. */
  name: string;
  /** useLanguage key of the name creators see ("Sheet" / "Hoja"). */
  nameKey: string;
  /** useLanguage key of the card's one line. */
  descKey: string;
  /** theme_json.look.options, whole. */
  options: LookOptionsPatch;
  /** The page font and the name's font (a catalog key). */
  font: string;
  /** The name's font where it is not the page font (TICKET.LOOK.1). */
  nameFont?: string;
  /** TICKET.LOOK.1 — the applied example's id is kept as theme_json.look.palette. */
  remembersExample?: boolean;
  /** The ACTIVE page's style. */
  pageStyle: StoredPageStyle;
  /** How every links block of the page is drawn, and every events block
   *  (absent: events blocks are left as they are). */
  linkStyle: LinkStyle;
  eventsDisplay?: EventsDisplay;
  /** CREDITS.LOOK.1 — the layout of every gallery block (absent: galleries are
   *  left as they are). Their auto-scroll and speed are kept. */
  galleryLayout?: GalleryLayout;
  /** SHOWCASE.LOOK.1 — the layout of every product block (absent: they are left
   *  as they are). Their other settings are kept. */
  productLayout?: ProductLayout;
  /** SHOWCASE.LOOK.1 — when the page has nothing docked, Apply docks its first
   *  WhatsApp link (a page with none docks nothing). */
  docksWhatsApp?: boolean;
  /** STOREFRONT.LOOK.1 — in every links block that has no featured link, Apply
   *  features the first link that has a picture (linkToFeature). */
  featuresPicture?: boolean;
  /** The first example is the one a screen opens on. */
  examples: readonly PremiumExample[];
}

export const PREMIUM_THEMES: readonly PremiumTheme[] = [
  {
    id: 'cartel',
    name: 'Poster',
    nameKey: 'premium.cartel.name',
    descKey: 'premium.cartel.desc',
    options: {
      photoTreatment: 'twoTone',
      namePlacement: 'photo',
      nameAlign: 'left',
      nameScale: 'poster',
      lettering: 'caps',
      roleLine: 'beside',
      iconsPlacement: 'beside',
    },
    font: 'barlow',
    // The two-colour photo exists only on a hero page.
    pageStyle: 'hero',
    linkStyle: 'index',
    eventsDisplay: 'ledger',
    examples: [
      { id: 'musician', nameKey: 'premium.example.musician', tint: '#FFD60A', ink: '#0A0A0A' },
      { id: 'creator', nameKey: 'premium.example.creator', tint: '#FFC9DC', ink: '#0A0A0A' },
      { id: 'athlete', nameKey: 'premium.example.athlete', tint: '#FF5A1F', ink: '#0A0A0A' },
      { id: 'shop', nameKey: 'premium.example.shop', tint: '#F3E9D2', ink: '#17362B' },
    ],
  },
  // SHEET.LOOK.1 — Sheet: the photo behind a soft panel, the name at the left,
  // the icons as tiles, the links as a grouped list. The panel's edge is
  // today's ('straight'), which is never stored; a short line the creator
  // typed stays in the record and is not shown (roleLine is back to 'off').
  // Events blocks are left as they are.
  {
    id: 'hoja',
    name: 'Sheet',
    nameKey: 'premium.hoja.name',
    descKey: 'premium.hoja.desc',
    options: {
      nameAlign: 'left',
      iconsStyle: 'tiles',
      sheetEdge: 'straight',
    },
    font: 'system',
    pageStyle: 'sheet',
    linkStyle: 'grouped',
    examples: [
      { id: 'creator', nameKey: 'premium.example.creator', tint: '#F6F6F8', ink: '#111113', accent: '#B03A22', onAccent: '#FFFFFF' },
      { id: 'coach', nameKey: 'premium.example.coach', tint: '#F6F6F8', ink: '#111113', accent: '#0F766E', onAccent: '#FFFFFF' },
      { id: 'shop', nameKey: 'premium.example.shop', tint: '#F3E9D2', ink: '#111113', accent: '#17362B', onAccent: '#FFFFFF' },
      { id: 'musician', nameKey: 'premium.example.musician', tint: '#0A0A0A', ink: '#FFFFFF', accent: '#FFD60A', onAccent: '#0A0A0A' },
    ],
  },
  // TICKET.LOOK.1 — Ticket: a big name in capitals on the photo, outlined icons
  // at the left, the links as a stack of coloured passes, the dates as ticket
  // stubs. A hero page; the example applied is remembered (look.palette), and
  // the stack takes its four colours from it. A short line the creator typed
  // stays in the record and is not shown.
  {
    id: 'pase',
    name: 'Ticket',
    nameKey: 'premium.pase.name',
    descKey: 'premium.pase.desc',
    options: {
      namePlacement: 'photo',
      nameAlign: 'left',
      nameScale: 'poster',
      lettering: 'caps',
      iconsStyle: 'outlined',
      iconsAlign: 'left',
    },
    font: 'space',
    nameFont: 'archivo',
    pageStyle: 'hero',
    linkStyle: 'wallet',
    eventsDisplay: 'stub',
    remembersExample: true,
    examples: [
      { id: 'coach', nameKey: 'premium.example.coach', tint: '#000000', ink: '#FFFFFF', accent: '#D8FF3D', onAccent: '#0A0A0A', stack: STACK_COLORS.coach },
      { id: 'musician', nameKey: 'premium.example.musician', tint: '#000000', ink: '#FFFFFF', accent: '#FFD60A', onAccent: '#0A0A0A', stack: STACK_COLORS.musician },
      { id: 'shop', nameKey: 'premium.example.shop', tint: '#F4F1EA', ink: '#0A0A0A', accent: '#17362B', onAccent: '#FFFFFF', stack: STACK_COLORS.shop },
      { id: 'creator', nameKey: 'premium.example.creator', tint: '#000000', ink: '#FFFFFF', accent: '#FFC9DC', onAccent: '#0A0A0A', stack: STACK_COLORS.creator },
    ],
  },
  // CREDITS.LOOK.1 — Credits: the name in wide capitals on the photo's fade,
  // the featured media as a film card, the links as credit pairs, the gallery
  // as a strip of wide stills. A hero page; the name and the icons stay centred
  // (today's values, never stored). A short line the creator typed is kept and
  // shows above the name. Events and text blocks are left as they are. No
  // accent: a button is the text colour with the page colour on it.
  {
    id: 'creditos',
    name: 'Credits',
    nameKey: 'premium.creditos.name',
    descKey: 'premium.creditos.desc',
    options: {
      lettering: 'wide',
      roleLine: 'above',
      mediaFrame: 'wide',
    },
    font: 'sourceserif',
    nameFont: 'playfair',
    pageStyle: 'hero',
    linkStyle: 'credits',
    galleryLayout: 'filmstrip',
    examples: [
      { id: 'actor', nameKey: 'premium.example.actor', tint: '#000000', ink: '#F2F0EB' },
      { id: 'musician', nameKey: 'premium.example.musician', tint: '#000000', ink: '#F2F0EB' },
      { id: 'filmmaker', nameKey: 'premium.example.filmmaker', tint: '#000000', ink: '#F2F0EB' },
      { id: 'creator', nameKey: 'premium.example.creator', tint: '#F2EFE8', ink: '#141414' },
    ],
  },
  // SHOWCASE.LOOK.1 — Showcase: the photo with a clean lower edge, the name as a
  // small wordmark on one row with the @handle and the icons, the bio as a
  // headline, the products as a mosaic, the email block as one underline, and
  // one link docked at the bottom of the screen. A hero page; the links stay
  // Cards & buttons (under this theme a small paired link without a picture is
  // a text tile). A short line the creator typed shows at the footer's right.
  {
    id: 'vitrina',
    name: 'Showcase',
    nameKey: 'premium.vitrina.name',
    descKey: 'premium.vitrina.desc',
    options: {
      photoTreatment: 'clean',
      namePlacement: 'below',
      nameAlign: 'left',
      handlePosition: 'beside',
      iconsPlacement: 'beside',
      iconsAlign: 'right',
      taglineSize: 'headline',
      emailField: 'underline',
      roleLine: 'footer',
    },
    font: 'dmsans',
    pageStyle: 'hero',
    linkStyle: 'buttons',
    productLayout: 'mosaic',
    docksWhatsApp: true,
    examples: [
      { id: 'shop', nameKey: 'premium.example.shop', tint: '#050505', ink: '#EDEBE6' },
      { id: 'creator', nameKey: 'premium.example.creator', tint: '#F2EFE8', ink: '#141414', accent: '#B03A22', onAccent: '#FFFFFF' },
      { id: 'coach', nameKey: 'premium.example.coach', tint: '#050505', ink: '#FFFFFF', accent: '#D8FF3D', onAccent: '#0A0A0A' },
      { id: 'photographer', nameKey: 'premium.example.photographer', tint: '#050505', ink: '#EDEBE6' },
    ],
  },
  // STOREFRONT.LOOK.1 — Storefront: a Color band page (the name, the short line
  // and the icons on a band in the button colour under a clean-edged photo), the
  // links as menu lines with one featured item, the products as shop cards, the
  // opening hours with an "open now" tag on the photo. The @handle is not
  // stored off: a band never draws it, and a plan without the style keeps it.
  // Hours are never invented: with none saved there is no tag and no list.
  {
    id: 'mostrador',
    name: 'Storefront',
    nameKey: 'premium.mostrador.name',
    descKey: 'premium.mostrador.desc',
    options: {
      photoTreatment: 'clean',
      nameAlign: 'left',
      roleLine: 'beside',
      iconsStyle: 'outlined',
      iconsPlacement: 'band',
      iconsAlign: 'right',
      statusPill: 'openNow',
    },
    font: 'lora',
    pageStyle: 'band',
    linkStyle: 'menu',
    productLayout: 'grid',
    featuresPicture: true,
    examples: [
      { id: 'cafe', nameKey: 'premium.example.cafe', tint: '#F5F6F2', ink: '#14261D', accent: '#1F4D3A', onAccent: '#F5F6F2' },
      { id: 'salon', nameKey: 'premium.example.salon', tint: '#F6F5F3', ink: '#1A1A1A', accent: '#8C2F4B', onAccent: '#FFFFFF' },
      { id: 'shop', nameKey: 'premium.example.shop', tint: '#0A0A0A', ink: '#F4F4F4', accent: '#C9A55C', onAccent: '#0A0A0A' },
      { id: 'studio', nameKey: 'premium.example.studio', tint: '#0A0A0A', ink: '#F4F4F4', accent: '#D8FF3D', onAccent: '#0A0A0A' },
    ],
  },
];

/** A theme and one of its examples, by id: what a creator has picked on a
 *  theme's screen, and what a try-on carries. */
export interface PremiumChoice {
  themeId: string;
  exampleId: string;
}

/** A theme by its id; undefined for an id that is not in the registry. */
export function premiumThemeById(id: unknown): PremiumTheme | undefined {
  return PREMIUM_THEMES.find((theme) => theme.id === id);
}

/** A theme's example by id; the theme's first example for an unknown id. */
export function premiumExampleById(theme: PremiumTheme, id: unknown): PremiumExample {
  return theme.examples.find((example) => example.id === id) ?? theme.examples[0];
}

// ── What applying writes ────────────────────────────────────────────────────

/**
 * The next theme_json: `raw` (the page's RAW theme_json) wearing `theme` in
 * `example`'s colours. Pure, by value, and `raw` is never mutated.
 *
 *   • look       = { v: 1, theme, options } — the theme's options REPLACE the
 *                  saved ones; only a short line the creator already typed
 *                  (roleText) and the link they docked (dockedLink) are kept.
 *                  A short line is never invented. A theme that remembers its
 *                  example adds `palette`, the example's id. SHOWCASE.LOOK.1:
 *                  with `blocks` (the ACTIVE page's), a docked link that is no
 *                  longer one of them is dropped, and a theme that docks
 *                  WhatsApp docks the page's first WhatsApp link when nothing
 *                  is docked.
 *   • typography — font = the theme's font, display_font = its name font
 *                  (the same font unless the theme names another),
 *                  font_everywhere true, text_color = ink. Every other key stays.
 *   • background — solid, the tint; the gradient, the image and the image's
 *                  source are cleared to what the Design editor's own designs
 *                  store ('' / '' / null).
 *   • buttons    — fill_color = ink, text_color = tint; an example with an
 *                  accent: fill_color = accent, text_color = the colour on it.
 *                  Every other key stays.
 *   • pages.<activePageId>.style = the theme's page style. The other page, and
 *     the profile-level pageStyle it may fall back to, are not touched.
 *   • every other key (photo, heroConfig, headerConfig, desktopStage, …) is
 *     carried over exactly as it is.
 */
export function buildPremiumThemeJson(
  raw: unknown,
  theme: PremiumTheme,
  example: PremiumExample,
  activePageId: PageId,
  blocks?: readonly DockBlock[],
): Obj {
  const saved = isObj(raw) ? raw : {};
  // No plan = what is saved (page-look.ts is the one reader of the record).
  const savedLook = resolveLook(saved, activePageId);
  const roleText = savedLook.roleText;
  let docked = savedLook.dockedLink === 'off' ? null : savedLook.dockedLink;
  if (blocks) {
    if (docked && !findDockedLink(blocks, docked)) docked = null;
    if (!docked && theme.docksWhatsApp) docked = firstWhatsAppLinkId(blocks);
  }
  const pages = isObj(saved.pages) ? saved.pages : {};
  const activePage = isObj(pages[activePageId]) ? pages[activePageId] : {};

  const next: Obj = {
    ...saved,
    background: {
      ...(isObj(saved.background) ? saved.background : {}),
      type: 'solid',
      solid_color: example.tint,
      gradient_css: '',
      image_url: '',
      source: null,
    },
    buttons: {
      ...(isObj(saved.buttons) ? saved.buttons : {}),
      fill_color: example.accent ?? example.ink,
      text_color: example.accent ? example.onAccent ?? example.tint : example.tint,
    },
    typography: {
      ...(isObj(saved.typography) ? saved.typography : {}),
      font: theme.font,
      display_font: theme.nameFont ?? theme.font,
      font_everywhere: true,
      text_color: example.ink,
    },
    pages: { ...pages, [activePageId]: { ...activePage, style: theme.pageStyle } },
  };
  return writeLookTheme(
    next,
    theme.id,
    { ...theme.options, ...(roleText ? { roleText } : {}), ...(docked ? { dockedLink: docked } : {}) },
    theme.remembersExample ? example.id : null,
  );
}

/** The block fields the builders below read. */
export interface PremiumBlock {
  type: string;
  title?: string | null;
  /** Read only by a theme that features a link (the Preview hands them in). */
  items?: ReadonlyArray<{ image_url?: string | null; size?: string | null; style_json?: unknown }>;
}

/**
 * STOREFRONT.LOOK.1 — the link a theme that features one picks in a links
 * block: the first link that has a picture and is not a Small card, when no
 * link of the block is featured already. Null otherwise.
 */
export function linkToFeature<T extends { image_url?: string | null; size?: string | null; style_json?: unknown }>(items: readonly T[]): T | null {
  if (featuredLinkOf(items)) return null;
  return items.find((item) => !!item.image_url && item.size !== 'small') ?? null;
}

/**
 * A gallery block's title with its layout set and every other key (auto-scroll,
 * speed) kept. 'full' is the absent value: it removes the key. The same string
 * when nothing changes; a plain or absent title is an empty config.
 */
export function writeGalleryLayout<T extends string | null | undefined>(title: T, layout: GalleryLayout): T | string {
  let config: Obj = {};
  try {
    const parsed: unknown = JSON.parse(title || '');
    if (isObj(parsed)) config = parsed;
  } catch { /* a plain title: no config */ }
  const saved = config.layout === 'filmstrip' || config.layout === 'grid' ? config.layout : 'full';
  if (saved === layout) return title;
  const { layout: _prior, ...rest } = config;
  return JSON.stringify(layout === 'full' ? rest : { ...rest, layout });
}

/**
 * A block's title once the theme is applied: a links block's title JSON gets
 * the theme's link style, an events block's its events display, a gallery
 * block's its layout and a product block's its layout (when the theme has one),
 * every other key kept. Any other
 * block's title comes back as it is (the same value).
 */
export function premiumBlockTitle(theme: PremiumTheme, block: PremiumBlock): string | null | undefined {
  if (block.type === 'links') return writeLinkStyle(block.title, theme.linkStyle);
  if (block.type === 'events' && theme.eventsDisplay) {
    return JSON.stringify(withEventsLook(parseEventsBlockConfig(block.title), { display: theme.eventsDisplay }));
  }
  if (block.type === 'gallery' && theme.galleryLayout) return writeGalleryLayout(block.title, theme.galleryLayout);
  if (block.type === 'product_cards' && theme.productLayout) return writeProductLayout(block.title, theme.productLayout);
  return block.title;
}

/**
 * The page's blocks wearing the theme (the Preview). Only links and events
 * titles change, a gallery's under a theme that sets its layout, and (a theme
 * that features a link) the picked link's own style: text
 * blocks, featured cards, items, order and visibility are not touched. A block that does not change is the same object, and when
 * nothing changes the input array comes back.
 */
export function wearPremiumBlocks<B extends PremiumBlock>(theme: PremiumTheme, blocks: B[]): B[] {
  const out = blocks.map((block) => {
    const title = premiumBlockTitle(theme, block);
    const pick = theme.featuresPicture && block.type === 'links' && block.items ? linkToFeature(block.items) : null;
    if (pick) {
      const items = block.items!.map((item) => (item === pick ? { ...item, style_json: writeFeaturedCard(item.style_json, true) } : item));
      return { ...block, title, items };
    }
    return title === block.title ? block : { ...block, title };
  });
  return out.some((block, i) => block !== blocks[i]) ? out : blocks;
}

/** The title writes Apply sends: one per links, events, gallery or product block whose title changes. */
export function premiumBlockChanges<B extends PremiumBlock & { id: string }>(
  theme: PremiumTheme,
  blocks: readonly B[],
): Array<{ id: string; title: string }> {
  const changes: Array<{ id: string; title: string }> = [];
  for (const block of blocks) {
    const title = premiumBlockTitle(theme, block);
    if (typeof title === 'string' && title !== block.title) changes.push({ id: block.id, title });
  }
  return changes;
}

// ── The apply path ──────────────────────────────────────────────────────────

/** The owner's plan as useEntitlements read it. */
export interface PlanRead {
  status: 'loading' | 'ready' | 'error';
  plan: string | null | undefined;
}

/**
 * Why nothing was sent: the plan is still loading, its read failed, it has no
 * premiumThemes, or an apply for this page is already running.
 */
export type PremiumRefusal = 'loading' | 'error' | 'free' | 'busy';

export type PremiumApplyResult =
  | { status: 'applied' }
  | { status: 'refused'; reason: PremiumRefusal }
  /** 'snapshot': the backup failed and nothing was written. 'write': a read or
   *  a write after the backup failed. */
  | { status: 'failed'; stage: 'snapshot' | 'write'; error: unknown };

/** The refusal for a plan read, or null when the plan may apply a premium
 *  theme: only a SUCCESSFUL read of a plan with premiumThemes passes. */
export function premiumRefusalFor(planRead: PlanRead | null | undefined): Exclude<PremiumRefusal, 'busy'> | null {
  if (!planRead || planRead.status === 'loading') return 'loading';
  if (planRead.status !== 'ready') return 'error';
  return can(planRead.plan, 'premiumThemes') ? null : 'free';
}

type DbClient = typeof import('@/integrations/supabase/client').supabase;
type CaptureFn = typeof import('@/lib/snapshots').captureSnapshot;

export interface PremiumApplyOptions {
  pageId: string;
  activePageId: PageId;
  theme: PremiumTheme;
  example: PremiumExample;
  planRead: PlanRead | null | undefined;
  /** Localized auto-snapshot name; English from the theme's name otherwise. */
  autoSnapshotName?: string;
}

/** Injectable for the unit test; production uses the app's own singletons. */
export interface PremiumApplyDeps {
  client?: DbClient;
  capture?: CaptureFn;
}

/** Pages with an apply in flight: a second run for the same page is refused
 *  before it captures or writes anything. */
const inFlightPages = new Set<string>();

/**
 * Apply `theme` in `example`'s colours to the page.
 *
 * Writes NOTHING and returns a refusal unless the plan was read successfully
 * and has premiumThemes. Then, in this order: the auto snapshot (a failure
 * aborts with nothing written), the reads, ONE theme_json update, the block
 * title updates on every mode of the page, and (a theme that features a link)
 * one link per links block. Never throws.
 */
export async function applyPremiumTheme(
  opts: PremiumApplyOptions,
  deps: PremiumApplyDeps = {},
): Promise<PremiumApplyResult> {
  const { pageId, activePageId, theme, example } = opts;
  const refusal = premiumRefusalFor(opts.planRead);
  if (refusal) return { status: 'refused', reason: refusal };
  if (inFlightPages.has(pageId)) return { status: 'refused', reason: 'busy' };
  inFlightPages.add(pageId);
  try {
    const client = deps.client ?? (await import('@/integrations/supabase/client')).supabase;
    const capture = deps.capture ?? (await import('@/lib/snapshots')).captureSnapshot;

    // 1) The safety net first: without it the page is never changed.
    try {
      await capture(pageId, opts.autoSnapshotName ?? `Before template: ${theme.name}`, 'auto');
    } catch (error) {
      return { status: 'failed', stage: 'snapshot', error };
    }

    try {
      // 2) Everything is read before the first write, so a failed read leaves
      //    the page whole.
      const { data: pageRow, error: pageErr } = await client
        .from('pages')
        .select('theme_json')
        .eq('id', pageId)
        .single();
      if (pageErr) throw pageErr;
      const { data: modes, error: modesErr } = await client.from('modes').select('id, type').eq('page_id', pageId);
      if (modesErr) throw modesErr;
      const modeIds = (modes ?? []).map((mode) => mode.id);
      let blocks: Array<{ id: string; type: string; title: string | null; mode_id: string; is_enabled: boolean | null; order_index: number | null }> = [];
      if (modeIds.length) {
        const { data, error: blocksErr } = await client
          .from('blocks')
          .select('id, type, title, mode_id, is_enabled, order_index')
          .in('mode_id', modeIds)
          .in('type', ['links', 'events', ...(theme.galleryLayout ? ['gallery' as const] : []), ...(theme.productLayout ? ['product_cards' as const] : [])]);
        if (blocksErr) throw blocksErr;
        blocks = data ?? [];
      }
      // SHOWCASE.LOOK.1 — the ACTIVE page's links, in page order: what the
      // docked link is checked against, and where a WhatsApp link is looked for.
      const activeMode = (modes ?? []).find((mode) => mode.type === activePageId)?.id ?? (activePageId === 'page1' ? modeIds[0] : undefined);
      const linkBlocks = blocks
        .filter((block) => block.type === 'links' && block.mode_id === activeMode)
        .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
      let dockBlocks: DockBlock[] = [];
      if (linkBlocks.length) {
        const { data: linkItems, error: itemsErr } = await client
          .from('block_items')
          .select('id, block_id, url, order_index')
          .in('block_id', linkBlocks.map((block) => block.id));
        if (itemsErr) throw itemsErr;
        const rows = [...(linkItems ?? [])].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
        dockBlocks = linkBlocks.map((block) => ({
          id: block.id, type: block.type, is_enabled: block.is_enabled,
          items: rows.filter((row) => row.block_id === block.id).map((row) => ({ id: row.id, url: row.url })),
        }));
      }

      // 3) ONE theme_json update.
      const nextTheme = buildPremiumThemeJson(pageRow?.theme_json, theme, example, activePageId, dockBlocks);
      const { error: themeErr } = await client
        .from('pages')
        // The column's generated type is Json; the built object is plain JSON.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .update({ theme_json: nextTheme as any })
        .eq('id', pageId);
      if (themeErr) throw themeErr;

      // 4) The block titles.
      for (const change of premiumBlockChanges(theme, blocks)) {
        const { error: titleErr } = await client.from('blocks').update({ title: change.title }).eq('id', change.id);
        if (titleErr) throw titleErr;
      }

      // 5) STOREFRONT.LOOK.1 — the featured item: in every links block that has
      //    none, the first link with a picture.
      if (theme.featuresPicture) {
        const allLinks = blocks.filter((block) => block.type === 'links');
        if (allLinks.length) {
          const { data: rows, error: rowsErr } = await client
            .from('block_items')
            .select('id, block_id, image_url, size, style_json, order_index')
            .in('block_id', allLinks.map((block) => block.id));
          if (rowsErr) throw rowsErr;
          const ordered = [...(rows ?? [])].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
          for (const block of allLinks) {
            const pick = linkToFeature(ordered.filter((row) => row.block_id === block.id));
            if (!pick) continue;
            const { error: itemErr } = await client
              .from('block_items')
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              .update({ style_json: writeFeaturedCard(pick.style_json, true) as any })
              .eq('id', pick.id);
            if (itemErr) throw itemErr;
          }
        }
      }
      return { status: 'applied' };
    } catch (error) {
      return { status: 'failed', stage: 'write', error };
    }
  } finally {
    inFlightPages.delete(pageId);
  }
}
