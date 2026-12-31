// TICKET.LOOK.1 — the shared harness for the specs that draw a page in a look:
// 114 (the Premium tab), 115 (the Sheet look) and 116 (the Ticket look).
//
// Spec 114's method, lifted so the three measure the same way. The battery
// account, read through patched rows: the page's theme, modes, blocks and items
// and the owner's plan are answered from the spec. No real write: on the editor
// every save is captured, applied to the spec's own rows and answered here; a
// public page aborts every mutation. The clock is pinned to 1 March 2026. The
// Free side is a stubbed plan, never the free account, and a checkout call is
// trapped and counted, never sent.
//
// A spec gives lookHarness() what is its own: the theme its pin stands for, and
// the bytes of the photo and of any other picture its page shows.
import { PNG } from 'pngjs';
import { expect, type Page, type Route } from '../fixtures';
import { TEST_HANDLE } from './auth';

export type Row = Record<string, any>;
export interface FixtureBlock { type: string; title?: unknown; items?: Row[] }
/** What every spec's pin has. */
export interface LookPin {
  blocks: FixtureBlock[];
  /** The owner's plan as the editor reads it: an answer, no answer yet, or a failed read. */
  plan?: 'pro' | 'free' | 'loading' | 'error';
  lang?: 'en' | 'es';
  /** STOREFRONT.LOOK.1 — the pinned clock, where a spec needs its own (the default is NOW). */
  now?: Date;
  /** STOREFRONT.LOOK.1 — how many of the blocks draw nothing on the public page (an hours list with no hours saved). */
  absent?: number;
}

export const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
export const FIXTURE = 'https://fixture.titilinks.test';
export const PHOTO = `${FIXTURE}/photo.webp`;
export const MODE = '00000000-0000-4000-8000-0000000000a1';
export const STAMP = { created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
export const NOW = new Date('2026-03-01T12:00:00Z');
export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
/** Who the page says it is. */
export const WHO = { name: 'Your Name', handle: 'username' };
/** What the app stores for a page nobody has styled: the Design editor's defaults
 *  and the Name hub's stored defaults (a white name, the #ffffff99 handle). */
export const STORED_HEADER = {
  nameSize: 28, handleSize: 14, nameColor: '#ffffff', handleColor: '#ffffff99', nameOffset: 0,
  iconsOffset: 0, namePadTop: 0, namePadBottom: 0, iconsPaddingY: 8, iconSize: 'medium', nameHandleGap: 2,
};
async function rewriteRows(route: Route, fn: (row: Row) => Row) {
  const res = await route.fetch();
  const body = await res.json();
  const one = (r: any) => (r && typeof r === 'object' && 'theme_json' in r ? fn(r) : r);
  await route.fulfill({ response: res, body: JSON.stringify(Array.isArray(body) ? body.map(one) : one(body)) });
}


/** One captured save, in the order the browser sent them. */
export interface Sent { method: string; table: string; id: string | null; body: any }
export interface World { blocks: Row[]; items: Row[]; sent: Sent[] }

export const settled = (page: Page) =>
  page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
async function prepare(page: Page, pin: LookPin) {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.clock.setFixedTime(pin.now ?? NOW);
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


export interface Canvas extends World {
  /** The theme the page had when the editor first read it. */
  raw: () => Row;
  /** EVERY mutating request the browser sent to the backend, mocked or not, in order. */
  wire: string[];
  /** How many times the owner's plan was asked for. */
  planReads: () => number;
  checkouts: () => number;
}

export interface LookHarnessOptions<P extends LookPin> {
  /** The theme the pin's page is saved with, from the account's own theme. */
  savedTheme: (raw: unknown, pin: P) => Row;
  /** The bytes of the page's photo. */
  photo: (pin: P) => Buffer;
  /** Any other picture under the fixture host, by its URL; null is a link's destination. */
  file?: (url: string) => Buffer | null;
}

export function lookHarness<P extends LookPin>(opts: LookHarnessOptions<P>) {
  /** Answers the page's modes, blocks and items, and takes their writes. */
  async function serve(page: Page, pin: P): Promise<World> {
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
    await page.route(`${FIXTURE}/**`, (route) => {
      const url = route.request().url();
      const body = url.endsWith('/photo.webp') ? opts.photo(pin) : opts.file?.(url) ?? null;
      return body
        ? route.fulfill({ contentType: 'image/webp', headers: { 'access-control-allow-origin': '*' }, body })
        : route.fulfill({ contentType: 'text/html', body: '<title>destination</title>' });
    });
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

  /** The public page, read pinned. Every mutation is aborted. */
  async function openPublic(page: Page, pin: P) {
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
      return rewriteRows(route, (row) => rowsOf(row, opts.savedTheme(row.theme_json, pin)));
    });
    await serve(page, pin);
    await page.goto(`/${TEST_HANDLE}`);
    await expect(page.locator('[data-name-scrim] h1, [data-name-moved]').first()).toBeVisible({ timeout: 30_000 });
    const wanted = pin.blocks.filter((b) => b.type !== 'social_links').length - (pin.absent ?? 0);
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('section')].filter((s) => s.getBoundingClientRect().height > 0).length), { timeout: 20_000 })
      .toBeGreaterThanOrEqual(wanted);
    await page.evaluate(() => Promise.race([
      Promise.all([...document.images].filter((i) => i.getBoundingClientRect().width > 0 && !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; }))),
      new Promise((r) => setTimeout(r, 6000)),
    ]));
    await settled(page);
    await page.waitForTimeout(900);
  }

  async function openCanvas(page: Page, pin: P, query = ''): Promise<Canvas> {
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
      if (pin.plan === 'loading') return; // never answered: the read stays in flight
      if (pin.plan === 'error') return route.fulfill({ status: 500, json: { message: 'the plan read failed' } });
      return route.fulfill({ json: { plan: pin.plan === 'free' ? 'free' : 'pro', show_badge: true, referral_code: null } });
    });
    await page.route((url) => url.pathname === '/rest/v1/pages', async (route) => {
      const req = route.request();
      if (req.method() !== 'GET') {
        const body = req.postDataJSON();
        // LOCALE.1: the one-time region write only lands on a page with none, and reads its row back.
        const first = new URL(req.url()).searchParams.get('theme_json->region') === 'is.null';
        if (first && theme?.region) return route.fulfill({ json: [] });
        world.sent.push({ method: req.method(), table: 'pages', id: new URL(req.url()).searchParams.get('id')?.replace(/^eq\./, '') ?? null, body });
        if (body?.theme_json) theme = body.theme_json;
        if (first) return route.fulfill({ json: [{ theme_json: theme }] });
        return route.fulfill({ status: 204, body: '' });
      }
      return rewriteRows(route, (row) => {
        if (!theme) { theme = opts.savedTheme(row.theme_json, pin); raw = clone(theme); }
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

  return { serve, openPublic, openCanvas };
}

// ── Reading the screen ──────────────────────────────────────────────────────
export const panel = (page: Page) => page.locator('.fixed.top-16');
export const toast = (page: Page) => page.locator('[data-sonner-toast]');
export const panelSettled = async (page: Page) => {
  await expect(panel(page)).toBeVisible();
  await expect.poll(() => panel(page).evaluate((el) => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
};
/** Opens a block's editor from its card on the canvas: the last button after the card's title. */
export async function openBlockEditor(page: Page, title: string) {
  const name = page.locator('span').filter({ visible: true }).filter({ hasText: new RegExp(`^${title}$`) }).first();
  await name.scrollIntoViewIfNeeded();
  await name.locator('xpath=following-sibling::button[last()]').click();
  await panelSettled(page);
}
const HEIGHT: Record<number, number> = { 360: 780, 390: 844, 430: 932, 1440: 900 };
/** A phone of that width, or the desktop editor at 1440. */
export const sized = (page: Page, width: number) => page.setViewportSize({ width, height: HEIGHT[width] ?? 844 });

export const lum = ([r, g, b]: number[]) => {
  const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
export const ratio = (a: number[], b: number[]) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
/**
 * A text's contrast against the pixels behind it, measured from three
 * screenshots: the page as it is; the page with that text's glyphs left unfilled
 * (its shadow, and everything under it, still painted); and the page with the
 * glyphs filled in a marker colour, which says where the glyphs are. A glyph
 * pixel is one the marker covers whole and the fill took to the text's whole
 * colour; each is compared with the pixel behind it. (Without the marker a
 * white speck of the photo beside a white name counts as a glyph at 1:1.)
 * Returns the WORST such pixel, the 5th-percentile one, and how many were measured.
 */
export async function contrastOf(page: Page, selector: string) {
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
  await el.evaluate((n) => { (n as HTMLElement).style.setProperty('-webkit-text-fill-color', 'rgb(255, 0, 255)', 'important'); });
  const marked = await shot();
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
      if (![255, 0, 255].every((v, k) => Math.abs(marked.data[i + k] - v) <= 6)) continue;
      ratios.push(ratio(A, B));
    }
  }
  ratios.sort((a, b) => a - b);
  return { color: info.color, pixels: ratios.length, worst: +(ratios[0] ?? 0).toFixed(2), p05: +(ratios[Math.floor(ratios.length * 0.05)] ?? 0).toFixed(2) };
}
