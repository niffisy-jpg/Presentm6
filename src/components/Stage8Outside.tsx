import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertCircle,
  ArrowRight,
  Box,
  Crosshair,
  Dna,
  Heart,
  Package,
  RotateCcw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { normalizeAnswer, verifyAnswer } from '../utils/crypto';
import { DifficultyReducer } from './DifficultyReducer';

interface Stage8OutsideProps {
  stage8Hash: string;
  isSolved: boolean;
  savedAnswer?: string;
  onSolved: (answer: string) => void;
  onGoVictory: () => void;
}

const ARENA_RADIUS = 8.4;
const CODONS = ['CCA', 'TAA', 'AAA', 'TGA', 'TTT', 'CTT', 'ATA'] as const;

function createCodonTexture(label: string, maxAnisotropy: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0B1218';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#22C55E';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.fillStyle = '#4ADE80';
    ctx.font = '700 62px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 66);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function playBossFx(freq: number, type: OscillatorType = 'triangle', dur = 0.14) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.11, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
    window.setTimeout(() => void ctx.close(), (dur + 0.07) * 1000);
  } catch {
    // Ignore audio error
  }
}

export function Stage8Outside({
  stage8Hash,
  isSolved,
  savedAnswer,
  onSolved,
  onGoVictory,
}: Stage8OutsideProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const joyPadRef = useRef<HTMLDivElement | null>(null);

  const [assistTier, setAssistTier] = useState<0 | 1 | 2 | 3>(0);
  const [webglLost, setWebglLost] = useState<boolean>(false);
  const [bossStatus, setBossStatus] = useState<'READY' | 'PLAYING' | 'DEFEATED' | 'LOST'>(
    isSolved ? 'DEFEATED' : 'READY',
  );
  const [hpDisplay, setHpDisplay] = useState<number>(3);
  const [destroyedCount, setDestroyedCount] = useState<number>(isSolved ? CODONS.length : 0);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [autoFire, setAutoFire] = useState<boolean>(false);

  const [answer, setAnswer] = useState<string>(savedAnswer ?? '');
  const [scratchpad, setScratchpad] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const assistRef = useRef(assistTier);
  assistRef.current = assistTier;
  const autoFireRef = useRef(autoFire);
  autoFireRef.current = autoFire;

  const simRef = useRef({
    status: (isSolved ? 'DEFEATED' : 'READY') as 'READY' | 'PLAYING' | 'DEFEATED' | 'LOST',
    px: 0,
    pz: 6.4,
    hp: 3,
    invuln: 0,
    jumpT: 0,
    fireCd: 0,
    firingHeld: false,
    joyVec: { x: 0, y: 0 },
    keys: {} as Record<string, boolean>,
    resetSignal: 0,
  });

  const triggerJump = useCallback(() => {
    const s = simRef.current;
    if (s.status === 'PLAYING' && s.jumpT <= 0) {
      s.jumpT = 0.56;
      playBossFx(480, 'sine', 0.1);
    }
  }, []);

  const startBoss = useCallback(() => {
    const s = simRef.current;
    const maxHp = assistRef.current >= 1 ? 5 : 3;
    s.status = 'PLAYING';
    s.px = 0;
    s.pz = 6.4;
    s.hp = maxHp;
    s.invuln = 0.8;
    s.jumpT = 0;
    s.fireCd = 0;
    s.resetSignal += 1;
    setHpDisplay(maxHp);
    setDestroyedCount(0);
    setBossStatus('PLAYING');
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
    scene.fog = new THREE.FogExp2(0x070a0f, 0.032);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 90);
    camera.position.set(0, 9.5, 13.5);
    camera.lookAt(0, 1.0, 0);

    scene.add(new THREE.HemisphereLight(0x7dd3fc, 0x1e293b, 0.85));
    const keyLight = new THREE.DirectionalLight(0xfff1e0, 2.0);
    keyLight.position.set(6, 12, 7);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x22c55e, 1.3);
    rimLight.position.set(-6, 4, -8);
    scene.add(rimLight);

    // Circular Tech Arena Floor
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 0.3, 0.35, 48),
      new THREE.MeshStandardMaterial({ color: 0x0b0f16, roughness: 0.75, metalness: 0.3 }),
    );
    floor.position.y = -0.18;
    scene.add(floor);
    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(ARENA_RADIUS, 0.09, 14, 64),
      new THREE.MeshBasicMaterial({ color: 0xf97316 }),
    );
    rimRing.rotation.x = Math.PI / 2;
    scene.add(rimRing);
    scene.add(new THREE.PolarGridHelper(ARENA_RADIUS, 12, 6, 64, 0x22c55e, 0x16202b));

    // Composite 3D Double-Helix DNA Bio-Core Boss
    const helixGroup = new THREE.Group();
    scene.add(helixGroup);
    const strandAMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x14532d,
      emissiveIntensity: 0.8,
      metalness: 0.6,
      roughness: 0.25,
    });
    const strandBMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.8,
      metalness: 0.6,
      roughness: 0.25,
    });
    const rungMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.3 });
    const baseGeo = new THREE.SphereGeometry(0.24, 16, 16);
    const rungGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.75, 8);

    for (let i = 0; i < 12; i++) {
      const y = 0.55 + i * 0.36;
      const ang = i * 0.55;
      const ax = Math.cos(ang) * 0.9;
      const az = Math.sin(ang) * 0.9;

      const sA = new THREE.Mesh(baseGeo, strandAMat);
      sA.position.set(ax, y, az);
      const sB = new THREE.Mesh(baseGeo, strandBMat);
      sB.position.set(-ax, y, -az);
      const rung = new THREE.Mesh(rungGeo, rungMat);
      rung.position.set(0, y, 0);
      rung.rotation.z = Math.PI / 2;
      rung.rotation.y = -ang;
      helixGroup.add(sA, sB, rung);
    }

    // Core Armored Gimbal Ring
    const shieldRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.08, 14, 48),
      new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.9, roughness: 0.2 }),
    );
    shieldRing.position.y = 2.1;
    helixGroup.add(shieldRing);

    // 5 Orbiting Codon Capacitors
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    interface CodonNode {
      group: THREE.Group;
      hp: number;
      alive: boolean;
      angleOffset: number;
      mat: THREE.MeshStandardMaterial;
      tex: THREE.CanvasTexture;
    }
    const codons: CodonNode[] = [];
    const capGeo = new THREE.BoxGeometry(0.95, 0.7, 0.95);
    const badgeGeo = new THREE.PlaneGeometry(1.1, 0.55);

    CODONS.forEach((label, idx) => {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x166534,
        emissiveIntensity: 0.6,
        metalness: 0.55,
        roughness: 0.25,
      });
      const cube = new THREE.Mesh(capGeo, mat);
      const tex = createCodonTexture(label, maxAniso);
      const badge = new THREE.Mesh(
        badgeGeo,
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }),
      );
      badge.position.y = 0.85;
      g.add(cube, badge);
      scene.add(g);
      codons.push({
        group: g,
        hp: 2,
        alive: !isSolved,
        angleOffset: (Math.PI * 2 * idx) / CODONS.length,
        mat,
        tex,
      });
      if (isSolved) g.visible = false;
    });

    // Composite Player Striker Drone
    const player = new THREE.Group();
    const pHullMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.65,
      metalness: 0.75,
      roughness: 0.22,
    });
    const pBody = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.25, 4), pHullMat);
    pBody.rotation.x = -Math.PI / 2;
    pBody.position.y = 0.52;
    const pHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.055, 12, 28),
      new THREE.MeshBasicMaterial({ color: 0x22c55e }),
    );
    pHalo.rotation.x = Math.PI / 2;
    pHalo.position.y = 0.22;
    player.add(pBody, pHalo);
    player.position.set(0, 0, 6.4);
    scene.add(player);

    // Expanding 3D Orange Shockwave Ring + 0.6s Telegraph Warning Ring
    const shockwave = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.12, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 }),
    );
    shockwave.rotation.x = Math.PI / 2;
    shockwave.position.y = 0.26;
    shockwave.visible = false;
    scene.add(shockwave);

    const warningRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.35, 0.06, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 }),
    );
    warningRing.rotation.x = Math.PI / 2;
    warningRing.position.y = 0.24;
    warningRing.visible = false;
    scene.add(warningRing);

    let waveRadius = 1.0;
    let waveCooldown = 1.6;

    // Player Plasma Bolts Pool
    interface Bolt {
      mesh: THREE.Mesh;
      vx: number;
      vz: number;
      life: number;
    }
    const bolts: Bolt[] = [];
    const boltGeo = new THREE.SphereGeometry(0.18, 10, 10);
    const boltMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) &&
        simRef.current.status === 'PLAYING'
      ) {
        e.preventDefault();
      }
      simRef.current.keys[e.code] = true;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') triggerJump();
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
    let lastResetSeen = simRef.current.resetSignal;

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

      if (s.resetSignal !== lastResetSeen) {
        lastResetSeen = s.resetSignal;
        codons.forEach((c) => {
          c.hp = 2;
          c.alive = true;
          c.group.visible = true;
          c.mat.emissive.setHex(0x166534);
        });
        shockwave.visible = false;
        warningRing.visible = false;
        waveRadius = 1.0;
        waveCooldown = 1.4;
      }

      // Spin DNA Helix Boss
      helixGroup.rotation.y += dt * (s.status === 'DEFEATED' ? 0.35 : 0.9);
      shieldRing.rotation.x += dt * 1.4;
      shieldRing.rotation.z -= dt * 1.1;

      // Orbit Codon Capacitors
      const orbitR = 3.45;
      codons.forEach((c) => {
        if (!c.alive) return;
        const ang = c.angleOffset + elapsed * 0.72;
        c.group.position.set(Math.cos(ang) * orbitR, 1.05 + Math.sin(elapsed * 3 + ang) * 0.12, Math.sin(ang) * orbitR);
        c.group.children[0].rotation.y += dt * 1.3;
        c.group.children[1].lookAt(camera.position);
      });

      if (s.status === 'PLAYING') {
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (s.fireCd > 0) s.fireCd = Math.max(0, s.fireCd - dt);
        if (s.jumpT > 0) s.jumpT = Math.max(0, s.jumpT - dt);

        let vx = s.joyVec.x;
        let vz = s.joyVec.y;
        if (s.keys.KeyW || s.keys.ArrowUp) vz -= 1;
        if (s.keys.KeyS || s.keys.ArrowDown) vz += 1;
        if (s.keys.KeyA || s.keys.ArrowLeft) vx -= 1;
        if (s.keys.KeyD || s.keys.ArrowRight) vx += 1;
        const mag = Math.hypot(vx, vz);
        if (mag > 1) {
          vx /= mag;
          vz /= mag;
        }

        const speed = 6.2;
        s.px += vx * speed * dt;
        s.pz += vz * speed * dt;
        const distCenter = Math.hypot(s.px, s.pz);
        if (distCenter > ARENA_RADIUS - 0.85) {
          s.px = (s.px / distCenter) * (ARENA_RADIUS - 0.85);
          s.pz = (s.pz / distCenter) * (ARENA_RADIUS - 0.85);
        }
        if (distCenter < 2.2 && distCenter > 0.01) {
          s.px = (s.px / distCenter) * 2.2;
          s.pz = (s.pz / distCenter) * 2.2;
        }

        const jumpHeight = s.jumpT > 0 ? Math.sin((s.jumpT / 0.56) * Math.PI) * 1.45 : 0;
        player.position.set(s.px, jumpHeight, s.pz);
        player.rotation.y = Math.atan2(-s.px, -s.pz);
        pHullMat.color.setHex(s.invuln > 0 ? 0xfacc15 : 0x38bdf8);

        // Fire plasma bolt toward boss or nearest codon (auto-aim in Tier >= 2)
        if ((s.keys.Space || s.firingHeld || autoFireRef.current) && s.fireCd <= 0) {
          let dirX = -s.px;
          let dirZ = -s.pz;
          if (tier >= 2) {
            let bestDist = Infinity;
            for (const c of codons) {
              if (!c.alive) continue;
              const d = Math.hypot(c.group.position.x - s.px, c.group.position.z - s.pz);
              if (d < bestDist) {
                bestDist = d;
                dirX = c.group.position.x - s.px;
                dirZ = c.group.position.z - s.pz;
              }
            }
          }
          const len = Math.max(0.01, Math.hypot(dirX, dirZ));
          const bm = new THREE.Mesh(boltGeo, boltMat);
          bm.position.set(s.px, 0.72 + jumpHeight * 0.4, s.pz);
          scene.add(bm);
          bolts.push({ mesh: bm, vx: (dirX / len) * 16, vz: (dirZ / len) * 16, life: 1.2 });
          s.fireCd = 0.2;
          playBossFx(720, 'triangle', 0.07);
        }

        // Update bolts & codon hit check
        for (let i = bolts.length - 1; i >= 0; i--) {
          const b = bolts[i];
          b.mesh.position.x += b.vx * dt;
          b.mesh.position.z += b.vz * dt;
          b.life -= dt;
          let removed = false;
          for (const c of codons) {
            if (!c.alive) continue;
            if (
              Math.hypot(
                b.mesh.position.x - c.group.position.x,
                b.mesh.position.z - c.group.position.z,
              ) < 0.95
            ) {
              c.hp -= 1;
              c.mat.emissive.setHex(0xf97316);
              playBossFx(920, 'sine', 0.1);
              if (c.hp <= 0) {
                c.alive = false;
                c.group.visible = false;
                const aliveLeft = codons.filter((x) => x.alive).length;
                setDestroyedCount(CODONS.length - aliveLeft);
                if (aliveLeft === 0) {
                  s.status = 'DEFEATED';
                  shockwave.visible = false;
                  setBossStatus('DEFEATED');
                  playBossFx(1040, 'triangle', 0.3);
                }
              }
              removed = true;
              break;
            }
          }
          if (removed || b.life <= 0) {
            scene.remove(b.mesh);
            bolts.splice(i, 1);
          }
        }

        // Expanding Shockwave Ring hazard + 0.6s warning telegraph
        if (shockwave.visible) {
          warningRing.visible = false;
          const wSpeed = tier >= 1 ? 3.2 : 5.0;
          waveRadius += wSpeed * dt;
          shockwave.scale.setScalar(waveRadius);
          if (
            tier < 3 &&
            s.invuln <= 0 &&
            jumpHeight < 0.45 &&
            Math.abs(distCenter - waveRadius) < 0.45
          ) {
            s.hp -= 1;
            s.invuln = 1.1;
            playBossFx(170, 'sawtooth', 0.16);
            setHpDisplay(s.hp);
            if (s.hp <= 0) {
              s.status = 'LOST';
              setBossStatus('LOST');
            }
          }
          if (waveRadius > ARENA_RADIUS + 0.5) {
            shockwave.visible = false;
            waveCooldown = tier >= 1 ? 1.9 : 1.15;
          }
        } else {
          waveCooldown -= dt;
          warningRing.visible = waveCooldown <= 0.6 && waveCooldown > 0;
          if (warningRing.visible) {
            warningRing.scale.setScalar(1 + (0.6 - waveCooldown) * 0.45);
          }
          if (waveCooldown <= 0) {
            warningRing.visible = false;
            waveRadius = 1.2;
            shockwave.scale.setScalar(1.2);
            shockwave.visible = true;
          }
        }
      }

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
      codons.forEach((c) => {
        c.mat.dispose();
        c.tex.dispose();
      });
      capGeo.dispose();
      badgeGeo.dispose();
      boltGeo.dispose();
      boltMat.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [isSolved, triggerJump]);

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
      setErrorMsg('ยังไม่ได้กรอกคำตอบ อย่าลืมรวมทั้งรหัสจากสาย DNA และรหัสจากของจริงนอกจอ');
      return;
    }
    if (verifyAnswer(clean, stage8Hash)) {
      setErrorMsg('');
      onSolved(clean);
    } else {
      setErrorMsg(
        'รหัสยังไม่ถูก ลองตรวจตัวอักษรจาก DNA ทั้ง 7 ตำแหน่งและรหัสจากซอง/กล่องของขวัญ (ต้องมีขีด "-" คั่น)',
      );
    }
  };

  const bossDefeated = bossStatus === 'DEFEATED' || isSolved;

  return (
    <section aria-labelledby="stage8-title" className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
          <span className="text-orange-400">ด่านที่ 8 จาก 8</span>
          <span aria-hidden="true">·</span>
          <span>เกม 3 มิติ Three.js + ปริศนานอกจอ</span>
        </div>
        <h1
          id="stage8-title"
          className="text-2xl font-bold tracking-tight text-white sm:text-3xl"
          style={{ textWrap: 'balance' }}
        >
          ถอดรหัสแกนเกลียวคู่ 3 มิติ (DNA Bio-Core 3D)
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
          ส่วนที่ 1: บังคับยานยิงทำลายแคปซูลเบส <span className="font-mono text-emerald-400">{CODONS.length} ชุด</span> รอบแกนเกลียวคู่ DNA 3 มิติพร้อมกระโดดข้ามคลื่นสีส้ม จากนั้นส่วนที่ 2: แปลรหัส DNA แล้วรวมกับรหัสลับจากของจริงนอกจอ
        </p>
      </div>

      {/* Phase 1: 3D Arena */}
      <div className="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#080A0D] px-4 py-2.5 text-xs font-mono">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-zinc-200 tabular-nums">
              <Heart className="h-4 w-4 text-orange-400" aria-hidden="true" />
              เกราะ: {assistTier >= 3 ? 'อมตะ' : `${hpDisplay}/${assistTier >= 1 ? 5 : 3}`}
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-400 tabular-nums">
              <Crosshair className="h-4 w-4" aria-hidden="true" />
              แคปซูลที่ทำลาย: {destroyedCount}/{CODONS.length}
            </span>
          </div>
          <span className="text-sky-300">
            {bossDefeated ? 'ทำลายครบแล้ว · ปลดล็อกสาย DNA ด้านล่าง' : 'เห็นวงเหลืองเตือน = เตรียมกระโดดข้ามวงแหวนส้ม'}
          </span>
        </div>

        <div className="relative overflow-hidden rounded-lg border border-zinc-800 bg-[#070A0F]">
          {webglLost ? (
            <div className="flex h-[260px] flex-col items-center justify-center gap-3 p-4 text-center text-sm text-zinc-300 sm:h-[400px] sm:p-6">
              <Box className="h-8 w-8 text-orange-400" aria-hidden="true" />
              <p>อุปกรณ์นี้ไม่สามารถเปิด WebGL 3D ได้ เปิดสาย DNA โดยตรงให้ด้านล่างแล้ว</p>
            </div>
          ) : (
            <div ref={mountRef} className="h-[260px] w-full sm:h-[400px]" />
          )}

          {!webglLost && bossStatus === 'READY' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-[#070A0F]/88 p-3 text-center sm:gap-3 sm:p-5">
              <Dna className="hidden h-9 w-9 text-emerald-400 sm:block" aria-hidden="true" />
              <h2 className="text-base font-bold text-white sm:text-lg">พร้อมปลดล็อกแกนเกลียวคู่ DNA หรือยัง?</h2>
              <p className="max-w-md text-xs text-zinc-300 sm:text-sm">
                วนรอบแกนกลาง ยิงทำลายแคปซูลทั้ง {CODONS.length} ชิ้น (เปิด Auto-Fire ได้) และกระโดดข้ามวงแหวนส้มเมื่อเห็นวงสีเหลืองเตือน
              </p>
              <button
                type="button"
                onClick={startBoss}
                className="min-h-[44px] rounded-lg bg-orange-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-orange-400 cursor-pointer"
              >
                เริ่มเกม 3D
              </button>
            </div>
          )}

          {!webglLost && bossStatus === 'LOST' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-[#070A0F]/88 p-3 text-center sm:gap-3 sm:p-5">
              <h2 className="text-base font-bold text-orange-400 sm:text-lg">พลังเกราะยานหมดแล้ว</h2>
              <p className="text-xs text-zinc-300 sm:text-sm">
                ลองกระโดดจังหวะที่วงแหวนส้มพุ่งมา หรือเปิดคำใบ้ / ตัวช่วยด้านล่างได้
              </p>
              <button
                type="button"
                onClick={startBoss}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-orange-400 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>เริ่มใหม่อีกครั้ง</span>
              </button>
            </div>
          )}
        </div>

        {/* Touch & Combat Controls */}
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
                className="h-9 w-9 rounded-full border border-sky-400 bg-sky-500/70"
              />
            </div>
            <div className="hidden text-xs text-zinc-400 sm:block">
              <div className="font-mono text-zinc-200">ลากจอยสติ๊ก / WASD</div>
              <div className="mt-0.5 text-[11px]">เล็งเข้าศูนย์กลางอัตโนมัติ</div>
            </div>
          </div>

          <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={triggerJump}
              disabled={bossStatus !== 'PLAYING'}
              className="inline-flex min-h-[52px] items-center gap-1.5 rounded-xl border border-orange-500/50 bg-orange-500/15 px-3.5 py-2 text-xs font-semibold text-orange-300 disabled:opacity-40 sm:px-4 sm:text-sm cursor-pointer"
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              <span>กระโดด (Shift)</span>
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                simRef.current.firingHeld = true;
              }}
              onPointerUp={() => (simRef.current.firingHeld = false)}
              onPointerCancel={() => (simRef.current.firingHeld = false)}
              onPointerLeave={() => (simRef.current.firingHeld = false)}
              onContextMenu={(e) => e.preventDefault()}
              style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
              className="min-h-[52px] rounded-xl border border-emerald-400 bg-emerald-500/20 px-4 py-2 text-xs font-semibold text-emerald-300 active:bg-emerald-500/35 select-none sm:px-5 sm:text-sm cursor-pointer"
            >
              ยิงเลเซอร์ (Space)
            </button>
            <button
              type="button"
              onClick={() => setAutoFire((v) => !v)}
              className={`min-h-[52px] rounded-xl border px-3 py-2 font-mono text-xs font-medium select-none cursor-pointer ${
                autoFire
                  ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                  : 'border-zinc-700 bg-[#10141A] text-zinc-300 hover:border-zinc-500'
              }`}
            >
              {autoFire ? 'Auto-Fire: เปิด' : 'Auto-Fire: ปิด'}
            </button>
          </div>
        </div>
      </div>

      {/* Phase 2: DNA Translation + Real-World Item */}
      <div className="rounded-xl border border-zinc-800 bg-[#10141A] p-5 sm:p-6 space-y-5">
        {!bossDefeated && !webglLost ? (
          <div className="rounded-lg border border-zinc-800 bg-[#080A0D] p-5 text-center space-y-2">
            <div className="font-mono text-xs text-orange-400">PHASE 2 LOCKED</div>
            <p className="text-sm text-zinc-300">
              ทำลายแคปซูลในสนาม 3D ด้านบนให้ครบทั้ง {CODONS.length} ชิ้นก่อน เพื่อสกัดสาย <span className="font-mono text-emerald-400">DNA ต้นแบบ</span>
            </p>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Part 1: Biology DNA Translation */}
            <div className="rounded-lg border border-zinc-800 bg-[#080A0D] p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-2 text-xs font-mono text-emerald-400">
                <Dna className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>ส่วนที่ 1 · ถอดรหัส DNA → กรดอะมิโน</span>
              </div>
              <p className="text-sm leading-relaxed text-zinc-300">
                แปลงสาย DNA ต้นแบบด้านล่างให้เป็น{' '}
                <span className="font-mono text-emerald-300">mRNA</span> แล้วแปลเป็นชื่อย่อกรดอะมิโนแบบ{' '}
                <span className="font-semibold text-white">1 ตัวอักษร</span> ทั้ง 7 ตัว
              </p>
              <div className="mt-3 rounded-md border border-zinc-800 bg-[#10141A] p-3 text-center font-mono text-sm tracking-wider text-emerald-400 sm:text-base">
                3&apos;- CCA TAA AAA TGA TTT CTT ATA -5&apos;
              </div>
              {assistTier >= 2 && (
                <p className="mt-2 font-mono text-xs text-sky-300">
                  กฎจับคู่เบส Transcription: A→U, T→A, C→G, G→C (อ่าน mRNA ทิศ 5&apos;→3&apos;)
                </p>
              )}
              <input
                type="text"
                aria-label="กระดาษทด DNA"
                value={scratchpad}
                onChange={(e) => setScratchpad(e.target.value.toUpperCase())}
                placeholder="กระดาษทด mRNA 5'- GGU ..."
                className="mt-3 w-full rounded-md border border-zinc-800 bg-[#10141A] px-3 py-2 font-mono text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none"
              />
            </div>

            {/* Part 2: Outside Game Real Item */}
            <div className="flex flex-col justify-between rounded-lg border border-zinc-800 bg-[#080A0D] p-4 sm:p-5">
              <div>
                <div className="mb-3 flex items-center gap-2 text-xs font-mono text-orange-400">
                  <Package className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>ส่วนที่ 2 · นอกเกมของจริง (ซอง/กล่องของขวัญ)</span>
                </div>
                <p className="text-sm leading-relaxed text-zinc-300">
                  หยิบ <span className="font-semibold text-white">กล่องของขวัญหรือซองมาม่า</span>{' '}
                  ของจริงที่เพื่อนให้ไว้ แล้วมองหาเลขรหัสลับ 4 หลักที่ซ่อนอยู่ด้านในหรือใต้กล่อง
                </p>
              </div>
              <div className="mt-4 rounded-md border border-orange-500/30 bg-orange-500/5 p-3.5">
                <div className="text-xs font-mono text-orange-300">รูปแบบคำตอบที่ต้องนำมาต่อกัน:</div>
                <div className="mt-1 font-mono text-base font-semibold tracking-wider text-white">
                  [คำ 7 ตัวจาก DNA]-[เลข 4 หลักนอกจอ]
                </div>
                <div className="mt-1 text-xs text-zinc-400">ตัวอย่างรูปแบบ: XXXXXXX-XXXX</div>
              </div>
            </div>
          </div>
        )}

        {/* Answer Submission Form */}
        <form onSubmit={handleSubmit} className="border-t border-zinc-800/80 pt-5">
          <label htmlFor="stage8-input" className="block text-sm font-medium text-zinc-200">
            กรอกรหัสปลดล็อกของขวัญ (รวมส่วน DNA และเลขรหัสจากของจริง)
          </label>
          <div className="mt-2.5 flex flex-col gap-3 sm:flex-row">
            <input
              id="stage8-input"
              type="text"
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value.toUpperCase());
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="XXXXXXX-XXXX"
              autoComplete="off"
              spellCheck={false}
              className="min-h-[48px] flex-1 rounded-lg border border-zinc-700 bg-[#080A0D] px-4 py-2.5 font-mono text-base uppercase tracking-wider text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
            <button
              type="submit"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>ถอดรหัสของขวัญ</span>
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
                <Sparkles className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>ถอดรหัส AES-256 สำเร็จ! ของขวัญพร้อมเปิดแล้ว</span>
              </div>
              <button
                type="button"
                onClick={onGoVictory}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-orange-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-orange-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>เปิดหน้าของขวัญ</span>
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
              title: 'ขั้นที่ 1 · เกราะ 5 + ลดคลื่นกระแทก',
              effectSummary: 'เพิ่มเกราะเป็น 5 และชะลอคลื่นวงแหวนสีส้มลง 35%',
              hint: 'เปิด Auto-Fire แล้ววนรอบแกนกลาง เมื่อเห็นวงแหวนสีเหลืองให้เตรียมกดกระโดดข้าม',
            },
            {
              level: 2,
              title: 'ขั้นที่ 2 · Auto-Aim + กฎจับคู่เบส',
              effectSummary: 'เลเซอร์เล็งเข้าแคปซูล DNA อัตโนมัติ + บอกกฎจับคู่เบส Transcription',
              hint: 'แบ่ง DNA ทีละ 3 เบส (Codon) แล้วจับคู่เบสตรงข้ามเป็นสาย mRNA (5\'→3\')',
            },
            {
              level: 3,
              title: 'ขั้นที่ 3 · เกราะอมตะ + ตาราง Codon',
              effectSummary: 'ไม่เสียพลังชีวิตในสนาม 3D + เปิดตารางเทียบกรดอะมิโน',
              hint: 'นำ mRNA ทีละ 3 ตัวไปเทียบในตารางด้านล่าง แล้วตามด้วยขีด "-" และรหัส 4 หลักนอกจอ',
            },
          ]}
          assistContent={
            assistTier >= 3 ? (
              <div className="space-y-2 rounded-lg border border-zinc-800 bg-[#080A0D] p-3 text-xs">
                <div className="font-mono text-emerald-400">
                  ตารางเทียบ Codon (mRNA 5&apos;→3&apos;) → ชื่อย่อกรดอะมิโน 1 ตัวอักษร:
                </div>
                <div className="grid grid-cols-2 gap-1.5 font-mono sm:grid-cols-4">
                  {[
                    'AAA = Lys (K)',
                    'ACU = Thr (T)',
                    'AUU = Ile (I)',
                    'GAA = Glu (E)',
                    'GGU = Gly (G)',
                    'UAU = Tyr (Y)',
                    'UUU = Phe (F)',
                  ].map((entry) => (
                    <div
                      key={entry}
                      className="rounded border border-zinc-800 px-2 py-1 text-zinc-200"
                    >
                      {entry}
                    </div>
                  ))}
                </div>
                <div className="text-orange-300">
                  อย่าลืมใส่ขีด &quot;-&quot; คั่นระหว่างคำ 7 ตัวกับเลข 4 หลักจากกล่องของจริง (XXXXXXX-XXXX)
                </div>
              </div>
            ) : undefined
          }
        />
      </div>
    </section>
  );
}
