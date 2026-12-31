// POSTER.PIECES.1 — three Pro pieces: a text block as a Moving strip (`display:
// 'ticker'` in its title JSON), events as a Dates list (`display: 'ledger'`, with
// `heading`), and a link featured at the top of Song rows (`style_json.card =
// 'featured'`); their editors, the plan gate, and what Styles, Layouts and
// snapshots do to them.
//
// FIXTURE MODEL (spec 111's). The battery account, read through patched rows: the
// page's theme, modes, blocks and items and the owner's plan are answered from the
// spec. No real write: saves to blocks and block_items are captured, applied to the
// spec's own rows (so the next read shows them, as a real save would) and answered
// here; every other mutation falls to the deny fixture (public pages abort them).
// The clock is pinned to 1 March 2026, so "ended", "this year" and the printed
// dates never depend on the day the battery runs.
//
// Geometry is read in ONE evaluate per page: public blocks spring in.

import { test, expect, type Page, type Route, type Locator } from './fixtures';
import { TEST_HANDLE } from './helpers/auth';

type Row = Record<string, any>;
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
  /** 'reduce' = the visitor turned motion off. The canvas always opens reduced. */
  motion?: 'reduce' | 'no-preference';
}

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const FIXTURE = 'https://fixture.titilinks.test';
const PICTURE = `${FIXTURE}/links/picture.svg`;
const MODE = '00000000-0000-4000-8000-0000000000a1';
const STAMP = { created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
const NOW = new Date('2026-03-01T12:00:00Z');
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const GOLD = 'rgb(201, 165, 92)', WHITE = 'rgb(255, 255, 255)', DARK = 'rgb(14, 12, 9)';

function pinTheme(raw: unknown, pin: Pin) {
  const t = clone(raw && typeof raw === 'object' ? raw : {}) as Row;
  t.background = { ...(t.background || {}), type: 'solid', solid_color: pin.bg ?? '#0e0c09', gradient_css: '', image_url: '' };
  t.buttons = { shape: 'rounded', fill_color: pin.fill ?? '#C9A55C', text_color: '#0e0c09', border_enabled: true, border_color: '#C9A55C', shadow_enabled: true, density: 'normal' };
  t.typography = { font: pin.font ?? 'inter', text_color: pin.text ?? '#ffffff', ...(pin.font ? { font_everywhere: true } : {}) };
  t.auto_contrast = false;
  t.pageStyle = pin.style ?? 'hero';
  t.pages = { enabled: false, page1: { style: pin.style ?? 'hero', label: 'First' } };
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

interface World { blocks: Row[]; items: Row[]; writes: Array<{ method: string; table: string; id: string | null; body: any }> }
const blockId = (world: World, type: string, nth = 0) => world.blocks.filter((b) => b.type === type)[nth].id as string;
const titleOf = (world: World, type: string, nth = 0) => world.blocks.filter((b) => b.type === type)[nth].title as string | null;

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
  await page.route(`${FIXTURE}/**`, (route) => route.fulfill(route.request().resourceType() === 'document'
    ? { contentType: 'text/html', body: '<title>destination</title>' }
    : { contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' },
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600"><rect width="900" height="600" fill="#1c2c48"/><circle cx="450" cy="300" r="200" fill="#C9A55C"/></svg>' }));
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
const setLang = async (page: Page, lang?: string) => {
  await page.addInitScript((l) => localStorage.setItem('titilinks-language', l), lang ?? 'en');
};

interface Visit { world: World; clicks: Row[] }
/** The public page, read pinned. Clicks (track_event bodies) are collected. */
async function openPublic(page: Page, pin: Pin): Promise<Visit> {
  const clicks: Row[] = [];
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.clock.setFixedTime(NOW);
  await page.emulateMedia({ reducedMotion: pin.motion ?? 'no-preference' });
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
  await page.clock.setFixedTime(NOW);
  await setLang(page, pin.lang);
  await page.emulateMedia({ reducedMotion: pin.motion ?? 'reduce' });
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
const panel = (page: Page) => page.locator('.fixed.top-16');
const toast = (page: Page) => page.locator('[data-sonner-toast]');
/** A toast sits over the panel's footer and stays while the pointer is on it. */
const toastsGone = async (page: Page) => { await page.mouse.move(2, 2); await expect(toast(page)).toHaveCount(0, { timeout: 15_000 }); };
const css = (loc: Locator, prop: string) => loc.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
/** A block card's header arrow on the canvas: the last button after its title. */
const arrow = (page: Page, title: string, nth = 0) =>
  shown(page, 'span').filter({ hasText: new RegExp(`^${title}$`) }).nth(nth).locator('xpath=following-sibling::button[last()]');
async function openEditor(page: Page, title: string, nth = 0) {
  await arrow(page, title, nth).click();
  await expect(panel(page)).toBeVisible();
  await expect.poll(() => panel(page).evaluate((el) => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
}
/** On a phone the panel covers the canvas: close it to reach the canvas again. */
const closePanel = async (page: Page) => {
  await panel(page).locator(':scope > div').first().getByRole('button').last().click();
  await expect(panel(page)).toHaveCount(0, { timeout: 15_000 });
};
const save = (page: Page, name = 'Save') => panel(page).getByRole('button', { name, exact: true });
const noSideScroll = (page: Page) =>
  page.evaluate(() => document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth);
const isMobile = () => test.info().project.name === 'mobile';

// Most tests load the page or the editor several times.
test.describe.configure({ timeout: 120_000 });
test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); });

// ════════════════════════════════════════════════════════════════════════════
// PIECE 1 — Moving strip
// ════════════════════════════════════════════════════════════════════════════

const STYLES = { headingStyle: { font: 'playfair', bold: true, size: 'lg', align: 'center' }, bodyStyle: { font: '', bold: false, size: 'sm', align: 'right' } };
const textBlock = (heading: string, body: string, display?: string, more: Row = {}): FixtureBlock =>
  ({ type: 'text', title: { heading, body, ...STYLES, ...(display ? { display } : {}), ...more } });
/** The strip on the page or the canvas, wherever it is drawn. */
const strip = (page: Page) => shown(page, '[data-text-display="ticker"]');
/** What a screen reader is given: the one list that is not hidden. */
const heard = (scope: Locator) => scope.locator('ul:not([aria-hidden]) .text-strip-text').allTextContents();
const playState = (scope: Locator) => scope.locator('.text-strip-track').evaluate((el) => getComputedStyle(el).animationPlayState);
const trackX = (scope: Locator) => scope.locator('.text-strip-track').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);

for (const [name, look, ink, accent] of [
  ['dark', { bg: '#0e0c09', text: '#ffffff' }, WHITE, GOLD],
  ['white', { bg: '#ffffff', text: '#0e0c09' }, DARK, DARK],
  ['full-screen photo', { style: 'full_bleed' }, WHITE, WHITE],
] as const) {
  test(`strip, ${name} page: one line of capitals between two rules, edge to edge, in the page's colours`, async ({ page }) => {
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await openPublic(page, { blocks: [textBlock('', 'New single out now\n\n  On every platform  \nTour tickets on sale', 'ticker')], ...look });
      const s = strip(page);
      await expect(s).toHaveCount(1);
      expect(await heard(s), 'each message once, empty lines dropped').toEqual(['New single out now', 'On every platform', 'Tour tickets on sale']);
      const g = await s.evaluate((el) => {
        const column = el.closest('[data-page-font], .max-w-\\[640px\\]')!.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const text = el.querySelector('.text-strip-text')!;
        const mark = el.querySelector('.text-strip-mark')!;
        const track = el.querySelector('.text-strip-track')!;
        const first = el.querySelector('ul')!;
        return {
          left: r.left - column.left, right: column.right - r.right, width: r.width, height: r.height,
          top: [cs.borderTopWidth, cs.borderTopColor], bottom: [cs.borderBottomWidth, cs.borderBottomColor],
          ink: getComputedStyle(text).color, upper: getComputedStyle(text).textTransform, wrap: getComputedStyle(text).whiteSpace,
          mark: getComputedStyle(mark).backgroundColor,
          sets: track.children.length, hidden: track.querySelectorAll('ul[aria-hidden="true"]').length,
          run: first.getBoundingClientRect().width, track: track.getBoundingClientRect().width,
          lines: text.getBoundingClientRect().height,
        };
      });
      expect([g.left, g.right], `${width}: from one edge of the page column to the other`).toEqual([0, 0]);
      expect(g.width).toBe(width);
      expect(await noSideScroll(page), 'the page does not scroll sideways').toBe(0);
      expect([g.top, g.bottom]).toEqual([['2px', accent], ['2px', accent]]);
      expect([g.ink, g.mark, g.upper, g.wrap]).toEqual([ink, accent, 'uppercase', 'nowrap']);
      expect(g.lines, 'one line').toBeLessThan(26);
      // No seam: the track is an even number of identical runs and moves by half of itself.
      expect(g.sets % 2).toBe(0);
      expect(g.hidden).toBe(g.sets - 1);
      expect(Math.abs(g.track - g.sets * g.run)).toBeLessThan(1);
      expect(g.track / 2, 'half the track covers the strip').toBeGreaterThanOrEqual(g.width);
    }
  });
}

test('strip: a saved heading is not a message; one short message still fills the width; no messages draws nothing', async ({ page }) => {
  await openPublic(page, { blocks: [textBlock('Out now', 'On every platform', 'ticker')] });
  expect(await heard(strip(page)), 'the lines of the text, and nothing else').toEqual(['On every platform']);
  await expect(strip(page).getByText('Out now')).toHaveCount(0);
  await expect(page.locator('h3')).toHaveCount(0);

  await openPublic(page, { blocks: [textBlock('', 'Hi', 'ticker')] });
  const g = await strip(page).evaluate((el) => {
    const track = el.querySelector('.text-strip-track')!;
    return { strip: el.getBoundingClientRect().width, half: track.getBoundingClientRect().width / 2, sets: track.children.length };
  });
  expect(g.half).toBeGreaterThanOrEqual(g.strip);
  expect(g.sets).toBeGreaterThan(4);
  expect(await heard(strip(page)), 'however often it is drawn, it is read once').toEqual(['Hi']);

  // No lines: nothing is drawn, with a saved heading or without one.
  await openPublic(page, { blocks: [textBlock('', ' \n  \n', 'ticker'), textBlock('Only a heading', '', 'ticker'), textBlock('Still here', '')] });
  await expect(page.locator('[data-text-display]')).toHaveCount(0);
  await expect(page.locator('h3')).toHaveText('Still here');
  await expect(page.getByText('Only a heading')).toHaveCount(0);
  expect(await page.locator('.pb-20 > section').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height > 0)), 'an empty strip takes no room').toEqual([false, false, true]);
});

test('strip: it moves left, and stops under the pointer, under keyboard focus and while off screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  const filler = Array.from({ length: 6 }, (_, i) => textBlock(`Paragraph ${i + 1}`, 'Line one\nLine two\nLine three\nLine four\nLine five'));
  await openPublic(page, { blocks: [textBlock('', 'New single out now\nOn every platform', 'ticker'), ...filler] });
  const s = strip(page);
  await page.mouse.move(2, 2);
  await expect(s).toHaveAttribute('data-running', 'true');
  expect(await playState(s)).toBe('running');
  const a = await trackX(s);
  await page.waitForTimeout(700);
  const b = await trackX(s);
  expect(b, 'to the left').toBeLessThan(a - 5);
  expect(a - b, 'slowly: under 60 px a second').toBeLessThan(60);

  // Keyboard focus.
  await s.focus();
  expect(await playState(s)).toBe('paused');
  await s.evaluate((el) => (el as HTMLElement).blur());
  expect(await playState(s)).toBe('running');

  // The pointer, where there is one that hovers.
  if (await page.evaluate(() => matchMedia('(hover: hover)').matches)) {
    await s.hover();
    expect(await playState(s)).toBe('paused');
    await page.mouse.move(2, 2);
    expect(await playState(s)).toBe('running');
  }

  // Off screen.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(s).toHaveAttribute('data-running', 'false');
  expect(await playState(s)).toBe('paused');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(s).toHaveAttribute('data-running', 'true');
});

test('strip, motion off: it stands still and wraps, and every message can be read', async ({ page }) => {
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const messages = ['New single out now', 'On every platform', 'Tour tickets on sale', 'A much longer message that has to wrap onto a second line of its own to be read'];
    await openPublic(page, { blocks: [textBlock('', messages.join('\n'), 'ticker')], motion: 'reduce' });
    const s = strip(page);
    const g = await s.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const track = el.querySelector('.text-strip-track')!;
      const texts = [...el.querySelectorAll('ul:not([aria-hidden]) .text-strip-text')].map((t) => t.getBoundingClientRect());
      const marks = [...el.querySelectorAll('ul:not([aria-hidden]) .text-strip-mark')].filter((m) => m.getBoundingClientRect().width > 0).length;
      return {
        animation: getComputedStyle(track).animationName, transform: getComputedStyle(track).transform,
        copies: [...el.querySelectorAll('ul[aria-hidden="true"]')].filter((u) => u.getBoundingClientRect().width > 0).length,
        height: r.height, marks,
        inside: texts.every((t) => t.left >= r.left + 15 && t.right <= r.right - 15 && t.top >= r.top && t.bottom <= r.bottom),
        rows: new Set(texts.map((t) => Math.round(t.top))).size,
      };
    });
    expect([g.animation, g.transform]).toEqual(['none', 'none']);
    expect(g.copies, 'the copies are gone').toBe(0);
    expect(g.inside, `${width}: every message inside the strip, clear of the page edge`).toBe(true);
    expect(g.rows).toBeGreaterThan(2);
    expect(g.height).toBeGreaterThan(80);
    expect(g.marks, 'a diamond between messages, none after the last').toBe(messages.length - 1);
    expect(await noSideScroll(page)).toBe(0);
  }
});

test('strip: it takes the page font with "Rest of page" on, and a one-weight font is never faked bold', async ({ page }) => {
  await openPublic(page, { blocks: [textBlock('', 'New single out now', 'ticker')] });
  expect(await css(strip(page).locator('.text-strip-text').first(), 'font-family')).toContain('DM Sans');
  await openPublic(page, { blocks: [textBlock('', 'New single out now', 'ticker')], font: 'barlow' });
  expect(await css(strip(page).locator('.text-strip-text').first(), 'font-family')).toContain('Barlow Condensed');
  await openPublic(page, { blocks: [textBlock('', 'New single out now', 'ticker')], font: 'anton' });
  const text = strip(page).locator('.text-strip-text').first();
  expect(await css(text, 'font-family')).toContain('Anton');
  expect(await css(text, 'font-synthesis-weight')).toBe('none');
});

test('strip: a visitor of a Free page gets the plain text, and a value that is not built is plain text on every plan', async ({ page }) => {
  const html = async (display: string | undefined, plan: 'pro' | 'free') => {
    await openPublic(page, { blocks: [textBlock('Out now', 'On every platform', display)], plan });
    await expect(page.locator('h3')).toHaveText('Out now');
    await expect(page.locator('[data-text-display]')).toHaveCount(0);
    return page.locator('h3').evaluate((el) => el.parentElement!.outerHTML);
  };
  const today = await html(undefined, 'pro');
  for (const display of ['text', 'stamp', 'Hours', 'nonsense']) expect(await html(display, 'pro'), display).toBe(today);
  expect(await html('ticker', 'free'), 'Free visitors get the text').toBe(await html(undefined, 'free'));
});

const TEXT = {
  en: { block: 'Text', style: 'Style', text: 'Text', strip: 'Moving strip', box: 'One message per line', heading: 'Heading (optional)', styling: 'Styling:', save: 'Save', cancel: 'Cancel',
    note: 'The strip moves slowly across the page. It stands still for people who turn motion off on their phone.', upsell: 'Moving strip and Dates list with Pro' },
  es: { block: 'Texto', style: 'Estilo', text: 'Texto', strip: 'Texto en movimiento', box: 'Un mensaje por línea', heading: 'Título (opcional)', styling: 'Estilo:', save: 'Guardar', cancel: 'Cancelar',
    note: 'El texto se mueve despacio por la página. Se queda quieto para quienes desactivan el movimiento en su teléfono.', upsell: 'Texto en movimiento y Lista de fechas con Pro' },
} as const;
const textStyle = (page: Page, value: 'text' | 'ticker') => panel(page).getByTestId(`text-style-${value}`);
/** The canvas under the panel, visible or not: is the first text block a strip right now? */
const canvasStrips = (page: Page) => page.evaluate(() =>
  [...document.querySelectorAll('[data-text-display="ticker"]')].filter((e) => e.getBoundingClientRect().width > 0).length);

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: the text editor's Style: a pick shows at once, Save keeps the heading and the styling, Text takes it back`, async ({ page }) => {
    const L = TEXT[lang];
    const canvas = await openCanvas(page, { blocks: [textBlock('Old heading', 'On every platform')], lang });
    await openEditor(page, L.block);
    const p = panel(page);
    // Style is the first thing in the panel; Text is picked.
    await expect(p.locator('#text-style-label')).toHaveText(L.style);
    await expect(textStyle(page, 'text')).toHaveText(L.text);
    await expect(textStyle(page, 'ticker')).toHaveText(L.strip);
    await expect(textStyle(page, 'text')).toHaveAttribute('aria-pressed', 'true');
    await expect(p.getByText(L.heading, { exact: true })).toBeVisible();
    await expect(p.getByText(L.styling, { exact: true })).toBeVisible();
    expect(await p.evaluate((el) => {
      const style = el.querySelector('#text-style-label')!.getBoundingClientRect().top;
      return [...el.querySelectorAll('input, textarea')].every((f) => f.getBoundingClientRect().top > style);
    }), 'Style is above every field').toBe(true);
    await expect(save(page, L.save)).toBeDisabled();

    // Moving strip: one box, the line about motion, no heading and no styling.
    await textStyle(page, 'ticker').click();
    await expect(textStyle(page, 'ticker')).toHaveAttribute('aria-pressed', 'true');
    await expect(p.getByText(L.box, { exact: true })).toBeVisible();
    await expect(p.getByTestId('text-strip-note')).toHaveText(L.note);
    await expect(p.getByText(L.heading, { exact: true })).toHaveCount(0);
    await expect(p.getByText(L.styling, { exact: true })).toHaveCount(0);
    await expect(p.locator('input:not([type="hidden"]), textarea')).toHaveCount(1);
    const fits = await p.evaluate((el) => [...el.querySelectorAll('button, p, label, textarea')].every((n) => {
      const r = n.getBoundingClientRect(); const box = el.getBoundingClientRect();
      return r.width === 0 || (r.left >= box.left && r.right <= box.right + 0.5);
    }));
    expect(fits, 'nothing runs past the panel').toBe(true);
    // The canvas shows it at once, the text's lines only; nothing is written yet.
    await expect.poll(() => canvasStrips(page)).toBe(1);
    expect(canvas.writes).toEqual([]);

    await p.locator('textarea').fill('New single out now\nOn every platform\n\nTour tickets on sale');
    await save(page, L.save).click();
    await expect.poll(() => canvas.writes.length).toBe(1);
    const saved = JSON.parse(canvas.writes[0].body.title);
    expect(saved, 'display is added; the heading and the styling stay').toEqual({
      heading: 'Old heading', body: 'New single out now\nOn every platform\n\nTour tickets on sale', ...STYLES, display: 'ticker',
    });
    await toastsGone(page);
    if (await panel(page).count()) await closePanel(page).catch(() => {});
    await expect(strip(page)).toHaveCount(1);
    expect(await heard(strip(page)), 'the saved heading is not a message').toEqual(['New single out now', 'On every platform', 'Tour tickets on sale']);
    // On the canvas it stays inside its card.
    expect(await strip(page).evaluate((el) => {
      const card = el.closest('.rounded-2xl')!.getBoundingClientRect(); const r = el.getBoundingClientRect();
      return r.left >= card.left && r.right <= card.right;
    })).toBe(true);

    // Back to Text: the key goes, the heading and the styling come back as they were.
    await openEditor(page, L.block);
    await expect(textStyle(page, 'ticker')).toHaveAttribute('aria-pressed', 'true');
    await textStyle(page, 'text').click();
    await expect(panel(page).getByText(L.heading, { exact: true })).toBeVisible();
    await expect(panel(page).locator('input').first()).toHaveValue('Old heading');
    await save(page, L.save).click();
    await expect.poll(() => canvas.writes.length).toBe(2);
    const back = JSON.parse(canvas.writes[1].body.title);
    expect('display' in back).toBe(false);
    expect(back).toMatchObject({ heading: 'Old heading', ...STYLES });
    await expect.poll(() => canvasStrips(page)).toBe(0);
    expect(canvas.other, 'no other write').toEqual([]);
  });
}

test('the text editor: Cancel drops an unsaved Moving strip, and the list of text boxes names a strip by its first message', async ({ page }) => {
  const canvas = await openCanvas(page, { blocks: [textBlock('', 'First message\nSecond message', 'ticker'), textBlock('', 'Plain words')] });
  await expect.poll(() => canvasStrips(page)).toBe(1);
  await openEditor(page, 'Text', 1);
  await textStyle(page, 'ticker').click();
  await expect.poll(() => canvasStrips(page)).toBe(2);
  await panel(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect.poll(() => canvasStrips(page)).toBe(1);
  expect(canvas.writes).toEqual([]);

  // Add Content → Text lists the page's text boxes.
  await expect(panel(page)).toHaveCount(0, { timeout: 15_000 });
  await page.getByRole('button', { name: /^edit profile$/i }).filter({ visible: true }).first().click();
  await expect(panel(page)).toBeVisible();
  await panel(page).getByRole('button', { name: /^text\b/i }).first().click();
  await expect(panel(page).getByText('First message', { exact: true })).toBeVisible();
  await expect(panel(page).getByText('Plain words', { exact: true })).toBeVisible();
});

test('Free: Moving strip has a lock, a tap raises the upsell and writes nothing; a saved strip stays picked, locked and editable', async ({ page }) => {
  if (isMobile()) await page.setViewportSize({ width: 390, height: 844 });
  for (const lang of ['en', 'es'] as const) {
    const L = TEXT[lang];
    const canvas = await openCanvas(page, { blocks: [textBlock('', 'On every platform')], plan: 'free', lang });
    await openEditor(page, L.block);
    await expect(textStyle(page, 'ticker').getByTestId('text-style-lock')).toHaveCount(1);
    await expect(textStyle(page, 'text').getByTestId('text-style-lock')).toHaveCount(0);
    expect(await textStyle(page, 'ticker').locator('.truncate').evaluate((el) => el.scrollWidth <= el.clientWidth), 'the name fits beside its lock').toBe(true);
    await textStyle(page, 'ticker').click();
    await expect(toast(page).filter({ hasText: L.upsell }).first()).toBeVisible();
    await expect(textStyle(page, 'text')).toHaveAttribute('aria-pressed', 'true');
    await expect(save(page, L.save)).toBeDisabled();
    expect(await canvasStrips(page)).toBe(0);
    expect(canvas.writes).toEqual([]);
  }

  // Lapsed: the strip was saved on Pro.
  const canvas = await openCanvas(page, { blocks: [textBlock('', 'On every platform', 'ticker')], plan: 'free' });
  expect(await canvasStrips(page), 'the canvas shows what visitors get').toBe(0);
  await openEditor(page, 'Text');
  await expect(textStyle(page, 'ticker')).toHaveAttribute('aria-pressed', 'true');
  await expect(textStyle(page, 'ticker').getByTestId('text-style-lock')).toHaveCount(1);
  await expect(save(page)).toBeDisabled();
  await panel(page).locator('textarea').fill('Still mine to edit');
  await save(page).click();
  await expect.poll(() => canvas.writes.length).toBe(1);
  expect(JSON.parse(canvas.writes[0].body.title), 'the saved choice is not rewritten').toMatchObject({ body: 'Still mine to edit', display: 'ticker' });
});

test('while the plan loads the Moving strip is not locked and the saved one shows', async ({ page }) => {
  const canvas = await openCanvas(page, { blocks: [textBlock('', 'On every platform', 'ticker')], plan: 'loading' });
  expect(await canvasStrips(page)).toBe(1);
  await openEditor(page, 'Text');
  await expect(panel(page).getByTestId('text-style-lock')).toHaveCount(0);
  await expect(textStyle(page, 'ticker')).toHaveAttribute('aria-pressed', 'true');
  canvas.releasePlan();
  await page.waitForTimeout(800);
  await expect(panel(page).getByTestId('text-style-lock')).toHaveCount(0);
  expect(await canvasStrips(page)).toBe(1);
});

// ════════════════════════════════════════════════════════════════════════════
// PIECE 2 — Dates list
// ════════════════════════════════════════════════════════════════════════════
// The clock reads 1 March 2026: the four shows below are this year and still to come.

const tour = (): Row[] => [
  { label: 'Monterrey', subtitle: 'Venue Name, Monterrey', url: `${FIXTURE}/t1`, starts_at: '2026-03-14T21:00:00+00:00', style_json: { venue: 'Venue Name', city: 'Monterrey' } },
  { label: 'Guadalajara', subtitle: 'Venue Name', url: `${FIXTURE}/t2`, cta_label: 'RSVP', starts_at: '2026-03-21T21:00:00+00:00', style_json: { venue: 'Venue Name' } },
  { label: 'Mexico City', subtitle: 'Venue Name', url: `${FIXTURE}/t3`, starts_at: '2026-04-05T20:30:00+00:00', style_json: { venue: 'Venue Name', sold_out: true } },
  { label: 'Bogotá', subtitle: null, url: '', starts_at: '2026-04-12T00:00:00+00:00', style_json: { all_day: true } },
];
/** The place line as it reads: the narrow and no-break spaces a clock time carries are plain ones here. */
const plain = (s: string | null) => (s ?? '').replace(/[\u202f\u00a0]/g, ' ');
const eventsBlock = (items: Row[], title: unknown = { display: 'ledger' }): FixtureBlock => ({ type: 'events', title, items });
/** The list on the page or the canvas. */
const dates = (page: Page) => shown(page, '[data-events-display="ledger"]');
const cards = (page: Page) => shown(page, '[data-testid="events-block"]:not([data-events-display])');
const rowsOf = (scope: Locator) => scope.locator('[data-dates-row]').evaluateAll((rows) => rows.map((row) => {
  const text = (sel: string) => row.querySelector(sel)?.textContent ?? null;
  const button = row.querySelector('[data-dates-button]');
  return {
    day: text('[data-dates-day]'), month: text('[data-dates-month]'), year: text('[data-dates-year]'),
    title: text('[data-dates-title]'), place: text('[data-dates-place]'), time: text('[data-dates-time]'),
    button: button?.textContent ?? null, href: button?.getAttribute('href') ?? null, words: text('[data-dates-words]'),
  };
}));

const DATES = {
  en: { heading: 'Dates', shows: '4 dates', one: '1 date', tickets: 'Tickets', sold: 'Sold out', allDay: 'All day', months: ['Mar', 'Mar', 'Apr', 'Apr'], times: ['9:00 PM', '9:00 PM', '8:30 PM'] },
  es: { heading: 'Fechas', shows: '4 fechas', one: '1 fecha', tickets: 'Entradas', sold: 'Agotado', allDay: 'Todo el día', months: ['mar', 'mar', 'abr', 'abr'], times: ['9:00 p. m.', '9:00 p. m.', '8:30 p. m.'] },
} as const;

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: the Dates list: heading and count, one line per event, the button, sold out, no link`, async ({ page }) => {
    const L = DATES[lang];
    await openPublic(page, { blocks: [eventsBlock(tour())], lang });
    const list = dates(page);
    await expect(list).toHaveCount(1);
    await expect(list.locator('[data-dates-heading]')).toHaveText(L.heading);
    await expect(list.locator('[data-dates-count]')).toHaveText(L.shows);
    const rows = await rowsOf(list);
    expect(rows.map((r) => r.day), 'two digits').toEqual(['14', '21', '05', '12']);
    expect(rows.map((r) => r.month!.replace('.', '').toLowerCase())).toEqual(L.months.map((m) => m.toLowerCase()));
    expect(rows.map((r) => r.year), 'this year: no year').toEqual([null, null, null, null]);
    expect(rows.map((r) => r.title)).toEqual(['Monterrey', 'Guadalajara', 'Mexico City', 'Bogotá']);
    expect(rows.map((r) => plain(r.place)), 'the time first, a middle dot, then venue and city: the parts that exist').toEqual([
      `${L.times[0]} · Venue Name, Monterrey`, `${L.times[1]} · Venue Name`, `${L.times[2]} · Venue Name`, L.allDay,
    ]);
    expect(rows.map((r) => plain(r.time)), 'the dot stays with the time; a time alone has none').toEqual([
      `${L.times[0]} ·`, `${L.times[1]} ·`, `${L.times[2]} ·`, L.allDay,
    ]);
    expect(await list.locator('[data-dates-time]').evaluateAll((els) => els.map((el) => getComputedStyle(el).whiteSpace)), 'the time never breaks apart').toEqual(['nowrap', 'nowrap', 'nowrap', 'nowrap']);
    // The button: "Tickets", or the event's own label; sold out is words; no link is nothing.
    expect(rows.map((r) => r.button)).toEqual([L.tickets, 'RSVP', null, null]);
    expect(rows.map((r) => r.href)).toEqual([`${FIXTURE}/t1`, `${FIXTURE}/t2`, null, null]);
    expect(rows.map((r) => r.words)).toEqual([null, null, L.sold, null]);
    await expect(list.getByRole('link')).toHaveCount(2);
    const g = await list.evaluate((el) => {
      const cs = (sel: string) => getComputedStyle(el.querySelector(sel)!);
      const rowEls = [...el.querySelectorAll('[data-dates-row]')];
      return {
        upper: ['[data-dates-count]', '[data-dates-month]', '[data-dates-button]', '[data-dates-words]'].map((s) => cs(s).textTransform),
        box: [cs('[data-dates-button]').borderTopWidth, cs('[data-dates-words]').borderTopWidth],
        rules: [getComputedStyle(el.querySelector('ul')!).borderTopWidth, ...rowEls.map((r) => getComputedStyle(r).borderBottomWidth)],
        pictures: el.querySelectorAll('img, svg').length,
        right: rowEls.map((r) => r.lastElementChild!.className.includes('dates-text')),
      };
    });
    expect(g.upper).toEqual(['uppercase', 'uppercase', 'uppercase', 'uppercase']);
    expect(g.box, 'a box round the button, none round "Sold out"').toEqual(['2px', '0px']);
    expect(g.rules, '2px above, between and below').toEqual(['2px', '2px', '2px', '2px', '2px']);
    expect(g.pictures, 'no pin, no poster, no icon').toBe(0);
    expect(g.right, 'no ticket link: nothing at the right').toEqual([false, false, false, true]);

    // One show, and the creator's own heading.
    await openPublic(page, { blocks: [eventsBlock(tour().slice(0, 1), { display: 'ledger', heading: '  On the road  ' })], lang });
    await expect(dates(page).locator('[data-dates-heading]')).toHaveText('On the road');
    await expect(dates(page).locator('[data-dates-count]')).toHaveText(L.one);

    // An all-day event with a venue; an event with no date: the place alone, no dot.
    await openPublic(page, { blocks: [eventsBlock([
      { ...tour()[3], subtitle: 'Venue Name', style_json: { all_day: true, venue: 'Venue Name' } },
      { label: 'No date', subtitle: 'Venue Name, Monterrey', url: `${FIXTURE}/n` },
      { label: 'Nothing known', url: `${FIXTURE}/z` },
    ])], lang });
    const more = await rowsOf(dates(page));
    expect(more.map((r) => r.place && plain(r.place))).toEqual([`${L.allDay} · Venue Name`, 'Venue Name, Monterrey', null]);
    expect(more.map((r) => r.time && plain(r.time))).toEqual([`${L.allDay} ·`, null, null]);
  });
}

test('Dates list: the same events as the cards, in the same order; ended and archived stay out; another year shows; no poster', async ({ page }) => {
  const items: Row[] = [
    { label: 'Later', url: `${FIXTURE}/a`, starts_at: '2026-06-01T20:00:00+00:00' },
    { label: 'Sooner', url: `${FIXTURE}/b`, starts_at: '2026-03-05T20:00:00+00:00', image_url: PICTURE },
    { label: 'Pinned next year', url: `${FIXTURE}/c`, starts_at: '2027-01-09T20:00:00+00:00', style_json: { pinned: true } },
    { label: 'Over', url: `${FIXTURE}/d`, starts_at: '2026-02-10T20:00:00+00:00' },
    { label: 'Archived', url: `${FIXTURE}/e`, starts_at: '2026-07-01T20:00:00+00:00', archived_at: '2026-02-01T00:00:00+00:00' },
    { label: 'No date', url: `${FIXTURE}/f` },
  ];
  await openPublic(page, { blocks: [eventsBlock(items, 'Events')] });
  await expect(cards(page)).toHaveCount(1);
  const asCards = await cards(page).locator('p.two-lines.font-semibold').allTextContents();
  expect(asCards).toEqual(['Pinned next year', 'Sooner', 'Later', 'No date']);

  await openPublic(page, { blocks: [eventsBlock(items)] });
  const rows = await rowsOf(dates(page));
  expect(rows.map((r) => r.title), 'pinned first, then soonest; ended and archived are not shown').toEqual(asCards);
  expect(rows.map((r) => [r.day, r.year])).toEqual([['09', '2027'], ['05', null], ['01', null], [null, null]]);
  await expect(dates(page).locator('[data-dates-count]')).toHaveText('4 dates');
  await expect(dates(page).locator('img')).toHaveCount(0);
  await expect(page.getByLabel('View poster')).toHaveCount(0);

  // Only ended events: the block is not drawn at all, as with the cards.
  await openPublic(page, { blocks: [eventsBlock([items[3]]), textBlock('Still here', '')] });
  await expect(page.locator('[data-testid="events-block"]')).toHaveCount(0);
});

for (const [name, look, ink, accent] of [
  ['dark', { bg: '#0e0c09', text: '#ffffff' }, WHITE, GOLD],
  ['white', { bg: '#ffffff', text: '#0e0c09' }, DARK, DARK],
  ['full-screen photo', { style: 'full_bleed' }, WHITE, WHITE],
] as const) {
  test(`Dates list, ${name} page: long words fit at 360 and 390 in EN and ES, in the page's colours`, async ({ page }) => {
    const long: Row[] = [
      { label: 'An event title that is long enough to need a second line and then some more words after it', subtitle: 'A venue with a very long name that keeps going, Ciudad de México',
        url: `${FIXTURE}/long`, cta_label: 'Reserve your table now', starts_at: '2027-09-28T21:00:00+00:00', style_json: { venue: 'A venue with a very long name that keeps going', city: 'Ciudad de México' } },
      { label: 'Supercalifragilisticexpialidocious-Donaudampfschifffahrtsgesellschaft', subtitle: 'Short', url: `${FIXTURE}/word`, starts_at: '2026-12-31T23:30:00+00:00', style_json: { sold_out: true } },
      ...tour(),
    ];
    for (const lang of ['en', 'es'] as const) {
      for (const width of [360, 390]) {
        await page.setViewportSize({ width, height: 800 });
        await openPublic(page, { blocks: [eventsBlock(long, { display: 'ledger', heading: 'A heading of thirty characters' })], lang, ...look });
        const g = await dates(page).evaluate((el) => {
          const box = el.getBoundingClientRect();
          const all = [...el.querySelectorAll('*')].map((n) => n.getBoundingClientRect()).filter((r) => r.width > 0);
          const lines = (sel: string) => [...el.querySelectorAll(sel)].map((n) => Math.round(n.getBoundingClientRect().height / parseFloat(getComputedStyle(n).lineHeight)));
          const rows = [...el.querySelectorAll('[data-dates-row]')].map((r) => r.getBoundingClientRect().height);
          const color = (sel: string, prop = 'color') => getComputedStyle(el.querySelector(sel)!).getPropertyValue(prop);
          // The long event is next year: the list puts it last.
          const button = el.querySelector('[data-dates-button][href$="/long"]')!;
          const tall = button.closest('[data-dates-row]')!.getBoundingClientRect().height;
          return {
            tall,
            width: box.width,
            out: all.filter((r) => r.left < box.left - 0.5 || r.right > box.right + 0.5).length,
            titles: lines('[data-dates-title]'), places: lines('[data-dates-place]'),
            // Each time: in one piece (one box), on the first line of its place line, and inside it.
            times: [...el.querySelectorAll('[data-dates-time]')].map((n) => {
              const line = n.parentElement!.getBoundingClientRect(); const r = n.getBoundingClientRect();
              return n.getClientRects().length === 1 && r.top - line.top < parseFloat(getComputedStyle(n.parentElement!).lineHeight) / 2
                && Math.round(r.left - line.left) === 0 && r.right <= line.right + 0.5;
            }),
            buttonLines: Math.round(button.querySelector('span')!.getBoundingClientRect().height / parseFloat(getComputedStyle(button).lineHeight)),
            buttonCut: button.querySelector('span')!.scrollWidth > button.querySelector('span')!.clientWidth,
            rows,
            ink: [color('[data-dates-day]'), color('[data-dates-title]'), color('[data-dates-place]'), color('[data-dates-button]')],
            accent: [color('[data-dates-month]'), color('[data-dates-button]', 'border-top-color'), color('ul', 'border-top-color'), color('[data-dates-row]', 'border-bottom-color')],
            titleRoom: el.querySelector('[data-dates-title]')!.getBoundingClientRect().width,
          };
        });
        const at = `${lang} ${width}`;
        expect(g.width, at).toBe(width - 32);
        expect(g.out, `${at}: nothing past the block's edges`).toBe(0);
        expect(await noSideScroll(page), at).toBe(0);
        expect(Math.max(...g.titles), `${at}: a title takes two lines at most`).toBe(2);
        expect(Math.max(...g.places), `${at}: so does the place`).toBe(2);
        expect(g.times, `${at}: every time is whole and opens its line, so the cut falls on the place`).toEqual(g.times.map(() => true));
        expect(g.times.length, at).toBe(long.length);
        expect([g.buttonLines, g.buttonCut], `${at}: a long label stays on one line and is cut`).toEqual([1, true]);
        expect(g.tall, `${at}: the row grows`).toBeGreaterThan(Math.min(...g.rows) + 20);
        expect(g.titleRoom, `${at}: the title keeps room beside the button`).toBeGreaterThan(90);
        expect(g.ink, at).toEqual([ink, ink, ink, ink]);
        expect(g.accent, at).toEqual([accent, accent, accent, accent]);
      }
    }
  });
}

test('Dates list: the button opens the ticket link and counts one click; sold out is not a link; the keyboard reaches it', async ({ page, context }) => {
  const { clicks, world } = await openPublic(page, { blocks: [eventsBlock(tour())] });
  await context.route(`${FIXTURE}/**`, (route) => route.fulfill({ contentType: 'text/html', body: '<title>destination</title>' }));
  const list = dates(page);
  const first = world.items.find((i) => i.label === 'Monterrey')!;

  // The same link the card gives this event.
  const tab = context.waitForEvent('page');
  await list.locator('[data-dates-button]').first().click();
  expect((await tab).url()).toBe(`${FIXTURE}/t1`);
  await expect.poll(() => clicks.length).toBe(1);
  expect(JSON.stringify(clicks[0])).toContain(first.id);
  expect(JSON.stringify(clicks[0])).toContain(blockId(world, 'events'));

  // Sold out: words only. A tap goes nowhere and counts nothing.
  await list.locator('[data-dates-words]').click();
  await page.waitForTimeout(400);
  expect(context.pages()).toHaveLength(2);
  expect(clicks).toHaveLength(1);

  // Keyboard: Tab lands on each ticket button in turn, and Enter opens it.
  // (Tab is walked in Chromium only: WebKit's skips links, as Safari's does. Spec 111 does the same.)
  if (!isMobile()) {
    await list.locator('[data-dates-button]').first().focus();
    await page.keyboard.press('Tab');
    expect(await css(list.locator('[data-dates-button]').nth(1), 'outline-style'), 'a visible focus ring').not.toBe('none');
  } else {
    await list.locator('[data-dates-button]').nth(1).focus();
  }
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('RSVP');
  const second = context.waitForEvent('page');
  await page.keyboard.press('Enter');
  expect((await second).url()).toBe(`${FIXTURE}/t2`);
  await expect.poll(() => clicks.length).toBe(2);
});

test('Dates list: the page font reaches it, a one-weight font is never faked bold, and Free visitors get the cards', async ({ page }) => {
  await openPublic(page, { blocks: [eventsBlock(tour())] });
  for (const sel of ['[data-dates-heading]', '[data-dates-day]', '[data-dates-title]', '[data-dates-button]']) {
    expect(await css(dates(page).locator(sel).first(), 'font-family'), sel).toContain('DM Sans');
  }
  await openPublic(page, { blocks: [eventsBlock(tour())], font: 'anton' });
  for (const sel of ['[data-dates-heading]', '[data-dates-day]', '[data-dates-title]', '[data-dates-button]']) {
    const el = dates(page).locator(sel).first();
    expect(await css(el, 'font-family'), sel).toContain('Anton');
    expect(await css(el, 'font-synthesis-weight'), sel).toBe('none');
  }

  const html = async (title: unknown, plan: 'pro' | 'free') => {
    await openPublic(page, { blocks: [eventsBlock(tour(), title)], plan });
    await expect(cards(page)).toHaveCount(1);
    await expect(page.locator('[data-events-display]')).toHaveCount(0);
    return cards(page).evaluate((el) => el.outerHTML);
  };
  const today = await html('Events', 'pro');
  // ('stub' is Ticket stubs since TICKET.LOOK.1: spec 116.)
  for (const display of ['cards', 'nonsense']) expect(await html({ display, heading: 'x' }, 'pro'), display).toBe(today);
  expect(await html({ display: 'ledger', heading: 'Mine' }, 'free'), 'Free visitors get the cards').toBe(await html('Events', 'free'));
});

const EVENTS = {
  en: { block: 'Events', style: 'Style', cards: 'Cards', list: 'Dates list', heading: 'Heading (optional)', placeholder: 'Dates', posters: "Posters don't show in this style.", save: 'Save', upsell: 'Moving strip and Dates list with Pro' },
  es: { block: 'Eventos', style: 'Estilo', cards: 'Tarjetas', list: 'Lista de fechas', heading: 'Título (opcional)', placeholder: 'Fechas', posters: 'Los afiches no se muestran en este estilo.', save: 'Guardar', upsell: 'Texto en movimiento y Lista de fechas con Pro' },
} as const;
const eventsStyle = (page: Page, value: 'cards' | 'ledger') => panel(page).getByTestId(`events-style-${value}`);
const headingField = (page: Page) => panel(page).locator('#events-heading');
/** The canvas under the panel, visible or not: what the events block is drawn as right now. */
const canvasEvents = (page: Page) => page.evaluate(() => {
  const el = [...document.querySelectorAll('[data-testid="events-block"]')].find((e) => e.getBoundingClientRect().width > 0);
  return el ? { look: el.getAttribute('data-events-display') ?? 'cards', heading: el.querySelector('[data-dates-heading]')?.textContent ?? null } : null;
});
const blockWrites = (canvas: Canvas) => canvas.writes.filter((w) => w.table === 'blocks' && w.method === 'PATCH');

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: the events editor's Style and Heading: shown at once, saved into the title beside what is there`, async ({ page }) => {
    const L = EVENTS[lang];
    const items = tour();
    items[0].image_url = PICTURE;
    const canvas = await openCanvas(page, { blocks: [eventsBlock(items, { archiveCleanupDays: 60, other: 'keep' })], lang });
    expect((await canvasEvents(page))?.look).toBe('cards');
    await openEditor(page, L.block);
    const p = panel(page);
    await expect(p.locator('#events-style-label')).toHaveText(L.style);
    await expect(eventsStyle(page, 'cards')).toHaveText(L.cards);
    await expect(eventsStyle(page, 'ledger')).toHaveText(L.list);
    await expect(eventsStyle(page, 'cards')).toHaveAttribute('aria-pressed', 'true');
    // Cards: no Heading field and no line about posters.
    await expect(headingField(page)).toHaveCount(0);
    await expect(p.getByTestId('events-style-posters')).toHaveCount(0);
    await expect(save(page, L.save)).toBeDisabled();
    expect(await p.evaluate((el) => {
      const style = el.querySelector('#events-style-label')!.getBoundingClientRect().top;
      return [...el.querySelectorAll('button:not([data-testid^="events-style"]), input')].filter((n) => n.closest('.space-y-3')).every((n) => n.getBoundingClientRect().top > style);
    }), 'Style is above everything in the list').toBe(true);

    // Dates list: the Heading appears, the poster line says so, the canvas follows; nothing is saved.
    await eventsStyle(page, 'ledger').click();
    await expect(eventsStyle(page, 'ledger')).toHaveAttribute('aria-pressed', 'true');
    await expect(p.getByText(L.heading, { exact: true })).toBeVisible();
    await expect(headingField(page)).toHaveAttribute('placeholder', L.placeholder);
    await expect(headingField(page)).toHaveAttribute('maxlength', '30');
    await expect(p.getByTestId('events-style-posters')).toHaveText(L.posters);
    await expect.poll(async () => (await canvasEvents(page))?.look).toBe('ledger');
    await expect(save(page, L.save)).toBeEnabled();
    await headingField(page).fill('A heading that is far longer than thirty characters');
    expect(await headingField(page).inputValue()).toHaveLength(30);
    await headingField(page).fill('  On the road ');
    await expect.poll(async () => (await canvasEvents(page))?.heading).toBe('On the road');
    expect(await p.evaluate((el) => [...el.querySelectorAll('button, input, p, label')].every((n) => {
      const r = n.getBoundingClientRect(); const box = el.getBoundingClientRect();
      return r.width === 0 || (r.left >= box.left && r.right <= box.right + 0.5);
    })), 'nothing runs past the panel').toBe(true);
    expect(canvas.writes).toEqual([]);

    await save(page, L.save).click();
    await expect.poll(() => blockWrites(canvas).length).toBe(1);
    expect(JSON.parse(blockWrites(canvas)[0].body.title), 'merged: the cleanup window and the other key stay').toEqual({ archiveCleanupDays: 60, other: 'keep', display: 'ledger', heading: 'On the road' });
    await toastsGone(page);
    if (await panel(page).count()) await closePanel(page).catch(() => {});
    await expect(dates(page).locator('[data-dates-heading]')).toHaveText('On the road');
    await expect(dates(page).locator('img'), 'the poster is not drawn, and not changed').toHaveCount(0);
    expect(canvas.items.find((i) => i.label === 'Monterrey')!.image_url).toBe(PICTURE);
    // On the canvas the list stays inside its card.
    expect(await dates(page).evaluate((el) => {
      const card = el.closest('.rounded-2xl')!.getBoundingClientRect();
      return [...el.querySelectorAll('*')].every((n) => { const r = n.getBoundingClientRect(); return r.width === 0 || (r.left >= card.left && r.right <= card.right); });
    })).toBe(true);

    // Back to Cards: `display` goes, the heading stays saved, the field hides.
    await openEditor(page, L.block);
    await expect(eventsStyle(page, 'ledger')).toHaveAttribute('aria-pressed', 'true');
    await expect(headingField(page)).toHaveValue('On the road');
    await expect(save(page, L.save)).toBeDisabled();
    await eventsStyle(page, 'cards').click();
    await expect(headingField(page)).toHaveCount(0);
    await expect.poll(async () => (await canvasEvents(page))?.look).toBe('cards');
    await save(page, L.save).click();
    await expect.poll(() => blockWrites(canvas).length).toBe(2);
    expect(JSON.parse(blockWrites(canvas)[1].body.title)).toEqual({ archiveCleanupDays: 60, other: 'keep', heading: 'On the road' });
    expect(canvas.other, 'no other write').toEqual([]);
  });
}

test('the events editor: the title is written only when the Style or the Heading changed; Cancel drops an unsaved pick', async ({ page }) => {
  const canvas = await openCanvas(page, { blocks: [eventsBlock(tour(), 'Events')] });
  await openEditor(page, 'Events');
  // An event edit alone: its row is written, the block's plain title is left as it was born.
  await panel(page).getByText('Monterrey', { exact: true }).click();
  await panel(page).getByPlaceholder('Event title').fill('Monterrey, night two');
  await save(page).click();
  await expect.poll(() => canvas.writes.filter((w) => w.table === 'block_items').length).toBeGreaterThan(0);
  await toastsGone(page);
  expect(blockWrites(canvas), 'no title write').toEqual([]);
  expect(titleOf(canvas, 'events')).toBe('Events');

  // A pick that is cancelled never reaches the page.
  if (!(await panel(page).count())) await openEditor(page, 'Events');
  await eventsStyle(page, 'ledger').click();
  await expect.poll(async () => (await canvasEvents(page))?.look).toBe('ledger');
  await panel(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect.poll(async () => (await canvasEvents(page))?.look).toBe('cards');
  expect(blockWrites(canvas)).toEqual([]);

  // From a plain title the first save is the config alone.
  await expect(panel(page)).toHaveCount(0, { timeout: 15_000 });
  await openEditor(page, 'Events');
  await eventsStyle(page, 'ledger').click();
  await save(page).click();
  await expect.poll(() => blockWrites(canvas).length).toBe(1);
  expect(JSON.parse(blockWrites(canvas)[0].body.title)).toEqual({ display: 'ledger' });
});

test('Free: Dates list has a lock, a tap raises the upsell and writes nothing; a saved list stays picked, locked, and events stay editable', async ({ page }) => {
  if (isMobile()) await page.setViewportSize({ width: 390, height: 844 });
  for (const lang of ['en', 'es'] as const) {
    const L = EVENTS[lang];
    const canvas = await openCanvas(page, { blocks: [eventsBlock(tour(), 'Events')], plan: 'free', lang });
    await openEditor(page, L.block);
    await expect(eventsStyle(page, 'ledger').getByTestId('events-style-lock')).toHaveCount(1);
    await expect(eventsStyle(page, 'cards').getByTestId('events-style-lock')).toHaveCount(0);
    expect(await eventsStyle(page, 'ledger').locator('.truncate').evaluate((el) => el.scrollWidth <= el.clientWidth), 'the name fits beside its lock').toBe(true);
    await eventsStyle(page, 'ledger').click();
    await expect(toast(page).filter({ hasText: L.upsell }).first()).toBeVisible();
    await expect(eventsStyle(page, 'cards')).toHaveAttribute('aria-pressed', 'true');
    await expect(headingField(page)).toHaveCount(0);
    await expect(save(page, L.save)).toBeDisabled();
    expect((await canvasEvents(page))?.look).toBe('cards');
    expect(canvas.writes).toEqual([]);
  }

  // Lapsed: the list was saved on Pro.
  const canvas = await openCanvas(page, { blocks: [eventsBlock(tour(), { display: 'ledger', heading: 'Mine' })], plan: 'free' });
  expect((await canvasEvents(page))?.look, 'the canvas shows what visitors get').toBe('cards');
  await openEditor(page, 'Events');
  await expect(eventsStyle(page, 'ledger')).toHaveAttribute('aria-pressed', 'true');
  await expect(eventsStyle(page, 'ledger').getByTestId('events-style-lock')).toHaveCount(1);
  await expect(headingField(page)).toHaveValue('Mine');
  await expect(save(page)).toBeDisabled();
  await panel(page).getByText('Monterrey', { exact: true }).click();
  await panel(page).getByPlaceholder('Event title').fill('Still mine to edit');
  await save(page).click();
  await expect.poll(() => canvas.writes.filter((w) => w.table === 'block_items' && w.body?.label === 'Still mine to edit').length).toBe(1);
  expect(blockWrites(canvas), 'the saved choice is not rewritten').toEqual([]);
  expect(JSON.parse(titleOf(canvas, 'events')!)).toEqual({ display: 'ledger', heading: 'Mine' });
});

test('while the plan loads the Dates list is not locked and the saved one shows', async ({ page }) => {
  const canvas = await openCanvas(page, { blocks: [eventsBlock(tour())], plan: 'loading' });
  expect((await canvasEvents(page))?.look).toBe('ledger');
  await openEditor(page, 'Events');
  await expect(panel(page).getByTestId('events-style-lock')).toHaveCount(0);
  await expect(eventsStyle(page, 'ledger')).toHaveAttribute('aria-pressed', 'true');
  canvas.releasePlan();
  await page.waitForTimeout(800);
  await expect(panel(page).getByTestId('events-style-lock')).toHaveCount(0);
  expect((await canvasEvents(page))?.look).toBe('ledger');
});

// ════════════════════════════════════════════════════════════════════════════
// PIECE 3 — Featured link (Song rows only)
// ════════════════════════════════════════════════════════════════════════════

const SPOTIFY = 'https://open.spotify.com/track/fixture';
/** Four links; the second is the featured one. */
const songs = (): Row[] => [
  { label: 'Tour 2026', url: `${FIXTURE}/tour`, badge: 'Tickets' },
  { label: 'Song Title', url: SPOTIFY, badge: 'New single', subtitle: 'Listen now, 3:42', image_url: PICTURE, style_json: { card: 'featured', icon_color: 'white' } },
  { label: 'Official Merch', url: `${FIXTURE}/shop`, badge: 'Shop' },
  { label: 'Live Session', url: `${FIXTURE}/live`, badge: 'YouTube' },
];
const linksBlock = (items: Row[], display = 'index', more: Row = {}): FixtureBlock =>
  ({ type: 'links', title: display === 'buttons' ? null : { display, ...more }, items });
/** Song rows on the page or the canvas (never the link editor's preview). */
const rowsRoot = (page: Page) => shown(page, '[data-link-style="index"]:not([data-testid="link-style-preview"] *)');
const card = (page: Page) => rowsRoot(page).locator('[data-link-featured]');
const preview = (page: Page) => panel(page).getByTestId('link-style-preview');
const saveLink = (page: Page) => panel(page).getByTestId('link-detail-save');
const feature = (page: Page) => panel(page).getByTestId('link-feature');
const itemOf = (world: World, label: string) => world.items.find((i) => i.label === label)!;
/** What Song rows draws: the card's title, then each row's number and title. */
const drawnRows = (scope: Locator) => scope.evaluate((el) => ({
  card: el.querySelector('[data-link-featured] [data-link-title]')?.textContent ?? null,
  rows: [...el.querySelectorAll('a:not(.featured-link)')].map((a) => `${a.querySelector('[data-link-number]')?.textContent} ${a.querySelector('[data-link-title]')?.textContent}`),
  cardFirst: !el.querySelector('[data-link-featured]') || el.firstElementChild!.hasAttribute('data-link-featured'),
}));
async function openLink(page: Page, title: string) {
  await rowsRoot(page).locator('[data-link-title]').filter({ hasText: new RegExp(`^${title}$`) }).click();
  await expect(saveLink(page)).toBeVisible();
  await expect.poll(() => panel(page).evaluate((el) => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
}
const itemWrites = (canvas: Canvas) => canvas.writes.filter((w) => w.table === 'block_items');

test('Song rows: the featured link is drawn first as the card, the rest are rows from 01; the first of several wins; other styles ignore it', async ({ page }) => {
  // A phone: wider than 768 the page sits in a scaled stage, and sizes read small.
  await page.setViewportSize({ width: 390, height: 844 });
  await openPublic(page, { blocks: [linksBlock(songs())] });
  expect(await drawnRows(rowsRoot(page))).toEqual({ card: 'Song Title', rows: ['01 Tour 2026', '02 Official Merch', '03 Live Session'], cardFirst: true });
  const g = await card(page).evaluate((el) => {
    const a = el.querySelector('a')!;
    const box = (sel: string) => { const r = a.querySelector(sel)!.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
    const cs = (sel: string) => getComputedStyle(a.querySelector(sel)!);
    const root = el.parentElement!.getBoundingClientRect();
    const r = a.getBoundingClientRect();
    return {
      links: el.querySelectorAll('a, button, [role="link"]').length, href: a.getAttribute('href'),
      full: [Math.round(r.left - root.left), Math.round(root.right - r.right)],
      corners: getComputedStyle(a).borderRadius, fill: getComputedStyle(a).backgroundColor, ink: getComputedStyle(a).color,
      picture: box('[data-featured-picture]'), button: box('[data-featured-button]'), round: parseFloat(cs('[data-featured-button]').borderRadius) >= 22,
      buttonColours: [cs('[data-featured-button]').backgroundColor, cs('[data-featured-button]').color], icon: a.querySelector('[data-featured-button]')!.getAttribute('data-featured-button'),
      label: [a.querySelector('[data-link-label]')!.textContent, cs('[data-link-label]').textTransform],
      subtitle: a.querySelector('[data-link-subtitle]')!.textContent,
      order: ['[data-featured-picture]', '.featured-text', '[data-featured-button]'].map((s) => Math.round(a.querySelector(s)!.getBoundingClientRect().left)),
      gap: Math.round(el.parentElement!.querySelector('.featured-rows')!.getBoundingClientRect().top - r.bottom),
    };
  });
  expect(g.links, 'the whole card is one link').toBe(1);
  expect(g.href).toBe(SPOTIFY);
  expect(g.full, 'as wide as the rows').toEqual([0, 0]);
  expect(g.corners, 'square corners').toBe('0px');
  expect([g.fill, g.ink], 'the button fill colour, and the page\'s own colour, which reads on it').toEqual([GOLD, DARK]);
  expect(g.picture).toEqual([72, 72]);
  expect([g.button, g.round]).toEqual([[44, 44], true]);
  expect(g.buttonColours, 'the button is the card turned inside out').toEqual([DARK, GOLD]);
  expect(g.icon).toBe('play');
  expect(g.label).toEqual(['New single', 'uppercase']);
  expect(g.subtitle).toBe('Listen now, 3:42');
  expect(g.order[0] < g.order[1] && g.order[1] < g.order[2], 'picture, words, button').toBe(true);
  expect(g.gap).toBeGreaterThan(12);

  // Last in the order, it is still drawn first.
  const last = songs(); last.push(last.splice(1, 1)[0]);
  await openPublic(page, { blocks: [linksBlock(last)] });
  expect(await drawnRows(rowsRoot(page))).toEqual({ card: 'Song Title', rows: ['01 Tour 2026', '02 Official Merch', '03 Live Session'], cardFirst: true });

  // Two carry the value: the first in order is the card, the other is a row.
  const two = songs(); two[3].style_json = { card: 'featured' };
  await openPublic(page, { blocks: [linksBlock(two)] });
  expect(await drawnRows(rowsRoot(page))).toEqual({ card: 'Song Title', rows: ['01 Tour 2026', '02 Official Merch', '03 Live Session'], cardFirst: true });

  // Alone, it is the whole block: no rows, no line.
  await openPublic(page, { blocks: [linksBlock([songs()[1]])] });
  expect(await drawnRows(rowsRoot(page))).toEqual({ card: 'Song Title', rows: [], cardFirst: true });
  await expect(rowsRoot(page).locator('.featured-rows')).toHaveCount(0);

  // The other styles draw it as one of their own, in its place.
  for (const display of ['wallet', 'grouped', 'buttons']) {
    await openPublic(page, { blocks: [linksBlock(songs(), display)] });
    await expect(page.locator('[data-link-featured], .featured-link'), display).toHaveCount(0);
    const order = await page.locator('.pb-20 > section').first().evaluate((el) => [...el.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')));
    expect(order.indexOf(SPOTIFY), `${display}: second, as saved`).toBe(1);
    expect(order, `${display}: all four, none set apart`).toHaveLength(4);
  }
});

for (const [name, look] of [['dark', { bg: '#0e0c09', text: '#ffffff' }], ['white', { bg: '#ffffff', text: '#0e0c09' }], ['full-screen photo', { style: 'full_bleed' }]] as const) {
  test(`the featured card, ${name} page: long words fit at 360 and 390; no picture, no box`, async ({ page }) => {
    const long: Row = {
      label: 'A song title that is long enough to need a second line and then keeps going well past it', badge: 'Twenty characters ok', is_adult: true,
      subtitle: 'A subtitle that is far too long to fit on the one line it is given here', url: SPOTIFY, image_url: PICTURE, style_json: { card: 'featured' },
    };
    for (const width of [360, 390]) {
      for (const picture of [true, false]) {
        await page.setViewportSize({ width, height: 800 });
        await openPublic(page, { blocks: [linksBlock([{ ...long, image_url: picture ? PICTURE : null }, ...songs().slice(2)])], ...look });
        const g = await card(page).evaluate((el) => {
          const a = el.querySelector('a')!;
          const r = a.getBoundingClientRect();
          const lines = (sel: string) => { const n = a.querySelector(sel)!; return Math.round(n.getBoundingClientRect().height / parseFloat(getComputedStyle(n).lineHeight)); };
          return {
            width: r.width,
            out: [...a.querySelectorAll('*')].map((n) => n.getBoundingClientRect()).filter((b) => b.width > 0 && (b.left < r.left - 0.5 || b.right > r.right + 0.5 || b.top < r.top - 0.5 || b.bottom > r.bottom + 0.5)).length,
            title: lines('[data-link-title]'), subtitle: lines('[data-link-subtitle]'), label: lines('[data-link-label]'),
            labelText: a.querySelector('[data-link-label]')!.textContent,
            picture: a.querySelectorAll('[data-featured-picture]').length,
            textLeft: Math.round(a.querySelector('.featured-text')!.getBoundingClientRect().left - r.left),
            textWidth: a.querySelector('.featured-text')!.getBoundingClientRect().width,
            button: [Math.round(a.querySelector('[data-featured-button]')!.getBoundingClientRect().width), Math.round(a.querySelector('[data-featured-button]')!.getBoundingClientRect().height)],
            href: a.getAttribute('href'),
          };
        });
        const at = `${width} ${picture ? 'with' : 'without'} a picture`;
        expect(g.width, at).toBe(width - 32);
        expect(g.out, `${at}: nothing past the card`).toBe(0);
        expect(await noSideScroll(page), at).toBe(0);
        expect([g.title, g.subtitle, g.label], `${at}: title two lines, subtitle one, label one`).toEqual([2, 1, 1]);
        expect(g.labelText, 'the same 18+ composition as a row').toBe('18+ · Twenty characters ok');
        expect(g.href, 'an 18+ link has no address to leave by').toBeNull();
        expect(g.picture, at).toBe(picture ? 1 : 0);
        expect(g.button, at).toEqual([44, 44]);
        if (picture) expect(g.textLeft, at).toBeGreaterThan(72);
        else { expect(g.textLeft, `${at}: the text takes the space`).toBeLessThan(20); expect(g.textWidth).toBeGreaterThan(width - 32 - 100); }
      }
    }
  });
}

test('the featured card: Play for a player link, an arrow for any other; its own colour and gradient; the picture as it was framed', async ({ page }) => {
  const one = (more: Row): FixtureBlock[] => [linksBlock([{ ...songs()[1], ...more }])];
  const button = () => card(page).locator('[data-featured-button]');
  for (const [url, icon] of [[SPOTIFY, 'play'], ['https://www.youtube.com/watch?v=fixture', 'play'], ['https://music.apple.com/us/album/fixture', 'play'],
    [`${FIXTURE}/shop`, 'arrow'], ['https://www.instagram.com/fixture', 'arrow']] as const) {
    await openPublic(page, { blocks: one({ url }) });
    await expect(button(), url).toHaveAttribute('data-featured-button', icon);
    await expect(button().locator('svg')).toHaveCount(1);
  }
  // The link's own colour: the fill. The dark page's colour does not read on it, so the text is white.
  await openPublic(page, { blocks: one({ bg_color: '#112233' }) });
  expect([await css(card(page).locator('a'), 'background-color'), await css(card(page).locator('a'), 'color')]).toEqual(['rgb(17, 34, 51)', WHITE]);
  expect([await css(button(), 'background-color'), await css(button(), 'color')]).toEqual([WHITE, 'rgb(17, 34, 51)']);
  // Its own title colour, and a gradient.
  await openPublic(page, { blocks: one({ title_color: '#ff0000', style_json: { card: 'featured', bg_gradient: { from: '#000000', to: '#333333' } } }) });
  expect(await css(card(page).locator('a'), 'background-image')).toContain('linear-gradient');
  expect(await css(card(page).locator('[data-link-title]'), 'color')).toBe('rgb(255, 0, 0)');
  // The picture: filled by default, whole on its background when it was set to Fit, the saved window when cropped.
  await expect(card(page).locator('[data-featured-picture]')).toHaveAttribute('data-featured-picture', 'cover');
  await openPublic(page, { blocks: one({ style_json: { card: 'featured', fit: 'contain', fit_bg: '#123456' } }) });
  await expect(card(page).locator('[data-featured-picture]')).toHaveAttribute('data-featured-picture', 'fit');
  expect(await css(card(page).locator('[data-featured-picture]'), 'background-color')).toBe('rgb(18, 52, 86)');
  expect(await css(card(page).locator('[data-featured-picture] img'), 'object-fit')).toBe('contain');
  await openPublic(page, { blocks: one({ style_json: { card: 'featured', crop: { x: 10, y: 10, w: 40, h: 60 }, crop_aspect: 1 } }) });
  await expect(card(page).locator('[data-featured-picture]')).toHaveAttribute('data-featured-picture', 'crop');
  const img = await card(page).locator('[data-featured-picture] img').evaluate((el) => { const r = el.getBoundingClientRect(); return [r.width > 72, r.height > 72]; });
  expect(img, 'the window is zoomed into').toEqual([true, true]);
});

const YELLOW = 'rgb(255, 214, 10)', BLACK = 'rgb(0, 0, 0)';
/** The card's colours: [fill, text], [button fill, icon], and the three texts (they all take the card's). */
const cardInk = (scope: Locator) => scope.evaluate((a) => {
  const cs = (sel: string) => getComputedStyle(a.querySelector(sel)!);
  return {
    card: [getComputedStyle(a).backgroundColor, getComputedStyle(a).color],
    button: [cs('[data-featured-button]').backgroundColor, cs('[data-featured-button]').color],
    words: [...new Set(['[data-link-label]', '[data-link-title]', '[data-link-subtitle]'].map((sel) => cs(sel).color))],
  };
});

test('the featured card\'s text takes the page\'s colour on a plain-colour page where it reads; its own title colour first; else dark or white', async ({ page }) => {
  const poster = { bg: '#FFD60A', text: '#000000', fill: '#000000' } as const;
  const a = () => card(page).locator('a');
  // The poster: a yellow page, a black button colour. Yellow words, a yellow button, a black icon.
  await openPublic(page, { blocks: [linksBlock(songs())], ...poster });
  expect(await cardInk(a())).toEqual({ card: [BLACK, YELLOW], button: [YELLOW, BLACK], words: [YELLOW] });

  // The link's own title colour comes first; the button follows it.
  await openPublic(page, { blocks: [linksBlock([{ ...songs()[1], title_color: '#ff0000' }])], ...poster });
  expect(await cardInk(a())).toEqual({ card: [BLACK, 'rgb(255, 0, 0)'], button: ['rgb(255, 0, 0)', BLACK], words: ['rgb(255, 0, 0)'] });

  // The link's own fill is the one measured: yellow reads on navy, not on white.
  await openPublic(page, { blocks: [linksBlock([{ ...songs()[1], bg_color: '#112233' }])], ...poster });
  expect(await cardInk(a())).toEqual({ card: ['rgb(17, 34, 51)', YELLOW], button: [YELLOW, 'rgb(17, 34, 51)'], words: [YELLOW] });
  await openPublic(page, { blocks: [linksBlock([{ ...songs()[1], bg_color: '#ffffff' }])], ...poster });
  expect(await cardInk(a()), 'under 4.5:1: dark or white, as before').toEqual({ card: [WHITE, DARK], button: [DARK, WHITE], words: [DARK] });
  // A gradient has to read at both ends.
  const grad = (from: string, to: string) => ({ style_json: { card: 'featured', bg_gradient: { from, to } } });
  await openPublic(page, { blocks: [linksBlock([{ ...songs()[1], ...grad('#000000', '#333333') }])], ...poster });
  expect((await cardInk(a())).card[1]).toBe(YELLOW);
  await openPublic(page, { blocks: [linksBlock([{ ...songs()[1], ...grad('#000000', '#ffffff') }])], ...poster });
  expect((await cardInk(a())).card[1], 'one end too light').not.toBe(YELLOW);

  // A white page with the gold button colour: white does not read on gold, so the text stays dark.
  await openPublic(page, { blocks: [linksBlock(songs())], bg: '#ffffff', text: '#0e0c09' });
  expect(await cardInk(a())).toEqual({ card: [GOLD, DARK], button: [DARK, GOLD], words: [DARK] });

  // A full-screen photo page has no colour of its own: dark or white, as before.
  await openPublic(page, { blocks: [linksBlock(songs())], ...poster, style: 'full_bleed' });
  expect(await cardInk(a())).toEqual({ card: [BLACK, WHITE], button: [WHITE, BLACK], words: [WHITE] });
});

test('the featured card\'s page colour shows on the canvas and in the link editor\'s preview', async ({ page }) => {
  await openCanvas(page, { blocks: [linksBlock(songs())], bg: '#FFD60A', text: '#000000', fill: '#000000' });
  expect(await cardInk(card(page).locator('a'))).toEqual({ card: [BLACK, YELLOW], button: [YELLOW, BLACK], words: [YELLOW] });
  await card(page).locator('[data-link-title]').click();
  await expect(saveLink(page)).toBeVisible();
  await expect(preview(page).locator('.featured-link')).toHaveCount(1);
  expect(await cardInk(preview(page).locator('.featured-link')), 'the preview draws the same card').toEqual({ card: [BLACK, YELLOW], button: [YELLOW, BLACK], words: [YELLOW] });
});

test('the featured card is one link: a tap opens it and counts one click; an 18+ one asks first; the keyboard opens it', async ({ page, context }) => {
  const { clicks, world } = await openPublic(page, { blocks: [linksBlock(songs())] });
  await context.route((url) => url.href.startsWith(SPOTIFY) || url.href.startsWith(FIXTURE), (route) => route.fulfill({ contentType: 'text/html', body: '<title>destination</title>' }));
  const tab = context.waitForEvent('page');
  await card(page).locator('[data-featured-button]').click();
  expect((await tab).url()).toBe(SPOTIFY);
  await expect.poll(() => clicks.length).toBe(1);
  expect(JSON.stringify(clicks[0])).toContain(itemOf(world, 'Song Title').id);
  expect(JSON.stringify(clicks[0])).toContain(blockId(world, 'links'));
  // A row counts the same way, with its own id.
  const second = context.waitForEvent('page');
  await rowsRoot(page).locator('[data-link-title]').filter({ hasText: 'Tour 2026' }).click();
  await second;
  await expect.poll(() => clicks.length).toBe(2);
  expect(JSON.stringify(clicks[1])).toContain(itemOf(world, 'Tour 2026').id);

  const gated = songs(); gated[1].is_adult = true;
  await openPublic(page, { blocks: [linksBlock(gated)] });
  const link = card(page).getByRole('link');
  await expect(link).toHaveCount(1);
  expect(await link.getAttribute('href')).toBeNull();
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog').or(page.getByRole('alertdialog')).first()).toBeVisible();
});

test('the featured card: its own font, the page font when it is everywhere, no faked bold; Free visitors get buttons', async ({ page }) => {
  await openPublic(page, { blocks: [linksBlock(songs())] });
  for (const sel of ['[data-link-label]', '[data-link-title]', '[data-link-subtitle]']) expect(await css(card(page).locator(sel), 'font-family'), sel).toContain('DM Sans');
  await openPublic(page, { blocks: [linksBlock(songs())], font: 'anton' });
  for (const sel of ['[data-link-label]', '[data-link-title]', '[data-link-subtitle]']) {
    expect(await css(card(page).locator(sel), 'font-family'), sel).toContain('Anton');
    expect(await css(card(page).locator(sel), 'font-synthesis-weight'), sel).toBe('none');
  }
  // Type sizes come from classes, not from the elements.
  expect(await card(page).locator('a').evaluate((a) => [...a.querySelectorAll('span')].some((s) => /font-size|line-height/.test(s.getAttribute('style') ?? '')))).toBe(false);

  const html = async (items: Row[]) => {
    await openPublic(page, { blocks: [linksBlock(items)], plan: 'free' });
    await expect(page.locator('[data-link-style], [data-link-featured]')).toHaveCount(0);
    return page.locator('.pb-20 > section').first().evaluate((el) => el.innerHTML);
  };
  const plain = songs(); plain[1].style_json = { icon_color: 'white' };
  expect(await html(songs()), 'on Free the value changes nothing').toBe(await html(plain));
});

const LINK = {
  en: { feature: 'Feature this link at the top', right: 'Label on the right (optional)', label: 'Label (optional)', subtitle: 'Subtitle (optional)', picture: 'Picture (optional)', replace: 'Replace', remove: 'Remove', add: 'Add photo', title: 'Title', background: 'Background', color: /customize color/i },
  es: { feature: 'Destacar este enlace arriba', right: 'Etiqueta a la derecha (opcional)', label: 'Etiqueta (opcional)', subtitle: 'Subtítulo (opcional)', picture: 'Foto (opcional)', replace: 'Reemplazar', remove: 'Quitar', add: 'Agregar foto', title: 'Título', background: 'Fondo', color: /personalizar color/i },
} as const;

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: the link editor's switch: on shows the card and its fields; saving it takes the value off the other link`, async ({ page }) => {
    if (isMobile()) await page.setViewportSize({ width: 390, height: 844 });
    const L = LINK[lang];
    const canvas = await openCanvas(page, { blocks: [linksBlock(songs())], lang });
    await openLink(page, 'Official Merch');
    const p = panel(page);
    // Off: today's Song rows editor, and the row's own number (the card is not counted).
    await expect(p.getByText(L.feature, { exact: true })).toBeVisible();
    await expect(feature(page)).toHaveAttribute('aria-checked', 'false');
    await expect(p.getByText(L.right, { exact: true })).toBeVisible();
    await expect(p.getByText(L.label, { exact: true })).toHaveCount(0);
    await expect(p.getByTestId('link-subtitle')).toHaveCount(0);
    await expect(p.getByTestId('link-picture')).toHaveCount(0);
    await expect(preview(page).locator('[data-link-number]')).toHaveText('02');
    await expect(preview(page).locator('.featured-link')).toHaveCount(0);
    await p.getByRole('button', { name: L.color }).click();
    await expect(p.getByRole('button', { name: L.background, exact: true })).toHaveCount(0);
    await p.getByRole('button', { name: L.color }).click();
    await expect(saveLink(page)).toBeDisabled();

    // On: the preview is the card; the label loses "on the right"; Subtitle and Picture appear.
    await feature(page).click();
    await expect(feature(page)).toHaveAttribute('aria-checked', 'true');
    await expect(preview(page).locator('.featured-link [data-link-title]')).toHaveText('Official Merch');
    await expect(preview(page).locator('[data-link-number]')).toHaveCount(0);
    await expect(p.getByText(L.label, { exact: true })).toBeVisible();
    await expect(p.getByText(L.right, { exact: true })).toHaveCount(0);
    await expect(p.getByText(L.subtitle, { exact: true })).toBeVisible();
    await expect(p.getByText(L.picture, { exact: true })).toBeVisible();
    await expect(p.getByTestId('link-picture').getByRole('button')).toHaveText([L.add]);
    await expect(p.getByText(/fit|framing|adjust|encuadr|ajustar/i), 'no framing tool here').toHaveCount(0);
    await p.getByTestId('link-subtitle').fill('Shirts and vinyl');
    await expect(preview(page).locator('[data-link-subtitle]')).toHaveText('Shirts and vinyl');
    await expect(preview(page).locator('[data-featured-button]'), 'a shop link gets the arrow').toHaveAttribute('data-featured-button', 'arrow');
    await p.getByRole('button', { name: L.color }).click();
    await expect(p.getByRole('button', { name: L.title, exact: true })).toHaveCount(1);
    await expect(p.getByRole('button', { name: L.background, exact: true })).toHaveCount(1);
    await p.getByRole('button', { name: L.color }).click();
    // In order, one under the other, inside the panel.
    const tops = await p.evaluate((el, names) => names.map((name) => {
      const node = [...el.querySelectorAll('label, span, button')].find((n) => n.textContent?.trim() === name);
      return node ? Math.round(node.getBoundingClientRect().top) : -1;
    }), [L.label, L.feature, L.subtitle, L.picture]);
    expect(tops.every((t, i) => t > 0 && (i === 0 || t > tops[i - 1])), `label, switch, subtitle, picture: ${tops}`).toBe(true);
    expect(await p.evaluate((el) => [...el.querySelectorAll('button, input, label, [role="switch"]')].every((n) => {
      const r = n.getBoundingClientRect(); const box = el.getBoundingClientRect();
      return r.width === 0 || (r.left >= box.left && r.right <= box.right + 0.5);
    })), 'nothing runs past the panel').toBe(true);
    expect(canvas.writes).toEqual([]);

    // Save: this link is featured, and the one that was loses the value and nothing else.
    await saveLink(page).click();
    await expect.poll(() => itemWrites(canvas).length).toBe(2);
    const [mine, other] = itemWrites(canvas);
    expect([mine.method, mine.id]).toEqual(['PATCH', itemOf(canvas, 'Official Merch').id]);
    expect(mine.body).toMatchObject({ label: 'Official Merch', subtitle: 'Shirts and vinyl', badge: 'Shop', style_json: { card: 'featured' }, image_url: null, order_index: 2 });
    expect('size' in mine.body).toBe(false);
    expect([other.method, other.id, other.body]).toEqual(['PATCH', itemOf(canvas, 'Song Title').id, { style_json: { icon_color: 'white' } }]);
    expect(itemOf(canvas, 'Song Title'), 'its subtitle and picture stay saved').toMatchObject({ subtitle: 'Listen now, 3:42', image_url: PICTURE });
    expect(canvas.reorders, 'the order is not touched').toEqual([]);
    expect(canvas.other).toEqual([]);
    await toastsGone(page);
    if (await panel(page).count()) await closePanel(page).catch(() => {});
    await expect.poll(async () => (await drawnRows(rowsRoot(page)))).toEqual({ card: 'Official Merch', rows: ['01 Tour 2026', '02 Song Title', '03 Live Session'], cardFirst: true });
  });
}

test('the link editor: switching the feature off gives back the Song rows editor and keeps subtitle and picture saved; Replace and Remove', async ({ page }) => {
  const canvas = await openCanvas(page, { blocks: [linksBlock(songs())] });
  await card(page).locator('[data-link-title]').click();
  await expect(saveLink(page)).toBeVisible();
  const p = panel(page);
  await expect(feature(page)).toHaveAttribute('aria-checked', 'true');
  await expect(p.getByTestId('link-subtitle')).toHaveValue('Listen now, 3:42');
  await expect(p.getByTestId('link-picture').getByRole('button')).toHaveText(['Replace', 'Remove']);
  await expect(p.getByTestId('link-picture').locator('img')).toHaveAttribute('src', PICTURE);
  await expect(preview(page).locator('[data-featured-picture]')).toHaveCount(1);
  // Replace opens the existing uploader's file picker.
  const chooser = page.waitForEvent('filechooser');
  await p.getByTestId('link-picture').getByRole('button', { name: 'Replace' }).click();
  expect((await chooser).isMultiple()).toBe(false);

  // Off: a row again, with the number it would have; the two fields go, their values stay.
  await feature(page).click();
  await expect(preview(page).locator('.featured-link')).toHaveCount(0);
  await expect(preview(page).locator('[data-link-number]')).toHaveText('02');
  await expect(p.getByText('Label on the right (optional)', { exact: true })).toBeVisible();
  await expect(p.getByTestId('link-subtitle')).toHaveCount(0);
  await expect(p.getByTestId('link-picture')).toHaveCount(0);
  await saveLink(page).click();
  await expect.poll(() => itemWrites(canvas).length).toBe(1);
  const off = itemWrites(canvas)[0];
  expect(off.body).toMatchObject({ label: 'Song Title', subtitle: 'Listen now, 3:42', style_json: { icon_color: 'white' } });
  expect('image_url' in off.body, 'the picture is not written: it stays as saved').toBe(false);
  expect(itemOf(canvas, 'Song Title').image_url).toBe(PICTURE);
  await toastsGone(page);

  // On again, and Remove: the box goes from the preview, and Save clears the picture.
  await feature(page).click();
  await p.getByTestId('link-picture').getByRole('button', { name: 'Remove' }).click();
  await expect(preview(page).locator('[data-featured-picture]')).toHaveCount(0);
  await expect(p.getByTestId('link-picture').getByRole('button')).toHaveText(['Add photo']);
  await saveLink(page).click();
  await expect.poll(() => itemWrites(canvas).length).toBe(2);
  expect(itemWrites(canvas)[1].body).toMatchObject({ image_url: null, style_json: { icon_color: 'white', card: 'featured' } });
  expect(canvas.other).toEqual([]);
});

test('the other link styles have no switch, and saving a link there keeps the value', async ({ page }) => {
  for (const display of ['wallet', 'grouped', 'buttons']) {
    const canvas = await openCanvas(page, { blocks: [linksBlock(songs(), display)] });
    await expect(shown(page, '[data-link-featured]'), display).toHaveCount(0);
    const title = display === 'buttons' ? shown(page, '.lb-title').filter({ hasText: 'Song Title' }).first() : shown(page, '[data-link-title], [data-wallet-headline]').filter({ hasText: 'Song Title' }).first();
    await title.click();
    await expect(saveLink(page), display).toBeVisible();
    await expect(feature(page), display).toHaveCount(0);
    await expect(panel(page).getByText('Feature this link at the top'), display).toHaveCount(0);
    await panel(page).locator('input[value="Song Title"]').fill('Song Title, again');
    await saveLink(page).click();
    await expect.poll(() => itemWrites(canvas).length, display).toBeGreaterThan(0);
    expect(itemWrites(canvas)[0].body.style_json, `${display}: the value is not deleted`).toMatchObject({ card: 'featured', icon_color: 'white' });
    await toastsGone(page);
  }
});

test('canvas: the card has the X and tap to edit and no grip; the rows reorder around it and it stays the featured one', async ({ page }) => {
  const canvas = await openCanvas(page, { blocks: [linksBlock(songs())] });
  const root = rowsRoot(page);
  expect(await drawnRows(root)).toEqual({ card: 'Song Title', rows: ['01 Tour 2026', '02 Official Merch', '03 Live Session'], cardFirst: true });
  await expect(card(page).getByRole('button', { name: /reorder/i }), 'no grip on the card').toHaveCount(0);
  await expect(card(page).getByRole('button', { name: /remove link/i })).toHaveCount(1);
  const grips = root.getByRole('button', { name: /reorder/i });
  await expect(grips).toHaveCount(3);
  await expect(root.getByRole('button', { name: /remove link/i })).toHaveCount(4);
  await expect(shown(page, 'button').filter({ hasText: /^\+ Add link$/i })).toHaveCount(1);
  expect(await card(page).evaluate((el) => {
    const box = el.closest('.rounded-2xl')!.getBoundingClientRect(); const r = el.querySelector('a')!.getBoundingClientRect();
    return r.left >= box.left && r.right <= box.right;
  }), 'inside its block card').toBe(true);

  // The first row goes down one: the featured link keeps its place (second) in the saved order.
  await grips.nth(0).focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await expect.poll(() => canvas.reorders.length).toBe(1);
  const id = (label: string) => itemOf(canvas, label).id;
  expect(canvas.reorders[0]).toEqual({ p_block_id: blockId(canvas, 'links'), p_ids: [id('Official Merch'), id('Song Title'), id('Tour 2026'), id('Live Session')] });
  await expect.poll(async () => (await drawnRows(root)).rows).toEqual(['01 Official Merch', '02 Tour 2026', '03 Live Session']);
  expect((await drawnRows(root)).card, 'still the featured one').toBe('Song Title');
  expect(itemWrites(canvas), 'a reorder writes no link').toEqual([]);

  // The X asks first; a tap on the card opens its editor.
  await card(page).getByRole('button', { name: /remove link/i }).click();
  await expect(card(page).getByText('Remove this link?')).toBeVisible();
  await card(page).getByRole('button', { name: 'Cancel' }).click();
  await card(page).locator('[data-link-title]').click();
  await expect(saveLink(page)).toBeVisible();
  await expect(panel(page).locator('input[value="Song Title"]')).toHaveCount(1);
  await expect(feature(page)).toHaveAttribute('aria-checked', 'true');
});

// ════════════════════════════════════════════════════════════════════════════
// Styles and snapshots keep all three (a Layout: scripts/tpl-apply.test.mjs)
// ════════════════════════════════════════════════════════════════════════════

test('a gallery Style keeps the strip, the Dates list and the featured link; a snapshot carries them and puts them back', async ({ page }) => {
  const stripTitle = { heading: '', body: 'New single out now\nOn every platform', ...STYLES, display: 'ticker' };
  const datesTitle = { archiveCleanupDays: 30, display: 'ledger', heading: 'On the road' };
  const canvas = await openCanvas(page, { blocks: [{ type: 'text', title: stripTitle }, linksBlock(songs(), 'index', { heading: 'keep' }), eventsBlock(tour(), datesTitle)] });
  const ids = { text: blockId(canvas, 'text'), links: blockId(canvas, 'links'), events: blockId(canvas, 'events') };
  const menu = () => page.getByRole('button', { name: /^edit profile$/i }).filter({ visible: true }).first().click();
  await menu();
  await panel(page).getByRole('button', { name: /template gallery/i }).click();
  await page.getByTestId('gallery-tab-styles').click();
  const neon = page.locator('div.grid.grid-cols-2.sm\\:grid-cols-3 > div.group').filter({ hasText: 'Neon Nights' });
  await neon.hover();
  await neon.getByRole('button', { name: 'Apply' }).click();
  await expect.poll(() => canvas.writes.filter((w) => w.table === 'blocks' && w.method === 'PATCH' && w.id === ids.links).length, { timeout: 20_000 }).toBe(1);
  await expect.poll(() => canvas.pages.length, { timeout: 20_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(600);
  // The Style did apply, and every look is still what was saved.
  expect(JSON.parse(titleOf(canvas, 'links')!)).toMatchObject({ display: 'index', heading: 'keep' });
  expect(JSON.parse(titleOf(canvas, 'links')!).style, 'the Style did apply').toBeTruthy();
  expect(JSON.parse(titleOf(canvas, 'text')!)).toMatchObject({ display: 'ticker', body: stripTitle.body });
  expect(JSON.parse(titleOf(canvas, 'events')!)).toEqual(datesTitle);
  expect(itemOf(canvas, 'Song Title').style_json).toMatchObject({ card: 'featured' });
  expect(canvas.writes.filter((w) => w.method === 'DELETE'), 'a Style deletes nothing').toEqual([]);
  await expect(strip(page)).toHaveCount(1);
  await expect(dates(page)).toHaveCount(1);
  await expect(card(page)).toHaveCount(1);

  // The safety-net snapshot holds all three.
  const taken: Row[] = canvas.snapshots[0].payload.modes[0].blocks;
  const kept = (type: string) => taken.find((b) => b.type === type)!;
  expect(JSON.parse(kept('text').title)).toEqual(stripTitle);
  expect(JSON.parse(kept('events').title)).toEqual(datesTitle);
  expect(JSON.parse(kept('links').title)).toEqual({ display: 'index', heading: 'keep' });
  expect(kept('links').items.find((i: Row) => i.label === 'Song Title')).toMatchObject({ style_json: { card: 'featured', icon_color: 'white' }, subtitle: 'Listen now, 3:42', image_url: PICTURE });
  expect(kept('events').items).toHaveLength(4);

  // Restoring it over a plain page brings them back.
  for (const b of canvas.blocks) if (Object.values(ids).includes(b.id)) b.title = null;
  itemOf(canvas, 'Song Title').style_json = null;
  await closePanel(page);
  await menu();
  await panel(page).getByRole('button', { name: /snapshots/i }).click();
  await page.getByTestId('snapshot-restore').first().click();
  await page.getByTestId('snapshot-confirm-go').click();
  const inserted = () => canvas.writes.filter((w) => w.table === 'blocks' && w.method === 'POST').flatMap((w) => [w.body].flat());
  const back = (type: string) => inserted().find((b) => b.type === type)?.title ?? null;
  await expect.poll(() => back('links'), { timeout: 20_000 }).toBe(JSON.stringify({ display: 'index', heading: 'keep' }));
  expect(JSON.parse(back('text')!)).toEqual(stripTitle);
  expect(JSON.parse(back('events')!)).toEqual(datesTitle);
  const items = () => canvas.writes.filter((w) => w.table === 'block_items' && w.method === 'POST').flatMap((w) => [w.body].flat());
  await expect.poll(() => items().find((i) => i.label === 'Song Title')?.style_json ?? null, { timeout: 20_000 }).toMatchObject({ card: 'featured' });
  await expect.poll(async () => [await strip(page).count(), await dates(page).count(), await card(page).count()], { timeout: 20_000 }).toEqual([1, 1, 1]);
});
