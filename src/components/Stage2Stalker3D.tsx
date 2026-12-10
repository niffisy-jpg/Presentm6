import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { BookOpen, Camera, Play, RotateCcw, Sword, Zap } from 'lucide-react';
import type { AssistTier, StageNumber } from '../types';
import { startBgm, stopBgm } from '../utils/bgm';
import { decryptTextWithChain } from '../utils/crypto';
import { sfx } from '../utils/sfx';
import {
  addArenaScenery,
  afterDrawFrame,
  buildStrikerUnit,
  createArenaFloorTexture,
  createArmorPlateTextures,
  createHexShieldTexture,
  createShockwavePool,
  createSparkPool,
  createStudioScene,
  createTelegraphBeacon,
  disposeSceneObjects,
} from '../utils/threeSetup';
import { ArcadeHud, EncounterWarningOverlay } from './ArcadeHud';
import { DifficultyReducer, type DifficultyTierSpec } from './DifficultyReducer';
import { ActionCluster, AnalogJoystick, TelegraphLegend, TouchActionButton } from './MobileTouchPad';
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

const BOSS_HP_MAX = 150;
const ARENA_R = 11.4;

const ASSIST_TIERS: [
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
] = [
  { level: 1, title: 'ตัวช่วย 1 · เฉลยจุดอ่อน + เพิ่มเกราะ', effectSummary: 'เพิ่มพลังชีวิตเป็น 145', hint: 'ด้านหน้าของ Stalker อมตะ 0 DMG และหันตามไวมาก! ให้ล่อให้บอสเริ่มง้างปืนใหญ่ 1.8 วิ (ช่วงนี้บอสจะล็อกมุมหันไม่ได้!) แล้ว Dash อ้อมหลังแทงแกนเขียวเข้าทีละ 50 DMG (3 ทีระเบิด!)' },
  { level: 2, title: 'ตัวช่วย 2 · บอสหันช้าลง', effectSummary: 'ลดความเร็วการหมุนตัวตามของบอสลง 35%', hint: 'กด Dash พุ่งผ่านตัวบอสไปด้านหลังทันทีที่เห็นบอสชะงักตั้งท่าชาร์จ 1.8 วิ' },
  { level: 3, title: 'ตัวช่วย 3 · มุมด้านหลังกว้างขึ้น', effectSummary: 'ขยายมุมจุดอ่อนด้านหลังให้โจมตีติดง่ายขึ้น', hint: 'เมื่อเห็นวงเตือนสีส้มบนพื้น ให้รีบ Dash ออกห่างก่อนคลื่นสีแดงระเบิด' },
  { level: 4, title: 'ตัวช่วย 4 · กระสุนช้าลง', effectSummary: 'ลดความเร็วกระสุนและป้อมข้างลง 30%', hint: 'ลากนิ้วบนจอเพื่อหมุนมุมกล้อง หรือเปิด Auto-Cam ให้กล้องตามหลังให้อัตโนมัติ' },
  { level: 5, title: 'ตัวช่วย 5 · ทะลุโล่ด้านหน้า 35%', effectSummary: 'โจมตีทะลุโล่ด้านหน้าได้ 35% (18 DMG)', hint: 'ช่วงบอสเลือดต่ำกว่าครึ่งจะมีป้อมบินข้างตัว 2 ป้อม ให้วนสลับซ้าย-ขวาตลอดเวลา' },
];

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();

export function Stage2Stalker3D({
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
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [assistTier, setAssistTier] = useState<AssistTier>(0);
  const assistRef = useRef<AssistTier>(0);
  assistRef.current = assistTier;

  const [autoCam, setAutoCam] = useState(true);
  const autoCamRef = useRef(true);
  autoCamRef.current = autoCam;

  const [isTutorial, setIsTutorial] = useState(false);
  const tutorialRef = useRef(false);
  tutorialRef.current = isTutorial;
  const [drills, setDrills] = useState({ dashFlank: false, hitCore: false, dodgeWave: false });

  const [status, setStatus] = useState<'READY' | 'PLAYING' | 'LOST' | 'WON'>(isSolved ? 'WON' : 'READY');
  const [hud, setHud] = useState({ hp: 100, maxHp: 100, bossHp: BOSS_HP_MAX, yawLocked: false, tip: 'ล่อง้างยิง 1.8 วิ แล้ว Dash อ้อมหลัง' });

  const keysRef = useRef<Record<string, boolean>>({});
  const joyRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragPtrRef = useRef<{ id: number; lastX: number } | null>(null);

  const simRef = useRef({
    status: isSolved ? ('WON' as const) : ('READY' as 'READY' | 'PLAYING' | 'LOST' | 'WON'),
    px: 0,
    pz: 7.5,
    pYaw: Math.PI,
    camAngle: 0,
    shake: 0,
    hp: 100,
    maxHp: 100,
    invuln: 0,
    dashCd: 0,
    dashTimer: 0,
    dashDirX: 0,
    dashDirZ: 0,
    atkCd: 0,
    atkFlash: 0,

    bx: 0,
    bz: -2,
    bYaw: 0,
    bossHp: BOSS_HP_MAX,
    shootCd: 1.5,
    shootWarn: 0,
    turretOrbit: 0,
    turretCd: 2.2,
    ringCd: 3.8,
    ringWarn: 0,
    ringR: 0,
    ringActive: false,
    ringHit: false,
    bolts: [] as Array<{ x: number; z: number; vx: number; vz: number; life: number; color: number }>,
    pendingSparks: [] as Array<{ x: number; y: number; z: number; color: number; count: number }>,
    pendingShockwaves: [] as Array<{ x: number; y: number; z: number; color: number; maxScale?: number }>,
    tip: 'อ้อมไปด้านหลังเพื่อโจมตีแกนสีเขียว',
  });

  const revealedCode = decryptTextWithChain(rewardCipher, priorAnswers);

  const startGame = useCallback((tutMode = tutorialRef.current) => {
    setIsTutorial(tutMode);
    tutorialRef.current = tutMode;
    if (tutMode) {
      setDrills({ dashFlank: false, hitCore: false, dodgeWave: false });
    }
    const maxHp = assistRef.current >= 1 ? 145 : 100;
    const s = simRef.current;
    s.status = 'PLAYING';
    s.px = 0;
    s.pz = 7.5;
    s.pYaw = Math.PI;
    s.camAngle = 0;
    s.shake = 0;
    s.hp = maxHp;
    s.maxHp = maxHp;
    s.invuln = 0;
    s.dashCd = 0;
    s.dashTimer = 0;
    s.atkCd = 0;
    s.atkFlash = 0;
    s.bx = 0;
    s.bz = -2;
    s.bYaw = 0;
    s.bossHp = BOSS_HP_MAX;
    s.shootCd = tutMode ? 1.8 : 1.4;
    s.shootWarn = 0;
    s.turretOrbit = 0;
    s.turretCd = 2.0;
    s.ringCd = 3.6;
    s.ringWarn = 0;
    s.ringR = 0;
    s.ringActive = false;
    s.ringHit = false;
    s.bolts = [];
    s.pendingSparks = [];
    s.pendingShockwaves = [];
    s.tip = tutMode ? 'โหมดฝึก: ล่อให้ชาร์จยิง 1.8 วิ -> Dash อ้อมหลังตี 50 DMG!' : 'ล่อให้ชาร์จยิง 1.8 วิ (มุมล็อก!) แล้ว Dash อ้อมหลัง!';
    setStatus('PLAYING');
    setHud({ hp: maxHp, maxHp, bossHp: BOSS_HP_MAX, yawLocked: false, tip: s.tip });
    startBgm(stageNumber);
  }, [stageNumber]);

  const handleToggleTutorial = useCallback(() => {
    const nextTut = !tutorialRef.current;
    startGame(nextTut);
  }, [startGame]);

  const triggerDash = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.dashCd > 0) return;
    let ix = joyRef.current.x;
    let iz = joyRef.current.y;
    if (keysRef.current['KeyA'] || keysRef.current['ArrowLeft']) ix -= 1;
    if (keysRef.current['KeyD'] || keysRef.current['ArrowRight']) ix += 1;
    if (keysRef.current['KeyW'] || keysRef.current['ArrowUp']) iz -= 1;
    if (keysRef.current['KeyS'] || keysRef.current['ArrowDown']) iz += 1;
    if (Math.hypot(ix, iz) < 0.1) {
      ix = Math.sin(s.pYaw);
      iz = Math.cos(s.pYaw);
    } else {
      const cos = Math.cos(s.camAngle);
      const sin = Math.sin(s.camAngle);
      const rx = ix * cos + iz * sin;
      const rz = -ix * sin + iz * cos;
      ix = rx;
      iz = rz;
    }
    const len = Math.hypot(ix, iz) || 1;
    s.dashDirX = ix / len;
    s.dashDirZ = iz / len;
    s.dashTimer = 0.21;
    s.dashCd = 0.52;
    s.invuln = Math.max(s.invuln, 0.3);
    s.pendingShockwaves.push({ x: s.px, y: 0.08, z: s.pz, color: 0x38bdf8, maxScale: 2.2 });
    if (tutorialRef.current) {
      setDrills((d) => (d.dashFlank ? d : { ...d, dashFlank: true }));
    }
    sfx.dash();
  }, []);

  const triggerStrike = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.atkCd > 0) return;
    const tier = assistRef.current;
    s.atkCd = 0.28;
    s.atkFlash = 0.2;
    sfx.slash();

    const dx = s.px - s.bx;
    const dz = s.pz - s.bz;
    const dist = Math.hypot(dx, dz);
    if (dist <= 3.35) {
      const fwdX = Math.sin(s.bYaw);
      const fwdZ = Math.cos(s.bYaw);
      const dot = (dx / (dist || 1)) * fwdX + (dz / (dist || 1)) * fwdZ;
      const rearThreshold = tier >= 3 || tutorialRef.current ? 0.15 : -0.24;

      if (dot < rearThreshold) {
        const dmg = 50;
        s.bossHp = Math.max(0, s.bossHp - dmg);
        s.shake = Math.max(s.shake, 0.28);
        s.pendingSparks.push({ x: s.bx - fwdX * 1.1, y: 1.15, z: s.bz - fwdZ * 1.1, color: 0x34d399, count: 18 });
        s.pendingShockwaves.push({ x: s.bx - fwdX * 1.1, y: 0.1, z: s.bz - fwdZ * 1.1, color: 0x34d399, maxScale: 3.8 });
        s.tip = `แทงแกนเขียวสำเร็จ! (-${dmg} DMG)`;
        if (tutorialRef.current) {
          setDrills((d) => (d.hitCore ? d : { ...d, hitCore: true }));
        }
        sfx.hit();
      } else if (tier >= 5) {
        s.bossHp = Math.max(0, s.bossHp - 18); // 35% of 50
        s.pendingSparks.push({ x: s.bx + fwdX * 1.4, y: 1.15, z: s.bz + fwdZ * 1.4, color: 0x38bdf8, count: 8 });
        s.tip = 'ฟันทะลุโล่ด้านหน้า (-18)';
        sfx.hit();
      } else {
        s.pendingSparks.push({ x: s.bx + fwdX * 1.6, y: 1.15, z: s.bz + fwdZ * 1.6, color: 0xfb923c, count: 10 });
        s.pendingShockwaves.push({ x: s.bx + fwdX * 1.4, y: 0.1, z: s.bz + fwdZ * 1.4, color: 0xf97316, maxScale: 2.4 });
        s.tip = 'ด้านหน้าอมตะ (0 DMG)! ล่อง้างยิง 1.8 วิ แล้วอ้อมหลัง';
        sfx.parry();
      }

      if (s.bossHp <= 0) {
        if (tutorialRef.current) {
          s.bossHp = BOSS_HP_MAX;
          s.pendingShockwaves.push({ x: s.bx, y: 0.15, z: s.bz, color: 0x38bdf8, maxScale: 6.5 });
          s.tip = 'ฝึกตีแกนสำเร็จ! รีเซ็ตหุ่นฝึกซ้อม...';
          sfx.win();
        } else {
          s.status = 'WON';
          setStatus('WON');
          stopBgm();
          sfx.win();
        }
      }
    } else {
      s.tip = 'ขยับเข้าใกล้ตัวบอสอีกนิด';
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (simRef.current.status !== 'PLAYING') return;
      if (e.code === 'Space') {
        e.preventDefault();
        triggerDash();
      } else if (e.code === 'KeyJ' || e.code === 'Enter') {
        e.preventDefault();
        triggerStrike();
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
  }, [triggerDash, triggerStrike]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { scene, renderer, isSoftwareGl, pmremEnvTex, renderFrame, resizeViewport, disposeComposer } =
      createStudioScene(container, 0x070a10, 22, 60, 0.45);
    const camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || 640) / (container.clientHeight || 400),
      0.1,
      110,
    );

    const floorTex = createArenaFloorTexture(renderer, '#f97316');
    const arenaFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(ARENA_R, ARENA_R + 0.5, 0.4, 40),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.68, metalness: 0.28 }),
    );
    arenaFloor.position.y = -0.2;
    arenaFloor.receiveShadow = true;
    scene.add(arenaFloor);

    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(ARENA_R, 0.14, 10, 56),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.65, metalness: 0.6, roughness: 0.25 }),
    );
    rimRing.rotation.x = Math.PI / 2;
    scene.add(rimRing);

    const scenery = addArenaScenery(scene, ARENA_R, 0xf97316);
    const sparks = createSparkPool(scene, 56);
    const shockwaves = createShockwavePool(scene, 10);
    const cannonBeacon = createTelegraphBeacon(scene);
    const ringBeacon = createTelegraphBeacon(scene);

    const playerMesh = buildStrikerUnit(0x22c55e, 0x38bdf8);
    scene.add(playerMesh);

    const strikeArc = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 2.35, 24, 1, -Math.PI * 0.45, Math.PI * 0.9),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0 }),
    );
    strikeArc.rotation.x = -Math.PI / 2;
    strikeArc.position.y = 0.82;
    playerMesh.add(strikeArc);

    // Composite Textured Obsidian Stalker Boss
    const bossTex = createArmorPlateTextures(renderer, '#1e293b', '#f97316', 2);
    const shieldHexTex = createHexShieldTexture(renderer, '#f97316');

    const bossGroup = new THREE.Group();
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.86, roughness: 0.24 });
    const armorPlates = new THREE.MeshStandardMaterial({
      map: bossTex.map,
      bumpMap: bossTex.bumpMap,
      bumpScale: 0.04,
      roughnessMap: bossTex.roughnessMap,
      metalness: 0.72,
      roughness: 0.48,
    });
    const shieldMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.95,
      map: shieldHexTex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rearCoreMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.5,
      roughness: 0.18,
    });
    const trimAccent = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.9,
      metalness: 0.5,
      roughness: 0.28,
    });

    const bossBase = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.42, 0.45, 14), darkMetal);
    bossBase.position.y = 0.225;
    bossBase.castShadow = true;

    const legPodL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.85), armorPlates);
    legPodL.position.set(-1.12, 0.38, 0.15);
    const legPodR = legPodL.clone();
    legPodR.position.x = 1.12;

    const bossHull = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.45, 1.55), armorPlates);
    bossHull.position.y = 1.15;
    bossHull.castShadow = true;

    const bossTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.82, 0.65, 10), darkMetal);
    bossTurret.position.y = 2.15;

    const crestL = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 4), trimAccent);
    crestL.position.set(-0.42, 2.58, 0.12);
    crestL.rotation.z = 0.3;
    const crestR = crestL.clone();
    crestR.position.x = 0.42;
    crestR.rotation.z = -0.3;

    const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.52, 8), darkMetal);
    cannon.rotation.x = Math.PI / 2;
    cannon.position.set(0, 1.85, 1.1);

    const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.95, 1.15), armorPlates);
    shoulderL.position.set(-1.16, 1.38, 0);
    const shoulderR = shoulderL.clone();
    shoulderR.position.x = 1.16;

    const ventL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.45, 8), trimAccent);
    ventL.rotation.x = Math.PI / 2;
    ventL.position.set(-0.68, 1.48, -0.82);
    const ventR = ventL.clone();
    ventR.position.x = 0.68;

    const frontShield = new THREE.Mesh(
      new THREE.CylinderGeometry(2.15, 2.15, 1.98, 28, 1, true, -Math.PI * 0.48, Math.PI * 0.96),
      shieldMat,
    );
    frontShield.position.y = 1.05;

    const shieldRimTop = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.045, 6, 28, Math.PI * 0.96),
      trimAccent,
    );
    shieldRimTop.rotation.x = Math.PI / 2;
    shieldRimTop.rotation.z = -Math.PI * 0.48 + Math.PI / 2;
    shieldRimTop.position.y = 2.02;

    const rearCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), rearCoreMat);
    rearCore.position.set(0, 1.15, -1.18);

    const rearRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.055, 8, 24),
      rearCoreMat,
    );
    rearRing.position.set(0, 1.15, -1.14);

    bossGroup.add(
      bossBase,
      legPodL,
      legPodR,
      bossHull,
      bossTurret,
      crestL,
      crestR,
      cannon,
      shoulderL,
      shoulderR,
      ventL,
      ventR,
      frontShield,
      shieldRimTop,
      rearCore,
      rearRing,
    );
    scene.add(bossGroup);

    // Phase 2 Flanking Orbit Turrets
    const subTurretGeo = new THREE.OctahedronGeometry(0.42, 0);
    const subTurretMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x9333ea, emissiveIntensity: 1.25 });
    const subTurretA = new THREE.Mesh(subTurretGeo, subTurretMat);
    const subTurretB = new THREE.Mesh(subTurretGeo, subTurretMat);
    subTurretA.visible = false;
    subTurretB.visible = false;
    scene.add(subTurretA, subTurretB);

    // Shockwave Ring + Amber Warning Ring
    const warnRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 3.2, 36),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.45 }),
    );
    warnRing.rotation.x = -Math.PI / 2;
    warnRing.position.y = 0.05;
    warnRing.visible = false;
    scene.add(warnRing);

    const shockRing = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.05, 40),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    shockRing.rotation.x = -Math.PI / 2;
    shockRing.position.y = 0.07;
    shockRing.visible = false;
    scene.add(shockRing);

    // Bolt pool
    const boltGeo = new THREE.SphereGeometry(0.26, 10, 10);
    const boltMeshes = Array.from({ length: 28 }, () => {
      const m = new THREE.Mesh(
        boltGeo,
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xef4444, emissiveIntensity: 1.4 }),
      );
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

      scenery.update(dt, now);
      sparks.update(dt);
      shockwaves.update(dt);
      shieldHexTex.offset.y += 0.25 * dt;

      while (s.pendingSparks.length > 0) {
        const sp = s.pendingSparks.pop()!;
        sparks.burst(sp.x, sp.y, sp.z, sp.color, sp.count);
      }
      while (s.pendingShockwaves.length > 0) {
        const sw = s.pendingShockwaves.pop()!;
        shockwaves.spawn(sw.x, sw.y, sw.z, sw.color, sw.maxScale);
      }

      if (keysRef.current['KeyQ']) s.camAngle += 2.0 * dt;
      if (keysRef.current['KeyE']) s.camAngle -= 2.0 * dt;

      if (s.shake > 0) s.shake = Math.max(0, s.shake - dt);

      if (s.status === 'PLAYING') {
        if (isTut && s.hp < s.maxHp) {
          s.hp = Math.min(s.maxHp, s.hp + 9 * dt);
        }
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (s.dashCd > 0) s.dashCd = Math.max(0, s.dashCd - dt);
        if (s.dashTimer > 0) s.dashTimer = Math.max(0, s.dashTimer - dt);
        if (s.atkCd > 0) s.atkCd = Math.max(0, s.atkCd - dt);
        if (s.atkFlash > 0) s.atkFlash = Math.max(0, s.atkFlash - dt);

        if (autoCamRef.current && !dragPtrRef.current && !keysRef.current['KeyQ'] && !keysRef.current['KeyE']) {
          const desiredCam = Math.atan2(s.px - s.bx, s.pz - s.bz);
          let cDiff = desiredCam - s.camAngle;
          while (cDiff > Math.PI) cDiff -= Math.PI * 2;
          while (cDiff < -Math.PI) cDiff += Math.PI * 2;
          s.camAngle += cDiff * Math.min(1, 2.2 * dt);
        }

        if (s.dashTimer > 0) {
          s.px += s.dashDirX * 17 * dt;
          s.pz += s.dashDirZ * 17 * dt;
        } else {
          let ix = joyRef.current.x;
          let iz = joyRef.current.y;
          if (keysRef.current['KeyA'] || keysRef.current['ArrowLeft']) ix -= 1;
          if (keysRef.current['KeyD'] || keysRef.current['ArrowRight']) ix += 1;
          if (keysRef.current['KeyW'] || keysRef.current['ArrowUp']) iz -= 1;
          if (keysRef.current['KeyS'] || keysRef.current['ArrowDown']) iz += 1;
          if (Math.hypot(ix, iz) > 0.08) {
            const cos = Math.cos(s.camAngle);
            const sin = Math.sin(s.camAngle);
            const wx = ix * cos + iz * sin;
            const wz = -ix * sin + iz * cos;
            const len = Math.hypot(wx, wz) || 1;
            s.px += (wx / len) * 6.8 * dt;
            s.pz += (wz / len) * 6.8 * dt;
            s.pYaw = Math.atan2(wx, wz);
          }
        }

        const r = Math.hypot(s.px, s.pz);
        if (r > ARENA_R - 0.8) {
          s.px *= (ARENA_R - 0.8) / r;
          s.pz *= (ARENA_R - 0.8) / r;
        }

        const phase2 = s.bossHp <= BOSS_HP_MAX * 0.5;
        // Normally tracks player fast; LOCKS rotation completely during 1.8s charged windup!
        if (s.shootWarn <= 0) {
          const desiredYaw = Math.atan2(s.px - s.bx, s.pz - s.bz);
          let diff = desiredYaw - s.bYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const turnRate = (phase2 ? 3.2 : 2.55) * (tier >= 2 || isTut ? 0.65 : 1);
          s.bYaw += Math.sign(diff) * Math.min(Math.abs(diff), turnRate * dt);
        }

        s.bx = THREE.MathUtils.damp(s.bx, Math.sin(now * 0.0009) * 2.6, 1.6, dt);
        s.bz = THREE.MathUtils.damp(s.bz, Math.cos(now * 0.0007) * 2.6, 1.6, dt);

        // Main cannon salvo: 1.8s locked-yaw windup telegraph so player can Dash behind for 50 DMG!
        if (s.shootWarn > 0) {
          s.shootWarn -= dt;
          if (s.shootWarn <= 0) {
            s.shootCd = (phase2 ? 1.15 : 1.45) * (isTut ? 1.3 : 1);
            const spd = (phase2 ? 11.2 : 9.0) * (tier >= 4 || isTut ? 0.7 : 1);
            const angles = phase2 ? [-0.36, -0.12, 0.12, 0.36] : [-0.24, 0, 0.24];
            for (const off of angles) {
              const a = s.bYaw + off;
              s.bolts.push({
                x: s.bx + Math.sin(a) * 1.6,
                z: s.bz + Math.cos(a) * 1.6,
                vx: Math.sin(a) * spd,
                vz: Math.cos(a) * spd,
                life: 3.2,
                color: 0xf97316,
              });
            }
          }
        } else {
          s.shootCd -= dt;
          if (s.shootCd <= 0) {
            s.shootWarn = 1.8;
            s.tip = 'บอสล็อกมุมหัน 1.8 วิ! Dash อ้อมหลังแทงแกนเขียว!';
            sfx.warnShot();
          }
        }

        // Phase 2 Flanking Orbit Turrets
        if (phase2 && !isTut) {
          s.turretOrbit += 1.45 * dt;
          s.turretCd -= dt;
          if (s.turretCd <= 0) {
            s.turretCd = tier >= 4 ? 2.4 : 1.65;
            const bSpd = tier >= 4 ? 7.0 : 9.4;
            for (const offset of [0, Math.PI]) {
              const ta = s.turretOrbit + offset;
              const tx = s.bx + Math.cos(ta) * 3.4;
              const tz = s.bz + Math.sin(ta) * 3.4;
              const adx = s.px - tx;
              const adz = s.pz - tz;
              const ad = Math.hypot(adx, adz) || 1;
              s.bolts.push({ x: tx, z: tz, vx: (adx / ad) * bSpd, vz: (adz / ad) * bSpd, life: 3.0, color: 0xa855f7 });
            }
          }
        }

        // Telegraph -> Red Shockwave Ring
        if (!s.ringActive && s.ringWarn <= 0) {
          s.ringCd -= dt;
          if (s.ringCd <= 0) {
            s.ringWarn = isTut ? 0.85 : 0.65;
            s.ringCd = phase2 ? 3.9 : 5.0;
            s.tip = 'Spark แดง! กำลังปล่อยคลื่นกระแทก กด Dash หลบ!';
            sfx.warnRed();
          }
        } else if (s.ringWarn > 0) {
          s.ringWarn -= dt;
          if (s.ringWarn <= 0) {
            s.ringActive = true;
            s.ringR = 1.4;
            s.ringHit = false;
            s.shake = Math.max(s.shake, 0.22);
            shockwaves.spawn(s.bx, 0.12, s.bz, 0xef4444, 5.2);
          }
        }

        if (s.ringActive) {
          s.ringR += (tier >= 4 || isTut ? 5.6 : phase2 ? 8.4 : 7.4) * dt;
          const playerDist = Math.hypot(s.px - s.bx, s.pz - s.bz);
          if (!s.ringHit && Math.abs(playerDist - s.ringR) < 0.78 && s.invuln <= 0) {
            s.ringHit = true;
            s.hp = Math.max(0, s.hp - (isTut ? 12 : 24));
            s.invuln = 0.55;
            s.shake = Math.max(s.shake, 0.3);
            sparks.burst(s.px, 1.0, s.pz, 0xef4444, 14);
            s.tip = 'โดนคลื่นพื้น! กด Dash พุ่งข้ามวง';
            sfx.hurt();
          }
          if (s.ringR > ARENA_R + 1.2) {
            s.ringActive = false;
            if (!s.ringHit && isTut) {
              setDrills((d) => (d.dodgeWave ? d : { ...d, dodgeWave: true }));
            }
          }
        }

        for (let i = s.bolts.length - 1; i >= 0; i--) {
          const b = s.bolts[i];
          b.x += b.vx * dt;
          b.z += b.vz * dt;
          b.life -= dt;
          if (Math.hypot(b.x - s.px, b.z - s.pz) < 0.78 && s.invuln <= 0) {
            s.hp = Math.max(0, s.hp - (isTut ? 9 : 18));
            s.invuln = 0.48;
            s.shake = Math.max(s.shake, 0.22);
            sparks.burst(s.px, 1.0, s.pz, 0xef4444, 10);
            s.tip = 'โดนกระสุน! อ้อมหลบแนวปืนด้านหน้า';
            sfx.hurt();
            s.bolts.splice(i, 1);
            continue;
          }
          if (b.life <= 0 || Math.hypot(b.x, b.z) > ARENA_R + 2) s.bolts.splice(i, 1);
        }

        if (s.hp <= 0) {
          if (isTut) {
            s.hp = s.maxHp;
            s.invuln = 1.0;
            s.tip = 'โหมดฝึก: ฟื้นพลังเต็มอัตโนมัติ!';
          } else {
            s.status = 'LOST';
            setStatus('LOST');
            stopBgm();
          }
        }
      }

      const phase2Visual = s.bossHp <= BOSS_HP_MAX * 0.5 && !isTut;
      playerMesh.position.set(s.px, 0, s.pz);
      playerMesh.rotation.y = s.pYaw;
      (strikeArc.material as THREE.MeshBasicMaterial).opacity = s.atkFlash > 0 ? 0.92 : 0;

      bossGroup.position.set(s.bx, 0, s.bz);
      bossGroup.rotation.y = s.bYaw;
      rearCore.rotation.y += 3.2 * dt;
      rearRing.rotation.z -= 2.4 * dt;

      subTurretA.visible = phase2Visual;
      subTurretB.visible = phase2Visual;
      if (phase2Visual) {
        subTurretA.position.set(s.bx + Math.cos(s.turretOrbit) * 3.4, 1.5 + Math.sin(now * 0.005) * 0.25, s.bz + Math.sin(s.turretOrbit) * 3.4);
        subTurretB.position.set(s.bx + Math.cos(s.turretOrbit + Math.PI) * 3.4, 1.5 + Math.cos(now * 0.005) * 0.25, s.bz + Math.sin(s.turretOrbit + Math.PI) * 3.4);
        subTurretA.rotation.y += 3 * dt;
        subTurretB.rotation.y -= 3 * dt;
      }

      if (s.shootWarn > 0) {
        cannonBeacon.show(s.bx + Math.sin(s.bYaw) * 1.9, 1.95, s.bz + Math.cos(s.bYaw) * 1.9, 0x38bdf8, 1 - s.shootWarn / 1.8);
      } else {
        cannonBeacon.hide();
      }

      warnRing.visible = s.ringWarn > 0;
      if (warnRing.visible) {
        warnRing.position.set(s.bx, 0.06, s.bz);
        const pulse = 1 + Math.sin(now * 0.025) * 0.14;
        warnRing.scale.set(pulse, pulse, 1);
        ringBeacon.show(s.bx, 2.7, s.bz, 0xef4444, 1 - s.ringWarn / (isTut ? 0.85 : 0.65));
      } else {
        ringBeacon.hide();
      }

      shockRing.visible = s.ringActive;
      if (s.ringActive) {
        shockRing.position.set(s.bx, 0.08, s.bz);
        shockRing.scale.set(s.ringR, s.ringR, 1);
      }

      for (let i = 0; i < boltMeshes.length; i++) {
        const b = s.bolts[i];
        if (b) {
          boltMeshes[i].visible = true;
          boltMeshes[i].position.set(b.x, 0.9, b.z);
          (boltMeshes[i].material as THREE.MeshStandardMaterial).emissive.setHex(b.color);
        } else {
          boltMeshes[i].visible = false;
        }
      }

      const sxOff = s.shake > 0 ? (Math.random() - 0.5) * 0.35 : 0;
      const syOff = s.shake > 0 ? (Math.random() - 0.5) * 0.25 : 0;
      _v1.set(
        s.px + Math.sin(s.camAngle) * 11.4 + sxOff,
        10.2 + syOff,
        s.pz + Math.cos(s.camAngle) * 11.4,
      );
      camera.position.lerp(_v1, 1 - Math.exp(-7 * dt));
      _v2.set((s.px + s.bx) * 0.5, 1.05, (s.pz + s.bz) * 0.5);
      camera.lookAt(_v2);

      renderFrame(camera);

      hudAccum += dt;
      if (hudAccum >= 0.08) {
        hudAccum = 0;
        setHud({ hp: Math.ceil(s.hp), maxHp: s.maxHp, bossHp: Math.ceil(s.bossHp), yawLocked: s.shootWarn > 0, tip: s.tip });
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
      floorTex.dispose();
      pmremEnvTex.dispose();
      disposeComposer();
      disposeSceneObjects(scene);
      renderer.dispose();
    };
  }, []);

  return (
    <section aria-labelledby="stage-stalker-title" className="space-y-2.5 sm:space-y-6">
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
        <h1 id="stage-stalker-title" className="text-lg font-bold tracking-tight text-white sm:text-3xl" style={{ textWrap: 'balance' }}>
          ด่านที่ {stageNumber} · Obsidian Stalker
        </h1>
        <p className="text-[11px] leading-snug text-zinc-400 sm:hidden">
          โล่หน้าอมตะ · รอจังหวะง้างยิง 1.8s แล้ว Dash อ้อมหลังตีแกนเขียว!
        </p>
        <p className="hidden sm:block max-w-2xl text-sm leading-relaxed text-zinc-300">
          โล่ด้านหน้าอมตะ <span className="font-semibold text-orange-300">0 DMG</span> และบอสหันตามไว! จังหวะบอสง้างท่ายิง <span className="font-semibold text-cyan-300">1.8 วิ</span> มุมหันจะล็อก — ให้ <span className="font-semibold text-emerald-300">Dash อ้อมหลังแทงแกนเขียว 50 DMG</span> (3 ทีระเบิด!)
        </p>
      </div>

      <div className="space-y-2 sm:space-y-4 rounded-xl border border-zinc-800 bg-[#10141A] p-2.5 sm:p-6">
        <StageTutorialBar
          stageNumber={stageNumber}
          isTutorial={isTutorial}
          onToggleTutorial={handleToggleTutorial}
          tipText="เข้าโหมด Tutorial เพื่อฝึก Dash อ้อมหลังช่วงบอสชาร์จ 1.8 วิ และตีแกนเขียว 50 DMG"
          drills={[
            { label: 'Dash อ้อมเข้าข้าง/หลัง', done: drills.dashFlank },
            { label: 'ตีแกนเขียวด้านหลังสำเร็จ', done: drills.hitCore },
            { label: 'หลบคลื่นกระแทกแดงพ้น', done: drills.dodgeWave },
          ]}
        />

        <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-[#070A10]">
          <ArcadeHud
            playerLabel="STRIKER"
            playerHp={hud.hp}
            playerMaxHp={hud.maxHp}
            playerSubText={hud.tip}
            bossLabel="OBSIDIAN STALKER"
            bossHp={hud.bossHp}
            bossMaxHp={BOSS_HP_MAX}
            bossFillClass="bg-orange-500"
            bossSubText={hud.yawLocked ? 'YAW LOCKED · อ้อมหลังเลย!' : 'FRONT SHIELD IMMUNE (0 DMG)'}
            centerBadgeText={hud.yawLocked ? 'LOCKED 1.8s · BACKSTAB!' : 'TRACKING'}
            centerBadgeTone={hud.yawLocked ? 'cyan' : 'amber'}
          />

          <div
            className="relative h-[38dvh] min-h-[230px] max-h-[340px] sm:h-[420px] sm:max-h-none w-full overflow-hidden touch-none select-none"
            onPointerDown={(e) => {
              if (status !== 'PLAYING') return;
              dragPtrRef.current = { id: e.pointerId, lastX: e.clientX };
              try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
            }}
            onPointerMove={(e) => {
              if (dragPtrRef.current?.id !== e.pointerId) return;
              const dx = e.clientX - dragPtrRef.current.lastX;
              dragPtrRef.current.lastX = e.clientX;
              simRef.current.camAngle -= dx * 0.0085;
            }}
            onPointerUp={(e) => {
              if (dragPtrRef.current?.id === e.pointerId) dragPtrRef.current = null;
            }}
            onPointerCancel={(e) => {
              if (dragPtrRef.current?.id === e.pointerId) dragPtrRef.current = null;
            }}
          >
            <div ref={mountRef} className="h-full w-full pointer-events-none" />
            <div className="crt-overlay" aria-hidden="true" />
            <EncounterWarningOverlay active={status === 'PLAYING'} subtitle="OBSIDIAN STALKER · BAIT & BACKSTAB" />
            <div className="pointer-events-none absolute right-2.5 top-2.5 z-[6] rounded bg-black/60 px-2 py-1 text-[10px] font-mono text-zinc-300">
              ลากจอเพื่อหมุนกล้อง · Q/E
            </div>
            {status !== 'PLAYING' && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-[#070A10]/90 p-6 text-center">
                <p className="text-lg font-bold text-white">
                  {status === 'WON' ? 'ทำลายแกนพลังงานสำเร็จ!' : status === 'LOST' ? 'พลังชีวิตหมด ลองใหม่อีกครั้ง' : 'ต่อสู้ในสนาม 3D'}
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
        </div>

        {/* Ergonomic Analog Joystick + Camera Toggle + Action Cluster */}
        <div className="flex items-end justify-between gap-2 sm:gap-4 rounded-xl border border-zinc-800/80 bg-[#0B0F15] p-2 sm:px-6 sm:py-4">
          <AnalogJoystick
            mode="2d"
            label="เดินรอบทิศ (WASD)"
            accent="emerald"
            onChange={(v) => { joyRef.current = v; }}
          />

          <ActionCluster
            topSlot={
              <>
                <button
                  type="button"
                  onClick={() => setAutoCam((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-mono cursor-pointer ${
                    autoCam
                      ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                  }`}
                >
                  <Camera className="h-3 w-3" />
                  <span>Auto: {autoCam ? 'ON' : 'OFF'}</span>
                </button>
                <TouchActionButton
                  onHoldChange={(h) => { keysRef.current['KeyQ'] = h; }}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 cursor-pointer"
                >
                  ↺ Q
                </TouchActionButton>
                <TouchActionButton
                  onHoldChange={(h) => { keysRef.current['KeyE'] = h; }}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 cursor-pointer"
                >
                  E ↻
                </TouchActionButton>
              </>
            }
            primary={{
              label: 'โจมตี',
              keyHint: '(J)',
              icon: <Sword className="h-4 w-4 shrink-0" />,
              onPress: triggerStrike,
              tone: 'emerald',
            }}
            topRight={{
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
