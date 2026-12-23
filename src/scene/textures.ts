import * as THREE from 'three';
import type { SoilProfile } from '../rusle/model';

/** Deterministic PRNG (Mulberry32) so textures look crisp & reproducible */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shade(rgb: [number, number, number], factor: number): string {
  const r = Math.max(0, Math.min(255, Math.round(rgb[0] * factor)));
  const g = Math.max(0, Math.min(255, Math.round(rgb[1] * factor)));
  const b = Math.max(0, Math.min(255, Math.round(rgb[2] * factor)));
  return `rgb(${r},${g},${b})`;
}

export interface SoilTextureSet {
  topMap: THREE.CanvasTexture;
  topBump: THREE.CanvasTexture;
  topRough: THREE.CanvasTexture;
  sideMap: THREE.CanvasTexture;
  sideBump: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates PBR procedural textures for soil surface (albedo, bump, roughness)
 * and cutaway horizon stratigraphy (O/A/B/C horizons with pebbles & humus).
 */
export function createSoilTextureSet(profile: SoilProfile, maxAnisotropy = 4): SoilTextureSet {
  const rand = mulberry32(profile.id.charCodeAt(0) * 9137 + 42);
  const topRgb = hexToRgb(profile.topColor);
  const subARgb = hexToRgb(profile.subColorA);
  const subBRgb = hexToRgb(profile.subColorB);
  const rockRgb = hexToRgb(profile.bedrockColor);

  // ── 1. Top Surface (512x512) ───────────────────────────────────────────────
  const size = 512;
  const topCanvas = document.createElement('canvas');
  topCanvas.width = size;
  topCanvas.height = size;
  const tctx = topCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  tctx.fillStyle = profile.topColor;
  tctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#e0e0e0';
  rctx.fillRect(0, 0, size, size);

  // Broad organic moisture/color blotches
  for (let i = 0; i < 220; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 14 + rand() * 44;
    const f = 0.8 + rand() * 0.36;
    const grad = tctx.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, shade(topRgb, f));
    grad.addColorStop(1, `rgba(${topRgb[0]},${topRgb[1]},${topRgb[2]},0)`);
    tctx.fillStyle = grad;
    tctx.beginPath();
    tctx.arc(x, y, rad, 0, Math.PI * 2);
    tctx.fill();

    const bv = Math.round(90 + rand() * 80);
    const bgrad = bctx.createRadialGradient(x, y, 0, x, y, rad * 0.8);
    bgrad.addColorStop(0, `rgba(${bv},${bv},${bv},0.35)`);
    bgrad.addColorStop(1, 'rgba(128,128,128,0)');
    bctx.fillStyle = bgrad;
    bctx.beginPath();
    bctx.arc(x, y, rad * 0.8, 0, Math.PI * 2);
    bctx.fill();
  }

  // Fine granular soil crumbs & small pebbles
  for (let i = 0; i < 5500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.7 + rand() * 2.8;
    const f = 0.58 + rand() * 0.68;
    tctx.fillStyle = shade(topRgb, f);
    tctx.beginPath();
    tctx.arc(x, y, r, 0, Math.PI * 2);
    tctx.fill();

    const bv = Math.round(50 + rand() * 195);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x - r * 0.5, y - r * 0.5, r, r);
  }

  // Subtle mineral flecks / sand grains
  for (let i = 0; i < 850; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 1.9;
    const bright = rand() > 0.35 ? 1.38 : 0.45;
    tctx.fillStyle = shade(rockRgb, bright);
    tctx.fillRect(x, y, r, r);

    const rv = rand() > 0.5 ? 165 : 235;
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, r * 1.5, r * 1.5);
  }

  // Downslope fine flow micro-striations
  tctx.globalAlpha = 0.14;
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const h = 24 + rand() * 75;
    tctx.fillStyle = shade(topRgb, 0.55);
    tctx.fillRect(x, y, 1 + rand() * 2.2, h);
    bctx.fillStyle = '#404040';
    bctx.fillRect(x, y, 1.5, h);
  }
  tctx.globalAlpha = 1;

  // ── 2. Cutaway Stratigraphy Side (512x256) ─────────────────────────────────
  const sw = 512;
  const sh = 256;
  const sideCanvas = document.createElement('canvas');
  sideCanvas.width = sw;
  sideCanvas.height = sh;
  const sctx = sideCanvas.getContext('2d')!;

  const sideBumpCanvas = document.createElement('canvas');
  sideBumpCanvas.width = sw;
  sideBumpCanvas.height = sh;
  const sbctx = sideBumpCanvas.getContext('2d')!;
  sbctx.fillStyle = '#808080';
  sbctx.fillRect(0, 0, sw, sh);

  // Horizon layers from top to bottom
  const horizonGrad = sctx.createLinearGradient(0, 0, 0, sh);
  horizonGrad.addColorStop(0.0, shade(topRgb, 0.65)); // O-horizon humus lip
  horizonGrad.addColorStop(0.11, profile.topColor);    // A-horizon topsoil
  horizonGrad.addColorStop(0.32, shade(topRgb, 0.9));
  horizonGrad.addColorStop(0.38, profile.subColorA);   // B-horizon subsoil
  horizonGrad.addColorStop(0.68, profile.subColorB);
  horizonGrad.addColorStop(0.77, shade(rockRgb, 0.92)); // C-horizon weathered rock
  horizonGrad.addColorStop(1.0, shade(rockRgb, 0.68));
  sctx.fillStyle = horizonGrad;
  sctx.fillRect(0, 0, sw, sh);

  // Subtle wavy horizon bands
  const bandDefs = [
    { y: 30, amp: 4, color: shade(topRgb, 0.6), h: 12 },
    { y: 88, amp: 8, color: shade(subARgb, 0.82), h: 18 },
    { y: 186, amp: 9, color: shade(rockRgb, 0.82), h: 20 },
  ];
  for (const band of bandDefs) {
    sctx.fillStyle = band.color;
    sctx.globalAlpha = 0.25;
    sctx.beginPath();
    sctx.moveTo(0, band.y);
    for (let x = 0; x <= sw; x += 16) {
      const wave = Math.sin(x * 0.032 + band.y) * band.amp + (rand() - 0.5) * 4;
      sctx.lineTo(x, band.y + wave);
    }
    sctx.lineTo(sw, band.y + band.h);
    sctx.lineTo(0, band.y + band.h);
    sctx.closePath();
    sctx.fill();
  }
  sctx.globalAlpha = 1;

  // Granular soil texture across horizons
  for (let i = 0; i < 4200; i++) {
    const x = rand() * sw;
    const y = rand() * sh;
    const r = 0.7 + rand() * 2.4;
    const base =
      y < 85 ? topRgb : y < 180 ? (rand() > 0.4 ? subARgb : subBRgb) : rockRgb;
    sctx.fillStyle = shade(base, 0.6 + rand() * 0.65);
    sctx.fillRect(x, y, r, r);

    const bv = Math.round(70 + rand() * 140);
    sbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    sbctx.fillRect(x, y, r, r);
  }

  // Embedded pebbles & weathered rock fragments in B and C horizons
  for (let i = 0; i < 110; i++) {
    const x = rand() * sw;
    const inBedrock = rand() > 0.35;
    const y = inBedrock ? 175 + rand() * 75 : 55 + rand() * 120;
    const rx = inBedrock ? 5 + rand() * 16 : 2 + rand() * 6;
    const ry = rx * (0.45 + rand() * 0.35);
    const angle = (rand() - 0.5) * 0.6;
    sctx.save();
    sctx.translate(x, y);
    sctx.rotate(angle);
    sctx.fillStyle = shade(rockRgb, 0.72 + rand() * 0.58);
    sctx.beginPath();
    sctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    sctx.fill();
    sctx.restore();

    sbctx.save();
    sbctx.translate(x, y);
    sbctx.rotate(angle);
    sbctx.fillStyle = '#cfcfcf';
    sbctx.beginPath();
    sbctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    sbctx.fill();
    sbctx.restore();
  }

  // Fine hairline vertical horizon cracks (more natural cross-section)
  sctx.strokeStyle = 'rgba(20,15,12,0.22)';
  for (let i = 0; i < 24; i++) {
    let x = rand() * sw;
    let y = 10 + rand() * 90;
    sctx.lineWidth = 0.8 + rand() * 1.1;
    sctx.beginPath();
    sctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 14;
      y += 10 + rand() * 18;
      sctx.lineTo(x, y);
    }
    sctx.stroke();
  }

  // Subtle horizon reference labels on extreme edge (faint engraved look)
  sctx.font = '600 10px Inter, sans-serif';
  sctx.fillStyle = 'rgba(255,255,255,0.42)';
  sctx.fillText('A — TOPSOIL', 10, 44);
  sctx.fillText('B — SUBSOIL', 10, 128);
  sctx.fillText('C — BEDROCK', 10, 224);

  const configure = (canvas: HTMLCanvasElement, isColor: boolean, repeatX = 1, repeatY = 1) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAnisotropy;
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    return tex;
  };

  const topMap = configure(topCanvas, true, 1, 1.4);
  const topBump = configure(bumpCanvas, false, 1, 1.4);
  const topRough = configure(roughCanvas, false, 1, 1.4);
  const sideMap = configure(sideCanvas, true, 1, 1);
  sideMap.wrapT = THREE.ClampToEdgeWrapping;
  const sideBump = configure(sideBumpCanvas, false, 1, 1);
  sideBump.wrapT = THREE.ClampToEdgeWrapping;

  return {
    topMap,
    topBump,
    topRough,
    sideMap,
    sideBump,
    dispose: () => {
      topMap.dispose();
      topBump.dispose();
      topRough.dispose();
      sideMap.dispose();
      sideBump.dispose();
    },
  };
}

/** Soft radial dot texture for splash particles & mist */
export function createSoftDotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Subtle brushed lab slate / timber base texture */
export function createPlinthTexture(darkMode: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const rand = mulberry32(darkMode ? 881 : 337);

  ctx.fillStyle = darkMode ? '#1b2430' : '#d8dee6';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural stone/concrete speckle
  for (let i = 0; i < 6500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const alpha = 0.02 + rand() * 0.05;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Faint laboratory grid lines
  ctx.strokeStyle = darkMode ? 'rgba(148,163,184,0.08)' : 'rgba(30,58,95,0.08)';
  ctx.lineWidth = 1;
  for (let p = 0; p <= 512; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp acrylic tank tick-marks (0 to 50 t/ha scale)
 */
export function createTankScaleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 192);

  ctx.strokeStyle = 'rgba(255,255,255,0.78)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';

  const maxTicks = 5;
  for (let i = 1; i <= maxTicks; i++) {
    const y = 176 - (i / maxTicks) * 144;
    ctx.lineWidth = i % 2 === 0 ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(i === maxTicks ? 48 : 34, y);
    ctx.stroke();
  }

  ctx.font = '600 11px Inter, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('SEDIMENT', 14, 18);
  ctx.fillText('CATCH', 14, 32);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Dynamic front plinth nameplate CanvasTexture showing plot role, preset, C, A, and Δ%.
 */
export function createNameplateCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { canvas, ctx, texture };
}

export function drawNameplate(
  ctx: CanvasRenderingContext2D,
  texture: THREE.CanvasTexture,
  data: {
    roleLabel: string;
    presetName: string;
    cValue: number;
    annualLoss: number;
    percentDelta: number | null;
    accentColor: string;
    darkMode: boolean;
  }
) {
  const w = 640;
  const h = 160;
  ctx.clearRect(0, 0, w, h);

  // Clean slate card background
  ctx.fillStyle = data.darkMode ? '#0f172a' : '#f8fafc';
  ctx.beginPath();
  ctx.roundRect(6, 6, w - 12, h - 12, 16);
  ctx.fill();

  // Accent bar on left
  ctx.fillStyle = data.accentColor;
  ctx.beginPath();
  ctx.roundRect(6, 6, 16, h - 12, [16, 0, 0, 16]);
  ctx.fill();

  // Border
  ctx.strokeStyle = data.darkMode ? 'rgba(148,163,184,0.35)' : 'rgba(15,23,42,0.16)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(6, 6, w - 12, h - 12, 16);
  ctx.stroke();

  // Role eyebrow
  ctx.fillStyle = data.darkMode ? '#94a3b8' : '#475569';
  ctx.font = '700 20px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${data.roleLabel.toUpperCase()}  ·  C = ${data.cValue.toFixed(2)}`, 40, 44);

  // Preset name
  ctx.fillStyle = data.darkMode ? '#f1f5f9' : '#0f172a';
  ctx.font = '700 34px "Space Grotesk", Inter, sans-serif';
  const name = data.presetName.length > 18 ? `${data.presetName.slice(0, 17)}…` : data.presetName;
  ctx.fillText(name, 40, 92);

  // Right-side big soil loss value
  ctx.textAlign = 'right';
  ctx.fillStyle = data.accentColor;
  ctx.font = '700 46px "JetBrains Mono", monospace';
  const aText = data.annualLoss >= 100 ? data.annualLoss.toFixed(0) : data.annualLoss.toFixed(2);
  ctx.fillText(aText, w - 34, 80);

  ctx.fillStyle = data.darkMode ? '#cbd5e1' : '#334155';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText('t / ha / yr', w - 34, 108);

  // Reduction badge
  ctx.textAlign = 'left';
  if (data.percentDelta === null) {
    ctx.fillStyle = data.darkMode ? '#94a3b8' : '#64748b';
    ctx.font = '600 20px Inter, sans-serif';
    ctx.fillText('Reference baseline (fixed R, K, LS, P)', 40, 132);
  } else {
    const absPct = Math.abs(data.percentDelta).toFixed(1);
    const isReduction = data.percentDelta < -0.05;
    const isIncrease = data.percentDelta > 0.05;
    ctx.fillStyle = isReduction ? '#16a34a' : isIncrease ? '#dc2626' : '#64748b';
    ctx.font = '700 22px Inter, sans-serif';
    const label = isReduction
      ? `▼ ${absPct}% lower vs Baseline`
      : isIncrease
        ? `▲ ${absPct}% higher vs Baseline`
        : '═ Same as Baseline (0.0%)';
    ctx.fillText(label, 40, 132);
  }

  texture.needsUpdate = true;
}
