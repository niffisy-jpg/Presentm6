import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Flame, HeartPulse, Play, Repeat, RotateCcw, Sword, Zap } from 'lucide-react';
import type { AssistTier, StageNumber } from '../types';
import { startBgm, stopBgm } from '../utils/bgm';
import {
  drawCyberBackdrop,
  drawGlowOrb,
  drawSlashArc,
  drawTelegraphSpark,
  drawTopDownHero,
  updateAndDrawPopups,
  updateAndDrawShockwaves,
  updateAndDrawSparks,
  type FloatingPopup,
  type ShockwaveRing,
  type SparkParticle,
} from '../utils/canvas2dVfx';
import { decryptTextWithChain } from '../utils/crypto';
import { sfx } from '../utils/sfx';
import { DifficultyReducer, type DifficultyTierSpec } from './DifficultyReducer';
import { AnalogJoystick, TelegraphLegend, TouchActionButton } from './MobileTouchPad';
import { StageCodeForm } from './StageCodeForm';
import { StageTutorialBar } from './StageTutorialBar';

interface StageProps {
  stageNumber: StageNumber;
  stageHash: string;
  rewardCipher: string;
  priorAnswers: string[];
  isSolved: boolean;
  savedAnswer?: string;
  onSolved: (answer: string) => void;
  onGoNext: () => void;
}

const W = 720;
const H = 385;
const BOSS_HP_MAX = 320;

const ASSIST_TIERS: [
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
] = [
  { level: 1, title: 'ตัวช่วย 1 · เลือดเพิ่ม', effectSummary: 'เพิ่มพลังชีวิตเป็น 145', hint: 'เมื่อเกราะบอสเป็นสีส้ม (ARMOR) ให้สลับโหมดเป็น Breaker (Q) เพื่อฟันทำลายเกราะ' },
  { level: 2, title: 'ตัวช่วย 2 · เกจขึ้นไว', effectSummary: 'เก็บเกจพลังงานเร็วขึ้น +50%', hint: 'เมื่อบอสกางม่านสีฟ้า (BARRIER) ให้เข้าใกล้แล้วกด Surge Nova (100 เกจ) เพื่อเจาะม่านทันที' },
  { level: 3, title: 'ตัวช่วย 3 · ลดความแรงกระสุน', effectSummary: 'ลดความเสียหายกระสุนลง 30%', hint: 'โหมด Fast Blade เก็บเกจเร็วที่สุด เหมาะไว้ฟันเก็บเกจก่อนเปลี่ยนท่า' },
  { level: 4, title: 'ตัวช่วย 4 · บอสยิงช้าลง', effectSummary: 'ชะลอความเร็วกระสุนและเลเซอร์ลง 28%', hint: 'อย่าลืมใช้ Mend Pulse (100 เกจ) ฟื้นฟู HP เมื่อเลือดต่ำกว่าครึ่ง' },
  { level: 5, title: 'ตัวช่วย 5 · เกจฟื้นอัตโนมัติ', effectSummary: 'เกจพลังงานเพิ่มอัตโนมัติต่อเนื่อง', hint: 'กด Dash หลบทะลุลูกกระสุนหมุนและลำแสงกวาดเพื่อเข้าประชิดได้ปลอดภัย' },
];

type Stance = 'FAST' | 'BREAKER';
type BossShield = 'ARMOR' | 'BARRIER' | 'OPEN';

export function Stage3TwinSurge2D({
  stageNumber,
  stageHash,
  rewardCipher,
  priorAnswers,
  isSolved,
  savedAnswer,
  onSolved,
  onGoNext,
}: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [assistTier, setAssistTier] = useState<AssistTier>(0);
  const assistRef = useRef<AssistTier>(0);
  assistRef.current = assistTier;

  const [isTutorial, setIsTutorial] = useState(false);
  const tutorialRef = useRef(false);
  tutorialRef.current = isTutorial;
  const [drills, setDrills] = useState({ switched: false, brokeArmor: false, usedNova: false });

  const [status, setStatus] = useState<'READY' | 'PLAYING' | 'LOST' | 'WON'>(isSolved ? 'WON' : 'READY');
  const [hud, setHud] = useState<{
    hp: number;
    maxHp: number;
    bossHp: number;
    charge: number;
    stance: Stance;
    shield: BossShield;
  }>({ hp: 100, maxHp: 100, bossHp: BOSS_HP_MAX, charge: 40, stance: 'FAST', shield: 'ARMOR' });

  const keysRef = useRef<Record<string, boolean>>({});
  const joyRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const simRef = useRef({
    status: isSolved ? ('WON' as const) : ('READY' as 'READY' | 'PLAYING' | 'LOST' | 'WON'),
    px: 140,
    py: H / 2,
    aimX: 1,
    aimY: 0,
    hp: 100,
    maxHp: 100,
    charge: 40,
    stance: 'FAST' as Stance,
    invuln: 0,
    dashCd: 0,
    dashTimer: 0,
    atkCd: 0,
    atkFlash: 0,

    bx: 530,
    by: H / 2,
    bossHp: BOSS_HP_MAX,
    shield: 'ARMOR' as BossShield,
    shieldHp: 75,
    shieldTimer: 10,
    spinAngle: 0,
    shootCd: 0.9,
    aimedCd: 2.3,
    aimWarn: 0,
    sweepAngle: 0,
    novaFlash: 0,
    shake: 0,
    bullets: [] as Array<{ x: number; y: number; vx: number; vy: number; r: number; kind: 'SPIRAL' | 'AIM' }>,
    sparks: [] as SparkParticle[],
    rings: [] as ShockwaveRing[],
    popups: [] as FloatingPopup[],
  });

  const revealedCode = decryptTextWithChain(rewardCipher, priorAnswers);

  const pushSparks = (x: number, y: number, color: string, count = 10) => {
    const arr = simRef.current.sparks;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 200;
      const life = 0.25 + Math.random() * 0.25;
      arr.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life, maxLife: life, size: 2.2, color });
    }
  };

  const pushRing = (x: number, y: number, color: string, maxR = 140) => {
    simRef.current.rings.push({ x, y, r: 12, maxR, color, life: 0.38, maxLife: 0.38 });
  };

  const pushPopup = (x: number, y: number, text: string, color: string) => {
    simRef.current.popups.push({ x, y, vy: -40, text, color, life: 0.8, maxLife: 0.8 });
  };

  const startGame = useCallback((tutMode = tutorialRef.current) => {
    setIsTutorial(tutMode);
    tutorialRef.current = tutMode;
    if (tutMode) setDrills({ switched: false, brokeArmor: false, usedNova: false });
    const maxHp = assistRef.current >= 1 ? 145 : 100;
    const s = simRef.current;
    s.status = 'PLAYING';
    s.px = 140;
    s.py = H / 2;
    s.hp = maxHp;
    s.maxHp = maxHp;
    s.charge = tutMode ? 120 : 45;
    s.stance = 'FAST';
    s.invuln = 0;
    s.dashCd = 0;
    s.dashTimer = 0;
    s.atkCd = 0;
    s.atkFlash = 0;
    s.bx = 530;
    s.by = H / 2;
    s.bossHp = BOSS_HP_MAX;
    s.shield = 'ARMOR';
    s.shieldHp = 75;
    s.shieldTimer = 10;
    s.shootCd = 0.9;
    s.aimedCd = 2.4;
    s.aimWarn = 0;
    s.novaFlash = 0;
    s.shake = 0;
    s.bullets = [];
    s.sparks = [];
    s.rings = [];
    s.popups = [];
    setStatus('PLAYING');
    startBgm(3);
  }, []);

  const handleToggleTutorial = useCallback(() => {
    startGame(!tutorialRef.current);
  }, [startGame]);

  const toggleStance = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING') return;
    s.stance = s.stance === 'FAST' ? 'BREAKER' : 'FAST';
    if (tutorialRef.current) {
      setDrills((d) => (d.switched ? d : { ...d, switched: true }));
    }
    sfx.pickup();
    pushRing(s.px, s.py, s.stance === 'FAST' ? '#38BDF8' : '#FB923C', 54);
    pushPopup(s.px, s.py - 28, s.stance === 'FAST' ? 'FAST BLADE' : 'BREAKER!', s.stance === 'FAST' ? '#38BDF8' : '#FB923C');
  }, []);

  const triggerAttack = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.atkCd > 0) return;
    const tier = assistRef.current;
    s.atkCd = s.stance === 'FAST' ? 0.19 : 0.46;
    s.atkFlash = 0.16;
    sfx.slash();

    const range = s.stance === 'FAST' ? 76 : 102;
    const dist = Math.hypot(s.px - s.bx, s.py - s.by);
    if (dist <= range) {
      const gain = (s.stance === 'FAST' ? 24 : 16) * (tier >= 2 || tutorialRef.current ? 1.5 : 1);
      s.charge = Math.min(200, s.charge + gain);

      if (s.shield === 'ARMOR') {
        if (s.stance === 'BREAKER') {
          s.shieldHp -= 24;
          s.bossHp -= 15;
          sfx.hit();
          pushPopup(s.bx, s.by - 32, '-15 ARMOR', '#FB923C');
        } else {
          s.shieldHp -= 4;
          s.bossHp -= 3;
          sfx.parry();
          pushPopup(s.bx, s.by - 32, 'RESIST -3', '#94A3B8');
        }
        if (s.shieldHp <= 0) {
          s.shield = 'OPEN';
          s.shieldTimer = 5.2;
          s.shake = 7;
          sfx.breakStun();
          pushRing(s.bx, s.by, '#FACC15', 110);
          pushPopup(s.bx, s.by - 50, 'ARMOR BROKEN!', '#FACC15');
          if (tutorialRef.current) {
            setDrills((d) => (d.brokeArmor ? d : { ...d, brokeArmor: true }));
          }
        }
      } else if (s.shield === 'BARRIER') {
        s.bossHp -= 2;
        sfx.parry();
        pushPopup(s.bx, s.by - 32, 'BARRIER -2', '#38BDF8');
      } else {
        const dmg = s.stance === 'BREAKER' ? 28 : 17;
        s.bossHp -= dmg;
        sfx.hit();
        pushPopup(s.bx, s.by - 32, `-${dmg}!`, '#FACC15');
      }
      pushSparks(s.bx, s.by, s.stance === 'FAST' ? '#38BDF8' : '#F97316', 10);

      if (s.bossHp <= 0) {
        if (tutorialRef.current) {
          s.bossHp = BOSS_HP_MAX;
          s.shield = 'BARRIER';
          s.shieldTimer = 10;
          pushRing(s.bx, s.by, '#4ADE80', 140);
          pushPopup(s.bx, s.by - 48, 'รีเซ็ตหุ่นฝึก!', '#38BDF8');
          sfx.win();
        } else {
          s.bossHp = 0;
          s.status = 'WON';
          setStatus('WON');
          stopBgm();
          sfx.win();
        }
      }
    }
  }, []);

  const useSurgeNova = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.charge < 100) return;
    s.charge -= 100;
    s.novaFlash = 0.42;
    s.shake = 8;
    s.bullets = s.bullets.filter((b) => Math.hypot(b.x - s.px, b.y - s.py) > 190);
    pushRing(s.px, s.py, '#38BDF8', 200);
    sfx.breakStun();

    const dist = Math.hypot(s.px - s.bx, s.py - s.by);
    if (dist <= 205) {
      if (tutorialRef.current) {
        setDrills((d) => (d.usedNova ? d : { ...d, usedNova: true }));
      }
      if (s.shield === 'BARRIER') {
        s.shield = 'OPEN';
        s.shieldTimer = 5.5;
        s.bossHp -= 42;
        pushPopup(s.bx, s.by - 48, 'BARRIER SHATTER -42!', '#38BDF8');
      } else {
        const d = s.shield === 'OPEN' ? 52 : 30;
        s.bossHp -= d;
        pushPopup(s.bx, s.by - 48, `NOVA -${d}!`, '#4ADE80');
      }
      pushSparks(s.bx, s.by, '#38BDF8', 20);
      if (s.bossHp <= 0) {
        if (tutorialRef.current) {
          s.bossHp = BOSS_HP_MAX;
          pushPopup(s.bx, s.by - 48, 'รีเซ็ตหุ่นฝึก!', '#38BDF8');
          sfx.win();
        } else {
          s.bossHp = 0;
          s.status = 'WON';
          setStatus('WON');
          stopBgm();
          sfx.win();
        }
      }
    } else {
      pushPopup(s.px, s.py - 32, 'ไกลเกินไป!', '#FCA5A5');
    }
  }, []);

  const useMendPulse = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.charge < 100) return;
    s.charge -= 100;
    s.hp = Math.min(s.maxHp, s.hp + 52);
    sfx.pickup();
    pushRing(s.px, s.py, '#4ADE80', 75);
    pushPopup(s.px, s.py - 28, '+52 HP', '#4ADE80');
  }, []);

  const triggerDash = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.dashCd > 0) return;
    s.dashTimer = 0.19;
    s.dashCd = 0.5;
    s.invuln = Math.max(s.invuln, 0.27);
    sfx.dash();
    pushSparks(s.px, s.py, '#38BDF8', 8);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (simRef.current.status !== 'PLAYING') return;
      if (e.code === 'KeyQ' || e.code === 'Tab') {
        e.preventDefault();
        toggleStance();
      } else if (e.code === 'KeyJ') {
        e.preventDefault();
        triggerAttack();
      } else if (e.code === 'Digit1' || e.code === 'KeyU') {
        e.preventDefault();
        useSurgeNova();
      } else if (e.code === 'Digit2' || e.code === 'KeyI') {
        e.preventDefault();
        useMendPulse();
      } else if (e.code === 'Space' || e.code === 'ShiftLeft') {
        e.preventDefault();
        triggerDash();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [toggleStance, triggerAttack, triggerDash, useMendPulse, useSurgeNova]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    let hudAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.035, (now - last) / 1000);
      last = now;
      const s = simRef.current;
      const tier = assistRef.current;
      const isTut = tutorialRef.current;

      if (s.status === 'PLAYING') {
        if (tier >= 5 || isTut) s.charge = Math.min(200, s.charge + (isTut ? 28 : 18) * dt);
        if (isTut && s.hp < s.maxHp) s.hp = Math.min(s.maxHp, s.hp + 10 * dt);
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (s.dashCd > 0) s.dashCd = Math.max(0, s.dashCd - dt);
        if (s.dashTimer > 0) s.dashTimer = Math.max(0, s.dashTimer - dt);
        if (s.atkCd > 0) s.atkCd = Math.max(0, s.atkCd - dt);
        if (s.atkFlash > 0) s.atkFlash = Math.max(0, s.atkFlash - dt);
        if (s.novaFlash > 0) s.novaFlash = Math.max(0, s.novaFlash - dt);
        if (s.shake > 0) s.shake = Math.max(0, s.shake - 28 * dt);

        let mx = joyRef.current.x;
        let my = joyRef.current.y;
        if (keysRef.current['KeyA'] || keysRef.current['ArrowLeft']) mx -= 1;
        if (keysRef.current['KeyD'] || keysRef.current['ArrowRight']) mx += 1;
        if (keysRef.current['KeyW'] || keysRef.current['ArrowUp']) my -= 1;
        if (keysRef.current['KeyS'] || keysRef.current['ArrowDown']) my += 1;
        const len = Math.hypot(mx, my);
        if (len > 0.05) {
          mx /= Math.max(1, len);
          my /= Math.max(1, len);
          s.aimX = mx;
          s.aimY = my;
        } else if (s.dashTimer > 0) {
          mx = s.aimX;
          my = s.aimY;
        }
        const spd = s.dashTimer > 0 ? 590 : s.stance === 'FAST' ? 255 : 165;
        s.px = Math.max(24, Math.min(W - 24, s.px + mx * spd * dt));
        s.py = Math.max(24, Math.min(H - 24, s.py + my * spd * dt));

        const phase2 = s.bossHp <= BOSS_HP_MAX * 0.55;
        s.bx = W * 0.62 + Math.cos(now * (phase2 ? 0.0014 : 0.0011)) * 130;
        s.by = H * 0.5 + Math.sin(now * (phase2 ? 0.0017 : 0.0013)) * 105;
        s.shieldTimer -= dt;
        if (s.shieldTimer <= 0) {
          if (s.shield === 'OPEN') {
            s.shield = Math.random() < 0.5 ? 'ARMOR' : 'BARRIER';
            s.shieldHp = 75;
            s.shieldTimer = 10.5;
          } else {
            s.shield = s.shield === 'ARMOR' ? 'BARRIER' : 'ARMOR';
            s.shieldHp = 75;
            s.shieldTimer = 10.5;
          }
          pushSparks(s.bx, s.by, s.shield === 'ARMOR' ? '#F59E0B' : '#38BDF8', 14);
        }

        s.shootCd -= dt;
        s.spinAngle += (phase2 ? 2.4 : 1.9) * dt;
        if (s.shootCd <= 0) {
          s.shootCd = isTut ? 0.95 : phase2 ? 0.48 : 0.68;
          const bSpd = tier >= 4 || isTut ? 148 : phase2 ? 225 : 195;
          const arms = phase2 ? 6 : 5;
          for (let k = 0; k < arms; k++) {
            const a = s.spinAngle + (k * Math.PI * 2) / arms;
            s.bullets.push({ x: s.bx, y: s.by, vx: Math.cos(a) * bSpd, vy: Math.sin(a) * bSpd, r: 6, kind: 'SPIRAL' });
          }
        }

        if (s.aimWarn > 0) {
          s.aimWarn -= dt;
          if (s.aimWarn <= 0) {
            s.aimedCd = phase2 ? 1.65 : 2.25;
            const baseA = Math.atan2(s.py - s.by, s.px - s.bx);
            const bSpd = tier >= 4 || isTut ? 190 : 260;
            for (const off of [-0.22, 0, 0.22]) {
              s.bullets.push({
                x: s.bx,
                y: s.by,
                vx: Math.cos(baseA + off) * bSpd,
                vy: Math.sin(baseA + off) * bSpd,
                r: 7,
                kind: 'AIM',
              });
            }
          }
        } else {
          s.aimedCd -= dt;
          if (s.aimedCd <= 0) {
            s.aimWarn = 0.55;
            sfx.warnShot();
          }
        }

        for (let i = s.bullets.length - 1; i >= 0; i--) {
          const b = s.bullets[i];
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (Math.hypot(b.x - s.px, b.y - s.py) < b.r + 12 && s.invuln <= 0) {
            const dmg = tier >= 3 || isTut ? 10 : 17;
            s.hp = Math.max(0, s.hp - dmg);
            s.invuln = 0.42;
            s.shake = 5;
            sfx.hurt();
            pushPopup(s.px, s.py - 22, `-${dmg}`, '#FB7185');
            s.bullets.splice(i, 1);
            continue;
          }
          if (b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) s.bullets.splice(i, 1);
        }

        if (s.hp <= 0) {
          if (isTut) {
            s.hp = s.maxHp;
            s.invuln = 1.0;
            pushPopup(s.px, s.py - 28, 'PRACTICE HEAL!', '#38BDF8');
          } else {
            s.status = 'LOST';
            setStatus('LOST');
            stopBgm();
          }
        }
      }

      // Render
      ctx.save();
      if (s.shake > 0) ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);

      drawCyberBackdrop(
        ctx,
        W,
        H,
        now,
        isTut ? '#38BDF8' : s.shield === 'ARMOR' ? '#F97316' : s.shield === 'BARRIER' ? '#38BDF8' : '#FACC15',
        s.novaFlash > 0 ? 'rgba(56,189,248,0.18)' : undefined,
      );

      // Arena energy ring perimeter
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 18, W - 36, H - 36);
      ctx.restore();

      // Boss (Articulated Multi-Ring Hex Chronos Sentinel)
      ctx.save();
      ctx.translate(s.bx, s.by);
      if (s.shield !== 'OPEN') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = s.shield === 'ARMOR' ? '#F97316' : '#38BDF8';
        ctx.lineWidth = 4.5;
        ctx.setLineDash(s.shield === 'BARRIER' ? [12, 6] : []);
        ctx.rotate(now * 0.0022);
        ctx.beginPath();
        ctx.arc(0, 0, 44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      // Orbiting sentinel blades
      for (let orb = 0; orb < 3; orb++) {
        const oa = now * 0.003 + (orb * Math.PI * 2) / 3;
        const ox = Math.cos(oa) * 34;
        const oy = Math.sin(oa) * 34;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(oa + Math.PI / 2);
        ctx.fillStyle = s.shield === 'ARMOR' ? '#FB923C' : '#38BDF8';
        ctx.fillRect(-3, -9, 6, 18);
        ctx.restore();
      }
      ctx.rotate(-now * 0.0018);
      const bossGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
      bossGrad.addColorStop(0, s.shield === 'OPEN' ? '#FDE047' : '#334155');
      bossGrad.addColorStop(1, '#0F172A');
      ctx.fillStyle = bossGrad;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const r = i % 2 === 0 ? 29 : 22;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = s.shield === 'ARMOR' ? '#FDBA74' : s.shield === 'BARRIER' ? '#7DD3FC' : '#FEF08A';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (s.aimWarn > 0) {
        drawTelegraphSpark(ctx, s.bx, s.by, 'cyan', 1 - s.aimWarn / 0.55, 38);
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(s.shield === 'ARMOR' ? 'ARMOR (ใช้ BREAKER)' : s.shield === 'BARRIER' ? 'BARRIER (ใช้ NOVA)' : 'OPEN! 2x DMG', s.bx, s.by - 52);

      for (const b of s.bullets) {
        drawGlowOrb(ctx, b.x, b.y, b.r, b.kind === 'AIM' ? '#F59E0B' : '#FB7185', b.kind === 'AIM' ? '#FBBF24' : '#F43F5E');
      }

      // Detailed Player Top-Down Mech
      const pCol = s.stance === 'FAST' ? '#38BDF8' : '#F97316';
      const faceA = Math.atan2(s.aimY, s.aimX);
      drawTopDownHero(ctx, {
        x: s.px,
        y: s.py,
        aimAngle: faceA,
        primaryHex: s.stance === 'FAST' ? '#0284C7' : '#EA580C',
        visorHex: pCol,
        nowMs: now,
        dashActive: s.dashTimer > 0,
      });

      ctx.save();
      ctx.translate(s.px, s.py);
      if (s.atkFlash > 0) {
        drawSlashArc(ctx, 0, 0, s.stance === 'FAST' ? 58 : 84, faceA - 1.2, faceA + 1.2, pCol, 8);
      }
      if (s.novaFlash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, (0.42 - s.novaFlash) * 480, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      s.rings = updateAndDrawShockwaves(ctx, s.rings, dt);
      s.sparks = updateAndDrawSparks(ctx, s.sparks, dt, 0);
      s.popups = updateAndDrawPopups(ctx, s.popups, dt);
      ctx.restore();

      hudAccum += dt;
      if (hudAccum >= 0.08) {
        hudAccum = 0;
        setHud({
          hp: Math.ceil(s.hp),
          maxHp: s.maxHp,
          bossHp: Math.ceil(s.bossHp),
          charge: Math.floor(s.charge),
          stance: s.stance,
          shield: s.shield,
        });
      }
      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
      stopBgm();
    };
  }, []);

  return (
    <section aria-labelledby="stage3-title" className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ 3 จาก 10</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-emerald-400">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1 id="stage3-title" className="text-2xl font-bold tracking-tight text-white sm:text-3xl" style={{ textWrap: 'balance' }}>
          ด่านที่ 3 · Twin Surge
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300">
          สลับโหมด <span className="font-semibold text-sky-300">Fast Blade</span> เพื่อเก็บเกจและ <span className="font-semibold text-orange-300">Breaker</span> เพื่อทุบเกราะส้ม หรือสะสมครบ 100 เกจแล้วยิง <span className="font-semibold text-emerald-300">Surge Nova</span> เจาะม่านสีฟ้าในระยะใกล้
        </p>
      </div>

      <div className="space-y-4 rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6">
        <StageTutorialBar
          stageNumber={3}
          isTutorial={isTutorial}
          onToggleTutorial={handleToggleTutorial}
          tipText="เข้าฝึกสลับโหมด Breaker และยิง Surge Nova ก่อนลงสนามจริงได้ตลอดเวลา"
          drills={[
            { label: 'สลับโหมด (Q)', done: drills.switched },
            { label: 'ทุบเกราะส้มแตก', done: drills.brokeArmor },
            { label: 'ยิง Nova โดนบอส', done: drills.usedNova },
          ]}
        />

        <div className="grid grid-cols-2 gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] p-3 font-mono text-xs sm:grid-cols-4">
          <div className="tabular-nums text-emerald-300">HP: {hud.hp}/{hud.maxHp}</div>
          <div className="tabular-nums text-red-400">BOSS: {hud.bossHp}/{BOSS_HP_MAX}</div>
          <div className="tabular-nums text-sky-300">CHARGE: {hud.charge}/200</div>
          <div className={hud.stance === 'FAST' ? 'text-sky-400' : 'text-orange-400'}>
            โหมด: {hud.stance === 'FAST' ? 'FAST BLADE' : 'BREAKER'}
          </div>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-[#080A0D]">
          <canvas ref={canvasRef} width={W} height={H} className="block w-full touch-none select-none" />
          {status !== 'PLAYING' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#090B0E]/88 p-6 text-center">
              <p className="text-lg font-bold text-white">
                {status === 'WON' ? 'ทำลาย Chronos Sentinel สำเร็จ!' : status === 'LOST' ? 'พลังชีวิตหมด ลองใหม่ได้เลย' : 'ดวลสลับโหมด 2D'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => startGame(false)}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                >
                  {status === 'READY' ? <Play className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
                  <span>{status === 'READY' ? 'เริ่มด่าน 3' : 'เล่นอีกครั้ง'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => startGame(true)}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg border border-sky-500/60 bg-sky-500/15 px-5 py-2.5 text-sm font-semibold text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                >
                  <BookOpen className="h-4 w-4" />
                  <span>เข้าด่าน Tutorial</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800/90 bg-[#0B0E14] p-3.5 sm:p-4">
          <AnalogJoystick
            mode="2d"
            label="เคลื่อนที่ 360°"
            accent={hud.stance === 'FAST' ? 'sky' : 'amber'}
            onChange={(v) => { joyRef.current = v; }}
          />

          <div className="grid flex-1 min-w-[190px] grid-cols-2 gap-2">
            <TouchActionButton
              onPress={toggleStance}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-orange-500/50 bg-orange-500/15 px-2 text-xs font-semibold text-orange-300 cursor-pointer"
            >
              <Repeat className="h-3.5 w-3.5 shrink-0" />
              <span>สลับโหมด <span className="hidden sm:inline">(Q)</span></span>
            </TouchActionButton>
            <TouchActionButton
              onPress={triggerAttack}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-2 text-xs font-bold text-zinc-950 cursor-pointer"
            >
              <Sword className="h-3.5 w-3.5 shrink-0" />
              <span>โจมตี <span className="hidden sm:inline">(J)</span></span>
            </TouchActionButton>
            <TouchActionButton
              disabled={hud.charge < 100}
              onPress={useSurgeNova}
              className={`inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold ${
                hud.charge >= 100
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200 cursor-pointer'
                  : 'border-zinc-800 bg-zinc-900/50 text-zinc-600 cursor-not-allowed'
              }`}
            >
              <Flame className="h-3.5 w-3.5 shrink-0" />
              <span>Nova <span className="hidden sm:inline">(1)</span></span>
            </TouchActionButton>
            <TouchActionButton
              disabled={hud.charge < 100}
              onPress={useMendPulse}
              className={`inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold ${
                hud.charge >= 100
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 cursor-pointer'
                  : 'border-zinc-800 bg-zinc-900/50 text-zinc-600 cursor-not-allowed'
              }`}
            >
              <HeartPulse className="h-3.5 w-3.5 shrink-0" />
              <span>ฟื้นเลือด <span className="hidden sm:inline">(2)</span></span>
            </TouchActionButton>
            <TouchActionButton
              onPress={triggerDash}
              className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-semibold text-zinc-200 cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5 text-sky-400 shrink-0" />
              <span>Dash หลบ <span className="hidden sm:inline">(Space)</span></span>
            </TouchActionButton>
          </div>
        </div>

        <TelegraphLegend />

        <DifficultyReducer
          currentTier={assistTier}
          tiers={ASSIST_TIERS}
          onUnlockNextTier={(next) => setAssistTier(next)}
        />

        <StageCodeForm
          stageNumber={stageNumber}
          stageHash={stageHash}
          isWonInGame={status === 'WON'}
          revealedCode={revealedCode}
          isSolved={isSolved}
          savedAnswer={savedAnswer}
          nextLabel="ไปด่านที่ 4"
          onSolved={onSolved}
          onGoNext={onGoNext}
        />
      </div>
    </section>
  );
}
