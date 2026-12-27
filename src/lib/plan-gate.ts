// TL.PLAN.ENFORCE.2 — STRICT plan enforcement on visitor surfaces.
//
// Ruling: when the page owner's plan lacks a feature, a VISITOR gets the
// Free-tier render of it, whatever is saved. Gate at RENDER only — saved rows
// are never modified or deleted, so re-upgrading restores everything with no
// action. The owner's edit canvas is not a visitor surface and is not gated
// here.
//
// Applied at the same visitor boundaries as the sample-item filter
// (src/lib/placeholder-item.ts): PublicProfile's block path and the editor's
// visitor preview (Editor.tsx visitorBlocks) run gateBlocksForVisitor BEFORE
// stripSampleItems, so a carousel rendered as links that holds only samples
// still vanishes; EditableProfileView, when handed the owner's plan, gates the
// theme (page font + page-level animation), the per-block fonts and the page
// switcher.
//
// Every rule keys on ENTITLEMENTS through can() — no plan names in here.
// Pure: no React, no network. Unit-tested by scripts/plan-gate.test.mjs.

import { can, getEntitlements } from '@/lib/entitlements';
import { DEFAULT_PAGE_FONT, isCustomFontKey, pageFontKey } from '@/lib/fonts';
import { isAnimationId } from '@/lib/animations';
import { withoutLinkRow, writeLinkStyle } from '@/lib/link-styles';
import { isLookProValue } from '@/lib/page-look';
import type { ThemeJson } from '@/lib/theme-defaults';

type PlanLike = string | null | undefined;

/** customFonts, for a font chosen INSIDE a Text or Bio block: an uploaded
 *  `custom:<family>` key renders as the default font when the owner's plan can't
 *  use custom fonts. Catalog keys, '' and absent pass through unchanged. The
 *  page's font has its own rule: gatePageFont below. */
export function gateFontForVisitor<K extends string | null | undefined>(plan: PlanLike, fontKey: K): K | string {
  return isCustomFontKey(fontKey) && !can(plan, 'customFonts') ? DEFAULT_PAGE_FONT : fontKey;
}

/** The font keys the page-font gate reads from theme_json.typography. */
export interface PageFontTypography {
  font?: string | null;
  /** A page font this page may use without customFonts: the font of the
   *  built-in design last applied (builtInDesignTypography in theme-defaults). */
  included_font?: string | null;
}

/**
 * FONTS.MENU.1 — the font the page renders in (always a key this app knows; a
 * key it doesn't is 'inter', on every plan). With customFonts: the saved font.
 * Without it: the default, or the saved font when it is the page's
 * `included_font`; anything else renders as the default.
 */
export function gatePageFont(plan: PlanLike, typography: PageFontTypography | null | undefined): string {
  return isPageFontLocked(plan, typography) ? DEFAULT_PAGE_FONT : pageFontKey(typography?.font);
}

/** maxPages: how many of the owner's pages a visitor may see. */
export function visiblePageCount(plan: PlanLike, pageCount: number): number {
  return Math.min(pageCount, getEntitlements(plan).maxPages);
}

// ── linkAnimations ──────────────────────────────────────────────────────────
// A PAINTABLE `animation` value (isAnimationId — 'none' and absent are always
// free) in the three places it is stored —
//   • theme_json.buttons.animation          DesignEditor.saveTheme
//   • block_items.style_json.animation      LinksEditor.buildItemPayload
//   • blocks.title JSON `.style.animation`  PrimaryCtaEditor.onSubmit
// TL.PLAN.ENFORCE.4: those three saves no longer strip it (ANIM.1/ANIM.2 did).
// A Free owner's saved effect stays in the row; this module is the ONLY place
// the plan hides it — at render for visitors, and locked in the editor.

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** An item's style_json without a paintable animation (null when nothing is
 *  left — LinksEditor's save rule). The same item when there is none. */
function stripItemAnimation<I extends { style_json?: unknown }>(item: I): I {
  const sj = item.style_json;
  if (!isObj(sj) || !isAnimationId(sj.animation)) return item;
  const next = { ...sj };
  delete next.animation;
  return { ...item, style_json: Object.keys(next).length ? next : null };
}

/** A JSON-in-title config without a paintable `.style.animation`. Non-JSON and
 *  animation-free titles come back untouched (same string). */
function stripTitleAnimation<T extends string | null | undefined>(title: T): T | string {
  if (!title) return title;
  let parsed: unknown;
  try { parsed = JSON.parse(title); } catch { return title; }
  if (!isObj(parsed) || !isObj(parsed.style) || !isAnimationId(parsed.style.animation)) return title;
  const style = { ...parsed.style };
  delete style.animation;
  return JSON.stringify({ ...parsed, style });
}

/** The fields gateBlocksForVisitor reads — satisfied by the pages' block rows. */
export interface GateableBlock {
  type: string;
  title?: string | null;
  items: Array<{ style_json?: unknown }>;
}

/** POSTER.PIECES.1 — a title's JSON without a Pro `display` of this option
 *  (a Moving strip, a Dates list). Every other key stays, `heading` included;
 *  plain text, and a title with no Pro look, come back untouched (same string). */
function stripProDisplay<T extends string | null | undefined>(
  title: T,
  option: 'textDisplay' | 'eventsDisplay',
): T | string {
  if (!title) return title;
  let parsed: unknown;
  try { parsed = JSON.parse(title); } catch { return title; }
  if (!isObj(parsed) || !isLookProValue(option, parsed.display)) return title;
  const rest = { ...parsed };
  delete rest.display;
  return JSON.stringify(rest);
}

/** SHOWCASE.LOOK.1 — a product block's title JSON without a Pro `layout` (the
 *  mosaic): it is drawn as Grid, what an absent layout means. Every other key
 *  stays; a title with a free layout comes back untouched (same string). */
function stripProLayout<T extends string | null | undefined>(title: T): T | string {
  if (!title) return title;
  let parsed: unknown;
  try { parsed = JSON.parse(title); } catch { return title; }
  if (!isObj(parsed) || !isLookProValue('productLayout', parsed.layout)) return title;
  const rest = { ...parsed };
  delete rest.layout;
  return JSON.stringify(rest);
}

/** LINK.STYLE.1 — a links block with its Pro link style off: Cards & buttons.
 *  POSTER.PIECES.1 — and a text block that is a Moving strip is plain text, an
 *  events block that is a Dates list is cards. (A link's featured card needs no
 *  rule of its own: it is drawn only by Song rows, which is off already.)
 *  SHEET.LOOK.1 — and a link drawn as a list row among boxes is a box again
 *  (its style_json.card; the stored row is untouched, this is a copy).
 *  SHOWCASE.LOOK.1 — and a product block laid out as a mosaic is a grid.
 *  Any other block, and one that has no style, comes back as it is. */
function withoutBlockStyle<B extends { type: string; title?: string | null; items?: Array<{ style_json?: unknown }> }>(block: B): B {
  const title =
    block.type === 'links' ? writeLinkStyle(block.title, 'buttons')
    : block.type === 'text' ? stripProDisplay(block.title, 'textDisplay')
    : block.type === 'events' ? stripProDisplay(block.title, 'eventsDisplay')
    : block.type === 'product_cards' ? stripProLayout(block.title)
    : block.title;
  let items = block.items;
  if (block.type === 'links' && items) {
    const boxes = items.map((item) => {
      const styleJson = withoutLinkRow(item.style_json);
      return styleJson === item.style_json ? item : { ...item, style_json: styleJson };
    });
    if (boxes.some((item, k) => item !== items![k])) items = boxes;
  }
  if (title === block.title && items === block.items) return block;
  return { ...block, title, ...(items ? { items } : {}) };
}

/**
 * LINK.STYLE.1 — the owner's edit canvas: the same rule visitors get, on its own
 * (the canvas keeps every other locked thing in view). POSTER.PIECES.1 added the
 * Moving strip and the Dates list. An unknown plan gates nothing, so a Pro owner
 * sees no flash. Returns the input when nothing changes; what is saved is never
 * touched.
 */
export function gateBlockStyles<B extends { type: string; title?: string | null; items?: Array<{ style_json?: unknown }> }>(
  plan: string | null | undefined,
  blocks: B[],
): B[] {
  if (plan === undefined || can(plan, 'premiumThemes')) return blocks;
  const out = blocks.map(withoutBlockStyle);
  return out.some((b, k) => b !== blocks[k]) ? out : blocks;
}

/**
 * The visitor's view of a page's blocks under the owner's plan:
 *   • emailSubscribe off → email_subscribe blocks are dropped;
 *   • carousel off       → carousel blocks render through the links path (only
 *     `type`, what the renderer switches on, changes — id, order, title and
 *     items are kept; the items are {url,label,image_url}, a subset of links);
 *   • linkAnimations off → paintable animations are stripped from item
 *     style_json and from the JSON-in-title `.style`;
 *   • premiumThemes off  → a links block loses its link style (LINK.STYLE.1:
 *     the title JSON's `display`), so it renders as Cards & buttons; a text
 *     block that is a Moving strip renders as text and an events block that is
 *     a Dates list as cards (POSTER.PIECES.1, the same key).
 * Returns the input array untouched when the plan allows all four.
 */
export function gateBlocksForVisitor<B extends GateableBlock>(plan: PlanLike, blocks: B[]): B[] {
  const emailOk = can(plan, 'emailSubscribe');
  const carouselOk = can(plan, 'carousel');
  const animationsOk = can(plan, 'linkAnimations');
  const linkStylesOk = can(plan, 'premiumThemes');
  if (emailOk && carouselOk && animationsOk && linkStylesOk) return blocks;

  const out: B[] = [];
  for (const block of blocks) {
    if (!emailOk && block.type === 'email_subscribe') continue;
    let next = block;
    if (!carouselOk && next.type === 'carousel') next = { ...next, type: 'links' } as B;
    if (!animationsOk) {
      const title = stripTitleAnimation(next.title);
      next = {
        ...next,
        ...(title !== next.title ? { title } : {}),
        items: next.items.map(stripItemAnimation),
      } as B;
    }
    if (!linkStylesOk) next = withoutBlockStyle(next);
    out.push(next);
  }
  return out;
}

/** The theme-level half of the same gates: the page font (customFonts) and the
 *  page-level button animation (linkAnimations). The same object when nothing
 *  is gated. */
export function gateThemeForVisitor(plan: PlanLike, theme: ThemeJson): ThemeJson {
  const font = gatePageFont(plan, theme.typography);
  const dropAnimation = !can(plan, 'linkAnimations') && isAnimationId(theme.buttons.animation);
  if (font === theme.typography.font && !dropAnimation) return theme;
  return {
    ...theme,
    typography: font === theme.typography.font ? theme.typography : { ...theme.typography, font },
    buttons: dropAnimation ? { ...theme.buttons, animation: undefined } : theme.buttons,
  };
}

// ── Owner side (TL.PLAN.ENFORCE.3) ──────────────────────────────────────────
// The editor's half of the same ruling: Pro data a Free owner has saved is
// shown in place, LOCKED — never opened, never edited, never rewritten — until
// they upgrade. These predicates say WHICH saved things are locked, on the same
// entitlements and shapes as the visitor gates above, so an item is locked for
// the owner exactly when a visitor is being served the Free render of it. The
// lock's UI (pill, dimmed card, upsell) is src/hooks/usePlanLock.ts's callers.

/** The Pro block types a plan can lack — the edit canvas locks these. */
export type LockedBlockFeature = 'carousel' | 'emailSubscribe';

/** The feature a saved block of `blockType` needs that the plan lacks, or null. */
export function lockedBlockFeature(plan: PlanLike, blockType: string): LockedBlockFeature | null {
  if (blockType === 'carousel' && !can(plan, 'carousel')) return 'carousel';
  if (blockType === 'email_subscribe' && !can(plan, 'emailSubscribe')) return 'emailSubscribe';
  return null;
}

/**
 * FIRST.RUN.1 — does this lock take the block OFF the page for visitors?
 * gateBlocksForVisitor drops an Email Capture block outright; a locked carousel
 * still renders, as a plain list of links. The editor reads this so a block
 * visitors never see is not drawn as switched on.
 */
export function lockHidesBlock(feature: LockedBlockFeature | null | undefined): boolean {
  return feature === 'emailSubscribe';
}

/** A saved page font visitors don't get (the other half of gatePageFont): not
 *  the default, not the page's included_font, on a plan without customFonts. */
export function isPageFontLocked(plan: PlanLike, typography: PageFontTypography | null | undefined): boolean {
  const font = pageFontKey(typography?.font);
  return font !== DEFAULT_PAGE_FONT && font !== typography?.included_font && !can(plan, 'customFonts');
}

/** A Text or Bio block's saved font key visitors don't get: a `custom:` key
 *  without customFonts. */
export function isFontLocked(plan: PlanLike, fontKey: string | null | undefined): boolean {
  return isCustomFontKey(fontKey) && !can(plan, 'customFonts');
}

/** A saved animation visitors don't get: a paintable id without linkAnimations
 *  ('none', 'inherit' and absent are always free). */
export function isAnimationLocked(plan: PlanLike, value: unknown): boolean {
  return isAnimationId(value) && !can(plan, 'linkAnimations');
}

// ── premiumThemes (TP.F0) ───────────────────────────────────────────────────
// The premium look — theme_json.look, the 'sheet'/'band' page styles, a block's
// or a link's card style — gates through the option table in
// src/lib/page-look.ts, the one reader of theme_json.look. Its visitor gate is
// resolveLook(themeJson, pageId, plan) / resolveLookOption(key, saved, plan);
// its owner lock is isLookOptionLocked, re-exported here beside the other
// owner-side predicates so usePlanLock binds every lock from this one module.
// Same conventions: a null plan is Free, and nothing saved is ever rewritten.
export { isLookOptionLocked } from '@/lib/page-look';
