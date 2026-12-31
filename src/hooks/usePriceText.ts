// LOCALE.1 — a price box. While it is being typed in, it holds what was typed;
// otherwise it shows the price as visitors read it ("$ 25.000"). Used by the
// product editor and the menu line's price.

import { useState, type ChangeEvent } from 'react';
import { editablePrice, formatPrice, priceCharacters, readPrice } from '@/lib/money';

/** The database's limit for a price (numeric 10,2). */
const TOO_MUCH = 100_000_000;

export function usePriceText(
  amount: number | null | undefined,
  currency: string | null | undefined,
  onAmount: (amount: number | null) => void,
  options: { whole?: boolean } = {},
) {
  /** What is being typed; null = not being edited. */
  const [typed, setTyped] = useState<string | null>(null);
  return {
    input: {
      type: 'text',
      inputMode: 'decimal' as const,
      value: typed ?? (amount == null ? '' : formatPrice(amount, currency, options)),
      onFocus: () => setTyped(amount == null ? '' : editablePrice(amount, currency)),
      onBlur: () => setTyped(null),
      onChange: (e: ChangeEvent<HTMLInputElement>) => {
        const text = priceCharacters(e.target.value);
        const next = readPrice(text, currency);
        if (next !== null && next >= TOO_MUCH) return;
        setTyped(text);
        onAmount(next);
      },
    },
    clear: () => { setTyped((prev) => (prev === null ? null : '')); onAmount(null); },
  };
}
