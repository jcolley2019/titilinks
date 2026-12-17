// CUSTOM.DOMAIN.1 — unit test for the host rules (src/lib/domain-rules.ts) and
// the canonicalUrl option of buildProfileHtml (src/lib/seo-profile-html.ts).
//
// The repo has no unit-test runner; pure checks are standalone .mjs scripts run
// via `npx tsx` (see handle-rules.test.mjs). Wired into `npm run guard`.
// Run: `npx tsx scripts/domain-rules.test.mjs`.
//
// Also the drift guard: supabase/functions/_shared/domain-rules.ts must be a
// byte-identical copy (line endings aside) of the src file, because the edge
// function and the app must accept exactly the same names.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DOMAIN_FORMAT,
  FALLBACK_A,
  FALLBACK_CNAME,
  dnsRecords,
  domainIsActive,
  isAppHost,
  normalizeDomain,
} from '../src/lib/domain-rules';
import { buildProfileHtml } from '../src/lib/seo-profile-html';

let n = 0;
const ok = (msg) => { n++; console.log(`ok ${msg}`); };
const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const lf = (s) => s.replace(/\r\n/g, '\n');

// ── 1. the two copies ────────────────────────────────────────────────────────
{
  const src = lf(read('../src/lib/domain-rules.ts'));
  const edge = lf(read('../supabase/functions/_shared/domain-rules.ts'));
  assert.equal(edge, src, 'supabase/functions/_shared/domain-rules.ts has drifted from src/lib/domain-rules.ts — copy the file over');
  assert.doesNotMatch(src, /^\s*import\s/m, 'domain-rules.ts must stay import-free (three runtimes read it)');
  assert.doesNotMatch(src, /\b(window|document|Deno|process)\./, 'domain-rules.ts must not touch a runtime global');
  ok('the edge copy of domain-rules.ts is identical to src, and the module is pure');
}

// ── 2. the format is the table's check constraint ────────────────────────────
{
  const sql = read('../supabase/migrations/20261217120000_custom_domains.sql');
  const m = sql.match(/domain ~ '([^']+)'/);
  assert.ok(m, 'the migration must carry custom_domains_domain_format');
  assert.equal(DOMAIN_FORMAT.source, m[1].replace(/\\\./g, '\\.'), 'DOMAIN_FORMAT must equal the check constraint regex');
  assert.match(sql, /length\(domain\) <= 253/);
  ok('DOMAIN_FORMAT equals the custom_domains check constraint');
}

// ── 3. isAppHost ─────────────────────────────────────────────────────────────
{
  for (const h of ['titilinks.com', 'www.titilinks.com', 'WWW.TitiLinks.com', 'titilinks.vercel.app',
    'titilinks-git-main-team.vercel.app', 'localhost', '127.0.0.1', '[::1]', 'www.titilinks.com.']) {
    assert.equal(isAppHost(h), true, `${h} is ours`);
  }
  for (const h of ['links.creator.com', 'creator.com', 'links.creator.localhost', 'nottitilinks.com',
    'titilinks.com.evil.com', 'app.titilinks.com', 'vercel.app', 'evilvercel.app', '192.168.1.5', '']) {
    assert.equal(isAppHost(h), false, `${h} is a creator's domain`);
  }
  ok('isAppHost: our hosts, previews and loopback only');
}

// ── 4. normalizeDomain ───────────────────────────────────────────────────────
{
  const good = [
    ['links.creator.com', 'links.creator.com'],
    ['  HTTPS://Links.Creator.COM/some/path?x=1#y  ', 'links.creator.com'],
    ['http://creator.com:8080', 'creator.com'],
    ['creator.com.', 'creator.com'],
    ['creator.com/', 'creator.com'],
    ['a-b.creator.co.uk', 'a-b.creator.co.uk'],
    ['xn--maana-pta.com', 'xn--maana-pta.com'],
  ];
  for (const [input, want] of good) {
    assert.deepEqual(normalizeDomain(input), { ok: true, domain: want }, input);
  }
  const bad = [
    ['', 'empty'], ['   ', 'empty'], ['https://', 'empty'],
    ['creator', 'no_dot'],
    ['192.168.1.5', 'ip'], ['http://8.8.8.8/', 'ip'], ['[::1]', 'ip'], ['2001:db8::1', 'ip'],
    [`${'a'.repeat(60)}.${'b'.repeat(60)}.${'c'.repeat(60)}.${'d'.repeat(60)}.${'e'.repeat(20)}.com`, 'too_long'],
    ['-bad.creator.com', 'format'], ['bad-.creator.com', 'format'], ['under_score.creator.com', 'format'],
    ['creator..com', 'format'], ['creator.c', 'format'], ['creator.123', 'format'],
    [`${'a'.repeat(64)}.com`, 'format'], ['mañana.com', 'format'], ['creator .com', 'format'],
    ['titilinks.com', 'reserved'], ['www.titilinks.com', 'reserved'], ['me.titilinks.com', 'reserved'],
    ['x.vercel.app', 'reserved'], ['vercel.com', 'reserved'], ['abc.supabase.co', 'reserved'],
    ['localhost', 'reserved'], ['http://localhost:8085', 'reserved'],
  ];
  for (const [input, reason] of bad) {
    assert.deepEqual(normalizeDomain(input), { ok: false, reason }, `${input} → ${reason}`);
  }
  // Look-alikes of our own names are ordinary domains.
  assert.equal(normalizeDomain('nottitilinks.com').ok, true);
  assert.equal(normalizeDomain('supabase.co.creator.com').ok, true);
  // Whatever passes must satisfy the table constraint and never be one of our hosts.
  for (const [, want] of good) {
    assert.match(want, DOMAIN_FORMAT);
    assert.equal(isAppHost(want), false);
  }
  ok(`normalizeDomain: ${good.length} accepted, ${bad.length} rejected with their reason`);
}

// ── 5. what Vercel says → status and DNS records ─────────────────────────────
{
  assert.equal(domainIsActive({ verified: true }, { misconfigured: false }), true);
  assert.equal(domainIsActive({ verified: true }, { misconfigured: true }), false);
  assert.equal(domainIsActive({ verified: false }, { misconfigured: false }), false);
  assert.equal(domainIsActive({ verified: true }, {}), false, 'an unknown config is not live');
  assert.equal(domainIsActive(null, null), false);

  const config = {
    misconfigured: true,
    recommendedIPv4: [{ rank: 2, value: ['76.76.21.21'] }, { rank: 1, value: ['216.198.79.1', '64.29.17.1'] }],
    recommendedCNAME: [{ rank: 2, value: 'cname.vercel-dns.com.' }, { rank: 1, value: 'abc123.vercel-dns-017.com.' }],
  };
  assert.deepEqual(
    dnsRecords('creator.com', { name: 'creator.com', apexName: 'creator.com', verified: true }, config),
    [{ type: 'A', name: '@', value: '216.198.79.1' }],
    'an apex gets the rank-1 A record',
  );
  assert.deepEqual(
    dnsRecords('links.creator.com', { name: 'links.creator.com', apexName: 'creator.com', verified: true }, config),
    [{ type: 'CNAME', name: 'links', value: 'abc123.vercel-dns-017.com' }],
    'a subdomain gets the rank-1 CNAME, named by the labels before the apex',
  );
  assert.deepEqual(
    dnsRecords('a.b.creator.co.uk', {
      name: 'a.b.creator.co.uk', apexName: 'creator.co.uk', verified: false,
      verification: [{ type: 'TXT', domain: '_vercel.creator.co.uk', value: 'vc-domain-verify=a.b.creator.co.uk,abc' }],
    }, config),
    [
      { type: 'CNAME', name: 'a.b', value: 'abc123.vercel-dns-017.com' },
      { type: 'TXT', name: '_vercel', value: 'vc-domain-verify=a.b.creator.co.uk,abc' },
    ],
    'a pending ownership challenge is listed as a TXT record',
  );
  assert.deepEqual(dnsRecords('creator.com', { name: 'creator.com', apexName: 'creator.com' }, {}),
    [{ type: 'A', name: '@', value: FALLBACK_A }]);
  assert.deepEqual(dnsRecords('links.creator.com', { name: 'links.creator.com', apexName: 'creator.com' }, null),
    [{ type: 'CNAME', name: 'links', value: FALLBACK_CNAME }]);
  ok('domainIsActive and dnsRecords: apex A, subdomain CNAME, TXT challenge, fallbacks');
}

// ── 6. buildProfileHtml with a canonicalUrl ──────────────────────────────────
{
  const shell = '<!doctype html><html><head>\n<title>Home</title>\n<link rel="canonical" href="https://www.titilinks.com/" data-rh="true" />\n</head><body><div id="root"></div></body></html>';
  const base = { handle: 'Titi-Test', displayName: 'Titi', bio: null, avatarUrl: null, links: [] };
  const urls = (html) => ({
    canonical: [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1]),
    og: [...html.matchAll(/<meta property="og:url" content="([^"]*)"/g)].map((m) => m[1]),
    ld: JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]),
  });

  const own = urls(buildProfileHtml(shell, { ...base, canonicalUrl: 'https://links.creator.com/' }));
  assert.deepEqual(own.canonical, ['https://links.creator.com/']);
  assert.deepEqual(own.og, ['https://links.creator.com/']);
  assert.equal(own.ld.url, 'https://links.creator.com/');
  assert.equal(own.ld.mainEntity.url, 'https://links.creator.com/');

  for (const canonicalUrl of [undefined, null, '', 'javascript:alert(1)', 'links.creator.com']) {
    const today = urls(buildProfileHtml(shell, { ...base, canonicalUrl }));
    assert.deepEqual(today.canonical, ['https://www.titilinks.com/titi-test'], `canonicalUrl ${String(canonicalUrl)} keeps today's URL`);
    assert.deepEqual(today.og, ['https://www.titilinks.com/titi-test']);
    assert.equal(today.ld.url, 'https://www.titilinks.com/titi-test');
  }
  // Without the option the output is byte-identical to before it existed.
  assert.equal(buildProfileHtml(shell, base), buildProfileHtml(shell, { ...base, canonicalUrl: null }));
  ok('buildProfileHtml: canonicalUrl replaces canonical, og:url and JSON-LD; absent or unusable keeps today\'s');
}

console.log(`\ndomain-rules: ${n} checks passed`);
