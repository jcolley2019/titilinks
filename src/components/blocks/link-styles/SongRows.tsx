// LINK.STYLE.1 — Song rows: numbered lines, no surface. The lines, number,
// label and arrow take the button fill colour, the title the page's text colour.

import { Fragment } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';
import { cn } from '@/lib/utils';
import { LinkAnchor, linkTexts, pageAccent, pageInk, type LinkStyleProps } from './shared';

export function SongRows({
  items,
  theme,
  onLinkClick,
  editMode,
  wrap,
  firstNumber = 1,
}: LinkStyleProps & { /** The first row's number (the link editor shows one row). */ firstNumber?: number }) {
  const { t } = useLanguage();
  const accent = pageAccent(theme);
  const ink = pageInk(theme);
  const line = `2px solid ${accent}`;

  return (
    <div className="link-style" data-link-style="index" style={{ borderTop: line }}>
      {items.map((item, i) => {
        const { title, label } = linkTexts(item, t);
        const row = (
          <LinkAnchor
            item={item}
            editMode={editMode}
            onLinkClick={onLinkClick}
            // The canvas keeps the row's ends clear of the grip and the X.
            className={cn('group flex min-h-[62px] items-center py-4', editMode && 'px-2.5')}
            style={{ borderBottom: line, color: accent, textShadow: ink.textShadow }}
          >
            <span aria-hidden="true" data-link-number className="w-8 shrink-0 text-[11px] font-semibold tabular-nums tracking-[0.08em]">
              {String(firstNumber + i).padStart(2, '0')}
            </span>
            <span className="min-w-0 flex-1" style={{ color: item.title_color || ink.color }}>
              <span data-link-title className="two-lines text-[23px] font-bold leading-[28px] tracking-[-0.01em] [--line:28px]">{title}</span>
            </span>
            {label && (
              <span data-link-label className="ml-3 max-w-[40%] shrink-0 truncate text-[11px] font-semibold uppercase tracking-[0.12em]">
                {label}
              </span>
            )}
            <ArrowUpRight
              aria-hidden="true"
              strokeWidth={2.25}
              className="ml-3 h-[18px] w-[18px] shrink-0 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none"
            />
          </LinkAnchor>
        );
        return <Fragment key={item.id}>{wrap ? wrap(item, row) : row}</Fragment>;
      })}
    </div>
  );
}
