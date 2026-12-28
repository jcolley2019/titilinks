// SHOWCASE.LOOK.1 — the Showcase premium style ('vitrina'): the photo's clean
// lower edge; one row under it (the name as a wordmark, the @handle, plain icons
// at the right); the bio as a headline; the product mosaic; text tiles; the
// email field as one underline; the footer row; the docked link; the three
// editors that gain a choice, a box or a switch; a Free owner's visitors.
// EN and ES, at 360, 390 and 1440 (readability at 360, 390, 430).
//
// The harness is the one specs 114 to 117 use (tests/helpers/look-harness.ts):
// the battery's own page with its theme, blocks and items answered on the wire,
// and every write to the backend refused. "Your Name" / "@username" throughout.
// (Both gallery card lines whole at 360: spec 114, with the Showcase card.)
//   SHOWCASE_NUMBERS=1 prints what each page measured.

import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from './fixtures';
import { FIXTURE, MUTATING, PHOTO, STORED_HEADER, WHO, clone, contrastOf, lookHarness, openBlockEditor, panel, panelSettled, sized, toast, uuid, type FixtureBlock, type Row, type World } from './helpers/look-harness';
import { buildPremiumThemeJson, premiumExampleById, premiumThemeById } from '../src/lib/premium-themes';

// Each test walks several widths or pages: the mobile project paints slowly under load.
test.describe.configure({ timeout: 180_000 });

type SetId = 'shop' | 'creator' | 'coach' | 'photographer';
interface Pin {
  blocks: FixtureBlock[];
  plan?: 'pro' | 'free';
  lang?: 'en' | 'es';
  /** Which of the theme's four examples the page was applied in. */
  set?: SetId;
  /** 'theme': saved by Apply (the default). 'plain': a hero page with no theme. */
  page?: 'theme' | 'plain';
  /** Look options written over what Apply saved (the docked link, the footer's words). */
  options?: Row;
  /** A full-screen page. */
  style?: 'hero' | 'full_bleed';
  photo?: keyof typeof PHOTOS;
  /** Where the photo sits in its box, top to bottom (25 unless given). */
  posY?: number;
}

const asset = (name: string) => fs.readFileSync(path.resolve(process.cwd(), 'src/assets', name));
const PHOTOS = {
  shop: asset('demo-business.webp'), creator: asset('demo-creator.webp'), coach: asset('demo-athlete.webp'), photographer: asset('demo-media.webp'),
  // A pale photo: the hardest one for a light name over it.
  light: asset('demo-photo-1.webp'),
};
const img = (name: string) => `${FIXTURE}/img/${name}.webp`;
const SHOWCASE = premiumThemeById('vitrina')!;
// The four examples, written out: page, text, button, on the button.
const SETS = {
  shop: ['#050505', '#EDEBE6', '#EDEBE6', '#050505'],
  creator: ['#F2EFE8', '#141414', '#B03A22', '#FFFFFF'],
  coach: ['#050505', '#FFFFFF', '#D8FF3D', '#0A0A0A'],
  photographer: ['#050505', '#EDEBE6', '#EDEBE6', '#050505'],
} as const;
const rgb = (hex: string, alpha?: number) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return alpha === undefined ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/** The page: dark with gold buttons, then Showcase applied in the pin's example. */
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
  t.header = { ...(t.header || {}), image_url: PHOTO };
  if ((pin.page ?? 'theme') === 'plain') {
    if (pin.options) t.look = { v: 1, options: pin.options };
    return t;
  }
  const themed = buildPremiumThemeJson(t, SHOWCASE, premiumExampleById(SHOWCASE, pin.set ?? 'shop'), 'page1') as Row;
  themed.look.options = { ...themed.look.options, roleText: 'Your City', ...(pin.options ?? {}) };
  if (pin.style === 'full_bleed') { themed.pageStyle = 'full_bleed'; themed.pages = { enabled: false, page1: { style: 'full_bleed', label: 'First' } }; }
  return themed;
}
const { openPublic, openCanvas } = lookHarness<Pin>({
  savedTheme,
  photo: (pin) => PHOTOS[pin.photo ?? pin.set ?? 'shop'],
  file: (url) => (/\/img\/[\w-]+\.webp$/.test(url) ? asset(url.split('/img/')[1]) : null),
});

// ── The page ────────────────────────────────────────────────────────────────
const ICONS = [['Instagram', 'https://instagram.com/fixture'], ['TikTok', 'https://tiktok.com/@fixture'], ['YouTube', 'https://youtube.com/@fixture'],
  ['Facebook', 'https://facebook.com/fixture'], ['Spotify', 'https://open.spotify.com/artist/fixture'], ['Pinterest', 'https://pinterest.com/fixture'], ['LinkedIn', 'https://linkedin.com/in/fixture']];
const icons = (n: number): FixtureBlock => ({ type: 'social_links', items: ICONS.slice(0, n).map(([label, url]) => ({ label, url })) });
const bio = (text = 'A short line about what you offer.'): FixtureBlock => ({ type: 'bio', title: { align: 'center', font: '', bold: false, size: 'base' }, items: [{ label: text, url: null }] });
const PRODUCT_NAMES = ['First Product', 'Second Product', 'Third Product', 'Fourth Product', 'Fifth Product', 'Sixth Product'];
const product = (n: number, extra: Row = {}): Row => ({ label: PRODUCT_NAMES[n], url: `${FIXTURE}/p${n}`, image_url: img(['demo-business-p1', 'demo-business-p2', 'demo-photo-4', 'demo-shoot', 'demo-creator', 'demo-photo-1'][n]), price: [24, 18, 42, 30, 12, 9][n], currency: 'USD', ...extra });
const products = (items: Row[], layout = 'mosaic', more: Row = {}): FixtureBlock => ({ type: 'product_cards', title: { layout, autoScroll: false, ...more }, items });
const three = () => [product(0, { badge: 'Latest', cta_label: 'Buy' }), product(1, { compare_at_price: 25 }), product(2)];
/** Two small links with no picture (text tiles under the theme), the WhatsApp link, and one more. */
const links = (more: Row[] = []): FixtureBlock => ({ type: 'links', title: 'Links', items: [
  { label: 'First Link', url: `${FIXTURE}/one`, size: 'small', subtitle: 'Tile note' },
  { label: 'Second Link', url: `${FIXTURE}/two`, size: 'small' },
  { label: 'Chat on WhatsApp', url: 'https://wa.me/15550100', subtitle: 'Replies in 1 h' },
  { label: 'Another Link', url: `${FIXTURE}/four` },
  ...more,
] });
const email = (more: Row = {}): FixtureBlock => ({ type: 'email_subscribe', items: [{ label: 'Email', url: null, badge: JSON.stringify({
  title: 'Stay up to date', placeholder: 'your@email.com', button_label: 'Subscribe', success_message: 'Thanks!', redirect_url: '', collect_name: false,
  small_label: 'Newsletter', short_line: 'A short line about it.', ...more,
}) }] });
// Block ids go 100, 200, …; a block's items 101, 102, …: the links block is the fourth.
const WHATSAPP = uuid(403);
const OTHER = uuid(404);
const std = () => [icons(4), bio(), products(three()), links(), email()];
const page0 = (more: Partial<Pin> = {}): Pin => ({ blocks: std(), options: { dockedLink: WHATSAPP }, ...more });

const WORDS = {
  en: {
    links: 'Featured Links', products: 'Products', email: 'Email Capture', style: 'Style', save: 'Save', layouts: ['Full', 'Filmstrip', 'Grid', 'Mosaic'],
    boxed: 'Boxed', underline: 'Underline', smallLabel: 'Small label (optional)', shortLine: 'Short line (optional)', dock: 'Dock this link at the bottom',
    pro: 'Mosaic, Underline and a docked link with Pro', made: 'Made with', cta: 'Create your free page',
  },
  es: {
    links: 'Enlaces destacados', products: 'Productos', email: 'Captura de correo', style: 'Estilo', save: 'Guardar', layouts: ['Completo', 'Tira', 'Cuadrícula', 'Mosaico'],
    boxed: 'Con caja', underline: 'Subrayado', smallLabel: 'Etiqueta pequeña (opcional)', shortLine: 'Frase corta (opcional)', dock: 'Fijar este enlace abajo',
    pro: 'Mosaico, Subrayado y un enlace fijo con Pro', made: 'Hecho con', cta: 'Crea tu página gratis',
  },
} as const;
type Lang = keyof typeof WORDS;
const LANGS: Lang[] = ['en', 'es'];
const WIDTHS = [360, 390, 1440] as const;
const NUMBERS = !!process.env.SHOWCASE_NUMBERS;
const near = (got: number | undefined | null, want: number, by = 1) => expect(Math.abs((got ?? NaN) - want), `${got} is within ${by} of ${want}`).toBeLessThanOrEqual(by);
const dump = (name: string, value: unknown) => { if (NUMBERS) console.log(`NUMBERS ${test.info().project.name} ${name} ${JSON.stringify(value)}`); };

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); Object.assign(WHO, { name: 'Your Name', handle: 'username' }); });

// ── Reading the page ────────────────────────────────────────────────────────
/**
 * Everything the checks read, taken in ONE pass (the blocks spring in, so two
 * reads can disagree). Lengths are the page's own CSS pixels: inside the
 * desktop stage (1440) and the editor's phone they are divided by the frame's
 * scale; a page box is measured from the top of the page, the docked bar from
 * the top of the screen it is pinned to.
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
  const rect = (n: Element | Range, pinned = false) => {
    const r = n.getBoundingClientRect();
    const dy = pinned ? 0 : scrolled;
    return { x: round((r.left - f.left) / k), y: round((r.top - f.top) / k + dy), w: round(r.width / k), h: round(r.height / k), right: round((r.right - f.left) / k), bottom: round((r.bottom - f.top) / k + dy) };
  };
  const css = (n: Element) => getComputedStyle(n);
  const px = (v: string) => round(parseFloat(v));
  const col = (c: string) => {
    const m = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/.exec(c);
    if (!m) return c;
    const [r, g, b] = [m[1], m[2], m[3]].map((v) => Math.round(parseFloat(v) * 255));
    return m[4] === undefined || +m[4] === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${+(+m[4]).toFixed(2)})`;
  };
  const ink = (n: Element, pinned = false) => { const range = document.createRange(); range.selectNodeContents(n); return rect(range, pinned); };
  const words = (n: Element | null | undefined, pinned = false) => (n ? {
    text: (n.textContent ?? '').trim(), size: px(css(n).fontSize), weight: css(n).fontWeight, font: css(n).fontFamily, color: col(css(n).color),
    transform: css(n).textTransform, spacing: px(css(n).letterSpacing) || 0, shadow: css(n).textShadow, box: rect(n, pinned), ink: ink(n, pinned),
    cut: (n as HTMLElement).scrollWidth > (n as HTMLElement).clientWidth + 1,
  } : null);

  const root = shown('[data-look-theme], [data-photo-edge]')[0] ?? null;
  const hero = shown('[data-testid="hero-sticky"]')[0] ?? null;
  const h1 = shown('[data-name-scrim] h1')[0] ?? null;
  const handle = shown('[data-name-scrim] p')[0] ?? null;
  const row = shown('[data-name-scrim] [data-icon-row], [data-icon-row]')[0] ?? null;
  const mosaic = shown('.mosaic')[0] ?? null;
  const mail = shown('.email-line')[0] ?? null;
  const field = mail ? shown('.email-line-field', mail) : [];
  const footer = shown('.row-footer')[0] ?? null;
  const bar = shown('.docked-bar')[0] ?? null;
  const sections = shown('section').filter((s) => s.getBoundingClientRect().height > 0);
  const pageBox = host ?? document.documentElement;
  return {
    frame: { w: round(f.width / k), h: round(f.height / k) },
    scrolled: round(scrolled), scrollMax: round(pageBox.scrollHeight - pageBox.clientHeight),
    theme: shown('[data-look-theme]')[0]?.getAttribute('data-look-theme') ?? null,
    edge: shown('[data-photo-edge]')[0]?.getAttribute('data-photo-edge') ?? null,
    photo: hero && rect(hero),
    h1: words(h1),
    nameRects: h1 ? (() => { const range = document.createRange(); range.selectNodeContents(h1); return [...range.getClientRects()].map((r) => ({ x: round((r.left - f.left) / k), y: round((r.top - f.top) / k + scrolled), right: round((r.right - f.left) / k), bottom: round((r.bottom - f.top) / k + scrolled) })); })() : [],
    nameLines: h1 ? (() => { const range = document.createRange(); range.selectNodeContents(h1); return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size; })() : 0,
    handle: words(handle),
    icons: row && {
      inRow: !!row.closest('[data-name-scrim]'),
      items: shown('a, button', row).filter((n) => !n.closest('[data-icon-trailing]') && !n.matches('[data-icon-trailing]') && n.getAttribute('aria-hidden') !== 'true').map((n) => {
        const glyph = n.querySelector('svg, img');
        return { box: rect(n), href: n.getAttribute('href'), bg: css(n).backgroundColor, glyph: glyph ? rect(glyph) : null };
      }),
    },
    headline: words(shown('.bio-headline')[0]),
    sections: sections.map((s) => rect(s)),
    mosaic: mosaic && {
      box: rect(mosaic),
      tiles: shown('.mosaic-tile', mosaic).map((tile) => {
        const picture = tile.querySelector('img');
        return {
          shape: tile.getAttribute('data-mosaic-tile'), picture: tile.getAttribute('data-mosaic-picture'), href: tile.getAttribute('href'), box: rect(tile),
          radius: px(css(tile).borderTopLeftRadius), color: col(css(tile).color), bg: col(css(tile).backgroundColor), fit: picture ? css(picture).objectFit : null,
          shade: !!tile.querySelector('.mosaic-shade'),
          label: words(tile.querySelector('[data-mosaic-label]')), name: words(tile.querySelector('[data-mosaic-name]')), price: words(tile.querySelector('[data-mosaic-price]')),
          go: tile.querySelector('.mosaic-go') ? { box: rect(tile.querySelector('.mosaic-go')!), bg: col(css(tile.querySelector('.mosaic-go')!).backgroundColor), color: col(css(tile.querySelector('.mosaic-go')!).color) } : null,
          adult: !!tile.querySelector('.mosaic-adult'), text: (tile.textContent ?? '').trim(),
        };
      }),
    },
    tiles: shown('.text-tile').map((tile) => ({
      href: tile.getAttribute('href'), box: rect(tile), radius: px(css(tile).borderTopLeftRadius), bg: col(css(tile).backgroundColor),
      title: words(tile.querySelector('[data-text-tile-title]')), line: words(tile.querySelector('[data-text-tile-line]')), arrow: !!tile.querySelector('svg'),
    })),
    cards: shown('.lb-row .lb-velvet').length,
    email: mail && {
      box: rect(mail), label: words(mail.querySelector('[data-email-label]')), title: words(mail.querySelector('[data-email-title]')), line: words(mail.querySelector('[data-email-line]')),
      fields: field.map((el) => ({ box: rect(el), rule: [px(css(el).borderBottomWidth), col(css(el).borderBottomColor)], input: el.querySelector('input') ? { type: el.querySelector('input')!.type, hint: el.querySelector('input')!.placeholder, size: px(css(el.querySelector('input')!).fontSize), box: rect(el.querySelector('input')!), bg: css(el.querySelector('input')!).backgroundColor } : null })),
      button: (() => { const b = mail.querySelector('[data-email-button]'); return b ? { ...words(b)!, arrow: !!b.querySelector('svg'), bg: css(b).backgroundColor } : null; })(),
      error: words(mail.querySelector('[data-email-error]')), done: words(mail.querySelector('[data-email-done]')),
    },
    boxedEmail: shown('form input[type="email"]').filter((n) => !n.closest('.email-line')).length,
    footer: footer && {
      box: rect(footer), brand: words(footer.querySelector('a')), brandLines: [...(footer.querySelector('a')?.children ?? [])].map((n) => (n.textContent ?? '').trim()),
      role: words(footer.querySelector('[data-footer-role]')), href: footer.querySelector('a')?.getAttribute('href') ?? null,
    },
    lastBottom: Math.max(0, ...shown('section, .row-footer, footer').filter((n) => n.getBoundingClientRect().height > 0).map((n) => rect(n).bottom)),
    pageEnd: round(pageBox.scrollHeight),
    dock: bar && {
      box: rect(bar, true), look: bar.getAttribute('data-docked-bar'), item: bar.getAttribute('data-docked-item'), href: bar.getAttribute('href'), target: bar.getAttribute('target'),
      bg: col(css(bar).backgroundColor), radius: px(css(bar).borderTopLeftRadius), color: col(css(bar).color), animation: css(bar).animationName, z: css(bar.parentElement!).zIndex,
      icon: !!bar.querySelector(':scope > svg, :scope > img'), title: words(bar.querySelector('[data-docked-title]'), true), note: words(bar.querySelector('[data-docked-note]'), true),
      go: (() => { const g = bar.querySelector('.docked-go')!; return { box: rect(g, true), bg: col(css(g).backgroundColor), color: col(css(g).color) }; })(),
      inFrame: !host || (host.parentElement ?? host).contains(bar),
    },
    whatsapp: shown('a, button').filter((n) => /Chat on WhatsApp/.test(n.textContent ?? '') && !n.closest('.docked-bar')).length,
    room: shown('[data-dock-room]').length,
    editing: shown('input[placeholder^="@"]').length > 0,
    overflow: round(pageBox.scrollWidth - pageBox.clientWidth),
  };
});
type View = Awaited<ReturnType<typeof view>>;
/** Scrolls the page (the window, the desktop stage or the editor's phone) to y. */
const scrollTo = (page: Page, y: number) => page.evaluate(async (top) => {
  const host = [document.querySelector<HTMLElement>('[data-testid="desk-stage-scroll"]'), ...document.querySelectorAll<HTMLElement>('[data-testid="device-frame-scroll"]')].find((n) => n && n.getBoundingClientRect().width > 0);
  if (host) host.scrollTop = top; else window.scrollTo(0, top);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}, y);
const readable = async (page: Page, where: string) => {
  const name = await contrastOf(page, '[data-name-scrim] h1');
  const handle = await contrastOf(page, '[data-name-scrim] p');
  dump(`contrast ${where}`, { name, handle });
  expect(name.pixels, `${where}: the name was measured`).toBeGreaterThan(20);
  expect(name.worst, `${where}: the name reads at 3:1`).toBeGreaterThanOrEqual(3);
  expect(handle.worst, `${where}: the handle reads at 4.5:1`).toBeGreaterThanOrEqual(4.5);
};
/** The row: the name's line, the @handle on it, the icons at its right end, 16px from the page's sides. */
function checkRow(v: View, count: number, where: string) {
  expect(v.h1, where).toMatchObject({ size: 13, weight: '600', transform: 'uppercase' });
  near(v.h1!.spacing, 2.86, 0.05);
  near(v.h1!.ink.x, 16, 0.6);
  expect(v.handle).toMatchObject({ text: `@${WHO.handle}`, size: 13.5 });
  expect(v.icons!.inRow, `${where}: the icons are in the name's row`).toBe(true);
  expect(v.icons!.items.length, `${where}: every icon`).toBe(count);
  for (const [i, icon] of v.icons!.items.entries()) {
    expect([icon.box.w, icon.bg], `${where}: icon ${i} is a plain 34px box`).toEqual([34, 'rgba(0, 0, 0, 0)']);
    expect(icon.box.h, `${where}: a 44px tap area`).toBeGreaterThanOrEqual(44);
    expect([icon.glyph!.w, icon.glyph!.h]).toEqual([17, 17]);
    if (i) near(icon.glyph!.x - v.icons!.items[i - 1].glyph!.right, 17, 0.6);
  }
  near(v.icons!.items[count - 1].glyph!.right, v.frame.w - 16, 0.6);
  // The icons sit on the name's first line.
  const mid = v.icons!.items[0].glyph!.y + 8.5;
  near(mid, v.h1!.box.y + 9, 2.5);
}

// ── 1. The page ─────────────────────────────────────────────────────────────
for (const lang of LANGS) {
  for (const width of WIDTHS) {
    test(`${lang} ${width}: the Showcase page: a clean photo edge, the name row, the headline, the mosaic, text tiles, the underline field, the footer row and the docked link; nothing runs sideways`, async ({ page }) => {
      const L = WORDS[lang];
      await sized(page, width);
      await openPublic(page, page0({ lang }));
      const v = await view(page);
      dump(`page ${lang} ${width}`, v);
      expect([v.theme, v.edge]).toEqual(['vitrina', 'reveal']);
      // The photo ends in a straight line: no fade layer is drawn over its foot.
      expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-testid="hero-sticky"] + div > div')].filter((n) => /mask|linear-gradient/.test(n.getAttribute('style') ?? '') && n.getBoundingClientRect().height > 0 && n.getBoundingClientRect().height < 80 && !n.textContent).length), 'no fade layer').toBe(0);
      // The row starts 20px under the photo; the name is the page's text colour, no shadow.
      near(v.h1!.box.y - v.photo!.bottom, 21, 1.5);
      expect(v.h1).toMatchObject({ text: 'Your Name', color: rgb('#EDEBE6'), shadow: 'none' });
      expect(v.h1!.font).toContain('DM Sans');
      expect(v.handle!.color).toBe(rgb('#EDEBE6', 0.68));
      near(v.handle!.box.y, v.h1!.box.y, 1.5);
      near(v.handle!.box.x - v.h1!.ink.right, 12, 3.5);
      checkRow(v, 4, `${lang} ${width}`);
      // The headline: 32px, weight 300, at the left, 16px under the row.
      expect(v.headline).toMatchObject({ text: 'A short line about what you offer.', size: 32, weight: '300', color: rgb('#EDEBE6') });
      near(v.headline!.box.x, 16, 0.6);
      near(v.headline!.box.y - (v.h1!.box.y + 18), 16, 1.5);
      expect(v.headline!.box.w).toBeLessThanOrEqual(340);
      // The mosaic: 12px from the sides, 24px under the headline, 6px apart, corners 6, shapes kept.
      const m = v.mosaic!;
      near(m.box.x, 12, 0.6); near(m.box.w, v.frame.w - 24, 0.6);
      near(m.box.y - v.headline!.box.bottom, 24, 1.5);
      expect(m.tiles.map((t) => t.shape)).toEqual(['wide', 'half', 'half']);
      near(m.tiles[0].box.w / m.tiles[0].box.h, 366 / 184, 0.02);
      for (const half of m.tiles.slice(1)) near(half.box.w / half.box.h, 180 / 196, 0.02);
      near(m.tiles[1].box.y - m.tiles[0].box.bottom, 6, 0.6);
      near(m.tiles[2].box.x - m.tiles[1].box.right, 6, 0.6);
      for (const tile of m.tiles) expect([tile.radius, tile.fit, tile.shade, tile.color], 'a picture tile').toEqual([6, 'cover', true, rgb('#EDEBE6')]);
      if (width === 390) expect([m.tiles[0].box.h, m.tiles[1].box.w, m.tiles[1].box.h]).toEqual([184, 180, 196]);
      // The wide tile: its small label, its name at 25px, its price, the round button; no Buy label anywhere.
      expect(m.tiles[0].label).toMatchObject({ text: 'Latest', size: 11, weight: '600', transform: 'uppercase' });
      expect(m.tiles[0].name).toMatchObject({ text: 'First Product', size: 25, weight: '300' });
      expect(m.tiles[0].price).toMatchObject({ size: 14 });
      expect(m.tiles[0].price!.text).toContain('24');
      expect([m.tiles[0].go!.box.w, m.tiles[0].go!.box.h, m.tiles[0].go!.bg, m.tiles[0].go!.color]).toEqual([38, 38, rgb('#EDEBE6'), rgb('#050505')]);
      near(m.tiles[0].box.right - m.tiles[0].go!.box.right, 12, 0.6);
      expect(m.tiles[1].name).toMatchObject({ text: 'Second Product', size: 17 });
      expect([m.tiles[1].label, m.tiles[1].go]).toEqual([null, null]);
      expect(m.tiles[1].price!.text.replace(/\s/g, '')).toMatch(/18.*25/);
      for (const tile of m.tiles) expect(tile.text, 'no Buy label').not.toMatch(/Buy|Comprar/);
      // Text tiles: 78 tall, in the mosaic's own grid, 6px under it.
      expect(v.tiles.length).toBe(2);
      near(v.tiles[0].box.y - m.box.bottom, 6, 0.8);
      for (const tile of v.tiles) expect([tile.box.h, tile.radius, tile.arrow, tile.title!.size]).toEqual([78, 6, true, 16]);
      near(v.tiles[0].box.x, 12, 0.6); near(v.tiles[1].box.right, v.frame.w - 12, 0.6); near(v.tiles[1].box.x - v.tiles[0].box.right, 6, 0.6);
      expect(v.tiles[0].line).toMatchObject({ text: 'Tile note', size: 13, color: rgb('#EDEBE6', 0.68) });
      expect(v.tiles[1].line).toBeNull();
      // The email block: 46px under the block before it; one underline; the button is words and an arrow.
      const e = v.email!;
      const before = v.sections.filter((s) => s.bottom <= e.box.y + 0.5).pop()!;
      near(e.box.y - before.bottom, 46, 1.5);
      expect(e.label).toMatchObject({ size: 11, weight: '600', transform: 'uppercase', color: rgb('#EDEBE6', 0.68) });
      expect(e.title).toMatchObject({ size: 30, weight: '300' });
      expect(e.line).toMatchObject({ size: 15, color: rgb('#EDEBE6', 0.68) });
      expect(e.fields.length).toBe(1);
      expect(e.fields[0].rule).toEqual([1, rgb('#EDEBE6', 0.5)]);
      expect(e.fields[0].input).toMatchObject({ type: 'email', size: 17, bg: 'rgba(0, 0, 0, 0)' });
      near(e.fields[0].input!.box.x, 16, 0.6);
      expect(e.button).toMatchObject({ size: 15, weight: '600', arrow: true, bg: 'rgba(0, 0, 0, 0)' });
      expect(e.button!.box.h, 'a 44px tap area').toBeGreaterThanOrEqual(44);
      near(e.button!.box.right, v.frame.w - 16, 0.6);
      expect(v.boxedEmail, 'no boxed field').toBe(0);
      // The footer: today's two lines at the left, the short line at the right.
      const foot = v.footer!;
      near(foot.box.y - e.box.bottom, 34, 1.5);
      near(foot.brand!.box.x, 16, 0.6); near(foot.role!.box.right, v.frame.w - 16, 0.6);
      expect(foot.brandLines[0]).toContain(L.made);
      expect(foot.brandLines[1]).toContain(L.cta);
      expect([foot.role!.text, foot.href]).toEqual(['Your City', '/?ref=badge']);
      // The docked link: 58 tall, 12px from the sides, 16px above the bottom; the page keeps room for it.
      const d = v.dock!;
      expect([d.box.h, d.radius, d.item, d.href, d.target, d.look, d.icon]).toEqual([58, 29, WHATSAPP, 'https://wa.me/15550100', '_blank', 'dark', true]);
      near(d.box.x, 12, 0.6); near(d.box.w, v.frame.w - 24, 0.6); near(v.frame.h - d.box.bottom, 16, 0.8);
      expect(d.title).toMatchObject({ size: 16, weight: '500' });
      expect(d.note).toMatchObject({ size: 13 });
      expect([d.go.box.w, d.go.box.h, d.go.bg, d.go.color]).toEqual([42, 42, rgb('#EDEBE6'), rgb('#050505')]);
      expect(d.inFrame, 'inside the phone frame on the desktop stage').toBe(true);
      expect([v.whatsapp, v.room], 'the docked link is not drawn a second time; the page leaves room').toEqual([0, 1]);
      expect(v.overflow, 'nothing runs sideways').toBeLessThanOrEqual(0);
      // At every scroll depth the bar is in the same place, and the last item ends above it.
      for (const y of [120, 600, v.scrollMax]) {
        await scrollTo(page, y);
        const s = await view(page);
        expect([s.dock!.box.x, s.dock!.box.y, s.dock!.box.w], `scrolled to ${y}`).toEqual([d.box.x, d.box.y, d.box.w]);
        if (y === v.scrollMax) expect(s.lastBottom - s.scrolled, 'the last item ends above the bar').toBeLessThanOrEqual(s.dock!.box.y + 0.5);
      }
    });
  }
}

// ── 2. The row ──────────────────────────────────────────────────────────────
test('the row: with 2, 4 and 7 icons they stay at the right; a long name wraps under them and lets the handle drop to its own line; nothing runs sideways at 360', async ({ page }) => {
  for (const width of [360, 390]) {
    await sized(page, width);
    for (const count of [2, 4, 7]) {
      await openPublic(page, page0({ blocks: [icons(count), bio(), links()] }));
      const v = await view(page);
      checkRow(v, count, `${count} icons at ${width}`);
      expect(v.overflow).toBeLessThanOrEqual(0);
    }
    Object.assign(WHO, { name: 'A Considerably Longer Shop Name Here' });
    await openPublic(page, page0({ blocks: [icons(4), bio(), links()] }));
    const long = await view(page);
    dump(`long name ${width}`, { h1: long.h1, handle: long.handle, lines: long.nameLines });
    expect(long.nameLines, 'the name wraps').toBeGreaterThanOrEqual(2);
    checkRow(long, 4, `long name at ${width}`);
    for (const line of long.nameRects) {
      for (const icon of long.icons!.items) expect(line.right <= icon.glyph!.x || line.y >= icon.glyph!.bottom || line.bottom <= icon.glyph!.y, 'the name stays clear of the icons').toBe(true);
    }
    expect(long.handle!.box.y, 'the handle drops under the name\'s first line').toBeGreaterThan(long.h1!.box.y + 10);
    expect(long.handle!.box.right).toBeLessThanOrEqual(long.frame.w - 16 + 0.5);
    near(long.headline!.box.y - Math.max(long.h1!.ink.bottom, long.handle!.box.bottom), 16, 3);
    expect(long.overflow).toBeLessThanOrEqual(0);
    Object.assign(WHO, { name: 'Your Name' });
  }
});

// ── 3. The headline ─────────────────────────────────────────────────────────
test('the headline: a page with no bio has no headline and no gap, and the mosaic starts 24px under the row; a long bio wraps inside the page', async ({ page }) => {
  await sized(page, 390);
  await openPublic(page, page0({ blocks: [icons(4), products(three()), links()] }));
  const none = await view(page);
  expect(none.headline).toBeNull();
  near(none.mosaic!.box.y - (none.h1!.box.y + 18), 24, 2);
  await sized(page, 360);
  await openPublic(page, page0({ blocks: [icons(4), bio('Botanical skincare, made by hand in small batches, shipped nationwide every week.'), links()] }));
  const long = await view(page);
  expect(long.headline!.box.right).toBeLessThanOrEqual(344.5);
  expect(long.headline!.box.h, 'it wraps').toBeGreaterThan(100);
  expect(long.overflow).toBeLessThanOrEqual(0);
  // A hero page with no theme that asks for nothing draws today's bio.
  await openPublic(page, { blocks: [icons(4), bio(), links()], page: 'plain' });
  expect((await view(page)).headline).toBeNull();
});

// ── 4. The mosaic ───────────────────────────────────────────────────────────
test('the mosaic with 1, 2, 3 and 6 products: the first wide, the rest in pairs, a last one alone wide; with and without pictures and prices; price settings and the 18+ gate as today', async ({ page }) => {
  const shapes: Record<number, string[]> = { 1: ['wide'], 2: ['wide', 'wide'], 3: ['wide', 'half', 'half'], 6: ['wide', 'half', 'half', 'half', 'half', 'wide'] };
  for (const width of [360, 390]) {
    await sized(page, width);
    for (const count of [1, 2, 3, 6]) {
      await openPublic(page, page0({ blocks: [icons(2), products(PRODUCT_NAMES.slice(0, count).map((_, n) => product(n))), links()] }));
      const m = (await view(page)).mosaic!;
      expect(m.tiles.map((t) => t.shape), `${count} products at ${width}`).toEqual(shapes[count]);
      for (const tile of m.tiles) {
        near(tile.box.w / tile.box.h, tile.shape === 'wide' ? 366 / 184 : 180 / 196, 0.02);
        expect(tile.box.right, 'inside the page').toBeLessThanOrEqual(width - 12 + 0.5);
        expect(tile.name!.ink.right, 'the name stays in its tile').toBeLessThanOrEqual(tile.box.right - 13.5);
      }
    }
  }
  // Without pictures: a surface a little off the page colour, the caption in the page's text colour. Without prices: no price line.
  await sized(page, 390);
  await openPublic(page, page0({ set: 'creator', blocks: [icons(2), products([product(0, { image_url: null }), product(1, { image_url: null, price: null }), product(2, { price: null }), product(3, { is_adult: true })]), links()] }));
  const m = (await view(page)).mosaic!;
  dump('mosaic bare', m);
  expect([m.tiles[0].picture, m.tiles[0].shade, m.tiles[0].color, m.tiles[0].name!.color]).toEqual(['no', false, rgb('#141414'), rgb('#141414')]);
  expect(m.tiles[0].bg).toBe(rgb('#141414', 0.05));
  expect(m.tiles[0].go, 'the wide tile keeps its button, in the button colour').toMatchObject({ bg: rgb('#B03A22'), color: rgb('#FFFFFF') });
  expect([m.tiles[1].price, m.tiles[2].price]).toEqual([null, null]);
  expect([m.tiles[2].picture, m.tiles[2].color], 'over a picture the caption is light whatever the page colour').toEqual(['yes', rgb('#EDEBE6')]);
  // 18+: its badge, and no address in the page until the gate is passed.
  expect([m.tiles[3].adult, m.tiles[3].href, m.tiles[0].href]).toEqual([true, null, `${FIXTURE}/p0`]);
  await page.locator('.mosaic-tile').nth(3).click();
  await expect(page.getByRole('alertdialog').or(page.getByRole('dialog')).first()).toBeVisible();
  // "Show price" off: no price on any tile.
  await openPublic(page, page0({ blocks: [icons(2), products(three(), 'mosaic', { showPrice: false }), links()] }));
  expect((await view(page)).mosaic!.tiles.map((t) => t.price)).toEqual([null, null, null]);
  // Every other layout is today's: no mosaic.
  await openPublic(page, page0({ blocks: [icons(2), products(three(), 'grid'), links()] }));
  expect((await view(page)).mosaic).toBeNull();
});

// ── 5. Text tiles ───────────────────────────────────────────────────────────
test('text tiles: under the theme a small paired link with no picture is a tile and one with a picture stays a card; on a page without the theme both are today\'s cards', async ({ page }) => {
  const pairs = (): FixtureBlock => ({ type: 'links', title: 'Links', items: [
    { label: 'First Link', url: `${FIXTURE}/one`, size: 'small', subtitle: 'A short line' },
    { label: 'A Second Link With A Long Title', url: `${FIXTURE}/two`, size: 'small', subtitle: 'A short line that is longer than the tile' },
    { label: 'Picture Link', url: `${FIXTURE}/five`, size: 'small', image_url: img('demo-shoot') },
    { label: 'Other Picture', url: `${FIXTURE}/six`, size: 'small', image_url: img('demo-photo-2') },
    { label: 'Gated', url: `${FIXTURE}/seven`, size: 'small', is_adult: true },
    { label: 'Plain', url: `${FIXTURE}/eight`, size: 'small' },
  ] });
  for (const width of [360, 390]) {
    await sized(page, width);
    await openPublic(page, page0({ set: 'creator', blocks: [icons(2), pairs()], options: {} }));
    const v = await view(page);
    dump(`tiles ${width}`, v.tiles);
    expect(v.tiles.map((t) => t.title!.text)).toEqual(['First Link', 'A Second Link With A Long Title', 'Gated', 'Plain']);
    expect(v.cards, 'the two with pictures stay cards').toBe(2);
    for (const tile of v.tiles) {
      expect([tile.box.h, tile.bg, tile.title!.color]).toEqual([78, rgb('#141414', 0.05), rgb('#141414')]);
      expect(tile.title!.box.right, 'the words stay in the tile').toBeLessThanOrEqual(tile.box.right - 12);
    }
    expect(v.tiles[1].title!.cut, 'a long title is cut with an ellipsis').toBe(true);
    expect([v.tiles[0].href, v.tiles[2].href, v.tiles[2].line!.text]).toEqual([`${FIXTURE}/one`, null, '18+']);
    expect(v.overflow).toBeLessThanOrEqual(0);
  }
  await openPublic(page, { blocks: [icons(2), pairs()], page: 'plain' });
  const plain = await view(page);
  expect([plain.tiles.length, plain.cards]).toEqual([0, 6]);
});

// ── 6. The underline field ──────────────────────────────────────────────────
test('the underline field: with a name field a second underline sits above; with no small label and no short line nothing leaves a gap; a failed send is said in the page\'s text colour; a light page the same', async ({ page }) => {
  await sized(page, 360);
  await openPublic(page, page0({ set: 'creator', blocks: [icons(2), links(), email({ collect_name: true, name_placeholder: 'Your name' })] }));
  const v = await view(page);
  dump('email', v.email);
  expect(v.email!.fields.map((f) => f.input!.type)).toEqual(['text', 'email']);
  expect(v.email!.fields[0].box.bottom).toBeLessThan(v.email!.fields[1].box.y);
  for (const f of v.email!.fields) expect(f.rule).toEqual([1, rgb('#141414', 0.5)]);
  expect(v.email!.title!.color).toBe(rgb('#141414'));
  expect(v.overflow).toBeLessThanOrEqual(0);
  // The send is refused on the wire: the error is drawn, readable.
  await page.locator('.email-line input[type="email"]').fill('name@example.com');
  await page.locator('[data-email-button]').click();
  await expect(page.locator('[data-email-error]')).toBeVisible();
  expect((await view(page)).email!.error).toMatchObject({ color: rgb('#141414'), weight: '600' });
  // Sent: the message takes the field's place.
  await page.route('**/rest/v1/rpc/subscribe_to_page*', (route) => route.fulfill({ json: { success: true } }));
  await page.locator('[data-email-button]').click();
  await expect(page.locator('[data-email-done]')).toBeVisible();
  expect((await view(page)).email!.done).toMatchObject({ text: 'Thanks!', color: rgb('#141414') });
  // No label, no short line: the title is first, and the field follows it.
  await openPublic(page, page0({ blocks: [icons(2), links(), email({ small_label: '', short_line: '' })] }));
  const bare = (await view(page)).email!;
  expect([bare.label, bare.line]).toEqual([null, null]);
  near(bare.title!.box.y, bare.box.y, 0.6);
  near(bare.fields[0].box.y - bare.title!.box.bottom, 22, 1);
  // A page without the theme that never asked for it keeps the boxed field, with the two lines when typed.
  await openPublic(page, { blocks: [icons(2), links(), email()], page: 'plain' });
  const plain = await view(page);
  expect([plain.email, plain.boxedEmail]).toEqual([null, 1]);
  await expect(page.getByText('Newsletter', { exact: true }).filter({ visible: true }).first()).toBeVisible();
});

// ── 7. The docked link ──────────────────────────────────────────────────────
test('the docked link: dark on a dark page and light on a light one; a long title is cut and the button stays; an 18+ link keeps its gate; on a page of any style; none when the link is gone', async ({ page }) => {
  await sized(page, 360);
  await openPublic(page, page0({ set: 'creator' }));
  const light = (await view(page)).dock!;
  expect([light.look, light.bg, light.color, light.go.bg, light.go.color]).toEqual(['light', 'rgba(255, 255, 255, 0.8)', rgb('#141414'), rgb('#B03A22'), rgb('#FFFFFF')]);
  await openPublic(page, page0({ set: 'coach' }));
  const dark = (await view(page)).dock!;
  expect([dark.look, dark.bg, dark.color, dark.go.bg, dark.go.color]).toEqual(['dark', 'rgba(34, 34, 34, 0.74)', rgb('#FFFFFF'), rgb('#D8FF3D'), rgb('#0A0A0A')]);
  expect(dark.animation, 'no motion under reduced motion').toBe('none');
  expect(+dark.z, 'under the header, the gate and every dialog').toBeLessThan(50);
  // A long title: cut with an ellipsis; the note and the button stay inside the bar.
  await openPublic(page, page0({ blocks: [icons(2), links([{ label: 'Order everything on WhatsApp today and get it tomorrow', url: 'https://wa.me/15550111', subtitle: 'Replies in 1 h' }])], options: { dockedLink: uuid(205) } }));
  const long = await view(page);
  expect(long.dock!.title!.cut).toBe(true);
  expect(long.dock!.go.box.right).toBeLessThanOrEqual(long.dock!.box.right - 7.5);
  expect(long.dock!.title!.box.right).toBeLessThanOrEqual(long.dock!.go.box.x);
  expect(long.overflow).toBeLessThanOrEqual(0);
  // 18+: no address in the page; a tap raises the gate.
  await openPublic(page, page0({ blocks: [icons(2), links([{ label: 'Gated Link', url: `${FIXTURE}/adult`, is_adult: true }])], options: { dockedLink: uuid(205) } }));
  const gated = (await view(page)).dock!;
  expect([gated.href, gated.note!.text]).toEqual([null, '18+']);
  await page.locator('.docked-bar').click();
  await expect(page.getByRole('alertdialog').or(page.getByRole('dialog')).first()).toBeVisible();
  // Any page style: a full-screen page, and a hero page with no theme.
  await openPublic(page, page0({ style: 'full_bleed' }));
  expect((await view(page)).dock).toMatchObject({ look: 'dark', item: WHATSAPP });
  await openPublic(page, { blocks: std(), page: 'plain', options: { dockedLink: WHATSAPP } });
  const plain = await view(page);
  expect([plain.theme, plain.dock!.item, plain.whatsapp, plain.room]).toEqual([null, WHATSAPP, 0, 1]);
  // The link is gone (deleted, or its block switched off): no bar, no room, the page as it was.
  await openPublic(page, page0({ options: { dockedLink: uuid(999) } }));
  const gone = await view(page);
  expect([gone.dock, gone.room, gone.whatsapp]).toEqual([null, 0, 1]);
});

// STOREFRONT.LOOK.1 (ride-along) — the note goes before the title is cut.
test('the docked link at 360: a title that only fits without its small note drops the note and is shown whole; on a wider screen the note is back', async ({ page }) => {
  const pin = page0({ blocks: [icons(2), links([{ label: 'Order on WhatsApp today', url: 'https://wa.me/15550111', subtitle: 'Replies in 1 h' }])], options: { dockedLink: uuid(205) } });
  await sized(page, 360);
  await openPublic(page, pin);
  const narrow = (await view(page)).dock!;
  expect([narrow.title!.text, narrow.title!.cut, narrow.note!.box.w], 'the whole title, and no note').toEqual(['Order on WhatsApp today', false, 0]);
  expect(narrow.title!.box.right).toBeLessThanOrEqual(narrow.go.box.x);
  expect(narrow.go.box.right, 'the button stays at the right end').toBeGreaterThan(narrow.box.right - 60);
  await sized(page, 430);
  await openPublic(page, pin);
  const wide = (await view(page)).dock!;
  expect([wide.title!.cut, wide.note!.text]).toEqual([false, 'Replies in 1 h']);
  expect(wide.note!.box.w, 'the note is shown where there is room').toBeGreaterThan(40);
});

test('motion: the docked link slides up once on a visitor\'s first load', async ({ page }) => {
  await sized(page, 390);
  await openPublic(page, page0());
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await expect(page.locator('.docked-bar')).toBeVisible({ timeout: 30_000 });
  expect(await page.locator('.docked-bar').evaluate((el) => [getComputedStyle(el).animationName, getComputedStyle(el).animationIterationCount])).toEqual(['docked-rise', '1']);
});

for (const width of [390, 1440] as const) {
  test(`${width}: the Visitor view draws the docked link inside the phone and leaves it out of its block; the canvas draws no bar and keeps the link in its block; opening writes nothing`, async ({ page }) => {
    await sized(page, width);
    const canvas = await openCanvas(page, page0());
    const edit = await view(page);
    expect([edit.editing, edit.dock, edit.room, edit.theme]).toEqual([true, null, 0, 'vitrina']);
    await expect(page.getByText('Chat on WhatsApp', { exact: true }).filter({ visible: true }).first()).toBeVisible();
    expect(edit.tiles.length, 'the canvas draws the tiles').toBe(2);
    expect(edit.mosaic!.tiles.map((t) => t.shape)).toEqual(['wide', 'half', 'half']);
    expect(canvas.sent, 'opening the editor writes nothing').toEqual([]);
    if (width !== 1440) return; // (The Visitor view is the desktop editor's.)
    // (The routes stay; the Visitor view has no name box for the harness to wait on.)
    const visitor = canvas;
    await page.goto('/dashboard/editor?view=visitor');
    await expect.poll(async () => (await view(page)).dock?.item ?? null, { timeout: 15_000 }).toBe(WHATSAPP);
    const v = await view(page);
    dump('visitor', v.dock);
    expect([v.editing, v.whatsapp, v.room, v.dock!.inFrame]).toEqual([false, 0, 1, true]);
    near(v.dock!.box.x, 12, 0.8); near(v.dock!.box.w, v.frame.w - 24, 0.8); near(v.frame.h - v.dock!.box.bottom, 16, 1);
    expect(visitor.sent).toEqual([]);
  });
}

// ── 8. The editors ──────────────────────────────────────────────────────────
const save = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true });
const fitsPanel = (page: Page) => panel(page).evaluate((el) => {
  const box = el.getBoundingClientRect();
  return [...el.querySelectorAll('button, input, textarea, p, label, span')].filter((n) => {
    const r = n.getBoundingClientRect();
    return r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5);
  }).map((n) => (n.textContent ?? '').slice(0, 30));
});
const writes = (canvas: World, table: string) => canvas.sent.filter((s) => s.table === table && s.method === 'PATCH');
const lookOf = (canvas: World) => writes(canvas, 'pages').map((s) => s.body.theme_json?.look?.options ?? {});
/** Opens one link's own screen from the canvas. */
async function openLink(page: Page, title: string) {
  const link = page.locator('.lb-velvet, .text-tile').filter({ visible: true }).filter({ hasText: title }).first();
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await expect(panel(page).getByTestId('link-detail-save')).toBeVisible({ timeout: 15_000 });
  await panelSettled(page);
}

/** Leaves a link's screen. (After a save a toast sits over the footer: the click is sent to the button itself.) */
const closeLink = async (page: Page) => {
  await panel(page).getByTestId('link-detail-cancel').dispatchEvent('click');
  await expect(panel(page).getByTestId('link-detail-save')).toHaveCount(0);
};

for (const lang of LANGS) {
  test(`${lang}: the product editor's Layout has a fourth button, "${WORDS[lang].layouts[3]}": the row fits the panel at 360; picked and saved, it goes into the block's settings beside what is there`, async ({ page }) => {
    const L = WORDS[lang];
    await sized(page, 360);
    const canvas = await openCanvas(page, page0({ lang, blocks: [icons(2), products(three(), 'grid', { showBuy: false }), links()] }));
    await openBlockEditor(page, L.products);
    for (const [i, id] of ['full', 'filmstrip', 'grid', 'mosaic'].entries()) {
      const button = panel(page).getByTestId(`product-layout-${id}`);
      await expect(button).toHaveText(L.layouts[i]);
      expect(await button.locator('.truncate').evaluate((el) => el.scrollWidth <= el.clientWidth), `"${L.layouts[i]}" is whole`).toBe(true);
    }
    expect(await panel(page).locator('[data-testid^="product-layout-"]').evaluateAll((els) => new Set(els.map((el) => Math.round(el.getBoundingClientRect().top))).size), 'one row').toBe(1);
    await expect(panel(page).getByTestId('product-layout-lock')).toHaveCount(0);
    await expect(panel(page).getByTestId('product-layout-grid')).toHaveAttribute('aria-pressed', 'true');
    expect(await fitsPanel(page), 'nothing runs past the panel').toEqual([]);
    await panel(page).getByTestId('product-layout-mosaic').click();
    await expect(panel(page).getByTestId('product-layout-mosaic')).toHaveAttribute('aria-pressed', 'true');
    // (An unpicked button has a border: every name is still whole with Mosaic picked.)
    expect(await panel(page).locator('[data-testid^="product-layout-"] .truncate').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent)), 'every name is whole with Mosaic picked').toEqual([]);
    expect(canvas.sent, 'a pick alone saves nothing').toEqual([]);
    await save(page, L.save).click();
    await expect.poll(() => writes(canvas, 'blocks').length).toBeGreaterThanOrEqual(1);
    expect(JSON.parse(writes(canvas, 'blocks')[0].body.title)).toMatchObject({ layout: 'mosaic', showBuy: false, autoScroll: false });
    expect(writes(canvas, 'pages'), 'the page itself is not written').toEqual([]);
  });

  test(`${lang}: the email editor has Style ("${WORDS[lang].boxed}" / "${WORDS[lang].underline}") and two optional boxes; saved, the Style goes to the page's look in one write and the words into the block; it fits the panel at 360`, async ({ page }) => {
    const L = WORDS[lang];
    await sized(page, 360);
    const canvas = await openCanvas(page, { blocks: [icons(2), links(), email({ small_label: '', short_line: '' })], lang, page: 'plain' });
    await openBlockEditor(page, L.email);
    await expect(panel(page).getByTestId('email-style-boxed')).toHaveText(L.boxed);
    await expect(panel(page).getByTestId('email-style-underline')).toHaveText(L.underline);
    await expect(panel(page).getByTestId('email-style-boxed')).toHaveAttribute('aria-pressed', 'true');
    await expect(panel(page).getByTestId('email-style-lock')).toHaveCount(0);
    await expect(panel(page).getByText(L.smallLabel, { exact: true })).toBeVisible();
    await expect(panel(page).getByText(L.shortLine, { exact: true })).toBeVisible();
    expect(await fitsPanel(page), 'nothing runs past the panel').toEqual([]);
    await expect(save(page, L.save)).toBeDisabled();
    await panel(page).getByTestId('email-style-underline').click();
    await panel(page).getByTestId('email-small-label').fill('Newsletter');
    await panel(page).getByTestId('email-short-line').fill('Once a month.');
    expect(canvas.sent, 'nothing is saved before Save').toEqual([]);
    await save(page, L.save).click();
    await expect.poll(() => writes(canvas, 'pages').length).toBe(1);
    expect(lookOf(canvas)[0]).toMatchObject({ emailField: 'underline' });
    const item = canvas.sent.find((s) => s.table === 'block_items')!;
    expect(JSON.parse(item.body.badge)).toMatchObject({ title: 'Stay up to date', small_label: 'Newsletter', short_line: 'Once a month.', button_label: 'Subscribe' });
  });

  test(`${lang}: a link's screen has "${WORDS[lang].dock}": switched on for a second link it moves there (one link at a time, one write to the page's look); deleting the docked link clears it; a text tile's link has its short line box; it fits the panel at 360`, async ({ page }) => {
    const L = WORDS[lang];
    await sized(page, 360);
    const canvas = await openCanvas(page, page0({ lang }));
    // The WhatsApp link is the docked one: its switch is on. The other link's is off.
    await openLink(page, 'Chat on WhatsApp');
    await expect(panel(page).getByText(L.dock, { exact: true })).toBeVisible();
    await expect(panel(page).getByTestId('link-dock')).toHaveAttribute('aria-checked', 'true');
    expect(await fitsPanel(page), 'nothing runs past the panel').toEqual([]);
    await closeLink(page);
    await openLink(page, 'Another Link');
    const dock = panel(page).getByTestId('link-dock');
    await expect(dock).toHaveAttribute('aria-checked', 'false');
    await expect(panel(page).getByTestId('link-detail-save')).toBeDisabled();
    await dock.click();
    await expect(dock).toHaveAttribute('aria-checked', 'true');
    expect(canvas.sent, 'the switch alone saves nothing').toEqual([]);
    await panel(page).getByTestId('link-detail-save').click();
    await expect.poll(() => writes(canvas, 'pages').length).toBe(1);
    expect(lookOf(canvas)[0].dockedLink, 'the dock moved to the second link').toBe(OTHER);
    // (The link's screen stays open after a save; its switch is still on.)
    await expect(panel(page).getByTestId('link-dock')).toHaveAttribute('aria-checked', 'true');
    await expect(panel(page).getByTestId('link-detail-save')).toBeDisabled();
    await closeLink(page);
    // The first link's switch is now off.
    await openLink(page, 'Chat on WhatsApp');
    await expect(panel(page).getByTestId('link-dock')).toHaveAttribute('aria-checked', 'false');
    await closeLink(page);
    // A text tile's link: its short line is edited here.
    await openLink(page, 'First Link');
    await expect(panel(page).getByTestId('link-subtitle')).toHaveValue('Tile note');
    await closeLink(page);
    // Deleting the docked link clears the dock.
    await openLink(page, 'Another Link');
    await expect(panel(page).getByTestId('link-dock')).toHaveAttribute('aria-checked', 'true');
    await panel(page).locator('button.text-destructive').last().dispatchEvent('click');
    await panel(page).locator('button.bg-destructive').dispatchEvent('click');
    await expect.poll(() => writes(canvas, 'pages').length).toBe(2);
    expect(lookOf(canvas)[1].dockedLink ?? 'off').toBe('off');
    expect(canvas.sent.filter((s) => s.table === 'block_items' && s.method === 'DELETE').map((s) => s.id)).toEqual([OTHER]);
  });
}

// ── 9. Free ─────────────────────────────────────────────────────────────────
// (The email block is itself a Pro block: a Free owner cannot open its editor, so Underline has no lock to reach.)
test('Free: Mosaic and the dock switch each carry a lock; a tap raises the upsell and writes nothing; a saved Mosaic stays picked; the canvas shows what visitors get', async ({ page }) => {
  await sized(page, 390);
  for (const lang of LANGS) {
    const L = WORDS[lang];
    const canvas = await openCanvas(page, { blocks: [icons(2), products(three(), 'grid'), links(), email()], plan: 'free', lang, page: 'plain' });
    await openBlockEditor(page, L.products);
    const mosaic = panel(page).getByTestId('product-layout-mosaic');
    await expect(mosaic.getByTestId('product-layout-lock')).toHaveCount(1);
    expect(await mosaic.locator('.truncate').evaluate((el) => el.scrollWidth <= el.clientWidth), 'the name fits beside its lock').toBe(true);
    await mosaic.click();
    await expect(toast(page).filter({ hasText: L.pro }).first()).toBeVisible();
    await expect(panel(page).getByTestId('product-layout-grid')).toHaveAttribute('aria-pressed', 'true');
    await panel(page).getByRole('button', { name: /^(Cancel|Cancelar)$/ }).click();

    await openLink(page, 'Another Link');
    const dock = panel(page).getByTestId('link-dock');
    await dock.click();
    await expect(dock).toHaveAttribute('aria-checked', 'false');
    await expect(panel(page).getByTestId('link-detail-save')).toBeDisabled();
    await expect.poll(() => toast(page).filter({ hasText: L.pro }).count()).toBeGreaterThanOrEqual(1);
    expect(canvas.sent, 'nothing is written').toEqual([]);
    expect(canvas.checkouts(), 'no checkout is started').toBe(0);
  }
  // Lapsed: the whole record was saved on Pro. The canvas shows what visitors get; the saved Mosaic stays picked, locked.
  const canvas = await openCanvas(page, page0({ plan: 'free' }));
  const v = await view(page);
  expect([v.theme, v.mosaic, v.tiles.length, v.dock], 'the canvas shows what visitors get').toEqual([null, null, 0, null]);
  await openBlockEditor(page, 'Products');
  await expect(panel(page).getByTestId('product-layout-mosaic')).toHaveAttribute('aria-pressed', 'true');
  await expect(panel(page).getByTestId('product-layout-lock')).toHaveCount(1);
  await expect(save(page, 'Save')).toBeDisabled();
  expect(canvas.sent, 'the saved choice is not rewritten').toEqual([]);
});

const FREE_PAGES: Array<[string, Partial<Pin>]> = [
  ['shop', { set: 'shop' }], ['creator', { set: 'creator' }], ['coach', { set: 'coach' }], ['photographer', { set: 'photographer' }],
  ['a pale photo, dark page', { set: 'shop', photo: 'light' }], ['a pale photo, light page', { set: 'creator', photo: 'light' }],
];
for (const [name, pin] of FREE_PAGES) {
  test(`a Free owner's visitors, ${name}: today's page (the fade, today's name, handle and icons, a normal bio, the product grid, small cards, no docked link, the link in its block), readable at 360, 390 and 430; nothing saved is rewritten`, async ({ page }) => {
    const sent: string[] = [];
    page.on('request', (req) => { if (MUTATING.has(req.method()) && /\/rest\/v1\/(pages|blocks|block_items|profiles)/.test(req.url())) sent.push(`${req.method()} ${new URL(req.url()).pathname}`); });
    for (const width of [360, 390, 430]) {
      await sized(page, width);
      // (An email block is a Pro block: a Free page shows none, so the page here has none.)
      await openPublic(page, page0({ plan: 'free', blocks: [icons(4), bio(), products(three()), links()], ...pin }));
      const v = await view(page);
      dump(`free ${name} ${width}`, { h1: v.h1, handle: v.handle, icons: v.icons });
      expect([v.theme, v.edge, v.headline, v.mosaic, v.tiles.length, v.email, v.dock, v.room, v.footer], `${width}`).toEqual([null, null, null, null, 0, null, null, 0, null]);
      expect(v.h1).toMatchObject({ text: 'Your Name', size: 28, transform: 'none' });
      expect(v.h1!.spacing).toBeLessThan(1);
      expect(v.handle).toMatchObject({ text: '@username', size: 14 });
      expect(v.icons!.items.filter((i) => i.bg !== 'rgba(0, 0, 0, 0)').length, 'today\'s icon circles').toBe(4);
      expect(v.whatsapp, 'the link in its block').toBe(1);
      for (const title of ['First Product', 'Third Product', 'First Link', 'Another Link', 'A short line about what you offer.']) await expect(page.getByText(title, { exact: true }).filter({ visible: true }).first()).toBeVisible();
      expect(v.cards, 'small cards, as today').toBe(2);
      expect(v.overflow).toBeLessThanOrEqual(0);
      await readable(page, `free ${name} ${width}`);
    }
    expect(sent, 'the visitor read writes nothing').toEqual([]);
  });
}
