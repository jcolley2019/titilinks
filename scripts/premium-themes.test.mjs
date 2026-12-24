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
} from '../src/lib/premium-themes';
import { clearLook, clearLookTheme, resolveLook, writeLookTheme } from '../src/lib/page-look';

let passed = 0;
const ok = (m) => { passed++; console.log('ok - ' + m); };
const clone = (v) => JSON.parse(JSON.stringify(v));

// ── The registry ────────────────────────────────────────────────────────────
const POSTER = premiumThemeById('cartel');
assert.ok(POSTER, "the theme 'cartel' is in the registry");
assert.equal(PREMIUM_THEMES.length, 1);
assert.equal(POSTER.name, 'Poster');
assert.equal(premiumThemeById('hoja'), undefined);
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
ok('registry: one theme (cartel, "Poster"), four examples, each a colour pair; an unknown example is the first');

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

// ── The look writers (src/lib/page-look.ts) ─────────────────────────────────
{
  const src = { a: 1, look: { v: 1, theme: 'hoja', palette: 'x', options: { nameY: '10' } } };
  const before = clone(src);
  assert.deepEqual(writeLookTheme(src, 'cartel', { lettering: 'caps', nameAlign: 'center', bogus: 'x', lettering2: 'y' }),
    { a: 1, look: { v: 1, theme: 'cartel', options: { lettering: 'caps' } } });
  assert.deepEqual(writeLookTheme(null, 'cartel', null), { look: { v: 1, theme: 'cartel', options: {} } });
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
