// CREDITS.LOOK.1 — Credits: one row per link, as a film's credits are set. The
// link's small label is the role, right-aligned in its own column; the link's
// title is the name beside it. No surface, no border, no arrow. Pictures, short
// lines and card details are not drawn in this style. (Rules: index.css.)

import { Fragment } from 'react';
import { useLanguage } from '@/hooks/useLanguage';
import { cn } from '@/lib/utils';
import { LinkAnchor, linkTexts, pageInk, type LinkStyleProps } from './shared';

export function CreditPairs({ items, theme, onLinkClick, editMode, wrap }: LinkStyleProps) {
  const { t } = useLanguage();
  const ink = pageInk(theme);

  return (
    <div className="link-style credit-pairs" data-link-style="credits" style={{ color: ink.color, textShadow: ink.textShadow }}>
      {items.map((item) => {
        const { title, label } = linkTexts(item, t);
        const row = (
          <LinkAnchor
            item={item}
            editMode={editMode}
            onLinkClick={onLinkClick}
            // The canvas keeps the row's ends clear of the grip and the X.
            className={cn('credit-pair', editMode && 'px-2.5')}
          >
            {/* The role's column is kept when a link has no small label: its value starts where the others do. */}
            <span data-link-label={label ? '' : undefined} className="credit-role">{label}</span>
            <span data-link-title className="credit-value" style={item.title_color ? { color: item.title_color } : undefined}>{title}</span>
          </LinkAnchor>
        );
        return <Fragment key={item.id}>{wrap ? wrap(item, row) : row}</Fragment>;
      })}
    </div>
  );
}
