// POSTER.LOOK.1 — the Poster look: a two-colour photo (look.options
// photoTreatment 'twoTone'), the name in capitals (lettering 'caps') at poster
// size, one row under it (roleLine and iconsPlacement 'beside', the short line's
// words in roleText), and the Poster theme's lettering (look.theme 'cartel').
// All of it Pro. Numbers below are the brief's parts.
//
//   2  the photo in two colours, framed exactly as without it; the shade: the
//      row on solid ink, the page under it on a straight edge; a full-screen
//      page keeps today's look
//   3  capitals, default and moved, measured as drawn; the tint unless the
//      creator picked a colour; no shadow; the Poster theme's bigger cap, and
//      the old cap everywhere else
//   4  the row: @handle in its own font, the short line in small spaced
//      capitals, plain icons at the right end, one colour; what gives way when
//      it is too wide; no short line, no handle; no separate icon row on the
//      page or the Visitor view, the icons card on the canvas; the Name tab's
//      box (EN / ES), its preview, its save
//   5  data-look-theme only for the Poster theme on a plan that has it; the
//      lettering's sizes; long words fit at 360; a first-block strip has no top
//      rule; the featured picture is not tinted; the two-column footer
//   6  a Free visitor gets today's page; a Free owner's canvas too
//   7  "{n} dates" / "1 date"; the Dates list's Small label (EN / ES): shown,
//      previewed, saved beside the other keys, removed. (7.1, the style's new
//      name, is asserted where the style panel is driven: spec 111.)
//
// Not here: a hero video (the same two layers cover it; no fixture video).
//
// FIXTURE MODEL (spec 112's). The battery account, read through patched rows: the
// page's theme, modes, blocks and items and the owner's plan are answered from the
// spec. No real write: saves are captured, applied to the spec's own rows and
// answered here; public pages abort every mutation. The clock is pinned to
// 1 March 2026. Geometry is read in ONE evaluate per page: public blocks spring in.

import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { test, expect, type Page, type Route } from './fixtures';
import { TEST_HANDLE } from './helpers/auth';

type Row = Record<string, any>;
interface FixtureBlock { type: string; title?: unknown; items?: Row[] }
interface Pin {
  blocks: FixtureBlock[];
  plan?: 'pro' | 'free';
  bg?: string;
  text?: string;
  fill?: string;
  font?: string;
  style?: 'hero' | 'full_bleed';
  theme?: string | null;
  options?: Record<string, string>;
  name?: string;
  nameColor?: string;
  handleColor?: string;
  lang?: 'en' | 'es';
}

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const FIXTURE = 'https://fixture.titilinks.test';
const PHOTO = `${FIXTURE}/photo.webp`;
// A photo with colour in it (a blue-grey room), so "two colours" is a real change.
const PHOTO_BYTES = fs.readFileSync(path.resolve(process.cwd(), 'src/assets/demo-media.webp'));
const MODE = '00000000-0000-4000-8000-0000000000a1';
const STAMP = { created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
const NOW = new Date('2026-03-01T12:00:00Z');
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

const YELLOW = 'rgb(255, 214, 10)', BLACK = 'rgb(10, 10, 10)', CLEAR = 'rgba(0, 0, 0, 0)';
const HEADER_DEFAULTS = {
  nameSize: 28, handleSize: 14, nameColor: '', handleColor: '#ffffff99', nameOffset: 0,
  iconsOffset: 0, namePadTop: 0, namePadBottom: 0, iconsPaddingY: 8, iconSize: 'medium', nameHandleGap: 2,
};

function pinTheme(raw: unknown, pin: Pin) {
  const t = clone(raw && typeof raw === 'object' ? raw : {}) as Row;
  t.background = { ...(t.background || {}), type: 'solid', solid_color: pin.bg ?? '#0e0c09', gradient_css: '', image_url: '' };
  t.buttons = { shape: 'rounded', fill_color: pin.fill ?? '#C9A55C', text_color: '#0e0c09', border_enabled: true, border_color: '#C9A55C', shadow_enabled: true, density: 'normal' };
  t.typography = { font: pin.font ?? 'inter', text_color: pin.text ?? '#ffffff', ...(pin.font ? { font_everywhere: true, display_font: pin.font } : {}) };
  t.auto_contrast = false;
  t.pageStyle = pin.style ?? 'hero';
  t.pages = { enabled: false, page1: { style: pin.style ?? 'hero', label: 'First' } };
  t.heroConfig = { fit: 'fill', posY: 25 };
  t.headerConfig = { ...HEADER_DEFAULTS, ...(pin.nameColor ? { nameColor: pin.nameColor } : {}), ...(pin.handleColor ? { handleColor: pin.handleColor } : {}) };
  delete t.headerCardOrder;
  delete t.look;
  if (pin.theme || pin.options) t.look = { v: 1, ...(pin.theme ? { theme: pin.theme } : {}), options: { ...(pin.options ?? {}) } };
  t.header = { ...(t.header || {}), image_url: PHOTO };
  return t;
}
async function rewriteRows(route: Route, fn: (row: Row) => Row) {
  const res = await route.fetch();
  const body = await res.json();
  const one = (r: any) => (r && typeof r === 'object' && 'theme_json' in r ? fn(r) : r);
  await route.fulfill({ response: res, body: JSON.stringify(Array.isArray(body) ? body.map(one) : one(body)) });
}

interface World { blocks: Row[]; items: Row[]; writes: Array<{ method: string; table: string; id: string | null; body: any }> }

/** Answers the page's modes, blocks and items, and takes their writes. */
async function serve(page: Page, pin: Pin): Promise<World> {
  // The editor adds any default block a page lacks; hidden ones keep it from trying.
  const missing = ['primary_cta', 'product_cards', 'social_links', 'links', 'gallery'].filter((type) => !pin.blocks.some((b) => b.type === type));
  const all = [...pin.blocks, ...missing.map((type): FixtureBlock => ({ type }))];
  const world: World = { writes: [], items: [], blocks: all.map((b, i) => ({
    id: uuid(100 * (i + 1)), mode_id: MODE, type: b.type, is_enabled: i < pin.blocks.length, order_index: i, ...STAMP,
    title: b.title == null || typeof b.title === 'string' ? b.title ?? null : JSON.stringify(b.title),
  })) };
  world.items = pin.blocks.flatMap((b, i) => (b.items ?? []).map((item, k) => ({
    id: uuid(100 * (i + 1) + k + 1), block_id: world.blocks[i].id, order_index: k, label: '', subtitle: null, url: `${FIXTURE}/${i}-${k}`,
    image_url: null, size: null, badge: null, bg_color: null, title_color: null, style_json: null, is_adult: false, cta_label: null,
    price: null, compare_at_price: null, currency: null, starts_at: null, ends_at: null, archived_at: null, ...STAMP, ...item,
  })));
  await page.route(`${FIXTURE}/**`, (route) => (route.request().url().endsWith('/photo.webp')
    ? route.fulfill({ contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' }, body: PHOTO_BYTES })
    : route.fulfill({ contentType: 'text/html', body: '<title>destination</title>' })));
  await page.route((u) => u.pathname === '/rest/v1/modes', (route) => (route.request().method() === 'GET'
    ? route.fulfill({ json: [{ id: MODE, page_id: MODE, type: 'page1', sticky_cta_enabled: false, ...STAMP }] })
    : route.fulfill({ status: 204, body: '' })));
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
      world.writes.push({ method: req.method(), table, id: query.get('id')?.replace(/^eq\./, '') ?? null, body });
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
const rowsOf = (pin: Pin) => (row: Row, theme: unknown) => ({
  ...row,
  ...('display_name' in row ? { display_name: pin.name ?? 'Your Name' } : {}),
  ...('handle' in row ? { handle: 'username' } : {}),
  ...('avatar_url' in row ? { avatar_url: PHOTO } : {}),
  ...('avatar_original_url' in row ? { avatar_original_url: null } : {}),
  theme_json: theme,
});

interface Visit { world: World; blocked: string[] }
/** The public page, read pinned. Every mutation is aborted, and listed. */
async function openPublic(page: Page, pin: Pin): Promise<Visit> {
  const blocked: string[] = [];
  await prepare(page, pin);
  await page.route('**/*.supabase.co/**', async (route) => {
    const req = route.request();
    if (!MUTATING.has(req.method()) || req.url().includes('/rest/v1/rpc/get_public_')) return route.fallback();
    blocked.push(`${req.method()} ${new URL(req.url()).pathname}`);
    return route.abort('blockedbyclient');
  });
  await page.route('**/rest/v1/rpc/track_event*', (route) => route.fulfill({ status: 204, body: '' }));
  const plan = pin.plan === 'free' ? 'free' : 'pro';
  await page.route('**/rest/v1/rpc/get_public_page_branding*', (route) => route.fulfill({ json: [{ plan, show_badge: true, referral_code: null }] }));
  await page.route('**/rest/v1/rpc/get_public_page_plan*', (route) => route.fulfill({ json: plan }));
  await page.route('**/rest/v1/pages_public*', async (route) => {
    if (route.request().method() !== 'GET' || !route.request().url().includes('handle=eq.')) return route.fallback();
    return rewriteRows(route, (row) => rowsOf(pin)(row, pinTheme(row.theme_json, pin)));
  });
  const world = await serve(page, pin);
  await page.goto(`/${TEST_HANDLE}`);
  await expect(page.locator('[data-name-scrim] h1').first()).toBeVisible({ timeout: 30_000 });
  // Every block has arrived and come to rest, and every picture on screen has loaded.
  const wanted = pin.blocks.filter((b) => b.type !== 'social_links').length;
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('section')].filter((s) => s.getBoundingClientRect().height > 0).length), { timeout: 20_000 })
    .toBeGreaterThanOrEqual(wanted);
  await page.evaluate(() => Promise.race([
    Promise.all([...document.images].filter((i) => i.getBoundingClientRect().width > 0 && !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; }))),
    new Promise((r) => setTimeout(r, 6000)),
  ]));
  await settled(page);
  await page.waitForTimeout(900);
  return { world, blocked };
}

interface Canvas extends World { pages: any[] }
async function openCanvas(page: Page, pin: Pin, query = ''): Promise<Canvas> {
  const pages: any[] = [];
  let theme: any;
  await prepare(page, pin);
  await page.route('**/rest/v1/rpc/set_my_language*', (route) => route.fulfill({ status: 204, body: '' }));
  await page.route('**/rest/v1/profile_snapshots*', (route) => {
    const req = route.request();
    if (req.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '*/0' }, body: '' });
    if (req.method() !== 'GET') return route.fulfill({ status: 204, body: '' });
    return route.fulfill({ json: [] });
  });
  await page.route('**/rest/v1/profiles*', async (route) => {
    const req = route.request();
    if (req.method() !== 'GET' || !/select=plan(\b|&|$)/.test(req.url())) return route.fallback();
    return route.fulfill({ json: { plan: pin.plan === 'free' ? 'free' : 'pro', show_badge: true, referral_code: null } });
  });
  await page.route((url) => url.pathname === '/rest/v1/pages', async (route) => {
    const req = route.request();
    if (req.method() !== 'GET') {
      const body = req.postDataJSON();
      pages.push(body);
      if (body?.theme_json) theme = body.theme_json;
      return route.fulfill({ status: 204, body: '' });
    }
    return rewriteRows(route, (row) => {
      theme ??= pinTheme(row.theme_json, pin);
      return rowsOf(pin)(row, theme);
    });
  });
  const world = await serve(page, pin);
  await page.goto(`/dashboard/editor${query}`);
  // (A moved name hides the type-in-place input: the letters on the photo stand for it.)
  await expect(page.locator('input[placeholder^="@"], [data-name-moved]').filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
  await settled(page);
  return Object.assign(world, { pages });
}

// ── The page ────────────────────────────────────────────────────────────────
const icons = (n: number): FixtureBlock => ({
  type: 'social_links',
  items: [['Instagram', 'https://instagram.com/fixture'], ['TikTok', 'https://tiktok.com/@fixture'], ['YouTube', 'https://youtube.com/@fixture'],
    ['Facebook', 'https://facebook.com/fixture'], ['LinkedIn', 'https://linkedin.com/in/fixture'], ['Pinterest', 'https://pinterest.com/fixture'], ['WhatsApp', 'https://wa.me/15550100']]
    .slice(0, n).map(([label, url]) => ({ label, url })),
});
const strip = (): FixtureBlock => ({ type: 'text', title: { heading: '', body: 'New things this week\nOn every page', display: 'ticker' } });
const links = (main = 'Main Link', first = 'First Link'): FixtureBlock => ({ type: 'links', title: { display: 'index' }, items: [
  { label: main, url: `${FIXTURE}/main`, badge: 'New', subtitle: 'A short line about it', image_url: PHOTO, style_json: { card: 'featured' } },
  { label: first, url: `${FIXTURE}/one`, badge: 'Open' },
  { label: 'Second Link', url: `${FIXTURE}/two`, badge: 'Shop' },
] });
const PLACES = [
  { label: 'First Place', subtitle: 'Venue Name', url: `${FIXTURE}/t1`, starts_at: '2026-03-14T21:00:00+00:00', style_json: { venue: 'Venue Name' } },
  { label: 'Second Place', subtitle: 'Venue Name', url: `${FIXTURE}/t2`, starts_at: '2026-03-21T21:00:00+00:00', style_json: { venue: 'Venue Name' } },
  { label: 'Third Place', subtitle: 'Venue Name', url: `${FIXTURE}/t3`, starts_at: '2026-04-05T20:30:00+00:00', style_json: { venue: 'Venue Name', sold_out: true } },
  { label: 'Fourth Place', subtitle: 'Venue Name', url: `${FIXTURE}/t4`, starts_at: '2026-04-12T21:00:00+00:00', style_json: { venue: 'Venue Name' } },
];
const dates = (title: unknown = { display: 'ledger' }, items: Row[] = PLACES): FixtureBlock => ({ type: 'events', title, items: clone(items) });
const blocks = (n = 4): FixtureBlock[] => [icons(n), strip(), links(), dates()];

const OPTIONS = { photoTreatment: 'twoTone', namePlacement: 'photo', nameAlign: 'left', nameScale: 'poster', lettering: 'caps', roleLine: 'beside', roleText: 'Your City', iconsPlacement: 'beside' };
/** The Poster page: yellow, black text, Barlow Condensed everywhere, the whole record. */
const poster = (more: Partial<Pin> = {}): Pin => ({
  blocks: blocks(), bg: '#FFD60A', text: '#0A0A0A', fill: '#0A0A0A', font: 'barlow', theme: 'cartel', options: OPTIONS, ...more,
});
const without = (...keys: string[]) => Object.fromEntries(Object.entries(OPTIONS).filter(([k]) => !keys.includes(k)));

/** Everything the rules are about, read from the copy that is on screen, in one go. */
const read = (page: Page) => page.evaluate(() => {
  const vis = (sel: string, root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>(sel)].filter((n) => n.getBoundingClientRect().width > 0);
  const box = (el: Element | Range | null | undefined) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  const inkOf = (el: Element) => { const range = document.createRange(); range.selectNodeContents(el); return box(range)!; };
  const px = (v: string) => parseFloat(v) || 0;
  const type = (el: Element | null | undefined) => {
    if (!el) return null;
    const s = getComputedStyle(el);
    const h = el as HTMLElement;
    return {
      text: el.textContent ?? '', size: px(s.fontSize), weight: s.fontWeight, transform: s.textTransform, family: s.fontFamily, color: s.color,
      spacing: px(s.letterSpacing), overflow: s.textOverflow,
      cut: h.scrollWidth > h.clientWidth + 1,
      lines: Math.round((h.getBoundingClientRect().height - px(s.paddingTop) - px(s.paddingBottom)) / (px(s.lineHeight) || px(s.fontSize) * 1.2)),
      box: box(el)!,
    };
  };

  const hero = vis('[data-testid="hero-sticky"]')[0];
  const media = hero?.querySelector<HTMLElement>('img, video');
  const h1 = vis('[data-name-moved]')[0] ?? vis('[data-name-scrim] h1')[0] ?? vis('[data-name-card] input')[0];
  const nameStyle = h1 ? getComputedStyle(h1) : null;
  const row = vis('[data-name-row]')[0];
  const handle = row ? vis(':scope > p', row)[0] : undefined;
  const role = vis('[data-role-line]')[0];
  const slot = vis('[data-row-icons]')[0];
  const iconRow = slot?.querySelector<HTMLElement>('[data-icon-row]');
  const stripEl = vis('.text-strip')[0];
  const featured = vis('.featured-link')[0];
  const head = vis('.dates-head')[0];
  const footer = vis('[data-look-footer]')[0];
  const scrim = vis('[data-name-scrim]')[0];
  let header: HTMLElement | null = scrim ?? null;
  while (header && !header.querySelector('[data-icon-row]') && header.parentElement) header = header.parentElement;

  return {
    theme: vis('[data-look-theme]')[0]?.getAttribute('data-look-theme') ?? null,
    hero: box(hero),
    heroCss: hero ? `${getComputedStyle(hero).position} ${getComputedStyle(hero).overflow}` : '',
    media: media ? { tag: media.tagName, style: media.getAttribute('style'), cls: media.className, box: box(media) } : null,
    tint: vis('[data-photo-tint]').map((el) => ({ bg: getComputedStyle(el).backgroundColor, blend: getComputedStyle(el).mixBlendMode, inHero: !!hero?.contains(el), box: box(el) })),
    grey: vis('.photo-two-tone-grey').map((el) => getComputedStyle(el).mixBlendMode),
    name: h1 && nameStyle ? {
      moved: h1.hasAttribute('data-name-moved'), tag: h1.tagName,
      text: h1.tagName === 'INPUT' ? (h1 as HTMLInputElement).value : h1.textContent ?? '',
      transform: nameStyle.textTransform, color: nameStyle.color, shadow: nameStyle.textShadow, size: px(nameStyle.fontSize), family: nameStyle.fontFamily,
      box: box(h1)!, frame: box(h1.parentElement)!, frameWidth: h1.parentElement!.offsetWidth,
      lines: [...h1.querySelectorAll(':scope > span')].map((s) => ({ text: s.textContent ?? '', ink: inkOf(s) })),
    } : null,
    row: row ? {
      box: box(row)!, color: getComputedStyle(row).color,
      order: [...row.children].filter((c) => c.getBoundingClientRect().width > 0).map((c) => (c.tagName === 'P' ? 'handle' : c.hasAttribute('data-role-line') ? 'role' : 'icons')),
      handle: handle ? { ...type(handle)!, shadow: getComputedStyle(handle).textShadow } : null,
      icons: slot ? {
        box: box(slot)!,
        overflowing: !!iconRow && iconRow.scrollWidth > iconRow.clientWidth + 1,
        nodes: iconRow ? iconRow.children.length : 0,
        items: iconRow ? [...iconRow.children].map((c) => {
          const s = getComputedStyle(c);
          const svg = c.querySelector('svg');
          return { box: box(c)!, bg: s.backgroundColor, radius: s.borderRadius, color: svg ? getComputedStyle(svg).color : '', fill: svg?.querySelector('path')?.getAttribute('fill') ?? svg?.getAttribute('fill') ?? '' };
        }) : [],
      } : null,
    } : null,
    role: role ? { ...type(role)!, inCard: !!role.closest('[data-name-card]') } : null,
    plainHandle: !row ? type(vis('[data-name-scrim] p')[0] ?? vis('[data-name-card] p')[0]) : null,
    iconRows: vis('[data-icon-row]').map((el) => !!el.closest('[data-row-icons]')),
    strips: vis('.text-strip').map((el) => ({ box: box(el)!, top: px(getComputedStyle(el).borderTopWidth), bottom: px(getComputedStyle(el).borderBottomWidth), first: el.parentElement === vis('section').filter((s) => s.getBoundingClientRect().height > 0)[0] })),
    stripText: type(stripEl?.querySelector('.text-strip-text')),
    featured: featured ? {
      title: type(featured.querySelector('.featured-title')),
      picture: (() => { const img = featured.querySelector('img'); if (!img) return null; const s = getComputedStyle(img); return { filter: s.filter, blend: s.mixBlendMode, opacity: s.opacity, tinted: !!featured.querySelector('[data-photo-tint]') }; })(),
      box: box(featured)!,
    } : null,
    rows: vis('[data-link-style="index"] .link-title-box > [data-link-title]').map((el) => type(el)!),
    dates: head ? {
      heading: type(head.querySelector('[data-dates-heading]'))!, count: type(head.querySelector('[data-dates-count]'))!, headCut: head.scrollWidth > head.clientWidth + 1,
      day: type(vis('[data-dates-day]')[0]), title: type(vis('[data-dates-title]')[0]), place: vis('[data-dates-place]').map((el) => el.textContent ?? ''),
    } : null,
    footer: footer ? {
      box: box(footer)!, color: getComputedStyle(footer).color,
      brand: type(footer.querySelector('a'))!, handle: type(footer.querySelector('span'))!, pad: px(getComputedStyle(footer).paddingLeft),
    } : null,
    oldFooter: vis('footer.text-center').length,
    skeleton: `${hero?.outerHTML ?? ''}\n${header?.outerHTML ?? ''}\n${vis('footer').map((f) => f.outerHTML).join('')}`,
    sideScroll: document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth,
    view: { width: window.innerWidth, height: window.innerHeight },
  };
});
type Seen = Awaited<ReturnType<typeof read>>;

/** The page as painted, by CSS pixel. */
async function pixels(page: Page) {
  const png = PNG.sync.read(await page.screenshot({ scale: 'css', animations: 'disabled', caret: 'hide' }));
  return (x: number, y: number) => { const i = (Math.round(y) * png.width + Math.round(x)) * 4; return [png.data[i], png.data[i + 1], png.data[i + 2]]; };
}
const near = (a: number[], b: number[], by = 6) => a.every((v, i) => Math.abs(v - b[i]) <= by);
const RGB_YELLOW = [255, 214, 10], RGB_BLACK = [10, 10, 10];
/** A grey multiplied over the yellow tint (and whatever ink is laid over that). */
const yellowOnly = ([r, g, b]: number[]) => Math.abs(r / 255 - g / 214) <= 0.08 && b <= 24;

const shown = (page: Page, css: string) => page.locator(css).filter({ visible: true });
const panel = (page: Page) => page.locator('.fixed.top-16');
const toast = (page: Page) => page.locator('[data-sonner-toast]');
/** A toast sits over the panel's footer and stays while the pointer is on it. */
const toastsGone = async (page: Page) => { await page.mouse.move(2, 2); await expect(toast(page)).toHaveCount(0, { timeout: 15_000 }); };
/** The hub's save is over once its toast shows: only then is its draft dropped (a control moved sooner is not mirrored). */
const hubSaved = async (page: Page) => { await expect(toast(page).first()).toBeVisible({ timeout: 15_000 }); await toastsGone(page); };
const panelSettled = async (page: Page) => {
  await expect(panel(page)).toBeVisible();
  await expect.poll(() => panel(page).evaluate((el) => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
};
const closePanel = async (page: Page) => {
  await panel(page).locator(':scope > div').first().getByRole('button').last().click();
  await expect(panel(page)).toHaveCount(0, { timeout: 15_000 });
};
const isMobile = () => test.info().project.name === 'mobile';
const phone = (page: Page, width = 390) => page.setViewportSize({ width, height: width === 360 ? 780 : 844 });

test.describe.configure({ timeout: 150_000 });
test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); });

// ════════════════════════════════════════════════════════════════════════════
// The whole look: EN and ES, 360, 390 and 1440
// ════════════════════════════════════════════════════════════════════════════

const WORDS = {
  en: { count: '4 dates', one: '1 date', time: '9:00 PM · Venue Name' },
  es: { count: '4 fechas', one: '1 fecha', time: /^\S.* · Venue Name$/ },
} as const;

for (const lang of ['en', 'es'] as const) {
  for (const width of [360, 390, 1440]) {
    test(`${lang} ${width}: the Poster page — two-colour photo, the name in capitals, one row, the lettering, the footer`, async ({ page }) => {
      if (width === 1440) await page.setViewportSize({ width, height: 900 }); else await phone(page, width);
      await openPublic(page, poster({ lang }));
      const r = await read(page);

      // 5.1 The theme's hook.
      expect(r.theme).toBe('cartel');

      // 2.1 Layers over the media, inside the hero box and as big as it: the colour out, the tint multiplied in.
      expect(r.tint.length, 'one tint layer').toBe(1);
      expect([r.tint[0].bg, r.tint[0].blend, r.tint[0].inHero]).toEqual([YELLOW, 'multiply', true]);
      expect(Math.abs(r.tint[0].box!.width - r.hero!.width) + Math.abs(r.tint[0].box!.height - r.hero!.height), 'the tint covers the box').toBeLessThan(1);
      expect(r.grey).toEqual(['saturation']);

      // 3 The name: capitals (drawn, the words themselves are not changed), the tint, no shadow, one word a line, inside its box.
      const name = r.name!;
      expect([name.moved, name.transform, name.color, name.shadow]).toEqual([true, 'uppercase', YELLOW, 'none']);
      expect(name.lines.map((l) => l.text)).toEqual(['Your', 'Name']);
      expect(name.family).toContain('Barlow Condensed');
      for (const line of name.lines) expect(line.ink.right, `${line.text} fits its box`).toBeLessThanOrEqual(name.frame.right + 0.5);
      expect(name.size, 'no bigger than the Poster theme allows').toBeLessThanOrEqual(name.frameWidth * 0.4 + 0.5);

      // 4.1 One row: @handle (own font, as typed), the short line (small spaced capitals), the icons (plain) at the right end; one colour.
      const row = r.row!;
      expect(row.order).toEqual(['handle', 'role', 'icons']);
      expect([row.handle!.text, row.handle!.transform, row.handle!.cut, row.handle!.shadow]).toEqual(['@username', 'none', false, 'none']);
      expect(row.handle!.family).toMatch(/^"?Inter/);
      expect([r.role!.text, r.role!.transform]).toEqual(['Your City', 'uppercase']);
      expect(r.role!.spacing, 'spaced').toBeGreaterThan(0.5);
      expect(r.role!.size, 'small').toBeLessThanOrEqual(13);
      expect(r.role!.family).toContain('Barlow Condensed');
      expect([row.color, r.role!.color, row.handle!.color], 'one colour: the tint').toEqual([YELLOW, YELLOW, YELLOW]);
      const iconSet = row.icons!;
      expect(iconSet.nodes).toBe(4);
      expect(Math.abs(iconSet.box.right - row.box.right), 'the icons end the row').toBeLessThan(1);
      for (const icon of iconSet.items) {
        expect([icon.bg, icon.color], 'a plain glyph in the tint, no circle').toEqual([CLEAR, YELLOW]);
        expect(icon.radius).toBe('0px');
        expect(icon.box.left).toBeGreaterThanOrEqual(row.handle!.box.right);
      }
      const centre = (b: { top: number; bottom: number }) => (b.top + b.bottom) / 2;
      for (const part of [row.handle!.box, r.role!.box, iconSet.box]) expect(Math.abs(centre(part) - centre(row.box)), 'one line').toBeLessThan(row.box.height * 0.2);
      expect(row.box.top, 'under the name').toBeGreaterThan(name.lines[1].ink.top + name.lines[1].ink.height * 0.5);
      // 4.2 No icon row of its own on the page.
      expect(r.iconRows, 'the only icon row is the one in the row').toEqual([true]);

      // 5.2 The lettering: capitals in the page font, at the approved sizes.
      expect([r.stripText!.transform, r.stripText!.size, r.stripText!.weight]).toEqual(['uppercase', 16, '600']);
      expect([r.featured!.title!.transform, r.featured!.title!.size, r.featured!.title!.cut]).toEqual(['uppercase', 39, false]);
      expect(r.rows.map((t) => [t.transform, t.size, t.cut, t.lines])).toEqual([['uppercase', 31, false, 1], ['uppercase', 31, false, 1]]);
      expect([r.dates!.heading.transform, r.dates!.heading.size, r.dates!.heading.lines, r.dates!.headCut]).toEqual(['uppercase', 74, 1, false]);
      expect([r.dates!.day!.size, r.dates!.title!.transform]).toEqual([44, 'uppercase']);
      for (const t of [r.stripText!, r.featured!.title!, r.rows[0], r.dates!.heading, r.dates!.title!]) expect(t.family).toContain('Barlow Condensed');
      // 7.2 The count, and a date's second line: the time, then the place.
      expect(r.dates!.count.text).toBe(WORDS[lang].count);
      if (lang === 'en') expect(r.dates!.place[0]).toBe(WORDS.en.time); else expect(r.dates!.place[0]).toMatch(WORDS.es.time);

      // 5.3 The strip is the first block: no rule above it (the ink's edge is its rule), one below.
      expect(r.strips.map((s) => [s.first, s.top, s.bottom > 0])).toEqual([[true, 0, true]]);
      // 5.4 The featured card's picture is the photo itself.
      expect(r.featured!.picture).toEqual({ filter: 'none', blend: 'normal', opacity: '1', tinted: false });

      // 5.5 The footer: the brand on the left, the @handle on the right, in the page's text colour.
      const footer = r.footer!;
      expect(r.oldFooter, "today's centred footer is not drawn as well").toBe(0);
      expect([footer.brand.text, footer.brand.transform, footer.handle.text, footer.color]).toEqual(['TitiLinks', 'uppercase', '@username', BLACK]);
      expect(footer.handle.family).toMatch(/^"?Inter/);
      expect(Math.abs(footer.brand.box.left - footer.box.left - footer.pad), 'the brand starts the line').toBeLessThan(1);
      expect(Math.abs(footer.box.right - footer.handle.box.right - footer.pad), 'the @handle ends it').toBeLessThan(1);
      expect(footer.brand.box.right).toBeLessThan(footer.handle.box.left);
      expect(Math.abs(centre(footer.brand.box) - centre(footer.handle.box)), 'one line').toBeLessThan(4);

      if (width !== 1440) expect(r.sideScroll, 'nothing is wider than the page').toBeLessThanOrEqual(0);
    });
  }
}

// ════════════════════════════════════════════════════════════════════════════
// PART 2 — the photo and the shade
// ════════════════════════════════════════════════════════════════════════════

test('the photo is painted in two colours; the row sits on solid ink; the page starts under it on a straight edge', async ({ page }) => {
  await phone(page);
  await openPublic(page, poster());
  const r = await read(page);
  const at = await pixels(page);
  const row = r.row!.box;
  const firstBlock = r.strips[0].box.top;

  // The photo, above the shade: every sampled pixel is a shade of the tint.
  const stray: string[] = [];
  for (let y = 10; y <= 56; y += 6) for (let x = 20; x <= 300; x += 20) { const p = at(x, y); if (!yellowOnly(p)) stray.push(`${x},${y}=${p}`); }
  expect(stray, 'two colours only').toEqual([]);

  // The row, and the last line of the name, are on ink.
  expect(near(at(4, (row.top + row.bottom) / 2), RGB_BLACK), `beside the row: ${at(4, (row.top + row.bottom) / 2)}`).toBe(true);
  const last = r.name!.lines[1].ink;
  expect(near(at(4, (last.top + last.bottom) / 2), RGB_BLACK, 14), `beside the name's last line: ${at(4, (last.top + last.bottom) / 2)}`).toBe(true);

  // Down the page's left margin from the row to under the first block's top: ink, then the page's colour, nothing between.
  const column: number[][] = [];
  for (let y = Math.round(row.bottom); y <= Math.round(firstBlock) + 6; y++) column.push(at(4, y));
  const other = column.filter((p) => !near(p, RGB_BLACK) && !near(p, RGB_YELLOW));
  expect(other.length, `a straight edge (in between: ${other.join(' | ')})`).toBeLessThanOrEqual(1);
  const edge = column.findIndex((p) => near(p, RGB_YELLOW));
  expect(edge, 'the page colour starts').toBeGreaterThan(0);
  expect(column.slice(edge).every((p) => near(p, RGB_YELLOW)), 'and stays').toBe(true);
  expect(Math.abs(Math.round(row.bottom) + edge - firstBlock), 'at the first block').toBeLessThanOrEqual(2);
});

test('the treatment changes no framing: the same media, the same box, with it and without it', async ({ page }) => {
  await phone(page);
  await openPublic(page, poster());
  const withIt = await read(page);
  await openPublic(page, poster({ options: without('photoTreatment') }));
  const withoutIt = await read(page);
  expect(withoutIt.tint, 'no layers without the treatment').toEqual([]);
  expect(withIt.media, 'the media element is untouched').toEqual(withoutIt.media);
  expect([withIt.hero, withIt.heroCss]).toEqual([withoutIt.hero, withoutIt.heroCss]);
  // Without the treatment the photo keeps its own colours (and the name its own colour).
  const at = await pixels(page);
  let coloured = 0;
  for (let y = 10; y <= 56; y += 6) for (let x = 20; x <= 300; x += 20) if (!yellowOnly(at(x, y))) coloured++;
  expect(coloured, 'the photo in its own colours').toBeGreaterThan(20);
  expect(withoutIt.name!.color, 'the name is not the tint without the treatment').not.toBe(YELLOW);
});

test("a full-screen page keeps today's photo: no layers, no ink", async ({ page }) => {
  await phone(page);
  await openPublic(page, poster({ style: 'full_bleed' }));
  const r = await read(page);
  expect(r.tint).toEqual([]);
  expect(r.grey).toEqual([]);
  const at = await pixels(page);
  let coloured = 0;
  for (let y = 80; y <= 140; y += 6) for (let x = 20; x <= 300; x += 20) if (!yellowOnly(at(x, y))) coloured++;
  expect(coloured, 'the photo in its own colours').toBeGreaterThan(20);
});

// ════════════════════════════════════════════════════════════════════════════
// PART 3 — the name
// ════════════════════════════════════════════════════════════════════════════

for (const width of [360, 390]) {
  for (const [words, name] of [[1, 'Name'], [2, 'Your Name'], [3, 'Your Longer Name'], [2, 'Supercalifragilistic Name']] as const) {
    test(`${width}: "${name}" — one word a line in capitals, every line inside the box, above the row`, async ({ page }) => {
      await phone(page, width);
      await openPublic(page, poster({ name }));
      const r = await read(page);
      const n = r.name!;
      expect(n.lines.map((l) => l.text)).toEqual(name.split(' '));
      expect(n.lines.length).toBe(words);
      expect(n.transform).toBe('uppercase');
      for (const line of n.lines) {
        expect(line.ink.left, `${line.text}: starts in the box`).toBeGreaterThanOrEqual(n.frame.left - 0.5);
        expect(line.ink.right, `${line.text}: ends in the box`).toBeLessThanOrEqual(n.frame.right + 0.5);
      }
      expect(n.size).toBeLessThanOrEqual(n.frameWidth * 0.4 + 0.5);
      expect(n.box.top, 'the name starts on the photo, under its top').toBeGreaterThan(r.hero!.top + 20);
      expect(r.row!.box.top).toBeGreaterThan(n.lines[words - 1].ink.top);
      expect(r.row!.box.bottom, 'the row ends on the ink, above the first block').toBeLessThanOrEqual(r.strips[0].box.top);
      expect(r.sideScroll).toBeLessThanOrEqual(0);
      // The approved size: "YOUR NAME" on a 390 page.
      if (width === 390 && name === 'Your Name') { expect(n.size).toBeGreaterThan(138); expect(n.size).toBeLessThan(146); }
      // A long word is drawn smaller, never cut.
      if (name.startsWith('Super')) expect(n.size).toBeLessThan(n.frameWidth * 0.2);
    });
  }
}

test('capitals on a name left in its default place; the tint, no shadow; its size is the size it had', async ({ page }) => {
  await phone(page);
  await openPublic(page, poster({ options: without('namePlacement', 'nameScale') }));
  const caps = await read(page);
  expect([caps.name!.moved, caps.name!.transform, caps.name!.text, caps.name!.color, caps.name!.shadow]).toEqual([false, 'uppercase', 'Your Name', YELLOW, 'none']);
  await openPublic(page, poster({ options: without('namePlacement', 'nameScale', 'lettering') }));
  const plain = await read(page);
  expect(plain.name!.transform).toBe('none');
  expect(caps.name!.size, 'the same size as without capitals').toBe(plain.name!.size);
  expect(caps.name!.size).toBe(HEADER_DEFAULTS.nameSize);
});

test('a Poster name on a page without the Poster theme keeps its old cap; the same name with the theme is bigger', async ({ page }) => {
  await phone(page);
  await openPublic(page, poster({ theme: null }));
  const other = await read(page);
  expect(other.theme).toBeNull();
  expect(other.name!.lines.map((l) => l.text)).toEqual(['Your', 'Name']);
  expect(Math.abs(other.name!.size - other.name!.frameWidth * 0.24), 'capped at 24% of the box, as before').toBeLessThan(0.6);
  await openPublic(page, poster());
  expect((await read(page)).name!.size).toBeGreaterThan(other.name!.size * 1.5);
});

for (const [what, pin, name, rowColour] of [
  ["the creator's own name colour wins", { nameColor: '#ff00ff' }, 'rgb(255, 0, 255)', YELLOW],
  ['plain white is the stored default, not a pick: the tint', { nameColor: '#ffffff' }, YELLOW, YELLOW],
  ["the creator's own handle colour wins for the whole row", { handleColor: '#00ff00' }, YELLOW, 'rgb(0, 255, 0)'],
] as const) {
  test(`colours: ${what}`, async ({ page }) => {
    await phone(page);
    await openPublic(page, poster(pin));
    const r = await read(page);
    expect(r.name!.color).toBe(name);
    expect([r.row!.color, r.row!.handle!.color, r.role!.color, ...r.row!.icons!.items.map((i) => i.color)]).toEqual(Array(7).fill(rowColour));
    expect(r.name!.shadow).toBe('none');
  });
}

test('a dark page with light text: the tint is the text colour, the ink the page', async ({ page }) => {
  await phone(page);
  await openPublic(page, poster({ bg: '#0A0A0A', text: '#FFD60A', fill: '#FFD60A' }));
  const r = await read(page);
  expect([r.tint[0].bg, r.name!.color, r.row!.color]).toEqual([YELLOW, YELLOW, YELLOW]);
  const at = await pixels(page);
  expect(near(at(4, (r.row!.box.top + r.row!.box.bottom) / 2), RGB_BLACK)).toBe(true);
});

// ════════════════════════════════════════════════════════════════════════════
// PART 4 — the row
// ════════════════════════════════════════════════════════════════════════════

test('360: no short line — the row is the @handle and the icons', async ({ page }) => {
  await phone(page, 360);
  await openPublic(page, poster({ options: { ...OPTIONS, roleText: '' } }));
  const r = await read(page);
  expect(r.role).toBeNull();
  expect(r.row!.order).toEqual(['handle', 'icons']);
  expect(Math.abs(r.row!.icons!.box.right - r.row!.box.right)).toBeLessThan(1);
});

test('360: a long short line is cut with "…"; the @handle and the icons stay whole', async ({ page }) => {
  await phone(page, 360);
  const long = 'A short line that is forty letters long!';
  expect(long).toHaveLength(40);
  await openPublic(page, poster({ options: { ...OPTIONS, roleText: long } }));
  const r = await read(page);
  const row = r.row!;
  expect([r.role!.text, r.role!.cut, r.role!.overflow]).toEqual([long, true, 'ellipsis']);
  expect(r.role!.box.width, 'some of it is still read').toBeGreaterThan(40);
  expect(row.handle!.cut).toBe(false);
  expect(row.icons!.overflowing, 'the icons fit').toBe(false);
  expect(row.icons!.nodes).toBe(4);
  for (const icon of row.icons!.items) { expect(icon.box.left).toBeGreaterThanOrEqual(r.role!.box.right); expect(icon.box.right).toBeLessThanOrEqual(row.box.right + 0.5); }
  expect(row.box.right, 'the row ends inside the page').toBeLessThanOrEqual(r.view.width - 15);
  expect(r.sideScroll).toBeLessThanOrEqual(0);
});

test("360: seven icons — the short line gives way first, then the icons overflow as an icon row does today", async ({ page }) => {
  await phone(page, 360);
  await openPublic(page, poster({ blocks: [icons(7), strip(), links(), dates()] }));
  const r = await read(page);
  const row = r.row!;
  expect(row.handle!.cut, 'the @handle is whole').toBe(false);
  expect(r.role === null || r.role.box.width < 30, 'the short line has given way').toBe(true);
  expect(row.icons!.overflowing, 'the icon row overflows').toBe(true);
  expect(row.icons!.nodes, "today's overflow: the strip is doubled to drift").toBe(14);
  expect(row.icons!.box.left).toBeGreaterThanOrEqual(row.handle!.box.right);
  expect(row.icons!.box.right).toBeLessThanOrEqual(row.box.right + 0.5);
  expect(r.sideScroll).toBeLessThanOrEqual(0);
});

test('the @handle switched off — the row starts with the short line; with nothing to say it is the icons alone', async ({ page }) => {
  await phone(page);
  await openPublic(page, poster({ options: { ...OPTIONS, showHandle: 'off' } }));
  let r = await read(page);
  expect(r.row!.order).toEqual(['role', 'icons']);
  expect(r.row!.handle).toBeNull();
  expect(Math.abs(r.role!.box.left - r.row!.box.left), 'the short line starts the row').toBeLessThan(1);
  await openPublic(page, poster({ options: { ...OPTIONS, showHandle: 'off', roleText: '' } }));
  r = await read(page);
  expect(r.row!.order).toEqual(['icons']);
});

test('the short line is drawn only when the line is on; icons under keep their own row', async ({ page }) => {
  await phone(page);
  // The words are saved, the line is off: nothing is drawn (and the icons are still beside).
  await openPublic(page, poster({ options: without('roleLine') }));
  let r = await read(page);
  expect(r.role).toBeNull();
  expect(r.row!.order).toEqual(['handle', 'icons']);
  // The line on, the icons where they are today: the row has no icons, and the icon row is its own.
  await openPublic(page, poster({ options: without('iconsPlacement') }));
  r = await read(page);
  expect(r.row!.order).toEqual(['handle', 'role']);
  expect(r.iconRows).toEqual([false]);
  // Neither: no row at all, the handle as today.
  await openPublic(page, poster({ options: without('roleLine', 'iconsPlacement') }));
  r = await read(page);
  expect(r.row).toBeNull();
  expect(r.plainHandle!.text).toBe('@username');
  expect(r.iconRows).toEqual([false]);
});

// ════════════════════════════════════════════════════════════════════════════
// PART 5 — long words still fit at 360
// ════════════════════════════════════════════════════════════════════════════

test('360: long words fit — a big title is drawn smaller until its longest word fits, on two lines at most', async ({ page }) => {
  await phone(page, 360);
  const pin = poster({ lang: 'es', blocks: [icons(4), strip(), links('Internacionalmente Link', 'Donaudampfschifffahrt Two'), dates({ display: 'ledger', heading: 'Presentaciones' })] });
  await openPublic(page, pin);
  const r = await read(page);
  const title = r.featured!.title!;
  expect([title.cut, title.lines <= 2], 'the featured title').toEqual([false, true]);
  expect(title.size, 'drawn smaller').toBeLessThan(39);
  expect(title.box.right).toBeLessThanOrEqual(r.featured!.box.right);
  const [long, short] = r.rows;
  expect([long.cut, long.lines <= 2, short.size], 'a row title').toEqual([false, true, 31]);
  expect(long.size).toBeLessThan(31);
  const d = r.dates!;
  expect([d.heading.text, d.heading.cut, d.heading.lines, d.headCut], 'the dates title, beside its count').toEqual(['Presentaciones', false, 1, false]);
  expect(d.heading.size).toBeLessThan(74);
  expect(d.heading.box.right).toBeLessThanOrEqual(d.count.box.left);
  expect(r.sideScroll).toBeLessThanOrEqual(0);
});

test('a strip lower down the page keeps its top rule', async ({ page }) => {
  await phone(page);
  await openPublic(page, poster({ blocks: [icons(4), links(), strip(), dates()] }));
  const r = await read(page);
  expect(r.strips.map((s) => [s.first, s.top > 0, s.bottom > 0])).toEqual([[false, true, true]]);
});

// ════════════════════════════════════════════════════════════════════════════
// PART 6 — all of it is Pro
// ════════════════════════════════════════════════════════════════════════════

for (const width of [390, 1440]) {
  test(`${width}: a Free page's visitor gets today's page — no tint, no row, no short line, no theme; nothing is written`, async ({ page }) => {
    if (width === 1440) await page.setViewportSize({ width, height: 900 }); else await phone(page);
    const visit = await openPublic(page, poster({ plan: 'free' }));
    const free = await read(page);
    expect([free.theme, free.tint, free.grey, free.row, free.role]).toEqual([null, [], [], null, null]);
    expect([free.name!.moved, free.name!.transform, free.name!.text]).toEqual([false, 'none', 'Your Name']);
    expect(free.name!.color).not.toBe(YELLOW);
    expect(free.plainHandle!.text).toBe('@username');
    expect(free.iconRows, 'the icon row of its own').toEqual([false]);
    expect([free.footer, free.oldFooter], "today's footer").toEqual([null, 1]);
    expect(free.strips, 'and the pieces fall back as they did').toEqual([]);
    expect(visit.blocked.filter((w) => !/rpc\//.test(w)), 'nothing saved is rewritten').toEqual([]);

    // The same page without the look (its one free choice, the alignment, kept): the same markup, photo box, header and footer.
    await openPublic(page, poster({ plan: 'free', theme: null, options: { nameAlign: 'left' } }));
    const bare = await read(page);
    expect(free.skeleton).toBe(bare.skeleton);
    expect(free.media).toEqual(bare.media);
  });
}

// ════════════════════════════════════════════════════════════════════════════
// PART 7 — the Dates list's count and its small label, on the page
// ════════════════════════════════════════════════════════════════════════════

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: one date left reads "${WORDS[lang].one}"; a small label takes the count's place`, async ({ page }) => {
    await phone(page);
    await openPublic(page, poster({ lang, blocks: [icons(4), dates({ display: 'ledger' }, PLACES.slice(0, 1))] }));
    expect((await read(page)).dates!.count.text).toBe(WORDS[lang].one);
    await openPublic(page, poster({ lang, blocks: [icons(4), dates({ display: 'ledger', label: '  This spring  ' })] }));
    const r = await read(page);
    expect([r.dates!.count.text, r.dates!.count.transform, r.dates!.headCut]).toEqual(['This spring', 'uppercase', false]);
    // A label is cut to twenty characters wherever it came from.
    await openPublic(page, poster({ lang, blocks: [icons(4), dates({ display: 'ledger', label: 'A label that is far too long to keep' })] }));
    expect((await read(page)).dates!.count.text).toBe('A label that is far');
  });
}

// ════════════════════════════════════════════════════════════════════════════
// The editor
// ════════════════════════════════════════════════════════════════════════════

/** What the canvas draws right now, visible or under the panel. */
const canvasNow = (page: Page) => page.evaluate(() => {
  const vis = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((n) => n.getBoundingClientRect().width > 0);
  return {
    theme: vis('[data-look-theme]')[0]?.getAttribute('data-look-theme') ?? null,
    tint: vis('[data-photo-tint]').length,
    role: vis('[data-name-card] [data-role-line]')[0]?.textContent ?? null,
    pageRole: vis('[data-name-scrim] [data-role-line]')[0]?.textContent ?? null,
    moved: vis('[data-name-moved]').length,
    nameCaps: vis('[data-name-moved]').map((n) => getComputedStyle(n).textTransform)[0] ?? null,
    rowIcons: vis('[data-row-icons]').length,
    iconRows: vis('[data-icon-row]').map((el) => !!el.closest('[data-row-icons]')),
    count: vis('[data-dates-count]')[0]?.textContent ?? null,
  };
});

/** Edit Profile → Name & Handle (it opens on the Name tab). */
async function openHub(page: Page) {
  await page.getByRole('button', { name: /^(Edit Profile|Editar perfil)$/ }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: /name & handle|nombre y usuario/i }).filter({ visible: true }).first().click();
  await expect(panel(page).getByTestId('hub-username')).toBeVisible({ timeout: 15_000 });
  await panelSettled(page);
}
const roleBox = (page: Page) => panel(page).getByTestId('hub-role-text');

const HUB = {
  en: { box: 'City or short line (optional)', save: 'Save', cancel: 'Cancel' },
  es: { box: 'Ciudad o frase corta (opcional)', save: 'Guardar', cancel: 'Cancelar' },
} as const;

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: the canvas shows the look; the Name tab's short-line box previews, saves trimmed, and an emptied one is removed`, async ({ page }) => {
    test.setTimeout(240_000);
    const L = HUB[lang];
    if (isMobile()) await phone(page);
    const canvas = await openCanvas(page, poster({ lang }));
    // 4.2 The canvas: the look, the short line after the handle on the name card, the icons card still its own.
    await expect.poll(() => canvasNow(page), { timeout: 20_000 }).toMatchObject({ theme: 'cartel', tint: 1, role: 'Your City', nameCaps: 'uppercase', rowIcons: 0 });
    expect((await canvasNow(page)).iconRows, 'the icons card').toEqual([false]);

    // 4.4 The box: under Username, its label, forty characters, inside the panel.
    await openHub(page);
    const p = panel(page);
    await expect(p.locator('label[for="hub-role-text"]')).toHaveText(L.box);
    await expect(roleBox(page)).toHaveValue('Your City');
    await expect(roleBox(page)).toHaveAttribute('maxlength', '40');
    const place = await p.evaluate((el) => {
      const top = (sel: string) => el.querySelector(sel)!.getBoundingClientRect();
      const box = top('[data-testid="hub-role-text"]'), user = top('[data-testid="hub-username"]'), side = el.getBoundingClientRect();
      return { under: box.top > user.bottom, inside: box.left >= side.left && box.right <= side.right + 0.5, wide: box.width > side.width * 0.7 };
    });
    expect(place, 'under Username, full width, inside the panel').toEqual({ under: true, inside: true, wide: true });

    // It previews as typed (drawn trimmed), and nothing is sent.
    await roleBox(page).fill('  Another Place  ');
    await expect.poll(async () => (await canvasNow(page)).role).toBe('Another Place');
    expect(canvas.pages, 'a draft sends nothing').toEqual([]);
    // Cancel: back to what is saved, still nothing sent.
    await p.getByRole('button', { name: L.cancel, exact: true }).click();
    await expect.poll(async () => (await canvasNow(page)).role).toBe('Your City');
    expect(canvas.pages).toEqual([]);

    // Save: one update, the words trimmed, beside everything else in the record.
    if (!(await roleBox(page).count())) await openHub(page);
    await roleBox(page).fill('  Another Place  ');
    await p.getByRole('button', { name: L.save, exact: true }).click();
    await expect.poll(() => canvas.pages.length).toBe(1);
    expect(canvas.pages[0].theme_json.look).toEqual({ v: 1, theme: 'cartel', options: { ...OPTIONS, roleText: 'Another Place' } });
    await hubSaved(page);
    await expect.poll(async () => (await canvasNow(page)).role).toBe('Another Place');

    // Emptied and saved: the key goes, the rest of the record stays; the row has no short line.
    if (!(await roleBox(page).count())) await openHub(page);
    await roleBox(page).fill('');
    await expect.poll(async () => (await canvasNow(page)).role).toBeNull();
    await p.getByRole('button', { name: L.save, exact: true }).click();
    await expect.poll(() => canvas.pages.length).toBe(2);
    expect(canvas.pages[1].theme_json.look).toEqual({ v: 1, theme: 'cartel', options: without('roleText') });
    // The line is still on, so the box is still offered.
    await hubSaved(page);
    expect((await canvasNow(page)).role).toBeNull();
    if (!(await roleBox(page).count())) await openHub(page);
    await expect(roleBox(page)).toHaveValue('');
  });
}

test('the Name tab offers no short-line box on a page whose look has no such line', async ({ page }) => {
  if (isMobile()) await phone(page);
  await openCanvas(page, poster({ theme: null, options: {} }));
  expect(await canvasNow(page)).toMatchObject({ theme: null, tint: 0, role: null });
  await openHub(page);
  await expect(roleBox(page)).toHaveCount(0);
});

test("a Free owner's canvas shows what visitors get: no tint, no theme, no short line, and no box for it", async ({ page }) => {
  if (isMobile()) await phone(page);
  await openCanvas(page, poster({ plan: 'free' }));
  await expect.poll(() => canvasNow(page), { timeout: 20_000 }).toMatchObject({ theme: null, tint: 0, role: null, moved: 0 });
  await openHub(page);
  await expect(roleBox(page)).toHaveCount(0);
});

test('the Visitor view draws the row as the page does: the icons in it, no icon row of its own', async ({ page }) => {
  test.skip(isMobile(), 'the Visitor view is the desktop stage (spec 107)');
  await page.setViewportSize({ width: 1440, height: 900 });
  await openCanvas(page, poster(), '?view=visitor');
  await expect.poll(() => canvasNow(page), { timeout: 20_000 }).toMatchObject({ theme: 'cartel', tint: 1, pageRole: 'Your City', rowIcons: 1, nameCaps: 'uppercase' });
  expect((await canvasNow(page)).iconRows).toEqual([true]);
});

// ── 7.3 The Dates list's Small label ────────────────────────────────────────
const EVENTS = {
  en: { block: 'Events', heading: 'Heading (optional)', small: 'Small label (optional)', save: 'Save', count: '4 dates', cards: 'Cards' },
  es: { block: 'Eventos', heading: 'Título (opcional)', small: 'Etiqueta pequeña (opcional)', save: 'Guardar', count: '4 fechas', cards: 'Tarjetas' },
} as const;
const labelField = (page: Page) => panel(page).locator('#events-label');
/** A block card's header arrow on the canvas: the last button after its title. */
async function openEvents(page: Page, title: string) {
  await shown(page, 'span').filter({ hasText: new RegExp(`^${title}$`) }).first().locator('xpath=following-sibling::button[last()]').click();
  await expect(panel(page).locator('#events-heading')).toBeVisible({ timeout: 15_000 });
  await panelSettled(page);
}

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: the events editor's Small label — after Heading, twenty characters, previews, saved beside the other keys, removed when emptied`, async ({ page }) => {
    test.setTimeout(240_000);
    const L = EVENTS[lang];
    if (isMobile()) await phone(page);
    const canvas = await openCanvas(page, poster({ lang, blocks: [icons(4), dates({ display: 'ledger', archiveCleanupDays: 60, other: 'keep' })] }));
    await expect.poll(async () => (await canvasNow(page)).count, { timeout: 20_000 }).toBe(L.count);
    const titles = () => canvas.writes.filter((w) => w.table === 'blocks' && w.method === 'PATCH').map((w) => JSON.parse(w.body.title));

    await openEvents(page, L.block);
    const p = panel(page);
    await expect(p.locator('label[for="events-heading"]')).toHaveText(L.heading);
    await expect(p.locator('label[for="events-label"]')).toHaveText(L.small);
    await expect(labelField(page)).toHaveValue('');
    await expect(labelField(page)).toHaveAttribute('maxlength', '20');
    const place = await p.evaluate((el) => {
      const r = (sel: string) => el.querySelector(sel)!.getBoundingClientRect();
      const label = r('#events-label'), heading = r('#events-heading'), side = el.getBoundingClientRect();
      return { after: label.top >= heading.bottom, sameWidth: Math.abs(label.width - heading.width) < 1, inside: label.left >= side.left && label.right <= side.right + 0.5 };
    });
    expect(place, 'the second box, after Heading, as wide, inside the panel').toEqual({ after: true, sameWidth: true, inside: true });

    await labelField(page).fill('A label that is far too long to keep');
    expect(await labelField(page).inputValue()).toHaveLength(20);
    await labelField(page).fill('  This spring ');
    await expect.poll(async () => (await canvasNow(page)).count, { message: 'the label takes the place of the count, before Save' }).toBe('This spring');
    expect(canvas.writes, 'a draft sends nothing').toEqual([]);

    await p.getByRole('button', { name: L.save, exact: true }).click();
    await expect.poll(() => titles().length).toBe(1);
    expect(titles()[0], 'merged: every other key stays').toEqual({ display: 'ledger', archiveCleanupDays: 60, other: 'keep', label: 'This spring' });
    await toastsGone(page);
    if (await panel(page).count()) await closePanel(page).catch(() => {});
    await expect.poll(async () => (await canvasNow(page)).count).toBe('This spring');

    // Reopened: the saved label; emptied and saved: the key goes and the count is back.
    await openEvents(page, L.block);
    await expect(labelField(page)).toHaveValue('This spring');
    await labelField(page).fill('');
    await expect.poll(async () => (await canvasNow(page)).count).toBe(L.count);
    await p.getByRole('button', { name: L.save, exact: true }).click();
    await expect.poll(() => titles().length).toBe(2);
    expect(titles()[1]).toEqual({ display: 'ledger', archiveCleanupDays: 60, other: 'keep' });
    await toastsGone(page);
    if (await panel(page).count()) await closePanel(page).catch(() => {});

    // Cards has no heading and no small label.
    await openEvents(page, L.block);
    await p.getByTestId('events-style-cards').click();
    await expect(labelField(page)).toHaveCount(0);
    await expect(p.locator('#events-heading')).toHaveCount(0);
  });
}
