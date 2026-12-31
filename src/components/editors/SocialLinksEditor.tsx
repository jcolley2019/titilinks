import { useState, useEffect } from 'react';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { PlatformIcon } from '@/components/PlatformIcon';
import { CSS } from '@dnd-kit/utilities';
import { supabase } from '@/integrations/supabase/client';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { 
  Loader2,
  Share2,
  Plus,
  GripVertical,
  Trash2,
  ChevronDown,
  ChevronUp,
  Search,
  Check,
  X,
} from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';
import { useWhatsAppCountry } from '@/hooks/useWhatsAppCountry';
import { whatsAppUrlFrom } from '@/lib/whatsapp';
import { useDirtyBaseline } from '@/hooks/useDirtyBaseline';
import type { Tables } from '@/integrations/supabase/types';
import { ITEM_CAPS, validateUrl } from '@/lib/validation';
import { PLATFORM_CATALOG as PLATFORM_CATEGORIES, PICKER_CATALOG, platformHint } from '@/lib/platform-catalog';
import { isAdultPlatformLabel } from '@/lib/adult-gate';
import { planSocialSave } from '@/lib/social-save';

const MAX_ITEMS = ITEM_CAPS.social_links;

type BlockItem = Tables<'block_items'>;

// Maps a platform's bare handle/username to its full profile URL.
const SOCIAL_URL_BUILDERS: Record<string, (h: string, whatsAppIso: string) => string> = {
  'TikTok': (h) => `https://tiktok.com/@${h}`,
  'Instagram': (h) => `https://instagram.com/${h}`,
  'YouTube': (h) => `https://youtube.com/@${h}`,
  'Facebook': (h) => `https://facebook.com/${h}`,
  'X (Twitter)': (h) => `https://x.com/${h}`,
  'Snapchat': (h) => `https://snapchat.com/add/${h}`,
  'Threads': (h) => `https://threads.com/@${h}`,
  'Pinterest': (h) => `https://pinterest.com/${h}`,
  'LinkedIn': (h) => `https://linkedin.com/in/${h}`,
  'GitHub': (h) => `https://github.com/${h}`,
  'Telegram': (h) => `https://t.me/${h}`,
  'WhatsApp': (h, country) => whatsAppUrlFrom(h, country),
  'Calendly': (h) => `https://calendly.com/${h}`,
  'SoundCloud': (h) => `https://soundcloud.com/${h}`,
  'PayPal': (h) => `https://paypal.me/${h}`,
  'Venmo': (h) => `https://venmo.com/u/${h}`,
  'Cash App': (h) => `https://cash.app/$${h.replace(/^\$/, '')}`,
  'Twitch': (h) => `https://twitch.tv/${h}`,
  'Kick': (h) => `https://kick.com/${h}`,
  'Bigo Live': (h) => `https://www.bigo.tv/user/${h}`,
  'Substack': (h) => `https://substack.com/@${h}`,
  'Depop': (h) => `https://depop.com/${h}`,
  'Etsy': (h) => `https://etsy.com/shop/${h}`,
  'OnlyFans': (h) => `https://onlyfans.com/${h}`,
  'Fansly': (h) => `https://fansly.com/${h}`,
  'Privacy': (h) => `https://privacy.com.br/@${h}`,
  'FatalFans': (h) => `https://fatalfans.com/${h}`,
  'Bluesky': (h) => `https://bsky.app/profile/${h}`,
  'Reddit': (h) => `https://reddit.com/user/${h}`,
  'Lemon8': (h) => `https://lemon8-app.com/@${h}`,
  'BeReal': (h) => `https://bere.al/${h}`,
  'Patreon': (h) => `https://patreon.com/${h}`,
  'Ko-fi': (h) => `https://ko-fi.com/${h}`,
  'Buy Me a Coffee': (h) => `https://buymeacoffee.com/${h}`,
  'Messenger': (h) => `https://m.me/${h}`,
  'Whop': (h) => `https://whop.com/${h}`,
};

// Turn whatever the user typed into a usable URL: full URLs pass through,
// bare handles expand via the platform builder, bare domains get https://.
// `whatsAppIso`: the country a WhatsApp number belongs to when it does not say (LOCALE.1).
const buildSocialUrl = (label: string, raw: string, whatsAppIso: string): string => {
  const v = (raw || '').trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v;
  const builder = SOCIAL_URL_BUILDERS[label];
  if (builder) return builder(v.replace(/^@/, ''), whatsAppIso);
  if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(v)) return `https://${v}`;
  return v;
};

const itemSchema = z.object({
  id: z.string(),
  label: z.string().min(1, 'Label is required').max(50),
  url: z.string()
    .min(1, 'URL is required')
    .refine(
      (val) => val.startsWith('http://') || val.startsWith('https://'),
      'URL must include protocol (http:// or https://)'
    ),
  subtitle: z.string().max(100).optional(),
  badge: z.string().max(20).optional(),
  image_url: z.string().nullable().optional(),
  is_adult: z.boolean().optional(),
});

type SocialItem = z.infer<typeof itemSchema>;

interface SortableItemProps {
  item: SocialItem;
  onUpdate: (id: string, field: keyof SocialItem, value: string | null) => void;
  onDelete: (id: string) => void;
  errors: Record<string, string>;
}

function SortableItem({ item, onUpdate, onDelete, errors }: SortableItemProps) {
  const { t } = useLanguage();
  const whatsAppIso = useWhatsAppCountry();
  const [expanded, setExpanded] = useState(false);

  // Auto-expand when there's an error for this item
  useEffect(() => {
    if (errors[item.id]) {
      setExpanded(true);
    }
  }, [errors[item.id]]);

  // Auto-expand a bare handle into its full profile URL as the user types
  // (mirrors LinksEditor's debounced auto-unfurl). buildSocialUrl passes full
  // URLs through unchanged, so re-running after expansion never loops.
  useEffect(() => {
    const raw = (item.url || '').trim();
    if (!raw || /^https?:\/\//i.test(raw)) return;
    const id = setTimeout(() => {
      const built = buildSocialUrl(item.label, raw, whatsAppIso);
      if (built !== item.url) onUpdate(item.id, 'url', built);
    }, 700);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.url, item.label]);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const preset = PLATFORM_CATEGORIES.flatMap(c => c.platforms).find(p => p.label === item.label);

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid="social-row"
      className={[
        'border rounded-lg bg-card',
        'transition-all duration-150 ease-out',
        'motion-reduce:transition-none motion-reduce:transform-none',
        isDragging
          ? 'opacity-90 shadow-lg scale-[1.01] border-primary/50 z-10 relative'
          : 'border-border',
        isOver && !isDragging ? 'border-primary/40 bg-primary/5' : '',
      ].filter(Boolean).join(' ')}
    >
      <div className="flex items-center gap-2 p-3">
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
        >
          <GripVertical className="h-4 w-4" />
        </button>

        <PlatformIcon label={item.label} size={20} />

        <div
          className="flex-1 min-w-0 cursor-pointer"
          onClick={() => setExpanded(!expanded)}
        >
          <p className="font-medium text-sm truncate">{item.label}</p>
          <p className="text-xs text-muted-foreground truncate">{item.url || t('socialLinksEditor.noUrlSet')}</p>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setExpanded(!expanded)}
          className="h-8 w-8"
        >
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onDelete(item.id)}
          data-testid="social-row-delete"
          className="h-8 w-8 text-destructive hover:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {expanded && (
        <div className="px-3 pb-3 space-y-3 border-t border-border pt-3">
          <div className="grid grid-cols-1 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">{t('socialLinksEditor.label')}</Label>
              <Input
                value={item.label}
                onChange={(e) => onUpdate(item.id, 'label', e.target.value)}
                placeholder={t('socialLinksEditor.label')}
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t('featuredMediaEditor.urlField')}</Label>
              <Input
                value={item.url}
                onChange={(e) => onUpdate(item.id, 'url', e.target.value)}
                placeholder="https://..."
                className="h-8 text-sm"
              />
            </div>
          </div>
          {errors[item.id] && (
            <p className="text-xs text-destructive">{errors[item.id]}</p>
          )}
        </div>
      )}
    </div>
  );
}

interface SocialLinksEditorProps {
  blockId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave?: () => void;
  panelMode?: boolean;
  iconSize?: 'small' | 'medium' | 'large';
  onIconSizeChange?: (v: 'small' | 'medium' | 'large') => void;
  iconColorMode?: 'color' | 'black' | 'white';
  onIconColorModeChange?: (v: 'color' | 'black' | 'white') => void;
  // IR.1: circle background style. 'default' resolves to the current appearance.
  iconBgStyle?: string;
  onIconBgStyleChange?: (v: string) => void;
  // TP.F4: where the header icon row sits (theme_json.look.options.iconsAlign).
  iconsAlign?: 'left' | 'center' | 'right';
  onIconsAlignChange?: (v: 'left' | 'center' | 'right') => void;
}

// Localized display labels for the platform-catalog category headers. The
// catalog labels stay in English (they double as identity keys); only the
// header text shown here is translated.
const CATEGORY_LABEL_KEY: Record<string, string> = {
  'SOCIAL': 'platformCategory.social',
  'BUSINESS': 'platformCategory.business',
  'MUSIC': 'platformCategory.music',
  'PAYMENT': 'platformCategory.payment',
  'ENTERTAINMENT': 'platformCategory.entertainment',
  'LIFESTYLE': 'platformCategory.lifestyle',
  'ADULT (18+)': 'platformCategory.adult',
};

// TL.SOC.1 — one selectable row of the platform picker. The picker now stays
// open across selections, so a platform already on the list has to read as
// added: it renders checked, muted and inert rather than adding a duplicate
// row. Shared by the search results and the expanded-category list so the two
// can never drift apart.
function PlatformPickerRow({
  platform,
  added,
  addedLabel,
  onAdd,
  className,
  hintPrefix = '',
}: {
  platform: { label: string; placeholder?: string };
  added: boolean;
  addedLabel: string;
  onAdd: () => void;
  className: string;
  hintPrefix?: string;
}) {
  const { t } = useLanguage();
  return (
    <button
      type="button"
      disabled={added}
      aria-label={platform.label}
      onClick={onAdd}
      className={`w-full flex items-center gap-3 transition-colors text-left ${className} ${
        added ? 'opacity-50 cursor-not-allowed' : 'hover:bg-muted/50'
      }`}
    >
      <span className="w-8 flex items-center justify-center flex-shrink-0">
        <PlatformIcon label={platform.label} size={22} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">{platform.label}</p>
        <p className="text-xs text-muted-foreground truncate">
          {added ? addedLabel : `${hintPrefix}${platformHint(platform, t)}`}
        </p>
      </div>
      {added && <Check className="h-4 w-4 text-[#C9A55C] flex-shrink-0" />}
    </button>
  );
}

export function SocialLinksEditor({ blockId, open, onOpenChange, onSave, panelMode, iconSize, onIconSizeChange, iconColorMode, onIconColorModeChange, iconBgStyle, onIconBgStyleChange, iconsAlign, onIconsAlignChange }: SocialLinksEditorProps) {
  const { t } = useLanguage();
  const whatsAppIso = useWhatsAppCountry();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<SocialItem[]>([]);
  const [existingItems, setExistingItems] = useState<BlockItem[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [showPlatformPicker, setShowPlatformPicker] = useState(false);
  const [localIconSize, setLocalIconSize] = useState<'small' | 'medium' | 'large'>(iconSize ?? 'medium');
  const [localIconColorMode, setLocalIconColorMode] = useState<'color' | 'black' | 'white'>(iconColorMode ?? 'color');
  const [localIconBgStyle, setLocalIconBgStyle] = useState<string>(iconBgStyle ?? 'default');
  const [localIconsAlign, setLocalIconsAlign] = useState<'left' | 'center' | 'right'>(iconsAlign ?? 'center');
  // TL.EDIT.DIRTY.1 — Save is live only when the rows (as Save would write
  // them, in order) differ from what was loaded / last saved. The icon size /
  // colour / background chips persist on tap and are not part of Save.
  const { isDirty, markClean } = useDirtyBaseline(items, (list) =>
    JSON.stringify(list.map((it) => ({
      id: it.id,
      label: it.label,
      url: buildSocialUrl(it.label, it.url, whatsAppIso),
      subtitle: it.subtitle || '',
      badge: it.badge || '',
      image_url: it.image_url || null,
      is_adult: !!it.is_adult,
    }))),
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    if (open) {
      fetchItems();
    }
  }, [open, blockId]);

  /** `silent` re-reads without the loading state — a post-save re-sync must not
   *  blank the open panel behind a spinner just to refresh ids. */
  const fetchItems = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data, error } = await supabase
        .from('block_items')
        .select('*')
        .eq('block_id', blockId)
        .order('order_index', { ascending: true });

      if (error) throw error;

      setExistingItems(data || []);
      const loaded: SocialItem[] = (
        (data || []).map((item) => ({
          id: item.id,
          label: item.label,
          url: item.url,
          subtitle: item.subtitle || '',
          badge: item.badge || '',
          image_url: item.image_url || null,
          // ADULT.2a auto-flag. Additive only: it can gate an adult platform
          // that predates this system, and never un-gates anything. This
          // editor's rows are platform-locked and carry no 18+ toggle, so
          // there is no manual choice here for it to overwrite.
          is_adult: item.is_adult || isAdultPlatformLabel(item.label),
        }))
      );
      setItems(loaded);
      markClean(loaded);
    } catch (error) {
      console.error('Error fetching items:', error);
      toast.error(t('socialLinksEditor.loadFailed'));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = items.findIndex((item) => item.id === active.id);
      const newIndex = items.findIndex((item) => item.id === over.id);
      setItems(arrayMove(items, oldIndex, newIndex));
    }
  };

  const addPreset = (platform: { label: string; placeholder?: string }) => {
    if (items.length >= MAX_ITEMS) {
      toast.error(t('socialLinksEditor.maxItems').replace('{max}', String(MAX_ITEMS)));
      return;
    }
    const newItem: SocialItem = {
      id: `new-${Date.now()}-${Math.random()}`,
      label: platform.label,
      url: '',
      subtitle: '',
      badge: '',
      image_url: null,
      // ADULT.2a auto-flag on add: picking an ADULT (18+) platform gates it.
      is_adult: isAdultPlatformLabel(platform.label),
    };
    setItems([...items, newItem]);
  };

  const addCustom = () => {
    if (items.length >= MAX_ITEMS) {
      toast.error(t('socialLinksEditor.maxItems').replace('{max}', String(MAX_ITEMS)));
      return;
    }
    const newItem: SocialItem = {
      id: `new-${Date.now()}-${Math.random()}`,
      label: t('socialLinksEditor.customLink'),
      url: '',
      subtitle: '',
      badge: '',
      image_url: null,
    };
    setItems([...items, newItem]);
  };

  const updateItem = (id: string, field: keyof SocialItem, value: string | null) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
    // Clear error when user types
    if (errors[id]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const deleteItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const validate = (list: SocialItem[] = items): boolean => {
    const newErrors: Record<string, string> = {};
    let valid = true;

    // Enforce item cap
    if (list.length > MAX_ITEMS) {
      toast.error(t('socialLinksEditor.maxItems').replace('{max}', String(MAX_ITEMS)));
      return false;
    }

    list.forEach((item) => {
      if (!item.label.trim()) {
        newErrors[item.id] = t('socialLinksEditor.labelRequired');
        valid = false;
      } else if (item.label.length > 50) {
        newErrors[item.id] = t('socialLinksEditor.labelTooLong');
        valid = false;
      } else if ((item.url ?? '').trim().length > 0) {
        // TL.SOC.4: a row with no URL yet is a legitimate saved state, so it is
        // not a URL error — there is no URL to be wrong. It still gets label
        // and cap checks above; only the URL rule is skipped. This is why the
        // caller can now hand validate() the FULL list: the cap counts every
        // row (URL-less rows persist and occupy a slot), while URL validation
        // still applies only where the creator actually typed a destination.
        const urlError = validateUrl(item.url);
        if (urlError) {
          newErrors[item.id] = t(urlError);
          valid = false;
        }
      }
    });

    setErrors(newErrors);
    return valid;
  };

  const handleSave = async () => {
    // Expand bare handles into full profile URLs before validating + saving.
    const normalized = items.map((it) => ({ ...it, url: buildSocialUrl(it.label, it.url, whatsAppIso) }));
    if (normalized.some((it, i) => it.url !== items[i].url)) setItems(normalized);

    // TL.SOC.1 — planSocialSave owns the write/delete split. The delete set
    // comes from the FULL list, so only rows the user removed are destroyed.
    // TL.SOC.4 — EVERY row on screen is now written, including one with no URL
    // yet: that row is the whole point of picking platforms before you have
    // links, and it cannot render as a TL.SOC.3 placeholder if it was never
    // inserted. validate() sees the full list too (see the URL-presence guard
    // inside it), so the item cap counts the URL-less rows that now persist.
    const plan = planSocialSave(normalized, existingItems.map((ei) => ei.id));
    const needsLink = plan.needsLink;

    if (!validate(normalized)) {
      toast.error(t('socialLinksEditor.fixErrors'));
      return;
    }

    setSaving(true);
    try {
      // Delete ONLY the rows the user removed from the list (plan.deleteIds).
      for (const id of plan.deleteIds) {
        const { error } = await supabase.from('block_items').delete().eq('id', id);
        if (error) throw error;
      }

      // Update or create every row. order_index is the row's slot in the full
      // on-screen list, so each row keeps exactly the position the creator sees
      // it in — including the URL-less ones, which now hold their own slots
      // instead of being collapsed past.
      for (const i of plan.writeIndexes) {
        const item = normalized[i];
        const isNew = item.id.startsWith('new-');

        if (isNew) {
          const { error } = await supabase.from('block_items').insert({
            block_id: blockId,
            label: item.label,
            // TL.SOC.4: '' (never null) for a row with no link yet — the shape
            // onboarding already writes, and the one both TL.SOC.3's public
            // filter and the editor placeholder read.
            url: (item.url ?? '').trim(),
            subtitle: item.subtitle || null,
            badge: item.badge || null,
            image_url: item.image_url || null,
            is_adult: item.is_adult ?? false,
            order_index: i,
          });
          if (error) throw error;
        } else {
          const { error } = await supabase
            .from('block_items')
            .update({
              label: item.label,
              url: (item.url ?? '').trim(),
              subtitle: item.subtitle || null,
              badge: item.badge || null,
              image_url: item.image_url || null,
              is_adult: item.is_adult ?? false,
              order_index: i,
            })
            .eq('id', item.id);
          if (error) throw error;
        }
      }

      toast.success(
        needsLink > 0
          ? (needsLink === 1
              ? t('socialLinksEditor.savedNeedsLinkOne')
              : t('socialLinksEditor.savedNeedsLinkMany')
            ).replace('{count}', String(needsLink))
          : t('socialLinksEditor.saved')
      );
      // TL.SOC.4: re-sync before handing control back. The panel STAYS open
      // after a save (ProfileDashboard swallows the editor's close once), so
      // without this the just-inserted rows keep their client-side 'new-' ids
      // and a second tap on Save would insert every one of them again as a
      // duplicate. Harmless while URL-less rows were never written; now that
      // they are, it is the difference between one row and two.
      await fetchItems(true);
      onSave?.();
      onOpenChange(false);
    } catch (error: any) {
      console.error('Error saving social links:', error);
      toast.error(t('socialLinksEditor.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  // TL.SOC.1 — a platform already on the list is not selectable again, so
  // repeated taps in one picker session can't mint duplicate rows. Custom
  // Link is deliberately exempt: several distinct custom links are valid.
  const addedLabels = new Set(items.map((it) => it.label));

  const innerContent = (
    <>
      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : (
        <div className="flex flex-col flex-1 min-h-0">
          {/* TL.SOC.1b — ONE scroll region for the whole form. Previously only
              the items list scrolled, so the chips + an expanded picker above
              it could push content past the bottom of the panel with no way to
              reach it. Everything up to the pinned Save bar now scrolls
              together, which is what makes the lower half of a long category
              (Bigo Live and below in ENTERTAINMENT) reachable at phone height. */}
          <div className="flex-1 overflow-y-auto min-h-0 min-w-0">
          {/* Icon Size — global, saved to page headerConfig.iconSize */}
          <div className="mb-4">
            <label className="text-xs text-white/50 block mb-1.5">{t('socialLinksEditor.iconSize')}</label>
            <div className="flex gap-1.5">
              {(['small', 'medium', 'large'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => { setLocalIconSize(sz); onIconSizeChange?.(sz); }}
                  className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    localIconSize === sz
                      ? 'bg-[#C9A55C] text-[#0e0c09]'
                      : 'bg-white/10 text-white/50'
                  }`}
                >
                  {t(`socialLinksEditor.size${sz.charAt(0).toUpperCase() + sz.slice(1)}`)}
                </button>
              ))}
            </div>
          </div>

          {/* Icon Color — global, saved to page headerConfig.iconColorMode */}
          <div className="mb-4">
            <label className="text-xs text-white/50 block mb-1.5">{t('socialLinksEditor.iconColor')}</label>
            <div className="flex gap-1.5">
              {([
                { value: 'color', label: t('socialLinksEditor.colorBrand') },
                { value: 'black', label: t('socialLinksEditor.colorBlack') },
                { value: 'white', label: t('socialLinksEditor.colorWhite') },
              ] as const).map((opt) => {
                // ICON.CONTRAST.1 — same-on-same combos are invalid: the
                // glyph would match its own background.
                const invalid =
                  (opt.value === 'black' && localIconBgStyle === 'black') ||
                  (opt.value === 'white' && localIconBgStyle === 'white');
                return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={invalid}
                  title={invalid ? t('socialLinksEditor.noContrastHint') : undefined}
                  onClick={() => { setLocalIconColorMode(opt.value); onIconColorModeChange?.(opt.value); }}
                  className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    localIconColorMode === opt.value
                      ? 'bg-[#C9A55C] text-[#0e0c09]'
                      : invalid
                        ? 'bg-white/5 text-white/25 cursor-not-allowed'
                        : 'bg-white/10 text-white/50'
                  }`}
                >
                  {opt.label}
                </button>
                );
              })}
            </div>
            {(localIconBgStyle === 'black' || localIconBgStyle === 'white') && (
              <p className="text-[10px] text-white/40 mt-1">{t('socialLinksEditor.noContrastHint')}</p>
            )}
          </div>

          {/* Icon Background (IR.1) — global, saved to page headerConfig.iconBgStyle.
              'default' preserves the current appearance; the rest are opt-in. */}
          <div className="mb-4">
            <label className="text-xs text-white/50 block mb-1.5">{t('socialLinksEditor.iconBg')}</label>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { value: 'default', label: t('socialLinksEditor.bgDefault') },
                { value: 'off', label: t('socialLinksEditor.bgOff') },
                { value: 'glass', label: t('socialLinksEditor.bgGlass') },
                { value: 'dark', label: t('socialLinksEditor.bgDark') },
                { value: 'white', label: t('socialLinksEditor.bgWhite') },
                { value: 'black', label: t('socialLinksEditor.bgBlack') },
              ] as const).map((opt) => {
                // ICON.CONTRAST.1 — mirror of the color-mode guard.
                const invalid =
                  (opt.value === 'black' && localIconColorMode === 'black') ||
                  (opt.value === 'white' && localIconColorMode === 'white');
                return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={invalid}
                  title={invalid ? t('socialLinksEditor.noContrastHint') : undefined}
                  onClick={() => { setLocalIconBgStyle(opt.value); onIconBgStyleChange?.(opt.value); }}
                  className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    localIconBgStyle === opt.value
                      ? 'bg-[#C9A55C] text-[#0e0c09]'
                      : invalid
                        ? 'bg-white/5 text-white/25 cursor-not-allowed'
                        : 'bg-white/10 text-white/50'
                  }`}
                >
                  {opt.label}
                </button>
                );
              })}
            </div>
            {(localIconColorMode === 'black' || localIconColorMode === 'white') && (
              <p className="text-[10px] text-white/40 mt-1">{t('socialLinksEditor.noContrastHint')}</p>
            )}
          </div>

          {/* Alignment (TP.F4) — global, saved on tap to theme_json.look.options.iconsAlign. */}
          <div className="mb-4">
            <label className="text-xs text-white/50 block mb-1.5">{t('socialLinksEditor.iconsAlign')}</label>
            <div className="flex gap-1.5">
              {([
                { value: 'left', label: t('socialLinksEditor.alignLeft') },
                { value: 'center', label: t('socialLinksEditor.alignCenter') },
                { value: 'right', label: t('socialLinksEditor.alignRight') },
              ] as const).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={localIconsAlign === opt.value}
                  onClick={() => { setLocalIconsAlign(opt.value); onIconsAlignChange?.(opt.value); }}
                  className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    localIconsAlign === opt.value
                      ? 'bg-[#C9A55C] text-[#0e0c09]'
                      : 'bg-white/10 text-white/50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Platform Picker Toggle */}
          <div className="mb-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowPlatformPicker(!showPlatformPicker)}
              className="gap-2 w-full justify-between"
            >
              <span className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                {t('socialLinksEditor.addPlatform')}
              </span>
              <ChevronDown className={`h-4 w-4 transition-transform ${showPlatformPicker ? 'rotate-180' : ''}`} />
            </Button>
          </div>

          {showPlatformPicker && (
            <div className="mb-4 border border-border rounded-xl overflow-hidden bg-card">
              {/* TL.SOC.1 — the picker no longer self-closes on a selection, so
                  it carries an explicit dismiss. (The Add Platform button above
                  still toggles it shut too.) There is no outside-click here on
                  purpose: this is an inline accordion inside a scrolling panel,
                  not a portaled overlay — the app has no manual outside-click
                  handler anywhere, and one would fire on the panel's own rows. */}
              <div className="flex items-center justify-between gap-2 px-3 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#C9A55C] truncate">
                  {t('socialLinksEditor.addPlatform')}
                </p>
                <button
                  type="button"
                  aria-label={t('socialLinksEditor.closePicker')}
                  onClick={() => setShowPlatformPicker(false)}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50 flex-shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Search */}
              <div className="px-3 pt-2 pb-3 border-b border-border">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('socialLinksEditor.searchPlatforms')}
                    className="pl-9 h-9 text-sm"
                  />
                </div>
                {search && (
                  <p className="text-xs text-muted-foreground mt-2">
                    {t('socialLinksEditor.platformsFound').replace('{n}', String(PICKER_CATALOG.flatMap(c => c.platforms).filter(p =>
                      p.label.toLowerCase().includes(search.toLowerCase())
                    ).length))}
                  </p>
                )}
              </div>

              {/* Categories or Search Results */}
              <div>
                {search ? (
                  /* Search results - flat list */
                  <div>
                    {PICKER_CATALOG.flatMap(c => c.platforms)
                      .filter(p => p.label.toLowerCase().includes(search.toLowerCase()))
                      .map((platform) => (
                        // TL.SOC.1 — the query and the picker both survive a
                        // selection, so several results can be added in a row.
                        <PlatformPickerRow
                          key={platform.label}
                          platform={platform}
                          added={addedLabels.has(platform.label)}
                          addedLabel={t('socialLinksEditor.added')}
                          onAdd={() => addPreset(platform)}
                          className="px-4 py-3 border-b border-border last:border-0"
                        />
                      ))}
                    {PICKER_CATALOG.flatMap(c => c.platforms).filter(p =>
                      p.label.toLowerCase().includes(search.toLowerCase())
                    ).length === 0 && (
                      <div className="px-4 py-6 text-center text-sm text-muted-foreground">
                        {t('socialLinksEditor.noPlatformsFound').replace('{query}', search)}
                      </div>
                    )}
                  </div>
                ) : (
                  /* Categorized view */
                  PICKER_CATALOG.map((category) => (
                    <div key={category.label} className="border-b border-border last:border-0">
                      {/* Category header */}
                      <button
                        type="button"
                        onClick={() => setExpandedCategory(
                          expandedCategory === category.label ? null : category.label
                        )}
                        className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/30 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex gap-1">
                            {category.platforms.slice(0, 4).map((p) => (
                              <span key={p.label} className="flex items-center"><PlatformIcon label={p.label} size={16} /></span>
                            ))}
                          </div>
                          <div className="text-left">
                            <p className="text-xs font-semibold uppercase tracking-wide text-[#C9A55C]">
                              {CATEGORY_LABEL_KEY[category.label] ? t(CATEGORY_LABEL_KEY[category.label]) : category.label}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {category.platforms.length} {t(category.platforms.length === 1 ? 'socialLinksEditor.platformOne' : 'socialLinksEditor.platforms')}
                            </p>
                          </div>
                        </div>
                        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${
                          expandedCategory === category.label ? 'rotate-180' : ''
                        }`} />
                      </button>

                      {/* Expanded platform list */}
                      {expandedCategory === category.label && (
                        <div className="bg-muted/20">
                          {category.platforms.map((platform) => (
                            // TL.SOC.1 — neither the picker nor the expanded
                            // category collapses on a selection, so a whole
                            // category can be worked through in one pass.
                            <PlatformPickerRow
                              key={platform.label}
                              platform={platform}
                              added={addedLabels.has(platform.label)}
                              addedLabel={t('socialLinksEditor.added')}
                              onAdd={() => addPreset(platform)}
                              className="px-6 py-3 border-t border-border"
                              hintPrefix="+ "
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Custom link option at bottom */}
              <div className="border-t border-border">
                <button
                  type="button"
                  onClick={addCustom}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors text-left"
                >
                  <span className="text-xl w-8 text-center">🔗</span>
                  <div>
                    <p className="text-sm font-medium">{t('socialLinksEditor.customLink')}</p>
                    <p className="text-xs text-muted-foreground">{t('socialLinksEditor.addAnyUrl')}</p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Items List — scrolls with the rest of the form, not on its own. */}
          <div className={panelMode ? 'px-4 min-w-0' : '-mx-6 px-6 min-w-0'}>
            {items.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Share2 className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>{t('socialLinksEditor.emptyTitle')}</p>
                <p className="text-sm">{t('socialLinksEditor.emptyHint')}</p>
              </div>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-2">
                    {items.map((item) => (
                      <SortableItem
                        key={item.id}
                        item={item}
                        onUpdate={updateItem}
                        onDelete={deleteItem}
                        errors={errors}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )}
          </div>

          </div>

          {/* Actions — pinned to the bottom of the panel while content scrolls.
              TL.PANEL.1a: `sticky bottom-0` is load-bearing and was dropped in
              TL.SOC.1b on the theory that mt-auto alone pins it outside the
              scroller. It cannot: the dashboard wrapper is `min-h-full`, a
              FLOOR and not a cap, so a long platform list grows the wrapper,
              the inner scroller above never engages, the dashboard's own
              scroller scrolls instead, and an unstuck strip rides off-screen.
              Every other editor carries both classes for exactly this reason. */}
          <div className="sticky bottom-0 z-10 mt-auto flex gap-3 -mx-4 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-[#0e0c09]">
            <Button
              type="button"
              onClick={() => onOpenChange(false)}
              className="flex-1 h-12 rounded-xl bg-white/10 text-white border border-white/20 hover:bg-white/20"
            >
              {t('blockEditor.cancel')}
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              disabled={saving || !isDirty}
              className="flex-1 h-12 rounded-xl bg-[#C9A55C] text-black font-semibold hover:bg-[#C9A55C]/90 disabled:opacity-40"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t('blockEditor.saving')}
                </>
              ) : (
                t('blockEditor.save')
              )}
            </Button>
          </div>
        </div>
      )}
    </>
  );

  if (panelMode) {
    return (
      <div className="flex flex-1 flex-col bg-[#0e0c09] text-white overflow-x-clip px-4 pt-4">
        {innerContent}
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col overflow-x-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="h-5 w-5 text-primary" />
            {t('socialLinksEditor.dialogTitle')}
          </DialogTitle>
          <DialogDescription>
            {t('socialLinksEditor.dialogDescription')}
          </DialogDescription>
        </DialogHeader>
        {innerContent}
      </DialogContent>
    </Dialog>
  );
}
