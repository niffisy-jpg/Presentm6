import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Play, Radio, Repeat, RotateCcw, Sword, Zap } from 'lucide-react';
import type { AssistTier, StageNumber } from '../types';
import { startBgm, stopBgm } from '../utils/bgm';
import {
  drawCyberBackdrop,
  drawGlowOrb,
  drawSlashArc,
  drawTelegraphSpark,
  drawTopDownHero,
  getHazardStripePattern,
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
  onSolved: (answer: string) => void;
  onGoNext: () => void;
  onAssistUsed?: (tier: AssistTier) => void;
}

const W = 720;
const H = 385;
const BOSS_HP_MAX = 240;
const EMP_X = 360;
const EMP_Y = H / 2;
const EMP_R = 72;
const TRIG_X = 88;
const TRIG_Y = H / 2;
const TRIG_R = 26;

const ASSIST_TIERS: [
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
] = [
  {
    level: 1,
    title: 'ตัวช่วย 1 · เฉลยกับดัก EMP & เพิ่มเลือดทีม',
    effectSummary: 'เพิ่ม HP ทีม 175 + เฉลยวิธีช็อตบอส 4x DMG',
    hint: 'เกราะบอสหนาตีปกติเข้า 2–4 DMG! รอบอสเคลื่อนเข้า "วง EMP กลางสนาม" แล้วเดินไปกด/ยิงที่ปุ่ม Trigger Switch (ซ้ายสนาม / E) เพื่อช็อต STUNNED 4.5 วิ แล้วรุมตี 4x DMG!',
  },
  {
    level: 2,
    title: 'ตัวช่วย 2 · เตือนกรงแดงนานขึ้น',
    effectSummary: 'เพิ่มเวลาก่อนกรงระเบิดเป็น 3.6 วินาที',
    hint: 'เห็นกรงแดงล็อกให้กด Switch (Q) สลับอีกตัวละครทันที และตัวส้มฟันแรงช่วงประชิด ส่วนตัวฟ้ายิงแรงช่วงยิงไกล',
  },
  {
    level: 3,
    title: 'ตัวช่วย 3 · ท่าประสาน & EMP ไวขึ้น',
    effectSummary: 'สลับตัวปล่อยคลื่นแรง + ลดคูลดาวน์ EMP',
    hint: 'รีบทำลายลูกแก้วฟื้นเลือดสีเขียวทันทีที่เกิด ไม่งั้นบอสจะดูดเลือดคืนตลอด',
  },
  {
    level: 4,
    title: 'ตัวช่วย 4 · กระสุนบอสช้าลง',
    effectSummary: 'ลดความเร็วกระสุนบอสลง 30%',
    hint: 'วางอีกตัวละครไว้ใกล้สวิตช์ EMP ทางซ้าย แล้วสลับตัวมากดทันทีที่บอสเข้าวงกลางสนาม!',
  },
  {
    level: 5,
    title: 'ตัวช่วย 5 · เจาะเกราะ + ฟื้นเลือดสลับตัว',
    effectSummary: 'ตีปกติทะลุเกราะ 35% + Switch ฟื้น +10 HP',
    hint: 'สลับตัวเมื่อคูลดาวน์พร้อมเพื่อฮีลและเร่งดาเมจปิดฉากได้เลย',
  },
];

export function Stage7Crossfire2D({
  stageNumber,
  stageHash,
  rewardCipher,
  priorAnswers,
  isSolved,
  savedAnswer,
  onSolved,
  onGoNext,
  onAssistUsed,
}: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [assistTier, setAssistTier] = useState<AssistTier>(0);
  const assistRef = useRef<AssistTier>(0);
  assistRef.current = assistTier;

  const [isTutorial, setIsTutorial] = useState(false);
  const tutorialRef = useRef(false);
  tutorialRef.current = isTutorial;
  const [drills, setDrills] = useState({ tagSwitch: false, empStun: false, breakOrb: false });

  const [status, setStatus] = useState<'READY' | 'PLAYING' | 'LOST' | 'WON'>(isSolved ? 'WON' : 'READY');
  const [hud, setHud] = useState({
    hp: 130,
    maxHp: 130,
    bossHp: BOSS_HP_MAX,
    active: 'VANGUARD' as 'VANGUARD' | 'MARKSMAN',
    bossWeak: 'MELEE' as 'MELEE' | 'RANGED',
    stunTimer: 0,
    bossInEmp: false,
    trigCd: 0,
  });

  const keysRef = useRef<Record<string, boolean>>({});
  const joyRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const simRef = useRef({
    status: isSolved ? ('WON' as const) : ('READY' as 'READY' | 'PLAYING' | 'LOST' | 'WON'),
    active: 0 as 0 | 1,
    fighters: [
      { x: 165, y: 115, atkCd: 0, flash: 0 },
      { x: 120, y: TRIG_Y, atkCd: 0, flash: 0 },
    ],
    hp: 130,
    maxHp: 130,
    invuln: 0,
    switchCd: 0,
    dashCd: 0,
    dashTimer: 0,

    bx: 420,
    by: H / 2,
    bossHp: BOSS_HP_MAX,
    bossWeak: 'MELEE' as 'MELEE' | 'RANGED',
    weakTimer: 8.5,
    stunTimer: 0,
    trigCd: 0,
    empPhase: 0,
    cageActive: false,
    cageX: 0,
    cageY: 0,
    cageTimer: 0,
    cageCd: 3.6,
    shootCd: 0.9,
    radialCd: 3.2,
    radialWarn: 0,
    healOrbCd: 6.5,
    healTick: 0,
    healOrbs: [] as Array<{ x: number; y: number; hp: number }>,
    shots: [] as Array<{ x: number; y: number; vx: number; vy: number; fromPlayer: boolean }>,
    shake: 0,
    sparks: [] as SparkParticle[],
    rings: [] as ShockwaveRing[],
    popups: [] as FloatingPopup[],
  });

  const revealedCode = decryptTextWithChain(rewardCipher, priorAnswers);

  const pushSparks = (x: number, y: number, color: string, count = 10) => {
    const arr = simRef.current.sparks;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 75 + Math.random() * 190;
      const life = 0.24 + Math.random() * 0.24;
      arr.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life, maxLife: life, size: 2.2, color });
    }
  };

  const pushRing = (x: number, y: number, color: string, maxR = 78) => {
    simRef.current.rings.push({ x, y, r: 8, maxR, color, life: 0.34, maxLife: 0.34 });
  };

  const pushPopup = (x: number, y: number, text: string, color: string) => {
    simRef.current.popups.push({ x, y, vy: -42, text, color, life: 0.85, maxLife: 0.85 });
  };

  const activateEmpSwitch = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.trigCd > 0) return false;
    const bossInside = Math.hypot(s.bx - EMP_X, s.by - EMP_Y) <= EMP_R + 24;
    if (bossInside) {
      s.stunTimer = 4.5;
      s.trigCd = assistRef.current >= 3 ? 2.6 : 4.2;
      s.cageActive = false;
      s.shake = 7;
      sfx.breakStun();
      pushRing(EMP_X, EMP_Y, '#FACC15', 110);
      pushSparks(s.bx, s.by, '#FACC15', 22);
      pushPopup(s.bx, s.by - 48, 'EMP STUN 4.5s! (4x DMG!)', '#FACC15');
      if (tutorialRef.current) setDrills((d) => (d.empStun ? d : { ...d, empStun: true }));
    } else {
      s.trigCd = 1.6;
      sfx.parry();
      pushRing(EMP_X, EMP_Y, '#38BDF8', 75);
      pushPopup(EMP_X, EMP_Y - 24, 'บอสอยู่นอกวง EMP!', '#94A3B8');
    }
    return true;
  }, []);

  const startGame = useCallback(
    (tutMode = tutorialRef.current) => {
      setIsTutorial(tutMode);
      tutorialRef.current = tutMode;
      if (tutMode) setDrills({ tagSwitch: false, empStun: false, breakOrb: false });
      const maxHp = assistRef.current >= 1 ? 175 : 130;
      const s = simRef.current;
      s.status = 'PLAYING';
      s.active = 0;
      s.fighters = [
        { x: 185, y: 110, atkCd: 0, flash: 0 },
        { x: 115, y: TRIG_Y, atkCd: 0, flash: 0 },
      ];
      s.hp = maxHp;
      s.maxHp = maxHp;
      s.invuln = 0;
      s.switchCd = 0;
      s.dashCd = 0;
      s.dashTimer = 0;
      s.bx = 420;
      s.by = H / 2;
      s.bossHp = BOSS_HP_MAX;
      s.bossWeak = 'MELEE';
      s.weakTimer = 8.5;
      s.stunTimer = 0;
      s.trigCd = 0;
      s.empPhase = 0;
      s.cageActive = false;
      s.cageCd = 3.5;
      s.shootCd = 0.9;
      s.radialCd = 3.0;
      s.radialWarn = 0;
      s.healOrbCd = tutMode ? 1.5 : 5.5;
      s.healOrbs = [];
      s.shots = [];
      s.shake = 0;
      s.sparks = [];
      s.rings = [];
      s.popups = [];
      setStatus('PLAYING');
      setHud({
        hp: maxHp,
        maxHp,
        bossHp: BOSS_HP_MAX,
        active: 'VANGUARD',
        bossWeak: 'MELEE',
        stunTimer: 0,
        bossInEmp: false,
        trigCd: 0,
      });
      startBgm(stageNumber);
    },
    [stageNumber],
  );

  const handleToggleTutorial = useCallback(() => {
    startGame(!tutorialRef.current);
  }, [startGame]);

  const triggerSwitch = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.switchCd > 0) return;
    const tier = assistRef.current;
    s.active = s.active === 0 ? 1 : 0;
    s.switchCd = 0.5;
    s.invuln = Math.max(s.invuln, 0.36);
    if (tutorialRef.current) {
      setDrills((d) => (d.tagSwitch ? d : { ...d, tagSwitch: true }));
    }
    if (tier >= 5 || tutorialRef.current) {
      s.hp = Math.min(s.maxHp, s.hp + 10);
      pushPopup(s.fighters[s.active].x, s.fighters[s.active].y - 30, '+10 HP', '#4ADE80');
    }
    const f = s.fighters[s.active];
    const dmg = s.stunTimer > 0 ? (tier >= 3 ? 28 : 20) : tier >= 5 ? 9 : 4;
    const dx = s.bx - f.x;
    const dy = s.by - f.y;
    const d = Math.hypot(dx, dy) || 1;
    s.shots.push({ x: f.x, y: f.y, vx: (dx / d) * 510, vy: (dy / d) * 510, fromPlayer: true });
    if (d < 135) {
      s.bossHp = Math.max(0, s.bossHp - dmg);
      pushPopup(s.bx, s.by - 40, `TAG -${dmg}`, s.stunTimer > 0 ? '#FACC15' : '#94A3B8');
      if (s.bossHp <= 0) {
        if (tutorialRef.current) {
          s.bossHp = BOSS_HP_MAX;
          pushPopup(s.bx, s.by - 50, 'รีเซ็ตหุ่นฝึก!', '#38BDF8');
          sfx.win();
        } else {
          s.status = 'WON';
          setStatus('WON');
          stopBgm();
          sfx.win();
        }
      }
    }
    sfx.parry();
    pushRing(f.x, f.y, s.active === 0 ? '#F97316' : '#38BDF8', 60);
    pushSparks(f.x, f.y, s.active === 0 ? '#F97316' : '#38BDF8', 12);
  }, []);

  const triggerEmpPress = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING') return;
    const f = s.fighters[s.active];
    if (Math.hypot(f.x - TRIG_X, f.y - TRIG_Y) <= 74) {
      activateEmpSwitch();
    } else {
      pushPopup(f.x, f.y - 26, 'เดินเข้าใกล้สวิตช์ซ้าย (E)!', '#38BDF8');
      sfx.parry();
    }
  }, [activateEmpSwitch]);

  const triggerAttack = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING') return;
    const f = s.fighters[s.active];
    if (f.atkCd > 0) return;

    if (s.active === 0) {
      f.atkCd = 0.28;
      f.flash = 0.16;
      sfx.slash();
      // Slash near Trigger Switch activates EMP!
      if (Math.hypot(f.x - TRIG_X, f.y - TRIG_Y) <= 74) {
        activateEmpSwitch();
      }
      for (let oi = s.healOrbs.length - 1; oi >= 0; oi--) {
        const o = s.healOrbs[oi];
        if (Math.hypot(f.x - o.x, f.y - o.y) <= 95) {
          o.hp -= 25;
          pushSparks(o.x, o.y, '#4ADE80', 8);
          if (o.hp <= 0) {
            s.healOrbs.splice(oi, 1);
            pushRing(o.x, o.y, '#4ADE80', 70);
            pushPopup(o.x, o.y - 20, 'ORB DESTROYED!', '#4ADE80');
            if (tutorialRef.current) setDrills((d) => (d.breakOrb ? d : { ...d, breakOrb: true }));
            sfx.breakStun();
          }
        }
      }
      if (Math.hypot(f.x - s.bx, f.y - s.by) <= 96) {
        const weakHit = s.bossWeak === 'MELEE';
        const isStunned = s.stunTimer > 0;
        const dmg = isStunned
          ? weakHit
            ? 36
            : 22
          : assistRef.current >= 5
            ? weakHit
              ? 13
              : 7
            : weakHit
              ? 4
              : 2;
        s.bossHp = Math.max(0, s.bossHp - dmg);
        sfx.hit();
        pushSparks(s.bx, s.by, isStunned ? '#FACC15' : '#94A3B8', isStunned ? 14 : 5);
        pushPopup(
          s.bx,
          s.by - 36,
          isStunned ? `STUN x4 -${dmg}!` : `ARMOR -${dmg}`,
          isStunned ? '#FACC15' : '#94A3B8',
        );
        if (s.bossHp <= 0) {
          if (tutorialRef.current) {
            s.bossHp = BOSS_HP_MAX;
            pushPopup(s.bx, s.by - 50, 'รีเซ็ตหุ่นฝึก!', '#38BDF8');
            sfx.win();
          } else {
            s.status = 'WON';
            setStatus('WON');
            stopBgm();
            sfx.win();
          }
        }
      }
    } else {
      f.atkCd = 0.24;
      f.flash = 0.12;
      let tx = s.bx;
      let ty = s.by;
      if (s.healOrbs.length > 0) {
        tx = s.healOrbs[0].x;
        ty = s.healOrbs[0].y;
      } else if (Math.hypot(s.bx - EMP_X, s.by - EMP_Y) <= EMP_R + 22 && s.trigCd <= 0 && Math.hypot(f.x - TRIG_X, f.y - TRIG_Y) < 130) {
        tx = TRIG_X;
        ty = TRIG_Y;
      }
      const dx = tx - f.x;
      const dy = ty - f.y;
      const d = Math.hypot(dx, dy) || 1;
      s.shots.push({ x: f.x, y: f.y, vx: (dx / d) * 500, vy: (dy / d) * 500, fromPlayer: true });
      sfx.shoot();
    }
  }, [activateEmpSwitch]);

  const triggerDash = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.dashCd > 0) return;
    s.dashTimer = 0.2;
    s.dashCd = 0.52;
    s.invuln = Math.max(s.invuln, 0.28);
    sfx.dash();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (simRef.current.status !== 'PLAYING') return;
      if (e.code === 'KeyQ' || e.code === 'Tab') {
        e.preventDefault();
        triggerSwitch();
      } else if (e.code === 'KeyJ') {
        e.preventDefault();
        triggerAttack();
      } else if (e.code === 'KeyE') {
        e.preventDefault();
        triggerEmpPress();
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
  }, [triggerAttack, triggerDash, triggerEmpPress, triggerSwitch]);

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
        if (isTut && s.hp < s.maxHp) s.hp = Math.min(s.maxHp, s.hp + 10 * dt);
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (s.switchCd > 0) s.switchCd = Math.max(0, s.switchCd - dt);
        if (s.dashCd > 0) s.dashCd = Math.max(0, s.dashCd - dt);
        if (s.dashTimer > 0) s.dashTimer = Math.max(0, s.dashTimer - dt);
        if (s.trigCd > 0) s.trigCd = Math.max(0, s.trigCd - dt);
        if (s.stunTimer > 0) s.stunTimer = Math.max(0, s.stunTimer - dt);
        if (s.shake > 0) s.shake = Math.max(0, s.shake - 28 * dt);
        s.fighters.forEach((f) => {
          if (f.atkCd > 0) f.atkCd = Math.max(0, f.atkCd - dt);
          if (f.flash > 0) f.flash = Math.max(0, f.flash - dt);
        });

        const cur = s.fighters[s.active];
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
        }
        const spd = s.dashTimer > 0 ? 550 : s.active === 0 ? 240 : 260;
        cur.x = Math.max(24, Math.min(W - 24, cur.x + mx * spd * dt));
        cur.y = Math.max(24, Math.min(H - 24, cur.y + my * spd * dt));

        const phase2 = s.bossHp <= BOSS_HP_MAX * 0.55;
        if (s.stunTimer <= 0) {
          s.empPhase += (phase2 ? 1.35 : 1.08) * dt;
          s.bx = 420 + Math.cos(s.empPhase) * 145;
          s.by = H / 2 + Math.sin(s.empPhase * 1.3) * 105;
        }
        s.weakTimer -= dt;
        if (s.weakTimer <= 0) {
          s.weakTimer = 8.0;
          s.bossWeak = s.bossWeak === 'MELEE' ? 'RANGED' : 'MELEE';
          pushPopup(
            s.bx,
            s.by - 50,
            s.bossWeak === 'MELEE' ? 'แพ้สายประชิด!' : 'แพ้สายยิง!',
            s.bossWeak === 'MELEE' ? '#FB923C' : '#38BDF8',
          );
        }

        s.healOrbCd -= dt;
        if (s.healOrbCd <= 0 && s.healOrbs.length < 2) {
          s.healOrbCd = isTut ? 5.0 : phase2 ? 7.5 : 9.5;
          s.healOrbs.push({
            x: 240 + Math.random() * 340,
            y: 65 + Math.random() * (H - 130),
            hp: 30,
          });
          pushPopup(s.bx, s.by - 62, 'HEAL ORB!', '#4ADE80');
        }
        if (s.healOrbs.length > 0) {
          s.healTick += dt;
          if (s.healTick >= 1.0) {
            s.healTick = 0;
            s.bossHp = Math.min(BOSS_HP_MAX, s.bossHp + s.healOrbs.length * 6);
          }
        }

        if (!s.cageActive && s.stunTimer <= 0) {
          s.cageCd -= dt;
          if (s.cageCd <= 0) {
            s.cageActive = true;
            s.cageX = cur.x;
            s.cageY = cur.y;
            s.cageTimer = tier >= 2 || isTut ? 3.6 : 2.1;
            s.cageCd = phase2 ? 4.4 : 5.6;
            sfx.warnRed();
          }
        } else if (s.cageActive) {
          s.cageTimer -= dt;
          if (s.cageTimer <= 0) {
            s.cageActive = false;
            pushRing(s.cageX, s.cageY, '#EF4444', 75);
            if (Math.hypot(cur.x - s.cageX, cur.y - s.cageY) < 52 && s.invuln <= 0) {
              const dmg = isTut ? 18 : 36;
              s.hp = Math.max(0, s.hp - dmg);
              s.invuln = 0.5;
              s.shake = 8;
              sfx.hurt();
              pushPopup(cur.x, cur.y - 30, `CAGED -${dmg}!`, '#EF4444');
            }
          }
        }

        if (s.stunTimer <= 0) {
          s.shootCd -= dt;
          if (s.shootCd <= 0) {
            s.shootCd = isTut ? 1.25 : phase2 ? 0.8 : 0.98;
            const bSpd = tier >= 4 || isTut ? 145 : phase2 ? 235 : 210;
            const baseA = Math.atan2(cur.y - s.by, cur.x - s.bx);
            const offs = phase2 ? [-0.34, -0.17, 0, 0.17, 0.34] : [-0.24, 0, 0.24];
            for (const off of offs) {
              s.shots.push({
                x: s.bx,
                y: s.by,
                vx: Math.cos(baseA + off) * bSpd,
                vy: Math.sin(baseA + off) * bSpd,
                fromPlayer: false,
              });
            }
          }
          if (phase2) {
            if (s.radialWarn > 0) {
              s.radialWarn -= dt;
              if (s.radialWarn <= 0) {
                s.radialCd = 2.9;
                const bSpd = tier >= 4 ? 130 : 185;
                for (let k = 0; k < 10; k++) {
                  const a = (k * Math.PI * 2) / 10;
                  s.shots.push({ x: s.bx, y: s.by, vx: Math.cos(a) * bSpd, vy: Math.sin(a) * bSpd, fromPlayer: false });
                }
              }
            } else {
              s.radialCd -= dt;
              if (s.radialCd <= 0) {
                s.radialWarn = 0.55;
                sfx.warnShot();
              }
            }
          }
        }

        for (let i = s.shots.length - 1; i >= 0; i--) {
          const sh = s.shots[i];
          sh.x += sh.vx * dt;
          sh.y += sh.vy * dt;
          if (sh.fromPlayer) {
            if (Math.hypot(sh.x - TRIG_X, sh.y - TRIG_Y) < TRIG_R + 6 && s.trigCd <= 0) {
              activateEmpSwitch();
              s.shots.splice(i, 1);
              continue;
            }
            let hitOrb = false;
            for (let oi = s.healOrbs.length - 1; oi >= 0; oi--) {
              const o = s.healOrbs[oi];
              if (Math.hypot(sh.x - o.x, sh.y - o.y) < 22) {
                o.hp -= 16;
                pushSparks(o.x, o.y, '#4ADE80', 6);
                if (o.hp <= 0) {
                  s.healOrbs.splice(oi, 1);
                  pushRing(o.x, o.y, '#4ADE80', 70);
                  pushPopup(o.x, o.y - 20, 'ORB BROKEN!', '#4ADE80');
                  if (isTut) setDrills((d) => (d.breakOrb ? d : { ...d, breakOrb: true }));
                  sfx.breakStun();
                }
                s.shots.splice(i, 1);
                hitOrb = true;
                break;
              }
            }
            if (hitOrb) continue;

            if (Math.hypot(sh.x - s.bx, sh.y - s.by) < 30) {
              const weakHit = s.bossWeak === 'RANGED';
              const isStunned = s.stunTimer > 0;
              const dmg = isStunned
                ? weakHit
                  ? 32
                  : 20
                : tier >= 5
                  ? weakHit
                    ? 12
                    : 6
                  : weakHit
                    ? 4
                    : 2;
              s.bossHp = Math.max(0, s.bossHp - dmg);
              sfx.hit();
              pushSparks(s.bx, s.by, isStunned ? '#FACC15' : '#94A3B8', isStunned ? 10 : 4);
              pushPopup(
                s.bx,
                s.by - 32,
                isStunned ? `STUN x4 -${dmg}!` : `ARMOR -${dmg}`,
                isStunned ? '#FACC15' : '#94A3B8',
              );
              s.shots.splice(i, 1);
              if (s.bossHp <= 0) {
                if (isTut) {
                  s.bossHp = BOSS_HP_MAX;
                  pushPopup(s.bx, s.by - 50, 'รีเซ็ตหุ่นฝึก!', '#38BDF8');
                  sfx.win();
                } else {
                  s.status = 'WON';
                  setStatus('WON');
                  stopBgm();
                  sfx.win();
                }
              }
              continue;
            }
          } else {
            if (Math.hypot(sh.x - cur.x, sh.y - cur.y) < 18 && s.invuln <= 0) {
              const dmg = isTut ? 10 : 16;
              s.hp = Math.max(0, s.hp - dmg);
              s.invuln = 0.4;
              s.shake = 5;
              sfx.hurt();
              pushPopup(cur.x, cur.y - 22, `-${dmg}`, '#FB7185');
              s.shots.splice(i, 1);
              continue;
            }
          }
          if (sh.x < -20 || sh.x > W + 20 || sh.y < -20 || sh.y > H + 20) s.shots.splice(i, 1);
        }

        if (s.hp <= 0) {
          if (isTut) {
            s.hp = s.maxHp;
            s.invuln = 1.0;
            pushPopup(cur.x, cur.y - 28, 'PRACTICE HEAL!', '#38BDF8');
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
        s.stunTimer > 0 ? '#FACC15' : s.bossWeak === 'MELEE' ? '#F97316' : '#38BDF8',
      );

      const haz = getHazardStripePattern(ctx);
      if (haz) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = haz;
        ctx.fillRect(0, 0, W, 6);
        ctx.fillRect(0, H - 6, W, 6);
        ctx.restore();
      }

      const bossInsideEmp = Math.hypot(s.bx - EMP_X, s.by - EMP_Y) <= EMP_R + 24;

      // EMP Trap Circle + Trigger Switch Node + Conduit Line
      ctx.save();
      ctx.strokeStyle = bossInsideEmp ? '#FACC15' : 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(TRIG_X, TRIG_Y);
      ctx.lineTo(EMP_X - EMP_R, EMP_Y);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(EMP_X, EMP_Y, EMP_R, 0, Math.PI * 2);
      ctx.fillStyle = bossInsideEmp ? 'rgba(250, 204, 21, 0.18)' : 'rgba(56, 189, 248, 0.08)';
      ctx.fill();
      ctx.strokeStyle = s.stunTimer > 0 ? '#FACC15' : bossInsideEmp ? '#FDE047' : '#38BDF8';
      ctx.lineWidth = bossInsideEmp ? 3.5 : 2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = bossInsideEmp ? '#FDE047' : '#7DD3FC';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(bossInsideEmp ? 'บอสในวง! กด SWITCH (E)!' : 'EMP TRAP ZONE', EMP_X, EMP_Y + EMP_R + 16);

      // Trigger Switch Node
      ctx.beginPath();
      ctx.arc(TRIG_X, TRIG_Y, TRIG_R, 0, Math.PI * 2);
      ctx.fillStyle = s.trigCd > 0 ? '#1E293B' : bossInsideEmp ? '#CA8A04' : '#0284C7';
      ctx.fill();
      ctx.strokeStyle = s.trigCd > 0 ? '#475569' : '#FACC15';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 10px "JetBrains Mono", monospace';
      ctx.fillText(s.trigCd > 0 ? `CD ${s.trigCd.toFixed(1)}` : 'EMP (E)', TRIG_X, TRIG_Y + 4);
      ctx.restore();

      for (const o of s.healOrbs) {
        ctx.save();
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.55)';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(s.bx, s.by);
        ctx.stroke();
        ctx.restore();
        drawGlowOrb(ctx, o.x, o.y, 13, '#22C55E', '#86EFAC');
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('HEAL', o.x, o.y - 18);
      }

      if (s.cageActive) {
        const cageMax = tier >= 2 || isTut ? 3.6 : 2.1;
        ctx.save();
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(s.cageX, s.cageY, 46, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(239,68,68,0.18)';
        ctx.fill();
        ctx.fillStyle = '#FCA5A5';
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`TRAP ${s.cageTimer.toFixed(1)}s · กด SWITCH!`, s.cageX, s.cageY - 54);
        ctx.restore();
        drawTelegraphSpark(ctx, s.cageX, s.cageY, 'red', 1 - s.cageTimer / cageMax, 36);
      }

      // Boss Iron Arbiter
      ctx.save();
      ctx.translate(s.bx, s.by);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = s.stunTimer > 0 ? '#FACC15' : s.bossWeak === 'MELEE' ? '#F97316' : '#38BDF8';
      ctx.lineWidth = s.stunTimer > 0 ? 5 : 4;
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      for (let t = 0; t < 4; t++) {
        const ta = (s.stunTimer > 0 ? 0 : now * 0.002) + (t * Math.PI) / 2;
        ctx.save();
        ctx.rotate(ta);
        ctx.fillStyle = '#334155';
        ctx.fillRect(20, -5, 16, 10);
        ctx.fillStyle = s.stunTimer > 0 ? '#FACC15' : s.bossWeak === 'MELEE' ? '#FB923C' : '#38BDF8';
        ctx.fillRect(32, -3, 6, 6);
        ctx.restore();
      }
      ctx.rotate(s.stunTimer > 0 ? 0 : now * 0.0018);
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.roundRect(-22, -22, 44, 44, 6);
      ctx.fill();
      ctx.strokeStyle = s.stunTimer > 0 ? '#FACC15' : s.bossWeak === 'MELEE' ? '#FDBA74' : '#7DD3FC';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = s.stunTimer > 0 ? '#FDE047' : s.bossWeak === 'MELEE' ? '#F97316' : '#38BDF8';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (s.stunTimer <= 0) {
        if (s.radialWarn > 0) {
          drawTelegraphSpark(ctx, s.bx, s.by, 'cyan', 1 - s.radialWarn / 0.55, 38);
        } else if (s.shootCd <= 0.28) {
          drawTelegraphSpark(ctx, s.bx, s.by, 'cyan', 1 - s.shootCd / 0.28, 22);
        }
      }

      ctx.fillStyle = s.stunTimer > 0 ? '#FACC15' : '#FFFFFF';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        s.stunTimer > 0
          ? `STUNNED ${s.stunTimer.toFixed(1)}s · x4 DMG!`
          : s.bossWeak === 'MELEE'
            ? 'ARMORED · แพ้สายประชิด (ส้ม)'
            : 'ARMORED · แพ้สายยิง (ฟ้า)',
        s.bx,
        s.by - 50,
      );

      for (const sh of s.shots) {
        drawGlowOrb(
          ctx,
          sh.x,
          sh.y,
          sh.fromPlayer ? 4.5 : 6,
          sh.fromPlayer ? '#38BDF8' : '#FB7185',
          sh.fromPlayer ? '#7DD3FC' : '#F43F5E',
        );
      }

      s.fighters.forEach((f, idx) => {
        const isAct = s.active === idx;
        const aimAngle = Math.atan2(s.by - f.y, s.bx - f.x);
        ctx.save();
        ctx.globalAlpha = isAct ? 1 : 0.62;
        drawTopDownHero(ctx, {
          x: f.x,
          y: f.y,
          aimAngle,
          primaryHex: idx === 0 ? '#EA580C' : '#0284C7',
          visorHex: idx === 0 ? '#FDBA74' : '#7DD3FC',
          nowMs: now,
          dashActive: isAct && s.dashTimer > 0,
          shieldRing: isAct,
        });
        if (f.flash > 0 && idx === 0) {
          drawSlashArc(ctx, f.x, f.y, 74, 0, Math.PI * 2, '#FB923C', 7);
        }
        ctx.fillStyle = '#E2E8F0';
        ctx.font = 'bold 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(idx === 0 ? 'VANGUARD' : 'MARKSMAN', f.x, f.y - 25);
        ctx.restore();
      });
      ctx.globalAlpha = 1;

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
          active: s.active === 0 ? 'VANGUARD' : 'MARKSMAN',
          bossWeak: s.bossWeak,
          stunTimer: s.stunTimer,
          bossInEmp: bossInsideEmp,
          trigCd: s.trigCd,
        });
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
      stopBgm();
    };
  }, [activateEmpSwitch, stageNumber]);

  return (
    <section aria-labelledby="stage7-title" className="space-y-2.5 sm:space-y-6">
      <div className="space-y-1 sm:space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ {stageNumber} จาก 10</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-emerald-400">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1
          id="stage7-title"
          className="text-lg font-bold tracking-tight text-white sm:text-3xl"
          style={{ textWrap: 'balance' }}
        >
          ด่านที่ {stageNumber} · Crossfire Duo
        </h1>
        <p className="text-[11px] leading-snug text-zinc-400 sm:hidden">
          ล่อบอสเข้าวง EMP กลางสนาม · กดสับ EMP ช็อต Stun 4x แล้วรุมตี
        </p>
        <p className="hidden sm:block max-w-2xl text-sm leading-relaxed text-zinc-300">
          เกราะบอสหนาตีปกติเข้าแค่ <span className="font-semibold text-zinc-200">2–4 DMG</span>! ล่อบอสเข้า{' '}
          <span className="font-semibold text-sky-300">วง EMP กลางสนาม</span> แล้วกด/ตี{' '}
          <span className="font-semibold text-amber-300">Trigger Switch (E)</span> เพื่อช็อต STUN 4.5 วิ แล้วรุมตีแรง 4 เท่า
        </p>
      </div>

      <div className="space-y-2 sm:space-y-4 rounded-xl border border-zinc-800 bg-[#10141A] p-2.5 sm:p-6">
        <StageTutorialBar
          stageNumber={stageNumber}
          isTutorial={isTutorial}
          onToggleTutorial={handleToggleTutorial}
          tipText="เข้าฝึกสลับตัวหนีกรงแดงและสับสวิตช์ช็อตบอสในวง EMP"
          drills={[
            { label: 'สลับตัวละคร (Q)', done: drills.tagSwitch },
            { label: 'ช็อตบอสด้วยวง EMP (E)', done: drills.empStun },
            { label: 'ทำลายลูกแก้วสีเขียว', done: drills.breakOrb },
          ]}
        />

        <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-[#080B11]">
          <ArcadeHud
            playerLabel={`SQUAD (${hud.active})`}
            playerHp={hud.hp}
            playerMaxHp={hud.maxHp}
            playerSubText={hud.trigCd > 0 ? `EMP CD ${hud.trigCd.toFixed(1)}s` : 'EMP READY (E)'}
            bossLabel="IRON ARBITER"
            bossHp={hud.bossHp}
            bossMaxHp={BOSS_HP_MAX}
            bossFillClass={hud.stunTimer > 0 ? 'bg-amber-400' : 'bg-red-500'}
            bossSubText={
              hud.stunTimer > 0
                ? `STUNNED ${hud.stunTimer.toFixed(1)}s (4x)`
                : hud.bossWeak === 'MELEE'
                  ? 'แพ้: ประชิด (ส้ม)'
                  : 'แพ้: ยิงไกล (ฟ้า)'
            }
            bossSubRatio={hud.stunTimer > 0 ? hud.stunTimer / 4.5 : undefined}
            bossSubFillClass="bg-amber-300"
            centerBadgeText={
              hud.stunTimer > 0
                ? 'EMP STUN · 4x DMG!'
                : hud.bossInEmp
                  ? 'IN EMP! PRESS (E)'
                  : 'ARMORED · LURE EMP'
            }
            centerBadgeTone={hud.stunTimer > 0 || hud.bossInEmp ? 'amber' : 'cyan'}
          />

          <div className="relative">
            <canvas
              ref={canvasRef}
              width={W}
              height={H}
              className="block h-[38dvh] min-h-[230px] max-h-[340px] w-full object-contain bg-[#06090F] sm:h-auto sm:max-h-none touch-none select-none"
            />
            <div className="crt-overlay" aria-hidden="true" />
            <EncounterWarningOverlay
              active={status === 'PLAYING'}
              subtitle="IRON ARBITER · EMP TRAP & DUO SWITCH"
            />
          </div>

          {status !== 'PLAYING' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-[#080B11]/88 p-6 text-center">
              <p className="text-lg font-bold text-white">
                {status === 'WON'
                  ? 'ปราบ Iron Arbiter สำเร็จ!'
                  : status === 'LOST'
                    ? 'พลังชีวิตทีมหมด ลองใหม่อีกครั้ง'
                    : 'ล่อบอสเข้าวง EMP แล้วรุมโจมตี 4x'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => startGame(false)}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                >
                  {status === 'READY' ? <Play className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
                  <span>{status === 'READY' ? `เริ่มด่าน ${stageNumber}` : 'เล่นอีกครั้ง'}</span>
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
            accent={hud.active === 'VANGUARD' ? 'amber' : 'sky'}
            onChange={(v) => {
              joyRef.current = v;
            }}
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
              label: 'สลับตัว',
              keyHint: '(Q)',
              icon: <Repeat className="h-3.5 w-3.5 shrink-0" />,
              onPress: triggerSwitch,
              tone: 'amber',
            }}
            midLeft={{
              label: 'สับ EMP',
              keyHint: '(E)',
              icon: <Radio className="h-3.5 w-3.5 shrink-0" />,
              onPress: triggerEmpPress,
              tone: 'amber',
              activeGlow: hud.bossInEmp && hud.trigCd <= 0,
            }}
            bottomLeft={{
              label: 'Dash',
              keyHint: '(Space)',
              icon: <Zap className="h-3.5 w-3.5 shrink-0" />,
              onPress: triggerDash,
              tone: 'sky',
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
          nextLabel={`ไปด่านที่ ${stageNumber + 1}`}
          onSolved={onSolved}
          onGoNext={onGoNext}
        />
      </div>
    </section>
  );
}
