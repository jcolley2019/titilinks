// EDITOR.LINK.1 — the editor top bar's link pill and its menu.
//
// One rounded pill: the page's link, then Copy, a chevron that opens the menu,
// and QR. The menu lists the six link versions (src/lib/link-versions.ts) with a
// copy button each, then the owner's short links, then "Manage short links".
// No visit numbers here: those live in Analytics ("Visits by link version").
// Free for every plan.
//
// The link text is the only part of the top bar that shrinks. EditorStage
// measures the bar and passes `compact` when there is no room for it: the three
// icons alone, with the full link in the pill's title.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, Copy, QrCode } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/hooks/useLanguage';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { LINK_VERSION_SYMBOLS, linkVersionPath } from '@/lib/link-versions';
import { LINK_DISPLAY_HOST, pageUrl, shortLinkUrl } from '@/lib/page-url';
import { cn } from '@/lib/utils';

/** How long the check stays after a copy, in ms. */
const COPIED_MS = 1200;
/** The menu shows at most this many short links, newest first. */
const SHORT_LINKS_SHOWN = 5;

const ICON_BUTTON =
  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white transition-colors focus:outline-none focus-visible:bg-white/15';

function CopyButton({ value, testId }: { value: string; testId: string }) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      return; // clipboard refused — show no check for a copy that did not happen
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
  };
  const label = copied ? t('linkMenu.copied') : t('linkMenu.copy');
  return (
    <button
      type="button"
      data-testid={testId}
      data-copied={copied ? 'true' : 'false'}
      aria-label={label}
      title={label}
      onClick={copy}
      className={ICON_BUTTON}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-[#C9A55C]" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
}

export interface LinkMenuProps {
  handle: string;
  /** The page owner: whose short links the menu lists. */
  userId: string;
  /** No room for the link text: the three icons alone. */
  compact?: boolean;
}

export function LinkMenu({ handle, userId, compact = false }: LinkMenuProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [shortLinks, setShortLinks] = useState<{ id: string; slug: string }[]>([]);
  const asked = useRef(false);
  const linkText = `${LINK_DISPLAY_HOST}/${handle}`;

  // The short links are read when the menu FIRST opens, and once.
  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next || asked.current) return;
    asked.current = true;
    supabase
      .from('custom_short_links')
      .select('id, slug')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(SHORT_LINKS_SHOWN)
      .then(({ data }) => { if (data) setShortLinks(data); });
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>
        <div
          data-testid="link-pill"
          title={compact ? linkText : undefined}
          className={cn(
            'flex h-[30px] min-w-0 items-center rounded-full border border-[#C9A55C] bg-black/40',
            compact ? 'px-[3px]' : 'pl-3 pr-[3px]'
          )}
        >
          {!compact && (
            <span data-testid="link-text" title={linkText} className="min-w-0 truncate pr-1.5 text-xs text-white/80">
              {linkText}
            </span>
          )}
          <CopyButton value={pageUrl(handle)} testId="link-copy" />
          <PopoverTrigger asChild>
            <button type="button" data-testid="link-menu-toggle" aria-label={t('linkMenu.title')} title={t('linkMenu.title')} className={ICON_BUTTON}>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </PopoverTrigger>
          <Link to="/dashboard/qr" data-testid="link-qr" aria-label={t('dashLayout.qrCode')} title={t('dashLayout.qrCode')} className={ICON_BUTTON}>
            <QrCode className="h-3.5 w-3.5" />
          </Link>
        </div>
      </PopoverAnchor>
      <PopoverContent
        data-testid="link-menu"
        align="start"
        sideOffset={8}
        className="w-[300px] rounded-xl border-white/10 bg-[#0e0c09] p-3 text-white"
      >
        <p className="text-sm font-semibold text-white">{t('linkMenu.title')}</p>
        <p className="mt-1 text-xs leading-snug text-white/55">{t('linkMenu.helper')}</p>
        <ul className="mt-3 space-y-1">
          {LINK_VERSION_SYMBOLS.map((symbol, i) => (
            <li key={symbol} className="flex items-center gap-2 rounded-lg bg-white/[0.04] py-1 pl-3 pr-1">
              <span data-testid="link-version-row" className="min-w-0 flex-1 truncate text-xs text-white/80">
                {LINK_DISPLAY_HOST}{linkVersionPath(handle, symbol)}
              </span>
              <CopyButton value={pageUrl(handle, symbol)} testId={`link-version-copy-${i}`} />
            </li>
          ))}
        </ul>
        {shortLinks.length > 0 && (
          <>
            <div className="my-3 h-px bg-white/10" />
            <p className="text-xs font-medium text-white/50">{t('linkMenu.shortLinks')}</p>
            <ul className="mt-2 space-y-1">
              {shortLinks.map((link, i) => (
                <li key={link.id} className="flex items-center gap-2 rounded-lg bg-white/[0.04] py-1 pl-3 pr-1">
                  <span data-testid="link-short-row" className="min-w-0 flex-1 truncate text-xs text-white/80">
                    {LINK_DISPLAY_HOST}/s/{link.slug}
                  </span>
                  <CopyButton value={shortLinkUrl(link.slug)} testId={`link-short-copy-${i}`} />
                </li>
              ))}
            </ul>
          </>
        )}
        <Link to="/dashboard/short-links" className="mt-3 inline-block text-xs text-[#C9A55C] hover:underline">
          {t('linkMenu.manageShortLinks')}
        </Link>
      </PopoverContent>
    </Popover>
  );
}
