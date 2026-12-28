import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Loader2, Upload, X, Image as ImageIcon } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/hooks/useLanguage';
import { toast } from 'sonner';
import { imageErrorText, prepareImage, validateImageInput } from '@/lib/prepare-image';

interface ThumbnailUploadProps {
  value?: string | null;
  onChange: (url: string | null) => void;
  label?: string;
  size?: 'sm' | 'md';
  /**
   * Optional custom trigger. When provided, ThumbnailUpload renders only the
   * hidden file input plus this trigger — the consumer controls the trigger's
   * look/placement (e.g. a camera icon overlaid on the preview). The upload
   * flow stays owned internally; the consumer just calls `open()`.
   */
  renderTrigger?: (args: {
    open: () => void;
    uploading: boolean;
    hasValue: boolean;
    remove: () => void;
  }) => React.ReactNode;
  /**
   * IMG.FIT.1: receives this uploader's `upload(file)` — the same gate,
   * prepare step and Storage upload as a picked file — so a pasted picture
   * (usePastedImage) lands exactly the way a picked one does.
   */
  uploadRef?: React.MutableRefObject<((file: File) => void) | null>;
}

export function ThumbnailUpload({ value, onChange, label, size = 'sm', renderTrigger, uploadRef }: ThumbnailUploadProps) {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadFile(file);
  };

  const uploadFile = async (file: File) => {
    if (!user) return;

    // MEDIA.PHOTO.2 — the shared gate replaces the 2 MB thumbnail cap: the
    // input is bounded at 40 MB, the stored master in pixels (below).
    const gate = validateImageInput(file);
    if (!gate.valid) {
      toast.error(imageErrorText(gate, t) || t('thumbnailUpload.invalidType'));
      return;
    }

    setUploading(true);
    try {
      // ONE prepare step before Storage (WebP ≤ 4096 px, EXIF/GPS gone; GIF
      // passes through); the name is unique per upload → 1-year cache.
      const { file: prepared } = await prepareImage(file);
      const fileExt = prepared.name.split('.').pop();
      const fileName = `${user.id}/thumb-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('page-assets')
        .upload(fileName, prepared, { upsert: true, cacheControl: '31536000' });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('page-assets')
        .getPublicUrl(fileName);

      onChange(urlData.publicUrl);
      toast.success(t('thumbnailUpload.uploaded'));
    } catch (error) {
      console.error('Upload error:', error);
      toast.error(imageErrorText(error, t) || t('thumbnailUpload.uploadFailed'));
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // IMG.FIT.1: hand the latest uploader to whoever asked for it (paste).
  useEffect(() => {
    if (!uploadRef) return;
    const upload = (file: File) => { void uploadFile(file); };
    uploadRef.current = upload;
    return () => { if (uploadRef.current === upload) uploadRef.current = null; };
  });

  const handleRemove = () => {
    onChange(null);
  };

  const openPicker = () => fileInputRef.current?.click();

  const avatarSize = size === 'sm' ? 'h-10 w-10' : 'h-14 w-14';

  // Custom-trigger mode: own the hidden input + upload flow, but delegate the
  // trigger's look/placement to the consumer (e.g. camera icon on the preview).
  if (renderTrigger) {
    return (
      <>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          onChange={handleUpload}
          className="hidden"
        />
        {renderTrigger({ open: openPicker, uploading, hasValue: !!value, remove: handleRemove })}
      </>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        onChange={handleUpload}
        className="hidden"
      />

      {value ? (
        <div className="relative group">
          <Avatar className={avatarSize}>
            <AvatarImage src={value} alt={t('thumbnailUpload.thumbnailAlt')} />
            <AvatarFallback>
              <ImageIcon className="h-4 w-4 text-muted-foreground" />
            </AvatarFallback>
          </Avatar>
          <button
            type="button"
            onClick={handleRemove}
            className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-destructive text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="h-8 px-2 gap-1 text-foreground"
        >
          {uploading ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Upload className="h-3 w-3" />
          )}
          <span className="text-sm">{label || t('thumbnailUpload.thumb')}</span>
        </Button>
      )}
    </div>
  );
}
