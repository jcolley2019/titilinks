// SHOWCASE.LOOK.1 — the docked link: one link of the page, fixed above the
// bottom of the screen (look.options.dockedLink, Pro). A chunk of its own: only
// a page with a docked link downloads it.
//
// Mounted beside the page, the way PublicHeader is: `fixed` on the public page
// (the viewport, or the DesktopStage's phone frame, whose transform is the
// containing block) and `absolute` inside the editor's device frame. It is the
// same link as the one in the block: the same safe href, 18+ gate and click
// tracking (onOutboundClick), and the page does not draw that link a second
// time. Its measures are DOCK in src/lib/showcase.ts; its paint is the
// ".docked-bar" rules in src/index.css.

import { useLayoutEffect, useRef } from 'react';
import { ArrowRight, Link as LinkChainIcon, Mail, Phone } from 'lucide-react';
import { PlatformIcon } from '@/components/PlatformIcon';
import { ResponsiveImg } from '@/components/ResponsiveImg';
import { useLanguage } from '@/hooks/useLanguage';
import { gatedHref, isGated } from '@/lib/adult-gate';
import { coerceLegibleText, isLightBackground } from '@/lib/contrast';
import { translateContent } from '@/lib/content-i18n';
import { displayLabel } from '@/lib/link-label';
import { platformFromUrl } from '@/lib/platform-from-url';
import { DOCK, dockNote } from '@/lib/showcase';
import { isFullBleedTheme, withEffectivePageStyle } from '@/lib/surface';
import { applyAutoContrast, getThemeWithDefaults } from '@/lib/theme-defaults';

export interface DockedBarItem {
  id: string;
  url: string | null;
  label: string | null;
  subtitle?: string | null;
  badge?: string | null;
  is_adult?: boolean | null;
  style_json?: unknown;
}

/** The link's own icon at 20 px, in the bar's text colour: an icon the creator
 *  uploaded, else the platform's, an envelope, a phone or a link. None when the
 *  link hides its icon. */
function dockIcon(item: DockedBarItem) {
  const sj = item.style_json && typeof item.style_json === 'object' && !Array.isArray(item.style_json)
    ? (item.style_json as Record<string, unknown>)
    : null;
  if (sj?.icon_source === 'none') return null;
  if (typeof sj?.icon_image === 'string' && sj.icon_image) {
    return <ResponsiveImg src={sj.icon_image} alt="" aria-hidden="true" className="docked-icon-image" cssWidth={20} sizes={{ px: 20 }} aspect={1} />;
  }
  const url = (item.url || '').trim();
  const isEmail = /^mailto:/i.test(url) || (!/^https?:\/\//i.test(url) && /^[^\s/]+@[^\s/]+\.[^\s/]+$/.test(url));
  if (isEmail) return <Mail aria-hidden="true" size={20} strokeWidth={2} />;
  if (/^tel:/i.test(url) || /^[\d+\-\s()]+$/.test(url)) return <Phone aria-hidden="true" size={20} strokeWidth={2} />;
  const platform = platformFromUrl(url);
  return platform ? <PlatformIcon label={platform} size={20} color="currentColor" /> : <LinkChainIcon aria-hidden="true" size={20} strokeWidth={2} />;
}

export default function DockedBar({
  item,
  blockId,
  themeJson,
  activePageId,
  position = 'fixed',
  lift = 0,
  onOutboundClick,
}: {
  item: DockedBarItem;
  /** The links block the item belongs to (click tracking). */
  blockId: string;
  /** The page's saved theme_json (or the one being tried on) and the page shown:
   *  the bar takes its colours the way the page does. */
  themeJson: unknown;
  activePageId: 'page1' | 'page2';
  /** `fixed` (public page, default) or `absolute` (inside the editor's device frame). */
  position?: 'fixed' | 'absolute';
  /** Extra px above the bottom edge (the editor's try-on bar). */
  lift?: number;
  /** The link's own click handler: false = do not navigate. Absent → an inert bar. */
  onOutboundClick?: (blockType: string, blockId: string, itemId: string, url: string, isAdult?: boolean) => boolean;
}) {
  const { t } = useLanguage();
  const tc = (text: string | null | undefined) => translateContent(text, t);
  const url = item.url ?? '';
  // The page's theme as EditableProfileView renders it (auto-contrast, then the active page's style).
  const raw = getThemeWithDefaults(themeJson as Parameters<typeof getThemeWithDefaults>[0]);
  const theme = withEffectivePageStyle(raw.auto_contrast ? applyAutoContrast(raw) : raw, themeJson as Parameters<typeof withEffectivePageStyle>[1], activePageId);
  const gated = isGated(item, false);
  // A light page gets the light surface; a dark page, and a photo behind the
  // page (Full Screen, Sheet), the dark one. The words are the page's text
  // colour where it reads on that surface.
  const light = !isFullBleedTheme(theme) && theme.pageStyle !== 'sheet' && isLightBackground(theme);
  const fill = theme.buttons.fill_color;
  const note = dockNote(item);
  // STOREFRONT.LOOK.1 (ride-along) — on a narrow screen the small note goes
  // before the title is cut: measured with the note shown, and again whenever
  // the bar's width or its words change. An 18+ mark is never dropped.
  const barRef = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    const bar = barRef.current;
    const title = bar?.querySelector<HTMLElement>('[data-docked-title]');
    const small = bar?.querySelector<HTMLElement>('[data-docked-note]');
    if (!bar || !title || !small || item.is_adult) return;
    const fit = () => {
      small.hidden = false;
      small.hidden = title.scrollWidth > title.clientWidth + 0.5;
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [item.label, item.is_adult, note, url]);
  return (
    <div
      data-docked-wrap=""
      className={`docked-wrap ${position}`}
      style={{ bottom: `calc(${DOCK.bottom + lift}px + env(safe-area-inset-bottom, 0px))`, paddingInline: DOCK.side }}
    >
      <a
        href={gatedHref(url, item.is_adult, false)}
        target="_blank"
        rel="noopener noreferrer"
        role={gated ? 'button' : undefined}
        tabIndex={0}
        ref={barRef}
        data-docked-bar={light ? 'light' : 'dark'}
        data-docked-item={item.id}
        className="docked-bar"
        style={{
          height: DOCK.height,
          color: coerceLegibleText(theme.typography.text_color, light ? '#ffffff' : '#222222', 4.5),
          '--dock-btn': fill,
          '--dock-on-btn': coerceLegibleText(theme.buttons.text_color, fill),
        } as React.CSSProperties}
        onClick={(e) => {
          const go = onOutboundClick ? onOutboundClick('links', blockId, item.id, url, gated) : false;
          if (gated || !go) e.preventDefault();
        }}
        onKeyDown={(e) => {
          if (gated && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onOutboundClick?.('links', blockId, item.id, url, true);
          }
        }}
      >
        {dockIcon(item)}
        <b data-docked-title="">{tc(displayLabel(item.label ?? '', url))}</b>
        {(note || item.is_adult) && <small data-docked-note="">{item.is_adult ? (note ? `18+ · ${tc(note)}` : '18+') : tc(note)}</small>}
        <span aria-hidden="true" data-docked-go="" className="docked-go"><ArrowRight size={18} strokeWidth={2} /></span>
      </a>
    </div>
  );
}
