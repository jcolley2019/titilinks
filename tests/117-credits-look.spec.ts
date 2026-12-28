// CREDITS.LOOK.1 — the Credits premium style ('creditos'): the role line, the
// name in spaced capitals, the handle and the plain icons centred over a photo
// that fades into the page; the film card; the links as credit pairs; the wide
// stills; the credit line; the three editors that gain a choice or a box; a Free
// owner's visitors. EN and ES, at 360, 390 and 1440 (readability at 360, 390, 430).
//
// The harness is the one specs 114, 115 and 116 use (tests/helpers/look-harness.ts):
// the battery's own page with its theme, blocks and items answered on the wire,
// and every write to the backend refused. "Your Name" / "@username" throughout.
//   CREDITS_NUMBERS=1 prints what each page measured.

import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { test, expect, type Page } from './fixtures';
import { FIXTURE, MUTATING, PHOTO, STORED_HEADER, WHO, clone, contrastOf, lookHarness, openBlockEditor, panel, panelSettled, ratio, settled, sized, toast, type FixtureBlock, type Row, type World } from './helpers/look-harness';
import { buildPremiumThemeJson, premiumExampleById, premiumThemeById } from '../src/lib/premium-themes';

// Each test walks several widths, pages or examples: the mobile project paints slowly under load.
test.describe.configure({ timeout: 180_000 });

type SetId = 'actor' | 'musician' | 'filmmaker' | 'creator';
interface Pin {
  blocks: FixtureBlock[];
  /** The owner's plan, as the editor and the public page read it. */
  plan?: 'pro' | 'free';
  lang?: 'en' | 'es';
  /** The page's photo: the example's own unless one is named. */
  photo?: keyof typeof PHOTOS;
  /** Which of the theme's four examples the page was applied in. */
  set?: SetId;
  /** 'theme': saved by Apply (the default). 'plain': a hero page with no theme. */
  page?: 'theme' | 'plain';
  /** The short line the owner typed before applying ('' or absent: none). */
  role?: string;
  /** Look options a page with no theme picked for itself. */
  options?: Row;
  /** Changes to the stored header (a picked name colour, a picked size). */
  header?: Row;
  /** A theme served exactly as given (what a save sent). */
  theme?: Row;
}

const asset = (name: string) => fs.readFileSync(path.resolve(process.cwd(), 'src/assets', name));
const PHOTOS = {
  actor: asset('demo-actress.webp'), musician: asset('demo-musician.webp'), filmmaker: asset('demo-media.webp'), creator: asset('demo-creator.webp'),
  // A pale photo: the hardest one for a light name over it.
  light: asset('demo-photo-1.webp'),
};
/** A picture of the app's own, by its file name: `${FIXTURE}/img/demo-shoot.webp`. */
const img = (name: string) => `${FIXTURE}/img/${name}.webp`;
const CREDITS = premiumThemeById('creditos')!;

// The four examples, written out: page and text. No accent: a button is the text colour with the page colour on it.
const SETS = {
  actor: { bg: '#000000', text: '#F2F0EB' },
  musician: { bg: '#000000', text: '#F2F0EB' },
  filmmaker: { bg: '#000000', text: '#F2F0EB' },
  creator: { bg: '#F2EFE8', text: '#141414' },
} as const;
const SET_IDS = Object.keys(SETS) as SetId[];
const rgb = (hex: string, alpha?: number) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return alpha === undefined ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/** The page: dark with gold buttons, then what the pin asks for. */
function savedTheme(raw: unknown, pin: Pin) {
  if (pin.theme) return clone(pin.theme);
  const t = clone(raw && typeof raw === 'object' ? raw : {}) as Row;
  t.background = { type: 'solid', solid_color: '#0e0c09', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null };
  t.buttons = { shape: 'rounded', fill_color: '#C9A55C', text_color: '#0e0c09', border_enabled: true, border_color: '#C9A55C', shadow_enabled: true, density: 'normal' };
  t.typography = { font: 'inter', text_color: '#ffffff' };
  t.auto_contrast = true;
  t.pageStyle = 'hero';
  t.pages = { enabled: false, page1: { style: 'hero', label: 'First' } };
  t.heroConfig = { fit: 'fill', posY: 25 };
  t.headerConfig = { ...STORED_HEADER, ...(pin.header ?? {}) };
  delete t.headerCardOrder;
  delete t.look;
  if (pin.role) t.look = { v: 1, options: { roleText: pin.role, roleLine: 'beside' } };
  t.header = { ...(t.header || {}), image_url: PHOTO };
  if ((pin.page ?? 'theme') === 'theme') return buildPremiumThemeJson(t, CREDITS, premiumExampleById(CREDITS, pin.set ?? 'filmmaker'), 'page1') as Row;
  delete t.look;
  if (pin.set) {
    const set = SETS[pin.set];
    t.background.solid_color = set.bg;
    t.typography.text_color = set.text;
  }
  if (pin.options) t.look = { v: 1, options: pin.options };
  return t;
}
const { openPublic, openCanvas } = lookHarness<Pin>({
  savedTheme,
  photo: (pin) => PHOTOS[pin.photo ?? pin.set ?? 'filmmaker'],
  file: (url) => (/\/img\/[\w-]+\.webp$/.test(url) ? asset(url.split('/img/')[1]) : null),
});

// ── The page ────────────────────────────────────────────────────────────────
const ICONS = [['Instagram', 'https://instagram.com/fixture'], ['TikTok', 'https://tiktok.com/@fixture'], ['YouTube', 'https://youtube.com/@fixture'],
  ['Facebook', 'https://facebook.com/fixture'], ['Spotify', 'https://open.spotify.com/artist/fixture'], ['Pinterest', 'https://pinterest.com/fixture'], ['WhatsApp', 'https://wa.me/15550100']];
const icons = (n: number): FixtureBlock => ({ type: 'social_links', items: ICONS.slice(0, n).map(([label, url]) => ({ label, url })) });
/** The Featured Media block: one item with its small label, its picture and its short line. */
const film = (items?: Row[]): FixtureBlock => ({ type: 'featured_media', title: 'Latest video', items: items ?? [
  { label: 'Video Title', badge: 'Featured', subtitle: 'A short line about it', image_url: img('demo-shoot'), url: `${FIXTURE}/video` },
] });
/** A Featured Links block in the Credits style: five links, each with its small label. */
const pairs = (items?: Row[]): FixtureBlock => ({ type: 'links', title: { display: 'credits' }, items: items ?? [
  { label: 'First Link', badge: 'Open', url: `${FIXTURE}/one` },
  { label: 'Second Link', badge: 'Shop', url: `${FIXTURE}/two` },
  { label: 'Third Link', badge: 'Watch', url: `${FIXTURE}/three` },
  { label: 'Fourth Link', badge: 'Read', url: `${FIXTURE}/four` },
  { label: 'Fifth Link', badge: 'Write', url: `${FIXTURE}/five` },
] });
/** A filmstrip gallery of three photos (its auto-scroll as a new gallery has it: on). */
const stills = (config: Row = {}, names = ['demo-photo-1', 'demo-photo-4', 'demo-photo-2']): FixtureBlock => ({
  type: 'gallery', title: { layout: 'filmstrip', ...config }, items: names.map((name) => ({ label: 'Photo', url: null, image_url: img(name) })),
});
/** A text block drawn as a credit line. */
const billing = (body = 'a page by: Your Name\nbased in: Your City', display: string | null = 'billing'): FixtureBlock => ({
  type: 'text', title: { heading: 'About', body, ...(display ? { display } : {}) },
});
const std = () => [icons(4), film(), pairs(), stills(), billing()];
const page0 = (more: Partial<Pin> = {}): Pin => ({ blocks: std(), ...more });


const WORDS = {
  en: {
    gallery: 'Gallery', links: 'Featured Links', text: 'Text', media: 'Featured Media', style: 'Style', save: 'Save',
    linkNames: ['Cards & buttons', 'Numbered list', 'Wallet cards', 'Grouped list', 'Credits'], linksPro: 'More link styles with Pro',
    textStyles: ['Text', 'Moving strip', 'Credit line'], creditHelp: 'One credit per line, like "photography: Studio Name"', piecesPro: 'Moving strip and Dates list with Pro',
    smallLabel: 'Small label', shortLine: 'Short line',
  },
  es: {
    gallery: 'Galería', links: 'Enlaces destacados', text: 'Texto', media: 'Contenido destacado', style: 'Estilo', save: 'Guardar',
    linkNames: ['Tarjetas y botones', 'Lista numerada', 'Tarjetas Wallet', 'Lista agrupada', 'Créditos'], linksPro: 'Más estilos de enlaces con Pro',
    textStyles: ['Texto', 'Texto en movimiento', 'Línea de créditos'], creditHelp: 'Un crédito por línea, como "fotografía: Nombre del estudio"', piecesPro: 'Texto en movimiento y Lista de fechas con Pro',
    smallLabel: 'Etiqueta pequeña', shortLine: 'Frase corta',
  },
} as const;
type Lang = keyof typeof WORDS;
const LANGS: Lang[] = ['en', 'es'];
const WIDTHS = [360, 390, 1440] as const;
const NUMBERS = !!process.env.CREDITS_NUMBERS;
const near = (got: number | undefined | null, want: number, by = 0.6) => expect(Math.abs((got ?? NaN) - want), `${got} is within ${by} of ${want}`).toBeLessThanOrEqual(by);
const dump = (name: string, value: unknown) => { if (NUMBERS) console.log(`NUMBERS ${test.info().project.name} ${name} ${JSON.stringify(value)}`); };
const HANDLE = '[data-name-scrim] p:not(.role-above-line)';

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); });

// ── Reading the page ────────────────────────────────────────────────────────
/**
 * Everything the checks read, taken in ONE pass (the blocks spring in, so two
 * reads can disagree). Lengths are the page's own CSS pixels: inside the
 * desktop stage (1440) and the editor's phone they are divided by the frame's
 * scale and measured from the top of the page, so the same numbers hold at
 * every width and wherever the page is scrolled.
 */
const view = (page: Page) => page.evaluate(() => {
  const stage = document.querySelector<HTMLElement>('[data-testid="desk-stage-scroll"]');
  const editor = [...document.querySelectorAll<HTMLElement>('[data-testid="device-frame-scroll"]')].find((n) => n.getBoundingClientRect().width > 0) ?? null;
  // (The editor mounts a desktop and a phone canvas; only one is laid out.)
  const host = [stage, editor].find((n) => n && n.getBoundingClientRect().width > 0) ?? null;
  const f = host ? host.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
  const k = host ? f.width / host.offsetWidth : 1;
  const scrolled = host ? host.scrollTop : scrollY;
  const round = (v: number) => Math.round(v * 100) / 100;
  // (Never the editor's sliding panel: an editor may draw a preview of its own.)
  const shown = (sel: string, root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>(sel)].filter((n) => n.getBoundingClientRect().width > 0 && (!host || host.contains(n)) && !n.closest('.fixed.top-16'));
  const box = (n: Element | Range) => {
    const r = n.getBoundingClientRect();
    return { x: round((r.left - f.left) / k), y: round((r.top - f.top) / k + scrolled), w: round(r.width / k), h: round(r.height / k), right: round((r.right - f.left) / k), bottom: round((r.bottom - f.top) / k + scrolled) };
  };
  const css = (n: Element) => getComputedStyle(n);
  const px = (v: string) => round(parseFloat(v));
  /** A colour as rgb()/rgba(): a mixed colour is reported as color(srgb r g b / a). */
  const col = (c: string) => {
    const m = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/.exec(c);
    if (!m) return c;
    const [r, g, b] = [m[1], m[2], m[3]].map((v) => Math.round(parseFloat(v) * 255));
    return m[4] === undefined || +m[4] === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${+(+m[4]).toFixed(2)})`;
  };
  /** The box of the words themselves, not of the element that holds them. */
  const ink = (n: Element) => { const range = document.createRange(); range.selectNodeContents(n); return box(range); };
  const words = (n: Element | null | undefined) => (n ? {
    text: ((n as HTMLInputElement).value ?? n.textContent ?? '').trim(), size: px(css(n).fontSize), font: css(n).fontFamily, weight: css(n).fontWeight, style: css(n).fontStyle,
    color: col(css(n).color), transform: css(n).textTransform, spacing: px(css(n).letterSpacing) || 0, leading: px(css(n).lineHeight), shadow: css(n).textShadow, align: css(n).textAlign,
    box: box(n), ink: ink(n),
  } : null);

  const hero = shown('[data-testid="hero-sticky"]')[0] ?? null;
  const h1 = shown('[data-name-scrim] h1, [data-name-card] input, [data-name-card] h1')[0] ?? null;
  const handle = shown('[data-name-scrim] p:not(.role-above-line), [data-name-card] p:not(.role-above-line)')[0] ?? null;
  const role = shown('.role-above-line')[0] ?? null;
  const row = shown('[data-icon-row]')[0] ?? null;
  const pageBox = host ?? document.documentElement;
  const sections = shown('section').filter((s) => s.getBoundingClientRect().height > 0);
  const stillsRoot = shown('.stills')[0] ?? null;
  const strip = stillsRoot?.querySelector<HTMLElement>('.stills-strip') ?? null;
  const credit = shown('.credit-line')[0] ?? null;
  return {
    frame: { w: round(f.width / k), h: round(f.height / k) },
    theme: shown('[data-look-theme]')[0]?.getAttribute('data-look-theme') ?? null,
    enter: shown('[data-look-enter]').length,
    photo: hero && box(hero),
    h1: words(h1),
    // (How many lines the name is set on: the distinct tops of its words.)
    nameLines: h1 && h1.tagName !== 'INPUT' ? (() => { const range = document.createRange(); range.selectNodeContents(h1); return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size; })() : 1,
    handle: words(handle),
    beside: shown('[data-role-line]').length,
    role: role && (() => {
      const span = role.querySelector('span')!;
      const before = getComputedStyle(role, '::before');
      const after = getComputedStyle(role, '::after');
      return { ...words(span)!, lineColor: col(css(role).color), rule: [px(before.width), px(before.height), px(after.width), px(after.height)], ruleOpacity: before.opacity, gap: px(css(role).columnGap), row: box(role) };
    })(),
    icons: row && {
      box: box(row),
      items: shown('a, button', row).filter((n) => !n.closest('[data-icon-trailing]') && !n.matches('[data-icon-trailing]')).map((n) => {
        const glyph = n.querySelector('svg, img');
        return { box: box(n), tag: n.tagName, href: n.getAttribute('href'), title: n.getAttribute('title'), bg: css(n).backgroundColor, filter: css(n).backdropFilter,
          glyph: glyph ? { box: box(glyph), color: col(css(glyph).color) } : null };
      }),
    },
    sections: sections.map((s) => box(s)),
    film: shown('.film-card').map((card) => {
      const frame = card.querySelector<HTMLElement>('.film-frame')!;
      const ring = card.querySelector<HTMLElement>('.film-ring');
      const veil = card.querySelector<HTMLElement>('.film-veil');
      const picture = frame.querySelector('img');
      return {
        href: card.getAttribute('href'), box: box(card),
        label: words(card.querySelector('[data-film-label]')), title: words(card.querySelector('[data-film-title]')), caption: words(card.querySelector('[data-film-caption]')),
        frame: { box: box(frame), radius: px(css(frame).borderTopLeftRadius), kind: frame.getAttribute('data-film-frame'), bg: css(frame).backgroundColor },
        picture: picture ? { fit: css(picture).objectFit, w: round(picture.getBoundingClientRect().width / k), h: round(picture.getBoundingClientRect().height / k) } : null,
        veil: veil ? css(veil).backgroundColor : null,
        ring: ring ? { box: box(ring), border: `${css(ring).borderTopWidth} ${css(ring).borderTopColor}`, radius: css(ring).borderTopLeftRadius, play: (() => { const svg = ring.querySelector('svg')!; return { w: round(svg.getBoundingClientRect().width / k), fill: css(svg).fill, color: css(svg).color }; })() } : null,
        adult: [...frame.querySelectorAll(':scope > span.absolute')].filter((s) => (s.textContent ?? '').trim() === '18+').length,
      };
    }),
    filmHeading: shown('section h3').filter((h) => !h.matches('[data-film-title]')).map((h) => h.textContent),
    pairs: shown('.credit-pairs').map((root) => ({
      box: box(root),
      rows: shown('.credit-pair', root).map((a) => {
        const role = a.querySelector<HTMLElement>('.credit-role')!;
        const value = a.querySelector<HTMLElement>('.credit-value')!;
        // (The baseline of a line of text: a zero-size inline box put at its start sits on it.)
        const baseline = (n: HTMLElement) => { const probe = document.createElement('span'); probe.style.cssText = 'display:inline-block;width:0;height:0'; n.prepend(probe); const y = probe.getBoundingClientRect().bottom; probe.remove(); return round((y - f.top) / k + scrolled); };
        return {
          tag: a.tagName, href: a.getAttribute('href'), box: box(a), bg: css(a).backgroundColor, border: px(css(a).borderTopWidth) + px(css(a).borderBottomWidth),
          role: role.textContent ? { ...words(role)!, baseline: baseline(role) } : null, roleBox: box(role),
          value: { ...words(value)!, baseline: baseline(value) },
          extras: a.querySelectorAll('img, svg, [data-link-subtitle]').length,
        };
      }),
    })),
    stills: stillsRoot && strip && {
      box: box(stillsRoot), label: words(stillsRoot.querySelector('.stills-label')), strip: box(strip), scrollable: strip.scrollWidth > strip.clientWidth,
      tiles: shown('.still-tile', strip).map((tile) => { const picture = tile.querySelector('img'); return { box: box(tile), radius: px(css(tile).borderTopLeftRadius), fit: picture ? css(picture).objectFit : null }; }),
    },
    squareTiles: shown('[class*="w-[72%]"]').length,
    credit: credit && {
      ...words(credit)!,
      roles: [...credit.querySelectorAll<HTMLElement>('[data-credit-role]')].map((n) => ({ text: n.textContent, size: px(css(n).fontSize), spacing: px(css(n).letterSpacing) })),
      names: [...credit.querySelectorAll<HTMLElement>('[data-credit-name]')].map((n) => ({ text: n.textContent, size: px(css(n).fontSize) })),
    },
    ticker: shown('[data-text-display="ticker"]').length,
    overflow: pageBox.scrollWidth - pageBox.clientWidth,
    // Nothing of the page's words is cut: no element of a Credits piece is wider than what it may scroll.
    clipped: shown('.film-card *, .credit-pair *, .credit-line, .cr-label, .role-above-line span').filter((n) => n.scrollWidth > n.clientWidth + 1 && css(n).overflowX !== 'visible').map((n) => (n.textContent ?? '').slice(0, 24)),
    today: {
      styled: shown('[data-link-style]').length, wideFrames: shown('[data-media-frame="wide"]').length, stills: shown('[data-stills]').length,
      billing: shown('[data-text-display="billing"]').length, above: shown('[data-role-above]').length,
      mediaCards: shown('a .aspect-video, a[class*="aspect-video"], .aspect-video').length,
    },
  };
});
type View = Awaited<ReturnType<typeof view>>;
/** The view once the page has stopped moving (two equal reads of where its blocks are). */
async function restedView(page: Page): Promise<View> {
  let last = '';
  let v = await view(page);
  await expect.poll(async () => {
    v = await view(page);
    const now = JSON.stringify(v.sections);
    const same = now === last;
    last = now;
    return same;
  }, { timeout: 10_000, intervals: [150] }).toBe(true);
  return v;
}

/** The shade as the browser resolved it. `from` and `to` are where it starts and
 *  ends, and `stops` where its ramp turns, all as shares of the photo's height. */
function shadeOf(page: Page) {
  return page.evaluate(() => {
    const hero = [...document.querySelectorAll<HTMLElement>('[data-testid="hero-sticky"]')].find((n) => n.getBoundingClientRect().width > 0)!;
    const panel = hero.nextElementSibling as HTMLElement;
    const layer = getComputedStyle(panel, '::before');
    if (layer.content === 'none') return { drawn: false as const };
    const h = hero.offsetHeight;
    const top = panel.offsetTop - hero.offsetTop + parseFloat(layer.top);
    const mask = layer.maskImage && layer.maskImage !== 'none' ? layer.maskImage : layer.webkitMaskImage;
    const round = (v: number) => Math.round(v * 1000) / 1000;
    return {
      drawn: true as const, colour: layer.backgroundColor, from: round(top / h), to: round((top + parseFloat(layer.height)) / h),
      panelTop: round((panel.offsetTop - hero.offsetTop) / h), taps: layer.pointerEvents, place: [layer.position, layer.top, layer.height],
      stops: [...mask.matchAll(/([\d.]+)px/g)].map((m) => round((top + parseFloat(m[1])) / h)),
      strengths: [...mask.matchAll(/rgba\(0, 0, 0, (0\.\d+)\)/g)].map((m) => +m[1]),
    };
  });
}
/**
 * What is behind the handle: one screenshot with the name, the handle and the
 * icons left unpainted. Over every pixel of the handle's words' box: the lowest
 * contrast between the handle's colour laid over the pixel and the pixel itself.
 * (Its italic strokes are too thin to be found pixel by pixel, as the name's are.)
 */
async function behindHandle(page: Page) {
  const HIDE = '[data-name-scrim] h1, [data-name-scrim] p, [data-icon-row]';
  const part = await page.evaluate(({ hide, handle }) => {
    const shown = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((n) => n.getBoundingClientRect().width > 0);
    const el = shown(handle)[0];
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    // (A mixed colour computes as color(srgb r g b / a).)
    const c = getComputedStyle(el).color;
    const m = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/.exec(c);
    const ink = m ? [+m[1] * 255, +m[2] * 255, +m[3] * 255, m[4] === undefined ? 1 : +m[4]] : c.match(/[\d.]+/g)!.map(Number);
    for (const n of shown(hide)) n.style.setProperty('visibility', 'hidden', 'important');
    return { box: { x: r.left, y: r.top, w: r.width, h: r.height }, ink, shadow: getComputedStyle(el).textShadow };
  }, { hide: HIDE, handle: HANDLE });
  const shot = PNG.sync.read(await page.screenshot({ scale: 'css', animations: 'disabled', caret: 'hide' }));
  await page.evaluate((hide) => { for (const n of document.querySelectorAll<HTMLElement>(hide)) n.style.removeProperty('visibility'); }, HIDE);
  const [r, g, b, a = 1] = part.ink;
  let lowest = Infinity;
  let pixels = 0;
  for (let y = Math.max(0, Math.ceil(part.box.y)); y < Math.min(shot.height, Math.floor(part.box.y + part.box.h)); y++) {
    for (let x = Math.max(0, Math.ceil(part.box.x)); x < Math.min(shot.width, Math.floor(part.box.x + part.box.w)); x++) {
      const i = (y * shot.width + x) * 4;
      const under = [shot.data[i], shot.data[i + 1], shot.data[i + 2]];
      lowest = Math.min(lowest, ratio([r, g, b].map((c, k) => c * a + under[k] * (1 - a)), under));
      pixels++;
    }
  }
  return { lowest: +lowest.toFixed(2), pixels };
}
/** The name at 3:1 against the pixels behind its letters (the mobile project's
 *  renderer leaves a few antialiased edge pixels below the line, so it is held
 *  at the 5th percentile and Chromium at the worst pixel), and the handle at
 *  4.5:1 against EVERY pixel of its box. */
async function readable(page: Page, what: string) {
  const worst = test.info().project.name === 'desktop';
  const nameC = await contrastOf(page, '[data-name-scrim] h1');
  const handleC = await behindHandle(page);
  expect(nameC.pixels, `${what}: name pixels measured`).toBeGreaterThan(200);
  expect(handleC.pixels, `${what}: handle pixels measured`).toBeGreaterThan(400);
  if (NUMBERS) console.log(`CONTRAST ${test.info().project.name} ${what} name ${JSON.stringify(nameC)} handle ${JSON.stringify(handleC)}`);
  expect(worst ? nameC.worst : nameC.p05, `${what}: name ${JSON.stringify(nameC)}`).toBeGreaterThanOrEqual(3);
  expect(handleC.lowest, `${what}: handle ${JSON.stringify(handleC)}`).toBeGreaterThanOrEqual(4.5);
}

// ── 1. The page, in both languages and at every width ───────────────────────
for (const lang of LANGS) {
  for (const width of WIDTHS) {
    test(`${lang} ${width}: the Credits page: the wide name, the line above it, the italic handle, plain icons, a film card, credit pairs, wide stills and a credit line; nothing runs sideways`, async ({ page }) => {
      const L = WORDS[lang];
      const set = SETS.filmmaker;
      await sized(page, width);
      await openPublic(page, page0({ lang, role: 'Director · Editor' }));
      const v = await restedView(page);
      dump(`page ${lang} ${width}`, v);
      const W = v.frame.w;
      const k = (W - 48) / 342; // the name's line against a 390 page's
      expect(v.theme).toBe('creditos');

      // The name: capitals in Playfair Display regular, 34px on a 390 page, wide-spaced and centred, in the page's text colour.
      expect(v.h1).toMatchObject({ text: 'Your Name', transform: 'uppercase', weight: '400', color: rgb(set.text), shadow: 'none', align: 'center' });
      expect(v.h1!.font).toContain('Playfair Display');
      near(v.h1!.size, Math.min(40, (W - 48) * 0.0994), 0.3);
      if (width === 390) near(v.h1!.size, 34, 0.1);
      near(v.h1!.spacing, v.h1!.size * 0.27, 0.2);
      near(v.h1!.leading, v.h1!.size * 1.2, 0.3);
      expect(v.nameLines).toBe(1);
      near(v.h1!.box.x + v.h1!.box.w / 2, W / 2, 1);
      // (The matching indent: the letters, not the last letter's trailing space, are centred.)
      near(v.h1!.ink.x + (v.h1!.ink.w - v.h1!.spacing) / 2, W / 2, 1.5);
      // Its top edge is 112px above the photo's bottom edge.
      near(v.photo!.bottom - v.h1!.box.y, 112, 1);

      // The line above it: a small label, 14px from the name, a 26px hairline 14px from each side of the words.
      expect(v.role).toMatchObject({ text: 'Director · Editor', size: 11, weight: '600', transform: 'uppercase', rule: [26, 1, 26, 1], gap: 14, lineColor: rgb(set.text, 0.94) });
      expect(v.role!.font).toContain('DM Sans');
      near(v.role!.spacing, 2.42, 0.05);
      near(v.h1!.box.y - v.role!.row.bottom, 14, 0.6);
      near(v.role!.ink.x + (v.role!.ink.w - v.role!.spacing) / 2, W / 2, 1.5);
      expect(v.beside, 'the short line is not drawn beside the handle too').toBe(0);

      // The @handle: Source Serif 4 italic 15.5px, 8px under the name, the text colour at 76%.
      expect(v.handle).toMatchObject({ text: '@username', size: 15.5, style: 'italic', color: rgb(set.text, 0.76) });
      expect(v.handle!.font).toContain('Source Serif 4');
      near(v.handle!.ink.y - v.h1!.box.bottom, 8, 1);

      // The icons: plain glyphs of 17px, 30px apart, 20px under the handle, each a 44px tap area.
      const icons = v.icons!.items;
      expect(icons).toHaveLength(4);
      for (const icon of icons) {
        expect([icon.tag, icon.bg], icon.title ?? '').toEqual(['A', 'rgba(0, 0, 0, 0)']);
        near(icon.glyph!.box.w, 17, 0.2); near(icon.glyph!.box.h, 17, 0.2);
        expect(icon.glyph!.color).toBe(rgb(set.text, 0.9));
        expect(Math.min(icon.box.w, icon.box.h)).toBeGreaterThanOrEqual(44);
      }
      for (let i = 1; i < icons.length; i++) near(icons[i].glyph!.box.x - icons[i - 1].glyph!.box.right, 30, 0.6);
      near(icons[0].glyph!.box.y - v.handle!.ink.bottom, 20, 1);
      near((icons[0].glyph!.box.x + icons[3].glyph!.box.right) / 2, W / 2, 1);

      // The film card, 44px under the icons: label, title, frame, short line.
      const film = v.film[0];
      expect(v.film).toHaveLength(1);
      expect(v.filmHeading, 'the block\'s own heading is not drawn').toEqual([]);
      near(film.label!.box.y - icons[0].glyph!.box.bottom, 44, 1);
      expect(film.label).toMatchObject({ text: 'Featured', size: 11, weight: '600', transform: 'uppercase', color: rgb(set.text, 0.76), align: 'center' });
      expect(film.title).toMatchObject({ text: 'Video Title', size: 32, style: 'italic', weight: '400', color: rgb(set.text), align: 'center' });
      expect(film.title!.font).toContain('Playfair Display');
      near(film.title!.leading, 35.2, 0.1);
      near(film.title!.box.y - film.label!.box.bottom, 9, 0.6);
      near(film.frame.box.y - film.title!.box.bottom, 18, 0.6);
      near(film.frame.box.x, 16, 0.6); near(film.frame.box.w, W - 32, 0.6);
      near(film.frame.box.w / film.frame.box.h, 358 / 150, 0.02);
      if (width === 390) near(film.frame.box.h, 150, 0.6);
      expect([film.frame.radius, film.frame.kind, film.picture!.fit, film.veil]).toEqual([2, 'picture', 'cover', 'rgba(0, 0, 0, 0.24)']);
      near(film.picture!.w, film.frame.box.w, 0.6); near(film.picture!.h, film.frame.box.h, 0.6);
      expect(film.ring).toMatchObject({ border: '1px rgba(255, 255, 255, 0.95)', radius: '50%' });
      near(film.ring!.box.w, 56, 0.2); near(film.ring!.box.h, 56, 0.2);
      near(film.ring!.box.x + 28, W / 2, 0.6); near(film.ring!.box.y + 28, film.frame.box.y + film.frame.box.h / 2, 0.6);
      expect(film.ring!.play).toMatchObject({ w: 20, fill: 'rgb(255, 255, 255)' });
      expect(film.caption).toMatchObject({ text: 'A short line about it', size: 11, transform: 'uppercase', color: rgb(set.text, 0.76) });
      near(film.caption!.box.y - film.frame.box.bottom, 14, 0.6);
      expect(film.href).toBe(`${FIXTURE}/video`);

      // Credit pairs, 36px under the film card: the label right-aligned in 132px, 18px, then the value.
      const rows = v.pairs[0].rows;
      expect(rows.map((r) => [r.role!.text, r.value.text])).toEqual([['Open', 'First Link'], ['Shop', 'Second Link'], ['Watch', 'Third Link'], ['Read', 'Fourth Link'], ['Write', 'Fifth Link']]);
      near(rows[0].box.y - film.caption!.box.bottom, 36, 1);
      for (const r of rows) {
        expect([r.tag, r.bg, r.border, r.extras]).toEqual(['A', 'rgba(0, 0, 0, 0)', 0, 0]);
        expect(r.box.h).toBeGreaterThanOrEqual(48);
        near(r.roleBox.x, 16, 0.6); near(r.roleBox.w, 132, 0.6);
        near(r.value.box.x - r.roleBox.right, 18, 0.6);
        expect(r.role).toMatchObject({ size: 11, weight: '600', transform: 'uppercase', align: 'right', color: rgb(set.text, 0.76) });
        near(r.role!.spacing, 2.2, 0.05);
        expect(r.value).toMatchObject({ size: 19.5, weight: '400', color: rgb(set.text) });
        expect(r.value.font).toContain('Source Serif 4');
        near(r.value.leading, 23.4, 0.1);
        near(r.role!.baseline, r.value.baseline, 0.6);
      }
      expect(rows[0].href).toBe(`${FIXTURE}/one`);

      // The stills, 44px under the pairs: the word alone, tiles of 250 by 105 on a 390 page, 8 apart, off the right edge.
      const st = v.stills!;
      expect(st.label).toMatchObject({ text: L.gallery, size: 11, transform: 'uppercase', align: 'center', color: rgb(set.text, 0.76) });
      near(st.label!.box.y - rows[4].box.bottom, 44, 1);
      near(st.tiles[0].box.y - st.label!.box.bottom, 16, 0.6);
      near(st.tiles[0].box.x, 16, 0.6);
      near(st.strip.right, W, 0.6);
      for (const tile of st.tiles.slice(0, 3)) {
        expect([tile.radius, tile.fit]).toEqual([2, 'cover']);
        near(tile.box.w, (W - 16) * 0.66845, 0.6);
        near(tile.box.w / tile.box.h, 250 / 105, 0.02);
      }
      if (width === 390) { near(st.tiles[0].box.w, 250, 0.6); near(st.tiles[0].box.h, 105, 0.6); }
      near(st.tiles[1].box.x - st.tiles[0].box.right, 8, 0.6);
      expect(v.squareTiles).toBe(0);

      // The credit line, 46px under the stills, 22px in from each side.
      const c = v.credit!;
      expect(c).toMatchObject({ size: 16.5, weight: '300', transform: 'uppercase', align: 'center', color: rgb(set.text, 0.8) });
      expect(c.font).toContain('Barlow Condensed');
      near(c.spacing, 1.98, 0.05); near(c.leading, 24.75, 0.1);
      near(c.box.x, 22, 0.6); near(c.box.right, W - 22, 0.6);
      near(c.box.y - st.box.bottom, 46, 1);
      expect(c.roles).toEqual([{ text: 'a page by', size: 11.5, spacing: 1.61 }, { text: 'based in', size: 11.5, spacing: 1.61 }]);
      expect(c.names).toEqual([{ text: 'Your Name', size: 16.5 }, { text: 'Your City', size: 16.5 }]);

      expect(v.overflow, 'nothing runs sideways').toBeLessThanOrEqual(0);
      expect(v.clipped, 'nothing is cut').toEqual([]);
      expect(k).toBeGreaterThan(0);
    });
  }
}

// ── 2. The name ─────────────────────────────────────────────────────────────
test('a long two-word name breaks at its space and every line is centred; one long word shrinks to fit its line; a size the creator picked stays', async ({ page }) => {
  const who = { ...WHO };
  try {
    for (const width of [360, 390]) {
      await sized(page, width);
      WHO.name = 'Alexandria Montgomery';
      await openPublic(page, page0());
      let v = await view(page);
      dump(`two words ${width}`, { h1: v.h1, lines: v.nameLines });
      expect(v.nameLines, `${width}: two lines`).toBe(2);
      near(v.h1!.size, (width - 48) * 0.0994, 0.3);
      near(v.h1!.box.h, v.h1!.size * 1.2 * 2, 1);
      expect(v.h1!.ink.x).toBeGreaterThanOrEqual(24); expect(v.h1!.ink.right).toBeLessThanOrEqual(width - 24 + 0.5);
      // It grows downward: its top edge has not moved, and the handle follows it.
      near(v.photo!.bottom - v.h1!.box.y, 112, 1);
      near(v.handle!.ink.y - v.h1!.box.bottom, 8, 1);
      expect(v.overflow).toBeLessThanOrEqual(0);

      WHO.name = 'Supercalifragilistic';
      await openPublic(page, page0());
      v = await view(page);
      dump(`one word ${width}`, { h1: v.h1, lines: v.nameLines });
      expect(v.nameLines, `${width}: the word is not broken`).toBe(1);
      expect(v.h1!.size, 'smaller than the usual size').toBeLessThan((width - 48) * 0.0994 - 4);
      expect(v.h1!.size).toBeGreaterThan(14);
      near(v.h1!.spacing, v.h1!.size * 0.27, 0.2);
      expect(v.h1!.ink.x).toBeGreaterThanOrEqual(24); expect(v.h1!.ink.right).toBeLessThanOrEqual(width - 24 + 0.5);
      expect(v.overflow).toBeLessThanOrEqual(0);
    }
    WHO.name = 'Your Name';
    await sized(page, 390);
    await openPublic(page, page0({ header: { nameSize: 22, nameColor: '#FF8800' } }));
    const v = await view(page);
    expect([v.h1!.size, v.h1!.color, v.h1!.transform], 'a picked size and colour stay; the lettering is the theme\'s').toEqual([22, rgb('#FF8800'), 'uppercase']);
  } finally {
    Object.assign(WHO, who);
  }
});

test('the line above the name: drawn only when one was typed, and the name, the handle and the icons sit in the same place with it and without', async ({ page }) => {
  for (const width of [360, 390]) {
    await sized(page, width);
    await openPublic(page, page0({ role: 'Actor · Producer' }));
    const withLine = await view(page);
    await openPublic(page, page0());
    const without = await view(page);
    expect(withLine.role!.text).toBe('Actor · Producer');
    expect([without.role, without.today.above, without.beside], `${width}: no line, no hairlines`).toEqual([null, 0, 0]);
    expect(without.h1!.box, `${width}: the name`).toEqual(withLine.h1!.box);
    expect(without.handle!.box).toEqual(withLine.handle!.box);
    expect(without.icons!.box).toEqual(withLine.icons!.box);
    near(without.photo!.bottom - without.h1!.box.y, 112, 1);
  }
  // A long line stays inside the page, between its hairlines.
  await sized(page, 360);
  await openPublic(page, page0({ role: 'Director of Photography · Screenwriter' }));
  const long = await view(page);
  expect(long.role!.ink.x).toBeGreaterThanOrEqual(24); expect(long.role!.ink.right).toBeLessThanOrEqual(336.5);
  near(long.h1!.box.y - long.role!.row.bottom, 14, 0.6);
  expect(long.overflow).toBeLessThanOrEqual(0);
  // A page with no theme that asks for the line above gets it too (a look of any hero page), in today's lettering.
  await openPublic(page, page0({ page: 'plain', options: { roleLine: 'above', roleText: 'Actor · Producer' } }));
  const plain = await view(page);
  expect([plain.theme, plain.role!.text, plain.h1!.transform, plain.beside]).toEqual([null, 'Actor · Producer', 'none', 0]);
});

// ── 3. The icons ────────────────────────────────────────────────────────────
test('plain icons with 2, 4 and 7: glyphs of 17px in the text colour, 30px apart and centred, a 44px tap area each, links as today, inside the page', async ({ page }) => {
  for (const width of [360, 390]) {
    await sized(page, width);
    for (const n of [2, 4, 7]) {
      await openPublic(page, { blocks: [icons(n), pairs()] });
      const v = await view(page);
      const items = v.icons!.items;
      dump(`icons ${width} ${n}`, items.map((i) => [i.title, i.box.x, i.box.w, i.glyph?.box.x]));
      // Seven do not fit a 360 page: as today, the row becomes a strip that drifts (its icons twice over, inside the row).
      const drifting = items.length > n;
      expect([width, n, drifting], 'only seven at 360 drift').toEqual([width, n, width === 360 && n === 7]);
      expect(items).toHaveLength(drifting ? n * 2 : n);
      const links = items.filter((i) => i.tag === 'A');
      expect(links.slice(0, n).map((i) => i.href)).toEqual(ICONS.slice(0, n).map(([, url]) => url));
      for (const icon of items) {
        expect(icon.bg).toBe('rgba(0, 0, 0, 0)');
        expect(Math.min(icon.box.w, icon.box.h), 'tap area').toBeGreaterThanOrEqual(44);
        near(icon.glyph!.box.w, 17, 0.2); expect(icon.glyph!.color).toBe(rgb(SETS.filmmaker.text, 0.9));
      }
      for (let i = 1; i < links.length; i++) near(links[i].glyph!.box.x - links[i - 1].glyph!.box.right, 30, 0.6);
      expect(v.icons!.box.x).toBeGreaterThanOrEqual(0); expect(v.icons!.box.right).toBeLessThanOrEqual(width + 0.5);
      if (!drifting) {
        expect(items[0].box.x).toBeGreaterThanOrEqual(24); expect(items[n - 1].box.right).toBeLessThanOrEqual(width - 24 + 0.5);
        near((items[0].box.x + items[n - 1].box.right) / 2, width / 2, 1);
      }
      expect(v.overflow).toBeLessThanOrEqual(0);
    }
  }
});

// ── 4. The shade, and reading the name on it ────────────────────────────────
const NAMES = { en: { name: 'Your Name', handle: 'username' }, es: { name: 'Tu Nombre', handle: 'usuario' } } as const;
const SHADE_PAGES: Array<[string, Partial<Pin>]> = [...SET_IDS.map((id) => [id, { set: id }] as [string, Partial<Pin>]), ['a bright photo, dark page', { set: 'actor', photo: 'light' }], ['a bright photo, light page', { set: 'creator', photo: 'light' }]];
for (const [name, pin] of SHADE_PAGES) {
  test(`the shade, ${name}: the photo fades into the page's colour behind the name (clear to 42%, 80% at 64%, 93% at 80%); at 360, 390 and 430 the name reads at 3:1 and the handle at 4.5:1`, async ({ page }) => {
    const set = SETS[pin.set!];
    const who = { ...WHO };
    try {
      for (const [i, width] of [360, 390, 430].entries()) {
        const lang = LANGS[i % 2];
        Object.assign(WHO, NAMES[lang]);
        await sized(page, width);
        await openPublic(page, page0({ ...pin, lang, role: 'Actor · Producer' }));
        await settled(page);
        const shade = await shadeOf(page);
        if (!shade.drawn) throw new Error(`${name} ${width}: no shade`);
        dump(`shade ${name} ${width}`, shade);
        expect([shade.colour, shade.taps, shade.strengths], `${width}`).toEqual([rgb(set.bg), 'none', [0.8, 0.93]]);
        // From 42% of the photo down to the panel's top edge, where the panel's own colour takes over.
        near(shade.from, 0.42, 0.004); near(shade.to, shade.panelTop, 0.002);
        const turns = shade.stops.filter((s) => s > shade.from + 0.001);
        expect(turns).toHaveLength(3);
        near(turns[0], 0.64, 0.004); near(turns[1], 0.8, 0.004); near(turns[2], 1, 0.004);
        // The name and the handle: the page's text colour, with no shadow of the photo's.
        const v = await view(page);
        expect([v.h1!.color, v.h1!.shadow, v.handle!.color, v.handle!.shadow], `${width}`).toEqual([rgb(set.text), 'none', rgb(set.text, 0.76), 'none']);
        await readable(page, `credits ${name} ${lang} ${width}`);
      }
    } finally {
      Object.assign(WHO, who);
    }
  });
}

test('the shade scrolls with the name, and a full-screen page has none: its name keeps the photo\'s white and shadow', async ({ page }) => {
  await sized(page, 390);
  await openPublic(page, page0({ set: 'creator' }));
  const gapToName = () => page.evaluate(() => {
    const panel = document.querySelector<HTMLElement>('[data-testid="hero-sticky"]')!.nextElementSibling as HTMLElement;
    return Math.round(document.querySelector('[data-name-scrim] h1')!.getBoundingClientRect().top - panel.getBoundingClientRect().top);
  });
  const before = await shadeOf(page);
  const gap = await gapToName();
  await page.evaluate(() => scrollTo(0, 200));
  await page.waitForTimeout(300);
  const after = await shadeOf(page);
  if (!before.drawn || !after.drawn) throw new Error('no shade');
  // The layer is laid out inside the panel that holds the name: scrolled, both have moved together.
  expect(after.place, 'the layer keeps its place in the panel').toEqual(before.place);
  expect(after.place[0]).toBe('absolute');
  expect(await gapToName(), 'and the name keeps its place in the panel').toBe(gap);
  const theme = buildPremiumThemeJson({}, CREDITS, premiumExampleById(CREDITS, 'actor'), 'page1') as Row;
  await openPublic(page, page0({ theme: { ...savedTheme(null, { blocks: [] }), pages: { enabled: false, page1: { style: 'full_bleed', label: 'First' } }, look: theme.look } }));
  // Full screen: the panel has no colour of its own, so the layer paints nothing, and the name is the photo's white.
  const full = await shadeOf(page);
  expect(full.drawn ? full.colour : 'none', 'nothing is painted over a full-screen photo').toMatch(/^(none|rgba\(0, 0, 0, 0\))$/);
  const fv = await view(page);
  expect([fv.theme, fv.h1!.color, fv.h1!.transform]).toEqual(['creditos', 'rgb(255, 255, 255)', 'uppercase']);
});

// ── 5. The film card ────────────────────────────────────────────────────────
test('the film card: with and without the small label, the short line and the picture, nothing leaves a gap; a long title wraps; an 18+ item keeps its badge and its gate', async ({ page }) => {
  await sized(page, 360);
  const items: Row[] = [
    { label: 'Whole', badge: 'Featured', subtitle: 'A short line about it', image_url: img('demo-shoot'), url: `${FIXTURE}/a` },
    { label: 'No Label', subtitle: 'A short line about it', image_url: img('demo-dj'), url: `${FIXTURE}/b` },
    { label: 'No Line', badge: 'Featured', image_url: img('demo-photo-2'), url: `${FIXTURE}/c` },
    { label: 'No Picture', badge: 'Featured', subtitle: 'A short line about it', url: `${FIXTURE}/d` },
    { label: 'A Very Long Film Title That Wraps Onto Lines', badge: 'Official Selection X', subtitle: 'A short line that is really quite long and wraps onto a second line under the frame', image_url: img('demo-photo-4'), url: `${FIXTURE}/e` },
    { label: 'Grown-ups Only', image_url: img('demo-dj'), url: `${FIXTURE}/adult`, is_adult: true },
  ];
  await openPublic(page, { blocks: [icons(2), film(items)], set: 'creator' });
  const v = await restedView(page);
  dump('film', v.film);
  const [whole, noLabel, noLine, noPicture, long, adult] = v.film;
  expect(v.film).toHaveLength(6);
  for (const card of v.film) {
    near(card.frame.box.w, 328, 0.6);
    near(card.frame.box.w / card.frame.box.h, 358 / 150, 0.02);
    expect(card.frame.radius).toBe(2);
    expect(card.title!.box.bottom, 'the title is above the frame, not over the picture').toBeLessThanOrEqual(card.frame.box.y - 17.4);
    near(card.frame.box.y - card.title!.box.bottom, 18, 0.6);
  }
  // Cards are 36px apart, measured from what each one ends with.
  near(noLabel.box.y - whole.caption!.box.bottom, 36, 0.6);
  // No small label: the card starts with its title. No short line: it ends with its frame.
  expect([noLabel.label, noLine.caption]).toEqual([null, null]);
  near(noLabel.title!.box.y, noLabel.box.y, 0.6);
  near(noLine.box.bottom, noLine.frame.box.bottom, 0.6);
  near(noPicture.box.y - noLine.frame.box.bottom, 36, 0.6);
  // No picture: the frame keeps its shape on today's empty surface, with no veil and no ring.
  expect([noPicture.frame.kind, noPicture.picture, noPicture.veil, noPicture.ring]).toEqual(['empty', null, null, null]);
  expect(noPicture.frame.bg).not.toBe('rgba(0, 0, 0, 0)');
  // A long title and a long line wrap inside the page.
  expect(long.title!.box.h).toBeGreaterThan(60);
  expect(long.caption!.box.h).toBeGreaterThan(20);
  expect(long.label!.text).toBe('Official Selection X');
  for (const part of [long.title!, long.caption!, long.label!]) { expect(part.ink.x).toBeGreaterThanOrEqual(15.5); expect(part.ink.right).toBeLessThanOrEqual(344.5); }
  // 18+: the badge on the frame, and the address kept out of the page until the visitor confirms.
  expect(adult.adult).toBe(1);
  expect(adult.href ?? '', 'the gated address is not in the page').not.toContain('/adult');
  expect(whole.href).toBe(`${FIXTURE}/a`);
  expect(v.overflow).toBeLessThanOrEqual(0);
  expect(v.clipped).toEqual([]);
  // A tap is a click on the item, as on today's card.
  const clicks: string[] = [];
  page.on('request', (req) => { if (req.url().includes('/rpc/track_event')) clicks.push(req.postData() ?? ''); });
  await page.context().route(`${FIXTURE}/**`, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>ok</p>' }));
  const popup = page.waitForEvent('popup');
  await page.locator('.film-card').filter({ visible: true }).first().click();
  await (await popup).close();
  await expect.poll(() => clicks.length).toBeGreaterThanOrEqual(1);
});

test('a wide media frame is a look of any page: a hero page with no theme that asks for it draws film cards and wide stills, and one that does not draws today\'s', async ({ page }) => {
  await sized(page, 390);
  await openPublic(page, page0({ page: 'plain', options: { mediaFrame: 'wide' } }));
  let v = await view(page);
  expect([v.theme, v.film.length, v.stills!.tiles.length >= 3, v.squareTiles]).toEqual([null, 1, true, 0]);
  near(v.film[0].frame.box.h, 150, 0.6);
  await openPublic(page, page0({ page: 'plain' }));
  v = await view(page);
  expect([v.film.length, v.stills, v.today.wideFrames, v.today.stills]).toEqual([0, null, 0, 0]);
  expect(v.squareTiles, 'today\'s square tiles').toBeGreaterThanOrEqual(3);
  // The pairs and the credit line are looks of their own blocks: drawn with or without the frame.
  expect([v.pairs.length, v.today.billing]).toEqual([1, 1]);
});

// ── 6. Credit pairs ─────────────────────────────────────────────────────────
test('credit pairs: a long value and a long small label wrap, a link with no small label starts at the same column, and pictures and short lines are not drawn', async ({ page }) => {
  for (const width of [360, 390]) {
    await sized(page, width);
    await openPublic(page, { blocks: [icons(2), pairs([
      { label: 'Short', badge: 'Go', url: `${FIXTURE}/1` },
      { label: 'A value long enough to wrap onto a second line here', badge: 'Open', url: `${FIXTURE}/2` },
      { label: 'Value', badge: 'Extraordinarily long', url: `${FIXTURE}/3` },
      { label: 'No label', url: `${FIXTURE}/4` },
      { label: 'With extras', badge: 'Shop', subtitle: 'not drawn', image_url: img('demo-dj'), size: 'big', style_json: { fields: [{ label: 'a', value: 'b' }] }, url: `${FIXTURE}/5` },
    ])] });
    const v = await restedView(page);
    const rows = v.pairs[0].rows;
    dump(`pairs ${width}`, rows);
    expect(rows).toHaveLength(5);
    for (const r of rows) {
      expect(r.box.h).toBeGreaterThanOrEqual(48);
      near(r.value.box.x, 166, 0.6);
      expect(r.value.ink.right).toBeLessThanOrEqual(width - 16 + 0.5);
      expect([r.extras, r.bg, r.border]).toEqual([0, 'rgba(0, 0, 0, 0)', 0]);
      if (r.role) { near(r.role.baseline, r.value.baseline, 0.6); expect(r.role.ink.x).toBeGreaterThanOrEqual(15.5); expect(r.role.ink.right).toBeLessThanOrEqual(148.5 + r.role.spacing); }
    }
    near(rows[0].box.h, 48, 0.6);
    expect(rows[1].value.box.h, 'the long value is on more than one line').toBeGreaterThan(40);
    expect(rows[2].roleBox.h, 'the long label is on two lines').toBeGreaterThan(20);
    expect(rows[3].role, 'no small label').toBeNull();
    expect(await page.getByText('not drawn').count()).toBe(0);
    expect(v.overflow).toBeLessThanOrEqual(0);
    expect(v.clipped).toEqual([]);
  }
  // The block starts 36px under a block before it, whatever that block is.
  await openPublic(page, { blocks: [icons(2), billing(), pairs()] });
  const v = await restedView(page);
  near(v.pairs[0].rows[0].box.y - v.credit!.box.bottom, 36, 1);
});

// ── 7. The stills and the credit line ───────────────────────────────────────
test('the stills: a photo opens the lightbox as today; a framed photo keeps its framing; full and grid galleries are unchanged', async ({ page }) => {
  await sized(page, 390);
  const block = stills({ autoScroll: false });
  block.items![1].style_json = { crop: { x: 20, y: 10, w: 50, h: 50 } };
  await openPublic(page, { blocks: [icons(2), block] });
  let v = await restedView(page);
  expect(v.stills!.tiles).toHaveLength(3);
  expect(v.stills!.scrollable, 'the strip runs off the page and scrolls').toBe(true);
  // The framed photo: the stored window, at the tile's full width.
  const framed = await page.locator('.still-tile').filter({ visible: true }).nth(1).locator('img').evaluate((el) => { const c = (el as HTMLElement).style; return [c.width, c.left, c.objectFit]; });
  expect(framed).toEqual(['200%', '-40%', 'fill']);
  await page.locator('.still-tile').filter({ visible: true }).first().click();
  await expect(page.locator('[role="dialog"] img, .fixed.inset-0 img').filter({ visible: true }).first()).toBeVisible();
  await page.keyboard.press('Escape');
  for (const layout of ['full', 'grid']) {
    await openPublic(page, { blocks: [icons(2), stills(layout === 'full' ? { layout: undefined } : { layout })] });
    v = await view(page);
    expect([v.stills, v.today.stills], `${layout}: no stills`).toEqual([null, 0]);
  }
});

test('the credit line at 360: one centred paragraph of narrow capitals, the roles smaller; a line with no colon is all name, a name keeps its own colon; the heading is not drawn', async ({ page }) => {
  await sized(page, 360);
  await openPublic(page, { blocks: [icons(2), pairs(), billing('photography: Studio Name\nstyling: Stylist Name\n\nYour City\nmusic: Band: The Sequel')] });
  const v = await restedView(page);
  const c = v.credit!;
  dump('credit line', c);
  expect(c.roles.map((r) => r.text)).toEqual(['photography', 'styling', 'music']);
  expect(c.names.map((n) => n.text)).toEqual(['Studio Name', 'Stylist Name', 'Your City', 'Band: The Sequel']);
  for (const r of c.roles) expect([r.size, r.spacing]).toEqual([11.5, 1.61]);
  expect([c.size, c.transform, c.align, c.weight]).toEqual([16.5, 'uppercase', 'center', '300']);
  near(c.box.x, 22, 0.6); near(c.box.right, 338, 0.6);
  expect(c.box.h, 'it wraps as one paragraph').toBeGreaterThan(40);
  near(c.box.y - v.pairs[0].box.bottom, 46, 1);
  expect(await page.getByText('About', { exact: true }).filter({ visible: true }).count(), 'the saved heading is not drawn').toBe(0);
  expect(v.overflow).toBeLessThanOrEqual(0);
  expect(v.clipped).toEqual([]);
});

// ── 8. Motion ───────────────────────────────────────────────────────────────
const entrance = (page: Page) => page.evaluate(() => {
  const root = [...document.querySelectorAll<HTMLElement>('[data-look-theme="creditos"]')].find((n) => n.getBoundingClientRect().width > 0)!;
  const one = (sel: string) => { const n = root.querySelector<HTMLElement>(sel); const c = n && getComputedStyle(n); return c ? [c.animationName, c.animationDuration, c.animationDelay, c.opacity] : null; };
  return { on: root.hasAttribute('data-look-enter'), role: one('.role-above'), name: one('[data-name-scrim] > h1'), handle: one('[data-name-scrim] p:not(.role-above-line)'), icons: one('[data-icon-row]') };
});
test('motion: on the first load the line, the name, the handle and the icons fade in one after another, once; with reduced motion nothing fades', async ({ page }) => {
  await sized(page, 390);
  // Reduced motion (the harness's own setting): no animation on any of the four.
  await openPublic(page, page0({ role: 'Actor · Producer' }));
  let e = await entrance(page);
  for (const part of [e.role, e.name, e.handle, e.icons]) expect(part![0], 'reduced motion: no fade').toBe('none');
  expect((await view(page)).h1!.box.w).toBeGreaterThan(0);
  // Motion allowed: opacity only, half a second each, 0.12 s apart. (A new page load: the fade is once per load.)
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await expect(page.locator('[data-name-scrim] h1').first()).toBeVisible({ timeout: 30_000 });
  e = await entrance(page);
  expect(e.on).toBe(true);
  expect([e.role, e.name, e.handle, e.icons].map((p) => p!.slice(0, 3))).toEqual([
    ['credits-enter', '0.5s', '0s'], ['credits-enter', '0.5s', '0.12s'], ['credits-enter', '0.5s', '0.24s'], ['credits-enter', '0.5s', '0.36s'],
  ]);
  const keyframes = await page.evaluate(() => {
    for (const sheet of document.styleSheets) {
      let rules: CSSRuleList; try { rules = sheet.cssRules; } catch { continue; }
      const walk = (list: CSSRuleList): string | null => { for (const r of list) { if (r instanceof CSSKeyframesRule && r.name === 'credits-enter') return r.cssText; const inner = (r as CSSGroupingRule).cssRules; if (inner) { const hit = walk(inner); if (hit) return hit; } } return null; };
      const hit = walk(rules); if (hit) return hit;
    }
    return null;
  });
  expect(keyframes!.replace(/\s+/g, ' '), 'opacity only').toMatch(/^@keyframes credits-enter \{ (0%|from) \{ opacity: 0; \} \}$/);
  // It is over, and it does not come back on a re-render (the clock is frozen: let its timer run).
  await page.clock.runFor(2000);
  await expect.poll(async () => (await entrance(page)).on).toBe(false);
  await page.setViewportSize({ width: 400, height: 844 });
  await page.waitForTimeout(300);
  e = await entrance(page);
  expect([e.on, e.name![0]]).toEqual([false, 'none']);
});

// ── 9. The canvas ───────────────────────────────────────────────────────────
test('the canvas draws the Credits page at the same sizes: the line, the name, the handle, the icons, the film card, the pairs, the stills and the credit line; it never fades; opening it writes nothing', async ({ page }) => {
  await sized(page, 1440);
  const canvas = await openCanvas(page, page0({ set: 'actor', role: 'Actor · Producer' }));
  const v = await restedView(page);
  dump('canvas', v);
  const W = v.frame.w;
  expect([v.theme, v.enter]).toEqual(['creditos', 0]);
  expect(v.h1).toMatchObject({ text: 'Your Name', transform: 'uppercase', weight: '400', color: rgb(SETS.actor.text) });
  expect(v.h1!.font).toContain('Playfair Display');
  near(v.h1!.size, Math.min(40, (W - 48) * 0.0994), 0.3);
  near(v.photo!.bottom - v.h1!.box.y, 112, 1);
  expect(v.role!.text).toBe('Actor · Producer');
  near(v.h1!.box.y - v.role!.row.bottom, 14, 0.6);
  expect(v.handle).toMatchObject({ text: '@username', size: 15.5, style: 'italic', color: rgb(SETS.actor.text, 0.76) });
  expect(await shadeOf(page)).toMatchObject({ drawn: true, colour: rgb(SETS.actor.bg) });
  const links = v.icons!.items.filter((i) => i.glyph && Math.abs(i.glyph.box.w - 17) < 0.3);
  expect(links.length, 'the four icons as plain 17px glyphs').toBeGreaterThanOrEqual(4);
  near(links[1].glyph!.box.x - links[0].glyph!.box.right, 30, 0.6);
  expect(v.film).toHaveLength(1);
  expect(v.film[0].title).toMatchObject({ text: 'Video Title', size: 32, style: 'italic' });
  near(v.film[0].frame.box.w / v.film[0].frame.box.h, 358 / 150, 0.02);
  expect(v.pairs[0].rows.map((r) => r.value.text)).toEqual(['First Link', 'Second Link', 'Third Link', 'Fourth Link', 'Fifth Link']);
  for (const r of v.pairs[0].rows) { near(r.roleBox.w, 132, 0.6); expect(r.value.size).toBe(19.5); }
  near(v.stills!.tiles[0].box.w / v.stills!.tiles[0].box.h, 250 / 105, 0.02);
  expect(v.credit!.names.map((n) => n.text)).toEqual(['Your Name', 'Your City']);
  expect(v.overflow).toBeLessThanOrEqual(0);
  expect(canvas.sent, 'opening the editor writes nothing').toEqual([]);
});

// ── 10. The editors ─────────────────────────────────────────────────────────
const save = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true });
const fitsPanel = (page: Page) => panel(page).evaluate((el) => {
  const box = el.getBoundingClientRect();
  return [...el.querySelectorAll('button, input, textarea, p, label, span')].filter((n) => {
    const r = n.getBoundingClientRect();
    return r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5);
  }).map((n) => (n.textContent ?? '').slice(0, 30));
});
const blockWrites = (canvas: World) => canvas.sent.filter((s) => s.table === 'blocks' && s.method === 'PATCH');
/** The canvas under the panel, visible or not: what the first block of that kind is drawn as right now. */
const canvasLinks = (page: Page) => page.evaluate(() => {
  const el = [...document.querySelectorAll('[data-link-style]')].find((e) => !e.closest('[data-testid="link-style-preview"]') && !e.closest('.fixed.top-16') && e.getBoundingClientRect().width > 0);
  return el ? el.getAttribute('data-link-style') : 'buttons';
});
const canvasText = (page: Page) => page.evaluate(() => {
  const el = [...document.querySelectorAll('[data-text-display]')].find((e) => !e.closest('.fixed.top-16') && e.getBoundingClientRect().width > 0);
  return el ? el.getAttribute('data-text-display') : 'text';
});
const linkTile = (page: Page, style: string) => panel(page).getByTestId(`link-style-${style}`);
const textStyle = (page: Page, value: 'text' | 'ticker' | 'billing') => panel(page).getByTestId(`text-style-${value}`);
const plainLinks = (): FixtureBlock => ({ type: 'links', title: { heading: 'Mine', style: { size: 'small' } }, items: pairs().items });

for (const lang of LANGS) {
  test(`${lang}: the Links style choice has "${WORDS[lang].linkNames[4]}" with a small preview: picked, the canvas follows; saved into the title beside what is there; a link's label box is "${WORDS[lang].smallLabel}" and there is no feature switch; it fits the panel at 360`, async ({ page }) => {
    const L = WORDS[lang];
    await sized(page, 360);
    const canvas = await openCanvas(page, { blocks: [icons(2), plainLinks()], lang, page: 'plain' });
    expect(await canvasLinks(page)).toBe('buttons');
    await openBlockEditor(page, L.links);
    for (const [i, style] of (['buttons', 'index', 'wallet', 'grouped', 'credits'] as const).entries()) {
      await expect(linkTile(page, style)).toContainText(L.linkNames[i]);
    }
    await expect(panel(page).getByTestId('link-style-lock')).toHaveCount(0);
    const tile = linkTile(page, 'credits');
    await tile.scrollIntoViewIfNeeded();
    expect(await tile.evaluate((el) => [...el.querySelectorAll('span')].filter((s) => s.getBoundingClientRect().height > 0 && s.getBoundingClientRect().height <= 9).length), 'the small preview: three rows of a label and a value').toBeGreaterThanOrEqual(6);
    expect(await fitsPanel(page), 'nothing runs past the panel').toEqual([]);
    await tile.click();
    await expect(tile).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => canvasLinks(page)).toBe('credits');
    expect(canvas.sent, 'a pick alone saves nothing').toEqual([]);
    await save(page, L.save).click();
    await expect.poll(() => blockWrites(canvas).length).toBe(1);
    expect(JSON.parse(blockWrites(canvas)[0].body.title)).toEqual({ heading: 'Mine', style: { size: 'small' }, display: 'credits' });
    expect(canvas.sent.filter((s) => s.table === 'pages'), 'the page itself is not written').toEqual([]);
  });

  test(`${lang}: a Credits link's editor calls its label "${WORDS[lang].smallLabel}", holds 20 letters, and has no feature switch; it fits the panel at 360`, async ({ page }) => {
    const L = WORDS[lang];
    await sized(page, 360);
    await openCanvas(page, { blocks: [icons(2), pairs()], lang });
    const row = page.locator('.credit-pair [data-link-title]').filter({ visible: true }).filter({ hasText: 'Second Link' }).first();
    await row.scrollIntoViewIfNeeded();
    await row.click();
    await expect(panel(page).getByTestId('link-detail-save')).toBeVisible({ timeout: 15_000 });
    await panelSettled(page);
    const box = panel(page).getByTestId('link-right-label');
    await expect(box).toHaveValue('Shop');
    await expect(box).toHaveAttribute('maxlength', '20');
    await expect(panel(page).getByText(L.smallLabel, { exact: true })).toBeVisible();
    await expect(panel(page).getByTestId('link-feature')).toHaveCount(0);
    await expect(panel(page).getByTestId('link-subtitle')).toHaveCount(0);
    expect(await fitsPanel(page), 'nothing runs past the panel').toEqual([]);
  });

  test(`${lang}: the Text editor's Style has a third choice, "${WORDS[lang].textStyles[2]}": picked, one box of lines with its helper line, the canvas follows; saved beside what is there; it fits the panel at 360`, async ({ page }) => {
    const L = WORDS[lang];
    await sized(page, 360);
    const canvas = await openCanvas(page, { blocks: [icons(2), pairs(), billing('photography: Studio Name\nYour City', null)], lang, page: 'plain' });
    expect(await canvasText(page)).toBe('text');
    await openBlockEditor(page, L.text);
    const p = panel(page);
    for (const [i, value] of (['text', 'ticker', 'billing'] as const).entries()) {
      await expect(textStyle(page, value)).toHaveText(L.textStyles[i]);
      expect(await textStyle(page, value).locator('.truncate').evaluate((el) => el.scrollWidth <= el.clientWidth), `${L.textStyles[i]} is not cut short`).toBe(true);
    }
    await expect(p.getByTestId('text-style-lock')).toHaveCount(0);
    await expect(textStyle(page, 'text')).toHaveAttribute('aria-pressed', 'true');
    // Two to a row in the panel: the third choice starts a second row, the same size as the others.
    const boxes = await Promise.all((['text', 'ticker', 'billing'] as const).map((value) => textStyle(page, value).boundingBox()));
    expect(boxes[2]!.y).toBeGreaterThan(boxes[0]!.y + boxes[0]!.height - 1);
    near(boxes[2]!.x, boxes[0]!.x, 1); near(boxes[2]!.width, boxes[0]!.width, 1); near(boxes[2]!.height, boxes[0]!.height, 1);
    await expect(p.getByTestId('text-credit-note')).toHaveCount(0);
    // (The panel is measured below, as a Credit line. Text's own styling box is today's, and not this spec's.)

    await textStyle(page, 'billing').click();
    await expect(textStyle(page, 'billing')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => canvasText(page)).toBe('billing');
    await expect(p.getByTestId('text-credit-note')).toHaveText(L.creditHelp);
    await expect(p.getByTestId('text-strip-note')).toHaveCount(0);
    await expect(p.locator('#text-block-body')).toHaveValue('photography: Studio Name\nYour City');
    await expect(p.locator('input[maxlength]').filter({ visible: true }), 'the heading box is put away, as on a Moving strip').toHaveCount(0);
    expect(await fitsPanel(page)).toEqual([]);
    expect(canvas.sent, 'a pick alone saves nothing').toEqual([]);

    await save(page, L.save).click();
    await expect.poll(() => blockWrites(canvas).length).toBe(1);
    const written = JSON.parse(blockWrites(canvas)[0].body.title);
    expect([written.heading, written.body, written.display]).toEqual(['About', 'photography: Studio Name\nYour City', 'billing']);
  });

  test(`${lang}: the Featured Media editor has "${WORDS[lang].smallLabel}" and "${WORDS[lang].shortLine}": typed, they reach the save beside the title and the link, and an emptied box is saved as nothing; it fits the panel at 360`, async ({ page }) => {
    const L = WORDS[lang];
    await sized(page, 360);
    const canvas = await openCanvas(page, { blocks: [icons(2), film([{ label: 'Video Title', subtitle: 'An old line', image_url: img('demo-shoot'), url: `${FIXTURE}/video` }])], lang });
    await openBlockEditor(page, L.media);
    const p = panel(page);
    // (An item with a link is folded: open it.)
    await p.locator('button:has(svg.lucide-chevron-down)').first().click();
    const label = p.getByTestId('media-small-label');
    const line = p.getByTestId('media-short-line');
    await expect(p.getByText(L.smallLabel, { exact: true })).toBeVisible();
    await expect(p.getByText(L.shortLine, { exact: true })).toBeVisible();
    await expect(label).toHaveValue('');
    await expect(line).toHaveValue('An old line');
    await expect(label).toHaveAttribute('maxlength', '20');
    await expect(line).toHaveAttribute('maxlength', '100');
    expect(await fitsPanel(page), 'nothing runs past the panel').toEqual([]);
    await label.fill('  Coming soon ');
    await line.fill('');
    await save(page, L.save).click();
    await expect.poll(() => canvas.sent.filter((s) => s.table === 'block_items' && s.method === 'PATCH').length).toBeGreaterThanOrEqual(1);
    const write = canvas.sent.find((s) => s.table === 'block_items' && s.method === 'PATCH')!;
    expect(write.body).toMatchObject({ label: 'Video Title', url: `${FIXTURE}/video`, badge: 'Coming soon', subtitle: null });
  });
}

test('Free: Credits and the Credit line each carry a lock, a tap raises its upsell and writes nothing; saved ones stay picked and locked, and the canvas shows what visitors get', async ({ page }) => {
  await sized(page, 390);
  for (const lang of LANGS) {
    const L = WORDS[lang];
    let canvas = await openCanvas(page, { blocks: [icons(2), plainLinks()], plan: 'free', lang, page: 'plain' });
    await openBlockEditor(page, L.links);
    await expect(linkTile(page, 'credits').getByTestId('link-style-lock')).toHaveCount(1);
    await expect(panel(page).getByTestId('link-style-lock')).toHaveCount(5);
    await linkTile(page, 'credits').click();
    await expect(toast(page).filter({ hasText: L.linksPro }).first()).toBeVisible();
    await expect(linkTile(page, 'buttons')).toHaveAttribute('aria-pressed', 'true');
    expect(await canvasLinks(page)).toBe('buttons');
    expect(canvas.sent).toEqual([]);
    expect(canvas.checkouts(), 'no checkout is started').toBe(0);

    canvas = await openCanvas(page, { blocks: [icons(2), billing('a: b', null)], plan: 'free', lang, page: 'plain' });
    await openBlockEditor(page, L.text);
    await expect(textStyle(page, 'billing').getByTestId('text-style-lock')).toHaveCount(1);
    await expect(textStyle(page, 'ticker').getByTestId('text-style-lock')).toHaveCount(1);
    await expect(textStyle(page, 'text').getByTestId('text-style-lock')).toHaveCount(0);
    expect(await textStyle(page, 'billing').locator('.truncate').evaluate((el) => el.scrollWidth <= el.clientWidth), 'the name fits beside its lock').toBe(true);
    await textStyle(page, 'billing').click();
    await expect(toast(page).filter({ hasText: L.piecesPro }).first()).toBeVisible();
    await expect(textStyle(page, 'text')).toHaveAttribute('aria-pressed', 'true');
    await expect(save(page, L.save)).toBeDisabled();
    expect(await canvasText(page)).toBe('text');
    expect(canvas.sent).toEqual([]);
    expect(canvas.checkouts()).toBe(0);
    // The two Featured Media boxes are there on every plan.
    canvas = await openCanvas(page, { blocks: [icons(2), film()], plan: 'free', lang, page: 'plain' });
    await openBlockEditor(page, L.media);
    await panel(page).locator('button:has(svg.lucide-chevron-down)').first().click();
    await expect(panel(page).getByTestId('media-small-label')).toHaveValue('Featured');
    await expect(panel(page).getByTestId('media-short-line')).toHaveValue('A short line about it');
  }
  // Lapsed: both were saved on Pro.
  const canvas = await openCanvas(page, page0({ plan: 'free' }));
  const v = await view(page);
  expect([v.theme, v.today.styled, v.today.billing, v.today.wideFrames, v.today.stills, v.today.above], 'the canvas shows what visitors get').toEqual([null, 0, 0, 0, 0, 0]);
  await openBlockEditor(page, 'Text');
  await expect(textStyle(page, 'billing')).toHaveAttribute('aria-pressed', 'true');
  await expect(textStyle(page, 'billing').getByTestId('text-style-lock')).toHaveCount(1);
  await expect(save(page, 'Save')).toBeDisabled();
  expect(canvas.sent, 'the saved choice is not rewritten').toEqual([]);
});

// ── 11. A Free owner's visitors ─────────────────────────────────────────────
const FREE_PAGES: Array<[string, Partial<Pin>]> = [
  ['actor', { set: 'actor' }], ['musician', { set: 'musician' }], ['filmmaker', { set: 'filmmaker' }], ['creator', { set: 'creator' }],
  ['a pale photo, dark page', { set: 'actor', photo: 'light' }], ['a pale photo, light page', { set: 'creator', photo: 'light' }],
];
for (const [name, pin] of FREE_PAGES) {
  test(`a Free owner's visitors, ${name}: today's page (normal lettering, today's handle and icons, buttons, 16:9 media cards, square tiles, the credit line as plain text), the name and handle readable at 360, 390 and 430; nothing saved is rewritten`, async ({ page }) => {
    const sent: string[] = [];
    page.on('request', (req) => { if (MUTATING.has(req.method()) && /\/rest\/v1\/(pages|blocks|block_items|profiles)/.test(req.url())) sent.push(`${req.method()} ${new URL(req.url()).pathname}`); });
    for (const width of [360, 390, 430]) {
      await sized(page, width);
      await openPublic(page, page0({ plan: 'free', role: 'Actor · Producer', ...pin }));
      const v = await view(page);
      dump(`free ${name} ${width}`, { h1: v.h1, handle: v.handle, today: v.today });
      // No theme: no wide lettering, no line above, no film card, no pairs, no stills, no credit line.
      expect([v.theme, v.role, v.film.length, v.pairs.length, v.stills, v.credit], `${width}`).toEqual([null, null, 0, 0, null, null]);
      expect(v.today).toMatchObject({ styled: 0, wideFrames: 0, stills: 0, billing: 0, above: 0 });
      expect(v.h1).toMatchObject({ text: 'Your Name', transform: 'none', size: 28 });
      expect(v.h1!.spacing).toBeLessThan(1);
      expect(v.handle).toMatchObject({ text: '@username', style: 'normal', size: 14 });
      expect(v.handle!.font).not.toContain('Source Serif');
      expect((await shadeOf(page)).drawn, 'no shade on a page without the theme').toBe(false);
      // Today's icons (their circles), today's buttons, a 16:9 media card with its heading, square tiles, plain text.
      expect(v.icons!.items.filter((i) => i.tag === 'A' && i.bg !== 'rgba(0, 0, 0, 0)').length, 'today\'s icon circles').toBe(4);
      for (const title of ['First Link', 'Fifth Link', 'Video Title']) await expect(page.getByText(title, { exact: true }).filter({ visible: true }).first()).toBeVisible();
      expect(v.today.mediaCards, 'a 16:9 media card').toBeGreaterThanOrEqual(1);
      expect(v.squareTiles, 'square gallery tiles').toBeGreaterThanOrEqual(3);
      await expect(page.getByText('a page by: Your Name', { exact: false }).filter({ visible: true }).first(), 'the credit line as the text that was typed').toBeVisible();
      expect(v.overflow).toBeLessThanOrEqual(0);
      await readable(page, `free ${name} ${width}`);
    }
    expect(sent, 'the visitor read writes nothing').toEqual([]);
  });
}
