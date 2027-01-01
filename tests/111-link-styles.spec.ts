// LINK.STYLE.1 — three more ways to draw a Featured Links block: Song rows
// (`index`), Wallet cards (`wallet`) and Grouped list (`grouped`), kept in the
// block title's `display`; the panel that picks one; and the link editor in each.
//
// FIXTURE MODEL (spec 110's). The battery account, read through patched rows: the
// page's theme, modes, blocks and items and the owner's plan are answered from the
// spec. No real write: saves to blocks and block_items are captured, applied to the
// spec's own rows (so the next read shows them, as a real save would) and answered
// here; every other mutation falls to the deny fixture (public pages abort them).
//
// Geometry is read in ONE evaluate per page: public blocks spring in.

import { test, expect, type Page, type Route, type Locator } from './fixtures';
import { TEST_HANDLE } from './helpers/auth';

type Row = Record<string, any>;
type Style = 'index' | 'wallet' | 'grouped';
const STYLES: Style[] = ['index', 'wallet', 'grouped'];
interface FixtureBlock { type: string; title?: unknown; items?: Row[] }
interface Pin {
  blocks: FixtureBlock[];
  plan?: 'pro' | 'free' | 'loading';
  bg?: string;
  text?: string;
  fill?: string;
  font?: string;
  style?: 'hero' | 'full_bleed';
  lang?: 'en' | 'es';
  /** Page 2's own links block. */
  page2?: FixtureBlock;
}

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const FIXTURE = 'https://fixture.titilinks.test';
const PICTURE = `${FIXTURE}/links/picture.svg`;
const MODE = '00000000-0000-4000-8000-0000000000a1';
const MODE_2 = '00000000-0000-4000-8000-0000000000a2';
const LINKS_BLOCK = '00000000-0000-4000-8000-000000000100';
const LINKS_BLOCK_2 = '00000000-0000-4000-8000-000000008000';
const STAMP = { created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const linkId = (n: number) => uuid(100 + n);
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const GOLD = 'rgb(201, 165, 92)', WHITE = 'rgb(255, 255, 255)', DARK = 'rgb(14, 12, 9)', BLACK = 'rgb(0, 0, 0)';

const three = (): Row[] => [
  { label: 'My Website', subtitle: 'Check out my website', badge: 'Visit', url: `${FIXTURE}/one` },
  { label: 'Latest Blog Post', subtitle: 'Read my latest content', badge: 'New', url: `${FIXTURE}/two` },
  { label: 'Work With Me', badge: 'Open', url: `${FIXTURE}/three` },
];
const links = (display: Style | null, items: Row[] = three(), more: Row = {}): FixtureBlock[] => [
  { type: 'links', title: display || Object.keys(more).length ? { ...more, ...(display ? { display } : {}) } : null, items },
];

function pinTheme(raw: unknown, pin: Pin) {
  const t = clone(raw && typeof raw === 'object' ? raw : {}) as Row;
  t.background = { ...(t.background || {}), type: 'solid', solid_color: pin.bg ?? '#0e0c09', gradient_css: '', image_url: '' };
  t.buttons = { shape: 'rounded', fill_color: pin.fill ?? '#C9A55C', text_color: '#0e0c09', border_enabled: true, border_color: '#C9A55C', shadow_enabled: true, density: 'normal' };
  t.typography = { font: pin.font ?? 'inter', text_color: pin.text ?? '#ffffff', ...(pin.font ? { font_everywhere: true } : {}) };
  t.auto_contrast = false;
  t.pageStyle = pin.style ?? 'hero';
  t.pages = { enabled: !!pin.page2, page1: { style: pin.style ?? 'hero', label: 'First' }, ...(pin.page2 ? { page2: { style: 'hero', label: 'Second' } } : {}) };
  t.heroConfig = { fit: 'fill', posY: 25 };
  delete t.look;
  return t;
}
async function rewriteRows(route: Route, fn: (row: Row) => Row) {
  const res = await route.fetch();
  const body = await res.json();
  const one = (r: any) => (r && typeof r === 'object' && 'theme_json' in r ? fn(r) : r);
  await route.fulfill({ response: res, body: JSON.stringify(Array.isArray(body) ? body.map(one) : one(body)) });
}

interface World { blocks: Row[]; items: Row[]; refuse?: (row: Row) => boolean; writes: Array<{ method: string; table: string; id: string | null; body: any }> }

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
  if (pin.page2) {
    world.blocks.push({ id: LINKS_BLOCK_2, mode_id: MODE_2, type: 'links', is_enabled: true, order_index: 0, ...STAMP, title: JSON.stringify(pin.page2.title) });
    world.items.push(...(pin.page2.items ?? []).map((item, k) => ({ ...clone(world.items[0]), subtitle: null, badge: null, style_json: null, ...item, id: uuid(8001 + k), block_id: LINKS_BLOCK_2, order_index: k })));
  }
  await page.route(`${FIXTURE}/**`, (route) => route.fulfill(route.request().resourceType() === 'document'
    ? { contentType: 'text/html', body: '<title>destination</title>' }
    : { contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' },
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><rect width="900" height="900" fill="#1c2c48"/></svg>' }));
  await page.route((u) => u.pathname === '/rest/v1/modes', (route) => (route.request().method() === 'GET'
    ? route.fulfill({ json: [['page1', MODE], ...(pin.page2 ? [['page2', MODE_2]] : [])].map(([type, id]) => ({ id, page_id: MODE, type, sticky_cta_enabled: false, ...STAMP })) })
    : route.fulfill({ status: 204, body: '' })));
  for (const table of ['blocks', 'block_items'] as const) {
    await page.route((u) => u.pathname === `/rest/v1/${table}`, (route) => {
      const req = route.request();
      const rows = table === 'blocks' ? world.blocks : world.items;
      const query = new URL(req.url()).searchParams;
      const wants = (row: Row) => ['id', 'type', 'block_id', 'mode_id'].every((key) => !query.get(key) || query.get(key)!.includes(String(row[key])));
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
        touched = [body].flat().filter((row: Row) => !world.refuse?.(row)).map((row: Row, i: number) => ({ id: uuid(9000 + rows.length + i), ...STAMP, ...row }));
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
const setLang = async (page: Page, lang?: string) => {
  if (lang) await page.addInitScript((l) => localStorage.setItem('titilinks-language', l), lang);
};

interface Visit { world: World; clicks: Row[] }
/** The public page, read pinned. Clicks (track_event bodies) are collected. */
async function openPublic(page: Page, pin: Pin): Promise<Visit> {
  const clicks: Row[] = [];
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await setLang(page, pin.lang);
  await page.route('**/*.supabase.co/**', async (route) => {
    const req = route.request();
    if (!MUTATING.has(req.method()) || req.url().includes('/rest/v1/rpc/get_public_')) return route.fallback();
    return route.abort('blockedbyclient');
  });
  await page.route('**/rest/v1/rpc/track_event*', (route) => {
    const body = route.request().postDataJSON();
    if (JSON.stringify(body).includes('click')) clicks.push(body);
    return route.fulfill({ status: 204, body: '' });
  });
  const plan = pin.plan === 'free' ? 'free' : 'pro';
  await page.route('**/rest/v1/rpc/get_public_page_branding*', (route) => route.fulfill({ json: [{ plan, show_badge: true, referral_code: null }] }));
  await page.route('**/rest/v1/rpc/get_public_page_plan*', (route) => route.fulfill({ json: plan }));
  await page.route('**/rest/v1/pages_public*', async (route) => {
    if (route.request().method() !== 'GET' || !route.request().url().includes('handle=eq.')) return route.fallback();
    return rewriteRows(route, (row) => ({ ...row, display_name: 'Your Name', theme_json: pinTheme(row.theme_json, pin) }));
  });
  const world = await serve(page, pin);
  await page.goto(`/${TEST_HANDLE}`);
  await expect(page.locator('[data-name-scrim] h1').first()).toBeVisible({ timeout: 30_000 });
  await settled(page);
  return { world, clicks };
}

interface Canvas extends World { pages: any[]; snapshots: Row[]; reorders: any[]; other: string[]; releasePlan: () => void }
async function openCanvas(page: Page, pin: Pin): Promise<Canvas> {
  const pages: any[] = [], snapshots: Row[] = [], reorders: any[] = [], other: string[] = [];
  let theme: any;
  let releasePlan: () => void = () => {};
  const planHeld = new Promise<void>((resolve) => { releasePlan = resolve; });
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await setLang(page, pin.lang);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/*.supabase.co/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (MUTATING.has(req.method()) && !/auth\/v1\/token|rpc\/(track_event|get_public_)/.test(path)) other.push(`${req.method()} ${path}`);
    return route.fallback();
  });
  await page.route('**/rest/v1/rpc/set_my_language*', (route) => route.fulfill({ status: 204, body: '' }));
  await page.route('**/functions/v1/unfurl*', (route) => route.fulfill({ json: { title: 'Pulled title', image: PICTURE } }));
  await page.route('**/rest/v1/rpc/reorder_block_items*', (route) => {
    reorders.push(route.request().postDataJSON());
    return route.fulfill({ status: 204, body: '' });
  });
  await page.route('**/rest/v1/profile_snapshots*', (route) => {
    const req = route.request();
    const single = /pgrst\.object/.test(req.headers().accept ?? '');
    if (req.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '*/0' }, body: '' });
    if (req.method() === 'POST') {
      const row = { id: uuid(7000 + snapshots.length), created_at: new Date().toISOString(), ...[req.postDataJSON()].flat()[0] };
      snapshots.unshift(row);
      return route.fulfill({ status: 201, json: single ? row : [row] });
    }
    if (req.method() !== 'GET') return route.fulfill({ status: 204, body: '' });
    const want = new URL(req.url()).searchParams.get('id');
    const found = want ? snapshots.filter((s) => want.includes(s.id)) : snapshots;
    return route.fulfill({ json: single ? found[0] : found });
  });
  await page.route('**/rest/v1/profiles*', async (route) => {
    const req = route.request();
    if (req.method() !== 'GET' || !/select=plan(\b|&|$)/.test(req.url())) return route.fallback();
    if (pin.plan === 'loading') await planHeld;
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
      return { ...row, ...('display_name' in row ? { display_name: 'Your Name' } : {}), theme_json: theme };
    });
  });
  const world = await serve(page, pin);
  await page.goto('/dashboard/editor');
  await expect(page.locator('input[placeholder^="@"]').filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle', { timeout: pin.plan === 'loading' ? 4_000 : 20_000 }).catch(() => {});
  await settled(page);
  return Object.assign(world, { pages, snapshots, reorders, other, releasePlan });
}

// ── Locators ────────────────────────────────────────────────────────────────
const shown = (page: Page, css: string) => page.locator(css).filter({ visible: true });
/** The block on the page or canvas — never the link editor's own preview. */
const drawn = (page: Page, style: Style) => shown(page, `[data-link-style="${style}"]:not([data-testid="link-style-preview"] *)`);
const titles = (scope: Locator) => scope.locator('[data-link-title]');
const panel = (page: Page) => page.locator('.fixed.top-16');
const stylePanel = (page: Page) => panel(page).getByTestId('link-style-panel');
const tile = (page: Page, style: Style | 'buttons' | 'credits') => panel(page).getByTestId(`link-style-${style}`);
const saveStyle = (page: Page, name = 'Save') => stylePanel(page).getByRole('button', { name, exact: true });
const preview = (page: Page) => panel(page).getByTestId('link-style-preview');
/** A toast sits over the panel's footer and stays while the pointer is on it. */
const toastsGone = async (page: Page) => { await page.mouse.move(2, 2); await expect(toast(page)).toHaveCount(0, { timeout: 15_000 }); };
const saveLink = (page: Page) => panel(page).getByTestId('link-detail-save');
const field = (page: Page, label: string) => panel(page).locator('label').filter({ hasText: new RegExp(`^${label}$`) }).locator('xpath=following-sibling::*[1]//input');
const toast = (page: Page) => page.locator('[data-sonner-toast]');
/** The links block's header arrow: the last button after its title. */
const arrow = (page: Page, title = 'Featured Links') =>
  shown(page, 'span').filter({ hasText: new RegExp(`^${title}$`) }).first().locator('xpath=following-sibling::button[last()]');
async function openStylePanel(page: Page, title?: string) {
  await arrow(page, title).click();
  await expect(stylePanel(page)).toBeVisible();
  await expect.poll(() => panel(page).evaluate((el) => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
}
async function openLink(page: Page, style: Style, index: number) {
  await titles(drawn(page, style)).nth(index).click();
  await expect(saveLink(page)).toBeVisible();
  await expect.poll(() => panel(page).evaluate((el) => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
}
/** On a phone the panel covers the canvas: close it to reach the canvas again. */
const closePanel = async (page: Page) => {
  await panel(page).locator(':scope > div').first().getByRole('button').last().click();
  await expect(panel(page)).toHaveCount(0);
};
/** The canvas under the panel, visible or not: what it draws right now. */
const canvasStyle = (page: Page) => page.evaluate(() => {
  const el = [...document.querySelectorAll('[data-link-style]')].find((e) => !e.closest('[data-testid="link-style-preview"]') && e.getBoundingClientRect().width > 0);
  return el ? el.getAttribute('data-link-style') : 'buttons';
});
const css = (loc: Locator, prop: string) => loc.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);

// Most tests load the page or the editor several times.
test.describe.configure({ timeout: 90_000 });
test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); });

// ── 1. On the page ──────────────────────────────────────────────────────────

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: each style draws every link's words, in order, on a dark and on a light page`, async ({ page }) => {
    test.setTimeout(120_000);
    const L = lang === 'en'
      ? { titles: ['My Website', 'Latest Blog Post', 'Work With Me'], labels: ['Visit', 'New', '18+ · Open'], open: 'Open link' }
      : { titles: ['Mi sitio web', 'Última entrada del blog', 'Trabaja conmigo'], labels: ['Visitar', 'Nuevo', '18+ · Abierto'], open: 'Abrir enlace' };
    for (const [bg, text, ink] of [['#0e0c09', '#ffffff', WHITE], ['#ffffff', '#0e0c09', DARK]] as const) {
      for (const style of STYLES) {
        const items = three();
        items[2].is_adult = true;
        await openPublic(page, { blocks: links(style, items), bg, text, lang });
        const block = drawn(page, style);
        await expect(block).toHaveCount(1);
        const got = await titles(block).allTextContents();
        expect(got, `${style}: the titles, as the page translates them`).toHaveLength(3);
        if (lang === 'en') expect(got).toEqual(L.titles);
        else expect(got[0], 'a default name follows the language').not.toBe('My Website');
        const labels = await block.locator('[data-link-label]').allTextContents();
        expect(labels[2]).toMatch(lang === 'en' ? /^18\+ · / : /^\+18 · /);
        if (lang === 'en') expect(labels).toEqual(L.labels);
        if (style === 'index') {
          expect(await block.locator('[data-link-number]').allTextContents()).toEqual(['01', '02', '03']);
          // Gold reads on the dark page; on white it is under 3:1, so the text colour stands in.
          const accent = bg === '#ffffff' ? ink : GOLD;
          expect(await css(block, 'border-top-color')).toBe(accent);
          expect(await css(block.locator('[data-link-number]').first(), 'color')).toBe(accent);
          expect(await css(block.locator('[data-link-label]').first(), 'color')).toBe(accent);
          expect(await css(block, 'background-color'), 'no surface').toBe('rgba(0, 0, 0, 0)');
        }
        if (style === 'wallet') {
          await expect(block.getByRole('link', { name: L.open })).toHaveCount(1);
          expect(await css(block.locator('[data-wallet-card]').first(), 'background-color')).toBe(GOLD);
          expect(await css(titles(block).first(), 'color'), 'dark text on gold').toBe(DARK);
          const open = block.getByRole('link', { name: L.open });
          expect([await css(open, 'background-color'), await css(open, 'color')], 'the button is the inverse').toEqual([DARK, GOLD]);
        } else expect(await css(titles(block).first(), 'color')).toBe(ink);
      }
    }
  });
}

test('a page without a style, or with one that is not built, is drawn exactly as before', async ({ page }) => {
  const items = three().map((item, i) => ({ ...item, size: ['big', 'medium', 'button'][i], image_url: i ? null : PICTURE }));
  const html = async (title: unknown, plan: 'pro' | 'free' = 'pro') => {
    await openPublic(page, { blocks: [{ type: 'links', title, items }], plan });
    await expect(page.locator('.lb-velvet')).toHaveCount(3);
    await expect(page.locator('[data-link-style]')).toHaveCount(0);
    return page.locator('.lb-velvet').evaluateAll((els) => els.map((e) => e.outerHTML).join('\n'));
  };
  const today = await html(null);
  for (const display of ['buttons', 'tiles', 'Menu', 'nonsense']) expect(await html({ display }), display).toBe(today);
  const free = await html(null, 'free');
  for (const display of [...STYLES, 'credits']) expect(await html({ display }, 'free'), `Free visitors get buttons, not ${display}`).toBe(free);
});

test('a style ignores size, pairs, cover pictures, Show title, shape and animation', async ({ page }) => {
  const items = [
    { label: 'Large card', size: 'big', image_url: PICTURE, style_json: { hide_title: true, animation: 'pulse' } },
    { label: 'Small one', size: 'small', image_url: PICTURE }, { label: 'Small two', size: 'small' },
    { label: 'Button', size: 'button', style_json: { border_width: 3, border_color: '#ff0000' } },
  ];
  for (const style of STYLES) {
    await openPublic(page, { blocks: links(style, items) });
    const block = drawn(page, style);
    expect(await titles(block).allTextContents()).toEqual(items.map((i) => i.label));
    await expect(page.locator('.lb-velvet')).toHaveCount(0);
    const rects = await titles(block).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y }; }));
    expect(new Set(rects.map((r) => Math.round(r.x))).size, 'one column').toBe(1);
    expect([...rects].sort((a, b) => a.y - b.y)).toEqual(rects);
    // Only the list shows a picture, as its 32px tile.
    const images = await block.locator('img').evaluateAll((els) => els.map((e) => (e as HTMLElement).offsetWidth));
    expect(images).toEqual(style === 'grouped' ? [32, 32] : []);
    expect(await block.evaluate((el) => [...el.querySelectorAll('*')].filter((e) => getComputedStyle(e).animationName !== 'none').length)).toBe(0);
  }
});

for (const width of [360, 390]) {
  test(`${width} wide: 1, 3 and 12 links with long words never push past the edge, and titles stop at two lines`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 844 });
    const long = 'The complete guide to planning a very long trip across several countries on a small budget';
    const many = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({
      label: i % 3 === 1 ? 'Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen' : i % 3 === 0 ? long : 'Short', url: `${FIXTURE}/${i}`,
      badge: i % 2 ? 'New' : 'A label that is as long', subtitle: long, is_adult: i === 0,
      style_json: { fields: [{ label: 'Twenty characters ok', value: 'Twenty four characters!!' }, { label: 'Twenty characters ok', value: 'Twenty four characters!!' }, { label: 'Price', value: '$49' }] },
    }));
    for (const style of STYLES) for (const n of [1, 3, 12]) {
      await openPublic(page, { blocks: links(style, many(n)) });
      await expect(titles(drawn(page, style))).toHaveCount(n);
      const m = await drawn(page, style).evaluate((root) => {
        const box = root.getBoundingClientRect();
        const out = [...root.querySelectorAll('*')].filter((e) => {
          if (e.closest('.wallet-body:not([data-open="true"])')) return false;
          const r = e.getBoundingClientRect();
          return r.width > 0 && (r.left < box.left - 0.6 || r.right > box.right + 0.6);
        }).length;
        const lines = [...root.querySelectorAll('[data-link-title]')].map((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)));
        const titleWidths = [...root.querySelectorAll('[data-link-title]')].map((e) => e.getBoundingClientRect().width);
        const labels = [...root.querySelectorAll('[data-link-label]')].map((e) => Math.round(e.getBoundingClientRect().height));
        return { out, lines, narrowest: Math.min(...titleWidths), tallest: Math.max(...labels), page: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      expect(m.page, `${style} × ${n}: no sideways scroll`).toBeLessThanOrEqual(0);
      expect(m.out, `${style} × ${n}: nothing outside the block`).toBe(0);
      expect(Math.max(...m.lines), `${style} × ${n}: two lines at most`).toBe(2);
      expect(m.narrowest, 'the label leaves the title room').toBeGreaterThan(90);
      expect(m.tallest, 'a label stays on one line').toBeLessThanOrEqual(24);
      if (style === 'index' && n === 12) expect((await drawn(page, style).locator('[data-link-number]').allTextContents()).slice(-2)).toEqual(['11', '12']);
    }
  });
}

test('colours: a link\'s own title colour wins, a photo page is white, and a wallet card takes its own fill', async ({ page }) => {
  const items = three();
  items[0].title_color = '#ff8800';
  for (const style of STYLES) {
    await openPublic(page, { blocks: links(style, items) });
    expect(await css(titles(drawn(page, style)).first(), 'color'), style).toBe('rgb(255, 136, 0)');
  }
  for (const style of ['index', 'grouped'] as const) {
    await openPublic(page, { blocks: links(style), style: 'full_bleed', text: '#0e0c09' });
    expect(await css(titles(drawn(page, style)).first(), 'color'), `${style} over a photo`).toBe(WHITE);
  }
  expect(await css(drawn(page, 'grouped'), 'backdrop-filter'), 'the list is glass over a photo').toContain('blur');

  const own = [{ ...three()[0], bg_color: '#D7FF3E' }, { ...three()[1], bg_color: '#2457F5' }, { ...three()[2], style_json: { bg_gradient: { from: '#101010', to: '#303030' } } }];
  await openPublic(page, { blocks: links('wallet', own) });
  const cards = drawn(page, 'wallet').locator('[data-wallet-card]');
  expect(await cards.evaluateAll((els) => els.map((e) => getComputedStyle(e).color))).toEqual([DARK, WHITE, WHITE]);
  expect(await css(cards.nth(1), 'background-color')).toBe('rgb(36, 87, 245)');
  expect(await css(cards.nth(2), 'background-image')).toContain('linear-gradient');
  // Two cards of one colour still have an edge between them.
  expect(await css(cards.nth(1), 'box-shadow')).not.toBe('none');
});

test('the page font reaches every style, and a one-weight font is never faked bold', async ({ page }) => {
  for (const style of STYLES) {
    await openPublic(page, { blocks: links(style), font: 'bebas', bg: '#ffd60a', text: '#000000' });
    const title = titles(drawn(page, style)).first();
    expect((await css(title, 'font-family')).replace(/["']/g, ''), style).toMatch(/^Bebas Neue/);
    if (await page.evaluate(() => CSS.supports('font-synthesis-weight', 'none'))) expect(await css(title, 'font-synthesis-weight')).toBe('none');
    if (style !== 'wallet') expect(await css(title, 'color')).toBe(BLACK);
    await openPublic(page, { blocks: links(style) });
    expect((await css(titles(drawn(page, style)).first(), 'font-family')).replace(/["']/g, ''), 'without one: the link cards\' own font').toMatch(/^DM Sans/);
  }
});

test('Grouped list: a tile per link, hairlines that start at the title, none under the last row', async ({ page }) => {
  const items = [
    { label: 'TikTok', url: 'https://www.tiktok.com/@username' },
    { label: 'Picture', image_url: PICTURE, url: `${FIXTURE}/p` },
    { label: 'Picture, own icon', image_url: PICTURE, url: `${FIXTURE}/q`, style_json: { icon_source: 'platform' } },
    { label: 'No icon', url: `${FIXTURE}/r`, style_json: { icon_source: 'none' } },
  ];
  await openPublic(page, { blocks: links('grouped', items), bg: '#ffffff', text: '#0e0c09' });
  const rows = await drawn(page, 'grouped').locator('a').evaluateAll((els) => (els as HTMLElement[]).map((a) => {
    const line = a.querySelector('[data-link-title]')!.parentElement!.parentElement!;
    const icon = a.querySelector('[data-link-icon]');
    const scale = a.getBoundingClientRect().width / a.offsetWidth; // the wide stage scales the phone
    return {
      line: getComputedStyle(line).borderBottomWidth, inset: Math.round((line.getBoundingClientRect().left - a.getBoundingClientRect().left) / scale),
      titleAt: Math.round(a.querySelector('[data-link-title]')!.getBoundingClientRect().left - line.getBoundingClientRect().left),
      icon: icon ? (icon.querySelector('img') ? 'picture' : 'glyph') : 'none', height: Math.round(a.getBoundingClientRect().height),
    };
  }));
  expect(rows.map((r) => r.icon)).toEqual(['glyph', 'picture', 'glyph', 'none']);
  expect(rows.map((r) => parseFloat(r.line) > 0)).toEqual([true, true, true, false]);
  expect(rows.every((r) => r.titleAt === 0), 'the hairline starts where the title does').toBe(true);
  expect(rows.slice(0, 3).every((r) => r.inset === 56)).toBe(true);
  // A white TikTok mark on a white page would not show.
  const tint = await drawn(page, 'grouped').locator('[data-link-icon] svg').first().evaluate((el) => `${getComputedStyle(el).color} ${getComputedStyle(el).fill} ${el.outerHTML}`);
  expect(tint).toMatch(/#000000|rgb\(0, 0, 0\)/);
});

test('an 18+ link asks first in every style, and has no address to leave by', async ({ page }) => {
  for (const style of STYLES) {
    await openPublic(page, { blocks: links(style, [{ ...three()[0], is_adult: true }]) });
    const link = style === 'wallet' ? drawn(page, style).getByRole('link', { name: 'Open link' }) : drawn(page, style).getByRole('link');
    await expect(link).toHaveCount(1);
    expect(await link.getAttribute('href')).toBeNull();
    await link.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog').or(page.getByRole('alertdialog')).first(), style).toBeVisible();
  }
});

// ── 2. The wallet ───────────────────────────────────────────────────────────

const states = (page: Page) => drawn(page, 'wallet').locator('[data-wallet-card]').evaluateAll((els) => els.map((e) => e.getAttribute('data-wallet-card')));

test('Wallet: one card is open; tapping another opens it, is no visit and no click; only the button counts', async ({ page, context }) => {
  const items = three();
  items[1].style_json = { fields: [{ label: 'Starts', value: 'March 3' }, { label: 'Length', value: '21 days' }, { label: 'Price', value: '$49' }] };
  const { clicks } = await openPublic(page, { blocks: links('wallet', items) });
  // The destination opens in a tab of its own, which page routes don't reach.
  await context.route(`${FIXTURE}/**`, (route) => route.fulfill({ contentType: 'text/html', body: '<title>destination</title>' }));
  const url = page.url();
  const heads = drawn(page, 'wallet').getByRole('button');
  expect(await states(page)).toEqual(['open', 'closed', 'closed']);
  await heads.nth(0).click();
  expect(await states(page), 'the open card stays open').toEqual(['open', 'closed', 'closed']);
  await heads.nth(1).click();
  await expect.poll(() => states(page)).toEqual(['closed', 'open', 'closed']);
  await expect(drawn(page, 'wallet').locator('[data-wallet-card="open"] [data-wallet-headline]')).toHaveText('Read my latest content');
  await expect(drawn(page, 'wallet').locator('[data-wallet-card="open"] [data-wallet-fields]')).toContainText('21 days');
  await page.waitForTimeout(400);
  expect(context.pages(), 'nothing opened').toHaveLength(1);
  expect(page.url()).toBe(url);
  expect(clicks, 'opening a card is not a click').toHaveLength(0);

  const tab = context.waitForEvent('page');
  await drawn(page, 'wallet').getByRole('link', { name: 'Open link' }).click();
  expect((await tab).url()).toBe(`${FIXTURE}/two`);
  await expect.poll(() => clicks.length, 'the button is one click').toBe(1);
  expect(JSON.stringify(clicks[0])).toContain(linkId(2));
  await page.waitForTimeout(300);
  expect(clicks).toHaveLength(1);
});

test('Wallet: a part with nothing in it takes no space', async ({ page }) => {
  const heights: number[] = [];
  const variants: Row[] = [
    { label: 'Card', url: `${FIXTURE}/a` },
    { label: 'Card', url: `${FIXTURE}/a`, subtitle: 'A headline' },
    { label: 'Card', url: `${FIXTURE}/a`, subtitle: 'A headline', style_json: { fields: [{ label: '', value: '' }] } },
    { label: 'Card', url: `${FIXTURE}/a`, subtitle: 'A headline', style_json: { fields: [{ label: 'Price', value: '$49' }] } },
  ];
  for (const item of variants) {
    await openPublic(page, { blocks: links('wallet', [item]) });
    heights.push(await drawn(page, 'wallet').evaluate((el) => Math.round((el as HTMLElement).offsetHeight)));
  }
  expect(heights[1]).toBeGreaterThan(heights[0]);
  expect(heights[2], 'empty details add nothing').toBe(heights[1]);
  expect(heights[3]).toBeGreaterThan(heights[2]);
});

test('Wallet: by keyboard, closed cards keep their button out of reach; with reduced motion nothing animates', async ({ page, browserName }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPublic(page, { blocks: links('wallet') });
  const heads = drawn(page, 'wallet').getByRole('button');
  const reach = () => drawn(page, 'wallet').evaluate((root) => [...root.querySelectorAll<HTMLElement>('a, button')]
    .filter((e) => e.checkVisibility ? e.checkVisibility({ checkVisibilityCSS: true } as any) : getComputedStyle(e).visibility !== 'hidden')
    .map((e) => (e.matches('a') ? 'link' : e.getAttribute('aria-expanded'))));
  expect(await reach()).toEqual(['true', 'link', 'false', 'false']);
  for (const head of await heads.all()) {
    const id = await head.getAttribute('aria-controls');
    expect(await page.evaluate((i) => !!document.getElementById(i!), id), 'aria-controls names the body').toBe(true);
  }
  expect((await css(drawn(page, 'wallet').locator('.wallet-body').first(), 'transition-duration')).split(',').every((d) => parseFloat(d) === 0)).toBe(true);
  await heads.nth(1).focus();
  await page.keyboard.press('Enter');
  expect(await reach(), 'open at once').toEqual(['false', 'true', 'link', 'false']);
  await heads.nth(2).focus();
  await page.keyboard.press('Space');
  expect(await reach()).toEqual(['false', 'false', 'true', 'link']);
  if (browserName === 'chromium') {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Open link');
    await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-expanded')), 'straight to the card above').toBe('false');
  }
});

test('Wallet: the tapped card stays under the finger when the card above it closes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await openPublic(page, { blocks: links('wallet', [...three(), ...three(), ...three()]) });
  const heads = drawn(page, 'wallet').getByRole('button');
  expect(parseFloat(await css(drawn(page, 'wallet').locator('.wallet-body').first(), 'transition-duration')), 'it does animate').toBeCloseTo(0.25, 2);
  const top = (i: number) => heads.nth(i).evaluate((el) => el.getBoundingClientRect().top);
  await heads.nth(3).evaluate((el) => {
    let up = el.parentElement;
    while (up && !(/auto|scroll/.test(getComputedStyle(up).overflowY) && up.scrollHeight > up.clientHeight)) up = up.parentElement;
    (up ?? document.scrollingElement!).scrollBy(0, el.getBoundingClientRect().top - 300);
  });
  await page.waitForTimeout(400);
  const before = await top(3);
  await heads.nth(3).click();
  await page.waitForTimeout(600);
  expect((await states(page))[3]).toBe('open');
  expect(Math.abs((await top(3)) - before)).toBeLessThanOrEqual(1.5);
});

// ── 3. Picking a style ──────────────────────────────────────────────────────

const PANEL = {
  en: { block: 'Featured Links', style: 'Style', names: ['Cards & buttons', 'Numbered list', 'Wallet cards', 'Grouped list', 'Credits'], cancel: 'Cancel', save: 'Save', upsell: 'More link styles with Pro' },
  es: { block: 'Enlaces destacados', style: 'Estilo', names: ['Tarjetas y botones', 'Lista numerada', 'Tarjetas Wallet', 'Lista agrupada', 'Créditos'], cancel: 'Cancelar', save: 'Guardar', upsell: 'Más estilos de enlaces con Pro' },
} as const;

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: the arrow opens the style panel; a pick shows at once and nothing is saved until Save`, async ({ page }) => {
      const T = PANEL[lang];
    const canvas = await openCanvas(page, { blocks: links(null, three(), { style: { size: 'medium' }, heading: 'keep' }), lang });
    await openStylePanel(page, T.block);
    await expect(stylePanel(page).getByText(T.style, { exact: true })).toBeVisible();
    for (const [i, style] of (['buttons', ...STYLES] as const).entries()) await expect(tile(page, style)).toHaveText(new RegExp(`${T.names[i].replace(/[&]/g, '\\$&')}$`));
    // CREDITS.LOOK.1 — Credits is the fifth choice (spec 117 draws it and saves it).
    await expect(tile(page, 'credits')).toHaveText(new RegExp(`${T.names[4]}$`));
    // STOREFRONT.LOOK.1 — Menu lines is the sixth (spec 119 draws it and saves it).
    await expect(stylePanel(page).locator('[data-testid^="link-style-"][aria-pressed]')).toHaveCount(6);
    await expect(tile(page, 'buttons')).toHaveAttribute('aria-pressed', 'true');
    await expect(panel(page).getByTestId('link-style-lock')).toHaveCount(0);
    await expect(saveStyle(page, T.save)).toBeDisabled();
    const over = await stylePanel(page).evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(over, 'fits the panel').toBeLessThanOrEqual(0);

    for (const style of STYLES) {
      await tile(page, style).click();
      await expect(tile(page, style)).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => canvasStyle(page)).toBe(style);
    }
    await expect(saveStyle(page, T.save)).toBeEnabled();
    await saveStyle(page, T.cancel).click();
    await expect.poll(() => canvasStyle(page)).toBe('buttons');
    await expect(saveStyle(page, T.save)).toBeDisabled();
    // Back, then the X: both drop the pick.
    await tile(page, 'wallet').click();
    await panel(page).locator(':scope > div').first().getByRole('button').first().click();
    await expect.poll(() => canvasStyle(page)).toBe('buttons');
    await closePanel(page);
    expect(canvas.writes).toEqual([]);

    // Save: one update, to this block, with only `display` added. Another key that
    // changed on the server meanwhile is kept.
    await openStylePanel(page, T.block);
    await tile(page, 'index').click();
    canvas.blocks[0].title = JSON.stringify({ style: { size: 'small' }, heading: 'keep', later: 1 });
    await saveStyle(page, T.save).click();
    await expect.poll(() => canvas.writes.length).toBe(1);
    expect(canvas.writes[0]).toMatchObject({ method: 'PATCH', table: 'blocks', id: LINKS_BLOCK });
    expect(Object.keys(canvas.writes[0].body)).toEqual(['title']);
    expect(JSON.parse(canvas.writes[0].body.title)).toEqual({ style: { size: 'small' }, heading: 'keep', later: 1, display: 'index' });
    await expect(saveStyle(page, T.save)).toBeDisabled();
    await expect.poll(() => canvasStyle(page)).toBe('index');

    // Back to Cards & buttons removes the key.
    await tile(page, 'buttons').click();
    await toastsGone(page);
    await saveStyle(page, T.save).click();
    await expect.poll(() => canvas.writes.length).toBe(2);
    expect(JSON.parse(canvas.writes[1].body.title)).toEqual({ style: { size: 'small' }, heading: 'keep', later: 1 });
    expect(canvas.other.filter((o) => !/\/rest\/v1\/(blocks|rpc\/set_my_language)$/.test(o))).toEqual([]);
  });
}

test('page 2 has a links block of its own: its style is its own, and saving it leaves page 1 alone', async ({ page }) => {
  const pin: Pin = { blocks: links('wallet'), page2: { type: 'links', title: { display: 'grouped' }, items: three() } };
  const second = () => shown(page, 'button').filter({ hasText: /^Second$/ }).first();
  await openPublic(page, pin);
  await expect.poll(() => canvasStyle(page)).toBe('wallet');
  await second().click();
  await expect.poll(() => canvasStyle(page)).toBe('grouped');

  const canvas = await openCanvas(page, pin);
  await second().click();
  await expect.poll(() => canvasStyle(page)).toBe('grouped');
  await openStylePanel(page);
  await expect(tile(page, 'grouped')).toHaveAttribute('aria-pressed', 'true');
  await tile(page, 'index').click();
  await saveStyle(page).click();
  await expect.poll(() => canvas.writes.filter((w) => w.method === 'PATCH').map((w) => [w.id, w.body])).toEqual([[LINKS_BLOCK_2, { title: JSON.stringify({ display: 'index' }) }]]);
  await closePanel(page);
  await expect.poll(() => canvasStyle(page)).toBe('index');
  await shown(page, 'button').filter({ hasText: /^First$/ }).first().click();
  await expect.poll(() => canvasStyle(page)).toBe('wallet');
});

test('a failed save says so and keeps the pick', async ({ page }) => {
  await openCanvas(page, { blocks: links(null) });
  await openStylePanel(page);
  await tile(page, 'grouped').click();
  await page.route((u) => u.pathname === '/rest/v1/blocks', (route) => (route.request().method() === 'PATCH' ? route.fulfill({ status: 500, json: { message: 'no' } }) : route.fallback()));
  await saveStyle(page).click();
  await expect(toast(page).first()).toBeVisible();
  await expect(tile(page, 'grouped')).toHaveAttribute('aria-pressed', 'true');
  await expect(saveStyle(page)).toBeEnabled();
});

test('every other door: the Sections row opens the style panel; Add link, a tapped link and Add Content open the link editor', async ({ page }) => {
  await openCanvas(page, { blocks: links('index') });
  await page.getByRole('button', { name: /^edit profile$/i }).filter({ visible: true }).first().click();
  await panel(page).locator('[data-testid="section-row"][data-section-type="links"] button').first().click();
  await expect(stylePanel(page)).toBeVisible();
  // This door never went through the canvas, and its pick still shows there.
  await tile(page, 'grouped').click();
  await expect.poll(() => canvasStyle(page)).toBe('grouped');
  await panel(page).locator(':scope > div').first().getByRole('button').first().click();
  await expect.poll(() => canvasStyle(page)).toBe('index');

  await panel(page).getByRole('button', { name: /^Featured Links/ }).last().click();
  await expect(saveLink(page)).toBeVisible();
  await expect(stylePanel(page)).toHaveCount(0);
  await expect(preview(page).locator('[data-link-number]'), 'a new link takes the next number').toHaveText('04');
  await closePanel(page);

  await shown(page, 'button').filter({ hasText: /^\+ Add link$/i }).first().click();
  await expect(saveLink(page)).toBeVisible();
  await expect(preview(page).locator('[data-link-number]')).toHaveText('04');
  await closePanel(page);
  await openLink(page, 'index', 1);
  await expect(preview(page).locator('[data-link-number]')).toHaveText('02');
  await expect(stylePanel(page)).toHaveCount(0);
});

test('the setup checklist\'s WhatsApp step opens the WhatsApp link, or a new link when there is none', async ({ page }) => {
  test.setTimeout(120_000);
  for (const withLink of [true, false]) {
    const canvas = await openCanvas(page, { blocks: links('index') });
    // The layout this goal applies brings a WhatsApp link; the second time round
    // it is missing, as on a page whose owner deleted it.
    if (!withLink) canvas.refuse = (row) => /wa\.me/.test(row.url ?? '');
    await page.getByRole('button', { name: /^edit profile$/i }).filter({ visible: true }).first().click();
    await panel(page).getByRole('button', { name: /set up my page/i }).click();
    await page.getByTestId('wizard-persona-creator').click();
    await page.getByTestId('wizard-goal-get_messages').click();
    await page.getByTestId('wizard-top-card').getByRole('button').first().click();
    await expect(page.getByTestId('wizard-done')).toBeVisible({ timeout: 20_000 });
    await page.waitForLoadState('networkidle');
    expect(canvas.items.some((item) => /wa\.me/.test(item.url ?? ''))).toBe(withLink);
    await page.getByTestId('wizard-checklist-open-whatsapp').click();
    await expect(saveLink(page)).toBeVisible();
    await expect(stylePanel(page)).toHaveCount(0);
    // A layout's links are samples: the title shows as the field's hint.
    const hint = expect(field(page, 'Title'));
    await (withLink ? hint : hint.not).toHaveAttribute('placeholder', 'WhatsApp');
    await expect(panel(page).getByRole('button', { name: /delete link/i })).toHaveCount(withLink ? 1 : 0);
  }
});

// ── 4. On the canvas ────────────────────────────────────────────────────────

test('canvas: every style keeps the grip, the X, tap to edit, Add link and Suggest with AI, and reorders', async ({ page }) => {
  test.setTimeout(120_000);
  for (const style of STYLES) {
    const canvas = await openCanvas(page, { blocks: links(style) });
    const card = drawn(page, style);
    const grips = card.getByRole('button', { name: /reorder/i });
    await expect(grips).toHaveCount(3);
    await expect(card.getByRole('button', { name: /remove link/i })).toHaveCount(3);
    await expect(shown(page, 'button').filter({ hasText: /^\+ Add link$/i })).toHaveCount(1);
    await expect(shown(page, '[data-testid="links-suggest-ai"]')).toHaveCount(1);
    await grips.nth(0).focus();
    await page.keyboard.press('Space');
    await page.waitForTimeout(150);
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(300);
    await page.keyboard.press('Space');
    await expect.poll(() => canvas.reorders.length, style).toBe(1);
    expect(canvas.reorders[0]).toEqual({ p_block_id: LINKS_BLOCK, p_ids: [linkId(2), linkId(1), linkId(3)] });
    await expect.poll(() => titles(card).allTextContents()).toEqual(['Latest Blog Post', 'My Website', 'Work With Me']);
    if (style === 'index') expect(await card.locator('[data-link-number]').allTextContents(), 'numbers follow the order').toEqual(['01', '02', '03']);
  }
});

test('canvas, Wallet: tapping a card opens it there and opens its editor', async ({ page }) => {
  const canvas = await openCanvas(page, { blocks: links('wallet') });
  await openLink(page, 'wallet', 1);
  await expect.poll(() => states(page)).toEqual(['closed', 'open', 'closed']);
  await expect(field(page, 'Title')).toHaveValue('Latest Blog Post');
  await expect(preview(page).locator('[data-wallet-card="open"]')).toHaveCount(1);
  expect(canvas.writes).toEqual([]);
});

test('canvas: removing half of a pair never says it is now a large card', async ({ page }) => {
  const items = [{ label: 'Left', size: 'small', url: `${FIXTURE}/a` }, { label: 'Right', size: 'small', url: `${FIXTURE}/b` }];
  for (const style of STYLES) {
    const canvas = await openCanvas(page, { blocks: links(style, items) });
    await drawn(page, style).getByRole('button', { name: /remove link/i }).first().click();
    await drawn(page, style).getByRole('button', { name: /^remove$/i }).click();
    await expect(toast(page).first()).toBeVisible();
    expect(await toast(page).allTextContents()).not.toContainEqual(expect.stringContaining('large card'));
    expect(canvas.writes.map((w) => `${w.method} ${w.table}`)).toEqual(['DELETE block_items']);
  }
});

// ── 5. The link editor ──────────────────────────────────────────────────────

/** Everything a style hides from the editor, set on one link. */
const LOADED = { animation: 'pulse', hide_title: true, border_width: 2, border_color: '#ff0000', picture_note: 'keep' };

for (const style of STYLES) {
  test(`${style}: the link editor shows this link in the style, only its fields, and saves nothing it hides`, async ({ page }) => {
      const items = three();
    items[1] = { ...items[1], size: 'big', image_url: PICTURE, style_json: LOADED };
    items[2] = { ...items[2], size: null };
    const canvas = await openCanvas(page, { blocks: links(style, items) });
    await openLink(page, style, 1);
    const p = panel(page);
    await expect(preview(page).locator(`[data-link-style="${style}"]`)).toHaveCount(1);
    await expect(titles(preview(page))).toHaveText('Latest Blog Post');
    if (style === 'index') await expect(preview(page).locator('[data-link-number]')).toHaveText('02');
    if (style === 'wallet') await expect(preview(page).locator('[data-wallet-card="open"] [data-wallet-headline]')).toHaveText('Read my latest content');
    const fits = await preview(page).evaluate((el) => { const b = el.getBoundingClientRect(); const r = el.querySelector('[data-link-style]')!.getBoundingClientRect(); return r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5 && r.right <= b.right + 0.5; });
    expect(fits, 'the preview fits its box').toBe(true);

    // Hidden: size, pair, picture tools, Show title, animations.
    // (SHEET.LOOK.1: a Grouped list's link shows the size choice, with List selected — a row can become a box.)
    await expect(p.getByText('Link Cards', { exact: true })).toHaveCount(style === 'grouped' ? 1 : 0);
    await expect(p.getByTestId('link-size-list')).toHaveCount(style === 'grouped' ? 1 : 0);
    if (style === 'grouped') await expect(p.getByTestId('link-size-list')).toHaveAttribute('aria-pressed', 'true');
    await expect(p.getByTestId('link-show-title')).toHaveCount(0);
    await expect(p.getByTestId('link-picture-adjust')).toHaveCount(0);
    await expect(p.getByTestId('animations-section')).toHaveCount(0);
    await expect(p.locator('input[type="file"]')).toHaveCount(style === 'grouped' ? 1 : 0);
    // Shown: this style's own.
    await expect(p.getByTestId('link-subtitle')).toHaveCount(style === 'wallet' ? 1 : 0);
    await expect(p.getByTestId('link-details-toggle')).toHaveCount(style === 'wallet' ? 1 : 0);
    await expect(p.getByText('Use link icon', { exact: true })).toHaveCount(style === 'grouped' ? 1 : 0);
    await expect(p.getByText('18+ Link', { exact: true })).toHaveCount(1);
    await expect(p.getByRole('button', { name: /delete link/i })).toHaveCount(1);
    await p.getByRole('button', { name: /customize color/i }).click();
    await expect(p.getByRole('button', { name: 'Background', exact: true })).toHaveCount(style === 'wallet' ? 1 : 0);
    await expect(p.getByRole('button', { name: 'Border', exact: true })).toHaveCount(0);
    await p.getByRole('button', { name: /customize color/i }).click();

    await expect(saveLink(page), 'nothing changed yet').toBeDisabled();
    const label = p.getByTestId('link-right-label');
    await expect(label).toHaveValue('New');
    await label.fill('');
    await label.pressSequentially('Twenty-five characters ok');
    await expect(label, 'twenty characters at most').toHaveValue('Twenty-five characte');
    await expect(preview(page).locator('[data-link-label]')).toHaveText('Twenty-five characte');
    await saveLink(page).click();
    await expect.poll(() => canvas.writes.length).toBe(1);
    const { body, id, method } = canvas.writes[0];
    expect([method, id]).toEqual(['PATCH', linkId(2)]);
    expect(body).toMatchObject({ label: 'Latest Blog Post', badge: 'Twenty-five characte', subtitle: 'Read my latest content', style_json: LOADED, order_index: 1 });
    expect('size' in body || 'image_url' in body, 'size and picture are not written').toBe(false);
    await expect(saveLink(page)).toBeDisabled();
  });
}

test('Wallet: card details are three rows, saved trimmed, and gone when emptied', async ({ page }) => {
  const canvas = await openCanvas(page, { blocks: links('wallet', [{ ...three()[0], style_json: { icon_color: 'white' } }]) });
  await openLink(page, 'wallet', 0);
  const p = panel(page);
  await p.getByTestId('link-details-toggle').click();
  const rows = p.getByTestId('link-details-row');
  await expect(rows).toHaveCount(3);
  const cell = (row: number, col: 0 | 1) => rows.nth(row).locator('input').nth(col);
  await cell(0, 0).fill('Starts '); await cell(0, 1).fill(' March 3');
  await cell(2, 0).fill('Price'); await cell(2, 1).fill('$49');
  expect(await cell(0, 0).getAttribute('maxlength')).toBe('20');
  expect(await cell(0, 1).getAttribute('maxlength')).toBe('24');
  await expect(preview(page).locator('[data-wallet-fields]')).toHaveText(/Starts\s*March 3\s*Price\s*\$49/);
  const inside = await rows.evaluateAll((els) => els.every((e) => e.getBoundingClientRect().right <= document.documentElement.clientWidth));
  expect(inside).toBe(true);
  await saveLink(page).click();
  await expect.poll(() => canvas.writes.length).toBe(1);
  expect(canvas.writes[0].body.style_json).toEqual({ icon_color: 'white', fields: [{ label: 'Starts', value: 'March 3' }, { label: 'Price', value: '$49' }] });
  await expect(saveLink(page)).toBeDisabled();
  await expect(cell(1, 0), 'the empty row between them is gone').toHaveValue('Price');
  for (const row of [0, 1]) for (const col of [0, 1] as const) await cell(row, col).fill('');
  await expect(preview(page).locator('[data-wallet-fields]')).toHaveCount(0);
  await toastsGone(page);
  await saveLink(page).click();
  await expect.poll(() => canvas.writes.length).toBe(2);
  expect(canvas.writes[1].body.style_json).toEqual({ icon_color: 'white' });
});

test('half of a pair opens on its own, and a new link takes no picture from its address', async ({ page }) => {
  const items = [{ label: 'Left', size: 'small', url: `${FIXTURE}/a` }, { label: 'Right', size: 'small', url: `${FIXTURE}/b` }];
  const canvas = await openCanvas(page, { blocks: links('index', items) });
  await openLink(page, 'index', 1);
  await expect(field(page, 'Title')).toHaveValue('Right');
  await expect(preview(page).locator('[data-link-number]')).toHaveText('02');
  await expect(saveLink(page)).toHaveText('Save');
  await field(page, 'Title').fill('Right again');
  await saveLink(page).click();
  await expect.poll(() => canvas.writes.length).toBe(1);
  expect(canvas.writes[0]).toMatchObject({ method: 'PATCH', id: linkId(2), body: { label: 'Right again' } });
  expect(canvas.reorders, 'its partner and the order are left alone').toEqual([]);
  await closePanel(page);

  await shown(page, 'button').filter({ hasText: /^\+ Add link$/i }).first().click();
  await panel(page).getByPlaceholder('https://...').fill('https://example.org/story');
  await expect(field(page, 'Title'), 'the page\'s title is still filled in').toHaveValue('Pulled title', { timeout: 10_000 });
  await saveLink(page).click();
  await expect.poll(() => canvas.writes.length).toBe(2);
  const added = [canvas.writes[1].body].flat()[0];
  expect(added).toMatchObject({ label: 'Pulled title', url: 'https://example.org/story', image_url: null, style_json: null });
});

test('Grouped list: a cover picture is the tile until the link gets its own icon, and is never lost', async ({ page }) => {
  const canvas = await openCanvas(page, { blocks: links('grouped', [{ label: 'Card', size: 'big', image_url: PICTURE, url: `${FIXTURE}/a` }]) });
  await openLink(page, 'grouped', 0);
  const p = panel(page);
  await expect(preview(page).locator('[data-link-icon] img')).toHaveCount(1);
  await p.getByRole('button', { name: 'Platform', exact: true }).click();
  await expect(preview(page).locator('[data-link-icon] img')).toHaveCount(0);
  await expect(preview(page).locator('[data-link-icon] svg')).toHaveCount(1);
  await saveLink(page).click();
  await expect.poll(() => canvas.writes.length).toBe(1);
  expect(canvas.writes[0].body.style_json).toEqual({ icon_source: 'platform' });
  expect(canvas.items[0].image_url, 'the picture is still stored').toBe(PICTURE);
});

// ── 6. The plan ─────────────────────────────────────────────────────────────

test('Free: the four styles (Credits among them) are locked, a tap raises the upsell and writes nothing', async ({ page }) => {
  if (test.info().project.name === 'mobile') await page.setViewportSize({ width: 390, height: 844 });
  for (const lang of ['en', 'es'] as const) {
    const canvas = await openCanvas(page, { blocks: links(null), plan: 'free', lang });
    await openStylePanel(page, PANEL[lang].block);
    await expect(panel(page).getByTestId('link-style-lock')).toHaveCount(5);
    await expect(tile(page, 'credits').getByTestId('link-style-lock')).toHaveCount(1);
    await expect(tile(page, 'buttons').getByTestId('link-style-lock')).toHaveCount(0);
    const cut = await stylePanel(page).locator('button[data-testid] .truncate').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
    expect(cut, 'every name fits beside its lock').toEqual([]);
    for (const style of [...STYLES, 'credits'] as const) await tile(page, style).click();
    await expect(toast(page).filter({ hasText: PANEL[lang].upsell }).first()).toBeVisible();
    await expect(tile(page, 'buttons')).toHaveAttribute('aria-pressed', 'true');
    await expect(saveStyle(page, PANEL[lang].save)).toBeDisabled();
    expect(await canvasStyle(page)).toBe('buttons');
    expect(canvas.writes).toEqual([]);
  }
});

test('a lapsed plan: the saved style stays picked and locked, the canvas and the link editor are Cards & buttons', async ({ page }) => {
  const canvas = await openCanvas(page, { blocks: links('wallet'), plan: 'free' });
  expect(await canvasStyle(page)).toBe('buttons');
  await openStylePanel(page);
  await expect(tile(page, 'wallet')).toHaveAttribute('aria-pressed', 'true');
  await expect(tile(page, 'wallet').getByTestId('link-style-lock')).toHaveCount(1);
  await expect(saveStyle(page)).toBeDisabled();
  await closePanel(page);
  await shown(page, '.lb-velvet').first().click();
  await expect(saveLink(page)).toBeVisible();
  await expect(panel(page).getByText('Link Cards', { exact: true })).toBeVisible();
  await expect(preview(page)).toHaveCount(0);
  expect(canvas.writes, 'nothing saved is rewritten').toEqual([]);
});

test('while the plan loads nothing locks and the saved style shows', async ({ page }) => {
  const canvas = await openCanvas(page, { blocks: links('grouped'), plan: 'loading' });
  expect(await canvasStyle(page)).toBe('grouped');
  await openStylePanel(page);
  await expect(panel(page).getByTestId('link-style-lock')).toHaveCount(0);
  await expect(tile(page, 'grouped')).toHaveAttribute('aria-pressed', 'true');
  canvas.releasePlan();
  await page.waitForTimeout(800);
  await expect(panel(page).getByTestId('link-style-lock')).toHaveCount(0);
  expect(await canvasStyle(page)).toBe('grouped');
});

// ── 7. Styles, Layouts and snapshots ────────────────────────────────────────
// (A Layout starts the links at Cards & buttons: scripts/tpl-apply.test.mjs.)

test('a gallery Style keeps the link style; a snapshot carries it and puts it back', async ({ page }) => {
  test.setTimeout(120_000);
  const items = three();
  items[0].style_json = { fields: [{ label: 'Price', value: '$49' }] };
  const canvas = await openCanvas(page, { blocks: links('wallet', items, { heading: 'keep' }) });
  const menu = () => page.getByRole('button', { name: /^edit profile$/i }).filter({ visible: true }).first().click();
  await menu();
  await panel(page).getByRole('button', { name: /template gallery/i }).click();
  await page.getByTestId('gallery-tab-styles').click();
  const neon = page.locator('div.grid.grid-cols-2.sm\\:grid-cols-3 > div.group').filter({ hasText: 'Neon Nights' });
  await neon.hover();
  await neon.getByRole('button', { name: 'Apply' }).click();
  await expect.poll(() => canvas.writes.filter((w) => w.table === 'blocks' && w.method === 'PATCH' && w.id === LINKS_BLOCK).length, { timeout: 20_000 }).toBe(1);
  const title = JSON.parse(canvas.writes.find((w) => w.table === 'blocks' && w.id === LINKS_BLOCK)!.body.title);
  expect(title).toMatchObject({ display: 'wallet', heading: 'keep' });
  expect(title.style, 'the Style did apply').toBeTruthy();

  // The safety-net snapshot it took holds the style and the card details.
  const taken = canvas.snapshots[0].payload.modes[0].blocks.find((b: Row) => b.type === 'links');
  expect(JSON.parse(taken.title)).toEqual({ heading: 'keep', display: 'wallet' });
  expect(taken.items[0]).toMatchObject({ badge: 'Visit', style_json: { fields: [{ label: 'Price', value: '$49' }] } });

  // Restoring it over Cards & buttons brings both back.
  canvas.blocks.find((b) => b.id === LINKS_BLOCK)!.title = null;
  await closePanel(page);
  await menu();
  await panel(page).getByRole('button', { name: /snapshots/i }).click();
  await page.getByTestId('snapshot-restore').first().click();
  await page.getByTestId('snapshot-confirm-go').click();
  const inserted = () => canvas.writes.filter((w) => w.table === 'blocks' && w.method === 'POST').map((w) => [w.body].flat()[0]).find((b) => b.type === 'links');
  await expect.poll(() => inserted()?.title ?? null, { timeout: 20_000 }).toBe(JSON.stringify({ heading: 'keep', display: 'wallet' }));
  await expect.poll(() => canvasStyle(page), { timeout: 20_000 }).toBe('wallet');
});
