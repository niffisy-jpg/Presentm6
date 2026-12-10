import type { GameConfig } from '../types';

export function buildStandaloneHtml(config: GameConfig): string {
  const safeJson = JSON.stringify(config, null, 2).replace(/<\//g, '<\\/');

  return `<!doctype html>
<html lang="th" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Take Your Gift — 10-Stage Arcade</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <script src="https://cdnjs.cloudflare.com/ajax/libs/crypto-js/4.2.0/crypto-js.min.js"></script>
  <script type="importmap">
    { "imports": { "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js" } }
  </script>
  <style>
    :root { --bg:#090B0E; --panel:#10141A; --well:#080A0D; --border:#27272A; --green:#22C55E; --orange:#F97316; --sky:#38BDF8; --text:#F4F4F5; --muted:#A1A1AA; }
    * { box-sizing:border-box; margin:0; padding:0; -webkit-tap-highlight-color:transparent; }
    html, body { overscroll-behavior-y:contain; touch-action:manipulation; }
    body {
      min-height:100dvh; background:var(--bg); color:var(--text); font-family:"IBM Plex Sans Thai",sans-serif;
      background-image:radial-gradient(circle at 50% 0%,rgba(34,197,94,.06) 0%,transparent 45%),linear-gradient(to bottom,rgba(255,255,255,.015) 1px,transparent 1px),linear-gradient(to right,rgba(255,255,255,.015) 1px,transparent 1px);
      background-size:100% 100%,36px 36px,36px 36px; display:flex; flex-direction:column;
    }
    .mono { font-family:"JetBrains Mono",monospace; }
    header { position:sticky; top:0; z-index:30; border-bottom:1px solid rgba(39,39,42,.85); background:rgba(9,11,14,.95); }
    .hdr-in { max-width:960px; margin:0 auto; padding:12px 16px; display:flex; align-items:center; justify-content:space-between; gap:12px; }
    .brand { font-weight:700; font-size:16px; color:#fff; display:flex; align-items:center; gap:8px; text-decoration:none; }
    .btn { display:inline-flex; align-items:center; justify-content:center; gap:6px; min-height:44px; padding:8px 14px; border-radius:10px; font-weight:600; font-size:13px; border:1px solid var(--border); background:#18181B; color:#E4E4E7; cursor:pointer; touch-action:none; user-select:none; transition:transform .08s ease, filter .08s ease; }
    .btn:hover:not(:disabled) { border-color:rgba(34,197,94,.6); color:#fff; }
    .btn:active:not(:disabled), .btn.pressed:not(:disabled) { transform:scale(0.94); filter:brightness(1.1); box-shadow:0 0 0 2px rgba(255,255,255,.28); }
    .btn:disabled { opacity:.42; cursor:not-allowed; }
    .btn-primary { background:var(--green); color:#090B0E; border-color:var(--green); }
    .btn-orange { background:rgba(249,115,22,.16); color:#FDBA74; border-color:rgba(249,115,22,.5); }
    .btn-sky { background:rgba(56,189,248,.16); color:#7DD3FC; border-color:rgba(56,189,248,.5); }
    .btn-amber { background:rgba(245,158,11,.16); color:#FCD34D; border-color:rgba(245,158,11,.5); }
    .btn-sec { min-height:44px; min-width:58px; padding:6px 10px; font-size:11px; border-radius:11px; }
    .btn-circle-primary { width:68px; height:68px; min-height:68px; border-radius:999px; padding:4px; font-size:11px; font-weight:800; line-height:1.15; text-align:center; flex-direction:column; border-width:2px; box-shadow:0 0 18px rgba(34,197,94,.42); }
    main { max-width:940px; width:100%; margin:0 auto; padding:18px 14px 42px; flex:1; }
    .nav-bar { display:flex; gap:6px; overflow-x:auto; padding:6px; border:1px solid var(--border); border-radius:12px; background:#0D1015; margin-bottom:12px; }
    .nav-tab { min-height:38px; padding:6px 11px; border-radius:8px; font-size:12px; white-space:nowrap; border:1px solid transparent; background:transparent; color:#A1A1AA; cursor:pointer; }
    .nav-tab.active { border-color:rgba(34,197,94,.6); background:rgba(34,197,94,.15); color:#6EE7B7; font-weight:700; }
    .nav-tab:disabled { color:#52525B; cursor:not-allowed; }
    .save-bar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding:10px 14px; border:1px solid var(--border); border-radius:12px; background:#0D1015; margin-bottom:18px; font-size:12px; }
    .card { border:1px solid var(--border); border-radius:14px; background:var(--panel); padding:18px; }
    .stage-title { font-size:24px; font-weight:700; color:#fff; margin:6px 0 8px; }
    .stage-desc { font-size:14px; color:#D4D4D8; line-height:1.65; margin-bottom:14px; }
    .hud { display:flex; flex-wrap:wrap; justify-content:space-between; gap:8px; padding:10px 14px; border:1px solid var(--border); border-radius:10px; background:var(--well); font-size:12px; margin-bottom:12px; }
    .tut-bar { border:1px solid var(--border); border-radius:12px; background:rgba(16,20,26,.85); padding:10px 12px; margin-bottom:10px; transition:border-color .15s,background .15s; }
    .tut-bar.active { border-color:rgba(56,189,248,.65); background:rgba(8,47,73,.38); }
    .tut-top { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; }
    .tut-badge { display:inline-flex; align-items:center; gap:6px; padding:4px 9px; border-radius:7px; font-size:11px; font-weight:700; border:1px solid #3F3F46; background:#18181B; color:#D4D4D8; }
    .tut-bar.active .tut-badge { border-color:rgba(56,189,248,.45); background:rgba(56,189,248,.18); color:#7DD3FC; }
    .tut-drills { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:8px; padding-top:8px; border-top:1px solid rgba(56,189,248,.22); }
    .tut-pill { display:inline-flex; align-items:center; gap:4px; padding:3px 8px; border-radius:6px; font-size:11px; border:1px solid #3F3F46; background:#090B0E; color:#D4D4D8; }
    .tut-pill.done { border-color:rgba(34,197,94,.55); background:rgba(34,197,94,.16); color:#86EFAC; }
    .viewport { position:relative; width:100%; overflow:hidden; border-radius:12px; border:1px solid var(--border); background:#070A10; touch-action:none; user-select:none; }
    .viewport canvas { display:block; width:100%; height:auto; touch-action:none; user-select:none; pointer-events:none; }
    .crt-overlay { position:absolute; inset:0; pointer-events:none; z-index:4; background:repeating-linear-gradient(0deg,rgba(0,0,0,.15) 0px,rgba(0,0,0,.15) 1px,transparent 1px,transparent 3px),radial-gradient(ellipse at center,transparent 56%,rgba(0,0,0,.44) 100%); }
    .encounter-banner { position:absolute; left:50%; top:14px; transform:translateX(-50%); z-index:6; pointer-events:none; padding:5px 14px; border-radius:999px; border:1px solid rgba(248,113,113,.65); background:rgba(127,29,29,.88); color:#FECACA; font-size:11px; font-weight:700; letter-spacing:.08em; white-space:nowrap; }
    .clash-box { position:absolute; left:50%; bottom:18px; transform:translateX(-50%); z-index:6; width:min(320px,88%); background:rgba(9,11,14,.92); border:1px solid rgba(250,204,21,.75); border-radius:10px; padding:10px 12px; text-align:center; }
    .clash-track { position:relative; height:16px; border-radius:999px; background:#18181B; border:1px solid #3F3F46; overflow:hidden; margin:8px 0; }
    .clash-win { position:absolute; top:0; bottom:0; background:rgba(250,204,21,.48); border-left:2px solid #FACC15; border-right:2px solid #FACC15; }
    .clash-cur { position:absolute; top:0; bottom:0; width:4px; background:#FFFFFF; box-shadow:0 0 8px #FFFFFF; }
    .v3d { height:360px; }
    .vp-hint { position:absolute; right:10px; top:10px; z-index:3; pointer-events:none; background:rgba(0,0,0,.62); color:#D4D4D8; padding:4px 8px; border-radius:6px; font-size:10px; }
    .overlay { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; background:rgba(7,10,16,.88); text-align:center; padding:18px; z-index:7; }
    .ctrl-dock { display:flex; align-items:flex-end; justify-content:space-between; gap:10px; margin-top:10px; padding:10px; border-radius:12px; border:1px solid rgba(39,39,42,.85); background:#0B0F15; }
    .joy-wrap { display:flex; flex-direction:column; align-items:center; gap:5px; user-select:none; flex-shrink:0; }
    .joy-pad { position:relative; width:118px; height:118px; border-radius:999px; border:2px solid #3F3F46; background:#0A0E14; display:flex; align-items:center; justify-content:center; touch-action:none; user-select:none; transition:transform .1s ease, border-color .1s ease, box-shadow .1s ease; }
    .joy-pad.active { transform:scale(1.03); border-color:rgba(52,211,153,.82); background:#18181B; box-shadow:0 0 18px rgba(52,211,153,.28); }
    .joy-ring { position:absolute; inset:12px; border-radius:999px; border:1px solid #27272A; pointer-events:none; }
    .joy-knob { width:44px; height:44px; border-radius:999px; background:#34D399; box-shadow:0 0 14px rgba(52,211,153,.55); pointer-events:none; transition:transform .04s linear; }
    .action-cluster { display:flex; flex-direction:column; align-items:flex-end; gap:6px; user-select:none; }
    .cluster-main { display:flex; align-items:flex-end; justify-content:flex-end; gap:8px; }
    .cluster-left { display:flex; flex-direction:column; align-items:flex-end; gap:6px; }
    .cluster-left-row { display:flex; align-items:center; justify-content:flex-end; gap:6px; }
    .cluster-right { display:flex; flex-direction:column; align-items:center; gap:6px; }
    @media (max-width: 639px) {
      .hdr-in { padding:8px 12px; }
      main { padding:10px 8px 28px; }
      .card { padding:12px; }
      .stage-title { font-size:18px; margin:4px 0; }
      .stage-desc { font-size:12px; line-height:1.45; margin-bottom:10px; }
      .hud { padding:7px 10px; font-size:11px; margin-bottom:8px; }
      .viewport canvas { height:38dvh; min-height:220px; max-height:330px; object-fit:contain; background:#06090F; }
      .v3d { height:38dvh; min-height:220px; max-height:330px; }
      .ctrl-dock { padding:8px; gap:8px; }
    }
    .t-legend { display:flex; flex-wrap:wrap; align-items:center; gap:10px; margin-top:8px; padding:8px 12px; border-radius:10px; border:1px solid rgba(39,39,42,.85); background:#080B10; font-size:11px; color:#A1A1AA; }
    .t-dot { width:10px; height:10px; border-radius:999px; display:inline-block; margin-right:4px; }
    .code-box { margin-top:16px; border:1px solid rgba(34,197,94,.45); background:rgba(34,197,94,.09); border-radius:12px; padding:14px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; }
    .answer-row { display:flex; flex-wrap:wrap; gap:10px; margin-top:14px; }
    .answer-row input { flex:1; min-width:200px; min-height:46px; border-radius:8px; border:1px solid #3F3F46; background:var(--well); padding:8px 12px; color:#fff; font-size:15px; text-transform:uppercase; }
    .assist-box { margin-top:16px; border-top:1px solid var(--border); padding-top:14px; }
    .assist-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:8px; margin-top:10px; }
    .assist-item { border:1px solid var(--border); border-radius:8px; background:var(--well); padding:10px; font-size:12px; line-height:1.5; }
    .err { color:#FB923C; font-size:13px; margin-top:8px; }
    .hidden { display:none !important; }
    footer { border-top:1px solid rgba(39,39,42,.7); padding:16px; text-align:center; font-size:12px; color:#71717A; }
  </style>
</head>
<body>
  <header>
    <div class="hdr-in">
      <a href="?" class="brand" id="brand-home"><span>&gt;_</span><span>Take Your Gift</span></a>
      <div style="display:flex;gap:8px;align-items:center;">
        <button type="button" class="btn btn-sky" id="btn-bgm">เพลง: เปิด</button>
        <button type="button" class="btn" id="btn-reset">เริ่มเล่นใหม่</button>
      </div>
    </div>
  </header>

  <main>
    <nav class="nav-bar" id="nav-bar"></nav>
    <div class="save-bar">
      <div>ความคืบหน้า: <strong class="mono" style="color:#4ADE80" id="save-progress-text">ผ่านแล้ว 0/10 ด่าน</strong> <span id="save-feedback" class="mono"></span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn" id="btn-save-json">บันทึกเซฟ (.json)</button>
        <button type="button" class="btn btn-orange" id="btn-load-json">โหลดไฟล์เซฟ</button>
        <input type="file" id="save-file-input" accept=".json,application/json" class="hidden" />
      </div>
    </div>
    <div id="stage-host"></div>
  </main>

  <footer>Take Your Gift · มินิเกม 10 ด่าน 2D &amp; 3D พร้อมระบบบันทึกเซฟไฟล์</footer>

  <script id="game-config">
    const CONFIG = ${safeJson};
    window.GAME_CONFIG = CONFIG;
  </script>

  <script type="module">
    import * as THREE from 'three';

    const STAGE1_REWARD_KEY = 'GAME_OUTSIDE_STAGE_1_KEY';
    const SAVE_SALT = 'GOG_SAVE_SALT_V3';
    const STORAGE_KEY = 'gog_standalone_v6';
    const TOTAL = 10;
    const VICTORY = 11;
    const cfg = window.GAME_CONFIG || { stageHashes: [], stageRewardCiphers: [], encryptedVictory: '' };

    // Shared Web Audio SFX + 10-track 128-step 6-voice Undertale-inspired Chiptune BGM
    let audioCtx = null, noiseBuf = null, bgmBus = null, bgmGain = null, bgmMuted = false, bgmStage = null, bgmStep = 0, bgmNext = 0, bgmTimer = null;
    const getAC = () => {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      if (!audioCtx) audioCtx = new C();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    };
    const getNB = (ctx) => {
      if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
      const len = Math.floor(ctx.sampleRate * 0.25), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return (noiseBuf = b);
    };
    const getBus = (ctx) => {
      if (bgmBus && bgmGain) return bgmBus;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-16, ctx.currentTime);
      comp.knee.setValueAtTime(18, ctx.currentTime);
      comp.ratio.setValueAtTime(4, ctx.currentTime);
      comp.attack.setValueAtTime(0.004, ctx.currentTime);
      comp.release.setValueAtTime(0.14, ctx.currentTime);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.88, ctx.currentTime);
      comp.connect(g); g.connect(ctx.destination);
      bgmBus = comp; bgmGain = g;
      return comp;
    };
    const tone = (f, dur, type, vol, endF, delay) => {
      try {
        const ctx = getAC(); if (!ctx) return;
        const t = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type || 'triangle'; o.frequency.setValueAtTime(f, t);
        if (endF) o.frequency.exponentialRampToValueAtTime(Math.max(20, endF), t + dur);
        g.gain.setValueAtTime(vol || 0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
      } catch {}
    };
    const sfxWarn = (kind) => {
      if (kind === 'AMBER') { tone(660, 0.08, 'triangle', 0.08, 880, 0); tone(880, 0.1, 'triangle', 0.07, 1046, 0.06); }
      else if (kind === 'RED') { tone(540, 0.11, 'sawtooth', 0.09, 220, 0); tone(760, 0.12, 'square', 0.06, 300, 0.05); }
      else { tone(740, 0.07, 'sine', 0.06, 1180, 0); }
    };
    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const arpBar = (roots, offs) => {
      const out = [];
      for (let i = 0; i < 16; i++) {
        const r = roots[Math.floor(i / 4)] || roots[0];
        out.push(r <= 0 ? 0 : r + offs[i % offs.length]);
      }
      return out;
    };
    const padBars = (chords) => {
      const out = [];
      for (const ch of chords) { out.push(ch); for (let k = 1; k < 16; k++) out.push([]); }
      return out;
    };
    const BGM_TRACKS = {
      1: { bpm:136, lt:'square', ht:'triangle', bt:'sawtooth',
        lead:[69,0,72,0,76,0,74,72,71,0,72,74,76,0,69,0,79,0,76,0,74,72,71,0,72,74,76,79,81,0,76,0,81,0,79,76,77,0,76,74,72,0,74,72,71,0,69,0,69,72,76,0,79,0,76,74,76,0,74,72,71,72,76,0,77,0,77,79,81,0,77,0,79,0,79,81,83,0,79,0,76,0,74,72,71,0,72,74,76,79,81,0,83,0,79,0,81,0,81,83,84,0,81,79,77,0,79,77,76,0,72,0,74,76,77,79,81,0,83,0,84,0,83,81,79,0,76,0],
        harmony:[64,0,69,0,72,0,71,69,67,0,69,71,72,0,64,0,76,0,72,0,71,69,67,0,69,71,72,76,76,0,72,0,76,0,74,72,72,0,72,71,69,0,71,69,68,0,64,0,64,69,72,0,74,0,72,71,72,0,71,69,68,69,71,0,72,0,72,74,77,0,72,0,74,0,74,76,79,0,74,0,72,0,71,69,67,0,69,71,72,74,76,0,79,0,76,0,77,0,77,79,81,0,77,76,74,0,76,74,72,0,69,0,69,72,74,76,77,0,79,0,81,0,79,76,74,0,71,0],
        bass:[45,0,45,45,52,0,45,0,43,0,43,43,50,0,43,0,41,0,41,41,48,0,41,0,40,0,47,0,52,0,40,0,45,45,57,45,41,41,53,41,43,43,55,43,40,40,52,40,45,45,57,45,43,43,55,43,41,41,53,41,40,47,52,40,41,41,53,41,41,53,41,53,43,43,55,43,43,55,43,55,40,40,52,40,40,52,40,52,45,45,57,45,43,43,55,43,41,41,53,41,41,53,41,53,43,43,55,43,45,45,57,45,50,50,62,50,43,43,55,43,45,0,52,0,40,47,52,0],
        arp:[].concat(arpBar([57,57,55,55],[0,3,7,12]),arpBar([53,53,52,52],[0,4,7,12]),arpBar([57,53,55,52],[0,3,7,12]),arpBar([57,55,53,52],[0,4,7,12]),arpBar([53,53,55,55],[0,4,7,12]),arpBar([52,52,57,55],[0,3,7,12]),arpBar([53,53,55,57],[0,4,7,12]),arpBar([50,55,57,52],[0,3,7,12])),
        pad:padBars([[57,60,64],[55,59,62],[53,57,60],[52,56,59],[53,57,60],[55,59,62],[53,57,60],[52,59,64]]),
        drums:'C.H.S.H.K.KHS.HOK.H.S.H.K.KHS.TTC.H.S.HOK.KHS.HOK.H.S.H.KKSKTTSS' },
      2: { bpm:142, lt:'sawtooth', ht:'square', bt:'triangle',
        lead:[62,62,74,0,69,0,68,67,65,0,62,65,67,0,0,0,60,60,72,0,69,0,67,65,64,65,67,69,73,0,69,0,74,0,74,77,76,0,74,72,70,0,69,67,69,0,72,0,74,72,70,69,67,0,65,64,62,65,69,73,74,0,0,0,65,0,69,70,74,0,72,70,69,0,67,65,67,0,69,0,70,0,72,74,77,0,76,74,73,0,76,74,73,69,64,0,74,74,86,0,81,0,80,79,77,0,74,77,79,0,81,0,82,0,81,79,77,0,76,74,73,74,76,79,81,0,74,0],
        harmony:[57,57,69,0,65,0,64,62,62,0,57,62,64,0,0,0,55,55,67,0,64,0,62,60,61,62,64,65,69,0,64,0,69,0,69,72,72,0,69,67,65,0,64,62,64,0,67,0,69,67,65,64,62,0,60,61,57,62,64,69,69,0,0,0,62,0,65,67,69,0,67,65,64,0,62,60,62,0,64,0,65,0,67,69,72,0,70,69,69,0,73,70,69,64,61,0,69,69,81,0,77,0,76,74,74,0,69,74,76,0,77,0,77,0,77,74,74,0,72,70,69,70,73,76,76,0,69,0],
        bass:[38,0,50,0,38,0,50,0,38,0,50,0,41,43,45,0,36,0,48,0,36,0,48,0,33,0,45,0,37,0,45,0,38,38,50,38,36,36,48,36,34,34,46,34,33,33,45,33,34,34,46,34,31,31,43,31,33,0,45,0,38,45,50,0,34,34,46,34,36,36,48,36,38,38,50,38,33,33,45,33,34,34,46,34,36,36,48,36,33,45,33,45,37,45,49,45,38,38,50,38,38,38,50,38,34,34,46,34,36,36,48,36,34,34,46,34,31,31,43,31,33,37,45,49,38,0,50,0],
        arp:[].concat(arpBar([50,50,50,53],[0,3,7,12]),arpBar([48,48,45,49],[0,4,7,12]),arpBar([50,48,46,45],[0,3,7,12]),arpBar([46,43,45,50],[0,4,7,12]),arpBar([46,48,50,45],[0,4,7,12]),arpBar([46,48,45,49],[0,3,7,12]),arpBar([50,50,46,48],[0,3,7,12]),arpBar([46,43,45,50],[0,4,7,12])),
        pad:padBars([[50,53,57],[48,52,55],[50,53,57],[45,49,52],[46,50,53],[45,49,52],[50,53,57],[45,52,57]]),
        drums:'C.HKS.H.K.KHS.KHK.HKS.HOK.KHS.TTC.HKS.H.KHHKS.KHK.HKS.H.KKHKTTSS' },
      3: { bpm:150, lt:'square', ht:'sawtooth', bt:'sawtooth',
        lead:[64,67,71,76,0,74,71,0,72,71,69,67,66,67,71,0,64,67,71,79,0,78,76,0,74,72,71,69,71,0,76,0,79,0,78,76,74,0,72,71,69,71,72,74,76,0,71,0,72,74,76,79,0,78,76,74,72,71,69,67,66,0,64,0,72,0,76,79,78,0,74,71,72,0,74,76,79,0,76,0,81,0,79,78,76,0,74,72,71,74,76,78,83,0,79,0,76,79,83,88,0,86,83,0,84,83,81,79,78,79,83,0,76,79,83,86,0,84,83,81,79,78,76,74,76,0,83,0],
        harmony:[59,64,67,71,0,71,67,0,67,67,64,64,63,64,67,0,59,64,67,74,0,74,71,0,71,69,67,64,66,0,71,0,74,0,74,72,71,0,69,67,64,67,69,71,71,0,67,0,67,71,72,74,0,74,72,71,69,67,64,62,63,0,59,0,67,0,72,76,74,0,71,67,67,0,69,72,76,0,72,0,76,0,74,72,71,0,69,67,66,71,72,74,78,0,74,0,71,76,79,83,0,81,79,0,79,78,76,74,74,76,79,0,71,76,79,81,0,79,78,76,74,74,71,71,71,0,79,0],
        bass:[40,40,52,40,40,52,40,52,48,48,60,48,47,47,59,47,40,40,52,40,43,43,55,43,45,45,57,45,47,51,54,47,43,43,55,43,42,42,54,42,40,40,52,40,47,47,59,47,48,48,60,48,50,50,62,50,45,45,57,45,47,54,59,47,48,48,60,48,50,50,62,50,40,40,52,40,43,43,55,43,45,45,57,45,50,50,62,50,47,47,59,47,47,54,59,47,40,40,52,40,40,52,40,52,48,48,60,48,47,47,59,47,40,40,52,40,45,45,57,45,47,54,59,47,40,47,52,40],
        arp:[].concat(arpBar([52,52,48,47],[0,3,7,12]),arpBar([52,55,57,59],[0,4,7,12]),arpBar([55,54,52,59],[0,3,7,12]),arpBar([48,50,57,59],[0,4,7,12]),arpBar([48,50,52,55],[0,4,7,12]),arpBar([57,50,59,59],[0,3,7,12]),arpBar([52,52,48,47],[0,3,7,12]),arpBar([52,57,59,52],[0,4,7,12])),
        pad:padBars([[52,55,59],[48,52,55],[55,59,62],[47,51,54],[48,52,55],[50,54,57],[52,55,59],[47,54,59]]),
        drums:'CHHKS.HKK.HKS.HOKHHKS.HKK.HKS.TTCHHKS.HKKHHKS.HOKHHKSKHHKKSSTTSS' },
      4: { bpm:148, lt:'square', ht:'triangle', bt:'triangle',
        lead:[72,0,75,0,79,0,77,75,74,0,75,77,79,0,72,0,80,0,79,77,75,0,74,72,74,75,77,79,82,0,79,0,84,0,82,80,79,0,75,77,79,0,77,75,74,0,72,0,75,77,79,0,80,79,77,75,74,0,72,74,75,0,79,0,80,0,80,82,84,0,80,0,82,0,82,84,86,0,82,0,79,0,77,75,74,0,75,77,79,80,82,0,83,0,79,0,84,0,87,0,91,0,89,87,86,0,87,89,91,0,84,0,80,0,79,77,75,0,77,79,82,0,83,0,84,0,79,0],
        harmony:[67,0,72,0,75,0,74,72,70,0,72,74,75,0,67,0,75,0,74,72,70,0,68,67,70,72,74,75,79,0,74,0,79,0,79,75,75,0,72,74,75,0,74,72,71,0,67,0,72,74,75,0,75,74,72,70,68,0,67,68,70,0,74,0,75,0,75,79,80,0,75,0,77,0,77,79,82,0,77,0,75,0,74,72,70,0,72,74,75,77,79,0,79,0,74,0,79,0,84,0,87,0,86,84,82,0,84,86,87,0,79,0,75,0,75,74,72,0,74,75,77,0,79,0,79,0,75,0],
        bass:[36,48,36,48,36,48,36,48,44,56,44,56,46,58,46,58,44,56,44,56,41,53,41,53,43,55,43,55,43,46,48,55,36,48,36,48,39,51,39,51,41,53,41,53,43,55,43,55,44,56,44,56,46,58,46,58,43,55,43,55,36,43,48,36,44,56,44,56,44,56,44,56,46,58,46,58,46,58,46,58,36,48,36,48,41,53,41,53,43,55,43,55,43,47,50,55,36,48,36,48,36,48,36,48,44,56,44,56,46,58,46,58,44,56,41,53,43,55,43,55,46,58,43,55,36,48,36,0],
        arp:[].concat(arpBar([60,60,56,58],[0,3,7,12]),arpBar([56,53,55,55],[0,4,7,12]),arpBar([60,63,53,55],[0,3,7,12]),arpBar([56,58,55,60],[0,4,7,12]),arpBar([56,56,58,58],[0,4,7,12]),arpBar([60,53,55,55],[0,3,7,12]),arpBar([60,60,56,58],[0,3,7,12]),arpBar([56,53,55,60],[0,4,7,12])),
        pad:padBars([[60,63,67],[56,60,63],[58,62,65],[55,59,62],[56,60,63],[58,62,65],[60,63,67],[55,62,67]]),
        drums:'C.H.S.H.KHK.S.HOK.H.S.H.KHK.S.TTC.H.S.HOKHK.S.HOK.HKS.H.KHK.SSTT' },
      5: { bpm:156, lt:'square', ht:'square', bt:'triangle',
        lead:[66,69,73,0,72,73,76,0,74,73,71,69,68,69,73,0,66,73,78,0,77,78,81,0,79,78,76,74,73,71,69,0,78,76,74,73,71,73,74,0,76,74,73,71,69,71,73,0,66,68,69,71,73,74,76,78,81,0,78,0,73,0,69,0,74,0,78,81,0,78,76,74,73,0,76,80,0,78,76,73,71,0,74,78,0,76,74,71,73,74,76,78,80,0,73,0,78,81,85,0,84,85,88,0,86,85,83,81,80,81,85,0,78,81,85,88,0,86,85,83,81,80,78,76,78,0,85,0],
        harmony:[61,66,69,0,68,69,73,0,71,69,68,66,64,66,69,0,61,69,73,0,73,74,78,0,76,74,73,71,69,68,66,0,73,73,71,69,68,69,71,0,73,71,69,68,66,68,69,0,61,64,66,68,69,71,73,74,78,0,73,0,69,0,66,0,69,0,74,78,0,74,73,71,68,0,73,76,0,74,73,68,66,0,71,74,0,73,71,66,68,71,73,74,76,0,68,0,73,78,81,0,80,81,85,0,83,81,80,78,76,78,81,0,73,78,81,85,0,83,81,80,78,76,73,73,73,0,81,0],
        bass:[42,0,54,42,42,0,54,42,38,0,50,38,40,0,52,40,42,0,54,42,45,0,57,45,47,0,59,47,49,0,61,49,38,50,38,50,40,52,40,52,45,57,45,57,49,61,49,61,42,54,42,54,47,59,47,59,49,61,49,61,42,49,54,42,38,50,38,50,38,50,38,50,49,61,49,61,49,61,49,61,47,59,47,59,47,59,47,59,49,61,49,61,49,53,56,61,42,54,42,54,42,54,42,54,38,50,38,50,40,52,40,52,42,54,42,54,47,59,47,59,49,56,61,49,42,0,54,0],
        arp:[].concat(arpBar([54,54,50,52],[0,3,7,12]),arpBar([54,57,59,61],[0,4,7,12]),arpBar([50,52,57,61],[0,4,7,12]),arpBar([54,59,61,54],[0,3,7,12]),arpBar([50,50,61,61],[0,4,7,12]),arpBar([59,59,61,61],[0,3,7,12]),arpBar([54,54,50,52],[0,3,7,12]),arpBar([54,59,61,54],[0,4,7,12])),
        pad:padBars([[54,57,61],[50,54,57],[50,54,57],[49,53,56],[50,54,57],[59,62,66],[54,57,61],[49,56,61]]),
        drums:'CHSHKHSHKHSHKHSOKHSHKHSHKHSHKHTTCHS.KHSHKHSHKHSOKHSHKHSHKKSHKSSS' },
      6: { bpm:140, lt:'sawtooth', ht:'square', bt:'triangle',
        lead:[67,0,70,74,79,0,77,75,74,0,70,72,74,0,67,0,75,0,77,79,82,0,81,79,77,75,74,72,74,0,79,0,79,0,77,75,74,0,75,74,72,0,70,69,70,0,74,0,75,74,72,70,69,0,67,66,67,70,74,77,79,0,0,0,75,0,79,82,0,81,79,77,75,0,77,79,81,0,77,0,79,0,82,86,0,84,82,81,79,77,75,74,78,0,74,0,79,0,82,86,91,0,89,87,86,0,82,84,86,0,79,0,87,0,89,91,94,0,93,91,89,87,86,84,86,0,91,0],
        harmony:[62,0,67,70,74,0,72,70,70,0,67,69,70,0,62,0,70,0,72,74,77,0,75,74,72,70,69,67,70,0,74,0,74,0,72,70,70,0,70,69,67,0,65,63,67,0,70,0,70,69,67,65,66,0,62,62,62,67,70,72,74,0,0,0,70,0,75,79,0,77,75,74,72,0,74,75,77,0,74,0,74,0,79,82,0,81,79,77,75,74,72,70,74,0,69,0,74,0,79,82,86,0,84,82,82,0,79,81,82,0,74,0,82,0,84,86,89,0,87,86,84,82,81,79,82,0,86,0],
        bass:[43,43,55,0,43,43,55,0,39,39,51,0,41,41,53,0,39,39,51,0,41,41,53,0,38,38,50,0,43,46,50,0,43,43,55,43,41,41,53,41,39,39,51,39,38,38,50,38,39,39,51,39,38,38,50,38,43,46,50,55,43,0,55,0,39,39,51,39,41,41,53,41,41,41,53,41,41,53,41,53,43,43,55,43,46,46,58,46,39,39,51,39,38,45,50,38,43,43,55,43,43,43,55,43,39,39,51,39,41,41,53,41,39,39,51,39,41,41,53,41,38,45,50,38,43,0,55,0],
        arp:[].concat(arpBar([55,55,51,53],[0,3,7,12]),arpBar([51,53,50,55],[0,4,7,12]),arpBar([55,53,51,50],[0,3,7,12]),arpBar([51,50,55,55],[0,4,7,12]),arpBar([51,53,53,53],[0,4,7,12]),arpBar([55,58,51,50],[0,3,7,12]),arpBar([55,55,51,53],[0,3,7,12]),arpBar([51,53,50,55],[0,4,7,12])),
        pad:padBars([[55,58,62],[51,55,58],[53,57,60],[50,54,57],[51,55,58],[53,57,60],[55,58,62],[50,57,62]]),
        drums:'C.H.S.KHK.H.S.HOK.H.S.KHK.H.S.TTC.H.S.KHK.HKS.HOK.H.S.KHKKHKTTSS' },
      7: { bpm:152, lt:'square', ht:'triangle', bt:'triangle',
        lead:[71,0,74,78,0,76,74,73,71,0,67,69,71,0,74,0,79,0,78,76,74,0,73,71,73,74,76,78,83,0,78,0,83,0,81,79,78,0,76,74,73,74,76,78,79,0,78,0,74,76,78,79,81,0,78,76,74,0,73,71,73,0,78,0,79,0,79,81,83,0,79,0,81,0,81,83,85,0,81,0,78,0,76,74,73,0,74,76,78,81,83,0,85,0,81,0,83,0,86,90,0,88,86,85,83,0,79,81,83,0,86,0,91,0,90,88,86,0,85,83,81,83,85,88,90,0,83,0],
        harmony:[66,0,71,74,0,73,71,69,66,0,62,64,66,0,71,0,74,0,74,73,71,0,69,66,69,71,73,74,78,0,74,0,78,0,78,74,74,0,73,71,69,71,73,74,74,0,74,0,71,73,74,76,78,0,74,73,71,0,69,66,69,0,73,0,74,0,74,78,79,0,74,0,76,0,76,78,81,0,76,0,74,0,73,71,69,0,71,73,74,76,78,0,81,0,76,0,78,0,83,86,0,85,83,81,78,0,74,76,78,0,83,0,86,0,86,85,83,0,81,78,78,79,81,85,85,0,78,0],
        bass:[47,59,47,59,43,55,43,55,45,57,45,57,47,59,47,59,43,55,43,55,42,54,42,54,45,57,47,59,42,49,54,42,47,59,47,59,45,57,45,57,43,55,43,55,42,54,42,54,43,55,43,55,45,57,45,57,47,59,42,54,47,54,59,47,43,55,43,55,43,55,43,55,45,57,45,57,45,57,45,57,42,54,42,54,42,54,42,54,47,59,45,57,42,49,54,42,47,59,47,59,43,55,43,55,45,57,45,57,47,59,47,59,43,55,42,54,45,57,45,57,42,49,54,42,47,0,59,0],
        arp:[].concat(arpBar([59,55,57,59],[0,3,7,12]),arpBar([55,54,57,54],[0,4,7,12]),arpBar([59,57,55,54],[0,3,7,12]),arpBar([55,57,59,59],[0,4,7,12]),arpBar([55,55,57,57],[0,4,7,12]),arpBar([54,54,59,54],[0,3,7,12]),arpBar([59,55,57,59],[0,3,7,12]),arpBar([55,54,57,59],[0,4,7,12])),
        pad:padBars([[59,62,66],[55,59,62],[57,61,64],[54,58,61],[55,59,62],[57,61,64],[59,62,66],[54,61,66]]),
        drums:'C.HKS.H.KHHKS.HOK.HKS.H.KHHKS.TTC.HKS.HOKHHKS.HOK.HKS.H.KKHKTTSS' },
      8: { bpm:154, lt:'square', ht:'square', bt:'triangle',
        lead:[73,76,80,0,78,76,75,73,71,73,76,0,80,0,76,0,81,0,80,78,76,0,75,73,75,76,78,80,85,0,80,0,85,0,83,81,80,0,78,76,75,76,78,80,81,0,78,0,76,75,73,71,73,75,76,78,80,0,78,0,75,0,73,0,81,0,85,88,0,85,83,81,83,0,85,87,88,0,83,0,85,0,83,81,80,0,78,76,75,78,80,83,87,0,83,0,85,88,92,0,90,88,87,85,83,85,88,0,92,0,88,0,93,0,92,90,88,0,87,85,87,88,90,92,97,0,92,0],
        harmony:[68,73,76,0,75,73,71,68,66,68,73,0,76,0,73,0,76,0,76,75,73,0,71,68,71,73,75,76,80,0,76,0,80,0,80,76,76,0,75,73,71,73,75,76,76,0,75,0,73,71,68,66,68,71,73,75,76,0,75,0,71,0,68,0,76,0,81,85,0,81,80,76,78,0,80,83,83,0,78,0,80,0,80,76,76,0,75,73,71,75,76,78,83,0,78,0,80,85,88,0,87,85,83,80,78,80,85,0,88,0,85,0,88,0,88,87,85,0,83,80,83,85,87,88,92,0,88,0],
        bass:[37,49,37,49,40,52,40,52,47,59,47,59,44,56,44,56,45,57,45,57,40,52,40,52,44,56,44,56,37,44,49,37,49,61,49,61,47,59,47,59,45,57,45,57,44,56,44,56,40,52,40,52,45,57,45,57,44,56,44,56,37,49,37,0,45,57,45,57,45,57,45,57,47,59,47,59,47,59,47,59,37,49,37,49,40,52,40,52,44,56,44,56,44,51,56,44,37,49,37,49,40,52,40,52,47,59,47,59,44,56,44,56,45,57,40,52,44,56,44,56,37,44,49,37,49,0,37,0],
        arp:[].concat(arpBar([61,64,59,56],[0,3,7,12]),arpBar([57,64,56,61],[0,4,7,12]),arpBar([61,59,57,56],[0,3,7,12]),arpBar([64,57,56,61],[0,4,7,12]),arpBar([57,57,59,59],[0,4,7,12]),arpBar([61,64,56,56],[0,3,7,12]),arpBar([61,64,59,56],[0,3,7,12]),arpBar([57,64,56,61],[0,4,7,12])),
        pad:padBars([[61,64,68],[59,63,66],[57,61,64],[56,60,63],[57,61,64],[59,63,66],[61,64,68],[56,63,68]]),
        drums:'C.H.S.KHK.HKS.HOK.H.S.KHK.HKS.TTC.H.S.KHK.HKS.HOK.H.S.KHKKHKSSHH' },
      9: { bpm:158, lt:'square', ht:'sawtooth', bt:'sawtooth',
        lead:[69,0,69,74,0,76,77,0,76,74,72,74,69,0,0,0,69,0,69,77,0,79,81,0,79,77,76,74,76,0,81,0,86,0,84,82,81,0,79,77,79,0,77,76,74,0,72,0,74,76,77,0,79,77,76,74,76,0,74,72,74,0,81,0,82,0,82,84,86,0,81,0,84,0,84,86,88,0,84,0,86,0,84,82,81,0,79,77,76,77,79,81,85,0,81,0,81,0,81,86,0,88,89,0,88,86,84,86,81,0,0,0,82,0,84,86,89,0,88,86,85,86,88,91,93,0,86,0],
        harmony:[62,0,62,69,0,72,74,0,72,69,67,69,62,0,0,0,65,0,65,72,0,74,76,0,74,72,70,69,72,0,76,0,81,0,79,77,76,0,74,72,74,0,72,70,69,0,67,0,69,72,74,0,74,72,70,69,72,0,69,67,69,0,76,0,77,0,77,79,81,0,77,0,79,0,79,81,84,0,79,0,81,0,79,77,76,0,74,72,72,74,76,77,81,0,76,0,74,0,74,81,0,84,86,0,84,81,79,81,74,0,0,0,77,0,79,82,86,0,84,82,81,82,85,86,88,0,81,0],
        bass:[38,38,50,38,41,41,53,41,43,43,55,43,45,45,57,45,46,46,58,46,48,48,60,48,45,45,57,45,38,45,50,38,46,46,58,46,45,45,57,45,43,43,55,43,41,41,53,41,46,46,58,46,48,48,60,48,45,45,57,45,38,45,50,38,46,46,58,46,46,58,46,58,48,48,60,48,48,60,48,60,50,50,62,50,46,46,58,46,45,45,57,45,45,49,52,57,38,38,50,38,41,41,53,41,43,43,55,43,45,45,57,45,46,46,58,46,48,48,60,48,45,52,57,45,38,45,50,38],
        arp:[].concat(arpBar([50,53,55,57],[0,3,7,12]),arpBar([58,60,57,50],[0,4,7,12]),arpBar([58,57,55,53],[0,3,7,12]),arpBar([58,60,57,50],[0,4,7,12]),arpBar([58,58,60,60],[0,4,7,12]),arpBar([62,58,57,57],[0,3,7,12]),arpBar([50,53,55,57],[0,3,7,12]),arpBar([58,60,57,50],[0,4,7,12])),
        pad:padBars([[50,53,57],[58,62,65],[55,58,62],[57,61,64],[58,62,65],[60,64,67],[50,53,57],[57,64,69]]),
        drums:'CHK.S.HKKHK.S.HOKHK.S.HKKHK.S.TTCHK.S.HOKHK.S.HOKHK.S.HKKKHKTTSS' },
      10: { bpm:164, lt:'square', ht:'sawtooth', bt:'sawtooth',
        lead:[62,62,74,0,69,0,68,67,65,62,65,67,60,60,74,0,59,59,74,0,69,0,68,67,65,67,69,74,76,77,79,0,81,0,79,77,76,74,73,74,76,0,79,77,76,74,72,0,74,0,77,79,81,0,82,81,79,77,76,74,73,76,81,0,77,0,79,81,86,0,84,81,79,0,81,82,84,0,79,0,77,0,79,81,84,0,82,81,79,77,76,74,76,0,81,0,74,74,86,0,81,0,80,79,77,74,77,79,72,72,86,0,71,71,86,0,81,0,80,79,77,79,81,85,86,0,86,0],
        harmony:[57,57,69,0,65,0,64,62,62,57,62,64,55,55,69,0,55,55,69,0,65,0,64,62,61,62,64,69,72,74,76,0,77,0,76,74,72,70,69,70,72,0,76,74,72,70,69,0,69,0,74,76,77,0,79,77,76,74,72,70,69,73,76,0,74,0,76,77,81,0,79,77,75,0,77,79,81,0,75,0,74,0,76,77,81,0,79,77,76,74,73,70,73,0,76,0,69,69,81,0,77,0,76,74,74,69,74,76,67,67,81,0,67,67,81,0,77,0,76,74,73,74,77,81,81,0,81,0],
        bass:[38,38,50,38,38,50,38,50,36,36,48,36,36,48,36,48,35,35,47,35,35,47,35,47,34,34,46,34,36,48,40,52,41,41,53,41,40,40,52,40,38,38,50,38,36,36,48,36,34,34,46,34,31,31,43,31,33,37,45,49,57,45,49,45,46,46,58,46,46,58,46,58,48,48,60,48,48,60,48,60,41,41,53,41,43,43,55,43,45,45,57,45,33,37,45,49,38,38,50,38,38,50,38,50,36,36,48,36,36,48,36,48,35,35,47,35,34,34,46,34,33,37,45,49,38,0,50,0],
        arp:[].concat(arpBar([62,62,60,60],[0,3,7,12]),arpBar([59,59,58,60],[0,3,7,12]),arpBar([53,52,50,48],[0,4,7,12]),arpBar([58,55,57,57],[0,3,7,12]),arpBar([58,58,60,60],[0,4,7,12]),arpBar([53,55,57,57],[0,3,7,12]),arpBar([62,62,60,60],[0,3,7,12]),arpBar([59,58,57,62],[0,4,7,12])),
        pad:padBars([[50,53,57],[48,52,55],[53,57,60],[45,49,52],[46,50,53],[48,52,55],[50,53,57],[45,52,57]]),
        drums:'CHHKSKHHKHHKSKHOKHHKSKHHKHHKSKTTCHHKSKHHKHHKSKHOKHHKSKHHKKHKTTSS' },
    };
    const schedNote = (ctx, f, when, dur, type, vol, fltFreq, detune) => {
      const bus = getBus(ctx), o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, when);
      if (detune) o.detune.setValueAtTime(detune, when);
      g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(vol, when + 0.008); g.gain.exponentialRampToValueAtTime(0.0007, when + dur);
      if (fltFreq) {
        const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.setValueAtTime(fltFreq, when);
        o.connect(flt); flt.connect(g);
      } else o.connect(g);
      g.connect(bus); o.start(when); o.stop(when + dur + 0.025);
    };
    const schedPad = (ctx, midis, when, dur) => {
      const bus = getBus(ctx), flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.setValueAtTime(1450, when);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(0.015, when + Math.min(0.14, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0006, when + dur);
      flt.connect(g); g.connect(bus);
      for (let i = 0; i < midis.length; i++) {
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(mtof(midis[i]), when); o.detune.setValueAtTime(i % 2 === 0 ? -5 : 5, when);
        o.connect(flt); o.start(when); o.stop(when + dur + 0.03);
      }
    };
    const schedDrum = (ctx, k, when) => {
      const bus = getBus(ctx);
      if (k === 'K') {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime(150, when); o.frequency.exponentialRampToValueAtTime(42, when + 0.085);
        g.gain.setValueAtTime(0.085, when); g.gain.exponentialRampToValueAtTime(0.001, when + 0.095);
        o.connect(g); g.connect(bus); o.start(when); o.stop(when + 0.11);
      } else if (k === 'T') {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle';
        o.frequency.setValueAtTime(210, when); o.frequency.exponentialRampToValueAtTime(88, when + 0.11);
        g.gain.setValueAtTime(0.055, when); g.gain.exponentialRampToValueAtTime(0.001, when + 0.12);
        o.connect(g); g.connect(bus); o.start(when); o.stop(when + 0.13);
      } else if (k === 'S' || k === 'H' || k === 'O' || k === 'C') {
        const s = ctx.createBufferSource(); s.buffer = getNB(ctx);
        const f = ctx.createBiquadFilter(); f.type = k === 'S' ? 'bandpass' : 'highpass';
        f.frequency.setValueAtTime(k === 'S' ? 1950 : k === 'C' ? 4200 : k === 'O' ? 5400 : 6800, when);
        const g = ctx.createGain();
        const dur = k === 'C' ? 0.34 : k === 'O' ? 0.16 : k === 'S' ? 0.085 : 0.032;
        const pk = k === 'C' ? 0.044 : k === 'O' ? 0.028 : k === 'S' ? 0.042 : 0.017;
        g.gain.setValueAtTime(pk, when); g.gain.exponentialRampToValueAtTime(0.0007, when + dur);
        s.connect(f); f.connect(g); g.connect(bus); s.start(when); s.stop(when + dur + 0.02);
      }
    };
    const pumpBgm = () => {
      if (!bgmStage) return;
      const ctx = getAC(); if (!ctx) return;
      const t = BGM_TRACKS[bgmStage] || BGM_TRACKS[1], stepSec = 60 / t.bpm / 4, total = t.lead.length;
      if (bgmNext < ctx.currentTime - 0.16) bgmNext = ctx.currentTime + 0.02;
      while (bgmNext < ctx.currentTime + 0.13) {
        if (!bgmMuted) {
          const i = bgmStep % total;
          if (t.lead[i] > 0) schedNote(ctx, mtof(t.lead[i]), bgmNext, stepSec * 0.9, t.lt, 0.034, 4800, 0);
          if (t.harmony[i] > 0) schedNote(ctx, mtof(t.harmony[i]), bgmNext, stepSec * 0.85, t.ht, 0.02, 2900, 4);
          if (t.bass[i] > 0) schedNote(ctx, mtof(t.bass[i]), bgmNext, stepSec * 0.88, t.bt, 0.044, 1100, 0);
          if (t.arp[i] > 0) schedNote(ctx, mtof(t.arp[i]), bgmNext, stepSec * 0.66, 'triangle', 0.016, 3600, 0);
          const pd = t.pad[i]; if (pd && pd.length > 0) schedPad(ctx, pd, bgmNext, stepSec * 15.2);
          const dr = t.drums[bgmStep % t.drums.length];
          if (dr !== '.') schedDrum(ctx, dr, bgmNext);
        }
        bgmNext += stepSec; bgmStep = (bgmStep + 1) % total;
      }
    };
    const startBgm = (id) => {
      const ctx = getAC();
      if (bgmStage === id && bgmTimer !== null) return;
      bgmStage = id; bgmStep = 0; bgmNext = (ctx ? ctx.currentTime : 0) + 0.03;
      if (bgmTimer !== null) clearInterval(bgmTimer);
      pumpBgm(); bgmTimer = setInterval(pumpBgm, 42);
    };
    const stopBgm = () => {
      bgmStage = null;
      if (bgmTimer !== null) { clearInterval(bgmTimer); bgmTimer = null; }
    };

    const norm = (s) => (s || '').trim().toUpperCase();
    const sha256 = (s) => CryptoJS.SHA256(norm(s)).toString(CryptoJS.enc.Hex);
    const verifyAns = (ans, h) => !!norm(ans) && !!h && sha256(ans) === h.trim().toLowerCase();
    const decryptChain = (cipher, prior) => {
      try {
        const key = prior.length ? prior.map(norm).join('') : STAGE1_REWARD_KEY;
        const b = CryptoJS.AES.decrypt(cipher, key);
        return b.toString(CryptoJS.enc.Utf8) || '';
      } catch { return ''; }
    };
    const decryptVictory = (cipher, all10) => {
      try {
        const key = all10.map(norm).join('');
        const b = CryptoJS.AES.decrypt(cipher, key);
        const txt = b.toString(CryptoJS.enc.Utf8);
        return txt ? JSON.parse(txt) : null;
      } catch { return null; }
    };
    const checksumSave = (u, ans, at) => {
      const ord = Array.from({ length: TOTAL }, (_, i) => i + 1).map((n) => n + ':' + norm(ans[n] || '')).join('|');
      return CryptoJS.SHA256(SAVE_SALT + '|' + u + '|' + ord + '|' + at).toString(CryptoJS.enc.Hex);
    };

    let state = { unlockedStage: 1, answers: {}, assistsUsed: {} };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && typeof saved.unlockedStage === 'number') {
        state = { unlockedStage: Math.min(VICTORY, Math.max(1, saved.unlockedStage)), answers: saved.answers || {}, assistsUsed: saved.assistsUsed || {} };
      }
    } catch {}
    let currentView = state.unlockedStage;
    let cleanupCurrent = null;

    const persist = () => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
    };

    const computeRank = (assists) => {
      let tot = 0, cnt = 0;
      for (let i = 1; i <= TOTAL; i++) {
        const v = (assists && assists[i]) || 0;
        if (v > 0) { tot += v; cnt += 1; }
      }
      if (tot === 0) return { grade: 'S+', label: 'PURE SKILL', tot, cnt, color: '#FACC15', bg: 'rgba(250,204,21,.15)', bd: 'rgba(250,204,21,.6)' };
      if (tot <= 5) return { grade: 'A', label: 'VETERAN CLEAR', tot, cnt, color: '#34D399', bg: 'rgba(52,211,153,.15)', bd: 'rgba(52,211,153,.6)' };
      if (tot <= 15) return { grade: 'B', label: 'TACTICAL CLEAR', tot, cnt, color: '#38BDF8', bg: 'rgba(56,189,248,.15)', bd: 'rgba(56,189,248,.6)' };
      return { grade: 'C', label: 'SURVIVOR CLEAR', tot, cnt, color: '#E4E4E7', bg: 'rgba(63,63,70,.35)', bd: 'rgba(113,113,122,.6)' };
    };

    const STAGES = [
      { id: 1, label: '1. Iron Bastion', desc: 'ฟันหน้าตรงๆ เข้า 0 DMG! ต้อง Parry ท่าส้ม (+50% Stagger) หรือ Dash หลบท่าแดงเพื่อเปิด Overheat 1.6s แล้วจึงฟันเข้า (120 HP)', tutTip: 'ฝึก Guard/Parry ท่าส้ม กระโดด/Dash หลบท่าแดง และฟันช่วง Overheat', drills: ['ปัดป้องท่าส้ม (Guard/Parry)', 'Dash/กระโดดหลบวงแดง', 'ฟันบอสช่วง Overheat / Stagger'], hints: ['บอสปกติจะตั้งเกราะหน้า 0 DMG: ต้อง Parry ท่าส้มหรือ Dash หลบท่าแดงเพื่อเปิด Overheat 1.6s','วงแดงห้ามกดกัน ให้ Dash หรือกระโดดข้าม','ตอนบอสตั้งการ์ดด้านหน้าให้รอจังหวะ Parry หรือ Dash อ้อม','เกจ Stagger เต็มบอสจะล้ม Overheat ยาว ฟันเข้าแรงมาก','ขั้นสูงสุดช่วยให้โจมตีทะลุเกราะได้ 30% ตลอดเวลา'] },
      { id: 2, label: '2. Skyway', desc: 'เสาส้ม 4 จุดสลับเปิด-ปิดโล่ทีละ 2 จุด (เสาที่ปิดโล่ยิงเข้า 0 DMG) กด Roll รับบัฟ Overcharge 2x ยิงพังครบ 4 เสาเพื่อเปิดแกน (14 HP)', tutTip: 'ฝึกยิงเสาที่เปิดโล่ (ส้ม) กด Roll รับ Overcharge 2x และทำลายแกน', drills: ['ยิงโจมตีเป้าหมาย (J)', 'กด Roll หลบ + บัฟ 2x', 'ทำลายเสาและแกน Skyway'], hints: ['เสาส้ม 4 จุดจะสลับเปิด-ปิดโล่ทีละ 2 จุด: ยิงเฉพาะเสาที่เปิด (สีส้ม) เสาปิดโล่ (ฟ้า) เข้า 0 DMG','กด Roll (Shift) เพื่อหลบและรับบัฟกระสุน Overcharge 2x นาน 3 วิ','เปิด Auto-Fire หรือกดปุ่มยิงรัวระหว่างขยับยานหลบ','ทำลายเสาส้มครบ 4 จุดแล้วจึงยิงแกนกลางสีเขียว (14 HP)','ขั้นสูงสุดช่วยให้ยิงทะลุโล่และรีเลือดอัตโนมัติ'] },
      { id: 3, label: '3. Twin Surge', desc: 'เกราะหมุน 3 สี: ARMOR ส้ม (Breaker ทุบ) / BARRIER ฟ้า (Surge Nova เจาะ) / REFLECT ม่วง (ห้ามตี—สวนทันที!) (190 HP)', tutTip: 'ฝึกสลับโหมด (Q) ทุบเกราะส้ม ปล่อย Nova (U) เจาะฟ้า และหยุดมือตอนสีม่วง', drills: ['สลับโหมด Breaker/Fast (Q)', 'ทำลายเกราะที่ตรงโหมด', 'ปล่อย Surge Nova เจาะม่านฟ้า (U)'], hints: ['เกราะส้ม (ARMOR) ใช้ Fast Blade เข้า 0 DMG ต้องสลับเป็น Breaker (Q) ทุบเท่านั้น','ม่านฟ้า (BARRIER) ตีปกติเข้า 0 DMG ต้องใช้ Surge Nova (U) เจาะ (ใช้ Fast Blade เก็บเกจ)','ตอนบอสขึ้นเกราะม่วง (REFLECT 2.5 วิ) ห้ามตี! ตีใส่เข้า 0 DMG และโดนยิงสวนทันที','กด Q สลับโหมดให้เข้ากับสีเกราะบอสตลอดเวลา','ขั้นสูงสุดช่วยให้ตีทะลุเกราะและฟื้นเลือดอัตโนมัติ'] },
      { id: 4, label: '4. Obsidian Stalker', desc: 'ด้านหน้าอมตะ 0 DMG และหันตามไว! ล่อให้ง้างท่ายิง (ล็อกมุม 1.8s) แล้ว Dash อ้อมหลังแทงแกนเขียว 50 DMG x3! (150 HP)', tutTip: 'ฝึกล่อบอสง้างยิงจนล็อกมุม แล้ว Dash อ้อมหลังแทงแกนเขียว', drills: ['Dash อ้อมหลังบอส', 'โจมตีเข้าด้านหลังบอส', 'หลบคลื่นวงแดงบนพื้น'], hints: ['ด้านหน้าบอสอมตะ 0 DMG และหันตามผู้เล่นไว: รอช่วงบอสง้างท่ายิง 1.8 วิ ตัวบอสจะล็อกมุมหันไม่ได้!','ใช้ Dash พุ่งอ้อมหลังทันทีตอนเห็นแสงเตือนง้างยิง แทงแกนเขียวทีละ 50 DMG (3 ทีแตก)','คลื่นแดงบนพื้นให้ Dash หนีทันทีเมื่อเห็นวงเตือน','ลากนิ้วบนจอหมุนกล้องหรือเปิด Auto-Cam ช่วยเล็ง','ขั้นสูงสุดช่วยเพิ่มโอกาสเจาะด้านหน้าและฟื้นเลือด'] },
      { id: 5, label: '5. Prism Tempest', desc: 'ปกติอมตะ 0 DMG! กด Evade เฉียดกระสุนฟ้าเปิด Slow-Time ยิงกระจกเงา 3 บานให้แตกก่อนเปิดจุดอ่อน (กระสุนแดงทำ Slow-Time ไม่ได้!) (180 HP)', tutTip: 'ฝึกกด Evade เฉียดกระสุนฟ้าเปิด Slow-Time แล้วทำลายกระจก 3 บาน', drills: ['Evade เฉียดกระสุนฟ้าเปิด Slow-Time', 'ยิงทำลายกระจก/บอสช่วง Slow-Time', 'หลบกระสุนแดงต่อเนื่อง'], hints: ['บอสปกติอมตะ 0 DMG: ต้อง Evade เฉียดกระสุนสีฟ้าเพื่อเปิด Slow-Time แล้วรีบยิงทำลายกระจก 3 บานรอบตัวบอส','กระสุนสีแดงโจมตีแรง (25 DMG) และไม่สามารถกดเฉียดเปิด Slow-Time ได้ ต้องหลบพ้นเท่านั้น','เมื่อกระจกแตกครบ 3 บาน บอสจะเปิดจุดอ่อน 5 วินาที ให้ระดมยิงรัวๆ!','มองหาช่องว่างระหว่างคลื่นกระสุนฟ้าเพื่อเฉียดเปิด Slow-Time ต่อเนื่อง','ขั้นสูงสุดช่วยให้ยิงแรงทะลุเกราะและรีเลือดอัตโนมัติ'] },
      { id: 6, label: '6. Spire Sentinel', desc: 'ยิงจากพื้นเข้า 0 DMG! กระโดดขึ้นแท่นสูงแล้วยิงคริสตัล 4 ชิ้นเรียงลำดับ #1 → #4 ให้เป๊ะ (ยิงผิดรีเซ็ตใหม่!) (แกน 14 HP)', tutTip: 'ฝึกกระโดดขึ้นแท่นสูงและยิงคริสตัลเรียงลำดับ #1 ถึง #4', drills: ['กระโดดขึ้นแท่นสูง (Space)', 'ยิงคริสตัลตามลำดับ (J)', 'ใช้ Dash หลบกระสุน'], hints: ['ยิงจากพื้นล่างจะเข้า 0 DMG! ต้องกระโดดขึ้นแท่นสูงทั้ง 4 มุมก่อนยิงจึงจะเข้าดาเมจ','ต้องยิงทำลายคริสตัลเรียงตามหมายเลข #1 → #2 → #3 → #4 เท่านั้น ยิงผิดลำดับจะรีเซ็ตใหม่ทันที!','ลากนิ้วหมุนกล้องหรือดูป้ายเลข #1-#4 ที่ลอยอยู่บนคริสตัล','เมื่อคริสตัลครบ 4 ชิ้น แกนกลางสีเขียว (14 HP) จะเปิดออกให้ยิงปิดด่าน','ขั้นสูงสุดช่วยยิงจากพื้นได้และฟื้นเลือด'] },
      { id: 7, label: '7. Crossfire Duo', desc: 'เกราะหนักตีเข้าเบามาก! ล่อบอสเข้าวงกับดัก EMP กลางฉากแล้วกดสวิตช์ E (หรือตีสวิตช์ซ้าย) ช็อต Stun 4.5s รับดาเมจ 4 เท่า! (240 HP)', tutTip: 'ฝึกล่อบอสเข้าวง EMP กด E ช็อต Stun และสลับ 2 ตัวละคร (Q)', drills: ['กด Switch สลับตำแหน่ง (Q)', 'ทำลายลูกแก้วฮีลสีเขียว', 'โจมตีบอส / ใช้กับดัก EMP'], hints: ['บอสเกราะหนักตีปกติเข้า 2-4 DMG: ล่อบอสเข้าไปในวง EMP กลางฉากแล้วกดสวิตช์ E (หรือปุ่ม สับ EMP) เพื่อช็อต Stun 4.5 วิ รับดาเมจ 4 เท่า!','เห็นกรงแดงล็อกรอบตัวให้กด Switch (Q) สลับตำแหน่งหนีทันที','ลูกแก้วฮีลสีเขียวจะฟื้นเลือดบอส รีบตีหรือยิงทำลายก่อน','จัดตำแหน่ง 2 ตัว (Vanguard/Marksman) ให้ตรงกับจุดอ่อนสลับฝั่ง','ขั้นสูงสุดช่วยให้ตีทะลุเกราะหนักและฟื้นเลือดอัตโนมัติ'] },
      { id: 8, label: '8. Tempest Wire', desc: 'โหนสลิงเหนือเหว หลบใบเลื่อยและพลาสม่า แล้วกด Air Strike ทำลายแกนทอง 6 จุดเรียงตามลำดับ #1 → #6 เท่านั้น!', tutTip: 'ฝึกโหนสลิงกลางอากาศและ Air Strike แกนทองเรียง #1 → #6', drills: ['สลับ/ปล่อยสลิง (Space)', 'Air Strike แกนตามลำดับ (J)', 'เอาตัวรอดกลางอากาศ'], hints: ['ต้องกด Air Strike ทำลายแกนทองเรียงลำดับ #1 → #6 เท่านั้น แกนที่ยังไม่ถึงคิวจะล็อก (0 DMG)','กด Space ยิงสลิงดึงตัวขึ้นจุดยึดใกล้ที่สุดบนเพดาน','มองหาแกนที่ส่องแสงสีทองสว่าง (คือหมายเลขถัดไป)','ระวังใบเลื่อย 4 ใบและแสงพลาสม่ากลางเหว (มีสัญญาณแดงเตือนก่อน)','ขั้นสูงสุดช่วยให้ไม่เสียชีวิตตอนตกเหว'] },
      { id: 9, label: '9. Crucible', desc: 'ฝ่า 3 Wave รอบเสาหิน 4 ต้น! สอยโดรน Medic สีเขียวก่อนไม่งั้นตัวอื่นอมตะ 0 DMG และล่อ Charger แดงพุ่งชนเสาให้ Stun 3 เท่า!', tutTip: 'ฝึกล่อ Charger พุ่งชนเสาหิน และรีบสอยโดรน Medic ก่อนตัวอื่น', drills: ['Dash หลบ / ใช้เสากำบัง', 'กำจัดโดรน Medic / ศัตรู', 'ล่อ Charger พุ่งชนเสาหิน'], hints: ['Wave 2 และ 3 ตราบใดที่โดรน Medic สีเขียวยังอยู่ ศัตรูตัวอื่นจะได้โล่อมตะ 0 DMG! ต้องสอย Medic ก่อนทันที','Wave 3 บอส Charger สีแดงด้านหน้าอมตะ 0 DMG: ล่อให้มันพุ่งชนเสาหินทั้ง 4 ต้นจะติด Stun 3 วิ รับดาเมจ 3 เท่า!','หลบหลังเสาหิน 4 ต้นเพื่อบังกระสุนจากป้อมปืน','Wave 1 และ 2 เมื่อผ่านจะช่วยฟื้นเลือดให้อัตโนมัติ +30 HP','ขั้นสูงสุดช่วยเจาะโล่และฟื้นเลือดตลอดเวลา'] },
      { id: 10, label: '10. Sovereign Apex', desc: 'ดวลบอส 3 เฟส (360 HP): เฟส 2+ โล่อมตะ 0 DMG ต้องใช้ Burst (U) พังโล่ และท้ายเกมต้องกด FINAL CLASH (J) ให้ตรงจังหวะปิดฉาก!', tutTip: 'ฝึก Guard ปัดส้ม Dash หลบแดง ปล่อย Burst (U) พังโล่ และจังหวะ Limit Break', drills: ['กด Guard กันการโจมตี (K)', 'กระโดดหรือ Dash หลบคลื่น', 'ปล่อยท่า Burst (U) พังโล่'], hints: ['เฟส 2+ บอสจะกางโล่อมตะ 0 DMG ตีปกติไม่เข้า ต้องเก็บเกจ 100 แล้วกด Burst (U) พังโล่เท่านั้น','ท่าสีส้มกด Guard/Parry ได้ แต่ท่าพุ่ง/Meteor สีแดงต้อง Dash ออกนอกวงทันที','กด Space กระโดดข้ามคลื่นพื้นและเลเซอร์กวาด','ช่วงเลือดบอสเหลือสุดท้าย (1 HP) จะเกิด Final Clash! กดปุ่ม LIMIT BREAK (J) ให้ตรงแถบสีทองเพื่อปิดฉาก','ขั้นสูงสุดช่วยให้ตีทะลุโล่ เกจ Burst ขึ้นไว และฟื้นเลือดอัตโนมัติ'] },
    ];

    function hapticTap() {
      try { if (navigator.vibrate) navigator.vibrate(12); } catch {}
    }

    function mountJoystick(parent, mode, label, onChange, onFlickUp) {
      const wrap = document.createElement('div');
      wrap.className = 'joy-wrap';
      const pad = document.createElement('div');
      pad.className = 'joy-pad';
      const ring = document.createElement('div');
      ring.className = 'joy-ring';
      const knob = document.createElement('div');
      knob.className = 'joy-knob';
      pad.appendChild(ring);
      pad.appendChild(knob);
      const lbl = document.createElement('span');
      lbl.className = 'mono';
      lbl.style.cssText = 'font-size:10px;color:#A1A1AA;';
      lbl.textContent = label;
      wrap.appendChild(pad);
      wrap.appendChild(lbl);
      parent.appendChild(wrap);

      let pid = null;
      let flicked = false;
      const maxR = 40;
      const update = (cx, cy) => {
        const r = pad.getBoundingClientRect();
        let dx = cx - (r.left + r.width / 2);
        let dy = cy - (r.top + r.height / 2);
        if (mode === 'horizontal' && onFlickUp && dy < -28 && !flicked) { flicked = true; hapticTap(); onFlickUp(); }
        if (mode === 'horizontal') dy = Math.max(-14, Math.min(14, dy * 0.35));
        const d = Math.hypot(dx, dy);
        if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
        knob.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0)';
        pad.classList.add('active');
        onChange({
          x: Math.abs(dx) < 5 ? 0 : dx / maxR,
          y: mode === 'horizontal' ? 0 : Math.abs(dy) < 5 ? 0 : dy / maxR
        });
      };
      const reset = () => {
        pid = null; flicked = false;
        knob.style.transform = 'translate3d(0,0,0)';
        pad.classList.remove('active');
        onChange({ x: 0, y: 0 });
      };
      pad.oncontextmenu = (e) => e.preventDefault();
      pad.onpointerdown = (e) => {
        e.preventDefault(); pid = e.pointerId; flicked = false; hapticTap();
        try { pad.setPointerCapture(e.pointerId); } catch {}
        update(e.clientX, e.clientY);
      };
      pad.onpointermove = (e) => { if (pid === e.pointerId) update(e.clientX, e.clientY); };
      pad.onpointerup = (e) => { if (pid === e.pointerId) reset(); };
      pad.onpointercancel = (e) => { if (pid === e.pointerId) reset(); };
      pad.onlostpointercapture = () => { if (pid !== null) reset(); };
    }

    function addTouchBtn(parent, label, cls, onPress, onHold) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ' + cls;
      b.textContent = label;
      let pid = null;
      b.oncontextmenu = (e) => e.preventDefault();
      b.onpointerdown = (e) => {
        if (b.disabled) return;
        e.preventDefault();
        pid = e.pointerId;
        b.classList.add('pressed');
        hapticTap();
        try { b.setPointerCapture(e.pointerId); } catch {}
        if (onPress) onPress();
        if (onHold) onHold(true);
      };
      const rel = (e) => {
        if (pid === e.pointerId) { pid = null; b.classList.remove('pressed'); if (onHold) onHold(false); }
      };
      b.onpointerup = rel;
      b.onpointercancel = rel;
      b.onlostpointercapture = () => { if (pid !== null) { pid = null; b.classList.remove('pressed'); if (onHold) onHold(false); } };
      parent.appendChild(b);
      return b;
    }

    function buildActionCluster(parent, spec) {
      const wrap = document.createElement('div');
      wrap.className = 'action-cluster';
      if (spec.topSlot) wrap.appendChild(spec.topSlot);
      const main = document.createElement('div');
      main.className = 'cluster-main';
      if (spec.midLeft || spec.bottomLeft || spec.extra) {
        const left = document.createElement('div');
        left.className = 'cluster-left';
        if (spec.extra || spec.midLeft) {
          const row = document.createElement('div');
          row.className = 'cluster-left-row';
          if (spec.extra) spec.extra(row);
          if (spec.midLeft) spec.midLeft(row);
          left.appendChild(row);
        }
        if (spec.bottomLeft) {
          const bot = document.createElement('div');
          bot.className = 'cluster-left-row';
          spec.bottomLeft(bot);
          left.appendChild(bot);
        }
        main.appendChild(left);
      }
      const right = document.createElement('div');
      right.className = 'cluster-right';
      if (spec.topRight) spec.topRight(right);
      spec.primary(right);
      main.appendChild(right);
      wrap.appendChild(main);
      parent.appendChild(wrap);
      return wrap;
    }

    function renderNav() {
      const nav = document.getElementById('nav-bar');
      nav.innerHTML = '';
      STAGES.forEach((st) => {
        const b = document.createElement('button');
        b.type = 'button';
        const unlocked = state.unlockedStage >= st.id;
        b.disabled = !unlocked;
        b.className = 'nav-tab mono' + (currentView === st.id ? ' active' : '');
        b.textContent = (state.unlockedStage > st.id ? '✓ ' : !unlocked ? '🔒 ' : '') + st.label;
        b.onclick = () => { if (unlocked) { currentView = st.id; renderView(); } };
        nav.appendChild(b);
      });
      const vb = document.createElement('button');
      vb.type = 'button';
      vb.disabled = state.unlockedStage < VICTORY;
      vb.className = 'nav-tab mono' + (currentView === VICTORY ? ' active' : '');
      vb.textContent = (state.unlockedStage < VICTORY ? '🔒 ' : '🎁 ') + 'ของขวัญ';
      vb.onclick = () => { if (state.unlockedStage >= VICTORY) { currentView = VICTORY; renderView(); } };
      nav.appendChild(vb);

      const solved = state.unlockedStage === VICTORY ? TOTAL : Math.max(0, state.unlockedStage - 1);
      document.getElementById('save-progress-text').textContent = 'ผ่านแล้ว ' + solved + '/' + TOTAL + ' ด่าน';
    }

    function setupAssistAndCode(host, meta, onTierChange, setWinApi) {
      let tier = 0;
      const assistGrid = host.querySelector('#assist-grid');
      const btnAssist = host.querySelector('#btn-assist');
      const assistStatus = host.querySelector('#assist-status');

      const refreshAssist = () => {
        assistStatus.textContent = tier === 0 ? 'ความยากปกติ (0/5)' : 'เปิดคำใบ้และตัวช่วยแล้ว ' + tier + '/5';
        btnAssist.disabled = tier >= 5;
        btnAssist.textContent = tier >= 5 ? 'เปิดคำใบ้ครบ 5 ขั้นแล้ว' : 'เปิดคำใบ้ / ลดความยาก (ขั้น ' + (tier + 1) + '/5)';
        assistGrid.innerHTML = '';
        for (let i = 0; i < tier; i++) {
          const d = document.createElement('div');
          d.className = 'assist-item';
          d.innerHTML = '<strong style="color:#4ADE80">ขั้น ' + (i + 1) + '</strong> · ' + meta.hints[i];
          assistGrid.appendChild(d);
        }
        if (tier > 0) {
          state.assistsUsed[meta.id] = Math.max(state.assistsUsed[meta.id] || 0, tier);
          persist();
        }
        onTierChange(tier);
      };
      btnAssist.onclick = () => { if (tier < 5) { tier += 1; refreshAssist(); } };
      refreshAssist();

      const prior = [];
      for (let i = 1; i < meta.id; i++) prior.push(state.answers[i] || '');
      const rewardCode = decryptChain((cfg.stageRewardCiphers || [])[meta.id - 1] || '', prior);
      const hash = (cfg.stageHashes || [])[meta.id - 1] || '';

      const codeBanner = host.querySelector('#code-banner');
      const codeVal = host.querySelector('#code-val');
      const input = host.querySelector('#code-input');
      const msg = host.querySelector('#code-msg');
      if (state.answers[meta.id]) input.value = state.answers[meta.id];

      host.querySelector('#btn-autofill').onclick = () => { input.value = rewardCode; msg.textContent = ''; };
      host.querySelector('#code-form').onsubmit = (e) => {
        e.preventDefault();
        const ans = norm(input.value);
        if (!ans) { msg.className = 'err'; msg.textContent = 'เล่นเกมให้ผ่านก่อนเพื่อรับรหัส'; return; }
        if (verifyAns(ans, hash)) {
          state.answers[meta.id] = ans;
          const nxt = Math.min(VICTORY, meta.id + 1);
          if (nxt > state.unlockedStage) state.unlockedStage = nxt;
          persist();
          currentView = nxt;
          renderView();
        } else {
          msg.className = 'err';
          msg.textContent = 'รหัสไม่ถูกต้อง ลองตรวจสอบอีกครั้ง';
        }
      };

      setWinApi(() => {
        if (rewardCode) {
          codeVal.textContent = rewardCode;
          codeBanner.classList.remove('hidden');
        }
      });
    }

    function renderView() {
      stopBgm();
      if (cleanupCurrent) { cleanupCurrent(); cleanupCurrent = null; }
      renderNav();
      const host = document.getElementById('stage-host');
      host.innerHTML = '';

      if (currentView === VICTORY) {
        const all10 = Array.from({ length: TOTAL }, (_, i) => state.answers[i + 1] || '');
        const pay = decryptVictory(cfg.encryptedVictory, all10);
        const r = computeRank(state.assistsUsed);
        const card = document.createElement('div');
        card.className = 'card';
        card.innerHTML = pay
          ? '<div style="display:inline-flex;align-items:center;gap:10px;padding:8px 14px;border-radius:10px;border:1px solid ' + r.bd + ';background:' + r.bg + ';margin-bottom:12px">' +
              '<span class="mono" style="font-size:20px;font-weight:800;color:' + r.color + '">RANK ' + r.grade + '</span>' +
              '<span class="mono" style="font-size:12px;font-weight:700;color:' + r.color + '">' + r.label + '</span>' +
              '<span class="mono" style="font-size:11px;color:#A1A1AA">(' + (r.tot === 0 ? 'ไม่ใช้ตัวช่วยเลย!' : 'ใช้ตัวช่วย ' + r.tot + ' ขั้น / ' + r.cnt + ' ด่าน') + ')</span>' +
            '</div>' +
            '<h1 class="stage-title" style="color:#4ADE80">ยินดีด้วย! คุณผ่านครบทั้ง 10 ด่านแล้ว</h1><p class="stage-desc">' + pay.victoryMessage + '</p><div class="code-box"><div><div class="mono" style="font-size:11px;color:#4ADE80">STEAM PRODUCT KEY</div><div class="mono" style="font-size:20px;font-weight:700;color:#fff;margin-top:4px">' + (pay.steamKey || 'YXTW2-45849-Q4DMP') + '</div></div></div>'
          : '<h1 class="stage-title" style="color:#FB923C">ไม่สามารถถอดรหัสของขวัญได้</h1><p class="stage-desc">รหัสผ่านไม่ตรงกับข้อมูลของเกมนี้</p>';
        host.appendChild(card);
        return;
      }

      const meta = STAGES[currentView - 1];
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML =
        '<div class="mono" style="font-size:12px;color:#4ADE80">ด่านที่ ' + meta.id + ' จาก ' + TOTAL + '</div>' +
        '<h1 class="stage-title">' + meta.label + '</h1>' +
        '<p class="stage-desc">' + meta.desc + '</p>' +
        '<div class="tut-bar" id="tut-bar">' +
          '<div class="tut-top">' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;">' +
              '<span class="tut-badge mono" id="tut-badge">ด่านฝึกซ้อม (Tutorial)</span>' +
              '<span style="font-size:12px;color:#D4D4D8" id="tut-tip">' + meta.tutTip + '</span>' +
            '</div>' +
            '<button type="button" class="btn btn-sky" style="min-height:38px;padding:6px 12px;font-size:12px" id="btn-tut">ไปด่าน Tutorial</button>' +
          '</div>' +
          '<div class="tut-drills hidden" id="tut-drills"></div>' +
        '</div>' +
        '<div class="hud mono" id="stage-hud">พร้อมเล่น</div>' +
        '<div class="viewport" id="stage-vp"></div>' +
        '<div class="ctrl-dock" id="stage-ctrls"></div>' +
        '<div class="t-legend">' +
          '<span><span class="t-dot" style="background:#F59E0B"></span><strong style="color:#FBBF24">Spark ส้ม</strong> = กัน / Parry ได้</span>' +
          '<span><span class="t-dot" style="background:#EF4444"></span><strong style="color:#F87171">Spark แดง</strong> = ห้ามกัน Dash/กระโดดหลบ</span>' +
          '<span><span class="t-dot" style="background:#38BDF8"></span><strong style="color:#38BDF8">Spark ฟ้า</strong> = กระสุน/เลเซอร์พุ่งมา</span>' +
        '</div>' +
        '<div class="assist-box" id="assist-wrap">' +
          '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">' +
            '<button type="button" class="btn btn-orange" id="btn-assist">เปิดคำใบ้ / ลดความยาก</button>' +
            '<span class="mono" style="font-size:12px;color:#A1A1AA" id="assist-status">ความยากปกติ</span>' +
          '</div>' +
          '<div class="assist-grid" id="assist-grid"></div>' +
        '</div>' +
        '<div class="code-box hidden" id="code-banner">' +
          '<div><div class="mono" style="font-size:11px;color:#4ADE80">STAGE CLEAR CODE</div><div class="mono" id="code-val" style="font-size:20px;font-weight:700;color:#fff"></div></div>' +
          '<button type="button" class="btn btn-primary" id="btn-autofill">ใส่รหัสลงช่องเลย</button>' +
        '</div>' +
        '<form class="answer-row" id="code-form">' +
          '<input type="text" id="code-input" class="mono" placeholder="กรอกรหัสผ่านด่าน..." autocomplete="off" />' +
          '<button type="submit" class="btn btn-primary">ยืนยันรหัสไปต่อ</button>' +
        '</form>' +
        '<div id="code-msg"></div>';
      host.appendChild(card);

      let assistTier = 0;
      let onWon = () => {};
      setupAssistAndCode(card, meta, (t) => { assistTier = t; }, (fn) => { onWon = fn; });

      let isTut = false;
      const tutDone = [false, false, false];
      const tutBar = card.querySelector('#tut-bar');
      const tutBadge = card.querySelector('#tut-badge');
      const tutTipEl = card.querySelector('#tut-tip');
      const btnTut = card.querySelector('#btn-tut');
      const tutDrillsEl = card.querySelector('#tut-drills');
      let onTutRestart = null;

      const renderTutUi = () => {
        tutBar.className = 'tut-bar' + (isTut ? ' active' : '');
        tutBadge.textContent = isTut ? 'โหมดฝึกสอน ด่าน ' + meta.id : 'ด่านฝึกซ้อม (Tutorial)';
        tutTipEl.textContent = isTut ? 'เลือดไม่ลดจนแพ้ · ฝึกจังหวะก่อนลุยจริง' : meta.tutTip;
        btnTut.className = 'btn ' + (isTut ? 'btn-primary' : 'btn-sky');
        btnTut.textContent = isTut ? 'กลับสู่ด่านจริง' : 'ไปด่าน Tutorial';
        if (isTut) {
          tutDrillsEl.classList.remove('hidden');
          const cnt = tutDone.filter(Boolean).length;
          let html = '<span class="mono" style="font-size:11px;color:#7DD3FC;font-weight:700;margin-right:4px">ฝึกครบ (' + cnt + '/3):</span>';
          meta.drills.forEach((lbl, idx) => {
            html += '<span class="tut-pill mono' + (tutDone[idx] ? ' done' : '') + '">' + (tutDone[idx] ? '✓ ' : '○ ') + lbl + '</span>';
          });
          tutDrillsEl.innerHTML = html;
        } else {
          tutDrillsEl.classList.add('hidden');
        }
      };
      const tutApi = {
        get: () => isTut,
        set: (v, startNow) => {
          isTut = !!v;
          if (isTut) { tutDone[0] = false; tutDone[1] = false; tutDone[2] = false; }
          renderTutUi();
          if (onTutRestart) onTutRestart(startNow);
        },
        mark: (idx) => {
          if (isTut && idx >= 0 && idx < 3 && !tutDone[idx]) { tutDone[idx] = true; renderTutUi(); }
        },
        bindRestart: (fn) => { onTutRestart = fn; },
      };
      btnTut.onclick = () => tutApi.set(!isTut, true);
      renderTutUi();

      const vp = card.querySelector('#stage-vp');
      const hud = card.querySelector('#stage-hud');
      const ctrls = card.querySelector('#stage-ctrls');
      cleanupCurrent = mountStageGame(meta.id, vp, hud, ctrls, () => assistTier, () => onWon(), tutApi);
    }

    function mountStageGame(id, vp, hud, ctrls, getTier, triggerWin, tutApi) {
      const is3D = [2, 4, 6, 9, 10].includes(id);
      if (!is3D) return mount2DStage(id, vp, hud, ctrls, getTier, triggerWin, tutApi);
      return mount3DStage(id, vp, hud, ctrls, getTier, triggerWin, tutApi);
    }

    function drawGlow(ctx, x, y, r, color, alpha) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(0.45, color);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    let hazardPatCache = null, steelPatCache = null;
    function getHazardPat(ctx) {
      if (hazardPatCache) return hazardPatCache;
      const c = document.createElement('canvas'); c.width = 24; c.height = 24;
      const x = c.getContext('2d');
      x.fillStyle = '#0F172A'; x.fillRect(0, 0, 24, 24);
      x.strokeStyle = 'rgba(245,158,11,0.55)'; x.lineWidth = 6;
      x.beginPath(); x.moveTo(-6, 24); x.lineTo(24, -6); x.moveTo(6, 30); x.lineTo(30, 6); x.stroke();
      return (hazardPatCache = ctx.createPattern(c, 'repeat'));
    }
    function getSteelPat(ctx) {
      if (steelPatCache) return steelPatCache;
      const c = document.createElement('canvas'); c.width = 48; c.height = 48;
      const x = c.getContext('2d');
      x.fillStyle = '#0B1220'; x.fillRect(0, 0, 48, 48);
      x.strokeStyle = 'rgba(148,163,184,0.1)'; x.lineWidth = 1;
      x.strokeRect(0.5, 0.5, 47, 47);
      x.fillStyle = 'rgba(255,255,255,0.03)'; x.fillRect(0, 0, 48, 2);
      return (steelPatCache = ctx.createPattern(c, 'repeat'));
    }

    function drawBackdrop2D(ctx, W, H, accent, nowMs) {
      const bg = ctx.createRadialGradient(W * 0.5, H * 0.24, 12, W * 0.5, H * 0.55, W * 0.78);
      bg.addColorStop(0, '#131C31');
      bg.addColorStop(0.55, '#090E18');
      bg.addColorStop(1, '#04060A');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      // Distant industrial skyline & volumetric light shafts
      ctx.save();
      ctx.fillStyle = '#060912';
      const towers = [30, 88, 152, 230, 310, 410, 495, 575, 650];
      towers.forEach((tx, idx) => {
        const th = 70 + ((idx * 37) % 85), tw = 38 + (idx % 3) * 14;
        ctx.fillRect(tx, H - th - 60, tw, th + 60);
        ctx.fillStyle = accent; ctx.globalAlpha = 0.14;
        ctx.fillRect(tx + 8, H - th - 50, 4, th * 0.45);
        ctx.fillStyle = '#060912'; ctx.globalAlpha = 1;
      });
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.055; ctx.fillStyle = accent;
      for (let i = 0; i < 3; i++) {
        const sx = (i * 250 + Math.sin(nowMs * 0.0004 + i) * 35);
        ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx + 68, 0); ctx.lineTo(sx + 150, H); ctx.lineTo(sx + 40, H); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      // Scrolling tech grid
      ctx.save();
      ctx.strokeStyle = accent; ctx.globalAlpha = 0.085; ctx.lineWidth = 1;
      const off = (nowMs * 0.015) % 44;
      for (let gx = off; gx < W; gx += 44) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
      for (let gy = off; gy < H; gy += 44) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
      ctx.restore();
    }

    function drawHero2D(ctx, px, py, facing, mode, guard, dashOn, slashT, nowMs) {
      const col = mode === 1 ? '#38BDF8' : '#22C55E';
      const bob = Math.sin(nowMs * 0.01) * 1.6;
      drawGlow(ctx, px, py, dashOn ? 38 : 26, col, dashOn ? 0.8 : 0.5);
      ctx.save();
      ctx.translate(px, py + bob);
      ctx.scale(facing, 1);
      // Thruster exhaust
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath(); ctx.moveTo(-12, -2); ctx.lineTo(-22 - Math.sin(nowMs * 0.03) * 5, 2); ctx.lineTo(-12, 6); ctx.closePath(); ctx.fill();
      // Legs & boots
      ctx.fillStyle = '#1E293B'; ctx.fillRect(-9, 6, 7, 10); ctx.fillRect(2, 6, 7, 10);
      // Torso armor
      ctx.fillStyle = '#0F172A'; ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-11, -10, 22, 18, 5); ctx.fill(); ctx.stroke();
      // Pauldron + helmet + visor
      ctx.fillStyle = col; ctx.fillRect(-6, -18, 12, 9);
      ctx.fillStyle = '#E0F2FE'; ctx.fillRect(-1, -15, 8, 3.5);
      // Weapon arm
      ctx.fillStyle = mode === 1 ? '#7DD3FC' : '#6EE7B7';
      ctx.fillRect(8, -4, mode === 1 ? 15 : 12, 4);
      ctx.restore();
      if (guard) {
        ctx.strokeStyle = '#38BDF8'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(px, py, 24, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
      }
      if (slashT > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = mode === 1 ? '#F59E0B' : '#38BDF8'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(px + facing * 12, py, 42, facing > 0 ? -0.95 : Math.PI - 0.95, facing > 0 ? 0.95 : Math.PI + 0.95); ctx.stroke();
        ctx.restore();
      }
    }

    function drawBoss2D(ctx, bx, by, id, bossWarn, guardStance, stunT, nowMs) {
      const bCol = stunT > 0 ? '#64748B' : bossWarn.startsWith('RED') ? '#EF4444' : bossWarn === 'AMBER' ? '#F59E0B' : id === 1 ? '#F97316' : id === 3 ? '#38BDF8' : id === 7 ? '#22C55E' : '#A855F7';
      drawGlow(ctx, bx, by, 54, bCol, stunT > 0 ? 0.25 : 0.55);
      ctx.save();
      ctx.translate(bx, by + Math.sin(nowMs * 0.005) * 2.2);
      // Shoulder pods
      ctx.fillStyle = '#1E293B'; ctx.strokeStyle = bCol; ctx.lineWidth = 2;
      ctx.fillRect(-30, -14, 12, 24); ctx.strokeRect(-30, -14, 12, 24);
      ctx.fillRect(18, -14, 12, 24); ctx.strokeRect(18, -14, 12, 24);
      // Armored octagon hull
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.moveTo(-16, -24); ctx.lineTo(16, -24); ctx.lineTo(24, -8); ctx.lineTo(18, 22);
      ctx.lineTo(-18, 22); ctx.lineTo(-24, -8); ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Crest horns
      ctx.fillStyle = bCol;
      ctx.beginPath(); ctx.moveTo(-14, -24); ctx.lineTo(-20, -34); ctx.lineTo(-6, -24); ctx.fill();
      ctx.beginPath(); ctx.moveTo(14, -24); ctx.lineTo(20, -34); ctx.lineTo(6, -24); ctx.fill();
      // Glowing core
      ctx.fillStyle = stunT > 0 ? '#94A3B8' : '#FFFFFF';
      ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = bCol; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      if (guardStance) {
        ctx.strokeStyle = '#F97316'; ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.arc(bx, by, 38, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke(); ctx.lineWidth = 1;
      }
    }

    function drawTelegraphSpark(ctx, x, y, kind, p, r) {
      const col = kind === 'AMBER' ? '#F59E0B' : kind === 'RED' ? '#EF4444' : '#38BDF8';
      const pr = Math.max(0, Math.min(1, p)), sr = (r || 22) * (0.65 + (1 - pr) * 0.85);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x, y, 0, x, y, sr * 1.45);
      g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.28, col); g.addColorStop(1, 'transparent');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, sr * 1.45, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.4; ctx.beginPath();
      ctx.moveTo(x - sr, y); ctx.lineTo(x + sr, y); ctx.moveTo(x, y - sr); ctx.lineTo(x, y + sr); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(x, y, sr * (1.25 - pr * 0.5), 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    function attachCrtAndBanner(vp) {
      const crt = document.createElement('div');
      crt.className = 'crt-overlay';
      vp.appendChild(crt);
      const banner = document.createElement('div');
      banner.className = 'encounter-banner mono hidden';
      banner.textContent = '⚠ WARNING · BOSS ENCOUNTER';
      vp.appendChild(banner);
      let bt = null;
      const showEncounter = () => {
        banner.classList.remove('hidden');
        if (bt) clearTimeout(bt);
        bt = setTimeout(() => banner.classList.add('hidden'), 1200);
      };
      return { showEncounter, clear: () => { if (bt) clearTimeout(bt); } };
    }

    function mount2DStage(id, vp, hud, ctrls, getTier, triggerWin, tutApi) {
      const W = 720, H = 380;
      const canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      vp.appendChild(canvas);
      const crtUi = attachCrtAndBanner(vp);
      const ctx = canvas.getContext('2d');
      const ov = document.createElement('div');
      ov.className = 'overlay';
      ov.innerHTML =
        '<div style="font-size:18px;font-weight:700" id="ov-msg2d">พร้อมลุยด่านที่ ' + id + '</div>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">' +
          '<button type="button" class="btn btn-primary" id="btn-go">เริ่มเล่น</button>' +
          '<button type="button" class="btn btn-sky" id="btn-tut2d">เข้าด่าน Tutorial</button>' +
        '</div>';
      vp.appendChild(ov);

      const keys = {};
      const joy = { x: 0, y: 0 };
      const act = { attack: false, dash: false, guard: false, guardTouch: false, guardGraceT: 0, evadeTouch: false, switchRole: false, skill: false, jump: false, emp: false };

      mountJoystick(
        ctrls,
        id === 1 || id === 8 ? 'horizontal' : '2d',
        id === 1 ? 'เดิน / ปัดขึ้นโดด' : id === 8 ? 'เหวี่ยงซ้าย/ขวา' : 'บังคับทิศ (WASD)',
        (v) => { joy.x = v.x; joy.y = v.y; },
        id === 1 ? () => { act.jump = true; } : null
      );

      buildActionCluster(ctrls, {
        primary: (p) => {
          if (id === 5) addTouchBtn(p, 'Evade', 'btn-primary btn-circle-primary', () => { act.dash = true; act.evadeTouch = true; });
          else addTouchBtn(p, id === 8 ? 'Air Strike' : 'โจมตี', 'btn-primary btn-circle-primary', () => { act.attack = true; });
        },
        topRight: (p) => {
          if (id === 1) addTouchBtn(p, 'Parry', 'btn-amber btn-sec', null, (h) => { act.guard = h; if (h) act.guardTouch = true; else if (act.guardTouch) { act.guardGraceT = 0.08; act.guardTouch = false; } });
          else if (id === 3 || id === 7) addTouchBtn(p, 'สลับ (Q)', 'btn-amber btn-sec', () => { act.switchRole = true; });
          else if (id === 8) addTouchBtn(p, 'สลิง', 'btn-sky btn-sec', () => { act.dash = true; });
        },
        midLeft: id === 1 || id === 3 || id === 7 ? (p) => {
          if (id === 1) addTouchBtn(p, 'กระโดด', 'btn-sec', () => { act.jump = true; });
          else if (id === 3) addTouchBtn(p, 'Nova (U)', 'btn-sky btn-sec', () => { act.skill = true; });
          else if (id === 7) addTouchBtn(p, 'สับ EMP', 'btn-amber btn-sec', () => { act.emp = true; });
        } : null,
        bottomLeft: id === 1 || id === 3 || id === 7 ? (p) => {
          addTouchBtn(p, 'Dash', 'btn-sky btn-sec', () => { act.dash = true; });
        } : null
      });

      const onKD = (e) => {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.L = true;
        if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.R = true;
        if (e.code === 'ArrowUp' || e.code === 'KeyW') { keys.U = true; if (id === 1) act.jump = true; }
        if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.D = true;
        if (e.code === 'Space') { e.preventDefault(); act.dash = true; }
        if (e.code === 'KeyJ') { e.preventDefault(); act.attack = true; }
        if (e.code === 'KeyK') { e.preventDefault(); act.guard = true; }
        if (e.code === 'KeyQ' || e.code === 'Tab') { e.preventDefault(); act.switchRole = true; }
        if (e.code === 'KeyU') { e.preventDefault(); act.skill = true; }
        if (e.code === 'KeyE') { e.preventDefault(); act.emp = true; }
      };
      const onKU = (e) => {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.L = false;
        if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.R = false;
        if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.U = false;
        if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.D = false;
        if (e.code === 'KeyK') act.guard = false;
      };
      window.addEventListener('keydown', onKD);
      window.addEventListener('keyup', onKU);

      let playing = false, px = 150, py = id === 1 ? 305 : 190, p2x = 150, p2y = 260;
      let vx = 0, vy = 0, hp = 120, maxHp = 120, invuln = 0, facing = 1, shake = 0, slowT = 0;
      let bx = 540, by = id === 1 ? 305 : 190, bossHp = 120, bossMax = 120, stagger = 0, stunT = 0, charge = 50, mode = 0, grapple = 0;
      let overheatT = 0, armorMode = 'ARMOR', armorCd = 5.5, reflectT = 0;
      let mirrors = [], mirrorDownT = 0;
      let empCd = 0, empTrapX = 360, empTrapY = 190, empSwitchX = 76, empSwitchY = 190;
      let nextCoreIdx = 0;
      let bullets = [], pShots = [], sparks = [], popups = [], cores = [], saws = [], healOrbs = [], waves = [];
      let timerA = 1.0, timerB = 2.0, healCd = 5.0, cageCd = 4.5, plasmaT = 0, shockR = 0, shockActive = false;
      let bossWarn = 'IDLE', warnT = 0, comboLeft = 0, guardStance = false, weakMode = 'MELEE';
      let slashFlash = 0, novaFlash = 0, shotWarned = false, arcWarned = false, cageWarned = false, dodgedT = 0;
      const anchors = [{x:100,y:70},{x:225,y:62},{x:355,y:76},{x:485,y:62},{x:615,y:72}];
      const spawnSparks = (x, y, col, n) => { for (let i = 0; i < n; i++) { const a = Math.random()*Math.PI*2, s = 80+Math.random()*200; sparks.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,col,life:0.35}); } };
      const addPop = (x, y, txt, col) => popups.push({x,y,txt,col,life:0.85});
      const addWave = (x, y, col, maxR) => waves.push({x,y,col,r:8,maxR:maxR||72});

      const resetRun = (startNow) => {
        const tier = getTier();
        maxHp = tier >= 1 ? 155 : 115;
        hp = id === 8 ? (tier >= 1 ? 7 : 5) : maxHp;
        px = 140; py = id === 1 ? 305 : id === 5 ? 305 : 190;
        p2x = 160; p2y = 280;
        vx = 0; vy = 0; invuln = 0; facing = 1; shake = 0; slowT = 0; dodgedT = 0;
        bx = id === 5 ? W/2 : 535; by = id === 1 ? 305 : id === 5 ? 88 : 190;
        bossMax = id === 1 ? 120 : id === 3 ? 190 : id === 5 ? 180 : id === 7 ? 240 : 200;
        bossHp = bossMax;
        stagger = 0; stunT = 0; overheatT = 0; charge = 50; mode = 0; grapple = 0; guardStance = false; weakMode = 'MELEE';
        armorMode = 'ARMOR'; armorCd = 5.0; reflectT = 0;
        mirrors = [0, 1, 2].map((i) => ({ ang: (i * Math.PI * 2) / 3, hp: 2, alive: true, x: 0, y: 0 }));
        mirrorDownT = 0;
        empCd = 0; nextCoreIdx = 0;
        cores = [125,215,310,415,515,610].map((x, i) => ({ id: i + 1, x, y: i%2?220:145, baseY: i%2?220:145, phase: i*0.9, alive: true }));
        saws = [{x:185,y:160,r:18,vy:120},{x:320,y:240,r:20,vy:-135},{x:460,y:140,r:18,vy:145},{x:585,y:250,r:20,vy:-125}];
        bullets = []; pShots = []; sparks = []; popups = []; healOrbs = []; waves = [];
        timerA = 1.0; timerB = 1.4; healCd = 4.2; cageCd = 4.5; plasmaT = 0; shockActive = false;
        bossWarn = 'IDLE'; warnT = 0; comboLeft = 0; slashFlash = 0; novaFlash = 0;
        shotWarned = false; arcWarned = false; cageWarned = false;
        act.guard = false; act.guardTouch = false; act.evadeTouch = false;
        if (startNow !== false) { playing = true; ov.classList.add('hidden'); startBgm(id); crtUi.showEncounter(); }
      };
      tutApi.bindRestart((s) => resetRun(s));
      ov.querySelector('#btn-go').onclick = () => { if (tutApi.get()) tutApi.set(false, true); else resetRun(true); };
      ov.querySelector('#btn-tut2d').onclick = () => tutApi.set(true, true);

      let raf = 0, last = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.035, (now - last) / 1000); last = now;
        const tier = getTier();
        if (shake > 0) shake = Math.max(0, shake - dt);
        if (slashFlash > 0) slashFlash = Math.max(0, slashFlash - dt);
        if (novaFlash > 0) novaFlash = Math.max(0, novaFlash - dt);

        if (playing) {
          if (invuln > 0) invuln = Math.max(0, invuln - dt);
          if (act.guardGraceT > 0) act.guardGraceT = Math.max(0, act.guardGraceT - dt);
          if (slowT > 0) slowT = Math.max(0, slowT - dt);
          if (stunT > 0) stunT = Math.max(0, stunT - dt);
          if (overheatT > 0) overheatT = Math.max(0, overheatT - dt);
          if (empCd > 0) empCd = Math.max(0, empCd - dt);
          if (mirrorDownT > 0) {
            mirrorDownT = Math.max(0, mirrorDownT - dt);
            if (mirrorDownT === 0 && id === 5) {
              mirrors.forEach((m) => { m.alive = true; m.hp = 2; });
              addPop(bx, by - 45, 'MIRRORS RESTORED!', '#A855F7');
            }
          }
          if ((tier >= 5 || tutApi.get()) && id !== 8) hp = Math.min(maxHp, hp + 4 * dt);

          let mx = (keys.R ? 1 : 0) - (keys.L ? 1 : 0) + joy.x;
          let my = (keys.D ? 1 : 0) - (keys.U ? 1 : 0) + joy.y;
          const mLen = Math.hypot(mx, my);
          if (mLen > 1) { mx /= mLen; my /= mLen; }
          if (Math.abs(mx) > 0.1) facing = mx > 0 ? 1 : -1;

          if (id === 8) {
            if (act.dash) { tutApi.mark(0); grapple = grapple >= 0 ? -1 : anchors.reduce((bi, a, i) => Math.hypot(a.x - px, a.y - py) < Math.hypot(anchors[bi].x - px, anchors[bi].y - py) ? i : bi, 0); }
            vy += (tier >= 2 ? 360 : 480) * dt;
            vx += mx * 410 * dt;
            if (grapple >= 0) {
              const a = anchors[grapple]; const dx = a.x - px, dy = a.y - py, d = Math.hypot(dx, dy) || 1;
              vx += (dx / d) * 790 * dt; vy += (dy / d) * 790 * dt; vx *= 0.985; vy *= 0.985;
            }
            px = Math.max(20, Math.min(W - 20, px + vx * dt)); py += vy * dt;
            dodgedT += dt; if (dodgedT > 6) tutApi.mark(2);
            cores.forEach((c) => { if (c.alive) c.y = c.baseY + Math.sin(now * 0.003 + c.phase) * 26; });
            saws.forEach((s) => { s.y += s.vy * dt; if (s.y < 95 || s.y > H - 48) s.vy *= -1; if (Math.hypot(s.x - px, s.y - py) < s.r + 12 && invuln <= 0) { hp -= 1; invuln = 0.8; shake = 0.25; spawnSparks(px, py, '#EF4444', 12); addWave(px, py, '#EF4444', 44); } });
            plasmaT = (plasmaT + dt) % 5.5;
            if (plasmaT >= 3.2 && plasmaT <= 4.2) { if (!arcWarned) { arcWarned = true; sfxWarn('RED'); } } else arcWarned = false;
            if (plasmaT > 4.2 && Math.abs(py - 285) < 16 && invuln <= 0) { hp -= 1; invuln = 0.8; shake = 0.25; spawnSparks(px, py, '#38BDF8', 12); }
            if (py > H - 20) {
              if (tier >= 5 || tutApi.get()) { py = 160; vy = -200; grapple = 0; }
              else { hp -= 1; py = 160; vx = 0; vy = -120; grapple = 0; }
            }
            if (hp <= 0) {
              if (tutApi.get()) { hp = 5; invuln = 1.0; addPop(px, py - 22, 'RECOVER', '#38BDF8'); }
              else { playing = false; stopBgm(); ov.classList.remove('hidden'); ov.querySelector('#ov-msg2d').textContent = 'พลังชีวิตหมด ลองใหม่'; }
            }
            if (act.attack) {
              slashFlash = 0.2;
              for (let ci = 0; ci < cores.length; ci++) {
                const c = cores[ci];
                if (c.alive && Math.hypot(c.x - px, c.y - py) < 88) {
                  if (ci === nextCoreIdx) {
                    c.alive = false; nextCoreIdx += 1; vy = -210;
                    spawnSparks(c.x, c.y, '#FACC15', 14); addWave(c.x, c.y, '#FACC15', 60);
                    addPop(c.x, c.y, 'CORE #' + c.id + '!', '#FACC15'); tutApi.mark(1);
                  } else {
                    addPop(c.x, c.y - 16, '0 DMG · ต้อง #' + (nextCoreIdx + 1), '#EF4444');
                  }
                }
              }
              if (cores.every((c) => !c.alive)) {
                if (tutApi.get()) { addPop(W / 2, H / 2 - 20, 'ฝึกซ้อมครบ! รีเซ็ตแกนใหม่', '#38BDF8'); nextCoreIdx = 0; cores.forEach((c) => { c.alive = true; }); hp = 5; }
                else { playing = false; stopBgm(); ov.classList.remove('hidden'); ov.querySelector('#ov-msg2d').textContent = 'ผ่านด่านที่ 8 แล้ว!'; triggerWin(); }
              }
            }
          } else {
            if (act.dash) {
              invuln = Math.max(invuln, (tier >= 3 ? 0.36 : 0.26) + (act.evadeTouch ? 0.08 : 0));
              if (id === 1 && (bossWarn === 'RED' || bossWarn === 'RED_WAVE' || shockActive)) {
                overheatT = Math.max(overheatT, 1.6);
                addPop(bx, by - 48, 'OVERHEAT! (1.6s)', '#FACC15');
                addWave(bx, by, '#FACC15', 70);
                tutApi.mark(1);
              }
              if (id === 5) {
                const hitBlue = bullets.some((b) => b.kind === 'BLUE' && Math.hypot(b.x - px, b.y - py) < (act.evadeTouch ? 76 : 66));
                if (hitBlue) {
                  slowT = 2.2; addPop(px, py - 30, 'SLOW-TIME!', '#38BDF8'); addWave(px, py, '#38BDF8', 70); tutApi.mark(0);
                }
              }
              act.evadeTouch = false;
            }
            const spd = act.dash ? 540 : 255;
            if (id === 1) {
              px = Math.max(36, Math.min(W - 36, px + mx * spd * dt));
              if (act.jump && py >= 305) { vy = -440; if (shockActive) { overheatT = Math.max(overheatT, 1.6); tutApi.mark(1); } }
              vy += 1050 * dt;
              py = Math.min(305, py + vy * dt);
              if (py >= 305) vy = 0;
            } else {
              px = Math.max(24, Math.min(W - 24, px + mx * spd * dt));
              py = Math.max(24, Math.min(H - 24, py + my * spd * dt));
            }

            if (act.switchRole) {
              if (id === 7) {
                const tx = px, ty = py; px = p2x; py = p2y; p2x = tx; p2y = ty;
                addPop(px, py - 24, 'SWITCH!', '#F97316'); addWave(px, py, '#F97316', 50); tutApi.mark(0);
              } else if (id === 3) { tutApi.mark(0); }
              mode = mode === 0 ? 1 : 0;
            }

            if (id === 7 && act.emp && empCd <= 0) {
              empCd = 7.5; addWave(empTrapX, empTrapY, '#FACC15', 110);
              if (Math.hypot(bx - empTrapX, by - empTrapY) < 95) {
                stunT = 4.5; shake = 0.3; addPop(bx, by - 46, 'EMP STUN 4.5s! 4x DMG', '#FACC15'); tutApi.mark(2);
              } else {
                addPop(empTrapX, empTrapY - 22, 'พลาด! ล่อบอสเข้าวงก่อน', '#FB923C');
              }
            }

            if (id === 3 && act.skill && charge >= 100) {
              charge -= 100; novaFlash = 0.3; bullets = []; addWave(px, py, '#38BDF8', 180); tutApi.mark(2);
              if (Math.hypot(px - bx, py - by) < 205) {
                if (armorMode === 'REFLECT') {
                  addPop(bx, by - 36, 'REFLECT! 0 DMG', '#C084FC');
                  for (let k = -1; k <= 1; k++) {
                    const aim = Math.atan2(py - by, px - bx) + k * 0.22;
                    bullets.push({ x: bx, y: by, vx: Math.cos(aim) * 240, vy: Math.sin(aim) * 240, kind: 'RED', dmg: 18 });
                  }
                } else {
                  const nd = armorMode === 'BARRIER' ? 55 : 28;
                  bossHp -= nd; spawnSparks(bx, by, '#38BDF8', 18);
                  addPop(bx, by - 32, '-' + nd + (armorMode === 'BARRIER' ? ' BARRIER BREAK!' : ' NOVA'), '#38BDF8'); shake = 0.25;
                  if (armorMode === 'BARRIER') { armorMode = 'ARMOR'; armorCd = 4.5; }
                }
              }
            }

            if (id === 5) {
              dodgedT += dt; if (dodgedT > 7) tutApi.mark(2);
              mirrors.forEach((m, mi) => { m.ang += (slowT > 0 ? 0.5 : 1.7) * dt; m.x = bx + Math.cos(m.ang) * 58; m.y = by + Math.sin(m.ang) * 44; });
              timerA -= dt;
              if (timerA <= 0) {
                timerA = 0.2;
                const dx = bx - px, dy = by - py, d = Math.hypot(dx, dy) || 1;
                pShots.push({ x: px, y: py, vx: (dx / d) * 540, vy: (dy / d) * 540, dmg: mirrorDownT > 0 ? 16 : slowT > 0 ? 1 : 0 });
              }
            } else if (act.attack) {
              slashFlash = 0.18;
              if (id === 7 && Math.hypot(px - empSwitchX, py - empSwitchY) < 55 && empCd <= 0) {
                empCd = 7.5; addWave(empTrapX, empTrapY, '#FACC15', 110);
                if (Math.hypot(bx - empTrapX, by - empTrapY) < 95) {
                  stunT = 4.5; shake = 0.3; addPop(bx, by - 46, 'EMP STUN 4.5s! 4x DMG', '#FACC15'); tutApi.mark(2);
                } else addPop(empTrapX, empTrapY - 22, 'ล่อบอสเข้าวง EMP ก่อน!', '#FB923C');
              }
              if (id === 7 && mode === 1) {
                const dx = bx - px, dy = by - py, d = Math.hypot(dx, dy) || 1;
                pShots.push({ x: px, y: py, vx: (dx / d) * 500, vy: (dy / d) * 500, dmg: stunT > 0 ? 22 : tier >= 5 ? 12 : 4 });
              } else {
                if (id === 7) {
                  for (let oi = healOrbs.length - 1; oi >= 0; oi--) {
                    if (Math.hypot(healOrbs[oi].x - px, healOrbs[oi].y - py) < 90) {
                      spawnSparks(healOrbs[oi].x, healOrbs[oi].y, '#22C55E', 10); addWave(healOrbs[oi].x, healOrbs[oi].y, '#22C55E', 50);
                      healOrbs.splice(oi, 1); tutApi.mark(1);
                    }
                  }
                }
                if (Math.hypot(px - bx, py - by) < 120) {
                  let dmg = 0;
                  if (id === 1) {
                    if (overheatT > 0 || stunT > 0) {
                      dmg = 38 + Math.floor(Math.random() * 8);
                      tutApi.mark(2);
                    } else if (tier >= 5) {
                      dmg = 12;
                    } else {
                      dmg = 0;
                      addPop(bx, by - 45, 'IMMUNE! (0 DMG)', '#FB923C');
                      spawnSparks(bx, by - 25, '#FB923C', 6);
                    }
                  } else if (id === 3) {
                    if (armorMode === 'REFLECT') {
                      dmg = 0;
                      addPop(bx, by - 42, 'REFLECT! 0 DMG', '#C084FC');
                      for (let k = -1; k <= 1; k++) {
                        const aim = Math.atan2(py - by, px - bx) + k * 0.24;
                        bullets.push({ x: bx, y: by, vx: Math.cos(aim) * 240, vy: Math.sin(aim) * 240, kind: 'RED', dmg: 18 });
                      }
                    } else if (armorMode === 'BARRIER') {
                      dmg = tier >= 5 ? 9 : 0;
                      if (dmg === 0) addPop(bx, by - 42, 'BARRIER! ใช้ Nova (U)', '#38BDF8');
                    } else if (armorMode === 'ARMOR') {
                      dmg = mode === 1 ? 28 : (tier >= 5 ? 9 : 0);
                      if (dmg === 0) addPop(bx, by - 42, 'ARMOR! กด Q สลับ Breaker', '#F59E0B');
                    }
                  } else if (id === 7) {
                    const baseD = weakMode === 'MELEE' ? 5 : 3;
                    dmg = stunT > 0 ? baseD * 4 + 8 : tier >= 5 ? 14 : baseD;
                    if (stunT <= 0 && tier < 5) addPop(bx, by - 44, 'เกราะหนา! ล่อเข้า EMP', '#94A3B8');
                  } else {
                    dmg = stunT > 0 ? 28 : 16;
                  }
                  if (dmg > 0) {
                    bossHp -= dmg;
                    charge = Math.min(200, charge + (id === 3 && mode === 0 ? 28 : 20));
                    stagger = Math.min(100, stagger + 14);
                    if (id === 3 || id === 7) tutApi.mark(id === 3 ? 1 : 2);
                    if (stagger >= 100 && stunT <= 0) { stunT = 3.2; overheatT = 3.2; stagger = 0; addPop(bx, by - 60, 'STAGGER!', '#FACC15'); addWave(bx, by, '#FACC15', 90); }
                    spawnSparks(bx, by - 15, '#38BDF8', 10); addWave(bx, by - 15, '#38BDF8', 46);
                    addPop(bx, by - 30, '-' + dmg, '#6EE7B7');
                  } else if (id === 3 && mode === 0 && armorMode === 'BARRIER') {
                    charge = Math.min(200, charge + 22);
                    addPop(px, py - 24, '+เกจ Nova', '#38BDF8');
                  }
                }
              }
            }

            if (id === 1) {
              if (stunT <= 0 && overheatT <= 0) {
                const dist = Math.abs(bx - px);
                if (bossWarn === 'IDLE') {
                  guardStance = true;
                  if (dist > 88) bx += Math.sign(px - bx) * 150 * dt;
                  timerA -= dt;
                  if (timerA <= 0) {
                    guardStance = false;
                    const r = Math.random();
                    if (r < 0.35) { bossWarn = 'RED_WAVE'; warnT = 0.65; timerA = 1.6; sfxWarn('RED'); }
                    else if (r < 0.65) { bossWarn = 'RED'; warnT = 0.62; timerA = 1.4; sfxWarn('RED'); }
                    else { bossWarn = 'AMBER'; comboLeft = bossHp < bossMax * 0.5 ? 3 : 2; warnT = 0.62; timerA = 1.5; sfxWarn('AMBER'); }
                  }
                } else {
                  warnT -= dt;
                  if (warnT <= 0) {
                    if (bossWarn === 'RED_WAVE') {
                      shockActive = true; shockR = 24; shake = 0.22; bossWarn = 'IDLE';
                    } else {
                      if (Math.abs(px - bx) < 120 && py > 250 && invuln <= 0) {
                        if (bossWarn === 'AMBER' && (act.guard || act.guardGraceT > 0)) {
                          stagger = Math.min(100, stagger + 50); overheatT = 1.6;
                          addPop(px, py - 42, 'PARRY! OVERHEAT', '#FACC15'); spawnSparks(px, py - 20, '#FACC15', 14); addWave(px, py - 20, '#FACC15', 70); tutApi.mark(0);
                        } else {
                          hp = Math.max(0, hp - (bossWarn === 'RED' ? 32 : 20)); invuln = 0.42; shake = 0.25; spawnSparks(px, py - 20, '#EF4444', 10);
                        }
                      }
                      if (bossWarn === 'AMBER' && comboLeft > 1) { comboLeft -= 1; warnT = 0.44; bx += Math.sign(px - bx) * 40; sfxWarn('AMBER'); }
                      else bossWarn = 'IDLE';
                    }
                  }
                }
              }
              if (shockActive) {
                shockR += 290 * dt;
                if (Math.abs(Math.abs(px - bx) - shockR) < 18 && py > 280 && invuln <= 0) { hp = Math.max(0, hp - 22); invuln = 0.45; shake = 0.25; }
                if (shockR > 420) shockActive = false;
              }
            } else {
              if (id === 3) {
                armorCd -= dt;
                if (armorCd <= 0) {
                  if (armorMode === 'ARMOR') { armorMode = 'BARRIER'; armorCd = 5.5; }
                  else if (armorMode === 'BARRIER') { armorMode = 'REFLECT'; armorCd = 2.5; addPop(bx, by - 45, 'REFLECT! ห้ามตี!', '#C084FC'); }
                  else { armorMode = 'ARMOR'; armorCd = 5.0; }
                }
              }
              const effDt = dt * (slowT > 0 ? 0.35 : 1);
              bx = (id === 5 ? W / 2 : 480) + Math.sin(now * 0.0012) * 115;
              if (id !== 5) by = H / 2 + Math.cos(now * 0.0015) * 95;
              timerB -= effDt;
              if (timerB <= 0.36 && !shotWarned) { shotWarned = true; sfxWarn('SHOT'); }
              if (timerB <= 0) {
                shotWarned = false;
                timerB = id === 5 ? 0.56 : 0.96;
                const bSpd = tier >= 3 ? 135 : 185;
                const cnt = id === 5 ? 6 : 4;
                for (let k = 0; k < cnt; k++) {
                  const a = now * 0.002 + (k * Math.PI * 2) / cnt;
                  bullets.push({ x: bx, y: by, vx: Math.cos(a) * bSpd, vy: Math.sin(a) * bSpd, kind: id === 5 ? 'BLUE' : 'RED', dmg: 15 });
                }
                const aim = Math.atan2(py - by, px - bx);
                bullets.push({ x: bx, y: by, vx: Math.cos(aim) * (bSpd + 45), vy: Math.sin(aim) * (bSpd + 45), kind: 'RED', dmg: id === 5 ? 25 : 15 });
              }
              if (id === 7) {
                healCd -= dt;
                if (healCd <= 0 && healOrbs.length < 2) { healCd = 6.5; healOrbs.push({ x: 160 + Math.random()*380, y: 70 + Math.random()*220, hp: 1 }); }
                if (healOrbs.length > 0) bossHp = Math.min(bossMax, bossHp + healOrbs.length * 4 * dt);
                cageCd -= dt;
                if (cageCd <= 0.55 && !cageWarned) { cageWarned = true; sfxWarn('RED'); }
                if (cageCd <= 0) { cageWarned = false; cageCd = 4.6; weakMode = weakMode === 'MELEE' ? 'RANGED' : 'MELEE'; addPop(bx, by - 35, 'แพ้ทาง: ' + weakMode, '#38BDF8'); }
              }
            }

            for (let i = pShots.length - 1; i >= 0; i--) {
              const s = pShots[i]; s.x += s.vx * dt; s.y += s.vy * dt;
              let hitSomething = false;
              if (id === 5) {
                for (let mi = 0; mi < mirrors.length; mi++) {
                  const m = mirrors[mi];
                  if (m.alive && Math.hypot(s.x - m.x, s.y - m.y) < 20) {
                    if (slowT > 0 || tier >= 5) {
                      m.hp -= 1; spawnSparks(m.x, m.y, '#38BDF8', 8);
                      if (m.hp <= 0) {
                        m.alive = false; addPop(m.x, m.y - 16, 'MIRROR SHATTER!', '#FACC15');
                        if (mirrors.every((mm) => !mm.alive)) { mirrorDownT = 5.0; addPop(bx, by - 45, 'VULNERABLE 5s!', '#FACC15'); tutApi.mark(1); }
                      }
                    } else {
                      addPop(m.x, m.y - 14, '0 DMG · ต้อง Slow-Time!', '#94A3B8');
                    }
                    hitSomething = true; break;
                  }
                }
              }
              if (id === 7) {
                for (let oi = healOrbs.length - 1; oi >= 0; oi--) {
                  if (Math.hypot(s.x - healOrbs[oi].x, s.y - healOrbs[oi].y) < 22) { spawnSparks(healOrbs[oi].x, healOrbs[oi].y, '#22C55E', 10); healOrbs.splice(oi, 1); hitSomething = true; tutApi.mark(1); break; }
                }
              }
              if (hitSomething) { pShots.splice(i, 1); continue; }
              if (Math.hypot(s.x - bx, s.y - by) < 32) {
                if (id === 5 && mirrorDownT <= 0 && tier < 5) {
                  addPop(bx, by - 28, '0 DMG! พังกระจก 3 บานก่อน', '#94A3B8');
                } else {
                  const sd = id === 5 && mirrorDownT <= 0 && tier >= 5 ? 5 : (s.dmg || 4);
                  bossHp -= sd; spawnSparks(bx, by, '#38BDF8', 5);
                  if (id === 5) tutApi.mark(1);
                  if (id === 7) tutApi.mark(2);
                  if (sd >= 5) addPop(bx, by - 25, '-' + sd, '#38BDF8');
                }
                pShots.splice(i, 1);
              } else if (s.x < 0 || s.x > W || s.y < 0 || s.y > H) pShots.splice(i, 1);
            }
            const bEffDt = dt * (slowT > 0 ? 0.35 : 1);
            for (let i = bullets.length - 1; i >= 0; i--) {
              const b = bullets[i]; b.x += b.vx * bEffDt; b.y += b.vy * bEffDt;
              if (Math.hypot(b.x - px, b.y - py) < 16 && invuln <= 0) { hp = Math.max(0, hp - (b.dmg || 15)); invuln = 0.4; shake = 0.2; spawnSparks(px, py, '#EF4444', 8); bullets.splice(i, 1); }
              else if (b.x < -25 || b.x > W + 25 || b.y < -25 || b.y > H + 25) bullets.splice(i, 1);
            }
            if (bossHp <= 0) {
              if (tutApi.get()) { bossHp = bossMax; hp = maxHp; addPop(bx, by - 40, 'ฝึกซ้อมครบ! บอสรีเซ็ต', '#38BDF8'); addWave(bx, by, '#38BDF8', 110); }
              else { playing = false; stopBgm(); ov.classList.remove('hidden'); ov.querySelector('#ov-msg2d').textContent = 'ผ่านด่านที่ ' + id + ' แล้ว!'; triggerWin(); }
            }
            if (hp <= 0) {
              if (tutApi.get()) { hp = maxHp; invuln = 1.0; addPop(px, py - 24, 'RECOVER', '#38BDF8'); }
              else { playing = false; stopBgm(); ov.classList.remove('hidden'); ov.querySelector('#ov-msg2d').textContent = 'พลังชีวิตหมด ลองใหม่'; }
            }
          }
          act.attack = false; act.dash = false; act.switchRole = false; act.skill = false; act.jump = false; act.emp = false;
        }

        for (let i = sparks.length - 1; i >= 0; i--) { const sp = sparks[i]; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= dt; if (sp.life <= 0) sparks.splice(i, 1); }
        for (let i = popups.length - 1; i >= 0; i--) { popups[i].y -= 36 * dt; popups[i].life -= dt; if (popups[i].life <= 0) popups.splice(i, 1); }
        for (let i = waves.length - 1; i >= 0; i--) { waves[i].r += 240 * dt; if (waves[i].r >= waves[i].maxR) waves.splice(i, 1); }

        ctx.save();
        if (shake > 0) ctx.translate((Math.random()-0.5)*7, (Math.random()-0.5)*5);
        drawBackdrop2D(ctx, W, H, id === 1 ? '#F97316' : id === 3 ? '#38BDF8' : id === 7 ? '#22C55E' : '#A855F7', now);

        if (id === 1) {
          ctx.fillStyle = getSteelPat(ctx) || '#0F172A'; ctx.fillRect(0, 305, W, H - 305);
          ctx.fillStyle = getHazardPat(ctx) || '#F59E0B'; ctx.fillRect(0, 305, W, 8);
          ctx.strokeStyle = '#38BDF8'; ctx.beginPath(); ctx.moveTo(0, 305); ctx.lineTo(W, 305); ctx.stroke();
        }
        if (id === 7) {
          const inZone = Math.hypot(bx - empTrapX, by - empTrapY) < 95;
          ctx.save();
          ctx.strokeStyle = inZone ? '#FACC15' : '#38BDF8'; ctx.lineWidth = inZone ? 3.5 : 2;
          ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.arc(empTrapX, empTrapY, 85, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = inZone ? 'rgba(250,204,21,0.14)' : 'rgba(56,189,248,0.06)'; ctx.fill();
          ctx.fillStyle = inZone ? '#FACC15' : '#94A3B8'; ctx.font = '700 11px "JetBrains Mono",monospace';
          ctx.fillText('EMP TRAP ZONE', empTrapX - 46, empTrapY + 72);
          ctx.fillStyle = empCd <= 0 ? '#FACC15' : '#475569';
          ctx.fillRect(empSwitchX - 14, empSwitchY - 14, 28, 28);
          ctx.strokeStyle = '#fff'; ctx.strokeRect(empSwitchX - 14, empSwitchY - 14, 28, 28);
          ctx.fillStyle = '#090B0E'; ctx.fillText('E', empSwitchX - 4, empSwitchY + 4);
          ctx.restore();
        }
        if (id === 8) {
          ctx.fillStyle = '#7F1D1D'; ctx.fillRect(0, H - 20, W, 20);
          ctx.fillStyle = getHazardPat(ctx) || '#F59E0B'; ctx.fillRect(0, H - 24, W, 5);
          if (plasmaT > 3.2) { ctx.strokeStyle = plasmaT > 4.2 ? '#38BDF8' : '#EF4444'; ctx.lineWidth = plasmaT > 4.2 ? 6 : 2; ctx.beginPath(); ctx.moveTo(0, 285); ctx.lineTo(W, 285); ctx.stroke(); ctx.lineWidth = 1; }
          if (plasmaT >= 3.2 && plasmaT <= 4.2) { const p = (plasmaT - 3.2) / 1.0; drawTelegraphSpark(ctx, 26, 285, 'RED', p, 18); drawTelegraphSpark(ctx, W - 26, 285, 'RED', p, 18); }
          anchors.forEach((a, i) => { drawGlow(ctx, a.x, a.y, 18, grapple === i ? '#38BDF8' : '#64748B', 0.45); ctx.fillStyle = grapple === i ? '#38BDF8' : '#475569'; ctx.beginPath(); ctx.arc(a.x, a.y, 8, 0, Math.PI * 2); ctx.fill(); });
          if (grapple >= 0) { ctx.strokeStyle = '#38BDF8'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(anchors[grapple].x, anchors[grapple].y); ctx.stroke(); ctx.lineWidth = 1; }
          cores.forEach((c, ci) => {
            if (!c.alive) return;
            const active = ci === nextCoreIdx;
            drawGlow(ctx, c.x, c.y, active ? 28 : 16, active ? '#FACC15' : '#475569', active ? 0.65 : 0.25);
            ctx.fillStyle = active ? '#FACC15' : '#475569';
            ctx.beginPath(); ctx.arc(c.x, c.y, active ? 13 : 10, 0, Math.PI*2); ctx.fill();
            ctx.fillStyle = '#090B0E'; ctx.font = '700 11px "JetBrains Mono",monospace';
            ctx.fillText('#' + c.id, c.x - 7, c.y + 4);
          });
          saws.forEach((s) => { drawGlow(ctx, s.x, s.y, s.r + 14, '#EF4444', 0.5); ctx.fillStyle = '#EF4444'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI*2); ctx.fill(); });
        } else {
          const bYVis = by - (id === 1 ? 26 : 0);
          drawBoss2D(ctx, bx, bYVis, id, bossWarn, id === 1 && guardStance && overheatT <= 0, stunT, now);
          if (id === 3) {
            const aCol = armorMode === 'ARMOR' ? '#F59E0B' : armorMode === 'BARRIER' ? '#38BDF8' : '#C084FC';
            ctx.save(); ctx.strokeStyle = aCol; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.arc(bx, bYVis, 38, 0, Math.PI * 2); ctx.stroke();
            ctx.fillStyle = aCol; ctx.font = '700 11px "JetBrains Mono",monospace';
            ctx.fillText(armorMode, bx - 24, bYVis - 44);
            ctx.restore();
          }
          if (id === 5) {
            mirrors.forEach((m) => {
              if (!m.alive) return;
              drawGlow(ctx, m.x, m.y, 18, slowT > 0 ? '#38BDF8' : '#A855F7', 0.55);
              ctx.fillStyle = slowT > 0 ? '#7DD3FC' : '#C084FC';
              ctx.beginPath(); ctx.moveTo(m.x, m.y - 10); ctx.lineTo(m.x + 8, m.y); ctx.lineTo(m.x, m.y + 10); ctx.lineTo(m.x - 8, m.y); ctx.closePath(); ctx.fill();
            });
          }
          if (id === 1 && bossWarn !== 'IDLE') {
            drawTelegraphSpark(ctx, bx, bYVis - 34, bossWarn === 'AMBER' ? 'AMBER' : 'RED', 1 - warnT / 0.65, 22);
          }
          if (id !== 1 && timerB <= 0.36 && playing) {
            drawTelegraphSpark(ctx, bx, bYVis - 30, 'SHOT', 1 - timerB / 0.36, 18);
          }
          if (id === 7 && cageCd <= 0.55 && playing) {
            drawTelegraphSpark(ctx, bx, bYVis - 36, 'RED', 1 - cageCd / 0.55, 20);
          }
          if (shockActive) { ctx.strokeStyle = '#EF4444'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(bx, 302, shockR, Math.PI, 0); ctx.stroke(); ctx.lineWidth = 1; }
          if (id === 7) {
            healOrbs.forEach((o) => {
              ctx.strokeStyle = 'rgba(34,197,94,0.4)'; ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(bx, by); ctx.stroke();
              drawGlow(ctx, o.x, o.y, 22, '#22C55E', 0.7); ctx.fillStyle = '#22C55E'; ctx.beginPath(); ctx.arc(o.x, o.y, 10, 0, Math.PI*2); ctx.fill();
            });
            ctx.fillStyle = mode === 0 ? '#38BDF8' : '#F97316'; ctx.beginPath(); ctx.arc(p2x, p2y, 11, 0, Math.PI*2); ctx.fill();
          }
        }

        if (novaFlash > 0) { drawGlow(ctx, px, py, 195, '#38BDF8', novaFlash * 1.4); }
        pShots.forEach((s) => { drawGlow(ctx, s.x, s.y, 12, '#38BDF8', 0.65); ctx.fillStyle = '#E0F2FE'; ctx.beginPath(); ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2); ctx.fill(); });
        bullets.forEach((b) => {
          const bc = b.kind === 'BLUE' ? '#38BDF8' : '#FB7185';
          drawGlow(ctx, b.x, b.y, 14, bc, 0.6); ctx.fillStyle = bc; ctx.beginPath(); ctx.arc(b.x, b.y, 6, 0, Math.PI * 2); ctx.fill();
        });

        const pYVis = py - (id === 1 ? 18 : 0);
        drawHero2D(ctx, px, pYVis, facing, mode, act.guard, act.dash, slashFlash, now);

        waves.forEach((w) => {
          ctx.save(); ctx.strokeStyle = w.col; ctx.lineWidth = 3; ctx.globalAlpha = Math.max(0, 1 - w.r / w.maxR);
          ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        });
        sparks.forEach((sp) => { ctx.fillStyle = sp.col; ctx.globalAlpha = Math.max(0, sp.life * 2.5); ctx.fillRect(sp.x - 2, sp.y - 2, 4, 4); ctx.globalAlpha = 1; });
        popups.forEach((p) => { ctx.fillStyle = p.col; ctx.font = '700 13px "JetBrains Mono",monospace'; ctx.fillText(p.txt, p.x - 22, p.y); });
        ctx.restore();

        hud.textContent = (tutApi.get() ? '[TUTORIAL] · ' : '') + (id === 8
          ? 'LIFE: ' + hp + ' · แกนต่อไป: #' + Math.min(6, nextCoreIdx + 1) + ' · เหลือ: ' + cores.filter((c) => c.alive).length + '/6'
          : 'HP: ' + Math.ceil(hp) + '/' + maxHp + ' · BOSS: ' + Math.max(0, Math.ceil(bossHp)) + '/' + bossMax +
            (id === 1 ? (overheatT > 0 ? ' · OVERHEAT!' : ' · STAGGER: ' + Math.floor(stagger) + '%') :
             id === 3 ? ' · เกราะ: ' + armorMode + ' · NOVA: ' + Math.floor(charge) + '/100' :
             id === 5 ? (mirrorDownT > 0 ? ' · VULNERABLE ' + mirrorDownT.toFixed(1) + 's' : ' · MIRRORS: ' + mirrors.filter((m) => m.alive).length + '/3' + (slowT > 0 ? ' · SLOW-TIME!' : '')) :
             id === 7 ? ' · EMP: ' + (empCd <= 0 ? 'READY' : empCd.toFixed(1) + 's') + (stunT > 0 ? ' · 4x STUN!' : '') : ''));
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => { crtUi.clear(); cancelAnimationFrame(raf); stopBgm(); window.removeEventListener('keydown', onKD); window.removeEventListener('keyup', onKU); };
    }

    function mount3DStage(id, vp, hud, ctrls, getTier, triggerWin, tutApi) {
      vp.classList.add('v3d');
      const hint = document.createElement('div');
      hint.className = 'vp-hint mono';
      hint.textContent = id === 2 ? 'ลากนิ้วบนจอเพื่อบังคับยาน' : 'ลากนิ้วบนจอหมุนกล้อง · Q/E';
      vp.appendChild(hint);

      const crtUi = attachCrtAndBanner(vp);

      const clashEl = document.createElement('div');
      clashEl.className = 'clash-box hidden';
      clashEl.innerHTML =
        '<div class="mono" style="font-size:12px;font-weight:700;color:#FACC15">⚡ FINAL CLASH · LIMIT BREAK! (J)</div>' +
        '<div class="clash-track"><div class="clash-win" style="left:42%;width:22%"></div><div class="clash-cur" id="clash-cur"></div></div>' +
        '<div class="mono" style="font-size:10px;color:#D4D4D8">กด โจมตี (J) ให้ขีดขาวตรงช่องสีทอง!</div>';
      vp.appendChild(clashEl);
      const clashCur = clashEl.querySelector('#clash-cur');

      const ov = document.createElement('div');
      ov.className = 'overlay';
      ov.innerHTML =
        '<div style="font-size:18px;font-weight:700" id="ov-msg3d">พร้อมลุยด่าน 3D ที่ ' + id + '</div>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">' +
          '<button type="button" class="btn btn-primary" id="btn-go3d">เริ่มเล่น</button>' +
          '<button type="button" class="btn btn-sky" id="btn-tut3d">เข้าด่าน Tutorial</button>' +
        '</div>';
      vp.appendChild(ov);

      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(vp.clientWidth || 640, vp.clientHeight || 360);
      vp.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x060910);
      scene.fog = new THREE.FogExp2(0x060910, 0.017);
      scene.add(new THREE.HemisphereLight(0x94a3b8, 0x0b1220, 1.05));
      const dl = new THREE.DirectionalLight(0xfff1d6, 1.85); dl.position.set(10, 18, 12); scene.add(dl);
      const rim = new THREE.DirectionalLight(0x38bdf8, 0.95); rim.position.set(-12, 8, -14); scene.add(rim);
      const camera = new THREE.PerspectiveCamera(54, (vp.clientWidth || 640) / (vp.clientHeight || 360), 0.1, 110);

      const createdTextures = [];
      const mkTex = (w, h, drawFn, repX, repY) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        drawFn(c.getContext('2d'), w, h);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        if (repX && repY) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.repeat.set(repX, repY); }
        createdTextures.push(t);
        return t;
      };
      const accentHex = id === 4 ? 0xf97316 : id === 10 ? 0xa855f7 : id === 9 ? 0xf59e0b : 0x38bdf8;
      const accentCss = id === 4 ? '#F97316' : id === 10 ? '#A855F7' : id === 9 ? '#F59E0B' : '#38BDF8';
      const armorTex = mkTex(128, 128, (x, w, h) => {
        x.fillStyle = '#1E293B'; x.fillRect(0, 0, w, h);
        x.strokeStyle = '#334155'; x.lineWidth = 3; x.strokeRect(4, 4, w - 8, h - 8);
        x.strokeStyle = accentCss; x.globalAlpha = 0.55; x.beginPath(); x.moveTo(8, 22); x.lineTo(w - 8, 22); x.stroke();
        x.globalAlpha = 0.25; x.fillStyle = '#94A3B8';
        [14, w - 14].forEach((rx) => [14, h - 14].forEach((ry) => { x.beginPath(); x.arc(rx, ry, 2.5, 0, Math.PI * 2); x.fill(); }));
      });
      const basaltTex = mkTex(128, 128, (x, w, h) => {
        x.fillStyle = '#111827'; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 42; i++) {
          x.fillStyle = i % 2 === 0 ? 'rgba(148,163,184,0.08)' : 'rgba(2,6,23,0.35)';
          x.fillRect(0, Math.random() * h, w, 3 + Math.random() * 8);
        }
      });
      const hexTex = mkTex(128, 128, (x, w, h) => {
        x.clearRect(0, 0, w, h);
        x.strokeStyle = '#38BDF8'; x.lineWidth = 2; x.globalAlpha = 0.72;
        const r = 16;
        for (let gy = 0; gy < h + r; gy += r * 1.5) {
          for (let gx = 0; gx < w + r; gx += r * 1.73) {
            const ox = gx + (Math.round(gy / (r * 1.5)) % 2 ? r * 0.86 : 0);
            x.beginPath();
            for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; const vx = ox + Math.cos(a) * r * 0.85, vy = gy + Math.sin(a) * r * 0.85; if (k === 0) x.moveTo(vx, vy); else x.lineTo(vx, vy); }
            x.closePath(); x.stroke();
          }
        }
      }, 2, 2);
      const floorTex = mkTex(256, 256, (x, w, h) => {
        x.fillStyle = '#0A101D'; x.fillRect(0, 0, w, h);
        x.strokeStyle = 'rgba(148,163,184,0.16)'; x.lineWidth = 2;
        for (let i = 0; i <= 4; i++) {
          x.beginPath(); x.moveTo((i * w) / 4, 0); x.lineTo((i * w) / 4, h); x.stroke();
          x.beginPath(); x.moveTo(0, (i * h) / 4); x.lineTo(w, (i * h) / 4); x.stroke();
        }
        x.strokeStyle = accentCss; x.globalAlpha = 0.2; x.strokeRect(4, 4, w - 8, h - 8);
      }, 6, 6);

      const floor = new THREE.Mesh(
        new THREE.CylinderGeometry(12.2, 12.6, 0.4, 36),
        new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.65, metalness: 0.35 })
      );
      floor.position.y = -0.2; scene.add(floor);
      const arenaRing = new THREE.Mesh(new THREE.TorusGeometry(12.2, 0.13, 8, 48), new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.95 }));
      arenaRing.rotation.x = Math.PI / 2; scene.add(arenaRing);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const h = 4.5 + (i % 3) * 1.9;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.35, h, 7), new THREE.MeshStandardMaterial({ map: basaltTex, roughness: 0.85, metalness: 0.2 }));
        m.position.set(Math.cos(a) * 15.2, h * 0.45, Math.sin(a) * 15.2);
        m.rotation.y = -a; scene.add(m);
      }

      // Stage 6 platforms + Stage 9 stone pillars
      const PLATFORMS_6 = [[-5.6, 0], [5.6, 0], [0, -5.6], [0, 5.6]];
      if (id === 6) {
        PLATFORMS_6.forEach(([px0, pz0]) => {
          const pm = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 1.0, 8), new THREE.MeshStandardMaterial({ map: basaltTex, color: 0x38bdf8, roughness: 0.5 }));
          pm.position.set(px0, 0.5, pz0); scene.add(pm);
        });
      }
      const PILLARS_9 = [[-4.8, -4.8], [4.8, -4.8], [-4.8, 4.8], [4.8, 4.8]];
      if (id === 9) {
        PILLARS_9.forEach(([px0, pz0]) => {
          const pm = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 3.6, 8), new THREE.MeshStandardMaterial({ map: basaltTex, color: 0x94a3b8, roughness: 0.7 }));
          pm.position.set(px0, 1.8, pz0); scene.add(pm);
        });
      }

      const playerM = new THREE.Group();
      const pArmorMat = new THREE.MeshStandardMaterial({ map: armorTex, color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.25, metalness: 0.55, roughness: 0.35 });
      const pBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.8, 0.5), pArmorMat); pBody.position.y = 0.88;
      const pLegL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.26), pArmorMat); pLegL.position.set(-0.2, 0.26, 0);
      const pLegR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.26), pArmorMat); pLegR.position.set(0.2, 0.26, 0);
      const pPaulL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.44), pArmorMat); pPaulL.position.set(-0.48, 1.15, 0);
      const pPaulR = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.44), pArmorMat); pPaulR.position.set(0.48, 1.15, 0);
      const pHead = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.42), pArmorMat); pHead.position.y = 1.46;
      const pVisor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.14), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.4 }));
      pVisor.position.set(0, 1.47, 0.2);
      const pBlade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 1.15), new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 1.1 }));
      pBlade.position.set(0.5, 0.9, 0.45);
      playerM.add(pBody, pLegL, pLegR, pPaulL, pPaulR, pHead, pVisor, pBlade); scene.add(playerM);

      const bossM = new THREE.Group();
      const bArmorMat = new THREE.MeshStandardMaterial({ map: armorTex, color: 0x64748b, metalness: 0.78, roughness: 0.28 });
      const bHull = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.15, 1.9, 8), bArmorMat); bHull.position.y = 1.25;
      const bPodL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.1, 0.9), bArmorMat); bPodL.position.set(-1.3, 1.55, 0);
      const bPodR = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.1, 0.9), bArmorMat); bPodR.position.set(1.3, 1.55, 0);
      const bCrown = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.1, 8, 24), new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 1.0 }));
      bCrown.rotation.x = Math.PI / 2; bCrown.position.y = 2.35;
      const bCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), new THREE.MeshStandardMaterial({ color: id === 4 ? 0x22c55e : accentHex, emissive: id === 4 ? 0x22c55e : accentHex, emissiveIntensity: 1.4 }));
      bCore.position.set(0, 1.32, id === 4 ? -1.08 : 0.92);
      const bShield = new THREE.Mesh(new THREE.SphereGeometry(2.35, 24, 16), new THREE.MeshBasicMaterial({ map: hexTex, color: 0x38bdf8, transparent: true, opacity: 0.62, side: THREE.DoubleSide }));
      bShield.position.y = 1.3; bShield.visible = false;
      bossM.add(bHull, bPodL, bPodR, bCrown, bCore, bShield); scene.add(bossM);

      // Stage 2 pods / Stage 6 numbered crystals / Stage 9 medic drone
      const skyPods = id === 2 ? [-4.2, -1.6, 1.6, 4.2].map((ox, i) => {
        const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 0.9 }));
        m.position.set(ox, 1.8 + (i % 2) * 0.9, -2.5); scene.add(m);
        return { m, ox, hp: 2, alive: true, shielded: i % 2 === 1 };
      }) : [];
      const spireCrystals = id === 6 ? [0, 1, 2, 3].map((i) => {
        const g = new THREE.Group();
        const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 0.9 }));
        const lTex = mkTex(64, 64, (cx, w, h) => {
          cx.fillStyle = '#090B0E'; cx.beginPath(); cx.arc(32, 32, 26, 0, Math.PI * 2); cx.fill();
          cx.strokeStyle = i === 0 ? '#FACC15' : '#38BDF8'; cx.lineWidth = 4; cx.stroke();
          cx.fillStyle = '#FFFFFF'; cx.font = '700 28px "JetBrains Mono",monospace'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
          cx.fillText('#' + (i + 1), 32, 33);
        });
        const spMat = new THREE.SpriteMaterial({ map: lTex });
        const sp = new THREE.Sprite(spMat); sp.position.set(0, 1.15, 0); sp.scale.set(1.1, 1.1, 1);
        g.add(m, sp); scene.add(g);
        return { g, m, ang: (i * Math.PI) / 2, hp: 2, alive: true };
      }) : [];
      const medicDrone = id === 9 ? new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.2 })) : null;
      if (medicDrone) { medicDrone.position.set(0, 2.2, 0); medicDrone.visible = false; scene.add(medicDrone); }

      const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.05, 36), new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }));
      shockRing.rotation.x = -Math.PI / 2; shockRing.position.y = 0.08; shockRing.visible = false; scene.add(shockRing);

      const vfxPool = Array.from({ length: 6 }, () => {
        const m = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.72, 28), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
        m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m);
        return { m, t: 0, dur: 0.45, maxS: 4 };
      });
      const spawnVfx = (x, y, z, hex, maxS) => {
        const slot = vfxPool.find((v) => !v.m.visible) || vfxPool[0];
        slot.m.visible = true; slot.m.position.set(x, Math.max(0.08, y), z);
        slot.m.material.color.setHex(hex); slot.t = 0; slot.maxS = maxS || 4.2; slot.m.scale.setScalar(1);
      };

      const meteorZone = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.08, 24), new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.48 }));
      meteorZone.visible = false; scene.add(meteorZone);

      const bPool = Array.from({ length: 18 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 })); m.visible = false; scene.add(m); return m; });
      const mkBeacon = () => {
        const g = new THREE.Group();
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 6, 20), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 }));
        g.add(core, ring); g.visible = false; scene.add(g);
        return {
          show(x, y, z, hex, p) {
            g.visible = true; g.position.set(x, y, z);
            core.material.color.setHex(hex); ring.material.color.setHex(hex);
            core.rotation.y += 0.25; const s = 0.55 + Math.sin(Math.min(1, p) * Math.PI) * 0.7;
            core.scale.setScalar(s); ring.scale.setScalar(1.3 - Math.min(1, p) * 0.65);
          },
          hide() { g.visible = false; }
        };
      };
      const bossBeacon = mkBeacon(), shotBeacon = mkBeacon();

      const keys = {}; const joy = { x: 0, y: 0 };
      const act = { atk: false, dash: false, jump: false, guard: false, guardTouch: false, guardGraceT: 0, burst: false };
      let autoCam = true;
      let camAngle = 0;

      mountJoystick(ctrls, '2d', 'เดินรอบทิศ (WASD)', (v) => { joy.x = v.x; joy.y = v.y; });
      const camBar = document.createElement('div'); camBar.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px;';
      const autoBtn = addTouchBtn(camBar, 'Auto-Cam: ON', 'btn-sky', () => { autoCam = !autoCam; autoBtn.textContent = 'Auto-Cam: ' + (autoCam ? 'ON' : 'OFF'); });
      autoBtn.style.cssText = 'min-height:32px;padding:4px 8px;font-size:11px;';
      const qBtn = addTouchBtn(camBar, '↺ Q', '', null, (h) => { keys.Q = h; }); qBtn.style.cssText = 'min-height:32px;padding:4px 8px;font-size:11px;';
      const eBtn = addTouchBtn(camBar, 'E ↻', '', null, (h) => { keys.E = h; }); eBtn.style.cssText = 'min-height:32px;padding:4px 8px;font-size:11px;';

      let atkBtn = null, burstBtn = null;
      buildActionCluster(ctrls, {
        topSlot: camBar,
        primary: (p) => {
          atkBtn = addTouchBtn(p, id === 2 || id === 6 ? 'ยิง (J)' : 'โจมตี (J)', 'btn-primary btn-circle-primary', () => { act.atk = true; });
        },
        topRight: (p) => {
          if (id === 10) addTouchBtn(p, 'Parry', 'btn-amber btn-sec', null, (h) => { act.guard = h; if (h) act.guardTouch = true; else if (act.guardTouch) { act.guardGraceT = 0.08; act.guardTouch = false; } });
          else if (id === 6) addTouchBtn(p, 'กระโดด', 'btn-amber btn-sec', () => { act.jump = true; });
          else addTouchBtn(p, id === 2 ? 'Roll' : 'Dash', 'btn-sky btn-sec', () => { act.dash = true; });
        },
        midLeft: id === 10 ? (p) => {
          addTouchBtn(p, 'กระโดด', 'btn-sec', () => { act.jump = true; });
        } : null,
        bottomLeft: id === 6 || id === 10 ? (p) => {
          addTouchBtn(p, 'Dash', 'btn-sky btn-sec', () => { act.dash = true; });
        } : null,
        extra: id === 10 ? (p) => {
          burstBtn = addTouchBtn(p, 'Burst (U)', 'btn-orange btn-sec', () => { act.burst = true; });
        } : null
      });

      let dragPtr = null;
      vp.onpointerdown = (e) => { if (playing) { dragPtr = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { vp.setPointerCapture(e.pointerId); } catch {} } };
      vp.onpointermove = (e) => {
        if (!dragPtr || dragPtr.id !== e.pointerId) return;
        const dx = e.clientX - dragPtr.x; const dy = e.clientY - dragPtr.y;
        dragPtr.x = e.clientX; dragPtr.y = e.clientY;
        if (id === 2) { px = THREE.MathUtils.clamp(px + dx * 0.032, -5.2, 5.2); py = THREE.MathUtils.clamp(py - dy * 0.024, 0, 3.2); }
        else camAngle -= dx * 0.0085;
      };
      vp.onpointerup = (e) => { if (dragPtr && dragPtr.id === e.pointerId) dragPtr = null; };
      vp.onpointercancel = (e) => { if (dragPtr && dragPtr.id === e.pointerId) dragPtr = null; };

      const onKD = (e) => {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.L = true;
        if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.R = true;
        if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.U = true;
        if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.D = true;
        if (e.code === 'KeyQ') keys.Q = true;
        if (e.code === 'KeyE') keys.E = true;
        if (e.code === 'Space') { e.preventDefault(); if (id === 6 || id === 10) act.jump = true; else act.dash = true; }
        if (e.code === 'ShiftLeft') { e.preventDefault(); act.dash = true; }
        if (e.code === 'KeyJ') { e.preventDefault(); act.atk = true; }
        if (e.code === 'KeyK') { e.preventDefault(); act.guard = true; }
        if (e.code === 'KeyU') { e.preventDefault(); act.burst = true; }
      };
      const onKU = (e) => {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.L = false;
        if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.R = false;
        if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.U = false;
        if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.D = false;
        if (e.code === 'KeyQ') keys.Q = false;
        if (e.code === 'KeyE') keys.E = false;
        if (e.code === 'KeyK') act.guard = false;
      };
      window.addEventListener('keydown', onKD); window.addEventListener('keyup', onKU);

      let playing = false, px = 0, pz = 8, py = 0, vy = 0, hp = 120, maxHp = 120, bossHp = 150, bossMax = 150, invuln = 0;
      let bYaw = 0, shootT = 1.4, ringR = 0, ringActive = false, ringHit = false, ringCd = 3.5;
      let charge = 50, stagger = 0, stunT = 0, shielded = false, meteorT = 5.0, meteorWarn = 0, mx = 0, mz = 0, shake = 0;
      let shootWarned = false, ringWarned = false, tutSurvive = 0;
      let statusNote = '', noteT = 0;
      let overchargeT = 0, podFlipT = 3.5, podGroupIdx = 0;
      let windupLockT = 0, windupCd = 4.0;
      let nextCrystal = 0;
      let wave = 1, medicHp = 0, chargerDashing = 0, chargerVx = 0, chargerVz = 0;
      let clashActive = false, clashPos = 0, clashDir = 1;
      const bolts = [];

      const showNote = (txt) => { statusNote = txt; noteT = 1.6; };

      const reset3D = (startNow) => {
        const tier = getTier();
        maxHp = tier >= 1 ? 165 : 120; hp = maxHp;
        bossMax = id === 10 ? 360 : id === 4 ? 150 : id === 2 ? 14 : id === 6 ? 14 : 220;
        bossHp = bossMax;
        px = 0; pz = 8.2; py = 0; vy = 0; camAngle = 0; invuln = 0; charge = 50; stagger = 0; stunT = 0;
        shielded = false; ringActive = false; ringCd = 3.2; meteorT = 4.6; meteorWarn = 0; bolts.length = 0;
        shootWarned = false; ringWarned = false; tutSurvive = 0; bossBeacon.hide(); shotBeacon.hide();
        statusNote = ''; noteT = 0; overchargeT = 0; podFlipT = 3.5; podGroupIdx = 0;
        windupLockT = 0; windupCd = 3.6; nextCrystal = 0;
        wave = 1; medicHp = 0; chargerDashing = 0; clashActive = false; clashEl.classList.add('hidden');
        act.guard = false; act.guardTouch = false;
        atkBtn.textContent = id === 2 || id === 6 ? 'ยิง (J)' : 'โจมตี (J)';
        skyPods.forEach((p, i) => { p.alive = true; p.hp = 2; p.m.visible = true; p.shielded = i % 2 === 1; });
        spireCrystals.forEach((c) => { c.alive = true; c.hp = 2; c.g.visible = true; });
        if (medicDrone) medicDrone.visible = false;
        vfxPool.forEach((v) => { v.m.visible = false; });
        if (startNow !== false) { playing = true; ov.classList.add('hidden'); startBgm(id); crtUi.showEncounter(); }
      };
      tutApi.bindRestart((s) => reset3D(s));
      ov.querySelector('#btn-go3d').onclick = () => { if (tutApi.get()) tutApi.set(false, true); else reset3D(true); };
      ov.querySelector('#btn-tut3d').onclick = () => tutApi.set(true, true);

      let raf = 0, last = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.04, (now - last) / 1000); last = now;
        const tier = getTier();
        if (keys.Q) camAngle += 2.0 * dt;
        if (keys.E) camAngle -= 2.0 * dt;
        if (shake > 0) shake = Math.max(0, shake - dt);
        if (noteT > 0) { noteT = Math.max(0, noteT - dt); if (noteT === 0) statusNote = ''; }

        vfxPool.forEach((v) => {
          if (!v.m.visible) return;
          v.t += dt; const p = v.t / v.dur;
          if (p >= 1) v.m.visible = false;
          else { v.m.scale.setScalar(1 + p * v.maxS); v.m.material.opacity = (1 - p) * 0.9; }
        });

        if (playing) {
          if (invuln > 0) invuln = Math.max(0, invuln - dt);
          if (act.guardGraceT > 0) act.guardGraceT = Math.max(0, act.guardGraceT - dt);
          if (stunT > 0) stunT = Math.max(0, stunT - dt);
          if (overchargeT > 0) overchargeT = Math.max(0, overchargeT - dt);
          if (tier >= 5 || tutApi.get()) {
            hp = Math.min(maxHp, hp + 5 * dt);
            if (id === 10) charge = Math.min(200, charge + 18 * dt);
          }

          if (clashActive) {
            clashPos += clashDir * 1.45 * dt;
            if (clashPos >= 1) { clashPos = 1; clashDir = -1; }
            if (clashPos <= 0) { clashPos = 0; clashDir = 1; }
            clashCur.style.left = Math.round(clashPos * 96) + '%';
            if (act.atk) {
              act.atk = false;
              if (clashPos >= 0.38 && clashPos <= 0.66) {
                clashActive = false; clashEl.classList.add('hidden');
                bossHp = 0; shake = 0.5; spawnVfx(bossM.position.x, 1.2, bossM.position.z, 0xfacc15, 9.0);
                act.guard = false; act.guardTouch = false;
                playing = false; stopBgm(); ov.classList.remove('hidden'); ov.querySelector('#ov-msg3d').textContent = 'LIMIT BREAK! ผ่านด่านที่ 10 แล้ว!'; triggerWin();
              } else {
                showNote('พลาดจังหวะ! กดตรงช่องสีทอง!');
              }
            }
            renderer.render(scene, camera);
            raf = requestAnimationFrame(tick);
            return;
          }

          if (autoCam && !dragPtr && !keys.Q && !keys.E && id !== 2) {
            const dCam = Math.atan2(px - bossM.position.x, pz - bossM.position.z);
            let cd = dCam - camAngle;
            while (cd > Math.PI) cd -= Math.PI * 2;
            while (cd < -Math.PI) cd += Math.PI * 2;
            camAngle += cd * Math.min(1, 2.0 * dt);
          }

          let ix = (keys.R ? 1 : 0) - (keys.L ? 1 : 0) + joy.x;
          let iz = (keys.D ? 1 : 0) - (keys.U ? 1 : 0) + joy.y;
          const spd = act.dash ? 18 : 6.9;
          if (act.dash) {
            invuln = Math.max(invuln, 0.3);
            if (id === 2) { overchargeT = 3.0; showNote('OVERCHARGE 2x (3s)!'); }
            if (id === 2 || id === 4 || id === 6 || id === 9) tutApi.mark(id === 2 ? 1 : id === 6 ? 2 : 0);
          }
          if (Math.hypot(ix, iz) > 0.08) {
            const c = Math.cos(camAngle), s = Math.sin(camAngle);
            const wx = ix * c + iz * s, wz = -ix * s + iz * c;
            const l = Math.hypot(wx, wz) || 1;
            px += (wx / l) * spd * dt; pz += (wz / l) * spd * dt;
            playerM.rotation.y = Math.atan2(wx, wz);
          }
          const pr = Math.hypot(px, pz); if (pr > 11.2) { px *= 11.2 / pr; pz *= 11.2 / pr; }
          const onPlat = id === 6 && PLATFORMS_6.some(([x0, z0]) => Math.hypot(px - x0, pz - z0) < 2.45);
          const groundY = onPlat ? 1.0 : 0;
          if (act.jump && py <= groundY + 0.05) {
            vy = 11.2;
            if (id === 6 || id === 10) tutApi.mark(id === 6 ? 0 : 1);
          }
          vy -= 26 * dt; py = Math.max(groundY, py + vy * dt); if (py <= groundY) vy = 0;

          if (id === 10 && act.guard) tutApi.mark(0);
          if (id === 2) {
            tutSurvive += dt; if (tutSurvive > 5) tutApi.mark(2);
            podFlipT -= dt;
            if (podFlipT <= 0) {
              podFlipT = 3.5; podGroupIdx = podGroupIdx === 0 ? 1 : 0;
              skyPods.forEach((p, i) => {
                p.shielded = i % 2 === podGroupIdx;
                p.m.material.color.setHex(p.shielded ? 0x38bdf8 : 0xf97316);
                p.m.material.emissive.setHex(p.shielded ? 0x38bdf8 : 0xf97316);
              });
            }
          }
          if (id === 6) {
            spireCrystals.forEach((c) => {
              if (!c.alive) return;
              c.ang += 0.55 * dt;
              c.g.position.set(Math.cos(c.ang) * 4.4, 2.3 + Math.sin(now * 0.003 + c.ang) * 0.35, Math.sin(c.ang) * 4.4);
              c.m.rotation.y += 1.8 * dt;
            });
          }

          const phase = bossHp <= bossMax * 0.35 ? 3 : bossHp <= bossMax * 0.7 ? 2 : 1;
          if (id === 4) {
            if (windupLockT > 0) {
              windupLockT = Math.max(0, windupLockT - dt);
              if (windupLockT === 0) ringCd = 0.01;
            } else if (stunT <= 0) {
              windupCd -= dt;
              const targetYaw = Math.atan2(px - bossM.position.x, pz - bossM.position.z);
              let yd = targetYaw - bYaw;
              while (yd > Math.PI) yd -= Math.PI * 2;
              while (yd < -Math.PI) yd += Math.PI * 2;
              bYaw += THREE.MathUtils.clamp(yd, -2.2 * dt, 2.2 * dt);
              if (windupCd <= 0) { windupLockT = 1.8; windupCd = 3.8; sfxWarn('RED'); showNote('LOCKED 1.8s! Dash อ้อมหลัง!'); }
            }
            bossM.position.set(Math.sin(now * 0.0007) * 2.5, 0, Math.cos(now * 0.0006) * 2.5 - 1.5);
            bossM.rotation.y = bYaw;
          } else if (id === 9 && wave === 3 && stunT <= 0) {
            if (chargerDashing > 0) {
              chargerDashing -= dt;
              bossM.position.x += chargerVx * dt; bossM.position.z += chargerVz * dt;
              const hitPillar = PILLARS_9.some(([px0, pz0]) => Math.hypot(bossM.position.x - px0, bossM.position.z - pz0) < 1.65);
              if (hitPillar) {
                chargerDashing = 0; stunT = 3.0; shake = 0.35; spawnVfx(bossM.position.x, 1.0, bossM.position.z, 0xfacc15, 6.0);
                showNote('ชนเสาหิน! STUN 3x DMG!'); tutApi.mark(2);
              }
            } else {
              bYaw = Math.atan2(px - bossM.position.x, pz - bossM.position.z);
              bossM.rotation.y = bYaw;
              windupCd -= dt;
              if (windupCd <= 0) {
                windupCd = 4.2; chargerDashing = 1.25; sfxWarn('RED');
                chargerVx = Math.sin(bYaw) * 11.5; chargerVz = Math.cos(bYaw) * 11.5;
              }
            }
          } else if (stunT <= 0) {
            bYaw += 1.05 * (tier >= 2 ? 0.65 : 1) * dt;
            bossM.position.set(Math.sin(now * 0.0008) * 3.0, 0, Math.cos(now * 0.0007) * 3.0 - 1.5);
            bossM.rotation.y = bYaw;
          }
          if (medicDrone && medicDrone.visible) {
            medicDrone.position.set(bossM.position.x + Math.cos(now * 0.002) * 3.2, 2.2, bossM.position.z + Math.sin(now * 0.002) * 3.2);
            medicDrone.rotation.y += 2 * dt;
          }
          bCore.rotation.y += 2.2 * dt;
          if (id === 10 && phase >= 2 && !shielded && stunT <= 0 && Math.random() < 0.006) shielded = true;

          if (act.burst && charge >= 100 && id === 10) {
            charge -= 100; shielded = false; bossHp = Math.max(1, bossHp - (stunT > 0 ? 64 : 46)); stagger = Math.min(100, stagger + 44); shake = 0.4;
            spawnVfx(bossM.position.x, 1.0, bossM.position.z, 0xf59e0b, 7.5);
            tutApi.mark(2);
          }

          if (act.atk) {
            if (id === 2) {
              const podDmg = overchargeT > 0 ? 2 : 1;
              const openPods = skyPods.filter((p) => p.alive);
              if (openPods.length > 0) {
                const target = openPods.reduce((best, p) => Math.abs(p.m.position.x - px) < Math.abs(best.m.position.x - px) ? p : best, openPods[0]);
                if (target.shielded && tier < 5) {
                  showNote('เสาติดโล่ฟ้า! 0 DMG'); spawnVfx(target.m.position.x, target.m.position.y, target.m.position.z, 0x38bdf8, 2.2);
                } else {
                  target.hp -= podDmg; spawnVfx(target.m.position.x, target.m.position.y, target.m.position.z, 0xf97316, 3.5);
                  if (target.hp <= 0) { target.alive = false; target.m.visible = false; showNote('ทำลายเสาส้มแล้ว!'); }
                }
                tutApi.mark(0);
              } else {
                bossHp = Math.max(0, bossHp - podDmg);
                spawnVfx(bossM.position.x, 1.1, bossM.position.z, 0x22c55e, 4.2); tutApi.mark(0);
              }
            } else if (id === 6) {
              if (py < 0.75 && tier < 5) {
                showNote('ต้องขึ้นแท่นสูงก่อน! (0 DMG)');
              } else {
                const aliveCry = spireCrystals.filter((c) => c.alive);
                if (aliveCry.length > 0) {
                  const targetIdx = nextCrystal;
                  const target = spireCrystals[targetIdx];
                  let best = targetIdx;
                  spireCrystals.forEach((c, idx) => {
                    if (c.alive && Math.hypot(c.g.position.x - px, c.g.position.z - pz) < Math.hypot(spireCrystals[best].g.position.x - px, spireCrystals[best].g.position.z - pz)) best = idx;
                  });
                  if (best !== nextCrystal && Math.hypot(spireCrystals[best].g.position.x - px, spireCrystals[best].g.position.z - pz) < Math.hypot(target.g.position.x - px, target.g.position.z - pz) - 1.5 && tier < 5) {
                    nextCrystal = 0; spireCrystals.forEach((c) => { c.alive = true; c.hp = 2; c.g.visible = true; });
                    showNote('ยิงผิดลำดับ! รีเซ็ตกลับ #1');
                  } else {
                    target.hp -= 1; spawnVfx(target.g.position.x, target.g.position.y, target.g.position.z, 0xfacc15, 3.2);
                    if (target.hp <= 0) {
                      target.alive = false; target.g.visible = false; nextCrystal += 1;
                      showNote('พังคริสตัล #' + (targetIdx + 1) + '!'); tutApi.mark(1);
                    }
                  }
                } else {
                  bossHp = Math.max(0, bossHp - 2);
                  spawnVfx(bossM.position.x, 1.1, bossM.position.z, 0x22c55e, 4.2); tutApi.mark(1);
                }
              }
            } else {
              const d = Math.hypot(px - bossM.position.x, pz - bossM.position.z);
              if (medicHp > 0 && id === 9) {
                medicHp = Math.max(0, medicHp - 18);
                spawnVfx(medicDrone.position.x, 1.5, medicDrone.position.z, 0x22c55e, 3.5);
                if (medicHp <= 0) { medicDrone.visible = false; showNote('ทำลาย Medic แล้ว! โจมตีบอสได้!'); }
                tutApi.mark(1);
              } else if (d < 4.3 || id === 9) {
                let dmg = 16;
                if (id === 4 && d < 4.5) {
                  const fwdX = Math.sin(bYaw), fwdZ = Math.cos(bYaw);
                  const dot = ((px - bossM.position.x) / (d || 1)) * fwdX + ((pz - bossM.position.z) / (d || 1)) * fwdZ;
                  if (dot < -0.22) { dmg = 50; tutApi.mark(1); showNote('-50 BACK CORE!'); }
                  else if (tier >= 5) dmg = 12;
                  else { dmg = 0; showNote('ด้านหน้าอมตะ! (0 DMG)'); }
                } else if (id === 9) {
                  if (medicHp > 0 && tier < 5) { dmg = 0; showNote('สอยโดรน Medic เขียวก่อน! (0 DMG)'); }
                  else if (wave === 3 && stunT <= 0 && tier < 5) {
                    const fwdX = Math.sin(bYaw), fwdZ = Math.cos(bYaw);
                    const dot = ((px - bossM.position.x) / (d || 1)) * fwdX + ((pz - bossM.position.z) / (d || 1)) * fwdZ;
                    if (dot > 0) { dmg = 0; showNote('Charger ด้านหน้าอมตะ! ล่อชนเสาหิน!'); }
                    else dmg = 14;
                  } else dmg = stunT > 0 ? 48 : 22;
                  tutApi.mark(1);
                } else if (id === 10) {
                  if (shielded && tier < 5) { dmg = 0; showNote('โล่อมตะ! ใช้ Burst (U) พังโล่!'); }
                  else dmg = stunT > 0 ? 28 : 16;
                }
                if (dmg > 0) {
                  if (id === 10 && !tutApi.get() && bossHp - dmg <= 15) {
                    bossHp = 1; clashActive = true; clashEl.classList.remove('hidden'); atkBtn.textContent = 'LIMIT BREAK! (J)';
                  } else {
                    bossHp = Math.max(0, bossHp - dmg);
                  }
                  charge = Math.min(200, charge + (tier >= 3 ? 26 : 18));
                  stagger = Math.min(100, stagger + 12);
                  spawnVfx(bossM.position.x, 0.9, bossM.position.z, 0x38bdf8, 4.0);
                  if (stagger >= 100 && stunT <= 0 && id !== 4) { stunT = 2.8; shielded = false; stagger = 0; }
                }
              }
            }
            if (bossHp <= 0) {
              if (id === 9 && wave < 3) {
                wave += 1; hp = Math.min(maxHp, hp + 30);
                bossHp = wave === 2 ? 170 : 220; bossMax = bossHp;
                medicHp = 50; if (medicDrone) medicDrone.visible = true;
                showNote('WAVE ' + wave + '! (+30 HP) · ระวังโดรน Medic เขียว!');
                spawnVfx(bossM.position.x, 1.0, bossM.position.z, 0x22c55e, 6.5);
              } else if (tutApi.get()) {
                bossHp = bossMax; hp = maxHp; tutApi.mark(2); spawnVfx(bossM.position.x, 1.0, bossM.position.z, 0x22c55e, 7.0);
              } else {
                act.guard = false; act.guardTouch = false;
                playing = false; stopBgm(); ov.classList.remove('hidden'); ov.querySelector('#ov-msg3d').textContent = 'ผ่านด่านที่ ' + id + ' แล้ว!'; triggerWin();
              }
            }
          }

          ringCd -= dt;
          if (ringCd <= 0.6 && !ringActive && stunT <= 0) { if (!ringWarned) { ringWarned = true; sfxWarn('RED'); } } else ringWarned = false;
          if (ringCd <= 0 && !ringActive && stunT <= 0) { ringWarned = false; ringActive = true; ringR = 1.2; ringHit = false; ringCd = phase === 3 ? 3.2 : 4.5; }
          if (ringActive) {
            ringR += (phase === 3 ? 8.0 : 6.4) * dt;
            if (!ringHit && Math.abs(Math.hypot(px - bossM.position.x, pz - bossM.position.z) - ringR) < 0.78 && py < 0.9 && invuln <= 0) {
              ringHit = true; hp = Math.max(0, hp - (tier >= 2 ? 14 : 20)); invuln = 0.45; shake = 0.25;
            }
            if (ringR > 12.6) { ringActive = false; if (!ringHit && (id === 4 || id === 9)) tutApi.mark(2); }
          }

          if (id === 10 && phase >= 2 && stunT <= 0) {
            if (meteorWarn > 0) {
              meteorWarn -= dt;
              if (meteorWarn <= 0) {
                shake = 0.4; spawnVfx(mx, 0.2, mz, 0xef4444, 6.2);
                if (Math.hypot(px - mx, pz - mz) < 2.6 && invuln <= 0) { hp = Math.max(0, hp - (tier >= 2 ? 20 : 30)); invuln = 0.55; }
              }
            } else {
              meteorT -= dt;
              if (meteorT <= 0) { mx = px; mz = pz; meteorWarn = 1.35; meteorT = phase === 3 ? 4.0 : 5.5; sfxWarn('RED'); }
            }
          }

          shootT -= dt;
          if (shootT <= 0.48 && stunT <= 0) { if (!shootWarned) { shootWarned = true; sfxWarn('SHOT'); } }
          if (shootT <= 0 && stunT <= 0) {
            shootWarned = false;
            shootT = (tier >= 3 ? 1.7 : 1.15) * (phase === 3 ? 0.85 : 1);
            const aim = Math.atan2(px - bossM.position.x, pz - bossM.position.z);
            const offs = phase >= 2 ? [-0.28, 0, 0.28] : [0];
            for (const o of offs) {
              const a = aim + o;
              bolts.push({ x: bossM.position.x, z: bossM.position.z, vx: Math.sin(a) * 9.5, vz: Math.cos(a) * 9.5 });
            }
          }
          for (let i = bolts.length - 1; i >= 0; i--) {
            const b = bolts[i]; b.x += b.vx * dt; b.z += b.vz * dt;
            if (Math.hypot(b.x - px, b.z - pz) < 0.88 && invuln <= 0) {
              hp = Math.max(0, hp - ((act.guard || act.guardGraceT > 0) ? 5 : tier >= 2 ? 12 : 17)); invuln = 0.45; bolts.splice(i, 1);
            } else if (Math.hypot(b.x, b.z) > 13) bolts.splice(i, 1);
          }
          if (hp <= 0) {
            if (tutApi.get()) { hp = maxHp; invuln = 1.0; spawnVfx(px, 0.5, pz, 0x38bdf8, 4.0); }
            else { act.guard = false; act.guardTouch = false; playing = false; stopBgm(); ov.classList.remove('hidden'); ov.querySelector('#ov-msg3d').textContent = 'พลังชีวิตหมด ลองใหม่'; }
          }
          act.atk = false; act.dash = false; act.jump = false; act.burst = false;
        }

        if (playing && stunT <= 0 && meteorWarn > 0) bossBeacon.show(mx, 2.5, mz, 0xef4444, 1 - meteorWarn / 1.35);
        else if (playing && stunT <= 0 && (windupLockT > 0 || (ringCd <= 0.6 && !ringActive))) bossBeacon.show(bossM.position.x, 3.2, bossM.position.z, 0xef4444, windupLockT > 0 ? 1 - windupLockT / 1.8 : 1 - ringCd / 0.6);
        else bossBeacon.hide();
        if (playing && stunT <= 0 && shootT <= 0.48) shotBeacon.show(bossM.position.x, 2.8, bossM.position.z, 0x38bdf8, 1 - shootT / 0.48);
        else shotBeacon.hide();

        playerM.position.set(px, py, pz);
        bShield.visible = shielded || (id === 9 && medicHp > 0);
        shockRing.visible = ringActive; if (ringActive) { shockRing.position.set(bossM.position.x, 0.08, bossM.position.z); shockRing.scale.set(ringR, ringR, 1); }
        meteorZone.visible = meteorWarn > 0; if (meteorZone.visible) meteorZone.position.set(mx, 0.06, mz);
        bPool.forEach((m, i) => { if (bolts[i]) { m.visible = true; m.position.set(bolts[i].x, 0.9, bolts[i].z); } else m.visible = false; });

        const sxOff = shake > 0 ? (Math.random() - 0.5) * 0.35 : 0;
        camera.position.set(px + Math.sin(camAngle) * 11.4 + sxOff, 10.2 + py, pz + Math.cos(camAngle) * 11.4);
        camera.lookAt((px + bossM.position.x) * 0.45, 1.1, (pz + bossM.position.z) * 0.45);
        renderer.render(scene, camera);

        if (burstBtn) burstBtn.disabled = charge < 100;
        hud.textContent = (tutApi.get() ? '[TUTORIAL] · ' : '') + 'HP: ' + Math.ceil(hp) + '/' + maxHp + ' · TARGET: ' + Math.ceil(bossHp) + '/' + bossMax +
          (id === 2 ? ' · เสาส้มเหลือ: ' + skyPods.filter((p) => p.alive).length + '/4' + (overchargeT > 0 ? ' · 2x OVERCHARGE' : '') :
           id === 4 && windupLockT > 0 ? ' · LOCKED! อ้อมหลัง!' :
           id === 6 ? ' · คริสตัลถัดไป: #' + Math.min(4, nextCrystal + 1) + (py < 0.75 ? ' (ขึ้นแท่นสูง!)' : '') :
           id === 9 ? ' · WAVE ' + wave + '/3' + (medicHp > 0 ? ' · สอย Medic ก่อน!' : stunT > 0 ? ' · STUN 3x!' : '') :
           id === 10 ? ' · BURST: ' + Math.floor(charge) + '/100' + (shielded ? ' · SHIELDED!' : '') : '') +
          (statusNote ? ' · ' + statusNote : '');
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => {
        crtUi.clear(); cancelAnimationFrame(raf); stopBgm();
        window.removeEventListener('keydown', onKD); window.removeEventListener('keyup', onKU);
        createdTextures.forEach((t) => t.dispose());
        scene.traverse((o) => {
          if (o.isMesh || o.isSprite) {
            if (o.geometry) o.geometry.dispose();
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            mats.forEach((m) => m && m.dispose && m.dispose());
          }
        });
        renderer.dispose();
      };
    }

    document.getElementById('btn-bgm').onclick = () => {
      bgmMuted = !bgmMuted;
      const b = document.getElementById('btn-bgm');
      b.textContent = bgmMuted ? 'เพลง: ปิด' : 'เพลง: เปิด';
      b.className = 'btn' + (bgmMuted ? '' : ' btn-sky');
    };
    document.getElementById('btn-reset').onclick = () => { state = { unlockedStage: 1, answers: {}, assistsUsed: {} }; currentView = 1; persist(); renderView(); };
    document.getElementById('brand-home').onclick = (e) => { e.preventDefault(); currentView = state.unlockedStage; renderView(); };
    document.getElementById('btn-save-json').onclick = () => {
      const savedAt = new Date().toISOString();
      const payload = { app: 'game-outside-game', version: 3, savedAt, unlockedStage: state.unlockedStage, answers: state.answers, assistsUsed: state.assistsUsed || {}, checksum: checksumSave(state.unlockedStage, state.answers, savedAt) };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'take-your-gift-save.json';
      document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
      document.getElementById('save-feedback').textContent = ' · บันทึกไฟล์เซฟแล้ว';
    };
    document.getElementById('btn-load-json').onclick = () => document.getElementById('save-file-input').click();
    document.getElementById('save-file-input').onchange = async (e) => {
      const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
      try {
        const p = JSON.parse(await f.text());
        if (p.app !== 'game-outside-game' || p.version !== 3 || p.checksum !== checksumSave(p.unlockedStage, p.answers || {}, p.savedAt)) {
          document.getElementById('save-feedback').textContent = ' · ไฟล์เซฟไม่ถูกต้อง'; return;
        }
        state = { unlockedStage: p.unlockedStage, answers: p.answers || {}, assistsUsed: p.assistsUsed || {} };
        currentView = state.unlockedStage; persist(); renderView();
        document.getElementById('save-feedback').textContent = ' · โหลดไฟล์เซฟสำเร็จ';
      } catch { document.getElementById('save-feedback').textContent = ' · อ่านไฟล์ไม่สำเร็จ'; }
    };

    renderView();
  </script>
</body>
</html>`;
}
