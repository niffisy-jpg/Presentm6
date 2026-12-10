import { useCallback, useEffect, useRef, useState } from 'react';
import { Anchor, BookOpen, Play, RotateCcw, Sword } from 'lucide-react';
import type { AssistTier, StageNumber } from '../types';
import { startBgm, stopBgm } from '../utils/bgm';
import {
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
  onSolved: (answer: string) => void;
  onGoNext: () => void;
  onAssistUsed?: (tier: AssistTier) => void;
}

const W = 720;
const H = 375;
const TARGET_CORES = 6;
const STRIKE_RADIUS = 92;

const ASSIST_TIERS: [
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
] = [
  {
    level: 1,
    title: 'ตัวช่วย 1 · เฉลยลำดับแกน & หัวใจเพิ่ม',
    effectSummary: 'เพิ่มหัวใจเป็น 6 ดวง + เฉลยกฎตีเรียงลำดับ #1→#6',
    hint: 'แกนมีเกราะล็อก! ต้องโหนสลิงและกด Air Strike (J) ทำลายเรียงตามลำดับ #1 → #2 → #3 → #4 → #5 → #6 เท่านั้น แกนที่เปิดจะมีวงทองสว่าง',
  },
  {
    level: 2,
    title: 'ตัวช่วย 2 · แรงโน้มถ่วงเบา',
    effectSummary: 'ร่วงช้าลง 25% ทำให้คุมจังหวะกลางอากาศง่ายขึ้น',
    hint: 'กดฟาดโดนแกนทองเป้าหมายจะดีดตัวขึ้นสูงกลางอากาศอัตโนมัติ ช่วยให้โหนไปจุดถัดไปง่าย',
  },
  {
    level: 3,
    title: 'ตัวช่วย 3 · สลิงดึงไกลขึ้น',
    effectSummary: 'ขยายระยะจับสลิงอัตโนมัติให้กว้างขึ้น',
    hint: 'สังเกตแถบเตือนสายฟ้าแนวนอนล่างจอ ให้รีบโหนตัวขึ้นสูงก่อนเส้นพลาสมาจะยิง',
  },
  {
    level: 4,
    title: 'ตัวช่วย 4 · ใบเลื่อยช้าลง',
    effectSummary: 'ลดความเร็วการเคลื่อนที่ของใบเลื่อยลง 35%',
    hint: 'หากตกเหวจะเสีย 1 หัวใจและเด้งกลับขึ้นมากลางอากาศให้โหนต่อทันที',
  },
  {
    level: 5,
    title: 'ตัวช่วย 5 · กันตกเหวฉุกเฉิน',
    effectSummary: 'ตกเหวไม่เสียหัวใจและดีดตัวกลับขึ้นอัตโนมัติ',
    hint: 'ไล่ทำลายแกนทองเรียง #1 ถึง #6 ให้ครบก็ผ่านด่านทันที',
  },
];

export function Stage8Wire2D({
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
  const [drills, setDrills] = useState({ grappled: false, airStrike: false, swungCross: false });

  const [status, setStatus] = useState<'READY' | 'PLAYING' | 'LOST' | 'WON'>(isSolved ? 'WON' : 'READY');
  const [hud, setHud] = useState({ hp: 4, maxHp: 4, destroyed: 0 });

  const keysRef = useRef<Record<string, boolean>>({});
  const stickXRef = useRef<number>(0);
  const simRef = useRef({
    status: isSolved ? ('WON' as const) : ('READY' as 'READY' | 'PLAYING' | 'LOST' | 'WON'),
    px: 90,
    py: 190,
    vx: 0,
    vy: 0,
    facing: 1,
    hp: 4,
    maxHp: 4,
    invuln: 0,
    grappleIdx: -1,
    strikeAnim: 0,
    destroyed: 0,
    arcCd: 3.4,
    arcState: 'IDLE' as 'IDLE' | 'WARN' | 'FIRE',
    arcTimer: 0,
    arcY: 255,
    anchors: [
      { x: 95, y: 74 },
      { x: 220, y: 60 },
      { x: 355, y: 76 },
      { x: 490, y: 60 },
      { x: 625, y: 74 },
    ],
    cores: [] as Array<{ x: number; baseY: number; amp: number; phase: number; alive: boolean }>,
    saws: [
      { cx: 190, cy: 205, amp: 65, phase: 0 },
      { cx: 330, cy: 185, amp: 74, phase: 1.5 },
      { cx: 465, cy: 210, amp: 68, phase: 2.9 },
      { cx: 590, cy: 185, amp: 66, phase: 0.9 },
    ],
    sparks: [] as SparkParticle[],
    rings: [] as ShockwaveRing[],
    popups: [] as FloatingPopup[],
  });

  const revealedCode = decryptTextWithChain(rewardCipher, priorAnswers);

  const pushSparks = (x: number, y: number, color: string, count = 12) => {
    const arr = simRef.current.sparks;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 210;
      const life = 0.28 + Math.random() * 0.25;
      arr.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life, maxLife: life, size: 2.4, color });
    }
  };

  const pushRing = (x: number, y: number, color: string, maxR = 72) => {
    simRef.current.rings.push({ x, y, r: 10, maxR, color, life: 0.34, maxLife: 0.34 });
  };

  const spawnCores = () => [
    { x: 145, baseY: 165, amp: 14, phase: 0, alive: true },
    { x: 240, baseY: 225, amp: 16, phase: 1.1, alive: true },
    { x: 335, baseY: 145, amp: 14, phase: 2.2, alive: true },
    { x: 435, baseY: 230, amp: 16, phase: 3.1, alive: true },
    { x: 535, baseY: 150, amp: 14, phase: 0.8, alive: true },
    { x: 630, baseY: 215, amp: 16, phase: 2.0, alive: true },
  ];

  const startGame = useCallback(
    (tutMode = tutorialRef.current) => {
      setIsTutorial(tutMode);
      tutorialRef.current = tutMode;
      if (tutMode) setDrills({ grappled: false, airStrike: false, swungCross: false });
      const maxHp = assistRef.current >= 1 ? 6 : 4;
      const s = simRef.current;
      s.status = 'PLAYING';
      s.px = 95;
      s.py = 175;
      s.vx = 60;
      s.vy = -120;
      s.facing = 1;
      s.hp = maxHp;
      s.maxHp = maxHp;
      s.invuln = 0.7;
      s.grappleIdx = 0;
      s.strikeAnim = 0;
      s.destroyed = 0;
      s.arcCd = 3.6;
      s.arcState = 'IDLE';
      s.cores = spawnCores();
      s.sparks = [];
      s.rings = [];
      s.popups = [];
      setStatus('PLAYING');
      setHud({ hp: maxHp, maxHp, destroyed: 0 });
      startBgm(stageNumber);
    },
    [stageNumber],
  );

  const handleToggleTutorial = useCallback(() => {
    startGame(!tutorialRef.current);
  }, [startGame]);

  const toggleGrapple = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING') return;
    if (s.grappleIdx >= 0) {
      s.grappleIdx = -1;
      s.vy -= 105;
      return;
    }
    const maxRange = assistRef.current >= 3 || tutorialRef.current ? 305 : 225;
    let best = -1;
    let bestD = Infinity;
    s.anchors.forEach((a, i) => {
      const d = Math.hypot(a.x - s.px, a.y - s.py);
      if (d < maxRange && d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best >= 0) {
      s.grappleIdx = best;
      if (tutorialRef.current) setDrills((d) => (d.grappled ? d : { ...d, grappled: true }));
      sfx.dash();
      pushRing(s.anchors[best].x, s.anchors[best].y, '#38BDF8', 48);
      pushSparks(s.anchors[best].x, s.anchors[best].y, '#38BDF8', 8);
    }
  }, []);

  const triggerAirStrike = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING') return;
    s.strikeAnim = 0.22;
    sfx.slash();
    const now = performance.now();

    const targetIdx = s.destroyed;
    const targetCore = s.cores[targetIdx];
    let hitTarget = false;
    if (targetCore && targetCore.alive) {
      const cy = targetCore.baseY + Math.sin(now * 0.002 + targetCore.phase) * targetCore.amp;
      if (Math.hypot(targetCore.x - s.px, cy - s.py) <= STRIKE_RADIUS) {
        targetCore.alive = false;
        s.destroyed += 1;
        hitTarget = true;
        pushRing(targetCore.x, cy, '#FACC15', 82);
        pushSparks(targetCore.x, cy, '#FACC15', 16);
        s.popups.push({
          x: targetCore.x,
          y: cy - 18,
          vy: -40,
          text: `#${targetIdx + 1} OK! (${s.destroyed}/${TARGET_CORES})`,
          color: '#FACC15',
          life: 0.85,
          maxLife: 0.85,
        });
      }
    }

    if (!hitTarget) {
      // Check if player tried hitting a locked out-of-order core
      for (let i = targetIdx + 1; i < s.cores.length; i++) {
        const c = s.cores[i];
        const cy = c.baseY + Math.sin(now * 0.002 + c.phase) * c.amp;
        if (c.alive && Math.hypot(c.x - s.px, cy - s.py) <= STRIKE_RADIUS) {
          sfx.parry();
          pushSparks(c.x, cy, '#94A3B8', 6);
          s.popups.push({
            x: c.x,
            y: cy - 18,
            vy: -36,
            text: `LOCKED! ตี #${targetIdx + 1} ก่อน!`,
            color: '#94A3B8',
            life: 0.85,
            maxLife: 0.85,
          });
          break;
        }
      }
    }

    if (hitTarget) {
      s.vy = -225;
      s.grappleIdx = -1;
      if (tutorialRef.current) setDrills((d) => (d.airStrike ? d : { ...d, airStrike: true }));
      sfx.breakStun();
      if (s.destroyed >= TARGET_CORES) {
        if (tutorialRef.current) {
          s.cores = spawnCores();
          s.destroyed = 0;
          s.popups.push({
            x: W / 2,
            y: 120,
            vy: -20,
            text: 'ฝึกครบ #1–#6! รีเซ็ตแกนฝึก...',
            color: '#38BDF8',
            life: 1.2,
            maxLife: 1.2,
          });
          sfx.win();
        } else {
          s.status = 'WON';
          setStatus('WON');
          stopBgm();
          sfx.win();
        }
      }
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (simRef.current.status !== 'PLAYING') return;
      if (e.code === 'Space') {
        e.preventDefault();
        toggleGrapple();
      } else if (e.code === 'KeyJ') {
        e.preventDefault();
        triggerAirStrike();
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
  }, [toggleGrapple, triggerAirStrike]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    let hudAccum = 0;

    const handleFailSafeDrop = (lostHeart: boolean) => {
      const s = simRef.current;
      s.py = 165;
      s.vx = 0;
      s.vy = -215;
      let nearest = 0;
      let bestD = Infinity;
      s.anchors.forEach((a, i) => {
        const d = Math.abs(a.x - s.px);
        if (d < bestD) {
          bestD = d;
          nearest = i;
        }
      });
      s.grappleIdx = nearest;
      s.invuln = 0.95;
      pushRing(s.px, s.py, lostHeart ? '#EF4444' : '#38BDF8', 65);
      s.popups.push({
        x: s.px,
        y: s.py - 22,
        vy: -32,
        text: lostHeart ? '-1 LIFE · BOUNCE UP!' : 'SAFE BOUNCE!',
        color: lostHeart ? '#EF4444' : '#38BDF8',
        life: 0.9,
        maxLife: 0.9,
      });
    };

    const tick = (now: number) => {
      const dt = Math.min(0.035, (now - last) / 1000);
      last = now;
      const s = simRef.current;
      const tier = assistRef.current;
      const isTut = tutorialRef.current;

      if (s.status === 'PLAYING') {
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (s.strikeAnim > 0) s.strikeAnim = Math.max(0, s.strikeAnim - dt);

        let steerX = stickXRef.current;
        if (keysRef.current['KeyA'] || keysRef.current['ArrowLeft']) steerX -= 1;
        if (keysRef.current['KeyD'] || keysRef.current['ArrowRight']) steerX += 1;
        steerX = Math.max(-1, Math.min(1, steerX));
        if (Math.abs(steerX) > 0.15) s.facing = steerX > 0 ? 1 : -1;

        const grav = tier >= 2 || isTut ? 360 : 500;
        s.vy += grav * dt;
        s.vx += steerX * 445 * dt;

        if (s.grappleIdx >= 0) {
          const anc = s.anchors[s.grappleIdx];
          const dx = anc.x - s.px;
          const dy = anc.y - s.py;
          const dist = Math.hypot(dx, dy) || 1;
          const pull = 810;
          s.vx += (dx / dist) * pull * dt;
          s.vy += (dy / dist) * pull * dt;
          s.vx *= 0.985;
          s.vy *= 0.985;
        } else {
          s.vx *= 0.992;
        }

        s.vx = Math.max(-350, Math.min(350, s.vx));
        s.vy = Math.max(-365, Math.min(415, s.vy));
        s.px = Math.max(22, Math.min(W - 22, s.px + s.vx * dt));
        s.py += s.vy * dt;

        if (isTut && s.px > 380) {
          setDrills((d) => (d.swungCross ? d : { ...d, swungCross: true }));
        }

        if (s.py < 20) {
          s.py = 20;
          s.vy = Math.max(0, s.vy);
        }

        if (s.py > H - 22) {
          if (tier >= 5 || isTut) {
            handleFailSafeDrop(false);
          } else {
            s.hp -= 1;
            sfx.hurt();
            if (s.hp <= 0) {
              s.status = 'LOST';
              setStatus('LOST');
              stopBgm();
            } else {
              handleFailSafeDrop(true);
            }
          }
        }

        if (s.arcState === 'IDLE') {
          s.arcCd -= dt;
          if (s.arcCd <= 0) {
            s.arcState = 'WARN';
            s.arcTimer = 1.1;
            s.arcY = 210 + Math.random() * 85;
            s.arcCd = 3.8;
            sfx.warnRed();
          }
        } else if (s.arcState === 'WARN') {
          s.arcTimer -= dt;
          if (s.arcTimer <= 0) {
            s.arcState = 'FIRE';
            s.arcTimer = 0.42;
            sfx.hit();
          }
        } else {
          s.arcTimer -= dt;
          if (Math.abs(s.py - s.arcY) < 16 && s.invuln <= 0) {
            if (!isTut) s.hp -= 1;
            s.invuln = 0.85;
            s.vy = -190;
            sfx.hurt();
            if (s.hp <= 0) {
              s.status = 'LOST';
              setStatus('LOST');
              stopBgm();
            }
          }
          if (s.arcTimer <= 0) s.arcState = 'IDLE';
        }

        const sawSpd = tier >= 4 || isTut ? 1.55 : 2.5;
        for (const saw of s.saws) {
          const sy = saw.cy + Math.sin(now * 0.001 * sawSpd + saw.phase) * saw.amp;
          if (Math.hypot(s.px - saw.cx, s.py - sy) < 24 && s.invuln <= 0) {
            if (!isTut) s.hp -= 1;
            s.invuln = 0.85;
            s.vy = -190;
            sfx.hurt();
            pushSparks(s.px, s.py, '#EF4444', 12);
            if (s.hp <= 0) {
              s.status = 'LOST';
              setStatus('LOST');
              stopBgm();
            }
          }
        }
      }

      // Draw
      drawCyberBackdrop(ctx, W, H, now, '#38BDF8');

      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, W, 24);
      const haz = getHazardStripePattern(ctx);
      if (haz) {
        ctx.fillStyle = haz;
        ctx.fillRect(0, 20, W, 6);
      }

      const abyssGrad = ctx.createLinearGradient(0, H - 36, 0, H);
      abyssGrad.addColorStop(0, 'rgba(239,68,68,0)');
      abyssGrad.addColorStop(1, 'rgba(220,38,38,0.68)');
      ctx.fillStyle = abyssGrad;
      ctx.fillRect(0, H - 36, W, 36);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(0, H - 4, W, 4);

      if (s.arcState !== 'IDLE') {
        if (s.arcState === 'WARN') {
          ctx.save();
          ctx.strokeStyle = 'rgba(239,68,68,0.85)';
          ctx.setLineDash([10, 6]);
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(0, s.arcY);
          ctx.lineTo(W, s.arcY);
          ctx.stroke();
          ctx.restore();
          const prog = 1 - s.arcTimer / 1.1;
          drawTelegraphSpark(ctx, 26, s.arcY, 'red', prog, 28);
          drawTelegraphSpark(ctx, W - 26, s.arcY, 'red', prog, 28);
        } else {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = '#EF4444';
          ctx.fillRect(0, s.arcY - 12, W, 24);
          ctx.fillStyle = '#FECACA';
          ctx.fillRect(0, s.arcY - 4, W, 8);
          ctx.restore();
        }
      }

      let nearestIdx = -1;
      if (s.grappleIdx < 0) {
        let bestD = Infinity;
        const maxR = tier >= 3 || isTut ? 305 : 225;
        s.anchors.forEach((a, i) => {
          const d = Math.hypot(a.x - s.px, a.y - s.py);
          if (d < maxR && d < bestD) {
            bestD = d;
            nearestIdx = i;
          }
        });
      }

      s.anchors.forEach((a, i) => {
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(a.x, 22);
        ctx.lineTo(a.x, a.y);
        ctx.stroke();
        const hooked = s.grappleIdx === i;
        const targetable = nearestIdx === i;
        drawGlowOrb(
          ctx,
          a.x,
          a.y,
          hooked ? 10 : 8,
          hooked ? '#38BDF8' : targetable ? '#4ADE80' : '#475569',
          hooked ? '#7DD3FC' : '#38BDF8',
        );
      });

      if (s.grappleIdx >= 0) {
        const a = s.anchors[s.grappleIdx];
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(s.px, s.py - 16);
        ctx.lineTo(a.x, a.y);
        ctx.stroke();
        ctx.restore();
      }

      // Sequenced Drone Cores #1 -> #6
      s.cores.forEach((c, idx) => {
        if (!c.alive) return;
        const cy = c.baseY + Math.sin(now * 0.002 + c.phase) * c.amp;
        const isTarget = idx === s.destroyed;
        ctx.save();
        ctx.translate(c.x, cy);
        if (isTarget) {
          const pulse = 20 + Math.sin(now * 0.01) * 3;
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, pulse, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeStyle = '#64748B';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(0, 0, 18, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();

        drawGlowOrb(
          ctx,
          c.x,
          cy,
          isTarget ? 12 : 9,
          isTarget ? '#FACC15' : '#475569',
          isTarget ? '#FEF08A' : '#64748B',
        );

        ctx.fillStyle = isTarget ? '#FACC15' : '#CBD5E1';
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`#${idx + 1}`, c.x, cy - 23);
      });

      const sawSpd = tier >= 4 || isTut ? 1.55 : 2.5;
      for (const saw of s.saws) {
        const sy = saw.cy + Math.sin(now * 0.001 * sawSpd + saw.phase) * saw.amp;
        ctx.save();
        ctx.translate(saw.cx, sy);
        ctx.rotate(now * 0.01);
        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          const r = k % 2 === 0 ? 19 : 11;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#FECACA';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(s.px, s.py + 22);
      ctx.scale(0.75, 0.75);
      drawSideHero(ctx, {
        x: 0,
        y: 0,
        facing: s.facing,
        nowMs: now,
        moving: Math.abs(s.vx) > 20,
        guardActive: s.grappleIdx >= 0,
        guardBroken: false,
        counterBuff: s.strikeAnim > 0,
        atkAnim: s.strikeAnim,
        dashTimer: s.grappleIdx >= 0 ? 0.1 : 0,
      });
      ctx.restore();
      if (s.strikeAnim > 0) {
        drawSlashArc(ctx, s.px, s.py, 78, 0, Math.PI * 2, '#FACC15', 7);
      }

      s.rings = updateAndDrawShockwaves(ctx, s.rings, dt);
      s.sparks = updateAndDrawSparks(ctx, s.sparks, dt, 120);
      s.popups = updateAndDrawPopups(ctx, s.popups, dt);

      hudAccum += dt;
      if (hudAccum >= 0.08) {
        hudAccum = 0;
        setHud({ hp: s.hp, maxHp: s.maxHp, destroyed: s.destroyed });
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
    <section aria-labelledby="stage8-title" className="space-y-2.5 sm:space-y-6">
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
          id="stage8-title"
          className="text-lg font-bold tracking-tight text-white sm:text-3xl"
          style={{ textWrap: 'balance' }}
        >
          ด่านที่ {stageNumber} · Tempest Wire
        </h1>
        <p className="text-[11px] leading-snug text-zinc-400 sm:hidden">
          โหนสลิงกลางอากาศ · กด Air Strike ทำลายแกนทองเรียง #1 → #6
        </p>
        <p className="hidden sm:block max-w-2xl text-sm leading-relaxed text-zinc-300">
          โหนสลิงกลางอากาศเหนือเหว แล้วกด <span className="font-semibold text-amber-300">Air Strike (J)</span>{' '}
          ทำลายแกนทองเรียงตามลำดับ <span className="font-semibold text-yellow-300">#1 → #2 → #3 → #4 → #5 → #6</span> (แกนอื่นถูกล็อก 0 DMG!)
        </p>
      </div>

      <div className="space-y-2 sm:space-y-4 rounded-xl border border-zinc-800 bg-[#10141A] p-2.5 sm:p-6">
        <StageTutorialBar
          stageNumber={stageNumber}
          isTutorial={isTutorial}
          onToggleTutorial={handleToggleTutorial}
          tipText="เข้าฝึกโหนสลิงและกด Air Strike เรียงลำดับ #1 → #6"
          drills={[
            { label: 'ยิง/โหนสลิง (Space)', done: drills.grappled },
            { label: 'ฟาดแกนเป้าหมาย (J)', done: drills.airStrike },
            { label: 'เหวี่ยงตัวข้ามกลางสนาม', done: drills.swungCross },
          ]}
        />

        <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-[#070A10]">
          <ArcadeHud
            playerLabel="RUNNER LIFE"
            playerHp={hud.hp}
            playerMaxHp={hud.maxHp}
            playerSubText="ตกเหวเสีย 1 ชีวิตและเด้งกลับ"
            bossLabel="WIRE CORES"
            bossHp={TARGET_CORES - hud.destroyed}
            bossMaxHp={TARGET_CORES}
            bossFillClass="bg-amber-400"
            bossSubText={
              hud.destroyed < TARGET_CORES ? `เป้าหมายต่อไป: #${hud.destroyed + 1}` : 'ครบทั้ง 6 จุด!'
            }
            bossSubRatio={hud.destroyed / TARGET_CORES}
            bossSubFillClass="bg-emerald-400"
            centerBadgeText={
              hud.destroyed < TARGET_CORES ? `ORDER TARGET #${hud.destroyed + 1}/${TARGET_CORES}` : 'ALL CORES CLEAR!'
            }
            centerBadgeTone="amber"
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
              subtitle="TEMPEST WIRE · SEQUENCE #1→#6"
            />
          </div>

          {status !== 'PLAYING' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-[#070A10]/88 p-6 text-center">
              <p className="text-lg font-bold text-white">
                {status === 'WON'
                  ? 'ทำลายแกนเรียง #1–#6 ครบแล้ว!'
                  : status === 'LOST'
                    ? 'พลังชีวิตหมด ลองโหนใหม่อีกครั้ง'
                    : 'โหนสลิงฟาดแกนเรียง #1 → #6'}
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
            mode="horizontal"
            label="เหวี่ยงซ้าย/ขวา"
            accent="emerald"
            onChange={(v) => {
              stickXRef.current = v.x;
            }}
          />

          <ActionCluster
            primary={{
              label: 'Air Strike',
              keyHint: '(J)',
              icon: <Sword className="h-4 w-4 shrink-0" />,
              onPress: triggerAirStrike,
              tone: 'emerald',
            }}
            topRight={{
              label: 'ยิง/สลิง',
              keyHint: '(Space)',
              icon: <Anchor className="h-3.5 w-3.5 shrink-0" />,
              onPress: toggleGrapple,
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
