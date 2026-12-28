// PREMIUM.TAB.1 — unit checks for src/lib/premium-themes.ts: the registry, what
// applying a premium theme writes (by value), and the apply path's gate and
// order. Runner: tsx, wired into `npm run guard`. No DB, no React, no network:
// the apply path takes a fake client and a fake capture.
//   npx tsx scripts/premium-themes.test.mjs
//
// The expected values are written out from the brief, not read from the module.

import assert from 'node:assert/strict';
import {
  PREMIUM_THEMES,
  applyPremiumTheme,
  buildPremiumThemeJson,
  premiumBlockChanges,
  premiumBlockTitle,
  premiumExampleById,
  premiumRefusalFor,
  premiumThemeById,
  wearPremiumBlocks,
  writeGalleryLayout,
  linkToFeature,
} from '../src/lib/premium-themes';
import { resolveLinkStyle } from '../src/lib/link-styles';
import { clearLook, clearLookTheme, resolveLook, writeLookTheme } from '../src/lib/page-look';
import { productLayoutOf } from '../src/lib/showcase';

let passed = 0;
const ok = (m) => { passed++; console.log('ok - ' + m); };
const clone = (v) => JSON.parse(JSON.stringify(v));
// The blocks the switching checks wear (SHEET.LOOK.1).
const BLOCKS_FOR_SWITCH = [
  { id: 'a', type: 'links', title: 'Links', items: [{ id: 'm', style_json: { card: 'featured' } }] },
  { id: 'b', type: 'events', title: JSON.stringify({ heading: 'Tour' }), items: [] },
  { id: 'c', type: 'links', title: JSON.stringify({ display: 'wallet', heading: 'Passes' }), items: [] },
  { id: 'd', type: 'text', title: JSON.stringify({ body: 'One', display: 'ticker' }), items: [] },
];

// ── The registry ────────────────────────────────────────────────────────────
const POSTER = premiumThemeById('cartel');
assert.ok(POSTER, "the theme 'cartel' is in the registry");
assert.deepEqual(PREMIUM_THEMES.map((theme) => theme.id), ['cartel', 'hoja', 'pase', 'creditos', 'vitrina', 'mostrador'], 'six themes: Poster, Sheet, Ticket, Credits, Showcase, then Storefront');
assert.equal(POSTER.name, 'Poster');
assert.equal(POSTER.nameKey, 'premium.cartel.name');
// SHEET.LOOK.1 — the second theme.
const SHEET = premiumThemeById('hoja');
assert.ok(SHEET, "the theme 'hoja' is in the registry");
assert.equal(SHEET.name, 'Sheet');
assert.equal(SHEET.nameKey, 'premium.hoja.name');
assert.equal(SHEET.descKey, 'premium.hoja.desc');
// TICKET.LOOK.1 — the third theme.
// CREDITS.LOOK.1 — the fourth theme.
const CREDITS = premiumThemeById('creditos');
assert.ok(CREDITS, "the theme 'creditos' is in the registry");
const TICKET = premiumThemeById('pase');
assert.ok(TICKET, "the theme 'pase' is in the registry");
assert.equal(TICKET.name, 'Ticket');
assert.equal(TICKET.nameKey, 'premium.pase.name');
assert.equal(TICKET.descKey, 'premium.pase.desc');
assert.equal(premiumThemeById('escaparate'), undefined);
assert.equal(premiumThemeById(undefined), undefined);
const PAIRS = {
  musician: ['#FFD60A', '#0A0A0A'],
  creator: ['#FFC9DC', '#0A0A0A'],
  athlete: ['#FF5A1F', '#0A0A0A'],
  shop: ['#F3E9D2', '#17362B'],
};
assert.deepEqual(POSTER.examples.map((e) => e.id), ['musician', 'creator', 'athlete', 'shop']);
for (const [id, [tint, ink]] of Object.entries(PAIRS)) {
  const example = premiumExampleById(POSTER, id);
  assert.deepEqual({ id: example.id, tint: example.tint, ink: example.ink }, { id, tint, ink });
}
assert.equal(premiumExampleById(POSTER, 'nobody').id, 'musician');
for (const example of POSTER.examples) assert.ok(!('accent' in example) && !('onAccent' in example), `Poster ${example.id} keeps two colours`);
// Sheet's examples carry three colours, and the colour of the text on the third.
const TRIPLES = {
  creator: ['#F6F6F8', '#111113', '#B03A22', '#FFFFFF'],
  coach: ['#F6F6F8', '#111113', '#0F766E', '#FFFFFF'],
  shop: ['#F3E9D2', '#111113', '#17362B', '#FFFFFF'],
  musician: ['#0A0A0A', '#FFFFFF', '#FFD60A', '#0A0A0A'],
};
assert.deepEqual(SHEET.examples.map((e) => e.id), ['creator', 'coach', 'shop', 'musician']);
for (const [id, [tint, ink, accent, onAccent]] of Object.entries(TRIPLES)) {
  const example = premiumExampleById(SHEET, id);
  assert.deepEqual({ id: example.id, tint: example.tint, ink: example.ink, accent: example.accent, onAccent: example.onAccent }, { id, tint, ink, accent, onAccent });
}
assert.equal(premiumExampleById(SHEET, 'athlete').id, 'creator');
ok('registry: two themes (cartel "Poster", hoja "Sheet"); Poster four colour pairs, Sheet four colour triples; an unknown example is the first');

// ── The built theme_json ────────────────────────────────────────────────────
const OPTIONS = {
  photoTreatment: 'twoTone', namePlacement: 'photo', nameAlign: 'left', nameScale: 'poster',
  lettering: 'caps', roleLine: 'beside', iconsPlacement: 'beside',
};
// A page as the app stores one: the Design editor's defaults, the Name hub's
// stored defaults, a photo, two pages, a desktop device, and a look of its own.
const RAW = {
  background: { type: 'gradient', solid_color: '#0e0c09', gradient_css: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)', image_url: 'https://x.test/bg.webp', overlay_color: '#000000', overlay_opacity: 0.5, source: 'upload' },
  buttons: { shape: 'pill', fill_color: '#C9A55C', text_color: '#0e0c09', border_enabled: true, border_color: '#C9A55C', shadow_enabled: true, density: 'normal', variant: 'glass', animation: 'pulse' },
  typography: { font: 'serif', text_color: '#ffffff', included_font: 'serif', display_font: 'lora', text_effect: { type: 'shadow' } },
  motion: { enabled: true },
  header: { image_url: 'https://x.test/photo.webp', enabled: true, source: 'upload', layout: 'overlay' },
  auto_contrast: false,
  pageStyle: 'full_bleed',
  pages: { enabled: true, page1: { label: 'Main', style: 'full_bleed' }, page2: { label: 'Shop', heroInherit: true, style: 'full_bleed' } },
  heroConfig: { fit: 'fill', posY: 25, window: { x: 0.1, y: 0.2, w: 0.8, h: 0.6 } },
  heroConfig_page2: { fit: 'fit' },
  headerConfig: { nameSize: 28, handleSize: 14, nameColor: '#ffffff', handleColor: '#ffffff99', iconSize: 'medium', spacing: { nameHandle: -2 } },
  headerCardOrder: ['__name_handle__', '__social_icons__'],
  avatar_url_page2: 'https://x.test/p2.webp',
  desktopStage: { deviceId: 'iphone-17-pro' },
  look: { v: 1, palette: 'old', options: { nameAlign: 'right', nameY: '40', saveContact: 'off', iconsStyle: 'tiles', roleText: 'Mexico City' } },
};
const UNTOUCHED = ['motion', 'header', 'auto_contrast', 'pageStyle', 'heroConfig', 'heroConfig_page2', 'headerConfig', 'headerCardOrder', 'avatar_url_page2', 'desktopStage'];

for (const [id, [tint, ink]] of Object.entries(PAIRS)) {
  const before = clone(RAW);
  const built = buildPremiumThemeJson(RAW, POSTER, premiumExampleById(POSTER, id), 'page1');
  assert.deepEqual(RAW, before, `${id}: the raw theme_json is not mutated`);
  assert.deepEqual(built.look, { v: 1, theme: 'cartel', options: { ...OPTIONS, roleText: 'Mexico City' } }, `${id}: look`);
  assert.deepEqual(built.typography, {
    font: 'barlow', text_color: ink, included_font: 'serif', display_font: 'barlow', text_effect: { type: 'shadow' }, font_everywhere: true,
  }, `${id}: typography`);
  assert.deepEqual(built.background, {
    type: 'solid', solid_color: tint, gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0.5, source: null,
  }, `${id}: background`);
  assert.deepEqual(built.buttons, {
    shape: 'pill', fill_color: ink, text_color: tint, border_enabled: true, border_color: '#C9A55C', shadow_enabled: true, density: 'normal', variant: 'glass', animation: 'pulse',
  }, `${id}: buttons`);
  assert.deepEqual(built.pages, {
    enabled: true, page1: { label: 'Main', style: 'hero' }, page2: { label: 'Shop', heroInherit: true, style: 'full_bleed' },
  }, `${id}: the active page is hero, the other page keeps its style`);
  for (const key of UNTOUCHED) assert.deepEqual(built[key], RAW[key], `${id}: ${key} is left exactly as it is`);
  assert.deepEqual(Object.keys(built).sort(), Object.keys(RAW).sort(), `${id}: no key is added or dropped`);
  // What the page then resolves to, on a plan with the look and on one without.
  const pro = resolveLook(built, 'page1', 'pro');
  assert.equal(pro.theme, 'cartel');
  assert.equal(pro.pageStyle, 'hero');
  assert.equal(pro.nameFont, 'barlow');
  assert.equal(pro.photoTreatment, 'twoTone');
  assert.equal(resolveLook(built, 'page1', 'free').theme, null);
  ok(`built theme_json by value: ${id} (${tint} / ${ink}); untouched keys stay`);
}

{
  // The options are replaced, not merged; only a saved short line is kept.
  const built = buildPremiumThemeJson(RAW, POSTER, premiumExampleById(POSTER, 'musician'), 'page1');
  for (const gone of ['nameY', 'saveContact', 'iconsStyle']) assert.ok(!(gone in built.look.options), `${gone} is not carried over`);
  assert.ok(!('palette' in built.look));
  assert.equal(built.look.options.roleText, 'Mexico City');
  // None saved: none is invented.
  const bare = buildPremiumThemeJson({ ...RAW, look: undefined }, POSTER, premiumExampleById(POSTER, 'musician'), 'page1');
  assert.deepEqual(bare.look, { v: 1, theme: 'cartel', options: OPTIONS });
  const empty = buildPremiumThemeJson({ ...RAW, look: { v: 1, options: { roleText: '   ' } } }, POSTER, premiumExampleById(POSTER, 'musician'), 'page1');
  assert.ok(!('roleText' in empty.look.options));
  // A record of another version is not read.
  const old = buildPremiumThemeJson({ ...RAW, look: { v: 2, options: { roleText: 'Elsewhere' } } }, POSTER, premiumExampleById(POSTER, 'musician'), 'page1');
  assert.ok(!('roleText' in old.look.options));
  ok('look options are replaced; a saved roleText is kept, and none is ever invented');
}

{
  // Page 2 active: only page 2 becomes hero. A page with no `pages` key gets one.
  const built = buildPremiumThemeJson(RAW, POSTER, premiumExampleById(POSTER, 'shop'), 'page2');
  assert.deepEqual(built.pages, { enabled: true, page1: { label: 'Main', style: 'full_bleed' }, page2: { label: 'Shop', heroInherit: true, style: 'hero' } });
  assert.equal(built.pageStyle, 'full_bleed');
  const fresh = buildPremiumThemeJson({ pageStyle: 'full_bleed' }, POSTER, premiumExampleById(POSTER, 'shop'), 'page1');
  assert.deepEqual(fresh.pages, { page1: { style: 'hero' } });
  assert.equal(fresh.pageStyle, 'full_bleed');
  assert.deepEqual(fresh.typography, { font: 'barlow', display_font: 'barlow', font_everywhere: true, text_color: '#17362B' });
  assert.deepEqual(fresh.background, { type: 'solid', solid_color: '#F3E9D2', gradient_css: '', image_url: '', source: null });
  assert.deepEqual(fresh.buttons, { fill_color: '#17362B', text_color: '#F3E9D2' });
  for (const junk of [null, undefined, 'x', 7, []]) {
    assert.equal(buildPremiumThemeJson(junk, POSTER, premiumExampleById(POSTER, 'musician'), 'page1').look.theme, 'cartel');
  }
  ok('the ACTIVE page takes the hero style; the other page and the profile default are not touched');
}

// ── Sheet (SHEET.LOOK.1): the built theme_json, by value, per example ───────
const SHEET_OPTIONS = { nameAlign: 'left', iconsStyle: 'tiles' }; // sheetEdge 'straight' is today's value: never stored
for (const [id, [tint, ink, accent, onAccent]] of Object.entries(TRIPLES)) {
  const before = clone(RAW);
  const built = buildPremiumThemeJson(RAW, SHEET, premiumExampleById(SHEET, id), 'page1');
  assert.deepEqual(RAW, before, `sheet ${id}: the raw theme_json is not mutated`);
  // The short line the creator typed stays in the record; nothing else of the old look does.
  assert.deepEqual(built.look, { v: 1, theme: 'hoja', options: { ...SHEET_OPTIONS, roleText: 'Mexico City' } }, `sheet ${id}: look`);
  assert.deepEqual(built.typography, {
    font: 'system', text_color: ink, included_font: 'serif', display_font: 'system', text_effect: { type: 'shadow' }, font_everywhere: true,
  }, `sheet ${id}: typography`);
  assert.deepEqual(built.background, {
    type: 'solid', solid_color: tint, gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0.5, source: null,
  }, `sheet ${id}: background`);
  assert.deepEqual(built.buttons, {
    shape: 'pill', fill_color: accent, text_color: onAccent, border_enabled: true, border_color: '#C9A55C', shadow_enabled: true, density: 'normal', variant: 'glass', animation: 'pulse',
  }, `sheet ${id}: buttons`);
  assert.deepEqual(built.pages, {
    enabled: true, page1: { label: 'Main', style: 'sheet' }, page2: { label: 'Shop', heroInherit: true, style: 'full_bleed' },
  }, `sheet ${id}: the active page is a Sheet, the other page keeps its style`);
  for (const key of UNTOUCHED) assert.deepEqual(built[key], RAW[key], `sheet ${id}: ${key} is left exactly as it is`);
  assert.deepEqual(Object.keys(built).sort(), Object.keys(RAW).sort(), `sheet ${id}: no key is added or dropped`);
  // What the page resolves to: with premium themes, and without (Full Screen, plain icons, no theme).
  const pro = resolveLook(built, 'page1', 'pro');
  assert.deepEqual([pro.theme, pro.pageStyle, pro.nameAlign, pro.iconsStyle, pro.sheetEdge, pro.roleLine, pro.nameFont],
    ['hoja', 'sheet', 'left', 'tiles', 'straight', 'off', 'system'], `sheet ${id}: resolved on Pro`);
  for (const plan of ['free', null]) {
    const free = resolveLook(built, 'page1', plan);
    assert.deepEqual([free.theme, free.pageStyle, free.iconsStyle, free.roleLine], [null, 'full_bleed', 'plain', 'off'], `sheet ${id}: resolved on ${String(plan)}`);
  }
  assert.equal(resolveLook(built, 'page2', 'pro').pageStyle, 'full_bleed', 'page 2 is not a Sheet');
  ok(`Sheet built theme_json by value: ${id} (${tint} / ${ink} / ${accent}, ${onAccent} on it); untouched keys stay`);
}
{
  const bare = buildPremiumThemeJson({ pageStyle: 'full_bleed' }, SHEET, premiumExampleById(SHEET, 'musician'), 'page2');
  assert.deepEqual(bare.look, { v: 1, theme: 'hoja', options: SHEET_OPTIONS }, 'no short line saved: none is invented');
  assert.deepEqual(bare.pages, { page2: { style: 'sheet' } });
  assert.equal(bare.pageStyle, 'full_bleed', 'the profile default is not touched');
  assert.deepEqual(bare.buttons, { fill_color: '#FFD60A', text_color: '#0A0A0A' });
  assert.deepEqual(bare.typography, { font: 'system', display_font: 'system', font_everywhere: true, text_color: '#FFFFFF' });
  ok('Sheet on a bare page: the active page only, the accent on the buttons, System Default for the page and the name');
}

// ── Switching (SHEET.LOOK.1): each leaves a coherent page ───────────────────
{
  const poster = buildPremiumThemeJson(RAW, POSTER, premiumExampleById(POSTER, 'musician'), 'page1');
  const sheet = buildPremiumThemeJson(RAW, SHEET, premiumExampleById(SHEET, 'creator'), 'page1');
  // An edge the creator picked on the Sheet page.
  const rounded = { ...sheet, look: { ...sheet.look, options: { ...sheet.look.options, sheetEdge: 'round' } } };

  // Sheet over Poster: nothing of Poster's look is left; the short line is kept and not shown.
  const sheetOverPoster = buildPremiumThemeJson(poster, SHEET, premiumExampleById(SHEET, 'creator'), 'page1');
  assert.deepEqual(sheetOverPoster, sheet, 'Sheet over Poster = Sheet over the page it started from');
  const sop = resolveLook(sheetOverPoster, 'page1', 'pro');
  assert.deepEqual([sop.theme, sop.pageStyle, sop.photoTreatment, sop.namePlacement, sop.nameScale, sop.lettering, sop.roleLine, sop.iconsPlacement, sop.iconsStyle],
    ['hoja', 'sheet', 'fade', 'page', 'normal', 'normal', 'off', 'under', 'tiles']);
  assert.equal(sop.roleText, 'Mexico City', 'the short line stays saved');

  // Poster over Sheet: a hero page again, no tiles, no panel edge; Poster's own look whole.
  const posterOverSheet = buildPremiumThemeJson(rounded, POSTER, premiumExampleById(POSTER, 'musician'), 'page1');
  assert.deepEqual(posterOverSheet, poster, 'Poster over Sheet = Poster over the page it started from');
  const pos = resolveLook(posterOverSheet, 'page1', 'pro');
  assert.deepEqual([pos.theme, pos.pageStyle, pos.iconsStyle, pos.sheetEdge, pos.photoTreatment, pos.roleLine], ['cartel', 'hero', 'plain', 'straight', 'twoTone', 'beside']);

  // The blocks follow: Sheet turns Poster's Song rows into grouped lists and leaves the dates as they are; Poster turns them back.
  const posterBlocks = wearPremiumBlocks(POSTER, BLOCKS_FOR_SWITCH);
  const sheetBlocks = wearPremiumBlocks(SHEET, posterBlocks);
  assert.deepEqual(sheetBlocks.filter((b) => b.type === 'links').map((b) => JSON.parse(b.title).display), ['grouped', 'grouped']);
  assert.deepEqual(sheetBlocks.filter((b) => b.type === 'events').map((b) => b.title), posterBlocks.filter((b) => b.type === 'events').map((b) => b.title), 'Sheet leaves events blocks alone');
  assert.deepEqual(wearPremiumBlocks(POSTER, sheetBlocks), posterBlocks, 'and Poster over that is Poster again');
  assert.deepEqual(premiumBlockChanges(SHEET, sheetBlocks), [], 'applying Sheet twice changes nothing more');

  // A free Layout over Sheet (clearLook): no record; the page keeps the Sheet style it was given, with default name and icons.
  const layout = clearLook(rounded);
  assert.ok(!('look' in layout));
  const lay = resolveLook(layout, 'page1', 'pro');
  assert.deepEqual([lay.theme, lay.pageStyle, lay.nameAlign, lay.iconsStyle, lay.sheetEdge], [null, 'sheet', 'center', 'plain', 'straight']);
  assert.equal(resolveLook(layout, 'page1', 'free').pageStyle, 'full_bleed', 'and on Free it is a Full Screen page');

  // A free Style over Sheet (clearLookTheme): the name goes, the options and the page style stay.
  const style = clearLookTheme(rounded);
  assert.deepEqual(style.look, { v: 1, options: { ...SHEET_OPTIONS, roleText: 'Mexico City', sheetEdge: 'round' } });
  const sty = resolveLook(style, 'page1', 'pro');
  assert.deepEqual([sty.theme, sty.pageStyle, sty.nameAlign, sty.iconsStyle, sty.sheetEdge, sty.roleLine], [null, 'sheet', 'left', 'tiles', 'round', 'off']);
  const styFree = resolveLook(style, 'page1', 'free');
  assert.deepEqual([styFree.theme, styFree.pageStyle, styFree.iconsStyle], [null, 'full_bleed', 'plain']);
  ok('switching: Sheet over Poster, Poster over Sheet, a free Layout and a free Style over Sheet each resolve to one whole page');
}

// ── Ticket (TICKET.LOOK.1): the built theme_json, by value, per example ─────
// Page, text, accent, the colour on the accent, and the four stack colours.
const TICKETS = {
  coach: ['#000000', '#FFFFFF', '#D8FF3D', '#0A0A0A', ['#2459F5', '#FF5A3C', '#F2F2F4', '#1C1C1E']],
  musician: ['#000000', '#FFFFFF', '#FFD60A', '#0A0A0A', ['#FF4B33', '#F2F2F4', '#7A5CFF', '#1C1C1E']],
  shop: ['#F4F1EA', '#0A0A0A', '#17362B', '#FFFFFF', ['#E9B44C', '#C8553D', '#FFFFFF', '#0A0A0A']],
  creator: ['#000000', '#FFFFFF', '#FFC9DC', '#0A0A0A', ['#F2F2F4', '#FF7A59', '#5B8DEF', '#1C1C1E']],
};
const TICKET_OPTIONS = { namePlacement: 'photo', nameAlign: 'left', nameScale: 'poster', lettering: 'caps', iconsStyle: 'outlined', iconsAlign: 'left' };
assert.deepEqual(TICKET.examples.map((e) => e.id), ['coach', 'musician', 'shop', 'creator']);
assert.deepEqual([TICKET.pageStyle, TICKET.linkStyle, TICKET.eventsDisplay, TICKET.font, TICKET.nameFont], ['hero', 'wallet', 'stub', 'space', 'archivo']);
assert.equal(premiumExampleById(TICKET, 'athlete').id, 'coach');
for (const [id, [tint, ink, accent, onAccent, stack]] of Object.entries(TICKETS)) {
  const example = premiumExampleById(TICKET, id);
  assert.deepEqual({ id: example.id, tint: example.tint, ink: example.ink, accent: example.accent, onAccent: example.onAccent, stack: [...example.stack] }, { id, tint, ink, accent, onAccent, stack });
  const before = clone(RAW);
  const built = buildPremiumThemeJson(RAW, TICKET, example, 'page1');
  assert.deepEqual(RAW, before, `ticket ${id}: the raw theme_json is not mutated`);
  // The example is remembered by its id; the short line stays in the record; nothing else of the old look does.
  assert.deepEqual(built.look, { v: 1, theme: 'pase', palette: id, options: { ...TICKET_OPTIONS, roleText: 'Mexico City' } }, `ticket ${id}: look`);
  assert.deepEqual(built.typography, {
    font: 'space', text_color: ink, included_font: 'serif', display_font: 'archivo', text_effect: { type: 'shadow' }, font_everywhere: true,
  }, `ticket ${id}: typography`);
  assert.deepEqual(built.background, {
    type: 'solid', solid_color: tint, gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0.5, source: null,
  }, `ticket ${id}: background`);
  assert.deepEqual(built.buttons, {
    shape: 'pill', fill_color: accent, text_color: onAccent, border_enabled: true, border_color: '#C9A55C', shadow_enabled: true, density: 'normal', variant: 'glass', animation: 'pulse',
  }, `ticket ${id}: buttons`);
  assert.deepEqual(built.pages, {
    enabled: true, page1: { label: 'Main', style: 'hero' }, page2: { label: 'Shop', heroInherit: true, style: 'full_bleed' },
  }, `ticket ${id}: the active page is hero, the other page keeps its style`);
  for (const key of UNTOUCHED) assert.deepEqual(built[key], RAW[key], `ticket ${id}: ${key} is left exactly as it is`);
  assert.deepEqual(Object.keys(built).sort(), Object.keys(RAW).sort(), `ticket ${id}: no key is added or dropped`);
  // What the page resolves to: with premium themes, and without (today's page).
  const pro = resolveLook(built, 'page1', 'pro');
  assert.deepEqual([pro.theme, pro.palette, pro.pageStyle, pro.namePlacement, pro.nameAlign, pro.nameScale, pro.lettering, pro.iconsStyle, pro.iconsAlign, pro.roleLine, pro.nameFont],
    ['pase', id, 'hero', 'photo', 'left', 'poster', 'caps', 'outlined', 'left', 'off', 'archivo'], `ticket ${id}: resolved on Pro`);
  assert.equal(pro.roleText, 'Mexico City', 'the short line stays saved, and is not shown (roleLine off)');
  for (const plan of ['free', null]) {
    const free = resolveLook(built, 'page1', plan);
    assert.deepEqual([free.theme, free.pageStyle, free.namePlacement, free.nameScale, free.lettering, free.iconsStyle],
      [null, 'hero', 'page', 'normal', 'normal', 'plain'], `ticket ${id}: resolved on ${String(plan)}`);
  }
  ok(`Ticket built theme_json by value: ${id} (${tint} / ${ink} / ${accent}, ${onAccent} on it; palette "${id}"); untouched keys stay`);
}
{
  const bare = buildPremiumThemeJson({ pageStyle: 'full_bleed' }, TICKET, premiumExampleById(TICKET, 'shop'), 'page2');
  assert.deepEqual(bare.look, { v: 1, theme: 'pase', palette: 'shop', options: TICKET_OPTIONS }, 'no short line saved: none is invented');
  assert.deepEqual(bare.pages, { page2: { style: 'hero' } });
  assert.equal(bare.pageStyle, 'full_bleed', 'the profile default is not touched');
  assert.deepEqual(bare.buttons, { fill_color: '#17362B', text_color: '#FFFFFF' });
  assert.deepEqual(bare.typography, { font: 'space', display_font: 'archivo', font_everywhere: true, text_color: '#0A0A0A' });
  // The blocks: every links block is Wallet cards, every events block Ticket stubs; nothing else is touched.
  const worn = wearPremiumBlocks(TICKET, BLOCKS_FOR_SWITCH);
  assert.deepEqual(worn.map((b) => (b.type === 'links' || b.type === 'events' ? JSON.parse(b.title).display : b.title)),
    ['wallet', 'stub', 'wallet', BLOCKS_FOR_SWITCH[3].title]);
  assert.deepEqual(JSON.parse(worn[1].title), { heading: 'Tour', display: 'stub' }, 'the events block keeps its heading');
  assert.deepEqual(JSON.parse(worn[2].title), { display: 'wallet', heading: 'Passes' });
  assert.equal(worn[2], BLOCKS_FOR_SWITCH[2], 'a block that already has the look is the same object');
  assert.equal(worn[3], BLOCKS_FOR_SWITCH[3], 'a text block is the same object');
  assert.equal(worn[0].items, BLOCKS_FOR_SWITCH[0].items, 'items (a featured link among them) are the same array');
  assert.deepEqual(premiumBlockChanges(TICKET, worn), [], 'applying Ticket twice changes nothing more');
  ok('Ticket on a bare page: the active page only, Space Grotesk for the page and Archivo Black for the name; wallet cards and ticket stubs');
}

// ── Switching among the three themes (TICKET.LOOK.1) ────────────────────────
{
  const poster = buildPremiumThemeJson(RAW, POSTER, premiumExampleById(POSTER, 'musician'), 'page1');
  const sheet = buildPremiumThemeJson(RAW, SHEET, premiumExampleById(SHEET, 'creator'), 'page1');
  const ticket = buildPremiumThemeJson(RAW, TICKET, premiumExampleById(TICKET, 'coach'), 'page1');

  // Ticket over Poster and over Sheet: Ticket whole, nothing of the other left.
  assert.deepEqual(buildPremiumThemeJson(poster, TICKET, premiumExampleById(TICKET, 'coach'), 'page1'), ticket, 'Ticket over Poster = Ticket over the page it started from');
  const rounded = { ...sheet, look: { ...sheet.look, options: { ...sheet.look.options, sheetEdge: 'round' } } };
  assert.deepEqual(buildPremiumThemeJson(rounded, TICKET, premiumExampleById(TICKET, 'coach'), 'page1'), ticket, 'Ticket over Sheet = Ticket over the page it started from');
  const tos = resolveLook(buildPremiumThemeJson(rounded, TICKET, premiumExampleById(TICKET, 'coach'), 'page1'), 'page1', 'pro');
  assert.deepEqual([tos.theme, tos.pageStyle, tos.iconsStyle, tos.sheetEdge, tos.photoTreatment, tos.iconsPlacement], ['pase', 'hero', 'outlined', 'straight', 'fade', 'under']);

  // Poster and Sheet over Ticket: the example is forgotten with the rest of Ticket's look.
  const posterOverTicket = buildPremiumThemeJson(ticket, POSTER, premiumExampleById(POSTER, 'musician'), 'page1');
  assert.deepEqual(posterOverTicket, poster, 'Poster over Ticket = Poster over the page it started from');
  assert.ok(!('palette' in posterOverTicket.look), 'no palette is left');
  const sheetOverTicket = buildPremiumThemeJson(ticket, SHEET, premiumExampleById(SHEET, 'creator'), 'page1');
  assert.deepEqual(sheetOverTicket, sheet, 'Sheet over Ticket = Sheet over the page it started from');
  const sot = resolveLook(sheetOverTicket, 'page1', 'pro');
  assert.deepEqual([sot.theme, sot.palette, sot.pageStyle, sot.namePlacement, sot.nameScale, sot.lettering, sot.iconsStyle, sot.iconsAlign, sot.nameFont],
    ['hoja', null, 'sheet', 'page', 'normal', 'normal', 'tiles', 'center', 'system']);
  // Another example of Ticket over Ticket: the new example's colours and its id.
  const again = buildPremiumThemeJson(ticket, TICKET, premiumExampleById(TICKET, 'shop'), 'page1');
  assert.deepEqual(again, buildPremiumThemeJson(RAW, TICKET, premiumExampleById(TICKET, 'shop'), 'page1'));
  assert.equal(again.look.palette, 'shop');

  // The blocks follow each theme. Poster: Song rows and the Dates list. Sheet: grouped lists, the dates as they were.
  const ticketBlocks = wearPremiumBlocks(TICKET, BLOCKS_FOR_SWITCH);
  const posterBlocks = wearPremiumBlocks(POSTER, ticketBlocks);
  assert.deepEqual(posterBlocks, wearPremiumBlocks(POSTER, BLOCKS_FOR_SWITCH), 'Poster over Ticket wears what Poster wears');
  assert.deepEqual(wearPremiumBlocks(TICKET, posterBlocks), ticketBlocks, 'and Ticket over that is Ticket again');
  const sheetBlocks = wearPremiumBlocks(SHEET, ticketBlocks);
  assert.deepEqual(sheetBlocks.filter((b) => b.type === 'links').map((b) => JSON.parse(b.title).display), ['grouped', 'grouped']);
  assert.deepEqual(sheetBlocks.filter((b) => b.type === 'events').map((b) => JSON.parse(b.title).display), ['stub'], 'Sheet leaves the dates as ticket stubs (a look of any page style)');
  assert.deepEqual(wearPremiumBlocks(TICKET, sheetBlocks), ticketBlocks, 'Ticket over Sheet is Ticket again');

  // A free Layout over Ticket (clearLook): no record, so no theme and no palette; a hero page with today's name and icons.
  const layout = clearLook(ticket);
  assert.ok(!('look' in layout));
  const lay = resolveLook(layout, 'page1', 'pro');
  assert.deepEqual([lay.theme, lay.palette, lay.pageStyle, lay.namePlacement, lay.nameScale, lay.lettering, lay.iconsStyle, lay.iconsAlign],
    [null, null, 'hero', 'page', 'normal', 'normal', 'plain', 'center']);

  // A free Style over Ticket (clearLookTheme): the name goes; the options stay, and the example with them.
  const style = clearLookTheme(ticket);
  assert.deepEqual(style.look, { v: 1, palette: 'coach', options: { ...TICKET_OPTIONS, roleText: 'Mexico City' } });
  const sty = resolveLook(style, 'page1', 'pro');
  assert.deepEqual([sty.theme, sty.pageStyle, sty.namePlacement, sty.nameScale, sty.lettering, sty.iconsStyle, sty.iconsAlign, sty.roleLine],
    [null, 'hero', 'photo', 'poster', 'caps', 'outlined', 'left', 'off']);
  const styFree = resolveLook(style, 'page1', 'free');
  assert.deepEqual([styFree.theme, styFree.namePlacement, styFree.iconsStyle], [null, 'page', 'plain']);
  ok('switching: Ticket over Poster and Sheet, Poster and Sheet over Ticket, a free Layout and a free Style over Ticket each resolve to one whole page');
}

// ── Credits (CREDITS.LOOK.1): the built theme_json, by value, per example ───
// Page and text. No accent: a button is the text colour with the page colour on it.
const CREDITS_PAIRS = {
  actor: ['#000000', '#F2F0EB'],
  musician: ['#000000', '#F2F0EB'],
  filmmaker: ['#000000', '#F2F0EB'],
  creator: ['#F2EFE8', '#141414'],
};
const CREDITS_OPTIONS = { lettering: 'wide', roleLine: 'above', mediaFrame: 'wide' };
assert.equal(CREDITS.name, 'Credits');
assert.equal(CREDITS.nameKey, 'premium.creditos.name');
assert.equal(CREDITS.descKey, 'premium.creditos.desc');
assert.deepEqual(CREDITS.examples.map((e) => e.id), ['actor', 'musician', 'filmmaker', 'creator']);
assert.deepEqual(CREDITS.examples.map((e) => e.nameKey), ['premium.example.actor', 'premium.example.musician', 'premium.example.filmmaker', 'premium.example.creator']);
assert.deepEqual([CREDITS.pageStyle, CREDITS.linkStyle, CREDITS.eventsDisplay, CREDITS.galleryLayout, CREDITS.font, CREDITS.nameFont, CREDITS.remembersExample],
  ['hero', 'credits', undefined, 'filmstrip', 'sourceserif', 'playfair', undefined]);
assert.equal(premiumExampleById(CREDITS, 'shop').id, 'actor');
for (const [id, [tint, ink]] of Object.entries(CREDITS_PAIRS)) {
  const example = premiumExampleById(CREDITS, id);
  assert.deepEqual({ id: example.id, tint: example.tint, ink: example.ink, accent: example.accent }, { id, tint, ink, accent: undefined });
  const before = clone(RAW);
  const built = buildPremiumThemeJson(RAW, CREDITS, example, 'page1');
  assert.deepEqual(RAW, before, `credits ${id}: the raw theme_json is not mutated`);
  // The short line stays in the record and, in Credits, is drawn (above the name); no example is remembered.
  assert.deepEqual(built.look, { v: 1, theme: 'creditos', options: { ...CREDITS_OPTIONS, roleText: 'Mexico City' } }, `credits ${id}: look`);
  assert.deepEqual(built.typography, {
    font: 'sourceserif', text_color: ink, included_font: 'serif', display_font: 'playfair', text_effect: { type: 'shadow' }, font_everywhere: true,
  }, `credits ${id}: typography`);
  assert.deepEqual(built.background, {
    type: 'solid', solid_color: tint, gradient_css: '', image_url: '', overlay_color: '#000000', overlay_opacity: 0.5, source: null,
  }, `credits ${id}: background`);
  assert.deepEqual(built.buttons, {
    shape: 'pill', fill_color: ink, text_color: tint, border_enabled: true, border_color: '#C9A55C', shadow_enabled: true, density: 'normal', variant: 'glass', animation: 'pulse',
  }, `credits ${id}: buttons`);
  assert.deepEqual(built.pages, {
    enabled: true, page1: { label: 'Main', style: 'hero' }, page2: { label: 'Shop', heroInherit: true, style: 'full_bleed' },
  }, `credits ${id}: the active page is hero, the other page keeps its style`);
  for (const key of UNTOUCHED) assert.deepEqual(built[key], RAW[key], `credits ${id}: ${key} is left exactly as it is`);
  assert.deepEqual(Object.keys(built).sort(), Object.keys(RAW).sort(), `credits ${id}: no key is added or dropped`);
  // What the page resolves to: with premium themes, and without (today's page).
  const pro = resolveLook(built, 'page1', 'pro');
  assert.deepEqual([pro.theme, pro.palette, pro.pageStyle, pro.namePlacement, pro.lettering, pro.roleLine, pro.roleText, pro.mediaFrame, pro.iconsStyle, pro.nameFont],
    ['creditos', null, 'hero', 'page', 'wide', 'above', 'Mexico City', 'wide', 'plain', 'playfair'], `credits ${id}: resolved on Pro`);
  for (const plan of ['free', null]) {
    const free = resolveLook(built, 'page1', plan);
    assert.deepEqual([free.theme, free.pageStyle, free.lettering, free.roleLine, free.mediaFrame],
      [null, 'hero', 'normal', 'off', 'standard'], `credits ${id}: resolved on ${String(plan)}`);
  }
  ok(`Credits built theme_json by value: ${id} (${tint} / ${ink}); untouched keys stay`);
}
{
  const bare = buildPremiumThemeJson({ pageStyle: 'full_bleed' }, CREDITS, premiumExampleById(CREDITS, 'creator'), 'page2');
  assert.deepEqual(bare.look, { v: 1, theme: 'creditos', options: CREDITS_OPTIONS }, 'no short line saved: none is invented');
  assert.deepEqual(bare.pages, { page2: { style: 'hero' } });
  assert.equal(bare.pageStyle, 'full_bleed', 'the profile default is not touched');
  assert.deepEqual(bare.buttons, { fill_color: '#141414', text_color: '#F2EFE8' });
  assert.deepEqual(bare.typography, { font: 'sourceserif', display_font: 'playfair', font_everywhere: true, text_color: '#141414' });

  // The gallery's layout: written, its auto-scroll and speed kept; 'full' is the absent value.
  assert.equal(writeGalleryLayout(null, 'filmstrip'), '{"layout":"filmstrip"}');
  assert.equal(writeGalleryLayout('', 'filmstrip'), '{"layout":"filmstrip"}');
  assert.equal(writeGalleryLayout('Gallery', 'filmstrip'), '{"layout":"filmstrip"}', 'a plain title is an empty config');
  assert.deepEqual(JSON.parse(writeGalleryLayout(JSON.stringify({ layout: 'grid', autoScroll: false, speed: 3 }), 'filmstrip')), { autoScroll: false, speed: 3, layout: 'filmstrip' });
  const strip = JSON.stringify({ layout: 'filmstrip', autoScroll: true, speed: 5 });
  assert.equal(writeGalleryLayout(strip, 'filmstrip'), strip, 'already a filmstrip: the same string');
  assert.equal(writeGalleryLayout(null, 'full'), null, 'nothing to remove: the same value');
  assert.deepEqual(JSON.parse(writeGalleryLayout(strip, 'full')), { autoScroll: true, speed: 5 });

  // The blocks: every links block is Credits, every gallery a filmstrip; events and text blocks are not touched.
  const BLOCKS = [
    ...BLOCKS_FOR_SWITCH,
    { id: 'e', type: 'gallery', title: JSON.stringify({ layout: 'grid', autoScroll: false, speed: 2 }), items: [{ id: 'p' }] },
    { id: 'f', type: 'gallery', title: null, items: [] },
    { id: 'g', type: 'gallery', title: strip, items: [] },
    { id: 'h', type: 'featured_media', title: 'Latest video', items: [] },
    { id: 'i', type: 'text', title: JSON.stringify({ body: 'a: b', display: 'billing' }), items: [] },
  ];
  const before = clone(BLOCKS);
  const worn = wearPremiumBlocks(CREDITS, BLOCKS);
  assert.deepEqual(BLOCKS, before, 'the blocks are not mutated');
  assert.deepEqual(worn.filter((b) => b.type === 'links').map((b) => JSON.parse(b.title)), [{ display: 'credits' }, { display: 'credits', heading: 'Passes' }]);
  assert.deepEqual(worn.filter((b) => b.type === 'gallery').map((b) => JSON.parse(b.title)),
    [{ autoScroll: false, speed: 2, layout: 'filmstrip' }, { layout: 'filmstrip' }, { layout: 'filmstrip', autoScroll: true, speed: 5 }]);
  for (const i of [1, 3, 6, 7, 8]) assert.equal(worn[i], BLOCKS[i], `${BLOCKS[i].type} block ${BLOCKS[i].id} is the same object`);
  assert.equal(worn[4].items, BLOCKS[4].items, 'a gallery keeps its photos');
  assert.equal(worn[0].items, BLOCKS[0].items, 'items are the same array');
  assert.deepEqual(premiumBlockChanges(CREDITS, BLOCKS).map((c) => c.id), ['a', 'c', 'e', 'f']);
  assert.deepEqual(premiumBlockChanges(CREDITS, worn), [], 'applying Credits twice changes nothing more');
  // The other themes write no gallery layout.
  for (const other of [POSTER, SHEET, TICKET]) {
    assert.equal(other.galleryLayout, undefined);
    assert.equal(premiumBlockTitle(other, BLOCKS[4]), BLOCKS[4].title);
  }
  ok('Credits on a bare page: Source Serif for the page and Playfair for the name; links as credits, galleries as filmstrips, events and text untouched');
}

// ── Switching among the four themes (CREDITS.LOOK.1) ────────────────────────
{
  const poster = buildPremiumThemeJson(RAW, POSTER, premiumExampleById(POSTER, 'musician'), 'page1');
  const sheet = buildPremiumThemeJson(RAW, SHEET, premiumExampleById(SHEET, 'creator'), 'page1');
  const ticket = buildPremiumThemeJson(RAW, TICKET, premiumExampleById(TICKET, 'coach'), 'page1');
  const credits = buildPremiumThemeJson(RAW, CREDITS, premiumExampleById(CREDITS, 'actor'), 'page1');

  // Credits over each of the others: Credits whole, nothing of the other left (no palette, no sheet, no outlined icons).
  for (const [name, other] of [['Poster', poster], ['Sheet', sheet], ['Ticket', ticket]]) {
    assert.deepEqual(buildPremiumThemeJson(other, CREDITS, premiumExampleById(CREDITS, 'actor'), 'page1'), credits, `Credits over ${name} = Credits over the page it started from`);
  }
  const cot = resolveLook(buildPremiumThemeJson(ticket, CREDITS, premiumExampleById(CREDITS, 'actor'), 'page1'), 'page1', 'pro');
  assert.deepEqual([cot.theme, cot.palette, cot.pageStyle, cot.namePlacement, cot.nameScale, cot.lettering, cot.iconsStyle, cot.iconsAlign, cot.roleLine, cot.mediaFrame],
    ['creditos', null, 'hero', 'page', 'normal', 'wide', 'plain', 'center', 'above', 'wide']);

  // Each of the others over Credits: that theme whole; the wide frame and the line above the name go with Credits.
  for (const [name, theme, exampleId, built] of [['Poster', POSTER, 'musician', poster], ['Sheet', SHEET, 'creator', sheet], ['Ticket', TICKET, 'coach', ticket]]) {
    const over = buildPremiumThemeJson(credits, theme, premiumExampleById(theme, exampleId), 'page1');
    assert.deepEqual(over, built, `${name} over Credits = ${name} over the page it started from`);
    const r = resolveLook(over, 'page1', 'pro');
    assert.deepEqual([r.theme, r.mediaFrame, r.roleLine === 'above', r.lettering === 'wide'], [theme.id, 'standard', false, false], `${name} over Credits`);
  }
  // Another example of Credits over Credits: the new colours.
  const again = buildPremiumThemeJson(credits, CREDITS, premiumExampleById(CREDITS, 'creator'), 'page1');
  assert.deepEqual(again, buildPremiumThemeJson(RAW, CREDITS, premiumExampleById(CREDITS, 'creator'), 'page1'));

  // The blocks follow each theme's links; a gallery made a filmstrip stays one (a layout of any page).
  const GALLERY = { id: 'e', type: 'gallery', title: JSON.stringify({ layout: 'grid', speed: 2 }), items: [] };
  const START = [...BLOCKS_FOR_SWITCH, GALLERY];
  const creditsBlocks = wearPremiumBlocks(CREDITS, START);
  for (const theme of [POSTER, SHEET, TICKET]) {
    const over = wearPremiumBlocks(theme, creditsBlocks);
    const fresh = wearPremiumBlocks(theme, START);
    assert.deepEqual(over.slice(0, 4), fresh.slice(0, 4), `${theme.name} over Credits: links, dates and text as ${theme.name} wears them`);
    assert.deepEqual(JSON.parse(over[4].title), { speed: 2, layout: 'filmstrip' }, `${theme.name} over Credits: the gallery stays a filmstrip`);
    assert.deepEqual(wearPremiumBlocks(CREDITS, over).filter((b) => b.type !== 'events'), creditsBlocks.filter((b) => b.type !== 'events'), `Credits over ${theme.name} is Credits again`);
  }
  // Credits leaves the dates as it finds them: ticket stubs after Ticket, the page's own before.
  assert.equal(wearPremiumBlocks(CREDITS, wearPremiumBlocks(TICKET, START))[1].title, wearPremiumBlocks(TICKET, START)[1].title);
  assert.equal(creditsBlocks[1], START[1]);
  assert.equal(creditsBlocks[3], START[3]);

  // A free Layout over Credits (clearLook): no record; a hero page with today's name, frames and no line above.
  const layout = clearLook(credits);
  assert.ok(!('look' in layout));
  const lay = resolveLook(layout, 'page1', 'pro');
  assert.deepEqual([lay.theme, lay.pageStyle, lay.lettering, lay.roleLine, lay.mediaFrame, lay.roleText], [null, 'hero', 'normal', 'off', 'standard', '']);

  // A free Style over Credits (clearLookTheme): the name goes, and the theme's own lettering with it; the options stay.
  const style = clearLookTheme(credits);
  assert.deepEqual(style.look, { v: 1, options: { ...CREDITS_OPTIONS, roleText: 'Mexico City' } });
  const sty = resolveLook(style, 'page1', 'pro');
  assert.deepEqual([sty.theme, sty.pageStyle, sty.lettering, sty.roleLine, sty.mediaFrame, sty.roleText], [null, 'hero', 'wide', 'above', 'wide', 'Mexico City']);
  const styFree = resolveLook(style, 'page1', 'free');
  assert.deepEqual([styFree.theme, styFree.lettering, styFree.roleLine, styFree.mediaFrame], [null, 'normal', 'off', 'standard']);
  ok('switching: Credits over Poster, Sheet and Ticket, each of them over Credits, a free Layout and a free Style over Credits each resolve to one whole page');
}

// ── Showcase (SHOWCASE.LOOK.1) ──────────────────────────────────────────────
{
  const SHOWCASE = premiumThemeById('vitrina');
  const displayOf = (b) => { try { return JSON.parse(b.title).display; } catch { return undefined; } };
  assert.ok(SHOWCASE, "the theme 'vitrina' is in the registry");
  assert.deepEqual([SHOWCASE.name, SHOWCASE.nameKey, SHOWCASE.descKey], ['Showcase', 'premium.vitrina.name', 'premium.vitrina.desc']);
  const SHOWCASE_OPTIONS = {
    photoTreatment: 'clean', namePlacement: 'below', nameAlign: 'left', handlePosition: 'beside', iconsPlacement: 'beside',
    iconsAlign: 'right', taglineSize: 'headline', emailField: 'underline', roleLine: 'footer',
  };
  assert.deepEqual(SHOWCASE.options, SHOWCASE_OPTIONS);
  assert.deepEqual([SHOWCASE.pageStyle, SHOWCASE.linkStyle, SHOWCASE.eventsDisplay, SHOWCASE.galleryLayout, SHOWCASE.productLayout, SHOWCASE.font, SHOWCASE.nameFont, SHOWCASE.remembersExample, SHOWCASE.docksWhatsApp],
    ['hero', 'buttons', undefined, undefined, 'mosaic', 'dmsans', undefined, undefined, true]);
  // Page, text, accent and the text on it.
  const SHOWCASE_COLOURS = {
    shop: ['#050505', '#EDEBE6', undefined, undefined],
    creator: ['#F2EFE8', '#141414', '#B03A22', '#FFFFFF'],
    coach: ['#050505', '#FFFFFF', '#D8FF3D', '#0A0A0A'],
    photographer: ['#050505', '#EDEBE6', undefined, undefined],
  };
  assert.deepEqual(SHOWCASE.examples.map((e) => e.id), Object.keys(SHOWCASE_COLOURS));
  assert.deepEqual(SHOWCASE.examples.map((e) => e.nameKey), ['premium.example.shop', 'premium.example.creator', 'premium.example.coach', 'premium.example.photographer']);
  for (const [id, [tint, ink, accent, onAccent]] of Object.entries(SHOWCASE_COLOURS)) {
    const example = premiumExampleById(SHOWCASE, id);
    assert.deepEqual([example.tint, example.ink, example.accent, example.onAccent], [tint, ink, accent, onAccent], `showcase ${id}: colours`);
    const before = clone(RAW);
    const built = buildPremiumThemeJson(RAW, SHOWCASE, example, 'page1');
    assert.deepEqual(RAW, before, `showcase ${id}: the raw theme_json is not mutated`);
    // The short line the creator typed is kept (it shows at the footer's right); nothing is docked without the page's blocks.
    assert.deepEqual(built.look, { v: 1, theme: 'vitrina', options: { ...SHOWCASE_OPTIONS, roleText: 'Mexico City' } }, `showcase ${id}: look`);
    assert.deepEqual([built.typography.font, built.typography.display_font, built.typography.font_everywhere, built.typography.text_color], ['dmsans', 'dmsans', true, ink]);
    assert.deepEqual([built.background.type, built.background.solid_color], ['solid', tint]);
    assert.deepEqual([built.buttons.fill_color, built.buttons.text_color], [accent ?? ink, accent ? onAccent : tint], `showcase ${id}: buttons`);
    assert.equal(built.pages.page1.style, 'hero');
    for (const key of UNTOUCHED) assert.deepEqual(built[key], RAW[key], `showcase ${id}: ${key} is left exactly as it is`);
    const pro = resolveLook(built, 'page1', 'pro');
    assert.deepEqual([pro.theme, pro.pageStyle, pro.photoTreatment, pro.namePlacement, pro.nameAlign, pro.handlePosition, pro.iconsPlacement, pro.iconsAlign, pro.taglineSize, pro.emailField, pro.roleLine, pro.roleText, pro.dockedLink, pro.nameFont],
      ['vitrina', 'hero', 'clean', 'below', 'left', 'beside', 'beside', 'right', 'headline', 'underline', 'footer', 'Mexico City', 'off', 'dmsans'], `showcase ${id}: resolved on Pro`);
    // A Free owner's visitors: today's fade, bio, email field and icons; no theme, no short line. The free rearrangements stay.
    for (const plan of ['free', null]) {
      const free = resolveLook(built, 'page1', plan);
      assert.deepEqual([free.theme, free.photoTreatment, free.taglineSize, free.emailField, free.roleLine, free.iconsPlacement, free.dockedLink, free.namePlacement, free.nameAlign, free.handlePosition, free.iconsAlign],
        [null, 'fade', 'normal', 'boxed', 'off', 'under', 'off', 'below', 'left', 'beside', 'right'], `showcase ${id}: resolved on ${String(plan)}`);
    }
    ok(`Showcase built theme_json by value: ${id} (${tint} / ${ink}${accent ? ` / ${accent}` : ''}); untouched keys stay`);
  }

  // Docking on Apply: with the page's blocks, the first WhatsApp link when nothing is docked; otherwise nothing.
  const LINKS = [
    { id: 'off', type: 'links', is_enabled: false, items: [{ id: 'w0', url: 'https://wa.me/1555' }] },
    { id: 'a', type: 'links', is_enabled: true, items: [{ id: 'x1', url: 'https://example.com' }, { id: 'w1', url: 'https://wa.me/15550100' }, { id: 'w2', url: 'https://api.whatsapp.com/send?phone=1' }] },
    { id: 'p', type: 'product_cards', is_enabled: true, items: [{ id: 'w3', url: 'https://wa.me/1' }] },
  ];
  const shop = premiumExampleById(SHOWCASE, 'shop');
  const lookOf = (built) => resolveLook(built, 'page1', 'pro');
  assert.equal(lookOf(buildPremiumThemeJson(RAW, SHOWCASE, shop, 'page1', LINKS)).dockedLink, 'w1', 'the first WhatsApp link of a links block that is on');
  assert.equal(lookOf(buildPremiumThemeJson(RAW, SHOWCASE, shop, 'page1', [LINKS[0], LINKS[2]])).dockedLink, 'off', 'no WhatsApp link on the page: nothing is docked');
  assert.equal(lookOf(buildPremiumThemeJson(RAW, SHOWCASE, shop, 'page1', [])).dockedLink, 'off');
  const docked = { ...RAW, look: { v: 1, options: { dockedLink: 'x1' } } };
  assert.equal(lookOf(buildPremiumThemeJson(docked, SHOWCASE, shop, 'page1', LINKS)).dockedLink, 'x1', 'a link already docked stays docked');
  assert.equal(lookOf(buildPremiumThemeJson({ ...RAW, look: { v: 1, options: { dockedLink: 'gone' } } }, SHOWCASE, shop, 'page1', LINKS)).dockedLink, 'w1', 'a docked link that is no longer on the page is replaced');
  // The other themes keep a docked link, and never dock one themselves.
  for (const other of [POSTER, SHEET, TICKET, CREDITS]) {
    assert.equal(other.docksWhatsApp, undefined);
    assert.equal(other.productLayout, undefined);
    const ex = other.examples[0];
    assert.equal(lookOf(buildPremiumThemeJson(RAW, other, ex, 'page1', LINKS)).dockedLink, 'off', `${other.name} docks nothing`);
    assert.equal(lookOf(buildPremiumThemeJson(docked, other, ex, 'page1', LINKS)).dockedLink, 'x1', `${other.name} keeps the docked link`);
    assert.equal(lookOf(buildPremiumThemeJson(docked, other, ex, 'page1')).dockedLink, 'x1');
  }
  ok('Showcase docks the first WhatsApp link when nothing is docked; a docked link is kept by every theme, and dropped once its link is gone');

  // The blocks: every product block is a mosaic (its other settings kept); links stay Cards & buttons; the rest is not touched.
  const PRODUCTS = { id: 'p1', type: 'product_cards', title: JSON.stringify({ layout: 'filmstrip', autoScroll: false, speed: 'fast', showPrice: true, showBuy: false }), items: [{ id: 'i' }] };
  const START = [...BLOCKS_FOR_SWITCH, PRODUCTS, { id: 'p2', type: 'product_cards', title: null, items: [] }, { id: 'g', type: 'gallery', title: JSON.stringify({ layout: 'grid' }), items: [] }];
  const before = clone(START);
  const worn = wearPremiumBlocks(SHOWCASE, START);
  assert.deepEqual(START, before, 'the blocks are not mutated');
  assert.deepEqual(JSON.parse(worn[4].title), { layout: 'mosaic', autoScroll: false, speed: 'fast', showPrice: true, showBuy: false });
  assert.equal(worn[4].items, START[4].items);
  assert.deepEqual(JSON.parse(worn[5].title), { layout: 'mosaic' });
  assert.deepEqual(worn.filter((b) => b.type === 'links').map(displayOf), [undefined, undefined], 'links are Cards & buttons');
  for (const i of [1, 3, 6]) assert.equal(worn[i], START[i], `${START[i].type} block ${START[i].id} is the same object`);
  assert.deepEqual(premiumBlockChanges(SHOWCASE, START).map((c) => c.id), ['c', 'p1', 'p2']);
  assert.deepEqual(premiumBlockChanges(SHOWCASE, worn), [], 'applying Showcase twice changes nothing more');
  for (const plan of ['free', null]) assert.equal(productLayoutOf(worn[4].title, plan), 'grid', 'a mosaic is a grid without premium themes');
  assert.equal(productLayoutOf(worn[4].title, 'pro'), 'mosaic');

  // Switching: Showcase over each of the others and each over Showcase is that theme whole.
  const showcase = buildPremiumThemeJson(RAW, SHOWCASE, shop, 'page1');
  for (const [other, exampleId] of [[POSTER, 'musician'], [SHEET, 'creator'], [TICKET, 'coach'], [CREDITS, 'actor']]) {
    const built = buildPremiumThemeJson(RAW, other, premiumExampleById(other, exampleId), 'page1');
    assert.deepEqual(buildPremiumThemeJson(built, SHOWCASE, shop, 'page1'), showcase, `Showcase over ${other.name} = Showcase over the page it started from`);
    const over = buildPremiumThemeJson(showcase, other, premiumExampleById(other, exampleId), 'page1');
    assert.deepEqual(over, built, `${other.name} over Showcase = ${other.name} over the page it started from`);
    const r = resolveLook(over, 'page1', 'pro');
    assert.deepEqual([r.theme, r.photoTreatment === 'clean', r.taglineSize, r.emailField, r.roleLine === 'footer', r.handlePosition],
      [other.id, false, 'normal', 'boxed', false, 'under'], `${other.name} over Showcase: nothing of Showcase is left in the look`);
    // The blocks: the other theme's links; a product block made a mosaic stays one (a layout of any page).
    const blocksOver = wearPremiumBlocks(other, worn);
    assert.deepEqual(blocksOver.filter((b) => b.type === 'links').map(displayOf), wearPremiumBlocks(other, START).filter((b) => b.type === 'links').map(displayOf), `${other.name} over Showcase: its own links`);
    assert.equal(productLayoutOf(blocksOver[4].title), 'mosaic');
    assert.deepEqual(wearPremiumBlocks(SHOWCASE, blocksOver).filter((b) => b.type === 'links').map(displayOf), [undefined, undefined], `Showcase over ${other.name}: Cards & buttons again`);
  }
  // A free Layout over Showcase (clearLook): no record; today's fade, bio, email field and footer, nothing docked.
  const withDock = buildPremiumThemeJson(RAW, SHOWCASE, shop, 'page1', LINKS);
  const lay = resolveLook(clearLook(withDock), 'page1', 'pro');
  assert.ok(!('look' in clearLook(withDock)));
  assert.deepEqual([lay.theme, lay.photoTreatment, lay.namePlacement, lay.handlePosition, lay.iconsPlacement, lay.taglineSize, lay.emailField, lay.roleLine, lay.dockedLink],
    [null, 'fade', 'page', 'under', 'under', 'normal', 'boxed', 'off', 'off']);
  // A free Style over Showcase (clearLookTheme): the name goes and its lettering with it; the options, the docked link included, stay.
  const style = clearLookTheme(withDock);
  assert.deepEqual(style.look, { v: 1, options: { ...SHOWCASE_OPTIONS, roleText: 'Mexico City', dockedLink: 'w1' } });
  const sty = resolveLook(style, 'page1', 'pro');
  assert.deepEqual([sty.theme, sty.photoTreatment, sty.taglineSize, sty.emailField, sty.roleLine, sty.dockedLink], [null, 'clean', 'headline', 'underline', 'footer', 'w1']);
  const styFree = resolveLook(style, 'page1', 'free');
  assert.deepEqual([styFree.theme, styFree.photoTreatment, styFree.taglineSize, styFree.emailField, styFree.roleLine, styFree.dockedLink], [null, 'fade', 'normal', 'boxed', 'off', 'off']);
  ok('switching: Showcase over the four others, each of them over Showcase, a free Layout and a free Style over Showcase each resolve to one whole page');
}

// ── Storefront (STOREFRONT.LOOK.1) ──────────────────────────────────────────
{
  const STORE = premiumThemeById('mostrador');
  const SHOWCASE = premiumThemeById('vitrina');
  const displayOf = (b) => { try { return JSON.parse(b.title).display; } catch { return undefined; } };
  assert.ok(STORE, "the theme 'mostrador' is in the registry");
  assert.deepEqual([STORE.name, STORE.nameKey, STORE.descKey], ['Storefront', 'premium.mostrador.name', 'premium.mostrador.desc']);
  const STORE_OPTIONS = {
    photoTreatment: 'clean', nameAlign: 'left', roleLine: 'beside', iconsStyle: 'outlined', iconsPlacement: 'band', iconsAlign: 'right', statusPill: 'openNow',
  };
  assert.deepEqual(STORE.options, STORE_OPTIONS);
  assert.deepEqual([STORE.pageStyle, STORE.linkStyle, STORE.eventsDisplay, STORE.galleryLayout, STORE.productLayout, STORE.font, STORE.nameFont, STORE.remembersExample, STORE.docksWhatsApp, STORE.featuresPicture],
    ['band', 'menu', undefined, undefined, 'grid', 'lora', undefined, undefined, undefined, true]);
  // Page, text, band and the text on it.
  const STORE_COLOURS = {
    cafe: ['#F5F6F2', '#14261D', '#1F4D3A', '#F5F6F2'],
    salon: ['#F6F5F3', '#1A1A1A', '#8C2F4B', '#FFFFFF'],
    shop: ['#0A0A0A', '#F4F4F4', '#C9A55C', '#0A0A0A'],
    studio: ['#0A0A0A', '#F4F4F4', '#D8FF3D', '#0A0A0A'],
  };
  assert.deepEqual(STORE.examples.map((e) => e.id), Object.keys(STORE_COLOURS));
  assert.deepEqual(STORE.examples.map((e) => e.nameKey), ['premium.example.cafe', 'premium.example.salon', 'premium.example.shop', 'premium.example.studio']);
  const HOURS = { tz: 'America/Boise', days: [['07:00', '20:00'], null, null, null, null, null, null] };
  const START_THEME = { ...RAW, businessHours: HOURS };
  for (const [id, [tint, ink, accent, onAccent]] of Object.entries(STORE_COLOURS)) {
    const example = premiumExampleById(STORE, id);
    assert.deepEqual([example.tint, example.ink, example.accent, example.onAccent], [tint, ink, accent, onAccent], `storefront ${id}: colours`);
    const before = clone(START_THEME);
    const built = buildPremiumThemeJson(START_THEME, STORE, example, 'page1');
    assert.deepEqual(START_THEME, before, `storefront ${id}: the raw theme_json is not mutated`);
    // The short line the creator typed is kept; the @handle is not stored off; the hours are carried as they are.
    assert.deepEqual(built.look, { v: 1, theme: 'mostrador', options: { ...STORE_OPTIONS, roleText: 'Mexico City' } }, `storefront ${id}: look`);
    assert.deepEqual(built.businessHours, HOURS, 'the saved hours are carried over');
    assert.deepEqual([built.typography.font, built.typography.display_font, built.typography.font_everywhere, built.typography.text_color], ['lora', 'lora', true, ink]);
    assert.deepEqual([built.background.type, built.background.solid_color], ['solid', tint]);
    assert.deepEqual([built.buttons.fill_color, built.buttons.text_color], [accent, onAccent], `storefront ${id}: the band's colours are the button's`);
    assert.equal(built.pages.page1.style, 'band');
    for (const key of UNTOUCHED) assert.deepEqual(built[key], RAW[key], `storefront ${id}: ${key} is left exactly as it is`);
    const pro = resolveLook(built, 'page1', 'pro');
    assert.deepEqual([pro.theme, pro.pageStyle, pro.photoTreatment, pro.nameAlign, pro.roleLine, pro.roleText, pro.iconsStyle, pro.iconsPlacement, pro.iconsAlign, pro.statusPill, pro.showHandle, pro.nameFont],
      ['mostrador', 'band', 'clean', 'left', 'beside', 'Mexico City', 'outlined', 'band', 'right', 'openNow', 'on', 'lora'], `storefront ${id}: resolved on Pro`);
    // A Free owner's visitors: today's hero page, the fade, the handle, plain icons under the name, no tag, no theme.
    for (const plan of ['free', null]) {
      const free = resolveLook(built, 'page1', plan);
      assert.deepEqual([free.theme, free.pageStyle, free.photoTreatment, free.roleLine, free.iconsStyle, free.iconsPlacement, free.statusPill, free.showHandle],
        [null, 'hero', 'fade', 'off', 'plain', 'under', 'off', 'on'], `storefront ${id}: resolved on ${String(plan)}`);
    }
    ok(`Storefront built theme_json by value: ${id} (${tint} / ${ink} / ${accent}); untouched keys and the hours stay`);
  }
  // Hours are never invented: a page with none gets none.
  assert.ok(!('businessHours' in buildPremiumThemeJson(RAW, STORE, STORE.examples[0], 'page1')));

  // The blocks: every links block is Menu lines, every product block a Grid (its other settings kept); the rest is not touched.
  const PICTURED = { id: 'l', type: 'links', title: 'Menu', items: [
    { id: 's1', size: 'small', image_url: 'https://x/s.webp', style_json: null },
    { id: 'n1', size: 'big', image_url: null, style_json: null },
    { id: 'f1', size: 'big', image_url: 'https://x/a.webp', style_json: { hide_title: true } },
    { id: 'f2', size: 'big', image_url: 'https://x/b.webp', style_json: null },
  ] };
  const PRODUCTS = { id: 'p1', type: 'product_cards', title: JSON.stringify({ layout: 'mosaic', autoScroll: false, showPrice: true }), items: [{ id: 'i' }] };
  const START = [...BLOCKS_FOR_SWITCH, PRODUCTS, PICTURED];
  const before = clone(START);
  const worn = wearPremiumBlocks(STORE, START);
  assert.deepEqual(START, before, 'the blocks are not mutated');
  assert.deepEqual(worn.filter((b) => b.type === 'links').map(displayOf), ['menu', 'menu', 'menu']);
  assert.deepEqual(JSON.parse(worn[2].title), { display: 'menu', heading: 'Passes' }, 'a links block keeps its other keys');
  assert.deepEqual(JSON.parse(worn[4].title), { layout: 'grid', autoScroll: false, showPrice: true });
  for (const i of [1, 3]) assert.equal(worn[i], START[i], `${START[i].type} block ${START[i].id} is the same object`);
  // The featured item: the first link with a picture that is not a Small card, where the block has none featured.
  assert.equal(linkToFeature(PICTURED.items)?.id, 'f1');
  assert.equal(linkToFeature(BLOCKS_FOR_SWITCH[0].items), null, 'a block with a featured link keeps it');
  assert.equal(linkToFeature([{ size: 'small', image_url: 'https://x/s.webp' }, { size: 'big', image_url: null }]), null, 'no link with a picture: none is featured');
  assert.deepEqual(worn[5].items.map((i) => i.style_json), [null, null, { hide_title: true, card: 'featured' }, null]);
  assert.equal(worn[0].items, START[0].items, 'the already featured link is left as it is');
  assert.deepEqual(wearPremiumBlocks(STORE, worn), worn, 'wearing Storefront twice changes nothing more');
  assert.deepEqual(premiumBlockChanges(STORE, START).map((c) => c.id), ['a', 'c', 'p1', 'l']);
  assert.deepEqual(premiumBlockChanges(STORE, worn), []);
  // Menu lines are Pro: a plan without them draws the links as buttons; the Grid is free.
  for (const plan of ['free', null]) assert.equal(resolveLinkStyle(worn[5].title, plan), 'buttons');
  assert.equal(resolveLinkStyle(worn[5].title, 'pro'), 'menu');
  for (const plan of ['free', null, 'pro']) assert.equal(productLayoutOf(worn[4].title, plan), 'grid');
  ok('Storefront blocks: Menu lines, a Grid of products, one featured item picked once; Free draws buttons');

  // Switching: Storefront over each of the others and each over Storefront is that theme whole.
  const cafe = premiumExampleById(STORE, 'cafe');
  const store = buildPremiumThemeJson(START_THEME, STORE, cafe, 'page1');
  for (const [other, exampleId] of [[POSTER, 'musician'], [SHEET, 'creator'], [TICKET, 'coach'], [CREDITS, 'actor'], [SHOWCASE, 'shop']]) {
    const built = buildPremiumThemeJson(START_THEME, other, premiumExampleById(other, exampleId), 'page1');
    assert.deepEqual(buildPremiumThemeJson(built, STORE, cafe, 'page1'), store, `Storefront over ${other.name} = Storefront over the page it started from`);
    const over = buildPremiumThemeJson(store, other, premiumExampleById(other, exampleId), 'page1');
    assert.deepEqual(over, built, `${other.name} over Storefront = ${other.name} over the page it started from`);
    const r = resolveLook(over, 'page1', 'pro');
    assert.deepEqual([r.theme, r.pageStyle === 'band', r.statusPill, r.iconsPlacement === 'band', r.pageStyle], [other.id, false, 'off', false, other.pageStyle],
      `${other.name} over Storefront: no band, no tag, nothing of Storefront left in the look`);
    assert.deepEqual(over.businessHours, HOURS, 'the hours stay saved under any theme');
    // The blocks: the other theme's links; the products stay a Grid unless the theme lays them out itself.
    const blocksOver = wearPremiumBlocks(other, worn);
    assert.deepEqual(blocksOver.filter((b) => b.type === 'links').map(displayOf), wearPremiumBlocks(other, START).filter((b) => b.type === 'links').map(displayOf), `${other.name} over Storefront: its own links`);
    assert.equal(productLayoutOf(blocksOver[4].title), other.productLayout ?? 'grid');
    assert.deepEqual(wearPremiumBlocks(STORE, blocksOver).filter((b) => b.type === 'links').map(displayOf), ['menu', 'menu', 'menu'], `Storefront over ${other.name}: Menu lines again`);
  }
  // A free Layout over Storefront (clearLook): no record. The page stays a Color band (a page style of its own), with
  // today's icons and no tag; the hours stay saved for the list.
  const lay = resolveLook(clearLook(store), 'page1', 'pro');
  assert.ok(!('look' in clearLook(store)));
  assert.deepEqual(clearLook(store).businessHours, HOURS);
  assert.deepEqual([lay.theme, lay.pageStyle, lay.photoTreatment, lay.roleLine, lay.iconsStyle, lay.iconsPlacement, lay.statusPill], [null, 'band', 'fade', 'off', 'plain', 'under', 'off']);
  assert.equal(resolveLook(clearLook(store), 'page1', 'free').pageStyle, 'hero');
  // A free Style over Storefront (clearLookTheme): the name goes; the options, the tag included, stay.
  const style = clearLookTheme(store);
  assert.deepEqual(style.look, { v: 1, options: { ...STORE_OPTIONS, roleText: 'Mexico City' } });
  const sty = resolveLook(style, 'page1', 'pro');
  assert.deepEqual([sty.theme, sty.pageStyle, sty.roleLine, sty.statusPill, sty.iconsPlacement], [null, 'band', 'beside', 'openNow', 'band']);
  const styFree = resolveLook(style, 'page1', 'free');
  assert.deepEqual([styFree.theme, styFree.pageStyle, styFree.photoTreatment, styFree.roleLine, styFree.statusPill, styFree.iconsPlacement], [null, 'hero', 'fade', 'off', 'off', 'under']);
  // Another page style picked in the Pages menu over Storefront: the band goes, and the band's icon placement is today's.
  const hero = { ...store, pages: { page1: { ...store.pages.page1, style: 'hero' } } };
  assert.deepEqual([resolveLook(hero, 'page1', 'pro').pageStyle, resolveLook(hero, 'page1', 'pro').theme], ['hero', 'mostrador']);
  ok('switching: Storefront over the five others, each of them over Storefront, a free Layout, a free Style and another page style over Storefront each resolve to one whole page');
}

// ── The look writers (src/lib/page-look.ts) ─────────────────────────────────
{
  const src = { a: 1, look: { v: 1, theme: 'hoja', palette: 'x', options: { nameY: '10' } } };
  const before = clone(src);
  assert.deepEqual(writeLookTheme(src, 'cartel', { lettering: 'caps', nameAlign: 'center', bogus: 'x', lettering2: 'y' }),
    { a: 1, look: { v: 1, theme: 'cartel', options: { lettering: 'caps' } } });
  assert.deepEqual(writeLookTheme(null, 'cartel', null), { look: { v: 1, theme: 'cartel', options: {} } });
  // TICKET.LOOK.1 — a theme that remembers its example names it; the old one never survives.
  assert.deepEqual(writeLookTheme(src, 'pase', { iconsStyle: 'outlined' }, 'coach'), { a: 1, look: { v: 1, theme: 'pase', palette: 'coach', options: { iconsStyle: 'outlined' } } });
  for (const none of [undefined, null, '', '   ']) {
    assert.deepEqual(writeLookTheme(src, 'pase', null, none), { a: 1, look: { v: 1, theme: 'pase', options: {} } }, `palette ${JSON.stringify(none)}: none is written`);
  }
  assert.deepEqual(src, before);
  // A free Layout: no record at all.
  assert.deepEqual(clearLook(src), { a: 1 });
  const plain = { a: 1 };
  assert.equal(clearLook(plain), plain);
  assert.deepEqual(clearLook(null), {});
  // A free Style or a preset: the name only.
  assert.deepEqual(clearLookTheme(src), { a: 1, look: { v: 1, palette: 'x', options: { nameY: '10' } } });
  assert.deepEqual(clearLookTheme({ a: 1, look: { v: 1, theme: 'cartel', options: {} } }), { a: 1 });
  assert.deepEqual(clearLookTheme({ a: 1, look: { v: 1, theme: 'cartel', options: { lettering: 'caps' } } }), { a: 1, look: { v: 1, options: { lettering: 'caps' } } });
  const unnamed = { a: 1, look: { v: 1, options: { lettering: 'caps' } } };
  assert.equal(clearLookTheme(unnamed), unnamed);
  assert.equal(clearLookTheme(plain), plain);
  assert.deepEqual(src, before);
  const styled = clearLookTheme(buildPremiumThemeJson(RAW, POSTER, premiumExampleById(POSTER, 'musician'), 'page1'));
  assert.equal(resolveLook(styled, 'page1', 'pro').theme, null);
  assert.equal(resolveLook(styled, 'page1', 'pro').photoTreatment, 'twoTone');
  ok('writeLookTheme replaces the record; clearLook removes it; clearLookTheme removes the name only');
}

// ── The block changes ───────────────────────────────────────────────────────
const BLOCKS = [
  { id: 'l1', type: 'links', title: JSON.stringify({ style: { variant: 'glass' }, heading: 'Listen' }), is_enabled: true, order_index: 0, items: [{ id: 'i1', style_json: { card: 'featured' } }] },
  { id: 'l2', type: 'links', title: 'More', is_enabled: false, order_index: 3, items: [] },
  { id: 'l3', type: 'links', title: JSON.stringify({ display: 'index' }), is_enabled: true, order_index: 4, items: [] },
  { id: 'l4', type: 'links', title: null, is_enabled: true, order_index: 5, items: [] },
  { id: 'e1', type: 'events', title: JSON.stringify({ cleanupDays: 30, heading: 'Tour', display: 'cards' }), is_enabled: true, order_index: 1, items: [] },
  { id: 'e2', type: 'events', title: 'Events', is_enabled: true, order_index: 6, items: [] },
  { id: 'e3', type: 'events', title: JSON.stringify({ display: 'ledger' }), is_enabled: true, order_index: 7, items: [] },
  { id: 't1', type: 'text', title: JSON.stringify({ heading: '', body: 'One\nTwo', display: 'ticker' }), is_enabled: true, order_index: 2, items: [] },
  { id: 't2', type: 'text', title: JSON.stringify({ heading: 'About', body: 'Words' }), is_enabled: true, order_index: 8, items: [] },
  { id: 'p1', type: 'primary_cta', title: JSON.stringify({ style: { variant: 'filled' } }), is_enabled: true, order_index: 9, items: [] },
  { id: 's1', type: 'social_links', title: null, is_enabled: true, order_index: 10, items: [] },
  { id: 'c1', type: 'carousel', title: 'Cards', is_enabled: true, order_index: 11, items: [] },
];
{
  const before = clone(BLOCKS);
  const changes = premiumBlockChanges(POSTER, BLOCKS);
  assert.deepEqual(changes, [
    { id: 'l1', title: JSON.stringify({ style: { variant: 'glass' }, heading: 'Listen', display: 'index' }) },
    { id: 'l2', title: JSON.stringify({ display: 'index' }) },
    { id: 'l4', title: JSON.stringify({ display: 'index' }) },
    { id: 'e1', title: JSON.stringify({ cleanupDays: 30, heading: 'Tour', display: 'ledger' }) },
    { id: 'e2', title: JSON.stringify({ display: 'ledger' }) },
  ]);
  const worn = wearPremiumBlocks(POSTER, BLOCKS);
  assert.deepEqual(BLOCKS, before, 'the blocks are not mutated');
  for (const [i, block] of BLOCKS.entries()) {
    const changed = changes.find((c) => c.id === block.id);
    if (changed) {
      assert.deepEqual(worn[i], { ...block, title: changed.title });
      assert.equal(worn[i].items, block.items, 'items are the same array');
    } else {
      assert.equal(worn[i], block, `${block.id} is the same object`);
    }
  }
  assert.deepEqual(worn.map((b) => [b.id, b.is_enabled, b.order_index]), BLOCKS.map((b) => [b.id, b.is_enabled, b.order_index]));
  const done = BLOCKS.filter((b) => !['links', 'events'].includes(b.type));
  assert.equal(wearPremiumBlocks(POSTER, done), done, 'nothing to change = the same array');
  assert.equal(premiumBlockTitle(POSTER, { type: 'text', title: 'x' }), 'x');
  assert.deepEqual(premiumBlockChanges(POSTER, wearPremiumBlocks(POSTER, BLOCKS)), [], 'applying twice changes nothing more');
  ok('block changes: every links block is index, every events block is ledger; text, cards, items, order and visibility are not touched');
}

// ── The apply path ──────────────────────────────────────────────────────────
function harness({ theme = RAW, captureThrows = false, fail = null } = {}) {
  const events = [];
  const capture = async (pageId, name, kind) => {
    events.push({ op: 'capture', pageId, name, kind });
    if (captureThrows) throw new Error('capture failed');
    return { id: 'snap' };
  };
  const answer = (q) => {
    const key = `${q.table}.${q.op}`;
    events.push({ op: key, filters: q.filters, body: q.body });
    if (fail === key) return { data: null, error: new Error(`${key} failed`) };
    if (key === 'pages.select') return { data: { theme_json: theme }, error: null };
    if (key === 'modes.select') return { data: [{ id: 'm1' }, { id: 'm2' }], error: null };
    if (key === 'blocks.select') return { data: BLOCKS.filter((b) => q.filters.type.includes(b.type)).map(({ id, type, title }) => ({ id, type, title })), error: null };
    return { data: null, error: null };
  };
  const client = {
    from(table) {
      const q = { table, op: 'select', filters: {}, body: undefined };
      const chain = {
        select() { return chain; },
        update(body) { q.op = 'update'; q.body = body; return chain; },
        insert(body) { q.op = 'insert'; q.body = body; return chain; },
        delete() { q.op = 'delete'; return chain; },
        eq(col, v) { q.filters[col] = v; return chain; },
        in(col, v) { q.filters[col] = v; return chain; },
        single() { return Promise.resolve(answer(q)); },
        then(resolve, reject) { return Promise.resolve(answer(q)).then(resolve, reject); },
      };
      return chain;
    },
  };
  return { events, deps: { client, capture } };
}
const base = (planRead) => ({
  pageId: 'page-1', activePageId: 'page1', theme: POSTER, example: premiumExampleById(POSTER, 'creator'), planRead,
  autoSnapshotName: 'Before template: Poster',
});

assert.equal(premiumRefusalFor({ status: 'ready', plan: 'pro' }), null);
assert.equal(premiumRefusalFor({ status: 'ready', plan: 'business' }), null);
for (const [label, planRead, reason] of [
  ['a Free plan', { status: 'ready', plan: 'free' }, 'free'],
  ['an undefined plan', { status: 'ready', plan: undefined }, 'free'],
  ['a null plan', { status: 'ready', plan: null }, 'free'],
  ['an unknown plan name', { status: 'ready', plan: 'gold' }, 'free'],
  ['no plan read at all', undefined, 'loading'],
  ['a plan still loading', { status: 'loading', plan: 'pro' }, 'loading'],
  ['a failed read', { status: 'error', plan: 'pro' }, 'error'],
  ['a failed read that fell back to Free', { status: 'error', plan: 'free' }, 'error'],
]) {
  const h = harness();
  const result = await applyPremiumTheme(base(planRead), h.deps);
  assert.deepEqual(result, { status: 'refused', reason }, label);
  assert.deepEqual(h.events, [], `${label}: nothing is read, captured or written`);
  ok(`refusal: ${label} -> '${reason}', nothing sent`);
}

{
  const h = harness();
  const result = await applyPremiumTheme(base({ status: 'ready', plan: 'pro' }), h.deps);
  assert.deepEqual(result, { status: 'applied' });
  const ops = h.events.map((e) => e.op);
  assert.deepEqual(ops, [
    'capture', 'pages.select', 'modes.select', 'blocks.select',
    'pages.update', 'blocks.update', 'blocks.update', 'blocks.update', 'blocks.update', 'blocks.update',
  ]);
  assert.deepEqual(h.events[0], { op: 'capture', pageId: 'page-1', name: 'Before template: Poster', kind: 'auto' });
  const themeWrite = h.events.find((e) => e.op === 'pages.update');
  assert.deepEqual(themeWrite.filters, { id: 'page-1' });
  assert.deepEqual(themeWrite.body, { theme_json: buildPremiumThemeJson(RAW, POSTER, premiumExampleById(POSTER, 'creator'), 'page1') });
  assert.equal(themeWrite.body.theme_json.background.solid_color, '#FFC9DC');
  assert.deepEqual(h.events.find((e) => e.op === 'blocks.select').filters, { mode_id: ['m1', 'm2'], type: ['links', 'events'] });
  assert.deepEqual(
    h.events.filter((e) => e.op === 'blocks.update').map((e) => ({ id: e.filters.id, title: e.body.title })),
    premiumBlockChanges(POSTER, BLOCKS),
  );
  ok('apply: the snapshot first, then ONE theme_json update, then the block titles on every mode');
}

{
  const h = harness({ captureThrows: true });
  const result = await applyPremiumTheme(base({ status: 'ready', plan: 'pro' }), h.deps);
  assert.equal(result.status, 'failed');
  assert.equal(result.stage, 'snapshot');
  assert.deepEqual(h.events.map((e) => e.op), ['capture']);
  ok('a failed snapshot aborts: nothing is read or written');
}

for (const failing of ['pages.select', 'modes.select', 'blocks.select']) {
  const h = harness({ fail: failing });
  const result = await applyPremiumTheme(base({ status: 'ready', plan: 'pro' }), h.deps);
  assert.equal(result.status, 'failed');
  assert.equal(result.stage, 'write');
  assert.ok(!h.events.some((e) => /\.update$/.test(e.op)), `${failing}: no write follows a failed read`);
}
ok('a failed read after the snapshot writes nothing');

{
  const h = harness({ fail: 'pages.update' });
  const result = await applyPremiumTheme(base({ status: 'ready', plan: 'pro' }), h.deps);
  assert.deepEqual([result.status, result.stage], ['failed', 'write']);
  assert.ok(!h.events.some((e) => e.op === 'blocks.update'), 'no block write follows a failed theme write');
  ok('a failed theme write stops before the blocks');
}

{
  // The same page twice at once: the second run is refused before it captures.
  const h = harness();
  const [first, second] = await Promise.all([
    applyPremiumTheme(base({ status: 'ready', plan: 'pro' }), h.deps),
    applyPremiumTheme(base({ status: 'ready', plan: 'pro' }), h.deps),
  ]);
  assert.deepEqual(first, { status: 'applied' });
  assert.deepEqual(second, { status: 'refused', reason: 'busy' });
  assert.equal(h.events.filter((e) => e.op === 'capture').length, 1);
  assert.equal(h.events.filter((e) => e.op === 'pages.update').length, 1);
  // And the lock is released: a later run goes through.
  assert.deepEqual(await applyPremiumTheme(base({ status: 'ready', plan: 'pro' }), h.deps), { status: 'applied' });
  ok('re-entry: a second apply for the same page while one runs is refused, and the lock is released after');
}

// ── Sheet's block changes (SHEET.LOOK.1) ────────────────────────────────────
{
  const before = clone(BLOCKS);
  assert.deepEqual(premiumBlockChanges(SHEET, BLOCKS), [
    { id: 'l1', title: JSON.stringify({ style: { variant: 'glass' }, heading: 'Listen', display: 'grouped' }) },
    { id: 'l2', title: JSON.stringify({ display: 'grouped' }) },
    { id: 'l3', title: JSON.stringify({ display: 'grouped' }) },
    { id: 'l4', title: JSON.stringify({ display: 'grouped' }) },
  ]);
  const worn = wearPremiumBlocks(SHEET, BLOCKS);
  assert.deepEqual(BLOCKS, before, 'the blocks are not mutated');
  for (const [i, block] of BLOCKS.entries()) {
    if (block.type === 'links') assert.equal(worn[i].items, block.items, 'items (a main link among them) are the same array');
    else assert.equal(worn[i], block, `${block.id} is the same object`);
  }
  assert.equal(premiumBlockTitle(SHEET, BLOCKS.find((b) => b.id === 'e3')), BLOCKS.find((b) => b.id === 'e3').title);
  ok('Sheet block changes: every links block is a grouped list; events, text, cards, items, order and visibility are not touched');
}

// ── Part 3.4: only the hub's gallery has the tab ─────────────────────────────
{
  // The tab exists only where `onOpenPremium` is handed in. The Design editor's
  // copy of the gallery sits behind a closed switch and cannot be opened in a
  // browser, so its two tabs are read from the source.
  const { readFileSync, readdirSync, statSync } = await import('node:fs');
  const { join } = await import('node:path');
  const files = [];
  const walk = (dir) => { for (const name of readdirSync(dir)) { const p = join(dir, name); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(name)) files.push(p); } };
  walk('src');
  const passers = files.filter((p) => /<TemplateGallery\b[^]*?\bonOpenPremium=/.test(readFileSync(p, 'utf8'))).map((p) => p.replace(/\\/g, '/'));
  assert.deepEqual(passers, ['src/components/ProfileDashboard.tsx']);
  const gallery = readFileSync('src/components/editors/TemplateGallery.tsx', 'utf8');
  assert.match(gallery, /onOpenPremium \? \['layouts', 'styles', 'premium'\] : \['layouts', 'styles'\]/);
  const design = readFileSync('src/components/editors/DesignEditor.tsx', 'utf8');
  assert.match(design, /<TemplateGallery\b/);
  ok("only the hub's gallery is given the Premium tab; the Design editor's copy keeps two");
}

console.log(`\n${passed} premium-themes checks passed`);
