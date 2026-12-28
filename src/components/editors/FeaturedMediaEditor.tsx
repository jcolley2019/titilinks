import { useState, useEffect, useRef } from 'react';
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
import { CSS } from '@dnd-kit/utilities';
import { supabase } from '@/integrations/supabase/client';
import { randomUUID } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/hooks/useLanguage';
import { useDirtyBaseline } from '@/hooks/useDirtyBaseline';
import { translateContent } from '@/lib/content-i18n';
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
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import { 
  Loader2, 
  Image as ImageIcon, 
  Plus, 
  GripVertical, 
  Trash2, 
  ChevronDown,
  ChevronUp,
  ImagePlus,
} from 'lucide-react';
import type { Tables } from '@/integrations/supabase/types';
import { ITEM_CAPS, validateUrl } from '@/lib/validation';
import { imageErrorText, prepareImage, validateImageInput } from '@/lib/prepare-image';
import { removePublicObject } from '@/lib/storage-cleanup';
import { LINK_LABEL_MAX } from '@/lib/link-styles';

type BlockItem = Tables<'block_items'>;

/** A short line's length: a link's subtitle box holds the same. */
const MEDIA_LINE_MAX = 100;

interface MediaItem {
  id: string;
  label: string;
  url: string;
  /** CREDITS.LOOK.1 — the small label and the short line, saved where a link's are (badge, subtitle). */
  badge: string;
  subtitle: string;
  image_url?: string;
  imageFile?: File;
  imagePreview?: string;
}

/** TL.EDIT.DIRTY.1 — a block_items row as the editor holds it (load + save). */
const toMediaItem = (item: BlockItem): MediaItem => ({
  id: item.id,
  label: item.label,
  url: item.url,
  badge: item.badge || '',
  subtitle: item.subtitle || '',
  image_url: item.image_url || undefined,
});

/** What isDirty compares: every persisted field, in order, plus whether a new
 *  image is waiting to upload (the data-URL preview is derived). */
const mediaKey = (items: MediaItem[]) =>
  JSON.stringify(items.map(({ imageFile, imagePreview: _preview, ...rest }) => ({
    ...rest,
    image_url: rest.image_url || null,
    hasFile: !!imageFile,
  })));

interface SortableMediaItemProps {
  item: MediaItem;
  onUpdate: (id: string, field: keyof MediaItem, value: string) => void;
  onDelete: (id: string) => void;
  onImageChange: (id: string, file: File | null) => void;
  errors: Record<string, string>;
}

function SortableMediaItem({ item, onUpdate, onDelete, onImageChange, errors }: SortableMediaItemProps) {
  const { t } = useLanguage();
  // ES.FIX.1 STEP 3: the row heading mirrors FeaturedMediaBlock — a seeded default
  // label translates via content-i18n; the input field below keeps the raw value.
  const tc = (text: string | null | undefined) => translateContent(text, t);
  const [expanded, setExpanded] = useState(!item.url);
  const fileInputRef = useRef<HTMLInputElement>(null);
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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // MEDIA.PHOTO.2 — shared gate; the master is bounded in pixels at upload.
      const validation = validateImageInput(file);
      if (!validation.valid) {
        toast.error(imageErrorText(validation, t));
        return;
      }
      onImageChange(item.id, file);
    }
  };

  const imageUrl = item.imagePreview || item.image_url;

  return (
    <div
      ref={setNodeRef}
      style={style}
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
      <div className="flex items-center gap-3 p-3">
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
        >
          <GripVertical className="h-4 w-4" />
        </button>

        {/* Thumbnail */}
        <div className="h-10 w-10 rounded bg-secondary flex items-center justify-center overflow-hidden flex-shrink-0">
          {imageUrl ? (
            <img src={imageUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <ImageIcon className="h-4 w-4 text-muted-foreground" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm truncate">{item.label ? tc(item.label) : t('featuredMediaEditor.untitled')}</p>
          <p className="text-xs text-muted-foreground truncate">{item.url || t('featuredMediaEditor.noUrl')}</p>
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
          className="h-8 w-8 text-destructive hover:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {expanded && (
        <div className="px-3 pb-3 space-y-3 border-t border-border pt-3">
          {/* Image Upload */}
          <div className="space-y-2">
            <Label className="text-xs">{t('featuredMediaEditor.coverImage')}</Label>
            <div className="flex items-start gap-3">
              <div 
                className="h-20 w-20 rounded-lg border-2 border-dashed border-border flex items-center justify-center overflow-hidden cursor-pointer hover:border-primary transition-colors flex-shrink-0"
                onClick={() => fileInputRef.current?.click()}
              >
                {imageUrl ? (
                  <img src={imageUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <ImagePlus className="h-6 w-6 text-muted-foreground" />
                )}
              </div>
              <div className="flex flex-col gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs"
                >
                  {imageUrl ? t('featuredMediaEditor.change') : t('featuredMediaEditor.upload')}
                </Button>
                {imageUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onImageChange(item.id, null)}
                    className="text-xs text-destructive"
                  >
                    {t('design.remove')}
                  </Button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.gif,.webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">{t('featuredMediaEditor.labelField')}</Label>
              <Input
                value={item.label}
                onChange={(e) => onUpdate(item.id, 'label', e.target.value)}
                placeholder={t('featuredMediaEditor.labelPlaceholder')}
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
            {/* CREDITS.LOOK.1 — optional: the words a film card shows over its title and under its frame. */}
            <div className="space-y-1">
              <Label className="text-xs">{t('credits.smallLabel')}</Label>
              <Input
                data-testid="media-small-label"
                value={item.badge}
                onChange={(e) => onUpdate(item.id, 'badge', e.target.value)}
                maxLength={LINK_LABEL_MAX}
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t('credits.shortLine')}</Label>
              <Input
                data-testid="media-short-line"
                value={item.subtitle}
                onChange={(e) => onUpdate(item.id, 'subtitle', e.target.value)}
                maxLength={MEDIA_LINE_MAX}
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

interface FeaturedMediaEditorProps {
  blockId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave?: () => void;
  panelMode?: boolean;
}

export function FeaturedMediaEditor({ blockId, open, onOpenChange, onSave, panelMode }: FeaturedMediaEditorProps) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<MediaItem[]>([]);
  const [existingItems, setExistingItems] = useState<BlockItem[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // TL.EDIT.DIRTY.1 — Save is live only when the rows differ from what was
  // loaded / last saved.
  const { isDirty, markClean } = useDirtyBaseline(items, mediaKey);

  const MAX_ITEMS = ITEM_CAPS.featured_media;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    if (open) {
      fetchItems();
    }
  }, [open, blockId]);

  const fetchItems = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('block_items')
        .select('*')
        .eq('block_id', blockId)
        .order('order_index', { ascending: true });

      if (error) throw error;

      setExistingItems(data || []);
      const loaded = (data || []).map(toMediaItem);
      setItems(loaded);
      markClean(loaded);
    } catch (error) {
      console.error('Error fetching items:', error);
      toast.error(t('featuredMediaEditor.loadError'));
    } finally {
      setLoading(false);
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

  const addMedia = () => {
    if (items.length >= MAX_ITEMS) {
      toast.error(t('featuredMediaEditor.maxItems').replace('{count}', String(MAX_ITEMS)));
      return;
    }
    const newItem: MediaItem = {
      id: `new-${Date.now()}-${Math.random()}`,
      label: '',
      url: '',
      badge: '',
      subtitle: '',
    };
    setItems([...items, newItem]);
  };

  const updateItem = (id: string, field: keyof MediaItem, value: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
    if (errors[id]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const handleImageChange = (id: string, file: File | null) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
              setItems((current) =>
                current.map((i) =>
                  i.id === id ? { ...i, imagePreview: reader.result as string } : i
                )
              );
            };
            reader.readAsDataURL(file);
            return { ...item, imageFile: file };
          } else {
            return { ...item, imageFile: undefined, imagePreview: undefined, image_url: undefined };
          }
        }
        return item;
      })
    );
  };

  const deleteItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    let valid = true;

    // Enforce item cap
    if (items.length > MAX_ITEMS) {
      toast.error(t('featuredMediaEditor.maxItems').replace('{count}', String(MAX_ITEMS)));
      return false;
    }

    items.forEach((item) => {
      if (!item.label.trim()) {
        newErrors[item.id] = t('featuredMediaEditor.labelRequired');
        valid = false;
      } else if (item.label.length > 100) {
        newErrors[item.id] = t('featuredMediaEditor.labelTooLong');
        valid = false;
      } else {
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

  const uploadImage = async (picked: File): Promise<string> => {
    if (!user) throw new Error('Not authenticated');

    // MEDIA.PHOTO.2 — ONE prepare step before Storage (WebP ≤ 4096 px, EXIF/GPS
    // gone; GIF passes through); fresh-UUID names are immutable → 1-year cache.
    const { file } = await prepareImage(picked);
    const fileExt = file.name.split('.').pop();
    const filePath = `${user.id}/${randomUUID()}.${fileExt}`;

    const { error } = await supabase.storage
      .from('products')
      .upload(filePath, file, { cacheControl: '31536000' });

    if (error) throw error;

    const { data: { publicUrl } } = supabase.storage
      .from('products')
      .getPublicUrl(filePath);

    return publicUrl;
  };

  const handleSave = async () => {
    if (!validate()) {
      toast.error(t('featuredMediaEditor.fixErrors'));
      return;
    }

    setSaving(true);
    try {
      // Delete removed items
      const currentIds = items.filter((i) => !i.id.startsWith('new-')).map((i) => i.id);
      const toDelete = existingItems.filter((ei) => !currentIds.includes(ei.id));

      for (const item of toDelete) {
        const { error } = await supabase.from('block_items').delete().eq('id', item.id);
        if (error) throw error;
        // Row gone, so drop its file too — best-effort, never blocks the save.
        removePublicObject('products', item.image_url);
      }

      // Update or create items. TL.EDIT.DIRTY.1 — collect every row as it now
      // stands in the DB: the panel stays open after Save, so the draft must
      // take the real ids (and drop its uploaded files) or a second Save
      // inserts the new rows and uploads the images again.
      const savedRows: BlockItem[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const isNew = item.id.startsWith('new-');

        // Upload image if new file
        let imageUrl = item.image_url;
        if (item.imageFile) {
          imageUrl = await uploadImage(item.imageFile);
        }

        if (isNew) {
          const { data: inserted, error } = await supabase.from('block_items').insert({
            block_id: blockId,
            label: item.label,
            url: item.url,
            badge: item.badge.trim() || null,
            subtitle: item.subtitle.trim() || null,
            image_url: imageUrl || null,
            order_index: i,
          }).select('*').single();
          if (error) throw error;
          savedRows.push(inserted);
        } else {
          const rowData = {
            label: item.label,
            url: item.url,
            badge: item.badge.trim() || null,
            subtitle: item.subtitle.trim() || null,
            image_url: imageUrl || null,
            order_index: i,
          };
          const { error } = await supabase
            .from('block_items')
            .update(rowData)
            .eq('id', item.id);
          if (error) throw error;
          // TL.STOR.8.2 — image replaced or removed and the row write
          // committed: drop the superseded object (the EventsEditor pattern —
          // user intent, best-effort). Diffed against the FETCHED row, not the
          // draft, so Cancel paths never get here.
          const prev = existingItems.find((ei) => ei.id === item.id);
          if (prev?.image_url && prev.image_url !== (imageUrl || null)) {
            removePublicObject('products', prev.image_url);
          }
          savedRows.push({ ...prev!, ...rowData });
        }
      }

      const saved = savedRows.map(toMediaItem);
      setExistingItems(savedRows);
      setItems(saved);
      markClean(saved);
      toast.success(t('featuredMediaEditor.saved'));
      onSave?.();
      onOpenChange(false);
    } catch (error: any) {
      console.error('Error saving media:', error);
      toast.error(imageErrorText(error, t) || t('featuredMediaEditor.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const innerContent = (
    <>
      {!panelMode && (
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ImageIcon className="h-5 w-5 text-primary" />
            {t('featuredMediaEditor.title')}
          </DialogTitle>
          <DialogDescription>
            {t('featuredMediaEditor.description').replace('{count}', String(MAX_ITEMS))}
          </DialogDescription>
        </DialogHeader>
      )}

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : (
          <div className="flex flex-col flex-1 min-h-0">
            {/* Add Media Button */}
            <div className="mb-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addMedia}
                disabled={items.length >= MAX_ITEMS}
                className="gap-2"
              >
                <Plus className="h-4 w-4" />
                {t('featuredMediaEditor.addMedia')} ({items.length}/{MAX_ITEMS})
              </Button>
            </div>

            {/* CREDITS.LOOK.1 — Radix lays the list out as a table, so one long address made the whole
                column wider than the panel (the EventsEditor fix): it is a block, and the row's own truncate holds. */}
            <ScrollArea className={`[&>[data-radix-scroll-area-viewport]>div]:!block ${panelMode ? 'flex-1 min-h-0 px-4' : 'flex-1 min-h-0 -mx-6 px-6'}`}>
              {items.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <ImageIcon className="h-10 w-10 mx-auto mb-3 opacity-50" />
                  <p className="text-sm">{t('featuredMediaEditor.emptyTitle')}</p>
                  <p className="text-xs mt-1">{t('featuredMediaEditor.emptyHint').replace('{count}', String(MAX_ITEMS))}</p>
                </div>
              ) : (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <SortableContext
                    items={items.map((i) => i.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-2 pb-4">
                      {items.map((item) => (
                        <SortableMediaItem
                          key={item.id}
                          item={item}
                          onUpdate={updateItem}
                          onDelete={deleteItem}
                          onImageChange={handleImageChange}
                          errors={errors}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>
              )}
            </ScrollArea>

            <div className="sticky bottom-0 z-10 mt-auto flex gap-3 -mx-4 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-[#0e0c09]">
              <Button
                onClick={() => onOpenChange(false)}
                className="flex-1 h-12 rounded-xl bg-white/10 text-white border border-white/20 hover:bg-white/20"
              >
                {t('blockEditor.cancel')}
              </Button>
              <Button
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
      <div className="flex flex-1 flex-col min-h-0 bg-[#0e0c09] text-white px-4 pt-4">
        {innerContent}
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col">
        {innerContent}
      </DialogContent>
    </Dialog>
  );
}
