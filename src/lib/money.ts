// LOCALE.1 — prices: the one reader of what a creator types in a price box and
// the one writer of a price on the page. Pure. Unit-tested by scripts/region.test.mjs.
//
// Each price is written the way its own currency's country writes it, in every
// app language. The table is ours rather than the browser's: Safari and Chrome
// carry different symbols and spacings for several of these. US dollars keep
// the browser's en-US format, exactly as prices have always been shown.

const NBSP = '\u00a0';

interface Writing {
  /** What stands before the number, its space included. */
  before?: string;
  after?: string;
  thousands: string;
  decimal: string;
  /** 0 = a currency whose prices have no cents. */
  cents: 0 | 2;
}
const DOTS = { thousands: '.', decimal: ',' } as const;
const COMMAS = { thousands: ',', decimal: '.' } as const;
const WRITING: Record<string, Writing> = {
  COP: { before: `$${NBSP}`, ...DOTS, cents: 0 },
  VES: { before: `Bs.${NBSP}`, ...DOTS, cents: 2 },
  MXN: { before: '$', ...COMMAS, cents: 2 },
  ARS: { before: `$${NBSP}`, ...DOTS, cents: 2 },
  CLP: { before: '$', ...DOTS, cents: 0 },
  PEN: { before: `S/${NBSP}`, ...COMMAS, cents: 2 },
  BRL: { before: `R$${NBSP}`, ...DOTS, cents: 2 },
  UYU: { before: `$${NBSP}`, ...DOTS, cents: 2 },
  BOB: { before: `Bs${NBSP}`, ...DOTS, cents: 2 },
  PYG: { before: `Gs.${NBSP}`, ...DOTS, cents: 0 },
  DOP: { before: 'RD$', ...COMMAS, cents: 2 },
  GTQ: { before: `Q${NBSP}`, ...COMMAS, cents: 2 },
  CRC: { before: '₡', ...DOTS, cents: 2 },
  EUR: { after: `${NBSP}€`, ...DOTS, cents: 2 },
  GBP: { before: '£', ...COMMAS, cents: 2 },
  CAD: { before: '$', ...COMMAS, cents: 2 },
  AUD: { before: '$', ...COMMAS, cents: 2 },
  JPY: { before: '¥', ...COMMAS, cents: 0 },
};

/** Whether this currency's prices are whole numbers. */
export const hasNoCents = (currency: string | null | undefined): boolean => WRITING[currency || 'USD']?.cents === 0;

/** 1234567.5 in digits, with these marks: "1.234.567,50". */
function digitsOf(amount: number, decimals: number, { thousands, decimal }: { thousands: string; decimal: string }): string {
  const [whole, cents] = amount.toFixed(decimals).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
  return cents ? `${grouped}${decimal}${cents}` : grouped;
}

/**
 * A price as visitors read it: "$ 25.000", "$250.00", "25,00 €", "$29.99".
 * `whole`: a menu line's rule — a whole amount is written without decimals.
 */
export function formatPrice(amount: number, currency: string | null | undefined, { whole = false }: { whole?: boolean } = {}): string {
  const code = currency || 'USD';
  const writing = WRITING[code];
  const decimals = writing?.cents === 0 || (whole && Number.isInteger(amount)) ? 0 : 2;
  if (writing) return `${writing.before ?? ''}${digitsOf(amount, decimals, writing)}${writing.after ?? ''}`;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      ...(whole ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals } : null),
    }).format(amount);
  } catch {
    return `$${amount.toFixed(decimals)}`;
  }
}

/** A menu price: whole amounts without decimals ($45, $ 25.000), any other with
 *  two ($5.50). null when there is no price. */
export function menuPrice(price: unknown, currency: string | null | undefined): string | null {
  const amount = typeof price === 'number' ? price : typeof price === 'string' && price.trim() ? Number(price) : NaN;
  if (!Number.isFinite(amount) || amount < 0) return null;
  return formatPrice(amount, currency, { whole: true });
}

/** Digits and marks alone: "$ 25.000", "25,00 €" and "Bs. 12" lose their symbol, its dot included. */
export const priceCharacters = (typed: string): string => typed.replace(/\p{L}+\.?|[^\d.,]/gu, '');

/**
 * The number a creator typed, either way of writing it; null when there is none.
 *   "25.000" and "25,000" → 25000 (one mark, then exactly three digits)
 *   "25.5", "25,50"       → 25.5  (a mark, then one or two digits)
 *   "1.250,50", "1,250.50" → 1250.5; "1.250.000" → 1250000
 * A currency with no cents keeps none.
 */
export function readPrice(typed: string, currency: string | null | undefined): number | null {
  // A mark with no digit after it is not one.
  const text = priceCharacters(typed).replace(/^[.,]+(?=\d+[.,])|[.,]+$/g, '');
  if (!/\d/.test(text)) return null;
  const last = Math.max(text.lastIndexOf('.'), text.lastIndexOf(','));
  let amount: number;
  if (last < 0) amount = Number(text);
  else {
    const mark = text[last];
    const tail = text.slice(last + 1);
    const head = text.slice(0, last);
    // "0.500" is half of something: no thousands start with a zero.
    const thousands = tail.length === 3 ? !/^0*$/.test(head) : tail.length > 3 && head.includes(mark);
    amount = Number(thousands ? text.replace(/[.,]/g, '') : `${head.replace(/[.,]/g, '') || '0'}.${tail}`);
  }
  if (!Number.isFinite(amount)) return null;
  return settlePrice(amount, currency);
}

/** An amount as this currency can hold it: whole, or to the cent. */
export function settlePrice(amount: number, currency: string | null | undefined): number {
  return hasNoCents(currency) ? Math.round(amount) : Math.round(amount * 100) / 100;
}

/** A saved price as it is edited: the number alone, in the currency's own marks. */
export function editablePrice(amount: number, currency: string | null | undefined): string {
  return String(settlePrice(amount, currency)).replace('.', WRITING[currency || 'USD']?.decimal ?? '.');
}

/** The grey sample in an empty price box, in the currency's own writing. */
export function samplePrice(currency: string | null | undefined, which: 'price' | 'compare'): string {
  const writing = WRITING[currency || 'USD'] ?? { ...COMMAS, cents: 2 };
  if (writing.cents === 0) return digitsOf(which === 'price' ? 25000 : 39000, 0, writing);
  return digitsOf(which === 'price' ? 29.99 : 39.99, 2, writing);
}
