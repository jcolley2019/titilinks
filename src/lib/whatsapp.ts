// WA.1 — WhatsApp deep-link builder (pure core).
//
// wa.me links require an EXACT international number (dial code + national
// number, digits only) and a URL-encoded prefill message. Hand-editing that is
// a foot-gun, so LinksEditor swaps the raw URL field for a three-field builder.
// This module owns the compose/parse/detect truth so the editor UI and its spec
// share one implementation — the predicate that swaps the field in the app is
// the same predicate the test pins.
import { platformFromUrl } from './platform-from-url';

export interface CountryCode {
  /** ISO 3166-1 alpha-2 — the stable, unique option key. */
  iso: string;
  /** International dial code, digits only (no '+'). */
  dial: string;
  /** Flag emoji. */
  flag: string;
  /** Fallback country name; screens show countryName(). */
  name: string;
  /** How many digits a number has after the dial code: fewest, most. */
  digits: readonly [number, number];
  /** A made-up mobile number, written the way the country writes one. */
  sample: string;
}

// 24 curated codes, Latin America first (the app's core audience), then a few
// broadly-useful picks. No dial code here is a prefix of another, so the
// round-trip split below is unambiguous. US, CA, DO and PR share +1: the
// Dominican and Puerto Rican area codes tell those two apart, and US/CA compose
// to the same URL.
export const WHATSAPP_COUNTRIES: CountryCode[] = [
  { iso: 'CO', dial: '57', flag: '🇨🇴', name: 'Colombia', digits: [10, 10], sample: '300 123 4567' },
  { iso: 'MX', dial: '52', flag: '🇲🇽', name: 'México', digits: [10, 11], sample: '55 1234 5678' },
  { iso: 'AR', dial: '54', flag: '🇦🇷', name: 'Argentina', digits: [10, 11], sample: '9 11 2345 6789' },
  { iso: 'CL', dial: '56', flag: '🇨🇱', name: 'Chile', digits: [9, 9], sample: '9 6123 4567' },
  { iso: 'PE', dial: '51', flag: '🇵🇪', name: 'Perú', digits: [9, 9], sample: '912 345 678' },
  { iso: 'EC', dial: '593', flag: '🇪🇨', name: 'Ecuador', digits: [9, 9], sample: '99 123 4567' },
  { iso: 'VE', dial: '58', flag: '🇻🇪', name: 'Venezuela', digits: [10, 10], sample: '414 123 4567' },
  { iso: 'BR', dial: '55', flag: '🇧🇷', name: 'Brasil', digits: [10, 11], sample: '11 91234 5678' },
  { iso: 'BO', dial: '591', flag: '🇧🇴', name: 'Bolivia', digits: [8, 8], sample: '7123 4567' },
  { iso: 'PY', dial: '595', flag: '🇵🇾', name: 'Paraguay', digits: [9, 9], sample: '961 456 789' },
  { iso: 'UY', dial: '598', flag: '🇺🇾', name: 'Uruguay', digits: [8, 8], sample: '94 231 234' },
  { iso: 'DO', dial: '1', flag: '🇩🇴', name: 'República Dominicana', digits: [10, 10], sample: '809 234 5678' },
  { iso: 'PR', dial: '1', flag: '🇵🇷', name: 'Puerto Rico', digits: [10, 10], sample: '787 234 5678' },
  { iso: 'CU', dial: '53', flag: '🇨🇺', name: 'Cuba', digits: [8, 8], sample: '5123 4567' },
  { iso: 'GT', dial: '502', flag: '🇬🇹', name: 'Guatemala', digits: [8, 8], sample: '5123 4567' },
  { iso: 'CR', dial: '506', flag: '🇨🇷', name: 'Costa Rica', digits: [8, 8], sample: '8312 3456' },
  { iso: 'PA', dial: '507', flag: '🇵🇦', name: 'Panamá', digits: [8, 8], sample: '6123 4567' },
  { iso: 'SV', dial: '503', flag: '🇸🇻', name: 'El Salvador', digits: [8, 8], sample: '7012 3456' },
  { iso: 'HN', dial: '504', flag: '🇭🇳', name: 'Honduras', digits: [8, 8], sample: '9123 4567' },
  { iso: 'NI', dial: '505', flag: '🇳🇮', name: 'Nicaragua', digits: [8, 8], sample: '8123 4567' },
  { iso: 'ES', dial: '34', flag: '🇪🇸', name: 'España', digits: [9, 9], sample: '612 345 678' },
  { iso: 'US', dial: '1', flag: '🇺🇸', name: 'United States', digits: [10, 10], sample: '201 555 0123' },
  { iso: 'CA', dial: '1', flag: '🇨🇦', name: 'Canada', digits: [10, 10], sample: '506 234 5678' },
  { iso: 'GB', dial: '44', flag: '🇬🇧', name: 'United Kingdom', digits: [10, 10], sample: '7400 123 456' },
];

/** The country's name in the app language, from the browser. */
export function countryName(c: Pick<CountryCode, 'iso' | 'name'>, language: string): string {
  try {
    return new Intl.DisplayNames([language], { type: 'region' }).of(c.iso) ?? c.name;
  } catch {
    return c.name;
  }
}

/** Where there is no region to go by: Colombia (+57) in a Spanish session, US (+1) otherwise. */
export const WA_DEFAULT_ISO_ES = 'CO';
export const WA_DEFAULT_ISO_EN = 'US';

/** The country a new number starts on: the page's region (LOCALE.1); the app
 *  language only when the page has none, or one this list does not carry. */
export function whatsAppCountry(regionCountry: string | null | undefined, language: string): string {
  if (WHATSAPP_COUNTRIES.some((c) => c.iso === regionCountry)) return regionCountry!;
  return language === 'es' ? WA_DEFAULT_ISO_ES : WA_DEFAULT_ISO_EN;
}

function countryByIso(iso: string): CountryCode {
  return WHATSAPP_COUNTRIES.find((c) => c.iso === iso) ?? WHATSAPP_COUNTRIES[0];
}

/** The two +1 countries whose area codes are their own. */
const AREA_ISO: ReadonlyArray<readonly [RegExp, string]> = [[/^(809|829|849)/, 'DO'], [/^(787|939)/, 'PR']];

const fits = (country: CountryCode, national: string) =>
  national.length >= country.digits[0] && national.length <= country.digits[1];
const withoutZeros = (digits: string) => digits.replace(/^0+/, '');

/** International digits → the country and the number after its code; null when
 *  no listed code starts them. `preferred` breaks the +1 tie. */
function splitDialCode(digits: string, preferred: CountryCode): { country: CountryCode; national: string } | null {
  // Longest dial-prefix wins (e.g. +593 before +58), so a 3-digit code is never
  // shadowed by a 2-digit one.
  const byLen = [...WHATSAPP_COUNTRIES].sort((a, b) => b.dial.length - a.dial.length);
  const found = byLen.find((c) => digits.startsWith(c.dial));
  if (!found) return null;
  const national = digits.slice(found.dial.length);
  if (found.dial !== '1') return { country: found, national };
  const area = AREA_ISO.find(([code]) => code.test(national))?.[1];
  const shared = area ?? (preferred.dial === '1' && !AREA_ISO.some(([, iso]) => iso === preferred.iso) ? preferred.iso : 'US');
  return { country: countryByIso(shared), national };
}

/**
 * LOCALE.1 — the one reader of a typed or pasted WhatsApp number. Gives the
 * country it belongs to and the digits that follow that country's code:
 *   "0414 123 4567" under VE   → VE 4141234567 (the leading 0 is not dialled)
 *   "+57 300 123 4567" under CO → CO 3001234567 (the code is not given twice)
 *   "+58 414 123 4567" under CO → VE 4141234567 (the number names its country)
 * A number that fits nothing is kept as typed under the selected country.
 */
export function readWhatsAppNumber(raw: string, iso: string): { iso: string; number: string } {
  const selected = countryByIso(iso);
  const text = (raw || '').trim();
  const digits = text.replace(/\D/g, '');
  const bare = withoutZeros(digits);
  const international = /^\D*\+/.test(text) || digits.startsWith('00');
  if (!international && fits(selected, bare)) return { iso, number: bare };

  if (bare.startsWith(selected.dial)) {
    const national = withoutZeros(bare.slice(selected.dial.length));
    if (fits(selected, national)) {
      const area = selected.dial === '1' ? AREA_ISO.find(([code]) => code.test(national))?.[1] : undefined;
      return { iso: area ?? iso, number: national };
    }
  }
  const split = splitDialCode(bare, selected);
  const national = split && withoutZeros(split.national);
  if (split && national && (fits(split.country, national) || /^\D*\+/.test(text))) return { iso: split.country.iso, number: national };
  return { iso, number: bare };
}

/** The wa.me link for a number typed on its own (the social icons). One that fits
 *  no listed country is linked digit for digit: it may be from any other one. */
export function whatsAppUrlFrom(raw: string, iso: string): string {
  const read = readWhatsAppNumber(raw, iso);
  const country = countryByIso(read.iso);
  if (fits(country, read.number)) return composeWhatsAppUrl(country.dial, read.number, '');
  return `https://wa.me/${withoutZeros((raw || '').replace(/\D/g, ''))}`;
}

/**
 * The predicate that swaps LinksEditor's raw URL field for the builder. True
 * when the item's platform resolves to WhatsApp (wa.me / whatsapp.com hosts) or
 * the URL is an explicit wa.me deep link — matching the task's exact wording.
 */
export function isWhatsAppUrl(url: string | null | undefined): boolean {
  const raw = (url || '').trim();
  if (!raw) return false;
  return platformFromUrl(raw) === 'WhatsApp' || /^https:\/\/wa\.me\//i.test(raw);
}

/**
 * Compose the canonical wa.me deep link. The dial code is prepended to the
 * national number ONLY when a number is present, so an empty number yields a
 * bare `https://wa.me/` (matching the preset-seeded links). `?text=` is omitted
 * when the message is empty; otherwise the message is URL-encoded exactly. A
 * 0 after the country code is never dialled, so it is dropped (LOCALE.1).
 */
export function composeWhatsAppUrl(dial: string, number: string, message: string): string {
  const cc = (dial || '').replace(/\D/g, '');
  const digits = withoutZeros((number || '').replace(/\D/g, ''));
  const base = 'https://wa.me/' + (digits ? cc + digits : '');
  const text = (message || '').trim();
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export interface ParsedWhatsApp {
  /** Resolved country (default when the dial code is absent or unknown). */
  iso: string;
  /** Dial code digits of the resolved country. */
  dial: string;
  /** National number digits (empty when the link carries no number). */
  number: string;
  /** Decoded prefill message (empty when the link carries none). */
  message: string;
}

/**
 * Parse a wa.me URL back into the three builder fields. A missing number →
 * empty phone field under `defaultIso`; the `?text=` param is decoded into the
 * message. The dial code is split off by longest known-prefix match, so a
 * composed `wa.me/573001234567` round-trips to { CO, '3001234567' }.
 */
export function parseWhatsAppUrl(url: string | null | undefined, defaultIso: string): ParsedWhatsApp {
  const fallback = countryByIso(defaultIso);
  const raw = (url || '').trim();
  let numDigits = '';
  let message = '';
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    numDigits = u.pathname.replace(/\D/g, '');
    const text = u.searchParams.get('text'); // URLSearchParams already decodes
    if (text) message = text;
  } catch {
    // Best-effort fallback for an unparseable string.
    const nm = raw.match(/wa\.me\/(\d*)/i);
    if (nm) numDigits = nm[1];
    const tm = raw.match(/[?&]text=([^&]*)/i);
    if (tm) {
      try {
        message = decodeURIComponent(tm[1].replace(/\+/g, ' '));
      } catch {
        message = tm[1];
      }
    }
  }

  if (!numDigits) {
    return { iso: fallback.iso, dial: fallback.dial, number: '', message };
  }
  const split = splitDialCode(numDigits, fallback);
  if (split) return { iso: split.country.iso, dial: split.country.dial, number: split.national, message };
  // Unknown dial code: keep the whole number under the default country.
  return { iso: fallback.iso, dial: fallback.dial, number: numDigits, message };
}
