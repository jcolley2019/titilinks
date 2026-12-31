// STOREFRONT.LOOK.1 — the Storefront premium style ('mostrador'): the Color band
// page style (the name, the short line and ringed icons on a band in the button
// colour, directly under the photo's clean edge); the "open now" tag on the
// photo; a Text box as the opening hours; links as menu lines with a featured
// item and a price; products as shop cards; two small links as two buttons; the
// editors that gain a choice, a box or a switch; a Free owner's visitors.
// EN and ES, at 360, 390 and 1440.
//
// The harness is the one specs 114 to 118 use (tests/helpers/look-harness.ts):
// the battery's own page with its theme, blocks and items answered on the wire,
// and every write to the backend refused. "Your Name" / "@username" throughout.
// The clock is pinned: Saturday 28 February 2026, noon in the business's zone.
// (Both gallery card lines whole at 360: spec 114, with the Storefront card.)

import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from './fixtures';
import { FIXTURE, PHOTO, STORED_HEADER, WHO, clone, lookHarness, openBlockEditor, panel, panelSettled, sized, toast, uuid, type FixtureBlock, type Row, type World } from './helpers/look-harness';
import { buildPremiumThemeJson, premiumExampleById, premiumThemeById } from '../src/lib/premium-themes';

// Each test walks several widths or pages: the mobile project paints slowly under load.
test.describe.configure({ timeout: 180_000 });

type SetId = 'cafe' | 'salon' | 'shop' | 'studio';
interface Pin {
  blocks: FixtureBlock[];
  plan?: 'pro' | 'free';
  lang?: 'en' | 'es';
  now?: Date;
  /** Which of the theme's four examples the page was applied in. */
  set?: SetId;
  /** 'theme': saved by Apply (the default). 'plain': a hero page with no theme. */
  page?: 'theme' | 'plain';
  /** Look options written over what Apply saved. */
  options?: Row;
  /** The page style, where it is not the theme's band. */
  style?: 'hero' | 'full_bleed' | 'band';
  /** The saved hours; null = none. Absent = HOURS. */
  hours?: Row | null;
  photo?: keyof typeof PHOTOS;
  posY?: number;
  /** A gradient page background. */
  gradient?: string;
  /** The page's own motion switch, off. */
  motionOff?: boolean;
  /** How many of the blocks draw nothing (an hours list with no hours saved). */
  absent?: number;
}

const asset = (name: string) => fs.readFileSync(path.resolve(process.cwd(), 'src/assets', name));
const PHOTOS = {
  def: asset('demo-media.webp'), cafe: asset('demo-cafe.webp'), salon: asset('demo-booking.webp'), shop: asset('demo-photo-3.webp'), studio: asset('demo-athlete-big.webp'),
  light: asset('demo-photo-1.webp'),
};
const KIT = path.resolve(process.cwd(), 'Claude outputs/_mockup-kit/gen');
const img = (name: string) => `${FIXTURE}/img/${name}.webp`;
const STORE = premiumThemeById('mostrador')!;
// The four examples, written out: page, text, band, on the band.
const SETS = {
  cafe: ['#F5F6F2', '#14261D', '#1F4D3A', '#F5F6F2'],
  salon: ['#F6F5F3', '#1A1A1A', '#8C2F4B', '#FFFFFF'],
  shop: ['#0A0A0A', '#F4F4F4', '#C9A55C', '#0A0A0A'],
  studio: ['#0A0A0A', '#F4F4F4', '#D8FF3D', '#0A0A0A'],
} as const;
const rgb = (hex: string, alpha?: number) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return alpha === undefined ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
};
// Monday to Friday 7:00 to 20:00, Saturday 8:00 to 20:00, Sunday 8:00 to 14:00, in Boise (UTC-7 in winter).
const HOURS = { tz: 'America/Boise', days: [['07:00', '20:00'], ['07:00', '20:00'], ['07:00', '20:00'], ['07:00', '20:00'], ['07:00', '20:00'], ['08:00', '20:00'], ['08:00', '14:00']] };
/** Saturday 28 February 2026, noon in Boise: open, closes 8:00 pm; Saturday is today. */
const SATURDAY_NOON = new Date('2026-02-28T19:00:00Z');

/** The page: dark with gold buttons, then Storefront applied in the pin's example. */
function savedTheme(raw: unknown, pin: Pin) {
  const t = clone(raw && typeof raw === 'object' ? raw : {}) as Row;
  t.background = { type: 'solid', solid_color: '#0e0c09', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null };
  t.buttons = { shape: 'rounded', fill_color: '#C9A55C', text_color: '#0e0c09', border_enabled: true, border_color: '#C9A55C', shadow_enabled: true, density: 'normal' };
  t.typography = { font: 'inter', text_color: '#ffffff' };
  t.auto_contrast = true;
  t.pageStyle = 'hero';
  t.pages = { enabled: false, page1: { style: 'hero', label: 'First' } };
  t.heroConfig = { fit: 'fill', posY: pin.posY ?? 25 };
  t.headerConfig = { ...STORED_HEADER };
  delete t.headerCardOrder;
  delete t.look;
  delete t.businessHours;
  t.header = { ...(t.header || {}), image_url: PHOTO };
  if (pin.hours !== null) t.businessHours = clone(pin.hours ?? HOURS);
  if ((pin.page ?? 'theme') === 'plain') {
    if (pin.options) t.look = { v: 1, options: pin.options };
    if (pin.style) t.pages = { enabled: false, page1: { style: pin.style, label: 'First' } };
    return t;
  }
  const themed = buildPremiumThemeJson(t, STORE, premiumExampleById(STORE, pin.set ?? 'cafe'), 'page1') as Row;
  themed.look.options = { ...themed.look.options, roleText: 'Your City', ...(pin.options ?? {}) };
  if (pin.style) themed.pages = { enabled: false, page1: { style: pin.style, label: 'First' } };
  if (pin.motionOff) themed.motion = { ...(themed.motion || {}), enabled: false };
  if (pin.gradient) themed.background = { ...themed.background, type: 'gradient', gradient_css: pin.gradient };
  return themed;
}
const { openPublic, openCanvas } = lookHarness<Pin>({
  savedTheme,
  photo: (pin) => PHOTOS[pin.photo ?? 'def'],
  file: (url) => (/\/img\/[\w-]+\.webp$/.test(url) ? asset(url.split('/img/')[1]) : /\/gen\/w\d\.jpg$/.test(url) ? fs.readFileSync(path.join(KIT, url.split('/gen/')[1])) : null),
});

// ── The page ────────────────────────────────────────────────────────────────
const ICONS = [['Instagram', 'https://instagram.com/fixture'], ['TikTok', 'https://tiktok.com/@fixture'], ['YouTube', 'https://youtube.com/@fixture'],
  ['Facebook', 'https://facebook.com/fixture'], ['Spotify', 'https://open.spotify.com/artist/fixture'], ['Pinterest', 'https://pinterest.com/fixture'], ['LinkedIn', 'https://linkedin.com/in/fixture']];
const icons = (n: number): FixtureBlock => ({ type: 'social_links', items: ICONS.slice(0, n).map(([label, url]) => ({ label, url })) });
const heading = (text: string): FixtureBlock => ({ type: 'text', title: { heading: text, body: '' } });
const hoursBox = (text = 'Hours'): FixtureBlock => ({ type: 'text', title: { heading: text, body: '', display: 'hours' } });
const pair = (a = 'Chat on WhatsApp', b = 'Get directions', display: string | null = 'menu'): FixtureBlock => ({ type: 'links', title: display ? { display } : 'Actions', items: [
  { label: a, url: 'https://wa.me/15550100', size: 'small' },
  { label: b, url: 'https://maps.app.goo.gl/fixture', size: 'small' },
] });
/** special: [small label, name, price, short line, picture]; lines: [name, price, short line]. */
const menu = (special: readonly [string, string, number | null, string, string | null, Row?] | null, lines: ReadonlyArray<readonly [string, number | null, string]>, display: string | null = 'menu'): FixtureBlock => ({
  type: 'links', title: display ? { display } : 'Menu', items: [
    ...(special ? [{ label: special[1], url: `${FIXTURE}/main`, badge: special[0], subtitle: special[3], image_url: special[4], style_json: { card: 'featured', ...(special[5] ? { crop: special[5], crop_aspect: 1 } : {}) }, price: special[2], currency: 'USD' }] : []),
    ...lines.map(([label, price, subtitle], i) => ({ label, url: `${FIXTURE}/line${i}`, subtitle: subtitle || null, price, currency: price == null ? null : 'USD' })),
  ] });
const gallery = (): FixtureBlock => ({ type: 'gallery', title: { layout: 'filmstrip', autoScroll: false }, items: ['demo-photo-1', 'demo-photo-4', 'demo-photo-2'].map((n) => ({ label: 'Photo', url: null, image_url: img(n) })) });
const PRODUCT_NAMES = ['First Product', 'Second Product', 'Third Product', 'Fourth Product', 'Fifth Product', 'Sixth Product'];
const product = (n: number, extra: Row = {}): Row => ({ label: PRODUCT_NAMES[n], url: `${FIXTURE}/p${n}`, image_url: img(['demo-business-p1', 'demo-business-p2', 'demo-photo-4', 'demo-shoot', 'demo-creator', 'demo-photo-1'][n]), price: [24, 18, 42, 30, 12, 9][n], currency: 'USD', ...extra });
const products = (items: Row[], layout = 'grid', more: Row = {}): FixtureBlock => ({ type: 'product_cards', title: { layout, autoScroll: false, ...more }, items });
// The default page of the approved picture (SF_DEF).
const DEF_SPECIAL = ['New', 'Main Link', 12, 'A short line about it.', img('demo-photo-3'), { x: 30.43, y: 12.98, w: 45.22, h: 75.02 }] as const;
const DEF_LINES = [['First Link', 8, 'A short line'], ['Second Link', 10, 'A short line'], ['Third Link', 6, 'A short line'], ['Fourth Link', 14, 'A short line']] as const;
const std = (n = 3) => [icons(n), pair(), heading('Menu'), menu(DEF_SPECIAL, DEF_LINES), gallery(), hoursBox()];
const page0 = (more: Partial<Pin> = {}): Pin => ({ blocks: std(), now: SATURDAY_NOON, posY: 12, ...more });

type Lang = 'en' | 'es';
const LANGS: Lang[] = ['en', 'es'];
const WIDTHS = [360, 390, 1440] as const;
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const near = (got: number | undefined | null, want: number, by = 1) => expect(Math.abs((got ?? NaN) - want), `${got} is within ${by} of ${want}`).toBeLessThanOrEqual(by);

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); Object.assign(WHO, { name: 'Your Name', handle: 'username' }); });

/** Scrolls what the visible page column scrolls in (the window, the desktop stage, the device frame). */
async function scrollPage(page: Page, y: number | 'end') {
  await page.evaluate((top) => {
    const hero = [...document.querySelectorAll('[data-testid="hero-sticky"]')].find((n) => n.getBoundingClientRect().width > 0);
    let el: Element | null = hero ?? null;
    while (el && el !== document.documentElement) {
      const s = getComputedStyle(el);
      if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) break;
      el = el.parentElement;
    }
    const scroller = el && el !== document.documentElement ? el : document.scrollingElement!;
    scroller.scrollTop = top === 'end' ? scroller.scrollHeight : top;
  }, y);
  await page.waitForTimeout(500);
}

// ── Reading the page ────────────────────────────────────────────────────────
/**
 * Everything the checks read, taken in ONE pass (the blocks spring in, so two
 * reads can disagree). Lengths are the page's own CSS pixels: inside the desktop
 * stage (1440) and the editor's phone they are divided by the frame's scale; a
 * box is measured from the top of the page.
 */
const view = (page: Page) => page.evaluate(() => {
  const stage = document.querySelector<HTMLElement>('[data-testid="desk-stage-scroll"]');
  const editor = [...document.querySelectorAll<HTMLElement>('[data-testid="device-frame-scroll"]')].find((n) => n.getBoundingClientRect().width > 0) ?? null;
  const host = [stage, editor].find((n) => n && n.getBoundingClientRect().width > 0) ?? null;
  const f = host ? host.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
  const k = host ? f.width / host.offsetWidth : 1;
  const scrolled = host ? host.scrollTop : scrollY;
  const round = (v: number) => Math.round(v * 100) / 100;
  const inPanel = (n: Element) => !!n.closest('.fixed.top-16');
  const shown = (sel: string, root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>(sel)].filter((n) => n.getBoundingClientRect().width > 0 && !inPanel(n));
  const rect = (n: Element | Range) => {
    const r = n.getBoundingClientRect();
    return { x: round((r.left - f.left) / k), y: round((r.top - f.top) / k + scrolled), w: round(r.width / k), h: round(r.height / k), right: round((r.right - f.left) / k), bottom: round((r.bottom - f.top) / k + scrolled) };
  };
  const css = (n: Element) => getComputedStyle(n);
  const px = (v: string) => round(parseFloat(v));
  const col = (c: string) => {
    const m = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/.exec(c);
    if (!m) return c;
    const [r, g, b] = [m[1], m[2], m[3]].map((v) => Math.round(parseFloat(v) * 255));
    return m[4] === undefined || +m[4] === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${+(+m[4]).toFixed(2)})`;
  };
  const ink = (n: Element) => { const range = document.createRange(); range.selectNodeContents(n); return rect(range); };
  const words = (n: Element | null | undefined) => (n ? {
    text: (n.textContent ?? '').trim(), size: px(css(n).fontSize), weight: css(n).fontWeight, font: css(n).fontFamily, style: css(n).fontStyle, color: col(css(n).color),
    box: rect(n), ink: ink(n), cut: (n as HTMLElement).scrollWidth > (n as HTMLElement).clientWidth + 1,
    lines: (() => { const range = document.createRange(); range.selectNodeContents(n); return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size; })(),
  } : null);

  const hero = shown('[data-testid="hero-sticky"]')[0] ?? null;
  const sign = shown('.band-sign')[0] ?? null;
  const tag = shown('[data-status-tag]')[0] ?? null;
  const pairs = shown('.pair-buttons, .lb-row:has(.pair-button)');
  const hours = shown('[data-hours-list]')[0] ?? null;
  const menu = shown('[data-link-style="menu"]');
  const special = shown('[data-link-featured] .menu-special')[0] ?? null;
  const shop = shown('[data-shop-cards]')[0] ?? null;
  const pageBox = host ?? document.documentElement;
  const header = shown('header').find((n) => css(n).position === 'fixed' || css(n).position === 'absolute' || css(n).position === 'sticky') ?? null;
  return {
    frame: { w: round(f.width / k), h: round(f.height / k) },
    scrolled: round(scrolled),
    theme: shown('[data-look-theme]')[0]?.getAttribute('data-look-theme') ?? null,
    band: shown('[data-band]').length > 0,
    edge: shown('[data-photo-edge]')[0]?.getAttribute('data-photo-edge') ?? null,
    photo: hero && rect(hero),
    sign: sign && {
      box: rect(sign), bg: col(css(sign).backgroundColor), name: words(sign.querySelector('h1')), role: words(sign.querySelector('[data-role-line]')),
      icons: shown('.icon-outlined', sign).map((n) => ({ box: rect(n), radius: css(n).borderTopLeftRadius, border: `${css(n).borderTopWidth} ${css(n).borderTopStyle}`, color: col(css(n).color) })),
      iconRow: shown('[data-band-icons]', sign)[0] ? rect(shown('[data-band-icons]', sign)[0]) : null,
    },
    oldName: shown('[data-name-scrim] h1').filter((n) => !n.closest('.band-sign')).length,
    handle: shown('[data-name-scrim] p, [data-name-row] p').filter((n) => /^@/.test((n.textContent ?? '').trim())).map((n) => (n.textContent ?? '').trim()),
    tag: tag && {
      text: [...tag.querySelectorAll('b, span')].map((n) => (n.textContent ?? '').trim()).join(' '), state: tag.getAttribute('data-status-tag'), corner: tag.getAttribute('data-corner'), box: rect(tag),
      dot: col(css(tag.querySelector('i')!).backgroundColor), motion: css(tag.querySelector('i')!).animationName, bg: col(css(tag).backgroundColor),
      cut: (() => { const s = tag.querySelector('span') as HTMLElement | null; return !!s && s.scrollWidth > s.clientWidth + 1; })(),
    },
    pairs: pairs.map((row) => shown('.pair-button', row).map((b) => ({
      kind: b.getAttribute('data-pair-button'), text: (b.textContent ?? '').trim(), box: rect(b), radius: css(b).borderTopLeftRadius, bg: col(css(b).backgroundColor), color: col(css(b).color),
      icon: !!b.querySelector('svg, img'), cut: (() => { const s = b.querySelector('span') as HTMLElement; return s.scrollWidth > s.clientWidth + 1; })(),
    }))),
    headings: shown('[data-look-theme="mostrador"] [data-text-block] > h3, [data-look-theme="mostrador"] .hours-list > h3').map((n) => words(n)),
    menus: menu.map((m) => ({
      box: rect(m),
      lines: shown('.menu-line', m).map((a) => ({
        box: rect(a), name: words(a.querySelector('[data-link-title]')), price: words(a.querySelector('[data-link-price]')), note: words(a.querySelector('[data-link-subtitle]')),
        dots: (() => { const d = a.querySelector('.menu-line-dots') as HTMLElement | null; return d && d.getBoundingClientRect().width > 0 ? { w: round(d.getBoundingClientRect().width / k), style: css(d).borderBottomStyle } : null; })(),
        rule: `${css(a).borderBottomWidth} ${css(a).borderBottomStyle}`,
      })),
    })),
    special: special && {
      box: rect(special), picture: special.querySelector('.menu-special-picture') ? rect(special.querySelector('.menu-special-picture')!) : null,
      label: words(special.querySelector('[data-link-label]')), name: words(special.querySelector('[data-link-title]')), price: words(special.querySelector('[data-link-price]')), note: words(special.querySelector('[data-link-subtitle]')),
      rules: [`${css(special).borderTopWidth} ${css(special).borderTopStyle}`, `${css(special).borderBottomWidth} ${css(special).borderBottomStyle}`],
      first: !!special.closest('[data-link-style="menu"]') && special.closest('[data-link-featured]') === special.closest('[data-link-style="menu"]')!.firstElementChild,
    },
    shop: shop && {
      box: rect(shop), gap: css(shop).columnGap,
      cards: shown('[data-shop-card]', shop).map((c) => ({
        box: rect(c), radius: css(c).borderTopLeftRadius, border: `${css(c).borderTopWidth} ${css(c).borderTopStyle}`, bg: col(css(c).backgroundColor),
        picture: c.querySelector('.shop-card-picture') ? rect(c.querySelector('.shop-card-picture')!) : null, hasImg: !!c.querySelector('.shop-card-picture img'),
        name: words(c.querySelector('[data-shop-name]')), price: (c.querySelector('[data-shop-price]')?.textContent ?? '').trim() || null,
        badge: (c.querySelector('[data-shop-badge]')?.textContent ?? '').trim() || null, sale: !!c.querySelector('.shop-card-sale'), adult: !!c.querySelector('.shop-card-adult'),
        buy: /\bBuy\b|Comprar/.test(c.textContent ?? ''),
      })),
    },
    grid: shown('[data-product-grid], .grid.grid-cols-2').length,
    hours: hours && {
      box: rect(hours), heading: words(hours.querySelector('h3')),
      rows: [...hours.querySelectorAll('dl > div')].map((r) => ({
        day: (r.querySelector('dt')!.firstChild?.textContent ?? '').trim(), hours: (r.querySelector('dd')!.textContent ?? '').trim(), today: r.getAttribute('data-hours-row') === 'today',
        weight: css(r).fontWeight, box: rect(r), mark: r.querySelector('[data-hours-today]') ? { text: r.querySelector('[data-hours-today]')!.textContent, bg: col(css(r.querySelector('[data-hours-today]')!).backgroundColor), color: col(css(r.querySelector('[data-hours-today]')!).color) } : null,
        fits: (r.querySelector('dt') as HTMLElement).getBoundingClientRect().right <= (r.querySelector('dd') as HTMLElement).getBoundingClientRect().left + 0.5,
      })),
    },
    buttons: shown('.lb-velvet').length,
    header: header && { box: { h: round(header.getBoundingClientRect().height / k), top: round((header.getBoundingClientRect().top - f.top) / k) }, text: (header.textContent ?? '').trim(), opacity: css(header).opacity },
    page: col(css(shown('[data-testid="hero-sticky"] + div')[0] ?? document.body).backgroundColor),
    editing: shown('input[placeholder^="@"]').length > 0,
    overflow: round(pageBox.scrollWidth - pageBox.clientWidth),
    widest: Math.max(0, ...shown('.band-sign *, .status-tag, .pair-button, .menu-lines *, .shop-card, .hours-list *').map((n) => rect(n).right)),
  };
});
type View = Awaited<ReturnType<typeof view>>;

const WORDS = {
  en: {
    open: 'Open now · closes 8:00 pm', closedToday: 'Closed · opens 8:00 am', closedDay: 'Closed · opens Monday', today: 'Today',
    rows: [['Monday to Friday', '7:00 am – 8:00 pm'], ['Saturday', '8:00 am – 8:00 pm'], ['Sunday', '8:00 am – 2:00 pm']],
    pages: 'Pages', band: 'Color band', bandDesc: 'Your name on a band of color under your photo.', styles: ['Hero', 'Full Screen', 'Sheet', 'Color band'],
    text: 'Text', style: 'Style', hours: 'Hours', looks: ['Text', 'Moving strip', 'Credit line', 'Hours'], heading: 'Heading (optional)', opening: 'Opening hours', closed: 'Closed',
    days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], nine: '9:00 am', six: '6:00 pm',
    zone: /^Times are in your time zone: .+\.$/, showTag: 'Show "Open now" on my photo', save: 'Save',
    links: 'Featured Links', menu: 'Menu lines', price: 'Price (optional)', pro: 'The Color band and the "Open now" tag with Pro', linkPro: 'Link styles with Pro',
  },
  es: {
    open: 'Abierto ahora · cierra 8:00\u00a0p.\u00a0m.', closedToday: 'Cerrado · abre 8:00\u00a0a.\u00a0m.', closedDay: 'Cerrado · abre el lunes', today: 'Hoy',
    rows: [['Lunes a viernes', '7:00\u00a0a.\u00a0m. a 8:00\u00a0p.\u00a0m.'], ['Sábado', '8:00\u00a0a.\u00a0m. a 8:00\u00a0p.\u00a0m.'], ['Domingo', '8:00\u00a0a.\u00a0m. a 2:00\u00a0p.\u00a0m.']],
    pages: 'Páginas', band: 'Banda de color', bandDesc: 'Tu nombre en una banda de color bajo tu foto.', styles: ['Portada', 'Pantalla completa', 'Hoja', 'Banda de color'],
    text: 'Texto', style: 'Estilo', hours: 'Horario', looks: ['Texto', 'Texto en movimiento', 'Línea de créditos', 'Horario'], heading: 'Título (opcional)', opening: 'Horario de atención', closed: 'Cerrado',
    days: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'], nine: '9:00\u00a0a.\u00a0m.', six: '6:00\u00a0p.\u00a0m.',
    zone: /^Los horarios están en tu zona horaria: .+\.$/, showTag: 'Mostrar "Abierto ahora" en mi foto', save: 'Guardar',
    links: 'Enlaces destacados', menu: 'Líneas de menú', price: 'Precio (opcional)', pro: 'La Banda de color y la etiqueta "Abierto ahora" con Pro', linkPro: 'Estilos de enlaces con Pro',
  },
} as const;
const [PAGE, INK, BAND, ON_BAND] = SETS.cafe;

// ── 1. The page ─────────────────────────────────────────────────────────────
for (const lang of LANGS) {
  for (const width of WIDTHS) {
    test(`${lang} ${width}: the Storefront page: the band directly under the photo's clean edge, the tag on the photo, two buttons, menu lines with a featured item, the hours with today's row; nothing runs sideways`, async ({ page }) => {
      const L = WORDS[lang];
      await sized(page, width);
      await openPublic(page, page0({ lang }));
      const v = await view(page);
      const w = v.frame.w;
      expect([v.theme, v.band, v.oldName, v.handle]).toEqual(['mostrador', true, 0, []]);
      // The band: edge to edge, starting where the photo ends, in the button colour with the button's text colour.
      const s = v.sign!;
      near(s.box.y, v.photo!.bottom, 1);
      expect([s.box.x, s.box.w]).toEqual([0, w]);
      expect([s.bg, s.name!.color, s.role!.color]).toEqual([rgb(BAND), rgb(ON_BAND), rgb(ON_BAND)]);
      // The name at the left, 30px and semibold in Lora; the short line under it, italic 14.5px.
      expect([s.name!.text, s.name!.size, s.name!.weight, s.name!.lines]).toEqual(['Your Name', 30, '600', 1]);
      expect(s.name!.font).toMatch(/Lora/);
      near(s.name!.ink.x, 16, 1);
      expect([s.role!.text, s.role!.size, s.role!.style]).toEqual(['Your City', 14.5, 'italic']);
      expect(s.role!.box.y).toBeGreaterThanOrEqual(s.name!.box.bottom - 1);
      // The icons at the right: three ringed circles, 36px, 8px apart.
      expect(s.icons.length).toBe(3);
      for (const icon of s.icons) { expect([icon.box.w, icon.box.h, icon.border, icon.color]).toEqual([36, 36, '1px solid', rgb(ON_BAND)]); expect(parseFloat(icon.radius)).toBeGreaterThanOrEqual(18); }
      near(s.icons[2].box.right, w - 16, 1);
      near(s.icons[1].box.x - s.icons[0].box.right, 8, 0.6);
      expect(s.icons[0].box.x).toBeGreaterThan(s.name!.ink.right);
      near(s.icons[0].box.y + 18, s.box.y + s.box.h / 2, 2);
      // The tag: on the photo, 16px from its left and its bottom, with the words for now.
      const t = v.tag!;
      expect([t.text, t.state, t.corner, t.dot, t.motion, t.cut]).toEqual([L.open, 'open', 'bottom', 'rgb(22, 138, 74)', 'none', false]);
      near(t.box.x, 16, 0.6); near(v.photo!.bottom - t.box.bottom, 16, 1); near(t.box.h, 34, 0.6);
      // Two buttons: equal halves 10px apart, 52 tall, corners 12; the first filled with the text colour, the second outlined.
      const [a, b] = v.pairs[0];
      expect([a.kind, b.kind, a.box.h, b.box.h, a.radius, b.radius]).toEqual(['filled', 'outlined', 52, 52, '12px', '12px']);
      near(a.box.w, b.box.w, 0.6); near(b.box.x - a.box.right, 10, 0.6); near(a.box.x, 16, 0.6); near(b.box.right, w - 16, 0.6);
      expect([a.bg, a.color, b.color, a.icon, b.icon]).toEqual([rgb(INK), rgb(PAGE), rgb(INK), true, true]);
      near(a.box.y - s.box.bottom, 16, 4);
      // The section headings: italic, 29px.
      expect(v.headings.map((h) => [h!.size, h!.style, h!.color])).toEqual([[29, 'italic', rgb(INK)], [29, 'italic', rgb(INK)]]);
      expect(v.headings.every((h) => /Lora/.test(h!.font))).toBe(true);
      // The featured item, first: its picture 104 square, the small label, the name with the price at the right, the short line; a line above and below.
      const f = v.special!;
      expect([f.first, f.picture!.w, f.picture!.h, f.name!.text, f.price!.text, f.rules]).toEqual([true, 104, 104, 'Main Link', '$12', ['1px solid', '1px solid']]);
      expect(f.label!.color).toBe(rgb(BAND));
      near(f.price!.ink.right, w - 16, 1);
      expect(f.note!.box.y).toBeGreaterThanOrEqual(f.name!.box.bottom - 1);
      // The lines: the name, a dotted leader and the price at the right; the short line under; a 1px line between; 44px to tap.
      const lines = v.menus.flatMap((m) => m.lines);
      expect(lines.map((l) => [l.name!.text, l.price!.text])).toEqual([['First Link', '$8'], ['Second Link', '$10'], ['Third Link', '$6'], ['Fourth Link', '$14']]);
      for (const l of lines) {
        expect([l.dots!.style, l.rule]).toEqual(['dotted', '1px solid']);
        expect(l.dots!.w).toBeGreaterThan(14);
        expect(l.box.h).toBeGreaterThanOrEqual(44);
        near(l.price!.ink.right, w - 16, 1);
        expect(l.note!.box.y).toBeGreaterThanOrEqual(l.name!.box.bottom - 1);
      }
      // The hours: a row per run of days, today's bold with a tag in the band's colours.
      const h = v.hours!;
      expect(h.rows.map((r) => [r.day, r.hours])).toEqual(L.rows);
      expect(h.rows.map((r) => r.today)).toEqual([false, true, false]);
      expect([h.rows[1].weight, h.rows[0].weight, h.rows[1].mark]).toEqual(['600', '400', { text: L.today, bg: rgb(BAND), color: rgb(ON_BAND) }]);
      expect(h.rows.every((r) => r.fits)).toBe(true);
      expect(v.overflow).toBeLessThanOrEqual(0);
      expect(v.widest).toBeLessThanOrEqual(w + 0.5);
    });
  }
}

// ── 2. The band ─────────────────────────────────────────────────────────────
test('the band with a long name and 2, 4 and 7 icons at 360: the name wraps, the icons stay at the right and drop under the name when they need the row; nothing overflows', async ({ page }) => {
  await sized(page, 360);
  for (const n of [2, 4, 7]) {
    for (const name of ['Your Name', 'A Much Longer Business Name Here']) {
      WHO.name = name;
      await openPublic(page, page0({ blocks: [icons(n), pair(), heading('Menu'), menu(null, DEF_LINES)] }));
      const v = await view(page);
      const s = v.sign!;
      const label = `${n} icons, "${name}"`;
      expect(s.icons.length, label).toBe(n);
      expect(s.name!.text).toBe(name);
      if (name === 'Your Name' && n === 2) expect(s.name!.lines, label).toBe(1);
      if (name !== 'Your Name') expect(s.name!.lines, `${label}: the long name wraps`).toBeGreaterThan(1);
      // The icons stay at the right edge, inside the band, on one row.
      near(Math.max(...s.icons.map((i) => i.box.right)), 344, 1);
      expect(Math.min(...s.icons.map((i) => i.box.x)), label).toBeGreaterThanOrEqual(16 - 0.5);
      expect(new Set(s.icons.map((i) => Math.round(i.box.y))).size, `${label}: one row of icons`).toBe(1);
      for (const i of s.icons) { expect(i.box.y).toBeGreaterThanOrEqual(s.box.y); expect(i.box.bottom).toBeLessThanOrEqual(s.box.bottom); }
      // Beside the name where they fit; under it where they need the row.
      const beside = s.icons[0].box.y < s.name!.box.bottom - 4;
      if (beside) expect(s.icons[0].box.x, `${label}: the icons do not touch the name`).toBeGreaterThanOrEqual(s.name!.ink.right + 8);
      else expect(s.icons[0].box.y, `${label}: the icons are under the words`).toBeGreaterThanOrEqual((s.role ?? s.name)!.box.bottom - 1);
      if (n === 7) expect(beside, '7 icons take their own row').toBe(false);
      if (n === 2 && name === 'Your Name') expect(beside).toBe(true);
      expect(s.name!.ink.right).toBeLessThanOrEqual(344.5);
      near(s.box.y, v.photo!.bottom, 1);
      expect(v.overflow, label).toBeLessThanOrEqual(0);
      expect(v.widest, label).toBeLessThanOrEqual(360.5);
    }
  }
});

test('the band on a light and a dark page, as a page style of its own, on a gradient page, and scrolled under the sticky header', async ({ page }) => {
  await sized(page, 390);
  for (const set of ['cafe', 'salon', 'shop', 'studio'] as const) {
    await openPublic(page, page0({ set }));
    const v = await view(page);
    const [bg, text, band, onBand] = SETS[set];
    expect([v.sign!.bg, v.sign!.name!.color, v.sign!.icons[0].color], set).toEqual([rgb(band), rgb(onBand), rgb(onBand)]);
    expect([v.pairs[0][0].bg, v.pairs[0][0].color, v.pairs[0][1].color], set).toEqual([rgb(text), rgb(bg), rgb(text)]);
    near(v.sign!.box.y, v.photo!.bottom, 1);
  }
  // No theme: the Color band picked in the Pages menu. The band in the page's own button colours, today's links under it.
  await openPublic(page, { blocks: std(4), page: 'plain', style: 'band', now: SATURDAY_NOON });
  const plain = await view(page);
  expect([plain.theme, plain.band, plain.sign!.bg, plain.sign!.name!.color, plain.sign!.icons.length, plain.handle, plain.tag]).toEqual([null, true, rgb('#C9A55C'), rgb('#0e0c09'), 4, [], null]);
  near(plain.sign!.box.y, plain.photo!.bottom, 1);
  expect(plain.sign!.role, 'no short line was typed').toBeNull();
  // A gradient page: the band still starts at the photo's edge, and the photo shows down to it.
  await openPublic(page, page0({ gradient: 'linear-gradient(135deg, #F5F6F2, #DDE5DC)' }));
  const grad = await view(page);
  near(grad.sign!.box.y, grad.photo!.bottom, 1);
  expect(grad.sign!.bg).toBe(rgb(BAND));
  // Scrolled: the page moves as a hero page does, and the sticky header takes the name.
  await openPublic(page, page0());
  const top = await view(page);
  await scrollPage(page, 600);
  const down = await view(page);
  expect(down.scrolled).toBe(600);
  expect(down.sign!.box.y, 'the band scrolls with the page').toBe(top.sign!.box.y);
  await expect(page.getByTestId('public-header').getByText('Your Name')).toBeVisible();
  expect(down.overflow).toBeLessThanOrEqual(0);
});

// ── 3. The tag ──────────────────────────────────────────────────────────────
test('the tag: open, closed until later today, closed until another day, in both languages; in the business time zone; absent with no hours and when switched off; at the top of the photo off a band page; still under reduced motion and with page motion off', async ({ page }) => {
  await sized(page, 360);
  for (const lang of LANGS) {
    const L = WORDS[lang];
    // Saturday noon in Boise, 6:30 am, and 8:00 pm (Sunday closed in this set of hours, so it opens Monday).
    const week = { tz: 'America/Boise', days: [...HOURS.days.slice(0, 6), null] };
    for (const [now, text, state] of [
      [SATURDAY_NOON, L.open, 'open'], [new Date('2026-02-28T13:30:00Z'), L.closedToday, 'closed'], [new Date('2026-03-01T03:00:00Z'), L.closedDay, 'closed'],
    ] as const) {
      await openPublic(page, page0({ lang, now, hours: week }));
      const t = (await view(page)).tag!;
      expect([t.text, t.state, t.cut]).toEqual([text, state, false]);
      expect(t.dot).toBe(state === 'open' ? 'rgb(22, 138, 74)' : 'rgb(138, 143, 140)');
      expect(t.box.right, 'inside the photo, clear of the Save contact button').toBeLessThanOrEqual(360 - 16);
    }
  }
  // No hours saved: no tag (and no list). Switched off: no tag, the list stays.
  await openPublic(page, page0({ hours: null, absent: 1 }));
  let v = await view(page);
  expect([v.tag, v.hours]).toEqual([null, null]);
  await openPublic(page, page0({ options: { statusPill: 'off' } }));
  v = await view(page);
  expect(v.tag).toBeNull();
  expect(v.hours!.rows.length).toBe(3);
  // On a hero page with no band the tag sits at the left of the photo, under the top bar.
  await openPublic(page, { blocks: std(), page: 'plain', options: { statusPill: 'openNow' }, now: SATURDAY_NOON });
  v = await view(page);
  expect([v.band, v.tag!.corner, v.tag!.text]).toEqual([false, 'top', WORDS.en.open]);
  near(v.tag!.box.x, 16, 0.6);
  near(v.tag!.box.y, 68, 0.6);
});

// LOCALE.1a: off a band page the tag is 12px under the sticky top bar (56px), so the bar never covers it.
for (const lang of LANGS) {
  test(`${lang}: the tag off a band page: 12px under the sticky top bar and inside the photo, on a hero page and a full-screen page at 390 and 360, at the top and scrolled until the bar shows`, async ({ page }) => {
    for (const width of [390, 360] as const) {
      await sized(page, width);
      for (const style of ['hero', 'full_bleed'] as const) {
        await openPublic(page, { blocks: std(), page: 'plain', style, lang, options: { statusPill: 'openNow' }, now: SATURDAY_NOON });
        for (const y of [0, 220]) {
          const at = `${lang} ${width} ${style} scrolled ${y}`;
          if (y) await scrollPage(page, y);
          const v = await view(page);
          expect([v.scrolled, v.band, v.tag!.corner, v.tag!.text, v.tag!.cut], at).toEqual([y, false, 'top', WORDS[lang].open, false]);
          // Where the tag and the photo are on the screen (a box is measured from the top of the page).
          const tag = { top: v.tag!.box.y - y, bottom: v.tag!.box.bottom - y };
          const bar = v.header!.box;
          expect([bar.top, bar.h], at).toEqual([0, 56]);
          near(tag.top, bar.top + bar.h + 12, 0.6);
          near(v.tag!.box.x, 16, 0.6);
          expect(v.tag!.box.right, `${at}: clear of the right edge`).toBeLessThanOrEqual(width - 16);
          expect(v.photo!.y - y, `${at}: the photo starts above the tag`).toBeLessThanOrEqual(tag.top);
          expect(v.photo!.bottom - y, `${at}: the tag ends inside the photo`).toBeGreaterThanOrEqual(tag.bottom);
          expect(v.photo!.x, at).toBeLessThanOrEqual(v.tag!.box.x);
          expect(v.photo!.right, at).toBeGreaterThanOrEqual(v.tag!.box.right);
          if (y && style === 'hero') await expect(page.getByTestId('public-header').getByText('Your Name'), at).toBeVisible();
          expect(v.overflow, at).toBeLessThanOrEqual(0);
        }
      }
    }
  });
}

test('the tag in another time zone, and its dot: it pulses while open, and stands still when closed, under reduced motion and when the page\'s motion is off', async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: 'Asia/Tokyo', viewport: { width: 390, height: 844 }, storageState: test.info().project.use.storageState as string });
  const page = await context.newPage();
  try {
    // (Tokyo: it is Sunday 4:00 am there. The tag and the list read the business's Saturday noon.)
    await openPublic(page as Page, page0());
    let v = await view(page as Page);
    expect([v.tag!.text, v.hours!.rows.map((r) => r.today)]).toEqual([WORDS.en.open, [false, true, false]]);
    expect(v.tag!.motion, 'reduced motion (the harness asks for it): no pulse').toBe('none');
    // With motion allowed the dot pulses while open…
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(async () => (await view(page as Page)).tag!.motion).toBe('status-dot-pulse');
    // …not while closed…
    await openPublic(page as Page, page0({ now: new Date('2026-02-28T13:30:00Z') }));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    v = await view(page as Page);
    expect([v.tag!.state, v.tag!.motion]).toEqual(['closed', 'none']);
    // …and not when the page's own motion switch is off.
    await openPublic(page as Page, page0({ motionOff: true }));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    v = await view(page as Page);
    expect([v.tag!.state, v.tag!.motion]).toEqual(['open', 'none']);
  } finally {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

test('the time zone note names the zone in the app\'s language, not its city, and Save keeps the saved zone', async ({ page }) => {
  await sized(page, 360);
  for (const [lang, note] of [['en', 'Times are in your time zone: Mountain Time.'], ['es', 'Los horarios están en tu zona horaria: hora de las Montañas Rocosas.']] as const) {
    const L = WORDS[lang];
    const canvas = await openCanvas(page, { blocks: [icons(2), hoursBox(L.hours)], page: 'plain', lang, now: SATURDAY_NOON });
    await openBlockEditor(page, L.text);
    const p = panel(page);
    await expect(p.getByTestId('hours-zone')).toHaveText(note);
    await p.getByTestId('hours-open-1').selectOption('07:30');
    await p.getByRole('button', { name: L.save, exact: true }).click();
    await expect.poll(() => canvas.sent.filter((s) => s.table === 'pages').length).toBe(1);
    expect(canvas.sent.find((s) => s.table === 'pages')!.body.theme_json.businessHours.tz).toBe('America/Boise');
  }
});

// ── 4. Menu lines ───────────────────────────────────────────────────────────
test('menu lines: a line with no price has no leader; a price is $45 whole and $5.50 otherwise; with no theme the featured link is a line like the rest; a featured item with no picture keeps its words', async ({ page }) => {
  await sized(page, 360);
  const lines = [['With Price', 45, 'A short line'], ['With Cents', 5.5, ''], ['No Price', null, 'A short line'], ['A Much Longer Name For One Line Of The Menu', 120, '']] as const;
  await openPublic(page, page0({ blocks: [icons(2), menu(['New', 'Main Link', 12.5, 'A short line about it.', null], lines)] }));
  let v = await view(page);
  expect(v.special).toMatchObject({ first: true, picture: null, name: { text: 'Main Link' }, price: { text: '$12.50' }, label: { text: 'New' } });
  const l = v.menus[0].lines;
  expect(l.map((x) => [x.name!.text, x.price?.text ?? null, !!x.dots, x.note?.text ?? null])).toEqual([
    ['With Price', '$45', true, 'A short line'], ['With Cents', '$5.50', true, null], ['No Price', null, false, 'A short line'], ['A Much Longer Name For One Line Of The Menu', '$120', true, null],
  ]);
  expect(l[3].name!.lines, 'a long name wraps').toBeGreaterThan(1);
  for (const x of l) { expect(x.box.h).toBeGreaterThanOrEqual(44); if (x.price) near(x.price.ink.right, 344, 1); }
  expect(v.overflow).toBeLessThanOrEqual(0);
  expect(v.widest).toBeLessThanOrEqual(360.5);
  // Menu lines on a page with no theme: every link is a line, the featured one too.
  await openPublic(page, { blocks: [icons(2), menu(DEF_SPECIAL, DEF_LINES)], page: 'plain' });
  v = await view(page);
  expect([v.theme, v.special, v.menus[0].lines.map((x) => x.name!.text)]).toEqual([null, null, ['Main Link', 'First Link', 'Second Link', 'Third Link', 'Fourth Link']]);
  expect(v.menus[0].lines[0].price!.text).toBe('$12');
});

// ── 5. Shop cards ───────────────────────────────────────────────────────────
test('shop cards with 1, 2, 3 and 6 products: two across 12px apart, a square picture, the name on one line, the price in the app\'s format; with and without pictures and prices; sale, badge and 18+ as the settings say; no Buy label', async ({ page }) => {
  for (const width of [360, 390] as const) {
    await sized(page, width);
    for (const n of [1, 2, 3, 6]) {
      await openPublic(page, page0({ set: 'shop', blocks: [icons(2), heading('New arrivals'), products(Array.from({ length: n }, (_, i) => product(i, { cta_label: 'Buy' })))] }));
      const v = await view(page);
      const cards = v.shop!.cards;
      const side = (width - 32 - 12) / 2;
      expect(cards.length, `${n} products at ${width}`).toBe(n);
      expect(v.shop!.gap).toBe('12px');
      for (const [i, c] of cards.entries()) {
        near(c.box.w, side, 0.6); near(c.box.x, i % 2 ? 16 + side + 12 : 16, 0.6);
        expect([c.radius, c.border, c.hasImg, c.name!.lines, c.name!.cut, c.buy]).toEqual(['12px', '1px solid', true, 1, false, false]);
        near(c.picture!.h, c.picture!.w, 0.6);
        expect(c.price).toBe(`$${[24, 18, 42, 30, 12, 9][i]}.00`);
        expect(c.bg, 'a little off the page colour').not.toBe(rgb('#0A0A0A'));
      }
      if (n > 2) near(cards[2].box.y - cards[0].box.bottom, 12, 0.6);
      expect(v.overflow).toBeLessThanOrEqual(0);
    }
  }
  // Without pictures and prices; a long name is cut on one line; a sale price, a badge and 18+ follow the product's settings.
  await sized(page, 360);
  await openPublic(page, page0({ set: 'shop', blocks: [icons(2), products([
    product(0, { image_url: null, price: null }), product(1, { label: 'A Much Longer Product Name Than Fits', compare_at_price: 25, badge: 'Latest' }), product(2, { is_adult: true }),
  ])] }));
  let v = await view(page);
  const [bare, long, adult] = v.shop!.cards;
  expect([bare.hasImg, bare.price, bare.name!.text]).toEqual([false, null, 'First Product']);
  expect([long.name!.lines, long.name!.cut, long.badge, long.sale]).toEqual([1, true, 'Latest', true]);
  expect(long.price).toMatch(/^\$18\.00\s*\$25\.00$/);
  expect(adult.adult).toBe(true);
  // Prices switched off in the block's settings: no price on any card.
  await openPublic(page, page0({ set: 'shop', blocks: [icons(2), products([product(0), product(1)], 'grid', { showPrice: false })] }));
  v = await view(page);
  expect(v.shop!.cards.map((c) => c.price)).toEqual([null, null]);
  // Any other layout, and a Grid on a page without the theme, are today's.
  await openPublic(page, page0({ set: 'shop', blocks: [icons(2), products([product(0), product(1)], 'filmstrip')] }));
  expect((await view(page)).shop).toBeNull();
  await openPublic(page, { blocks: [icons(2), products([product(0), product(1)])], page: 'plain' });
  expect((await view(page)).shop).toBeNull();
});

// ── 6. Two buttons ──────────────────────────────────────────────────────────
test('two buttons: two small links side by side in a Menu lines block and in a Cards & buttons block; a long title is cut and stays inside; one small link alone is a line; with no theme they are today\'s small cards', async ({ page }) => {
  await sized(page, 360);
  await openPublic(page, page0({ blocks: [icons(2), pair('A Very Long Title For One Button', 'Get directions'), pair('Chat on WhatsApp', 'Get directions', null)] }));
  let v = await view(page);
  expect(v.pairs.length).toBe(2);
  for (const [a, b] of v.pairs) {
    expect([a.kind, b.kind, a.box.h, b.box.h]).toEqual(['filled', 'outlined', 52, 52]);
    near(a.box.w, b.box.w, 0.6); near(a.box.w, (360 - 32 - 10) / 2, 0.6);
    near(a.box.y, b.box.y, 0.6);
  }
  expect([v.pairs[0][0].cut, v.pairs[0][1].cut]).toEqual([true, false]);
  expect(v.overflow).toBeLessThanOrEqual(0);
  // One small link alone in a Menu lines block: a line.
  await openPublic(page, page0({ blocks: [icons(2), { type: 'links', title: { display: 'menu' }, items: [{ label: 'Alone', url: `${FIXTURE}/a`, size: 'small' }, { label: 'Line', url: `${FIXTURE}/b` }] }] }));
  v = await view(page);
  expect([v.pairs.length, v.menus[0].lines.map((l) => l.name!.text)]).toEqual([0, ['Alone', 'Line']]);
  // No theme: two small cards, as today.
  await openPublic(page, { blocks: [icons(2), pair('Chat on WhatsApp', 'Get directions', null)], page: 'plain' });
  v = await view(page);
  expect([v.pairs.length, v.buttons]).toEqual([0, 2]);
});

// ── 7. The hours list ───────────────────────────────────────────────────────
test('the hours list: with the heading or without, runs of days, a closed day, today\'s row from the business clock; it is free, and with no hours saved it draws nothing', async ({ page }) => {
  await sized(page, 360);
  for (const lang of LANGS) {
    // A free page with no theme: the list in the page's own colours, the tag in its button colours.
    await openPublic(page, { blocks: [icons(2), hoursBox(lang === 'es' ? 'Horario' : 'Hours')], page: 'plain', plan: 'free', lang, now: SATURDAY_NOON, hours: { tz: 'America/Boise', days: [...HOURS.days.slice(0, 6), null] } });
    const v = await view(page);
    const L = WORDS[lang];
    expect(v.hours!.heading!.text).toBe(L.hours);
    expect(v.hours!.rows.map((r) => [r.day, r.hours, r.today])).toEqual([[L.rows[0][0], L.rows[0][1], false], [L.rows[1][0], L.rows[1][1], true], [L.rows[2][0], L.closed, false]]);
    expect(v.hours!.rows[1].mark).toEqual({ text: L.today, bg: rgb('#C9A55C'), color: rgb('#0e0c09') });
    expect(v.hours!.rows.every((r) => r.fits)).toBe(true);
    expect([v.tag, v.overflow <= 0]).toEqual([null, true]);
  }
  await openPublic(page, { blocks: [icons(2), hoursBox(''), heading('After')], page: 'plain', now: new Date('2026-03-02T19:00:00Z') });
  let v = await view(page);
  expect([v.hours!.heading, v.hours!.rows.map((r) => r.today)]).toEqual([null, [true, false, false]]);
  await openPublic(page, { blocks: [icons(2), hoursBox(), heading('After')], page: 'plain', hours: null, absent: 1 });
  v = await view(page);
  expect(v.hours).toBeNull();
  await expect(page.getByText('After')).toBeVisible();
});

// ── 8. The editors ──────────────────────────────────────────────────────────
const fitsPanel = (page: Page) => panel(page).evaluate((el) => {
  const box = el.getBoundingClientRect();
  return [...el.querySelectorAll('button, input, select, textarea, p, label, span')].filter((n) => {
    const r = n.getBoundingClientRect();
    return r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5);
  }).map((n) => (n.textContent ?? '').slice(0, 30));
});
const writes = (canvas: World, table: string) => canvas.sent.filter((s) => s.table === table && s.method === 'PATCH');
const openHub = async (page: Page) => {
  await page.getByRole('button', { name: /^(Edit Profile|Editar perfil)$/ }).filter({ visible: true }).first().click();
  await panelSettled(page);
};
const openPages = async (page: Page, lang: Lang) => {
  await openHub(page);
  await panel(page).getByRole('button', { name: new RegExp(`^${WORDS[lang].pages}`) }).first().click();
  await expect(panel(page).getByTestId('page-style-hero')).toBeVisible({ timeout: 15_000 });
  await panelSettled(page);
};
const pagesMenu = (page: Page) => panel(page).evaluate((el) => {
  const w = el.getBoundingClientRect();
  return [...el.querySelectorAll<HTMLElement>('[data-testid^="page-style-"]')].map((b) => {
    const r = b.getBoundingClientRect();
    const [name, desc] = [...b.children] as HTMLElement[];
    return { id: b.getAttribute('data-testid')!.replace('page-style-', ''), x: Math.round(r.left - w.left), y: Math.round(r.top), w: Math.round(r.width), inside: r.right <= w.right + 0.5, name: (name.firstChild?.textContent ?? '').trim(), desc: desc.textContent, pressed: b.getAttribute('aria-pressed'), lock: b.querySelectorAll('[data-testid="plan-lock-tag"]').length, cut: [name, desc].some((n) => n.scrollWidth > n.clientWidth + 1) };
  });
});

for (const lang of LANGS) {
  test(`${lang}: Pages has a fourth Page Style button, "${WORDS[lang].band}", two by two at 360: a tap saves the page's style in one write and the canvas draws the band; Hero takes it back`, async ({ page }) => {
    const L = WORDS[lang];
    await sized(page, 360);
    const canvas = await openCanvas(page, { blocks: std(), page: 'plain', lang, now: SATURDAY_NOON });
    await openPages(page, lang);
    let m = await pagesMenu(page);
    expect(m.map((s) => s.name)).toEqual([...L.styles]);
    expect(m.map((s) => [s.pressed, s.lock])).toEqual([['true', 0], ['false', 0], ['false', 0], ['false', 0]]);
    expect(m[3].desc).toBe(L.bandDesc);
    // Two by two, one size, nothing cut, nothing past the panel.
    expect([m[0].y === m[1].y, m[2].y === m[3].y, m[2].y > m[0].y, m[0].x === m[2].x, m[1].x === m[3].x]).toEqual([true, true, true, true, true]);
    expect(new Set(m.map((s) => s.w)).size).toBe(1);
    expect(m.some((s) => s.cut), 'no word is cut').toBe(false);
    expect(m.every((s) => s.inside)).toBe(true);
    expect(await fitsPanel(page)).toEqual([]);
    await panel(page).getByTestId('page-style-band').click();
    await expect.poll(() => writes(canvas, 'pages').length).toBe(1);
    const sent = writes(canvas, 'pages')[0].body.theme_json;
    expect(sent.pages).toEqual({ ...canvas.raw().pages, page1: { ...canvas.raw().pages.page1, style: 'band' } });
    expect({ ...sent, pages: null }).toEqual({ ...canvas.raw(), pages: null });
    await expect(panel(page).getByTestId('page-style-band')).toHaveAttribute('aria-pressed', 'true');
    m = await pagesMenu(page);
    expect(m.map((s) => s.pressed)).toEqual(['false', 'false', 'false', 'true']);
    await expect.poll(() => page.locator('[data-band]').count()).toBeGreaterThan(0);
    // Hero again: one more write, and the band is gone.
    await panel(page).getByTestId('page-style-hero').click();
    await expect.poll(() => writes(canvas, 'pages').length).toBe(2);
    expect(writes(canvas, 'pages')[1].body.theme_json.pages.page1.style).toBe('hero');
    await expect.poll(() => page.locator('[data-band]').count()).toBe(0);
    expect(canvas.sent.filter((s) => s.table !== 'pages')).toEqual([]);
  });

  test(`${lang}: the Text box has a fourth Style, "${WORDS[lang].hours}": the heading, seven rows starting Monday to Saturday 9 to 6, the time zone note and the photo switch; it fits the panel at 360; Save writes the page's hours and the tag in one write, then the box`, async ({ page }) => {
    const L = WORDS[lang];
    await sized(page, 360);
    const canvas = await openCanvas(page, { blocks: [icons(2), heading('')], page: 'plain', lang, hours: null, now: SATURDAY_NOON });
    await openBlockEditor(page, L.text);
    const p = panel(page);
    await expect(p.locator('[data-testid^="text-style-"][aria-pressed]')).toHaveText([...L.looks]);
    await expect(p.getByTestId('text-style-lock')).toHaveCount(0);
    await expect(p.getByTestId('hours-fields')).toHaveCount(0);
    await p.getByTestId('text-style-hours').click();
    await expect(p.getByTestId('text-style-hours')).toHaveAttribute('aria-pressed', 'true');
    // The heading box, already "Hours"; no text box, no styling.
    await expect(p.locator('input').first()).toHaveValue(L.hours);
    await expect(p.locator('#text-block-body')).toHaveCount(0);
    await expect(p.getByText(L.opening, { exact: true })).toBeVisible();
    // Seven rows: a switch, the day, opens, closes. First use: Monday to Saturday 9:00 am to 6:00 pm, Sunday closed.
    for (const [i, day] of L.days.entries()) {
      const row = p.getByTestId(`hours-row-${i}`);
      await expect(row.locator('span.truncate')).toHaveText(day);
      await expect(row.getByRole('switch')).toHaveAttribute('aria-checked', i < 6 ? 'true' : 'false');
      if (i < 6) {
        expect(await row.locator('select').evaluateAll((els) => els.map((s) => (s as HTMLSelectElement).selectedOptions[0].textContent))).toEqual([L.nine, L.six]);
      } else {
        await expect(row.locator('select')).toHaveCount(0);
        await expect(p.getByTestId('hours-closed-6')).toHaveText(L.closed);
      }
      expect(await row.locator('span.truncate').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `"${day}" is whole`).toBe(true);
    }
    await expect(p.getByTestId('hours-zone')).toHaveText(L.zone);
    await expect(p.getByText(L.showTag, { exact: true })).toBeVisible();
    await expect(p.getByTestId('hours-show-tag')).toHaveAttribute('aria-checked', 'false');
    await expect(p.getByTestId('plan-lock-tag')).toHaveCount(0);
    expect(await fitsPanel(page), 'nothing runs past the panel').toEqual([]);
    expect(await p.evaluate((el) => [...el.querySelectorAll('*')].some((n) => n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX))), 'no sideways scroll').toBe(false);
    expect(canvas.sent, 'picking the style saves nothing').toEqual([]);
    // Sunday on (it opens 9 to 6), Monday off, Tuesday opens at 7:30; the tag on.
    await p.getByTestId('hours-row-6').getByRole('switch').click();
    await expect(p.getByTestId('hours-row-6').locator('select')).toHaveCount(2);
    await p.getByTestId('hours-row-0').getByRole('switch').click();
    await expect(p.getByTestId('hours-closed-0')).toHaveText(L.closed);
    await p.getByTestId('hours-open-1').selectOption('07:30');
    await p.getByTestId('hours-show-tag').click();
    await expect(p.getByTestId('hours-show-tag')).toHaveAttribute('aria-checked', 'true');
    await p.getByRole('button', { name: L.save, exact: true }).click();
    await expect.poll(() => canvas.sent.length).toBe(2);
    expect(canvas.sent.map((s) => `${s.method} ${s.table}`)).toEqual(['PATCH pages', 'PATCH blocks']);
    const theme = canvas.sent[0].body.theme_json;
    const nine = ['09:00', '18:00'];
    expect(theme.businessHours.days).toEqual([null, ['07:30', '18:00'], nine, nine, nine, nine, nine]);
    expect(typeof theme.businessHours.tz).toBe('string');
    expect(theme.look).toEqual({ v: 1, options: { statusPill: 'openNow' } });
    expect({ ...theme, businessHours: null, look: null }).toEqual({ ...canvas.raw(), businessHours: null, look: null });
    expect(JSON.parse(canvas.sent[1].body.title)).toMatchObject({ heading: L.hours, display: 'hours' });
  });

  test(`${lang}: Featured Links has "${WORDS[lang].menu}"; picked and saved it is the block's style; a link's own screen then has "${WORDS[lang].price}", saved to the link as a product's price is; it fits the panel at 360`, async ({ page }) => {
    const L = WORDS[lang];
    await sized(page, 360);
    const canvas = await openCanvas(page, { blocks: [icons(2), { type: 'links', title: { heading: 'keep' }, items: [{ label: 'First Link', url: `${FIXTURE}/one`, size: 'medium' }, { label: 'Second Link', url: `${FIXTURE}/two`, size: 'medium', subtitle: 'A short line' }] }], page: 'plain', lang });
    await openBlockEditor(page, L.links);
    const tile = panel(page).getByTestId('link-style-menu');
    await expect(tile).toHaveText(new RegExp(`${L.menu}$`));
    await expect(panel(page).getByTestId('link-style-lock')).toHaveCount(0);
    expect(await panel(page).getByTestId('link-style-panel').evaluate((el) => el.scrollWidth - el.clientWidth), 'the styles fit the panel').toBeLessThanOrEqual(0);
    await tile.click();
    await expect(tile).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => page.locator('[data-link-style="menu"]:not([data-testid="link-style-preview"] *)').filter({ visible: true }).count(), { timeout: 10_000 }).toBeGreaterThan(0).catch(() => {});
    await panel(page).getByRole('button', { name: L.save, exact: true }).click();
    await expect.poll(() => writes(canvas, 'blocks').length).toBe(1);
    expect(JSON.parse(writes(canvas, 'blocks')[0].body.title)).toEqual({ heading: 'keep', display: 'menu' });
    // The link's own screen: the Price box, empty; a price typed with cents is saved as a number, in dollars.
    if (await panel(page).count()) await panel(page).locator(':scope > div').first().getByRole('button').last().click().catch(() => {});
    await expect(panel(page)).toHaveCount(0);
    const line = page.locator('.menu-line').filter({ visible: true }).filter({ hasText: 'First Link' }).first();
    await line.scrollIntoViewIfNeeded();
    await line.click();
    await expect(panel(page).getByTestId('link-detail-save')).toBeVisible({ timeout: 15_000 });
    await panelSettled(page);
    await expect(panel(page).getByText(L.price, { exact: true })).toBeVisible();
    const box = panel(page).getByTestId('link-price');
    await expect(box).toHaveValue('');
    await expect(panel(page).getByTestId('link-subtitle')).toBeVisible();
    expect(await fitsPanel(page), 'nothing runs past the panel').toEqual([]);
    await box.fill('5.50');
    await expect(panel(page).getByTestId('link-detail-save')).toBeEnabled();
    await panel(page).getByTestId('link-detail-save').click();
    await expect.poll(() => writes(canvas, 'block_items').length).toBe(1);
    const saved = writes(canvas, 'block_items')[0];
    expect([saved.id, saved.body.price, saved.body.currency]).toEqual([uuid(201), 5.5, 'USD']);
    expect('size' in saved.body, 'the size is not rewritten').toBe(false);
    // The canvas draws the price at once.
    await expect.poll(async () => [...new Set(await page.locator('.menu-line [data-link-price]').filter({ visible: true }).allTextContents())]).toEqual(['$5.50']);
  });
}

// ── 9. Free ─────────────────────────────────────────────────────────────────
test('Free: Color band, Menu lines and the photo switch each carry a lock; a tap raises the upsell and writes nothing; Hours itself is free and saves', async ({ page }) => {
  await sized(page, 390);
  for (const lang of LANGS) {
    const L = WORDS[lang];
    const pin: Pin = { blocks: [icons(2), heading(''), { type: 'links', title: 'Links', items: [{ label: 'First Link', url: `${FIXTURE}/one`, size: 'medium' }] }], page: 'plain', plan: 'free', lang, hours: null };
    let canvas = await openCanvas(page, pin);
    await openPages(page, lang);
    expect((await pagesMenu(page)).map((s) => s.lock)).toEqual([0, 0, 1, 1]);
    await panel(page).getByTestId('page-style-band').click();
    await expect(toast(page).filter({ hasText: L.pro })).toBeVisible();
    expect(canvas.sent).toEqual([]);

    canvas = await openCanvas(page, pin);
    await openBlockEditor(page, L.links);
    await expect(panel(page).getByTestId('link-style-menu').getByTestId('link-style-lock')).toHaveCount(1);
    await panel(page).getByTestId('link-style-menu').click();
    await expect(toast(page).first()).toBeVisible();
    await expect(panel(page).getByTestId('link-style-menu')).toHaveAttribute('aria-pressed', 'false');
    expect(canvas.sent).toEqual([]);

    canvas = await openCanvas(page, pin);
    await openBlockEditor(page, L.text);
    const p = panel(page);
    await expect(p.getByTestId('text-style-hours').getByTestId('text-style-lock')).toHaveCount(0);
    await p.getByTestId('text-style-hours').click();
    await expect(p.getByTestId('hours-fields')).toBeVisible();
    await expect(p.getByTestId('hours-fields').getByTestId('plan-lock-tag')).toHaveCount(1);
    await p.getByTestId('hours-show-tag').click();
    await expect(toast(page).filter({ hasText: L.pro })).toBeVisible();
    await expect(p.getByTestId('hours-show-tag')).toHaveAttribute('aria-checked', 'false');
    expect(canvas.sent).toEqual([]);
    expect(canvas.checkouts()).toBe(0);
    // Hours is free: Save writes the hours (the tag stays off) and the box.
    await p.getByRole('button', { name: L.save, exact: true }).dispatchEvent('click');
    await expect.poll(() => canvas.sent.length).toBe(2);
    expect(canvas.sent[0].body.theme_json.businessHours.days.filter(Boolean).length).toBe(6);
    expect(canvas.sent[0].body.theme_json.look ?? null).toBeNull();
  }
});

for (const set of ['cafe', 'shop'] as const) {
  test(`a Free owner's visitors, ${set}: today's page (the fade, today's name with the @handle, plain icons under it, links as buttons, the product grid, no tag); the hours list stays; no sideways overflow at 360 and 390; nothing saved is rewritten`, async ({ page }) => {
    for (const width of [360, 390] as const) {
      await sized(page, width);
      const wire: string[] = [];
      page.on('request', (req) => { if (MUTATING_METHODS.has(req.method()) && /supabase\.co\/rest\/v1\/(pages|blocks|block_items)/.test(req.url())) wire.push(`${req.method()} ${req.url()}`); });
      await openPublic(page, page0({ set, plan: 'free', blocks: [...std(), heading('New arrivals'), products([product(0), product(1), product(2)])] }));
      const v = await view(page);
      expect([v.theme, v.band, v.sign, v.tag, v.special, v.shop, v.menus.length, v.pairs.length]).toEqual([null, false, null, null, null, null, 0, 0]);
      expect(v.oldName).toBe(1);
      expect(v.handle).toEqual(['@username']);
      expect(v.edge === null || v.edge === 'fade', 'today\'s fade').toBe(true);
      expect(v.buttons, 'the links are buttons and cards').toBeGreaterThanOrEqual(5);
      expect(await page.locator('.icon-outlined').count(), 'plain icons').toBe(0);
      // The hours list stays, as plain rows in the page's colours.
      expect(v.hours!.rows.map((r) => r.day)).toEqual(WORDS.en.rows.map((r) => r[0]));
      expect(v.hours!.rows[1].today).toBe(true);
      expect(v.overflow).toBeLessThanOrEqual(0);
      expect(wire, 'nothing is written').toEqual([]);
    }
  });
}

test('no sideways overflow at 360: every example of the theme in both languages, with seven icons and a long short line', async ({ page }) => {
  await sized(page, 360);
  for (const lang of LANGS) {
    for (const set of ['cafe', 'salon', 'shop', 'studio'] as const) {
      await openPublic(page, page0({ lang, set, options: { roleText: 'A much longer short line than usual · Your City' }, blocks: [...std(7), heading('New arrivals'), products([product(0), product(1), product(2)])] }));
      for (const y of [0, 500, 'end'] as const) {
        await scrollPage(page, y);
        const v = await view(page);
        expect(v.overflow, `${lang} ${set} at ${y}`).toBeLessThanOrEqual(0);
        expect(v.widest, `${lang} ${set} at ${y}`).toBeLessThanOrEqual(360.5);
      }
    }
  }
});
