import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Plus,
  Heart,
  Link as LinkIcon,
  MousePointer,
  Type,
  Palette,
  Video,
  Youtube,
  ShoppingBag,
  Download,
  Lock,
  Calendar,
  FileText,
  BarChart2,
  LayoutGrid,
  Image as ImageIcon,
  User,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ListChecks,
  Files,
  GalleryHorizontalEnd,
  History,
  Sparkles,
  Camera,
  MonitorSmartphone,
  Brush,
  CaseSensitive,
  Check,
  Loader2,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { randomUUID } from '@/lib/utils';
import { HeroVideo } from '@/components/EditableProfileView';
import { useAuth } from '@/hooks/useAuth';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useProUpsell } from '@/hooks/useProUpsell';
import type { BooleanFeature } from '@/lib/entitlements';
import { isBandPage, pinsPhotoStyle, resolveEffectivePageStyle, resolveHeroConfig } from '@/lib/surface';
import { canonicalHeroAspect, canonicalFullBleedAspect } from '@/lib/device-presets';
// FIX.MEDIA.1: the panel preview resolves through the SAME function the live
// page does, at the SAME container aspect — that equality is the contract.
import { useElementAspect, type HeroFraming } from '@/lib/hero-framing';
import type { PageId, PageStyle } from '@/lib/theme-defaults';
import { toast } from 'sonner';
import { useLanguage } from '@/hooks/useLanguage';
import { PrimaryCtaEditor } from '@/components/editors/PrimaryCtaEditor';
import { SocialLinksEditor } from '@/components/editors/SocialLinksEditor';
import { LinksEditor } from '@/components/editors/LinksEditor';
import { LinkStyleEditor } from '@/components/editors/LinkStyleEditor';
import type { LinkItem } from '@/components/editors/LinksEditor';
import type { HeaderDraft, HeaderLookDraft } from '@/lib/header-draft';
import { ROLE_TEXT_MAX, resolveLook, writeLookOptions, type ResolvedLook } from '@/lib/page-look';
import type { Json } from '@/integrations/supabase/types';
import { ProductCardsEditor } from '@/components/editors/ProductCardsEditor';
import { EmailSubscribeEditor } from '@/components/editors/EmailSubscribeEditor';
import { GalleryEditor, type GalleryDraft } from '@/components/editors/GalleryEditor';
import { CarouselEditor } from '@/components/editors/CarouselEditor';
import { EventsEditor, type EventsDraft } from '@/components/editors/EventsEditor';
import { BioEditor } from '@/components/editors/BioEditor';
import { FeaturedMediaEditor } from '@/components/editors/FeaturedMediaEditor';
import { VideoFeedEditor } from '@/components/editors/VideoFeedEditor';
import { HeroCardEditor } from '@/components/editors/HeroCardEditor';
import { SocialIconRowEditor } from '@/components/editors/SocialIconRowEditor';
import { ContentSectionEditor } from '@/components/editors/ContentSectionEditor';
import { TextBlockEditor } from '@/components/editors/TextBlockEditor';
import { writeBusinessHours, type BusinessHours } from '@/lib/business-hours';
import { TextBlocksPanel } from '@/components/editors/TextBlocksPanel';
import { TrackingPixelsEditor } from '@/components/editors/TrackingPixelsEditor';
import { SnapshotsEditor } from '@/components/editors/SnapshotsEditor';
import { DesktopViewEditor } from '@/components/editors/DesktopViewEditor';
import { FontsEditor } from '@/components/editors/FontsEditor';
import { BrandKitEditor } from '@/components/editors/BrandKitEditor';
import { DesignEditor } from '@/components/editors/DesignEditor';
import { TemplateGallery, type GalleryTab } from '@/components/editors/TemplateGallery';
import { PremiumThemeScreen } from '@/components/editors/PremiumTheme';
import { premiumThemeById, type PremiumChoice } from '@/lib/premium-themes';
import { PageSetupWizard, type WizardResume } from '@/components/editors/PageSetupWizard';
import type { ChecklistRoute } from '@/lib/ais-checklist';
import type { BlockWithItems } from '@/components/blocks/types';
import { BLOCK_PRESETS, DEFAULT_PRESET_KEY } from '@/lib/block-presets';
import { captureSnapshot } from '@/lib/snapshots';
import { PAGE_SINGLETON_TYPES } from '@/lib/default-blocks';
import { resolveNameFontFamily } from '@/lib/fonts';
import { validateHandle } from '@/lib/handle-rules';
import { suggestHandles } from '@/lib/handle-suggest';
// TL.SECT.2 — the Sections rail borrows TextBlocksPanel's row furniture (the
// same Switch, the same text-block label derivation) rather than inventing a
// second toggle control.
import { Switch } from '@/components/ui/switch';
import { InlineColorPicker } from '@/components/ui/color-picker';
import { parseTextConfig } from '@/lib/text-block-config';
import { usePlanLock } from '@/hooks/usePlanLock';
import { PlanLockTag } from '@/components/PlanLock';

export interface EditingBlockTarget {
  id: string;
  type: string;
  title: string;
  // G2 single-item entry (links only). When set, the LinksEditor opens straight
  // into the detail panel for that item (directItemId) or a blank new item
  // (directNew) instead of the list.
  directItemId?: string | null;
  directNew?: boolean;
}

interface ProfileDashboardProps {
  open: boolean;
  onClose: () => void;
  pageId: string;
  modeId: string | null;
  onBlockEdit: (blockId: string) => void;
  onRefresh: () => void;
  /** TL.SECT.2 — the editing page's blocks, in canvas order, as the Editor
   *  holds them. The Sections rail renders from this rather than fetching its
   *  own copy, so rail state and preview state can never disagree. */
  blocks: BlockWithItems[];
  /** TL.SECT.2 — the ONE enable/disable path (Editor's handleBlockToggle):
   *  instant persist, optimistic state, top-placement + toast on enable.
   *  Resolves true when the write landed, false when it was rolled back. */
  onBlockToggle: (blockId: string, enabled: boolean) => Promise<boolean>;
  /** TL.SECT.4 — which block this panel currently has an editor open on, or
   *  null. The preview keeps such a block visible even when it is disabled
   *  (the TL.SECT.1 exemption), so a hidden block can actually be edited: the
   *  rail is the only door to one, and a hidden block has no canvas card for
   *  `editingBlock` to come from. */
  onEditingBlockChange?: (blockId: string | null) => void;
  /** Active editing page (page1 = Page 1, page2 = Page 2). Drives which page's
   *  hero config the dashboard reads/writes, and the Pages config view. */
  selectedMode?: 'page1' | 'page2';
  /** Switches which page is being edited, from the Pages config view. */
  onSelectedModeChange?: (mode: 'page1' | 'page2') => void;
  /**
   * When set together with `open`, the panel skips the section-list view and
   * opens directly into the editor for this block. Pressing back closes the
   * whole panel rather than falling back to the section list — the user came
   * from tapping a live block, not from the add-content menu.
   */
  editingBlock?: EditingBlockTarget | null;
  /** When set with `open`, the panel opens directly into the Video Profile menu
   *  (driven by the hero video pencil). */
  openVideoProfile?: boolean;
  /** NAME.MOVE.1 — a counter: each increment, with `open`, opens the Name &
   *  Handle hub (a tap on the moved name on the canvas). */
  openNameHubRequest?: number;
  /** FIX.MEDIA.1 — live hero-video framing, reported while a slider is being
   *  dragged so the page preview moves with it instead of waiting on the
   *  debounced save. Null when the Video Profile panel is closed. */
  onVideoPosDraft?: (framing: HeroFraming | null) => void;
  /** Live-mirror channel (L2): forwarded to LinksEditor so the in-progress
   *  draft reaches the preview before Save. */
  onDraftChange?: (item: LinkItem | null) => void;
  /** Live-mirror channel (L3): forwarded to Text/Bio editors so the in-progress
   *  block.title config reaches the preview before Save. */
  onTitleDraftChange?: (title: string | null) => void;
  /** Live-mirror channel (L4): the Name & Handle hub's in-progress header edits,
   *  merged as a patch so each tab publishes only the fields it owns. Null clears. */
  onHeaderDraftChange?: (patch: HeaderDraft | null) => void;
  /** Live-mirror channel (L6): forwarded to GalleryEditor so its whole staged
   *  state — config, adds, removes, crops, order — reaches the preview before Save. */
  onGalleryDraftChange?: (draft: GalleryDraft | null) => void;
  /** Live-mirror channel (TL.EVNT.3b): forwarded to EventsEditor so its whole
   *  staged event list — text, dates, flags, staged posters and framing —
   *  reaches the preview before Save. */
  onEventsDraftChange?: (draft: EventsDraft | null) => void;
  // LIVE.THEME.1 (L5): pass-through for the theme editor's draft stream.
  // Typed unknown to match this component's themeJson convention.
  onThemeDraftChange?: (draft: unknown) => void;
  /** PREMIUM.TAB.1 — "Preview" on a premium theme's screen: the caller shows
   *  this theme and example on the creator's own page (a try-on, nothing
   *  saved). The panel closes itself right after. */
  onPremiumPreview?: (choice: PremiumChoice) => void;
  /** PREMIUM.TAB.1 — set by the caller when a try-on's Back reopens the panel:
   *  it opens on that theme's screen with that example selected, then reports
   *  it handled so opening the panel any other way lands on its home list. */
  premiumResume?: PremiumChoice | null;
  onPremiumResumeHandled?: () => void;
  themeJson: unknown;
  displayName?: string;
  /** TL.HANDLE.2 — the page's current handle, seeds the hub's Username field. */
  handle?: string;
  bio?: string;
  avatarUrl?: string;
}

// Name & Handle hub tabs. They write the same theme_json keys the rest of
// the app already reads (typography.text_effect,
// headerConfig.name*/handle*) plus the pages.display_name column; TP.F4's
// Layout tab and handle rows write theme_json.look through writeLookOptions.
type TypoTab = 'name' | 'layout' | 'color' | 'effects';

// TP.F4 — the look options the hub edits. Seeded from the saved look
// (resolveLook, no plan = what is saved). NAME.MOVE.1 adds the moved name: its
// placement, its height on the photo and its size — Pro, like nameAlign 'right'.
type HubArrangement = Required<HeaderLookDraft>;
const arrangementOf = (look: ResolvedLook): HubArrangement => ({
  nameAlign: look.nameAlign,
  showHandle: look.showHandle,
  handlePosition: look.handlePosition,
  saveContact: look.saveContact,
  namePlacement: look.namePlacement,
  nameY: look.nameY,
  nameScale: look.nameScale,
  roleText: look.roleText,
});

// Everything the hub owns, as one snapshot. Seeded when the hub opens; the live
// drafts are compared against it for the dirty flag and restored from it on Cancel.
type HubSeed = {
  displayName: string;
  // TL.HANDLE.2 — pages.handle; saved through the change_handle RPC.
  handle: string;
  nameSize: number;
  handleSize: number;
  nameColor: string;
  handleColor: string;
  textEffect: NonNullable<HeaderDraft['textEffect']>;
  // HDR.SPACE.2 — the three header gaps, px (headerConfig.spacing).
  spacingNameHandle: number;
  spacingHandleIcons: number;
  spacingIconsContent: number;
  arrangement: HubArrangement;
};

const TYPO_TABS: { key: TypoTab; labelKey: string }[] = [
  { key: 'name', labelKey: 'typoHub.tabName' },
  { key: 'layout', labelKey: 'typoHub.tabLayout' },
  { key: 'color', labelKey: 'typoHub.tabColor' },
  { key: 'effects', labelKey: 'typoHub.tabEffects' },
];

// The hub's chip (the Effects tab's Style / outline chips), for TP.F4's rows.
const hubChipClass = (active: boolean) =>
  `rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition-all ${active ? 'border-[#C9A55C] bg-black/30 text-white' : 'border-white/10 text-white/60 hover:border-white/25'}`;

// COLOR.PICK.1 — the Color tab's shared picker edits #rrggbb only. handleColor
// defaults to the 8-digit '#ffffff99': the picker is shown its first seven
// characters and every pick or quick colour puts the draft's alpha suffix back.
const swatchHex = (v: string) => (/^#[0-9a-f]{6}/i.test(v) ? v.slice(0, 7) : '#ffffff');
const alphaSuffix = (v: string) => /^#[0-9a-f]{6}([0-9a-f]{2})$/i.exec(v)?.[1] ?? '';
// The hex box reports '#rgb' as well as '#rrggbb'; drafts always hold six digits.
const sixDigitHex = (c: string) => {
  const h = c.replace('#', '').toLowerCase();
  return `#${h.length === 3 ? h.replace(/./g, (d) => d + d) : h}`;
};
// The Color tab's quick colours: the Effects tab's outline colours.
const QUICK_COLOURS = [['Black', '#000000'], ['White', '#ffffff'], ['Gold', '#c9a55c']] as const;

/**
 * TL.BLOCK.1 — pick which of several same-type blocks the editor should open.
 * `ids` arrives OLDEST FIRST, and the reduce below only moves the winner on a
 * strictly greater item count, so ties resolve to the oldest row — the one the
 * page has been rendering all along. A failed item read degrades to that same
 * oldest row rather than to an error, because the caller's whole job here is to
 * get a panel open.
 */
async function pickPopulatedBlock(ids: string[]): Promise<string> {
  const { data, error } = await supabase
    .from('block_items')
    .select('block_id')
    .in('block_id', ids);
  if (error || !data) return ids[0];

  const counts = new Map<string, number>();
  for (const row of data) counts.set(row.block_id, (counts.get(row.block_id) ?? 0) + 1);
  return ids.reduce((best, id) => ((counts.get(id) ?? 0) > (counts.get(best) ?? 0) ? id : best), ids[0]);
}

/**
 * TL.SECT.2 — block type → rail glyph. The catalog rows below are the source of
 * these choices (a gallery is an image, events are a calendar), so the rail and
 * the add menu name the same thing with the same icon. The three types with no
 * catalog row (featured_media, hero_card, content_section) are legacy shapes a
 * page can still hold; they get a sensible glyph rather than a blank tile.
 *
 * Header socials are deliberately absent: they are excluded from the rail
 * entirely (see `railBlocks`), the same exclusion EditableProfileView applies
 * to the canvas — their home is the Manage Platforms editor.
 */
const SECTION_ICONS: Partial<Record<BlockWithItems['type'], React.ReactNode>> = {
  primary_cta: <MousePointer className="h-4 w-4 text-white/70" />,
  links: <LinkIcon className="h-4 w-4 text-white/70" />,
  product_cards: <ShoppingBag className="h-4 w-4 text-white/70" />,
  featured_media: <Video className="h-4 w-4 text-white/70" />,
  hero_card: <LayoutGrid className="h-4 w-4 text-white/70" />,
  email_subscribe: <FileText className="h-4 w-4 text-white/70" />,
  content_section: <FileText className="h-4 w-4 text-white/70" />,
  gallery: <ImageIcon className="h-4 w-4 text-white/70" />,
  bio: <User className="h-4 w-4 text-white/70" />,
  video_feed: <Youtube className="h-4 w-4 text-white/70" />,
  text: <Type className="h-4 w-4 text-white/70" />,
  carousel: <GalleryHorizontalEnd className="h-4 w-4 text-white/70" />,
  events: <Calendar className="h-4 w-4 text-white/70" />,
};

interface DashboardRow {
  icon: React.ReactNode;
  titleKey: string;
  subtitleKey: string;
  blockType: BlockWithItems['type'] | null;
  toastKey?: string;
  /** Pro/Business-only row, naming the entitlement that unlocks it (e.g.
   *  'carousel', 'trackingPixels', 'emailSubscribe'). Data-driven so
   *  `rowUnlocked` and the tap-gate read one source of truth instead of
   *  guessing from `titleKey` (PRICE.TRUTH.1). */
  proFeature?: BooleanFeature;
}

interface DashboardSection {
  labelKey: string;
  rows: DashboardRow[];
}

// Ordering principle (MENU.4): most-commonly-used first, both within a group
// and across groups. My Links leads because it is what people open the
// dashboard to do; the commerce stubs trail because they are not built yet.
const sections: DashboardSection[] = [
  {
    labelKey: 'dashboard.myLinks',
    rows: [
      {
        // AIS.0: guided setup leads the group — it is the fastest path from an
        // empty page to a live one, so it sits above the manual block rows.
        icon: <Sparkles className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.pageSetup',
        subtitleKey: 'dashboard.pageSetupDesc',
        blockType: null,
      },
      {
        icon: <Heart className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.managePlatforms',
        subtitleKey: 'dashboard.managePlatformsDesc',
        blockType: 'social_links',
      },
      {
        icon: <LinkIcon className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.featuredLinks',
        subtitleKey: 'dashboard.featuredLinksDesc',
        blockType: 'links',
      },
      {
        icon: <User className="h-6 w-6 text-white" />,
        titleKey: 'blocks.bio.title',
        subtitleKey: 'blocks.bio.subtitle',
        blockType: 'bio',
      },
      {
        icon: <ImageIcon className="h-6 w-6 text-white" />,
        titleKey: 'blocks.gallery.title',
        subtitleKey: 'blocks.gallery.subtitle',
        blockType: 'gallery',
      },
      {
        icon: <Type className="h-6 w-6 text-white" />,
        titleKey: 'blocks.text.title',
        subtitleKey: 'blocks.text.subtitle',
        blockType: 'text',
      },
      {
        icon: <MousePointer className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.primaryCta',
        subtitleKey: 'dashboard.primaryCtaDesc',
        blockType: 'primary_cta',
      },
      {
        icon: <GalleryHorizontalEnd className="h-6 w-6 text-white" />,
        titleKey: 'blocks.carousel.title',
        subtitleKey: 'blocks.carousel.subtitle',
        blockType: 'carousel',
        proFeature: 'carousel',
      },
      {
        icon: <Youtube className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.videoFeeds',
        subtitleKey: 'dashboard.videoFeedsDesc',
        blockType: 'video_feed',
      },
      {
        icon: <Calendar className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.createEvent',
        subtitleKey: 'dashboard.createEventDesc',
        // TL.EVNT — resolves/creates the events block and opens EventsEditor
        // (Stage 2), which owns the full list including ended events.
        blockType: 'events',
      },
      {
        icon: <FileText className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.createForm',
        subtitleKey: 'dashboard.createFormDesc',
        blockType: 'email_subscribe',
        proFeature: 'emailSubscribe',
      },
    ],
  },
  {
    labelKey: 'dashboard.style',
    rows: [
      {
        icon: <Files className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.pages',
        subtitleKey: 'dashboard.pagesDesc',
        blockType: null,
      },
      {
        // The toastKey is load-bearing: handleRowTap routes this row to the
        // design panel by matching it, not by titleKey. It is not a toast.
        icon: <Palette className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.profileCustomization',
        subtitleKey: 'dashboard.profileCustomizationDesc',
        blockType: null,
        toastKey: 'dashboard.openDesignTab',
      },
      {
        // Sits under Profile Customization pending NHC.2, which folds it in.
        icon: <Type className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.nameEffects',
        subtitleKey: 'dashboard.nameEffectsDesc',
        blockType: null,
      },
      {
        // FONTS.MENU.1: the name's font and the page's font, in one place.
        icon: <CaseSensitive className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.fonts',
        subtitleKey: 'dashboard.fontsDesc',
        blockType: null,
      },
      {
        // BRAND.2: brand colors + fonts, saved once, applied to the current
        // page in one snapshot-guarded tap. Not pro-gated at the row — the
        // PRO gate lives on font UPLOADING (BRAND.1), not on the kit.
        icon: <Brush className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.brandKit',
        subtitleKey: 'dashboard.brandKitDesc',
        blockType: null,
      },
      {
        // Routed to the gallery panel by titleKey in handleRowTap; carries no
        // toastKey (a dead 'dashboard.openDesignTab' key was removed in TEXT.1 —
        // it never fired, the titleKey branch shadows it).
        icon: <LayoutGrid className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.templateGallery',
        subtitleKey: 'dashboard.templateGalleryDesc',
        blockType: null,
      },
      {
        icon: <Video className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.videoProfile',
        subtitleKey: 'dashboard.videoProfileDesc',
        blockType: null,
      },
      {
        // DESK.STAGE.2: which phone the desktop stage renders the live page in.
        // A look setting, so it lives in Style, low in the group — most owners
        // never change it (the default is the shape everything is framed for).
        icon: <MonitorSmartphone className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.desktopView',
        subtitleKey: 'dashboard.desktopViewDesc',
        blockType: null,
      },
      {
        // SNAP.1b: named restore points for the whole look. Not pro-gated at the
        // row (Free gets 1 snapshot) — the quota is enforced inside the panel.
        icon: <History className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.snapshots',
        subtitleKey: 'dashboard.snapshotsDesc',
        blockType: null,
      },
    ],
  },
  {
    labelKey: 'dashboard.ecommerce',
    rows: [
      {
        icon: <ShoppingBag className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.newMerch',
        subtitleKey: 'dashboard.newMerchDesc',
        blockType: 'product_cards',
      },
      {
        icon: <Download className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.digitalProducts',
        subtitleKey: 'dashboard.digitalProductsDesc',
        blockType: null,
        toastKey: 'dashboard.comingSoon',
      },
      {
        icon: <Lock className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.lockedProducts',
        subtitleKey: 'dashboard.lockedProductsDesc',
        blockType: null,
        toastKey: 'dashboard.comingSoon',
      },
    ],
  },
  {
    labelKey: 'dashboard.analytics',
    rows: [
      {
        icon: <BarChart2 className="h-6 w-6 text-white" />,
        titleKey: 'dashboard.trackingPixels',
        subtitleKey: 'dashboard.trackingPixelsDesc',
        blockType: null,
        proFeature: 'trackingPixels',
      },
    ],
  },
];

export function ProfileDashboard({
  open,
  onClose,
  pageId,
  modeId,
  onBlockEdit,
  onRefresh,
  blocks,
  onBlockToggle,
  onEditingBlockChange,
  editingBlock,
  openVideoProfile,
  openNameHubRequest = 0,
  onVideoPosDraft,
  onDraftChange,
  onTitleDraftChange,
  onHeaderDraftChange,
  onThemeDraftChange,
  onPremiumPreview,
  premiumResume = null,
  onPremiumResumeHandled,
  onGalleryDraftChange,
  onEventsDraftChange,
  themeJson,
  displayName,
  handle,
  bio,
  avatarUrl,
  selectedMode,
  onSelectedModeChange,
}: ProfileDashboardProps) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const { entitlements } = useEntitlements();
  // UPGRADE.1: every Pro gate below raises the SAME toast, now carrying a
  // "See Pro" action that lands on /dashboard/upgrade.
  const showUpsell = useProUpsell();
  // TL.PLAN.ENFORCE.3: a saved Pro block the owner's plan lacks is locked —
  // the rail's row opens the upsell instead of the editor, as the canvas does.
  const planLock = usePlanLock();
  // Two pages (Page 2) is a Pro feature; Free is capped at one page.
  const canTwoPages = entitlements.maxPages >= 2;
  // PIXELS.1: tracking pixels have their own dedicated tap-gate branch below.
  const canTrackingPixels = entitlements.trackingPixels;
  // Resolve a Pro-flagged row to the entitlement that unlocks it (data-driven
  // via row.proFeature), so the list badge and the generic tap-gate read one
  // source of truth. Non-pro rows are always unlocked.
  const rowUnlocked = (row: DashboardRow): boolean =>
    !row.proFeature || entitlements[row.proFeature];
  const videoInputRef = useRef<HTMLInputElement>(null);
  const [designOpen, setDesignOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  // PREMIUM.TAB.1: a premium theme's own screen, one step inside the gallery
  // (theme + selected example), and the tab the gallery shows when Back returns
  // to it.
  const [premiumOpen, setPremiumOpen] = useState<PremiumChoice | null>(null);
  const [galleryTab, setGalleryTab] = useState<GalleryTab>('layouts');
  const premiumTheme = premiumOpen ? premiumThemeById(premiumOpen.themeId) : undefined;
  // AIS.0: the "Set up my page" guided wizard sub-panel (My Links group).
  const [pageSetupOpen, setPageSetupOpen] = useState(false);
  // AIS.0b: the wizard is a ternary branch, so routing out of it unmounts it and
  // loses its local step/answers. These two survive that round-trip — the answers
  // rebuild the success screen, the ref marks that an editor close should return
  // to the wizard rather than to the section list.
  const [wizardResume, setWizardResume] = useState<WizardResume | null>(null);
  const wizardReturnRef = useRef(false);
  const [videoProfileOpen, setVideoProfileOpen] = useState(false);
  const [nameFxOpen, setNameFxOpen] = useState(false);
  // Name & Handle hub — drafts are seeded when the hub opens (not on every
  // themeJson refresh) so a save's onRefresh can't clobber in-progress edits.
  const [typoTab, setTypoTab] = useState<TypoTab>('name');
  // COLOR.PICK.1 — which draft the Color tab's one picker colours (Name on open),
  // and the hex box's last raw report, so a half-typed '#12A' stays as typed.
  const [colorTarget, setColorTarget] = useState<'name' | 'handle'>('name');
  const [colorEcho, setColorEcho] = useState<string | null>(null);
  useEffect(() => {
    if (typoTab !== 'color') return;
    setColorTarget('name');
    setColorEcho(null);
  }, [typoTab]);
  const [nameDraft, setNameDraft] = useState('');
  // TL.HANDLE.2 — Username draft + its availability, the onboarding check.
  const [handleDraft, setHandleDraft] = useState('');
  const [handleStatus, setHandleStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [handleSuggestions, setHandleSuggestions] = useState<string[]>([]);
  const [nameSizeDraft, setNameSizeDraft] = useState(28);
  const [handleSizeDraft, setHandleSizeDraft] = useState(14);
  const [nameColorDraft, setNameColorDraft] = useState('#ffffff');
  const [handleColorDraft, setHandleColorDraft] = useState('#ffffff99');
  const [fxDraft, setFxDraft] = useState<HubSeed['textEffect']>({ type: 'none' });
  // HDR.SPACE.2 — Spacing sliders. Defaults mirror the EPV HEADER_GAP_* constants.
  const [spacingNameHandleDraft, setSpacingNameHandleDraft] = useState(-2);
  const [spacingHandleIconsDraft, setSpacingHandleIconsDraft] = useState(6);
  const [spacingIconsContentDraft, setSpacingIconsContentDraft] = useState(16);
  // TP.F4 — the arrangement (Layout tab + the handle rows on the Name tab).
  const [arrangementDraft, setArrangementDraft] = useState<HubArrangement>(() => arrangementOf(resolveLook(null, 'page1')));
  const patchArrangement = (patch: Partial<HubArrangement>) => setArrangementDraft((prev) => ({ ...prev, ...patch }));
  // The snapshot the drafts were seeded from — also the Cancel target. Null until
  // the hub has been opened once.
  const [hubSeed, setHubSeed] = useState<HubSeed | null>(null);
  const [hubSaving, setHubSaving] = useState(false);
  const [pagesOpen, setPagesOpen] = useState(false);
  // PIXELS.1: the Tracking Pixels sub-panel (Analytics group).
  const [pixelsOpen, setPixelsOpen] = useState(false);
  // SNAP.1b: the Snapshots sub-panel (Style group).
  const [snapshotsOpen, setSnapshotsOpen] = useState(false);
  // DESK.STAGE.2: the Desktop view sub-panel (Style group).
  const [desktopViewOpen, setDesktopViewOpen] = useState(false);
  // FONTS.MENU.1: the Fonts sub-panel (Style group).
  const [fontsOpen, setFontsOpen] = useState(false);
  // BRAND.2: the Brand Kit sub-panel (Style group).
  const [brandKitOpen, setBrandKitOpen] = useState(false);
  // TL.SECT.2c: the Sections rail is NOT a sub-panel — it is the first group
  // inside the Add Content list, above My Links, so the page's on/off state is
  // the first thing the panel shows with nothing to tap through. This is only
  // its fold: expanded by default, and remembered for the session (the panel's
  // contents unmount on close, this component does not).
  const [sectionsCollapsed, setSectionsCollapsed] = useState(false);
  // TEXT.1: standalone text-blocks list sub-panel. `textEditingId` is the
  // two-level nav state — null = list view, a block id = editing that block.
  const [textBlocksOpen, setTextBlocksOpen] = useState(false);
  const [textEditingId, setTextEditingId] = useState<string | null>(null);
  const [pendingPreset, setPendingPreset] = useState<string | null>(null);
  const [page1LabelDraft, setPage1LabelDraft] = useState('');
  const [page2LabelDraft, setPage2LabelDraft] = useState('');
  // Two-page config (read from theme). `heroInherit` makes Page 2 mirror Page 1's hero.
  const pagesCfg = (themeJson as any)?.pages || {};
  const pagesEnabled: boolean = pagesCfg?.enabled === true;
  const heroInherit: boolean = pagesCfg?.page2?.heroInherit === true;
  // Hero reads/writes target Page 2's own config only when editing Page 2 and not inheriting.
  const heroConfigKey = (selectedMode === 'page2' && !heroInherit) ? 'heroConfig_page2' : 'heroConfig';
  // HERO.DEFAULTS.1: this menu reads only the video-side fields, but it still
  // resolves through the one resolver so no hero read bypasses it. Writers below
  // keep spreading the RAW existingTheme — resolved values never reach a write.
  const heroPageId: PageId = (selectedMode === 'page2' && !heroInherit) ? 'page2' : 'page1';
  const heroCfg = resolveHeroConfig(themeJson, heroPageId);
  const heroVideoUrl: string = heroCfg.video || '';
  const heroAudioMode: 'silent' | 'clip' | 'voiceover' =
    heroCfg.audio === 'clip' || heroCfg.audio === 'voiceover' ? heroCfg.audio : 'silent';
  const heroPlaybackMode: 'once' | 'loop' | 'bounce' =
    heroCfg.playback === 'loop' || heroCfg.playback === 'bounce' ? heroCfg.playback : 'once';
  // Hero video position/zoom drafts — decoupled from image fit/posY. Live preview + debounced save.
  const heroVideoPos0 = heroCfg.videoPos || {};
  const [videoScale, setVideoScale] = useState<number>(typeof heroVideoPos0.scale === 'number' ? heroVideoPos0.scale : 1);
  const [videoPosX, setVideoPosX] = useState<number>(typeof heroVideoPos0.posX === 'number' ? heroVideoPos0.posX : 50);
  const [videoPosY, setVideoPosY] = useState<number>(typeof heroVideoPos0.posY === 'number' ? heroVideoPos0.posY : 50);
  const videoPosTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // FIX.MEDIA.1 — the panel preview's own frame, measured. Feeds the shared
  // resolver so this preview and the live page compute the SAME rectangle.
  const heroPreviewRef = useRef<HTMLButtonElement>(null);
  const heroPreviewAspect = useElementAspect(heroPreviewRef);
  // In-flight framing. The panel owns the truth while a slider is being dragged
  // — the saved value is 400ms behind — so both this preview and the page
  // preview under it read from here and move in real time.
  const heroVideoFramingDraft: HeroFraming = { scale: videoScale, posX: videoPosX, posY: videoPosY };
  // Publish it upward while the panel is open; withdraw on close so the page
  // goes back to rendering the saved value (and a stale drag can't linger).
  useEffect(() => {
    if (!onVideoPosDraft) return;
    onVideoPosDraft(videoProfileOpen ? { scale: videoScale, posX: videoPosX, posY: videoPosY } : null);
  }, [onVideoPosDraft, videoProfileOpen, videoScale, videoPosX, videoPosY]);
  useEffect(() => () => onVideoPosDraft?.(null), [onVideoPosDraft]);
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [activeBlockType, setActiveBlockType] = useState<string | null>(null);
  const [activeBlockTitle, setActiveBlockTitle] = useState<string>('');
  // G2 direct single-item entry (links only). Null/false => normal list view.
  const [directItemId, setDirectItemId] = useState<string | null>(null);
  const [directNew, setDirectNew] = useState<boolean>(false);
  // Which door opened the current editor. TL.SECT.5 took the BACK ARROW off
  // this — back is uniform now — so it survives for exactly one question: does
  // the editor closing ITSELF (its Cancel half, or a cancel-shaped
  // onOpenChange) also close the panel? For a preview-card door it does, which
  // is the shipped TL.GAL.6 contract spec 44 pins. Left alone deliberately: the
  // ruling named the arrow and the X, not Cancel.
  const [entryMode, setEntryMode] = useState<'add' | 'edit'>('add');
  // Set by Save so the editor's follow-up onOpenChange(false) is ignored once —
  // saving never closes the panel; the user leaves via the X / back arrow.
  const skipNextCloseRef = useRef(false);

  // When opened with an editingBlock target, jump straight to the editor.
  useEffect(() => {
    if (open && editingBlock) {
      setActiveBlockId(editingBlock.id);
      setActiveBlockType(editingBlock.type);
      setActiveBlockTitle(editingBlock.title);
      setDirectItemId(editingBlock.directItemId ?? null);
      setDirectNew(editingBlock.directNew ?? false);
      setEntryMode('edit');
    }
  }, [open, editingBlock]);

  // TL.SECT.4 — publish the open editor's block upward. Keyed on the state
  // rather than hand-called at each door, so every way IN (rail row, section
  // row, checklist route, the editingBlock mirror above) reports itself, and
  // every way OUT (back, X, an editor's own close) clears it — a signal that
  // cannot drift from the thing it describes. The panel component itself is
  // never unmounted by Editor, so there is no torn-down state to clean up.
  useEffect(() => {
    onEditingBlockChange?.(activeBlockId);
  }, [activeBlockId, onEditingBlockChange]);

  const handleClose = () => {
    setActiveBlockId(null);
    setActiveBlockType(null);
    setActiveBlockTitle('');
    setDirectItemId(null);
    setDirectNew(false);
    setEntryMode('add');
    setDesignOpen(false);
    setGalleryOpen(false);
    setPremiumOpen(null);
    setGalleryTab('layouts');
    setPageSetupOpen(false);
    setVideoProfileOpen(false);
    setNameFxOpen(false);
    setFontsOpen(false);
    setPagesOpen(false);
    setPixelsOpen(false);
    setSnapshotsOpen(false);
    setDesktopViewOpen(false);
    setTextBlocksOpen(false);
    setTextEditingId(null);
    setPendingPreset(null);
    onClose();
  };

  // PREMIUM.TAB.1: a try-on's Back reopens the panel on the theme's screen, the
  // same example selected. Before paint, so the home list never flashes.
  useLayoutEffect(() => {
    if (!open || !premiumResume) return;
    setGalleryOpen(true);
    setGalleryTab('premium');
    setPremiumOpen(premiumResume);
    onPremiumResumeHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, premiumResume]);

  const handleVideoUpload = async (file: File) => {
    if (!user) return;
    if (file.size > 50 * 1024 * 1024) {
      toast.error(t('dashboard.hero.videoTooLarge'));
      return;
    }
    toast(t('dashboard.hero.uploading'));
    try {
      const fileExt = file.name.split('.').pop() || 'mp4';
      const fileName = `${user.id}/hero-video-${randomUUID()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, file, { upsert: true });
      if (uploadError) throw uploadError;
      const { data: urlData } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);
      const existingTheme = (themeJson as any) || {};
      const existingHero = existingTheme[heroConfigKey] || {};
      const { error } = await supabase
        .from('pages')
        .update({ theme_json: { ...existingTheme, [heroConfigKey]: { ...existingHero, video: urlData.publicUrl } } })
        .eq('id', pageId);
      if (error) throw error;
      toast.success(t('dashboard.hero.videoAdded'));
      onRefresh();
    } catch (err) {
      console.error('Video upload error:', err);
      toast.error(t('dashboard.hero.uploadFailed'));
    }
  };

  const saveHeroConfig = async (patch: Record<string, unknown>) => {
    const existingTheme = (themeJson as any) || {};
    const existingHero = existingTheme[heroConfigKey] || {};
    const { error } = await supabase
      .from('pages')
      .update({ theme_json: { ...existingTheme, [heroConfigKey]: { ...existingHero, ...patch } } })
      .eq('id', pageId);
    if (error) { toast.error(t('dashboard.couldNotSave')); return; }
    onRefresh();
  };

  // Re-sync position drafts when the video changes (e.g. new upload). Gated on the URL — NOT on
  // every themeJson refresh — so a save's onRefresh can't yank a slider thumb mid-drag.
  useEffect(() => {
    const vp = ((themeJson as any)?.[heroConfigKey]?.videoPos) || {};
    setVideoScale(typeof vp.scale === 'number' ? vp.scale : 1);
    setVideoPosX(typeof vp.posX === 'number' ? vp.posX : 50);
    setVideoPosY(typeof vp.posY === 'number' ? vp.posY : 50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroVideoUrl, heroConfigKey]);

  // Persist position/zoom ~400ms after the last change (covers drag + keyboard) — one PATCH per adjustment.
  const persistVideoPos = (next: { scale: number; posX: number; posY: number }) => {
    if (videoPosTimer.current) clearTimeout(videoPosTimer.current);
    videoPosTimer.current = setTimeout(() => { saveHeroConfig({ videoPos: next }); }, 400);
  };

  // Hero video pencil → open straight into the Video Profile menu. Re-fires only when the
  // signal flips on (Editor clears it on close), so in-panel back-navigation isn't overridden.
  useEffect(() => {
    if (open && openVideoProfile) setVideoProfileOpen(true);
  }, [open, openVideoProfile]);

  // NAME.MOVE.1: a tap on the moved name on the canvas opens the Name & Handle
  // hub. A counter, handled once per increment, so reopening the panel some
  // other way does not land in the hub again.
  const nameHubHandled = useRef(0);
  useEffect(() => {
    if (!open || openNameHubRequest === nameHubHandled.current) return;
    nameHubHandled.current = openNameHubRequest;
    setFontsOpen(false);
    setNameFxOpen(true);
  }, [open, openNameHubRequest]);

  const handleVideoRemove = async () => {
    const existingTheme = (themeJson as any) || {};
    const existingHero = { ...(existingTheme[heroConfigKey] || {}) };
    delete existingHero.video;
    const { error } = await supabase
      .from('pages')
      .update({ theme_json: { ...existingTheme, [heroConfigKey]: existingHero } })
      .eq('id', pageId);
    if (error) { toast.error(t('dashboard.hero.removeFailed')); return; }
    toast.success(t('dashboard.hero.videoRemoved'));
    onRefresh();
    setVideoProfileOpen(false);
  };

  // ── Name & Handle hub ──
  // Push a seed snapshot into the live drafts. Used on open and on Cancel.
  const applyHubSeed = (s: HubSeed) => {
    setNameDraft(s.displayName);
    setHandleDraft(s.handle);
    setNameSizeDraft(s.nameSize);
    setHandleSizeDraft(s.handleSize);
    setNameColorDraft(s.nameColor);
    setHandleColorDraft(s.handleColor);
    setFxDraft(s.textEffect);
    setSpacingNameHandleDraft(s.spacingNameHandle);
    setSpacingHandleIconsDraft(s.spacingHandleIcons);
    setSpacingIconsContentDraft(s.spacingIconsContent);
    setArrangementDraft(s.arrangement);
  };

  // Seed drafts when the hub opens (avoids clobbering mid-edit). Re-seeding on
  // every open is what makes closing-with-unsaved-changes behave like Cancel.
  useEffect(() => {
    if (!nameFxOpen) return;
    const theme = (themeJson as any) || {};
    const hc = theme.headerConfig || {};
    const typo = theme.typography || {};
    const seed: HubSeed = {
      displayName: displayName || '',
      handle: handle || '',
      nameSize: typeof hc.nameSize === 'number' ? hc.nameSize : 28,
      handleSize: typeof hc.handleSize === 'number' ? hc.handleSize : 14,
      nameColor: hc.nameColor || '#ffffff',
      handleColor: hc.handleColor || '#ffffff99',
      textEffect: { type: 'none', ...(typo.text_effect || {}) },
      spacingNameHandle: typeof hc.spacing?.nameHandle === 'number' ? hc.spacing.nameHandle : -2,
      spacingHandleIcons: typeof hc.spacing?.handleIcons === 'number' ? hc.spacing.handleIcons : 6,
      spacingIconsContent: typeof hc.spacing?.iconsContent === 'number' ? hc.spacing.iconsContent : 16,
      arrangement: arrangementOf(resolveLook(themeJson, selectedMode ?? 'page1')),
    };
    setTypoTab('name');
    applyHubSeed(seed);
    setHubSeed(seed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nameFxOpen]);

  // Draft differs from the snapshot it was seeded from.
  const hubDirty = !!hubSeed && (
    nameDraft !== hubSeed.displayName ||
    handleDraft !== hubSeed.handle ||
    nameSizeDraft !== hubSeed.nameSize ||
    handleSizeDraft !== hubSeed.handleSize ||
    nameColorDraft !== hubSeed.nameColor ||
    handleColorDraft !== hubSeed.handleColor ||
    JSON.stringify(fxDraft) !== JSON.stringify(hubSeed.textEffect) ||
    spacingNameHandleDraft !== hubSeed.spacingNameHandle ||
    spacingHandleIconsDraft !== hubSeed.spacingHandleIcons ||
    spacingIconsContentDraft !== hubSeed.spacingIconsContent ||
    (Object.keys(arrangementDraft) as (keyof HubArrangement)[]).some((k) => arrangementDraft[k] !== hubSeed.arrangement[k])
  );

  // TL.HANDLE.2 — the Username field. Same rules and query as onboarding
  // (StepYourProfile): validateHandle first (format / reserved — the
  // pages_handle_rules CHECK would reject the write anyway), then a debounced
  // lookup that ignores the caller's own row. Only a CHANGED handle is checked;
  // the seeded one is the caller's own and needs no round-trip.
  const handleChanged = !!hubSeed && handleDraft !== hubSeed.handle;
  const handleError = handleChanged ? validateHandle(handleDraft) : null;
  useEffect(() => {
    if (!handleChanged || handleError) { setHandleStatus('idle'); return; }
    setHandleStatus('checking');
    const timer = setTimeout(async () => {
      try {
        const { data: pageMatch } = await supabase
          .from('pages_public').select('id').eq('handle', handleDraft).neq('user_id', user?.id ?? '').maybeSingle();
        setHandleStatus(pageMatch ? 'taken' : 'available');
      } catch {
        setHandleStatus('idle');
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [handleDraft, handleChanged, handleError, user?.id]);

  // TL.HANDLE.2b — when the wanted handle is taken, offer free alternatives:
  // every candidate checked in ONE query, the ones that come back dropped.
  useEffect(() => {
    if (handleStatus !== 'taken') { setHandleSuggestions([]); return; }
    const candidates = suggestHandles(handleDraft);
    if (candidates.length === 0) { setHandleSuggestions([]); return; }
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('pages_public').select('handle').in('handle', candidates).neq('user_id', user?.id ?? '');
      if (cancelled || error) return;
      const used = new Set((data ?? []).map((r) => r.handle));
      setHandleSuggestions(candidates.filter((c) => !used.has(c)));
    })();
    return () => { cancelled = true; };
  }, [handleStatus, handleDraft, user?.id]);

  // Keep waits while a changed handle is invalid, being checked, or taken. A
  // failed lookup ('idle') does not block: change_handle is the authority.
  const handleBlocksSave = handleChanged && (!!handleError || handleStatus === 'checking' || handleStatus === 'taken');

  // Live-mirror (L4): publish the whole draft whenever any hub value moves, so
  // the preview tracks every control without each one having to remember to.
  // Gated on the hub being open — the clear effect below owns the closed case.
  useEffect(() => {
    if (!nameFxOpen || !open) return;
    onHeaderDraftChange?.({
      displayName: nameDraft,
      nameSize: nameSizeDraft,
      handleSize: handleSizeDraft,
      nameColor: nameColorDraft,
      handleColor: handleColorDraft,
      textEffect: fxDraft,
      spacing: {
        nameHandle: spacingNameHandleDraft,
        handleIcons: spacingHandleIconsDraft,
        iconsContent: spacingIconsContentDraft,
      },
      look: arrangementDraft,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nameFxOpen, open, nameDraft, nameSizeDraft, handleSizeDraft, nameColorDraft, handleColorDraft, fxDraft, spacingNameHandleDraft, spacingHandleIconsDraft, spacingIconsContentDraft, arrangementDraft]);

  // Live-mirror (L4): the header draft lives only as long as the hub (or the
  // Fonts menu, which publishes its own two keys) is open. Clear it when it closes, when the whole dashboard closes (handleClose
  // leaves nameFxOpen set), and on unmount — otherwise a stale draft would keep
  // overriding the preview after the panel is gone. Closing with unsaved edits
  // therefore behaves like Cancel: the draft dies, and the next open re-seeds.
  useEffect(() => {
    if (!(nameFxOpen || fontsOpen) || !open) onHeaderDraftChange?.(null);
  }, [nameFxOpen, fontsOpen, open, onHeaderDraftChange]);
  useEffect(() => () => { onHeaderDraftChange?.(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // LIVE.THEME.1 (L5): same discipline for the theme draft — belt and
  // suspenders alongside DesignEditor's own unmount clear.
  useEffect(() => {
    if (!designOpen || !open) onThemeDraftChange?.(null);
  }, [designOpen, open, onThemeDraftChange]);
  useEffect(() => () => { onThemeDraftChange?.(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Commit the whole hub in one write: display_name (only when it changed) plus a
  // single theme_json merge covering headerConfig and typography. Nothing else in
  // the hub touches Supabase — every control just moves the draft.
  const handleHubSave = async () => {
    if (!hubSeed || !hubDirty || hubSaving || handleBlocksSave) return;
    setHubSaving(true);
    // TL.HANDLE.2 — a new handle goes FIRST, through change_handle (pages.handle
    // and profiles.username in one transaction). If it fails nothing else is
    // written, so the hub never half-saves.
    let savedHandle = hubSeed.handle;
    if (handleChanged) {
      const { data, error: handleErr } = await supabase.rpc('change_handle', { p_handle: handleDraft });
      if (handleErr) {
        setHubSaving(false);
        const msg = handleErr.message || '';
        if (msg.includes('handle_taken')) {
          setHandleStatus('taken');
          toast.error(t('onboarding.handleTakenToast'));
        } else if (msg.includes('handle_invalid')) {
          toast.error(t('onboardingFlow.usernameFormat'));
        } else {
          toast.error(t('dashboard.couldNotSave'));
        }
        return;
      }
      savedHandle = data ?? handleDraft;
    }
    const existingTheme = (themeJson as any) || {};
    const existingHeader = existingTheme.headerConfig || {};
    const existingTypo = existingTheme.typography || {};
    const nextName = nameDraft.trim();
    // NAME.MOVE.1 (ruling 3): checked again here. A NEW or CHANGED Pro value is
    // never written for a plan that lacks it (the lock also refuses once a plan
    // read has failed); the value the hub opened with is written instead, so a
    // downgraded owner's saved Pro values are carried through untouched.
    const arrangementToSave = Object.fromEntries(
      (Object.keys(arrangementDraft) as (keyof HubArrangement)[]).map((k) => [
        k,
        arrangementDraft[k] !== hubSeed.arrangement[k] && planLock.lookLocked(k, arrangementDraft[k])
          ? hubSeed.arrangement[k]
          : arrangementDraft[k],
      ]),
    ) as HubArrangement;
    // POSTER.LOOK.1: the short line is stored trimmed ('' = none, and the key is removed).
    arrangementToSave.roleText = arrangementToSave.roleText.trim();
    const update: Record<string, unknown> = {
      // TP.F4: the merged theme_json goes through writeLookOptions (the one
      // look writer) — same single update, today's values stored as absent.
      theme_json: writeLookOptions({
        ...existingTheme,
        headerConfig: {
          ...existingHeader,
          nameSize: nameSizeDraft,
          handleSize: handleSizeDraft,
          nameColor: nameColorDraft,
          handleColor: handleColorDraft,
          spacing: {
            nameHandle: spacingNameHandleDraft,
            handleIcons: spacingHandleIconsDraft,
            iconsContent: spacingIconsContentDraft,
          },
        },
        typography: { ...existingTypo, text_effect: fxDraft },
      }, arrangementToSave),
    };
    if (nextName !== hubSeed.displayName) update.display_name = nextName;
    const { error } = await supabase.from('pages').update(update).eq('id', pageId);
    setHubSaving(false);
    if (error) {
      // A rename that already landed stays landed: move its baseline and show it.
      if (savedHandle !== hubSeed.handle) {
        setHubSeed({ ...hubSeed, handle: savedHandle });
        onRefresh();
      }
      toast.error(t('dashboard.couldNotSave'));
      return;
    }
    // The saved values become the new baseline, so the form goes clean.
    setNameDraft(nextName);
    setHandleDraft(savedHandle);
    setHubSeed({
      displayName: nextName,
      handle: savedHandle,
      nameSize: nameSizeDraft,
      handleSize: handleSizeDraft,
      nameColor: nameColorDraft,
      handleColor: handleColorDraft,
      textEffect: fxDraft,
      spacingNameHandle: spacingNameHandleDraft,
      spacingHandleIcons: spacingHandleIconsDraft,
      spacingIconsContent: spacingIconsContentDraft,
      arrangement: arrangementToSave,
    });
    setArrangementDraft(arrangementToSave);
    // Await the refetch before dropping the draft: clearing first would let the
    // preview fall back to the stale themeJson prop and flash the old values.
    await Promise.resolve(onRefresh());
    onHeaderDraftChange?.(null);
    toast.success(t('typoHub.saved'));
  };

  // Cancel — throw the draft away and put the seeded values back.
  const handleHubCancel = () => {
    if (hubSeed) applyHubSeed(hubSeed);
    onHeaderDraftChange?.(null);
  };

  // ── Two-page (Pages) config ──
  // Seed label drafts when the Pages view opens (avoids clobbering mid-type).
  useEffect(() => {
    if (pagesOpen) {
      setPage1LabelDraft(pagesCfg?.page1?.label || '');
      setPage2LabelDraft(pagesCfg?.page2?.label || '');
      setPendingPreset(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagesOpen]);

  const savePages = async (patch: Record<string, unknown>) => {
    const existingTheme = (themeJson as any) || {};
    const existingPages = existingTheme.pages || {};
    const { error } = await supabase
      .from('pages')
      .update({ theme_json: { ...existingTheme, pages: { ...existingPages, ...patch } } })
      .eq('id', pageId);
    if (error) { toast.error(t('dashboard.couldNotSave')); return; }
    onRefresh();
  };

  // PAGES.STYLE.0/1: page style is structure, so its switcher and writer live
  // here. PAGES.STYLE.1 made it per-page — the switcher now reads and writes
  // the ACTIVE page's style. The profile-level `pageStyle` is left alone as the
  // fallback for any page that never set one (which is every page that existed
  // before this shipped).
  const activePageId: PageId = selectedMode ?? 'page1';
  const currentPageStyle: PageStyle = resolveEffectivePageStyle(themeJson, activePageId);
  // FIX.MEDIA.1: the shape the hero media actually publishes at, from the same
  // device presets the crop dialog frames to (DP.1 / CROP.3a-C). The panel
  // preview renders at this, so what it shows is what the page renders.
  const heroPreviewTargetAspect =
    pinsPhotoStyle(currentPageStyle) ? canonicalFullBleedAspect() : canonicalHeroAspect();
  // STOREFRONT.LOOK.1 — the Color band is a hero page with its own saved style
  // ('band'): the Page Style buttons read and write what is saved.
  const shownPageStyle: PageStyle | 'band' = isBandPage(themeJson, activePageId) ? 'band' : currentPageStyle;
  const bandLocked = planLock.lookLocked('pageStyle', 'band');
  const savePageStyle = async (newStyle: PageStyle | 'band') => {
    if (newStyle === shownPageStyle) return;
    // Merge-safe: spreads the raw existing theme (BUG.THEME.1 rule) and the
    // existing pages map, so a style write can't drop a label or heroInherit.
    // Untyped on purpose: a typed theme_json write trips TS2322 against the
    // generated Json type (the pages row is Json, not ThemeJson).
    const existingTheme = (themeJson as any) || {};
    const existingPages = existingTheme.pages || {};
    const existingPage = existingPages[activePageId] || {};
    const nextTheme: any = {
      ...existingTheme,
      pages: { ...existingPages, [activePageId]: { ...existingPage, style: newStyle } },
    };
    // Entering hero with no stored posY seeds 25 — faces live in the top third
    // — so a style switch never beheads the photo. Per page: Page 2 seeds its
    // own heroConfig_page2 unless it inherits Page 1's hero (heroConfigKey).
    if (newStyle === 'hero' || newStyle === 'band') {
      const existingHero = (existingTheme[heroConfigKey] as Record<string, unknown>) || {};
      if (typeof existingHero.posY !== 'number') {
        nextTheme[heroConfigKey] = { ...existingHero, posY: 25 };
      }
    }
    const { error } = await supabase
      .from('pages')
      .update({ theme_json: nextTheme })
      .eq('id', pageId);
    if (error) { toast.error(t('dashboard.couldNotSave')); return; }
    onRefresh();
  };
  // SHEET.LOOK.1 — the Sheet style is Pro, and how its panel meets the photo
  // (look.options.sheetEdge) is saved on tap, as the page style is.
  const sheetLocked = planLock.lookLocked('pageStyle', 'sheet');
  const sheetEdge = resolveLook(themeJson, activePageId).sheetEdge;
  const saveSheetEdge = async (edge: ResolvedLook['sheetEdge']) => {
    if (edge === sheetEdge) return;
    const { error } = await supabase
      .from('pages')
      .update({ theme_json: writeLookOptions(themeJson, { sheetEdge: edge }) as unknown as Json })
      .eq('id', pageId);
    if (error) { toast.error(t('dashboard.couldNotSave')); return; }
    onRefresh();
  };

  // Ensure Page 2 (the page2 mode) exists, born COMPLETE. New accounts onboard
  // with only Page 1; the second page is created on demand here with the two
  // header social blocks PLUS the full Default block set — the same composition
  // the reset action and onboarding seed from — so an enabled Page 2 is never
  // blank. Returns the mode id (existing or new) so a caller need not wait for
  // Editor's modes refetch to act on it.
  const ensureSecondPage = async (): Promise<string | null> => {
    if (!pageId) return null;
    const { data: existing } = await supabase
      .from('modes')
      .select('id')
      .eq('page_id', pageId)
      .eq('type', 'page2')
      .maybeSingle();
    if (existing) return existing.id;
    const { data: newMode, error } = await supabase
      .from('modes')
      .insert({ page_id: pageId, type: 'page2' })
      .select('id')
      .single();
    if (error || !newMode) { toast.error(t('dashboard.pages.createFailed')); return null; }
    // Header social blocks first (order 0–1), then the Default content set from
    // the shared registry — so a born Page 2 is identical to a freshly-reset one.
    const defaultBlocks = BLOCK_PRESETS.find((p) => p.key === DEFAULT_PRESET_KEY)?.blocks ?? [];
    const header = [
      { type: 'social_links', title: 'Social Links' },
      { type: 'social_icon_row', title: 'Social Icons' },
    ];
    const seed = [...header, ...defaultBlocks].map((b, i) => ({
      mode_id: newMode.id,
      type: b.type as any,
      title: b.title,
      is_enabled: true,
      order_index: i,
    }));
    // FRAGILE.WRITES.1: a failed seed must not go on to enable a blank Page 2.
    const { error: seedError } = await supabase.from('blocks').insert(seed);
    if (seedError) {
      console.error('Page 2 seed failed:', seedError);
      toast.error(t('dashboard.pages.createFailed'));
      return null;
    }
    return newMode.id;
  };

  const setPageEnabled = async (enabled: boolean) => {
    // Two pages is Pro-gated; Free users get an upsell instead of enabling.
    if (enabled && !canTwoPages) return;
    // New accounts have only Page 1 — create a born-complete Page 2 first.
    if (enabled && !(await ensureSecondPage())) return;
    // Disabling Page 2 while editing it bounces editing back to Page 1.
    if (!enabled && selectedMode === 'page2') onSelectedModeChange?.('page1');
    // ONE theme_json write for the enabled flag + the dialed-in Page 2 hero
    // seed. Folded together deliberately: a separate heroConfig_page2 write
    // would be clobbered by the stale-prop spread here (this and savePages both
    // spread the themeJson prop, which hasn't refreshed yet). The posY-25 seed
    // rule keeps faces in the top third so a born hero Page 2 renders through
    // the same dialed-in pipeline as Page 1. Untyped: theme_json write (TS2322).
    const existingTheme = (themeJson as any) || {};
    const existingPages = existingTheme.pages || {};
    const nextTheme: any = { ...existingTheme, pages: { ...existingPages, enabled } };
    if (enabled && !existingTheme.heroConfig_page2) {
      nextTheme.heroConfig_page2 = { fit: 'fill', posY: 25 };
    }
    const { error } = await supabase.from('pages').update({ theme_json: nextTheme }).eq('id', pageId);
    if (error) { toast.error(t('dashboard.couldNotSave')); return; }
    onRefresh();
  };
  const setPageLabel = (which: 'page1' | 'page2', label: string) => {
    const existing = (pagesCfg as any)?.[which] || {};
    savePages({ [which]: { ...existing, label: label.trim() || undefined } });
  };
  const setHeroInherit = (inherit: boolean) => {
    const existing = (pagesCfg as any)?.page2 || {};
    savePages({ page2: { ...existing, heroInherit: inherit } });
  };

  // Reset the ACTIVE page to a preset's block set: replace its content blocks,
  // preserving the header social blocks. Today only the Default preset remains.
  const applyPreset = async (presetKey: string) => {
    setPendingPreset(null);
    const preset = BLOCK_PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    // FRAGILE.WRITES.1 (E4): back up the page BEFORE the reset reads or deletes
    // anything — the same auto safety net DesignEditor.handleReset takes. A
    // capture failure aborts the reset: nothing is deleted without a restore
    // point first. 'auto' captures are quota-exempt, so this works on Free.
    try {
      await captureSnapshot(pageId, t('snapshots.autoBeforeReset').replace('{name}', t(preset.label)), 'auto');
    } catch (snapErr) {
      console.error('[snapshots] pre-reset capture failed:', snapErr);
      toast.error(t('snapshots.autoFailed'));
      return;
    }
    // The modeId prop can lag a freshly-created Page 2: Editor refetches modes
    // on refresh, but a reset tapped immediately after enabling can beat that.
    // Resolve the active mode from the DB when the prop is null so the reset
    // still lands instead of firing the noMode toast (the FIX.P2 race repro).
    let activeModeId = modeId;
    if (!activeModeId && pageId) {
      const { data } = await supabase
        .from('modes')
        .select('id')
        .eq('page_id', pageId)
        .eq('type', activePageId)
        .maybeSingle();
      activeModeId = data?.id ?? null;
    }
    if (!activeModeId) { toast.error(t('dashboard.noMode')); return; }
    try {
      const { data: existing, error: fErr } = await supabase
        .from('blocks')
        .select('id, type')
        .eq('mode_id', activeModeId);
      if (fErr) throw fErr;
      // Preserve the header social blocks AND the page-singleton blocks
      // (TL.EVNT.SGL: the events block is shared by both page styles — a
      // composition reset on one style must not destroy it for the other);
      // replace everything else.
      const removableIds = (existing || [])
        .filter((b) => b.type !== 'social_links' && b.type !== 'social_icon_row'
          && !PAGE_SINGLETON_TYPES.has(b.type))
        .map((b) => b.id);
      if (removableIds.length) {
        const { error: iErr } = await supabase.from('block_items').delete().in('block_id', removableIds);
        if (iErr) throw iErr;
        const { error: bErr } = await supabase.from('blocks').delete().in('id', removableIds);
        if (bErr) throw bErr;
      }
      const inserts = preset.blocks.map((b, i) => ({
        mode_id: activeModeId,
        type: b.type as any,
        title: b.title,
        is_enabled: true,
        order_index: i,
      }));
      const { error: insErr } = await supabase.from('blocks').insert(inserts);
      if (insErr) throw insErr;
      toast.success(t('pages.resetDone'));
      onRefresh();
    } catch (e) {
      console.error('apply preset failed', e);
      toast.error(t('pages.resetFailed'));
    }
  };

  /**
   * Find the mode's block of a given type, creating it if this page has never
   * had one. Shared by the section rows and by the AIS.0b checklist routes so
   * both entries resolve a block the exact same way.
   *
   * TL.BLOCK.1: this used to be `.maybeSingle()`, which THROWS PGRST116 the
   * moment a mode holds two blocks of a type — turning a duplicate row into a
   * panel that will not open at all ("Failed to open"). Two ways to get there:
   * the duplicate-seeding race this task fixes, and `text`, which is legitimately
   * many-per-mode (TextBlocksPanel's Add) and so hit this on any page with a
   * second text box. Never throw on multiplicity again — read them all and pick
   * a deterministic winner: the copy that has content, else the oldest. The DB
   * index keeps new duplicates from appearing; this keeps the ones already out
   * there from wedging the editor.
   */
  const resolveBlockId = async (
    blockType: NonNullable<DashboardRow['blockType']>,
    title: string,
  ): Promise<string | null> => {
    if (!modeId) return null;

    // TL.EVNT.SGL: page-singleton types (events) resolve PAGE-WIDE, not
    // per-mode — the page holds ONE such block shared by both styles, so the
    // search spans every mode of the page and a create lands on the page1
    // mode, its canonical home. Everything else keeps the per-mode scope.
    let searchModeIds = [modeId];
    let createModeId = modeId;
    if (PAGE_SINGLETON_TYPES.has(blockType) && pageId) {
      const { data: pageModes, error: pmErr } = await supabase
        .from('modes')
        .select('id, type')
        .eq('page_id', pageId);
      if (pmErr) throw pmErr;
      const modeRows = pageModes ?? [];
      if (modeRows.length) {
        searchModeIds = modeRows.map((m) => m.id);
        createModeId = modeRows.find((m) => m.type === 'page1')?.id ?? modeId;
      }
    }

    const { data: rows, error } = await supabase
      .from('blocks')
      .select('id')
      .in('mode_id', searchModeIds)
      .eq('type', blockType)
      .order('created_at', { ascending: true });

    if (error) throw error;
    const blocks = rows ?? [];
    if (blocks.length === 1) return blocks[0].id;
    if (blocks.length > 1) return pickPopulatedBlock(blocks.map((b) => b.id));

    const { data: newBlock, error: insertError } = await supabase
      .from('blocks')
      .insert({
        mode_id: createModeId,
        type: blockType,
        title,
        is_enabled: true,
        order_index: 99,
      })
      .select('id')
      .single();

    if (insertError) {
      // TL.BLOCK.1: once the singleton index is live, a concurrent create for
      // this same (mode, type) — a double-tap, or a section row racing the
      // AIS.0b checklist — loses with 23505. The block now exists, so re-read
      // and open it rather than throwing the panel shut (the exact failure this
      // task exists to remove). Any other error still surfaces.
      if ((insertError as { code?: string }).code === '23505') {
        const { data: raced } = await supabase
          .from('blocks')
          .select('id')
          .in('mode_id', searchModeIds)
          .eq('type', blockType)
          .order('created_at', { ascending: true });
        const racedRows = raced ?? [];
        if (racedRows.length === 1) return racedRows[0].id;
        if (racedRows.length > 1) return pickPopulatedBlock(racedRows.map((b) => b.id));
      }
      throw insertError;
    }
    onRefresh();
    return newBlock.id;
  };

  /**
   * AIS.0b — a guided-checklist row was tapped. Drives the SAME section
   * navigation the dashboard rows use (resolveBlockId → activeBlock* triple);
   * the wizard is only closed for block editors because it sits ABOVE
   * `activeBlockId` in the render chain and would otherwise keep winning.
   * The Video Profile menu sits above the wizard, so it needs no such dance.
   */
  const openChecklistTarget = async (route: ChecklistRoute) => {
    if (route.kind === 'none') return;

    if (route.kind === 'videoProfile') {
      setVideoProfileOpen(true);
      return;
    }

    if (!modeId) {
      toast.error(t('dashboard.noMode'));
      return;
    }

    try {
      const title = t(route.titleKey);
      const blockId = await resolveBlockId(route.blockType, title);
      if (!blockId) return;

      // Mark the return trip BEFORE swapping branches so the editor's close
      // lands back on the success step instead of the section list.
      wizardReturnRef.current = true;
      setPageSetupOpen(false);
      // WA.1: a link route carries the wa.me item, opening its detail view
      // (which renders the WhatsApp builder) rather than the links list. With no
      // such item (it was deleted) it opens a new link: a links block opened on
      // its own is the style panel (LINK.STYLE.1), which is not this row's job.
      setDirectItemId(route.itemId ?? null);
      setDirectNew(route.blockType === 'links' && !route.itemId);
      setActiveBlockId(blockId);
      setActiveBlockType(route.blockType);
      setActiveBlockTitle(title);
    } catch (err) {
      console.error('Error opening checklist target:', err);
      toast.error(t('dashboard.failedOpen'));
    }
  };

  /** Pop back to the wizard's success step after a checklist round-trip. */
  const returnToWizardIfPending = (): boolean => {
    if (!wizardReturnRef.current) return false;
    wizardReturnRef.current = false;
    setPageSetupOpen(true);
    return true;
  };

  const handleRowTap = async (row: DashboardRow) => {
    // List-entry path always opens the batch list view, never direct item mode.
    setDirectItemId(null);
    setDirectNew(false);
    // TEXT.1: the Heading & Text Boxes row opens the standalone-text-blocks list
    // panel (add / toggle / edit / delete N blocks), not a single-block editor.
    if (row.blockType === 'text') {
      setTextEditingId(null);
      setTextBlocksOpen(true);
      return;
    }
    if (!row.blockType) {
      if (row.titleKey === 'dashboard.pageSetup') {
        setPageSetupOpen(true);
        return;
      }
      if (row.titleKey === 'dashboard.templateGallery') {
        setGalleryOpen(true);
        return;
      }
      if (row.toastKey === 'dashboard.openDesignTab') {
        setDesignOpen(true);
        return;
      }
      if (row.titleKey === 'dashboard.videoProfile') {
        setVideoProfileOpen(true);
        return;
      }
      if (row.titleKey === 'dashboard.nameEffects') {
        setNameFxOpen(true);
        return;
      }
      if (row.titleKey === 'dashboard.fonts') {
        setFontsOpen(true);
        return;
      }
      if (row.titleKey === 'dashboard.pages') {
        setPagesOpen(true);
        return;
      }
      if (row.titleKey === 'dashboard.trackingPixels') {
        // Pro gate: Free gets the upsell (lock pattern); Pro/Business opens it.
        if (!canTrackingPixels) {
          showUpsell(t('pixels.proTitle'), t('pixels.proDesc'));
          return;
        }
        setPixelsOpen(true);
        return;
      }
      if (row.titleKey === 'dashboard.desktopView') {
        setDesktopViewOpen(true);
        return;
      }
      if (row.titleKey === 'dashboard.brandKit') {
        setBrandKitOpen(true);
        return;
      }
      if (row.titleKey === 'dashboard.snapshots') {
        // No row-level gate: Free opens the panel and gets its 1 snapshot; the
        // quota upsell lives inside the panel's Save action (SNAP.1b).
        setSnapshotsOpen(true);
        return;
      }
      toast(t(row.toastKey || 'dashboard.comingSoon'));
      return;
    }

    // Pro gate: a Pro-only row is locked for Free — show its upsell.
    if (row.proFeature && !entitlements[row.proFeature]) {
      const [titleKey, descKey] =
        row.proFeature === 'emailSubscribe'
          ? ['dashboard.emailSubscribeProTitle', 'dashboard.emailSubscribeProDesc']
          : ['dashboard.carouselProTitle', 'dashboard.carouselProDesc'];
      showUpsell(t(titleKey), t(descKey));
      return;
    }

    if (!modeId) {
      toast.error(t('dashboard.noMode'));
      return;
    }

    try {
      const blockId = await resolveBlockId(row.blockType, t(row.titleKey));
      if (!blockId) return;

      setActiveBlockId(blockId);
      setActiveBlockType(row.blockType);
      setActiveBlockTitle(t(row.titleKey));
      // Featured Links opens a blank add-link detail (create-on-save),
      // matching the preview "+", instead of the legacy list view.
      if (row.blockType === 'links') setDirectNew(true);
    } catch (err) {
      console.error('Error finding block:', err);
      toast.error(t('dashboard.failedOpen'));
    }
  };

  const handleEditorClose = (editorOpen: boolean) => {
    if (!editorOpen) {
      // A Save just fired; swallow the editor's auto-close once and stay put.
      if (skipNextCloseRef.current) {
        skipNextCloseRef.current = false;
        return;
      }
      // The editor closed itself (Cancel, or a cancel-shaped onOpenChange).
      // For a preview-card door that closes the panel — shipped TL.GAL.6
      // behaviour, pinned by spec 44. TL.SECT.5 deliberately did NOT change
      // this: it ruled on the back arrow and the X. Whether Cancel should
      // follow the arrow is an open question for the architect.
      if (entryMode === 'edit') {
        handleClose();
        return;
      }
      setActiveBlockId(null);
      setActiveBlockType(null);
      setActiveBlockTitle('');
      setDirectItemId(null);
      setDirectNew(false);
      // AIS.0b: came here from a guided-checklist row → go back to the wizard.
      returnToWizardIfPending();
    }
  };

  const handleEditorSave = () => {
    onRefresh();
    // Save/Update only saves — it never closes the panel or returns to the list.
    // The editor calls onOpenChange(false) right after onSave(); swallow it once
    // so the editor stays open. The user leaves via the X / back arrow.
    skipNextCloseRef.current = true;
  };

  /**
   * TL.SECT.2 — open a rail row's block in its own editor, through the SAME
   * activeBlock triple the section rows and the guided checklist use. Entry mode
   * stays 'add', so the editor's back arrow clears the triple and lands on the
   * rail again (the rail sits directly below activeBlockId in both chains).
   *
   * Unlike the Featured Links CATALOG row, a links row here does NOT open a
   * blank add-link: the rail manages sections that already exist, so it opens
   * the block's own panel (LINK.STYLE.1: how its links look).
   */
  const openSectionEditor = (block: BlockWithItems) => {
    setDirectItemId(null);
    setDirectNew(false);
    setActiveBlockId(block.id);
    setActiveBlockType(block.type);
    setActiveBlockTitle(t(`blocks.${block.type}.title`) || block.type);
  };

  /**
   * TL.SECT.2 — the Sections rail: every block on the editing page, in canvas
   * order, each carrying the toggle that decides whether it renders at all.
   * TL.SECT.1 made a disabled block vanish from the phone preview, which is what
   * makes this list load-bearing rather than a convenience — it is the way back.
   *
   * Write-on-change, no footer: a boolean has nothing to stage, so this joins
   * the documented footer-less branches (Pages, Video Profile, Name Effects).
   * Every toggle goes through `onBlockToggle` — the one enable path, which owns
   * top-placement, the toast and the rollback.
   */
  const renderSectionsRail = () => {
    // Header socials are excluded exactly as EditableProfileView excludes them
    // from the canvas (its `displayBlocks`): they render inside the header, not
    // as a section, and their home is the Manage Platforms editor. What is left
    // is the canvas card list, in the same order, so the rail reads top-to-bottom
    // the way the preview does.
    const railBlocks = blocks.filter(
      (b) => b.type !== 'social_links' && b.type !== 'social_icon_row',
    );

    if (railBlocks.length === 0) {
      return (
        <div className="px-4 pb-1">
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/15 px-4 py-6 text-center">
            <ListChecks className="h-6 w-6 text-white/30" />
            <p className="text-sm text-white/50">{t('sections.empty')}</p>
          </div>
        </div>
      );
    }

    // TL.SECT.2b (Quick Settings density): one grouped card with hairline
    // dividers instead of a stack of separate cards, and a two-line row — name
    // over a muted status — at ~48px. Ten sections fit without scrolling, which
    // is the point of a rail: see the whole page's on/off state at once.
    return (
      <div data-testid="sections-rail" className="px-4 pb-1">
        <div className="overflow-hidden rounded-2xl bg-white/5 divide-y divide-white/5">
          {railBlocks.map((block) => {
            // Text is the one many-per-mode type, so its own heading is what
            // tells two rows apart — it takes the name slot, exactly as it does
            // in the text-blocks list, and the type is carried by the glyph.
            let label = t(`blocks.${block.type}.title`) || block.type;
            if (block.type === 'text') {
              const cfg = parseTextConfig(block.title);
              label = (cfg.heading || cfg.body).trim() || label;
            }
            // The status line says what the toggle MEANS, in the creator's
            // terms. For events it also carries the TL.EVNT.SGL contract — one
            // block, both page styles — which only matters once Page 2 exists.
            const lockFeature = planLock.blockLock(block.type);
            // FIRST.RUN.1 — a lock that keeps the block off the page (Email
            // Capture on Free) must not read as switched on: the row says so,
            // the switch is drawn off with a lock, and a tap raises the upsell.
            // is_enabled is never written, so the saved setting survives an upgrade.
            const hiddenByLock = !!lockFeature && planLock.blockHiddenByLock(block.type);
            const shownOnPage = block.is_enabled && !hiddenByLock;
            let status = hiddenByLock
              ? t('sections.statusLocked')
              : block.is_enabled ? t('sections.statusShown') : t('sections.statusHidden');
            if (block.type === 'events' && pagesEnabled) status = `${status} · ${t('sections.bothPages')}`;
            return (
              <div
                key={block.id}
                data-testid="section-row"
                data-section-type={block.type}
                className="flex items-center gap-2.5 px-3 py-2"
              >
                <button
                  type="button"
                  onClick={() => (lockFeature ? planLock.upsell(lockFeature) : openSectionEditor(block))}
                  className="flex flex-1 min-w-0 items-center gap-2.5 text-left"
                >
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-white/10">
                    {SECTION_ICONS[block.type] ?? <LayoutGrid className="h-4 w-4 text-white/70" />}
                  </div>
                  {/* min-w-0 is what lets both lines truncate instead of pushing
                      the toggle off the panel's right edge. */}
                  <div className="min-w-0 flex-1">
                    {lockFeature ? (
                      <p className={`flex items-center gap-1.5 text-[13px] font-semibold leading-tight ${shownOnPage ? 'text-white' : 'text-white/40'}`}>
                        <span className="min-w-0 truncate">{label}</span>
                        <PlanLockTag hint={planLock.hint(lockFeature)} />
                      </p>
                    ) : (
                      <p className={`truncate text-[13px] font-semibold leading-tight ${block.is_enabled ? 'text-white' : 'text-white/40'}`}>
                        {label}
                      </p>
                    )}
                    <p className="truncate text-[11px] leading-tight text-white/40">{status}</p>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 flex-shrink-0 text-white/20" />
                </button>
                {hiddenByLock && lockFeature ? (
                  <span className="flex flex-shrink-0 items-center gap-1.5">
                    <Lock data-testid="section-toggle-lock" className="h-3 w-3 text-white/40" aria-hidden="true" />
                    <Switch
                      data-testid={`section-toggle-${block.id}`}
                      checked={false}
                      onCheckedChange={() => planLock.upsell(lockFeature)}
                      aria-label={`${t('sections.enabledLabel')}: ${label}`}
                      title={planLock.hint(lockFeature)}
                      className="opacity-50"
                    />
                  </span>
                ) : (
                  <Switch
                    data-testid={`section-toggle-${block.id}`}
                    checked={block.is_enabled}
                    onCheckedChange={(v) => onBlockToggle(block.id, v)}
                    aria-label={`${t('sections.enabledLabel')}: ${label}`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // SHOWCASE.LOOK.1 — a block editor that owns a PAGE-level look option (the
  // email field's Style, the docked link) writes it here, over the freshest
  // themeJson, through writeLookOptions like every other look write.
  const saveLookOption = async (options: Parameters<typeof writeLookOptions>[1]): Promise<boolean> => {
    const { error } = await supabase
      .from('pages')
      .update({ theme_json: writeLookOptions(themeJson, options) as unknown as Json })
      .eq('id', pageId);
    if (error) { toast.error(t('dashboard.couldNotSave')); return false; }
    onRefresh();
    return true;
  };

  // STOREFRONT.LOOK.1 — the Text box's Hours style saves the page's opening hours
  // and the "Open now" tag together: one write of the theme, so neither is lost.
  const saveBusinessHours = async (hours: BusinessHours, showTag: boolean): Promise<boolean> => {
    const { error } = await supabase
      .from('pages')
      .update({ theme_json: writeLookOptions(writeBusinessHours(themeJson, hours), { statusPill: showTag ? 'openNow' : 'off' }) as unknown as Json })
      .eq('id', pageId);
    if (error) { toast.error(t('dashboard.couldNotSave')); return false; }
    onRefresh();
    return true;
  };

  const renderEditor = () => {
    if (!activeBlockId || !activeBlockType) return null;

    const editorProps = {
      blockId: activeBlockId,
      open: true as const,
      onOpenChange: handleEditorClose,
      onSave: handleEditorSave,
      panelMode: true as const,
    };

    // ANIM.2: the page-level animation (theme.buttons.animation) labels the
    // per-item pickers' Inherit chip in the links + CTA editors.
    const pageAnimation = ((themeJson as any)?.buttons?.animation as string | undefined);

    switch (activeBlockType) {
      case 'primary_cta':
        return <PrimaryCtaEditor {...editorProps} pageAnimation={pageAnimation} />;
      case 'social_links':
        return (
          <SocialLinksEditor
            {...editorProps}
            iconSize={(themeJson as any)?.headerConfig?.iconSize ?? 'medium'}
            onIconSizeChange={async (v) => {
              const existingTheme = (themeJson as any) || {};
              const existingHeader = existingTheme.headerConfig || {};
              const { error } = await supabase
                .from('pages')
                .update({ theme_json: { ...existingTheme, headerConfig: { ...existingHeader, iconSize: v } } })
                .eq('id', pageId);
              if (error) { toast.error(t('dashboard.couldNotSave')); return; }
              onRefresh();
            }}
            iconColorMode={(themeJson as any)?.headerConfig?.iconColorMode ?? 'color'}
            onIconColorModeChange={async (v) => {
              const existingTheme = (themeJson as any) || {};
              const existingHeader = existingTheme.headerConfig || {};
              const { error } = await supabase
                .from('pages')
                .update({ theme_json: { ...existingTheme, headerConfig: { ...existingHeader, iconColorMode: v } } })
                .eq('id', pageId);
              if (error) { toast.error(t('dashboard.couldNotSave')); return; }
              onRefresh();
            }}
            iconBgStyle={(themeJson as any)?.headerConfig?.iconBgStyle ?? 'default'}
            onIconBgStyleChange={async (v) => {
              const existingTheme = (themeJson as any) || {};
              const existingHeader = existingTheme.headerConfig || {};
              const { error } = await supabase
                .from('pages')
                .update({ theme_json: { ...existingTheme, headerConfig: { ...existingHeader, iconBgStyle: v } } })
                .eq('id', pageId);
              if (error) { toast.error(t('dashboard.couldNotSave')); return; }
              onRefresh();
            }}
            // TP.F4 — look.options.iconsAlign: read through resolveLook, written
            // through writeLookOptions over the freshest themeJson, on tap.
            iconsAlign={resolveLook(themeJson, activePageId).iconsAlign}
            onIconsAlignChange={async (v) => {
              const { error } = await supabase
                .from('pages')
                .update({ theme_json: writeLookOptions(themeJson, { iconsAlign: v }) as unknown as Json })
                .eq('id', pageId);
              if (error) { toast.error(t('dashboard.couldNotSave')); return; }
              onRefresh();
            }}
          />
        );
      case 'links':
        // LINK.STYLE.1: the block itself (no link named, none being added) opens
        // the panel that picks how all of its links look.
        if (!directItemId && !directNew) {
          return (
            <LinkStyleEditor
              key={activeBlockId}
              blockId={activeBlockId}
              title={blocks.find((b) => b.id === activeBlockId)?.title ?? null}
              onRefresh={onRefresh}
              onTitleDraftChange={onTitleDraftChange}
            />
          );
        }
        return <LinksEditor {...editorProps} directItemId={directItemId} directNew={directNew} onDraftChange={onDraftChange} avatarUrl={avatarUrl} pageAnimation={pageAnimation} themeJson={themeJson} activePageId={selectedMode} onDockSave={(value) => saveLookOption({ dockedLink: value })} />;
      case 'product_cards':
        return <ProductCardsEditor {...editorProps} />;
      case 'email_subscribe':
        return <EmailSubscribeEditor {...editorProps} emailField={resolveLook(themeJson, activePageId).emailField} onEmailFieldSave={(value) => saveLookOption({ emailField: value })} />;
      case 'gallery':
        return <GalleryEditor {...editorProps} onDraftChange={onGalleryDraftChange} />;
      case 'carousel':
        return <CarouselEditor {...editorProps} />;
      case 'events':
        return <EventsEditor {...editorProps} onDraftChange={onEventsDraftChange} />;
      case 'bio':
        return <BioEditor {...editorProps} onTitleDraftChange={onTitleDraftChange} onDraftChange={onDraftChange} />;
      case 'featured_media':
        return <FeaturedMediaEditor {...editorProps} />;
      case 'video_feed':
        return <VideoFeedEditor {...editorProps} />;
      case 'hero_card':
        return <HeroCardEditor {...editorProps} />;
      case 'social_icon_row':
        return <SocialIconRowEditor {...editorProps} />;
      case 'content_section':
        return <ContentSectionEditor {...editorProps} />;
      case 'text':
        return <TextBlockEditor {...editorProps} onTitleDraftChange={onTitleDraftChange} themeJson={themeJson} activePageId={activePageId} onHoursSave={saveBusinessHours} />;
      default:
        return null;
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Panel — slides from right on all screen sizes. It stays open until
              the user closes it via the X (no outside-click / auto close). */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed top-16 sm:top-0 right-0 bottom-0 z-[120] w-full sm:w-[420px] bg-[#0e0c09] border-l border-white/10 flex flex-col overflow-x-clip"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 flex-shrink-0">
              {pagesOpen ? (
                <>
                  <button
                    onClick={() => setPagesOpen(false)}
                    className="text-white/60 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-bold text-white">{t('dashboard.pages')}</h2>
                </>
              ) : pixelsOpen ? (
                <>
                  <button
                    onClick={() => setPixelsOpen(false)}
                    className="text-white/60 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-bold text-white">{t('dashboard.trackingPixels')}</h2>
                </>
              ) : snapshotsOpen ? (
                <>
                  <button
                    onClick={() => setSnapshotsOpen(false)}
                    className="text-white/60 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-bold text-white">{t('dashboard.snapshots')}</h2>
                </>
              ) : desktopViewOpen ? (
                <>
                  <button
                    onClick={() => setDesktopViewOpen(false)}
                    className="text-white/60 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-bold text-white">{t('dashboard.desktopView')}</h2>
                </>
              ) : brandKitOpen ? (
                <>
                  <button
                    onClick={() => setBrandKitOpen(false)}
                    className="text-white/60 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-bold text-white">{t('dashboard.brandKit')}</h2>
                </>
              ) : fontsOpen ? (
                <>
                  <button
                    onClick={() => setFontsOpen(false)}
                    className="text-white/60 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-bold text-white">{t('dashboard.fonts')}</h2>
                </>
              ) : nameFxOpen ? (
                <>
                  <button
                    onClick={() => setNameFxOpen(false)}
                    className="text-white/60 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-bold text-white">{t('dashboard.nameEffects')}</h2>
                </>
              ) : videoProfileOpen ? (
                <>
                  <button
                    onClick={() => setVideoProfileOpen(false)}
                    className="text-white/60 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-bold text-white">{t('dashboard.videoProfile')}</h2>
                </>
              ) : pageSetupOpen ? (
                <>
                  <button
                    onClick={() => {
                      // Leaving the wizard ends the run (AIS.0b resume state too).
                      setWizardResume(null);
                      wizardReturnRef.current = false;
                      setPageSetupOpen(false);
                    }}
                    className="text-white/60 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-bold text-white">{t('dashboard.pageSetup')}</h2>
                </>
              ) : galleryOpen && premiumOpen && premiumTheme ? (
                // PREMIUM.TAB.1: back returns to the gallery, on its Premium tab.
                <>
                  <button
                    data-testid="premium-screen-back"
                    onClick={() => setPremiumOpen(null)}
                    className="text-white/60 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-bold text-white">{t(premiumTheme.nameKey)}</h2>
                </>
              ) : galleryOpen ? (
                <>
                  <button
                    onClick={() => { setGalleryOpen(false); setGalleryTab('layouts'); }}
                    className="text-white/60 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-bold text-white">{t('dashboard.templateGallery')}</h2>
                </>
              ) : designOpen ? (
                <>
                  <button
                    onClick={() => setDesignOpen(false)}
                    className="text-white/60 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-bold text-white">{t('dashLayout.design')}</h2>
                </>
              ) : textBlocksOpen ? (
                <>
                  <button
                    onClick={() => (textEditingId ? setTextEditingId(null) : setTextBlocksOpen(false))}
                    className="text-white/60 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-bold text-white">
                    {textEditingId ? t('textBlocks.editTitle') : t('textBlocks.panelTitle')}
                  </h2>
                </>
              ) : activeBlockId ? (
                <>
                  <button
                    onClick={() => {
                      // TL.SECT.5: back ALWAYS goes up a level — to the Add
                      // Content list (Sections group in whatever fold state it
                      // was left in), or to the AIS.0b wizard when a checklist
                      // row is what opened this editor, which is that flow's
                      // own "one level up". Only the X closes the panel.
                      setActiveBlockId(null);
                      setActiveBlockType(null);
                      setActiveBlockTitle('');
                      setDirectItemId(null);
                      setDirectNew(false);
                      returnToWizardIfPending();
                    }}
                    className="text-white/60 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <h2 className="text-lg font-bold text-white">{activeBlockTitle}</h2>
                </>
              ) : (
                <h2 className="text-lg font-bold text-white">{t('dashboard.addContent')}</h2>
              )}
              <button
                onClick={handleClose}
                className="text-white/60 hover:text-white transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable content. No pb here: a branch that anchors a footer
                needs to reach the true bottom edge, so bottom breathing room is
                each branch's own business (footer-less branches carry pb-8). */}
            <div className="flex-1 overflow-y-auto scrollbar-hide">
              {pagesOpen ? (
                <div className="dark text-foreground px-4 pt-5 pb-8 space-y-5">
                  {/* PAGES.STYLE.0/1: Hero / Full Screen switcher — writes the
                      ACTIVE page's style. Free for every plan (STYLE.SPACE.1);
                      the PRO sell here is the second page itself, below. */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <p className="text-white/70 text-xs font-semibold">{t('design.pageStyle')}</p>
                    </div>
                    {/* SHEET.LOOK.1 / STOREFRONT.LOOK.1: four, two by two. Sheet and
                        Color band are Pro: on a plan without them the button carries
                        the PRO tag and raises the upsell. */}
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        { value: 'hero', label: t('design.styleHero'), desc: t('onboardingFlow.styleHeroDesc') },
                        { value: 'full_bleed', label: t('design.styleFullBleed'), desc: t('onboardingFlow.styleFullBleedDesc') },
                        { value: 'sheet', label: t('design.styleSheet'), desc: t('design.styleSheetDesc') },
                        { value: 'band', label: t('design.styleBand'), desc: t('design.styleBandDesc') },
                      ] as const).map((s) => {
                        const selected = shownPageStyle === s.value;
                        const locked = (s.value === 'sheet' && sheetLocked) || (s.value === 'band' && bandLocked);
                        const lockFeature = s.value === 'band' ? 'storefrontPieces' : 'sheetStyle';
                        return (
                          <button
                            key={s.value}
                            type="button"
                            data-testid={`page-style-${s.value}`}
                            aria-pressed={selected}
                            onClick={() => (locked ? planLock.upsell(lockFeature) : savePageStyle(s.value))}
                            className={`flex min-w-0 flex-col items-start gap-1 rounded-xl border-2 px-2.5 py-3 text-left transition-all ${selected ? 'border-[#C9A55C] bg-[#C9A55C]/10' : 'border-white/10 hover:border-white/30'}`}
                          >
                            <span className={`inline-flex flex-wrap items-center gap-1 text-xs font-semibold ${selected ? 'text-[#C9A55C]' : 'text-white/80'}`}>
                              {s.label}
                              {locked && <PlanLockTag hint={planLock.hint(lockFeature)} />}
                            </span>
                            <span className="text-[10px] leading-snug text-white/40">{s.desc}</span>
                          </button>
                        );
                      })}
                    </div>
                    {pagesEnabled && (
                      <p className="text-white/40 text-[11px] mt-1.5">
                        {t('design.pageStylePerPage')}
                      </p>
                    )}
                  </div>

                  {/* SHEET.LOOK.1 — Panel edge: only while the page is a Sheet. */}
                  {currentPageStyle === 'sheet' && !sheetLocked && (
                    <div data-testid="sheet-edge">
                      <div className="flex items-center gap-2 mb-2">
                        <p className="text-white/70 text-xs font-semibold">{t('design.sheetEdge')}</p>
                      </div>
                      <div className="flex w-full rounded-xl bg-white/5 p-1 gap-1">
                        {(['straight', 'round', 'fade'] as const).map((edge) => (
                          <button
                            key={edge}
                            type="button"
                            aria-pressed={sheetEdge === edge}
                            onClick={() => saveSheetEdge(edge)}
                            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${sheetEdge === edge ? 'bg-[#C9A55C] text-[#0e0c09]' : 'text-white/70'}`}
                          >
                            {t(`design.sheetEdge.${edge}`)}
                          </button>
                        ))}
                      </div>
                      <p className="text-white/40 text-[11px] mt-1.5">{t('design.sheetEdgeHint')}</p>
                    </div>
                  )}

                  {/* Enable second page — Pro feature */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <p className="text-white/70 text-xs font-semibold">{t('dashboard.pages.secondPage')}</p>
                      {!canTwoPages && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#C9A55C]/15 text-[#C9A55C] text-[10px] font-bold px-2 py-0.5">
                          <Lock className="h-2.5 w-2.5" /> PRO
                        </span>
                      )}
                    </div>
                    <div className="flex w-full rounded-xl bg-white/5 p-1 gap-1">
                      <button
                        onClick={() => setPageEnabled(false)}
                        className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${!pagesEnabled ? 'bg-[#C9A55C] text-[#0e0c09]' : 'text-white/70'}`}
                      >
                        {t('dashboard.off')}
                      </button>
                      <button
                        onClick={() =>
                          canTwoPages
                            ? setPageEnabled(true)
                            : showUpsell(
                                t('dashboard.pages.twoPagesProTitle'),
                                t('dashboard.pages.twoPagesProDesc'),
                              )
                        }
                        aria-disabled={!canTwoPages}
                        className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1 ${pagesEnabled ? 'bg-[#C9A55C] text-[#0e0c09]' : canTwoPages ? 'text-white/70' : 'text-white/30'}`}
                      >
                        {!canTwoPages && <Lock className="h-3 w-3" />}
                        {t('dashboard.on')}
                      </button>
                    </div>
                    <p className="text-white/40 text-[11px] mt-1.5">
                      {canTwoPages
                        ? t('dashboard.pages.secondPageOnHint')
                        : t('dashboard.pages.secondPageOffHint')}
                    </p>
                  </div>

                  {pagesEnabled && (
                    <>
                      {/* Page labels */}
                      <div className="space-y-3">
                        <div>
                          <label className="text-white/40 text-[10px] block mb-1">{t('dashboard.pages.page1Label')}</label>
                          <input
                            type="text"
                            value={page1LabelDraft}
                            maxLength={24}
                            placeholder={t('dashboard.pages.page1Placeholder')}
                            onChange={(e) => setPage1LabelDraft(e.target.value)}
                            onBlur={() => setPageLabel('page1', page1LabelDraft)}
                            className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#C9A55C]/50 truncate"
                          />
                        </div>
                        <div>
                          <label className="text-white/40 text-[10px] block mb-1">{t('dashboard.pages.page2Label')}</label>
                          <input
                            type="text"
                            value={page2LabelDraft}
                            maxLength={24}
                            placeholder={t('dashboard.pages.page2Placeholder')}
                            onChange={(e) => setPage2LabelDraft(e.target.value)}
                            onBlur={() => setPageLabel('page2', page2LabelDraft)}
                            className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#C9A55C]/50 truncate"
                          />
                        </div>
                      </div>

                      {/* Page 2 hero source */}
                      <div>
                        <p className="text-white/70 text-xs font-semibold mb-2">{t('dashboard.pages.page2Hero')}</p>
                        <div className="flex w-full rounded-xl bg-white/5 p-1 gap-1">
                          <button
                            onClick={() => setHeroInherit(false)}
                            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${!heroInherit ? 'bg-[#C9A55C] text-[#0e0c09]' : 'text-white/70'}`}
                          >
                            {t('dashboard.pages.heroOwn')}
                          </button>
                          <button
                            onClick={() => setHeroInherit(true)}
                            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${heroInherit ? 'bg-[#C9A55C] text-[#0e0c09]' : 'text-white/70'}`}
                          >
                            {t('dashboard.pages.heroSame')}
                          </button>
                        </div>
                        <p className="text-white/40 text-[11px] mt-1.5">
                          {heroInherit
                            ? t('dashboard.pages.heroInheritOnHint')
                            : t('dashboard.pages.heroInheritOffHint')}
                        </p>
                      </div>
                    </>
                  )}

                  {/* FIX.P2: single reset action — the four alternate presets
                      were retired. Resets the active page to the Default block
                      set, preserving the header social blocks. */}
                  <div>
                    <p className="text-white/70 text-xs font-semibold mb-1">{t('pages.resetHeading')}</p>
                    <p className="text-white/40 text-[11px] mb-2">{t('pages.resetDesc')}</p>
                    {pendingPreset && (
                      <div className="rounded-xl border border-[#C9A55C]/40 bg-[#C9A55C]/10 p-3 mb-2 space-y-2">
                        <p className="text-white text-xs">{t('pages.resetConfirm')}</p>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setPendingPreset(null)}
                            className="flex-1 py-2 rounded-lg text-xs font-semibold border border-white/15 text-white/80"
                          >
                            {t('pages.resetCancel')}
                          </button>
                          <button
                            onClick={() => applyPreset(DEFAULT_PRESET_KEY)}
                            className="flex-1 py-2 rounded-lg text-xs font-bold bg-[#C9A55C] text-[#0e0c09]"
                          >
                            {t('pages.resetConfirmYes')}
                          </button>
                        </div>
                      </div>
                    )}
                    <button
                      onClick={() => setPendingPreset(DEFAULT_PRESET_KEY)}
                      className="w-full text-left bg-white/5 rounded-xl px-3 py-2.5 hover:bg-white/10 transition-colors"
                    >
                      <p className="text-sm font-semibold text-white truncate">{t('pages.resetAction')}</p>
                      <p className="text-[11px] text-white/50">{t('pages.resetActionDesc')}</p>
                    </button>
                  </div>
                </div>
              ) : pixelsOpen ? (
                <TrackingPixelsEditor />
              ) : snapshotsOpen ? (
                <SnapshotsEditor pageId={pageId} onRestored={onRefresh} />
              ) : desktopViewOpen ? (
                <DesktopViewEditor pageId={pageId} themeJson={themeJson} onRefresh={onRefresh} />
              ) : brandKitOpen ? (
                <BrandKitEditor pageId={pageId} onRefresh={onRefresh} />
              ) : fontsOpen ? (
                <FontsEditor pageId={pageId} themeJson={themeJson} onRefresh={onRefresh} onDraftChange={onHeaderDraftChange} />
              ) : nameFxOpen ? (
                // Fills the scrollport so the footer's mt-auto has room to push
                // against. gap-6 replaces space-y-6 deliberately: space-y sets
                // margin-top at (0,3,0) specificity and would out-rank mt-auto.
                <div className="dark text-foreground flex min-h-full flex-col gap-6 px-4 pt-4">
                  <div className="flex w-full rounded-xl bg-white/5 p-1 gap-1">
                    {TYPO_TABS.map((tab) => (
                      <button
                        key={tab.key}
                        onClick={() => setTypoTab(tab.key)}
                        className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${typoTab === tab.key ? 'bg-[#C9A55C] text-[#0e0c09]' : 'text-white/70'}`}
                      >
                        {t(tab.labelKey)}
                      </button>
                    ))}
                  </div>

                  {typoTab === 'name' && (
                    <div className="space-y-5">
                      <div>
                        <label className="text-white/40 text-[10px] block mb-1">{t('typoHub.displayName')}</label>
                        <input
                          type="text"
                          value={nameDraft}
                          maxLength={50}
                          onChange={(e) => setNameDraft(e.target.value)}
                          style={{ fontFamily: resolveNameFontFamily(resolveLook(themeJson, selectedMode ?? 'page1', planLock.lookPlan).nameFont) }}
                          className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#C9A55C]/50 truncate"
                        />
                      </div>
                      {/* TL.HANDLE.2 — Username. Draft-only like every hub control;
                          Keep commits it through change_handle. */}
                      <div>
                        <label className="text-white/40 text-[10px] block mb-1">{t('typoHub.username')}</label>
                        <div
                          className={`flex items-center w-full bg-white/5 border rounded-xl px-3 ${
                            handleError || handleStatus === 'taken' ? 'border-red-500' : 'border-white/10 focus-within:border-[#C9A55C]/50'
                          }`}
                        >
                          <span className="text-sm text-white/40 mr-0.5 shrink-0">@</span>
                          <input
                            type="text"
                            data-testid="hub-username"
                            value={handleDraft}
                            maxLength={30}
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            onChange={(e) => setHandleDraft(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30))}
                            className="min-w-0 flex-1 bg-transparent py-2 text-sm text-white placeholder:text-white/30 focus:outline-none truncate"
                          />
                        </div>
                        {handleChanged && (
                          <div className="mt-1.5 space-y-1">
                            <p data-testid="hub-username-status" className="flex items-center gap-1.5 text-xs">
                              {handleError === 'reserved' ? (
                                <span className="flex items-center gap-1.5 text-red-400"><X className="w-3 h-3 shrink-0" />{t('onboardingFlow.usernameReserved')}</span>
                              ) : handleError === 'format' ? (
                                <span className="flex items-center gap-1.5 text-red-400"><X className="w-3 h-3 shrink-0" />{t('onboardingFlow.usernameFormat')}</span>
                              ) : handleStatus === 'checking' ? (
                                <span className="flex items-center gap-1.5 text-white/40"><Loader2 className="w-3 h-3 shrink-0 animate-spin" />{t('onboardingFlow.checkingAvailability')}</span>
                              ) : handleStatus === 'available' ? (
                                <span className="flex items-center gap-1.5 text-green-400"><Check className="w-3 h-3 shrink-0" />{t('onboardingFlow.available')}</span>
                              ) : handleStatus === 'taken' ? (
                                <span className="flex items-center gap-1.5 text-red-400"><X className="w-3 h-3 shrink-0" />{t('onboardingFlow.usernameTaken')}</span>
                              ) : null}
                            </p>
                            {handleStatus === 'taken' && handleSuggestions.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {handleSuggestions.map((s) => (
                                  <button
                                    key={s}
                                    type="button"
                                    data-testid="hub-username-suggestion"
                                    onClick={() => setHandleDraft(s)}
                                    className="max-w-full truncate rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-xs text-white/80 hover:border-[#C9A55C]/50"
                                  >
                                    @{s}
                                  </button>
                                ))}
                              </div>
                            )}
                            <p className="text-xs text-white/50">{t('typoHub.usernameWarn')}</p>
                          </div>
                        )}
                      </div>
                      {/* POSTER.LOOK.1 — the short line drawn beside the @handle
                          (look.options.roleText). Shown only on a page whose look has
                          that line on; draft-only like every hub control, Save writes it. */}
                      {resolveLook(themeJson, selectedMode ?? 'page1', planLock.lookPlan).roleLine !== 'off' && (
                        <div>
                          <label htmlFor="hub-role-text" className="text-white/40 text-[10px] block mb-1">{t('typoHub.roleText')}</label>
                          <input
                            id="hub-role-text"
                            type="text"
                            data-testid="hub-role-text"
                            value={arrangementDraft.roleText}
                            maxLength={ROLE_TEXT_MAX}
                            onChange={(e) => patchArrangement({ roleText: e.target.value })}
                            className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#C9A55C]/50 truncate"
                          />
                        </div>
                      )}
                      {/* TP.F4 — Show @handle, then where it sits (hidden while it is
                          off). Draft-only like every hub control; Save writes them. */}
                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor="hub-show-handle" className="min-w-0 text-white/40 text-[10px]">{t('typoHub.showHandle')}</label>
                        <Switch
                          id="hub-show-handle"
                          checked={arrangementDraft.showHandle !== 'off'}
                          onCheckedChange={(v) => patchArrangement({ showHandle: v ? 'on' : 'off' })}
                          aria-label={t('typoHub.showHandle')}
                        />
                      </div>
                      {/* EDITOR.LINK.1 — the Save contact button in the page's header
                          row. Free; draft-only like its neighbour, Save writes it. */}
                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor="hub-show-save-contact" className="min-w-0 text-white/40 text-[10px]">{t('typoHub.showSaveContact')}</label>
                        <Switch
                          id="hub-show-save-contact"
                          checked={arrangementDraft.saveContact !== 'off'}
                          onCheckedChange={(v) => patchArrangement({ saveContact: v ? 'on' : 'off' })}
                          aria-label={t('typoHub.showSaveContact')}
                        />
                      </div>
                      {/* NAME.MOVE.1: a moved name has no line to share, so the row
                          hides, as it does when the handle is off. */}
                      {arrangementDraft.showHandle !== 'off'
                        && !(arrangementDraft.namePlacement === 'photo' && !planLock.lookLocked('namePlacement', 'photo')) && (
                        <div>
                          <p className="text-white/40 text-[10px] mb-1">{t('typoHub.handlePosition')}</p>
                          <div className="grid grid-cols-2 gap-2">
                            {([['under', 'typoHub.handleUnder'], ['beside', 'typoHub.handleBeside']] as const).map(([v, labelKey]) => (
                              <button key={v} type="button" aria-pressed={arrangementDraft.handlePosition === v}
                                onClick={() => patchArrangement({ handlePosition: v })}
                                className={hubChipClass(arrangementDraft.handlePosition === v)}>
                                {t(labelKey)}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <div>
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="text-white/40 text-[10px]">{t('typoHub.nameSize')}</span>
                          <span className="text-white/40 text-[10px]">{nameSizeDraft}px</span>
                        </div>
                        <input
                          type="range" min={20} max={40} step={1} value={nameSizeDraft}
                          onChange={(e) => setNameSizeDraft(Number(e.target.value))}
                          className="w-full accent-[#C9A55C]"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="text-white/40 text-[10px]">{t('typoHub.handleSize')}</span>
                          <span className="text-white/40 text-[10px]">{handleSizeDraft}px</span>
                        </div>
                        <input
                          type="range" min={10} max={20} step={1} value={handleSizeDraft}
                          onChange={(e) => setHandleSizeDraft(Number(e.target.value))}
                          className="w-full accent-[#C9A55C]"
                        />
                      </div>
                      {/* HDR.SPACE.2 — the three header gaps, same slider conventions
                          as the size rows above. Live via the L4 header draft. */}
                      <div className="pt-4 border-t border-white/10 space-y-5">
                        <p className="text-white/60 text-[11px] font-semibold uppercase tracking-wide">{t('typoHub.spacing')}</p>
                        {([
                          { labelKey: 'typoHub.spacingNameHandle', min: -6, max: 12, value: spacingNameHandleDraft, set: setSpacingNameHandleDraft },
                          { labelKey: 'typoHub.spacingHandleIcons', min: 0, max: 20, value: spacingHandleIconsDraft, set: setSpacingHandleIconsDraft },
                          { labelKey: 'typoHub.spacingIconsContent', min: 0, max: 24, value: spacingIconsContentDraft, set: setSpacingIconsContentDraft },
                        ] as const).map((row) => (
                          <div key={row.labelKey}>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-white/40 text-[10px]">{t(row.labelKey)}</span>
                              <span className="text-white/40 text-[10px]">{row.value}px</span>
                            </div>
                            <input
                              type="range" min={row.min} max={row.max} step={1} value={row.value}
                              aria-label={t(row.labelKey)}
                              onChange={(e) => row.set(Number(e.target.value))}
                              className="w-full accent-[#C9A55C]"
                            />
                          </div>
                        ))}
                        <p className="text-white/30 text-[10px]">{t('typoHub.spacingHint')}</p>
                      </div>
                    </div>
                  )}

                  {/* TP.F4 — Layout: the name's alignment. The 'below' placement
                      is reachable only by a stored value. One column; chips in the
                      Effects tab's style.
                      NAME.MOVE.1 — the movable name (Pro): Alignment gains Right,
                      then Name position (Default, a height slider, Top / Middle /
                      Bottom) and Name size. Draft-only like every hub control.
                      An owner without premiumThemes is locked to Default: the Pro
                      controls are dimmed with a lock, and a tap raises the upsell
                      and changes nothing. Saved Pro values show pressed and locked;
                      Default, Left, Center and Normal always work. */}
                  {typoTab === 'layout' && (() => {
                    const placed = arrangementDraft.namePlacement === 'photo';
                    const height = placed ? Number(arrangementDraft.nameY) : 0;
                    const size = placed && (arrangementDraft.nameScale === 'large' || arrangementDraft.nameScale === 'poster')
                      ? arrangementDraft.nameScale : 'normal';
                    // One lock for all of it: the plan lacks the look (never while it loads).
                    const locked = planLock.lookLocked('namePlacement', 'photo');
                    const pro = (patch: Partial<HubArrangement>) => (locked ? planLock.upsell('moveName') : patchArrangement(patch));
                    const chip = (testId: string, label: string, active: boolean, isPro: boolean, onTap: () => void) => (
                      <button key={testId} type="button" data-testid={testId} aria-pressed={active}
                        data-locked={isPro && locked ? 'true' : undefined}
                        title={isPro && locked ? planLock.hint('moveName') : undefined}
                        onClick={onTap}
                        className={`${hubChipClass(active)} flex min-w-0 items-center justify-center gap-1 ${isPro && locked ? 'opacity-50' : ''}`}>
                        {isPro && locked && <Lock className="h-3 w-3 flex-shrink-0" />}
                        <span className="min-w-0 truncate">{label}</span>
                      </button>
                    );
                    return (
                      <div className="space-y-5" data-name-layout="">
                        <div>
                          <p className="text-xs uppercase tracking-widest text-white/50 mb-2">{t('typoHub.alignment')}</p>
                          <div className="grid grid-cols-3 gap-2">
                            {([['left', 'typoHub.alignLeft'], ['center', 'typoHub.alignCenter'], ['right', 'typoHub.alignRight']] as const).map(([v, labelKey]) =>
                              chip(`name-align-${v}`, t(labelKey), arrangementDraft.nameAlign === v, v === 'right',
                                () => (v === 'right' ? pro({ nameAlign: v }) : patchArrangement({ nameAlign: v }))))}
                          </div>
                        </div>
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <p className="min-w-0 truncate text-xs uppercase tracking-widest text-white/50">{t('typoHub.namePosition')}</p>
                            {locked && (
                              <button type="button" data-testid="name-pos-pro" className="flex-shrink-0" onClick={() => planLock.upsell('moveName')}>
                                <PlanLockTag hint={planLock.hint('moveName')} />
                              </button>
                            )}
                          </div>
                          <div className="space-y-3">
                            <div className="grid grid-cols-1">
                              {chip('name-pos-default', t('typoHub.positionDefault'), !placed, false,
                                () => { if (placed) patchArrangement({ namePlacement: 'page', nameY: '0', nameScale: 'normal' }); })}
                            </div>
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-0.5">
                                <span className="min-w-0 truncate text-white/40 text-[10px]">{t('typoHub.positionHeight')}</span>
                                <span data-testid="name-pos-value" className="flex-shrink-0 text-white/40 text-[10px]">
                                  {placed ? `${height}%` : t('typoHub.positionDefault')}
                                </span>
                              </div>
                              <div className="relative">
                                <input
                                  type="range" min={0} max={100} step={1} value={height}
                                  data-testid="name-pos-slider"
                                  data-locked={locked ? 'true' : undefined}
                                  disabled={locked}
                                  aria-label={t('typoHub.positionHeight')}
                                  onChange={(e) => pro({ namePlacement: 'photo', nameY: String(Number(e.target.value)) })}
                                  className={`block w-full accent-[#C9A55C] ${locked ? 'opacity-50' : ''}`}
                                />
                                {/* A disabled range takes no tap: this takes it, for the upsell. */}
                                {locked && (
                                  <button type="button" aria-label={planLock.hint('moveName')} title={planLock.hint('moveName')}
                                    onClick={() => planLock.upsell('moveName')} className="absolute inset-0 w-full" />
                                )}
                              </div>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              {([['top', 'typoHub.positionTop', 100], ['middle', 'typoHub.positionMiddle', 50], ['bottom', 'typoHub.positionBottom', 0]] as const).map(([v, labelKey, to]) =>
                                chip(`name-pos-${v}`, t(labelKey), placed && height === to, true,
                                  () => pro({ namePlacement: 'photo', nameY: String(to) })))}
                            </div>
                          </div>
                        </div>
                        <div>
                          <p className="text-xs uppercase tracking-widest text-white/50 mb-2">{t('typoHub.nameScale')}</p>
                          <div className="grid grid-cols-3 gap-2">
                            {([['normal', 'typoHub.scaleNormal'], ['large', 'typoHub.scaleLarge'], ['poster', 'typoHub.scalePoster']] as const).map(([v, labelKey]) =>
                              chip(`name-size-${v}`, t(labelKey), size === v, v !== 'normal',
                                () => (v === 'normal'
                                  ? patchArrangement({ nameScale: v })
                                  // Large or Poster on an un-moved name moves it to Bottom first.
                                  : pro(placed ? { nameScale: v } : { nameScale: v, namePlacement: 'photo', nameY: '0' }))))}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* COLOR.PICK.1 — two chips choose the draft, ONE shared picker
                      colours it, three quick colours under it. Draft-only like
                      every hub control: the single write lives in handleHubSave. */}
                  {typoTab === 'color' && (() => {
                    const draft = colorTarget === 'name' ? nameColorDraft : handleColorDraft;
                    const setDraft = colorTarget === 'name' ? setNameColorDraft : setHandleColorDraft;
                    const shown = swatchHex(draft);
                    const pickerValue = colorEcho && sixDigitHex(colorEcho) === shown.toLowerCase() ? colorEcho : shown;
                    const pick = (c: string) => {
                      setColorEcho(c);
                      setDraft(sixDigitHex(c) + (colorTarget === 'handle' ? alphaSuffix(draft) : ''));
                    };
                    return (
                      <div className="space-y-5">
                        <div className="grid grid-cols-2 gap-2">
                          {([['name', 'typoHub.nameColor'], ['handle', 'typoHub.handleColor']] as const).map(([v, labelKey]) => (
                            <button key={v} type="button" aria-pressed={colorTarget === v}
                              onClick={() => { setColorTarget(v); setColorEcho(null); }}
                              className={`${hubChipClass(colorTarget === v)} truncate`}>
                              {t(labelKey)}
                            </button>
                          ))}
                        </div>
                        <InlineColorPicker value={pickerValue} onChange={pick} />
                        <div className="grid grid-cols-3 gap-2">
                          {QUICK_COLOURS.map(([label, c]) => (
                            <button key={label} type="button" aria-pressed={shown.toLowerCase() === c}
                              onClick={() => pick(c)}
                              className={`${hubChipClass(shown.toLowerCase() === c)} truncate`}>
                              {t(`dashboard.textFx.color${label}`)}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {typoTab === 'effects' && (() => {
                    const fx = fxDraft;
                    const fxType = fx.type || 'none';
                    // Draft-only: the single write lives in handleHubSave.
                    const patchFx = (patch: Partial<HubSeed['textEffect']>) =>
                      setFxDraft((prev) => ({ ...prev, ...patch }));
                    return (
                      <>
                        <div>
                          <p className="text-xs uppercase tracking-widest text-white/50 mb-2">{t('dashboard.style')}</p>
                          <div className="grid grid-cols-3 gap-2">
                            {(['none', 'shadow', 'outline'] as const).map((k) => (
                              <button key={k} onClick={() => patchFx({ type: k })}
                                className={`rounded-xl border-2 px-3 py-2.5 text-sm font-semibold capitalize transition-all ${fxType === k ? 'border-[#C9A55C] bg-black/30 text-white' : 'border-white/10 text-white/60 hover:border-white/25'}`}>
                                {t(`dashboard.textFx.effect${k.charAt(0).toUpperCase()}${k.slice(1)}`)}
                              </button>
                            ))}
                          </div>
                        </div>
                        {fxType === 'shadow' && (
                          <div>
                            <p className="text-xs uppercase tracking-widest text-white/50 mb-2">{t('dashboard.textFx.shadowStrength')}</p>
                            <input type="range" min={10} max={100} step={5}
                              value={typeof fx.intensity === 'number' ? fx.intensity : 60}
                              onChange={(e) => patchFx({ intensity: Number(e.target.value) })}
                              className="w-full accent-[#C9A55C]" />
                          </div>
                        )}
                        {fxType === 'outline' && (
                          <>
                            <div>
                              <p className="text-xs uppercase tracking-widest text-white/50 mb-2">{t('dashboard.textFx.outlineWidth')}</p>
                              <div className="grid grid-cols-3 gap-2">
                                {([['S', 1], ['M', 2], ['L', 3]] as const).map(([label, w]) => (
                                  <button key={label} onClick={() => patchFx({ width: w })}
                                    className={`rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition-all ${(fx.width || 2) === w ? 'border-[#C9A55C] bg-black/30 text-white' : 'border-white/10 text-white/60 hover:border-white/25'}`}>
                                    {label}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div>
                              <p className="text-xs uppercase tracking-widest text-white/50 mb-2">{t('dashboard.textFx.outlineColor')}</p>
                              <div className="grid grid-cols-3 gap-2">
                                {([['Black', '#000000'], ['White', '#FFFFFF'], ['Gold', '#C9A55C']] as const).map(([label, c]) => (
                                  <button key={label} onClick={() => patchFx({ color: c })}
                                    className={`rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition-all ${(fx.color || '#000000') === c ? 'border-[#C9A55C] bg-black/30 text-white' : 'border-white/10 text-white/60 hover:border-white/25'}`}>
                                    {t(`dashboard.textFx.color${label}`)}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </>
                        )}
                        <p className="text-xs text-white/40">{t('dashboard.textFx.appliesTo')}</p>
                      </>
                    );
                  })()}

                  {/* Every tab edits the draft; this is the only way to commit it.
                      mt-auto parks it on the bottom edge when a tab is short;
                      sticky keeps it reachable when a tab is long. */}
                  <div className="sticky bottom-0 z-10 mt-auto -mx-4 px-4 flex gap-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-[#0e0c09]">
                    <button
                      onClick={handleHubCancel}
                      className="flex-1 h-12 rounded-xl bg-white/10 border border-white/20 text-white hover:bg-white/20 font-semibold text-sm"
                    >
                      {t('typoHub.cancel')}
                    </button>
                    <button
                      onClick={handleHubSave}
                      disabled={!hubDirty || hubSaving || handleBlocksSave}
                      className="flex-1 h-12 rounded-xl bg-[#C9A55C] text-[#0e0c09] hover:bg-[#C9A55C]/90 font-semibold text-sm disabled:opacity-40"
                    >
                      {t('typoHub.save')}
                    </button>
                  </div>
                </div>
              ) : videoProfileOpen ? (
                <div className="dark text-foreground px-4 pt-4 pb-8 space-y-5">
                  {/* Pinned, hero-sized preview — stays in view while the sliders below scroll.
                      FIX.MEDIA.1: ONE frame, at the LIVE container aspect, empty or
                      populated — the shape must not jump when a video loads, and it
                      must be the shape that actually publishes. The whole frame is the
                      upload affordance; Change/Remove below stay for discoverability. */}
                  <div className="sticky top-0 z-10 -mx-4 px-4 pt-1 pb-3 bg-[#0e0c09]">
                    <button
                      type="button"
                      ref={heroPreviewRef}
                      data-testid="hero-video-frame"
                      onClick={() => videoInputRef.current?.click()}
                      aria-label={heroVideoUrl ? t('dashboard.hero.changeVideo') : t('dashboard.hero.addVideo')}
                      // FIX.MEDIA.1c: no border on this element — it is the box
                      // useElementAspect measures AND the containing block the
                      // resolver's percentages paint into. A border would shrink
                      // the containing block 2px inside the measured shape and
                      // skew the rectangle; the hairline lives on the overlay
                      // span below instead.
                      className={`relative block mx-auto rounded-2xl overflow-hidden bg-[#0e0c09] ${heroVideoUrl ? '' : 'bg-white/5'}`}
                      style={{
                        aspectRatio: String(heroPreviewTargetAspect),
                        // Height-capped, then width follows the aspect — so the
                        // frame never overflows the narrow panel at either shape.
                        width: `min(100%, ${Math.round(heroPreviewTargetAspect * 340)}px)`,
                      }}
                    >
                      {heroVideoUrl ? (
                        <HeroVideo
                          src={heroVideoUrl}
                          fit="fill"
                          framing={heroVideoFramingDraft}
                          containerAspect={heroPreviewAspect}
                          playbackMode={heroPlaybackMode}
                          audioMode={heroAudioMode}
                          voiceoverUrl={heroCfg.voiceover || ''}
                        />
                      ) : (
                        <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4">
                          <Camera className="h-8 w-8 text-white/25" />
                          <span className="text-white/40 text-xs text-center">{t('dashboard.hero.noVideo')}</span>
                        </span>
                      )}
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 rounded-2xl ${heroVideoUrl ? 'border border-white/10' : 'border border-dashed border-white/20'}`}
                      />
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => videoInputRef.current?.click()}
                      className="flex-1 py-3 rounded-xl bg-[#C9A55C] text-[#0e0c09] font-bold text-sm"
                    >
                      {heroVideoUrl ? t('dashboard.hero.changeVideo') : t('dashboard.hero.addVideo')}
                    </button>
                    {heroVideoUrl && (
                      <button
                        onClick={handleVideoRemove}
                        className="px-4 py-3 rounded-xl border border-white/15 text-white/80 font-semibold text-sm"
                      >
                        {t('dashboard.hero.remove')}
                      </button>
                    )}
                  </div>
                  <p className="text-white/40 text-[11px] -mt-3">
                    {t('dashboard.hero.bestResults')}
                  </p>
                  {/* FIX.MEDIA.1 supersedes PHOTO.ROUTE.1's photo button here:
                      a photo's home is the camera icon on the hero preview, and a
                      second door into the same flow from the video menu read as
                      redundant. The checklist's profileMedia row routes to this
                      menu; the camera takes it from here. */}
                  {heroVideoUrl && (
                    <>
                      <div>
                        <p className="text-white/70 text-xs font-semibold mb-2">{t('dashboard.hero.sound')}</p>
                        <div className="flex w-full rounded-xl bg-white/5 p-1 gap-1">
                          <button
                            onClick={() => saveHeroConfig({ audio: 'silent' })}
                            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${heroAudioMode === 'silent' ? 'bg-[#C9A55C] text-[#0e0c09]' : 'text-white/70'}`}
                          >
                            {t('dashboard.hero.silent')}
                          </button>
                          <button
                            onClick={() => saveHeroConfig({ audio: 'clip' })}
                            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${heroAudioMode === 'clip' ? 'bg-[#C9A55C] text-[#0e0c09]' : 'text-white/70'}`}
                          >
                            {t('dashboard.hero.clipSound')}
                          </button>
                        </div>
                        <p className="text-white/40 text-[11px] mt-1.5">
                          {heroAudioMode === 'clip'
                            ? t('dashboard.hero.soundClipHint')
                            : t('dashboard.hero.soundSilentHint')}
                        </p>
                      </div>
                      <div>
                        <p className="text-white/70 text-xs font-semibold mb-2">{t('dashboard.hero.playback')}</p>
                        <div className="flex w-full rounded-xl bg-white/5 p-1 gap-1">
                          <button
                            onClick={() => saveHeroConfig({ playback: 'once' })}
                            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${heroPlaybackMode === 'once' ? 'bg-[#C9A55C] text-[#0e0c09]' : 'text-white/70'}`}
                          >
                            {t('dashboard.hero.once')}
                          </button>
                          <button
                            onClick={() => saveHeroConfig({ playback: 'loop' })}
                            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${heroPlaybackMode === 'loop' ? 'bg-[#C9A55C] text-[#0e0c09]' : 'text-white/70'}`}
                          >
                            {t('dashboard.hero.loop')}
                          </button>
                          <button
                            onClick={() => saveHeroConfig({ playback: 'bounce' })}
                            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${heroPlaybackMode === 'bounce' ? 'bg-[#C9A55C] text-[#0e0c09]' : 'text-white/70'}`}
                          >
                            {t('dashboard.hero.bounce')}
                          </button>
                        </div>
                        <p className="text-white/40 text-[11px] mt-1.5">
                          {heroPlaybackMode === 'once'
                            ? t('dashboard.hero.playbackOnceHint')
                            : heroPlaybackMode === 'loop'
                            ? t('dashboard.hero.playbackLoopHint')
                            : t('dashboard.hero.playbackBounceHint')}
                        </p>
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-white/70 text-xs font-semibold">{t('dashboard.hero.positionZoom')}</p>
                          <button
                            onClick={() => {
                              setVideoScale(1); setVideoPosX(50); setVideoPosY(50);
                              if (videoPosTimer.current) clearTimeout(videoPosTimer.current);
                              saveHeroConfig({ videoPos: { scale: 1, posX: 50, posY: 50 } });
                            }}
                            className="text-[#C9A55C] text-[11px] font-semibold"
                          >
                            {t('dashboard.hero.reset')}
                          </button>
                        </div>
                        <div className="space-y-3">
                          <div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-white/40 text-[10px]">{t('dashboard.hero.zoom')}</span>
                              <span className="text-white/40 text-[10px]">{videoScale === 1 ? t('dashboard.hero.zoomFill') : `${videoScale.toFixed(2)}×`}</span>
                            </div>
                            <input
                              type="range" min={0.5} max={2.5} step={0.01} value={videoScale}
                              onChange={(e) => { const raw = Number(e.target.value); const v = Math.abs(raw - 1) < 0.04 ? 1 : raw; setVideoScale(v); persistVideoPos({ scale: v, posX: videoPosX, posY: videoPosY }); }}
                              className="w-full accent-[#C9A55C]"
                            />
                          </div>
                          <div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-white/40 text-[10px]">{t('dashboard.hero.left')}</span>
                              <span className="text-white/40 text-[10px]">{t('dashboard.hero.right')}</span>
                            </div>
                            <input
                              type="range" min={0} max={100} step={1} value={videoPosX}
                              onChange={(e) => { const v = Number(e.target.value); setVideoPosX(v); persistVideoPos({ scale: videoScale, posX: v, posY: videoPosY }); }}
                              className="w-full accent-[#C9A55C]"
                            />
                          </div>
                          <div>
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-white/40 text-[10px]">{t('dashboard.hero.top')}</span>
                              <span className="text-white/40 text-[10px]">{t('dashboard.hero.bottom')}</span>
                            </div>
                            <input
                              type="range" min={0} max={100} step={1} value={videoPosY}
                              onChange={(e) => { const v = Number(e.target.value); setVideoPosY(v); persistVideoPos({ scale: videoScale, posX: videoPosX, posY: v }); }}
                              className="w-full accent-[#C9A55C]"
                            />
                          </div>
                        </div>
                        <p className="text-white/40 text-[11px] mt-1.5">{t('dashboard.hero.positionHint')}</p>
                      </div>
                    </>
                  )}
                </div>
              ) : pageSetupOpen ? (
                <div className="dark text-foreground flex min-h-full flex-col">
                  <PageSetupWizard
                    pageId={pageId}
                    modeId={modeId}
                    activePageId={activePageId}
                    themeJson={themeJson}
                    onApply={onRefresh}
                    onClose={() => {
                      // Done/Cancel ends the run — a later open starts at Q1.
                      setWizardResume(null);
                      wizardReturnRef.current = false;
                      setPageSetupOpen(false);
                    }}
                    resume={wizardResume}
                    onReachDone={setWizardResume}
                    onOpenChecklistTarget={openChecklistTarget}
                    avatarUrl={avatarUrl}
                    heroVideoUrl={heroVideoUrl}
                  />
                </div>
              ) : galleryOpen && premiumOpen && premiumTheme ? (
                <PremiumThemeScreen
                  pageId={pageId}
                  activePageId={activePageId}
                  theme={premiumTheme}
                  exampleId={premiumOpen.exampleId}
                  onExampleChange={(exampleId) => setPremiumOpen({ themeId: premiumTheme.id, exampleId })}
                  onPreview={() => { onPremiumPreview?.(premiumOpen); handleClose(); }}
                  // Applied: close the panel, so the creator sees the page.
                  onApplied={() => { onRefresh(); handleClose(); }}
                  onRefresh={onRefresh}
                />
              ) : galleryOpen ? (
                <div className="dark text-foreground px-4 pb-8">
                  <TemplateGallery
                    pageId={pageId}
                    onApply={onRefresh}
                    modeId={modeId}
                    activePageId={activePageId}
                    themeJson={themeJson}
                    initialTab={galleryTab}
                    onOpenPremium={(themeId) => {
                      const theme = premiumThemeById(themeId);
                      if (!theme) return;
                      setGalleryTab('premium');
                      setPremiumOpen({ themeId: theme.id, exampleId: theme.examples[0].id });
                    }}
                  />
                </div>
              ) : designOpen ? (
                // Height-filling column: the editor inside claims the full
                // scrollport so its footer can sit on the true bottom edge.
                <div className="dark text-foreground flex min-h-full flex-col">
                  <DesignEditor
                    pageId={pageId}
                    themeJson={themeJson}
                    onUpdate={onRefresh}
                    displayName={displayName}
                    bio={bio}
                    avatarUrl={avatarUrl}
                    onThemeDraftChange={onThemeDraftChange}
                    onClose={() => setDesignOpen(false)}
                    activePageId={selectedMode}
                  />
                </div>
              ) : textBlocksOpen ? (
                // TEXT.1: two-level sub-panel. textEditingId set = the shared
                // TextBlockEditor for that block; null = the list of text blocks.
                // Save/Cancel/back returns to the list, which remounts and
                // refetches so add/edit/delete are reflected immediately.
                <div className="dark text-foreground flex min-h-full flex-col">
                  {textEditingId ? (
                    <TextBlockEditor
                      blockId={textEditingId}
                      open
                      onOpenChange={(o) => { if (!o) setTextEditingId(null); }}
                      onSave={onRefresh}
                      panelMode
                      onTitleDraftChange={onTitleDraftChange}
                      themeJson={themeJson}
                      activePageId={activePageId}
                      onHoursSave={saveBusinessHours}
                    />
                  ) : (
                    <TextBlocksPanel
                      modeId={modeId}
                      onRefresh={onRefresh}
                      onEdit={(id) => setTextEditingId(id)}
                      onToggle={onBlockToggle}
                    />
                  )}
                </div>
              ) : activeBlockId ? (
                // Same height-filling column. Editors that don't yet anchor
                // their footer (FOOTER.2) are unaffected: an auto-height root
                // still flows and overflows exactly as it did.
                <div className="dark text-foreground flex min-h-full flex-col">{renderEditor()}</div>
              ) : (
                // Footer-less branch: carries the bottom breathing room the
                // scroller's pb-8 used to hand out.
                <div className="pb-8">
                  {/* TL.SECT.2c: the Sections rail leads the panel — the page's
                      own blocks and their on/off state come before the catalog
                      of things you could add. Collapsible (session-remembered)
                      for anyone who wants the catalog back at the top. */}
                  <div className="dark text-foreground">
                    <button
                      type="button"
                      data-testid="sections-group-toggle"
                      onClick={() => setSectionsCollapsed((c) => !c)}
                      aria-expanded={!sectionsCollapsed}
                      className="flex w-full items-center justify-between px-4 pt-6 pb-3"
                    >
                      <span className="text-lg font-bold text-white">{t('dashboard.sections')}</span>
                      <ChevronDown
                        className={`h-5 w-5 flex-shrink-0 text-white/40 transition-transform ${sectionsCollapsed ? '-rotate-90' : ''}`}
                      />
                    </button>
                    {!sectionsCollapsed && renderSectionsRail()}
                  </div>
                  {sections.map((section) => (
                    <div key={section.labelKey}>
                      <p className="text-lg font-bold text-white px-4 pt-6 pb-3">
                        {t(section.labelKey)}
                      </p>
                      {section.rows.map((row) => (
                        <button
                          key={row.titleKey}
                          onClick={() => handleRowTap(row)}
                          className="w-full mx-4 mb-2 flex items-center gap-4 bg-white/5 rounded-2xl px-4 py-4 hover:bg-white/10 transition-colors"
                          style={{ width: 'calc(100% - 2rem)' }}
                        >
                          <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center flex-shrink-0">
                            {row.icon}
                          </div>
                          <div className="flex-1 text-left">
                            <p className="text-sm font-bold text-white flex items-center gap-1.5">
                              {t(row.titleKey)}
                              {row.proFeature && !rowUnlocked(row) && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#C9A55C]/15 text-[#C9A55C] text-[10px] font-bold px-1.5 py-0.5">
                                  <Lock className="h-2.5 w-2.5" /> PRO
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-white/50">{t(row.subtitleKey)}</p>
                          </div>
                          <Plus className="h-5 w-5 text-white/40 flex-shrink-0" />
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleVideoUpload(f); e.target.value = ''; }}
          />
        </>
      )}
    </AnimatePresence>
  );
}
