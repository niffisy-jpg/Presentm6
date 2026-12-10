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
const H = 400;
const BOSS_HP_MAX = 290;

const ASSIST_TIERS: [
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
] = [
  { level: 1, title: 'ตัวช่วย 1 · เกราะเสริม', effectSummary: 'เพิ่มพลังชีวิตเป็น 145', hint: 'กดหลบ (Evade / Space) ทะลุกระสุนในจังหวะเฉียดจะเปิด Slow-Time ยิงสวนรัวแรง 5 เท่า' },
  { level: 2, title: 'ตัวช่วย 2 · จับจังหวะง่ายขึ้น', effectSummary: 'ขยายระยะเปิด Slow-Time Counter กว้างขึ้น', hint: 'เมื่อเห็นเส้นเล็งสีส้มลากผ่านจอ อีก 0.9 วินาทีจะเป็นลำแสงแดง ให้อยู่นอกเส้นหรือ Evade ตัด' },
  { level: 3, title: 'ตัวช่วย 3 · กระสุนช้าลง', effectSummary: 'ลดความเร็วลูกกระสุนลง 25%', hint: 'ปืนธรรมดาจะลดเลือดบอสทีละน้อย ต้องใช้ Perfect Evade หน่วงเวลาเพื่อระดมยิงแรง!' },
  { level: 4, title: 'ตัวช่วย 4 · คูลดาวน์ไว', effectSummary: 'ลดคูลดาวน์ Evade เหลือ 0.32 วินาที', hint: 'ในเฟสสองบอสจะยิงเลเซอร์คู่และชุดดาวกระจาย ให้เดินวนกว้างๆ รอบกลางสนาม' },
  { level: 5, title: 'ตัวช่วย 5 · ลำแสงแรง 2 เท่า', effectSummary: 'เพิ่มความแรงกระสุนผู้เล่นเป็น 2 เท่า', hint: 'กดหลบผ่านเส้นประเตือนก่อนยิงก็เปิด Slow-Time ได้เช่นกัน' },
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
}: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [assistTier, setAssistTier] = useState<AssistTier>(0);
  const assistRef = useRef<AssistTier>(0);
  assistRef.current = assistTier;

  const [isTutorial, setIsTutorial] = useState(false);
  const tutorialRef = useRef(false);
  tutorialRef.current = isTutorial;
  const [drills, setDrills] = useState({ slowEvade: false, powerShot: false, dodgeBeam: false });

  const [status, setStatus] = useState<'READY' | 'PLAYING' | 'LOST' | 'WON'>(isSolved ? 'WON' : 'READY');
  const [hud, setHud] = useState({ hp: 100, maxHp: 100, bossHp: BOSS_HP_MAX, slowMo: false, evades: 0 });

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
    by: 86,
    bossHp: BOSS_HP_MAX,
    spiralAngle: 0,
    spiralCd: 0.4,
    volleyCd: 2.2,
    volleyWarn: 0,
    beamCd: 3.1,
    beamState: 'IDLE' as 'IDLE' | 'WARN' | 'FIRE',
    beamTimer: 0,
    beamAngle: 0,
    beamHitPlayer: false,
    shake: 0,
    bullets: [] as Array<{ x: number; y: number; vx: number; vy: number; r: number; grazed?: boolean; kind: 'ORB' | 'STAR' }>,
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

  const startGame = useCallback((tutMode = tutorialRef.current) => {
    setIsTutorial(tutMode);
    tutorialRef.current = tutMode;
    if (tutMode) setDrills({ slowEvade: false, powerShot: false, dodgeBeam: false });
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
    s.spiralCd = 0.45;
    s.volleyCd = 2.0;
    s.volleyWarn = 0;
    s.beamCd = 2.9;
    s.beamState = 'IDLE';
    s.beamHitPlayer = false;
    s.shake = 0;
    s.bullets = [];
    s.sparks = [];
    s.rings = [];
    s.popups = [];
    setStatus('PLAYING');
    startBgm(5);
  }, []);

  const handleToggleTutorial = useCallback(() => {
    startGame(!tutorialRef.current);
  }, [startGame]);

  const triggerEvade = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.evadeCd > 0) return;
    const tier = assistRef.current;
    s.evadeTimer = 0.25;
    s.evadeCd = tier >= 4 || tutorialRef.current ? 0.32 : 0.58;
    s.invuln = Math.max(s.invuln, 0.29);
    sfx.dash();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (simRef.current.status === 'PLAYING' && (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'KeyJ')) {
        e.preventDefault();
        triggerEvade();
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
        if (s.shake > 0) s.shake = Math.max(0, s.shake - 28 * dt);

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
        const pSpd = s.evadeTimer > 0 ? 540 : 255;
        s.px = Math.max(20, Math.min(W - 20, s.px + mx * pSpd * dt));
        s.py = Math.max(135, Math.min(H - 20, s.py + my * pSpd * dt));

        // Player auto-aim shots
        s.pFireCd -= dt;
        const fireRate = s.slowTimer > 0 ? 0.08 : 0.23;
        if (s.pFireCd <= 0) {
          s.pFireCd = fireRate;
          const dx = s.bx - s.px;
          const dy = s.by - s.py;
          const d = Math.hypot(dx, dy) || 1;
          s.pShots.push({
            x: s.px,
            y: s.py - 8,
            vx: (dx / d) * 560,
            vy: (dy / d) * 560,
            power: s.slowTimer > 0,
          });
        }

        for (let i = s.pShots.length - 1; i >= 0; i--) {
          const sh = s.pShots[i];
          sh.x += sh.vx * dt;
          sh.y += sh.vy * dt;
          if (Math.hypot(sh.x - s.bx, sh.y - s.by) < 30) {
            const dmg = (sh.power ? 5 : 1) * (tier >= 5 ? 2 : 1);
            s.bossHp = Math.max(0, s.bossHp - dmg);
            if (sh.power) {
              pushSparks(sh.x, sh.y, '#FACC15', 3);
              if (isTut) setDrills((d) => (d.powerShot ? d : { ...d, powerShot: true }));
            }
            s.pShots.splice(i, 1);
            if (s.bossHp <= 0) {
              if (isTut) {
                s.bossHp = BOSS_HP_MAX;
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
        s.bx = W / 2 + Math.sin(now * (phase2 ? 0.0015 : 0.0012)) * 165;
        const bMult = tier >= 3 || isTut ? 0.72 : 1;

        s.spiralAngle += (phase2 ? 2.8 : 2.3) * eDt;
        s.spiralCd -= eDt;
        if (s.spiralCd <= 0) {
          s.spiralCd = isTut ? 0.34 : phase2 ? 0.22 : 0.31;
          const arms = phase2 ? 7 : 5;
          for (let k = 0; k < arms; k++) {
            const a = s.spiralAngle + (k * Math.PI * 2) / arms;
            s.bullets.push({
              x: s.bx,
              y: s.by,
              vx: Math.cos(a) * (phase2 ? 205 : 180) * bMult,
              vy: Math.sin(a) * (phase2 ? 205 : 180) * bMult,
              r: 6,
              kind: 'ORB',
            });
          }
        }

        if (s.volleyWarn > 0) {
          s.volleyWarn -= eDt;
          if (s.volleyWarn <= 0) {
            s.volleyCd = phase2 ? 1.55 : 2.15;
            const aim = Math.atan2(s.py - s.by, s.px - s.bx);
            for (const off of [-0.36, -0.18, 0, 0.18, 0.36]) {
              s.bullets.push({
                x: s.bx,
                y: s.by,
                vx: Math.cos(aim + off) * 235 * bMult,
                vy: Math.sin(aim + off) * 235 * bMult,
                r: 7,
                kind: 'STAR',
              });
            }
          }
        } else {
          s.volleyCd -= eDt;
          if (s.volleyCd <= 0) {
            s.volleyWarn = 0.5;
            sfx.warnShot();
          }
        }

        if (s.beamState === 'IDLE') {
          s.beamCd -= eDt;
          if (s.beamCd <= 0) {
            s.beamState = 'WARN';
            s.beamTimer = 0.95;
            s.beamAngle = Math.atan2(s.py - s.by, s.px - s.bx);
            s.beamHitPlayer = false;
            s.beamCd = phase2 ? 2.8 : 3.4;
            sfx.warnRed();
          }
        } else if (s.beamState === 'WARN') {
          s.beamTimer -= eDt;
          if (s.beamTimer <= 0) {
            s.beamState = 'FIRE';
            s.beamTimer = 0.48;
            s.shake = 5;
            sfx.hit();
          }
        } else {
          s.beamTimer -= eDt;
          const anglesToCheck = phase2 ? [s.beamAngle, s.beamAngle + 0.55] : [s.beamAngle];
          for (const ang of anglesToCheck) {
            const bdx = Math.cos(ang);
            const bdy = Math.sin(ang);
            const proj = (s.px - s.bx) * bdx + (s.py - s.by) * bdy;
            const perp = Math.abs((s.px - s.bx) * -bdy + (s.py - s.by) * bdx);
            if (proj > 0 && perp < 16) {
              if (s.evadeTimer > 0) {
                if (s.slowTimer <= 0.3) {
                  s.slowTimer = 2.0;
                  s.evades += 1;
                  sfx.parry();
                  pushRing(s.px, s.py, '#38BDF8', 85);
                  pushPopup(s.px, s.py - 28, 'SLOW TIME!', '#38BDF8');
                  if (isTut) setDrills((d) => ({ ...d, slowEvade: true, dodgeBeam: true }));
                }
              } else if (s.invuln <= 0) {
                s.beamHitPlayer = true;
                s.hp = Math.max(0, s.hp - (isTut ? 12 : 24));
                s.invuln = 0.5;
                s.shake = 7;
                sfx.hurt();
                pushPopup(s.px, s.py - 28, isTut ? '-12' : '-24', '#EF4444');
              }
            }
          }
          if (s.beamTimer <= 0) {
            if (isTut && !s.beamHitPlayer) {
              setDrills((d) => (d.dodgeBeam ? d : { ...d, dodgeBeam: true }));
            }
            s.beamState = 'IDLE';
          }
        }

        const grazeDist = tier >= 2 || isTut ? 32 : 24;
        for (let i = s.bullets.length - 1; i >= 0; i--) {
          const b = s.bullets[i];
          b.x += b.vx * eDt;
          b.y += b.vy * eDt;
          const d = Math.hypot(b.x - s.px, b.y - s.py);
          if (s.evadeTimer > 0 && !b.grazed && d < grazeDist + b.r) {
            b.grazed = true;
            s.slowTimer = 2.0;
            s.evades += 1;
            sfx.parry();
            pushRing(s.px, s.py, '#38BDF8', 80);
            pushPopup(s.px, s.py - 26, 'PERFECT EVADE!', '#38BDF8');
            pushSparks(s.px, s.py, '#38BDF8', 8);
            if (isTut) setDrills((dr) => (dr.slowEvade ? dr : { ...dr, slowEvade: true }));
          } else if (d < b.r + 8 && s.invuln <= 0) {
            s.hp = Math.max(0, s.hp - (isTut ? 10 : 16));
            s.invuln = 0.42;
            s.shake = 5;
            sfx.hurt();
            pushPopup(s.px, s.py - 22, isTut ? '-10' : '-16', '#FB7185');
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
        s.slowTimer > 0 ? '#38BDF8' : '#A855F7',
        s.slowTimer > 0 ? 'rgba(56,189,248,0.12)' : undefined,
      );

      // Prism arena sacred circle lines
      ctx.save();
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2 + 25, 145, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const phase2 = s.bossHp <= BOSS_HP_MAX * 0.55;
      if (s.beamState !== 'IDLE') {
        const angles = phase2 ? [s.beamAngle, s.beamAngle + 0.55] : [s.beamAngle];
        for (const ang of angles) {
          ctx.save();
          ctx.translate(s.bx, s.by);
          ctx.rotate(ang);
          if (s.beamState === 'WARN') {
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
            ctx.setLineDash([8, 6]);
            ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(780, 0); ctx.stroke();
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

      // Boss Prism Seraph (orbiting crystal petals + double diamond prism core)
      ctx.save();
      ctx.translate(s.bx, s.by);
      for (let petal = 0; petal < 6; petal++) {
        const pa = now * 0.002 + (petal * Math.PI) / 3;
        ctx.save();
        ctx.rotate(pa);
        ctx.translate(34, 0);
        ctx.fillStyle = s.slowTimer > 0 ? '#38BDF8' : '#C084FC';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-4, -5);
        ctx.lineTo(-4, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      ctx.rotate(now * 0.0022);
      const pGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
      pGrad.addColorStop(0, s.slowTimer > 0 ? '#38BDF8' : '#E879F9');
      pGrad.addColorStop(1, '#4C1D95');
      ctx.fillStyle = pGrad;
      ctx.fillRect(-22, -22, 44, 44);
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 2;
      ctx.strokeRect(-22, -22, 44, 44);
      ctx.restore();
      ctx.rotate(-now * 0.003);
      ctx.strokeStyle = s.slowTimer > 0 ? '#38BDF8' : '#E879F9';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-15, -15, 30, 30);
      ctx.restore();

      if (s.beamState === 'WARN') {
        drawTelegraphSpark(ctx, s.bx, s.by, 'red', 1 - s.beamTimer / 0.95, 42);
      } else if (s.volleyWarn > 0) {
        drawTelegraphSpark(ctx, s.bx, s.by, 'cyan', 1 - s.volleyWarn / 0.5, 32);
      }

      for (const sh of s.pShots) {
        drawGlowOrb(ctx, sh.x, sh.y, sh.power ? 5 : 3.5, sh.power ? '#FACC15' : '#34D399', sh.power ? '#FDE047' : '#10B981');
      }

      for (const b of s.bullets) {
        drawGlowOrb(
          ctx,
          b.x,
          b.y,
          b.r,
          s.slowTimer > 0 ? '#60A5FA' : b.kind === 'STAR' ? '#F59E0B' : '#FB7185',
          s.slowTimer > 0 ? '#38BDF8' : b.kind === 'STAR' ? '#FBBF24' : '#F43F5E',
        );
      }

      // Detailed Top-Down Striker Fighter pointed at Boss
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

      if (s.slowTimer > 0) {
        ctx.fillStyle = '#38BDF8';
        ctx.font = 'bold 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('TIME SLOW COUNTER · 5x POWER FIRE', W / 2, 26);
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
  }, []);

  return (
    <section aria-labelledby="stage5-title" className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ 5 จาก 10</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-emerald-400">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1 id="stage5-title" className="text-2xl font-bold tracking-tight text-white sm:text-3xl" style={{ textWrap: 'balance' }}>
          ด่านที่ 5 · Prism Tempest
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300">
          ฝ่าพายุกระสุนและลำแสงคู่ กด <span className="font-semibold text-sky-300">Evade เฉียดกระสุน/เส้นแสง</span> เพื่อเปิด Slow-Time แล้วยิงกระสุนทองคำสวนกลับ 5 เท่า
        </p>
      </div>

      <div className="space-y-4 rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6">
        <StageTutorialBar
          stageNumber={5}
          isTutorial={isTutorial}
          onToggleTutorial={handleToggleTutorial}
          tipText="เข้าฝึกจังหวะ Evade เฉียดกระสุนเปิด Slow-Time ก่อนสู้จริง"
          drills={[
            { label: 'Evade เปิด Slow-Time', done: drills.slowEvade },
            { label: 'ยิงกระสุนทองโดนบอส', done: drills.powerShot },
            { label: 'หลบ/ตัดเส้นเลเซอร์แดง', done: drills.dodgeBeam },
          ]}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] px-4 py-2.5 font-mono text-xs">
          <span className="tabular-nums text-emerald-300">HP: {hud.hp}/{hud.maxHp}</span>
          <span className="tabular-nums text-sky-300">PERFECT EVADE: {hud.evades}</span>
          <span className="tabular-nums text-red-400">PRISM CORE: {hud.bossHp}/{BOSS_HP_MAX}</span>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-[#080B11]">
          <canvas ref={canvasRef} width={W} height={H} className="block w-full touch-none select-none" />
          {status !== 'PLAYING' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#080B11]/88 p-6 text-center">
              <p className="text-lg font-bold text-white">
                {status === 'WON' ? 'ทำลาย Prism Core สำเร็จ!' : status === 'LOST' ? 'พลังชีวิตหมด ลองใหม่อีกครั้ง' : 'ฝ่าพายุกระสุน 2D'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => startGame(false)}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                >
                  {status === 'READY' ? <Play className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
                  <span>{status === 'READY' ? 'เริ่มด่าน 5' : 'เล่นอีกครั้ง'}</span>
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
            label="บังคับหลบ 360°"
            accent="sky"
            onChange={(v) => { joyRef.current = v; }}
          />

          <TouchActionButton
            onPress={triggerEvade}
            className="flex-1 min-w-[170px] min-h-[74px] inline-flex items-center justify-center gap-2 rounded-xl border border-sky-400/60 bg-sky-500/20 px-4 text-sm font-bold text-sky-200 active:bg-sky-500/35 cursor-pointer"
          >
            <Zap className="h-5 w-5 shrink-0" />
            <span>Perfect Evade <span className="hidden sm:inline">(Space)</span></span>
          </TouchActionButton>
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
          nextLabel="ไปด่านที่ 6"
          onSolved={onSolved}
          onGoNext={onGoNext}
        />
      </div>
    </section>
  );
}
