// terrain.js — the chase-camera projector and everything it paints: sky, sun,
// layered ground (sea, coast, fields, forest, city, snow ridge), placed world
// objects, clouds, target rings, the runway and its approach lights.

import { SKY_PALETTES, clamp, hash2, angleDeltaDeg } from './config.js';
import { terrainHeightAt, terrainKindAt, WORLD_OBJECTS, CLOUD_FIELD } from './world.js';

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function mixColour(hexA, hexB, t) {
  const a = hexToRgb(hexA), b = hexToRgb(hexB);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`;
}

export function makeProjector(state, width, height) {
  const p = state.plane;
  const rad = (p.heading * Math.PI) / 180;
  const fwdVec = { x: Math.sin(rad), z: -Math.cos(rad) };
  const rightVec = { x: Math.cos(rad), z: Math.sin(rad) };
  const focal = height * 1.12;
  const cx = width / 2;
  const cy = height * 0.44 + p.pitchDeg * height * 0.0075;
  const camAlt = p.alt + 27;
  const rollRad = (-p.bankDeg * 0.34 * Math.PI) / 180;
  const cosR = Math.cos(rollRad), sinR = Math.sin(rollRad);
  function project(x, z, alt) {
    const dx = x - p.x, dz = z - p.z;
    const fwd = dx * fwdVec.x + dz * fwdVec.z;
    const right = dx * rightVec.x + dz * rightVec.z;
    if (fwd < -70) return null;
    const scale = focal / (fwd + 95);
    let sx = cx + right * scale;
    let sy = cy - (alt - camAlt) * scale;
    const ox = sx - cx, oy = sy - cy;
    sx = cx + ox * cosR - oy * sinR;
    sy = cy + ox * sinR + oy * cosR;
    return { x: sx, y: sy, fwd, right, scale };
  }
  function cameraToWorld(fwd, right) {
    return {
      x: p.x + fwdVec.x * fwd + rightVec.x * right,
      z: p.z + fwdVec.z * fwd + rightVec.z * right,
    };
  }
  return { project, cameraToWorld, focal, cx, cy, horizonY: cy, fwdVec, rightVec, width, height };
}

const SUN_BEARING = { dawn: 96, sunset: 266, night: 148, storm: 210 };
const SUN_ELEVATION = { dawn: 13, sunset: 6, night: 26, storm: 18 };

export function drawSkyAndSun(ctx, state, proj) {
  const pal = SKY_PALETTES[state.mission.sky];
  const { width, height } = proj;
  const grad = ctx.createLinearGradient(0, 0, 0, height * 0.72);
  grad.addColorStop(0, pal.skyTop);
  grad.addColorStop(0.45, pal.skyMid);
  grad.addColorStop(0.78, pal.skyLow);
  grad.addColorStop(1, pal.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  // Base wash below the horizon so the ground grid always has a backdrop.
  ctx.fillStyle = pal.seaDeep;
  ctx.fillRect(0, proj.horizonY, width, height - proj.horizonY);

  if (pal.night > 0.4) drawStars(ctx, state, proj, pal.night);

  const delta = angleDeltaDeg(SUN_BEARING[state.mission.sky], state.plane.heading);
  if (Math.abs(delta) < 85) {
    const sx = proj.cx + Math.tan((delta * Math.PI) / 180) * proj.focal;
    const sy = proj.horizonY - Math.tan((SUN_ELEVATION[state.mission.sky] * Math.PI) / 180) * proj.focal;
    const glowR = height * (state.mission.sky === 'night' ? 0.16 : 0.42);
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowR);
    glow.addColorStop(0, pal.sunGlow);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - glowR, sy - glowR, glowR * 2, glowR * 2);
    ctx.beginPath();
    ctx.arc(sx, sy, height * (state.mission.sky === 'night' ? 0.032 : 0.045), 0, Math.PI * 2);
    ctx.fillStyle = pal.sun;
    ctx.fill();
    if (state.mission.sky === 'night') { // crescent shadow
      ctx.beginPath();
      ctx.arc(sx + height * 0.016, sy - height * 0.008, height * 0.028, 0, Math.PI * 2);
      ctx.fillStyle = pal.skyMid;
      ctx.fill();
    }
  }
  drawDistantRidgeSilhouette(ctx, state, proj, pal);
}

function drawStars(ctx, state, proj, strength) {
  ctx.save();
  for (let i = 0; i < 190; i++) {
    const hx = hash2(i, 7), hy = hash2(i, 13);
    const parallax = ((hx * 2 - state.plane.heading / 180) % 1 + 1) % 1;
    const x = parallax * proj.width;
    const y = hy * proj.height * 0.42;
    const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(state.time * 1.6 + i));
    ctx.globalAlpha = strength * twinkle * (1 - hy * 0.7);
    ctx.fillStyle = '#e8f0ff';
    const r = hash2(i, 29) > 0.92 ? 1.9 : 1.1;
    ctx.fillRect(x, y, r, r);
  }
  ctx.restore();
}

function drawDistantRidgeSilhouette(ctx, state, proj, pal) {
  // Two parallax mountain layers hugging the horizon for depth.
  for (let layer = 0; layer < 2; layer++) {
    const baseY = proj.horizonY + 4 + layer * 10;
    const amp = proj.height * (0.058 - layer * 0.022);
    ctx.beginPath();
    ctx.moveTo(-20, baseY);
    for (let x = -20; x <= proj.width + 20; x += 26) {
      const worldAngle = state.plane.heading + (x / proj.width - 0.5) * 78;
      const n = Math.sin(worldAngle * 0.11 + layer * 2.4) * 0.5
        + Math.sin(worldAngle * 0.031 + layer) * 0.8
        + Math.sin(worldAngle * 0.23) * 0.22;
      const peak = Math.max(0, n) * amp;
      ctx.lineTo(x, baseY - peak);
    }
    ctx.lineTo(proj.width + 20, baseY);
    ctx.closePath();
    ctx.globalAlpha = layer === 0 ? 0.26 : 0.38;
    ctx.fillStyle = layer === 0 ? pal.skyMid : pal.rock;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

const GROUND_ROWS_M = [-60, 0, 45, 105, 185, 290, 425, 600, 820, 1090, 1420, 1840, 2370, 3050, 3920, 5040, 6480, 8340, 10740, 13800, 17200];
const GROUND_SEGMENTS = 46;

export function drawGroundTerrain(ctx, state, proj) {
  const pal = SKY_PALETTES[state.mission.sky];
  const fogRgb = pal.fog;
  for (let row = GROUND_ROWS_M.length - 2; row >= 0; row--) {
    const fwdNear = GROUND_ROWS_M[row], fwdFar = GROUND_ROWS_M[row + 1];
    const halfNear = (fwdNear + 160) * 1.02 + 160;
    const halfFar = (fwdFar + 160) * 1.02 + 160;
    for (let seg = 0; seg < GROUND_SEGMENTS; seg++) {
      const t0 = seg / GROUND_SEGMENTS * 2 - 1;
      const t1 = (seg + 1) / GROUND_SEGMENTS * 2 - 1;
      const corners = [
        [fwdFar, t0 * halfFar], [fwdFar, t1 * halfFar],
        [fwdNear, t1 * halfNear], [fwdNear, t0 * halfNear],
      ];
      const world = corners.map(([f, r]) => proj.cameraToWorld(f, r));
      const midX = (world[0].x + world[2].x) / 2, midZ = (world[0].z + world[2].z) / 2;
      const midH = terrainHeightAt(midX, midZ);
      const kind = terrainKindAt(midX, midZ, midH);
      let colour = pal[kind] || pal.fieldA;
      // Patchwork variation + sea sparkle, from a stable world hash.
      const cellHash = hash2(Math.floor(midX / 300), Math.floor(midZ / 300));
      if (kind.startsWith('field') || kind === 'forest') {
        colour = mixColour(colour, cellHash > 0.5 ? '#ffffff' : '#1d3319', Math.abs(cellHash - 0.5) * 0.22);
      }
      if (kind === 'sea') {
        const sparkle = Math.sin(state.time * 1.8 + midX * 0.02 + midZ * 0.013);
        if (sparkle > 0.72) colour = mixColour(colour, pal.horizon, 0.4);
        else colour = mixColour(colour, pal.seaDeep, cellHash * 0.45);
      }
      if (kind === 'city') colour = mixColour(colour, '#20242c', cellHash * 0.3 + pal.night * 0.25);
      ctx.beginPath();
      let ok = true;
      world.forEach((w, i) => {
        const pt = proj.project(w.x, w.z, terrainHeightAt(w.x, w.z));
        if (!pt) { ok = false; return; }
        if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
      });
      if (!ok) continue;
      ctx.closePath();
      ctx.fillStyle = colour;
      ctx.fill();
      // Aerial perspective: far ground melts into the horizon colour.
      const fogT = clamp((fwdFar - 1400) / 11000, 0, 0.78);
      if (fogT > 0.02) {
        ctx.fillStyle = `${fogRgb}${fogT.toFixed(3)})`;
        ctx.fill();
      }
    }
  }
}

export function drawCloudLayer(ctx, state, proj) {
  const pal = SKY_PALETTES[state.mission.sky];
  const cover = state.mission.cloudCover;
  const visible = [];
  for (const cloud of CLOUD_FIELD) {
    if (cloud.seed > cover + 0.25) continue;
    const pt = proj.project(cloud.x, cloud.z, cloud.alt);
    if (pt && pt.fwd > 120 && pt.fwd < 15000) visible.push({ cloud, pt });
  }
  visible.sort((a, b) => b.pt.fwd - a.pt.fwd);
  for (const { cloud, pt } of visible) {
    const w = 560 * cloud.scale * pt.scale;
    if (w < 14 || pt.x < -w || pt.x > proj.width + w) continue;
    const alpha = clamp(1.05 - pt.fwd / 13000, 0.2, 0.82);
    for (let puff = 0; puff < 6; puff++) {
      const px = pt.x + (puff - 2.5) * w * 0.165 + Math.sin(cloud.seed * 40 + puff) * w * 0.04;
      const py = pt.y + Math.cos(cloud.seed * 31 + puff * 1.7) * w * 0.045;
      const pr = w * (0.27 - Math.abs(puff - 2.5) * 0.038);
      const grad = ctx.createRadialGradient(px, py - pr * 0.35, pr * 0.1, px, py, pr);
      grad.addColorStop(0, `${pal.cloud}${(alpha).toFixed(3)})`);
      grad.addColorStop(0.75, `${pal.cloudShade}${(alpha * 0.75).toFixed(3)})`);
      grad.addColorStop(1, `${pal.cloudShade}0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(px, py, pr * 1.3, pr * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPineTree(ctx, pt, obj, pal) {
  const h = 30 * obj.scale * pt.scale;
  if (h < 3) return;
  ctx.fillStyle = '#4a3826';
  ctx.fillRect(pt.x - h * 0.03, pt.y - h * 0.16, h * 0.06, h * 0.16);
  ctx.fillStyle = mixColour(pal.forest, '#0e2a16', obj.seed * 0.4);
  for (let tier = 0; tier < 3; tier++) {
    const ty = pt.y - h * (0.14 + tier * 0.27);
    const tw = h * (0.34 - tier * 0.085);
    ctx.beginPath();
    ctx.moveTo(pt.x - tw, ty);
    ctx.lineTo(pt.x, ty - h * 0.36);
    ctx.lineTo(pt.x + tw, ty);
    ctx.closePath(); ctx.fill();
  }
}

function drawCityBuilding(ctx, pt, obj, pal, state) {
  const w = obj.w * pt.scale, h = obj.height * pt.scale;
  if (w < 2.5 || h < 4) return;
  const depthSkew = w * 0.34;
  const shade = 0.72 + obj.seed * 0.4;
  const face = mixColour(pal.city, '#10141c', clamp(1 - shade, 0, 0.6) + pal.night * 0.3);
  const side = mixColour(face.startsWith('#') ? face : pal.city, '#0a0e14', 0.42);
  // Side face, front face, roof.
  ctx.fillStyle = side;
  ctx.beginPath();
  ctx.moveTo(pt.x + w / 2, pt.y); ctx.lineTo(pt.x + w / 2 + depthSkew, pt.y - h * 0.07);
  ctx.lineTo(pt.x + w / 2 + depthSkew, pt.y - h - h * 0.07); ctx.lineTo(pt.x + w / 2, pt.y - h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = face;
  ctx.fillRect(pt.x - w / 2, pt.y - h, w, h);
  ctx.fillStyle = mixColour(pal.city, '#ffffff', 0.16 - pal.night * 0.1);
  ctx.beginPath();
  ctx.moveTo(pt.x - w / 2, pt.y - h); ctx.lineTo(pt.x - w / 2 + depthSkew, pt.y - h - h * 0.07);
  ctx.lineTo(pt.x + w / 2 + depthSkew, pt.y - h - h * 0.07); ctx.lineTo(pt.x + w / 2, pt.y - h);
  ctx.closePath(); ctx.fill();
  // Lit windows: sparse by day, a constellation by night.
  const cols = Math.max(2, Math.floor(w / 11)), rows = Math.max(2, Math.floor(h / 13));
  if (cols * rows > 90) return;
  const litRatio = 0.12 + pal.night * 0.62;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const lit = hash2(obj.litSeed * 997 + c * 17, r * 31) < litRatio;
      if (!lit && pal.night < 0.3) continue;
      ctx.fillStyle = lit ? (hash2(c, r + obj.seed * 50) > 0.3 ? '#ffd98a' : '#bfe3ff') : 'rgba(20,28,40,0.55)';
      ctx.globalAlpha = lit ? 0.55 + pal.night * 0.45 : 0.8;
      ctx.fillRect(pt.x - w / 2 + 3 + c * (w - 6) / cols, pt.y - h + 4 + r * (h - 8) / rows, Math.max(1.6, w / cols * 0.45), Math.max(2, h / rows * 0.45));
    }
  }
  ctx.globalAlpha = 1;
  if (pal.night > 0.4 && obj.height > 120) { // aviation beacon
    const blink = Math.sin(state.time * 2.4 + obj.seed * 9) > 0.4;
    if (blink) { ctx.fillStyle = '#ff4d4d'; ctx.beginPath(); ctx.arc(pt.x, pt.y - h - 3, 2.6, 0, Math.PI * 2); ctx.fill(); }
  }
}

function drawBoat(ctx, pt, obj, pal) {
  const s = pt.scale;
  const w = 46 * s, h = 9 * s;
  if (w < 4) return;
  ctx.fillStyle = obj.seed > 0.5 ? '#e8e2d4' : '#b8543f';
  ctx.beginPath();
  ctx.moveTo(pt.x - w / 2, pt.y); ctx.lineTo(pt.x + w / 2, pt.y);
  ctx.lineTo(pt.x + w * 0.34, pt.y + h); ctx.lineTo(pt.x - w * 0.34, pt.y + h);
  ctx.closePath(); ctx.fill();
  if (obj.sail) {
    ctx.strokeStyle = '#5a4632'; ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x, pt.y - 52 * s); ctx.stroke();
    ctx.fillStyle = 'rgba(250,247,238,0.94)';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - 50 * s); ctx.lineTo(pt.x, pt.y - 3 * s); ctx.lineTo(pt.x + 30 * s, pt.y - 3 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,209,102,0.9)';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - 44 * s); ctx.lineTo(pt.x, pt.y - 3 * s); ctx.lineTo(pt.x - 20 * s, pt.y - 3 * s);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = '#33404f';
    ctx.fillRect(pt.x - 12 * s, pt.y - 14 * s, 24 * s, 14 * s);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(pt.x - 40 * s, pt.y + h * 0.8, 42 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawWindTurbine(ctx, pt, obj, state) {
  const s = pt.scale, h = 92 * s;
  if (h < 6) return;
  ctx.strokeStyle = '#e9edf2'; ctx.lineWidth = Math.max(1.2, 3.4 * s); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x, pt.y - h); ctx.stroke();
  const hubY = pt.y - h;
  ctx.lineWidth = Math.max(1, 2.6 * s);
  for (let blade = 0; blade < 3; blade++) {
    const a = state.time * 1.5 + obj.seed * 6 + blade * (Math.PI * 2 / 3);
    ctx.beginPath(); ctx.moveTo(pt.x, hubY);
    ctx.lineTo(pt.x + Math.cos(a) * 40 * s, hubY + Math.sin(a) * 40 * s);
    ctx.stroke();
  }
  ctx.fillStyle = '#f4f7fa';
  ctx.beginPath(); ctx.arc(pt.x, hubY, Math.max(1.6, 4 * s), 0, Math.PI * 2); ctx.fill();
}

function drawLighthouse(ctx, pt, obj, state, pal) {
  const s = pt.scale, h = 74 * s, w = 17 * s;
  if (h < 8) return;
  for (let band = 0; band < 5; band++) {
    ctx.fillStyle = band % 2 ? '#d64541' : '#f6f1e7';
    const bw = w * (1 - band * 0.09);
    ctx.fillRect(pt.x - bw / 2, pt.y - (band + 1) * h / 5, bw, h / 5);
  }
  ctx.fillStyle = '#27324a';
  ctx.fillRect(pt.x - w * 0.42, pt.y - h - 9 * s, w * 0.84, 9 * s);
  ctx.beginPath();
  ctx.moveTo(pt.x - w * 0.55, pt.y - h - 9 * s); ctx.lineTo(pt.x, pt.y - h - 24 * s); ctx.lineTo(pt.x + w * 0.55, pt.y - h - 9 * s);
  ctx.closePath(); ctx.fill();
  // Rotating beam, strongest at night.
  const beamA = state.time * 0.55;
  const beamLen = 260 * s;
  const grad = ctx.createLinearGradient(pt.x, pt.y - h, pt.x + Math.cos(beamA) * beamLen, pt.y - h + Math.sin(beamA) * beamLen * 0.24);
  grad.addColorStop(0, `rgba(255,240,180,${0.5 + pal.night * 0.4})`);
  grad.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(pt.x, pt.y - h - 4 * s);
  ctx.lineTo(pt.x + Math.cos(beamA) * beamLen, pt.y - h + Math.sin(beamA) * beamLen * 0.24 - 22 * s);
  ctx.lineTo(pt.x + Math.cos(beamA) * beamLen, pt.y - h + Math.sin(beamA) * beamLen * 0.24 + 22 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff2b0';
  ctx.beginPath(); ctx.arc(pt.x, pt.y - h - 4 * s, Math.max(2, 5 * s), 0, Math.PI * 2); ctx.fill();
}

export function drawWorldObjects(ctx, state, proj) {
  const pal = SKY_PALETTES[state.mission.sky];
  const visible = [];
  for (const obj of WORLD_OBJECTS) {
    const pt = proj.project(obj.x, obj.z, obj.h);
    if (pt && pt.fwd > 30 && pt.fwd < 9800 && pt.x > -260 && pt.x < proj.width + 260) {
      visible.push({ obj, pt });
    }
  }
  visible.sort((a, b) => b.pt.fwd - a.pt.fwd);
  for (const { obj, pt } of visible) {
    if (obj.type === 'pine') drawPineTree(ctx, pt, obj, pal);
    else if (obj.type === 'building') drawCityBuilding(ctx, pt, obj, pal, state);
    else if (obj.type === 'boat') drawBoat(ctx, pt, obj, pal);
    else if (obj.type === 'turbine') drawWindTurbine(ctx, pt, obj, state);
    else if (obj.type === 'lighthouse') drawLighthouse(ctx, pt, obj, state, pal);
    else if (obj.type === 'hut') {
      const w = 26 * pt.scale, h = 15 * pt.scale;
      if (w < 3) continue;
      ctx.fillStyle = ['#e8dcc4', '#c96f4a', '#7fa8b8'][Math.floor(obj.seed * 3)];
      ctx.fillRect(pt.x - w / 2, pt.y - h, w, h);
      ctx.fillStyle = '#6b4a35';
      ctx.beginPath();
      ctx.moveTo(pt.x - w * 0.62, pt.y - h); ctx.lineTo(pt.x, pt.y - h * 1.7); ctx.lineTo(pt.x + w * 0.62, pt.y - h);
      ctx.closePath(); ctx.fill();
    } else if (obj.type === 'barge') {
      const w = 120 * pt.scale, h = 15 * pt.scale;
      if (w < 5) continue;
      ctx.fillStyle = '#3c4a57'; ctx.fillRect(pt.x - w / 2, pt.y - h, w, h);
      const cols = ['#d64541', '#2a9d8f', '#e9c46a', '#4361ee'];
      for (let i = 0; i < 4; i++) { ctx.fillStyle = cols[i]; ctx.fillRect(pt.x - w / 2 + 4 + i * w / 4, pt.y - h * 2.1, w / 4 - 6, h * 1.1); }
    }
  }
}

export function drawCargoTargetMarker(ctx, state, proj) {
  const target = state.mission.cargoTarget;
  const ground = Math.max(2, terrainHeightAt(target.x, target.z));
  const pt = proj.project(target.x, target.z, ground);
  if (!pt || pt.fwd < 60 || pt.fwd > 9000) return;
  const r = 150 * pt.scale;
  const pulse = 1 + Math.sin(state.time * 3.2) * 0.06;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,209,102,0.95)';
  ctx.lineWidth = Math.max(2, 5 * pt.scale);
  ctx.beginPath(); ctx.ellipse(pt.x, pt.y, r * pulse, r * 0.34 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,120,80,0.9)';
  ctx.beginPath(); ctx.ellipse(pt.x, pt.y, r * 0.45, r * 0.16, 0, 0, Math.PI * 2); ctx.stroke();
  // Light pillar so the drop zone reads from altitude.
  const grad = ctx.createLinearGradient(0, pt.y - 260 * pt.scale, 0, pt.y);
  grad.addColorStop(0, 'rgba(255,209,102,0)');
  grad.addColorStop(1, 'rgba(255,209,102,0.30)');
  ctx.fillStyle = grad;
  ctx.fillRect(pt.x - 26 * pt.scale, pt.y - 260 * pt.scale, 52 * pt.scale, 260 * pt.scale);
  if (pt.fwd < 4200) {
    ctx.font = `700 ${Math.max(11, Math.min(19, 26 * pt.scale))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,16,28,0.55)';
    const label = `CARGO · ${target.label.toUpperCase()}`;
    const tw = ctx.measureText(label).width;
    ctx.fillRect(pt.x - tw / 2 - 8, pt.y - r * 0.34 - 30, tw + 16, 22);
    ctx.fillStyle = '#ffe3a3';
    ctx.fillText(label, pt.x, pt.y - r * 0.34 - 14);
  }
  ctx.restore();
}

export function drawTargetRings(ctx, state, proj) {
  // Far rings first so the next ring glows on top.
  const ordered = state.rings.map((ring, i) => ({ ring, i }))
    .filter(({ i }) => i >= state.nextRing)
    .sort((a, b) => b.i - a.i);
  for (const { ring, i } of ordered) {
    const pt = proj.project(ring.x, ring.z, ring.alt);
    if (!pt || pt.fwd < -40 || pt.fwd > 12000) continue;
    const isNext = i === state.nextRing;
    const r = Math.max(4, ring.radius * pt.scale);
    const squash = 0.92;
    ctx.save();
    if (isNext) {
      // Vertical beacon pillar + pulsing halo mark the active gate.
      const grad = ctx.createLinearGradient(0, pt.y - r * 2.6, 0, pt.y + r * 2.6);
      grad.addColorStop(0, 'rgba(255,209,102,0)');
      grad.addColorStop(0.5, 'rgba(255,209,102,0.20)');
      grad.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(pt.x - r * 0.16, pt.y - r * 2.6, r * 0.32, r * 5.2);
      const halo = ctx.createRadialGradient(pt.x, pt.y, r * 0.6, pt.x, pt.y, r * 1.65);
      halo.addColorStop(0, 'rgba(255,190,80,0)');
      halo.addColorStop(0.72, `rgba(255,190,80,${0.28 + Math.sin(state.time * 4) * 0.1})`);
      halo.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, r * 1.65, 0, Math.PI * 2); ctx.fill();
    }
    const colour = ring.passed ? 'rgba(148,197,160,0.5)'
      : ring.missed ? 'rgba(160,160,170,0.35)'
        : isNext ? '#ffd166' : 'rgba(94,234,212,0.82)';
    ctx.strokeStyle = colour;
    ctx.lineWidth = clamp(r * 0.11, 2.5, 15);
    ctx.shadowColor = isNext ? 'rgba(255,180,60,0.9)' : 'rgba(45,212,191,0.55)';
    ctx.shadowBlur = isNext ? 26 : 10;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, r, r * squash, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = isNext ? 'rgba(255,248,220,0.95)' : 'rgba(230,255,250,0.55)';
    ctx.lineWidth = clamp(r * 0.035, 1, 4.5);
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, r * 0.93, r * squash * 0.93, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Eight bulbs chase around the active ring.
    if (isNext && r > 26) {
      for (let b = 0; b < 8; b++) {
        const a = (b / 8) * Math.PI * 2 + state.time * 1.9;
        const bx = pt.x + Math.cos(a) * r, by = pt.y + Math.sin(a) * r * squash;
        ctx.fillStyle = b % 2 ? '#fff7dd' : '#ffb347';
        ctx.beginPath(); ctx.arc(bx, by, clamp(r * 0.055, 2, 7), 0, Math.PI * 2); ctx.fill();
      }
      ctx.font = `800 ${clamp(r * 0.34, 15, 34)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,26,40,0.55)';
      const label = `${i + 1}`;
      ctx.beginPath(); ctx.arc(pt.x, pt.y - r - 24, clamp(r * 0.3, 14, 26), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9b0';
      ctx.fillText(label, pt.x, pt.y - r - 24 + clamp(r * 0.13, 5, 11));
    }
    ctx.restore();
  }
}

export function runwayCorners(runway) {
  const rad = (runway.heading * Math.PI) / 180;
  const fwd = { x: Math.sin(rad), z: -Math.cos(rad) };
  const right = { x: Math.cos(rad), z: Math.sin(rad) };
  const corner = (along, across) => ({
    x: runway.x + fwd.x * along + right.x * across,
    z: runway.z + fwd.z * along + right.z * across,
  });
  return { fwd, right, corner };
}

export function drawRunwayAndApproachLights(ctx, state, proj) {
  const runway = state.mission.runway;
  const { corner } = runwayCorners(runway);
  const alt = 46;
  const halfL = runway.length / 2, halfW = runway.width / 2;
  const poly = (pts, fill) => {
    ctx.beginPath();
    let ok = true;
    pts.forEach(([along, across], i) => {
      const w = corner(along, across);
      const pt = proj.project(w.x, w.z, alt);
      if (!pt) { ok = false; return; }
      if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
    });
    if (!ok) return false;
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    return true;
  };
  // Apron grass shoulder, asphalt strip, then painted markings.
  poly([[-halfL - 70, -halfW - 55], [-halfL - 70, halfW + 55], [halfL + 70, halfW + 55], [halfL + 70, -halfW - 55]], 'rgba(58,92,52,0.95)');
  if (!poly([[-halfL, -halfW], [-halfL, halfW], [halfL, halfW], [halfL, -halfW]], '#333a44')) return;
  poly([[-halfL, -halfW], [-halfL, -halfW + 5], [halfL, -halfW + 5], [halfL, -halfW]], 'rgba(240,244,248,0.9)');
  poly([[-halfL, halfW - 5], [-halfL, halfW], [halfL, halfW], [halfL, halfW - 5]], 'rgba(240,244,248,0.9)');
  // Threshold piano keys at the approach end.
  for (let key = 0; key < 8; key++) {
    const across = -halfW + 10 + key * (runway.width - 20) / 8;
    poly([[-halfL + 26, across], [-halfL + 26, across + 6.5], [-halfL + 118, across + 6.5], [-halfL + 118, across]], 'rgba(245,248,250,0.95)');
  }
  // Centreline dashes.
  for (let along = -halfL + 190; along < halfL - 80; along += 150) {
    poly([[along, -2.6], [along, 2.6], [along + 76, 2.6], [along + 76, -2.6]], 'rgba(245,248,250,0.92)');
  }
  // Touchdown zone bars.
  for (const along of [-halfL + 300, -halfL + 430, -halfL + 560]) {
    poly([[along, -halfW + 14], [along, -halfW + 30], [along + 64, -halfW + 30], [along + 64, -halfW + 14]], 'rgba(245,248,250,0.85)');
    poly([[along, halfW - 30], [along, halfW - 14], [along + 64, halfW - 14], [along + 64, halfW - 30]], 'rgba(245,248,250,0.85)');
  }
  const pal = SKY_PALETTES[state.mission.sky];
  const lightAlpha = 0.45 + pal.night * 0.55;
  // Edge lights down both sides.
  for (let along = -halfL; along <= halfL; along += 118) {
    for (const across of [-halfW - 7, halfW + 7]) {
      const w = corner(along, across);
      const pt = proj.project(w.x, w.z, alt + 3);
      if (!pt || pt.fwd < 0) continue;
      const r = clamp(4.4 * pt.scale, 1.2, 6);
      ctx.fillStyle = `rgba(255,236,170,${lightAlpha})`;
      ctx.shadowColor = 'rgba(255,210,110,0.95)';
      ctx.shadowBlur = pal.night > 0.3 ? 13 : 4;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  // Sequenced approach flashers leading to the threshold.
  for (let i = 1; i <= 9; i++) {
    const along = -halfL - i * 92;
    const w = corner(along, 0);
    const pt = proj.project(w.x, w.z, alt + 4);
    if (!pt || pt.fwd < 0) continue;
    const flash = ((state.time * 2.2 - i * 0.16) % 1 + 1) % 1;
    const r = clamp((flash < 0.18 ? 8.5 : 4.2) * pt.scale, 1.4, 9);
    ctx.fillStyle = flash < 0.18 ? '#ffffff' : `rgba(255,244,200,${lightAlpha})`;
    ctx.shadowColor = 'rgba(255,240,190,1)';
    ctx.shadowBlur = flash < 0.18 ? 20 : 6;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    if (i % 3 === 0) { // crossbar
      for (const across of [-26, 26]) {
        const cw = corner(along, across);
        const cpt = proj.project(cw.x, cw.z, alt + 4);
        if (cpt && cpt.fwd > 0) {
          ctx.fillStyle = `rgba(255,244,200,${lightAlpha})`;
          ctx.beginPath(); ctx.arc(cpt.x, cpt.y, clamp(3.6 * cpt.scale, 1.1, 5), 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }
  // PAPI glidepath lights beside the touchdown zone.
  const glide = state.plane.alt - alt;
  const distToThreshold = Math.hypot(state.plane.x - corner(-halfL, 0).x, state.plane.z - corner(-halfL, 0).z);
  const glideAngle = Math.atan2(glide, Math.max(1, distToThreshold)) * 180 / Math.PI;
  for (let i = 0; i < 4; i++) {
    const w = corner(-halfL + 330, -halfW - 26 - i * 17);
    const pt = proj.project(w.x, w.z, alt + 5);
    if (!pt || pt.fwd < 0) continue;
    const white = glideAngle > 2.4 + i * 0.45;
    ctx.fillStyle = white ? '#ffffff' : '#ff4040';
    ctx.shadowColor = white ? 'rgba(255,255,255,0.9)' : 'rgba(255,60,60,0.9)';
    ctx.shadowBlur = 11;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, clamp(5 * pt.scale, 1.6, 7), 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  // Runway designator painted past the threshold.
  const numW = corner(-halfL + 215, 0);
  const numPt = proj.project(numW.x, numW.z, alt + 1);
  if (numPt && numPt.fwd > 60 && numPt.fwd < 5200) {
    const size = clamp(120 * numPt.scale, 12, 92);
    ctx.save();
    ctx.translate(numPt.x, numPt.y);
    ctx.scale(1, 0.42);
    ctx.font = `900 ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(245,248,250,0.92)';
    ctx.fillText('02', 0, size * 0.34);
    ctx.restore();
  }
}

export function drawContrailRibbon(ctx, state, proj) {
  if (state.contrail.length < 4) return;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    let started = false;
    for (const point of state.contrail) {
      const rad = (point.heading * Math.PI) / 180;
      const wx = point.x + Math.cos(rad) * side * 21;
      const wz = point.z + Math.sin(rad) * side * 21;
      const pt = proj.project(wx, wz, point.alt - 2 - point.age * 3);
      if (!pt) continue;
      if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = state.plane.boost ? 'rgba(255,190,120,0.5)' : 'rgba(255,255,255,0.34)';
    ctx.lineWidth = state.plane.boost ? 5 : 3.4;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

export function drawParticlesBirdsAndCargo(ctx, state, proj) {
  for (const particle of state.particles) {
    const pt = proj.project(particle.x, particle.z, particle.alt);
    if (!pt || pt.fwd < 0) continue;
    ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, clamp(particle.size * pt.scale * 0.8, 1.2, 7), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Cargo crates under striped parachutes.
  for (const drop of state.cargoDrops) {
    const pt = proj.project(drop.x, drop.z, drop.alt);
    if (!pt || pt.fwd < 0) continue;
    const s = clamp(pt.scale, 0.05, 1.6);
    const swayX = Math.sin(drop.sway) * 9 * s;
    if (!drop.landed) {
      ctx.fillStyle = '#ff7847';
      ctx.beginPath();
      ctx.arc(pt.x + swayX, pt.y - 26 * s, 30 * s, Math.PI, 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff3e0';
      ctx.beginPath();
      ctx.arc(pt.x + swayX, pt.y - 26 * s, 17 * s, Math.PI, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(240,240,240,0.8)';
      ctx.lineWidth = Math.max(1, 1.4 * s);
      for (const off of [-28, 0, 28]) {
        ctx.beginPath();
        ctx.moveTo(pt.x + swayX + off * s, pt.y - 26 * s);
        ctx.lineTo(pt.x + swayX, pt.y - 4 * s);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(pt.x + swayX - 11 * s, pt.y - 4 * s, 22 * s, 17 * s);
    ctx.strokeStyle = '#5e3c20';
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.strokeRect(pt.x + swayX - 11 * s, pt.y - 4 * s, 22 * s, 17 * s);
    ctx.beginPath();
    ctx.moveTo(pt.x + swayX - 11 * s, pt.y - 4 * s);
    ctx.lineTo(pt.x + swayX + 11 * s, pt.y + 13 * s);
    ctx.moveTo(pt.x + swayX + 11 * s, pt.y - 4 * s);
    ctx.lineTo(pt.x + swayX - 11 * s, pt.y + 13 * s);
    ctx.stroke();
  }
  // Birds: little flapping chevrons.
  ctx.strokeStyle = 'rgba(24,32,44,0.85)';
  ctx.lineCap = 'round';
  for (const bird of state.birds) {
    const pt = proj.project(bird.x, bird.z, bird.alt);
    if (!pt || pt.fwd < 40 || pt.fwd > 6000) continue;
    const wing = clamp(11 * pt.scale, 2, 11);
    const flapY = Math.sin(bird.flap) * wing * 0.55;
    ctx.lineWidth = clamp(2.4 * pt.scale, 1, 3.2);
    ctx.beginPath();
    ctx.moveTo(pt.x - wing, pt.y - flapY);
    ctx.quadraticCurveTo(pt.x - wing * 0.4, pt.y + wing * 0.16, pt.x, pt.y);
    ctx.quadraticCurveTo(pt.x + wing * 0.4, pt.y + wing * 0.16, pt.x + wing, pt.y - flapY);
    ctx.stroke();
  }
}
