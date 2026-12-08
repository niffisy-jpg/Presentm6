import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Compass,
  Heart,
  Plane,
  RotateCcw,
} from 'lucide-react';
import { normalizeAnswer, verifyAnswer } from '../utils/crypto';
import { DifficultyReducer } from './DifficultyReducer';

interface Stage7ShiftFlightProps {
  stage7Hash: string;
  cipherText: string;
  isSolved: boolean;
  savedAnswer?: string;
  onSolved: (answer: string) => void;
  onGoNext: () => void;
}

const CANVAS_W = 680;
const CANVAS_H = 320;
const PLAYER_X = 115;

interface Pillar {
  x: number;
  gapY: number;
  gapH: number;
  passed: boolean;
}

interface GatePair {
  x: number;
  topChar: string;
  bottomChar: string;
  correctTop: boolean;
  resolved: boolean;
}

function decodeShift13Char(ch: string): string {
  const code = ch.charCodeAt(0);
  if (code < 65 || code > 90) return ch;
  return String.fromCharCode(((code - 65 + 13) % 26) + 65);
}

function playFlightCue(ok: boolean) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = ok ? 'triangle' : 'sawtooth';
    osc.frequency.value = ok ? 680 : 185;
    gain.gain.setValueAtTime(0.11, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.14);
    window.setTimeout(() => void ctx.close(), 190);
  } catch {
    // Ignore audio error
  }
}

export function Stage7ShiftFlight({
  stage7Hash,
  cipherText,
  isSolved,
  savedAnswer,
  onSolved,
  onGoNext,
}: Stage7ShiftFlightProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [assistTier, setAssistTier] = useState<0 | 1 | 2 | 3>(0);
  const [gameStatus, setGameStatus] = useState<'READY' | 'PLAYING' | 'WON' | 'LOST'>('READY');
  const [sectorIdx, setSectorIdx] = useState<number>(0);
  const [hpDisplay, setHpDisplay] = useState<number>(3);
  const [capturedChars, setCapturedChars] = useState<string[]>([]);

  const [answer, setAnswer] = useState<string>(savedAnswer ?? '');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const assistRef = useRef(assistTier);
  assistRef.current = assistTier;

  const simRef = useRef({
    status: 'READY' as 'READY' | 'PLAYING' | 'WON' | 'LOST',
    py: CANVAS_H / 2,
    vy: 0,
    hp: 3,
    invuln: 0,
    thrust: false,
    sector: 0,
    captured: [] as string[],
    pillars: [] as Pillar[],
    gate: null as GatePair | null,
  });

  const buildSector = useCallback(
    (sIdx: number) => {
      const s = simRef.current;
      const tier = assistRef.current;
      const gapH = tier >= 1 ? 142 : 116;
      s.pillars = [
        { x: CANVAS_W + 70, gapY: 96 + Math.random() * 124, gapH, passed: false },
        { x: CANVAS_W + 310, gapY: 96 + Math.random() * 124, gapH, passed: false },
      ];

      const encChar = cipherText[sIdx] ?? 'A';
      const trueDec = decodeShift13Char(encChar);
      const decoyPool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter((c) => c !== trueDec);
      const decoy = decoyPool[Math.floor(Math.random() * decoyPool.length)];
      const correctTop = Math.random() > 0.5;

      s.gate = {
        x: CANVAS_W + 555,
        topChar: correctTop ? trueDec : decoy,
        bottomChar: correctTop ? decoy : trueDec,
        correctTop,
        resolved: false,
      };
    },
    [cipherText],
  );

  const startGame = useCallback(() => {
    const s = simRef.current;
    const maxHp = assistRef.current >= 2 ? 6 : 3;
    s.status = 'PLAYING';
    s.py = CANVAS_H / 2;
    s.vy = 0;
    s.hp = maxHp;
    s.invuln = 0.8;
    s.sector = 0;
    s.captured = [];
    buildSector(0);
    setHpDisplay(maxHp);
    setSectorIdx(0);
    setCapturedChars([]);
    setGameStatus('PLAYING');
  }, [buildSector]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ['Space', 'KeyW', 'ArrowUp'].includes(e.code) &&
        simRef.current.status === 'PLAYING'
      ) {
        e.preventDefault();
        simRef.current.thrust = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (['Space', 'KeyW', 'ArrowUp'].includes(e.code)) {
        simRef.current.thrust = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.035, (now - lastTime) / 1000);
      lastTime = now;

      const s = simRef.current;
      const tier = assistRef.current;

      if (s.status === 'PLAYING') {
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);

        // Smooth responsive gravity / jetpack control
        const gravity = 520;
        const lift = -1080;
        s.vy += (s.thrust ? lift : gravity) * dt;
        s.vy = Math.max(-230, Math.min(240, s.vy));
        s.py += s.vy * dt;

        // Ceiling / Floor collision
        if (s.py < 18 || s.py > CANVAS_H - 18) {
          s.py = Math.max(18, Math.min(CANVAS_H - 18, s.py));
          s.vy = 0;
          if (tier < 3 && s.invuln <= 0) {
            s.hp -= 1;
            s.invuln = 0.9;
            playFlightCue(false);
            setHpDisplay(s.hp);
            if (s.hp <= 0) {
              s.status = 'LOST';
              setGameStatus('LOST');
            }
          }
        }

        const scrollSpeed = (tier >= 1 ? 145 : 205) + s.sector * 5;

        // Move Pillars
        for (const p of s.pillars) {
          p.x -= scrollSpeed * dt;
          if (
            !p.passed &&
            s.invuln <= 0 &&
            tier < 3 &&
            Math.abs(PLAYER_X - p.x) < 23 &&
            (s.py - 11 < p.gapY - p.gapH / 2 || s.py + 11 > p.gapY + p.gapH / 2)
          ) {
            p.passed = true;
            s.hp -= 1;
            s.invuln = 0.95;
            playFlightCue(false);
            setHpDisplay(s.hp);
            if (s.hp <= 0) {
              s.status = 'LOST';
              setGameStatus('LOST');
            }
          }
          if (p.x < PLAYER_X - 30) p.passed = true;
        }

        // Move Cipher Gate
        if (s.gate && s.status === 'PLAYING') {
          s.gate.x -= scrollSpeed * dt;
          if (!s.gate.resolved && Math.abs(s.gate.x - PLAYER_X) < 22) {
            s.gate.resolved = true;
            const tookTop = s.py < CANVAS_H / 2;
            const choseCorrect = tookTop === s.gate.correctTop;
            if (choseCorrect) {
              playFlightCue(true);
              const decoded = tookTop ? s.gate.topChar : s.gate.bottomChar;
              s.captured = [...s.captured, decoded];
              setCapturedChars([...s.captured]);
              if (s.sector + 1 >= cipherText.length) {
                s.status = 'WON';
                setGameStatus('WON');
              } else {
                s.sector += 1;
                setSectorIdx(s.sector);
                buildSector(s.sector);
              }
            } else {
              playFlightCue(false);
              if (tier < 3) {
                s.hp -= 1;
                s.invuln = 0.9;
                setHpDisplay(s.hp);
              }
              if (s.hp <= 0) {
                s.status = 'LOST';
                setGameStatus('LOST');
              } else {
                buildSector(s.sector);
              }
            }
          }
        }
      }

      // Render Neutral Cyber Horizon Background
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      grad.addColorStop(0, '#070B10');
      grad.addColorStop(1, '#081216');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Subtle horizon divider
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(0, CANVAS_H / 2);
      ctx.lineTo(CANVAS_W, CANVAS_H / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw Pillars
      for (const p of s.pillars) {
        const topH = Math.max(0, p.gapY - p.gapH / 2);
        const botY = p.gapY + p.gapH / 2;
        ctx.fillStyle = '#0F766E';
        ctx.fillRect(p.x - 16, 0, 32, topH);
        ctx.fillStyle = '#0369A1';
        ctx.fillRect(p.x - 16, botY, 32, CANVAS_H - botY);
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(p.x - 16, 0, 32, topH);
        ctx.strokeRect(p.x - 16, botY, 32, CANVAS_H - botY);
      }

      // Draw Dual Cipher Gate (Distinct Upper/Lower Bands)
      if (s.gate) {
        const gx = s.gate.x;
        const topHighlight = tier >= 3 && s.gate.correctTop;
        const botHighlight = tier >= 3 && !s.gate.correctTop;

        // Top Gate Box (Emerald)
        ctx.fillStyle = topHighlight ? 'rgba(250, 204, 21, 0.24)' : 'rgba(34, 197, 94, 0.18)';
        ctx.fillRect(gx - 28, 16, 56, CANVAS_H / 2 - 26);
        ctx.strokeStyle = topHighlight ? '#FACC15' : '#22C55E';
        ctx.lineWidth = topHighlight ? 3 : 2;
        ctx.strokeRect(gx - 28, 16, 56, CANVAS_H / 2 - 26);

        // Bottom Gate Box (Sky/Amber)
        ctx.fillStyle = botHighlight ? 'rgba(250, 204, 21, 0.24)' : 'rgba(56, 189, 248, 0.18)';
        ctx.fillRect(gx - 28, CANVAS_H / 2 + 10, 56, CANVAS_H / 2 - 26);
        ctx.strokeStyle = botHighlight ? '#FACC15' : '#38BDF8';
        ctx.lineWidth = botHighlight ? 3 : 2;
        ctx.strokeRect(gx - 28, CANVAS_H / 2 + 10, 56, CANVAS_H / 2 - 26);

        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#86EFAC';
        ctx.fillText('TOP', gx, 30);
        ctx.fillStyle = '#7DD3FC';
        ctx.fillText('BOT', gx, CANVAS_H - 28);

        ctx.font = '700 28px "JetBrains Mono", monospace';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = topHighlight ? '#FEF08A' : '#ECFDF5';
        ctx.fillText(s.gate.topChar, gx, CANVAS_H / 4 + 6);
        ctx.fillStyle = botHighlight ? '#FEF08A' : '#E0F2FE';
        ctx.fillText(s.gate.bottomChar, gx, (CANVAS_H * 3) / 4 - 6);
      }

      // Draw Cyan/Emerald Jet-Glider
      if (s.status !== 'READY') {
        const blink = s.invuln > 0 && Math.floor(s.invuln * 14) % 2 === 0;
        if (!blink) {
          ctx.save();
          ctx.translate(PLAYER_X, s.py);
          ctx.rotate(Math.max(-0.35, Math.min(0.35, s.vy / 520)));
          if (s.thrust) {
            ctx.fillStyle = '#FACC15';
            ctx.beginPath();
            ctx.moveTo(-16, -4);
            ctx.lineTo(-28 - Math.random() * 8, 0);
            ctx.lineTo(-16, 4);
            ctx.closePath();
            ctx.fill();
          }
          ctx.fillStyle = '#22C55E';
          ctx.beginPath();
          ctx.moveTo(18, 0);
          ctx.lineTo(-14, -11);
          ctx.lineTo(-8, 0);
          ctx.lineTo(-14, 11);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#38BDF8';
          ctx.beginPath();
          ctx.arc(3, 0, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [buildSector, cipherText]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeAnswer(answer);
    if (!clean) {
      setErrorMsg('ยังไม่ได้กรอกคำตอบ ลองบินผ่านประตูปริศนา Shift K ให้ครบทุกตัวอักษร');
      return;
    }
    if (verifyAnswer(clean, stage7Hash)) {
      setErrorMsg('');
      onSolved(clean);
    } else {
      setErrorMsg('คำตอบยังไม่ถูก ลองคำนวณค่าจำนวนเฉพาะตัวที่ 6 (K) แล้วถอดรหัสแต่ละตัวใหม่อีกครั้ง');
    }
  };

  const activeEncChar = cipherText[sectorIdx] ?? '';

  return (
    <section aria-labelledby="stage7-title" className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ 7 จาก 8</span>
          <span aria-hidden="true">·</span>
          <span>เกมบินฝ่าเสา 2D · Prime Shift Flight</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-medium">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1
          id="stage7-title"
          className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
          style={{ textWrap: 'balance' }}
        >
          บินฝ่าประตูถอดรหัส 2 มิติ (Cipher Flight 2D)
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
          คำนวณค่า <span className="font-mono text-white">Shift K</span> จากโจทย์คณิตศาสตร์ด้านล่าง แล้วบังคับเครื่องบินหลบเสาเพื่อเข้าประตูตัวอักษรที่ถอดรหัส{' '}
          <span className="font-mono text-emerald-300">{cipherText}</span> ได้ถูกต้องทีละตัว
        </p>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-5">
        {/* Logic Rule + Cipher Progress Strip */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-zinc-800 bg-[#080A0D] px-4 py-3 text-xs">
            <div className="flex items-center gap-2 font-mono text-orange-400">
              <Calculator className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>โจทย์หาค่าเลื่อนตำแหน่ง (Shift K)</span>
            </div>
            <p className="mt-1 text-zinc-300 leading-relaxed">
              {assistTier >= 2
                ? 'ลำดับจำนวนเฉพาะ: 2, 3, 5, 7, 11, 13 → Shift K = 13 (เลื่อนตัวอักษร 13 ตำแหน่ง)'
                : 'หาจำนวนเฉพาะตัวที่ 6 (2, 3, 5, 7, 11, K) แล้วใช้ค่า K เป็นระยะเลื่อนตัวอักษร'}
            </p>
          </div>

          <div className="rounded-lg border border-zinc-800 bg-[#080A0D] px-4 py-3 text-xs font-mono">
            <div className="flex items-center justify-between text-sky-400">
              <span className="inline-flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>ชุดเข้ารหัส: {cipherText}</span>
              </span>
              <span className="text-emerald-400 tabular-nums">
                ตัวที่ {Math.min(sectorIdx + 1, cipherText.length)}/{cipherText.length}:{' '}
                <strong className="text-white">{activeEncChar}</strong>
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {Array.from(cipherText).map((ch, idx) => (
                <span
                  key={idx}
                  className={`flex h-6 w-6 items-center justify-center rounded border text-[11px] ${
                    capturedChars[idx]
                      ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300 font-bold'
                      : idx === sectorIdx && gameStatus === 'PLAYING'
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-zinc-800 bg-[#0C0F14] text-zinc-500'
                  }`}
                >
                  {capturedChars[idx] ?? ch}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* HUD Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#080A0D] px-3.5 py-2 text-xs font-mono sm:px-4">
          <span className="inline-flex items-center gap-1.5 text-zinc-200 tabular-nums">
            <Heart className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            เกราะ: {assistTier >= 3 ? 'อมตะขอบจอ' : `${hpDisplay}/${assistTier >= 2 ? 6 : 3}`}
          </span>
          <span className="text-sky-300">
            แตะค้าง / Space เพื่อบินขึ้น · ปล่อยเพื่อร่อนลง
          </span>
        </div>

        {/* 2D Flight Canvas */}
        <div className="relative flex min-h-[215px] items-center justify-center overflow-hidden rounded-lg border border-zinc-800 bg-[#070A0F] sm:min-h-0">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              simRef.current.thrust = true;
            }}
            onPointerUp={() => {
              simRef.current.thrust = false;
            }}
            onPointerCancel={() => {
              simRef.current.thrust = false;
            }}
            onPointerLeave={() => {
              simRef.current.thrust = false;
            }}
            onContextMenu={(e) => e.preventDefault()}
            style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
            className="block h-auto w-full aspect-[680/320] select-none cursor-pointer"
          />

          {gameStatus !== 'PLAYING' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-[#070A0F]/88 p-3 text-center sm:gap-3 sm:p-4">
              {gameStatus === 'READY' && (
                <>
                  <Plane className="hidden h-8 w-8 text-emerald-400 sm:block" aria-hidden="true" />
                  <h2 className="text-base font-bold text-white sm:text-lg">
                    พร้อมบินถอดรหัสทั้ง {cipherText.length} ประตูหรือยัง?
                  </h2>
                  <p className="max-w-md text-xs text-zinc-300 sm:text-sm">
                    เลื่อนตัวอักษร <span className="font-mono text-emerald-300">{cipherText[0]}</span> ตามค่า Shift K แล้วบินเข้าประตูบนหรือล่างให้ถูกช่อง
                  </p>
                  <button
                    type="button"
                    onClick={startGame}
                    className="min-h-[44px] rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    เริ่มบิน 2D
                  </button>
                </>
              )}

              {gameStatus === 'LOST' && (
                <>
                  <h2 className="text-lg font-bold text-orange-400">พลังเกราะเครื่องบินหมดแล้ว</h2>
                  <p className="text-xs text-zinc-300 sm:text-sm">
                    กดเริ่มใหม่หรือเปิดคำใบ้ / ตัวช่วยด้านล่างได้
                  </p>
                  <button
                    type="button"
                    onClick={startGame}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-orange-400 cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>เริ่มบินใหม่</span>
                  </button>
                </>
              )}

              {gameStatus === 'WON' && (
                <>
                  <CheckCircle2 className="hidden h-9 w-9 text-emerald-400 sm:block" aria-hidden="true" />
                  <h2 className="text-base font-bold text-white sm:text-lg">บินผ่านครบทั้ง {cipherText.length} ประตูแล้ว!</h2>
                  <div className="flex flex-wrap justify-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3.5 py-2 font-mono text-sm font-bold text-emerald-300">
                    {capturedChars.map((c, idx) => (
                      <span key={idx} className="rounded border border-emerald-500/35 bg-[#080A0D] px-2 py-0.5">
                        #{idx + 1}: {c}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-zinc-300">นำตัวอักษรทั้ง {cipherText.length} ตัวเรียงต่อกันแล้วกรอกลงในช่องคำตอบ</p>
                  <button
                    type="button"
                    onClick={startGame}
                    className="min-h-[40px] rounded-lg border border-zinc-700 px-4 py-1.5 text-xs text-zinc-300 hover:text-white cursor-pointer"
                  >
                    บินอีกรอบ
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Big Mobile Thrust Button */}
        <div className="flex items-center justify-center rounded-lg border border-zinc-800 bg-[#080A0D] p-3">
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              simRef.current.thrust = true;
            }}
            onPointerUp={() => {
              simRef.current.thrust = false;
            }}
            onPointerCancel={() => {
              simRef.current.thrust = false;
            }}
            onPointerLeave={() => {
              simRef.current.thrust = false;
            }}
            onContextMenu={(e) => e.preventDefault()}
            style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
            className="min-h-[54px] w-full max-w-sm rounded-xl border border-emerald-500/50 bg-emerald-500/20 px-4 py-3 font-mono text-xs font-semibold text-emerald-200 active:bg-emerald-500/35 select-none sm:px-6 sm:text-sm cursor-pointer"
          >
            กดค้างเพื่อบินขึ้น · JETPACK THRUST (Space / W)
          </button>
        </div>

        {/* Answer Submission Form */}
        <form onSubmit={handleSubmit} className="border-t border-zinc-800/80 pt-5">
          <label htmlFor="stage7-input" className="block text-sm font-medium text-zinc-200">
            กรอกข้อความภาษาอังกฤษที่ถอดรหัสได้
          </label>
          <div className="mt-2.5 flex flex-col gap-3 sm:flex-row">
            <input
              id="stage7-input"
              type="text"
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value.toUpperCase());
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="กรอกคำตอบหลังบินผ่านประตู..."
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
                <span>ถอดรหัส Shift สำเร็จ! ปลดล็อกด่านที่ 8 (DNA Bio-Core 3D) แล้ว</span>
              </div>
              <button
                type="button"
                onClick={onGoNext}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-orange-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-orange-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ไปด่านที่ 8 (3D)</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}
        </form>

        <DifficultyReducer
          currentTier={assistTier}
          onUnlockNextTier={(t) => setAssistTier(t)}
          tiers={[
            {
              level: 1,
              title: 'ขั้นที่ 1 · ชะลอบิน + ขยายช่องเสา',
              effectSummary: 'ความเร็วบินช้าลง 30% และช่องว่างระหว่างเสากว้างขึ้น',
              hint: 'จำนวนเฉพาะ 5 ตัวแรกคือ 2, 3, 5, 7, 11 — ตัวที่ 6 คือจำนวนเฉพาะถัดจาก 11',
            },
            {
              level: 2,
              title: 'ขั้นที่ 2 · เกราะ 6 + เฉลยค่า Shift K',
              effectSummary: 'เพิ่มเกราะเป็น 6 และแสดงค่า Shift K = 13 บนหน้าจอ',
              hint: 'เนื่องจากภาษาอังกฤษมี 26 ตัวอักษร การเลื่อน 13 ตำแหน่งจะสลับคู่กันไป-กลับพอดี',
            },
            {
              level: 3,
              title: 'ขั้นที่ 3 · ประตูสีทอง + กันชนขอบจอ',
              effectSummary: 'ไฮไลต์ประตูตัวอักษรที่ถูกเป็นสีทอง + ชนเสาไม่เสียพลัง',
              hint: 'บินเข้าประตูสีทองให้ครบทุกช่อง แล้วนำตัวอักษรมาเรียงต่อกัน',
            },
          ]}
          assistContent={
            assistTier >= 3 ? (
              <div className="grid grid-cols-4 gap-1.5 rounded-md border border-zinc-800 bg-[#080A0D] p-3 font-mono text-xs sm:grid-cols-7">
                {'ABCDEFGHIJKLM'.split('').map((ch) => {
                  const pair = String.fromCharCode(ch.charCodeAt(0) + 13);
                  return (
                    <div
                      key={ch}
                      className="flex justify-center gap-1 rounded border border-zinc-800 py-1 text-zinc-300"
                    >
                      <span className="text-emerald-300">{ch}</span>
                      <span className="text-zinc-600">↔</span>
                      <span className="text-sky-400">{pair}</span>
                    </div>
                  );
                })}
              </div>
            ) : undefined
          }
        />
      </div>
    </section>
  );
}
