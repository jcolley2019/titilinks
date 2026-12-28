// POSTER.PIECES.1 — unit checks for the Text block's look in
// src/lib/text-block-config.ts (the `display` key: reader, writer, a Moving
// strip's messages) and the plan rule on it in src/lib/plan-gate.ts.
// Runner: tsx (same as scripts/link-styles.test.mjs); wired into `npm run guard`.
// Pure-function assertions — no DB, no React, no network.
//   npx tsx scripts/text-block-config.test.mjs

import assert from 'node:assert/strict';
import {
  TEXT_DISPLAYS,
  billingCredits,
  parseTextConfig,
  resolveTextDisplay,
  stripMessages,
  withTextDisplay,
} from '../src/lib/text-block-config';
import { gateBlocksForVisitor, gateBlockStyles } from '../src/lib/plan-gate';
import { isLookProValue, LOOK_OPTIONS } from '../src/lib/page-look';

let passed = 0;
const ok = (m) => { passed++; console.log('ok - ' + m); };
const J = JSON.stringify;
const STYLES = {
  headingStyle: { font: 'playfair', bold: true, size: 'lg', align: 'center' },
  bodyStyle: { font: '', bold: false, size: 'sm', align: 'right' },
};

// ── 1. The reader ───────────────────────────────────────────────────────────
assert.deepEqual([...TEXT_DISPLAYS], ['text', 'ticker', 'billing', 'hours']);
for (const display of [undefined, null, '', 'text', 'Billing', 'Hours', 'Ticker', 'zzz', 3, {}, ['ticker']]) {
  for (const plan of [undefined, 'free', 'pro']) assert.equal(resolveTextDisplay(display, plan), 'text', `${J(display)} on ${plan}`);
}
ok('no look, an unknown one and the one not built yet are Text');

assert.equal(resolveTextDisplay('ticker'), 'ticker', 'without a plan: what is saved');
assert.equal(resolveTextDisplay('ticker', 'pro'), 'ticker');
assert.equal(resolveTextDisplay('ticker', 'business'), 'ticker');
assert.equal(resolveTextDisplay('ticker', 'free'), 'text');
assert.equal(resolveTextDisplay('ticker', null), 'text', 'null plan is free');
assert.equal(isLookProValue('textDisplay', 'ticker'), true);
assert.equal(LOOK_OPTIONS.textDisplay.today, 'text');
ok('the Moving strip is Pro: Free gets Text, an unknown plan what is saved');

// STOREFRONT.LOOK.1 — Hours is free: every plan gets it.
for (const plan of [undefined, 'free', 'pro', null]) assert.equal(resolveTextDisplay('hours', plan), 'hours', `hours on ${plan}`);
assert.equal(isLookProValue('textDisplay', 'hours'), false);
ok('Hours is free on every plan');

// CREDITS.LOOK.1 — the Credit line ('billing').
assert.equal(resolveTextDisplay('billing'), 'billing', 'without a plan: what is saved');
assert.equal(resolveTextDisplay('billing', 'pro'), 'billing');
assert.equal(resolveTextDisplay('billing', 'business'), 'billing');
assert.equal(resolveTextDisplay('billing', 'free'), 'text');
assert.equal(resolveTextDisplay('billing', null), 'text', 'null plan is free');
assert.equal(isLookProValue('textDisplay', 'billing'), true);
{
  const kept = { heading: 'About', body: 'a: b', ...STYLES, display: 'billing' };
  assert.deepEqual(parseTextConfig(J(kept)), kept, 'load keeps the look, the heading and both styles');
  assert.deepEqual(withTextDisplay(kept, 'text'), { heading: 'About', body: 'a: b', ...STYLES }, 'back to Text: the key goes, the rest stays');
  assert.equal(withTextDisplay({ heading: '', body: 'x', ...STYLES }, 'billing').display, 'billing');
  const gated = gateBlocksForVisitor('free', [{ id: 't', type: 'text', title: J(kept), is_enabled: true, items: [] }]);
  assert.equal(parseTextConfig(gated[0].title).display, undefined, 'a Free visitor gets plain text');
  assert.equal(parseTextConfig(gated[0].title).body, 'a: b', 'and the words as they were typed');
}
ok('the Credit line is Pro: Free gets Text; the look survives load and save');

// One credit per line: the words before the first colon are the role, the rest the name.
assert.deepEqual(billingCredits({ body: 'photography: Studio Name\n\n  styling :  Stylist Name  \r\nYour City' }), [
  { role: 'photography', name: 'Studio Name' },
  { role: 'styling', name: 'Stylist Name' },
  { role: '', name: 'Your City' },
]);
assert.deepEqual(billingCredits({ body: 'No colon here' }), [{ role: '', name: 'No colon here' }], 'a line with no colon is all name');
assert.deepEqual(billingCredits({ body: 'music: Band: The Sequel' }), [{ role: 'music', name: 'Band: The Sequel' }], 'a name may hold a colon: only the first one splits');
assert.deepEqual(billingCredits({ body: 'at: 10:30' }), [{ role: 'at', name: '10:30' }]);
assert.deepEqual(billingCredits({ body: 'https://example.com/page' }), [{ role: '', name: 'https://example.com/page' }], 'a web address is all name');
assert.deepEqual(billingCredits({ body: 'role only:' }), [{ role: 'role only', name: '' }]);
assert.deepEqual(billingCredits({ body: ': name only' }), [{ role: '', name: 'name only' }]);
assert.deepEqual(billingCredits({ body: ' \n\n ' }), [], 'no lines: no credits');
ok('a Credit line splits each line at its first colon; no colon is all name; a name keeps its own colons');

// ── 2. `display` survives load and save ─────────────────────────────────────
const saved = { heading: 'Old heading', body: 'One\nTwo', ...STYLES, display: 'ticker' };
assert.deepEqual(parseTextConfig(J(saved)), saved, 'load keeps display, heading and both styles');
assert.deepEqual(JSON.parse(J(parseTextConfig(J(saved)))), saved, 'and Save writes the same config back');
assert.equal(parseTextConfig(J({ ...saved, display: 'billing' })).display, 'billing', 'a look that is not built stays saved');
for (const none of [J({ heading: 'a', body: 'b', ...STYLES }), J({ ...saved, display: 3 }), J({ ...saved, display: null }), 'plain words', '', null, undefined]) {
  assert.equal('display' in parseTextConfig(none), false, `no display key for ${none}`);
}
assert.deepEqual(parseTextConfig('plain words'), { heading: '', body: 'plain words', headingStyle: { font: '', bold: true, size: 'lg', align: 'left' }, bodyStyle: { font: '', bold: false, size: 'base', align: 'left' } },
  'a plain-text title reads as before');
ok('parseTextConfig keeps `display` and adds no key to a block that has none');

const plain = parseTextConfig(J({ heading: 'Old heading', body: 'One', ...STYLES }));
const strip = withTextDisplay(plain, 'ticker');
assert.deepEqual(strip, { ...plain, display: 'ticker' });
assert.deepEqual(withTextDisplay(strip, 'text'), plain, 'Text removes the key and nothing else');
assert.equal('display' in withTextDisplay(strip, 'text'), false);
assert.deepEqual(withTextDisplay(plain, 'text'), plain);
assert.equal('display' in plain, false, 'the input is never mutated');
assert.equal('display' in withTextDisplay({ ...plain, display: 'billing' }, 'text'), false);
ok('withTextDisplay changes `display` alone; heading and styling are kept both ways');

// ── 3. A strip's messages ───────────────────────────────────────────────────
assert.deepEqual(stripMessages({ heading: '', body: 'New single out now\nOn every platform\nTour tickets on sale' }),
  ['New single out now', 'On every platform', 'Tour tickets on sale']);
assert.deepEqual(stripMessages({ heading: ' Out now ', body: '\n  One  \r\n\r\n\n Two\n   \n' }), ['One', 'Two'], 'a saved heading is not a message; lines trimmed, empty ones dropped');
assert.deepEqual(stripMessages({ heading: 'Only a heading', body: '' }), [], 'a heading alone: no messages');
assert.deepEqual(stripMessages({ body: 'One' }), ['One'], 'the text is all it reads');
for (const empty of [{ heading: '', body: '' }, { heading: '  ', body: ' \n \r\n\t' }]) assert.deepEqual(stripMessages(empty), [], 'no messages');
// The heading is still there for Text to bring back.
assert.equal(withTextDisplay(parseTextConfig(J(saved)), 'text').heading, 'Old heading');
ok('messages are the non-empty lines of the text; a saved heading is never one, and stays saved');

// ── 4. The plan rule ────────────────────────────────────────────────────────
const title = J(saved);
const blocks = [
  { id: 't1', type: 'text', title, items: [] },
  { id: 't2', type: 'text', title: J({ heading: 'a', body: 'b' }), items: [] },
  { id: 't3', type: 'text', title: 'plain words', items: [] },
  { id: 't4', type: 'text', title: J({ ...saved, display: 'hours' }), items: [] },
  { id: 'b1', type: 'bio', title: J({ display: 'ticker' }), items: [] },
];
const before = J(blocks);
for (const gate of [gateBlocksForVisitor, gateBlockStyles]) {
  const out = gate('free', blocks);
  const { display: _gone, ...rest } = saved;
  assert.deepEqual(JSON.parse(out[0].title), rest, 'the strip is gone, the words and the styling stay');
  assert.equal(resolveTextDisplay(parseTextConfig(out[0].title).display), 'text');
  for (const k of [1, 2, 3, 4]) assert.deepEqual(out[k], blocks[k], 'a block with no Pro look is as it was');
  if (gate === gateBlockStyles) for (const k of [1, 2, 3, 4]) assert.equal(out[k], blocks[k], 'and the very same object on the canvas');
  assert.equal(gate(null, blocks)[0].title, out[0].title, 'a null plan is Free');
  for (const plan of ['pro', 'business']) assert.equal(gate(plan, blocks), blocks, `${plan}: the same array`);
}
assert.equal(J(blocks), before, 'nothing saved is rewritten');
assert.equal(gateBlockStyles(undefined, blocks), blocks, 'a plan still loading gates nothing');
const none = blocks.slice(1);
assert.equal(gateBlockStyles('free', none), none, 'nothing to gate: the same array');
ok('Free visitors and a Free owner\'s canvas get plain text; Pro gets the same array back');

console.log(`\n${passed} passed`);
