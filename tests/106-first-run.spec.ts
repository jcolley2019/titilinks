// FIRST.RUN.1 — first-day fixes, found while a new Free page was built on a phone.
//
//   a/b  Featured Links had no Subtitle field, so a seeded subtitle could not be
//        edited or cleared and reached the live page.
//   c    Seeded sample cards opened with real typed values the creator had to
//        delete. A sample now opens EMPTY, its stored text shown as grey hints.
//   d    A pasted link pulled a long page title and a preview picture, printed
//        the title over the picture and cropped the picture's sides. The title
//        is cleaned (src/lib/link-label.ts) and the picture starts in Fit.
//   g    A link pasted as a BUTTON got the pulled picture in its icon slot on
//        the live page while the editor showed the link icon. A button's icon is
//        now the creator's choice, and the editor shows what the page shows.
//   f    Email Capture read as switched on for a Free account although visitors
//        never see it. It now reads as locked, and its switch never writes.
//   e    Phone sign-up: the chosen photo sat behind the step text, and a step
//        could open scrolled down with its header cut off.
//
// Battery account only. Reads are patched and EVERY write is captured and
// answered here (the block_items / blocks mocks are stateful, so a saved row
// reads back). The unfurl function, the page-assets bucket and the picture host
// are stubbed by route: nothing is unfurled, uploaded or stored for real.
// Sign-up is driven through tests/helpers/hero-window-harness.ts (no account).
//
// Editor tests force the 1440x1000 viewport on both projects (the spec 52 / 99
// convention) at DPR 1: the mobile project keeps WebKit and touch.
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { test, expect, type Page, type Route, type Locator } from './fixtures';
import { translations } from '../src/hooks/useLanguage';
import { TEST_HANDLE, PINNED_TEST_USER_ID } from './helpers/auth';
import {
  installOnboarding, toOnboardingStepTwo, photoEditorReady, editorOk, heroDialog,
  type Style,
} from './helpers/hero-window-harness';

test.use({ deviceScaleFactor: 1 });

const EN = translations.en as Record<string, string>;
const ES = translations.es as Record<string, string>;
const DESKTOP = { width: 1440, height: 1000 };
const PHONE = { width: 402, height: 874 };
const SUPA = 'https://ohmvlypcbrfkuudcuqub.supabase.co';
const STORED = `${SUPA}/storage/v1/object/public/products/${PINNED_TEST_USER_ID}/iso4`;
const WIDE = `${STORED}/iso4-gallery-02.png`;     // 960×540, a stored battery fixture
const FIX = 'https://fixture.titilinks.test/fr1';
const OG_URL = `${FIX}/og.png`;
const OG_URL_2 = `${FIX}/og-2.png`;
const PASTED = `${FIX}/blog/10-ways`;
const LONG_TITLE = '10 Ways to Grow Your Audience in 2027 | Acme Marketing Blog';
const CLEAN_TITLE = '10 Ways to Grow Your Audience in 2027';
const SITE = 'Acme Marketing Blog';

const LINKS = 'fr1-links-block';
const CTA = 'fr1-cta-block';
const PRODUCTS = 'fr1-products-block';
const EMAIL = 'fr1-email-block';
const CAROUSEL = 'fr1-carousel-block';

type BlockRow = { id: string; mode_id: string; type: string; title: string | null; is_enabled: boolean; order_index: number };
type ItemRow = {
  id: string; block_id: string; label: string; url: string; is_adult: boolean; order_index: number;
  subtitle: string | null; badge: string | null; image_url: string | null; size: string | null;
  bg_color: string | null; title_color: string | null; style_json: Record<string, unknown> | null;
  price: number | null; compare_at_price: number | null; currency: string | null; cta_label: string | null;
};
type Write = { table: string; method: string; id: string | null; body: any };
type World = { plan: 'pro' | 'free'; blocks: BlockRow[]; items: ItemRow[]; writes: Write[]; unfurls: string[] };

const block = (id: string, type: string, order: number, over: Partial<BlockRow> = {}): BlockRow =>
  ({ id, mode_id: '', type, title: null, is_enabled: true, order_index: order, ...over });
const item = (id: string, block_id: string, order: number, over: Partial<ItemRow> = {}): ItemRow => ({
  id, block_id, label: id, url: `${FIX}/${id}`, is_adult: false, order_index: order,
  subtitle: null, badge: null, image_url: null, size: 'medium', bg_color: null, title_color: null,
  style_json: null, price: null, compare_at_price: null, currency: 'USD', cta_label: null, ...over,
});
const world = (blocks: BlockRow[], items: ItemRow[], plan: 'pro' | 'free' = 'pro'): World =>
  ({ plan, blocks, items, writes: [], unfurls: [] });

/** The seeded samples, as OnboardingFlow.prefillBlockContent writes them. */
const SAMPLE_LINK = (over: Partial<ItemRow> = {}) => item('fr1-sample-link', LINKS, 0, {
  label: 'My Website', url: 'https://example.com', subtitle: 'Check out my website', size: null, ...over,
});
const SAMPLE_CTA = () => item('fr1-sample-cta', CTA, 0, {
  label: 'Shop My Collection', url: 'https://example.com/shop', subtitle: 'New arrivals every week', badge: 'NEW', size: null,
});
const SAMPLE_PRODUCTS = () => [
  item('fr1-product-1', PRODUCTS, 0, { label: 'Product One', url: 'https://example.com/product-1', subtitle: 'Your best seller', badge: 'SALE', size: null }),
  item('fr1-product-2', PRODUCTS, 1, { label: 'Product Two', url: 'https://example.com/product-2', subtitle: 'New arrival', size: null }),
  item('fr1-product-3', PRODUCTS, 2, { label: 'Product Three', url: 'https://example.com/product-3', subtitle: 'Fan favorite', size: null }),
];

const wantsObject = (route: Route) =>
  (route.request().headers()['accept'] || '').includes('application/vnd.pgrst.object+json');
const asJson = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
const param = (url: string, name: string) => new URL(url).searchParams.get(name);
const eq = (url: string, name: string) => { const v = param(url, name); return v && v.startsWith('eq.') ? v.slice(3) : null; };
const inList = (url: string, name: string) => {
  const v = param(url, name);
  return v && v.startsWith('in.(') ? v.slice(4, -1).split(',').map((s) => s.replace(/^"|"$/g, '')) : null;
};

/** The world's reads and writes. Nothing here reaches the database except the two GETs it patches. */
async function install(page: Page, w: World) {
  await page.route('**/rest/v1/profiles*', async (route) => {
    const req = route.request();
    if (req.method() !== 'GET') return route.fulfill({ status: 204, body: '' });
    if (!/select=plan(\b|%2C|,|&|$)/.test(req.url())) return route.fallback();
    const row = { plan: w.plan, show_badge: true, referral_code: null };
    return asJson(route, wantsObject(route) ? row : [row]);
  });
  await page.route('**/rest/v1/modes*', async (route) => {
    if (route.request().method() !== 'GET') return route.fulfill({ status: 204, body: '' });
    try {
      const res = await route.fetch();
      const body = await res.json();
      const arr = Array.isArray(body) ? body : [body];
      const modeId = (arr.find((m: { type?: string }) => m?.type === 'page1') ?? arr[0])?.id ?? '';
      for (const b of w.blocks) b.mode_id = modeId;
      await route.fulfill({ response: res, body: JSON.stringify(body) });
    } catch {
      try { await route.fallback(); } catch { /* the page is closing */ }
    }
  });
  await page.route('**/rest/v1/pages*', async (route) =>
    route.request().method() === 'GET' ? route.fallback() : route.fulfill({ status: 204, body: '' }));
  await page.route('**/rest/v1/blocks*', async (route) => {
    const req = route.request();
    const url = req.url();
    if (req.method() === 'PATCH') {
      const id = eq(url, 'id');
      const body = req.postDataJSON();
      w.writes.push({ table: 'blocks', method: 'PATCH', id, body });
      const row = w.blocks.find((b) => b.id === id);
      if (row) Object.assign(row, body);
      return asJson(route, wantsObject(route) ? (row ?? {}) : (row ? [row] : []));
    }
    if (req.method() === 'HEAD') {
      // A count read (the editor asks whether a page has blocks before seeding it): never zero.
      const n = Math.max(1, w.blocks.length);
      return route.fulfill({ status: 200, headers: { 'content-range': `0-${n - 1}/${n}` }, body: '' });
    }
    if (req.method() !== 'GET') {
      w.writes.push({ table: 'blocks', method: req.method(), id: eq(url, 'id'), body: req.postDataJSON?.() ?? null });
      return asJson(route, []);
    }
    if (url.includes('type=in.')) return asJson(route, []);   // the page-singleton graft probe
    const id = eq(url, 'id');
    if (id) {
      const row = w.blocks.find((b) => b.id === id);
      return asJson(route, wantsObject(route) ? (row ?? null) : (row ? [row] : []));
    }
    const type = eq(url, 'type');
    const enabledOnly = eq(url, 'is_enabled') === 'true';
    const rows = w.blocks
      .filter((b) => (!type || b.type === type) && (!enabledOnly || b.is_enabled))
      .sort((a, b) => a.order_index - b.order_index);
    return asJson(route, wantsObject(route) ? (rows[0] ?? null) : rows);
  });
  await page.route('**/rest/v1/block_items*', async (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method();
    if (method === 'PATCH') {
      const id = eq(url, 'id');
      const body = req.postDataJSON();
      w.writes.push({ table: 'block_items', method, id, body });
      const row = w.items.find((i) => i.id === id);
      if (row) Object.assign(row, body);
      return asJson(route, wantsObject(route) ? (row ?? {}) : (row ? [row] : []));
    }
    if (method === 'POST') {
      const raw = req.postDataJSON();
      const made = (Array.isArray(raw) ? raw : [raw]).map((b: Partial<ItemRow>, n: number) => {
        const row = item(`fr1-new-${w.items.length + n + 1}`, String(b.block_id), 0, { label: '', url: '', size: null, ...b });
        w.writes.push({ table: 'block_items', method, id: row.id, body: b });
        return row;
      });
      w.items.push(...made);
      return asJson(route, wantsObject(route) ? made[0] : made, 201);
    }
    if (method === 'DELETE') {
      const id = eq(url, 'id');
      w.writes.push({ table: 'block_items', method, id, body: null });
      w.items = w.items.filter((i) => i.id !== id);
      return asJson(route, []);
    }
    const id = eq(url, 'id');
    const blockId = eq(url, 'block_id');
    const blockIds = inList(url, 'block_id');
    const rows = w.items
      .filter((i) => (!id || i.id === id) && (!blockId || i.block_id === blockId) && (!blockIds || blockIds.includes(i.block_id)))
      .sort((a, b) => a.order_index - b.order_index);
    return asJson(route, wantsObject(route) ? (rows[0] ?? null) : rows);
  });
  await page.route('**/rest/v1/rpc/reorder_block_items*', async (route) => {
    w.writes.push({ table: 'rpc/reorder_block_items', method: 'POST', id: null, body: route.request().postDataJSON() });
    return route.fulfill({ status: 204, body: '' });
  });
  // The unfurl function is never called for real: an unstubbed test gets nothing back.
  await stubUnfurl(page, w, null);
}

type Meta = { title: string | null; image: string | null; siteName?: string | null; description?: string | null };
/** Answer the unfurl function by route. `byUrl` picks the answer for the URL asked about. */
async function stubUnfurl(page: Page, w: World, meta: Meta | ((url: string) => Meta | null) | null) {
  await page.unroute('**/functions/v1/unfurl');
  await page.route('**/functions/v1/unfurl', async (route) => {
    const asked = String((route.request().postDataJSON() as { url?: string } | null)?.url ?? '');
    w.unfurls.push(asked);
    const answer = typeof meta === 'function' ? meta(asked) : meta;
    return asJson(route, answer
      ? { title: answer.title, image: answer.image, description: answer.description ?? null, favicon: null, siteName: answer.siteName ?? null }
      : { title: null, image: null, description: null, favicon: null, siteName: null });
  });
}
const PASTED_META: Meta = { title: LONG_TITLE, image: OG_URL, siteName: SITE, description: 'Ten ways.' };

// ── generated pictures (nothing real) ────────────────────────────────────────

const HEX = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
/** A 1200×630 link preview that carries its own words: a flat navy field, a pale headline band and bars for text. */
function ogPng(field = '#12355b'): Buffer {
  const W = 1200, H = 630;
  const png = new PNG({ width: W, height: H });
  const [fr, fg, fb] = HEX(field);
  const put = (x: number, y: number, r: number, g: number, b: number) => {
    const i = (y * W + x) * 4; png.data[i] = r; png.data[i + 1] = g; png.data[i + 2] = b; png.data[i + 3] = 255;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, fr, fg, fb);
  const bar = (x0: number, y0: number, w: number, h: number, c: string) => {
    const [r, g, b] = HEX(c);
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(x, y, r, g, b);
  };
  // "Words": a headline of blocky glyphs, then two lines of body bars and a badge.
  let x = 110;
  for (const wdt of [70, 44, 96, 58, 120, 40, 88, 64, 110]) { bar(x, 190, wdt, 74, '#f4f1de'); x += wdt + 22; if (x > 1040) break; }
  x = 110;
  for (const wdt of [150, 90, 210, 120, 180]) { bar(x, 310, wdt, 34, '#e9c46a'); x += wdt + 20; }
  x = 110;
  for (const wdt of [120, 200, 80, 160]) { bar(x, 370, wdt, 34, '#e9c46a'); x += wdt + 20; }
  bar(110, 470, 260, 60, '#e76f51');
  bar(940, 80, 150, 60, '#f4f1de');
  return PNG.sync.write(png);
}
/** A square icon picture for the Photo slot. */
function iconPng(): Buffer {
  const S = 240;
  const png = new PNG({ width: S, height: S });
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    const inner = Math.hypot(x - S / 2, y - S / 2) < 70;
    png.data[i] = inner ? 255 : 42; png.data[i + 1] = inner ? 209 : 157; png.data[i + 2] = inner ? 102 : 143; png.data[i + 3] = 255;
  }
  return PNG.sync.write(png);
}
/** A sign-up photo: a bright portrait-shaped gradient with a lighter oval, so text over it is plain to see. */
function portraitPng(): Buffer {
  const W = 600, H = 900;
  const png = new PNG({ width: W, height: H });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const face = ((x - W / 2) / 150) ** 2 + ((y - 330) / 200) ** 2 < 1;
    png.data[i] = face ? 246 : Math.round(60 + (170 * x) / W);
    png.data[i + 1] = face ? 214 : Math.round(150 + (80 * y) / H);
    png.data[i + 2] = face ? 190 : Math.round(210 - (120 * y) / H);
    png.data[i + 3] = 255;
  }
  return PNG.sync.write(png);
}
const OG = ogPng();
const OG_2 = ogPng('#5a189a');
const ICON = iconPng();
const PORTRAIT = { name: 'portrait.png', mimeType: 'image/png', buffer: portraitPng() };

/** The picture host and the page-assets bucket, by route. Uploads are captured, never stored. */
async function installPictures(page: Page, uploads: string[] = []) {
  await page.route(`${FIX}/**`, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const name = new URL(route.request().url()).pathname;
    const body = name.endsWith('/og.png') ? OG : name.endsWith('/og-2.png') ? OG_2 : null;
    if (!body) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({
      status: 200, body, contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' },
    });
  });
  await page.route(/\/storage\/v1\/object\/page-assets\//, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const p = decodeURIComponent(new URL(route.request().url()).pathname.split('/storage/v1/object/page-assets/')[1]);
    uploads.push(p);
    return asJson(route, { Key: `page-assets/${p}`, Id: 'fr1' });
  });
  await page.route(/\/storage\/v1\/(object|render\/image)\/public\/page-assets\//, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    return route.fulfill({
      status: 200, body: ICON, contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' },
    });
  });
}

// ── measuring (spec 99's helpers: every rectangle from ONE read) ─────────────

type Box = { x: number; y: number; width: number; height: number; right: number; bottom: number };
const measure = async <K extends string>(page: Page, locs: Record<K, Locator>): Promise<Record<K, Box>> => {
  const keys = Object.keys(locs) as K[];
  const handles = await Promise.all(keys.map((k) => locs[k].elementHandle()));
  try {
    const out = await page.evaluate((els) => els.map((el) => {
      const r = el!.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
    }), handles);
    return Object.fromEntries(keys.map((k, n) => [k, out[n]])) as Record<K, Box>;
  } finally {
    await Promise.all(handles.map((h) => h?.dispose()));
  }
};
const within = (r: Box, box: Box): Box => ({
  x: r.x - box.x, y: r.y - box.y, width: r.width, height: r.height, right: r.right - box.x, bottom: r.bottom - box.y,
});
const loaded = (img: Locator) => expect.poll(
  () => img.evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0),
  { timeout: 30_000, message: 'the picture decoded' },
).toBe(true);

// ── the editor ───────────────────────────────────────────────────────────────

const panelOf = (page: Page) => page.locator('[class*="z-[120]"]').first();
const frameOf = (page: Page) => page.getByTestId('device-frame');
const saveBtn = (page: Page) => page.getByTestId('link-detail-save');

/** The slide-in panel at rest (it mounts off-screen and springs in; WebKit paints ~1.4 fps). */
async function panelSettled(page: Page, ready: Locator) {
  await expect(ready).toBeVisible({ timeout: 20_000 });
  await expect.poll(
    () => panelOf(page).evaluate((el) => getComputedStyle(el).transform),
    { timeout: 20_000, message: 'the panel finished sliding in' },
  ).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
}
async function openEditor(page: Page, lang: 'en' | 'es' = 'en') {
  await page.setViewportSize(DESKTOP);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (lang === 'es') await page.addInitScript(() => localStorage.setItem('titilinks-language', 'es'));
  const planRead = page.waitForResponse((r) => r.url().includes('/rest/v1/profiles') && /select=plan/.test(r.url()), { timeout: 30_000 });
  await page.goto('/dashboard/editor');
  await planRead;
  await page.waitForLoadState('networkidle');
  await expect(frameOf(page)).toBeVisible({ timeout: 30_000 });
}
/** Tap the canvas card showing `text` to open its detail panel. */
async function openLink(page: Page, text: string) {
  await frameOf(page).getByText(text, { exact: true }).first().click();
  await panelSettled(page, saveBtn(page));
}
/** A fresh link: the canvas's "+ Add link". */
async function addLink(page: Page) {
  await frameOf(page).getByRole('button', { name: `+ ${EN['linksBlock.addLink']}` }).click();
  await panelSettled(page, saveBtn(page));
}
/** A block's editor through its control-bar chevron (the last button after its title). */
async function openBlock(page: Page, title: string, ready: Locator) {
  await frameOf(page).locator('span', { hasText: new RegExp(`^${title}$`) })
    .locator('xpath=following-sibling::button[last()]').click();
  await panelSettled(page, ready);
}
/** The input under a field label in the links panel. */
const field = (page: Page, label: string) => panelOf(page).locator('label')
  .filter({ hasText: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) })
  .locator('xpath=following-sibling::*[1]/descendant-or-self::input');
const urlField = (page: Page) => panelOf(page).getByPlaceholder('https://...');
const titleField = (page: Page, T = EN) => field(page, T['linksEditor.title']);
const subtitleField = (page: Page) => page.getByTestId('link-subtitle');
/** Style row: 0 = Link Cards, 1 = Buttons. */
const sizeButton = (page: Page, group: 'cards' | 'buttons', which: 'large' | 'small') =>
  panelOf(page).getByRole('button', { name: which === 'large' ? EN['linksEditor.large'] : EN['linksEditor.small'], exact: true })
    .nth(group === 'cards' ? 0 : 1);
const preview = (page: Page) => panelOf(page).locator('.lb-velvet').first();
const itemWrites = (w: World) => w.writes.filter((x) => x.table === 'block_items');

async function openPublic(page: Page, vp = PHONE) {
  await page.setViewportSize(vp);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/${TEST_HANDLE}`);
}
const publicCard = (page: Page, href: string) => page.locator(`a[href="${href}"]`).first();

// ═════════════════════════════════════════════════════════════════════════════
test.describe('FIRST.RUN.1 — Stage 1: the Subtitle field (a, b)', () => {
  test('1. a Large button has a Subtitle field under Title; clearing it saves null', async ({ page }) => {
    test.slow();
    const w = world([block(LINKS, 'links', 0)], [
      item('fr1-sub', LINKS, 0, { label: 'Subtitled button', subtitle: 'Old subtitle', size: 'medium' }),
    ]);
    await install(page, w);
    await openEditor(page);
    await openLink(page, 'Subtitled button');

    const sub = subtitleField(page);
    await expect(sub, 'the Subtitle field exists').toBeVisible();
    await expect(sub).toHaveValue('Old subtitle');
    await expect(sub).toHaveAttribute('maxlength', '100');
    // EDITOR.LINK.1 7a: a link that is not a sample shows the Links editor's own
    // hint, not the Primary CTA's "Free shipping…" line.
    await expect(sub).toHaveAttribute('placeholder', 'A short line under the title');
    expect(ES['linksEditor.subtitlePlaceholder']).toBe('Una línea corta bajo el título');
    expect(EN['primaryCtaEditor.subtitlePlaceholder'], 'the Primary CTA keeps its own hint').toBe('Free shipping on orders over $50');
    await expect(panelOf(page).getByText(EN['primaryCtaEditor.subtitle'], { exact: true })).toBeVisible();
    // Directly under Title, one column, inside the panel.
    const m = await measure(page, { panel: panelOf(page), title: titleField(page), sub });
    expect(m.sub.y, 'Subtitle sits below Title').toBeGreaterThan(m.title.bottom - 0.5);
    expect(m.sub.y - m.title.bottom, 'directly below: only its label between them').toBeLessThan(60);
    expect(Math.abs(m.sub.x - m.title.x), 'same column').toBeLessThanOrEqual(1);
    expect(Math.abs(m.sub.width - m.title.width), 'same width').toBeLessThanOrEqual(1);
    expect(within(m.sub, m.panel).right, 'inside the panel').toBeLessThanOrEqual(m.panel.width + 0.5);

    // The preview shows what the page will: the subtitle under the title.
    await sub.fill('Fresh subtitle');
    await expect(preview(page).locator('.lb-subtitle')).toHaveText('Fresh subtitle');

    await sub.fill('');
    await expect(preview(page).locator('.lb-subtitle')).toHaveCount(0);
    await expect(saveBtn(page)).toBeEnabled();
    await saveBtn(page).click();
    await expect.poll(() => itemWrites(w).length, { timeout: 20_000 }).toBe(1);
    expect(itemWrites(w)[0].method).toBe('PATCH');
    expect(itemWrites(w)[0].body.subtitle, 'a cleared subtitle saves as null').toBeNull();
    expect(itemWrites(w)[0].body.label).toBe('Subtitled button');
  });

  test('2. the field shows exactly when the live card paints a subtitle', async ({ page }) => {
    test.slow();
    const w = world([block(LINKS, 'links', 0)], [
      item('fr1-vis', LINKS, 0, { label: 'Visible when painted', subtitle: 'Painted line', size: 'big', image_url: WIDE }),
    ]);
    await install(page, w);
    await openEditor(page);
    await openLink(page, 'Visible when painted');

    const sub = subtitleField(page);
    // Large card with a picture: painted.
    await expect(sub, 'Large card with a picture').toBeVisible();
    await expect(sub).toHaveValue('Painted line');
    // "Show title on the card" off: the card paints no title or subtitle.
    await page.getByTestId('link-show-title').click();
    await expect(sub, 'title hidden: no field').toHaveCount(0);
    await page.getByTestId('link-show-title').click();
    await expect(sub).toBeVisible();
    // Small card (pair mode): never painted, in either slot.
    await sizeButton(page, 'cards', 'small').click();
    await expect(sub, 'Small card').toHaveCount(0);
    // Large button: painted.
    await sizeButton(page, 'buttons', 'large').click();
    await expect(sub, 'Large button').toBeVisible();
    await expect(sub, 'the stored text survived the size changes').toHaveValue('Painted line');
    // Small button: never painted.
    await sizeButton(page, 'buttons', 'small').click();
    await expect(sub, 'Small button').toHaveCount(0);
    await page.getByTestId('link-detail-cancel').click();
    expect(itemWrites(w), 'nothing was written').toEqual([]);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
test.describe('FIRST.RUN.1 — Stage 2: samples open as hints (c)', () => {
  test('3. a sample link opens empty with its text as hints; Save stays off; saving writes only what was typed', async ({ page }) => {
    test.slow();
    const w = world([block(LINKS, 'links', 0)], [SAMPLE_LINK({ size: 'medium' })]);
    await install(page, w);
    await openEditor(page);
    await openLink(page, 'My Website');

    await expect(urlField(page), 'the link field keeps its normal placeholder').toHaveValue('');
    await expect(titleField(page)).toHaveValue('');
    await expect(titleField(page)).toHaveAttribute('placeholder', 'My Website');
    await expect(subtitleField(page)).toHaveValue('');
    await expect(subtitleField(page)).toHaveAttribute('placeholder', 'Check out my website');
    await expect(panelOf(page).locator('input[placeholder*="example.com"]'), 'example.com is never a hint').toHaveCount(0);
    await expect(saveBtn(page), 'nothing to save').toBeDisabled();
    // The canvas still shows the sample card, tagged.
    await expect(frameOf(page).getByText('My Website', { exact: true }).first()).toBeVisible();
    await expect(frameOf(page).getByTestId('sample-tag').first()).toBeVisible();

    await page.getByTestId('link-detail-cancel').click();
    await expect(saveBtn(page)).toHaveCount(0);
    expect(itemWrites(w), 'open and close wrote nothing').toEqual([]);
    expect(w.unfurls, 'and unfurled nothing').toEqual([]);

    // Reopen and make it real: only what was typed is saved.
    await openLink(page, 'My Website');
    await urlField(page).fill(`${FIX}/real-shop`);
    await titleField(page).fill('Real shop');
    await expect(saveBtn(page)).toBeEnabled();
    await saveBtn(page).click();
    await expect.poll(() => itemWrites(w).length, { timeout: 20_000 }).toBe(1);
    const saved = itemWrites(w)[0];
    expect(saved.method).toBe('PATCH');
    expect(saved.id).toBe('fr1-sample-link');
    expect(saved.body.label).toBe('Real shop');
    expect(saved.body.url).toBe(`${FIX}/real-shop`);
    expect(saved.body.subtitle, 'the sample subtitle did not survive').toBeNull();
    expect(saved.body.badge).toBeNull();
  });

  test('4. Spanish: a sample pair opens empty in both slots, hinted in Spanish', async ({ page }) => {
    test.slow();
    const w = world([block(LINKS, 'links', 0)], [
      SAMPLE_LINK({ size: 'small' }),
      item('fr1-sample-blog', LINKS, 1, { label: 'Latest Blog Post', url: 'https://example.com/blog', subtitle: 'Read my latest content', size: 'small' }),
    ]);
    await install(page, w);
    await openEditor(page, 'es');
    await openLink(page, ES['content.myWebsite']);

    await expect(titleField(page, ES)).toHaveValue('');
    await expect(titleField(page, ES)).toHaveAttribute('placeholder', ES['content.myWebsite']);
    await expect(urlField(page)).toHaveValue('');
    // The partner slot too.
    // The slot's corner: its middle is the add-a-picture button.
    await panelOf(page).locator('.grid.grid-cols-2').first().locator('div.cursor-pointer').nth(1).click({ position: { x: 8, y: 8 } });
    await expect(panelOf(page).getByText(ES['linksEditor.editingRightCard'], { exact: true })).toBeVisible();
    await expect(titleField(page, ES)).toHaveValue('');
    await expect(titleField(page, ES)).toHaveAttribute('placeholder', ES['content.latestBlogPost']);
    await expect(urlField(page)).toHaveValue('');
    await expect(saveBtn(page)).toBeDisabled();
    await page.getByTestId('link-detail-cancel').click();
    expect(itemWrites(w)).toEqual([]);
  });

  test('5. a sample Main button opens empty with hints; saving writes only what was typed', async ({ page }) => {
    test.slow();
    const w = world([block(CTA, 'primary_cta', 0), block(LINKS, 'links', 1)], [
      SAMPLE_CTA(), item('fr1-keep', LINKS, 0, { label: 'Keeps the canvas alive' }),
    ]);
    await install(page, w);
    await openEditor(page);
    const label = panelOf(page).locator('#label');
    await openBlock(page, EN['blocks.primary_cta.title'], label);

    await expect(label).toHaveValue('');
    await expect(label).toHaveAttribute('placeholder', 'Shop My Collection');
    await expect(panelOf(page).locator('#url')).toHaveValue('');
    await expect(panelOf(page).locator('#subtitle')).toHaveValue('');
    await expect(panelOf(page).locator('#subtitle')).toHaveAttribute('placeholder', 'New arrivals every week');
    await expect(panelOf(page).locator('#badge')).toHaveValue('');
    await expect(panelOf(page).locator('#badge')).toHaveAttribute('placeholder', 'NEW');
    const save = panelOf(page).getByRole('button', { name: EN['blockEditor.save'], exact: true });
    await expect(save).toBeDisabled();
    await panelOf(page).getByRole('button', { name: EN['blockEditor.cancel'], exact: true }).click();
    await expect(label).toHaveCount(0);
    // (The editor's own default-block top-up for this small fixture page is a blocks POST,
    // captured above: it is not the Main button editor's doing.)
    expect(w.writes.filter((x) => !(x.table === 'blocks' && x.method === 'POST')), 'open and close wrote nothing').toEqual([]);

    await openBlock(page, EN['blocks.primary_cta.title'], label);
    await label.fill('Book a call');
    await panelOf(page).locator('#url').fill(`${FIX}/book`);
    await expect(save).toBeEnabled();
    await save.click();
    await expect.poll(() => itemWrites(w).length, { timeout: 20_000 }).toBe(1);
    expect(itemWrites(w)[0].body).toEqual({ label: 'Book a call', url: `${FIX}/book`, subtitle: null, badge: null });
  });

  test('6. sample products open empty with hints; one made real saves alone and the others stay samples', async ({ page }) => {
    test.slow();
    const w = world([block(PRODUCTS, 'product_cards', 0), block(LINKS, 'links', 1)], [
      ...SAMPLE_PRODUCTS(), item('fr1-keep', LINKS, 0, { label: 'Keeps the canvas alive' }),
    ]);
    await install(page, w);
    await openEditor(page);
    const tiles = panelOf(page).locator('.grid.grid-cols-2 > div.aspect-square');
    await openBlock(page, EN['blocks.product_cards.title'], tiles.first());
    await expect(tiles).toHaveCount(3);
    const save = panelOf(page).getByRole('button', { name: EN['blockEditor.save'], exact: true });
    await expect(save).toBeDisabled();

    await tiles.first().click();
    const fields = panelOf(page).locator('div.rounded-xl.border.p-3');
    const title = fields.locator('input').nth(0);
    const link = fields.locator('input').nth(1);
    const badge = fields.locator('input').nth(4);
    await expect(title).toHaveValue('');
    await expect(title).toHaveAttribute('placeholder', 'Product One');
    await expect(link).toHaveValue('');
    await expect(link, 'the store link keeps its normal placeholder').toHaveAttribute('placeholder', 'https://…');
    await expect(badge).toHaveValue('');
    await expect(badge).toHaveAttribute('placeholder', 'SALE');
    await expect(save, 'selecting a sample changes nothing').toBeDisabled();

    await title.fill('Real mug');
    await link.fill(`${FIX}/mug`);
    await expect(save).toBeEnabled();
    await save.click();
    await expect.poll(() => w.writes.some((x) => x.table === 'blocks' && x.method === 'PATCH'), {
      timeout: 20_000, message: 'the save ran to its last write',
    }).toBe(true);
    await expect(page.getByText(EN['productCardsEditor.titleRequired']), 'the untouched samples did not block the save').toHaveCount(0);

    const real = itemWrites(w).filter((x) => x.id === 'fr1-product-1');
    expect(real).toHaveLength(1);
    expect(real[0].body.label).toBe('Real mug');
    expect(real[0].body.url).toBe(`${FIX}/mug`);
    expect(real[0].body.subtitle, 'the sample subtitle is never painted and saves null').toBeNull();
    expect(real[0].body.badge, 'the sample badge did not survive').toBeNull();
    // The two untouched samples are still the samples they were.
    for (const [id, name, url, sub] of [
      ['fr1-product-2', 'Product Two', 'https://example.com/product-2', 'New arrival'],
      ['fr1-product-3', 'Product Three', 'https://example.com/product-3', 'Fan favorite'],
    ]) {
      const row = w.items.find((i) => i.id === id)!;
      expect(row, `${id} still exists`).toBeTruthy();
      expect([row.label, row.url, row.subtitle], `${id} kept its stored text`).toEqual([name, url, sub]);
    }
    expect(itemWrites(w).filter((x) => x.method === 'DELETE'), 'nothing deleted').toEqual([]);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
test.describe('FIRST.RUN.1 — Stage 3: pasted-link defaults (d)', () => {
  test('7. a pasted link on a Large card: clean title, the whole picture in Fit, title below it', async ({ page }) => {
    test.slow();
    const w = world([block(LINKS, 'links', 0)], [item('fr1-keep', LINKS, 0, { label: 'Keeps the canvas alive' })]);
    await install(page, w);
    await installPictures(page);
    await stubUnfurl(page, w, PASTED_META);
    await openEditor(page);
    await addLink(page);

    await urlField(page).fill(PASTED);
    await expect(titleField(page), 'the cleaned title').toHaveValue(CLEAN_TITLE, { timeout: 20_000 });
    expect(w.unfurls).toEqual([PASTED]);
    const card = preview(page);
    await expect(card, 'the pulled picture starts in Fit').toHaveClass(/lb-fit/);
    await expect(page.getByTestId('picture-fit-sheet'), 'the framing sheet did not open').toHaveCount(0);
    const img = card.locator('.lb-cover img');
    await loaded(img);
    const m = await measure(page, { card, cover: card.locator('.lb-cover'), img, text: card.locator('.lb-text') });
    expect(m.text.y, 'the title is below the picture').toBeGreaterThanOrEqual(m.cover.bottom - 0.5);
    for (const k of ['x', 'y'] as const) expect(within(m.img, m.card)[k], `the picture starts inside the card (${k})`).toBeGreaterThanOrEqual(-0.5);
    expect(within(m.img, m.card).right, 'the picture ends inside the card').toBeLessThanOrEqual(m.card.width + 0.5);
    expect(within(m.img, m.card).bottom).toBeLessThanOrEqual(m.card.height + 0.5);
    expect(await img.evaluate((el) => getComputedStyle(el).objectFit), 'nothing cropped').toBe('contain');
    await expect(card.locator('.lb-title')).toHaveText(CLEAN_TITLE);
    // The edge colour of the picture is its background (the host allows the read).
    await expect.poll(() => card.locator('.lb-cover').evaluate((el) => getComputedStyle(el).backgroundColor), {
      timeout: 10_000, message: 'the picture area takes the picture\'s own edge colour',
    }).toBe('rgb(18, 53, 91)');

    // "Show title on the card" and Adjust still work.
    await page.getByTestId('link-show-title').click();
    await expect(card.locator('.lb-title')).toHaveCount(0);
    await page.getByTestId('link-show-title').click();
    await expect(card.locator('.lb-title')).toHaveText(CLEAN_TITLE);
    await page.getByTestId('link-picture-adjust').click();
    await expect(page.getByTestId('picture-fit-sheet')).toBeVisible();
    await expect(page.getByTestId('fit-mode-fit')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('picture-fit-cancel').click();
    await expect(page.getByTestId('picture-fit-sheet')).toHaveCount(0);

    // A cleared title with a picture saves blank, and the page shows the picture alone.
    await titleField(page).fill('');
    await saveBtn(page).click();
    await expect.poll(() => itemWrites(w).length, { timeout: 20_000 }).toBe(1);
    const body = itemWrites(w)[0].body;
    expect(itemWrites(w)[0].method).toBe('POST');
    expect(body.label, 'a cleared title on a picture card saves blank').toBe('');
    expect(body.image_url).toBe(OG_URL);
    expect(body.style_json.fit).toBe('contain');
    expect(body.style_json.fit_bg).toBe('#12355b');
    expect(body.style_json.crop).toBeUndefined();

    await openPublic(page);
    const live = publicCard(page, PASTED);
    await expect(live).toBeVisible({ timeout: 30_000 });
    await expect(live, 'the page shows the pulled picture in Fit').toHaveClass(/lb-fit/);
    await loaded(live.locator('.lb-cover img'));
    await expect(live.locator('.lb-title')).toHaveCount(0);
    await expect(live.locator('.lb-text')).toHaveCount(0);
    const alone = await measure(page, { frame: live.locator('.lb-fit-frame'), cover: live.locator('.lb-cover'), img: live.locator('.lb-cover img') });
    expect(Math.abs(alone.cover.height - alone.frame.height), 'the picture area takes the whole box').toBeLessThanOrEqual(1);
    expect(within(alone.img, alone.frame).x, 'the whole picture is inside the card').toBeGreaterThanOrEqual(-0.5);
    expect(within(alone.img, alone.frame).right).toBeLessThanOrEqual(alone.frame.width + 0.5);
  });

  test('8. a picture the creator framed is never replaced by a pulled one', async ({ page }) => {
    test.slow();
    const w = world([block(LINKS, 'links', 0)], [
      item('fr1-framed', LINKS, 0, { label: 'Framed by hand', size: 'big', image_url: OG_URL }),
    ]);
    await install(page, w);
    await installPictures(page);
    await stubUnfurl(page, w, { title: `Second page | ${SITE}`, image: OG_URL_2, siteName: SITE });
    await openEditor(page);
    await openLink(page, 'Framed by hand');
    // An already saved card is not re-framed by opening it.
    await expect(preview(page)).not.toHaveClass(/lb-fit/);
    await expect(saveBtn(page)).toBeDisabled();

    await page.getByTestId('link-picture-adjust').click();
    await expect(page.getByTestId('picture-fit-sheet')).toBeVisible();
    await page.getByTestId('fit-mode-fit').click();
    await page.getByTestId('fit-bg-white').click();
    await page.getByTestId('picture-fit-apply').click();
    await expect(preview(page)).toHaveClass(/lb-fit/);

    await urlField(page).fill(`${FIX}/second-page`);
    await expect(titleField(page), 'the pulled title still lands, cleaned').toHaveValue('Second page', { timeout: 20_000 });
    await expect(preview(page).locator('.lb-cover img'), 'the framed picture stayed').toHaveAttribute('src', OG_URL);
    await saveBtn(page).click();
    await expect.poll(() => itemWrites(w).length, { timeout: 20_000 }).toBe(1);
    expect(itemWrites(w)[0].body.image_url).toBe(OG_URL);
    expect(itemWrites(w)[0].body.style_json).toMatchObject({ fit: 'contain', fit_bg: '#ffffff' });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
test.describe('FIRST.RUN.1 — Stage 3b: a button\'s icon is the creator\'s choice (g)', () => {
  test('9. a link pasted on a Large button keeps the link icon, in the editor and on the page; a card takes the picture', async ({ page }) => {
    test.slow();
    const w = world([block(LINKS, 'links', 0)], [item('fr1-keep', LINKS, 0, { label: 'Keeps the canvas alive' })]);
    await install(page, w);
    await installPictures(page);
    await stubUnfurl(page, w, PASTED_META);
    await openEditor(page);
    await addLink(page);
    await sizeButton(page, 'buttons', 'large').click();
    await urlField(page).fill(PASTED);
    await expect(titleField(page)).toHaveValue(CLEAN_TITLE, { timeout: 20_000 });

    const card = preview(page);
    await expect(card, 'a Large button').toHaveClass(/lb-size-medium/);
    await expect(card.locator('.lb-social svg'), 'the link icon in the icon slot').toHaveCount(1);
    await expect(card.locator('.lb-thumb'), 'no picture took the slot').toHaveCount(0);

    // Switch to a Large card: the pulled picture is applied, in Fit, title below.
    await sizeButton(page, 'cards', 'large').click();
    await expect(card, 'the card takes the pulled picture').toHaveClass(/lb-fit/, { timeout: 15_000 });
    await loaded(card.locator('.lb-cover img'));
    await expect(card.locator('.lb-cover img')).toHaveAttribute('src', OG_URL);
    const m = await measure(page, { cover: card.locator('.lb-cover'), text: card.locator('.lb-text') });
    expect(m.text.y, 'title below the picture').toBeGreaterThanOrEqual(m.cover.bottom - 0.5);
    expect(w.unfurls, 'the cached answer was reused').toEqual([PASTED]);

    // Back to a button: the pulled picture, which the creator never chose, goes.
    await sizeButton(page, 'buttons', 'large').click();
    await expect(card.locator('.lb-social svg')).toHaveCount(1);
    await expect(card.locator('.lb-thumb')).toHaveCount(0);

    await saveBtn(page).click();
    await expect.poll(() => itemWrites(w).length, { timeout: 20_000 }).toBe(1);
    const body = itemWrites(w)[0].body;
    expect(body.size).toBe('medium');
    expect(body.image_url, 'no picture was saved on the button').toBeNull();
    expect(body.label).toBe(CLEAN_TITLE);

    // The page shows what the editor showed.
    await openPublic(page);
    const live = publicCard(page, PASTED);
    await expect(live).toBeVisible({ timeout: 30_000 });
    await expect(live.locator('.lb-social svg')).toHaveCount(1);
    await expect(live.locator('.lb-thumb')).toHaveCount(0);
  });

  test('10. a button that carries a picture shows it in the editor; Platform and Photo decide the icon', async ({ page }) => {
    test.slow();
    const w = world([block(LINKS, 'links', 0)], [
      item('fr1-carried', LINKS, 0, { label: 'Carried picture', size: 'medium', image_url: OG_URL }),
    ]);
    const uploads: string[] = [];
    await install(page, w);
    await installPictures(page, uploads);

    // A saved button with a picture keeps its look for visitors.
    await openPublic(page);
    const live = publicCard(page, `${FIX}/fr1-carried`);
    await expect(live).toBeVisible({ timeout: 30_000 });
    await expect(live.locator('.lb-thumb img')).toHaveAttribute('src', OG_URL);
    await expect(live.locator('.lb-social')).toHaveCount(0);

    // The editor shows the same thing, with Photo as the selected tab.
    await openEditor(page);
    await openLink(page, 'Carried picture');
    const card = preview(page);
    await expect(card.locator('.lb-thumb img'), 'the editor shows the picture the page shows').toHaveAttribute('src', OG_URL);
    const platformTab = panelOf(page).getByRole('button', { name: EN['linksEditor.platform'], exact: true });
    const photoTab = panelOf(page).getByRole('button', { name: EN['linksEditor.photo'], exact: true });
    await expect(photoTab).toHaveAttribute('aria-pressed', 'true');
    await expect(platformTab).toHaveAttribute('aria-pressed', 'false');
    await expect(saveBtn(page)).toBeDisabled();

    // Platform: the picture goes, the link icon shows.
    await platformTab.click();
    await expect(card.locator('.lb-thumb')).toHaveCount(0);
    await expect(card.locator('.lb-social svg')).toHaveCount(1);
    await expect(platformTab).toHaveAttribute('aria-pressed', 'true');

    // Photo: an upload takes the slot.
    await panelOf(page).locator('input[type="file"]').last().setInputFiles({ name: 'icon.png', mimeType: 'image/png', buffer: ICON });
    await expect.poll(() => uploads.length, { timeout: 30_000, message: 'the upload was captured' }).toBe(1);
    await expect(card.locator('.lb-social img'), 'the uploaded photo is the icon').toHaveCount(1, { timeout: 15_000 });
    await expect(photoTab).toHaveAttribute('aria-pressed', 'true');

    await saveBtn(page).click();
    await expect.poll(() => itemWrites(w).length, { timeout: 20_000 }).toBe(1);
    const body = itemWrites(w)[0].body;
    expect(body.image_url, 'the carried card picture was cleared').toBeNull();
    expect(String(body.style_json.icon_image)).toContain('/storage/v1/object/public/page-assets/');
    expect(body.style_json.fit).toBeUndefined();

    await openPublic(page);
    await expect(live).toBeVisible({ timeout: 30_000 });
    await expect(live.locator('.lb-social img'), 'the page shows the uploaded photo').toHaveCount(1);
    await expect(live.locator('.lb-thumb')).toHaveCount(0);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
test.describe('FIRST.RUN.1 — Stage 4: Email Capture reads as locked on Free (f)', () => {
  const planWorld = (plan: 'pro' | 'free') => world([
    block(LINKS, 'links', 0),
    block(EMAIL, 'email_subscribe', 1, { title: 'Email Subscribe' }),
    block(CAROUSEL, 'carousel', 2, { title: JSON.stringify({ section_title: 'FR1 carousel', autoScroll: false }) }),
  ], [
    item('fr1-keep', LINKS, 0, { label: 'Keeps the canvas alive' }),
    item('fr1-email', EMAIL, 0, { label: 'Stay up to date', url: '#', subtitle: 'Thanks for subscribing!', size: null }),
    item('fr1-car-1', CAROUSEL, 0, { label: 'FR1 card one' }),
    item('fr1-car-2', CAROUSEL, 1, { label: 'FR1 card two' }),
  ], plan);
  const railRow = (page: Page, type: string) => page.locator(`[data-testid="section-row"][data-section-type="${type}"]`);
  const openRail = async (page: Page) => {
    await page.getByRole('button', { name: 'Edit Profile' }).filter({ visible: true }).first().click();
    await expect(railRow(page, 'links')).toBeVisible({ timeout: 20_000 });
  };
  const canvasToggle = (page: Page, title: string) => frameOf(page)
    .locator('span', { hasText: new RegExp(`^${title}$`) }).locator('xpath=following-sibling::button[1]');
  const blockWrites = (w: World) => w.writes.filter((x) => x.table === 'blocks' && x.method === 'PATCH');
  const UPSELL = EN['dashboard.emailSubscribeProTitle'];

  test('11. Free, Sections list: the row reads "Pro · not shown to visitors", its switch is off and locked and never writes', async ({ page }) => {
    test.slow();
    const w = planWorld('free');
    await install(page, w);
    await openEditor(page);
    await openRail(page);

    const row = railRow(page, 'email_subscribe');
    await expect(row.getByText(EN['sections.statusLocked'], { exact: true })).toBeVisible();
    expect(EN['sections.statusLocked']).toBe('Pro · not shown to visitors');
    expect(ES['sections.statusLocked']).toBe('Pro · no visible para visitantes');
    const toggle = page.getByTestId(`section-toggle-${EMAIL}`);
    await expect(toggle, 'drawn off although the row is saved enabled').toHaveAttribute('aria-checked', 'false');
    await expect(row.getByTestId('section-toggle-lock')).toBeVisible();
    expect(Number(await toggle.evaluate((el) => getComputedStyle(el).opacity)), 'dimmed').toBeLessThan(1);
    await expect(row.locator('p').first(), 'the label is dimmed').toHaveClass(/text-white\/40/);
    // The lock sentence no longer says the block can be hidden.
    expect(EN['editor.planLock.emailSubscribe']).not.toMatch(/hide/i);
    expect(ES['editor.planLock.emailSubscribe']).not.toMatch(/ocultar/i);
    // The row fits the narrow panel.
    const m = await measure(page, { row, toggle, lock: row.getByTestId('section-toggle-lock') });
    expect(within(m.toggle, m.row).right, 'the switch stays inside the row').toBeLessThanOrEqual(m.row.width + 0.5);
    expect(within(m.lock, m.row).x).toBeGreaterThanOrEqual(0);

    await toggle.click();
    await expect(page.getByText(UPSELL, { exact: true }).first(), 'the tap raises the upsell').toBeVisible();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(blockWrites(w), 'is_enabled was never written').toEqual([]);
    expect(w.blocks.find((b) => b.id === EMAIL)!.is_enabled, 'the saved setting is kept').toBe(true);

    // The carousel lock does not hide the block: its switch still works.
    const carousel = railRow(page, 'carousel');
    await expect(carousel.getByText(EN['sections.statusShown'], { exact: true })).toBeVisible();
    await expect(carousel.getByTestId('section-toggle-lock')).toHaveCount(0);
    const carToggle = page.getByTestId(`section-toggle-${CAROUSEL}`);
    await expect(carToggle).toHaveAttribute('aria-checked', 'true');
    await carToggle.click();
    await expect.poll(() => blockWrites(w).length, { timeout: 15_000 }).toBe(1);
    expect(blockWrites(w)[0]).toMatchObject({ id: CAROUSEL, body: { is_enabled: false } });
  });

  test('12. Free, canvas: the Email Capture card is dimmed, its toggle drawn off, and a tap raises the upsell; Pro is unchanged', async ({ page }) => {
    test.slow();
    const w = planWorld('free');
    await install(page, w);
    await openEditor(page);

    const toggle = canvasToggle(page, EN['blocks.email_subscribe.title']);
    await expect(toggle).toBeVisible({ timeout: 20_000 });
    await expect(toggle, 'drawn off and locked').toHaveAttribute('data-toggle-state', 'locked');
    await expect(toggle, 'the knob sits at off').not.toHaveClass(/bg-\[#C9A55C\]/);
    const card = toggle.locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    expect(Number(await card.evaluate((el) => getComputedStyle(el).opacity)), 'dimmed as a switched-off block is').toBeCloseTo(0.4, 2);
    await toggle.click();
    await expect(page.getByText(UPSELL, { exact: true }).first()).toBeVisible();
    expect(blockWrites(w), 'is_enabled was never written').toEqual([]);
    // The carousel's toggle is a working toggle.
    await expect(canvasToggle(page, EN['blocks.carousel.title'])).toHaveAttribute('data-toggle-state', 'on');

    // Pro: nothing is locked and the same tap writes.
    w.plan = 'pro';
    await openEditor(page);
    const proToggle = canvasToggle(page, EN['blocks.email_subscribe.title']);
    await expect(proToggle).toHaveAttribute('data-toggle-state', 'on', { timeout: 20_000 });
    await openRail(page);
    await expect(railRow(page, 'email_subscribe').getByText(EN['sections.statusShown'], { exact: true })).toBeVisible();
    await expect(railRow(page, 'email_subscribe').getByTestId('section-toggle-lock')).toHaveCount(0);
    await page.getByTestId(`section-toggle-${EMAIL}`).click();
    await expect.poll(() => blockWrites(w).length, { timeout: 15_000 }).toBe(1);
    expect(blockWrites(w)[0]).toMatchObject({ id: EMAIL, body: { is_enabled: false } });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Phone sign-up. Driven like specs 62 and 102: the battery session, every read
// patched and every write captured by the onboarding harness. No account is made.

type StepRead = {
  step: number; scrollY: number; docHeight: number; viewport: number;
  bar: Box | null; heading: Box | null; headingText: string;
  backdropImages: number; photoInStep: number;
  row: { scrollWidth: number; clientWidth: number; children: { tag: string; left: number; right: number; width: number }[]; labelsRight: number; gap: number } | null;
};
/** One read of where a step sits: scroll, the top bar, the heading, and what shows the photo. */
const readStep = (page: Page, step: number): Promise<StepRead> => page.evaluate((n) => {
  const box = (el: Element | null) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
  };
  // EDITOR.LINK.1 6a: the phone top bar is found by its test id (it is px-4 now).
  const bar = document.querySelector('[data-testid="onboarding-topbar"]');
  const heading = document.querySelector('h2');
  const kids = bar ? Array.from(bar.children).map((c) => {
    const r = c.getBoundingClientRect();
    return { tag: c.tagName.toLowerCase() + (c.className ? '.' + String(c.className).split(' ')[0] : ''), left: r.left, right: r.right, width: r.width };
  }) : [];
  const labels = bar ? Array.from(bar.querySelectorAll('span.whitespace-nowrap')).map((s) => s.getBoundingClientRect().right) : [];
  return {
    step: n,
    scrollY: window.scrollY,
    docHeight: document.documentElement.scrollHeight,
    viewport: window.innerHeight,
    bar: box(bar),
    heading: box(heading),
    headingText: heading?.textContent?.trim() ?? '',
    backdropImages: document.querySelectorAll('div[aria-hidden="true"].fixed img').length,
    photoInStep: Array.from(document.querySelectorAll('img')).filter((i) => !i.closest('div[aria-hidden="true"].fixed') && i.getBoundingClientRect().width > 0).length,
    row: bar ? {
      scrollWidth: bar.scrollWidth, clientWidth: bar.clientWidth, children: kids, labelsRight: Math.max(0, ...labels),
      // The wordmark's right edge to step 1's left edge (its circle or its label, whichever starts first).
      gap: (bar.children[1]?.querySelector('.flex-col.items-center')?.getBoundingClientRect().left ?? NaN) - bar.children[0].getBoundingClientRect().right,
    } : null,
  };
}, step);

/** The step that is showing has settled: its slide-in is over and its heading is the one expected. */
async function stepSettled(page: Page, heading: string) {
  await expect(page.locator('h2').filter({ hasText: heading }).first()).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => page.locator('h2').count(), { timeout: 15_000, message: 'the leaving step is gone' }).toBe(1);
  await page.waitForTimeout(450);
}
const HEADINGS = (style: Style) => ({
  2: EN['onboardingFlow.yourProfile'],
  3: style === 'full_bleed' ? EN['onboardingFlow.chooseButtons'] : 'Choose Your Vibe',
  4: EN['onboardingFlow.yourSocialPlatforms'],
  5: EN['onboardingFlow.youreLive'],
});

/** Sign-up at a phone width, to step 2 with a photo picked and accepted. */
async function signUpWithPhoto(page: Page, style: Style, vp: { width: number; height: number }) {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.evaluate(() => { try { window.sessionStorage.clear(); } catch { /* no storage yet */ } }).catch(() => {});
  await page.setViewportSize(vp);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const h = await installOnboarding(page);
  const scope = await toOnboardingStepTwo(page, style, false, EN);
  await scope.locator('input[type="file"]').setInputFiles(PORTRAIT);
  await photoEditorReady(page);
  await editorOk(page).click();
  await expect(heroDialog(page)).toHaveCount(0, { timeout: 30_000 });
  await expect(scope.getByText(EN['onboardingFlow.changePhoto'], { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => h.uploads.length, { timeout: 60_000, message: 'the pick-time uploads were captured' }).toBeGreaterThanOrEqual(1);
  await stepSettled(page, HEADINGS(style)[2]);
  return h;
}
/** Continue from the step showing; `scrollFirst` scrolls it to its bottom before the tap. */
async function nextStep(page: Page, from: number, style: Style, scrollFirst = false) {
  if (scrollFirst) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(200);
  }
  const button = from === 2 ? page.getByTestId('onb-continue')
    : page.getByRole('button', { name: EN['onboardingFlow.continue'], exact: true });
  await button.scrollIntoViewIfNeeded();
  await button.click();
  await stepSettled(page, HEADINGS(style)[(from + 1) as 3 | 4 | 5]);
}

const PHONES = [{ width: 390, height: 844 }, { width: 430, height: 932 }];

test.describe('FIRST.RUN.1 — Stage 5: phone sign-up (e)', () => {
  // 390x664 is what an iPhone 14 shows of a page with both Safari bars up. At
  // that height step 3 is taller than the screen, and on the old source step 4
  // opened 117px (hero) / 175px (full screen) down, its top bar off the screen.
  // At 390x844 no step before step 4 can scroll, so the fault never shows there.
  const SHORT = { width: 390, height: 664 };

  for (const style of ['hero', 'full_bleed'] as const) {
    test(`13. ${style}: every step opens at its top, whatever the last one was scrolled to`, async ({ page }) => {
      test.setTimeout(420_000);
      await signUpWithPhoto(page, style, SHORT);
      const reads: StepRead[] = [await readStep(page, 2)];
      await nextStep(page, 2, style, true);
      reads.push(await readStep(page, 3));
      expect(reads[1].docHeight, 'step 3 is taller than the screen, so it can be scrolled').toBeGreaterThan(SHORT.height);
      await nextStep(page, 3, style, true);
      reads.push(await readStep(page, 4));
      await nextStep(page, 4, style, true);
      reads.push(await readStep(page, 5));

      for (const r of reads) {
        expect(r.scrollY, `step ${r.step} opens at the top (scrollY)`).toBe(0);
        expect(r.bar!.y, `step ${r.step}: the top bar is at the top of the screen`).toBeGreaterThanOrEqual(-0.5);
        expect(r.heading!.y, `step ${r.step}: its heading is below the top bar`).toBeGreaterThan(r.bar!.bottom - 0.5);
        expect(r.heading!.bottom, `step ${r.step}: its heading is above the fold`).toBeLessThan(r.viewport);
        // The top bar row holds its parts without overflowing at 390.
        expect(r.row!.scrollWidth, `step ${r.step}: the top bar does not overflow`).toBeLessThanOrEqual(r.row!.clientWidth);
        expect(r.row!.gap, `step ${r.step}: the wordmark and step 1 are at least 12 px apart`).toBeGreaterThanOrEqual(12);
      }
    });
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// Pictures for Joey and the architect, and Stage 0's measurements.
//   FR1_PICTURES=before|after  → Claude outputs/FIRST.RUN.1-pictures/<before|after>/parts/
// Generated pictures only; mocked reads; nothing is written anywhere but those PNGs.

const SHOTS = process.env.FR1_PICTURES;
const OUT = path.join(process.cwd(), 'Claude outputs', 'FIRST.RUN.1-pictures', SHOTS || 'none', 'parts');

test.describe('FIRST.RUN.1 — pictures', () => {
  test.skip(!SHOTS, 'set FR1_PICTURES=before or after to write the pictures');

  const file = (name: string) => path.join(OUT, `${test.info().project.name}-${name}.png`);
  const shoot = async (target: Page | Locator, name: string, opts: Record<string, unknown> = {}) => {
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(file(name), await target.screenshot({ animations: 'disabled', ...opts }));
  };
  const note = (name: string, data: unknown) => {
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, `${test.info().project.name}-${name}.json`), JSON.stringify(data, null, 2));
  };
  const settle = (page: Page, ms = 700) => page.waitForTimeout(ms);

  test('editor panels: the sample link, Main button and Products', async ({ page }) => {
    test.setTimeout(600_000);
    test.skip(test.info().project.name !== 'desktop', 'editor panel pictures are taken once, on desktop');
    const w = world([block(CTA, 'primary_cta', 0), block(LINKS, 'links', 1), block(PRODUCTS, 'product_cards', 2)], [
      SAMPLE_CTA(), SAMPLE_LINK(), SAMPLE_LINK({ id: 'fr1-sample-link-button', label: 'Latest Blog Post', url: 'https://example.com/blog', subtitle: 'Read my latest content', size: 'medium', order_index: 1 }),
      ...SAMPLE_PRODUCTS(),
    ]);
    await install(page, w);
    await openEditor(page);
    await openLink(page, 'My Website');
    await settle(page);
    await shoot(panelOf(page), 'links-sample-panel');
    await page.getByTestId('link-detail-cancel').click();
    await expect(saveBtn(page)).toHaveCount(0);
    await openLink(page, 'Latest Blog Post');
    await settle(page);
    await shoot(panelOf(page), 'links-sample-large-button-panel');
    await page.getByTestId('link-detail-cancel').click();
    await expect(saveBtn(page)).toHaveCount(0);

    const label = panelOf(page).locator('#label');
    await openBlock(page, EN['blocks.primary_cta.title'], label);
    await settle(page);
    await shoot(panelOf(page), 'cta-sample-panel');
    await panelOf(page).getByRole('button', { name: EN['blockEditor.cancel'], exact: true }).click();
    await expect(label).toHaveCount(0);

    const tiles = panelOf(page).locator('.grid.grid-cols-2 > div.aspect-square');
    await openBlock(page, EN['blocks.product_cards.title'], tiles.first());
    await tiles.first().click();
    await settle(page);
    await shoot(panelOf(page), 'products-sample-panel');
  });

  test('a pasted link: the Large card and the Large button, in the panel and on the page', async ({ page }) => {
    test.setTimeout(600_000);
    test.skip(test.info().project.name !== 'desktop', 'taken once, on desktop');
    // The card.
    let w = world([block(LINKS, 'links', 0)], [item('fr1-keep', LINKS, 0, { label: 'Keeps the canvas alive' })]);
    await install(page, w);
    await installPictures(page);
    await stubUnfurl(page, w, PASTED_META);
    await openEditor(page);
    await addLink(page);
    await urlField(page).fill(PASTED);
    await expect(preview(page).locator('.lb-cover img')).toHaveCount(1, { timeout: 20_000 });
    await loaded(preview(page).locator('.lb-cover img'));
    await settle(page, 2200);
    await shoot(panelOf(page), 'pasted-card-panel');
    await saveBtn(page).click();
    await expect.poll(() => itemWrites(w).length, { timeout: 20_000 }).toBe(1);
    note('pasted-card-saved-row', itemWrites(w)[0].body);
    await openPublic(page, { width: 390, height: 844 });
    const liveCard = publicCard(page, PASTED);
    await expect(liveCard).toBeVisible({ timeout: 30_000 });
    await loaded(liveCard.locator('img').first());
    await settle(page, 1500);
    await shoot(liveCard, 'pasted-card-public');

    // The button.
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    w = world([block(LINKS, 'links', 0)], [
      item('fr1-keep', LINKS, 0, { label: 'Keeps the canvas alive' }),
      // Fault g's second half: a Photo uploaded through "Use link icon" while a card picture is set.
      item('fr1-both', LINKS, 1, { label: 'Photo chosen, picture set', size: 'medium', image_url: OG_URL, style_json: { icon_image: `${SUPA}/storage/v1/object/public/page-assets/${PINNED_TEST_USER_ID}/thumb-fr1.png` } }),
      item('fr1-carried', LINKS, 2, { label: 'Saved button with a picture', size: 'medium', image_url: OG_URL }),
    ]);
    await install(page, w);
    await installPictures(page);
    await stubUnfurl(page, w, PASTED_META);
    await openEditor(page);
    await addLink(page);
    await sizeButton(page, 'buttons', 'large').click();
    await urlField(page).fill(PASTED);
    await expect(titleField(page)).not.toHaveValue('', { timeout: 20_000 });
    await settle(page, 2200);
    await shoot(panelOf(page), 'pasted-button-panel');
    await saveBtn(page).click();
    await expect.poll(() => itemWrites(w).length, { timeout: 20_000 }).toBe(1);
    note('pasted-button-saved-row', itemWrites(w)[0].body);
    await page.waitForTimeout(800);
    await openLink(page, 'Photo chosen, picture set');
    await settle(page, 1200);
    await shoot(panelOf(page), 'button-photo-and-picture-panel');
    await openPublic(page, { width: 390, height: 844 });
    for (const [href, name] of [
      [PASTED, 'pasted-button-public'],
      [`${FIX}/fr1-both`, 'button-photo-and-picture-public'],
      [`${FIX}/fr1-carried`, 'saved-button-with-picture-public'],
    ]) {
      const live = publicCard(page, href);
      await expect(live).toBeVisible({ timeout: 30_000 });
      await settle(page, 1200);
      await shoot(live, name);
    }
  });

  test('Free plan: the Sections row and the canvas card for Email Capture', async ({ page }) => {
    test.setTimeout(600_000);
    test.skip(test.info().project.name !== 'desktop', 'taken once, on desktop');
    const w = world([
      block(LINKS, 'links', 0), block(EMAIL, 'email_subscribe', 1, { title: 'Email Subscribe' }),
    ], [
      item('fr1-keep', LINKS, 0, { label: 'Keeps the canvas alive' }),
      item('fr1-email', EMAIL, 0, {
        label: 'Stay up to date', url: '#', subtitle: 'Thanks for subscribing!', size: null,
        badge: JSON.stringify({ title: 'Stay up to date', placeholder: 'your@email.com', button_label: 'Subscribe', success_message: 'Thanks for subscribing!', redirect_url: '', collect_name: false, name_placeholder: 'Your name' }),
      }),
    ], 'free');
    await install(page, w);
    await openEditor(page);
    const title = frameOf(page).locator('span', { hasText: new RegExp(`^${EN['blocks.email_subscribe.title']}$`) });
    await expect(title).toBeVisible({ timeout: 20_000 });
    const card = title.locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await card.scrollIntoViewIfNeeded();
    await settle(page, 1200);
    await shoot(card, 'email-capture-canvas-card');
    await page.getByRole('button', { name: 'Edit Profile' }).filter({ visible: true }).first().click();
    const row = page.locator('[data-testid="section-row"][data-section-type="email_subscribe"]');
    await expect(row).toBeVisible({ timeout: 20_000 });
    await settle(page, 1200);
    await shoot(row, 'email-capture-sections-row');
    await shoot(page.getByTestId('sections-rail'), 'email-capture-sections-list');
  });

  // 390x664 is what an iPhone 14 shows of a page with both Safari bars up: the
  // height at which a sign-up step is taller than the screen and can be scrolled.
  for (const style of ['hero', 'full_bleed'] as const) {
    for (const vp of [...PHONES, { width: 390, height: 664 }]) {
      test(`sign-up, ${style}, ${vp.width}x${vp.height}: steps 2 to 5 with a photo picked`, async ({ page }) => {
        test.setTimeout(900_000);
        const tag = `signup-${style}-${vp.width}x${vp.height}`;
        const reads: (StepRead & { how: string })[] = [];

        // Run 1: step 4 reached normally.
        await signUpWithPhoto(page, style, vp);
        reads.push({ ...(await readStep(page, 2)), how: 'after the pick' });
        await shoot(page, `${tag}-step2`);
        await nextStep(page, 2, style);
        reads.push({ ...(await readStep(page, 3)), how: 'normal' });
        await shoot(page, `${tag}-step3`);
        await nextStep(page, 3, style);
        reads.push({ ...(await readStep(page, 4)), how: 'normal' });
        await shoot(page, `${tag}-step4-normal`);
        await nextStep(page, 4, style);
        reads.push({ ...(await readStep(page, 5)), how: 'normal' });
        await shoot(page, `${tag}-step5`);

        // Run 2: step 3 scrolled to its bottom before Continue.
        await signUpWithPhoto(page, style, vp);
        await nextStep(page, 2, style);
        await nextStep(page, 3, style, true);
        reads.push({ ...(await readStep(page, 4)), how: 'step 3 scrolled to its bottom first' });
        await shoot(page, `${tag}-step4-after-scroll`);
        await nextStep(page, 4, style, true);
        reads.push({ ...(await readStep(page, 5)), how: 'step 4 scrolled to its bottom first' });
        note(`${tag}-measurements`, reads);
      });
    }
  }
});

test.describe('FIRST.RUN.1 — pictures: the public pin', () => {
  test.skip(!SHOTS, 'set FR1_PICTURES=before or after to write the pictures');
  // A signed-out visitor, behind the same write guard as every other test.
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const vp of PHONES) {
    test(`public pin ${vp.width}x${vp.height}: the battery page, top of page`, async ({ page }) => {
      test.setTimeout(300_000);
      await page.setViewportSize(vp);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const take of ['a', 'b']) {
        await page.goto(`/${TEST_HANDLE}`);
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        // Lazy pictures below the fold never load: only what the top of the page shows has to be in.
        await expect.poll(() => page.evaluate(() => Array.from(document.images)
          .filter((i) => { const r = i.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth; })
          .filter((i) => !(i.complete && i.naturalWidth > 0)).map((i) => i.currentSrc || i.src)), { timeout: 30_000 }).toEqual([]);
        await page.waitForTimeout(3000);
        await page.evaluate(() => window.scrollTo(0, 0));
        fs.mkdirSync(OUT, { recursive: true });
        fs.writeFileSync(
          path.join(OUT, `${test.info().project.name}-public-pin-${vp.width}x${vp.height}-${take}.png`),
          await page.screenshot({ animations: 'disabled' }),
        );
      }
    });
  }
});
