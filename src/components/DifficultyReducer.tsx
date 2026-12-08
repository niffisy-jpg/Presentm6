import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Gauge, ShieldAlert, SlidersHorizontal, Sparkles } from 'lucide-react';

export interface DifficultyTierSpec {
  level: 1 | 2 | 3;
  title: string;
  effectSummary: string;
  hint?: string;
}

interface DifficultyReducerProps {
  currentTier: 0 | 1 | 2 | 3;
  tiers: [DifficultyTierSpec, DifficultyTierSpec, DifficultyTierSpec];
  onUnlockNextTier: (nextTier: 1 | 2 | 3) => void;
  assistContent?: ReactNode;
}

const STATUS_BY_LEVEL: Record<number, string> = {
  1: 'เปิดใช้คำใบ้และตัวช่วยขั้นที่ 1 แล้ว',
  2: 'เปิดใช้คำใบ้และตัวช่วยขั้นที่ 2 แล้ว',
  3: 'เปิดใช้คำใบ้และตัวช่วยขั้นที่ 3 (สูงสุด) แล้ว',
};

export function DifficultyReducer({
  currentTier,
  tiers,
  onUnlockNextTier,
  assistContent,
}: DifficultyReducerProps) {
  const [gateOpen, setGateOpen] = useState<boolean>(false);
  const [cooldown, setCooldown] = useState<number>(0);
  const [needlePos, setNeedlePos] = useState<number>(15);
  const [missCount, setMissCount] = useState<number>(0);
  const [gateFeedback, setGateFeedback] = useState<string>('');
  const dirRef = useRef<number>(1);

  const nextLevel = (currentTier < 3 ? currentTier + 1 : 3) as 1 | 2 | 3;
  const maxUnlocked = currentTier >= 3;

  useEffect(() => {
    if (!gateOpen || cooldown <= 0) return;
    const id = window.setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [gateOpen, cooldown]);

  // Oscillating Calibration Needle for Difficulty Gate
  useEffect(() => {
    if (!gateOpen) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const speed = prefersReduced ? 0.45 : 1.05 + nextLevel * 0.28;
    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setNeedlePos((prev) => {
        let next = prev + dirRef.current * speed * 90 * dt;
        if (next >= 96) {
          next = 96;
          dirRef.current = -1;
        } else if (next <= 4) {
          next = 4;
          dirRef.current = 1;
        }
        return next;
      });
      raf = window.requestAnimationFrame(step);
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [gateOpen, nextLevel]);

  const zoneWidth = Math.min(40, (nextLevel === 1 ? 28 : nextLevel === 2 ? 22 : 18) + missCount * 4);
  const zoneStart = 50 - zoneWidth / 2;
  const zoneEnd = 50 + zoneWidth / 2;

  const handleOpenGate = () => {
    if (maxUnlocked) return;
    if (gateOpen) {
      setGateOpen(false);
      return;
    }
    setCooldown(nextLevel === 1 ? 3 : nextLevel === 2 ? 5 : 7);
    setMissCount(0);
    setGateFeedback('');
    setGateOpen(true);
  };

  const handleLockCalibration = () => {
    if (cooldown > 0) {
      setGateFeedback(`รอระบบเตรียมพร้อมอีก ${cooldown} วินาทีก่อนกดล็อก`);
      return;
    }
    if (needlePos >= zoneStart && needlePos <= zoneEnd) {
      setGateOpen(false);
      setGateFeedback('');
      onUnlockNextTier(nextLevel);
    } else {
      setMissCount((m) => m + 1);
      setCooldown((c) => c + 2);
      setGateFeedback('ยังไม่อยู่ในโซนเป้าหมาย เพิ่มเวลา 2 วินาที และขยายโซนให้กว้างขึ้น');
    }
  };

  const difficultyLabel =
    currentTier === 0
      ? 'ระดับปกติ'
      : `คำใบ้และตัวช่วย: ขั้นที่ ${currentTier}/3`;

  return (
    <div className="mt-6 border-t border-zinc-800/80 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={maxUnlocked}
          onClick={handleOpenGate}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
            maxUnlocked
              ? 'border-zinc-800 bg-zinc-900/40 text-zinc-500 cursor-not-allowed'
              : 'border-orange-500/45 bg-orange-500/10 text-orange-300 hover:bg-orange-500/20 cursor-pointer'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {maxUnlocked
              ? 'เปิดคำใบ้ครบ 3 ขั้นแล้ว'
              : `ขอคำใบ้ / ลดความยาก (ขั้น ${nextLevel}/3)`}
          </span>
        </button>

        <div className="inline-flex items-center gap-2 font-mono text-xs text-zinc-400 tabular-nums">
          <Gauge className="h-3.5 w-3.5 text-orange-400 shrink-0" aria-hidden="true" />
          <span>{difficultyLabel}</span>
        </div>
      </div>

      {/* Interactive Calibration Gate */}
      {gateOpen && !maxUnlocked && (
        <div className="mt-4 space-y-3 rounded-xl border border-orange-500/40 bg-[#080A0D] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="inline-flex items-center gap-1.5 text-orange-400">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>ปลดล็อกคำใบ้และตัวช่วย ขั้น {nextLevel}/3</span>
            </span>
            <span className="tabular-nums text-zinc-300">
              {cooldown > 0 ? `รอเวลา ${cooldown}s` : 'พร้อมกดล็อก'}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-zinc-300 sm:text-sm">
            รอเวลาให้ครบแล้วกด{' '}
            <span className="font-semibold text-white">ล็อกเข็ม</span>{' '}
            ให้ตรงกับโซนสีส้มตรงกลาง เพื่อเปิด{' '}
            <span className="text-emerald-300">{tiers[nextLevel - 1].title}</span>{' '}
            ({tiers[nextLevel - 1].effectSummary})
          </p>

          {/* Oscillating Target Bar */}
          <div className="relative h-8 w-full overflow-hidden rounded-lg border border-zinc-700 bg-[#10141A]">
            <div
              className="absolute top-0 bottom-0 bg-orange-500/30 border-x border-orange-400"
              style={{ left: `${zoneStart}%`, width: `${zoneWidth}%` }}
            />
            <div
              className="absolute top-0 bottom-0 w-1.5 -translate-x-1/2 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
              style={{ left: `${needlePos}%` }}
            />
          </div>

          {gateFeedback && (
            <p role="alert" className="text-xs text-orange-400">
              {gateFeedback}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleLockCalibration}
              className="min-h-[42px] rounded-lg bg-orange-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-orange-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              ล็อกเข็ม
            </button>
            <button
              type="button"
              onClick={() => setGateOpen(false)}
              className="min-h-[42px] rounded-lg border border-zinc-700 px-4 py-2 text-xs text-zinc-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              ปิดหน้าต่างนี้
            </button>
          </div>
        </div>
      )}

      {/* Active Hints & Assist Readout */}
      {currentTier > 0 && (
        <div className="mt-4 space-y-2.5 rounded-xl border border-orange-500/30 bg-[#0D1015] p-4">
          <div className="flex items-center gap-2 text-xs font-mono text-orange-300">
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{STATUS_BY_LEVEL[currentTier]}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {tiers.slice(0, currentTier).map((tier) => (
              <div
                key={tier.level}
                className="rounded-lg border border-zinc-800 bg-[#080A0D] p-2.5 text-xs space-y-1"
              >
                <div className="font-mono font-semibold text-emerald-400">
                  {tier.title}
                </div>
                <div className="text-zinc-300">{tier.effectSummary}</div>
                {tier.hint && (
                  <div className="pt-1 border-t border-zinc-800/80 text-orange-200 leading-relaxed">
                    คำใบ้: {tier.hint}
                  </div>
                )}
              </div>
            ))}
          </div>
          {assistContent && <div className="pt-1">{assistContent}</div>}
        </div>
      )}
    </div>
  );
}
