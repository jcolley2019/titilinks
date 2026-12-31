import { useState, useEffect, useRef } from 'react';
import { useLanguage } from '@/hooks/useLanguage';
import { useRegion } from '@/hooks/useRegion';
import { useWhatsAppCountry } from '@/hooks/useWhatsAppCountry';
import { usePriceText } from '@/hooks/usePriceText';
import { samplePrice } from '@/lib/money';
import { supabase } from '@/integrations/supabase/client';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { toast } from 'sonner';
import {
  Loader2,
  Link as LinkIcon,
  Trash2,
  ChevronLeft,
  ChevronDown,
  ShieldAlert,
  Settings2,
  Camera,
  Crop,
  Lock,
  Plus,
  ArrowLeftRight,
  Info,
  X,
} from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import type { Tables } from '@/integrations/supabase/types';
import { ITEM_CAPS, validateUrl } from '@/lib/validation';
import { ThumbnailUpload } from './ThumbnailUpload';
import { LinkButton } from '@/components/LinkButton';
import { InlineColorPicker } from '@/components/ui/color-picker';
import { leadingIconFor, linkVisuals, ProfileAvatarContext } from '@/components/blocks/link-leading-icon';
import { DEFAULT_BLOCK_STYLE, DEFAULT_THEME, type BlockStyleConfig } from '@/lib/theme-defaults';
import { platformFromUrl } from '@/lib/platform-from-url';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useProUpsell } from '@/hooks/useProUpsell';
import { useDirtyBaseline } from '@/hooks/useDirtyBaseline';
import { isAnimationId } from '@/lib/animations';
import { AnimationChipRow } from './AnimationChipRow';
import {
  WHATSAPP_COUNTRIES,
  isWhatsAppUrl,
  composeWhatsAppUrl,
  countryName,
  parseWhatsAppUrl,
  readWhatsAppNumber,
} from '@/lib/whatsapp';
import { isAdultPlatformLabel, isAdultUrl } from '@/lib/adult-gate';
import { cleanPulledTitle, displayLabel, labelFromUrl, looksLikeUrl } from '@/lib/link-label';
import { openSampleDraft, type SampleHints } from '@/lib/sample-draft';
import { starterText, translateContent } from '@/lib/content-i18n';
import { findPartnerId } from '@/lib/link-layout';
import { cn } from '@/lib/utils';
import { PhotoCropSheet } from './PhotoCropSheet';
import { fittedTextLook, resolvePictureFit, writePictureFit, type PictureFitChoice } from '@/lib/picture-fit';
import { analyzePictureEdge } from '@/lib/logo-detect';
import { linkThumbBox } from '@/lib/link-thumb-box';
import { usePastedImage } from '@/hooks/usePastedImage';
import { usePlanLock } from '@/hooks/usePlanLock';
import { PlanLockTag } from '@/components/PlanLock';
import { clearDockedLink, dockedLinkId } from '@/lib/showcase';
import { StyledLinks } from '@/components/blocks/link-styles/StyledLinks';
import { pageBase } from '@/components/blocks/link-styles/shared';
import type { BlockItem as PageItem } from '@/components/blocks/types';
import {
  LINK_FIELDS_MAX,
  LINK_FIELD_LABEL_MAX,
  LINK_FIELD_VALUE_MAX,
  LINK_LABEL_MAX,
  isFeaturedCard,
  linkStyleOf,
  mixesLinks,
  planLinkRuns,
  readLinkFields,
  resolveLinkStyle,
  rowNumberOf,
  writeFeaturedCard,
  writeLinkFields,
  writeLinkKind,
  type LinkField,
  type LinkStyle,
} from '@/lib/link-styles';
import { resolveLook } from '@/lib/page-look';
import { LookThemeContext } from '@/components/sheet-look';
import { MainLink } from '@/components/blocks/link-styles/MainLink';
import { withEffectivePageStyle } from '@/lib/surface';
import { getThemeWithDefaults, type PageId, type ThemeJson } from '@/lib/theme-defaults';

const MAX_ITEMS = ITEM_CAPS.links;

/** The editor panel's own background. */
const PANEL_COLOR = '#0e0c09';

/** IMG.FIT.1 — the most an upload waits for its picture to be read before the
 *  framing sheet opens anyway (in Fill). */
const PICTURE_READ_CAP_MS = 1500;

/** IMG.FIT.1 — the ONE way a card's picture changes: a stored framing (window,
 *  fit, background) belongs to the old picture, so it goes with it. Same URL →
 *  the card untouched. */
function withPicture<T extends { image_url?: string | null; style_json?: Record<string, any> | null }>(card: T, url: string | null): T {
  if ((card.image_url || null) === (url || null)) return card;
  return { ...card, image_url: url, style_json: writePictureFit(card.style_json, { mode: 'cover' }) };
}

/** FIRST.RUN.1 — a picture PULLED from a pasted link starts in "Fit whole
 *  picture": a link preview usually carries its own words, and Fill would crop
 *  them. The framing sheet is not opened. A card already showing this picture
 *  is left exactly as it is (a saved card is never re-framed). */
function withPulledPicture<T extends { image_url?: string | null; style_json?: Record<string, any> | null }>(card: T, url: string): T {
  if ((card.image_url || null) === url) return card;
  return { ...card, image_url: url, style_json: writePictureFit(card.style_json, { mode: 'fit', bg: null }) };
}

/** FIRST.RUN.1 — the pulled picture's own edge colour becomes the background
 *  behind it, while the card still shows that picture in the Fit it was given
 *  and no background has been chosen. */
function withPulledEdge<T extends { image_url?: string | null; style_json?: Record<string, any> | null }>(card: T, url: string, bg: string | null): T {
  if (!bg || card.image_url !== url) return card;
  const now = resolvePictureFit(card.style_json, 1);
  if (now.mode !== 'fit' || now.bg) return card;
  return { ...card, style_json: writePictureFit(card.style_json, { mode: 'fit', bg }) };
}

/** The picture's edge colour, or null when it cannot be read in time (a remote
 *  picture without CORS, a slow host). Never rejects. */
const readPulledEdge = (url: string): Promise<string | null> => Promise.race([
  analyzePictureEdge(url).then((read) => read?.edgeColor ?? null).catch(() => null),
  new Promise<null>((resolve) => setTimeout(() => resolve(null), PICTURE_READ_CAP_MS)),
]);

const isCardSize = (size: string | null | undefined) => size === 'big' || size === 'small';

type BlockItem = Tables<'block_items'>;

const VALID_SIZES = ['big', 'medium', 'small', 'button'] as const;
type ItemSize = typeof VALID_SIZES[number];

function parseSize(value: string | null | undefined): ItemSize {
  return (VALID_SIZES as readonly string[]).includes(value || '')
    ? (value as ItemSize)
    : 'big';
}

// (button shapes moved to src/lib/button-shapes.ts — now a GLOBAL theme setting)

// Accept bare web domains (FL.12). When the input looks like a web URL/domain
// WITHOUT a protocol, prepend "https://" so users need not type it. Leaves
// already-schemed URLs, emails, and phone numbers untouched — phone/email
// handling is unchanged. The scheme class excludes "." so a bare domain with a
// port ("x.com:8080") is still normalized rather than mistaken for a scheme.
function normalizeUrl(raw: string | null | undefined): string {
  const v = (raw || '').trim();
  if (!v) return v;
  if (/^[a-z][a-z0-9+-]*:/i.test(v)) return v; // already has a scheme (https://, mailto:, tel:)
  if (v.includes('@')) return v;               // email
  if (/^[\d+\-\s()]+$/.test(v)) return v;       // phone (digits / + / - / spaces / parens)
  if (v.includes('.')) return `https://${v}`;   // bare web domain
  return v;
}

// Title is optional — when empty, fall back to the URL's hostname so the card
// is not blank (FL.11). That hostname logic now lives in src/lib/link-label.ts
// (imported above) so the editor's save fallback and the public render share
// one home; TL.POLISH.1d added the sibling rule that a title which IS a URL
// counts as no title at all.

// TL.POLISH.1d — the panel preview shows what the VISITOR will read, so a title
// that is itself a URL previews as the clean hostname it will save as. An empty
// title is deliberately left alone here: the preview still needs to fall through
// to its "Title" placeholder while the card is being filled in.
const previewLabel = (c: { label: string; url: string }): string =>
  looksLikeUrl(c.label) ? displayLabel(c.label, c.url) : c.label;

interface LinksBlockConfig {
  style: BlockStyleConfig;
}

export interface LinkItem {
  id: string;
  label: string;
  url: string;
  subtitle?: string;
  badge?: string;
  is_adult?: boolean;
  image_url?: string | null;
  size?: 'big' | 'medium' | 'small' | 'button';
  bg_color?: string | null;
  title_color?: string | null;
  style_json?: Record<string, any> | null;
  /** STOREFRONT.LOOK.1 — a Menu lines link's price, saved as a product's is. */
  price?: number | null;
  currency?: string | null;
}

/** A block_items row as the editor holds it — on load AND after a save, so a
 *  just-saved card and a fresh load compare equal (TL.LINKS.ADD.1). */
function toLinkItem(item: BlockItem): LinkItem {
  return {
    id: item.id,
    label: item.label,
    url: item.url,
    subtitle: item.subtitle || '',
    badge: item.badge || '',
    is_adult: item.is_adult || false,
    image_url: item.image_url || null,
    size: parseSize(item.size),
    bg_color: item.bg_color ?? null,
    title_color: item.title_color ?? null,
    style_json: (item.style_json as Record<string, any> | null) ?? null,
    price: item.price ?? null,
    currency: item.currency ?? null,
  };
}

/** What a successful Save hands back to the detail panel: the rows as saved. */
type SavedCards = { primary: LinkItem; partner: LinkItem | null };

/** TL.LINKS.ADD.1 — what isDirty compares: both cards, every persisted field. */
const dirtyKey = (a: LinkItem, b: LinkItem | null) => JSON.stringify({ a, b });

type UnfurlMeta = { title?: string | null; image?: string | null; description?: string | null; siteName?: string | null };

/** FIRST.RUN.1 — a slot that was opened from a seeded sample: its stored text
 *  (the hints), the row as stored, and the emptied draft it opened as. */
type OpenSample = { hints: SampleHints; stored: LinkItem; opened: LinkItem };
const asOpenSample = (stored: LinkItem): { card: LinkItem; sample: OpenSample | null } => {
  const { draft, hints } = openSampleDraft(stored);
  // A card that was never saved has no stored text to hint at.
  return { card: draft, sample: hints && !stored.id.startsWith('new-') ? { hints, stored, opened: draft } : null };
};

/** TL.LINKS.ADD.1 — the most Add/Save will wait for an unfurl before saving. */
const SAVE_UNFURL_CAP_MS = 4000;

// Text input with a clear (X) button and an INSET focus ring. The shared Input's
// default focus ring is outset (ring-2 + ring-offset-2 = 4px beyond the box),
// which clips at the narrow slide-in panel's edges; ring-inset keeps the gold
// "editing" outline inside the box so it always fits. The X clears the field.
function ClearableInput({
  onClear,
  className,
  ...props
}: React.ComponentProps<typeof Input> & { onClear: () => void }) {
  const { t } = useLanguage();
  const hasValue = typeof props.value === 'string' && props.value.length > 0;
  return (
    <div className="relative">
      <Input className={cn('pr-9 focus-visible:ring-inset', className)} {...props} />
      {hasValue && (
        <button
          type="button"
          aria-label={t('linksEditor.clear')}
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClear}
          className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

// WA.1 — WhatsApp deep-link builder. Replaces the raw URL field for WhatsApp
// items: a curated country picker + a digits-only number + an optional prefill
// message compose an exact wa.me URL, written back to the item's `url`. Keyed by
// item id in the caller so it re-parses when the active card changes; within one
// item it's self-managed and composes → onChange on every edit. Panel-first
// layout: the country trigger is compact (flag + dial), the number takes the
// rest of the row, the message is a full-width textarea.
function WhatsAppBuilder({
  value,
  onChange,
}: {
  value: string;
  onChange: (url: string) => void;
}) {
  const defaultIso = useWhatsAppCountry();
  const { t, language } = useLanguage();
  const initial = useRef(parseWhatsAppUrl(value, defaultIso)).current;
  const [iso, setIso] = useState(initial.iso);
  const [number, setNumber] = useState(initial.number);
  const [message, setMessage] = useState(initial.message);

  const current = WHATSAPP_COUNTRIES.find((c) => c.iso === iso) ?? WHATSAPP_COUNTRIES[0];
  const emit = (nextIso: string, nextNumber: string, nextMessage: string) => {
    const dial = (WHATSAPP_COUNTRIES.find((c) => c.iso === nextIso) ?? WHATSAPP_COUNTRIES[0]).dial;
    onChange(composeWhatsAppUrl(dial, nextNumber, nextMessage));
  };

  const onIso = (v: string) => { setIso(v); emit(v, number, message); };
  const onNumber = (raw: string) => {
    // Digits only while it is typed; the link is composed from what they mean
    // (no leading 0, no second country code), and the box says so on the way out.
    const digits = raw.replace(/\D/g, '');
    setNumber(digits);
    const read = readWhatsAppNumber(raw, iso);
    emit(read.iso, read.number, message);
  };
  // LOCALE.1: a pasted number, or one just finished, is shown as it was read:
  // the country it names, then the number alone. Nothing changes for one that is right.
  const settleNumber = (raw: string) => {
    const read = readWhatsAppNumber(raw, iso);
    if (read.iso === iso && read.number === number) return;
    setIso(read.iso);
    setNumber(read.number);
    emit(read.iso, read.number, message);
  };
  const onMessage = (raw: string) => { setMessage(raw); emit(iso, number, raw); };

  // Light, non-blocking validation: a plausible international number is ~7–15
  // digits (national part). Flag out-of-range gently; never stop the save.
  const plausible = readWhatsAppNumber(number, iso).number.length;
  const showHint = number.length > 0 && (plausible < 6 || plausible > 15);

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label className="text-sm">{t('waBuilder.phoneLabel')}</Label>
        <div className="flex gap-2">
          <Select value={iso} onValueChange={onIso}>
            <SelectTrigger className="h-10 w-28 shrink-0 text-sm">
              <span className="truncate">{current.flag} +{current.dial}</span>
            </SelectTrigger>
            <SelectContent>
              {WHATSAPP_COUNTRIES.map((c) => (
                <SelectItem key={c.iso} value={c.iso}>
                  <span className="truncate">{c.flag} {countryName(c, language)} +{c.dial}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            value={number}
            onChange={(e) => onNumber(e.target.value)}
            onPaste={(e) => {
              e.preventDefault();
              // Pasted over a selection (or an empty box) it stands alone; otherwise it goes in at the caret.
              const box = e.currentTarget;
              const [from, to] = [box.selectionStart ?? number.length, box.selectionEnd ?? number.length];
              const text = e.clipboardData.getData('text');
              settleNumber(from === 0 && to === number.length ? text : number.slice(0, from) + text.replace(/\D/g, '') + number.slice(to));
            }}
            onBlur={() => settleNumber(number)}
            inputMode="numeric"
            placeholder={current.sample}
            aria-label={t('waBuilder.phoneLabel')}
            className="h-10 min-w-0 flex-1 focus-visible:ring-inset"
          />
        </div>
        {showHint && <p className="text-xs text-[#C9A55C]">{t('waBuilder.numberHint')}</p>}
      </div>

      <div className="space-y-1">
        <Label className="text-sm">{t('waBuilder.messageLabel')}</Label>
        <Textarea
          value={message}
          onChange={(e) => onMessage(e.target.value)}
          placeholder={t('waBuilder.messagePlaceholder')}
          maxLength={600}
          rows={3}
          className="focus-visible:ring-inset"
        />
        <p className="text-[11px] leading-snug text-muted-foreground/70">{t('waBuilder.messageHelp')}</p>
      </div>
    </div>
  );
}

/**
 * LINK.STYLE.1 — the panel's preview of one link in the block's style: the page's
 * own component on the page's own background, with the link's real number (a
 * wallet card always open). A picture of the link, so nothing in it can be
 * tapped or tabbed to.
 */
function StyledPreview({
  linkStyle,
  item,
  number,
  theme,
  avatarUrl,
  sheetTheme,
  main,
}: {
  linkStyle: Exclude<LinkStyle, 'buttons'>;
  item: LinkItem;
  number: number;
  theme: ThemeJson;
  avatarUrl?: string;
  /** SHEET.LOOK.1: the page wears the Sheet theme, so the link is drawn in its
   *  lettering; `main`: this link is the block's main link (the compact card). */
  sheetTheme?: boolean;
  main?: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  // React 18 has no `inert` prop.
  useEffect(() => { boxRef.current?.setAttribute('inert', ''); }, []);
  const base = pageBase(theme);
  const onPanel = base.toLowerCase() === PANEL_COLOR;
  return (
    <div
      ref={boxRef}
      data-testid="link-style-preview"
      data-look-theme={sheetTheme ? 'hoja' : undefined}
      className={cn('absolute inset-0 flex items-center justify-center overflow-hidden', !onPanel && 'rounded-2xl px-4')}
      style={onPanel ? undefined : { background: base }}
    >
      <div className={cn('w-full', linkStyle === 'wallet' && 'max-w-[300px]')}>
        <ProfileAvatarContext.Provider value={avatarUrl}>
          <LookThemeContext.Provider value={sheetTheme ? 'hoja' : null}>
          {main ? (
            <MainLink item={item as unknown as PageItem} theme={theme} onLinkClick={(e) => e.preventDefault()} />
          ) : (
          <StyledLinks
            linkStyle={linkStyle}
            previewNumber={number}
            // The renderers read the draft's own fields only (as the live-mirror does).
            items={[item as unknown as PageItem]}
            theme={theme}
            onLinkClick={(e) => e.preventDefault()}
          />
          )}
          </LookThemeContext.Provider>
        </ProfileAvatarContext.Provider>
      </div>
    </div>
  );
}

/** LINK.STYLE.1 — a wallet card's details: up to three label / value rows, kept
 *  as typed (Save trims them and drops the empty ones). */
function CardDetails({
  open,
  onToggle,
  value,
  onChange,
}: {
  open: boolean;
  onToggle: () => void;
  value: unknown;
  onChange: (fields: LinkField[] | null) => void;
}) {
  const { t } = useLanguage();
  const stored: Partial<LinkField>[] = Array.isArray(value) ? value : [];
  const rows: LinkField[] = Array.from({ length: LINK_FIELDS_MAX }, (_, i) => ({
    label: String(stored[i]?.label ?? ''),
    value: String(stored[i]?.value ?? ''),
  }));
  const edit = (index: number, patch: Partial<LinkField>) => {
    const next = rows.map((row, i) => (i === index ? { ...row, ...patch } : row));
    while (next.length && !next[next.length - 1].label && !next[next.length - 1].value) next.pop();
    onChange(next.length ? next : null);
  };
  return (
    <div className="space-y-3">
      <button
        type="button"
        data-testid="link-details-toggle"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-center justify-between py-1"
      >
        <span className="text-base font-semibold">{t('linkStyle.details')}</span>
        <ChevronDown className={`h-5 w-5 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && rows.map((row, i) => (
        <div key={i} data-testid="link-details-row" className="flex gap-2">
          <Input
            value={row.label}
            onChange={(e) => edit(i, { label: e.target.value })}
            aria-label={`${t('linkStyle.detailLabel')} ${i + 1}`}
            placeholder={t('linkStyle.detailLabel')}
            maxLength={LINK_FIELD_LABEL_MAX}
            className="h-10 min-w-0 flex-1 focus-visible:ring-inset"
          />
          <Input
            value={row.value}
            onChange={(e) => edit(i, { value: e.target.value })}
            aria-label={`${t('linkStyle.detailValue')} ${i + 1}`}
            placeholder={t('linkStyle.detailValue')}
            maxLength={LINK_FIELD_VALUE_MAX}
            className="h-10 min-w-0 flex-1 focus-visible:ring-inset"
          />
        </div>
      ))}
    </div>
  );
}

function LinkDetailPanel({
  item,
  partnerItem,
  initialActiveSlot,
  isNew,
  blockStyle,
  onBack,
  onSave,
  onDelete,
  onDraftChange,
  panelMode,
  avatarUrl,
  pageAnimation,
  linkStyle: blockLinkStyle,
  sheetTheme,
  ticketTheme,
  showcaseTheme,
  storefrontTheme,
  dock,
  pageTheme,
  numberOf,
}: {
  item: LinkItem;
  partnerItem?: LinkItem | null;
  initialActiveSlot?: 'a' | 'b';
  isNew: boolean;
  blockStyle: BlockStyleConfig;
  onBack: () => void;
  /** Resolves with the saved rows (null on a failed/aborted save), or returns
   *  nothing for a save that only updates local state. */
  onSave: (primary: LinkItem, partner: LinkItem | null) => Promise<SavedCards | null> | void;
  onDelete: (id: string) => void;
  onDraftChange?: (item: LinkItem | null) => void;
  panelMode?: boolean;
  avatarUrl?: string;
  /** ANIM.2: the page-level theme.buttons.animation — labels the Inherit chip. */
  pageAnimation?: string;
  /** LINK.STYLE.1: how the block draws its links, at the owner's plan. */
  linkStyle: LinkStyle;
  /** SHEET.LOOK.1: the page wears the Sheet theme at the owner's plan (a
   *  Grouped list block can then have a main link). */
  sheetTheme?: boolean;
  /** TICKET.LOOK.1: the page wears the Ticket theme at the owner's plan (a
   *  Wallet cards block's featured link is then the open card on top). */
  ticketTheme?: boolean;
  /** SHOWCASE.LOOK.1: the page wears the Showcase theme at the owner's plan (a
   *  small link in a pair with no picture is then a text tile, with a short line). */
  showcaseTheme?: boolean;
  /** STOREFRONT.LOOK.1: the page wears the Storefront theme at the owner's plan (a
   *  Menu lines block's featured link is then the featured item). */
  storefrontTheme?: boolean;
  /** SHOWCASE.LOOK.1: "Dock this link at the bottom" (Pro). `docked` is the id
   *  the page's look names; `onChange` hears the draft id to dock on Save, null
   *  for none, or undefined for no change. Absent → no switch. */
  dock?: { docked: string | null; locked: boolean; hint: string; upsell: () => void; onChange: (id: string | null | undefined) => void };
  /** The page's own theme — what a styled link takes its colours from. */
  pageTheme: ThemeJson;
  /** A link's place in the block, from 1 (the next free one for a new link). */
  numberOf: (id: string) => number;
}) {
  // LINK.STYLE.1 — in a new link style this panel edits what that style shows
  // (link, words, colours, a list's icon). Size, pair, picture, "Show title" and
  // animation belong to Cards & buttons: hidden here, and saved as they are.
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Card A is the primary (left) item; Card B is the Small partner (right). The
  // tapped half is the initial active slot so editing starts where you clicked.
  const { t, language } = useLanguage();
  const { can } = useEntitlements();
  const canAnimations = can('linkAnimations');
  const showUpsell = useProUpsell();
  // FIRST.RUN.1 — a seeded sample opens EMPTY, its stored text shown as hints
  // (src/lib/sample-draft.ts). The emptied draft is the dirty baseline, so
  // opening and closing a sample writes nothing.
  const tc = (text: string | null | undefined) => translateContent(text, t);
  const [firstOpen] = useState(() => ({ a: asOpenSample(item), b: partnerItem ? asOpenSample(partnerItem) : null }));
  const [cardA, setCardA] = useState<LinkItem>(firstOpen.a.card);
  const [cardB, setCardB] = useState<LinkItem | null>(firstOpen.b?.card ?? null);
  // SHEET.LOOK.1 — where rows and boxes mix (Cards & buttons, Grouped list) the
  // style is the LINK's own: a list row is edited as a Grouped list link, a box
  // as a card or a button. In Song rows and Wallet cards it is the block's.
  const planLock = usePlanLock();
  const linkStyle = linkStyleOf(cardA.style_json, blockLinkStyle, planLock.lookPlan);
  const mixes = mixesLinks(blockLinkStyle);
  const styled = linkStyle !== 'buttons';
  const isWallet = linkStyle === 'wallet';
  const isGrouped = linkStyle === 'grouped';
  // STOREFRONT.LOOK.1 — Menu lines: the name, the price and the short line under it.
  const isMenu = linkStyle === 'menu';
  const [sample, setSample] = useState<Record<'a' | 'b', OpenSample | null>>({ a: firstOpen.a.sample, b: firstOpen.b?.sample ?? null });
  /** The sample this slot still is: opened from one and not touched since. */
  const untouchedSample = (slot: 'a' | 'b', card: LinkItem | null): OpenSample | null => {
    const from = sample[slot];
    return from && card && JSON.stringify(card) === JSON.stringify(from.opened) ? from : null;
  };
  const [activeSlot, setActiveSlot] = useState<'a' | 'b'>(
    initialActiveSlot === 'b' && partnerItem ? 'b' : 'a',
  );
  const [colorTab, setColorTab] = useState<'title' | 'background' | 'border'>('background');
  const [colorOpen, setColorOpen] = useState(false);
  const [gradientStop, setGradientStop] = useState<'from' | 'to'>('from');
  const [unfurling, setUnfurling] = useState(false);
  // TL.LINKS.ADD.1 — Save/Add is live only when the cards differ from what was
  // loaded / last saved, and is locked while a save is in flight.
  const [saving, setSaving] = useState(false);
  const { isDirty, markClean } = useDirtyBaseline({ a: cardA, b: cardB }, (c) => dirtyKey(c.a, c.b));
  // SHOWCASE.LOOK.1 — the dock switch's draft: undefined until it is touched.
  // One link at a time: docking this one takes the place of any other.
  const [dockDraft, setDockDraft] = useState<string | null | undefined>(undefined);
  const dockedNow = dockDraft === undefined ? dock?.docked ?? null : dockDraft;
  const dockDirty = dockDraft !== undefined && dockDraft !== (dock?.docked ?? null);
  const [confirmRevert, setConfirmRevert] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Cards vs Buttons is DERIVED from the primary card's size — a single
  // Big/Medium/Small/Button row drives the whole page (no separate tab).
  const sizeTab: 'cards' | 'buttons' = (cardA.size === 'medium' || cardA.size === 'button') ? 'buttons' : 'cards';

  // Pair mode is on whenever the primary card is Small: two half-width slots are
  // edited as a unit and the form below binds to whichever slot is active.
  const isPair = !styled && cardA.size === 'small';
  const activeIsB = activeSlot === 'b' && cardB != null;
  const activeKey: 'a' | 'b' = activeIsB ? 'b' : 'a';
  const active = activeIsB ? (cardB as LinkItem) : cardA;
  /** The texts the active slot was opened with (see starterText). */
  const opened = activeIsB ? firstOpen.b?.card : firstOpen.a.card;
  // POSTER.PIECES.1 — Song rows only: this link is the one drawn first, as the
  // big card. Its subtitle and picture show on that card, so their fields do
  // too; switched off they are hidden again and stay saved.
  const isIndex = linkStyle === 'index';
  // SHEET.LOOK.1 — on a Sheet-theme page a Grouped list block has the same
  // choice: its featured link is the main link, the compact card drawn first.
  // TICKET.LOOK.1 — and on a Ticket-theme page a Wallet cards block: its
  // featured link is the open card on top of the stack. Nothing else about the
  // link's fields changes there (a wallet card already has them).
  const canFeature = isIndex || (blockLinkStyle === 'grouped' && isGrouped && !!sheetTheme) || (blockLinkStyle === 'wallet' && isWallet && !!ticketTheme)
    // STOREFRONT.LOOK.1 — and on a Storefront-theme page a Menu lines block: its featured link is the featured item.
    || (isMenu && !!storefrontTheme);
  const isFeatured = canFeature && isFeaturedCard(active.style_json);
  const isMain = isFeatured && isGrouped;

  // Per-slot unfurl bookkeeping so each card auto-fills independently. lastUrl
  // marks the existing URL as already-seen; titleEdited/imageEdited freeze a
  // field once the user edits it this session.
  const unfurlState = useRef<Record<'a' | 'b', { lastUrl: string; titleEdited: boolean; imageEdited: boolean }>>({
    a: { lastUrl: normalizeUrl(firstOpen.a.card.url || ''), titleEdited: false, imageEdited: false },
    b: { lastUrl: normalizeUrl(firstOpen.b?.card.url || ''), titleEdited: false, imageEdited: false },
  });
  // FIRST.RUN.1 — the picture each slot's link last answered with, and the
  // read of its edge colour while that is still in flight (Save waits for it).
  const pulled = useRef<Record<'a' | 'b', { url: string; image: string } | null>>({ a: null, b: null });
  const edgeRead = useRef<Record<'a' | 'b', Promise<{ url: string; bg: string | null }> | null>>({ a: null, b: null });
  // TL.LINKS.ADD.1 — the unfurl request per slot, keyed by URL, so Add/Save can
  // await one the typing pause already started instead of firing a second.
  const unfurlRequest = useRef<Record<'a' | 'b', { url: string; promise: Promise<UnfurlMeta | null> } | null>>({
    a: null,
    b: null,
  });
  const requestMeta = (slot: 'a' | 'b', normalized: string): Promise<UnfurlMeta | null> => {
    const cached = unfurlRequest.current[slot];
    if (cached && cached.url === normalized) return cached.promise;
    const promise = supabase.functions
      .invoke('unfurl', { body: { url: normalized } })
      .then(({ data, error }) => (error || !data ? null : (data as UnfurlMeta)))
      .catch(() => null);
    unfurlRequest.current[slot] = { url: normalized, promise };
    return promise;
  };
  /** Only a picture CARD takes its link's picture, and only in Cards & buttons. */
  const takesPicture = (card: LinkItem | null) => !styled && isCardSize(card?.size);
  // Auto-fill only fields the user hasn't touched. Once a field is edited
  // (including cleared), it's frozen — so a deleted title stays deleted.
  const applyMeta = (card: LinkItem, st: { titleEdited: boolean; imageEdited: boolean }, meta: UnfurlMeta | null): LinkItem => {
    if (!meta) return card;
    let next = { ...card };
    // FIRST.RUN.1 — the page's own title, cleaned for a card (site name off, 60 characters).
    if (!st.titleEdited && meta.title && meta.title.trim()) {
      next.label = cleanPulledTitle(meta.title, { siteName: meta.siteName, url: card.url });
    }
    // FIRST.RUN.1 — a pulled picture belongs to a CARD, and starts in Fit. On
    // a button the icon slot is the creator's choice ("Use link icon"), so the
    // picture waits in `pulled` until the draft becomes a card (pickSize).
    if (!st.imageEdited && meta.image && takesPicture(next)) next = withPulledPicture(next, meta.image);
    // Subtitle is user-only — never auto-filled from the link's OG description (it's optional).
    return next;
  };

  const setActive = (updater: (prev: LinkItem) => LinkItem) => {
    if (activeIsB) setCardB(prev => (prev ? updater(prev) : prev));
    else setCardA(updater);
  };
  // LOCALE.1: a link with no price yet takes the page's currency; one with a price keeps its own.
  const pageCurrency = useRegion()?.currency ?? 'USD';
  const priceCurrency = active.price == null ? pageCurrency : active.currency || 'USD';
  const priceText = usePriceText(active.price, priceCurrency, (price) =>
    setActive((prev) => ({ ...prev, price, currency: price == null ? prev.currency ?? null : prev.price == null ? pageCurrency : prev.currency || 'USD' })));
  const update = (field: keyof LinkItem, value: any) => {
    setActive(prev => {
      const next = { ...prev, [field]: value };
      // ADULT.2a auto-flag: adopting an adult platform's URL gates the link.
      // Keyed on the platform CHANGING, not on every keystroke or save — so a
      // creator who un-gates an auto-flagged link keeps that choice, and the
      // 18+ toggle below stays the override in both directions.
      if (field === 'url') {
        const wasPlatform = platformFromUrl(prev.url);
        const nowPlatform = platformFromUrl(value);
        if (nowPlatform && nowPlatform !== wasPlatform && isAdultPlatformLabel(nowPlatform)) {
          next.is_adult = true;
        }
      }
      return next;
    });
  };

  // Choose the size for the whole link group (Card A). Picking Small opens pair
  // mode (Card B slot appears); any other size closes it and drops Card B.
  // FIRST.RUN.1 — the pulled picture follows the shape: a button drops one the
  // creator did not choose (an uploaded, pasted or framed picture stays); a card
  // with no picture takes the one its link answered with, in Fit.
  const pickSize = (key: 'big' | 'medium' | 'small' | 'button') => {
    setActiveSlot('a');
    const st = unfurlState.current.a;
    const got = pulled.current.a;
    const reshape = (prev: LinkItem): LinkItem => {
      if (st.imageEdited || !got) return prev;
      if (isCardSize(key)) {
        return !prev.image_url && got.url === normalizeUrl(prev.url) ? withPulledPicture(prev, got.image) : prev;
      }
      return prev.image_url === got.image ? withPicture(prev, null) : prev;
    };
    if (key === 'small') {
      setCardA(prev => ({ ...reshape(prev), size: 'small' }));
    } else {
      setCardB(null);
      setCardA(prev => ({ ...reshape(prev), size: key }));
    }
    if (isCardSize(key) && got && !st.imageEdited && !cardA.image_url) framePulled('a', got.image);
    // SHEET.LOOK.1: a size makes the link a box (in a Grouped list block, a box
    // among the rows; a link that was a list row in a Cards & buttons block is
    // one of its boxes again).
    if (mixes) setCardA((prev) => ({ ...prev, style_json: writeLinkKind(prev.style_json, 'box', blockLinkStyle) }));
  };
  // SHEET.LOOK.1 — "List": the link is a row of a grouped list (among boxes, in a
  // Cards & buttons block). Its size and picture stay saved for the way back.
  // A link style, so Pro: a plan without them gets the upsell instead.
  const pickList = () => {
    if (!mixes) return;
    if (blockLinkStyle === 'buttons' && planLock.lookLocked('itemCard', 'grouped')) { planLock.upsell('linkStyles'); return; }
    setActiveSlot('a');
    setCardB(null);
    setCardA((prev) => ({ ...prev, style_json: writeLinkKind(prev.style_json, 'row', blockLinkStyle) }));
  };

  // Tap the second slot: create an empty Small partner on first tap, then edit it.
  const selectSlotB = () => {
    if (!cardB) {
      setCardB({
        id: `new-${Date.now()}-${Math.random()}`,
        label: '', url: '', subtitle: '', badge: '',
        is_adult: false, image_url: null, size: 'small',
        bg_color: null, title_color: null, style_json: null,
      });
    }
    setActiveSlot('b');
  };

  // Swap left/right: exchange Card A and Card B content (ids travel with the
  // content, so on Save the swap persists as a reorder). The active highlight
  // stays on its side; the per-slot unfurl bookkeeping travels too.
  const swapCards = () => {
    if (!cardB) return;
    const a = cardA;
    const b = cardB;
    setCardA({ ...b, size: 'small' });
    setCardB({ ...a, size: 'small' });
    const t = unfurlState.current.a;
    unfurlState.current.a = unfurlState.current.b;
    unfurlState.current.b = t;
    const r = unfurlRequest.current.a;
    unfurlRequest.current.a = unfurlRequest.current.b;
    unfurlRequest.current.b = r;
    const p = pulled.current.a;
    pulled.current.a = pulled.current.b;
    pulled.current.b = p;
    const e = edgeRead.current.a;
    edgeRead.current.a = edgeRead.current.b;
    edgeRead.current.b = e;
    // A sample travels with its content: the slot it lands in opened from it.
    setSample(prev => ({
      a: prev.b ? { ...prev.b, opened: { ...prev.b.opened, size: 'small' } } : null,
      b: prev.a ? { ...prev.a, opened: { ...prev.a.opened, size: 'small' } } : null,
    }));
  };

  // Live-mirror the draft to the preview (single-card only). Pair mode suppresses
  // the partial mirror — the channel can't represent two cards — so the panel's
  // own two-slot preview shows the pair and the live preview refreshes on Save.
  // FIRST.RUN.1 — a sample nobody has typed into mirrors nothing: the canvas
  // keeps showing the sample card, not the emptied draft.
  const mirrorsDraft = !isPair && !untouchedSample('a', cardA);
  useEffect(() => { onDraftChange?.(mirrorsDraft ? cardA : null); }, [cardA, mirrorsDraft]);
  useEffect(() => () => { onDraftChange?.(null); }, []);

  // FIRST.RUN.1 — read the pulled picture's edge colour (capped) and give it to
  // the card as its Fit background. A late answer for a picture that has since
  // been replaced, or that the creator has since framed, is dropped.
  const framePulled = (slot: 'a' | 'b', url: string) => {
    const read = readPulledEdge(url).then((bg) => ({ url, bg }));
    edgeRead.current[slot] = read;
    void read.then(({ bg }) => {
      if (edgeRead.current[slot] === read) edgeRead.current[slot] = null;
      if (!bg || unfurlState.current[slot].imageEdited) return;
      setSlot(slot, (c) => withPulledEdge(c, url, bg));
    });
    return read;
  };

  // --- unfurl: auto-fill title + image from the active card's URL (best-effort) ---
  const handleUnfurl = async () => {
    const slot = activeKey;
    const st = unfurlState.current[activeKey];
    const normalized = normalizeUrl(active.url);
    if (!/^https?:\/\//i.test(normalized)) return;            // only real web URLs
    if (isWhatsAppUrl(normalized)) return;                    // WA.1: wa.me deep links have no OG metadata to fetch
    if (st.titleEdited && st.imageEdited && active.label.trim() && active.image_url) return; // user set both → nothing to auto-fill
    if (st.lastUrl === normalized) return;                    // already tried this exact URL
    st.lastUrl = normalized;

    setUnfurling(true);
    try {
      const meta = await requestMeta(activeKey, normalized);
      if (!meta) return;
      pulled.current[slot] = meta.image ? { url: normalized, image: meta.image } : null;
      setActive(prev => applyMeta(prev, st, meta));
      const now = slot === 'b' ? cardsNow.current.b : cardsNow.current.a;
      if (meta.image && !st.imageEdited && takesPicture(now) && now?.image_url !== meta.image) framePulled(slot, meta.image);
    } catch {
      /* silent — autofill is best-effort, never blocks the user */
    } finally {
      setUnfurling(false);
    }
  };

  // Auto-unfurl as the user types (Link.me-style): when typing pauses and the
  // active card's URL looks like a complete domain, fetch metadata. handleUnfurl's
  // per-slot guards prevent duplicate fetches and never overwrite user fields.
  useEffect(() => {
    const candidate = (active.url || '').trim();
    if (!/\.[a-z]{2,}([/:?#].*)?$/i.test(candidate)) return;
    const id = setTimeout(() => { handleUnfurl(); }, 700);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active.url, activeSlot]);

  // Per-link style overrides live on block_items.style_json (additive — any
  // future keys are preserved). Writing null removes the key; empty → null.
  const setStyleField = (key: string, value: string | number | boolean | Record<string, unknown> | null) => {
    setActive(prev => {
      const next: Record<string, any> = { ...(prev.style_json || {}) };
      if (value === null) delete next[key];
      else next[key] = value;
      return { ...prev, style_json: Object.keys(next).length ? next : null };
    });
  };

  // FIRST.RUN.1 — on a button the icon slot is the creator's choice alone
  // (off, Platform, Photo). A card picture the draft still carries would win
  // that slot on the page, so making a choice clears it, through withPicture.
  // LINK.STYLE.1 — in a list the picture stays (Cards & buttons still shows it);
  // the icon choice itself is what outranks it there (GroupedList).
  const setButtonIcon = (choice: { icon_source?: string | null; icon_image?: string | null }) => {
    setActive(prev => {
      const cleared = styled ? prev : withPicture(prev, null);
      const next: Record<string, any> = { ...(cleared.style_json || {}) };
      for (const [key, value] of Object.entries(choice)) {
        if (value == null) delete next[key];
        else next[key] = value;
      }
      return { ...cleared, style_json: Object.keys(next).length ? next : null };
    });
  };

  // ANIM.1/ANIM.2: the motion effect on THIS card, and the guarded picker.
  // ABSENT = Inherit the page-level effect (the ANIM.2 default); an explicit
  // 'none' is stored to hold THIS card still against a page value. Inherit and
  // 'none' are free; paintable effects are PRO — a free profile sees the picker
  // but a locked pick raises the upsell instead of writing (save strips too).
  const rawAnimation = (active.style_json as Record<string, any> | null)?.animation;
  const currentAnimation: string =
    rawAnimation === 'none' || isAnimationId(rawAnimation) ? rawAnimation : 'inherit';
  const pickAnimation = (id: string) => {
    if (id !== 'none' && id !== 'inherit' && !canAnimations) {
      showUpsell(t('linksEditor.animations'), t('linksEditor.animationsUpsell'));
      return;
    }
    setStyleField('animation', id === 'inherit' ? null : id);
  };

  // Per-card preview theme/style — mirror LinksBlock's per-item overrides so the
  // slot previews match the live profile: bg_color → fill, title_color → text.
  // Per-link gradient → CSS string (135deg, start→end). Mirrors LinksBlock.
  const gradFor = (c: LinkItem): string | undefined => {
    const g = (c.style_json as Record<string, any> | null)?.bg_gradient as { from?: string; to?: string } | undefined;
    return g ? `linear-gradient(135deg, ${g.from || '#C9A55C'}, ${g.to || '#5B3FA0'})` : undefined;
  };
  const themeFor = (c: LinkItem) => {
    const g = (c.style_json as Record<string, any> | null)?.bg_gradient as { from?: string } | undefined;
    const fillBase = c.bg_color || g?.from;
    return (fillBase || c.title_color)
      ? {
          ...DEFAULT_THEME,
          buttons: {
            ...DEFAULT_THEME.buttons,
            ...(fillBase ? { fill_color: fillBase } : {}),
            ...(c.title_color ? { text_color: c.title_color } : {}),
          },
        }
      : DEFAULT_THEME;
  };
  const blockStyleFor = (c: LinkItem): Partial<BlockStyleConfig> => {
    const cj = c.style_json || {};
    const filled = !!c.bg_color || !!gradFor(c);
    return {
      ...blockStyle,
      ...(cj.border_width != null ? { border_width: cj.border_width } : {}),
      ...(cj.border_color ? { border_color: cj.border_color } : {}),
      ...(filled ? { variant: 'filled' as const, background_opacity: 1 } : {}),
    };
  };
  const previewTheme = themeFor(active);
  const previewBlockStyle = blockStyleFor(active);

  // ── IMG.FIT.1 — the card's picture: Fill (zoom/pan) or Fit whole picture ──
  // The sheet is the shared fitter (PhotoCropSheet + src/lib/picture-fit); it
  // edits the DRAFT only — nothing reaches a row until the panel's own Save
  // (style_json is already inside dirtyKey and buildItemPayload).
  const [pictureSheet, setPictureSheet] = useState<{ slot: 'a' | 'b'; src: string; edgeColor?: string | null } | null>(null);
  // The cards as they now stand, for the upload flow's late answers.
  const cardsNow = useRef<{ a: LinkItem; b: LinkItem | null }>({ a: cardA, b: cardB });
  useEffect(() => { cardsNow.current = { a: cardA, b: cardB }; });
  // Each slot's uploader (ThumbnailUpload's own prepare-and-upload), for paste.
  const uploadA = useRef<((file: File) => void) | null>(null);
  const uploadB = useRef<((file: File) => void) | null>(null);

  const setSlot = (slot: 'a' | 'b', updater: (c: LinkItem) => LinkItem) => {
    if (slot === 'b') setCardB(prev => (prev ? updater(prev) : prev));
    else setCardA(updater);
  };
  // The box the slot's picture paints into on the live page: a pair half is
  // 4:3, the single card is a Large 16:10 — from the one aspect table.
  const slotBoxAspect = (slot: 'a' | 'b') =>
    (slot === 'b' || isPair ? linkThumbBox('small', 'half') : linkThumbBox('big', 'full')).aspect;

  // An UPLOAD (picked or pasted) landed on a Large/Small card: read the picture
  // (capped), give a logo-like one Fit on its own edge colour, then open the
  // sheet for that slot on the draft. A late read for a picture that has since
  // been replaced is dropped.
  const framePicture = async (slot: 'a' | 'b', url: string) => {
    const size = slot === 'b' ? 'small' : cardsNow.current.a.size;
    if (size !== 'big' && size !== 'small') return;
    const read = await Promise.race([
      analyzePictureEdge(url),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), PICTURE_READ_CAP_MS)),
    ]);
    const now = slot === 'b' ? cardsNow.current.b : cardsNow.current.a;
    if (!now || now.image_url !== url) return;
    if (read?.isLogo) {
      setSlot(slot, (c) => (c.image_url === url
        ? { ...c, style_json: writePictureFit(c.style_json, { mode: 'fit', bg: read.edgeColor }) }
        : c));
    }
    setPictureSheet({ slot, src: url, edgeColor: read ? read.edgeColor : undefined });
  };

  // The one "the picture changed" path for an upload: the old framing goes
  // with the old picture (withPicture), then the new one is framed.
  const pictureChanged = (slot: 'a' | 'b', url: string | null) => {
    unfurlState.current[slot].imageEdited = true;
    setSlot(slot, (c) => withPicture(c, url));
    if (url) void framePicture(slot, url);
  };

  // Adjust: however the picture got there (uploaded, pasted, pulled from the
  // link). The sheet reads the edge colour itself and does not wait for it.
  const openAdjust = (slot: 'a' | 'b') => {
    const card = slot === 'b' ? cardB : cardA;
    if (!card?.image_url) return;
    setPictureSheet({ slot, src: card.image_url });
  };

  const applyPictureChoice = (slot: 'a' | 'b', src: string, choice: PictureFitChoice) => {
    // A framing the creator chose is theirs: a pulled picture never replaces it.
    unfurlState.current[slot].imageEdited = true;
    setSlot(slot, (c) => (c.image_url === src ? { ...c, style_json: writePictureFit(c.style_json, choice) } : c));
    setPictureSheet(null);
  };

  // Paste a picture onto the active Large/Small card (text paste is untouched).
  usePastedImage(
    !styled && !pictureSheet && (active.size === 'big' || active.size === 'small'),
    (file) => (activeKey === 'b' ? uploadB : uploadA).current?.(file),
  );

  const adjustButton = (slot: 'a' | 'b', corner: string) => (
    <button
      type="button"
      data-testid="link-picture-adjust"
      aria-label={t('linksEditor.adjustPicture')}
      onClick={(e) => { e.stopPropagation(); setActiveSlot(slot); openAdjust(slot); }}
      onKeyDown={(e) => e.stopPropagation()}
      className={`absolute ${corner} h-7 w-7 rounded-full bg-black/55 border border-white/20 backdrop-blur-sm flex items-center justify-center text-white`}
    >
      <Crop className="h-3.5 w-3.5" />
    </button>
  );

  // One small slot in the pair preview: a filled card (cover + title + camera) or
  // an "add second" placeholder. Tapping the body selects the slot as active.
  const renderPairSlot = (card: LinkItem | null, slot: 'a' | 'b') => {
    const isActiveSlot = (slot === 'b') === activeIsB;
    if (!card) {
      return (
        <button
          type="button"
          onClick={selectSlotB}
          className="relative aspect-[4/3] w-full rounded-[14px] border-2 border-dashed border-[#C9A55C]/40 bg-[#C9A55C]/5 flex flex-col items-center justify-center gap-1 text-[#C9A55C] hover:bg-[#C9A55C]/10 transition-colors"
        >
          <Plus className="h-6 w-6" />
          <span className="text-xs font-semibold">{t('linksEditor.addSecond')}</span>
        </button>
      );
    }
    // IMG.FIT.1: the slot paints the draft through the live card's resolver, at
    // the live pair box (4:3). No picture keys → today's <img object-cover>.
    const pic = card.image_url ? resolvePictureFit(card.style_json, linkThumbBox('small', 'half').aspect) : null;
    // IMG.FIT.3: the slot follows the live card — a fitted picture with a
    // stored background puts the title strip on that background, in the colour
    // LinkButton picks (fittedTextLook); "Show title" off paints no title.
    const fitted = pic ? fittedTextLook(pic, card.title_color || themeFor(card).buttons.text_color) : null;
    const titleShown = !!previewLabel(card) && !(card.image_url && card.style_json?.hide_title === true);
    return (
      <ThumbnailUpload
        value={card.image_url}
        onChange={(url) => pictureChanged(slot, url)}
        uploadRef={slot === 'b' ? uploadB : uploadA}
        renderTrigger={({ open, uploading }) => (
          <div
            onClick={() => setActiveSlot(slot)}
            className="relative aspect-[4/3] w-full overflow-hidden rounded-[14px] cursor-pointer"
          >
            {card.image_url && pic?.mode === 'fit' ? (
              // Fit: the whole picture on its background, the title BELOW it.
              <div
                className="absolute inset-0 flex flex-col"
                style={{ background: 'linear-gradient(180deg, rgba(201,165,92,0.10) 0%, rgba(255,255,255,0.02) 100%)' }}
              >
                <div className="relative min-h-0 flex-1 overflow-hidden" style={{ background: pic.bg ?? 'rgba(0,0,0,0.25)' }}>
                  <img src={card.image_url} alt="" className="absolute inset-0 h-full w-full object-contain" />
                </div>
                {titleShown && (
                  <div
                    className="flex-shrink-0 px-2.5 pb-2 pt-1.5 text-left"
                    style={fitted ? { background: fitted.background } : undefined}
                  >
                    <span className="block truncate text-[13px] font-bold" style={{ color: fitted ? fitted.color : card.title_color || '#ffffff' }}>
                      {tc(previewLabel(card))}
                    </span>
                  </div>
                )}
              </div>
            ) : card.image_url && pic?.mode === 'crop' ? (
              <img
                src={card.image_url}
                alt=""
                className="absolute object-cover"
                style={{ ...pic.style, right: 'auto', bottom: 'auto' }}
              />
            ) : card.image_url ? (
              <img src={card.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <div
                className="absolute inset-0"
                style={{ background: 'linear-gradient(180deg, rgba(201,165,92,0.10) 0%, rgba(255,255,255,0.02) 100%)' }}
              />
            )}
            {/* Title only when set — a deleted title shows no overlay, matching
                the live card; positioned bottom-left like the reference. */}
            {titleShown && pic?.mode !== 'fit' && (
              <div
                className="absolute inset-x-0 bottom-0 px-2.5 pb-2 pt-6 text-left"
                style={{ background: 'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.72) 72%, rgba(0,0,0,0.85) 100%)' }}
              >
                <span className="text-[13px] font-bold text-white" style={{ textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}>
                  {tc(previewLabel(card))}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setActiveSlot(slot); open(); }}
              disabled={uploading}
              aria-label={card.image_url ? t('linksEditor.replaceImage') : t('linksEditor.addImage')}
              className="absolute top-1.5 left-1.5 h-7 w-7 rounded-full bg-black/55 border border-white/20 backdrop-blur-sm flex items-center justify-center text-white disabled:opacity-60"
            >
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
            </button>
            {card.image_url && adjustButton(slot, 'top-1.5 right-1.5')}
            {/* Active-slot highlight as an INSET frame (drawn on top, inside the
                card) so it never overflows/clips the panel edge like an outset
                ring would — cards stay at the exact live grid size. */}
            {isActiveSlot && (
              <div className="pointer-events-none absolute inset-0 z-[2] rounded-[14px] ring-2 ring-inset ring-[#C9A55C]" />
            )}
          </div>
        )}
      />
    );
  };

  // (size options now come from the single Big/Medium/Small/Button row below)
  // A card is "started" if it has any of URL / title / image — used to detect a
  // half-filled pair on Save.
  const cardHasContent = (c: LinkItem | null) =>
    !!c && (!!c.url.trim() || !!c.label.trim() || !!c.image_url);

  // Save: a complete pair saves both. A half-filled pair (one card blank) asks
  // the user to fill the other or fall back to a single large card. Otherwise
  // it saves as one item.
  // TL.LINKS.ADD.1 — Add/Save must not outrun the auto-unfurl (it only fires on
  // a typing pause). If this card's URL is a web URL that has not been
  // unfurled, or its unfurl is still in flight, wait for it — capped at 4 s —
  // and fill the title/image the user has not touched. Best-effort: a timeout
  // or error saves the card as it is.
  const unfurlBeforeSave = async (slot: 'a' | 'b', given: LinkItem): Promise<LinkItem> => {
    const st = unfurlState.current[slot];
    // FIRST.RUN.1 — a pulled picture whose edge colour is still being read:
    // wait for it (capped), so the card is saved with its background.
    const pending = edgeRead.current[slot];
    const settled = pending ? await pending : null;
    const card = settled && !st.imageEdited ? withPulledEdge(given, settled.url, settled.bg) : given;
    const normalized = normalizeUrl(card.url);
    if (!/^https?:\/\//i.test(normalized) || isWhatsAppUrl(normalized)) return card;
    if (st.titleEdited && st.imageEdited) return card;
    const inFlight = unfurlRequest.current[slot]?.url === normalized;
    if (!inFlight && st.lastUrl === normalized) return card;   // already unfurled (or the saved URL)
    st.lastUrl = normalized;
    setUnfurling(true);
    try {
      const meta = await Promise.race([
        requestMeta(slot, normalized),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), SAVE_UNFURL_CAP_MS)),
      ]);
      if (meta) pulled.current[slot] = meta.image ? { url: normalized, image: meta.image } : null;
      const filled = applyMeta(card, st, meta);
      if (filled === card) return card;
      // A picture this save just pulled is framed before the row is written.
      const image = filled.image_url && filled.image_url !== card.image_url ? filled.image_url : null;
      const bg = image ? await readPulledEdge(image) : null;
      const frame = (c: LinkItem) => (image ? withPulledEdge(c, image, bg) : c);
      setSlot(slot, (prev) => frame(applyMeta(prev, st, meta)));
      return frame(filled);
    } finally {
      setUnfurling(false);
    }
  };

  // Run the parent's save and, when it hands back the saved rows, adopt them:
  // real ids (so a second press updates instead of inserting again) and a new
  // clean baseline (so Save goes back to disabled).
  // FIRST.RUN.1 — a slot that is still an untouched sample is saved as the row
  // it is (never as the emptied draft) and stays a sample afterwards.
  const commitSave = async (primary: LinkItem, partner: LinkItem | null, kept: { a: boolean; b: boolean } = { a: false, b: false }) => {
    const result = await onSave(primary, partner);
    if (!result) return;
    const a = kept.a ? asOpenSample(result.primary) : { card: result.primary, sample: null };
    const b = result.partner ? (kept.b ? asOpenSample(result.partner) : { card: result.partner, sample: null }) : null;
    setCardA(a.card);
    setCardB(b?.card ?? null);
    setSample({ a: a.sample, b: b?.sample ?? null });
    markClean({ a: a.card, b: b?.card ?? null });
  };

  /** What a slot saves: the stored row for an untouched sample (nothing to
   *  unfurl), otherwise the draft once its unfurl has landed. */
  const forSave = (slot: 'a' | 'b', card: LinkItem | null) => untouchedSample(slot, card)?.stored ?? card;
  const settleForSave = (slot: 'a' | 'b', card: LinkItem): Promise<LinkItem> | LinkItem =>
    untouchedSample(slot, card)?.stored ?? unfurlBeforeSave(slot, card);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (isPair) {
        const aHas = cardHasContent(forSave('a', cardA));
        const bHas = cardHasContent(forSave('b', cardB));
        if (aHas && bHas) {
          const a = await settleForSave('a', cardA);
          const b = await settleForSave('b', cardB as LinkItem);
          await commitSave(a, b, { a: !!untouchedSample('a', cardA), b: !!untouchedSample('b', cardB) });
          return;
        }
        if (aHas !== bHas) { setConfirmRevert(true); return; }
      }
      const ready = await unfurlBeforeSave('a', cardA);
      // Card details are kept as typed until now: trimmed, and empty rows dropped.
      await commitSave(isWallet ? { ...ready, style_json: writeLinkFields(ready.style_json, readLinkFields(ready.style_json)) } : ready, null);
    } finally {
      setSaving(false);
    }
  };

  // Confirmed "save as large": persist the one filled card as a full-width Big.
  const proceedRevert = async () => {
    if (saving) return;
    setConfirmRevert(false);
    setSaving(true);
    try {
      const slot: 'a' | 'b' = cardHasContent(forSave('a', cardA)) ? 'a' : 'b';
      const filled = await settleForSave(slot, slot === 'a' ? cardA : (cardB as LinkItem));
      await commitSave({ ...filled, size: 'big' }, null);
    } finally {
      setSaving(false);
    }
  };

  // The Subtitle field: one field, placed where the style shows it.
  const subtitleField = (
    <div className="space-y-1">
      <Label className="text-sm">{t('primaryCtaEditor.subtitle')}</Label>
      <ClearableInput
        data-testid="link-subtitle"
        value={starterText(active.subtitle, opened?.subtitle, t)}
        onChange={(e) => update('subtitle', e.target.value)}
        onClear={() => update('subtitle', '')}
        placeholder={tc(sample[activeKey]?.hints.subtitle) || t('linksEditor.subtitlePlaceholder')}
        maxLength={100}
        className="h-10"
      />
    </div>
  );

  return (
    // FOOTER.1: h-full was inert here — it resolved against an auto-height
    // ancestor, so the ScrollArea below never got a bound and the dashboard's
    // scroller scrolled in its place, carrying the footer up with it.
    // flex-1 + min-h-0 (continued onto the ScrollArea) is what bounds it.
    <div className="flex flex-1 flex-col min-h-0">
      {/* One-page editor: the Big/Medium/Small/Button row drives Cards vs
          Buttons (no tab). Delete lives at the bottom. */}

      <ScrollArea className={panelMode ? 'flex-1 min-h-0 px-4' : 'flex-1 min-h-0 -mx-6 px-6'}>
        <div className="space-y-2.5">
          {/* Live Preview. Pair mode → two Small slots side-by-side with a swap
              control between them. Otherwise the single-card preview (EMPTY
              big/medium/small show a TitiLinks-brand placeholder; once an image
              exists, or size=button, it renders the real LinkButton).
              ThumbnailUpload still owns the hidden input + upload via open(). */}
          {/* Locked preview box — ONE box, identical height for EVERY size
              (cards + buttons + pair). Fixed 16/9 footprint, overflow clipped,
              content centered. Large cards render at 70% width so their 16/10
              cover equals a full-width 16/7 Small card's height; both float at
              the same height, buttons + pair center inside. The box never
              resizes, so switching size never shifts the menu below. */}
          <div className="relative w-full overflow-hidden" style={{ aspectRatio: '16 / 9' }}>
          {linkStyle !== 'buttons' ? (
            <StyledPreview
              linkStyle={linkStyle}
              sheetTheme={sheetTheme}
              main={isMain}
              theme={pageTheme}
              number={numberOf(active.id)}
              avatarUrl={avatarUrl}
              item={{ ...active, label: tc(previewLabel(active)) || t('linksEditor.title') }}
            />
          ) : isPair ? (
            <>
              {/* Cards centered in the footprint; the caption floats at the
                  bottom so the cards stay vertically centered (not pushed up). */}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="relative w-full">
                  {/* Same grid as the live page (lb-row): two equal columns, 10px
                      gap — so the cards size/space exactly as they render live. */}
                  <div className="grid grid-cols-2 gap-2.5">
                    {renderPairSlot(cardA, 'a')}
                    {renderPairSlot(cardB, 'b')}
                  </div>
                  {/* Swap floats centered over the gap, slightly overlapping both
                      cards, so it never changes the cards' size or spacing. */}
                  <button
                    type="button"
                    onClick={swapCards}
                    disabled={!cardB}
                    aria-label={t('linksEditor.swapCards')}
                    className="absolute left-1/2 top-1/2 z-10 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#0e0c09] bg-[#C9A55C] shadow-lg shadow-black/40 flex items-center justify-center text-[#0e0c09] disabled:opacity-40 hover:bg-[#d9b86c] transition-colors"
                  >
                    <ArrowLeftRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="absolute inset-x-0 bottom-1 text-sm text-center text-[#C9A55C]">
                {!cardB
                  ? t('linksEditor.addSecondSmallCard')
                  : activeIsB
                  ? t('linksEditor.editingRightCard')
                  : t('linksEditor.editingLeftCard')}
              </p>
            </>
          ) : sizeTab === 'buttons' ? (
            // Buttons, centered in the shared box. Large (medium) can hold a
            // profile Photo — tap the leading icon to upload/swap it; with no
            // photo it shows the auto social/link icon. Small (button) shows the
            // auto social/link icon ONLY (no photo, not tappable).
            <ThumbnailUpload
              value={(active.style_json?.icon_image as string | undefined) || null}
              onChange={(url) => (url ? setButtonIcon({ icon_image: url, icon_source: null }) : setStyleField('icon_image', null))}
              renderTrigger={({ open, uploading }) => {
                const isMedium = active.size === 'medium';
                const iconImg = (active.style_json?.icon_image as string | undefined) || active.image_url || undefined;
                const iconsOn = (active.style_json?.icon_source as string | undefined) !== 'none';
                return (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="relative w-full max-w-[300px]">
                      <LinkButton
                        as="button"
                        type="button"
                        theme={previewTheme}
                        blockStyle={previewBlockStyle}
                        fillGradient={gradFor(active)}
                        titleColor={active.title_color || undefined}
                        title={tc(previewLabel(active)) || t('linksEditor.title')}
                        subtitle={tc(active.subtitle) || undefined}
                        size={isMedium ? 'medium' : 'button'}
                        styleJson={active.style_json}
                        {...linkVisuals(active, avatarUrl)}
                        onClick={(e) => e.preventDefault()}
                      />
                      {/* Large button: the leading-icon slot (48px at 12px left
                          padding) shows the auto social/link icon — or the photo
                          once added. Transparent tap target over it opens upload
                          to add/swap a photo (spinner only while uploading). */}
                      {isMedium && iconsOn && (
                        <button
                          type="button"
                          onClick={open}
                          disabled={uploading}
                          aria-label={iconImg ? t('linksEditor.replacePhoto') : t('linksEditor.addPhoto')}
                          className="absolute left-3 top-1/2 -translate-y-1/2 h-12 w-12 rounded-[10px] flex items-center justify-center text-white transition-colors hover:bg-black/20"
                        >
                          {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
                        </button>
                      )}
                    </div>
                  </div>
                );
              }}
            />
          ) : (
          <ThumbnailUpload
            value={active.image_url}
            onChange={(url) => pictureChanged(activeKey, url)}
            uploadRef={activeKey === 'b' ? uploadB : uploadA}
            renderTrigger={({ open, uploading }) => {
              const noImage = !active.image_url;
              const isCover = active.size === 'big' || active.size === 'small';
              const camBtn = (px: number, small: boolean) => (
                <button
                  type="button"
                  onClick={open}
                  disabled={uploading}
                  aria-label={noImage ? t('linksEditor.addImage') : t('linksEditor.replaceImage')}
                  style={{ height: px, width: px }}
                  className="rounded-full bg-black/50 border border-white/20 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/70 transition-colors disabled:opacity-60"
                >
                  {uploading
                    ? <Loader2 className={small ? 'h-4 w-4 animate-spin' : 'h-5 w-5 animate-spin'} />
                    : <Camera className={small ? 'h-4 w-4' : 'h-5 w-5'} />}
                </button>
              );
              const placeholderBg =
                'linear-gradient(180deg, rgba(201,165,92,0.10) 0%, rgba(255,255,255,0.02) 100%)';

              let body: React.ReactNode;

              if (noImage && isCover) {
                // Empty Big/Small → cover-shaped brand placeholder
                body = (
                  <div
                    className={`relative ${active.size === 'big' ? 'w-[70%]' : 'w-full'} overflow-hidden border border-white/10`}
                    style={{
                      aspectRatio: active.size === 'big' ? '16 / 10' : '16 / 7',
                      borderRadius: active.size === 'big' ? 16 : 14,
                      background: placeholderBg,
                    }}
                  >
                    <div className="absolute inset-0 flex items-center justify-center">
                      {camBtn(48, false)}
                    </div>
                    <div
                      className={active.size === 'big'
                        ? 'absolute left-4 right-4 bottom-3 text-left'
                        : 'absolute inset-x-0 bottom-3 px-4 text-center'}
                    >
                      <span
                        className="font-bold text-white/90"
                        style={{
                          fontSize: active.size === 'big' ? 17 : 15,
                          textShadow: '0 2px 8px rgba(0,0,0,0.5)',
                        }}
                      >
                        {tc(previewLabel(active)) || t('linksEditor.title')}
                      </span>
                    </div>
                    {/* Corner = auto link/social icon (a website link shows the
                        link symbol; a detected platform shows its brand icon).
                        No camera here — the cover photo is added via the center
                        camera / by tapping the cover once a photo exists. */}
                    <div
                      className={`absolute top-2 left-2 z-10 flex items-center justify-center rounded-full bg-black/55 backdrop-blur-sm text-white ${
                        active.size === 'big' ? 'h-7 w-7' : 'h-6 w-6'
                      }`}
                    >
                      {leadingIconFor({ url: active.url, hasImage: true })}
                    </div>
                  </div>
                );
              } else if (noImage && active.size === 'medium') {
                // Empty Medium → row placeholder with a SQUARE (1:1) thumb slot
                body = (
                  <div
                    className="w-full flex items-center gap-3 border border-white/10 px-3 py-3"
                    style={{ borderRadius: 14, background: placeholderBg }}
                  >
                    <button
                      type="button"
                      onClick={open}
                      disabled={uploading}
                      aria-label={t('linksEditor.addImage')}
                      className="shrink-0 h-12 w-12 rounded-[10px] bg-black/40 border border-white/20 flex items-center justify-center text-white hover:bg-black/60 transition-colors disabled:opacity-60"
                    >
                      {uploading
                        ? <Loader2 className="h-5 w-5 animate-spin" />
                        : <Camera className="h-5 w-5" />}
                    </button>
                    <span className="font-semibold text-white/90 text-[15px]">
                      {tc(previewLabel(active)) || t('linksEditor.title')}
                    </span>
                  </div>
                );
              } else {
                // Button (no image) or any size WITH image → real LinkButton + corner camera.
                // Big renders at 70% width so its 16/10 cover matches the Small
                // card's full-width 16/7 height — keeps every preview the same
                // vertical size (no jump when switching Large↔Small↔Buttons).
                body = (
                  // Cover-card WITH photo. The corner auto link/social icon is
                  // rendered by LinkButton. Tap anywhere on the cover to replace
                  // the photo — no camera button on the card.
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={open}
                    aria-label={t('linksEditor.replacePhoto')}
                    className={`relative ${active.size === 'big' ? 'w-[70%]' : 'w-full'} cursor-pointer flex items-center justify-center`}
                  >
                    <LinkButton
                      as="button"
                      type="button"
                      theme={previewTheme}
                      blockStyle={previewBlockStyle}
                      titleColor={active.title_color || undefined}
                      title={tc(previewLabel(active)) || t('linksEditor.title')}
                      subtitle={tc(active.subtitle) || undefined}
                      media={active.image_url ? { kind: 'image', src: active.image_url } : undefined}
                      socialIcon={leadingIconFor({
                        url: active.url,
                        iconSource: active.style_json?.icon_source as string | undefined,
                        hasImage: !!active.image_url,
                        avatarUrl,
                      })}
                      meta={
                        active.is_adult && active.badge
                          ? `18+ · ${active.badge}`
                          : active.is_adult
                          ? '18+'
                          : active.badge
                          ? active.badge
                          : undefined
                      }
                      size={active.size}
                      styleJson={active.style_json}
                      onClick={(e) => e.preventDefault()}
                    />
                    {/* IMG.FIT.1: Adjust — the cover itself is tap-to-replace,
                        so the button stops its tap from reaching it. */}
                    {isCover && active.image_url && adjustButton(activeKey, 'top-2.5 right-2.5')}
                  </div>
                );
              }

              // Centered inside the shared locked box (no own footprint).
              return (
                <div className="absolute inset-0 flex items-center justify-center">
                  {body}
                </div>
              );
            }}
          />
          )}
          </div>
          {/* Style — two groups: Link Cards (cover cards) and Buttons, each with
              a Large/Small choice. The underlying sizes stay big/small (cards)
              and medium/button (buttons); only labels + grouping change. Cards vs
              Buttons is still derived from the chosen size. */}
          {(!styled || mixes) && (
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-foreground">{t('linksEditor.style')}</p>
            <div className="grid grid-cols-2 gap-3">
              {([
                { group: t('linksEditor.linkCards'), options: [{ key: 'big', label: t('linksEditor.large') }, { key: 'small', label: t('linksEditor.small') }] },
                { group: t('linksEditor.buttons'), options: [{ key: 'medium', label: t('linksEditor.large') }, { key: 'button', label: t('linksEditor.small') }] },
              ] as const).map(({ group, options }) => (
                <div key={group} className="space-y-1.5">
                  <p className="text-center text-xs font-medium text-muted-foreground">{group}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {options.map(({ key, label }) => (
                      <button
                        key={key}
                        onClick={() => pickSize(key)}
                        className={`py-2 text-xs font-semibold rounded-lg border-2 transition-all ${
                          !styled && cardA.size === key
                            ? 'border-[#C9A55C] bg-[#C9A55C]/10 text-[#C9A55C]'
                            : 'border-border text-muted-foreground'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {/* SHEET.LOOK.1 — the fourth choice: a row of a grouped list. */}
            {mixes && (
              <button
                type="button"
                data-testid="link-size-list"
                aria-pressed={styled}
                onClick={pickList}
                className={`flex w-full items-center justify-center gap-2 py-2 text-xs font-semibold rounded-lg border-2 transition-all ${
                  styled
                    ? 'border-[#C9A55C] bg-[#C9A55C]/10 text-[#C9A55C]'
                    : 'border-border text-muted-foreground'
                }`}
              >
                {t('linksEditor.list')}
                {blockLinkStyle === 'buttons' && planLock.lookLocked('itemCard', 'grouped') && <PlanLockTag hint={planLock.hint('linkStyles')} />}
              </button>
            )}
          </div>
          )}
          {/* Button shape is now GLOBAL — set in Design → Buttons. */}

          {/* Cards-only: a Big/Small with no image falls back to a button. */}
          {!styled && sizeTab === 'cards' && (
            <p
              aria-hidden={!((active.size === 'big' || active.size === 'small') && !active.image_url)}
              className={`text-sm text-[#C9A55C] ${
                (active.size === 'big' || active.size === 'small') && !active.image_url
                  ? ''
                  : 'invisible'
              }`}
            >
              {t('linksEditor.noImageAdvisory').replace('{size}', active.size === 'big' ? t('linksEditor.largeLower') : t('linksEditor.smallLower'))}
            </p>
          )}

          {/* URL Input — WhatsApp items get the three-field wa.me builder (WA.1);
              every other link keeps the plain URL / phone / email field. */}
          {isWhatsAppUrl(active.url) ? (
            <div className="space-y-1">
              <Label className="text-sm">{t('waBuilder.sectionLabel')}</Label>
              <WhatsAppBuilder
                key={active.id}
                value={active.url}
                onChange={(url) => update('url', url)}
              />
            </div>
          ) : (
            <div className="space-y-1">
              <Label className="text-sm">{t('linksEditor.linkPhoneOrEmail')}</Label>
              <ClearableInput
                value={active.url}
                onChange={(e) => update('url', e.target.value)}
                onBlur={handleUnfurl}
                onClear={() => update('url', '')}
                placeholder="https://..."
                className="h-10"
              />
              {unfurling && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>{t('linksEditor.fetchingLinkDetails')}</span>
                </div>
              )}
            </div>
          )}

          {/* Title Input */}
          <div className="space-y-1">
            <Label className="text-sm">{t('linksEditor.title')}</Label>
            <ClearableInput
              value={starterText(active.label, opened?.label, t)}
              onChange={(e) => { unfurlState.current[activeKey].titleEdited = true; update('label', e.target.value); }}
              onClear={() => { unfurlState.current[activeKey].titleEdited = true; update('label', ''); }}
              placeholder={tc(sample[activeKey]?.hints.label) || t('linksEditor.myLink')}
              className="h-10"
            />
          </div>

          {/* FIRST.RUN.1 — Subtitle, shown exactly when the live card paints one:
              a Large button, or a Large card with a picture whose title is
              shown. Small cards (pair mode) and Small buttons never paint one. */}
          {(styled ? isWallet || (isMenu && !isFeatured) : !isPair && (active.size === 'medium'
            || (active.size === 'big' && !!active.image_url && active.style_json?.hide_title !== true))) && subtitleField}
          {/* STOREFRONT.LOOK.1 — Menu lines: the price at the end of the line. A
              whole number or a number with cents; empty is no price, and no dots.
              LOCALE.1: typed either way (25.000 or 25,000), in the page's currency. */}
          {isMenu && (
            <div className="space-y-1">
              <Label htmlFor="link-price" className="text-sm">{t('menu.priceOptional')}</Label>
              <ClearableInput
                id="link-price"
                data-testid="link-price"
                {...priceText.input}
                onClear={priceText.clear}
                placeholder={samplePrice(priceCurrency, 'price')}
                className="h-10"
              />
            </div>
          )}
          {/* SHOWCASE.LOOK.1 — on a Showcase page a small link in a pair with no
              picture is a text tile: its short line shows there, so it is edited here. */}
          {!styled && isPair && showcaseTheme && !active.image_url && subtitleField}

          {/* LINK.STYLE.1 — the short label at the end of the link's line.
              POSTER.PIECES.1 — on the featured card it is the small label above
              the title, so it loses "on the right". */}
          {styled && (!isMenu || isFeatured) && (
            <div className="space-y-1">
              {/* CREDITS.LOOK.1 — in Credits it is the small label at the left of the row. */}
              <Label className="text-sm">{linkStyle === 'credits' ? t('credits.smallLabel') : isFeatured && (isIndex || isMenu) ? t('poster.label') : t('linkStyle.rightLabel')}</Label>
              <ClearableInput
                data-testid="link-right-label"
                value={starterText(active.badge, opened?.badge, t)}
                onChange={(e) => update('badge', e.target.value)}
                onClear={() => update('badge', '')}
                placeholder={tc(sample[activeKey]?.hints.badge) || undefined}
                maxLength={LINK_LABEL_MAX}
                className="h-10"
              />
            </div>
          )}

          {/* SHOWCASE.LOOK.1 — dock this link above the bottom of the page (Pro).
              Locked: the upsell, and nothing changes; a docked link can still be undocked. */}
          {dock && (
            <div className="flex items-center justify-between gap-3 py-1">
              <span id="link-dock-label" className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                <span className="min-w-0 truncate">{t('showcase.dock')}</span>
                {dock.locked && <PlanLockTag hint={dock.hint} />}
              </span>
              <Switch
                data-testid="link-dock"
                aria-labelledby="link-dock-label"
                checked={dockedNow === active.id}
                onCheckedChange={(on) => {
                  if (on && dock.locked) { dock.upsell(); return; }
                  // Off on a link that is not the docked one changes nothing: another link's dock stays.
                  const next = on ? active.id : dock.docked === active.id ? null : undefined;
                  setDockDraft(next);
                  dock.onChange(next);
                }}
              />
            </div>
          )}

          {/* POSTER.PIECES.1 — Song rows only: draw this link first, as the big
              card. On: its subtitle and picture show there, so they are edited
              here. Off: today's Song rows fields; both stay saved. */}
          {canFeature && (
            <div className="flex items-center justify-between gap-3 py-1">
              <span id="link-feature-label" className="min-w-0 text-sm font-medium">{t('poster.feature')}</span>
              <Switch
                data-testid="link-feature"
                aria-labelledby="link-feature-label"
                checked={isFeatured}
                onCheckedChange={(on) => setActive((prev) => ({ ...prev, style_json: writeFeaturedCard(prev.style_json, on) }))}
              />
            </div>
          )}
          {isFeatured && !isWallet && subtitleField}
          {isFeatured && !isWallet && (
            <div className="space-y-1">
              <Label className="text-sm">{t('poster.picture')}</Label>
              {/* The existing uploader. No framing tool here: a new picture fills
                  the square, and one framed on a card keeps that framing. */}
              <ThumbnailUpload
                value={active.image_url}
                onChange={(url) => {
                  unfurlState.current[activeKey].imageEdited = true;
                  setActive((prev) => withPicture(prev, url));
                }}
                renderTrigger={({ open, uploading, hasValue, remove }) => (
                  <div data-testid="link-picture" className="flex items-center gap-2">
                    {hasValue && (
                      <img src={active.image_url || undefined} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                    )}
                    <Button type="button" variant="outline" size="sm" onClick={open} disabled={uploading} className="h-9 min-w-0 px-3 text-foreground">
                      {uploading && <Loader2 className="mr-1.5 h-3.5 w-3.5 shrink-0 animate-spin" />}
                      <span className="truncate">{hasValue ? t('design.replace') : t('linksEditor.addPhoto')}</span>
                    </Button>
                    {hasValue && (
                      <Button type="button" variant="outline" size="sm" onClick={remove} disabled={uploading} className="h-9 min-w-0 px-3 text-foreground">
                        <span className="truncate">{t('linksEditor.remove')}</span>
                      </Button>
                    )}
                  </div>
                )}
              />
            </div>
          )}

          {isWallet && (
            <CardDetails
              open={detailsOpen}
              onToggle={() => setDetailsOpen((o) => !o)}
              value={active.style_json?.fields}
              onChange={(fields) => setStyleField('fields', fields as unknown as Record<string, unknown> | null)}
            />
          )}

          {/* IMG.FIT.3 — "Show title": a Large/Small card with a picture can
              paint no title (style_json.hide_title; absent = shown). The stored
              title is untouched; buttons always show their label, so no switch. */}
          {!styled && (active.size === 'big' || active.size === 'small') && !!active.image_url && (
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="link-show-title" className="min-w-0 text-sm font-normal text-muted-foreground">
                {t('linksEditor.showTitle')}
              </Label>
              <Switch
                id="link-show-title"
                data-testid="link-show-title"
                checked={active.style_json?.hide_title !== true}
                onCheckedChange={(on) => setStyleField('hide_title', on ? null : true)}
              />
            </div>
          )}

          {/* Customize Color — collapsible: Title / Background / Border tabs.
              One row below the tabs carries the background gradient toggle (left,
              buttons only) + the border width slider (right); a single inline
              picker edits the active tab's color. */}
          {(() => {
            const isButtons = sizeTab === 'buttons';
            const grad = active.style_json?.bg_gradient as { from?: string; to?: string } | undefined;
            const gradientOn = !!grad;
            // Cards fill from their image, so only buttons get a Background tab;
            // Border applies to both.
            // LINK.STYLE.1: a wallet card has a background and no border; a row
            // has neither. POSTER.PIECES.1: the featured card is a card too.
            const filled = isWallet || (isFeatured && !isMain);
            const tabs = styled
              ? (filled ? (['title', 'background'] as const) : (['title'] as const))
              : isButtons
              ? (['title', 'background', 'border'] as const)
              : (['title', 'border'] as const);
            const canGradient = styled ? filled : isButtons;
            const tab: 'title' | 'background' | 'border' =
              (tabs as readonly string[]).includes(colorTab) ? colorTab : 'title';
            const editingBg = tab === 'background';
            const editingBorder = tab === 'border';
            const borderWidth = (active.style_json?.border_width as number | undefined) ?? 0;
            const solidField: 'title_color' | 'bg_color' = editingBg ? 'bg_color' : 'title_color';
            const setGradient = (next: { from?: string; to?: string } | null) => setStyleField('bg_gradient', next);
            // A border color is invisible at 0px (e.g. an outline on a solid-fill
            // button) — bump width to 1 the moment a color is picked so it shows.
            const setBorderColor = (c: string | null) => {
              setStyleField('border_color', c);
              if (c && !borderWidth) setStyleField('border_width', 1);
            };
            return (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setColorOpen((o) => !o)}
                  className="flex w-full items-center justify-between py-1"
                >
                  <span className="text-base font-semibold">{t('linksEditor.customizeColor')}</span>
                  <ChevronDown className={`h-5 w-5 text-muted-foreground transition-transform ${colorOpen ? 'rotate-180' : ''}`} />
                </button>

                {colorOpen && (
                  <div className="space-y-3">
                    {/* Title | Background | Border */}
                    <div className="flex rounded-lg overflow-hidden border border-border">
                      {tabs.map((tabKey) => (
                        <button
                          key={tabKey}
                          onClick={() => setColorTab(tabKey)}
                          className={`flex-1 py-2 text-sm font-medium capitalize transition-colors ${
                            tab === tabKey ? 'bg-secondary text-foreground' : 'text-muted-foreground'
                          }`}
                        >
                          {tabKey === 'title' ? t('linksEditor.title') : tabKey === 'background' ? t('linksEditor.background') : t('linksEditor.border')}
                        </button>
                      ))}
                    </div>

                    {/* Gradient toggle (left, buttons) + border width slider (right). */}
                    {(!styled || filled) && (
                    <div className="flex items-center gap-4">
                      {canGradient && (
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="text-sm font-medium text-foreground">{t('linksEditor.colorGradient')}</span>
                          <Switch
                            checked={gradientOn}
                            onCheckedChange={(on) =>
                              setGradient(on ? { from: active.bg_color || '#C9A55C', to: '#5B3FA0' } : null)
                            }
                          />
                        </div>
                      )}
                      {!styled && (
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="shrink-0 text-sm text-muted-foreground">{t('linksEditor.width').replace('{n}', String(borderWidth))}</span>
                        <Slider
                          value={[borderWidth]}
                          onValueChange={([v]) => setStyleField('border_width', v)}
                          min={0}
                          max={4}
                          step={1}
                          className="flex-1 py-2"
                        />
                      </div>
                      )}
                    </div>
                    )}

                    {/* Inline picker for the active tab's color. */}
                    {editingBg && gradientOn ? (
                      <>
                        <div
                          className="h-6 w-full rounded-md border border-border"
                          style={{ background: `linear-gradient(135deg, ${grad?.from || '#C9A55C'}, ${grad?.to || '#5B3FA0'})` }}
                        />
                        <div className="flex rounded-lg overflow-hidden border border-border">
                          {(['from', 'to'] as const).map((stop) => (
                            <button
                              key={stop}
                              onClick={() => setGradientStop(stop)}
                              className={`flex-1 py-2 text-sm font-medium transition-colors ${
                                gradientStop === stop ? 'bg-secondary text-foreground' : 'text-muted-foreground'
                              }`}
                            >
                              {stop === 'from' ? t('linksEditor.start') : t('linksEditor.end')}
                            </button>
                          ))}
                        </div>
                        <InlineColorPicker
                          value={grad?.[gradientStop] || (gradientStop === 'from' ? '#C9A55C' : '#5B3FA0')}
                          onChange={(c) => setGradient({ ...grad, [gradientStop]: c })}
                        />
                      </>
                    ) : editingBorder ? (
                      <>
                        <InlineColorPicker
                          value={(active.style_json?.border_color as string | undefined) || '#C9A55C'}
                          onChange={setBorderColor}
                        />
                        <button
                          onClick={() => setStyleField('border_color', null)}
                          className="w-full py-2 text-sm font-medium text-muted-foreground border border-border rounded-lg hover:bg-secondary"
                        >
                          {t('linksEditor.noColor')}
                        </button>
                      </>
                    ) : (
                      <>
                        <InlineColorPicker
                          value={(active[solidField] as string | null) || (solidField === 'bg_color' ? '#C9A55C' : '#ffffff')}
                          onChange={(c) => update(solidField, c)}
                        />
                        <button
                          onClick={() => update(solidField, null)}
                          className="w-full py-2 text-sm font-medium text-muted-foreground border border-border rounded-lg hover:bg-secondary"
                        >
                          {t('linksEditor.noColor')}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Use link icon (buttons only) — Link.me style: a master toggle, then
              Platform glyph / profile Photo / a custom Upload. A custom image
              wins; Platform shows the Brand/White/Black color choice. */}
          {(styled ? isGrouped : sizeTab !== 'cards') && (() => {
            const iconSource = (active.style_json?.icon_source as string | undefined) || 'platform';
            const iconImage = active.style_json?.icon_image as string | undefined;
            // FIRST.RUN.1 — a button that carries a picture shows it in the icon
            // slot on the page, so here it reads as the chosen Photo.
            // LINK.STYLE.1 — in a list, "Platform" is stored by name on a link
            // that has a picture: the picture stays, and is not the icon.
            const ownIcon = styled && !!active.style_json?.icon_source;
            const photo = iconImage || (ownIcon ? undefined : active.image_url) || undefined;
            const on = iconSource !== 'none';
            const isMedium = styled || active.size === 'medium';
            const toPlatform = () => setButtonIcon({ icon_image: null, icon_source: styled && active.image_url ? 'platform' : null });
            const selected = photo ? 'photo' : 'platform';
            return (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-base font-semibold">{t('linksEditor.useLinkIcon')}</span>
                  <Switch
                    checked={on}
                    onCheckedChange={(v) => (v ? setStyleField('icon_source', null) : setButtonIcon({ icon_source: 'none' }))}
                  />
                </div>

                {on && (
                  <>
                    {/* Large button only: auto Platform glyph or upload a Photo.
                        Small button is icon-only (no Photo option). */}
                    {isMedium && (
                      <ThumbnailUpload
                        value={iconImage}
                        onChange={(url) => setButtonIcon({ icon_image: url, icon_source: null })}
                        renderTrigger={({ open, uploading }) => (
                          <div className="flex rounded-lg overflow-hidden border border-border">
                            {([
                              { key: 'platform', label: t('linksEditor.platform'), click: toPlatform },
                              { key: 'photo', label: uploading ? t('linksEditor.uploading') : t('linksEditor.photo'), click: open },
                            ] as const).map(({ key, label, click }) => (
                              <button
                                key={key}
                                type="button"
                                onClick={click}
                                aria-pressed={selected === key}
                                className={`flex-1 py-2 text-sm font-medium transition-colors ${
                                  selected === key ? 'bg-secondary text-foreground' : 'text-muted-foreground'
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        )}
                      />
                    )}

                    {photo && isMedium ? (
                      <div className="flex items-center gap-2 rounded-lg border border-border p-2">
                        <img src={photo} alt="" className="h-9 w-9 rounded-md object-cover" />
                        <span className="flex-1 truncate text-xs text-muted-foreground">{t('linksEditor.photoAdded')}</span>
                        <button
                          type="button"
                          onClick={() => (styled ? toPlatform() : setButtonIcon({ icon_image: null }))}
                          className="text-xs font-medium text-destructive hover:text-destructive/80"
                        >
                          {t('linksEditor.remove')}
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-sm font-medium text-foreground">{t('linksEditor.iconColor')}</p>
                        <div className="flex rounded-lg overflow-hidden border border-border">
                          {([
                            { key: 'brand', label: t('linksEditor.brand') },
                            { key: 'white', label: t('linksEditor.white') },
                            { key: 'black', label: t('linksEditor.black') },
                          ] as const).map(({ key, label }) => {
                            const cur = (active.style_json?.icon_color as string | undefined) || 'brand';
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => setStyleField('icon_color', key === 'brand' ? null : key)}
                                className={`flex-1 py-2 text-sm font-medium transition-colors ${
                                  cur === key ? 'bg-secondary text-foreground' : 'text-muted-foreground'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })()}

          {/* 18+ Toggle */}
          {(() => {
            // Render-time gating owns the truth: an adult-domain link gates
            // itself whatever the flag says. So the toggle reports ON and
            // locks, rather than offering an off state the public page would
            // ignore. It can still ADD gating to any other link.
            const domainLocked = isAdultUrl(active.url);
            return (
              <div className="py-3 border-t border-border">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-muted-foreground" />
                    <Label className="text-sm font-normal text-muted-foreground">
                      {t('linksEditor.adultLink')}
                    </Label>
                  </div>
                  <Switch
                    checked={domainLocked || active.is_adult || false}
                    disabled={domainLocked}
                    onCheckedChange={(checked) => update('is_adult', checked)}
                  />
                </div>
                <p className="mt-2 text-[11px] leading-snug text-muted-foreground/70">
                  {domainLocked ? t('adultGate.lockedHint') : t('adultGate.editorTip')}
                </p>
              </div>
            );
          })()}

          {/* ANIM.1/ANIM.2 — link animation picker (shared AnimationChipRow;
              leading Inherit chip = follow the page-level Buttons-tab effect).
              ANIM.2 spacing fix (field report: the PRO upsell sat cramped):
              the section now carries the same `py-3 border-t` rhythm as its
              neighboring 18+ row, and the internal gap steps up 1.5 → 2 to
              match the sibling field groups. */}
          {!styled && (
          <div data-testid="animations-section" className="py-3 border-t border-border space-y-2">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium text-foreground">{t('linksEditor.animations')}</p>
              {!canAnimations && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#C9A55C]/15 text-[#C9A55C] text-[10px] font-bold px-2 py-0.5">
                  <Lock className="h-2.5 w-2.5" /> PRO
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{t('linksEditor.animationsSubtitle')}</p>
            <AnimationChipRow
              value={currentAnimation}
              onPick={pickAnimation}
              canAnimations={canAnimations}
              testIdPrefix="anim-chip"
              showInherit
              inheritedValue={pageAnimation}
            />
            {!canAnimations && (
              <button
                type="button"
                data-testid="animations-upsell"
                onClick={() => showUpsell(t('linksEditor.animations'), t('linksEditor.animationsUpsell'))}
                className="w-full py-2 text-sm font-semibold rounded-lg bg-[#C9A55C] text-[#0e0c09] hover:bg-[#C9A55C]/90 transition-colors"
              >
                {t('linksEditor.upgradeToPro')}
              </button>
            )}
          </div>
          )}
        </div>
      </ScrollArea>

      {/* Save button — sits below the bounded ScrollArea, on the panel's bottom
          edge. mt-auto replaces mt-3: both set margin-top, and the anchor has
          to win. TL.PANEL.1a brings the strip onto the FOOTER.2 spec: -mx-4
          cancels the panelMode root's px-4 so the separator reaches the true
          panel edge like every other editor's, and the safe-area pad replaces a
          flat pb-4 that under-padded on a notched phone. Note this panel insets
          its fields twice (root px-4 + the ScrollArea's own px-4): a matching px-4
          here would land the button 16px inside the panel while the fields sit
          at 32px, so the strip pads px-8 to meet them (visual gate, TL.PANEL.1a). */}
      <div className="sticky bottom-0 z-10 mt-auto -mx-4 px-8 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-border bg-[#0e0c09]">
        {confirmRevert && (
          <div className="mb-3 rounded-xl border border-[#C9A55C]/40 bg-[#1a160f] px-3 py-3">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#C9A55C]" />
              <p className="text-[13px] leading-snug text-white/85">
                {t('linksEditor.pairIncompleteWarning')}
              </p>
            </div>
            {/* flex-wrap: measured at the TL.PANEL.1b gate. These two labels
                fit side by side on one line in English at every panel width,
                but Spanish ("Completar segunda tarjeta" + "Guardar como
                grande") wants 345px and the strip's px-8 leaves 270-340px, so
                without this the buttons kept their row and wrapped their TEXT
                to two ragged lines. Wrapping the row instead stacks them
                right-aligned, each on one line, in any language. */}
            <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRevert(false)}
                className="rounded-md border border-white/20 px-3 py-1.5 text-[13px] font-medium text-white/80 hover:text-white hover:border-white/40 transition-colors"
              >
                {t('linksEditor.fillOutSecondCard')}
              </button>
              <button
                type="button"
                onClick={proceedRevert}
                className="rounded-md bg-[#C9A55C] px-3 py-1.5 text-[13px] font-semibold text-[#0e0c09] hover:bg-[#C9A55C]/90 transition-colors"
              >
                {t('linksEditor.saveAsLarge')}
              </button>
            </div>
          </div>
        )}
        {/* Delete — labeled + confirm (replaces the confusing header trashcan).
            TL.PANEL.1c parks it ABOVE the halves: the commit row is the last
            element in every footer strip, so Cancel/Save never move. Its
            margins are mb-* for the same reason — the gap now belongs to the
            bottom of this block, not the top. */}
        {!active.id.startsWith('new-') && (
          confirmDelete ? (
            <div className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3">
              <p className="mb-2 text-[13px] text-white/85">{t('linksEditor.confirmDelete')}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 rounded-md border border-white/20 py-1.5 text-[13px] font-medium text-white/80 hover:border-white/40 hover:text-white transition-colors"
                >
                  {t('linksEditor.cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(active.id)}
                  className="flex-1 rounded-md bg-destructive py-1.5 text-[13px] font-semibold text-white hover:bg-destructive/90 transition-colors"
                >
                  {t('linksEditor.delete')}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="mb-2 flex w-full items-center justify-center gap-2 py-2 text-sm font-medium text-destructive hover:text-destructive/80 transition-colors"
            >
              <Trash2 className="h-4 w-4" /> {t('linksEditor.deleteLink')}
            </button>
          )
        )}
        {/* TL.PANEL.1b: the FOOTER.2 halves, ruled in at the TL.PANEL.1a gate.
            LinksEditor sat outside FOOTER.2's 13-editor sweep (it was in the
            FOOTER.1 trio) and FOOTER.3 only restyled its button, so the Cancel
            half was never added — the semantics were always the group's own
            (local draft, explicit Save, dismissal discards). Cancel wires to
            onBack, which the parent already passes: close in directMode, back
            to the list otherwise. TL.PANEL.1c: this row is the LAST element
            in the strip — secondary actions stack above it — so Cancel/Save
            sit at the same fixed spot on every panel. */}
        <div className="flex gap-3">
          <Button
            type="button"
            onClick={onBack}
            data-testid="link-detail-cancel"
            className="flex-1 h-12 rounded-xl bg-white/10 text-white border border-white/20 hover:bg-white/20"
          >
            {t('blockEditor.cancel')}
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || !(isDirty || dockDirty)}
            data-testid="link-detail-save"
            className="flex-1 h-12 rounded-xl bg-[#C9A55C] text-[#0e0c09] hover:bg-[#C9A55C]/90 font-semibold"
          >
            {isPair && cardB
              ? (isNew ? t('blockEditor.addPair') : t('blockEditor.savePair'))
              : (isNew ? t('blockEditor.add') : t('blockEditor.save'))}
          </Button>
        </div>
      </div>
      {/* IMG.FIT.1 — the shared picture fitter, for one slot, on the draft.
          Portals to body; Cancel hands back nothing, Apply one choice. */}
      {pictureSheet && (pictureSheet.slot === 'b' ? cardB : cardA) && (
        <PhotoCropSheet
          src={pictureSheet.src}
          aspect={slotBoxAspect(pictureSheet.slot)}
          title={t('pictureFit.title')}
          fit={{
            styleJson: (pictureSheet.slot === 'b' ? cardB : cardA)?.style_json ?? null,
            edgeColor: pictureSheet.edgeColor,
            onApply: (choice) => applyPictureChoice(pictureSheet.slot, pictureSheet.src, choice),
          }}
          onCancel={() => setPictureSheet(null)}
        />
      )}
    </div>
  );
}

interface LinksEditorProps {
  blockId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave?: () => void;
  panelMode?: boolean;
  /**
   * Direct single-item entry (grouped-model G1). When set, the editor opens
   * straight into LinkDetailPanel for ONE item and persists just that item
   * on Save (create-on-save for new). Dormant until a caller passes them
   * (e.g. preview taps in G2); the list view is unaffected when unset.
   */
  directItemId?: string | null;
  directNew?: boolean;
  /**
   * Live-mirror channel (L2): fires with the in-progress draft on every edit
   * and with null on panel unmount, so the parent can reflect unsaved changes
   * in the preview before Save.
   */
  onDraftChange?: (item: LinkItem | null) => void;
  /** Creator's profile photo — offered as a per-link "leading icon" option. */
  avatarUrl?: string;
  /** ANIM.2: the page-level theme.buttons.animation — the value the per-item
   *  Inherit chip resolves to (labels + previews that chip). */
  pageAnimation?: string;
  /** LINK.STYLE.1: the page's raw theme_json and which page is being edited —
   *  the preview of a styled link takes the page's own colours. */
  themeJson?: unknown;
  activePageId?: PageId;
  /** SHOWCASE.LOOK.1 — writes the page's docked link (an item id, or 'off') to
   *  its look. Resolves false when the write failed. Absent → no dock switch. */
  onDockSave?: (value: string) => Promise<boolean>;
}

export function LinksEditor({ blockId, open, onOpenChange, onSave, panelMode, directItemId, directNew, onDraftChange, avatarUrl, pageAnimation, themeJson, activePageId = 'page1', onDockSave }: LinksEditorProps) {
  const { t } = useLanguage();
  // LINK.STYLE.1: the block's stored title, and the style it gives at the
  // owner's plan (what is saved, while the plan is still loading).
  const planLock = usePlanLock();
  const { lookPlan } = planLock;
  const [blockTitle, setBlockTitle] = useState<string | null>(null);
  const linkStyle = resolveLinkStyle(blockTitle, lookPlan);
  const styled = linkStyle !== 'buttons';
  // SHEET.LOOK.1 — the page wears the Sheet theme at the owner's plan: a Grouped
  // list block's featured link is then its main link.
  const pageLook = resolveLook(themeJson, activePageId, lookPlan);
  const sheetTheme = pageLook.theme === 'hoja' && pageLook.pageStyle === 'sheet';
  // TICKET.LOOK.1 — the page wears the Ticket theme: a Wallet cards block's
  // featured link is then the open card on top of the stack.
  const ticketTheme = pageLook.theme === 'pase' && pageLook.pageStyle !== 'sheet';
  // SHOWCASE.LOOK.1 — the Showcase theme (text tiles), and the docked link: the
  // id the page's look names as saved, the switch's draft, and its one writer.
  const showcaseTheme = pageLook.theme === 'vitrina' && pageLook.pageStyle !== 'sheet';
  // STOREFRONT.LOOK.1 — the Storefront theme: a Menu lines block's featured link is the featured item.
  const storefrontTheme = pageLook.theme === 'mostrador' && pageLook.pageStyle !== 'sheet';
  const savedDock = dockedLinkId(themeJson, activePageId);
  const dockIntent = useRef<string | null | undefined>(undefined);
  const dockLocked = planLock.lookLocked('dockedLink', '00000000-0000-4000-8000-000000000000');
  /** After a save: the draft id the switch named becomes the saved row's id, and the page's look is written once. */
  const applyDock = async (drafts: (LinkItem | null)[], saved: SavedCards | null) => {
    const want = dockIntent.current;
    if (want === undefined || !saved || !onDockSave) return;
    dockIntent.current = undefined;
    const real = want === null ? null : drafts[0]?.id === want ? saved.primary.id : drafts[1]?.id === want ? saved.partner?.id ?? null : want;
    if (real !== savedDock) await onDockSave(real ?? 'off');
  };
  /** This block draws one featured link apart from the rest. */
  const featuresLink = linkStyle === 'index' || (linkStyle === 'grouped' && sheetTheme) || (linkStyle === 'wallet' && ticketTheme) || (linkStyle === 'menu' && storefrontTheme);
  /** SHEET.LOOK.1 — the style ONE link is drawn in (its own, where links mix). */
  const styleOf = (item: { style_json?: unknown } | null | undefined) => linkStyleOf(item?.style_json, linkStyle, lookPlan);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<LinkItem[]>([]);
  const [existingItems, setExistingItems] = useState<BlockItem[]>([]);
  const [styleConfig, setStyleConfig] = useState<BlockStyleConfig>(DEFAULT_BLOCK_STYLE);
  const [view, setView] = useState<'list' | 'detail'>('list');
  const [editingItem, setEditingItem] = useState<LinkItem | null>(null);
  const [editingPartner, setEditingPartner] = useState<LinkItem | null>(null);
  const [editingInitialSlot, setEditingInitialSlot] = useState<'a' | 'b'>('a');
  const [isNewItem, setIsNewItem] = useState(false);

  // Direct single-item mode (G1): open straight into the detail panel.
  const directMode = directItemId != null || directNew === true;

  useEffect(() => {
    if (open) {
      fetchItems();
      if (!directMode) {
        setView('list');
        setEditingItem(null);
        setEditingPartner(null);
        setEditingInitialSlot('a');
      }
    }
  }, [open, blockId, directItemId, directNew]);

  const fetchItems = async () => {
    setLoading(true);
    try {
      // Fetch block to get style config from title
      const { data: blockData, error: blockError } = await supabase
        .from('blocks')
        .select('title')
        .eq('id', blockId)
        .single();

      if (blockError) throw blockError;
      setBlockTitle(blockData?.title ?? null);

      // Parse style config from title
      try {
        const parsed = JSON.parse(blockData?.title || '{}');
        if (parsed.style) {
          setStyleConfig({ ...DEFAULT_BLOCK_STYLE, ...parsed.style });
        } else {
          setStyleConfig(DEFAULT_BLOCK_STYLE);
        }
      } catch {
        setStyleConfig(DEFAULT_BLOCK_STYLE);
      }

      const { data, error } = await supabase
        .from('block_items')
        .select('*')
        .eq('block_id', blockId)
        .order('order_index', { ascending: true });

      if (error) throw error;

      setExistingItems(data || []);
      const mapped: LinkItem[] = (data || []).map(toLinkItem);
      setItems(mapped);

      // Direct single-item entry (G1): jump straight to the detail panel.
      if (directNew) {
        setEditingItem({
          id: `new-${Date.now()}-${Math.random()}`,
          label: '',
          url: '',
          subtitle: '',
          badge: '',
          is_adult: false,
          image_url: null,
          size: 'big',
          bg_color: null,
          title_color: null,
          style_json: null,
        });
        setEditingPartner(null);
        setEditingInitialSlot('a');
        setIsNewItem(true);
        setView('detail');
      } else if (directItemId) {
        const found = mapped.find((i) => i.id === directItemId);
        if (found) {
          // If the tapped card is a paired Small, open the WHOLE pair in visual
          // order (earlier = left = Card A; later = right = Card B), regardless of
          // which half was tapped — so saving never silently swaps them. The
          // tapped half becomes the active slot.
          let primary = found;
          let partner: LinkItem | null = null;
          let slot: 'a' | 'b' = 'a';
          // SHEET.LOOK.1: where rows and boxes mix, Smalls pair inside their own
          // run of boxes, and a list row has no partner.
          const loadedStyle = resolveLinkStyle(blockData?.title ?? null, lookPlan);
          const run = mixesLinks(loadedStyle) ? planLinkRuns(mapped, loadedStyle, lookPlan).find((r) => r.items.includes(found)) : null;
          if (parseSize(found.size) === 'small' && run?.kind !== 'row') {
            const mate = findPartnerId(run ? run.items : mapped, found.id, (s) => parseSize(s));
            if (mate) {
              const fi = mapped.findIndex((i) => i.id === found.id);
              const mi = mapped.findIndex((i) => i.id === mate.id);
              if (mi < fi) { primary = mate; partner = found; slot = 'b'; }
              else { primary = found; partner = mate; slot = 'a'; }
            }
          }
          setEditingItem({ ...primary });
          setEditingPartner(partner ? { ...partner } : null);
          setEditingInitialSlot(slot);
          setIsNewItem(false);
          setView('detail');
        } else {
          setView('list');
        }
      }
    } catch (error) {
      console.error('Error fetching items:', error);
      toast.error(t('linksEditor.failedToLoad'));
    } finally {
      setLoading(false);
    }
  };

  // Direct single-item Delete (G1) closes the panel; this helper is retained
  // only for LinkDetailPanel's now-unreachable non-direct onDelete branch.
  const deleteItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  // Shared payload shape for a single block_items row (used by the direct
  // single-item Save).
  const buildItemPayload = (item: LinkItem, orderIndex: number) => {
    // TL.PLAN.ENFORCE.4: style_json — animation included — is saved exactly as
    // the creator left it, on every plan; the plan never edits or deletes it.
    // Visitors are gated at render (src/lib/plan-gate.ts, gateBlocksForVisitor);
    // the owner sees a saved Pro effect locked (usePlanLock). The picker's own
    // can() check is what stops a Free owner SETTING a new one.
    const styleJson = item.style_json as Record<string, unknown> | null;
    return {
      // Image cards (cover thumbnails) may have NO title — the image carries the
      // meaning, so a deleted title stays deleted. Only fall back to the hostname
      // when there's no image, so a plain button/text link is never left blank.
      // TL.POLISH.1d: a title that IS a URL is no title at all, so it takes the
      // same fallback. An unfurled title has already been written into
      // item.label by then, which keeps its precedence over the hostname.
      label: (item.label.trim() && !looksLikeUrl(item.label))
        ? item.label.trim()
        : (item.image_url ? '' : labelFromUrl(item.url)),
      url: normalizeUrl(item.url),
      subtitle: item.subtitle || null,
      badge: item.badge || null,
      is_adult: item.is_adult || false,
      image_url: item.image_url || null,
      size: item.size || null,
      bg_color: item.bg_color || null,
      title_color: item.title_color || null,
      style_json: (styleJson && Object.keys(styleJson).length > 0
        ? styleJson
        : null) as Tables<'block_items'>['style_json'],
      order_index: orderIndex,
      // STOREFRONT.LOOK.1: only a Menu lines block writes a link's price.
      ...(linkStyle === 'menu' ? { price: item.price ?? null, currency: item.price == null ? item.currency ?? null : item.currency || 'USD' } : null),
    };
  };

  // Direct single-item Save (G1): persist ONLY this item. New → insert
  // (append); existing → update preserving its order_index. Validates just
  // this item; does not touch block.title style or sibling rows.
  const saveSingleItem = async (item: LinkItem): Promise<SavedCards | null> => {
    if (item.label.length > 100) {
      toast.error(t('linksEditor.titleTooLong'));
      return null;
    }
    const urlError = validateUrl(normalizeUrl(item.url));
    if (urlError) {
      toast.error(t(urlError));
      return null;
    }

    // POSTER.PIECES.1: featured, in a block that is drawn as Song rows.
    // SHEET.LOOK.1: and the main link of a Grouped list block on a Sheet-theme page.
    const featuredHere = featuresLink && isFeaturedCard(item.style_json);
    setSaving(true);
    try {
      // TL.LINKS.ADD.1 — both writes return the row, so the open panel adopts
      // the real id: a 'new-' id surviving the save is what inserted it twice
      // on a second press (and left a phantom card in the preview whose X
      // failed the uuid cast).
      let saved: BlockItem;
      if (item.id.startsWith('new-')) {
        const payload = buildItemPayload(item, items.length);
        const { data, error } = await supabase
          .from('block_items')
          .insert({ block_id: blockId, ...payload })
          .select('*')
          .single();
        if (error) throw error;
        saved = data;
      } else {
        const existing = existingItems.find((ei) => ei.id === item.id);
        const orderIndex = existing ? existing.order_index : items.length;
        const payload: Partial<ReturnType<typeof buildItemPayload>> = buildItemPayload(item, orderIndex);
        // LINK.STYLE.1: a size and a picture this panel does not show are not
        // written, not even as the default an unset size loads as.
        // POSTER.PIECES.1: the featured card does show the picture, so there it is.
        // SHEET.LOOK.1: where rows and boxes mix, by the link's own style.
        // TICKET.LOOK.1: a wallet card shows no picture, featured or not.
        if (styleOf(item) !== 'buttons') { delete payload.size; if (!featuredHere || linkStyle === 'wallet') delete payload.image_url; }
        const { data, error } = await supabase
          .from('block_items')
          .update(payload)
          .eq('id', item.id)
          .select('*')
          .single();
        if (error) throw error;
        saved = data;
      }
      // POSTER.PIECES.1 — one featured link per block: saving this one featured
      // takes the value off any other link here. Their other keys are kept.
      if (featuredHere) {
        for (const other of existingItems) {
          if (other.id === saved.id || !isFeaturedCard(other.style_json)) continue;
          const { error } = await supabase
            .from('block_items')
            .update({ style_json: writeFeaturedCard(other.style_json, false) as Tables<'block_items'>['style_json'] })
            .eq('id', other.id);
          if (error) throw error;
        }
      }
      await afterSave();
      toast.success(t('linksEditor.linkSaved'));
      onSave?.();
      onOpenChange(false);
      return { primary: toLinkItem(saved), partner: null };
    } catch (error: any) {
      console.error('Error saving link:', error);
      toast.error(t('linksEditor.failedToSave'));
      return null;
    } finally {
      setSaving(false);
    }
  };

  // TL.LINKS.ADD.1 — after a save the panel stays open (panelMode), so the rows
  // it diffs against must be the rows as they now stand: order_index for the
  // next update, and the item is no longer "new" (Add → Save, Delete shows).
  const afterSave = async () => {
    setIsNewItem(false);
    const { data } = await supabase
      .from('block_items')
      .select('*')
      .eq('block_id', blockId)
      .order('order_index', { ascending: true });
    if (data) {
      setExistingItems(data);
      setItems(data.map(toLinkItem));
    }
  };

  // Upsert one item row, returning it as saved (insert for new-, update for existing).
  const upsertItem = async (item: LinkItem, fallbackOrder: number): Promise<BlockItem> => {
    if (item.id.startsWith('new-')) {
      const payload = buildItemPayload(item, fallbackOrder);
      const { data, error } = await supabase
        .from('block_items')
        .insert({ block_id: blockId, ...payload })
        .select('*')
        .single();
      if (error) throw error;
      return data;
    }
    const existing = existingItems.find((ei) => ei.id === item.id);
    const orderIndex = existing ? existing.order_index : fallbackOrder;
    const payload = buildItemPayload(item, orderIndex);
    const { data, error } = await supabase
      .from('block_items')
      .update(payload)
      .eq('id', item.id)
      .select('*')
      .single();
    if (error) throw error;
    return data;
  };

  // Small-pair Save: persist both cards (forced size 'small'), then rewrite the
  // block's item order so B sits immediately after A — consecutive Smalls pair
  // per the shared rule, and a swap in the panel persists as this reorder.
  const saveSmallPair = async (a: LinkItem, b: LinkItem): Promise<SavedCards | null> => {
    for (const it of [a, b]) {
      if (it.label.length > 100) { toast.error(t('linksEditor.titleTooLong')); return null; }
      const urlError = validateUrl(normalizeUrl(it.url));
      if (urlError) { toast.error(t(urlError)); return null; }
    }
    setSaving(true);
    try {
      const aRow = await upsertItem({ ...a, size: 'small' }, items.length);
      const bRow = await upsertItem({ ...b, size: 'small' }, items.length + 1);
      const aId = aRow.id;
      const bId = bRow.id;

      // Re-fetch current order, drop B, reinsert right after A, rewrite indices.
      const { data, error } = await supabase
        .from('block_items')
        .select('id')
        .eq('block_id', blockId)
        .order('order_index', { ascending: true });
      if (error) throw error;
      const ids = (data || []).map((r) => (r as { id: string }).id).filter((id) => id !== bId);
      const aIdx = ids.indexOf(aId);
      ids.splice(aIdx >= 0 ? aIdx + 1 : ids.length, 0, bId);
      // FRAGILE.WRITES.1: the whole new order in one all-or-nothing write.
      const { error: reorderError } = await supabase.rpc('reorder_block_items', {
        p_block_id: blockId,
        p_ids: ids,
      });
      if (reorderError) throw reorderError;

      await afterSave();
      toast.success(t('linksEditor.cardsSaved'));
      onSave?.();
      onOpenChange(false);
      return { primary: toLinkItem(aRow), partner: toLinkItem(bRow) };
    } catch (error: any) {
      console.error('Error saving cards:', error);
      toast.error(t('linksEditor.failedToSave'));
      return null;
    } finally {
      setSaving(false);
    }
  };

  // Direct single-item Delete (G1): a never-persisted new item just closes;
  // an existing item is removed from block_items.
  const deleteSingleItem = async (itemId: string) => {
    if (itemId.startsWith('new-')) {
      onOpenChange(false);
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.from('block_items').delete().eq('id', itemId);
      if (error) throw error;
      // SHOWCASE.LOOK.1 — deleting the docked link clears the dock.
      if (onDockSave && clearDockedLink(themeJson, itemId) !== themeJson) await onDockSave('off');
      toast.success(t('linksEditor.linkDeleted'));
      onSave?.();
      onOpenChange(false);
    } catch (error: any) {
      console.error('Error deleting link:', error);
      toast.error(t('linksEditor.failedToDelete'));
    } finally {
      setSaving(false);
    }
  };

  // LINK.STYLE.1: in a new link style a Small card opens on its own — the half
  // that was tapped, without its partner.
  // (SHEET.LOOK.1: Song rows and Wallet cards. Where rows and boxes mix, a pair
  // of Smalls is edited as a pair, in a Grouped list block too.)
  const solo = styled && !mixesLinks(linkStyle);
  const detailItem = solo && editingInitialSlot === 'b' && editingPartner ? editingPartner : editingItem;
  // POSTER.PIECES.1: Song rows (the one style that shows the number) counts its
  // rows without the featured card.
  const numberOf = (id: string) => rowNumberOf(items, id);

  const innerContent = (
    <>
      {view === 'detail' && detailItem ? (
        <LinkDetailPanel
          key={styled ? `${linkStyle}:${detailItem.id}` : detailItem.id}
          item={detailItem}
          partnerItem={solo ? null : editingPartner}
          initialActiveSlot={solo ? 'a' : editingInitialSlot}
          linkStyle={linkStyle}
          sheetTheme={sheetTheme}
          ticketTheme={ticketTheme}
          showcaseTheme={showcaseTheme}
          storefrontTheme={storefrontTheme}
          dock={directMode && onDockSave ? {
            docked: savedDock,
            locked: dockLocked,
            hint: planLock.hint('showcasePieces'),
            upsell: () => planLock.upsell('showcasePieces'),
            onChange: (id) => { dockIntent.current = id; },
          } : undefined}
          pageTheme={withEffectivePageStyle(getThemeWithDefaults(themeJson), themeJson, activePageId)}
          numberOf={numberOf}
          isNew={isNewItem}
          blockStyle={styleConfig}
          onDraftChange={onDraftChange}
          panelMode={panelMode}
          avatarUrl={avatarUrl}
          pageAnimation={pageAnimation}
          onBack={directMode
            ? () => onOpenChange(false)
            : () => { setView('list'); setEditingItem(null); }}
          onSave={directMode
            ? async (primary, partner) => {
                const saved = await (partner ? saveSmallPair(primary, partner) : saveSingleItem(primary));
                await applyDock([primary, partner], saved);
                return saved;
              }
            : (primary) => {
                // POSTER.PIECES.1: one featured link per block, here too.
                const single = (list: LinkItem[]) => (featuresLink && isFeaturedCard(primary.style_json)
                  ? list.map((i) => (i.id !== primary.id && isFeaturedCard(i.style_json) ? { ...i, style_json: writeFeaturedCard(i.style_json, false) } : i))
                  : list);
                if (isNewItem) {
                  setItems(prev => single([...prev, primary]));
                } else {
                  setItems(prev => single(prev.map(i => i.id === primary.id ? primary : i)));
                }
                setView('list');
                setEditingItem(null);
              }}
          onDelete={directMode
            ? (id) => { deleteSingleItem(id); }
            : (id) => { deleteItem(id); setView('list'); setEditingItem(null); }}
        />
      ) : (
        <>
          {!panelMode && (
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <LinkIcon className="h-5 w-5 text-primary" />
                {t('linksEditor.editLinks')}
              </DialogTitle>
              <DialogDescription>
                {t('linksEditor.addLinksDescription')}
              </DialogDescription>
            </DialogHeader>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : (
            // Links are edited entirely in the live preview now (tap a card,
            // "+ Add link", grip to reorder, X to delete). The block-level list
            // view and Style Variants editor were retired (G5); links always
            // open straight into LinkDetailPanel via directMode, so this branch
            // is only briefly reachable during the initial load and renders
            // nothing. styleConfig is still parsed/passed to the detail panel.
            <div className="flex flex-col flex-1 min-h-0" />
          )}
        </>
      )}
    </>
  );

  if (panelMode) {
    return (
      // FOOTER.1: flex-1 + min-h-0 clamps this to the dashboard's scrollport
      // instead of growing with content — that clamp is what finally gives
      // LinkDetailPanel's ScrollArea a height to scroll inside of. pt-4 only:
      // a bottom pad here would float the footer off the panel's edge.
      <div className="flex flex-1 flex-col min-h-0 bg-[#0e0c09] text-white px-4 pt-4">
        {innerContent}
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col">
        {innerContent}
      </DialogContent>
    </Dialog>
  );
}
