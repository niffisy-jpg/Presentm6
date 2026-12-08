import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertCircle,
  ArrowRight,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Layers,
  RotateCcw,
} from 'lucide-react';
import { decryptTextWithChain, normalizeAnswer, verifyAnswer } from '../utils/crypto';
import { DifficultyReducer } from './DifficultyReducer';

interface Stage4Game3DProps {
  stage4Hash: string;
  rewardCipher: string;
  priorAnswers: [string, string, string];
  isSolved: boolean;
  savedAnswer?: string;
  onSolved: (answer: string) => void;
  onGoNext: () => void;
}

const SEQUENCE_ORDER = ['TRIANGLE', 'DIAMOND', 'SPHERE', 'RING'] as const;
type BeaconId = (typeof SEQUENCE_ORDER)[number];

const BEACON_LABELS: Record<BeaconId, string> = {
  TRIANGLE: '▲ พีระมิดเขียว',
  DIAMOND: '◆ คริสตัลส้ม',
  SPHERE: '● แกนฟ้า',
  RING: '★ วงแหวนทอง',
};

function createCanvasPlateTexture(
  drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext('2d');
  if (ctx) drawFn(ctx, 512, 512);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function playSynthChime(freq: number, dur = 0.14) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
    window.setTimeout(() => void ctx.close(), (dur + 0.08) * 1000);
  } catch {
    // Ignore audio errors
  }
}

export function Stage4Game3D({
  stage4Hash,
  rewardCipher,
  priorAnswers,
  isSolved,
  savedAnswer,
  onSolved,
  onGoNext,
}: Stage4Game3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [assistTier, setAssistTier] = useState<0 | 1 | 2 | 3>(0);
  const [webglLost, setWebglLost] = useState<boolean>(false);
  const [exploded, setExploded] = useState<boolean>(false);
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(false);
  const [enteredSeq, setEnteredSeq] = useState<BeaconId[]>([]);
  const [vaultOpened, setVaultOpened] = useState<boolean>(isSolved);
  const [seqFeedback, setSeqFeedback] = useState<string>(
    'สำรวจใต้ฐาน Vault 3D เพื่อหาลำดับ แล้วเล็งจังหวะยิงผ่านโล่หมุนใส่เสาทั้ง 4',
  );

  const [answer, setAnswer] = useState<string>(savedAnswer ?? '');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const decryptedSecret = useMemo(() => {
    if (!vaultOpened) return '';
    return decryptTextWithChain(rewardCipher, priorAnswers);
  }, [vaultOpened, rewardCipher, priorAnswers]);

  const scrambledChips = useMemo(() => {
    if (!decryptedSecret) return [];
    const items = decryptedSecret.split('').map((ch, idx) => ({ pos: idx + 1, ch }));
    const evens = items.filter((it) => it.pos % 2 === 0).reverse();
    const odds = items.filter((it) => it.pos % 2 === 1);
    return [...evens, ...odds];
  }, [decryptedSecret]);

  const [peekingBase, setPeekingBase] = useState<boolean>(false);
  const assistRef = useRef(assistTier);
  assistRef.current = assistTier;
  const explodedRef = useRef(exploded);
  explodedRef.current = exploded;
  const vaultOpenedRef = useRef(vaultOpened);
  vaultOpenedRef.current = vaultOpened;
  const enteredSeqRef = useRef<BeaconId[]>(enteredSeq);
  enteredSeqRef.current = enteredSeq;
  const resetCamRef = useRef<(() => void) | null>(null);
  const peekBaseRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglLost(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => setWebglLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a0f);
    scene.fog = new THREE.FogExp2(0x070a0f, 0.042);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 80);
    camera.position.set(0, 2.6, 7.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 4.2;
    controls.maxDistance = 12;
    controls.minPolarAngle = 0.15;
    controls.maxPolarAngle = Math.PI - 0.12;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    resetCamRef.current = () => {
      camera.position.set(0, 2.6, 7.2);
      controls.target.set(0, 0, 0);
      controls.update();
      setPeekingBase(false);
    };

    peekBaseRef.current = () => {
      camera.position.set(0, -2.1, 3.25);
      controls.target.set(0, -1.05, 0);
      controls.update();
      setPeekingBase(true);
    };

    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x1e293b, 0.8);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1e0, 2.1);
    keyLight.position.set(4.5, 7, 5);
    keyLight.castShadow = !isSoftwareGl;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x22c55e, 1.1);
    rimLight.position.set(-5, 2, -5);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const disposables: Array<{ dispose: () => void }> = [];

    const floorGeo = new THREE.CircleGeometry(14, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b1017,
      roughness: 0.85,
      metalness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -2.42;
    scene.add(floorMesh);
    disposables.push(floorGeo, floorMat);

    const gridHelper = new THREE.GridHelper(22, 22, 0x22c55e, 0x17202b);
    gridHelper.position.y = -2.4;
    scene.add(gridHelper);

    // Central Composite Vault
    const vaultGroup = new THREE.Group();
    scene.add(vaultGroup);

    const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x18202c, metalness: 0.88, roughness: 0.26 });
    const accentTrimMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.45 });
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x22c55e,
      emissive: 0x14532d,
      emissiveIntensity: 0.9,
      metalness: 0.15,
      roughness: 0.12,
      clearcoat: 1.0,
    });
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.9, roughness: 0.2 });
    disposables.push(darkMetalMat, accentTrimMat, coreMat, ringMat);

    const coreGeo = new THREE.OctahedronGeometry(0.68, 0);
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    vaultGroup.add(coreMesh);
    disposables.push(coreGeo);

    const gimbal1Geo = new THREE.TorusGeometry(0.95, 0.045, 16, 48);
    const gimbal1 = new THREE.Mesh(gimbal1Geo, ringMat);
    const gimbal2 = new THREE.Mesh(gimbal1Geo, accentTrimMat);
    gimbal2.rotation.x = Math.PI / 2;
    vaultGroup.add(gimbal1, gimbal2);
    disposables.push(gimbal1Geo);

    const petalGeo = new THREE.BoxGeometry(0.95, 1.45, 0.22);
    const petalTrimGeo = new THREE.BoxGeometry(0.4, 1.1, 0.26);
    disposables.push(petalGeo, petalTrimGeo);

    const petals: Array<{ group: THREE.Group; baseDir: THREE.Vector3 }> = [];
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI * 2 * i) / 6;
      const pGroup = new THREE.Group();
      pGroup.add(
        new THREE.Mesh(petalGeo, darkMetalMat),
        new THREE.Mesh(petalTrimGeo, accentTrimMat),
      );
      const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
      pGroup.position.copy(dir).multiplyScalar(1.32);
      pGroup.lookAt(dir.clone().multiplyScalar(4));
      vaultGroup.add(pGroup);
      petals.push({ group: pGroup, baseDir: dir });
    }

    const bottomTex = createCanvasPlateTexture((ctx, w, h) => {
      ctx.fillStyle = '#090D12';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 8;
      ctx.strokeRect(18, 18, w - 36, h - 36);
      ctx.fillStyle = '#F97316';
      ctx.font = '700 26px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('BASE SEQUENCE CLUES', w / 2, 80);
      ctx.fillStyle = '#E4E4E7';
      ctx.font = '600 21px "IBM Plex Sans Thai", sans-serif';
      ctx.fillText('แก้สมการเพื่อเรียงลำดับเสา 1 → 4', w / 2, 128);
      ctx.textAlign = 'left';
      ctx.font = '600 24px "IBM Plex Sans Thai", "JetBrains Mono", monospace';
      ctx.fillStyle = '#FB923C';
      ctx.fillText('◆ สีส้ม   : ลำดับ = 10 ÷ 5', 74, 200);
      ctx.fillStyle = '#FACC15';
      ctx.fillText('★ สีทอง   : ลำดับ = 2²', 74, 260);
      ctx.fillStyle = '#4ADE80';
      ctx.fillText('▲ สีเขียว  : ลำดับ = 9 - 8', 74, 320);
      ctx.fillStyle = '#38BDF8';
      ctx.fillText('● สีฟ้า   : ลำดับ = จำนวนเฉพาะตัวที่ 2', 74, 380);
    }, maxAniso);
    disposables.push(bottomTex);

    const bottomPlateGeo = new THREE.CylinderGeometry(1.15, 1.15, 0.14, 32);
    const bottomPlateMat = new THREE.MeshStandardMaterial({
      map: bottomTex,
      emissive: 0x052e16,
      emissiveMap: bottomTex,
      emissiveIntensity: 0.45,
      roughness: 0.4,
    });
    const bottomDisc = new THREE.Mesh(bottomPlateGeo, [darkMetalMat, darkMetalMat, bottomPlateMat]);
    bottomDisc.position.y = -1.12;
    vaultGroup.add(bottomDisc);
    disposables.push(bottomPlateGeo, bottomPlateMat);

    const topCapGeo = new THREE.CylinderGeometry(0.95, 1.18, 0.22, 6);
    const topCap = new THREE.Mesh(topCapGeo, darkMetalMat);
    topCap.position.y = 1.05;
    vaultGroup.add(topCap);
    disposables.push(topCapGeo);

    const codeTex = createCanvasPlateTexture((ctx, w, h) => {
      ctx.fillStyle = '#04120B';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 10;
      ctx.strokeRect(20, 20, w - 40, h - 40);
      ctx.fillStyle = '#22C55E';
      ctx.font = '700 32px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('VAULT LOCKED', w / 2, 220);
    }, maxAniso);
    disposables.push(codeTex);

    const holoPlaneGeo = new THREE.PlaneGeometry(1.5, 0.75);
    const holoPlaneMat = new THREE.MeshBasicMaterial({
      map: codeTex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    const holoScreen = new THREE.Mesh(holoPlaneGeo, holoPlaneMat);
    holoScreen.position.y = 1.45;
    vaultGroup.add(holoScreen);
    disposables.push(holoPlaneGeo, holoPlaneMat);

    // 4 Floating Interactive Security Beacons + Orbiting Red Blocker Shields
    const beaconSpecs: Array<{
      id: BeaconId;
      pos: [number, number, number];
      color: number;
      geo: THREE.BufferGeometry;
    }> = [
      { id: 'TRIANGLE', pos: [-2.7, 0.4, 1.8], color: 0x22c55e, geo: new THREE.ConeGeometry(0.32, 0.62, 4) },
      { id: 'DIAMOND', pos: [2.7, 0.5, 1.8], color: 0xf97316, geo: new THREE.OctahedronGeometry(0.34, 0) },
      { id: 'SPHERE', pos: [2.6, 0.45, -2.0], color: 0x38bdf8, geo: new THREE.SphereGeometry(0.32, 24, 24) },
      { id: 'RING', pos: [-2.6, 0.55, -2.0], color: 0xfacc15, geo: new THREE.TorusKnotGeometry(0.22, 0.075, 48, 8) },
    ];

    const rayTargets: THREE.Mesh[] = [];
    const beaconVisuals: Map<
      BeaconId,
      {
        group: THREE.Group;
        mat: THREE.MeshStandardMaterial;
        shield: THREE.Mesh;
        hintHalo: THREE.Mesh;
        baseY: number;
      }
    > = new Map();

    const pedestalGeo = new THREE.CylinderGeometry(0.36, 0.44, 0.18, 16);
    const proxyGeo = new THREE.SphereGeometry(0.76, 12, 12);
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    const shieldGeo = new THREE.BoxGeometry(0.95, 0.85, 0.12);
    const shieldMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.72,
      roughness: 0.2,
    });
    const haloGeo = new THREE.TorusGeometry(0.55, 0.04, 12, 32);
    disposables.push(pedestalGeo, proxyGeo, proxyMat, shieldGeo, shieldMat, haloGeo);

    beaconSpecs.forEach((spec) => {
      const bGroup = new THREE.Group();
      bGroup.position.set(...spec.pos);

      const mat = new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: 0.35,
        metalness: 0.3,
        roughness: 0.25,
      });
      const crystal = new THREE.Mesh(spec.geo, mat);
      crystal.position.y = 0.28;

      const pedestal = new THREE.Mesh(pedestalGeo, darkMetalMat);
      pedestal.position.y = -0.25;

      const hitbox = new THREE.Mesh(proxyGeo, proxyMat);
      hitbox.layers.set(1);
      hitbox.userData.beaconId = spec.id;

      // Orbiting Red Firewall Blocker (intercepts raycast on layer 1 unless Tier 3!)
      const shield = new THREE.Mesh(shieldGeo, shieldMat);
      shield.position.set(0, 0.28, 0.85);
      shield.layers.set(1);
      shield.userData.isBlocker = true;

      const hintHaloMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, visible: false });
      const hintHalo = new THREE.Mesh(haloGeo, hintHaloMat);
      hintHalo.rotation.x = Math.PI / 2;
      hintHalo.position.y = -0.08;

      bGroup.add(crystal, pedestal, hitbox, shield, hintHalo);
      scene.add(bGroup);
      rayTargets.push(hitbox, shield);
      beaconVisuals.set(spec.id, { group: bGroup, mat, shield, hintHalo, baseY: spec.pos[1] });
      disposables.push(spec.geo, mat, hintHaloMat);
    });

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const moveDist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (moveDist > 18) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const activeTargets = assistRef.current >= 3
        ? rayTargets.filter((t) => !t.userData.isBlocker)
        : rayTargets;
      const hits = raycaster.intersectObjects(activeTargets, false);
      if (hits.length === 0) return;

      if (hits[0].object.userData.isBlocker) {
        setSeqFeedback('ติดโล่ป้องกันสีแดง! รอจังหวะโล่หมุนเปิดช่องหรือหมุนมุมกล้องหลบ');
        playSynthChime(140, 0.14);
        return;
      }

      const hitId = hits[0].object.userData.beaconId as BeaconId;
      if (!hitId || vaultOpenedRef.current) return;

      const cur = enteredSeqRef.current;
      const expectedNext = SEQUENCE_ORDER[cur.length];

      if (hitId === expectedNext) {
        const nextSeq = [...cur, hitId];
        setEnteredSeq(nextSeq);
        playSynthChime(520 + nextSeq.length * 140, 0.14);

        if (nextSeq.length === SEQUENCE_ORDER.length) {
          setVaultOpened(true);
          setSeqFeedback('เปิดตู้เซฟ 3D สำเร็จ! เรียงชิ้นส่วนรหัสด้านล่างตามลำดับ #1 → #N');
          playSynthChime(988, 0.32);

          const secret = decryptTextWithChain(rewardCipher, priorAnswers);
          const canvasEl = codeTex.image as HTMLCanvasElement;
          const ctx = canvasEl.getContext('2d');
          if (ctx && secret) {
            ctx.fillStyle = '#04120B';
            ctx.fillRect(0, 0, 512, 512);
            ctx.strokeStyle = '#22C55E';
            ctx.lineWidth = 12;
            ctx.strokeRect(20, 20, 472, 472);
            ctx.fillStyle = '#94A3B8';
            ctx.font = '600 26px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText('VAULT UNLOCKED', 256, 190);
            ctx.fillStyle = '#4ADE80';
            ctx.font = '700 34px "JetBrains Mono", monospace';
            ctx.fillText('READ CLUE CHIPS BELOW', 256, 280);
            codeTex.needsUpdate = true;
          }
        } else {
          setSeqFeedback(`เปิดเสา ${BEACON_LABELS[hitId]} สำเร็จ (${nextSeq.length}/4)`);
        }
      } else {
        setEnteredSeq([]);
        setSeqFeedback('ผิดลำดับ! รีเซ็ตเสาใหม่ — หมุนดูใต้ฐาน Vault 3D ก่อนนะ');
        playSynthChime(190, 0.22);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      if (!cr || cr.width === 0 || cr.height === 0) return;
      camera.aspect = cr.width / cr.height;
      camera.updateProjectionMatrix();
      renderer.setSize(cr.width, cr.height, false);
    });
    ro.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    const _targetPos = new THREE.Vector3();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const tier = assistRef.current;

      controls.update();
      coreMesh.rotation.y += delta * 0.7;
      coreMesh.rotation.x += delta * 0.35;
      gimbal1.rotation.z += delta * 0.9;
      gimbal2.rotation.y -= delta * 0.65;

      const openFactor = vaultOpenedRef.current
        ? 1.0
        : tier >= 2 || explodedRef.current
          ? 0.65
          : 0.0;
      const petalRadius = THREE.MathUtils.damp(
        petals[0].group.position.length(),
        1.32 + openFactor * 1.15,
        6,
        delta,
      );
      for (const p of petals) {
        _targetPos.copy(p.baseDir).multiplyScalar(petalRadius);
        p.group.position.copy(_targetPos);
      }

      topCap.position.y = THREE.MathUtils.damp(
        topCap.position.y,
        1.05 + openFactor * 1.25,
        6,
        delta,
      );

      bottomPlateMat.emissiveIntensity = tier >= 1 ? 1.45 : 0.45;
      holoPlaneMat.opacity = THREE.MathUtils.damp(
        holoPlaneMat.opacity,
        vaultOpenedRef.current ? 1.0 : 0.0,
        5,
        delta,
      );
      holoScreen.lookAt(camera.position);

      const activeSeq = enteredSeqRef.current;
      const expectedNext = SEQUENCE_ORDER[activeSeq.length];
      const shieldSpeed = tier >= 1 ? 1.1 : 2.3;

      beaconVisuals.forEach((b, id) => {
        b.group.position.y = b.baseY + Math.sin(elapsed * 2 + b.baseY) * 0.08;
        b.group.children[0].rotation.y += delta * 1.1;

        // Blocker Shield Orbit
        const ang = elapsed * shieldSpeed + b.baseY * 4;
        b.shield.visible = tier < 3 && !vaultOpenedRef.current;
        b.shield.position.set(Math.cos(ang) * 0.85, 0.28, Math.sin(ang) * 0.85);
        b.shield.lookAt(b.group.position.x, b.group.position.y + 0.28, b.group.position.z);

        // Next Beacon Hint Halo (Tier 2+)
        const haloMat = b.hintHalo.material as THREE.MeshBasicMaterial;
        haloMat.visible = tier >= 2 && !vaultOpenedRef.current && id === expectedNext;
        b.hintHalo.rotation.z += delta * 2;

        const isLit = vaultOpenedRef.current || activeSeq.includes(id);
        b.mat.emissiveIntensity = THREE.MathUtils.damp(
          b.mat.emissiveIntensity,
          isLit ? 1.65 : 0.3,
          8,
          delta,
        );
      });

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [priorAnswers, rewardCipher]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeAnswer(answer);
    if (!clean) {
      setErrorMsg('ยังไม่ได้กรอกรหัสเลย! หมุนดูใต้ฐาน Vault 3D แล้วแตะเสาทั้ง 4 ตามลำดับให้ถูก');
      return;
    }
    if (verifyAnswer(clean, stage4Hash)) {
      setErrorMsg('');
      onSolved(clean);
    } else {
      setErrorMsg('รหัสไม่ถูกต้อง! ต้องเปิดประตูนิรภัย 3D ให้ครบทั้ง 4 เสาเพื่ออ่านรหัสจริง');
    }
  };

  return (
    <section aria-labelledby="stage4-3d-title" className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ 4 จาก 8</span>
          <span aria-hidden="true">·</span>
          <span>เกม 3D Timing &amp; Spatial Vault · Three.js</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-medium">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1
          id="stage4-3d-title"
          className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
          style={{ textWrap: 'balance' }}
        >
          ตู้เซฟ 3 มิติและเสาพลังงาน (Spatial Vault 3D)
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
          หมุนกล้องหรือกดปุ่ม <span className="font-semibold text-emerald-300">ส่องใต้ฐาน</span> เพื่อแก้สมการหาลำดับ 1–4 จากนั้น{' '}
          <span className="font-semibold text-orange-300">เล็งจังหวะหลบโล่สีแดงที่หมุนบังเสา</span>{' '}
          แล้วแตะเปิดเสาทั้ง 4 ต้นให้ถูกลำดับ
        </p>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#080A0D] px-3.5 py-2.5 text-xs font-mono">
          <span className="text-zinc-200">{seqFeedback}</span>
          <span className="text-emerald-400 tabular-nums shrink-0">
            เปิดแล้ว {vaultOpened ? 4 : enteredSeq.length}/4
          </span>
        </div>

        <div className="relative h-[310px] w-full overflow-hidden rounded-lg border border-zinc-800 bg-[#070A0F] sm:h-[450px]">
          {webglLost ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center space-y-3">
              <Box className="h-10 w-10 text-orange-400" aria-hidden="true" />
              <p className="text-sm text-zinc-300">
                อุปกรณ์นี้ไม่สามารถเปิดใช้งาน WebGL 3D ได้ชั่วคราว ลองรีเฟรชหน้าเว็บ
              </p>
            </div>
          ) : (
            <div ref={mountRef} className="h-full w-full" />
          )}

          <div className="absolute bottom-3 left-1/2 z-10 flex w-[92%] max-w-lg -translate-x-1/2 flex-col items-center">
            <button
              type="button"
              onClick={() => setHudCollapsed((c) => !c)}
              className="mb-1 inline-flex items-center gap-1 rounded-t-md border border-b-0 border-zinc-700 bg-[#090B0E]/95 px-3 py-1 text-[11px] font-mono text-zinc-300 cursor-pointer"
            >
              {hudCollapsed ? (
                <>
                  <ChevronUp className="h-3 w-3" aria-hidden="true" />
                  <span>แสดงปุ่มควบคุม 3D</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  <span>ซ่อนปุ่มควบคุม</span>
                </>
              )}
            </button>

            {!hudCollapsed && (
              <div className="flex w-full flex-wrap items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-[#090B0E]/95 p-2.5">
                <button
                  type="button"
                  onClick={() => (peekingBase ? resetCamRef.current?.() : peekBaseRef.current?.())}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    peekingBase
                      ? 'border-orange-500 bg-orange-500/20 text-orange-300'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{peekingBase ? 'กลับมุมปกติ' : 'ส่องใต้ฐาน'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setExploded((v) => !v)}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    exploded
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{exploded ? 'ประกอบเกราะกลับ' : 'แยกชิ้นส่วน (X-Ray)'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => resetCamRef.current?.()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>รีเซ็ตมุมกล้อง</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {vaultOpened && decryptedSecret && (
          <div className="space-y-2.5 rounded-lg border border-emerald-500/50 bg-emerald-500/10 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-mono text-emerald-400">
                VAULT DECRYPTED · เรียงตัวอักษรตามเลข #1 → #{scrambledChips.length}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {scrambledChips.map((item) => (
                <span
                  key={item.pos}
                  className="rounded-md border border-emerald-500/40 bg-[#080A0D] px-2.5 py-1 font-mono text-sm text-emerald-300"
                >
                  <span className="text-zinc-400">#{item.pos}:</span> {item.ch}
                </span>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="border-t border-zinc-800/80 pt-5">
          <label htmlFor="stage4-3d-input" className="block text-sm font-medium text-zinc-200">
            กรอกรหัสที่ได้จากแกนกลางของ Vault 3D
          </label>
          <div className="mt-2.5 flex flex-col gap-3 sm:flex-row">
            <input
              id="stage4-3d-input"
              type="text"
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value.toUpperCase());
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="ปลดล็อก Vault 3D เพื่ออ่านรหัส..."
              autoComplete="off"
              spellCheck={false}
              className="min-h-[48px] flex-1 rounded-lg border border-zinc-700 bg-[#080A0D] px-4 py-2.5 font-mono text-base uppercase tracking-wider text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
            <button
              type="submit"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>ตรวจคำตอบ</span>
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          </div>

          {errorMsg && (
            <p role="alert" className="mt-3 flex items-center gap-2 text-sm text-orange-400">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </p>
          )}

          {isSolved && (
            <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2 text-sm font-medium text-emerald-300">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>เปิดห้องนิรภัย 3D สำเร็จ! ปลดล็อกด่านที่ 5 (DTMF Shooter 2D)</span>
              </div>
              <button
                type="button"
                onClick={onGoNext}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ไปด่านที่ 5 (2D)</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}
        </form>

        <DifficultyReducer
          currentTier={assistTier}
          onUnlockNextTier={(next) => setAssistTier(next)}
          tiers={[
            {
              level: 1,
              title: 'ขั้น 1 · ชะลอโล่ + ป้ายเรืองแสง',
              effectSummary: 'ลดความเร็วโล่หมุนลง 50% และเร่งแสงป้ายใต้ฐานให้เห็นชัด',
              hint: 'กดปุ่ม "ส่องใต้ฐาน" เพื่อดูสมการ — จำนวนเฉพาะ 2 ตัวแรกคือ 2 และ 3',
            },
            {
              level: 2,
              title: 'ขั้น 2 · วงแหวนชี้เป้าถัดไป',
              effectSummary: 'เปิดเกราะ X-Ray อัตโนมัติ พร้อมวงแหวนสีทองชี้เสาที่ต้องกดถัดไป',
              hint: 'หมุนกล้องหามุมว่างแล้วค่อยแตะเสาที่มีวงแหวนสีทองล้อมรอบ',
            },
            {
              level: 3,
              title: 'ขั้น 3 · ปิดโล่ป้องกันทั้งหมด',
              effectSummary: 'ถอดโล่หมุนสีแดงออกทั้งหมด พร้อมสรุปลำดับเสา 1-2-3-4 ด้านล่าง',
              hint: 'เมื่อได้ชิ้นส่วนรหัสแล้ว ให้เรียงตามหมายเลข #1 → #N ก่อนกรอกคำตอบ',
            },
          ]}
          assistContent={
            assistTier >= 3 ? (
              <div className="rounded-lg border border-zinc-800 bg-[#080A0D] p-3 font-mono text-xs text-emerald-300">
                ลำดับเสา: 1. ▲ พีระมิดเขียว → 2. ◆ คริสตัลส้ม → 3. ● แกนฟ้า → 4. ★ วงแหวนทอง
              </div>
            ) : undefined
          }
        />
      </div>
    </section>
  );
}
