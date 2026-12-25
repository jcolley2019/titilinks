// PREMIUM.TAB.1 — a premium theme in the hub and on the page:
//
//   PremiumThemeScreen   the theme's own screen (Template Gallery → Premium →
//                        Poster): the selected example large, the examples in
//                        one row, and the two-button footer.
//   PremiumTryOnBar      the bar under the creator's own page while a try-on
//                        is showing (Editor.tsx owns that state).
//   usePremiumAction     the right-hand button both of them carry. What it
//                        says and does follows the plan, so the screen and the
//                        bar can never disagree:
//                          plan read, has premium themes  "Apply": applyPremiumTheme
//                          plan read, Free                lock + "Upgrade to Pro": UPGRADE_PATH
//                          plan still loading             "Apply", disabled
//                          plan read failed               "Apply": a message, a re-read, no write
//
// Nothing here writes: applyPremiumTheme (src/lib/premium-themes.ts) does, and
// it checks the plan again itself.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Loader2, Lock } from 'lucide-react';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useLanguage } from '@/hooks/useLanguage';
import { UPGRADE_PATH } from '@/hooks/useProUpsell';
import {
  applyPremiumTheme,
  premiumExampleById,
  premiumRefusalFor,
  type PremiumExample,
  type PremiumTheme,
} from '@/lib/premium-themes';
import type { PageId } from '@/lib/theme-defaults';
import { cn } from '@/lib/utils';
import { premiumPicture } from './premium-pictures';

// The app's two-button footer (FontsEditor's): the quiet button and the gold one.
const QUIET_BUTTON = 'flex-1 h-12 rounded-xl bg-white/10 border border-white/20 text-white hover:bg-white/20 font-semibold text-sm';
const GOLD_BUTTON = 'flex-1 h-12 rounded-xl bg-[#C9A55C] text-[#0e0c09] hover:bg-[#C9A55C]/90 font-semibold text-sm disabled:opacity-40';

interface PremiumActionParams {
  pageId: string;
  activePageId: PageId;
  theme: PremiumTheme;
  example: PremiumExample;
  /** The theme is saved: show the page (refetch it, close what is open). */
  onApplied: () => void;
  /** A write failed after the backup: refetch, so the page shows what is stored. */
  onRefresh: () => void;
  /** The creator is leaving for the upgrade page. */
  onUpgrade?: () => void;
}

export function usePremiumAction({ pageId, activePageId, theme, example, onApplied, onRefresh, onUpgrade }: PremiumActionParams) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { plan, status, refetch } = useEntitlements();
  const [applying, setApplying] = useState(false);
  const refusal = premiumRefusalFor({ status, plan });

  const run = async () => {
    if (refusal === 'loading' || applying) return;
    if (refusal === 'free') {
      // The upgrade page, not a checkout: nothing is written and nothing is charged.
      onUpgrade?.();
      navigate(UPGRADE_PATH);
      return;
    }
    if (refusal === 'error') {
      toast.error(t('premium.planError'));
      refetch();
      return;
    }
    setApplying(true);
    try {
      const result = await applyPremiumTheme({
        pageId,
        activePageId,
        theme,
        example,
        planRead: { status, plan },
        autoSnapshotName: t('snapshots.autoBeforeTemplate').replace('{name}', t(theme.nameKey)),
      });
      if (result.status === 'applied') {
        toast.success(t('premium.appliedToast').replace('{name}', t(theme.nameKey)));
        onApplied();
      } else if (result.status === 'failed') {
        console.error('[premium] apply failed:', result.error);
        // As useApplyLayout: a failed backup changed nothing; anything later may have.
        toast.error(t(result.stage === 'snapshot' ? 'snapshots.autoFailed' : 'tpl.apply.failedToast'));
        if (result.stage === 'write') onRefresh();
      }
    } finally {
      setApplying(false);
    }
  };

  return {
    /** 'upgrade' only once the plan is read and has no premium themes. */
    kind: refusal === 'free' ? ('upgrade' as const) : ('apply' as const),
    disabled: refusal === 'loading' || applying,
    applying,
    run,
  };
}

type PremiumAction = ReturnType<typeof usePremiumAction>;

function PremiumActionButton({ action }: { action: PremiumAction }) {
  const { t } = useLanguage();
  return (
    <button
      type="button"
      data-testid="premium-action"
      data-kind={action.kind}
      onClick={action.run}
      disabled={action.disabled}
      className={cn(GOLD_BUTTON, 'inline-flex min-w-0 items-center justify-center gap-2 px-2')}
    >
      {action.kind === 'upgrade' ? (
        <>
          <Lock className="h-4 w-4 flex-shrink-0" />
          <span className="truncate">{t('upgrade.cta')}</span>
        </>
      ) : (
        <>
          {action.applying && <Loader2 className="h-4 w-4 flex-shrink-0 animate-spin" />}
          <span className="truncate">{t('templateGallery.apply')}</span>
        </>
      )}
    </button>
  );
}

// ── The theme's screen ──────────────────────────────────────────────────────

interface PremiumThemeScreenProps {
  pageId: string;
  activePageId: PageId;
  theme: PremiumTheme;
  /** The selected example's id, owned by the hub so a try-on can come back to it. */
  exampleId: string;
  onExampleChange: (exampleId: string) => void;
  /** Show the selected example on the creator's own page; nothing is saved. */
  onPreview: () => void;
  onApplied: () => void;
  onRefresh: () => void;
}

export function PremiumThemeScreen({
  pageId,
  activePageId,
  theme,
  exampleId,
  onExampleChange,
  onPreview,
  onApplied,
  onRefresh,
}: PremiumThemeScreenProps) {
  const { t, language } = useLanguage();
  const selected = premiumExampleById(theme, exampleId);
  const action = usePremiumAction({ pageId, activePageId, theme, example: selected, onApplied, onRefresh });

  return (
    // min-h-full + mt-auto on the footer: the footer sits at the panel's bottom
    // on a tall screen and sticks there when the body scrolls (FontsEditor's shell).
    <div data-testid="premium-theme-screen" data-theme={theme.id} className="dark text-foreground flex min-h-full flex-col px-4 pt-4">
      <img
        data-testid="premium-large-picture"
        data-example={selected.id}
        src={premiumPicture(theme.id, selected.id, language)}
        alt={`${t(theme.nameKey)}: ${t(selected.nameKey)}`}
        width={218}
        height={392}
        className="mx-auto block h-[392px] w-[218px] flex-none rounded-[18px] object-cover object-top"
      />

      <p className="mt-5 text-sm font-medium text-white/90">{t('premium.examples')}</p>

      {/* One row of four at every width: the approved exception to the panel's
          single column. Equal columns that may shrink (min-w-0), so it fits 360. */}
      <div data-testid="premium-examples" className="mt-2.5 grid grid-cols-4 gap-2.5">
        {theme.examples.map((example) => {
          const isSelected = example.id === selected.id;
          return (
            <button
              key={example.id}
              type="button"
              data-testid={`premium-example-${example.id}`}
              aria-pressed={isSelected}
              onClick={() => onExampleChange(example.id)}
              className={cn(
                'min-w-0 overflow-hidden rounded-[10px] border-2 bg-white/5 text-center transition-colors',
                isSelected ? 'border-[#C9A55C]' : 'border-transparent',
              )}
            >
              {/* The box's height follows its width (341:600, its shape in the 420
                  panel: 85.25 by 150), a touch wider than the 9:16 picture. So the
                  picture always shows its full width; only its bottom is cut. */}
              <img
                src={premiumPicture(theme.id, example.id, language)}
                alt=""
                className="block aspect-[341/600] w-full object-cover object-top"
              />
              <span className={cn('block truncate px-1 py-1.5 text-[13px] leading-5', isSelected ? 'text-[#C9A55C]' : 'text-white/90')}>
                {t(example.nameKey)}
              </span>
            </button>
          );
        })}
      </div>

      <p className="mt-3.5 pb-6 text-[13px] leading-relaxed text-white/50">{t('premium.note')}</p>

      <div className="sticky bottom-0 z-10 mt-auto -mx-4 px-4 flex gap-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-[#0e0c09]">
        <button type="button" data-testid="premium-preview" onClick={onPreview} className={cn(QUIET_BUTTON, 'min-w-0 truncate px-2')}>
          {t('design.preview')}
        </button>
        <PremiumActionButton action={action} />
      </div>
    </div>
  );
}

// ── The try-on bar ──────────────────────────────────────────────────────────

interface PremiumTryOnBarProps {
  pageId: string;
  activePageId: PageId;
  theme: PremiumTheme;
  example: PremiumExample;
  /** True inside the computer stage's phone frame: more room at the bottom and
   *  the sides, so the buttons clear the frame's round corners. */
  framed?: boolean;
  /** Back to the theme's screen, the same example selected. */
  onBack: () => void;
  onApplied: () => void;
  onRefresh: () => void;
  onUpgrade: () => void;
}

/**
 * The last child of whatever scrolls the page (the phone frame's scroller on a
 * computer, the window on a phone). `sticky bottom-0` pins it to the bottom of
 * the page view, and because it is in the flow the page's own end scrolls clear
 * of it.
 */
export function PremiumTryOnBar({ pageId, activePageId, theme, example, framed = false, onBack, onApplied, onRefresh, onUpgrade }: PremiumTryOnBarProps) {
  const { t } = useLanguage();
  const action = usePremiumAction({ pageId, activePageId, theme, example, onApplied, onRefresh, onUpgrade });
  const [before, after] = t('premium.tryingLine').split('{name}');

  return (
    <div
      data-testid="premium-tryon-bar"
      data-theme={theme.id}
      data-example={example.id}
      className={cn(
        'border-t border-white/10 bg-[#0e0c09] pt-3',
        // Framed: the stage places it on the phone frame's bottom edge. On a
        // phone: the bottom of the screen, above the safe area.
        framed ? 'px-6 pb-7' : 'sticky bottom-0 z-[60] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]',
      )}
    >
      <p className="mb-2.5 text-center text-[13px] leading-snug text-white/60">
        {before}
        <span className="font-semibold text-white">{t(theme.nameKey)}</span>
        {after}
      </p>
      <div className="flex gap-3">
        <button type="button" data-testid="premium-tryon-back" onClick={onBack} className={cn(QUIET_BUTTON, 'min-w-0 truncate px-2')}>
          {t('dashLayout.back')}
        </button>
        <PremiumActionButton action={action} />
      </div>
    </div>
  );
}
