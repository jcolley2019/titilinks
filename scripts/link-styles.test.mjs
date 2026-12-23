// LINK.STYLE.1 — unit checks for src/lib/link-styles.ts (the style resolver, the
// title writer, a card's details) and the plan rule on it in src/lib/plan-gate.ts.
// Runner: tsx (same as scripts/plan-gate.test.mjs); wired into `npm run guard`.
// Pure-function assertions — no DB, no React, no network.
//   npx tsx scripts/link-styles.test.mjs

import assert from 'node:assert/strict';
import { LINK_STYLES, readLinkFields, resolveLinkStyle, writeLinkFields, writeLinkStyle } from '../src/lib/link-styles';
import { gateBlocksForVisitor, gateLinkStyles } from '../src/lib/plan-gate';
import { isLookProValue, LOOK_OPTIONS } from '../src/lib/page-look';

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
for (const gate of [gateBlocksForVisitor, gateLinkStyles]) {
  for (const plan of ['pro', 'business']) assert.equal(gate(plan, blocks), blocks, `${gate.name}: ${plan} gets the same array`);
  for (const plan of ['free', null]) {
    const out = gate(plan, blocks);
    assert.deepEqual(JSON.parse(out[0].title), config, `${gate.name}: only display goes`);
    assert.deepEqual(out[0].items, blocks[0].items, 'the links are untouched');
    assert.deepEqual(out[1], blocks[1], 'another block with a `display` of its own is left alone');
    assert.deepEqual(out[2], blocks[2]);
  }
}
assert.equal(gateLinkStyles(undefined, blocks), blocks, 'a plan still loading gates nothing');
const plain = [block('links', J(config)), block('text', null)];
assert.equal(gateLinkStyles('free', plain), plain, 'nothing to gate: the same array');
assert.equal(J(blocks), frozen, 'what is saved is never rewritten');
ok('without premiumThemes a links block loses `display`, for visitors and on the canvas');

console.log(`\n${passed} link-style checks passed`);
