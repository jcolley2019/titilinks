// LOCALE.1 — a page's region (theme_json.region): the Settings card, the
// defaults given once, prices typed and shown the currency's way, the 12- or
// 24-hour clock, the language of the public page's own words, the menu's
// language line, plan prices in "US$", and WhatsApp numbers at both doors.
// EN and ES, at 360 and 390.
//
// The harness is the one specs 114 to 119 use (tests/helpers/look-harness.ts):
// the battery's own page with its theme, blocks and items answered on the wire,
// every write captured or refused. The browser is in Bogotá. This is the one
// spec that lets the app give a page its default region (fixtures.ts refuses
// that write everywhere else). The pure rules: scripts/region.test.mjs.

import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from './fixtures';
import { FIXTURE, PHOTO, STORED_HEADER, WHO, clone, lookHarness, openBlockEditor, panel, panelSettled, sized, uuid, type FixtureBlock, type LookPin, type Row, type World } from './helpers/look-harness';

test.describe.configure({ timeout: 180_000 });
test.use({ timezoneId: 'America/Bogota' });

type Lang = 'en' | 'es';
const LANGS: Lang[] = ['en', 'es'];
const WIDTHS = [360, 390] as const;
interface Pin extends LookPin { region?: Row | null; options?: Row; hours?: boolean }

const asset = (name: string) => fs.readFileSync(path.resolve(process.cwd(), 'src/assets', name));
/** A no-break space (inside "p. m." and "$ 25.000") reads as a space here. */
const plain = (text: string | null) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ').trim();
const COP = { pageLanguage: 'visitor', currency: 'COP', clock: '12', country: 'CO' };
const HOURS = { tz: 'America/Bogota', days: [...Array(6).fill(['07:00', '20:00']), null] };
/** Saturday 28 February 2026, noon in Bogotá: open until 20:00. */
const SATURDAY_NOON = new Date('2026-02-28T17:00:00Z');

function savedTheme(raw: unknown, pin: Pin) {
  const t = clone(raw && typeof raw === 'object' ? raw : {}) as Row;
  t.background = { type: 'solid', solid_color: '#0e0c09', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null };
  t.buttons = { shape: 'rounded', fill_color: '#C9A55C', text_color: '#0e0c09', border_enabled: true, border_color: '#C9A55C', shadow_enabled: true, density: 'normal' };
  t.typography = { font: 'inter', text_color: '#ffffff' };
  t.pageStyle = 'hero';
  t.pages = { enabled: false, page1: { style: 'hero', label: 'First' } };
  t.headerConfig = { ...STORED_HEADER };
  t.header = { ...(t.header || {}), image_url: PHOTO };
  for (const key of ['headerCardOrder', 'look', 'businessHours', 'region']) delete t[key];
  if (pin.hours) t.businessHours = clone(HOURS);
  if (pin.options) t.look = { v: 1, options: pin.options };
  if (pin.region) t.region = pin.region;
  return t;
}
const { openPublic, openCanvas } = lookHarness<Pin>({
  savedTheme,
  photo: () => asset('demo-media.webp'),
  file: (url) => (/\/img\/[\w-]+\.webp$/.test(url) ? asset(url.split('/img/')[1]) : null),
});
test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); Object.assign(WHO, { name: 'Your Name', handle: 'username' }); });

const allowDefaults = (page: Page) => page.addInitScript(() => { (window as unknown as { __regionDefaults: boolean }).__regionDefaults = true; });

/** A signed-in screen that is not the editor: the page's theme answered here, its writes captured and applied. */
async function openApp(page: Page, url: string, pin: { lang: Lang; region?: Row | null; plan?: 'pro' | 'free' }) {
  const app = { sent: [] as Row[], raw: null as Row | null, theme: null as Row | null, fail: false };
  await page.addInitScript((l) => { if (!sessionStorage.getItem('booted')) { localStorage.setItem('titilinks-language', l); sessionStorage.setItem('booted', '1'); } }, pin.lang);
  await page.route('**/rest/v1/rpc/set_my_language*', (route) => route.fulfill({ status: 204, body: '' }));
  await page.route('**/functions/v1/create-checkout-session*', (route) => route.abort('blockedbyclient'));
  if (pin.plan) await page.route('**/rest/v1/profiles*', (route) => (route.request().method() === 'GET' && /select=plan(\b|&|$)/.test(route.request().url())
    ? route.fulfill({ json: { plan: pin.plan, show_badge: true, referral_code: null } }) : route.fallback()));
  await page.route((u) => u.pathname === '/rest/v1/pages', async (route) => {
    const req = route.request();
    if (req.method() !== 'GET') {
      if (app.fail) return route.fulfill({ status: 500, json: { message: 'refused' } });
      const body = req.postDataJSON();
      const first = new URL(req.url()).searchParams.get('theme_json->region') === 'is.null';
      if (first && app.theme?.region) return route.fulfill({ json: [] });
      app.sent.push({ first, body });
      app.theme = body.theme_json;
      return first ? route.fulfill({ json: [{ theme_json: app.theme }] }) : route.fulfill({ status: 204, body: '' });
    }
    const res = await route.fetch();
    const body = await res.json();
    const one = (row: Row) => {
      if (!row || !('theme_json' in row)) return row;
      if (!app.theme) { app.theme = savedTheme(row.theme_json, { blocks: [], region: pin.region }); app.raw = clone(app.theme); }
      return { ...row, theme_json: app.theme };
    };
    return route.fulfill({ response: res, body: JSON.stringify(Array.isArray(body) ? body.map(one) : one(body)) });
  });
  await page.goto(url);
  return app;
}
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const writes = (world: World, table: string) => world.sent.filter((s) => s.table === table && s.method === 'PATCH');

// ── 1. The Region card ──────────────────────────────────────────────────────
const CARD = {
  en: { title: 'Region', desc: 'Language, currency and clock for your page', labels: ['Page language', 'Currency', 'Clock'], descs: ['What your visitors see', 'For your prices', '8:00 pm or 20:00'],
    note: 'Set for you from your location: Colombia. You can change it any time.', start: 'English', languages: ['Español', 'English', 'Match the visitor'], cop: ['COP · Peso', 'COP · Colombian peso'], usd: ['USD · Dollar', 'USD · US dollar'] },
  es: { title: 'Región', desc: 'Idioma, moneda y hora de tu página', labels: ['Idioma de tu página', 'Moneda', 'Formato de hora'], descs: ['Lo que ven tus visitantes', 'Para tus precios', '8:00 p. m. o 20:00'],
    note: 'Lo elegimos por ti según tu ubicación: Colombia. Puedes cambiarlo cuando quieras.', start: 'Español', languages: ['Español', 'English', 'Según el visitante'], cop: ['COP · Peso', 'COP · Peso colombiano'], usd: ['USD · Dólar', 'USD · Dólar estadounidense'] },
} as const;
const CODES = ['COP', 'USD', 'VES', 'MXN', 'ARS', 'CLP', 'PEN', 'BRL', 'UYU', 'BOB', 'PYG', 'DOP', 'GTQ', 'CRC', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY'];
for (const lang of LANGS) {
  for (const width of WIDTHS) {
    test(`${lang} ${width}: Settings has the Region card under Language, filled in from Bogotá; each control saves at once and only its own choice`, async ({ page }) => {
      const L = CARD[lang];
      await sized(page, width);
      await allowDefaults(page);
      const app = await openApp(page, '/dashboard/settings', { lang });
      const card = page.getByTestId('settings-region');
      await expect(card.getByTestId('region-language')).toBeEnabled({ timeout: 30_000 });
      // The page had none: given once, every other key kept.
      expect(app.sent.map((s) => s.first)).toEqual([true]);
      expect(app.sent[0].body.theme_json).toEqual({ ...app.raw, region: { pageLanguage: lang, currency: 'COP', clock: '12', country: 'CO' } });
      expect(await card.locator('h3').textContent()).toBe(L.title);
      await expect(card.getByText(L.desc, { exact: true })).toBeVisible();
      expect(await card.locator('label').allTextContents()).toEqual([...L.labels]);
      for (const words of L.descs) await expect(card.getByText(words, { exact: true })).toBeVisible();
      await expect(card.getByTestId('region-note')).toHaveText(L.note);
      await expect(card.getByTestId('region-language')).toHaveText(L.start);
      await expect(card.getByTestId('region-currency')).toHaveText(L.cop[0]);
      await expect(card.getByTestId('region-clock-12')).toHaveAttribute('aria-checked', 'true');
      // Directly under the Language card.
      const order = await page.locator('h3').allTextContents();
      expect(order.indexOf(L.title) - order.findIndex((h) => /^(Language|Idioma)/.test(h.trim()))).toBe(1);
      const fits = () => card.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return [...el.querySelectorAll<HTMLElement>('button, button span, label, p')].filter((n) => {
          const r = n.getBoundingClientRect();
          return r.right > box.right + 0.5 || n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 2;
        }).map((n) => n.textContent);
      });
      expect(await fits(), 'nothing is cut').toEqual([]);
      expect(await overflow(page)).toBeLessThanOrEqual(0);

      const last = () => app.sent[app.sent.length - 1].body.theme_json;
      await card.getByTestId('region-language').click();
      expect(await page.getByRole('option').allTextContents()).toEqual([...L.languages]);
      await page.getByRole('option', { name: L.languages[2] }).click();
      await expect.poll(() => app.sent.length).toBe(2);
      expect(last()).toEqual({ ...app.raw, region: { pageLanguage: 'visitor', currency: 'COP', clock: '12', country: 'CO' } });
      await expect(card.getByTestId('region-language')).toHaveText(L.languages[2]);
      expect(await fits(), 'the longest choice is whole when closed').toEqual([]);

      await card.getByTestId('region-currency').click();
      const list = await page.getByRole('option').allTextContents();
      expect(list.map((o) => o.split(' · ')[0])).toEqual(CODES);
      expect([list[0], list[1]]).toEqual([L.cop[1], L.usd[1]]);
      await page.getByRole('option', { name: L.usd[1] }).click();
      await expect.poll(() => app.sent.length).toBe(3);
      expect(last().region).toEqual({ pageLanguage: 'visitor', currency: 'USD', clock: '12', country: 'CO' });
      await expect(card.getByTestId('region-currency')).toHaveText(L.usd[0]);

      await card.getByTestId('region-clock-24').click();
      await expect.poll(() => app.sent.length).toBe(4);
      expect(last()).toEqual({ ...app.raw, region: { pageLanguage: 'visitor', currency: 'USD', clock: '24', country: 'CO' } });
      await expect(card.getByTestId('region-clock-24')).toHaveAttribute('aria-checked', 'true');

      // A save that fails puts the choice back and says so.
      app.fail = true;
      await card.getByTestId('region-clock-12').click();
      await expect(page.getByText(lang === 'es' ? 'No se pudo guardar. Inténtalo de nuevo.' : 'Could not save. Try again.', { exact: true }).first()).toBeVisible();
      await expect(card.getByTestId('region-clock-24')).toHaveAttribute('aria-checked', 'true');
      expect(app.sent.length).toBe(4);
    });
  }
}

test('the defaults are written once: by the dashboard or the editor, whichever opens first, and never again; refused, the page works as before', async ({ page }) => {
  await sized(page, 390);
  await allowDefaults(page);
  const app = await openApp(page, '/dashboard', { lang: 'es' });
  await expect.poll(() => app.sent.length, { timeout: 30_000 }).toBe(1);
  expect(app.sent[0].body.theme_json).toEqual({ ...app.raw, region: { pageLanguage: 'es', currency: 'COP', clock: '12', country: 'CO' } });
  for (const url of ['/dashboard', '/dashboard/settings']) {
    await page.goto(url);
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
  }
  await expect(page.getByTestId('region-currency')).toHaveText('COP · Peso');
  expect(app.sent.length).toBe(1);

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  let canvas = await openCanvas(page, { blocks: [{ type: 'text', title: { heading: 'One', body: '' } }], lang: 'es' });
  expect(writes(canvas, 'pages').map((w) => w.body)).toEqual([{ theme_json: { ...canvas.raw(), region: { pageLanguage: 'es', currency: 'COP', clock: '12', country: 'CO' } } }]);
  canvas = await openCanvas(page, { blocks: [{ type: 'text', title: { heading: 'One', body: '' } }], lang: 'es', region: { ...COP, currency: 'MXN' } });
  expect(canvas.sent, 'a page that has one is left alone').toEqual([]);
  // The write refused (as every other spec has it): the editor opens all the same.
  await page.addInitScript(() => { (window as unknown as { __regionDefaults: boolean }).__regionDefaults = false; });
  canvas = await openCanvas(page, { blocks: [{ type: 'text', title: { heading: 'One', body: '' } }], lang: 'es' });
  expect(canvas.sent).toEqual([]);
  await expect(page.getByText('One').filter({ visible: true }).first()).toBeVisible();
});

// ── 2. Prices ───────────────────────────────────────────────────────────────
const img = (name: string) => `${FIXTURE}/img/${name}.webp`;
const shop = (items: Row[]): FixtureBlock => ({ type: 'product_cards', title: { layout: 'grid', autoScroll: false }, items: items.map((item, i) => ({ url: `${FIXTURE}/p${i}`, image_url: img(['demo-business-p1', 'demo-business-p2', 'demo-photo-4'][i]), ...item })) });
const menu = (items: Row[]): FixtureBlock => ({ type: 'links', title: { display: 'menu' }, items: items.map((item, i) => ({ url: `${FIXTURE}/m${i}`, size: 'medium', ...item })) });
/** Every price drawn on the page: a word that is only a currency sign and a number. */
const pricesOn = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('section *')]
  .filter((n) => !n.children.length && n.getBoundingClientRect().width > 0 && !n.closest('.fixed.top-16') && /^\$\s?[\d.,]+$/.test((n.textContent ?? '').trim())).map((n) => n.textContent)).then((all) => all.map(plain));
const saveButton = (page: Page, lang: Lang) => panel(page).getByRole('button', { name: lang === 'es' ? 'Guardar' : 'Save', exact: true });

for (const lang of LANGS) {
  test(`${lang}: a peso page: "25.000" typed for a product is saved as 25000 COP and shown "$ 25.000" in the box, on the card and to visitors; a saved dollar price stays dollars; the box fits at 360 and 390`, async ({ page }) => {
    await sized(page, 360);
    const canvas = await openCanvas(page, { blocks: [shop([{ label: 'First Product', price: 24, currency: 'USD' }, { label: 'Second Product' }])], lang, region: COP });
    await openBlockEditor(page, lang === 'es' ? 'Productos' : 'Products');
    const p = panel(page);
    await p.getByText('First Product').click();
    await expect(p.getByTestId('product-price')).toHaveValue('$24.00');
    await expect(p.getByTestId('product-currency')).toHaveText('USD');
    await p.getByText('Second Product').click();
    const price = p.getByTestId('product-price');
    await expect(p.getByTestId('product-currency')).toHaveText('COP');
    await expect(price).toHaveAttribute('placeholder', '25.000');
    await price.fill('25.000');
    await price.blur();
    expect(plain(await price.inputValue())).toBe('$ 25.000');
    await p.getByTestId('product-compare').fill('1,250,000');
    await p.getByTestId('product-compare').blur();
    expect(plain(await p.getByTestId('product-compare').inputValue())).toBe('$ 1.250.000');
    // Being edited again it is the number alone.
    await price.focus();
    await expect(price).toHaveValue('25000');
    await price.blur();
    for (const width of WIDTHS) {
      await sized(page, width);
      expect(await price.evaluate((el: HTMLInputElement) => el.scrollWidth <= el.clientWidth + 1), `the price is whole at ${width}`).toBe(true);
      expect(await p.evaluate((el) => [...el.querySelectorAll('input, button')].some((n) => n.getBoundingClientRect().width > 0 && n.getBoundingClientRect().right > el.getBoundingClientRect().right + 0.5))).toBe(false);
    }
    // The currency list is the Region card's.
    await p.getByTestId('product-currency').click();
    expect((await page.getByRole('option').allTextContents()).map((o) => o.split(' · ')[0])).toEqual(CODES);
    await page.keyboard.press('Escape');
    await saveButton(page, lang).click();
    await expect.poll(() => writes(canvas, 'block_items').length).toBe(2);
    const saved = (n: number) => writes(canvas, 'block_items').find((w) => w.id === uuid(n))!.body;
    expect([saved(101).price, saved(101).currency]).toEqual([24, 'USD']);
    expect([saved(102).price, saved(102).compare_at_price, saved(102).currency]).toEqual([25000, 1250000, 'COP']);

    await openPublic(page, { blocks: [shop([{ label: 'First Product', price: 24, currency: 'USD' }, { label: 'Second Product', price: 25000, currency: 'COP' }])], lang, region: COP });
    expect(await pricesOn(page)).toEqual(['$24.00', '$ 25.000']);
  });

  test(`${lang}: a peso menu: "25.000" typed for a line is saved as 25000 COP and drawn "$ 25.000"; a dollar line keeps its dollars`, async ({ page }) => {
    await sized(page, 390);
    const canvas = await openCanvas(page, { blocks: [menu([{ label: 'First Link' }, { label: 'Second Link', price: 5.5, currency: 'USD' }])], lang, region: COP });
    const open = async (name: string) => {
      const line = page.locator('.menu-line').filter({ visible: true }).filter({ hasText: name }).first();
      await line.scrollIntoViewIfNeeded();
      await line.click();
      await expect(panel(page).getByTestId('link-detail-save')).toBeVisible({ timeout: 15_000 });
      await panelSettled(page);
    };
    await open('First Link');
    const box = panel(page).getByTestId('link-price');
    await expect(box).toHaveAttribute('placeholder', '25.000');
    await box.fill('25.000');
    await box.blur();
    expect(plain(await box.inputValue())).toBe('$ 25.000');
    await panel(page).getByTestId('link-detail-save').click();
    await expect.poll(() => writes(canvas, 'block_items').length).toBe(1);
    expect([writes(canvas, 'block_items')[0].body.price, writes(canvas, 'block_items')[0].body.currency]).toEqual([25000, 'COP']);
    await expect.poll(async () => [...new Set((await page.locator('.menu-line [data-link-price]').filter({ visible: true }).allTextContents()).map(plain))]).toEqual(['$ 25.000', '$5.50']);
  });
}

test('a dollar page is what it was, with a region or without one', async ({ page }) => {
  await sized(page, 390);
  for (const region of [null, { pageLanguage: 'visitor', currency: 'USD', clock: '12', country: 'US' }]) for (const lang of LANGS) {
    await openPublic(page, { blocks: [shop([{ label: 'A', price: 1250.5, currency: 'USD' }, { label: 'B', price: 24 }]), menu([{ label: 'C', price: 12, currency: 'USD' }, { label: 'D', price: 5.5, currency: 'USD' }])], lang, region });
    expect(await pricesOn(page)).toEqual(['$1,250.50', '$24.00', '$12', '$5.50']);
  }
});

// ── 3. The clock ────────────────────────────────────────────────────────────
const EVENT: FixtureBlock = { type: 'events', items: [{ label: 'Evening', url: null, subtitle: 'Place', starts_at: '2026-04-10T20:00:00+00:00' }] };
const HOURS_BOX: FixtureBlock = { type: 'text', title: { heading: 'Mi horario', body: '', display: 'hours' } };
const TIMES = {
  en: { 12: ['7:00 am – 8:00 pm', 'Open now · closes 8:00 pm', '8:00 PM'], 24: ['7:00 – 20:00', 'Open now · closes 20:00', '20:00'] },
  es: { 12: ['7:00 a. m. a 8:00 p. m.', 'Abierto ahora · cierra 8:00 p. m.', '8:00 p. m.'], 24: ['7:00 a 20:00', 'Abierto ahora · cierra 20:00', '20:00'] },
} as const;
for (const lang of LANGS) {
  test(`${lang}: 12- and 24-hour: the hours list, the "open now" tag, an event and the Hours editor follow the page; a page with no region is 12-hour`, async ({ page }) => {
    for (const [region, clock, width] of [[null, 12, 360], [COP, 12, 390], [{ ...COP, clock: '24' }, 24, 360]] as const) {
      await sized(page, width);
      const [list, tag, event] = TIMES[lang][clock];
      const pin: Pin = { blocks: [HOURS_BOX, EVENT], lang, region, hours: true, options: { statusPill: 'openNow' }, now: SATURDAY_NOON };
      await openPublic(page, pin);
      const at = `${clock} at ${width}`;
      expect(plain(await page.locator('[data-hours-list]').textContent()), at).toContain(list);
      expect(plain(await page.locator('[data-status-tag]').first().innerText()).replace(/\s*·\s*/, ' · ').replace(/\s+/g, ' '), at).toBe(tag);
      expect(plain(await page.getByTestId('events-block').innerText()), at).toMatch(new RegExp(`(^|\\s)${event.replace(/\./g, '\\.')}(\\s|$)`));
      expect(await overflow(page), at).toBeLessThanOrEqual(0);
    }
    await sized(page, 360);
    await openCanvas(page, { blocks: [HOURS_BOX], lang, region: { ...COP, clock: '24' }, hours: true, now: SATURDAY_NOON });
    await openBlockEditor(page, lang === 'es' ? 'Texto' : 'Text');
    const chosen = () => panel(page).getByTestId('hours-row-0').locator('select').evaluateAll((els) => els.map((s) => (s as HTMLSelectElement).selectedOptions[0].textContent));
    expect(await chosen()).toEqual(['7:00', '20:00']);
  });
}

// ── 4. The page's language ──────────────────────────────────────────────────
test('the public page speaks its own language: es and en to every visitor, "visitor" and no region each visitor\'s; what the creator wrote and the visitor\'s own setting never change', async ({ page }) => {
  await sized(page, 390);
  const cases = [['es', 'es', 'es'], ['en', 'en', 'en'], ['visitor', 'en', 'es'], [null, 'en', 'es']] as const;
  for (const [pageLanguage, forEn, forEs] of cases) for (const visitor of LANGS) {
    await openPublic(page, { blocks: [HOURS_BOX], lang: visitor, region: pageLanguage && { ...COP, pageLanguage }, hours: true, now: SATURDAY_NOON });
    const shown = visitor === 'en' ? forEn : forEs;
    const at = `page ${pageLanguage}, ${visitor} visitor`;
    const text = plain(await page.locator('[data-hours-list]').textContent());
    expect(text, at).toContain(shown === 'es' ? 'Hoy' : 'Today');
    expect(text, at).not.toContain(shown === 'es' ? 'Today' : 'Hoy');
    await expect(page.getByText('Mi horario', { exact: true })).toBeVisible();
    await expect(page.locator('html'), at).toHaveAttribute('lang', shown);
    expect(await page.evaluate(() => localStorage.getItem('titilinks-language')), at).toBe(visitor);
  }
});

for (const width of WIDTHS) {
  test(`${width}: the signed-in menu has one line that switches the language, and /login has the language pill`, async ({ page }) => {
    await sized(page, width);
    await openApp(page, '/dashboard/settings', { lang: 'es', region: COP });
    await page.locator('header button').last().click();
    const line = page.getByTestId('menu-language');
    await expect(line).toHaveText('English');
    await line.click();
    await expect(line).toHaveText('Español');
    await expect(page.locator('aside').filter({ visible: true }).getByRole('link', { name: 'Settings' })).toBeVisible();
    await line.click();
    await expect(line).toHaveText('English');
    await expect(page.locator('aside').filter({ visible: true }).getByRole('link', { name: 'Ajustes' }).or(page.locator('aside').filter({ visible: true }).getByRole('link', { name: 'Configuración' }))).toBeVisible();
    // Signed out, on /login.
    await page.addInitScript(() => { for (const key of Object.keys(localStorage)) if (/^sb-.*-auth-token/.test(key)) localStorage.removeItem(key); });
    await page.goto('/login');
    const pill = page.getByRole('button', { name: 'ES', exact: true });
    await expect(pill).toBeVisible();
    await pill.click();
    await expect(page.getByRole('button', { name: 'EN', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
}

// LOCALE.1a: the desktop sidebar has the same line, last in its list.
test('1440: the desktop sidebar has the same language line, last in its list, with the menu\'s icon and words', async ({ page }) => {
  await sized(page, 1440);
  await openApp(page, '/dashboard/settings', { lang: 'es', region: COP });
  const side = page.locator('aside').filter({ visible: true });
  const line = side.getByTestId('sidebar-language');
  await expect(line).toHaveText('English');
  await expect(line).toHaveAttribute('lang', 'en');
  await expect(side.getByTestId('menu-language')).toHaveCount(0);
  // Last in the list, drawn as the links above it are: the same left edge, width and height, a 20px icon before the words.
  const shape = await side.locator('nav').evaluate((nav) => {
    const rows = [...nav.children] as HTMLElement[];
    const box = (n: Element) => { const r = n.getBoundingClientRect(); return { x: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) }; };
    const last = rows[rows.length - 1];
    const icon = last.querySelector('svg')!;
    return { last: last.getAttribute('data-testid'), links: rows.slice(0, -1).every((n) => n.tagName === 'A'), row: box(last), above: box(rows[rows.length - 2]), gap: Math.round(last.getBoundingClientRect().top - rows[rows.length - 2].getBoundingClientRect().bottom),
      icon: [icon.classList.contains('lucide-globe'), Math.round(icon.getBoundingClientRect().width), icon.nextElementSibling?.tagName] };
  });
  expect(shape.last).toBe('sidebar-language');
  expect(shape.links).toBe(true);
  expect(shape.row).toEqual(shape.above);
  expect(shape.gap).toBe(4);
  expect(shape.icon).toEqual([true, 20, 'SPAN']);
  await line.click();
  await expect(line).toHaveText('Español');
  await expect(line).toHaveAttribute('lang', 'es');
  await expect(side.getByRole('link', { name: 'Settings' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await line.click();
  await expect(line).toHaveText('English');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

// ── 5. Plan prices ──────────────────────────────────────────────────────────
test('plan prices say US dollars in both languages: the landing page and Upgrade', async ({ page }) => {
  await sized(page, 360);
  await openApp(page, '/', { lang: 'en', region: COP, plan: 'free' });
  for (const lang of LANGS) {
    await page.goto(lang === 'es' ? '/es' : '/');
    const pricing = page.locator('#pricing');
    await pricing.scrollIntoViewIfNeeded();
    for (const words of ['US$0', 'US$7', lang === 'es' ? 'luego US$15/mes' : 'then US$15/mo']) await expect(pricing.getByText(words, { exact: true }).first()).toBeVisible();
    expect(await pricing.innerText()).not.toMatch(/(^|[^S])\$\d/);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.goto('/dashboard/upgrade');
    await expect(page.getByTestId('upgrade-price')).toHaveText('US$7', { timeout: 30_000 });
    await expect(page.getByTestId('upgrade-anchor')).toHaveText(lang === 'es' ? 'luego US$15/mes' : 'then US$15/mo');
    expect(await page.getByTestId('upgrade-page').innerText()).not.toMatch(/(^|[^S])\$\d/);
  }
});

// ── 6. WhatsApp numbers ─────────────────────────────────────────────────────
for (const width of WIDTHS) {
  test(`${width}: the WhatsApp builder starts on the page's country, drops the leading 0, and reads a pasted country code once; the social icon reads numbers the same way`, async ({ page }) => {
    await sized(page, width);
    const lang: Lang = width === 360 ? 'es' : 'en';
    const canvas = await openCanvas(page, { blocks: [menu([{ label: 'Chat', url: 'https://wa.me/' }]), { type: 'social_links', items: [{ label: 'WhatsApp', url: '' }] }], lang, region: { ...COP, currency: 'USD', country: 'VE' } });
    await page.locator('.menu-line').filter({ visible: true }).filter({ hasText: 'Chat' }).first().click();
    await panelSettled(page);
    const p = panel(page);
    // A wa.me address turns the link box into the builder.
    await p.getByPlaceholder('https://...').fill('https://wa.me/');
    const number = p.locator('input[inputmode="numeric"]').first();
    const country = p.getByRole('combobox').filter({ hasText: /\+\d/ }).first();
    await expect(country).toContainText('+58');
    await expect(number).toHaveAttribute('placeholder', '414 123 4567');
    await number.fill('0414 123 4567');
    await number.blur();
    await expect(number).toHaveValue('4141234567');
    // Pasted with a code: the country it names, and the number once.
    const paste = async (text: string) => {
      await number.fill('');
      await number.evaluate((el, t) => {
        const data = new DataTransfer();
        data.setData('text', t); data.setData('text/plain', t);
        const e = new Event('paste', { bubbles: true, cancelable: true });
        Object.defineProperty(e, 'clipboardData', { value: data });
        el.dispatchEvent(e);
      }, text);
    };
    await paste('+58 0414 123 4567');
    await expect(number).toHaveValue('4141234567');
    await expect(country).toContainText('+58');
    for (const [text, code, value] of [['+57 300 123 4567', '+57', '3001234567'], ['+1 809 234 5678', '+1', '8092345678'], ['+505 8123 4567', '+505', '81234567']]) {
      await paste(text);
      await expect(country).toContainText(code);
      await expect(number).toHaveValue(value);
    }
    await country.click();
    const names = (await page.getByRole('option').allTextContents()).join('\n');
    for (const name of lang === 'es' ? ['República Dominicana', 'Puerto Rico', 'Cuba', 'Nicaragua'] : ['Dominican Republic', 'Puerto Rico', 'Cuba', 'Nicaragua']) expect(names).toContain(name);
    await page.getByRole('option', { name: 'Venezuela' }).click();
    await number.fill('0414 123 4567');
    await p.getByTestId('link-detail-save').click();
    await expect.poll(() => writes(canvas, 'block_items').length).toBe(1);
    expect(writes(canvas, 'block_items')[0].body.url).toBe('https://wa.me/584141234567');
    if (await p.count()) await p.locator(':scope > div').first().getByRole('button').last().click().catch(() => {});
    await expect(p).toHaveCount(0);

    await page.getByRole('button', { name: /^WhatsApp — / }).filter({ visible: true }).first().click();
    await panelSettled(page);
    const row = p.getByTestId('social-row').first();
    await row.getByText('WhatsApp', { exact: true }).click();
    const url = row.getByPlaceholder('https://...');
    for (const [typed, link] of [['0414 123 4567', 'https://wa.me/584141234567'], ['+57 300 123 4567', 'https://wa.me/573001234567']]) {
      await url.fill(typed);
      await expect(url).toHaveValue(link, { timeout: 5000 });
    }
  });
}
