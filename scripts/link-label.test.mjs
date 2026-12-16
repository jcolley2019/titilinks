// TL.POLISH.1d — unit test for the link-label rules (src/lib/link-label.ts).
//
// The repo has no unit-test runner; pure checks are standalone .mjs scripts run
// via `npx tsx` (see logo-detect.test.mjs). Wired into `npm run guard`.
// Run: `npx tsx scripts/link-label.test.mjs`.

import assert from 'node:assert/strict';
import { looksLikeUrl, displayLabel, labelFromUrl, cleanPulledTitle } from '../src/lib/link-label';

let passed = 0;
const ok = (m) => { passed++; console.log(`ok ${m}`); };

// ── the six ruled cases ──────────────────────────────────────────────────────
{
  // 1. A human title is never touched.
  assert.equal(displayLabel('Pinterest', 'https://www.pinterest.com/pin/1/'), 'Pinterest',
    '"Pinterest" survives verbatim');

  // 2. The live defect: the label IS the URL → the hostname, no "www.".
  assert.equal(displayLabel('https://www.pinterest.com/pin/1/', 'https://www.pinterest.com/pin/1/'),
    'pinterest.com', 'a pasted pin URL reads as pinterest.com');

  // 3. Schemeless paste, trailing slash.
  assert.equal(displayLabel('mecivietnam.com/', 'https://mecivietnam.com/'), 'mecivietnam.com',
    'a bare domain reads as its hostname');

  // 4. Spaces mean prose, whatever else is in there.
  assert.equal(displayLabel('My Shop 2024', 'https://example.com'), 'My Shop 2024',
    '"My Shop 2024" survives verbatim');

  // 5. Empty label falls back to the URL's hostname (same rule as a URL label).
  assert.equal(displayLabel('', 'https://www.mecivietnam.com/collections/all'), 'mecivietnam.com',
    'an empty label falls back to the hostname');

  // 6. Garbage in both → the raw label back, never a throw and never blank.
  assert.equal(displayLabel('http://[', 'http://['), 'http://[',
    'unparseable label + unparseable url → raw label');
  ok('six ruled cases: title kept, URL/empty → hostname, garbage → raw');
}

// ── looksLikeUrl shape ───────────────────────────────────────────────────────
{
  assert.equal(looksLikeUrl('https://www.pinterest.com/pin/1084945366506614118/'), true, 'https URL');
  assert.equal(looksLikeUrl('http://mecivietnam.com'), true, 'http URL');
  assert.equal(looksLikeUrl('www.plurk.com/p/3io6k5imjb'), true, 'schemeless www path');
  assert.equal(looksLikeUrl('pinterest.com'), true, 'bare domain');
  assert.equal(looksLikeUrl('Pinterest'), false, 'a one-word name is not a URL');
  assert.equal(looksLikeUrl('My Shop 2024'), false, 'spaces are never a URL');
  assert.equal(looksLikeUrl('Read more at example.com today'), false, 'prose containing a domain');
  assert.equal(looksLikeUrl(''), false, 'empty');
  assert.equal(looksLikeUrl(null), false, 'null');
  assert.equal(looksLikeUrl(undefined), false, 'undefined');
  assert.equal(looksLikeUrl('mailto:hi@example.com'), false, 'mailto is not a web URL');
  assert.equal(looksLikeUrl('Node.js'), false, 'capitals read as a name, not an address');
  assert.equal(looksLikeUrl('v1.2'), false, 'a version number is not a domain');
  ok('looksLikeUrl: schemes, bare domains, prose, empties, mailto, near-misses');
}

// ── labelFromUrl moved here unchanged (FL.11 save fallback) ──────────────────
{
  assert.equal(labelFromUrl('https://www.pinterest.com/pin/1/'), 'pinterest.com', 'hostname, no www');
  assert.equal(labelFromUrl('mecivietnam.com'), 'mecivietnam.com', 'schemeless still resolves');
  assert.equal(labelFromUrl(''), 'Link', 'empty url → "Link", never blank');
  assert.equal(labelFromUrl('  '), 'Link', 'whitespace-only url → "Link"');
  assert.equal(labelFromUrl('http://['), 'http://[', 'unparseable → as typed');
  ok('labelFromUrl: unchanged contract after the move out of LinksEditor');
}

// ── the real mecivietnam rows (recon 1d.0, 2026-08-19) ───────────────────────
{
  const rows = [
    'https://mecivietnam.com/',
    'https://mecivietnam.com/',
    'https://www.pinterest.com/pin/1084945366506614118/',
    'https://www.pinterest.com/pin/1084945366506614334/',
    'https://www.plurk.com/p/3io6k5imjb',
    'https://www.plurk.com/p/3io6khw56m',
  ];
  const shown = rows.map((r) => displayLabel(r, r));
  assert.deepEqual(shown, [
    'mecivietnam.com', 'mecivietnam.com', 'pinterest.com', 'pinterest.com', 'plurk.com', 'plurk.com',
  ], 'all six live rows read as clean hostnames');
  assert.ok(shown.every((s) => !s.startsWith('http')), 'no rendered label starts with http');

  // The battery account's labels are ordinary titles and must not move.
  for (const l of ['My Website', 'Latest Blog Post', 'Work With Me', 'Shop My Collection']) {
    assert.equal(displayLabel(l, 'https://example.com'), l, `battery label "${l}" unchanged`);
  }
  ok('live rows → hostnames; battery titles untouched');
}

// ── falsification: an inverted / loosened rule breaks the same cases ─────────
{
  // Inverted: "a label with spaces is the URL-ish one" — the battery titles get
  // rewritten and the actual pasted URLs get kept.
  const inverted = (l) => /\s/.test((l || '').trim());
  assert.equal(inverted('My Shop 2024'), true, 'inverted rule calls a human title a URL');
  assert.equal(inverted('https://www.pinterest.com/pin/1/'), false, 'inverted rule keeps the pasted URL');

  // Loosened: drop the letters-only TLD and a version string becomes a domain.
  const loose = (l) => /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/.test((l || '').trim());
  assert.equal(loose('v1.2'), true, 'without the TLD narrowing, "v1.2" is a domain');
  assert.equal(looksLikeUrl('v1.2'), false, 'the shipped rule keeps it');

  // Dropped: no URL check at all — the defect is simply back.
  const none = () => false;
  const naive = (label, url) => (label?.trim() || labelFromUrl(url));
  assert.equal(none('https://www.pinterest.com/pin/1/'), false, 'no-op rule flags nothing');
  assert.equal(naive('https://www.pinterest.com/pin/1/', 'https://www.pinterest.com/pin/1/'),
    'https://www.pinterest.com/pin/1/', 'the pre-1d behaviour: the raw URL renders');
  ok('inverted, loosened and absent rules each reproduce the defect');
}

// ── FIRST.RUN.1 — the title pulled from a pasted link ───────────────────────
{
  const LONG = '10 Ways to Grow Your Audience in 2027 | Acme Marketing Blog';
  // The three ruled examples.
  assert.equal(cleanPulledTitle(LONG, { siteName: 'Acme Marketing Blog' }),
    '10 Ways to Grow Your Audience in 2027', 'the site name after " | " goes');
  assert.equal(cleanPulledTitle('Acme - Pricing', { siteName: 'Acme' }), 'Pricing',
    'the site name before " - " goes');
  assert.equal(cleanPulledTitle('Rock - Paper - Scissors', { siteName: 'Games Inc' }),
    'Rock - Paper - Scissors', 'a dash that is not the site name is the title');

  // Every separator, either end, any case.
  for (const sep of [' | ', ' · ', ' – ', ' — ', ' - ']) {
    assert.equal(cleanPulledTitle(`Spring Sale${sep}ACME`, { siteName: 'Acme' }), 'Spring Sale', `trailing "${sep}"`);
    assert.equal(cleanPulledTitle(`acme${sep}Spring Sale`, { siteName: 'Acme' }), 'Spring Sale', `leading "${sep}"`);
  }
  assert.equal(cleanPulledTitle('Acme | Spring Sale | Acme', { siteName: 'Acme' }), 'Spring Sale', 'both ends');
  // A hyphen inside a word is not a separator.
  assert.equal(cleanPulledTitle('Self-care tips - Acme', { siteName: 'Acme' }), 'Self-care tips', 'word hyphens stay');

  // The host's brand stands in for a site name the page did not give.
  assert.equal(cleanPulledTitle('Pricing — Acme', { url: 'https://www.acme.com/pricing' }), 'Pricing', 'brand from the host');
  assert.equal(cleanPulledTitle('Big Shop | Bigshop', { url: 'https://bigshop.co.uk/x' }), 'Big Shop', 'brand under a two-part suffix');
  assert.equal(cleanPulledTitle('Acme Corp - About', { siteName: null, url: 'acmecorp.com' }), 'About', 'spaces ignored against the host');

  // No site name: only a last " | " segment goes; nothing else is guessed.
  assert.equal(cleanPulledTitle('How to Bake Bread | The Daily Loaf'), 'How to Bake Bread', 'a last pipe segment, no site name');
  assert.equal(cleanPulledTitle('One | Two | Three'), 'One | Two', 'only the LAST pipe segment');
  assert.equal(cleanPulledTitle('Rock - Paper - Scissors'), 'Rock - Paper - Scissors', 'dashes are never guessed at');
  assert.equal(cleanPulledTitle('The Daily Loaf | How to Bake Bread', { url: 'https://example.org/a' }), 'The Daily Loaf',
    'no site name, no brand match: the last pipe segment only');
  assert.equal(cleanPulledTitle('Pipes | Explained', { siteName: 'Plumbing Weekly' }), 'Pipes | Explained',
    'a site name that matches nothing removes nothing');

  // Whitespace collapses; 60 characters at a word boundary, ending in an ellipsis.
  assert.equal(cleanPulledTitle('  Hello \n  big   world  '), 'Hello big world', 'whitespace collapses');
  const seventy = 'The quick brown fox jumps over the lazy dog and then keeps running far';
  const capped = cleanPulledTitle(seventy);
  assert.equal(capped, 'The quick brown fox jumps over the lazy dog and then keeps…', 'cut at a word boundary');
  assert.ok(capped.length <= 60, `capped length ${capped.length} <= 60`);
  assert.ok(capped.endsWith('…') && !capped.endsWith(' …'), 'ends with the ellipsis, no space before it');
  const sixty = 'x'.repeat(60);
  assert.equal(cleanPulledTitle(sixty), sixty, 'exactly 60 is left alone');
  const oneWord = cleanPulledTitle('y'.repeat(80));
  assert.equal(oneWord, 'y'.repeat(59) + '…', 'one long word is cut hard');

  // Never empty from a non-empty title.
  assert.equal(cleanPulledTitle('Acme', { siteName: 'Acme' }), 'Acme', 'the title IS the site name: kept');
  assert.equal(cleanPulledTitle('Acme | Acme', { siteName: 'Acme' }), 'Acme', 'nothing but the site name: one kept');
  assert.equal(cleanPulledTitle(' | Acme', { siteName: 'Acme' }), '| Acme', 'no real title beside it: kept as written');
  assert.equal(cleanPulledTitle(''), '', 'empty stays empty');
  assert.equal(cleanPulledTitle(null), '', 'null is empty');
  assert.equal(cleanPulledTitle('   '), '', 'whitespace is empty');
  ok('cleanPulledTitle: site name off either end, pipe fallback, 60-character cap, never empty');
}

console.log(`\nAll ${passed} link-label checks passed.`);
