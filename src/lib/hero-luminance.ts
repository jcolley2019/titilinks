// TL.POLISH.1a — hero name legibility.
//
// The public page paints the display name and handle in white with NO text
// shadow by design (dark photo heroes read cleanly and a shadow would muddy
// them). A LIGHT hero — a white logo, a pale product shot — makes that same
// white text vanish (the /mecivietnam specimen, AUDIT_rev6 §8.2). The fix is
// conditional: sample the band of the hero the name actually sits over and
// switch a legibility scrim on only when that band is light.
//
// Pure maths lives here so it can be unit-tested without a browser
// (scripts/hero-luminance.test.mjs); loadHeroSample (and sampleHeroBand over
// it) is the one DOM-touching entry point and never throws — any failure (CORS taint, decode error,
// no document) resolves to null and the caller keeps the default (no scrim).

/**
 * Mean relative luminance (0..1) over RGBA pixel data:
 * (0.2126 R + 0.7152 G + 0.0722 B) / 255, averaged per pixel. Alpha is
 * ignored — a transparent hero is composited onto the page background by the
 * browser, not by us, so the opaque assumption is the honest one here.
 */
export function meanLuminance(rgba: Uint8ClampedArray): number {
  const n = Math.floor(rgba.length / 4);
  if (n === 0) return 0;
  let sum = 0;
  for (let i = 0; i < n * 4; i += 4) {
    sum += 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
  }
  return sum / 255 / n;
}

/** True when the sampled band is light enough that white text needs a scrim. */
export function needsNameScrim(lum: number, threshold = 0.55): boolean {
  return lum > threshold;
}

// The band the name rides over: bottom 35% of the hero, middle 60% of its
// width (the name is centered and HEADER_OFFSET_Y lifts it into the lower
// part of the image). Sampled at 32 px wide — enough for a mean, cheap enough
// to run on every public page load.
const SAMPLE_WIDTH = 32;
const BAND_TOP_FRACTION = 0.65;
const BAND_LEFT_FRACTION = 0.2;
const BAND_WIDTH_FRACTION = 0.6;

/** A rectangle in whole pixels. */
export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The name band of a w × h sample: its bottom 35%, the middle 60% of its
 * width, in whole pixels and never empty. Pure.
 */
export function nameBandRect(w: number, h: number): PixelRect {
  const x = Math.floor(w * BAND_LEFT_FRACTION);
  const width = Math.max(1, Math.round(w * BAND_WIDTH_FRACTION));
  const y = Math.floor(h * BAND_TOP_FRACTION);
  const height = Math.max(1, h - y);
  return { x, y, width, height };
}

/**
 * NAME.MOVE.1 — the spot a MOVED name sits over, in a w × h sample of what the
 * hero box shows: the rows from the name's `top` to its `bottom` (fractions of
 * the height, 0 = the box's top edge), and the left, middle or right 60% of
 * the width — the side the name is aligned to. Whole pixels, never empty,
 * always inside the sample. Pure.
 */
export function nameSpotRect(w: number, h: number, top: number, bottom: number, side: 'left' | 'center' | 'right'): PixelRect {
  const width = Math.max(1, Math.round(w * BAND_WIDTH_FRACTION));
  const x = side === 'left' ? 0 : side === 'right' ? w - width : Math.floor(w * BAND_LEFT_FRACTION);
  // `|| 0`: a fraction that is not a number reads as the top edge.
  const y = Math.max(0, Math.min(h - 1, Math.floor(h * top) || 0));
  const end = Math.max(y + 1, Math.min(h, Math.ceil(h * bottom) || 0));
  return { x, y, width, height: end - y };
}

/** A w × h RGBA sample: what a canvas hands back, or a plain array in a test. */
export interface LuminanceSample {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

// EDITOR.LINK.1 7c — the bright-patch rule. The band's MEAN misses a dark photo
// with one bright thing right behind the name (a white shirt, a lamp, a sign):
// the dark around it pulls the mean under 0.55 and the white name is drawn
// straight onto the bright patch with no shadow. So the rows the un-moved name
// rides over (0.70–0.90 of what the box shows) are also searched for a bright
// PATCH: a window five sample columns wide, slid one column at a time across
// the side the name is aligned to.
const PATCH_TOP_FRACTION = 0.7;
const PATCH_BOTTOM_FRACTION = 0.9;
const PATCH_COLUMNS = 5;
/** A patch is bright when its mean luminance is ABOVE this. */
export const NAME_PATCH_THRESHOLD = 0.62;

/** The mean luminance of one rectangle of a sample. Pure. */
function rectLuminance(sample: LuminanceSample, rect: PixelRect): number {
  const { data, width } = sample;
  let sum = 0;
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      const i = (y * width + x) * 4;
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    }
  }
  return sum / 255 / (rect.width * rect.height);
}

/**
 * True when some patch behind the un-moved name is bright: rows 0.70–0.90 of
 * the sample, the left / middle / right 60% of its width (nameSpotRect's side
 * logic), any window 5 columns wide whose mean luminance is above `threshold`.
 * A range narrower than 5 columns is one window. Pure; never throws.
 */
export function hasBrightNamePatch(sample: LuminanceSample, side: 'left' | 'center' | 'right', threshold = NAME_PATCH_THRESHOLD): boolean {
  const { data, width: w, height: h } = sample;
  if (!(w > 0) || !(h > 0) || data.length < w * h * 4) return false;
  const rect = nameSpotRect(w, h, PATCH_TOP_FRACTION, PATCH_BOTTOM_FRACTION, side);
  const span = Math.min(PATCH_COLUMNS, rect.width);
  for (let x = rect.x; x + span <= rect.x + rect.width; x++) {
    if (rectLuminance(sample, { x, y: rect.y, width: span, height: rect.height }) > threshold) return true;
  }
  return false;
}

/**
 * Whether the un-moved name needs its legibility shadow over this sample:
 * today's rule (the band's mean is light — unchanged), OR a bright patch
 * behind the name. Pure.
 */
export function nameNeedsShadow(sample: LuminanceSample, side: 'left' | 'center' | 'right'): boolean {
  const { data, width: w, height: h } = sample;
  if (!(w > 0) || !(h > 0) || data.length < w * h * 4) return false;
  return needsNameScrim(rectLuminance(sample, nameBandRect(w, h))) || hasBrightNamePatch(sample, side);
}

/**
 * HERO.FIT.2 — the part of a naturalWidth × naturalHeight picture a window
 * (percent of it) covers, in pixels, clamped inside the picture. Null when the
 * window is unusable — the caller then samples the whole picture, as before.
 */
export function windowSourceRect(
  naturalWidth: number,
  naturalHeight: number,
  win: { x: number; y: number; w: number; h: number } | null | undefined,
): PixelRect | null {
  if (!win || !(naturalWidth > 0) || !(naturalHeight > 0)) return null;
  const { x, y, w, h } = win;
  if (![x, y, w, h].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  if (!(w > 0) || !(h > 0)) return null;
  const x0 = Math.min(100, Math.max(0, x));
  const y0 = Math.min(100, Math.max(0, y));
  const x1 = Math.min(100, Math.max(0, x + w));
  const y1 = Math.min(100, Math.max(0, y + h));
  if (!(x1 > x0) || !(y1 > y0)) return null;
  return {
    x: (x0 / 100) * naturalWidth,
    y: (y0 / 100) * naturalHeight,
    width: ((x1 - x0) / 100) * naturalWidth,
    height: ((y1 - y0) / 100) * naturalHeight,
  };
}

/**
 * Loads `src` with CORS so a canvas can read it back. Resolves null on any
 * failure; never throws. Shared with logo-detect.ts (TL.POLISH.1b).
 */
export function loadCorsImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise<HTMLImageElement | null>((resolve) => {
    try {
      if (!src || typeof Image === 'undefined') { resolve(null); return; }
      const el = new Image();
      // Must be set BEFORE .src or the browser ignores it (same trap as crop.ts).
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = src;
    } catch {
      resolve(null);
    }
  });
}

type HeroWindow = { x: number; y: number; w: number; h: number };

/**
 * Loads `src` with CORS and draws it to an offscreen canvas 32 px wide: the
 * sample the luminance checks read (its 2D context; `.canvas` has the size).
 * Null on ANY failure; never throws.
 *
 * HERO.FIT.2: with a `window` (percent of the picture — the part the hero box
 * shows), only that part is drawn, so the sample is what is on screen. Without
 * one the whole picture is sampled, exactly as before.
 */
export async function loadHeroSample(src: string, window?: HeroWindow | null): Promise<CanvasRenderingContext2D | null> {
  try {
    if (!src || typeof document === 'undefined') return null;
    const img = await loadCorsImage(src);
    if (!img || !img.naturalWidth || !img.naturalHeight) return null;
    const part = windowSourceRect(img.naturalWidth, img.naturalHeight, window);
    const w = SAMPLE_WIDTH;
    const h = Math.max(1, Math.round(((part ? part.height : img.naturalHeight) / (part ? part.width : img.naturalWidth)) * w));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    if (part) ctx.drawImage(img, part.x, part.y, part.width, part.height, 0, 0, w, h);
    else ctx.drawImage(img, 0, 0, w, h);
    return ctx;
  } catch {
    return null;
  }
}

/**
 * The mean luminance of the name band of `src` (the band behind the default
 * name), or null on ANY failure. Never throws.
 */
export async function sampleHeroBand(src: string, window?: HeroWindow | null): Promise<number | null> {
  try {
    const ctx = await loadHeroSample(src, window);
    if (!ctx) return null;
    const band = nameBandRect(ctx.canvas.width, ctx.canvas.height);
    // getImageData throws SecurityError on a tainted canvas — caught below.
    const { data } = ctx.getImageData(band.x, band.y, band.width, band.height);
    return meanLuminance(data);
  } catch {
    return null;
  }
}

/**
 * EDITOR.LINK.1 7c — whether the un-moved name needs its legibility shadow over
 * `src` (the part `window` shows, when there is one): nameNeedsShadow over the
 * 32 px sample, for the side the name is aligned to. False on ANY failure — the
 * caller keeps the default (no shadow). Never throws.
 */
export async function heroNameNeedsShadow(
  src: string,
  window: HeroWindow | null | undefined,
  side: 'left' | 'center' | 'right',
): Promise<boolean> {
  try {
    const ctx = await loadHeroSample(src, window);
    if (!ctx) return false;
    const { width, height } = ctx.canvas;
    // getImageData throws SecurityError on a tainted canvas — caught below.
    const { data } = ctx.getImageData(0, 0, width, height);
    return nameNeedsShadow({ data, width, height }, side);
  } catch {
    return false;
  }
}
