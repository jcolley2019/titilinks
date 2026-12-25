// POSTER.PIECES.1 — the featured link: the one link Song rows draws first, as a
// big card. Square corners; the link's own colour or gradient, else the button
// fill. The text is the link's own title colour, else the page's colour where
// the page is one plain colour that reads on the fill, else dark or white
// (featuredColors). A 72px picture when the link has one, its badge as the small
// label, the title, the subtitle, and a round button filled with the text
// colour, its icon in the card's: Play for a link that opens a player, an arrow
// for any other.
// The whole card is one link: the same href, 18+ gate and click as a row.

import type { CSSProperties } from 'react';
import { ArrowUpRight, Play } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';
import { ResponsiveImg } from '@/components/ResponsiveImg';
import { linkPlays, longestWord } from '@/lib/link-styles';
import { resolvePictureFit } from '@/lib/picture-fit';
import type { ThemeJson } from '@/lib/theme-defaults';
import type { BlockItem } from '../types';
import { LinkAnchor, featuredColors, linkTexts, type LinkClick } from './shared';

const PICTURE_PX = 72;

/** The link's picture in its square box, framed as the creator framed it.
 *  SHEET.LOOK.1: the Sheet's main link draws the same picture at its own size
 *  (`px`, with the box's size and corners in `className`). */
export function Picture({ item, px = PICTURE_PX, className }: { item: BlockItem; px?: number; className?: string }) {
  if (!item.image_url) return null;
  const fit = resolvePictureFit(item.style_json, 1);
  return (
    <span
      data-featured-picture={fit.mode}
      className={className ?? 'relative block h-[72px] w-[72px] shrink-0 overflow-hidden'}
      style={fit.mode === 'fit' && fit.bg ? { background: fit.bg } : undefined}
    >
      {fit.mode === 'crop' ? (
        // The resolved window over the whole picture (no server crop).
        <ResponsiveImg
          src={item.image_url}
          alt=""
          className="absolute object-cover"
          cssWidth={Math.round(px * fit.zoom)}
          sizes={{ px: Math.round(px * fit.zoom) }}
          style={fit.style}
        />
      ) : fit.mode === 'fit' ? (
        <ResponsiveImg src={item.image_url} alt="" className="absolute inset-0 h-full w-full object-contain" cssWidth={px} sizes={{ px: px }} />
      ) : (
        <ResponsiveImg src={item.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" cssWidth={px} sizes={{ px: px }} aspect={1} />
      )}
    </span>
  );
}

export function FeaturedLink({
  item,
  theme,
  onLinkClick,
  editMode,
}: {
  item: BlockItem;
  theme: ThemeJson;
  onLinkClick: LinkClick;
  editMode?: boolean;
}) {
  const { t } = useLanguage();
  const { title, subtitle, label } = linkTexts(item, t);
  const colors = featuredColors(item, theme);
  const Icon = linkPlays(item.url) ? Play : ArrowUpRight;

  return (
    <LinkAnchor
      item={item}
      editMode={editMode}
      onLinkClick={onLinkClick}
      className="featured-link group"
      style={{ background: colors.background, color: colors.ink }}
    >
      <Picture item={item} />
      {/* (--longest: the letters in the title's longest word, for a theme that sizes the title to fit its line.) */}
      <span className="featured-text" style={{ '--longest': longestWord(title) } as CSSProperties}>
        {label && <span data-link-label className="featured-label">{label}</span>}
        <span data-link-title className="featured-title two-lines">{title}</span>
        {subtitle && <span data-link-subtitle className="featured-subtitle">{subtitle}</span>}
      </span>
      <span
        aria-hidden="true"
        data-featured-button={Icon === Play ? 'play' : 'arrow'}
        className="featured-button"
        style={{ background: colors.ink, color: colors.inverse }}
      >
        {Icon === Play
          ? <Play className="ml-0.5 h-[18px] w-[18px]" fill="currentColor" strokeWidth={0} />
          : <ArrowUpRight className="h-5 w-5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none" strokeWidth={2.25} />}
      </span>
    </LinkAnchor>
  );
}
