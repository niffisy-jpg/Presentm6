import { useEffect, useRef } from 'react';
import { Check, Gift, Lock } from 'lucide-react';
import type { StageNumber, ViewState } from '../types';

interface StageNavigatorProps {
  currentView: ViewState;
  unlockedStage: ViewState;
  onSelectStage: (stage: ViewState) => void;
}

const STAGE_ITEMS: Array<{ id: StageNumber; shortLabel: string }> = [
  { id: 1, shortLabel: '1. Signal 2D' },
  { id: 2, shortLabel: '2. UV Scan 3D' },
  { id: 3, shortLabel: '3. Breach 2D' },
  { id: 4, shortLabel: '4. Vault 3D' },
  { id: 5, shortLabel: '5. DTMF 2D' },
  { id: 6, shortLabel: '6. Matrix 3D' },
  { id: 7, shortLabel: '7. Cipher 2D' },
  { id: 8, shortLabel: '8. DNA 3D' },
];

export function StageNavigator({
  currentView,
  unlockedStage,
  onSelectStage,
}: StageNavigatorProps) {
  const activeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeBtnRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [currentView]);

  return (
    <nav
      aria-label="แผนผังความคืบหน้าทั้ง 8 ด่าน 2D และ 3D"
      className="mb-4 max-w-full overflow-x-auto pb-1 sm:mb-6"
    >
      <div className="flex min-w-max items-center gap-1.5 rounded-xl border border-zinc-800/90 bg-[#0D1015] p-1.5">
        {STAGE_ITEMS.map((item) => {
          const isUnlocked = unlockedStage >= item.id;
          const isSolved = unlockedStage > item.id;
          const isActive = currentView === item.id;

          return (
            <button
              key={item.id}
              ref={isActive ? activeBtnRef : null}
              type="button"
              disabled={!isUnlocked}
              onClick={() => isUnlocked && onSelectStage(item.id)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'border border-emerald-500/60 bg-emerald-500/15 font-semibold text-emerald-300'
                  : isUnlocked
                    ? 'border border-transparent text-zinc-300 hover:bg-zinc-800/80 hover:text-white cursor-pointer'
                    : 'border border-transparent text-zinc-600 cursor-not-allowed'
              }`}
            >
              {isSolved ? (
                <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              ) : !isUnlocked ? (
                <Lock className="h-3 w-3 text-zinc-600 shrink-0" aria-hidden="true" />
              ) : null}
              <span>{item.shortLabel}</span>
            </button>
          );
        })}

        <button
          type="button"
          disabled={unlockedStage < 9}
          onClick={() => unlockedStage === 9 && onSelectStage(9)}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
            currentView === 9
              ? 'border border-orange-500/60 bg-orange-500/15 font-semibold text-orange-300'
              : unlockedStage === 9
                ? 'border border-transparent text-orange-300 hover:bg-zinc-800/80 cursor-pointer'
                : 'border border-transparent text-zinc-600 cursor-not-allowed'
          }`}
        >
          {unlockedStage < 9 ? (
            <Lock className="h-3 w-3 text-zinc-600 shrink-0" aria-hidden="true" />
          ) : (
            <Gift className="h-3.5 w-3.5 text-orange-400 shrink-0" aria-hidden="true" />
          )}
          <span>ของขวัญ</span>
        </button>
      </div>
    </nav>
  );
}
