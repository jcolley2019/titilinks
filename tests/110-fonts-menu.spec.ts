// FONTS.MENU.1 — one Fonts menu (Edit Profile → Fonts) with two tabs: "Your
// name" (theme_json.typography.display_font, absent = Playfair Display) and
// "Rest of page" (theme_json.typography.font, default Inter), and the name on
// the live page rendered in the font the creator picked.
//
// FIXTURE MODEL (spec 105's). The battery account, read through patched rows:
// the public `pages_public` read and the editor's own `pages` read pass through
// with their theme pinned and the typography under test written in. The owner's
// plan is pinned on the wire too. No real write: the editor's `pages` saves are
// captured and answered 204, snapshots are answered from a stub, every other
// mutation falls to the deny fixture (public pages abort them all).
//
// FONTS.MENU.1a adds pages with their own blocks (`Pin.blocks`: the modes, blocks
// and items reads are answered from the spec) for the page font on the link cards
// and block titles. FONTS.MENU.1b uses them for titles that take a second line.
//
// Fonts are read in ONE evaluate per surface: the name, the @handle, the page's
// root wrapper and the text of the blocks under the header.

import { test, expect, type Page, type Route } from './fixtures';
import { TEST_HANDLE } from './helpers/auth';

type Typography = Record<string, unknown>;
type PlanPin = 'pro' | 'free' | 'loading';
interface Pin {
  typography: Typography;
  look?: Record<string, string>;
  displayName?: string;
  plan?: PlanPin;
  /** The page's blocks, instead of the account's own. */
  blocks?: FixtureBlock[];
}
interface FixtureBlock { type: string; title?: unknown; items?: Array<Record<string, unknown>> }

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const PLAYFAIR = 'Playfair Display';
const INTER_STACK = 'Inter, sans-serif';
/** The files of the seven fonts this brick added. */
const SEVEN = /\/(montserrat|poppins|anton|cormorant-garamond|cinzel|dancing-script|baloo-2)-[^/]*\.woff2/;

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

function pinTheme(raw: unknown, pin: Pin) {
  const t = clone(raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  t.background = { ...(t.background || {}), type: 'solid', solid_color: '#14181f', gradient_css: '', image_url: '' };
  t.typography = clone(pin.typography);
  t.auto_contrast = false;
  t.pageStyle = 'hero';
  t.pages = { ...(t.pages || {}), page1: { ...(t.pages?.page1 || {}), style: 'hero' } };
  t.heroConfig = { fit: 'fill', posY: 25 };
  delete t.look;
  if (pin.look) t.look = { v: 1, options: { ...pin.look } };
  return t;
}

async function rewriteRows(route: Route, fn: (row: any) => any) {
  const res = await route.fetch();
  const body = await res.json();
  const out = Array.isArray(body)
    ? body.map((r) => (r && 'theme_json' in r ? fn(r) : r))
    : body && typeof body === 'object' && 'theme_json' in body ? fn(body) : body;
  await route.fulfill({ response: res, body: JSON.stringify(out) });
}

const FIXTURE = 'https://fixture.titilinks.test';
const PHOTO = `${FIXTURE}/fonts-menu/photo.svg`;
const MODE = '00000000-0000-4000-8000-0000000000a1';

/** Answers the page's modes, blocks and items. No-op for a page without `blocks`. */
async function serveBlocks(page: Page, pin: Pin) {
  if (!pin.blocks) return;
  const stamp = { created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' };
  const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  // The editor adds any default block a page lacks; hidden ones keep it from trying.
  const missing = ['primary_cta', 'product_cards', 'social_links', 'links', 'gallery'].filter((type) => !pin.blocks!.some((b) => b.type === type));
  const shown = pin.blocks.length;
  const blocks = [...pin.blocks, ...missing.map((type): FixtureBlock => ({ type }))].map((b, i) => ({
    id: uuid(100 * (i + 1)), mode_id: MODE, type: b.type, is_enabled: i < shown, order_index: i, ...stamp,
    title: b.title == null || typeof b.title === 'string' ? b.title ?? null : JSON.stringify(b.title),
  }));
  const items: Array<Record<string, unknown>> = pin.blocks.flatMap((b, i) => (b.items ?? []).map((item, k) => ({
    id: uuid(100 * (i + 1) + k + 1), block_id: blocks[i].id, order_index: k, label: '', subtitle: null, url: `${FIXTURE}/${i}-${k}`,
    image_url: null, size: null, badge: null, bg_color: null, title_color: null, style_json: null, is_adult: false, cta_label: null,
    price: null, compare_at_price: null, currency: null, starts_at: null, ends_at: null, archived_at: null, ...stamp, ...item,
  })));
  const only = <T extends Record<string, unknown>>(rows: T[], url: string, key: string) => {
    const want = new URL(url).searchParams.get(key);
    return want ? rows.filter((r) => want.includes(String(r[key]))) : rows;
  };
  await page.route(`${FIXTURE}/**`, (route) => route.fulfill({
    contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' },
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><rect width="900" height="900" fill="#1c2c48"/><circle cx="600" cy="300" r="160" fill="#e8c454"/></svg>',
  }));
  await page.route((u) => u.pathname === '/rest/v1/modes', (route) => (route.request().method() === 'GET'
    ? route.fulfill({ json: [{ id: MODE, page_id: MODE, type: 'page1', sticky_cta_enabled: false, ...stamp }] }) : route.fallback()));
  await page.route((u) => u.pathname === '/rest/v1/blocks', (route) => {
    const req = route.request();
    if (req.method() !== 'GET') return route.fallback();
    const rows = only(only(blocks, req.url(), 'type'), req.url(), 'id');
    return route.fulfill({ json: /pgrst\.object/.test(req.headers().accept ?? '') ? rows[0] : rows });
  });
  await page.route((u) => u.pathname === '/rest/v1/block_items', (route) => {
    const req = route.request();
    if (req.method() !== 'GET') return route.fallback();
    const rows = only(only(items, req.url(), 'block_id'), req.url(), 'id');
    return route.fulfill({ json: /pgrst\.object/.test(req.headers().accept ?? '') ? rows[0] : rows });
  });
}

const fontsReady = (page: Page) =>
  page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));

/** The public page, read pinned. Every mutation is aborted. */
async function openPublic(page: Page, pin: Pin) {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.route('**/*.supabase.co/**', async (route) => {
    const req = route.request();
    if (!MUTATING.has(req.method()) || req.url().includes('/rest/v1/rpc/get_public_')) return route.fallback();
    return route.abort('blockedbyclient');
  });
  const plan = pin.plan === 'free' ? 'free' : 'pro';
  await page.route('**/rest/v1/rpc/get_public_page_branding*', (route) =>
    route.fulfill({ json: [{ plan, show_badge: true, referral_code: null }] }));
  await page.route('**/rest/v1/rpc/get_public_page_plan*', (route) => route.fulfill({ json: plan }));
  await page.route('**/rest/v1/pages_public*', async (route) => {
    if (route.request().method() !== 'GET' || !route.request().url().includes('handle=eq.')) return route.fallback();
    return rewriteRows(route, (row) => ({ ...row, display_name: pin.displayName ?? 'Your Name', theme_json: pinTheme(row.theme_json, pin) }));
  });
  await serveBlocks(page, pin);
  await page.goto(`/${TEST_HANDLE}`);
  await expect(page.locator('[data-name-scrim] h1').first()).toBeVisible({ timeout: 30_000 });
  await fontsReady(page);
}

interface Canvas {
  /** Every captured `pages` save, whole body. */
  saves: any[];
  /** Any other mutation the editor tried. */
  other: string[];
  /** What the editor last read as theme_json. */
  saved: () => any;
  releasePlan: () => void;
}

/** The editor, its own `pages` read and the owner's plan pinned. A captured
 *  save becomes what the next read returns, as a real save would. */
async function openCanvas(page: Page, pin: Pin): Promise<Canvas> {
  const saves: any[] = [];
  const other: string[] = [];
  let theme: any;
  let releasePlan: () => void = () => {};
  const planHeld = new Promise<void>((resolve) => { releasePlan = resolve; });
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.route('**/*.supabase.co/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (MUTATING.has(req.method()) && path !== '/rest/v1/pages' && !/auth\/v1\/token|rpc\/(track_event|get_public_|set_my_language)|profile_snapshots/.test(path)) {
      other.push(`${req.method()} ${path}`);
    }
    return route.fallback();
  });
  await page.route('**/rest/v1/rpc/set_my_language*', (route) => route.fulfill({ status: 204, body: '' }));
  // DesignEditor's Reset takes the safety-net snapshot first.
  await page.route('**/rest/v1/profile_snapshots*', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 201, json: { id: '00000000-0000-0000-0000-000000000001', kind: 'auto', name: 'auto', payload: {}, created_at: new Date().toISOString() } })
      : route.request().method() === 'GET' ? route.fulfill({ json: [] }) : route.fulfill({ status: 204, body: '' }));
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
      saves.push(body);
      if (body?.theme_json) theme = body.theme_json;
      return route.fulfill({ status: 204, body: '' });
    }
    return rewriteRows(route, (row) => {
      theme ??= pinTheme(row.theme_json, pin);
      return { ...row, ...('display_name' in row ? { display_name: pin.displayName ?? 'Your Name' } : {}), theme_json: theme };
    });
  });
  await serveBlocks(page, pin);
  await page.goto('/dashboard/editor');
  await expect(canvasName(page)).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle', { timeout: pin.plan === 'loading' ? 4_000 : 20_000 }).catch(() => {});
  await fontsReady(page);
  return { saves, other, saved: () => theme, releasePlan };
}

/** The name on the visible canvas: the moved text, or the type-in-place input. */
const canvasName = (page: Page) =>
  page.locator('h1[data-name-moved], input[placeholder^="@"]').filter({ visible: true }).first();

/** The slide-in panel (ProfileDashboard). */
const panel = (page: Page) => page.locator('.fixed.top-16');
const row = (page: Page, key: string) => panel(page).getByTestId(`font-row-${key}`);

async function openFonts(page: Page, tab: 'name' | 'page' = 'name', labels = { edit: /^edit profile$/i, row: /^Fonts\b/ }) {
  await page.getByRole('button', { name: labels.edit }).filter({ visible: true }).first().click();
  await panel(page).getByRole('button', { name: labels.row }).click();
  await expect(panel(page).getByTestId('fonts-panel')).toBeVisible();
  if (tab === 'page') await panel(page).getByTestId('fonts-tab-page').click();
}

interface Fonts { name: string; handle: string; page: string; blocks: string[] }

/** Computed font stacks (quotes dropped) of one surface, in one read. */
function readFonts(page: Page, surface: 'public' | 'canvas'): Promise<Fonts> {
  return page.evaluate((surface) => {
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    };
    const stack = (el: Element) => getComputedStyle(el).fontFamily.replace(/["']/g, '');
    const pick = (sel: string) => [...document.querySelectorAll(sel)].find(shown);
    const name = surface === 'public'
      ? pick('[data-name-scrim] h1')
      : pick('h1[data-name-moved]') ?? pick('input[placeholder^="@"]');
    if (!name) throw new Error(`no name on the ${surface} surface`);
    const root = name.closest('[class*="max-w-[640px]"]')!;
    const handle = [...root.querySelectorAll('p')].find((p) => shown(p) && (p.textContent ?? '').trim().startsWith('@'))!;
    // Text the page itself owns: not a heading (index.css), not the header, no font of its own.
    const blocks = [...root.querySelectorAll('span, p, a, button')].filter((el) =>
      shown(el) && el !== handle && !el.closest('h1, h2, h3, [data-icon-row]') && !el.closest('[style*="font-family"]:not([class*="max-w-[640px]"])')
      && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()));
    return { name: stack(name), handle: stack(handle), page: stack(root), blocks: [...new Set(blocks.map(stack))] };
  }, surface);
}

const first = (stack: string) => stack.split(',')[0].trim();

/** Whether a real face of `family` has loaded. */
const faceLoaded = (page: Page, family: string) =>
  page.evaluate((family) => [...document.fonts].some((f) => f.family.replace(/["']/g, '') === family && f.status === 'loaded'), family);

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); });

// ── 1. The menu ─────────────────────────────────────────────────────────────

const LANGS = [
  {
    lang: 'en', edit: /^edit profile$/i, row: /^Fonts\b/, title: 'Fonts', subtitle: 'Your name and the rest of your page',
    tabs: ['Your name', 'Rest of page'], sample: 'The quick brown fox jumps over the lazy dog',
    customize: 'Choose background, text colors and buttons', hub: 'Name, size, color, and effects', hubTabs: ['Name', 'Layout', 'Color', 'Effects'],
    hubRow: /^Name & Handle/,
  },
  {
    lang: 'es', edit: /^editar perfil$/i, row: /^Fuentes\b/, title: 'Fuentes', subtitle: 'Tu nombre y el resto de tu página',
    tabs: ['Tu nombre', 'Resto de la página'], sample: 'El veloz murciélago hindú comía feliz cardillo y kiwi',
    customize: 'Elige fondo, colores de texto y botones', hub: 'Nombre, tamaño, color y efectos', hubTabs: null,
    hubRow: /^Nombre y usuario/,
  },
] as const;

for (const L of LANGS) {
  test(`${L.lang}: the Fonts row sits under Name & Handle and opens two tabs; the old Font tabs are gone`, async ({ page }) => {
    await page.addInitScript((lang) => localStorage.setItem('titilinks-language', lang), L.lang);
    await openCanvas(page, { typography: { font: 'inter', text_color: '#ffffff' } });
    await page.getByRole('button', { name: L.edit }).filter({ visible: true }).first().click();
    const p = panel(page);
    const fontsRow = p.getByRole('button', { name: L.row });
    await expect(fontsRow).toContainText(L.subtitle);
    await expect(p.getByText(L.customize, { exact: true })).toBeVisible();
    await expect(p.getByText(L.hub, { exact: true })).toBeVisible();
    // Directly under Name & Handle.
    const order = await p.getByRole('button').evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()));
    const at = order.findIndex((o) => L.hubRow.test(o));
    expect(order[at + 1], 'the row after Name & Handle').toBe(`${L.title}${L.subtitle}`);

    // From a scrolled menu it still opens at its top.
    await fontsRow.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await fontsRow.click();
    await expect(p.getByRole('heading', { name: L.title, exact: true })).toBeVisible();
    await expect(p.getByTestId('fonts-tab-name')).toBeInViewport({ ratio: 1 });
    for (const [key, label] of [['name', L.tabs[0]], ['page', L.tabs[1]]] as const) {
      const tab = p.getByTestId(`fonts-tab-${key}`);
      await expect(tab).toHaveText(label);
      await tab.click();
      await expect(p.getByTestId('font-upload-cta')).toBeVisible();
      const keys = await p.locator('[data-testid^="font-row-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.replace('font-row-', '')));
      const catalog = ['inter', 'system', 'playfair', 'bebas', 'abril', 'pacifico', 'orbitron', 'caveat', 'archivo', 'lora', 'patrick', 'space',
        'dmsans', 'barlow', 'sourceserif', 'montserrat', 'poppins', 'anton', 'cormorant', 'cinzel', 'dancing', 'baloo', 'serif', 'mono'];
      const lead = key === 'name' ? 'playfair' : 'inter';
      expect(keys, `${label}: the default first, then the catalog in its own order`).toEqual([lead, ...catalog.filter((k) => k !== lead)]);
      await expect(row(page, lead), `${label}: the default is selected`).toHaveAttribute('aria-pressed', 'true');
      await expect(row(page, 'lora')).toContainText(L.sample);
      expect(first((await row(page, 'lora').locator('span').first().evaluate((el) => getComputedStyle(el).fontFamily)).replace(/["']/g, '')), 'a row is in its own font').toBe('Lora');
      await expect(p.getByTestId('font-row-lock'), 'Pro: no lock').toHaveCount(0);
    }

    // Back, then the two places that had a Font tab.
    await p.locator(':scope > div').first().getByRole('button').first().click();
    await p.getByRole('button', { name: L.hubRow }).click();
    await expect(p.getByTestId('hub-username')).toBeVisible();
    for (const gone of ['Font', 'Fuente']) await expect(p.getByRole('button', { name: gone, exact: true })).toHaveCount(0);
    if (L.hubTabs) for (const tab of L.hubTabs) await expect(p.getByRole('button', { name: tab, exact: true }).first()).toBeVisible();
  });
}

// ── 2. Live preview, Save, Cancel ───────────────────────────────────────────

test('a name font moves only the name, a page font only the rest; Cancel and closing send nothing; Save sends one update with exactly the changed keys', async ({ page }) => {
  test.setTimeout(120_000);
  const typography = { font: 'inter', text_color: '#ffffff', included_font: 'serif', text_effect: { type: 'none' }, extra_key: 7 };
  const canvas = await openCanvas(page, { typography });
  const start = await readFonts(page, 'canvas');
  expect(first(start.name)).toBe(PLAYFAIR);
  expect(start.handle).toBe(INTER_STACK);
  expect(start.page).toBe(INTER_STACK);

  await openFonts(page);
  const p = panel(page);
  const save = p.getByRole('button', { name: 'Save', exact: true });
  await expect(save, 'nothing changed yet').toBeDisabled();

  // The name.
  await row(page, 'bebas').click();
  await expect(row(page, 'bebas')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => readFonts(page, 'canvas').then((f) => first(f.name))).toBe('Bebas Neue');
  expect(await readFonts(page, 'canvas'), 'only the name moved').toEqual({ ...start, name: 'Bebas Neue, cursive' });
  await expect.poll(() => faceLoaded(page, 'Bebas Neue')).toBe(true);

  // The rest.
  await p.getByTestId('fonts-tab-page').click();
  await row(page, 'lora').click();
  await expect.poll(() => readFonts(page, 'canvas').then((f) => first(f.page))).toBe('Lora');
  const both = await readFonts(page, 'canvas');
  expect(both.name, 'the name keeps its own font').toBe('Bebas Neue, cursive');
  expect(both.handle, 'the @handle never changes').toBe(INTER_STACK);
  expect(both.blocks, 'the blocks follow the page').toContain('Lora, serif');
  expect(both.blocks, 'and none is left on Inter').not.toContain(INTER_STACK);

  // Cancel: back to what is saved, nothing sent.
  await p.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect.poll(() => readFonts(page, 'canvas')).toEqual(start);
  await expect(save).toBeDisabled();

  // Closing without saving drops the draft too.
  await row(page, 'lora').click();
  await expect.poll(() => readFonts(page, 'canvas').then((f) => first(f.page))).toBe('Lora');
  await p.locator(':scope > div').first().getByRole('button').last().click();
  await expect(p).toHaveCount(0);
  await expect.poll(() => readFonts(page, 'canvas')).toEqual(start);
  expect(canvas.saves, 'nothing sent so far').toEqual([]);

  // Save: ONE update; every other key as it was.
  const before = clone(canvas.saved());
  await openFonts(page);
  await expect(row(page, 'playfair'), 're-opened on what is saved').toHaveAttribute('aria-pressed', 'true');
  await row(page, 'bebas').click();
  await panel(page).getByTestId('fonts-tab-page').click();
  await row(page, 'lora').click();
  await save.click();
  await expect.poll(() => canvas.saves.length).toBe(1);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  expect(canvas.saves).toEqual([{ theme_json: { ...before, typography: { ...typography, font: 'lora', font_everywhere: true, display_font: 'bebas' } } }]);
  await expect(save, 'clean again').toBeDisabled();
  await expect.poll(() => readFonts(page, 'canvas').then((f) => [first(f.name), first(f.page)])).toEqual(['Bebas Neue', 'Lora']);

  // One key at a time; Playfair is stored as absent.
  await panel(page).getByTestId('fonts-tab-name').click();
  await row(page, 'playfair').click();
  await save.click();
  await expect.poll(() => canvas.saves.length).toBe(2);
  expect(canvas.saves[1]).toEqual({ theme_json: { ...before, typography: { ...typography, font: 'lora', font_everywhere: true } } });
  expect(canvas.other, 'no other write at any point').toEqual([]);
});

// ── 3. The public page ──────────────────────────────────────────────────────

test('public: the name has the picked font, loaded; the @handle stays on Inter; no display_font is still Playfair', async ({ page }) => {
  await openPublic(page, { typography: { font: 'lora', display_font: 'bebas', text_color: '#ffffff' } });
  await expect.poll(() => faceLoaded(page, 'Bebas Neue')).toBe(true);
  const picked = await readFonts(page, 'public');
  expect(picked.name).toBe('Bebas Neue, cursive');
  expect(picked.handle).toBe(INTER_STACK);
  expect(picked.page).toBe('Lora, serif');
  expect(picked.blocks).toContain('Lora, serif');

  await openPublic(page, { typography: { font: 'lora', text_color: '#ffffff' } });
  const plain = await readFonts(page, 'public');
  expect(plain.name, 'the stack index.css gives every h1').toBe('Playfair Display, Georgia, serif');
  expect(plain.handle).toBe(INTER_STACK);
  expect(plain.page).toBe('Lora, serif');

  // A key that is not in the catalog (sign-up writes 'modern') is Inter.
  await openPublic(page, { typography: { font: 'modern', text_color: '#ffffff' } });
  expect((await readFonts(page, 'public')).page).toBe(INTER_STACK);
});

test('a default page downloads none of the seven new fonts; a page that uses one downloads it', async ({ page }) => {
  const files: string[] = [];
  page.on('request', (r) => { if (/\.woff2(\?|$)/.test(r.url())) files.push(new URL(r.url()).pathname); });
  await openPublic(page, { typography: { font: 'inter', text_color: '#ffffff' } });
  await page.waitForLoadState('networkidle').catch(() => {});
  expect(files.some((f) => /playfair-display/.test(f)), `the name's own font was seen loading: ${files}`).toBe(true);
  expect(files.filter((f) => SEVEN.test(f)), 'none of the seven').toEqual([]);

  // The same matcher does see them when a page shows text in them.
  await openPublic(page, { typography: { font: 'montserrat', display_font: 'anton', text_color: '#ffffff' } });
  await expect.poll(() => [...new Set(files.filter((f) => SEVEN.test(f)).map((f) => f.match(SEVEN)![1]))].sort()).toEqual(['anton', 'montserrat']);
});

// ── 4. Free ─────────────────────────────────────────────────────────────────

test('free: locked rows raise the upsell and write nothing; only the defaults can be chosen', async ({ page }) => {
  const canvas = await openCanvas(page, { plan: 'free', typography: { font: 'inter', text_color: '#ffffff' } });
  const start = await readFonts(page, 'canvas');
  await openFonts(page);
  const p = panel(page);
  await expect(p.getByTestId('font-upload-upsell')).toBeVisible();
  for (const [tab, open] of [['name', 'playfair'], ['page', 'inter']] as const) {
    await p.getByTestId(`fonts-tab-${tab}`).click();
    await expect(p.getByTestId('font-row-lock')).toHaveCount(23);
    await expect(row(page, open).getByTestId('font-row-lock'), `${tab}: the default is open`).toHaveCount(0);
    await row(page, 'lora').click();
    await expect(page.getByText('More fonts with Pro', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Upgrade to Pro to use any font on your page.', { exact: true }).first()).toBeVisible();
    await expect(row(page, 'lora')).toHaveAttribute('aria-pressed', 'false');
    await expect(row(page, open)).toHaveAttribute('aria-pressed', 'true');
  }
  await expect(p.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  expect(await readFonts(page, 'canvas'), 'the canvas did not move').toEqual(start);
  expect(canvas.saves).toEqual([]);
  expect(canvas.other).toEqual([]);
});

test('free: the font of the page\'s own design keeps rendering and stays selectable', async ({ page }) => {
  const typography = { font: 'lora', included_font: 'lora', text_color: '#ffffff' };
  await openPublic(page, { plan: 'free', typography });
  expect((await readFonts(page, 'public')).page).toBe('Lora, serif');

  const canvas = await openCanvas(page, { plan: 'free', typography });
  expect((await readFonts(page, 'canvas')).page).toBe('Lora, serif');
  await openFonts(page, 'page');
  await expect(row(page, 'lora')).toHaveAttribute('aria-pressed', 'true');
  await expect(row(page, 'lora').getByTestId('font-row-lock')).toHaveCount(0);
  await expect(panel(page).getByTestId('locked-font')).toHaveCount(0);
  // Away and back again.
  await row(page, 'inter').click();
  await expect.poll(() => readFonts(page, 'canvas').then((f) => f.page)).toBe(INTER_STACK);
  await row(page, 'lora').click();
  await expect.poll(() => readFonts(page, 'canvas').then((f) => f.page)).toBe('Lora, serif');
  // The name has no included font.
  await panel(page).getByTestId('fonts-tab-name').click();
  await expect(row(page, 'lora').getByTestId('font-row-lock')).toHaveCount(1);
  expect(canvas.saves).toEqual([]);
});

test('free: fonts saved while on Pro render as the defaults, show as current and locked, and survive a save', async ({ page }) => {
  const typography = { font: 'lora', display_font: 'bebas', included_font: 'serif', text_color: '#ffffff' };
  await openPublic(page, { plan: 'free', typography });
  const pub = await readFonts(page, 'public');
  expect([first(pub.name), pub.page]).toEqual([PLAYFAIR, INTER_STACK]);

  const canvas = await openCanvas(page, { plan: 'free', typography });
  const own = await readFonts(page, 'canvas');
  expect([first(own.name), own.page], 'the creator sees what visitors get').toEqual([PLAYFAIR, INTER_STACK]);
  const before = clone(canvas.saved());

  await openFonts(page);
  const p = panel(page);
  const card = p.getByTestId('locked-font');
  await expect(card).toContainText('Bebas Neue');
  await expect(card).toContainText('Visitors see the default font until you upgrade.');
  await expect(card.getByTestId('plan-lock-tag')).toBeVisible();
  await card.click();
  await expect(page.getByText('More fonts with Pro', { exact: true }).first()).toBeVisible();
  await p.getByTestId('fonts-tab-page').click();
  await expect(card).toContainText('Lora');
  expect((await readFonts(page, 'canvas')).page, 'opening the menu changes nothing').toBe(INTER_STACK);

  // The page's included font is written; the locked name font is carried through.
  await row(page, 'serif').click();
  await p.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => canvas.saves.length).toBe(1);
  expect(canvas.saves[0]).toEqual({ theme_json: { ...before, typography: { ...typography, font: 'serif', font_everywhere: true } } });
  expect(canvas.other).toEqual([]);
});

test('no lock is drawn while the plan loads, and a choice made meanwhile is not written once it turns out Free', async ({ page }) => {
  const pin: Pin = { plan: 'loading', typography: { font: 'lora', display_font: 'bebas', text_color: '#ffffff' } };
  const canvas = await openCanvas(page, pin);
  const loading = await readFonts(page, 'canvas');
  expect([first(loading.name), first(loading.page)], 'what is saved, no flash').toEqual(['Bebas Neue', 'Lora']);
  await openFonts(page);
  const p = panel(page);
  await expect(p.getByTestId('font-row-lock')).toHaveCount(0);
  await expect(p.getByTestId('locked-font')).toHaveCount(0);
  await row(page, 'caveat').click();
  await expect.poll(() => readFonts(page, 'canvas').then((f) => first(f.name))).toBe('Caveat');

  // The held read answers Free: the locks appear, and Save refuses the choice.
  pin.plan = 'free';
  canvas.releasePlan();
  await expect(row(page, 'caveat').getByTestId('font-row-lock')).toHaveCount(1);
  await p.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('More fonts with Pro', { exact: true }).first()).toBeVisible();
  await expect(p.getByTestId('locked-font'), 'back on what is saved').toContainText('Bebas Neue');
  expect(canvas.saves, 'the locked choice is not written').toEqual([]);
  expect(canvas.other).toEqual([]);
});

// ── 5. Customize Profile keeps the fonts; Reset is a built-in design ────────

const EVERY_FONT_KEY = { font: 'lora', font_everywhere: true, display_font: 'bebas', included_font: 'space', text_color: '#ffffff', text_effect: { type: 'shadow', intensity: 4 } };

async function openCustomize(page: Page) {
  const canvas = await openCanvas(page, { typography: EVERY_FONT_KEY });
  await page.getByRole('button', { name: /^edit profile$/i }).filter({ visible: true }).first().click();
  await panel(page).getByRole('button', { name: /^Customize Profile/ }).click();
  return { canvas, p: panel(page) };
}

test('Customize Profile has no Font tab, and its Save keeps every font key', async ({ page }) => {
  const { canvas, p } = await openCustomize(page);
  await expect(p.getByRole('tab')).toHaveText(['Background', 'Text', 'Buttons']);
  await p.getByRole('tab', { name: 'Buttons' }).click();
  await p.getByRole('button', { name: 'Pill', exact: true }).click();
  await p.getByRole('button', { name: 'Square', exact: true }).click();
  await p.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => canvas.saves.length).toBe(1);
  expect(canvas.saves[0].theme_json.typography, 'Save keeps every font key').toEqual(EVERY_FONT_KEY);
});

test('Reset to Default includes its own font and clears the name\'s', async ({ page }) => {
  const { canvas, p } = await openCustomize(page);
  await p.getByRole('button', { name: 'Reset to Default', exact: true }).click();
  await p.getByRole('button', { name: 'Reset to Default', exact: true }).click();
  await expect.poll(() => canvas.saves.length).toBeGreaterThan(0);
  expect(canvas.saves.at(-1).theme_json.typography, 'the reset design\'s own font is included; the name is back on its default')
    .toEqual({ font: 'serif', included_font: 'serif', text_color: '#ffffff' });
});

// ── 6. A moved name in another font fits its box ────────────────────────────

for (const [key, family, stack] of [['bebas', 'Bebas Neue', 'Bebas Neue, cursive'], ['anton', 'Anton', 'Anton, sans-serif']] as const)
test(`a moved Large and Poster name in ${family} fits its box at 360 and 402 wide`, async ({ page }) => {
  test.setTimeout(150_000);
  const sizes = { width: 0, height: 0 };
  for (const width of [360, 402]) {
    Object.assign(sizes, { width, height: 800 });
    await page.setViewportSize(sizes);
    for (const nameScale of ['large', 'poster']) {
      await openPublic(page, {
        displayName: 'Alexandria Montgomery-Wilson',
        typography: { font: 'inter', display_font: key, text_color: '#ffffff' },
        look: { namePlacement: 'photo', nameY: '50', nameScale },
      });
      await expect.poll(() => faceLoaded(page, family)).toBe(true);
      await fontsReady(page);
      const r = await page.evaluate(() => {
        const h1 = document.querySelector('h1[data-name-moved]') as HTMLElement;
        const box = h1.parentElement!.getBoundingClientRect();
        const rects: DOMRect[] = [];
        const walker = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const range = document.createRange();
          range.selectNodeContents(n);
          rects.push(...range.getClientRects());
        }
        return {
          font: getComputedStyle(h1).fontFamily.replace(/["']/g, ''),
          standIn: getComputedStyle(h1.previousElementSibling!).fontFamily.replace(/["']/g, ''),
          faked: [h1, h1.previousElementSibling!].map((el) => getComputedStyle(el).getPropertyValue('font-synthesis-weight')),
          box: [box.left, box.right],
          text: [Math.min(...rects.map((x) => x.left)), Math.max(...rects.map((x) => x.right))],
          widest: Math.max(...rects.map((x) => x.width)) / box.width,
          clipped: h1.scrollWidth > h1.clientWidth + 1,
          sideways: document.scrollingElement!.scrollWidth > document.scrollingElement!.clientWidth + 1,
        };
      });
      const where = `${width} ${nameScale}: ${JSON.stringify(r)}`;
      expect(r.font, where).toBe(stack);
      expect(r.standIn, where).toBe(stack);
      expect(r.faked, where).toEqual(['none', 'none']);
      expect(r.text[0], where).toBeGreaterThanOrEqual(r.box[0] - 0.75);
      expect(r.text[1], where).toBeLessThanOrEqual(r.box[1] + 0.75);
      expect(r.clipped, where).toBe(false);
      expect(r.sideways, where).toBe(false);
      // Measured in its own face, not Playfair: the longest Poster line fills the box
      // (measured in the wider Playfair it would stop well short).
      if (nameScale === 'poster') expect(r.widest, where).toBeGreaterThan(0.93);
    }
  }
});

// ── 7. 390 wide ─────────────────────────────────────────────────────────────

test('390 wide: the menu has no horizontal overflow, Pro or Free', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const plan of ['pro', 'free'] as const) {
    await openCanvas(page, { plan, typography: { font: 'lora', display_font: 'cormorant', text_color: '#ffffff' } });
    await openFonts(page);
    for (const tab of ['name', 'page']) {
      await panel(page).getByTestId(`fonts-tab-${tab}`).click();
      const wide = await panel(page).evaluate((el) => {
        const box = el.getBoundingClientRect();
        const out: string[] = [];
        for (const node of [el, ...el.querySelectorAll<HTMLElement>('*')]) {
          const r = node.getBoundingClientRect();
          if (r.width && (r.left < box.left - 0.5 || r.right > box.right + 0.5)) out.push(`${node.tagName}.${node.className}`);
        }
        if (box.left < -0.5 || box.right > window.innerWidth + 0.5) out.push('the panel');
        if (document.scrollingElement!.scrollWidth > document.scrollingElement!.clientWidth) out.push('the document');
        return out;
      });
      expect(wide, `${plan} / ${tab}`).toEqual([]);
    }
  }
});

// ── 8. FONTS.MENU.1a — the page font reaches everything ─────────────────────

const TITLES = {
  card: ['My Website', 'See what is new', 'My Blog', 'My Portfolio', 'New', 'Contact Me'],
  block: ['Featured reads', 'In the news', 'New collection', 'About me'],
  text: ['A few words about me.', 'Tote bag', 'Opening night', 'First story', 'How I started'],
  own: ['My own font', 'This block has its own font.', 'A bio in its own font.'],
};
const PAGE_BLOCKS: FixtureBlock[] = [
  { type: 'links', items: [
    { label: 'My Website', subtitle: 'See what is new', size: 'big', image_url: PHOTO },
    { label: 'My Blog', size: 'small', image_url: PHOTO },
    { label: 'My Portfolio', size: 'medium', badge: 'New' },
    { label: 'Contact Me', size: 'button' },
  ] },
  { type: 'text', title: { heading: 'About me', body: 'A few words about me.' } },
  { type: 'text', title: {
    heading: 'My own font', body: 'This block has its own font.',
    headingStyle: { font: 'bebas', size: 'lg', bold: true, align: 'left' }, bodyStyle: { font: 'caveat', size: 'base', bold: false, align: 'left' },
  } },
  { type: 'bio', title: { font: 'space', align: 'center', bold: false, size: 'base' }, items: [{ label: 'A bio in its own font.', url: '' }] },
  { type: 'product_cards', title: { layout: 'grid', autoScroll: false }, items: [{ label: 'Tote bag', image_url: PHOTO, price: 24, currency: 'USD' }] },
  { type: 'events', items: [{ label: 'Opening night', subtitle: 'Main Hall', starts_at: '2030-05-04T19:00:00' }] },
  { type: 'carousel', title: { section_title: 'Latest', cardSize: 'big', autoScroll: false }, items: [{ label: 'First story', image_url: PHOTO }] },
  { type: 'content_section', title: { section_title: 'Featured reads', layout: 'grid' }, items: [{ label: 'How I started', image_url: PHOTO }] },
  { type: 'featured_media', title: 'In the news', items: [{ label: 'The interview', image_url: PHOTO }] },
  { type: 'hero_card', items: [{ label: 'New collection', image_url: PHOTO }] },
];

/** First family of every visible text on the page under test, by its words, in
 *  one read. The canvas's own words (section headers, buttons) are in it too. */
const families = (page: Page): Promise<Record<string, string>> =>
  page.evaluate(() => {
    const roots = [...document.querySelectorAll('[class*="max-w-[640px]"]')].filter((el) => el.getBoundingClientRect().width > 0);
    const out: Record<string, string> = {};
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const words = n.nodeValue!.trim();
        if (!words || !n.parentElement!.getClientRects().length) continue;
        out[words] = getComputedStyle(n.parentElement!).fontFamily.split(',')[0].replace(/["']/g, '').trim();
      }
    }
    return out;
  });
const of = (all: Record<string, string>, words: string[]) => [...new Set(words.map((w) => all[w] ?? `missing: ${w}`))];

test('a page font picked in the menu reaches the link cards and block titles, on the canvas and in public; the name, the @handle, a block with its own font and the editor\'s words keep theirs', async ({ page }) => {
  test.setTimeout(120_000);
  // font_style: a template's serif cards. The page font wins over it.
  const typography = { font: 'inter', text_color: '#ffffff', font_style: 'serif' };
  const canvas = await openCanvas(page, { typography, blocks: PAGE_BLOCKS });
  const start = await families(page);
  expect(of(start, TITLES.card)).not.toContain('Lora');
  expect(of(start, TITLES.block)).toEqual([PLAYFAIR]);
  const [name, handle] = await readFonts(page, 'canvas').then((f) => [f.name, f.handle]);

  await openFonts(page, 'page');
  await row(page, 'lora').click();
  await expect.poll(async () => of(await families(page), [...TITLES.card, ...TITLES.block, ...TITLES.text]), 'the whole change, before Save').toEqual(['Lora']);
  const draft = await families(page);
  expect(of(draft, TITLES.own), 'a block with its own font keeps it').toEqual(of(start, TITLES.own));
  expect(await readFonts(page, 'canvas').then((f) => [f.name, f.handle])).toEqual([name, handle]);

  await panel(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => canvas.saves.length).toBe(1);
  expect(canvas.saves[0].theme_json.typography).toEqual({ ...typography, font: 'lora', font_everywhere: true });
  await expect.poll(async () => of(await families(page), [...TITLES.card, ...TITLES.block])).toEqual(['Lora']);

  // The same page without the key: only the cards and the block titles differ.
  await openCanvas(page, { typography: { ...typography, font: 'lora' }, blocks: PAGE_BLOCKS });
  const without = await families(page);
  const moved = Object.keys(draft).filter((w) => w in without && draft[w] !== without[w]);
  expect(moved.filter((w) => ![...TITLES.card, ...TITLES.block].includes(w)), 'nothing else on the canvas changed font').toEqual([]);
  expect(of(without, TITLES.block), 'a page from before the key is as it was').toEqual([PLAYFAIR]);
  expect(of(without, TITLES.card)).not.toContain('Lora');

  await openPublic(page, { typography: canvas.saves[0].theme_json.typography, blocks: PAGE_BLOCKS });
  const pub = await families(page);
  expect(of(pub, [...TITLES.card, ...TITLES.block, ...TITLES.text])).toEqual(['Lora']);
  expect(of(pub, TITLES.own)).toEqual(of(start, TITLES.own));
  const header = await readFonts(page, 'public');
  expect([first(header.name), header.handle]).toEqual([PLAYFAIR, INTER_STACK]);
});

test('a Lora page from before the key opens clean; its own row turns the key on, Inter takes it off, the name tab leaves it alone', async ({ page }) => {
  test.setTimeout(120_000);
  const typography = { font: 'lora', text_color: '#ffffff' };
  const canvas = await openCanvas(page, { typography, blocks: PAGE_BLOCKS });
  await openFonts(page);
  const save = panel(page).getByRole('button', { name: 'Save', exact: true });
  const lastTypography = () => canvas.saves.at(-1)?.theme_json.typography;

  await row(page, 'bebas').click();
  await save.click();
  await expect.poll(() => canvas.saves.length).toBe(1);
  expect(lastTypography(), 'a name font does not add the key').toEqual({ ...typography, display_font: 'bebas' });

  await panel(page).getByTestId('fonts-tab-page').click();
  await expect(row(page, 'lora')).toHaveAttribute('aria-pressed', 'true');
  await expect(save, 'not dirty on open').toBeDisabled();
  expect(of(await families(page), TITLES.block)).toEqual([PLAYFAIR]);
  await row(page, 'lora').click();
  await expect(save, 'the selected row turns it on').toBeEnabled();
  await expect.poll(async () => of(await families(page), [...TITLES.card, ...TITLES.block])).toEqual(['Lora']);
  await save.click();
  await expect.poll(() => canvas.saves.length).toBe(2);
  expect(lastTypography()).toEqual({ ...typography, display_font: 'bebas', font_everywhere: true });

  await panel(page).getByTestId('fonts-tab-name').click();
  await row(page, 'playfair').click();
  await save.click();
  await expect.poll(() => canvas.saves.length).toBe(3);
  expect(lastTypography(), 'nor does it remove it').toEqual({ ...typography, font_everywhere: true });

  await panel(page).getByTestId('fonts-tab-page').click();
  await row(page, 'inter').click();
  await save.click();
  await expect.poll(() => canvas.saves.length).toBe(4);
  expect(lastTypography(), 'the default removes it').toEqual({ ...typography, font: 'inter' });
  await expect.poll(async () => of(await families(page), TITLES.block)).toEqual([PLAYFAIR]);
  await expect.poll(async () => of(await families(page), TITLES.card), 'the cards are back on DM Sans').toEqual(['DM Sans']);
  expect(canvas.other).toEqual([]);
});

test('a font tapped while a save is still landing stays picked and shown, and the next Save keeps the first one\'s change', async ({ page }) => {
  const typography = { font: 'inter', text_color: '#ffffff' };
  const canvas = await openCanvas(page, { typography, blocks: PAGE_BLOCKS });
  await openFonts(page);
  const save = panel(page).getByRole('button', { name: 'Save', exact: true });
  // The re-read after the save is held.
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  let reads = 0;
  await page.route((url) => url.pathname === '/rest/v1/pages', async (route) => {
    if (route.request().method() === 'GET') { reads += 1; await held; }
    return route.fallback();
  });
  await row(page, 'bebas').click();
  await save.click();
  await expect.poll(() => reads).toBeGreaterThan(0);
  await panel(page).getByTestId('fonts-tab-page').click();
  await row(page, 'lora').click();
  await expect(save, 'not before the page is read again').toBeDisabled();
  release();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await expect(row(page, 'lora')).toHaveAttribute('aria-pressed', 'true');
  await expect(save).toBeEnabled();
  expect(of(await families(page), [...TITLES.card, ...TITLES.block]), 'still in the preview').toEqual(['Lora']);
  await save.click();
  await expect.poll(() => canvas.saves.length).toBe(2);
  expect(canvas.saves[1].theme_json.typography).toEqual({ ...typography, display_font: 'bebas', font: 'lora', font_everywhere: true });
});

test('free: the key with a font the plan may not use renders today\'s default look, cards included', async ({ page }) => {
  const typography = { font: 'lora', font_everywhere: true, text_color: '#ffffff' };
  for (const surface of ['public', 'canvas'] as const) {
    if (surface === 'public') await openPublic(page, { plan: 'free', typography, blocks: PAGE_BLOCKS });
    else await openCanvas(page, { plan: 'free', typography, blocks: PAGE_BLOCKS });
    const all = await families(page);
    expect(of(all, TITLES.card), surface).toEqual(['DM Sans']);
    expect(of(all, TITLES.block), surface).toEqual([PLAYFAIR]);
    // Free shows a carousel's items as link cards, so its label is not in this list.
    expect(of(all, TITLES.text.filter((w) => w !== 'First story')), surface).toEqual(['Inter']);
  }
});

// ── 9. FONTS.MENU.1b — a long title takes a second line ─────────────────────

const long = (what: string) => `${what} with a very long name that goes on and on, well past the second line of any card on this page`;
const LONG_ONES = ['Consultation', 'Product', 'Event', 'Venue', 'Story', 'Article', 'Minutes'].map(long);
const SHORT_ONES = ['Contact', 'Tote', 'Opening', 'Hall', 'First', 'Reads', 'Five'];
const LINE_BLOCKS: FixtureBlock[] = [
  { type: 'links', items: [{ label: LONG_ONES[0], size: 'button' }, { label: SHORT_ONES[0], size: 'button' }] },
  { type: 'product_cards', title: { layout: 'grid', autoScroll: false }, items: [LONG_ONES[1], SHORT_ONES[1]].map((label) => ({ label, image_url: PHOTO })) },
  { type: 'events', items: [[LONG_ONES[2], LONG_ONES[3]], [SHORT_ONES[2], SHORT_ONES[3]]].map(([label, subtitle]) => ({ label, subtitle, starts_at: '2030-05-04T19:00:00', style_json: { pinned: true } })) },
  { type: 'carousel', title: { cardSize: 'small', autoScroll: false }, items: [LONG_ONES[4], SHORT_ONES[4]].map((label) => ({ label, image_url: PHOTO })) },
  { type: 'content_section', title: { layout: 'list' }, items: [[LONG_ONES[5], LONG_ONES[6]], [SHORT_ONES[5], SHORT_ONES[6]]].map(([label, subtitle]) => ({ label, subtitle, image_url: PHOTO })) },
];

/** Each title on the page under test, in one read: the lines that show, whether
 *  more follow, its button's height, and whether it stays where it belongs. */
const titles = (page: Page) => page.evaluate(() => {
  const out: Record<string, { lines: number; more: boolean; inside: boolean; button: number | null; icon: number | null }> = {};
  for (const el of document.querySelectorAll<HTMLElement>('.two-lines, .lb-size-button .lb-title')) {
    const box = el.getBoundingClientRect();
    if (!box.width) continue; // the editor's other canvas
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 1);
    const middles = [...new Set(rects.map((r) => Math.round((r.top + r.bottom) / 2)))].sort((a, b) => a - b);
    const shown = middles.filter((m) => m > box.top && m < box.bottom);
    const button = el.closest<HTMLElement>('.lb-size-button');
    const card = (el.closest('a') ?? el.parentElement!).getBoundingClientRect();
    const icon = button?.querySelector('.lb-social')?.getBoundingClientRect();
    // An event's icon, or the button's: from the first line's middle, or the button's own.
    const mark = icon ?? (el.previousElementSibling?.matches('svg') ? el.previousElementSibling.getBoundingClientRect() : null);
    const level = button ? (card.top + card.bottom) / 2 : shown[0];
    out[el.textContent!.trim()] = {
      lines: shown.length,
      more: middles.length > shown.length,
      inside: box.left >= (icon ? icon.right : card.left) - 0.5 && box.right <= card.right + 0.5 && rects.every((r) => r.left >= box.left - 1 && r.right <= box.right + 1),
      button: button ? button.offsetHeight : null,
      icon: mark ? Math.abs((mark.top + mark.bottom) / 2 - level) : null,
    };
  }
  return { out, sideways: document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth };
});

for (const surface of ['public', 'canvas'] as const) {
  for (const font of ['orbitron', 'inter'] as const) {
    test(`${surface}, ${font}: a long title takes two lines on a slim button, a product, an event, a carousel card and a list item; a short one stays on one`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: 390, height: 844 });
      const typography = { font, ...(font === 'orbitron' ? { font_everywhere: true } : {}), text_color: '#ffffff' };
      await (surface === 'public' ? openPublic : openCanvas)(page, { typography, blocks: LINE_BLOCKS });
      for (const width of [390, 360]) {
        await page.setViewportSize({ width, height: 844 });
        await fontsReady(page);
        await expect.poll(() => titles(page).then((r) => Object.keys(r.out).length)).toBe(LONG_ONES.length + SHORT_ONES.length);
        const { out, sideways } = await titles(page);
        for (const [words, lines] of [[LONG_ONES, 2], [SHORT_ONES, 1]] as const) for (const w of words) {
          const where = `${width}: ${w.slice(0, 24)} ${JSON.stringify(out[w])}`;
          expect(out[w], where).toMatchObject({ lines, more: lines === 2, inside: true });
          if (out[w].icon !== null) expect(out[w].icon, `${where}: the icon is level`).toBeLessThanOrEqual(1.5);
        }
        expect(out[SHORT_ONES[0]].button, `${width}: a one-line button is as tall as before`).toBe(44);
        expect(out[LONG_ONES[0]].button, `${width}: a two-line button grows, its lines close together`).toBeGreaterThanOrEqual(50);
        expect(out[LONG_ONES[0]].button).toBeLessThanOrEqual(54);
        expect(sideways, `${width}: no horizontal overflow`).toBeLessThanOrEqual(0);
      }
    });
  }
}

test('the Fonts menu says nothing about long titles', async ({ page }) => {
  await openCanvas(page, { typography: { font: 'orbitron', font_everywhere: true, text_color: '#ffffff' }, blocks: LINE_BLOCKS });
  await openFonts(page, 'page');
  await expect(row(page, 'orbitron')).toHaveAttribute('aria-pressed', 'true');
  await expect(panel(page).getByRole('status')).toHaveCount(0);
  for (const w of LONG_ONES) await expect(panel(page).getByText(w)).toHaveCount(0);
});

// ── 10. FONTS.MENU.1c — no faked bold in the fonts that ship one weight ─────

const boldOwn = (font: string) => ({ font, size: 'base', bold: true, align: 'left' });
const BOLD_BLOCKS: FixtureBlock[] = [
  { type: 'links', items: [{ label: 'My Website', size: 'big', image_url: PHOTO }, { label: 'Contact Me', size: 'button' }] },
  { type: 'text', title: { heading: 'Bold heading', body: 'Bold body.', headingStyle: boldOwn(''), bodyStyle: boldOwn('') } },
  { type: 'text', title: { heading: 'Own bold heading', body: 'Own bold body.', headingStyle: boldOwn('pacifico'), bodyStyle: boldOwn('archivo') } },
  { type: 'bio', title: { font: '', align: 'center', bold: true, size: 'base' }, items: [{ label: 'A bold bio.', url: '' }] },
  { type: 'content_section', title: { section_title: 'Featured reads', layout: 'grid' }, items: [{ label: 'How I started', image_url: PHOTO }] },
];
const PLAIN_WORDS = ['My Website', 'Contact Me', 'Featured reads'];
const BOLD_WORDS = ['Bold heading', 'Bold body.', 'Own bold heading', 'Own bold body.', 'A bold bio.'];

/** font-synthesis-weight of the name (every copy of it on the shown page), and
 *  "synthesis weight" of the texts above, by their words. */
const synthesis = (page: Page) => page.evaluate((words) => {
  const root = [...document.querySelectorAll('[class*="max-w-[640px]"]')].find((el) => el.getBoundingClientRect().width > 0 && el.querySelector('h1, input[placeholder^="@"]'))!;
  const of = (el: Element) => getComputedStyle(el).getPropertyValue('font-synthesis-weight');
  const name = [...root.querySelectorAll('h1, input[placeholder^="@"], [aria-hidden].font-bold')].map(of);
  const text: Record<string, string> = {};
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const w = n.nodeValue!.trim();
    if (words.includes(w)) text[w] = `${of(n.parentElement!)} ${getComputedStyle(n.parentElement!).fontWeight}`;
  }
  return { name, text };
}, [...PLAIN_WORDS, ...BOLD_WORDS]);

for (const surface of ['public', 'canvas'] as const) {
  test(`${surface}: names and titles in a one-weight font are not faked bold; the Bold button still is, and other fonts are as they were`, async ({ page }) => {
    test.setTimeout(150_000);
    const open = surface === 'public' ? openPublic : openCanvas;
    const cases = [
      { font: 'pacifico', display_font: 'pacifico', name: 'none', titles: 'none' },
      { font: 'anton', display_font: 'anton', name: 'none', titles: 'none' },
      { font: 'orbitron', display_font: 'orbitron', name: 'auto', titles: 'auto' },
      // Each on its own: the name's font, then the page's (an uploaded name font keeps its bold).
      { font: 'inter', display_font: 'anton', name: 'none', titles: 'auto' },
      { font: 'anton', display_font: 'custom:Antonio', name: 'auto', titles: 'none' },
    ];
    for (const { name, titles: want, ...fonts } of cases) {
      const typography = { ...fonts, ...(fonts.font === 'inter' ? {} : { font_everywhere: true }), text_color: '#ffffff' };
      await open(page, { typography, blocks: BOLD_BLOCKS });
      const got = await synthesis(page);
      const where = `${JSON.stringify(fonts)} ${JSON.stringify(got)}`;
      expect(got.name.length, where).toBeGreaterThan(0);
      expect([...new Set(got.name)], where).toEqual([name]);
      for (const w of PLAIN_WORDS) expect(got.text[w], `${w}: ${where}`).toMatch(new RegExp(`^${want} [67]00$`));
      for (const w of BOLD_WORDS) expect(got.text[w], `${w}: ${where}`).toBe('auto 700');
    }
  });
}

test('every copy of the name on the canvas, and its preview in Name & Handle, has no faked bold', async ({ page }) => {
  test.setTimeout(120_000);
  const typography = { font: 'inter', display_font: 'pacifico', text_color: '#ffffff' };
  // The input and its hidden copy; then the moved name, its stand-in and the held input.
  for (const [look, copies] of [[{ handlePosition: 'beside' }, 2], [{ namePlacement: 'photo', nameY: '50', nameScale: 'large' }, 3]] as const) {
    await openCanvas(page, { typography, look: { ...look } });
    await expect.poll(() => synthesis(page).then((r) => r.name), JSON.stringify(look)).toEqual(Array(copies).fill('none'));
  }
  await page.getByRole('button', { name: /^edit profile$/i }).filter({ visible: true }).first().click();
  await panel(page).getByRole('button', { name: /^Name & Handle/ }).click();
  const preview = panel(page).locator('input[maxlength="50"]').first();
  await expect(preview).toBeVisible();
  expect(await preview.evaluate((el) => [getComputedStyle(el).fontFamily.replace(/["']/g, ''), getComputedStyle(el).getPropertyValue('font-synthesis-weight')])).toEqual(['Pacifico, cursive', 'none']);
});
