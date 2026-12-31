// STOREFRONT.LOOK.1 — the Storefront look's pieces, kept out of
// EditableProfileView. The look's CSS is the "STOREFRONT.LOOK.1" block in
// src/index.css; the hours' rules are src/lib/business-hours.ts.
//
//   • the Color band (page style 'band'): the name, the short line and the
//     icons on a band in the page's button colour, directly under the photo;
//   • the status tag on the photo (statusPill 'openNow'): "Open now · closes 8:00 pm";
//   • the hours list (a Text box whose Style is Hours);
//   • the two buttons (the theme's own): two small links side by side.
//
// EditableProfileView provides the page's hours; a block outside a page reads
// null and draws no list.

import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { MapPin } from 'lucide-react';
import { PlatformIcon } from '@/components/PlatformIcon';
import { useLanguage } from '@/hooks/useLanguage';
import { hoursRows, openStatus, statusWords, type BusinessHours } from '@/lib/business-hours';
import { useClock } from '@/hooks/useRegion';
import { coerceLegibleText } from '@/lib/contrast';
import { platformFromUrl } from '@/lib/platform-from-url';
import type { ThemeJson } from '@/lib/theme-defaults';

/** The page's saved opening hours (null: none). */
export const BusinessHoursContext = createContext<BusinessHours | null>(null);
export const useBusinessHours = () => useContext(BusinessHoursContext);

/** The time now, renewed when the minute changes. */
function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      timer = setTimeout(() => { setNow(new Date()); arm(); }, 60_000 - (Date.now() % 60_000) + 50);
    };
    arm();
    return () => clearTimeout(timer);
  }, []);
  return now;
}

/** The band's two colours: the page's button colour, and the button's text
 *  colour where it reads on it (else dark or light). */
export function bandColors(theme: ThemeJson): { band: string; onBand: string } {
  const band = theme.buttons.fill_color;
  return { band, onBand: coerceLegibleText(theme.buttons.text_color, band) };
}

/**
 * The Color band: the name at the left with the short line under it, the icons
 * at the right (their slot is filled by the page's own icon row). A long name
 * wraps; many icons drop under the name.
 */
export function BandSign({
  theme,
  name,
  nameStyle,
  role,
  iconSlot,
}: {
  theme: ThemeJson;
  name: string;
  /** The name's font, size and effect. */
  nameStyle: CSSProperties;
  /** The short line; '' draws none. */
  role: string;
  /** Receives the element the icons are drawn into; absent: no icons. */
  iconSlot?: (el: HTMLDivElement | null) => void;
}) {
  const { band, onBand } = bandColors(theme);
  return (
    <div data-band="" data-name-scrim="off" className="band-sign" style={{ background: band, color: onBand }}>
      <div className="band-words">
        <h1 style={nameStyle}>{name}</h1>
        {role && <p data-role-line="">{role}</p>}
      </div>
      {iconSlot && <div ref={iconSlot} data-band-icons="" className="band-icons" />}
    </div>
  );
}

/**
 * The tag on the photo: "Open now · closes 8:00 pm" / "Closed · opens 7:00 am".
 * Worked out in the business's time zone; it renews when the minute changes.
 */
export function StatusTag({ hours, corner, pulse }: {
  hours: BusinessHours;
  /** 'bottom': 16px from the photo's left and bottom (a Color band page).
   *  'top': at the photo's left, 12px under the sticky top bar (every other page). */
  corner: 'top' | 'bottom';
  /** The page's motion switch. */
  pulse: boolean;
}) {
  const { t, language } = useLanguage();
  const now = useMinuteClock();
  const clock = useClock();
  const status = openStatus(hours, now);
  const words = statusWords(status, t, language === 'es' ? 'es' : 'en', clock);
  return (
    <div data-status-tag={status.open ? 'open' : 'closed'} data-corner={corner} className="status-tag">
      <i aria-hidden="true" className={status.open && pulse ? 'status-dot-pulse' : undefined} />
      <b>{words.head}</b>
      {words.tail && <span>· {words.tail}</span>}
    </div>
  );
}

/**
 * The hours list: the heading, then one row per run of days with the same
 * hours. The row holding today is bold, with a "Today" tag in the band's
 * colours.
 */
export function HoursList({ heading, hours, theme, headingNode }: {
  heading: string;
  hours: BusinessHours;
  theme: ThemeJson;
  /** The Text box's own heading element (its font and size are the block's). */
  headingNode?: ReactNode;
}) {
  const { t, language } = useLanguage();
  const now = useMinuteClock();
  const rows = hoursRows(hours, t, language === 'es' ? 'es' : 'en', now, useClock());
  const { band, onBand } = bandColors(theme);
  return (
    <div data-hours-list="" className="hours-list" style={{ color: theme.typography.text_color }}>
      {headingNode ?? (heading ? <h3>{heading}</h3> : null)}
      <dl>
        {rows.map((row) => (
          <div key={row.label} data-hours-row={row.today ? 'today' : ''}>
            <dt>
              {row.label}
              {row.today && <u data-hours-today="" style={{ background: band, color: onBand }}>{t('hours.today')}</u>}
            </dt>
            <dd>{row.hours}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const MAPS = /(^|\/\/|\.)(maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.|google\.[a-z.]+\/maps|maps\.apple\.com|waze\.com)/i;

/** One of the two buttons: the link's icon (its platform's, a pin for a map) and its title. */
export function PairButton({ href, url, title, filled, ink, page, hideIcon, onClick }: {
  href: string | undefined;
  url: string | null | undefined;
  title: string;
  /** The first of the two is filled with the text colour; the second is outlined. */
  filled: boolean;
  /** The page's text colour, and the page's own colour. */
  ink: string;
  page: string;
  hideIcon?: boolean;
  onClick: (e: React.MouseEvent) => void;
}) {
  const platform = platformFromUrl((url || '').trim());
  const icon = hideIcon ? null
    : MAPS.test(url || '') ? <MapPin aria-hidden="true" size={18} strokeWidth={2} />
    : platform ? <PlatformIcon label={platform} size={18} color="currentColor" /> : null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      data-pair-button={filled ? 'filled' : 'outlined'}
      className="pair-button"
      style={filled ? { background: ink, color: coerceLegibleText(page, ink) } : { color: ink, boxShadow: `inset 0 0 0 1.5px ${ink}` }}
    >
      {icon}
      <span>{title}</span>
    </a>
  );
}
