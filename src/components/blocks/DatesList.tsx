// POSTER.PIECES.1 — Dates list: the events block as a ledger. A heading with
// the number of dates still to come (or the creator's own small label,
// POSTER.LOOK.1), then one line per event between 2px rules:
// the day and month, the title, "time · venue, city", and an outlined button.
// The time comes first and never breaks apart, so when that line is cut at two
// lines the cut falls on the place.
//
// EventsBlock hands over the events it would draw as cards, already filtered
// and sorted, so both looks show the same events in the same order. The link,
// the sold-out and ended states and the click all follow the cards
// (eventCtaState, safeHref, onOutboundClick). Posters are not drawn here.
// Day, title and place take the page's text colour; the rules, the month and
// the button's outline take the button fill colour (pageAccent).

import type { CSSProperties } from 'react';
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
import { longestWord } from '@/lib/link-styles';
import { safeHref } from '@/lib/safe-url';
import type { ThemeJson } from '@/lib/theme-defaults';
import { pageAccent, pageInk } from './link-styles/shared';
import type { BlockItem, BlockWithItems, ClickHandler } from './types';

export function DatesList({
  block,
  items,
  heading,
  label = '',
  theme,
  nowKey,
  currentYear,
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
  currentYear: number;
  onOutboundClick: ClickHandler;
}) {
  const { t, language } = useLanguage();
  const clock = useClock();
  const tc = (text: string | null | undefined) => translateContent(text, t);
  const accent = pageAccent(theme);
  const ink = pageInk(theme);
  const rule = `2px solid ${accent}`;
  // ANIM.2: the ticket button is a button surface, as the cards' pill is.
  const ctaAnimClass = animationClass(resolveAnimation(theme.buttons.animation, undefined));

  const shows = upcomingEventCount(items, nowKey);
  const count = label || (shows === 1 ? t('poster.show') : t('poster.shows').replace('{n}', String(shows)));
  const title = heading || t('poster.dates');

  return (
    <div className="poster-piece dates-list" data-events-display="ledger" data-testid="events-block" style={ink}>
      {/* (--longest and --small: the letters in the title's longest word and in the
          small label, for a theme that sizes the title to fit its line.) */}
      <div className="dates-head" style={{ '--longest': longestWord(title), '--small': count.length } as CSSProperties}>
        <h2 className="dates-heading two-lines" data-dates-heading>{title}</h2>
        <span className="dates-small dates-count" data-dates-count>{count}</span>
      </div>

      <ul className="dates-rows" style={{ borderTop: rule }}>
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
              data-dates-row
              className="dates-row"
              // Greyed, not hidden — only the creator ever sees an ended event.
              style={{ borderBottom: rule, opacity: ended ? 0.45 : 1 }}
            >
              <div className="dates-date">
                {start && (
                  <>
                    <span className="dates-day" data-dates-day>{String(start.d).padStart(2, '0')}</span>
                    <span className="dates-when">
                      <span className="dates-small" data-dates-month style={{ color: accent }}>
                        {formatEventDate(start, language, { month: 'short' })}
                      </span>
                      {start.y !== currentYear && <span className="dates-year" data-dates-year>{start.y}</span>}
                    </span>
                  </>
                )}
              </div>

              <div className="dates-text">
                <p className="dates-title two-lines" data-dates-title>{tc(item.label)}</p>
                {(time || place) && (
                  <p className="dates-place two-lines" data-dates-place>
                    {/* The dot stays with the time: a line never starts with it. */}
                    {time && <span className="whitespace-nowrap" data-dates-time>{place ? `${time} ·` : time}</span>}
                    {time && place ? ' ' : ''}
                    {place}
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
                  className={`dates-small dates-button ${ctaAnimClass}`.trim()}
                  style={{ border: rule }}
                >
                  <span className="dates-button-label">{tc(item.cta_label) || t('poster.tickets')}</span>
                </a>
              ) : cta !== 'none' ? (
                // Sold out (or ended): the words, no box, and never a link.
                <span className="dates-small dates-words" data-dates-words>
                  {cta === 'sold_out' ? t('events.soldOut') : t('events.ended')}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
