import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, BookOpen, Play, RotateCcw, Shield, Sword, Zap } from 'lucide-react';
import type { AssistTier, StageNumber } from '../types';
import { startBgm, stopBgm } from '../utils/bgm';
import {
  drawBastionBoss,
  drawCyberBackdrop,
  drawGlowOrb,
  drawSideHero,
  drawSlashArc,
  drawTelegraphSpark,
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
  onAssistUsed?: (tier: AssistTier) => void;
  onSolved: (answer: string) => void;
  onGoNext: () => void;
}

const W = 720;
const H = 370;
const FLOOR_Y = 304;
const BOSS_MAX_HP = 120;

const ASSIST_TIERS: [
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
] = [
  { level: 1, title: 'ตัวช่วย 1 · เฉลยจุดอ่อน + เพิ่มเลือด', effectSummary: 'เพิ่มพลังชีวิตเริ่มต้นเป็น 145', hint: 'ฟันด้านหน้าตอนปกติจะเข้า 0 DMG (IMMUNE)! ต้องกด Parry ท่าสีส้ม (+50% Stagger) หรือ Dash หลบท่าสีแดง เพื่อเปิดช่วง Overheat 1.6 วิ แล้วฟันเข้า 35–45 DMG!' },
  { level: 2, title: 'ตัวช่วย 2 · จังหวะ Parry กว้าง', effectSummary: 'ขยายช่วงเวลา Perfect Parry นานขึ้น', hint: 'ถ้าเห็นวงแสงสีแดงเข้ม ห้ามกดกันเด็ดขาด ให้กด Dash (Space) เพื่อเปิด Overheat 1.6 วิ' },
  { level: 3, title: 'ตัวช่วย 3 · เพิ่มช่วงอมตะ', effectSummary: 'ลดดาเมจที่โดนและเพิ่มระยะอมตะตอน Dash', hint: 'ระหว่าง Overheat หรือ Staggered บอสจะเปิดเกราะหลัง ให้รีบเข้าประชิดซัดคอมโบ' },
  { level: 4, title: 'ตัวช่วย 4 · เบรกไว', effectSummary: 'เกจ Stagger บอสขึ้นเร็วขึ้น +50%', hint: 'Parry ท่าส้มเพียง 2 ครั้ง (หรือ 1–2 ครั้งด้วยตัวช่วย) ก็ทำให้เกจ Stagger เต็ม 100% ได้' },
  { level: 5, title: 'ตัวช่วย 5 · เจาะเกราะ 30% + ฟื้นเลือด', effectSummary: 'ฟันหน้าทะลุเกราะได้ 30% และฟื้นพลังต่อเนื่อง', hint: 'ช่วงเฟส 2 บอสฟันคอมโบต่อเนื่อง รอจังหวะหลบท่าแดงสุดท้ายแล้วฟันสวนทันที' },
];

type BossAction = 'APPROACH' | 'AMBER_SLASH' | 'RED_BREAKER' | 'COMBO_SWEEP' | 'RECOVER' | 'STAGGERED';

export function Stage1Bastion2D({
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
  const [drills, setDrills] = useState({ parry: false, dodgeRed: false, strikeWeak: false });

  const [status, setStatus] = useState<'READY' | 'PLAYING' | 'LOST' | 'WON'>(isSolved ? 'WON' : 'READY');
  const [hud, setHud] = useState({ hp: 100, maxHp: 100, bossHp: BOSS_MAX_HP, stagger: 0, parries: 0, overheat: 0, msg: 'พร้อมดวล' });

  const keysRef = useRef<Record<string, boolean>>({});
  const stickXRef = useRef<number>(0);
  const guardHeldRef = useRef(false);
  const guardFromTouchRef = useRef(false);

  const simRef = useRef({
    status: isSolved ? ('WON' as const) : ('READY' as 'READY' | 'PLAYING' | 'LOST' | 'WON'),
    px: 185,
    py: FLOOR_Y,
    vx: 0,
    vy: 0,
    facing: 1,
    hp: 100,
    maxHp: 100,
    invuln: 0,
    atkCd: 0,
    atkAnim: 0,
    dashCd: 0,
    dashTimer: 0,
    guardActive: false,
    guardStartAt: 0,
    counterBuff: 0,
    guardBroken: 0,

    bx: 525,
    by: FLOOR_Y,
    bFacing: -1,
    bossHp: BOSS_MAX_HP,
    bossHitFlash: 0,
    stagger: 0,
    overheatTimer: 0,
    action: 'APPROACH' as BossAction,
    actTimer: 0.9,
    actDuration: 0.9,
    actHitDone: false,
    sweepStep: 0,
    parries: 0,
    flash: 0,
    shake: 0,
    banner: '',
    bannerTimer: 0,
    waves: [] as Array<{ x: number; vx: number; life: number }>,
    ghosts: [] as Array<{ x: number; y: number; life: number }>,
    sparks: [] as SparkParticle[],
    rings: [] as ShockwaveRing[],
    popups: [] as FloatingPopup[],
  });

  const revealedCode = decryptTextWithChain(rewardCipher, priorAnswers);

  const pushSparks = (x: number, y: number, color: string, count = 14) => {
    const arr = simRef.current.sparks;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 85 + Math.random() * 230;
      const life = 0.28 + Math.random() * 0.26;
      arr.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 50, life, maxLife: life, size: 2 + Math.random() * 2.5, color });
    }
  };

  const pushRing = (x: number, y: number, color: string, maxR = 76) => {
    simRef.current.rings.push({ x, y, r: 10, maxR, color, life: 0.36, maxLife: 0.36 });
  };

  const pushPopup = (x: number, y: number, text: string, color: string) => {
    simRef.current.popups.push({ x, y, vy: -46, text, color, life: 0.85, maxLife: 0.85 });
  };

  const startGame = useCallback((tutMode = tutorialRef.current) => {
    setIsTutorial(tutMode);
    tutorialRef.current = tutMode;
    if (tutMode) {
      setDrills({ parry: false, dodgeRed: false, strikeWeak: false });
    }
    const tier = assistRef.current;
    const maxHp = tier >= 1 ? 145 : 100;
    const s = simRef.current;
    s.status = 'PLAYING';
    s.px = 175;
    s.py = FLOOR_Y;
    s.vx = 0;
    s.vy = 0;
    s.facing = 1;
    s.hp = maxHp;
    s.maxHp = maxHp;
    s.invuln = 0;
    s.atkCd = 0;
    s.atkAnim = 0;
    s.dashCd = 0;
    s.dashTimer = 0;
    s.guardActive = false;
    guardHeldRef.current = false;
    guardFromTouchRef.current = false;
    s.counterBuff = 0;
    s.guardBroken = 0;
    s.bx = 535;
    s.by = FLOOR_Y;
    s.bFacing = -1;
    s.bossHp = BOSS_MAX_HP;
    s.bossHitFlash = 0;
    s.stagger = 0;
    s.overheatTimer = 0;
    s.action = 'APPROACH';
    s.actTimer = tutMode ? 1.1 : 0.75;
    s.actDuration = tutMode ? 1.1 : 0.75;
    s.actHitDone = false;
    s.sweepStep = 0;
    s.parries = 0;
    s.flash = 0;
    s.shake = 0;
    s.banner = tutMode ? 'โหมดฝึก: Parry ส้ม / Dash แดง -> Overheat 1.6s!' : 'Parry ส้ม หรือ Dash แดง เพื่อเปิด Overheat!';
    s.bannerTimer = 1.8;
    s.waves = [];
    s.ghosts = [];
    s.sparks = [];
    s.rings = [];
    s.popups = [];
    setStatus('PLAYING');
    setHud({ hp: maxHp, maxHp, bossHp: BOSS_MAX_HP, stagger: 0, parries: 0, overheat: 0, msg: tutMode ? 'ฝึกซ้อม' : 'กำลังดวล' });
    startBgm(1);
  }, []);

  const handleToggleTutorial = useCallback(() => {
    const nextTut = !tutorialRef.current;
    startGame(nextTut);
  }, [startGame]);

  const triggerJump = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.py < FLOOR_Y - 3) return;
    s.vy = -530;
    sfx.dash();
  }, []);

  const triggerAttack = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.atkCd > 0 || s.guardBroken > 0 || s.dashTimer > 0.08) return;
    const tier = assistRef.current;
    s.facing = s.bx >= s.px ? 1 : -1;
    s.atkCd = 0.27;
    s.atkAnim = 0.19;
    sfx.slash();

    const dist = Math.abs(s.px - s.bx);
    if (dist <= 118 && Math.abs(s.py - s.by) <= 82) {
      const playerInFrontOfBoss = Math.sign(s.px - s.bx) === s.bFacing;
      const isStaggered = s.action === 'STAGGERED';
      const isOverheated = s.overheatTimer > 0;
      const isVulnerable = isStaggered || isOverheated;

      if (!isVulnerable && (playerInFrontOfBoss || s.action === 'APPROACH')) {
        if (tier >= 5) {
          const pierceDmg = 12; // 30% of ~40 DMG
          s.bossHp = Math.max(0, s.bossHp - pierceDmg);
          s.bossHitFlash = 0.08;
          s.stagger = Math.min(100, s.stagger + 6);
          sfx.hit();
          pushSparks(s.bx + s.bFacing * 24, FLOOR_Y - 48, '#38BDF8', 8);
          pushPopup(s.bx, FLOOR_Y - 94, `PIERCE -${pierceDmg}`, '#38BDF8');
        } else {
          s.vx = -s.bFacing * 150;
          sfx.parry();
          pushSparks(s.bx + s.bFacing * 26, FLOOR_Y - 48, '#F59E0B', 10);
          pushPopup(s.bx, FLOOR_Y - 96, 'IMMUNE (0)', '#FBBF24');
          return;
        }
      } else {
        const wasCounter = s.counterBuff > 0;
        const dmg = isStaggered ? 45 : wasCounter ? 42 : 35 + Math.floor(Math.random() * 6);
        s.bossHp = Math.max(0, s.bossHp - dmg);
        s.bossHitFlash = 0.14;
        if (tutorialRef.current) {
          setDrills((d) => (d.strikeWeak ? d : { ...d, strikeWeak: true }));
        }
        if (wasCounter) {
          s.counterBuff = 0;
          s.banner = `OVERHEAT COUNTER -${dmg}!`;
          s.bannerTimer = 0.8;
        }
        if (!isStaggered) {
          const stagGain = (wasCounter ? 18 : 12) * (tier >= 4 ? 1.5 : 1);
          s.stagger = Math.min(100, s.stagger + stagGain);
          if (s.stagger >= 100) {
            s.action = 'STAGGERED';
            s.actTimer = 3.0;
            s.actDuration = 3.0;
            s.shake = 8;
            s.banner = 'STAGGER BREAK! ซัดชุดใหญ่!';
            s.bannerTimer = 1.4;
            sfx.breakStun();
            pushRing(s.bx, FLOOR_Y - 50, '#FACC15', 110);
            pushPopup(s.bx, FLOOR_Y - 110, 'STAGGER BREAK!', '#FACC15');
          }
        }
        s.shake = Math.max(s.shake, wasCounter || isStaggered ? 7 : 4);
        sfx.hit();
        pushSparks(s.bx, s.by - 48, isStaggered ? '#FACC15' : '#FB923C', 14);
        pushPopup(s.bx + (Math.random() - 0.5) * 20, FLOOR_Y - 90, `-${dmg}!`, '#FACC15');
      }

      if (s.bossHp <= 0) {
        if (tutorialRef.current) {
          s.bossHp = BOSS_MAX_HP;
          s.stagger = 0;
          s.overheatTimer = 0;
          s.banner = 'ฝึกปราบบอสสำเร็จ! รีเซ็ตหุ่นฝึก...';
          s.bannerTimer = 1.4;
          pushRing(s.bx, FLOOR_Y - 50, '#38BDF8', 130);
          sfx.win();
        } else {
          s.status = 'WON';
          guardHeldRef.current = false;
          guardFromTouchRef.current = false;
          setStatus('WON');
          stopBgm();
          sfx.win();
        }
      }
    }
  }, []);

  const triggerDash = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.dashCd > 0 || s.guardBroken > 0) return;
    const tier = assistRef.current;
    let dir = 0;
    if (keysRef.current['ArrowLeft'] || keysRef.current['KeyA'] || stickXRef.current < -0.2) dir -= 1;
    if (keysRef.current['ArrowRight'] || keysRef.current['KeyD'] || stickXRef.current > 0.2) dir += 1;
    if (dir === 0) {
      dir = Math.abs(s.px - s.bx) < 130 ? (s.px <= s.bx ? -1 : 1) : s.facing;
    }
    s.vx = dir * 585;
    s.dashTimer = 0.21;
    s.dashCd = 0.44;
    s.invuln = Math.max(s.invuln, tier >= 3 ? 0.34 : 0.24);
    s.guardActive = false;
    s.ghosts.push({ x: s.px, y: s.py, life: 0.22 });
    if (tutorialRef.current && s.action === 'RED_BREAKER') {
      setDrills((d) => (d.dodgeRed ? d : { ...d, dodgeRed: true }));
    }
    sfx.dash();
    pushSparks(s.px, s.py - 28, '#38BDF8', 8);
  }, []);

  const setGuard = useCallback((active: boolean, fromTouch = false) => {
    const s = simRef.current;
    guardHeldRef.current = active;
    guardFromTouchRef.current = active ? fromTouch : false;
    if (active && !s.guardActive && s.guardBroken <= 0) {
      s.guardStartAt = performance.now();
    }
    s.guardActive = active && s.guardBroken <= 0;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (simRef.current.status !== 'PLAYING') return;
      if (e.code === 'KeyJ' || e.code === 'KeyZ' || e.code === 'Enter') {
        e.preventDefault();
        triggerAttack();
      } else if (e.code === 'KeyK' || e.code === 'KeyX' || e.code === 'ShiftLeft') {
        e.preventDefault();
        setGuard(true);
      } else if (e.code === 'Space' || e.code === 'KeyL') {
        e.preventDefault();
        triggerDash();
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        triggerJump();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
      if (e.code === 'KeyK' || e.code === 'KeyX' || e.code === 'ShiftLeft') {
        setGuard(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [setGuard, triggerAttack, triggerDash, triggerJump]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    let hudAccum = 0;

    const handlePlayerHpZero = () => {
      const s = simRef.current;
      if (tutorialRef.current) {
        s.hp = s.maxHp;
        s.invuln = 1.0;
        s.banner = 'โหมดฝึก: ฟื้นพลังเต็มอัตโนมัติ!';
        s.bannerTimer = 1.0;
        pushPopup(s.px, s.py - 72, 'PRACTICE HEAL!', '#38BDF8');
      } else {
        s.status = 'LOST';
        guardHeldRef.current = false;
        guardFromTouchRef.current = false;
        setStatus('LOST');
        stopBgm();
      }
    };

    const resolveBossAttackHit = (
      kind: 'AMBER' | 'RED',
      range: number,
      rawDmg: number,
    ) => {
      const s = simRef.current;
      const tier = assistRef.current;
      const dist = Math.abs(s.px - s.bx);
      if (dist > range || Math.abs(s.py - s.by) > 80) {
        if (kind === 'RED') {
          s.overheatTimer = 1.6;
          s.banner = 'หลบท่าแดงสำเร็จ! OVERHEAT 1.6 วิ!';
          s.bannerTimer = 1.0;
          pushRing(s.bx, FLOOR_Y - 48, '#FB923C', 92);
          pushPopup(s.bx, FLOOR_Y - 108, 'OVERHEAT 1.6s!', '#FB923C');
          if (tutorialRef.current) {
            setDrills((d) => (d.dodgeRed ? d : { ...d, dodgeRed: true }));
          }
        }
        return;
      }
      if (s.invuln > 0) {
        s.banner = kind === 'RED' ? 'DASH หลบท่าแดง -> OVERHEAT!' : 'หลบพ้นจังหวะ!';
        s.bannerTimer = 0.85;
        if (kind === 'RED') {
          s.overheatTimer = 1.6;
          pushRing(s.bx, FLOOR_Y - 48, '#FB923C', 92);
          pushPopup(s.bx, FLOOR_Y - 108, 'OVERHEAT 1.6s!', '#FB923C');
          if (tutorialRef.current) {
            setDrills((d) => (d.dodgeRed ? d : { ...d, dodgeRed: true }));
          }
        } else {
          pushPopup(s.px, s.py - 68, 'EVADE!', '#38BDF8');
        }
        return;
      }

      const parryWindowMs = ((tier >= 2 || tutorialRef.current) ? 380 : 240) + (guardFromTouchRef.current ? 80 : 0);
      const heldFor = performance.now() - s.guardStartAt;

      if (kind === 'AMBER' && s.guardActive && heldFor <= parryWindowMs) {
        s.parries += 1;
        s.counterBuff = 2.2;
        s.overheatTimer = 1.6;
        const stagGain = 50 * (tier >= 4 ? 1.5 : 1);
        s.stagger = Math.min(100, s.stagger + stagGain);
        s.shake = 7;
        sfx.parry();
        pushSparks((s.px + s.bx) / 2, FLOOR_Y - 48, '#22C55E', 20);
        pushRing((s.px + s.bx) / 2, FLOOR_Y - 48, '#4ADE80', 82);
        pushPopup(s.px, s.py - 72, 'PARRY! +50% STAGGER', '#4ADE80');
        pushPopup(s.bx, FLOOR_Y - 108, 'OVERHEAT 1.6s!', '#FB923C');
        s.banner = 'PARRY! บอสติด OVERHEAT 1.6 วิ!';
        s.bannerTimer = 1.0;
        if (tutorialRef.current) {
          setDrills((d) => (d.parry ? d : { ...d, parry: true }));
        }
        if (s.stagger >= 100) {
          s.action = 'STAGGERED';
          s.actTimer = 3.2;
          s.actDuration = 3.2;
          s.banner = 'STAGGER BREAK! ฟันเข้า 45 DMG!';
          s.bannerTimer = 1.4;
          sfx.breakStun();
          pushRing(s.bx, FLOOR_Y - 50, '#FACC15', 110);
        }
        return;
      }

      if (kind === 'AMBER' && s.guardActive) {
        const chip = Math.round(rawDmg * 0.25);
        s.hp = Math.max(0, s.hp - chip);
        s.vx = (s.px < s.bx ? -1 : 1) * 195;
        sfx.hit();
        pushPopup(s.px, s.py - 68, `GUARD -${chip}`, '#94A3B8');
      } else {
        let dmg = rawDmg;
        if (kind === 'RED' && s.guardActive) {
          s.guardBroken = 1.1;
          s.guardActive = false;
          dmg = Math.round(rawDmg * 1.2);
          s.banner = 'เกราะแตก! ท่าแดงกันไม่ได้!';
          pushPopup(s.px, s.py - 72, 'GUARD BREAK!', '#EF4444');
        } else {
          s.banner = `โดนโจมตี -${dmg}`;
          pushPopup(s.px, s.py - 68, `-${dmg}`, '#FB7185');
        }
        if (tier >= 3 || tutorialRef.current) dmg = Math.round(dmg * 0.65);
        s.hp = Math.max(0, s.hp - dmg);
        s.invuln = 0.45;
        s.flash = 0.24;
        s.shake = 9;
        s.vx = (s.px < s.bx ? -1 : 1) * 290;
        sfx.hurt();
        pushSparks(s.px, s.py - 36, '#EF4444', 16);
        s.bannerTimer = 0.85;
      }

      if (s.hp <= 0) handlePlayerHpZero();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.035, (now - last) / 1000);
      last = now;
      const s = simRef.current;
      const tier = assistRef.current;
      const isTut = tutorialRef.current;

      let moving = false;
      if (s.status === 'PLAYING') {
        if ((tier >= 5 || isTut) && s.hp < s.maxHp) s.hp = Math.min(s.maxHp, s.hp + (isTut ? 12 : 4.5) * dt);
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (s.atkCd > 0) s.atkCd = Math.max(0, s.atkCd - dt);
        if (s.atkAnim > 0) s.atkAnim = Math.max(0, s.atkAnim - dt);
        if (s.dashCd > 0) s.dashCd = Math.max(0, s.dashCd - dt);
        if (s.bossHitFlash > 0) s.bossHitFlash = Math.max(0, s.bossHitFlash - dt);
        if (s.dashTimer > 0) {
          s.dashTimer = Math.max(0, s.dashTimer - dt);
          if (Math.random() < 0.45) s.ghosts.push({ x: s.px, y: s.py, life: 0.16 });
        }
        if (s.guardBroken > 0) s.guardBroken = Math.max(0, s.guardBroken - dt);
        if (s.counterBuff > 0) s.counterBuff = Math.max(0, s.counterBuff - dt);
        if (s.overheatTimer > 0) s.overheatTimer = Math.max(0, s.overheatTimer - dt);
        if (s.flash > 0) s.flash = Math.max(0, s.flash - dt);
        if (s.shake > 0) s.shake = Math.max(0, s.shake - 28 * dt);
        if (s.bannerTimer > 0) s.bannerTimer = Math.max(0, s.bannerTimer - dt);

        if (guardHeldRef.current && s.guardBroken <= 0 && s.dashTimer <= 0) {
          s.guardActive = true;
        } else if (!guardHeldRef.current) {
          s.guardActive = false;
        }

        if (s.dashTimer <= 0 && s.guardBroken <= 0) {
          let move = stickXRef.current;
          if (keysRef.current['ArrowLeft'] || keysRef.current['KeyA']) move -= 1;
          if (keysRef.current['ArrowRight'] || keysRef.current['KeyD']) move += 1;
          move = Math.max(-1, Math.min(1, move));
          const speed = s.guardActive ? 120 : 285;
          s.vx = move * speed;
          if (Math.abs(move) > 0.15) {
            s.facing = move > 0 ? 1 : -1;
            moving = true;
          }
        }
        s.px = Math.max(44, Math.min(W - 44, s.px + s.vx * dt));
        s.vy += 1280 * dt;
        s.py = Math.min(FLOOR_Y, s.py + s.vy * dt);
        if (s.py >= FLOOR_Y) s.vy = 0;

        for (let i = s.waves.length - 1; i >= 0; i--) {
          const w = s.waves[i];
          w.x += w.vx * dt;
          w.life -= dt;
          if (Math.abs(w.x - s.px) < 18 && s.py >= FLOOR_Y - 22 && s.invuln <= 0) {
            s.hp = Math.max(0, s.hp - (tier >= 3 || isTut ? 12 : 20));
            s.invuln = 0.5;
            s.flash = 0.2;
            s.shake = 6;
            sfx.hurt();
            pushPopup(s.px, s.py - 64, 'WAVE!', '#EF4444');
            s.waves.splice(i, 1);
            if (s.hp <= 0) handlePlayerHpZero();
            continue;
          }
          if (w.life <= 0 || w.x < 10 || w.x > W - 10) s.waves.splice(i, 1);
        }

        // Boss AI
        s.actTimer -= dt;
        const dist = Math.abs(s.bx - s.px);
        const phase2 = s.bossHp <= BOSS_MAX_HP * 0.6;
        const slowFactor = isTut ? 1.35 : 1;

        if (s.action === 'APPROACH') {
          s.bFacing = s.px < s.bx ? -1 : 1;
          const spd = (phase2 ? 190 : 145) * (isTut ? 0.8 : 1);
          if (dist > 96) s.bx += s.bFacing * spd * dt;
          if (s.actTimer <= 0 || dist <= 98) {
            const roll = Math.random();
            if (phase2 && !isTut && roll < 0.42) {
              s.action = 'COMBO_SWEEP';
              s.actDuration = 0.48 * slowFactor;
              s.actTimer = s.actDuration;
              s.sweepStep = 0;
              s.actHitDone = false;
              sfx.warnAmber();
            } else if (roll < 0.65) {
              s.action = 'RED_BREAKER';
              s.actDuration = (phase2 ? 0.68 : 0.78) * slowFactor;
              s.actTimer = s.actDuration;
              s.actHitDone = false;
              sfx.warnRed();
            } else {
              s.action = 'AMBER_SLASH';
              s.actDuration = (phase2 ? 0.52 : 0.6) * slowFactor;
              s.actTimer = s.actDuration;
              s.actHitDone = false;
              sfx.warnAmber();
            }
            s.bFacing = s.px < s.bx ? -1 : 1;
          }
        } else if (s.action === 'AMBER_SLASH') {
          if (s.actTimer <= 0.14 && !s.actHitDone) {
            s.actHitDone = true;
            s.bx += s.bFacing * 32;
            pushRing(s.bx + s.bFacing * 24, FLOOR_Y - 46, '#F59E0B', 65);
            resolveBossAttackHit('AMBER', 116, 26);
          }
          if (s.actTimer <= 0) {
            s.action = 'RECOVER';
            s.actDuration = phase2 ? 0.44 : 0.65;
            s.actTimer = s.actDuration;
          }
        } else if (s.action === 'RED_BREAKER') {
          if (s.actTimer <= 0.16 && !s.actHitDone) {
            s.actHitDone = true;
            s.bx += s.bFacing * 48;
            s.shake = 6;
            pushRing(s.bx + s.bFacing * 38, FLOOR_Y - 20, '#EF4444', 95);
            resolveBossAttackHit('RED', 132, 38);
            s.waves.push({ x: s.bx + s.bFacing * 38, vx: s.bFacing * 310, life: 1.4 });
            pushSparks(s.bx + s.bFacing * 40, FLOOR_Y - 12, '#EF4444', 14);
          }
          if (s.actTimer <= 0) {
            s.action = 'RECOVER';
            s.actDuration = phase2 ? 0.56 : 0.78;
            s.actTimer = s.actDuration;
          }
        } else if (s.action === 'COMBO_SWEEP') {
          if (s.sweepStep < 2 && s.actTimer <= 0.12 && !s.actHitDone) {
            s.actHitDone = true;
            s.bx += s.bFacing * 64;
            resolveBossAttackHit('AMBER', 110, 20);
          } else if (s.sweepStep === 2 && s.actTimer <= 0.14 && !s.actHitDone) {
            s.actHitDone = true;
            s.bx += s.bFacing * 56;
            resolveBossAttackHit('RED', 124, 34);
            s.waves.push({ x: s.bx + s.bFacing * 35, vx: s.bFacing * 320, life: 1.2 });
          }
          if (s.actTimer <= 0) {
            if (s.sweepStep < 2) {
              s.sweepStep += 1;
              s.actDuration = s.sweepStep === 2 ? 0.58 : 0.42;
              s.actTimer = s.actDuration;
              s.actHitDone = false;
              s.bFacing = s.px < s.bx ? -1 : 1;
              if (s.sweepStep === 2) sfx.warnRed();
              else sfx.warnAmber();
            } else {
              s.action = 'RECOVER';
              s.actDuration = 0.62;
              s.actTimer = 0.62;
            }
          }
        } else if (s.action === 'RECOVER') {
          if (s.actTimer <= 0) {
            s.action = 'APPROACH';
            s.actDuration = phase2 ? 0.68 : 0.92;
            s.actTimer = s.actDuration;
          }
        } else if (s.action === 'STAGGERED') {
          s.stagger = Math.max(0, (s.actTimer / 3.2) * 100);
          if (s.actTimer <= 0) {
            s.stagger = 0;
            s.action = 'APPROACH';
            s.actDuration = 0.75;
            s.actTimer = 0.75;
          }
        }

        s.bx = Math.max(60, Math.min(W - 60, s.bx));
      }

      // Draw Scene
      ctx.save();
      if (s.shake > 0) {
        ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
      }

      drawCyberBackdrop(
        ctx,
        W,
        H,
        now,
        isTut ? '#38BDF8' : s.bossHp <= BOSS_MAX_HP * 0.6 ? '#EF4444' : '#F59E0B',
        s.flash > 0 ? 'rgba(239,68,68,0.22)' : undefined,
      );

      // Metallic Coliseum Floor + Hazard Trim Pattern
      const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, H);
      floorGrad.addColorStop(0, '#1E293B');
      floorGrad.addColorStop(1, '#090D16');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);

      const hazPat = getHazardStripePattern(ctx);
      if (hazPat) {
        ctx.fillStyle = hazPat;
        ctx.fillRect(0, FLOOR_Y, W, 8);
      }
      ctx.strokeStyle = isTut ? '#38BDF8' : '#F59E0B';
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, FLOOR_Y); ctx.lineTo(W, FLOOR_Y); ctx.stroke();
      ctx.globalAlpha = 1;

      for (const w of s.waves) {
        drawGlowOrb(ctx, w.x, FLOOR_Y - 12, 10, '#EF4444', '#FCA5A5');
      }

      s.ghosts = s.ghosts.filter((g) => g.life > 0);
      for (const g of s.ghosts) {
        g.life -= dt;
        ctx.save();
        ctx.globalAlpha = Math.max(0, g.life * 2.2);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(g.x - 10, g.y - 46, 20, 44);
        ctx.restore();
      }

      // Boss (Composite Articulated Dreadnought)
      const bossStunned = s.action === 'STAGGERED';
      const isPhase2 = s.bossHp <= BOSS_MAX_HP * 0.6;
      const isRedMove = s.action === 'RED_BREAKER' || (s.action === 'COMBO_SWEEP' && s.sweepStep === 2);
      const isAttacking = s.action === 'AMBER_SLASH' || s.action === 'RED_BREAKER' || s.action === 'COMBO_SWEEP';
      const atkProg = isAttacking ? 1 - Math.max(0, s.actTimer / Math.max(0.1, s.actDuration)) : 0;

      drawBastionBoss(ctx, {
        x: s.bx,
        y: s.by,
        facing: s.bFacing,
        nowMs: now,
        staggered: bossStunned,
        enraged: isPhase2,
        hitFlash: s.bossHitFlash > 0,
        attackKind: s.action === 'RED_BREAKER' || isRedMove ? 'SLAM' : isAttacking ? 'SLASH' : 'NONE',
        attackProgress: atkProg,
      });

      // Shield arc + Overheat / Telegraph indicator overlay
      ctx.save();
      ctx.translate(s.bx, s.by);
      if (s.overheatTimer > 0 && !bossStunned) {
        ctx.save();
        ctx.strokeStyle = '#FB923C';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(0, -54, 52, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#FDE047';
        ctx.font = 'bold 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`OVERHEAT ${s.overheatTimer.toFixed(1)}s · ฟันเข้า!`, 0, -118);
      } else if (s.action === 'APPROACH') {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(s.bFacing * 18, -50, 46, s.bFacing > 0 ? -0.9 : Math.PI - 0.9, s.bFacing > 0 ? 0.9 : Math.PI + 0.9);
        ctx.stroke();
      }
      if (isAttacking) {
        const progress = Math.max(0, Math.min(1, s.actTimer / Math.max(0.1, s.actDuration)));
        drawTelegraphSpark(
          ctx,
          s.bFacing * 18,
          -62,
          isRedMove ? 'red' : 'amber',
          1 - progress,
          isRedMove ? 42 : 36,
        );
        ctx.fillStyle = isRedMove ? '#FCA5A5' : '#FDE68A';
        ctx.font = 'bold 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(isRedMove ? 'SPARK แดง! DASH หลบ!' : 'SPARK ส้ม! กด PARRY!', 0, -132);
        if (s.actHitDone) {
          drawSlashArc(ctx, s.bFacing * 24, -52, 66, s.bFacing > 0 ? -1.1 : Math.PI - 1.1, s.bFacing > 0 ? 1.1 : Math.PI + 1.1, isRedMove ? '#EF4444' : '#F59E0B', 9);
        }
      } else if (bossStunned) {
        ctx.fillStyle = '#FACC15';
        ctx.font = 'bold 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('STAGGERED · ฟันเข้า 45 DMG!', 0, -124);
      }
      ctx.restore();

      const blink = s.invuln > 0 && Math.floor(now / 50) % 2 === 0;
      if (!blink) {
        drawSideHero(ctx, {
          x: s.px,
          y: s.py,
          facing: s.facing,
          nowMs: now,
          moving,
          guardActive: s.guardActive,
          guardBroken: s.guardBroken > 0,
          counterBuff: s.counterBuff > 0,
          atkAnim: s.atkAnim,
          dashTimer: s.dashTimer,
        });
      }

      s.rings = updateAndDrawShockwaves(ctx, s.rings, dt);
      s.sparks = updateAndDrawSparks(ctx, s.sparks, dt);
      s.popups = updateAndDrawPopups(ctx, s.popups, dt);

      if (s.bannerTimer > 0 && s.banner) {
        ctx.fillStyle = 'rgba(9,11,14,0.86)';
        ctx.beginPath();
        ctx.roundRect(W / 2 - 155, 14, 310, 30, 8);
        ctx.fill();
        ctx.strokeStyle = isTut ? 'rgba(56,189,248,0.55)' : 'rgba(250,204,21,0.45)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = isTut ? '#BAE6FD' : '#FDE68A';
        ctx.font = 'bold 12px "IBM Plex Sans Thai", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(s.banner, W / 2, 34);
      }

      ctx.restore();

      hudAccum += dt;
      if (hudAccum >= 0.08) {
        hudAccum = 0;
        setHud({
          hp: Math.ceil(s.hp),
          maxHp: s.maxHp,
          bossHp: Math.ceil(s.bossHp),
          stagger: Math.round(s.stagger),
          parries: s.parries,
          overheat: s.overheatTimer,
          msg: s.overheatTimer > 0 ? 'OVERHEAT! ฟันได้เลย!' : s.counterBuff > 0 ? 'พร้อมฟันสวน!' : s.guardBroken > 0 ? 'เกราะแตกชั่วคราว' : isTut ? 'ฝึกซ้อม' : 'เกราะหน้าอมตะ',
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
    <section aria-labelledby="stage1-title" className="space-y-2.5 sm:space-y-6">
      <div className="space-y-1 sm:space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ 1 จาก 10</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-emerald-400">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1 id="stage1-title" className="text-lg font-bold tracking-tight text-white sm:text-3xl" style={{ textWrap: 'balance' }}>
          ด่านที่ 1 · Iron Bastion
        </h1>
        <p className="text-[11px] leading-snug text-zinc-400 sm:hidden">
          ฟันตรงๆ เข้า 0 DMG · Parry ส้ม / Dash แดง เปิด Overheat 1.6s แล้วฟันสวน
        </p>
        <p className="hidden sm:block max-w-2xl text-sm leading-relaxed text-zinc-300">
          ฟันตรงๆ ตอนปกติจะเข้า <span className="font-semibold text-amber-300">0 DMG (IMMUNE)</span>! กด <span className="font-semibold text-amber-300">Parry ท่าส้ม</span> หรือ <span className="font-semibold text-sky-300">Dash หลบท่าแดง</span> เพื่อเปิดช่วง Overheat 1.6 วิแล้วฟันสวนให้เข้า
        </p>
      </div>

      <div className="space-y-2 sm:space-y-4 rounded-xl border border-zinc-800 bg-[#10141A] p-2.5 sm:p-6">
        <StageTutorialBar
          stageNumber={1}
          isTutorial={isTutorial}
          onToggleTutorial={handleToggleTutorial}
          tipText="เข้าฝึกจังหวะ Parry ส้ม & Dash แดง เพื่อเปิด Overheat 1.6 วิ ก่อนสู้จริงได้ตลอดเวลา"
          drills={[
            { label: 'Parry ท่าส้ม 1 ครั้ง', done: drills.parry },
            { label: 'Dash หลบท่าแดง 1 ครั้ง', done: drills.dodgeRed },
            { label: 'ฟันตอน Overheat 1 ครั้ง', done: drills.strikeWeak },
          ]}
        />

        <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-[#080A0D]">
          <ArcadeHud
            playerLabel="STRIKER"
            playerHp={hud.hp}
            playerMaxHp={hud.maxHp}
            playerSubText={`PARRY ${hud.parries} · ${hud.msg}`}
            bossLabel="IRON BASTION"
            bossHp={hud.bossHp}
            bossMaxHp={BOSS_MAX_HP}
            bossFillClass="bg-amber-500"
            bossSubRatio={hud.stagger / 100}
            bossSubFillClass="bg-amber-400"
            bossSubText={`STAGGER ${hud.stagger}%`}
            centerBadgeText={hud.overheat > 0 ? `OVERHEAT ${hud.overheat.toFixed(1)}s` : 'FRONT IMMUNE'}
            centerBadgeTone={hud.overheat > 0 ? 'amber' : 'red'}
          />
          <div className="relative">
            <canvas ref={canvasRef} width={W} height={H} className="block h-[38dvh] min-h-[230px] max-h-[340px] w-full object-contain bg-[#06090F] sm:h-auto sm:max-h-none touch-none select-none" />
            <div className="crt-overlay" aria-hidden="true" />
            <EncounterWarningOverlay active={status === 'PLAYING'} subtitle="IRON BASTION · OVERHEAT & PARRY" />
          </div>
          {status !== 'PLAYING' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#090B0E]/88 p-6 text-center">
              <p className="text-lg font-bold text-white">
                {status === 'WON' ? 'ปราบบอสสำเร็จ!' : status === 'LOST' ? 'พลังชีวิตหมด ลองใหม่ได้เลย' : 'ดวลดาบกับ Iron Bastion'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => startGame(false)}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                >
                  {status === 'READY' ? <Play className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
                  <span>{status === 'READY' ? 'เริ่มต่อสู้จริง' : 'เล่นอีกครั้ง'}</span>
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

        {/* Ergonomic Analog Pad + Action Cluster */}
        <div className="flex items-end justify-between gap-2 sm:gap-4 rounded-xl border border-zinc-800/90 bg-[#0B0E14] p-2 sm:p-4">
          <AnalogJoystick
            mode="horizontal"
            label="เดิน / ดันขึ้นกระโดด"
            onChange={(v) => { stickXRef.current = v.x; }}
            onFlickUp={triggerJump}
          />

          <ActionCluster
            primary={{
              label: 'ฟัน',
              keyHint: '(J)',
              icon: <Sword className="h-4 w-4 shrink-0" />,
              onPress: triggerAttack,
              tone: 'emerald',
            }}
            topRight={{
              label: 'Parry',
              keyHint: '(K)',
              icon: <Shield className="h-3.5 w-3.5 shrink-0" />,
              onHoldChange: (h) => setGuard(h, true),
              tone: 'amber',
            }}
            midLeft={{
              label: 'กระโดด',
              keyHint: '(W)',
              icon: <ArrowUp className="h-3.5 w-3.5 shrink-0" />,
              onPress: triggerJump,
              tone: 'zinc',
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
          nextLabel="ไปด่านที่ 2"
          onSolved={onSolved}
          onGoNext={onGoNext}
        />
      </div>
    </section>
  );
}
