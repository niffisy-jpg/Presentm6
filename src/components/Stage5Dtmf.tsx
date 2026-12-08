import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  Heart,
  PhoneCall,
  Play,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import { DTMF_FREQS, DtmfAudioPlayer } from '../utils/ciphers';
import { normalizeAnswer, verifyAnswer } from '../utils/crypto';
import { DifficultyReducer } from './DifficultyReducer';

interface Stage5DtmfProps {
  stage5Hash: string;
  dtmfTones: Array<[number, number]>;
  isSolved: boolean;
  savedAnswer?: string;
  onSolved: (answer: string) => void;
  onGoNext: () => void;
}

const CANVAS_W = 680;
const CANVAS_H = 380;
const LOW_BANDS = [697, 770, 852, 941];
const HIGH_BANDS = [1209, 1336, 1477];

const SPEED_OPTIONS = [
  { label: 'ช้า 0.6x', value: 0.6 },
  { label: 'ปกติ 1.0x', value: 1.0 },
  { label: 'เร็ว 1.4x', value: 1.4 },
];

interface TargetNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  digit: string;
  isTarget: boolean;
  radius: number;
}

interface Bullet {
  x: number;
  y: number;
  vy: number;
}

interface EnemyOrb {
  x: number;
  y: number;
  vy: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

function findDigitForPair(pair: [number, number] | undefined): string {
  if (!pair) return '1';
  const match = Object.entries(DTMF_FREQS).find(
    ([, [lo, hi]]) => lo === pair[0] && hi === pair[1],
  );
  return match ? match[0] : '1';
}

function playHitBlip(ok: boolean) {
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
    osc.frequency.value = ok ? 880 : 190;
    gain.gain.setValueAtTime(0.11, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.13);
    window.setTimeout(() => void ctx.close(), 180);
  } catch {
    // Ignore audio error
  }
}

export function Stage5Dtmf({
  stage5Hash,
  dtmfTones,
  isSolved,
  savedAnswer,
  onSolved,
  onGoNext,
}: Stage5DtmfProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playerRef = useRef<DtmfAudioPlayer | null>(null);

  const [assistTier, setAssistTier] = useState<0 | 1 | 2 | 3>(0);
  const [speed, setSpeed] = useState<number>(1.0);
  const [isPlayingSeq, setIsPlayingSeq] = useState<boolean>(false);
  const [seqToneIdx, setSeqToneIdx] = useState<number>(-1);

  const [gameStatus, setGameStatus] = useState<'READY' | 'PLAYING' | 'WON' | 'LOST'>('READY');
  const [waveIdx, setWaveIdx] = useState<number>(0);
  const [hpDisplay, setHpDisplay] = useState<number>(3);
  const [capturedDigits, setCapturedDigits] = useState<string[]>([]);
  const [autoFire, setAutoFire] = useState<boolean>(false);

  const [answer, setAnswer] = useState<string>(savedAnswer ?? '');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const assistRef = useRef(assistTier);
  assistRef.current = assistTier;
  const autoFireRef = useRef(autoFire);
  autoFireRef.current = autoFire;

  const simRef = useRef({
    status: 'READY' as 'READY' | 'PLAYING' | 'WON' | 'LOST',
    px: CANVAS_W / 2,
    hp: 3,
    invuln: 0,
    wave: 0,
    fireCd: 0,
    empTimer: 1.2,
    captured: [] as string[],
    keys: {} as Record<string, boolean>,
    moveDir: 0,
    pointerX: null as number | null,
    firingHeld: false,
    targets: [] as TargetNode[],
    bullets: [] as Bullet[],
    enemies: [] as EnemyOrb[],
    particles: [] as Particle[],
  });

  const spawnWave = useCallback(
    (wIdx: number) => {
      const s = simRef.current;
      const tonePair = dtmfTones[wIdx];
      const trueDigit = findDigitForPair(tonePair);
      const pool = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].filter(
        (d) => d !== trueDigit,
      );
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const chosen = [trueDigit, ...pool.slice(0, 4)];
      for (let i = chosen.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
      }

      s.targets = chosen.map((digit, idx) => ({
        x: 76 + idx * 132,
        y: 66 + (idx % 2) * 28,
        vx: (idx % 2 === 0 ? 1 : -1) * (40 + wIdx * 4.5),
        vy: 12 + wIdx * 1.2,
        digit,
        isTarget: digit === trueDigit,
        radius: 25,
      }));
      s.bullets = [];
      s.enemies = [];
    },
    [dtmfTones],
  );

  const playSingleWaveTone = useCallback(
    (wIdx: number) => {
      const pair = dtmfTones[wIdx];
      if (!pair || !playerRef.current) return;
      playerRef.current.play([pair], 0.9, () => {}, () => {});
    },
    [dtmfTones],
  );

  const startGame = useCallback(() => {
    const s = simRef.current;
    const maxHp = assistRef.current >= 1 ? 5 : 3;
    s.status = 'PLAYING';
    s.px = CANVAS_W / 2;
    s.hp = maxHp;
    s.invuln = 0.7;
    s.wave = 0;
    s.fireCd = 0;
    s.empTimer = 1.1;
    s.captured = [];
    s.particles = [];
    spawnWave(0);
    setWaveIdx(0);
    setHpDisplay(maxHp);
    setCapturedDigits([]);
    setGameStatus('PLAYING');
    playSingleWaveTone(0);
  }, [spawnWave, playSingleWaveTone]);

  useEffect(() => {
    playerRef.current = new DtmfAudioPlayer();
    return () => {
      playerRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ['ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) &&
        simRef.current.status === 'PLAYING'
      ) {
        e.preventDefault();
      }
      simRef.current.keys[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      simRef.current.keys[e.code] = false;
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
        if (s.fireCd > 0) s.fireCd = Math.max(0, s.fireCd - dt);

        let vx = s.moveDir;
        if (s.keys.KeyA || s.keys.ArrowLeft) vx -= 1;
        if (s.keys.KeyD || s.keys.ArrowRight) vx += 1;
        if (s.pointerX !== null) {
          const diff = s.pointerX - s.px;
          if (Math.abs(diff) > 6) {
            vx = Math.max(-1, Math.min(1, diff / 42));
          }
        }
        s.px = Math.max(32, Math.min(CANVAS_W - 32, s.px + vx * 310 * dt));

        if ((s.keys.Space || s.firingHeld || autoFireRef.current) && s.fireCd <= 0) {
          s.bullets.push({ x: s.px, y: CANVAS_H - 46, vy: -520 });
          s.fireCd = 0.24;
        }

        // Update bullets
        for (let i = s.bullets.length - 1; i >= 0; i--) {
          s.bullets[i].y += s.bullets[i].vy * dt;
          if (s.bullets[i].y < -15) s.bullets.splice(i, 1);
        }

        // Move target nodes
        const speedMul = tier >= 1 ? 0.65 : 1.0;
        let resetDrop = false;
        for (const t of s.targets) {
          t.x += t.vx * speedMul * dt;
          t.y += t.vy * speedMul * dt;
          if (t.x < 36 || t.x > CANVAS_W - 36) {
            t.vx *= -1;
            t.x = Math.max(36, Math.min(CANVAS_W - 36, t.x));
          }
          if (t.y > CANVAS_H - 68) {
            resetDrop = true;
          }
        }
        if (resetDrop) {
          s.targets.forEach((t, idx) => {
            t.y = 58 + (idx % 2) * 28;
          });
          if (tier < 3 && s.invuln <= 0) {
            s.hp -= 1;
            s.invuln = 1.0;
            playHitBlip(false);
            setHpDisplay(s.hp);
            if (s.hp <= 0) {
              s.status = 'LOST';
              setGameStatus('LOST');
            }
          }
        }

        // Enemy EMP drops (disabled at Tier >= 2)
        if (tier < 2 && s.targets.length > 0) {
          s.empTimer -= dt;
          if (s.empTimer <= 0) {
            const shooter = s.targets[Math.floor(Math.random() * s.targets.length)];
            s.enemies.push({ x: shooter.x, y: shooter.y + 18, vy: 175 + s.wave * 12 });
            s.empTimer = Math.max(0.58, 1.15 - s.wave * 0.06);
          }
        } else {
          s.enemies = [];
        }

        for (let i = s.enemies.length - 1; i >= 0; i--) {
          const e = s.enemies[i];
          e.y += e.vy * dt;
          if (e.y > CANVAS_H + 10) {
            s.enemies.splice(i, 1);
            continue;
          }
          if (
            tier < 3 &&
            s.invuln <= 0 &&
            Math.hypot(e.x - s.px, e.y - (CANVAS_H - 30)) < 22
          ) {
            s.enemies.splice(i, 1);
            s.hp -= 1;
            s.invuln = 1.0;
            playHitBlip(false);
            setHpDisplay(s.hp);
            if (s.hp <= 0) {
              s.status = 'LOST';
              setGameStatus('LOST');
            }
          }
        }

        // Bullet vs target collision
        let waveCleared = false;
        for (let bi = s.bullets.length - 1; bi >= 0 && !waveCleared; bi--) {
          const b = s.bullets[bi];
          for (let ti = 0; ti < s.targets.length; ti++) {
            const t = s.targets[ti];
            if (Math.hypot(b.x - t.x, b.y - t.y) <= t.radius + 5) {
              s.bullets.splice(bi, 1);
              if (t.isTarget) {
                playHitBlip(true);
                for (let k = 0; k < 14; k++) {
                  const ang = (Math.PI * 2 * k) / 14;
                  s.particles.push({
                    x: t.x,
                    y: t.y,
                    vx: Math.cos(ang) * 140,
                    vy: Math.sin(ang) * 140,
                    life: 0.5,
                    color: '#22C55E',
                  });
                }
                s.captured = [...s.captured, t.digit];
                setCapturedDigits([...s.captured]);
                if (s.wave + 1 >= dtmfTones.length) {
                  s.status = 'WON';
                  setGameStatus('WON');
                } else {
                  s.wave += 1;
                  setWaveIdx(s.wave);
                  spawnWave(s.wave);
                  playSingleWaveTone(s.wave);
                }
                waveCleared = true;
              } else {
                playHitBlip(false);
                t.vy += 12;
                for (let k = 0; k < 8; k++) {
                  const ang = (Math.PI * 2 * k) / 8;
                  s.particles.push({
                    x: t.x,
                    y: t.y,
                    vx: Math.cos(ang) * 95,
                    vy: Math.sin(ang) * 95,
                    life: 0.35,
                    color: '#F97316',
                  });
                }
                if (tier < 3 && s.invuln <= 0) {
                  s.hp -= 1;
                  s.invuln = 0.85;
                  setHpDisplay(s.hp);
                  if (s.hp <= 0) {
                    s.status = 'LOST';
                    setGameStatus('LOST');
                  }
                }
              }
              break;
            }
          }
        }

        // Particles
        for (let i = s.particles.length - 1; i >= 0; i--) {
          const p = s.particles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt;
          if (p.life <= 0) s.particles.splice(i, 1);
        }
      }

      // Draw frame
      ctx.fillStyle = '#070A0F';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Subtle spectrum grid
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= CANVAS_W; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, CANVAS_H);
        ctx.stroke();
      }
      for (let gy = 0; gy <= CANVAS_H; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(CANVAS_W, gy);
        ctx.stroke();
      }

      // Danger horizon line
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.35)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(0, CANVAS_H - 58);
      ctx.lineTo(CANVAS_W, CANVAS_H - 58);
      ctx.stroke();
      ctx.setLineDash([]);

      // Particles
      for (const p of s.particles) {
        ctx.globalAlpha = Math.max(0, p.life * 2);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Enemy EMP orbs
      for (const e of s.enemies) {
        ctx.beginPath();
        ctx.arc(e.x, e.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#EF4444';
        ctx.fill();
        ctx.strokeStyle = '#FCA5A5';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Targets
      for (const t of s.targets) {
        const highlight = tier >= 3 && t.isTarget;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
        ctx.fillStyle = highlight ? 'rgba(250, 204, 21, 0.22)' : 'rgba(16, 20, 26, 0.95)';
        ctx.fill();
        ctx.lineWidth = highlight ? 3 : 2;
        ctx.strokeStyle = highlight ? '#FACC15' : '#38BDF8';
        ctx.stroke();

        ctx.fillStyle = highlight ? '#FEF08A' : '#F4F4F5';
        ctx.font = '700 19px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(t.digit, t.x, t.y + 1);
      }

      // Player Bullets
      ctx.fillStyle = '#22C55E';
      for (const b of s.bullets) {
        ctx.fillRect(b.x - 2.5, b.y - 10, 5, 16);
      }

      // Player Cyber Turret
      if (s.status !== 'READY') {
        const blink = s.invuln > 0 && Math.floor(s.invuln * 14) % 2 === 0;
        if (!blink) {
          ctx.save();
          ctx.translate(s.px, CANVAS_H - 30);
          ctx.fillStyle = tier >= 3 ? '#FACC15' : '#22C55E';
          ctx.beginPath();
          ctx.moveTo(0, -18);
          ctx.lineTo(18, 12);
          ctx.lineTo(6, 8);
          ctx.lineTo(-6, 8);
          ctx.lineTo(-18, 12);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#E4E4F0';
          ctx.fillRect(-3, -22, 6, 8);
          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [dtmfTones, playSingleWaveTone, spawnWave]);

  const handlePlayFullSeq = () => {
    if (!playerRef.current) return;
    setIsPlayingSeq(true);
    setSeqToneIdx(-1);
    playerRef.current.play(
      dtmfTones,
      speed,
      (idx) => setSeqToneIdx(idx),
      () => {
        setIsPlayingSeq(false);
        setSeqToneIdx(-1);
      },
    );
  };

  const handleStopAudio = () => {
    playerRef.current?.stop();
    setIsPlayingSeq(false);
    setSeqToneIdx(-1);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeAnswer(answer);
    if (!clean) {
      setErrorMsg('ยังไม่ได้กรอกชุดตัวเลขเลย ลองเล่นเกมยิงสัญญาณหรือฟังคลื่นเสียงดู!');
      return;
    }
    if (verifyAnswer(clean, stage5Hash)) {
      setErrorMsg('');
      handleStopAudio();
      onSolved(clean);
    } else {
      setErrorMsg('รหัสตัวเลขยังไม่ถูก! ตรวจสอบเลขตามลำดับคลื่นทั้ง 6 หลักอีกครั้ง');
    }
  };

  const activePair =
    seqToneIdx >= 0
      ? dtmfTones[seqToneIdx]
      : gameStatus === 'PLAYING'
        ? dtmfTones[waveIdx]
        : null;
  const activeRowIndex = activePair ? LOW_BANDS.indexOf(activePair[0]) + 1 : 0;
  const activeColIndex = activePair ? HIGH_BANDS.indexOf(activePair[1]) + 1 : 0;

  return (
    <section aria-labelledby="stage5-title" className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ 5 จาก 8</span>
          <span aria-hidden="true">·</span>
          <span>เกมยิงสัญญาณ 2D · Wiretap Frequency Shooter</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-medium">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1
          id="stage5-title"
          className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
          style={{ textWrap: 'balance' }}
        >
          ป้อมปืนรับสัญญาณคลื่นคู่ 2 มิติ (DTMF Shooter 2D)
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
          ฟังเสียง Dual-Tone แล้วเทียบค่า Row/Col บนแผงปุ่มโทรศัพท์ จากนั้นบังคับป้อมปืนยิงตัวเลขที่ตรงกับคลื่นเสียงให้ครบทั้ง{' '}
          <span className="font-mono font-semibold text-white">{dtmfTones.length} คลื่น</span>
        </p>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-5">
        {/* Game HUD + Live Frequency Band Meter */}
        <div className="grid gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] p-3.5 sm:grid-cols-3">
          <div className="flex items-center gap-4 text-xs font-mono">
            <span className="inline-flex items-center gap-1.5 text-zinc-200 tabular-nums">
              <Heart className="h-4 w-4 text-orange-400" aria-hidden="true" />
              เกราะ: {assistTier >= 3 ? 'อมตะ' : `${hpDisplay}/${assistTier >= 1 ? 5 : 3}`}
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-400 tabular-nums">
              <Crosshair className="h-4 w-4" aria-hidden="true" />
              เวฟ: {Math.min(waveIdx + 1, dtmfTones.length)}/{dtmfTones.length}
            </span>
          </div>

          <div className="flex items-center justify-center gap-3 text-xs font-mono">
            <span className="text-emerald-300">
              ROW BAND: {activeRowIndex > 0 ? `#${activeRowIndex}` : '-'}
              {assistTier >= 2 && activePair ? ` (${activePair[0]}Hz)` : ''}
            </span>
            <span className="text-zinc-600">|</span>
            <span className="text-orange-300">
              COL BAND: {activeColIndex > 0 ? `#${activeColIndex}` : '-'}
              {assistTier >= 2 && activePair ? ` (${activePair[1]}Hz)` : ''}
            </span>
          </div>

          <div className="flex items-center justify-center gap-1.5 font-mono text-xs sm:justify-end">
            {dtmfTones.map((_, i) => (
              <span
                key={i}
                className={`flex h-6 w-6 items-center justify-center rounded border ${
                  capturedDigits[i]
                    ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300 font-bold'
                    : i === waveIdx && gameStatus === 'PLAYING'
                      ? 'border-orange-400 bg-orange-500/15 text-orange-300'
                      : 'border-zinc-800 bg-[#0C0F14] text-zinc-600'
                }`}
              >
                {capturedDigits[i] ?? '?'}
              </span>
            ))}
          </div>
        </div>

        {/* 2D Canvas */}
        <div className="relative flex min-h-[215px] items-center justify-center overflow-hidden rounded-lg border border-zinc-800 bg-[#070A0F] sm:min-h-0">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              const rect = e.currentTarget.getBoundingClientRect();
              const x = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
              simRef.current.pointerX = x;
              simRef.current.firingHeld = true;
            }}
            onPointerMove={(e) => {
              if (e.buttons > 0 || e.pressure > 0) {
                const rect = e.currentTarget.getBoundingClientRect();
                simRef.current.pointerX = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
              }
            }}
            onPointerUp={() => {
              simRef.current.pointerX = null;
              simRef.current.firingHeld = false;
            }}
            onPointerCancel={() => {
              simRef.current.pointerX = null;
              simRef.current.firingHeld = false;
            }}
            onContextMenu={(e) => e.preventDefault()}
            style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
            className="block h-auto w-full aspect-[680/380] select-none cursor-crosshair"
          />

          {gameStatus !== 'PLAYING' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-[#070A0F]/88 p-3 text-center sm:gap-3 sm:p-4">
              {gameStatus === 'READY' && (
                <>
                  <PhoneCall className="hidden h-8 w-8 text-emerald-400 sm:block" aria-hidden="true" />
                  <h2 className="text-base font-bold text-white sm:text-lg">
                    พร้อมยิงจับตัวเลขจากคลื่นเสียง DTMF หรือยัง?
                  </h2>
                  <p className="max-w-md text-xs text-zinc-300 sm:text-sm">
                    แตะลากบนจอหรือใช้ปุ่มซ้าย-ขวา (เปิด Auto-Fire ได้) หลบกระสุนสีแดงแล้วเล็งยิงตัวเลขที่ตรงกับแถว/คอลัมน์
                  </p>
                  <button
                    type="button"
                    onClick={startGame}
                    className="min-h-[44px] rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    เริ่มเกม 2D
                  </button>
                </>
              )}

              {gameStatus === 'LOST' && (
                <>
                  <h2 className="text-lg font-bold text-orange-400">พลังเกราะป้อมปืนหมดแล้ว</h2>
                  <p className="text-xs text-zinc-300 sm:text-sm">
                    ลองใหม่หรือกดปุ่มขอคำใบ้ / ลดความยากด้านล่างได้
                  </p>
                  <button
                    type="button"
                    onClick={startGame}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-orange-400 cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>เริ่มใหม่</span>
                  </button>
                </>
              )}

              {gameStatus === 'WON' && (
                <>
                  <CheckCircle2 className="hidden h-9 w-9 text-emerald-400 sm:block" aria-hidden="true" />
                  <h2 className="text-base font-bold text-white sm:text-lg">ยิงจับสัญญาณครบทั้ง {dtmfTones.length} หลักแล้ว!</h2>
                  <div className="flex flex-wrap justify-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3.5 py-2 font-mono text-sm font-bold text-emerald-300">
                    {capturedDigits.map((d, idx) => (
                      <span key={idx} className="rounded border border-emerald-500/35 bg-[#080A0D] px-2 py-0.5">
                        #{idx + 1}: {d}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-zinc-300">นำตัวเลขที่ได้เรียงต่อกันแล้วพิมพ์ลงในช่องคำตอบด้านล่าง</p>
                  <button
                    type="button"
                    onClick={startGame}
                    className="min-h-[40px] rounded-lg border border-zinc-700 px-4 py-1.5 text-xs text-zinc-300 hover:text-white cursor-pointer"
                  >
                    เล่นอีกรอบ
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Mobile Touch Controls + Auto-Fire + Audio Replay */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] p-3">
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
            <button
              type="button"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                simRef.current.moveDir = -1;
              }}
              onPointerUp={() => (simRef.current.moveDir = 0)}
              onPointerCancel={() => (simRef.current.moveDir = 0)}
              onPointerLeave={() => (simRef.current.moveDir = 0)}
              onContextMenu={(e) => e.preventDefault()}
              style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
              className="min-h-[48px] min-w-0 rounded-lg border border-zinc-700 bg-[#10141A] px-2 font-mono text-xs text-zinc-200 active:bg-emerald-500/20 select-none sm:min-w-[68px] sm:px-3 sm:text-sm cursor-pointer"
            >
              ◀ ซ้าย
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                simRef.current.moveDir = 1;
              }}
              onPointerUp={() => (simRef.current.moveDir = 0)}
              onPointerCancel={() => (simRef.current.moveDir = 0)}
              onPointerLeave={() => (simRef.current.moveDir = 0)}
              onContextMenu={(e) => e.preventDefault()}
              style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
              className="min-h-[48px] min-w-0 rounded-lg border border-zinc-700 bg-[#10141A] px-2 font-mono text-xs text-zinc-200 active:bg-emerald-500/20 select-none sm:min-w-[68px] sm:px-3 sm:text-sm cursor-pointer"
            >
              ขวา ▶
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                simRef.current.firingHeld = true;
              }}
              onPointerUp={() => (simRef.current.firingHeld = false)}
              onPointerCancel={() => (simRef.current.firingHeld = false)}
              onPointerLeave={() => (simRef.current.firingHeld = false)}
              onContextMenu={(e) => e.preventDefault()}
              style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
              className="min-h-[48px] min-w-0 rounded-lg border border-emerald-500/50 bg-emerald-500/20 px-2 font-mono text-xs font-semibold text-emerald-300 active:bg-emerald-500/35 select-none sm:px-4 sm:text-sm cursor-pointer"
            >
              ยิง (Space)
            </button>
            <button
              type="button"
              onClick={() => setAutoFire((v) => !v)}
              className={`min-h-[48px] min-w-0 rounded-lg border px-2 font-mono text-xs font-medium select-none sm:px-3 cursor-pointer ${
                autoFire
                  ? 'border-orange-400 bg-orange-500/20 text-orange-300'
                  : 'border-zinc-700 bg-[#10141A] text-zinc-300 hover:border-zinc-500'
              }`}
            >
              {autoFire ? 'Auto-Fire: เปิด' : 'Auto-Fire: ปิด'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {gameStatus === 'PLAYING' && (
              <button
                type="button"
                onClick={() => playSingleWaveTone(waveIdx)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-orange-500/40 bg-orange-500/10 px-3 py-1.5 text-xs font-mono text-orange-300 hover:bg-orange-500/20 cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ฟังคลื่นเวฟนี้ซ้ำ</span>
              </button>
            )}
            {!isPlayingSeq ? (
              <button
                type="button"
                onClick={handlePlayFullSeq}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:text-white cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ฟังครบทั้ง {dtmfTones.length} ปุ่ม</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopAudio}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>หยุดเสียง</span>
              </button>
            )}
            <div className="flex items-center gap-1 rounded border border-zinc-800 bg-[#0B0E14] p-0.5">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setSpeed(opt.value);
                    if (isPlayingSeq) handleStopAudio();
                  }}
                  className={`min-h-[32px] rounded px-2 text-[11px] font-mono cursor-pointer ${
                    speed === opt.value ? 'bg-emerald-500/20 text-emerald-300' : 'text-zinc-500'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Visual 3x4 Telephone Keypad Grid */}
        <div className="rounded-lg border border-zinc-800/80 bg-[#080A0D] p-3">
          <div className="mb-2 text-center font-mono text-[11px] text-zinc-400">
            ตารางเทียบปุ่มโทรศัพท์ (ตัดจุดตัดระหว่าง <span className="text-emerald-300">ROW</span> กับ <span className="text-orange-300">COL</span>)
          </div>
          <div className="mx-auto grid max-w-xs grid-cols-4 gap-1 text-center font-mono text-xs">
            <div className="p-1 text-zinc-500" />
            <div className="rounded bg-[#10141A] p-1 text-orange-300">COL #1</div>
            <div className="rounded bg-[#10141A] p-1 text-orange-300">COL #2</div>
            <div className="rounded bg-[#10141A] p-1 text-orange-300">COL #3</div>
            {[
              { row: 'ROW #1', cells: ['1', '2', '3'] },
              { row: 'ROW #2', cells: ['4', '5', '6'] },
              { row: 'ROW #3', cells: ['7', '8', '9'] },
              { row: 'ROW #4', cells: ['*', '0', '#'] },
            ].map((r) => (
              <div key={r.row} className="contents">
                <div className="rounded bg-[#10141A] p-1 text-emerald-300">{r.row}</div>
                {r.cells.map((c) => (
                  <div
                    key={c}
                    className={`rounded border border-zinc-800 p-1 ${
                      c === '*' || c === '#' ? 'text-zinc-600' : 'text-zinc-100 font-semibold'
                    }`}
                  >
                    {c}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Answer Form */}
        <form onSubmit={handleSubmit} className="border-t border-zinc-800/80 pt-5">
          <label htmlFor="stage5-input" className="block text-sm font-medium text-zinc-200">
            กรอกชุดตัวเลข {dtmfTones.length} หลักที่ได้จากเกมยิงคลื่น
          </label>
          <div className="mt-2.5 flex flex-col gap-3 sm:flex-row">
            <input
              id="stage5-input"
              type="text"
              inputMode="numeric"
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value.replace(/\s+/g, ''));
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="เช่น 123456"
              autoComplete="off"
              className="min-h-[48px] flex-1 rounded-lg border border-zinc-700 bg-[#080A0D] px-4 py-2.5 font-mono text-base tracking-widest text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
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
                <span>ดักฟังสำเร็จ! ปลดล็อกด่านที่ 6 (Matrix Hover-Rover 3D) แล้ว</span>
              </div>
              <button
                type="button"
                onClick={onGoNext}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ไปด่านที่ 6</span>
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
              title: 'ขั้นที่ 1 · เสริมเกราะ & ลดสปีด',
              effectSummary: 'เพิ่มเกราะเป็น 5 และชะลอตัวเลขตกลง 35%',
              hint: 'กดเปิด "Auto-Fire: เปิด" เพื่อยิงต่อเนื่องแล้วโฟกัสการเลื่อนซ้าย-ขวาได้',
            },
            {
              level: 2,
              title: 'ขั้นที่ 2 · ปิดกระสุน EMP ศัตรู',
              effectSummary: 'ไม่มีกระสุนแดงยิงสวน + แสดงค่าความถี่ Hz ประจำเวฟ',
              hint: 'ดู ROW BAND กับ COL BAND ด้านบนแล้วเทียบกับตาราง 3×4 เพื่อเลือกเลขให้ถูก',
            },
            {
              level: 3,
              title: 'ขั้นที่ 3 · ล็อกเป้าสีทอง + อมตะ',
              effectSummary: 'ไฮไลต์ตัวเลขที่ถูกด้วยสีทองทุกเวฟ + ไม่เสียพลังชีวิต',
              hint: 'ยิงวงกลมสีทองให้ครบทุกเวฟแล้วนำตัวเลขที่ได้ไปกรอกคำตอบ',
            },
          ]}
          assistContent={
            assistTier >= 3 ? (
              <div className="flex flex-wrap gap-2 rounded-lg border border-zinc-800 bg-[#080A0D] p-3 font-mono text-xs text-emerald-300">
                {dtmfTones.map(([lo, hi], i) => (
                  <span key={i} className="rounded border border-zinc-800 px-2 py-1">
                    #{i + 1}: [{lo}Hz / {hi}Hz]
                  </span>
                ))}
              </div>
            ) : undefined
          }
        />
      </div>
    </section>
  );
}
