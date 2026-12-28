// TP.F0 — unit checks for src/lib/page-look.ts: the look record, its resolver
// and its gate. Runner: tsx (same as scripts/plan-gate.test.mjs); wired into
// `npm run guard`. Pure-function assertions — no DB, no React, no network.
//   npx tsx scripts/page-look.test.mjs
//
// The EXPECTED table below is written from the plan (THEME.PREMIUM.3 sections
// B and I), not read from the module, so a wrong free value, a wrong "today"
// or a Pro mark in the wrong place fails here.

import assert from 'node:assert/strict';
import {
  LOOK_OPTIONS,
  LOOK_THEMES,
  PAGE_LOOK_KEYS,
  clearLook,
  clearLookTheme,
  isLookOptionLocked,
  isLookProValue,
  isLookThemeWithheld,
  resolveLook,
  resolveLookOption,
  resolveLookWithDraft,
  twoToneColors,
  writeLookOptions,
  writeLookTheme,
} from '../src/lib/page-look';
import { ENTITLEMENTS, PLAN_ORDER, can } from '../src/lib/entitlements';
import { FONT_OPTIONS } from '../src/lib/fonts';
import { DEFAULT_THEME } from '../src/lib/theme-defaults';

let passed = 0;
const ok = (m) => { passed++; console.log('ok - ' + m); };

const LINK_ID = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const FONT_KEYS = FONT_OPTIONS.map((o) => o.value);
const all = (keys, to) => Object.fromEntries(keys.map((k) => [k, to]));
const LINK_CARD_PRO = ['grouped', 'index', 'wallet', 'credits', 'menu'];

// key → today's value, the free choices, and each Pro choice → its free value
// (section B "Free fallback for a downgraded owner").
const EXPECTED = {
  pageStyle:      { today: 'hero',     free: ['hero', 'full_bleed'], pro: { sheet: 'full_bleed', band: 'hero' } },
  // SHOWCASE.LOOK.1: the clean edge is Pro (a Free owner's visitors keep today's fade).
  photoTreatment: { today: 'fade',     free: ['fade'],               pro: { clean: 'fade', shade: 'fade', twoTone: 'fade' } },
  // SHEET.LOOK.1: how a Sheet page's panel meets the photo. The style is Pro; its edge is not.
  sheetEdge:      { today: 'straight', free: ['straight', 'round', 'fade'], pro: {} },
  namePlacement:  { today: 'page',     free: ['page', 'below'],      pro: { photo: 'page' } },
  nameAlign:      { today: 'center',   free: ['left', 'center'],     pro: { right: 'center' } },
  nameScale:      { today: 'normal',   free: ['normal'],             pro: all(['wordmark', 'large', 'poster'], 'normal') },
  // NAME.MOVE.1: how far up its travel a name placed on the photo sits. An open
  // choice like dockedLink: '0' is listed, the integers 1-100 are accepted (Pro).
  nameY:          { today: '0',        free: ['0'],                  pro: all(['1', '9', '10', '50', '70', '99', '100'], '0'), open: true },
  lettering:      { today: 'normal',   free: ['normal'],             pro: all(['caps', 'wide'], 'normal') },
  roleLine:       { today: 'off',      free: ['off'],                pro: all(['above', 'beside', 'footer'], 'off') },
  // POSTER.LOOK.1: the short line's words. An open choice like dockedLink: '' is
  // listed, any words of 1 to 40 characters (trimmed) are accepted (Pro).
  roleText:       { today: '',         free: [''],                   pro: all(['Your City', 'A', 'x'.repeat(40), 'Ciudad de México · 2026'], ''), open: true },
  showHandle:     { today: 'on',       free: ['on', 'off'],          pro: {} },
  handlePosition: { today: 'under',    free: ['under', 'beside'],    pro: {} },
  // EDITOR.LINK.1: the Save contact button in the page's header row. Free for everyone.
  saveContact:    { today: 'on',       free: ['on', 'off'],          pro: {} },
  // SHOWCASE.LOOK.1: the headline bio is Pro.
  taglineSize:    { today: 'normal',   free: ['small', 'normal', 'large'], pro: { headline: 'normal' } },
  followButton:   { today: 'off',      free: ['off'],                pro: { on: 'off' } },
  statusPill:     { today: 'off',      free: ['off'],                pro: all(['text', 'openNow'], 'off') },
  // FONTS.MENU.1: absent = Playfair (what visitors have always seen); every
  // other catalog font and an uploaded one is Pro.
  nameFont:       { today: 'playfair', free: ['playfair'],           pro: all([...FONT_KEYS.filter((k) => k !== 'playfair'), 'custom:Brand Sans'], 'playfair'), open: true },
  iconsStyle:     { today: 'plain',    free: ['plain'],              pro: all(['outlined', 'tiles'], 'plain') },
  iconsAlign:     { today: 'center',   free: ['left', 'center', 'right'], pro: {} },
  iconsPlacement: { today: 'under',    free: ['under'],              pro: all(['beside', 'band'], 'under') },
  dockedLink:     { today: 'off',      free: ['off'],                pro: { [LINK_ID]: 'off' }, open: true },
  emailField:     { today: 'boxed',    free: ['boxed'],              pro: { underline: 'boxed' } },
  mediaFrame:     { today: 'standard', free: ['standard'],           pro: { wide: 'standard' } },
  linkCard:       { today: 'buttons',  free: ['buttons'],            pro: all(LINK_CARD_PRO, 'buttons') },
  itemCard:       { today: 'same',     free: ['same'],               pro: all(['featured', 'buttons', ...LINK_CARD_PRO], 'same') },
  eventsDisplay:  { today: 'cards',    free: ['cards'],              pro: all(['ledger', 'stub'], 'cards') },
  textDisplay:    { today: 'text',     free: ['text', 'hours'],      pro: all(['ticker', 'billing'], 'text') },
  productLayout:  { today: 'grid',     free: ['full', 'filmstrip', 'grid'], pro: { mosaic: 'grid' } },
};
const KEYS = Object.keys(EXPECTED);
const PAGE_HOMES = new Set(['pageStyle', 'look', 'typography']);
const isPageKey = (k) => PAGE_HOMES.has(LOOK_OPTIONS[k].home.at);
const lookKeys = KEYS.filter((k) => LOOK_OPTIONS[k].home.at === 'look');

/** A theme_json that stores `value` for `key` where the key lives (page-level
 *  keys only). The page style is a page's own `pages.page1.style`. */
const storing = (key, value) => {
  const home = LOOK_OPTIONS[key].home;
  if (home.at === 'pageStyle') return { ...DEFAULT_THEME, pages: { page1: { style: value } } };
  if (home.at === 'typography') return { ...DEFAULT_THEME, typography: { ...DEFAULT_THEME.typography, [home.field]: value } };
  return { ...DEFAULT_THEME, look: { v: 1, theme: 'cartel', options: { [key]: value } } };
};
const deepFreeze = (o) => {
  if (o && typeof o === 'object') { Object.values(o).forEach(deepFreeze); Object.freeze(o); }
  return o;
};
const PLANS = [...PLAN_ORDER, null, 'enterprise'];

// ── 1. The table is the plan's table ────────────────────────────────────────
assert.deepEqual(Object.keys(LOOK_OPTIONS).sort(), [...KEYS].sort(), 'one table row per catalogue option');
for (const key of KEYS) {
  const def = LOOK_OPTIONS[key];
  const exp = EXPECTED[key];
  assert.equal(def.today, exp.today, `${key}: today`);
  assert.ok(exp.free.includes(def.today), `${key}: today is a free choice`);
  for (const v of exp.free) {
    assert.ok(def.choices.includes(v), `${key}: ${v} is a listed choice`);
    assert.equal(isLookProValue(key, v), false, `${key}: ${v} is free`);
  }
  for (const v of Object.keys(exp.pro)) {
    assert.equal(isLookProValue(key, v), true, `${key}: ${v} is Pro`);
    if (!exp.open) assert.ok(def.choices.includes(v), `${key}: ${v} is a listed choice`);
  }
  if (!exp.open) {
    assert.deepEqual([...def.choices].sort(), [...exp.free, ...Object.keys(exp.pro)].sort(), `${key}: choices`);
  }
  for (const to of Object.values(def.fallback ?? {})) {
    assert.ok(def.choices.includes(to) && !isLookProValue(key, to), `${key}: fallback ${to} is a free choice`);
  }
}
ok(`LOOK_OPTIONS matches the catalogue: ${KEYS.length} options, today / free / Pro per row`);

assert.deepEqual([...PAGE_LOOK_KEYS].sort(), KEYS.filter(isPageKey).sort(), 'PAGE_LOOK_KEYS = every theme_json-held option');
assert.equal(isLookProValue('notAnOption', 'poster'), false, 'unknown key is never Pro');
assert.equal(isLookOptionLocked('free', 'notAnOption', 'poster'), false, 'unknown key never locks');
ok('PAGE_LOOK_KEYS covers every page-level option; unknown keys are inert');

// ── 2. Absent = today, on every plan ────────────────────────────────────────
const todayLook = Object.fromEntries(PAGE_LOOK_KEYS.map((k) => [k, EXPECTED[k].today]));
const absentInputs = [
  undefined, null, 'not json', 42, [], {},
  { ...DEFAULT_THEME },
  { ...DEFAULT_THEME, look: null },
  { ...DEFAULT_THEME, look: 'cartel' },
  { ...DEFAULT_THEME, look: [] },
  { ...DEFAULT_THEME, look: { theme: 'cartel', options: { nameScale: 'poster' } } },        // no v
  { ...DEFAULT_THEME, look: { v: 2, theme: 'cartel', options: { nameScale: 'poster' } } },  // future v
  { ...DEFAULT_THEME, look: { v: '1', options: { nameScale: 'poster' } } },                 // v as a string
  { ...DEFAULT_THEME, look: { v: 1, options: null } },
  { ...DEFAULT_THEME, look: { v: 1, options: ['poster'] } },
];
for (const input of absentInputs) {
  for (const plan of [undefined, ...PLANS]) {
    const look = resolveLook(input, 'page1', plan);
    assert.deepEqual({ ...look, theme: undefined, palette: undefined }, { ...todayLook, theme: undefined, palette: undefined },
      `absent look (${JSON.stringify(input)?.slice(0, 60)}) / ${String(plan)} = today`);
  }
}
for (const key of KEYS) {
  for (const plan of [undefined, ...PLANS]) {
    assert.equal(resolveLookOption(key, undefined, plan), EXPECTED[key].today, `${key}: absent / ${String(plan)}`);
  }
}
ok('no look record (and every unreadable one) resolves to today for every option, on every plan');

// Wrongly typed and unknown values are absent too.
for (const key of KEYS) {
  for (const junk of [null, 0, 1, true, false, {}, [], 'bogus', '', ' POSTER ']) {
    if (EXPECTED[key].open && typeof junk === 'string' && junk.trim() && (key === 'dockedLink' || key === 'roleText')) continue; // any id string is a link id, any words a short line
    assert.equal(resolveLookOption(key, junk), EXPECTED[key].today, `${key}: ${JSON.stringify(junk)} → today`);
  }
}
for (const key of lookKeys) {
  assert.equal(resolveLook(storing(key, 7), 'page1')[key], EXPECTED[key].today, `${key}: a number in look.options → today`);
  assert.equal(resolveLook(storing(key, 'bogus'), 'page1')[key], key === 'dockedLink' || key === 'roleText' ? 'bogus' : EXPECTED[key].today, `${key}: unknown string`);
}
for (const bad of ['same', 'modern', 'custom:', 'custom:   ', 'Custom:Brand', "'Bebas Neue'"]) {
  assert.equal(resolveLookOption('nameFont', bad), 'playfair', `nameFont ${JSON.stringify(bad)} → playfair`);
  assert.equal(isLookProValue('nameFont', bad), false, `nameFont ${JSON.stringify(bad)} is not a value, so not Pro`);
}
assert.equal(resolveLookOption('dockedLink', 'x'.repeat(65)), 'off', 'an overlong id is not a link id');
// NAME.MOVE.1 — nameY is a string holding an integer '0'..'100', nothing else.
for (const bad of ['101', '-1', '1.5', 7, '07', '+7', ' 7', '7 ', '1e1', '100.0', 'NaN', '', 1000, 0, null, undefined, true]) {
  assert.equal(resolveLookOption('nameY', bad), '0', `nameY ${JSON.stringify(bad)} → '0'`);
  assert.equal(resolveLook({ look: { v: 1, options: { namePlacement: 'photo', nameY: bad } } }, 'page1').nameY, '0', `nameY ${JSON.stringify(bad)} in a record → '0'`);
  assert.equal(isLookProValue('nameY', bad), false, `nameY ${JSON.stringify(bad)} is not a value, so not Pro`);
}
for (let n = 0; n <= 100; n++) {
  assert.equal(resolveLookOption('nameY', String(n)), String(n), `nameY '${n}' is a value`);
  assert.equal(isLookProValue('nameY', String(n)), n !== 0, `nameY '${n}': every accepted value but today's is Pro`);
}
// POSTER.LOOK.1 — roleText is any words of 1 to 40 characters once trimmed.
for (const bad of ['', ' ', '   \t ', 'x'.repeat(41), ` ${'x'.repeat(41)} `, 7, null, undefined, true, {}, ['Your City']]) {
  assert.equal(resolveLookOption('roleText', bad), '', `roleText ${JSON.stringify(bad)} → ''`);
  assert.equal(resolveLook({ look: { v: 1, options: { roleLine: 'beside', roleText: bad } } }, 'page1').roleText, '', `roleText ${JSON.stringify(bad)} in a record → ''`);
  assert.equal(isLookProValue('roleText', bad), false, `roleText ${JSON.stringify(bad)} is not a value, so not Pro`);
}
assert.equal(resolveLookOption('roleText', ` ${'x'.repeat(40)} `), ` ${'x'.repeat(40)} `, 'forty characters after trimming is a value');
assert.equal(resolveLookOption('roleText', 'Your City', 'free'), '', 'the short line is Pro: Free gets none');
assert.equal(resolveLookOption('roleText', 'Your City', 'pro'), 'Your City');
ok('wrongly typed and unknown values resolve to today (a malformed upload key included; nameY takes only the integers 0-100 as strings; roleText only 1-40 characters)');

// ── 3. Without a plan: what is saved ────────────────────────────────────────
for (const key of KEYS) {
  for (const v of [...EXPECTED[key].free, ...Object.keys(EXPECTED[key].pro)]) {
    assert.equal(resolveLookOption(key, v), v, `${key}: ${v} saved = returned (owner canvas)`);
    if (isPageKey(key) && key !== 'pageStyle') {
      assert.equal(resolveLook(storing(key, v), 'page1')[key], v, `${key}: ${v} via resolveLook (owner canvas)`);
    }
  }
}
ok('without a plan every valid saved value comes back as saved, Pro ones included');

// ── 4. Free plan = free value; Pro and Business = saved ─────────────────────
for (const key of KEYS) {
  for (const [v, freeTo] of Object.entries(EXPECTED[key].pro)) {
    for (const plan of PLANS) {
      const want = ENTITLEMENTS[plan] && ENTITLEMENTS[plan].premiumThemes ? v : freeTo;
      assert.equal(resolveLookOption(key, v, plan), want, `${key}: ${v} on ${String(plan)}`);
      if (isPageKey(key) && key !== 'pageStyle') {
        assert.equal(resolveLook(storing(key, v), 'page1', plan)[key], want, `${key}: ${v} via resolveLook on ${String(plan)}`);
      }
    }
  }
  for (const v of EXPECTED[key].free) {
    for (const plan of PLANS) assert.equal(resolveLookOption(key, v, plan), v, `${key}: free ${v} on ${String(plan)}`);
  }
}
ok('a Pro value resolves to its free value on Free / null / unknown plans, and stays on Pro and Business');

// The whole record at once, as a downgraded Cartel owner's visitors see it.
const cartel = {
  ...DEFAULT_THEME,
  typography: { ...DEFAULT_THEME.typography, font: 'archivo', display_font: 'bebas' },
  look: {
    v: 1, theme: 'cartel', palette: 'amarillo',
    options: {
      photoTreatment: 'twoTone', namePlacement: 'photo', nameAlign: 'left', nameScale: 'poster',
      lettering: 'caps', roleLine: 'beside', roleText: 'Your City', iconsAlign: 'right', iconsPlacement: 'beside',
      dockedLink: LINK_ID, taglineSize: 'headline',
    },
  },
};
const proView = resolveLook(cartel, 'page1', 'pro');
const freeView = resolveLook(cartel, 'page1', 'free');
assert.equal(proView.nameScale, 'poster');
assert.equal(proView.nameFont, 'bebas');
assert.deepEqual([proView.theme, proView.roleLine, proView.roleText, proView.photoTreatment], ['cartel', 'beside', 'Your City', 'twoTone']);
assert.deepEqual(
  { ...freeView },
  {
    ...todayLook,
    theme: null, palette: 'amarillo',              // POSTER.LOOK.1: the theme is Pro; the colours stay (colours are free)
    nameAlign: 'left', iconsAlign: 'right', // free rearrangements stay (SHOWCASE.LOOK.1: the headline bio is Pro and falls back)
  },
  'downgraded Cartel = today\'s page with Cartel colours and its free choices',
);
ok('a downgraded Cartel page keeps its colours and free choices; the theme and every Pro choice fall back');

// NAME.MOVE.1 — the movable name as a Free owner's visitors get it: right →
// center, photo → page, large / poster → normal, any nameY → '0'. The saved
// record is not changed.
for (const scale of ['large', 'poster']) {
  for (const y of ['1', '50', '70', '100']) {
    const moved = deepFreeze({
      ...structuredClone(DEFAULT_THEME),
      look: { v: 1, options: { nameAlign: 'right', namePlacement: 'photo', nameScale: scale, nameY: y, showHandle: 'off' } },
    });
    const movedJson = JSON.stringify(moved);
    const asPro = resolveLook(moved, 'page1', 'pro');
    assert.deepEqual([asPro.nameAlign, asPro.namePlacement, asPro.nameScale, asPro.nameY], ['right', 'photo', scale, y], `Pro keeps ${scale} at ${y}`);
    const asSaved = resolveLook(moved, 'page1');
    assert.deepEqual([asSaved.nameAlign, asSaved.namePlacement, asSaved.nameScale, asSaved.nameY], ['right', 'photo', scale, y], 'the owner canvas reads what is saved');
    for (const plan of ['free', null, 'enterprise']) {
      const asFree = resolveLook(moved, 'page1', plan);
      assert.deepEqual({ ...asFree }, { ...todayLook, theme: null, palette: null, showHandle: 'off' },
        `${String(plan)}: ${scale} at ${y}, right = today's page (the free handle switch stays)`);
    }
    assert.equal(JSON.stringify(moved), movedJson, 'the saved record is unchanged');
  }
}
ok('a moved name resolves to the default page on Free (right → center, photo → page, large / poster → normal, nameY → 0); the record is untouched');

// ── 5. Page style: unbuilt styles fall back exactly as today ────────────────
// Today's rule, copied from resolveEffectivePageStyle before TP.F0.
// SHEET.LOOK.1: 'sheet' is built. A page's OWN style 'sheet' is a Sheet where
// the plan has premium themes (and with no plan: what is saved), and Full
// Screen where it has not. A profile-level 'sheet' is still not a style.
const todayPageStyle = (json, id, plan) => {
  const own = json?.pages?.[id]?.style;
  if (own === 'sheet') return plan === undefined || can(plan, 'premiumThemes') ? 'sheet' : 'full_bleed';
  // STOREFRONT.LOOK.1: a page's OWN style 'band' is a Color band where the plan has
  // premium themes (and with no plan), and a hero page where it has not.
  if (own === 'band') return plan === undefined || can(plan, 'premiumThemes') ? 'band' : 'hero';
  if (own === 'full_bleed' || own === 'hero') return own;
  return json?.pageStyle === 'full_bleed' ? 'full_bleed' : 'hero';
};
for (const profile of [undefined, 'hero', 'full_bleed', 'sheet', 'band', 'bogus']) {
  for (const own of [undefined, 'hero', 'full_bleed', 'sheet', 'band', 'bogus', 7]) {
    for (const id of ['page1', 'page2']) {
      const json = { ...DEFAULT_THEME, ...(profile ? { pageStyle: profile } : {}), pages: { [id]: own === undefined ? {} : { style: own } } };
      for (const plan of [undefined, ...PLANS]) {
        assert.equal(resolveLook(json, id, plan).pageStyle, todayPageStyle(json, id, plan),
          `pageStyle profile=${profile} own=${own} ${id} plan=${String(plan)}`);
      }
    }
  }
}
assert.equal(resolveLook({ pages: { page1: { style: 'hero' }, page2: { style: 'full_bleed' } } }, 'page2').pageStyle, 'full_bleed', 'activePageId picks the page');
for (const plan of PLANS) {
  const sheet = { ...DEFAULT_THEME, pageStyle: 'hero', pages: { page1: { style: 'sheet' } } };
  assert.equal(resolveLook(sheet, 'page1', plan).pageStyle, can(plan, 'premiumThemes') ? 'sheet' : 'full_bleed', `a Sheet page on ${String(plan)}`);
  assert.equal(resolveLook(sheet, 'page2', plan).pageStyle, 'hero', 'the other page keeps the profile style');
  // The panel's edge is read whatever the plan: it is not a Pro choice.
  for (const edge of ['straight', 'round', 'fade']) {
    const json = { ...sheet, look: { v: 1, options: { sheetEdge: edge } } };
    assert.equal(resolveLook(json, 'page1', plan).sheetEdge, edge, `sheetEdge ${edge} on ${String(plan)}`);
  }
  assert.equal(resolveLook({ ...sheet, look: { v: 1, options: { sheetEdge: 'wavy' } } }, 'page1', plan).sheetEdge, 'straight', 'an unknown edge is straight');
}
assert.equal(resolveLook({ pages: { page1: { style: 'sheet' } } }, 'page1').sheetEdge, 'straight', 'no record: straight');
assert.deepEqual(writeLookOptions({}, { sheetEdge: 'straight' }), {}, "today's edge is never stored");
assert.deepEqual(writeLookOptions({}, { sheetEdge: 'round' }), { look: { v: 1, options: { sheetEdge: 'round' } } });
assert.deepEqual(writeLookOptions({ look: { v: 1, theme: 'hoja', options: { sheetEdge: 'fade', nameAlign: 'left' } } }, { sheetEdge: 'straight' }),
  { look: { v: 1, theme: 'hoja', options: { nameAlign: 'left' } } }, 'back to straight removes the key and keeps the theme');
ok('page style = today\'s resolution on every plan; a Sheet page is a Sheet with premium themes and Full Screen without; a Color band page is a band with premium themes and a hero page without; a profile-level band is not a style; the panel edge is free and straight by default');

// ── 6. The saved record is never changed ────────────────────────────────────
const frozen = deepFreeze(structuredClone(cartel));
const before = JSON.stringify(frozen);
for (const plan of [undefined, ...PLANS]) {
  for (const id of ['page1', 'page2']) resolveLook(frozen, id, plan); // a write into a frozen object throws in strict mode
}
for (const key of KEYS) {
  const saved = deepFreeze({ v: Object.keys(EXPECTED[key].pro)[0] ?? EXPECTED[key].today });
  for (const plan of PLANS) resolveLookOption(key, saved.v, plan);
}
assert.equal(JSON.stringify(frozen), before, 'theme_json byte-identical after every resolve');
const fresh = structuredClone(cartel);
resolveLook(fresh, 'page1', 'free');
assert.deepEqual(fresh, cartel, 'an unfrozen record is not rewritten either');
assert.notEqual(resolveLook(cartel, 'page1'), resolveLook(cartel, 'page1'), 'each call returns a new object');
ok('resolveLook never mutates or rewrites what is saved (frozen and unfrozen input, every plan)');

// ── 7. Theme and palette ────────────────────────────────────────────────────
// POSTER.LOOK.1: a theme draws things (the Poster theme's lettering), so it is
// gated like a Pro option: saved for the owner canvas, kept on a plan with
// premiumThemes, none on Free / null / an unknown plan.
for (const theme of LOOK_THEMES) {
  assert.equal(resolveLook({ look: { v: 1, theme } }, 'page1').theme, theme, `${theme} as saved (owner canvas)`);
  for (const plan of PLANS) {
    const want = ENTITLEMENTS[plan] && ENTITLEMENTS[plan].premiumThemes ? theme : null;
    assert.equal(resolveLook({ look: { v: 1, theme } }, 'page1', plan).theme, want, `${theme} on ${String(plan)}`);
  }
}
for (const bad of ['Cartel', 'linktree', '', 3, null]) {
  assert.equal(resolveLook({ look: { v: 1, theme: bad } }, 'page1').theme, null, `theme ${JSON.stringify(bad)} → null`);
}
assert.equal(resolveLook({ look: { v: 1, palette: '   ' } }, 'page1').palette, null);
assert.equal(resolveLook({ look: { v: 1, palette: 4 } }, 'page1').palette, null);
assert.equal(resolveLook({ look: { v: 1, palette: 'amarillo' } }, 'page1', 'free').palette, 'amarillo', 'colours are free');
ok('a theme name is kept for the owner and on Pro plans, none on Free; palettes pass through on every plan; unknown ones resolve to null');

// ── 7b. POSTER.LOOK.1 — the two colours of a two-colour page ────────────────
{
  const page = (background, text_color) => ({ background, typography: { text_color } });
  const solid = (solid_color) => ({ type: 'solid', solid_color, gradient_css: '' });
  assert.deepEqual(twoToneColors(page(solid('#FFD60A'), '#0A0A0A')), { tint: '#ffd60a', ink: '#0a0a0a' }, 'a yellow page with black text');
  assert.deepEqual(twoToneColors(page(solid('#0A0A0A'), '#FFD60A')), { tint: '#ffd60a', ink: '#0a0a0a' }, 'the same two colours the other way round');
  assert.deepEqual(twoToneColors(page(solid('#FF4B33'), '#0A0A0A')), { tint: '#ff4b33', ink: '#0a0a0a' });
  assert.deepEqual(twoToneColors(page(solid('#3DDC84'), '#000')), { tint: '#3ddc84', ink: '#000000' }, 'a three-digit colour is spelt out');
  assert.deepEqual(twoToneColors(page({ type: 'gradient', solid_color: '#000000', gradient_css: 'linear-gradient(135deg, #1a2a6c 0%, #b21f1f 100%)' }, '#ffffff')),
    { tint: '#ffffff', ink: '#1a2a6c' }, 'a gradient counts as its first colour');
  assert.deepEqual(twoToneColors(page({ type: 'solid', solid_color: '#fafafa', gradient_css: 'linear-gradient(#000, #111)' }, '#111111')),
    { tint: '#fafafa', ink: '#111111' }, 'a solid page ignores a left-over gradient');
  assert.deepEqual(twoToneColors(DEFAULT_THEME), twoToneColors(page(DEFAULT_THEME.background, DEFAULT_THEME.typography.text_color)));
  for (const empty of [undefined, null, {}, { background: null, typography: null }, page(solid('not a colour'), 'nor this')]) {
    assert.deepEqual(twoToneColors(empty), { tint: '#ffffff', ink: '#0e0c09' }, 'no colours = the default dark page');
  }
  const frozenTheme = deepFreeze(page(solid('#FFD60A'), '#0A0A0A'));
  twoToneColors(frozenTheme);
  ok('twoToneColors: tint = the lighter of the page and text colours, ink the darker; a gradient is its first colour');
}

// ── 8. Owner lock == visitor gate, every tier (null = refused) ──────────────
for (const plan of PLANS) {
  for (const key of KEYS) {
    const values = [...EXPECTED[key].free, ...Object.keys(EXPECTED[key].pro), 'bogus', undefined, null, 3];
    for (const v of values) {
      const gatedAway = v !== undefined && v !== null && typeof v === 'string'
        && resolveLookOption(key, v) === v && resolveLookOption(key, v, plan) !== v;
      assert.equal(isLookOptionLocked(plan, key, v), gatedAway, `${String(plan)} ${key}=${String(v)}`);
    }
  }
}
assert.equal(isLookOptionLocked(null, 'nameScale', 'poster'), true, 'unreadable plan refuses');
assert.equal(isLookOptionLocked(undefined, 'nameScale', 'poster'), true, 'no plan refuses (usePlanLock waits for the load)');
assert.equal(isLookOptionLocked('pro', 'nameScale', 'poster'), false);
assert.equal(isLookOptionLocked('free', 'nameScale', 'normal'), false, 'a free value never locks');
ok('isLookOptionLocked locks exactly what a visitor is served the free value of, on every tier');

// ── 9. The writer (TP.F4): writeLookOptions ─────────────────────────────────
// Rules written from the TP.F4 brief, section 3.
{
  const LOOK_HOME_KEYS = KEYS.filter((k) => LOOK_OPTIONS[k].home.at === 'look');
  const base = deepFreeze({
    ...structuredClone(DEFAULT_THEME),
    headerConfig: { nameSize: 31 },
    pages: { page1: { style: 'hero' } },
    pageStyle: 'hero',
    typography: { ...DEFAULT_THEME.typography, font: 'playfair' },
  });
  const baseJson = JSON.stringify(base);

  // a. Returns a NEW theme_json and never mutates (frozen input: a write throws).
  const w1 = writeLookOptions(base, { nameAlign: 'left' });
  assert.notEqual(w1, base, 'a new object');
  assert.equal(JSON.stringify(base), baseJson, 'input untouched');
  assert.deepEqual(w1.look, { v: 1, options: { nameAlign: 'left' } }, 'record shape { v: 1, options }');
  // Every other key is carried over untouched.
  const { look: _l1, ...w1Rest } = w1;
  assert.deepEqual(w1Rest, base, 'every other theme_json key carried over');
  ok('writeLookOptions returns a new theme_json, never mutates, carries every other key over');

  // b. Only look-home keys, only allowed values; the rest of the patch is ignored.
  const junk = writeLookOptions(base, {
    pageStyle: 'full_bleed',            // home pageStyle
    nameFont: 'playfair',               // home typography
    linkCard: 'grouped',                // home block
    itemCard: 'featured',               // home item
    nameAlign: 'justify',               // not a choice
    nameY: '101',                       // outside 0-100
    showHandle: false,                  // wrong type
    iconsAlign: 7,                      // wrong type
    notAnOption: 'x',
    toString: 'left', constructor: 'left', __proto__: 'left',
    handlePosition: 'beside',           // the one valid entry
  });
  assert.deepEqual(junk.look, { v: 1, options: { handlePosition: 'beside' } }, 'only the valid look-home entry lands');
  assert.equal(junk.pageStyle, 'hero', 'a pageStyle in the patch does not touch the profile page style');
  assert.deepEqual(junk.pages, base.pages, 'nor pages.<id>.style');
  assert.equal(junk.typography.display_font, undefined, 'nor typography');
  for (const key of KEYS.filter((k) => LOOK_OPTIONS[k].home.at !== 'look')) {
    const v = [...EXPECTED[key].free, ...Object.keys(EXPECTED[key].pro)].find((x) => x !== EXPECTED[key].today) ?? 'x';
    assert.equal(writeLookOptions(base, { [key]: v }).look, undefined, `${key} (home ${LOOK_OPTIONS[key].home.at}) is never written to look`);
  }
  for (const key of LOOK_HOME_KEYS) {
    for (const v of [...EXPECTED[key].free, ...Object.keys(EXPECTED[key].pro)]) {
      const out = writeLookOptions(base, { [key]: v });
      if (v === EXPECTED[key].today) assert.equal(out.look, undefined, `${key}=${v} (today) stores nothing`);
      else assert.deepEqual(out.look, { v: 1, options: { [key]: v } }, `${key}=${v} stored`);
    }
    assert.equal(writeLookOptions(base, { [key]: 'bogus value!' }).look?.options?.[key],
      key === 'dockedLink' || key === 'roleText' ? 'bogus value!' : undefined, `${key}: an unlisted value is ignored (a link id takes any short string, a short line any words)`);
  }
  // The open choices: dockedLink (any link id) and nameY (the integers 1-100).
  assert.deepEqual(LOOK_HOME_KEYS.filter((k) => typeof LOOK_OPTIONS[k].accepts === 'function').sort(), ['dockedLink', 'nameY', 'roleText'], 'the open look-home choices');
  // POSTER.LOOK.1 — roleText: words are stored, '' (today) and anything unreadable are not.
  assert.deepEqual(writeLookOptions(base, { roleText: 'Your City' }).look, { v: 1, options: { roleText: 'Your City' } }, 'a short line is stored');
  assert.equal('look' in writeLookOptions(base, { roleText: '' }), false, 'no short line: nothing stored');
  assert.equal('look' in writeLookOptions(base, { roleText: '   ' }), false, 'spaces only: nothing stored');
  assert.equal('look' in writeLookOptions(base, { roleText: 'x'.repeat(41) }), false, 'over forty characters: nothing stored');
  assert.deepEqual(writeLookOptions(writeLookOptions(base, { roleLine: 'beside', roleText: 'Your City' }), { roleText: '' }).look, { v: 1, options: { roleLine: 'beside' } }, 'emptied: the key is removed, the rest stays');
  assert.deepEqual(writeLookOptions(base, { nameY: '70' }).look, { v: 1, options: { nameY: '70' } }, 'nameY 70 is stored');
  assert.equal('look' in writeLookOptions(base, { nameY: '0' }), false, 'nameY 0 is today: nothing stored');
  for (const bad of ['101', '-1', '1.5', 7, '07', '']) {
    assert.equal('look' in writeLookOptions(base, { nameY: bad }), false, `nameY ${JSON.stringify(bad)} is never written`);
  }
  const movedRecord = writeLookOptions(base, { namePlacement: 'photo', nameY: '70', nameScale: 'poster', nameAlign: 'right' });
  assert.deepEqual(movedRecord.look, { v: 1, options: { namePlacement: 'photo', nameY: '70', nameScale: 'poster', nameAlign: 'right' } }, 'a moved name is stored');
  assert.equal('look' in writeLookOptions(movedRecord, { namePlacement: 'page', nameY: '0', nameScale: 'normal', nameAlign: 'center' }), false,
    'Default puts every key back to today: the look key is removed');
  ok('only keys whose home is look, and only values the table allows, are written');

  // c. A value equal to today deletes the key; options empty + no theme/palette → no look key.
  const two = writeLookOptions(base, { nameAlign: 'left', iconsAlign: 'right' });
  const back = writeLookOptions(deepFreeze(structuredClone(two)), { nameAlign: 'center' });
  assert.deepEqual(back.look, { v: 1, options: { iconsAlign: 'right' } }, 'today deletes just that key');
  const none = writeLookOptions(back, { iconsAlign: 'center' });
  assert.equal('look' in none, false, 'empty options and no theme/palette: the look key is removed');
  assert.equal(JSON.stringify(none), baseJson, 'back to the bytes we started from');
  assert.equal('look' in writeLookOptions(base, { showHandle: 'on', handlePosition: 'under', namePlacement: 'page' }), false,
    'writing only today\'s values onto a page with no look stores nothing');
  assert.equal('look' in writeLookOptions(base, {}), false, 'an empty patch adds nothing');
  assert.equal('look' in writeLookOptions(base, null), false, 'a null patch adds nothing');
  ok('a value equal to today deletes its key; an emptied record with no theme or palette removes `look`');

  // d. An existing theme and palette are kept, with the record's other options.
  const withTheme = deepFreeze({ ...base, look: { v: 1, theme: 'cartel', palette: 'amarillo', options: { iconsAlign: 'left' } } });
  assert.deepEqual(writeLookOptions(withTheme, { nameAlign: 'left' }).look,
    { v: 1, theme: 'cartel', palette: 'amarillo', options: { iconsAlign: 'left', nameAlign: 'left' } }, 'theme, palette and other options kept');
  assert.deepEqual(writeLookOptions(withTheme, { iconsAlign: 'center' }).look,
    { v: 1, theme: 'cartel', palette: 'amarillo', options: {} }, 'emptied options keep a record that has a theme');
  assert.deepEqual(writeLookOptions({ look: { v: 1, palette: 'rosa' } }, { showHandle: 'off' }).look,
    { v: 1, palette: 'rosa', options: { showHandle: 'off' } }, 'palette alone is kept; a missing options object starts empty');
  ok('an existing theme and palette are kept');

  // e. A record with another v is replaced.
  for (const prior of [{ v: 2, theme: 'cartel', options: { nameAlign: 'left' } }, { theme: 'pase' }, { v: '1', options: { iconsAlign: 'left' } }, 'cartel', null, []]) {
    assert.deepEqual(writeLookOptions({ ...base, look: prior }, { showHandle: 'off' }).look, { v: 1, options: { showHandle: 'off' } },
      `prior ${JSON.stringify(prior)} replaced`);
    assert.equal('look' in writeLookOptions({ ...base, look: prior }, { showHandle: 'on' }), false, `prior ${JSON.stringify(prior)} replaced by nothing`);
  }
  ok('a record with another v (or none) is replaced');

  // f. resolveLook(writeLookOptions(x, p)) returns p's values; the input is not mutated.
  const patches = [
    { namePlacement: 'below', nameAlign: 'left', showHandle: 'off', handlePosition: 'beside', iconsAlign: 'right' },
    { namePlacement: 'page', nameAlign: 'center', showHandle: 'on', handlePosition: 'under', iconsAlign: 'center' },
    { nameAlign: 'left', iconsAlign: 'left' },
    { handlePosition: 'beside' },
  ];
  for (const x of [base, withTheme, deepFreeze({ look: { v: 1, options: { nameAlign: 'left', showHandle: 'off' } } }), undefined, null]) {
    const before = JSON.stringify(x);
    for (const p of patches) {
      const written = writeLookOptions(x, p);
      const look = resolveLook(written, 'page1');
      for (const [k, v] of Object.entries(p)) assert.equal(look[k], v, `${k}=${v} reads back`);
      for (const plan of [...PLANS]) {
        const gated = resolveLook(written, 'page1', plan);
        for (const [k, v] of Object.entries(p)) assert.equal(gated[k], v, `${k}=${v} reads back on ${String(plan)} (free choices)`);
      }
      assert.equal(JSON.stringify(x), before, 'input not mutated');
    }
  }
  ok('resolveLook(writeLookOptions(x, p)) returns p\'s values on every plan; the input is never mutated');

  // g. The draft path: resolveLookWithDraft = resolveLook over writeLookOptions.
  const saved = writeLookOptions(base, { nameAlign: 'left', iconsAlign: 'right' });
  assert.deepEqual(resolveLookWithDraft(saved, null, 'page1'), resolveLook(saved, 'page1'), 'no draft = what is saved');
  assert.deepEqual(resolveLookWithDraft(saved, { displayName: 'x' }, 'page1'), resolveLook(saved, 'page1'), 'a draft with no look = what is saved');
  assert.deepEqual(resolveLookWithDraft(saved, { look: { nameAlign: 'center', showHandle: 'off' } }, 'page1', 'free'),
    resolveLook(writeLookOptions(saved, { nameAlign: 'center', showHandle: 'off' }), 'page1', 'free'), 'a draft resolves over the written record');
  assert.equal(resolveLookWithDraft(saved, { look: { nameAlign: 'center' } }, 'page1').iconsAlign, 'right', 'saved options the draft does not name stay');
  // FONTS.MENU.1: the name's font lives on typography; its draft goes over the
  // saved display_font, on the same plan gate, and mutates nothing.
  const fonted = deepFreeze({ ...saved, typography: { font: 'lora', display_font: 'bebas' } });
  assert.equal(resolveLookWithDraft(fonted, null, 'page1').nameFont, 'bebas', 'no draft = the saved name font');
  assert.equal(resolveLookWithDraft(fonted, { nameFont: 'anton' }, 'page1').nameFont, 'anton', 'the draft wins');
  assert.equal(resolveLookWithDraft(fonted, { nameFont: 'playfair' }, 'page1').nameFont, 'playfair', 'back to the default wins too');
  assert.equal(resolveLookWithDraft(fonted, { nameFont: 'custom:Brand Sans' }, 'page1', 'pro').nameFont, 'custom:Brand Sans', 'an uploaded font');
  assert.equal(resolveLookWithDraft(fonted, { nameFont: 'anton' }, 'page1', 'free').nameFont, 'playfair', 'gated on Free');
  assert.equal(resolveLookWithDraft(null, { nameFont: 'anton' }, 'page1').nameFont, 'anton', 'no theme_json at all');
  assert.equal(resolveLookWithDraft(fonted, { look: { nameAlign: 'left' }, nameFont: 'anton' }, 'page1').nameAlign, 'left', 'beside a look draft');
  ok('resolveLookWithDraft resolves a draft and a saved value through one path');
}

// ── TICKET.LOOK.1: a theme's example, kept as the record's palette ──────────
{
  const saved = { a: 1, look: { v: 1, theme: 'hoja', palette: 'old', options: { sheetEdge: 'round', roleText: 'Mexico City' } } };
  const frozen = JSON.stringify(saved);
  const ticket = writeLookTheme(saved, 'pase', { iconsStyle: 'outlined', iconsAlign: 'left', roleText: 'Mexico City' }, 'coach');
  assert.deepEqual(ticket, { a: 1, look: { v: 1, theme: 'pase', palette: 'coach', options: { iconsStyle: 'outlined', iconsAlign: 'left', roleText: 'Mexico City' } } });
  assert.deepEqual(Object.keys(ticket.look), ['v', 'theme', 'palette', 'options'], 'the record reads theme, palette, options');
  // Read back: the palette on every plan, the theme and the Pro options only with premium themes.
  const pro = resolveLook(ticket, 'page1', 'pro');
  assert.deepEqual([pro.theme, pro.palette, pro.iconsStyle, pro.iconsAlign], ['pase', 'coach', 'outlined', 'left']);
  const free = resolveLook(ticket, 'page1', 'free');
  assert.deepEqual([free.theme, free.palette, free.iconsStyle, free.iconsAlign], [null, 'coach', 'plain', 'left']);
  // No palette given: none is written, and the one that was there is gone with the old record.
  assert.deepEqual(writeLookTheme(saved, 'cartel', { lettering: 'caps' }).look, { v: 1, theme: 'cartel', options: { lettering: 'caps' } });
  assert.deepEqual(writeLookTheme(saved, 'pase', null, '  shop  ').look, { v: 1, theme: 'pase', palette: 'shop', options: {} }, 'a palette is trimmed');
  for (const none of [null, undefined, '', ' ']) assert.ok(!('palette' in writeLookTheme(saved, 'pase', null, none).look));
  assert.equal(JSON.stringify(saved), frozen, 'what is saved is not mutated');
  // The two looks this theme brings are Pro choices of options that draw on any page style.
  for (const [key, value, today] of [['iconsStyle', 'outlined', 'plain'], ['eventsDisplay', 'stub', 'cards']]) {
    assert.equal(isLookProValue(key, value), true);
    assert.equal(resolveLookOption(key, value, 'pro'), value);
    assert.equal(resolveLookOption(key, value, 'free'), today);
    assert.equal(isLookOptionLocked('free', key, value), true);
    assert.equal(isLookOptionLocked('pro', key, value), false);
  }
  ok("writeLookTheme keeps a theme's example as the palette; outlined icons and ticket stubs are Pro choices");
}

// CREDITS.LOOK.1 — the Credits theme ('creditos') is a look record like the
// others: its three options are Pro choices of options that already existed, so
// a Free owner's visitors get today's page and the saved record is left alone.
{
  const saved = { a: 1 };
  const credits = writeLookTheme(saved, 'creditos', { lettering: 'wide', roleLine: 'above', mediaFrame: 'wide', roleText: 'Actor · Producer' }, 'actor');
  assert.deepEqual(credits, { a: 1, look: { v: 1, theme: 'creditos', palette: 'actor', options: { lettering: 'wide', roleLine: 'above', mediaFrame: 'wide', roleText: 'Actor · Producer' } } });
  const pro = resolveLook(credits, 'page1', 'pro');
  assert.deepEqual([pro.theme, pro.palette, pro.lettering, pro.roleLine, pro.roleText, pro.mediaFrame], ['creditos', 'actor', 'wide', 'above', 'Actor · Producer', 'wide']);
  const free = resolveLook(credits, 'page1', 'free');
  assert.deepEqual([free.theme, free.lettering, free.roleLine, free.mediaFrame], [null, 'normal', 'off', 'standard']);
  assert.equal(isLookThemeWithheld(credits, 'free'), true);
  assert.equal(isLookThemeWithheld(credits, 'pro'), false);
  for (const [key, value, today] of [['lettering', 'wide', 'normal'], ['roleLine', 'above', 'off'], ['mediaFrame', 'wide', 'standard']]) {
    assert.equal(isLookProValue(key, value), true);
    assert.equal(resolveLookOption(key, value, 'free'), today);
    assert.equal(isLookOptionLocked('free', key, value), true);
    assert.equal(isLookOptionLocked('pro', key, value), false);
  }
  // The free Style (clearLookTheme) drops the theme and keeps the options and the palette; the free Layout (clearLook) drops the record.
  assert.deepEqual(clearLookTheme(credits).look, { v: 1, palette: 'actor', options: { lettering: 'wide', roleLine: 'above', mediaFrame: 'wide', roleText: 'Actor · Producer' } });
  assert.ok(!('look' in clearLook(credits)));
  ok('Credits: a look record with three Pro options; Free resolves to today; clearing the theme keeps the options and the palette, clearing the look drops them');
}

console.log('\nAll ' + passed + ' checks passed.');
