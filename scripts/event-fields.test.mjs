// TL.EVNT Stage 2 — unit test for the events field contract (src/lib/event-fields.ts).
//
// The repo has no unit-test runner; pure checks are standalone .mjs scripts run
// via `npx tsx` (see gallery-framing.test.mjs). Wired into `npm run guard`.
// Run: `npx tsx scripts/event-fields.test.mjs`.
//
// This lib IS the wall-clock ruling in code: the card renders through it, the
// editor round-trips through it, and the invariant under test is that a time
// the creator TYPES comes back as the same components no matter what — the
// compose → (DB echo) → parse → decompose chain must be the identity.

import assert from 'node:assert/strict';
import { gateBlocksForVisitor, gateBlockStyles } from '../src/lib/plan-gate';
import {
  ARCHIVE_CLEANUP_CHOICES,
  EVENT_ARCHIVE_CAP,
  EVENT_POSTER_ASPECT,
  archiveCleanupDaysOf,
  archiveCleanupDue,
  composeArchivedAt,
  composeEventSubtitle,
  composeStartsAt,
  decomposeEventLocation,
  decomposeStartsAt,
  eventCapViolation,
  eventCtaState,
  eventsDisplayOf,
  eventsHeadingOf,
  eventsLabelOf,
  formatEventDate,
  formatEventTime,
  upcomingEventCount,
  withEventsLook,
  eventHasContent,
  eventStyleOf,
  hasEnded,
  isArchived,
  parseEventsBlockConfig,
  parseWallClock,
  sortEvents,
  wallClockKey,
} from '../src/lib/event-fields';

let passed = 0;
const ok = (m) => { passed++; console.log(`ok ${m}`); };

// ── 1. parseWallClock reads components textually, every stored shape ─────────
{
  // PostgREST echoes timestamptz as ISO with an offset; the offset must be
  // IGNORED — reading it would re-zone the creator's typed time.
  assert.deepEqual(parseWallClock('2026-09-01T19:30:00+00:00'), { y: 2026, mo: 9, d: 1, h: 19, mi: 30, hasTime: true });
  // A non-UTC offset on a hand-written row still reads as its face value.
  assert.deepEqual(parseWallClock('2026-09-01T19:30:00-05:00'), { y: 2026, mo: 9, d: 1, h: 19, mi: 30, hasTime: true });
  // Postgres text form uses a space separator.
  assert.deepEqual(parseWallClock('2026-09-01 07:05:00+00'), { y: 2026, mo: 9, d: 1, h: 7, mi: 5, hasTime: true });
  // Date-only → midnight, hasTime false.
  assert.deepEqual(parseWallClock('2026-12-24'), { y: 2026, mo: 12, d: 24, h: 0, mi: 0, hasTime: false });
  // Garbage never becomes NaN fields.
  assert.equal(parseWallClock(null), null);
  assert.equal(parseWallClock(undefined), null);
  assert.equal(parseWallClock(''), null);
  assert.equal(parseWallClock('next tuesday'), null);
  assert.equal(parseWallClock('26-09-01'), null);
  ok('parseWallClock reads components textually, offset ignored');
}

// ── 2. compose → parse → decompose is the identity (the wall-clock invariant) ─
{
  const composed = composeStartsAt('2026-09-01', '19:30', false);
  assert.equal(composed, '2026-09-01T19:30:00+00:00', 'explicit +00:00 pins the round-trip');
  assert.deepEqual(decomposeStartsAt(composed), { date: '2026-09-01', time: '19:30' });
  // What the DB actually echoes back parses to the SAME components.
  assert.deepEqual(decomposeStartsAt('2026-09-01T19:30:00+00:00'), { date: '2026-09-01', time: '19:30' });
  assert.deepEqual(decomposeStartsAt('2026-09-01 19:30:00+00'), { date: '2026-09-01', time: '19:30' });
  // Single-digit components pad back out.
  assert.deepEqual(decomposeStartsAt(composeStartsAt('2026-01-05', '07:05', false)), { date: '2026-01-05', time: '07:05' });
  ok('decompose(compose(d, t)) === {d, t}');
}

// ── 3. composeStartsAt edge shapes ────────────────────────────────────────────
{
  assert.equal(composeStartsAt('', '19:30', false), null, 'no date → null (undated event)');
  assert.equal(composeStartsAt('not-a-date', '19:30', false), null, 'malformed date → null');
  assert.equal(composeStartsAt('2026-09-01', '19:30', true), '2026-09-01T00:00:00+00:00', 'all-day stores midnight');
  assert.equal(composeStartsAt('2026-09-01', '', false), '2026-09-01T00:00:00+00:00', 'time-less stores midnight');
  assert.equal(composeStartsAt('2026-09-01', '19:30:45', false), '2026-09-01T19:30:00+00:00', 'HH:MM:SS input truncates to minutes');
  assert.equal(composeStartsAt('2026-09-01', '7pm', false), '2026-09-01T00:00:00+00:00', 'malformed time falls back to midnight');
  assert.deepEqual(decomposeStartsAt(null), { date: '', time: '' }, 'null starts_at → empty inputs');
  ok('composeStartsAt edges');
}

// ── 4. hasEnded lifecycle (nowKey injected, so the test is date-stable) ──────
{
  const now = wallClockKey({ y: 2026, mo: 8, d: 19, h: 20, mi: 0, hasTime: true });
  const ev = (starts_at, ends_at = null) => ({ starts_at, ends_at });
  assert.equal(hasEnded(ev('2026-08-20T19:00:00+00:00'), now), false, 'future event not ended');
  assert.equal(hasEnded(ev('2026-08-19T21:00:00+00:00'), now), false, 'later today not ended');
  assert.equal(hasEnded(ev('2026-08-19T10:00:00+00:00'), now), false, 'started <24h ago still live (no end given)');
  assert.equal(hasEnded(ev('2026-08-18T10:00:00+00:00'), now), true, 'started >24h ago ended');
  assert.equal(hasEnded(ev('2026-08-19T10:00:00+00:00', '2026-08-19T12:00:00+00:00'), now), true, 'explicit end in the past wins over the 24h window');
  assert.equal(hasEnded(ev('2026-08-01T10:00:00+00:00', '2026-08-30T12:00:00+00:00'), now), false, 'explicit future end keeps an old start live');
  assert.equal(hasEnded(ev(null), now), false, 'no date at all — never auto-hide');
  ok('hasEnded lifecycle');
}

// ── 5. sortEvents: pinned first, then soonest, undated sink ──────────────────
{
  const mk = (id, starts_at, pinned = false, order_index = 0) => ({ id, starts_at, order_index, style_json: pinned ? { pinned: true } : null });
  const sorted = sortEvents([
    mk('undated', null, false, 1),
    mk('late', '2026-12-01T20:00:00+00:00'),
    mk('pinned-late', '2026-12-15T20:00:00+00:00', true),
    mk('soon', '2026-09-01T20:00:00+00:00'),
    mk('undated-first', null, false, 0),
  ]);
  assert.deepEqual(sorted.map((e) => e.id), ['pinned-late', 'soon', 'late', 'undated-first', 'undated']);
  ok('sortEvents: pinned first, soonest next, undated sink by order_index');
}

// ── 6. eventStyleOf: only a real object is a style ────────────────────────────
{
  assert.deepEqual(eventStyleOf(null), {});
  assert.deepEqual(eventStyleOf(undefined), {});
  assert.deepEqual(eventStyleOf('{"pinned":true}'), {}, 'a JSON string is not a style');
  assert.deepEqual(eventStyleOf([{ pinned: true }]), {}, 'an array is not a style');
  assert.deepEqual(eventStyleOf({ pinned: true, venue: 'The Fillmore' }), { pinned: true, venue: 'The Fillmore' });
  ok('eventStyleOf shape guards');
}

// ── 7. venue/city ↔ subtitle contract ─────────────────────────────────────────
{
  assert.equal(composeEventSubtitle('The Fillmore', 'Miami'), 'The Fillmore, Miami');
  assert.equal(composeEventSubtitle('  The Fillmore  ', ''), 'The Fillmore');
  assert.equal(composeEventSubtitle('', 'Miami'), 'Miami');
  assert.equal(composeEventSubtitle('', '  '), null, 'both empty → null subtitle');

  // Canonical style_json keys win.
  assert.deepEqual(
    decomposeEventLocation({ venue: 'The Fillmore', city: 'Miami' }, 'anything'),
    { venue: 'The Fillmore', city: 'Miami' },
  );
  // Either key alone still counts as canonical (a venue-less city must not
  // fall back and duplicate the subtitle into venue).
  assert.deepEqual(decomposeEventLocation({ city: 'Miami' }, 'Miami'), { venue: '', city: 'Miami' });
  // Pre-stage-2 rows (SQL fixtures, stage-1 rows): whole subtitle → venue, lossless.
  assert.deepEqual(
    decomposeEventLocation({ pinned: true }, 'The Books & Books Courtyard, Coral Gables'),
    { venue: 'The Books & Books Courtyard, Coral Gables', city: '' },
  );
  assert.deepEqual(decomposeEventLocation(null, null), { venue: '', city: '' });
  ok('venue/city ↔ subtitle: canonical split wins, legacy subtitle falls back losslessly');
}

// ── 8. eventCtaState: no link → no pill, ever (Joey's Stage 2 gate ruling) ───
{
  // The no-link column of the truth table — flags can never conjure a pill.
  assert.equal(eventCtaState(false, false, false), 'none');
  assert.equal(eventCtaState(false, true, false), 'none', 'sold-out without a link still shows nothing');
  assert.equal(eventCtaState(false, false, true), 'none');
  assert.equal(eventCtaState(false, true, true), 'none');
  // With a link: live by default, sold-out and ended inert it.
  assert.equal(eventCtaState(true, false, false), 'active');
  assert.equal(eventCtaState(true, true, false), 'sold_out');
  assert.equal(eventCtaState(true, false, true), 'ended');
  // Sold-out wins over ended — the shipped card's label precedence.
  assert.equal(eventCtaState(true, true, true), 'sold_out');
  ok('eventCtaState: full truth table, no link → none');
}

// ── 9b. EVENT_POSTER_ASPECT: one constant, two consumers (Stage 3a.3) ────────
{
  // Joey's ruling: the framed poster window is 4:5. The PhotoCropSheet's crop
  // window and the card's render box BOTH read this constant — a drift between
  // them would skew every framed poster, so the value itself is pinned here.
  assert.equal(EVENT_POSTER_ASPECT, 4 / 5);
  ok('EVENT_POSTER_ASPECT is 4:5');
}

// ── 9. eventHasContent: the Save-time prune predicate (TL.EVNT Stage 3a) ─────
{
  const empty = { title: '', date: '', venue: '', city: '', url: '', ctaLabel: '' };
  // A completely empty draft (abandoned "Add event") is the ONLY thing pruned.
  assert.equal(eventHasContent(empty, false), false);
  // Whitespace is not content.
  assert.equal(eventHasContent({ ...empty, title: '   ', venue: '  ' }, false), false);
  // Any single typed field keeps the row — the TL.SOC.4 no-silent-drop rule.
  for (const key of ['title', 'date', 'venue', 'city', 'url', 'ctaLabel']) {
    assert.equal(eventHasContent({ ...empty, [key]: 'x' }, false), true, `${key} alone keeps the row`);
  }
  // A poster alone is content: Titi's invites carry their own dates, so an
  // image-only event must survive Save (both saved and freshly staged).
  assert.equal(eventHasContent(empty, true), true);
  ok('eventHasContent: only truly empty drafts prune; a poster alone survives');
}

// ── 10. Archive stamp: compose ↔ parse identity (TL.EVNT.3c) ─────────────────
{
  // Same pinned-+00:00 discipline as starts_at: the stamp written when the
  // creator taps Archive reads back as the SAME components on any client.
  const wc = { y: 2026, mo: 8, d: 27, h: 1, mi: 45, hasTime: true };
  assert.equal(composeArchivedAt(wc), '2026-08-27T01:45:00+00:00');
  assert.deepEqual(parseWallClock(composeArchivedAt(wc)), wc);
  // Single-digit components pad out.
  assert.equal(
    composeArchivedAt({ y: 2026, mo: 1, d: 5, h: 7, mi: 5, hasTime: true }),
    '2026-01-05T07:05:00+00:00',
  );
  ok('composeArchivedAt: parse(compose(wc)) === wc, pinned +00:00');
}

// ── 11. isArchived: only a real stamp archives (TL.EVNT.3c) ──────────────────
{
  assert.equal(isArchived('2026-08-27T01:45:00+00:00'), true);
  assert.equal(isArchived('2026-08-27 01:45:00+00'), true, 'Postgres text form');
  // Garbage can never conjure an archived state — a broken value must fail
  // OPEN (event stays visible/active), never silently hide someone's event.
  assert.equal(isArchived(null), false);
  assert.equal(isArchived(undefined), false);
  assert.equal(isArchived(''), false);
  assert.equal(isArchived('yes'), false);
  ok('isArchived: parseable stamp only, garbage fails open');
}

// ── 12. Cap logic: two separate 20s, loud and exact (TL.EVNT.3c) ─────────────
{
  assert.equal(EVENT_ARCHIVE_CAP, 20, 'the ruled archive cap');
  // Sitting exactly AT a cap is legal — Save must not reject a full page.
  assert.equal(eventCapViolation(20, 20, 20, 20), null);
  assert.equal(eventCapViolation(0, 0, 20, 20), null);
  // Exceeding either cap names WHICH one, so the editor can raise the right
  // error instead of silently truncating.
  assert.equal(eventCapViolation(21, 0, 20, 20), 'active');
  assert.equal(eventCapViolation(0, 21, 20, 20), 'archive');
  // Both blown: active first (it is the list the creator is looking at).
  assert.equal(eventCapViolation(21, 21, 20, 20), 'active');
  ok('eventCapViolation: at-cap legal, over-cap names the cap');
}

// ── 13. Cleanup window selection: off unless exactly ruled (TL.EVNT.3c) ──────
{
  assert.deepEqual([...ARCHIVE_CLEANUP_CHOICES], [30, 60, 90], 'the ruled windows');
  for (const days of ARCHIVE_CLEANUP_CHOICES) {
    assert.equal(archiveCleanupDaysOf({ archiveCleanupDays: days }), days);
  }
  // Cleanup PERMANENTLY deletes and is opt-in, so anything not exactly a ruled
  // value — absent, off-menu numbers, strings, wrong shapes — reads as OFF.
  assert.equal(archiveCleanupDaysOf({}), null);
  assert.equal(archiveCleanupDaysOf({ archiveCleanupDays: 0 }), null);
  assert.equal(archiveCleanupDaysOf({ archiveCleanupDays: 45 }), null);
  assert.equal(archiveCleanupDaysOf({ archiveCleanupDays: '30' }), null, 'a string is not a window');
  assert.equal(archiveCleanupDaysOf(null), null);
  assert.equal(archiveCleanupDaysOf(undefined), null);
  assert.equal(archiveCleanupDaysOf([30]), null, 'an array is not a config');
  ok('archiveCleanupDaysOf: exactly 30/60/90 or off');
}

// ── 14. parseEventsBlockConfig: JSON-in-title tolerance (TL.EVNT.3c) ─────────
{
  // A real config object passes through WHOLE, so writers can merge additively
  // and keys another feature owns survive.
  assert.deepEqual(
    parseEventsBlockConfig('{"archiveCleanupDays":60,"futureKey":true}'),
    { archiveCleanupDays: 60, futureKey: true },
  );
  // The block's born display title (the dashboard door's t() label) is not
  // JSON — it reads as "no config yet", never a crash.
  assert.deepEqual(parseEventsBlockConfig('Events'), {});
  assert.deepEqual(parseEventsBlockConfig(null), {});
  assert.deepEqual(parseEventsBlockConfig(undefined), {});
  assert.deepEqual(parseEventsBlockConfig(''), {});
  assert.deepEqual(parseEventsBlockConfig('[30]'), {}, 'a JSON array is not a config');
  assert.deepEqual(parseEventsBlockConfig('"30"'), {}, 'a JSON string is not a config');
  ok('parseEventsBlockConfig: object passes whole, display title reads as empty');
}

// ── 15. archiveCleanupDue: strictly older than the window (TL.EVNT.3c) ───────
{
  const now = wallClockKey({ y: 2026, mo: 8, d: 27, h: 12, mi: 0, hasTime: true });
  // 31 days ago → due on a 30-day window; 29 days ago → not due.
  assert.equal(archiveCleanupDue('2026-07-27T11:00:00+00:00', 30, now), true);
  assert.equal(archiveCleanupDue('2026-07-29T13:00:00+00:00', 30, now), false);
  // Exactly at the boundary is NOT due (strict <) — deletion rounds down, never up.
  assert.equal(archiveCleanupDue('2026-07-28T12:00:00+00:00', 30, now), false);
  // The same stamp against a longer window survives.
  assert.equal(archiveCleanupDue('2026-07-27T11:00:00+00:00', 60, now), false);
  // Unparseable stamps are never due — cleanup deletes permanently, so
  // anything ambiguous stays.
  assert.equal(archiveCleanupDue(null, 30, now), false);
  assert.equal(archiveCleanupDue('garbage', 30, now), false);
  ok('archiveCleanupDue: strict window, ambiguity never deletes');
}

// ── 16. Events is a per-PAGE singleton (TL.EVNT.SGL) ─────────────────────────
// The deep contract (survivor rule, seeders, composition preservation) lives in
// default-blocks.test.mjs; this battery pins the events-side expectation so a
// change to either module trips a test that names events by name.
{
  const { PAGE_SINGLETON_TYPES, isSingletonBlockType } = await import('../src/lib/default-blocks');
  assert.equal(PAGE_SINGLETON_TYPES.has('events'), true,
    'events left PAGE_SINGLETON_TYPES — both page styles must render ONE shared events block');
  assert.equal(isSingletonBlockType('events'), true,
    'events must stay singleton per mode too, or the page-level collapse has no floor at all');
  ok('events is declared a per-page singleton (one block, both page styles)');
}

// ── 17. The block's look: Cards or Dates list (POSTER.PIECES.1) ──────────────
{
  const of = (title, plan) => eventsDisplayOf(parseEventsBlockConfig(title), ...(plan === undefined ? [] : [plan]));
  // Absent, plain and unknown values are the cards.
  for (const title of [null, '', 'Events', '{}', '{"display":"cards"}', '{"display":"nonsense"}', '{"display":7}', '[1]']) {
    assert.equal(of(title), 'cards', `"${title}" should read as cards`);
  }
  assert.equal(of('{"display":"ledger"}'), 'ledger');
  // TICKET.LOOK.1 — Ticket stubs: built, and Pro like the Dates list.
  assert.equal(of('{"display":"stub"}'), 'stub');
  assert.equal(of('{"display":"stub"}', 'pro'), 'stub');
  assert.equal(of('{"display":"stub"}', 'free'), 'cards');
  assert.equal(of('{"display":"stub"}', null), 'cards', 'an unknown plan is Free');
  // The plan rule: what is saved for the owner's canvas (no plan passed), the cards on a plan without it.
  assert.equal(of('{"display":"ledger"}', 'pro'), 'ledger');
  assert.equal(of('{"display":"ledger"}', 'business'), 'ledger');
  assert.equal(of('{"display":"ledger"}', 'free'), 'cards');
  assert.equal(of('{"display":"ledger"}', null), 'cards', 'an unknown plan is Free');
  ok('eventsDisplayOf: "ledger" is the Dates list and "stub" is Ticket stubs, each only on a plan with it');

  assert.equal(eventsHeadingOf(parseEventsBlockConfig('{"heading":"  On the road "}')), 'On the road');
  assert.equal(eventsHeadingOf(parseEventsBlockConfig('{"heading":7}')), '');
  assert.equal(eventsHeadingOf(parseEventsBlockConfig('Events')), '', 'a plain title is not a heading');
  assert.equal(eventsHeadingOf({ heading: 'x'.repeat(40) }).length, 30, 'thirty characters at most');
  assert.equal(eventsHeadingOf({ heading: `${'x'.repeat(29)} tail` }), 'x'.repeat(29), 'cut, then trimmed again');
  ok('eventsHeadingOf: trimmed, 30 characters at most, empty when none');
}

// ── 18. withEventsLook: merged into the saved title, nothing else touched ────
{
  const saved = { archiveCleanupDays: 60, other: { keep: true } };
  const frozen = JSON.stringify(saved);
  assert.deepEqual(withEventsLook(saved, { display: 'ledger', heading: ' Tour ' }), { ...saved, display: 'ledger', heading: 'Tour' });
  assert.equal(JSON.stringify(saved), frozen, 'the saved config is not mutated');
  // Cards removes `display`; an empty heading removes `heading`.
  assert.deepEqual(withEventsLook({ ...saved, display: 'ledger', heading: 'Tour' }, { display: 'cards', heading: '  ' }), saved);
  // A part left out stays exactly as saved, even a value this module does not know.
  assert.deepEqual(withEventsLook({ display: 'stub', heading: 'Tour' }, { heading: 'New' }), { display: 'stub', heading: 'New' });
  assert.deepEqual(withEventsLook({ display: 'later', heading: 'Tour' }, { heading: 'New' }), { display: 'later', heading: 'New' });
  assert.deepEqual(withEventsLook({ heading: 'Tour' }, { display: 'stub' }), { heading: 'Tour', display: 'stub' });
  assert.deepEqual(withEventsLook({ display: 'ledger', heading: 'Tour' }, { display: 'cards' }), { heading: 'Tour' },
    'switching to Cards keeps the heading saved');
  assert.deepEqual(withEventsLook({ display: 'ledger' }, {}), { display: 'ledger' });
  // A plain or broken title starts from an empty config.
  assert.deepEqual(withEventsLook(parseEventsBlockConfig('Events'), { display: 'ledger' }), { display: 'ledger' });
  // Round trip through the title string.
  const title = JSON.stringify(withEventsLook(saved, { display: 'ledger', heading: 'Tour' }));
  const back = parseEventsBlockConfig(title);
  assert.equal(eventsDisplayOf(back), 'ledger');
  assert.equal(eventsHeadingOf(back), 'Tour');
  assert.equal(archiveCleanupDaysOf(back), 60, 'the cleanup window survives the look');
  ok('withEventsLook: writes only what it is handed, keeps every other key');
}

// ── 18b. POSTER.LOOK.1 — the Dates list's small label, handled like the heading ─
{
  assert.equal(eventsLabelOf(parseEventsBlockConfig('{"label":"  This spring "}')), 'This spring');
  assert.equal(eventsLabelOf(parseEventsBlockConfig('{"label":7}')), '');
  assert.equal(eventsLabelOf(parseEventsBlockConfig('{"heading":"Tour"}')), '', 'none typed');
  assert.equal(eventsLabelOf(parseEventsBlockConfig('Events')), '', 'a plain title has no label');
  assert.equal(eventsLabelOf({ label: 'x'.repeat(30) }).length, 20, 'twenty characters at most');
  assert.equal(eventsLabelOf({ label: `${'x'.repeat(19)} tail` }), 'x'.repeat(19), 'cut, then trimmed again');
  for (const none of [undefined, null, 'Events', [], { label: null }, { label: '   ' }]) assert.equal(eventsLabelOf(none), '');

  const saved = { archiveCleanupDays: 60, display: 'ledger', heading: 'Tour', other: { keep: true } };
  const frozen = JSON.stringify(saved);
  assert.deepEqual(withEventsLook(saved, { label: ' This spring ' }), { ...saved, label: 'This spring' });
  assert.equal(JSON.stringify(saved), frozen, 'the saved config is not mutated');
  assert.deepEqual(withEventsLook({ ...saved, label: 'This spring' }, { label: '  ' }), saved, 'an empty label removes the key');
  assert.deepEqual(withEventsLook({ ...saved, label: 'This spring' }, { heading: 'New' }), { ...saved, heading: 'New', label: 'This spring' }, 'a label left out stays as saved');
  assert.deepEqual(withEventsLook({ ...saved, label: 'This spring' }, { display: 'cards' }),
    { archiveCleanupDays: 60, heading: 'Tour', other: { keep: true }, label: 'This spring' }, 'switching to Cards keeps the label saved');
  const back = parseEventsBlockConfig(JSON.stringify(withEventsLook(saved, { label: 'x'.repeat(25) })));
  assert.equal(eventsLabelOf(back), 'x'.repeat(20), 'stored cut to twenty');
  assert.equal(eventsHeadingOf(back), 'Tour');
  assert.equal(archiveCleanupDaysOf(back), 60);
  ok('eventsLabelOf / withEventsLook: the small label is trimmed, 20 characters at most, written and removed like the heading');
}

// ── 19. The count beside the heading, and the two formatters ─────────────────
{
  const now = wallClockKey(parseWallClock('2026-03-01T12:00:00+00:00'));
  const items = [
    { starts_at: '2026-03-14T21:00:00+00:00', ends_at: null },
    { starts_at: '2026-02-10T21:00:00+00:00', ends_at: null },                      // ended
    { starts_at: '2026-02-27T21:00:00+00:00', ends_at: '2026-03-02T01:00:00+00:00' }, // still on
    { starts_at: '2026-04-01T21:00:00+00:00', ends_at: null, archived_at: '2026-02-01T00:00:00+00:00' }, // archived
    { starts_at: null, ends_at: null },                                              // no date: never ended
  ];
  assert.equal(upcomingEventCount(items, now), 3);
  assert.equal(upcomingEventCount([], now), 0);
  ok('upcomingEventCount: events that have not ended, archived ones never');

  // What was typed is what prints, in any zone of the machine running this.
  const wc = parseWallClock('2026-03-05T21:00:00-08:00');
  assert.equal(formatEventTime(wc, 'en').replace(/\s/g, ' '), '9:00 PM');
  assert.equal(formatEventTime(wc, 'es').replace(/\s/g, ' '), '9:00 p. m.');
  // LOCALE.1: the page's 24-hour clock.
  for (const lang of ['en', 'es']) assert.equal(formatEventTime(wc, lang, '24'), '21:00');
  assert.equal(formatEventDate(wc, 'en', { month: 'short' }), 'Mar');
  assert.equal(formatEventDate(wc, 'es', { month: 'short' }).replace('.', ''), 'mar');
  assert.equal(String(wc.d).padStart(2, '0'), '05');
  ok('formatEventDate / formatEventTime: the wall clock, never converted');
}

// ── 20. The plan gate on the events look (POSTER.PIECES.1) ───────────────────
{
  const title = JSON.stringify({ archiveCleanupDays: 30, display: 'ledger', heading: 'Tour' });
  const block = { id: 'e', type: 'events', title, items: [{ id: 'i', label: 'Show' }] };
  const other = { id: 'x', type: 'events', title: 'Events', items: [] };
  for (const gate of [gateBlocksForVisitor, gateBlockStyles]) {
    for (const plan of ['free', null]) {
      const [out] = gate(plan, [block, other]);
      assert.deepEqual(JSON.parse(out.title), { archiveCleanupDays: 30, heading: 'Tour' }, 'only `display` goes; the rest of the config stays');
      assert.equal(eventsDisplayOf(parseEventsBlockConfig(out.title)), 'cards');
      assert.deepEqual(out.items, block.items, 'the events are untouched');
    }
    for (const plan of ['pro', 'business']) assert.deepEqual(gate(plan, [block, other]), [block, other]);
  }
  assert.equal(block.title, title, 'what is saved is never rewritten');
  assert.equal(gateBlockStyles(undefined, [block]).at(0), block, 'a plan still loading gates nothing');
  const none = [other, { id: 's', type: 'events', title: '{"display":"cards","heading":"Tour"}', items: [] }];
  assert.equal(gateBlockStyles('free', none), none, 'nothing to gate: the same array');
  ok('plan gate: a Free visitor and a Free owner get the cards, the saved title is not changed');
}

console.log(`\nevent-fields: ${passed} checks passed`);
