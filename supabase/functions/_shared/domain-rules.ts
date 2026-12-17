// CUSTOM.DOMAIN.1 — the host rules for creators' own domains.
//
// PURE: no imports, no browser, Node or Deno APIs. Three runtimes read it — the
// app (src/App.tsx), the Vercel middleware (middleware.ts) and the custom-domain
// edge function. Deno cannot import from src/, so
// supabase/functions/_shared/domain-rules.ts is a BYTE-IDENTICAL copy of this
// file; scripts/domain-rules.test.mjs (in `npm run guard`) fails when the two
// differ. Change both or neither.

/** Hosts that serve the TitiLinks app itself. Everything else is a creator's domain. */
export function isAppHost(hostname: string): boolean {
  const h = (hostname ?? '').trim().toLowerCase().replace(/\.$/, '');
  if (h === 'titilinks.com' || h === 'www.titilinks.com') return true;
  if (h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1') return true;
  return h.endsWith('.vercel.app');
}

export type DomainRejection = 'empty' | 'no_dot' | 'ip' | 'too_long' | 'format' | 'reserved';
export type NormalizedDomain = { ok: true; domain: string } | { ok: false; reason: DomainRejection };

/** The table's check constraint (custom_domains_domain_format), without the length rule. */
export const DOMAIN_FORMAT = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
export const MAX_DOMAIN_LENGTH = 253;
/** A creator can never connect one of ours, or a platform's own host. */
export const RESERVED_DOMAIN_SUFFIXES: readonly string[] = ['titilinks.com', 'vercel.app', 'vercel.com', 'supabase.co'];

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * What a creator typed → the bare hostname, or why it cannot be used. Trims,
 * lower-cases, and strips a scheme, a path / query / fragment, a port and one
 * trailing dot.
 */
export function normalizeDomain(input: string): NormalizedDomain {
  let s = (input ?? '').trim().toLowerCase();
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  s = s.split(/[/?#]/)[0];
  if (s.startsWith('[') || (s.match(/:/g) ?? []).length > 1) return { ok: false, reason: 'ip' };
  s = s.replace(/:\d*$/, '').replace(/\.$/, '');
  if (!s) return { ok: false, reason: 'empty' };
  if (s === 'localhost' || s.endsWith('.localhost')) return { ok: false, reason: 'reserved' };
  if (IPV4.test(s)) return { ok: false, reason: 'ip' };
  if (!s.includes('.')) return { ok: false, reason: 'no_dot' };
  if (s.length > MAX_DOMAIN_LENGTH) return { ok: false, reason: 'too_long' };
  for (const suffix of RESERVED_DOMAIN_SUFFIXES) {
    if (s === suffix || s.endsWith(`.${suffix}`)) return { ok: false, reason: 'reserved' };
  }
  if (!DOMAIN_FORMAT.test(s)) return { ok: false, reason: 'format' };
  return { ok: true, domain: s };
}

// ─── What Vercel says about a domain → what the creator is told ───────────────

/** The fields read from GET /v9/projects/{project}/domains/{domain}. */
export type VercelProjectDomain = {
  name?: string;
  apexName?: string;
  verified?: boolean;
  verification?: { type?: string; domain?: string; value?: string }[];
};
/** The fields read from GET /v6/domains/{domain}/config. */
export type VercelDomainConfig = {
  misconfigured?: boolean;
  recommendedIPv4?: { rank?: number; value?: string[] | string }[];
  recommendedCNAME?: { rank?: number; value?: string[] | string }[];
};
export type DnsRecord = { type: 'A' | 'CNAME' | 'TXT'; name: string; value: string };

/** Vercel's long-documented defaults, used only when a config answer carries no recommendation. */
export const FALLBACK_A = '76.76.21.21';
export const FALLBACK_CNAME = 'cname.vercel-dns.com';

/** Live = Vercel has verified the domain AND its DNS points at the project. */
export function domainIsActive(d: VercelProjectDomain | null, c: VercelDomainConfig | null): boolean {
  return d?.verified === true && c?.misconfigured === false;
}

function rankOne(list: VercelDomainConfig['recommendedIPv4']): string | null {
  if (!Array.isArray(list) || !list.length) return null;
  const best = [...list].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))[0];
  const v = Array.isArray(best.value) ? best.value[0] : best.value;
  return typeof v === 'string' && v ? v.replace(/\.$/, '') : null;
}

/** `full` as a registrar's host field under `apex`: '@' for the apex itself, else the labels before it. */
function hostUnder(full: string, apex: string): string {
  if (full === apex) return '@';
  return full.endsWith(`.${apex}`) ? full.slice(0, -(apex.length + 1)) : full;
}

/**
 * The records the creator adds at their registrar: an A record for an apex, a
 * CNAME for a subdomain, plus any TXT ownership challenge Vercel is waiting on.
 */
export function dnsRecords(domain: string, d: VercelProjectDomain | null, c: VercelDomainConfig | null): DnsRecord[] {
  const name = (d?.name ?? domain).toLowerCase();
  const apex = (d?.apexName ?? name).toLowerCase();
  const out: DnsRecord[] = [];
  if (name === apex) {
    out.push({ type: 'A', name: '@', value: rankOne(c?.recommendedIPv4) ?? FALLBACK_A });
  } else {
    out.push({ type: 'CNAME', name: hostUnder(name, apex), value: rankOne(c?.recommendedCNAME) ?? FALLBACK_CNAME });
  }
  for (const v of d?.verification ?? []) {
    if ((v.type ?? '').toUpperCase() !== 'TXT' || !v.domain || !v.value) continue;
    out.push({ type: 'TXT', name: hostUnder(v.domain.toLowerCase(), apex), value: v.value });
  }
  return out;
}
