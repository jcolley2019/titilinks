// LINK.STYLE.1 — one door to the link styles (CREDITS.LOOK.1 added Credits), for the block (LinksBlock)
// and for the link editor's preview (LinksEditor).

import { useLookTheme } from '@/components/sheet-look';
import type { LinkStyle } from '@/lib/link-styles';
import { CreditPairs } from './CreditPairs';
import { GroupedList } from './GroupedList';
import { MenuLines } from './MenuLines';
import { PassStack } from './PassStack';
import { SongRows } from './SongRows';
import { WalletCards } from './WalletCards';
import type { LinkStyleProps } from './shared';

export function StyledLinks({
  linkStyle,
  previewNumber,
  ...props
}: LinkStyleProps & {
  linkStyle: Exclude<LinkStyle, 'buttons'>;
  /** Set by the link editor's one-link preview: the link's place in the block. */
  previewNumber?: number;
}) {
  // TICKET.LOOK.1 — on a page that wears the Ticket theme, Wallet cards are the
  // stack of passes. Everywhere else they are today's cards.
  const passes = useLookTheme() === 'pase';
  if (linkStyle === 'credits') return <CreditPairs {...props} />;
  // STOREFRONT.LOOK.1 — Menu lines.
  if (linkStyle === 'menu') return <MenuLines {...props} />;
  if (linkStyle === 'index') return <SongRows {...props} firstNumber={previewNumber} />;
  if (linkStyle === 'wallet' && passes) return <PassStack {...props} />;
  if (linkStyle === 'wallet') return <WalletCards {...props} compact={previewNumber !== undefined} />;
  return <GroupedList {...props} />;
}
