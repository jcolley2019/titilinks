import { lazy, Suspense, useState, useEffect, useMemo, useCallback } from 'react';
import { Helmet } from 'react-helmet-async';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { hopPath } from '@/lib/adult-gate';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Link as LinkIcon,
  ExternalLink,
  Share2,
} from 'lucide-react';
import type { Tables, Enums } from '@/integrations/supabase/types';
import { useEventTracking } from '@/hooks/useEventTracking';
import { PageLanguage, useLanguage } from '@/hooks/useLanguage';
import { RegionContext } from '@/hooks/useRegion';
import { readRegion, type Region } from '@/lib/region';
import { AdultGateModal } from '@/components/AdultGateModal';
import { getThemeWithDefaults, applyAutoContrast, resolveDesktopStageDeviceId, type ThemeJson } from '@/lib/theme-defaults';
import { pinsPhotoStyle, resolveEffectivePageStyle } from '@/lib/surface';
import { PAGE_SINGLETON_TYPES } from '@/lib/default-blocks';
import { stripSampleItems } from '@/lib/placeholder-item';
import { gateBlocksForVisitor, visiblePageCount } from '@/lib/plan-gate';
import { PageBackground } from '@/components/PageBackground';
import { StickyCtaBar } from '@/components/StickyCtaBar';
import { cn } from '@/lib/utils';
import { EditableProfileView } from '@/components/EditableProfileView';
import { TrackingPixels } from '@/components/TrackingPixels';
import { DesktopStage } from '@/components/DesktopStage';
import { PublicHeader } from '@/components/PublicHeader';
import { ensureUserFontFaces, fontsFromBrandJson } from '@/lib/user-fonts';
import { usePublicPageBranding } from '@/hooks/usePublicPageBranding';
import { can } from '@/lib/entitlements';
import { transformUrl } from '@/lib/media-url';
import { HERO_MAX_PX } from '@/lib/crop';
import { LoadErrorState } from '@/components/LoadErrorState';
import { retryRead } from '@/lib/retry-read';
import { parseHandleSegment } from '@/lib/link-versions';
import { resolveLook } from '@/lib/page-look';
import { BackToEditor } from '@/components/BackToEditor';
import { DOCK, dockedLinkId, findDockedLink, withoutDockedLink } from '@/lib/showcase';

// SHOWCASE.LOOK.1 — the docked link: only a page that docks one downloads it.
const DockedBar = lazy(() => import('@/components/DockedBar'));

type Page = Tables<'pages'>;
type Mode = Tables<'modes'>;
type Block = Tables<'blocks'>;
type BlockItem = Tables<'block_items'>;

type ModeType = Enums<'mode_type'>;
type RoutingReason = 'param' | 'utm' | 'referrer' | 'default';

interface BlockWithItems extends Block {
  items: BlockItem[];
}

interface ModeDetectionResult {
  mode: ModeType;
  reason: RoutingReason;
}

// FRAGILE.PUB.1: the page lookup and the content reads get three tries, each
// cut off at 5 s; the best-effort side reads (pixels, fonts) get one, cut off at 4 s.
const PUBLIC_READ = { attempts: 3, backoffMs: 400, attemptTimeoutMs: 5000 };
const SIDE_READ = { attempts: 1, attemptTimeoutMs: 4000 };

function detectMode(searchParams: URLSearchParams): ModeDetectionResult {
  // 1. Explicit page selector (?page=1 / ?page=2).
  const pageParam = searchParams.get('page');
  if (pageParam === '2') {
    return { mode: 'page2', reason: 'param' };
  }
  if (pageParam === '1') {
    return { mode: 'page1', reason: 'param' };
  }

  // 2. Referrer from social platforms -> Page 1.
  if (typeof document !== 'undefined' && document.referrer) {
    const referrer = document.referrer.toLowerCase();
    if (referrer.includes('tiktok.com') || referrer.includes('instagram.com')) {
      return { mode: 'page1', reason: 'referrer' };
    }
  }

  // 3. Default -> Page 1.
  return { mode: 'page1', reason: 'default' };
}

/** LOCALE.1: the page in its own language and on its own clock (theme_json.region);
 *  without one, in the visitor's, as ever. */
export default function PublicProfile() {
  const [region, setRegion] = useState<Region | null>(null);
  return (
    <PageLanguage language={region && region.pageLanguage !== 'visitor' ? region.pageLanguage : undefined}>
      <RegionContext.Provider value={region}>
        <PublicProfilePage onRegion={setRegion} />
      </RegionContext.Provider>
    </PageLanguage>
  );
}

function PublicProfilePage({ onRegion }: { onRegion: (region: Region | null) => void }) {
  // EDITOR.LINK.1 — the page at /handle also opens at /@handle, /$handle, …
  // (src/lib/link-versions.ts). The route param is parsed ONCE, here, and the
  // result is named `handle`, so every reader below receives the bare handle.
  // The address bar is not rewritten.
  const { handle: handleSegment } = useParams<{ handle: string }>();
  const { handle, linkVersion } = useMemo(() => {
    const parsed = handleSegment ? parseHandleSegment(handleSegment) : null;
    return { handle: parsed?.handle, linkVersion: parsed?.version ?? null };
  }, [handleSegment]);
  const { t } = useLanguage();
  const [searchParams] = useSearchParams();
  // EDITOR.LINK.1 — "Back to editor": only in a tab the editor opened. Decided
  // ONCE, on mount: the opener exists, is this origin (reading a cross-origin
  // opener throws) and sits under /dashboard. Visitors never get the element.
  const [openedByEditor] = useState(() => {
    try {
      const opener = window.opener as Window | null;
      return !!opener
        && opener.location.origin === window.location.origin
        && opener.location.pathname.startsWith('/dashboard');
    } catch {
      return false;
    }
  });
  // A click closes the tab; a browser that refuses leaves it open, and then the
  // tab itself goes to the editor.
  const backToEditor = useCallback(() => {
    window.close();
    window.setTimeout(() => {
      if (!window.closed) window.location.assign('/dashboard/editor');
    }, 200);
  }, []);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState<Page | null>(null);
  // PRICE.TRUTH.1 / PROMO.TOGGLE.1: page owner's plan + optional-badge toggle,
  // read through the same public security-definer RPC pattern as pixels/fonts
  // above. Fails toward { free, badge shown }.
  const ownerBranding = usePublicPageBranding(page?.id, handle);
  const [blocksByMode, setBlocksByMode] = useState<{ page1: BlockWithItems[]; page2: BlockWithItems[] }>({ page1: [], page2: [] });
  const [notFound, setNotFound] = useState(false);
  // FRAGILE.PUB.1 (audit P1): the page lookup itself never got an answer — not
  // the same as "no such page". Shows Retry, never the 404.
  const [loadFailed, setLoadFailed] = useState(false);
  // PIXELS.1: the page owner's tracking-pixel IDs, read through a public
  // security-definer RPC (profiles is owner-only, so an anon visitor can't
  // select them directly). Best-effort — a null result just means no pixels.
  const [pixelIds, setPixelIds] = useState<{ meta: string | null; tiktok: string | null; ga4: string | null }>({
    meta: null,
    tiktok: null,
    ga4: null,
  });
  const [stickyCtaByMode, setStickyCtaByMode] = useState<{ page1: boolean; page2: boolean }>({ page1: false, page2: false });
  // The page the URL or the visitor switcher asks for; `selectedMode` is the one that renders.
  const [requestedMode, setRequestedMode] = useState<'page1' | 'page2'>('page1');
  // The owner's page count: page 1 plus an optional page2 mode.
  const [pageCount, setPageCount] = useState(1);
  // TL.PLAN.ENFORCE.2: when the owner's plan shows one page, every request —
  // ?page=2 included — renders page 1.
  const selectedMode: 'page1' | 'page2' =
    visiblePageCount(ownerBranding.plan, pageCount) < 2 ? 'page1' : requestedMode;
  // Visitor switcher flips selectedMode → derive the active page's blocks + sticky CTA (no refetch).
  // TL.PLAN.ENFORCE.2 → TL.PUB.SAMPLES.1, in that order: gate to the owner's plan
  // FIRST, then drop sample items and the destination blocks they leave empty —
  // a carousel rendered as links that holds only samples still vanishes.
  const blocks = useMemo(
    () => stripSampleItems(gateBlocksForVisitor(ownerBranding.plan, blocksByMode[selectedMode] ?? [])),
    [ownerBranding.plan, blocksByMode, selectedMode],
  );
  const stickyCtaEnabled = stickyCtaByMode[selectedMode] ?? false;
  // SHOWCASE.LOOK.1 — the docked link (Pro: a plan without it resolves to none).
  // The bar carries it, so the page does not draw it a second time in its block.
  const docked = useMemo(
    () => findDockedLink(blocks, dockedLinkId(page?.theme_json, selectedMode, ownerBranding.plan)),
    [blocks, page?.theme_json, selectedMode, ownerBranding.plan],
  );
  const pageBlocks = useMemo(() => (docked ? withoutDockedLink(blocks, docked.item.id) : blocks), [blocks, docked]);

  // Scroll-to-top visibility
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [contactSheetOpen, setContactSheetOpen] = useState(false);
  const [shareView, setShareView] = useState(false);
  const [shareName, setShareName] = useState('');
  const [shareEmail, setShareEmail] = useState('');
  const [shareMsg, setShareMsg] = useState('');
  // DESK.STAGE.1: on a wide viewport the page scrolls INSIDE the stage, so the
  // window never moves and `window.scrollY` would sit at 0 forever — the header
  // would never fade in. The stage hands back its own scroller; `null` means
  // the viewport is narrow and the window is the scroller, as before.
  // (TL.PREV.HDR.1: the header's own fade listener now lives in PublicHeader;
  // this one only drives the scroll-to-top button.)
  const [scrollHost, setScrollHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const target: HTMLElement | Window = scrollHost ?? window;
    const onScroll = () => {
      const y = scrollHost ? scrollHost.scrollTop : window.scrollY;
      setShowScrollTop(y > 300);
    };
    onScroll(); // resync when the scroller changes under us
    target.addEventListener('scroll', onScroll, { passive: true });
    return () => target.removeEventListener('scroll', onScroll);
  }, [scrollHost]);

  // Keep the iOS safe-area (status-bar region) fixed black so it blends with the chrome
  useEffect(() => {
    const prev = document.body.style.backgroundColor;
    document.body.style.backgroundColor = '#0e0c09';
    return () => { document.body.style.backgroundColor = prev; };
  }, []);

  const navigate = useNavigate();

  // Adult content interstitial state
  const [pendingAdultLink, setPendingAdultLink] = useState<{
    url: string;
    blockType: string;
    blockId: string;
    itemId: string;
  } | null>(null);

  const { mode: detectedMode, reason: routingReason } = useMemo(() => detectMode(searchParams), [searchParams]);
  const { trackPageLoad, trackOutboundClick } = useEventTracking(page?.id || null, detectedMode);

  // Sync the requested page with detected mode from URL
  useEffect(() => {
    setRequestedMode(detectedMode as 'page1' | 'page2');
  }, [detectedMode]);

  // Handle outbound click with adult content check
  const handleOutboundClick = useCallback((
    blockType: string,
    blockId: string,
    itemId: string,
    url: string,
    isAdult?: boolean
  ) => {
    // ADULT.2a: a gated link never carries its URL in the DOM, so there is
    // nothing to navigate to — the gate takes the confirmation and opens it.
    // Unconditional by design: consent is not remembered across loads.
    if (isAdult) {
      setPendingAdultLink({ url, blockType, blockId, itemId });
      return false; // Prevent navigation
    }

    // Track the click
    trackOutboundClick(blockType, blockId, itemId, url);
    return true; // Allow navigation
  }, [trackOutboundClick]);

  const handleAdultConfirm = useCallback(() => {
    if (pendingAdultLink) {
      // Track the click
      trackOutboundClick(
        pendingAdultLink.blockType,
        pendingAdultLink.blockId,
        pendingAdultLink.itemId,
        pendingAdultLink.url
      );
      // ADULT.2b: forward through the /go hop rather than opening the
      // destination here. Same tab, per the Link.me reference: the hop
      // replaces itself, so Back from the destination lands on this profile,
      // and a same-tab navigation can't be swallowed by a popup blocker the
      // way a window.open one step removed from the tap can be.
      navigate(hopPath(pendingAdultLink.itemId));
      setPendingAdultLink(null);
    }
  }, [pendingAdultLink, trackOutboundClick, navigate]);

  const handleAdultCancel = useCallback(() => {
    setPendingAdultLink(null);
  }, []);

  // Track page load events when page is loaded

  // Track page load events when page is loaded
  useEffect(() => {
    if (page && !loading) {
      trackPageLoad(routingReason, linkVersion);
    }
  }, [page, loading, trackPageLoad, routingReason, linkVersion]);

  useEffect(() => {
    if (handle) {
      fetchPageData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle]);

  const fetchPageData = async () => {
    if (!handle) return;

    setLoading(true);
    setLoadFailed(false);
    setNotFound(false);
    // FRAGILE.PUB.1: set once the page row is in hand. From then on a failed
    // secondary read renders what loaded instead of blanking the page.
    let pageLoaded = false;
    try {
      // Fetch page by handle
      // MEDIA.LEAK.1: the visitor reads the `pages_public` view, never `pages`
      // (owner-only once step 3 lands). The view has no `avatar_original_url`
      // and strips `theme_json.avatar_original_url_page2` — the creator's raw
      // un-recropped uploads (EXIF/GPS intact) — so `*` here is safe by
      // construction. The editor/owner path still reads `pages` directly.
      const { data: pageData, error: pageError } = await retryRead(
        (signal) => supabase
          .from('pages_public')
          .select('*')
          .eq('handle', handle.toLowerCase())
          .abortSignal(signal)
          .maybeSingle(),
        PUBLIC_READ,
      );

      // FRAGILE.PUB.1 (audit P1): only a lookup that ANSWERED "no row" is a
      // missing page. A lookup that failed every try (network, timeout, 5xx)
      // shows Retry — telling a visitor on weak signal the creator does not
      // exist was the bug.
      if (pageError) {
        console.error('Error fetching page:', pageError);
        setLoadFailed(true);
        return;
      }

      if (!pageData) {
        setNotFound(true);
        return;
      }

      // `Page` still carries the column for the shared EditableProfileView prop
      // type; a visitor's copy holds null, never the URL.
      setPage({ ...pageData, avatar_original_url: null });
      onRegion(readRegion(pageData.theme_json));
      pageLoaded = true;

      // PIXELS.1: best-effort read of the owner's tracking pixels via the
      // public security-definer RPC. Isolated try/catch so a pixels failure
      // (RLS, missing function pre-migration) never 404s the profile.
      try {
        // FRAGILE.PUB.1: time-limited — a stalled pixels read must not hold the page.
        const { data: px } = await retryRead(
          (signal) => supabase.rpc('get_public_tracking_pixels', { page_handle: handle.toLowerCase() }).abortSignal(signal),
          SIDE_READ,
        );
        const row = Array.isArray(px) ? px[0] : px;
        setPixelIds({
          meta: row?.meta_pixel_id ?? null,
          tiktok: row?.tiktok_pixel_id ?? null,
          ga4: row?.ga4_id ?? null,
        });
      } catch (pxErr) {
        console.warn('[pixels] fetch failed:', pxErr);
      }

      // BRAND.1: best-effort read of the owner's uploaded fonts via the public
      // security-definer RPC (profiles.brand_json is owner-only RLS, same
      // pattern as pixels above), then register their @font-face rules so any
      // `custom:` font key on this page resolves. Isolated try/catch: a fonts
      // failure (missing function pre-migration) never 404s the profile.
      try {
        // FRAGILE.PUB.1: time-limited, same as pixels.
        const { data: brandFonts } = await retryRead(
          (signal) => supabase.rpc('get_public_brand_fonts', { page_handle: handle.toLowerCase() }).abortSignal(signal),
          SIDE_READ,
        );
        ensureUserFontFaces(fontsFromBrandJson(brandFonts));
      } catch (fontErr) {
        console.warn('[fonts] fetch failed:', fontErr);
      }

      // Fetch both modes (page1 = Page 1, page2 = Page 2) so the visitor
      // switcher can flip pages instantly without a refetch.
      // FRAGILE.PUB.1: these three reads retry too; if one still fails, the
      // catch below renders the page row with what did load.
      const { data: modesData, error: modeError } = await retryRead(
        (signal) => supabase
          .from('modes')
          .select('*')
          .eq('page_id', pageData.id)
          .in('type', ['page1', 'page2'])
          .abortSignal(signal),
        PUBLIC_READ,
      );

      if (modeError) throw modeError;

      const shopMode = (modesData || []).find((m) => m.type === 'page1') as (Mode & { sticky_cta_enabled?: boolean }) | undefined;
      const page2Mode = (modesData || []).find((m) => m.type === 'page2') as (Mode & { sticky_cta_enabled?: boolean }) | undefined;

      setStickyCtaByMode({
        page1: shopMode?.sticky_cta_enabled ?? false,
        page2: page2Mode?.sticky_cta_enabled ?? false,
      });
      setPageCount(page2Mode ? 2 : 1);

      const modeIds = (modesData || []).map((m) => m.id);
      if (modeIds.length === 0) {
        setBlocksByMode({ page1: [], page2: [] });
        setLoading(false);
        return;
      }

      // Fetch enabled blocks for both modes in one query.
      const { data: blocksData, error: blocksError } = await retryRead(
        (signal) => supabase
          .from('blocks')
          .select('*')
          .in('mode_id', modeIds)
          .eq('is_enabled', true)
          .order('order_index', { ascending: true })
          .abortSignal(signal),
        PUBLIC_READ,
      );

      if (blocksError) throw blocksError;

      const allBlocks = blocksData || [];
      // Fetch items for all blocks (both modes) in one query.
      const blockIds = allBlocks.map((b) => b.id);
      const { data: fetchedItems, error: itemsError } = await retryRead(
        (signal) => supabase
          .from('block_items')
          .select('*')
          .in('block_id', blockIds)
          .order('order_index', { ascending: true })
          .abortSignal(signal),
        PUBLIC_READ,
      );

      // FRAGILE.PUB.1: the blocks loaded, their items did not — render the
      // blocks that stand on their own; link/product blocks left with no items
      // drop out at render (stripSampleItems), as an emptied block always has.
      if (itemsError) console.error('Error fetching block items:', itemsError);
      const itemsData = itemsError ? [] : fetchedItems;

      // Every item, samples included: the plan gate and then the sample filter
      // (TL.PUB.SAMPLES.1/1b) run at render on the page being shown — see
      // `blocks` above — because the gate needs the owner's plan, which lands
      // separately (usePublicPageBranding).
      const groupForMode = (modeId: string | undefined): BlockWithItems[] =>
        !modeId ? [] : allBlocks
          .filter((b) => b.mode_id === modeId)
          .map((block) => ({
            ...block,
            items: (itemsData || []).filter((item) => item.block_id === block.id),
          }));

      const grouped = {
        page1: groupForMode(shopMode?.id),
        page2: groupForMode(page2Mode?.id),
      };

      // TL.EVNT.SGL: page-singleton blocks (events) live on ONE mode but both
      // page styles render them — a creator's events are the same events
      // whichever style the page wears. When exactly one copy exists on the
      // page, graft it into the style that does not host it, sorted by its own
      // order_index. A page still carrying a legacy pair (pre-migration) keeps
      // both copies rendering exactly as before.
      if (shopMode && page2Mode) {
        for (const type of PAGE_SINGLETON_TYPES) {
          const inP1 = grouped.page1.find((b) => b.type === type);
          const inP2 = grouped.page2.find((b) => b.type === type);
          if (!!inP1 === !!inP2) continue; // none, or a legacy pair — leave as-is
          const shared = (inP1 ?? inP2) as BlockWithItems;
          const target = inP1 ? grouped.page2 : grouped.page1;
          target.push(shared);
          target.sort((a, b) => a.order_index - b.order_index);
        }
      }

      setBlocksByMode(grouped);
    } catch (error) {
      console.error('Error fetching page:', error);
      // FRAGILE.PUB.1: a failure here is never "not found". With the page row
      // in hand, render what loaded (the blocks state keeps whatever was set);
      // without it, offer Retry.
      if (!pageLoaded) setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <PublicProfileSkeleton />;
  }

  // FRAGILE.PUB.1: checked before notFound — a failed lookup has no answer, so
  // it can never be shown as a missing page.
  if (loadFailed) {
    return <LoadErrorState variant="visitor" onRetry={() => { void fetchPageData(); }} />;
  }

  if (notFound || !page) {
    return <NotFoundView handle={handle} />;
  }

  // TL.PLAN.ENFORCE.2: every Pro feature below renders at the owner's plan, so
  // hold the skeleton until that plan is known — never paint the placeholder
  // 'free' and then pop Pro in (or the reverse).
  if (!ownerBranding.loaded) {
    return <PublicProfileSkeleton />;
  }

  const profileUrl = handle ? `https://www.titilinks.com/${encodeURIComponent(handle.toLowerCase())}` : 'https://www.titilinks.com/';

  const handleSaveContact = () => {
    if (!page) return;
    const esc = (s: string) => String(s).replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
    const name = page.display_name || page.handle || t('content.contact');
    const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${esc(name)}`, `URL:${profileUrl}`];
    if (page.bio) lines.push(`NOTE:${esc(page.bio)}`);
    lines.push('END:VCARD');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.replace(/[^a-z0-9]/gi, '_')}.vcf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const ownerEmail = (page?.theme_json as any)?.contactCard?.email || '';

  const closeContactSheet = () => {
    setContactSheetOpen(false);
    setShareView(false);
    setShareName('');
    setShareEmail('');
    setShareMsg('');
  };

  const sendShareBack = () => {
    const subject = `New contact from ${shareName || 'a visitor'} via your link page`;
    const body = `Name: ${shareName}\nEmail: ${shareEmail}\n\n${shareMsg}`;
    window.location.href = `mailto:${ownerEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    closeContactSheet();
  };
  const ogTitle = page ? `${page.display_name || page.handle} | TitiLinks` : 'TitiLinks';
  const ogDescription = page?.bio || 'Check out my links, products, and more on TitiLinks.';
  const page2AvatarUrl = (page?.theme_json as any)?.avatar_url_page2 || null;
  const heroInheritPublic = (page?.theme_json as any)?.pages?.page2?.heroInherit === true;
  const ogImage = (selectedMode === 'page2' && !heroInheritPublic && page2AvatarUrl)
    ? page2AvatarUrl
    : (page?.avatar_url || 'https://www.titilinks.com/og-image.png');
  // PAGES.STYLE.1: the page in view renders its OWN effective style — the
  // visitor switching pages re-derives this, so a full-bleed Page 2 keeps its
  // transparent header even when Page 1 is hero.
  // SHEET.LOOK.1: a Sheet page pins the photo behind the header as well (and a
  // Free owner's Sheet page IS a Full Screen page), so both take this header.
  const isFullBleedPage = pinsPhotoStyle(resolveEffectivePageStyle(page?.theme_json, selectedMode));
  // DESK.STAGE.1: the ambient backdrop paints the page's OWN hero photo. Same
  // per-page selection the live hero uses (Page 2 mirrors Page 1 when it
  // inherits), so the blur behind the stage always matches what is on it — and
  // because it is the identical URL, it costs no extra request.
  const publicTheme = getThemeWithDefaults(page?.theme_json);
  const page1HeroImage = publicTheme.header?.image_url || page?.avatar_url || '';
  const backdropImage = selectedMode === 'page2'
    ? (heroInheritPublic ? page1HeroImage : (page2AvatarUrl || ''))
    : page1HeroImage;
  // DESK.STAGE.2: the owner's stage device. Read from the RAW theme_json —
  // getThemeWithDefaults returns the VISUAL theme and drops structural keys, so
  // `publicTheme` is not where this lives. Profile-level (not per-page): the
  // stage is the window the whole profile is viewed through.
  const stageDeviceId = resolveDesktopStageDeviceId(page?.theme_json);

  return (
    <>
      <Helmet>
        <title>{ogTitle}</title>
        <meta property="og:title" content={ogTitle} />
        <meta property="og:description" content={ogDescription} />
        <meta property="og:image" content={ogImage} />
        <meta property="og:url" content={profileUrl} />
        <link rel="canonical" href={profileUrl} />
        <meta name="theme-color" content="#0e0c09" />
        <meta property="og:type" content="profile" />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={ogTitle} />
        <meta name="twitter:description" content={ogDescription} />
        <meta name="twitter:image" content={ogImage} />
      </Helmet>
      {/* PIXELS.1 — public-route-only pixel injection (the fence). Renders null;
          injects the owner's base pixels into the head. Never mounted by the
          editor / dashboard / visitor-preview. */}
      <TrackingPixels metaPixelId={pixelIds.meta} tiktokPixelId={pixelIds.tiktok} ga4Id={pixelIds.ga4} />
      {/* DESK.STAGE.1: below the breakpoint this renders `children` and nothing
          else — the narrow page is untouched. Above it, the page moves inside a
          phone-shaped stage and every measured container aspect becomes the
          phone's, so the desktop render IS the mobile render. */}
      <DesktopStage
        backdropImage={backdropImage}
        theme={publicTheme}
        deviceId={stageDeviceId}
        onScrollHost={setScrollHost}
        topLeft={openedByEditor ? <BackToEditor onBack={backToEditor} /> : undefined}
      >
      <div className="min-h-screen bg-[#0e0c09]">
        {/* TL.PREV.HDR.1: the fade-in header + full-bleed scrim, shared with the
            editor's phone preview. Same markup as before the extraction. */}
        <PublicHeader
          name={page?.display_name || page?.handle || ''}
          scrollHost={scrollHost}
          isFullBleed={isFullBleedPage}
          sheet={resolveLook(page?.theme_json, selectedMode, ownerBranding.plan).pageStyle === 'sheet'}
          onSaveContact={() => setContactSheetOpen(true)}
          showSaveContact={resolveLook(page?.theme_json, selectedMode, ownerBranding.plan).saveContact !== 'off'}
          onBack={openedByEditor ? backToEditor : undefined}
        />

        {/* Contact sheet — Save to Contacts (Step A) */}
        <AnimatePresence>
          {contactSheetOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={closeContactSheet}
                className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm"
              />
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 32, stiffness: 320 }}
                className="fixed bottom-0 left-0 right-0 z-[61] rounded-t-3xl bg-[#17130e] px-6 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+1.75rem)]"
              >
                <div className="mx-auto mb-6 h-1 w-10 rounded-full bg-white/15" />
                {!shareView ? (
                  <>
                    <div className="flex flex-col items-center text-center">
                      <Avatar className="h-16 w-16 mb-3">
                        {/* MEDIA.PHOTO.1: a 64px circle (192px at 3x), not the whole hero master. */}
                        <AvatarImage src={transformUrl(page?.avatar_url || '', { width: 192, maxWidth: HERO_MAX_PX })} alt={page?.display_name || ''} />
                        <AvatarFallback className="bg-[#C9A55C] text-[#0e0c09] font-semibold">
                          {(page?.display_name || page?.handle || '?').charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <p className="text-white font-semibold text-lg leading-tight">
                        {page?.display_name || page?.handle}
                      </p>
                      {page?.handle && (
                        <p className="text-white/45 text-sm mt-0.5">@{page.handle}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => { handleSaveContact(); ownerEmail ? setShareView(true) : closeContactSheet(); }}
                      className="mt-6 w-full rounded-2xl bg-[#C9A55C] py-3.5 font-semibold text-[#0e0c09]"
                    >
                      {t('publicProfile.saveToContacts')}
                    </button>
                    <button
                      type="button"
                      onClick={closeContactSheet}
                      className="mt-2 w-full rounded-2xl py-3 font-medium text-white/50"
                    >
                      {t('publicProfile.cancel')}
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-white font-semibold text-lg text-center leading-tight">
                      {t('publicProfile.sendYourInfo').replace('{name}', page?.display_name || page?.handle || '')}
                    </p>
                    <p className="text-white/45 text-sm text-center mt-1 mb-4">{t('publicProfile.straightToInbox')}</p>
                    <input
                      type="text"
                      value={shareName}
                      onChange={(e) => setShareName(e.target.value)}
                      placeholder={t('publicProfile.yourNamePlaceholder')}
                      className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-white placeholder-white/30 outline-none focus:border-[#C9A55C] mb-2"
                    />
                    <input
                      type="email"
                      value={shareEmail}
                      onChange={(e) => setShareEmail(e.target.value)}
                      placeholder={t('publicProfile.yourEmailPlaceholder')}
                      className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-white placeholder-white/30 outline-none focus:border-[#C9A55C] mb-2"
                    />
                    <textarea
                      value={shareMsg}
                      onChange={(e) => setShareMsg(e.target.value)}
                      placeholder={t('publicProfile.reachOutPlaceholder')}
                      rows={3}
                      className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-white placeholder-white/30 outline-none focus:border-[#C9A55C] resize-none mb-4"
                    />
                    <button
                      type="button"
                      disabled={!shareName || !shareEmail}
                      onClick={sendShareBack}
                      className="w-full rounded-2xl bg-[#C9A55C] py-3.5 font-semibold text-[#0e0c09] disabled:opacity-40"
                    >
                      {t('publicProfile.send')}
                    </button>
                    <button
                      type="button"
                      onClick={closeContactSheet}
                      className="mt-2 w-full rounded-2xl py-3 font-medium text-white/50"
                    >
                      {t('publicProfile.noThanks')}
                    </button>
                  </>
                )}
              </motion.div>
            </>
          )}
        </AnimatePresence>
        <EditableProfileView
          page={page}
          blocks={pageBlocks}
          editMode={false}
          dockRoom={docked ? DOCK.room : 0}
          showBranding={!can(ownerBranding.plan, 'removeBranding') || ownerBranding.show_badge}
          badgeRefCode={ownerBranding.referral_code}
          onBlockEdit={() => {}}
          onBlockToggle={() => {}}
          onBlockReorder={() => {}}
          onRefresh={() => {}}
          selectedMode={selectedMode}
          onModeChange={setRequestedMode}
          onOutboundClick={handleOutboundClick}
          visitorPlan={ownerBranding.plan}
        />
        {docked && (
          <Suspense fallback={null}>
            <DockedBar
              item={docked.item}
              blockId={docked.block.id}
              themeJson={page.theme_json}
              activePageId={selectedMode}
              onOutboundClick={handleOutboundClick}
            />
          </Suspense>
        )}
        <AdultGateModal
          open={!!pendingAdultLink}
          onOpenChange={(o) => { if (!o) handleAdultCancel(); }}
          onConfirm={handleAdultConfirm}
          onCancel={handleAdultCancel}
        />
      </div>
      </DesktopStage>
    </>
  );
}

// ─── Helper Components (kept for NotFoundView, PublicProfileSkeleton) ────────

function NotFoundView({ handle }: { handle?: string }) {
  const { t } = useLanguage();
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-foreground mb-2">404</h1>
        <p className="text-muted-foreground">
          {handle ? t('publicProfile.handleNotFound').replace('{handle}', handle) : t('publicProfile.pageNotFound')}
        </p>
      </div>
    </div>
  );
}

function PublicProfileSkeleton() {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-lg mx-auto px-4 py-8">
        <div className="text-center mb-8">
          <Skeleton className="h-20 w-20 rounded-full mx-auto mb-4" />
          <Skeleton className="h-6 w-32 mx-auto mb-2" />
          <Skeleton className="h-4 w-48 mx-auto" />
        </div>
        <div className="space-y-3">
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
