// POSTER.PIECES.1 — "Style": the looks of one block, two to a row, at the top of
// its editor (Text | Moving strip; Cards | Dates list | Ticket stubs). A look
// the plan lacks carries a small lock; the caller decides what a tap on it does.

import { Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StyleOption<T extends string> {
  value: T;
  label: string;
  locked?: boolean;
  /** This look's own locked sentence, where it is not the group's. */
  lockHint?: string;
}

export function StyleChoice<T extends string>({
  label,
  options,
  value,
  onChoose,
  lockHint,
  testId,
}: {
  label: string;
  options: readonly StyleOption<T>[];
  value: T;
  onChoose: (value: T) => void;
  /** The locked look's sentence, as its hover title. */
  lockHint?: string;
  testId: string;
}) {
  const labelId = `${testId}-label`;
  return (
    <div className="space-y-1">
      <p id={labelId} className="text-xs text-white/60">{label}</p>
      <div role="group" aria-labelledby={labelId} className="grid grid-cols-2 gap-2">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              data-testid={`${testId}-${option.value}`}
              aria-pressed={active}
              title={option.locked ? option.lockHint ?? lockHint : undefined}
              onClick={() => onChoose(option.value)}
              className={cn(
                'flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-[#C9A55C] text-black border-[#C9A55C]'
                  : 'bg-white/5 text-white/70 border-white/10 hover:bg-white/10',
              )}
            >
              <span className="min-w-0 truncate">{option.label}</span>
              {option.locked && (
                <Lock
                  data-testid={`${testId}-lock`}
                  aria-hidden="true"
                  className={cn('h-3 w-3 shrink-0', active ? 'text-black/60' : 'text-[#C9A55C]/70')}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
