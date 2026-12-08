import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import * as THREE from 'three';
import {
  AlertCircle,
  ArrowRight,
  Box,
  CheckCircle2,
  Download,
  Flashlight,
  Heart,
  RotateCcw,
} from 'lucide-react';
import { normalizeAnswer, verifyAnswer } from '../utils/crypto';
import { DifficultyReducer } from './DifficultyReducer';

interface Stage2StegoProps {
  stage2Hash: string;
  imageBase64: string;
  isSolved: boolean;
  savedAnswer?: string;
  onSolved: (answer: string) => void;
  onGoNext: () => void;
}

const ARENA_HALF = 8.2;

export function Stage2Stego({
  stage2Hash,
  imageBase64,
  isSolved,
  savedAnswer,
  onSolved,
  onGoNext,
}: Stage2StegoProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const joyPadRef = useRef<HTMLDivElement | null>(null);

  const [assistTier, setAssistTier] = useState<0 | 1 | 2 | 3>(0);
  const [webglLost, setWebglLost] = useState<boolean>(false);
  const [gameStatus, setGameStatus] = useState<'READY' | 'PLAYING' | 'LOST'>('READY');
  const [hpDisplay, setHpDisplay] = useState<number>(3);
  const [scanSignal, setScanSignal] = useState<number>(0);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [answer, setAnswer] = useState<string>(savedAnswer ?? '');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const assistRef = useRef(assistTier);
  assistRef.current = assistTier;

  const simRef = useRef({
    status: 'READY' as 'READY' | 'PLAYING' | 'LOST',
    hp: 3,
    invuln: 0,
    yaw: 0,
    turnDir: 0,
    droneX: 0,
    droneZ: 5.5,
    joyVec: { x: 0, y: 0 },
    keys: {} as Record<string, boolean>,
    resetSignal: 0,
  });

  const resetGame = useCallback(() => {
    const s = simRef.current;
    const maxHp = assistRef.current >= 2 ? 5 : 3;
    s.status = 'PLAYING';
    s.hp = maxHp;
    s.invuln = 0.8;
    s.droneX = 0;
    s.droneZ = 5.5;
    s.yaw = 0;
    s.resetSignal += 1;
    setHpDisplay(maxHp);
    setScanSignal(0);
    setGameStatus('PLAYING');
  }, []);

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

    const w = container.clientWidth || 640;
    const h = container.clientHeight || 400;
    renderer.setSize(w, h);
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
    scene.background = new THREE.Color(0x030406);
    scene.fog = new THREE.FogExp2(0x030406, 0.055);

    const camera = new THREE.PerspectiveCamera(58, w / h, 0.1, 60);
    const disposables: Array<{ dispose: () => void }> = [];

    // Dynamic ambient light controlled by Difficulty Tier 3 (Night-Vision)
    const hemi = new THREE.HemisphereLight(0x38bdf8, 0x090b0e, 0.22);
    scene.add(hemi);

    // Floor Grid
    const floorGeo = new THREE.PlaneGeometry(24, 24);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x070a0f,
      roughness: 0.9,
      metalness: 0.15,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);
    disposables.push(floorGeo, floorMat);

    const grid = new THREE.GridHelper(20, 20, 0x14532d, 0x0f172a);
    grid.position.y = 0.02;
    scene.add(grid);

    // Subtle emerald floor markers guiding toward North wall
    const markerGeo = new THREE.RingGeometry(0.14, 0.24, 3);
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    [-3.2, -0.4, 2.4].forEach((mz) => {
      const m = new THREE.Mesh(markerGeo, markerMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = Math.PI / 2;
      m.position.set(0, 0.03, mz);
      scene.add(m);
    });
    disposables.push(markerGeo, markerMat);

    // 4 Dark Obsidian Monolith Walls around Chamber
    const monolithMat = new THREE.MeshStandardMaterial({
      color: 0x0b0e14,
      roughness: 0.75,
      metalness: 0.25,
    });
    const monolithGeo = new THREE.BoxGeometry(5.6, 3.6, 0.45);
    disposables.push(monolithMat, monolithGeo);

    const wallSpecs: Array<{ pos: [number, number, number]; rotY: number }> = [
      { pos: [0, 1.8, -ARENA_HALF], rotY: 0 },
      { pos: [ARENA_HALF, 1.8, 0], rotY: -Math.PI / 2 },
      { pos: [-ARENA_HALF, 1.8, 0], rotY: Math.PI / 2 },
      { pos: [0, 1.8, ARENA_HALF], rotY: Math.PI },
    ];
    wallSpecs.forEach((ws) => {
      const mesh = new THREE.Mesh(monolithGeo, monolithMat);
      mesh.position.set(...ws.pos);
      mesh.rotation.y = ws.rotY;
      scene.add(mesh);
    });

    // Secret Stego Evidence CanvasTexture mounted on one dark wall (boosted via UV spotlight alignment!)
    const evCanvas = document.createElement('canvas');
    evCanvas.width = 800;
    evCanvas.height = 400;
    const evCtx = evCanvas.getContext('2d');
    const stegoImg = new Image();
    let imgLoaded = false;

    const secretTex = new THREE.CanvasTexture(evCanvas);
    secretTex.colorSpace = THREE.SRGBColorSpace;
    secretTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const secretMat = new THREE.MeshBasicMaterial({
      map: secretTex,
      transparent: true,
      opacity: 0.04,
    });
    const secretGeo = new THREE.PlaneGeometry(5.2, 2.6);
    const secretPlane = new THREE.Mesh(secretGeo, secretMat);
    // Secret Evidence sits on North Monolith (z = -ARENA_HALF + 0.26)
    secretPlane.position.set(0, 1.8, -ARENA_HALF + 0.26);
    scene.add(secretPlane);
    disposables.push(secretTex, secretMat, secretGeo);

    // Paint amplified fluorescent UV version onto evCanvas once image loads
    stegoImg.onload = () => {
      imgLoaded = true;
      if (!evCtx) return;
      evCtx.drawImage(stegoImg, 0, 0, 800, 400);
      const imgData = evCtx.getImageData(0, 0, 800, 400);
      const d = imgData.data;
      // Amplify #030303 pixels ONLY inside the 3D shader/opacity reveal (invisible until UV hits!)
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] > 1 || d[i + 1] > 1 || d[i + 2] > 1) {
          d[i] = 34;
          d[i + 1] = 245;
          d[i + 2] = 140;
          d[i + 3] = 255;
        } else {
          d[i] = 3;
          d[i + 1] = 5;
          d[i + 2] = 8;
          d[i + 3] = 255;
        }
      }
      evCtx.putImageData(imgData, 0, 0);
      secretTex.needsUpdate = true;
    };
    stegoImg.src = imageBase64;

    // Guide Beacon Pillar (visible only at Assist Tier 3)
    const guideGeo = new THREE.ConeGeometry(0.28, 0.7, 6);
    const guideMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, visible: false });
    const guideBeacon = new THREE.Mesh(guideGeo, guideMat);
    guideBeacon.position.set(0, 3.85, -ARENA_HALF + 0.6);
    guideBeacon.rotation.x = Math.PI;
    scene.add(guideBeacon);
    disposables.push(guideGeo, guideMat);

    // Composite 5-Part Player Scanner Drone
    const droneGroup = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.25 });
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x22c55e,
      emissiveIntensity: 1.4,
      roughness: 0.15,
    });
    const finMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
    const bodyGeo = new THREE.CylinderGeometry(0.42, 0.52, 0.34, 8);
    const domeGeo = new THREE.SphereGeometry(0.26, 16, 12);
    const finGeo = new THREE.BoxGeometry(1.15, 0.08, 0.28);
    const lensGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.22, 12);

    const droneBody = new THREE.Mesh(bodyGeo, hullMat);
    droneBody.position.y = 0.75;
    const droneDome = new THREE.Mesh(domeGeo, lensMat);
    droneDome.position.y = 0.96;
    const droneFin = new THREE.Mesh(finGeo, finMat);
    droneFin.position.y = 0.75;
    const droneLens = new THREE.Mesh(lensGeo, lensMat);
    droneLens.rotation.x = Math.PI / 2;
    droneLens.position.set(0, 0.76, -0.48);

    droneGroup.add(droneBody, droneDome, droneFin, droneLens);
    scene.add(droneGroup);
    disposables.push(hullMat, lensMat, finMat, bodyGeo, domeGeo, finGeo, lensGeo);

    // Attached 3D UV SpotLight
    const uvSpot = new THREE.SpotLight(0x4ade80, 14, 15, Math.PI / 5, 0.45, 1.2);
    uvSpot.position.set(0, 0.95, -0.4);
    const uvTarget = new THREE.Object3D();
    uvTarget.position.set(0, 1.4, -7.5);
    droneGroup.add(uvSpot, uvTarget);
    uvSpot.target = uvTarget;

    // 3 Red Hunter Patrol Orbs
    const hunterGeo = new THREE.OctahedronGeometry(0.45, 1);
    const hunterMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 1.2,
      roughness: 0.25,
    });
    const hunters = [
      { mesh: new THREE.Mesh(hunterGeo, hunterMat), cx: 0, cz: -3.2, rx: 5.5, rz: 1.8, phase: 0, sp: 1.35 },
      { mesh: new THREE.Mesh(hunterGeo, hunterMat), cx: -2.2, cz: 0.5, rx: 3.8, rz: 4.0, phase: 2.1, sp: -1.55 },
      { mesh: new THREE.Mesh(hunterGeo, hunterMat), cx: 2.2, cz: -1.5, rx: 4.0, rz: 3.8, phase: 4.2, sp: 1.7 },
    ];
    hunters.forEach((hn) => {
      hn.mesh.position.y = 0.85;
      scene.add(hn.mesh);
    });
    disposables.push(hunterGeo, hunterMat);

    // Drag to Rotate Drone & Camera Yaw (Works on Mobile Touch & Desktop Mouse)
    let dragging = false;
    let lastX = 0;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      simRef.current.yaw -= dx * 0.008;
    };
    const onUp = () => {
      dragging = false;
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const onKeyDown = (e: KeyboardEvent) => {
      simRef.current.keys[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      simRef.current.keys[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      if (!cr || cr.width === 0 || cr.height === 0) return;
      camera.aspect = cr.width / cr.height;
      camera.updateProjectionMatrix();
      renderer.setSize(cr.width, cr.height, false);
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    const _fwd = new THREE.Vector3();
    const _right = new THREE.Vector3();
    const _toWall = new THREE.Vector3();
    let disposed = false;
    let fid = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        fid = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        if (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) {
          fid = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          fid = window.setTimeout(cb, 80);
        }
      };
      fid = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const s = simRef.current;
      const tier = assistRef.current;

      if (s.status === 'PLAYING') {
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);

        if (s.keys['KeyQ'] || s.keys['ArrowLeft'] || s.turnDir < 0) s.yaw += 2.2 * dt;
        if (s.keys['KeyE'] || s.keys['ArrowRight'] || s.turnDir > 0) s.yaw -= 2.2 * dt;

        let forward = s.joyVec.y * -1;
        let strafe = s.joyVec.x;
        if (s.keys['KeyW'] || s.keys['ArrowUp']) forward += 1;
        if (s.keys['KeyS'] || s.keys['ArrowDown']) forward -= 1;
        if (s.keys['KeyA']) strafe -= 1;
        if (s.keys['KeyD']) strafe += 1;

        _fwd.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
        _right.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
        const spd = 4.8;
        s.droneX = THREE.MathUtils.clamp(
          s.droneX + (_fwd.x * forward + _right.x * strafe) * spd * dt,
          -ARENA_HALF + 1.1,
          ARENA_HALF - 1.1,
        );
        s.droneZ = THREE.MathUtils.clamp(
          s.droneZ + (_fwd.z * forward + _right.z * strafe) * spd * dt,
          -ARENA_HALF + 1.2,
          ARENA_HALF - 1.1,
        );
      }

      droneGroup.position.set(s.droneX, Math.sin(elapsed * 3) * 0.08, s.droneZ);
      droneGroup.rotation.y = s.yaw;

      // Apply Difficulty Modifiers to UV Spotlight & Night Vision
      uvSpot.angle = tier >= 1 ? Math.PI / 3 : Math.PI / 5.5;
      uvSpot.intensity = tier >= 1 ? 22 : 14;
      hemi.intensity = tier >= 3 ? 1.45 : 0.22;
      guideMat.visible = tier >= 3;
      guideBeacon.position.y = 3.85 + Math.sin(elapsed * 3) * 0.16;

      // Update Patrol Hunters & Collisions
      const hunterSpeedScale = tier >= 2 ? 0.55 : 1.0;
      hunters.forEach((hn) => {
        const ang = elapsed * hn.sp * hunterSpeedScale + hn.phase;
        hn.mesh.position.x = THREE.MathUtils.clamp(
          hn.cx + Math.cos(ang) * hn.rx,
          -ARENA_HALF + 0.9,
          ARENA_HALF - 0.9,
        );
        hn.mesh.position.z = THREE.MathUtils.clamp(
          hn.cz + Math.sin(ang) * hn.rz,
          -ARENA_HALF + 0.9,
          ARENA_HALF - 0.9,
        );
        hn.mesh.rotation.y += dt * 2.4;

        if (
          s.status === 'PLAYING' &&
          s.invuln <= 0 &&
          tier < 3 &&
          Math.hypot(hn.mesh.position.x - s.droneX, hn.mesh.position.z - s.droneZ) < 0.98
        ) {
          s.hp -= 1;
          s.invuln = 1.2;
          setHpDisplay(s.hp);
          if (s.hp <= 0) {
            s.status = 'LOST';
            setGameStatus('LOST');
          }
        }
      });

      // Compute UV Spotlight alignment against Secret North Monolith (0, 1.8, -ARENA_HALF)
      _toWall.set(0 - s.droneX, 0, -ARENA_HALF + 0.26 - s.droneZ);
      const distToSecret = _toWall.length();
      _toWall.normalize();
      _fwd.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
      const alignDot = _fwd.dot(_toWall);
      const maxRange = tier >= 1 ? 10.5 : 7.0;
      const minAlign = tier >= 1 ? 0.62 : 0.78;
      const revealStrength =
        tier >= 3
          ? 0.95
          : imgLoaded && distToSecret < maxRange && alignDot > minAlign
            ? THREE.MathUtils.clamp(((alignDot - minAlign) / (1 - minAlign)) * (1 - distToSecret / maxRange) * 2.2, 0.05, 1)
            : 0.04;

      secretMat.opacity = THREE.MathUtils.damp(secretMat.opacity, revealStrength, 8, dt);
      setScanSignal(Math.round(secretMat.opacity * 100));

      // Smooth Follow Camera Behind Drone (clamped inside chamber walls)
      const camBack = 3.8;
      const desiredCamX = THREE.MathUtils.clamp(
        s.droneX + Math.sin(s.yaw) * camBack,
        -ARENA_HALF + 0.65,
        ARENA_HALF - 0.65,
      );
      const desiredCamZ = THREE.MathUtils.clamp(
        s.droneZ + Math.cos(s.yaw) * camBack,
        -ARENA_HALF + 0.65,
        ARENA_HALF - 0.65,
      );
      camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamX, 8, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamZ, 8, dt);
      camera.position.y = 2.55;
      camera.lookAt(
        s.droneX - Math.sin(s.yaw) * 4.2,
        1.45,
        s.droneZ - Math.cos(s.yaw) * 4.2,
      );

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else fid = window.requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(fid);
      window.clearTimeout(fid);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [imageBase64]);

  const updateJoystick = (clientX: number, clientY: number) => {
    const pad = joyPadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width / 2 - 14;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    simRef.current.joyVec = { x: dx / maxR, y: dy / maxR };
  };

  const resetJoystick = () => {
    setJoyKnob({ x: 0, y: 0 });
    simRef.current.joyVec = { x: 0, y: 0 };
  };

  const handleDownloadEvidence = () => {
    const a = document.createElement('a');
    a.href = imageBase64;
    a.download = 'dark_layer_clue.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeAnswer(answer);
    if (!clean) {
      setErrorMsg('ยังไม่ได้กรอกรหัส ลองบังคับโดรน 3D ส่องไฟ UV หาผนังลับทางทิศเหนือก่อน');
      return;
    }
    if (verifyAnswer(clean, stage2Hash)) {
      setErrorMsg('');
      onSolved(clean);
    } else {
      setErrorMsg('รหัสยังไม่ถูก ลองส่องไฟ UV ไปที่ผนังทางทิศเหนือให้ข้อความชัดขึ้นแล้วตรวจดูใหม่');
    }
  };

  return (
    <section aria-labelledby="stage2-title" className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ 2 จาก 8</span>
          <span aria-hidden="true">·</span>
          <span>เกม 3D Stealth Flashlight · Dark Steganography</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-medium">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1
          id="stage2-title"
          className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
          style={{ textWrap: 'balance' }}
        >
          โดรนส่องไฟ UV ในห้องมืด 3 มิติ (Shadow UV 3D)
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
          รหัสสีดำเข้ม <span className="font-mono text-emerald-400">#030303</span> ถูกซ่อนอยู่บนผนังหินสีดำสนิทภายในห้อง 3D แห่งนี้ บังคับโดรนหลบลูกกลมสีแดงแล้วฉายไฟฉาย UV เข้าใส่ผนังลับให้ข้อความสว่างขึ้นมา
        </p>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] px-4 py-2.5 text-xs font-mono">
          <span className="inline-flex items-center gap-1.5 text-zinc-200 tabular-nums">
            <Heart className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />
            <span>เกราะ: {hpDisplay}/{assistTier >= 2 ? 5 : 3}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-300 tabular-nums">
            <Flashlight className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>ความเข้ม UV บนแผ่นลับ: {scanSignal}%</span>
          </span>
          {gameStatus === 'PLAYING' && (
            <button
              type="button"
              onClick={resetGame}
              className="inline-flex items-center gap-1 rounded border border-zinc-700 px-2.5 py-1 text-zinc-300 hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>เริ่มใหม่</span>
            </button>
          )}
        </div>

        {/* 3D Viewport */}
        <div className="relative h-[260px] w-full overflow-hidden rounded-lg border border-zinc-800 bg-[#030406] sm:h-[420px]">
          {webglLost ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center space-y-3">
              <Box className="h-10 w-10 text-orange-400" aria-hidden="true" />
              <p className="text-sm text-zinc-300">
                WebGL 3D หยุดทำงานชั่วคราว สามารถกดดาวน์โหลดไฟล์ PNG ด้านล่างไปเปิดดูแทนได้
              </p>
            </div>
          ) : (
            <div ref={mountRef} className="h-full w-full" />
          )}

          {gameStatus === 'READY' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-[#05070B]/90 p-4 text-center sm:gap-4 sm:p-6">
              <Flashlight className="hidden h-9 w-9 text-emerald-400 sm:block" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-base font-bold text-white sm:text-lg">เข้าสำรวจห้องมืด 3 มิติ</h2>
                <p className="max-w-md text-xs text-zinc-300">
                  ลากจอยสติ๊กซ้ายเดิน + ปัดนิ้วบนจอ 3D เพื่อหันทิศไฟฉาย UV
                </p>
              </div>
              <button
                type="button"
                onClick={resetGame}
                className="min-h-[44px] rounded-lg bg-emerald-500 px-6 py-2 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
              >
                เปิดไฟฉายเข้าห้อง 3D
              </button>
            </div>
          )}

          {gameStatus === 'LOST' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-[#05070B]/92 p-4 text-center sm:gap-4 sm:p-6">
              <div className="text-lg font-bold text-red-400 sm:text-xl">พลังเกราะโดรนหมดแล้ว</div>
              <p className="text-xs text-zinc-300">ลองใหม่หรือกดขอคำใบ้ / ลดความยากด้านล่างได้</p>
              <button
                type="button"
                onClick={resetGame}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-orange-500 px-5 py-2 text-sm font-semibold text-zinc-950 hover:bg-orange-400 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>เริ่มสแกนใหม่</span>
              </button>
            </div>
          )}
        </div>

        {/* Touch Joystick + Mobile Turn Buttons + PNG Download */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] p-3">
          <div className="flex items-center gap-3">
            <div
              ref={joyPadRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                updateJoystick(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (e.buttons > 0 || e.pressure > 0) {
                  updateJoystick(e.clientX, e.clientY);
                }
              }}
              onPointerUp={resetJoystick}
              onPointerCancel={resetJoystick}
              onContextMenu={(e) => e.preventDefault()}
              style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
              aria-label="จอยสติ๊กบังคับโดรน 3D"
              className="relative flex h-24 w-24 items-center justify-center rounded-full border border-zinc-700 bg-[#10141A] select-none cursor-grab active:cursor-grabbing"
            >
              <div
                className="h-9 w-9 rounded-full border border-emerald-300 bg-emerald-500/80 shadow"
                style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
              />
            </div>

            <div className="flex gap-1.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  simRef.current.turnDir = -1;
                }}
                onPointerUp={() => (simRef.current.turnDir = 0)}
                onPointerCancel={() => (simRef.current.turnDir = 0)}
                onPointerLeave={() => (simRef.current.turnDir = 0)}
                onContextMenu={(e) => e.preventDefault()}
                style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
                className="min-h-[48px] rounded-lg border border-zinc-700 bg-[#10141A] px-3 font-mono text-xs text-zinc-200 active:bg-emerald-500/20 select-none cursor-pointer"
              >
                ◀ หมุน
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  simRef.current.turnDir = 1;
                }}
                onPointerUp={() => (simRef.current.turnDir = 0)}
                onPointerCancel={() => (simRef.current.turnDir = 0)}
                onPointerLeave={() => (simRef.current.turnDir = 0)}
                onContextMenu={(e) => e.preventDefault()}
                style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
                className="min-h-[48px] rounded-lg border border-zinc-700 bg-[#10141A] px-3 font-mono text-xs text-zinc-200 active:bg-emerald-500/20 select-none cursor-pointer"
              >
                หมุน ▶
              </button>
            </div>

            <div className="hidden text-xs text-zinc-400 leading-relaxed lg:block">
              ลากจอยสติ๊กเดิน / ปุ่มหมุนหรือปัดจอ 3D<br />
              คีย์บอร์ด: <span className="font-mono text-zinc-200">WASD + Q/E</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadEvidence}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-emerald-500/60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>โหลดภาพต้นฉบับ PNG</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="border-t border-zinc-800/80 pt-5">
          <label htmlFor="stage2-input" className="block text-sm font-medium text-zinc-200">
            กรอกรหัสลับที่อ่านได้จากผนัง UV 3D
          </label>
          <div className="mt-2.5 flex flex-col gap-3 sm:flex-row">
            <input
              id="stage2-input"
              type="text"
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value.toUpperCase());
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="พิมพ์รหัสที่สแกนเจอ..."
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
                <span>สแกนห้องมืด 3D สำเร็จ! ปลดล็อกด่านที่ 3 (Core Breach 2D) แล้ว</span>
              </div>
              <button
                type="button"
                onClick={onGoNext}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ไปด่านที่ 3 (2D)</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}
        </form>

        <DifficultyReducer
          currentTier={assistTier}
          onUnlockNextTier={(next) => {
            setAssistTier(next);
            if (next === 2 && simRef.current.status === 'PLAYING') {
              simRef.current.hp = Math.min(5, simRef.current.hp + 2);
              setHpDisplay(simRef.current.hp);
            }
          }}
          tiers={[
            {
              level: 1,
              title: 'ขั้น 1 · ลำแสง UV กว้างขึ้น',
              effectSummary: 'เพิ่มระยะส่องและขยายมุมกรวยแสง UV กว้างขึ้น +50%',
              hint: 'เดินตามลูกศรสามเหลี่ยมสีเขียวบนพื้นตรงไปที่ผนังด้านทิศเหนือ',
            },
            {
              level: 2,
              title: 'ขั้น 2 · ชะลอโดรน +5 HP',
              effectSummary: 'ชะลอลูกกลมลาดตระเวนสีแดงลง 45% และเพิ่มเกราะเป็น 5 ช่อง',
              hint: 'บนมือถือใช้ปุ่ม "◀ หมุน" / "หมุน ▶" คู่กับจอยสติ๊กเพื่อเล็งผนังได้นิ่งขึ้น',
            },
            {
              level: 3,
              title: 'ขั้น 3 · โหมด Night-Vision',
              effectSummary: 'เปิดไฟสว่างทั้งห้อง + ปักเสาชี้เป้าผนังลับ + ไม่เสียพลังชีวิต',
              hint: 'นอกจากส่องในเกมแล้ว ยังกดโหลดไฟล์ PNG ไปปรับ Brightness/Contrast เพิ่มได้ด้วย',
            },
          ]}
        />
      </div>
    </section>
  );
}
