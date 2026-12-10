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
import { ArcadeHud, EncounterWarningOverlay } from './ArcadeHud';
import { DifficultyReducer, type DifficultyTierSpec } from './DifficultyReducer';
import { ActionCluster, AnalogJoystick, TelegraphLegend } from './MobileTouchPad';
import { StageCodeForm } from './StageCodeForm';
import { StageTutorialBar } from './StageTutorialBar';

interface StageProps {
  stageNumber: StageNumber;
  stageHash: string;
  rewardCipher: string;
  priorAnswers: string[];
  isSolved: boolean;
  savedAnswer?: string;
  onAssistUsed?: (tier: AssistTier) => void;
  onSolved: (answer: string) => void;
  onGoNext: () => void;
}

const W = 720;
const H = 385;
const BOSS_HP_MAX = 190;

const ASSIST_TIERS: [
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
] = [
  { level: 1, title: 'ตัวช่วย 1 · เฉลย 3 สี + เพิ่มเลือด', effectSummary: 'เพิ่มพลังชีวิตเป็น 145', hint: 'เกราะ 3 สี: ส้ม ARMOR (Fast Blade เข้า 0 DMG ต้องใช้ Breaker Q), ฟ้า BARRIER (ตีปกติเข้า 0 DMG ต้องใช้ Surge Nova 1), ม่วง REFLECT 2.5 วิ (ห้ามตีเด็ดขาด ไม่งั้นเข้า 0 DMG และบอสยิงสวนทันที!)' },
  { level: 2, title: 'ตัวช่วย 2 · เกจขึ้นไว', effectSummary: 'เก็บเกจพลังงานเร็วขึ้น +50%', hint: 'ช่วงบอสเป็นสีม่วง REFLECT ให้หยุดตีแล้ว Dash หลบกระสุนรอ 2.5 วิจนเกราะเปลี่ยนสี' },
  { level: 3, title: 'ตัวช่วย 3 · ลดความแรงกระสุน', effectSummary: 'ลดความเสียหายกระสุนลง 30%', hint: 'โหมด Fast Blade เก็บเกจเร็วที่สุด เหมาะไว้ฟันเก็บเกจช่วง OPEN หรือใส่เกราะที่ไม่สะท้อน' },
  { level: 4, title: 'ตัวช่วย 4 · บอสยิงช้าลง', effectSummary: 'ชะลอความเร็วกระสุนและเลเซอร์ลง 28%', hint: 'อย่าลืมใช้ Mend Pulse (100 เกจ) ฟื้นฟู HP เมื่อเลือดต่ำกว่าครึ่ง' },
  { level: 5, title: 'ตัวช่วย 5 · ทะลุเกราะ 35% + เกจฟื้น', effectSummary: 'ฟันทะลุเกราะส้ม/ฟ้าได้ 35% และเกจฟื้นอัตโนมัติ', hint: 'กด Dash หลบทะลุลูกกระสุนหมุนและลำแสงกวาดเพื่อเข้าประชิดได้ปลอดภัย' },
];

type Stance = 'FAST' | 'BREAKER';
type BossShield = 'ARMOR' | 'BARRIER' | 'REFLECT' | 'OPEN';

export function Stage3TwinSurge2D({
  stageNumber,
  stageHash,
  rewardCipher,
  priorAnswers,
  isSolved,
  savedAnswer,
  onAssistUsed,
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
    shieldHp: 60,
    shieldTimer: 9,
    shieldIdx: 0,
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
    s.shieldHp = 60;
    s.shieldTimer = 9;
    s.shieldIdx = 0;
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
    startBgm(stageNumber);
  }, [stageNumber]);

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
      if (s.shield !== 'REFLECT') {
        s.charge = Math.min(200, s.charge + gain);
      }

      if (s.shield === 'REFLECT') {
        sfx.parry();
        s.shake = 6;
        pushRing(s.bx, s.by, '#C084FC', 90);
        pushPopup(s.bx, s.by - 40, 'REFLECT! (0)', '#C084FC');
        const baseA = Math.atan2(s.py - s.by, s.px - s.bx);
        const counterSpd = tier >= 4 ? 260 : 340;
        for (const off of [-0.18, 0, 0.18]) {
          s.bullets.push({
            x: s.bx,
            y: s.by,
            vx: Math.cos(baseA + off) * counterSpd,
            vy: Math.sin(baseA + off) * counterSpd,
            r: 8,
            kind: 'AIM',
          });
        }
        return;
      } else if (s.shield === 'ARMOR') {
        if (s.stance === 'BREAKER') {
          s.shieldHp -= 24;
          s.bossHp -= 18;
          sfx.hit();
          pushPopup(s.bx, s.by - 32, '-18 BREAKER', '#FB923C');
        } else if (tier >= 5) {
          s.shieldHp -= 10;
          s.bossHp -= 7;
          sfx.hit();
          pushPopup(s.bx, s.by - 32, 'PIERCE -7', '#38BDF8');
        } else {
          sfx.parry();
          pushPopup(s.bx, s.by - 32, 'IMMUNE (0) · ใช้ Q', '#FBBF24');
          return;
        }
        if (s.shieldHp <= 0) {
          s.shield = 'OPEN';
          s.shieldTimer = 4.8;
          s.shake = 7;
          sfx.breakStun();
          pushRing(s.bx, s.by, '#FACC15', 110);
          pushPopup(s.bx, s.by - 50, 'ARMOR BROKEN!', '#FACC15');
          if (tutorialRef.current) {
            setDrills((d) => (d.brokeArmor ? d : { ...d, brokeArmor: true }));
          }
        }
      } else if (s.shield === 'BARRIER') {
        if (tier >= 5) {
          s.bossHp -= 7;
          sfx.hit();
          pushPopup(s.bx, s.by - 32, 'PIERCE -7', '#38BDF8');
        } else {
          sfx.parry();
          pushPopup(s.bx, s.by - 32, 'IMMUNE (0) · ใช้ NOVA', '#38BDF8');
          return;
        }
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
      if (s.shield === 'REFLECT') {
        sfx.parry();
        pushPopup(s.bx, s.by - 48, 'REFLECT NOVA! (0)', '#C084FC');
        const baseA = Math.atan2(s.py - s.by, s.px - s.bx);
        for (const off of [-0.22, 0, 0.22]) {
          s.bullets.push({
            x: s.bx,
            y: s.by,
            vx: Math.cos(baseA + off) * 340,
            vy: Math.sin(baseA + off) * 340,
            r: 8,
            kind: 'AIM',
          });
        }
        return;
      }
      if (tutorialRef.current) {
        setDrills((d) => (d.usedNova ? d : { ...d, usedNova: true }));
      }
      if (s.shield === 'BARRIER') {
        s.shield = 'OPEN';
        s.shieldTimer = 4.8;
        s.bossHp -= 38;
        pushPopup(s.bx, s.by - 48, 'BARRIER SHATTER -38!', '#38BDF8');
      } else {
        const d = s.shield === 'OPEN' ? 42 : 24;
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
          const cycle: BossShield[] = ['ARMOR', 'REFLECT', 'BARRIER', 'REFLECT'];
          if (s.shield === 'OPEN') {
            s.shieldIdx = (s.shieldIdx + 1) % cycle.length;
            s.shield = cycle[s.shieldIdx];
          } else if (s.shield === 'REFLECT') {
            s.shieldIdx = (s.shieldIdx + 1) % cycle.length;
            s.shield = cycle[s.shieldIdx];
          } else {
            s.shield = 'REFLECT';
          }
          s.shieldHp = 60;
          s.shieldTimer = s.shield === 'REFLECT' ? 2.5 : 8.5;
          const col = s.shield === 'ARMOR' ? '#F59E0B' : s.shield === 'BARRIER' ? '#38BDF8' : '#C084FC';
          pushSparks(s.bx, s.by, col, 14);
          if (s.shield === 'REFLECT') {
            pushPopup(s.bx, s.by - 50, 'REFLECT 2.5s! ห้ามตี!', '#C084FC');
          }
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
        isTut ? '#38BDF8' : s.shield === 'ARMOR' ? '#F97316' : s.shield === 'BARRIER' ? '#38BDF8' : s.shield === 'REFLECT' ? '#A855F7' : '#FACC15',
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
        ctx.strokeStyle = s.shield === 'ARMOR' ? '#F97316' : s.shield === 'BARRIER' ? '#38BDF8' : '#C084FC';
        ctx.lineWidth = 4.5;
        ctx.setLineDash(s.shield === 'BARRIER' ? [12, 6] : s.shield === 'REFLECT' ? [4, 4] : []);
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
        ctx.fillStyle = s.shield === 'ARMOR' ? '#FB923C' : s.shield === 'REFLECT' ? '#C084FC' : '#38BDF8';
        ctx.fillRect(-3, -9, 6, 18);
        ctx.restore();
      }
      ctx.rotate(-now * 0.0018);
      const bossGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
      bossGrad.addColorStop(0, s.shield === 'OPEN' ? '#FDE047' : s.shield === 'REFLECT' ? '#9333EA' : '#334155');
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
      ctx.strokeStyle = s.shield === 'ARMOR' ? '#FDBA74' : s.shield === 'BARRIER' ? '#7DD3FC' : s.shield === 'REFLECT' ? '#E9D5FF' : '#FEF08A';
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

      ctx.fillStyle = s.shield === 'REFLECT' ? '#E9D5FF' : '#FFFFFF';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        s.shield === 'ARMOR'
          ? 'ARMOR ส้ม (ใช้ BREAKER)'
          : s.shield === 'BARRIER'
            ? 'BARRIER ฟ้า (ใช้ NOVA)'
            : s.shield === 'REFLECT'
              ? `REFLECT ม่วง ${s.shieldTimer.toFixed(1)}s! ห้ามตี!`
              : 'OPEN! 2x DMG',
        s.bx,
        s.by - 52,
      );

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
    <section aria-labelledby="stage3-title" className="space-y-2.5 sm:space-y-6">
      <div className="space-y-1 sm:space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ 3 จาก 10</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-emerald-400">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1 id="stage3-title" className="text-lg font-bold tracking-tight text-white sm:text-3xl" style={{ textWrap: 'balance' }}>
          ด่านที่ 3 · Twin Surge
        </h1>
        <p className="text-[11px] leading-snug text-zinc-400 sm:hidden">
          ส้มใช้ Breaker (Q) · ฟ้าใช้ Nova (1) · ม่วง Reflect ห้ามตี 2.5s
        </p>
        <p className="hidden sm:block max-w-2xl text-sm leading-relaxed text-zinc-300">
          บอสสลับเกราะ 3 สี: <span className="font-semibold text-orange-300">ส้ม ARMOR</span> (ใช้ Breaker Q), <span className="font-semibold text-sky-300">ฟ้า BARRIER</span> (ใช้ Surge Nova 1), และ <span className="font-semibold text-purple-300">ม่วง REFLECT 2.5 วิ</span> (ตีใส่จะเข้า 0 DMG และยิงสวนทันที!)
        </p>
      </div>

      <div className="space-y-2 sm:space-y-4 rounded-xl border border-zinc-800 bg-[#10141A] p-2.5 sm:p-6">
        <StageTutorialBar
          stageNumber={stageNumber}
          isTutorial={isTutorial}
          onToggleTutorial={handleToggleTutorial}
          tipText="เข้าฝึกสลับโหมด Breaker และยิง Surge Nova ก่อนลงสนามจริงได้ตลอดเวลา"
          drills={[
            { label: 'สลับโหมด (Q)', done: drills.switched },
            { label: 'ทุบเกราะส้มแตก', done: drills.brokeArmor },
            { label: 'ยิง Nova โดนบอส', done: drills.usedNova },
          ]}
        />

        <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-[#080A0D]">
          <ArcadeHud
            playerLabel={`SURGE (${hud.stance})`}
            playerHp={hud.hp}
            playerMaxHp={hud.maxHp}
            playerSubRatio={hud.charge / 200}
            playerSubFillClass="bg-sky-400"
            playerSubText={`CHARGE ${hud.charge}/200`}
            bossLabel="CHRONOS SENTINEL"
            bossHp={hud.bossHp}
            bossMaxHp={BOSS_HP_MAX}
            bossFillClass={
              hud.shield === 'ARMOR'
                ? 'bg-orange-500'
                : hud.shield === 'BARRIER'
                  ? 'bg-cyan-400'
                  : hud.shield === 'REFLECT'
                    ? 'bg-purple-500'
                    : 'bg-amber-400'
            }
            bossSubText={
              hud.shield === 'ARMOR'
                ? 'ARMOR · ใช้ BREAKER'
                : hud.shield === 'BARRIER'
                  ? 'BARRIER · ใช้ NOVA'
                  : hud.shield === 'REFLECT'
                    ? 'REFLECT · ห้ามตี!'
                    : 'OPEN · 2x DMG'
            }
            centerBadgeText={hud.shield}
            centerBadgeTone={
              hud.shield === 'ARMOR'
                ? 'amber'
                : hud.shield === 'BARRIER'
                  ? 'cyan'
                  : hud.shield === 'REFLECT'
                    ? 'purple'
                    : 'emerald'
            }
          />
          <div className="relative">
            <canvas ref={canvasRef} width={W} height={H} className="block h-[38dvh] min-h-[230px] max-h-[340px] w-full object-contain bg-[#06090F] sm:h-auto sm:max-h-none touch-none select-none" />
            <div className="crt-overlay" aria-hidden="true" />
            <EncounterWarningOverlay active={status === 'PLAYING'} subtitle="CHRONOS SENTINEL · TRI-SHIELD COUNTER" />
          </div>
          {status !== 'PLAYING' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-[#090B0E]/88 p-6 text-center">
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

        <div className="flex items-end justify-between gap-2 sm:gap-4 rounded-xl border border-zinc-800/90 bg-[#0B0E14] p-2 sm:p-4">
          <AnalogJoystick
            mode="2d"
            label="เคลื่อนที่ 360°"
            accent={hud.stance === 'FAST' ? 'sky' : 'amber'}
            onChange={(v) => { joyRef.current = v; }}
          />

          <ActionCluster
            primary={{
              label: 'โจมตี',
              keyHint: '(J)',
              icon: <Sword className="h-4 w-4 shrink-0" />,
              onPress: triggerAttack,
              tone: 'emerald',
            }}
            topRight={{
              label: 'สลับโหมด',
              keyHint: '(Q)',
              icon: <Repeat className="h-3.5 w-3.5 shrink-0" />,
              onPress: toggleStance,
              tone: 'amber',
            }}
            midLeft={{
              label: 'Nova',
              keyHint: '(1)',
              icon: <Flame className="h-3.5 w-3.5 shrink-0" />,
              onPress: useSurgeNova,
              disabled: hud.charge < 100,
              tone: 'sky',
              activeGlow: hud.charge >= 100,
            }}
            extra={{
              label: 'ฟื้นเลือด',
              keyHint: '(2)',
              icon: <HeartPulse className="h-3.5 w-3.5 shrink-0" />,
              onPress: useMendPulse,
              disabled: hud.charge < 100,
              tone: 'emerald',
            }}
            bottomLeft={{
              label: 'Dash',
              keyHint: '(Space)',
              icon: <Zap className="h-3.5 w-3.5 text-sky-400 shrink-0" />,
              onPress: triggerDash,
              tone: 'zinc',
            }}
          />
        </div>

        <TelegraphLegend />

        <DifficultyReducer
          currentTier={assistTier}
          tiers={ASSIST_TIERS}
          onUnlockNextTier={(next) => {
            setAssistTier(next);
            onAssistUsed?.(next);
          }}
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
