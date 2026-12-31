// LOCALE.1 — the region a page starts on, worked out from its OWNER's device
// (never a visitor's): the browser's time zone gives the country, the country
// gives the currency. Pure; apart from region.ts so that a visitor's page does
// not download the zone table. Unit-tested by scripts/region.test.mjs.

import type { CurrencyCode, Region } from '@/lib/region';

// Zone names after 'America/' unless they carry a '/' of their own at the front.
const ZONES: Record<string, string> = {
  CO: 'Bogota',
  VE: 'Caracas',
  MX: 'Mexico_City Cancun Merida Monterrey Matamoros Chihuahua Ciudad_Juarez Ojinaga Mazatlan Bahia_Banderas Hermosillo Tijuana Ensenada Santa_Isabel',
  AR: 'Buenos_Aires Catamarca Cordoba Jujuy Mendoza Rosario',
  CL: 'Santiago Punta_Arenas Coyhaique /Pacific/Easter',
  PE: 'Lima',
  BR: 'Sao_Paulo Araguaina Bahia Belem Boa_Vista Campo_Grande Cuiaba Eirunepe Fortaleza Maceio Manaus Noronha Porto_Acre Porto_Velho Recife Rio_Branco Santarem',
  UY: 'Montevideo',
  BO: 'La_Paz',
  PY: 'Asuncion',
  EC: 'Guayaquil /Pacific/Galapagos',
  DO: 'Santo_Domingo',
  PR: 'Puerto_Rico',
  CU: 'Havana',
  GT: 'Guatemala',
  SV: 'El_Salvador',
  HN: 'Tegucigalpa',
  NI: 'Managua',
  CR: 'Costa_Rica',
  PA: 'Panama',
  US: 'New_York Detroit Louisville Indianapolis Fort_Wayne Knox_IN Chicago Menominee Denver Boise Phoenix Shiprock Los_Angeles Anchorage Juneau Sitka Metlakatla Yakutat Nome Adak Atka /Pacific/Honolulu',
  CA: 'Toronto Montreal Vancouver Edmonton Winnipeg Halifax St_Johns Regina Moncton Glace_Bay Goose_Bay Iqaluit Pangnirtung Rankin_Inlet Resolute Cambridge_Bay Inuvik Yellowknife Whitehorse Dawson Dawson_Creek Fort_Nelson Creston Swift_Current Atikokan Thunder_Bay Nipigon Rainy_River Blanc-Sablon Coral_Harbour',
  ES: '/Europe/Madrid /Atlantic/Canary /Africa/Ceuta',
};
const COUNTRY_OF = new Map(
  Object.entries(ZONES).flatMap(([country, zones]) =>
    zones.split(' ').map((zone): [string, string] => [zone.startsWith('/') ? zone.slice(1) : `America/${zone}`, country])),
);
// Families of zones that belong to one country.
const FAMILIES: ReadonlyArray<readonly [prefix: string, country: string]> = [
  ['America/Argentina/', 'AR'], ['America/Indiana/', 'US'], ['America/Kentucky/', 'US'], ['America/North_Dakota/', 'US'],
  ['US/', 'US'], ['Canada/', 'CA'], ['Mexico/', 'MX'], ['Brazil/', 'BR'], ['Chile/', 'CL'],
];

/** 'America/Bogota' → 'CO'; null for a zone the table does not know. */
export function countryOfZone(timeZone: string | null | undefined): string | null {
  if (!timeZone) return null;
  return COUNTRY_OF.get(timeZone) ?? FAMILIES.find(([prefix]) => timeZone.startsWith(prefix))?.[1] ?? null;
}

// Every country not named here starts on US dollars: Venezuela by choice, and
// those whose own currency is the dollar or is not in the list.
const CURRENCY_OF: Record<string, CurrencyCode> = {
  CO: 'COP', MX: 'MXN', AR: 'ARS', CL: 'CLP', PE: 'PEN', BR: 'BRL', UY: 'UYU', BO: 'BOB',
  PY: 'PYG', DO: 'DOP', GT: 'GTQ', CR: 'CRC', ES: 'EUR', CA: 'CAD',
};

/** What a page with no region starts on. */
export function defaultRegion(timeZone: string | null | undefined, appLanguage: 'en' | 'es'): Region {
  const country = countryOfZone(timeZone);
  return {
    pageLanguage: appLanguage,
    currency: (country && CURRENCY_OF[country]) || 'USD',
    clock: '12',
    ...(country ? { country } : {}),
  };
}
