import { useEffect, useRef } from 'react';
import { Check, Gift, Lock } from 'lucide-react';
import { VICTORY_VIEW, type StageNumber, type ViewState } from '../types';

interface StageNavigatorProps {
  currentView: ViewState;
  unlockedStage: ViewState;
  onSelectStage: (stage: ViewState) => void;
}

const STAGE_ITEMS: Array<{ id: StageNumber; shortLabel: string }> = [
  { id: 1, shortLabel: '1. Iron Bastion' },
  { id: 2, shortLabel: '2. Skyway' },
  { id: 3, shortLabel: '3. Twin Surge' },
  { id: 4, shortLabel: '4. Obsidian Stalker' },
  { id: 5, shortLabel: '5. Prism Tempest' },
  { id: 6, shortLabel: '6. Spire Sentinel' },
  { id: 7, shortLabel: '7. Crossfire Duo' },
  { id: 8, shortLabel: '8. Tempest Wire' },
  { id: 9, shortLabel: '9. Crucible' },
  { id: 10, shortLabel: '10. Sovereign Apex' },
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
      aria-label="แผนผังความคืบหน้าทั้ง 10 ด่าน"
      className="mb-1.5 max-w-full overflow-x-auto pb-0.5 sm:mb-4"
    >
      <div className="flex min-w-max items-center gap-1 rounded-xl border border-zinc-800/90 bg-[#0D1015] p-1 sm:gap-1.5 sm:p-1.5">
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
              className={`inline-flex min-h-[34px] sm:min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-1 sm:px-3 sm:py-1.5 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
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
          disabled={unlockedStage < VICTORY_VIEW}
          onClick={() => unlockedStage === VICTORY_VIEW && onSelectStage(VICTORY_VIEW)}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
            currentView === VICTORY_VIEW
              ? 'border border-orange-500/60 bg-orange-500/15 font-semibold text-orange-300'
              : unlockedStage === VICTORY_VIEW
                ? 'border border-transparent text-orange-300 hover:bg-zinc-800/80 cursor-pointer'
                : 'border border-transparent text-zinc-600 cursor-not-allowed'
          }`}
        >
          {unlockedStage < VICTORY_VIEW ? (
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
