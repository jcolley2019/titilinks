// STOREFRONT.LOOK.1 — Menu lines: one line per link, as a menu is set. The
// link's title, a dotted leader and its price at the right, its short line
// under it, a 1px line between rows. A link without a price draws no leader and
// no price. Pictures, small labels and card details are not drawn on a line.
//
// Under the Storefront theme ('mostrador') two more things happen: the link
// carrying the featured value is drawn first as the featured item (its picture,
// its small label, its title with the price, its short line), and two small
// links that follow one another are the two buttons. (Rules: index.css.)

import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { useLookTheme } from '@/components/sheet-look';
import { PairButton } from '@/components/storefront-look';
import { useLanguage } from '@/hooks/useLanguage';
import { gatedHref } from '@/lib/adult-gate';
import { menuPrice } from '@/lib/business-hours';
import { contrastRatio } from '@/lib/contrast';
import { featuredLinkOf } from '@/lib/link-styles';
import { cn } from '@/lib/utils';
import type { BlockItem } from '../types';
import { Picture } from './FeaturedLink';
import { LinkAnchor, linkTexts, pageBase, pageInk, type LinkStyleProps } from './shared';

const hidesIcon = (item: BlockItem) =>
  !!item.style_json && typeof item.style_json === 'object' && !Array.isArray(item.style_json) && (item.style_json as Record<string, unknown>).icon_source === 'none';

export function MenuLines({ items, theme, onLinkClick, editMode, wrap }: LinkStyleProps) {
  const { t } = useLanguage();
  const storefront = useLookTheme() === 'mostrador';
  const ink = pageInk(theme);
  const page = pageBase(theme);
  const fill = theme.buttons.fill_color;
  // The featured item's small label: the button colour where it reads on the page (4.5:1), else the text colour.
  const labelColor = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(fill) && contrastRatio(fill, page) >= 4.5 ? fill : ink.color;
  const featured = storefront ? featuredLinkOf(items) : null;
  const rest = featured ? items.filter((item) => item !== featured) : items;
  const wrapped = (item: BlockItem, node: ReactNode, fixed?: boolean) => <Fragment key={item.id}>{wrap ? wrap(item, node, fixed) : node}</Fragment>;

  const line = (item: BlockItem) => {
    const { title, subtitle } = linkTexts(item, t);
    const price = menuPrice(item.price, item.currency);
    return wrapped(item, (
      <LinkAnchor item={item} editMode={editMode} onLinkClick={onLinkClick} className={cn('menu-line', editMode && 'px-2.5')}>
        <span className="menu-line-row">
          <span data-link-title className="menu-line-name" style={item.title_color ? { color: item.title_color } : undefined}>{title}</span>
          {price && <span aria-hidden="true" className="menu-line-dots" />}
          {price && <span data-link-price className="menu-line-price">{price}</span>}
        </span>
        {subtitle && <small data-link-subtitle>{subtitle}</small>}
      </LinkAnchor>
    ));
  };

  const button = (item: BlockItem, filled: boolean) => wrapped(item, (
    <PairButton
      href={gatedHref(item.url, item.is_adult, editMode)}
      url={item.url}
      title={linkTexts(item, t).title}
      filled={filled}
      ink={ink.color}
      page={page}
      hideIcon={hidesIcon(item)}
      onClick={(e) => onLinkClick(e, item)}
    />
  ));

  const parts: ReactNode[] = [];
  for (let i = 0; i < rest.length; i++) {
    const item = rest[i];
    const next = rest[i + 1];
    if (storefront && item.size === 'small' && next?.size === 'small') {
      parts.push(<div key={`${item.id}-${next.id}`} data-pair-buttons="" className="pair-buttons">{button(item, true)}{button(next, false)}</div>);
      i++;
    } else {
      parts.push(line(item));
    }
  }

  let special: ReactNode = null;
  if (featured) {
    const { title, subtitle, label } = linkTexts(featured, t);
    const price = menuPrice(featured.price, featured.currency);
    const card = (
      <LinkAnchor item={featured} editMode={editMode} onLinkClick={onLinkClick} className={cn('menu-special', !featured.image_url && 'menu-special-plain', editMode && 'px-2.5')}>
        {/* The link's picture, framed as the creator framed it. */}
        <Picture item={featured} px={104} className="menu-special-picture" />
        <span className="menu-special-words">
          {label && <small data-link-label>{label}</small>}
          <b>
            <span data-link-title style={featured.title_color ? { color: featured.title_color } : undefined}>{title}</span>
            {price && <i data-link-price>{price}</i>}
          </b>
          {subtitle && <em data-link-subtitle>{subtitle}</em>}
        </span>
      </LinkAnchor>
    );
    special = <div data-link-featured>{wrap ? wrap(featured, card, true) : card}</div>;
  }

  return (
    <div
      className="link-style menu-lines"
      data-link-style="menu"
      style={{ color: ink.color, textShadow: ink.textShadow, '--menu-label': labelColor } as CSSProperties}
    >
      {special}
      {parts}
    </div>
  );
}
