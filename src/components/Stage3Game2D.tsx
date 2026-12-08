import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Gamepad2,
  Heart,
  RotateCcw,
  Shield,
  Zap,
} from 'lucide-react';
import { decryptTextWithChain, normalizeAnswer, verifyAnswer } from '../utils/crypto';
import { DifficultyReducer } from './DifficultyReducer';

interface Stage3Game2DProps {
  stage3Hash: string;
  rewardCipher: string;
  priorAnswers: [string, string];
  isSolved: boolean;
  savedAnswer?: string;
  onSolved: (answer: string) => void;
  onGoNext: () => void;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Sentinel {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface LaserTurret {
  x: number;
  y: number;
  angle: number;
  speed: number;
  len: number;
}

interface PulseMine {
  x: number;
  y: number;
  phase: number;
  maxR: number;
}

interface DataNode {
  x: number;
  y: number;
  collected: boolean;
}

const ARENA_W = 680;
const ARENA_H = 420;
const PLAYER_R = 11;

const WALLS: Rect[] = [
  { x: 0, y: 0, w: ARENA_W, h: 16 },
  { x: 0, y: ARENA_H - 16, w: ARENA_W, h: 16 },
  { x: 0, y: 0, w: 16, h: ARENA_H },
  { x: ARENA_W - 16, y: 0, w: 16, h: ARENA_H },
  { x: 120, y: 16, w: 18, h: 135 },
  { x: 120, y: 245, w: 18, h: 159 },
  { x: 250, y: 95, w: 180, h: 18 },
  { x: 250, y: 305, w: 180, h: 18 },
  { x: 250, y: 113, w: 18, h: 65 },
  { x: 412, y: 240, w: 18, h: 65 },
  { x: 542, y: 16, w: 18, h: 155 },
  { x: 542, y: 265, w: 18, h: 139 },
];

function playBeep(freq: number, dur = 0.08, type: OscillatorType = 'sine') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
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

function circleRectCollide(cx: number, cy: number, cr: number, r: Rect): boolean {
  const closestX = Math.max(r.x, Math.min(cx, r.x + r.w));
  const closestY = Math.max(r.y, Math.min(cy, r.y + r.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < cr * cr;
}

function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}

export function Stage3Game2D({
  stage3Hash,
  rewardCipher,
  priorAnswers,
  isSolved,
  savedAnswer,
  onSolved,
  onGoNext,
}: Stage3Game2DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const joyPadRef = useRef<HTMLDivElement | null>(null);

  const [assistTier, setAssistTier] = useState<0 | 1 | 2 | 3>(0);
  const [gameStatus, setGameStatus] = useState<'READY' | 'PLAYING' | 'LOST' | 'WON'>(
    isSolved ? 'WON' : 'READY',
  );
  const [hpDisplay, setHpDisplay] = useState<number>(3);
  const [nodesDisplay, setNodesDisplay] = useState<number>(0);
  const [dashReady, setDashReady] = useState<boolean>(true);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [answer, setAnswer] = useState<string>(savedAnswer ?? '');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const assistRef = useRef(assistTier);
  assistRef.current = assistTier;

  const simRef = useRef({
    status: (isSolved ? 'WON' : 'READY') as 'READY' | 'PLAYING' | 'LOST' | 'WON',
    px: 64,
    py: 210,
    hp: 3,
    invulnTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashVx: 1,
    dashVy: 0,
    shakeTimer: 0,
    keys: {} as Record<string, boolean>,
    joyVec: { x: 0, y: 0 },
    nodes: [] as DataNode[],
    sentinels: [] as Sentinel[],
    lasers: [] as LaserTurret[],
    mines: [] as PulseMine[],
  });

  const unlockedSecretCode = useMemo(() => {
    if (gameStatus !== 'WON') return '';
    return decryptTextWithChain(rewardCipher, priorAnswers);
  }, [gameStatus, rewardCipher, priorAnswers]);

  const scrambledChips = useMemo(() => {
    if (!unlockedSecretCode) return [];
    const items = unlockedSecretCode.split('').map((ch, idx) => ({ pos: idx + 1, ch }));
    const odds = items.filter((it) => it.pos % 2 === 1).reverse();
    const evens = items.filter((it) => it.pos % 2 === 0);
    return [...odds, ...evens];
  }, [unlockedSecretCode]);

  const resetArena = useCallback(() => {
    const s = simRef.current;
    const maxHp = assistRef.current >= 1 ? 5 : 3;
    s.status = 'PLAYING';
    s.px = 64;
    s.py = 210;
    s.hp = maxHp;
    s.invulnTimer = 0.8;
    s.dashTimer = 0;
    s.dashCooldown = 0;
    s.shakeTimer = 0;
    s.nodes = [
      { x: 64, y: 58, collected: false },
      { x: 64, y: 362, collected: false },
      { x: 340, y: 54, collected: false },
      { x: 616, y: 60, collected: false },
      { x: 616, y: 362, collected: false },
    ];
    s.sentinels = [
      { x: 192, y: 60, vx: 0, vy: 175, r: 10 },
      { x: 486, y: 350, vx: 0, vy: -188, r: 10 },
      { x: 340, y: 155, vx: 205, vy: 0, r: 10 },
      { x: 340, y: 265, vx: -205, vy: 0, r: 10 },
    ];
    s.lasers = [
      { x: 192, y: 210, angle: 0, speed: 1.9, len: 74 },
      { x: 486, y: 210, angle: Math.PI / 2, speed: -2.1, len: 74 },
    ];
    s.mines = [
      { x: 64, y: 130, phase: 0, maxR: 34 },
      { x: 340, y: 368, phase: 1.6, maxR: 36 },
      { x: 616, y: 210, phase: 2.8, maxR: 38 },
    ];
    setHpDisplay(maxHp);
    setNodesDisplay(0);
    setDashReady(true);
    setGameStatus('PLAYING');
  }, []);

  const triggerDash = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.dashCooldown > 0 || s.dashTimer > 0) return;

    let dx = s.joyVec.x;
    let dy = s.joyVec.y;
    if (s.keys['KeyW'] || s.keys['ArrowUp']) dy -= 1;
    if (s.keys['KeyS'] || s.keys['ArrowDown']) dy += 1;
    if (s.keys['KeyA'] || s.keys['ArrowLeft']) dx -= 1;
    if (s.keys['KeyD'] || s.keys['ArrowRight']) dx += 1;

    const len = Math.hypot(dx, dy);
    if (len > 0.05) {
      s.dashVx = dx / len;
      s.dashVy = dy / len;
    }
    s.dashTimer = 0.19;
    s.invulnTimer = Math.max(s.invulnTimer, 0.25);
    s.dashCooldown = assistRef.current >= 1 ? 1.0 : 2.0;
    setDashReady(false);
    playBeep(740, 0.07, 'triangle');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (simRef.current.status === 'PLAYING') e.preventDefault();
      }
      simRef.current.keys[e.code] = true;
      if (e.code === 'Space' || e.code === 'ShiftLeft') {
        triggerDash();
      }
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
  }, [triggerDash]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.035, (now - lastTime) / 1000);
      lastTime = now;
      const s = simRef.current;
      const tier = assistRef.current;
      const enemyScale = tier >= 2 ? 0.55 : 1.0;

      if (s.status === 'PLAYING') {
        if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);
        if (s.shakeTimer > 0) s.shakeTimer = Math.max(0, s.shakeTimer - dt);
        if (s.dashCooldown > 0) {
          s.dashCooldown = Math.max(0, s.dashCooldown - dt);
          if (s.dashCooldown === 0) setDashReady(true);
        }

        let vx = s.joyVec.x;
        let vy = s.joyVec.y;
        if (s.keys['KeyW'] || s.keys['ArrowUp']) vy -= 1;
        if (s.keys['KeyS'] || s.keys['ArrowDown']) vy += 1;
        if (s.keys['KeyA'] || s.keys['ArrowLeft']) vx -= 1;
        if (s.keys['KeyD'] || s.keys['ArrowRight']) vx += 1;

        let speed = 165;
        if (s.dashTimer > 0) {
          s.dashTimer = Math.max(0, s.dashTimer - dt);
          vx = s.dashVx;
          vy = s.dashVy;
          speed = 420;
        } else {
          const mag = Math.hypot(vx, vy);
          if (mag > 1) {
            vx /= mag;
            vy /= mag;
          }
          if (mag > 0.1) {
            s.dashVx = vx / (mag || 1);
            s.dashVy = vy / (mag || 1);
          }
        }

        const nextX = s.px + vx * speed * dt;
        if (!WALLS.some((w) => circleRectCollide(nextX, s.py, PLAYER_R, w))) {
          s.px = nextX;
        } else if (Math.abs(vx) > 0.25) {
          for (const nudge of [-5, 5]) {
            if (!WALLS.some((w) => circleRectCollide(nextX, s.py + nudge, PLAYER_R, w))) {
              s.py += nudge * 0.45;
              s.px = nextX;
              break;
            }
          }
        }
        const nextY = s.py + vy * speed * dt;
        if (!WALLS.some((w) => circleRectCollide(s.px, nextY, PLAYER_R, w))) {
          s.py = nextY;
        } else if (Math.abs(vy) > 0.25) {
          for (const nudge of [-5, 5]) {
            if (!WALLS.some((w) => circleRectCollide(s.px + nudge, nextY, PLAYER_R, w))) {
              s.px += nudge * 0.45;
              s.py = nextY;
              break;
            }
          }
        }

        for (const sen of s.sentinels) {
          const sx = sen.x + sen.vx * enemyScale * dt;
          const sy = sen.y + sen.vy * enemyScale * dt;
          if (WALLS.some((w) => circleRectCollide(sx, sen.y, sen.r, w))) {
            sen.vx *= -1;
          } else {
            sen.x = sx;
          }
          if (WALLS.some((w) => circleRectCollide(sen.x, sy, sen.r, w))) {
            sen.vy *= -1;
          } else {
            sen.y = sy;
          }
        }

        for (const las of s.lasers) {
          las.angle += las.speed * enemyScale * dt;
        }
        for (const mine of s.mines) {
          mine.phase = (mine.phase + dt * 1.45 * enemyScale) % (Math.PI * 2);
        }

        let collectedCount = 0;
        for (const node of s.nodes) {
          if (!node.collected && Math.hypot(s.px - node.x, s.py - node.y) < PLAYER_R + 11) {
            node.collected = true;
            playBeep(880, 0.09, 'sine');
          }
          if (node.collected) collectedCount++;
        }
        setNodesDisplay(collectedCount);

        if (
          collectedCount === s.nodes.length &&
          Math.hypot(s.px - 340, s.py - 210) < PLAYER_R + 18
        ) {
          s.status = 'WON';
          setGameStatus('WON');
          playBeep(1046, 0.22, 'triangle');
        }

        if (s.invulnTimer <= 0 && s.status === 'PLAYING' && tier < 3) {
          let hit = false;
          for (const sen of s.sentinels) {
            if (Math.hypot(s.px - sen.x, s.py - sen.y) < PLAYER_R + sen.r - 2) {
              hit = true;
            }
          }
          for (const las of s.lasers) {
            const x1 = las.x - Math.cos(las.angle) * las.len;
            const y1 = las.y - Math.sin(las.angle) * las.len;
            const x2 = las.x + Math.cos(las.angle) * las.len;
            const y2 = las.y + Math.sin(las.angle) * las.len;
            if (distToSegment(s.px, s.py, x1, y1, x2, y2) < PLAYER_R + 3) {
              hit = true;
            }
          }
          const mineScale = tier >= 2 ? 0.65 : 1.0;
          for (const mine of s.mines) {
            const pulse = Math.sin(mine.phase);
            if (pulse > 0.45) {
              const activeR = mine.maxR * mineScale * ((pulse - 0.45) / 0.55);
              if (Math.hypot(s.px - mine.x, s.py - mine.y) < PLAYER_R + activeR) {
                hit = true;
              }
            }
          }
          if (hit) {
            s.hp -= 1;
            s.invulnTimer = 1.1;
            s.shakeTimer = 0.25;
            setHpDisplay(s.hp);
            playBeep(170, 0.16, 'sawtooth');
            if (s.hp <= 0) {
              s.status = 'LOST';
              setGameStatus('LOST');
            }
          }
        }
      }

      ctx.save();
      if (s.shakeTimer > 0) {
        ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
      }

      ctx.fillStyle = '#07090C';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      ctx.strokeStyle = 'rgba(34, 197, 94, 0.06)';
      ctx.lineWidth = 1;
      for (let gx = 34; gx < ARENA_W; gx += 34) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, ARENA_H);
        ctx.stroke();
      }
      for (let gy = 34; gy < ARENA_H; gy += 34) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(ARENA_W, gy);
        ctx.stroke();
      }

      ctx.fillStyle = '#18202B';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      for (const w of WALLS) {
        ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.strokeRect(w.x, w.y, w.w, w.h);
      }

      const allCollected = s.nodes.length > 0 && s.nodes.every((n) => n.collected);
      ctx.beginPath();
      ctx.arc(340, 210, 20, 0, Math.PI * 2);
      ctx.strokeStyle = allCollected ? '#22C55E' : '#3F3F46';
      ctx.lineWidth = allCollected ? 3 : 1.5;
      ctx.stroke();
      if (allCollected) {
        ctx.fillStyle = 'rgba(34, 197, 94, 0.18)';
        ctx.fill();
      }

      const mineScale = tier >= 2 ? 0.65 : 1.0;
      for (const mine of s.mines) {
        ctx.beginPath();
        ctx.arc(mine.x, mine.y, mine.maxR * mineScale, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(249, 115, 22, 0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();

        const pulse = Math.sin(mine.phase);
        if (pulse > 0.45) {
          const activeR = mine.maxR * mineScale * ((pulse - 0.45) / 0.55);
          ctx.beginPath();
          ctx.arc(mine.x, mine.y, activeR, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
          ctx.fill();
          ctx.strokeStyle = '#EF4444';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(mine.x, mine.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = pulse > 0 ? '#F97316' : '#52525B';
        ctx.fill();
      }

      for (const las of s.lasers) {
        const x1 = las.x - Math.cos(las.angle) * las.len;
        const y1 = las.y - Math.sin(las.angle) * las.len;
        const x2 = las.x + Math.cos(las.angle) * las.len;
        const y2 = las.y + Math.sin(las.angle) * las.len;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 3.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(las.x, las.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#F97316';
        ctx.fill();
      }

      for (const node of s.nodes) {
        if (node.collected) continue;
        ctx.save();
        ctx.translate(node.x, node.y);
        ctx.rotate(now * 0.003);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(-7, -7, 14, 14);
        ctx.strokeStyle = '#BAE6FD';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-7, -7, 14, 14);
        ctx.restore();
      }

      for (const sen of s.sentinels) {
        ctx.beginPath();
        ctx.arc(sen.x, sen.y, sen.r, 0, Math.PI * 2);
        ctx.fillStyle = '#EF4444';
        ctx.fill();
        ctx.strokeStyle = '#FCA5A5';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      if (s.status !== 'READY') {
        const blink = s.invulnTimer > 0 && Math.floor(now / 60) % 2 === 0;
        ctx.beginPath();
        ctx.arc(s.px, s.py, PLAYER_R, 0, Math.PI * 2);
        ctx.fillStyle =
          tier >= 3
            ? '#FACC15'
            : s.dashTimer > 0
              ? '#FACC15'
              : blink
                ? 'rgba(34, 197, 94, 0.4)'
                : '#22C55E';
        ctx.fill();
        ctx.strokeStyle = '#ECFDF5';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.restore();
      animId = window.requestAnimationFrame(step);
    };

    animId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(animId);
  }, []);

  const updateJoystick = (clientX: number, clientY: number) => {
    const pad = joyPadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width / 2 - 14;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    simRef.current.joyVec = { x: dx / maxR, y: dy / maxR };
  };

  const resetJoystick = () => {
    setJoyKnob({ x: 0, y: 0 });
    simRef.current.joyVec = { x: 0, y: 0 };
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeAnswer(answer);
    if (!clean) {
      setErrorMsg('ยังไม่ได้กรอกรหัสเลย! ต้องเล่นเกม 2D ให้ผ่านก่อนถึงจะได้รหัสนะ');
      return;
    }
    if (verifyAnswer(clean, stage3Hash)) {
      setErrorMsg('');
      onSolved(clean);
    } else {
      setErrorMsg('รหัสไม่ถูกต้อง! เก็บ Core ให้ครบ 5 จุดแล้วเข้าประตูกลางเพื่อถอดรหัสจริง');
    }
  };

  return (
    <section aria-labelledby="stage3-2d-title" className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ 3 จาก 8</span>
          <span aria-hidden="true">·</span>
          <span>เกม 2D Tactical Stealth · Core Breach Arena</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-medium">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1
          id="stage3-2d-title"
          className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
          style={{ textWrap: 'balance' }}
        >
          เขาวงกตเก็บคอร์พลังงาน 2 มิติ (Core Breach 2D)
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
          บังคับโดรนเก็บ <span className="font-semibold text-sky-400">Data Core สีฟ้าทั้ง 5 จุด</span>{' '}
          ให้ครบโดยหลบลูกกลมสีแดง เลเซอร์หมุน และกับระเบิดคลื่นพลัง แล้ววิ่งเข้าวงกลมสีเขียวกลางจอ
        </p>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] px-4 py-2.5 text-xs font-mono">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-zinc-200 tabular-nums">
              <Heart className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />
              <span>เกราะ: {hpDisplay}/{assistTier >= 1 ? 5 : 3}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-sky-300 tabular-nums">
              <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Data Core: {nodesDisplay}/5</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className={dashReady ? 'text-emerald-400' : 'text-zinc-500'}>
              {dashReady ? 'Phase Dash: พร้อม' : 'Phase Dash: คูลดาวน์'}
            </span>
            {gameStatus === 'PLAYING' && (
              <button
                type="button"
                onClick={resetArena}
                className="inline-flex items-center gap-1 rounded border border-zinc-700 px-2.5 py-1 text-zinc-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>เริ่มใหม่</span>
              </button>
            )}
          </div>
        </div>

        <div className="relative flex min-h-[225px] items-center justify-center overflow-hidden rounded-lg border border-zinc-800 bg-[#07090C] sm:min-h-0">
          <canvas
            ref={canvasRef}
            width={ARENA_W}
            height={ARENA_H}
            style={{ touchAction: 'none' }}
            className="block h-auto w-full aspect-[680/420]"
          />

          {gameStatus === 'READY' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 overflow-y-auto bg-[#07090C]/88 p-3 text-center sm:gap-4 sm:p-6">
              <Gamepad2 className="hidden h-9 w-9 text-emerald-400 sm:block" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-base font-bold text-white sm:text-lg">พร้อมเก็บ Data Core ทั้ง 5 จุดหรือยัง?</h2>
                <p className="max-w-md text-xs text-zinc-300">
                  คอม: WASD เดิน · Space เพื่อ Phase Dash / มือถือ: ใช้จอยสติ๊กและปุ่ม Dash ด้านล่าง
                </p>
              </div>
              <button
                type="button"
                onClick={resetArena}
                className="min-h-[44px] rounded-lg bg-emerald-500 px-6 py-2 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
              >
                เริ่มเกม 2D
              </button>
            </div>
          )}

          {gameStatus === 'LOST' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 overflow-y-auto bg-[#07090C]/92 p-3 text-center sm:gap-4 sm:p-6">
              <div className="text-lg font-bold text-red-400 sm:text-xl">พลังเกราะหมดแล้ว</div>
              <p className="text-xs text-zinc-300">
                ลองใหม่หรือกดขอคำใบ้ / ลดความยากด้านล่างได้
              </p>
              <button
                type="button"
                onClick={resetArena}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-orange-500 px-5 py-2 text-sm font-semibold text-zinc-950 hover:bg-orange-400 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>ลองใหม่อีกครั้ง</span>
              </button>
            </div>
          )}

          {gameStatus === 'WON' && unlockedSecretCode && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 overflow-y-auto bg-[#07090C]/94 p-3 text-center sm:gap-3 sm:p-5">
              <div className="text-[11px] font-mono text-emerald-400">CORE BREACH COMPLETE</div>
              <h2 className="text-base font-bold text-white sm:text-xl">
                ปลดล็อกชิ้นส่วนรหัสทั้ง {scrambledChips.length} ตำแหน่งแล้ว
              </h2>
              <p className="max-w-md text-xs text-zinc-300">
                เรียงตัวอักษรตามหมายเลขตำแหน่ง <span className="font-mono text-emerald-300">1 → {scrambledChips.length}</span> แล้วกรอกลงในช่องคำตอบด้านล่าง
              </p>
              <div className="flex flex-wrap justify-center gap-1.5 max-w-md">
                {scrambledChips.map((item) => (
                  <span
                    key={item.pos}
                    className="rounded-md border border-emerald-500/45 bg-[#0D1411] px-2.5 py-1 font-mono text-xs text-emerald-300 sm:text-sm"
                  >
                    <span className="text-zinc-400">#{item.pos}:</span> {item.ch}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={resetArena}
                className="min-h-[40px] rounded-lg border border-zinc-700 px-4 py-1.5 text-xs text-zinc-200 hover:text-white cursor-pointer"
              >
                เล่นอีกรอบ
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] p-3 sm:p-4">
          <div className="flex items-center gap-3">
            <div
              ref={joyPadRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                updateJoystick(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (e.buttons > 0 || e.pressure > 0) {
                  updateJoystick(e.clientX, e.clientY);
                }
              }}
              onPointerUp={resetJoystick}
              onPointerCancel={resetJoystick}
              onContextMenu={(e) => e.preventDefault()}
              style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
              aria-label="จอยสติ๊กบังคับทิศทาง"
              className="relative flex h-24 w-24 items-center justify-center rounded-full border border-zinc-700 bg-[#10141A] select-none cursor-grab active:cursor-grabbing"
            >
              <div
                className="h-9 w-9 rounded-full border border-emerald-300 bg-emerald-500/80 shadow"
                style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
              />
            </div>
            <div className="hidden sm:block text-xs text-zinc-400 leading-relaxed">
              ลากจอยสติ๊กบนมือถือ<br />
              หรือใช้ปุ่ม WASD / ลูกศร
            </div>
          </div>

          <button
            type="button"
            onClick={triggerDash}
            disabled={!dashReady || gameStatus !== 'PLAYING'}
            onContextMenu={(e) => e.preventDefault()}
            style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
            className={`inline-flex min-h-[52px] items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 select-none ${
              dashReady && gameStatus === 'PLAYING'
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 cursor-pointer'
                : 'border-zinc-800 bg-zinc-900 text-zinc-500 cursor-not-allowed'
            }`}
          >
            <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>PHASE DASH</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="border-t border-zinc-800/80 pt-5">
          <label htmlFor="stage3-2d-input" className="block text-sm font-medium text-zinc-200">
            กรอกรหัสที่ได้หลังจากเอาชนะเกม 2D
          </label>
          <div className="mt-2.5 flex flex-col gap-3 sm:flex-row">
            <input
              id="stage3-2d-input"
              type="text"
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value.toUpperCase());
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="ผ่านเกมเพื่อรับรหัส..."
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
                <span>ผ่านด่าน 2D แล้ว! ปลดล็อกห้องนิรภัย 3D (ด่านที่ 4)</span>
              </div>
              <button
                type="button"
                onClick={onGoNext}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ไปด่านที่ 4 (3D)</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}
        </form>

        <DifficultyReducer
          currentTier={assistTier}
          onUnlockNextTier={(next) => {
            setAssistTier(next);
            if (next === 1 && simRef.current.status === 'PLAYING') {
              simRef.current.hp = Math.min(5, simRef.current.hp + 2);
              setHpDisplay(simRef.current.hp);
            }
          }}
          tiers={[
            {
              level: 1,
              title: 'ขั้น 1 · เกราะ 5 + Dash ไว',
              effectSummary: 'เพิ่มเกราะเป็น 5 ช่อง และลดคูลดาวน์ Phase Dash เหลือ 1 วินาที',
              hint: 'Phase Dash ทำให้หลบจุดที่เลเซอร์หมุนหรือลูกกลมแดงพาดผ่านได้ชั่วขณะ',
            },
            {
              level: 2,
              title: 'ขั้น 2 · สโลว์ศัตรู 45%',
              effectSummary: 'ลดความเร็วลูกกลมกับเลเซอร์ลง 45% และลดรัศมีคลื่นระเบิด',
              hint: 'เก็บ Data Core สีฟ้าทั้ง 5 จุดให้ครบ แล้วจึงวิ่งเข้าวงกลมสีเขียวกลางห้อง',
            },
            {
              level: 3,
              title: 'ขั้น 3 · โหมดเกราะอมตะ',
              effectSummary: 'ไม่รับความเสียหายจากกับดักและลูกกลมทุกชนิด',
              hint: 'เมื่อผ่านด่าน ให้นำตัวอักษรมาเรียงตามเลข #1 → #N เพื่อกรอกคำตอบ',
            },
          ]}
        />
      </div>
    </section>
  );
}
