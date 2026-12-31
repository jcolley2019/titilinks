// LOCALE.1 — counts and percentages in the app's language. Spanish is written
// the Colombian and Venezuelan way (12.480 / 25,2 % / 1,2 M); English is written
// as it always was. Ours rather than the browser's: plain "es" is Spain's
// (1204), and the browsers disagree on the rest. Pure.

const NBSP = '\u00a0';

/** 12480 → "12.480" in Spanish; in English "12480", or "12,480" when `grouped`. */
export function formatCount(n: number, language: string, grouped = false): string {
  if (language === 'es') return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return grouped ? n.toLocaleString('en-US') : String(n);
}

/** "25.2" (or 25.2) → "25,2 %" in Spanish, "25.2%" in English. */
export function formatPercent(value: number | string, language: string): string {
  return language === 'es' ? `${String(value).replace('.', ',')}${NBSP}%` : `${value}%`;
}

/** "1.2M" → "1,2 M" in Spanish; English unchanged. */
export function localShorthand(text: string, language: string): string {
  return language === 'es' ? text.replace('.', ',').replace(/(\d)([KM])$/, `$1${NBSP}$2`) : text;
}

/** 1200000 → "1.2M" / "1,2 M"; 1200 → "1.2K" / "1,2 K". */
export function formatCompact(n: number, language: string): string {
  const short = n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`
    : n >= 1_000 ? `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}K`
      : `${n}`;
  return localShorthand(short, language);
}
