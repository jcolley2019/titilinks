// LinksBlock — vertical list of LinkButton items.
// Lifted from src/pages/PublicProfile.tsx (the richer public-profile version
// with onOutboundClick, adult-content gating, badge composition, and real
// <a> semantics) as part of Phase 3a. Adds i18n wrapping (tc) on user-facing
// strings.

import { useState, Fragment } from 'react';
import { X, GripVertical, Sparkles } from 'lucide-react';
import { GLASS_AFFORDANCE } from '@/lib/surface';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useLanguage } from '@/hooks/useLanguage';
import { translateContent } from '@/lib/content-i18n';
import { LinkButton } from '@/components/LinkButton';
import { gatedHref, isGated } from '@/lib/adult-gate';
import { linkVisuals, useProfileAvatar } from './link-leading-icon';
import { displayLabel } from '@/lib/link-label';
import type { BlockStyleConfig } from '@/lib/theme-defaults';
import { planLinkLayout, VALID_SIZES, type ItemSize } from '@/lib/link-layout';
import { featuredLinkOf, isMixedBlock, mixesLinks, orderAroundFeatured, planLinkRuns, resolveLinkStyle } from '@/lib/link-styles';
import { useLookTheme } from '@/components/sheet-look';
import { GroupedList } from './link-styles/GroupedList';
import { MainLink } from './link-styles/MainLink';
import { StyledLinks } from './link-styles/StyledLinks';
import { TextTile } from '@/components/showcase-look';
import { PairButton } from '@/components/storefront-look';
import { pageBase, pageInk } from './link-styles/shared';
import type { BlockItem, ThemedBlockProps } from './types';

// Optional edit-mode props. When absent, the block renders byte-identical to
// the public profile (zero-risk for the live view).
type LinksBlockEditProps = {
  editMode?: boolean;
  onItemEdit?: (id: string) => void;
  onItemDelete?: (id: string) => void;
  onItemAdd?: () => void;
  // TL.AI.LINKS.1 — opens the Suggest Links (AI) dialog. Rendered only when
  // provided; no plan check here — the dialog owns the Pro upsell.
  onSuggestAi?: () => void;
  onItemsReorder?: (orderedItemIds: string[]) => void;
};

// Edit-mode per-item shell: drag handle (top-left), tap-to-edit body, and the
// delete (X) badge + inline confirm overlay (top-right). Self-contained sortable
// node mirroring SortablePreviewCard. Never rendered on the public path.
function SortableLinkItem({
  item,
  onItemEdit,
  onItemDelete,
  fixed,
  children,
}: {
  item: BlockItem;
  onItemEdit?: (id: string) => void;
  onItemDelete?: (id: string) => void;
  /** POSTER.PIECES.1 — Song rows' featured card: tap to edit and the X, but no
   *  grip, and the rows being dragged never land on it. */
  fixed?: boolean;
  children: React.ReactNode;
}) {
  const { t } = useLanguage();
  const [confirming, setConfirming] = useState(false);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id, disabled: !!fixed });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition: isDragging ? 'none' : transition,
        opacity: isDragging ? 0.5 : 1,
      }}
      className="relative"
    >
      {/* Drag handle — top-left, mirrors the X badge in the opposite corner.
          Handle-only activation (listeners live here), so a card tap still edits. */}
      {!fixed && (
      <button
        type="button"
        aria-label={t('linksBlock.reorderLink')}
        {...attributes}
        {...listeners}
        className="absolute -top-2 -left-2 z-10 h-6 w-6 rounded-full bg-black/70 text-white/80 ring-1 ring-white/15 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none"
      >
        <GripVertical className="h-3.5 w-3.5" />
      </button>
      )}

      <div onClick={() => onItemEdit?.(item.id)} className="cursor-pointer">
        {children}
      </div>

      {/* Delete (X) — opens inline confirm */}
      <button
        type="button"
        aria-label={t('linksBlock.removeLink')}
        onClick={(e) => { e.stopPropagation(); setConfirming(true); }}
        className="absolute -top-2 -right-2 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white/80 shadow-md ring-1 ring-white/15 hover:bg-black/90 hover:text-white transition-colors"
      >
        <X className="h-3.5 w-3.5" />
      </button>

      {/* Inline confirm overlay — its controls stopPropagation so neither
          tap reaches the card's onItemEdit. */}
      {confirming && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl bg-black/85 backdrop-blur-sm px-4 text-center"
        >
          <p className="text-xs font-semibold text-white">{t('linksBlock.removeThisLink')}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onItemDelete?.(item.id); setConfirming(false); }}
              className="rounded-full bg-red-500/90 px-3 py-1 text-xs font-semibold text-white hover:bg-red-500 transition-colors"
            >
              {t('linksBlock.remove')}
            </button>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setConfirming(false); }}
              className="rounded-full border border-white/25 px-3 py-1 text-xs font-semibold text-white/80 hover:text-white hover:border-white/50 transition-colors"
            >
              {t('linksBlock.cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function LinksBlock({
  block,
  onOutboundClick,
  theme,
  editMode,
  onItemEdit,
  onItemDelete,
  onItemAdd,
  onSuggestAi,
  onItemsReorder,
}: ThemedBlockProps & LinksBlockEditProps) {
  const { t } = useLanguage();
  const tc = (text: string | null | undefined) => translateContent(text, t);
  // Creator's live profile photo — lets a link opt into using the avatar as its
  // leading icon (see leadingIconFor / icon_source).
  const profileAvatar = useProfileAvatar();
  // SHEET.LOOK.1 — the premium theme the page is drawn in (null off a page).
  const lookTheme = useLookTheme();

  // Item-level drag sensors — nested inside the block-level DndContext. Handle-
  // only activation with an 8px threshold so a stationary press still taps.
  const itemSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  if (block.items.length === 0) return null;

  // Parse block style config from title (legacy JSON-in-title pattern)
  let blockStyle: Partial<BlockStyleConfig> = {};
  try {
    const parsed = JSON.parse(block.title || '{}');
    if (parsed.style) {
      blockStyle = parsed.style;
    }
  } catch {
    // Not JSON, ignore
  }

  const handleClick = (e: React.MouseEvent, item: BlockItem) => {
    // ADULT.2c: a gated card is an ordinary card until it is tapped. The tap
    // reports the gate, which raises the modal; the destination is absent from
    // the DOM either way, so nothing can navigate on its own.
    const gated = isGated(item, editMode);
    const shouldNavigate = onOutboundClick(block.type, block.id, item.id, item.url, gated);
    if (gated || !shouldNavigate) {
      e.preventDefault();
    }
  };

  const handleItemDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = block.items.map((i) => i.id);
    const oldIndex = ids.indexOf(active.id as string);
    const newIndex = ids.indexOf(over.id as string);
    if (oldIndex === -1 || newIndex === -1) return;
    onItemsReorder?.(arrayMove(ids, oldIndex, newIndex));
  };

  // Edit canvas only: the two buttons under the links, in every style.
  const addButtons = (
    <>
      {/* Trailing "+" card — add another link (edit preview only) */}
      <button
        type="button"
        onClick={() => onItemAdd?.()}
        className={`w-full rounded-2xl ${GLASS_AFFORDANCE}`}
      >
        + {t('linksBlock.addLink')}
      </button>

      {/* TL.AI.LINKS.1 — "Suggest with AI" door, same glass shape as the "+"
          card above. Edit preview only; the public page never renders it. */}
      {onSuggestAi && (
        <button
          type="button"
          onClick={onSuggestAi}
          data-testid="links-suggest-ai"
          className={`mt-2 w-full rounded-2xl ${GLASS_AFFORDANCE}`}
        >
          <Sparkles className="inline h-4 w-4 mr-1.5 -mt-0.5" aria-hidden="true" />
          {t('linksBlock.suggestAi')}
        </button>
      )}
    </>
  );

  // LINK.STYLE.1 — Song rows, Wallet cards and Grouped list draw the whole block
  // their own way. They ignore each link's size, pair, picture and animation;
  // none of it is changed, so Cards & buttons (everything below) comes back as
  // it was. The style is what the title says: a plan without it has already had
  // it removed (gateBlocksForVisitor, and the editor's own preview blocks).
  const linkStyle = resolveLinkStyle(block.title);
  // SHEET.LOOK.1 — the Sheet theme's main link: in a Grouped list block, the
  // link carrying the featured value is drawn first, as a compact card.
  const main = linkStyle === 'grouped' && lookTheme === 'hoja' ? featuredLinkOf(block.items) : null;
  // SHEET.LOOK.1 — rows and boxes in one block: a link can be a list row among
  // boxes, or a box among list rows (its own style_json.card). A block where no
  // link does, and that has no main link, takes today's paths below, untouched.
  const runs = mixesLinks(linkStyle) ? planLinkRuns(block.items.filter((i) => i !== main), linkStyle) : [];
  const mixed = !!main || (mixesLinks(linkStyle) && isMixedBlock(block.items, linkStyle));
  // POSTER.PIECES.1 — Song rows' featured card is not one of the rows that
  // are dragged: it stays where it is in the saved order. (SHEET.LOOK.1: the
  // same for the main link. TICKET.LOOK.1: and for the featured link of a
  // Wallet cards block on a Ticket page, the open card on top of the stack.)
  // (STOREFRONT.LOOK.1: and for the featured item of a Menu lines block on a Storefront page.)
  const featured = linkStyle === 'index' || (linkStyle === 'wallet' && lookTheme === 'pase') || (linkStyle === 'menu' && lookTheme === 'mostrador') ? featuredLinkOf(block.items) : main;
  const dragged = block.items.filter((i) => i !== featured).map((i) => i.id);
  const handleRowDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = dragged.indexOf(active.id as string);
    const newIndex = dragged.indexOf(over.id as string);
    if (oldIndex === -1 || newIndex === -1) return;
    onItemsReorder?.(orderAroundFeatured(block.items, arrayMove(dragged, oldIndex, newIndex)));
  };
  if (linkStyle !== 'buttons' && !mixed) {
    const shared = { linkStyle, items: block.items, theme, onLinkClick: handleClick };
    if (!editMode) return <StyledLinks {...shared} />;
    return (
      <div className="space-y-3">
        <DndContext sensors={itemSensors} collisionDetection={closestCenter} onDragEnd={featured ? handleRowDragEnd : handleItemDragEnd}>
          <SortableContext items={dragged} strategy={verticalListSortingStrategy}>
            <StyledLinks
              {...shared}
              editMode
              wrap={(item, node, fixed) => (
                <SortableLinkItem item={item} onItemEdit={onItemEdit} onItemDelete={onItemDelete} fixed={fixed}>
                  {node}
                </SortableLinkItem>
              )}
            />
          </SortableContext>
        </DndContext>
        {addButtons}
      </div>
    );
  }

  const resolveSize = (raw: string | null | undefined): ItemSize => {
    if (raw && (VALID_SIZES as readonly string[]).includes(raw)) return raw as ItemSize;
    if (blockStyle.size && (VALID_SIZES as readonly string[]).includes(blockStyle.size)) return blockStyle.size as ItemSize;
    return 'medium';
  };

  // Build a single link card. renderSize is the size to ACTUALLY render (a lone
  // Small is promoted to 'big'); span controls half- vs full-width.
  const buildLinkButton = (item: BlockItem, renderSize: ItemSize, span: 'full' | 'half') => {
    // Per-item style overrides (style_json): border, leading-icon, gradient.
    const sj = (item.style_json && typeof item.style_json === 'object' && !Array.isArray(item.style_json))
      ? (item.style_json as Record<string, any>)
      : null;
    const grad = sj?.bg_gradient as { from?: string; to?: string } | undefined;
    const fillGradient = grad
      ? `linear-gradient(135deg, ${grad.from || '#C9A55C'}, ${grad.to || '#5B3FA0'})`
      : undefined;
    // A per-item background color OR gradient paints the button SOLID (filled).
    const filled = !!item.bg_color || !!fillGradient;
    // bg_color → fill; gradient (no bg_color) → its start color drives contrast.
    const fillBase = item.bg_color || grad?.from;

    // Per-item color overrides synthesize a per-link theme — fill drives the
    // button background color, title_color overrides text_color.
    const itemTheme = (fillBase || item.title_color)
      ? {
          ...theme,
          buttons: {
            ...theme.buttons,
            ...(fillBase ? { fill_color: fillBase } : {}),
            ...(item.title_color ? { text_color: item.title_color } : {}),
          },
        }
      : theme;

    // TL.POLISH.1d — a title that IS the URL reads as a mistake; displayLabel
    // shows the clean hostname instead. Image cards keep their "no title"
    // freedom: a BLANK label on a card that carries an image stays blank rather
    // than gaining a hostname it never had (mirrors the save rule in
    // LinksEditor.buildItemPayload).
    const shownLabel = item.image_url && !(item.label || '').trim()
      ? item.label
      : displayLabel(item.label, item.url);

    const itemBlockStyle = (sj || filled)
      ? {
          ...blockStyle,
          ...(sj?.border_width != null ? { border_width: sj.border_width } : {}),
          ...(sj?.border_color ? { border_color: sj.border_color } : {}),
          ...(filled ? { variant: 'filled' as const, background_opacity: 1 } : {}),
        }
      : blockStyle;

    return (
      <LinkButton
        as="a"
        href={gatedHref(item.url, item.is_adult, editMode)}
        target="_blank"
        rel="noopener noreferrer"
        theme={itemTheme}
        blockStyle={itemBlockStyle}
        fillGradient={fillGradient}
        titleColor={item.title_color || undefined}
        animation={sj?.animation as string | undefined}
        styleJson={sj}
        accessibleLabel={sj?.hide_title === true ? tc(displayLabel(item.label, item.url)) : undefined}
        title={tc(shownLabel)}
        subtitle={item.subtitle ? tc(item.subtitle) : undefined}
        {...linkVisuals(item, profileAvatar)}
        meta={
          item.is_adult && item.badge
            ? `${t('blockItem.adultBadge')} · ${tc(item.badge)}`
            : item.is_adult
            ? t('blockItem.adultBadge')
            : item.badge
            ? tc(item.badge)
            : undefined
        }
        size={renderSize}
        span={span}
        onClick={(e) => handleClick(e, item)}
      />
    );
  };

  // SHOWCASE.LOOK.1 — one half of a pair. Under the Showcase theme a small link
  // in a pair that has no picture is a text tile (its title, its short line, an
  // arrow); with a picture, and on every other page, it is today's small card.
  // STOREFRONT.LOOK.1 — under the Storefront theme a pair is the two buttons:
  // the first filled with the text colour, the second outlined.
  const pairCard = (item: BlockItem, second = false) => (lookTheme === 'mostrador'
    ? (
      <PairButton
        href={gatedHref(item.url, item.is_adult, editMode)}
        url={item.url}
        title={tc(displayLabel(item.label, item.url))}
        filled={!second}
        ink={pageInk(theme).color}
        page={pageBase(theme)}
        hideIcon={(item.style_json as Record<string, unknown> | null)?.icon_source === 'none'}
        onClick={(e) => handleClick(e, item)}
      />
    )
    : lookTheme === 'vitrina' && !item.image_url
    ? (
      <TextTile
        href={gatedHref(item.url, item.is_adult, editMode)}
        title={tc(displayLabel(item.label, item.url))}
        line={[item.is_adult ? t('blockItem.adultBadge') : '', item.subtitle ? tc(item.subtitle) : ''].filter(Boolean).join(' · ') || undefined}
        color={theme.typography.text_color}
        onClick={(e) => handleClick(e, item)}
      />
    )
    : buildLinkButton(item, 'small', 'half'));

  // Pair consecutive Small cards into half-width rows; an unpaired Small falls
  // back to a full-width Big. Shared by both render paths so preview == live.
  const layout = planLinkLayout(block.items, resolveSize);

  // SHEET.LOOK.1 — a block that mixes list rows and boxes (or has the Sheet's
  // main link): the main link first, then each run of neighbours, a grouped
  // list for rows and today's cards and buttons for boxes (Smalls still pair).
  if (mixed) {
    const sortable = (item: BlockItem, node: React.ReactNode, fixed?: boolean) => (editMode
      ? <SortableLinkItem key={item.id} item={item} onItemEdit={onItemEdit} onItemDelete={onItemDelete} fixed={fixed}>{node}</SortableLinkItem>
      : <Fragment key={item.id}>{node}</Fragment>);
    const boxes = (items: BlockItem[]) => planLinkLayout(items, resolveSize).map((row) => {
      if (row.kind === 'pair') {
        return (
          <div key={`${row.items[0].id}-${row.items[1].id}`} className="lb-row">
            {sortable(row.items[0], pairCard(row.items[0]))}
            {sortable(row.items[1], pairCard(row.items[1], true))}
          </div>
        );
      }
      return sortable(row.item, buildLinkButton(row.item, row.kind === 'lone-small' ? 'big' : resolveSize(row.item.size), 'full'));
    });
    const parts = (
      <>
        {main && sortable(main, <MainLink item={main} theme={theme} onLinkClick={handleClick} editMode={editMode} />, true)}
        {runs.map((run) => (run.kind === 'row'
          ? <GroupedList key={run.items[0].id} items={run.items} theme={theme} onLinkClick={handleClick} editMode={editMode} wrap={editMode ? (item, node) => sortable(item, node) : undefined} />
          : <Fragment key={run.items[0].id}>{boxes(run.items)}</Fragment>))}
      </>
    );
    if (!editMode) return <div className="space-y-3" data-links-mixed="">{parts}</div>;
    return (
      <div className="space-y-3" data-links-mixed="">
        <DndContext sensors={itemSensors} collisionDetection={closestCenter} onDragEnd={main ? handleRowDragEnd : handleItemDragEnd}>
          <SortableContext items={dragged} strategy={rectSortingStrategy}>
            {parts}
          </SortableContext>
        </DndContext>
        {addButtons}
      </div>
    );
  }

  // Public render: no DnD. Pairs render side-by-side; everything else full-width.
  if (!editMode) {
    return (
      <div className="space-y-3">
        {layout.map((row) => {
          if (row.kind === 'pair') {
            return (
              <div key={`${row.items[0].id}-${row.items[1].id}`} className="lb-row">
                {pairCard(row.items[0])}
                {pairCard(row.items[1], true)}
              </div>
            );
          }
          const renderSize = row.kind === 'lone-small' ? 'big' : resolveSize(row.item.size);
          return <Fragment key={row.item.id}>{buildLinkButton(row.item, renderSize, 'full')}</Fragment>;
        })}
      </div>
    );
  }

  // Edit render: grid-aware DnD (free axis so a card can move between pair
  // slots) + trailing add button.
  return (
    <div className="space-y-3">
      <DndContext
        sensors={itemSensors}
        collisionDetection={closestCenter}
        onDragEnd={handleItemDragEnd}
      >
        <SortableContext
          items={block.items.map((i) => i.id)}
          strategy={rectSortingStrategy}
        >
          {layout.map((row) => {
            // Pair: two independently sortable half-width cards in one grid row.
            if (row.kind === 'pair') {
              return (
                <div key={`${row.items[0].id}-${row.items[1].id}`} className="lb-row">
                  <SortableLinkItem item={row.items[0]} onItemEdit={onItemEdit} onItemDelete={onItemDelete}>
                    {pairCard(row.items[0])}
                  </SortableLinkItem>
                  <SortableLinkItem item={row.items[1]} onItemEdit={onItemEdit} onItemDelete={onItemDelete}>
                    {pairCard(row.items[1], true)}
                  </SortableLinkItem>
                </div>
              );
            }
            // Lone Small: rendered full-width as Big (revert is announced via a
            // toast from the delete handler — no inline notice).
            if (row.kind === 'lone-small') {
              return (
                <SortableLinkItem key={row.item.id} item={row.item} onItemEdit={onItemEdit} onItemDelete={onItemDelete}>
                  {buildLinkButton(row.item, 'big', 'full')}
                </SortableLinkItem>
              );
            }
            // Full-width single.
            return (
              <SortableLinkItem key={row.item.id} item={row.item} onItemEdit={onItemEdit} onItemDelete={onItemDelete}>
                {buildLinkButton(row.item, resolveSize(row.item.size), 'full')}
              </SortableLinkItem>
            );
          })}
        </SortableContext>
      </DndContext>

      {addButtons}
    </div>
  );
}
