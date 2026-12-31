// TICKET.LOOK.1 — Ticket stubs: the events block as one stub per date (look
// option eventsDisplay 'stub', on any page style). A heading with the number of
// dates still to come (or the creator's own small label), as on the Dates list,
// then one row per event on a surface a little off the page colour: at the left
// the weekday over the day number, cut off from the rest by a dashed line in
// the page colour; the title and "time · place"; and at the right the ticket
// button as an outlined pill, or plain "Full" when the date is sold out.
//
// EventsBlock hands over the events it would draw as cards, already filtered
// and sorted, so every look shows the same events in the same order. The link,
// the sold-out and ended states and the click all follow the cards
// (eventCtaState, safeHref, onOutboundClick). Posters are not drawn here.
// Sizes are the .stub rules in index.css.

import type { CSSProperties } from 'react';
import { colorAt } from '@/components/ticket-look';
import { useLanguage } from '@/hooks/useLanguage';
import { useClock } from '@/hooks/useRegion';
import { triggerHaptic } from '@/hooks/useHapticFeedback';
import { animationClass, resolveAnimation } from '@/lib/animations';
import { translateContent } from '@/lib/content-i18n';
import {
  eventCtaState,
  eventStyleOf,
  formatEventDate,
  formatEventTime,
  hasEnded,
  parseWallClock,
  upcomingEventCount,
} from '@/lib/event-fields';
import { safeHref } from '@/lib/safe-url';
import { isFullBleedTheme, panelSurface } from '@/lib/surface';
import type { ThemeJson } from '@/lib/theme-defaults';
import { pageBase, pageInk } from './link-styles/shared';
import type { BlockItem, BlockWithItems, ClickHandler } from './types';

export function TicketStubs({
  block,
  items,
  heading,
  label = '',
  theme,
  nowKey,
  onOutboundClick,
}: {
  block: BlockWithItems;
  /** The events to draw, in order (EventsBlock's `visible`). */
  items: BlockItem[];
  /** The creator's own heading; '' = "Dates". */
  heading: string;
  /** The creator's own small label; '' = the count. */
  label?: string;
  theme: ThemeJson;
  nowKey: number;
  onOutboundClick: ClickHandler;
}) {
  const { t, language } = useLanguage();
  const clock = useClock();
  const tc = (text: string | null | undefined) => translateContent(text, t);
  const ink = pageInk(theme);
  const photo = isFullBleedTheme(theme) || theme.background?.type === 'image';
  const surface = panelSurface(theme);
  // The cut: the page's own colour, so the stub reads as two pieces of paper.
  const cut = photo ? 'rgba(0,0,0,0.45)' : pageBase(theme);
  const quiet = colorAt(ink.color, 0.74);
  // ANIM.2: the ticket button is a button surface, as the cards' pill is.
  const ctaAnimClass = animationClass(resolveAnimation(theme.buttons.animation, undefined));

  const shows = upcomingEventCount(items, nowKey);
  const count = label || (shows === 1 ? t('poster.show') : t('poster.shows').replace('{n}', String(shows)));
  const title = heading || t('poster.dates');

  return (
    <div className="poster-piece ticket-stubs" data-events-display="stub" data-testid="events-block" style={ink}>
      <div className="stubs-head">
        <h2 className="stubs-heading two-lines" data-dates-heading>{title}</h2>
        <span className="stubs-count" data-dates-count>{count}</span>
      </div>

      <ul className="stubs-rows">
        {items.map((item) => {
          const flags = eventStyleOf(item.style_json);
          const start = parseWallClock(item.starts_at);
          const ended = hasEnded(item, nowKey);
          const href = safeHref(item.url);
          const cta = eventCtaState(!!href, !!flags.sold_out, ended);
          const time = start
            ? flags.all_day || !start.hasTime ? t('events.allDay') : formatEventTime(start, language, clock)
            : '';
          const place = item.subtitle ? tc(item.subtitle) : '';

          return (
            <li
              key={item.id}
              data-stub
              className="stub"
              style={{
                background: surface.background,
                ...(surface.backdropFilter ? { backdropFilter: surface.backdropFilter, WebkitBackdropFilter: surface.backdropFilter } : null),
                // Greyed, not hidden — only the creator ever sees an ended event.
                opacity: ended ? 0.45 : 1,
                '--stub-quiet': quiet,
              } as CSSProperties}
            >
              <div className="stub-date" style={{ borderRightColor: cut }}>
                {start && (
                  <>
                    <span className="stub-weekday" data-stub-weekday>{formatEventDate(start, language, { weekday: 'short' }).replace(/\.$/, '')}</span>
                    <span className="stub-day" data-stub-day>{String(start.d).padStart(2, '0')}</span>
                  </>
                )}
              </div>

              <div className="stub-text">
                <p className="stub-title" data-dates-title>{tc(item.label)}</p>
                {(time || place) && (
                  <p className="stub-place" data-dates-place>
                    {time}{time && place ? ' · ' : ''}{place}
                  </p>
                )}
              </div>

              {cta === 'active' ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-dates-button
                  onClick={(e) => {
                    if (!onOutboundClick(block.type, block.id, item.id, item.url)) e.preventDefault();
                  }}
                  onTouchStart={() => triggerHaptic('light')}
                  className={`stub-button ${ctaAnimClass}`.trim()}
                  style={{ borderColor: colorAt(ink.color, 0.4) }}
                >
                  <span className="stub-button-label">{tc(item.cta_label) || t('poster.tickets')}</span>
                </a>
              ) : cta !== 'none' ? (
                // Sold out (or ended): the word, no pill, and never a link.
                <span className="stub-words" data-dates-words>
                  {cta === 'sold_out' ? t('ticket.full') : t('events.ended')}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
