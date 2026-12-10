import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { BookOpen, Crosshair, Flame, Play, RotateCcw, Zap } from 'lucide-react';
import type { AssistTier, StageNumber } from '../types';
import { startBgm, stopBgm } from '../utils/bgm';
import { decryptTextWithChain } from '../utils/crypto';
import { sfx } from '../utils/sfx';
import {
  afterDrawFrame,
  buildHoverJet,
  createArenaFloorTexture,
  createArmorPlateTextures,
  createBasaltTextures,
  createHexShieldTexture,
  createShockwavePool,
  createSparkPool,
  createStudioScene,
  createTelegraphBeacon,
  disposeSceneObjects,
} from '../utils/threeSetup';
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

const TARGET_PODS = 4;
const POD_MAX_HP = 4;
const CORE_HP = 22;

const ASSIST_TIERS: [
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
] = [
  { level: 1, title: 'ตัวช่วย 1 · เสริมตัวถัง', effectSummary: 'เพิ่มเกราะเครื่องบินจาก 4 เป็น 7 หน่วย', hint: 'กดค้างปุ่มยิงหรือเปิด Auto-Fire ไว้ แล้วเน้นใช้ Joystick หรือลากนิ้วบนจอหลบสิ่งกีดขวาง' },
  { level: 2, title: 'ตัวช่วย 2 · บินช้าลง', effectSummary: 'ลดความเร็วกำแพงเลเซอร์และลูกไฟลง 30%', hint: 'ถ้าเห็นกำแพงเลเซอร์ปิดด้านล่าง ให้บินขึ้นเพดานบน (W / ▲) เพื่อข้าม' },
  { level: 3, title: 'ตัวช่วย 3 · ยิงรัวขึ้น', effectSummary: 'ลดคูลดาวน์ปืนเลเซอร์และขยายระยะชนเป้า', hint: 'เสาพลังงานสีส้มแต่ละจุดต้องยิงซ้ำ 4 นัดให้พังครบ 4 จุดก่อน แกนสีเขียวจึงจะเปิด' },
  { level: 4, title: 'ตัวช่วย 4 · หลบอมตะนาน', effectSummary: 'กด Roll Dash เพื่อผ่านกำแพงเลเซอร์ได้ชั่วคราว', hint: 'ขยับซ้าย-ขวาให้อยู่แนวเดียวกับแกนที่ต้องการยิงแล้วยิงชุดต่อเนื่อง' },
  { level: 5, title: 'ตัวช่วย 5 · ปืนคู่ + ฟื้นเกราะ', effectSummary: 'ยิงเลเซอร์คู่และฟื้นเกราะ 1 หน่วยทุก 7 วินาที', hint: 'ช่วงท้ายขบวนยานจะส่ายซ้าย-ขวาและปล่อยลูกไฟเล็งเป้า ให้ขยับวนเป็นเลขแปด' },
];

export function Stage4Skyway3D({
  stageNumber,
  stageHash,
  rewardCipher,
  priorAnswers,
  isSolved,
  savedAnswer,
  onSolved,
  onGoNext,
}: StageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [assistTier, setAssistTier] = useState<AssistTier>(0);
  const assistRef = useRef<AssistTier>(0);
  assistRef.current = assistTier;

  const [autoFire, setAutoFire] = useState(true);
  const autoFireRef = useRef(true);
  autoFireRef.current = autoFire;

  const [isTutorial, setIsTutorial] = useState(false);
  const tutorialRef = useRef(false);
  tutorialRef.current = isTutorial;
  const [drills, setDrills] = useState({ destroyPod: false, useRoll: false, dodgeGate: false });

  const [status, setStatus] = useState<'READY' | 'PLAYING' | 'LOST' | 'WON'>(isSolved ? 'WON' : 'READY');
  const [hud, setHud] = useState({ hp: 4, maxHp: 4, podsLeft: TARGET_PODS, coreHp: CORE_HP });

  const keysRef = useRef<Record<string, boolean>>({});
  const steerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const fireHeldRef = useRef(false);
  const dragPtrRef = useRef<{ id: number; x: number; y: number } | null>(null);

  const simRef = useRef({
    status: isSolved ? ('WON' as const) : ('READY' as 'READY' | 'PLAYING' | 'LOST' | 'WON'),
    jx: 0,
    jy: 1.5,
    convoyX: 0,
    shake: 0,
    hp: 4,
    maxHp: 4,
    invuln: 0,
    rollTimer: 0,
    rollCd: 0,
    fireCd: 0,
    regenTimer: 0,
    pods: [POD_MAX_HP, POD_MAX_HP, POD_MAX_HP, POD_MAX_HP],
    coreHp: CORE_HP,
    shots: [] as Array<{ x: number; y: number; z: number }>,
    hazards: [] as Array<{ x: number; y: number; z: number; vx: number; vy: number; w: number; h: number; kind: 'GATE' | 'MINE' | 'ORB' }>,
    spawnTimer: 1.0,
    orbTimer: 2.0,
    orbWarn: 0,
    pendingSparks: [] as Array<{ x: number; y: number; z: number; color: number; count: number }>,
    pendingShockwaves: [] as Array<{ x: number; y: number; z: number; color: number; maxScale?: number }>,
  });

  const revealedCode = decryptTextWithChain(rewardCipher, priorAnswers);

  const startGame = useCallback((tutMode = tutorialRef.current) => {
    setIsTutorial(tutMode);
    tutorialRef.current = tutMode;
    if (tutMode) {
      setDrills({ destroyPod: false, useRoll: false, dodgeGate: false });
    }
    const maxHp = assistRef.current >= 1 ? 7 : 4;
    const s = simRef.current;
    s.status = 'PLAYING';
    s.jx = 0;
    s.jy = 1.5;
    s.convoyX = 0;
    s.shake = 0;
    s.hp = maxHp;
    s.maxHp = maxHp;
    s.invuln = 0;
    s.rollTimer = 0;
    s.rollCd = 0;
    s.fireCd = 0;
    s.regenTimer = 0;
    s.pods = [POD_MAX_HP, POD_MAX_HP, POD_MAX_HP, POD_MAX_HP];
    s.coreHp = CORE_HP;
    s.shots = [];
    s.hazards = [];
    s.spawnTimer = tutMode ? 1.2 : 0.9;
    s.orbTimer = 1.8;
    s.orbWarn = 0;
    s.pendingSparks = [];
    s.pendingShockwaves = [];
    setStatus('PLAYING');
    setHud({ hp: maxHp, maxHp, podsLeft: TARGET_PODS, coreHp: CORE_HP });
    startBgm(4);
  }, []);

  const handleToggleTutorial = useCallback(() => {
    const nextTut = !tutorialRef.current;
    startGame(nextTut);
  }, [startGame]);

  const triggerFire = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.fireCd > 0) return;
    s.fireCd = assistRef.current >= 3 ? 0.13 : 0.2;
    if (assistRef.current >= 5) {
      s.shots.push({ x: s.jx - 0.55, y: s.jy, z: 2.2 }, { x: s.jx + 0.55, y: s.jy, z: 2.2 });
    } else {
      s.shots.push({ x: s.jx, y: s.jy, z: 2.2 });
    }
    sfx.shoot();
  }, []);

  const triggerRoll = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.rollCd > 0) return;
    s.rollTimer = 0.42;
    s.rollCd = 0.95;
    s.invuln = Math.max(s.invuln, assistRef.current >= 4 ? 0.68 : 0.45);
    s.pendingShockwaves.push({ x: s.jx, y: 0.2, z: 3.0, color: 0x38bdf8, maxScale: 2.2 });
    if (tutorialRef.current) {
      setDrills((d) => (d.useRoll ? d : { ...d, useRoll: true }));
    }
    sfx.dash();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (simRef.current.status !== 'PLAYING') return;
      if (e.code === 'Space' || e.code === 'KeyJ') {
        e.preventDefault();
        fireHeldRef.current = true;
        triggerFire();
      } else if (e.code === 'ShiftLeft' || e.code === 'KeyK') {
        e.preventDefault();
        triggerRoll();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
      if (e.code === 'Space' || e.code === 'KeyJ') {
        fireHeldRef.current = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [triggerFire, triggerRoll]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { scene, renderer, isSoftwareGl, pmremEnvTex, renderFrame, resizeViewport, disposeComposer } =
      createStudioScene(container, 0x050914, 20, 68, 0.48);
    const camera = new THREE.PerspectiveCamera(
      60,
      (container.clientWidth || 640) / (container.clientHeight || 400),
      0.1,
      120,
    );
    camera.position.set(0, 4.3, 8.2);
    camera.lookAt(0, 1.8, -10);

    const trackTex = createArenaFloorTexture(renderer, '#38bdf8');
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 120),
      new THREE.MeshStandardMaterial({ map: trackTex, roughness: 0.7, metalness: 0.28 }),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -44);
    scene.add(road);

    // Canyon Speed Pillars & Basalt Cliffs along sides (-Z -> +Z parallax)
    const basaltTex = createBasaltTextures(renderer, '#0f172a');
    const canyonMat = new THREE.MeshStandardMaterial({
      map: basaltTex.map,
      bumpMap: basaltTex.bumpMap,
      bumpScale: 0.08,
      roughness: 0.88,
      metalness: 0.16,
    });
    const archPillarGeo = new THREE.BoxGeometry(0.95, 9, 1.15);
    const archPillarMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.78, roughness: 0.3 });
    const archStripGeo = new THREE.BoxGeometry(0.18, 7.2, 0.25);
    const archStripMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x38bdf8, emissiveIntensity: 1.4 });
    const cliffGeo = new THREE.DodecahedronGeometry(3.2, 0);

    const sidePairs = Array.from({ length: 10 }, (_, idx) => {
      const grp = new THREE.Group();
      const z = 4 - idx * 8.5;
      const pL = new THREE.Mesh(archPillarGeo, archPillarMat);
      pL.position.set(-7.6, 4.5, 0);
      const pR = pL.clone();
      pR.position.x = 7.6;
      const sL = new THREE.Mesh(archStripGeo, archStripMat);
      sL.position.set(-7.05, 4.2, 0);
      const sR = sL.clone();
      sR.position.x = 7.05;
      const cliffL = new THREE.Mesh(cliffGeo, canyonMat);
      cliffL.position.set(-11.2, 2.2 + (idx % 2) * 1.1, 0);
      cliffL.scale.set(1.1, 2.1, 1.4);
      cliffL.rotation.set(0.3 * idx, 0.5 * idx, 0);
      const cliffR = cliffL.clone();
      cliffR.position.x = 11.2;
      cliffR.rotation.y = -0.5 * idx;
      grp.add(pL, pR, sL, sR, cliffL, cliffR);
      grp.position.z = z;
      scene.add(grp);
      return grp;
    });

    const sparks = createSparkPool(scene, 56);
    const shockwaves = createShockwavePool(scene, 10);
    const convoyBeacon = createTelegraphBeacon(scene);
    const jet = buildHoverJet();
    scene.add(jet);

    // Textured Armored Sky-Convoy Target ahead at z = -22
    const convoyTex = createArmorPlateTextures(renderer, '#1e293b', '#38bdf8', 4);
    const shieldHexTex = createHexShieldTexture(renderer, '#38bdf8');

    const convoy = new THREE.Group();
    convoy.position.set(0, 1.4, -22);
    const trainMat = new THREE.MeshStandardMaterial({
      map: convoyTex.map,
      bumpMap: convoyTex.bumpMap,
      bumpScale: 0.04,
      roughnessMap: convoyTex.roughnessMap,
      metalness: 0.78,
      roughness: 0.36,
    });
    const wingPlateMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.82, roughness: 0.28 });
    const coreMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 1.3 });
    const boosterGlowMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.4 });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.35, 3.5), trainMat);
    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(4.9, 1.15, 2.5), trainMat);
    upperDeck.position.y = 1.65;
    const wingOuterL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.35, 2.1), wingPlateMat);
    wingOuterL.position.set(-5.6, 0.25, 0);
    wingOuterL.rotation.z = 0.24;
    const wingOuterR = wingOuterL.clone();
    wingOuterR.position.x = 5.6;
    wingOuterR.rotation.z = -0.24;
    const thrusterL = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.8, 10), boosterGlowMat);
    thrusterL.rotation.x = Math.PI / 2;
    thrusterL.position.set(-3.1, -0.8, 1.8);
    const thrusterR = thrusterL.clone();
    thrusterR.position.x = 3.1;
    const radarDish = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 6, 18), boosterGlowMat);
    radarDish.position.set(0, 2.65, 0);
    convoy.add(hull, upperDeck, wingOuterL, wingOuterR, thrusterL, thrusterR, radarDish);

    const podPositions: Array<[number, number]> = [
      [-4.4, 1.5],
      [-2.0, 3.2],
      [2.0, 3.2],
      [4.4, 1.5],
    ];
    const podMeshes = podPositions.map(([px, py]) => {
      const mat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.05 });
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), mat);
      m.position.set(px, py - 1.4, 1.3);
      convoy.add(m);
      return m;
    });

    const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.95, 18, 18), coreMat);
    coreMesh.position.set(0, 0.85, 1.75);
    const coreShieldRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.08, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 1.1 }),
    );
    coreShieldRing.position.set(0, 0.85, 1.75);
    const coreDome = new THREE.Mesh(
      new THREE.SphereGeometry(1.35, 18, 14),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.65,
        map: shieldHexTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    coreDome.position.set(0, 0.85, 1.75);
    convoy.add(coreMesh, coreShieldRing, coreDome);
    scene.add(convoy);

    const shotGeo = new THREE.BoxGeometry(0.2, 0.2, 1.25);
    const shotMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const shotMeshes = Array.from({ length: 24 }, () => {
      const m = new THREE.Mesh(shotGeo, shotMat);
      m.visible = false;
      scene.add(m);
      return m;
    });

    const hazGeo = new THREE.BoxGeometry(1, 1, 0.72);
    const gateMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.05 });
    const mineMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 1.0 });
    const orbMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x9333ea, emissiveIntensity: 1.3 });
    const hazMeshes = Array.from({ length: 22 }, () => {
      const m = new THREE.Mesh(hazGeo, gateMat);
      m.visible = false;
      scene.add(m);
      return m;
    });

    if (!isSoftwareGl) renderer.compile(scene, camera);

    const onResize = () => {
      resizeViewport(camera, container.clientWidth || 640, container.clientHeight || 400);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let last = performance.now();
    let hudAccum = 0;

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const s = simRef.current;
      const tier = assistRef.current;
      const isTut = tutorialRef.current;

      trackTex.offset.y -= 2.9 * dt;
      shieldHexTex.offset.x += 0.2 * dt;
      radarDish.rotation.y += 1.8 * dt;
      sparks.update(dt);
      shockwaves.update(dt);
      for (const pair of sidePairs) {
        pair.position.z += 22 * dt;
        if (pair.position.z > 8) pair.position.z -= 85;
      }
      while (s.pendingSparks.length > 0) {
        const sp = s.pendingSparks.pop()!;
        sparks.burst(sp.x, sp.y, sp.z, sp.color, sp.count);
      }
      while (s.pendingShockwaves.length > 0) {
        const sw = s.pendingShockwaves.pop()!;
        shockwaves.spawn(sw.x, sw.y, sw.z, sw.color, sw.maxScale);
      }

      if (s.shake > 0) s.shake = Math.max(0, s.shake - dt);

      if (s.status === 'PLAYING') {
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (s.rollTimer > 0) s.rollTimer = Math.max(0, s.rollTimer - dt);
        if (s.rollCd > 0) s.rollCd = Math.max(0, s.rollCd - dt);
        if (s.fireCd > 0) s.fireCd = Math.max(0, s.fireCd - dt);

        if ((autoFireRef.current || fireHeldRef.current) && s.fireCd <= 0) {
          triggerFire();
        }

        if (tier >= 5 || isTut) {
          s.regenTimer += dt;
          if (s.regenTimer >= (isTut ? 3.5 : 7) && s.hp < s.maxHp) {
            s.regenTimer = 0;
            s.hp += 1;
          }
        }

        let sx = steerRef.current.x;
        let sy = steerRef.current.y;
        if (keysRef.current['KeyA'] || keysRef.current['ArrowLeft']) sx -= 1;
        if (keysRef.current['KeyD'] || keysRef.current['ArrowRight']) sx += 1;
        if (keysRef.current['KeyW'] || keysRef.current['ArrowUp']) sy += 1;
        if (keysRef.current['KeyS'] || keysRef.current['ArrowDown']) sy -= 1;

        s.jx = THREE.MathUtils.clamp(s.jx + sx * 8.4 * dt, -5.0, 5.0);
        s.jy = THREE.MathUtils.clamp(s.jy + sy * 5.6 * dt, 0.7, 3.8);

        const podsRemaining = s.pods.filter((p) => p > 0).length;
        // Convoy weaves dynamically when shields weaken
        s.convoyX = podsRemaining <= 2 ? Math.sin(now * 0.0011) * 1.45 : Math.sin(now * 0.0005) * 0.55;

        // Spawn gate & sweep hazards
        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          s.spawnTimer = tier >= 2 || isTut ? 1.15 : podsRemaining <= 1 ? 0.68 : 0.84;
          const r = Math.random();
          if (r < 0.45) {
            const high = Math.random() < 0.5;
            const mvx = Math.random() < 0.5 ? (Math.random() < 0.5 ? 2.4 : -2.4) : 0;
            s.hazards.push({ x: (Math.random() - 0.5) * 3.8, y: high ? 3.2 : 1.05, z: -20, vx: mvx, vy: 0, w: 6.4, h: 1.0, kind: 'GATE' });
            sfx.warnRed();
          } else {
            s.hazards.push({ x: s.jx * 0.65 + (Math.random() - 0.5) * 2.8, y: 1.0 + Math.random() * 2.5, z: -20, vx: 0, vy: 0, w: 1.35, h: 1.25, kind: 'MINE' });
          }
        }

        // Aimed plasma orbs from convoy with pre-launch cyan spark
        if (s.orbWarn > 0) {
          s.orbWarn -= dt;
          if (s.orbWarn <= 0) {
            s.orbTimer = tier >= 2 || isTut ? 1.85 : podsRemaining === 0 ? 1.0 : 1.35;
            const dz = 22;
            const tTravel = dz / (tier >= 2 || isTut ? 15 : 19);
            s.hazards.push({
              x: s.convoyX,
              y: 2.2,
              z: -20,
              vx: (s.jx - s.convoyX) / tTravel,
              vy: (s.jy - 2.2) / tTravel,
              w: 0.9,
              h: 0.9,
              kind: 'ORB',
            });
          }
        } else {
          s.orbTimer -= dt;
          if (s.orbTimer <= 0) {
            s.orbWarn = 0.5;
            sfx.warnShot();
          }
        }

        const hazSpd = tier >= 2 || isTut ? 13.8 : 19.2;
        for (let i = s.hazards.length - 1; i >= 0; i--) {
          const h = s.hazards[i];
          h.z += hazSpd * dt;
          h.x += h.vx * dt;
          h.y += h.vy * dt;
          if (h.kind === 'GATE' && Math.abs(h.x) > 4.2) h.vx *= -1;
          if (Math.abs(h.z - 3.0) < 0.78 && Math.abs(h.x - s.jx) < h.w * 0.5 + 0.45 && Math.abs(h.y - s.jy) < h.h * 0.5 + 0.34) {
            if (s.invuln <= 0) {
              s.hp = Math.max(0, s.hp - 1);
              s.invuln = 0.72;
              s.shake = Math.max(s.shake, 0.35);
              sparks.burst(s.jx, s.jy, 3.0, 0xef4444, 14);
              sfx.hurt();
              s.hazards.splice(i, 1);
              continue;
            }
          }
          if (h.z > 7.5) {
            if (isTut && h.kind === 'GATE') {
              setDrills((d) => (d.dodgeGate ? d : { ...d, dodgeGate: true }));
            }
            s.hazards.splice(i, 1);
          }
        }

        const hitRadius = tier >= 3 || isTut ? 1.38 : 1.02;
        for (let i = s.shots.length - 1; i >= 0; i--) {
          const sh = s.shots[i];
          sh.z -= 40 * dt;
          let removed = false;
          for (let p = 0; p < 4; p++) {
            if (s.pods[p] > 0) {
              const px = podPositions[p][0] + s.convoyX;
              const py = podPositions[p][1];
              if (sh.z <= -19.8 && Math.abs(sh.x - px) < hitRadius && Math.abs(sh.y - py) < hitRadius) {
                s.pods[p] -= 1;
                s.pendingSparks.push({ x: px, y: py, z: -20.5, color: 0xf97316, count: s.pods[p] === 0 ? 16 : 6 });
                if (s.pods[p] === 0) {
                  sfx.breakStun();
                  shockwaves.spawn(px, 0.15, -20.5, 0xf97316, 4.2);
                  if (isTut) {
                    setDrills((d) => (d.destroyPod ? d : { ...d, destroyPod: true }));
                  }
                } else {
                  sfx.hit();
                }
                s.shots.splice(i, 1);
                removed = true;
                break;
              }
            }
          }
          if (removed) continue;

          if (podsRemaining === 0 && sh.z <= -19.4 && Math.hypot(sh.x - s.convoyX, sh.y - 2.25) < 1.38) {
            s.coreHp = Math.max(0, s.coreHp - 1);
            s.pendingSparks.push({ x: s.convoyX, y: 2.25, z: -20.2, color: 0x34d399, count: 10 });
            sfx.hit();
            s.shots.splice(i, 1);
            if (s.coreHp <= 0) {
              if (isTut) {
                s.pods = [POD_MAX_HP, POD_MAX_HP, POD_MAX_HP, POD_MAX_HP];
                s.coreHp = CORE_HP;
                shockwaves.spawn(s.convoyX, 0.2, -20.2, 0x38bdf8, 6.2);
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
          if (sh.z < -26) s.shots.splice(i, 1);
        }

        if (s.hp <= 0) {
          if (isTut) {
            s.hp = s.maxHp;
            s.invuln = 1.1;
          } else {
            s.status = 'LOST';
            setStatus('LOST');
            stopBgm();
          }
        }
      }

      // Sync meshes
      jet.position.set(s.jx, s.jy, 3.0);
      jet.rotation.z = s.rollTimer > 0 ? s.rollTimer * 18 : -steerRef.current.x * 0.35;
      convoy.position.x = s.convoyX;
      if (s.orbWarn > 0) {
        convoyBeacon.show(s.convoyX, 2.55, -19.4, 0x38bdf8, 1 - s.orbWarn / 0.5);
      } else {
        convoyBeacon.hide();
      }

      const podsLeft = s.pods.filter((p) => p > 0).length;
      podMeshes.forEach((m, idx) => {
        const php = s.pods[idx];
        m.visible = php > 0;
        if (php > 0) {
          const sc = 0.68 + (php / POD_MAX_HP) * 0.42;
          m.scale.set(sc, sc, sc);
          m.rotation.y += 2.6 * dt;
        }
      });
      coreShieldRing.visible = podsLeft > 0;
      coreDome.visible = podsLeft > 0;
      coreShieldRing.rotation.z += 1.6 * dt;
      coreMat.emissiveIntensity = podsLeft === 0 ? 1.85 : 0.25;
      coreMat.color.setHex(podsLeft === 0 ? 0x22c55e : 0x475569);

      shotMeshes.forEach((m, idx) => {
        const sh = s.shots[idx];
        if (sh) {
          m.visible = true;
          m.position.set(sh.x, sh.y, sh.z);
        } else {
          m.visible = false;
        }
      });

      hazMeshes.forEach((m, idx) => {
        const h = s.hazards[idx];
        if (h) {
          m.visible = true;
          m.position.set(h.x, h.y, h.z);
          m.scale.set(h.w, h.h, 1);
          m.material = h.kind === 'GATE' ? gateMat : h.kind === 'ORB' ? orbMat : mineMat;
        } else {
          m.visible = false;
        }
      });

      const sxOff = s.shake > 0 ? (Math.random() - 0.5) * 0.35 : 0;
      const syOff = s.shake > 0 ? (Math.random() - 0.5) * 0.25 : 0;
      camera.position.set(s.jx * 0.35 + sxOff, 4.3 + syOff, 8.2);
      camera.lookAt(s.jx * 0.2, 1.8, -10);

      renderFrame(camera);

      hudAccum += dt;
      if (hudAccum >= 0.08) {
        hudAccum = 0;
        setHud({ hp: s.hp, maxHp: s.maxHp, podsLeft, coreHp: s.coreHp });
      }

      if (isSoftwareGl) {
        afterDrawFrame(renderer, tick, (id) => {
          frameId = id;
        });
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDrawFrame(renderer, tick, (id) => {
        frameId = id;
      });
    } else {
      frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      stopBgm();
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      trackTex.dispose();
      pmremEnvTex.dispose();
      disposeComposer();
      disposeSceneObjects(scene);
      renderer.dispose();
    };
  }, [triggerFire]);

  return (
    <section aria-labelledby="stage4-title" className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ 4 จาก 10</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-emerald-400">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1 id="stage4-title" className="text-2xl font-bold tracking-tight text-white sm:text-3xl" style={{ textWrap: 'balance' }}>
          ด่านที่ 4 · Skyway Interceptor
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300">
          ลากนิ้วบนจอหรือใช้ Joystick บินหลบสิ่งกีดขวาง ยิงทำลาย <span className="font-semibold text-orange-300">เสาพลังงานสีส้มทั้ง 4 จุด</span> (จุดละ 4 นัด) แล้วปิดด้วยแกนกลางสีเขียว
        </p>
      </div>

      <div className="space-y-4 rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6">
        <StageTutorialBar
          stageNumber={4}
          isTutorial={isTutorial}
          onToggleTutorial={handleToggleTutorial}
          tipText="เข้าโหมด Tutorial เพื่อฝึกบินขึ้นลงหลบแนวเลเซอร์และยิงเสาสีส้ม"
          drills={[
            { label: 'ยิงเสาพลังงานส้มพัง 1 จุด', done: drills.destroyPod },
            { label: 'กด Roll (Shift) หลบภัย', done: drills.useRoll },
            { label: 'ขยับหลบแนวเลเซอร์พ้น', done: drills.dodgeGate },
          ]}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] px-4 py-2.5 font-mono text-xs">
          <span className="tabular-nums text-emerald-300">ARMOR: {hud.hp}/{hud.maxHp}</span>
          <span className="tabular-nums text-orange-300">PODS เหลือ: {hud.podsLeft}/{TARGET_PODS}</span>
          <span className="tabular-nums text-sky-300">CORE HP: {hud.coreHp}/{CORE_HP}</span>
        </div>

        <div
          className="relative h-[330px] sm:h-[420px] w-full overflow-hidden rounded-xl border border-zinc-800 bg-[#060B14] touch-none select-none"
          onPointerDown={(e) => {
            if (status !== 'PLAYING') return;
            dragPtrRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
          }}
          onPointerMove={(e) => {
            if (dragPtrRef.current?.id !== e.pointerId) return;
            const dx = e.clientX - dragPtrRef.current.x;
            const dy = e.clientY - dragPtrRef.current.y;
            dragPtrRef.current.x = e.clientX;
            dragPtrRef.current.y = e.clientY;
            simRef.current.jx = THREE.MathUtils.clamp(simRef.current.jx + dx * 0.032, -5.0, 5.0);
            simRef.current.jy = THREE.MathUtils.clamp(simRef.current.jy - dy * 0.024, 0.7, 3.8);
          }}
          onPointerUp={(e) => {
            if (dragPtrRef.current?.id === e.pointerId) dragPtrRef.current = null;
          }}
          onPointerCancel={(e) => {
            if (dragPtrRef.current?.id === e.pointerId) dragPtrRef.current = null;
          }}
        >
          <div ref={mountRef} className="h-full w-full pointer-events-none" />
          <div className="pointer-events-none absolute right-2.5 top-2.5 rounded bg-black/60 px-2 py-1 text-[10px] font-mono text-zinc-300">
            ลากนิ้วบนจอเพื่อบังคับยานได้โดยตรง
          </div>
          {status !== 'PLAYING' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#060B14]/90 p-6 text-center">
              <p className="text-lg font-bold text-white">
                {status === 'WON' ? 'ทำลายขบวน Sky-Convoy สำเร็จ!' : status === 'LOST' ? 'ยานเสียหายหนัก ลองบินใหม่' : 'สกัดกั้นขบวน Skyway 3D'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => startGame(false)}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                >
                  {status === 'READY' ? <Play className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
                  <span>{status === 'READY' ? 'เริ่มด่าน 4' : 'เล่นอีกครั้ง'}</span>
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

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800/80 bg-[#0B0F15] p-3.5 sm:px-6">
          <AnalogJoystick
            mode="2d"
            label="บังคับยาน (WASD)"
            accent="sky"
            onChange={(v) => {
              steerRef.current = { x: v.x, y: -v.y };
            }}
          />

          <div className="flex flex-1 min-w-[200px] flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setAutoFire((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono cursor-pointer ${
                  autoFire
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                }`}
              >
                <Flame className="h-3.5 w-3.5" />
                <span>Auto-Fire: {autoFire ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <TouchActionButton
                onPress={triggerRoll}
                className="inline-flex min-h-[56px] items-center justify-center gap-1.5 rounded-xl border border-sky-500/50 bg-sky-500/15 text-sm font-semibold text-sky-300 active:bg-sky-500/30 cursor-pointer"
              >
                <Zap className="h-4 w-4" />
                <span>Roll (Shift)</span>
              </TouchActionButton>
              <TouchActionButton
                onPress={triggerFire}
                onHoldChange={(h) => { fireHeldRef.current = h; }}
                className="inline-flex min-h-[56px] items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-sm font-bold text-zinc-950 active:bg-emerald-400 cursor-pointer"
              >
                <Crosshair className="h-4 w-4" />
                <span>ยิงค้าง (Space)</span>
              </TouchActionButton>
            </div>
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
          nextLabel="ไปด่านที่ 5"
          onSolved={onSolved}
          onGoNext={onGoNext}
        />
      </div>
    </section>
  );
}
