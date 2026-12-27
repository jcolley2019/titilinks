// SHOWCASE.LOOK.1 — unit checks for src/lib/showcase.ts: the mosaic's shapes,
// the product layout, the email block's two optional lines, and the docked
// link. Runner: tsx, wired into `npm run guard`. No DB, no React, no network.
//   npx tsx scripts/showcase.test.mjs
//
// The expected values are written out from the brief, not read from the module.

import assert from 'node:assert/strict';
import {
  DOCK,
  MOSAIC,
  clearDockedLink,
  dockNote,
  dockedLinkId,
  emailWords,
  findDockedLink,
  firstWhatsAppLinkId,
  isWhatsAppUrl,
  mosaicAspect,
  mosaicShapes,
  productLayoutOf,
  withoutDockedLink,
  writeProductLayout,
} from '../src/lib/showcase';
import { gateBlockStyles, gateBlocksForVisitor } from '../src/lib/plan-gate';

let passed = 0;
const ok = (m) => { passed++; console.log('ok - ' + m); };
const clone = (v) => JSON.parse(JSON.stringify(v));

// ── The mosaic ──────────────────────────────────────────────────────────────
assert.deepEqual(mosaicShapes(0), []);
assert.deepEqual(mosaicShapes(1), ['wide']);
assert.deepEqual(mosaicShapes(2), ['wide', 'wide'], 'a last one alone is wide');
assert.deepEqual(mosaicShapes(3), ['wide', 'half', 'half']);
assert.deepEqual(mosaicShapes(4), ['wide', 'half', 'half', 'wide']);
assert.deepEqual(mosaicShapes(6), ['wide', 'half', 'half', 'half', 'half', 'wide']);
assert.deepEqual(mosaicShapes(7), ['wide', 'half', 'half', 'half', 'half', 'half', 'half']);
assert.deepEqual(mosaicShapes(-3), []);
for (let n = 1; n <= 12; n++) {
  const shapes = mosaicShapes(n);
  assert.equal(shapes.length, n);
  assert.equal(shapes[0], 'wide', `${n}: the first product is wide`);
  // Half tiles always come two by two.
  let run = 0;
  for (const shape of [...shapes, 'wide']) {
    if (shape === 'half') run += 1;
    else { assert.equal(run % 2, 0, `${n}: half tiles are in pairs`); run = 0; }
  }
}
ok('mosaic shapes: the first is wide, the rest in pairs, a last one alone is wide');

// On a 390 page: 12 px at the sides, 6 px gaps, a wide tile 184 tall, a pair tile 196 tall.
assert.deepEqual([MOSAIC.side, MOSAIC.gap, MOSAIC.radius], [12, 6, 6]);
assert.equal(MOSAIC.wide.width, 390 - 2 * 12);
assert.equal(MOSAIC.wide.height, 184);
assert.equal(MOSAIC.half.width, (390 - 2 * 12 - 6) / 2);
assert.equal(MOSAIC.half.height, 196);
assert.equal(mosaicAspect('wide'), 366 / 184);
assert.equal(mosaicAspect('half'), 180 / 196);
ok('mosaic measures: the 390 page of the drawing, kept as aspect ratios');

// ── The product layout ──────────────────────────────────────────────────────
for (const title of [null, undefined, '', 'Products', '{bad', '[]', '{}', '{"layout":"stacked"}', '{"layout":"split"}', '{"layout":7}']) {
  assert.equal(productLayoutOf(title), 'grid', `${String(title)}: Grid`);
}
for (const layout of ['full', 'filmstrip', 'grid', 'mosaic']) {
  assert.equal(productLayoutOf(JSON.stringify({ layout })), layout);
  assert.equal(productLayoutOf(JSON.stringify({ layout }), 'pro'), layout);
  assert.equal(productLayoutOf(JSON.stringify({ layout }), 'business'), layout);
  for (const plan of ['free', null, 'gold']) {
    assert.equal(productLayoutOf(JSON.stringify({ layout }), plan), layout === 'mosaic' ? 'grid' : layout, `${layout} on ${String(plan)}`);
  }
}
ok('product layout: absent and legacy values are Grid; the mosaic is Grid without premium themes');

assert.equal(writeProductLayout(null, 'mosaic'), '{"layout":"mosaic"}');
assert.equal(writeProductLayout('Products', 'mosaic'), '{"layout":"mosaic"}', 'a plain title is an empty config');
const settings = JSON.stringify({ layout: 'filmstrip', autoScroll: false, speed: 'fast', showPrice: false, showBuy: true });
assert.deepEqual(JSON.parse(writeProductLayout(settings, 'mosaic')), { layout: 'mosaic', autoScroll: false, speed: 'fast', showPrice: false, showBuy: true });
assert.equal(writeProductLayout(settings, 'filmstrip'), settings, 'nothing to change: the same string');
ok('writeProductLayout keeps every other setting');

// The plan gate: a mosaic is drawn as a grid for a Free owner's visitors and on their canvas; nothing saved changes.
{
  const blocks = [
    { id: 'p', type: 'product_cards', title: JSON.stringify({ layout: 'mosaic', showBuy: false }), items: [{ id: 'i' }] },
    { id: 'q', type: 'product_cards', title: JSON.stringify({ layout: 'filmstrip' }), items: [] },
    { id: 'r', type: 'product_cards', title: null, items: [] },
  ];
  const before = clone(blocks);
  for (const gate of [gateBlocksForVisitor, (plan, list) => gateBlockStyles(plan, list)]) {
    const free = gate('free', blocks);
    assert.deepEqual(JSON.parse(free[0].title), { showBuy: false });
    assert.equal(productLayoutOf(free[0].title), 'grid');
    assert.deepEqual(free[0].items, blocks[0].items);
    assert.deepEqual(free[1], blocks[1]);
    assert.deepEqual(free[2], blocks[2]);
    assert.equal(gate('pro', blocks), blocks, 'Pro: the same array');
  }
  assert.equal(gateBlockStyles(undefined, blocks), blocks, 'the plan still loading gates nothing');
  assert.deepEqual(blocks, before, 'the blocks are not mutated');
  ok('plan gate: a mosaic is a grid without premium themes; other layouts and what is saved are untouched');
}

// ── The email block's two optional lines ────────────────────────────────────
assert.deepEqual(emailWords(null), { smallLabel: '', shortLine: '' });
assert.deepEqual(emailWords('not json'), { smallLabel: '', shortLine: '' });
assert.deepEqual(emailWords(JSON.stringify({ title: 'Stay up to date' })), { smallLabel: '', shortLine: '' });
assert.deepEqual(emailWords(JSON.stringify({ small_label: '  Newsletter ', short_line: ' A short line about it. ' })), { smallLabel: 'Newsletter', shortLine: 'A short line about it.' });
assert.deepEqual(emailWords({ small_label: 7, short_line: ['x'] }), { smallLabel: '', shortLine: '' });
assert.equal(emailWords({ small_label: 'x'.repeat(90) }).smallLabel.length, 40);
assert.equal(emailWords({ short_line: 'y'.repeat(300) }).shortLine.length, 120);
ok('email words: trimmed, capped, and empty when absent or not text');

// ── The docked link ─────────────────────────────────────────────────────────
assert.deepEqual([DOCK.height, DOCK.bottom, DOCK.side, DOCK.room], [58, 16, 12, 82]);
const theme = (dockedLink) => ({ look: { v: 1, options: dockedLink ? { dockedLink } : {} } });
assert.equal(dockedLinkId(theme('l2'), 'page1'), 'l2', 'no plan: what is saved');
assert.equal(dockedLinkId(theme('l2'), 'page1', 'pro'), 'l2');
assert.equal(dockedLinkId(theme('l2'), 'page1', 'business'), 'l2');
for (const plan of ['free', null, 'gold']) assert.equal(dockedLinkId(theme('l2'), 'page1', plan), null, `${String(plan)}: no bar`);
assert.equal(dockedLinkId(theme(null), 'page1', 'pro'), null);
assert.equal(dockedLinkId({}, 'page1', 'pro'), null);
assert.equal(dockedLinkId(null, 'page1'), null);
ok('dockedLinkId: the saved id on Pro and Business, none on Free, a null plan or an unknown one');

const BLOCKS = [
  { id: 's', type: 'social_links', is_enabled: true, items: [{ id: 'l2', url: 'https://instagram.com/x' }] },
  { id: 'a', type: 'links', is_enabled: true, items: [
    { id: 'l1', url: 'https://example.com', label: 'One', subtitle: 'A short line', badge: 'New' },
    { id: 'l2', url: 'https://wa.me/15550100', label: 'Chat', subtitle: '', badge: 'Open' },
    { id: 'l3', url: '  ', label: 'No link yet' },
  ] },
  { id: 'b', type: 'links', is_enabled: false, items: [{ id: 'l4', url: 'https://wa.me/1' }] },
  { id: 'c', type: 'links', is_enabled: true, items: [{ id: 'l5', url: 'whatsapp://send?phone=1' }] },
];
assert.deepEqual(findDockedLink(BLOCKS, 'l2'), { block: BLOCKS[1], item: BLOCKS[1].items[1] }, 'only a links block carries the docked link');
assert.equal(findDockedLink(BLOCKS, 'l3'), null, 'a link with nowhere to go is not docked');
assert.equal(findDockedLink(BLOCKS, 'l4'), null, 'a link in a block that is off is not docked');
assert.equal(findDockedLink(BLOCKS, 'gone'), null);
assert.equal(findDockedLink(BLOCKS, null), null);
assert.equal(findDockedLink([], 'l2'), null);
ok('findDockedLink: the link by id, in a links block that is on, with a URL');

{
  const before = clone(BLOCKS);
  const out = withoutDockedLink(BLOCKS, 'l2');
  assert.deepEqual(out[1].items.map((i) => i.id), ['l1', 'l3']);
  assert.equal(out[0], BLOCKS[0], 'the icons block keeps its item of the same id');
  assert.equal(out[2], BLOCKS[2]);
  assert.equal(out[3], BLOCKS[3]);
  assert.deepEqual(withoutDockedLink(BLOCKS, 'l5')[3].items, [], 'a block it empties stays, empty');
  assert.equal(withoutDockedLink(BLOCKS, 'gone'), BLOCKS, 'nothing to remove: the same array');
  assert.equal(withoutDockedLink(BLOCKS, null), BLOCKS);
  assert.deepEqual(BLOCKS, before, 'the blocks are not mutated');
  ok('withoutDockedLink removes the link from its block only');
}

assert.equal(dockNote({ subtitle: 'Replies in 1 h', badge: 'Open' }), 'Replies in 1 h');
assert.equal(dockNote({ subtitle: '  ', badge: ' $12.00 ' }), '$12.00');
assert.equal(dockNote({ subtitle: null, badge: null }), '');
assert.equal(dockNote({}), '');
ok('dockNote: the short line, else the small label, else nothing');

for (const url of ['https://wa.me/15550100', 'wa.me/15550100', 'https://api.whatsapp.com/send?phone=1', 'https://www.whatsapp.com/channel/x', 'https://chat.whatsapp.com/abc', 'whatsapp://send?phone=1', 'HTTPS://WA.ME/1', 'https://wa.link/abc']) {
  assert.equal(isWhatsAppUrl(url), true, url);
}
for (const url of ['', null, undefined, 'https://example.com/wa.me/1', 'https://notwhatsapp.com', 'https://wa.me.evil.com/1', 'mailto:a@whatsapp.com', 'tel:+15550100', 'not a url']) {
  assert.equal(isWhatsAppUrl(url), false, String(url));
}
assert.equal(firstWhatsAppLinkId(BLOCKS), 'l2', 'the first one, in a links block that is on');
assert.equal(firstWhatsAppLinkId([BLOCKS[0], BLOCKS[2]]), null);
assert.equal(firstWhatsAppLinkId([BLOCKS[3]]), 'l5');
assert.equal(firstWhatsAppLinkId([]), null);
ok('WhatsApp: recognised by its host or scheme; the first WhatsApp link of the page');

{
  const saved = { a: 1, look: { v: 1, theme: 'vitrina', options: { dockedLink: 'l2', emailField: 'underline' } } };
  const before = clone(saved);
  assert.deepEqual(clearDockedLink(saved, 'l2'), { a: 1, look: { v: 1, theme: 'vitrina', options: { emailField: 'underline' } } });
  assert.equal(clearDockedLink(saved, 'l1'), saved, 'another link: the same object');
  assert.deepEqual(clearDockedLink({ look: { v: 1, options: { dockedLink: 'l2' } } }, 'l2'), {}, 'a record left empty is removed');
  assert.equal(clearDockedLink(null, 'l2'), null);
  const none = { a: 1 };
  assert.equal(clearDockedLink(none, 'l2'), none);
  assert.deepEqual(saved, before, 'theme_json is not mutated');
  ok('clearDockedLink: deleting the docked link clears it; deleting any other link changes nothing');
}

console.log(`\n${passed} showcase checks passed`);
