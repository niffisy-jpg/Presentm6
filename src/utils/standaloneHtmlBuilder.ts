import type { GameConfig } from '../types';

/**
 * Generates a 100% self-contained single-file index.html containing the user's
 * generated 8-stage encrypted CONFIG, alternating 2D & 3D playable games on
 * every stage, interactive Reflex Calibration Difficulty Reducer (3 tiers),
 * Web Audio Morse & DTMF, Three.js 3D scenes, Fireworks Victory, and Creator Setup Mode (?setup=true).
 */
export function buildStandaloneHtml(config: GameConfig): string {
  const safeConfigJson = JSON.stringify(config, null, 2).replace(
    /<\/script>/gi,
    '<\\/script>',
  );

  return `<!doctype html>
<html lang="th" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Game Outside Game — เกมไขปริศนา 2D & 3D</title>
  <meta name="description" content="เกมอาร์เคดไขปริศนา 2D & 3D ครบ 8 ด่านแนว Game Outside Game พร้อมระบบเข้ารหัส SHA-256 และ AES-256" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/crypto-js/4.2.0/crypto-js.min.js"></script>
  <script type="importmap">
    {
      "imports": {
        "three": "https://unpkg.com/three@0.187.0/build/three.module.js",
        "three/addons/": "https://unpkg.com/three@0.187.0/examples/jsm/"
      }
    }
  </script>
  <style>
    html {
      overflow-x: clip;
      -webkit-tap-highlight-color: transparent;
    }
    body {
      overflow-x: clip;
      font-family: "IBM Plex Sans Thai", system-ui, sans-serif;
      background-color: #090B0E;
      color: #F4F4F5;
      min-height: 100dvh;
      background-image:
        radial-gradient(circle at 50% 0%, rgba(34, 197, 94, 0.06) 0%, transparent 45%),
        linear-gradient(to bottom, rgba(255, 255, 255, 0.015) 1px, transparent 1px),
        linear-gradient(to right, rgba(255, 255, 255, 0.015) 1px, transparent 1px);
      background-size: 100% 100%, 36px 36px, 36px 36px;
    }
    .font-mono { font-family: "JetBrains Mono", ui-monospace, monospace; }
    .tabular-nums { font-variant-numeric: tabular-nums; }
  </style>
</head>
<body class="antialiased overflow-x-clip selection:bg-emerald-500/30 selection:text-emerald-200">
  <!-- =========================================================
       CONFIG: นำโค้ดที่ได้จากโหมดผู้สร้าง (?setup=true) มาวางทับตรงนี้ได้เลย
       ========================================================= -->
  <script id="game-config">
    const CONFIG = ${safeConfigJson};
    window.GAME_CONFIG = CONFIG;
  </script>

  <header class="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#090B0E]/90 backdrop-blur-md">
    <div class="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:gap-8 sm:px-6">
      <a href="?" class="text-base font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0 sm:text-lg">
        Game Outside Game
      </a>
      <nav id="top-nav" class="hidden md:flex items-center gap-6 text-sm font-medium"></nav>
      <div class="shrink-0">
        <button id="top-action-btn" type="button" class="min-h-[40px] rounded-lg border border-zinc-800 bg-zinc-900/70 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:border-orange-500/50 hover:text-orange-300 whitespace-nowrap cursor-pointer">
          เริ่มเล่นใหม่
        </button>
      </div>
    </div>
  </header>

  <main id="app-root" class="mx-auto w-full min-w-0 max-w-4xl px-3 py-4 sm:px-6 sm:py-8"></main>
  <canvas id="fireworks-canvas" class="pointer-events-none fixed inset-0 z-20 hidden h-full w-full"></canvas>

  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
    import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

    function detectSoftwareGl() {
      const p = document.createElement('canvas').getContext('webgl2');
      if (!p) return true;
      const ext = p.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(p.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : p.RENDERER));
      p.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    }

    function createRenderer(container, onLost) {
      const isSw = detectSoftwareGl();
      let r;
      try {
        r = new THREE.WebGLRenderer({ antialias: !isSw, powerPreference: 'high-performance' });
      } catch {
        onLost?.();
        return null;
      }
      r.outputColorSpace = THREE.SRGBColorSpace;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.1;
      r.setPixelRatio(isSw ? 1 : Math.min(window.devicePixelRatio, 2));
      r.shadowMap.enabled = !isSw;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 380;
      r.setSize(w, h, false);
      r.domElement.style.display = 'block';
      r.domElement.style.width = '100%';
      r.domElement.style.height = '100%';
      r.domElement.style.touchAction = 'none';
      r.domElement.style.webkitTouchCallout = 'none';
      r.domElement.oncontextmenu = (e) => e.preventDefault();
      container.innerHTML = '';
      container.appendChild(r.domElement);
      return { renderer: r, isSw, w, h };
    }

    function observeResize(container, renderer, camera) {
      const ro = new ResizeObserver((entries) => {
        if (!container.isConnected) { ro.disconnect(); return; }
        const cr = entries[0] && entries[0].contentRect;
        if (!cr || !cr.width || !cr.height) return;
        camera.aspect = cr.width / cr.height;
        camera.updateProjectionMatrix();
        renderer.setSize(cr.width, cr.height, false);
      });
      ro.observe(container);
      return () => ro.disconnect();
    }

    function createAfterDraw(renderer, isDisposedFn, setFrameId) {
      return function afterDraw(cb) {
        const gl = renderer.getContext();
        if (typeof gl.fenceSync !== 'function') {
          setFrameId(setTimeout(cb, 80));
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (isDisposedFn()) return;
          if (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) setFrameId(setTimeout(poll, 5));
          else { if (sync) gl.deleteSync(sync); setFrameId(setTimeout(cb, 80)); }
        };
        setFrameId(setTimeout(poll, 5));
      };
    }

    // ========== STAGE 2: 3D SHADOW UV SCANNER ==========
    window.__MOUNT_UV_3D__ = function (container, opts) {
      const setup = createRenderer(container, opts.onWebglLost);
      if (!setup) return () => {};
      const { renderer, isSw, w, h } = setup;
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x030508);
      scene.fog = new THREE.FogExp2(0x030508, 0.055);
      const camera = new THREE.PerspectiveCamera(52, w / h, 0.1, 70);
      const stopRo = observeResize(container, renderer, camera);
      camera.position.set(0, 7.2, 10.5);
      const ambient = new THREE.AmbientLight(0x162230, 0.25);
      scene.add(ambient);

      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(17, 17),
        new THREE.MeshStandardMaterial({ color: 0x070a0f, roughness: 0.85, metalness: 0.2 })
      );
      floor.rotation.x = -Math.PI / 2;
      scene.add(floor);
      scene.add(new THREE.GridHelper(16.4, 16, 0x1e293b, 0x0f172a));
      const mkGeo = new THREE.RingGeometry(0.14, 0.24, 3);
      const mkMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
      [-3.2, -0.4, 2.4].forEach(mz => {
        const mk = new THREE.Mesh(mkGeo, mkMat);
        mk.rotation.x = -Math.PI / 2; mk.rotation.z = Math.PI / 2;
        mk.position.set(0, 0.03, mz); scene.add(mk);
      });

      // Amplified stego texture visible under UV spotlight
      const wallCv = document.createElement('canvas');
      wallCv.width = 800; wallCv.height = 400;
      const wallTex = new THREE.CanvasTexture(wallCv);
      wallTex.colorSpace = THREE.SRGBColorSpace;
      const img = new Image();
      img.onload = () => {
        const wCtx = wallCv.getContext('2d');
        wCtx.drawImage(img, 0, 0, 800, 400);
        const idata = wCtx.getImageData(0, 0, 800, 400);
        const d = idata.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i] > 0 || d[i+1] > 0 || d[i+2] > 0) {
            d[i] = 24; d[i+1] = 250; d[i+2] = 155;
          } else {
            d[i] = 4; d[i+1] = 6; d[i+2] = 9;
          }
        }
        wCtx.putImageData(idata, 0, 0);
        wallTex.needsUpdate = true;
      };
      img.src = opts.imageBase64;

      const darkWallMat = new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.7 });
      const stegoWallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.55, metalness: 0.1 });
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(16.4, 3.6, 0.35), [darkWallMat, darkWallMat, darkWallMat, darkWallMat, stegoWallMat, darkWallMat]);
      backWall.position.set(0, 1.8, -8.2);
      const lWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6, 16.4), darkWallMat); lWall.position.set(-8.2, 1.8, 0);
      const rWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6, 16.4), darkWallMat); rWall.position.set(8.2, 1.8, 0);
      scene.add(backWall, lWall, rWall);

      const drone = new THREE.Group();
      const dBody = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.32, 16), new THREE.MeshStandardMaterial({ color: 0x22c55e, metalness: 0.6, roughness: 0.3 }));
      dBody.position.y = 0.45;
      const dLens = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.35), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      dLens.position.set(0, 0.5, -0.42);
      drone.add(dBody, dLens);
      scene.add(drone);

      const uvSpot = new THREE.SpotLight(0x38bdf8, 32, 18, Math.PI / 7, 0.45, 1.1);
      const uvTarget = new THREE.Object3D();
      scene.add(uvSpot, uvTarget);
      uvSpot.target = uvTarget;

      const hunters = [
        { m: new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b })), x: -4.2, z: -2.2, vx: 2.8, vz: 1.9 },
        { m: new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b })), x: 4.0, z: -3.5, vx: -2.4, vz: 2.4 },
        { m: new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b })), x: 0, z: 0.8, vx: 3.1, vz: -1.6 }
      ];
      hunters.forEach(h => { h.m.position.set(h.x, 0.7, h.z); scene.add(h.m); });

      const st = { status: 'READY', x: 0, z: 5.5, yaw: 0, turnDir: 0, hp: 3, inv: 0, keys: {}, joy: { x: 0, y: 0 } };
      let dragging = false, lastX = 0;
      const onDown = (e) => { dragging = true; lastX = e.clientX; };
      const onMove = (e) => { if (!dragging) return; st.yaw -= (e.clientX - lastX) * 0.008; lastX = e.clientX; };
      const onUp = () => { dragging = false; };
      renderer.domElement.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);

      const kd = (e) => { st.keys[e.code] = true; };
      const ku = (e) => { st.keys[e.code] = false; };
      window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);

      let disposed = false, fid = 0;
      const clock = new THREE.Clock();
      const afterDraw = createAfterDraw(renderer, () => disposed, id => { fid = id; });

      opts.bindApi({
        start: () => {
          const tier = opts.getTier();
          st.status = 'PLAYING'; st.x = 0; st.z = 5.5; st.yaw = 0; st.turnDir = 0;
          st.hp = tier >= 2 ? 5 : 3; st.inv = 0.8;
          opts.onHud(st.hp, tier >= 2 ? 5 : 3, 'PLAYING');
        },
        setJoy: (x, y) => { st.joy = { x, y }; },
        setTurn: (d) => { st.turnDir = d; }
      });

      function tick() {
        if (disposed) return;
        const dt = Math.min(0.05, clock.getDelta());
        const tier = opts.getTier();
        ambient.intensity = tier >= 3 ? 2.8 : 0.25;
        uvSpot.angle = tier >= 1 ? Math.PI / 4 : Math.PI / 7;

        hunters.forEach(hn => {
          const mul = st.status === 'PLAYING' ? (tier >= 2 ? 0.55 : 1.0) : 0.35;
          hn.x += hn.vx * mul * dt; hn.z += hn.vz * mul * dt;
          if (Math.abs(hn.x) > 7.4) hn.vx *= -1;
          if (Math.abs(hn.z) > 7.4) hn.vz *= -1;
          hn.m.position.set(hn.x, 0.7, hn.z);
          hn.m.rotation.y += dt * 2.2;
        });

        if (st.status === 'PLAYING') {
          if (st.inv > 0) st.inv = Math.max(0, st.inv - dt);
          if (st.keys.KeyQ || st.turnDir < 0) st.yaw += dt * 2.2;
          if (st.keys.KeyE || st.turnDir > 0) st.yaw -= dt * 2.2;
          let mx = st.joy.x, mz = st.joy.y;
          if (st.keys.KeyW || st.keys.ArrowUp) mz -= 1;
          if (st.keys.KeyS || st.keys.ArrowDown) mz += 1;
          if (st.keys.KeyA || st.keys.ArrowLeft) mx -= 1;
          if (st.keys.KeyD || st.keys.ArrowRight) mx += 1;
          const m = Math.hypot(mx, mz);
          if (m > 1) { mx /= m; mz /= m; }
          st.x = Math.max(-7.3, Math.min(7.3, st.x + mx * 4.8 * dt));
          st.z = Math.max(-7.1, Math.min(7.3, st.z + mz * 4.8 * dt));

          if (tier < 3 && st.inv <= 0) {
            if (hunters.some(h => Math.hypot(h.x - st.x, h.z - st.z) < 0.95)) {
              st.hp--; st.inv = 1.1;
              opts.onHud(st.hp, tier >= 2 ? 5 : 3, st.hp <= 0 ? 'LOST' : 'PLAYING');
              if (st.hp <= 0) st.status = 'LOST';
            }
          }
        }

        drone.position.set(st.x, 0, st.z);
        drone.rotation.y = st.yaw;
        uvSpot.position.set(st.x, 0.9, st.z);
        uvTarget.position.set(st.x - Math.sin(st.yaw) * 8, 1.8, st.z - Math.cos(st.yaw) * 8);
        camera.position.set(Math.max(-7.6, Math.min(7.6, st.x * 0.45)), 6.8, Math.max(-7.6, Math.min(7.6, st.z + 5.8)));
        camera.lookAt(st.x * 0.35, 1.3, st.z - 4.5);

        renderer.render(scene, camera);
        if (isSw) afterDraw(tick); else fid = requestAnimationFrame(tick);
      }
      tick();

      return () => {
        disposed = true;
        stopRo();
        cancelAnimationFrame(fid); clearTimeout(fid);
        renderer.domElement.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
        wallTex.dispose(); renderer.dispose();
      };
    };

    // ========== STAGE 4: 3D BLIND-SPOT VAULT ==========
    window.__MOUNT_VAULT_3D__ = function (container, options) {
      const SEQUENCE = ['TRIANGLE', 'DIAMOND', 'SPHERE', 'RING'];
      const LABELS = {
        TRIANGLE: '▲ พีระมิดเขียว',
        DIAMOND: '◆ คริสตัลส้ม',
        SPHERE: '● แกนฟ้า',
        RING: '★ วงแหวนทอง'
      };
      const setup = createRenderer(container, options.onWebglLost);
      if (!setup) return () => {};
      const { renderer, isSw, w, h } = setup;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x070a0f);
      scene.fog = new THREE.FogExp2(0x070a0f, 0.042);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
      roomEnv.dispose(); pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 80);
      camera.position.set(0, 2.6, 7.2);
      const stopRo = observeResize(container, renderer, camera);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSw;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = 4.2;
      controls.maxDistance = 12;

      scene.add(new THREE.HemisphereLight(0x7dd3fc, 0x1e293b, 0.8));
      const keyLight = new THREE.DirectionalLight(0xfff1e0, 2.1);
      keyLight.position.set(4.5, 7, 5);
      scene.add(keyLight);
      const rimLight = new THREE.DirectionalLight(0x22c55e, 1.1);
      rimLight.position.set(-5, 2, -5);
      scene.add(rimLight);

      const grid = new THREE.GridHelper(22, 22, 0x22c55e, 0x17202b);
      grid.position.y = -2.4;
      scene.add(grid);

      const vault = new THREE.Group();
      scene.add(vault);
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x18202c, metalness: 0.88, roughness: 0.26 });
      const coreMat = new THREE.MeshPhysicalMaterial({ color: 0x22c55e, emissive: 0x14532d, emissiveIntensity: 0.9, roughness: 0.15, clearcoat: 1 });
      const ringMat = new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.9, roughness: 0.2 });

      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), coreMat);
      vault.add(core);
      const g1 = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 16, 48), ringMat);
      const g2 = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 16, 48), darkMat);
      g2.rotation.x = Math.PI / 2;
      vault.add(g1, g2);

      const petals = [];
      const pGeo = new THREE.BoxGeometry(0.95, 1.45, 0.22);
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI * 2 * i) / 6;
        const m = new THREE.Mesh(pGeo, darkMat);
        const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
        m.position.copy(dir).multiplyScalar(1.32);
        m.lookAt(dir.clone().multiplyScalar(4));
        vault.add(m);
        petals.push({ mesh: m, dir });
      }

      const bCv = document.createElement('canvas');
      bCv.width = 512; bCv.height = 512;
      const bCtx = bCv.getContext('2d');
      bCtx.fillStyle = '#090D12'; bCtx.fillRect(0, 0, 512, 512);
      bCtx.strokeStyle = '#22C55E'; bCtx.lineWidth = 8; bCtx.strokeRect(18, 18, 476, 476);
      bCtx.fillStyle = '#F97316'; bCtx.font = '700 26px monospace'; bCtx.textAlign = 'center';
      bCtx.fillText('BASE SEQUENCE CLUES', 256, 80);
      bCtx.fillStyle = '#E4E4E7'; bCtx.font = '600 21px sans-serif';
      bCtx.fillText('แก้สมการเพื่อเรียงลำดับเสา 1 → 4', 256, 128);
      bCtx.textAlign = 'left';
      bCtx.font = '600 24px sans-serif, monospace';
      bCtx.fillStyle = '#FB923C'; bCtx.fillText('◆ สีส้ม   : ลำดับ = 10 ÷ 5', 74, 200);
      bCtx.fillStyle = '#FACC15'; bCtx.fillText('★ สีทอง   : ลำดับ = 2²', 74, 260);
      bCtx.fillStyle = '#4ADE80'; bCtx.fillText('▲ สีเขียว  : ลำดับ = 9 - 8', 74, 320);
      bCtx.fillStyle = '#38BDF8'; bCtx.fillText('● สีฟ้า   : ลำดับ = จำนวนเฉพาะตัวที่ 2', 74, 380);
      const bTex = new THREE.CanvasTexture(bCv); bTex.colorSpace = THREE.SRGBColorSpace;
      const bPlateMat = new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.4, emissive: 0x052e16, emissiveMap: bTex, emissiveIntensity: 0.45 });
      const bDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.14, 32), [darkMat, darkMat, bPlateMat]);
      bDisc.position.y = -1.12;
      vault.add(bDisc);

      const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.18, 0.22, 6), darkMat);
      topCap.position.y = 1.05;
      vault.add(topCap);

      const sCv = document.createElement('canvas'); sCv.width = 512; sCv.height = 512;
      const sTex = new THREE.CanvasTexture(sCv); sTex.colorSpace = THREE.SRGBColorSpace;
      const holoMat = new THREE.MeshBasicMaterial({ map: sTex, side: THREE.DoubleSide, transparent: true, opacity: 0 });
      const holo = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), holoMat);
      holo.position.y = 1.45;
      vault.add(holo);

      const specs = [
        { id: 'TRIANGLE', pos: [-2.7, 0.4, 1.8], color: 0x22c55e, geo: new THREE.ConeGeometry(0.32, 0.62, 4) },
        { id: 'DIAMOND', pos: [2.7, 0.5, 1.8], color: 0xf97316, geo: new THREE.OctahedronGeometry(0.34, 0) },
        { id: 'SPHERE', pos: [2.6, 0.45, -2.0], color: 0x38bdf8, geo: new THREE.SphereGeometry(0.32, 24, 24) },
        { id: 'RING', pos: [-2.6, 0.55, -2.0], color: 0xfacc15, geo: new THREE.TorusKnotGeometry(0.22, 0.075, 48, 8) }
      ];
      const hitboxes = [], blockers = [], visuals = new Map();
      const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
      const shieldMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.75, transparent: true, opacity: 0.8 });

      specs.forEach((sp, i) => {
        const g = new THREE.Group(); g.position.set(...sp.pos);
        const m = new THREE.MeshStandardMaterial({ color: sp.color, emissive: sp.color, emissiveIntensity: 0.35, roughness: 0.25 });
        const cr = new THREE.Mesh(sp.geo, m); cr.position.y = 0.28;
        const hb = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 12), proxyMat);
        hb.layers.set(1); hb.userData.id = sp.id;
        const sh = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.92, 0.14), shieldMat);
        sh.layers.set(1); sh.userData.blocker = true;
        g.add(cr, hb, sh); scene.add(g);
        hitboxes.push(hb, sh);
        blockers.push({ mesh: sh, phase: i * 1.4 });
        visuals.set(sp.id, { g, m, baseY: sp.pos[1] });
      });

      let seq = [], opened = options.initiallyOpened || false, exploded = false;
      function paintSecret() {
        const sCtx = sCv.getContext('2d');
        sCtx.fillStyle = '#04120B'; sCtx.fillRect(0, 0, 512, 512);
        sCtx.strokeStyle = '#22C55E'; sCtx.lineWidth = 12; sCtx.strokeRect(20, 20, 472, 472);
        sCtx.fillStyle = '#94A3B8'; sCtx.font = '600 26px monospace'; sCtx.textAlign = 'center';
        sCtx.fillText('VAULT UNLOCKED', 256, 190);
        sCtx.fillStyle = '#4ADE80'; sCtx.font = '700 34px monospace';
        sCtx.fillText('READ CLUE CHIPS BELOW', 256, 280);
        sTex.needsUpdate = true;
      }
      if (opened) paintSecret();

      const raycaster = new THREE.Raycaster(); raycaster.layers.set(1);
      const ptr = new THREE.Vector2();
      let down = { x: 0, y: 0 };
      const onDown = (e) => { down = { x: e.clientX, y: e.clientY }; };
      const onUp = (e) => {
        if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 18 || opened) return;
        const r = renderer.domElement.getBoundingClientRect();
        ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1;
        ptr.y = -((e.clientY - r.top) / r.height) * 2 + 1;
        raycaster.setFromCamera(ptr, camera);
        const hits = raycaster.intersectObjects(hitboxes, false);
        if (!hits.length) return;
        if (hits[0].object.userData.blocker) {
          options.onUpdate(seq.length, false, 'ติดโล่แดง! รอจังหวะโล่หมุนเปิดช่องก่อนค่อยคลิกเสา');
          return;
        }
        const id = hits[0].object.userData.id;
        if (id === SEQUENCE[seq.length]) {
          seq.push(id);
          if (seq.length === SEQUENCE.length) {
            opened = true; paintSecret();
            options.onUpdate(seq.length, true, 'เปิดตู้เซฟ 3D สำเร็จ! เรียงชิ้นส่วนรหัสด้านล่างตามลำดับ #1 → #N');
          } else {
            options.onUpdate(seq.length, false, 'เปิดเสา ' + LABELS[id] + ' สำเร็จ (' + seq.length + '/4)');
          }
        } else {
          seq = [];
          options.onUpdate(0, false, 'ผิดลำดับ! รีเซ็ตเสาใหม่ — หมุนดูใต้ฐาน Vault 3D ก่อนนะ');
        }
      };
      renderer.domElement.addEventListener('pointerdown', onDown);
      renderer.domElement.addEventListener('pointerup', onUp);

      options.bindControls({
        toggleExplode: () => { exploded = !exploded; return exploded; },
        resetCam: () => { camera.position.set(0, 2.6, 7.2); controls.target.set(0, 0, 0); controls.update(); },
        peekBase: () => { camera.position.set(0, -2.1, 3.25); controls.target.set(0, -1.05, 0); controls.update(); }
      });

      const clock = new THREE.Clock();
      let disposed = false, fid = 0;
      const afterDraw = createAfterDraw(renderer, () => disposed, id => { fid = id; });

      function tick() {
        if (disposed) return;
        const dt = Math.min(0.05, clock.getDelta());
        const el = clock.getElapsedTime();
        const tier = options.getTier();
        controls.update();
        core.rotation.y += dt * 0.7;
        g1.rotation.z += dt * 0.9;
        g2.rotation.y -= dt * 0.65;
        bPlateMat.emissiveIntensity = tier >= 1 ? 1.45 : 0.45;

        const openF = opened ? 1.0 : (tier >= 2 || exploded ? 0.65 : 0.0);
        const rad = THREE.MathUtils.damp(petals[0].mesh.position.length(), 1.32 + openF * 1.15, 6, dt);
        petals.forEach(p => p.mesh.position.copy(p.dir).multiplyScalar(rad));
        topCap.position.y = THREE.MathUtils.damp(topCap.position.y, 1.05 + openF * 1.25, 6, dt);
        holoMat.opacity = THREE.MathUtils.damp(holoMat.opacity, opened ? 1 : 0, 5, dt);
        holo.lookAt(camera.position);

        blockers.forEach(b => {
          b.mesh.visible = !opened && tier < 3;
          const ang = el * (tier >= 2 ? 1.0 : 1.75) + b.phase;
          b.mesh.position.set(Math.cos(ang) * 0.78, 0.32, Math.sin(ang) * 0.78);
          b.mesh.lookAt(camera.position.x, b.mesh.getWorldPosition(new THREE.Vector3()).y, camera.position.z);
        });

        visuals.forEach((v, id) => {
          v.g.position.y = v.baseY + Math.sin(el * 2 + v.baseY) * 0.08;
          v.g.children[0].rotation.y += dt * 1.1;
          const isNext = tier >= 2 && id === SEQUENCE[seq.length];
          v.m.emissiveIntensity = THREE.MathUtils.damp(v.m.emissiveIntensity, (opened || seq.includes(id)) ? 1.6 : (isNext ? 1.1 : 0.3), 8, dt);
        });

        renderer.render(scene, camera);
        if (isSw) afterDraw(tick); else fid = requestAnimationFrame(tick);
      }
      tick();

      return () => {
        disposed = true;
        stopRo();
        cancelAnimationFrame(fid); clearTimeout(fid);
        renderer.domElement.removeEventListener('pointerdown', onDown);
        renderer.domElement.removeEventListener('pointerup', onUp);
        controls.dispose(); renderer.dispose();
      };
    };

    // ========== STAGE 6: 3D BINARY MATRIX HOVER-ROVER ==========
    window.__MOUNT_MATRIX_3D__ = function (container, opts) {
      const setup = createRenderer(container, opts.onWebglLost);
      if (!setup) return () => {};
      const { renderer, isSw, w, h } = setup;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x070a0f);
      scene.fog = new THREE.FogExp2(0x070a0f, 0.036);
      const pmrem = new THREE.PMREMGenerator(renderer);
      const re = new RoomEnvironment();
      scene.environment = pmrem.fromScene(re, 0.04).texture;
      re.dispose(); pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 80);
      camera.position.set(0, 10.5, 11.8);
      camera.lookAt(0, 0.5, -1);
      const stopRo = observeResize(container, renderer, camera);

      scene.add(new THREE.HemisphereLight(0x7dd3fc, 0x1e293b, 0.85));
      const key = new THREE.DirectionalLight(0xffffff, 1.9); key.position.set(5, 12, 7); scene.add(key);

      const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshStandardMaterial({ color: 0x0b0f15, roughness: 0.78 }));
      floor.rotation.x = -Math.PI / 2; scene.add(floor);
      scene.add(new THREE.GridHelper(15.2, 16, 0x22c55e, 0x16202b));

      const ledMods = [];
      const ledWall = new THREE.Group(); ledWall.position.set(0, 1.65, -7.3); scene.add(ledWall);
      ledWall.add(new THREE.Mesh(new THREE.BoxGeometry(11.6, 2.2, 0.25), new THREE.MeshStandardMaterial({ color: 0x101620 })));
      for (let i = 0; i < 8; i++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.25, 0.35), new THREE.MeshStandardMaterial({ color: 0x18202c }));
        b.position.set(-4.55 + i * 1.3, 0, 0.2);
        ledWall.add(b); ledMods.push(b);
      }

      const rover = new THREE.Group();
      const hullMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x14532d, emissiveIntensity: 0.65 });
      const hull = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 1.1), hullMat); hull.position.y = 0.45;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.06, 12, 32), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      halo.rotation.x = Math.PI / 2; halo.position.y = 0.22;
      rover.add(hull, halo); rover.position.set(0, 0, 4.8); scene.add(rover);

      const lMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 14.5, 12), lMat); l1.rotation.z = Math.PI / 2; l1.position.y = 0.48;
      const l2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 14.5, 12), lMat); l2.rotation.x = Math.PI / 2; l2.position.y = 0.48;
      scene.add(l1, l2);

      const cubesGroup = new THREE.Group(); scene.add(cubesGroup);
      let cubes = [];
      function makeTex(ch, gold) {
        const c = document.createElement('canvas'); c.width = 256; c.height = 256;
        const x = c.getContext('2d');
        x.fillStyle = gold ? '#1A1405' : '#0B1218'; x.fillRect(0, 0, 256, 256);
        x.strokeStyle = gold ? '#FACC15' : '#38BDF8'; x.lineWidth = 14; x.strokeRect(12, 12, 232, 232);
        x.fillStyle = gold ? '#FEF08A' : '#E0F2FE'; x.font = '700 132px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(ch, 128, 134);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
      }

      function buildWave(wIdx, tier) {
        cubes.forEach(c => { cubesGroup.remove(c.m); c.mat.dispose(); c.tex.dispose(); });
        cubes = [];
        const bits = opts.binaryRows[wIdx] || '01000001';
        for (let i = 0; i < 8; i++) {
          const on = bits[i] === '1';
          ledMods[i].material.color.setHex(on ? 0x4ade80 : 0x18202c);
          ledMods[i].material.emissive.setHex(on ? 0x22c55e : 0x090d14);
          ledMods[i].material.emissiveIntensity = on ? 1.45 : 0.1;
          ledMods[i].position.z = on ? 0.34 : 0.16;
        }
        const target = String.fromCharCode(parseInt(bits, 2));
        const pool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').filter(c => c !== target).sort(() => Math.random() - 0.5);
        const list = [target, ...pool.slice(0, tier >= 2 ? 1 : 3)].sort(() => Math.random() - 0.5);
        const pos = list.length === 2 ? [[-3.4, -2.1], [3.4, -2.1]] : [[-4.2, -2.8], [4.2, -2.8], [-3.8, 1.8], [3.8, 1.8]];
        list.forEach((ch, idx) => {
          const tex = makeTex(ch, tier >= 3 && ch === target);
          const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3 });
          const m = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), mat);
          m.position.set(pos[idx][0], 0.75, pos[idx][1]);
          cubesGroup.add(m);
          cubes.push({ m, mat, tex, ch, isTarget: ch === target });
        });
      }

      const st = { status: 'READY', px: 0, pz: 4.8, hp: 3, inv: 0, dash: 0, cd: 0, dx: 0, dz: -1, wave: 0, cap: [], keys: {}, joy: { x: 0, y: 0 } };
      buildWave(0, opts.getTier());

      const kd = (e) => { st.keys[e.code] = true; if (e.code === 'Space' && st.status === 'PLAYING' && st.cd <= 0) { st.dash = 0.22; st.inv = 0.28; st.cd = 1.6; } };
      const ku = (e) => { st.keys[e.code] = false; };
      window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);

      opts.bindApi({
        start: () => {
          const tier = opts.getTier();
          st.status = 'PLAYING'; st.px = 0; st.pz = 4.8; st.hp = tier >= 2 ? 5 : 3;
          st.inv = 0.8; st.wave = 0; st.cap = [];
          buildWave(0, tier);
          opts.onHud(st.hp, tier >= 2 ? 5 : 3, 0, '', 'PLAYING');
        },
        dash: () => { if (st.status === 'PLAYING' && st.cd <= 0) { st.dash = 0.22; st.inv = 0.28; st.cd = 1.6; } },
        setJoy: (x, y) => { st.joy = { x, y }; }
      });

      let disposed = false, fid = 0, lastTier = opts.getTier();
      const clock = new THREE.Clock();
      const afterDraw = createAfterDraw(renderer, () => disposed, id => { fid = id; });

      function tick() {
        if (disposed) return;
        const dt = Math.min(0.05, clock.getDelta());
        const el = clock.getElapsedTime();
        const tier = opts.getTier();
        if (tier !== lastTier) { lastTier = tier; buildWave(st.wave, tier); }

        const ls = tier >= 1 ? 0.85 : 1.45;
        l1.position.z = Math.sin(el * ls) * 4.5;
        l2.position.x = Math.cos(el * ls * 0.9) * 4.8;
        l1.visible = l2.visible = tier < 3;
        cubes.forEach(c => { c.m.rotation.y += dt * 1.4; });

        if (st.status === 'PLAYING') {
          if (st.inv > 0) st.inv = Math.max(0, st.inv - dt);
          if (st.cd > 0) st.cd = Math.max(0, st.cd - dt);
          let vx = st.joy.x, vz = st.joy.y;
          if (st.keys.KeyW || st.keys.ArrowUp) vz -= 1;
          if (st.keys.KeyS || st.keys.ArrowDown) vz += 1;
          if (st.keys.KeyA || st.keys.ArrowLeft) vx -= 1;
          if (st.keys.KeyD || st.keys.ArrowRight) vx += 1;
          let spd = 5.4;
          if (st.dash > 0) { st.dash -= dt; vx = st.dx; vz = st.dz; spd = 13; }
          else { const m = Math.hypot(vx, vz); if (m > 1) { vx /= m; vz /= m; } if (m > 0.1) { st.dx = vx / Math.max(1, m); st.dz = vz / Math.max(1, m); } }
          st.px = Math.max(-6.9, Math.min(6.9, st.px + vx * spd * dt));
          st.pz = Math.max(-6.5, Math.min(6.9, st.pz + vz * spd * dt));
          rover.position.set(st.px, 0, st.pz);
          if (tier < 3 && st.inv <= 0 && (Math.abs(st.pz - l1.position.z) < 0.55 || Math.abs(st.px - l2.position.x) < 0.55)) {
            st.hp--; st.inv = 1.1;
            opts.onHud(st.hp, tier >= 2 ? 5 : 3, st.wave, st.cap.join(''), st.hp <= 0 ? 'LOST' : 'PLAYING');
            if (st.hp <= 0) st.status = 'LOST';
          }
          for (const c of cubes) {
            if (Math.hypot(st.px - c.m.position.x, st.pz - c.m.position.z) < 1.05) {
              if (c.isTarget) {
                st.cap.push(c.ch);
                if (st.wave + 1 >= opts.binaryRows.length) {
                  st.status = 'WON';
                  opts.onHud(st.hp, tier >= 2 ? 5 : 3, st.wave, st.cap.join(''), 'WON');
                } else {
                  st.wave++; st.inv = 0.7; buildWave(st.wave, tier);
                  opts.onHud(st.hp, tier >= 2 ? 5 : 3, st.wave, st.cap.join(''), 'PLAYING');
                }
              } else if (st.inv <= 0 && tier < 3) {
                st.hp--; st.inv = 1.1;
                opts.onHud(st.hp, tier >= 2 ? 5 : 3, st.wave, st.cap.join(''), st.hp <= 0 ? 'LOST' : 'PLAYING');
                if (st.hp <= 0) st.status = 'LOST';
              }
              break;
            }
          }
        }
        renderer.render(scene, camera);
        if (isSw) afterDraw(tick); else fid = requestAnimationFrame(tick);
      }
      tick();

      return () => {
        disposed = true;
        stopRo();
        cancelAnimationFrame(fid); clearTimeout(fid);
        window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
        cubes.forEach(c => { c.mat.dispose(); c.tex.dispose(); });
        renderer.dispose();
      };
    };

    // ========== STAGE 8: 3D DOUBLE-HELIX DNA BIO-CORE BOSS ==========
    window.__MOUNT_BOSS_3D__ = function (container, opts) {
      const setup = createRenderer(container, opts.onWebglLost);
      if (!setup) return () => {};
      const { renderer, isSw, w, h } = setup;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x070a0f);
      scene.fog = new THREE.FogExp2(0x070a0f, 0.032);
      const pmrem = new THREE.PMREMGenerator(renderer);
      const re = new RoomEnvironment();
      scene.environment = pmrem.fromScene(re, 0.04).texture;
      re.dispose(); pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 90);
      camera.position.set(0, 9.5, 13.5);
      camera.lookAt(0, 1.0, 0);
      const stopRo = observeResize(container, renderer, camera);

      scene.add(new THREE.HemisphereLight(0x7dd3fc, 0x1e293b, 0.85));
      const key = new THREE.DirectionalLight(0xfff1e0, 2.0); key.position.set(6, 12, 7); scene.add(key);

      const floor = new THREE.Mesh(new THREE.CylinderGeometry(8.4, 8.7, 0.35, 48), new THREE.MeshStandardMaterial({ color: 0x0b0f16, roughness: 0.75 }));
      floor.position.y = -0.18; scene.add(floor);
      scene.add(new THREE.PolarGridHelper(8.4, 12, 6, 64, 0x22c55e, 0x16202b));

      const helix = new THREE.Group(); scene.add(helix);
      const sAMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x14532d, emissiveIntensity: 0.8 });
      const sBMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.8 });
      const bGeo = new THREE.SphereGeometry(0.24, 14, 14);
      for (let i = 0; i < 12; i++) {
        const y = 0.55 + i * 0.36, ang = i * 0.55;
        const a = new THREE.Mesh(bGeo, sAMat); a.position.set(Math.cos(ang)*0.9, y, Math.sin(ang)*0.9);
        const b = new THREE.Mesh(bGeo, sBMat); b.position.set(-Math.cos(ang)*0.9, y, -Math.sin(ang)*0.9);
        helix.add(a, b);
      }

      const CODONS = ['CCA', 'TAA', 'AAA', 'TGA', 'TTT', 'CTT', 'ATA'];
      const nodes = CODONS.map((lbl, idx) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.7, 0.95), new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x166534 }));
        scene.add(m);
        return { m, hp: 2, alive: !opts.initiallyDefeated, off: (Math.PI * 2 * idx) / CODONS.length };
      });
      if (opts.initiallyDefeated) nodes.forEach(n => { n.m.visible = false; });

      const player = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.25, 4), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e }));
      player.rotation.x = -Math.PI / 2; player.position.set(0, 0.52, 6.4); scene.add(player);

      const waveMesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 12, 64), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      waveMesh.rotation.x = Math.PI / 2; waveMesh.position.y = 0.26; waveMesh.visible = false; scene.add(waveMesh);
      const warnMesh = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.06, 8, 48), new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 }));
      warnMesh.rotation.x = Math.PI / 2; warnMesh.position.y = 0.24; warnMesh.visible = false; scene.add(warnMesh);

      const bolts = [];
      const bBoltGeo = new THREE.SphereGeometry(0.18, 8, 8);
      const bBoltMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });

      const st = { status: opts.initiallyDefeated ? 'DEFEATED' : 'READY', px: 0, pz: 6.4, hp: 3, inv: 0, jump: 0, fcd: 0, held: false, autoFire: false, wr: 1, wcd: 1.5, keys: {}, joy: { x: 0, y: 0 } };
      const kd = (e) => { st.keys[e.code] = true; if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && st.status === 'PLAYING' && st.jump <= 0) st.jump = 0.56; };
      const ku = (e) => { st.keys[e.code] = false; };
      window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);

      opts.bindApi({
        start: () => {
          const tier = opts.getTier();
          st.status = 'PLAYING'; st.px = 0; st.pz = 6.4; st.hp = tier >= 1 ? 5 : 3;
          st.inv = 0.8; st.jump = 0; waveMesh.visible = false; warnMesh.visible = false; st.wcd = 1.4;
          nodes.forEach(n => { n.hp = 2; n.alive = true; n.m.visible = true; });
          opts.onHud(st.hp, tier >= 1 ? 5 : 3, 0, 'PLAYING');
        },
        jump: () => { if (st.status === 'PLAYING' && st.jump <= 0) st.jump = 0.56; },
        fire: (v) => { st.held = v; },
        setAutoFire: (v) => { st.autoFire = v; },
        setJoy: (x, y) => { st.joy = { x, y }; }
      });

      let disposed = false, fid = 0;
      const clock = new THREE.Clock();
      const afterDraw = createAfterDraw(renderer, () => disposed, id => { fid = id; });

      function tick() {
        if (disposed) return;
        const dt = Math.min(0.05, clock.getDelta());
        const el = clock.getElapsedTime();
        const tier = opts.getTier();

        helix.rotation.y += dt * 0.9;
        nodes.forEach(n => {
          if (!n.alive) return;
          const ang = n.off + el * 0.72;
          n.m.position.set(Math.cos(ang) * 3.45, 1.05, Math.sin(ang) * 3.45);
          n.m.rotation.y += dt * 1.3;
        });

        if (st.status === 'PLAYING') {
          if (st.inv > 0) st.inv = Math.max(0, st.inv - dt);
          if (st.fcd > 0) st.fcd = Math.max(0, st.fcd - dt);
          if (st.jump > 0) st.jump = Math.max(0, st.jump - dt);

          let vx = st.joy.x, vz = st.joy.y;
          if (st.keys.KeyW || st.keys.ArrowUp) vz -= 1;
          if (st.keys.KeyS || st.keys.ArrowDown) vz += 1;
          if (st.keys.KeyA || st.keys.ArrowLeft) vx -= 1;
          if (st.keys.KeyD || st.keys.ArrowRight) vx += 1;
          const m = Math.hypot(vx, vz); if (m > 1) { vx /= m; vz /= m; }
          st.px += vx * 6.2 * dt; st.pz += vz * 6.2 * dt;
          const d = Math.hypot(st.px, st.pz);
          if (d > 7.5) { st.px = st.px / d * 7.5; st.pz = st.pz / d * 7.5; }
          if (d < 2.2 && d > 0.01) { st.px = st.px / d * 2.2; st.pz = st.pz / d * 2.2; }
          const jh = st.jump > 0 ? Math.sin((st.jump / 0.56) * Math.PI) * 1.45 : 0;
          player.position.set(st.px, 0.52 + jh, st.pz);
          player.rotation.y = Math.atan2(-st.px, -st.pz);

          if ((st.keys.Space || st.held || st.autoFire) && st.fcd <= 0) {
            let dx = -st.px, dz = -st.pz;
            if (tier >= 2) {
              let bd = Infinity;
              for (const n of nodes) {
                if (!n.alive) continue;
                const nd = Math.hypot(n.m.position.x - st.px, n.m.position.z - st.pz);
                if (nd < bd) { bd = nd; dx = n.m.position.x - st.px; dz = n.m.position.z - st.pz; }
              }
            }
            const len = Math.max(0.01, Math.hypot(dx, dz));
            const bm = new THREE.Mesh(bBoltGeo, bBoltMat);
            bm.position.set(st.px, 0.72, st.pz); scene.add(bm);
            bolts.push({ m: bm, vx: dx / len * 16, vz: dz / len * 16, life: 1.2 });
            st.fcd = 0.2;
          }

          for (let i = bolts.length - 1; i >= 0; i--) {
            const b = bolts[i];
            b.m.position.x += b.vx * dt; b.m.position.z += b.vz * dt; b.life -= dt;
            let rem = false;
            for (const n of nodes) {
              if (!n.alive) continue;
              if (Math.hypot(b.m.position.x - n.m.position.x, b.m.position.z - n.m.position.z) < 0.95) {
                n.hp--;
                if (n.hp <= 0) {
                  n.alive = false; n.m.visible = false;
                  const dest = nodes.filter(x => !x.alive).length;
                  if (dest === nodes.length) {
                    st.status = 'DEFEATED'; waveMesh.visible = false; warnMesh.visible = false;
                    opts.onHud(st.hp, tier >= 1 ? 5 : 3, dest, 'DEFEATED');
                  } else {
                    opts.onHud(st.hp, tier >= 1 ? 5 : 3, dest, 'PLAYING');
                  }
                }
                rem = true; break;
              }
            }
            if (rem || b.life <= 0) { scene.remove(b.m); bolts.splice(i, 1); }
          }

          if (waveMesh.visible) {
            warnMesh.visible = false;
            st.wr += (tier >= 1 ? 3.2 : 5.0) * dt;
            waveMesh.scale.setScalar(st.wr);
            if (tier < 3 && st.inv <= 0 && jh < 0.45 && Math.abs(d - st.wr) < 0.45) {
              st.hp--; st.inv = 1.1;
              opts.onHud(st.hp, tier >= 1 ? 5 : 3, nodes.filter(x => !x.alive).length, st.hp <= 0 ? 'LOST' : 'PLAYING');
              if (st.hp <= 0) st.status = 'LOST';
            }
            if (st.wr > 8.8) { waveMesh.visible = false; st.wcd = tier >= 1 ? 1.9 : 1.15; }
          } else {
            st.wcd -= dt;
            warnMesh.visible = st.wcd <= 0.6 && st.wcd > 0;
            if (warnMesh.visible) warnMesh.scale.setScalar(1 + (0.6 - st.wcd) * 0.45);
            if (st.wcd <= 0) { warnMesh.visible = false; st.wr = 1.2; waveMesh.scale.setScalar(1.2); waveMesh.visible = true; }
          }
        }
        renderer.render(scene, camera);
        if (isSw) afterDraw(tick); else fid = requestAnimationFrame(tick);
      }
      tick();

      return () => {
        disposed = true;
        stopRo();
        cancelAnimationFrame(fid); clearTimeout(fid);
        window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
        renderer.dispose();
      };
    };
  </script>

  <script>
    (function () {
      const STORAGE_KEY = 'game_outside_game_progress_v3';
      const MORSE_MAP = {
        A:'.-',B:'-...',C:'-.-.',D:'-..',E:'.',F:'..-.',G:'--.',H:'....',
        I:'..',J:'.---',K:'-.-',L:'.-..',M:'--',N:'-.',O:'---',P:'.--.',
        Q:'--.-',R:'.-.',S:'...',T:'-',U:'..-',V:'...-',W:'.--',X:'-..-',
        Y:'-.--',Z:'--..','0':'-----','1':'.----','2':'..---','3':'...--',
        '4':'....-','5':'.....','6':'-....','7':'--...','8':'---..','9':'----.'
      };
      const DTMF = {
        '1':[697,1209],'2':[697,1336],'3':[697,1477],
        '4':[770,1209],'5':[770,1336],'6':[770,1477],
        '7':[852,1209],'8':[852,1336],'9':[852,1477],
        '0':[941,1336]
      };

      const isSetupMode = new URLSearchParams(window.location.search).get('setup') === 'true';
      function norm(v) { return (v || '').trim().toUpperCase(); }
      function sha256(v) { return CryptoJS.SHA256(norm(v)).toString(CryptoJS.enc.Hex); }
      function loadProgress() {
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (raw) return JSON.parse(raw);
        } catch (e) {}
        return { unlockedStage: 1, answers: {} };
      }
      function saveProgress(p) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch (e) {}
      }

      let progress = loadProgress();
      let currentView = progress.unlockedStage;
      let audioCtx = null;
      let audioTimers = [];
      let audioSpeed = 1.0;
      let isPlayingAudio = false;
      let diffTiers = {};
      let activeCleanup = null;

      function stopAudio() {
        isPlayingAudio = false;
        audioTimers.forEach(clearTimeout);
        audioTimers = [];
        if (audioCtx) { try { audioCtx.close(); } catch (e) {} audioCtx = null; }
      }

      function cleanupStageRuntime() {
        stopAudio();
        if (activeCleanup) { try { activeCleanup(); } catch (e) {} activeCleanup = null; }
      }

      function playMorse(units) {
        stopAudio();
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx || !units.length) return;
        audioCtx = new Ctx();
        isPlayingAudio = true;
        const unitSec = 0.095 / audioSpeed;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine'; osc.frequency.value = 660;
        gain.gain.setValueAtTime(0, audioCtx.currentTime);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start();
        let cursor = audioCtx.currentTime + 0.06;
        units.forEach((u) => {
          const dur = Math.abs(u) * unitSec;
          if (u > 0) {
            gain.gain.setValueAtTime(0.0001, cursor);
            gain.gain.linearRampToValueAtTime(0.25, cursor + 0.006);
            gain.gain.setValueAtTime(0.25, Math.max(cursor + 0.006, cursor + dur - 0.006));
            gain.gain.linearRampToValueAtTime(0.0001, cursor + dur);
          }
          cursor += dur;
        });
        audioTimers.push(setTimeout(() => { stopAudio(); }, Math.max(0, (cursor - audioCtx.currentTime) * 1000 + 80)));
      }

      function playDtmf(tones) {
        stopAudio();
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx || !tones.length) return;
        audioCtx = new Ctx();
        isPlayingAudio = true;
        const toneDur = 0.28 / audioSpeed;
        const gapDur = 0.14 / audioSpeed;
        let cursor = audioCtx.currentTime + 0.05;
        tones.forEach(([lo, hi]) => {
          const o1 = audioCtx.createOscillator(), o2 = audioCtx.createOscillator(), g = audioCtx.createGain();
          o1.frequency.value = lo; o2.frequency.value = hi;
          g.gain.setValueAtTime(0.0001, cursor);
          g.gain.linearRampToValueAtTime(0.18, cursor + 0.01);
          g.gain.setValueAtTime(0.18, cursor + toneDur - 0.01);
          g.gain.linearRampToValueAtTime(0.0001, cursor + toneDur);
          o1.connect(g); o2.connect(g); g.connect(audioCtx.destination);
          o1.start(cursor); o2.start(cursor);
          o1.stop(cursor + toneDur + 0.01); o2.stop(cursor + toneDur + 0.01);
          cursor += toneDur + gapDur;
        });
        audioTimers.push(setTimeout(() => { stopAudio(); }, Math.max(0, (cursor - audioCtx.currentTime) * 1000 + 80)));
      }

      function decodeUnitsToVisualGroups(units) {
        const groups = []; let cur = '';
        for (const u of units) {
          if (u > 0) cur += u === 1 ? '·' : '—';
          else if (u <= -3) { if (cur) { groups.push(cur); cur = ''; } if (u === -7) groups.push('/'); }
        }
        if (cur) groups.push(cur);
        return groups;
      }

      function renderNav() {
        const topNav = document.getElementById('top-nav');
        const actionBtn = document.getElementById('top-action-btn');
        if (isSetupMode) {
          topNav.innerHTML = '<span class="text-xs font-mono text-orange-400">โหมดผู้สร้าง (Creator Setup Mode)</span>';
          actionBtn.textContent = 'กลับหน้าเกม';
          actionBtn.onclick = () => { window.location.href = window.location.pathname; };
          return;
        }
        actionBtn.textContent = 'เริ่มเล่นใหม่';
        actionBtn.onclick = () => {
          cleanupStageRuntime();
          progress = { unlockedStage: 1, answers: {} };
          saveProgress(progress);
          diffTiers = {};
          currentView = 1;
          document.getElementById('fireworks-canvas').classList.add('hidden');
          render();
        };
        const latest = progress.unlockedStage === 9 ? 8 : progress.unlockedStage;
        topNav.innerHTML = \`
          <button type="button" data-nav="1" class="\${currentView === 1 ? 'text-emerald-400 underline underline-offset-8' : 'text-zinc-300'} cursor-pointer">ด่านเริ่มต้น</button>
          <button type="button" data-nav="\${latest}" class="\${currentView > 1 && currentView < 9 ? 'text-emerald-400 underline underline-offset-8' : 'text-zinc-300'} cursor-pointer">ด่านล่าสุด (\${latest}/8)</button>
          <button type="button" data-nav="9" \${progress.unlockedStage < 9 ? 'disabled' : ''} class="\${currentView === 9 ? 'text-orange-400 underline underline-offset-8' : (progress.unlockedStage === 9 ? 'text-zinc-300 cursor-pointer' : 'text-zinc-600 cursor-not-allowed')}">\${progress.unlockedStage < 9 ? '🔒 ' : ''}ของขวัญ</button>
        \`;
        topNav.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => {
          const id = Number(b.getAttribute('data-nav'));
          if (progress.unlockedStage >= id) { cleanupStageRuntime(); currentView = id; render(); }
        });
      }

      function renderStageStepper() {
        const items = [
          { id: 1, s: '1. Signal 2D' }, { id: 2, s: '2. UV Scan 3D' }, { id: 3, s: '3. Breach 2D' }, { id: 4, s: '4. Vault 3D' },
          { id: 5, s: '5. DTMF 2D' }, { id: 6, s: '6. Matrix 3D' }, { id: 7, s: '7. Cipher 2D' }, { id: 8, s: '8. DNA 3D' }, { id: 9, s: 'ของขวัญ' }
        ];
        return '<nav class="mb-4 max-w-full overflow-x-auto pb-1 sm:mb-6"><div class="flex min-w-max items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#0D1015] p-1.5">' +
          items.map(it => {
            const un = progress.unlockedStage >= it.id;
            const act = currentView === it.id;
            const cls = act
              ? (it.id === 9 ? 'border-orange-500/60 bg-orange-500/15 text-orange-300 font-semibold' : 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300 font-semibold')
              : (un ? 'border-transparent text-zinc-300 hover:bg-zinc-800/80 cursor-pointer' : 'border-transparent text-zinc-600 cursor-not-allowed');
            return \`<button type="button" data-step="\${it.id}" \${act ? 'data-active-step="1"' : ''} \${un ? '' : 'disabled'} class="min-h-[40px] rounded-lg border px-3 py-1.5 font-mono text-xs whitespace-nowrap shrink-0 \${cls}">\${un ? (progress.unlockedStage > it.id ? '✓ ' : '') : '🔒 '}\${it.s}</button>\`;
          }).join('') + '</div></nav>';
      }

      function renderDifficultyHtml(stageId, tiers, extraHtml) {
        const lvl = diffTiers[stageId] || 0;
        const statusText = lvl === 0 ? 'ระดับปกติ' : ('คำใบ้และตัวช่วย: ขั้นที่ ' + lvl + '/3');
        return \`
          <div class="mt-6 border-t border-zinc-800/80 pt-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <button type="button" id="diff-trigger-\${stageId}" \${lvl >= 3 ? 'disabled' : ''} class="min-h-[44px] rounded-lg border px-4 py-2 text-sm font-medium whitespace-nowrap \${lvl >= 3 ? 'border-zinc-800 bg-zinc-900/40 text-zinc-500 cursor-not-allowed' : 'border-orange-500/45 bg-orange-500/10 text-orange-300 hover:bg-orange-500/20 cursor-pointer'}">
                \${lvl >= 3 ? 'เปิดคำใบ้ครบ 3 ขั้นแล้ว' : 'ขอคำใบ้ / ลดความยาก (ขั้น ' + (lvl + 1) + '/3)'}
              </button>
              <span id="diff-status-\${stageId}" class="text-xs font-mono text-zinc-400 tabular-nums">\${statusText}</span>
            </div>
            <div id="diff-gate-\${stageId}" class="hidden mt-4 rounded-xl border border-orange-500/40 bg-[#080A0D] p-4 space-y-3"></div>
            <div id="diff-active-\${stageId}" class="\${lvl > 0 ? 'mt-4 space-y-2.5 rounded-xl border border-orange-500/30 bg-[#0D1015] p-4' : 'hidden'}">
              \${lvl > 0 ? '<div class="grid gap-2 sm:grid-cols-3">' + tiers.slice(0, lvl).map(t => \`<div class="rounded-lg border border-zinc-800 bg-[#080A0D] p-2.5 text-xs space-y-1"><div class="font-mono font-semibold text-emerald-400">\${t.title}</div><div class="text-zinc-300">\${t.desc}</div>\${t.hint ? '<div class="pt-1 border-t border-zinc-800/80 text-orange-200 leading-relaxed">คำใบ้: ' + t.hint + '</div>' : ''}</div>\`).join('') + '</div>' + (lvl >= 3 && extraHtml ? '<div class="pt-1">' + extraHtml + '</div>' : '') : ''}
            </div>
          </div>\`;
      }

      function bindDifficultyGate(stageId, tiers, extraHtml, onUnlocked) {
        const btn = document.getElementById('diff-trigger-' + stageId);
        const gateEl = document.getElementById('diff-gate-' + stageId);
        if (!btn || !gateEl) return;
        let cd = 0, iv = null, needle = 15, dir = 1, miss = 0, raf = 0;

        btn.onclick = () => {
          const nextLvl = (diffTiers[stageId] || 0) + 1;
          if (nextLvl > 3) return;
          if (!gateEl.classList.contains('hidden')) {
            gateEl.classList.add('hidden');
            clearInterval(iv); cancelAnimationFrame(raf);
            return;
          }
          cd = nextLvl === 1 ? 3 : nextLvl === 2 ? 5 : 7;
          miss = 0;
          gateEl.classList.remove('hidden');
          const zw = Math.min(40, nextLvl === 1 ? 28 : nextLvl === 2 ? 22 : 18);
          gateEl.innerHTML = \`
            <div class="flex justify-between text-xs font-mono text-orange-400">
              <span>ปลดล็อกคำใบ้และตัวช่วย ขั้น \${nextLvl}/3</span>
              <span id="dg-cd-\${stageId}" class="tabular-nums">รอเวลา \${cd}s</span>
            </div>
            <p class="text-xs text-zinc-300">รอเวลาให้ครบแล้วกด <b class="text-white">ล็อกเข็ม</b> ให้ตรงโซนสีส้ม (\${tiers[nextLvl - 1].title})</p>
            <div class="relative h-8 w-full overflow-hidden rounded-lg border border-zinc-700 bg-[#10141A]">
              <div id="dg-zone-\${stageId}" class="absolute top-0 bottom-0 border-x border-orange-400 bg-orange-500/30" style="left:\${50-zw/2}%;width:\${zw}%"></div>
              <div id="dg-needle-\${stageId}" class="absolute top-0 bottom-0 w-1.5 -translate-x-1/2 bg-emerald-400" style="left:15%"></div>
            </div>
            <p id="dg-err-\${stageId}" class="hidden text-xs text-orange-400"></p>
            <button id="dg-lock-\${stageId}" type="button" class="min-h-[40px] rounded-lg bg-orange-500 px-4 text-xs font-semibold text-zinc-950 cursor-pointer">ล็อกเข็ม</button>
          \`;

          const nEl = document.getElementById('dg-needle-' + stageId);
          let lastT = performance.now();
          function anim(now) {
            if (gateEl.classList.contains('hidden')) return;
            const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
            needle += dir * (1.05 + nextLvl * 0.28) * 90 * dt;
            if (needle >= 96) { needle = 96; dir = -1; } else if (needle <= 4) { needle = 4; dir = 1; }
            if (nEl) nEl.style.left = needle + '%';
            raf = requestAnimationFrame(anim);
          }
          raf = requestAnimationFrame(anim);

          clearInterval(iv);
          iv = setInterval(() => {
            cd = Math.max(0, cd - 1);
            const cEl = document.getElementById('dg-cd-' + stageId);
            if (cEl) cEl.textContent = cd > 0 ? 'รอเวลา ' + cd + 's' : 'พร้อมกดล็อก';
            if (cd === 0) clearInterval(iv);
          }, 1000);

          document.getElementById('dg-lock-' + stageId).onclick = () => {
            const errEl = document.getElementById('dg-err-' + stageId);
            if (cd > 0) { errEl.textContent = 'รอเวลาอีก ' + cd + ' วินาทีก่อนกดล็อก'; errEl.classList.remove('hidden'); return; }
            const wCur = Math.min(40, (nextLvl === 1 ? 28 : nextLvl === 2 ? 22 : 18) + miss * 4);
            if (needle >= 50 - wCur / 2 && needle <= 50 + wCur / 2) {
              clearInterval(iv); cancelAnimationFrame(raf);
              gateEl.classList.add('hidden');
              diffTiers[stageId] = nextLvl;
              if (onUnlocked) {
                onUnlocked(nextLvl);
                btn.disabled = nextLvl >= 3;
                btn.textContent = nextLvl >= 3 ? 'เปิดคำใบ้ครบ 3 ขั้นแล้ว' : 'ขอคำใบ้ / ลดความยาก (ขั้น ' + (nextLvl + 1) + '/3)';
                document.getElementById('diff-status-' + stageId).textContent = 'คำใบ้และตัวช่วย: ขั้นที่ ' + nextLvl + '/3';
                const actBox = document.getElementById('diff-active-' + stageId);
                actBox.className = 'mt-4 space-y-2.5 rounded-xl border border-orange-500/30 bg-[#0D1015] p-4';
                actBox.innerHTML = '<div class="grid gap-2 sm:grid-cols-3">' + tiers.slice(0, nextLvl).map(t => \`<div class="rounded-lg border border-zinc-800 bg-[#080A0D] p-2.5 text-xs space-y-1"><div class="font-mono font-semibold text-emerald-400">\${t.title}</div><div class="text-zinc-300">\${t.desc}</div>\${t.hint ? '<div class="pt-1 border-t border-zinc-800/80 text-orange-200 leading-relaxed">คำใบ้: ' + t.hint + '</div>' : ''}</div>\`).join('') + '</div>' + (nextLvl >= 3 && extraHtml ? '<div class="pt-1">' + extraHtml + '</div>' : '');
              } else {
                render();
              }
            } else {
              miss++; cd += 2;
              const nw = Math.min(40, (nextLvl === 1 ? 28 : nextLvl === 2 ? 22 : 18) + miss * 4);
              const zEl = document.getElementById('dg-zone-' + stageId);
              if (zEl) { zEl.style.left = (50 - nw / 2) + '%'; zEl.style.width = nw + '%'; }
              errEl.textContent = 'พลาดเป้า! รอเพิ่ม +2 วินาที'; errEl.classList.remove('hidden');
            }
          };
        };
      }

      function bindJoy(padId, knobId, onVec) {
        const pad = document.getElementById(padId), knob = document.getElementById(knobId);
        if (!pad || !knob) return;
        pad.style.webkitTouchCallout = 'none';
        pad.oncontextmenu = (e) => e.preventDefault();
        const upd = (cx, cy) => {
          const r = pad.getBoundingClientRect(), mr = r.width / 2 - 14;
          let dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2), d = Math.hypot(dx, dy);
          if (d > mr) { dx = dx / d * mr; dy = dy / d * mr; }
          knob.style.transform = \`translate(\${dx}px,\${dy}px)\`;
          onVec(dx / mr, dy / mr);
        };
        pad.onpointerdown = (e) => { pad.setPointerCapture(e.pointerId); upd(e.clientX, e.clientY); };
        pad.onpointermove = (e) => { if (e.buttons > 0 || e.pressure > 0) upd(e.clientX, e.clientY); };
        pad.onpointerup = pad.onpointercancel = () => { knob.style.transform = 'translate(0,0)'; onVec(0, 0); };
      }

      function startFireworks() {
        const canvas = document.getElementById('fireworks-canvas');
        if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        canvas.classList.remove('hidden');
        const ctx = canvas.getContext('2d');
        canvas.width = window.innerWidth; canvas.height = window.innerHeight;
        let parts = [];
        const colors = ['#22C55E', '#F97316', '#FACC15', '#38BDF8', '#A78BFA'];
        function burst() {
          const x = Math.random() * canvas.width * 0.8 + canvas.width * 0.1;
          const y = Math.random() * canvas.height * 0.45 + canvas.height * 0.1;
          const col = colors[Math.floor(Math.random() * colors.length)];
          for (let i = 0; i < 40; i++) {
            const ang = (Math.PI * 2 * i) / 40, spd = Math.random() * 4 + 1.5;
            parts.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, a: 1, col });
          }
        }
        burst(); burst();
        const iv = setInterval(() => { if (currentView === 9) burst(); else clearInterval(iv); }, 1200);
        function loop() {
          if (currentView !== 9) { ctx.clearRect(0, 0, canvas.width, canvas.height); canvas.classList.add('hidden'); return; }
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          parts = parts.filter(p => p.a > 0.03);
          for (const p of parts) {
            p.x += p.vx; p.y += p.vy; p.vy += 0.045; p.vx *= 0.985; p.a *= 0.975;
            ctx.globalAlpha = p.a; ctx.fillStyle = p.col;
            ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;
          requestAnimationFrame(loop);
        }
        loop();
      }

      function renderSetup() {
        const root = document.getElementById('app-root');
        root.innerHTML = \`
          <div class="space-y-6">
            <div><div class="text-xs font-mono text-orange-400">โหมดผู้สร้าง · Creator Setup Mode</div><h1 class="mt-1 text-2xl font-bold text-white sm:text-3xl">ตั้งค่าปริศนาทั้ง 8 ด่าน</h1></div>
            <form id="setup-form" class="grid gap-4 rounded-xl border border-zinc-800 bg-[#10141A] p-5 sm:grid-cols-2">
              <input id="s-a1" required placeholder="ด่าน 1 Morse (A-Z, 0-9)" class="min-h-[44px] rounded-lg border border-zinc-700 bg-[#080A0D] px-3 font-mono text-sm uppercase text-white" />
              <input id="s-a2" required placeholder="ด่าน 2 Stego (เช่น DARKCODE)" class="min-h-[44px] rounded-lg border border-zinc-700 bg-[#080A0D] px-3 font-mono text-sm uppercase text-white" />
              <input id="s-a3" required placeholder="ด่าน 3 รางวัล 2D (เช่น ARCADE99)" class="min-h-[44px] rounded-lg border border-zinc-700 bg-[#080A0D] px-3 font-mono text-sm uppercase text-white" />
              <input id="s-a4" required placeholder="ด่าน 4 รางวัล 3D (เช่น CUBE3D)" class="min-h-[44px] rounded-lg border border-zinc-700 bg-[#080A0D] px-3 font-mono text-sm uppercase text-white" />
              <input id="s-a5" required placeholder="ด่าน 5 เบอร์ DTMF (ตัวเลข 0-9)" class="min-h-[44px] rounded-lg border border-zinc-700 bg-[#080A0D] px-3 font-mono text-sm text-white" />
              <input id="s-a6" required placeholder="ด่าน 6 Binary (เช่น HEXCODE)" class="min-h-[44px] rounded-lg border border-zinc-700 bg-[#080A0D] px-3 font-mono text-sm uppercase text-white" />
              <input id="s-a7" required placeholder="ด่าน 7 Shift K=13 (A-Z ล้วน)" class="min-h-[44px] rounded-lg border border-zinc-700 bg-[#080A0D] px-3 font-mono text-sm uppercase text-white" />
              <input id="s-a8" required placeholder="ด่าน 8 DNA + ของจริง (PART1-XXXX)" class="min-h-[44px] rounded-lg border border-zinc-700 bg-[#080A0D] px-3 font-mono text-sm uppercase text-white" />
              <input id="s-key" required placeholder="Steam Key จริง" class="min-h-[44px] rounded-lg border border-zinc-700 bg-[#080A0D] px-3 font-mono text-sm text-emerald-300 sm:col-span-2" />
              <textarea id="s-msg" rows="3" required placeholder="ข้อความอวยพรปีใหม่..." class="rounded-lg border border-zinc-700 bg-[#080A0D] p-3 text-sm text-white sm:col-span-2"></textarea>
              <button type="submit" class="min-h-[48px] rounded-lg bg-emerald-500 font-semibold text-zinc-950 sm:col-span-2 cursor-pointer">สร้าง CONFIG เข้ารหัส 8 ด่าน</button>
            </form>
            <div id="setup-out" class="hidden rounded-xl border border-emerald-500/40 bg-[#10141A] p-5 space-y-3">
              <button id="cp-cfg" type="button" class="min-h-[40px] rounded-lg bg-emerald-500 px-4 text-xs font-semibold text-zinc-950 cursor-pointer">คัดลอก CONFIG</button>
              <pre id="cfg-txt" class="max-h-72 overflow-auto rounded-lg border border-zinc-800 bg-[#080A0D] p-3 font-mono text-xs text-emerald-300"></pre>
            </div>
          </div>\`;
        document.getElementById('setup-form').onsubmit = (e) => {
          e.preventDefault();
          const v = [1,2,3,4,5,6,7,8].map(n => norm(document.getElementById('s-a' + n).value));
          const [a1,a2,a3,a4,a5,a6,a7,a8] = v;
          const units = [];
          a1.split(/\\s+/).forEach((w, wi, wa) => {
            for (let i = 0; i < w.length; i++) {
              const code = MORSE_MAP[w[i]] || '';
              for (let j = 0; j < code.length; j++) { units.push(code[j] === '.' ? 1 : 3); if (j < code.length - 1) units.push(-1); }
              if (i < w.length - 1) units.push(-3);
            }
            if (wi < wa.length - 1) units.push(-7);
          });
          const cv = document.createElement('canvas'); cv.width = 800; cv.height = 400;
          const ctx = cv.getContext('2d'); ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, 800, 400);
          ctx.font = '700 100px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = '#030303'; ctx.fillText(a2, 400, 200);
          const payload = JSON.stringify({ steamKey: document.getElementById('s-key').value.trim(), victoryMessage: document.getElementById('s-msg').value.trim(), senderTag: 'Game Outside Game' });
          const cfg = {
            stage1Hash: sha256(a1), stage1MorseUnits: units,
            stage2Hash: sha256(a2), stage2ImageBase64: cv.toDataURL('image/png'),
            stage3Hash: sha256(a3), stage3RewardCipher: CryptoJS.AES.encrypt(a3, a1 + a2).toString(),
            stage4Hash: sha256(a4), stage4RewardCipher: CryptoJS.AES.encrypt(a4, a1 + a2 + a3).toString(),
            stage5Hash: sha256(a5), stage5DtmfTones: Array.from(a5).map(d => DTMF[d]).filter(Boolean),
            stage6Hash: sha256(a6), stage6BinaryRows: Array.from(a6).map(c => c.charCodeAt(0).toString(2).padStart(8, '0')),
            stage7Hash: sha256(a7), stage7Cipher: a7.replace(/[A-Z]/g, c => String.fromCharCode(((c.charCodeAt(0) - 65 + 13) % 26) + 65)),
            stage8Hash: sha256(a8),
            encryptedVictory: CryptoJS.AES.encrypt(payload, v.join('')).toString()
          };
          const out = 'const CONFIG = ' + JSON.stringify(cfg, null, 2) + ';';
          document.getElementById('cfg-txt').textContent = out;
          document.getElementById('setup-out').classList.remove('hidden');
          document.getElementById('cp-cfg').onclick = () => navigator.clipboard.writeText(out);
        };
      }

      function bindForm(stageId, expectedHash, nextStage, errText) {
        const f = document.getElementById('f' + stageId);
        if (!f) return;
        f.onsubmit = (e) => {
          e.preventDefault();
          const val = norm(document.getElementById('i' + stageId).value);
          if (sha256(val) === expectedHash) {
            cleanupStageRuntime();
            progress.answers[stageId] = val;
            progress.unlockedStage = Math.max(progress.unlockedStage, nextStage);
            saveProgress(progress);
            currentView = nextStage;
            render();
          } else {
            const err = document.getElementById('e' + stageId);
            err.textContent = errText;
            err.classList.remove('hidden');
          }
        };
      }

      function render() {
        renderNav();
        if (isSetupMode) { renderSetup(); return; }
        const root = document.getElementById('app-root');
        const stepper = renderStageStepper();

        if (currentView === 1) {
          const groups = decodeUnitsToVisualGroups(CONFIG.stage1MorseUnits);
          const tiers1 = [
            { title: 'ขั้น 1 · เพิ่มเกราะโดรน', desc: 'เพิ่มพลังชีวิตเป็น 5/5 ช่อง ทนการชนได้มากขึ้น', hint: 'รหัสนี้มีทั้งหมด ' + groups.length + ' ตัวอักษร เรียงตามลำดับก้อนสัญญาณที่เก็บได้' },
            { title: 'ขั้น 2 · สโลว์ + แม่เหล็ก', desc: 'ลดความเร็วสิ่งกีดขวาง 30% และดูดก้อนสัญญาณเข้าตัวอัตโนมัติ', hint: 'เสียงสั้น 1 จังหวะ = จุด (·) · เสียงยาว 3 จังหวะ = ขีด (—)' },
            { title: 'ขั้น 3 · โหมดอมตะ + ชุดจุด-ขีด', desc: 'ไม่เสียพลังเมื่อชนสิ่งกีดขวาง + แสดงรหัสจุด-ขีด', hint: 'นำกลุ่มจุด-ขีดแต่ละก้อนไปเทียบกับตาราง Morse A-Z / 0-9 ตามลำดับ' }
          ];
          root.innerHTML = stepper + \`
            <section class="space-y-6">
              <div class="space-y-2"><div class="text-xs font-mono text-zinc-400"><span class="text-emerald-400">ด่านที่ 1 จาก 8</span> · เกมวิ่งเก็บสัญญาณ 2D (Cyber Runner)</div><h1 class="text-2xl font-bold text-white sm:text-3xl">วิ่งเก็บคลื่นมอร์ส 2 มิติ (Cyber Signal Runner)</h1><p class="text-sm text-zinc-300">กระโดด/สไลด์หลบสิ่งกีดขวาง เก็บลูกแก้วสัญญาณสีฟ้าให้ครบเพื่อบันทึกเสียงรหัส Morse ทั้งหมด!</p></div>
              <div class="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-4">
                <div class="flex flex-wrap justify-between gap-2 rounded-lg border border-zinc-800 bg-[#080A0D] px-3.5 py-2 text-xs font-mono sm:px-4"><span id="r1-hud">เกราะ: 3/3 · ลูกแก้ว: 0/\${groups.length}</span><span id="r1-morse" class="text-emerald-400"></span></div>
                <div class="relative flex min-h-[215px] items-center justify-center overflow-hidden rounded-lg border border-zinc-800 bg-[#070A0F] sm:min-h-0">
                  <canvas id="r1-cv" width="680" height="300" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="block h-auto w-full aspect-[680/300] select-none"></canvas>
                  <div id="r1-ov" class="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-[#070A0F]/88 p-3 text-center sm:gap-3 sm:p-4"><h2 id="r1-msg" class="text-base font-bold text-white sm:text-lg">พร้อมวิ่งเก็บคลื่นสัญญาณหรือยัง?</h2><button id="r1-start" type="button" class="min-h-[44px] rounded-lg bg-emerald-500 px-6 text-sm font-semibold text-zinc-950 cursor-pointer">เริ่มวิ่ง 2D</button></div>
                </div>
                <div class="flex flex-wrap justify-between gap-2">
                  <div class="flex flex-wrap gap-2">
                    <button id="r1-jmp" type="button" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="min-h-[48px] rounded-lg border border-emerald-500/50 bg-emerald-500/20 px-4 text-xs font-semibold text-emerald-300 select-none sm:text-sm cursor-pointer">กระโดด (Space)</button>
                    <button id="r1-sld" type="button" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="min-h-[48px] rounded-lg border border-sky-500/50 bg-sky-500/20 px-4 text-xs font-semibold text-sky-300 select-none sm:text-sm cursor-pointer">สไลด์ (S / ลง)</button>
                  </div>
                  <div class="flex flex-wrap gap-2">
                    <button id="play-btn" type="button" class="min-h-[44px] rounded-lg bg-emerald-500 px-4 text-xs font-semibold text-zinc-950 cursor-pointer">ฟังเสียง Morse</button>
                    <div class="flex gap-1 rounded-lg border border-zinc-800 bg-[#080A0D] p-1 text-xs font-mono">\${[0.6,1.0,1.4].map(sp=>\`<button type="button" data-sp="\${sp}" class="min-h-[34px] rounded px-2.5 \${audioSpeed===sp?'bg-emerald-500/20 text-emerald-300':'text-zinc-400'} cursor-pointer">\${sp}x</button>\`).join('')}</div>
                  </div>
                </div>
                <form id="f1" class="border-t border-zinc-800 pt-5 space-y-3"><div class="flex flex-col gap-3 sm:flex-row"><input id="i1" value="\${progress.answers[1]||''}" placeholder="คำตอบจากสัญญาณ Morse..." class="min-h-[48px] flex-1 rounded-lg border border-zinc-700 bg-[#080A0D] px-4 font-mono uppercase text-white" /><button type="submit" class="min-h-[48px] rounded-lg bg-emerald-500 px-6 font-semibold text-zinc-950 cursor-pointer">ตรวจคำตอบ</button></div><p id="e1" class="hidden text-sm text-orange-400"></p></form>
                \${renderDifficultyHtml(1, tiers1, '<div class="font-mono text-xs text-emerald-400">รหัสจุด-ขีด: ' + groups.join(' | ') + '</div>')}
              </div>
            </section>\`;
          const cv = document.getElementById('r1-cv'), ctx = cv.getContext('2d');
          const s = { st:'READY', y:230, vy:0, jumps:0, slide:0, hp:3, inv:0, col:0, spawnT:0.8, obs:[], orbs:[] };
          function doJump() { if (s.st === 'PLAYING' && s.jumps < 2) { s.vy = -460; s.jumps++; s.slide = 0; } }
          document.getElementById('r1-jmp').onpointerdown = doJump;
          const r1Sld = document.getElementById('r1-sld');
          r1Sld.onpointerdown = (e) => { r1Sld.setPointerCapture(e.pointerId); if (s.st === 'PLAYING') s.slide = 0.48; };
          r1Sld.onpointerup = r1Sld.onpointercancel = r1Sld.onpointerleave = () => { s.slide = 0; };
          document.getElementById('r1-start').onclick = () => {
            const tier = diffTiers[1] || 0;
            s.st = 'PLAYING'; s.y = 230; s.vy = 0; s.jumps = 0; s.slide = 0; s.hp = tier >= 1 ? 5 : 3; s.inv = 0.6; s.col = 0; s.obs = []; s.orbs = [];
            document.getElementById('r1-ov').classList.add('hidden');
            document.getElementById('r1-morse').textContent = '';
          };
          const kd = (e) => {
            if (['Space','ArrowUp','KeyW','ArrowDown','KeyS'].includes(e.code) && s.st === 'PLAYING') e.preventDefault();
            if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') doJump();
            if (e.code === 'ArrowDown' || e.code === 'KeyS') s.slide = 0.48;
          };
          window.addEventListener('keydown', kd);
          let last = performance.now(), raf = 0;
          function loop(now) {
            const dt = Math.min(0.035, (now - last) / 1000); last = now;
            const tier = diffTiers[1] || 0;
            if (s.st === 'PLAYING') {
              if (s.inv > 0) s.inv -= dt;
              if (s.slide > 0) s.slide -= dt;
              s.vy += 1280 * dt; s.y += s.vy * dt;
              if (s.y >= 230) { s.y = 230; s.vy = 0; s.jumps = 0; }
              const spd = (tier >= 2 ? 195 : 275);
              s.spawnT -= dt;
              if (s.spawnT <= 0) {
                s.spawnT = 1.05 + Math.random() * 0.45;
                if (Math.random() > 0.38) s.obs.push({ x: 700, hi: Math.random() > 0.5 });
                if (s.col + s.orbs.length < groups.length) s.orbs.push({ x: 740, y: Math.random() > 0.5 ? 165 : 225 });
              }
              for (let i = s.obs.length - 1; i >= 0; i--) {
                const o = s.obs[i]; o.x -= spd * dt;
                const pyTop = s.slide > 0 ? s.y + 8 : s.y - 26;
                if (tier < 3 && s.inv <= 0 && Math.abs(o.x - 110) < 18 && ((o.hi && pyTop < 214) || (!o.hi && s.y > 205))) {
                  s.hp--; s.inv = 1.0;
                  if (s.hp <= 0) { s.st = 'LOST'; document.getElementById('r1-msg').textContent = 'โดนสิ่งกีดขวาง! ลองวิ่งใหม่อีกครั้ง'; document.getElementById('r1-start').textContent = 'วิ่งใหม่'; document.getElementById('r1-ov').classList.remove('hidden'); }
                }
                if (o.x < -30) s.obs.splice(i, 1);
              }
              for (let i = s.orbs.length - 1; i >= 0; i--) {
                const ob = s.orbs[i]; ob.x -= spd * dt;
                if (tier >= 2) { ob.x += (110 - ob.x) * 2.5 * dt; ob.y += (s.y - ob.y) * 2.5 * dt; }
                if (Math.hypot(ob.x - 110, ob.y - (s.y - 8)) < 28) {
                  s.orbs.splice(i, 1); s.col++;
                  document.getElementById('r1-morse').textContent = groups.slice(0, s.col).join(' ');
                  if (s.col >= groups.length) {
                    s.st = 'WON'; playMorse(CONFIG.stage1MorseUnits);
                    document.getElementById('r1-msg').textContent = 'เก็บคลื่นครบแล้ว! ฟังเสียง Morse แล้วแปลคำตอบด้านล่าง';
                    document.getElementById('r1-start').textContent = 'วิ่งอีกรอบ';
                    document.getElementById('r1-ov').classList.remove('hidden');
                  }
                } else if (ob.x < -30) s.orbs.splice(i, 1);
              }
              document.getElementById('r1-hud').textContent = 'เกราะ: ' + (tier >= 3 ? 'อมตะ' : s.hp + '/' + (tier >= 1 ? 5 : 3)) + ' · ลูกแก้ว: ' + s.col + '/' + groups.length;
            }
            ctx.fillStyle = '#070A0F'; ctx.fillRect(0, 0, 680, 300);
            ctx.fillStyle = '#18202B'; ctx.fillRect(0, 250, 680, 50);
            s.obs.forEach(o => { ctx.fillStyle = '#EF4444'; ctx.fillRect(o.x - 10, o.hi ? 140 : 216, 20, o.hi ? 74 : 34); });
            s.orbs.forEach(ob => { ctx.beginPath(); ctx.arc(ob.x, ob.y, 11, 0, 6.28); ctx.fillStyle = '#38BDF8'; ctx.fill(); });
            if (s.st !== 'READY') { ctx.fillStyle = tier >= 3 ? '#FACC15' : '#22C55E'; ctx.fillRect(96, s.slide > 0 ? s.y + 4 : s.y - 26, 28, s.slide > 0 ? 16 : 46); }
            raf = requestAnimationFrame(loop);
          }
          raf = requestAnimationFrame(loop);
          document.getElementById('play-btn').onclick = () => { if (isPlayingAudio) stopAudio(); else playMorse(CONFIG.stage1MorseUnits); };
          document.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { audioSpeed = Number(b.getAttribute('data-sp')); stopAudio(); render(); });
          activeCleanup = () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', kd); };
          bindDifficultyGate(1, tiers1, '<div class="font-mono text-xs text-emerald-400">รหัสจุด-ขีด: ' + groups.join(' | ') + '</div>', () => {});
          bindForm(1, CONFIG.stage1Hash, 2, 'รหัสยังไม่ถูก! ลองฟังใหม่อีกครั้ง');
        } else if (currentView === 2) {
          const tiers2 = [
            { title: 'ขั้น 1 · ลำแสง UV กว้างขึ้น', desc: 'เพิ่มระยะส่องและขยายมุมกรวยแสง UV กว้างขึ้น', hint: 'เดินตามลูกศรสามเหลี่ยมสีเขียวบนพื้นตรงไปที่ผนังด้านทิศเหนือ' },
            { title: 'ขั้น 2 · ชะลอโดรน +5 HP', desc: 'ชะลอลูกกลมลาดตระเวนสีแดงลง 45% และเพิ่มเกราะเป็น 5 ช่อง', hint: 'บนมือถือใช้ปุ่ม "◀ หมุน" / "หมุน ▶" คู่กับจอยสติ๊กเพื่อเล็งผนังได้นิ่งขึ้น' },
            { title: 'ขั้น 3 · โหมด Night-Vision', desc: 'เปิดไฟสว่างทั้งห้อง + ไม่เสียพลังชีวิต', hint: 'นอกจากส่องในเกมแล้ว ยังกดโหลดไฟล์ PNG ไปปรับ Brightness/Contrast เพิ่มได้ด้วย' }
          ];
          root.innerHTML = stepper + \`
            <section class="space-y-6">
              <div class="space-y-2"><div class="text-xs font-mono text-zinc-400"><span class="text-emerald-400">ด่านที่ 2 จาก 8</span> · เกม 3 มิติ Three.js (Shadow UV 3D)</div><h1 class="text-2xl font-bold text-white sm:text-3xl">โดรนส่องไฟ UV ในห้องมืด 3 มิติ (Shadow UV 3D)</h1><p class="text-sm text-zinc-300">บังคับโดรนส่องไฟฉาย UV ไปที่กำแพงสีดำฝั่งเหนือเพื่ออ่านรหัสลับ #030303 หรือดาวน์โหลดภาพ PNG ไปเร่ง Contrast เอง</p></div>
              <div class="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-4">
                <div class="flex flex-wrap justify-between gap-2 rounded-lg border border-zinc-800 bg-[#080A0D] px-3.5 py-2 text-xs font-mono sm:px-4"><span id="u2-hud">เกราะ: 3/3</span><span class="text-sky-400">ปัดจอ 3D หรือกดปุ่มหมุนเพื่อส่ายไฟฉาย UV</span></div>
                <div class="relative h-[260px] w-full overflow-hidden rounded-lg border border-zinc-800 bg-[#030508] sm:h-[380px]">
                  <div id="u2-mount" class="h-full w-full"></div>
                  <div id="u2-ov" class="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-[#030508]/88 p-3 text-center sm:gap-3 sm:p-4"><h2 id="u2-msg" class="text-base font-bold text-white sm:text-lg">เข้าสำรวจห้องมืด 3 มิติ</h2><button id="u2-start" type="button" class="min-h-[44px] rounded-lg bg-emerald-500 px-6 text-sm font-semibold text-zinc-950 cursor-pointer">เปิดไฟฉายเข้าห้อง 3D</button></div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] p-3">
                  <div class="flex items-center gap-3">
                    <div id="u2-joy" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full border border-zinc-700 bg-[#10141A] select-none"><div id="u2-jk" class="h-9 w-9 rounded-full bg-emerald-500/80"></div></div>
                    <div class="flex gap-1.5">
                      <button id="u2-tl" type="button" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="min-h-[48px] rounded-lg border border-zinc-700 bg-[#10141A] px-3 font-mono text-xs text-zinc-200 active:bg-emerald-500/20 select-none cursor-pointer">◀ หมุน</button>
                      <button id="u2-tr" type="button" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="min-h-[48px] rounded-lg border border-zinc-700 bg-[#10141A] px-3 font-mono text-xs text-zinc-200 active:bg-emerald-500/20 select-none cursor-pointer">หมุน ▶</button>
                    </div>
                  </div>
                  <button id="dl-stego" type="button" class="min-h-[44px] rounded-lg border border-zinc-700 bg-zinc-900 px-4 text-xs font-medium text-zinc-200 cursor-pointer">โหลดภาพต้นฉบับ PNG</button>
                </div>
                <form id="f2" class="border-t border-zinc-800 pt-5 space-y-3"><div class="flex flex-col gap-3 sm:flex-row"><input id="i2" value="\${progress.answers[2]||''}" placeholder="รหัสที่อ่านได้จากกำแพงหรือ PNG..." class="min-h-[48px] flex-1 rounded-lg border border-zinc-700 bg-[#080A0D] px-4 font-mono uppercase text-white" /><button type="submit" class="min-h-[48px] rounded-lg bg-emerald-500 px-6 font-semibold text-zinc-950 cursor-pointer">ตรวจคำตอบ</button></div><p id="e2" class="hidden text-sm text-orange-400"></p></form>
                \${renderDifficultyHtml(2, tiers2, '<div class="text-xs text-emerald-300">เปิดโหมด Night-Vision แล้ว หันหน้าเข้าหากำแพงฝั่งเหนือจะเห็นรหัสทันที</div>')}
              </div>
            </section>\`;
          let u2Api = null;
          if (window.__MOUNT_UV_3D__) {
            activeCleanup = window.__MOUNT_UV_3D__(document.getElementById('u2-mount'), {
              imageBase64: CONFIG.stage2ImageBase64,
              getTier: () => diffTiers[2] || 0,
              bindApi: (api) => { u2Api = api; },
              onHud: (hp, maxHp, st) => {
                document.getElementById('u2-hud').textContent = 'เกราะ: ' + ((diffTiers[2]||0) >= 3 ? 'อมตะ' : hp + '/' + maxHp);
                if (st === 'LOST') { document.getElementById('u2-msg').textContent = 'พลังเกราะโดรนหมดแล้ว'; document.getElementById('u2-start').textContent = 'เริ่มสแกนใหม่'; document.getElementById('u2-ov').classList.remove('hidden'); }
              }
            });
          }
          document.getElementById('u2-start').onclick = () => { document.getElementById('u2-ov').classList.add('hidden'); u2Api?.start(); };
          bindJoy('u2-joy', 'u2-jk', (x, y) => u2Api?.setJoy(x, y));
          const tl = document.getElementById('u2-tl'), tr = document.getElementById('u2-tr');
          tl.onpointerdown = (e) => { tl.setPointerCapture(e.pointerId); u2Api?.setTurn(-1); };
          tl.onpointerup = tl.onpointercancel = tl.onpointerleave = () => u2Api?.setTurn(0);
          tr.onpointerdown = (e) => { tr.setPointerCapture(e.pointerId); u2Api?.setTurn(1); };
          tr.onpointerup = tr.onpointercancel = tr.onpointerleave = () => u2Api?.setTurn(0);
          document.getElementById('dl-stego').onclick = () => { const a = document.createElement('a'); a.href = CONFIG.stage2ImageBase64; a.download = 'dark_layer_clue.png'; a.click(); };
          bindDifficultyGate(2, tiers2, '<div class="text-xs text-emerald-300">เปิดโหมด Night-Vision แล้ว หันหน้าเข้าหากำแพงฝั่งเหนือจะเห็นรหัสทันที</div>', () => {});
          bindForm(2, CONFIG.stage2Hash, 3, 'รหัสยังไม่ถูก ลองส่องไฟ UV ไปที่ผนังทางทิศเหนือหรือโหลด PNG ไปปรับ Contrast');
        } else if (currentView === 3) {
          const tiers3 = [
            { title: 'ขั้น 1 · เกราะ 5 + Dash ไว', desc: 'เพิ่มเกราะเป็น 5 ช่อง และลดคูลดาวน์ Phase Dash เหลือ 1 วินาที', hint: 'Phase Dash ทำให้หลบจุดที่เลเซอร์หมุนหรือลูกกลมแดงพาดผ่านได้ชั่วขณะ' },
            { title: 'ขั้น 2 · สโลว์ศัตรู 45%', desc: 'ลดความเร็วลูกกลมกับเลเซอร์ลง 45%', hint: 'เก็บ Data Core สีฟ้าทั้ง 5 จุดให้ครบ แล้วจึงวิ่งเข้าวงกลมสีเขียวกลางห้อง' },
            { title: 'ขั้น 3 · โหมดเกราะอมตะ', desc: 'ไม่รับความเสียหายจากกับดักและลูกกลมทุกชนิด', hint: 'เมื่อผ่านด่าน ให้นำตัวอักษรมาเรียงตามเลข #1 → #N เพื่อกรอกคำตอบ' }
          ];
          root.innerHTML = stepper + \`
            <section class="space-y-6">
              <div class="space-y-2"><div class="text-xs font-mono text-zinc-400"><span class="text-emerald-400">ด่านที่ 3 จาก 8</span> · เกม 2 มิติ (Core Breach 2D)</div><h1 class="text-2xl font-bold text-white sm:text-3xl">เขาวงกตเก็บคอร์พลังงาน 2 มิติ (Core Breach 2D)</h1><p class="text-sm text-zinc-300">เก็บ Data Core สีฟ้าทั้ง 5 จุดแล้วเข้าวงกลมสีเขียวกลางห้อง!</p></div>
              <div class="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-4">
                <div class="flex flex-wrap justify-between gap-2 font-mono text-xs bg-[#080A0D] p-3 rounded-lg border border-zinc-800"><span id="g2d-hud">เกราะ: 3/3 · Core: 0/5</span><span id="g2d-dash" class="text-emerald-400">Dash พร้อม</span></div>
                <div class="relative flex min-h-[225px] items-center justify-center overflow-hidden rounded-lg border border-zinc-800 bg-[#07090C] sm:min-h-0">
                  <canvas id="c2d" width="680" height="420" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="block h-auto w-full aspect-[680/420] select-none"></canvas>
                  <div id="g2d-ov" class="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-[#07090C]/88 p-3 text-center sm:gap-3 sm:p-4"><h2 id="g2d-msg" class="text-base font-bold text-white sm:text-lg">พร้อมเก็บ Data Core ทั้ง 5 จุดหรือยัง?</h2><button id="g2d-start" type="button" class="min-h-[44px] rounded-lg bg-emerald-500 px-6 text-sm font-semibold text-zinc-950 cursor-pointer">เริ่มเกม 2D</button></div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] p-3">
                  <div id="joy" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full border border-zinc-700 bg-[#10141A] select-none"><div id="joy-k" class="h-9 w-9 rounded-full bg-emerald-500/80"></div></div>
                  <button id="dash-btn" type="button" class="min-h-[52px] rounded-xl border border-emerald-400 bg-emerald-500/20 px-4 text-xs font-semibold text-emerald-300 sm:px-5 sm:text-sm cursor-pointer">PHASE DASH (Space)</button>
                </div>
                <form id="f3" class="border-t border-zinc-800 pt-5 space-y-3"><div class="flex flex-col gap-3 sm:flex-row"><input id="i3" value="\${progress.answers[3]||''}" placeholder="รหัสที่ได้หลังชนะ 2D..." class="min-h-[48px] flex-1 rounded-lg border border-zinc-700 bg-[#080A0D] px-4 font-mono uppercase text-white" /><button type="submit" class="min-h-[48px] rounded-lg bg-emerald-500 px-6 font-semibold text-zinc-950 cursor-pointer">ตรวจคำตอบ</button></div><p id="e3" class="hidden text-sm text-orange-400"></p></form>
                \${renderDifficultyHtml(3, tiers3, '')}
              </div>
            </section>\`;
          const cv = document.getElementById('c2d'), ctx = cv.getContext('2d');
          const walls = [{x:0,y:0,w:680,h:16},{x:0,y:404,w:680,h:16},{x:0,y:0,w:16,h:420},{x:664,y:0,w:16,h:420},{x:120,y:16,w:18,h:135},{x:120,y:245,w:18,h:159},{x:250,y:95,w:180,h:18},{x:250,y:305,w:180,h:18},{x:250,y:113,w:18,h:65},{x:412,y:240,w:18,h:65},{x:542,y:16,w:18,h:155},{x:542,y:265,w:18,h:139}];
          const s = { st:'READY', px:64, py:210, hp:3, inv:0, dash:0, cd:0, dvx:1, dvy:0, keys:{}, joy:{x:0,y:0}, nodes:[], sens:[], las:[], mines:[] };
          function reset2d() {
            const tier = diffTiers[3] || 0;
            s.st='PLAYING'; s.px=64; s.py=210; s.hp=tier>=1?5:3; s.inv=0.8; s.dash=0; s.cd=0;
            s.nodes=[{x:64,y:58},{x:64,y:362},{x:340,y:54},{x:616,y:60},{x:616,y:362}].map(p=>({...p,c:false}));
            s.sens=[{x:192,y:60,vx:0,vy:168},{x:486,y:350,vx:0,vy:-182},{x:340,y:155,vx:195,vy:0},{x:340,y:265,vx:-195,vy:0}];
            s.las=[{x:192,y:210,a:0,sp:1.85,l:74},{x:486,y:210,a:1.57,sp:-2.05,l:74}];
            s.mines=[{x:64,y:130,p:0,r:34},{x:340,y:368,p:1.6,r:36},{x:616,y:210,p:2.8,r:38}];
            document.getElementById('g2d-ov').classList.add('hidden');
          }
          function hitWall(cx, cy, cr, w) { const x=Math.max(w.x,Math.min(cx,w.x+w.w)), y=Math.max(w.y,Math.min(cy,w.y+w.h)); return (cx-x)**2+(cy-y)**2 < cr*cr; }
          function segDist(px,py,x1,y1,x2,y2){ const l2=(x2-x1)**2+(y2-y1)**2; let t=Math.max(0,Math.min(1,((px-x1)*(x2-x1)+(py-y1)*(y2-y1))/l2)); return Math.hypot(px-(x1+t*(x2-x1)),py-(y1+t*(y2-y1))); }
          function doDash(){ const tier=diffTiers[3]||0; if(s.st==='PLAYING'&&s.cd<=0){ s.dash=0.19; s.inv=0.24; s.cd=tier>=1?1.0:2.0; } }
          document.getElementById('g2d-start').onclick = reset2d;
          document.getElementById('dash-btn').onclick = doDash;
          const kd = (e) => { if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)&&s.st==='PLAYING') e.preventDefault(); s.keys[e.code]=true; if(e.code==='Space') doDash(); };
          const ku = (e) => { s.keys[e.code]=false; };
          window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
          bindJoy('joy', 'joy-k', (x, y) => { s.joy = { x, y }; });
          let last = performance.now(), raf = 0;
          function loop(now) {
            const dt = Math.min(0.035, (now - last) / 1000); last = now;
            const tier = diffTiers[3] || 0;
            const em = tier >= 2 ? 0.55 : 1.0;
            if (s.st === 'PLAYING') {
              if(s.inv>0) s.inv-=dt; if(s.cd>0) s.cd=Math.max(0,s.cd-dt);
              let vx=s.joy.x, vy=s.joy.y;
              if(s.keys.KeyW||s.keys.ArrowUp) vy-=1; if(s.keys.KeyS||s.keys.ArrowDown) vy+=1;
              if(s.keys.KeyA||s.keys.ArrowLeft) vx-=1; if(s.keys.KeyD||s.keys.ArrowRight) vx+=1;
              let spd=165;
              if(s.dash>0){ s.dash-=dt; vx=s.dvx; vy=s.dvy; spd=420; }
              else { const m=Math.hypot(vx,vy); if(m>1){vx/=m;vy/=m;} if(m>0.1){s.dvx=vx/m;s.dvy=vy/m;} }
              const nx = s.px + vx * spd * dt;
              if (!walls.some(w => hitWall(nx, s.py, 11, w))) { s.px = nx; }
              else if (Math.abs(vx) > 0.25) {
                for (const ng of [-5, 5]) { if (!walls.some(w => hitWall(nx, s.py + ng, 11, w))) { s.py += ng * 0.45; s.px = nx; break; } }
              }
              const ny = s.py + vy * spd * dt;
              if (!walls.some(w => hitWall(s.px, ny, 11, w))) { s.py = ny; }
              else if (Math.abs(vy) > 0.25) {
                for (const ng of [-5, 5]) { if (!walls.some(w => hitWall(s.px + ng, ny, 11, w))) { s.px += ng * 0.45; s.py = ny; break; } }
              }
              s.sens.forEach(sn => {
                if(walls.some(w=>hitWall(sn.x+sn.vx*em*dt,sn.y,10,w))) sn.vx*=-1; else sn.x+=sn.vx*em*dt;
                if(walls.some(w=>hitWall(sn.x,sn.y+sn.vy*em*dt,10,w))) sn.vy*=-1; else sn.y+=sn.vy*em*dt;
              });
              s.las.forEach(l => l.a += l.sp * em * dt);
              s.mines.forEach(m => m.p = (m.p + dt * 1.45 * em) % (Math.PI * 2));
              let col = 0;
              s.nodes.forEach(n => { if(!n.c && Math.hypot(s.px-n.x,s.py-n.y)<22) n.c=true; if(n.c) col++; });
              document.getElementById('g2d-hud').textContent = 'เกราะ: ' + (tier>=3?'อมตะ':s.hp+'/'+(tier>=1?5:3)) + ' · Core: ' + col + '/5';
              document.getElementById('g2d-dash').textContent = s.cd<=0 ? 'Dash พร้อม' : 'คูลดาวน์';
              if(col === 5 && Math.hypot(s.px-340,s.py-210)<29) {
                s.st = 'WON';
                const dec = CryptoJS.AES.decrypt(CONFIG.stage3RewardCipher, norm(progress.answers[1]) + norm(progress.answers[2])).toString(CryptoJS.enc.Utf8);
                const items = dec.split('').map((ch, i) => ({ pos: i + 1, ch }));
                const chips = [...items.filter(x => x.pos % 2 === 1).reverse(), ...items.filter(x => x.pos % 2 === 0)];
                document.getElementById('g2d-msg').innerHTML = 'ปลดล็อกชิ้นส่วนรหัสทั้ง ' + chips.length + ' ตำแหน่งแล้ว!<div class="mt-2 flex flex-wrap justify-center gap-1.5">' + chips.map(it => '<span class="rounded border border-emerald-500/45 bg-[#0D1411] px-2 py-0.5 font-mono text-xs text-emerald-300"><span class="text-zinc-400">#' + it.pos + ':</span> ' + it.ch + '</span>').join('') + '</div><div class="mt-1.5 text-xs font-normal text-zinc-300">เรียงตามเลข 1 → ' + chips.length + ' แล้วกรอกด้านล่าง</div>';
                document.getElementById('g2d-start').textContent = 'เล่นอีกรอบ';
                document.getElementById('g2d-ov').classList.remove('hidden');
              }
              if(tier < 3 && s.inv<=0 && s.st==='PLAYING') {
                let hit = s.sens.some(sn=>Math.hypot(s.px-sn.x,s.py-sn.y)<19) ||
                  s.las.some(l=>segDist(s.px,s.py,l.x-Math.cos(l.a)*l.l,l.y-Math.sin(l.a)*l.l,l.x+Math.cos(l.a)*l.l,l.y+Math.sin(l.a)*l.l)<14) ||
                  s.mines.some(m=>Math.sin(m.p)>0.45 && Math.hypot(s.px-m.x,s.py-m.y)<11+m.r*((Math.sin(m.p)-0.45)/0.55));
                if(hit){ s.hp--; s.inv=1.1; if(s.hp<=0){ s.st='LOST'; document.getElementById('g2d-msg').textContent='ระบบล่ม! ลองใหม่อีกครั้ง'; document.getElementById('g2d-start').textContent='ลองใหม่'; document.getElementById('g2d-ov').classList.remove('hidden'); } }
              }
            }
            ctx.fillStyle='#07090C'; ctx.fillRect(0,0,680,420);
            ctx.fillStyle='#18202B'; walls.forEach(w=>ctx.fillRect(w.x,w.y,w.w,w.h));
            ctx.beginPath(); ctx.arc(340,210,20,0,6.28); ctx.strokeStyle=s.nodes.every(n=>n.c)?'#22C55E':'#3F3F46'; ctx.lineWidth=2.5; ctx.stroke();
            s.mines.forEach(m=>{ const p=Math.sin(m.p); if(p>0.45){ ctx.beginPath(); ctx.arc(m.x,m.y,m.r*((p-0.45)/0.55),0,6.28); ctx.fillStyle='rgba(239,68,68,0.35)'; ctx.fill(); } ctx.beginPath(); ctx.arc(m.x,m.y,5,0,6.28); ctx.fillStyle='#F97316'; ctx.fill(); });
            s.las.forEach(l=>{ ctx.beginPath(); ctx.moveTo(l.x-Math.cos(l.a)*l.l,l.y-Math.sin(l.a)*l.l); ctx.lineTo(l.x+Math.cos(l.a)*l.l,l.y+Math.sin(l.a)*l.l); ctx.strokeStyle='#EF4444'; ctx.lineWidth=3.5; ctx.stroke(); });
            s.nodes.forEach(n=>{ if(!n.c){ ctx.fillStyle='#38BDF8'; ctx.fillRect(n.x-7,n.y-7,14,14); } });
            s.sens.forEach(sn=>{ ctx.beginPath(); ctx.arc(sn.x,sn.y,10,0,6.28); ctx.fillStyle='#EF4444'; ctx.fill(); });
            if(s.st!=='READY'){ ctx.beginPath(); ctx.arc(s.px,s.py,11,0,6.28); ctx.fillStyle=s.dash>0?'#FACC15':'#22C55E'; ctx.fill(); }
            raf = requestAnimationFrame(loop);
          }
          raf = requestAnimationFrame(loop);
          activeCleanup = () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
          bindDifficultyGate(3, tiers3, '', () => {});
          bindForm(3, CONFIG.stage3Hash, 4, 'รหัสไม่ถูกต้อง! ต้องผ่านเกม 2D ก่อน');
        } else if (currentView === 4) {
          const tiers4 = [
            { title: 'ขั้น 1 · ชะลอโล่ + ป้ายเรืองแสง', desc: 'ลดความเร็วโล่หมุนลงและเร่งแสงป้ายใต้ฐานให้เห็นชัด', hint: 'กดปุ่ม "ส่องใต้ฐาน" เพื่อดูสมการ — จำนวนเฉพาะ 2 ตัวแรกคือ 2 และ 3' },
            { title: 'ขั้น 2 · วงแหวนชี้เป้าถัดไป', desc: 'เปิดเกราะ X-Ray อัตโนมัติ + ชะลอโล่แดง', hint: 'หมุนกล้องหามุมว่างแล้วค่อยแตะเสาที่ต้องการให้ถูกลำดับ' },
            { title: 'ขั้น 3 · ปิดโล่ป้องกันทั้งหมด', desc: 'ถอดโล่หมุนสีแดงออกทั้งหมด พร้อมสรุปลำดับเสา 1-2-3-4 ด้านล่าง', hint: 'เมื่อได้ชิ้นส่วนรหัสแล้ว ให้เรียงตามหมายเลข #1 → #N ก่อนกรอกคำตอบ' }
          ];
          function renderVaultChips(sec) {
            const box = document.getElementById('v3d-chips');
            if (!box || !sec) return;
            const items = sec.split('').map((ch, idx) => ({ pos: idx + 1, ch }));
            const chips = [...items.filter(x => x.pos % 2 === 0).reverse(), ...items.filter(x => x.pos % 2 === 1)];
            box.className = 'space-y-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 p-4';
            box.innerHTML = '<div class="text-xs font-mono text-emerald-400">VAULT DECRYPTED · เรียงตัวอักษรตามเลข #1 → #' + chips.length + '</div><div class="flex flex-wrap gap-1.5">' + chips.map(it => '<span class="rounded-md border border-emerald-500/40 bg-[#080A0D] px-2.5 py-1 font-mono text-sm text-emerald-300"><span class="text-zinc-400">#' + it.pos + ':</span> ' + it.ch + '</span>').join('') + '</div>';
          }
          root.innerHTML = stepper + \`
            <section class="space-y-6">
              <div class="space-y-2"><div class="text-xs font-mono text-zinc-400"><span class="text-emerald-400">ด่านที่ 4 จาก 8</span> · เกม 3 มิติ (Spatial Vault 3D)</div><h1 class="text-2xl font-bold text-white sm:text-3xl">ตู้เซฟ 3 มิติและเสาพลังงาน (Spatial Vault 3D)</h1><p class="text-sm text-zinc-300">หมุนกล้องหรือกดปุ่ม ส่องใต้ฐาน เพื่อแก้สมการหาลำดับ 1–4 จากนั้นเล็งจังหวะหลบโล่สีแดงที่หมุนบังเสาแล้วแตะเปิดเสาทั้ง 4 ต้นให้ถูกลำดับ</p></div>
              <div class="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#080A0D] px-3.5 py-2.5 text-xs font-mono">
                  <span id="v3d-fb" class="text-zinc-200">สำรวจใต้ฐาน Vault 3D เพื่อหาลำดับ แล้วแตะเปิดเสาทั้ง 4</span>
                  <span id="v3d-cnt" class="text-emerald-400 shrink-0">\${progress.unlockedStage > 4 ? '4/4' : '0/4'}</span>
                </div>
                <div class="relative h-[310px] w-full overflow-hidden rounded-lg border border-zinc-800 bg-[#070A0F] sm:h-[420px]">
                  <div id="v3d-mount" class="h-full w-full"></div>
                  <div class="absolute bottom-3 left-1/2 flex w-[92%] max-w-lg -translate-x-1/2 flex-wrap justify-center gap-2 rounded-xl border border-zinc-700 bg-[#090B0E]/95 p-2">
                    <button id="v3d-peek" type="button" class="min-h-[38px] rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-200 whitespace-nowrap cursor-pointer">ส่องใต้ฐาน</button>
                    <button id="v3d-exp" type="button" class="min-h-[38px] rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-200 whitespace-nowrap cursor-pointer">แยกชิ้นส่วนเกราะ</button>
                    <button id="v3d-rst" type="button" class="min-h-[38px] rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-200 whitespace-nowrap cursor-pointer">รีเซ็ตมุมกล้อง</button>
                  </div>
                </div>
                <div id="v3d-chips" class="hidden"></div>
                <form id="f4" class="border-t border-zinc-800 pt-5 space-y-3"><div class="flex flex-col gap-3 sm:flex-row"><input id="i4" value="\${progress.answers[4]||''}" placeholder="รหัสในแกนกลาง 3D..." class="min-h-[48px] flex-1 rounded-lg border border-zinc-700 bg-[#080A0D] px-4 font-mono uppercase text-white" /><button type="submit" class="min-h-[48px] rounded-lg bg-emerald-500 px-6 font-semibold text-zinc-950 cursor-pointer">ตรวจคำตอบ</button></div><p id="e4" class="hidden text-sm text-orange-400"></p></form>
                \${renderDifficultyHtml(4, tiers4, '<div class="font-mono text-xs text-emerald-400">ลำดับเสา: 1. ▲ พีระมิดเขียว → 2. ◆ คริสตัลส้ม → 3. ● แกนฟ้า → 4. ★ วงแหวนทอง</div>')}
              </div>
            </section>\`;
          let ctrlApi = null, peekingBase = false;
          const getSec4 = () => CryptoJS.AES.decrypt(CONFIG.stage4RewardCipher, norm(progress.answers[1]) + norm(progress.answers[2]) + norm(progress.answers[3])).toString(CryptoJS.enc.Utf8);
          if (progress.unlockedStage > 4) renderVaultChips(getSec4());
          if (window.__MOUNT_VAULT_3D__) {
            activeCleanup = window.__MOUNT_VAULT_3D__(document.getElementById('v3d-mount'), {
              initiallyOpened: progress.unlockedStage > 4,
              getTier: () => diffTiers[4] || 0,
              getSecret: getSec4,
              onUpdate: (count, opened, msg) => {
                document.getElementById('v3d-fb').textContent = msg;
                document.getElementById('v3d-cnt').textContent = count + '/4';
                if (opened) renderVaultChips(getSec4());
              },
              bindControls: (api) => { ctrlApi = api; }
            });
          }
          const peekBtn = document.getElementById('v3d-peek');
          peekBtn.onclick = () => {
            if (peekingBase) { peekingBase = false; ctrlApi?.resetCam(); peekBtn.textContent = 'ส่องใต้ฐาน'; }
            else { peekingBase = true; ctrlApi?.peekBase(); peekBtn.textContent = 'กลับมุมปกติ'; }
          };
          document.getElementById('v3d-exp').onclick = () => ctrlApi?.toggleExplode();
          document.getElementById('v3d-rst').onclick = () => { peekingBase = false; peekBtn.textContent = 'ส่องใต้ฐาน'; ctrlApi?.resetCam(); };
          bindDifficultyGate(4, tiers4, '<div class="font-mono text-xs text-emerald-400">ลำดับเสา: 1. ▲ พีระมิดเขียว → 2. ◆ คริสตัลส้ม → 3. ● แกนฟ้า → 4. ★ วงแหวนทอง</div>', () => {});
          bindForm(4, CONFIG.stage4Hash, 5, 'รหัสไม่ถูกต้อง! ต้องปลดล็อก Vault 3D ก่อน');
        } else if (currentView === 5) {
          const LOW = [697, 770, 852, 941], HIGH = [1209, 1336, 1477];
          const tiers5 = [
            { title: 'ขั้นที่ 1 · เสริมเกราะ & ลดสปีด', desc: 'เพิ่มเกราะเป็น 5 และชะลอตัวเลขตกลง 35%', hint: 'กดเปิด "Auto-Fire: เปิด" เพื่อยิงต่อเนื่องแล้วโฟกัสการเลื่อนซ้าย-ขวาได้' },
            { title: 'ขั้นที่ 2 · ปิดกระสุน EMP ศัตรู', desc: 'ไม่มีกระสุนแดงยิงสวน + แสดงค่าความถี่ Hz ประจำเวฟ', hint: 'ดู ROW กับ COL ด้านบนแล้วเทียบกับตาราง 3×4 เพื่อเลือกเลขให้ถูก' },
            { title: 'ขั้นที่ 3 · ล็อกเป้าสีทอง + อมตะ', desc: 'ไฮไลต์ตัวเลขที่ถูกด้วยสีทองทุกเวฟ + ไม่เสียพลังชีวิต', hint: 'ยิงวงกลมสีทองให้ครบทุกเวฟแล้วนำตัวเลขที่ได้ไปกรอกคำตอบ' }
          ];
          const extra5 = '<div class="flex flex-wrap gap-2 font-mono text-xs text-emerald-300">' + CONFIG.stage5DtmfTones.map((p,i)=>'<span class="rounded border border-zinc-800 px-2 py-1">#'+(i+1)+': ['+p[0]+'Hz / '+p[1]+'Hz]</span>').join('') + '</div>';
          root.innerHTML = stepper + \`
            <section class="space-y-6">
              <div class="space-y-2"><div class="text-xs font-mono text-zinc-400"><span class="text-emerald-400">ด่านที่ 5 จาก 8</span> · เกมยิงสัญญาณ 2D (DTMF Shooter 2D)</div><h1 class="text-2xl font-bold text-white sm:text-3xl">ป้อมปืนรับสัญญาณคลื่นคู่ 2 มิติ (DTMF Shooter 2D)</h1><p class="text-sm text-zinc-300">ฟังเสียง Dual-Tone แล้วเทียบค่า Row/Col บนแผงปุ่มโทรศัพท์ จากนั้นบังคับป้อมปืนยิงตัวเลขที่ตรงกับคลื่นเสียงให้ครบทั้ง \${CONFIG.stage5DtmfTones.length} คลื่น</p></div>
              <div class="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-4">
                <div class="flex flex-wrap justify-between gap-2 rounded-lg border border-zinc-800 bg-[#080A0D] px-3.5 py-2 text-xs font-mono sm:px-4"><span id="s5-hud">เกราะ: 3/3 · เวฟ: 1/\${CONFIG.stage5DtmfTones.length}</span><span id="s5-band" class="text-orange-300">ROW - | COL -</span><span id="s5-cap" class="text-emerald-400">รหัส: -</span></div>
                <div class="relative flex min-h-[215px] items-center justify-center overflow-hidden rounded-lg border border-zinc-800 bg-[#070A0F] sm:min-h-0">
                  <canvas id="s5-cv" width="680" height="380" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="block h-auto w-full aspect-[680/380] select-none"></canvas>
                  <div id="s5-ov" class="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-[#070A0F]/88 p-3 text-center sm:gap-3 sm:p-4"><h2 id="s5-msg" class="text-base font-bold text-white sm:text-lg">พร้อมยิงจับตัวเลขจากคลื่นเสียง DTMF หรือยัง?</h2><button id="s5-start" type="button" class="min-h-[44px] rounded-lg bg-emerald-500 px-6 text-sm font-semibold text-zinc-950 cursor-pointer">เริ่มเกม 2D</button></div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#080A0D] p-3">
                  <div class="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
                    <button id="s5-l" type="button" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="min-h-[48px] min-w-0 rounded-lg border border-zinc-700 bg-[#10141A] px-2 font-mono text-xs select-none sm:min-w-[68px] sm:px-3 sm:text-sm cursor-pointer">◀ ซ้าย</button>
                    <button id="s5-r" type="button" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="min-h-[48px] min-w-0 rounded-lg border border-zinc-700 bg-[#10141A] px-2 font-mono text-xs select-none sm:min-w-[68px] sm:px-3 sm:text-sm cursor-pointer">ขวา ▶</button>
                    <button id="s5-fire" type="button" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="min-h-[48px] min-w-0 rounded-lg border border-emerald-500/50 bg-emerald-500/20 px-2 font-mono text-xs font-semibold text-emerald-300 select-none sm:px-4 sm:text-sm cursor-pointer">ยิง (Space)</button>
                    <button id="s5-auto" type="button" class="min-h-[48px] min-w-0 rounded-lg border border-zinc-700 bg-[#10141A] px-2 font-mono text-xs font-medium text-zinc-300 select-none sm:px-3 cursor-pointer">Auto-Fire: ปิด</button>
                  </div>
                  <button id="s5-tone" type="button" class="min-h-[42px] rounded-lg border border-orange-500/40 bg-orange-500/10 px-3 text-xs font-mono text-orange-300 cursor-pointer">ฟังคลื่นเวฟนี้ซ้ำ</button>
                </div>
                <div class="rounded-lg border border-zinc-800/80 bg-[#080A0D] p-3">
                  <div class="mb-2 text-center font-mono text-[11px] text-zinc-400">ตารางเทียบปุ่มโทรศัพท์ (ตัดจุดตัดระหว่าง <span class="text-emerald-300">ROW</span> กับ <span class="text-orange-300">COL</span>)</div>
                  <div class="mx-auto grid max-w-xs grid-cols-4 gap-1 text-center font-mono text-xs">
                    <div class="p-1"></div>
                    <div class="rounded bg-[#10141A] p-1 text-orange-300">COL #1</div>
                    <div class="rounded bg-[#10141A] p-1 text-orange-300">COL #2</div>
                    <div class="rounded bg-[#10141A] p-1 text-orange-300">COL #3</div>
                    <div class="rounded bg-[#10141A] p-1 text-emerald-300">ROW #1</div><div class="rounded border border-zinc-800 p-1 font-semibold text-zinc-100">1</div><div class="rounded border border-zinc-800 p-1 font-semibold text-zinc-100">2</div><div class="rounded border border-zinc-800 p-1 font-semibold text-zinc-100">3</div>
                    <div class="rounded bg-[#10141A] p-1 text-emerald-300">ROW #2</div><div class="rounded border border-zinc-800 p-1 font-semibold text-zinc-100">4</div><div class="rounded border border-zinc-800 p-1 font-semibold text-zinc-100">5</div><div class="rounded border border-zinc-800 p-1 font-semibold text-zinc-100">6</div>
                    <div class="rounded bg-[#10141A] p-1 text-emerald-300">ROW #3</div><div class="rounded border border-zinc-800 p-1 font-semibold text-zinc-100">7</div><div class="rounded border border-zinc-800 p-1 font-semibold text-zinc-100">8</div><div class="rounded border border-zinc-800 p-1 font-semibold text-zinc-100">9</div>
                    <div class="rounded bg-[#10141A] p-1 text-emerald-300">ROW #4</div><div class="rounded border border-zinc-800 p-1 text-zinc-600">*</div><div class="rounded border border-zinc-800 p-1 font-semibold text-zinc-100">0</div><div class="rounded border border-zinc-800 p-1 text-zinc-600">#</div>
                  </div>
                </div>
                <form id="f5" class="border-t border-zinc-800 pt-5 space-y-3"><div class="flex flex-col gap-3 sm:flex-row"><input id="i5" inputmode="numeric" value="\${progress.answers[5]||''}" placeholder="กรอกชุดตัวเลขที่ยิงได้..." class="min-h-[48px] flex-1 rounded-lg border border-zinc-700 bg-[#080A0D] px-4 font-mono text-white" /><button type="submit" class="min-h-[48px] rounded-lg bg-emerald-500 px-6 font-semibold text-zinc-950 cursor-pointer">ตรวจคำตอบ</button></div><p id="e5" class="hidden text-sm text-orange-400"></p></form>
                \${renderDifficultyHtml(5, tiers5, extra5)}
              </div>
            </section>\`;
          const cv = document.getElementById('s5-cv'), ctx = cv.getContext('2d');
          const s = { st:'READY', px:340, hp:3, inv:0, w:0, fcd:0, emp:1.2, cap:[], dir:0, ptrX:null, held:false, autoFire:false, keys:{}, targets:[], bullets:[], emps:[] };
          function findDigit(pair) { const m = Object.entries(DTMF).find(([,p]) => p[0]===pair[0]&&p[1]===pair[1]); return m?m[0]:'1'; }
          function updateBand() {
            if (s.w >= CONFIG.stage5DtmfTones.length) return;
            const pair = CONFIG.stage5DtmfTones[s.w], tier = diffTiers[5] || 0;
            document.getElementById('s5-band').textContent = 'ROW #' + (LOW.indexOf(pair[0])+1) + (tier>=2?' ('+pair[0]+'Hz)':'') + ' | COL #' + (HIGH.indexOf(pair[1])+1) + (tier>=2?' ('+pair[1]+'Hz)':'');
          }
          function spawnW(idx) {
            const pair = CONFIG.stage5DtmfTones[idx], td = findDigit(pair);
            const pool = '0123456789'.split('').filter(d=>d!==td).sort(()=>Math.random()-0.5).slice(0,4);
            const ch = [td, ...pool].sort(()=>Math.random()-0.5);
            s.targets = ch.map((d,i)=>({ x:76+i*132, y:66+(i%2)*28, vx:(i%2===0?1:-1)*(40+idx*4.5), vy:12+idx*1.2, d, ok:d===td }));
            s.bullets=[]; s.emps=[];
            updateBand();
            playDtmf([pair]);
          }
          document.getElementById('s5-tone').onclick = () => { if (s.w < CONFIG.stage5DtmfTones.length) playDtmf([CONFIG.stage5DtmfTones[s.w]]); };
          const s5Auto = document.getElementById('s5-auto');
          s5Auto.onclick = () => {
            s.autoFire = !s.autoFire;
            s5Auto.textContent = s.autoFire ? 'Auto-Fire: เปิด' : 'Auto-Fire: ปิด';
            s5Auto.className = s.autoFire
              ? 'min-h-[48px] min-w-0 rounded-lg border border-orange-400 bg-orange-500/20 px-2 font-mono text-xs font-medium text-orange-300 select-none sm:px-3 cursor-pointer'
              : 'min-h-[48px] min-w-0 rounded-lg border border-zinc-700 bg-[#10141A] px-2 font-mono text-xs font-medium text-zinc-300 select-none sm:px-3 cursor-pointer';
          };
          document.getElementById('s5-start').onclick = () => {
            const tier = diffTiers[5] || 0;
            s.st='PLAYING'; s.px=340; s.hp=tier>=1?5:3; s.inv=0.7; s.w=0; s.cap=[];
            spawnW(0); document.getElementById('s5-ov').classList.add('hidden');
          };
          const s5L = document.getElementById('s5-l'), s5R = document.getElementById('s5-r'), s5F = document.getElementById('s5-fire');
          s5L.onpointerdown = (e) => { s5L.setPointerCapture(e.pointerId); s.dir = -1; }; s5L.onpointerup = s5L.onpointercancel = s5L.onpointerleave = () => s.dir = 0;
          s5R.onpointerdown = (e) => { s5R.setPointerCapture(e.pointerId); s.dir = 1; }; s5R.onpointerup = s5R.onpointercancel = s5R.onpointerleave = () => s.dir = 0;
          s5F.onpointerdown = (e) => { s5F.setPointerCapture(e.pointerId); s.held = true; }; s5F.onpointerup = s5F.onpointercancel = s5F.onpointerleave = () => s.held = false;
          cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); const r=cv.getBoundingClientRect(); s.ptrX=((e.clientX-r.left)/r.width)*680; s.held=true; };
          cv.onpointermove = (e) => { if(e.buttons>0||e.pressure>0){ const r=cv.getBoundingClientRect(); s.ptrX=((e.clientX-r.left)/r.width)*680; } };
          cv.onpointerup = cv.onpointercancel = () => { s.ptrX=null; s.held=false; };
          const kd = (e) => { if(['ArrowLeft','ArrowRight','Space'].includes(e.code)&&s.st==='PLAYING') e.preventDefault(); s.keys[e.code]=true; };
          const ku = (e) => { s.keys[e.code]=false; };
          window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
          let last = performance.now(), raf = 0;
          function loop(now) {
            const dt = Math.min(0.035, (now - last) / 1000); last = now;
            const tier = diffTiers[5] || 0;
            if (s.st === 'PLAYING') {
              if(s.inv>0) s.inv-=dt; if(s.fcd>0) s.fcd-=dt;
              let vx = s.dir + (s.keys.KeyD||s.keys.ArrowRight?1:0) - (s.keys.KeyA||s.keys.ArrowLeft?1:0);
              if (s.ptrX !== null && Math.abs(s.ptrX - s.px) > 6) vx = Math.max(-1, Math.min(1, (s.ptrX - s.px)/42));
              s.px = Math.max(32, Math.min(648, s.px + vx * 310 * dt));
              if ((s.keys.Space || s.held || s.autoFire) && s.fcd <= 0) { s.bullets.push({ x:s.px, y:334 }); s.fcd = 0.24; }
              for (let i=s.bullets.length-1; i>=0; i--) { s.bullets[i].y -= 520*dt; if (s.bullets[i].y < -15) s.bullets.splice(i,1); }
              const spM = tier >= 1 ? 0.65 : 1.0;
              s.targets.forEach(t => { t.x += t.vx*spM*dt; t.y += t.vy*spM*dt; if(t.x<36||t.x>644) t.vx*=-1; if(t.y>315) t.y=60; });
              if (tier < 2) {
                s.emp -= dt; if (s.emp <= 0 && s.targets.length) { const sh=s.targets[Math.floor(Math.random()*s.targets.length)]; s.emps.push({x:sh.x,y:sh.y+18}); s.emp=0.95; }
              } else s.emps = [];
              for (let i=s.emps.length-1; i>=0; i--) {
                s.emps[i].y += 190*dt;
                if (tier<3 && s.inv<=0 && Math.hypot(s.emps[i].x-s.px, s.emps[i].y-350)<22) {
                  s.emps.splice(i,1); s.hp--; s.inv=1.0;
                  if (s.hp<=0) { s.st='LOST'; document.getElementById('s5-msg').textContent='พลังเกราะป้อมปืนหมดแล้ว'; document.getElementById('s5-start').textContent='เริ่มใหม่'; document.getElementById('s5-ov').classList.remove('hidden'); }
                } else if (s.emps[i].y > 390) s.emps.splice(i,1);
              }
              for (let bi=s.bullets.length-1; bi>=0; bi--) {
                const b=s.bullets[bi]; let hit=false;
                for (const t of s.targets) {
                  if (Math.hypot(b.x-t.x, b.y-t.y)<=30) {
                    s.bullets.splice(bi,1); hit=true;
                    if (t.ok) {
                      s.cap.push(t.d);
                      if (s.w + 1 >= CONFIG.stage5DtmfTones.length) {
                        s.st='WON';
                        document.getElementById('s5-msg').innerHTML = 'ยิงจับสัญญาณครบทั้ง ' + CONFIG.stage5DtmfTones.length + ' หลักแล้ว! <div class="mt-2 flex flex-wrap justify-center gap-1.5 font-mono text-xs text-emerald-300">' + s.cap.map((d,i)=>'<span class="rounded border border-emerald-500/40 bg-[#080A0D] px-2 py-0.5">#'+(i+1)+': '+d+'</span>').join('') + '</div><div class="mt-1 text-xs font-normal text-zinc-300">นำตัวเลขที่ได้เรียงต่อกันแล้วกรอกลงในช่องคำตอบ</div>';
                        document.getElementById('s5-start').textContent = 'เล่นอีกรอบ';
                        document.getElementById('s5-ov').classList.remove('hidden');
                      } else { s.w++; spawnW(s.w); }
                    } else if (tier<3 && s.inv<=0) {
                      s.hp--; s.inv=0.85;
                      if(s.hp<=0){ s.st='LOST'; document.getElementById('s5-msg').textContent='ยิงผิดตัวเลข!'; document.getElementById('s5-start').textContent='เริ่มใหม่'; document.getElementById('s5-ov').classList.remove('hidden'); }
                    }
                    break;
                  }
                }
                if (hit) break;
              }
              document.getElementById('s5-hud').textContent = 'เกราะ: ' + (tier>=3?'อมตะ':s.hp+'/'+(tier>=1?5:3)) + ' · เวฟ: ' + (s.w+1) + '/' + CONFIG.stage5DtmfTones.length;
              document.getElementById('s5-cap').textContent = 'รหัส: ' + (s.cap.join('') || '-');
            }
            ctx.fillStyle='#070A0F'; ctx.fillRect(0,0,680,380);
            s.emps.forEach(e=>{ ctx.beginPath(); ctx.arc(e.x,e.y,6,0,6.28); ctx.fillStyle='#EF4444'; ctx.fill(); });
            s.targets.forEach(t=>{ const hl=tier>=3&&t.ok; ctx.beginPath(); ctx.arc(t.x,t.y,25,0,6.28); ctx.fillStyle=hl?'rgba(250,204,21,0.25)':'#10141A'; ctx.fill(); ctx.strokeStyle=hl?'#FACC15':'#38BDF8'; ctx.lineWidth=2; ctx.stroke(); ctx.fillStyle='#F4F4F5'; ctx.font='700 19px monospace'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(t.d,t.x,t.y); });
            ctx.fillStyle='#22C55E'; s.bullets.forEach(b=>ctx.fillRect(b.x-2,b.y-8,4,14));
            if(s.st!=='READY'){ ctx.fillStyle=tier>=3?'#FACC15':'#22C55E'; ctx.fillRect(s.px-16,342,32,16); }
            raf = requestAnimationFrame(loop);
          }
          raf = requestAnimationFrame(loop);
          activeCleanup = () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
          bindDifficultyGate(5, tiers5, extra5, () => { updateBand(); });
          bindForm(5, CONFIG.stage5Hash, 6, 'รหัสตัวเลขยังไม่ถูก! ตรวจสอบเลขตามลำดับคลื่นอีกครั้ง');
        } else if (currentView === 6) {
          const BIT_W = [128, 64, 32, 16, 8, 4, 2, 1];
          const tiers6 = [
            { title: 'ขั้นที่ 1 · ชะลอเลเซอร์ + แถบน้ำหนักบิต', desc: 'ลดความเร็วเลเซอร์ 3D ลง 40% + แสดงค่า 128..1 บนแถบหลอดไฟ', hint: 'ตัวอักษรใหญ่ A=65, B=66... ส่วนตัวเลข 0=48, 1=49... (บวกเลขตรงหลอดที่สว่าง)' },
            { title: 'ขั้นที่ 2 · เกราะ 5 + ลดตัวเลือก', desc: 'เพิ่มเกราะเป็น 5 และลดกล่องหลอกเหลือแค่ 1 กล่อง', hint: 'กด PHASE BOOST เพื่อพุ่งผ่านลำแสงเลเซอร์สีแดงได้โดยไม่เสียพลัง' },
            { title: 'ขั้นที่ 3 · ปิดเลเซอร์ + แสดงเลข ASCII', desc: 'ปิดเลเซอร์แดงทั้งหมด + บอกเลขฐาน 10 และไฮไลต์กล่องสีทอง', hint: 'ขับยานชนกล่องสีทองให้ครบทุกไบต์แล้วนำตัวอักษรมาเรียงต่อกัน' }
          ];
          const extra6 = '<div class="grid gap-1.5 font-mono text-xs sm:grid-cols-2">' + CONFIG.stage6BinaryRows.map((b,i)=>'<div class="flex justify-between px-2 py-0.5"><span class="text-zinc-500">ไบต์ #'+(i+1)+':</span><span class="text-emerald-400">'+b+' ('+parseInt(b,2)+')</span></div>').join('') + '</div>';
          root.innerHTML = stepper + \`
            <section class="space-y-6">
              <div class="space-y-2"><div class="text-xs font-mono text-zinc-400"><span class="text-emerald-400">ด่านที่ 6 จาก 8</span> · เกม 3 มิติ (Matrix Hover-Rover 3D)</div><h1 class="text-2xl font-bold text-white sm:text-3xl">ยานไบนารี 3 มิติ (Matrix Hover-Rover 3D)</h1><p class="text-sm text-zinc-300">อ่านไฟ 8-Bit บนกำแพงโฮโลแกรม 3 มิติหลังสนาม แปลงเป็นเลข ASCII แล้วขับยาน Hover-Rover พุ่งชนกล่องตัวอักษรที่ถูกต้องให้ครบ \${CONFIG.stage6BinaryRows.length} ไบต์</p></div>
              <div class="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-4">
                <div class="flex flex-wrap justify-between gap-2 rounded-lg border border-zinc-800 bg-[#080A0D] px-3.5 py-2 text-xs font-mono sm:px-4"><span id="m6-hud">เกราะ: 3/3 · ไบต์: 1/\${CONFIG.stage6BinaryRows.length}</span><span id="m6-cap" class="text-emerald-400">รหัส: -</span></div>
                <div id="m6-leds" class="grid grid-cols-8 gap-1 rounded-lg border border-zinc-800 bg-[#080A0D] p-2.5 text-center font-mono text-[11px]"></div>
                <div class="relative h-[260px] w-full overflow-hidden rounded-lg border border-zinc-800 bg-[#070A0F] sm:h-[380px]">
                  <div id="m6-mount" class="h-full w-full"></div>
                  <div id="m6-ov" class="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-[#070A0F]/88 p-3 text-center sm:gap-3 sm:p-4"><h2 id="m6-msg" class="text-base font-bold text-white sm:text-lg">พร้อมขับยาน Hover-Rover ในสนาม 3D หรือยัง?</h2><button id="m6-start" type="button" class="min-h-[44px] rounded-lg bg-emerald-500 px-6 text-sm font-semibold text-zinc-950 cursor-pointer">เริ่มภารกิจ 3D</button></div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] p-3">
                  <div id="m6-joy" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full border border-zinc-700 bg-[#10141A] select-none"><div id="m6-jk" class="h-9 w-9 rounded-full bg-emerald-500/80"></div></div>
                  <button id="m6-dash" type="button" class="min-h-[52px] rounded-xl border border-emerald-400 bg-emerald-500/20 px-3.5 text-xs font-semibold text-emerald-300 sm:px-4 sm:text-sm cursor-pointer">PHASE BOOST (Space)</button>
                </div>
                <form id="f6" class="border-t border-zinc-800 pt-5 space-y-3"><div class="flex flex-col gap-3 sm:flex-row"><input id="i6" value="\${progress.answers[6]||''}" placeholder="กรอกคำภาษาอังกฤษตัวพิมพ์ใหญ่..." class="min-h-[48px] flex-1 rounded-lg border border-zinc-700 bg-[#080A0D] px-4 font-mono uppercase text-white" /><button type="submit" class="min-h-[48px] rounded-lg bg-emerald-500 px-6 font-semibold text-zinc-950 cursor-pointer">ตรวจคำตอบ</button></div><p id="e6" class="hidden text-sm text-orange-400"></p></form>
                \${renderDifficultyHtml(6, tiers6, extra6)}
              </div>
            </section>\`;
          let curWave6 = 0;
          function renderLeds6(wIdx) {
            const el = document.getElementById('m6-leds');
            if (!el) return;
            const bits = CONFIG.stage6BinaryRows[wIdx] || '01000001';
            const tier = diffTiers[6] || 0;
            el.innerHTML = BIT_W.map((w, i) => {
              const on = bits[i] === '1';
              const bulb = on ? 'border-emerald-300 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]' : 'border-zinc-700 bg-zinc-900';
              const sub = tier >= 1
                ? '<div class="text-[10px] text-zinc-500">' + w + '</div><div class="' + (on ? 'text-emerald-400 font-bold' : 'text-zinc-600') + '">' + bits[i] + '</div>'
                : '<div class="text-[10px] text-zinc-500">B' + (7 - i) + '</div>';
              return '<div class="flex flex-col items-center gap-1"><span class="h-3.5 w-3.5 rounded-full border ' + bulb + '"></span>' + sub + '</div>';
            }).join('');
          }
          renderLeds6(0);
          let m6Api = null;
          if (window.__MOUNT_MATRIX_3D__) {
            activeCleanup = window.__MOUNT_MATRIX_3D__(document.getElementById('m6-mount'), {
              binaryRows: CONFIG.stage6BinaryRows,
              getTier: () => diffTiers[6] || 0,
              bindApi: (api) => { m6Api = api; },
              onHud: (hp, maxHp, w, cap, st) => {
                curWave6 = w;
                renderLeds6(w);
                const tier = diffTiers[6] || 0;
                const decTag = tier >= 3 ? ' · ASCII=' + parseInt(CONFIG.stage6BinaryRows[w] || '01000001', 2) : '';
                document.getElementById('m6-hud').textContent = 'เกราะ: ' + (tier>=3?'อมตะ':hp+'/'+maxHp) + ' · ไบต์: ' + (w+1) + '/' + CONFIG.stage6BinaryRows.length + decTag;
                document.getElementById('m6-cap').textContent = 'รหัส: ' + (cap || '-');
                if (st === 'LOST') { document.getElementById('m6-msg').textContent = 'ยานเสียหายหนักกลางสนาม!'; document.getElementById('m6-start').textContent = 'เริ่มภารกิจใหม่'; document.getElementById('m6-ov').classList.remove('hidden'); }
                if (st === 'WON') {
                  const chips = Array.from(cap).map((c,i)=>'<span class="rounded border border-emerald-500/40 bg-[#080A0D] px-2 py-0.5">#'+(i+1)+': '+c+'</span>').join('');
                  document.getElementById('m6-msg').innerHTML = 'รวบรวมรหัส ASCII ครบแล้ว! <div class="mt-2 flex flex-wrap justify-center gap-1.5 font-mono text-xs text-emerald-300">' + chips + '</div><div class="mt-1 text-xs font-normal text-zinc-300">นำตัวอักษรเรียงต่อกันแล้วพิมพ์ลงในช่องคำตอบ</div>';
                  document.getElementById('m6-start').textContent = 'เล่นอีกรอบ';
                  document.getElementById('m6-ov').classList.remove('hidden');
                }
              }
            });
          }
          document.getElementById('m6-start').onclick = () => { document.getElementById('m6-ov').classList.add('hidden'); m6Api?.start(); };
          document.getElementById('m6-dash').onclick = () => m6Api?.dash();
          bindJoy('m6-joy', 'm6-jk', (x, y) => m6Api?.setJoy(x, y));
          bindDifficultyGate(6, tiers6, extra6, () => { renderLeds6(curWave6); });
          bindForm(6, CONFIG.stage6Hash, 7, 'ยังไม่ถูก! ลองเช็กบิตซ้ายไปขวา (128 → 1) ทีละไบต์อีกรอบนะ');
        } else if (currentView === 7) {
          const cipher7 = CONFIG.stage7Cipher || CONFIG.stage7OskCipher || '';
          const tiers7 = [
            { title: 'ขั้นที่ 1 · ชะลอบิน + ขยายช่องเสา', desc: 'ความเร็วบินช้าลง 30% และช่องว่างระหว่างเสากว้างขึ้น', hint: 'จำนวนเฉพาะ 5 ตัวแรกคือ 2, 3, 5, 7, 11 — ตัวที่ 6 คือจำนวนเฉพาะถัดจาก 11' },
            { title: 'ขั้นที่ 2 · เกราะ 6 + เฉลยค่า Shift K', desc: 'เพิ่มเกราะเป็น 6 และแสดงค่า Shift K = 13 บนหน้าจอ', hint: 'เนื่องจากภาษาอังกฤษมี 26 ตัวอักษร การเลื่อน 13 ตำแหน่งจะสลับคู่กันไป-กลับพอดี' },
            { title: 'ขั้นที่ 3 · ประตูสีทอง + กันชนขอบจอ', desc: 'ไฮไลต์ประตูตัวอักษรที่ถูกเป็นสีทอง + ชนเสาไม่เสียพลัง', hint: 'บินเข้าประตูสีทองให้ครบทุกช่อง แล้วนำตัวอักษรมาเรียงต่อกัน' }
          ];
          const extra7 = '<div class="grid grid-cols-4 gap-1.5 font-mono text-xs sm:grid-cols-7">' + 'ABCDEFGHIJKLM'.split('').map(c=>'<div class="flex justify-center gap-1 rounded border border-zinc-800 py-1 text-zinc-300"><span class="text-emerald-300">'+c+'</span><span class="text-zinc-600">↔</span><span class="text-sky-400">'+String.fromCharCode(c.charCodeAt(0)+13)+'</span></div>').join('') + '</div>';
          root.innerHTML = stepper + \`
            <section class="space-y-6">
              <div class="space-y-2"><div class="text-xs font-mono text-zinc-400"><span class="text-emerald-400">ด่านที่ 7 จาก 8</span> · เกมบินฝ่าเสา 2D (Prime Shift Flight)</div><h1 class="text-2xl font-bold text-white sm:text-3xl">บินฝ่าประตูถอดรหัส 2 มิติ (Cipher Flight 2D)</h1><p class="text-sm text-zinc-300">คำนวณค่า <span class="font-mono text-white">Shift K</span> จากโจทย์คณิตศาสตร์ด้านล่าง แล้วบังคับเครื่องบินหลบเสาเพื่อเข้าประตูตัวอักษรที่ถอดรหัส <span class="font-mono text-emerald-300">\${cipher7}</span> ได้ถูกต้องทีละตัว</p></div>
              <div class="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-4">
                <div class="grid gap-3 sm:grid-cols-2">
                  <div class="rounded-lg border border-zinc-800 bg-[#080A0D] px-4 py-3 text-xs"><div class="font-mono text-orange-400">โจทย์หาค่าเลื่อนตำแหน่ง (Shift K)</div><p id="d7-rule" class="mt-1 text-zinc-300 leading-relaxed">\${(diffTiers[7]||0)>=2?'ลำดับจำนวนเฉพาะ: 2, 3, 5, 7, 11, 13 → Shift K = 13 (เลื่อนตัวอักษร 13 ตำแหน่ง)':'หาจำนวนเฉพาะตัวที่ 6 (2, 3, 5, 7, 11, K) แล้วใช้ค่า K เป็นระยะเลื่อนตัวอักษร'}</p></div>
                  <div class="flex flex-col justify-between rounded-lg border border-zinc-800 bg-[#080A0D] px-4 py-3 text-xs font-mono"><div class="flex justify-between text-sky-400"><span>ชุดเข้ารหัส: \${cipher7}</span><span id="d7-cur" class="text-emerald-400">ตัวที่ 1/\${cipher7.length}: \${cipher7[0]||''}</span></div><div id="d7-cap" class="mt-1 text-emerald-300">ได้แล้ว: -</div></div>
                </div>
                <div class="flex flex-wrap justify-between gap-2 rounded-lg border border-zinc-800 bg-[#080A0D] px-3.5 py-2 text-xs font-mono sm:px-4"><span id="d7-hud">เกราะ: 3/3</span><span class="text-sky-300">แตะค้าง / Space เพื่อบินขึ้น · ปล่อยเพื่อร่อนลง</span></div>
                <div class="relative flex min-h-[215px] items-center justify-center overflow-hidden rounded-lg border border-zinc-800 bg-[#070A0F] sm:min-h-0">
                  <canvas id="d7-cv" width="680" height="320" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="block h-auto w-full aspect-[680/320] select-none"></canvas>
                  <div id="d7-ov" class="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-[#070A0F]/88 p-3 text-center sm:gap-3 sm:p-4"><h2 id="d7-msg" class="text-base font-bold text-white sm:text-lg">พร้อมบินถอดรหัสทั้ง \${cipher7.length} ประตูหรือยัง?</h2><button id="d7-start" type="button" class="min-h-[44px] rounded-lg bg-emerald-500 px-6 text-sm font-semibold text-zinc-950 cursor-pointer">เริ่มบิน 2D</button></div>
                </div>
                <div class="flex justify-center"><button id="d7-thr" type="button" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="min-h-[54px] w-full max-w-sm rounded-xl border border-emerald-500/50 bg-emerald-500/20 px-4 font-mono text-xs font-semibold text-emerald-200 select-none sm:px-6 sm:text-sm cursor-pointer">กดค้างเพื่อบินขึ้น · JETPACK THRUST (Space / W)</button></div>
                <form id="f7" class="border-t border-zinc-800 pt-5 space-y-3"><div class="flex flex-col gap-3 sm:flex-row"><input id="i7" value="\${progress.answers[7]||''}" placeholder="กรอกคำตอบหลังบินผ่านประตู..." class="min-h-[48px] flex-1 rounded-lg border border-zinc-700 bg-[#080A0D] px-4 font-mono uppercase text-white" /><button type="submit" class="min-h-[48px] rounded-lg bg-emerald-500 px-6 font-semibold text-zinc-950 cursor-pointer">ตรวจคำตอบ</button></div><p id="e7" class="hidden text-sm text-orange-400"></p></form>
                \${renderDifficultyHtml(7, tiers7, extra7)}
              </div>
            </section>\`;
          const cv = document.getElementById('d7-cv'), ctx = cv.getContext('2d');
          const s = { st:'READY', py:160, vy:0, hp:3, inv:0, thr:false, sec:0, cap:[], pillars:[], gate:null };
          function dec13(c) { const k = c.charCodeAt(0); return (k < 65 || k > 90) ? c : String.fromCharCode(((k-65+13)%26)+65); }
          function buildS(idx) {
            const tier = diffTiers[7] || 0, gapH = tier >= 1 ? 142 : 116;
            s.pillars = [{ x:750, gy:96+Math.random()*124, gh:gapH, p:false }, { x:990, gy:96+Math.random()*124, gh:gapH, p:false }];
            const td = dec13(cipher7[idx] || 'A');
            const decoys = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter(c=>c!==td);
            const dc = decoys[Math.floor(Math.random()*decoys.length)], topOk = Math.random()>0.5;
            s.gate = { x:1235, top:topOk?td:dc, bot:topOk?dc:td, topOk, res:false };
            document.getElementById('d7-cur').textContent = 'ตัวที่ ' + (idx+1) + '/' + cipher7.length + ': ' + (cipher7[idx]||'');
          }
          document.getElementById('d7-start').onclick = () => {
            const tier = diffTiers[7] || 0;
            s.st='PLAYING'; s.py=160; s.vy=0; s.hp=tier>=2?6:3; s.inv=0.8; s.sec=0; s.cap=[];
            buildS(0); document.getElementById('d7-ov').classList.add('hidden');
          };
          const d7Thr = document.getElementById('d7-thr');
          cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); s.thr = true; };
          d7Thr.onpointerdown = (e) => { d7Thr.setPointerCapture(e.pointerId); s.thr = true; };
          cv.onpointerup = cv.onpointercancel = cv.onpointerleave = d7Thr.onpointerup = d7Thr.onpointercancel = d7Thr.onpointerleave = () => s.thr = false;
          const kd = (e) => { if(['Space','KeyW','ArrowUp'].includes(e.code)&&s.st==='PLAYING'){ e.preventDefault(); s.thr=true; } };
          const ku = (e) => { if(['Space','KeyW','ArrowUp'].includes(e.code)) s.thr=false; };
          window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
          let last = performance.now(), raf = 0;
          function loop(now) {
            const dt = Math.min(0.035, (now - last) / 1000); last = now;
            const tier = diffTiers[7] || 0;
            if (s.st === 'PLAYING') {
              if(s.inv>0) s.inv-=dt;
              s.vy = Math.max(-230, Math.min(240, s.vy + (s.thr ? -1080 : 520) * dt));
              s.py += s.vy * dt;
              if (s.py < 18 || s.py > 302) {
                s.py = Math.max(18, Math.min(302, s.py)); s.vy = 0;
                if (tier<3 && s.inv<=0) { s.hp--; s.inv=0.9; if(s.hp<=0){ s.st='LOST'; document.getElementById('d7-msg').textContent='พลังเกราะเครื่องบินหมดแล้ว'; document.getElementById('d7-start').textContent='เริ่มบินใหม่'; document.getElementById('d7-ov').classList.remove('hidden'); } }
              }
              const spd = (tier >= 1 ? 145 : 205) + s.sec * 5;
              s.pillars.forEach(p => {
                p.x -= spd * dt;
                if(!p.p && tier<3 && s.inv<=0 && Math.abs(115-p.x)<23 && (s.py-11 < p.gy-p.gh/2 || s.py+11 > p.gy+p.gh/2)) {
                  p.p = true; s.hp--; s.inv = 0.95;
                  if(s.hp<=0){ s.st='LOST'; document.getElementById('d7-msg').textContent='พลังเกราะเครื่องบินหมดแล้ว'; document.getElementById('d7-start').textContent='เริ่มบินใหม่'; document.getElementById('d7-ov').classList.remove('hidden'); }
                }
              });
              if (s.gate && s.st === 'PLAYING') {
                s.gate.x -= spd * dt;
                if (!s.gate.res && Math.abs(s.gate.x - 115) < 22) {
                  s.gate.res = true;
                  const top = s.py < 160;
                  if (top === s.gate.topOk) {
                    s.cap.push(top ? s.gate.top : s.gate.bot);
                    if (s.sec + 1 >= cipher7.length) {
                      s.st='WON';
                      const chips = s.cap.map((c,i)=>'<span class="rounded border border-emerald-500/40 bg-[#080A0D] px-2 py-0.5">#'+(i+1)+': '+c+'</span>').join('');
                      document.getElementById('d7-msg').innerHTML = 'บินผ่านครบทั้ง ' + cipher7.length + ' ประตูแล้ว! <div class="mt-2 flex flex-wrap justify-center gap-1.5 font-mono text-xs text-emerald-300">' + chips + '</div><div class="mt-1 text-xs font-normal text-zinc-300">นำตัวอักษรเรียงต่อกันแล้วกรอกลงในช่องคำตอบ</div>';
                      document.getElementById('d7-start').textContent = 'บินอีกรอบ';
                      document.getElementById('d7-ov').classList.remove('hidden');
                    } else { s.sec++; buildS(s.sec); }
                  } else {
                    if (tier<3) { s.hp--; s.inv=0.9; }
                    if (s.hp<=0){ s.st='LOST'; document.getElementById('d7-msg').textContent='เข้าประตูผิดช่อง!'; document.getElementById('d7-start').textContent='เริ่มบินใหม่'; document.getElementById('d7-ov').classList.remove('hidden'); }
                    else buildS(s.sec);
                  }
                }
              }
              document.getElementById('d7-hud').textContent = 'เกราะ: ' + (tier>=3?'อมตะขอบจอ':s.hp+'/'+(tier>=2?6:3));
              document.getElementById('d7-cap').textContent = 'ได้แล้ว: ' + (s.cap.join('') || '-');
            }
            ctx.fillStyle='#070B10'; ctx.fillRect(0,0,680,320);
            ctx.strokeStyle='rgba(56,189,248,0.25)'; ctx.setLineDash([8,8]); ctx.beginPath(); ctx.moveTo(0,160); ctx.lineTo(680,160); ctx.stroke(); ctx.setLineDash([]);
            s.pillars.forEach(p=>{ ctx.fillStyle='#0F766E'; ctx.fillRect(p.x-16,0,32,Math.max(0,p.gy-p.gh/2)); ctx.fillStyle='#0369A1'; ctx.fillRect(p.x-16,p.gy+p.gh/2,32,320); });
            if (s.gate) {
              const tH = tier>=3&&s.gate.topOk, bH = tier>=3&&!s.gate.topOk;
              ctx.fillStyle=tH?'rgba(250,204,21,0.24)':'rgba(34,197,94,0.18)'; ctx.fillRect(s.gate.x-28,16,56,134);
              ctx.strokeStyle=tH?'#FACC15':'#22C55E'; ctx.lineWidth=2; ctx.strokeRect(s.gate.x-28,16,56,134);
              ctx.fillStyle=bH?'rgba(250,204,21,0.24)':'rgba(56,189,248,0.18)'; ctx.fillRect(s.gate.x-28,170,56,134);
              ctx.strokeStyle=bH?'#FACC15':'#38BDF8'; ctx.lineWidth=2; ctx.strokeRect(s.gate.x-28,170,56,134);
              ctx.font='700 10px monospace'; ctx.textAlign='center'; ctx.fillStyle='#86EFAC'; ctx.fillText('TOP', s.gate.x, 30); ctx.fillStyle='#7DD3FC'; ctx.fillText('BOT', s.gate.x, 292);
              ctx.font='700 28px monospace'; ctx.textBaseline='middle';
              ctx.fillStyle=tH?'#FEF08A':'#ECFDF5'; ctx.fillText(s.gate.top, s.gate.x, 86);
              ctx.fillStyle=bH?'#FEF08A':'#E0F2FE'; ctx.fillText(s.gate.bot, s.gate.x, 234);
            }
            if(s.st!=='READY'){ ctx.fillStyle='#22C55E'; ctx.beginPath(); ctx.moveTo(133,s.py); ctx.lineTo(101,s.py-11); ctx.lineTo(107,s.py); ctx.lineTo(101,s.py+11); ctx.closePath(); ctx.fill(); ctx.fillStyle='#38BDF8'; ctx.beginPath(); ctx.arc(118,s.py,5,0,6.28); ctx.fill(); }
            raf = requestAnimationFrame(loop);
          }
          raf = requestAnimationFrame(loop);
          activeCleanup = () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
          bindDifficultyGate(7, tiers7, extra7, (t) => {
            if (t >= 2) {
              const r = document.getElementById('d7-rule');
              if (r) r.textContent = 'ลำดับจำนวนเฉพาะ: 2, 3, 5, 7, 11, 13 → Shift K = 13 (เลื่อนตัวอักษร 13 ตำแหน่ง)';
            }
          });
          bindForm(7, CONFIG.stage7Hash, 8, 'คำตอบยังไม่ถูก ลองคำนวณค่าจำนวนเฉพาะตัวที่ 6 (K) แล้วถอดรหัสแต่ละตัวใหม่อีกครั้ง');
        } else if (currentView === 8) {
          const tiers8 = [
            { title: 'ขั้นที่ 1 · เกราะ 5 + ลดคลื่นกระแทก', desc: 'เพิ่มเกราะเป็น 5 และชะลอคลื่นวงแหวนสีส้มลง 35%', hint: 'เปิด Auto-Fire แล้ววนรอบแกนกลาง เมื่อเห็นวงแหวนสีเหลืองให้เตรียมกดกระโดดข้าม' },
            { title: 'ขั้นที่ 2 · Auto-Aim + กฎจับคู่เบส', desc: 'เลเซอร์เล็งเข้าแคปซูล DNA อัตโนมัติ + บอกกฎจับคู่เบส Transcription', hint: 'แบ่ง DNA ทีละ 3 เบส (Codon) แล้วจับคู่เบสตรงข้ามเป็นสาย mRNA (5\\x27→3\\x27)' },
            { title: 'ขั้นที่ 3 · เกราะอมตะ + ตาราง Codon', desc: 'ไม่เสียพลังชีวิตในสนาม 3D + เปิดตารางเทียบกรดอะมิโน', hint: 'นำ mRNA ทีละ 3 ตัวไปเทียบในตารางด้านล่าง แล้วตามด้วยขีด "-" และรหัส 4 หลักนอกจอ' }
          ];
          const extra8 = '<div class="space-y-2 text-xs"><div class="font-mono text-emerald-400">ตารางเทียบ Codon (mRNA 5\\x27→3\\x27) → ชื่อย่อกรดอะมิโน 1 ตัวอักษร:</div><div class="grid grid-cols-2 gap-1.5 font-mono sm:grid-cols-4">' + ['AAA = Lys (K)','ACU = Thr (T)','AUU = Ile (I)','GAA = Glu (E)','GGU = Gly (G)','UAU = Tyr (Y)','UUU = Phe (F)'].map(e=>'<div class="rounded border border-zinc-800 px-2 py-1 text-zinc-200">'+e+'</div>').join('') + '</div><div class="text-orange-300">อย่าลืมใส่ขีด "-" คั่นระหว่างคำ 7 ตัวกับเลข 4 หลักจากกล่องของจริง (XXXXXXX-XXXX)</div></div>';
          const defeatedInit = progress.unlockedStage === 9;
          root.innerHTML = stepper + \`
            <section class="space-y-6">
              <div class="space-y-2"><div class="text-xs font-mono text-zinc-400"><span class="text-orange-400">ด่านที่ 8 จาก 8</span> · เกม 3 มิติ Three.js + ปริศนานอกจอ</div><h1 class="text-2xl font-bold text-white sm:text-3xl">ถอดรหัสแกนเกลียวคู่ 3 มิติ (DNA Bio-Core 3D)</h1><p class="text-sm text-zinc-300">ส่วนที่ 1: บังคับยานยิงทำลายแคปซูลเบส 7 ชุดรอบแกนเกลียวคู่ DNA 3 มิติพร้อมกระโดดข้ามคลื่นสีส้ม จากนั้นส่วนที่ 2: แปลรหัส DNA แล้วรวมกับรหัสลับจากของจริงนอกจอ</p></div>
              <div class="rounded-xl border border-zinc-800 bg-[#10141A] p-4 sm:p-6 space-y-4">
                <div class="flex flex-wrap justify-between gap-2 rounded-lg border border-zinc-800 bg-[#080A0D] px-3.5 py-2 text-xs font-mono sm:px-4"><span id="b8-hud">เกราะ: 3/3</span><span id="b8-cnt" class="text-emerald-400">ทำลาย DNA: \${defeatedInit?'7/7':'0/7'}</span><span class="text-sky-300">เห็นวงเหลืองเตือน = เตรียมกระโดดข้ามวงแหวนส้ม</span></div>
                <div class="relative h-[260px] w-full overflow-hidden rounded-lg border border-zinc-800 bg-[#070A0F] sm:h-[380px]">
                  <div id="b8-mount" class="h-full w-full"></div>
                  <div id="b8-ov" class="\${defeatedInit?'hidden ':''}absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-[#070A0F]/88 p-3 text-center sm:gap-3 sm:p-4"><h2 id="b8-msg" class="text-base font-bold text-white sm:text-lg">พร้อมปลดล็อกแกนเกลียวคู่ DNA หรือยัง?</h2><button id="b8-start" type="button" class="min-h-[44px] rounded-lg bg-orange-500 px-6 text-sm font-semibold text-zinc-950 cursor-pointer">เริ่มเกม 3D</button></div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#080A0D] p-3">
                  <div id="b8-joy" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full border border-zinc-700 bg-[#10141A] select-none"><div id="b8-jk" class="h-9 w-9 rounded-full border border-sky-400 bg-sky-500/70"></div></div>
                  <div class="flex flex-1 flex-wrap justify-end gap-2">
                    <button id="b8-jmp" type="button" class="min-h-[52px] rounded-xl border border-orange-500/50 bg-orange-500/15 px-3.5 text-xs font-semibold text-orange-300 sm:px-4 sm:text-sm cursor-pointer">กระโดด (Shift)</button>
                    <button id="b8-fire" type="button" oncontextmenu="return false" style="touch-action:none;-webkit-touch-callout:none" class="min-h-[52px] rounded-xl border border-emerald-400 bg-emerald-500/20 px-3.5 text-xs font-semibold text-emerald-300 select-none sm:px-4 sm:text-sm cursor-pointer">ยิงเลเซอร์ (Space)</button>
                    <button id="b8-auto" type="button" class="min-h-[52px] rounded-xl border border-zinc-700 bg-[#10141A] px-3 text-xs font-mono font-medium text-zinc-300 select-none cursor-pointer">Auto-Fire: ปิด</button>
                  </div>
                </div>
                <div id="b8-phase2" class="\${defeatedInit?'grid gap-4 sm:grid-cols-2':'hidden'}">
                  <div class="rounded-lg border border-zinc-800 bg-[#080A0D] p-4 space-y-2"><div class="text-xs font-mono text-emerald-400">ส่วนที่ 1 · ถอดรหัส DNA → กรดอะมิโน (ชื่อย่อ 1 ตัวอักษร)</div><div class="rounded bg-[#10141A] p-3 text-center font-mono text-emerald-400">3&apos;- CCA TAA AAA TGA TTT CTT ATA -5&apos;</div><p id="b8-rule" class="\${(diffTiers[8]||0)>=2?'font-mono text-xs text-sky-300':'hidden'}">กฎจับคู่เบส Transcription: A→U, T→A, C→G, G→C (อ่าน mRNA ทิศ 5&apos;→3&apos;)</p></div>
                  <div class="rounded-lg border border-zinc-800 bg-[#080A0D] p-4 space-y-2"><div class="text-xs font-mono text-orange-400">ส่วนที่ 2 · นอกเกมของจริง (ซอง/กล่องของขวัญ)</div><p class="text-sm text-zinc-300">หยิบกล่องของขวัญหรือซองมาม่าของจริงที่เพื่อนให้ไว้ แล้วนำเลขรหัสลับ 4 หลักมาต่อท้าย (XXXXXXX-XXXX)</p></div>
                </div>
                <form id="f8" class="border-t border-zinc-800 pt-5 space-y-3"><div class="flex flex-col gap-3 sm:flex-row"><input id="i8" value="\${progress.answers[8]||''}" placeholder="XXXXXXX-XXXX" class="min-h-[48px] flex-1 rounded-lg border border-zinc-700 bg-[#080A0D] px-4 font-mono uppercase text-white" /><button type="submit" class="min-h-[48px] rounded-lg bg-emerald-500 px-6 font-semibold text-zinc-950 cursor-pointer">ถอดรหัสของขวัญ</button></div><p id="e8" class="hidden text-sm text-orange-400"></p></form>
                \${renderDifficultyHtml(8, tiers8, extra8)}
              </div>
            </section>\`;
          let b8Api = null, autoFire8 = false;
          if (window.__MOUNT_BOSS_3D__) {
            activeCleanup = window.__MOUNT_BOSS_3D__(document.getElementById('b8-mount'), {
              initiallyDefeated: defeatedInit,
              getTier: () => diffTiers[8] || 0,
              bindApi: (api) => { b8Api = api; },
              onHud: (hp, maxHp, dest, st) => {
                document.getElementById('b8-hud').textContent = 'เกราะ: ' + ((diffTiers[8]||0)>=3?'อมตะ':hp+'/'+maxHp);
                document.getElementById('b8-cnt').textContent = 'ทำลาย DNA: ' + dest + '/7';
                if (st === 'LOST') { document.getElementById('b8-msg').textContent = 'พลังเกราะยานหมดแล้ว'; document.getElementById('b8-start').textContent = 'เริ่มใหม่อีกครั้ง'; document.getElementById('b8-ov').classList.remove('hidden'); }
                if (st === 'DEFEATED') {
                  document.getElementById('b8-phase2').className = 'grid gap-4 sm:grid-cols-2';
                }
              }
            });
          }
          document.getElementById('b8-start').onclick = () => { document.getElementById('b8-ov').classList.add('hidden'); b8Api?.start(); };
          document.getElementById('b8-jmp').onclick = () => b8Api?.jump();
          const b8Auto = document.getElementById('b8-auto');
          b8Auto.onclick = () => {
            autoFire8 = !autoFire8;
            b8Api?.setAutoFire(autoFire8);
            b8Auto.textContent = autoFire8 ? 'Auto-Fire: เปิด' : 'Auto-Fire: ปิด';
            b8Auto.className = autoFire8
              ? 'min-h-[52px] rounded-xl border border-sky-400 bg-sky-500/20 px-3 text-xs font-mono font-medium text-sky-300 select-none cursor-pointer'
              : 'min-h-[52px] rounded-xl border border-zinc-700 bg-[#10141A] px-3 text-xs font-mono font-medium text-zinc-300 select-none cursor-pointer';
          };
          const b8Fire = document.getElementById('b8-fire');
          b8Fire.onpointerdown = (e) => { b8Fire.setPointerCapture(e.pointerId); b8Api?.fire(true); };
          b8Fire.onpointerup = b8Fire.onpointercancel = b8Fire.onpointerleave = () => b8Api?.fire(false);
          bindJoy('b8-joy', 'b8-jk', (x, y) => b8Api?.setJoy(x, y));
          bindDifficultyGate(8, tiers8, extra8, (t) => {
            if (t >= 2) {
              const r = document.getElementById('b8-rule');
              if (r) r.className = 'font-mono text-xs text-sky-300';
            }
          });
          bindForm(8, CONFIG.stage8Hash, 9, 'รหัสยังไม่ถูก ลองตรวจตัวอักษรจาก DNA ทั้ง 7 ตำแหน่งและรหัสจากซอง/กล่องของขวัญ (ต้องมีขีด "-" คั่น)');
        } else if (currentView === 9) {
          let payload = null;
          try {
            const key = [1,2,3,4,5,6,7,8].map(n => norm(progress.answers[n])).join('');
            const dec = CryptoJS.AES.decrypt(CONFIG.encryptedVictory, key).toString(CryptoJS.enc.Utf8);
            if (dec) payload = JSON.parse(dec);
          } catch (e) {}
          if (!payload) { root.innerHTML = '<div class="rounded-xl border border-orange-500/40 bg-[#10141A] p-6 text-center"><p class="text-orange-400">ไม่สามารถถอดรหัสของขวัญได้</p></div>'; return; }
          startFireworks();
          root.innerHTML = stepper + \`
            <section class="relative z-10 rounded-xl border border-emerald-500/40 bg-[#10141A] p-6 sm:p-8 space-y-6">
              <div><div class="text-xs font-mono text-emerald-400">ภารกิจสำเร็จครบ 8 ด่าน · ถอดรหัส AES-256 สำเร็จ</div><h1 class="mt-2 text-2xl font-bold text-white sm:text-4xl">ยินดีด้วย! คุณผ่านครบทั้ง 8 ด่านแล้ว</h1><p class="mt-2 text-sm font-mono text-orange-300">\${payload.senderTag || 'Game Outside Game'}</p></div>
              <div class="rounded-lg border border-zinc-800 bg-[#080A0D] p-5 text-base leading-relaxed text-zinc-200 whitespace-pre-line">\${payload.victoryMessage}</div>
              <div class="rounded-xl border border-emerald-500/50 bg-[#080A0D] p-5 space-y-3">
                <div class="text-xs font-mono text-emerald-400">ของขวัญปีใหม่ของคุณ · STEAM PRODUCT KEY</div>
                <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div class="rounded-lg border border-zinc-800 bg-[#10141A] px-4 py-3 font-mono text-lg font-bold tracking-widest text-emerald-300">\${payload.steamKey}</div>
                  <button id="cp-key" type="button" class="min-h-[48px] rounded-lg bg-emerald-500 px-5 text-sm font-semibold text-zinc-950 cursor-pointer">คัดลอก Steam Key</button>
                </div>
              </div>
            </section>\`;
          document.getElementById('cp-key').onclick = () => {
            navigator.clipboard.writeText(payload.steamKey);
            document.getElementById('cp-key').textContent = 'คัดลอกโค้ดแล้ว!';
          };
        }

        document.querySelector('[data-active-step]')?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        document.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
          const id = Number(b.getAttribute('data-step'));
          if (progress.unlockedStage >= id) { cleanupStageRuntime(); currentView = id; render(); }
        });
      }

      render();
    })();
  </script>
</body>
</html>
`;
}
