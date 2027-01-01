// ProductCardsBlock — a shoppable gallery of products. Same Full / Filmstrip /
// Grid layouts as the Gallery block (settings in block.title JSON), but every
// tile is a real <a> to the product's store URL and shows its title plus an
// optional price / badge / Buy button (gated by the showPrice / showBuy config
// toggles). Legacy stacked/split configs fall back to Grid.
// SHOWCASE.LOOK.1 — a fourth layout, Mosaic (Pro): one wide tile, then pairs,
// the caption over the picture. A plan without it has already had it removed
// (gateBlocksForVisitor, and the editor's own preview blocks): it draws as Grid.
// STOREFRONT.LOOK.1 — under the Storefront theme the Grid layout is shop cards:
// the square picture on top, the name on one line, the price under it.

import { useEffect, useRef } from 'react';
import { ArrowUpRight, ShoppingBag, ShieldAlert } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';
import { formatPrice } from '@/lib/money';
import { translateContent } from '@/lib/content-i18n';
import { triggerHaptic } from '@/hooks/useHapticFeedback';
import type { BlockItem, ThemedBlockProps } from './types';
import { cardSurface, isFullBleedTheme } from '@/lib/surface';
import { animationClass, resolveAnimation } from '@/lib/animations';
import { gatedHref, isGated } from '@/lib/adult-gate';
import { glidePxPerSec } from '@/lib/glide';
import { ResponsiveImg } from '@/components/ResponsiveImg';
import { fittedTextLook, resolvePictureFit, type PictureFit } from '@/lib/picture-fit';
import { scaleBox, stageClausePx } from '@/lib/media-url';
import { DEFAULT_STAGE_PX } from '@/hooks/useResponsiveSrc';
import { coerceLegibleText } from '@/lib/contrast';
import { useLookTheme } from '@/components/sheet-look';
import { MOSAIC, mosaicAspect, mosaicShapes, productLayoutOf, type MosaicShape } from '@/lib/showcase';

// MEDIA.PHOTO.1: the box a product tile paints into, per layout, at the 402px
// reference phone (370px content column). Centred object-cover → the rendition
// is cropped server-side to exactly the tile.
// IMG.FIT.2: also the ONE aspect table for the picture fitter — the editor's
// framing sheet opens at productTileAspect(layout), so a window framed there is
// the shape it paints into here.
const TILE_IMG = {
  filmstrip: { cssWidth: 266, sizes: { column: 0.72, insetPx: 32 }, aspect: 1 },
  full: { cssWidth: 370, sizes: { column: 1, insetPx: 32 }, aspect: 3 / 4 },
  grid: { cssWidth: 179, sizes: { column: 0.5, insetPx: 44 }, aspect: 1 },
  // SHOWCASE.LOOK.1: the mosaic's pair tile (the shape its framing sheet opens at).
  mosaic: { cssWidth: 186, sizes: { column: 0.5, insetPx: 30 }, aspect: mosaicAspect('half') },
} as const;
// The mosaic's wide tile: the block's whole width.
const MOSAIC_WIDE_IMG = { cssWidth: 378, sizes: { column: 1, insetPx: 24 }, aspect: mosaicAspect('wide') } as const;

export type ProductLayout = keyof typeof TILE_IMG;

/** IMG.FIT.2 — the aspect (width / height) of a product tile in `layout`. */
export const productTileAspect = (layout: ProductLayout): number => TILE_IMG[layout].aspect;

interface ProductConfig {
  layout: ProductLayout;
  autoScroll: boolean;
  speedMs: number;
  showPrice: boolean;
  showBuy: boolean;
}

function parseConfig(title: string | null | undefined): ProductConfig {
  const cfg: ProductConfig = { layout: 'grid', autoScroll: true, speedMs: 7000, showPrice: true, showBuy: true };
  try {
    const parsed = JSON.parse(title || '');
    if (parsed && typeof parsed === 'object') {
      cfg.layout = productLayoutOf(title);
      if (parsed.autoScroll === false) cfg.autoScroll = false;
      cfg.speedMs = parsed.speed === 'fast' ? 3000 : parsed.speed === 'medium' ? 5000 : 7000;
      if (parsed.showPrice === false) cfg.showPrice = false;
      if (parsed.showBuy === false) cfg.showBuy = false;
    }
  } catch { /* legacy/plain title => grid defaults */ }
  return cfg;
}

export function ProductCardsBlock({ block, onOutboundClick, theme, editMode }: ThemedBlockProps) {
  const { t } = useLanguage();
  const tc = (text: string | null | undefined) => translateContent(text, t);
  const cfg = parseConfig(block.title);
  const count = block.items.length;
  const lookTheme = useLookTheme();

  const stripRef = useRef<HTMLDivElement>(null);
  const pausedUntil = useRef(0);
  const pause = () => { pausedUntil.current = Date.now() + 8000; };

  // Filmstrip seamless auto-scroll — the same glide as GalleryBlock and
  // CarouselBlock, at the same shared scale (TL.MOTION.1; see lib/glide).
  const loop = cfg.layout === 'filmstrip' && cfg.autoScroll && count >= 2;
  const stripItems = loop ? [...block.items, ...block.items] : block.items;
  useEffect(() => {
    if (!loop) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = stripRef.current;
    if (!el) return;
    let raf = 0;
    let last = performance.now();
    // TL.MOTION.1 — accumulate the position in a float. Re-reading `scrollLeft`
    // every frame (what this loop used to do) quantises the glide, because that
    // property rounds to an integer on write: every tier collapsed to a flat
    // 1px/frame and the speed chips did nothing. See lib/glide.
    let pos = el.scrollLeft;
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (el.scrollWidth > 0 && Date.now() >= pausedUntil.current) {
        const oneCopy = el.scrollWidth / 2;
        // 0.72 = the `w-[72%]` tile below.
        pos += glidePxPerSec(el.clientWidth, 0.72, cfg.speedMs) * dt;
        if (oneCopy > 0 && pos >= oneCopy) pos -= oneCopy;
        el.scrollLeft = pos;
      } else {
        // Paused (a touch parks the glide for 8s): the visitor is driving, so
        // take their position rather than snapping back to ours when time is up.
        pos = el.scrollLeft;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [loop, cfg.speedMs]);

  if (count === 0) return null;

  const textColor = theme.typography.text_color;
  const fill = theme.buttons.fill_color;
  const fullBleed = isFullBleedTheme(theme);
  // TPL.5 TASK 2: the tile surface + frame carry the layout color from the shared
  // derivation (was fill_color @ 8% alpha — invisible). Photos still cover it when
  // present; the frame keeps the layout color visible even on image tiles.
  const surface = cardSurface(theme);
  // ANIM.2: the Buy pill is a button surface — it follows the page-level
  // animation (no per-item override on this surface) via the same lb-anim-*
  // class contract LinkButton uses; inert under prefers-reduced-motion.
  const buyAnimClass = animationClass(resolveAnimation(theme.buttons.animation, undefined));

  const handleClick = (e: React.MouseEvent, item: BlockItem) => {
    // ADULT.2c: report the EFFECTIVE gate, not the stored flag, so a
    // domain-matched item raises the same modal every other surface uses.
    const ok = onOutboundClick(block.type, block.id, item.id, item.url, isGated(item, editMode));
    if (!ok) e.preventDefault();
  };

  const discountPct = (price: number, compareAt: number) => Math.round(((compareAt - price) / compareAt) * 100);

  // One product tile — used by every layout. `rounded` controls the corner.
  const Tile = ({ item, rounded = 'rounded-xl' }: { item: BlockItem; rounded?: string }) => {
    const onSale = !!(cfg.showPrice && item.compare_at_price && item.price && item.compare_at_price > item.price);
    const tileBox = TILE_IMG[cfg.layout];
    // IMG.FIT.2: how the picture sits in the tile, through the shared fitter.
    // No picture keys → cover, i.e. today's <img> below, untouched.
    const picture: PictureFit = item.image_url && item.style_json != null
      ? resolvePictureFit(item.style_json, tileBox.aspect)
      : { mode: 'cover' };
    const tileProps = {
      href: gatedHref(item.url, item.is_adult, editMode),
      target: '_blank',
      rel: 'noopener noreferrer',
      onClick: (e: React.MouseEvent) => handleClick(e, item),
      onTouchStart: () => triggerHaptic('light'),
      className: `group relative block h-full w-full overflow-hidden ${rounded}`,
      style: {
        backgroundColor: surface.background,
        border: `1px solid ${surface.borderColor}`,
        ...(fullBleed ? { backdropFilter: 'blur(12px)' } : {}),
      },
    };
    const hasText = !!(item.label || (cfg.showPrice && item.price) || (cfg.showBuy && item.cta_label));

    // IMG.FIT.2 Fit: the whole picture (contain, no server crop — it would cut
    // a logo) on the stored background, the label / price / Buy block BELOW it
    // (IMG.FIT.3: on that background when one is stored, else in the tile's
    // own text colour on its own surface). The tile's outer box is the Fill tile's,
    // so rows and the filmstrip keep their rhythm; the chips stay on the picture.
    if (picture.mode === 'fit' && item.image_url) {
      const ink = fullBleed ? '#ffffff' : textColor;
      // IMG.FIT.3: with a stored background the text block takes it too (one
      // tile), in the tile's text colour if it reads there, else dark or light;
      // the Buy pill keeps its own fill. None stored: the tile's own, as before.
      const fitted = fittedTextLook(picture, ink);
      return (
        <a {...tileProps}>
          <div className="absolute inset-0 flex flex-col">
            <div
              data-product-picture="fit"
              className="relative min-h-0 flex-1 overflow-hidden"
              style={picture.bg ? { background: picture.bg } : undefined}
            >
              <ResponsiveImg
                src={item.image_url}
                alt={item.label || ''}
                className="absolute inset-0 h-full w-full object-contain"
                loading="lazy"
                cssWidth={tileBox.cssWidth}
                sizes={tileBox.sizes}
              />
              {item.badge && (
                <span
                  className="absolute top-2 left-2 z-[1] text-[10px] font-bold px-2 py-0.5 rounded"
                  style={{ backgroundColor: '#C9A55C', color: '#0e0c09' }}
                >
                  {tc(item.badge)}
                </span>
              )}
              {onSale && (
                <span className="absolute top-2 right-2 z-[1] text-[10px] font-bold px-2 py-0.5 rounded bg-red-500 text-white">
                  -{discountPct(item.price!, item.compare_at_price!)}%
                </span>
              )}
              {item.is_adult && (
                <span className="absolute bottom-2 right-2 z-[2] bg-red-500/90 text-white px-1.5 py-0.5 rounded text-[10px] font-semibold flex items-center gap-0.5">
                  <ShieldAlert className="h-3 w-3" /> {t('blockItem.adultBadge')}
                </span>
              )}
            </div>
            {hasText && (
              <div
                data-product-text
                className="flex-shrink-0 px-3 pb-2.5 pt-2"
                style={fitted ? { background: fitted.background, color: fitted.color } : { color: ink }}
              >
                {item.label && <p className="two-lines text-sm font-semibold">{tc(item.label)}</p>}
                {cfg.showPrice && item.price != null && (
                  <p className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-sm font-bold">{formatPrice(item.price, item.currency || 'USD')}</span>
                    {onSale && (
                      <span className="text-xs line-through opacity-60">
                        {formatPrice(item.compare_at_price!, item.currency || 'USD')}
                      </span>
                    )}
                  </p>
                )}
                {cfg.showBuy && item.cta_label && (
                  <span
                    className={`inline-block mt-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full ${buyAnimClass}`.trim()}
                    style={{ backgroundColor: fill, color: theme.buttons.text_color }}
                  >
                    {tc(item.cta_label)}
                  </span>
                )}
              </div>
            )}
          </div>
        </a>
      );
    }

    return (
      <a {...tileProps}>
        {item.image_url && picture.mode === 'crop' ? (
          // IMG.FIT.2 crop: GalleryPhoto's paint, as on link cards — the
          // resolved rectangle over the whole image, renditions `zoom` tile
          // widths wide and aspect-preserving (no server crop).
          <ResponsiveImg
            src={item.image_url}
            alt={item.label || ''}
            className="absolute object-cover"
            loading="lazy"
            cssWidth={stageClausePx(scaleBox(tileBox.sizes, picture.zoom), DEFAULT_STAGE_PX)}
            sizes={scaleBox(tileBox.sizes, picture.zoom)}
            style={picture.style}
          />
        ) : item.image_url ? (
          <ResponsiveImg
            src={item.image_url}
            alt={item.label || ''}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
            loading="lazy"
            {...tileBox}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <ShoppingBag className="h-8 w-8 opacity-40" style={{ color: fullBleed ? '#ffffff' : textColor }} />
          </div>
        )}

        {item.badge && (
          <span
            className="absolute top-2 left-2 z-[1] text-[10px] font-bold px-2 py-0.5 rounded"
            style={{ backgroundColor: '#C9A55C', color: '#0e0c09' }}
          >
            {tc(item.badge)}
          </span>
        )}
        {onSale && (
          <span className="absolute top-2 right-2 z-[1] text-[10px] font-bold px-2 py-0.5 rounded bg-red-500 text-white">
            -{discountPct(item.price!, item.compare_at_price!)}%
          </span>
        )}
        {item.is_adult && (
          <span className="absolute bottom-2 right-2 z-[2] bg-red-500/90 text-white px-1.5 py-0.5 rounded text-[10px] font-semibold flex items-center gap-0.5">
            <ShieldAlert className="h-3 w-3" /> {t('blockItem.adultBadge')}
          </span>
        )}

        {(item.label || (cfg.showPrice && item.price) || (cfg.showBuy && item.cta_label)) && (
          <div className="absolute inset-x-0 bottom-0 z-[1] px-3 pb-2.5 pt-8 bg-gradient-to-t from-black/80 to-transparent">
            {item.label && <p className="two-lines text-sm font-semibold text-white">{tc(item.label)}</p>}
            {cfg.showPrice && item.price != null && (
              <p className="flex items-center gap-1.5 mt-0.5">
                <span className="text-sm font-bold text-white">{formatPrice(item.price, item.currency || 'USD')}</span>
                {onSale && (
                  <span className="text-xs line-through text-white/60">
                    {formatPrice(item.compare_at_price!, item.currency || 'USD')}
                  </span>
                )}
              </p>
            )}
            {cfg.showBuy && item.cta_label && (
              <span
                className={`inline-block mt-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full ${buyAnimClass}`.trim()}
                style={{ backgroundColor: fill, color: theme.buttons.text_color }}
              >
                {tc(item.cta_label)}
              </span>
            )}
          </div>
        )}
      </a>
    );
  };

  // SHOWCASE.LOOK.1 — Mosaic: the first product wide, the rest in pairs, a last
  // one alone wide. The caption sits over the picture on a dark fade, in light
  // text whatever the page colour; a product with no picture sits on a surface a
  // little off the page colour, its caption in the page's text colour. Price,
  // sale price and the 18+ gate follow the block's settings; no Buy label.
  if (cfg.layout === 'mosaic') {
    const shapes = mosaicShapes(count);
    const ink = fullBleed ? '#ffffff' : textColor;
    const MosaicTile = ({ item, shape }: { item: BlockItem; shape: MosaicShape }) => {
      const box = shape === 'wide' ? MOSAIC_WIDE_IMG : TILE_IMG.mosaic;
      const onSale = !!(cfg.showPrice && item.compare_at_price && item.price && item.compare_at_price > item.price);
      // The creator's own framing, re-shaped for this tile; Fit has no place under a caption, so it fills.
      const picture: PictureFit = item.image_url && item.style_json != null ? resolvePictureFit(item.style_json, box.aspect) : { mode: 'cover' };
      return (
        <a
          href={gatedHref(item.url, item.is_adult, editMode)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => handleClick(e, item)}
          onTouchStart={() => triggerHaptic('light')}
          data-mosaic-tile={shape}
          data-mosaic-picture={item.image_url ? 'yes' : 'no'}
          className="mosaic-tile"
          style={{ aspectRatio: `${MOSAIC[shape].width} / ${MOSAIC[shape].height}` }}
        >
          {item.image_url && (picture.mode === 'crop' ? (
            <ResponsiveImg
              src={item.image_url}
              alt=""
              className="absolute object-cover"
              loading="lazy"
              cssWidth={stageClausePx(scaleBox(box.sizes, picture.zoom), DEFAULT_STAGE_PX)}
              sizes={scaleBox(box.sizes, picture.zoom)}
              style={picture.style}
            />
          ) : (
            <ResponsiveImg src={item.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" {...box} />
          ))}
          {item.image_url && <span aria-hidden="true" className="mosaic-shade" />}
          <span className="mosaic-cap">
            {shape === 'wide' && item.badge && <small data-mosaic-label="">{tc(item.badge)}</small>}
            {item.label && <b data-mosaic-name="">{tc(item.label)}</b>}
            {cfg.showPrice && item.price != null && (
              <span data-mosaic-price="">
                {formatPrice(item.price, item.currency || 'USD')}
                {onSale && <s>{formatPrice(item.compare_at_price!, item.currency || 'USD')}</s>}
              </span>
            )}
          </span>
          {item.is_adult && (
            <span className="mosaic-adult"><ShieldAlert className="h-3 w-3" /> {t('blockItem.adultBadge')}</span>
          )}
          {shape === 'wide' && (
            <span aria-hidden="true" data-mosaic-go="" className="mosaic-go"><ArrowUpRight size={18} strokeWidth={2} /></span>
          )}
        </a>
      );
    };
    return (
      <div
        data-product-mosaic=""
        className="mosaic"
        style={{ '--mosaic-ink': ink, '--mosaic-btn': fill, '--mosaic-on-btn': coerceLegibleText(theme.buttons.text_color, fill) } as React.CSSProperties}
      >
        {block.items.map((item, i) => <MosaicTile key={item.id} item={item} shape={shapes[i]} />)}
      </div>
    );
  }

  if (cfg.layout === 'filmstrip') {
    return (
      <div
        ref={stripRef}
        onPointerDown={pause}
        onTouchStart={pause}
        className={`flex overflow-x-auto pb-1 ${loop ? '' : 'gap-3 snap-x snap-mandatory'}`}
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {stripItems.map((item, i) => (
          <div
            key={`${item.id}-${i}`}
            className={`relative flex-shrink-0 w-[72%] ${loop ? 'mr-3' : 'snap-center snap-always'}`}
            style={{ aspectRatio: '1 / 1' }}
          >
            <Tile item={item} />
          </div>
        ))}
      </div>
    );
  }

  if (cfg.layout === 'full') {
    // Full-width product cards, one per row (3/4 cover).
    return (
      <div className="space-y-3">
        {block.items.map((item) => (
          <div key={item.id} className="relative w-full" style={{ aspectRatio: '3 / 4' }}>
            <Tile item={item} rounded="rounded-2xl" />
          </div>
        ))}
      </div>
    );
  }

  // STOREFRONT.LOOK.1 — shop cards (the Storefront theme's Grid): two across,
  // a card a little off the page colour with a 1px line. Sale price, badge and
  // the 18+ gate follow the block's settings; the Buy label is not drawn.
  if (lookTheme === 'mostrador') {
    const ink = fullBleed ? '#ffffff' : textColor;
    return (
      <div data-shop-cards="" className="shop-cards" style={{ color: ink }}>
        {block.items.map((item) => {
          const onSale = !!(cfg.showPrice && item.compare_at_price && item.price && item.compare_at_price > item.price);
          const picture: PictureFit = item.image_url && item.style_json != null ? resolvePictureFit(item.style_json, 1) : { mode: 'cover' };
          return (
            <a
              key={item.id}
              href={gatedHref(item.url, item.is_adult, editMode)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => handleClick(e, item)}
              onTouchStart={() => triggerHaptic('light')}
              data-shop-card=""
              className="shop-card"
            >
              <span className="shop-card-picture" style={picture.mode === 'fit' && picture.bg ? { background: picture.bg } : undefined}>
                {item.image_url && picture.mode === 'crop' ? (
                  <ResponsiveImg
                    src={item.image_url}
                    alt=""
                    className="absolute object-cover"
                    loading="lazy"
                    cssWidth={stageClausePx(scaleBox(TILE_IMG.grid.sizes, picture.zoom), DEFAULT_STAGE_PX)}
                    sizes={scaleBox(TILE_IMG.grid.sizes, picture.zoom)}
                    style={picture.style}
                  />
                ) : item.image_url && picture.mode === 'fit' ? (
                  <ResponsiveImg src={item.image_url} alt="" className="absolute inset-0 h-full w-full object-contain" loading="lazy" cssWidth={TILE_IMG.grid.cssWidth} sizes={TILE_IMG.grid.sizes} />
                ) : item.image_url ? (
                  <ResponsiveImg src={item.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" {...TILE_IMG.grid} />
                ) : (
                  <ShoppingBag aria-hidden="true" className="h-8 w-8 opacity-40" />
                )}
                {item.badge && <span data-shop-badge="" className="shop-card-badge">{tc(item.badge)}</span>}
                {onSale && <span className="shop-card-sale">-{discountPct(item.price!, item.compare_at_price!)}%</span>}
                {item.is_adult && <span className="shop-card-adult"><ShieldAlert className="h-3 w-3" /> {t('blockItem.adultBadge')}</span>}
              </span>
              {item.label && <b data-shop-name="">{tc(item.label)}</b>}
              {cfg.showPrice && item.price != null && (
                <em data-shop-price="">
                  {formatPrice(item.price, item.currency || 'USD')}
                  {onSale && <s>{formatPrice(item.compare_at_price!, item.currency || 'USD')}</s>}
                </em>
              )}
            </a>
          );
        })}
      </div>
    );
  }

  // Grid (default) — 2-column square tiles.
  return (
    <div className="grid grid-cols-2 gap-3">
      {block.items.map((item) => (
        <div key={item.id} className="relative" style={{ aspectRatio: '1 / 1' }}>
          <Tile item={item} />
        </div>
      ))}
    </div>
  );
}
