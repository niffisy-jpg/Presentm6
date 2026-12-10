export interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface ShockwaveRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

let cachedSteelTile: HTMLCanvasElement | null = null;
let cachedHazardTile: HTMLCanvasElement | null = null;

function getSteelTile(): HTMLCanvasElement {
  if (cachedSteelTile) return cachedSteelTile;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#09101C';
  g.fillRect(0, 0, 64, 64);

  // Subtle brushed armor gradient
  const grad = g.createLinearGradient(0, 0, 64, 64);
  grad.addColorStop(0, 'rgba(30, 41, 59, 0.45)');
  grad.addColorStop(0.5, 'rgba(15, 23, 42, 0.15)');
  grad.addColorStop(1, 'rgba(51, 65, 85, 0.35)');
  g.fillStyle = grad;
  g.fillRect(2, 2, 60, 60);

  // Bevel seams
  g.strokeStyle = 'rgba(148, 163, 184, 0.13)';
  g.lineWidth = 1;
  g.strokeRect(1.5, 1.5, 61, 61);
  g.beginPath();
  g.moveTo(0, 32);
  g.lineTo(64, 32);
  g.moveTo(32, 0);
  g.lineTo(32, 64);
  g.stroke();

  // Corner rivets
  g.fillStyle = 'rgba(226, 232, 240, 0.2)';
  for (const rx of [6, 26, 38, 58]) {
    for (const ry of [6, 26, 38, 58]) {
      g.fillRect(rx, ry, 2, 2);
    }
  }
  cachedSteelTile = c;
  return c;
}

export function getHazardStripePattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (!cachedHazardTile) {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const g = c.getContext('2d')!;
    g.fillStyle = '#0F172A';
    g.fillRect(0, 0, 24, 24);
    g.fillStyle = 'rgba(245, 158, 11, 0.42)';
    g.beginPath();
    g.moveTo(0, 24);
    g.lineTo(12, 0);
    g.lineTo(20, 0);
    g.lineTo(8, 24);
    g.closePath();
    g.fill();
    cachedHazardTile = c;
  }
  return ctx.createPattern(cachedHazardTile, 'repeat');
}

/** Atmospheric cyber-coliseum backdrop with textured steel panels, volumetric light shafts & monoliths */
export function drawCyberBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  nowMs: number,
  accentHex: string,
  flashTint?: string,
): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#04070D');
  sky.addColorStop(0.55, '#09111F');
  sky.addColorStop(1, '#0F172A');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Subtle repeating brushed-armor texture overlay
  const pat = ctx.createPattern(getSteelTile(), 'repeat');
  if (pat) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Diagonal volumetric spotlights
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let b = 0; b < 3; b++) {
    const bx = w * (0.2 + b * 0.3) + Math.sin(nowMs * 0.0008 + b * 2) * 28;
    const beam = ctx.createLinearGradient(bx, 0, bx - 40, h);
    beam.addColorStop(0, accentHex);
    beam.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.065;
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(bx - 30, 0);
    ctx.lineTo(bx + 30, 0);
    ctx.lineTo(bx - 80, h);
    ctx.lineTo(bx - 160, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Studio spotlight halo
  const spot = ctx.createRadialGradient(w * 0.5, h * 0.38, 16, w * 0.5, h * 0.42, w * 0.62);
  spot.addColorStop(0, accentHex);
  spot.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Far & mid-ground architectural cyber towers
  for (let i = 0; i < 10; i++) {
    const px = 18 + i * 74;
    const ph = 85 + ((i * 59) % 125);
    const towerGrad = ctx.createLinearGradient(px, h - ph - 32, px + 36, h - 32);
    towerGrad.addColorStop(0, '#131F35');
    towerGrad.addColorStop(1, '#0A1220');
    ctx.fillStyle = towerGrad;
    ctx.fillRect(px, h - ph - 32, 36, ph);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.strokeRect(px, h - ph - 32, 36, ph);

    // Lit neon strips on monoliths
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(px + 6, h - ph - 20, 4, ph - 26);
    ctx.fillRect(px + 14, h - ph - 10, 14, 3);
    ctx.globalAlpha = 1;
  }

  // Drifting ambient embers
  ctx.save();
  for (let i = 0; i < 22; i++) {
    const sx = ((i * 97 + nowMs * 0.018 * (0.6 + (i % 3) * 0.25)) % (w + 40)) - 20;
    const sy = h - ((i * 61 + nowMs * 0.025 * (0.5 + (i % 4) * 0.2)) % h);
    ctx.globalAlpha = 0.24 + Math.sin(nowMs * 0.003 + i) * 0.14;
    ctx.fillStyle = i % 3 === 0 ? accentHex : i % 2 === 0 ? '#38BDF8' : '#F59E0B';
    ctx.beginPath();
    ctx.arc(sx, sy, (i % 2) + 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (flashTint) {
    ctx.fillStyle = flashTint;
    ctx.fillRect(0, 0, w, h);
  }
}

/** Soft luminous orb with additive halo */
export function drawGlowOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  coreColor: string,
  haloColor: string,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 2.5);
  g.addColorStop(0, haloColor);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = coreColor;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
}

/** Expanding shockwave ring effect */
export function updateAndDrawShockwaves(
  ctx: CanvasRenderingContext2D,
  rings: ShockwaveRing[],
  dt: number,
): ShockwaveRing[] {
  const next = rings.filter((rw) => rw.life > 0);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const rw of next) {
    rw.life -= dt;
    const t = 1 - Math.max(0, rw.life) / rw.maxLife;
    const rad = rw.r + (rw.maxR - rw.r) * t;
    ctx.globalAlpha = Math.max(0, (1 - t) * 0.85);
    ctx.strokeStyle = rw.color;
    ctx.lineWidth = Math.max(1.5, 6 * (1 - t));
    ctx.beginPath();
    ctx.arc(rw.x, rw.y, rad, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  return next;
}

/** Multi-layer glowing energy slash arc */
export function drawSlashArc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  color: string,
  width = 8,
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = width * 2.2;
  ctx.beginPath();
  ctx.arc(x, y, radius, startAngle, endAngle);
  ctx.stroke();

  ctx.globalAlpha = 0.95;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, radius, startAngle, endAngle);
  ctx.stroke();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(2, width * 0.38);
  ctx.beginPath();
  ctx.arc(x, y, radius, startAngle, endAngle);
  ctx.stroke();
  ctx.restore();
}

/** Side-view articulated striker knight sprite pivoted at feet (x, y) */
export function drawSideHero(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    facing: number;
    nowMs: number;
    moving: boolean;
    guardActive: boolean;
    guardBroken: boolean;
    counterBuff: boolean;
    atkAnim: number;
    dashTimer: number;
  },
): void {
  const { x, y, facing, nowMs, moving, guardActive, guardBroken, counterBuff, atkAnim, dashTimer } = opts;
  ctx.save();
  ctx.translate(x, y);

  // Dash ghost aura
  if (dashTimer > 0) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.roundRect(-facing * 26 - 10, -48, 20, 44, 6);
    ctx.fill();
    ctx.restore();
  }

  // Contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.52)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 20, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const stride = moving ? Math.sin(nowMs * 0.018) * 6 : 0;
  const lean = dashTimer > 0 ? facing * 0.28 : moving ? facing * 0.09 : 0;
  ctx.rotate(lean);

  // Flowing multi-segment energy cape
  const scarfWave = Math.sin(nowMs * 0.013) * 6;
  ctx.fillStyle = counterBuff ? '#FACC15' : '#0284C7';
  ctx.beginPath();
  ctx.moveTo(-facing * 6, -40);
  ctx.quadraticCurveTo(-facing * 28, -42 + scarfWave, -facing * 36, -24 + scarfWave);
  ctx.lineTo(-facing * 18, -18 + scarfWave * 0.5);
  ctx.closePath();
  ctx.fill();

  // Jetpack thrusters
  ctx.fillStyle = '#334155';
  ctx.fillRect(-facing * 14, -40, 8, 18);
  if (dashTimer > 0 || moving) {
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(-facing * 12, -22);
    ctx.lineTo(-facing * 22, -16);
    ctx.lineTo(-facing * 8, -16);
    ctx.closePath();
    ctx.fill();
  }

  // Greaves & boots
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(-10 + stride * 0.5, -18, 8, 18);
  ctx.fillRect(2 - stride * 0.5, -18, 8, 18);
  ctx.fillStyle = '#64748B';
  ctx.fillRect(-10 + stride * 0.5, -12, 8, 3);
  ctx.fillRect(2 - stride * 0.5, -12, 8, 3);

  // Armored torso + chest reactor
  const bodyGrad = ctx.createLinearGradient(-13, -46, 13, -15);
  bodyGrad.addColorStop(0, guardBroken ? '#991B1B' : counterBuff ? '#FACC15' : '#22C55E');
  bodyGrad.addColorStop(1, guardBroken ? '#450A0A' : counterBuff ? '#A16207' : '#0F766E');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(-13, -45, 26, 30, 5);
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Glowing reactor core on chest
  ctx.fillStyle = counterBuff ? '#FEF08A' : '#38BDF8';
  ctx.beginPath();
  ctx.arc(facing * 4, -33, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Pauldron plate
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.roundRect(-facing * 6 - 7, -47, 14, 10, 3);
  ctx.fill();
  ctx.strokeStyle = counterBuff ? '#FACC15' : '#38BDF8';
  ctx.stroke();

  // Helmet, horn crest & visor
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(-11, -60, 22, 16, 5);
  ctx.fill();
  ctx.strokeStyle = '#64748B';
  ctx.stroke();
  ctx.fillStyle = counterBuff ? '#FACC15' : '#38BDF8';
  ctx.beginPath();
  ctx.moveTo(facing * 2, -60);
  ctx.lineTo(facing * 12, -68);
  ctx.lineTo(facing * 8, -58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = counterBuff ? '#FDE047' : '#38BDF8';
  ctx.fillRect(facing > 0 ? 1 : -10, -55, 9, 5);

  // Articulated arm & textured energy blade
  ctx.save();
  ctx.translate(facing * 11, -31);
  const swRot = atkAnim > 0 ? facing * (1.25 - atkAnim * 12.5) : facing * -0.38;
  ctx.rotate(swRot);
  ctx.fillStyle = '#475569';
  ctx.fillRect(-7, -5, 14, 5);
  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.moveTo(-3, -5);
  ctx.lineTo(-2.5, -42);
  ctx.lineTo(0, -48);
  ctx.lineTo(2.5, -42);
  ctx.lineTo(3, -5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = counterBuff ? '#FACC15' : '#38BDF8';
  ctx.fillRect(-1.2, -41, 2.4, 34);
  ctx.restore();

  // Energy guard shield arc
  if (guardActive) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(facing * 14, -30, 31, facing > 0 ? -1.15 : Math.PI - 1.15, facing > 0 ? 1.15 : Math.PI + 1.15);
    ctx.stroke();
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  // Slash arc VFX
  if (atkAnim > 0) {
    drawSlashArc(
      ctx,
      facing * 18,
      -31,
      54,
      facing > 0 ? -1.05 : Math.PI - 1.05,
      facing > 0 ? 1.05 : Math.PI + 1.05,
      counterBuff ? '#FACC15' : '#34D399',
      8,
    );
  }

  ctx.restore();
}

/** Articulated Stage 1 Iron Bastion armored boss pivoted at ground y */
export function drawBastionBoss(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    facing: number;
    nowMs: number;
    staggered: boolean;
    enraged: boolean;
    hitFlash: boolean;
    attackKind: 'NONE' | 'SLASH' | 'SLAM' | 'WAVE';
    attackProgress: number;
  },
): void {
  const { x, y, facing, nowMs, staggered, enraged, hitFlash, attackKind, attackProgress } = opts;
  ctx.save();
  ctx.translate(x, y);

  // Heavy ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.58)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 38, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  const hover = staggered ? Math.sin(nowMs * 0.03) * 2 : Math.sin(nowMs * 0.005) * 2;
  ctx.translate(0, hover);

  // Heavy articulated armored legs
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(-24, -26, 15, 26);
  ctx.fillRect(9, -26, 15, 26);
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-24, -26, 15, 26);
  ctx.strokeRect(9, -26, 15, 26);

  // Main fortress torso with metallic plating gradient
  const hull = ctx.createLinearGradient(-32, -96, 32, -22);
  hull.addColorStop(0, hitFlash ? '#FFFFFF' : staggered ? '#B45309' : enraged ? '#991B1B' : '#334155');
  hull.addColorStop(0.55, hitFlash ? '#FDE047' : enraged ? '#450A0A' : '#1E293B');
  hull.addColorStop(1, '#0F172A');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.roundRect(-32, -96, 64, 72, 9);
  ctx.fill();
  ctx.strokeStyle = enraged ? '#EF4444' : '#94A3B8';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Chest turbine reactor core
  ctx.fillStyle = staggered ? '#FACC15' : enraged ? '#EF4444' : '#F59E0B';
  ctx.beginPath();
  ctx.arc(0, -64, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, -64, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Giant shoulder pauldrons with hazard ribs
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.roundRect(-42, -98, 20, 26, 5);
  ctx.roundRect(22, -98, 20, 26, 5);
  ctx.fill();
  ctx.strokeStyle = enraged ? '#F87171' : '#F59E0B';
  ctx.stroke();

  // Horned Dreadnought helm & glowing visor
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(-16, -114, 32, 22, 6);
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(-14, -108);
  ctx.lineTo(-26, -124);
  ctx.lineTo(-6, -112);
  ctx.moveTo(14, -108);
  ctx.lineTo(26, -124);
  ctx.lineTo(6, -112);
  ctx.fill();
  ctx.fillStyle = staggered ? '#FACC15' : enraged ? '#EF4444' : '#F97316';
  ctx.fillRect(facing > 0 ? 0 : -12, -106, 12, 5);

  // Heavy cleaver / war-blade arm
  ctx.save();
  ctx.translate(facing * 32, -68);
  let armAngle = facing * 0.25;
  if (attackKind === 'SLASH') {
    armAngle = facing * (-1.3 + attackProgress * 2.1);
  } else if (attackKind === 'SLAM') {
    armAngle = facing * (-1.8 + Math.min(1, attackProgress * 1.4) * 1.5);
  }
  ctx.rotate(armAngle);
  ctx.fillStyle = '#475569';
  ctx.fillRect(-5, -60, 10, 62);
  ctx.fillStyle = enraged ? '#F87171' : '#FBBF24';
  ctx.fillRect(facing > 0 ? 3 : -6, -58, 3, 52);
  ctx.restore();

  ctx.restore();
}

/** Detailed Top-Down Striker Mech for 2D Arena Stages (3, 5, 7) */
export function drawTopDownHero(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    aimAngle: number;
    primaryHex: string;
    visorHex: string;
    nowMs: number;
    dashActive?: boolean;
    shieldRing?: boolean;
  },
): void {
  const { x, y, aimAngle, primaryHex, visorHex, nowMs, dashActive, shieldRing } = opts;
  ctx.save();
  ctx.translate(x, y);

  if (shieldRing) {
    ctx.strokeStyle = visorHex;
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(0, 0, 23, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.rotate(aimAngle);

  // Thruster tail flame
  const flameLen = dashActive ? 22 : 10 + Math.sin(nowMs * 0.03) * 3;
  ctx.fillStyle = visorHex;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.moveTo(-10, -4);
  ctx.lineTo(-10 - flameLen, 0);
  ctx.lineTo(-10, 4);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Pauldrons
  ctx.fillStyle = '#0F172A';
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-8, -16, 15, 7, 3);
  ctx.roundRect(-8, 9, 15, 7, 3);
  ctx.fill();
  ctx.stroke();

  // Chassis + glowing crest
  const grad = ctx.createLinearGradient(-11, -11, 12, 11);
  grad.addColorStop(0, primaryHex);
  grad.addColorStop(1, '#0F172A');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Visor & forward energy blade/cannon barrel
  ctx.fillStyle = visorHex;
  ctx.fillRect(5, -5, 6, 10);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(10, -2, 12, 4);
  ctx.fillStyle = visorHex;
  ctx.fillRect(13, -1, 9, 2);

  ctx.restore();
}

export function updateAndDrawPopups(
  ctx: CanvasRenderingContext2D,
  popups: FloatingPopup[],
  dt: number,
): FloatingPopup[] {
  const next = popups.filter((p) => p.life > 0);
  ctx.save();
  ctx.textAlign = 'center';
  for (const p of next) {
    p.y += p.vy * dt;
    p.life -= dt;
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / (p.maxLife * 0.45)));
    ctx.font = 'bold 13px "JetBrains Mono", monospace';
    ctx.fillStyle = '#05080F';
    ctx.fillText(p.text, p.x + 1, p.y + 1);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.restore();
  return next;
}

export function updateAndDrawSparks(
  ctx: CanvasRenderingContext2D,
  sparks: SparkParticle[],
  dt: number,
  gravity = 320,
): SparkParticle[] {
  const next = sparks.filter((s) => s.life > 0);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of next) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += gravity * dt;
    p.life -= dt;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return next;
}

export type TelegraphKind = 'amber' | 'red' | 'cyan';

/** High-contrast 4-point glint star + converging danger ring right before an enemy attack */
export function drawTelegraphSpark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: TelegraphKind,
  progress01: number,
  radius = 34,
): void {
  const p = Math.max(0, Math.min(1, progress01));
  const color =
    kind === 'red' ? '#EF4444' : kind === 'amber' ? '#F59E0B' : '#38BDF8';
  const beamLen = radius * (0.7 + 0.65 * Math.sin(p * Math.PI));
  const ringR = Math.max(8, radius * (1.5 - p * 0.95));

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Soft outer glow
  const g = ctx.createRadialGradient(x, y, 2, x, y, radius * 1.45);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.58;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius * 1.45, 0, Math.PI * 2);
  ctx.fill();

  // Converging timing ring
  ctx.globalAlpha = 0.88;
  ctx.strokeStyle = color;
  ctx.lineWidth = kind === 'red' ? 3 : 2.5;
  ctx.beginPath();
  ctx.arc(x, y, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // Sharp 4-point starburst glint
  ctx.translate(x, y);
  ctx.rotate(p * 0.65);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.94;
  for (let i = 0; i < 2; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -beamLen);
    ctx.lineTo(4.5, 0);
    ctx.lineTo(0, beamLen);
    ctx.lineTo(-4.5, 0);
    ctx.closePath();
    ctx.fill();
  }

  // White hot center
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
