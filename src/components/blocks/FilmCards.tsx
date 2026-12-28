// CREDITS.LOOK.1 — the Featured Media block as film cards (mediaFrame 'wide').
// Each item, centred: its small label, its title in Playfair Display italic, a
// wide frame (about 2.39 to 1) with a thin play ring, and its short line under
// the frame. The title is not written over the picture and the block's own
// heading is not drawn. Same link, same 18+ gate and same click tracking as the
// 16:9 card (FeaturedMediaBlock hands them over). (Rules: index.css.)

import type { MouseEvent } from 'react';
import { Image as ImageIcon, Play, ShieldAlert } from 'lucide-react';
import { ThumbnailImage } from '@/components/ThumbnailImage';
import { CREDITS } from '@/components/credits-look';
import { useLanguage } from '@/hooks/useLanguage';
import { gatedHref } from '@/lib/adult-gate';
import { translateContent } from '@/lib/content-i18n';
import { cardSurface } from '@/lib/surface';
import type { ThemeJson } from '@/lib/theme-defaults';
import type { BlockItem } from './types';

export function FilmCards({
  items,
  theme,
  editMode,
  onItemClick,
}: {
  items: BlockItem[];
  theme: ThemeJson;
  editMode?: boolean;
  onItemClick: (e: MouseEvent, item: BlockItem) => void;
}) {
  const { t } = useLanguage();
  const tc = (text: string | null | undefined) => translateContent(text, t);
  const surface = cardSurface(theme);

  return (
    <div className="film-cards" data-media-frame="wide" style={{ color: theme.typography.text_color }}>
      {items.map((item) => {
        const label = tc(item.badge);
        const title = tc(item.label);
        const line = tc(item.subtitle);
        return (
          <a
            key={item.id}
            href={gatedHref(item.url, item.is_adult, editMode)}
            target="_blank"
            rel="noopener noreferrer"
            className="film-card"
            onClick={(e) => onItemClick(e, item)}
          >
            {label && <p data-film-label="" className="cr-label">{label}</p>}
            {title && <h3 data-film-title="" className="film-title">{title}</h3>}
            <span
              data-film-frame={item.image_url ? 'picture' : 'empty'}
              className="film-frame"
              style={item.image_url ? undefined : { backgroundColor: surface.background, boxShadow: `inset 0 0 0 1px ${surface.borderColor}` }}
            >
              {item.image_url ? (
                <>
                  <ThumbnailImage
                    src={item.image_url}
                    alt={item.label}
                    // MEDIA.PHOTO.1: the content column's full width, cropped to the frame's shape.
                    cssWidth={370}
                    sizes={{ column: 1, insetPx: 32 }}
                    aspect={CREDITS.frameAspect}
                  />
                  <span aria-hidden="true" className="film-veil" />
                  <span aria-hidden="true" data-film-ring="" className="film-ring">
                    <Play size={20} fill="currentColor" strokeWidth={0} />
                  </span>
                </>
              ) : (
                <ImageIcon aria-hidden="true" className="h-8 w-8 opacity-40" />
              )}
              {item.is_adult && (
                <span className="absolute top-2 right-2 bg-red-500/90 text-white px-2 py-1 rounded text-xs font-semibold flex items-center gap-1">
                  <ShieldAlert className="h-3 w-3" />
                  {t('blockItem.adultBadge')}
                </span>
              )}
            </span>
            {line && <p data-film-caption="" className="cr-label film-caption">{line}</p>}
          </a>
        );
      })}
    </div>
  );
}
