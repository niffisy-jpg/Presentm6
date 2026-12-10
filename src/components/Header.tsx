import { useEffect, useState } from 'react';
import { Gift, Lock, RotateCcw, Terminal, Volume2, VolumeX } from 'lucide-react';
import { TOTAL_STAGES, VICTORY_VIEW, type ViewState } from '../types';
import { isBgmMuted, onBgmMuteChange, toggleBgmMute } from '../utils/bgm';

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
  const latestPlayable: ViewState = unlockedStage === VICTORY_VIEW ? TOTAL_STAGES : unlockedStage;
  const [muted, setMuted] = useState<boolean>(() => isBgmMuted());

  useEffect(() => {
    return onBgmMuteChange((m) => setMuted(m));
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#090B0E]/95">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2 sm:gap-8 sm:px-6 sm:py-3">
        <a
          href="?"
          onClick={(e) => {
            if (!isSetupMode) {
              e.preventDefault();
              onSelectStage(unlockedStage);
            }
          }}
          className="flex items-center gap-2 text-sm font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0 sm:text-lg"
        >
          <Terminal className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>Take Your Gift</span>
        </a>

        {!isSetupMode ? (
          <nav
            aria-label="ทางลัดด่าน"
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
                currentView > 1 && currentView < VICTORY_VIEW
                  ? 'text-emerald-400 underline underline-offset-8 decoration-2'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <span>ด่านล่าสุด ({latestPlayable}/{TOTAL_STAGES})</span>
            </button>

            <button
              type="button"
              disabled={unlockedStage < VICTORY_VIEW}
              onClick={() => unlockedStage === VICTORY_VIEW && onSelectStage(VICTORY_VIEW)}
              className={`inline-flex items-center gap-1.5 py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded ${
                currentView === VICTORY_VIEW
                  ? 'text-orange-400 underline underline-offset-8 decoration-2'
                  : unlockedStage === VICTORY_VIEW
                    ? 'text-zinc-300 hover:text-orange-300 cursor-pointer'
                    : 'text-zinc-600 cursor-not-allowed'
              }`}
            >
              {unlockedStage < VICTORY_VIEW ? (
                <Lock className="h-3.5 w-3.5 text-zinc-600 shrink-0" aria-hidden="true" />
              ) : (
                <Gift className="h-3.5 w-3.5 text-orange-400 shrink-0" aria-hidden="true" />
              )}
              <span>ของขวัญ</span>
            </button>
          </nav>
        ) : (
          <div className="hidden md:block text-xs font-mono text-orange-400 whitespace-nowrap shrink-0">
            โหมดผู้สร้าง
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          {!isSetupMode && (
            <button
              type="button"
              onClick={() => toggleBgmMute()}
              aria-label={muted ? 'เปิดเสียงเพลงประกอบ' : 'ปิดเสียงเพลงประกอบ'}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                muted
                  ? 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-200'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400'
              }`}
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{muted ? 'เพลง: ปิด' : 'เพลง: เปิด'}</span>
            </button>
          )}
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
