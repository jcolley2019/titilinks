// EventsBlock — shows, launches, appearances. A single stacked list of
// full-width cards, each with a calendar-date tile on the left and title /
// venue / time on the right.
//
// TL.EVNT Stage 1. Deliberately NOT layout-configurable: an events list is read
// top-to-bottom (the next date is the whole point), so it has no filmstrip/grid
// mode and never touches the shared glide machinery in lib/glide.ts. If a second
// look is ever wanted it should be a CARD STYLE on this same stacked list, not a
// second scroll axis.
//
// Field mapping onto block_items — only starts_at/ends_at are new columns; the
// rest ride what the table already had:
//   label      → event title            url        → ticket link
//   subtitle   → venue / location       cta_label  → ticket button label
//   starts_at  → start (wall-clock)     ends_at    → end (wall-clock, optional)
//   archived_at→ archive stamp (3c — non-null = archived; filtered out below
//                in EVERY mode, the panel's archive view is its only surface)
//   image_url  → poster (Stage 3a — products bucket, events/ prefix)
//   style_json → { all_day, sold_out, pinned } + the editor-canonical
//                { venue, city } split (see src/lib/event-fields.ts) + the
//                optional poster framing `crop` (Stage 3a.3 — the gallery
//                contract, owned by src/lib/gallery-framing.ts)
//
// WALL-CLOCK RULING (Joey, Aug 2026): times NEVER convert between zones. A 7pm
// launch reads "7pm" to every visitor, in any zone. See parseWallClock in
// src/lib/event-fields.ts (the shared pure home this card and the EventsEditor
// both resolve through) for how that is enforced, and the 20260818120100
// migration for why moving to real per-event timezones is a data migration
// rather than a toggle.

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, MapPin, Pin, Ticket } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';
import { useClock } from '@/hooks/useRegion';
import { translateContent } from '@/lib/content-i18n';
import { triggerHaptic } from '@/hooks/useHapticFeedback';
import type { ThemedBlockProps } from './types';
import { cardSurface, isFullBleedTheme } from '@/lib/surface';
import { coerceLegibleText } from '@/lib/contrast';
import { animationClass, resolveAnimation } from '@/lib/animations';
import { safeHref } from '@/lib/safe-url';
import { resolveGalleryCrop, resolveGalleryMediaStyle } from '@/lib/gallery-framing';
import { ResponsiveImg } from '@/components/ResponsiveImg';
import {
  EVENT_POSTER_ASPECT,
  eventCtaState,
  eventStyleOf,
  eventsDisplayOf,
  eventsHeadingOf,
  eventsLabelOf,
  // POSTER.PIECES.1: the two formatters moved to the lib, where the Dates list
  // reads them too. Same functions, same output.
  formatEventDate as formatDate,
  formatEventTime as formatTime,
  hasEnded,
  isArchived,
  nowWallClockKey,
  parseEventsBlockConfig,
  parseWallClock,
  sortEvents,
} from '@/lib/event-fields';
import { DatesList } from './DatesList';
import { TicketStubs } from './TicketStubs';

export function EventsBlock({ block, onOutboundClick, theme, editMode }: ThemedBlockProps) {
  const { t, language } = useLanguage();
  const clock = useClock();
  const tc = (text: string | null | undefined) => translateContent(text, t);

  const surface = cardSurface(theme);
  const fullBleed = isFullBleedTheme(theme);
  const textColor = fullBleed ? '#ffffff' : theme.typography.text_color;
  const accent = theme.buttons.fill_color;

  // The date tile is the piece of this card that carries the house look, so it
  // wants the accent — but the accent is ALSO what tints the card underneath it
  // (cardSurface washes the same fill_color), and accent-on-accent-tint is how
  // small text disappears. Measured, not assumed:
  //   • full_bleed paints white glass over an arbitrary PHOTO — unmeasurable by
  //     definition, so the marks take the (already forced white) text color and
  //     the accent survives in cardSurface's hairline instead.
  //   • hero measures the accent against the page's own background through the
  //     shipped coerceLegibleText; if it clears the ratio it is kept, otherwise
  //     the marks fall back to the theme's text color, which the page guarantees.
  // Same failure ICON.CONTRAST.1 fixed for platform glyphs, same reasoning.
  const pageBgHex =
    theme.background.type === 'solid'
      ? theme.background.solid_color
      : theme.background.overlay_color || theme.background.solid_color;
  const markColor =
    fullBleed || coerceLegibleText(accent, pageBgHex, 3.0) !== accent ? textColor : accent;

  // ANIM.2: the ticket pill is a button surface, so it follows the page-level
  // animation through the same class contract LinkButton uses. No per-item
  // override on this surface (matching the product Buy pill).
  const ctaAnimClass = animationClass(resolveAnimation(theme.buttons.animation, undefined));

  const nowKey = nowWallClockKey();

  // The one editor-vs-public divergence in this block: the public page hides an
  // event once it has ended, but the CREATOR keeps seeing it (greyed) so they
  // can still reach it to delete or archive it. Everything else renders identically.
  //
  // TL.EVNT.3c: an ARCHIVED event (archived_at set) is different — it never
  // renders here in ANY mode, editMode included. The panel's archive view is
  // its only surface, so preview and public stay byte-identical (the DP.2
  // contract) while the archive stays reachable for restore/delete.
  const visible = sortEvents(block.items).filter(
    (item) => !isArchived(item.archived_at) && (editMode || !hasEnded(item, nowKey)),
  );

  // TL.EVNT Stage 3a — poster lightbox. Single image, plain open/close (Joey's
  // ruling: no wrap-around nav — one poster per event, unlike the gallery
  // strip). The gallery lightbox in EditableProfileView is closure-bound to its
  // scroll strip, so this is the same LOOK (portal, black/95, object-contain
  // original) without touching that protected machinery.
  const [poster, setPoster] = useState<{ url: string; alt: string } | null>(null);
  useEffect(() => {
    if (!poster) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPoster(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [poster]);

  if (visible.length === 0) return null;

  const currentYear = new Date().getFullYear();

  // POSTER.PIECES.1 — the Dates list draws the same events, in the same order,
  // its own way (no posters, so no lightbox). The look is what the title says:
  // a plan without it has already had it removed (gateBlocksForVisitor, and the
  // editor's own canvas blocks).
  const config = parseEventsBlockConfig(block.title);
  const display = eventsDisplayOf(config);
  // TICKET.LOOK.1 — Ticket stubs: the same events again, one stub per date.
  if (display === 'stub') {
    return (
      <TicketStubs
        block={block}
        items={visible}
        heading={eventsHeadingOf(config)}
        label={eventsLabelOf(config)}
        theme={theme}
        nowKey={nowKey}
        onOutboundClick={onOutboundClick}
      />
    );
  }
  if (display === 'ledger') {
    return (
      <DatesList
        block={block}
        items={visible}
        heading={eventsHeadingOf(config)}
        label={eventsLabelOf(config)}
        theme={theme}
        nowKey={nowKey}
        currentYear={currentYear}
        onOutboundClick={onOutboundClick}
      />
    );
  }

  // Tap anywhere closes — backdrop, poster, or the ×. Rendered into body so the
  // editor's device-frame transform (a containing block) can't trap it.
  const lightbox =
    poster === null
      ? null
      : createPortal(
          <div
            className="fixed inset-0 z-[130] bg-black/95 flex items-center justify-center p-4"
            data-testid="event-poster-lightbox"
            onClick={() => setPoster(null)}
          >
            <button
              type="button"
              onClick={() => setPoster(null)}
              aria-label={t('events.closePoster')}
              className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center text-2xl leading-none"
            >
              ×
            </button>
            {/* The full composition, uncropped — the card clamps, this never does. */}
            <img src={poster.url} alt={poster.alt} className="max-w-full max-h-full object-contain rounded-lg" />
          </div>,
          document.body,
        );

  return (
    <div className="space-y-3" data-testid="events-block">
      {visible.map((item) => {
        const flags = eventStyleOf(item.style_json);
        const start = parseWallClock(item.starts_at);
        const ended = hasEnded(item, nowKey);
        const soldOut = !!flags.sold_out;
        const href = safeHref(item.url);
        // TL.EVNT.STAGE2b ruling: no ticket link → no pill at all. With a link,
        // a sold-out event must not BE a link: an inert card can't fire
        // trackOutboundClick, so analytics never records taps toward a dead
        // ticket page. Same for an ended event still shown to the creator.
        const cta = eventCtaState(!!href, soldOut, ended);
        const interactive = cta === 'active';

        // TL.EVNT Stage 3a.3 — poster framing (Joey's ruling): a creator-chosen
        // pan/zoom stored as style_json.crop (the gallery contract, resolved by
        // the same lib). Framed → a 4:5 window at full card width; unframed →
        // null here, and the whole-file render below stays byte-identical.
        // The lightbox NEVER sees this: it always shows the full original.
        const posterCropStyle = resolveGalleryMediaStyle(item.style_json);
        // MEDIA.PHOTO.1: a framed poster paints the WHOLE file blown up by
        // 100/crop.w inside the card (percentages of the source — see
        // gallery-framing), so the rendition must be that much wider, and must
        // keep the full frame (contain, never a server-side crop).
        const posterZoom = Math.min(4, 100 / (resolveGalleryCrop(item.style_json)?.w ?? 100));
        const posterBox = { column: posterZoom, insetPx: 32 } as const;

        const label = (
          <span
            className="text-[11px] font-semibold px-2.5 py-1 rounded-full inline-flex items-center gap-1"
            style={
              interactive
                ? { backgroundColor: accent, color: theme.buttons.text_color }
                : { backgroundColor: `${textColor}1f`, color: textColor, opacity: 0.75 }
            }
          >
            <Ticket className="h-3 w-3" />
            {soldOut
              ? t('events.soldOut')
              : ended
                ? t('events.ended')
                : tc(item.cta_label) || t('events.tickets')}
          </span>
        );

        return (
          <div
            key={item.id}
            className="overflow-hidden rounded-2xl transition-opacity"
            style={{
              backgroundColor: surface.background,
              border: `1px solid ${surface.borderColor}`,
              color: textColor,
              // Greyed, not hidden — the creator still needs to reach it.
              opacity: ended ? 0.45 : soldOut ? 0.7 : 1,
              ...(fullBleed ? { backdropFilter: 'blur(12px)' } : {}),
            }}
          >
            {/* TL.EVNT Stage 3a — poster ABOVE the text row, never overlaid
                (Joey's ruling: Titi's invites carry their own dates, so text
                over the artwork would collide with text IN the artwork).
                UNCROPPED, always: max-height clamp + auto width preserves the
                file's aspect exactly, letterboxed on the card surface — spec 49
                asserts the rendered box matches the source aspect. 480px
                (3a.2): the old 320 clamp left a 9:16 poster ~half the card
                width, which read as clipped; 480 is ~55% of the 874px preset
                viewport, so a story-format poster has real presence and a 3:4
                poster runs near full card width. Fixed px on purpose — vh here
                would diverge between the editor's device frame and a real
                phone (the FIX.MEDIA.1c lesson). */}
            {item.image_url && (
              <button
                type="button"
                onClick={() => setPoster({ url: item.image_url!, alt: tc(item.label) })}
                onTouchStart={() => triggerHaptic('light')}
                aria-label={t('events.viewPoster')}
                className="block w-full cursor-zoom-in"
              >
                {posterCropStyle ? (
                  // Framed: the box IS the crop window, so its aspect must be
                  // the sheet's EVENT_POSTER_ASPECT — see the constant's note.
                  // relative + overflow-hidden is the resolver's stated
                  // contract; object-cover is its stated inert fallback.
                  <div
                    className="relative w-full overflow-hidden"
                    style={{ aspectRatio: `${EVENT_POSTER_ASPECT}` }}
                  >
                    <ResponsiveImg
                      src={item.image_url}
                      alt={tc(item.label)}
                      loading="lazy"
                      className="object-cover"
                      style={posterCropStyle}
                      cssWidth={Math.round(370 * posterZoom)}
                      sizes={posterBox}
                    />
                  </div>
                ) : (
                  // `w-auto` makes the file's own pixel size drive the layout, which
                  // a srcset would hijack (the browser divides natural size by the
                  // declared density) — so this one swaps in a SINGLE rendition at
                  // 3x the card instead. A smaller master comes back unscaled.
                  <ResponsiveImg
                    src={item.image_url}
                    alt={tc(item.label)}
                    loading="lazy"
                    className="mx-auto max-h-[480px] w-auto max-w-full"
                    renditionWidth={1110}
                  />
                )}
              </button>
            )}

            <div className="flex">
            {/* Date tile. A gold HAIRLINE rather than a filled block — a filled
                tile reads as utility chrome; a hairline reads as the house. */}
            <div
              className="flex w-[68px] shrink-0 flex-col items-center justify-center px-1 py-3.5"
              style={{ borderRight: `1px solid ${markColor}59` }}
            >
              {start ? (
                <>
                  <span
                    className="text-[10px] font-semibold uppercase tracking-[0.18em]"
                    style={{ color: markColor, opacity: markColor === accent ? 1 : 0.75 }}
                  >
                    {formatDate(start, language, { month: 'short' })}
                  </span>
                  <span className="mt-0.5 text-[26px] font-semibold leading-none tracking-tight tabular-nums">
                    {formatDate(start, language, { day: 'numeric' })}
                  </span>
                  {start.y !== currentYear && (
                    <span className="mt-1 text-[10px] tabular-nums opacity-55">{start.y}</span>
                  )}
                </>
              ) : (
                <Clock className="h-5 w-5 opacity-40" />
              )}
            </div>

            {/* Content */}
            <div className="min-w-0 flex-1 px-3.5 py-3">
              {/* The label and the place take up to two lines; their icons stay
                  centred on the first (the margin is half of line height - icon). */}
              <div className="flex items-start gap-1.5">
                {flags.pinned && <Pin className="mt-[4.3125px] h-3 w-3 shrink-0" style={{ color: markColor }} />}
                <p className="two-lines text-[15px] font-semibold leading-snug [--line:1.375em]">{tc(item.label)}</p>
              </div>

              {item.subtitle && (
                <p className="mt-1 flex items-start gap-1 text-[12px] opacity-70">
                  <MapPin className="mt-[3px] h-3 w-3 shrink-0" />
                  <span className="two-lines [--line:1.5em]">{tc(item.subtitle)}</span>
                </p>
              )}

              {start && (
                <p className="mt-0.5 flex items-center gap-1 text-[12px] opacity-70">
                  <Clock className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {flags.all_day || !start.hasTime
                      ? t('events.allDay')
                      : formatTime(start, language, clock)}
                  </span>
                </p>
              )}

              {cta !== 'none' && (
                <div className="mt-2">
                  {interactive ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        if (!onOutboundClick(block.type, block.id, item.id, item.url)) e.preventDefault();
                      }}
                      onTouchStart={() => triggerHaptic('light')}
                      className={`inline-block ${ctaAnimClass}`.trim()}
                    >
                      {label}
                    </a>
                  ) : (
                    label
                  )}
                </div>
              )}
            </div>
            </div>
          </div>
        );
      })}
      {lightbox}
    </div>
  );
}
