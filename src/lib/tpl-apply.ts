// TPL.2 — Preset apply engine.
//
// Writes a TplPreset onto a page as ONE designed unit: theme + block
// composition + seeded demo content + block styles. Snapshot-guarded — an auto
// safety-net is captured FIRST, and a capture failure aborts the whole apply so
// the page is never mutated without an undo point.
//
// This module is the ENGINE ONLY (TPL.2): no UI references it yet. TPL.3 wires
// the gallery and supplies `modeId` via the FIX.P2 race-safe resolution. Until
// then the app's runtime behavior is unchanged.
//
// The step semantics here are REPLICATED (not reinvented) from the app's three
// existing surfaces, so an applied preset behaves exactly like the hand-paths:
//   • theme merge         → TemplateGallery.applyTemplate (BUG.THEME.1 ruling:
//                           visual theme only; merge over existing raw
//                           theme_json; pageStyle stripped from the incoming
//                           payload so a preset can never flip hero<->full_bleed).
//   • composition replace → ProfileDashboard.applyPreset (preserve the header
//                           social blocks; delete removable items then blocks;
//                           insert the new set at order_index i from 0).
//   • item seeding        → OnboardingFlow.prefillBlockContent (batch-insert
//                           block_items linked to the freshly-inserted blocks).
//   • block styles        → TemplateGallery.applyTemplate applyBlockStyles path
//                           (the "JSON-in-title" surface: primary_cta / links
//                           blocks store `{ ...cfg, style }` in their `title`
//                           column; LinksBlock/PrimaryCtaBlock read `.style`
//                           back off it). ALWAYS on for a TPL apply.
//
// Self-flags (see brick notes):
//  • order_index — the inserted composition blocks number from 0, exactly like
//    applyPreset, so they collide numerically with the preserved header blocks
//    (social_links=0, social_icon_row=1). Harmless: header social blocks render
//    in the header region, ordered among themselves; content blocks are ordered
//    among themselves. Matching applyPreset's indexing is the ruling.
//  • block-style surface — the style write targets primary_cta / links ONLY
//    (applyTemplate's `.in('type', ['primary_cta','links'])`). It overwrites
//    those blocks' `title` with the style JSON; for those two types `title` is
//    the JSON-config store, NOT a display heading, so the composition title
//    ('Booking' / 'Links') is intentionally superseded — identical to what
//    applyTemplate does to existing primary_cta/links blocks. We source the
//    block ids from our own insert().select() (race-free) rather than re-fetching.

import type { Database, Json } from '@/integrations/supabase/types';
import { resolveTplVariant, type TplPreset } from '@/lib/tpl-presets';
import { builtInDesignTypography } from '@/lib/theme-defaults';
import { clearLook } from '@/lib/page-look';
import { PAGE_SINGLETON_TYPES } from '@/lib/default-blocks';

type BlocksInsert = Database['public']['Tables']['blocks']['Insert'];
type BlockItemsInsert = Database['public']['Tables']['block_items']['Insert'];

/** The block types whose look is driven by the "JSON-in-title" style config, and
 *  the only types applyTemplate's block-style pass touches. Header social blocks
 *  that survive a composition replace. */
const STYLEABLE_TYPES: ReadonlySet<string> = new Set(['primary_cta', 'links']);
const HEADER_TYPES: ReadonlySet<string> = new Set(['social_links', 'social_icon_row']);

/** BUG.THEME.1 preserved set — theme_json keys that are STRUCTURAL, not visual.
 *  A Layout/Style apply merges its theme over the page's existing raw theme_json,
 *  so these survive by virtue of the merge; stripping them from the INCOMING
 *  payload as well makes that guarantee total — a preset can never carry one and
 *  clobber the page's own. `pageStyle` has been fenced this way since FS.SURFACE.1c
 *  (a preset must not flip hero <-> full_bleed); DESK.STAGE.2 adds `desktopStage`
 *  (the owner's desktop stage device is a page setting, never a template's).
 *  Shared with TemplateGallery.applyTemplate so both apply paths fence identically. */
export const PRESERVED_THEME_KEYS = ['pageStyle', 'desktopStage'] as const;

/** Drop every preserved structural key from an incoming preset/template theme, and
 *  JSON-normalize it (the round-trip is what actually erases the undefined-ed keys
 *  before they reach a Supabase JSON column). Pure — unit-testable, no DB. */
// Returns `any` on purpose: the result is spread into a `theme_json` write, whose
// generated column type is `Json`. A narrower Record<string, unknown> is not
// assignable to Json and would trip TS2322 at every call site (same reason the
// theme writes elsewhere in the app stay untyped).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function stripPreservedThemeKeys<T extends object>(theme: T): any {
  const out = { ...(theme as Record<string, unknown>) };
  for (const k of PRESERVED_THEME_KEYS) delete out[k];
  return JSON.parse(JSON.stringify(out));
}

/** block_items.style_json keys that are per-item APPEARANCE overrides — the ones
 *  a Styles/Layout apply OWNS and clears so a stale look never survives the apply
 *  (TPL.3b/TPL.5 total-ownership ruling). Content keys (icon_source/icon_image/
 *  icon_color, label, url, image) are deliberately NOT here. ANIM.1 adds
 *  `animation`: it's appearance, so an applied layout clears link animations
 *  along with colors. This is the single reset list TemplateGallery drives from.
 *
 *  TL.GAL.3a — `crop` must NEVER join this list. A gallery crop is how the user
 *  framed their own photo: CONTENT, like label/url/image, not a look a template
 *  supplies. Wiping it on an apply would silently re-frame every photo on the
 *  page and there is no undo for the framing they chose. */
export const PER_ITEM_APPEARANCE_KEYS = [
  'border_color',
  'border_width',
  'bg_gradient',
  'animation',
] as const;

/** Strip the per-item appearance overrides from a links item's style_json. Pure
 *  (no DB) so it is unit-testable: returns the cleaned object (null when nothing
 *  is left) and whether any appearance key was present, letting the caller skip
 *  a needless write. The item's own bg_color/title_color columns are the
 *  caller's concern, not this function's. */
export function resetItemAppearanceStyleJson(
  styleJson: unknown,
): { next: Record<string, unknown> | null; hadAppearance: boolean } {
  if (!styleJson || typeof styleJson !== 'object' || Array.isArray(styleJson)) {
    return { next: null, hadAppearance: false };
  }
  const sj = { ...(styleJson as Record<string, unknown>) };
  const hadAppearance = PER_ITEM_APPEARANCE_KEYS.some((k) => sj[k] != null);
  for (const k of PER_ITEM_APPEARANCE_KEYS) delete sj[k];
  const next = Object.keys(sj).length > 0 ? sj : null;
  return { next, hadAppearance };
}

/** TPL.5 TASK 1: modes with an apply in flight. The composition replace is a
 *  delete-then-insert; two overlapping runs for the same mode interleave (run B
 *  reads the block set after A's delete but before A's insert) and each inserts
 *  the full composition → duplicate blocks (the two-GALERÍA field report). This
 *  module-level guard rejects a concurrent same-mode run before it captures or
 *  mutates anything. Keyed by mode so unrelated pages never block each other. */
const inFlightModes = new Set<string>();

/** Type-only module queries — erased at runtime, so importing this engine never
 *  eagerly evaluates the supabase client module (client.ts reads import.meta.env
 *  + browser globals at top level and would crash under a bare node/tsx import).
 *  Production defaults are loaded LAZILY inside the function via dynamic import;
 *  the unit test injects fakes and never reaches that path. ESM module caching
 *  makes the lazily-imported singleton identical to the app-wide one. */
type DbClient = typeof import('@/integrations/supabase/client').supabase;
type CaptureFn = typeof import('@/lib/snapshots').captureSnapshot;

export interface TplApplyOptions {
  pageId: string;
  modeId: string;              // caller resolves (TPL.3 reuses the FIX.P2 race-safe resolution)
  pageStyle: 'hero' | 'full_bleed' | 'sheet';
  preset: TplPreset;
  /** Localized auto-snapshot name; defaults English-canonical from preset.name,
   *  same pattern as restoreSnapshot's autoName. */
  autoSnapshotName?: string;
  /** The creator's app language: 'en' takes an item's English WhatsApp message. */
  language?: string;
}

/** Injectable dependencies. Defaults preserve production behavior: the app's
 *  singleton supabase client and the real captureSnapshot (which uses its own
 *  singleton by design — the client is NOT threaded into snapshots.ts). */
export interface TplApplyDeps {
  client?: DbClient;
  capture?: CaptureFn;
}

/**
 * Apply `opts.preset` to the page. Steps run in this exact order; each throws on
 * failure. Step 1 failing ABORTS the apply — we never mutate without the safety
 * net first (SNAP.1c ruling).
 */
export async function applyTplPreset(opts: TplApplyOptions, deps: TplApplyDeps = {}): Promise<void> {
  const { pageId, modeId, pageStyle, preset } = opts;

  // TPL.5 TASK 1: reject a concurrent same-mode run BEFORE any capture/mutation
  // (see inFlightModes). Guard is the first statement so it trips synchronously,
  // before the first await; cleared in `finally` so a failed apply is retryable.
  // The rejected call adds nothing to the set and enters no try block, so it can
  // never delete the in-flight run's entry.
  if (inFlightModes.has(modeId)) {
    throw new Error(`[tpl] apply already in progress for mode ${modeId}`);
  }
  inFlightModes.add(modeId);
  try {
    const client = deps.client ?? (await import('@/integrations/supabase/client')).supabase;
    const capture = deps.capture ?? (await import('@/lib/snapshots')).captureSnapshot;

    // 1) Auto safety-net FIRST — a capture failure aborts everything below.
    //    captureSnapshot rides the app singleton by design; do not thread `client`.
    await capture(pageId, opts.autoSnapshotName ?? `Before template: ${preset.name}`, 'auto');

    // 2) Resolve the effective theme + block styles for this page style (pure).
    const { theme, blockStyles } = resolveTplVariant(preset, pageStyle);

    // 3) Theme write — merge over the page's EXISTING raw theme_json so structural
    //    keys survive; strip the PRESERVED_THEME_KEYS from the incoming payload
    //    defensively (pageStyle, desktopStage). Single update. Mirrors applyTemplate.
    const { data: pageRow, error: pageErr } = await client
      .from('pages')
      .select('theme_json')
      .eq('id', pageId)
      .single();
    if (pageErr) throw pageErr;
    const existing = (pageRow?.theme_json && typeof pageRow.theme_json === 'object')
      ? (pageRow.theme_json as Record<string, unknown>)
      : {};
    // FONTS.MENU.1: the layout's font is one this page may use on any plan, and
    // the name's own font stays the creator's.
    const incoming = stripPreservedThemeKeys(theme);
    if (incoming.typography) incoming.typography = builtInDesignTypography(incoming.typography, existing.typography);
    // PREMIUM.TAB.1: a Layout is a whole designed page, so it takes a premium
    // theme's look record off with it (the block styles go with the blocks below).
    const { error: themeErr } = await client
      .from('pages')
      .update({ theme_json: clearLook({ ...existing, ...incoming }) as unknown as Json })
      .eq('id', pageId);
    if (themeErr) throw themeErr;

    // 4) Composition replace — preserve the header social blocks, delete the
    //    removable blocks' items then the blocks, insert the preset set at
    //    order_index i from 0 (matches applyPreset's indexing). Mirrors applyPreset.
    //    The removable ids come from a FRESH read inside this run, and a failed
    //    delete throws BEFORE any insert — the composition is never inserted on
    //    top of blocks that failed to delete (TPL.5 TASK 1: defensive replace).
    const { data: existingBlocks, error: exErr } = await client
      .from('blocks')
      .select('id, type')
      .eq('mode_id', modeId);
    if (exErr) throw exErr;
    const removableIds = (existingBlocks ?? [])
      // TL.EVNT.SGL: page-singleton blocks (events) are shared by both page
      // styles, so they survive a composition replace exactly like the header
      // socials — a Layout apply on one style must not destroy the other's
      // events. No shipped composition contains one (asserted by the
      // default-blocks battery), so preserving can never collide with the
      // incoming insert on the singleton index.
      .filter((b) => !HEADER_TYPES.has(b.type) && !PAGE_SINGLETON_TYPES.has(b.type))
      .map((b) => b.id);
    if (removableIds.length) {
      const { error: delItemsErr } = await client.from('block_items').delete().in('block_id', removableIds);
      if (delItemsErr) throw delItemsErr;
      const { error: delBlocksErr } = await client.from('blocks').delete().in('id', removableIds);
      if (delBlocksErr) throw delBlocksErr;
    }
    const blockInserts: BlocksInsert[] = preset.composition.map((b, i) => ({
      mode_id: modeId,
      type: b.type,
      title: b.title,
      is_enabled: true,
      order_index: i,
    }));
    const { data: inserted, error: insErr } = await client
      .from('blocks')
      .insert(blockInserts)
      .select('id, type, order_index, title');
    if (insErr) throw insErr;

    // 5) Item seeding — link each preset block's items to the block just inserted
    //    at the same order_index, batch-insert every TplItemSeed. Blocks with no
    //    items are skipped. Mirrors OnboardingFlow.prefillBlockContent.
    const idByOrder = new Map<number, string>();
    for (const b of inserted ?? []) idByOrder.set(b.order_index, b.id);
    const itemInserts: BlockItemsInsert[] = [];
    preset.composition.forEach((block, i) => {
      const blockId = idByOrder.get(i);
      if (!blockId || !block.items?.length) return;
      block.items.forEach((it, idx) => {
        itemInserts.push({
          block_id: blockId,
          label: it.label,
          url: (opts.language === 'en' && it.url_en) || (it.url ?? ''),
          order_index: idx,
          ...(it.subtitle !== undefined ? { subtitle: it.subtitle } : {}),
          ...(it.badge !== undefined ? { badge: it.badge } : {}),
          ...(it.cta_label !== undefined ? { cta_label: it.cta_label } : {}),
          ...(it.image_url ? { image_url: it.image_url } : {}),
        });
      });
    });
    if (itemInserts.length) {
      const { error: itemErr } = await client.from('block_items').insert(itemInserts);
      if (itemErr) throw itemErr;
    }

    // 6) Block styles — ALWAYS on for a TPL apply (composition + style are one
    //    designed unit). Replicates applyTemplate's applyBlockStyles write: merge
    //    `{ ...existingConfig, style }` into the block's `title` (JSON-in-title),
    //    for primary_cta / links only. Sourced from our own inserted rows.
    for (const b of inserted ?? []) {
      if (!STYLEABLE_TYPES.has(b.type)) continue;
      let existingConfig: Record<string, unknown> = {};
      try {
        const parsed = JSON.parse(b.title || '{}');
        if (parsed && typeof parsed === 'object') existingConfig = parsed as Record<string, unknown>;
      } catch {
        existingConfig = {};
      }
      const { error: styleErr } = await client
        .from('blocks')
        .update({ title: JSON.stringify({ ...existingConfig, style: blockStyles }) })
        .eq('id', b.id);
      if (styleErr) throw styleErr;
    }
  } finally {
    inFlightModes.delete(modeId);
  }
}
