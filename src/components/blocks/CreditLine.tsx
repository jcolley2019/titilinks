// CREDITS.LOOK.1 — Credit line: a text block drawn as the credit line at the
// foot of a film poster. One centred paragraph of narrow capitals; each credit
// is its role in smaller letters, then its name, and the credits follow one
// another with a space between. (Rules: index.css.)

import { Fragment, type CSSProperties } from 'react';
import type { BillingCredit } from '@/lib/text-block-config';
import type { ThemeJson } from '@/lib/theme-defaults';

export function CreditLine({ credits, theme }: { credits: BillingCredit[]; theme: ThemeJson }) {
  if (credits.length === 0) return null;
  return (
    <p data-text-display="billing" className="credit-line" style={{ '--credit-ink': theme.typography.text_color } as CSSProperties}>
      {credits.map((credit, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          {credit.role && <span data-credit-role="" className="credit-line-role">{credit.role}</span>}
          {credit.role && credit.name && ' '}
          {credit.name && <span data-credit-name="">{credit.name}</span>}
        </Fragment>
      ))}
    </p>
  );
}
