import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export interface StudioSceneHandle {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  pmremEnvTex: THREE.Texture;
  renderFrame: (camera: THREE.Camera) => void;
  resizeViewport: (camera: THREE.PerspectiveCamera, width: number, height: number) => void;
  disposeComposer: () => void;
}

export function createStudioScene(
  container: HTMLElement,
  bgColorHex: number,
  fogNear = 24,
  fogFar = 68,
  bloomStrength = 0.42,
): StudioSceneHandle {
  const isSoftwareGl = detectSoftwareGl();
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const initW = container.clientWidth || 640;
  const initH = container.clientHeight || 400;
  renderer.setSize(initW, initH);
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bgColorHex);
  scene.fog = new THREE.FogExp2(bgColorHex, 1 / Math.max(26, fogFar * 0.72));

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight(0xa5b4fc, 0x090f1d, 0.98);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.0);
  keyLight.position.set(10, 19, 12);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 16;
    keyLight.shadow.camera.bottom = -16;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.0);
  rimLight.position.set(-13, 9, -14);
  scene.add(rimLight);

  const fillBack = new THREE.DirectionalLight(0xa855f7, 0.45);
  fillBack.position.set(8, 5, -15);
  scene.add(fillBack);

  let composer: EffectComposer | null = null;
  let renderPass: RenderPass | null = null;
  let bloomPass: UnrealBloomPass | null = null;

  const ensureComposer = (camera: THREE.Camera) => {
    if (isSoftwareGl || composer) return;
    composer = new EffectComposer(renderer);
    renderPass = new RenderPass(scene, camera);
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(initW * 0.5), Math.floor(initH * 0.5)),
      bloomStrength,
      0.38,
      0.78,
    );
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);
  };

  const renderFrame = (camera: THREE.Camera) => {
    if (isSoftwareGl) {
      renderer.render(scene, camera);
      return;
    }
    ensureComposer(camera);
    if (renderPass) renderPass.camera = camera;
    composer?.render();
  };

  const resizeViewport = (camera: THREE.PerspectiveCamera, width: number, height: number) => {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    if (composer) {
      composer.setSize(w, h);
      bloomPass?.resolution.set(Math.floor(w * 0.5), Math.floor(h * 0.5));
    }
  };

  const disposeComposer = () => {
    composer?.dispose();
    composer = null;
  };

  return {
    scene,
    renderer,
    isSoftwareGl,
    pmremEnvTex: envTex,
    renderFrame,
    resizeViewport,
    disposeComposer,
  };
}

export function afterDrawFrame(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  setTimer: (id: number) => void,
): void {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  if (!gl || typeof gl.fenceSync !== 'function') {
    setTimer(window.setTimeout(cb, 80));
    return;
  }
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
    if (state === gl.UNSIGNALED) {
      setTimer(window.setTimeout(poll, 5));
    } else {
      if (sync) gl.deleteSync(sync);
      setTimer(window.setTimeout(cb, 80));
    }
  };
  setTimer(window.setTimeout(poll, 5));
}

export function disposeSceneObjects(scene: THREE.Scene): void {
  const texProps = ['map', 'bumpMap', 'roughnessMap', 'normalMap', 'emissiveMap', 'alphaMap'] as const;
  const disposeMat = (m: THREE.Material) => {
    const rec = m as unknown as Record<string, THREE.Texture | undefined>;
    for (const p of texProps) {
      rec[p]?.dispose?.();
    }
    m.dispose();
  };

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach(disposeMat);
      } else {
        disposeMat(mesh.material);
      }
    }
  });
}

/** Procedural PBR armor plate maps (albedo SRGB + linear bump & roughness) */
export function createArmorPlateTextures(
  renderer: THREE.WebGLRenderer,
  baseHex = '#1e293b',
  accentHex = '#38bdf8',
  repeat = 2,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const albedo = document.createElement('canvas');
  albedo.width = 256;
  albedo.height = 256;
  const ctxA = albedo.getContext('2d')!;
  ctxA.fillStyle = baseHex;
  ctxA.fillRect(0, 0, 256, 256);

  // Diagonal brushed grain
  ctxA.strokeStyle = 'rgba(255,255,255,0.04)';
  ctxA.lineWidth = 1;
  for (let i = -256; i < 512; i += 6) {
    ctxA.beginPath();
    ctxA.moveTo(i, 0);
    ctxA.lineTo(i + 256, 256);
    ctxA.stroke();
  }

  // Armor panel plates & recessed seams
  ctxA.strokeStyle = 'rgba(2, 6, 23, 0.72)';
  ctxA.lineWidth = 4;
  ctxA.strokeRect(8, 8, 240, 240);
  ctxA.beginPath();
  ctxA.moveTo(128, 8);
  ctxA.lineTo(128, 248);
  ctxA.moveTo(8, 128);
  ctxA.lineTo(248, 128);
  ctxA.stroke();

  // Accent conduit stripe
  ctxA.fillStyle = accentHex;
  ctxA.globalAlpha = 0.55;
  ctxA.fillRect(16, 122, 224, 12);
  ctxA.globalAlpha = 1;

  // Rivets
  ctxA.fillStyle = 'rgba(226, 232, 240, 0.35)';
  for (const rx of [22, 114, 142, 234]) {
    for (const ry of [22, 110, 146, 234]) {
      ctxA.beginPath();
      ctxA.arc(rx, ry, 2.5, 0, Math.PI * 2);
      ctxA.fill();
    }
  }

  // Linear bump / height map
  const bump = document.createElement('canvas');
  bump.width = 256;
  bump.height = 256;
  const ctxB = bump.getContext('2d')!;
  ctxB.fillStyle = '#909090';
  ctxB.fillRect(0, 0, 256, 256);
  ctxB.strokeStyle = '#202020';
  ctxB.lineWidth = 5;
  ctxB.strokeRect(8, 8, 240, 240);
  ctxB.beginPath();
  ctxB.moveTo(128, 8);
  ctxB.lineTo(128, 248);
  ctxB.moveTo(8, 128);
  ctxB.lineTo(248, 128);
  ctxB.stroke();
  ctxB.fillStyle = '#e5e5e5';
  for (const rx of [22, 114, 142, 234]) {
    for (const ry of [22, 110, 146, 234]) {
      ctxB.beginPath();
      ctxB.arc(rx, ry, 3, 0, Math.PI * 2);
      ctxB.fill();
    }
  }

  // Linear roughness map (polished armor = dark grey ~0.3, grooves = light ~0.8)
  const rough = document.createElement('canvas');
  rough.width = 256;
  rough.height = 256;
  const ctxR = rough.getContext('2d')!;
  ctxR.fillStyle = '#555555';
  ctxR.fillRect(0, 0, 256, 256);
  ctxR.strokeStyle = '#cccccc';
  ctxR.lineWidth = 6;
  ctxR.strokeRect(8, 8, 240, 240);
  ctxR.fillStyle = '#333333';
  ctxR.fillRect(16, 122, 224, 12);

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  const roughnessMap = new THREE.CanvasTexture(rough);

  const aniso = renderer.capabilities.getMaxAnisotropy();
  for (const t of [map, bumpMap, roughnessMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.anisotropy = aniso;
  }

  return { map, bumpMap, roughnessMap };
}

/** Procedural hexagonal energy-shield texture */
export function createHexShieldTexture(
  renderer: THREE.WebGLRenderer,
  hexColor = '#38bdf8',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  ctx.strokeStyle = hexColor;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.72;
  const r = 20;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let row = -1; row < 10; row++) {
    for (let col = -1; col < 10; col++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = cx + Math.cos(a) * (r - 2);
        const py = cy + Math.sin(a) * (r - 2);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

/** Procedural rock / basalt cliff texture for perimeter walls & pillars */
export function createBasaltTextures(
  renderer: THREE.WebGLRenderer,
  tintHex = '#111827',
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = tintHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 90; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    const w = 18 + (i % 5) * 9;
    const h = 14 + (i % 4) * 8;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.22)';
    ctx.fillRect(x, y, w, h);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2;
  for (let y = 24; y < 256; y += 36) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y + 6);
    ctx.lineTo(256, y - 4);
    ctx.stroke();
  }

  const bump = document.createElement('canvas');
  bump.width = 256;
  bump.height = 256;
  const bCtx = bump.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  bCtx.drawImage(c, 0, 0);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  const aniso = renderer.capabilities.getMaxAnisotropy();
  for (const t of [map, bumpMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 2);
    t.anisotropy = aniso;
  }
  return { map, bumpMap };
}

/** Architectural cyber-coliseum surround + textured cliff skirts + star/ember dust field */
export function addArenaScenery(
  scene: THREE.Scene,
  arenaR: number,
  accentHex = 0x38bdf8,
): { update: (dt: number, nowMs: number) => void } {
  const pillarCount = 12;
  const pillarGeo = new THREE.BoxGeometry(1.25, 8.2, 1.45);
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.76,
    roughness: 0.32,
  });
  const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarCount);
  const stripGeo = new THREE.BoxGeometry(0.2, 5.6, 0.2);
  const stripMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const strips = new THREE.InstancedMesh(stripGeo, stripMat, pillarCount);

  // Outer perimeter rock cliff ring so the arena doesn't float in an empty void
  const cliffCount = 24;
  const cliffGeo = new THREE.DodecahedronGeometry(3.4, 0);
  const cliffMat = new THREE.MeshStandardMaterial({
    color: 0x0b1120,
    metalness: 0.25,
    roughness: 0.86,
  });
  const cliffs = new THREE.InstancedMesh(cliffGeo, cliffMat, cliffCount);

  const dummy = new THREE.Object3D();
  for (let i = 0; i < pillarCount; i++) {
    const a = (i / pillarCount) * Math.PI * 2;
    const dist = arenaR + 3.4;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    const scaleY = 0.9 + (i % 3) * 0.24;
    dummy.position.set(x, 2.3 * scaleY - 1.2, z);
    dummy.rotation.set(0, -a + Math.PI / 2, 0);
    dummy.scale.set(1, scaleY, 1);
    dummy.updateMatrix();
    pillars.setMatrixAt(i, dummy.matrix);

    dummy.position.set(Math.cos(a) * (dist - 0.72), 2.2 * scaleY - 0.9, Math.sin(a) * (dist - 0.72));
    dummy.scale.set(1, scaleY, 1);
    dummy.updateMatrix();
    strips.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < cliffCount; i++) {
    const a = (i / cliffCount) * Math.PI * 2 + 0.14;
    const dist = arenaR + 6.4 + (i % 2) * 1.4;
    dummy.position.set(Math.cos(a) * dist, -2.1 + (i % 3) * 0.7, Math.sin(a) * dist);
    dummy.rotation.set(i * 0.4, a, i * 0.3);
    dummy.scale.set(1.2, 1.4 + (i % 3) * 0.4, 1.2);
    dummy.updateMatrix();
    cliffs.setMatrixAt(i, dummy.matrix);
  }
  pillars.computeBoundingSphere();
  strips.computeBoundingSphere();
  cliffs.computeBoundingSphere();
  scene.add(pillars, strips, cliffs);

  // Dual overhead holographic arches
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(arenaR + 3.2, 0.13, 8, 64),
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.95,
      metalness: 0.5,
      roughness: 0.2,
    }),
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 5.6;

  const haloOuter = new THREE.Mesh(
    new THREE.TorusGeometry(arenaR + 4.8, 0.08, 6, 64),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.6,
      metalness: 0.4,
      roughness: 0.3,
    }),
  );
  haloOuter.rotation.x = Math.PI / 2;
  haloOuter.position.y = 6.8;
  scene.add(halo, haloOuter);

  // Drifting ambient motes
  const moteCount = 110;
  const posArr = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = 2 + Math.random() * (arenaR + 7);
    posArr[i * 3] = Math.cos(a) * rad;
    posArr[i * 3 + 1] = 0.4 + Math.random() * 9.5;
    posArr[i * 3 + 2] = Math.sin(a) * rad;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  const moteMat = new THREE.PointsMaterial({
    color: accentHex,
    size: 0.15,
    transparent: true,
    opacity: 0.68,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  scene.add(motes);

  return {
    update: (dt: number, nowMs: number) => {
      motes.rotation.y += 0.09 * dt;
      halo.position.y = 5.6 + Math.sin(nowMs * 0.0014) * 0.24;
      haloOuter.rotation.z += 0.12 * dt;
    },
  };
}

/** Composite 14-part Striker mech pivoted at ground y=0 with contact shadow */
export function buildStrikerUnit(primaryHex = 0x22c55e, visorHex = 0x38bdf8): THREE.Group {
  const g = new THREE.Group();
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.85,
    roughness: 0.22,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    emissive: primaryHex,
    emissiveIntensity: 0.24,
    metalness: 0.48,
    roughness: 0.36,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: visorHex,
    emissive: visorHex,
    emissiveIntensity: 1.55,
    metalness: 0.1,
    roughness: 0.14,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.9,
    roughness: 0.2,
  });

  // Ground contact shadow
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.72, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;

  // Articulated leg boots & waist skirt
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.36, 0.28), chassisMat);
  legL.position.set(-0.2, 0.18, 0);
  legL.castShadow = true;
  const legR = legL.clone();
  legR.position.x = 0.2;

  const baseSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 0.2, 8), chassisMat);
  baseSkirt.position.y = 0.36;
  baseSkirt.castShadow = true;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.52), armorMat);
  torso.position.y = 0.74;
  torso.castShadow = true;

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), visorMat);
  core.position.set(0, 0.76, 0.27);

  // Vented thruster pack & twin energy scarf fins
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.26), chassisMat);
  backpack.position.set(0, 0.76, -0.34);

  const finL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.28), visorMat);
  finL.position.set(-0.2, 0.72, -0.52);
  finL.rotation.set(0.32, 0, 0.22);
  const finR = finL.clone();
  finR.position.x = 0.2;
  finR.rotation.z = -0.22;

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.34, 0.42), chassisMat);
  head.position.y = 1.22;
  head.castShadow = true;

  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.32, 4), visorMat);
  crest.position.set(0, 1.48, 0.06);
  crest.rotation.x = -0.35;

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.08), visorMat);
  visor.position.set(0, 1.23, 0.22);

  const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.5), armorMat);
  shoulderL.position.set(-0.5, 0.92, 0);
  shoulderL.rotation.z = 0.2;
  const shoulderR = shoulderL.clone();
  shoulderR.position.x = 0.5;
  shoulderR.rotation.z = -0.2;

  const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.12), steelMat);
  hilt.position.set(0.56, 0.72, 0.08);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 1.22), visorMat);
  blade.position.set(0.56, 0.72, 0.68);

  g.add(
    shadowDisc,
    legL,
    legR,
    baseSkirt,
    torso,
    core,
    backpack,
    finL,
    finR,
    head,
    crest,
    visor,
    shoulderL,
    shoulderR,
    hilt,
    blade,
  );
  return g;
}

/** Composite 13-part hover fighter jet for Stage 4 Skyway */
export function buildHoverJet(): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.86,
    roughness: 0.18,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.82,
    roughness: 0.28,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.5,
    metalness: 0.52,
    roughness: 0.34,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.3,
    metalness: 0.2,
    roughness: 0.08,
  });
  const thrusterMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xf97316,
    emissiveIntensity: 1.7,
    roughness: 0.22,
  });

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.5, 8), hullMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0.35, -0.52);

  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.3, 1.22), hullMat);
  fuselage.position.set(0, 0.35, 0.36);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.92), darkMat);
  spine.position.set(0, 0.52, 0.45);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.62), canopyMat);
  canopy.position.set(0, 0.53, -0.02);

  const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 0.62), wingMat);
  wingL.position.set(-0.82, 0.32, 0.38);
  wingL.rotation.set(0, 0.22, 0.08);
  const wingR = wingL.clone();
  wingR.position.x = 0.82;
  wingR.rotation.set(0, -0.22, -0.08);

  const intakeL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.72), darkMat);
  intakeL.position.set(-0.38, 0.3, 0.25);
  const intakeR = intakeL.clone();
  intakeR.position.x = 0.38;

  const cannonL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.74, 6), canopyMat);
  cannonL.rotation.x = Math.PI / 2;
  cannonL.position.set(-1.38, 0.28, 0.16);
  const cannonR = cannonL.clone();
  cannonR.position.x = 1.38;

  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.44, 0.42), wingMat);
  tailL.position.set(-0.28, 0.6, 0.78);
  tailL.rotation.z = 0.28;
  const tailR = tailL.clone();
  tailR.position.x = 0.28;
  tailR.rotation.z = -0.28;

  const exhaustL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.48, 8), thrusterMat);
  exhaustL.rotation.x = Math.PI / 2;
  exhaustL.position.set(-0.17, 0.35, 1.12);
  const exhaustR = exhaustL.clone();
  exhaustR.position.x = 0.17;

  g.add(
    nose,
    fuselage,
    spine,
    canopy,
    wingL,
    wingR,
    intakeL,
    intakeR,
    cannonL,
    cannonR,
    tailL,
    tailR,
    exhaustL,
    exhaustR,
  );
  return g;
}

/** Rich procedural floor-panel & circuit-ring canvas texture */
export function createArenaFloorTexture(
  renderer: THREE.WebGLRenderer,
  accentHex = '#10b981',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#070B12';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle brushed armor plate sub-tiles
  ctx.fillStyle = '#0D1420';
  ctx.fillRect(8, 8, 240, 240);
  ctx.fillRect(264, 8, 240, 240);
  ctx.fillRect(8, 264, 240, 240);
  ctx.fillRect(264, 264, 240, 240);

  // Diagonal grain sheen
  ctx.strokeStyle = 'rgba(255,255,255,0.025)';
  ctx.lineWidth = 1;
  for (let d = -512; d < 1024; d += 12) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + 512, 512);
    ctx.stroke();
  }

  // Crisp metallic seam lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 504, 504);

  // Glowing tech circuit traces & octagon center
  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.36;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(256, 256, 72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 256, 44, 0, Math.PI * 2);
  ctx.stroke();

  // Corner rivets
  ctx.fillStyle = 'rgba(226, 232, 240, 0.3)';
  ctx.globalAlpha = 1;
  for (const rx of [24, 232, 280, 488]) {
    for (const ry of [24, 232, 280, 488]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

/** Zero-GC 3D expanding shockwave ring pool */
export function createShockwavePool(scene: THREE.Scene, count = 12): {
  spawn: (x: number, y: number, z: number, colorHex: number, maxScale?: number) => void;
  update: (dt: number) => void;
} {
  const geo = new THREE.RingGeometry(0.45, 0.72, 28);
  const pool = Array.from({ length: count }, () => {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, mat, life: 0, maxLife: 0.38, maxScale: 4 };
  });

  return {
    spawn: (x, y, z, colorHex, maxScale = 4.2) => {
      for (const s of pool) {
        if (s.life > 0) continue;
        s.mesh.position.set(x, y, z);
        s.mesh.scale.set(0.5, 0.5, 1);
        s.mat.color.setHex(colorHex);
        s.mat.opacity = 0.92;
        s.maxScale = maxScale;
        s.maxLife = 0.36;
        s.life = s.maxLife;
        s.mesh.visible = true;
        break;
      }
    },
    update: (dt) => {
      for (const s of pool) {
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) {
          s.mesh.visible = false;
          continue;
        }
        const t = 1 - s.life / s.maxLife;
        const sc = 0.5 + (s.maxScale - 0.5) * t;
        s.mesh.scale.set(sc, sc, 1);
        s.mat.opacity = Math.max(0, 0.9 * (1 - t));
      }
    },
  };
}

/** Zero-GC 3D spark burst pool */
export function createSparkPool(scene: THREE.Scene, count = 56): {
  burst: (x: number, y: number, z: number, colorHex: number, amount?: number) => void;
  update: (dt: number) => void;
} {
  const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  const pool = Array.from({ length: count }, () => {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4 };
  });

  return {
    burst: (x, y, z, colorHex, amount = 10) => {
      let spawned = 0;
      for (const s of pool) {
        if (s.life > 0) continue;
        const a = Math.random() * Math.PI * 2;
        const spd = 3 + Math.random() * 6.5;
        s.mesh.position.set(x, y, z);
        s.mat.color.setHex(colorHex);
        s.mat.opacity = 1;
        s.vx = Math.cos(a) * spd;
        s.vy = 2.8 + Math.random() * 4.8;
        s.vz = Math.sin(a) * spd;
        s.maxLife = 0.28 + Math.random() * 0.24;
        s.life = s.maxLife;
        s.mesh.visible = true;
        spawned++;
        if (spawned >= amount) break;
      }
    },
    update: (dt) => {
      for (const s of pool) {
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) {
          s.mesh.visible = false;
          continue;
        }
        s.vy -= 14 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y = Math.max(0.05, s.mesh.position.y + s.vy * dt);
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += 8 * dt;
        s.mesh.rotation.y += 8 * dt;
        s.mat.opacity = Math.max(0, s.life / s.maxLife);
      }
    },
  };
}

/** 3D starburst beacon + pulsing ground/aura halo for enemy attack telegraphs */
export function createTelegraphBeacon(scene: THREE.Scene): {
  show: (x: number, y: number, z: number, colorHex: number, progress01: number) => void;
  hide: () => void;
} {
  const grp = new THREE.Group();
  const starMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.95 });
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), starMat);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.88, 24), ringMat);
  grp.add(star, ring);
  grp.visible = false;
  scene.add(grp);

  return {
    show: (x, y, z, colorHex, progress01) => {
      const p = Math.max(0, Math.min(1, progress01));
      grp.visible = true;
      grp.position.set(x, y, z);
      starMat.color.setHex(colorHex);
      ringMat.color.setHex(colorHex);
      const pulse = 0.8 + Math.sin(p * Math.PI) * 0.95;
      star.scale.set(pulse, pulse * 1.4, pulse);
      star.rotation.y += 0.16;
      star.rotation.z += 0.12;
      const ringScale = 1.9 - p * 1.25;
      ring.scale.set(ringScale, ringScale, 1);
      ring.rotation.x += 0.08;
      ring.rotation.y += 0.11;
    },
    hide: () => {
      grp.visible = false;
    },
  };
}
