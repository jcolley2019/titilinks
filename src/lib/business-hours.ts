// STOREFRONT.LOOK.1 — a page's opening hours.
//
//   theme_json.businessHours = {
//     tz:   '<the owner's IANA time zone, read from the browser when hours are saved>',
//     days: [ ['HH:MM', 'HH:MM'] | null, … ]   // seven, Monday first; null = closed
//   }
//
// A closing time at or before the opening time runs past midnight. Everything
// is worked out in the BUSINESS's time zone, whatever zone the visitor is in.
// This module is the one reader and writer of that key. Pure: no React, no
// network; the clock is always handed in. Unit-tested by
// scripts/business-hours.test.mjs.

import { formatClock, type Clock } from '@/lib/region';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** One day's hours: opening and closing time as 'HH:MM' (24 h). */
export type DayHours = readonly [open: string, close: string];
export interface BusinessHours {
  tz: string;
  /** Seven entries, Monday first. null = closed that day. */
  days: ReadonlyArray<DayHours | null>;
}

const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

function isZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The page's saved hours; null when there are none, or they cannot be read. */
export function readBusinessHours(themeJson: unknown): BusinessHours | null {
  const saved = isObj(themeJson) ? themeJson.businessHours : null;
  if (!isObj(saved) || !isZone(saved.tz) || !Array.isArray(saved.days) || saved.days.length !== 7) return null;
  const days: Array<DayHours | null> = [];
  for (const day of saved.days) {
    if (day === null) days.push(null);
    else if (Array.isArray(day) && day.length === 2 && typeof day[0] === 'string' && typeof day[1] === 'string' && TIME.test(day[0]) && TIME.test(day[1])) days.push([day[0], day[1]]);
    else return null;
  }
  return { tz: saved.tz, days };
}

/** theme_json with these hours (null removes them) and every other key kept. Never mutates. */
export function writeBusinessHours(themeJson: unknown, hours: BusinessHours | null): Obj {
  const { businessHours: _prior, ...rest } = isObj(themeJson) ? themeJson : {};
  return hours ? { ...rest, businessHours: { tz: hours.tz, days: hours.days.map((day) => (day ? [day[0], day[1]] : null)) } } : rest;
}

/** What the editor starts on: Monday to Saturday 9:00 am to 6:00 pm, Sunday closed. */
export function defaultBusinessHours(tz: string): BusinessHours {
  return { tz, days: [...Array.from({ length: 6 }, (): DayHours => ['09:00', '18:00']), null] };
}

/** The browser's time zone ('UTC' where it cannot be read). */
export function browserTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return isZone(tz) ? tz : 'UTC';
  } catch {
    return 'UTC';
  }
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The day (0 = Monday) and the minute of the day it is in `tz` at `now`. */
export function zonedNow(now: Date, tz: string): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { day: Math.max(0, WEEKDAYS.indexOf(part('weekday'))), minutes: (Number(part('hour')) % 24) * 60 + Number(part('minute')) };
}

export interface OpenStatus {
  open: boolean;
  /** Open: when it closes. Closed: when it next opens. null: it never opens. */
  at: string | null;
  /** Closed: the day it next opens (0 = Monday) and how many days away that is
   *  (0 = later today, 1 = tomorrow). */
  day: number | null;
  daysAway: number | null;
}

const runsPastMidnight = (day: DayHours) => minutesOf(day[1]) <= minutesOf(day[0]);

/** Whether the business is open at `now`, and when that changes. */
export function openStatus(hours: BusinessHours, now: Date): OpenStatus {
  const { day, minutes } = zonedNow(now, hours.tz);
  const yesterday = hours.days[(day + 6) % 7];
  if (yesterday && runsPastMidnight(yesterday) && minutes < minutesOf(yesterday[1])) {
    return { open: true, at: yesterday[1], day: null, daysAway: null };
  }
  const today = hours.days[day];
  if (today && minutes >= minutesOf(today[0]) && (runsPastMidnight(today) || minutes < minutesOf(today[1]))) {
    return { open: true, at: today[1], day: null, daysAway: null };
  }
  if (today && minutes < minutesOf(today[0])) return { open: false, at: today[0], day, daysAway: 0 };
  for (let away = 1; away <= 7; away++) {
    const next = hours.days[(day + away) % 7];
    if (next) return { open: false, at: next[0], day: (day + away) % 7, daysAway: away };
  }
  return { open: false, at: null, day: null, daysAway: null };
}

// ── Words ───────────────────────────────────────────────────────────────────

export type HoursLanguage = 'en' | 'es';
/** A useLanguage `t`: a key in, its words out. The keys are `hours.*`. */
export type Translate = (key: string) => string;
const fill = (pattern: string, values: Record<string, string>) => pattern.replace(/\{(\w+)\}/g, (_m, key: string) => values[key] ?? '');

/** '20:00' → "8:00 pm" in English, "8:00 p. m." in Spanish; "20:00" in both on
 *  the 24-hour clock (LOCALE.1: the page's own choice, theme_json.region). */
export function formatTime(time: string, language: HoursLanguage, clock: Clock = '12'): string {
  return formatClock(Number(time.slice(0, 2)), Number(time.slice(3, 5)), language, clock);
}

/** The tag's two parts: "Open now" and "closes 8:00 pm" (the second may be empty). */
export function statusWords(status: OpenStatus, t: Translate, language: HoursLanguage, clock: Clock = '12'): { head: string; tail: string } {
  if (status.open) {
    return { head: t('hours.open'), tail: status.at ? fill(t('hours.closes'), { time: formatTime(status.at, language, clock) }) : '' };
  }
  if (status.at === null || status.day === null) return { head: t('hours.closed'), tail: '' };
  // Later today or tomorrow: the time. Any other day: the day.
  const tail = (status.daysAway ?? 0) <= 1 ? fill(t('hours.opens'), { time: formatTime(status.at, language, clock) }) : t(`hours.opensDay.${status.day}`);
  return { head: t('hours.closed'), tail };
}

export interface HoursRow {
  /** "Monday to Friday", "Saturday and Sunday", "Sunday". */
  label: string;
  /** "7:00 am – 8:00 pm", or "Closed". */
  hours: string;
  /** The row that holds today (in the business's time zone). */
  today: boolean;
}

/** The list's rows: one per run of days with the same hours, Monday first. */
export function hoursRows(hours: BusinessHours, t: Translate, language: HoursLanguage, now?: Date, clock: Clock = '12'): HoursRow[] {
  const today = now ? zonedNow(now, hours.tz).day : -1;
  const same = (a: DayHours | null, b: DayHours | null) => (a === null || b === null ? a === b : a[0] === b[0] && a[1] === b[1]);
  const rows: HoursRow[] = [];
  for (let first = 0; first < 7;) {
    let last = first;
    while (last < 6 && same(hours.days[first], hours.days[last + 1])) last++;
    const day = hours.days[first];
    // In Spanish only the first word of a row takes a capital: "Lunes a viernes".
    const second = t(`hours.day.${last}`);
    const names = { a: t(`hours.day.${first}`), b: language === 'es' ? second.toLowerCase() : second };
    rows.push({
      label: last === first ? names.a : fill(t(last === first + 1 ? 'hours.and' : 'hours.range'), names),
      hours: day ? fill(t('hours.span'), { a: formatTime(day[0], language, clock), b: formatTime(day[1], language, clock) }) : t('hours.closed'),
      today: today >= first && today <= last,
    });
    first = last + 1;
  }
  return rows;
}

/** A zone as the editor's note names it, in the app's language: 'America/Boise'
 *  → "Mountain Time". Where the browser has no name for it (only a GMT offset,
 *  or no such format), its city: "Boise". */
export function zoneName(tz: string, language: HoursLanguage): string {
  try {
    const parts = new Intl.DateTimeFormat(language, { timeZone: tz, timeZoneName: 'longGeneric' }).formatToParts();
    const name = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (name && !/^GMT([+-]|$)/.test(name)) return name;
  } catch {
    // An older browser does not know 'longGeneric'.
  }
  return (tz.split('/').pop() ?? tz).replace(/_/g, ' ');
}
