// LINK.STYLE.1 — unit checks for src/lib/link-styles.ts (the style resolver, the
// title writer, a card's details), the plan rule on it in src/lib/plan-gate.ts,
// and the featured card's colours (featuredColors in link-styles/shared.tsx).
// Runner: tsx (same as scripts/plan-gate.test.mjs); wired into `npm run guard`.
// Pure-function assertions — no DB, no React, no network.
//   npx tsx scripts/link-styles.test.mjs

import assert from 'node:assert/strict';
import {
  LINK_STYLES,
  featuredLinkOf,
  isFeaturedCard,
  linkPlays,
  longestWord,
  orderAroundFeatured,
  readLinkFields,
  resolveLinkStyle,
  rowNumberOf,
  writeFeaturedCard,
  writeLinkFields,
  writeLinkStyle,
} from '../src/lib/link-styles';
import { gateBlocksForVisitor, gateBlockStyles } from '../src/lib/plan-gate';
import { isLookProValue, LOOK_OPTIONS } from '../src/lib/page-look';
import { cardColors, featuredColors } from '../src/components/blocks/link-styles/shared';

let passed = 0;
const ok = (m) => { passed++; console.log('ok - ' + m); };
const PRO_STYLES = ['index', 'wallet', 'grouped'];
const J = JSON.stringify;

// ── 1. The resolver ─────────────────────────────────────────────────────────
assert.deepEqual([...LINK_STYLES], ['buttons', ...PRO_STYLES]);
for (const title of [null, undefined, '', 'Links', '{', '[]', '"wallet"', 'null', '{}', J({ style: { size: 'big' } })]) {
  for (const plan of [undefined, 'free', 'pro']) assert.equal(resolveLinkStyle(title, plan), 'buttons', `${title} on ${plan}`);
}
for (const display of ['buttons', 'credits', 'menu', 'Wallet', 'zzz', '', 3, null, {}, ['wallet']]) {
  assert.equal(resolveLinkStyle(J({ display }), 'pro'), 'buttons', `display ${J(display)}`);
}
ok('no style, an unknown one and the two not built yet are Cards & buttons');

for (const display of PRO_STYLES) {
  const title = J({ style: { size: 'big' }, display });
  assert.equal(resolveLinkStyle(title), display, 'without a plan: what is saved');
  assert.equal(resolveLinkStyle(title, 'pro'), display);
  assert.equal(resolveLinkStyle(title, 'business'), display);
  assert.equal(resolveLinkStyle(title, 'free'), 'buttons');
  assert.equal(resolveLinkStyle(title, null), 'buttons', 'null plan is free');
  assert.equal(isLookProValue('linkCard', display), true);
}
assert.equal(LOOK_OPTIONS.linkCard.today, 'buttons');
ok('the three styles are Pro: Free gets Cards & buttons, an unknown plan what is saved');

// ── 2. The title writer ─────────────────────────────────────────────────────
const config = { style: { size: 'small', variant: 'outline' }, heading: 'Mine', n: 0 };
for (const display of PRO_STYLES) {
  assert.deepEqual(JSON.parse(writeLinkStyle(J(config), display)), { ...config, display });
  assert.deepEqual(JSON.parse(writeLinkStyle(J({ ...config, display: 'menu' }), display)), { ...config, display });
  assert.deepEqual(JSON.parse(writeLinkStyle(J({ ...config, display }), 'buttons')), config, 'buttons removes the key');
  for (const plain of [null, undefined, '', 'Links', '[1]']) assert.deepEqual(JSON.parse(writeLinkStyle(plain, display)), { display });
}
for (const same of [null, undefined, '', 'Links', '{', J(config), '{ "style": {} }']) {
  assert.equal(writeLinkStyle(same, 'buttons'), same, 'nothing to remove: the very same title');
}
ok('writing a style changes `display` alone; Cards & buttons removes it');

// ── 3. A card's details ─────────────────────────────────────────────────────
for (const none of [null, undefined, {}, [], 'x', { fields: null }, { fields: 'x' }, { fields: [] }, { fields: [null, {}, 7, { label: ' ', value: '' }] }]) {
  assert.deepEqual(readLinkFields(none), []);
}
assert.deepEqual(readLinkFields({ fields: [{ label: ' Starts ', value: 'March 3' }, {}, { value: '$49' }, { label: 'a', value: 'b' }, { label: 'c', value: 'd' }] }),
  [{ label: 'Starts', value: 'March 3' }, { label: '', value: '$49' }, { label: 'a', value: 'b' }], 'trimmed, empty rows skipped, three at most');
const [long] = readLinkFields({ fields: [{ label: 'L'.repeat(40), value: 'V'.repeat(40) }] });
assert.deepEqual([long.label.length, long.value.length], [20, 24]);
const sj = { animation: 'pulse', hide_title: true, border_width: 2, bg_gradient: { from: '#fff' } };
assert.deepEqual(writeLinkFields(sj, [{ label: 'A', value: 'B' }, { label: '', value: ' ' }]), { ...sj, fields: [{ label: 'A', value: 'B' }] });
assert.deepEqual(writeLinkFields({ ...sj, fields: [{ label: 'A', value: 'B' }] }, []), sj);
assert.equal(writeLinkFields({ fields: [{ label: 'A', value: 'B' }] }, []), null);
assert.equal(writeLinkFields(null, []), null);
ok('details: up to three, 20 and 24 characters, empty ones dropped, every other key kept');

// ── 4. The plan ─────────────────────────────────────────────────────────────
const item = { id: 'i', url: 'https://a.b', style_json: { fields: [{ label: 'A', value: 'B' }] } };
const block = (type, title) => ({ id: type, type, title, items: [item] });
const saved = J({ ...config, display: 'wallet' });
const blocks = [block('links', saved), block('text', J({ display: 'wallet' })), block('links', 'Links')];
const frozen = J(blocks);
for (const gate of [gateBlocksForVisitor, gateBlockStyles]) {
  for (const plan of ['pro', 'business']) assert.equal(gate(plan, blocks), blocks, `${gate.name}: ${plan} gets the same array`);
  for (const plan of ['free', null]) {
    const out = gate(plan, blocks);
    assert.deepEqual(JSON.parse(out[0].title), config, `${gate.name}: only display goes`);
    assert.deepEqual(out[0].items, blocks[0].items, 'the links are untouched');
    assert.deepEqual(out[1], blocks[1], 'another block with a `display` of its own is left alone');
    assert.deepEqual(out[2], blocks[2]);
  }
}
assert.equal(gateBlockStyles(undefined, blocks), blocks, 'a plan still loading gates nothing');
const plain = [block('links', J(config)), block('text', null)];
assert.equal(gateBlockStyles('free', plain), plain, 'nothing to gate: the same array');
assert.equal(J(blocks), frozen, 'what is saved is never rewritten');
ok('without premiumThemes a links block loses `display`, for visitors and on the canvas');

// ── 5. The featured link (POSTER.PIECES.1) ──────────────────────────────────
{
  const link = (id, style_json) => ({ id, style_json });
  for (const sj of [null, undefined, 'featured', [], {}, { card: 'same' }, { card: 'wallet' }, { card: true }, { fields: [] }]) {
    assert.equal(isFeaturedCard(sj), false, `${J(sj)} is not featured`);
  }
  assert.equal(isFeaturedCard({ card: 'featured', fit: 'contain' }), true);

  const a = link('a', null), b = link('b', { card: 'featured' }), c = link('c', { card: 'featured', x: 1 }), d = link('d', { fields: [] });
  assert.equal(featuredLinkOf([a, b, c, d]), b, 'several carry it: the first in order wins');
  assert.equal(featuredLinkOf([a, c, b]), c);
  assert.equal(featuredLinkOf([a, d]), null);
  assert.equal(featuredLinkOf([]), null);
  ok('featuredLinkOf: the first link in order that carries the value');

  // The writer keeps every other key, and never mutates.
  const sj = { fields: [{ label: 'x', value: 'y' }], fit: 'contain' };
  assert.deepEqual(writeFeaturedCard(sj, true), { ...sj, card: 'featured' });
  assert.deepEqual(writeFeaturedCard({ ...sj, card: 'featured' }, false), sj);
  assert.equal(writeFeaturedCard({ card: 'featured' }, false), null, 'nothing left: null, the save rule');
  assert.equal(writeFeaturedCard(null, false), null);
  assert.deepEqual(writeFeaturedCard(null, true), { card: 'featured' });
  assert.deepEqual(sj, { fields: [{ label: 'x', value: 'y' }], fit: 'contain' });
  ok('writeFeaturedCard: sets or removes `card` alone');

  // Rows are numbered from 1 without the card, in the editor as on the page.
  assert.deepEqual(['a', 'b', 'c', 'd'].map((id) => rowNumberOf([a, b, c, d], id)), [1, 2, 2, 3],
    'b is the card (its number is the one it would have as a row); c also carries the value and is a row');
  assert.deepEqual(['a', 'd'].map((id) => rowNumberOf([a, d], id)), [1, 2], 'no featured link: its place');
  assert.equal(rowNumberOf([a, b, d], 'new-1'), 3, 'a new link: the next row');
  assert.equal(rowNumberOf([a, d], 'new-1'), 3);
  ok('rowNumberOf: rows count from 1 with the featured card left out');

  // Dragging the rows: the featured link keeps its place and stays the featured one.
  const block = [a, b, d, link('e', null)];
  assert.deepEqual(orderAroundFeatured(block, ['d', 'a', 'e']), ['d', 'b', 'a', 'e'], 'its place in the saved order is kept');
  assert.deepEqual(orderAroundFeatured(block, ['e', 'd', 'a']), ['e', 'b', 'd', 'a']);
  assert.deepEqual(orderAroundFeatured([a, d, b], ['d', 'a']), ['d', 'a', 'b'], 'last stays last');
  assert.deepEqual(orderAroundFeatured([a, d], ['d', 'a']), ['d', 'a'], 'no featured link: the rows as dragged');
  // A second link carrying the value is dragged above it: the featured one still comes first of the two.
  const two = [a, b, c, d];
  const dragged = orderAroundFeatured(two, ['c', 'a', 'd']);
  assert.deepEqual(dragged, ['b', 'c', 'a', 'd']);
  assert.equal(featuredLinkOf(dragged.map((id) => two.find((i) => i.id === id))), b, 'reordering never changes which link is featured');
  for (const rows of [['a', 'c', 'd'], ['d', 'c', 'a'], ['a', 'd', 'c'], ['c', 'd', 'a']]) {
    const next = orderAroundFeatured(two, rows);
    assert.equal(next.length, 4);
    assert.equal(featuredLinkOf(next.map((id) => two.find((i) => i.id === id))), b, rows.join());
    assert.deepEqual(next.filter((id) => id !== 'b'), rows, 'the rows keep the dragged order');
  }
  ok('orderAroundFeatured: the featured link keeps its place, and its title');

  // Play for a link that opens a player; an arrow for anything else.
  for (const url of [
    'https://open.spotify.com/track/1', 'https://music.apple.com/us/album/1', 'https://podcasts.apple.com/us/podcast/1',
    'https://music.amazon.com/albums/1', 'https://soundcloud.com/a/b', 'https://www.youtube.com/watch?v=1', 'youtu.be/1',
    'https://music.youtube.com/watch?v=1', 'https://www.twitch.tv/a', 'https://kick.com/a',
  ]) assert.equal(linkPlays(url), true, url);
  for (const url of ['https://shop.example.com', 'https://www.instagram.com/a', 'https://www.amazon.com/dp/1', 'https://tiktok.com/@a', 'mailto:a@b.co', '', null, undefined]) {
    assert.equal(linkPlays(url), false, String(url));
  }
  ok('linkPlays: the nine player platforms, nothing else');

  // The other styles and the gate never delete the value; without Pro the block is buttons, the value untouched.
  const items = [{ id: 'i', label: 'Song', style_json: { card: 'featured', fit: 'contain' } }];
  const song = [{ id: 'l', type: 'links', title: J({ display: 'index' }), items }];
  for (const gate of [gateBlocksForVisitor, gateBlockStyles]) {
    const [out] = gate('free', song);
    assert.equal(resolveLinkStyle(out.title), 'buttons');
    assert.deepEqual(out.items[0].style_json, { card: 'featured', fit: 'contain' }, 'the link keeps `card`');
    assert.deepEqual(gate('pro', song), song);
  }
  // A wallet card's details are written beside it, and it beside them.
  assert.deepEqual(writeLinkFields({ card: 'featured' }, [{ label: 'Price', value: '$5' }]), { card: 'featured', fields: [{ label: 'Price', value: '$5' }] });
  assert.deepEqual(writeLinkFields({ card: 'featured', fields: [{ label: 'Price', value: '$5' }] }, []), { card: 'featured' });
  assert.deepEqual(items[0].style_json, { card: 'featured', fit: 'contain' });
  ok('the featured value survives the plan gate and the other styles\' writers');
}

// ── POSTER.PIECES.1a — the featured card's text takes the page's colour ──────
{
  const page = (background, fill = '#000000', more = {}) => ({
    background: { type: 'solid', solid_color: '#0e0c09', gradient_css: '', image_url: '', ...background },
    buttons: { fill_color: fill, text_color: '#123456' },
    typography: { text_color: '#ffffff' },
    pageStyle: 'hero',
    ...more,
  });
  const YELLOW = '#FFD60A', DARK = '#0e0c09', WHITE = '#ffffff';
  const yellow = page({ solid_color: YELLOW });

  // The poster: a yellow page, a black button colour.
  assert.deepEqual(featuredColors({}, yellow), { background: '#000000', ink: YELLOW, inverse: '#000000' },
    'yellow text; the button is filled yellow and its icon is the card\'s black');
  assert.deepEqual(cardColors({}, yellow), { background: '#000000', ink: WHITE, inverse: '#000000' }, 'the other styles\' cards are as they were');

  // The link's own title colour comes first, whatever the page.
  assert.equal(featuredColors({ title_color: '#ff0000' }, yellow).ink, '#ff0000');

  // Not one plain colour: a gradient, a picture, a full-screen photo page.
  for (const [name, theme] of [
    ['gradient', page({ type: 'gradient', solid_color: YELLOW, gradient_css: 'linear-gradient(#FFD60A, #FFD60A)' })],
    ['image', page({ type: 'image', solid_color: YELLOW, image_url: 'https://fixture.titilinks.test/bg.jpg' })],
    ['full-screen photo', page({ solid_color: YELLOW }, '#000000', { pageStyle: 'full_bleed' })],
    ['a colour that cannot be measured', page({ solid_color: 'rgb(255, 214, 10)' })],
  ]) assert.deepEqual(featuredColors({}, theme), cardColors({}, theme), `${name}: what cardColors gives`);

  // Under 4.5:1 on the fill: what cardColors gives.
  assert.equal(featuredColors({}, page({ solid_color: YELLOW }, '#C9A55C')).ink, DARK, 'yellow on gold does not read');
  assert.equal(featuredColors({}, page({ solid_color: WHITE }, '#C9A55C')).ink, DARK, 'white on gold: 2.3:1');
  assert.equal(featuredColors({}, page({ solid_color: '#747474' }, '#000000')).ink, WHITE, 'mid grey on black: 4.49:1, just under');
  assert.equal(featuredColors({}, page({ solid_color: '#757575' }, '#000000')).ink, '#757575', 'one step lighter clears 4.5:1');
  assert.equal(featuredColors({}, page({ solid_color: DARK }, '#C9A55C')).ink, DARK, 'the dark page on gold: the page colour, which is the dark it had');

  // The link's own fill is the fill that counts, and a gradient has to read at both ends.
  assert.equal(featuredColors({ bg_color: '#112233' }, yellow).ink, YELLOW);
  assert.equal(featuredColors({ bg_color: '#ffffff' }, yellow).ink, DARK, 'yellow on a white card does not read');
  const grad = (from, to) => ({ style_json: { card: 'featured', bg_gradient: { from, to } } });
  assert.deepEqual(featuredColors(grad('#000000', '#333333'), yellow), { background: 'linear-gradient(135deg, #000000, #333333)', ink: YELLOW, inverse: '#000000' });
  assert.equal(featuredColors(grad('#000000', '#ffffff'), yellow).ink, cardColors(grad('#000000', '#ffffff'), yellow).ink, 'one end too light: what cardColors gives');
  assert.equal(featuredColors({ bg_color: 'rgba(0,0,0,0.5)' }, yellow).ink, cardColors({ bg_color: 'rgba(0,0,0,0.5)' }, yellow).ink, 'a fill that cannot be measured');
  ok('the featured card: own title colour, else the plain page colour at 4.5:1 on every fill colour, else cardColors');
}

// POSTER.LOOK.1 — the letters in a title's longest word (what a theme sizes a big title by).
{
  assert.equal(longestWord('Main Link'), 4);
  assert.equal(longestWord('  A   much longerword here '), 10);
  assert.equal(longestWord('Donaudampfschifffahrtsgesellschaft'), 34);
  assert.equal(longestWord('México'), 6, 'an accented letter is one letter');
  for (const none of ['', '   ', null, undefined]) assert.equal(longestWord(none), 1, 'never less than one');
  ok('longestWord: the longest word\'s letters, at least 1');
}

console.log(`\n${passed} link-style checks passed`);
