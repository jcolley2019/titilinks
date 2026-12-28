// LINK.STYLE.1 — what Song rows, Wallet cards and Grouped list have in common:
// a link's texts, its anchor, and the colours each style takes from the theme.

import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { triggerHaptic } from '@/hooks/useHapticFeedback';
import { gatedHref } from '@/lib/adult-gate';
import { translateContent } from '@/lib/content-i18n';
import { contrastRatio } from '@/lib/contrast';
import { displayLabel } from '@/lib/link-label';
import { ACTION_ACCENT_TEXT, fullBleedText, isFullBleedTheme } from '@/lib/surface';
import type { ThemeJson } from '@/lib/theme-defaults';
import type { BlockItem } from '../types';

export type LinkClick = (e: MouseEvent, item: BlockItem) => void;

export interface LinkStyleProps {
  items: BlockItem[];
  theme: ThemeJson;
  onLinkClick: LinkClick;
  editMode?: boolean;
  /** The edit canvas's grip and X around one link; absent on the page.
   *  `fixed`: a link that is not dragged (Song rows' featured card): no grip. */
  wrap?: (item: BlockItem, node: ReactNode, fixed?: boolean) => ReactNode;
}

const DARK = ACTION_ACCENT_TEXT;
const LIGHT = '#ffffff';
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const isHex = (c: unknown): c is string => typeof c === 'string' && HEX.test(c);

/** A link's words, as the page says them. */
export function linkTexts(item: BlockItem, t: (key: string) => string) {
  const badge = item.badge ? translateContent(item.badge, t) : '';
  const adult = t('blockItem.adultBadge');
  return {
    title: translateContent(displayLabel(item.label, item.url), t),
    subtitle: item.subtitle ? translateContent(item.subtitle, t) : '',
    label: item.is_adult ? (badge ? `${adult} · ${badge}` : adult) : badge,
  };
}

/** The anchor of one link: same href, gate and click as a button's. A gated
 *  link has no href, so it takes its own place in the tab order. */
export function LinkAnchor({
  item,
  editMode,
  onLinkClick,
  className,
  style,
  children,
}: {
  item: BlockItem;
  editMode?: boolean;
  onLinkClick: LinkClick;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const href = gatedHref(item.url, item.is_adult, editMode);
  const asButton = href === undefined
    ? {
        role: 'link',
        tabIndex: 0,
        onKeyDown: (e: KeyboardEvent<HTMLAnchorElement>) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          e.currentTarget.click();
        },
      }
    : {};
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => onLinkClick(e, item)}
      onTouchStart={() => triggerHaptic('light')}
      className={className}
      style={style}
      {...asButton}
    >
      {children}
    </a>
  );
}

/** A photo under the page's own dark gradient, where it is neither light nor dark. */
const PHOTO_TONE = '#6b6b6b';

/** The colours behind the page's text. A photo can't be measured, so an accent
 *  has to read on its middle tones: gold does not, white and lime do. */
function pageBackdrop(theme: ThemeJson): string[] {
  const bg = theme.background;
  if (isFullBleedTheme(theme) || bg?.type === 'image') return [PHOTO_TONE];
  if (bg?.type === 'gradient') {
    const stops = (bg.gradient_css || '').match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi);
    if (stops) return stops;
  }
  return [isHex(bg?.solid_color) ? bg.solid_color : DARK];
}

/** The page's text colour, and white with a soft shadow over a photo. */
export function pageInk(theme: ThemeJson): CSSProperties & { color: string } {
  const style = fullBleedText(theme, theme.typography.text_color);
  return { ...style, color: style.color ?? LIGHT };
}

/** The button fill colour as an accent on the page itself; under 3:1 there, the
 *  page's text colour. */
export function pageAccent(theme: ThemeJson): string {
  const fill = theme.buttons.fill_color;
  const reads = isHex(fill) && pageBackdrop(theme).every((bg) => contrastRatio(fill, bg) >= 3);
  return reads ? fill : pageInk(theme).color;
}

/** The first backdrop colour: what an icon on a see-through tile sits on. */
export const pageBase = (theme: ThemeJson): string => pageBackdrop(theme)[0];

export interface CardColors {
  /** CSS background: the link's colour or gradient, else the button fill. */
  background: string;
  /** Text on the card, and the button's fill. */
  ink: string;
  /** The button's own text: the card's colour. */
  inverse: string;
}

/** Dark or white, whichever reads better on every colour of the fill. */
function readableOn(fills: string[]): string {
  const worst = (ink: string) => Math.min(...fills.map((f) => contrastRatio(ink, f)));
  return worst(DARK) >= worst(LIGHT) ? DARK : LIGHT;
}

/** The card's fill: a gradient's two stops, else one colour. Same gradient,
 *  same defaults, as a button's (LinksBlock). `fill` (TICKET.LOOK.1) stands in
 *  for the button colour when the link has no colour of its own. */
function cardFill(item: BlockItem, theme: ThemeJson, fill?: string | null): { stops: [string, string] | null; solid: string } {
  const sj = item.style_json && typeof item.style_json === 'object' && !Array.isArray(item.style_json)
    ? (item.style_json as Record<string, unknown>)
    : null;
  const grad = sj?.bg_gradient as { from?: string; to?: string } | undefined;
  return {
    stops: grad ? [grad.from || '#C9A55C', grad.to || '#5B3FA0'] : null,
    solid: item.bg_color || fill || theme.buttons.fill_color,
  };
}

export function cardColors(item: BlockItem, theme: ThemeJson, fill?: string | null): CardColors {
  const { stops, solid } = cardFill(item, theme, fill);
  const measurable = (stops ?? [solid]).filter(isHex);
  return {
    background: stops ? `linear-gradient(135deg, ${stops[0]}, ${stops[1]})` : solid,
    ink: item.title_color || (measurable.length ? readableOn(measurable) : theme.buttons.text_color),
    inverse: stops ? stops[0] : isHex(solid) ? solid : LIGHT,
  };
}

/** The page's own colour, when its background is one plain colour: not a
 *  gradient, not a picture, not a full-screen photo page. */
function plainPageColor(theme: ThemeJson): string | null {
  const bg = theme.background;
  if (isFullBleedTheme(theme) || bg?.type === 'image' || bg?.type === 'gradient') return null;
  return isHex(bg?.solid_color) ? bg.solid_color : null;
}

/** Body text has to have this much contrast (WCAG AA) for the page's colour to
 *  be the featured card's text colour. */
const PAGE_INK_CONTRAST = 4.5;

/**
 * POSTER.PIECES.1a — the featured card's colours. The text is the link's own
 * title colour when it has one; else the page's colour, on a plain-colour page
 * where it has 4.5:1 on every colour of the card's fill, so the card reads as
 * cut out of the page; else what cardColors gives. The round button follows the
 * text: `ink` fills it, `inverse` (the card's colour) draws its icon.
 */
export function featuredColors(item: BlockItem, theme: ThemeJson): CardColors {
  const colors = cardColors(item, theme);
  if (item.title_color) return colors;
  const page = plainPageColor(theme);
  if (!page) return colors;
  const { stops, solid } = cardFill(item, theme);
  const fills = stops ?? [solid];
  const reads = fills.every((fill) => isHex(fill) && contrastRatio(page, fill) >= PAGE_INK_CONTRAST);
  return reads ? { ...colors, ink: page } : colors;
}
