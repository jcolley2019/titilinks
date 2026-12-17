// TL.ONB.STAGE.2 — the desktop onboarding phone preview for steps 1-3, which
// run BEFORE pages.insert. Pure; feeds EditableProfileView an in-memory page +
// blocks that match what step 3 will create. Preview only: nothing here writes.
//
// buildOnboardingTheme is the SINGLE source of the theme literal: OnboardingFlow's
// two write sites (update-existing and insert-new) call it, and the preview reads
// it, so what the phone shows and what the DB gets can never drift.
import { BLOCK_PRESETS } from './block-presets';
import { pictureFitSourceAspect } from './picture-fit';
import { writeHeroEnhance, type HeroEnhance } from './hero-enhance';
import type { OnboardingState } from '@/components/onboarding/useOnboardingWizard';
import type { BlockWithItems } from '@/components/blocks/types';
import type { ThemeTypography } from '@/lib/theme-defaults';
import type { Json, Tables } from '@/integrations/supabase/types';

/** The in-memory page's id / mode id. Never a real row — nothing queries by it. */
export const PREVIEW_PAGE_ID = 'onboarding-preview';

/**
 * The theme literal step 3 writes, lifted verbatim from OnboardingFlow.
 *
 * Map the Vibe choice into the theme background. A gradient goes into
 * gradient_css with type:'gradient'; solid_color always keeps a real hex
 * (the gradient's top color) so the hero photo's fade-out stays valid —
 * a gradient string in solid_color produced an invalid nested gradient
 * and silently killed the hero fade.
 */
export function buildOnboardingTheme(state: OnboardingState) {
  const isGradient = state.backgroundType === 'gradient';
  const backgroundJson = {
    type: isGradient ? ('gradient' as const) : ('solid' as const),
    solid_color: isGradient ? state.gradientStart : (state.backgroundColor || '#0e0c09'),
    gradient_css: isGradient ? `linear-gradient(135deg, ${state.gradientStart}, ${state.gradientEnd})` : '',
    image_url: '',
    overlay_color: '#000000',
    overlay_opacity: 0.5,
    source: null,
  };

  // Auto-contrast: dark name/text on light backgrounds, white on dark, so a
  // light Vibe color never makes the name invisible. Gradients average their
  // two stops.
  const lum = (hex: string): number => {
    const m = (hex || '').replace('#', '');
    if (m.length < 6) return 0;
    const r = parseInt(m.slice(0, 2), 16);
    const g = parseInt(m.slice(2, 4), 16);
    const b = parseInt(m.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return 0;
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  };
  const bgLum = isGradient ? (lum(state.gradientStart) + lum(state.gradientEnd)) / 2 : lum(state.backgroundColor);
  const textColor = bgLum > 0.6 ? '#0e0c09' : '#ffffff';

  // Full-bleed archetype default: outline buttons with a soft
  // translucent white fill (theme.buttons keys LinkButton honors).
  // Users refine in the editor. Hero pages write none.
  const fbButtons = state.pageStyle === 'full_bleed' ? {
    variant: 'glass',
    shape: state.buttonShape,
    background_opacity: 0.35,
    fill_color: '#FFFFFF',
    text_color: '#FFFFFF',
    border_enabled: true,
    border_color: '#FFFFFF',
  } : null;

  // HERO.FIT.3 — a photo cropped in onboarding carries its framed window, in
  // the same hero config the editor's Apply Crop writes: Fill, centred, the
  // window over the display copy, and the window over the kept original only
  // when that original really uploaded (it is what reopens the cropper). With
  // no usable window the theme is exactly what it always was.
  const usable = (win: unknown): win is { [key: string]: Json } => pictureFitSourceAspect(win) != null;
  const windowConfig = usable(state.avatarWindow) ? {
    fit: 'fill' as const,
    posX: 50,
    posY: 50,
    window: state.avatarWindow,
    ...(state.avatarOriginalUrl && usable(state.avatarWindowSource) ? { windowSource: state.avatarWindowSource } : {}),
  } : null;
  // PHOTO.POLISH.2 — a display copy baked with Auto enhance carries the value
  // beside the window, written the one way it is written anywhere
  // (writeHeroEnhance). An uncropped, enhanced photo gets a hero config that
  // holds that key alone. With no enhancement the config is the window's, key
  // for key, and with neither there is no hero config at all.
  const enhanced = writeHeroEnhance(windowConfig, state.avatarEnhance as HeroEnhance | null | undefined) as { [key: string]: Json };
  const heroConfig = Object.keys(enhanced).length > 0 ? enhanced : null;

  return {
    background: backgroundJson,
    ...(fbButtons ? { buttons: fbButtons } : {}),
    buttonStyle: state.buttonStyle,
    typography: { font: state.fontChoice as ThemeTypography['font'], text_color: textColor },
    pageStyle: state.pageStyle,
    linkLayout: state.linkLayout,
    linkCount: state.linkCount,
    ...(heroConfig ? { heroConfig } : {}),
  };
}

/**
 * The page row step 3 will insert, as an in-memory object the preview can render.
 *
 * `placeholders` fills the phone on step 1, before the user has typed anything:
 * without it the hero renders a bare "@". They are preview-only — nothing here
 * is ever written, so a page still inserts the user's own (empty) values.
 */
export function buildPreviewPage(
  state: OnboardingState,
  userId: string,
  placeholders?: { name: string; handle: string },
): Tables<'pages'> {
  return {
    id: PREVIEW_PAGE_ID,
    user_id: userId,
    handle: state.username.trim().toLowerCase() || placeholders?.handle || '',
    display_name: state.displayName || placeholders?.name || null,
    avatar_url: state.avatarPreview,
    avatar_original_url: state.avatarOriginalUrl,
    bio: null,
    theme_json: buildOnboardingTheme(state),
    goal_primary_offer_item_id: null,
    goal_secondary_item_id: null,
    created_at: '',
    updated_at: '',
  };
}

type PreviewItemSeed = {
  label: string;
  url: string;
  subtitle?: string;
  badge?: string;
  size?: string;
};

function previewItem(
  blockId: string,
  itemId: string,
  orderIndex: number,
  seed: PreviewItemSeed,
): BlockWithItems['items'][number] {
  return {
    id: itemId,
    block_id: blockId,
    label: seed.label,
    url: seed.url,
    subtitle: seed.subtitle ?? null,
    badge: seed.badge ?? null,
    size: seed.size ?? null,
    order_index: orderIndex,
    archived_at: null,
    bg_color: null,
    compare_at_price: null,
    created_at: '',
    cta_label: null,
    currency: null,
    ends_at: null,
    image_url: null,
    is_adult: null,
    price: null,
    starts_at: null,
    style_json: null,
    title_color: null,
    updated_at: '',
  };
}

function previewBlock(
  type: Tables<'blocks'>['type'],
  title: string,
  orderIndex: number,
  seeds: PreviewItemSeed[],
): BlockWithItems {
  const id = `onb-${type}`;
  return {
    id,
    mode_id: PREVIEW_PAGE_ID,
    type,
    title,
    is_enabled: true,
    order_index: orderIndex,
    created_at: '',
    updated_at: '',
    items: seeds.map((seed, i) => previewItem(id, `${id}-${i}`, i, seed)),
  };
}

/**
 * EDITOR.LINK.1c — the url a ticked-but-unlinked platform carries in the
 * preview. Non-empty, so EditableProfileView's non-edit path keeps the row; not
 * an absolute URL, so safeHref returns undefined and the icon renders as the
 * decorative span (same circle and glyph, no link). Never written to the DB:
 * step 4 still writes url ''.
 */
export const PREVIEW_PICK_URL = '#';

/** The label comparison handleStep4Next uses. */
const normLabel = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

/**
 * EDITOR.LINK.1c — the sign-up phone shows the platforms the user has ticked.
 *
 * Returns a copy of `blocks` in which the FIRST social_links block's items are
 *   1. its own rows in order: a linked row unchanged; an empty-url row kept
 *      (with PREVIEW_PICK_URL) only if its label is ticked, otherwise dropped;
 *   2. then one preview item per ticked platform with no row of that label, in
 *      tick order — the order handleStep4Next inserts them.
 * Pure: the input is not mutated. No social_links block → `blocks` unchanged.
 */
export function withPickedPlatforms(blocks: BlockWithItems[], picks: string[]): BlockWithItems[] {
  const at = blocks.findIndex((b) => b.type === 'social_links');
  if (at === -1) return blocks;
  const block = blocks[at];
  const ticked = new Set(picks.map(normLabel));

  const own: BlockWithItems['items'] = [];
  for (const item of block.items) {
    if ((item.url ?? '').trim()) own.push(item);
    else if (ticked.has(normLabel(item.label))) own.push({ ...item, url: PREVIEW_PICK_URL });
  }

  const present = new Set(block.items.map((i) => normLabel(i.label)));
  let next = block.items.reduce((m, i) => Math.max(m, i.order_index + 1), 0);
  const added: BlockWithItems['items'] = [];
  for (const platform of picks) {
    const key = normLabel(platform);
    if (!key || present.has(key)) continue;
    present.add(key);
    added.push(previewItem(block.id, `${block.id}-pick-${key}`, next++, { label: platform, url: PREVIEW_PICK_URL }));
  }

  const copy = blocks.slice();
  copy[at] = { ...block, items: [...own, ...added] };
  return copy;
}

/**
 * The blocks step 3 will create: the social_links header block, the picked
 * preset's blocks, then email_subscribe + social_icon_row — with exactly the
 * placeholder items prefillBlockContent seeds. The literals below are the same
 * strings that function inserts; scripts/onb-preview.test.mjs re-reads
 * OnboardingFlow.tsx and fails if either side drifts.
 */
export function buildPreviewBlocks(state: OnboardingState): BlockWithItems[] {
  const preset = BLOCK_PRESETS.find((p) => p.key === state.selectedPreset) ?? BLOCK_PRESETS[0];
  // links — full-bleed pages carry the onboarding size choice
  const linkSize = state.pageStyle === 'full_bleed' ? state.buttonSize : undefined;

  const seedsFor = (type: string): PreviewItemSeed[] => {
    if (type === 'primary_cta') {
      return [{
        label: 'Shop My Collection',
        url: 'https://example.com/shop',
        subtitle: 'New arrivals every week',
        badge: 'NEW',
      }];
    }
    if (type === 'links') {
      return [
        { label: 'My Website', url: 'https://example.com', subtitle: 'Check out my website', size: linkSize },
        { label: 'Latest Blog Post', url: 'https://example.com/blog', subtitle: 'Read my latest content', size: linkSize },
        { label: 'Work With Me', url: 'https://example.com/contact', subtitle: 'Collaborations & partnerships', badge: 'OPEN', size: linkSize },
      ];
    }
    if (type === 'product_cards') {
      return [
        { label: 'Product One', url: 'https://example.com/product-1', subtitle: 'Your best seller', badge: 'SALE' },
        { label: 'Product Two', url: 'https://example.com/product-2', subtitle: 'New arrival' },
        { label: 'Product Three', url: 'https://example.com/product-3', subtitle: 'Fan favorite' },
      ];
    }
    return [];
  };

  // ONB.7g: social platforms are never seeded — the icon row shows only what
  // the user picks in the Links step. Step 4 writes those picks with an empty
  // url; the preview gives them PREVIEW_PICK_URL (withPickedPlatforms, below)
  // so the visitor-mode phone draws their icons.
  const social = previewBlock('social_links', 'Social Links', 0, []);

  const presetBlocks = preset.blocks.map((b, i) => previewBlock(b.type, b.title, i + 1, seedsFor(b.type)));

  const tail = presetBlocks.length + 1;
  const emailSubscribe = previewBlock('email_subscribe', 'Email Subscribe', tail, [{
    label: 'Stay up to date',
    url: '#',
    subtitle: 'Thanks for subscribing!',
    badge: JSON.stringify({
      title: 'Stay up to date',
      placeholder: 'your@email.com',
      button_label: 'Subscribe',
      success_message: 'Thanks for subscribing!',
      redirect_url: '',
      collect_name: false,
      name_placeholder: 'Your name',
    }),
  }]);

  // ONB.7g-b: the social_icon_row block is created EMPTY — icons come only
  // from the user's step-4 picks, never from seeded placeholders.
  const socialIconRow = previewBlock('social_icon_row', 'Social Icons', tail + 1, []);

  return withPickedPlatforms(
    [social, ...presetBlocks, emailSubscribe, socialIconRow],
    state.selectedSocialPlatforms,
  );
}
