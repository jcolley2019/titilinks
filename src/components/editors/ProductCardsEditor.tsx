// ProductCardsEditor — a shoppable Gallery. Modeled on GalleryEditor: block
// settings (layout / auto-scroll / speed + Show price / Show Buy toggles) live
// as JSON in block.title; each product is a block_items row. The editor is a
// 2-col tile grid with a "+" add square (exactly like Gallery); tapping a tile
// opens that product's fields below (title, store link, optional price/badge/
// buy). Product images upload to the `products` bucket.

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { randomUUID } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { useDirtyBaseline } from '@/hooks/useDirtyBaseline';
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
import { Switch } from '@/components/ui/switch';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { Loader2, Lock, Plus, Trash2, ShoppingBag, ImagePlus, ShieldAlert, Crop } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';
import { useRegion } from '@/hooks/useRegion';
import { usePriceText } from '@/hooks/usePriceText';
import { samplePrice, settlePrice } from '@/lib/money';
import { CURRENCIES } from '@/lib/region';
import { translateContent } from '@/lib/content-i18n';
import { openSampleDraft, type SampleHints } from '@/lib/sample-draft';
import type { Tables } from '@/integrations/supabase/types';
import { ITEM_CAPS, validateUrl } from '@/lib/validation';
import { imageErrorText, prepareImage, validateImageInput } from '@/lib/prepare-image';
import { removePublicObject } from '@/lib/storage-cleanup';
import { PhotoCropSheet } from './PhotoCropSheet';
import { resolvePictureFit, writePictureFit, type PictureFitChoice } from '@/lib/picture-fit';
import { usePastedImage } from '@/hooks/usePastedImage';
import { productTileAspect } from '@/components/blocks/ProductCardsBlock';
import { productLayoutOf, type ProductLayout } from '@/lib/showcase';
import { usePlanLock } from '@/hooks/usePlanLock';

const MAX_ITEMS = ITEM_CAPS.product_cards;

type BlockItem = Tables<'block_items'>;

interface ProductItem {
  id: string;
  label: string;
  url: string;
  image_url?: string;
  subtitle?: string;
  badge?: string;
  is_adult?: boolean;
  price?: number | null;
  compare_at_price?: number | null;
  currency?: string;
  cta_label?: string;
  /** IMG.FIT.2: the row's style_json, carried through load → Save → re-sync so
   *  the picture framing (and any other per-item key) is never dropped. */
  style_json?: Record<string, any> | null;
  imageFile?: File;
  imagePreview?: string;
}

/** IMG.FIT.2 — the ONE way a product's picture changes: a stored framing
 *  (window, fit, background) belongs to the old picture, so it goes with it. */
function withPicture(item: ProductItem, file: File, preview: string): ProductItem {
  return { ...item, imageFile: file, imagePreview: preview, style_json: writePictureFit(item.style_json, { mode: 'cover' }) };
}

/** The picture a product shows right now: a staged preview, else the stored URL. */
const pictureOf = (item: ProductItem | undefined | null) => item?.imagePreview || item?.image_url || null;

interface ProductCardsConfig {
  layout: ProductLayout;
  autoScroll: boolean;
  speed: 'slow' | 'medium' | 'fast';
  showPrice: boolean;
  showBuy: boolean;
}

/** TL.PROD.ADD.3 — what isDirty compares: every persisted field, in order, plus
 *  whether a new image is waiting to upload (the data-URL preview is derived). */
function dirtyKey(items: ProductItem[], config: ProductCardsConfig): string {
  return JSON.stringify({
    config,
    items: items.map(({ imageFile, imagePreview: _preview, ...rest }) => ({ ...rest, hasFile: !!imageFile })),
  });
}

/** A block_items row as the editor holds it — used on load AND after save, so
 *  a just-saved draft and a fresh load compare equal. */
/** `pageCurrency`: what a product that has no price yet starts on (LOCALE.1). */
function toProductItem(item: BlockItem, pageCurrency: string): ProductItem {
  return {
    id: item.id,
    label: item.label || '',
    url: item.url || '',
    image_url: item.image_url || undefined,
    subtitle: item.subtitle || '',
    badge: item.badge || '',
    is_adult: item.is_adult || false,
    price: item.price,
    compare_at_price: item.compare_at_price,
    currency: item.price == null && item.compare_at_price == null ? pageCurrency : item.currency || 'USD',
    cta_label: item.cta_label || '',
    style_json: (item.style_json as Record<string, any> | null) ?? null,
  };
}

interface ProductCardsEditorProps {
  blockId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave?: () => void;
  panelMode?: boolean;
}

export function ProductCardsEditor({ blockId, open, onOpenChange, onSave, panelMode }: ProductCardsEditorProps) {
  const { user } = useAuth();
  const { t } = useLanguage();
  /** A new product starts on the page's currency; a saved one keeps its own (LOCALE.1). */
  const pageCurrency = useRegion()?.currency ?? 'USD';
  // SHOWCASE.LOOK.1 — Mosaic is Pro. A Mosaic saved on a plan that has lapsed
  // stays selected (and can be picked again); it is still what is stored.
  const planLock = usePlanLock();
  const mosaicLocked = planLock.lookLocked('productLayout', 'mosaic');
  const [savedLayout, setSavedLayout] = useState<ProductLayout>('grid');
  // ES.FIX.1 STEP 3: the tile grid mirrors ProductCardsBlock — seeded default
  // label/badge translate via content-i18n; the input fields keep raw values.
  const tc = (text: string | null | undefined) => translateContent(text, t);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<ProductItem[]>([]);
  // FIRST.RUN.1 — seeded sample products open EMPTY, their stored text shown
  // as hints (src/lib/sample-draft.ts). Per item id: the hints, the row as
  // stored, and the emptied draft it opened as. A sample nobody has typed into
  // is saved as the row it is, so it stays a sample and never blocks a save.
  const [samples, setSamples] = useState<Record<string, { hints: SampleHints; stored: ProductItem; opened: ProductItem }>>({});
  const openSamples = (rows: ProductItem[], isSample: (row: ProductItem, index: number) => boolean = () => true) => {
    const map: typeof samples = {};
    const drafts = rows.map((row, index) => {
      const { draft, hints } = isSample(row, index) ? openSampleDraft(row) : { draft: row, hints: null };
      if (hints) map[row.id] = { hints, stored: row, opened: draft };
      return draft;
    });
    return { drafts, map };
  };
  const untouchedSample = (item: ProductItem) => {
    const from = samples[item.id];
    return from && JSON.stringify(item) === JSON.stringify(from.opened) ? from : null;
  };
  const [existingItems, setExistingItems] = useState<BlockItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [config, setConfig] = useState<ProductCardsConfig>({
    layout: 'grid',
    autoScroll: true,
    speed: 'slow',
    showPrice: true,
    showBuy: true,
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  // TL.PROD.ADD.3 — the state as loaded / last saved; Save is live only when
  // the draft differs from it.
  const { isDirty, markClean } = useDirtyBaseline({ items, config }, (d) => dirtyKey(d.items, d.config));
  // TL.PROD.ADD.3 — a JUST-ADDED product gets its fields scrolled into view and
  // its Title focused; tapping an existing tile does not.
  const fieldsRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const pendingFocusIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (open) fetchItems();
  }, [open, blockId]);

  useEffect(() => {
    if (!selectedId || pendingFocusIdRef.current !== selectedId) return;
    pendingFocusIdRef.current = null;
    fieldsRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    titleInputRef.current?.focus({ preventScroll: true });
  }, [selectedId, items]);

  const fetchItems = async () => {
    setLoading(true);
    try {
      const { data: blockRow } = await supabase
        .from('blocks')
        .select('title')
        .eq('id', blockId)
        .maybeSingle();
      let loadedConfig = config;
      try {
        const parsed = JSON.parse(blockRow?.title || '');
        if (parsed && typeof parsed === 'object') {
          loadedConfig = {
            // Migrate the legacy stacked/split layouts onto the Gallery set.
            // SHOWCASE.LOOK.1: Mosaic is the fourth; anything else is Grid.
            layout: productLayoutOf(blockRow?.title),
            autoScroll: parsed.autoScroll !== false,
            speed: parsed.speed === 'fast' || parsed.speed === 'medium' ? parsed.speed : 'slow',
            showPrice: parsed.showPrice !== false,
            showBuy: parsed.showBuy !== false,
          };
          setConfig(loadedConfig);
        }
      } catch { /* plain title => defaults */ }
      setSavedLayout(loadedConfig.layout);

      const { data, error } = await supabase
        .from('block_items')
        .select('*')
        .eq('block_id', blockId)
        .order('order_index', { ascending: true });
      if (error) throw error;

      setExistingItems(data || []);
      const { drafts: loaded, map } = openSamples((data || []).map((row) => toProductItem(row, pageCurrency)));
      setSamples(map);
      setItems(loaded);
      markClean({ items: loaded, config: loadedConfig });
    } catch (error) {
      console.error('Error fetching products:', error);
      toast.error(t('productCardsEditor.failedToLoad'));
    } finally {
      setLoading(false);
    }
  };

  // ── IMG.FIT.2 — the product's picture: Fill (zoom/pan) or Fit whole picture ──
  // The sheet is the shared fitter (PhotoCropSheet + src/lib/picture-fit); it
  // edits the DRAFT only — pictures and framing reach a row on the panel's Save.
  const [pictureSheet, setPictureSheet] = useState<{ id: string; src: string } | null>(null);

  // A new picture (added, replaced or pasted): open the sheet for that product
  // at the current layout's tile shape, always in Fill. The editor does not read
  // the picture or pick Fit for it; Cancel keeps the plain cover default.
  const framePicture = (id: string, src: string) => {
    setPictureSheet({ id, src });
  };

  // Adjust: however the picture got there. The sheet reads the edge colour
  // itself and does not wait for it.
  const openAdjust = (id: string) => {
    const src = pictureOf(items.find((i) => i.id === id));
    if (src) setPictureSheet({ id, src });
  };

  const applyPictureChoice = (id: string, src: string, choice: PictureFitChoice) => {
    setItems((prev) => prev.map((i) => (i.id === id && pictureOf(i) === src
      ? { ...i, style_json: writePictureFit(i.style_json, choice) }
      : i)));
    setPictureSheet(null);
  };

  // Tapping the "+" tile opens the file picker; the chosen image becomes a new
  // product, auto-selected so its link/title fields show below (Gallery flow).
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!file) return;
    addProductFromFile(file);
  };

  // One door for a new product's picture — the "+" pick and a paste with no
  // product selected: same checks, same max-products rule.
  const addProductFromFile = (file: File) => {
    if (items.length >= MAX_ITEMS) {
      toast.error(t('productCardsEditor.maxProducts').replace('{max}', String(MAX_ITEMS)));
      return;
    }
    // MEDIA.PHOTO.2 — shared gate; the master is bounded in pixels at upload.
    const validation = validateImageInput(file);
    if (!validation.valid) {
      toast.error(imageErrorText(validation, t));
      return;
    }
    const id = `new-${Date.now()}-${Math.random()}`;
    const reader = new FileReader();
    reader.onload = () => {
      const preview = reader.result as string;
      // TL.PROD.ADD.3 — newest first: the new product takes the slot right
      // after the "+" tile; order_index follows array position on save.
      setItems((prev) => [
        withPicture({
          id,
          label: '',
          url: '',
          subtitle: '',
          badge: '',
          is_adult: false,
          price: null,
          compare_at_price: null,
          currency: pageCurrency,
          cta_label: '',
          style_json: null,
        }, file, preview),
        ...prev,
      ]);
      pendingFocusIdRef.current = id;
      setSelectedId(id);
      framePicture(id, preview);
    };
    reader.readAsDataURL(file);
  };

  const updateItem = (id: string, patch: Partial<ProductItem>) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  };

  const deleteItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const replaceImage = (id: string, file: File) => {
    const validation = validateImageInput(file);
    if (!validation.valid) {
      toast.error(imageErrorText(validation, t));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const preview = reader.result as string;
      setItems((prev) => prev.map((i) => (i.id === id ? withPicture(i, file, preview) : i)));
      framePicture(id, preview);
    };
    reader.readAsDataURL(file);
  };

  // IMG.FIT.2 — paste a picture while the panel is open and the sheet is not:
  // onto the selected product, or as a new product when none is selected.
  // A text paste into any field is left alone (usePastedImage's rule).
  usePastedImage(open && !loading && !pictureSheet, (file) => {
    if (selectedId && items.some((i) => i.id === selectedId)) replaceImage(selectedId, file);
    else addProductFromFile(file);
  });

  const uploadImage = async (picked: File): Promise<string> => {
    if (!user) throw new Error('Not authenticated');
    // MEDIA.PHOTO.2 — ONE prepare step before Storage (WebP ≤ 4096 px, EXIF/GPS
    // gone; GIF passes through); fresh-UUID names are immutable → 1-year cache.
    const { file } = await prepareImage(picked);
    const fileExt = file.name.split('.').pop();
    const filePath = `${user.id}/${randomUUID()}.${fileExt}`;
    const { error } = await supabase.storage.from('products').upload(filePath, file, { upsert: true, cacheControl: '31536000' });
    if (error) throw error;
    const { data } = supabase.storage.from('products').getPublicUrl(filePath);
    return data.publicUrl;
  };

  const handleSave = async () => {
    // FIRST.RUN.1 — what is written: the draft, or the stored row for a sample
    // nobody typed into (its emptied draft is not something to validate or save).
    const keptSample = items.map((item) => !!untouchedSample(item));
    const toSave = items.map((item) => untouchedSample(item)?.stored ?? item);
    // Each product needs a title + a valid store link.
    for (const item of toSave) {
      if (!item.label.trim()) {
        toast.error(t('productCardsEditor.titleRequired'));
        setSelectedId(item.id);
        return;
      }
      const urlError = validateUrl(item.url);
      if (urlError) {
        toast.error(t(urlError));
        setSelectedId(item.id);
        return;
      }
    }

    setSaving(true);
    try {
      // Delete removed items.
      const keptIds = items.filter((i) => !i.id.startsWith('new-')).map((i) => i.id);
      const toDelete = existingItems.filter((ei) => !keptIds.includes(ei.id));
      for (const item of toDelete) {
        const { error } = await supabase.from('block_items').delete().eq('id', item.id);
        if (error) throw error;
        // Row gone, so drop its file too — best-effort, never blocks the save.
        removePublicObject('products', item.image_url);
      }

      // Upsert kept items in display order. TL.PROD.ADD.3 — every row as it now
      // stands in the DB, so the draft can take real ids after the loop (a
      // 'new-' id surviving the save is what inserted it twice on a re-save).
      const savedRows: BlockItem[] = [];
      for (let i = 0; i < toSave.length; i++) {
        const item = toSave[i];
        let imageUrl = item.image_url || null;
        if (item.imageFile) imageUrl = await uploadImage(item.imageFile);

        const itemData = {
          label: item.label.trim(),
          url: item.url.trim(),
          image_url: imageUrl,
          subtitle: item.subtitle?.trim() || null,
          badge: item.badge?.trim() || null,
          is_adult: item.is_adult || false,
          order_index: i,
          price: item.price == null ? null : settlePrice(item.price, item.currency),
          compare_at_price: item.compare_at_price == null ? null : settlePrice(item.compare_at_price, item.currency),
          currency: item.currency || 'USD',
          cta_label: item.cta_label?.trim() || null,
          // IMG.FIT.2: written back as loaded unless a framing choice changed
          // it (writePictureFit leaves null when nothing is left).
          style_json: item.style_json ?? null,
        };

        if (item.id.startsWith('new-')) {
          const { data: inserted, error } = await supabase
            .from('block_items')
            .insert({ block_id: blockId, ...itemData })
            .select('*')
            .single();
          if (error) throw error;
          savedRows.push(inserted);
        } else {
          const { error } = await supabase.from('block_items').update(itemData).eq('id', item.id);
          if (error) throw error;
          // TL.STOR.8.2 — image replaced and the row write committed: drop the
          // superseded object (EventsEditor pattern — user intent, best-effort).
          // Diffed against the FETCHED row, not the draft.
          const prev = existingItems.find((ei) => ei.id === item.id);
          if (prev?.image_url && prev.image_url !== itemData.image_url) {
            removePublicObject('products', prev.image_url);
          }
          savedRows.push({ ...prev!, ...itemData });
        }
      }

      const { error: cfgError } = await supabase
        .from('blocks')
        .update({ title: JSON.stringify(config) })
        .eq('id', blockId);
      if (cfgError) throw cfgError;

      // TL.PROD.ADD.3 — the draft becomes the saved shape: real ids, uploaded
      // image_url, no pending files. existingItems and the dirty baseline come
      // from the same rows, so a second Save neither re-inserts nor is enabled.
      const { drafts: saved, map } = openSamples(savedRows.map((row) => toProductItem(row, pageCurrency)), (_row, index) => keptSample[index]);
      setSamples(map);
      setExistingItems(savedRows);
      setItems(saved);
      markClean({ items: saved, config });
      const selectedIndex = items.findIndex((i) => i.id === selectedId);
      if (selectedIndex !== -1) setSelectedId(saved[selectedIndex].id);

      toast.success(t('productCardsEditor.saved'));
      onSave?.();
      onOpenChange(false);
    } catch (error: any) {
      console.error('Error saving products:', error);
      toast.error(imageErrorText(error, t) || t('productCardsEditor.failedToSave'));
    } finally {
      setSaving(false);
    }
  };

  const selected = items.find((i) => i.id === selectedId) || null;
  // LOCALE.1: typed either way (25.000 or 25,000), shown the way the currency is written.
  const priceText = usePriceText(selected?.price, selected?.currency, (price) => { if (selected) updateItem(selected.id, { price }); });
  const compareText = usePriceText(selected?.compare_at_price, selected?.currency, (price) => { if (selected) updateItem(selected.id, { compare_at_price: price }); });

  const innerContent = (
    <>
      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : (
        <div className="flex flex-col flex-1 min-h-0">
          {/* Layout picker — same set as the Gallery. */}
          <div className="mb-4">
            <p className="text-xs text-white/60 mb-2">{t('productCardsEditor.layout')}</p>
            {/* Four in one row, each as wide as its word needs and sharing what is
                left: it fits the narrow panel in both languages. */}
            <div className="flex gap-1.5">
              {(['full', 'filmstrip', 'grid', 'mosaic'] as const).map((opt) => {
                const locked = opt === 'mosaic' && mosaicLocked;
                return (
                <button
                  key={opt}
                  type="button"
                  data-testid={`product-layout-${opt}`}
                  aria-pressed={config.layout === opt}
                  title={locked ? planLock.hint('showcasePieces') : undefined}
                  onClick={() => {
                    // Locked: the upsell, and nothing changes. A saved Mosaic can be picked again.
                    if (locked && savedLayout !== 'mosaic' && config.layout !== 'mosaic') { planLock.upsell('showcasePieces'); return; }
                    setConfig((c) => ({ ...c, layout: opt }));
                  }}
                  className={`flex min-w-0 flex-auto items-center justify-center gap-1 px-1 py-2 rounded-xl text-[13px] font-semibold transition-colors ${
                    config.layout === opt
                      ? 'bg-[#C9A55C] text-[#0e0c09]'
                      : 'bg-white/5 text-foreground border border-white/10'
                  }`}
                >
                  <span className="min-w-0 truncate">
                    {opt === 'full' ? t('productCardsEditor.layoutFull') : opt === 'filmstrip' ? t('productCardsEditor.layoutFilmstrip') : opt === 'grid' ? t('productCardsEditor.layoutGrid') : t('showcase.mosaic')}
                  </span>
                  {locked && <Lock data-testid="product-layout-lock" aria-hidden="true" className={`h-3 w-3 shrink-0 ${config.layout === opt ? 'text-black/60' : 'text-[#C9A55C]/70'}`} />}
                </button>
                );
              })}
            </div>
            {config.layout === 'filmstrip' && (
              <div className="flex items-center justify-between mt-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-white/60">{t('productCardsEditor.autoScroll')}</span>
                  <button
                    type="button"
                    onClick={() => setConfig((c) => ({ ...c, autoScroll: !c.autoScroll }))}
                    className={`w-[33px] h-[18px] rounded-full relative transition-colors ${config.autoScroll ? 'bg-[#C9A55C]' : 'bg-white/10'}`}
                  >
                    <span className={`absolute top-[1.5px] left-[1.5px] w-[15px] h-[15px] rounded-full bg-white transition-transform ${config.autoScroll ? 'translate-x-[15px]' : ''}`} />
                  </button>
                </div>
                {config.autoScroll && (
                  <div className="flex items-center gap-1.5">
                    {(['slow', 'medium', 'fast'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setConfig((c) => ({ ...c, speed: s }))}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                          config.speed === s ? 'bg-[#C9A55C] text-[#0e0c09]' : 'bg-white/5 text-foreground border border-white/10'
                        }`}
                      >
                        {t(`productCardsEditor.speed${s.charAt(0).toUpperCase()}${s.slice(1)}`)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Show price / Show Buy toggles. */}
          <div className="mb-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-white/60">{t('productCardsEditor.showPrices')}</span>
              <Switch checked={config.showPrice} onCheckedChange={(v) => setConfig((c) => ({ ...c, showPrice: v }))} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-white/60">{t('productCardsEditor.showBuyButton')}</span>
              <Switch checked={config.showBuy} onCheckedChange={(v) => setConfig((c) => ({ ...c, showBuy: v }))} />
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.gif,.webp"
            onChange={handleFileSelect}
            className="hidden"
          />

          {/* Tile grid + selected product's fields. */}
          <ScrollArea className={panelMode ? 'flex-1 min-h-0 px-4 -mx-4' : 'flex-1 min-h-0 -mx-6 px-6'}>
            <div>
              <div className="grid grid-cols-2 gap-3">
                {items.length < MAX_ITEMS && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="aspect-square rounded-xl border-2 border-dashed border-[#C9A55C]/40 flex flex-col items-center justify-center gap-2 hover:border-[#C9A55C]/70 hover:bg-[#C9A55C]/5 transition-colors"
                  >
                    <Plus className="h-7 w-7 text-[#C9A55C]/70" />
                    <span className="text-xs font-medium text-[#C9A55C]/80">{t('productCardsEditor.addProduct')}</span>
                  </button>
                )}
                {items.map((item) => {
                  const img = item.imagePreview || item.image_url;
                  const isSel = item.id === selectedId;
                  // IMG.FIT.2: the square tile paints the draft through the
                  // shared fitter; no picture keys → today's object-cover image.
                  const pic = img ? resolvePictureFit(item.style_json, 1) : null;
                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedId(item.id)}
                      className={`group relative aspect-square rounded-xl overflow-hidden bg-white/5 border-2 cursor-pointer transition-colors ${
                        isSel ? 'border-[#C9A55C]' : 'border-transparent'
                      }`}
                    >
                      {img && pic?.mode === 'crop' ? (
                        <img src={img} alt="" className="absolute object-cover" style={pic.style} />
                      ) : img && pic?.mode === 'fit' ? (
                        <div className="absolute inset-0" style={{ background: pic.bg ?? 'rgba(0,0,0,0.25)' }}>
                          <img src={img} alt="" className="absolute inset-0 h-full w-full object-contain" />
                        </div>
                      ) : img ? (
                        <img src={img} alt="" className="absolute inset-0 h-full w-full object-cover" />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <ShoppingBag className="h-7 w-7 text-white/30" />
                        </div>
                      )}
                      {/* An untouched sample's tile keeps showing the sample. */}
                      {(item.badge || untouchedSample(item)?.hints.badge) && (
                        <span className="absolute top-1.5 left-1.5 z-[1] text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#C9A55C] text-[#0e0c09]">
                          {tc(item.badge || untouchedSample(item)?.hints.badge)}
                        </span>
                      )}
                      {(item.label || untouchedSample(item)?.hints.label) && (
                        <span className="absolute inset-x-0 bottom-0 z-[1] px-2 pb-1.5 pt-5 text-left bg-gradient-to-t from-black/75 to-transparent">
                          <span className="block truncate text-[11px] font-semibold text-white">{tc(item.label || untouchedSample(item)?.hints.label)}</span>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); deleteItem(item.id); }}
                        aria-label={t('productCardsEditor.removeProduct')}
                        className="absolute top-1.5 right-1.5 z-[2] h-6 w-6 rounded-full bg-black/70 text-white/80 flex items-center justify-center transition-colors hover:bg-red-500 hover:text-white"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {items.length === 0 && (
                <p className="mt-3 text-center text-xs text-white/40">
                  {t('productCardsEditor.emptyState')}
                </p>
              )}

              {/* Selected product's fields. */}
              {selected && (
                <div ref={fieldsRef} className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3 space-y-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs">{t('productCardsEditor.title')}</Label>
                      <button
                        type="button"
                        onClick={() => deleteItem(selected.id)}
                        aria-label={t('productCardsEditor.removeProduct')}
                        title={t('productCardsEditor.removeProduct')}
                        className="h-7 w-7 shrink-0 rounded-md text-white/60 flex items-center justify-center transition-colors hover:bg-red-500 hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <Input
                      ref={titleInputRef}
                      value={selected.label}
                      onChange={(e) => updateItem(selected.id, { label: e.target.value })}
                      placeholder={tc(samples[selected.id]?.hints.label) || t('productCardsEditor.productNamePlaceholder')}
                      className="h-9 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">{t('productCardsEditor.storeLink')}</Label>
                    <Input
                      value={selected.url}
                      onChange={(e) => updateItem(selected.id, { url: e.target.value })}
                      placeholder="https://…"
                      className="h-9 text-sm"
                    />
                  </div>

                  {config.showPrice && (
                    <div className="grid grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs">{t('productCardsEditor.price')}</Label>
                        <Input
                          data-testid="product-price"
                          {...priceText.input}
                          placeholder={samplePrice(selected.currency, 'price')}
                          className="h-9 text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">{t('productCardsEditor.compare')}</Label>
                        <Input
                          data-testid="product-compare"
                          {...compareText.input}
                          placeholder={samplePrice(selected.currency, 'compare')}
                          className="h-9 text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">{t('productCardsEditor.currency')}</Label>
                        <Select value={selected.currency || 'USD'} onValueChange={(v) => updateItem(selected.id, { currency: v })}>
                          <SelectTrigger data-testid="product-currency" className="h-9 text-sm"><span>{selected.currency || 'USD'}</span></SelectTrigger>
                          <SelectContent align="end">
                            {CURRENCIES.map((c) => (
                              <SelectItem key={c} value={c}>{`${c} · ${t(`currency.${c}`)}`}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  )}

                  <div className={config.showBuy ? 'grid grid-cols-2 gap-2' : ''}>
                    <div className="space-y-1">
                      <Label className="text-xs">{t('productCardsEditor.badge')}</Label>
                      <Input
                        value={selected.badge || ''}
                        onChange={(e) => updateItem(selected.id, { badge: e.target.value })}
                        placeholder={tc(samples[selected.id]?.hints.badge) || t('productCardsEditor.badgePlaceholder')}
                        className="h-9 text-sm"
                      />
                    </div>
                    {config.showBuy && (
                      <div className="space-y-1">
                        <Label className="text-xs">{t('productCardsEditor.buyLabel')}</Label>
                        <Input
                          value={selected.cta_label || ''}
                          onChange={(e) => updateItem(selected.id, { cta_label: e.target.value })}
                          placeholder={t('productCardsEditor.buyNowPlaceholder')}
                          className="h-9 text-sm"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    {/* IMG.FIT.2: Adjust sits beside Change photo; the pair
                        wraps rather than push the 18+ toggle off a 360 px panel. */}
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <ImageReplaceButton onPick={(file) => replaceImage(selected.id, file)} hasImage={!!(selected.imagePreview || selected.image_url)} />
                      {pictureOf(selected) && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="text-xs gap-1.5"
                          data-testid="product-picture-adjust"
                          onClick={() => openAdjust(selected.id)}
                        >
                          <Crop className="h-3.5 w-3.5" />
                          {t('productCardsEditor.adjustPhoto')}
                        </Button>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <ShieldAlert className="h-4 w-4 text-white/50" />
                      <span className="text-xs text-white/50">18+</span>
                      <Switch
                        checked={selected.is_adult || false}
                        onCheckedChange={(v) => updateItem(selected.id, { is_adult: v })}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Actions — pinned to the bottom of the panel while content scrolls. */}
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
      {/* IMG.FIT.2 — the shared picture fitter, for one product, on the draft,
          at the current layout's tile shape. Portals to body; Cancel hands back
          nothing, Apply one choice. */}
      {pictureSheet && items.some((i) => i.id === pictureSheet.id) && (
        <PhotoCropSheet
          src={pictureSheet.src}
          aspect={productTileAspect(config.layout)}
          title={t('pictureFit.title')}
          fit={{
            styleJson: items.find((i) => i.id === pictureSheet.id)?.style_json ?? null,
            onApply: (choice) => applyPictureChoice(pictureSheet.id, pictureSheet.src, choice),
          }}
          onCancel={() => setPictureSheet(null)}
        />
      )}
    </>
  );

  if (panelMode) {
    return (
      <div className="flex flex-1 flex-col min-h-0 bg-[#0e0c09] text-white px-4 pt-4">
        {innerContent}
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-primary" />
            {t('productCardsEditor.dialogTitle')}
          </DialogTitle>
          <DialogDescription>{t('productCardsEditor.dialogDescription')}</DialogDescription>
        </DialogHeader>
        {innerContent}
      </DialogContent>
    </Dialog>
  );
}

/** "Change photo" trigger with its own hidden file input. */
function ImageReplaceButton({ onPick, hasImage }: { onPick: (file: File) => void; hasImage: boolean }) {
  const { t } = useLanguage();
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept=".jpg,.jpeg,.png,.gif,.webp"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); if (ref.current) ref.current.value = ''; }}
        className="hidden"
      />
      <Button type="button" variant="outline" size="sm" className="text-xs gap-1.5" onClick={() => ref.current?.click()}>
        <ImagePlus className="h-3.5 w-3.5" />
        {hasImage ? t('productCardsEditor.changePhoto') : t('productCardsEditor.addPhoto')}
      </Button>
    </>
  );
}
