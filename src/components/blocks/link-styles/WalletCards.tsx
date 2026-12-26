// LINK.STYLE.1 — Wallet cards: overlapping cards, exactly one open. Tapping a
// closed card opens it and closes the other; only "Open link" leaves the page.

import { Fragment, useId, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';
import { translateContent } from '@/lib/content-i18n';
import { readLinkFields } from '@/lib/link-styles';
import { cn } from '@/lib/utils';
import { cardColors, LinkAnchor, linkTexts, type LinkStyleProps } from './shared';

/** A little over the opening animation in index.css (.wallet-body). */
const HOLD_MS = 320;

/** What scrolls this element: an inner scroller (the desktop stage, the editor's
 *  phone frame) or the page. */
function scrollerOf(el: HTMLElement): Element {
  for (let up = el.parentElement; up; up = up.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(up).overflowY) && up.scrollHeight > up.clientHeight) return up;
  }
  return document.scrollingElement ?? document.documentElement;
}

/** Keeps `el` at `top` on screen while the card above it closes: the page is
 *  scrolled back by what the card has moved, every frame. The visitor's own
 *  scroll ends it. */
export function holdInPlace(el: HTMLElement, top: number): () => void {
  const scroller = scrollerOf(el);
  const until = performance.now() + HOLD_MS;
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('wheel', stop);
    window.removeEventListener('touchmove', stop);
  };
  const step = () => {
    const moved = el.getBoundingClientRect().top - top;
    if (Math.abs(moved) >= 0.5) scroller.scrollTop += moved;
    if (performance.now() < until) frame = requestAnimationFrame(step);
    else stop();
  };
  window.addEventListener('wheel', stop, { passive: true });
  window.addEventListener('touchmove', stop, { passive: true });
  step();
  return stop;
}

export function WalletCards({
  items,
  theme,
  onLinkClick,
  editMode,
  wrap,
  compact,
}: LinkStyleProps & { /** The link editor's preview: tighter spacing. */ compact?: boolean }) {
  const { t } = useLanguage();
  const uid = useId();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = items.some((i) => i.id === openId) ? openId : items[0]?.id;

  const tapped = useRef<{ el: HTMLElement; top: number } | null>(null);
  const tap = (e: MouseEvent<HTMLButtonElement>, id: string) => {
    if (id === open) return;
    tapped.current = { el: e.currentTarget, top: e.currentTarget.getBoundingClientRect().top };
    setOpenId(id);
  };
  useLayoutEffect(() => {
    const card = tapped.current;
    tapped.current = null;
    return card ? holdInPlace(card.el, card.top) : undefined;
  }, [open]);

  return (
    <div className="link-style" data-link-style="wallet">
      {items.map((item, i) => {
        const { title, label, subtitle } = linkTexts(item, t);
        const fields = readLinkFields(item.style_json);
        const { background, ink, inverse } = cardColors(item, theme);
        const isOpen = item.id === open;
        const bodyId = `${uid}-${item.id}`;
        const card = (
          <div
            data-wallet-card={isOpen ? 'open' : 'closed'}
            // Every card but the last runs on under the next one.
            className={cn('wallet-card relative rounded-[18px]', i > 0 && 'wallet-over', i < items.length - 1 && '-mb-[14px] pb-[14px]')}
            style={{ background, color: ink }}
          >
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={bodyId}
              onClick={(e) => tap(e, item.id)}
              className={cn('flex w-full items-start rounded-[18px] text-left', compact ? 'px-4 pb-5 pt-[14px]' : 'px-[18px] pb-5 pt-4')}
            >
              <span className="min-w-0 flex-1">
                <span data-link-title className="two-lines text-[15px] font-bold leading-5 [--line:20px]">{title}</span>
              </span>
              {label && (
                <span data-link-label className="relative top-px ml-3 max-w-[40%] shrink-0 truncate text-[13.5px] font-normal leading-5">
                  {label}
                </span>
              )}
            </button>
            <div id={bodyId} className={cn('wallet-body', compact && 'wallet-compact')} data-open={isOpen}>
              <div className="min-h-0 overflow-hidden">
                <div className={cn('flex flex-col', compact ? 'gap-2 px-4 pb-[14px]' : 'gap-[14px] px-[18px] pb-[18px]')}>
                  {subtitle && (
                    <span
                      data-wallet-headline
                      className={cn('block font-semibold', compact ? 'text-[18px]' : 'text-[22px]')}
                    >
                      <span className="two-lines leading-[26px] [--line:26px]">{subtitle}</span>
                    </span>
                  )}
                  {fields.length > 0 && (
                    <span data-wallet-fields className="flex justify-between gap-4">
                      {fields.map((f, k) => (
                        <span key={k} className="min-w-0">
                          {f.label && (
                            <span className="two-lines text-[10px] font-normal uppercase leading-[14px] tracking-[0.09em] opacity-70 [--line:14px]">
                              {translateContent(f.label, t)}
                            </span>
                          )}
                          {f.value && (
                            <span className="two-lines text-[15px] font-semibold leading-5 [--line:20px]">{translateContent(f.value, t)}</span>
                          )}
                        </span>
                      ))}
                    </span>
                  )}
                  <LinkAnchor
                    item={item}
                    editMode={editMode}
                    onLinkClick={onLinkClick}
                    className="flex h-[42px] items-center justify-center gap-2 rounded-full text-[14px] font-semibold"
                    style={{ background: ink, color: inverse }}
                  >
                    {t('linkStyle.openLink')}
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </LinkAnchor>
                </div>
              </div>
            </div>
          </div>
        );
        return <Fragment key={item.id}>{wrap ? wrap(item, card) : card}</Fragment>;
      })}
    </div>
  );
}
