// STOREFRONT.LOOK.1 — the opening hours of a Text box in the Hours style: seven
// rows (a switch, the day, when it opens, when it closes; a day switched off
// reads "Closed"), the time zone the times are in, and the switch that shows
// "Open now" on the photo (Pro). One column, made for the narrow panel.

import { Switch } from '@/components/ui/switch';
import { useLanguage } from '@/hooks/useLanguage';
import { useClock } from '@/hooks/useRegion';
import { PlanLockTag } from '@/components/PlanLock';
import { formatTime, zoneName, type BusinessHours, type DayHours } from '@/lib/business-hours';

const pad = (n: number) => String(n).padStart(2, '0');
/** Every quarter of an hour of a day, as it is stored. */
const TIMES = Array.from({ length: 96 }, (_, i) => `${pad(Math.floor(i / 4))}:${pad((i % 4) * 15)}`);
const OPEN_DEFAULT: DayHours = ['09:00', '18:00'];

export function HoursFields({
  hours,
  onChange,
  showTag,
  onShowTag,
  tagLocked,
  lockHint,
}: {
  hours: BusinessHours;
  onChange: (hours: BusinessHours) => void;
  showTag: boolean;
  onShowTag: (on: boolean) => void;
  tagLocked: boolean;
  lockHint: string;
}) {
  const { t, language } = useLanguage();
  const lang = language === 'es' ? 'es' : 'en';
  const clock = useClock();
  const setDay = (index: number, day: DayHours | null) =>
    onChange({ ...hours, days: hours.days.map((d, i) => (i === index ? day : d)) });
  const timeBox = (index: number, slot: 0 | 1, label: string) => {
    const day = hours.days[index]!;
    return (
      <select
        aria-label={`${t(`hours.day.${index}`)}: ${label}`}
        data-testid={`hours-${slot ? 'close' : 'open'}-${index}`}
        value={day[slot]}
        onChange={(e) => setDay(index, slot ? [day[0], e.target.value] : [e.target.value, day[1]])}
        className="h-9 w-[80px] shrink-0 appearance-none rounded-lg border border-white/10 bg-white/5 px-1 text-center text-[13px] text-white focus:outline-none focus:ring-1 focus:ring-[#C9A55C]/50"
        style={{ textAlignLast: 'center' }}
      >
        {(TIMES.includes(day[slot]) ? TIMES : [...TIMES, day[slot]].sort()).map((time) => (
          <option key={time} value={time} style={{ color: '#111', backgroundColor: '#fff' }}>{formatTime(time, lang, clock)}</option>
        ))}
      </select>
    );
  };
  return (
    <div className="space-y-3" data-testid="hours-fields">
      <div className="space-y-1">
        <p className="text-xs text-white/60">{t('hours.opening')}</p>
        <div className="space-y-2">
          {hours.days.map((day, index) => (
            <div key={index} data-testid={`hours-row-${index}`} className="flex min-w-0 items-center gap-1.5">
              <Switch
                checked={!!day}
                onCheckedChange={(on) => setDay(index, on ? OPEN_DEFAULT : null)}
                aria-label={t(`hours.day.${index}`)}
                className="shrink-0 data-[state=checked]:bg-[#C9A55C]"
              />
              <span className={`min-w-0 flex-1 truncate text-sm ${day ? 'text-white' : 'text-white/50'}`}>{t(`hours.day.${index}`)}</span>
              {day ? (
                <>
                  {timeBox(index, 0, t('hours.opensAt'))}
                  <span aria-hidden="true" className="shrink-0 text-white/30">–</span>
                  {timeBox(index, 1, t('hours.closesAt'))}
                </>
              ) : (
                <span data-testid={`hours-closed-${index}`} className="w-[179px] shrink-0 text-sm text-white/50">{t('hours.closed')}</span>
              )}
            </div>
          ))}
        </div>
        <p data-testid="hours-zone" className="pt-1 text-xs leading-relaxed text-white/45">{t('hours.zoneNote').replace('{zone}', zoneName(hours.tz, lang))}</p>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-3">
        <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-sm text-white">
          {t('hours.showTag')}
          {tagLocked && <PlanLockTag hint={lockHint} />}
        </span>
        <Switch
          data-testid="hours-show-tag"
          checked={showTag}
          onCheckedChange={onShowTag}
          aria-label={t('hours.showTag')}
          className="shrink-0 data-[state=checked]:bg-[#C9A55C]"
        />
      </div>
    </div>
  );
}
