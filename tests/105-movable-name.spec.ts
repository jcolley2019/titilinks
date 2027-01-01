// NAME.MOVE.1 — the movable name (Pro): place, align and size the name on the
// photo. Name & Handle hub → Layout: Alignment (Left · Center · Right), Name
// position (Default, a 0-100 height slider, Top · Middle · Bottom) and Name
// size (Normal · Large · Poster). Stored in theme_json.look.options as
// nameAlign / namePlacement 'photo' / nameY / nameScale.
//
// FIXTURE MODEL (spec 98's). The battery account, read through patched rows:
// the public `pages_public` read and the editor's own `pages` read pass through
// with their theme pinned (solid page colour, explicit Fill, no text effect,
// default header spacing and sizes, Playfair as the page font) and the look
// options under test written in. The photo is a generated flat-shape PNG served
// from a fixture URL. The owner's plan is pinned on the wire too: the public
// page's get_public_page_branding answer and the editor's profiles.plan read.
// No real write: hub saves are captured and answered 204, every other mutation
// falls to the deny fixture (public pages abort them all).
//
// WHERE THINGS ARE MEASURED. Everything is read in ONE evaluate, in the page
// column's own CSS px (the editor frame is scaled; the scale is read off the
// hero box). Vertical positions are measured from the content panel's top edge.
// The hero's LAYOUT slot ends 32 px under that edge, so its top is
// `32 - heroHeight` and the name's upper limit is 64 px (the 56 px top bar + 8)
// under it. Nothing is measured from the painted hero box: the phone-width
// editor paints it 8 px under its slot at rest.

import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { test, expect, type Page, type Route } from './fixtures';
import { TEST_HANDLE } from './helpers/auth';

type Style = 'hero' | 'full_bleed';
type Options = Record<string, string>;
type PhotoKind = 'shapes' | 'bright-top' | 'dark-top';
type PlanPin = 'pro' | 'free' | 'loading' | 'error';
type Surface = 'public' | 'canvas' | 'visitor';
interface Pin {
  style: Style;
  options?: Options;
  displayName?: string;
  nameColor?: string;
  textEffect?: Record<string, unknown>;
  photo?: PhotoKind;
  plan?: PlanPin;
}

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const TOP_CLEAR = 64;          // the name's upper limit under the hero slot's top
const SLOT_END_UNDER_PANEL = 32; // the hero's layout slot ends this far under the panel top
const NAME_ABOVE_PANEL = 85;   // today's name top above the panel top
const INSET = 24;              // the header's 1.5rem side padding

const NAMES = {
  two: 'Jo',
  fourteen: 'Marisol Vargas',
  twentyEight: 'Alexandria Montgomery-Wilson',
  fourWords: 'Ana Sofia De Leon',
} as const;

const PICTURES = path.resolve(process.cwd(), 'Claude outputs', 'NAME.MOVE.1-pictures', 'parts');

// ── Generated photos: flat shapes only. No person, no real picture. ─────────

function png(width: number, height: number, colour: (x: number, y: number) => [number, number, number]): Buffer {
  const out = new PNG({ width, height });
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    const [r, g, b] = colour(x, y);
    out.data[i] = r; out.data[i + 1] = g; out.data[i + 2] = b; out.data[i + 3] = 255;
  }
  return PNG.sync.write(out);
}
const PHOTOS: Record<PhotoKind, Buffer> = {
  shapes: png(900, 1200, (x, y) => {
    let c: [number, number, number] = [28, 44, 72];
    if (y > 820) c = [20, 30, 48];
    if (x > 120 && x < 420 && y > 160 && y < 520) c = [196, 92, 60];
    if ((x - 620) ** 2 + (y - 380) ** 2 < 150 ** 2) c = [232, 196, 84];
    if (x > 500 && x < 820 && y > 640 && y < 760) c = [64, 148, 132];
    if ((x - 260) ** 2 + (y - 900) ** 2 < 110 ** 2) c = [120, 84, 160];
    return c;
  }),
  'bright-top': png(900, 1200, (_x, y) => (y < 600 ? [236, 232, 220] : [22, 26, 34])),
  'dark-top': png(900, 1200, (_x, y) => (y < 600 ? [22, 26, 34] : [236, 232, 220])),
};
const photoUrl = (kind: PhotoKind) => `https://fixture.titilinks.test/name-move/${kind}.png`;

const HEADER_DEFAULTS = {
  nameSize: 28, handleSize: 14, nameColor: '#ffffff', handleColor: '#ffffff99', nameOffset: 0,
  iconsOffset: 0, namePadTop: 0, namePadBottom: 0, iconsPaddingY: 8, iconSize: 'medium', nameHandleGap: 2,
};

function pinTheme(raw: unknown, pin: Pin) {
  const t = JSON.parse(JSON.stringify(raw && typeof raw === 'object' ? raw : {}));
  t.background = { ...(t.background || {}), type: 'solid', solid_color: '#14181f', gradient_css: '', image_url: '' };
  t.header = { ...(t.header || {}), image_url: '' };
  t.typography = { ...(t.typography || {}), text_color: '#ffffff', font: 'playfair' };
  delete t.typography.text_effect;
  if (pin.textEffect) t.typography.text_effect = pin.textEffect;
  t.auto_contrast = false;
  t.pageStyle = pin.style;
  t.pages = { ...(t.pages || {}), page1: { ...(t.pages?.page1 || {}), style: pin.style } };
  t.heroConfig = { fit: 'fill', posY: 25 };
  t.headerConfig = { ...HEADER_DEFAULTS, ...(t.headerConfig || {}), nameSize: 28, handleSize: 14, nameColor: pin.nameColor ?? '#ffffff', handleColor: '#ffffff99' };
  delete t.headerConfig.spacing;
  delete t.look;
  if (pin.options && Object.keys(pin.options).length) t.look = { v: 1, options: { ...pin.options } };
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

const patchRow = (pin: Pin, themeOverride?: unknown) => (row: any) => ({
  ...row,
  ...(pin.displayName ? { display_name: pin.displayName } : {}),
  avatar_url: photoUrl(pin.photo ?? 'shapes'),
  avatar_original_url: null,
  theme_json: themeOverride ?? pinTheme(row.theme_json, pin),
});

async function fixturePhotos(page: Page) {
  await page.route((url) => url.hostname === 'fixture.titilinks.test', (route) => {
    const kind = (Object.keys(PHOTOS) as PhotoKind[]).find((k) => route.request().url().includes(`/${k}.png`)) ?? 'shapes';
    return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PHOTOS[kind] });
  });
}

async function settled(page: Page, pin: Pin) {
  const url = photoUrl(pin.photo ?? 'shapes');
  await expect.poll(() => page.evaluate((u) => [...document.images].some(
    (i) => (i.currentSrc || i.src) === u && i.complete && i.naturalWidth > 0), url), { timeout: 30_000 }).toBe(true);
  await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
  await page.waitForTimeout(900); // the blocks' entrance motion
}

async function resized(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
  await page.waitForTimeout(500);
}

/** The public page, read pinned. Every mutation is aborted and listed. */
async function openPublic(page: Page, pin: Pin): Promise<{ denied: string[] }> {
  const denied: string[] = [];
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await fixturePhotos(page);
  await page.route('**/*.supabase.co/**', async (route) => {
    const req = route.request();
    if (!MUTATING.has(req.method())) return route.fallback();
    if (req.url().includes('/rest/v1/rpc/get_public_')) return route.fallback();
    if (!req.url().includes('/rpc/track_event')) denied.push(`${req.method()} ${new URL(req.url()).pathname}`);
    return route.abort('blockedbyclient');
  });
  // The owner's plan, in the read the public page already makes.
  const plan = pin.plan === 'free' ? 'free' : 'pro';
  await page.route('**/rest/v1/rpc/get_public_page_branding*', (route) =>
    route.fulfill({ json: [{ plan, show_badge: true, referral_code: null }] }));
  await page.route('**/rest/v1/rpc/get_public_page_plan*', (route) => route.fulfill({ json: plan }));
  await page.route('**/rest/v1/pages_public*', async (route) => {
    if (route.request().method() !== 'GET' || !route.request().url().includes('handle=eq.')) return route.fallback();
    return rewriteRows(route, patchRow(pin));
  });
  await page.goto(`/${TEST_HANDLE}`);
  await expect(page.locator('[data-name-scrim] h1').first()).toBeVisible({ timeout: 30_000 });
  await settled(page, pin);
  return { denied };
}

interface Writes { pages: any[]; other: string[] }
interface CanvasHandle { writes: Writes; releasePlan: () => void }

/** The editor canvas, its own `pages` read pinned and the owner's plan pinned.
 *  A captured save becomes what the next read returns, as a real save would. */
async function openCanvas(page: Page, pin: Pin): Promise<CanvasHandle> {
  const writes: Writes = { pages: [], other: [] };
  let savedTheme: unknown;
  let releasePlan: () => void = () => {};
  const planHeld = new Promise<void>((resolve) => { releasePlan = resolve; });
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await fixturePhotos(page);
  await page.route('**/*.supabase.co/**', async (route) => {
    const req = route.request();
    if (MUTATING.has(req.method()) && !/auth\/v1\/token|rpc\/(track_event|get_public_|set_my_language)/.test(req.url())) {
      writes.other.push(`${req.method()} ${new URL(req.url()).pathname}`);
    }
    return route.fallback();
  });
  await page.route('**/rest/v1/rpc/set_my_language*', (route) => route.fulfill({ status: 204, body: '' }));
  await page.route('**/rest/v1/profiles*', async (route) => {
    const req = route.request();
    if (req.method() !== 'GET' || !/select=plan(\b|&|$)/.test(req.url())) return route.fallback();
    const mode = pin.plan ?? 'pro';
    if (mode === 'error') return route.fulfill({ status: 500, json: { message: 'plan read failed (spec 105)' } });
    if (mode === 'loading') await planHeld;
    return route.fulfill({ json: { plan: mode === 'free' ? 'free' : 'pro', show_badge: true, referral_code: null } });
  });
  await page.route((url) => url.pathname === '/rest/v1/pages', async (route) => {
    const req = route.request();
    if (req.method() !== 'GET') {
      const body = req.postDataJSON();
      writes.pages.push({ method: req.method(), body });
      if (body && body.theme_json) savedTheme = body.theme_json;
      writes.other.pop(); // listed above as a mutation; it is this captured save
      return route.fulfill({ status: 204, body: '' });
    }
    return rewriteRows(route, patchRow(pin, savedTheme));
  });
  await page.goto('/dashboard/editor');
  await expect(canvasName(page)).toBeVisible({ timeout: 30_000 });
  // Bounded: a held plan read (plan 'loading') never lets the network go idle.
  await page.waitForLoadState('networkidle', { timeout: pin.plan === 'loading' ? 4_000 : 20_000 }).catch(() => {});
  await settled(page, pin);
  return { writes, releasePlan };
}

/** The name on the visible canvas: the moved text, or the type-in-place input. */
const canvasName = (page: Page) =>
  page.locator('h1[data-name-moved], input[placeholder^="@"]').filter({ visible: true }).first();
const canvasInput = (page: Page) => page.locator('input[placeholder^="@"]').filter({ visible: true });
const canvasMoved = (page: Page) => page.locator('h1[data-name-moved]').filter({ visible: true });

/** The slide-in panel (ProfileDashboard). */
const panel = (page: Page) => page.locator('.fixed.top-16');

interface Box { left: number; right: number; top: number; bottom: number }
interface Reading {
  column: number;
  scale: number;
  heroHeight: number;
  /** The upper limit: TOP_CLEAR under the hero layout slot's top, from the panel top. */
  limitTop: number;
  tag: string;
  moved: boolean;
  /** The name element's box. */
  box: Box;
  /** The union of the name's text rectangles. */
  text: Box;
  /** A moved name: the bottom of the spot the default name holds (the frame the
   *  stand-in sizes), from the panel top. An un-moved name: its own bottom. */
  spotBottom: number;
  lines: number;
  fontSize: number;
  lineHeight: string;
  shadow: string;
  handle: Box | null;
  handleShadow: string;
  scrimAttr: string | null;
  icons: Box | null;
  overflow: string[];
  scrimIsH1PlusP: boolean;
  onTop: boolean;
  onTopHit: string;
  viewText: { x: number; y: number; width: number; height: number };
  heroPainted: Box;
}

function read(page: Page, surface: Surface): Promise<Reading> {
  return page.evaluate(({ surface, TOP_CLEAR, SLOT_END_UNDER_PANEL }) => {
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    };
    const pick = (sel: string) => [...document.querySelectorAll(sel)].find(shown) as HTMLElement | undefined;
    const name = (surface === 'canvas'
      ? pick('h1[data-name-moved]') ?? pick('input[placeholder^="@"]')
      : pick('[data-name-scrim] h1')) as HTMLElement;
    if (!name) throw new Error(`no name on the ${surface} surface`);
    let root = name.parentElement as HTMLElement;
    while (root && !root.querySelector('[data-testid="hero-sticky"]')) root = root.parentElement as HTMLElement;
    const hero = root.querySelector('[data-testid="hero-sticky"]') as HTMLElement;
    let panel = hero.nextElementSibling as HTMLElement | null;
    while (panel && panel.style.minHeight !== '60vh') panel = panel.nextElementSibling as HTMLElement | null;
    const col = hero.getBoundingClientRect();
    const scale = col.width / hero.offsetWidth;
    const panelTop = panel!.getBoundingClientRect().top;
    const X = (x: number) => (x - col.left) / scale;
    const Y = (y: number) => (y - panelTop) / scale;
    const box = (r: { left: number; right: number; top: number; bottom: number }) => ({ left: X(r.left), right: X(r.right), top: Y(r.top), bottom: Y(r.bottom) });

    const el = name.getBoundingClientRect();
    const cs = getComputedStyle(name);
    let text = { left: el.left, right: el.right, top: el.top, bottom: el.bottom };
    let lines = 1;
    const overflow: string[] = [];
    const columnWidth = col.width / scale;
    if (name.tagName === 'H1') {
      // The text nodes' own rectangles (a Poster line is a block: its box is not a line of text).
      const rects: DOMRect[] = [];
      const walker = document.createTreeWalker(name, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(node);
        rects.push(...[...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0));
      }
      if (rects.length) {
        text = {
          left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)),
          top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)),
        };
        lines = new Set(rects.map((r) => Math.round(r.top))).size;
        for (const r of rects) {
          if (X(r.left) < 24 - 0.75 || X(r.right) > columnWidth - 24 + 0.75) {
            overflow.push(`a line of the name runs out of the box (${X(r.left).toFixed(1)}..${X(r.right).toFixed(1)} of 24..${(columnWidth - 24).toFixed(1)})`);
          }
        }
      }
      if (name.scrollWidth > name.clientWidth + 1) overflow.push(`the name is clipped sideways (${name.scrollWidth} > ${name.clientWidth})`);
      // Nothing between the name and the page column may cut it off.
      for (let up = name.parentElement; up && up !== root.parentElement; up = up.parentElement) {
        const us = getComputedStyle(up);
        if (surface !== 'canvas' && us.clipPath !== 'none') overflow.push(`${up.tagName} clips the name (clip-path)`);
        if (!/(hidden|clip|auto|scroll)/.test(us.overflowX + us.overflowY)) continue;
        const ur = up.getBoundingClientRect();
        if (el.left < ur.left - 0.75 || el.right > ur.right + 0.75 || el.top < ur.top - 0.75 || el.bottom > ur.bottom + 0.75) {
          overflow.push(`${up.tagName}.${String(up.className).slice(0, 40)} cuts the name off`);
        }
      }
    }

    // The @handle.
    let handle: HTMLElement | null = null;
    if (surface === 'canvas') {
      let up: HTMLElement | null = name.parentElement;
      for (let i = 0; i < 6 && up && !handle; i++, up = up.parentElement) {
        handle = ([...up.children].find((c) => c.tagName === 'P' && (c.textContent || '').startsWith('@')) as HTMLElement | undefined) ?? null;
      }
    } else {
      handle = name.closest('[data-name-scrim]')?.querySelector('p') ?? null;
    }
    const handleOn = handle && shown(handle) ? handle : null;
    const row = [...root.querySelectorAll('[data-icon-row]')].find(shown) as HTMLElement | undefined;

    // On top at rest: the element at the middle of the name's text is the name.
    const cx = (text.left + text.right) / 2;
    const cy = (text.top + text.bottom) / 2;
    const hit = document.elementFromPoint(cx, cy);

    const scrim = name.closest('[data-name-scrim]');
    return {
      column: columnWidth,
      scale,
      heroHeight: hero.offsetHeight,
      limitTop: SLOT_END_UNDER_PANEL - hero.offsetHeight + TOP_CLEAR,
      tag: name.tagName,
      moved: name.hasAttribute('data-name-moved'),
      box: box(el),
      text: box(text),
      spotBottom: Y(name.hasAttribute('data-name-moved') ? name.parentElement!.getBoundingClientRect().bottom : el.bottom),
      lines,
      fontSize: parseFloat(cs.fontSize),
      lineHeight: cs.lineHeight,
      shadow: cs.textShadow,
      handle: handleOn ? box(handleOn.getBoundingClientRect()) : null,
      handleShadow: handleOn ? getComputedStyle(handleOn).textShadow : 'none',
      scrimAttr: scrim ? scrim.getAttribute('data-name-scrim') : null,
      icons: row ? box(row.getBoundingClientRect()) : null,
      overflow,
      scrimIsH1PlusP: !!scrim && scrim.children.length === (handleOn ? 2 : 1) && scrim.children[0].tagName === 'H1'
        && (!handleOn || scrim.children[1].tagName === 'P'),
      onTop: !!hit && (hit === name || name.contains(hit)),
      onTopHit: hit ? `${hit.tagName}.${String((hit as HTMLElement).className).slice(0, 50)}` : 'nothing',
      viewText: { x: text.left, y: text.top, width: text.right - text.left, height: text.bottom - text.top },
      heroPainted: box(col),
    };
  }, { surface, TOP_CLEAR, SLOT_END_UNDER_PANEL });
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const show = (r: Reading) => JSON.stringify({
  tag: r.tag, moved: r.moved, box: [r1(r.box.left), r1(r.box.top), r1(r.box.right), r1(r.box.bottom)],
  text: [r1(r.text.left), r1(r.text.right)], limitTop: r1(r.limitTop), spotBottom: r1(r.spotBottom), font: r.fontSize, lines: r.lines,
  handle: r.handle && [r1(r.handle.left), r1(r.handle.top)], icons: r.icons && [r1(r.icons.left), r1(r.icons.top)], overflow: r.overflow,
});
const boxGap = (a: Box, b: Box) => Math.max(Math.abs(a.left - b.left), Math.abs(a.right - b.right), Math.abs(a.top - b.top), Math.abs(a.bottom - b.bottom));
const hasScrimShadow = (r: Reading) => /rgba\(0, 0, 0, 0\.65\)/.test(r.shadow);

const PHONES: [number, number][] = [[402, 874], [393, 659], [375, 553]];
const DESKTOP: [number, number] = [1440, 900];
const moved = (y: number, more: Options = {}): Options => ({ namePlacement: 'photo', ...(y ? { nameY: String(y) } : {}), ...more });

/** Every phone size on the public page, then every phone size and the desktop
 *  frame on the canvas — one load per surface, resized in place. */
async function readEverywhere(page: Page, pin: Pin, opts: { visitor?: boolean } = {}) {
  const out: Record<string, Reading> = {};
  await page.setViewportSize({ width: PHONES[0][0], height: PHONES[0][1] });
  await openPublic(page, pin);
  for (const [w, h] of PHONES) {
    await resized(page, w, h);
    out[`public ${w}x${h}`] = await read(page, 'public');
  }
  await openCanvas(page, pin);
  for (const [w, h] of PHONES) {
    await resized(page, w, h);
    out[`canvas ${w}x${h}`] = await read(page, 'canvas');
  }
  await resized(page, DESKTOP[0], DESKTOP[1]);
  await expect(page.getByTestId('device-frame')).toBeVisible({ timeout: 30_000 });
  await expect(canvasName(page)).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(600);
  out['canvas 1440x900'] = await read(page, 'canvas');
  if (opts.visitor) {
    // EDITOR.LINK.1: the visitor view is a load with the test-only param (the
    // routes above stay installed across it).
    await page.goto('/dashboard/editor?view=visitor');
    await expect(page.getByTestId('device-frame').locator('[data-name-scrim] h1')).toBeVisible({ timeout: 30_000 });
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
    await settled(page, pin);
    await page.waitForTimeout(900);
    out['visitor 1440x900'] = await read(page, 'visitor');
  }
  return out;
}

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); });

// ── 1. No options: the page is today's ──────────────────────────────────────

test.describe('NAME.MOVE.1 — 1. no options: the page is today\'s', () => {
  for (const style of ['hero', 'full_bleed'] as const) {
    test(`${style}: h1 + p, the name 85 px above the panel, the canvas keeps its input`, async ({ page }) => {
      test.setTimeout(240_000);
      const all = await readEverywhere(page, { style });
      for (const [where, r] of Object.entries(all)) {
        const note = `${where}: ${show(r)}`;
        expect(r.moved, `${note}\nnot a moved name`).toBe(false);
        expect(Math.abs(r.box.top + NAME_ABOVE_PANEL), `${note}\nthe name's top is ${NAME_ABOVE_PANEL} px above the panel`).toBeLessThanOrEqual(1);
        expect(Math.abs((r.text.left + r.text.right) / 2 - r.column / 2), `${note}\ncentred`).toBeLessThanOrEqual(1);
        if (where.startsWith('public')) {
          expect(r.tag, note).toBe('H1');
          expect(r.scrimIsH1PlusP, `${note}\n[data-name-scrim] holds exactly h1 + p`).toBe(true);
          expect(Math.abs(r.box.bottom - r.box.top - 42), `${note}\nthe 42 px line box`).toBeLessThanOrEqual(0.5);
        } else {
          expect(r.tag, `${note}\nthe canvas name is the type-in-place input`).toBe('INPUT');
        }
      }
    });
  }
});

// ── 2. The placement invariants ─────────────────────────────────────────────

test.describe('NAME.MOVE.1 — 2. placement: Bottom = Default, Top at the limit, Middle between, nothing else moves', () => {
  for (const style of ['hero', 'full_bleed'] as const) {
    test(`${style}: public page, Visitor toggle and canvas at every size`, async ({ page }) => {
      test.setTimeout(900_000);
      const base = await readEverywhere(page, { style }, { visitor: true });
      const bottom = await readEverywhere(page, { style, options: moved(0) }, { visitor: true });
      const middle = await readEverywhere(page, { style, options: moved(50) });
      const top = await readEverywhere(page, { style, options: moved(100) });

      for (const where of Object.keys(base)) {
        const isCanvas = where.startsWith('canvas');
        const size = where.split(' ')[1];
        const pub = (set: Record<string, Reading>) => set[`public ${size === '1440x900' ? '402x874' : size}`];
        const note = (label: string, r: Reading) => `${style} ${where} ${label}: ${show(r)}\n  default: ${show(base[where])}`;

        // Bottom + Normal: the public page and the Visitor toggle paint the
        // name's box where Default paints it.
        const b = bottom[where];
        expect(b.moved, note('Bottom', b)).toBe(true);
        expect(b.tag, note('Bottom', b)).toBe('H1');
        if (!isCanvas) {
          expect(boxGap(b.box, base[where].box), note('Bottom + Normal = Default', b)).toBeLessThanOrEqual(0.5);
        } else {
          // The canvas mirrors the public page (its own default is a 37 px input).
          expect(boxGap(b.box, pub(bottom).box), note('canvas Bottom = public Bottom', b)).toBeLessThanOrEqual(1);
          console.log(`[NAME.MOVE.1] ${test.info().project.name} ${style} ${where}: canvas Bottom + Normal box top ${r1(b.box.top)} / bottom ${r1(b.box.bottom)}; the input default top ${r1(base[where].box.top)} / bottom ${r1(base[where].box.bottom)}; difference top ${r1(b.box.top - base[where].box.top)} px, bottom ${r1(b.box.bottom - base[where].box.bottom)} px`);
        }

        // Top: TOP_CLEAR under the top of the hero's layout slot.
        if (top[where]) {
          const t = top[where];
          expect(Math.abs(t.box.top - t.limitTop), note('Top is 64 px under the hero slot\'s top', t)).toBeLessThanOrEqual(isCanvas ? 1 : 0.5);
          if (isCanvas) expect(boxGap(t.box, pub(top).box), note('canvas Top = public Top', t)).toBeLessThanOrEqual(1);
          // Middle: half way.
          const m = middle[where];
          expect(Math.abs(m.box.top - (t.box.top + b.box.top) / 2), note('Middle is half way', m)).toBeLessThanOrEqual(1);
          if (isCanvas) expect(boxGap(m.box, pub(middle).box), note('canvas Middle = public Middle', m)).toBeLessThanOrEqual(1);
        }

        // At every setting: inside the limits, and the handle and icons where Default has them.
        for (const [label, set] of [['Bottom', bottom], ['Middle', middle], ['Top', top]] as const) {
          const r = set[where];
          if (!r) continue;
          expect(r.box.top, note(`${label}: under the upper limit`, r)).toBeGreaterThanOrEqual(r.limitTop - 1);
          expect(r.box.bottom, note(`${label}: above the default spot's bottom`, r)).toBeLessThanOrEqual(r.spotBottom + 0.5);
          expect(Math.abs(r.spotBottom - (-NAME_ABOVE_PANEL + 42)), note(`${label}: the default spot is today's 42 px line box`, r)).toBeLessThanOrEqual(0.5);
          expect(r.handle && base[where].handle ? boxGap(r.handle, base[where].handle!) : 99, note(`${label}: the handle has not moved`, r)).toBeLessThanOrEqual(0.05);
          expect(r.icons && base[where].icons ? boxGap(r.icons, base[where].icons!) : 99, note(`${label}: the icon row has not moved`, r)).toBeLessThanOrEqual(0.05);
          expect(r.overflow, note(label, r)).toEqual([]);
        }
      }
    });
  }

  test('hero: left / center / right land on the inset, the centre and the right inset; the handle follows', async ({ page }) => {
    test.setTimeout(900_000);
    const sets: [string, Options][] = [
      ['top left', moved(100, { nameAlign: 'left' })],
      ['top center', moved(100)],
      ['top right', moved(100, { nameAlign: 'right' })],
      ['default right', { nameAlign: 'right' }],
    ];
    for (const [label, options] of sets) {
      const all = await readEverywhere(page, { style: 'hero', options });
      for (const [where, r] of Object.entries(all)) {
        const note = `${label} ${where}: ${show(r)}`;
        const side = label.split(' ')[1];
        if (side === 'left') {
          expect(Math.abs(r.text.left - INSET), `${note}\nthe name starts at the 1.5rem inset`).toBeLessThanOrEqual(1);
          expect(Math.abs(r.handle!.left - INSET), `${note}\nthe handle too`).toBeLessThanOrEqual(1);
        } else if (side === 'right') {
          expect(Math.abs(r.text.right - (r.column - INSET)), `${note}\nthe name ends at the right inset`).toBeLessThanOrEqual(1.5);
          expect(Math.abs(r.handle!.right - (r.column - INSET)), `${note}\nthe handle too`).toBeLessThanOrEqual(1);
        } else {
          expect(Math.abs((r.text.left + r.text.right) / 2 - r.column / 2), `${note}\nthe name is centred`).toBeLessThanOrEqual(1);
          expect(Math.abs((r.handle!.left + r.handle!.right) / 2 - r.column / 2), `${note}\nthe handle too`).toBeLessThanOrEqual(1);
        }
        if (label.startsWith('top')) {
          expect(r.moved, note).toBe(true);
          expect(Math.abs(r.box.top - r.limitTop), `${note}\nat the upper limit`).toBeLessThanOrEqual(1);
          if (where.startsWith('canvas')) {
            const size = where.split(' ')[1];
            const pub = all[`public ${size === '1440x900' ? '402x874' : size}`];
            expect(boxGap(r.box, pub.box), `${note}\ncanvas = public (${show(pub)})`).toBeLessThanOrEqual(1);
          }
        } else {
          expect(r.moved, `${note}\nright alignment alone does not move the name`).toBe(false);
          expect(Math.abs(r.box.top + NAME_ABOVE_PANEL), `${note}\nthe default spot`).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});

// ── 3. The name travels with the page; on top and undimmed at Top ───────────

async function magentaPixels(page: Page, clip: { x: number; y: number; width: number; height: number }, tol = 6) {
  const shot = PNG.sync.read(await page.screenshot({ clip }));
  let n = 0;
  for (let i = 0; i < shot.data.length; i += 4) {
    if (shot.data[i] >= 255 - tol && shot.data[i + 1] <= tol && shot.data[i + 2] >= 255 - tol) n++;
  }
  return n;
}

test.describe('NAME.MOVE.1 — 3. the moved name travels with the page', () => {
  for (const style of ['hero', 'full_bleed'] as const) {
    test(`${style}: at Top a magenta name is on top and undimmed, and it moves by exactly the scroll distance`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: 393, height: 659 });
      for (const y of [100, 40]) {
        await openPublic(page, { style, options: moved(y), nameColor: '#ff00ff' });
        const rest = await read(page, 'public');
        expect(rest.moved, show(rest)).toBe(true);
        if (y === 100) {
          expect(rest.onTop, `${style}: the element at the middle of the name is the name (got ${rest.onTopHit})`).toBe(true);
          await expect.poll(() => magentaPixels(page, rest.viewText), {
            message: `${style}: the name shows pure magenta, so nothing shades or fades it`, timeout: 8_000,
          }).toBeGreaterThan(25);
        }
        const travel = await page.evaluate(async (distance) => {
          const name = document.querySelector('[data-name-scrim] h1') as HTMLElement;
          const hero = document.querySelector('[data-testid="hero-sticky"]') as HTMLElement;
          let sc: HTMLElement | null = name.parentElement;
          while (sc && !(/(auto|scroll)/.test(getComputedStyle(sc).overflowY) && sc.scrollHeight > sc.clientHeight)) sc = sc.parentElement;
          const scroller = (sc ?? document.scrollingElement) as HTMLElement;
          const frames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
          const top0 = name.getBoundingClientRect().top;
          const hero0 = hero.getBoundingClientRect().top;
          const s0 = scroller.scrollTop;
          scroller.scrollTo({ top: s0 + distance, behavior: 'instant' as ScrollBehavior });
          await frames();
          return {
            scrolled: scroller.scrollTop - s0,
            nameMoved: top0 - name.getBoundingClientRect().top,
            heroMoved: hero0 - hero.getBoundingClientRect().top,
          };
        }, 37);
        expect(travel.scrolled, `${style} y=${y}: the page scrolled`).toBeGreaterThan(30);
        expect(Math.abs(travel.nameMoved - travel.scrolled), `${style} y=${y}: the name moved up by exactly the scroll distance (${JSON.stringify(travel)})`).toBeLessThanOrEqual(0.5);
        expect(Math.abs(travel.heroMoved), `${style} y=${y}: the photo box stayed pinned`).toBeLessThanOrEqual(0.5);
      }
    });
  }
});

// ── 4. Large and Poster: nothing overflows, nothing is clipped ──────────────

test.describe('NAME.MOVE.1 — 4. Large and Poster shrink, never clip, never leave the travel band', () => {
  for (const scale of ['large', 'poster'] as const) {
    test(`${scale}: a 2-, a 14-, a 28-character name and four words, at 360 and 402 wide`, async ({ page }) => {
      test.setTimeout(900_000);
      for (const [key, displayName] of Object.entries(NAMES)) {
        for (const y of [0, 100]) {
          const pin: Pin = { style: 'hero', options: moved(y, { nameScale: scale }), displayName };
          await page.setViewportSize({ width: 360, height: 640 });
          await openPublic(page, pin);
          for (const [w, h] of [[360, 640], [402, 874]] as const) {
            await resized(page, w, h);
            const r = await read(page, 'public');
            const note = `${scale} "${displayName}" y=${y} ${w}x${h}: ${show(r)}`;
            expect(r.moved, note).toBe(true);
            expect(r.overflow, `${note}\nnothing overflows the box, nothing is clipped`).toEqual([]);
            expect(r.text.left, `${note}\ninside the left inset`).toBeGreaterThanOrEqual(INSET - 0.75);
            expect(r.text.right, `${note}\ninside the right inset`).toBeLessThanOrEqual(r.column - INSET + 0.75);
            expect(r.box.top, `${note}\nunder the upper limit`).toBeGreaterThanOrEqual(r.limitTop - 0.75);
            // A 28-character name wraps at the normal size too, so its default spot is two lines tall.
            expect(r.box.bottom, `${note}\nabove the default spot's bottom`).toBeLessThanOrEqual(r.spotBottom + 0.75);
            if (y === 0) expect(Math.abs(r.box.bottom - r.spotBottom), `${note}\nBottom: the name's bottom sits on the default spot's bottom`).toBeLessThanOrEqual(0.75);
            else expect(Math.abs(r.box.top - r.limitTop), `${note}\nTop: the name's top sits on the upper limit`).toBeLessThanOrEqual(0.75);
            if (scale === 'large') {
              expect(r.fontSize, `${note}\nLarge is bigger than the normal name`).toBeGreaterThan(28);
              expect(r.fontSize, `${note}\nLarge is at most 1.5 x the name size`).toBeLessThanOrEqual(42 + 0.01);
              if (key === 'two' || (key === 'fourteen' && w === 402)) expect(Math.abs(r.fontSize - 42), `${note}\na name that fits is exactly 1.5 x`).toBeLessThanOrEqual(0.01);
            } else {
              const words = displayName.split(/\s+/).length;
              expect(r.lines, `${note}\none word per line, at most three lines`).toBe(Math.min(3, words));
              expect(r.fontSize, `${note}\nPoster is bigger than the normal name`).toBeGreaterThan(28);
            }
            console.log(`[NAME.MOVE.1] ${test.info().project.name} ${scale} "${displayName}" y=${y} ${w}x${h}: font ${r1(r.fontSize)} px, line-height ${r.lineHeight}, ${r.lines} line(s), text ${r1(r.text.right - r.text.left)} px of ${r1(r.column - 2 * INSET)} px, box ${r1(r.box.bottom - r.box.top)} px tall`);
          }
        }
      }
    });
  }

  test('canvas = public for a moved Poster name (within 1 px from the panel top)', async ({ page }) => {
    test.setTimeout(480_000);
    for (const y of [0, 55]) {
      const pin: Pin = { style: 'hero', options: moved(y, { nameScale: 'poster' }), displayName: NAMES.fourteen };
      await page.setViewportSize({ width: 393, height: 659 });
      await openPublic(page, pin);
      const pub = await read(page, 'public');
      await openCanvas(page, pin);
      const canvas = await read(page, 'canvas');
      expect(canvas.moved, show(canvas)).toBe(true);
      expect(boxGap(canvas.box, pub.box), `poster y=${y}: canvas ${show(canvas)}\npublic ${show(pub)}`).toBeLessThanOrEqual(1);
      expect(Math.abs(canvas.fontSize - pub.fontSize), 'the same font size').toBeLessThanOrEqual(0.5);
    }
  });
});

// ── 5. Legibility: the shadow follows the photo where the name sits ─────────

test.describe('NAME.MOVE.1 — 5. the name\'s shadow is judged where the name sits', () => {
  test('bright top: shadow at Top, none at Bottom; dark top: the reverse; an Effects shadow is left alone; the canvas agrees', async ({ page }) => {
    test.setTimeout(900_000);
    await page.setViewportSize({ width: 393, height: 659 });
    const cases: { photo: PhotoKind; y: number; want: boolean }[] = [
      { photo: 'bright-top', y: 100, want: true },
      { photo: 'bright-top', y: 0, want: false },
      { photo: 'dark-top', y: 100, want: false },
      { photo: 'dark-top', y: 0, want: true },
    ];
    for (const c of cases) {
      const pin: Pin = { style: 'hero', options: moved(c.y), photo: c.photo };
      await openPublic(page, pin);
      await expect.poll(async () => hasScrimShadow(await read(page, 'public')), {
        message: `public, ${c.photo}, y=${c.y}: the name ${c.want ? 'has' : 'has no'} shadow`, timeout: 15_000,
      }).toBe(c.want);
      const pub = await read(page, 'public');
      // The handle keeps today's rule: the band behind the default spot.
      expect(pub.scrimAttr, `${c.photo}: the handle's band is today's`).toBe(c.photo === 'dark-top' ? 'on' : 'off');
      expect(/0\.65/.test(pub.handleShadow), `${c.photo} y=${c.y}: the handle's shadow follows its own band`).toBe(c.photo === 'dark-top');
      await openCanvas(page, pin);
      await expect.poll(async () => hasScrimShadow(await read(page, 'canvas')), {
        message: `canvas, ${c.photo}, y=${c.y}: the name ${c.want ? 'has' : 'has no'} shadow, as the public page`, timeout: 15_000,
      }).toBe(c.want);
    }

    // An explicit Effects shadow is the creator's: the same on both spots.
    const fx = { type: 'shadow', intensity: 60 };
    const shadows: string[] = [];
    for (const y of [100, 0]) {
      await openPublic(page, { style: 'hero', options: moved(y), photo: 'bright-top', textEffect: fx });
      await page.waitForTimeout(1500);
      const r = await read(page, 'public');
      expect(hasScrimShadow(r), `Effects shadow, y=${y}: not replaced by the legibility shadow (${r.shadow})`).toBe(false);
      expect(r.shadow, `Effects shadow, y=${y}: still there`).not.toBe('none');
      shadows.push(r.shadow);
    }
    expect(shadows[0], 'the Effects shadow is the same at Top and at Bottom').toBe(shadows[1]);
  });
});

// ── 6. A Free owner's visitors get today's page ─────────────────────────────

test.describe('NAME.MOVE.1 — 6. Free visitor: a stored moved name renders as today', () => {
  for (const style of ['hero', 'full_bleed'] as const) {
    test(`${style}: right + photo + 70 + poster, owner on Free = no options, pixel for pixel`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: 393, height: 659 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const stored: Options = { nameAlign: 'right', namePlacement: 'photo', nameY: '70', nameScale: 'poster' };
      const headerShot = async () => {
        // The header area: from the top of the screen to under the icon row.
        let prev = await page.screenshot({ animations: 'disabled', clip: { x: 0, y: 0, width: 393, height: 480 } });
        for (let i = 0; i < 6; i++) {
          await page.waitForTimeout(350);
          const next = await page.screenshot({ animations: 'disabled', clip: { x: 0, y: 0, width: 393, height: 480 } });
          if (next.equals(prev)) return next;
          prev = next;
        }
        return prev;
      };

      await openPublic(page, { style, plan: 'free' });
      const today = await read(page, 'public');
      const todayShot = PNG.sync.read(await headerShot());

      const { denied } = await openPublic(page, { style, options: stored, plan: 'free' });
      const free = await read(page, 'public');
      const freeShot = PNG.sync.read(await headerShot());

      expect(free.moved, show(free)).toBe(false);
      expect(free.scrimIsH1PlusP, 'h1 + p').toBe(true);
      expect(boxGap(free.box, today.box), `the name's box: ${show(free)} vs ${show(today)}`).toBeLessThanOrEqual(0.01);
      expect(boxGap(free.text, today.text), 'centred as today, not right').toBeLessThanOrEqual(0.01);
      expect(free.fontSize, 'normal size').toBe(today.fontSize);
      let differing = 0;
      for (let i = 0; i < todayShot.data.length; i += 4) {
        if (todayShot.data[i] !== freeShot.data[i] || todayShot.data[i + 1] !== freeShot.data[i + 1] || todayShot.data[i + 2] !== freeShot.data[i + 2]) differing++;
      }
      expect(differing, 'differing pixels in the header area').toBe(0);
      expect(denied, 'a visitor writes nothing: the stored record is not changed').toEqual([]);

      // The same stored page on Pro does move, so the comparison above is real.
      await openPublic(page, { style, options: stored, plan: 'pro' });
      const pro = await read(page, 'public');
      expect(pro.moved, `on Pro the stored name is moved: ${show(pro)}`).toBe(true);
    });
  }
});

// ── 7 and 8. The hub ────────────────────────────────────────────────────────

/** Edit Profile → Name & Handle → Layout. */
async function openLayout(page: Page) {
  await page.getByRole('button', { name: /^(Edit Profile|Editar perfil)$/ }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: /name & handle|nombre y usuario/i }).filter({ visible: true }).first().click();
  await panel(page).getByRole('button', { name: /^(Layout|Formato)$/ }).click();
  await expect(panel(page).getByTestId('name-pos-default')).toBeVisible({ timeout: 15_000 });
}
const chip = (page: Page, id: string) => panel(page).getByTestId(id);
const pressed = (page: Page, id: string) => chip(page, id).getAttribute('aria-pressed');
const UPSELL = 'Moving your name is a Pro feature';

test.describe('NAME.MOVE.1 — 7. the hub as a Pro owner', () => {
  test('each control previews before Save; Save sends one update with exactly the non-default choices; Default then Save removes them; Cancel sends nothing', async ({ page }) => {
    test.setTimeout(300_000);
    const { writes } = await openCanvas(page, { style: 'hero', plan: 'pro' });
    const canvas = () => read(page, 'canvas');
    const start = await canvas();
    expect(start.tag, 'the un-moved canvas name is the input').toBe('INPUT');

    await openLayout(page);
    await expect(chip(page, 'name-pos-pro'), 'no PRO pill for a Pro owner').toHaveCount(0);
    expect([await pressed(page, 'name-align-center'), await pressed(page, 'name-pos-default'), await pressed(page, 'name-size-normal')], 'Center, Default and Normal start pressed').toEqual(['true', 'true', 'true']);
    await expect(panel(page).getByTestId('name-pos-value')).toHaveText('Default');

    // Alignment is independent: Right does not move the name.
    await chip(page, 'name-align-right').click();
    await expect.poll(async () => { const r = await canvas(); return [r.moved, Math.round(r.column - INSET - r.text.right) <= 1]; }, { message: 'Right previews on the un-moved name' }).toEqual([false, true]);

    // The slider moves the name; Default un-presses.
    await chip(page, 'name-pos-slider').fill('70');
    await expect.poll(async () => (await canvas()).moved, { message: 'the slider moves the name' }).toBe(true);
    await expect(panel(page).getByTestId('name-pos-value')).toHaveText('70%');
    expect(await pressed(page, 'name-pos-default'), 'Default un-presses').toBe('false');
    const at70 = await canvas();
    expect(at70.tag, 'a moved name is text, not the input').toBe('H1');

    // Top / Middle / Bottom.
    await chip(page, 'name-pos-top').click();
    await expect.poll(async () => { const r = await canvas(); return Math.abs(r.box.top - r.limitTop) <= 1; }, { message: 'Top previews' }).toBe(true);
    await expect(chip(page, 'name-pos-slider')).toHaveValue('100');
    await chip(page, 'name-pos-bottom').click();
    await expect.poll(async () => { const r = await canvas(); return r.moved && Math.abs(r.box.bottom - r.spotBottom) <= 1 && Math.abs(r.spotBottom - (-NAME_ABOVE_PANEL + 42)) <= 1; }, { message: 'Bottom previews' }).toBe(true);
    await chip(page, 'name-pos-middle').click();
    await expect(chip(page, 'name-pos-slider')).toHaveValue('50');
    expect(await pressed(page, 'name-pos-middle')).toBe('true');

    // Sizes.
    await chip(page, 'name-size-poster').click();
    await expect.poll(async () => (await canvas()).fontSize, { message: 'Poster previews' }).toBeGreaterThan(40);
    await chip(page, 'name-size-large').click();
    await expect.poll(async () => Math.round((await canvas()).fontSize), { message: 'Large previews' }).toBe(42);

    // The Name tab hides "Handle position" while the name is moved.
    await panel(page).getByRole('button', { name: 'Name', exact: true }).click();
    await expect(panel(page).getByText('Handle position', { exact: true }), 'no Handle position row for a moved name').toHaveCount(0);
    await panel(page).getByRole('button', { name: 'Layout', exact: true }).click();

    // Cancel: nothing is sent, the canvas is back on what is saved.
    await panel(page).getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect.poll(async () => { const r = await canvas(); return [r.tag, Math.round(r.box.top)]; }, { message: 'Cancel restores the saved look' }).toEqual(['INPUT', -NAME_ABOVE_PANEL]);
    expect(writes.pages, 'Cancel sends nothing').toEqual([]);
    expect(writes.other, 'no other write either').toEqual([]);
    expect(await pressed(page, 'name-pos-default'), 'Default is pressed again').toBe('true');

    // Large on an un-moved name moves it to Bottom first.
    await chip(page, 'name-size-large').click();
    await expect.poll(async () => { const r = await canvas(); return [r.moved, Math.round(r.fontSize)]; }, { message: 'Large moves the name to Bottom' }).toEqual([true, 42]);
    await expect(chip(page, 'name-pos-slider')).toHaveValue('0');
    expect(await pressed(page, 'name-pos-bottom'), 'Bottom is pressed').toBe('true');

    // Then: Right, 70, Poster — and Save.
    await chip(page, 'name-align-right').click();
    await chip(page, 'name-pos-slider').fill('70');
    await chip(page, 'name-size-poster').click();
    await panel(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => writes.pages.length, { message: 'Save sends one pages update' }).toBe(1);
    await page.waitForTimeout(700);
    expect(writes.pages.length, 'exactly one').toBe(1);
    expect(writes.other, 'and nothing else').toEqual([]);
    expect(writes.pages[0].body.theme_json.look, 'the look record holds exactly the non-default choices')
      .toEqual({ v: 1, options: { nameAlign: 'right', namePlacement: 'photo', nameY: '70', nameScale: 'poster' } });

    // Default puts back today's spot, Normal size and height 0; alignment stays.
    await chip(page, 'name-pos-default').click();
    await expect.poll(async () => (await canvas()).tag, { message: 'Default previews: the input is back' }).toBe('INPUT');
    expect([await pressed(page, 'name-size-normal'), await pressed(page, 'name-align-right')], 'Normal pressed; Right untouched').toEqual(['true', 'true']);
    await panel(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => writes.pages.length, { message: 'the second save' }).toBe(2);
    expect(writes.pages[1].body.theme_json.look, 'Default removed the placement, the height and the size').toEqual({ v: 1, options: { nameAlign: 'right' } });
    await chip(page, 'name-align-center').click();
    await panel(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => writes.pages.length, { message: 'the third save' }).toBe(3);
    expect('look' in writes.pages[2].body.theme_json, 'back to no look record at all').toBe(false);
    expect(writes.other).toEqual([]);
  });

  test('a tap on the moved name on the canvas opens the Name & Handle hub; the camera stays clickable', async ({ page }) => {
    test.setTimeout(180_000);
    await openCanvas(page, { style: 'hero', options: moved(100, { nameAlign: 'right', nameScale: 'poster' }), displayName: NAMES.fourteen, plan: 'pro' });
    await expect(canvasMoved(page).first()).toBeVisible();
    await expect(panel(page)).toHaveCount(0);
    // The camera button paints above the name and takes its own click.
    const camera = page.getByTitle('New photo').filter({ visible: true }).first();
    const hit = await camera.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!top && (top === el || el.contains(top));
    });
    expect(hit, 'the element at the middle of the camera button is the camera button').toBe(true);
    // The letters open the hub.
    const text = (await read(page, 'canvas')).viewText;
    await page.mouse.click(text.x + 12, text.y + text.height / 2);
    await expect(panel(page).getByRole('button', { name: 'Layout', exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(panel(page).getByText('Display name', { exact: true })).toBeVisible();
  });
});

test.describe('NAME.MOVE.1 — 8. the hub as a locked (Free) owner', () => {
  const PRO_CONTROLS = ['name-align-right', 'name-pos-top', 'name-pos-middle', 'name-pos-bottom', 'name-size-large', 'name-size-poster'];

  test('each Pro control raises the upsell and changes nothing; Default, Left, Center and Normal work; Save sends nothing', async ({ page }) => {
    test.setTimeout(300_000);
    const { writes } = await openCanvas(page, { style: 'hero', plan: 'free' });
    const before = await read(page, 'canvas');
    await openLayout(page);
    await expect(chip(page, 'name-pos-pro'), 'the PRO pill beside Name position').toBeVisible({ timeout: 15_000 });

    for (const id of [...PRO_CONTROLS, 'name-pos-slider']) {
      await expect(chip(page, id), `${id} is drawn locked`).toHaveAttribute('data-locked', 'true');
      // One upsell at a time: the last toast is gone before the next tap (it can sit over a control).
      await expect(page.getByText(UPSELL, { exact: true }), `${id}: the earlier toast has gone`).toHaveCount(0, { timeout: 20_000 });
      await chip(page, id).click({ force: true });
      await expect(page.getByText(UPSELL, { exact: true }).first(), `${id}: the upsell`).toBeVisible({ timeout: 10_000 });
      await page.mouse.move(2, 2); // off the toast, so it is not held open
      const now = await read(page, 'canvas');
      expect([now.tag, now.moved, boxGap(now.box, before.box) < 0.01, boxGap(now.text, before.text) < 0.01], `${id}: the canvas did not move`).toEqual(['INPUT', false, true, true]);
      expect([await pressed(page, 'name-align-center'), await pressed(page, 'name-pos-default'), await pressed(page, 'name-size-normal')], `${id}: the draft did not move`).toEqual(['true', 'true', 'true']);
      await expect(panel(page).getByRole('button', { name: 'Save', exact: true }), `${id}: nothing to save`).toBeDisabled();
    }
    await expect(chip(page, 'name-pos-slider')).toHaveValue('0');
    await panel(page).getByRole('button', { name: 'Save', exact: true }).click({ force: true });
    await page.waitForTimeout(700);
    expect(writes.pages, 'Save after poking the locked controls sends nothing').toEqual([]);
    expect(writes.other).toEqual([]);

    // The free controls work.
    for (const id of ['name-align-left', 'name-align-center', 'name-pos-default', 'name-size-normal']) {
      await expect(chip(page, id), `${id} is not locked`).not.toHaveAttribute('data-locked', 'true');
    }
    await chip(page, 'name-align-left').click();
    await expect.poll(async () => Math.round((await read(page, 'canvas')).text.left), { message: 'Left previews' }).toBe(INSET);
    await panel(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => writes.pages.length).toBe(1);
    expect(writes.pages[0].body.theme_json.look).toEqual({ v: 1, options: { nameAlign: 'left' } });
  });

  test('saved Pro values: chips pressed and locked, the canvas shows the free look, another save carries them through, Default + Save clears them', async ({ page }) => {
    test.setTimeout(300_000);
    const stored: Options = { nameAlign: 'right', namePlacement: 'photo', nameY: '70', nameScale: 'poster' };
    const { writes } = await openCanvas(page, { style: 'hero', options: stored, plan: 'free' });
    const free = await read(page, 'canvas');
    expect([free.tag, free.moved], `the canvas shows what visitors see: ${show(free)}`).toEqual(['INPUT', false]);
    expect(Math.abs((free.text.left + free.text.right) / 2 - free.column / 2), 'centred, not right').toBeLessThanOrEqual(1);

    await openLayout(page);
    await expect(chip(page, 'name-pos-pro')).toBeVisible({ timeout: 15_000 });
    expect([await pressed(page, 'name-align-right'), await pressed(page, 'name-size-poster'), await pressed(page, 'name-pos-default')], 'the saved chips are pressed').toEqual(['true', 'true', 'false']);
    await expect(chip(page, 'name-align-right')).toHaveAttribute('data-locked', 'true');
    await expect(chip(page, 'name-size-poster')).toHaveAttribute('data-locked', 'true');
    await expect(chip(page, 'name-pos-slider')).toHaveValue('70');
    await expect(panel(page).getByTestId('name-pos-value')).toHaveText('70%');

    // Saving something else carries the saved Pro values through untouched.
    await panel(page).getByRole('button', { name: 'Name', exact: true }).click();
    await panel(page).getByRole('switch', { name: 'Show @handle' }).click();
    await panel(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => writes.pages.length).toBe(1);
    expect(writes.pages[0].body.theme_json.look, 'the Pro values are still stored, with the new free choice').toEqual({ v: 1, options: { ...stored, showHandle: 'off' } });

    // Default stays tappable: it resets the position and the size.
    await panel(page).getByRole('button', { name: 'Layout', exact: true }).click();
    await expect(chip(page, 'name-pos-default')).not.toHaveAttribute('data-locked', 'true');
    await chip(page, 'name-pos-default').click();
    expect([await pressed(page, 'name-pos-default'), await pressed(page, 'name-size-normal')]).toEqual(['true', 'true']);
    await panel(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => writes.pages.length).toBe(2);
    expect(writes.pages[1].body.theme_json.look, 'the position and the size are cleared; alignment is its own control').toEqual({ v: 1, options: { nameAlign: 'right', showHandle: 'off' } });
    await chip(page, 'name-align-center').click();
    await panel(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => writes.pages.length).toBe(3);
    expect(writes.pages[2].body.theme_json.look, 'Center clears the last Pro value').toEqual({ v: 1, options: { showHandle: 'off' } });
    expect(writes.other).toEqual([]);
  });

  test('while the plan is loading no lock is drawn', async ({ page }) => {
    test.setTimeout(180_000);
    // The plan read is held open for the whole test.
    const loading = await openCanvas(page, { style: 'hero', plan: 'loading' });
    await openLayout(page);
    await page.waitForTimeout(1500);
    await expect(chip(page, 'name-pos-pro'), 'no PRO pill while the plan loads').toHaveCount(0);
    for (const id of [...PRO_CONTROLS, 'name-pos-slider']) {
      await expect(chip(page, id), `${id}: no lock while the plan loads`).not.toHaveAttribute('data-locked', 'true');
    }
    await expect(chip(page, 'name-pos-slider')).toBeEnabled();
    loading.releasePlan();
  });

  test('a plan-read error refuses the Pro change', async ({ page }) => {
    test.setTimeout(240_000);
    // Every read of the plan fails. Once the retries are spent the Pro change is refused.
    const failed = await openCanvas(page, { style: 'hero', plan: 'error' });
    await openLayout(page);
    await expect(chip(page, 'name-pos-pro'), 'a failed plan read locks').toBeVisible({ timeout: 40_000 });
    await chip(page, 'name-align-right').click({ force: true });
    await expect(page.getByText(UPSELL, { exact: true }).first()).toBeVisible({ timeout: 10_000 });
    expect(await pressed(page, 'name-align-right'), 'the draft did not take the Pro value').toBe('false');
    await chip(page, 'name-pos-slider').click({ force: true });
    await expect(chip(page, 'name-pos-slider')).toHaveValue('0');
    const r = await read(page, 'canvas');
    expect([r.tag, r.moved], 'the canvas did not move').toEqual(['INPUT', false]);
    await expect(panel(page).getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
    expect(failed.writes.pages).toEqual([]);
  });
});

// ── 9. 360 px panel, EN and ES ──────────────────────────────────────────────

const CONTROL_IDS = [
  'name-align-left', 'name-align-center', 'name-align-right', 'name-pos-default', 'name-pos-slider',
  'name-pos-top', 'name-pos-middle', 'name-pos-bottom', 'name-size-normal', 'name-size-large', 'name-size-poster',
];

test.describe('NAME.MOVE.1 — 9. the Layout tab fits a 360 px panel', () => {
  for (const lang of ['en', 'es'] as const) {
    for (const plan of ['pro', 'free'] as const) {
      test(`${lang}, ${plan}: every control fully visible, no chip label cut off`, async ({ page }) => {
        test.setTimeout(180_000);
        await page.addInitScript((l) => { try { window.localStorage.setItem('titilinks-language', l); } catch { /* storage disabled */ } }, lang);
        await page.setViewportSize({ width: 360, height: 780 });
        await openCanvas(page, { style: 'hero', plan });
        await openLayout(page);
        if (plan === 'free') await expect(chip(page, 'name-pos-pro')).toBeVisible({ timeout: 15_000 });
        const found = await panel(page).evaluate((root, ids) => {
          const pr = root.getBoundingClientRect();
          const out: string[] = [];
          for (const id of ids) {
            const el = root.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
            if (!el) { out.push(`${id}: missing`); continue; }
            const r = el.getBoundingClientRect();
            if (r.width < 8 || r.height < 8) out.push(`${id}: not drawn`);
            if (r.left < pr.left - 0.5 || r.right > pr.right + 0.5) out.push(`${id}: runs out of the panel (${Math.round(r.left)}..${Math.round(r.right)} of ${Math.round(pr.left)}..${Math.round(pr.right)})`);
            for (const node of [el, ...el.querySelectorAll<HTMLElement>('*')]) {
              if (node.scrollWidth > node.clientWidth + 1 && node.clientWidth > 0 && node.tagName !== 'INPUT' && node.tagName !== 'svg') {
                out.push(`${id}: label cut off ("${(node.textContent || '').trim()}", ${node.scrollWidth} > ${node.clientWidth})`);
              }
            }
          }
          for (const node of root.querySelectorAll<HTMLElement>('[data-name-layout] *')) {
            const r = node.getBoundingClientRect();
            if (r.width > 0 && (r.left < pr.left - 0.5 || r.right > pr.right + 0.5)) out.push(`${node.tagName} "${(node.textContent || '').trim().slice(0, 30)}" runs out of the panel`);
          }
          const sc = document.scrollingElement!;
          if (sc.scrollWidth > sc.clientWidth + 1) out.push('the page scrolls sideways');
          return { out, panelWidth: pr.width, hasLayout: !!root.querySelector('[data-name-layout]') };
        }, CONTROL_IDS);
        expect(found.hasLayout, 'the Layout tab is marked').toBe(true);
        expect(found.out, `${lang}: panel ${found.panelWidth} px`).toEqual([]);
        const labels = lang === 'en'
          ? ['Alignment', 'Name position', 'Height on the photo', 'Name size']
          : ['Alineación', 'Posición del nombre', 'Altura en la foto', 'Tamaño del nombre'];
        for (const label of labels) await expect(panel(page).getByText(label, { exact: true }).first(), label).toBeVisible();
      });
    }
  }
});

// ── Pictures for the architect (NM_PICTURES=1). Generated photos only. ──────

test.describe('NAME.MOVE.1 — pictures', () => {
  test.skip(!process.env.NM_PICTURES, 'set NM_PICTURES=1 to write the pictures');

  const save = async (page: Page, name: string, clip?: { x: number; y: number; width: number; height: number }) => {
    fs.mkdirSync(PICTURES, { recursive: true });
    await page.waitForTimeout(400);
    fs.writeFileSync(path.join(PICTURES, `${test.info().project.name}-${name}.png`), await page.screenshot({ animations: 'disabled', ...(clip ? { clip } : {}) }));
  };

  test('the public page: heights, sides, sizes, legibility', async ({ page }) => {
    test.setTimeout(1_200_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 393, height: 659 });
    for (const style of ['hero', 'full_bleed'] as const) {
      for (const [label, y] of [['top', 100], ['middle', 50], ['bottom', 0]] as const) {
        await openPublic(page, { style, options: moved(y), displayName: NAMES.fourteen });
        await save(page, `public-${style}-${label}-center`);
      }
    }
    for (const side of ['left', 'right'] as const) {
      await openPublic(page, { style: 'hero', options: moved(100, { nameAlign: side }), displayName: NAMES.fourteen });
      await save(page, `public-hero-top-${side}`);
    }
    for (const scale of ['large', 'poster'] as const) {
      for (const [key, displayName] of [['14', NAMES.fourteen], ['28', NAMES.twentyEight]] as const) {
        for (const [w, h] of [[360, 640], [402, 874]] as const) {
          await page.setViewportSize({ width: w, height: h });
          await openPublic(page, { style: 'hero', options: moved(0, { nameScale: scale }), displayName });
          await save(page, `public-${scale}-${key}char-${w}`);
        }
      }
    }
    await page.setViewportSize({ width: 393, height: 659 });
    await openPublic(page, { style: 'hero', options: moved(0, { nameScale: 'poster' }), displayName: NAMES.two });
    await save(page, 'public-poster-2char');
    for (const photo of ['bright-top', 'dark-top'] as const) {
      await openPublic(page, { style: 'hero', options: moved(100), photo, displayName: NAMES.fourteen });
      await page.waitForTimeout(1500);
      await save(page, `public-legibility-${photo}-top`);
    }
    await openPublic(page, { style: 'hero', options: moved(60, { nameScale: 'poster' }), displayName: NAMES.fourteen });
    await save(page, 'pair-poster-public');
  });

  test('the canvas: a moved Poster name beside the public page, and a right-aligned name behind the camera column', async ({ page }) => {
    test.setTimeout(600_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 393, height: 659 });
    await openCanvas(page, { style: 'hero', options: moved(60, { nameScale: 'poster' }), displayName: NAMES.fourteen });
    await save(page, 'pair-poster-canvas');
    await openCanvas(page, { style: 'hero', options: moved(100, { nameAlign: 'right', nameScale: 'large' }), displayName: NAMES.fourteen });
    await save(page, 'canvas-top-right-behind-camera');
  });

  for (const lang of ['en', 'es'] as const) {
    for (const plan of ['pro', 'free'] as const) {
      test(`the Layout tab: ${lang}, ${plan}`, async ({ page }) => {
        test.setTimeout(300_000);
        await page.addInitScript((l) => { try { window.localStorage.setItem('titilinks-language', l); } catch { /* storage disabled */ } }, lang);
        await page.setViewportSize({ width: 393, height: 659 });
        await openCanvas(page, { style: 'hero', plan, options: plan === 'pro' ? moved(70, { nameScale: 'large' }) : {} });
        await openLayout(page);
        if (plan === 'free') await expect(chip(page, 'name-pos-pro')).toBeVisible({ timeout: 15_000 });
        fs.mkdirSync(PICTURES, { recursive: true });
        await page.waitForTimeout(600);
        fs.writeFileSync(path.join(PICTURES, `${test.info().project.name}-layout-tab-${plan}-${lang}.png`), await panel(page).screenshot({ animations: 'disabled' }));
      });
    }
  }
});
