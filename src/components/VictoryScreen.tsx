import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Gift, Info, RotateCcw, Trophy } from 'lucide-react';
import { TOTAL_STAGES, type AssistTier, type StageNumber, type VictoryPayload } from '../types';

interface VictoryScreenProps {
  payload: VictoryPayload | null;
  assistsUsed?: Partial<Record<StageNumber, AssistTier>>;
  overrideSteamKey?: string;
  onReset: () => void;
}

function computeVictoryRank(assistsUsed?: Partial<Record<StageNumber, AssistTier>>): {
  grade: string;
  label: string;
  totalAssistTiers: number;
  stagesAssisted: number;
  badgeStyle: string;
} {
  let totalAssistTiers = 0;
  let stagesAssisted = 0;
  if (assistsUsed) {
    for (let i = 1; i <= TOTAL_STAGES; i++) {
      const val = assistsUsed[i as StageNumber] ?? 0;
      if (val > 0) {
        totalAssistTiers += val;
        stagesAssisted += 1;
      }
    }
  }
  if (totalAssistTiers === 0) {
    return {
      grade: 'S+',
      label: 'PURE SKILL',
      totalAssistTiers,
      stagesAssisted,
      badgeStyle: 'border-amber-400/70 bg-amber-500/15 text-amber-300',
    };
  }
  if (totalAssistTiers <= 5) {
    return {
      grade: 'A',
      label: 'VETERAN CLEAR',
      totalAssistTiers,
      stagesAssisted,
      badgeStyle: 'border-emerald-400/70 bg-emerald-500/15 text-emerald-300',
    };
  }
  if (totalAssistTiers <= 15) {
    return {
      grade: 'B',
      label: 'TACTICAL CLEAR',
      totalAssistTiers,
      stagesAssisted,
      badgeStyle: 'border-cyan-400/70 bg-cyan-500/15 text-cyan-300',
    };
  }
  return {
    grade: 'C',
    label: 'SURVIVOR CLEAR',
    totalAssistTiers,
    stagesAssisted,
    badgeStyle: 'border-zinc-500/70 bg-zinc-800/70 text-zinc-200',
  };
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  color: string;
  size: number;
}

const FIREWORK_COLORS = [
  '#22C55E',
  '#F97316',
  '#FACC15',
  '#38BDF8',
  '#A78BFA',
];

export function VictoryScreen({
  payload,
  assistsUsed,
  overrideSteamKey,
  onReset,
}: VictoryScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const rank = computeVictoryRank(assistsUsed);
  const displaySteamKey = overrideSteamKey || payload?.steamKey || '';

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let particles: Particle[] = [];

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const spawnBurst = (cx?: number, cy?: number) => {
      const x = cx ?? Math.random() * canvas.width * 0.8 + canvas.width * 0.1;
      const y = cy ?? Math.random() * canvas.height * 0.45 + canvas.height * 0.08;
      const color = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
      const count = 42;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
        const speed = Math.random() * 4.2 + 1.5;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          color,
          size: Math.random() * 2.2 + 1.4,
        });
      }
    };

    spawnBurst(window.innerWidth * 0.28, window.innerHeight * 0.25);
    spawnBurst(window.innerWidth * 0.72, window.innerHeight * 0.22);

    const intervalId = window.setInterval(() => {
      if (particles.length < 240) spawnBurst();
    }, 1150);

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles = particles.filter((p) => p.alpha > 0.03);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.045;
        p.vx *= 0.985;
        p.alpha *= 0.976;
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      animId = window.requestAnimationFrame(render);
    };

    animId = window.requestAnimationFrame(render);

    return () => {
      window.clearInterval(intervalId);
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const handleCopyKey = async () => {
    if (!displaySteamKey) return;
    try {
      await navigator.clipboard.writeText(displaySteamKey);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  if (!payload) {
    return (
      <section className="rounded-xl border border-orange-500/40 bg-[#10141A] p-6 text-center space-y-4">
        <h1 className="text-xl font-bold text-orange-400">
          ไม่สามารถถอดรหัสของขวัญได้
        </h1>
        <p className="text-sm text-zinc-300">
          รหัสจากทั้ง {TOTAL_STAGES} ด่านไม่ตรงกับกุญแจ AES หรือข้อมูลในเครื่องถูกล้างไป กรุณากดเริ่มเล่นใหม่เพื่อเล่นอีกครั้ง
        </p>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>เริ่มเล่นใหม่</span>
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby="victory-title" className="relative space-y-6">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-20 h-full w-full"
      />

      <div className="relative z-10 rounded-xl border border-emerald-500/40 bg-[#10141A] p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-emerald-400">
              <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>ผ่านครบ {TOTAL_STAGES} ด่าน</span>
              <span aria-hidden="true">·</span>
              <span className="text-zinc-400">ถอดรหัสของขวัญสำเร็จ</span>
            </div>

            <h1
              id="victory-title"
              className="text-2xl font-bold tracking-tight text-white sm:text-4xl"
              style={{ textWrap: 'balance' }}
            >
              ยินดีด้วย! คุณผ่านครบทั้ง {TOTAL_STAGES} ด่านแล้ว
            </h1>

            <p className="text-sm font-mono text-orange-300">
              {payload.senderTag === 'Game Outside Game'
                ? 'Take Your Gift'
                : payload.senderTag || 'Take Your Gift'}
            </p>
          </div>

          <div
            className={`shrink-0 rounded-xl border px-4 py-3 text-center font-mono ${rank.badgeStyle}`}
          >
            <div className="text-[10px] tracking-widest opacity-85">VICTORY RANK</div>
            <div className="text-2xl font-extrabold tracking-tight tabular-nums">
              {rank.grade} · {rank.label}
            </div>
            <div className="mt-0.5 text-[11px] opacity-85 tabular-nums">
              ใช้ตัวช่วยรวม {rank.totalAssistTiers} ขั้น ({rank.stagesAssisted}/{TOTAL_STAGES} ด่าน)
            </div>
          </div>
        </div>

        <div className="mt-6 rounded-lg border border-zinc-800 bg-[#080A0D] p-5 sm:p-6">
          <p className="whitespace-pre-line text-base leading-relaxed text-zinc-200">
            {payload.victoryMessage}
          </p>
        </div>

        <div className="mt-6 rounded-xl border border-emerald-500/50 bg-[#080A0D] p-5 sm:p-6">
          <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
            <Gift className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>ของขวัญของคุณ · STEAM PRODUCT KEY</span>
          </div>

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="overflow-x-auto rounded-lg border border-zinc-800 bg-[#10141A] px-4 py-3 font-mono text-lg font-bold tracking-widest text-emerald-300 sm:text-xl">
              {displaySteamKey}
            </div>

            <button
              type="button"
              onClick={() => void handleCopyKey()}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>คัดลอกโค้ดแล้ว!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>คัดลอก Steam Key</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-zinc-800 bg-[#080A0D] p-4 space-y-2">
            <h2 className="text-sm font-semibold text-white">วิธีเติมโค้ดรับเกมบน Steam</h2>
            <ol className="list-decimal list-inside space-y-1 text-sm text-zinc-300 leading-relaxed">
              <li>เปิดโปรแกรม Steam บนคอมพิวเตอร์</li>
              <li>คลิกเมนู <span className="font-mono text-emerald-300">Games</span> ที่แถบด้านบนซ้าย</li>
              <li>เลือก <span className="font-mono text-emerald-300">Activate a Product on Steam...</span></li>
              <li>วาง Steam Key ด้านบนแล้วกดยืนยันเพื่อรับเกมเข้าคลัง</li>
            </ol>
          </div>

          <div className="rounded-lg border border-orange-500/30 bg-orange-500/5 p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-orange-300">
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>หมายเหตุสำหรับคนมีเกมนี้แล้ว</span>
            </div>
            <p className="text-sm leading-relaxed text-zinc-300">
              ถ้ามีเกมนี้แล้ว โค้ดยังไม่ถูกใช้งาน สามารถส่งต่อหรือแลกกับเพื่อนได้ (รหัสจะถูกใช้ต่อเมื่อกด Activate บนบัญชีที่ยังไม่มีเกมเท่านั้น)
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
