import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertCircle,
  ArrowRight,
  Binary,
  Box,
  CheckCircle2,
  Heart,
  RotateCcw,
  Zap,
} from 'lucide-react';
import { normalizeAnswer, verifyAnswer } from '../utils/crypto';
import { DifficultyReducer } from './DifficultyReducer';

interface Stage6BinaryMatrixProps {
  stage6Hash: string;
  binaryRows: string[];
  isSolved: boolean;
  savedAnswer?: string;
  onSolved: (answer: string) => void;
  onGoNext: () => void;
}

const ARENA_HALF = 7.6;
const BIT_WEIGHTS = [128, 64, 32, 16, 8, 4, 2, 1];

function createCubeLetterTexture(letter: string, isGold: boolean, maxAnisotropy: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = isGold ? '#1A1405' : '#0B1218';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = isGold ? '#FACC15' : '#38BDF8';
    ctx.lineWidth = 14;
    ctx.strokeRect(12, 12, 232, 232);
    ctx.fillStyle = isGold ? '#FEF08A' : '#E0F2FE';
    ctx.font = '700 132px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, 128, 134);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function playSynthCue(ok: boolean) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = ok ? 'sine' : 'sawtooth';
    osc.frequency.value = ok ? 760 : 170;
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
    window.setTimeout(() => void ctx.close(), 210);
  } catch {
    // Ignore audio error
  }
}

export function Stage6BinaryMatrix({
  stage6Hash,
  binaryRows,
  isSolved,
  savedAnswer,
  onSolved,
  onGoNext,
}: Stage6BinaryMatrixProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const joyPadRef = useRef<HTMLDivElement | null>(null);

  const [assistTier, setAssistTier] = useState<0 | 1 | 2 | 3>(0);
  const [webglLost, setWebglLost] = useState<boolean>(false);
  const [gameStatus, setGameStatus] = useState<'READY' | 'PLAYING' | 'WON' | 'LOST'>('READY');
  const [waveIdx, setWaveIdx] = useState<number>(0);
  const [hpDisplay, setHpDisplay] = useState<number>(3);
  const [capturedChars, setCapturedChars] = useState<string[]>([]);
  const [dashReady, setDashReady] = useState<boolean>(true);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const [answer, setAnswer] = useState<string>(savedAnswer ?? '');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const assistRef = useRef(assistTier);
  assistRef.current = assistTier;

  const simRef = useRef({
    status: 'READY' as 'READY' | 'PLAYING' | 'WON' | 'LOST',
    px: 0,
    pz: 4.8,
    hp: 3,
    invuln: 0,
    dashTimer: 0,
    dashCd: 0,
    dirX: 0,
    dirZ: -1,
    wave: 0,
    captured: [] as string[],
    joyVec: { x: 0, y: 0 },
    keys: {} as Record<string, boolean>,
    rebuildWaveSignal: 0,
  });

  const triggerDash = useCallback(() => {
    const s = simRef.current;
    if (s.status === 'PLAYING' && s.dashCd <= 0) {
      s.dashTimer = 0.22;
      s.invuln = Math.max(s.invuln, 0.28);
      s.dashCd = 1.6;
      setDashReady(false);
    }
  }, []);

  const startGame = useCallback(() => {
    const s = simRef.current;
    const maxHp = assistRef.current >= 2 ? 5 : 3;
    s.status = 'PLAYING';
    s.px = 0;
    s.pz = 4.8;
    s.hp = maxHp;
    s.invuln = 0.8;
    s.dashTimer = 0;
    s.dashCd = 0;
    s.wave = 0;
    s.captured = [];
    s.rebuildWaveSignal += 1;
    setHpDisplay(maxHp);
    setWaveIdx(0);
    setCapturedChars([]);
    setDashReady(true);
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
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a0f);
    scene.fog = new THREE.FogExp2(0x070a0f, 0.036);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 80);
    camera.position.set(0, 10.5, 11.8);
    camera.lookAt(0, 0.5, -1);

    const hemi = new THREE.HemisphereLight(0x7dd3fc, 0x1e293b, 0.85);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.9);
    keyLight.position.set(5, 12, 7);
    scene.add(keyLight);
    const emeraldRim = new THREE.DirectionalLight(0x22c55e, 1.2);
    emeraldRim.position.set(-6, 4, -8);
    scene.add(emeraldRim);

    // Arena Floor & Grid
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA_HALF * 2.1, ARENA_HALF * 2.1),
      new THREE.MeshStandardMaterial({ color: 0x0b0f15, roughness: 0.78, metalness: 0.25 }),
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    scene.add(new THREE.GridHelper(ARENA_HALF * 2, 16, 0x22c55e, 0x16202b));

    // Arena Frame Rails
    const railMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 });
    const railGeoH = new THREE.BoxGeometry(ARENA_HALF * 2 + 0.4, 0.35, 0.3);
    const railGeoV = new THREE.BoxGeometry(0.3, 0.35, ARENA_HALF * 2 + 0.4);
    const rN = new THREE.Mesh(railGeoH, railMat); rN.position.set(0, 0.17, -ARENA_HALF);
    const rS = new THREE.Mesh(railGeoH, railMat); rS.position.set(0, 0.17, ARENA_HALF);
    const rW = new THREE.Mesh(railGeoV, railMat); rW.position.set(-ARENA_HALF, 0.17, 0);
    const rE = new THREE.Mesh(railGeoV, railMat); rE.position.set(ARENA_HALF, 0.17, 0);
    scene.add(rN, rS, rW, rE);

    // Back 3D Holographic 8-Bit LED Wall
    const ledGroup = new THREE.Group();
    ledGroup.position.set(0, 1.65, -ARENA_HALF + 0.3);
    scene.add(ledGroup);

    const backingWall = new THREE.Mesh(
      new THREE.BoxGeometry(11.6, 2.2, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x101620, metalness: 0.85, roughness: 0.35 }),
    );
    ledGroup.add(backingWall);

    const ledModules: THREE.Mesh[] = [];
    const ledGeo = new THREE.BoxGeometry(1.05, 1.25, 0.35);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x052e16,
        emissiveIntensity: 0.15,
        roughness: 0.25,
      });
      const bulb = new THREE.Mesh(ledGeo, mat);
      bulb.position.set(-4.55 + i * 1.3, 0, 0.2);
      ledGroup.add(bulb);
      ledModules.push(bulb);
    }

    // Composite Hover-Rover (Player)
    const rover = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x14532d,
      emissiveIntensity: 0.65,
      metalness: 0.72,
      roughness: 0.25,
    });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 1.1), hullMat);
    hull.position.y = 0.45;
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.24, 0.52),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.15 }),
    );
    canopy.position.set(0, 0.68, -0.08);
    const hoverRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.06, 12, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    hoverRing.rotation.x = Math.PI / 2;
    hoverRing.position.y = 0.22;
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
    );
    beacon.position.set(0, 0.9, 0);
    rover.add(hull, canopy, hoverRing, beacon);
    rover.position.set(0, 0, 4.8);
    scene.add(rover);

    // 2 Sweeping 3D Red Laser Beams
    const laserMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const laser1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, ARENA_HALF * 1.9, 12), laserMat);
    laser1.rotation.z = Math.PI / 2;
    laser1.position.set(0, 0.48, -1.2);
    const laser2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, ARENA_HALF * 1.9, 12), laserMat);
    laser2.rotation.x = Math.PI / 2;
    laser2.position.set(0, 0.48, 0);
    scene.add(laser1, laser2);

    // Floating 3D Letter Cubes Container
    interface CubeItem {
      group: THREE.Group;
      char: string;
      isTarget: boolean;
      tex: THREE.CanvasTexture;
      mat: THREE.MeshStandardMaterial;
    }
    const cubesGroup = new THREE.Group();
    scene.add(cubesGroup);
    let activeCubes: CubeItem[] = [];
    const cubeGeo = new THREE.BoxGeometry(0.95, 0.95, 0.95);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const clearCubes = () => {
      for (const c of activeCubes) {
        cubesGroup.remove(c.group);
        c.mat.dispose();
        c.tex.dispose();
      }
      activeCubes = [];
    };

    const buildWaveEntities = (wIdx: number, tier: number) => {
      clearCubes();
      const bits = binaryRows[wIdx] ?? '01000001';
      // Update 3D LED Wall
      for (let i = 0; i < 8; i++) {
        const on = bits[i] === '1';
        const mat = ledModules[i].material as THREE.MeshStandardMaterial;
        mat.color.setHex(on ? 0x4ade80 : 0x18202c);
        mat.emissive.setHex(on ? 0x22c55e : 0x090d14);
        mat.emissiveIntensity = on ? 1.45 : 0.1;
        ledModules[i].position.z = on ? 0.34 : 0.16;
      }

      const targetCode = parseInt(bits, 2);
      const targetChar = String.fromCharCode(targetCode);
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').filter((c) => c !== targetChar);
      for (let i = alphabet.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [alphabet[i], alphabet[j]] = [alphabet[j], alphabet[i]];
      }
      const decoyCount = tier >= 2 ? 1 : 3;
      const chars = [targetChar, ...alphabet.slice(0, decoyCount)];
      for (let i = chars.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [chars[i], chars[j]] = [chars[j], chars[i]];
      }

      const positions: Array<[number, number]> =
        chars.length === 2
          ? [[-3.4, -2.1], [3.4, -2.1]]
          : [[-4.2, -2.8], [4.2, -2.8], [-3.8, 1.8], [3.8, 1.8]];

      chars.forEach((ch, idx) => {
        const isTarget = ch === targetChar;
        const tex = createCubeLetterTexture(ch, tier >= 3 && isTarget, maxAniso);
        const mat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.28,
          metalness: 0.35,
          emissive: tier >= 3 && isTarget ? 0x713f12 : 0x0c2438,
          emissiveIntensity: tier >= 3 && isTarget ? 0.7 : 0.3,
        });
        const g = new THREE.Group();
        const mesh = new THREE.Mesh(cubeGeo, mat);
        mesh.position.y = 0.75;
        g.add(mesh);
        const [cx, cz] = positions[idx];
        g.position.set(cx, 0, cz);
        cubesGroup.add(g);
        activeCubes.push({ group: g, char: ch, isTarget, tex, mat });
      });
    };

    buildWaveEntities(0, assistRef.current);

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) &&
        simRef.current.status === 'PLAYING'
      ) {
        e.preventDefault();
      }
      simRef.current.keys[e.code] = true;
      if (e.code === 'Space') triggerDash();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      simRef.current.keys[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      if (!cr || cr.width === 0 || cr.height === 0) return;
      renderer.setSize(cr.width, cr.height, false);
      camera.aspect = cr.width / cr.height;
      camera.updateProjectionMatrix();
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    let disposed = false;
    let frameId = 0;
    let lastBuiltSignal = -1;
    let lastTierSeen = assistRef.current;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        if (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const s = simRef.current;
      const tier = assistRef.current;

      if (s.rebuildWaveSignal !== lastBuiltSignal || tier !== lastTierSeen) {
        lastBuiltSignal = s.rebuildWaveSignal;
        lastTierSeen = tier;
        buildWaveEntities(s.wave, tier);
      }

      // Sweep lasers
      const laserSpeed = tier >= 1 ? 0.85 : 1.45;
      laser1.position.z = Math.sin(elapsed * laserSpeed) * 4.5;
      laser2.position.x = Math.cos(elapsed * laserSpeed * 0.9) * 4.8;
      laser1.visible = tier < 3;
      laser2.visible = tier < 3;

      // Rotate cubes
      activeCubes.forEach((c, idx) => {
        c.group.children[0].rotation.y += dt * 1.4;
        c.group.children[0].position.y = 0.72 + Math.sin(elapsed * 2.8 + idx) * 0.14;
      });

      if (s.status === 'PLAYING') {
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (s.dashCd > 0) {
          s.dashCd = Math.max(0, s.dashCd - dt);
          if (s.dashCd === 0) setDashReady(true);
        }

        let vx = s.joyVec.x;
        let vz = s.joyVec.y;
        if (s.keys.KeyW || s.keys.ArrowUp) vz -= 1;
        if (s.keys.KeyS || s.keys.ArrowDown) vz += 1;
        if (s.keys.KeyA || s.keys.ArrowLeft) vx -= 1;
        if (s.keys.KeyD || s.keys.ArrowRight) vx += 1;

        let spd = 5.4;
        if (s.dashTimer > 0) {
          s.dashTimer = Math.max(0, s.dashTimer - dt);
          vx = s.dirX;
          vz = s.dirZ;
          spd = 13.0;
        } else {
          const mag = Math.hypot(vx, vz);
          if (mag > 1) {
            vx /= mag;
            vz /= mag;
          }
          if (mag > 0.1) {
            s.dirX = vx / Math.max(1, mag);
            s.dirZ = vz / Math.max(1, mag);
          }
        }

        s.px = Math.max(-ARENA_HALF + 0.7, Math.min(ARENA_HALF - 0.7, s.px + vx * spd * dt));
        s.pz = Math.max(-ARENA_HALF + 1.1, Math.min(ARENA_HALF - 0.7, s.pz + vz * spd * dt));
        rover.position.set(s.px, Math.sin(elapsed * 5) * 0.05, s.pz);
        if (Math.hypot(vx, vz) > 0.1) {
          rover.rotation.y = Math.atan2(-vx, -vz);
        }
        hullMat.color.setHex(s.dashTimer > 0 ? 0xfacc15 : s.invuln > 0 ? 0x38bdf8 : 0x22c55e);

        // Laser hit check
        if (tier < 3 && s.invuln <= 0) {
          const hitL =
            Math.abs(s.pz - laser1.position.z) < 0.55 ||
            Math.abs(s.px - laser2.position.x) < 0.55;
          if (hitL) {
            s.hp -= 1;
            s.invuln = 1.15;
            playSynthCue(false);
            setHpDisplay(s.hp);
            if (s.hp <= 0) {
              s.status = 'LOST';
              setGameStatus('LOST');
            }
          }
        }

        // Cube capture check
        for (const c of activeCubes) {
          const dist = Math.hypot(s.px - c.group.position.x, s.pz - c.group.position.z);
          if (dist < 1.08) {
            if (c.isTarget) {
              playSynthCue(true);
              s.captured = [...s.captured, c.char];
              setCapturedChars([...s.captured]);
              if (s.wave + 1 >= binaryRows.length) {
                s.status = 'WON';
                setGameStatus('WON');
              } else {
                s.wave += 1;
                s.invuln = 0.7;
                setWaveIdx(s.wave);
                buildWaveEntities(s.wave, tier);
              }
            } else if (s.invuln <= 0 && tier < 3) {
              playSynthCue(false);
              s.hp -= 1;
              s.invuln = 1.15;
              setHpDisplay(s.hp);
              if (s.hp <= 0) {
                s.status = 'LOST';
                setGameStatus('LOST');
              }
            }
            break;
          }
        }
      }

      // Smooth camera follow
      camera.position.x = THREE.MathUtils.damp(camera.position.x, s.px * 0.35, 4, dt);
      camera.lookAt(s.px * 0.25, 0.4, -1.2);

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      ro.disconnect();
      clearCubes();
      cubeGeo.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [binaryRows, triggerDash]);

  const updateJoystick = (clientX: number, clientY: number) => {
    const pad = joyPadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const maxR = rect.width / 2 - 14;
    let dx = clientX - (rect.left + rect.width / 2);
    let dy = clientY - (rect.top + rect.height / 2);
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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeAnswer(answer);
    if (!clean) {
      setErrorMsg('ยังไม่ได้กรอกคำตอบเลย! ลองอ่านบิตจากกำแพง LED 3D แล้วพุ่งชนกล่องอักษร ASCII ดู');
      return;
    }
    if (verifyAnswer(clean, stage6Hash)) {
      setErrorMsg('');
      onSolved(clean);
    } else {
      setErrorMsg('ยังไม่ถูก! ลองเช็กบิตซ้ายไปขวา (128 → 1) ทีละไบต์อีกรอบนะ');
    }
  };

  const currentBits = binaryRows[waveIdx] ?? '01000001';
  const currentDecimal = parseInt(currentBits, 2);

  return (
    <section aria-labelledby="stage6-title" className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-emerald-400">ด่านที่ 6 จาก 8</span>
          <span aria-hidden="true">·</span>
          <span>เกม 3 มิติ Three.js · Matrix Hover-Rover 3D</span>
          {isSolved && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-medium">ผ่านด่านแล้ว</span>
            </>
          )}
        </div>
        <h1
          id="stage6-title"
          className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
          style={{ textWrap: 'balance' }}
        >
          ยานไบนารี 3 มิติ (Matrix Hover-Rover 3D)
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
          อ่านไฟ 8-Bit บนกำแพงโฮโลแกรม 3 มิติหลังสนาม แปลงเป็นเลข ASCII แล้วขับยาน Hover-Rover พุ่งชนกล่องตัวอักษรที่ถูกต้องให้ครบ{' '}
          <span className="font-mono font-semibold text-white">{binaryRows.length} ไบต์</span>{' '}
          (ใช้ Phase Dash พุ่งทะลุเลเซอร์แดงได้!)
        </p>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-5">
        {/* HUD Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] px-4 py-2.5 text-xs font-mono">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-zinc-200 tabular-nums">
              <Heart className="h-4 w-4 text-orange-400" aria-hidden="true" />
              เกราะ: {assistTier >= 3 ? 'อมตะ' : `${hpDisplay}/${assistTier >= 2 ? 5 : 3}`}
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-400 tabular-nums">
              <Binary className="h-4 w-4" aria-hidden="true" />
              ไบต์ที่: {Math.min(waveIdx + 1, binaryRows.length)}/{binaryRows.length}
            </span>
            {assistTier >= 3 && (
              <span className="text-orange-300 tabular-nums">ASCII = {currentDecimal}</span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {binaryRows.map((_, i) => (
              <span
                key={i}
                className={`flex h-6 w-6 items-center justify-center rounded border ${
                  capturedChars[i]
                    ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300 font-bold'
                    : i === waveIdx && gameStatus === 'PLAYING'
                      ? 'border-orange-400 bg-orange-500/15 text-orange-300'
                      : 'border-zinc-800 bg-[#0C0F14] text-zinc-600'
                }`}
              >
                {capturedChars[i] ?? '?'}
              </span>
            ))}
          </div>
        </div>

        {/* Crisp 8-Bulb LED HUD Readout (plus bit weights at Tier 1+) */}
        <div className="grid grid-cols-8 gap-1 rounded-lg border border-zinc-800 bg-[#080A0D] p-2.5 text-center font-mono text-[11px]">
          {BIT_WEIGHTS.map((w, i) => {
            const on = currentBits[i] === '1';
            return (
              <div key={w} className="flex flex-col items-center gap-1">
                <span
                  className={`h-3.5 w-3.5 rounded-full border ${
                    on
                      ? 'border-emerald-300 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]'
                      : 'border-zinc-700 bg-zinc-900'
                  }`}
                />
                {assistTier >= 1 ? (
                  <>
                    <div className="text-[10px] text-zinc-500">{w}</div>
                    <div className={on ? 'text-emerald-400 font-bold' : 'text-zinc-600'}>
                      {currentBits[i]}
                    </div>
                  </>
                ) : (
                  <div className="text-[10px] text-zinc-500">B{7 - i}</div>
                )}
              </div>
            );
          })}
        </div>

        {/* 3D Viewport */}
        <div className="relative overflow-hidden rounded-lg border border-zinc-800 bg-[#070A0F]">
          {webglLost ? (
            <div className="flex h-[260px] flex-col items-center justify-center gap-2 p-4 text-center text-sm text-zinc-300 sm:h-[400px] sm:p-6">
              <Box className="h-8 w-8 text-orange-400" aria-hidden="true" />
              <p>อุปกรณ์นี้ไม่สามารถเปิด WebGL 3D ได้ กรุณากดปุ่มลดความยากขั้น 3 เพื่อดูบิต 0/1 โดยตรง</p>
            </div>
          ) : (
            <div ref={mountRef} className="h-[260px] w-full sm:h-[400px]" />
          )}

          {!webglLost && gameStatus !== 'PLAYING' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-[#070A0F]/88 p-3 text-center sm:gap-3 sm:p-5">
              {gameStatus === 'READY' && (
                <>
                  <Binary className="hidden h-8 w-8 text-emerald-400 sm:block" aria-hidden="true" />
                  <h2 className="text-base font-bold text-white sm:text-lg">
                    พร้อมขับยาน Hover-Rover ในสนาม 3D หรือยัง?
                  </h2>
                  <p className="max-w-md text-xs text-zinc-300 sm:text-sm">
                    ไฟสว่างด้านหลังคือ <span className="font-mono text-emerald-400">1</span> · ดับคือ <span className="font-mono text-zinc-500">0</span> (จำง่ายๆ: A = 65 = 01000001) แปลงแล้วขับชนกล่องตัวอักษรนั้นเลย!
                  </p>
                  <button
                    type="button"
                    onClick={startGame}
                    className="min-h-[44px] rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    เริ่มภารกิจ 3D
                  </button>
                </>
              )}

              {gameStatus === 'LOST' && (
                <>
                  <h2 className="text-lg font-bold text-orange-400">ยานเสียหายหนักกลางสนาม!</h2>
                  <p className="text-xs text-zinc-300 sm:text-sm">
                    ใช้ Phase Dash ทะลุเลเซอร์ หรือกดลดระดับความยากด้านล่างได้นะ
                  </p>
                  <button
                    type="button"
                    onClick={startGame}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-orange-400 cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>เริ่มภารกิจใหม่</span>
                  </button>
                </>
              )}

              {gameStatus === 'WON' && (
                <>
                  <CheckCircle2 className="hidden h-9 w-9 text-emerald-400 sm:block" aria-hidden="true" />
                  <h2 className="text-base font-bold text-white sm:text-lg">รวบรวมรหัส ASCII ครบแล้ว!</h2>
                  <div className="flex flex-wrap justify-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3.5 py-2 font-mono text-sm font-bold text-emerald-300">
                    {capturedChars.map((c, idx) => (
                      <span key={idx} className="rounded border border-emerald-500/35 bg-[#080A0D] px-2 py-0.5">
                        #{idx + 1}: {c}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-zinc-300">นำตัวอักษรทั้ง {binaryRows.length} ตัวเรียงต่อกันแล้วพิมพ์ลงในช่องคำตอบ</p>
                  <button
                    type="button"
                    onClick={startGame}
                    className="min-h-[40px] rounded-lg border border-zinc-700 px-4 py-1.5 text-xs text-zinc-300 hover:text-white cursor-pointer"
                  >
                    เล่นอีกรอบ
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Mobile Joystick + Dash Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] p-3">
          <div className="flex items-center gap-3">
            <div
              ref={joyPadRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                updateJoystick(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (e.buttons > 0 || e.pressure > 0) updateJoystick(e.clientX, e.clientY);
              }}
              onPointerUp={resetJoystick}
              onPointerCancel={resetJoystick}
              onContextMenu={(e) => e.preventDefault()}
              style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
              className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full border border-zinc-700 bg-[#10141A] select-none"
            >
              <div
                style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
                className="h-9 w-9 rounded-full border border-emerald-400 bg-emerald-500/70"
              />
            </div>
            <div className="hidden text-xs text-zinc-400 sm:block">
              <div className="font-mono text-zinc-200">ลากจอยสติ๊ก / WASD</div>
              <div className="mt-0.5 text-[11px]">พุ่งชนกล่องอักษรให้ตรงกับไฟ 8-Bit</div>
            </div>
          </div>

          <button
            type="button"
            onClick={triggerDash}
            disabled={!dashReady || gameStatus !== 'PLAYING'}
            className={`inline-flex min-h-[52px] items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 sm:px-4 ${
              dashReady && gameStatus === 'PLAYING'
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 cursor-pointer'
                : 'border-zinc-800 bg-zinc-900 text-zinc-600 cursor-not-allowed'
            }`}
          >
            <Zap className="h-4 w-4" aria-hidden="true" />
            <span>PHASE BOOST (Space)</span>
          </button>
        </div>

        {/* Answer Submission Form */}
        <form onSubmit={handleSubmit} className="border-t border-zinc-800/80 pt-5">
          <label htmlFor="stage6-input" className="block text-sm font-medium text-zinc-200">
            กรอกข้อความ {binaryRows.length} ตัวอักษรจากสนาม 3D
          </label>
          <div className="mt-2.5 flex flex-col gap-3 sm:flex-row">
            <input
              id="stage6-input"
              type="text"
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value.toUpperCase());
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="กรอกคำภาษาอังกฤษตัวพิมพ์ใหญ่..."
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
                <span>ถอดรหัสไบนารีสำเร็จ! ปลดล็อกด่านที่ 7 (Cipher Flight 2D) แล้ว</span>
              </div>
              <button
                type="button"
                onClick={onGoNext}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ไปด่านที่ 7</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}
        </form>

        <DifficultyReducer
          currentTier={assistTier}
          onUnlockNextTier={(t) => setAssistTier(t)}
          tiers={[
            {
              level: 1,
              title: 'ขั้นที่ 1 · ชะลอเลเซอร์ + แถบน้ำหนักบิต',
              effectSummary: 'ลดความเร็วเลเซอร์ 3D ลง 40% + แสดงค่า 128..1 บนแถบหลอดไฟ',
              hint: 'ตัวอักษรใหญ่ A=65, B=66... ส่วนตัวเลข 0=48, 1=49... (บวกเลขตรงหลอดที่สว่าง)',
            },
            {
              level: 2,
              title: 'ขั้นที่ 2 · เกราะ 5 + ลดตัวเลือก',
              effectSummary: 'เพิ่มเกราะเป็น 5 และลดกล่องหลอกเหลือแค่ 1 กล่อง',
              hint: 'กด PHASE BOOST เพื่อพุ่งผ่านลำแสงเลเซอร์สีแดงได้โดยไม่เสียพลัง',
            },
            {
              level: 3,
              title: 'ขั้นที่ 3 · ปิดเลเซอร์ + แสดงเลข ASCII',
              effectSummary: 'ปิดเลเซอร์แดงทั้งหมด + บอกเลขฐาน 10 และไฮไลต์กล่องสีทอง',
              hint: 'ขับยานชนกล่องสีทองให้ครบทุกไบต์แล้วนำตัวอักษรมาเรียงต่อกัน',
            },
          ]}
          assistContent={
            assistTier >= 3 ? (
              <div className="grid gap-1.5 rounded-md border border-zinc-800 bg-[#080A0D] p-3 font-mono text-xs sm:grid-cols-2">
                {binaryRows.map((bits, idx) => (
                  <div key={idx} className="flex items-center justify-between px-2 py-0.5">
                    <span className="text-zinc-500">ไบต์ #{idx + 1}:</span>
                    <span className="tracking-widest text-emerald-400">
                      {bits} ({parseInt(bits, 2)})
                    </span>
                  </div>
                ))}
              </div>
            ) : undefined
          }
        />
      </div>
    </section>
  );
}
