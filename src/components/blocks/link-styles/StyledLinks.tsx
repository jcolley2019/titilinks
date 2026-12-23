// LINK.STYLE.1 — one door to the three link styles, for the block (LinksBlock)
// and for the link editor's preview (LinksEditor).

import type { LinkStyle } from '@/lib/link-styles';
import { GroupedList } from './GroupedList';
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
  if (linkStyle === 'index') return <SongRows {...props} firstNumber={previewNumber} />;
  if (linkStyle === 'wallet') return <WalletCards {...props} compact={previewNumber !== undefined} />;
  return <GroupedList {...props} />;
}
