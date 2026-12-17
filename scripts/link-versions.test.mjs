// EDITOR.LINK.1 — unit test for the link versions (src/lib/link-versions.ts).
//
// A page at /handle also opens at /@handle, /$handle, /-handle, /+handle,
// /!handle and /~handle. One parser decides what a first path segment means,
// and three readers share it: the public page (the route param), the no-JS
// summary (candidateHandle in src/lib/seo-profile-html.ts) and the editor's
// link menu. HANDLE_PATTERN allows only a-z, 0-9 and inner hyphens, so no
// handle can itself start with one of the symbols — the last block proves it.
//
// The repo has no unit-test runner; pure checks are standalone .mjs scripts run
// via `npx tsx` (see handle-rules.test.mjs). Wired into `npm run guard`.
// Run: `npx tsx scripts/link-versions.test.mjs`.

import assert from 'node:assert/strict';
import { LINK_VERSION_SYMBOLS, parseHandleSegment, linkVersionPath } from '../src/lib/link-versions';
import { HANDLE_PATTERN, RESERVED_HANDLE_LIST } from '../src/lib/handle-rules';
import { candidateHandle } from '../src/lib/seo-profile-html';

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log(`  ok  ${name}`); };

check('the six symbols, in menu order', () => {
  assert.deepEqual([...LINK_VERSION_SYMBOLS], ['@', '$', '-', '+', '!', '~']);
});

check('each symbol opens the bare handle and reports itself', () => {
  for (const s of LINK_VERSION_SYMBOLS) {
    assert.deepEqual(parseHandleSegment(`${s}maria-lopez`), { handle: 'maria-lopez', version: s }, s);
  }
});

check('the plain address has no version and comes back unchanged', () => {
  assert.deepEqual(parseHandleSegment('maria-lopez'), { handle: 'maria-lopez', version: null });
  // Not a version: the segment is handed back exactly as it came (the page
  // lower-cases it for its lookup, as it always has).
  assert.deepEqual(parseHandleSegment('Maria-Lopez'), { handle: 'Maria-Lopez', version: null });
});

check('a version is lower-cased', () => {
  assert.deepEqual(parseHandleSegment('@Maria-Lopez'), { handle: 'maria-lopez', version: '@' });
});

check("exactly ONE symbol is stripped: '@@name' is not a version", () => {
  assert.deepEqual(parseHandleSegment('@@name'), { handle: '@@name', version: null });
  assert.deepEqual(parseHandleSegment('@$name'), { handle: '@$name', version: null });
  assert.deepEqual(parseHandleSegment('--name'), { handle: '--name', version: null });
});

check("a symbol inside or at the end is not a version: 'a@b', 'name@'", () => {
  assert.deepEqual(parseHandleSegment('a@b'), { handle: 'a@b', version: null });
  assert.deepEqual(parseHandleSegment('name@'), { handle: 'name@', version: null });
});

check('a remainder too short, too long or badly shaped is not a version', () => {
  for (const seg of ['@ab', '@', '$', '-', `@${'a'.repeat(31)}`, '@name-', '+na me', '!na.me', '~ña-me']) {
    assert.deepEqual(parseHandleSegment(seg), { handle: seg, version: null }, seg);
  }
  // The shortest and the longest handle the pattern allows still parse.
  assert.deepEqual(parseHandleSegment('@abc'), { handle: 'abc', version: '@' });
  assert.deepEqual(parseHandleSegment(`~${'a'.repeat(30)}`), { handle: 'a'.repeat(30), version: '~' });
});

check('a reserved remainder parses by shape alone; the readers refuse it by name', () => {
  // The parser is format-only (a reserved word is a handle nobody can own, so
  // the page lookup finds nothing, exactly as at the plain address).
  assert.deepEqual(parseHandleSegment('@admin'), { handle: 'admin', version: '@' });
  // The no-JS reader keeps its reserved first segments reserved behind a symbol.
  for (const s of LINK_VERSION_SYMBOLS) {
    assert.equal(candidateHandle(`/${s}dashboard`), null, `/${s}dashboard`);
    assert.equal(candidateHandle(`/${s}templates`), null, `/${s}templates`);
  }
});

check('candidateHandle gives the bare handle for every version', () => {
  assert.equal(candidateHandle('/maria-lopez'), 'maria-lopez');
  for (const s of LINK_VERSION_SYMBOLS) {
    assert.equal(candidateHandle(`/${s}maria-lopez`), 'maria-lopez', s);
    assert.equal(candidateHandle(`/${s}Maria-Lopez/`), 'maria-lopez', `${s} + case + slash`);
    assert.equal(candidateHandle(`/${s}${s}maria-lopez`), null, `${s}${s}`);
    assert.equal(candidateHandle(`/${s}ab`), null, `${s}ab`);
  }
  assert.equal(candidateHandle('/a@b'), null);
});

check('linkVersionPath builds the address back', () => {
  assert.equal(linkVersionPath('maria-lopez', null), '/maria-lopez');
  for (const s of LINK_VERSION_SYMBOLS) {
    assert.equal(linkVersionPath('maria-lopez', s), `/${s}maria-lopez`);
    assert.deepEqual(parseHandleSegment(linkVersionPath('maria-lopez', s).slice(1)), { handle: 'maria-lopez', version: s });
  }
});

check('no valid handle ever returns a version', () => {
  // A handle starts with a-z or 0-9, so it can never start with a symbol …
  for (const s of LINK_VERSION_SYMBOLS) {
    assert.equal(HANDLE_PATTERN.test(`${s}abc`), false, `${s}abc is not a handle`);
    assert.equal(/[a-z0-9]/.test(s), false, `${s} is not a handle character at the start`);
  }
  // … and every handle-shaped word comes back whole with version null.
  const words = [
    'abc', 'a-b', 'a1b', '123', 'maria-lopez', 'x-y-z', 'a'.repeat(30), 'a--b', '0-0',
    ...RESERVED_HANDLE_LIST.filter((w) => HANDLE_PATTERN.test(w)),
  ];
  let seed = 7;
  const next = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
  const inner = 'abcdefghijklmnopqrstuvwxyz0123456789-';
  const edge = 'abcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 2000; i++) {
    const len = 3 + (next() % 28);
    let w = edge[next() % edge.length];
    for (let j = 0; j < len - 2; j++) w += inner[next() % inner.length];
    words.push(w + edge[next() % edge.length]);
  }
  for (const w of words) {
    assert.equal(HANDLE_PATTERN.test(w), true, `${w} is handle-shaped`);
    assert.deepEqual(parseHandleSegment(w), { handle: w, version: null }, w);
  }
});

console.log(`\nlink-versions: ${passed} checks passed`);
