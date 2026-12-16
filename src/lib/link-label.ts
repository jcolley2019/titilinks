// TL.POLISH.1d — what a featured link is CALLED.
//
// A link's title is optional, and two things leave it useless: an empty title,
// and a title that IS the URL. The second is what a paste into both fields
// produces — all six of mecivietnam's links landed that way on 2026-08-19,
// showing "https://www.pinterest.com/pin/1084945366506614118/" where a human
// would have written "Pinterest".
//
// The ruling: a label that IS a URL is treated exactly like an empty label —
// at render time for rows already stored, and at save time for new ones.
//
// One home for the hostname logic: labelFromUrl used to live in
// LinksEditor.tsx (FL.11) and moved here unchanged, so the editor's save
// fallback and the public render agree by construction.

/**
 * Hostname of a URL-ish string, without a leading "www." — '' when it will not
 * parse. Never throws; callers pick their own fallback.
 */
function hostnameOf(value: string | null | undefined): string {
  const raw = (value || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

// A schemeless address: "pinterest.com", "www.pinterest.com/pin/1/",
// "mecivietnam.com/". Two deliberate narrowings keep human titles safe:
//   - lower case only, so "Node.js" or "Vogue.com" reads as a name, not a paste
//   - the last segment must be a letters-only TLD, so a version-ish title
//     ("v1.2", "1.5") is never mistaken for a domain
const BARE_DOMAIN = /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/|$)/;

/** True when the label is an address rather than a name. */
export function looksLikeUrl(label: string | null | undefined): boolean {
  const v = (label || '').trim();
  // Whitespace anywhere means prose ("Read my https://blog post"), not a paste.
  if (!v || /\s/.test(v)) return false;
  try {
    const u = new URL(v);
    if (u.protocol === 'http:' || u.protocol === 'https:') return true;
  } catch {
    // Not an absolute URL — fall through to the schemeless shape.
  }
  return BARE_DOMAIN.test(v);
}

/**
 * What the visitor should read on the button. An empty label, or one that is
 * itself a URL, becomes the link's hostname; anything else is the user's own
 * title and is returned untouched. Falls back to the raw label rather than
 * ever returning nothing for a label that had content.
 */
export function displayLabel(label: string | null | undefined, url?: string | null): string {
  const original = label ?? '';
  const raw = original.trim();
  if (raw && !looksLikeUrl(raw)) return original;
  return hostnameOf(url) || hostnameOf(raw) || original;
}

/**
 * FL.11 save-time fallback: a text link with no title shows its hostname
 * rather than nothing. Unparseable input returns as typed; empty returns
 * 'Link'. Behaviour is identical to the LinksEditor-local version it replaced.
 */
export function labelFromUrl(url: string | null | undefined): string {
  const raw = (url || '').trim();
  if (!raw) return 'Link';
  return hostnameOf(raw) || raw;
}

// ── FIRST.RUN.1 — the title pulled from a pasted link ───────────────────────
// A page's own <title> is written for a browser tab: "Headline | Site name".
// On a link card the site name is noise and the whole thing is too long. This
// is the ONE cleaner; LinksEditor's applyMeta is its only caller.

const PULLED_TITLE_MAX = 60;
/** " | ", " · ", " – ", " — " or " - ": a separator only with a space each side. */
const TITLE_SEPARATOR = /(\s(?:\||·|–|—|-)\s)/;
const SECOND_LEVEL_SUFFIX = new Set(['co', 'com', 'org', 'net', 'gov', 'edu', 'ac']);

/** Letters and digits only, lower case: "Acme Corp" and "acmecorp" compare equal. */
const brandKey = (value: string): string => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** The brand label of a host: "acme" for shop.acme.com, "bigshop" for bigshop.co.uk. */
function hostBrand(url: string | null | undefined): string {
  const parts = hostnameOf(url).split('.').filter(Boolean);
  if (parts.length < 2) return '';
  const last = parts.length - 1;
  const twoPartSuffix = parts.length >= 3 && parts[last].length === 2 && SECOND_LEVEL_SUFFIX.has(parts[last - 1]);
  return parts[twoPartSuffix ? last - 2 : last - 1] || '';
}

/**
 * A pulled page title, made fit for a link card.
 * - A segment at either end that is the site's own name (the page's siteName,
 *   or the brand in its host) goes, when one of the separators above sets it off.
 * - With no siteName to go by and nothing matched, only a last " | " segment goes.
 * - Whitespace collapses; over 60 characters it is cut at a word and ends "…".
 * - A title with content never comes back empty.
 */
export function cleanPulledTitle(
  title: string | null | undefined,
  source: { siteName?: string | null; url?: string | null } = {},
): string {
  const original = (title ?? '').replace(/\s+/g, ' ').trim();
  if (!original) return '';

  const siteKey = brandKey(source.siteName ?? '');
  const hostKey = brandKey(hostBrand(source.url));
  const isSite = (segment: string) => {
    const key = brandKey(segment);
    return !!key && (key === siteKey || key === hostKey);
  };

  // Segments at even indexes, the separators that joined them at odd ones.
  const parts = original.split(TITLE_SEPARATOR);
  let start = 0;
  let end = parts.length - 1;
  let matched = false;
  while (end - start >= 2 && isSite(parts[end])) { end -= 2; matched = true; }
  while (end - start >= 2 && isSite(parts[start])) { start += 2; matched = true; }
  if (!matched && !siteKey && end - start >= 2 && parts[end - 1].trim() === '|') end -= 2;

  const cleaned = parts.slice(start, end + 1).join('').trim() || original;
  if (cleaned.length <= PULLED_TITLE_MAX) return cleaned;

  // Room for the "…": cut at the last word that fits, or mid-word when the
  // title is one unbroken run.
  const room = cleaned.slice(0, PULLED_TITLE_MAX - 1);
  const atWord = /\s/.test(cleaned[PULLED_TITLE_MAX - 1]) ? room : room.replace(/\s+\S*$/, '');
  return `${(atWord.trim() || room).replace(/[\s|·–—\-,:;]+$/, '')}…`;
}
