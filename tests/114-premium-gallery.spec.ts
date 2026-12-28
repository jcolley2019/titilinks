// PREMIUM.TAB.1 — the Template Gallery's Premium tab: the Poster card, the Poster
// screen with its four examples, the try-on on the creator's own page, Apply, the
// Free side, and the downgraded page. Numbers below are the brief's parts.
//
//   3  the third tab (Layouts | Styles | Premium), its PRO pill only when the plan
//      is read and Free; two cards a row at every width; the card: one button,
//      the Musician picture in the viewer's language, "Poster", a chevron, one line
//   4  the Poster screen: back / "Poster" / close; the selected example large; the
//      four examples in one row; the note; the two-button footer and what its
//      right button is on each plan state
//   5  Preview: the creator's own page as visitors see it, wearing what Apply
//      would save, the bar pinned under it, and ZERO writes; Back returns to the
//      same example; the try-on ends when the hub opens another way, and on reload
//   1  Apply: the snapshot first, then ONE theme write, then the block writes
//   6  a page saved by Apply, under an owner without premium themes: the name at
//      3:1 and the handle at 4.5:1 against the pixels behind them
//
// FIXTURE MODEL (spec 112's). The battery account, read through patched rows: the
// page's theme, modes, blocks and items and the owner's plan are answered from the
// spec. No real write: every save is captured, applied to the spec's own rows and
// answered here; public pages abort every mutation. The clock is pinned to
// 1 March 2026. The Free side is a stubbed plan (as specs 83 and 111), never the
// free account, and no checkout call is ever made.

import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from './fixtures';
import { FIXTURE, PHOTO, clone, STORED_HEADER, lookHarness, panel, toast, panelSettled, sized, contrastOf, type Row, type FixtureBlock } from './helpers/look-harness';
import { buildPremiumThemeJson, premiumExampleById, premiumThemeById } from '../src/lib/premium-themes';

interface Pin {
  blocks: FixtureBlock[];
  /** The owner's plan as the editor reads it: an answer, no answer yet, or a failed read. */
  plan?: 'pro' | 'free' | 'loading' | 'error';
  lang?: 'en' | 'es';
  photo?: 'dark' | 'light';
  /** A page already saved by Apply with this example (the downgraded pages). */
  applied?: string;
  /** The colours a creator changed to after applying (the Design editor's own writes). */
  recolor?: { bg: string; text: string };
  /** The page colour of a page that was never given a premium theme. */
  bg?: string;
  /** A theme served exactly as given (what an Apply sent). */
  theme?: Row;
}

// A dark photo (a blue-grey room) and a light one (a pale studio floor behind the name).
const PHOTOS = {
  dark: fs.readFileSync(path.resolve(process.cwd(), 'src/assets/demo-media.webp')),
  light: fs.readFileSync(path.resolve(process.cwd(), 'src/assets/demo-photo-1.webp')),
};
const POSTER = premiumThemeById('cartel')!;

// The four examples, written out: [tint, ink] as the browser reports them.
const PAIRS = {
  musician: ['rgb(255, 214, 10)', 'rgb(10, 10, 10)', '#FFD60A', '#0A0A0A'],
  creator: ['rgb(255, 201, 220)', 'rgb(10, 10, 10)', '#FFC9DC', '#0A0A0A'],
  athlete: ['rgb(255, 90, 31)', 'rgb(10, 10, 10)', '#FF5A1F', '#0A0A0A'],
  shop: ['rgb(243, 233, 210)', 'rgb(23, 54, 43)', '#F3E9D2', '#17362B'],
} as const;
type ExampleId = keyof typeof PAIRS;
const EXAMPLES = Object.keys(PAIRS) as ExampleId[];
const GOLD = 'rgb(201, 165, 92)';
const OPTIONS = {
  photoTreatment: 'twoTone', namePlacement: 'photo', nameAlign: 'left', nameScale: 'poster',
  lettering: 'caps', roleLine: 'beside', iconsPlacement: 'beside',
};

/** What the app stores for a page nobody has styled: the Design editor's defaults
 *  and the Name hub's stored defaults (a white name, the #ffffff99 handle). */
/** The page before any premium theme: dark, gold buttons, a short line and a look of its own. */
function savedTheme(raw: unknown, pin: Pin) {
  if (pin.theme) return clone(pin.theme);
  const t = clone(raw && typeof raw === 'object' ? raw : {}) as Row;
  t.background = { type: 'solid', solid_color: pin.bg ?? '#0e0c09', gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0, source: null };
  t.buttons = { shape: 'rounded', fill_color: '#C9A55C', text_color: '#0e0c09', border_enabled: true, border_color: '#C9A55C', shadow_enabled: true, density: 'normal' };
  t.typography = { font: 'inter', text_color: '#ffffff' };
  t.auto_contrast = true;
  t.pageStyle = 'hero';
  t.pages = { enabled: false, page1: { style: 'hero', label: 'First' } };
  t.heroConfig = { fit: 'fill', posY: 25 };
  t.headerConfig = { ...STORED_HEADER };
  delete t.headerCardOrder;
  // The creator's own short line, and two options a premium theme replaces.
  t.look = { v: 1, options: { roleText: 'Your City', nameAlign: 'right', saveContact: 'off' } };
  if (pin.bg) delete t.look;
  t.header = { ...(t.header || {}), image_url: PHOTO };
  if (!pin.applied) return t;
  const built: Row = buildPremiumThemeJson(t, POSTER, premiumExampleById(POSTER, pin.applied), 'page1');
  if (pin.recolor) {
    built.background = { ...built.background, solid_color: pin.recolor.bg };
    built.typography = { ...built.typography, text_color: pin.recolor.text };
    built.buttons = { ...built.buttons, fill_color: '#C9A55C', text_color: '#0e0c09' };
  }
  return built;
}
const { openPublic, openCanvas } = lookHarness<Pin>({ savedTheme, photo: (pin) => PHOTOS[pin.photo ?? 'dark'] });

// ── The page ────────────────────────────────────────────────────────────────
const blocks = (): FixtureBlock[] => [
  { type: 'social_links', items: [['Instagram', 'https://instagram.com/fixture'], ['TikTok', 'https://tiktok.com/@fixture'], ['YouTube', 'https://youtube.com/@fixture'], ['Facebook', 'https://facebook.com/fixture']].map(([label, url]) => ({ label, url })) },
  { type: 'text', title: { heading: '', body: 'New things this week\nOn every page', display: 'ticker' } },
  // Saved as plain cards with a heading: Apply adds the numbered-list style and keeps the heading.
  { type: 'links', title: { heading: 'My links' }, items: [
    { label: 'Main Link', url: `${FIXTURE}/main`, badge: 'New', subtitle: 'A short line about it', image_url: PHOTO, style_json: { card: 'featured' } },
    { label: 'First Link', url: `${FIXTURE}/one`, badge: 'Open' },
    { label: 'Second Link', url: `${FIXTURE}/two`, badge: 'Shop' },
  ] },
  { type: 'events', title: { cleanupDays: 30 }, items: [
    { label: 'First Place', subtitle: 'Venue Name', url: `${FIXTURE}/t1`, starts_at: '2026-03-14T21:00:00+00:00', style_json: { venue: 'Venue Name' } },
    { label: 'Second Place', subtitle: 'Venue Name', url: `${FIXTURE}/t2`, starts_at: '2026-03-21T21:00:00+00:00', style_json: { venue: 'Venue Name' } },
  ] },
];
const page0 = (more: Partial<Pin> = {}): Pin => ({ blocks: blocks(), ...more });

// ── Reading the screen ──────────────────────────────────────────────────────
const phone = (page: Page, width: number) => page.setViewportSize({ width, height: width === 360 ? 780 : width === 430 ? 932 : 844 });
const bar = (page: Page) => page.getByTestId('premium-tryon-bar').filter({ visible: true });
const action = (page: Page, where: ReturnType<typeof panel>) => where.getByTestId('premium-action');

const WORDS = {
  en: {
    gallery: 'Template Gallery', tabs: ['Layouts', 'Styles', 'Premium'], desc: 'Big name, two-color photo', examples: 'Examples',
    names: { musician: 'Musician', creator: 'Creator', athlete: 'Athlete', shop: 'Shop' },
    note: 'Tap an example to try its colors on your page. Your own photo, links and words stay, and you can change the colors anytime in Design.',
    preview: 'Preview', apply: 'Apply', upgrade: 'Upgrade to Pro', back: 'Back',
    trying: 'Trying Poster on your page. Nothing is saved yet.',
    applied: 'Poster applied — backup saved in Snapshots', backup: 'Before template: Poster',
    planError: "Couldn't check your plan. Try again.", design: 'Customize Profile',
  },
  es: {
    gallery: 'Galería de plantillas', tabs: ['Diseños', 'Estilos', 'Premium'], desc: 'Nombre grande, foto a dos colores', examples: 'Ejemplos',
    names: { musician: 'Músico', creator: 'Creadora', athlete: 'Atleta', shop: 'Tienda' },
    note: 'Toca un ejemplo para probar sus colores en tu página. Tu foto, tus enlaces y tus textos se quedan, y puedes cambiar los colores cuando quieras en Personaliza tu perfil.',
    preview: 'Vista previa', apply: 'Aplicar', upgrade: 'Mejorar a Pro', back: 'Volver',
    trying: 'Probando Poster en tu página. Aún no se guarda nada.',
    applied: 'Se aplicó Poster — copia de seguridad guardada en Instantáneas', backup: 'Antes de la plantilla: Poster',
    planError: 'No pudimos comprobar tu plan. Inténtalo de nuevo.', design: 'Personaliza tu perfil',
  },
} as const;
type Lang = keyof typeof WORDS;

/** Edit Profile → Template Gallery. */
async function openGallery(page: Page, lang: Lang) {
  await page.getByRole('button', { name: /^(Edit Profile|Editar perfil)$/ }).filter({ visible: true }).first().click();
  await panelSettled(page);
  await panel(page).getByRole('button', { name: WORDS[lang].gallery }).first().click();
  await expect(panel(page).getByTestId('gallery-tab-layouts')).toBeVisible({ timeout: 15_000 });
}
/** … → Premium → the Poster card → the Poster screen. */
async function openPoster(page: Page, lang: Lang) {
  await openGallery(page, lang);
  await panel(page).getByTestId('gallery-tab-premium').click();
  await panel(page).getByTestId('premium-card-cartel').click();
  await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
  await expect.poll(() => panel(page).getByTestId('premium-large-picture').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(480);
}

/** The page view that is on screen (the phone column, or the computer stage's frame), read in one go. */
const view = (page: Page) => page.evaluate(() => {
  const vis = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((n) => n.getBoundingClientRect().width > 0);
  const box = (el: Element | null | undefined) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  /** The first paint behind an element: its own background, or the nearest ancestor's. */
  const paintBehind = (el: Element | null | undefined) => {
    for (let n = el ?? null; n; n = n.parentElement) {
      const bg = getComputedStyle(n).backgroundColor;
      if (bg && !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(bg)) return bg;
    }
    return null;
  };
  const name = vis('[data-name-moved]')[0] ?? vis('[data-name-scrim] h1')[0];
  const strip = vis('.text-strip')[0];
  const tryBar = vis('[data-testid="premium-tryon-bar"]')[0];
  const frame = vis('[data-testid="device-frame"]')[0];
  const barButtons = tryBar ? [...tryBar.querySelectorAll('button')] : [];
  return {
    theme: vis('[data-look-theme]')[0]?.getAttribute('data-look-theme') ?? null,
    name: name ? { moved: name.hasAttribute('data-name-moved'), color: getComputedStyle(name).color, caps: getComputedStyle(name).textTransform, family: getComputedStyle(name).fontFamily } : null,
    stripText: strip ? getComputedStyle(strip.querySelector('.text-strip-text')!).color : null,
    pageColor: paintBehind(strip?.parentElement),
    featured: vis('.featured-link')[0] ? getComputedStyle(vis('.featured-link')[0]).backgroundColor : null,
    numbered: vis('[data-link-style="index"]').length,
    dates: vis('.dates-head').length,
    twoTone: vis('[data-photo-tint]').length,
    // Edit chrome: the type-in-place handle field exists only on the edit canvas.
    editing: vis('input[placeholder^="@"]').length > 0,
    bar: tryBar ? {
      box: box(tryBar)!, bg: getComputedStyle(tryBar).backgroundColor, rule: getComputedStyle(tryBar).borderTopWidth,
      line: tryBar.querySelector('p')!.textContent, lineAlign: getComputedStyle(tryBar.querySelector('p')!).textAlign,
      bold: tryBar.querySelector('p span')?.textContent ?? null,
      buttons: barButtons.map((b) => ({ text: b.textContent, box: box(b)!, kind: b.getAttribute('data-kind'), lock: !!b.querySelector('svg') })),
      inFrame: !!frame?.contains(tryBar),
    } : null,
    frame: box(frame),
    view: { width: window.innerWidth, height: window.innerHeight },
    sideScroll: document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth,
  };
});

/** The Poster screen in the panel, read in one go. */
const screen = (page: Page) => panel(page).evaluate((root) => {
  const q = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const box = (el: Element | null | undefined) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  const large = q<HTMLImageElement>('[data-testid="premium-large-picture"]')!;
  const examples = [...root.querySelectorAll<HTMLElement>('[data-testid^="premium-example-"]')];
  const scroller = q('.overflow-y-auto')!;
  const footer = q('[data-testid="premium-preview"]')!.parentElement!;
  const act = q<HTMLButtonElement>('[data-testid="premium-action"]')!;
  const header = root.firstElementChild!;
  return {
    panel: box(root)!,
    title: header.querySelector('h2')?.textContent ?? null,
    headerButtons: header.querySelectorAll('button').length,
    large: { box: box(large)!, src: large.currentSrc || large.src, example: large.getAttribute('data-example'), radius: getComputedStyle(large).borderRadius, loaded: large.complete && large.naturalWidth > 0 },
    label: scroller.querySelector('[data-testid="premium-examples"]')!.previousElementSibling!.textContent,
    examples: examples.map((b) => {
      const img = b.querySelector('img')!;
      const word = b.querySelector('span')!;
      return {
        id: b.getAttribute('data-testid')!.replace('premium-example-', ''), pressed: b.getAttribute('aria-pressed'),
        box: box(b)!, border: getComputedStyle(b).borderTopColor, picture: box(img)!, src: img.currentSrc || img.src,
        natural: [img.naturalWidth, img.naturalHeight], fit: getComputedStyle(img).objectFit, anchor: getComputedStyle(img).objectPosition,
        name: word.textContent, nameColor: getComputedStyle(word).color, cut: word.scrollWidth > word.clientWidth + 1,
      };
    }),
    note: scroller.querySelector('[data-testid="premium-examples"]')!.nextElementSibling!.textContent,
    footer: { box: box(footer)!, sticky: getComputedStyle(footer).position },
    preview: q('[data-testid="premium-preview"]')!.textContent,
    action: { text: act.textContent, kind: act.getAttribute('data-kind'), disabled: act.disabled, lock: !!act.querySelector('svg'), box: box(act)! },
    // Nothing wider than the panel: no sideways scroll.
    overflow: scroller.scrollWidth - scroller.clientWidth,
    widest: Math.max(...[...scroller.querySelectorAll('*')].map((n) => n.getBoundingClientRect().right)),
  };
});

test.describe.configure({ timeout: 180_000 });
test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); });

// ════════════════════════════════════════════════════════════════════════════
// Parts 3 and 4: the tab, the card, the Poster screen — EN and ES, 360, 390, 1440
// ════════════════════════════════════════════════════════════════════════════

for (const lang of ['en', 'es'] as const) {
  for (const width of [360, 390, 1440]) {
    test(`${lang} ${width}: the Premium tab, the Poster card, the Poster screen and each example (Pro)`, async ({ page }) => {
      const W = WORDS[lang];
      await sized(page, width);
      const canvas = await openCanvas(page, page0({ lang }));
      const mark = canvas.wire.length;
      await openGallery(page, lang);
      await panelSettled(page);

      // 3.1 Three tabs in one control, the same height, and no pill on Pro.
      const tabs = await panel(page).locator('[data-testid^="gallery-tab-"]').evaluateAll((els) => els.map((el) => ({
        id: el.getAttribute('data-testid'), text: el.textContent, height: el.getBoundingClientRect().height, top: el.getBoundingClientRect().top,
        sameControl: el.parentElement === els[0].parentElement, pill: !!el.querySelector('[data-testid="plan-lock-tag"]'),
      })));
      expect(tabs.map((tab) => tab.id)).toEqual(['gallery-tab-layouts', 'gallery-tab-styles', 'gallery-tab-premium']);
      expect(tabs.map((tab) => tab.text)).toEqual([...W.tabs]);
      expect(tabs.every((tab) => tab.sameControl && !tab.pill && Math.abs(tab.height - tabs[0].height) < 0.5 && Math.abs(tab.top - tabs[0].top) < 0.5)).toBe(true);

      // 3.2 Its body: no category chips, two cards a row at every width; Poster, Sheet (SHEET.LOOK.1), Ticket (TICKET.LOOK.1), Credits (CREDITS.LOOK.1), then Showcase (SHOWCASE.LOOK.1).
      await panel(page).getByTestId('gallery-tab-premium').click();
      const grid = panel(page).getByTestId('premium-grid');
      await expect(grid).toBeVisible();
      await expect(panel(page).getByTestId('tpl-layout-card')).toHaveCount(0);
      const body = await grid.evaluate((el) => ({
        columns: getComputedStyle(el).gridTemplateColumns.split(' ').length, cards: el.children.length,
        before: el.previousElementSibling?.querySelector('[data-testid^="gallery-tab-"]') ? 'tabs' : el.previousElementSibling?.tagName,
      }));
      expect(body).toEqual({ columns: 2, cards: 6, before: 'tabs' });

      // 3.3 The card: ONE button — the Musician picture in the viewer's language (9:16), "Poster",
      // a chevron at the end of the same row, one truncated line. No pill on Pro, no Apply of its own.
      const card = panel(page).getByTestId('premium-card-cartel');
      await expect.poll(() => card.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(480);
      await card.hover();
      const c = await card.evaluate((el) => {
        const img = el.querySelector('img')!;
        const [row, line] = [...el.querySelectorAll(':scope > span > span')] as HTMLElement[];
        const name = row.querySelector('span')!;
        const chevron = row.querySelector('svg')!;
        return {
          tag: el.tagName, buttons: el.querySelectorAll('button').length, src: img.currentSrc || img.src,
          picture: img.getBoundingClientRect().width / img.getBoundingClientRect().height, natural: [img.naturalWidth, img.naturalHeight],
          name: name.textContent, sameRow: Math.abs((name.getBoundingClientRect().top + name.getBoundingClientRect().bottom) / 2 - (chevron.getBoundingClientRect().top + chevron.getBoundingClientRect().bottom) / 2) < 3,
          chevronLast: row.lastElementChild === chevron, pill: !!el.querySelector('[data-testid="plan-lock-tag"]'),
          line: line.textContent, ellipsis: getComputedStyle(line).textOverflow, oneLine: getComputedStyle(line).whiteSpace,
          width: el.getBoundingClientRect().width, grid: el.parentElement!.getBoundingClientRect().width,
        };
      });
      expect(c.tag).toBe('BUTTON');
      expect(c.buttons).toBe(0);
      expect(c.src).toMatch(new RegExp(`poster-musician-${lang}[-.\\w]*\\.webp`));
      expect(c.natural).toEqual([480, 854]);
      expect(Math.abs(c.picture - 9 / 16)).toBeLessThan(0.01);
      expect(c).toMatchObject({ name: 'Poster', sameRow: true, chevronLast: true, pill: false, line: W.desc, ellipsis: 'ellipsis', oneLine: 'nowrap' });
      // Two a row: the card is half the grid, less the gap.
      expect(Math.abs(c.width - (c.grid - 12) / 2)).toBeLessThan(1);
      await expect(panel(page).getByTestId('tpl-card-bar')).toHaveCount(0);
      await expect(panel(page).getByTestId('tpl-touch-apply')).toHaveCount(0);

      // 4.1 A tap opens the Poster screen: back, "Poster", close.
      await card.click();
      await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
      await expect.poll(() => panel(page).getByTestId('premium-large-picture').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(480);
      await expect.poll(() => panel(page).locator('[data-testid^="premium-example-"] img').evaluateAll((imgs) => imgs.every((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth === 480))).toBe(true);
      let s = await screen(page);
      expect(s.title).toBe('Poster');
      expect(s.headerButtons).toBe(2);

      // 4.2 The selected example large: 218 by 392, corners 18, centred. Musician on opening.
      expect(s.large.example).toBe('musician');
      expect(s.large.src).toMatch(new RegExp(`poster-musician-${lang}[-.\\w]*\\.webp`));
      expect([s.large.box.width, s.large.box.height]).toEqual([218, 392]);
      expect(s.large.radius).toBe('18px');
      expect(Math.abs((s.large.box.left + s.large.box.right) / 2 - (s.panel.left + s.panel.right) / 2)).toBeLessThan(1);
      // "Examples", then the four in ONE row, each name under its picture.
      expect(s.label).toBe(W.examples);
      expect(s.examples.map((e) => e.id)).toEqual(EXAMPLES);
      expect(s.examples.map((e) => e.name)).toEqual(EXAMPLES.map((id) => W.names[id]));
      expect(new Set(s.examples.map((e) => Math.round(e.box.top))).size).toBe(1);
      expect(s.examples.every((e) => !e.cut && e.box.top >= s.large.box.bottom)).toBe(true);
      // PREMIUM.TAB.1a: no example picture is cropped on its left or right, at any width.
      // The box's height follows its width (341:600; 150 tall in the 420 panel), the
      // picture is anchored to the top, and only its bottom may be cut.
      for (const e of s.examples) {
        expect(e.natural).toEqual([480, 854]);
        expect([e.fit, e.anchor]).toEqual(['cover', '50% 0%']);
        // "cover" paints the picture at the larger of the two scales.
        const scale = Math.max(e.picture.width / e.natural[0], e.picture.height / e.natural[1]);
        expect(e.natural[0] * scale - e.picture.width, `${e.id}: cut on its sides`).toBeLessThan(0.5);
        expect(e.natural[1] * scale).toBeGreaterThanOrEqual(e.picture.height);
        // …and the box itself is whole inside its button, which clips.
        expect(e.picture.left).toBeGreaterThanOrEqual(e.box.left);
        expect(e.picture.right).toBeLessThanOrEqual(e.box.right);
        expect(Math.abs(e.picture.height - e.picture.width * 600 / 341)).toBeLessThan(0.5);
        if (width === 1440) expect(Math.abs(e.picture.height - 150)).toBeLessThan(0.5);
      }
      expect(s.examples.every((e, i) => new RegExp(`poster-${EXAMPLES[i]}-${lang}[-.\\w]*\\.webp`).test(e.src))).toBe(true);
      // The selected one: the gold border and the gold name. Only it.
      expect(s.examples.map((e) => [e.pressed, e.border === GOLD, e.nameColor === GOLD])).toEqual([['true', true, true], ['false', false, false], ['false', false, false], ['false', false, false]]);
      expect(s.note).toBe(W.note);
      // 4.3 The two-button footer, pinned to the panel's bottom: Preview, and Apply on Pro.
      expect(s.footer.sticky).toBe('sticky');
      expect(Math.abs(s.footer.box.bottom - s.panel.bottom)).toBeLessThan(1);
      expect(s.preview).toBe(W.preview);
      expect(s.action).toMatchObject({ text: W.apply, kind: 'apply', disabled: false, lock: false });
      // Nothing is wider than the panel (the row of four fits at 360).
      expect(s.overflow).toBeLessThanOrEqual(0);
      expect(s.widest).toBeLessThanOrEqual(s.panel.right + 0.5);

      // Choosing each example: the large picture, the border and the name follow.
      for (const id of [...EXAMPLES].reverse()) {
        await panel(page).getByTestId(`premium-example-${id}`).click();
        await expect(panel(page).getByTestId('premium-large-picture')).toHaveAttribute('data-example', id);
        // (The border and the name fade to gold: read them once they have arrived.)
        await expect.poll(async () => (await screen(page)).examples.filter((e) => e.border === GOLD && e.nameColor === GOLD).map((e) => e.id)).toEqual([id]);
        s = await screen(page);
        expect(s.large.src).toMatch(new RegExp(`poster-${id}-${lang}[-.\\w]*\\.webp`));
        expect(s.examples.filter((e) => e.pressed === 'true').map((e) => e.id)).toEqual([id]);
      }

      // 4.1 Back goes to the Template Gallery with the Premium tab selected.
      await panel(page).getByTestId('premium-screen-back').click();
      await expect(panel(page).getByTestId('premium-grid')).toBeVisible();
      await expect(panel(page).getByRole('heading', { name: W.gallery })).toBeVisible();
      // Looking is free: nothing was sent.
      expect(canvas.wire.slice(mark)).toEqual([]);
      expect(canvas.sent).toEqual([]);
    });
  }
}

// ════════════════════════════════════════════════════════════════════════════
// Part 5: Preview on the creator's own page
// ════════════════════════════════════════════════════════════════════════════

for (const lang of ['en', 'es'] as const) {
  for (const width of [360, 390, 1440]) {
    test(`${lang} ${width}: Preview — the page wears the example, the bar is pinned under it, nothing is sent; Back returns to the same example`, async ({ page }) => {
      const W = WORDS[lang];
      await sized(page, width);
      const canvas = await openCanvas(page, page0({ lang }));
      const mark = canvas.wire.length;
      // Before: the creator's own dark page, on the edit canvas.
      const before = await view(page);
      expect(before).toMatchObject({ theme: null, editing: true, bar: null, numbered: 0, dates: 0, twoTone: 0 });

      await openPoster(page, lang);
      await panel(page).getByTestId('premium-example-creator').click();
      await panel(page).getByTestId('premium-preview').click();
      // 5.1 The panel closes, and the page is the visitor view wearing the example: theme and block changes both.
      await expect(panel(page)).toHaveCount(0, { timeout: 15_000 });
      await expect(bar(page)).toBeVisible();
      const [tint, ink] = PAIRS.creator;
      await expect.poll(async () => (await view(page)).theme, { timeout: 15_000 }).toBe('cartel');
      await expect.poll(async () => (await view(page)).dates).toBe(1);
      const v = await view(page);
      expect(v.editing).toBe(false);
      expect(v.name).toMatchObject({ moved: true, color: tint, caps: 'uppercase' });
      expect(v.name!.family).toContain('Barlow Condensed');
      expect(v).toMatchObject({ pageColor: tint, stripText: ink, featured: ink, twoTone: 1 });
      expect(v.numbered).toBeGreaterThan(0);
      // 5.3 The bar: pinned to the bottom of the page view, #0e0c09, a top rule, one centred line, two buttons.
      const b = v.bar!;
      expect(b).toMatchObject({ bg: 'rgb(14, 12, 9)', rule: '1px', line: W.trying, lineAlign: 'center', bold: 'Poster' });
      expect(b.buttons.map((x) => [x.text, x.kind])).toEqual([[W.back, null], [W.apply, 'apply']]);
      if (width === 1440) {
        // Inside the bottom of the phone frame, its buttons clear of the frame's round corners.
        const f = v.frame!;
        expect(b.inFrame).toBe(true);
        expect(Math.abs(b.box.bottom - f.bottom)).toBeLessThan(1.5);
        expect(Math.abs(b.box.left - f.left)).toBeLessThan(1.5);
        expect(Math.abs(b.box.width - f.width)).toBeLessThan(1.5);
        const r = 44 * (f.width / 402); // the frame's corner radius, at the stage's scale (iPhone 17 Pro, 402 wide)
        const clear = (x: number, y: number, cx: number) => y <= f.bottom - r || Math.hypot(x - cx, y - (f.bottom - r)) <= r;
        expect(clear(b.buttons[0].box.left, b.buttons[0].box.bottom, f.left + r)).toBe(true);
        expect(clear(b.buttons[1].box.right, b.buttons[1].box.bottom, f.right - r)).toBe(true);
      } else {
        // The bottom of the screen, edge to edge.
        expect(b.inFrame).toBe(false);
        expect(Math.abs(b.box.bottom - v.view.height)).toBeLessThan(1);
        expect(b.box.left).toBe(0);
        expect(b.box.width).toBe(v.view.width);
        expect(v.sideScroll).toBe(0);
      }
      // …and ZERO writes left the browser.
      expect(canvas.wire.slice(mark)).toEqual([]);
      expect(canvas.sent).toEqual([]);

      // Back reopens the Poster screen with the same example, and the page shows what is saved.
      await page.getByTestId('premium-tryon-back').filter({ visible: true }).click();
      await panelSettled(page);
      await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
      await expect(panel(page).getByTestId('premium-example-creator')).toHaveAttribute('aria-pressed', 'true');
      await expect(panel(page).getByTestId('premium-large-picture')).toHaveAttribute('data-example', 'creator');
      await expect(bar(page)).toHaveCount(0);
      expect(await view(page)).toMatchObject({ theme: null, editing: true, bar: null, numbered: 0, dates: 0 });

      // 5.4 The try-on also ends when the hub is opened any other way: Preview again, then Edit Profile.
      await panel(page).getByTestId('premium-preview').click();
      await expect(panel(page)).toHaveCount(0, { timeout: 15_000 });
      await expect(bar(page)).toBeVisible();
      await page.getByRole('button', { name: /^(Edit Profile|Editar perfil)$/ }).filter({ visible: true }).first().click();
      await panelSettled(page);
      await expect(bar(page)).toHaveCount(0);
      // The hub is on its own first screen, not on the Poster screen.
      await expect(panel(page).getByTestId('premium-theme-screen')).toHaveCount(0);
      await expect(panel(page).getByRole('button', { name: W.gallery }).first()).toBeVisible();
      expect(await view(page)).toMatchObject({ theme: null, editing: true });
      expect(canvas.wire.slice(mark)).toEqual([]);
      expect(canvas.sent).toEqual([]);
    });
  }
}

test('a try-on does not survive a reload', async ({ page }) => {
  await sized(page, test.info().project.name === 'mobile' ? 390 : 1440);
  const canvas = await openCanvas(page, page0());
  await openPoster(page, 'en');
  await panel(page).getByTestId('premium-preview').click();
  await expect(bar(page)).toBeVisible();
  await expect.poll(async () => (await view(page)).theme).toBe('cartel');
  await page.reload();
  await expect(page.locator('input[placeholder^="@"]').filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  await expect(bar(page)).toHaveCount(0);
  expect(await view(page)).toMatchObject({ theme: null, editing: true, bar: null });
  expect(canvas.sent).toEqual([]);
});

// ════════════════════════════════════════════════════════════════════════════
// Part 1: Apply — the snapshot, then one theme write, then the block writes
// ════════════════════════════════════════════════════════════════════════════

for (const lang of ['en', 'es'] as const) {
  for (const width of [360, 390, 1440]) {
    // Both doors: the Poster screen's own button, and the try-on bar's (at 390).
    const door = width === 390 ? 'the try-on bar' : 'the Poster screen';
    test(`${lang} ${width}: Apply from ${door} — the snapshot first, one theme write, then the two block titles`, async ({ page }) => {
      const W = WORDS[lang];
      await sized(page, width);
      const canvas = await openCanvas(page, page0({ lang }));
      const mark = canvas.wire.length;
      await openPoster(page, lang);
      await panel(page).getByTestId('premium-example-athlete').click();
      if (width === 390) {
        await panel(page).getByTestId('premium-preview').click();
        await expect(bar(page)).toBeVisible();
        await bar(page).getByTestId('premium-action').click();
      } else {
        await action(page, panel(page)).click();
      }
      await expect(toast(page).filter({ hasText: W.applied })).toBeVisible({ timeout: 20_000 });
      // The panel closes (or the try-on ends), and the creator sees the page: saved, on the edit canvas.
      await expect(panel(page)).toHaveCount(0, { timeout: 15_000 });
      await expect(bar(page)).toHaveCount(0);
      await expect.poll(async () => (await view(page)).theme, { timeout: 20_000 }).toBe('cartel');

      // The order, across every table: the backup, ONE theme write, the block titles. Nothing else.
      expect(canvas.sent.map((s) => `${s.method} ${s.table}`)).toEqual(['POST profile_snapshots', 'PATCH pages', 'PATCH blocks', 'PATCH blocks']);
      expect(canvas.wire.slice(mark)).toEqual(['POST /rest/v1/profile_snapshots', 'PATCH /rest/v1/pages', 'PATCH /rest/v1/blocks', 'PATCH /rest/v1/blocks']);
      const [snapshot, themeWrite, ...titles] = canvas.sent;

      // The backup: an auto snapshot named from the existing key, holding the page as it WAS.
      const raw = canvas.raw();
      expect(snapshot.body).toMatchObject({ name: W.backup, kind: 'auto' });
      expect(snapshot.body.payload.theme_json).toEqual(raw);

      // The theme, by value.
      const [, , tintHex, inkHex] = PAIRS.athlete;
      const written = themeWrite.body.theme_json;
      expect(Object.keys(themeWrite.body)).toEqual(['theme_json']);
      // The options are REPLACED (the saved nameAlign and saveContact are gone); only the creator's short line is kept.
      expect(written.look).toEqual({ v: 1, theme: 'cartel', options: { ...OPTIONS, roleText: 'Your City' } });
      expect(written.typography).toEqual({ font: 'barlow', text_color: inkHex, display_font: 'barlow', font_everywhere: true });
      expect(written.background).toEqual({ ...raw.background, type: 'solid', solid_color: tintHex, gradient_css: '', image_url: '', source: null });
      expect(written.buttons).toEqual({ ...raw.buttons, fill_color: inkHex, text_color: tintHex });
      expect(written.pages).toEqual({ ...raw.pages, page1: { ...raw.pages.page1, style: 'hero' } });
      // Everything else is exactly as it was.
      const rest = (t: Row) => Object.fromEntries(Object.entries(t).filter(([k]) => !['look', 'typography', 'background', 'buttons', 'pages'].includes(k)));
      expect(rest(written)).toEqual(rest(raw));
      expect(written.headerConfig).toEqual(STORED_HEADER);

      // The blocks: the links block's title gets the numbered list, the events block's the dates list; their other keys stay.
      const byType = (type: string) => canvas.blocks.find((b) => b.type === type && b.is_enabled)!;
      expect(titles.map((s) => [s.id, s.body])).toEqual([
        [byType('links').id, { title: JSON.stringify({ heading: 'My links', display: 'index' }) }],
        [byType('events').id, { title: JSON.stringify({ cleanupDays: 30, display: 'ledger' }) }],
      ]);
      // The page now shows it.
      const v = await view(page);
      expect(v.name).toMatchObject({ color: PAIRS.athlete[0], caps: 'uppercase' });
    });
  }
}

test('what Apply sent, read back by a visitor, is the Poster page in the example\'s colours', async ({ page }) => {
  await phone(page, 390);
  const canvas = await openCanvas(page, page0());
  await openPoster(page, 'en');
  await panel(page).getByTestId('premium-example-shop').click();
  await action(page, panel(page)).click();
  await expect(toast(page).filter({ hasText: WORDS.en.applied })).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => canvas.sent.length).toBe(4);
  // The page read is fulfilled with the theme the Apply sent, and the blocks as its writes left them.
  const theme = canvas.sent.find((s) => s.table === 'pages')!.body.theme_json;
  const written = blocks().map((b) => ({ ...b, title: canvas.blocks.find((row) => row.type === b.type)!.title }));
  await openPublic(page, { blocks: written, theme, plan: 'pro' });
  const [tint, ink] = PAIRS.shop;
  const v = await view(page);
  expect(v).toMatchObject({ theme: 'cartel', pageColor: tint, stripText: ink, featured: ink, twoTone: 1, dates: 1, sideScroll: 0 });
  expect(v.numbered).toBeGreaterThan(0);
  expect(v.name).toMatchObject({ moved: true, color: tint, caps: 'uppercase' });
  expect(v.name!.family).toContain('Barlow Condensed');
});

// ════════════════════════════════════════════════════════════════════════════
// The Free side (a stubbed plan)
// ════════════════════════════════════════════════════════════════════════════

for (const lang of ['en', 'es'] as const) {
  for (const width of [360, 390, 1440]) {
    // Both doors again: Upgrade to Pro on the Poster screen (360), and on the try-on bar.
    test(`${lang} ${width}: a Free creator — the PRO pill on the tab and the card, the same preview, Upgrade to Pro, nothing sent`, async ({ page }) => {
      const W = WORDS[lang];
      await sized(page, width);
      const canvas = await openCanvas(page, page0({ lang, plan: 'free' }));
      const mark = canvas.wire.length;
      await openGallery(page, lang);
      await panelSettled(page);

      // 3.1 The pill sits after the word inside the tab, and the tab keeps the others' height.
      const tabs = await panel(page).locator('[data-testid^="gallery-tab-"]').evaluateAll((els) => els.map((el) => {
        const pill = el.querySelector('[data-testid="plan-lock-tag"]');
        const r = el.getBoundingClientRect();
        return {
          text: el.firstChild?.textContent, height: r.height, top: r.top, left: r.left, right: r.right,
          pill: pill ? { text: pill.textContent!.trim(), left: pill.getBoundingClientRect().left, right: pill.getBoundingClientRect().right, last: el.lastElementChild === pill } : null,
          inside: el.scrollWidth <= el.clientWidth, control: el.parentElement!.getBoundingClientRect().right,
        };
      }));
      expect(tabs.map((tab) => tab.text)).toEqual([...W.tabs]);
      expect(tabs.map((tab) => !!tab.pill)).toEqual([false, false, true]);
      expect(tabs[2].pill).toMatchObject({ text: 'PRO', last: true });
      expect(tabs.every((tab) => Math.abs(tab.height - tabs[0].height) < 0.5 && Math.abs(tab.top - tabs[0].top) < 0.5 && tab.inside)).toBe(true);
      // The pill is inside its tab, and the three tabs fill the control with nothing cut off (360 included).
      expect(tabs[2].pill!.left).toBeGreaterThan(tabs[2].left);
      expect(tabs[2].pill!.right).toBeLessThanOrEqual(tabs[2].right);
      expect(tabs[2].right).toBeLessThanOrEqual(tabs[2].control + 0.5);
      expect(tabs[0].right).toBeLessThanOrEqual(tabs[1].left + 0.5);
      expect(tabs[1].right).toBeLessThanOrEqual(tabs[2].left + 0.5);

      // 3.3 The card carries the pill too, between "Poster" and the chevron.
      await panel(page).getByTestId('gallery-tab-premium').click();
      const card = panel(page).getByTestId('premium-card-cartel');
      const order = await card.evaluate((el) => [...el.querySelector(':scope > span > span')!.children].map((n) => (n.getAttribute('data-testid') === 'plan-lock-tag' ? 'pill' : n.tagName === 'svg' ? 'chevron' : n.textContent)));
      expect(order).toEqual(['Poster', 'pill', 'chevron']);
      const fits = await card.evaluate((el) => { const row = el.querySelector(':scope > span > span') as HTMLElement; return row.scrollWidth <= row.clientWidth && row.getBoundingClientRect().right <= el.getBoundingClientRect().right; });
      expect(fits).toBe(true);

      // 4.3 The screen's right button: a lock and "Upgrade to Pro".
      await card.click();
      await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
      const s = await screen(page);
      expect(s.action).toMatchObject({ text: W.upgrade, kind: 'upgrade', disabled: false, lock: true });
      expect(s.preview).toBe(W.preview);
      expect(s.overflow).toBeLessThanOrEqual(0);
      expect(s.widest).toBeLessThanOrEqual(s.panel.right + 0.5);
      // The two footer buttons share the row, neither cut off.
      expect(s.action.box.right).toBeLessThanOrEqual(s.panel.right - 15);

      if (width !== 360) {
        // 5.2 A Free creator gets the SAME preview: the look itself, not the fallback.
        await panel(page).getByTestId('premium-example-shop').click();
        await panel(page).getByTestId('premium-preview').click();
        await expect(panel(page)).toHaveCount(0, { timeout: 15_000 });
        await expect.poll(async () => (await view(page)).theme, { timeout: 15_000 }).toBe('cartel');
        const v = await view(page);
        expect(v.name).toMatchObject({ moved: true, color: PAIRS.shop[0], caps: 'uppercase' });
        expect(v).toMatchObject({ pageColor: PAIRS.shop[0], stripText: PAIRS.shop[1], featured: PAIRS.shop[1], twoTone: 1, dates: 1, editing: false });
        expect(v.numbered).toBeGreaterThan(0);
        // The bar's right button is the same one.
        expect(v.bar!.line).toBe(W.trying);
        expect(v.bar!.buttons.map((x) => [x.text, x.kind, x.lock])).toEqual([[W.back, null, false], [W.upgrade, 'upgrade', true]]);
        expect(v.sideScroll).toBe(0);
        await bar(page).getByTestId('premium-action').click();
      } else {
        await action(page, panel(page)).click();
      }
      // Upgrade to Pro: the upgrade page. Nothing was written, and no checkout was started.
      await expect(page).toHaveURL(/\/dashboard\/upgrade$/, { timeout: 15_000 });
      expect(canvas.sent).toEqual([]);
      expect(canvas.wire.slice(mark)).toEqual([]);
      expect(canvas.checkouts()).toBe(0);
    });
  }
}

// ════════════════════════════════════════════════════════════════════════════
// The plan still loading, and a failed plan read
// ════════════════════════════════════════════════════════════════════════════

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: while the plan loads — no pill anywhere, and Apply is disabled`, async ({ page }) => {
    await phone(page, 390);
    const canvas = await openCanvas(page, page0({ lang, plan: 'loading' }));
    await openGallery(page, lang);
    await expect(panel(page).getByTestId('gallery-tab-premium')).toHaveText(WORDS[lang].tabs[2]);
    await panel(page).getByTestId('gallery-tab-premium').click();
    await expect(panel(page).getByTestId('premium-card-cartel')).toBeVisible();
    await expect(panel(page).getByTestId('plan-lock-tag')).toHaveCount(0);
    await panel(page).getByTestId('premium-card-cartel').click();
    const s = await screen(page);
    expect(s.action).toMatchObject({ text: WORDS[lang].apply, kind: 'apply', disabled: true, lock: false });
    // A disabled button does nothing.
    await action(page, panel(page)).click({ force: true });
    expect(canvas.sent).toEqual([]);
  });

  test(`${lang}: a failed plan read — no pill, Apply says so, reads the plan again and writes nothing`, async ({ page }) => {
    const W = WORDS[lang];
    await phone(page, 390);
    const canvas = await openCanvas(page, page0({ lang, plan: 'error' }));
    const mark = canvas.wire.length;
    await openGallery(page, lang);
    await panel(page).getByTestId('gallery-tab-premium').click();
    await panel(page).getByTestId('premium-card-cartel').click();
    await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
    // The read and its retries all fail; until the last one does the button is the loading one.
    await expect(action(page, panel(page))).toBeEnabled({ timeout: 30_000 });
    const s = await screen(page);
    expect(s.action).toMatchObject({ text: W.apply, kind: 'apply', disabled: false, lock: false });
    await expect(panel(page).getByTestId('plan-lock-tag')).toHaveCount(0);
    const readsBefore = canvas.planReads();
    await action(page, panel(page)).click();
    await expect(toast(page).filter({ hasText: W.planError })).toBeVisible({ timeout: 15_000 });
    // It asked for the plan again…
    await expect.poll(() => canvas.planReads(), { timeout: 15_000 }).toBeGreaterThan(readsBefore);
    // …and wrote nothing: no backup, no theme, no block.
    await page.waitForTimeout(800);
    expect(canvas.sent).toEqual([]);
    expect(canvas.wire.slice(mark)).toEqual([]);
    await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
  });
}

// ════════════════════════════════════════════════════════════════════════════
// Part 6: the downgraded page
// ════════════════════════════════════════════════════════════════════════════

// A page saved by Apply over the app's stored defaults, read by a visitor of an owner WITHOUT
// premium themes: the standard hero page in the saved colours. 'dark' is that record with the
// app's default dark colours (the creator went back to them after applying).
const SCENES: Array<{ id: string; pin: Partial<Pin> }> = [
  ...EXAMPLES.map((id) => ({ id, pin: { applied: id } })),
  { id: 'dark', pin: { applied: 'musician', recolor: { bg: '#0e0c09', text: '#ffffff' } } },
];
for (const scene of SCENES) {
  for (const photo of ['dark', 'light'] as const) {
    test(`the downgraded page, ${scene.id} over a ${photo} photo: the name reaches 3:1 and the handle 4.5:1 at 360, 390 and 430`, async ({ page }) => {
      for (const width of [360, 390, 430]) {
        await phone(page, width);
        await openPublic(page, page0({ plan: 'free', photo, ...scene.pin }));
        // By the plan: the standard hero page — no theme hook, the name in its usual spot and case.
        const v = await view(page);
        expect(v, `${width}`).toMatchObject({ theme: null, twoTone: 0, numbered: 0 });
        expect(v.name, `${width}`).toMatchObject({ moved: false, caps: 'none', color: 'rgb(255, 255, 255)' });
        const name = await contrastOf(page, '[data-name-scrim] h1');
        const handle = await contrastOf(page, '[data-name-scrim] p');
        test.info().annotations.push({ type: 'contrast', description: `${scene.id} ${photo} ${width}: name ${name.worst} (${name.pixels} px), handle ${handle.worst} (${handle.pixels} px)` });
        console.log(`CONTRAST ${scene.id} ${photo} ${width} name worst ${name.worst} p05 ${name.p05} handle worst ${handle.worst} p05 ${handle.p05}`);
        expect(name.pixels, `name pixels measured at ${width}`).toBeGreaterThan(200);
        expect(handle.pixels, `handle pixels measured at ${width}`).toBeGreaterThan(30);
        // The desktop project's screenshot is the real pixels (scale 1): there the WORST pixel must pass.
        // The mobile project's is a 3x page scaled down, where the photo's one-pixel highlights land under
        // a glyph (a dark page with a dark photo reads 2.2 at one pixel of 331): there the 5th-percentile
        // pixel must pass, and the worst is printed beside it.
        const measured = test.info().project.name === 'mobile' ? 'p05' : 'worst';
        expect(name[measured], `name at ${width}`).toBeGreaterThanOrEqual(3);
        expect(handle[measured], `handle at ${width}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
}

test('the handle shadow is the fallback page only: not a page with no saved theme, not the Poster page itself, not a picked colour', async ({ page }) => {
  const shadowOf = () => page.locator('[data-name-scrim] p, [data-name-row] > p').filter({ visible: true }).first().evaluate((p) => getComputedStyle(p).textShadow);
  await phone(page, 390);
  // The fallback page on the orange pair: the white default handle carries the shadow.
  await openPublic(page, page0({ plan: 'free', applied: 'athlete' }));
  expect(await shadowOf()).not.toBe('none');
  // The same orange page with NO saved theme (a Free owner who simply picked orange): as it always was.
  await openPublic(page, page0({ plan: 'free', bg: '#FF5A1F' }));
  expect(await shadowOf()).toBe('none');
  // …and for a Pro owner of that plain orange page.
  await openPublic(page, page0({ plan: 'pro', bg: '#FF5A1F' }));
  expect(await shadowOf()).toBe('none');
  // The Poster page itself (the plan has it): its row is untouched.
  await openPublic(page, page0({ plan: 'pro', applied: 'athlete' }));
  expect((await view(page)).theme).toBe('cartel');
  expect(await shadowOf()).toBe('none');
  // The fallback page on a light pair: the handle is the page's ink and needs none.
  await openPublic(page, page0({ plan: 'free', applied: 'musician' }));
  expect(await shadowOf()).toBe('none');
});

// ════════════════════════════════════════════════════════════════════════════
// Part 3.4: only the hub's gallery has the tab
// ════════════════════════════════════════════════════════════════════════════

// ════════════════════════════════════════════════════════════════════════════
// SHEET.LOOK.1 — the second card: Sheet. The same tab, screen, try-on and Apply.
// ════════════════════════════════════════════════════════════════════════════
const SHEET = premiumThemeById('hoja')!;
// Page, text, accent and the text on the accent, as the brief gives them.
const TRIPLES = {
  creator: ['#F6F6F8', '#111113', '#B03A22', '#FFFFFF'],
  coach: ['#F6F6F8', '#111113', '#0F766E', '#FFFFFF'],
  shop: ['#F3E9D2', '#111113', '#17362B', '#FFFFFF'],
  musician: ['#0A0A0A', '#FFFFFF', '#FFD60A', '#0A0A0A'],
} as const;
type SheetId = keyof typeof TRIPLES;
const SHEET_IDS = Object.keys(TRIPLES) as SheetId[];
const css = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const SHEET_WORDS = {
  en: {
    name: 'Sheet', desc: 'Photo behind a soft panel', names: { creator: 'Creator', coach: 'Coach', shop: 'Shop', musician: 'Musician' },
    trying: 'Trying Sheet on your page. Nothing is saved yet.', applied: 'Sheet applied — backup saved in Snapshots', backup: 'Before template: Sheet',
  },
  es: {
    name: 'Hoja', desc: 'Foto detrás de un panel suave', names: { creator: 'Creadora', coach: 'Coach', shop: 'Tienda', musician: 'Músico' },
    trying: 'Probando Hoja en tu página. Aún no se guarda nada.', applied: 'Se aplicó Hoja — copia de seguridad guardada en Instantáneas', backup: 'Antes de la plantilla: Hoja',
  },
} as const;
async function openSheet(page: Page, lang: Lang) {
  await openGallery(page, lang);
  await panel(page).getByTestId('gallery-tab-premium').click();
  await panel(page).getByTestId('premium-card-hoja').click();
  await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
  await expect.poll(() => panel(page).getByTestId('premium-large-picture').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(480);
  await panelSettled(page);
}
/** The page as a Sheet: read from the canvas or the visitor view, never from the hub's panel. */
const sheetView = (page: Page) => page.evaluate(() => {
  const shown = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((n) => n.getBoundingClientRect().width > 0 && !n.closest('.fixed.top-16'));
  const root = shown('[data-sheet]')[0];
  const label = shown('.main-link-label')[0];
  const tile = shown('.icon-tile svg')[0];
  return {
    theme: shown('[data-look-theme]')[0]?.getAttribute('data-look-theme') ?? null,
    sheet: root?.getAttribute('data-sheet') ?? null,
    panel: shown('.sheet-backdrop')[0]?.style.getPropertyValue('--sheet-solid').replace(/\s/g, '') ?? null,
    text: root ? getComputedStyle(root).color : null,
    name: shown('[data-name-scrim] h1')[0] ? { color: getComputedStyle(shown('[data-name-scrim] h1')[0]).color, align: getComputedStyle(shown('[data-name-scrim] h1')[0]).textAlign, family: getComputedStyle(shown('[data-name-scrim] h1')[0]).fontFamily } : null,
    tiles: shown('.icon-tile').length, accent: tile ? getComputedStyle(tile).color : null,
    main: shown('.main-link').length, label: label ? [getComputedStyle(label).backgroundColor, getComputedStyle(label).color] : null,
    lists: shown('[data-link-style="grouped"]').length, numbered: shown('[data-link-style="index"]').length,
    events: shown('[data-testid="events-block"]').length, dates: shown('.dates-head').length,
    editing: shown('input[placeholder^="@"]').length > 0,
    sideScroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
});
const solid = (hex: string) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},1)`;

for (const lang of ['en', 'es'] as const) {
  for (const width of [360, 390, 1440]) {
    test(`${lang} ${width}: the Premium tab shows its cards two a row — Poster and Sheet in the first row, Ticket under Poster, Credits beside it — and the Sheet screen has its four examples`, async ({ page }) => {
      const W = WORDS[lang];
      const S = SHEET_WORDS[lang];
      await sized(page, width);
      const canvas = await openCanvas(page, page0({ lang }));
      const mark = canvas.wire.length;
      await openGallery(page, lang);
      await panel(page).getByTestId('gallery-tab-premium').click();
      const grid = panel(page).getByTestId('premium-grid');
      await expect(grid).toBeVisible();
      // Two cards a row, Poster first, all the same size; the third starts the second row.
      const cards = await grid.evaluate((el) => [...el.children].map((c) => { const r = c.getBoundingClientRect(); return { id: c.getAttribute('data-testid'), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height), left: r.left, right: r.right, grid: el.getBoundingClientRect().right }; }));
      expect(cards.map((c) => c.id)).toEqual(['premium-card-cartel', 'premium-card-hoja', 'premium-card-pase', 'premium-card-creditos', 'premium-card-vitrina', 'premium-card-mostrador']);
      expect([cards[0].top, cards[0].width, cards[0].height]).toEqual([cards[1].top, cards[1].width, cards[1].height]);
      expect(cards[1].right).toBeLessThanOrEqual(cards[1].grid + 0.5);
      expect([cards[2].width, cards[2].height]).toEqual([cards[0].width, cards[0].height]);
      expect(cards[2].top).toBeGreaterThanOrEqual(cards[0].top + cards[0].height);
      expect(Math.abs(cards[2].left - cards[0].left)).toBeLessThanOrEqual(0.5);

      // The Sheet card: the Creator picture in the viewer's language, its name, a chevron, one line.
      const card = panel(page).getByTestId('premium-card-hoja');
      await expect.poll(() => card.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(480);
      const c = await card.evaluate((el) => {
        const img = el.querySelector('img')!;
        const [row, line] = [...el.querySelectorAll(':scope > span > span')] as HTMLElement[];
        return { tag: el.tagName, src: img.currentSrc || img.src, natural: [img.naturalWidth, img.naturalHeight], name: row.querySelector('span')!.textContent, chevronLast: row.lastElementChild === row.querySelector('svg'), pill: !!el.querySelector('[data-testid="plan-lock-tag"]'), line: line.textContent, cut: line.scrollWidth > line.clientWidth + 1 };
      });
      expect(c.src).toMatch(new RegExp(`sheet-creator-${lang}[-.\\w]*\\.webp`));
      expect(c).toMatchObject({ tag: 'BUTTON', natural: [480, 854], name: S.name, chevronLast: true, pill: false, line: S.desc });

      // The Sheet screen: its name, Creator large on opening, the four examples in one row.
      await card.click();
      await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
      await expect.poll(() => panel(page).locator('[data-testid^="premium-example-"] img').evaluateAll((imgs) => imgs.every((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth === 480))).toBe(true);
      let s = await screen(page);
      expect(s.title).toBe(S.name);
      expect(s.large.example).toBe('creator');
      expect(s.large.src).toMatch(new RegExp(`sheet-creator-${lang}[-.\\w]*\\.webp`));
      expect([s.large.box.width, s.large.box.height]).toEqual([218, 392]);
      expect(s.examples.map((e) => e.id)).toEqual(SHEET_IDS);
      expect(s.examples.map((e) => e.name)).toEqual(SHEET_IDS.map((id) => S.names[id]));
      expect(new Set(s.examples.map((e) => Math.round(e.box.top)))).toHaveProperty('size', 1);
      expect(s.examples.every((e) => !e.cut)).toBe(true);
      expect(s.examples.map((e) => e.src.match(/sheet-(\w+)-(en|es)/)?.slice(1, 3))).toEqual(SHEET_IDS.map((id) => [id, lang]));
      expect(s.overflow).toBeLessThanOrEqual(0);
      expect(s.widest).toBeLessThanOrEqual(s.panel.right + 0.5);
      expect(s.preview).toBe(W.preview);
      expect(s.action).toMatchObject({ text: W.apply, kind: 'apply', disabled: false, lock: false });
      // Each example: selected, and large.
      for (const id of ['musician', 'shop', 'coach'] as const) {
        await panel(page).getByTestId(`premium-example-${id}`).click();
        await expect(panel(page).getByTestId('premium-large-picture')).toHaveAttribute('data-example', id);
        s = await screen(page);
        expect(s.large.src).toMatch(new RegExp(`sheet-${id}-${lang}[-.\\w]*\\.webp`));
        expect(s.examples.filter((e) => e.pressed === 'true').map((e) => e.id)).toEqual([id]);
      }
      // Back: the gallery, on the Premium tab, the cards still there. Looking sent nothing.
      await panel(page).getByTestId('premium-screen-back').click();
      await expect(panel(page).getByTestId('premium-card-hoja')).toBeVisible();
      await expect(panel(page).getByTestId('premium-card-cartel')).toBeVisible();
      expect(canvas.wire.slice(mark)).toEqual([]);
      expect(canvas.sent).toEqual([]);
    });
  }

  test(`${lang}: Sheet — Preview puts it on the creator's own page and sends nothing; Apply saves the backup, ONE theme write, then the links block`, async ({ page }) => {
    const W = WORDS[lang];
    const S = SHEET_WORDS[lang];
    const [bgHex, textHex, accentHex, onAccentHex] = TRIPLES.musician;
    await sized(page, lang === 'en' ? 390 : 1440);
    const canvas = await openCanvas(page, page0({ lang }));
    const mark = canvas.wire.length;
    expect(await sheetView(page)).toMatchObject({ theme: null, sheet: null, tiles: 0, lists: 0, editing: true });

    await openSheet(page, lang);
    await panel(page).getByTestId('premium-example-musician').click();
    await panel(page).getByTestId('premium-preview').click();
    await expect(panel(page)).toHaveCount(0, { timeout: 15_000 });
    await expect(bar(page)).toBeVisible();
    // The visitor view of the creator's own page, as a Sheet in the example's colours: the panel, tiles, the main link, one list.
    await expect.poll(async () => (await sheetView(page)).theme, { timeout: 15_000 }).toBe('hoja');
    await expect.poll(async () => (await sheetView(page)).lists).toBe(1);
    const tried = await sheetView(page);
    expect(tried).toMatchObject({
      sheet: 'straight', editing: false, panel: solid(bgHex), text: css(textHex), tiles: 4, accent: css(accentHex), main: 1,
      label: [css(accentHex), css(onAccentHex)], numbered: 0, events: 1, dates: 0,
    });
    expect(tried.name).toMatchObject({ color: css(textHex), align: 'left' });
    expect(tried.name!.family).toMatch(/system-ui/);
    await expect(bar(page)).toContainText(S.trying);
    expect(canvas.wire.slice(mark)).toEqual([]);
    expect(canvas.sent).toEqual([]);

    // Apply, from the bar.
    await bar(page).getByTestId('premium-action').click();
    await expect(toast(page).filter({ hasText: S.applied })).toBeVisible({ timeout: 20_000 });
    await expect(bar(page)).toHaveCount(0);
    await expect.poll(async () => { const v = await sheetView(page); return [v.theme, v.editing]; }, { timeout: 20_000 }).toEqual(['hoja', true]);
    // The order, across every table. Sheet touches the links block only: the events block keeps its cards.
    expect(canvas.sent.map((s) => `${s.method} ${s.table}`)).toEqual(['POST profile_snapshots', 'PATCH pages', 'PATCH blocks']);
    expect(canvas.wire.slice(mark)).toEqual(['POST /rest/v1/profile_snapshots', 'PATCH /rest/v1/pages', 'PATCH /rest/v1/blocks']);
    const [snapshot, themeWrite, title] = canvas.sent;
    const raw = canvas.raw();
    expect(snapshot.body).toMatchObject({ name: S.backup, kind: 'auto' });
    expect(snapshot.body.payload.theme_json).toEqual(raw);
    // The theme, by value: what the registry builds, and written out.
    const written = themeWrite.body.theme_json;
    expect(Object.keys(themeWrite.body)).toEqual(['theme_json']);
    expect(written).toEqual(buildPremiumThemeJson(raw, SHEET, premiumExampleById(SHEET, 'musician'), 'page1'));
    // (sheetEdge 'straight' is today's value: it is not stored. The short line is kept and not shown.)
    expect(written.look).toEqual({ v: 1, theme: 'hoja', options: { nameAlign: 'left', iconsStyle: 'tiles', roleText: 'Your City' } });
    expect(written.typography).toEqual({ font: 'system', text_color: textHex, display_font: 'system', font_everywhere: true });
    expect(written.background).toEqual({ ...raw.background, type: 'solid', solid_color: bgHex, gradient_css: '', image_url: '', source: null });
    expect(written.buttons).toEqual({ ...raw.buttons, fill_color: accentHex, text_color: onAccentHex });
    expect(written.pages).toEqual({ ...raw.pages, page1: { ...raw.pages.page1, style: 'sheet' } });
    const rest = (t: Row) => Object.fromEntries(Object.entries(t).filter(([k]) => !['look', 'typography', 'background', 'buttons', 'pages'].includes(k)));
    expect(rest(written)).toEqual(rest(raw));
    const links = canvas.blocks.find((b) => b.type === 'links' && b.is_enabled)!;
    expect([title.id, title.body]).toEqual([links.id, { title: JSON.stringify({ heading: 'My links', display: 'grouped' }) }]);
    expect(canvas.blocks.find((b) => b.type === 'events' && b.is_enabled)!.title).toBe(JSON.stringify({ cleanupDays: 30 }));
    expect(canvas.checkouts()).toBe(0);

    // What Apply sent, read back by a visitor: the Sheet page in the example's colours.
    const blocksNow = blocks().map((b) => ({ ...b, title: canvas.blocks.find((row) => row.type === b.type)!.title }));
    await sized(page, 390);
    await openPublic(page, { blocks: blocksNow, theme: written, plan: 'pro' });
    expect(await sheetView(page)).toMatchObject({ theme: 'hoja', sheet: 'straight', panel: solid(bgHex), tiles: 4, main: 1, lists: 1, label: [css(accentHex), css(onAccentHex)], sideScroll: 0 });
    // …and by a Free owner's visitor: the Full Screen page, no theme.
    await openPublic(page, { blocks: blocksNow, theme: written, plan: 'free' });
    expect(await sheetView(page)).toMatchObject({ theme: null, sheet: null, tiles: 0, main: 0, lists: 0, sideScroll: 0 });
  });
}

test('Sheet on a Free plan: the card and the screen open, the action is Upgrade, and nothing is saved', async ({ page }) => {
  await sized(page, 390);
  const canvas = await openCanvas(page, page0({ plan: 'free' }));
  await openGallery(page, 'en');
  await panel(page).getByTestId('gallery-tab-premium').click();
  await expect(panel(page).getByTestId('premium-card-hoja').getByTestId('plan-lock-tag')).toHaveCount(1);
  await panel(page).getByTestId('premium-card-hoja').click();
  await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
  const s = await screen(page);
  expect(s.title).toBe('Sheet');
  expect(s.action).toMatchObject({ text: WORDS.en.upgrade, kind: 'upgrade' });
  // The try-on is free to look at: the creator's own page as a Sheet.
  await panel(page).getByTestId('premium-preview').click();
  await expect(bar(page)).toBeVisible();
  await expect.poll(async () => (await sheetView(page)).theme, { timeout: 15_000 }).toBe('hoja');
  expect(canvas.sent).toEqual([]);
  expect(canvas.checkouts()).toBe(0);
});

// ════════════════════════════════════════════════════════════════════════════
// TICKET.LOOK.1 — the third card: Ticket. The same tab, screen, try-on and Apply.
// ════════════════════════════════════════════════════════════════════════════
const TICKET = premiumThemeById('pase')!;
// Page, text, accent, the text on the accent, and the first stack colour, as the brief gives them.
const TICKETS = {
  coach: ['#000000', '#FFFFFF', '#D8FF3D', '#0A0A0A', '#2459F5'],
  musician: ['#000000', '#FFFFFF', '#FFD60A', '#0A0A0A', '#FF4B33'],
  shop: ['#F4F1EA', '#0A0A0A', '#17362B', '#FFFFFF', '#E9B44C'],
  creator: ['#000000', '#FFFFFF', '#FFC9DC', '#0A0A0A', '#F2F2F4'],
} as const;
type TicketId = keyof typeof TICKETS;
const TICKET_IDS = Object.keys(TICKETS) as TicketId[];
const TICKET_WORDS = {
  en: {
    name: 'Ticket', desc: 'Links as a stack of passes', names: { coach: 'Coach', musician: 'Musician', shop: 'Shop', creator: 'Creator' },
    trying: 'Trying Ticket on your page. Nothing is saved yet.', applied: 'Ticket applied — backup saved in Snapshots', backup: 'Before template: Ticket',
  },
  es: {
    name: 'Pase', desc: 'Tus enlaces como una pila de pases', names: { coach: 'Coach', musician: 'Músico', shop: 'Tienda', creator: 'Creadora' },
    trying: 'Probando Pase en tu página. Aún no se guarda nada.', applied: 'Se aplicó Pase — copia de seguridad guardada en Instantáneas', backup: 'Antes de la plantilla: Pase',
  },
} as const;
async function openTicket(page: Page, lang: Lang) {
  await openGallery(page, lang);
  await panel(page).getByTestId('gallery-tab-premium').click();
  await panel(page).getByTestId('premium-card-pase').click();
  await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
  await expect.poll(() => panel(page).getByTestId('premium-large-picture').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(480);
  await panelSettled(page);
}
/** The page as a Ticket: read from the canvas or the visitor view, never from the hub's panel. */
const ticketView = (page: Page) => page.evaluate(() => {
  const shown = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((n) => n.getBoundingClientRect().width > 0 && !n.closest('.fixed.top-16'));
  const name = shown('[data-name-moved]')[0];
  const stack = shown('.pass-stack')[0];
  const passes = shown('.pass');
  const ring = shown('.icon-outlined')[0];
  return {
    theme: shown('[data-look-theme]')[0]?.getAttribute('data-look-theme') ?? null,
    name: name ? { color: getComputedStyle(name).color, align: getComputedStyle(name).textAlign, family: getComputedStyle(name).fontFamily, caps: getComputedStyle(name).textTransform } : null,
    outlined: shown('a.icon-outlined, button.icon-outlined, .icon-outlined').filter((n) => n.querySelector('svg, img')).length, ring: ring ? getComputedStyle(ring).borderTopColor : null,
    palette: stack?.getAttribute('data-pass-stack') ?? null, passes: passes.map((n) => getComputedStyle(n).backgroundColor),
    button: shown('.pass-main .pass-button')[0] ? [getComputedStyle(shown('.pass-main .pass-button')[0]).backgroundColor, getComputedStyle(shown('.pass-main .pass-button')[0]).color] : null,
    wallets: shown('[data-link-style="wallet"]').length, numbered: shown('[data-link-style="index"]').length, lists: shown('[data-link-style="grouped"]').length,
    stubs: shown('[data-stub]').length, cut: shown('.stub-date')[0] ? getComputedStyle(shown('.stub-date')[0]).borderRightColor : null,
    events: shown('[data-testid="events-block"]').length,
    editing: shown('input[placeholder^="@"]').length > 0,
    sideScroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
});
const dye = (hex: string, alpha: number) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${alpha})`;

for (const [lang, width] of [['en', 390], ['en', 1440], ['es', 360]] as const) {
  test(`${lang} ${width}: the Ticket card — its picture, name and line — and the Ticket screen with its four examples`, async ({ page }) => {
    const W = WORDS[lang];
    const T = TICKET_WORDS[lang];
    await sized(page, width);
    const canvas = await openCanvas(page, page0({ lang }));
    const mark = canvas.wire.length;
    await openGallery(page, lang);
    await panel(page).getByTestId('gallery-tab-premium').click();
    // The Ticket card: the Coach picture in the viewer's language, its name, a chevron, one line that is not cut.
    const card = panel(page).getByTestId('premium-card-pase');
    await card.scrollIntoViewIfNeeded();
    await expect.poll(() => card.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(480);
    const c = await card.evaluate((el) => {
      const img = el.querySelector('img')!;
      const [row, line] = [...el.querySelectorAll(':scope > span > span')] as HTMLElement[];
      const r = el.getBoundingClientRect();
      const box = el.closest('.fixed.top-16')!.getBoundingClientRect();
      return { tag: el.tagName, src: img.currentSrc || img.src, natural: [img.naturalWidth, img.naturalHeight], name: row.querySelector('span')!.textContent, chevronLast: row.lastElementChild === row.querySelector('svg'), pill: !!el.querySelector('[data-testid="plan-lock-tag"]'), line: line.textContent, inside: r.left >= box.left - 0.5 && r.right <= box.right + 0.5 };
    });
    expect(c.src).toMatch(new RegExp(`ticket-coach-${lang}[-.\\w]*\\.webp`));
    expect(c).toMatchObject({ tag: 'BUTTON', natural: [480, 854], name: T.name, chevronLast: true, pill: false, line: T.desc, inside: true });

    // The Ticket screen: its name, Coach large on opening, the four examples in one row.
    await card.click();
    await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
    await expect.poll(() => panel(page).locator('[data-testid^="premium-example-"] img').evaluateAll((imgs) => imgs.every((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth === 480))).toBe(true);
    let s = await screen(page);
    expect(s.title).toBe(T.name);
    expect(s.large.example).toBe('coach');
    expect(s.large.src).toMatch(new RegExp(`ticket-coach-${lang}[-.\\w]*\\.webp`));
    expect([s.large.box.width, s.large.box.height]).toEqual([218, 392]);
    expect(s.examples.map((e) => e.id)).toEqual(TICKET_IDS);
    expect(s.examples.map((e) => e.name)).toEqual(TICKET_IDS.map((id) => T.names[id]));
    expect(new Set(s.examples.map((e) => Math.round(e.box.top)))).toHaveProperty('size', 1);
    expect(s.examples.every((e) => !e.cut)).toBe(true);
    expect(s.examples.map((e) => e.src.match(/ticket-(\w+)-(en|es)/)?.slice(1, 3))).toEqual(TICKET_IDS.map((id) => [id, lang]));
    expect(s.overflow).toBeLessThanOrEqual(0);
    expect(s.widest).toBeLessThanOrEqual(s.panel.right + 0.5);
    expect(s.preview).toBe(W.preview);
    expect(s.action).toMatchObject({ text: W.apply, kind: 'apply', disabled: false, lock: false });
    // Each example: selected, and large.
    for (const id of ['musician', 'shop', 'creator'] as const) {
      await panel(page).getByTestId(`premium-example-${id}`).click();
      await expect(panel(page).getByTestId('premium-large-picture')).toHaveAttribute('data-example', id);
      s = await screen(page);
      expect(s.large.src).toMatch(new RegExp(`ticket-${id}-${lang}[-.\\w]*\\.webp`));
      expect(s.examples.filter((e) => e.pressed === 'true').map((e) => e.id)).toEqual([id]);
    }
    // Back: the gallery, on the Premium tab, the three cards still there. Looking sent nothing.
    await panel(page).getByTestId('premium-screen-back').click();
    for (const id of ['cartel', 'hoja', 'pase']) await expect(panel(page).getByTestId(`premium-card-${id}`)).toHaveCount(1);
    expect(canvas.wire.slice(mark)).toEqual([]);
    expect(canvas.sent).toEqual([]);
  });
}

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: Ticket — Preview puts it on the creator's own page and sends nothing; Apply saves the backup, ONE theme write, then the links block and the events block`, async ({ page }) => {
    const T = TICKET_WORDS[lang];
    const [bgHex, textHex, accentHex, onAccentHex, firstHex] = TICKETS.shop;
    await sized(page, lang === 'en' ? 390 : 1440);
    const canvas = await openCanvas(page, page0({ lang }));
    const mark = canvas.wire.length;
    expect(await ticketView(page)).toMatchObject({ theme: null, name: null, outlined: 0, passes: [], stubs: 0, editing: true });

    await openTicket(page, lang);
    await panel(page).getByTestId('premium-example-shop').click();
    await panel(page).getByTestId('premium-preview').click();
    await expect(panel(page)).toHaveCount(0, { timeout: 15_000 });
    await expect(bar(page)).toBeVisible();
    // The visitor view of the creator's own page as a Ticket in the example's colours:
    // the name on the photo, ringed icons, the stack of passes, the dates as stubs.
    await expect.poll(async () => (await ticketView(page)).theme, { timeout: 15_000 }).toBe('pase');
    await expect.poll(async () => (await ticketView(page)).stubs).toBe(2);
    const tried = await ticketView(page);
    expect(tried).toMatchObject({
      editing: false, outlined: 4, ring: dye(textHex, 0.34), palette: 'shop', passes: [css(accentHex), css(firstHex), css(TICKET.examples[2].stack![1])],
      button: [css(onAccentHex), css(accentHex)], wallets: 1, numbered: 0, lists: 0, events: 1, cut: css(bgHex),
    });
    expect(tried.name).toMatchObject({ align: 'left', caps: 'uppercase' });
    expect(tried.name!.family).toMatch(/Archivo Black/);
    await expect(bar(page)).toContainText(T.trying);
    expect(canvas.wire.slice(mark)).toEqual([]);
    expect(canvas.sent).toEqual([]);

    // Apply, from the bar.
    await bar(page).getByTestId('premium-action').click();
    await expect(toast(page).filter({ hasText: T.applied })).toBeVisible({ timeout: 20_000 });
    await expect(bar(page)).toHaveCount(0);
    await expect.poll(async () => { const v = await ticketView(page); return [v.theme, v.editing]; }, { timeout: 20_000 }).toEqual(['pase', true]);
    // The order, across every table: the backup, ONE theme write, then the two block titles.
    expect(canvas.sent.map((s) => `${s.method} ${s.table}`)).toEqual(['POST profile_snapshots', 'PATCH pages', 'PATCH blocks', 'PATCH blocks']);
    expect(canvas.wire.slice(mark)).toEqual(['POST /rest/v1/profile_snapshots', 'PATCH /rest/v1/pages', 'PATCH /rest/v1/blocks', 'PATCH /rest/v1/blocks']);
    const [snapshot, themeWrite, ...titles] = canvas.sent;
    const raw = canvas.raw();
    expect(snapshot.body).toMatchObject({ name: T.backup, kind: 'auto' });
    expect(snapshot.body.payload.theme_json).toEqual(raw);
    // The theme, by value: what the registry builds, and written out.
    const written = themeWrite.body.theme_json;
    expect(Object.keys(themeWrite.body)).toEqual(['theme_json']);
    expect(written).toEqual(buildPremiumThemeJson(raw, TICKET, premiumExampleById(TICKET, 'shop'), 'page1'));
    // (The example is remembered by its id. The short line is kept and not shown.)
    expect(written.look).toEqual({ v: 1, theme: 'pase', palette: 'shop', options: { namePlacement: 'photo', nameAlign: 'left', nameScale: 'poster', lettering: 'caps', iconsStyle: 'outlined', iconsAlign: 'left', roleText: 'Your City' } });
    expect(written.typography).toEqual({ font: 'space', text_color: textHex, display_font: 'archivo', font_everywhere: true });
    expect(written.background).toEqual({ ...raw.background, type: 'solid', solid_color: bgHex, gradient_css: '', image_url: '', source: null });
    expect(written.buttons).toEqual({ ...raw.buttons, fill_color: accentHex, text_color: onAccentHex });
    expect(written.pages).toEqual({ ...raw.pages, page1: { ...raw.pages.page1, style: 'hero' } });
    const rest = (t: Row) => Object.fromEntries(Object.entries(t).filter(([k]) => !['look', 'typography', 'background', 'buttons', 'pages'].includes(k)));
    expect(rest(written)).toEqual(rest(raw));
    const links = canvas.blocks.find((b) => b.type === 'links' && b.is_enabled)!;
    const events = canvas.blocks.find((b) => b.type === 'events' && b.is_enabled)!;
    expect(Object.fromEntries(titles.map((t) => [t.id, t.body]))).toEqual({
      [links.id]: { title: JSON.stringify({ heading: 'My links', display: 'wallet' }) },
      [events.id]: { title: JSON.stringify({ cleanupDays: 30, display: 'stub' }) },
    });
    expect(canvas.checkouts()).toBe(0);

    // What Apply sent, read back by a visitor: the Ticket page in the example's colours.
    const blocksNow = blocks().map((b) => ({ ...b, title: canvas.blocks.find((row) => row.type === b.type)!.title }));
    await sized(page, 390);
    await openPublic(page, { blocks: blocksNow, theme: written, plan: 'pro' });
    expect(await ticketView(page)).toMatchObject({ theme: 'pase', outlined: 4, palette: 'shop', passes: [css(accentHex), css(firstHex), css(TICKET.examples[2].stack![1])], stubs: 2, cut: css(bgHex), sideScroll: 0 });
    // …and by a Free owner's visitor: today's hero page, no theme, no stack, no stubs.
    await openPublic(page, { blocks: blocksNow, theme: written, plan: 'free' });
    expect(await ticketView(page)).toMatchObject({ theme: null, name: null, outlined: 0, passes: [], wallets: 0, stubs: 0, events: 1, sideScroll: 0 });
  });
}

test('Ticket on a Free plan: the card and the screen open, the action is Upgrade, and nothing is saved', async ({ page }) => {
  await sized(page, 390);
  const canvas = await openCanvas(page, page0({ plan: 'free' }));
  await openGallery(page, 'en');
  await panel(page).getByTestId('gallery-tab-premium').click();
  await expect(panel(page).getByTestId('premium-card-pase').getByTestId('plan-lock-tag')).toHaveCount(1);
  await panel(page).getByTestId('premium-card-pase').click();
  await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
  const s = await screen(page);
  expect(s.title).toBe('Ticket');
  expect(s.action).toMatchObject({ text: WORDS.en.upgrade, kind: 'upgrade' });
  // The try-on is free to look at: the creator's own page as a Ticket.
  await panel(page).getByTestId('premium-preview').click();
  await expect(bar(page)).toBeVisible();
  await expect.poll(async () => (await ticketView(page)).theme, { timeout: 15_000 }).toBe('pase');
  expect((await ticketView(page)).passes).toHaveLength(3);
  expect(canvas.sent).toEqual([]);
  expect(canvas.checkouts()).toBe(0);
});

// ════════════════════════════════════════════════════════════════════════════
// CREDITS.LOOK.1 — the fourth card: Credits. The same tab, screen, try-on and Apply.
// ════════════════════════════════════════════════════════════════════════════
const CREDITS = premiumThemeById('creditos')!;
// Page and text, as the brief gives them. No accent: a button is the text colour with the page colour on it.
const CREDITS_SETS = {
  actor: ['#000000', '#F2F0EB'],
  musician: ['#000000', '#F2F0EB'],
  filmmaker: ['#000000', '#F2F0EB'],
  creator: ['#F2EFE8', '#141414'],
} as const;
type CreditsId = keyof typeof CREDITS_SETS;
const CREDITS_IDS = Object.keys(CREDITS_SETS) as CreditsId[];
const CREDITS_WORDS = {
  en: {
    name: 'Credits', desc: 'Links as film credits', names: { actor: 'Actor', musician: 'Musician', filmmaker: 'Filmmaker', creator: 'Creator' },
    trying: 'Trying Credits on your page. Nothing is saved yet.', applied: 'Credits applied — backup saved in Snapshots', backup: 'Before template: Credits',
  },
  es: {
    name: 'Créditos', desc: 'Créditos de cine', names: { actor: 'Actriz', musician: 'Músico', filmmaker: 'Cineasta', creator: 'Creadora' },
    trying: 'Probando Créditos en tu página. Aún no se guarda nada.', applied: 'Se aplicó Créditos — copia de seguridad guardada en Instantáneas', backup: 'Antes de la plantilla: Créditos',
  },
} as const;
/** The page the Credits checks start from: the usual blocks, a video, and a grid gallery with its own speed. */
const creditsBlocks = (): FixtureBlock[] => [
  ...blocks(),
  { type: 'featured_media', title: 'Latest video', items: [{ label: 'Video Title', badge: 'Featured', subtitle: 'A short line about it', image_url: PHOTO, url: `${FIXTURE}/video` }] },
  { type: 'gallery', title: { layout: 'grid', autoScroll: false, speed: 2 }, items: [1, 2, 3].map((n) => ({ label: `Photo ${n}`, url: null, image_url: PHOTO })) },
];
async function openCredits(page: Page, lang: Lang) {
  await openGallery(page, lang);
  await panel(page).getByTestId('gallery-tab-premium').click();
  await panel(page).getByTestId('premium-card-creditos').click();
  await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
  await expect.poll(() => panel(page).getByTestId('premium-large-picture').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(480);
  await panelSettled(page);
}
/** The page as Credits: read from the canvas or the visitor view, never from the hub's panel. */
const creditsView = (page: Page) => page.evaluate(() => {
  const shown = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((n) => n.getBoundingClientRect().width > 0 && !n.closest('.fixed.top-16'));
  const name = shown('[data-name-scrim] h1, [data-name-card] input')[0];
  const handle = shown('[data-name-scrim] p:not(.role-above-line), [data-name-card] p:not(.role-above-line)')[0];
  const value = shown('.credit-value')[0];
  return {
    theme: shown('[data-look-theme]')[0]?.getAttribute('data-look-theme') ?? null,
    name: name ? { color: getComputedStyle(name).color, family: getComputedStyle(name).fontFamily, caps: getComputedStyle(name).textTransform, wide: parseFloat(getComputedStyle(name).letterSpacing) > 5 } : null,
    // (A mixed colour computes as color(srgb r g b / a): the same colour, written as rgba().)
    handle: handle ? [getComputedStyle(handle).fontStyle, getComputedStyle(handle).color.replace(/^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+) \/ ([\d.]+)\)$/, (_, r, g, b, a) => `rgba(${[r, g, b].map((v) => Math.round(+v * 255)).join(', ')}, ${+a})`)] : null,
    above: shown('.role-above-line span')[0]?.textContent ?? null,
    page: shown('[data-look-theme]')[0] ? getComputedStyle(shown('[data-testid="hero-sticky"] + div')[0]).backgroundColor : null,
    pairs: shown('.credit-pair').length, value: value ? [getComputedStyle(value).color, getComputedStyle(value).fontFamily] : null,
    credits: shown('[data-link-style="credits"]').length, numbered: shown('[data-link-style="index"]').length, wallets: shown('[data-link-style="wallet"]').length,
    films: shown('.film-card').length, stills: shown('.still-tile').length > 0, square: shown('[class*="w-[72%]"]').length,
    events: shown('[data-testid="events-block"]').length, stubs: shown('[data-stub]').length, ticker: shown('[data-text-display="ticker"]').length,
    editing: shown('input[placeholder^="@"]').length > 0,
    sideScroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
});

for (const [lang, width] of [['en', 390], ['en', 1440], ['es', 360]] as const) {
  test(`${lang} ${width}: the Premium tab shows Credits beside Ticket — its picture, name and line — and the Credits screen with its four examples`, async ({ page }) => {
    const W = WORDS[lang];
    const T = CREDITS_WORDS[lang];
    await sized(page, width);
    const canvas = await openCanvas(page, page0({ lang }));
    const mark = canvas.wire.length;
    await openGallery(page, lang);
    await panel(page).getByTestId('gallery-tab-premium').click();
    // Two a row, all one size: Credits is the second of the second row (Showcase follows it: SHOWCASE.LOOK.1).
    const cards = await panel(page).getByTestId('premium-grid').evaluate((el) => [...el.children].map((c) => { const r = c.getBoundingClientRect(); return { id: c.getAttribute('data-testid'), top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) }; }));
    expect(cards.map((c) => c.id)).toEqual(['premium-card-cartel', 'premium-card-hoja', 'premium-card-pase', 'premium-card-creditos', 'premium-card-vitrina', 'premium-card-mostrador']);
    expect([cards[3].top, cards[3].left, cards[3].width, cards[3].height]).toEqual([cards[2].top, cards[1].left, cards[0].width, cards[0].height]);
    // The Credits card: the Actor picture in the viewer's language, its name, a chevron, one line that is not cut.
    const card = panel(page).getByTestId('premium-card-creditos');
    await card.scrollIntoViewIfNeeded();
    await expect.poll(() => card.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(480);
    const c = await card.evaluate((el) => {
      const img = el.querySelector('img')!;
      const [row, line] = [...el.querySelectorAll(':scope > span > span')] as HTMLElement[];
      const r = el.getBoundingClientRect();
      const box = el.closest('.fixed.top-16')!.getBoundingClientRect();
      return { tag: el.tagName, src: img.currentSrc || img.src, natural: [img.naturalWidth, img.naturalHeight], name: row.querySelector('span')!.textContent, chevronLast: row.lastElementChild === row.querySelector('svg'), pill: !!el.querySelector('[data-testid="plan-lock-tag"]'), line: line.textContent, cut: line.scrollWidth > line.clientWidth + 1, inside: r.left >= box.left - 0.5 && r.right <= box.right + 0.5 };
    });
    expect(c.src).toMatch(new RegExp(`credits-actor-${lang}[-.\\w]*\\.webp`));
    expect(c).toMatchObject({ tag: 'BUTTON', natural: [480, 854], name: T.name, chevronLast: true, pill: false, line: T.desc, inside: true });
    // Whole in both languages: the Spanish line is the longer one, and at 360 it still ends without an ellipsis.
    expect(c.cut, 'the line is whole').toBe(false);

    // The Credits screen: its name, Actor large on opening, the four examples in one row.
    await card.click();
    await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
    await expect.poll(() => panel(page).locator('[data-testid^="premium-example-"] img').evaluateAll((imgs) => imgs.every((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth === 480))).toBe(true);
    let s = await screen(page);
    expect(s.title).toBe(T.name);
    expect(s.large.example).toBe('actor');
    expect(s.large.src).toMatch(new RegExp(`credits-actor-${lang}[-.\\w]*\\.webp`));
    expect([s.large.box.width, s.large.box.height]).toEqual([218, 392]);
    expect(s.examples.map((e) => e.id)).toEqual(CREDITS_IDS);
    expect(s.examples.map((e) => e.name)).toEqual(CREDITS_IDS.map((id) => T.names[id]));
    expect(new Set(s.examples.map((e) => Math.round(e.box.top)))).toHaveProperty('size', 1);
    expect(s.examples.every((e) => !e.cut)).toBe(true);
    expect(s.examples.map((e) => e.src.match(/credits-(\w+)-(en|es)/)?.slice(1, 3))).toEqual(CREDITS_IDS.map((id) => [id, lang]));
    expect(s.overflow).toBeLessThanOrEqual(0);
    expect(s.widest).toBeLessThanOrEqual(s.panel.right + 0.5);
    expect(s.preview).toBe(W.preview);
    expect(s.action).toMatchObject({ text: W.apply, kind: 'apply', disabled: false, lock: false });
    // Each example: selected, and large.
    for (const id of ['musician', 'filmmaker', 'creator'] as const) {
      await panel(page).getByTestId(`premium-example-${id}`).click();
      await expect(panel(page).getByTestId('premium-large-picture')).toHaveAttribute('data-example', id);
      s = await screen(page);
      expect(s.large.src).toMatch(new RegExp(`credits-${id}-${lang}[-.\\w]*\\.webp`));
      expect(s.examples.filter((e) => e.pressed === 'true').map((e) => e.id)).toEqual([id]);
    }
    // Back: the gallery, on the Premium tab, the cards still there. Looking sent nothing.
    await panel(page).getByTestId('premium-screen-back').click();
    for (const id of ['cartel', 'hoja', 'pase', 'creditos', 'vitrina', 'mostrador']) await expect(panel(page).getByTestId(`premium-card-${id}`)).toHaveCount(1);
    expect(canvas.wire.slice(mark)).toEqual([]);
    expect(canvas.sent).toEqual([]);
  });
}

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: Credits — Preview puts it on the creator's own page and sends nothing; Apply saves the backup, ONE theme write, then the links block and the gallery; the dates and the text are not written`, async ({ page }) => {
    const T = CREDITS_WORDS[lang];
    const [bgHex, textHex] = CREDITS_SETS.creator;
    await sized(page, lang === 'en' ? 390 : 1440);
    const canvas = await openCanvas(page, page0({ lang, blocks: creditsBlocks() }));
    const mark = canvas.wire.length;
    expect(await creditsView(page)).toMatchObject({ theme: null, above: null, pairs: 0, films: 0, stills: false, editing: true });

    await openCredits(page, lang);
    await panel(page).getByTestId('premium-example-creator').click();
    await panel(page).getByTestId('premium-preview').click();
    await expect(panel(page)).toHaveCount(0, { timeout: 15_000 });
    await expect(bar(page)).toBeVisible();
    // The visitor view of the creator's own page as Credits in the example's colours: the wide name,
    // the short line above it, the links as credit pairs, the video as a film card, the gallery as wide stills.
    await expect.poll(async () => (await creditsView(page)).theme, { timeout: 15_000 }).toBe('creditos');
    await expect.poll(async () => (await creditsView(page)).pairs).toBe(3);
    const tried = await creditsView(page);
    expect(tried).toMatchObject({
      editing: false, above: 'Your City', page: css(bgHex), handle: ['italic', dye(textHex, 0.76)], credits: 1, numbered: 0, wallets: 0, films: 1, stills: true, square: 0,
      events: 1, stubs: 0, ticker: 1,
    });
    expect(tried.name).toMatchObject({ color: css(textHex), caps: 'uppercase', wide: true });
    expect(tried.name!.family).toMatch(/Playfair Display/);
    expect(tried.value![0]).toBe(css(textHex));
    expect(tried.value![1]).toMatch(/Source Serif 4/);
    await expect(bar(page)).toContainText(T.trying);
    expect(canvas.wire.slice(mark)).toEqual([]);
    expect(canvas.sent).toEqual([]);

    // Apply, from the bar.
    await bar(page).getByTestId('premium-action').click();
    await expect(toast(page).filter({ hasText: T.applied })).toBeVisible({ timeout: 20_000 });
    await expect(bar(page)).toHaveCount(0);
    await expect.poll(async () => { const v = await creditsView(page); return [v.theme, v.editing]; }, { timeout: 20_000 }).toEqual(['creditos', true]);
    // The order, across every table: the backup, ONE theme write, then the two block titles.
    expect(canvas.sent.map((s) => `${s.method} ${s.table}`)).toEqual(['POST profile_snapshots', 'PATCH pages', 'PATCH blocks', 'PATCH blocks']);
    expect(canvas.wire.slice(mark)).toEqual(['POST /rest/v1/profile_snapshots', 'PATCH /rest/v1/pages', 'PATCH /rest/v1/blocks', 'PATCH /rest/v1/blocks']);
    const [snapshot, themeWrite, ...titles] = canvas.sent;
    const raw = canvas.raw();
    expect(snapshot.body).toMatchObject({ name: T.backup, kind: 'auto' });
    expect(snapshot.body.payload.theme_json).toEqual(raw);
    // The theme, by value: what the registry builds, and written out.
    const written = themeWrite.body.theme_json;
    expect(Object.keys(themeWrite.body)).toEqual(['theme_json']);
    expect(written).toEqual(buildPremiumThemeJson(raw, CREDITS, premiumExampleById(CREDITS, 'creator'), 'page1'));
    // (No example is remembered. The short line the creator had typed is kept, and Credits draws it.)
    expect(written.look).toEqual({ v: 1, theme: 'creditos', options: { lettering: 'wide', roleLine: 'above', mediaFrame: 'wide', roleText: 'Your City' } });
    expect(written.typography).toEqual({ font: 'sourceserif', text_color: textHex, display_font: 'playfair', font_everywhere: true });
    expect(written.background).toEqual({ ...raw.background, type: 'solid', solid_color: bgHex, gradient_css: '', image_url: '', source: null });
    expect(written.buttons).toEqual({ ...raw.buttons, fill_color: textHex, text_color: bgHex });
    expect(written.pages).toEqual({ ...raw.pages, page1: { ...raw.pages.page1, style: 'hero' } });
    const rest = (t: Row) => Object.fromEntries(Object.entries(t).filter(([k]) => !['look', 'typography', 'background', 'buttons', 'pages'].includes(k)));
    expect(rest(written)).toEqual(rest(raw));
    // The links take the Credits style and keep their heading; the gallery becomes a filmstrip and keeps its auto-scroll and speed.
    const links = canvas.blocks.find((b) => b.type === 'links' && b.is_enabled)!;
    const gallery = canvas.blocks.find((b) => b.type === 'gallery' && b.is_enabled)!;
    expect(Object.fromEntries(titles.map((t) => [t.id, { title: JSON.parse(t.body.title) }]))).toEqual({
      [links.id]: { title: { heading: 'My links', display: 'credits' } },
      [gallery.id]: { title: { autoScroll: false, speed: 2, layout: 'filmstrip' } },
    });
    expect(canvas.checkouts()).toBe(0);

    // What Apply sent, read back by a visitor: the Credits page in the example's colours.
    const blocksNow = creditsBlocks().map((b) => ({ ...b, title: canvas.blocks.find((row) => row.type === b.type)!.title }));
    await sized(page, 390);
    await openPublic(page, { blocks: blocksNow, theme: written, plan: 'pro' });
    expect(await creditsView(page)).toMatchObject({ theme: 'creditos', above: 'Your City', page: css(bgHex), pairs: 3, films: 1, stills: true, square: 0, events: 1, stubs: 0, sideScroll: 0 });
    // …and by a Free owner's visitor: today's hero page — no theme, buttons, a 16:9 card, square tiles.
    await openPublic(page, { blocks: blocksNow, theme: written, plan: 'free' });
    const free = await creditsView(page);
    expect(free).toMatchObject({ theme: null, above: null, pairs: 0, credits: 0, films: 0, stills: false, events: 1, sideScroll: 0 });
    expect(free.name).toMatchObject({ caps: 'none', wide: false });
    expect(free.square).toBeGreaterThanOrEqual(3);
  });
}

test('Credits over a Ticket page, then Poster over Credits: each Apply leaves one whole page', async ({ page }) => {
  await sized(page, 390);
  const ticket = buildPremiumThemeJson(savedTheme(null, page0()), TICKET, premiumExampleById(TICKET, 'coach'), 'page1') as Row;
  const canvas = await openCanvas(page, page0({ blocks: creditsBlocks(), theme: ticket }));
  await openCredits(page, 'en');
  await panel(page).getByTestId('premium-action').click();
  await expect(toast(page).filter({ hasText: CREDITS_WORDS.en.applied })).toBeVisible({ timeout: 20_000 });
  const written = canvas.sent.find((s) => s.table === 'pages')!.body.theme_json;
  // Nothing of Ticket is left: no example, no outlined icons, no name on the photo.
  expect(written.look).toEqual({ v: 1, theme: 'creditos', options: { lettering: 'wide', roleLine: 'above', mediaFrame: 'wide', ...(ticket.look.options.roleText ? { roleText: ticket.look.options.roleText } : {}) } });
  expect(written).toEqual(buildPremiumThemeJson(ticket, CREDITS, premiumExampleById(CREDITS, 'actor'), 'page1'));
  await expect.poll(async () => { const v = await creditsView(page); return [v.theme, v.pairs, v.wallets]; }, { timeout: 20_000 }).toEqual(['creditos', 3, 0]);
});

test('Credits on a Free plan: the card and the screen open, the action is Upgrade, and nothing is saved', async ({ page }) => {
  await sized(page, 390);
  const canvas = await openCanvas(page, page0({ plan: 'free', blocks: creditsBlocks() }));
  await openGallery(page, 'en');
  await panel(page).getByTestId('gallery-tab-premium').click();
  await expect(panel(page).getByTestId('premium-card-creditos').getByTestId('plan-lock-tag')).toHaveCount(1);
  await panel(page).getByTestId('premium-card-creditos').click();
  await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
  const s = await screen(page);
  expect(s.title).toBe('Credits');
  expect(s.action).toMatchObject({ text: WORDS.en.upgrade, kind: 'upgrade' });
  // The try-on is free to look at: the creator's own page as Credits.
  await panel(page).getByTestId('premium-preview').click();
  await expect(bar(page)).toBeVisible();
  await expect.poll(async () => (await creditsView(page)).theme, { timeout: 15_000 }).toBe('creditos');
  expect(await creditsView(page)).toMatchObject({ pairs: 3, films: 1, stills: true });
  expect(canvas.sent).toEqual([]);
  expect(canvas.checkouts()).toBe(0);
});

// ════════════════════════════════════════════════════════════════════════════
// SHOWCASE.LOOK.1 — the fifth card: Showcase. The same tab, screen, try-on and Apply.
// ════════════════════════════════════════════════════════════════════════════
const SHOWCASE = premiumThemeById('vitrina')!;
// Page, text, button, the colour on the button: as the brief gives them.
const SHOWCASE_SETS = {
  shop: ['#050505', '#EDEBE6', '#EDEBE6', '#050505'],
  creator: ['#F2EFE8', '#141414', '#B03A22', '#FFFFFF'],
  coach: ['#050505', '#FFFFFF', '#D8FF3D', '#0A0A0A'],
  photographer: ['#050505', '#EDEBE6', '#EDEBE6', '#050505'],
} as const;
type ShowcaseId = keyof typeof SHOWCASE_SETS;
const SHOWCASE_IDS = Object.keys(SHOWCASE_SETS) as ShowcaseId[];
const SHOWCASE_WORDS = {
  en: {
    name: 'Showcase', desc: 'Shop, docked button', names: { shop: 'Shop', creator: 'Creator', coach: 'Coach', photographer: 'Photos' },
    trying: 'Trying Showcase on your page. Nothing is saved yet.', applied: 'Showcase applied — backup saved in Snapshots', backup: 'Before template: Showcase',
  },
  es: {
    name: 'Vitrina', desc: 'Tienda con botón fijo', names: { shop: 'Tienda', creator: 'Creadora', coach: 'Coach', photographer: 'Fotógrafo' },
    trying: 'Probando Vitrina en tu página. Aún no se guarda nada.', applied: 'Se aplicó Vitrina — copia de seguridad guardada en Instantáneas', backup: 'Antes de la plantilla: Vitrina',
  },
} as const;
/** The WhatsApp link of the page below: the fourth link of the third block. */
const SHOWCASE_WHATSAPP = '00000000-0000-4000-8000-000000000304';
/** The page the Showcase checks start from: the usual blocks with a WhatsApp link among the links, and three products in a grid with a setting of its own. */
const showcaseBlocks = (): FixtureBlock[] => {
  const base = blocks();
  const links = base.find((b) => b.type === 'links')!;
  links.items = [...(links.items ?? []), { label: 'Chat on WhatsApp', subtitle: 'Replies in 1 h', url: 'https://wa.me/15550100' }];
  return [
    ...base,
    { type: 'product_cards', title: { layout: 'grid', show_prices: true }, items: [1, 2, 3].map((n) => ({ label: `Product ${n}`, price: 10 * n, currency: 'USD', url: `${FIXTURE}/product-${n}`, image_url: PHOTO })) },
  ];
};
async function openShowcase(page: Page, lang: Lang) {
  await openGallery(page, lang);
  await panel(page).getByTestId('gallery-tab-premium').click();
  const card = panel(page).getByTestId('premium-card-vitrina');
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
  await expect.poll(() => panel(page).getByTestId('premium-large-picture').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(480);
  await panelSettled(page);
}
/** The page as Showcase: read from the canvas or the visitor view, never from the hub's panel. */
const showcaseView = (page: Page) => page.evaluate(() => {
  const shown = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((n) => n.getBoundingClientRect().width > 0 && !n.closest('.fixed.top-16'));
  const name = shown('[data-name-scrim] h1, [data-name-card] input')[0];
  const dock = shown('.docked-bar')[0];
  const tryBar = shown('[data-testid="premium-tryon-bar"]')[0];
  return {
    theme: shown('[data-look-theme]')[0]?.getAttribute('data-look-theme') ?? null,
    edge: shown('[data-photo-edge]')[0]?.getAttribute('data-photo-edge') ?? null,
    name: name ? { color: getComputedStyle(name).color, family: getComputedStyle(name).fontFamily, caps: getComputedStyle(name).textTransform, size: getComputedStyle(name).fontSize } : null,
    // (Under the clean edge the panel paints its colour from 2rem down: the colour is read from that paint.)
    page: shown('[data-look-theme]')[0] ? (() => { const cs = getComputedStyle(shown('[data-testid="hero-sticky"] + div')[0]); return cs.backgroundImage.match(/rgb\(\d+, \d+, \d+\)/)?.[0] ?? cs.backgroundColor; })() : null,
    mosaic: shown('[data-product-mosaic]').length, tiles: shown('[data-mosaic-tile]').map((n) => n.getAttribute('data-mosaic-tile')),
    footer: shown('[data-look-footer="row"]').length, role: shown('[data-footer-role]')[0]?.textContent ?? null,
    dock: dock ? { item: dock.getAttribute('data-docked-item'), look: dock.getAttribute('data-docked-bar'), title: dock.querySelector('[data-docked-title]')?.textContent ?? null, go: getComputedStyle(dock.querySelector('[data-docked-go]')!).backgroundColor } : null,
    // The docked link ends above the try-on bar when there is one.
    dockAboveBar: dock && tryBar ? Math.round(tryBar.getBoundingClientRect().top - dock.getBoundingClientRect().bottom) : null,
    whatsapp: shown('a[href^="https://wa.me/"]:not(.docked-bar)').length,
    room: shown('[data-dock-room]').length,
    events: shown('[data-testid="events-block"]').length, ticker: shown('[data-text-display="ticker"]').length,
    editing: shown('input[placeholder^="@"]').length > 0,
    sideScroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
});

for (const [lang, width] of [['en', 390], ['en', 360], ['en', 1440], ['es', 360]] as const) {
  test(`${lang} ${width}: the Premium tab shows six cards, Showcase the first of the third row — its picture, name and line — and the Showcase screen with its four examples`, async ({ page }) => {
    const W = WORDS[lang];
    const T = SHOWCASE_WORDS[lang];
    await sized(page, width);
    const canvas = await openCanvas(page, page0({ lang }));
    const mark = canvas.wire.length;
    await openGallery(page, lang);
    await panel(page).getByTestId('gallery-tab-premium').click();
    // Five cards, two a row, all one size: Showcase starts the third row, under Ticket.
    const cards = await panel(page).getByTestId('premium-grid').evaluate((el) => [...el.children].map((c) => { const r = c.getBoundingClientRect(); return { id: c.getAttribute('data-testid'), top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) }; }));
    expect(cards.map((c) => c.id)).toEqual(['premium-card-cartel', 'premium-card-hoja', 'premium-card-pase', 'premium-card-creditos', 'premium-card-vitrina', 'premium-card-mostrador']);
    expect([cards[4].left, cards[4].width, cards[4].height]).toEqual([cards[2].left, cards[0].width, cards[0].height]);
    expect(cards[4].top).toBeGreaterThanOrEqual(cards[2].top + cards[2].height);
    // The Showcase card: the Shop picture in the viewer's language, its name, a chevron, one line that is not cut.
    const card = panel(page).getByTestId('premium-card-vitrina');
    await card.scrollIntoViewIfNeeded();
    await expect.poll(() => card.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(480);
    const c = await card.evaluate((el) => {
      const img = el.querySelector('img')!;
      const [row, line] = [...el.querySelectorAll(':scope > span > span')] as HTMLElement[];
      const r = el.getBoundingClientRect();
      const box = el.closest('.fixed.top-16')!.getBoundingClientRect();
      return { tag: el.tagName, src: img.currentSrc || img.src, natural: [img.naturalWidth, img.naturalHeight], name: row.querySelector('span')!.textContent, chevronLast: row.lastElementChild === row.querySelector('svg'), pill: !!el.querySelector('[data-testid="plan-lock-tag"]'), line: line.textContent, cut: line.scrollWidth > line.clientWidth, inside: r.left >= box.left - 0.5 && r.right <= box.right + 0.5 };
    });
    expect(c.src).toMatch(new RegExp(`showcase-shop-${lang}[-.\\w]*\\.webp`));
    expect(c).toMatchObject({ tag: 'BUTTON', natural: [480, 854], name: T.name, chevronLast: true, pill: false, line: T.desc, inside: true });
    // Whole in both languages, at 360 too: the line ends without an ellipsis.
    expect(c.cut, 'the line is whole').toBe(false);

    // The Showcase screen: its name, Shop large on opening, the four examples in one row.
    await card.click();
    await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
    await expect.poll(() => panel(page).locator('[data-testid^="premium-example-"] img').evaluateAll((imgs) => imgs.every((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth === 480))).toBe(true);
    let s = await screen(page);
    expect(s.title).toBe(T.name);
    expect(s.large.example).toBe('shop');
    expect(s.large.src).toMatch(new RegExp(`showcase-shop-${lang}[-.\\w]*\\.webp`));
    expect([s.large.box.width, s.large.box.height]).toEqual([218, 392]);
    expect(s.examples.map((e) => e.id)).toEqual(SHOWCASE_IDS);
    expect(s.examples.map((e) => e.name)).toEqual(SHOWCASE_IDS.map((id) => T.names[id]));
    expect(new Set(s.examples.map((e) => Math.round(e.box.top)))).toHaveProperty('size', 1);
    expect(s.examples.every((e) => !e.cut), 'each example name is whole').toBe(true);
    expect(s.examples.map((e) => e.src.match(/showcase-(\w+)-(en|es)/)?.slice(1, 3))).toEqual(SHOWCASE_IDS.map((id) => [id, lang]));
    expect(s.overflow).toBeLessThanOrEqual(0);
    expect(s.widest).toBeLessThanOrEqual(s.panel.right + 0.5);
    expect(s.preview).toBe(W.preview);
    expect(s.action).toMatchObject({ text: W.apply, kind: 'apply', disabled: false, lock: false });
    // Each example: selected, and large.
    for (const id of ['creator', 'coach', 'photographer'] as const) {
      await panel(page).getByTestId(`premium-example-${id}`).click();
      await expect(panel(page).getByTestId('premium-large-picture')).toHaveAttribute('data-example', id);
      s = await screen(page);
      expect(s.large.src).toMatch(new RegExp(`showcase-${id}-${lang}[-.\\w]*\\.webp`));
      expect(s.examples.filter((e) => e.pressed === 'true').map((e) => e.id)).toEqual([id]);
    }
    // Back: the gallery, on the Premium tab, the five cards still there. Looking sent nothing.
    await panel(page).getByTestId('premium-screen-back').click();
    for (const id of ['cartel', 'hoja', 'pase', 'creditos', 'vitrina', 'mostrador']) await expect(panel(page).getByTestId(`premium-card-${id}`)).toHaveCount(1);
    expect(canvas.wire.slice(mark)).toEqual([]);
    expect(canvas.sent).toEqual([]);
  });
}

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: Showcase — Preview puts it on the creator's own page with the WhatsApp link docked and sends nothing; Apply saves the backup, ONE theme write, then the product block; the links, the dates and the text are not written`, async ({ page }) => {
    const T = SHOWCASE_WORDS[lang];
    const [bgHex, textHex, buttonHex, onButtonHex] = SHOWCASE_SETS.creator;
    await sized(page, lang === 'en' ? 390 : 1440);
    const canvas = await openCanvas(page, page0({ lang, blocks: showcaseBlocks() }));
    const mark = canvas.wire.length;
    const titlesBefore = Object.fromEntries(canvas.blocks.map((b) => [b.id, b.title]));
    expect(await showcaseView(page)).toMatchObject({ theme: null, mosaic: 0, footer: 0, dock: null, room: 0, whatsapp: 1, editing: true });

    await openShowcase(page, lang);
    await panel(page).getByTestId('premium-example-creator').click();
    await panel(page).getByTestId('premium-preview').click();
    await expect(panel(page)).toHaveCount(0, { timeout: 15_000 });
    await expect(bar(page)).toBeVisible();
    // The visitor view of the creator's own page as Showcase in the example's colours: the clean edge, the
    // small wordmark, the mosaic, the footer row with the short line, and the WhatsApp link docked above the bar.
    await expect.poll(async () => (await showcaseView(page)).theme, { timeout: 15_000 }).toBe('vitrina');
    await expect.poll(async () => (await showcaseView(page)).dock?.item ?? null, { timeout: 15_000 }).toBe(SHOWCASE_WHATSAPP);
    const tried = await showcaseView(page);
    expect(tried).toMatchObject({
      editing: false, edge: 'reveal', page: css(bgHex), mosaic: 1, tiles: ['wide', 'half', 'half'], footer: 1, role: 'Your City',
      dock: { item: SHOWCASE_WHATSAPP, look: 'light', title: 'Chat on WhatsApp', go: css(buttonHex) }, whatsapp: 0, room: 1, events: 1, ticker: 1,
    });
    expect(tried.name).toMatchObject({ color: css(textHex), caps: 'uppercase', size: '13px' });
    expect(tried.name!.family).toMatch(/DM Sans/);
    // (16px above the try-on bar; on the desktop stage the phone is drawn scaled, so a little less on screen.)
    expect(tried.dockAboveBar, 'the docked link sits above the try-on bar').toBeGreaterThanOrEqual(12);
    expect(tried.dockAboveBar).toBeLessThanOrEqual(16);
    await expect(bar(page)).toContainText(T.trying);
    expect(canvas.wire.slice(mark)).toEqual([]);
    expect(canvas.sent).toEqual([]);

    // Apply, from the bar.
    await bar(page).getByTestId('premium-action').click();
    await expect(toast(page).filter({ hasText: T.applied })).toBeVisible({ timeout: 20_000 });
    await expect(bar(page)).toHaveCount(0);
    await expect.poll(async () => { const v = await showcaseView(page); return [v.theme, v.editing]; }, { timeout: 20_000 }).toEqual(['vitrina', true]);
    // The order, across every table: the backup, ONE theme write, then the product block's title.
    expect(canvas.sent.map((s) => `${s.method} ${s.table}`)).toEqual(['POST profile_snapshots', 'PATCH pages', 'PATCH blocks']);
    expect(canvas.wire.slice(mark)).toEqual(['POST /rest/v1/profile_snapshots', 'PATCH /rest/v1/pages', 'PATCH /rest/v1/blocks']);
    const [snapshot, themeWrite, title] = canvas.sent;
    const raw = canvas.raw();
    expect(snapshot.body).toMatchObject({ name: T.backup, kind: 'auto' });
    expect(snapshot.body.payload.theme_json).toEqual(raw);
    // The theme, by value: what the registry builds from the page's links, and written out.
    const written = themeWrite.body.theme_json;
    expect(Object.keys(themeWrite.body)).toEqual(['theme_json']);
    const links = canvas.blocks.find((b) => b.type === 'links' && b.is_enabled)!;
    const products = canvas.blocks.find((b) => b.type === 'product_cards' && b.is_enabled)!;
    expect(written).toEqual(buildPremiumThemeJson(raw, SHOWCASE, premiumExampleById(SHOWCASE, 'creator'), 'page1', [{ id: links.id, type: 'links', is_enabled: true, items: canvas.items.filter((i) => i.block_id === links.id).map((i) => ({ id: i.id, url: i.url })) }]));
    // (No example is remembered. The short line the creator had typed is kept; the page's first WhatsApp link is docked.)
    expect(written.look).toEqual({ v: 1, theme: 'vitrina', options: {
      photoTreatment: 'clean', namePlacement: 'below', nameAlign: 'left', handlePosition: 'beside', iconsPlacement: 'beside', iconsAlign: 'right',
      taglineSize: 'headline', emailField: 'underline', roleLine: 'footer', roleText: 'Your City', dockedLink: SHOWCASE_WHATSAPP,
    } });
    expect(written.typography).toEqual({ ...raw.typography, font: 'dmsans', text_color: textHex, display_font: 'dmsans', font_everywhere: true });
    expect(written.background).toEqual({ ...raw.background, type: 'solid', solid_color: bgHex, gradient_css: '', image_url: '', source: null });
    expect(written.buttons).toEqual({ ...raw.buttons, fill_color: buttonHex, text_color: onButtonHex });
    expect(written.pages).toEqual({ ...raw.pages, page1: { ...raw.pages.page1, style: 'hero' } });
    const rest = (t: Row) => Object.fromEntries(Object.entries(t).filter(([k]) => !['look', 'typography', 'background', 'buttons', 'pages'].includes(k)));
    expect(rest(written)).toEqual(rest(raw));
    // The product block becomes a mosaic and keeps its own setting; no other block's title is written.
    expect(title.id).toBe(products.id);
    expect(JSON.parse(title.body.title)).toEqual({ layout: 'mosaic', show_prices: true });
    for (const b of canvas.blocks.filter((row) => row.id !== products.id)) expect(b.title, `${b.type} is as it was`).toBe(titlesBefore[b.id]);
    expect(canvas.checkouts()).toBe(0);

    // What Apply sent, read back by a visitor: the Showcase page in the example's colours, the WhatsApp link docked.
    const blocksNow = showcaseBlocks().map((b) => ({ ...b, title: canvas.blocks.find((row) => row.type === b.type)!.title }));
    await sized(page, 390);
    await openPublic(page, { blocks: blocksNow, theme: written, plan: 'pro' });
    await expect(page.locator('.docked-bar')).toBeVisible({ timeout: 15_000 });
    expect(await showcaseView(page)).toMatchObject({ theme: 'vitrina', edge: 'reveal', page: css(bgHex), mosaic: 1, footer: 1, role: 'Your City', dock: { item: SHOWCASE_WHATSAPP, look: 'light' }, whatsapp: 0, room: 1, events: 1, sideScroll: 0 });
    // …and by a Free owner's visitor: today's hero page — no theme, the product grid, no docked link, the link in its block.
    await openPublic(page, { blocks: blocksNow, theme: written, plan: 'free' });
    const free = await showcaseView(page);
    expect(free).toMatchObject({ theme: null, mosaic: 0, footer: 0, dock: null, room: 0, whatsapp: 1, events: 1, sideScroll: 0 });
    expect(free.name).toMatchObject({ caps: 'none' });
  });
}

test('Showcase over a Credits page, then Poster over Showcase: each Apply leaves one whole page', async ({ page }) => {
  await sized(page, 390);
  const credits = buildPremiumThemeJson(savedTheme(null, page0()), CREDITS, premiumExampleById(CREDITS, 'actor'), 'page1') as Row;
  const canvas = await openCanvas(page, page0({ blocks: showcaseBlocks(), theme: credits }));
  await openShowcase(page, 'en');
  await panel(page).getByTestId('premium-action').click();
  await expect(toast(page).filter({ hasText: SHOWCASE_WORDS.en.applied })).toBeVisible({ timeout: 20_000 });
  const written = canvas.sent.find((s) => s.table === 'pages')!.body.theme_json;
  // Nothing of Credits is left: no wide lettering, no line above the name, no wide stills.
  expect(written.look.theme).toBe('vitrina');
  expect(Object.keys(written.look.options).filter((k) => ['lettering', 'mediaFrame'].includes(k))).toEqual([]);
  expect(written.look.options).toMatchObject({ roleLine: 'footer', dockedLink: SHOWCASE_WHATSAPP });
  await expect.poll(async () => { const v = await showcaseView(page); return [v.theme, v.mosaic, v.dock]; }, { timeout: 20_000 }).toEqual(['vitrina', 1, null]);

  // Poster over it: the Showcase options go; the docked link, the creator's own choice, stays docked.
  const mark = canvas.sent.length;
  await openGallery(page, 'en');
  await panel(page).getByTestId('gallery-tab-premium').click();
  await panel(page).getByTestId('premium-card-cartel').click();
  await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
  await panelSettled(page);
  await panel(page).getByTestId('premium-action').click();
  await expect.poll(() => canvas.sent.slice(mark).filter((s) => s.table === 'pages').length, { timeout: 20_000 }).toBe(1);
  const poster = canvas.sent.slice(mark).find((s) => s.table === 'pages')!.body.theme_json;
  expect(poster.look.theme).toBe('cartel');
  expect(Object.keys(poster.look.options).filter((k) => ['taglineSize', 'emailField'].includes(k))).toEqual([]);
  expect(poster.look.options.dockedLink).toBe(SHOWCASE_WHATSAPP);
  await expect.poll(async () => (await showcaseView(page)).theme, { timeout: 20_000 }).toBe('cartel');
});

test('Showcase on a Free plan: the card and the screen open, the action is Upgrade, and nothing is saved', async ({ page }) => {
  await sized(page, 390);
  const canvas = await openCanvas(page, page0({ plan: 'free', blocks: showcaseBlocks() }));
  await openGallery(page, 'en');
  await panel(page).getByTestId('gallery-tab-premium').click();
  const card = panel(page).getByTestId('premium-card-vitrina');
  await card.scrollIntoViewIfNeeded();
  await expect(card.getByTestId('plan-lock-tag')).toHaveCount(1);
  await card.click();
  await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
  const s = await screen(page);
  expect(s.title).toBe('Showcase');
  expect(s.action).toMatchObject({ text: WORDS.en.upgrade, kind: 'upgrade' });
  // The try-on is free to look at: the creator's own page as Showcase, the WhatsApp link docked.
  await panel(page).getByTestId('premium-preview').click();
  await expect(bar(page)).toBeVisible();
  await expect.poll(async () => (await showcaseView(page)).theme, { timeout: 15_000 }).toBe('vitrina');
  await expect.poll(async () => (await showcaseView(page)).dock?.item ?? null, { timeout: 15_000 }).toBe(SHOWCASE_WHATSAPP);
  expect(await showcaseView(page)).toMatchObject({ mosaic: 1, footer: 1, whatsapp: 0 });
  expect(canvas.sent).toEqual([]);
  expect(canvas.checkouts()).toBe(0);
});

// ════════════════════════════════════════════════════════════════════════════
// STOREFRONT.LOOK.1 — the sixth card: Storefront. The same tab, screen, try-on and Apply.
// ════════════════════════════════════════════════════════════════════════════
const STORE = premiumThemeById('mostrador')!;
// Page, text, band, the colour on the band: as the brief gives them.
const STORE_SETS = {
  cafe: ['#F5F6F2', '#14261D', '#1F4D3A', '#F5F6F2'],
  salon: ['#F6F5F3', '#1A1A1A', '#8C2F4B', '#FFFFFF'],
  shop: ['#0A0A0A', '#F4F4F4', '#C9A55C', '#0A0A0A'],
  studio: ['#0A0A0A', '#F4F4F4', '#D8FF3D', '#0A0A0A'],
} as const;
type StoreId = keyof typeof STORE_SETS;
const STORE_IDS = Object.keys(STORE_SETS) as StoreId[];
const STORE_WORDS = {
  en: {
    name: 'Storefront', desc: 'Shop, menu and hours', names: { cafe: 'Café', salon: 'Salon', shop: 'Shop', studio: 'Studio' },
    trying: 'Trying Storefront on your page. Nothing is saved yet.', applied: 'Storefront applied — backup saved in Snapshots', backup: 'Before template: Storefront',
  },
  es: {
    name: 'Mostrador', desc: 'Tienda, menú y horario', names: { cafe: 'Café', salon: 'Salón', shop: 'Tienda', studio: 'Estudio' },
    trying: 'Probando Mostrador en tu página. Aún no se guarda nada.', applied: 'Se aplicó Mostrador — copia de seguridad guardada en Instantáneas', backup: 'Antes de la plantilla: Mostrador',
  },
} as const;
const SIX = ['cartel', 'hoja', 'pase', 'creditos', 'vitrina', 'mostrador'];
/** The page the Storefront checks start from: the links with a picture and no featured link yet, and three products in a filmstrip. */
const storeBlocks = (): FixtureBlock[] => {
  const base = blocks();
  const links = base.find((b) => b.type === 'links')!;
  links.items = links.items!.map((item) => ({ ...item, style_json: null }));
  return [
    ...base,
    { type: 'product_cards', title: { layout: 'filmstrip', show_prices: true }, items: [1, 2, 3].map((n) => ({ label: `Product ${n}`, price: 10 * n, currency: 'USD', url: `${FIXTURE}/product-${n}`, image_url: PHOTO })) },
  ];
};
async function openStore(page: Page, lang: Lang) {
  await openGallery(page, lang);
  await panel(page).getByTestId('gallery-tab-premium').click();
  const card = panel(page).getByTestId('premium-card-mostrador');
  await card.scrollIntoViewIfNeeded();
  await card.click();
  await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
  await expect.poll(() => panel(page).getByTestId('premium-large-picture').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(480);
  await panelSettled(page);
}
/** The page as Storefront: read from the canvas or the visitor view, never from the hub's panel. */
const storeView = (page: Page) => page.evaluate(() => {
  const shown = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((n) => n.getBoundingClientRect().width > 0 && !n.closest('.fixed.top-16'));
  const sign = shown('.band-sign')[0];
  const name = shown('.band-sign h1, [data-name-scrim] h1, [data-name-card] input')[0];
  return {
    theme: shown('[data-look-theme]')[0]?.getAttribute('data-look-theme') ?? null,
    band: shown('[data-band]').length > 0,
    sign: sign ? { bg: getComputedStyle(sign).backgroundColor, color: getComputedStyle(sign.querySelector('h1')!).color, role: sign.querySelector('[data-role-line]')?.textContent ?? null, icons: sign.querySelectorAll('.icon-outlined').length } : null,
    name: name ? { family: getComputedStyle(name).fontFamily } : null,
    handle: shown('[data-name-scrim] p').filter((n) => /^@/.test(n.textContent ?? '')).length,
    menus: shown('[data-link-style="menu"]').length, lines: shown('.menu-line').length, special: shown('[data-link-featured] .menu-special').length,
    shop: shown('[data-shop-cards]').length, cards: shown('[data-shop-card]').length,
    tag: shown('[data-status-tag]').length,
    events: shown('[data-testid="events-block"]').length, ticker: shown('[data-text-display="ticker"]').length,
    editing: shown('input[placeholder^="@"]').length > 0,
    sideScroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
});

for (const [lang, width] of [['en', 390], ['en', 360], ['en', 1440], ['es', 360]] as const) {
  test(`${lang} ${width}: the Premium tab shows six cards, Storefront the second of the third row — its picture, name and line — and the Storefront screen with its four examples`, async ({ page }) => {
    const W = WORDS[lang];
    const T = STORE_WORDS[lang];
    await sized(page, width);
    const canvas = await openCanvas(page, page0({ lang }));
    const mark = canvas.wire.length;
    await openGallery(page, lang);
    await panel(page).getByTestId('gallery-tab-premium').click();
    // Six cards, two a row, all one size: Storefront is beside Showcase, under Credits.
    const cards = await panel(page).getByTestId('premium-grid').evaluate((el) => [...el.children].map((c) => { const r = c.getBoundingClientRect(); return { id: c.getAttribute('data-testid'), top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) }; }));
    expect(cards.map((c) => c.id)).toEqual(SIX.map((id) => `premium-card-${id}`));
    expect([cards[5].top, cards[5].left, cards[5].width, cards[5].height]).toEqual([cards[4].top, cards[3].left, cards[0].width, cards[0].height]);
    // The Storefront card: the Café picture in the viewer's language, its name, a chevron, one line that is not cut.
    const card = panel(page).getByTestId('premium-card-mostrador');
    await card.scrollIntoViewIfNeeded();
    await expect.poll(() => card.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(480);
    const c = await card.evaluate((el) => {
      const img = el.querySelector('img')!;
      const [row, line] = [...el.querySelectorAll(':scope > span > span')] as HTMLElement[];
      const r = el.getBoundingClientRect();
      const box = el.closest('.fixed.top-16')!.getBoundingClientRect();
      return { tag: el.tagName, src: img.currentSrc || img.src, natural: [img.naturalWidth, img.naturalHeight], name: row.querySelector('span')!.textContent, chevronLast: row.lastElementChild === row.querySelector('svg'), pill: !!el.querySelector('[data-testid="plan-lock-tag"]'), line: line.textContent, cut: line.scrollWidth > line.clientWidth, inside: r.left >= box.left - 0.5 && r.right <= box.right + 0.5 };
    });
    expect(c.src).toMatch(new RegExp(`storefront-cafe-${lang}[-.\\w]*\\.webp`));
    expect(c).toMatchObject({ tag: 'BUTTON', natural: [480, 854], name: T.name, chevronLast: true, pill: false, line: T.desc, inside: true });
    // Whole in both languages, at 360 too: the line ends without an ellipsis.
    expect(c.cut, 'the line is whole').toBe(false);

    // The Storefront screen: its name, Café large on opening, the four examples in one row.
    await card.click();
    await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
    await expect.poll(() => panel(page).locator('[data-testid^="premium-example-"] img').evaluateAll((imgs) => imgs.every((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth === 480))).toBe(true);
    let s = await screen(page);
    expect(s.title).toBe(T.name);
    expect(s.large.example).toBe('cafe');
    expect(s.large.src).toMatch(new RegExp(`storefront-cafe-${lang}[-.\\w]*\\.webp`));
    expect([s.large.box.width, s.large.box.height]).toEqual([218, 392]);
    expect(s.examples.map((e) => e.id)).toEqual(STORE_IDS);
    expect(s.examples.map((e) => e.name)).toEqual(STORE_IDS.map((id) => T.names[id]));
    expect(new Set(s.examples.map((e) => Math.round(e.box.top)))).toHaveProperty('size', 1);
    expect(s.examples.every((e) => !e.cut), 'each example name is whole').toBe(true);
    expect(s.examples.map((e) => e.src.match(/storefront-(\w+)-(en|es)/)?.slice(1, 3))).toEqual(STORE_IDS.map((id) => [id, lang]));
    expect(s.overflow).toBeLessThanOrEqual(0);
    expect(s.widest).toBeLessThanOrEqual(s.panel.right + 0.5);
    expect(s.preview).toBe(W.preview);
    expect(s.action).toMatchObject({ text: W.apply, kind: 'apply', disabled: false, lock: false });
    for (const id of ['salon', 'shop', 'studio'] as const) {
      await panel(page).getByTestId(`premium-example-${id}`).click();
      await expect(panel(page).getByTestId('premium-large-picture')).toHaveAttribute('data-example', id);
      s = await screen(page);
      expect(s.large.src).toMatch(new RegExp(`storefront-${id}-${lang}[-.\\w]*\\.webp`));
      expect(s.examples.filter((e) => e.pressed === 'true').map((e) => e.id)).toEqual([id]);
    }
    // Back: the gallery, on the Premium tab, the six cards still there. Looking sent nothing.
    await panel(page).getByTestId('premium-screen-back').click();
    for (const id of SIX) await expect(panel(page).getByTestId(`premium-card-${id}`)).toHaveCount(1);
    expect(canvas.wire.slice(mark)).toEqual([]);
    expect(canvas.sent).toEqual([]);
  });
}

for (const lang of ['en', 'es'] as const) {
  test(`${lang}: Storefront — Preview puts it on the creator's own page (the band, menu lines with the pictured link featured, shop cards) and sends nothing; Apply saves the backup, ONE theme write, the links and product blocks, then the featured link; the dates and the text are not written`, async ({ page }) => {
    const T = STORE_WORDS[lang];
    const [bgHex, textHex, bandHex, onBandHex] = STORE_SETS.salon;
    await sized(page, lang === 'en' ? 390 : 1440);
    const canvas = await openCanvas(page, page0({ lang, blocks: storeBlocks() }));
    const mark = canvas.wire.length;
    const titlesBefore = Object.fromEntries(canvas.blocks.map((b) => [b.id, b.title]));
    expect(await storeView(page)).toMatchObject({ theme: null, band: false, menus: 0, shop: 0, editing: true });

    await openStore(page, lang);
    await panel(page).getByTestId('premium-example-salon').click();
    await panel(page).getByTestId('premium-preview').click();
    await expect(panel(page)).toHaveCount(0, { timeout: 15_000 });
    await expect(bar(page)).toBeVisible();
    // The visitor view of the creator's own page as Storefront in the example's colours: the band with the
    // name, the short line and the ringed icons; no @handle; menu lines with the pictured link as the featured item; shop cards.
    await expect.poll(async () => (await storeView(page)).theme, { timeout: 15_000 }).toBe('mostrador');
    const tried = await storeView(page);
    expect(tried).toMatchObject({
      editing: false, band: true, sign: { bg: css(bandHex), color: css(onBandHex), role: 'Your City', icons: 4 }, handle: 0,
      menus: 1, lines: 2, special: 1, shop: 1, cards: 3, tag: 0, events: 1, ticker: 1,
    });
    expect(tried.name!.family).toMatch(/Lora/);
    await expect(bar(page)).toContainText(T.trying);
    expect(canvas.wire.slice(mark)).toEqual([]);
    expect(canvas.sent).toEqual([]);

    // Apply, from the bar.
    await bar(page).getByTestId('premium-action').click();
    await expect(toast(page).filter({ hasText: T.applied })).toBeVisible({ timeout: 20_000 });
    await expect(bar(page)).toHaveCount(0);
    await expect.poll(async () => { const v = await storeView(page); return [v.theme, v.editing]; }, { timeout: 20_000 }).toEqual(['mostrador', true]);
    // The order, across every table: the backup, ONE theme write, the two block titles, then the featured link.
    expect(canvas.sent.map((s) => `${s.method} ${s.table}`)).toEqual(['POST profile_snapshots', 'PATCH pages', 'PATCH blocks', 'PATCH blocks', 'PATCH block_items']);
    const [snapshot, themeWrite, ...rest] = canvas.sent;
    const raw = canvas.raw();
    expect(snapshot.body).toMatchObject({ name: T.backup, kind: 'auto' });
    expect(snapshot.body.payload.theme_json).toEqual(raw);
    // The theme, by value: what the registry builds, and written out.
    const written = themeWrite.body.theme_json;
    expect(Object.keys(themeWrite.body)).toEqual(['theme_json']);
    const links = canvas.blocks.find((b) => b.type === 'links' && b.is_enabled)!;
    const products = canvas.blocks.find((b) => b.type === 'product_cards' && b.is_enabled)!;
    expect(written).toEqual(buildPremiumThemeJson(raw, STORE, premiumExampleById(STORE, 'salon'), 'page1'));
    // (The short line the creator had typed is kept; the @handle is not switched off; no hours are invented.)
    expect(written.look).toEqual({ v: 1, theme: 'mostrador', options: {
      photoTreatment: 'clean', nameAlign: 'left', roleLine: 'beside', iconsStyle: 'outlined', iconsPlacement: 'band', iconsAlign: 'right', statusPill: 'openNow', roleText: 'Your City',
    } });
    expect('businessHours' in written).toBe(false);
    expect(written.typography).toEqual({ ...raw.typography, font: 'lora', text_color: textHex, display_font: 'lora', font_everywhere: true });
    expect(written.background).toEqual({ ...raw.background, type: 'solid', solid_color: bgHex, gradient_css: '', image_url: '', source: null });
    expect(written.buttons).toEqual({ ...raw.buttons, fill_color: bandHex, text_color: onBandHex });
    expect(written.pages).toEqual({ ...raw.pages, page1: { ...raw.pages.page1, style: 'band' } });
    const others = (t: Row) => Object.fromEntries(Object.entries(t).filter(([k]) => !['look', 'typography', 'background', 'buttons', 'pages'].includes(k)));
    expect(others(written)).toEqual(others(raw));
    // The links block becomes Menu lines and keeps its heading; the products a Grid with their own setting; nothing else.
    const titles = rest.filter((s) => s.table === 'blocks');
    expect(titles.map((s) => s.id).sort()).toEqual([links.id, products.id].sort());
    expect(JSON.parse(titles.find((s) => s.id === links.id)!.body.title)).toEqual({ heading: 'My links', display: 'menu' });
    expect(JSON.parse(titles.find((s) => s.id === products.id)!.body.title)).toEqual({ layout: 'grid', show_prices: true });
    for (const b of canvas.blocks.filter((row) => ![links.id, products.id].includes(row.id))) expect(b.title, `${b.type} is as it was`).toBe(titlesBefore[b.id]);
    // The featured item: the first link with a picture, and only its style.
    const feature = rest.find((s) => s.table === 'block_items')!;
    const main = canvas.items.find((i) => i.block_id === links.id && i.label === 'Main Link')!;
    expect([feature.id, feature.body]).toEqual([main.id, { style_json: { card: 'featured' } }]);
    expect(canvas.checkouts()).toBe(0);

    // What Apply sent, read back by a visitor: the Storefront page in the example's colours.
    const blocksNow = storeBlocks().map((b) => ({
      ...b, title: canvas.blocks.find((row) => row.type === b.type)!.title,
      items: b.items?.map((item) => (item.label === 'Main Link' ? { ...item, style_json: { card: 'featured' } } : item)),
    }));
    await sized(page, 390);
    await openPublic(page, { blocks: blocksNow, theme: written, plan: 'pro' });
    expect(await storeView(page)).toMatchObject({ theme: 'mostrador', band: true, sign: { bg: css(bandHex), role: 'Your City', icons: 4 }, handle: 0, menus: 1, special: 1, shop: 1, cards: 3, tag: 0, events: 1, sideScroll: 0 });
    // …and by a Free owner's visitor: today's hero page — no theme, no band, the @handle, the links as buttons, the product grid.
    await openPublic(page, { blocks: blocksNow, theme: written, plan: 'free' });
    expect(await storeView(page)).toMatchObject({ theme: null, band: false, sign: null, handle: 1, menus: 0, special: 0, shop: 0, tag: 0, events: 1, sideScroll: 0 });
  });
}

test('Storefront over a Showcase page, then Poster over Storefront, then a free page style: each leaves one whole page', async ({ page }) => {
  await sized(page, 390);
  const showcase = buildPremiumThemeJson(savedTheme(null, page0()), SHOWCASE, premiumExampleById(SHOWCASE, 'creator'), 'page1') as Row;
  const canvas = await openCanvas(page, page0({ blocks: storeBlocks(), theme: showcase }));
  await openStore(page, 'en');
  await panel(page).getByTestId('premium-action').click();
  await expect(toast(page).filter({ hasText: STORE_WORDS.en.applied })).toBeVisible({ timeout: 20_000 });
  const written = canvas.sent.find((s) => s.table === 'pages')!.body.theme_json;
  // Nothing of Showcase is left: no headline bio, no underline field, no footer line.
  expect(written.look.theme).toBe('mostrador');
  expect(Object.keys(written.look.options).filter((k) => ['taglineSize', 'emailField', 'handlePosition', 'namePlacement'].includes(k))).toEqual([]);
  expect(written.look.options).toMatchObject({ roleLine: 'beside', iconsPlacement: 'band', statusPill: 'openNow' });
  expect(written.pages.page1.style).toBe('band');
  await expect.poll(async () => { const v = await storeView(page); return [v.theme, v.band, v.menus, v.shop]; }, { timeout: 20_000 }).toEqual(['mostrador', true, 1, 1]);

  // Poster over it: the band and the Storefront options go.
  const mark = canvas.sent.length;
  await openGallery(page, 'en');
  await panel(page).getByTestId('gallery-tab-premium').click();
  await panel(page).getByTestId('premium-card-cartel').click();
  await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
  await panelSettled(page);
  await panel(page).getByTestId('premium-action').click();
  await expect.poll(() => canvas.sent.slice(mark).filter((s) => s.table === 'pages').length, { timeout: 20_000 }).toBe(1);
  const poster = canvas.sent.slice(mark).find((s) => s.table === 'pages')!.body.theme_json;
  expect(poster.look.theme).toBe('cartel');
  expect(poster.pages.page1.style).toBe('hero');
  expect(Object.keys(poster.look.options).filter((k) => ['statusPill', 'iconsStyle', 'iconsAlign'].includes(k))).toEqual([]);
  await expect.poll(async () => { const v = await storeView(page); return [v.theme, v.band, v.menus]; }, { timeout: 20_000 }).toEqual(['cartel', false, 0]);
});

test('Storefront on a Free plan: the card and the screen open, the action is Upgrade, and nothing is saved', async ({ page }) => {
  await sized(page, 390);
  const canvas = await openCanvas(page, page0({ plan: 'free', blocks: storeBlocks() }));
  await openGallery(page, 'en');
  await panel(page).getByTestId('gallery-tab-premium').click();
  const card = panel(page).getByTestId('premium-card-mostrador');
  await card.scrollIntoViewIfNeeded();
  await expect(card.getByTestId('plan-lock-tag')).toHaveCount(1);
  await card.click();
  await expect(panel(page).getByTestId('premium-theme-screen')).toBeVisible();
  const s = await screen(page);
  expect(s.title).toBe('Storefront');
  expect(s.action).toMatchObject({ text: WORDS.en.upgrade, kind: 'upgrade' });
  // The try-on is free to look at: the creator's own page as Storefront.
  await panel(page).getByTestId('premium-preview').click();
  await expect(bar(page)).toBeVisible();
  await expect.poll(async () => (await storeView(page)).theme, { timeout: 15_000 }).toBe('mostrador');
  expect(await storeView(page)).toMatchObject({ band: true, menus: 1, special: 1, shop: 1 });
  expect(canvas.sent).toEqual([]);
  expect(canvas.checkouts()).toBe(0);
});

test('the Design screen has no Premium tab', async ({ page }) => {
  await sized(page, test.info().project.name === 'mobile' ? 390 : 1440);
  await openCanvas(page, page0());
  await page.getByRole('button', { name: /^Edit Profile$/ }).filter({ visible: true }).first().click();
  await panelSettled(page);
  await panel(page).getByRole('button', { name: WORDS.en.design }).first().click();
  await expect(panel(page).getByRole('heading', { name: WORDS.en.design })).toBeVisible({ timeout: 15_000 });
  await expect(panel(page).getByTestId('gallery-tab-premium')).toHaveCount(0);
  await expect(panel(page).getByTestId('premium-grid')).toHaveCount(0);
  // (Its own copy of the gallery sits behind a closed switch and cannot be opened here; that it
  // keeps two tabs is read from the source by scripts/premium-themes.test.mjs.)
});
