// TICKET.LOOK.1 — the stack of passes: how a Wallet cards block is drawn on a
// page that wears the Ticket theme.
//
// The main link (the link marked featured, else the first) is the open card on
// top: its title in small capitals with its label at the right, its short line
// as the big headline, its details in a row of three, and a full-width button.
// Every other link is a strip tucked under it, each overlapping the one above
// and showing its title and label; the last one also shows its details. A tap
// on a tucked card opens it with the main card's body, and the card under it
// moves down so nothing is covered; a second tap, or a tap on another, closes
// it. Only a button leaves the page.
//
// Colours: a card is the link's own colour, else the button colour; a tucked
// card without a colour of its own takes the stack colour of its place when the
// page remembers its example (LookPaletteContext, stackColorOf). The text on
// each card is chosen for contrast, as on a wallet card (cardColors).
// Sizes are the .pass rules in index.css.

import { Fragment, useId, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { colorAt, useLookPalette } from '@/components/ticket-look';
import { useLanguage } from '@/hooks/useLanguage';
import { translateContent } from '@/lib/content-i18n';
import { contrastRatio } from '@/lib/contrast';
import { isFeaturedCard, mainLinkOf, readLinkFields, stackColorOf, type LinkField } from '@/lib/link-styles';
import { cn } from '@/lib/utils';
import type { BlockItem } from '../types';
import { cardColors, LinkAnchor, linkTexts, pageBase, type CardColors, type LinkStyleProps } from './shared';
import { holdInPlace } from './WalletCards';

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
/** Under this contrast with the page a card would melt into it: it gets a hairline. */
const NEEDS_EDGE = 1.35;

function Fields({ fields, t }: { fields: LinkField[]; t: (key: string) => string }) {
  return (
    <span data-wallet-fields className="pass-fields" style={{ '--fields': fields.length } as CSSProperties}>
      {fields.map((f, k) => (
        <span key={k} className="pass-field">
          <span className="pass-field-label">{f.label ? translateContent(f.label, t) : '\u00a0'}</span>
          <span className="pass-field-value">{f.value ? translateContent(f.value, t) : '\u00a0'}</span>
        </span>
      ))}
    </span>
  );
}

/** A part of a card that opens and closes (the .wallet-body rules: hidden while
 *  closed, which also takes it out of the tab order). */
function Fold({ id, open, children }: { id?: string; open: boolean; children: ReactNode }) {
  return (
    <div id={id} className="wallet-body pass-fold" data-open={open}>
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

export function PassStack({ items, theme, onLinkClick, editMode, wrap }: LinkStyleProps) {
  const { t } = useLanguage();
  const uid = useId();
  const palette = useLookPalette();
  const main = mainLinkOf(items);
  const tucked = items.filter((item) => item !== main);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = tucked.some((item) => item.id === openId) ? openId : null;
  const page = pageBase(theme);

  // The tapped card stays where it is on screen while a card above it closes.
  const tapped = useRef<{ el: HTMLElement; top: number } | null>(null);
  const tap = (e: MouseEvent<HTMLButtonElement>, id: string) => {
    tapped.current = { el: e.currentTarget, top: e.currentTarget.getBoundingClientRect().top };
    setOpenId(id === open ? null : id);
  };
  useLayoutEffect(() => {
    const card = tapped.current;
    tapped.current = null;
    return card ? holdInPlace(card.el, card.top) : undefined;
  }, [open]);

  const paint = (colors: CardColors): CSSProperties => {
    const solid = HEX.test(colors.background) ? colors.background : null;
    const melts = !!solid && HEX.test(page) && contrastRatio(solid, page) < NEEDS_EDGE;
    return { background: colors.background, color: colors.ink, ...(melts ? { '--pass-edge': colorAt(colors.ink, 0.14) } as CSSProperties : null) };
  };

  const button = (item: BlockItem, colors: CardColors) => (
    <LinkAnchor
      item={item}
      editMode={editMode}
      onLinkClick={onLinkClick}
      className="pass-button"
      style={{ background: colors.ink, color: colors.inverse }}
    >
      <span data-pass-button className="truncate">{t('ticket.open')}</span>
      <ArrowRight aria-hidden="true" className="h-[17px] w-[17px] flex-none" />
    </LinkAnchor>
  );

  const mainCard = main && (() => {
    const { title, label, subtitle } = linkTexts(main, t);
    const fields = readLinkFields(main.style_json);
    const colors = cardColors(main, theme);
    return (
      <div data-pass="main" className="pass pass-main" style={paint(colors)}>
        <div className="pass-top">
          <span data-link-title className="pass-title">{title}</span>
          {label && <span data-link-label className="pass-label">{label}</span>}
        </div>
        {subtitle && <p data-wallet-headline className="pass-headline"><span className="two-lines">{subtitle}</span></p>}
        {fields.length > 0 && <Fields fields={fields} t={t} />}
        {button(main, colors)}
      </div>
    );
  })();

  return (
    <div className="link-style pass-stack" data-link-style="wallet" data-pass-stack={palette ?? ''}>
      {main && (wrap ? wrap(main, mainCard, isFeaturedCard(main.style_json)) : mainCard)}
      {tucked.map((item, k) => {
        const { title, label, subtitle } = linkTexts(item, t);
        const fields = readLinkFields(item.style_json);
        const colors = cardColors(item, theme, stackColorOf(item, palette, k));
        const isOpen = item.id === open;
        const last = k === tucked.length - 1;
        // The card above is open (the main card always is): this one starts under it.
        const under = k === 0 || tucked[k - 1].id === open;
        const bodyId = `${uid}-${item.id}`;
        const card = (
          <div
            data-pass={isOpen ? 'open' : 'closed'}
            className={cn('pass pass-tucked', under ? 'pass-under' : 'pass-over', !isOpen && !last && 'pass-covered')}
            style={paint(colors)}
          >
            <button type="button" aria-expanded={isOpen} aria-controls={bodyId} onClick={(e) => tap(e, item.id)} className="pass-top">
              <span data-link-title className="pass-title">{title}</span>
              {label && <span data-link-label className="pass-label">{label}</span>}
            </button>
            <Fold id={bodyId} open={isOpen}>
              {subtitle && <p data-wallet-headline className="pass-headline"><span className="two-lines">{subtitle}</span></p>}
              {!last && fields.length > 0 && <Fields fields={fields} t={t} />}
            </Fold>
            {/* The last card shows its details closed too, so they stay outside the fold. */}
            {last && fields.length > 0 && (
              <div className={cn('pass-last-fields', isOpen && subtitle && 'pass-after-headline')}><Fields fields={fields} t={t} /></div>
            )}
            <Fold open={isOpen}>{button(item, colors)}</Fold>
          </div>
        );
        return <Fragment key={item.id}>{wrap ? wrap(item, card) : card}</Fragment>;
      })}
    </div>
  );
}
