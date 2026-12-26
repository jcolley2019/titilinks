// NAME.MOVE.1 — the moved name (Pro): the display name placed on the photo.
//
// Rendered by EditableProfileView in place of the default name when
// look.options.namePlacement is 'photo': inside [data-name-scrim] on the public
// page and the Visitor toggle, inside NameHandleCard on the edit canvas. The
// name still lives in the content panel, so it travels with the page; nothing
// is pinned to the photo.
//
// LOADED ON DEMAND. EditableProfileView is in the visitor entry and a moved
// name is rare, so this module is a chunk of its own (React.lazy): a page
// without a moved name never downloads it. While it loads the caller keeps the
// name's normal spot occupied, so nothing under it shifts.
//
// HOW IT IS PLACED — CSS only, no measuring, no resize or scroll listener.
// The name's normal spot is kept by an invisible stand-in of the Normal name
// (same face, size and line box as the public <h1>), so the @handle and the
// icon row under it cannot move. That stand-in sizes a frame; the real <h1> is
// absolutely placed in the frame. With `y` (0-100) the share of its travel:
//
//   top:       calc(limit * y/100 + (100 - y)%)
//   transform: translateY((y - 100)%)
//
// `limit` is the upper limit as an offset from the frame's top (negative: it is
// above): topClear + aboveHeroEnd - the hero box's height, every term measured
// from the hero box's LAYOUT slot. At y = 0 the name's bottom sits on the
// stand-in's bottom; at y = 100 its top sits on the limit.
//
// SIZES. Normal is the page's name size and wraps as the default name does.
// Large is 1.5 x that and wraps the same way, shrunk until its longest word
// fits the box. Poster is one word per line (more than three words are balanced
// into three lines), sized so its longest line fills the box, capped at 24% of
// the box width and at what the travel height allows. The one measurement is a
// canvas text measurement of the width per 1 px of font size, taken again once
// the face has loaded.
//
// POSTER.LOOK.1. `caps` (lettering 'caps') draws the name in capitals and
// measures it that way. In the Poster theme (`theme` 'cartel') a Poster name
// may be bigger (CARTEL_MAX of the box width, the other two limits unchanged),
// and a name in capitals has no tails, so its lines sit closer — unless a line
// under the first carries an accent, which needs the room. Without those two
// props every size here is what it was.
//
// TICKET.LOOK.1. In the Ticket theme (`theme` 'pase') a Poster name is a
// smaller block: at most PASE_MAX of the box width (47 px on a 390 page), and
// in capitals its lines are 0.94 apart with no room for tails under the last.
//
// LEGIBILITY. The default name gets the legibility shadow when the band of the
// photo behind the default spot is light. A moved name asks the same question
// of the photo WHERE IT SITS (nameSpotRect), on the edit canvas too. The photo
// is loaded once per picture; moving the name only re-reads the sample. The
// spot is worked out from the hero box's layout height and the name's own,
// never from where either is painted.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { loadHeroSample, meanLuminance, nameSpotRect, needsNameScrim } from '@/lib/hero-luminance';

export type NameSide = 'left' | 'center' | 'right';

/** The numbers EditableProfileView owns (its header constants block). */
export interface NameGeometry {
  /** px from the hero slot's top to the name's upper limit. */
  topClear: number;
  /** px from the default name's top down to the hero slot's bottom edge. */
  aboveHeroEnd: number;
  /** The hero box: 50% of the viewport height + `heroExtra` px, at most `heroMax` px. */
  heroExtra: number;
  heroMax: number;
  /** Edit canvas: the camera / pencil column in the hero slot — its top and
   *  bottom (px down the slot) and how far it reaches into the name's box (px). */
  camera: readonly [top: number, bottom: number, reach: number];
}

/** The name's face at the size it is measured at (the name is always bold). */
const nameFace = (font: string) => `700 100px ${font}`;
/** Head-room over the measured width, so a rounded-up glyph never overflows. */
const FIT_MARGIN = 1.02;
const LARGE_FACTOR = 1.5;
const LARGE_LINE = 1.3;
const POSTER_LINE = 0.95;
/** Room under a Poster's last line, in em: at a 0.95 line height the letters'
 *  tails (g, y) would otherwise hang out of the name's box, onto the @handle. */
const POSTER_FOOT = 0.2;
const POSTER_MAX = '24cqw';
const CARTEL_MAX = '40cqw';
const CAPS_LINE = 0.78;
const CAPS_FOOT = 0.09;
const PASE_MAX = '13.13cqw';
const PASE_LINE = 0.94;

/** Poster lines: one word per line; more than three words are balanced into
 *  three lines (the split whose longest line is shortest). */
export function posterLines(text: string): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length <= 3) return words;
  let best = words;
  let bestLength = Infinity;
  for (let i = 1; i < words.length - 1; i++) {
    for (let j = i + 1; j < words.length; j++) {
      const lines = [words.slice(0, i), words.slice(i, j), words.slice(j)].map((w) => w.join(' '));
      const length = Math.max(...lines.map((l) => l.length));
      if (length < bestLength) { best = lines; bestLength = length; }
    }
  }
  return best;
}

/** The widest of `texts` (newline-joined), per 1 px of font size, in the name's
 *  face. Null when there is nothing to measure. */
function useWidthRatio(texts: string, font: string): number | null {
  const [faceLoaded, setFaceLoaded] = useState(0);
  useEffect(() => {
    if (!texts || !document.fonts) return;
    let live = true;
    const measureAgain = () => { if (live) setFaceLoaded((n) => n + 1); };
    document.fonts.load(nameFace(font), texts).then(measureAgain, () => {});
    // An uploaded font's @font-face can be registered after this load() found
    // nothing to load (the editor adds it when a font picker opens).
    document.fonts.addEventListener?.('loadingdone', measureAgain);
    return () => { live = false; document.fonts.removeEventListener?.('loadingdone', measureAgain); };
  }, [texts, font]);
  return useMemo(() => {
    const ctx = texts ? document.createElement('canvas').getContext('2d') : null;
    if (!ctx) return null;
    ctx.font = nameFace(font);
    return Math.max(...texts.split('\n').map((t) => ctx.measureText(t).width)) / 100 || null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texts, font, faceLoaded]);
}

export interface MovedNameProps {
  text: string;
  /** The name's CSS font family (FONTS.MENU.1), as the default name has it. The
   *  stand-in is not an h1, so both name it themselves. */
  font: string;
  /** look.options.nameY: '0' (lowest) to '100' (highest). */
  y: string;
  /** look.options.nameScale. 'large' and 'poster' are built; anything else is the normal size. */
  scale: string;
  side: NameSide;
  /** The Normal name size, px. */
  nameSize: number;
  geo: NameGeometry;
  /** Colour and the creator's text effect (EditableProfileView's getNameFx:
   *  none is `textShadow: 'none'`). No layout properties. */
  textStyle: CSSProperties;
  /** The default name's legibility shadow, used where the photo behind the
   *  name is light — unless `textStyle` carries a text effect: that choice stands. */
  shadow: string;
  /** The photo the hero box shows ('' = not known yet), and the part of it the
   *  box shows when a framed window is stored. */
  photo: string;
  crop: { x: number; y: number; w: number; h: number } | null;
  /** The hero box (its layout height places the name's spot on the sample). */
  heroBox: RefObject<HTMLElement>;
  /** Edit canvas: what holds the default spot (the type-in-place input, shown
   *  here hidden). The frame is then laid over it instead of standing in the
   *  flow, and it is cut out of the camera column's rectangle. */
  hold?: ReactNode;
  /** Edit canvas: a tap on the letters. */
  onTap?: () => void;
  /** POSTER.LOOK.1 — look.options.lettering 'caps': the name in capitals. */
  caps?: boolean;
  /** POSTER.LOOK.1 — the page's premium theme; 'cartel' lifts the Poster cap. */
  theme?: string | null;
}

export default function MovedName({ text, font, y: storedY, scale, side, nameSize, geo, textStyle, shadow, photo, crop, heroBox, hold, onTap, caps, theme }: MovedNameProps) {
  const y = Number(storedY) || 0;
  const heroHeight = `min(calc(var(--pv-vh, 1dvh) * 50 + ${geo.heroExtra}px), ${geo.heroMax}px)`;
  const limit = `calc(${geo.topClear + geo.aboveHeroEnd}px + env(safe-area-inset-top, 0px) - ${heroHeight})`;

  const lines = scale === 'poster' ? posterLines(text) : null;
  // A Poster line never wraps; Large wraps between words, so only its longest word must fit.
  // (Capitals are measured as they are drawn.)
  const measured = lines ? lines.join('\n') : scale === 'large' ? text.trim().split(/\s+/).join('\n') : '';
  const ratio = useWidthRatio(caps ? measured.toUpperCase() : measured, font);
  const fit = ratio ? `calc(100cqw / ${(ratio * FIT_MARGIN).toFixed(4)})` : null;
  const posterMax = theme === 'cartel' ? CARTEL_MAX : theme === 'pase' ? PASE_MAX : POSTER_MAX;
  const tight = theme === 'cartel' && !!caps && !!lines && !lines.slice(1).some((line) => /[^\x00-\x7f]/.test(line));
  const ticket = theme === 'pase' && !!caps && !!lines;
  const posterLine = tight ? CAPS_LINE : ticket ? PASE_LINE : POSTER_LINE;
  const posterFoot = tight ? CAPS_FOOT : ticket ? 0 : POSTER_FOOT;
  const size: CSSProperties = lines
    ? {
        fontSize: `min(${fit ?? posterMax}, ${posterMax}, calc((${nameSize * 1.5}px - ${limit}) / ${(lines.length * posterLine + posterFoot).toFixed(2)}))`,
        lineHeight: posterLine,
        paddingBottom: `${posterFoot}em`,
        whiteSpace: 'nowrap',
      }
    : scale === 'large'
      ? { fontSize: fit ? `min(${nameSize * LARGE_FACTOR}px, ${fit})` : nameSize * LARGE_FACTOR, lineHeight: LARGE_LINE, ['textWrap' as string]: 'balance' }
      : { fontSize: nameSize };

  // Legibility: the photo's sample (once per picture), then the spot under the name.
  const nameRef = useRef<HTMLHeadingElement>(null);
  const [sample, setSample] = useState<CanvasRenderingContext2D | null>(null);
  const cropKey = crop ? `${crop.x},${crop.y},${crop.w},${crop.h}` : '';
  // An Effects shadow or outline is the creator's choice: nothing to judge then.
  const wanted = !!photo && textStyle.textShadow === 'none' && !textStyle.WebkitTextStroke;
  useEffect(() => {
    setSample(null);
    if (!wanted) return;
    let live = true;
    loadHeroSample(photo, crop).then((ctx) => { if (live) setSample(ctx); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, photo, cropKey]);
  const [spotIsLight, setSpotIsLight] = useState(false);
  useEffect(() => {
    const name = nameRef.current;
    const boxHeight = heroBox.current?.offsetHeight;
    if (!sample || !name || !boxHeight) { setSpotIsLight(false); return; }
    // The name's top, px down the hero slot: the limit at y = 100, and at y = 0
    // its bottom on the default spot's bottom (the frame the stand-in sizes).
    const top = geo.topClear + (1 - y / 100)
      * (boxHeight - geo.aboveHeroEnd - geo.topClear + (name.parentElement?.offsetHeight ?? 0) - name.offsetHeight);
    try {
      const spot = nameSpotRect(sample.canvas.width, sample.canvas.height, top / boxHeight, (top + name.offsetHeight) / boxHeight, side);
      setSpotIsLight(needsNameScrim(meanLuminance(sample.getImageData(spot.x, spot.y, spot.width, spot.height).data)));
    } catch {
      setSpotIsLight(false); // a tainted canvas: keep the default, no shadow
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sample, y, scale, side, text, nameSize, ratio]);

  // Edit canvas only. The camera / pencil column lives in the hero box, which
  // the content panel (and so the name) paints over. So that its buttons stay
  // in view and clickable, the frame is cut out of the column's rectangle as it
  // stands at rest; only the letters take a tap.
  const slotY = (down: number) => `calc(${down + geo.aboveHeroEnd}px - ${heroHeight})`;
  const [cameraTop, cameraBottom, cameraReach] = geo.camera;
  const out = 'calc(100% + 99px)';
  const cut = `calc(100% - ${cameraReach}px)`;
  const clip = `polygon(-99px -999px, ${out} -999px, ${out} ${slotY(cameraTop)}, ${cut} ${slotY(cameraTop)}, ${cut} ${slotY(cameraBottom)}, ${out} ${slotY(cameraBottom)}, ${out} ${out}, -99px ${out})`;

  const frame = (
    <div
      style={{
        position: hold ? 'absolute' : 'relative',
        inset: hold ? '0 0 auto' : undefined,
        alignSelf: 'stretch',
        containerType: 'inline-size',
        ...(hold ? { clipPath: clip, pointerEvents: 'none' } : {}),
      }}
    >
      <div aria-hidden="true" className="font-bold" style={{ visibility: 'hidden', fontFamily: font, fontSize: nameSize, ...(caps ? { textTransform: 'uppercase' } : {}) }}>
        {text}
      </div>
      <h1
        ref={nameRef}
        data-name-moved=""
        className="font-bold mb-0"
        onClick={onTap}
        style={{
          fontFamily: font,
          ...textStyle,
          ...(spotIsLight && wanted ? { textShadow: shadow } : {}),
          position: 'absolute',
          top: `calc(${limit} * ${y / 100} + ${100 - y}%)`,
          transform: `translate(${side === 'center' ? '-50%' : '0'}, ${y - 100}%)`,
          ...(side === 'right' ? { right: 0 } : { left: side === 'center' ? '50%' : 0 }),
          width: 'max-content',
          maxWidth: '100%',
          margin: 0,
          textAlign: side,
          ...(hold ? { pointerEvents: 'auto' } : {}),
          ...(onTap ? { cursor: 'pointer' } : {}),
          ...(caps ? { textTransform: 'uppercase' } : {}),
          ...size,
        }}
      >
        {lines ? lines.map((line, i) => <span key={i} style={{ display: 'block' }}>{line}</span>) : text}
      </h1>
    </div>
  );
  return hold
    ? (
      <div style={{ position: 'relative', alignSelf: 'stretch' }}>
        {/* The input only holds the default spot here: hidden, out of the tab order. */}
        <div aria-hidden="true" style={{ visibility: 'hidden', display: 'flex', flexDirection: 'column' }}>{hold}</div>
        {frame}
      </div>
    )
    : frame;
}
