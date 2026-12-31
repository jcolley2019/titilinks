// LOCALE.1 — the region, prices, clock, numbers and WhatsApp numbers: pure checks.
import assert from 'node:assert/strict';
import { CURRENCIES, formatClock, readRegion, writeRegion } from '../src/lib/region.ts';
import { countryOfZone, defaultRegion } from '../src/lib/region-defaults.ts';
import { editablePrice, formatPrice, hasNoCents, menuPrice, readPrice, samplePrice, settlePrice } from '../src/lib/money.ts';
import { formatCompact, formatCount, formatPercent, localShorthand } from '../src/lib/numbers.ts';
import { formatEventTime } from '../src/lib/event-fields.ts';
import { composeWhatsAppUrl, parseWhatsAppUrl, readWhatsAppNumber, whatsAppCountry, whatsAppUrlFrom, WHATSAPP_COUNTRIES } from '../src/lib/whatsapp.ts';
import { translations } from '../src/hooks/useLanguage.tsx';

let passed = 0;
const ok = (name) => { passed += 1; console.log(`  ✓ ${name}`); };
/** A no-break space reads as a space in the lists below. */
const plain = (text) => text.replace(/\u00a0/g, ' ');

// ── Zone → country → defaults ───────────────────────────────────────────────
const START = {
  'America/Bogota': ['CO', 'COP'], 'America/Caracas': ['VE', 'USD'], 'America/Mexico_City': ['MX', 'MXN'], 'America/Tijuana': ['MX', 'MXN'],
  'America/Argentina/Buenos_Aires': ['AR', 'ARS'], 'America/Buenos_Aires': ['AR', 'ARS'], 'America/Santiago': ['CL', 'CLP'], 'America/Lima': ['PE', 'PEN'],
  'America/Sao_Paulo': ['BR', 'BRL'], 'America/Montevideo': ['UY', 'UYU'], 'America/La_Paz': ['BO', 'BOB'], 'America/Asuncion': ['PY', 'PYG'],
  'America/Guayaquil': ['EC', 'USD'], 'America/Santo_Domingo': ['DO', 'DOP'], 'America/Puerto_Rico': ['PR', 'USD'], 'America/Havana': ['CU', 'USD'],
  'America/Guatemala': ['GT', 'GTQ'], 'America/El_Salvador': ['SV', 'USD'], 'America/Tegucigalpa': ['HN', 'USD'], 'America/Managua': ['NI', 'USD'],
  'America/Costa_Rica': ['CR', 'CRC'], 'America/Panama': ['PA', 'USD'], 'America/New_York': ['US', 'USD'], 'America/Boise': ['US', 'USD'],
  'America/Indiana/Knox': ['US', 'USD'], 'Pacific/Honolulu': ['US', 'USD'], 'America/Toronto': ['CA', 'CAD'], 'Europe/Madrid': ['ES', 'EUR'], 'Atlantic/Canary': ['ES', 'EUR'],
};
for (const [zone, [country, currency]] of Object.entries(START)) {
  assert.equal(countryOfZone(zone), country, zone);
  assert.deepEqual(defaultRegion(zone, 'es'), { pageLanguage: 'es', currency, clock: '12', country }, zone);
}
assert.equal(defaultRegion('America/Bogota', 'en').pageLanguage, 'en', "the page's language is the creator's app language");
for (const zone of ['Asia/Tokyo', 'UTC', 'Etc/GMT+5', '', null, undefined, 'America/Nowhere']) {
  assert.deepEqual(defaultRegion(zone, 'en'), { pageLanguage: 'en', currency: 'USD', clock: '12' }, `unknown zone: ${zone}`);
}
ok(`${Object.keys(START).length} zones name their country and currency; Venezuela starts on USD; an unknown zone is USD, 12-hour`);

// ── The record ──────────────────────────────────────────────────────────────
{
  const theme = { look: { v: 1 }, pages: { enabled: true } };
  const region = { pageLanguage: 'es', currency: 'COP', clock: '24', country: 'CO' };
  const next = writeRegion(theme, region);
  assert.deepEqual(next, { ...theme, region });
  assert.equal('region' in theme, false, 'never mutates');
  assert.deepEqual(readRegion(next), region);
  for (const none of [null, undefined, {}, [], 'x', { region: null }, { region: [] }]) assert.equal(readRegion(none), null);
  assert.deepEqual(readRegion({ region: { pageLanguage: 'fr', currency: 'XXX', clock: 7, country: 'co' } }), { pageLanguage: 'visitor', currency: 'USD', clock: '12' }, 'each unreadable value falls back alone');
  assert.equal(CURRENCIES.join(' '), 'COP USD VES MXN ARS CLP PEN BRL UYU BOB PYG DOP GTQ CRC EUR GBP CAD AUD JPY');
  for (const lang of ['en', 'es']) for (const code of CURRENCIES) assert.ok(translations[lang][`currency.${code}`], `${lang} names ${code}`);
}
ok('the region is read and written without touching any other key; every currency has a name in both languages');

// ── Typing a price ──────────────────────────────────────────────────────────
for (const currency of CURRENCIES) {
  const whole = ['COP', 'CLP', 'PYG', 'JPY'].includes(currency);
  assert.equal(hasNoCents(currency), whole, currency);
  for (const typed of ['25.000', '25,000', '25000', '$ 25.000', '25.000,00', '25,000.00']) assert.equal(readPrice(typed, currency), 25000, `${currency} ${typed}`);
  for (const typed of ['25.5', '25,5', '25.50', '25,50']) assert.equal(readPrice(typed, currency), whole ? 26 : 25.5, `${currency} ${typed}`);
  for (const typed of ['1.250,50', '1,250.50']) assert.equal(readPrice(typed, currency), whole ? 1251 : 1250.5, `${currency} ${typed}`);
  for (const typed of ['1.250.000', '1,250,000']) assert.equal(readPrice(typed, currency), 1250000, `${currency} ${typed}`);
  for (const typed of ['', ' ', '.', ',', 'abc', '$']) assert.equal(readPrice(typed, currency), null, `${currency} nothing typed: "${typed}"`);
  // What a box shows, focused or not, reads back as the same number.
  for (const amount of [25000, 1250000, 45, whole ? 7 : 1250.5, whole ? 8 : 0.75]) {
    assert.equal(readPrice(editablePrice(amount, currency), currency), amount, `${currency} ${amount}, being edited`);
    assert.equal(readPrice(formatPrice(amount, currency), currency), amount, `${currency} ${amount}, as shown`);
  }
}
assert.equal(readPrice('0.500', 'USD'), 0.5, 'no thousands start with a zero');
assert.equal(readPrice('25.', 'USD'), 25, 'a mark still being typed');
assert.equal(settlePrice(29.99, 'COP'), 30);
ok('"25.000" and "25,000" are twenty-five thousand in every currency; one or two digits are cents; COP, CLP, PYG and JPY keep none');

// ── Showing a price ─────────────────────────────────────────────────────────
{
  const SHOWN = {
    COP: ['$ 25.000', '$ 1.251'], USD: ['$25,000.00', '$1,250.50'], VES: ['Bs. 25.000,00', 'Bs. 1.250,50'], MXN: ['$25,000.00', '$1,250.50'],
    ARS: ['$ 25.000,00', '$ 1.250,50'], CLP: ['$25.000', '$1.251'], PEN: ['S/ 25,000.00', 'S/ 1,250.50'], BRL: ['R$ 25.000,00', 'R$ 1.250,50'],
    UYU: ['$ 25.000,00', '$ 1.250,50'], BOB: ['Bs 25.000,00', 'Bs 1.250,50'], PYG: ['Gs. 25.000', 'Gs. 1.251'], DOP: ['RD$25,000.00', 'RD$1,250.50'],
    GTQ: ['Q 25,000.00', 'Q 1,250.50'], CRC: ['₡25.000,00', '₡1.250,50'], EUR: ['25.000,00 €', '1.250,50 €'], GBP: ['£25,000.00', '£1,250.50'],
    CAD: ['$25,000.00', '$1,250.50'], AUD: ['$25,000.00', '$1,250.50'], JPY: ['¥25,000', '¥1,251'],
  };
  assert.deepEqual(Object.keys(SHOWN).sort(), [...CURRENCIES].sort());
  for (const [code, [big, cents]] of Object.entries(SHOWN)) assert.deepEqual([plain(formatPrice(25000, code)), plain(formatPrice(1250.5, code))], [big, cents], code);
  assert.deepEqual([plain(formatPrice(250, 'MXN')), plain(formatPrice(25, 'EUR'))], ['$250.00', '25,00 €']);
  // US dollars: byte for byte what the page printed before.
  const before = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  for (const amount of [0, 5, 5.5, 29.99, 1000, 25000, 1234567.891]) assert.equal(formatPrice(amount, 'USD'), before.format(amount));
  assert.equal(formatPrice(12, null), '$12.00', 'no currency: dollars');
  // Menu lines: no decimals when whole.
  assert.deepEqual([[45, 'USD'], [5.5, 'USD'], [25000, 'COP'], [250, 'MXN'], [12.5, 'EUR'], [12, 'EUR']].map(([n, c]) => plain(menuPrice(n, c))), ['$45', '$5.50', '$ 25.000', '$250', '12,50 €', '12 €']);
  assert.deepEqual([samplePrice('COP', 'price'), samplePrice('USD', 'price'), samplePrice('EUR', 'compare')], ['25.000', '29.99', '39,99']);
}
ok('each currency is written its own country\'s way; US dollars exactly as before; a whole menu price has no decimals');

// ── The clock ───────────────────────────────────────────────────────────────
{
  const at = (h, m, lang, clock) => plain(formatClock(h, m, lang, clock));
  assert.deepEqual([[0, 5], [7, 0], [12, 0], [20, 0]].map(([h, m]) => at(h, m, 'en', '12')), ['12:05 am', '7:00 am', '12:00 pm', '8:00 pm']);
  assert.deepEqual([[0, 5], [7, 0], [12, 0], [20, 0]].map(([h, m]) => at(h, m, 'es', '12')), ['12:05 a. m.', '7:00 a. m.', '12:00 p. m.', '8:00 p. m.']);
  for (const lang of ['en', 'es']) assert.deepEqual([[0, 5], [7, 0], [20, 0]].map(([h, m]) => at(h, m, lang, '24')), ['0:05', '7:00', '20:00']);
  const eight = { y: 2026, mo: 3, d: 14, h: 20, mi: 0, hasTime: true };
  assert.deepEqual([['en', '12'], ['es', '12'], ['en', '24'], ['es', '24']].map(([l, c]) => formatEventTime(eight, l, c).replace(/\s/g, ' ')), ['8:00 PM', '8:00 p. m.', '20:00', '20:00']);
}
ok('8:00 pm / 8:00 p. m. on the 12-hour clock, 20:00 in both languages on the 24-hour one');

// ── Counts ──────────────────────────────────────────────────────────────────
assert.deepEqual([12480, 1204, 842].map((n) => formatCount(n, 'es')), ['12.480', '1.204', '842']);
assert.deepEqual([formatCount(12480, 'en'), formatCount(12480, 'en', true)], ['12480', '12,480']);
assert.deepEqual([plain(formatPercent('25.2', 'es')), formatPercent('25.2', 'en'), plain(formatPercent(48, 'es'))], ['25,2 %', '25.2%', '48 %']);
assert.deepEqual([950, 1200, 12000, 1200000, 12000000].map((n) => plain(formatCompact(n, 'es'))), ['950', '1,2 K', '12 K', '1,2 M', '12 M']);
assert.deepEqual([950, 1200, 12000, 1200000, 12000000].map((n) => formatCompact(n, 'en')), ['950', '1.2K', '12K', '1.2M', '12M']);
assert.equal(plain(localShorthand('128K', 'es')), '128 K');
ok('counts and percentages: 12.480, 25,2 % and 1,2 M in Spanish; English as it was');

// ── WhatsApp numbers ────────────────────────────────────────────────────────
{
  const read = (raw, iso) => { const r = readWhatsAppNumber(raw, iso); return `${r.iso} ${r.number}`; };
  assert.equal(read('0414 123 4567', 'VE'), 'VE 4141234567', 'the leading 0 is dropped');
  assert.equal(read('0414-123 4567', 'VE'), 'VE 4141234567');
  assert.equal(read('+57 300 123 4567', 'CO'), 'CO 3001234567', 'the code is not given twice');
  assert.equal(read('573001234567', 'CO'), 'CO 3001234567');
  assert.equal(read('+58 0414 123 4567', 'VE'), 'VE 4141234567', 'a 0 after the code');
  assert.equal(read('0058 414 123 4567', 'VE'), 'VE 4141234567');
  assert.equal(read('+58 414 123 4567', 'CO'), 'VE 4141234567', 'a pasted number names its country');
  assert.equal(read('300 123 4567', 'CO'), 'CO 3001234567');
  assert.equal(read('55 99999 9999', 'BR'), 'BR 55999999999', "Brazil's area 55 is not its country code");
  assert.equal(read('+44 7400 123456', 'GB'), 'GB 7400123456');
  assert.equal(read('300', 'CO'), 'CO 300', 'a number still being typed is left alone');
  assert.equal(read('', 'CO'), 'CO ');
  // The four countries this brief adds, each both ways of writing it.
  for (const [iso, code, national] of [['DO', '1', '8092345678'], ['PR', '1', '7872345678'], ['CU', '53', '51234567'], ['NI', '505', '81234567']]) {
    assert.equal(read(national, iso), `${iso} ${national}`);
    assert.equal(read(`+${code}${national}`, iso), `${iso} ${national}`);
    assert.equal(read(`+${code}${national}`, 'CO'), `${iso} ${national}`, `${iso} from another country's page`);
    assert.deepEqual(parseWhatsAppUrl(`https://wa.me/${code}${national}`, 'CO'), { iso, dial: code, number: national, message: '' });
  }
  // Every sample is a number its own country can have, and survives the round trip.
  for (const c of WHATSAPP_COUNTRIES) {
    const { iso, number } = readWhatsAppNumber(c.sample, c.iso);
    assert.equal(iso, c.iso, `${c.iso} sample`);
    assert.ok(number.length >= c.digits[0] && number.length <= c.digits[1], `${c.iso} sample length`);
    assert.equal(parseWhatsAppUrl(composeWhatsAppUrl(c.dial, number, ''), c.iso).number, number);
    assert.equal(parseWhatsAppUrl(composeWhatsAppUrl(c.dial, number, ''), c.iso).iso, c.iso);
  }
  assert.equal(composeWhatsAppUrl('58', '0414 123 4567', ''), 'https://wa.me/584141234567');
  // The social icons' door: the same reader; a number from an unlisted country is linked as typed.
  assert.deepEqual([['0414 123 4567', 'VE'], ['+57 300 123 4567', 'CO'], ['300 123 4567', 'CO'], ['+49 1512 3456789', 'CO'], ['573001234567', 'US']].map(([raw, iso]) => whatsAppUrlFrom(raw, iso)),
    ['https://wa.me/584141234567', 'https://wa.me/573001234567', 'https://wa.me/573001234567', 'https://wa.me/4915123456789', 'https://wa.me/573001234567']);
  assert.deepEqual([whatsAppCountry('VE', 'es'), whatsAppCountry('CO', 'en'), whatsAppCountry(undefined, 'es'), whatsAppCountry(null, 'en')], ['VE', 'CO', 'CO', 'US']);
}
ok(`WhatsApp: no leading 0, no doubled code, ${WHATSAPP_COUNTRIES.length} countries, and the page's region picks the first one`);

console.log(`\n${passed} region checks passed`);
