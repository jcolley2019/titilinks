// LINK.STYLE.1 — Grouped list: one rounded panel, a row per link, hairlines
// that start at the title.

import { Fragment } from 'react';
import { ChevronRight, Link2 } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';
import { resolveGlyphColor } from '@/components/PlatformIcon';
import { ResponsiveImg } from '@/components/ResponsiveImg';
import { platformFromUrl } from '@/lib/platform-from-url';
import { useLookTheme } from '@/components/sheet-look';
import { panelSurface, sheetPanel } from '@/lib/surface';
import type { ThemeJson } from '@/lib/theme-defaults';
import { linkVisuals, useProfileAvatar } from '../link-leading-icon';
import type { BlockItem } from '../types';
import { LinkAnchor, linkTexts, pageAccent, pageBase, pageInk, type LinkStyleProps } from './shared';

const GLYPHS: Record<string, string> = { white: '#ffffff', black: '#000000' };

/** The link's icon choice, turned black or white where its own colour would not
 *  show on this page (a white TikTok mark on a white page). */
function readableIcon(item: BlockItem, base: string): BlockItem {
  const sj = (item.style_json && typeof item.style_json === 'object' && !Array.isArray(item.style_json)
    ? item.style_json
    : {}) as Record<string, unknown>;
  const chosen = GLYPHS[String(sj.icon_color)];
  const platform = platformFromUrl(item.url);
  if (!chosen && !platform) return item;
  const wanted = resolveGlyphColor(platform ?? '', chosen, base);
  if (wanted === chosen) return item;
  return { ...item, style_json: { ...sj, icon_color: wanted === '#000000' ? 'black' : 'white' } as BlockItem['style_json'] };
}

/** A cover picture is the tile until the link is given an icon of its own (or
 *  none): the picture stays stored for Cards & buttons, so it can't be cleared. */
function iconSubject(item: BlockItem): BlockItem {
  const sj = item.style_json as { icon_source?: unknown; icon_image?: unknown } | null;
  return item.image_url && (sj?.icon_source || sj?.icon_image) ? { ...item, image_url: null } : item;
}

/**
 * SHEET.LOOK.1 — the Sheet theme's tile: the link's own picture (or the icon
 * picture it was given), else the standard link icon on a quiet tile, the same
 * for every link. A link set to no icon has no tile, as in every theme.
 */
function SheetTile({ item, theme }: { item: BlockItem; theme: ThemeJson }) {
  const sj = (item.style_json && typeof item.style_json === 'object' && !Array.isArray(item.style_json) ? item.style_json : {}) as Record<string, unknown>;
  const picture = (typeof sj.icon_image === 'string' && sj.icon_image) || (sj.icon_source ? null : item.image_url);
  if (!picture && sj.icon_source === 'none') return null;
  const light = sheetPanel(theme).light;
  const tile = light
    ? { background: theme.typography.text_color, color: pageBase(theme) }
    : { background: 'rgba(255,255,255,0.14)', color: theme.typography.text_color };
  return (
    <span aria-hidden="true" data-link-icon className="sheet-tile" style={picture ? undefined : tile}>
      {picture ? <ResponsiveImg src={picture} alt="" cssWidth={30} sizes={{ px: 30 }} aspect={1} /> : <Link2 strokeWidth={2.25} />}
    </span>
  );
}

function LeadingTile({ item, theme, accent }: { item: BlockItem; theme: ThemeJson; accent: string }) {
  const avatar = useProfileAvatar();
  const sheet = useLookTheme() === 'hoja';
  const { media, socialIcon } = linkVisuals(readableIcon(iconSubject(item), pageBase(theme)), avatar);
  if (sheet) return <SheetTile item={item} theme={theme} />;
  if (!media && !socialIcon) return null;
  return (
    <span
      aria-hidden="true"
      data-link-icon
      className="relative mr-3 grid h-8 w-8 shrink-0 place-items-center self-center overflow-hidden rounded-lg [&_img]:h-full [&_img]:w-full [&_img]:rounded-none [&_img]:object-cover [&_svg]:relative [&_svg]:h-4 [&_svg]:w-4"
      style={{ color: accent }}
    >
      {!media && <span className="absolute inset-0 opacity-[0.14]" style={{ background: accent }} />}
      {media ? <ResponsiveImg src={media.src} alt="" cssWidth={32} sizes={{ px: 32 }} aspect={1} /> : socialIcon}
    </span>
  );
}

export function GroupedList({ items, theme, onLinkClick, editMode, wrap }: LinkStyleProps) {
  const { t } = useLanguage();
  const accent = pageAccent(theme);
  const ink = pageInk(theme);
  const { hairline, ...surface } = panelSurface(theme);

  return (
    <div className="link-style rounded-[18px]" data-link-style="grouped" style={{ ...surface, ...ink }}>
      {items.map((item, i) => {
        const { title, label } = linkTexts(item, t);
        const row = (
          <LinkAnchor item={item} editMode={editMode} onLinkClick={onLinkClick} className="flex items-stretch pl-3">
            <LeadingTile item={item} theme={theme} accent={accent} />
            <span
              data-link-row
              className="flex min-h-[54px] min-w-0 flex-1 items-center py-3 pr-[11px]"
              style={i < items.length - 1 ? { borderBottom: `1px solid ${hairline}` } : undefined}
            >
              <span className="min-w-0 flex-1" style={item.title_color ? { color: item.title_color } : undefined}>
                <span data-link-title className="two-lines text-[15.5px] font-medium leading-[21px] [--line:21px]">{title}</span>
              </span>
              {label && (
                <span data-link-label className="ml-3 max-w-[40%] shrink-0 truncate text-[13.5px] opacity-60">
                  {label}
                </span>
              )}
              <ChevronRight aria-hidden="true" className="ml-[7px] h-[18px] w-[18px] shrink-0 opacity-40" />
            </span>
          </LinkAnchor>
        );
        return <Fragment key={item.id}>{wrap ? wrap(item, row) : row}</Fragment>;
      })}
    </div>
  );
}
