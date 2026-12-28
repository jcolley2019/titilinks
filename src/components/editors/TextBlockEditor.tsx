import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { Loader2, AlignLeft, AlignCenter, AlignRight, Bold } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';
import { useDirtyBaseline } from '@/hooks/useDirtyBaseline';
import { cn } from '@/lib/utils';
import { FONT_OPTIONS, customFontFamily, fontLabel, isCustomFontKey, resolveFontFamily } from '@/lib/fonts';
import { usePlanLock } from '@/hooks/usePlanLock';
import { PlanLockNote } from '@/components/PlanLock';
import { StyleChoice } from './StyleChoice';
import { HoursFields } from './HoursFields';
import { browserTimeZone, defaultBusinessHours, readBusinessHours, type BusinessHours } from '@/lib/business-hours';
import { resolveLook } from '@/lib/page-look';
import type { PageId } from '@/lib/theme-defaults';
import {
  parseTextConfig,
  defaultTextConfig,
  resolveTextDisplay,
  withTextDisplay,
  type TextDisplay,
  type TextConfig,
  type ElementStyle,
  type TextAlign,
  type TextSize,
} from '@/lib/text-block-config';

const BODY_MAX = 1000;
const HEADING_MAX = 80;

type Target = 'heading' | 'body';

interface TextBlockEditorProps {
  blockId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave?: () => void;
  panelMode?: boolean;
  onTitleDraftChange?: (title: string | null) => void;
  /** STOREFRONT.LOOK.1 — the page's theme: its opening hours and the tag on the photo. */
  themeJson?: unknown;
  activePageId?: PageId;
  /** Saves the hours and the tag in one write of the page's theme. */
  onHoursSave?: (hours: BusinessHours, showTag: boolean) => Promise<boolean>;
}

export function TextBlockEditor({ blockId, open, onOpenChange, onSave, panelMode, onTitleDraftChange, themeJson, activePageId = 'page1', onHoursSave }: TextBlockEditorProps) {
  const { t } = useLanguage();
  const planLock = usePlanLock();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<TextConfig>(defaultTextConfig());
  const [target, setTarget] = useState<Target>('heading');
  // POSTER.PIECES.1 — the look that is saved: a Moving strip saved on a plan
  // that has lapsed stays selected (and locked); it is still what is stored.
  const [savedDisplay, setSavedDisplay] = useState<TextDisplay>('text');
  const display = resolveTextDisplay(config.display);
  const isStrip = display === 'ticker';
  const stripLocked = planLock.lookLocked('textDisplay', 'ticker');
  // CREDITS.LOOK.1 — the Credit line: the third look, locked as the strip is.
  const isCredit = display === 'billing';
  const creditLocked = planLock.lookLocked('textDisplay', 'billing');
  // STOREFRONT.LOOK.1 — Hours (free): the heading and the page's opening hours.
  // The hours belong to the page (theme_json.businessHours), so they are read
  // from its theme and saved with Save; the tag on the photo is Pro.
  const isHours = display === 'hours';
  const [hours, setHours] = useState<BusinessHours | null>(() => readBusinessHours(themeJson));
  const [showTag, setShowTag] = useState(() => resolveLook(themeJson, activePageId).statusPill === 'openNow');
  const [savedHours, setSavedHours] = useState(() => JSON.stringify([readBusinessHours(themeJson), resolveLook(themeJson, activePageId).statusPill === 'openNow']));
  const tagLocked = planLock.lookLocked('statusPill', 'openNow');
  const hoursDirty = isHours && JSON.stringify([hours, showTag]) !== savedHours;
  /** A Pro look the plan lacks, unless it is the one already saved. */
  const lockedLook = (look: TextDisplay) =>
    look !== savedDisplay && ((look === 'ticker' && stripLocked) || (look === 'billing' && creditLocked));
  // Text shows the heading and the styling; the other two are one box of lines.
  const isPlain = !isStrip && !isCredit && !isHours;
  const chooseDisplay = (next: TextDisplay) => {
    if (next === display) return;
    // Locked: the upsell, and nothing changes. A saved strip can be picked again.
    if (lockedLook(next)) { planLock.upsell('posterPieces'); return; }
    // First use of Hours: Monday to Saturday 9:00 am to 6:00 pm in the owner's time zone, and the heading "Hours".
    if (next === 'hours' && !hours) setHours(defaultBusinessHours(browserTimeZone()));
    setConfig((prev) => {
      const shown = withTextDisplay(prev, next);
      return next === 'hours' && !prev.heading.trim() ? { ...shown, heading: t('hours.style') } : shown;
    });
    if (next !== 'text') setTarget(next === 'hours' ? 'heading' : 'body');
  };
  // TL.EDIT.DIRTY.1 — Save is live only when the config (as saved: trimmed)
  // differs from what was loaded / last saved.
  const { isDirty, markClean } = useDirtyBaseline(config, (c) =>
    JSON.stringify({ ...c, heading: c.heading.trim(), body: c.body.trim() }),
  );

  useEffect(() => {
    if (open) fetchText();
  }, [open, blockId]);

  // Live-mirror (L3): push the in-progress config to the preview on every change (after load).
  useEffect(() => {
    if (loading) return;
    onTitleDraftChange?.(JSON.stringify(config));
  }, [config, loading]);
  // Clear the mirror when the editor unmounts (cancel / close).
  useEffect(() => () => { onTitleDraftChange?.(null); }, []);

  const fetchText = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('blocks')
        .select('title')
        .eq('id', blockId)
        .single();
      if (error) throw error;
      const loaded = parseTextConfig(data?.title);
      setSavedDisplay(resolveTextDisplay(loaded.display));
      setConfig(loaded);
      markClean(loaded);
    } catch (error) {
      console.error('Error fetching text block:', error);
      toast.error(t('blockEditor.textLoadError'));
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    // Checked again here: a pick made before the plan was known may be locked.
    if (lockedLook(display)) {
      planLock.upsell('posterPieces');
      setConfig((prev) => withTextDisplay(prev, 'text'));
      return;
    }
    setSaving(true);
    try {
      const clean: TextConfig = {
        ...config,
        heading: config.heading.trim(),
        body: config.body.trim(),
      };
      // The page's hours first (one write of the theme), then the box itself.
      if (hoursDirty && hours && onHoursSave) {
        if (!(await onHoursSave(hours, showTag && !tagLocked))) return;
        setSavedHours(JSON.stringify([hours, showTag]));
      }
      const { error } = await supabase
        .from('blocks')
        .update({ title: JSON.stringify(clean) })
        .eq('id', blockId);
      if (error) throw error;

      markClean(clean);
      setSavedDisplay(resolveTextDisplay(clean.display));
      toast.success(t('blockEditor.textSaved'));
      onSave?.();
      onOpenChange(false);
    } catch (error) {
      console.error('Error saving text block:', error);
      toast.error(t('blockEditor.textSaveError'));
    } finally {
      setSaving(false);
    }
  };

  const activeStyle: ElementStyle = target === 'heading' ? config.headingStyle : config.bodyStyle;

  const updateActive = (patch: Partial<ElementStyle>) =>
    setConfig((prev) =>
      target === 'heading'
        ? { ...prev, headingStyle: { ...prev.headingStyle, ...patch } }
        : { ...prev, bodyStyle: { ...prev.bodyStyle, ...patch } }
    );

  const alignOptions: { value: TextAlign; icon: typeof AlignLeft; label: string }[] = [
    { value: 'left', icon: AlignLeft, label: t('blockEditor.left') },
    { value: 'center', icon: AlignCenter, label: t('blockEditor.center') },
    { value: 'right', icon: AlignRight, label: t('blockEditor.right') },
  ];
  const sizeOptions: { value: TextSize; label: string }[] = [
    { value: 'sm', label: t('blockEditor.small') },
    { value: 'base', label: t('blockEditor.medium') },
    { value: 'lg', label: t('blockEditor.large') },
  ];

  const ringClass = (active: boolean) =>
    active ? 'ring-1 ring-[#C9A55C]/70 border-[#C9A55C]/50' : 'border-white/10';

  const innerContent = (
    <>
      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-white/40" />
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-4">
          <StyleChoice
            testId="text-style"
            label={t('linkStyle.style')}
            value={display}
            onChoose={chooseDisplay}
            lockHint={planLock.hint('posterPieces')}
            options={[
              { value: 'text', label: t('blockEditor.text') },
              { value: 'ticker', label: t('poster.strip'), locked: stripLocked },
              { value: 'billing', label: t('credits.line'), locked: creditLocked },
              { value: 'hours', label: t('hours.style') },
            ]}
          />

          {/* A Moving strip is one box, and its lines are all the strip shows. The
              heading and the styling are not shown, not drawn and not changed:
              Text brings them back as they were. A Credit line, the same. */}
          {(isPlain || isHours) && (
          <div className="space-y-1">
            <label className="text-xs text-white/60">{t('blockEditor.heading')}</label>
            <input
              value={config.heading}
              onChange={(e) => setConfig({ ...config, heading: e.target.value })}
              onFocus={() => setTarget('heading')}
              maxLength={HEADING_MAX}
              placeholder={t('blockEditor.headingPlaceholder')}
              className={cn(
                'w-full rounded-lg bg-white/5 border px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none',
                ringClass(target === 'heading')
              )}
            />
          </div>
          )}

          {isHours && hours && (
            <HoursFields
              hours={hours}
              onChange={setHours}
              showTag={showTag}
              onShowTag={(on) => { if (on && tagLocked) { planLock.upsell('storefrontPieces'); return; } setShowTag(on); }}
              tagLocked={tagLocked}
              lockHint={planLock.hint('storefrontPieces')}
            />
          )}

          {!isHours && (
          <div className="space-y-1">
            <label htmlFor="text-block-body" className="text-xs text-white/60">{isStrip ? t('poster.stripBox') : t('blockEditor.text')}</label>
            <textarea
              id="text-block-body"
              value={config.body}
              onChange={(e) => setConfig({ ...config, body: e.target.value })}
              onFocus={() => setTarget('body')}
              maxLength={BODY_MAX}
              rows={5}
              placeholder={t('blockEditor.textPlaceholder')}
              className={cn(
                'w-full rounded-lg bg-white/5 border px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none resize-none',
                ringClass(target === 'body')
              )}
            />
            <p className="text-xs text-white/30 text-right">{config.body.length}/{BODY_MAX}</p>
            {isStrip && <p data-testid="text-strip-note" className="text-xs leading-relaxed text-white/45">{t('poster.stripMotion')}</p>}
            {isCredit && <p data-testid="text-credit-note" className="text-xs leading-relaxed text-white/45">{t('credits.lineHelp')}</p>}
          </div>
          )}

          {isPlain && (
          <div className="rounded-lg border border-white/10 p-3 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-white/40">{t('blockEditor.styling')}</span>
              <div className="flex gap-1">
                {(['heading', 'body'] as Target[]).map((tg) => (
                  <button
                    key={tg}
                    type="button"
                    onClick={() => setTarget(tg)}
                    className={cn(
                      'rounded-md px-3 py-1 text-xs font-medium transition-colors',
                      target === tg ? 'bg-[#C9A55C] text-black' : 'bg-white/5 text-white/60 hover:bg-white/10'
                    )}
                  >
                    {tg === 'heading' ? t('blockEditor.headingTab') : t('blockEditor.textTab')}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-white/60">{t('blockEditor.font')}</label>
              <select
                value={activeStyle.font}
                onChange={(e) => updateActive({ font: e.target.value })}
                className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-[#C9A55C]/50"
                style={{ fontFamily: resolveFontFamily(activeStyle.font) || undefined }}
              >
                <option value="" style={{ fontFamily: 'inherit', color: '#111', backgroundColor: '#fff' }}>{t('blockEditor.defaultFont')}</option>
                {/* TL.PLAN.ENFORCE.3: a saved uploaded font is not in the catalog —
                    list it so the picker shows the saved value, never a swap. */}
                {isCustomFontKey(activeStyle.font) && (
                  <option value={activeStyle.font} style={{ fontFamily: resolveFontFamily(activeStyle.font), color: '#111', backgroundColor: '#fff' }}>
                    {customFontFamily(activeStyle.font)}{planLock.fontLocked(activeStyle.font) ? ' · PRO' : ''}
                  </option>
                )}
                {FONT_OPTIONS.map((f) => (
                  <option key={f.value} value={f.value} style={{ fontFamily: f.fontFamily, color: '#111', backgroundColor: '#fff' }}>
                    {fontLabel(f, t)}
                  </option>
                ))}
              </select>
              {planLock.fontLocked(activeStyle.font) && <PlanLockNote hint={planLock.hint('customFonts')} />}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-white/60">{t('blockEditor.weight')}</label>
                <button
                  type="button"
                  onClick={() => updateActive({ bold: !activeStyle.bold })}
                  className={cn(
                    'w-full flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors',
                    activeStyle.bold
                      ? 'bg-[#C9A55C] text-black border-[#C9A55C]'
                      : 'bg-white/5 text-white/70 border-white/10 hover:bg-white/10'
                  )}
                >
                  <Bold className="h-4 w-4" />
                  {t('blockEditor.bold')}
                </button>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-white/60">{t('blockEditor.size')}</label>
                <div className="flex gap-1">
                  {sizeOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateActive({ size: opt.value })}
                      className={cn(
                        'flex-1 rounded-lg border px-2 py-2 text-xs transition-colors',
                        activeStyle.size === opt.value
                          ? 'bg-[#C9A55C] text-black border-[#C9A55C]'
                          : 'bg-white/5 text-white/70 border-white/10 hover:bg-white/10'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-white/60">{t('blockEditor.alignment')}</label>
              <div className="flex gap-2">
                {alignOptions.map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateActive({ align: opt.value })}
                      className={cn(
                        'flex-1 flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors',
                        activeStyle.align === opt.value
                          ? 'bg-[#C9A55C] text-black border-[#C9A55C]'
                          : 'bg-white/5 text-white/70 border-white/10 hover:bg-white/10'
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          )}

          <div className="sticky bottom-0 z-10 mt-auto flex gap-3 -mx-4 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-[#0e0c09]">
            <Button onClick={() => onOpenChange(false)} className="flex-1 h-12 rounded-xl bg-white/10 text-white border border-white/20 hover:bg-white/20">
              {t('blockEditor.cancel')}
            </Button>
            <Button onClick={handleSave} disabled={saving || (!isDirty && !hoursDirty)} className="flex-1 h-12 rounded-xl bg-[#C9A55C] text-black font-semibold hover:bg-[#C9A55C]/90 disabled:opacity-40">
              {saving ? (<><Loader2 className="h-4 w-4 animate-spin" />{t('blockEditor.saving')}</>) : t('blockEditor.save')}
            </Button>
          </div>
        </div>
      )}
    </>
  );

  if (panelMode) {
    return (
      <div className="flex flex-1 flex-col bg-[#0e0c09] text-white px-4 pt-4">
        {innerContent}
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#1a1a1a] border-white/10 text-white max-w-md">
        <DialogHeader>
          <DialogTitle className="text-white">{t('blocks.text.title')}</DialogTitle>
          <DialogDescription className="text-white/50">
            {t('blocks.text.subtitle')}
          </DialogDescription>
        </DialogHeader>
        {innerContent}
      </DialogContent>
    </Dialog>
  );
}
