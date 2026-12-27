// TL.ONB.STAGE.1 — the editor's desktop stage, lifted verbatim from
// Editor.tsx so onboarding can mount the same preview (STAGE.2).
// Pure move: no behaviour change.
//
// EDITOR.LINK.1 — the top bar is ONE centred group: link pill · device selector ·
// Edit Profile · View Live. The stage box narrows by 420 px when Edit Profile
// opens, so centred in the bar is centred over the phone. The Visitor button is
// gone; the preview mode is whatever the caller seeds (`initialMode`).
//
// Backdrop, top bar, device frame, PublicHeader and the desktop
// EditableProfileView mount. State and effects own the device preset,
// fit-scale, frame scroller and the edit/visitor preview toggle.
//
// TL.ONB.STAGE.2: every editing callback is OPTIONAL and the chrome is
// switchable, so a read-only caller (onboarding) mounts the same stage with
// no handlers. Every default reproduces the editor's output exactly.
import { lazy, Suspense, useState, useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { DEVICE_PRESETS, resolveDevicePreset } from '@/lib/device-presets';
import { useLanguage } from '@/hooks/useLanguage';
import { EditableProfileView } from '@/components/EditableProfileView';
import { PublicHeader } from '@/components/PublicHeader';
import { LinkMenu } from '@/components/LinkMenu';
import { pinsPhotoStyle, resolveEffectivePageStyle } from '@/lib/surface';
import { resolveLook, resolveLookWithDraft } from '@/lib/page-look';
import { visiblePageCount } from '@/lib/plan-gate';
import { DOCK, dockedLinkId, findDockedLink, withoutDockedLink } from '@/lib/showcase';
import { cn } from '@/lib/utils';
import type { Plan } from '@/lib/entitlements';
import type { BlockWithItems, ClickHandler } from '@/components/blocks/types';
import type { HeaderDraft } from '@/lib/header-draft';
import type { ThemeJson } from '@/lib/theme-defaults';
import type { HeroFraming } from '@/lib/hero-framing';
import type { Tables } from '@/integrations/supabase/types';

// SHOWCASE.LOOK.1 — the docked link, as on the public page (a chunk of its own).
const DockedBar = lazy(() => import('@/components/DockedBar'));

/** EDITOR.LINK.1 — below this much room (px) the pill drops its link text. */
const LINK_TEXT_MIN = 80;
/** Extra room (px) the text needs before it comes back: the pill's own text padding. */
const LINK_TEXT_RETURN = 16;
/** The wordmark hides when it would come this close (px) to the group. */
const WORDMARK_GAP = 12;

/** Defaults for the optional callbacks — a read-only stage needs no handlers. */
const noop = () => {};
const noopFalse = () => false;
const noopAsyncFalse = async () => false;

export interface EditorStageProps {
  page: Tables<'pages'>;
  editBlocks: BlockWithItems[];
  visitorBlocks: BlockWithItems[];
  /** TL.PLAN.ENFORCE.2 — the page owner's plan. The visitor preview renders at
   *  its tier (fonts, animation, page switcher); the edit view ignores it. */
  visitorPlan?: Plan;
  headerDraft?: HeaderDraft | null;
  themeDraft?: ThemeJson | null;
  showBranding: boolean;
  selectedMode: 'page1' | 'page2';
  onModeChange: (mode: 'page1' | 'page2') => void;
  panelOpen?: boolean;
  onOpenPanel?: () => void;
  onViewLive?: () => void;
  onVisitorOutbound?: ClickHandler;
  onBlockEdit?: (blockId: string) => void;
  onBlockToggle?: (blockId: string, enabled: boolean) => void;
  onBlockReorder?: (blockIds: string[]) => void;
  onRefresh?: () => void;
  onEditVideo?: () => void;
  openPhotoRequest?: number;
  videoPosDraft?: HeroFraming | null;
  onGalleryStagedDelete?: (itemId: string) => boolean;
  onItemEdit?: (blockId: string, itemId: string) => void;
  onItemDelete?: (itemId: string) => void;
  onItemAdd?: (blockId: string) => void;
  /** TL.AI.LINKS.1 — "Suggest with AI" door on the links block. No noop default:
   *  a caller that does not provide it (onboarding) must not render the door. */
  onSuggestAi?: (blockId: string) => void;
  onItemsReorder?: (blockId: string, orderedItemIds: string[]) => void;
  /** Wrapper left inset. The editor's sidebar is w-64; onboarding's panel is wider. */
  leftClass?: string;
  /** Which top-bar controls this caller wants. Each flag defaults to shown. */
  chrome?: {
    label?: string;
    /** The link pill (EDITOR.LINK.1). Sign-up passes false: no page to link to yet. */
    handle?: boolean;
    editProfile?: boolean;
    viewLive?: boolean;
  };
  /** Seeds the preview mode. The editor boots into 'edit'; onboarding shows the visitor view.
   *  EDITOR.LINK.1: nothing in the bar flips it any more — it is whatever the caller seeds. */
  initialMode?: 'edit' | 'visitor';
  /** PREMIUM.TAB.1 — a try-on (Editor.tsx owns it). While set, the frame shows
   *  the VISITOR view of this page, with these blocks, at this plan, and `bar`
   *  pinned to the frame's bottom. The saved props above are not touched, and
   *  no unsaved draft is mixed in. */
  tryOn?: { page: Tables<'pages'>; blocks: BlockWithItems[]; plan: Plan; bar: ReactNode } | null;
}

export function EditorStage({
  page,
  editBlocks,
  visitorBlocks,
  visitorPlan,
  headerDraft = null,
  themeDraft = null,
  showBranding,
  selectedMode,
  onModeChange,
  panelOpen = false,
  onOpenPanel = noop,
  onViewLive = noop,
  onVisitorOutbound,
  onBlockEdit = noop,
  onBlockToggle = noopAsyncFalse,
  onBlockReorder = noop,
  onRefresh = noop,
  onEditVideo = noop,
  openPhotoRequest = 0,
  videoPosDraft = null,
  onGalleryStagedDelete = noopFalse,
  onItemEdit = noop,
  onItemDelete = noop,
  onItemAdd = noop,
  onSuggestAi,
  onItemsReorder = noop,
  leftClass = 'left-64',
  chrome,
  initialMode = 'edit',
  tryOn = null,
}: EditorStageProps) {
  const { t } = useLanguage();

  // ── DP.1: device-truthful preview frame ──
  // The desktop preview renders at a real device's LOGICAL CSS viewport
  // (src/lib/device-presets.ts) instead of a made-up 390×844 box, so what the
  // user composes matches what phones actually show. Selection persists.
  const devicePrefKey = 'titilinks-editor-device';
  const [deviceId, setDeviceId] = useState<string>(
    () => resolveDevicePreset(localStorage.getItem(devicePrefKey)).id
  );
  const devicePreset = resolveDevicePreset(deviceId);
  const previewAreaRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(1);
  // TL.PREV.HDR.1: the device frame's scroller, handed to the preview's
  // PublicHeader as its scrollHost (callback ref → state so the header's
  // listener re-binds when the element mounts, not just when it changes).
  const [frameScrollEl, setFrameScrollEl] = useState<HTMLElement | null>(null);
  // ── DP.2: visitor-preview toggle ──
  // 'edit' shows the WYSIWYG editing chrome; 'visitor' renders the same shared
  // EditableProfileView in view mode (editMode=false) — exactly what a visitor
  // gets, including public 18+ gating (stripped hrefs + tap-to-gate). The device
  // selector stays live in both modes. EDITOR.LINK.1: the bar no longer carries a
  // control that flips it, so the mode is the one the caller seeded (sign-up on a
  // computer, and Editor.tsx's test-only ?view=visitor).
  const [previewMode] = useState<'edit' | 'visitor'>(initialMode);
  // PREMIUM.TAB.1: a try-on is the visitor view of the page it carries.
  const isVisitor = previewMode === 'visitor' || !!tryOn;
  const shownPage = tryOn?.page ?? page;
  const shownPlan = tryOn ? tryOn.plan : visitorPlan;
  const shownHeaderDraft = tryOn ? null : headerDraft;
  // SHOWCASE.LOOK.1 — the docked link, in the Visitor view and a try-on only
  // (never on the edit canvas): the same rule as the public page.
  const seenBlocks = tryOn ? tryOn.blocks : visitorBlocks;
  const docked = isVisitor ? findDockedLink(seenBlocks, dockedLinkId(shownPage.theme_json, selectedMode, shownPlan)) : null;
  // The try-on bar is pinned to the bottom of the frame, OUTSIDE the scroller
  // (WebKit misplaces a sticky child of a scroller under the stage's scale), and
  // a spacer of its height ends the scroller so the page's end scrolls clear.
  const tryOnBarRef = useRef<HTMLDivElement>(null);
  const [tryOnBarHeight, setTryOnBarHeight] = useState(0);
  const tryingOn = !!tryOn;
  useLayoutEffect(() => {
    const el = tryOnBarRef.current;
    if (!el) { setTryOnBarHeight(0); return; }
    const read = () => setTryOnBarHeight(el.offsetHeight);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [tryingOn]);

  // ── EDITOR.LINK.1: fitting the top bar ──
  // The group is centred and nothing wraps. The pill's link text is the only
  // part that shrinks; with less than LINK_TEXT_MIN px left for it the pill shows
  // its three icons alone. The wordmark hides whenever it would come within
  // WORDMARK_GAP px of the group. Both are read off the laid-out bar, on every
  // resize of the bar (the Edit Profile panel sliding in) or of the group.
  const barRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const markRef = useRef<HTMLDivElement>(null);
  const [linkCompact, setLinkCompact] = useState(false);
  const [markHidden, setMarkHidden] = useState(false);
  useLayoutEffect(() => {
    const bar = barRef.current;
    const group = groupRef.current;
    const mark = markRef.current;
    if (!bar || !group || !mark) return;
    const fit = () => {
      const cs = getComputedStyle(bar);
      const inner = bar.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const text = group.querySelector<HTMLElement>('[data-testid="link-text"]');
      // Everything in the group except the link text.
      const fixed = group.scrollWidth - (text ? text.offsetWidth : 0);
      // Coming back from icons-only the pill regains its text padding, so the
      // text returns only once it would have its minimum AND that padding.
      setLinkCompact((was) => inner - fixed < LINK_TEXT_MIN + (was ? LINK_TEXT_RETURN : 0));
      setMarkHidden(mark.getBoundingClientRect().right + WORDMARK_GAP > group.getBoundingClientRect().left);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(bar);
    ro.observe(group);
    return () => ro.disconnect();
  }, []);

  // TL.PLAN.ENFORCE.2: a visitor of a one-page plan is always served page 1, so
  // the visitor preview shows page 1 too (the editor holds only the selected
  // page's blocks, so it switches pages rather than borrowing another's).
  useEffect(() => {
    if (isVisitor && shownPlan && selectedMode === 'page2' && visiblePageCount(shownPlan, 2) < 2) {
      onModeChange('page1');
    }
  }, [isVisitor, shownPlan, selectedMode, onModeChange]);

  useEffect(() => {
    try { localStorage.setItem(devicePrefKey, deviceId); } catch { /* storage disabled */ }
  }, [deviceId]);

  // Scale the frame uniformly to fit the preview column (never magnify past
  // 100%). Recomputes on column resize — including the dashboard panel opening,
  // which narrows the column — and on preset change.
  useEffect(() => {
    const el = previewAreaRef.current;
    if (!el) return;
    const fitPad = 24; // px of breathing room around the frame
    const compute = () => {
      const availW = el.clientWidth - fitPad * 2;
      const availH = el.clientHeight - fitPad * 2;
      if (availW <= 0 || availH <= 0) return;
      const s = Math.min(availW / devicePreset.width, availH / devicePreset.height, 1);
      setPreviewScale(s > 0 ? s : 1);
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [devicePreset.width, devicePreset.height]);

  return (
  <div
    className={cn(
      "hidden lg:block fixed top-0 bottom-0 overflow-hidden transition-all duration-300 ease-out",
      leftClass,
      panelOpen ? "right-[420px]" : "right-0"
    )}
  >
    {/* Blurred hero background */}
    <div className="absolute inset-0 z-0 overflow-hidden">
      <div
        style={{
          backgroundImage: `url(${page.avatar_url || ''})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: 'blur(40px)',
          transform: 'scale(1.15)',
          opacity: 0.35,
          position: 'absolute',
          inset: '-20px',
        }}
      />
      <div className="absolute inset-0 bg-black/50" />
    </div>

    {/* Desktop top bar — EDITOR.LINK.1: one centred group; the wordmark (and the
        sign-up stage label) sits absolutely at the left and hides before it
        would touch the group. Nothing wraps. */}
    <div
      ref={barRef}
      data-testid="stage-topbar"
      className="relative z-30 flex items-center justify-center px-6 h-[52px] bg-black/30 backdrop-blur-md border-b border-white/5"
    >
      <div
        ref={markRef}
        data-testid="stage-wordmark"
        className={cn('absolute inset-y-0 left-6 flex items-center whitespace-nowrap', markHidden && 'invisible')}
      >
        <span className="text-sm font-bold text-white">
          Titi<span className="italic text-[#C9A55C]">Links</span>
        </span>
        {chrome?.label && (
          <span data-testid="stage-label" className="ml-3 text-xs uppercase tracking-[0.2em] text-white/60">{chrome.label}</span>
        )}
      </div>

      {/* min-w-0: the group never grows past the bar, so when the controls do not
          fit they run off its right edge only (as the old bar did). */}
      <div ref={groupRef} data-testid="stage-controls" className="flex min-w-0 items-center gap-3">
        {chrome?.handle !== false && (
          <LinkMenu handle={page.handle} userId={page.user_id} compact={linkCompact} />
        )}
        {/* DP.1: device-truthful preview selector. Device names stay
            untranslated; the aria-label / caption are localized. */}
        <div className="flex shrink-0 items-center gap-1.5">
          <select
            data-testid="device-selector"
            aria-label={t('editor.devicePreset')}
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
            className="text-xs bg-black/40 text-white/80 border border-white/15 rounded-full px-3 py-1.5 max-w-[210px] cursor-pointer hover:border-white/30 focus:outline-none focus:border-[#C9A55C]/60 transition-colors"
          >
            {DEVICE_PRESETS.map((d) => (
              <option key={d.id} value={d.id} className="bg-[#1a1a1a] text-white">
                {d.label} · {d.width}×{d.height}
              </option>
            ))}
          </select>
          {previewScale < 0.999 && (
            <span
              data-testid="device-scale"
              title={t('editor.deviceScaled')}
              className="text-[10px] text-white/40 tabular-nums"
            >
              {Math.round(previewScale * 100)}%
            </span>
          )}
        </div>
        {chrome?.editProfile !== false && (
          <button
            data-testid="stage-edit-profile"
            onClick={onOpenPanel}
            className="shrink-0 whitespace-nowrap text-xs font-bold px-4 py-1.5 rounded-full bg-[#C9A55C] text-[#0e0c09] active:scale-95 transition-transform"
          >
            {t('dashLayout.editProfile')}
          </button>
        )}
        {chrome?.viewLive !== false && (
          <button
            data-testid="stage-view-live"
            onClick={onViewLive}
            className="shrink-0 whitespace-nowrap text-xs px-3 py-1.5 rounded-full border border-white/20 text-white/70 hover:text-white hover:border-white/40 transition-colors"
          >
            {t('editor.viewLive')} ↗
          </button>
        )}
      </div>
    </div>

    {/* Phone frame — DP.1 device-truthful preview */}
    <div
      ref={previewAreaRef}
      className="relative z-10 flex items-center justify-center h-[calc(100vh-52px)] overflow-hidden"
    >
      {devicePreset.note && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 text-[10px] text-white/45 bg-black/40 px-2 py-0.5 rounded-full pointer-events-none">
          {t('editor.deviceAndroidNote')}
        </div>
      )}
      <div
        data-testid="device-frame"
        className="relative overflow-hidden"
        style={{
          // Exact logical CSS-viewport of the selected device — the frame
          // renders at these px so the composition is device-truthful. The
          // hairline uses `outline` (not `border`) so the box stays exactly
          // width×height. Scaled to fit; offsetWidth/Height ignore transform.
          width: `${devicePreset.width}px`,
          height: `${devicePreset.height}px`,
          // DP.2: expose the frame's logical height / 100 as a viewport-unit
          // proxy. Descendant `dvh` reads that opt in via `var(--pv-vh, 1dvh)`
          // then resolve against the DEVICE frame instead of the desktop
          // window, so the hero container's `50dvh` is truthful per preset.
          // Absent on the public route → the 1dvh fallback keeps it identical.
          '--pv-vh': `${devicePreset.height / 100}px`,
          flex: '0 0 auto',
          transform: `scale(${previewScale})`,
          transformOrigin: 'center center',
          borderRadius: '44px',
          outline: '1px solid rgba(255,255,255,0.1)',
          boxShadow: '0 0 0 2px rgba(255,255,255,0.05), 0 30px 80px rgba(0,0,0,0.8)',
        } as CSSProperties}
      >
        {/* FIX.STAGE.3: the scaled element must NOT be the scroller — a
            fractional `scale` on the scrolling element forces the GPU
            compositor to re-tile scrolled content on every scale churn,
            which intermittently drops rastered tiles (grey regions) on
            full-bleed pages. Same split as DesktopStage: the parent owns
            the transform, this unscaled child owns the scrolling. */}
        {/* TL.PREV.HDR.1: the live page's fade-in header (name + save-contact,
            full-bleed scrim), positioned against the frame and driven by the
            frame's scroller — so edit AND visitor preview fade it in exactly
            like the public page. Sibling of the scroller, not a child: it
            sits at the frame's top edge and scrolls with nothing. Name reads
            the same draft the on-canvas name does, so a renamed-but-unsaved
            name matches. Edit mode passes no onSaveContact → inert button +
            pointer-events-none, so EPV's top-right camera/pencil overlays
            (z-[15], under this z-50) stay clickable through it. */}
        <PublicHeader
          position="absolute"
          name={shownHeaderDraft?.displayName ?? (page.display_name || page.handle)}
          scrollHost={frameScrollEl}
          isFullBleed={pinsPhotoStyle(resolveEffectivePageStyle(shownPage.theme_json, selectedMode))}
          sheet={resolveLook(shownPage.theme_json, selectedMode, shownPlan).pageStyle === 'sheet'}
          onSaveContact={isVisitor ? () => {} : undefined}
          // EDITOR.LINK.1 — the hub's "Show Save contact button" previews here
          // before Save: the draft's look over the saved one, like the canvas.
          showSaveContact={resolveLookWithDraft(shownPage.theme_json, shownHeaderDraft, selectedMode).saveContact !== 'off'}
          // TL.HDR.OVL.1 — no inset: the edit overlays sit below the header, so add-contact keeps its live position in both modes.
        />
        <div
          ref={setFrameScrollEl}
          data-testid="device-frame-scroll"
          className="absolute inset-0 overflow-y-auto overflow-x-hidden scrollbar-hide"
          style={{
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
          } as CSSProperties}
        >
          {/* DP.2: same shared render path in both modes. Visitor mode drops
              editMode (public chrome + gating), shows enabled blocks only, and
              routes gated taps through the 18+ modal. The live-mirror props
              (previewBlocks/headerDraft/themeDraft) still flow, so unsaved
              drafts remain visible in visitor mode. */}
          <EditableProfileView
            page={shownPage}
            blocks={docked ? withoutDockedLink(seenBlocks, docked.item.id) : tryOn ? tryOn.blocks : isVisitor ? visitorBlocks : editBlocks}
            dockRoom={docked ? DOCK.room : 0}
            headerDraft={shownHeaderDraft}
            themeDraft={tryOn ? null : themeDraft}
            editMode={!isVisitor}
            showBranding={showBranding}
            visitorPlan={isVisitor ? shownPlan : undefined}
            onOutboundClick={isVisitor ? onVisitorOutbound : undefined}
            onBlockEdit={onBlockEdit}
            onBlockToggle={onBlockToggle}
            onBlockReorder={onBlockReorder}
            onRefresh={onRefresh}
            selectedMode={selectedMode}
            onModeChange={onModeChange}
            onAddContent={onOpenPanel}
            onEditVideo={onEditVideo}
            openPhotoRequest={openPhotoRequest}
            videoPosDraft={videoPosDraft}
            onGalleryStagedDelete={onGalleryStagedDelete}
            onItemEdit={onItemEdit}
            onItemDelete={onItemDelete}
            onItemAdd={onItemAdd}
            onSuggestAi={onSuggestAi}
            onItemsReorder={onItemsReorder}
          />
          {/* PREMIUM.TAB.1: room for the try-on bar, so the page's own end
              scrolls clear of it. */}
          {tryOn && <div aria-hidden="true" style={{ height: tryOnBarHeight }} />}
        </div>
        {/* SHOWCASE.LOOK.1: the docked link, inside the frame, above the try-on bar. */}
        {docked && (
          <Suspense fallback={null}>
            <DockedBar
              item={docked.item}
              blockId={docked.block.id}
              themeJson={shownPage.theme_json}
              activePageId={selectedMode}
              position="absolute"
              lift={tryOn ? tryOnBarHeight : 0}
              onOutboundClick={onVisitorOutbound}
            />
          </Suspense>
        )}
        {/* PREMIUM.TAB.1: the try-on bar, on the frame's bottom edge (the frame
            clips it to its round corners). */}
        {tryOn && (
          <div ref={tryOnBarRef} className="absolute inset-x-0 bottom-0 z-[60]">
            {tryOn.bar}
          </div>
        )}
      </div>
    </div>
  </div>
  );
}
