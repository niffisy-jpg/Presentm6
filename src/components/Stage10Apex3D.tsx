import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowUp, BookOpen, Camera, Flame, Play, RotateCcw, Shield, Sword, Zap } from 'lucide-react';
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

const BOSS_HP_MAX = 440;
const ARENA_R = 12.6;

const ASSIST_TIERS: [
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
] = [
  { level: 1, title: 'ตัวช่วย 1 · เลือดเพิ่ม', effectSummary: 'เพิ่มพลังชีวิตเป็น 165', hint: 'ท่าฟันสีส้ม (Amber) กด Guard ค้างหรือกะจังหวะ Parry ได้ แต่ท่าพุ่งสีแดง (Crimson) ต้องกด Dash หลบ!' },
  { level: 2, title: 'ตัวช่วย 2 · บอสดาเมจเบาลง', effectSummary: 'ลดความรุนแรงทุกท่าบอสลง 30%', hint: 'เฟส 2 มีลูกกระสุนกระจาย 5 ทางและ Meteor ตกพร้อมกัน 2 จุด ให้ Dash ออกนอกวงแดง' },
  { level: 3, title: 'ตัวช่วย 3 · เกจ Burst ขึ้นไว', effectSummary: 'เก็บเกจท่า Burst (U) เร็วขึ้น +50%', hint: 'เฟส 2 บอสจะกางโล่พลังงาน ต้องกดใช้ Burst Skill (100 เกจ) เพื่อพังโล่' },
  { level: 4, title: 'ตัวช่วย 4 · ปัดป้องง่ายขึ้น', effectSummary: 'ขยายจังหวะ Guard/Parry และระยะ Dash อมตะ', hint: 'เฟส 3 บอสจะปล่อยลำแสงกวาดรอบสนามและคลื่นคู่ ต้องกระโดดหรือ Dash ข้ามให้พ้น' },
  { level: 5, title: 'ตัวช่วย 5 · ฟื้นฟูต่อเนื่อง', effectSummary: 'ฟื้นพลังชีวิตและเกจ Burst อัตโนมัติต่อเนื่อง', hint: 'เปิด Auto-Cam ไว้หรือใช้ 1 นิ้วลากบนจอช่วยหมุนมุมกล้องให้เห็นวงพื้นรอบตัวชัดขึ้น' },
];

const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();

export function Stage10Apex3D({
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

  const [autoCam, setAutoCam] = useState(true);
  const autoCamRef = useRef(true);
  autoCamRef.current = autoCam;

  const [isTutorial, setIsTutorial] = useState(false);
  const tutorialRef = useRef(false);
  tutorialRef.current = isTutorial;
  const [drills, setDrills] = useState({ parryAmber: false, dodgeRed: false, useBurst: false });

  const [status, setStatus] = useState<'READY' | 'PLAYING' | 'LOST' | 'WON'>(isSolved ? 'WON' : 'READY');
  const [hud, setHud] = useState({
    hp: 120,
    maxHp: 120,
    bossHp: BOSS_HP_MAX,
    charge: 50,
    stagger: 0,
    phase: 1,
    alert: 'พร้อมประลอง',
  });

  const keysRef = useRef<Record<string, boolean>>({});
  const joyRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const guardHeldRef = useRef(false);
  const dragPtrRef = useRef<{ id: number; lastX: number } | null>(null);

  const simRef = useRef({
    status: isSolved ? ('WON' as const) : ('READY' as 'READY' | 'PLAYING' | 'LOST' | 'WON'),
    px: 0,
    py: 0,
    pz: 9,
    vy: 0,
    grounded: true,
    pYaw: Math.PI,
    camAngle: 0,
    shake: 0,
    hp: 120,
    maxHp: 120,
    charge: 50,
    invuln: 0,
    dashCd: 0,
    dashTimer: 0,
    atkCd: 0,
    atkFlash: 0,
    guardActive: false,
    guardAt: 0,

    bx: 0,
    bz: -2.5,
    bYaw: 0,
    bossHp: BOSS_HP_MAX,
    stagger: 0,
    stunTimer: 0,
    shielded: false,
    bossState: 'CHASE' as 'CHASE' | 'AMBER_COMBO' | 'CRIMSON_CHARGE' | 'METEOR_WARN' | 'LASER_SWEEP' | 'RECOVER',
    comboHitsLeft: 0,
    stateTimer: 1.4,
    laserAngle: 0,
    laserDir: 1,
    ringA: { active: false, r: 0, hit: false },
    ringB: { active: false, r: 0, hit: false },
    ringCd: 3.4,
    volleyCd: 2.8,
    volleyWarn: 0,
    meteors: [] as Array<{ x: number; z: number }>,
    meteorBeamTimer: 0,
    meteorCd: 4.8,
    bolts: [] as Array<{ x: number; z: number; vx: number; vz: number; life: number }>,
    pendingSparks: [] as Array<{ x: number; y: number; z: number; color: number; count: number }>,
    pendingShockwaves: [] as Array<{ x: number; y: number; z: number; color: number; maxScale?: number }>,
    alert: 'ดวลบอสสุดท้าย',
  });

  const revealedCode = decryptTextWithChain(rewardCipher, priorAnswers);

  const startGame = useCallback((tutMode = tutorialRef.current) => {
    setIsTutorial(tutMode);
    tutorialRef.current = tutMode;
    if (tutMode) {
      setDrills({ parryAmber: false, dodgeRed: false, useBurst: false });
    }
    const maxHp = assistRef.current >= 1 ? 165 : 120;
    const s = simRef.current;
    s.status = 'PLAYING';
    s.px = 0;
    s.py = 0;
    s.pz = 9;
    s.vy = 0;
    s.grounded = true;
    s.camAngle = 0;
    s.shake = 0;
    s.hp = maxHp;
    s.maxHp = maxHp;
    s.charge = tutMode ? 120 : 50;
    s.invuln = 0;
    s.dashCd = 0;
    s.dashTimer = 0;
    s.atkCd = 0;
    s.atkFlash = 0;
    s.guardActive = false;
    s.bx = 0;
    s.bz = -2.5;
    s.bYaw = 0;
    s.bossHp = BOSS_HP_MAX;
    s.stagger = 0;
    s.stunTimer = 0;
    s.shielded = false;
    s.bossState = 'CHASE';
    s.comboHitsLeft = 0;
    s.stateTimer = 1.25;
    s.ringA = { active: false, r: 0, hit: false };
    s.ringB = { active: false, r: 0, hit: false };
    s.ringCd = 3.0;
    s.volleyCd = 2.6;
    s.volleyWarn = 0;
    s.meteors = [];
    s.meteorBeamTimer = 0;
    s.meteorCd = 4.6;
    s.bolts = [];
    s.pendingSparks = [];
    s.pendingShockwaves = [];
    s.alert = tutMode ? 'โหมดฝึก: ฝึก Parry ท่าส้ม · Dash ท่าแดง · กด Burst (U)!' : 'Phase 1/3 · Spark ส้ม=Parry · Spark แดง=Dash หลบ!';
    setStatus('PLAYING');
    startBgm(10);
  }, []);

  const handleToggleTutorial = useCallback(() => {
    const nextTut = !tutorialRef.current;
    startGame(nextTut);
  }, [startGame]);

  const triggerAttack = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.atkCd > 0) return;
    const tier = assistRef.current;
    s.atkCd = 0.26;
    s.atkFlash = 0.2;
    sfx.slash();
    if (Math.hypot(s.px - s.bx, s.pz - s.bz) <= 3.65 && s.py < 2.6) {
      const chargeGain = tier >= 3 ? 26 : 18;
      s.charge = Math.min(200, s.charge + chargeGain);
      const mult = s.stunTimer > 0 ? 2.1 : s.shielded ? 0.3 : 1.0;
      const dmg = Math.round(14 * mult);
      s.bossHp = Math.max(0, s.bossHp - dmg);
      s.pendingSparks.push({ x: s.bx, y: 1.4, z: s.bz, color: s.stunTimer > 0 ? 0xfacc15 : 0x38bdf8, count: 12 });
      s.shake = Math.max(s.shake, 0.16);
      if (s.stunTimer <= 0) {
        s.stagger = Math.min(100, s.stagger + 11);
        if (s.stagger >= 100) {
          s.stunTimer = 2.8;
          s.shielded = false;
          s.bossState = 'CHASE';
          s.alert = 'STAGGERED! ซัดคอมโบใส่เต็มแรง (2.8 วิ)!';
          s.shake = Math.max(s.shake, 0.35);
          sfx.breakStun();
        }
      }
      sfx.hit();
      if (s.bossHp <= 0) {
        if (tutorialRef.current) {
          s.bossHp = BOSS_HP_MAX;
          s.shielded = false;
          s.stagger = 0;
          s.pendingShockwaves.push({ x: s.bx, y: 0.16, z: s.bz, color: 0x38bdf8, maxScale: 7.0 });
          s.alert = 'ฝึกปราบ Apex สำเร็จ! รีเซ็ตบอสฝึกซ้อม...';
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

  const triggerBurst = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.charge < 100) return;
    s.charge -= 100;
    s.shake = Math.max(s.shake, 0.45);
    s.pendingShockwaves.push({ x: s.px, y: 0.14, z: s.pz, color: 0xf97316, maxScale: 6.8 });
    if (tutorialRef.current) {
      setDrills((d) => (d.useBurst ? d : { ...d, useBurst: true }));
    }
    sfx.breakStun();
    if (Math.hypot(s.px - s.bx, s.pz - s.bz) <= 7.2) {
      s.shielded = false;
      const dmg = s.stunTimer > 0 ? 64 : 46;
      s.bossHp = Math.max(0, s.bossHp - dmg);
      s.stagger = Math.min(100, s.stagger + 44);
      s.pendingSparks.push({ x: s.bx, y: 1.6, z: s.bz, color: 0xf97316, count: 24 });
      if (s.stagger >= 100) {
        s.stunTimer = 2.8;
      }
      s.alert = `BURST SHATTER! (-${dmg})`;
      if (s.bossHp <= 0) {
        if (tutorialRef.current) {
          s.bossHp = BOSS_HP_MAX;
          s.shielded = false;
          s.stagger = 0;
          s.alert = 'ฝึกปราบ Apex สำเร็จ! รีเซ็ตบอสฝึกซ้อม...';
          sfx.win();
        } else {
          s.status = 'WON';
          setStatus('WON');
          stopBgm();
          sfx.win();
        }
      }
    } else {
      s.alert = 'BURST! (ควรเข้าใกล้บอสในระยะ 7 เมตร)';
    }
  }, []);

  const triggerJump = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || !s.grounded) return;
    s.vy = 11.2;
    s.grounded = false;
    sfx.dash();
  }, []);

  const triggerDash = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.dashCd > 0) return;
    s.dashTimer = 0.22;
    s.dashCd = 0.48;
    s.invuln = Math.max(s.invuln, assistRef.current >= 4 ? 0.4 : 0.3);
    s.pendingShockwaves.push({ x: s.px, y: 0.08, z: s.pz, color: 0x38bdf8, maxScale: 2.3 });
    if (tutorialRef.current && (s.bossState === 'CRIMSON_CHARGE' || s.bossState === 'METEOR_WARN' || s.bossState === 'LASER_SWEEP')) {
      setDrills((d) => (d.dodgeRed ? d : { ...d, dodgeRed: true }));
    }
    sfx.dash();
  }, []);

  const setGuard = useCallback((active: boolean) => {
    const s = simRef.current;
    guardHeldRef.current = active;
    if (active && !s.guardActive) s.guardAt = performance.now();
    s.guardActive = active;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (simRef.current.status !== 'PLAYING') return;
      if (e.code === 'KeyJ') {
        e.preventDefault();
        triggerAttack();
      } else if (e.code === 'KeyU' || e.code === 'Digit1') {
        e.preventDefault();
        triggerBurst();
      } else if (e.code === 'Space') {
        e.preventDefault();
        triggerJump();
      } else if (e.code === 'ShiftLeft') {
        e.preventDefault();
        triggerDash();
      } else if (e.code === 'KeyK') {
        e.preventDefault();
        setGuard(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
      if (e.code === 'KeyK') setGuard(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [setGuard, triggerAttack, triggerBurst, triggerDash, triggerJump]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { scene, renderer, isSoftwareGl, pmremEnvTex, renderFrame, resizeViewport, disposeComposer } =
      createStudioScene(container, 0x05070e, 24, 64, 0.52);
    const camera = new THREE.PerspectiveCamera(
      54,
      (container.clientWidth || 640) / (container.clientHeight || 400),
      0.1,
      115,
    );

    const floorTex = createArenaFloorTexture(renderer, '#a855f7');
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(ARENA_R, ARENA_R + 0.5, 0.4, 44),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.68, metalness: 0.3 }),
    );
    floor.position.y = -0.2;
    floor.receiveShadow = true;
    scene.add(floor);

    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(ARENA_R, 0.14, 10, 56),
      new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x9333ea, emissiveIntensity: 0.75 }),
    );
    rimRing.rotation.x = Math.PI / 2;
    scene.add(rimRing);

    const scenery = addArenaScenery(scene, ARENA_R, 0xa855f7);
    const sparks = createSparkPool(scene, 64);
    const shockwaves = createShockwavePool(scene, 12);
    const bossBeacon = createTelegraphBeacon(scene);
    const shotBeacon = createTelegraphBeacon(scene);

    const playerMesh = buildStrikerUnit(0x22c55e, 0x38bdf8);
    scene.add(playerMesh);

    const strikeArc = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 2.55, 24, 1, -Math.PI * 0.45, Math.PI * 0.9),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0 }),
    );
    strikeArc.rotation.x = -Math.PI / 2;
    strikeArc.position.y = 0.85;
    playerMesh.add(strikeArc);

    const guardSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.2, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.45 }),
    );
    guardSphere.position.y = 0.9;
    guardSphere.visible = false;
    playerMesh.add(guardSphere);

    // Towering 15-Part Textured Sovereign Apex Final Boss
    const apexTex = createArmorPlateTextures(renderer, '#1e1b4b', '#a855f7', 2);
    const shieldHexTex = createHexShieldTexture(renderer, '#38bdf8');

    const boss = new THREE.Group();
    const darkArmor = new THREE.MeshStandardMaterial({
      map: apexTex.map,
      bumpMap: apexTex.bumpMap,
      bumpScale: 0.045,
      roughnessMap: apexTex.roughnessMap,
      metalness: 0.86,
      roughness: 0.28,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.85 });
    const bossCoreMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x9333ea, emissiveIntensity: 1.4 });

    const bBase = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 0.52, 12), darkArmor);
    bBase.position.y = 0.26;
    bBase.castShadow = true;

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, 0.8), darkArmor);
    legL.position.set(-0.75, 0.55, 0);
    const legR = legL.clone();
    legR.position.x = 0.75;

    const bTorso = new THREE.Mesh(new THREE.BoxGeometry(2.05, 2.0, 1.48), darkArmor);
    bTorso.position.y = 1.55;
    bTorso.castShadow = true;

    const pauldronL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 1.25), darkArmor);
    pauldronL.position.set(-1.35, 2.25, 0);
    pauldronL.rotation.z = 0.26;
    const pauldronR = pauldronL.clone();
    pauldronR.position.x = 1.35;
    pauldronR.rotation.z = -0.26;

    const bCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), bossCoreMat);
    bCore.position.set(0, 1.55, 0.82);

    const chestRing = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 8, 24), bossCoreMat);
    chestRing.position.set(0, 1.55, 0.75);

    const bCrown = new THREE.Mesh(new THREE.ConeGeometry(0.82, 1.25, 6), trimMat);
    bCrown.position.y = 3.15;

    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.95, 5), trimMat);
    hornL.position.set(-0.55, 3.25, 0.1);
    hornL.rotation.z = 0.42;
    const hornR = hornL.clone();
    hornR.position.x = 0.55;
    hornR.rotation.z = -0.42;

    const wingL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.44, 0.36), trimMat);
    wingL.position.set(-1.85, 2.18, -0.22);
    wingL.rotation.z = 0.38;
    const wingR = wingL.clone();
    wingR.position.x = 1.85;
    wingR.rotation.z = -0.38;

    const bBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.25, 2.65),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf59e0b, emissiveIntensity: 1.4 }),
    );
    bBlade.position.set(1.28, 1.2, 1.25);

    const shieldSphere = new THREE.Mesh(
      new THREE.SphereGeometry(2.45, 22, 16),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.7,
        map: shieldHexTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    shieldSphere.position.y = 1.55;

    boss.add(
      bBase,
      legL,
      legR,
      bTorso,
      pauldronL,
      pauldronR,
      bCore,
      chestRing,
      bCrown,
      hornL,
      hornR,
      wingL,
      wingR,
      bBlade,
      shieldSphere,
    );
    scene.add(boss);

    // Boss melee telegraph ring (amber = parryable, crimson = unblockable)
    const telegraphMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.35 });
    const telegraphRing = new THREE.Mesh(new THREE.RingGeometry(2.0, 4.2, 32), telegraphMat);
    telegraphRing.rotation.x = -Math.PI / 2;
    telegraphRing.position.y = 0.06;
    telegraphRing.visible = false;
    scene.add(telegraphRing);

    // Sweeping Crimson Laser Beam (Phase 3)
    const laserBeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.45, 18),
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    );
    laserBeam.visible = false;
    scene.add(laserBeam);

    // Double Shockwave Rings
    const shockRingA = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.05, 40),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    shockRingA.rotation.x = -Math.PI / 2;
    shockRingA.position.y = 0.08;
    shockRingA.visible = false;
    const shockRingB = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.05, 40),
      new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    shockRingB.rotation.x = -Math.PI / 2;
    shockRingB.position.y = 0.09;
    shockRingB.visible = false;
    scene.add(shockRingA, shockRingB);

    // Up to 3 Meteor Zones + Vertical Sky Impact Columns
    const meteorMeshes = Array.from({ length: 3 }, () => {
      const zone = new THREE.Mesh(
        new THREE.CylinderGeometry(2.6, 2.6, 0.08, 24),
        new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.48 }),
      );
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 2.3, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.65 }),
      );
      zone.visible = false;
      pillar.visible = false;
      scene.add(zone, pillar);
      return { zone, pillar };
    });

    // Pooled Crimson Bolts (Phase 2+ 5-way volleys)
    const boltGeo = new THREE.SphereGeometry(0.28, 10, 10);
    const boltMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.45 });
    const boltMeshes = Array.from({ length: 24 }, () => {
      const m = new THREE.Mesh(boltGeo, boltMat);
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
      shieldHexTex.offset.y += 0.3 * dt;
      chestRing.rotation.z += 1.6 * dt;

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
      if (s.meteorBeamTimer > 0) s.meteorBeamTimer = Math.max(0, s.meteorBeamTimer - dt);

      if (s.status === 'PLAYING') {
        if (tier >= 5 || isTut) {
          s.hp = Math.min(s.maxHp, s.hp + (isTut ? 10 : 5) * dt);
          s.charge = Math.min(200, s.charge + (isTut ? 22 : 18) * dt);
        }
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (s.dashCd > 0) s.dashCd = Math.max(0, s.dashCd - dt);
        if (s.dashTimer > 0) s.dashTimer = Math.max(0, s.dashTimer - dt);
        if (s.atkCd > 0) s.atkCd = Math.max(0, s.atkCd - dt);
        if (s.atkFlash > 0) s.atkFlash = Math.max(0, s.atkFlash - dt);
        s.guardActive = guardHeldRef.current;

        if (autoCamRef.current && !dragPtrRef.current && !keysRef.current['KeyQ'] && !keysRef.current['KeyE']) {
          const desiredCam = Math.atan2(s.px - s.bx, s.pz - s.bz);
          let cDiff = desiredCam - s.camAngle;
          while (cDiff > Math.PI) cDiff -= Math.PI * 2;
          while (cDiff < -Math.PI) cDiff += Math.PI * 2;
          s.camAngle += cDiff * Math.min(1, 2.0 * dt);
        }

        let ix = joyRef.current.x;
        let iz = joyRef.current.y;
        if (keysRef.current['KeyA'] || keysRef.current['ArrowLeft']) ix -= 1;
        if (keysRef.current['KeyD'] || keysRef.current['ArrowRight']) ix += 1;
        if (keysRef.current['KeyW'] || keysRef.current['ArrowUp']) iz -= 1;
        if (keysRef.current['KeyS'] || keysRef.current['ArrowDown']) iz += 1;
        const spd = s.dashTimer > 0 ? 17.5 : s.guardActive ? 3.5 : 7.0;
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

        s.vy -= 26 * dt;
        s.py = Math.max(0, s.py + s.vy * dt);
        if (s.py === 0) {
          s.vy = 0;
          s.grounded = true;
        }

        const phase = s.bossHp <= BOSS_HP_MAX * 0.35 ? 3 : s.bossHp <= BOSS_HP_MAX * 0.7 ? 2 : 1;
        const dmgMult = tier >= 2 ? 0.7 : 1;

        if (s.stunTimer > 0) {
          s.stunTimer -= dt;
          s.stagger = Math.max(0, (s.stunTimer / 2.8) * 100);
        } else {
          const dx = s.px - s.bx;
          const dz = s.pz - s.bz;
          const dist = Math.hypot(dx, dz) || 1;
          if (s.bossState !== 'LASER_SWEEP') {
            s.bYaw = Math.atan2(dx, dz);
          }

          s.stateTimer -= dt;
          if (s.bossState === 'CHASE') {
            const chaseSpd = phase === 3 ? 4.2 : phase === 2 ? 3.5 : 3.1;
            s.bx += (dx / dist) * chaseSpd * dt;
            s.bz += (dz / dist) * chaseSpd * dt;
            if (s.stateTimer <= 0 || dist < 3.2) {
              if (phase >= 2 && !s.shielded && Math.random() < 0.42) {
                s.shielded = true;
                s.alert = 'บอสกางโล่พลังงาน! กด Burst (U) พังโล่!';
              }
              const roll = Math.random();
              if (phase === 3 && roll < 0.32) {
                s.bossState = 'LASER_SWEEP';
                s.laserAngle = s.bYaw - 1.25;
                s.laserDir = Math.random() < 0.5 ? 1 : -1;
                s.stateTimer = 2.0;
                s.alert = 'เลเซอร์กวาด! กระโดดข้ามหรือ Dash หลบ!';
                sfx.warnRed();
              } else if (roll < 0.55) {
                s.bossState = 'CRIMSON_CHARGE';
                s.stateTimer = 0.72;
                s.alert = 'Spark แดงทะลุโล่! กด Dash หลบด่วน!';
                sfx.warnRed();
              } else {
                s.bossState = 'AMBER_COMBO';
                s.comboHitsLeft = 2;
                s.stateTimer = 0.65;
                s.alert = 'Spark ส้ม 2 จังหวะ! เตรียม Guard/Parry!';
                sfx.warnAmber();
              }
            }
          } else if (s.bossState === 'AMBER_COMBO') {
            if (s.stateTimer <= 0) {
              if (Math.hypot(s.px - s.bx, s.pz - s.bz) <= 4.1 && s.py < 1.5 && s.invuln <= 0) {
                const parryWin = tier >= 4 || isTut ? 420 : 280;
                if (s.guardActive && performance.now() - s.guardAt <= parryWin) {
                  s.charge = Math.min(200, s.charge + 38);
                  s.stagger = Math.min(100, s.stagger + 35);
                  s.pendingSparks.push({ x: s.px, y: 1.2, z: s.pz, color: 0xfacc15, count: 16 });
                  shockwaves.spawn(s.px, 0.12, s.pz, 0xfacc15, 4.0);
                  if (isTut) {
                    setDrills((d) => (d.parryAmber ? d : { ...d, parryAmber: true }));
                  }
                  s.alert = 'PERFECT PARRY! (+38 Burst)';
                  sfx.parry();
                } else if (s.guardActive) {
                  s.hp = Math.max(0, s.hp - Math.round(7 * dmgMult));
                  sfx.hit();
                } else {
                  s.hp = Math.max(0, s.hp - Math.round(24 * dmgMult));
                  s.invuln = 0.42;
                  s.shake = Math.max(s.shake, 0.25);
                  sparks.burst(s.px, 1.0, s.pz, 0xef4444, 12);
                  sfx.hurt();
                }
              }
              s.comboHitsLeft -= 1;
              if (s.comboHitsLeft > 0) {
                s.stateTimer = 0.48;
                sfx.warnAmber();
                // Step forward toward player on hit 2
                s.bx += (dx / dist) * 1.4;
                s.bz += (dz / dist) * 1.4;
              } else {
                s.bossState = 'RECOVER';
                s.stateTimer = 0.72;
              }
            }
          } else if (s.bossState === 'CRIMSON_CHARGE') {
            if (s.stateTimer <= 0) {
              // Dash lunge toward player
              s.bx += (dx / dist) * Math.min(4.8, dist + 1.2);
              s.bz += (dz / dist) * Math.min(4.8, dist + 1.2);
              s.pendingSparks.push({ x: s.bx, y: 0.9, z: s.bz, color: 0xef4444, count: 14 });
              shockwaves.spawn(s.bx, 0.14, s.bz, 0xef4444, 4.6);
              s.shake = Math.max(s.shake, 0.28);
              if (Math.hypot(s.px - s.bx, s.pz - s.bz) <= 3.6 && s.invuln <= 0) {
                // Pierces Guard!
                const dmg = s.guardActive ? Math.round(32 * dmgMult) : Math.round(26 * dmgMult);
                s.hp = Math.max(0, s.hp - dmg);
                s.invuln = 0.55;
                s.alert = 'โดนท่าชาร์จสีแดงทะลุโล่! ต้องใช้ Dash หลบ!';
                sfx.hurt();
              } else {
                if (isTut) {
                  setDrills((d) => (d.dodgeRed ? d : { ...d, dodgeRed: true }));
                }
                sfx.slash();
              }
              s.bossState = 'RECOVER';
              s.stateTimer = 0.8;
            }
          } else if (s.bossState === 'LASER_SWEEP') {
            s.laserAngle += s.laserDir * 1.65 * dt;
            const lx = Math.sin(s.laserAngle);
            const lz = Math.cos(s.laserAngle);
            const relX = s.px - s.bx;
            const relZ = s.pz - s.bz;
            const proj = relX * lx + relZ * lz;
            const perp = Math.abs(relX * -lz + relZ * lx);
            if (proj > 0.5 && proj < 18 && perp < 0.75 && s.py < 1.35 && s.invuln <= 0) {
              s.hp = Math.max(0, s.hp - Math.round(22 * dmgMult));
              s.invuln = 0.52;
              s.shake = Math.max(s.shake, 0.3);
              sparks.burst(s.px, 1.0, s.pz, 0xef4444, 14);
              sfx.hurt();
            }
            if (s.stateTimer <= 0) {
              s.bossState = 'RECOVER';
              s.stateTimer = 0.65;
            }
          } else if (s.bossState === 'RECOVER') {
            if (s.stateTimer <= 0) {
              s.bossState = 'CHASE';
              s.stateTimer = phase === 3 ? 0.95 : 1.35;
            }
          }

          // Phase 2+: 5-way Crimson Bolt Volley with pre-shot cyan spark
          if (phase >= 2) {
            if (s.volleyWarn > 0) {
              s.volleyWarn -= dt;
              if (s.volleyWarn <= 0) {
                s.volleyCd = phase === 3 ? 2.1 : 3.0;
                const aim = Math.atan2(dx, dz);
                const bSpd = phase === 3 ? 11.0 : 9.0;
                for (const off of [-0.45, -0.22, 0, 0.22, 0.45]) {
                  const a = aim + off;
                  s.bolts.push({ x: s.bx, z: s.bz, vx: Math.sin(a) * bSpd, vz: Math.cos(a) * bSpd, life: 2.8 });
                }
              }
            } else {
              s.volleyCd -= dt;
              if (s.volleyCd <= 0) {
                s.volleyWarn = 0.48;
                sfx.warnShot();
              }
            }
          }

          // Shockwave Rings (Single in Phase 1-2, Double in Phase 3)
          s.ringCd -= dt;
          if (s.ringCd <= 0 && !s.ringA.active) {
            s.ringA = { active: true, r: 1.2, hit: false };
            if (phase === 3) {
              s.ringB = { active: true, r: 0.2, hit: false };
            }
            s.ringCd = phase === 3 ? 3.2 : 4.4;
            sfx.warnRed();
          }
          for (const ring of [s.ringA, s.ringB]) {
            if (!ring.active) continue;
            ring.r += (phase === 3 ? 8.2 : 6.6) * dt;
            if (ring.r >= 1.2) {
              const pd = Math.hypot(s.px - s.bx, s.pz - s.bz);
              if (!ring.hit && Math.abs(pd - ring.r) < 0.78 && s.py < 0.92 && s.invuln <= 0) {
                ring.hit = true;
                s.hp = Math.max(0, s.hp - Math.round(20 * dmgMult));
                s.invuln = 0.45;
                s.shake = Math.max(s.shake, 0.25);
                sparks.burst(s.px, 0.7, s.pz, 0xef4444, 12);
                sfx.hurt();
              }
            }
            if (ring.r > ARENA_R + 1.2) ring.active = false;
          }

          // Phase 2+: Twin/Triple Meteor Slam
          if (phase >= 2) {
            s.meteorCd -= dt;
            if (s.meteorCd <= 0 && s.bossState !== 'METEOR_WARN') {
              const count = phase === 3 ? 3 : 2;
              s.meteors = [{ x: s.px, z: s.pz }];
              for (let m = 1; m < count; m++) {
                const ang = Math.random() * Math.PI * 2;
                const rad = 3.2 + Math.random() * 4.5;
                s.meteors.push({ x: s.px + Math.cos(ang) * rad, z: s.pz + Math.sin(ang) * rad });
              }
              s.bossState = 'METEOR_WARN';
              s.stateTimer = 1.35;
              s.meteorCd = phase === 3 ? 4.0 : 5.4;
              s.alert = `Meteor ${count} จุด! Dash ออกนอกวงแดง!`;
              sfx.warnRed();
            }
            if (s.bossState === 'METEOR_WARN' && s.stateTimer <= 0) {
              s.meteorBeamTimer = 0.42;
              s.shake = Math.max(s.shake, 0.45);
              let gotHit = false;
              for (const m of s.meteors) {
                sparks.burst(m.x, 1.0, m.z, 0xf97316, 14);
                shockwaves.spawn(m.x, 0.12, m.z, 0xf97316, 4.2);
                if (Math.hypot(s.px - m.x, s.pz - m.z) < 2.6 && s.invuln <= 0) {
                  gotHit = true;
                }
              }
              if (gotHit) {
                s.hp = Math.max(0, s.hp - Math.round(30 * dmgMult));
                s.invuln = 0.6;
                sfx.hurt();
              } else {
                if (isTut) {
                  setDrills((d) => (d.dodgeRed ? d : { ...d, dodgeRed: true }));
                }
                sfx.breakStun();
              }
              s.bossState = 'CHASE';
              s.stateTimer = 1.0;
            }
          }
        }

        // Update bolts
        for (let i = s.bolts.length - 1; i >= 0; i--) {
          const b = s.bolts[i];
          b.x += b.vx * dt;
          b.z += b.vz * dt;
          b.life -= dt;
          if (Math.hypot(b.x - s.px, b.z - s.pz) < 0.82 && s.invuln <= 0) {
            if (s.guardActive) {
              s.hp = Math.max(0, s.hp - Math.round(5 * dmgMult));
              sfx.parry();
            } else {
              s.hp = Math.max(0, s.hp - Math.round(16 * dmgMult));
              s.invuln = 0.42;
              s.shake = Math.max(s.shake, 0.22);
              sparks.burst(s.px, 1.0, s.pz, 0xef4444, 10);
              sfx.hurt();
            }
            s.bolts.splice(i, 1);
            continue;
          }
          if (b.life <= 0 || Math.hypot(b.x, b.z) > ARENA_R + 2) s.bolts.splice(i, 1);
        }

        if (s.hp <= 0) {
          if (isTut) {
            s.hp = s.maxHp;
            s.invuln = 1.0;
            s.alert = 'โหมดฝึก: ฟื้นพลังเต็มอัตโนมัติ!';
          } else {
            s.status = 'LOST';
            setStatus('LOST');
            stopBgm();
          }
        }
      }

      // Sync Meshes
      playerMesh.position.set(s.px, s.py, s.pz);
      playerMesh.rotation.y = s.pYaw;
      (strikeArc.material as THREE.MeshBasicMaterial).opacity = s.atkFlash > 0 ? 0.92 : 0;
      guardSphere.visible = s.guardActive;

      boss.position.set(s.bx, s.stunTimer > 0 ? -0.35 : 0, s.bz);
      boss.rotation.y = s.bossState === 'LASER_SWEEP' ? s.laserAngle : s.bYaw;
      shieldSphere.visible = s.shielded;
      trimMat.emissive.setHex(
        s.bossState === 'CRIMSON_CHARGE'
          ? 0xef4444
          : s.bossState === 'AMBER_COMBO'
            ? 0xf59e0b
            : s.stunTimer > 0
              ? 0xfacc15
              : 0xea580c,
      );

      telegraphRing.visible = s.bossState === 'AMBER_COMBO' || s.bossState === 'CRIMSON_CHARGE';
      if (telegraphRing.visible) {
        telegraphRing.position.set(s.bx, 0.06, s.bz);
        telegraphMat.color.setHex(s.bossState === 'CRIMSON_CHARGE' ? 0xef4444 : 0xf59e0b);
      }

      if (s.bossState === 'AMBER_COMBO') {
        bossBeacon.show(s.bx, 3.65, s.bz, 0xf59e0b, 1 - Math.min(1, s.stateTimer / 0.65));
      } else if (s.bossState === 'CRIMSON_CHARGE') {
        bossBeacon.show(s.bx, 3.65, s.bz, 0xef4444, 1 - Math.min(1, s.stateTimer / 0.72));
      } else if (s.bossState === 'METEOR_WARN') {
        bossBeacon.show(s.bx, 3.85, s.bz, 0xef4444, 1 - Math.min(1, s.stateTimer / 1.35));
      } else {
        bossBeacon.hide();
      }
      if (s.volleyWarn > 0) {
        shotBeacon.show(s.bx, 2.35, s.bz, 0x38bdf8, 1 - s.volleyWarn / 0.48);
      } else {
        shotBeacon.hide();
      }

      laserBeam.visible = s.bossState === 'LASER_SWEEP';
      if (laserBeam.visible) {
        laserBeam.position.set(s.bx + Math.sin(s.laserAngle) * 9, 1.1, s.bz + Math.cos(s.laserAngle) * 9);
        laserBeam.rotation.y = s.laserAngle;
      }

      shockRingA.visible = s.ringA.active;
      if (s.ringA.active) {
        shockRingA.position.set(s.bx, 0.08, s.bz);
        shockRingA.scale.set(s.ringA.r, s.ringA.r, 1);
      }
      shockRingB.visible = s.ringB.active && s.ringB.r > 0.4;
      if (shockRingB.visible) {
        shockRingB.position.set(s.bx, 0.09, s.bz);
        shockRingB.scale.set(s.ringB.r, s.ringB.r, 1);
      }

      meteorMeshes.forEach((slot, idx) => {
        const m = s.meteors[idx];
        slot.zone.visible = s.bossState === 'METEOR_WARN' && Boolean(m);
        slot.pillar.visible = s.meteorBeamTimer > 0 && Boolean(m);
        if (m) {
          slot.zone.position.set(m.x, 0.06, m.z);
          slot.pillar.position.set(m.x, 8, m.z);
        }
      });

      boltMeshes.forEach((m, idx) => {
        const b = s.bolts[idx];
        if (b) {
          m.visible = true;
          m.position.set(b.x, 1.0, b.z);
        } else {
          m.visible = false;
        }
      });

      const sxOff = s.shake > 0 ? (Math.random() - 0.5) * 0.42 : 0;
      const syOff = s.shake > 0 ? (Math.random() - 0.5) * 0.28 : 0;
      _camPos.set(s.px + Math.sin(s.camAngle) * 11.8 + sxOff, 10.4 + syOff, s.pz + Math.cos(s.camAngle) * 11.8);
      camera.position.lerp(_camPos, 1 - Math.exp(-6.5 * dt));
      _camLook.set((s.px + s.bx) * 0.5, 1.25, (s.pz + s.bz) * 0.5);
      camera.lookAt(_camLook);

      renderFrame(camera);

      hudAccum += dt;
      if (hudAccum >= 0.08) {
        hudAccum = 0;
        const p = s.bossHp <= BOSS_HP_MAX * 0.35 ? 3 : s.bossHp <= BOSS_HP_MAX * 0.7 ? 2 : 1;
        setHud({
          hp: Math.ceil(s.hp),
          maxHp: s.maxHp,
          bossHp: Math.ceil(s.bossHp),
          charge: Math.floor(s.charge),
          stagger: Math.round(s.stagger),
          phase: p,
          alert: s.alert,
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
  }, []);

  return (
    <section aria-labelledby="stage10-title" className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ 10 จาก 10</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-emerald-400">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1 id="stage10-title" className="text-2xl font-bold tracking-tight text-white sm:text-3xl" style={{ textWrap: 'balance' }}>
          ด่านที่ 10 · Sovereign Apex
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300">
          ด่านสุดท้าย: ปัดป้องท่าสีส้ม กด <span className="font-semibold text-red-300">Dash หลบท่าพุ่งสีแดง</span> กระโดดข้ามเลเซอร์กวาด หลบวง Meteor 3 จุด และใช้ <span className="font-semibold text-orange-300">Burst (U)</span> พังโล่บอสทั้ง 3 เฟส
        </p>
      </div>

      <div className="space-y-4 rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6">
        <StageTutorialBar
          stageNumber={10}
          isTutorial={isTutorial}
          onToggleTutorial={handleToggleTutorial}
          tipText="เข้าโหมด Tutorial เพื่อฝึก Parry ท่าส้ม Dash หลบท่าแดง และกด Burst (U) พังโล่"
          drills={[
            { label: 'Parry ท่าสีส้ม 1 ครั้ง', done: drills.parryAmber },
            { label: 'Dash หลบท่าแดง/Meteor', done: drills.dodgeRed },
            { label: 'กดใช้ Burst (U) 1 ครั้ง', done: drills.useBurst },
          ]}
        />

        <div className="grid grid-cols-2 gap-2 rounded-lg border border-zinc-800 bg-[#080A0D] p-3 font-mono text-xs sm:grid-cols-6">
          <div className="tabular-nums text-emerald-300">HP: {hud.hp}/{hud.maxHp}</div>
          <div className="tabular-nums text-red-400">APEX: {hud.bossHp}/{BOSS_HP_MAX}</div>
          <div className="tabular-nums text-sky-300">BURST: {hud.charge}/200</div>
          <div className="tabular-nums text-amber-300">STAGGER: {hud.stagger}%</div>
          <div className="text-purple-300">PHASE {hud.phase}/3</div>
          <div className="col-span-2 truncate text-orange-300 sm:col-span-1">{hud.alert}</div>
        </div>

        <div
          className="relative h-[340px] sm:h-[430px] w-full overflow-hidden rounded-xl border border-zinc-800 bg-[#06090F] touch-none select-none"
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
          <div className="pointer-events-none absolute right-2.5 top-2.5 rounded bg-black/60 px-2 py-1 text-[10px] font-mono text-zinc-300">
            ลากจอเพื่อหมุนกล้อง · Q/E
          </div>
          {status !== 'PLAYING' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#06090F]/90 p-6 text-center">
              <p className="text-lg font-bold text-white">
                {status === 'WON' ? 'โค่น Sovereign Apex สำเร็จแล้ว!' : status === 'LOST' ? 'พลังชีวิตหมด ลองท้าชิงใหม่อีกครั้ง' : 'ศึกสุดท้าย 3 เฟส'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => startGame(false)}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                >
                  {status === 'READY' ? <Play className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
                  <span>{status === 'READY' ? 'เริ่มด่าน 10' : 'เล่นอีกครั้ง'}</span>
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
            label="เดินรอบทิศ (WASD)"
            accent="amber"
            onChange={(v) => { joyRef.current = v; }}
          />

          <div className="flex flex-1 min-w-[220px] flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setAutoCam((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono cursor-pointer ${
                  autoCam
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Auto-Cam: {autoCam ? 'ON' : 'OFF'}</span>
              </button>
              <div className="flex gap-1.5">
                <TouchActionButton
                  onHoldChange={(h) => { keysRef.current['KeyQ'] = h; }}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 cursor-pointer"
                >
                  ↺ Q
                </TouchActionButton>
                <TouchActionButton
                  onHoldChange={(h) => { keysRef.current['KeyE'] = h; }}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 cursor-pointer"
                >
                  E ↻
                </TouchActionButton>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <TouchActionButton
                onPress={triggerJump}
                className="inline-flex min-h-[48px] items-center justify-center gap-1 rounded-xl border border-amber-500/50 bg-amber-500/15 text-xs font-semibold text-amber-300 active:bg-amber-500/30 cursor-pointer"
              >
                <ArrowUp className="h-4 w-4" />
                <span>กระโดด (Space)</span>
              </TouchActionButton>
              <TouchActionButton
                onPress={triggerDash}
                className="inline-flex min-h-[48px] items-center justify-center gap-1 rounded-xl border border-sky-500/50 bg-sky-500/15 text-xs font-semibold text-sky-300 active:bg-sky-500/30 cursor-pointer"
              >
                <Zap className="h-4 w-4" />
                <span>Dash (Shift)</span>
              </TouchActionButton>
              <TouchActionButton
                onHoldChange={(h) => setGuard(h)}
                className="inline-flex min-h-[48px] items-center justify-center gap-1 rounded-xl border border-zinc-600 bg-zinc-800 text-xs font-semibold text-zinc-100 active:bg-zinc-700 cursor-pointer"
              >
                <Shield className="h-4 w-4" />
                <span>Guard/Parry (K)</span>
              </TouchActionButton>
              <TouchActionButton
                onPress={triggerAttack}
                className="inline-flex min-h-[48px] items-center justify-center gap-1 rounded-xl bg-emerald-500 text-xs font-bold text-zinc-950 active:bg-emerald-400 cursor-pointer"
              >
                <Sword className="h-4 w-4" />
                <span>โจมตี (J)</span>
              </TouchActionButton>
              <TouchActionButton
                disabled={hud.charge < 100}
                onPress={triggerBurst}
                className={`col-span-2 inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold ${
                  hud.charge >= 100
                    ? 'border-orange-400 bg-orange-500/25 text-orange-200 shadow-[0_0_16px_rgba(249,115,22,0.3)] cursor-pointer'
                    : 'border-zinc-800 bg-zinc-900/50 text-zinc-600 cursor-not-allowed'
                }`}
              >
                <Flame className="h-4 w-4" />
                <span>Burst พังโล่ (U · ใช้ 100 เกจ)</span>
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
          nextLabel="เปิดรับของขวัญปีใหม่"
          onSolved={onSolved}
          onGoNext={onGoNext}
        />
      </div>
    </section>
  );
}
