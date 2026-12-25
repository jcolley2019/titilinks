// SHEET.LOOK.1 — the Sheet page style and the Sheet premium theme ('hoja'). The
// numbers below are the brief's parts.
//
//   1  the page: the photo pinned like Full Screen, the content on one panel that
//      starts 45.5% down the small viewport and scrolls over it; the panel is the
//      page colour at 84% over a blur (solid where the engine has no blur); cards
//      on it are solid, never glass
//   2  the panel edge: straight (no shadow, no bar), round (two corners of 30),
//      fade (a 32px eased strip, the panel opaque); the name 13px under it
//   3  Pages: three page styles, the Panel edge row only for a Sheet, the Free lock
//   4  on the panel: the name and @handle, labelled icon tiles (2, 4, 7), the main
//      link, the grouped list, large boxes, pairs of small ones, rows among boxes,
//      products, dates, text and headings; "List" in the link's editor
//   7  a Free owner's visitors: the Full Screen page, plain icons, today's buttons,
//      the name at 3:1 and the handle at 4.5:1 against the pixels behind them
//
// FIXTURE MODEL (spec 114's). The battery account, read through patched rows: the
// page's theme, modes, blocks and items and the owner's plan are answered from the
// spec. No real write: every save is captured, applied to the spec's own rows and
// answered here; public pages abort every mutation. The clock is pinned to
// 1 March 2026. The Free side is a stubbed plan, never the free account, and no
// checkout call is ever made. Lengths are the page's own CSS pixels (see `view`).

import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { test, expect, type Locator, type Page, type Route } from './fixtures';
import { TEST_HANDLE } from './helpers/auth';
import { buildPremiumThemeJson, premiumExampleById, premiumThemeById } from '../src/lib/premium-themes';

type Row = Record<string, any>;
interface FixtureBlock { type: string; title?: unknown; items?: Row[] }
type SetId = 'creator' | 'coach' | 'shop' | 'musician';
interface Pin {
  blocks: FixtureBlock[];
  /** The owner's plan, as the editor and the public page read it. */
  plan?: 'pro' | 'free';
  lang?: 'en' | 'es';
  photo?: keyof typeof PHOTOS;
  /** Which of the theme's four colour sets the page wears. */
  set?: SetId;
  /** 'theme': saved by Apply (the default). 'sheet': the Sheet page style alone, picked
   *  in the Pages menu on a page with no theme. Else another page style. */
  page?: 'theme' | 'sheet' | 'full_bleed' | 'hero';
  edge?: 'straight' | 'round' | 'fade';
  /** A theme served exactly as given (what a save sent). */
  theme?: Row;
}

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const FIXTURE = 'https://fixture.titilinks.test';
const PHOTO = `${FIXTURE}/photo.webp`;
const asset = (name: string) => fs.readFileSync(path.resolve(process.cwd(), 'src/assets', name));
const PHOTOS = {
  creator: asset('demo-creator.webp'), coach: asset('demo-athlete.webp'), shop: asset('demo-business.webp'), musician: asset('demo-musician.webp'),
  // A pale photo: the hardest one for a light name over it.
  light: asset('demo-photo-1.webp'), product: asset('demo-business-p1.webp'), media: asset('demo-media.webp'),
};
const MODE = '00000000-0000-4000-8000-0000000000a1';
const STAMP = { created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
const NOW = new Date('2026-03-01T12:00:00Z');
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const SHEET = premiumThemeById('hoja')!;
/** Who the page says it is (the pictures take the Spanish defaults too). */
const WHO = { name: 'Your Name', handle: 'username' };

// The four colour sets, written out: page, text, accent, text on the accent.
const SETS = {
  creator: { bg: '#F6F6F8', text: '#111113', accent: '#B03A22', onAccent: '#FFFFFF' },
  coach: { bg: '#F6F6F8', text: '#111113', accent: '#0F766E', onAccent: '#FFFFFF' },
  shop: { bg: '#F3E9D2', text: '#111113', accent: '#17362B', onAccent: '#FFFFFF' },
  musician: { bg: '#0A0A0A', text: '#FFFFFF', accent: '#FFD60A', onAccent: '#0A0A0A' },
} as const;
const rgb = (hex: string, alpha?: number) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return alpha === undefined ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/** What the app stores for a page nobody has styled: the Design editor's defaults
 *  and the Name hub's stored defaults (a white name, the #ffffff99 handle). */
const STORED_HEADER = {
  nameSize: 28, handleSize: 14, nameColor: '#ffffff', handleColor: '#ffffff99', nameOffset: 0,
  iconsOffset: 0, namePadTop: 0, namePadBottom: 0, iconsPaddingY: 8, iconSize: 'medium', nameHandleGap: 2,
};
/** The page: dark with gold buttons and a short line of its own, then what the pin asks for. */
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
  t.headerConfig = { ...STORED_HEADER };
  delete t.headerCardOrder;
  t.look = { v: 1, options: { roleText: 'Your City', roleLine: 'above' } };
  t.header = { ...(t.header || {}), image_url: PHOTO };
  const kind = pin.page ?? 'theme';
  const set = SETS[pin.set ?? 'creator'];
  let built: Row = t;
  if (kind === 'theme') {
    built = buildPremiumThemeJson(t, SHEET, premiumExampleById(SHEET, pin.set ?? 'creator'), 'page1');
  } else {
    delete built.look;
    built.pages.page1.style = kind;
    if (pin.set) {
      built.background.solid_color = set.bg;
      built.typography.text_color = set.text;
      built.buttons = { ...built.buttons, fill_color: set.accent, text_color: set.onAccent };
    }
  }
  if (pin.edge && pin.edge !== 'straight') built.look = { v: 1, ...(built.look ?? {}), options: { ...(built.look?.options ?? {}), sheetEdge: pin.edge } };
  return built;
}
async function rewriteRows(route: Route, fn: (row: Row) => Row) {
  const res = await route.fetch();
  const body = await res.json();
  const one = (r: any) => (r && typeof r === 'object' && 'theme_json' in r ? fn(r) : r);
  await route.fulfill({ response: res, body: JSON.stringify(Array.isArray(body) ? body.map(one) : one(body)) });
}

/** One captured save, in the order the browser sent them. */
interface Sent { method: string; table: string; id: string | null; body: any }
interface World { blocks: Row[]; items: Row[]; sent: Sent[] }

/** Answers the page's modes, blocks and items, and takes their writes. */
async function serve(page: Page, pin: Pin): Promise<World> {
  // The editor adds any default block a page lacks; hidden ones keep it from trying.
  const missing = ['primary_cta', 'product_cards', 'social_links', 'links', 'gallery'].filter((type) => !pin.blocks.some((b) => b.type === type));
  const all = [...pin.blocks, ...missing.map((type): FixtureBlock => ({ type }))];
  const world: World = { sent: [], items: [], blocks: all.map((b, i) => ({
    id: uuid(100 * (i + 1)), mode_id: MODE, type: b.type, is_enabled: i < pin.blocks.length, order_index: i, ...STAMP,
    title: b.title == null || typeof b.title === 'string' ? b.title ?? null : JSON.stringify(b.title),
  })) };
  world.items = pin.blocks.flatMap((b, i) => (b.items ?? []).map((item, k) => ({
    id: uuid(100 * (i + 1) + k + 1), block_id: world.blocks[i].id, order_index: k, label: '', subtitle: null, url: `${FIXTURE}/${i}-${k}`,
    image_url: null, size: null, badge: null, bg_color: null, title_color: null, style_json: null, is_adult: false, cta_label: null,
    price: null, compare_at_price: null, currency: null, starts_at: null, ends_at: null, archived_at: null, ...STAMP, ...item,
  })));
  await page.route(`${FIXTURE}/**`, (route) => (route.request().url().endsWith('/photo.webp')
    ? route.fulfill({ contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' }, body: PHOTOS[pin.photo ?? 'creator'] })
    : (/\/asset\/[\w-]+\.webp$/.test(route.request().url())
      ? route.fulfill({ contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' }, body: asset(route.request().url().split('/asset/')[1]) })
      : route.request().url().endsWith('/product.webp')
      ? route.fulfill({ contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' }, body: PHOTOS.product })
      : route.fulfill({ contentType: 'text/html', body: '<title>destination</title>' }))));
  await page.route((u) => u.pathname === '/rest/v1/modes', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: [{ id: MODE, page_id: MODE, type: 'page1', sticky_cta_enabled: false, ...STAMP }] });
    world.sent.push({ method: route.request().method(), table: 'modes', id: null, body: route.request().postDataJSON() });
    return route.fulfill({ status: 204, body: '' });
  });
  for (const table of ['blocks', 'block_items'] as const) {
    await page.route((u) => u.pathname === `/rest/v1/${table}`, (route) => {
      const req = route.request();
      const rows = table === 'blocks' ? world.blocks : world.items;
      const query = new URL(req.url()).searchParams;
      // (is_enabled is the public page's filter: a hidden block is not served to it.)
      const wants = (row: Row) => ['id', 'type', 'block_id', 'mode_id', 'is_enabled'].every((key) => !query.get(key) || !(key in row) || query.get(key)!.includes(String(row[key])));
      const single = /pgrst\.object/.test(req.headers().accept ?? '');
      if (!MUTATING.has(req.method())) {
        const found = rows.filter(wants).sort((a, b) => a.order_index - b.order_index);
        return route.fulfill({ json: single ? found[0] : found });
      }
      const body = req.method() === 'DELETE' ? null : req.postDataJSON();
      world.sent.push({ method: req.method(), table, id: query.get('id')?.replace(/^eq\./, '') ?? null, body });
      let touched: Row[] = [];
      if (req.method() === 'PATCH') { touched = rows.filter(wants); touched.forEach((row) => Object.assign(row, body)); }
      if (req.method() === 'POST') {
        touched = [body].flat().map((row: Row, i: number) => ({ id: uuid(9000 + rows.length + i), ...STAMP, ...row }));
        rows.push(...touched);
      }
      if (req.method() === 'DELETE') rows.splice(0, rows.length, ...rows.filter((row) => !wants(row)));
      return route.fulfill({ status: req.method() === 'POST' ? 201 : 200, json: single ? touched[0] : touched });
    });
  }
  return world;
}

const settled = (page: Page) =>
  page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
async function prepare(page: Page, pin: Pin) {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.clock.setFixedTime(NOW);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((l) => localStorage.setItem('titilinks-language', l), pin.lang ?? 'en');
}
const rowsOf = (row: Row, theme: unknown) => ({
  ...row,
  ...('display_name' in row ? { display_name: WHO.name } : {}),
  ...('handle' in row ? { handle: WHO.handle } : {}),
  ...('avatar_url' in row ? { avatar_url: PHOTO } : {}),
  ...('avatar_original_url' in row ? { avatar_original_url: null } : {}),
  theme_json: theme,
});

/** The public page, read pinned. Every mutation is aborted. */
async function openPublic(page: Page, pin: Pin) {
  await prepare(page, pin);
  await page.route('**/*.supabase.co/**', async (route) => {
    const req = route.request();
    if (!MUTATING.has(req.method()) || req.url().includes('/rest/v1/rpc/get_public_')) return route.fallback();
    return route.abort('blockedbyclient');
  });
  await page.route('**/rest/v1/rpc/track_event*', (route) => route.fulfill({ status: 204, body: '' }));
  const plan = pin.plan === 'free' ? 'free' : 'pro';
  await page.route('**/rest/v1/rpc/get_public_page_branding*', (route) => route.fulfill({ json: [{ plan, show_badge: true, referral_code: null }] }));
  await page.route('**/rest/v1/rpc/get_public_page_plan*', (route) => route.fulfill({ json: plan }));
  await page.route('**/rest/v1/pages_public*', async (route) => {
    if (route.request().method() !== 'GET' || !route.request().url().includes('handle=eq.')) return route.fallback();
    return rewriteRows(route, (row) => rowsOf(row, savedTheme(row.theme_json, pin)));
  });
  await serve(page, pin);
  await page.goto(`/${TEST_HANDLE}`);
  await expect(page.locator('[data-name-scrim] h1, [data-name-moved]').first()).toBeVisible({ timeout: 30_000 });
  const wanted = pin.blocks.filter((b) => b.type !== 'social_links').length;
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('section')].filter((s) => s.getBoundingClientRect().height > 0).length), { timeout: 20_000 })
    .toBeGreaterThanOrEqual(wanted);
  await page.evaluate(() => Promise.race([
    Promise.all([...document.images].filter((i) => i.getBoundingClientRect().width > 0 && !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; }))),
    new Promise((r) => setTimeout(r, 6000)),
  ]));
  await settled(page);
  await page.waitForTimeout(900);
}

interface Canvas extends World {
  /** The theme the page had when the editor first read it. */
  raw: () => Row;
  /** EVERY mutating request the browser sent to the backend, mocked or not, in order. */
  wire: string[];
  /** How many times the owner's plan was asked for. */
  planReads: () => number;
  checkouts: () => number;
}
async function openCanvas(page: Page, pin: Pin, query = ''): Promise<Canvas> {
  let theme: any;
  let raw: any;
  let planReads = 0;
  let checkouts = 0;
  const wire: string[] = [];
  await prepare(page, pin);
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (!MUTATING.has(req.method()) || !/\.supabase\.co$/.test(url.hostname) || url.pathname.startsWith('/auth/v1/token')) return;
    wire.push(`${req.method()} ${url.pathname}`);
  });
  await page.route('**/functions/v1/create-checkout-session*', (route) => { checkouts += 1; return route.abort('blockedbyclient'); });
  await page.route('**/rest/v1/rpc/set_my_language*', (route) => route.fulfill({ status: 204, body: '' }));
  await page.route('**/rest/v1/profiles*', async (route) => {
    const req = route.request();
    if (req.method() !== 'GET' || !/select=plan(\b|&|$)/.test(req.url())) return route.fallback();
    planReads += 1;
    return route.fulfill({ json: { plan: pin.plan === 'free' ? 'free' : 'pro', show_badge: true, referral_code: null } });
  });
  await page.route((url) => url.pathname === '/rest/v1/pages', async (route) => {
    const req = route.request();
    if (req.method() !== 'GET') {
      const body = req.postDataJSON();
      world.sent.push({ method: req.method(), table: 'pages', id: new URL(req.url()).searchParams.get('id')?.replace(/^eq\./, '') ?? null, body });
      if (body?.theme_json) theme = body.theme_json;
      return route.fulfill({ status: 204, body: '' });
    }
    return rewriteRows(route, (row) => {
      if (!theme) { theme = savedTheme(row.theme_json, pin); raw = clone(theme); }
      return rowsOf(row, theme);
    });
  });
  const world = await serve(page, pin);
  // The snapshot store: captured in the same list, so the order across tables is one order.
  await page.route('**/rest/v1/profile_snapshots*', (route) => {
    const req = route.request();
    if (req.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '*/0' }, body: '' });
    if (req.method() === 'GET') return route.fulfill({ json: [] });
    const body = req.method() === 'DELETE' ? null : req.postDataJSON();
    world.sent.push({ method: req.method(), table: 'profile_snapshots', id: null, body });
    const row = { id: uuid(7001), ...STAMP, ...(body ?? {}) };
    return route.fulfill({ status: req.method() === 'POST' ? 201 : 200, json: /pgrst\.object/.test(req.headers().accept ?? '') ? row : [row] });
  });
  await page.goto(`/dashboard/editor${query}`);
  await expect(page.locator('input[placeholder^="@"], [data-name-moved]').filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
  await settled(page);
  return Object.assign(world, { wire, raw: () => raw, planReads: () => planReads, checkouts: () => checkouts });
}

const lum = ([r, g, b]: number[]) => {
  const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a: number[], b: number[]) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
/**
 * A text's contrast against the pixels behind it, measured from two screenshots:
 * the page as it is, and the page with that text's glyphs left unfilled (its
 * shadow, and everything under it, still painted). A glyph pixel is one the fill
 * took to the text's whole colour; each is compared with the pixel behind it.
 * Returns the WORST such pixel, the 5th-percentile one, and how many were measured.
 */
async function contrastOf(page: Page, selector: string) {
  const el = page.locator(selector).filter({ visible: true }).first();
  const info = await el.evaluate((n) => {
    const range = document.createRange();
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height, color: getComputedStyle(n).color };
  });
  const shot = async () => PNG.sync.read(await page.screenshot({ scale: 'css', animations: 'disabled', caret: 'hide' }));
  const filled = await shot();
  await el.evaluate((n) => { (n as HTMLElement).style.setProperty('-webkit-text-fill-color', 'transparent', 'important'); });
  const behind = await shot();
  await el.evaluate((n) => { (n as HTMLElement).style.removeProperty('-webkit-text-fill-color'); });
  const [tr, tg, tb, ta = 1] = info.color.match(/[\d.]+/g)!.map(Number);
  const ratios: number[] = [];
  for (let y = Math.max(0, Math.floor(info.y)); y < Math.min(filled.height, Math.ceil(info.y + info.h)); y++) {
    for (let x = Math.max(0, Math.floor(info.x)); x < Math.min(filled.width, Math.ceil(info.x + info.w)); x++) {
      const i = (y * filled.width + x) * 4;
      const A = [filled.data[i], filled.data[i + 1], filled.data[i + 2]];
      const B = [behind.data[i], behind.data[i + 1], behind.data[i + 2]];
      const whole = [tr, tg, tb].map((c, k) => c * ta + B[k] * (1 - ta));
      if (!A.every((v, k) => Math.abs(v - whole[k]) <= 6)) continue;
      // A pixel the fill did not change is a glyph pixel only if the text has the background's own colour.
      if (A.every((v, k) => v === B[k]) && ratio([tr, tg, tb], B) > 1.05) continue;
      ratios.push(ratio(A, B));
    }
  }
  ratios.sort((a, b) => a - b);
  return { color: info.color, pixels: ratios.length, worst: +(ratios[0] ?? 0).toFixed(2), p05: +(ratios[Math.floor(ratios.length * 0.05)] ?? 0).toFixed(2) };
}

const panel = (page: Page) => page.locator('.fixed.top-16');
const toast = (page: Page) => page.locator('[data-sonner-toast]');
const panelSettled = async (page: Page) => {
  await expect(panel(page)).toBeVisible();
  await expect.poll(() => panel(page).evaluate((el) => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
};
const HEIGHT: Record<number, number> = { 360: 780, 390: 844, 430: 932, 1440: 900 };
const sized = (page: Page, width: number) => page.setViewportSize({ width, height: HEIGHT[width] });

// ── The page ────────────────────────────────────────────────────────────────
const ICONS = [['Instagram', 'https://instagram.com/fixture'], ['TikTok', 'https://tiktok.com/@fixture'], ['YouTube', 'https://youtube.com/@fixture'],
  ['Spotify', 'https://open.spotify.com/artist/fixture'], ['LinkedIn', 'https://linkedin.com/in/fixture'], ['Pinterest', 'https://pinterest.com/fixture'], ['WhatsApp', 'https://wa.me/15550100']];
const PICTURE = `${FIXTURE}/product.webp`;
const icons = (n: number): FixtureBlock => ({ type: 'social_links', items: ICONS.slice(0, n).map(([label, url]) => ({ label, url })) });
/** A Grouped list with a main link: what the theme makes of a Featured Links block. */
const list = (): FixtureBlock => ({ type: 'links', title: { display: 'grouped' }, items: [
  { label: 'Main Link', url: `${FIXTURE}/main`, badge: 'New', subtitle: 'A short line about it', image_url: PICTURE, style_json: { card: 'featured' } },
  { label: 'First Link', url: `${FIXTURE}/one`, badge: 'Open' },
  { label: 'Second Link', url: `${FIXTURE}/two`, badge: 'Shop' },
  { label: 'Third Link', url: `${FIXTURE}/three`, image_url: PICTURE },
] });
const products = (): FixtureBlock => ({ type: 'product_cards', title: 'Products', items: [
  { label: 'First Product', url: `${FIXTURE}/p1`, image_url: PICTURE, price: 24, currency: 'USD', cta_label: 'Buy' },
  { label: 'Second Product', url: `${FIXTURE}/p2`, image_url: PICTURE, price: 18, currency: 'USD', cta_label: 'Buy' },
] });
const text = (): FixtureBlock => ({ type: 'text', title: { heading: 'About', body: 'A few plain words about this page.\nA second line of them.' } });
const events = (): FixtureBlock => ({ type: 'events', title: { cleanupDays: 30, heading: 'Dates' }, items: [
  { label: 'First Place', subtitle: 'Venue Name', url: `${FIXTURE}/t1`, starts_at: '2026-03-14T21:00:00+00:00', style_json: { venue: 'Venue Name' } },
] });
const video = (): FixtureBlock => ({ type: 'featured_media', title: 'Latest video', items: [{ label: 'Video Title', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }] });
/** Cards & buttons: `n` boxes of one size, each with a picture. */
const boxes = (size: 'big' | 'small', n: number): FixtureBlock => ({ type: 'links', title: { heading: size === 'big' ? 'Large' : 'Small' }, items: Array.from({ length: n }, (_, i) => (
  { label: `${size === 'big' ? 'Large' : 'Small'} ${i + 1}`, url: `${FIXTURE}/${size}${i}`, size, image_url: PICTURE })) });
/** Cards & buttons with list rows among the boxes (Part 4.8). */
const mixed = (): FixtureBlock => ({ type: 'links', title: { heading: 'Mixed' }, items: [
  { label: 'Large Link', url: `${FIXTURE}/m0`, size: 'big', image_url: PICTURE },
  { label: 'Row One', url: `${FIXTURE}/m1`, badge: 'Open', style_json: { card: 'grouped' } },
  { label: 'Row Two', url: `${FIXTURE}/m2`, badge: 'Shop', style_json: { card: 'grouped' } },
  { label: 'Small A', url: `${FIXTURE}/m3`, size: 'small', image_url: PICTURE },
  { label: 'Small B', url: `${FIXTURE}/m4`, size: 'small', image_url: PICTURE },
  { label: 'Row Three', url: `${FIXTURE}/m5`, style_json: { card: 'grouped' } },
  { label: 'A Button', url: `${FIXTURE}/m6` },
] });
const std = () => [icons(4), list(), products(), text(), events(), video()];
const page0 = (more: Partial<Pin> = {}): Pin => ({ blocks: std(), ...more });

const WORDS = {
  en: {
    pages: 'Pages', styles: ['Hero', 'Full Screen', 'Sheet'], sheetDesc: 'Your photo behind a panel.',
    edge: 'Panel edge', edges: ['Straight', 'Round', 'Fade'], edgeHint: 'How the panel meets your photo.',
    sheetPro: 'Sheet is a Pro style', list: 'List', linksPro: 'More link styles with Pro', save: 'Save', made: 'Made with',
  },
  es: {
    pages: 'Páginas', styles: ['Hero', 'Pantalla Completa', 'Hoja'], sheetDesc: 'Tu foto detrás de un panel.',
    edge: 'Borde del panel', edges: ['Recto', 'Redondo', 'Difuminado'], edgeHint: 'Cómo se une el panel con tu foto.',
    sheetPro: 'Hoja es un estilo Pro', list: 'Lista', linksPro: 'Más estilos de enlaces con Pro', save: 'Guardar', made: 'Hecho con',
  },
} as const;
type Lang = keyof typeof WORDS;
const LANGS: Lang[] = ['en', 'es'];
const WIDTHS = [360, 390, 1440] as const;

// ── Reading the page ────────────────────────────────────────────────────────
/**
 * Everything the checks read, taken in ONE pass (the blocks spring in, so two
 * reads can disagree). Lengths are the page's own CSS pixels: inside the
 * desktop stage (1440) they are divided by the stage's scale and measured from
 * the phone-shaped frame, so the same numbers hold at every width.
 */
const view = (page: Page) => page.evaluate(() => {
  const stage = document.querySelector<HTMLElement>('[data-testid="desk-stage-scroll"]');
  const editor = document.querySelector<HTMLElement>('[data-testid="device-frame-scroll"]');
  // (The editor mounts a desktop and a phone canvas; only one is laid out.)
  const host = [stage, editor].find((n) => n && n.getBoundingClientRect().width > 0) ?? null;
  const f = host ? host.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
  const k = host ? f.width / host.offsetWidth : 1;
  const round = (v: number) => Math.round(v * 100) / 100;
  // (Never the editor's sliding panel: a link's editor draws a preview of its own.)
  const shown = (sel: string, root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>(sel)].filter((n) => n.getBoundingClientRect().width > 0 && (!host || host.contains(n)) && !n.closest('.fixed.top-16'));
  const box = (n: Element | null | undefined) => {
    if (!n) return null;
    const r = n.getBoundingClientRect();
    return { x: round((r.left - f.left) / k), y: round((r.top - f.top) / k), w: round(r.width / k), h: round(r.height / k), right: round((r.right - f.left) / k), bottom: round((r.bottom - f.top) / k) };
  };
  const css = (n: Element) => getComputedStyle(n);
  const px = (v: string) => round(parseFloat(v));
  const filterOf = (n: Element) => { const c = css(n) as any; return c.backdropFilter && c.backdropFilter !== 'none' ? c.backdropFilter : c.webkitBackdropFilter && c.webkitBackdropFilter !== 'none' ? c.webkitBackdropFilter : 'none'; };
  const surface = (n: Element | null | undefined) => (n ? { box: box(n)!, bg: css(n).backgroundColor, radius: px(css(n).borderTopLeftRadius), filter: filterOf(n), color: css(n).color } : null);
  const words = (n: Element | null | undefined) => (n ? { text: (n.textContent ?? '').trim(), size: px(css(n).fontSize), weight: css(n).fontWeight, color: css(n).color, opacity: css(n).opacity, box: box(n)! } : null);

  const root = shown('[data-look-theme], [data-sheet]')[0] ?? null;
  const backdrop = shown('.sheet-backdrop')[0] ?? null;
  const fade = shown('.sheet-fade')[0] ?? null;
  const h1 = shown('[data-name-scrim] h1')[0] ?? null;
  const handle = shown('[data-name-scrim] p')[0] ?? null;
  const grid = shown('[data-icon-tiles]')[0] ?? null;
  const main = shown('.main-link')[0] ?? null;
  const pageBox = host ?? document.documentElement;
  const header = document.querySelector('[data-testid="public-header-name"]');
  return {
    frame: { w: round(f.width / k), h: round(f.height / k) },
    theme: shown('[data-look-theme]')[0]?.getAttribute('data-look-theme') ?? null,
    sheet: shown('[data-sheet]')[0]?.getAttribute('data-sheet') ?? null,
    text: root ? css(root).color : null,
    font: h1 ? css(h1).fontFamily : null,
    backdrop: backdrop && { ...surface(backdrop)!, corners: [css(backdrop).borderTopLeftRadius, css(backdrop).borderTopRightRadius, css(backdrop).borderBottomLeftRadius].map(px), shadow: css(backdrop).boxShadow },
    fade: fade && { box: box(fade)!, steps: (css(fade).backgroundImage.match(/rgba?\(/g) ?? []).length, first: css(fade).backgroundImage.match(/rgba?\([^)]*\)/g)?.[0] ?? null, last: css(fade).backgroundImage.match(/rgba?\([^)]*\)/g)?.slice(-1)[0] ?? null },
    name: h1 && { ...words(h1)!, align: css(h1).textAlign, transform: css(h1).textTransform },
    handle: words(handle),
    role: shown('[data-role-line]').length,
    plainIcons: shown('a[title="Instagram"]').filter((n) => !n.closest('[data-icon-tiles]') && !n.closest('section')).length,
    tiles: grid && {
      box: box(grid)!, gap: px(css(grid).columnGap), rowGap: px(css(grid).rowGap), columns: css(grid).gridTemplateColumns.split(' ').length,
      items: shown('.icon-tile', grid).map((t) => {
        const svg = t.querySelector('svg, img')!;
        return { ...surface(t)!, tag: t.tagName, href: t.getAttribute('href'), label: words(t.querySelector('.icon-tile-label')), icon: { w: round(svg.getBoundingClientRect().width / k), color: css(svg).color } };
      }),
    },
    main: main && {
      ...surface(main)!, picture: surface(main.querySelector('.main-link-picture')), title: words(main.querySelector('.main-link-title')),
      line: words(main.querySelector('.main-link-subtitle')), label: main.querySelector('.main-link-label') ? { ...surface(main.querySelector('.main-link-label'))!, ...words(main.querySelector('.main-link-label'))! } : null,
    },
    lists: shown('[data-link-style="grouped"]').map((l) => ({
      ...surface(l)!,
      rows: shown('[data-link-row]', l).map((r) => ({
        h: box(r)!.h, title: words(r.querySelector('[data-link-title]')), label: words(r.querySelector('[data-link-label]')),
        // (The tile sits beside the row's text, inside the same link.)
        tile: r.parentElement!.querySelector('.sheet-tile') ? { ...surface(r.parentElement!.querySelector('.sheet-tile'))!, picture: !!r.parentElement!.querySelector('.sheet-tile img'), glyph: !!r.parentElement!.querySelector('.sheet-tile svg') } : null,
        chevron: r.querySelectorAll('svg.lucide-chevron-right').length, labelRight: r.querySelector('[data-link-label]') ? box(r.querySelector('[data-link-label]'))!.x > box(r.querySelector('[data-link-title]'))!.right : null,
      })),
    })),
    boxes: shown('.lb-velvet').map((b) => ({ ...surface(b)!, text: (b.querySelector('.lb-title')?.textContent ?? b.textContent ?? '').trim(), size: (b.className.match(/lb-size-(\w+)/) ?? [])[1] })),
    mixed: shown('[data-links-mixed]').length,
    products: shown('a[href*="/p1"], a[href*="/p2"]').map((p) => surface(p)!),
    event: surface(shown('[data-testid="events-block"] > div')[0]),
    media: surface(shown('section .aspect-video')[0]),
    headings: shown('section h3').map((h) => ({ ...words(h)!, caps: css(h).textTransform })),
    body: words(shown('section p').find((p) => /plain words/.test(p.textContent ?? '')) ?? null),
    footer: [...document.querySelectorAll('footer span')].map((s) => css(s).color),
    footerText: (document.querySelector('footer')?.textContent ?? '').trim(),
    header: header && { name: css(header).opacity, scrim: [...document.querySelectorAll('[aria-hidden="true"]')].filter((n) => /linear-gradient\(.*rgba\(0, 0, 0, 0\.75\)/.test(css(n).backgroundImage)).length },
    // Nothing reaches past the page's own width.
    overflow: pageBox.scrollWidth - pageBox.clientWidth,
    widest: Math.max(0, ...shown('section *, [data-icon-tiles] *, [data-name-scrim] *').map((n) => round((n.getBoundingClientRect().right - f.left) / k))),
  };
});
type View = Awaited<ReturnType<typeof view>>;
/** Scrolls the page itself: the window on a phone, the stage's scroller at 1440. */
const scrollPage = async (page: Page, top: number) => {
  await page.evaluate((y) => {
    const host = document.querySelector<HTMLElement>('[data-testid="desk-stage-scroll"]');
    if (host) host.scrollTop = y; else window.scrollTo(0, y);
  }, top);
  await settled(page);
};
const near = (got: number | undefined | null, want: number, by = 0.6) => expect(Math.abs((got ?? NaN) - want), `${got} is within ${by} of ${want}`).toBeLessThanOrEqual(by);
const alphaOf = (color: string) => { const p = color.match(/[\d.]+/g)!.map(Number); return p.length > 3 ? p[3] : 1; };
/** The panel's own colours on each kind of page. */
const SURFACE = {
  light: { card: 'rgba(255, 255, 255, 0.74)', tile: rgb('#111113') },
  dark: { card: 'rgba(255, 255, 255, 0.09)', tile: 'rgba(255, 255, 255, 0.14)' },
};

/** What every Sheet page shows, whatever is on it: the panel, the name, the line. */
function expectPanel(v: View, set: SetId, edge: 'straight' | 'round' | 'fade' = 'straight') {
  const c = SETS[set];
  expect(v.sheet, 'the page is a Sheet').toBe(edge);
  expect(v.backdrop, 'the panel is drawn').toBeTruthy();
  // The panel starts 45.5% down the small viewport and runs the page's whole width.
  near(v.backdrop!.box.y, v.frame.h * 0.455, 1);
  near(v.backdrop!.box.x, 0);
  near(v.backdrop!.box.w, v.frame.w);
  // No shadow, no handle bar: a clean line (or two round corners, or a fade).
  expect(v.backdrop!.shadow).toBe('none');
  expect(v.backdrop!.corners).toEqual(edge === 'round' ? [30, 30, 0] : [0, 0, 0]);
  if (edge === 'fade') {
    // No edge: a 32px strip above the panel, clear at the top, the panel's colour at the bottom, in many steps; the panel itself opaque.
    near(v.fade!.box.h, 32);
    near(v.fade!.box.bottom, v.backdrop!.box.y);
    expect(v.fade!.steps).toBeGreaterThanOrEqual(12);
    expect(alphaOf(v.fade!.first!)).toBe(0);
    expect(alphaOf(v.fade!.last!)).toBe(1);
    expect(v.backdrop!.bg).toBe(rgb(c.bg));
    expect(v.backdrop!.filter).toBe('none');
  } else {
    expect(v.fade).toBeNull();
  }
  // The name starts 13px under the edge.
  near(v.name!.box.y - v.backdrop!.box.y, 13);
}
/** The panel's paint. WebKit in Playwright paints no backdrop-filter, so the blur is read where the engine has it. */
function expectPaint(v: View, set: SetId, browserName: string) {
  const c = SETS[set];
  if (v.backdrop!.filter === 'none') {
    expect(browserName, 'only an engine without backdrop blur takes the solid panel').not.toBe('chromium');
    expect(v.backdrop!.bg).toBe(rgb(c.bg));
    return;
  }
  expect(v.backdrop!.bg).toBe(rgb(c.bg, 0.84));
  expect(v.backdrop!.filter).toMatch(/blur\(30px\)/);
  expect(v.backdrop!.filter).toMatch(/saturate\(1\.7\)/);
}

test.describe.configure({ timeout: 180_000 });
test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); });

// ════════════════════════════════════════════════════════════════════════════
// Parts 1, 2 and 4 — the page (the Sheet theme, straight edge)
// ════════════════════════════════════════════════════════════════════════════
for (const lang of LANGS) {
  for (const width of WIDTHS) {
    test(`${lang} ${width}: the panel, the name and its line, four tiles, the main link, the list, and the blocks on the panel`, async ({ page, browserName }) => {
      await sized(page, width);
      await openPublic(page, page0({ lang }));
      const v = await view(page);
      const c = SETS.creator;
      expect(v.theme).toBe('hoja');
      expectPanel(v, 'creator');
      expectPaint(v, 'creator', browserName);
      expect(v.text).toBe(rgb(c.text));

      // 4.1 — the name: left, 29px bold, System Default; the @handle alone under it, 15px, the secondary colour; no short line.
      expect(v.name).toMatchObject({ text: 'Your Name', size: 29, weight: '700', color: rgb(c.text), align: 'left', transform: 'none' });
      near(v.name!.box.x, 20);
      expect(v.font).toMatch(/system-ui/);
      expect(v.handle).toMatchObject({ text: '@username', size: 15, color: rgb(c.text, 0.66) });
      near(v.handle!.box.x, 20);
      expect(v.role, 'the saved short line is not shown').toBe(0);

      // 4.2 — the icons: four labelled tiles across, equal columns, 16 from each side.
      const t = v.tiles!;
      expect(v.plainIcons).toBe(0);
      expect(t.items.map((i) => i.label!.text)).toEqual(['Instagram', 'TikTok', 'YouTube', 'Spotify']);
      expect([t.columns, t.gap]).toEqual([4, 8]);
      near(t.box.x, 16); near(t.box.right, v.frame.w - 16);
      for (const tile of t.items) {
        expect(tile).toMatchObject({ tag: 'A', radius: 13, bg: SURFACE.light.card, filter: 'none' });
        near(tile.box.h, 60); near(tile.box.w, (v.frame.w - 32 - 24) / 4);
        near(tile.icon.w, 20);
        expect(tile.label).toMatchObject({ size: 11.5, color: rgb(c.text) });
        expect(tile.href).toMatch(/^https:\/\//);
      }
      // 4.3 — the accent is the button colour: the tile icons wear it.
      expect(new Set(t.items.map((i) => i.icon.color))).toEqual(new Set([rgb(c.accent)]));

      // 4.4 — the main link: a compact row.
      const m = v.main!;
      expect(m).toMatchObject({ bg: SURFACE.light.card, radius: 15, filter: 'none' });
      near(m.box.x, 16); near(m.box.right, v.frame.w - 16);
      near(m.box.y - t.box.bottom, 12);
      expect(m.picture).toMatchObject({ radius: 11 });
      near(m.picture!.box.w, 64); near(m.picture!.box.h, 64);
      expect(m.title).toMatchObject({ text: 'Main Link', size: 17, weight: '600', color: rgb(c.text) });
      expect(m.line).toMatchObject({ text: 'A short line about it', size: 13.5, color: rgb(c.text, 0.66) });
      expect(m.label).toMatchObject({ text: 'New', bg: rgb(c.accent), color: rgb(c.onAccent) });
      near(m.label!.box.h, 30);
      expect(m.label!.box.right).toBeLessThanOrEqual(m.box.right - 8);

      // 4.5 — the grouped list: one card, rows at least 50 tall, a 30px tile, the title, the label at the right, a chevron.
      expect(v.lists).toHaveLength(1);
      const l = v.lists[0];
      expect(l).toMatchObject({ bg: SURFACE.light.card, radius: 15, filter: 'none' });
      near(l.box.x, 16); near(l.box.right, v.frame.w - 16);
      expect(l.rows.map((r) => r.title!.text)).toEqual(['First Link', 'Second Link', 'Third Link']);
      for (const row of l.rows) {
        expect(row.h).toBeGreaterThanOrEqual(50);
        expect(row.title).toMatchObject({ size: 17, color: rgb(c.text) });
        expect(row.tile).toMatchObject({ radius: 8 });
        near(row.tile!.box.w, 30); near(row.tile!.box.h, 30);
        expect(row.chevron).toBe(1);
      }
      // A link with no picture gets the standard link icon on the dark tile; a link with one shows it.
      expect(l.rows.map((r) => [r.tile!.picture, r.tile!.glyph])).toEqual([[false, true], [false, true], [true, false]]);
      expect(l.rows[0].tile!.bg).toBe(SURFACE.light.tile);
      expect(l.rows.map((r) => r.label?.text ?? null)).toEqual(['Open', 'Shop', null]);
      expect(l.rows[0].labelRight).toBe(true);
      near(l.box.h, l.rows.reduce((sum, r) => sum + r.h, 0), 1.5);

      // 4.7 — products, dates, text, headings and video take the panel's card and text colours.
      expect(v.products).toHaveLength(2);
      for (const p of v.products) expect(p).toMatchObject({ bg: SURFACE.light.card, filter: 'none' });
      expect(v.event).toMatchObject({ bg: SURFACE.light.card, filter: 'none', color: rgb(c.text) });
      expect(v.media).toMatchObject({ bg: SURFACE.light.card, filter: 'none' });
      expect(v.headings.length).toBeGreaterThanOrEqual(2);
      for (const h of v.headings) expect(h).toMatchObject({ size: 13, caps: 'uppercase', color: rgb(c.text), opacity: '0.66' });
      expect(v.body).toMatchObject({ color: rgb(c.text) });
      expect(v.footerText).toContain(WORDS[lang].made);
      expect(new Set(v.footer)).toEqual(new Set([rgb(c.text)]));

      // No sideways scroll, and nothing wider than the page.
      expect(v.overflow).toBeLessThanOrEqual(0);
      expect(v.widest).toBeLessThanOrEqual(v.frame.w + 0.5);

      // Scrolled: the panel rides up over the pinned photo with ordinary scrolling; the header shows no name bar and no dark strip.
      await scrollPage(page, 300);
      const s = await view(page);
      near(s.backdrop!.box.y, v.backdrop!.box.y - 300, 1.5);
      expect(s.header).toEqual({ name: '0', scrim: 0 });
    });
  }
}

// ════════════════════════════════════════════════════════════════════════════
// Part 2 — the panel edge
// ════════════════════════════════════════════════════════════════════════════
for (const edge of ['round', 'fade'] as const) {
  for (const width of [390, 1440] as const) {
    test(`${width}: the ${edge} edge`, async ({ page, browserName }) => {
      await sized(page, width);
      await openPublic(page, page0({ edge }));
      const v = await view(page);
      expectPanel(v, 'creator', edge);
      if (edge === 'round') expectPaint(v, 'creator', browserName);
      // The rest of the page does not move with the edge.
      near(v.tiles!.box.y - v.backdrop!.box.y, 81);
      expect(v.overflow).toBeLessThanOrEqual(0);
    });
  }
}

// ════════════════════════════════════════════════════════════════════════════
// Part 1.3 — light and dark
// ════════════════════════════════════════════════════════════════════════════
test('a dark page: a near-black panel, light text, cards at white 9%, the accent on icons and the label', async ({ page, browserName }) => {
  await sized(page, 390);
  await openPublic(page, page0({ set: 'musician', photo: 'musician' }));
  const v = await view(page);
  const c = SETS.musician;
  expectPanel(v, 'musician');
  expectPaint(v, 'musician', browserName);
  expect(v.name).toMatchObject({ color: rgb(c.text), size: 29 });
  expect(v.handle).toMatchObject({ color: rgb(c.text, 0.66) });
  for (const tile of v.tiles!.items) expect(tile).toMatchObject({ bg: SURFACE.dark.card, filter: 'none' });
  expect(new Set(v.tiles!.items.map((i) => i.icon.color))).toEqual(new Set([rgb(c.accent)]));
  expect(v.main).toMatchObject({ bg: SURFACE.dark.card });
  // The text on the accent is the button's text colour (dark on yellow).
  expect(v.main!.label).toMatchObject({ bg: rgb(c.accent), color: rgb(c.onAccent) });
  expect(v.lists[0]).toMatchObject({ bg: SURFACE.dark.card });
  expect(v.lists[0].rows[0].tile!.bg).toBe(SURFACE.dark.tile);
  for (const p of v.products) expect(p.bg).toBe(SURFACE.dark.card);
  expect(v.event).toMatchObject({ bg: SURFACE.dark.card, color: rgb(c.text) });
  expect(new Set(v.footer)).toEqual(new Set([rgb(c.text)]));
});

for (const set of ['coach', 'shop'] as const) {
  test(`the ${set} colours: the page colour on the panel, the accent on the icons and the label`, async ({ page, browserName }) => {
    await sized(page, 390);
    await openPublic(page, page0({ set, photo: set }));
    const v = await view(page);
    const c = SETS[set];
    expectPanel(v, set);
    expectPaint(v, set, browserName);
    expect(new Set(v.tiles!.items.map((i) => i.icon.color))).toEqual(new Set([rgb(c.accent)]));
    expect(v.main!.label).toMatchObject({ bg: rgb(c.accent), color: rgb(c.onAccent) });
    expect(v.main).toMatchObject({ bg: SURFACE.light.card });
  });
}

// ════════════════════════════════════════════════════════════════════════════
// Part 4.2 — tiles with 2, 4 and 7 icons (4 is the page above)
// ════════════════════════════════════════════════════════════════════════════
for (const [count, width] of [[2, 390], [7, 360], [7, 1440]] as const) {
  test(`${width}: ${count} icons as tiles`, async ({ page }) => {
    await sized(page, width);
    await openPublic(page, { blocks: [icons(count), list()] });
    const v = await view(page);
    const t = v.tiles!;
    const inner = v.frame.w - 32;
    expect(t.items).toHaveLength(count);
    near(t.box.x, 16); near(t.box.w, inner);
    if (count === 2) {
      // Fewer than four still fill the row.
      expect(t.columns).toBe(2);
      for (const tile of t.items) near(tile.box.w, (inner - 8) / 2);
      near(t.items[1].box.right, v.frame.w - 16);
      near(t.box.h, 60);
    } else {
      // Five to eight: a second row, on the same four columns.
      expect([t.columns, t.rowGap]).toEqual([4, 8]);
      for (const tile of t.items) { near(tile.box.w, (inner - 24) / 4); near(tile.box.h, 60); }
      expect(t.items.map((i) => Math.round(i.box.y - t.box.y))).toEqual([0, 0, 0, 0, 68, 68, 68]);
      expect(t.items.slice(4).map((i) => Math.round(i.box.x))).toEqual(t.items.slice(0, 3).map((i) => Math.round(i.box.x)));
      near(t.box.h, 128);
    }
    // Every label on one line, inside its tile.
    for (const tile of t.items) {
      near(tile.label!.box.h, 14, 1);
      expect(tile.label!.box.right).toBeLessThanOrEqual(tile.box.right + 0.5);
    }
    near(v.main!.box.y - t.box.bottom, 12);
    expect(v.overflow).toBeLessThanOrEqual(0);
    expect(v.widest).toBeLessThanOrEqual(v.frame.w + 0.5);
  });
}

// ════════════════════════════════════════════════════════════════════════════
// Parts 4.6 and 4.8 — boxes, pairs, and rows among boxes
// ════════════════════════════════════════════════════════════════════════════
for (const width of [360, 390] as const) {
  test(`${width}: large boxes and pairs of small ones keep their shapes, with corners of 15`, async ({ page }) => {
    await sized(page, width);
    await openPublic(page, { blocks: [icons(4), boxes('big', 2), boxes('small', 4)] });
    const v = await view(page);
    const inner = v.frame.w - 32;
    const large = v.boxes.filter((b) => b.size === 'big');
    const small = v.boxes.filter((b) => b.size === 'small');
    expect([large.length, small.length]).toEqual([2, 4]);
    for (const b of v.boxes) expect(b.radius).toBe(15);
    for (const b of large) { near(b.box.x, 16); near(b.box.w, inner); }
    // Smalls two across.
    for (const [a, b] of [[small[0], small[1]], [small[2], small[3]]]) {
      near(a.box.y, b.box.y); near(a.box.x, 16); near(b.box.right, v.frame.w - 16);
      near(a.box.w, b.box.w); near(a.box.w, (inner - (b.box.x - a.box.right)) / 2);
    }
    expect(v.lists).toHaveLength(0);
    expect(v.overflow).toBeLessThanOrEqual(0);
    expect(v.widest).toBeLessThanOrEqual(v.frame.w + 0.5);
  });

  test(`${width}: rows and boxes in one block — neighbouring rows join into one list, neighbouring smalls still pair`, async ({ page }) => {
    await sized(page, width);
    await openPublic(page, { blocks: [icons(4), mixed()] });
    const v = await view(page);
    expect(v.mixed).toBe(1);
    // Large · [Row One, Row Two] · Small A + Small B · [Row Three] · A Button
    expect(v.lists.map((l) => l.rows.map((r) => r.title!.text))).toEqual([['Row One', 'Row Two'], ['Row Three']]);
    expect(v.boxes.map((b) => [b.text, b.size])).toEqual([['Large Link', 'big'], ['Small A', 'small'], ['Small B', 'small'], ['A Button', 'medium']]);
    const [large, a, b, button] = v.boxes;
    const [first, second] = v.lists;
    const order = [large.box, first.box, a.box, second.box, button.box];
    for (let i = 1; i < order.length; i++) expect(order[i].y, `piece ${i} sits under piece ${i - 1}`).toBeGreaterThanOrEqual(order[i - 1].bottom);
    near(a.box.y, b.box.y);
    expect(b.box.x).toBeGreaterThan(a.box.right);
    for (const l of v.lists) { expect(l).toMatchObject({ bg: SURFACE.light.card, radius: 15 }); near(l.box.x, 16); near(l.box.right, v.frame.w - 16); }
    for (const box of v.boxes) expect(box.radius).toBe(15);
    expect(first.rows.map((r) => r.label?.text)).toEqual(['Open', 'Shop']);
    expect(v.overflow).toBeLessThanOrEqual(0);
    expect(v.widest).toBeLessThanOrEqual(v.frame.w + 0.5);
  });
}

test('rows among boxes need link styles: on a Free plan every link of the block is a box again', async ({ page }) => {
  await sized(page, 390);
  await openPublic(page, { blocks: [icons(4), mixed()], plan: 'free', page: 'hero' });
  const v = await view(page);
  expect([v.mixed, v.lists.length]).toEqual([0, 0]);
  expect(v.boxes.map((b) => b.text)).toEqual(['Large Link', 'Row One', 'Row Two', 'Small A', 'Small B', 'Row Three', 'A Button']);
});

// ════════════════════════════════════════════════════════════════════════════
// Part 1 — the page style alone (picked in the Pages menu, no theme)
// ════════════════════════════════════════════════════════════════════════════
test('the Sheet style without the theme: the panel under the page\'s own name, icons and links', async ({ page, browserName }) => {
  await sized(page, 390);
  await openPublic(page, { blocks: [icons(4), list(), boxes('big', 1), text()], page: 'sheet', set: 'creator' });
  const v = await view(page);
  expect(v.theme).toBeNull();
  expectPanel(v, 'creator');
  expectPaint(v, 'creator', browserName);
  // The name keeps the page's own place and size; no tiles; the list keeps its own look.
  expect(v.name).toMatchObject({ align: 'center', size: 28, color: rgb(SETS.creator.text) });
  expect(v.tiles).toBeNull();
  expect(v.plainIcons).toBe(1);
  expect(v.main).toBeNull();
  expect(v.lists).toHaveLength(1);
  expect(v.lists[0]).toMatchObject({ bg: SURFACE.light.card, filter: 'none' });
  expect(v.lists[0].rows).toHaveLength(4);
  expect(v.overflow).toBeLessThanOrEqual(0);
});

// ════════════════════════════════════════════════════════════════════════════
// The canvas
// ════════════════════════════════════════════════════════════════════════════
test('the canvas draws the Sheet page: the panel, the name, the tiles and the list, at the same places', async ({ page }) => {
  await sized(page, 1440);
  const canvas = await openCanvas(page, page0());
  const v = await view(page);
  expect([v.theme, v.sheet]).toEqual(['hoja', 'straight']);
  near(v.backdrop!.box.y, v.frame.h * 0.455, 1.5);
  expect(v.backdrop!.corners).toEqual([0, 0, 0]);
  expect(v.tiles!.columns).toBe(4);
  near(v.tiles!.box.x, 16);
  // The four tiles, and the canvas's own "add" tile after them.
  expect(v.tiles!.items.slice(0, 4).map((i) => i.label!.text)).toEqual(['Instagram', 'TikTok', 'YouTube', 'Spotify']);
  for (const tile of v.tiles!.items.slice(0, 4)) { near(tile.box.h, 60); expect(tile.bg).toBe(SURFACE.light.card); }
  expect(v.main).toMatchObject({ bg: SURFACE.light.card, radius: 15 });
  expect(v.overflow).toBeLessThanOrEqual(0);
  expect(canvas.sent, 'opening the editor writes nothing').toEqual([]);
});

test('a Free owner\'s canvas draws the saved Sheet page as Full Screen, and writes nothing', async ({ page }) => {
  await sized(page, 1440);
  const canvas = await openCanvas(page, page0({ plan: 'free' }));
  await expect.poll(async () => (await view(page)).sheet).toBeNull();
  const v = await view(page);
  expect([v.theme, v.backdrop, v.tiles]).toEqual([null, null, null]);
  expect(canvas.sent).toEqual([]);
  expect(canvas.raw().pages.page1.style, 'the saved style is still Sheet').toBe('sheet');
});

// ════════════════════════════════════════════════════════════════════════════
// Part 3 — the Pages menu
// ════════════════════════════════════════════════════════════════════════════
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
const styleButton = (page: Page, value: 'hero' | 'full_bleed' | 'sheet') => panel(page).getByTestId(`page-style-${value}`);
const edgeRow = (page: Page) => panel(page).getByTestId('sheet-edge');
/** The menu's geometry: the three style buttons, and whether anything is cut or pushes the panel sideways. */
const menu = (page: Page) => panel(page).evaluate((el) => {
  const w = el.getBoundingClientRect();
  const styles = [...el.querySelectorAll<HTMLElement>('[data-testid^="page-style-"]')].map((b) => {
    const r = b.getBoundingClientRect();
    const [name, desc] = [...b.children] as HTMLElement[];
    return { x: r.left - w.left, y: r.top, w: r.width, right: r.right - w.left, name: (name.firstChild?.textContent ?? '').trim(), desc: desc.textContent, pressed: b.getAttribute('aria-pressed'), lock: b.querySelectorAll('[data-testid="plan-lock-tag"]').length, cut: [name, desc].some((n) => n.scrollWidth > n.clientWidth + 1), border: getComputedStyle(b).borderTopWidth, radius: getComputedStyle(b).borderTopLeftRadius };
  });
  const scroller = [...el.querySelectorAll<HTMLElement>('*')].find((n) => /auto|scroll/.test(getComputedStyle(n).overflowY) && n.contains(el.querySelector('[data-testid="page-style-hero"]'))) ?? el;
  return { width: w.width, styles, sideways: scroller.scrollWidth - scroller.clientWidth, widest: Math.max(...[...el.querySelectorAll('button, p, span')].map((n) => n.getBoundingClientRect().right - w.left)) };
});
const pageWrites = (canvas: World) => canvas.sent.filter((s) => s.table === 'pages');
const drawnEdge = (page: Page) => page.evaluate(() => [...new Set([...document.querySelectorAll('[data-sheet]')].map((n) => n.getAttribute('data-sheet')))]);

for (const lang of LANGS) {
  for (const width of [360, 1440] as const) {
    test(`${lang} ${width}: Pages — three page styles, and the Panel edge row only while the page is a Sheet`, async ({ page }) => {
      const L = WORDS[lang];
      await sized(page, width);
      const canvas = await openCanvas(page, page0({ lang }));
      await openPages(page, lang);

      // Three across, the same button, in this order; Sheet is the page's style.
      const m = await menu(page);
      expect(m.styles.map((s) => s.name)).toEqual([...L.styles]);
      expect(m.styles[2].desc).toBe(L.sheetDesc);
      expect(m.styles.map((s) => s.pressed)).toEqual(['false', 'false', 'true']);
      expect(m.styles.map((s) => s.lock)).toEqual([0, 0, 0]);
      expect(new Set(m.styles.map((s) => Math.round(s.y)))).toHaveProperty('size', 1);
      expect(new Set(m.styles.map((s) => Math.round(s.w)))).toHaveProperty('size', 1);
      expect(new Set(m.styles.map((s) => `${s.border} ${s.radius}`))).toHaveProperty('size', 1);
      expect(m.styles.some((s) => s.cut), 'no word is cut').toBe(false);
      expect(m.sideways).toBeLessThanOrEqual(0);
      expect(m.widest).toBeLessThanOrEqual(m.width + 0.5);

      // The edge row: the segmented control, Straight first and selected.
      const row = edgeRow(page);
      await expect(row).toBeVisible();
      await expect(row.locator('p').first()).toHaveText(L.edge);
      await expect(row.getByRole('button')).toHaveText([...L.edges]);
      await expect(row.locator('p').last()).toHaveText(L.edgeHint);
      expect(await row.getByRole('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-pressed')))).toEqual(['true', 'false', 'false']);
      expect(await row.evaluate((el) => { const r = el.getBoundingClientRect(); return [...el.querySelectorAll('button')].every((b) => b.getBoundingClientRect().right <= r.right + 0.5 && b.scrollWidth <= b.clientWidth + 1); })).toBe(true);

      // A tap saves, like the page style: ONE write, the edge in the look record, nothing else changed.
      await row.getByRole('button', { name: L.edges[1], exact: true }).click();
      await expect.poll(() => pageWrites(canvas).length).toBe(1);
      const sent = pageWrites(canvas)[0].body.theme_json;
      expect(sent.look).toEqual({ v: 1, theme: 'hoja', options: { nameAlign: 'left', iconsStyle: 'tiles', roleText: 'Your City', sheetEdge: 'round' } });
      expect({ ...sent, look: null }).toEqual({ ...canvas.raw(), look: null });
      await expect(row.getByRole('button', { name: L.edges[1], exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => drawnEdge(page)).toEqual(['round']);

      // Fade, then back to Straight: today's value is not stored.
      await row.getByRole('button', { name: L.edges[2], exact: true }).click();
      await expect.poll(() => pageWrites(canvas).length).toBe(2);
      expect(pageWrites(canvas)[1].body.theme_json.look.options.sheetEdge).toBe('fade');
      await expect.poll(() => drawnEdge(page)).toEqual(['fade']);
      await row.getByRole('button', { name: L.edges[0], exact: true }).click();
      await expect.poll(() => pageWrites(canvas).length).toBe(3);
      expect('sheetEdge' in pageWrites(canvas)[2].body.theme_json.look.options).toBe(false);
      await row.getByRole('button', { name: L.edges[1], exact: true }).click();
      await expect.poll(() => pageWrites(canvas).length).toBe(4);

      // Hero and Full Screen have no edge row; the saved edge waits for the Sheet to come back.
      for (const [i, value] of (['hero', 'full_bleed'] as const).entries()) {
        await styleButton(page, value).click();
        await expect.poll(() => pageWrites(canvas).length).toBe(5 + i);
        expect(pageWrites(canvas)[4 + i].body.theme_json.pages.page1.style).toBe(value);
        await expect(styleButton(page, value)).toHaveAttribute('aria-pressed', 'true');
        await expect(edgeRow(page)).toHaveCount(0);
        await expect.poll(() => drawnEdge(page)).toEqual([]);
      }
      await styleButton(page, 'sheet').click();
      await expect.poll(() => pageWrites(canvas).length).toBe(7);
      expect(pageWrites(canvas)[6].body.theme_json.pages.page1.style).toBe('sheet');
      expect(pageWrites(canvas)[6].body.theme_json.look.options.sheetEdge).toBe('round');
      await expect(edgeRow(page)).toBeVisible();
      await expect.poll(() => drawnEdge(page)).toEqual(['round']);
      // Only the page was written.
      expect(canvas.sent.every((s) => s.table === 'pages')).toBe(true);
      expect(canvas.checkouts()).toBe(0);
    });
  }

  test(`${lang} 360: Pages on a Free plan — Sheet carries the PRO tag, raises the upsell and saves nothing`, async ({ page }) => {
    const L = WORDS[lang];
    await sized(page, 360);
    const canvas = await openCanvas(page, page0({ lang, plan: 'free', page: 'hero' }));
    await openPages(page, lang);
    const m = await menu(page);
    expect(m.styles.map((s) => s.name)).toEqual([...L.styles]);
    expect(m.styles.map((s) => s.lock)).toEqual([0, 0, 1]);
    expect(m.styles.map((s) => s.pressed)).toEqual(['true', 'false', 'false']);
    expect(m.styles.some((s) => s.cut)).toBe(false);
    expect(m.sideways).toBeLessThanOrEqual(0);
    expect(m.widest).toBeLessThanOrEqual(m.width + 0.5);
    await expect(edgeRow(page)).toHaveCount(0);

    await styleButton(page, 'sheet').click();
    await expect(toast(page).filter({ hasText: L.sheetPro })).toBeVisible();
    await expect(styleButton(page, 'sheet')).toHaveAttribute('aria-pressed', 'false');
    await expect(edgeRow(page)).toHaveCount(0);
    await page.waitForTimeout(700);
    expect(canvas.sent, 'nothing is saved').toEqual([]);
    expect(canvas.checkouts(), 'no checkout call').toBe(0);
    // The two free styles still save.
    await styleButton(page, 'full_bleed').click();
    await expect.poll(() => pageWrites(canvas).length).toBe(1);
    expect(pageWrites(canvas)[0].body.theme_json.pages.page1.style).toBe('full_bleed');
  });
}

test('Pages on a Free plan, the page already a Sheet: the saved style stays selected with its PRO tag, and there is no edge row', async ({ page }) => {
  await sized(page, 390);
  const canvas = await openCanvas(page, page0({ plan: 'free', edge: 'round' }));
  await openPages(page, 'en');
  const m = await menu(page);
  expect(m.styles.map((s) => [s.pressed, s.lock])).toEqual([['false', 0], ['false', 0], ['true', 1]]);
  await expect(edgeRow(page)).toHaveCount(0);
  await styleButton(page, 'sheet').click();
  await page.waitForTimeout(700);
  expect(canvas.sent).toEqual([]);
});

// ════════════════════════════════════════════════════════════════════════════
// Part 4.8 — "List" in the link's editor
// ════════════════════════════════════════════════════════════════════════════
const saveLink = (page: Page) => panel(page).getByTestId('link-detail-save');
const listChoice = (page: Page) => panel(page).getByTestId('link-size-list');
/** The size buttons that are drawn selected (the gold border), by their words. */
const selectedSizes = (page: Page) => panel(page).evaluate((el) => {
  const list = el.querySelector('[data-testid="link-size-list"]')!;
  const group = list.parentElement!;
  return [...group.querySelectorAll('button')].filter((b) => /border-\[#C9A55C\]/.test(b.className)).map((b) => (b.firstChild?.textContent ?? '').trim());
});
async function openLink(page: Page, label: string) {
  const title = page.getByText(label, { exact: true }).filter({ visible: true }).first();
  await title.scrollIntoViewIfNeeded();
  await title.click();
  await expect(saveLink(page)).toBeVisible({ timeout: 15_000 });
  await panelSettled(page);
}
const itemWrites = (canvas: World) => canvas.sent.filter((s) => s.table === 'block_items' && s.method === 'PATCH');

for (const lang of LANGS) {
  test(`${lang}: a link in Cards & buttons becomes a list row — "${WORDS[lang].list}" is the fourth size choice, saved as the link's own card`, async ({ page }) => {
    const L = WORDS[lang];
    await sized(page, 390);
    const canvas = await openCanvas(page, { blocks: [icons(4), boxes('big', 2)], lang, page: 'sheet', set: 'creator' });
    await openLink(page, 'Large 2');
    // Four choices: the two cards, the two buttons, and List under them, full width, inside the panel.
    await expect(listChoice(page)).toHaveText(L.list);
    await expect(listChoice(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(listChoice(page).getByTestId('plan-lock-tag')).toHaveCount(0);
    expect(await selectedSizes(page)).toHaveLength(1);
    const fit = await listChoice(page).evaluate((b) => { const p = b.closest('.fixed')!.getBoundingClientRect(); const r = b.getBoundingClientRect(); return [r.left - p.left, p.right - r.right, b.scrollWidth <= b.clientWidth]; });
    expect(fit[0]).toBeGreaterThanOrEqual(0); expect(fit[1]).toBeGreaterThanOrEqual(0); expect(fit[2]).toBe(true);

    await listChoice(page).click();
    await expect(listChoice(page)).toHaveAttribute('aria-pressed', 'true');
    expect(await selectedSizes(page)).toEqual([L.list]);
    // The preview is the row.
    await expect(panel(page).locator('[data-link-style="grouped"] [data-link-title]').first()).toHaveText('Large 2');
    await saveLink(page).click();
    await expect.poll(() => itemWrites(canvas).length).toBe(1);
    expect(itemWrites(canvas)[0].body.style_json).toMatchObject({ card: 'grouped' });
    expect(canvas.sent.filter((s) => s.table !== 'block_items'), 'no SQL-side change: only the link is written').toEqual([]);
    // The canvas: one box, then a list of one row.
    await expect.poll(async () => { const v = await view(page); return [v.boxes.map((b) => b.text), v.lists.map((l) => l.rows.map((r) => r.title!.text))]; })
      .toEqual([['Large 1'], [['Large 2']]]);
  });
}

test('a link under a Grouped list has List selected; picking a card size makes it a box among the rows', async ({ page }) => {
  // (Beside the canvas: on a phone the panel covers it, and the second link is opened from the canvas.)
  await sized(page, 1440);
  const canvas = await openCanvas(page, { blocks: [icons(4), list()] });
  await openLink(page, 'Second Link');
  await expect(listChoice(page)).toHaveAttribute('aria-pressed', 'true');
  expect(await selectedSizes(page)).toEqual(['List']);
  // Large card.
  await panel(page).getByRole('button', { name: 'Large', exact: true }).first().click();
  await expect(listChoice(page)).toHaveAttribute('aria-pressed', 'false');
  expect(await selectedSizes(page)).toEqual(['Large']);
  await saveLink(page).click();
  await expect.poll(() => itemWrites(canvas).length).toBe(1);
  expect(itemWrites(canvas)[0].body).toMatchObject({ size: 'big', style_json: { card: 'buttons' } });
  // First Link · [Second Link as a box] · Third Link
  await expect.poll(async () => (await view(page)).lists.map((l) => l.rows.map((r) => r.title!.text))).toEqual([['First Link'], ['Third Link']]);
  expect((await view(page)).mixed).toBe(1);

  // And back: List removes the link's own value (the block's kind is not stored).
  await openLink(page, 'Second Link');
  expect(await selectedSizes(page)).toEqual(['Large']);
  await listChoice(page).click();
  await saveLink(page).click();
  await expect.poll(() => itemWrites(canvas).length).toBe(2);
  expect(itemWrites(canvas)[1].body.style_json?.card).toBeUndefined();
  await expect.poll(async () => (await view(page)).lists.map((l) => l.rows.map((r) => r.title!.text))).toEqual([['First Link', 'Second Link', 'Third Link']]);
});

test('List on a Free plan: the PRO tag, the upsell, and the link stays a box', async ({ page }) => {
  await sized(page, 390);
  const canvas = await openCanvas(page, { blocks: [icons(4), boxes('big', 2)], plan: 'free', page: 'hero' });
  await openLink(page, 'Large 2');
  await expect(listChoice(page).getByTestId('plan-lock-tag')).toHaveCount(1);
  await listChoice(page).click();
  await expect(toast(page).filter({ hasText: WORDS.en.linksPro })).toBeVisible();
  await expect(listChoice(page)).toHaveAttribute('aria-pressed', 'false');
  expect(await selectedSizes(page)).toEqual(['Large']);
  expect(canvas.sent).toEqual([]);
  expect(canvas.checkouts()).toBe(0);
});

// ════════════════════════════════════════════════════════════════════════════
// Part 7 — a Free owner's visitors
// ════════════════════════════════════════════════════════════════════════════
// The four colour sets as Apply saved them, and the Sheet style alone on the default dark page.
const FREE_PAGES: Array<[string, Partial<Pin>]> = [
  ['creator', { set: 'creator', photo: 'creator' }], ['coach', { set: 'coach', photo: 'coach' }], ['shop', { set: 'shop', photo: 'shop' }],
  ['musician', { set: 'musician', photo: 'musician' }], ['the dark page', { page: 'sheet', photo: 'light' }],
];
for (const [name, pin] of FREE_PAGES) {
  test(`a Free owner's visitors, ${name}: the Full Screen page with plain icons and today's buttons, the name and handle readable at 360, 390 and 430`, async ({ page }, testInfo) => {
    for (const width of [360, 390, 430]) {
      await sized(page, width);
      await openPublic(page, { blocks: [icons(4), list(), text()], plan: 'free', ...pin });
      const v = await view(page);
      // No panel, no theme, no tiles, no main link card, no grouped list: the page a Full Screen page is today.
      expect([v.sheet, v.theme, v.backdrop, v.fade, v.tiles, v.main], `${width}`).toEqual([null, null, null, null, null, null]);
      expect(v.lists).toHaveLength(0);
      expect(v.plainIcons).toBe(1);
      expect(v.boxes.map((b) => b.text)).toEqual(['Main Link', 'First Link', 'Second Link', 'Third Link']);
      expect(v.role).toBe(0);
      expect(v.overflow).toBeLessThanOrEqual(0);
      // Full Screen's own header: the name fades in over the dark strip.
      // The name at 3:1 and the handle at 4.5:1 against the pixels behind them. The
      // mobile project's renderer leaves a few antialiased edge pixels below the
      // line, so it is held at the 5th percentile and Chromium at the worst pixel.
      const worst = testInfo.project.name === 'desktop';
      const nameC = await contrastOf(page, '[data-name-scrim] h1');
      const handleC = await contrastOf(page, '[data-name-scrim] p');
      expect(nameC.pixels, `${width}: name pixels measured`).toBeGreaterThan(200);
      expect(handleC.pixels, `${width}: handle pixels measured`).toBeGreaterThan(40);
      if (process.env.SHEET_NUMBERS) console.log(`CONTRAST ${testInfo.project.name} ${name} ${width} name ${JSON.stringify(nameC)} handle ${JSON.stringify(handleC)}`);
      expect(worst ? nameC.worst : nameC.p05, `${name} ${width}: name ${JSON.stringify(nameC)}`).toBeGreaterThanOrEqual(3);
      expect(worst ? handleC.worst : handleC.p05, `${name} ${width}: handle ${JSON.stringify(handleC)}`).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test('the halo is the fallback page\'s only: not an ordinary Full Screen page, not a picked name colour, not the Sheet itself', async ({ page }) => {
  await sized(page, 390);
  const halo = () => page.evaluate(() => ['h1', 'p'].map((tag) => /rgba\(0, 0, 0, 0\.85\)/.test(getComputedStyle(document.querySelector(`[data-name-scrim] ${tag}`)!).textShadow)));
  const blocks = () => [icons(4), list()];
  await openPublic(page, { blocks: blocks(), plan: 'free' });
  expect(await halo(), 'a Sheet page served to a Free owner\'s visitors').toEqual([true, true]);
  await openPublic(page, { blocks: blocks(), plan: 'free', page: 'full_bleed', set: 'creator' });
  expect(await halo(), 'a page that was always Full Screen').toEqual([false, false]);
  await openPublic(page, { blocks: blocks(), plan: 'pro' });
  expect(await halo(), 'the Sheet page itself').toEqual([false, false]);
  // A name colour and a handle colour the creator picked are left alone.
  const picked = savedTheme({}, { blocks: [] });
  picked.headerConfig = { ...picked.headerConfig, nameColor: '#ffd60a', handleColor: '#ffd60a' };
  await openPublic(page, { blocks: blocks(), plan: 'free', theme: picked });
  expect(await halo(), 'picked colours').toEqual([false, false]);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('[data-name-scrim] h1')!).color)).toBe('rgb(255, 214, 10)');
});

test('nothing saved is rewritten for a Free owner: the visitor read is the saved Sheet page, drawn as Full Screen', async ({ page }) => {
  await sized(page, 390);
  const sent: string[] = [];
  page.on('request', (req) => { if (MUTATING.has(req.method()) && /\/rest\/v1\/(pages|blocks|block_items)/.test(req.url())) sent.push(`${req.method()} ${new URL(req.url()).pathname}`); });
  await openPublic(page, page0({ plan: 'free', edge: 'round' }));
  const v = await view(page);
  expect([v.sheet, v.theme]).toEqual([null, null]);
  // A paid plan on the very same saved page is the Sheet again, round edge and all.
  await openPublic(page, page0({ plan: 'pro', edge: 'round' }));
  const pro = await view(page);
  expectPanel(pro, 'creator', 'round');
  expect(pro.theme).toBe('hoja');
  expect(sent).toEqual([]);
});
