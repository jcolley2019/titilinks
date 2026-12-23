// EDITOR.LINK.1 — link versions, the editor's link menu and top bar, the Save
// contact switch, "Back to editor" on the live page, visits by link version,
// and three small fixes.
//
//   1. LINK VERSIONS. A page at /handle also opens at /@handle, /$handle,
//      /-handle, /+handle, /!handle and /~handle. The version renders the same
//      page, its canonical is the bare address, and its page_view carries
//      `link_version` (the symbol); the plain address sends no such key.
//   2. THE EDITOR TOP BAR. One centred group: link pill, device selector, Edit
//      Profile, View Live. The Visitor button is gone (the stage still boots in
//      the visitor view for sign-up, and for tests through ?view=visitor). The
//      pill copies the page URL, opens the QR page, and opens a menu of the six
//      link versions and the owner's short links. The group is centred over the
//      phone at 1280, 1440 and 1920, Edit Profile closed and open; only the
//      pill's link text shrinks; the wordmark hides before it would touch.
//   3. THE SAVE CONTACT SWITCH. Name & Handle → Name has "Show Save contact
//      button", on by default. Off hides the button on the public page and in the
//      editor's phone; nothing else in the header row moves. It previews before
//      Save, and Save writes theme_json.look.options.saveContact = 'off' (and
//      nothing at all when it is on).
//   4. "BACK TO EDITOR" ON THE LIVE PAGE. Only in a tab the editor opened: on a
//      computer the words sit in the window's upper left corner, outside the
//      phone frame; on a phone they are the first thing in the header row. One
//      instance, ever. A click closes the tab (or, if the browser refuses, goes
//      to the editor). A visitor who opens the address directly gets no element.
//   5. ANALYTICS: "VISITS BY LINK VERSION". One full-width card between the
//      two-column grid and Short Links, built from the page views the page
//      already loads: the plain link always, a version only when it has visits,
//      most visits first.
//   6. SIGN-UP ON A PHONE. The top bar gives the step indicator the room the
//      empty spacer wasted. Step 2 builds the page in front of the creator: a
//      placeholder in the photo's own box, then the photo; the name and the
//      username are typed ON it, where the page will show them. The proof (6d)
//      is one read per case: nothing overlaps, nothing is clipped, the name sits
//      117 px above the hero box's bottom wherever the screen is tall enough.
//   7. THREE SMALL FIXES. 7a (the Links editor's own subtitle hint) is checked
//      in spec 106 and 7b (short links in any letter case) in spec 35. 7c is
//      here: a dark photo with one bright patch right behind the name now gets
//      the name's legibility shadow; a uniformly dark photo still gets none.
//
// Battery account through the project storageState. Reads are patched on the
// wire where a test needs a pinned page; EVERY write a test provokes is captured
// and fulfilled here, and every `rpc/track_event` is captured and fulfilled by
// the beforeEach below — no test in this file writes a real event or a real row.
import { PNG } from 'pngjs';
import { test, expect, type Page, type Route } from './fixtures';
import { TEST_HANDLE, PINNED_TEST_USER_ID } from './helpers/auth';
import { installOnboarding, toOnboardingStepTwo, openOnboardingCrop, editorOk, heroDialog, dimPng } from './helpers/hero-window-harness';
import { translations } from '../src/hooks/useLanguage';
import { LINK_VERSION_SYMBOLS } from '../src/lib/link-versions';

type Tracked = { type: string; metadata: Record<string, unknown> };
const tracked = new WeakMap<Page, Tracked[]>();
/** The track_event bodies this page sent (captured, answered 200, never sent on). */
const eventsOf = (page: Page) => tracked.get(page)!;

test.beforeEach(async ({ page }) => {
  const events: Tracked[] = [];
  tracked.set(page, events);
  await page.route(/\/rest\/v1\/rpc\/track_event/, async (route) => {
    const body = (route.request().postDataJSON() ?? {}) as { p_event_type?: string; p_metadata?: Record<string, unknown> };
    events.push({ type: String(body.p_event_type), metadata: body.p_metadata ?? {} });
    await route.fulfill({ status: 200, body: '' });
  });
});
test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); });

const BARE = `https://www.titilinks.com/${TEST_HANDLE}`;
const publicName = (page: Page) => page.locator('[data-name-scrim] h1').first();

async function pageView(page: Page): Promise<Tracked> {
  await expect.poll(() => eventsOf(page).filter((e) => e.type === 'page_view').length, {
    timeout: 30_000, message: 'one page_view was captured',
  }).toBe(1);
  return eventsOf(page).find((e) => e.type === 'page_view')!;
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. Link versions
// ═════════════════════════════════════════════════════════════════════════════
test.describe('EDITOR.LINK.1 · 1 — link versions: one page, seven addresses', () => {
  test('/@handle renders the page, its canonical is the bare address, and its page_view carries link_version "@"', async ({ page }) => {
    await page.goto(`/@${TEST_HANDLE}`);
    await expect(publicName(page), 'the page rendered at the @ address').toBeVisible({ timeout: 30_000 });
    expect(new URL(page.url()).pathname, 'the address bar is not rewritten').toBe(`/@${TEST_HANDLE}`);
    const canonical = page.locator('link[rel="canonical"]');
    await expect(canonical).toHaveCount(1);
    await expect(canonical).toHaveAttribute('href', BARE);
    const view = await pageView(page);
    expect(view.metadata.link_version, 'the symbol travels in the page_view metadata').toBe('@');
  });

  test('the plain address sends no link_version key', async ({ page }) => {
    await page.goto(`/${TEST_HANDLE}`);
    await expect(publicName(page)).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', BARE);
    const view = await pageView(page);
    expect('link_version' in view.metadata, 'no link_version key at the plain address').toBe(false);
  });

  test('every other symbol opens the same page and reports itself', async ({ page }) => {
    test.setTimeout(180_000);
    for (const symbol of LINK_VERSION_SYMBOLS.filter((s) => s !== '@')) {
      eventsOf(page).length = 0;
      await page.goto(`/${symbol}${TEST_HANDLE}`);
      await expect(publicName(page), `the page rendered at /${symbol}handle`).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', BARE);
      expect((await pageView(page)).metadata.link_version, `link_version for ${symbol}`).toBe(symbol);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. The editor top bar and the link menu
// ═════════════════════════════════════════════════════════════════════════════
//
// The desktop stage is width-gated (lg), not project-gated, so every test here
// forces a desktop-width viewport and runs under both projects (spec 14's rule).

const ORIGIN = (page: Page) => new URL(page.url()).origin;
const stage = {
  bar: (page: Page) => page.getByTestId('stage-topbar'),
  controls: (page: Page) => page.getByTestId('stage-controls'),
  pill: (page: Page) => page.getByTestId('link-pill'),
  frame: (page: Page) => page.getByTestId('device-frame'),
};
const canvasName = (page: Page) => page.locator('input[placeholder^="@"]').filter({ visible: true }).first();

/** navigator.clipboard.writeText is recorded, never asked of the OS. */
async function recordClipboard(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __copied: string[] };
    w.__copied = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (text: string) => { w.__copied.push(text); return Promise.resolve(); } },
    });
  });
}
const copied = (page: Page) => page.evaluate(() => (window as unknown as { __copied: string[] }).__copied);

type ShortRow = { id: string; user_id: string; slug: string; target_url: string; clicks: number; created_at: string };
/** custom_short_links, answered from memory; counts the reads. */
async function routeShortLinks(page: Page, rows: ShortRow[]) {
  const reads: string[] = [];
  await page.route('**/rest/v1/custom_short_links*', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    reads.push(route.request().url());
    const u = new URL(route.request().url());
    const limit = Number(u.searchParams.get('limit') ?? rows.length);
    const sorted = [...rows].sort((a, b) => (u.searchParams.get('order') === 'created_at.desc' ? b.created_at.localeCompare(a.created_at) : 0));
    await route.fulfill({ json: sorted.slice(0, limit) });
  });
  return reads;
}
const shortRow = (n: number): ShortRow => ({
  id: `el1-short-${n}`, user_id: PINNED_TEST_USER_ID, slug: `el1-slug-${n}`,
  target_url: 'https://fixture.titilinks.test/short', clicks: 40 + n, created_at: `2026-11-0${n}T00:00:00Z`,
});

async function openEditorAt(page: Page, width: number, query = '') {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`/dashboard/editor${query}`);
  await expect(stage.frame(page)).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle');
}

test.describe('EDITOR.LINK.1 · 2 — the editor top bar and the link menu', () => {
  test('one group, left to right: link pill, device selector, Edit Profile, View Live — and no Visitor button', async ({ page }) => {
    await openEditorAt(page, 1440);
    await expect(canvasName(page)).toBeVisible({ timeout: 30_000 });
    const order = await stage.controls(page).evaluate((group) => {
      const want = ['[data-testid="link-pill"]', '[data-testid="device-selector"]', '[data-testid="stage-edit-profile"]', '[data-testid="stage-view-live"]'];
      return want.map((sel) => {
        const el = group.querySelector(sel);
        return el ? Math.round(el.getBoundingClientRect().left) : null;
      });
    });
    expect(order.every((x) => x != null), `all four are in the group: ${JSON.stringify(order)}`).toBe(true);
    expect([...order].sort((a, b) => a! - b!), 'in that order, left to right').toEqual(order);
    await expect(page.getByTestId('preview-mode-toggle'), 'the Visitor button is gone').toHaveCount(0);
    await expect(stage.bar(page).getByText(`@${TEST_HANDLE}`, { exact: true }), 'the grey @handle text is gone').toHaveCount(0);
    // The pill: the link text, then Copy, the menu chevron and QR.
    const pill = stage.pill(page);
    await expect(pill.getByTestId('link-text')).toHaveText(`titilinks.com/${TEST_HANDLE}`);
    expect(await pill.evaluate((el) => getComputedStyle(el).borderTopColor), 'a 1 px #C9A55C border').toBe('rgb(201, 165, 92)');
    expect(await pill.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('1px');
    for (const id of ['link-copy', 'link-menu-toggle', 'link-qr']) {
      await expect(pill.getByTestId(id)).toBeVisible();
      expect(await pill.getByTestId(id).getAttribute('aria-label'), `${id} has an aria-label`).toBeTruthy();
    }
  });

  test('Copy writes the full page URL and shows a check for about a second; QR opens the QR page', async ({ page }) => {
    await recordClipboard(page);
    await openEditorAt(page, 1440);
    const copy = stage.pill(page).getByTestId('link-copy');
    await expect(copy).toHaveAttribute('data-copied', 'false');
    await copy.click();
    expect(await copied(page)).toEqual([`${ORIGIN(page)}/${TEST_HANDLE}`]);
    await expect(copy, 'the check shows').toHaveAttribute('data-copied', 'true');
    await expect(copy, 'and goes again').toHaveAttribute('data-copied', 'false', { timeout: 4_000 });
    // The same URL the QR page encodes and shows.
    await stage.pill(page).getByTestId('link-qr').click();
    await expect(page).toHaveURL(/\/dashboard\/qr$/);
    await expect(page.getByText(`${ORIGIN(page)}/${TEST_HANDLE}`, { exact: true }).first(), 'the QR page builds the same URL').toBeVisible({ timeout: 30_000 });
  });

  test('the menu: title, helper, six versions with a copy button each, the short links (five, newest first), Manage short links', async ({ page }) => {
    test.setTimeout(120_000);
    await recordClipboard(page);
    const reads = await routeShortLinks(page, [1, 2, 3, 4, 5, 6, 7].map(shortRow));
    await openEditorAt(page, 1440);
    expect(reads.length, 'the short links are not read before the menu opens').toBe(0);

    await stage.pill(page).getByTestId('link-menu-toggle').click();
    const menu = page.getByTestId('link-menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByText('Copy another version of your link', { exact: true })).toBeVisible();
    await expect(menu.getByText('Every version opens the same page. Use a different one in each app to see where your visitors come from.', { exact: true })).toBeVisible();

    const rows = menu.getByTestId('link-version-row');
    await expect(rows).toHaveCount(6);
    expect(await rows.allInnerTexts(), 'one row per symbol, in order, and nothing but the link').toEqual(
      LINK_VERSION_SYMBOLS.map((s) => `titilinks.com/${s}${TEST_HANDLE}`));
    for (let i = 0; i < LINK_VERSION_SYMBOLS.length; i++) {
      await menu.getByTestId(`link-version-copy-${i}`).click();
      await expect(menu.getByTestId(`link-version-copy-${i}`)).toHaveAttribute('data-copied', 'true');
    }
    expect(await copied(page)).toEqual(LINK_VERSION_SYMBOLS.map((s) => `${ORIGIN(page)}/${s}${TEST_HANDLE}`));

    // Short links: read once, on first open; newest first; at most five.
    await expect(menu.getByText('Short links', { exact: true })).toBeVisible();
    const shorts = menu.getByTestId('link-short-row');
    await expect(shorts).toHaveCount(5);
    expect(await shorts.allInnerTexts()).toEqual([7, 6, 5, 4, 3].map((n) => `titilinks.com/s/el1-slug-${n}`));
    await menu.getByTestId('link-short-copy-0').click();
    expect((await copied(page)).at(-1)).toBe(`${ORIGIN(page)}/s/el1-slug-7`);
    expect(reads.length, 'one read').toBe(1);
    expect(reads[0], 'scoped to this user').toContain(`user_id=eq.${PINNED_TEST_USER_ID}`);
    // No visit numbers anywhere in the menu (the fixture rows carry 43–47 clicks).
    expect(await menu.innerText()).not.toMatch(/\b4[0-9]\b/);

    const manage = menu.getByRole('link', { name: 'Manage short links', exact: true });
    await expect(manage).toHaveAttribute('href', '/dashboard/short-links');

    // Close and open again: no second read.
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await stage.pill(page).getByTestId('link-menu-toggle').click();
    await expect(page.getByTestId('link-menu')).toBeVisible();
    expect(reads.length, 'still one read').toBe(1);

    // The menu sits under the pill, about 300 px wide, on the panel's dark surface
    // (read once its open animation — a 95 % zoom-in — has finished).
    await expect.poll(() => page.getByTestId('link-menu').evaluate((el) => el.getBoundingClientRect().width), {
      message: 'the menu reaches its full width',
    }).toBeGreaterThanOrEqual(296);
    const geo = await page.evaluate(() => {
      const m = document.querySelector('[data-testid="link-menu"]') as HTMLElement;
      const p = document.querySelector('[data-testid="link-pill"]') as HTMLElement;
      const mr = m.getBoundingClientRect(), pr = p.getBoundingClientRect(), cs = getComputedStyle(m);
      return { width: mr.width, below: mr.top - pr.bottom, bg: cs.backgroundColor, border: cs.borderTopColor };
    });
    expect(geo.width).toBeGreaterThanOrEqual(296);
    expect(geo.width).toBeLessThanOrEqual(304);
    expect(geo.below, 'it opens under the pill').toBeGreaterThanOrEqual(0);
    expect(geo.bg).toBe('rgb(14, 12, 9)');
  });

  test('with no short links the menu shows only "Manage short links" under the versions', async ({ page }) => {
    await routeShortLinks(page, []);
    await openEditorAt(page, 1440);
    await stage.pill(page).getByTestId('link-menu-toggle').click();
    const menu = page.getByTestId('link-menu');
    await expect(menu.getByTestId('link-version-row')).toHaveCount(6);
    await expect(menu.getByRole('link', { name: 'Manage short links', exact: true })).toBeVisible();
    await expect(menu.getByText('Short links', { exact: true })).toHaveCount(0);
    await expect(menu.getByTestId('link-short-row')).toHaveCount(0);
  });

  test('the menu strings exist in Spanish as written', async () => {
    const es = translations.es as Record<string, string>;
    expect(es['linkMenu.title']).toBe('Copia otra versión de tu enlace');
    expect(es['linkMenu.helper']).toBe('Todas las versiones abren la misma página. Usa una distinta en cada app para ver de dónde llegan tus visitas.');
    expect(es['linkMenu.shortLinks']).toBe('Enlaces cortos');
    expect(es['linkMenu.manageShortLinks']).toBe('Administrar enlaces cortos');
    expect(es['linkMenu.copy']).toBe('Copiar enlace');
    expect(es['linkMenu.copied']).toBe('Copiado');
  });

  // ── centring and fit ──────────────────────────────────────────────────────
  type BarRead = {
    stage: { left: number; right: number; width: number };
    inner: { left: number; right: number };
    group: { left: number; right: number; width: number; centre: number };
    frameCentre: number;
    controls: { id: string; left: number; right: number; top: number; bottom: number }[];
    bar: { top: number; bottom: number; scrollWidth: number; clientWidth: number };
    mark: { right: number; visible: boolean } | null;
    text: { width: number; title: string | null; shown: boolean };
    pillTitle: string | null;
  };
  const readBar = (page: Page): Promise<BarRead> => page.evaluate(() => {
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const bar = document.querySelector('[data-testid="stage-topbar"]') as HTMLElement;
    const stageEl = bar.parentElement as HTMLElement;
    const group = bar.querySelector('[data-testid="stage-controls"]') as HTMLElement;
    const frame = document.querySelector('[data-testid="device-frame"]') as HTMLElement;
    const mark = bar.querySelector('[data-testid="stage-wordmark"]') as HTMLElement | null;
    const text = bar.querySelector('[data-testid="link-text"]') as HTMLElement | null;
    const pill = bar.querySelector('[data-testid="link-pill"]') as HTMLElement | null;
    const b = bar.getBoundingClientRect(), s = stageEl.getBoundingClientRect(), g = group.getBoundingClientRect(), f = frame.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(bar).paddingLeft);
    const ids = ['link-pill', 'link-copy', 'link-menu-toggle', 'link-qr', 'device-selector', 'stage-edit-profile', 'stage-view-live'];
    return {
      stage: { left: r2(s.left), right: r2(s.right), width: r2(s.width) },
      inner: { left: r2(b.left + pad), right: r2(b.right - pad) },
      group: { left: r2(g.left), right: r2(g.right), width: r2(g.width), centre: r2(g.left + g.width / 2) },
      frameCentre: r2(f.left + f.width / 2),
      controls: ids.map((id) => {
        const r = (bar.querySelector(`[data-testid="${id}"]`) as HTMLElement).getBoundingClientRect();
        return { id, left: r2(r.left), right: r2(r.right), top: r2(r.top), bottom: r2(r.bottom) };
      }),
      bar: { top: r2(b.top), bottom: r2(b.bottom), scrollWidth: bar.scrollWidth, clientWidth: bar.clientWidth },
      mark: mark ? { right: r2(mark.getBoundingClientRect().right), visible: getComputedStyle(mark).visibility !== 'hidden' } : null,
      text: text
        ? { width: r2(text.getBoundingClientRect().width), title: text.getAttribute('title'), shown: text.getClientRects().length > 0 }
        : { width: 0, title: null, shown: false },
      pillTitle: pill ? pill.getAttribute('title') : null,
    };
  });

  for (const width of [1280, 1440, 1920]) {
    test(`centred over the phone and nothing clipped at ${width} wide, Edit Profile closed and open`, async ({ page }) => {
      test.setTimeout(120_000);
      await openEditorAt(page, width);
      for (const open of [false, true]) {
        if (open) {
          await stage.bar(page).getByTestId('stage-edit-profile').click();
          await expect(page.locator('.fixed.top-16')).toBeVisible();
          // The stage narrows by 420 px over 300 ms; read once it has stopped.
          await expect.poll(async () => (await readBar(page)).stage.width, { timeout: 10_000 }).toBe(width - 256 - 420);
          await page.waitForTimeout(400);
        }
        const at = `${width} ${open ? 'open' : 'closed'}`;
        const m = await readBar(page);
        console.log(`[2d] ${at} ${JSON.stringify({ stage: m.stage.width, group: m.group.width, centre: m.group.centre, frame: m.frameCentre, text: m.text, mark: m.mark })}`);
        // The group fits at 1280 and wider, so it is centred over the phone.
        expect(m.bar.scrollWidth, `${at}: the bar does not overflow`).toBeLessThanOrEqual(m.bar.clientWidth);
        expect(Math.abs(m.group.centre - m.frameCentre), `${at}: group centre ${m.group.centre} vs frame centre ${m.frameCentre}`).toBeLessThanOrEqual(1);
        // No control is clipped, and nothing wraps: every control sits inside the
        // bar's padding box, on the bar's one row.
        for (const c of m.controls) {
          expect(c.left, `${at}: ${c.id} left`).toBeGreaterThanOrEqual(m.inner.left - 0.5);
          expect(c.right, `${at}: ${c.id} right`).toBeLessThanOrEqual(m.inner.right + 0.5);
          expect(c.top, `${at}: ${c.id} top`).toBeGreaterThanOrEqual(m.bar.top);
          expect(c.bottom, `${at}: ${c.id} bottom`).toBeLessThanOrEqual(m.bar.bottom);
        }
        // The link text is the only part that shrinks: shown at 80 px or more, or
        // not at all — and then the full link is the pill's title.
        if (m.text.shown) {
          expect(m.text.width, `${at}: the link text has room`).toBeGreaterThanOrEqual(79);
          expect(m.text.title).toBe(`titilinks.com/${TEST_HANDLE}`);
        } else {
          expect(m.pillTitle, `${at}: icons alone, the full link in the title`).toBe(`titilinks.com/${TEST_HANDLE}`);
        }
        // The wordmark is hidden whenever it would come within 12 px of the group.
        expect(m.mark, 'the wordmark is in the bar').not.toBeNull();
        expect(m.mark!.visible, `${at}: wordmark right ${m.mark!.right}, group left ${m.group.left}`).toBe(m.mark!.right + 12 <= m.group.left);
      }
    });
  }

  test('1024 wide with Edit Profile open: the bar is no worse than before (it overflowed by 359 px)', async ({ page }) => {
    await openEditorAt(page, 1024);
    const closed = await readBar(page);
    await stage.bar(page).getByTestId('stage-edit-profile').click();
    await expect.poll(async () => (await readBar(page)).stage.width, { timeout: 10_000 }).toBe(1024 - 256 - 420);
    await page.waitForTimeout(400);
    const open = await readBar(page);
    console.log(`[2d] 1024 closed ${JSON.stringify({ stage: closed.stage.width, group: closed.group.width, scroll: closed.bar.scrollWidth, client: closed.bar.clientWidth })}`);
    console.log(`[2d] 1024 open ${JSON.stringify({ stage: open.stage.width, group: open.group.width, scroll: open.bar.scrollWidth, client: open.bar.clientWidth })}`);
    expect(closed.bar.scrollWidth, '1024 closed: fits').toBeLessThanOrEqual(closed.bar.clientWidth);
    // Stage 0 measured scrollWidth 707 in a 348 px bar on the old source.
    expect(open.bar.scrollWidth - open.bar.clientWidth, '1024 open: overflow no worse than 359 px').toBeLessThanOrEqual(359);
  });

  test('?view=visitor boots the stage in the visitor view; no control shows it; without the param the stage edits', async ({ page }) => {
    await openEditorAt(page, 1440, '?view=visitor');
    const frame = stage.frame(page);
    await expect(frame.locator('[data-name-scrim] h1').first(), 'the public name, not the editable one').toBeVisible({ timeout: 30_000 });
    await expect(frame.getByTitle('New photo')).toHaveCount(0);
    await expect(page.getByTestId('preview-mode-toggle')).toHaveCount(0);
    await openEditorAt(page, 1440);
    await expect(frame.getByTitle('New photo')).toBeVisible({ timeout: 30_000 });
  });

  test('sign-up on a computer: the stage has no link pill and no Visitor button', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await installOnboarding(page);
    await page.goto('/onboarding');
    await expect(page.getByTestId('onboarding-desktop')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('device-selector')).toBeVisible();
    await expect(page.getByTestId('link-pill')).toHaveCount(0);
    await expect(page.getByTestId('preview-mode-toggle')).toHaveCount(0);
    await expect(page.getByTestId('stage-label')).toBeVisible();
  });
});

// ── pinned reads (the battery page, its look rewritten on the wire) ──────────
type Row = Record<string, any>;
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
type Writes = { pages: { method: string; body: any }[]; other: string[] };

async function rewriteRows(route: Route, fn: (row: Row) => Row) {
  const res = await route.fetch();
  const body = await res.json();
  const out = Array.isArray(body)
    ? body.map((r) => (r && 'theme_json' in r ? fn(r) : r))
    : body && typeof body === 'object' && 'theme_json' in body ? fn(body) : body;
  await route.fulfill({ response: res, body: JSON.stringify(out) });
}
/** The page's look options replaced by exactly `options` (none = no look record). */
const withLook = (options: Record<string, string>) => (row: Row): Row => {
  const theme = JSON.parse(JSON.stringify(row.theme_json && typeof row.theme_json === 'object' ? row.theme_json : {}));
  delete theme.look;
  if (Object.keys(options).length) theme.look = { v: 1, options };
  return { ...row, theme_json: theme };
};
/** The public page's own read (`pages_public` by handle), passed through `fn`. */
async function pinPublic(page: Page, fn: (row: Row) => Row) {
  await page.route('**/rest/v1/pages_public*', async (route) => {
    if (route.request().method() !== 'GET' || !route.request().url().includes('handle=eq.')) return route.fallback();
    return rewriteRows(route, fn);
  });
}
/** The editor's `pages` read passed through `fn`; every `pages` write captured and answered 204. */
async function pinEditor(page: Page, fn: (row: Row) => Row): Promise<Writes> {
  const writes: Writes = { pages: [], other: [] };
  await page.route('**/*.supabase.co/**', async (route) => {
    const req = route.request();
    if (MUTATING.has(req.method()) && !/auth\/v1\/token|rpc\/(track_event|get_public_|set_my_language)/.test(req.url())) {
      writes.other.push(`${req.method()} ${new URL(req.url()).pathname}`);
    }
    return route.fallback();
  });
  await page.route((url) => url.pathname === '/rest/v1/pages', async (route) => {
    const req = route.request();
    if (req.method() !== 'GET') {
      writes.pages.push({ method: req.method(), body: req.postDataJSON() });
      writes.other.pop(); // listed above as a mutation; it is this captured save
      return route.fulfill({ status: 204, body: '' });
    }
    return rewriteRows(route, fn);
  });
  return writes;
}

/** The slide-in panel (ProfileDashboard). */
const panel = (page: Page) => page.locator('.fixed.top-16');
/** Edit Profile → Name & Handle (the Name tab is the one that opens). */
async function openHub(page: Page) {
  await page.getByRole('button', { name: 'Edit Profile' }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: /name & handle/i }).filter({ visible: true }).first().click();
  await expect(panel(page).getByRole('switch', { name: 'Show @handle' })).toBeVisible({ timeout: 15_000 });
}

// ═════════════════════════════════════════════════════════════════════════════
// 3. The Save contact switch
// ═════════════════════════════════════════════════════════════════════════════
test.describe('EDITOR.LINK.1 · 3 — the Save contact switch', () => {
  const headerRow = (page: Page) => page.evaluate(() => {
    const header = document.querySelector('[data-testid="public-header"]') as HTMLElement;
    const name = header.querySelector('[data-testid="public-header-name"]') as HTMLElement;
    const row = name.parentElement as HTMLElement;
    const r = (el: HTMLElement) => { const b = el.getBoundingClientRect(); return { left: b.left, top: b.top, height: b.height }; };
    return { buttons: header.querySelectorAll('button').length, name: r(name), row: r(row), kids: row.children.length };
  });

  test('the public page: on by default; off renders no button and nothing else in the row moves', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await pinPublic(page, withLook({}));
    await page.goto(`/${TEST_HANDLE}`);
    await expect(publicName(page)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('public-header').getByRole('button'), 'default: the button is there').toHaveCount(1);
    const on = await headerRow(page);
    expect(on.kids, 'the row is the name and the button').toBe(2);

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await pinPublic(page, withLook({ saveContact: 'off' }));
    await page.goto(`/${TEST_HANDLE}`);
    await expect(publicName(page)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('public-header-name')).toBeAttached();
    await expect(page.getByTestId('public-header').getByRole('button'), 'off: no button').toHaveCount(0);
    const off = await headerRow(page);
    expect(off.kids, 'the row is the name alone').toBe(1);
    expect(off.name, 'the name did not move').toEqual(on.name);
    expect(off.row, 'the row did not move').toEqual(on.row);
  });

  test('the hub: the switch sits under Show @handle, previews in the phone before Save, and Save writes saveContact off', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    const writes = await pinEditor(page, withLook({}));
    await page.goto('/dashboard/editor');
    await expect(canvasName(page)).toBeVisible({ timeout: 30_000 });
    await page.waitForLoadState('networkidle');
    const frameButton = stage.frame(page).getByTestId('public-header').locator('button');
    await expect(frameButton, 'saved on: the phone shows the button').toHaveCount(1);

    await openHub(page);
    const p = panel(page);
    const handleSwitch = p.getByRole('switch', { name: 'Show @handle' });
    const contactSwitch = p.getByRole('switch', { name: 'Show Save contact button' });
    await expect(contactSwitch).toBeVisible();
    await expect(contactSwitch, 'on by default').toBeChecked();
    expect(await contactSwitch.getAttribute('id')).toBe('hub-show-save-contact');
    await expect(p.locator('label[for="hub-show-save-contact"]')).toHaveText('Show Save contact button');
    // Directly under the Show @handle row: the next row down, in the same column.
    const [a, b] = await Promise.all([handleSwitch.boundingBox(), contactSwitch.boundingBox()]);
    expect(b!.y, 'below Show @handle').toBeGreaterThan(a!.y + a!.height - 1);
    expect(b!.y - (a!.y + a!.height), 'the very next row').toBeLessThan(24);
    expect(Math.abs(b!.x - a!.x), 'same column as its neighbour').toBeLessThanOrEqual(1);
    // It fits the narrow panel.
    const fits = await p.evaluate((el) => {
      const pr = el.getBoundingClientRect();
      const row = (document.getElementById('hub-show-save-contact') as HTMLElement).parentElement as HTMLElement;
      const rr = row.getBoundingClientRect();
      return rr.left >= pr.left && rr.right <= pr.right && row.scrollWidth <= row.clientWidth;
    });
    expect(fits, 'the row sits inside the panel with nothing clipped').toBe(true);

    // Off previews in the phone, with nothing sent.
    await contactSwitch.click();
    await expect(contactSwitch).not.toBeChecked();
    await expect(frameButton, 'off previews: the button leaves the phone').toHaveCount(0);
    await expect(stage.frame(page).getByTestId('public-header-name'), 'the header row is still there').toBeAttached();
    expect(writes.pages, 'nothing sent before Save').toEqual([]);
    await contactSwitch.click();
    await expect(frameButton, 'on previews again').toHaveCount(1);
    await contactSwitch.click();
    await expect(frameButton).toHaveCount(0);

    // Save: ONE pages update, captured here (never saved), holding saveContact off.
    await p.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => writes.pages.length, { message: 'Save sends one pages update' }).toBe(1);
    await page.waitForTimeout(500);
    expect(writes.pages.length, 'exactly one').toBe(1);
    expect(writes.other, 'and nothing else').toEqual([]);
    expect(writes.pages[0].body.theme_json.look, 'the look record holds the one non-default choice').toEqual({ v: 1, options: { saveContact: 'off' } });
  });

  test('a page saved with it off: the phone has no button, the switch is off, and turning it on saves no look key', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    const writes = await pinEditor(page, withLook({ saveContact: 'off' }));
    await page.goto('/dashboard/editor');
    await expect(canvasName(page)).toBeVisible({ timeout: 30_000 });
    await page.waitForLoadState('networkidle');
    const frameButton = stage.frame(page).getByTestId('public-header').locator('button');
    await expect(stage.frame(page).getByTestId('public-header-name')).toBeAttached();
    await expect(frameButton, 'saved off: no button in the phone').toHaveCount(0);

    await openHub(page);
    const contactSwitch = panel(page).getByRole('switch', { name: 'Show Save contact button' });
    await expect(contactSwitch).not.toBeChecked();
    await contactSwitch.click();
    await expect(frameButton, 'on previews').toHaveCount(1);
    await panel(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => writes.pages.length).toBe(1);
    expect('look' in writes.pages[0].body.theme_json, 'on is the default: no look record is written').toBe(false);
    expect(writes.other).toEqual([]);
  });

  test('the switch label exists in Spanish as written', async () => {
    expect((translations.es as Record<string, string>)['typoHub.showSaveContact']).toBe('Mostrar botón Guardar contacto');
    expect((translations.en as Record<string, string>)['typoHub.showSaveContact']).toBe('Show Save contact button');
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. "Back to editor" on the live page
// ═════════════════════════════════════════════════════════════════════════════
test.describe('EDITOR.LINK.1 · 4 — "Back to editor" on the live page', () => {
  const back = (p: Page) => p.getByTestId('public-back-to-editor');

  /** The live page as the editor opens it: a new tab whose opener is the editor. */
  async function openLiveFromEditor(page: Page, width: number, height: number): Promise<Page> {
    await page.setViewportSize({ width, height });
    await page.goto('/dashboard/editor');
    await page.waitForLoadState('networkidle');
    const button = width >= 1024
      ? page.getByTestId('stage-view-live')
      : page.getByRole('button', { name: /^Live\b/ }).filter({ visible: true }).first();
    await expect(button).toBeVisible({ timeout: 30_000 });
    const [live] = await Promise.all([page.waitForEvent('popup'), button.click()]);
    await live.setViewportSize({ width, height });
    await expect(live.locator('[data-name-scrim] h1').first()).toBeVisible({ timeout: 30_000 });
    expect(new URL(live.url()).pathname).toBe(`/${TEST_HANDLE}`);
    return live;
  }

  test('opened from View Live at 1440 wide: the words sit in the window\'s top-left corner, outside the phone frame; a click closes the tab', async ({ page }) => {
    test.setTimeout(120_000);
    const live = await openLiveFromEditor(page, 1440, 900);
    await expect(live.getByTestId('desk-stage')).toBeVisible();
    await expect(back(live)).toHaveCount(1);
    await expect(back(live)).toBeVisible();
    await expect(back(live)).toHaveText('Back to editor');
    const geo = await live.evaluate(() => {
      const el = document.querySelector('[data-testid="public-back-to-editor"]') as HTMLElement;
      const frame = document.querySelector('[data-testid="desk-stage"]') as HTMLElement;
      const b = el.getBoundingClientRect(), f = frame.getBoundingClientRect(), cs = getComputedStyle(el);
      return {
        box: { left: b.left, top: b.top, right: b.right, bottom: b.bottom },
        frame: { left: f.left, top: f.top, right: f.right, bottom: f.bottom },
        insideFrame: frame.contains(el),
        hit: document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('[data-testid="public-back-to-editor"]') === el,
        color: cs.color, size: cs.fontSize, weight: cs.fontWeight, shadow: cs.textShadow,
        bg: cs.backgroundColor, border: cs.borderTopWidth, radius: cs.borderTopLeftRadius,
        arrow: (() => { const s = el.querySelector('svg')!.getBoundingClientRect(); return [s.width, s.height]; })(),
      };
    });
    expect(geo.box.left, '24 px from the left').toBe(24);
    expect(geo.box.top, '16 px from the top').toBe(16);
    expect(geo.box.right, 'inside the top-left 320 x 80').toBeLessThanOrEqual(320);
    expect(geo.box.bottom, 'inside the top-left 320 x 80').toBeLessThanOrEqual(80);
    expect(geo.insideFrame, 'not a child of the phone frame').toBe(false);
    const apart = geo.box.right <= geo.frame.left || geo.box.left >= geo.frame.right || geo.box.bottom <= geo.frame.top || geo.box.top >= geo.frame.bottom;
    expect(apart, `the words ${JSON.stringify(geo.box)} do not intersect the frame ${JSON.stringify(geo.frame)}`).toBe(true);
    expect(geo.hit, 'nothing covers the words').toBe(true);
    // Plain words with an arrow: white, 14 px, medium, the header's text shadow — no pill.
    expect(geo.color).toBe('rgb(255, 255, 255)');
    expect(geo.size).toBe('14px');
    expect(geo.weight).toBe('500');
    expect(geo.shadow).toContain('1px 8px');
    expect(geo.bg, 'no background').toBe('rgba(0, 0, 0, 0)');
    expect(geo.border, 'no border').toBe('0px');
    expect(geo.arrow, 'a 16 px arrow').toEqual([16, 16]);

    await Promise.all([live.waitForEvent('close'), back(live).click()]);
    expect(live.isClosed(), 'the click closed the tab').toBe(true);
  });

  test('opened from the phone-width editor\'s Live button: the words are the first thing in the header row; a click closes the tab', async ({ page }) => {
    test.setTimeout(120_000);
    const live = await openLiveFromEditor(page, 390, 844);
    await expect(live.getByTestId('desk-stage')).toHaveCount(0);
    await expect(back(live)).toHaveCount(1);
    await expect(back(live)).toBeVisible();
    const row = await live.evaluate(() => {
      const el = document.querySelector('[data-testid="public-back-to-editor"]') as HTMLElement;
      const header = document.querySelector('[data-testid="public-header"]') as HTMLElement;
      const name = header.querySelector('[data-testid="public-header-name"]') as HTMLElement;
      const rowEl = name.parentElement as HTMLElement;
      const b = el.getBoundingClientRect(), n = name.getBoundingClientRect(), r = rowEl.getBoundingClientRect();
      const text = name.querySelector('p') as HTMLElement;
      return {
        firstChild: rowEl.firstElementChild === el,
        nameIsNext: el.nextElementSibling === name,
        left: b.left - r.left, backRight: b.right, nameLeft: n.left,
        insideRow: b.top >= r.top && b.bottom <= r.bottom,
        nameTruncates: getComputedStyle(text).textOverflow === 'ellipsis' && getComputedStyle(name).minWidth === '0px',
        buttons: header.querySelectorAll('button').length,
      };
    });
    expect(row.firstChild, 'the first child of the header row').toBe(true);
    expect(row.nameIsNext, 'the name box follows it').toBe(true);
    expect(row.left, 'at the row\'s left padding').toBe(16);
    expect(row.backRight, 'the name starts after the words').toBeLessThanOrEqual(row.nameLeft);
    expect(row.insideRow).toBe(true);
    expect(row.nameTruncates, 'the name box truncates').toBe(true);
    expect(row.buttons, 'the words and Save contact').toBe(2);

    await Promise.all([live.waitForEvent('close'), back(live).click()]);
    expect(live.isClosed()).toBe(true);
  });

  test('a tab that will not close goes to the editor 200 ms later', async ({ page, context }) => {
    test.setTimeout(120_000);
    // Only in the opened tab: window.close does nothing, as in a browser that refuses it.
    await context.addInitScript(() => { if (window.opener) window.close = () => {}; });
    const live = await openLiveFromEditor(page, 390, 844);
    await back(live).click();
    await expect(live).toHaveURL(/\/dashboard\/editor$/, { timeout: 15_000 });
    await live.close();
  });

  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    test(`the same address opened directly at ${width} wide renders no such element`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(`/${TEST_HANDLE}`);
      await expect(publicName(page)).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId('public-header')).toBeAttached();
      await page.waitForTimeout(500);
      await expect(back(page)).toHaveCount(0);
    });
  }

  test('"Back to editor" exists in Spanish as written', async () => {
    expect((translations.es as Record<string, string>)['publicProfile.backToEditor']).toBe('Volver al editor');
    expect((translations.en as Record<string, string>)['publicProfile.backToEditor']).toBe('Back to editor');
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 5. Analytics: "Visits by link version"
// ═════════════════════════════════════════════════════════════════════════════
test.describe('EDITOR.LINK.1 · 5 — Analytics: visits by link version', () => {
  type Ev = { event_type: string; metadata_json: Record<string, unknown> };
  /** The page's own `events` read, answered from memory (counted). */
  async function mockEvents(page: Page, rows: Ev[]) {
    const reads: string[] = [];
    await page.route('**/rest/v1/events*', async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      reads.push(route.request().url());
      const now = Date.now();
      await route.fulfill({
        json: rows.map((r, i) => ({
          id: `el1-event-${i}`, page_id: 'el1-page', mode: 'page1', event_type: r.event_type,
          metadata_json: r.metadata_json, created_at: new Date(now - (i + 1) * 3_600_000).toISOString(),
        })),
      });
    });
    return reads;
  }
  const view = (link_version?: unknown): Ev => ({
    event_type: 'page_view',
    metadata_json: { referrer_domain: null, user_agent: 'spec-107', ...(link_version === undefined ? {} : { link_version }) },
  });
  const card = (page: Page) => page.getByTestId('analytics-link-versions');
  async function openAnalytics(page: Page) {
    await page.goto('/dashboard/analytics');
    await expect(page.getByTestId('analytics-content')).toBeVisible({ timeout: 30_000 });
    await expect(card(page)).toBeVisible();
  }
  /** Each row of the card: [label, count]. */
  const rowsOf = (page: Page) => card(page).evaluate((el) =>
    [...el.querySelectorAll('.space-y-1')].map((row) => {
      const spans = row.querySelectorAll('span');
      return [spans[0].textContent ?? '', Number(spans[1].textContent)] as [string, number];
    }));

  test('the card lists the plain link and each version that has visits, most visits first, with its count', async ({ page }) => {
    const reads = await mockEvents(page, [
      // 4 plain (no key), 1 with a value that is not a version → the plain link.
      view(), view(), view(), view(), view('x'),
      // 6 through @, 2 through $, 1 through ~; nothing through - + !
      view('@'), view('@'), view('@'), view('@'), view('@'), view('@'),
      view('$'), view('$'), view('~'),
      // Not page views: never counted, whatever they carry.
      { event_type: 'outbound_click', metadata_json: { link_version: '-', destination_domain: 'fixture.titilinks.test' } },
      { event_type: 'mode_routed', metadata_json: { routing_reason: 'default', link_version: '+' } },
    ]);
    await openAnalytics(page);
    await expect(card(page).getByText('Visits by link version', { exact: true })).toBeVisible();
    await expect(card(page).getByText('Last 30 days', { exact: true })).toBeVisible();
    expect(await rowsOf(page)).toEqual([
      [`titilinks.com/@${TEST_HANDLE}`, 6],
      [`titilinks.com/${TEST_HANDLE}`, 5],
      [`titilinks.com/$${TEST_HANDLE}`, 2],
      [`titilinks.com/~${TEST_HANDLE}`, 1],
    ]);
    expect(reads.length, 'no new request: the one events read the page already makes').toBe(1);
    // Between the two-column grid and the Short Links card.
    const place = await card(page).evaluate((el) => ({
      before: (el.previousElementSibling as HTMLElement).className,
      after: (el.nextElementSibling as HTMLElement).textContent ?? '',
      fullWidth: Math.round(el.getBoundingClientRect().width) === Math.round((el.parentElement as HTMLElement).getBoundingClientRect().width),
    }));
    expect(place.before, 'the two-column grid is right above').toContain('grid');
    expect(place.after, 'Short Links is right below').toContain('Short Links');
    expect(place.fullWidth, 'full width').toBe(true);
  });

  test('visits through the plain link only: one row; no views at all: the empty state', async ({ page }) => {
    await mockEvents(page, [view(), view(), view()]);
    await openAnalytics(page);
    expect(await rowsOf(page), 'the plain link is always listed, alone').toEqual([[`titilinks.com/${TEST_HANDLE}`, 3]]);

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await mockEvents(page, []);
    await openAnalytics(page);
    await expect(card(page).getByText('No page views recorded yet', { exact: true })).toBeVisible();
    expect(await rowsOf(page)).toEqual([]);
  });

  test('on Free the card is behind the same lock as its neighbours', async ({ page }) => {
    await page.route('**/rest/v1/profiles*', async (route) => {
      const req = route.request();
      if (req.method() !== 'GET' || !/select=plan(\b|&|$)/.test(req.url())) return route.fallback();
      return route.fulfill({ json: { plan: 'free', show_badge: true, referral_code: null } });
    });
    await mockEvents(page, [view('@'), view()]);
    await openAnalytics(page);
    await expect(card(page).getByTestId('analytics-upgrade-cta'), 'the Pro lock covers the card').toBeVisible();
  });

  test('the card strings exist in Spanish as written', async () => {
    const es = translations.es as Record<string, string>;
    expect(es['analytics.linkVersions']).toBe('Visitas por versión del enlace');
    expect(es['analytics.last30Days']).toBe('Últimos 30 días');
  });
});

test.describe('EDITOR.LINK.1 · 5b — the card on a phone', () => {
  test('at 360 wide a long link-version label truncates and the count stays inside the card', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.route('**/rest/v1/events*', async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      await route.fulfill({
        json: ['@', '@', null].map((v, i) => ({
          id: `el1-phone-${i}`, page_id: 'el1-page', mode: 'page1', event_type: 'page_view',
          metadata_json: { referrer_domain: null, ...(v ? { link_version: v } : {}) }, created_at: new Date(Date.now() - (i + 1) * 3_600_000).toISOString(),
        })),
      });
    });
    await page.goto('/dashboard/analytics');
    const card = page.getByTestId('analytics-link-versions');
    await expect(card).toBeVisible({ timeout: 30_000 });
    const fit = await card.evaluate((el) => {
      const c = el.getBoundingClientRect();
      return [...el.querySelectorAll('.space-y-1')].map((row) => {
        const spans = row.querySelectorAll('span');
        const count = spans[1].getBoundingClientRect(), pct = spans[2].getBoundingClientRect(), label = spans[0].getBoundingClientRect();
        return { inside: pct.right <= c.right && label.left >= c.left, apart: label.right <= count.left, title: spans[0].getAttribute('title') };
      });
    });
    expect(fit.length).toBe(2);
    for (const row of fit) {
      expect(row.inside, 'the label and the count sit inside the card').toBe(true);
      expect(row.apart, 'the label stops before the count').toBe(true);
      expect(row.title, 'the full link is in the title').toContain('titilinks.com/');
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 6. Sign-up on a phone
// ═════════════════════════════════════════════════════════════════════════════
test.describe('EDITOR.LINK.1 · 6 — sign-up on a phone', () => {
  const EN = translations.en as Record<string, string>;
  const ES = translations.es as Record<string, string>;
  for (const w of [390, 360]) {
    test(`6a. the top bar at ${w} wide: wordmark, then the step indicator across the rest, 14 px apart, nothing overflowing`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 740 });
      await installOnboarding(page);
      await page.goto('/onboarding');
      const bar = page.getByTestId('onboarding-topbar');
      await expect(bar).toBeVisible({ timeout: 30_000 });
      const m = await bar.evaluate((el) => {
        const kids = [...el.children] as HTMLElement[];
        const mark = kids[0].getBoundingClientRect();
        const steps = kids[1].querySelectorAll('.flex-col.items-center');
        const first = steps[0].getBoundingClientRect(), last = steps[steps.length - 1].getBoundingClientRect();
        const b = el.getBoundingClientRect();
        return {
          kids: kids.length, markText: kids[0].textContent, padLeft: getComputedStyle(el).paddingLeft, padRight: getComputedStyle(el).paddingRight,
          markLeft: mark.left - b.left, gap: first.left - mark.right, lastRight: last.right, barRight: b.right,
          scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, steps: steps.length,
        };
      });
      expect(m.kids, 'the wordmark and the indicator: no empty spacer').toBe(2);
      expect(m.markText).toBe('TitiLinks');
      expect([m.padLeft, m.padRight]).toEqual(['16px', '16px']);
      expect(m.markLeft).toBe(16);
      expect(m.steps).toBe(5);
      expect(m.gap, 'at least 14 px between the wordmark and step 1').toBeGreaterThanOrEqual(14);
      expect(m.lastRight, 'the last step ends inside the bar\'s padding').toBeLessThanOrEqual(m.barRight - 16 + 0.5);
      expect(m.scrollWidth, 'the bar does not overflow').toBeLessThanOrEqual(m.clientWidth);
    });
  }

  test('6. on a computer step 2 keeps its boxes and labels', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'the lg branch');
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await installOnboarding(page);
    const scope = await toOnboardingStepTwo(page, 'hero', true, EN);
    await expect(scope.getByText(EN['onboardingFlow.displayName'], { exact: true })).toBeVisible();
    await expect(scope.getByText(EN['onboardingFlow.username'], { exact: true })).toBeVisible();
    await expect(scope.getByText('Add your photo', { exact: true })).toBeVisible();
    await expect(scope.getByText(EN['onboardingFlow.heroPhoto'], { exact: true }), 'the hint line stays').toBeVisible();
    const boxed = await scope.getByPlaceholder(EN['onboardingFlow.displayNamePlaceholder']).evaluate((el) => getComputedStyle(el).borderTopWidth);
    expect(boxed, 'the input keeps its box').toBe('1px');
  });

  test('6. on a phone (390x844) step 2 shows the same boxes and labels as on a computer', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await installOnboarding(page);
    const scope = await toOnboardingStepTwo(page, 'hero', false, EN);
    await expect(scope.getByText(EN['onboardingFlow.displayName'], { exact: true })).toBeVisible();
    await expect(scope.getByText(EN['onboardingFlow.username'], { exact: true })).toBeVisible();
    await expect(scope.getByText('Add your photo', { exact: true })).toBeVisible();
    await expect(scope.getByText(EN['onboardingFlow.heroPhoto'], { exact: true }), 'the hint line stays').toBeVisible();
    const boxed = await scope.getByPlaceholder(EN['onboardingFlow.displayNamePlaceholder']).evaluate((el) => getComputedStyle(el).borderTopWidth);
    expect(boxed, 'the input keeps its box').toBe('1px');
    await expect(scope.getByPlaceholder(EN['onboardingFlow.usernamePlaceholder'])).toBeVisible();
  });

  test('6c. the photo string is "Add your photo" / "Agrega tu foto"', async () => {
    expect(EN['onboardingFlow.uploadPhoto']).toBe('Add your photo');
    expect(ES['onboardingFlow.uploadPhoto']).toBe('Agrega tu foto');
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 7c. The automatic letter shadow on a bright patch
// ═════════════════════════════════════════════════════════════════════════════
test.describe('EDITOR.LINK.1 · 7c — the letter shadow on a bright patch', () => {
  // Generated pictures only, in the hero box's own shape at 390x844 (390 x 482, twice the size).
  const FX = { W: 780, H: 964 };
  type Rgb = [number, number, number];
  const DARK: Rgb = [16, 20, 30], YELLOW: Rgb = [255, 232, 40];
  function paint(at: (x: number, y: number) => Rgb): Buffer {
    const png = new PNG({ width: FX.W, height: FX.H });
    for (let y = 0; y < FX.H; y++) for (let x = 0; x < FX.W; x++) {
      const c = at(x, y), i = (y * FX.W + x) * 4;
      png.data[i] = c[0]; png.data[i + 1] = c[1]; png.data[i + 2] = c[2]; png.data[i + 3] = 255;
    }
    return PNG.sync.write(png);
  }
  // Stage 0.3's block: the name's own columns (228..552), rows 0.70–0.90 (672..868).
  const FILES: Record<string, Buffer> = {
    dark: paint(() => DARK),
    stripe: paint((x, y) => (x >= 228 && x < 552 && y >= 672 && y < 868 ? YELLOW : DARK)),
  };
  const HOST = 'fixture.titilinks.test';
  const fx = (name: string) => `https://${HOST}/editor-link-107/${name}.png`;
  /** NAME_SCRIM_SHADOW ('0 1px 2px rgba(0,0,0,0.65), 0 0 14px rgba(0,0,0,0.55)') as the browser reports it. */
  const SCRIM = 'rgba(0, 0, 0, 0.65) 0px 1px 2px, rgba(0, 0, 0, 0.55) 0px 0px 14px';

  async function openFixture(page: Page, photo: string, style: 'hero' | 'full_bleed') {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.route('**/rest/v1/rpc/track_event*', (route) => route.fulfill({ status: 204, body: '' }));
    await page.route((u) => u.hostname === HOST, (route) => {
      const name = new URL(route.request().url()).pathname.split('/').pop()!.replace(/\.png$/, '');
      return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: FILES[name] });
    });
    await pinPublic(page, (row) => {
      const t = JSON.parse(JSON.stringify(row.theme_json && typeof row.theme_json === 'object' ? row.theme_json : {}));
      t.background = { ...(t.background || {}), type: 'solid', solid_color: '#14181f', gradient_css: '', image_url: '' };
      t.header = { ...(t.header || {}), image_url: '' };
      t.typography = { ...(t.typography || {}), text_color: '#ffffff', font: 'playfair' };
      delete t.typography.text_effect;
      t.auto_contrast = false;
      t.pageStyle = style;
      t.pages = { ...(t.pages || {}), page1: { ...(t.pages?.page1 || {}), style } };
      t.heroConfig = { fit: 'fill', posY: 25 };
      if (t.headerConfig && typeof t.headerConfig === 'object') delete t.headerConfig.spacing;
      delete t.look;
      return { ...row, avatar_url: fx(photo), avatar_original_url: null, display_name: 'Stripe Name', theme_json: t };
    });
    await page.goto(`/${TEST_HANDLE}`);
    await expect(publicName(page)).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => page.evaluate((u) => [...document.images].some(
      (i) => (i.currentSrc || i.src) === u && i.complete && i.naturalWidth > 0), fx(photo)), { timeout: 30_000 }).toBe(true);
  }
  const nameLook = (page: Page) => page.evaluate(() => {
    const h1 = document.querySelector('[data-name-scrim] h1') as HTMLElement;
    return { shadow: getComputedStyle(h1).textShadow, scrim: (h1.closest('[data-name-scrim]') as HTMLElement).getAttribute('data-name-scrim') };
  });

  test('a dark photo with a bright block behind the name gets the shadow; a uniformly dark photo gets none', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await openFixture(page, 'stripe', 'hero');
    await expect.poll(async () => (await nameLook(page)).shadow, { timeout: 15_000, message: 'the name over the bright block has NAME_SCRIM_SHADOW' }).toBe(SCRIM);
    expect((await nameLook(page)).scrim).toBe('on');

    await openFixture(page, 'dark', 'hero');
    await page.waitForTimeout(2500); // the sample has long resolved
    expect(await nameLook(page), 'a uniformly dark photo: no shadow').toEqual({ shadow: 'none', scrim: 'off' });
  });

  // Measured, not fixed: is the band the rule reads really the pixels behind a FULL-SCREEN page's name?
  test('measure: where a full-screen page\'s name sits against the rows the rule reads', async ({ page }, info) => {
    test.setTimeout(180_000);
    const out: string[] = [];
    for (const [w, h] of [[390, 844], [430, 932]] as const) {
      await page.setViewportSize({ width: w, height: h });
      await openFixture(page, 'dark', 'full_bleed');
      await page.waitForTimeout(1500);
      const m = await page.evaluate((u) => {
        const h1 = document.querySelector('[data-name-scrim] h1') as HTMLElement;
        const img = [...document.images].find((i) => (i.currentSrc || i.src) === u && i.getClientRects().length > 0) as HTMLImageElement;
        const n = h1.getBoundingClientRect(), r = img.getBoundingClientRect();
        // object-fit: cover — the picture's own rows and columns that land in the element.
        const scale = Math.max(r.width / img.naturalWidth, r.height / img.naturalHeight);
        const shownW = r.width / scale / img.naturalWidth, shownH = r.height / scale / img.naturalHeight;
        const pos = getComputedStyle(img).objectPosition.split(' ').map((p) => parseFloat(p) / 100);
        const y0 = (1 - shownH) * (pos[1] ?? 0.5), x0 = (1 - shownW) * (pos[0] ?? 0.5);
        const row = (y: number) => y0 + ((y - r.top) / r.height) * shownH;
        const col = (x: number) => x0 + ((x - r.left) / r.width) * shownW;
        const r3 = (v: number) => Math.round(v * 1000) / 1000;
        return {
          fit: getComputedStyle(img).objectFit, position: getComputedStyle(img).objectPosition,
          nameRowsOfPicture: [r3(row(n.top)), r3(row(n.bottom))], nameColsOfPicture: [r3(col(n.left)), r3(col(n.right))],
          shownRows: [r3(y0), r3(y0 + shownH)], shownCols: [r3(x0), r3(x0 + shownW)],
          nameTopOnScreen: r3(n.top), screen: [window.innerWidth, window.innerHeight],
        };
      }, fx('dark'));
      const line = `EL1-7c-measure ${info.project.name} full-screen ${w}x${h}: ${JSON.stringify(m)} | the rule reads rows 0.65-1.00 (mean) and 0.70-0.90 (patch), middle columns 0.20-0.80, of the WHOLE picture`;
      console.log(line);
      out.push(line);
      expect(m.nameRowsOfPicture[0]).toBeGreaterThan(0);
    }
    info.annotations.push({ type: '7c-measure', description: out.join(' || ') });
  });
});
