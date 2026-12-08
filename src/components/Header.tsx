import { Gift, Lock, RotateCcw, Terminal } from 'lucide-react';
import type { ViewState } from '../types';

interface HeaderProps {
  currentView: ViewState;
  unlockedStage: ViewState;
  isSetupMode: boolean;
  onSelectStage: (stage: ViewState) => void;
  onResetProgress: () => void;
  onExitSetup: () => void;
}

export function Header({
  currentView,
  unlockedStage,
  isSetupMode,
  onSelectStage,
  onResetProgress,
  onExitSetup,
}: HeaderProps) {
  const latestPlayable: ViewState = unlockedStage === 9 ? 8 : unlockedStage;

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#090B0E]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:gap-8 sm:px-6">
        {/* Zone 1: Single Brand Wordmark */}
        <a
          href="?"
          onClick={(e) => {
            if (!isSetupMode) {
              e.preventDefault();
              onSelectStage(unlockedStage);
            }
          }}
          className="flex items-center gap-2 text-base font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0 sm:text-lg"
        >
          <Terminal className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>Game Outside Game</span>
        </a>

        {/* Zone 2: Clean Single-Line Nav Links */}
        {!isSetupMode ? (
          <nav
            aria-label="ทางลัดด่านปริศนา"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => onSelectStage(1)}
              className={`inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded cursor-pointer ${
                currentView === 1
                  ? 'text-emerald-400 underline underline-offset-8 decoration-2'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <span>ด่านเริ่มต้น</span>
            </button>

            <button
              type="button"
              onClick={() => onSelectStage(latestPlayable)}
              className={`inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded cursor-pointer ${
                currentView > 1 && currentView < 9
                  ? 'text-emerald-400 underline underline-offset-8 decoration-2'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <span>ด่านล่าสุด ({latestPlayable}/8)</span>
            </button>

            <button
              type="button"
              disabled={unlockedStage < 9}
              onClick={() => unlockedStage === 9 && onSelectStage(9)}
              className={`inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded ${
                currentView === 9
                  ? 'text-orange-400 underline underline-offset-8 decoration-2'
                  : unlockedStage === 9
                    ? 'text-zinc-300 hover:text-orange-300 cursor-pointer'
                    : 'text-zinc-600 cursor-not-allowed'
              }`}
            >
              {unlockedStage < 9 ? (
                <Lock className="h-3.5 w-3.5 text-zinc-600 shrink-0" aria-hidden="true" />
              ) : (
                <Gift className="h-3.5 w-3.5 text-orange-400 shrink-0" aria-hidden="true" />
              )}
              <span>ของขวัญ</span>
            </button>
          </nav>
        ) : (
          <div className="hidden md:block text-xs font-mono text-orange-400 whitespace-nowrap shrink-0">
            โหมดผู้สร้าง (Creator Setup Mode)
          </div>
        )}

        {/* Zone 3: 1 Primary Action */}
        <div className="flex items-center shrink-0">
          {isSetupMode ? (
            <button
              type="button"
              onClick={onExitSetup}
              className="min-h-[40px] rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-emerald-500/60 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              กลับหน้าเกม
            </button>
          ) : (
            <button
              type="button"
              onClick={onResetProgress}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/70 px-3.5 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-orange-500/50 hover:text-orange-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>เริ่มเล่นใหม่</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
