// STOREFRONT.LOOK.1 — unit checks for src/lib/business-hours.ts: reading and
// writing a page's opening hours, whether it is open at a pinned instant (in the
// business's time zone, whatever the visitor's), the tag's words, the list's
// rows, in English and in Spanish. Runner: tsx, wired into
// `npm run guard`. No DB, no React, no network; every clock is pinned.
//   npx tsx scripts/business-hours.test.mjs
//
// The expected words are written out from the brief, not read from the module.

import assert from 'node:assert/strict';
import {
  browserTimeZone,
  defaultBusinessHours,
  formatTime,
  hoursRows,
  openStatus,
  readBusinessHours,
  statusWords,
  writeBusinessHours,
  zoneName,
  zonedNow,
} from '../src/lib/business-hours';
import { translations } from '../src/hooks/useLanguage';

let passed = 0;
/** A no-break space (inside "p. m.") reads as a space here. */
const plain = (text) => text.replace(/\u00a0/g, ' ');
const ok = (m) => { passed++; console.log('ok - ' + m); };
const T = { en: (key) => translations.en[key], es: (key) => translations.es[key] };
const tag = (hours, now, lang) => { const w = statusWords(openStatus(hours, now), T[lang], lang); return plain(w.tail ? `${w.head} · ${w.tail}` : w.head); };

// Monday to Friday 7:00 to 20:00, Saturday 8:00 to 20:00, Sunday closed. Boise is UTC-7 in winter.
const WEEK = [['07:00', '20:00'], ['07:00', '20:00'], ['07:00', '20:00'], ['07:00', '20:00'], ['07:00', '20:00'], ['08:00', '20:00'], null];
const CAFE = { tz: 'America/Boise', days: WEEK };
const at = (iso) => new Date(iso);

// ── Reading and writing ─────────────────────────────────────────────────────
assert.deepEqual(readBusinessHours({ businessHours: CAFE }), CAFE);
for (const bad of [undefined, null, {}, { businessHours: null }, { businessHours: { tz: 'America/Boise' } }, { businessHours: { tz: 'Mars/Olympus', days: WEEK } },
  { businessHours: { tz: 'America/Boise', days: WEEK.slice(0, 6) } }, { businessHours: { tz: 'America/Boise', days: [['7', '20'], null, null, null, null, null, null] } },
  { businessHours: { tz: 'America/Boise', days: [['25:00', '26:00'], null, null, null, null, null, null] } }]) {
  assert.equal(readBusinessHours(bad), null, `not hours: ${JSON.stringify(bad)}`);
}
{
  const theme = { a: 1, look: { v: 1 } };
  const written = writeBusinessHours(theme, CAFE);
  assert.deepEqual(written, { a: 1, look: { v: 1 }, businessHours: CAFE });
  assert.deepEqual(theme, { a: 1, look: { v: 1 } }, 'the theme is not mutated');
  assert.deepEqual(writeBusinessHours(written, null), theme, 'null removes the hours and keeps every other key');
  assert.deepEqual(defaultBusinessHours('America/Bogota'), { tz: 'America/Bogota', days: [['09:00', '18:00'], ['09:00', '18:00'], ['09:00', '18:00'], ['09:00', '18:00'], ['09:00', '18:00'], ['09:00', '18:00'], null] });
  assert.equal(typeof browserTimeZone(), 'string');
  assert.equal(zoneName('America/Boise', 'en'), 'Mountain Time');
  assert.equal(zoneName('America/Boise', 'es'), 'hora de las Montañas Rocosas');
  // No name for it: a zone with only a GMT offset, or one the browser refuses, is named by its city.
  assert.equal(zoneName('UTC', 'en'), 'UTC');
  assert.equal(zoneName('Nowhere/Mexico_City', 'es'), 'Mexico City');
}
ok('hours are read only when whole (a zone, seven days, real times), written by value, and start as Monday to Saturday 9:00 am to 6:00 pm');

// ── The clock is the business's, not the visitor's ──────────────────────────
// Saturday 28 February 2026, 19:00 UTC: noon on Saturday in Boise, 04:00 on Sunday in Tokyo.
assert.deepEqual(zonedNow(at('2026-02-28T19:00:00Z'), 'America/Boise'), { day: 5, minutes: 12 * 60 });
assert.deepEqual(zonedNow(at('2026-02-28T19:00:00Z'), 'Asia/Tokyo'), { day: 6, minutes: 4 * 60 });
assert.deepEqual(zonedNow(at('2026-03-02T06:30:00Z'), 'America/Boise'), { day: 6, minutes: 23 * 60 + 30 }, 'midnight is hour 0, and Sunday is day 6');
{
  // A visitor in another time zone: the process's own zone changes nothing.
  const saved = process.env.TZ;
  const seen = [];
  for (const zone of ['Asia/Tokyo', 'Europe/Madrid', 'America/Boise', 'UTC']) {
    process.env.TZ = zone;
    seen.push(tag(CAFE, at('2026-02-28T19:00:00Z'), 'en'));
  }
  if (saved === undefined) delete process.env.TZ; else process.env.TZ = saved;
  assert.deepEqual(seen, Array(4).fill('Open now · closes 8:00 pm'));
}
ok('the day and the minute are read in the business time zone; a visitor elsewhere sees the same tag');

// ── Open, closed, later today, another day ──────────────────────────────────
const CASES = [
  // Saturday noon in Boise: open.
  ['2026-02-28T19:00:00Z', 'Open now · closes 8:00 pm', 'Abierto ahora · cierra 8:00 p. m.'],
  // Saturday 6:30 am: opens later today.
  ['2026-02-28T13:30:00Z', 'Closed · opens 8:00 am', 'Cerrado · abre 8:00 a. m.'],
  // Friday 9:00 pm: opens tomorrow, so the time.
  ['2026-02-28T04:00:00Z', 'Closed · opens 8:00 am', 'Cerrado · abre 8:00 a. m.'],
  // Saturday 8:00 pm exactly: closed; Sunday is closed, so the day it opens.
  ['2026-03-01T03:00:00Z', 'Closed · opens Monday', 'Cerrado · abre el lunes'],
  // Sunday noon (closed all day): tomorrow, so the time.
  ['2026-03-01T19:00:00Z', 'Closed · opens 7:00 am', 'Cerrado · abre 7:00 a. m.'],
  // Monday 7:00 am exactly: open.
  ['2026-03-02T14:00:00Z', 'Open now · closes 8:00 pm', 'Abierto ahora · cierra 8:00 p. m.'],
];
for (const [iso, en, es] of CASES) {
  assert.equal(tag(CAFE, at(iso), 'en'), en, `${iso} en`);
  assert.equal(tag(CAFE, at(iso), 'es'), es, `${iso} es`);
}
assert.deepEqual(openStatus(CAFE, at('2026-02-28T13:30:00Z')), { open: false, at: '08:00', day: 5, daysAway: 0 });
assert.deepEqual(openStatus(CAFE, at('2026-03-01T03:00:00Z')), { open: false, at: '07:00', day: 0, daysAway: 2 });
ok('open, closed, opens later today, opens tomorrow (the time) and opens another day (the day), in both languages');

// Every other day named.
{
  const only = (day) => ({ tz: 'UTC', days: Array.from({ length: 7 }, (_, i) => (i === day ? ['10:00', '12:00'] : null)) });
  const EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const ES = ['el lunes', 'el martes', 'el miércoles', 'el jueves', 'el viernes', 'el sábado', 'el domingo'];
  // Sunday 1 March 2026 13:00 UTC: after hours on Sunday. Sunday itself is a week away.
  for (let day = 1; day < 7; day++) {
    assert.equal(tag(only(day), at('2026-03-01T13:00:00Z'), 'en'), `Closed · opens ${EN[day]}`);
    assert.equal(tag(only(day), at('2026-03-01T13:00:00Z'), 'es'), `Cerrado · abre ${ES[day]}`);
  }
  assert.equal(tag(only(0), at('2026-03-01T13:00:00Z'), 'en'), 'Closed · opens 10:00 am', 'Monday is tomorrow: the time');
  assert.equal(tag(only(6), at('2026-03-01T13:00:00Z'), 'en'), 'Closed · opens Sunday', 'the same day next week is named');
  assert.equal(tag(only(6), at('2026-03-01T13:00:00Z'), 'es'), 'Cerrado · abre el domingo');
}
ok('each day of the week is named in both languages');

// ── Past midnight ───────────────────────────────────────────────────────────
{
  // Friday and Saturday 6:00 pm to 2:00 am, in UTC.
  const BAR = { tz: 'UTC', days: [null, null, null, null, ['18:00', '02:00'], ['18:00', '02:00'], null] };
  assert.equal(tag(BAR, at('2026-02-27T23:30:00Z'), 'en'), 'Open now · closes 2:00 am', 'Friday 11:30 pm');
  assert.equal(tag(BAR, at('2026-02-28T01:30:00Z'), 'en'), 'Open now · closes 2:00 am', 'Saturday 1:30 am is still Friday night');
  assert.equal(tag(BAR, at('2026-02-28T01:30:00Z'), 'es'), 'Abierto ahora · cierra 2:00 a. m.');
  assert.equal(tag(BAR, at('2026-02-28T02:00:00Z'), 'en'), 'Closed · opens 6:00 pm', 'Saturday 2:00 am: closed until tonight');
  assert.equal(tag(BAR, at('2026-03-01T01:00:00Z'), 'en'), 'Open now · closes 2:00 am', 'Sunday 1:00 am is Saturday night, though Sunday is closed');
  assert.equal(tag(BAR, at('2026-03-01T03:00:00Z'), 'en'), 'Closed · opens Friday');
  assert.equal(tag(BAR, at('2026-03-01T03:00:00Z'), 'es'), 'Cerrado · abre el viernes');
  // Open around the clock: opens and closes at the same time.
  const ALWAYS = { tz: 'UTC', days: Array(7).fill(['00:00', '00:00']) };
  assert.equal(openStatus(ALWAYS, at('2026-03-01T13:00:00Z')).open, true);
}
ok('hours that run past midnight belong to the day they started');

// ── Closed all week, and no hours ───────────────────────────────────────────
{
  const NEVER = { tz: 'UTC', days: Array(7).fill(null) };
  assert.deepEqual(openStatus(NEVER, at('2026-03-01T13:00:00Z')), { open: false, at: null, day: null, daysAway: null });
  assert.equal(tag(NEVER, at('2026-03-01T13:00:00Z'), 'en'), 'Closed');
  assert.equal(tag(NEVER, at('2026-03-01T13:00:00Z'), 'es'), 'Cerrado');
  assert.deepEqual(hoursRows(NEVER, T.en, 'en'), [{ label: 'Monday to Sunday', hours: 'Closed', today: false }]);
  // No hours saved: there is nothing to make a tag or a list from.
  assert.equal(readBusinessHours({}), null);
}
ok('closed every day says only "Closed"; no saved hours is no hours at all');

// ── The list: runs of days ──────────────────────────────────────────────────
{
  const now = at('2026-02-28T19:00:00Z'); // Saturday in Boise
  assert.deepEqual(hoursRows(CAFE, T.en, 'en', now), [
    { label: 'Monday to Friday', hours: '7:00 am – 8:00 pm', today: false },
    { label: 'Saturday', hours: '8:00 am – 8:00 pm', today: true },
    { label: 'Sunday', hours: 'Closed', today: false },
  ]);
  assert.deepEqual(hoursRows(CAFE, T.es, 'es', now).map((r) => ({ ...r, hours: plain(r.hours) })), [
    { label: 'Lunes a viernes', hours: '7:00 a. m. a 8:00 p. m.', today: false },
    { label: 'Sábado', hours: '8:00 a. m. a 8:00 p. m.', today: true },
    { label: 'Domingo', hours: 'Cerrado', today: false },
  ]);
  assert.equal(hoursRows(CAFE, T.en, 'en', at('2026-02-25T19:00:00Z'))[0].today, true, 'Wednesday is in the Monday to Friday row');
  assert.ok(hoursRows(CAFE, T.en, 'en').every((row) => !row.today), 'no clock: no row is today');
  // Two days in a row are "and"; days that match but are apart stay apart.
  const MIXED = { tz: 'UTC', days: [['09:00', '17:00'], ['09:00', '17:00'], null, ['09:00', '17:00'], ['10:00', '14:30'], null, null] };
  assert.deepEqual(hoursRows(MIXED, T.en, 'en').map((r) => `${r.label}: ${r.hours}`),
    ['Monday and Tuesday: 9:00 am – 5:00 pm', 'Wednesday: Closed', 'Thursday: 9:00 am – 5:00 pm', 'Friday: 10:00 am – 2:30 pm', 'Saturday and Sunday: Closed']);
  assert.deepEqual(hoursRows(MIXED, T.es, 'es').map((r) => plain(`${r.label}: ${r.hours}`)),
    ['Lunes y martes: 9:00 a. m. a 5:00 p. m.', 'Miércoles: Cerrado', 'Jueves: 9:00 a. m. a 5:00 p. m.', 'Viernes: 10:00 a. m. a 2:30 p. m.', 'Sábado y domingo: Cerrado']);
  assert.equal(translations.en['hours.today'], 'Today');
  assert.equal(translations.es['hours.today'], 'Hoy');
}
ok('the list groups runs of days with the same hours, Monday first, and marks the row that holds today');

// ── Times and prices ────────────────────────────────────────────────────────
assert.deepEqual(['00:00', '00:30', '07:00', '11:59', '12:00', '12:05', '20:00', '23:45'].map((t) => formatTime(t, 'en')),
  ['12:00 am', '12:30 am', '7:00 am', '11:59 am', '12:00 pm', '12:05 pm', '8:00 pm', '11:45 pm']);
assert.deepEqual(['00:00', '07:00', '12:00', '20:00', '23:45'].map((t) => plain(formatTime(t, 'es'))), ['12:00 a. m.', '7:00 a. m.', '12:00 p. m.', '8:00 p. m.', '11:45 p. m.']);
assert.deepEqual(['00:00', '07:00', '20:00'].flatMap((t) => [formatTime(t, 'en', '24'), formatTime(t, 'es', '24')]), ['0:00', '0:00', '7:00', '7:00', '20:00', '20:00']);
ok('times read 7:00 am / 7:00 a. m. and 8:00 pm / 8:00 p. m.; 20:00 in both on the 24-hour clock');

console.log(`\n${passed} business-hours checks passed`);
