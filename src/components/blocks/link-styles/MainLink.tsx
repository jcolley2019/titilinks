// SHEET.LOOK.1 — the Sheet theme's main link: the one link a Grouped list
// block draws first, as a compact card (the link whose style_json.card is
// 'featured', the value Song rows' featured card uses). A 64px picture when the
// link has one, the title, the short line under it, and the link's label in a
// capsule of the accent colour.
// The whole card is one link: the same href, 18+ gate and click as a row.
// Sizes are the .main-link rules in index.css.

import { useLanguage } from '@/hooks/useLanguage';
import { coerceLegibleText } from '@/lib/contrast';
import { cardSurface, sheetQuietText } from '@/lib/surface';
import type { ThemeJson } from '@/lib/theme-defaults';
import type { BlockItem } from '../types';
import { Picture } from './FeaturedLink';
import { LinkAnchor, linkTexts, pageAccent, pageInk, type LinkClick } from './shared';

const PICTURE_PX = 64;

export function MainLink({
  item,
  theme,
  onLinkClick,
  editMode,
}: {
  item: BlockItem;
  theme: ThemeJson;
  onLinkClick: LinkClick;
  editMode?: boolean;
}) {
  const { t } = useLanguage();
  const { title, subtitle, label } = linkTexts(item, t);
  const accent = pageAccent(theme);

  return (
    <LinkAnchor
      item={item}
      editMode={editMode}
      onLinkClick={onLinkClick}
      className="link-style main-link"
      style={{ background: cardSurface(theme).background, ...pageInk(theme) }}
    >
      <Picture item={item} px={PICTURE_PX} className="main-link-picture" />
      <span className="main-link-text" style={item.title_color ? { color: item.title_color } : undefined}>
        <span data-link-title className="main-link-title two-lines">{title}</span>
        {subtitle && <span className="main-link-subtitle" style={{ color: item.title_color ? undefined : sheetQuietText(theme) }}>{subtitle}</span>}
      </span>
      {label && (
        // The button colour, and the button's text colour where it reads on it.
        <span data-link-label className="main-link-label" style={{ background: accent, color: coerceLegibleText(theme.buttons.text_color, accent) }}>
          {label}
        </span>
      )}
    </LinkAnchor>
  );
}
