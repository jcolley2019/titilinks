// SHOWCASE.LOOK.1 — the pure rules behind the Showcase look's three pieces:
// products as a mosaic, the email block's extra words, and the docked link.
//
// No React, no network. Unit-tested by scripts/showcase.test.mjs.

import { resolveLook, resolveLookOption, writeLookOptions } from '@/lib/page-look';
import type { PageId } from '@/lib/theme-defaults';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const parseObj = (text: string | null | undefined): Obj | null => {
  try {
    const parsed: unknown = JSON.parse(text || '');
    return isObj(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

// ── Products: the layout, and the mosaic ────────────────────────────────────

export type ProductLayout = 'full' | 'filmstrip' | 'grid' | 'mosaic';

/**
 * A product block's layout from its title JSON. Absent, plain text, or a legacy
 * value (stacked / split) is Grid. 'mosaic' is Pro: with a `plan` that lacks
 * premium themes it is Grid (no plan = what is saved, the owner's canvas).
 */
export function productLayoutOf(title: string | null | undefined, plan?: string | null): ProductLayout {
  return resolveLookOption('productLayout', parseObj(title)?.layout, plan);
}

/**
 * A product block's title with its layout set and every other key (auto-scroll,
 * speed, Show price, Show Buy) kept. The same string when nothing changes; a
 * plain or absent title is an empty config.
 */
export function writeProductLayout<T extends string | null | undefined>(title: T, layout: ProductLayout): T | string {
  const config = parseObj(title);
  if (config && config.layout === layout) return title;
  return JSON.stringify({ ...(config ?? {}), layout });
}

/** A mosaic tile's shape: across the whole block, or half of it. */
export type MosaicShape = 'wide' | 'half';

/**
 * The shapes of a mosaic of `count` products, in order: the first is wide, the
 * rest go in pairs, and a last one left alone is wide.
 */
export function mosaicShapes(count: number): MosaicShape[] {
  const n = Math.max(0, Math.floor(count));
  return Array.from({ length: n }, (_, i) => {
    if (i === 0) return 'wide';
    const alone = i === n - 1 && (n - 1) % 2 === 1;
    return alone ? 'wide' : 'half';
  });
}

/**
 * The mosaic's measures on the 390 px page it was drawn on: 12 px at the sides,
 * 6 px between tiles, a wide tile 184 tall, a pair tile 196 tall. Each shape is
 * kept at every width as an aspect ratio.
 */
export const MOSAIC = {
  side: 12,
  gap: 6,
  radius: 6,
  wide: { width: 366, height: 184 },
  half: { width: 180, height: 196 },
} as const;

/** A mosaic tile's aspect (width / height). */
export const mosaicAspect = (shape: MosaicShape): number => MOSAIC[shape].width / MOSAIC[shape].height;

// ── Email: the two optional lines ───────────────────────────────────────────

export const EMAIL_LABEL_MAX = 40;
export const EMAIL_LINE_MAX = 120;

/** The email block's small label and short line, from its config (the JSON in
 *  the item's badge). Absent, not text, or blank → ''. */
export function emailWords(config: unknown): { smallLabel: string; shortLine: string } {
  const raw = typeof config === 'string' ? parseObj(config) : isObj(config) ? config : null;
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  return { smallLabel: text(raw?.small_label, EMAIL_LABEL_MAX), shortLine: text(raw?.short_line, EMAIL_LINE_MAX) };
}

// ── The docked link ─────────────────────────────────────────────────────────

/** The fields of a link the docked bar reads. */
export interface DockItem {
  id: string;
  url?: string | null;
  label?: string | null;
  subtitle?: string | null;
  badge?: string | null;
}
export interface DockBlock<I extends DockItem = DockItem> {
  id: string;
  type: string;
  is_enabled?: boolean | null;
  items: I[];
}

/** The docked bar's height, its distance from the bottom of the screen and from
 *  the sides of the page column, and the room the page leaves under its last
 *  item (the drawing's 82 px: the bar, its distance, and 8 px of air). */
export const DOCK = { height: 58, bottom: 16, side: 12, room: 82 } as const;

/** The id the page's look names as docked, at `plan` (a plan without premium
 *  themes, a null or unreadable one included, docks nothing); null for none. */
export function dockedLinkId(themeJson: unknown, activePageId: PageId, plan?: string | null): string | null {
  const id = resolveLook(themeJson, activePageId, plan).dockedLink;
  return id === 'off' ? null : id;
}

/**
 * The link the bar carries: the item with that id in a links block that is on,
 * with somewhere to go. null when there is none (the id of a deleted link, a
 * link whose URL was emptied, a block switched off): then no bar is drawn and
 * the page is as it was.
 */
export function findDockedLink<B extends DockBlock>(
  blocks: readonly B[],
  id: string | null | undefined,
): { block: B; item: B['items'][number] } | null {
  if (!id) return null;
  for (const block of blocks) {
    if (block.type !== 'links' || block.is_enabled === false) continue;
    const item = block.items.find((i) => i.id === id);
    if (item) return (item.url ?? '').trim() ? { block, item } : null;
  }
  return null;
}

/**
 * The page's blocks without the docked link in its block (the bar carries it;
 * it is not drawn twice). A block it leaves empty stays, empty: a links block
 * with no links draws nothing. Returns the input when the id is in no block.
 */
export function withoutDockedLink<B extends DockBlock>(blocks: B[], id: string | null | undefined): B[] {
  if (!id) return blocks;
  let changed = false;
  const out = blocks.map((block) => {
    if (block.type !== 'links' || !block.items.some((i) => i.id === id)) return block;
    changed = true;
    return { ...block, items: block.items.filter((i) => i.id !== id) };
  });
  return changed ? out : blocks;
}

/** The bar's small note: the link's short line, else its small label, else none. */
export function dockNote(item: Pick<DockItem, 'subtitle' | 'badge'>): string {
  return (item.subtitle ?? '').trim() || (item.badge ?? '').trim();
}

/** True for a link that opens a WhatsApp chat. */
export function isWhatsAppUrl(url: string | null | undefined): boolean {
  const text = (url ?? '').trim();
  if (/^whatsapp:/i.test(text)) return true;
  try {
    const host = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`).hostname.toLowerCase().replace(/^www\./, '');
    return host === 'wa.me' || host === 'wa.link' || host === 'whatsapp.com' || host.endsWith('.whatsapp.com');
  } catch {
    return false;
  }
}

/** The first WhatsApp link of the page's links blocks that are on, in page
 *  order; null when the page has none. */
export function firstWhatsAppLinkId<I extends DockItem, B extends DockBlock<I>>(blocks: readonly B[]): string | null {
  for (const block of blocks) {
    if (block.type !== 'links' || block.is_enabled === false) continue;
    const item = block.items.find((i) => isWhatsAppUrl(i.url));
    if (item) return item.id;
  }
  return null;
}

/**
 * theme_json once the link `removedId` is gone: when it was the docked link the
 * look's dockedLink is cleared (through the one writer). Returns `themeJson`
 * itself when that link was not docked.
 */
export function clearDockedLink(themeJson: unknown, removedId: string): unknown {
  // What is saved (no plan), read through the one reader; the docked link is the page record's, whichever page is open.
  if (resolveLook(themeJson, 'page1').dockedLink !== removedId) return themeJson;
  return writeLookOptions(themeJson, { dockedLink: 'off' });
}
