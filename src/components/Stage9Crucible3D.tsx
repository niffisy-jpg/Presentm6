import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { BookOpen, Camera, Crosshair, Play, RotateCcw, Sword, Zap } from 'lucide-react';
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
  createBasaltTextures,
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
  onSolved: (answer: string) => void;
  onGoNext: () => void;
  onAssistUsed?: (tier: AssistTier) => void;
}

const ARENA_R = 12.2;
const PILLARS: Array<{ x: number; z: number; r: number }> = [
  { x: -5, z: -4.5, r: 1.25 },
  { x: 5, z: -4.5, r: 1.25 },
  { x: -5, z: 4.5, r: 1.25 },
  { x: 5, z: 4.5, r: 1.25 },
];

const ASSIST_TIERS: [
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
] = [
  {
    level: 1,
    title: 'ตัวช่วย 1 · เฉลยโล่เขียว & เสาปะทะ',
    effectSummary: 'เพิ่ม HP 160 + เฉลยกลไก Medic และ Charger',
    hint: '1) ตราบใดที่โดรนเขียว (Medic) ยังไม่ตาย เพื่อนทุกตัวมีโล่เขียวอมตะ 0 DMG ต้องยิง Medic ก่อน! 2) Charger แดงกันโจมตีตรงๆ 0 DMG ต้องล่อให้มันชาร์จชนเสาหิน 4 ต้นเพื่อ STUN 3 วิ (ตีแรง 3x)!',
  },
  {
    level: 2,
    title: 'ตัวช่วย 2 · ปืนและดาบแรงขึ้น',
    effectSummary: 'เพิ่มความแรงปืนและดาบ +40%',
    hint: 'ใช้เสาหิน 4 ต้นกำบังกระสุนป้อมปืนและล่อ Charger แดงให้พุ่งชนเสา',
  },
  {
    level: 3,
    title: 'ตัวช่วย 3 · ศัตรูยิงช้าลง',
    effectSummary: 'ชะลอความถี่กระสุนป้อมปืนและ Juggernaut ลง 35%',
    hint: 'ปุ่มยิงไกล (K) กดค้างได้เพื่อสอยโดรน Medic บนฟ้า ส่วนฟันใกล้ (J) ใช้เก็บตัวที่ติด STUN',
  },
  {
    level: 4,
    title: 'ตัวช่วย 4 · โดรนซ่อมช้าลง',
    effectSummary: 'ลดอัตราฟื้นเลือดของโดรนซ่อมลง 65%',
    hint: 'กด Dash (Space) หลบตอน Charger แดงง้างชาร์จหลังเสาหิน เพื่อให้มันพุ่งชนเสาเต็มแรง',
  },
  {
    level: 5,
    title: 'ตัวช่วย 5 · ทะลุเกราะ & ฟื้นเต็มท้ายเวฟ',
    effectSummary: 'ตีทะลุโล่ Medic/Charger 35% + ฟื้น HP เต็ม 100% ทุก Wave',
    hint: 'ยิงและฟันตัวไหนก่อนก็ได้แล้ว แต่การเก็บ Medic กับล่อชนเสายังปิดเวฟเร็วกว่า 3 เท่า',
  },
];

type EnemyKind = 'TURRET' | 'CHARGER' | 'MEDIC' | 'JUGGERNAUT';
interface EnemyState {
  id: number;
  kind: EnemyKind;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  cd: number;
  warned?: boolean;
  stunTimer?: number;
  chargeState?: 'CHASE' | 'WINDUP' | 'DASH';
  chargeTimer?: number;
  chargeVx?: number;
  chargeVz?: number;
}

const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();

export function Stage9Crucible3D({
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
  const [drills, setDrills] = useState({ coverShot: false, pillarCrash: false, defeatFoe: false });

  const [status, setStatus] = useState<'READY' | 'PLAYING' | 'LOST' | 'WON'>(isSolved ? 'WON' : 'READY');
  const [hud, setHud] = useState({
    hp: 115,
    maxHp: 115,
    wave: 1,
    left: 4,
    hasMedic: false,
    tip: 'ล่อ Charger แดงชนเสาหิน!',
  });

  const keysRef = useRef<Record<string, boolean>>({});
  const joyRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const shootHeldRef = useRef(false);
  const dragPtrRef = useRef<{ id: number; lastX: number } | null>(null);

  const simRef = useRef({
    status: isSolved ? ('WON' as const) : ('READY' as 'READY' | 'PLAYING' | 'LOST' | 'WON'),
    px: 0,
    pz: 9,
    pYaw: Math.PI,
    camAngle: 0,
    shake: 0,
    hp: 115,
    maxHp: 115,
    invuln: 0,
    dashCd: 0,
    dashTimer: 0,
    atkCd: 0,
    atkFlash: 0,
    shootCd: 0,
    wave: 1,
    healTick: 0,
    enemies: [] as EnemyState[],
    bolts: [] as Array<{ x: number; z: number; vx: number; vz: number; friendly: boolean; life: number }>,
    pendingSparks: [] as Array<{ x: number; y: number; z: number; color: number; count: number }>,
    pendingShockwaves: [] as Array<{ x: number; y: number; z: number; color: number; maxScale?: number }>,
    tip: 'Wave 1: หลบหลังเสาแล้วล่อ Charger ชนเสา!',
  });

  const revealedCode = decryptTextWithChain(rewardCipher, priorAnswers);

  const spawnWave = (w: number): EnemyState[] => {
    if (w === 1) {
      return [
        { id: 1, kind: 'TURRET', x: -7.5, z: -7.5, hp: 55, maxHp: 55, cd: 1.4 },
        { id: 2, kind: 'TURRET', x: 7.5, z: -7.5, hp: 55, maxHp: 55, cd: 2.0 },
        { id: 3, kind: 'CHARGER', x: -3.2, z: -7, hp: 85, maxHp: 85, cd: 1.8, chargeState: 'CHASE', stunTimer: 0 },
        { id: 4, kind: 'CHARGER', x: 3.2, z: -7, hp: 85, maxHp: 85, cd: 2.2, chargeState: 'CHASE', stunTimer: 0 },
      ];
    }
    if (w === 2) {
      return [
        { id: 5, kind: 'MEDIC', x: 0, z: -8.5, hp: 62, maxHp: 62, cd: 1.0 },
        { id: 6, kind: 'TURRET', x: -7.8, z: -1.5, hp: 62, maxHp: 62, cd: 1.4 },
        { id: 7, kind: 'TURRET', x: 7.8, z: -1.5, hp: 62, maxHp: 62, cd: 1.8 },
        { id: 8, kind: 'JUGGERNAUT', x: 0, z: -6, hp: 115, maxHp: 115, cd: 1.4 },
      ];
    }
    return [
      { id: 9, kind: 'MEDIC', x: -4.5, z: -8.5, hp: 65, maxHp: 65, cd: 1.0 },
      { id: 10, kind: 'MEDIC', x: 4.5, z: -8.5, hp: 65, maxHp: 65, cd: 1.0 },
      { id: 11, kind: 'JUGGERNAUT', x: 0, z: -7, hp: 135, maxHp: 135, cd: 1.2 },
      { id: 12, kind: 'CHARGER', x: -7.5, z: 0, hp: 90, maxHp: 90, cd: 1.8, chargeState: 'CHASE', stunTimer: 0 },
      { id: 13, kind: 'CHARGER', x: 7.5, z: 0, hp: 90, maxHp: 90, cd: 2.3, chargeState: 'CHASE', stunTimer: 0 },
    ];
  };

  const startGame = useCallback(
    (tutMode = tutorialRef.current) => {
      setIsTutorial(tutMode);
      tutorialRef.current = tutMode;
      if (tutMode) {
        setDrills({ coverShot: false, pillarCrash: false, defeatFoe: false });
      }
      const maxHp = assistRef.current >= 1 ? 160 : 115;
      const s = simRef.current;
      shootHeldRef.current = false;
      s.status = 'PLAYING';
      s.px = 0;
      s.pz = 9;
      s.camAngle = 0;
      s.shake = 0;
      s.hp = maxHp;
      s.maxHp = maxHp;
      s.invuln = 0;
      s.dashCd = 0;
      s.dashTimer = 0;
      s.atkCd = 0;
      s.atkFlash = 0;
      s.shootCd = 0;
      s.wave = 1;
      s.enemies = spawnWave(1);
      s.bolts = [];
      s.pendingSparks = [];
      s.pendingShockwaves = [];
      s.tip = tutMode ? 'โหมดฝึก: ล่อ Charger แดงชนเสาหิน + ยิง Medic ก่อน!' : 'Wave 1/3: ล่อ Charger แดงชนเสาหินเพื่อ STUN 3s!';
      setStatus('PLAYING');
      setHud({ hp: maxHp, maxHp, wave: 1, left: 4, hasMedic: false, tip: s.tip });
      startBgm(stageNumber);
    },
    [stageNumber],
  );

  const handleToggleTutorial = useCallback(() => {
    const nextTut = !tutorialRef.current;
    startGame(nextTut);
  }, [startGame]);

  const applyDamageToEnemy = (
    s: typeof simRef.current,
    e: EnemyState,
    baseDmg: number,
    hasMedic: boolean,
    tier: AssistTier,
  ): boolean => {
    if (e.kind !== 'MEDIC' && hasMedic) {
      if (tier >= 5) {
        const pDmg = Math.max(1, Math.round(baseDmg * 0.35));
        e.hp -= pDmg;
        s.pendingSparks.push({ x: e.x, y: 1.1, z: e.z, color: 0x22c55e, count: 6 });
        return true;
      }
      s.pendingSparks.push({ x: e.x, y: 1.2, z: e.z, color: 0x22c55e, count: 5 });
      s.tip = 'เกราะ Medic อมตะ 0 DMG! ยิงโดรนสีเขียวก่อน!';
      sfx.parry();
      return false;
    }

    if (e.kind === 'CHARGER' && (!e.stunTimer || e.stunTimer <= 0)) {
      if (tier >= 5) {
        const pDmg = Math.max(1, Math.round(baseDmg * 0.35));
        e.hp -= pDmg;
        s.pendingSparks.push({ x: e.x, y: 1.1, z: e.z, color: 0xef4444, count: 6 });
        return true;
      }
      s.pendingSparks.push({ x: e.x, y: 1.2, z: e.z, color: 0xef4444, count: 5 });
      s.tip = 'Charger เกราะหนา 0 DMG! ล่อให้พุ่งชนเสาหินก่อน!';
      sfx.parry();
      return false;
    }

    const mult = e.kind === 'CHARGER' && e.stunTimer && e.stunTimer > 0 ? 3 : 1;
    e.hp -= baseDmg * mult;
    return true;
  };

  const triggerMelee = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.atkCd > 0) return;
    s.atkCd = 0.28;
    s.atkFlash = 0.18;
    sfx.slash();
    const baseDmg = assistRef.current >= 2 ? 32 : 24;
    const hasMedic = s.enemies.some((en) => en.kind === 'MEDIC');

    for (let i = s.enemies.length - 1; i >= 0; i--) {
      const e = s.enemies[i];
      if (Math.hypot(e.x - s.px, e.z - s.pz) <= 3.35) {
        const hitOk = applyDamageToEnemy(s, e, baseDmg, hasMedic, assistRef.current);
        if (hitOk) {
          s.pendingSparks.push({
            x: e.x,
            y: 1.1,
            z: e.z,
            color: e.stunTimer && e.stunTimer > 0 ? 0xfacc15 : 0xf59e0b,
            count: 10,
          });
          s.shake = Math.max(s.shake, 0.15);
          sfx.hit();
        }
        if (e.hp <= 0) {
          s.pendingSparks.push({ x: e.x, y: 1.2, z: e.z, color: 0xef4444, count: 16 });
          s.pendingShockwaves.push({ x: e.x, y: 0.1, z: e.z, color: 0xf59e0b, maxScale: 3.4 });
          s.enemies.splice(i, 1);
          if (tutorialRef.current) {
            setDrills((d) => (d.defeatFoe ? d : { ...d, defeatFoe: true }));
          }
          sfx.breakStun();
        }
      }
    }
  }, []);

  const triggerShoot = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.shootCd > 0 || s.enemies.length === 0) return;
    s.shootCd = 0.24;
    // Prioritize MEDIC first if alive, otherwise nearest enemy
    let target = s.enemies.find((e) => e.kind === 'MEDIC') || s.enemies[0];
    let bestD = Infinity;
    for (const e of s.enemies) {
      if (target.kind === 'MEDIC' && e.kind !== 'MEDIC') continue;
      const d = Math.hypot(e.x - s.px, e.z - s.pz);
      if (d < bestD) {
        bestD = d;
        target = e;
      }
    }
    const dx = target.x - s.px;
    const dz = target.z - s.pz;
    const len = Math.hypot(dx, dz) || 1;
    s.pYaw = Math.atan2(dx, dz);
    s.bolts.push({ x: s.px, z: s.pz, vx: (dx / len) * 22, vz: (dz / len) * 22, friendly: true, life: 1.4 });
    sfx.shoot();
  }, []);

  const triggerDash = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.dashCd > 0) return;
    s.dashTimer = 0.21;
    s.dashCd = 0.52;
    s.invuln = Math.max(s.invuln, 0.3);
    s.pendingShockwaves.push({ x: s.px, y: 0.08, z: s.pz, color: 0x38bdf8, maxScale: 2.2 });
    sfx.dash();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (simRef.current.status !== 'PLAYING') return;
      if (e.code === 'KeyJ') {
        e.preventDefault();
        triggerMelee();
      } else if (e.code === 'KeyK') {
        e.preventDefault();
        shootHeldRef.current = true;
        triggerShoot();
      } else if (e.code === 'Space') {
        e.preventDefault();
        triggerDash();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
      if (e.code === 'KeyK') shootHeldRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [triggerDash, triggerMelee, triggerShoot]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { scene, renderer, isSoftwareGl, pmremEnvTex, renderFrame, resizeViewport, disposeComposer } =
      createStudioScene(container, 0x070a10, 24, 62, 0.45);
    const camera = new THREE.PerspectiveCamera(
      54,
      (container.clientWidth || 640) / (container.clientHeight || 400),
      0.1,
      110,
    );

    const floorTex = createArenaFloorTexture(renderer, '#f59e0b');
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(ARENA_R, ARENA_R + 0.5, 0.4, 40),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.25 }),
    );
    floor.position.y = -0.2;
    floor.receiveShadow = true;
    scene.add(floor);

    const scenery = addArenaScenery(scene, ARENA_R, 0xf59e0b);
    const sparks = createSparkPool(scene, 56);
    const shockwaves = createShockwavePool(scene, 12);
    const warnBeacons = Array.from({ length: 6 }, () => createTelegraphBeacon(scene));

    const basaltTex = createBasaltTextures(renderer, '#1f2937');
    const pillarMat = new THREE.MeshStandardMaterial({
      map: basaltTex.map,
      bumpMap: basaltTex.bumpMap,
      bumpScale: 0.06,
      metalness: 0.35,
      roughness: 0.72,
    });
    const pillarTrimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.95 });
    PILLARS.forEach((p) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r * 1.06, 3.4, 8), pillarMat);
      m.position.set(p.x, 1.7, p.z);
      m.castShadow = true;
      m.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 1.12, p.r, 0.28, 8), pillarMat);
      cap.position.set(p.x, 3.4, p.z);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(p.r + 0.05, 0.07, 6, 16), pillarTrimMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(p.x, 2.2, p.z);
      const baseRing = ring.clone();
      baseRing.position.y = 0.25;
      scene.add(m, cap, ring, baseRing);
    });

    const playerMesh = buildStrikerUnit(0x22c55e, 0x38bdf8);
    scene.add(playerMesh);

    const strikeArc = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 2.5, 24, 1, -Math.PI * 0.45, Math.PI * 0.9),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0 }),
    );
    strikeArc.rotation.x = -Math.PI / 2;
    strikeArc.position.y = 0.85;
    playerMesh.add(strikeArc);

    const foeTex = createArmorPlateTextures(renderer, '#334155', '#ef4444', 1);
    const enemyPool = Array.from({ length: 6 }, () => {
      const grp = new THREE.Group();
      const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(0.75, 16),
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }),
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.02;

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 1.35, 1.15),
        new THREE.MeshStandardMaterial({
          color: 0xef4444,
          map: foeTex.map,
          bumpMap: foeTex.bumpMap,
          bumpScale: 0.03,
          roughness: 0.42,
          metalness: 0.65,
        }),
      );
      body.position.y = 0.72;
      body.castShadow = true;

      const head = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.46, 0),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 1.05 }),
      );
      head.position.y = 1.78;

      const cannonL = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.14, 0.85, 6),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 }),
      );
      cannonL.rotation.x = Math.PI / 2;
      cannonL.position.set(-0.68, 1.12, 0.35);
      const cannonR = cannonL.clone();
      cannonR.position.x = 0.68;

      const wingL = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.08, 0.34),
        new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 0.85 }),
      );
      wingL.position.set(-0.92, 1.25, 0);
      const wingR = wingL.clone();
      wingR.position.x = 0.92;

      const haloRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.06, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0x22c55e }),
      );
      haloRing.rotation.x = Math.PI / 2;
      haloRing.position.y = 0.95;

      grp.add(shadow, body, head, cannonL, cannonR, wingL, wingR, haloRing);
      grp.visible = false;
      scene.add(grp);
      return { grp, body, head, cannonL, cannonR, wingL, wingR, haloRing };
    });

    const boltGeo = new THREE.SphereGeometry(0.24, 8, 8);
    const friendMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.3 });
    const foeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.3 });
    const boltMeshes = Array.from({ length: 30 }, () => {
      const m = new THREE.Mesh(boltGeo, foeMat);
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
        if (isTut && s.hp < s.maxHp) s.hp = Math.min(s.maxHp, s.hp + 9 * dt);
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (s.dashCd > 0) s.dashCd = Math.max(0, s.dashCd - dt);
        if (s.dashTimer > 0) s.dashTimer = Math.max(0, s.dashTimer - dt);
        if (s.atkCd > 0) s.atkCd = Math.max(0, s.atkCd - dt);
        if (s.atkFlash > 0) s.atkFlash = Math.max(0, s.atkFlash - dt);
        if (s.shootCd > 0) s.shootCd = Math.max(0, s.shootCd - dt);

        if (shootHeldRef.current && s.shootCd <= 0) {
          triggerShoot();
        }

        if (
          autoCamRef.current &&
          !dragPtrRef.current &&
          !keysRef.current['KeyQ'] &&
          !keysRef.current['KeyE'] &&
          s.enemies.length > 0
        ) {
          let near = s.enemies[0];
          let bd = Infinity;
          for (const e of s.enemies) {
            const d = Math.hypot(e.x - s.px, e.z - s.pz);
            if (d < bd) {
              bd = d;
              near = e;
            }
          }
          const desiredCam = Math.atan2(s.px - near.x, s.pz - near.z);
          let cDiff = desiredCam - s.camAngle;
          while (cDiff > Math.PI) cDiff -= Math.PI * 2;
          while (cDiff < -Math.PI) cDiff += Math.PI * 2;
          s.camAngle += cDiff * Math.min(1, 1.5 * dt);
        }

        let ix = joyRef.current.x;
        let iz = joyRef.current.y;
        if (keysRef.current['KeyA'] || keysRef.current['ArrowLeft']) ix -= 1;
        if (keysRef.current['KeyD'] || keysRef.current['ArrowRight']) ix += 1;
        if (keysRef.current['KeyW'] || keysRef.current['ArrowUp']) iz -= 1;
        if (keysRef.current['KeyS'] || keysRef.current['ArrowDown']) iz += 1;
        const spd = s.dashTimer > 0 ? 16.5 : 6.9;
        if (Math.hypot(ix, iz) > 0.08) {
          const cos = Math.cos(s.camAngle);
          const sin = Math.sin(s.camAngle);
          const wx = ix * cos + iz * sin;
          const wz = -ix * sin + iz * cos;
          const len = Math.hypot(wx, wz) || 1;
          s.px += (wx / len) * spd * dt;
          s.pz += (wz / len) * spd * dt;
          s.pYaw = Math.atan2(wx, wz);
        } else if (s.dashTimer > 0) {
          s.px += Math.sin(s.pYaw) * spd * dt;
          s.pz += Math.cos(s.pYaw) * spd * dt;
        }

        const r = Math.hypot(s.px, s.pz);
        if (r > ARENA_R - 0.7) {
          s.px *= (ARENA_R - 0.7) / r;
          s.pz *= (ARENA_R - 0.7) / r;
        }
        for (const p of PILLARS) {
          const dx = s.px - p.x;
          const dz = s.pz - p.z;
          const d = Math.hypot(dx, dz);
          if (d < p.r + 0.55) {
            s.px = p.x + (dx / (d || 1)) * (p.r + 0.55);
            s.pz = p.z + (dz / (d || 1)) * (p.r + 0.55);
          }
        }

        const medics = s.enemies.filter((e) => e.kind === 'MEDIC').length;
        const hasMedic = medics > 0;
        if (medics > 0) {
          s.healTick += dt;
          if (s.healTick >= 1.0) {
            s.healTick = 0;
            const healAmt = (tier >= 4 || isTut ? 3 : 8) * medics;
            s.enemies.forEach((e) => {
              if (e.kind !== 'MEDIC') e.hp = Math.min(e.maxHp, e.hp + healAmt);
            });
          }
        }

        for (const e of s.enemies) {
          const dx = s.px - e.x;
          const dz = s.pz - e.z;
          const d = Math.hypot(dx, dz) || 1;

          if (e.kind === 'CHARGER') {
            if (e.stunTimer && e.stunTimer > 0) {
              e.stunTimer = Math.max(0, e.stunTimer - dt);
              continue;
            }
            const cState = e.chargeState || 'CHASE';
            if (cState === 'CHASE') {
              const eSpd = 3.2 * (isTut ? 0.78 : 1);
              e.x += (dx / d) * eSpd * dt;
              e.z += (dz / d) * eSpd * dt;
              e.cd -= dt;
              if (e.cd <= 0 && d < 9.5) {
                e.chargeState = 'WINDUP';
                e.chargeTimer = 0.78;
                const dirX = dx / d;
                const dirZ = dz / d;
                e.chargeVx = dirX * 12.2;
                e.chargeVz = dirZ * 12.2;
                sfx.warnRed();
              }
            } else if (cState === 'WINDUP') {
              e.chargeTimer = (e.chargeTimer || 0) - dt;
              if ((e.chargeTimer || 0) <= 0) {
                e.chargeState = 'DASH';
                e.chargeTimer = 0.85;
                sfx.slash();
              }
            } else {
              e.chargeTimer = (e.chargeTimer || 0) - dt;
              e.x += (e.chargeVx || 0) * dt;
              e.z += (e.chargeVz || 0) * dt;
              let crashedPillar = false;
              for (const p of PILLARS) {
                const pdx = e.x - p.x;
                const pdz = e.z - p.z;
                const pd = Math.hypot(pdx, pdz);
                if (pd < p.r + 0.82) {
                  e.x = p.x + (pdx / (pd || 1)) * (p.r + 0.82);
                  e.z = p.z + (pdz / (pd || 1)) * (p.r + 0.82);
                  e.stunTimer = 3.0;
                  e.chargeState = 'CHASE';
                  e.cd = 3.0;
                  crashedPillar = true;
                  s.shake = Math.max(s.shake, 0.3);
                  sparks.burst(e.x, 1.2, e.z, 0xfacc15, 18);
                  shockwaves.spawn(e.x, 0.14, e.z, 0xfacc15, 3.8);
                  sfx.breakStun();
                  s.tip = 'Charger ชนเสา! STUNNED 3s (รับดาเมจ 3x!)';
                  if (isTut) setDrills((dr) => (dr.pillarCrash ? dr : { ...dr, pillarCrash: true }));
                  break;
                }
              }
              if (!crashedPillar) {
                const er = Math.hypot(e.x, e.z);
                if (er > ARENA_R - 0.8 || (e.chargeTimer || 0) <= 0) {
                  e.x = Math.min(ARENA_R - 0.8, er) * (e.x / (er || 1));
                  e.z = Math.min(ARENA_R - 0.8, er) * (e.z / (er || 1));
                  e.chargeState = 'CHASE';
                  e.cd = 2.1;
                }
              }
            }

            if (cState !== 'DASH') {
              for (const p of PILLARS) {
                const pdx = e.x - p.x;
                const pdz = e.z - p.z;
                const pd = Math.hypot(pdx, pdz);
                if (pd < p.r + 0.65) {
                  e.x = p.x + (pdx / (pd || 1)) * (p.r + 0.65);
                  e.z = p.z + (pdz / (pd || 1)) * (p.r + 0.65);
                }
              }
            }
            if ((!e.stunTimer || e.stunTimer <= 0) && d < 1.35 && s.invuln <= 0) {
              s.hp = Math.max(0, s.hp - (isTut ? 9 : 18));
              s.invuln = 0.58;
              s.shake = Math.max(s.shake, 0.28);
              sparks.burst(s.px, 1.0, s.pz, 0xef4444, 12);
              sfx.hurt();
            }
          } else if (e.kind === 'JUGGERNAUT') {
            const eSpd = 2.6 * (isTut ? 0.78 : 1);
            e.x += (dx / d) * eSpd * dt;
            e.z += (dz / d) * eSpd * dt;
            for (const p of PILLARS) {
              const pdx = e.x - p.x;
              const pdz = e.z - p.z;
              const pd = Math.hypot(pdx, pdz);
              if (pd < p.r + 0.65) {
                e.x = p.x + (pdx / (pd || 1)) * (p.r + 0.65);
                e.z = p.z + (pdz / (pd || 1)) * (p.r + 0.65);
              }
            }
            if (d < 1.35 && s.invuln <= 0) {
              s.hp = Math.max(0, s.hp - (isTut ? 9 : 18));
              s.invuln = 0.58;
              s.shake = Math.max(s.shake, 0.28);
              sparks.burst(s.px, 1.0, s.pz, 0xef4444, 12);
              sfx.hurt();
            }
          } else if (e.kind === 'MEDIC') {
            const phase = e.id * 1.4;
            e.x = Math.cos(now * 0.0011 + phase) * 6.4;
            e.z = -5.5 + Math.sin(now * 0.0011 + phase) * 3.2;
          }

          e.cd -= dt;
          if ((e.kind === 'TURRET' || e.kind === 'JUGGERNAUT') && e.cd <= 0.45 && !e.warned) {
            e.warned = true;
            sfx.warnShot();
          }
          if (e.cd <= 0 && (e.kind === 'TURRET' || e.kind === 'JUGGERNAUT')) {
            e.warned = false;
            e.cd = (e.kind === 'TURRET' ? 1.4 : 1.85) * (tier >= 3 || isTut ? 1.35 : 1);
            const bSpd = e.kind === 'TURRET' ? 12.2 : 9.4;
            const aim = Math.atan2(dx, dz);
            const offs = e.kind === 'JUGGERNAUT' ? [-0.26, 0, 0.26] : [0];
            for (const o of offs) {
              const a = aim + o;
              s.bolts.push({
                x: e.x,
                z: e.z,
                vx: Math.sin(a) * bSpd,
                vz: Math.cos(a) * bSpd,
                friendly: false,
                life: 3.0,
              });
            }
          }
        }

        for (let i = s.bolts.length - 1; i >= 0; i--) {
          const b = s.bolts[i];
          b.x += b.vx * dt;
          b.z += b.vz * dt;
          b.life -= dt;

          let blocked = false;
          for (const p of PILLARS) {
            if (Math.hypot(b.x - p.x, b.z - p.z) < p.r) {
              blocked = true;
              sparks.burst(b.x, 1.0, b.z, b.friendly ? 0x38bdf8 : 0xef4444, 4);
              break;
            }
          }
          if (blocked) {
            s.bolts.splice(i, 1);
            continue;
          }

          if (b.friendly) {
            let hitE = false;
            for (let ei = s.enemies.length - 1; ei >= 0; ei--) {
              const e = s.enemies[ei];
              if (Math.hypot(b.x - e.x, b.z - e.z) < 1.15) {
                const shotBase = tier >= 2 ? 20 : 14;
                const hitOk = applyDamageToEnemy(s, e, shotBase, hasMedic, tier);
                if (hitOk) {
                  sparks.burst(e.x, 1.0, e.z, 0x38bdf8, 6);
                  if (isTut) {
                    setDrills((d) => (d.coverShot ? d : { ...d, coverShot: true }));
                  }
                  sfx.hit();
                }
                if (e.hp <= 0) {
                  sparks.burst(e.x, 1.2, e.z, 0xf59e0b, 16);
                  shockwaves.spawn(e.x, 0.1, e.z, 0xf59e0b, 3.4);
                  s.enemies.splice(ei, 1);
                  if (isTut) {
                    setDrills((d) => (d.defeatFoe ? d : { ...d, defeatFoe: true }));
                  }
                  sfx.breakStun();
                }
                hitE = true;
                break;
              }
            }
            if (hitE) {
              s.bolts.splice(i, 1);
              continue;
            }
          } else {
            if (Math.hypot(b.x - s.px, b.z - s.pz) < 0.8 && s.invuln <= 0) {
              s.hp = Math.max(0, s.hp - (isTut ? 8 : 16));
              s.invuln = 0.45;
              s.shake = Math.max(s.shake, 0.22);
              sparks.burst(s.px, 1.0, s.pz, 0xef4444, 10);
              sfx.hurt();
              s.bolts.splice(i, 1);
              continue;
            }
          }
          if (b.life <= 0 || Math.hypot(b.x, b.z) > ARENA_R + 2) s.bolts.splice(i, 1);
        }

        if (s.enemies.length === 0) {
          if (s.wave < 3) {
            s.wave += 1;
            s.hp = tier >= 5 || isTut ? s.maxHp : Math.min(s.maxHp, s.hp + 30);
            s.enemies = spawnWave(s.wave);
            shockwaves.spawn(0, 0.15, 0, 0x22c55e, 6.2);
            s.tip =
              s.wave === 2
                ? 'ผ่าน Wave! +30 HP · รีบยิง Medic สีเขียวก่อน (เพื่อนอมตะ)!'
                : 'Wave 3/3 (Final): +30 HP · Medic + Charger + Juggernaut!';
            sfx.breakStun();
          } else if (isTut) {
            s.wave = 1;
            s.hp = s.maxHp;
            s.enemies = spawnWave(1);
            shockwaves.spawn(0, 0.2, 0, 0x22c55e, 7.0);
            s.tip = 'ฝึกครบ 3 Wave สำเร็จ! รีเซ็ตหุ่นฝึก...';
            sfx.win();
          } else {
            shootHeldRef.current = false;
            s.status = 'WON';
            setStatus('WON');
            stopBgm();
            sfx.win();
          }
        }

        if (s.hp <= 0) {
          if (isTut) {
            s.hp = s.maxHp;
            s.invuln = 1.0;
            s.tip = 'โหมดฝึก: ฟื้นพลังเต็มอัตโนมัติ!';
          } else {
            shootHeldRef.current = false;
            s.status = 'LOST';
            setStatus('LOST');
            stopBgm();
          }
        }
      }

      const hasMedicNow = s.enemies.some((en) => en.kind === 'MEDIC');
      playerMesh.position.set(s.px, 0, s.pz);
      playerMesh.rotation.y = s.pYaw;
      (strikeArc.material as THREE.MeshBasicMaterial).opacity = s.atkFlash > 0 ? 0.92 : 0;

      enemyPool.forEach((slot, idx) => {
        const e = s.enemies[idx];
        if (!e) {
          slot.grp.visible = false;
          warnBeacons[idx].hide();
          return;
        }
        slot.grp.visible = true;
        slot.grp.position.set(e.x, e.kind === 'MEDIC' ? 1.2 + Math.sin(now * 0.006 + idx) * 0.22 : 0, e.z);
        slot.grp.rotation.y = Math.atan2(s.px - e.x, s.pz - e.z);
        const col =
          e.kind === 'MEDIC'
            ? 0x22c55e
            : e.kind === 'TURRET'
              ? 0xf97316
              : e.kind === 'JUGGERNAUT'
                ? 0xa855f7
                : e.stunTimer && e.stunTimer > 0
                  ? 0xfacc15
                  : 0xef4444;
        (slot.body.material as THREE.MeshStandardMaterial).color.setHex(col);
        const sc = e.kind === 'JUGGERNAUT' ? 1.32 : e.kind === 'MEDIC' ? 0.85 : 1.0;
        slot.body.scale.set(sc, sc, sc);
        slot.cannonL.visible = e.kind === 'JUGGERNAUT' || e.kind === 'TURRET';
        slot.cannonR.visible = e.kind === 'JUGGERNAUT' || e.kind === 'TURRET';
        slot.wingL.visible = e.kind === 'MEDIC';
        slot.wingR.visible = e.kind === 'MEDIC';

        const protectedByMedic = e.kind !== 'MEDIC' && hasMedicNow;
        const chargerStunned = e.kind === 'CHARGER' && Boolean(e.stunTimer && e.stunTimer > 0);
        slot.haloRing.visible =
          e.kind === 'MEDIC' || e.kind === 'JUGGERNAUT' || protectedByMedic || chargerStunned || e.kind === 'CHARGER';
        (slot.haloRing.material as THREE.MeshBasicMaterial).color.setHex(
          protectedByMedic
            ? 0x22c55e
            : chargerStunned
              ? 0xfacc15
              : e.kind === 'MEDIC'
                ? 0x22c55e
                : e.kind === 'CHARGER'
                  ? 0xef4444
                  : 0xa855f7,
        );
        slot.head.rotation.y += (chargerStunned ? 0.5 : 2.6) * dt;

        if (e.kind === 'CHARGER' && e.chargeState === 'WINDUP') {
          warnBeacons[idx].show(e.x, 2.5, e.z, 0xef4444, 1 - Math.max(0, e.chargeTimer || 0) / 0.78);
        } else if ((e.kind === 'TURRET' || e.kind === 'JUGGERNAUT') && e.cd <= 0.45) {
          warnBeacons[idx].show(
            e.x,
            2.45,
            e.z,
            e.kind === 'JUGGERNAUT' ? 0xef4444 : 0x38bdf8,
            1 - Math.max(0, e.cd) / 0.45,
          );
        } else {
          warnBeacons[idx].hide();
        }
      });

      boltMeshes.forEach((m, idx) => {
        const b = s.bolts[idx];
        if (b) {
          m.visible = true;
          m.position.set(b.x, 1.0, b.z);
          m.material = b.friendly ? friendMat : foeMat;
        } else {
          m.visible = false;
        }
      });

      const sxOff = s.shake > 0 ? (Math.random() - 0.5) * 0.35 : 0;
      const syOff = s.shake > 0 ? (Math.random() - 0.5) * 0.25 : 0;
      _camPos.set(s.px + Math.sin(s.camAngle) * 11.5 + sxOff, 11.0 + syOff, s.pz + Math.cos(s.camAngle) * 11.5);
      camera.position.lerp(_camPos, 1 - Math.exp(-6.5 * dt));
      _camLook.set(s.px * 0.45, 1.1, s.pz * 0.45);
      camera.lookAt(_camLook);

      renderFrame(camera);

      hudAccum += dt;
      if (hudAccum >= 0.08) {
        hudAccum = 0;
        setHud({
          hp: Math.ceil(s.hp),
          maxHp: s.maxHp,
          wave: s.wave,
          left: s.enemies.length,
          hasMedic: hasMedicNow,
          tip: s.tip,
        });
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
  }, [triggerShoot]);

  return (
    <section aria-labelledby="stage9-title" className="space-y-2.5 sm:space-y-6">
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
          id="stage9-title"
          className="text-lg font-bold tracking-tight text-white sm:text-3xl"
          style={{ textWrap: 'balance' }}
        >
          ด่านที่ {stageNumber} · Crucible Gauntlet
        </h1>
        <p className="text-[11px] leading-snug text-zinc-400 sm:hidden">
          สอยโดรน Medic เขียวก่อน · ล่อ Charger แดงชนเสาหินให้ Stun 3 วิ
        </p>
        <p className="hidden sm:block max-w-2xl text-sm leading-relaxed text-zinc-300">
          ฝ่าสมรภูมิ 3 Wave: เก็บ <span className="font-semibold text-emerald-300">โดรน Medic สีเขียว</span>{' '}
          ก่อนเพื่อปลดโล่อมตะเพื่อน และล่อ <span className="font-semibold text-red-300">Charger แดง</span> ชนเสาหินให้ติด STUN 3 วิ!
        </p>
      </div>

      <div className="space-y-2 sm:space-y-4 rounded-xl border border-zinc-800 bg-[#10141A] p-2.5 sm:p-6">
        <StageTutorialBar
          stageNumber={stageNumber}
          isTutorial={isTutorial}
          onToggleTutorial={handleToggleTutorial}
          tipText="เข้าโหมด Tutorial เพื่อฝึกล่อ Charger ชนเสาหินและสอย Medic จากหลังเสากำบัง"
          drills={[
            { label: 'ยิงโจมตีระยะไกล (K)', done: drills.coverShot },
            { label: 'ล่อ Charger ชนเสาหิน', done: drills.pillarCrash },
            { label: 'ทำลายศัตรูครบ 1 ตัว', done: drills.defeatFoe },
          ]}
        />

        <div
          className="relative overflow-hidden rounded-xl border border-zinc-800 bg-[#070A10] touch-none select-none"
          onPointerDown={(e) => {
            if (status !== 'PLAYING') return;
            dragPtrRef.current = { id: e.pointerId, lastX: e.clientX };
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {}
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
          <ArcadeHud
            playerLabel="STRIKER HP"
            playerHp={hud.hp}
            playerMaxHp={hud.maxHp}
            playerSubText={hud.tip}
            bossLabel={`WAVE ${hud.wave}/3 ENEMIES`}
            bossHp={hud.left}
            bossMaxHp={hud.wave === 3 ? 5 : 4}
            bossFillClass={hud.hasMedic ? 'bg-emerald-400' : 'bg-orange-500'}
            bossSubText={hud.hasMedic ? 'MEDIC ALIVE · ALLIES SHIELDED' : 'PILLAR CRASH = 3x DMG'}
            centerBadgeText={hud.hasMedic ? 'KILL GREEN MEDIC!' : `WAVE ${hud.wave}/3`}
            centerBadgeTone={hud.hasMedic ? 'emerald' : 'amber'}
          />

          <div className="relative h-[38dvh] min-h-[230px] max-h-[340px] sm:h-[420px] sm:max-h-none w-full">
            <div ref={mountRef} className="h-full w-full pointer-events-none" />
            <div className="crt-overlay" aria-hidden="true" />
            <EncounterWarningOverlay
              active={status === 'PLAYING'}
              subtitle="CRUCIBLE GAUNTLET · MEDIC SHIELD & PILLAR CRASH"
            />
            <div className="pointer-events-none absolute right-2.5 top-2.5 rounded bg-black/60 px-2 py-1 text-[10px] font-mono text-zinc-300">
              ลากจอหมุนกล้อง · Q/E
            </div>
          </div>

          {status !== 'PLAYING' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-[#070A10]/90 p-6 text-center">
              <p className="text-lg font-bold text-white">
                {status === 'WON'
                  ? 'ผ่านสมรภูมิ Crucible 3 Wave สำเร็จ!'
                  : status === 'LOST'
                    ? 'พลังชีวิตหมด ลองใหม่อีกครั้ง'
                    : 'ฝ่าดงศัตรู 3 Wave หลังเสากำบัง'}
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

        <div className="flex items-end justify-between gap-2 sm:gap-4 rounded-xl border border-zinc-800/80 bg-[#0B0F15] p-2 sm:px-6 sm:py-4">
          <AnalogJoystick
            mode="2d"
            label="เดินรอบทิศ (WASD)"
            accent="amber"
            onChange={(v) => {
              joyRef.current = v;
            }}
          />

          <ActionCluster
            topSlot={
              <div className="flex flex-wrap items-center justify-end gap-1.5">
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
                  <span>Auto-Cam: {autoCam ? 'ON' : 'OFF'}</span>
                </button>
                <TouchActionButton
                  onHoldChange={(h) => {
                    keysRef.current['KeyQ'] = h;
                  }}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 cursor-pointer"
                >
                  ↺ Q
                </TouchActionButton>
                <TouchActionButton
                  onHoldChange={(h) => {
                    keysRef.current['KeyE'] = h;
                  }}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 cursor-pointer"
                >
                  E ↻
                </TouchActionButton>
              </div>
            }
            primary={{
              label: 'ฟัน',
              keyHint: '(J)',
              icon: <Sword className="h-4 w-4 shrink-0" />,
              onPress: triggerMelee,
              tone: 'emerald',
            }}
            topRight={{
              label: 'ยิงค้าง',
              keyHint: '(K)',
              icon: <Crosshair className="h-3.5 w-3.5 shrink-0" />,
              onPress: triggerShoot,
              onHoldChange: (h) => {
                shootHeldRef.current = h;
              },
              tone: 'amber',
            }}
            bottomLeft={{
              label: 'Dash',
              keyHint: '(Shift)',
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
