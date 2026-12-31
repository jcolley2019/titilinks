// TICKET.LOOK.1 — the Ticket premium style ('pase'): the name and handle on the
// photo, outlined icons at the left, the links as a stack of coloured passes,
// the dates as ticket stubs; the Events editor's third style; a Free owner's
// visitors. EN and ES, at 360, 390 and 1440. TICKET.LOOK.1a: the shade behind the
// name, and what reads on it, on all four examples at 360, 390 and 430.
//
// The harness is the one spec 114 and 115 use (tests/helpers/look-harness.ts):
// the battery's own page with its theme, blocks and items answered on the wire,
// and every write to the backend refused. "Your Name" / "@username" throughout.
//   TICKET_NUMBERS=1 prints what each page measured.

import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { test, expect, type Page } from './fixtures';
import { FIXTURE, MUTATING, PHOTO, STORED_HEADER, WHO, clone, contrastOf, lookHarness, openBlockEditor, panel, panelSettled, ratio, settled, sized, toast, type FixtureBlock, type Row, type World } from './helpers/look-harness';
import { buildPremiumThemeJson, premiumExampleById, premiumThemeById } from '../src/lib/premium-themes';

// Each test walks several widths, pages or examples: the mobile project paints slowly under load.
test.describe.configure({ timeout: 180_000 });

type SetId = 'coach' | 'musician' | 'shop' | 'creator';
interface Pin {
  blocks: FixtureBlock[];
  /** The owner's plan, as the editor and the public page read it. */
  plan?: 'pro' | 'free';
  lang?: 'en' | 'es';
  /** The page's photo: the example's own unless one is named. */
  photo?: keyof typeof PHOTOS;
  /** Which of the theme's four examples the page was applied in. */
  set?: SetId;
  /** 'theme': saved by Apply (the default). 'plain': a hero page with no theme. */
  page?: 'theme' | 'plain';
  /** Look options a page with no theme picked for itself. */
  options?: Row;
  /** A theme served exactly as given (what a save sent). */
  theme?: Row;
}

const asset = (name: string) => fs.readFileSync(path.resolve(process.cwd(), 'src/assets', name));
const PHOTOS = {
  coach: asset('demo-athlete.webp'), musician: asset('demo-musician.webp'), shop: asset('demo-business.webp'), creator: asset('demo-creator.webp'),
  // A pale photo: the hardest one for a light name over it.
  light: asset('demo-photo-1.webp'),
  // The photo of the approved first-screen picture.
  media: asset('demo-media.webp'),
  // A white wall: the photo that makes today's page put its dark legibility shadow on the name and handle.
  white: (() => { const png = new PNG({ width: 800, height: 1200 }); png.data.fill(250); return PNG.sync.write(png); })(),
};
const TICKET = premiumThemeById('pase')!;

// The four examples, written out: page, text, accent, and the four stack colours.
const SETS = {
  coach: { bg: '#000000', text: '#FFFFFF', accent: '#D8FF3D', stack: ['#2459F5', '#FF5A3C', '#F2F2F4', '#1C1C1E'] },
  musician: { bg: '#000000', text: '#FFFFFF', accent: '#FFD60A', stack: ['#FF4B33', '#F2F2F4', '#7A5CFF', '#1C1C1E'] },
  shop: { bg: '#F4F1EA', text: '#0A0A0A', accent: '#17362B', stack: ['#E9B44C', '#C8553D', '#FFFFFF', '#0A0A0A'] },
  creator: { bg: '#000000', text: '#FFFFFF', accent: '#FFC9DC', stack: ['#F2F2F4', '#FF7A59', '#5B8DEF', '#1C1C1E'] },
} as const;
const SET_IDS = Object.keys(SETS) as SetId[];
const rgb = (hex: string, alpha?: number) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return alpha === undefined ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/** The page: dark with gold buttons and a short line of its own, then what the pin asks for. */
function savedTheme(raw: unknown, pin: Pin) {
  if (pin.theme) return clone(pin.theme);
  const t = clone(raw && typeof raw === 'object' ? raw : {}) as Row;
  t.background = { type: 'solid', solid_color: '#0e0c09', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null };
  t.buttons = { shape: 'rounded', fill_color: '#C9A55C', text_color: '#0e0c09', border_enabled: true, border_color: '#C9A55C', shadow_enabled: true, density: 'normal' };
  t.typography = { font: 'inter', text_color: '#ffffff' };
  t.auto_contrast = true;
  t.pageStyle = 'hero';
  t.pages = { enabled: false, page1: { style: 'hero', label: 'First' } };
  t.heroConfig = { fit: 'fill', posY: 25 };
  t.headerConfig = { ...STORED_HEADER };
  delete t.headerCardOrder;
  t.look = { v: 1, options: { roleText: 'Your City', roleLine: 'above' } };
  t.header = { ...(t.header || {}), image_url: PHOTO };
  if ((pin.page ?? 'theme') === 'theme') return buildPremiumThemeJson(t, TICKET, premiumExampleById(TICKET, pin.set ?? 'coach'), 'page1') as Row;
  delete t.look;
  if (pin.set) {
    const set = SETS[pin.set];
    t.background.solid_color = set.bg;
    t.typography.text_color = set.text;
    t.buttons = { ...t.buttons, fill_color: set.accent };
  }
  if (pin.options) t.look = { v: 1, options: pin.options };
  return t;
}
const { openPublic, openCanvas } = lookHarness<Pin>({
  savedTheme,
  photo: (pin) => PHOTOS[pin.photo ?? pin.set ?? 'coach'],
});

// ── The page ────────────────────────────────────────────────────────────────
const ICONS = [['Instagram', 'https://instagram.com/fixture'], ['TikTok', 'https://tiktok.com/@fixture'], ['YouTube', 'https://youtube.com/@fixture'],
  ['Facebook', 'https://facebook.com/fixture'], ['Spotify', 'https://open.spotify.com/artist/fixture'], ['Pinterest', 'https://pinterest.com/fixture'], ['WhatsApp', 'https://wa.me/15550100']];
const icons = (n: number): FixtureBlock => ({ type: 'social_links', items: ICONS.slice(0, n).map(([label, url]) => ({ label, url })) });
const DETAILS = { fields: [{ label: 'First', value: 'Detail' }, { label: 'Second', value: 'Detail' }, { label: 'Third', value: 'Detail' }] };
/** Wallet cards with a main link and four more: what the theme makes of a Featured Links block. */
const stack = (more: Row[] = []): FixtureBlock => ({ type: 'links', title: { display: 'wallet' }, items: [
  { label: 'Main Link', url: `${FIXTURE}/main`, badge: 'New', subtitle: 'A short line about it.', style_json: { card: 'featured', ...DETAILS } },
  { label: 'First Link', url: `${FIXTURE}/one`, badge: 'Open', subtitle: 'A short line about it.', style_json: DETAILS },
  { label: 'Second Link', url: `${FIXTURE}/two`, badge: 'Shop', subtitle: 'A short line about it.', style_json: DETAILS },
  { label: 'Third Link', url: `${FIXTURE}/three`, badge: 'Watch', subtitle: 'A short line about it.', style_json: DETAILS },
  { label: 'Fourth Link', url: `${FIXTURE}/four`, badge: 'Write', subtitle: 'A short line about it.', style_json: DETAILS },
  ...more,
] });
/** Three dates as ticket stubs, the last one sold out. */
const dates = (display: 'stub' | 'ledger' | 'cards' = 'stub'): FixtureBlock => ({ type: 'events', title: { cleanupDays: 30, ...(display === 'cards' ? {} : { display }) }, items: [
  { label: 'First Place', subtitle: 'Venue Name', url: `${FIXTURE}/t1`, starts_at: '2026-03-14T21:00:00+00:00' },
  { label: 'Second Place', subtitle: 'Venue Name', url: `${FIXTURE}/t2`, starts_at: '2026-03-21T21:00:00+00:00' },
  { label: 'Third Place', subtitle: 'Venue Name', url: `${FIXTURE}/t3`, starts_at: '2026-03-28T21:00:00+00:00', style_json: { sold_out: true } },
] });
const std = () => [icons(4), stack(), dates()];
const page0 = (more: Partial<Pin> = {}): Pin => ({ blocks: std(), ...more });

const WORDS = {
  en: {
    open: 'Open', heading: 'Dates', count: '3 dates', weekday: 'Sat', time: '9:00 PM', tickets: 'Tickets', full: 'Full',
    events: 'Events', style: 'Style', styles: ['Cards', 'Dates list', 'Ticket stubs'], posters: "Posters don't show in this style.",
    stubsPro: 'Ticket stubs with Pro', save: 'Save', feature: 'Feature this link at the top',
  },
  es: {
    open: 'Abrir', heading: 'Fechas', count: '3 fechas', weekday: 'sáb', time: '9:00\u00a0p.\u00a0m.', tickets: 'Entradas', full: 'Lleno',
    events: 'Eventos', style: 'Estilo', styles: ['Tarjetas', 'Lista de fechas', 'Entradas'], posters: 'Los afiches no se muestran en este estilo.',
    stubsPro: 'Estilo Entradas con Pro', save: 'Guardar', feature: 'Destacar este enlace arriba',
  },
} as const;
type Lang = keyof typeof WORDS;
const LANGS: Lang[] = ['en', 'es'];
const WIDTHS = [360, 390, 1440] as const;
const NUMBERS = !!process.env.TICKET_NUMBERS;
const near = (got: number | undefined | null, want: number, by = 0.6) => expect(Math.abs((got ?? NaN) - want), `${got} is within ${by} of ${want}`).toBeLessThanOrEqual(by);
// A card's text is the better of white and near-black on its colour. The lowest
// of the theme's colours is the Musician example's violet, where that is 4.47.
const CARD_TEXT = 4.4;

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); });

// ── Reading the page ────────────────────────────────────────────────────────
/**
 * Everything the checks read, taken in ONE pass (the blocks spring in, so two
 * reads can disagree). Lengths are the page's own CSS pixels: inside the
 * desktop stage (1440) and the editor's phone they are divided by the frame's
 * scale and measured from the frame, so the same numbers hold at every width.
 */
const view = (page: Page) => page.evaluate(() => {
  const stage = document.querySelector<HTMLElement>('[data-testid="desk-stage-scroll"]');
  const editor = document.querySelector<HTMLElement>('[data-testid="device-frame-scroll"]');
  // (The editor mounts a desktop and a phone canvas; only one is laid out.)
  const host = [stage, editor].find((n) => n && n.getBoundingClientRect().width > 0) ?? null;
  const f = host ? host.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
  const k = host ? f.width / host.offsetWidth : 1;
  const round = (v: number) => Math.round(v * 100) / 100;
  // (Never the editor's sliding panel: a link's editor draws a preview of its own.)
  const shown = (sel: string, root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>(sel)].filter((n) => n.getBoundingClientRect().width > 0 && (!host || host.contains(n)) && !n.closest('.fixed.top-16'));
  const box = (n: Element) => {
    const r = n.getBoundingClientRect();
    return { x: round((r.left - f.left) / k), y: round((r.top - f.top) / k), w: round(r.width / k), h: round(r.height / k), right: round((r.right - f.left) / k), bottom: round((r.bottom - f.top) / k) };
  };
  const css = (n: Element) => getComputedStyle(n);
  const px = (v: string) => round(parseFloat(v));
  const words = (n: Element | null | undefined) => (n ? {
    text: (n.textContent ?? '').trim(), size: px(css(n).fontSize), font: css(n).fontFamily, color: css(n).color, transform: css(n).textTransform,
    spacing: css(n).letterSpacing, box: box(n),
  } : null);
  // (A part folded away keeps its place in the tree: it is shown only when it has a height.)
  const open = (n: Element | null | undefined) => !!n && n.getBoundingClientRect().height > 1 && css(n).visibility !== 'hidden';

  const moved = shown('[data-name-moved]')[0] ?? null;
  // (The name in its usual place: a name moved onto the photo is not it.)
  const h1 = shown('[data-name-scrim] h1, [data-name-card] h1').filter((n) => !n.matches('[data-name-moved]') && !n.querySelector('[data-name-moved]') && !n.closest('[data-name-moved]'))[0] ?? null;
  const handle = shown('[data-name-scrim] p, [data-name-card] p')[0] ?? null;
  const row = shown('[data-icon-row]')[0] ?? null;
  const stack = shown('.pass-stack')[0] ?? null;
  const stubs = shown('.ticket-stubs')[0] ?? null;
  const pageBox = host ?? document.documentElement;
  return {
    frame: { w: round(f.width / k), h: round(f.height / k) },
    theme: shown('[data-look-theme]')[0]?.getAttribute('data-look-theme') ?? null,
    moved: moved && { ...words(moved)!, lines: [...new Set([...moved.querySelectorAll('span')].map((s) => Math.round(s.getBoundingClientRect().top)))].length },
    h1: words(h1),
    handle: words(handle),
    role: shown('[data-role-line]').length,
    icons: row && {
      box: box(row), justify: css(row).justifyContent,
      items: shown('.icon-outlined', row).map((n) => {
        const glyph = n.querySelector('svg, img');
        return {
          box: box(n), tag: n.tagName, href: n.getAttribute('href'), radius: px(css(n).borderTopLeftRadius), border: px(css(n).borderTopWidth), ring: css(n).borderTopColor,
          bg: css(n).backgroundColor, glyph: glyph ? { w: round(glyph.getBoundingClientRect().width / k), color: css(glyph).color } : null,
        };
      }),
      plain: shown('a, button', row).filter((n) => !n.classList.contains('icon-outlined') && !n.closest('.icon-outlined')).length,
    },
    stack: stack && {
      palette: stack.getAttribute('data-pass-stack'), box: box(stack),
      cards: shown('.pass', stack).map((card) => {
        const top = card.querySelector('.pass-top')!;
        const button = [...card.querySelectorAll<HTMLElement>('.pass-button')].find((b) => open(b.closest('.wallet-body') ?? b)) ?? null;
        const headline = card.querySelector('[data-wallet-headline]');
        const fields = card.querySelector('.pass-fields');
        return {
          state: card.getAttribute('data-pass'), box: box(card), bg: css(card).backgroundColor, color: css(card).color, radius: px(css(card).borderTopLeftRadius),
          shadow: css(card).boxShadow, tap: top.tagName === 'BUTTON' ? { expanded: top.getAttribute('aria-expanded'), box: box(top) } : null,
          title: words(card.querySelector('.pass-title'))!, label: words(card.querySelector('.pass-label')),
          headline: headline && open(headline.closest('.wallet-body') ?? headline) ? words(headline) : null,
          fields: fields && open(fields.closest('.wallet-body') ?? fields) ? [...fields.querySelectorAll('.pass-field')].map((field) => ({
            label: words(field.querySelector('.pass-field-label'))!, value: words(field.querySelector('.pass-field-value'))!,
          })) : null,
          button: button && { ...words(button)!, href: button.getAttribute('href'), target: button.getAttribute('target'), bg: css(button).backgroundColor, radius: px(css(button).borderTopLeftRadius), arrow: button.querySelectorAll('svg').length },
        };
      }),
    },
    stubs: stubs && {
      box: box(stubs), heading: words(stubs.querySelector('[data-dates-heading]')), count: words(stubs.querySelector('[data-dates-count]')),
      rows: shown('[data-stub]', stubs).map((stub) => {
        const date = stub.querySelector('.stub-date')!;
        const button = stub.querySelector('[data-dates-button]');
        return {
          box: box(stub), bg: css(stub).backgroundColor, radius: px(css(stub).borderTopLeftRadius),
          date: { w: box(date).w, cut: [css(date).borderRightStyle, px(css(date).borderRightWidth), css(date).borderRightColor] },
          weekday: words(stub.querySelector('[data-stub-weekday]')), day: words(stub.querySelector('[data-stub-day]')),
          title: words(stub.querySelector('[data-dates-title]')), place: words(stub.querySelector('[data-dates-place]')),
          button: button && { ...words(button)!, tag: button.tagName, href: button.getAttribute('href'), bg: css(button).backgroundColor, border: px(css(button).borderTopWidth), radius: px(css(button).borderTopLeftRadius) },
          words: words(stub.querySelector('[data-dates-words]')), links: stub.querySelectorAll('a').length,
        };
      }),
    },
    // Today's page: what a page without the look is made of.
    today: {
      outlined: shown('.icon-outlined').length, passes: shown('.pass').length, stubs: shown('[data-stub]').length,
      styled: shown('[data-link-style]').length, eventsLook: shown('[data-events-display]').length, events: shown('[data-testid="events-block"]').length,
      linkTitles: shown('section a').map((a) => (a.textContent ?? '').trim()).filter(Boolean).length,
    },
    overflow: pageBox.scrollWidth - pageBox.clientWidth,
  };
});
type View = Awaited<ReturnType<typeof view>>;
const dump = (name: string, v: unknown) => { if (NUMBERS) console.log(`NUMBERS ${test.info().project.name} ${name} ${JSON.stringify(v)}`); };
const tucked = (v: View) => v.stack!.cards.slice(1);
/** A tap keeps the tapped strip in place for a moment, until the visitor scrolls. The
 *  harness's clock stands still, so that moment never ends by itself: a scroll ends it. */
const scrolled = (page: Page) => page.evaluate(() => { window.dispatchEvent(new Event('wheel')); });
const tapCard = async (page: Page, title: string) => {
  await scrolled(page);
  await page.locator('.pass-tucked').filter({ visible: true }).filter({ hasText: title }).locator('button.pass-top').click();
};
const stateOf = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.pass')].filter((n) => n.getBoundingClientRect().width > 0 && !n.closest('.fixed.top-16')).map((n) => n.getAttribute('data-pass')));
/** The stack after a tap has finished moving: two reads a frame apart that agree. */
async function restedView(page: Page) {
  let last = '';
  let v = await view(page);
  await expect.poll(async () => {
    v = await view(page);
    const now = JSON.stringify(v.stack!.cards.map((c) => c.box));
    const same = now === last;
    last = now;
    return same;
  }, { timeout: 10_000, intervals: [150] }).toBe(true);
  return v;
}

// ── 1. The page, in both languages and at every width ───────────────────────
for (const lang of LANGS) {
  for (const width of WIDTHS) {
    test(`${lang} ${width}: the Ticket page: the name and handle on the photo, outlined icons, the open main card over tucked cards, ticket stubs; nothing runs sideways`, async ({ page }) => {
      const L = WORDS[lang];
      const set = SETS.coach;
      await sized(page, width);
      await openPublic(page, page0({ lang }));
      const v = await restedView(page);
      dump(`page ${lang} ${width}`, v);
      const W = v.frame.w;
      expect(v.theme).toBe('pase');

      // The name: capitals in Archivo Black on two lines at the left, on the photo,
      // in the page's text colour (the shade is behind it: part 9).
      expect(v.h1, 'the name is not drawn in its usual place too').toBeNull();
      expect(v.moved).toMatchObject({ text: 'YourName', transform: 'uppercase', color: rgb(set.text), lines: 2 });
      expect(v.moved!.font).toContain('Archivo Black');
      near(v.moved!.size, (W - 32) * 0.1313, 0.7);
      near(v.moved!.box.x, 16, 1);
      near(v.moved!.box.h, v.moved!.size * 0.94 * 2, 1.5);
      expect(v.moved!.box.bottom, 'the name is on the photo, above the middle of the screen').toBeLessThan(v.frame.h * 0.46);
      // The handle under it, in the page's text colour at 86%; no city or short line.
      expect(v.handle).toMatchObject({ text: '@username', size: 14.5, color: rgb(set.text, 0.86) });
      expect(v.handle!.font).toContain('Space Grotesk');
      near(v.handle!.box.x, 16, 1);
      // (Its box starts with its own top padding, a couple of pixels into the name's last line box.)
      expect(v.handle!.box.y).toBeGreaterThanOrEqual(v.moved!.box.bottom - 4);
      expect(v.handle!.box.y - v.moved!.box.bottom, 'close under the name').toBeLessThan(12);
      expect(v.role, 'a saved short line is not drawn').toBe(0);

      // The icons: ringed circles at the left, under the handle.
      const icons = v.icons!.items;
      expect(icons).toHaveLength(4);
      expect(v.icons!.plain).toBe(0);
      icons.forEach((icon, i) => {
        near(icon.box.w, 38); near(icon.box.h, 38);
        near(icon.box.x, 16 + i * 47, 1);
        expect(icon.radius).toBeGreaterThanOrEqual(19);
        expect([icon.tag, icon.border, icon.ring, icon.bg]).toEqual(['A', 1, rgb(set.text, 0.34), 'rgba(0, 0, 0, 0)']);
        near(icon.glyph!.w, 17);
        expect(icon.glyph!.color).toBe(rgb(set.text));
        expect(icon.href).toMatch(/^https:\/\//);
      });
      expect(icons[0].box.y).toBeGreaterThan(v.handle!.box.bottom);

      // The stack. The main link is the open card on top, in the button colour.
      const [main, ...rest] = v.stack!.cards;
      expect(v.stack!.palette).toBe('coach');
      expect(main).toMatchObject({ state: 'main', bg: rgb(set.accent), radius: 20, tap: null });
      near(main.box.x, 12, 1); near(main.box.w, W - 24, 1.5);
      expect(main.box.y).toBeGreaterThan(icons[0].box.bottom);
      expect(main.title).toMatchObject({ text: 'Main Link', transform: 'uppercase', size: 15.5 });
      expect(main.title.font).toContain('Archivo Black');
      expect(main.label).toMatchObject({ text: 'New', size: 13 });
      near(main.label!.box.right, main.box.right - 18, 1);
      near(main.label!.box.y + main.label!.box.h / 2, main.title.box.y + main.title.box.h / 2, 2);
      expect(main.headline).toMatchObject({ text: 'A short line about it.', size: 33 });
      expect(main.headline!.font).toContain('Archivo Black');
      // Its details: a row of three, a small spaced-capital label over each value.
      expect(main.fields!.map((x) => [x.label.text, x.value.text])).toEqual([['First', 'Detail'], ['Second', 'Detail'], ['Third', 'Detail']]);
      for (const field of main.fields!) {
        expect(field.label).toMatchObject({ size: 11, transform: 'uppercase' });
        expect(parseFloat(field.label.spacing)).toBeGreaterThan(1);
        expect(field.value.size).toBe(17);
        expect(field.value.box.y).toBeGreaterThanOrEqual(field.label.box.bottom - 1);
        near(field.label.box.y, main.fields![0].label.box.y, 0.6);
      }
      near(main.fields![0].label.box.x, main.box.x + 18, 1);
      near(main.fields![2].value.box.right, main.box.right - 18, 1);
      // Its button: the whole width, in the card's text colour, "Open" and an arrow.
      expect(main.button).toMatchObject({ text: L.open, href: `${FIXTURE}/main`, target: '_blank', bg: main.color, radius: 24, arrow: 1 });
      near(main.button!.box.w, main.box.w - 36, 1); near(main.button!.box.h, 48);
      near(main.button!.box.bottom, main.box.bottom - 18, 1);

      // Every other link: a strip tucked under it, each over the one above; the last shows its details.
      expect(rest.map((c) => [c.state, c.title.text, c.label?.text, c.tap?.expanded])).toEqual([
        ['closed', 'First Link', 'Open', 'false'], ['closed', 'Second Link', 'Shop', 'false'], ['closed', 'Third Link', 'Watch', 'false'], ['closed', 'Fourth Link', 'Write', 'false'],
      ]);
      near(rest[0].box.y, main.box.bottom + 10, 1);
      rest.forEach((card, i) => {
        expect(card.bg, `card ${i + 1}`).toBe(rgb(set.stack[i]));
        expect([card.radius, card.headline, card.button]).toEqual([20, null, null]);
        near(card.box.x, 12, 1); near(card.box.w, W - 24, 1.5);
        near(card.title.box.y + card.title.box.h / 2, card.label!.box.y + card.label!.box.h / 2, 2);
        expect(card.label!.size).toBe(15);
        if (i > 0) near(card.box.y, rest[i - 1].box.y + 58, 1);
        expect(card.tap!.box.h, 'the strip is a tap target of its whole height').toBeGreaterThanOrEqual(44);
      });
      expect(rest.slice(0, 3).map((c) => c.fields)).toEqual([null, null, null]);
      expect(rest[3].fields!.map((x) => x.value.text)).toEqual(['Detail', 'Detail', 'Detail']);
      near(rest[3].box.h, 134, 1.5);

      // The dates: ticket stubs under a heading and the count.
      const stubs = v.stubs!;
      expect(stubs.heading).toMatchObject({ text: L.heading, transform: 'uppercase', size: 22 });
      expect(stubs.heading!.font).toContain('Archivo Black');
      expect(stubs.count).toMatchObject({ text: L.count, size: 14 });
      near(stubs.count!.box.right, W - 18, 1.5);
      expect(stubs.rows).toHaveLength(3);
      stubs.rows.forEach((stub, i) => {
        near(stub.box.h, 78); near(stub.box.x, 12, 1); near(stub.box.w, W - 24, 1.5);
        expect(stub.radius).toBe(16);
        expect(stub.bg, 'a surface a little off the page colour').not.toBe(rgb(set.bg));
        if (i > 0) near(stub.box.y, stubs.rows[i - 1].box.bottom + 8, 0.6);
        // The date part: 70 wide, cut off by a dashed line in the page colour.
        near(stub.date.w, 70);
        expect(stub.date.cut).toEqual(['dashed', 2, rgb(set.bg)]);
        expect(stub.weekday).toMatchObject({ text: L.weekday, transform: 'uppercase', size: 11 });
        expect(parseFloat(stub.weekday!.spacing)).toBeGreaterThan(1);
        expect(stub.day).toMatchObject({ text: ['14', '21', '28'][i], size: 26 });
        expect(stub.day!.font).toContain('Archivo Black');
        expect(stub.day!.box.y).toBeGreaterThanOrEqual(stub.weekday!.box.bottom - 2);
        expect(stub.title).toMatchObject({ text: ['First Place', 'Second Place', 'Third Place'][i], size: 16 });
        expect(stub.place!.text).toBe(`${L.time} · Venue Name`);
        expect(stub.title!.box.x).toBeGreaterThan(stub.box.x + 70);
      });
      for (const stub of stubs.rows.slice(0, 2)) {
        // The ticket button: an outlined pill at the right.
        expect(stub.button).toMatchObject({ text: L.tickets, tag: 'A', bg: 'rgba(0, 0, 0, 0)' });
        expect(stub.button!.href).toMatch(/\/t[12]$/);
        expect(stub.button!.border).toBeGreaterThan(0);
        near(stub.button!.box.h, 34); expect(stub.button!.radius).toBeGreaterThanOrEqual(17);
        near(stub.button!.box.right, stub.box.right - 14, 1.5);
        expect(stub.words).toBeNull();
        expect(stub.title!.box.right).toBeLessThanOrEqual(stub.button!.box.x);
      }
      // A sold-out date: the plain word, no pill and no link.
      expect(stubs.rows[2].button).toBeNull();
      expect(stubs.rows[2].links).toBe(0);
      expect(stubs.rows[2].words!.text).toBe(L.full);
      expect(stubs.box.y).toBeGreaterThan(rest[3].box.bottom);
      expect(v.today.eventsLook).toBe(1);
      expect(v.overflow, 'nothing runs sideways').toBeLessThanOrEqual(0);

      // A tap on a tucked card opens it with the main card's body, and the card under it moves down.
      await tapCard(page, 'Second Link');
      await expect.poll(() => stateOf(page)).toEqual(['main', 'closed', 'open', 'closed', 'closed']);
      const o = await restedView(page);
      const [, first, second, third, fourth] = o.stack!.cards;
      expect(second.tap!.expanded).toBe('true');
      expect(second.headline).toMatchObject({ text: 'A short line about it.', size: 27 });
      expect(second.fields!.map((x) => x.label.text)).toEqual(['First', 'Second', 'Third']);
      expect(second.button).toMatchObject({ text: L.open, href: `${FIXTURE}/two`, bg: second.color, radius: 24 });
      near(second.button!.box.h, 48); near(second.button!.box.w, second.box.w - 36, 1);
      expect(second.button!.box.bottom).toBeLessThanOrEqual(second.box.bottom - 16);
      // (The tap may have scrolled the page: places are read from the main card.)
      near(first.box.y - o.stack!.cards[0].box.y, rest[0].box.y - main.box.y, 1);
      near(second.box.y, first.box.y + 58, 1);
      expect(second.box.h, 'the opened card is its whole body').toBeGreaterThan(200);
      near(third.box.y, second.box.bottom + 10, 1);
      near(fourth.box.y, third.box.y + 58, 1);
      near((o.stubs!.box.y - o.stack!.cards[0].box.y) - (v.stubs!.box.y - main.box.y), (third.box.y - o.stack!.cards[0].box.y) - (rest[2].box.y - main.box.y), 1.5);
      expect(o.stack!.cards[0]).toMatchObject({ state: 'main' });
      expect(o.stack!.cards[0].button!.text, 'the main card stays open').toBe(L.open);
      expect(o.overflow).toBeLessThanOrEqual(0);
    });
  }
}

// ── 2. Light and dark ───────────────────────────────────────────────────────
test('a light page and a dark page: the icons, handle, stubs and cut follow the page; each card takes text that reads on it', async ({ page }) => {
  for (const width of WIDTHS) {
    for (const id of ['shop', 'creator'] as const) {
      const set = SETS[id];
      await sized(page, width);
      await openPublic(page, page0({ set: id }));
      const v = await restedView(page);
      dump(`${id} ${width}`, { moved: v.moved, handle: v.handle, cards: v.stack!.cards.map((c) => [c.bg, c.color, c.shadow]), stub: v.stubs!.rows[0] });
      expect([v.theme, v.stack!.palette]).toEqual(['pase', id]);
      // A default name is the page's text colour: white on the dark page, dark on the light one.
      expect(v.moved!.color).toBe(rgb(set.text));
      expect(v.handle!.color).toBe(rgb(set.text, 0.86));
      for (const icon of v.icons!.items) expect([icon.ring, icon.glyph!.color]).toEqual([rgb(set.text, 0.34), rgb(set.text)]);
      expect(v.stack!.cards.map((c) => c.bg)).toEqual([set.accent, ...set.stack].map((hex) => rgb(hex)));
      for (const card of v.stack!.cards) {
        const [bg, ink] = [card.bg, card.color].map((c) => c.match(/[\d.]+/g)!.slice(0, 3).map(Number));
        expect(ratio(bg, ink), `${card.title.text}: ${card.color} on ${card.bg}`).toBeGreaterThanOrEqual(CARD_TEXT);
      }
      for (const stub of v.stubs!.rows) {
        expect(stub.date.cut).toEqual(['dashed', 2, rgb(set.bg)]);
        expect(stub.bg).not.toBe(rgb(set.bg));
        expect(stub.title!.color).toBe(rgb(set.text));
      }
      expect(v.stubs!.heading!.color).toBe(rgb(set.text));
      expect(v.overflow).toBeLessThanOrEqual(0);
    }
  }
});

// ── 3. The icons ────────────────────────────────────────────────────────────
test('outlined icons with 2, 4 and 7: every one a 38px ringed circle from the left edge, 9 apart, inside the page', async ({ page }) => {
  for (const [width, counts] of [[360, [2, 4, 7]], [390, [2, 4, 7]], [1440, [7]]] as const) {
    for (const n of counts) {
      await sized(page, width);
      await openPublic(page, { blocks: [icons(n), stack(), dates()] });
      const v = await view(page);
      const items = v.icons!.items;
      dump(`icons ${n} ${width}`, { row: v.icons!.box, xs: items.map((i) => i.box.x), overflow: v.overflow });
      expect(items, `${n} at ${width}`).toHaveLength(n);
      items.forEach((icon, i) => {
        near(icon.box.w, 38); near(icon.box.h, 38); near(icon.box.x, 16 + i * 47, 1);
        near(icon.box.y, items[0].box.y, 0.6);
        expect([icon.border, icon.ring]).toEqual([1, rgb('#FFFFFF', 0.34)]);
        near(icon.glyph!.w, 17);
      });
      expect(items[n - 1].box.right, 'the last one is inside the page').toBeLessThanOrEqual(v.frame.w - 8);
      expect(v.stack!.cards[0].box.y).toBeGreaterThan(items[0].box.bottom);
      expect(v.overflow).toBeLessThanOrEqual(0);
    }
  }
});

test('outlined icons and ticket stubs are looks of any page: a hero page with no theme draws both, and its links as today\'s wallet cards', async ({ page }) => {
  await sized(page, 390);
  await openPublic(page, page0({ page: 'plain', options: { iconsStyle: 'outlined' } }));
  const v = await view(page);
  expect(v.theme, 'no theme').not.toBe('pase');
  expect(v.moved, 'the name is where it is today').toBeNull();
  expect(v.h1!.text).toBe('Your Name');
  expect(v.icons!.items).toHaveLength(4);
  // Centred, as the icons are today: the same distance from each edge.
  near(v.icons!.items[0].box.x, v.frame.w - v.icons!.items[3].box.right, 1.5);
  for (const icon of v.icons!.items) { near(icon.box.w, 38); expect(icon.border).toBe(1); near(icon.glyph!.w, 17); }
  expect(v.stack, 'no stack of passes without the theme').toBeNull();
  expect(v.today.styled).toBe(1);
  expect(await page.locator('[data-link-style="wallet"]').count()).toBe(1);
  expect(v.stubs!.rows).toHaveLength(3);
  expect(v.stubs!.rows[2].words!.text).toBe('Full');
  // No theme: the page's own font for the heading, no poster lettering.
  expect(v.stubs!.heading!.font).not.toContain('Archivo Black');
  expect(v.overflow).toBeLessThanOrEqual(0);
});

// ── 4. The stack's colours ──────────────────────────────────────────────────
test('stack colours: the main card is the button colour, each tucked card the next of the example\'s four by its place, starting again after the fourth', async ({ page }) => {
  await sized(page, 390);
  const sixth = [{ label: 'Fifth Link', url: `${FIXTURE}/five`, badge: 'More' }, { label: 'Sixth Link', url: `${FIXTURE}/six`, badge: 'Last' }];
  for (const id of SET_IDS) {
    const set = SETS[id];
    await openPublic(page, { blocks: [icons(2), stack(sixth)], set: id });
    const v = await view(page);
    expect(v.stack!.palette).toBe(id);
    expect(v.stack!.cards.map((c) => c.bg), id).toEqual([set.accent, ...set.stack, set.stack[0], set.stack[1]].map((hex) => rgb(hex)));
    // Text chosen for contrast on every card, and the button in that text colour.
    for (const card of v.stack!.cards) {
      const [bg, ink] = [card.bg, card.color].map((c) => c.match(/[\d.]+/g)!.slice(0, 3).map(Number));
      expect(ratio(bg, ink), `${id} ${card.title.text}`).toBeGreaterThanOrEqual(CARD_TEXT);
    }
    expect(v.stack!.cards[0].button!.bg).toBe(v.stack!.cards[0].color);
  }
});

test('a link with its own colour keeps it, and the others keep their places; a page with no example has every card the button colour', async ({ page }) => {
  await sized(page, 390);
  const own = (): FixtureBlock => {
    const block = stack();
    block.items![2] = { ...block.items![2], bg_color: '#7A1F5C' };
    block.items![0] = { ...block.items![0], bg_color: '#0B6E4F' };
    return block;
  };
  await openPublic(page, { blocks: [icons(2), own()] });
  let v = await view(page);
  expect(v.stack!.cards.map((c) => c.bg)).toEqual(['#0B6E4F', SETS.coach.stack[0], '#7A1F5C', SETS.coach.stack[2], SETS.coach.stack[3]].map((hex) => rgb(hex)));
  expect(v.stack!.cards[2].color, 'its text is chosen on its own colour').toBe(rgb('#FFFFFF'));

  // The theme with no example remembered (or one that names none): today's colour on every card.
  for (const palette of [undefined, 'amarillo']) {
    const theme = savedTheme(null, { blocks: [] });
    if (palette) theme.look.palette = palette; else delete theme.look.palette;
    await openPublic(page, { blocks: [icons(2), stack()], theme });
    v = await view(page);
    expect([v.theme, v.stack!.palette]).toEqual(['pase', palette ?? '']);
    expect(v.stack!.cards.map((c) => c.bg), String(palette)).toEqual(Array(5).fill(rgb(SETS.coach.accent)));
    // Cards of one colour still read as a stack: each tucked one casts its shadow on the one above.
    for (const card of tucked(v)) expect(card.shadow).not.toBe('none');
  }
});

// ── 5. Opening and closing ──────────────────────────────────────────────────
test('tucked cards: one open at a time, a second tap closes it, the tapped strip stays where it was on screen, and only a button leaves the page', async ({ page }) => {
  await sized(page, 390);
  const popups: string[] = [];
  await page.context().route(`${FIXTURE}/**`, (route) => route.fulfill({ contentType: 'text/html', body: '<title>destination</title>' }));
  page.context().on('page', (p) => popups.push(p.url()));
  await openPublic(page, page0());
  const closed = await restedView(page);

  await tapCard(page, 'First Link');
  await expect.poll(() => stateOf(page)).toEqual(['main', 'open', 'closed', 'closed', 'closed']);
  const one = await restedView(page);
  expect(one.stack!.cards[1].button!.href).toBe(`${FIXTURE}/one`);
  near(one.stack!.cards[2].box.y, one.stack!.cards[1].box.bottom + 10, 1);
  expect(popups, 'opening a card goes nowhere').toEqual([]);

  // Another card: the first closes, and the tapped strip does not jump under the finger.
  const strip = page.locator('.pass-tucked').filter({ hasText: 'Third Link' }).locator('button.pass-top');
  await scrolled(page);
  await strip.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await restedView(page);
  const before = await strip.evaluate((el) => el.getBoundingClientRect().top);
  expect(before, 'the strip is on screen before the tap').toBeLessThan(700);
  await strip.click();
  await expect.poll(() => stateOf(page)).toEqual(['main', 'closed', 'closed', 'open', 'closed']);
  await restedView(page);
  const after = await strip.evaluate((el) => el.getBoundingClientRect().top);
  near(after, before, 2);

  // The last card: its details were showing; open, it has the headline over them and the button under.
  await tapCard(page, 'Fourth Link');
  await expect.poll(() => stateOf(page)).toEqual(['main', 'closed', 'closed', 'closed', 'open']);
  const last = (await restedView(page)).stack!.cards[4];
  expect(last.headline!.text).toBe('A short line about it.');
  expect(last.fields!.map((x) => x.value.text)).toEqual(['Detail', 'Detail', 'Detail']);
  expect(last.fields![0].label.box.y).toBeGreaterThan(last.headline!.box.bottom);
  expect(last.button!.box.y).toBeGreaterThan(last.fields![0].value.box.bottom);

  // A second tap closes it: the stack is as it was.
  await tapCard(page, 'Fourth Link');
  await expect.poll(() => stateOf(page)).toEqual(['main', 'closed', 'closed', 'closed', 'closed']);
  const again = await restedView(page);
  expect(again.stack!.cards.map((c) => [c.box.h, c.box.y - again.stack!.cards[0].box.y])).toEqual(closed.stack!.cards.map((c) => [c.box.h, c.box.y - closed.stack!.cards[0].box.y]));

  // A closed card's button is out of reach of the keyboard; the open one's leaves the page.
  expect(await page.locator('.pass-tucked .pass-button').evaluateAll((els) => els.filter((el) => getComputedStyle(el.closest('.wallet-body')!).visibility !== 'hidden').length)).toBe(0);
  await tapCard(page, 'Second Link');
  await expect.poll(() => stateOf(page)).toEqual(['main', 'closed', 'open', 'closed', 'closed']);
  await restedView(page);
  const [popup] = await Promise.all([page.context().waitForEvent('page'), page.locator('.pass[data-pass="open"] .pass-button').click()]);
  expect(popup.url()).toBe(`${FIXTURE}/two`);
  await popup.close();
});

test('a link with no short line, no details and no label is still a card: its title alone, and its button when open', async ({ page }) => {
  await sized(page, 360);
  const bare = (): FixtureBlock => ({ type: 'links', title: { display: 'wallet' }, items: [
    { label: 'Only A Title', url: `${FIXTURE}/a` },
    { label: 'A Much Longer Title That Cannot Fit On One Line Of A Card', url: `${FIXTURE}/b`, badge: 'A Long Label Here' },
    { label: 'Last One', url: `${FIXTURE}/c` },
  ] });
  await openPublic(page, { blocks: [icons(2), bare()] });
  const v = await restedView(page);
  const [main, long, last] = v.stack!.cards;
  expect([main.state, main.headline, main.fields, main.label]).toEqual(['main', null, null, null]);
  expect(main.button!.href).toBe(`${FIXTURE}/a`);
  expect(long.title.box.right, 'a long title stops before its label').toBeLessThanOrEqual(long.label!.box.x);
  expect(long.label!.box.right).toBeLessThanOrEqual(long.box.right - 17);
  expect([last.fields, last.headline]).toEqual([null, null]);
  expect(v.overflow).toBeLessThanOrEqual(0);
  // One link alone is the open card, with nothing tucked.
  await openPublic(page, { blocks: [icons(2), { type: 'links', title: { display: 'wallet' }, items: [{ label: 'Alone', url: `${FIXTURE}/a` }] }] });
  expect((await view(page)).stack!.cards.map((c) => c.state)).toEqual(['main']);
});

// ── 6. The canvas ───────────────────────────────────────────────────────────
test('the canvas draws the Ticket page: the name, the handle, the outlined icons, the stack and the stubs at the same sizes; opening it writes nothing', async ({ page }) => {
  await sized(page, 1440);
  const canvas = await openCanvas(page, page0());
  const v = await restedView(page);
  dump('canvas', { frame: v.frame, moved: v.moved, handle: v.handle, icons: v.icons, cards: v.stack!.cards.map((c) => [c.state, c.box, c.bg]), stubs: v.stubs!.rows.map((r) => r.box) });
  expect(v.theme).toBe('pase');
  expect(v.moved).toMatchObject({ transform: 'uppercase', lines: 2 });
  expect(v.moved!.font).toContain('Archivo Black');
  near(v.moved!.size, (v.frame.w - 32) * 0.1313, 0.8);
  near(v.moved!.box.x, 16, 1); near(v.handle!.box.x, 16, 1); near(v.icons!.items[0].box.x, 16, 1);
  expect(v.handle!.color).toBe(rgb('#FFFFFF', 0.86));
  // The shade is drawn on the canvas too, in the page's colour.
  expect(await shadeOf(page)).toMatchObject({ drawn: true, colour: rgb(SETS.coach.bg) });
  // The four icons; the canvas's own "add" control after them is not one of them.
  expect(v.icons!.items.length).toBeGreaterThanOrEqual(4);
  for (const icon of v.icons!.items.slice(0, 4)) { near(icon.box.w, 38); expect([icon.border, icon.ring]).toEqual([1, rgb('#FFFFFF', 0.34)]); near(icon.glyph!.w, 17); }
  near(v.icons!.items[1].box.x - v.icons!.items[0].box.x, 47, 1);
  expect(v.stack!.cards.map((c) => c.bg)).toEqual([SETS.coach.accent, ...SETS.coach.stack].map((hex) => rgb(hex)));
  expect(v.stack!.cards.map((c) => c.state)).toEqual(['main', 'closed', 'closed', 'closed', 'closed']);
  near(v.stack!.cards[2].box.y - v.stack!.cards[1].box.y, 58, 1);
  expect(v.stubs!.rows).toHaveLength(3);
  for (const stub of v.stubs!.rows) near(stub.box.h, 78);
  expect(v.overflow).toBeLessThanOrEqual(0);
  expect(canvas.sent, 'opening the editor writes nothing').toEqual([]);
});

// ── 7. The editors ──────────────────────────────────────────────────────────
const eventsStyle = (page: Page, value: 'cards' | 'ledger' | 'stub') => panel(page).getByTestId(`events-style-${value}`);
const save = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true });
/** The canvas under the panel, visible or not: what the events block is drawn as right now. */
const canvasEvents = (page: Page) => page.evaluate(() => {
  const el = [...document.querySelectorAll('[data-testid="events-block"]')].find((e) => e.getBoundingClientRect().width > 0);
  return el ? el.getAttribute('data-events-display') ?? 'cards' : null;
});
const fitsPanel = (page: Page) => panel(page).evaluate((el) => {
  const box = el.getBoundingClientRect();
  return [...el.querySelectorAll('button, input, p, label, span')].filter((n) => {
    const r = n.getBoundingClientRect();
    return r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5);
  }).map((n) => (n.textContent ?? '').slice(0, 30));
});
const blockWrites = (canvas: World) => canvas.sent.filter((s) => s.table === 'blocks' && s.method === 'PATCH');

for (const lang of LANGS) {
  test(`${lang}: the Events editor's Style has a third choice, "${WORDS[lang].styles[2]}": picked, the canvas follows; saved into the title beside what is there; it fits the panel at 360`, async ({ page }) => {
    const L = WORDS[lang];
    await sized(page, 360);
    const block = dates('cards');
    block.title = { cleanupDays: 30, other: 'keep' };
    block.items![0].image_url = PHOTO;
    const canvas = await openCanvas(page, { blocks: [icons(2), stack(), block], lang, page: 'plain' });
    expect(await canvasEvents(page)).toBe('cards');
    await openBlockEditor(page, L.events);
    const p = panel(page);
    await expect(p.locator('#events-style-label')).toHaveText(L.style);
    for (const [i, value] of (['cards', 'ledger', 'stub'] as const).entries()) {
      await expect(eventsStyle(page, value)).toHaveText(L.styles[i]);
      expect(await eventsStyle(page, value).locator('.truncate').evaluate((el) => el.scrollWidth <= el.clientWidth), `${L.styles[i]} is not cut short`).toBe(true);
      await expect(eventsStyle(page, value).getByTestId('events-style-lock')).toHaveCount(0);
    }
    await expect(eventsStyle(page, 'cards')).toHaveAttribute('aria-pressed', 'true');
    // One column pair in the panel: the third choice starts a second row, the same size as the others.
    const boxes = await Promise.all((['cards', 'ledger', 'stub'] as const).map((value) => eventsStyle(page, value).boundingBox()));
    expect(boxes[2]!.y).toBeGreaterThan(boxes[0]!.y + boxes[0]!.height - 1);
    near(boxes[2]!.x, boxes[0]!.x, 1); near(boxes[2]!.width, boxes[0]!.width, 1); near(boxes[2]!.height, boxes[0]!.height, 1);
    expect(await fitsPanel(page), 'nothing runs past the panel').toEqual([]);

    await eventsStyle(page, 'stub').click();
    await expect(eventsStyle(page, 'stub')).toHaveAttribute('aria-pressed', 'true');
    await expect(eventsStyle(page, 'cards')).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => canvasEvents(page)).toBe('stub');
    // As on the Dates list: a heading of its own, and the line about posters.
    await expect(p.locator('#events-heading')).toBeVisible();
    await expect(p.getByTestId('events-style-posters')).toHaveText(L.posters);
    expect(await fitsPanel(page)).toEqual([]);
    expect(canvas.sent, 'a pick alone saves nothing').toEqual([]);

    await save(page, L.save).click();
    await expect.poll(() => blockWrites(canvas).length).toBe(1);
    expect(JSON.parse(blockWrites(canvas)[0].body.title)).toEqual({ cleanupDays: 30, other: 'keep', display: 'stub' });
    expect(canvas.sent.filter((s) => s.table === 'pages'), 'the page itself is not written').toEqual([]);
  });
}

test('Free: Ticket stubs has a lock, a tap raises its own upsell and writes nothing; saved stubs stay picked and locked, and the canvas shows the cards visitors get', async ({ page }) => {
  await sized(page, 390);
  for (const lang of LANGS) {
    const L = WORDS[lang];
    const canvas = await openCanvas(page, { blocks: [icons(2), stack(), dates('cards')], plan: 'free', lang, page: 'plain' });
    await openBlockEditor(page, L.events);
    await expect(eventsStyle(page, 'stub').getByTestId('events-style-lock')).toHaveCount(1);
    await expect(eventsStyle(page, 'ledger').getByTestId('events-style-lock')).toHaveCount(1);
    await expect(eventsStyle(page, 'cards').getByTestId('events-style-lock')).toHaveCount(0);
    expect(await eventsStyle(page, 'stub').locator('.truncate').evaluate((el) => el.scrollWidth <= el.clientWidth), 'the name fits beside its lock').toBe(true);
    await eventsStyle(page, 'stub').click();
    await expect(toast(page).filter({ hasText: L.stubsPro }).first()).toBeVisible();
    await expect(eventsStyle(page, 'cards')).toHaveAttribute('aria-pressed', 'true');
    await expect(save(page, L.save)).toBeDisabled();
    expect(await canvasEvents(page)).toBe('cards');
    expect(canvas.sent).toEqual([]);
    expect(canvas.checkouts(), 'no checkout is started').toBe(0);
  }
  // Lapsed: the stubs were saved on Pro.
  const canvas = await openCanvas(page, { blocks: [icons(2), stack(), dates('stub')], plan: 'free' });
  expect(await canvasEvents(page), 'the canvas shows what visitors get').toBe('cards');
  const v = await view(page);
  expect([v.theme === 'pase', v.today.passes, v.today.outlined, v.today.stubs]).toEqual([false, 0, 0, 0]);
  await openBlockEditor(page, 'Events');
  await expect(eventsStyle(page, 'stub')).toHaveAttribute('aria-pressed', 'true');
  await expect(eventsStyle(page, 'stub').getByTestId('events-style-lock')).toHaveCount(1);
  await expect(save(page, 'Save')).toBeDisabled();
  expect(canvas.sent, 'the saved choice is not rewritten').toEqual([]);
});

const saveLink = (page: Page) => panel(page).getByTestId('link-detail-save');
for (const lang of LANGS) {
  test(`${lang}: on a Ticket page a link's editor has "${WORDS[lang].feature}": on, that link is the open card on top; it fits the panel at 360`, async ({ page }) => {
    const L = WORDS[lang];
    await sized(page, 360);
    const block = stack();
    delete block.items![0].style_json.card;
    const canvas = await openCanvas(page, { blocks: [icons(2), block], lang });
    let v = await restedView(page);
    expect(v.stack!.cards.map((c) => [c.state, c.title.text]).slice(0, 2), 'no featured link: the first is the main card').toEqual([['main', 'Main Link'], ['closed', 'First Link']]);
    const title = page.locator('.pass-tucked [data-link-title]').filter({ visible: true }).filter({ hasText: 'Second Link' }).first();
    await title.scrollIntoViewIfNeeded();
    await title.click();
    await expect(saveLink(page)).toBeVisible({ timeout: 15_000 });
    await panelSettled(page);
    const toggle = panel(page).getByTestId('link-feature');
    await expect(panel(page).locator('#link-feature-label')).toHaveText(L.feature);
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(await fitsPanel(page), 'nothing runs past the panel').toEqual([]);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(await fitsPanel(page)).toEqual([]);
    await saveLink(page).click();
    await expect.poll(() => canvas.sent.filter((s) => s.table === 'block_items' && s.method === 'PATCH').length).toBeGreaterThanOrEqual(1);
    const write = canvas.sent.filter((s) => s.table === 'block_items' && s.method === 'PATCH').find((s) => s.body?.style_json?.card === 'featured');
    expect(write, 'the link is saved as the featured one').toBeTruthy();
    expect(write!.body.style_json.fields, 'its details stay').toEqual(DETAILS.fields);
    expect('image_url' in write!.body, 'no picture is written for a pass').toBe(false);
  });
}

// ── 8. A Free owner's visitors ──────────────────────────────────────────────
const FREE_PAGES: Array<[string, Partial<Pin>]> = [
  ['coach', { set: 'coach' }], ['musician', { set: 'musician' }], ['shop', { set: 'shop' }], ['creator', { set: 'creator' }], ['a pale photo', { set: 'coach', photo: 'light' }],
];
for (const [name, pin] of FREE_PAGES) {
  test(`a Free owner's visitors, ${name}: today's page (the name in its place, plain icons, today's buttons and event cards), the name and handle readable at 360, 390 and 430; nothing saved is rewritten`, async ({ page }, testInfo) => {
    const sent: string[] = [];
    page.on('request', (req) => { if (MUTATING.has(req.method()) && /\/rest\/v1\/(pages|blocks|block_items|profiles)/.test(req.url())) sent.push(`${req.method()} ${new URL(req.url()).pathname}`); });
    for (const width of [360, 390, 430]) {
      await sized(page, width);
      await openPublic(page, page0({ plan: 'free', ...pin }));
      const v = await view(page);
      // No theme, no moved name, no ringed icons, no stack, no stubs.
      expect([v.theme === 'pase', v.moved, v.stack, v.stubs], `${width}`).toEqual([false, null, null, null]);
      expect(v.today).toMatchObject({ outlined: 0, passes: 0, stubs: 0, styled: 0, eventsLook: 0, events: 1 });
      expect(v.h1).toMatchObject({ text: 'Your Name' });
      expect(v.h1!.transform).not.toBe('uppercase');
      expect(v.handle!.text).toBe('@username');
      expect(v.role).toBe(0);
      expect((await shadeOf(page)).drawn, 'no shade on a page without the theme').toBe(false);
      expect(await page.locator('a[title="Instagram"]').filter({ visible: true }).count(), 'today\'s plain icons').toBe(1);
      for (const title of ['Main Link', 'First Link', 'Fourth Link']) await expect(page.getByText(title, { exact: true }).filter({ visible: true }).first()).toBeVisible();
      expect(v.overflow).toBeLessThanOrEqual(0);
      // Today's buttons carry the theme's bright button colour: their words take the
      // button's own text colour and read on it (today's medium button draws them pale).
      const words = await page.evaluate(() => {
        const rgb = (c: string) => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
        const a = [...document.querySelectorAll<HTMLElement>('a.lb-velvet')].find((el) => el.textContent!.includes('Main Link') && el.getBoundingClientRect().width > 0)!;
        return { fill: rgb(getComputedStyle(a).backgroundColor), title: rgb(getComputedStyle(a.querySelector('.lb-title')!).color), line: rgb(getComputedStyle(a.querySelector('.lb-subtitle')!).color) };
      });
      expect(ratio(words.title, words.fill), `${name} ${width}: a button's title on its fill ${JSON.stringify(words)}`).toBeGreaterThanOrEqual(4.5);
      expect(words.line, 'the short line takes the same colour').toEqual(words.title);
      // The name at 3:1 and the handle at 4.5:1 against the pixels behind them. The
      // mobile project's renderer leaves a few antialiased edge pixels below the
      // line, so it is held at the 5th percentile and Chromium at the worst pixel.
      const worst = testInfo.project.name === 'desktop';
      const nameC = await contrastOf(page, '[data-name-scrim] h1');
      const handleC = await contrastOf(page, '[data-name-scrim] p');
      expect(nameC.pixels, `${width}: name pixels measured`).toBeGreaterThan(200);
      expect(handleC.pixels, `${width}: handle pixels measured`).toBeGreaterThan(40);
      if (NUMBERS) console.log(`CONTRAST ${testInfo.project.name} ${name} ${width} name ${JSON.stringify(nameC)} handle ${JSON.stringify(handleC)}`);
      expect(worst ? nameC.worst : nameC.p05, `${name} ${width}: name ${JSON.stringify(nameC)}`).toBeGreaterThanOrEqual(3);
      expect(worst ? handleC.worst : handleC.p05, `${name} ${width}: handle ${JSON.stringify(handleC)}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(sent, 'the visitor read writes nothing').toEqual([]);
  });
}

// ── 9. The shade behind the name (TICKET.LOOK.1a) ───────────────────────────
// The photo fades into the page's colour behind the name: one layer of the
// content panel, over the lower part of the photo. Clear at 38% of the photo's
// height, the page's colour at 80% at 68%, whole at 96%. It scrolls with the
// name, the handle and the icons.

/** The shade as the browser resolved it. `from` and `to` are where it starts and
 *  ends, and `stops` where its ramp turns, all as shares of the photo's height. */
function shadeOf(page: Page) {
  return page.evaluate(() => {
    const hero = [...document.querySelectorAll<HTMLElement>('[data-testid="hero-sticky"]')].find((n) => n.getBoundingClientRect().width > 0)!;
    const panel = hero.nextElementSibling as HTMLElement;
    const layer = getComputedStyle(panel, '::before');
    if (layer.content === 'none') return { drawn: false as const };
    const h = hero.offsetHeight;
    const top = panel.offsetTop - hero.offsetTop + parseFloat(layer.top);
    const mask = layer.maskImage && layer.maskImage !== 'none' ? layer.maskImage : layer.webkitMaskImage;
    const round = (v: number) => Math.round(v * 1000) / 1000;
    return {
      drawn: true as const, colour: layer.backgroundColor, from: round(top / h), to: round((top + parseFloat(layer.height)) / h),
      panelTop: round((panel.offsetTop - hero.offsetTop) / h), taps: layer.pointerEvents,
      stops: [...mask.matchAll(/([\d.]+)px/g)].map((m) => round((top + parseFloat(m[1])) / h)), strength: /rgba\(0, 0, 0, (0\.\d+)\)/.exec(mask)?.[1] ?? null,
    };
  });
}

/**
 * What is behind the handle and the icons: one screenshot with the name, the
 * handle and the icons left unpainted. For each part, over every pixel of its
 * box: the lowest contrast between the part's colour laid over the pixel and the
 * pixel itself, and the furthest any channel is from the page's colour.
 */
async function behindHeader(page: Page, pageColour: string) {
  const HIDE = '[data-name-moved], [data-name-scrim] p, [data-icon-row]';
  const parts = await page.evaluate((hide) => {
    const shown = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((n) => n.getBoundingClientRect().width > 0);
    const rect = (r: DOMRect) => ({ x: r.left, y: r.top, w: r.width, h: r.height });
    const handle = shown('[data-name-scrim] p')[0];
    const range = document.createRange();
    range.selectNodeContents(handle);
    const out = {
      handle: { box: rect(range.getBoundingClientRect()), ink: getComputedStyle(handle).color },
      rings: shown('.icon-outlined').map((n) => ({ box: rect(n.getBoundingClientRect()), ink: getComputedStyle(n).borderTopColor })),
    };
    for (const n of shown(hide)) n.style.setProperty('visibility', 'hidden', 'important');
    return out;
  }, HIDE);
  const shot = PNG.sync.read(await page.screenshot({ scale: 'css', animations: 'disabled', caret: 'hide' }));
  await page.evaluate((hide) => { for (const n of document.querySelectorAll<HTMLElement>(hide)) n.style.removeProperty('visibility'); }, HIDE);
  const want = pageColour.match(/[\d.]+/g)!.slice(0, 3).map(Number);
  const read = ({ box, ink }: { box: { x: number; y: number; w: number; h: number }; ink: string }) => {
    const [r, g, b, a = 1] = ink.match(/[\d.]+/g)!.map(Number);
    let lowest = Infinity;
    let off = 0;
    let pixels = 0;
    for (let y = Math.max(0, Math.ceil(box.y)); y < Math.min(shot.height, Math.floor(box.y + box.h)); y++) {
      for (let x = Math.max(0, Math.ceil(box.x)); x < Math.min(shot.width, Math.floor(box.x + box.w)); x++) {
        const i = (y * shot.width + x) * 4;
        const under = [shot.data[i], shot.data[i + 1], shot.data[i + 2]];
        lowest = Math.min(lowest, ratio([r, g, b].map((c, k) => c * a + under[k] * (1 - a)), under));
        off = Math.max(off, ...under.map((c, k) => Math.abs(c - want[k])));
        pixels++;
      }
    }
    return { lowest: +lowest.toFixed(2), off, pixels };
  };
  return { handle: read(parts.handle), rings: parts.rings.map(read) };
}

// The four examples as the gallery shows them: the app's own default name and handle in each language.
const NAMES = { en: { name: 'Your Name', handle: 'username' }, es: { name: 'Tu nombre', handle: 'usuario' } } as const;
// A ring is the text colour at 34% on the page's colour: 2.9:1 on black, 2.2:1 on the light page.
// Over the shade it must stay close to that, wherever the photo shows through.
const RING = 1.9;

for (const id of SET_IDS) {
  for (const lang of LANGS) {
    test(`the shade, ${id} ${lang}: the photo fades into the page's colour behind the name; at 360, 390 and 430 the name reads at 3:1 and the handle at 4.5:1 against the pixels behind them, and every icon's ring shows`, async ({ page }, testInfo) => {
      const set = SETS[id];
      const worst = testInfo.project.name === 'desktop';
      const who = { ...WHO };
      Object.assign(WHO, NAMES[lang]);
      try {
        for (const width of [360, 390, 430]) {
          await sized(page, width);
          await openPublic(page, page0({ set: id, lang }));
          await expect(page.locator('[data-name-moved]').filter({ visible: true })).toHaveText(NAMES[lang].name.replace(' ', ''));
          await settled(page);

          // The layer: the page's colour, from 38% of the photo down to the panel's top edge
          // (where the panel's own colour takes over), 80% at 68% and whole at 96%; it takes no taps.
          const shade = await shadeOf(page);
          if (!shade.drawn) throw new Error(`${id} ${lang} ${width}: no shade`);
          expect([shade.colour, shade.strength, shade.taps], `${width}`).toEqual([rgb(set.bg), '0.8', 'none']);
          near(shade.from, 0.38, 0.004); near(shade.to, shade.panelTop, 0.002);
          expect(shade.stops).toHaveLength(3);
          near(shade.stops[0], 0.38, 0.004); near(shade.stops[1], 0.68, 0.004); near(shade.stops[2], 0.96, 0.004);

          // The name: the page's text colour, with no shadow of the theme's or the photo's.
          const name = await page.locator('[data-name-moved]').filter({ visible: true }).first().evaluate((n) => { const c = getComputedStyle(n); return [c.color, c.textShadow, c.filter]; });
          expect(name, `${width}`).toEqual([rgb(set.text), 'none', 'none']);

          // The name at 3:1 against the pixels behind it (the mobile project's renderer leaves a few
          // antialiased edge pixels, so it is held at the 5th percentile and Chromium at the worst pixel).
          const nameC = await contrastOf(page, '[data-name-moved]');
          expect(nameC.pixels, `${width}: name pixels measured`).toBeGreaterThan(200);
          expect(worst ? nameC.worst : nameC.p05, `${id} ${lang} ${width}: name ${JSON.stringify(nameC)}`).toBeGreaterThanOrEqual(3);
          // The handle at 4.5:1 and every ring against EVERY pixel of their boxes.
          const at = await behindHeader(page, rgb(set.bg));
          if (NUMBERS) console.log(`CONTRAST ${testInfo.project.name} ticket ${id} ${lang} ${width} name ${JSON.stringify(nameC)} handle ${JSON.stringify(at.handle)} rings ${JSON.stringify(at.rings.map((r) => r.lowest))}`);
          expect(at.handle.pixels).toBeGreaterThan(400);
          expect(at.handle.lowest, `${id} ${lang} ${width}: handle ${JSON.stringify(at.handle)}`).toBeGreaterThanOrEqual(4.5);
          expect(at.rings).toHaveLength(4);
          for (const ring of at.rings) expect(ring.lowest, `${id} ${lang} ${width}: ring ${JSON.stringify(ring)}`).toBeGreaterThanOrEqual(RING);
        }
      } finally {
        Object.assign(WHO, who);
      }
    });
  }
}

test('the shade scrolls with the page: scrolled, the handle and the icons sit on the page\'s colour, and the handle still reads', async ({ page }) => {
  for (const id of SET_IDS) {
    const set = SETS[id];
    await sized(page, 390);
    await openPublic(page, page0({ set: id }));
    await settled(page);
    const before = await page.locator('[data-name-scrim] p').filter({ visible: true }).first().evaluate((n) => n.getBoundingClientRect().top);
    await page.evaluate(() => window.scrollTo(0, 170));
    await expect.poll(() => page.locator('[data-name-scrim] p').filter({ visible: true }).first().evaluate((n) => n.getBoundingClientRect().top)).toBeLessThan(before - 150);
    await settled(page);
    const at = await behindHeader(page, rgb(set.bg));
    if (NUMBERS) console.log(`CONTRAST ${test.info().project.name} ticket scrolled ${id} ${JSON.stringify(at)}`);
    // On the page's colour: what is behind them is at least four fifths that colour, on every pixel.
    for (const part of [at.handle, ...at.rings]) expect(part.off, `${id}: ${JSON.stringify(part)}`).toBeLessThanOrEqual(0.2 * 255 + 3);
    expect(at.handle.lowest, `${id}: handle ${JSON.stringify(at.handle)}`).toBeGreaterThanOrEqual(4.5);
    for (const ring of at.rings) expect(ring.lowest, `${id}: ring ${JSON.stringify(ring)}`).toBeGreaterThanOrEqual(RING);
  }
});

test('a name colour the creator picked stays on the shade, and a name with an effect keeps it', async ({ page }) => {
  const themed = (set: SetId, change: (t: Row) => void): Row => { const t = savedTheme({}, { blocks: [], set }) as Row; change(t); return t; };
  await sized(page, 390);
  await openPublic(page, page0({ set: 'shop', theme: themed('shop', (t) => { t.headerConfig = { ...t.headerConfig, nameColor: '#B03A22' }; }) }));
  const name = page.locator('[data-name-moved]').filter({ visible: true }).first();
  await expect(name).toHaveCSS('color', rgb('#B03A22'));
  expect((await shadeOf(page)).drawn).toBe(true);

  await openPublic(page, page0({ set: 'coach', theme: themed('coach', (t) => { t.typography = { ...t.typography, text_effect: { type: 'shadow', intensity: 60 } }; }) }));
  await expect(name).toHaveCSS('color', rgb('#FFFFFF'));
  expect(await name.evaluate((n) => getComputedStyle(n).textShadow), 'the creator\'s own shadow').toContain('14px');
});

test('a full-screen page has no shade: its name keeps the photo\'s white and its dark shadow, light page and dark', async ({ page }) => {
  for (const id of ['shop', 'coach'] as const) {
    await sized(page, 390);
    // The same very bright photo, so today's page writes its legibility shadow on the name.
    const theme = { ...(savedTheme(null, { blocks: [], set: id }) as Row), pages: { enabled: false, page1: { style: 'full_bleed', label: 'First' } } };
    await openPublic(page, page0({ set: id, photo: 'white', theme }));
    await expect(page.locator('[data-look-theme="pase"]').filter({ visible: true }).first()).toBeVisible();
    const name = page.locator('[data-name-moved], [data-name-scrim] h1').filter({ visible: true }).first();
    await expect.poll(() => name.getAttribute('style'), { timeout: 15_000 }).toContain('rgba(0, 0, 0, 0.65)');
    // Full screen: the panel has no colour of its own (written "transparent" by Chromium and "none" by WebKit),
    // so the layer paints nothing and the name stays as the photo has it.
    const shade = await shadeOf(page);
    expect(shade.drawn ? shade.colour : 'none', `${id}: nothing is painted over a full-screen photo`).toMatch(/^(none|rgba\(0, 0, 0, 0\))$/);
    await expect(name).toHaveCSS('color', rgb('#FFFFFF'));
    expect(await name.evaluate((n) => getComputedStyle(n).textShadow), `${id}: the photo's own shadow`).toContain('rgba(0, 0, 0, 0.65)');
    const handle = page.locator('[data-name-scrim] p').filter({ visible: true }).first();
    expect(await handle.evaluate((n) => getComputedStyle(n).textShadow), `${id}: and the handle's`).toContain('rgba(0, 0, 0, 0.65)');
  }
});

test('a very bright photo: on the shade the name carries no dark shadow and the handle its own halo, light page and dark', async ({ page }) => {
  for (const id of ['shop', 'coach'] as const) {
    const set = SETS[id];
    await sized(page, 390);
    await openPublic(page, page0({ set: id, photo: 'white' }));
    // Today's page judges the photo light there and writes its legibility shadow inline.
    const name = page.locator('[data-name-moved]').filter({ visible: true }).first();
    await expect.poll(() => name.getAttribute('style'), { timeout: 15_000 }).toContain('rgba(0, 0, 0, 0.65)');
    const handle = page.locator('[data-name-scrim] p').filter({ visible: true }).first();
    expect(await handle.getAttribute('style')).toContain('rgba(0, 0, 0, 0.65)');
    await expect(name).toHaveCSS('text-shadow', 'none');
    await expect(name).toHaveCSS('color', rgb(set.text));
    const halo = await handle.evaluate((n) => getComputedStyle(n).textShadow);
    expect(halo, `${id}: the handle's halo is the page's colour`).toContain(rgb(set.bg));
    expect(halo).not.toContain('rgba(0, 0, 0, 0.65)');
    // And both still read against what is behind them.
    const nameC = await contrastOf(page, '[data-name-moved]');
    expect(test.info().project.name === 'desktop' ? nameC.worst : nameC.p05, `${id}: name ${JSON.stringify(nameC)}`).toBeGreaterThanOrEqual(3);
    expect((await behindHeader(page, rgb(set.bg))).handle.lowest).toBeGreaterThanOrEqual(4.5);
  }
});
