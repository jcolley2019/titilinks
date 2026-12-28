// LINK.STYLE.1 — how a Featured Links block is drawn: Cards & buttons, Song
// rows, Wallet cards, Grouped list, (CREDITS.LOOK.1) Credits or
// (STOREFRONT.LOOK.1) Menu lines.
//
// The choice is LOOK_OPTIONS.linkCard (src/lib/page-look.ts): the links block's
// title JSON, field `display`. This module is the one place that field is read
// and written, together with the wallet's card details (a link's
// style_json.fields). Pure: no React, no network. Unit-tested by
// scripts/link-styles.test.mjs.

import { resolveLookOption } from '@/lib/page-look';
import { platformFromUrl } from '@/lib/platform-from-url';

/** The styles that are built, in the order the style panel shows them. */
export const LINK_STYLES = ['buttons', 'index', 'wallet', 'grouped', 'credits', 'menu'] as const;
export type LinkStyle = (typeof LINK_STYLES)[number];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** A block's title as its JSON config, or null for a plain or absent title. */
function readConfig(title: string | null | undefined): Obj | null {
  if (!title) return null;
  try {
    const parsed: unknown = JSON.parse(title);
    return isObj(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * The style a links block renders in. Absent and unknown values are 'buttons'. With a plan (null included) a Pro style the
 * plan lacks is 'buttons' too; without one it is what is saved.
 */
export function resolveLinkStyle(title: string | null | undefined, plan?: string | null): LinkStyle {
  const value: string = resolveLookOption('linkCard', readConfig(title)?.display, plan);
  return (LINK_STYLES as readonly string[]).includes(value) ? (value as LinkStyle) : 'buttons';
}

/**
 * The same title with its style changed and every other key kept. 'buttons'
 * removes the key, and returns the string untouched when there was none.
 */
export function writeLinkStyle<T extends string | null | undefined>(title: T, style: LinkStyle): T | string {
  const config = readConfig(title);
  if (style === 'buttons') {
    if (!config || !('display' in config)) return title;
    const rest = { ...config };
    delete rest.display;
    return JSON.stringify(rest);
  }
  return JSON.stringify({ ...config, display: style });
}

// ── A wallet card's details ─────────────────────────────────────────────────

export const LINK_LABEL_MAX = 20;
export const LINK_FIELDS_MAX = 3;
export const LINK_FIELD_LABEL_MAX = 20;
export const LINK_FIELD_VALUE_MAX = 24;

export interface LinkField { label: string; value: string }

const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max).trim() : '');

const cleanFields = (fields: readonly unknown[]): LinkField[] =>
  fields
    .map((f) => ({
      label: clip(isObj(f) ? f.label : undefined, LINK_FIELD_LABEL_MAX),
      value: clip(isObj(f) ? f.value : undefined, LINK_FIELD_VALUE_MAX),
    }))
    .filter((f) => f.label || f.value)
    .slice(0, LINK_FIELDS_MAX);

/** A link's card details: up to three, empty ones dropped. */
export function readLinkFields(styleJson: unknown): LinkField[] {
  const fields = isObj(styleJson) ? styleJson.fields : null;
  return Array.isArray(fields) ? cleanFields(fields) : [];
}

/** A link's style_json with these details and every other key kept (null when
 *  nothing is left, the link editor's save rule). */
export function writeLinkFields(styleJson: unknown, fields: readonly LinkField[]): Obj | null {
  const next: Obj = isObj(styleJson) ? { ...styleJson } : {};
  const clean = cleanFields(fields);
  if (clean.length) next.fields = clean;
  else delete next.fields;
  return Object.keys(next).length ? next : null;
}

// ── The featured link (POSTER.PIECES.1) ─────────────────────────────────────
// In Song rows one link can be drawn first, as a big card: the link whose
// style_json.card is 'featured' (LOOK_OPTIONS.itemCard). The other styles never
// read the value and never remove it. These are its only reader and writers.

/**
 * POSTER.LOOK.1 — the number of letters in the text's longest word (at least
 * 1). A link title, or the Dates list's, carries it as `--longest`, so a theme
 * with big capitals can size the title until that word fits its line.
 */
export function longestWord(text: string | null | undefined): number {
  return Math.max(1, ...(text ?? '').trim().split(/\s+/).map((word) => [...word].length));
}

/** Whether a link carries the featured value. */
export function isFeaturedCard(styleJson: unknown): boolean {
  return isObj(styleJson) && resolveLookOption('itemCard', styleJson.card) === 'featured';
}

/** The link Song rows draws as the big card: the first, in the order given,
 *  that carries the value. Any other link carrying it is an ordinary row. */
export function featuredLinkOf<T extends { style_json?: unknown }>(items: readonly T[]): T | null {
  return items.find((item) => isFeaturedCard(item.style_json)) ?? null;
}

/** A link's style_json with the featured value set or removed and every other
 *  key kept (null when nothing is left, the link editor's save rule). */
export function writeFeaturedCard(styleJson: unknown, featured: boolean): Obj | null {
  const next: Obj = isObj(styleJson) ? { ...styleJson } : {};
  if (featured) next.card = 'featured';
  else delete next.card;
  return Object.keys(next).length ? next : null;
}

/**
 * The number Song rows gives a link, from 1: its place among the rows, the
 * featured card left out. The featured link itself, and a link not in the list
 * (a new one), get the number they would have as a row.
 */
export function rowNumberOf<T extends { id: string; style_json?: unknown }>(items: readonly T[], id: string): number {
  const featured = featuredLinkOf(items);
  if (featured?.id === id) return items.indexOf(featured) + 1;
  const rows = items.filter((item) => item !== featured);
  const at = rows.findIndex((item) => item.id === id);
  return (at < 0 ? rows.length : at) + 1;
}

/**
 * The block's saved order after its rows were dragged into `rowIds`: the
 * featured link keeps the place it had, and stays the featured one (it is put
 * ahead of a row that also carries the value and was dragged above it).
 * Without a featured link, `rowIds` itself.
 */
export function orderAroundFeatured<T extends { id: string; style_json?: unknown }>(
  items: readonly T[],
  rowIds: readonly string[],
): string[] {
  const featured = featuredLinkOf(items);
  if (!featured) return [...rowIds];
  const ids = rowIds.filter((id) => id !== featured.id);
  const byId = new Map(items.map((item) => [item.id, item]));
  const rival = ids.findIndex((id) => isFeaturedCard(byId.get(id)?.style_json));
  const place = Math.min(items.indexOf(featured), ids.length);
  ids.splice(rival >= 0 ? Math.min(place, rival) : place, 0, featured.id);
  return ids;
}

// ── Mixing rows and boxes in one block (SHEET.LOOK.1) ───────────────────────
// In a Cards & buttons block a link can be a row of a grouped list, and in a
// Grouped list block a link can be a box (a card or a button, at its own size).
// The choice is the link's own style_json.card (LOOK_OPTIONS.itemCard):
// 'grouped' is a row, 'buttons' is a box, anything else is what the block is.
// Song rows and Wallet cards draw every link their own way and never read it.

/** How one link is drawn where links mix. */
export type LinkKind = 'row' | 'box';
/** The block styles whose links mix. */
export type MixingStyle = 'buttons' | 'grouped';

export const mixesLinks = (style: LinkStyle): style is MixingStyle => style === 'buttons' || style === 'grouped';

/** What the block draws a link as when the link says nothing. */
export const ownLinkKind = (blockStyle: MixingStyle): LinkKind => (blockStyle === 'grouped' ? 'row' : 'box');

/** A link's kind in a block of this style. With a plan (null included) a kind
 *  the plan lacks is the block's own; without one it is what is saved. */
export function linkKindOf(styleJson: unknown, blockStyle: MixingStyle, plan?: string | null): LinkKind {
  const card: string = isObj(styleJson) ? resolveLookOption('itemCard', styleJson.card, plan) : 'same';
  if (card === 'grouped') return 'row';
  if (card === 'buttons') return 'box';
  return ownLinkKind(blockStyle);
}

/** The style ONE link is drawn in: the block's, or where links mix, its own
 *  kind's (a row is Grouped list, a box is Cards & buttons). */
export function linkStyleOf(styleJson: unknown, blockStyle: LinkStyle, plan?: string | null): LinkStyle {
  if (!mixesLinks(blockStyle)) return blockStyle;
  return linkKindOf(styleJson, blockStyle, plan) === 'row' ? 'grouped' : 'buttons';
}

/** A link's style_json with its kind set and every other key kept (null when
 *  nothing is left). The block's own kind is stored as no value at all. */
export function writeLinkKind(styleJson: unknown, kind: LinkKind, blockStyle: MixingStyle): Obj | null {
  const next: Obj = isObj(styleJson) ? { ...styleJson } : {};
  if (kind === ownLinkKind(blockStyle)) delete next.card;
  else next.card = kind === 'row' ? 'grouped' : 'buttons';
  return Object.keys(next).length ? next : null;
}

/** A link's style_json without a row-in-a-box-block value: what a plan without
 *  link styles draws (the block itself is Cards & buttons there). The same
 *  object when there is nothing to remove. */
export function withoutLinkRow<T>(styleJson: T): T | Obj | null {
  if (!isObj(styleJson) || styleJson.card !== 'grouped') return styleJson;
  const next: Obj = { ...styleJson };
  delete next.card;
  return Object.keys(next).length ? next : null;
}

/** Links that follow one another and are drawn the same way. */
export interface LinkRun<T> { kind: LinkKind; items: T[] }

/**
 * The block's links, in order, cut into runs: neighbouring rows join into one
 * grouped list, neighbouring boxes stay together (so two Small cards side by
 * side still pair). A row between two boxes is a list of one.
 */
export function planLinkRuns<T extends { style_json?: unknown }>(items: readonly T[], blockStyle: MixingStyle, plan?: string | null): LinkRun<T>[] {
  const runs: LinkRun<T>[] = [];
  for (const item of items) {
    const kind = linkKindOf(item.style_json, blockStyle, plan);
    const last = runs[runs.length - 1];
    if (last && last.kind === kind) last.items.push(item);
    else runs.push({ kind, items: [item] });
  }
  return runs;
}

/** Whether any link is drawn as something other than what the block is. */
export function isMixedBlock<T extends { style_json?: unknown }>(items: readonly T[], blockStyle: MixingStyle): boolean {
  return items.some((item) => linkKindOf(item.style_json, blockStyle) !== ownLinkKind(blockStyle));
}

// ── The Ticket stack (TICKET.LOOK.1) ────────────────────────────────────────
// Under the Ticket theme a Wallet cards block is a stack of passes: the main
// link open on top in the button colour, every other link tucked under it. A
// tucked card without a colour of its own takes one of the four stack colours
// of the example the theme was applied in, by its place in the stack. The
// example is theme_json.look.palette (its id); the colours are these.

/** The four stack colours of each Ticket example, in order. */
export const STACK_COLORS: Readonly<Record<string, readonly [string, string, string, string]>> = {
  coach: ['#2459F5', '#FF5A3C', '#F2F2F4', '#1C1C1E'],
  musician: ['#FF4B33', '#F2F2F4', '#7A5CFF', '#1C1C1E'],
  shop: ['#E9B44C', '#C8553D', '#FFFFFF', '#0A0A0A'],
  creator: ['#F2F2F4', '#FF7A59', '#5B8DEF', '#1C1C1E'],
};

/** The stack's main link: the first that carries the featured value, else the
 *  first link. Null for an empty block. */
export function mainLinkOf<T extends { style_json?: unknown }>(items: readonly T[]): T | null {
  return featuredLinkOf(items) ?? items[0] ?? null;
}

/** Whether a link has a colour of its own: a background colour or a gradient. */
export function hasOwnColor(item: { bg_color?: string | null; style_json?: unknown }): boolean {
  return !!item.bg_color || (isObj(item.style_json) && isObj(item.style_json.bg_gradient));
}

/**
 * The stack colour of the tucked card at `position` (0 = the first card under
 * the main one): the palette's colours in order, starting again after the
 * fourth. Null — the card is drawn as today, in its own colour or the button
 * colour — when the link has a colour of its own, when there is no palette, and
 * for a palette this table does not know.
 */
export function stackColorOf(
  item: { bg_color?: string | null; style_json?: unknown },
  palette: string | null | undefined,
  position: number,
): string | null {
  if (hasOwnColor(item)) return null;
  const colors = typeof palette === 'string' && Object.prototype.hasOwnProperty.call(STACK_COLORS, palette) ? STACK_COLORS[palette] : null;
  if (!colors || !Number.isInteger(position) || position < 0) return null;
  return colors[position % colors.length];
}

/** Links that open a player: the featured card shows Play for these, and an
 *  up-right arrow for anything else. Names as platformFromUrl gives them. */
const PLAYS = new Set([
  'Spotify', 'Apple Music', 'Apple Podcasts', 'Amazon Music', 'SoundCloud',
  'YouTube', 'YouTube Music', 'Twitch', 'Kick',
]);

export function linkPlays(url: string | null | undefined): boolean {
  const platform = platformFromUrl(url);
  return platform !== null && PLAYS.has(platform);
}
