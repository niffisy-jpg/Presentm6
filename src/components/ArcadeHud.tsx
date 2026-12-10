import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';

interface SegmentedHpBarProps {
  label: string;
  hp: number;
  maxHp: number;
  fillClass?: string;
  subText?: string;
  subRatio?: number; // 0..1
  subFillClass?: string;
  align?: 'left' | 'right';
}

export function SegmentedHpBar({
  label,
  hp,
  maxHp,
  fillClass = 'bg-emerald-400',
  subText,
  subRatio,
  subFillClass = 'bg-amber-400',
  align = 'left',
}: SegmentedHpBarProps) {
  const safeMax = Math.max(1, maxHp);
  const clamped = Math.max(0, Math.min(safeMax, hp));
  const pct = (clamped / safeMax) * 100;

  return (
    <div className="min-w-0 flex-1">
      <div
        className={`mb-1 flex items-baseline justify-between gap-2 font-mono text-[11px] leading-none ${
          align === 'right' ? 'flex-row-reverse' : ''
        }`}
      >
        <span className="truncate font-semibold tracking-wide text-zinc-200">{label}</span>
        <span className="shrink-0 tabular-nums text-zinc-300">
          {Math.ceil(clamped)}/{safeMax}
        </span>
      </div>

      {/* Segmented bar with delayed white damage trail */}
      <div className="relative h-3 w-full overflow-hidden rounded-sm border border-zinc-700/80 bg-zinc-950/90">
        {/* Delayed white trail */}
        <div
          className={`absolute inset-y-0 ${
            align === 'right' ? 'right-0' : 'left-0'
          } bg-white/85 transition-[width] duration-500 ease-out`}
          style={{ width: `${pct}%` }}
        />
        {/* Immediate colored HP */}
        <div
          className={`absolute inset-y-0 ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${fillClass} transition-[width] duration-100 ease-out`}
          style={{ width: `${pct}%` }}
        />
        {/* Crisp 10-segment overlay ticks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid grid-cols-10"
        >
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="border-r border-zinc-950/65 last:border-r-0"
            />
          ))}
        </div>
      </div>

      {(typeof subRatio === 'number' || subText) && (
        <div className="mt-1 flex items-center gap-2">
          {typeof subRatio === 'number' && (
            <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-zinc-900">
              <div
                className={`h-full ${subFillClass} transition-[width] duration-150`}
                style={{ width: `${Math.max(0, Math.min(100, subRatio * 100))}%` }}
              />
            </div>
          )}
          {subText && (
            <span className="shrink-0 font-mono text-[10px] tracking-wide text-zinc-300 tabular-nums">
              {subText}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

interface ArcadeHudProps {
  playerLabel?: string;
  playerHp: number;
  playerMaxHp: number;
  playerSubText?: string;
  playerSubRatio?: number;
  playerSubFillClass?: string;
  bossLabel: string;
  bossHp: number;
  bossMaxHp: number;
  bossFillClass?: string;
  bossSubText?: string;
  bossSubRatio?: number;
  bossSubFillClass?: string;
  centerBadgeText?: string;
  centerBadgeTone?: 'emerald' | 'amber' | 'red' | 'cyan' | 'purple';
}

const CENTER_TONE_CLASSES: Record<
  NonNullable<ArcadeHudProps['centerBadgeTone']>,
  string
> = {
  emerald: 'border-emerald-500/50 bg-emerald-950/85 text-emerald-300',
  amber: 'border-amber-500/60 bg-amber-950/85 text-amber-300',
  red: 'border-red-500/60 bg-red-950/85 text-red-300',
  cyan: 'border-cyan-500/60 bg-cyan-950/85 text-cyan-300',
  purple: 'border-purple-500/60 bg-purple-950/85 text-purple-300',
};

export function ArcadeHud({
  playerLabel = 'PLAYER',
  playerHp,
  playerMaxHp,
  playerSubText,
  playerSubRatio,
  playerSubFillClass = 'bg-cyan-400',
  bossLabel,
  bossHp,
  bossMaxHp,
  bossFillClass = 'bg-orange-500',
  bossSubText,
  bossSubRatio,
  bossSubFillClass = 'bg-amber-400',
  centerBadgeText,
  centerBadgeTone = 'amber',
}: ArcadeHudProps) {
  return (
    <div className="pointer-events-none relative z-[6] flex flex-col gap-1 border-b border-zinc-800/80 bg-[#070A10]/95 px-2.5 py-1.5 sm:gap-1.5 sm:px-4 sm:py-2">
      <div className="flex items-start justify-between gap-3 sm:gap-5">
        <SegmentedHpBar
          label={playerLabel}
          hp={playerHp}
          maxHp={playerMaxHp}
          fillClass="bg-emerald-400"
          subText={playerSubText}
          subRatio={playerSubRatio}
          subFillClass={playerSubFillClass}
          align="left"
        />

        {centerBadgeText && (
          <div
            className={`hidden shrink-0 items-center rounded border px-2 py-1 font-mono text-[10px] font-bold tracking-wider sm:inline-flex ${CENTER_TONE_CLASSES[centerBadgeTone]}`}
          >
            {centerBadgeText}
          </div>
        )}

        <SegmentedHpBar
          label={bossLabel}
          hp={bossHp}
          maxHp={bossMaxHp}
          fillClass={bossFillClass}
          subText={bossSubText}
          subRatio={bossSubRatio}
          subFillClass={bossSubFillClass}
          align="right"
        />
      </div>

      {centerBadgeText && (
        <div className="flex justify-center sm:hidden">
          <span
            className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider ${CENTER_TONE_CLASSES[centerBadgeTone]}`}
          >
            {centerBadgeText}
          </span>
        </div>
      )}
    </div>
  );
}

interface EncounterWarningOverlayProps {
  active: boolean;
  subtitle?: string;
}

export function EncounterWarningOverlay({
  active,
  subtitle,
}: EncounterWarningOverlayProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const id = window.setTimeout(() => setVisible(false), 1200);
    return () => window.clearTimeout(id);
  }, [active]);

  if (!visible) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none absolute inset-x-0 top-10 z-20 flex justify-center px-3"
    >
      <div className="encounter-warning-banner flex items-center gap-2.5 rounded-md border border-red-500/80 bg-zinc-950/90 px-4 py-2 shadow-lg shadow-red-950/60">
        <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
        <div className="text-left">
          <div className="font-mono text-xs font-extrabold tracking-widest text-red-400">
            WARNING · BOSS ENCOUNTER
          </div>
          {subtitle && (
            <div className="font-mono text-[10px] text-amber-300">{subtitle}</div>
          )}
        </div>
      </div>
    </div>
  );
}
