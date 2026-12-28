// LINK.STYLE.1 — the Featured Links block's own panel: how all of its links look.
//
// Opened by the block (its header arrow, its Sections row), never by a link: "+
// Add link", a tapped link and the Add Content row open LinksEditor. The choice
// is the block title's `display`, read and written only through
// src/lib/link-styles.ts; each page has its own links block, so its own style.
//
// Nothing is written before Save. Until then the pick goes to the phone preview
// as the title it would save (onTitleDraftChange), and Cancel, back or the X
// drops it.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, ChevronRight, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/hooks/useLanguage';
import { usePlanLock } from '@/hooks/usePlanLock';
import { supabase } from '@/integrations/supabase/client';
import { LINK_STYLES, resolveLinkStyle, writeLinkStyle, type LinkStyle } from '@/lib/link-styles';
import { cn } from '@/lib/utils';

interface LinkStyleEditorProps {
  blockId: string;
  /** The block's stored title (JSON config, plain text or null). */
  title: string | null;
  onRefresh: () => void | Promise<void>;
  /** The phone preview's channel for an unsaved title; null clears it. */
  onTitleDraftChange?: (title: string | null) => void;
}

const LABEL_KEYS: Record<LinkStyle, string> = {
  buttons: 'linkStyle.buttons',
  index: 'linkStyle.index',
  wallet: 'linkStyle.wallet',
  grouped: 'linkStyle.grouped',
  credits: 'linkStyle.credits',
  menu: 'linkStyle.menu',
};

const GOLD = 'bg-[#C9A55C]';

/** Each tile's small drawing, in the panel's own gold whatever the page's colours. */
const ART: Record<LinkStyle, ReactNode> = {
  buttons: (
    <span className="flex h-full flex-col justify-center gap-1.5">
      {[0, 1, 2].map((i) => <span key={i} className={cn('h-5 rounded-[5px]', GOLD)} />)}
    </span>
  ),
  index: (
    <span className="flex h-full flex-col justify-center">
      <span className="border-t border-[#C9A55C]">
        {['w-[56%]', 'w-[66%]', 'w-[55%]'].map((width, i) => (
          <span key={width} className="flex h-[22px] items-center border-b border-[#C9A55C] text-[#C9A55C]">
            <span className="w-[14px] shrink-0 text-[7px] font-semibold leading-none">0{i + 1}</span>
            <span className={cn('h-[7px] rounded-[2px] bg-white', width)} />
            <ArrowUpRight className="ml-auto h-2 w-2 shrink-0" strokeWidth={2.5} />
          </span>
        ))}
      </span>
    </span>
  ),
  wallet: (
    <span className="flex h-full flex-col justify-center">
      <span className={cn('h-10 rounded-[6px]', GOLD)} />
      <span className={cn('-mt-[7px] h-[22px] rounded-[6px] shadow-[0_-2px_5px_rgba(0,0,0,0.45)]', GOLD)} />
      <span className={cn('-mt-[7px] h-[22px] rounded-[6px] shadow-[0_-2px_5px_rgba(0,0,0,0.45)]', GOLD)} />
    </span>
  ),
  grouped: (
    <span className="flex h-full flex-col justify-center">
      <span className="rounded-lg bg-white/[0.13] px-[7px]">
        {[0, 1, 2].map((i) => (
          <span key={i} className={cn('flex h-[23px] items-center', i > 0 && 'border-t border-white/15')}>
            <span className={cn('h-[11px] w-[11px] shrink-0 rounded-[3px]', GOLD)} />
            <span className="ml-1.5 h-[5px] w-[54%] rounded-full bg-white/80" />
            <ChevronRight className="ml-auto h-2.5 w-2.5 shrink-0 text-white/60" />
          </span>
        ))}
      </span>
    </span>
  ),
  // CREDITS.LOOK.1 — a small label at the left, its value beside it.
  credits: (
    <span className="flex h-full flex-col justify-center gap-[13px]">
      {[['w-[62%]', 'w-[70%]'], ['w-[88%]', 'w-[52%]'], ['w-[48%]', 'w-[82%]']].map(([role, value]) => (
        <span key={role} className="flex items-center gap-[7px]">
          <span className="flex w-[34%] shrink-0 justify-end"><span className={cn('h-[4px] rounded-full', role, GOLD)} /></span>
          <span className="min-w-0 flex-1"><span className={cn('block h-[8px] rounded-[2px] bg-white', value)} /></span>
        </span>
      ))}
    </span>
  ),
  // STOREFRONT.LOOK.1 — a name, a dotted leader, a price.
  menu: (
    <span className="flex h-full flex-col justify-center">
      {['w-[44%]', 'w-[56%]', 'w-[38%]'].map((name, i) => (
        <span key={name} className={cn('flex h-[24px] items-center gap-[5px]', i > 0 && 'border-t border-white/15')}>
          <span className={cn('h-[7px] shrink-0 rounded-[2px] bg-white', name)} />
          <span className="min-w-0 flex-1 border-b border-dotted border-white/50" />
          <span className={cn('h-[7px] w-[16%] shrink-0 rounded-[2px]', GOLD)} />
        </span>
      ))}
    </span>
  ),
};

export function LinkStyleEditor({ blockId, title, onRefresh, onTitleDraftChange }: LinkStyleEditorProps) {
  const { t } = useLanguage();
  const planLock = usePlanLock();
  // What is picked and not saved yet; null shows what is saved. A saved Pro style
  // on a lapsed plan stays selected (and locked): it is still what is stored.
  const [pick, setPick] = useState<LinkStyle | null>(null);
  const [saving, setSaving] = useState(false);
  const saved = resolveLinkStyle(title);
  const selected = pick ?? saved;
  const dirty = selected !== saved;

  // The panel body is one scrollport shared with the menu, which may be scrolled.
  const rootRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    for (let up = rootRef.current?.parentElement; up; up = up.parentElement) up.scrollTop = 0;
  }, []);

  // Live-mirror (L3). The unmount clear is what makes closing act like Cancel.
  const draft = dirty ? writeLinkStyle(title, selected) : null;
  useEffect(() => { onTitleDraftChange?.(draft); }, [draft, onTitleDraftChange]);
  useEffect(() => () => { onTitleDraftChange?.(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const isLocked = (style: LinkStyle) => planLock.lookLocked('linkCard', style);
  const choose = (style: LinkStyle) => {
    if (isLocked(style)) { planLock.upsell('linkStyles'); return; }
    setPick(style);
  };

  const save = async () => {
    if (!dirty || saving) return;
    // Checked again here: a pick made before the plan was known may be locked.
    if (isLocked(selected)) {
      planLock.upsell('linkStyles');
      setPick(null);
      return;
    }
    setSaving(true);
    try {
      // Read again: the title also holds the block's `style`, which a template
      // may have changed since this panel opened. Only `display` is ours.
      const { data, error } = await supabase.from('blocks').select('title').eq('id', blockId).single();
      if (error) throw error;
      const next = writeLinkStyle(data.title, selected);
      if (next !== data.title) {
        const { error: writeError } = await supabase.from('blocks').update({ title: next }).eq('id', blockId);
        if (writeError) throw writeError;
      }
      await Promise.resolve(onRefresh());
      toast.success(t('typoHub.saved'));
    } catch (error) {
      console.error('Error saving link style:', error);
      toast.error(t('dashboard.couldNotSave'));
    } finally {
      setSaving(false);
    }
  };

  return (
    // The hub's column: fills the scrollport so the footer's mt-auto has room.
    <div ref={rootRef} data-testid="link-style-panel" className="flex min-h-full flex-1 flex-col px-8 pt-5">
      <p id="link-style-label" className="mb-2 text-sm text-white">{t('linkStyle.style')}</p>
      <div role="group" aria-labelledby="link-style-label" className="grid grid-cols-2 gap-3 pb-6">
        {LINK_STYLES.map((style) => {
          const active = selected === style;
          const locked = isLocked(style);
          return (
            <button
              key={style}
              type="button"
              data-testid={`link-style-${style}`}
              aria-pressed={active}
              title={locked ? planLock.hint('linkStyles') : undefined}
              onClick={() => choose(style)}
              className={cn(
                'min-w-0 rounded-2xl border-2 p-2.5 transition-colors',
                active ? 'border-[#C9A55C]' : 'border-white/10 hover:border-white/25',
              )}
            >
              <span aria-hidden="true" className={cn('block h-[92px] rounded-xl bg-black px-2.5', locked && 'opacity-45')}>
                {ART[style]}
              </span>
              <span className={cn('-mx-2 mt-2 flex h-5 items-center justify-center gap-1.5 text-[13px] font-medium', active ? 'text-[#C9A55C]' : 'text-white/70')}>
                <span className="min-w-0 truncate">{t(LABEL_KEYS[style])}</span>
                {locked && <Lock data-testid="link-style-lock" className="h-3 w-3 shrink-0 text-[#C9A55C]/70" />}
              </span>
            </button>
          );
        })}
      </div>

      <div className="sticky bottom-0 z-10 mt-auto -mx-8 px-8 flex gap-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-[#0e0c09]">
        <button
          type="button"
          onClick={() => setPick(null)}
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
