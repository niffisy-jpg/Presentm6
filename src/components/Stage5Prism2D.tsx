import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Play, RotateCcw, Zap } from 'lucide-react';
import type { AssistTier, StageNumber } from '../types';
import { startBgm, stopBgm } from '../utils/bgm';
import {
  drawCyberBackdrop,
  drawGlowOrb,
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
  onSolved: (answer: string) => void;
  onGoNext: () => void;
  onAssistUsed?: (tier: AssistTier) => void;
}

const W = 720;
const H = 400;
const BOSS_HP_MAX = 180;
const MIRROR_COUNT = 3;
const MIRROR_ORBIT_R = 58;

const ASSIST_TIERS: [
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
] = [
  {
    level: 1,
    title: 'ตัวช่วย 1 · เฉลยกลไกกระจก & เพิ่มเกราะ',
    effectSummary: 'เพิ่ม HP 145 + เฉลยวิธีทำลายกระจกปริซึม',
    hint: 'ปกติบอสอมตะ (0 DMG)! ต้องกด Evade เฉียด "กระสุนสีฟ้า" เปิด Slow-Time แล้วยิงกระจกรอบบอสให้แตกครบ 3 บาน จึงจะเปิดจุดอ่อน 5 วิ (16 DMG/นัด) ห้ามเฉียดกระสุนแดง!',
  },
  {
    level: 2,
    title: 'ตัวช่วย 2 · ขยายระยะ Evade กระสุนฟ้า',
    effectSummary: 'ขยายระยะเปิด Slow-Time Counter กว้างขึ้น',
    hint: 'กระสุนแดงจะโดนแล้วเจ็บหนัก 25 DMG และไม่เปิด Slow-Time ให้หลบห่างจากกระสุนแดง',
  },
  {
    level: 3,
    title: 'ตัวช่วย 3 · กระสุนช้าลง',
    effectSummary: 'ลดความเร็วกระสุนทั้งหมดลง 25%',
    hint: 'เมื่อกระจกแตกครบ 3 บาน บอสจะเปิดเกราะถาวร 5 วินาที ยิงรัวให้คุ้มก่อนกระจกเกิดใหม่',
  },
  {
    level: 4,
    title: 'ตัวช่วย 4 · คูลดาวน์ Evade ไว',
    effectSummary: 'ลดคูลดาวน์ Evade เหลือ 0.32 วินาที',
    hint: 'เส้นเล็งสีส้มลากผ่านจอคือเลเซอร์แดง ให้อยู่นอกเส้นหรือกะจังหวะ Evade ข้าม',
  },
  {
    level: 5,
    title: 'ตัวช่วย 5 · ทะลุเกราะปริซึม',
    effectSummary: 'กระสุนธรรมดาทะลุเกราะเข้า 35% + แรง 2 เท่า',
    hint: 'หากไม่ถนัดเปิด Slow-Time ยิงธรรมดาก็ลดเลือดบอสได้เรื่อยๆ แล้ว',
  },
];

export function Stage5Prism2D({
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
  const [drills, setDrills] = useState({ slowEvade: false, breakMirror: false, hitOpenBoss: false });

  const [status, setStatus] = useState<'READY' | 'PLAYING' | 'LOST' | 'WON'>(isSolved ? 'WON' : 'READY');
  const [hud, setHud] = useState({
    hp: 100,
    maxHp: 100,
    bossHp: BOSS_HP_MAX,
    slowMo: false,
    mirrorsLeft: MIRROR_COUNT,
    vulnTimer: 0,
    evades: 0,
  });

  const keysRef = useRef<Record<string, boolean>>({});
  const joyRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const simRef = useRef({
    status: isSolved ? ('WON' as const) : ('READY' as 'READY' | 'PLAYING' | 'LOST' | 'WON'),
    px: W / 2,
    py: H - 68,
    hp: 100,
    maxHp: 100,
    invuln: 0,
    evadeTimer: 0,
    evadeCd: 0,
    slowTimer: 0,
    evades: 0,
    pFireCd: 0,
    pShots: [] as Array<{ x: number; y: number; vx: number; vy: number; power: boolean }>,

    bx: W / 2,
    by: 88,
    bossHp: BOSS_HP_MAX,
    mirrors: [2, 2, 2],
    vulnTimer: 0,
    immunePopupCd: 0,
    spiralAngle: 0,
    spiralCd: 0.4,
    volleyCd: 2.1,
    volleyWarn: 0,
    beamCd: 3.1,
    beamState: 'IDLE' as 'IDLE' | 'WARN' | 'FIRE',
    beamTimer: 0,
    beamAngle: 0,
    shake: 0,
    bullets: [] as Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      grazed?: boolean;
      colorKind: 'BLUE' | 'RED';
    }>,
    sparks: [] as SparkParticle[],
    rings: [] as ShockwaveRing[],
    popups: [] as FloatingPopup[],
  });

  const revealedCode = decryptTextWithChain(rewardCipher, priorAnswers);

  const pushSparks = (x: number, y: number, color: string, count = 10) => {
    const arr = simRef.current.sparks;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 190;
      const life = 0.25 + Math.random() * 0.25;
      arr.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life, maxLife: life, size: 2.2, color });
    }
  };

  const pushRing = (x: number, y: number, color: string, maxR = 90) => {
    simRef.current.rings.push({ x, y, r: 8, maxR, color, life: 0.35, maxLife: 0.35 });
  };

  const pushPopup = (x: number, y: number, text: string, color: string) => {
    simRef.current.popups.push({ x, y, vy: -42, text, color, life: 0.85, maxLife: 0.85 });
  };

  const startGame = useCallback(
    (tutMode = tutorialRef.current) => {
      setIsTutorial(tutMode);
      tutorialRef.current = tutMode;
      if (tutMode) setDrills({ slowEvade: false, breakMirror: false, hitOpenBoss: false });
      const maxHp = assistRef.current >= 1 ? 145 : 100;
      const s = simRef.current;
      s.status = 'PLAYING';
      s.px = W / 2;
      s.py = H - 68;
      s.hp = maxHp;
      s.maxHp = maxHp;
      s.invuln = 0;
      s.evadeTimer = 0;
      s.evadeCd = 0;
      s.slowTimer = 0;
      s.evades = 0;
      s.pShots = [];
      s.bossHp = BOSS_HP_MAX;
      s.mirrors = [2, 2, 2];
      s.vulnTimer = 0;
      s.immunePopupCd = 0;
      s.spiralCd = 0.42;
      s.volleyCd = 2.0;
      s.volleyWarn = 0;
      s.beamCd = 2.9;
      s.beamState = 'IDLE';
      s.shake = 0;
      s.bullets = [];
      s.sparks = [];
      s.rings = [];
      s.popups = [];
      setStatus('PLAYING');
      setHud({
        hp: maxHp,
        maxHp,
        bossHp: BOSS_HP_MAX,
        slowMo: false,
        mirrorsLeft: MIRROR_COUNT,
        vulnTimer: 0,
        evades: 0,
      });
      startBgm(stageNumber);
    },
    [stageNumber],
  );

  const handleToggleTutorial = useCallback(() => {
    startGame(!tutorialRef.current);
  }, [startGame]);

  const triggerEvade = useCallback((fromTouch = false) => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.evadeCd > 0) return;
    const tier = assistRef.current;
    s.evadeTimer = fromTouch ? 0.34 : 0.26;
    s.evadeCd = tier >= 4 || tutorialRef.current ? 0.32 : 0.56;
    s.invuln = Math.max(s.invuln, fromTouch ? 0.36 : 0.28);
    sfx.dash();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (simRef.current.status === 'PLAYING' && (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'KeyJ')) {
        e.preventDefault();
        triggerEvade(false);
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
  }, [triggerEvade]);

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
        if (s.evadeTimer > 0) s.evadeTimer = Math.max(0, s.evadeTimer - dt);
        if (s.evadeCd > 0) s.evadeCd = Math.max(0, s.evadeCd - dt);
        if (s.slowTimer > 0) s.slowTimer = Math.max(0, s.slowTimer - dt);
        if (s.immunePopupCd > 0) s.immunePopupCd = Math.max(0, s.immunePopupCd - dt);
        if (s.shake > 0) s.shake = Math.max(0, s.shake - 28 * dt);

        if (s.vulnTimer > 0) {
          s.vulnTimer = Math.max(0, s.vulnTimer - dt);
          if (s.vulnTimer === 0 && s.bossHp > 0) {
            s.mirrors = [2, 2, 2];
            pushRing(s.bx, s.by, '#A855F7', 95);
            pushPopup(s.bx, s.by + 36, 'กระจกฟื้นฟู!', '#C084FC');
          }
        }

        const worldScale = s.slowTimer > 0 ? 0.25 : 1;
        const eDt = dt * worldScale;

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
        const pSpd = s.evadeTimer > 0 ? 545 : 260;
        s.px = Math.max(20, Math.min(W - 20, s.px + mx * pSpd * dt));
        s.py = Math.max(145, Math.min(H - 20, s.py + my * pSpd * dt));

        // Player auto-aim shots: targets nearest alive mirror during Slow-Time, otherwise boss
        s.pFireCd -= dt;
        const fireRate = s.slowTimer > 0 ? 0.1 : s.vulnTimer > 0 ? 0.24 : 0.34;
        if (s.pFireCd <= 0) {
          s.pFireCd = fireRate;
          let tx = s.bx;
          let ty = s.by;
          if (s.slowTimer > 0 && s.mirrors.some((m) => m > 0)) {
            let bestD = Infinity;
            for (let m = 0; m < MIRROR_COUNT; m++) {
              if (s.mirrors[m] <= 0) continue;
              const ma = now * 0.0022 + (m * Math.PI * 2) / MIRROR_COUNT;
              const mxPos = s.bx + Math.cos(ma) * MIRROR_ORBIT_R;
              const myPos = s.by + Math.sin(ma) * MIRROR_ORBIT_R;
              const dist = Math.hypot(mxPos - s.px, myPos - s.py);
              if (dist < bestD) {
                bestD = dist;
                tx = mxPos;
                ty = myPos;
              }
            }
          }
          const dx = tx - s.px;
          const dy = ty - s.py;
          const d = Math.hypot(dx, dy) || 1;
          s.pShots.push({
            x: s.px,
            y: s.py - 8,
            vx: (dx / d) * 580,
            vy: (dy / d) * 580,
            power: s.slowTimer > 0 || s.vulnTimer > 0,
          });
        }

        const mirrorsAliveBefore = s.mirrors.filter((m) => m > 0).length;
        for (let i = s.pShots.length - 1; i >= 0; i--) {
          const sh = s.pShots[i];
          sh.x += sh.vx * dt;
          sh.y += sh.vy * dt;

          // Check mirror hits
          let hitMirror = false;
          for (let m = 0; m < MIRROR_COUNT; m++) {
            if (s.mirrors[m] <= 0) continue;
            const ma = now * 0.0022 + (m * Math.PI * 2) / MIRROR_COUNT;
            const mxPos = s.bx + Math.cos(ma) * MIRROR_ORBIT_R;
            const myPos = s.by + Math.sin(ma) * MIRROR_ORBIT_R;
            if (Math.hypot(sh.x - mxPos, sh.y - myPos) < 22) {
              hitMirror = true;
              if (s.slowTimer > 0 || tier >= 5) {
                s.mirrors[m] -= 1;
                pushSparks(mxPos, myPos, '#FACC15', 8);
                if (s.mirrors[m] <= 0) {
                  sfx.breakStun();
                  pushRing(mxPos, myPos, '#FACC15', 65);
                  const remaining = s.mirrors.filter((v) => v > 0).length;
                  if (isTut) setDrills((d) => (d.breakMirror ? d : { ...d, breakMirror: true }));
                  if (remaining === 0) {
                    s.vulnTimer = 5.0;
                    pushRing(s.bx, s.by, '#38BDF8', 110);
                    pushPopup(s.bx, s.by + 34, 'OPEN 5s! (16 DMG)', '#38BDF8');
                  } else {
                    pushPopup(mxPos, myPos - 14, `MIRROR ${MIRROR_COUNT - remaining}/${MIRROR_COUNT}`, '#FACC15');
                  }
                } else {
                  sfx.hit();
                }
              } else {
                pushSparks(mxPos, myPos, '#94A3B8', 3);
                if (s.immunePopupCd <= 0) {
                  s.immunePopupCd = 0.55;
                  pushPopup(mxPos, myPos - 14, 'IMMUNE (0) · Evade กระสุนฟ้า!', '#94A3B8');
                }
              }
              s.pShots.splice(i, 1);
              break;
            }
          }
          if (hitMirror) continue;

          if (Math.hypot(sh.x - s.bx, sh.y - s.by) < 30) {
            const bossOpen = s.vulnTimer > 0 || mirrorsAliveBefore === 0;
            if (bossOpen) {
              const dmg = 16 * (tier >= 5 ? 2 : 1);
              s.bossHp = Math.max(0, s.bossHp - dmg);
              pushSparks(sh.x, sh.y, '#FACC15', 6);
              pushPopup(s.bx + (Math.random() - 0.5) * 20, s.by - 28, `-${dmg}`, '#FDE047');
              sfx.hit();
              if (isTut) setDrills((d) => (d.hitOpenBoss ? d : { ...d, hitOpenBoss: true }));
            } else if (tier >= 5) {
              const pierceDmg = 6;
              s.bossHp = Math.max(0, s.bossHp - pierceDmg);
              pushSparks(sh.x, sh.y, '#38BDF8', 4);
              pushPopup(s.bx, s.by - 28, `PIERCE -${pierceDmg}`, '#38BDF8');
            } else {
              pushSparks(sh.x, sh.y, '#94A3B8', 4);
              if (s.immunePopupCd <= 0) {
                s.immunePopupCd = 0.55;
                pushPopup(s.bx, s.by - 28, 'IMMUNE (0) · ตีกระจก 3 บาน!', '#94A3B8');
              }
            }
            s.pShots.splice(i, 1);
            if (s.bossHp <= 0) {
              if (isTut) {
                s.bossHp = BOSS_HP_MAX;
                s.mirrors = [2, 2, 2];
                s.vulnTimer = 0;
                pushRing(s.bx, s.by, '#A855F7', 120);
                pushPopup(s.bx, s.by + 30, 'รีเซ็ตหุ่นฝึก!', '#38BDF8');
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
          if (sh.y < -20 || sh.x < -20 || sh.x > W + 20) s.pShots.splice(i, 1);
        }

        const phase2 = s.bossHp <= BOSS_HP_MAX * 0.55;
        s.bx = W / 2 + Math.sin(now * (phase2 ? 0.00145 : 0.00115)) * 160;
        const bMult = tier >= 3 || isTut ? 0.72 : 1;

        // Blue grazeable spiral orbs
        s.spiralAngle += (phase2 ? 2.6 : 2.15) * eDt;
        s.spiralCd -= eDt;
        if (s.spiralCd <= 0) {
          s.spiralCd = isTut ? 0.36 : phase2 ? 0.25 : 0.33;
          const arms = phase2 ? 6 : 5;
          for (let k = 0; k < arms; k++) {
            const a = s.spiralAngle + (k * Math.PI * 2) / arms;
            s.bullets.push({
              x: s.bx,
              y: s.by,
              vx: Math.cos(a) * (phase2 ? 195 : 175) * bMult,
              vy: Math.sin(a) * (phase2 ? 195 : 175) * bMult,
              r: 6.5,
              colorKind: 'BLUE',
            });
          }
        }

        // Red ungrazeable aimed volley (25 DMG on direct hit)
        if (s.volleyWarn > 0) {
          s.volleyWarn -= eDt;
          if (s.volleyWarn <= 0) {
            s.volleyCd = phase2 ? 1.65 : 2.2;
            const aim = Math.atan2(s.py - s.by, s.px - s.bx);
            for (const off of [-0.32, -0.16, 0, 0.16, 0.32]) {
              s.bullets.push({
                x: s.bx,
                y: s.by,
                vx: Math.cos(aim + off) * 235 * bMult,
                vy: Math.sin(aim + off) * 235 * bMult,
                r: 7.5,
                colorKind: 'RED',
              });
            }
          }
        } else {
          s.volleyCd -= eDt;
          if (s.volleyCd <= 0) {
            s.volleyWarn = 0.52;
            sfx.warnRed();
          }
        }

        // Sweeping crimson laser beam
        if (s.beamState === 'IDLE') {
          s.beamCd -= eDt;
          if (s.beamCd <= 0) {
            s.beamState = 'WARN';
            s.beamTimer = 0.95;
            s.beamAngle = Math.atan2(s.py - s.by, s.px - s.bx);
            s.beamCd = phase2 ? 2.9 : 3.5;
            sfx.warnRed();
          }
        } else if (s.beamState === 'WARN') {
          s.beamTimer -= eDt;
          if (s.beamTimer <= 0) {
            s.beamState = 'FIRE';
            s.beamTimer = 0.46;
            s.shake = 5;
            sfx.hit();
          }
        } else {
          s.beamTimer -= eDt;
          const anglesToCheck = phase2 ? [s.beamAngle, s.beamAngle + 0.52] : [s.beamAngle];
          for (const ang of anglesToCheck) {
            const bdx = Math.cos(ang);
            const bdy = Math.sin(ang);
            const proj = (s.px - s.bx) * bdx + (s.py - s.by) * bdy;
            const perp = Math.abs((s.px - s.bx) * -bdy + (s.py - s.by) * bdx);
            if (proj > 0 && perp < 16 && s.evadeTimer <= 0 && s.invuln <= 0) {
              s.hp = Math.max(0, s.hp - (isTut ? 12 : 24));
              s.invuln = 0.5;
              s.shake = 7;
              sfx.hurt();
              pushPopup(s.px, s.py - 28, isTut ? '-12' : '-24', '#EF4444');
            }
          }
          if (s.beamTimer <= 0) s.beamState = 'IDLE';
        }

        const grazeDist = tier >= 2 || isTut ? 34 : 25;
        for (let i = s.bullets.length - 1; i >= 0; i--) {
          const b = s.bullets[i];
          b.x += b.vx * eDt;
          b.y += b.vy * eDt;
          const d = Math.hypot(b.x - s.px, b.y - s.py);

          if (b.colorKind === 'BLUE' && s.evadeTimer > 0 && !b.grazed && d < grazeDist + b.r) {
            b.grazed = true;
            s.slowTimer = 2.2;
            s.evades += 1;
            sfx.parry();
            pushRing(s.px, s.py, '#38BDF8', 82);
            pushPopup(s.px, s.py - 26, 'SLOW-TIME! ยิงกระจก!', '#38BDF8');
            pushSparks(s.px, s.py, '#38BDF8', 8);
            if (isTut) setDrills((dr) => (dr.slowEvade ? dr : { ...dr, slowEvade: true }));
          } else if (d < b.r + 7 && (b.colorKind === 'RED' ? s.invuln <= 0 : s.evadeTimer <= 0 && s.invuln <= 0)) {
            const hitDmg = b.colorKind === 'RED' ? (isTut ? 12 : 25) : isTut ? 8 : 14;
            s.hp = Math.max(0, s.hp - hitDmg);
            s.invuln = 0.44;
            s.shake = b.colorKind === 'RED' ? 7 : 4;
            sfx.hurt();
            pushPopup(
              s.px,
              s.py - 22,
              b.colorKind === 'RED' ? `RED HIT -${hitDmg}!` : `-${hitDmg}`,
              b.colorKind === 'RED' ? '#EF4444' : '#FB7185',
            );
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

      // Draw
      ctx.save();
      if (s.shake > 0) ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);

      drawCyberBackdrop(
        ctx,
        W,
        H,
        now,
        s.vulnTimer > 0 ? '#FACC15' : s.slowTimer > 0 ? '#38BDF8' : '#A855F7',
        s.slowTimer > 0 ? 'rgba(56,189,248,0.12)' : undefined,
      );

      // Prism arena sacred circle lines
      ctx.save();
      ctx.strokeStyle = s.vulnTimer > 0 ? 'rgba(250, 204, 21, 0.25)' : 'rgba(168, 85, 247, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2 + 25, 145, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const phase2 = s.bossHp <= BOSS_HP_MAX * 0.55;
      if (s.beamState !== 'IDLE') {
        const angles = phase2 ? [s.beamAngle, s.beamAngle + 0.52] : [s.beamAngle];
        for (const ang of angles) {
          ctx.save();
          ctx.translate(s.bx, s.by);
          ctx.rotate(ang);
          if (s.beamState === 'WARN') {
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
            ctx.setLineDash([8, 6]);
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(780, 0);
            ctx.stroke();
          } else {
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = '#EF4444';
            ctx.fillRect(0, -15, 780, 30);
            ctx.fillStyle = '#FECACA';
            ctx.fillRect(0, -5, 780, 10);
          }
          ctx.restore();
        }
      }

      // 3 Orbiting Prism Mirrors
      for (let m = 0; m < MIRROR_COUNT; m++) {
        if (s.mirrors[m] <= 0) continue;
        const ma = now * 0.0022 + (m * Math.PI * 2) / MIRROR_COUNT;
        const mxPos = s.bx + Math.cos(ma) * MIRROR_ORBIT_R;
        const myPos = s.by + Math.sin(ma) * MIRROR_ORBIT_R;
        ctx.save();
        ctx.translate(mxPos, myPos);
        ctx.rotate(ma + Math.PI / 2);
        ctx.fillStyle = s.slowTimer > 0 ? '#38BDF8' : '#E2E8F0';
        ctx.strokeStyle = s.slowTimer > 0 ? '#FACC15' : '#A855F7';
        ctx.lineWidth = 2.5;
        ctx.fillRect(-12, -5, 24, 10);
        ctx.strokeRect(-12, -5, 24, 10);
        ctx.restore();
      }

      // Boss Prism Seraph
      ctx.save();
      ctx.translate(s.bx, s.by);
      if (s.vulnTimer <= 0 && s.mirrors.some((m) => m > 0)) {
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 36, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.save();
      ctx.rotate(now * 0.0022);
      const pGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
      pGrad.addColorStop(0, s.vulnTimer > 0 ? '#FDE047' : s.slowTimer > 0 ? '#38BDF8' : '#E879F9');
      pGrad.addColorStop(1, s.vulnTimer > 0 ? '#B45309' : '#4C1D95');
      ctx.fillStyle = pGrad;
      ctx.fillRect(-22, -22, 44, 44);
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 2;
      ctx.strokeRect(-22, -22, 44, 44);
      ctx.restore();
      ctx.rotate(-now * 0.003);
      ctx.strokeStyle = s.vulnTimer > 0 ? '#FACC15' : s.slowTimer > 0 ? '#38BDF8' : '#E879F9';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-15, -15, 30, 30);
      ctx.restore();

      if (s.beamState === 'WARN') {
        drawTelegraphSpark(ctx, s.bx, s.by, 'red', 1 - s.beamTimer / 0.95, 42);
      } else if (s.volleyWarn > 0) {
        drawTelegraphSpark(ctx, s.bx, s.by, 'red', 1 - s.volleyWarn / 0.52, 32);
      }

      for (const sh of s.pShots) {
        drawGlowOrb(
          ctx,
          sh.x,
          sh.y,
          sh.power ? 5 : 3.5,
          sh.power ? '#FACC15' : '#34D399',
          sh.power ? '#FDE047' : '#10B981',
        );
      }

      for (const b of s.bullets) {
        if (b.colorKind === 'BLUE') {
          drawGlowOrb(ctx, b.x, b.y, b.r, '#38BDF8', '#93C5FD');
        } else {
          drawGlowOrb(ctx, b.x, b.y, b.r, '#EF4444', '#FCA5A5');
        }
      }

      const aimA = Math.atan2(s.by - s.py, s.bx - s.px);
      drawTopDownHero(ctx, {
        x: s.px,
        y: s.py,
        aimAngle: aimA,
        primaryHex: s.slowTimer > 0 ? '#EAB308' : '#16A34A',
        visorHex: s.evadeTimer > 0 ? '#38BDF8' : s.slowTimer > 0 ? '#FDE047' : '#4ADE80',
        nowMs: now,
        dashActive: s.evadeTimer > 0,
        shieldRing: s.evadeTimer > 0 || s.slowTimer > 0,
      });

      if (s.vulnTimer > 0) {
        ctx.fillStyle = '#FACC15';
        ctx.font = 'bold 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`PRISM EXPOSED · ${s.vulnTimer.toFixed(1)}s (16 DMG/HIT!)`, W / 2, 26);
      } else if (s.slowTimer > 0) {
        ctx.fillStyle = '#38BDF8';
        ctx.font = 'bold 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('SLOW TIME · ยิงทำลายกระจก 3 บาน!', W / 2, 26);
      }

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
          slowMo: s.slowTimer > 0,
          mirrorsLeft: s.mirrors.filter((m) => m > 0).length,
          vulnTimer: s.vulnTimer,
          evades: s.evades,
        });
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
      stopBgm();
    };
  }, [stageNumber]);

  return (
    <section aria-labelledby="stage5-title" className="space-y-2.5 sm:space-y-6">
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
          id="stage5-title"
          className="text-lg font-bold tracking-tight text-white sm:text-3xl"
          style={{ textWrap: 'balance' }}
        >
          ด่านที่ {stageNumber} · Prism Tempest
        </h1>
        <p className="text-[11px] leading-snug text-zinc-400 sm:hidden">
          Evade เฉียดกระสุนฟ้าเปิด Slow-Time ยิงกระจก 3 บาน · หลบกระสุนแดง!
        </p>
        <p className="hidden sm:block max-w-2xl text-sm leading-relaxed text-zinc-300">
          บอสจะอมตะ <span className="font-semibold text-zinc-200">0 DMG</span> จนกว่าจะกด{' '}
          <span className="font-semibold text-sky-300">Evade เฉียดกระสุนฟ้า</span> เปิด Slow-Time ยิง{' '}
          <span className="font-semibold text-amber-300">กระจก 3 บาน</span> ให้แตกครบ! (ระวังกระสุนแดงโดน 25 DMG)
        </p>
      </div>

      <div className="space-y-2 sm:space-y-4 rounded-xl border border-zinc-800 bg-[#10141A] p-2.5 sm:p-6">
        <StageTutorialBar
          stageNumber={stageNumber}
          isTutorial={isTutorial}
          onToggleTutorial={handleToggleTutorial}
          tipText="เข้าฝึกเฉียดกระสุนสีฟ้าเปิด Slow-Time เพื่อยิงทำลายกระจก 3 บานก่อนสู้จริง"
          drills={[
            { label: 'Evade กระสุนฟ้าเปิด Slow-Time', done: drills.slowEvade },
            { label: 'ทำลายกระจก 1 บานใน Slow-Time', done: drills.breakMirror },
            { label: 'ยิงบอสตอนกระจกแตกครบ', done: drills.hitOpenBoss },
          ]}
        />

        <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-[#080B11]">
          <ArcadeHud
            playerLabel="STRIKER HP"
            playerHp={hud.hp}
            playerMaxHp={hud.maxHp}
            playerSubText={`EVADES: ${hud.evades}`}
            bossLabel="PRISM SERAPH"
            bossHp={hud.bossHp}
            bossMaxHp={BOSS_HP_MAX}
            bossFillClass={hud.vulnTimer > 0 ? 'bg-amber-400' : 'bg-purple-500'}
            bossSubText={
              hud.vulnTimer > 0
                ? `OPEN ${hud.vulnTimer.toFixed(1)}s`
                : `กระจก ${hud.mirrorsLeft}/${MIRROR_COUNT}`
            }
            bossSubRatio={hud.vulnTimer > 0 ? hud.vulnTimer / 5 : hud.mirrorsLeft / MIRROR_COUNT}
            bossSubFillClass={hud.vulnTimer > 0 ? 'bg-amber-300' : 'bg-purple-400'}
            centerBadgeText={
              hud.vulnTimer > 0 ? 'EXPOSED · 16 DMG' : hud.slowMo ? 'SLOW-TIME ACTIVE' : 'BLUE=SLOW · RED=25 DMG'
            }
            centerBadgeTone={hud.vulnTimer > 0 ? 'amber' : hud.slowMo ? 'cyan' : 'purple'}
          />

          <div className="relative">
            <canvas ref={canvasRef} width={W} height={H} className="block h-[38dvh] min-h-[230px] max-h-[340px] w-full object-contain bg-[#06090F] sm:h-auto sm:max-h-none touch-none select-none" />
            <div className="crt-overlay" aria-hidden="true" />
            <EncounterWarningOverlay
              active={status === 'PLAYING'}
              subtitle="PRISM SERAPH · BLUE EVADE & 3 MIRRORS"
            />
          </div>

          {status !== 'PLAYING' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-[#080B11]/88 p-6 text-center">
              <p className="text-lg font-bold text-white">
                {status === 'WON'
                  ? 'ทำลาย Prism Seraph สำเร็จ!'
                  : status === 'LOST'
                    ? 'พลังชีวิตหมด ลองใหม่อีกครั้ง'
                    : 'เจาะเกราะกระจก 3 บาน'}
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
            label="บังคับหลบ 360°"
            accent="sky"
            onChange={(v) => {
              joyRef.current = v;
            }}
          />

          <ActionCluster
            primary={{
              label: 'Evade',
              keyHint: '(Space)',
              icon: <Zap className="h-4 w-4 shrink-0" />,
              onPress: () => triggerEvade(true),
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
