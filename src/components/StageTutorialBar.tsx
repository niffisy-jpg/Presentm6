import { BookOpen, CheckCircle2, Circle, Swords } from 'lucide-react';

export interface TutorialDrill {
  label: string;
  done: boolean;
}

interface StageTutorialBarProps {
  stageNumber: number;
  isTutorial: boolean;
  onToggleTutorial: () => void;
  drills: TutorialDrill[];
  tipText: string;
}

export function StageTutorialBar({
  stageNumber,
  isTutorial,
  onToggleTutorial,
  drills,
  tipText,
}: StageTutorialBarProps) {
  const completedCount = drills.filter((d) => d.done).length;

  return (
    <div
      className={`mb-2 rounded-xl border px-2.5 py-1.5 sm:mb-3 sm:px-3 sm:py-2.5 transition-colors ${
        isTutorial
          ? 'border-sky-500/60 bg-sky-950/35'
          : 'border-zinc-800/90 bg-zinc-900/60'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex h-6 items-center gap-1.5 rounded-md px-2 font-mono text-[11px] font-bold shrink-0 ${
              isTutorial
                ? 'bg-sky-500/25 text-sky-300 border border-sky-400/40'
                : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
            }`}
          >
            {isTutorial ? (
              <BookOpen className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            ) : (
              <Swords className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            )}
            {isTutorial ? `โหมดฝึกสอน ด่าน ${stageNumber}` : `ด่านฝึกซ้อม (Tutorial)`}
          </span>
          <p className="text-xs text-zinc-300 truncate">
            {isTutorial
              ? 'เลือดไม่ลดจนแพ้ · ฝึกจังหวะก่อนลุยจริง'
              : tipText}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleTutorial}
          className={`inline-flex min-h-[34px] sm:min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1 sm:px-3 sm:py-1.5 font-mono text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isTutorial
              ? 'border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-500'
              : 'border-sky-500/60 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 hover:border-sky-400'
          }`}
        >
          {isTutorial ? (
            <>
              <Swords className="h-3.5 w-3.5" aria-hidden="true" />
              <span>กลับสู่ด่านจริง</span>
            </>
          ) : (
            <>
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ไปด่าน Tutorial</span>
            </>
          )}
        </button>
      </div>

      {isTutorial && drills.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-sky-500/25 pt-2">
          <span className="font-mono text-[11px] text-sky-300 font-semibold mr-1">
            ฝึกครบ ({completedCount}/{drills.length}):
          </span>
          {drills.map((drill, idx) => (
            <span
              key={idx}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-mono ${
                drill.done
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-zinc-700 bg-zinc-900/80 text-zinc-300'
              }`}
            >
              {drill.done ? (
                <CheckCircle2 className="h-3 w-3 text-emerald-400 shrink-0" aria-hidden="true" />
              ) : (
                <Circle className="h-3 w-3 text-zinc-500 shrink-0" aria-hidden="true" />
              )}
              <span>{drill.label}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
