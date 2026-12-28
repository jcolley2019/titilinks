// FONTS.MENU.1 — the Fonts menu (Style group, under Name & Handle): the ONE
// place the name's font and the page's font are chosen.
//
//   Your name     theme_json.typography.display_font   absent = Playfair Display
//   Rest of page  theme_json.typography.font           default = Inter
//
// FONTS.MENU.1a — a tap on a page font other than the default also turns on
// typography.font_everywhere (link cards and block titles follow); the default
// removes it. A page from before the key opens clean on its font, and tapping
// that row again turns it on.
//
// Draft-only like the Name & Handle hub: every tap moves the draft, the phone
// preview follows through the header draft (L4: `nameFont` and `font`), and
// Save is the one write. Unmounting (back, X, the panel closing) drops the draft.
//
// Plan: without Pro only the default row — and, for the page, the font of the
// built-in design last applied (typography.included_font) — can be chosen. The
// rules are plan-gate's isPageFontLocked and page-look's nameFont, bound to the
// owner by usePlanLock: nothing locks while the plan loads. A locked value is
// never written; a saved one is left in the row untouched.
//
// Renders in the narrow slide-in panel: single column, hub surfaces.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { useLanguage } from '@/hooks/useLanguage';
import { usePlanLock } from '@/hooks/usePlanLock';
import { UserFontsSection } from '@/components/editors/UserFontsSection';
import {
  DEFAULT_NAME_FONT,
  DEFAULT_PAGE_FONT,
  FONT_OPTIONS,
  pageFontKey,
  resolveNameFontFamily,
  writePageFont,
  type FontOption,
  fontLabel,
} from '@/lib/fonts';
import { resolveLookOption } from '@/lib/page-look';
import type { HeaderDraft } from '@/lib/header-draft';

interface FontsEditorProps {
  pageId: string;
  themeJson: unknown;
  onRefresh: () => void | Promise<unknown>;
  onDraftChange?: (draft: HeaderDraft | null) => void;
}

type FontsTab = 'name' | 'page';
type FontsDraft = { nameFont: string; font: string; everywhere: boolean };

const TABS: { key: FontsTab; labelKey: string }[] = [
  { key: 'name', labelKey: 'fonts.tabName' },
  { key: 'page', labelKey: 'fonts.tabPage' },
];

/** The catalog with the tab's default first, then its own order. */
const defaultFirst = (key: string): FontOption[] => [
  ...FONT_OPTIONS.filter((o) => o.value === key),
  ...FONT_OPTIONS.filter((o) => o.value !== key),
];

const typographyOf = (themeJson: unknown): Record<string, unknown> =>
  ((themeJson as { typography?: Record<string, unknown> } | null)?.typography) ?? {};

/** What is saved, as the rows show it: an absent or unknown key is the default. */
const seedOf = (themeJson: unknown): FontsDraft => {
  const typography = typographyOf(themeJson);
  return {
    nameFont: resolveLookOption('nameFont', typography.display_font),
    font: pageFontKey(typography.font),
    everywhere: typography.font_everywhere === true,
  };
};

export function FontsEditor({ pageId, themeJson, onRefresh, onDraftChange }: FontsEditorProps) {
  const { t } = useLanguage();
  const planLock = usePlanLock();
  const [tab, setTab] = useState<FontsTab>('name');
  // Seeded on open; a page re-read never overwrites a choice in progress.
  const [seed, setSeed] = useState<FontsDraft>(() => seedOf(themeJson));
  const [draft, setDraft] = useState<FontsDraft>(seed);
  const [saving, setSaving] = useState(false);

  const nameChanged = draft.nameFont !== seed.nameFont;
  const fontChanged = draft.font !== seed.font || draft.everywhere !== seed.everywhere;
  const dirty = nameChanged || fontChanged;

  // The panel body is one scrollport shared with the menu, which is scrolled down
  // to this row when it is tapped: a list this long would open halfway.
  const rootRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { rootRef.current?.parentElement?.scrollTo(0, 0); }, []);

  // Live-mirror (L4). The unmount clear is what makes closing act like Cancel.
  useEffect(() => {
    onDraftChange?.({ nameFont: draft.nameFont, font: draft.font, fontEverywhere: draft.everywhere });
  }, [draft, onDraftChange]);
  useEffect(() => () => { onDraftChange?.(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const nameLocked = (key: string) => planLock.lookLocked('nameFont', key);
  const pageLocked = (key: string) => planLock.pageFontLocked({
    font: key,
    included_font: typographyOf(themeJson).included_font as string | undefined,
  });

  const isLocked = tab === 'name' ? nameLocked : pageLocked;
  const selected = tab === 'name' ? draft.nameFont : draft.font;
  const pick = (key: string) => {
    if (isLocked(key)) { planLock.upsell('moreFonts'); return; }
    setDraft((prev) => (tab === 'name'
      ? { ...prev, nameFont: key }
      : { ...prev, font: key, everywhere: key !== DEFAULT_PAGE_FONT }));
  };

  const cancel = () => setDraft(seed);

  const save = async () => {
    if (!dirty || saving) return;
    // Checked again here: a choice made before the plan was known may turn out
    // to be locked. It is not written; what is saved stays as it is.
    const writeName = nameChanged && !nameLocked(draft.nameFont);
    const writeFont = fontChanged && !pageLocked(draft.font);
    if (!writeName && !writeFont) {
      planLock.upsell('moreFonts');
      cancel();
      return;
    }
    setSaving(true);
    const saved = typographyOf(themeJson);
    const typography: Record<string, unknown> = writeFont ? writePageFont(saved, draft.font) : { ...saved };
    if (writeName) {
      if (draft.nameFont === DEFAULT_NAME_FONT) delete typography.display_font;
      else typography.display_font = draft.nameFont;
    }
    const { error } = await supabase
      .from('pages')
      .update({ theme_json: { ...((themeJson as Record<string, unknown> | null) ?? {}), typography } as Json })
      .eq('id', pageId);
    if (error) {
      setSaving(false);
      toast.error(t('dashboard.couldNotSave'));
      return;
    }
    const next = {
      nameFont: writeName ? draft.nameFont : seed.nameFont,
      font: writeFont ? draft.font : seed.font,
      everywhere: writeFont ? draft.everywhere : seed.everywhere,
    };
    setSeed(next);
    // A font tapped while this save was landing stays picked, and in the preview.
    setDraft((prev) => (prev === draft ? next : prev));
    // Save opens again only on the re-read page: the next one is built on it.
    await Promise.resolve(onRefresh());
    setSaving(false);
    toast.success(t('typoHub.saved'));
  };

  return (
    // The hub's column: fills the scrollport so the footer's mt-auto has room.
    <div ref={rootRef} data-testid="fonts-panel" className="dark text-foreground flex min-h-full flex-col gap-6 px-4 pt-4">
      <div className="flex w-full rounded-xl bg-white/5 p-1 gap-1">
        {TABS.map(({ key, labelKey }) => (
          <button
            key={key}
            type="button"
            data-testid={`fonts-tab-${key}`}
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
            className={`flex-1 min-w-0 truncate py-2 rounded-lg text-xs font-semibold transition-colors ${tab === key ? 'bg-[#C9A55C] text-[#0e0c09]' : 'text-white/70'}`}
          >
            {t(labelKey)}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <UserFontsSection selectedKey={selected} isLocked={isLocked} onSelect={pick} />
        {defaultFirst(tab === 'name' ? DEFAULT_NAME_FONT : DEFAULT_PAGE_FONT).map((f) => {
          const active = selected === f.value;
          const locked = isLocked(f.value);
          return (
            <button
              key={f.value}
              type="button"
              data-testid={`font-row-${f.value}`}
              aria-pressed={active}
              title={locked ? planLock.hint('moreFonts') : undefined}
              onClick={() => pick(f.value)}
              className={`flex w-full items-center gap-2 text-left rounded-xl border-2 px-3 py-2.5 transition-all ${active ? 'border-[#C9A55C] bg-black/30' : 'border-white/10 hover:border-white/25'}`}
            >
              <span
                className={`min-w-0 flex-1 ${locked ? 'opacity-50' : ''}`}
                style={{ fontFamily: tab === 'name' ? resolveNameFontFamily(f.value) : f.fontFamily }}
              >
                <span className={`block truncate text-base ${active ? 'text-white' : 'text-white/60'}`}>{fontLabel(f, t)}</span>
                <span className="block truncate text-xs text-white/40">{t('fonts.sample')}</span>
              </span>
              {locked && <Lock data-testid="font-row-lock" className="h-3.5 w-3.5 flex-shrink-0 text-[#C9A55C]/70" />}
            </button>
          );
        })}
      </div>

      <div className="sticky bottom-0 z-10 mt-auto -mx-4 px-4 flex gap-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-[#0e0c09]">
        <button
          type="button"
          onClick={cancel}
          className="flex-1 h-12 rounded-xl bg-white/10 border border-white/20 text-white hover:bg-white/20 font-semibold text-sm"
        >
          {t('typoHub.cancel')}
        </button>
        <button
          type="button"
          onClick={save}
          disabled={!dirty || saving}
          className="flex-1 h-12 rounded-xl bg-[#C9A55C] text-[#0e0c09] hover:bg-[#C9A55C]/90 font-semibold text-sm disabled:opacity-40"
        >
          {t('typoHub.save')}
        </button>
      </div>
    </div>
  );
}
