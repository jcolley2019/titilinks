// LOCALE.1 — Settings: the language of the page, the currency of its prices and
// the clock of its times. Every choice is saved at once, like the language above it.

import { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/hooks/useLanguage';
import { toast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { browserTimeZone } from '@/lib/business-hours';
import { CURRENCIES, readRegion, type Clock, type CurrencyCode, type PageLanguage, type Region } from '@/lib/region';
import { defaultRegion } from '@/lib/region-defaults';
import { ensureRegion, saveRegion } from '@/lib/region-store';
import { countryName } from '@/lib/whatsapp';
import { cn } from '@/lib/utils';

const CONTROL = 'h-10 w-[132px] shrink-0 [&>span]:line-clamp-2';
/** A closed control's words: one line, or two small ones when they are long. */
const Shown = ({ children }: { children: string }) => (
  <span className={cn('min-w-0 text-left', children.length > 12 ? 'whitespace-normal text-xs leading-tight' : 'truncate')}>{children}</span>
);

export function RegionCard() {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [pageId, setPageId] = useState<string | null>(null);
  const [region, setRegion] = useState<Region>(() => defaultRegion(browserTimeZone(), language));

  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      const { data, error } = await supabase.from('pages').select('id, theme_json').eq('user_id', user.id).maybeSingle();
      if (error) console.error('[region] read failed:', error);
      if (!active || !data) return;
      const saved = readRegion((await ensureRegion(data, language)).theme_json);
      if (!active) return;
      if (saved) setRegion(saved);
      setPageId(data.id);
    })();
    return () => { active = false; };
    // The page is read once; a language switch does not re-read it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const save = async (patch: Partial<Region>) => {
    if (!pageId) return;
    const before = region;
    setRegion({ ...before, ...patch });
    if (await saveRegion(pageId, patch, before)) return;
    setRegion((now) => {
      const undone = { ...now };
      for (const key of Object.keys(patch) as Array<keyof Region>) Object.assign(undone, { [key]: before[key] });
      return undone;
    });
    toast({ title: t('region.saveFailed'), variant: 'destructive' });
  };

  const languageName: Record<PageLanguage, string> = { es: t('settings.languageEs'), en: t('settings.languageEn'), visitor: t('region.visitor') };
  // "Peso colombiano" → "Peso"; "Colombian peso" → "Peso".
  const shortCurrency = (code: CurrencyCode) => {
    const words = t(`currency.${code}`).split(' ');
    const word = language === 'es' ? words[0] : words[words.length - 1];
    return word.charAt(0).toUpperCase() + word.slice(1);
  };
  const row = (id: string, label: string, desc: string, control: React.ReactNode) => (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <Label id={id} className="text-base font-medium">{label}</Label>
        <p className="text-sm text-muted-foreground">{desc}</p>
      </div>
      {control}
    </div>
  );

  return (
    <Card className="bg-card border-border" data-testid="settings-region">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-primary" />
          {t('region.title')}
        </CardTitle>
        <CardDescription>{t('region.desc')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {row('region-language-label', t('region.pageLanguage'), t('region.pageLanguageDesc'), (
          <Select value={region.pageLanguage} disabled={!pageId} onValueChange={(v) => void save({ pageLanguage: v as PageLanguage })}>
            <SelectTrigger aria-labelledby="region-language-label" data-testid="region-language" className={CONTROL}>
              <Shown>{languageName[region.pageLanguage]}</Shown>
            </SelectTrigger>
            <SelectContent align="end">
              {(['es', 'en', 'visitor'] as const).map((v) => <SelectItem key={v} value={v}>{languageName[v]}</SelectItem>)}
            </SelectContent>
          </Select>
        ))}
        {row('region-currency-label', t('region.currency'), t('region.currencyDesc'), (
          <Select value={region.currency} disabled={!pageId} onValueChange={(v) => void save({ currency: v as CurrencyCode })}>
            <SelectTrigger aria-labelledby="region-currency-label" data-testid="region-currency" className={CONTROL}>
              <Shown>{`${region.currency} · ${shortCurrency(region.currency)}`}</Shown>
            </SelectTrigger>
            <SelectContent align="end">
              {CURRENCIES.map((code) => <SelectItem key={code} value={code}>{`${code} · ${t(`currency.${code}`)}`}</SelectItem>)}
            </SelectContent>
          </Select>
        ))}
        {row('region-clock-label', t('region.clock'), t('region.clockDesc'), (
          <div
            role="radiogroup"
            aria-labelledby="region-clock-label"
            data-testid="region-clock"
            className={cn(CONTROL, 'flex items-center rounded-md border border-input bg-background p-1 text-sm')}
          >
            {(['12', '24'] as const satisfies readonly Clock[]).map((clock) => (
              <button
                key={clock}
                type="button"
                role="radio"
                aria-checked={region.clock === clock}
                disabled={!pageId}
                data-testid={`region-clock-${clock}`}
                onClick={() => { if (region.clock !== clock) void save({ clock }); }}
                className={cn(
                  'flex h-full flex-1 items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  region.clock === clock ? 'bg-primary font-medium text-primary-foreground' : 'text-muted-foreground',
                )}
              >
                {clock} h
              </button>
            ))}
          </div>
        ))}
        <p className="text-xs text-muted-foreground" data-testid="region-note">
          {region.country
            ? t('region.note').replace('{country}', countryName({ iso: region.country, name: region.country }, language))
            : t('region.noteUnknown')}
        </p>
      </CardContent>
    </Card>
  );
}
