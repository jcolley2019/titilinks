// EDITOR.LINK.1 — "← Back to editor" on the live page.
//
// The editor opens the live page in a new tab, and that tab had no way back
// except closing it. Plain words with an arrow: not a pill, no background, no
// border. Only PublicProfile decides WHETHER it exists (a tab the editor
// opened); exactly ONE instance is ever rendered, in one of two places:
//   - on a computer, DesktopStage puts it in the window's upper left corner,
//     outside the phone frame (the frame's transform would capture a fixed child);
//   - on a phone, PublicHeader puts it first in its row.
import { ArrowLeft } from 'lucide-react';
import { useLanguage } from '@/hooks/useLanguage';
import { cn } from '@/lib/utils';

export function BackToEditor({ onBack, className }: { onBack: () => void; className?: string }) {
  const { t } = useLanguage();
  return (
    <button
      type="button"
      data-testid="public-back-to-editor"
      onClick={onBack}
      className={cn('flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-medium text-white', className)}
      style={{ textShadow: '0 1px 8px rgba(0,0,0,0.7)' }}
    >
      <ArrowLeft className="h-4 w-4" />
      {t('publicProfile.backToEditor')}
    </button>
  );
}
