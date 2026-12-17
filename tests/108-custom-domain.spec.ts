// CUSTOM.DOMAIN.1 — a creator's page served on the creator's own domain.
//
// The dev server is opened as http://links.creator.localhost:<port> (Chromium
// resolves *.localhost to loopback and Vite serves it), which the app treats as
// a creator's domain: anything that is not titilinks.com, www.titilinks.com,
// *.vercel.app or loopback (src/lib/domain-rules.ts).
//
//   1. allowed            → "/" is the battery page; canonical and og:url are
//                           this origin's root; the "Made with TitiLinks" badge
//                           points at https://www.titilinks.com.
//   2. plan not allowed   → the tab goes to https://www.titilinks.com/<handle>.
//   3. no row             → the tab goes to https://www.titilinks.com/.
//   4. the lookup fails   → one retry, then NotFound; never a redirect.
//   5. /dashboard there   → ends at "/".
//   6. localhost          → "/" is still the landing page (no domain lookup),
//                           and /<handle> keeps today's canonical.
//   7. localhost, a page with its own domain → that domain is the canonical.
//
// Signed-out visitor contexts. Writes: none. Both domain RPCs are answered on
// the wire in every test (never the real functions), navigations to
// titilinks.com are recorded and aborted, and nothing calls the Vercel API or
// the custom-domain edge function. The page itself is the battery page, read
// from the real pages_public view.
//
// Mobile: the same cases when the engine resolves *.localhost; otherwise each
// creator-host case skips with that reason.
import { test, expect, type Page } from './fixtures';
import { TEST_HANDLE } from './helpers/auth';
import { translations } from '../src/hooks/useLanguage';

const EN = translations.en as Record<string, string>;
const WWW = 'https://www.titilinks.com';
const CREATOR_HOST = 'links.creator.localhost';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
};

test.use({ storageState: { cookies: [], origins: [] } });

/** http://links.creator.localhost:<the dev server's port> */
function creatorOrigin(): string {
  const base = new URL(test.info().project.use.baseURL ?? 'http://localhost:8085');
  return `http://${CREATOR_HOST}${base.port ? `:${base.port}` : ''}`;
}

type Lookup = { status: number; body: unknown };

/** Answer both domain RPCs on the wire; returns how often each was asked. */
async function stubDomainRpcs(page: Page, resolve: Lookup, pageDomain: Lookup = { status: 200, body: null }) {
  const calls = { resolve: 0, pageDomain: 0, hosts: [] as string[] };
  const answer = (which: 'resolve' | 'pageDomain', lookup: Lookup) => async (route: import('./fixtures').Route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    calls[which] += 1;
    if (which === 'resolve') calls.hosts.push((req.postDataJSON() as { p_host?: string } | null)?.p_host ?? '');
    return route.fulfill({ status: lookup.status, contentType: 'application/json', headers: CORS, body: JSON.stringify(lookup.body) });
  };
  await page.route('**/rest/v1/rpc/resolve_custom_domain', answer('resolve', resolve));
  await page.route('**/rest/v1/rpc/page_custom_domain', answer('pageDomain', pageDomain));
  return calls;
}

/** Record every request to titilinks.com and abort it: the tab never leaves the dev server. */
async function trapTitiLinks(page: Page) {
  const seen: { url: string; navigation: boolean }[] = [];
  await page.route(/^https:\/\/(www\.)?titilinks\.com\//, (route) => {
    seen.push({ url: route.request().url(), navigation: route.request().isNavigationRequest() });
    return route.abort('aborted');
  });
  return seen;
}

/** Open a path on the creator host; skips the test when the engine cannot resolve *.localhost. */
async function gotoCreator(page: Page, path = '/') {
  try {
    await page.goto(`${creatorOrigin()}${path}`);
  } catch (e) {
    const msg = e instanceof Error ? e.message.split('\n')[0] : String(e);
    test.skip(test.info().project.name !== 'desktop', `this engine does not resolve ${CREATOR_HOST}: ${msg}`);
    throw e;
  }
}

const head = (page: Page) => page.evaluate(() => ({
  canonicals: [...document.querySelectorAll('link[rel="canonical"]')].map((l) => l.getAttribute('href')),
  ogUrls: [...document.querySelectorAll('meta[property="og:url"]')].map((m) => m.getAttribute('content')),
  title: document.title,
}));

/** The battery page's own <title>, read from the page at its titilinks address on the dev server. */
async function batteryTitle(page: Page): Promise<string> {
  await page.goto(`/${TEST_HANDLE}`);
  await expect.poll(async () => (await head(page)).title, { timeout: 30_000 }).toMatch(/ \| TitiLinks$/);
  return (await head(page)).title;
}

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); });

test.describe('CUSTOM.DOMAIN.1 — on a creator\'s own domain', () => {
  test('1. allowed: "/" is the creator\'s page, canonical on this domain, badge to titilinks.com', async ({ page }) => {
    test.setTimeout(120_000);
    const calls = await stubDomainRpcs(page, { status: 200, body: [{ handle: TEST_HANDLE, allowed: true }] });
    const away = await trapTitiLinks(page);
    // Pin the badge on: the generic "/?ref=badge" link, whatever the battery's own setting.
    await page.route('**/rest/v1/rpc/get_public_page_branding', (route) =>
      route.request().method() === 'OPTIONS'
        ? route.fulfill({ status: 204, headers: CORS })
        : route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify([{ plan: 'free', show_badge: true, referral_code: null }]) }));
    const title = await batteryTitle(page);
    const askedOnOurHost = calls.pageDomain; // batteryTitle() read the page on localhost

    await gotoCreator(page);
    const origin = creatorOrigin();
    await expect.poll(async () => (await head(page)).title, { timeout: 30_000 }).toBe(title);
    await expect(page.getByTestId('hero-sticky').or(page.locator('[data-name-scrim]')).first()).toBeAttached({ timeout: 30_000 });
    expect(new URL(page.url()).pathname, 'the address bar stays at the root').toBe('/');

    const h = await head(page);
    expect(h.canonicals, 'exactly one canonical, this domain\'s root').toEqual([`${origin}/`]);
    expect(h.ogUrls, 'og:url equals the canonical').toEqual([`${origin}/`]);
    expect(calls.hosts, 'the lookup sends the bare hostname').toContain(CREATOR_HOST);
    expect(calls.pageDomain, 'a creator\'s domain never asks page_custom_domain').toBe(askedOnOurHost);

    // The badge is a root-relative link in the shared view; pressing it must leave for titilinks.com.
    const badge = page.locator('a[href*="?ref="]').first();
    await expect(badge).toBeAttached({ timeout: 30_000 });
    expect(await badge.getAttribute('href')).toBe('/?ref=badge');
    await badge.dispatchEvent('pointerdown');
    expect(await badge.getAttribute('href')).toBe(`${WWW}/?ref=badge`);
    expect(away, 'nothing navigated away while the page rendered').toEqual([]);
  });

  test('2. plan not allowed: the tab goes to the page\'s titilinks.com address', async ({ page }) => {
    await stubDomainRpcs(page, { status: 200, body: [{ handle: TEST_HANDLE, allowed: false }] });
    const away = await trapTitiLinks(page);
    await gotoCreator(page);
    await expect.poll(() => away.length, { timeout: 30_000 }).toBeGreaterThan(0);
    expect(away[0]).toEqual({ url: `${WWW}/${TEST_HANDLE}`, navigation: true });
    await expect(page.locator('[data-name-scrim]'), 'the page is never rendered here').toHaveCount(0);
  });

  test('3. no row: the tab goes to titilinks.com', async ({ page }) => {
    await stubDomainRpcs(page, { status: 200, body: [] });
    const away = await trapTitiLinks(page);
    await gotoCreator(page);
    await expect.poll(() => away.length, { timeout: 30_000 }).toBeGreaterThan(0);
    expect(away[0]).toEqual({ url: `${WWW}/`, navigation: true });
  });

  test('4. the lookup fails: one retry, then NotFound, and no redirect', async ({ page }) => {
    const calls = await stubDomainRpcs(page, { status: 500, body: { message: 'boom' } });
    const away = await trapTitiLinks(page);
    await gotoCreator(page);
    await expect(page.getByText(EN['notFound.title'], { exact: true })).toBeVisible({ timeout: 30_000 });
    expect(calls.resolve, 'asked twice: the first try and one retry').toBe(2);
    await page.waitForTimeout(1500);
    expect(calls.resolve, 'and never again').toBe(2);
    expect(away, 'an error is not "no such domain": nothing navigates').toEqual([]);
    expect(new URL(page.url()).host).toBe(new URL(creatorOrigin()).host);
  });

  test('5. /dashboard on a creator\'s domain ends at "/"', async ({ page }) => {
    test.setTimeout(120_000);
    await stubDomainRpcs(page, { status: 200, body: [{ handle: TEST_HANDLE, allowed: true }] });
    const away = await trapTitiLinks(page);
    const title = await batteryTitle(page);
    for (const path of ['/dashboard', '/login', `/${TEST_HANDLE}`, '/dashboard/editor']) {
      await gotoCreator(page, path);
      await expect.poll(() => new URL(page.url()).pathname, { timeout: 30_000 }).toBe('/');
      await expect.poll(async () => (await head(page)).title, { timeout: 30_000 }).toBe(title);
    }
    expect(away).toEqual([]);
  });
});

test.describe('CUSTOM.DOMAIN.1 — on our own host nothing moves', () => {
  test('6. "/" is still the landing page and /<handle> keeps today\'s canonical', async ({ page }) => {
    test.setTimeout(120_000);
    const calls = await stubDomainRpcs(page, { status: 200, body: [{ handle: TEST_HANDLE, allowed: true }] });
    await page.goto('/');
    await expect.poll(async () => (await head(page)).canonicals, { timeout: 30_000 }).toEqual([`${WWW}/`]);
    await expect(page.locator('[data-name-scrim]'), 'no creator page at the root').toHaveCount(0);
    await page.waitForLoadState('networkidle');
    expect(calls.resolve, 'our own host never asks which page lives here').toBe(0);

    await page.goto(`/${TEST_HANDLE}`);
    await expect.poll(async () => (await head(page)).title, { timeout: 30_000 }).toMatch(/ \| TitiLinks$/);
    await expect.poll(async () => (await head(page)).canonicals, { timeout: 30_000 }).toEqual([`${WWW}/${TEST_HANDLE}`]);
    await expect.poll(() => calls.pageDomain, { timeout: 30_000 }).toBeGreaterThan(0);
    await page.waitForTimeout(500);
    const h = await head(page);
    expect(h.canonicals).toEqual([`${WWW}/${TEST_HANDLE}`]);
    expect(h.ogUrls).toEqual([`${WWW}/${TEST_HANDLE}`]);
    expect(calls.resolve).toBe(0);
  });

  test('7. a page with its own domain: that domain is the canonical', async ({ page }) => {
    const calls = await stubDomainRpcs(page, { status: 200, body: [] }, { status: 200, body: 'links.creator.com' });
    await page.goto(`/${TEST_HANDLE}`);
    await expect.poll(async () => (await head(page)).canonicals, { timeout: 30_000 }).toEqual(['https://links.creator.com/']);
    expect((await head(page)).ogUrls).toEqual(['https://links.creator.com/']);
    expect(new URL(page.url()).pathname, 'the visitor stays on the titilinks address').toBe(`/${TEST_HANDLE}`);
    expect(calls.resolve).toBe(0);
  });

  test('7b. page_custom_domain failing keeps today\'s canonical', async ({ page }) => {
    const calls = await stubDomainRpcs(page, { status: 200, body: [] }, { status: 500, body: { message: 'boom' } });
    await page.goto(`/${TEST_HANDLE}`);
    await expect.poll(async () => (await head(page)).canonicals, { timeout: 30_000 }).toEqual([`${WWW}/${TEST_HANDLE}`]);
    await expect.poll(() => calls.pageDomain, { timeout: 30_000 }).toBeGreaterThan(0);
    await page.waitForTimeout(500);
    expect((await head(page)).canonicals).toEqual([`${WWW}/${TEST_HANDLE}`]);
  });
});
