// LOCALE.1 — a page's region: the language of its built-in words, the currency
// new prices start on, and the clock its times are written in.
//
//   theme_json.region = {
//     pageLanguage: 'es' | 'en' | 'visitor',   // 'visitor' = each visitor's own
//     currency:     'COP',                     // one of CURRENCIES
//     clock:        '12' | '24',
//     country:      'CO',                      // where the owner was when it was first set; may be absent
//   }
//
// This module is the one reader and writer of that key. Pure: no React, no
// network, no clock. The defaults for a page that has none are worked out in
// region-defaults.ts. Unit-tested by scripts/region.test.mjs.

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

export type PageLanguage = 'es' | 'en' | 'visitor';
export type Clock = '12' | '24';

/** The currencies a price can be in, in the order the lists show them. */
export const CURRENCIES = [
  'COP', 'USD', 'VES', 'MXN', 'ARS', 'CLP', 'PEN', 'BRL', 'UYU', 'BOB',
  'PYG', 'DOP', 'GTQ', 'CRC', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY',
] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];
export const isCurrency = (v: unknown): v is CurrencyCode => (CURRENCIES as readonly unknown[]).includes(v);

export interface Region {
  pageLanguage: PageLanguage;
  currency: CurrencyCode;
  clock: Clock;
  /** ISO 3166 country. The currency cannot stand in for it: Venezuela starts on USD. */
  country?: string;
}

/** The page's saved region; null when it has none. A value that cannot be read
 *  falls back on its own (visitor's language, USD, 12-hour), never the whole record. */
export function readRegion(themeJson: unknown): Region | null {
  const saved = isObj(themeJson) ? themeJson.region : null;
  if (!isObj(saved)) return null;
  return {
    pageLanguage: saved.pageLanguage === 'es' || saved.pageLanguage === 'en' ? saved.pageLanguage : 'visitor',
    currency: isCurrency(saved.currency) ? saved.currency : 'USD',
    clock: saved.clock === '24' ? '24' : '12',
    ...(typeof saved.country === 'string' && /^[A-Z]{2}$/.test(saved.country) ? { country: saved.country } : {}),
  };
}

/** theme_json with this region and every other key kept. Never mutates. */
export function writeRegion(themeJson: unknown, region: Region): Obj {
  return { ...(isObj(themeJson) ? themeJson : {}), region: { ...region } };
}

/** A time of day: "8:00 pm" in English, "8:00 p. m." in Spanish, "20:00" in both on the 24-hour clock. */
export function formatClock(hour: number, minute: number, language: string, clock: Clock): string {
  const mm = String(minute).padStart(2, '0');
  if (clock === '24') return `${hour}:${mm}`;
  const time = `${hour % 12 === 0 ? 12 : hour % 12}:${mm}`;
  if (language === 'es') return `${time}\u00a0${hour < 12 ? 'a' : 'p'}.\u00a0m.`;
  return `${time} ${hour < 12 ? 'am' : 'pm'}`;
}
