import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Gamepad2,
  Heart,
  Play,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import {
  MORSE_MAP,
  MorseAudioPlayer,
  decodeUnitsToVisualGroups,
} from '../utils/morse';
import { normalizeAnswer, verifyAnswer } from '../utils/crypto';
import { DifficultyReducer } from './DifficultyReducer';

interface Stage1MorseProps {
  stage1Hash: string;
  morseUnits: number[];
  isSolved: boolean;
  savedAnswer?: string;
  onSolved: (answer: string) => void;
  onGoNext: () => void;
}

interface Obstacle {
  x: number;
  kind: 'SPIKE' | 'LASER_HIGH';
  w: number;
  h: number;
}

interface SignalOrb {
  x: number;
  y: number;
  collected: boolean;
  groupText: string;
}

const CANVAS_W = 680;
const CANVAS_H = 300;
const GROUND_Y = 252;

const SPEED_OPTIONS = [
  { label: 'ช้า 0.6x', value: 0.6 },
  { label: 'ปกติ 1.0x', value: 1.0 },
  { label: 'เร็ว 1.4x', value: 1.4 },
];

function playOrbPing(freq: number, dur = 0.08) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
    window.setTimeout(() => void ctx.close(), (dur + 0.06) * 1000);
  } catch {
    // Ignore audio errors
  }
}

export function Stage1Morse({
  stage1Hash,
  morseUnits,
  isSolved,
  savedAnswer,
  onSolved,
  onGoNext,
}: Stage1MorseProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playerRef = useRef<MorseAudioPlayer | null>(null);

  const [assistTier, setAssistTier] = useState<0 | 1 | 2 | 3>(0);
  const [gameStatus, setGameStatus] = useState<'READY' | 'PLAYING' | 'LOST' | 'WON'>(
    isSolved ? 'WON' : 'READY',
  );
  const [hpDisplay, setHpDisplay] = useState<number>(3);
  const [capturedGroups, setCapturedGroups] = useState<string[]>([]);
  const [speed, setSpeed] = useState<number>(1.0);
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
  const [answer, setAnswer] = useState<string>(savedAnswer ?? '');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const visualGroups = useMemo(
    () => decodeUnitsToVisualGroups(morseUnits).filter((g) => g !== '/'),
    [morseUnits],
  );

  const assistTierRef = useRef(assistTier);
  assistTierRef.current = assistTier;

  const simRef = useRef({
    status: (isSolved ? 'WON' : 'READY') as 'READY' | 'PLAYING' | 'LOST' | 'WON',
    py: GROUND_Y,
    vy: 0,
    jumpsLeft: 2,
    duckTimer: 0,
    invuln: 0,
    hp: 3,
    maxHp: 3,
    scrollX: 0,
    spawnIdx: 0,
    orbIdx: 0,
    obstacles: [] as Obstacle[],
    orbs: [] as SignalOrb[],
    captured: [] as string[],
    nextObsDist: 260,
    nextOrbDist: 170,
  });

  useEffect(() => {
    playerRef.current = new MorseAudioPlayer();
    return () => {
      playerRef.current?.stop();
    };
  }, []);

  const handlePlayMorse = useCallback(() => {
    if (!playerRef.current) return;
    setIsPlayingAudio(true);
    playerRef.current.play(
      morseUnits,
      speed,
      () => {},
      () => setIsPlayingAudio(false),
    );
  }, [morseUnits, speed]);

  const handleStopMorse = () => {
    playerRef.current?.stop();
    setIsPlayingAudio(false);
  };

  const resetRunner = useCallback(() => {
    const s = simRef.current;
    const tier = assistTierRef.current;
    const maxHp = tier >= 1 ? 5 : 3;
    s.status = 'PLAYING';
    s.py = GROUND_Y;
    s.vy = 0;
    s.jumpsLeft = 2;
    s.duckTimer = 0;
    s.invuln = 0.6;
    s.hp = maxHp;
    s.maxHp = maxHp;
    s.scrollX = 0;
    s.spawnIdx = 0;
    s.orbIdx = 0;
    s.obstacles = [];
    s.orbs = [];
    s.captured = [];
    s.nextObsDist = 280;
    s.nextOrbDist = 160;
    setHpDisplay(maxHp);
    setCapturedGroups([]);
    setGameStatus('PLAYING');
  }, []);

  const doJump = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING') return;
    if (s.jumpsLeft > 0) {
      s.vy = -515;
      s.jumpsLeft -= 1;
      s.duckTimer = 0;
      playOrbPing(560, 0.05);
    }
  }, []);

  const doDuck = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING') return;
    s.duckTimer = 0.65;
    if (s.py < GROUND_Y) {
      s.vy = Math.max(s.vy, 380);
    }
    playOrbPing(310, 0.04);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (simRef.current.status !== 'PLAYING') return;
      if (['ArrowUp', 'Space', 'KeyW'].includes(e.code)) {
        e.preventDefault();
        doJump();
      } else if (['ArrowDown', 'KeyS'].includes(e.code)) {
        e.preventDefault();
        doDuck();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doJump, doDuck]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.035, (now - lastTime) / 1000);
      lastTime = now;
      const s = simRef.current;
      const tier = assistTierRef.current;

      if (s.status === 'PLAYING') {
        const baseSpeed = tier >= 2 ? 205 : 295;
        s.scrollX += baseSpeed * dt;
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (s.duckTimer > 0) s.duckTimer = Math.max(0, s.duckTimer - dt);

        // Gravity & Jump Physics
        s.vy += 1320 * dt;
        s.py += s.vy * dt;
        if (s.py >= GROUND_Y) {
          s.py = GROUND_Y;
          s.vy = 0;
          s.jumpsLeft = 2;
        }

        // Spawn Obstacles (keep clear spacing from freshly spawned orbs)
        s.nextObsDist -= baseSpeed * dt;
        if (s.nextObsDist <= 0) {
          const isLaser = s.spawnIdx % 3 === 1;
          const spawnX = CANVAS_W + 30;
          const tooCloseToOrb = s.orbs.some((o) => Math.abs(o.x - spawnX) < 88);
          if (!tooCloseToOrb) {
            s.obstacles.push({
              x: spawnX,
              kind: isLaser ? 'LASER_HIGH' : 'SPIKE',
              w: isLaser ? 46 : 24,
              h: isLaser ? 54 : 36,
            });
            s.spawnIdx += 1;
            s.nextObsDist = tier >= 2 ? 275 + Math.random() * 120 : 215 + Math.random() * 110;
          } else {
            s.nextObsDist = 70;
          }
        }

        // Spawn Morse Signal Orbs until all groups queued
        s.nextOrbDist -= baseSpeed * dt;
        if (s.nextOrbDist <= 0 && s.orbIdx < visualGroups.length) {
          const highArc = s.orbIdx % 2 === 1;
          let orbX = CANVAS_W + 40;
          if (s.obstacles.some((ob) => Math.abs(ob.x - orbX) < 85)) {
            orbX += 95;
          }
          s.orbs.push({
            x: orbX,
            y: highArc ? GROUND_Y - 84 : GROUND_Y - 26,
            collected: false,
            groupText: visualGroups[s.orbIdx],
          });
          s.orbIdx += 1;
          s.nextOrbDist = 315;
        }

        const playerH = s.duckTimer > 0 ? 18 : 34;
        const playerX = 96;
        const playerTop = s.py - playerH;
        const playerBottom = s.py;

        // Update Obstacles & Collision
        for (const ob of s.obstacles) {
          ob.x -= baseSpeed * dt;
          const obTop = ob.kind === 'LASER_HIGH' ? GROUND_Y - 76 : GROUND_Y - ob.h;
          const obBottom = ob.kind === 'LASER_HIGH' ? GROUND_Y - 24 : GROUND_Y;
          const overlapX = playerX + 14 > ob.x && playerX - 14 < ob.x + ob.w;
          const overlapY = playerBottom > obTop + 4 && playerTop < obBottom - 4;

          if (overlapX && overlapY && s.invuln <= 0 && tier < 3) {
            s.hp -= 1;
            s.invuln = 1.05;
            setHpDisplay(s.hp);
            playOrbPing(160, 0.14);
            if (s.hp <= 0) {
              s.status = 'LOST';
              setGameStatus('LOST');
            }
          }
        }
        s.obstacles = s.obstacles.filter((o) => o.x + o.w > -40);

        // Update & Collect Orbs
        for (const orb of s.orbs) {
          orb.x -= baseSpeed * dt;
          // Tier 2 Magnet pulls nearby orbs gently toward player
          if (tier >= 2 && !orb.collected && Math.hypot(orb.x - playerX, orb.y - (s.py - 16)) < 170) {
            orb.x += (playerX - orb.x) * 6 * dt;
            orb.y += (s.py - 16 - orb.y) * 6 * dt;
          }
          if (
            !orb.collected &&
            Math.hypot(orb.x - playerX, orb.y - (s.py - playerH / 2)) < 30
          ) {
            orb.collected = true;
            s.captured = [...s.captured, orb.groupText];
            setCapturedGroups(s.captured);
            playOrbPing(780, 0.08);
            if (s.captured.length >= visualGroups.length) {
              s.status = 'WON';
              setGameStatus('WON');
              playOrbPing(1046, 0.22);
            }
          }
        }
        s.orbs = s.orbs.filter((o) => !o.collected && o.x > -40);
        // Re-queue missed orbs so player can never soft-lock!
        if (
          s.status === 'PLAYING' &&
          s.orbs.length === 0 &&
          s.orbIdx >= visualGroups.length &&
          s.captured.length < visualGroups.length
        ) {
          const remaining = visualGroups.slice(s.captured.length);
          remaining.forEach((grp, idx) => {
            s.orbs.push({
              x: CANVAS_W + 140 + idx * 240,
              y: idx % 2 === 0 ? GROUND_Y - 26 : GROUND_Y - 82,
              collected: false,
              groupText: grp,
            });
          });
        }
      }

      // Render Track
      ctx.fillStyle = '#07090C';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Parallax Neon Grid Floor
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.12)';
      ctx.lineWidth = 1;
      const offset = s.scrollX % 48;
      for (let x = -offset; x < CANVAS_W; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, GROUND_Y);
        ctx.lineTo(x - 36, CANVAS_H);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y);
      ctx.lineTo(CANVAS_W, GROUND_Y);
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Obstacles
      for (const ob of s.obstacles) {
        if (ob.kind === 'SPIKE') {
          ctx.fillStyle = '#EF4444';
          ctx.beginPath();
          ctx.moveTo(ob.x, GROUND_Y);
          ctx.lineTo(ob.x + ob.w / 2, GROUND_Y - ob.h);
          ctx.lineTo(ob.x + ob.w, GROUND_Y);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.3)';
          ctx.fillRect(ob.x, GROUND_Y - 76, ob.w, 52);
          ctx.strokeStyle = '#F97316';
          ctx.lineWidth = 2;
          ctx.strokeRect(ob.x, GROUND_Y - 76, ob.w, 52);
        }
      }

      // Morse Signal Orbs
      for (const orb of s.orbs) {
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, 14, 0, Math.PI * 2);
        ctx.fillStyle = '#38BDF8';
        ctx.fill();
        ctx.strokeStyle = '#ECFDF5';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#E0F2FE';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(orb.groupText, orb.x, orb.y - 20);
      }

      // Player Runner Drone
      const pH = s.duckTimer > 0 ? 18 : 34;
      const blink = s.invuln > 0 && Math.floor(now / 60) % 2 === 0;
      ctx.fillStyle = tier >= 3 ? '#FACC15' : blink ? 'rgba(34,197,94,0.4)' : '#22C55E';
      ctx.fillRect(82, s.py - pH, 28, pH);
      ctx.strokeStyle = '#ECFDF5';
      ctx.lineWidth = 2;
      ctx.strokeRect(82, s.py - pH, 28, pH);

      animId = window.requestAnimationFrame(tick);
    };

    animId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(animId);
  }, [visualGroups]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeAnswer(answer);
    if (!clean) {
      setErrorMsg('ยังไม่ได้กรอกคำตอบเลย เล่นเกมเก็บคลื่น Morse ให้ครบแล้วถอดรหัสก่อนนะ');
      return;
    }
    if (verifyAnswer(clean, stage1Hash)) {
      setErrorMsg('');
      handleStopMorse();
      onSolved(clean);
    } else {
      setErrorMsg('รหัสยังไม่ถูก! ฟังเสียงหรือดูชุดจุด-ขีดที่เก็บได้ใหม่นะ');
    }
  };

  return (
    <section aria-labelledby="stage1-title" className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ 1 จาก 8</span>
          <span aria-hidden="true">·</span>
          <span>เกม 2D Cyber Runner · Audio Morse Intercept</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-medium">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1
          id="stage1-title"
          className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
          style={{ textWrap: 'balance' }}
        >
          วิ่งเก็บสัญญาณ Morse 2 มิติ (Signal Runner 2D)
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
          กระโดดหลบสิ่งกีดขวางและสไลด์ลอดลำแสงเพื่อเก็บก้อนสัญญาณสีฟ้าทั้ง{' '}
          <span className="font-mono font-semibold text-white">{visualGroups.length} ชุด</span>{' '}
          ให้ครบ จากนั้นฟังเสียงหรือเทียบจุด-ขีดที่เก็บได้แล้วถอดเป็นคำภาษาอังกฤษตัวพิมพ์ใหญ่
        </p>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-5">
        {/* Compact Game HUD */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] px-4 py-2.5 text-xs font-mono">
          <span className="inline-flex items-center gap-1.5 text-zinc-200 tabular-nums">
            <Heart className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />
            <span>เกราะ: {hpDisplay}/{assistTier >= 1 ? 5 : 3}</span>
          </span>
          <span className="text-sky-300 tabular-nums">
            สัญญาณที่เก็บได้: {gameStatus === 'WON' ? visualGroups.length : capturedGroups.length}/{visualGroups.length}
          </span>
          {gameStatus === 'PLAYING' && (
            <button
              type="button"
              onClick={resetRunner}
              className="inline-flex items-center gap-1 rounded border border-zinc-700 px-2.5 py-1 text-zinc-300 hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>เริ่มใหม่</span>
            </button>
          )}
        </div>

        {/* 2D Runner Viewport */}
        <div className="relative flex min-h-[215px] items-center justify-center overflow-hidden rounded-lg border border-zinc-800 bg-[#07090C] sm:min-h-0">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerDown={(e) => {
              e.preventDefault();
              doJump();
            }}
            onContextMenu={(e) => e.preventDefault()}
            style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
            className="block h-auto w-full aspect-[680/300] select-none cursor-pointer"
          />

          {gameStatus === 'READY' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 overflow-y-auto bg-[#07090C]/90 p-3 text-center sm:gap-4 sm:p-6">
              <Gamepad2 className="hidden h-9 w-9 text-emerald-400 sm:block" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-base font-bold text-white sm:text-lg">
                  พร้อมเริ่มวิ่งเก็บสัญญาณ Morse หรือยัง?
                </h2>
                <p className="hidden max-w-md text-xs text-zinc-300 sm:block">
                  คอม: กด W / ลูกศรขึ้น / Space เพื่อกระโดด (กดซ้ำได้ 2 จังหวะ) · S / ลง เพื่อสไลด์
                </p>
                <p className="text-xs text-zinc-300 sm:hidden">
                  ใช้ปุ่ม กระโดด / สไลด์ ด้านล่าง หรือแตะจอกระโดด
                </p>
              </div>
              <button
                type="button"
                onClick={resetRunner}
                className="min-h-[44px] rounded-lg bg-emerald-500 px-6 py-2 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
              >
                เริ่มวิ่งเก็บสัญญาณ
              </button>
            </div>
          )}

          {gameStatus === 'LOST' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 overflow-y-auto bg-[#07090C]/92 p-3 text-center sm:gap-4 sm:p-6">
              <div className="text-lg font-bold text-red-400 sm:text-xl">พลังเกราะหมดแล้ว</div>
              <p className="text-xs text-zinc-300">ลองวิ่งใหม่ หรือกด &quot;ขอคำใบ้ / ลดความยาก&quot; ด้านล่างได้</p>
              <button
                type="button"
                onClick={resetRunner}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-orange-500 px-5 py-2 text-sm font-semibold text-zinc-950 hover:bg-orange-400 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>วิ่งใหม่อีกครั้ง</span>
              </button>
            </div>
          )}

          {gameStatus === 'WON' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-[#07090C]/94 p-3 text-center sm:gap-3 sm:p-5">
              <div className="text-[11px] font-mono text-emerald-400">SIGNAL CAPTURED 100%</div>
              <h2 className="text-base font-bold text-white sm:text-xl">
                ดักจับคลื่น Morse ครบทุกตัวอักษรแล้ว!
              </h2>
              <div className="flex flex-wrap justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-[#080A0D] p-2 font-mono text-xs text-emerald-300 sm:gap-2 sm:p-3 sm:text-base">
                {visualGroups.map((g, i) => (
                  <span key={i} className="rounded border border-zinc-800 px-2 py-0.5">
                    {g}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={resetRunner}
                className="min-h-[38px] rounded-lg border border-zinc-700 px-4 py-1.5 text-xs text-zinc-200 hover:text-white cursor-pointer"
              >
                เล่นอีกรอบ
              </button>
            </div>
          )}
        </div>

        {/* Touch & Audio Controls */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid grid-cols-2 gap-2.5 sm:w-64">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                doJump();
              }}
              onContextMenu={(e) => e.preventDefault()}
              style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
              className="inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-3 text-sm font-semibold text-emerald-300 select-none active:scale-[0.98] cursor-pointer"
            >
              <ArrowUp className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>กระโดด (x2)</span>
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                doDuck();
              }}
              onContextMenu={(e) => e.preventDefault()}
              style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
              className="inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl border border-sky-500/50 bg-sky-500/15 px-3 text-sm font-semibold text-sky-300 select-none active:scale-[0.98] cursor-pointer"
            >
              <ArrowDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>สไลด์หลบ</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isPlayingAudio ? (
              <button
                type="button"
                onClick={handlePlayMorse}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-200 hover:border-emerald-500/60 cursor-pointer"
              >
                <Volume2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>ฟังเสียง Morse เต็ม</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopMorse}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-xs font-semibold text-zinc-950 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
                <span>หยุดเสียง</span>
              </button>
            )}

            <div className="flex gap-1 rounded-lg border border-zinc-800 bg-[#080A0D] p-1">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setSpeed(opt.value);
                    if (isPlayingAudio) handleStopMorse();
                  }}
                  className={`min-h-[36px] rounded px-2.5 text-xs font-mono cursor-pointer ${
                    speed === opt.value
                      ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Captured Live Letters Preview */}
        {capturedGroups.length > 0 && gameStatus !== 'WON' && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-800 bg-[#080A0D] p-3 font-mono text-xs text-sky-300">
            <span className="text-zinc-400">คลื่นที่ดักจับแล้ว:</span>
            {capturedGroups.map((g, i) => (
              <span key={i} className="rounded border border-zinc-700 px-2 py-0.5">
                {g}
              </span>
            ))}
          </div>
        )}

        {/* Answer Submission Form */}
        <form onSubmit={handleSubmit} className="border-t border-zinc-800/80 pt-5">
          <label htmlFor="stage1-input" className="block text-sm font-medium text-zinc-200">
            กรอกคำตอบภาษาอังกฤษที่ถอดรหัสได้จากสัญญาณ Morse
          </label>
          <div className="mt-2.5 flex flex-col gap-3 sm:flex-row">
            <input
              id="stage1-input"
              type="text"
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value.toUpperCase());
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="พิมพ์คำตอบตัวพิมพ์ใหญ่..."
              autoComplete="off"
              spellCheck={false}
              className="min-h-[48px] flex-1 rounded-lg border border-zinc-700 bg-[#080A0D] px-4 py-2.5 font-mono text-base uppercase tracking-wider text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
            <button
              type="submit"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>ตรวจคำตอบ</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          </div>

          {errorMsg && (
            <p role="alert" className="mt-3 flex items-center gap-2 text-sm text-orange-400">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </p>
          )}

          {isSolved && (
            <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2 text-sm font-medium text-emerald-300">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>ผ่านด่านที่ 1 แล้ว! ปลดล็อกด่านสแกนห้องมืด 3D</span>
              </div>
              <button
                type="button"
                onClick={onGoNext}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ไปด่านที่ 2 (3D)</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}
        </form>

        {/* 3-Tier Difficulty Reducer */}
        <DifficultyReducer
          currentTier={assistTier}
          onUnlockNextTier={(next) => {
            setAssistTier(next);
            if (next === 1 && simRef.current.status === 'PLAYING') {
              simRef.current.maxHp = 5;
              simRef.current.hp = Math.min(5, simRef.current.hp + 2);
              setHpDisplay(simRef.current.hp);
            }
          }}
          tiers={[
            {
              level: 1,
              title: 'ขั้น 1 · เพิ่มเกราะโดรน',
              effectSummary: 'เพิ่มพลังชีวิตเป็น 5/5 ช่อง ทนการชนได้มากขึ้น',
              hint: `รหัสนี้มีทั้งหมด ${visualGroups.length} ตัวอักษร เรียงตามลำดับก้อนสัญญาณที่เก็บได้`,
            },
            {
              level: 2,
              title: 'ขั้น 2 · สโลว์ + แม่เหล็ก',
              effectSummary: 'ลดความเร็วสิ่งกีดขวาง 30% และดูดก้อนสัญญาณเข้าตัวอัตโนมัติ',
              hint: 'เสียงสั้น 1 จังหวะ = จุด (.) · เสียงยาว 3 จังหวะ = ขีด (-)',
            },
            {
              level: 3,
              title: 'ขั้น 3 · โหมดอมตะ + ตาราง Morse',
              effectSummary: 'ไม่เสียพลังเมื่อชนสิ่งกีดขวาง + เปิดตารางเทียบ A-Z และ 0-9',
              hint: 'นำกลุ่มจุด-ขีดแต่ละก้อนไปเทียบกับตารางด้านล่างทีละตัวตามลำดับ',
            },
          ]}
          assistContent={
            assistTier >= 3 ? (
              <details className="rounded-lg border border-zinc-800 bg-[#080A0D] p-3 text-xs text-zinc-300">
                <summary className="cursor-pointer font-mono font-semibold text-emerald-400">
                  ตารางเทียบรหัส Morse (ตัวช่วยขั้น 3)
                </summary>
                <div className="mt-2.5 grid grid-cols-3 gap-1.5 font-mono sm:grid-cols-6">
                  {Object.entries(MORSE_MAP).map(([char, code]) => (
                    <div
                      key={char}
                      className="flex justify-between rounded border border-zinc-800 px-2 py-1"
                    >
                      <span className="text-white">{char}</span>
                      <span className="text-emerald-400">
                        {code.replace(/\./g, '·').replace(/-/g, '—')}
                      </span>
                    </div>
                  ))}
                </div>
              </details>
            ) : undefined
          }
        />
      </div>
    </section>
  );
}
