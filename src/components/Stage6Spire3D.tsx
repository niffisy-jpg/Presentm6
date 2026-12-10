import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowUp, BookOpen, Camera, Crosshair, Play, RotateCcw, Zap } from 'lucide-react';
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

const ARENA_R = 12.2;
const CRYSTAL_HP_MAX = 3;
const CORE_HP_MAX = 22;

const PLATFORMS: Array<{ x: number; z: number; r: number; y: number }> = [
  { x: -6.2, z: -6.2, r: 2.35, y: 1.9 },
  { x: 6.2, z: -6.2, r: 2.35, y: 1.9 },
  { x: -6.2, z: 6.2, r: 2.35, y: 1.9 },
  { x: 6.2, z: 6.2, r: 2.35, y: 1.9 },
];

const ASSIST_TIERS: [
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
  DifficultyTierSpec,
] = [
  { level: 1, title: 'ตัวช่วย 1 · เพิ่มเกราะ', effectSummary: 'เพิ่มพลังชีวิตเป็น 145', hint: 'เมื่อพื้นสว่างสีส้มเตือนให้รีบกระโดดขึ้นแท่นสูง 4 มุมภายใน 1.8 วินาที' },
  { level: 2, title: 'ตัวช่วย 2 · กระโดดสูงขึ้น', effectSummary: 'เพิ่มแรงกระโดดขึ้นแท่นสูงได้ง่าย', hint: 'ยิงทำลายคริสตัลส้ม 4 ชิ้น (ชิ้นละ 3 นัด) รอบหอคอยก่อน จึงจะยิงแกนกลางได้' },
  { level: 3, title: 'ตัวช่วย 3 · พื้นไฟฟ้าช้าลง', effectSummary: 'ยืดเวลาเตือนก่อนพื้นปล่อยไฟฟ้าเป็น 3 วินาที', hint: 'มีลำแสงหมุน 2 ชั้น: ชั้นล่างต้องกระโดดข้าม ชั้นบนจะกวาดคนที่ยืนบนแท่นสูง' },
  { level: 4, title: 'ตัวช่วย 4 · กระสุนติดตามเป้าหมาย', effectSummary: 'กระสุนเล็งเข้าหาคริสตัลได้แม่นยำขึ้น', hint: 'ลากนิ้วบนจอเพื่อหมุนกล้อง หรือเปิด Auto-Cam ให้กล้องตามทิศหอคอยให้อัตโนมัติ' },
  { level: 5, title: 'ตัวช่วย 5 · ป้องกันไฟฟ้ารั่ว', effectSummary: 'ลดความเสียหายจากพื้นไฟฟ้าลงครึ่งหนึ่งและยิงแรงขึ้น', hint: 'กดปุ่มยิงค้างไว้ได้เพื่อยิงรัวต่อเนื่องระหว่างกระโดดหลบลำแสง' },
];

const _camTarget = new THREE.Vector3();
const _camLook = new THREE.Vector3();

export function Stage6Spire3D({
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
  const [drills, setDrills] = useState({ jumpPlat: false, breakCrystal: false, hitCore: false });

  const [status, setStatus] = useState<'READY' | 'PLAYING' | 'LOST' | 'WON'>(isSolved ? 'WON' : 'READY');
  const [hud, setHud] = useState({ hp: 100, maxHp: 100, crystals: 4, coreHp: CORE_HP_MAX, floorState: 'SAFE' });

  const keysRef = useRef<Record<string, boolean>>({});
  const joyRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const fireHeldRef = useRef(false);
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
    hp: 100,
    maxHp: 100,
    invuln: 0,
    dashCd: 0,
    dashTimer: 0,
    fireCd: 0,
    turretCd: 2.0,
    turretWarn: 0,
    crystals: [CRYSTAL_HP_MAX, CRYSTAL_HP_MAX, CRYSTAL_HP_MAX, CRYSTAL_HP_MAX],
    coreHp: CORE_HP_MAX,
    orbitAngle: 0,
    beamAngle: 0,
    lowBeamAngle: 1.5,
    floorPhase: 'SAFE' as 'SAFE' | 'WARN' | 'SHOCK',
    floorTimer: 4.0,
    shots: [] as Array<{ x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number }>,
    foeBolts: [] as Array<{ x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number }>,
    pendingSparks: [] as Array<{ x: number; y: number; z: number; color: number; count: number }>,
    pendingShockwaves: [] as Array<{ x: number; y: number; z: number; color: number; maxScale?: number }>,
  });

  const revealedCode = decryptTextWithChain(rewardCipher, priorAnswers);

  const startGame = useCallback((tutMode = tutorialRef.current) => {
    setIsTutorial(tutMode);
    tutorialRef.current = tutMode;
    if (tutMode) {
      setDrills({ jumpPlat: false, breakCrystal: false, hitCore: false });
    }
    const maxHp = assistRef.current >= 1 ? 145 : 100;
    const s = simRef.current;
    s.status = 'PLAYING';
    s.px = 0;
    s.py = 0;
    s.pz = 9.2;
    s.vy = 0;
    s.grounded = true;
    s.camAngle = 0;
    s.shake = 0;
    s.hp = maxHp;
    s.maxHp = maxHp;
    s.invuln = 0;
    s.dashCd = 0;
    s.dashTimer = 0;
    s.fireCd = 0;
    s.turretCd = 1.9;
    s.turretWarn = 0;
    s.crystals = [CRYSTAL_HP_MAX, CRYSTAL_HP_MAX, CRYSTAL_HP_MAX, CRYSTAL_HP_MAX];
    s.coreHp = CORE_HP_MAX;
    s.floorPhase = 'SAFE';
    s.floorTimer = 3.8;
    s.shots = [];
    s.foeBolts = [];
    s.pendingSparks = [];
    s.pendingShockwaves = [];
    setStatus('PLAYING');
    startBgm(6);
  }, []);

  const handleToggleTutorial = useCallback(() => {
    const nextTut = !tutorialRef.current;
    startGame(nextTut);
  }, [startGame]);

  const triggerJump = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || !s.grounded) return;
    s.vy = assistRef.current >= 2 || tutorialRef.current ? 12.8 : 11.0;
    s.grounded = false;
    sfx.dash();
  }, []);

  const triggerDash = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.dashCd > 0) return;
    s.dashTimer = 0.22;
    s.dashCd = 0.6;
    s.invuln = Math.max(s.invuln, 0.3);
    s.pendingShockwaves.push({ x: s.px, y: s.py + 0.08, z: s.pz, color: 0x38bdf8, maxScale: 2.2 });
    sfx.dash();
  }, []);

  const triggerFire = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'PLAYING' || s.fireCd > 0) return;
    s.fireCd = 0.22;
    let tx = 0;
    let ty = 3.6;
    let tz = 0;
    let bestDist = Infinity;
    for (let i = 0; i < 4; i++) {
      if (s.crystals[i] <= 0) continue;
      const a = s.orbitAngle + (i * Math.PI) / 2;
      const cx = Math.cos(a) * 3.8;
      const cz = Math.sin(a) * 3.8;
      const d = Math.hypot(cx - s.px, cz - s.pz);
      if (d < bestDist) {
        bestDist = d;
        tx = cx;
        ty = 2.6;
        tz = cz;
      }
    }
    const dx = tx - s.px;
    const dy = ty - (s.py + 1.1);
    const dz = tz - s.pz;
    const len = Math.hypot(dx, dy, dz) || 1;
    const spd = 23;
    s.shots.push({
      x: s.px,
      y: s.py + 1.1,
      z: s.pz,
      vx: (dx / len) * spd,
      vy: (dy / len) * spd,
      vz: (dz / len) * spd,
      life: 1.5,
    });
    sfx.shoot();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (simRef.current.status !== 'PLAYING') return;
      if (e.code === 'Space') {
        e.preventDefault();
        triggerJump();
      } else if (e.code === 'KeyJ') {
        e.preventDefault();
        fireHeldRef.current = true;
        triggerFire();
      } else if (e.code === 'ShiftLeft' || e.code === 'KeyK') {
        e.preventDefault();
        triggerDash();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
      if (e.code === 'KeyJ') fireHeldRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [triggerDash, triggerFire, triggerJump]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { scene, renderer, isSoftwareGl, pmremEnvTex, renderFrame, resizeViewport, disposeComposer } =
      createStudioScene(container, 0x070b12, 24, 62, 0.48);
    const camera = new THREE.PerspectiveCamera(
      54,
      (container.clientWidth || 640) / (container.clientHeight || 400),
      0.1,
      110,
    );

    const floorTex = createArenaFloorTexture(renderer, '#38bdf8');
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7, metalness: 0.28 });
    const floorMesh = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_R, ARENA_R + 0.5, 0.4, 40), floorMat);
    floorMesh.position.y = -0.2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const scenery = addArenaScenery(scene, ARENA_R, 0x38bdf8);
    const sparks = createSparkPool(scene, 56);
    const shockwaves = createShockwavePool(scene, 10);
    const spireBeacon = createTelegraphBeacon(scene);

    const spireTex = createArmorPlateTextures(renderer, '#1e293b', '#38bdf8', 2);
    const shieldHexTex = createHexShieldTexture(renderer, '#f97316');

    const platMat = new THREE.MeshStandardMaterial({
      map: spireTex.map,
      bumpMap: spireTex.bumpMap,
      bumpScale: 0.04,
      roughnessMap: spireTex.roughnessMap,
      metalness: 0.72,
      roughness: 0.34,
    });
    const platRimMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.9 });
    PLATFORMS.forEach((p) => {
      const grp = new THREE.Group();
      const top = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r * 0.88, 0.35, 6), platMat);
      top.position.y = p.y - 0.175;
      top.receiveShadow = true;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, p.y - 0.35, 6), platMat);
      col.position.y = (p.y - 0.35) / 2;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(p.r, 0.09, 8, 24), platRimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = p.y;
      grp.add(top, col, rim);
      grp.position.set(p.x, 0, p.z);
      scene.add(grp);
    });

    // Central Spire Sentinel + Dual Rotating Laser Beams + Crown & Hex Barrier
    const spire = new THREE.Group();
    const spireMetal = new THREE.MeshStandardMaterial({
      map: spireTex.map,
      bumpMap: spireTex.bumpMap,
      bumpScale: 0.05,
      roughnessMap: spireTex.roughnessMap,
      metalness: 0.82,
      roughness: 0.3,
    });
    const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 1.4, 8), spireMetal);
    spireBase.position.y = 0.7;
    const spireCol = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.25, 2.2, 8), spireMetal);
    spireCol.position.y = 2.4;
    const collarRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.35, 0.08, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.0 }),
    );
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.y = 2.15;
    const coreMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.4 });
    const spireCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), coreMat);
    spireCore.position.y = 3.6;

    const coreShield = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.55, 2.0, 18, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 0.75,
        map: shieldHexTex,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    coreShield.position.y = 3.6;

    const beamMesh = new THREE.Mesh(
      new THREE.BoxGeometry(24, 0.28, 0.28),
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    );
    beamMesh.position.y = 2.25;

    const lowBeamMesh = new THREE.Mesh(
      new THREE.BoxGeometry(24, 0.24, 0.24),
      new THREE.MeshBasicMaterial({ color: 0xf97316 }),
    );
    lowBeamMesh.position.y = 0.68;

    spire.add(spireBase, spireCol, collarRing, spireCore, coreShield, beamMesh, lowBeamMesh);
    scene.add(spire);

    const crystalMeshes = Array.from({ length: 4 }, () => {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.68, 0),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.15 }),
      );
      scene.add(m);
      return m;
    });

    const playerMesh = buildStrikerUnit(0x22c55e, 0x38bdf8);
    scene.add(playerMesh);

    const shotGeo = new THREE.SphereGeometry(0.24, 8, 8);
    const shotMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const shotMeshes = Array.from({ length: 18 }, () => {
      const m = new THREE.Mesh(shotGeo, shotMat);
      m.visible = false;
      scene.add(m);
      return m;
    });

    const foeBoltMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0xef4444, emissiveIntensity: 1.25 });
    const foeBoltMeshes = Array.from({ length: 12 }, () => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), foeBoltMat);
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
      shieldHexTex.offset.y += 0.35 * dt;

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
        if (isTut && s.hp < s.maxHp) s.hp = Math.min(s.maxHp, s.hp + 8 * dt);
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (s.dashCd > 0) s.dashCd = Math.max(0, s.dashCd - dt);
        if (s.dashTimer > 0) s.dashTimer = Math.max(0, s.dashTimer - dt);
        if (s.fireCd > 0) s.fireCd = Math.max(0, s.fireCd - dt);

        if (fireHeldRef.current && s.fireCd <= 0) {
          triggerFire();
        }

        if (autoCamRef.current && !dragPtrRef.current && !keysRef.current['KeyQ'] && !keysRef.current['KeyE']) {
          const desiredCam = Math.atan2(s.px, s.pz);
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

        const moveSpd = s.dashTimer > 0 ? 16.0 : 7.0;
        if (Math.hypot(ix, iz) > 0.08) {
          const cos = Math.cos(s.camAngle);
          const sin = Math.sin(s.camAngle);
          const wx = ix * cos + iz * sin;
          const wz = -ix * sin + iz * cos;
          const len = Math.hypot(wx, wz) || 1;
          s.px += (wx / len) * moveSpd * dt;
          s.pz += (wz / len) * moveSpd * dt;
          s.pYaw = Math.atan2(wx, wz);
        } else if (s.dashTimer > 0) {
          s.px += Math.sin(s.pYaw) * moveSpd * dt;
          s.pz += Math.cos(s.pYaw) * moveSpd * dt;
        }

        const r = Math.hypot(s.px, s.pz);
        if (r > ARENA_R - 0.7) {
          s.px *= (ARENA_R - 0.7) / r;
          s.pz *= (ARENA_R - 0.7) / r;
        } else if (r < 2.2) {
          s.px = (s.px / (r || 1)) * 2.2;
          s.pz = (s.pz / (r || 1)) * 2.2;
        }

        let supportY = 0;
        for (const p of PLATFORMS) {
          if (Math.hypot(s.px - p.x, s.pz - p.z) <= p.r + 0.28 && s.py >= p.y - 0.45) {
            supportY = p.y;
            break;
          }
        }
        s.vy -= 26 * dt;
        s.py += s.vy * dt;
        if (s.py <= supportY) {
          s.py = supportY;
          s.vy = 0;
          s.grounded = true;
          if (supportY > 0 && isTut) {
            setDrills((d) => (d.jumpPlat ? d : { ...d, jumpPlat: true }));
          }
        } else {
          s.grounded = false;
        }

        // Floor hazard state machine
        s.floorTimer -= dt;
        if (s.floorTimer <= 0) {
          if (s.floorPhase === 'SAFE') {
            s.floorPhase = 'WARN';
            s.floorTimer = tier >= 3 || isTut ? 2.8 : 1.85;
            sfx.warnRed();
          } else if (s.floorPhase === 'WARN') {
            s.floorPhase = 'SHOCK';
            s.floorTimer = 2.4;
            shockwaves.spawn(0, 0.14, 0, 0xef4444, 14);
          } else {
            s.floorPhase = 'SAFE';
            s.floorTimer = tier >= 3 || isTut ? 4.8 : 3.2;
          }
        }

        if (s.floorPhase === 'SHOCK' && s.py < 0.35 && s.invuln <= 0) {
          const dmg = tier >= 5 || isTut ? 9 : 18;
          s.hp = Math.max(0, s.hp - dmg);
          s.invuln = 0.52;
          s.shake = Math.max(s.shake, 0.25);
          sparks.burst(s.px, 0.5, s.pz, 0xef4444, 12);
          sfx.hurt();
        }

        // Dual Rotating Laser Beams
        const crystalsLeft = s.crystals.filter((c) => c > 0).length;
        s.orbitAngle += (crystalsLeft <= 2 ? 1.15 : 0.88) * dt;
        s.beamAngle += (crystalsLeft === 0 ? 1.32 : 1.08) * dt;
        s.lowBeamAngle -= 0.92 * dt;

        if (s.invuln <= 0) {
          // High beam (sweeps platforms at y=2.25)
          if (s.py >= 1.5 && s.py <= 2.9) {
            const dirX = Math.cos(s.beamAngle);
            const dirZ = Math.sin(s.beamAngle);
            const perp = Math.abs(s.px * -dirZ + s.pz * dirX);
            if (perp < 0.65 && Math.hypot(s.px, s.pz) < 11.8) {
              s.hp = Math.max(0, s.hp - (isTut ? 9 : 18));
              s.invuln = 0.6;
              s.shake = Math.max(s.shake, 0.3);
              sparks.burst(s.px, s.py + 0.8, s.pz, 0xef4444, 12);
              sfx.hurt();
            }
          }
          // Low beam (jumpable at y=0.68)
          if (s.py < 1.15 && s.invuln <= 0) {
            const dirX = Math.cos(s.lowBeamAngle);
            const dirZ = Math.sin(s.lowBeamAngle);
            const perp = Math.abs(s.px * -dirZ + s.pz * dirX);
            if (perp < 0.62 && Math.hypot(s.px, s.pz) < 11.8) {
              s.hp = Math.max(0, s.hp - (isTut ? 8 : 16));
              s.invuln = 0.58;
              s.shake = Math.max(s.shake, 0.25);
              sparks.burst(s.px, 0.8, s.pz, 0xf97316, 12);
              sfx.hurt();
            }
          }
        }

        // Aimed spire turret bolts with pre-shot cyan spark
        if (s.turretWarn > 0) {
          s.turretWarn -= dt;
          if (s.turretWarn <= 0) {
            s.turretCd = (crystalsLeft === 0 ? 1.25 : 1.85) * (isTut ? 1.35 : 1);
            const dx = s.px;
            const dy = s.py + 0.9 - 3.6;
            const dz = s.pz;
            const d = Math.hypot(dx, dy, dz) || 1;
            const bSpd = crystalsLeft === 0 ? 11.2 : 9.2;
            s.foeBolts.push({ x: 0, y: 3.6, z: 0, vx: (dx / d) * bSpd, vy: (dy / d) * bSpd, vz: (dz / d) * bSpd, life: 2.5 });
          }
        } else {
          s.turretCd -= dt;
          if (s.turretCd <= 0) {
            s.turretWarn = 0.48;
            sfx.warnShot();
          }
        }

        for (let i = s.foeBolts.length - 1; i >= 0; i--) {
          const b = s.foeBolts[i];
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.z += b.vz * dt;
          b.life -= dt;
          if (Math.hypot(b.x - s.px, b.y - (s.py + 0.9), b.z - s.pz) < 0.85 && s.invuln <= 0) {
            s.hp = Math.max(0, s.hp - (isTut ? 7 : 14));
            s.invuln = 0.48;
            sparks.burst(s.px, s.py + 0.9, s.pz, 0xef4444, 10);
            sfx.hurt();
            s.foeBolts.splice(i, 1);
            continue;
          }
          if (b.life <= 0 || Math.hypot(b.x, b.z) > ARENA_R + 2) s.foeBolts.splice(i, 1);
        }

        // Player shots
        const hitRad = tier >= 4 || isTut ? 1.48 : 1.08;
        for (let i = s.shots.length - 1; i >= 0; i--) {
          const sh = s.shots[i];
          sh.x += sh.vx * dt;
          sh.y += sh.vy * dt;
          sh.z += sh.vz * dt;
          sh.life -= dt;
          let hit = false;
          for (let c = 0; c < 4; c++) {
            if (s.crystals[c] <= 0) continue;
            const a = s.orbitAngle + (c * Math.PI) / 2;
            const cx = Math.cos(a) * 3.8;
            const cz = Math.sin(a) * 3.8;
            if (Math.hypot(sh.x - cx, sh.y - 2.6, sh.z - cz) < hitRad) {
              s.crystals[c] -= 1;
              s.pendingSparks.push({ x: cx, y: 2.6, z: cz, color: 0xf97316, count: s.crystals[c] === 0 ? 16 : 6 });
              if (s.crystals[c] === 0) {
                sfx.breakStun();
                shockwaves.spawn(cx, 0.15, cz, 0xf97316, 4.0);
                if (isTut) {
                  setDrills((d) => (d.breakCrystal ? d : { ...d, breakCrystal: true }));
                }
              } else {
                sfx.hit();
              }
              s.shots.splice(i, 1);
              hit = true;
              break;
            }
          }
          if (hit) continue;
          if (crystalsLeft === 0 && Math.hypot(sh.x, sh.y - 3.6, sh.z) < 1.5) {
            s.coreHp = Math.max(0, s.coreHp - (tier >= 5 ? 2 : 1));
            s.pendingSparks.push({ x: 0, y: 3.6, z: 0, color: 0x34d399, count: 10 });
            if (isTut) {
              setDrills((d) => (d.hitCore ? d : { ...d, hitCore: true }));
            }
            sfx.hit();
            s.shots.splice(i, 1);
            if (s.coreHp <= 0) {
              if (isTut) {
                s.crystals = [CRYSTAL_HP_MAX, CRYSTAL_HP_MAX, CRYSTAL_HP_MAX, CRYSTAL_HP_MAX];
                s.coreHp = CORE_HP_MAX;
                shockwaves.spawn(0, 0.2, 0, 0x38bdf8, 7.0);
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
          if (sh.life <= 0) s.shots.splice(i, 1);
        }

        if (s.hp <= 0) {
          if (isTut) {
            s.hp = s.maxHp;
            s.invuln = 1.0;
          } else {
            s.status = 'LOST';
            setStatus('LOST');
            stopBgm();
          }
        }
      }

      // Visual sync
      playerMesh.position.set(s.px, s.py, s.pz);
      playerMesh.rotation.y = s.pYaw;

      if (s.floorPhase === 'WARN') {
        floorMat.emissive.setHex(0xd97706);
        floorMat.emissiveIntensity = 0.28 + Math.sin(now * 0.025) * 0.22;
        platRimMat.emissive.setHex(0x22c55e);
        platRimMat.emissiveIntensity = 1.5;
        spireBeacon.show(0, 5.1, 0, 0xef4444, 1 - s.floorTimer / (tier >= 3 || isTut ? 2.8 : 1.85));
      } else {
        if (s.turretWarn > 0) {
          spireBeacon.show(0, 4.6, 0, 0x38bdf8, 1 - s.turretWarn / 0.48);
        } else {
          spireBeacon.hide();
        }
        if (s.floorPhase === 'SHOCK') {
          floorMat.emissive.setHex(0xef4444);
          floorMat.emissiveIntensity = 0.72;
          platRimMat.emissive.setHex(0x38bdf8);
          platRimMat.emissiveIntensity = 1.2;
        } else {
          floorMat.emissive.setHex(0x000000);
          floorMat.emissiveIntensity = 0;
          platRimMat.emissive.setHex(0x0ea5e9);
          platRimMat.emissiveIntensity = 0.9;
        }
      }

      beamMesh.rotation.y = -s.beamAngle;
      lowBeamMesh.rotation.y = -s.lowBeamAngle;
      const crystalsLeft = s.crystals.filter((c) => c > 0).length;
      crystalMeshes.forEach((m, idx) => {
        const chp = s.crystals[idx];
        m.visible = chp > 0;
        if (chp > 0) {
          const sc = 0.65 + (chp / CRYSTAL_HP_MAX) * 0.45;
          m.scale.set(sc, sc, sc);
          const a = s.orbitAngle + (idx * Math.PI) / 2;
          m.position.set(Math.cos(a) * 3.8, 2.6 + Math.sin(now * 0.004 + idx) * 0.25, Math.sin(a) * 3.8);
          m.rotation.y += 2.3 * dt;
        }
      });
      coreShield.visible = crystalsLeft > 0;
      coreMat.emissiveIntensity = crystalsLeft === 0 ? 1.75 : 0.2;
      coreMat.color.setHex(crystalsLeft === 0 ? 0x22c55e : 0x475569);

      shotMeshes.forEach((m, idx) => {
        const sh = s.shots[idx];
        if (sh) {
          m.visible = true;
          m.position.set(sh.x, sh.y, sh.z);
        } else {
          m.visible = false;
        }
      });

      foeBoltMeshes.forEach((m, idx) => {
        const fb = s.foeBolts[idx];
        if (fb) {
          m.visible = true;
          m.position.set(fb.x, fb.y, fb.z);
        } else {
          m.visible = false;
        }
      });

      const sxOff = s.shake > 0 ? (Math.random() - 0.5) * 0.35 : 0;
      const syOff = s.shake > 0 ? (Math.random() - 0.5) * 0.25 : 0;
      _camTarget.set(
        s.px + Math.sin(s.camAngle) * 11.2 + sxOff,
        s.py + 9.4 + syOff,
        s.pz + Math.cos(s.camAngle) * 11.2,
      );
      camera.position.lerp(_camTarget, 1 - Math.exp(-6.5 * dt));
      _camLook.set(s.px * 0.45, s.py + 1.6, s.pz * 0.45);
      camera.lookAt(_camLook);

      renderFrame(camera);

      hudAccum += dt;
      if (hudAccum >= 0.08) {
        hudAccum = 0;
        setHud({
          hp: Math.ceil(s.hp),
          maxHp: s.maxHp,
          crystals: crystalsLeft,
          coreHp: s.coreHp,
          floorState: s.floorPhase,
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
  }, [triggerFire]);

  return (
    <section aria-labelledby="stage6-title" className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ 6 จาก 10</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-emerald-400">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1 id="stage6-title" className="text-2xl font-bold tracking-tight text-white sm:text-3xl" style={{ textWrap: 'balance' }}>
          ด่านที่ 6 · Spire Sentinel
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300">
          กระโดดขึ้นแท่นสูงเมื่อพื้นเตือนไฟฟ้ารั่ว หลบลำแสงหมุน 2 ระดับ และยิงทำลาย <span className="font-semibold text-orange-300">คริสตัลส้ม 4 ชิ้น</span> ก่อนปิดแกนกลางหอคอย
        </p>
      </div>

      <div className="space-y-4 rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6">
        <StageTutorialBar
          stageNumber={6}
          isTutorial={isTutorial}
          onToggleTutorial={handleToggleTutorial}
          tipText="เข้าโหมด Tutorial เพื่อฝึกกระโดดขึ้นแท่นสูงและทำลายคริสตัลรอบหอคอย"
          drills={[
            { label: 'กระโดดขึ้นแท่นสูง (Space)', done: drills.jumpPlat },
            { label: 'ยิงคริสตัลส้มแตก 1 ชิ้น', done: drills.breakCrystal },
            { label: 'ยิงแกนกลางหลังคริสตัลหมด', done: drills.hitCore },
          ]}
        />

        <div className="grid grid-cols-2 gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] p-3 font-mono text-xs sm:grid-cols-4">
          <div className="tabular-nums text-emerald-300">HP: {hud.hp}/{hud.maxHp}</div>
          <div className="tabular-nums text-orange-300">คริสตัล: {hud.crystals}/4</div>
          <div className="tabular-nums text-sky-300">CORE: {hud.coreHp}/{CORE_HP_MAX}</div>
          <div className={hud.floorState === 'SHOCK' ? 'text-red-400 font-bold' : hud.floorState === 'WARN' ? 'text-amber-300' : 'text-zinc-400'}>
            พื้น: {hud.floorState === 'SHOCK' ? 'ไฟฟ้าแรง!' : hud.floorState === 'WARN' ? 'กำลังชาร์จ!' : 'ปกติ'}
          </div>
        </div>

        <div
          className="relative h-[330px] sm:h-[420px] w-full overflow-hidden rounded-xl border border-zinc-800 bg-[#070B12] touch-none select-none"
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
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#070B12]/90 p-6 text-center">
              <p className="text-lg font-bold text-white">
                {status === 'WON' ? 'ทำลาย Spire Sentinel สำเร็จ!' : status === 'LOST' ? 'พลังชีวิตหมด ลองใหม่อีกครั้ง' : 'ปีนแท่นสูงพิชิตหอคอย 3D'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => startGame(false)}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                >
                  {status === 'READY' ? <Play className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
                  <span>{status === 'READY' ? 'เริ่มด่าน 6' : 'เล่นอีกครั้ง'}</span>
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
            accent="sky"
            onChange={(v) => { joyRef.current = v; }}
          />

          <div className="flex flex-1 min-w-[210px] flex-col gap-2.5">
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

            <div className="grid grid-cols-3 gap-2">
              <TouchActionButton
                onPress={triggerJump}
                className="inline-flex min-h-[56px] items-center justify-center gap-1 rounded-xl border border-amber-500/50 bg-amber-500/15 text-xs font-semibold text-amber-300 active:bg-amber-500/30 cursor-pointer"
              >
                <ArrowUp className="h-4 w-4" />
                <span>กระโดด</span>
              </TouchActionButton>
              <TouchActionButton
                onPress={triggerDash}
                className="inline-flex min-h-[56px] items-center justify-center gap-1 rounded-xl border border-sky-500/50 bg-sky-500/15 text-xs font-semibold text-sky-300 active:bg-sky-500/30 cursor-pointer"
              >
                <Zap className="h-4 w-4" />
                <span>Dash</span>
              </TouchActionButton>
              <TouchActionButton
                onPress={triggerFire}
                onHoldChange={(h) => { fireHeldRef.current = h; }}
                className="inline-flex min-h-[56px] items-center justify-center gap-1 rounded-xl bg-emerald-500 text-xs font-bold text-zinc-950 active:bg-emerald-400 cursor-pointer"
              >
                <Crosshair className="h-4 w-4" />
                <span>ยิงค้าง (J)</span>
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
          nextLabel="ไปด่านที่ 7"
          onSolved={onSolved}
          onGoNext={onGoNext}
        />
      </div>
    </section>
  );
}
