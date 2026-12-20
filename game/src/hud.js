// hud.js — lit instruments and readouts: compass strip, speed/altitude tapes,
// artificial horizon, dial gauges, minimap, objective marker and warnings.
// Altitude, speed and heading are always on screen, big enough to read small.

import { clamp, wrapAngleDeg, angleDeltaDeg, LIVERY_FLEET, KEY_HELP_LINES } from './config.js';
import { currentObjective } from './missions.js';
import { bearingTo, distanceTo } from './physics.js';
import { coastlineX, CITY_CENTRES } from './world.js';

export function panel(ctx, x, y, w, h, radius = 14, fill = 'rgba(10,17,30,0.72)') {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,200,235,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 12, colour = '#9fc3e8', align = 'center', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

export function formatClock(seconds) {
  const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function drawTopBar(ctx, state, width) {
  panel(ctx, 14, 12, width - 28, 52, 14);
  const mission = state.mission;
  label(ctx, `${mission.name.toUpperCase()}`, 30, 34, 19, '#ffffff', 'left', 900);
  label(ctx, `48 RINGS · 4 ROUTES · 12 FEATS · ${LIVERY_FLEET[state.liveryIndex].name.toUpperCase()}`, 30, 54, 11.5, '#8fd8d2', 'left', 800);
  const stats = [
    ['SCORE', state.score.toLocaleString('en-US')],
    ['RINGS', `${state.ringsHit}/${state.rings.length}`],
    ['COMBO', `×${state.combo.toFixed(1)}`],
    ['TIME', formatClock(state.elapsed)],
    ['CARGO', `${state.cargo.carried} crates`],
  ];
  const startX = width - 30;
  let x = startX;
  for (let i = stats.length - 1; i >= 0; i--) {
    const [name, value] = stats[i];
    label(ctx, value, x, 36, 20, i === 0 ? '#ffd166' : '#ffffff', 'right', 900);
    label(ctx, name, x, 55, 10.5, '#9fc3e8', 'right', 800);
    x -= Math.max(92, value.length * 15 + 34);
  }
  // Ring progress pips under the bar.
  const pipW = 26, totalW = state.rings.length * pipW;
  for (let i = 0; i < state.rings.length; i++) {
    const px = width / 2 - totalW / 2 + i * pipW;
    const ring = state.rings[i];
    ctx.fillStyle = ring.passed ? '#2ee6a8' : ring.missed ? '#5a6472'
      : i === state.nextRing ? '#ffd166' : 'rgba(190,220,245,0.4)';
    ctx.beginPath();
    ctx.arc(px + pipW / 2, 78, i === state.nextRing ? 7.5 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    if (i === state.nextRing) {
      ctx.strokeStyle = 'rgba(255,209,102,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px + pipW / 2, 78, 11 + Math.sin(state.time * 5) * 2, 0, Math.PI * 2); ctx.stroke();
    }
  }
}

export function drawCompassStrip(ctx, state, width) {
  const w = Math.min(460, width * 0.4), x = width / 2 - w / 2, y = 92;
  panel(ctx, x, y, w, 40, 12, 'rgba(10,17,30,0.62)');
  const heading = state.plane.heading;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, 34, 10); ctx.clip();
  const pxPerDeg = w / 92;
  for (let deg = Math.floor((heading - 52) / 5) * 5; deg <= heading + 52; deg += 5) {
    const wrapped = wrapAngleDeg(deg);
    const sx = width / 2 + (deg - heading) * pxPerDeg;
    const major = wrapped % 30 === 0;
    ctx.strokeStyle = major ? '#e8f2ff' : 'rgba(180,205,235,0.55)';
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(sx, y + 30);
    ctx.lineTo(sx, y + (major ? 17 : 23));
    ctx.stroke();
    if (major) {
      const cardinal = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[wrapped];
      label(ctx, cardinal || String(wrapped / 10).padStart(2, '0'), sx, y + 15, cardinal ? 15 : 12,
        cardinal ? '#ffd166' : '#dceaff', 'center', 900);
    }
  }
  // Objective bearing bug on the strip.
  const objective = currentObjective(state);
  const bugDelta = angleDeltaDeg(bearingTo(state, objective.x, objective.z), heading);
  if (Math.abs(bugDelta) < 46) {
    const bx = width / 2 + bugDelta * pxPerDeg;
    ctx.fillStyle = '#2ee6a8';
    ctx.beginPath();
    ctx.moveTo(bx, y + 38); ctx.lineTo(bx - 6, y + 28); ctx.lineTo(bx + 6, y + 28);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(width / 2, y + 40); ctx.lineTo(width / 2 - 7, y + 50); ctx.lineTo(width / 2 + 7, y + 50);
  ctx.closePath(); ctx.fill();
  label(ctx, `${String(Math.round(heading)).padStart(3, '0')}°`, width / 2, y + 68, 17, '#ffffff', 'center', 900);
}

function drawTape(ctx, x, y, h, value, step, format, title, accent, dangerBelow = null) {
  const w = 74;
  panel(ctx, x, y, w, h, 12, 'rgba(10,17,30,0.66)');
  label(ctx, title, x + w / 2, y + 19, 11, '#9fc3e8', 'center', 900);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 24, w - 6, h - 30, 9); ctx.clip();
  const pxPerUnit = (h - 70) / (step * 4);
  const first = Math.floor((value - step * 2.4) / step) * step;
  for (let v = first; v <= value + step * 2.4; v += step) {
    if (v < 0) continue;
    const sy = y + h / 2 + (value - v) * pxPerUnit;
    const major = Math.round(v / step) % 2 === 0;
    ctx.strokeStyle = dangerBelow !== null && v < dangerBelow ? '#ff6b5e' : 'rgba(210,230,250,0.75)';
    ctx.lineWidth = major ? 2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x + 8, sy); ctx.lineTo(x + (major ? 24 : 17), sy);
    ctx.stroke();
    if (major) label(ctx, format(v), x + w - 8, sy + 4.5, 13, '#eaf3ff', 'right', 800);
  }
  ctx.restore();
  // Current-value window.
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(x + 6, y + h / 2 - 17, w - 12, 34, 8);
  ctx.fill();
  label(ctx, format(Math.round(value)), x + w / 2, y + h / 2 + 7, 20, '#101828', 'center', 900);
}

export function drawSpeedAndAltitudeTapes(ctx, state, width, height) {
  const tapeH = Math.min(212, height * 0.275);
  const tapeY = height * 0.468;
  drawTape(ctx, 16, tapeY, tapeH, state.plane.speedKt, 20, (v) => `${v}`, 'KNOTS', '#ffd166', 80);
  drawTape(ctx, width - 90, tapeY, tapeH, state.plane.alt * 3.28084, 500,
    (v) => `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k`, 'ALT FT', '#7fe3d4');
  label(ctx, `${Math.round(state.plane.alt * 3.28084).toLocaleString('en-US')} ft`, width - 53, tapeY + tapeH + 22, 14, '#ffffff', 'center', 900);
  label(ctx, `${Math.round(state.plane.speedKt)} kt`, 53, tapeY + tapeH + 22, 14, '#ffffff', 'center', 900);
}

export function drawMinimap(ctx, state, width) {
  const size = 172, x = width - size - 16, y = 148;
  panel(ctx, x, y, size, size + 62, 14, 'rgba(8,15,26,0.78)');
  label(ctx, 'ATLAS MAP', x + size / 2, y + 19, 11.5, '#9fc3e8', 'center', 900);
  const mapY = y + 26, mapH = size - 4;
  const worldToMap = (wx, wz) => ({
    x: x + 8 + ((wx + 3600) / 7800) * (size - 16),
    y: mapY + 4 + ((3600 - wz) / 14200) * (mapH - 8),
  });
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 5, mapY, size - 10, mapH, 10); ctx.clip();
  ctx.fillStyle = '#14405e'; ctx.fillRect(x, mapY, size, mapH);
  // Landmass east of the coastline.
  ctx.fillStyle = state.mission.sky === 'night' ? '#1d3a2a' : '#4d7a45';
  ctx.beginPath();
  ctx.moveTo(x + size, mapY);
  for (let wz = 3600; wz >= -10600; wz -= 700) {
    const pt = worldToMap(coastlineX(wz), wz);
    ctx.lineTo(pt.x, pt.y);
  }
  ctx.lineTo(x + size, mapY + mapH);
  ctx.closePath(); ctx.fill();
  // Snow ridge shading.
  ctx.fillStyle = 'rgba(235,242,250,0.55)';
  ctx.fillRect(x + size - 26, mapY, 26, mapH);
  for (const city of CITY_CENTRES) {
    const pt = worldToMap(city.x, city.z);
    ctx.fillStyle = state.mission.sky === 'night' ? '#ffd98a' : '#d8dee8';
    ctx.beginPath(); ctx.arc(pt.x, pt.y, 4.4, 0, Math.PI * 2); ctx.fill();
  }
  // Route line through every ring to the runway.
  ctx.strokeStyle = 'rgba(94,234,212,0.75)';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  const startPt = worldToMap(state.mission.start.x, state.mission.start.z);
  ctx.moveTo(startPt.x, startPt.y);
  for (const ring of state.rings) {
    const pt = worldToMap(ring.x, ring.z);
    ctx.lineTo(pt.x, pt.y);
  }
  const rwyPt = worldToMap(state.mission.runway.x, state.mission.runway.z);
  ctx.lineTo(rwyPt.x, rwyPt.y);
  ctx.stroke();
  ctx.setLineDash([]);
  state.rings.forEach((ring, i) => {
    const pt = worldToMap(ring.x, ring.z);
    ctx.fillStyle = ring.passed ? '#2ee6a8' : i === state.nextRing ? '#ffd166' : '#bfe9ff';
    ctx.beginPath(); ctx.arc(pt.x, pt.y, i === state.nextRing ? 4.6 : 3, 0, Math.PI * 2); ctx.fill();
  });
  // Runway tick + cargo target cross.
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(rwyPt.x - 3, rwyPt.y + 7); ctx.lineTo(rwyPt.x + 3, rwyPt.y - 7); ctx.stroke();
  const cargoPt = worldToMap(state.mission.cargoTarget.x, state.mission.cargoTarget.z);
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cargoPt.x - 5, cargoPt.y - 5); ctx.lineTo(cargoPt.x + 5, cargoPt.y + 5);
  ctx.moveTo(cargoPt.x + 5, cargoPt.y - 5); ctx.lineTo(cargoPt.x - 5, cargoPt.y + 5);
  ctx.stroke();
  // Own aircraft arrow.
  const me = worldToMap(state.plane.x, state.plane.z);
  ctx.save();
  ctx.translate(me.x, me.y);
  ctx.rotate((state.plane.heading * Math.PI) / 180);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(255,209,102,0.9)'; ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  // Objective readout under the map.
  const objective = currentObjective(state);
  const dist = distanceTo(state, objective.x, objective.z);
  label(ctx, `${objective.label}`, x + size / 2, y + size + 22, 12.5, '#ffd166', 'center', 900);
  label(ctx, `${(dist / 1000).toFixed(1)} km · ${String(Math.round(bearingTo(state, objective.x, objective.z))).padStart(3, '0')}°`,
    x + size / 2, y + size + 44, 13, '#ffffff', 'center', 800);
}

function drawDial(ctx, cx, cy, r, title, valueText, needleAngle, ticks) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#0d1626'; ctx.fill();
  ctx.strokeStyle = 'rgba(170,205,240,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(120,170,220,0.22)'; ctx.lineWidth = 1; ctx.stroke();
  for (const tick of ticks) {
    const a = tick.angle;
    const inner = tick.major ? r - 13 : r - 8;
    ctx.strokeStyle = tick.colour || '#dceaff';
    ctx.lineWidth = tick.major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * inner, cy - Math.cos(a) * inner);
    ctx.lineTo(cx + Math.sin(a) * (r - 4), cy - Math.cos(a) * (r - 4));
    ctx.stroke();
    if (tick.text) {
      label(ctx, tick.text, cx + Math.sin(a) * (r - 23), cy - Math.cos(a) * (r - 23) + 3.5, 9.8,
        tick.colour || '#dceaff', 'center', 800);
    }
  }
  // Needle.
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.sin(needleAngle) * r * 0.22, cy + Math.cos(needleAngle) * r * 0.22);
  ctx.lineTo(cx + Math.sin(needleAngle) * (r - 12), cy - Math.cos(needleAngle) * (r - 12));
  ctx.stroke();
  ctx.fillStyle = '#e8f2ff';
  ctx.beginPath(); ctx.arc(cx, cy, 4.4, 0, Math.PI * 2); ctx.fill();
  label(ctx, title, cx, cy + r - 7, 8.2, '#8fb6dd', 'center', 900);
  label(ctx, valueText, cx, cy + r + 17, 14.5, '#ffffff', 'center', 900);
}

function drawArtificialHorizon(ctx, cx, cy, r, state) {
  const p = state.plane;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate((-p.bankDeg * Math.PI) / 180);
  const pitchOffset = clamp(p.pitchDeg, -26, 26) * (r / 34);
  ctx.fillStyle = '#3d7dc4';
  ctx.fillRect(-r * 1.5, -r * 1.5 + pitchOffset, r * 3, r * 1.5);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-r * 1.5, pitchOffset, r * 3, r * 1.5);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r * 1.5, pitchOffset); ctx.lineTo(r * 1.5, pitchOffset); ctx.stroke();
  ctx.lineWidth = 1.4;
  for (const deg of [-20, -10, 10, 20]) {
    const yy = pitchOffset - deg * (r / 34);
    const half = deg % 20 === 0 ? r * 0.42 : r * 0.26;
    ctx.beginPath(); ctx.moveTo(-half, yy); ctx.lineTo(half, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(170,205,240,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, Math.PI * 2); ctx.fill();
  // Bank pointer.
  const bankA = (p.bankDeg * Math.PI) / 180;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx + Math.sin(bankA) * (r - 3), cy - Math.cos(bankA) * (r - 3));
  ctx.lineTo(cx + Math.sin(bankA) * (r - 13) - 5, cy - Math.cos(bankA) * (r - 13));
  ctx.lineTo(cx + Math.sin(bankA) * (r - 13) + 5, cy - Math.cos(bankA) * (r - 13));
  ctx.closePath(); ctx.fill();
  label(ctx, 'ATTITUDE', cx, cy + r + 17, 11, '#9fc3e8', 'center', 900);
}

export function drawInstrumentPanel(ctx, state, width, height) {
  const p = state.plane;
  const panelW = Math.min(1010, width - 24);
  const panelH = 148;
  const x = width / 2 - panelW / 2, y = height - panelH - 12;
  panel(ctx, x, y, panelW, panelH, 18, 'rgba(8,14,25,0.84)');
  const cy = y + 66, r = 47;
  const slots = 6;
  const slotX = (i) => x + panelW * ((i + 0.5) / slots);

  drawArtificialHorizon(ctx, slotX(0), cy, r, state);

  const speedTicks = [];
  for (let v = 0; v <= 300; v += 25) {
    speedTicks.push({
      angle: (-225 + (v / 300) * 270) * Math.PI / 180, major: v % 50 === 0,
      text: v % 50 === 0 ? String(v / 10) : '', colour: v < 80 ? '#ff8a7a' : '#dceaff',
    });
  }
  drawDial(ctx, slotX(1), cy, r, 'AIRSPEED ×10 KT', `${Math.round(p.speedKt)} kt`,
    (-225 + (clamp(p.speedKt, 0, 300) / 300) * 270) * Math.PI / 180, speedTicks);

  const altFt = p.alt * 3.28084;
  const altTicks = [];
  for (let v = 0; v < 10; v++) {
    altTicks.push({ angle: (v / 10) * Math.PI * 2, major: true, text: String(v) });
  }
  drawDial(ctx, slotX(2), cy, r, 'ALTIMETER ×100 FT', `${Math.round(altFt).toLocaleString('en-US')} ft`,
    ((altFt % 1000) / 1000) * Math.PI * 2, altTicks);

  const hdgTicks = [];
  const cardinals = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'];
  for (let i = 0; i < 12; i++) {
    hdgTicks.push({ angle: (i / 12) * Math.PI * 2, major: true, text: cardinals[i], colour: i % 3 === 0 ? '#ffd166' : '#dceaff' });
  }
  drawDial(ctx, slotX(3), cy, r, 'HEADING', `${String(Math.round(p.heading)).padStart(3, '0')}°`,
    (p.heading * Math.PI) / 180, hdgTicks);

  const vsi = clamp(p.verticalSpeedFpm, -2000, 2000);
  const vsiTicks = [-20, -10, 0, 10, 20].map((v) => ({
    angle: (-135 + ((v + 20) / 40) * 270) * Math.PI / 180, major: true, text: String(Math.abs(v)),
    colour: v < 0 ? '#ffb3a3' : '#b7f0d4',
  }));
  drawDial(ctx, slotX(4), cy, r, 'VERT SPEED ×100', `${vsi >= 0 ? '+' : ''}${Math.round(vsi)} fpm`,
    (-135 + ((vsi + 20) / 40) * 270) * Math.PI / 180, vsiTicks);

  // Right slot: fuel, throttle, wind, cargo as bars and readouts.
  const bx = slotX(5) - 66, bw = 132;
  const bar = (yy, frac, colour, title, value) => {
    label(ctx, title, bx, yy - 5, 10.5, '#9fc3e8', 'left', 900);
    label(ctx, value, bx + bw, yy - 5, 12, '#ffffff', 'right', 900);
    ctx.fillStyle = 'rgba(140,175,215,0.22)';
    ctx.beginPath(); ctx.roundRect(bx, yy, bw, 11, 5.5); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.roundRect(bx, yy, Math.max(6, bw * clamp(frac, 0, 1)), 11, 5.5); ctx.fill();
  };
  bar(y + 30, p.fuel / 100, p.fuel < 22 ? '#ff6b5e' : '#2ee6a8', 'FUEL', `${Math.round(p.fuel)}%`);
  bar(y + 68, p.throttle, p.boost ? '#ff9f43' : '#ffd166', p.boost ? 'THROTTLE · BOOST' : 'THROTTLE', `${Math.round(p.throttle * 100)}%`);
  label(ctx, `WIND ${Math.round(state.windKt)} kt`, bx, y + 102, 12.5, '#bfe9ff', 'left', 900);
  label(ctx, `${'▣'.repeat(state.cargo.carried)}${'▢'.repeat(Math.max(0, 3 - state.cargo.carried))}`,
    bx + bw, y + 102, 15, '#ffd9a0', 'right', 900);
  label(ctx, state.phase === 'landing' ? 'GEAR DOWN · LAND!' : 'GEAR DOWN', bx + bw / 2, y + 128, 11.5,
    state.phase === 'landing' ? '#2ee6a8' : '#8fb6dd', 'center', 900);
}

export function drawFlightPathMarkerAndWarnings(ctx, state, width, height) {
  const cx = width / 2, cy = height * 0.44;
  ctx.save();
  ctx.strokeStyle = 'rgba(140,255,190,0.9)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy); ctx.lineTo(cx - 15, cy);
  ctx.moveTo(cx + 15, cy); ctx.lineTo(cx + 30, cy);
  ctx.moveTo(cx, cy - 24); ctx.lineTo(cx, cy - 15);
  ctx.stroke();
  ctx.restore();

  if (state.plane.stall && (state.phase === 'flying' || state.phase === 'landing')) {
    if (Math.sin(state.time * 10) > -0.25) {
      panel(ctx, cx - 128, height * 0.30, 256, 48, 12, 'rgba(140,18,12,0.86)');
      label(ctx, '⚠ STALL — NOSE DOWN · POWER', cx, height * 0.30 + 31, 17, '#ffffff', 'center', 900);
    }
  } else if (state.plane.fuel < 18 && state.phase === 'flying') {
    panel(ctx, cx - 105, height * 0.30, 210, 42, 12, 'rgba(120,72,8,0.86)');
    label(ctx, `LOW FUEL ${Math.round(state.plane.fuel)}%`, cx, height * 0.30 + 28, 17, '#ffe9b0', 'center', 900);
  }

  if (state.bannerTimer > 0 && state.banner) {
    const alpha = clamp(state.bannerTimer / 0.6, 0, 1);
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.font = '900 34px system-ui, sans-serif';
    const tw = ctx.measureText(state.banner).width;
    panel(ctx, cx - tw / 2 - 26, height * 0.232, tw + 52, 56, 16, 'rgba(10,20,36,0.78)');
    label(ctx, state.banner, cx, height * 0.232 + 38, 34, '#ffd166', 'center', 900);
    ctx.restore();
  } else if (state.messageTimer > 0 && state.message) {
    ctx.save(); ctx.globalAlpha = clamp(state.messageTimer / 0.5, 0, 1);
    ctx.font = '800 19px system-ui, sans-serif';
    const tw = ctx.measureText(state.message).width;
    panel(ctx, cx - tw / 2 - 20, height * 0.245, tw + 40, 40, 13, 'rgba(10,20,36,0.72)');
    label(ctx, state.message, cx, height * 0.245 + 27, 19, '#eaf6ff', 'center', 800);
    ctx.restore();
  }
}

export function drawHelpOverlay(ctx, width, height) {
  panel(ctx, width / 2 - 250, height / 2 - 190, 500, 380, 20, 'rgba(8,14,25,0.92)');
  label(ctx, 'HOW TO FLY', width / 2, height / 2 - 146, 28, '#ffd166', 'center', 900);
  KEY_HELP_LINES.forEach((line, i) => {
    label(ctx, line, width / 2, height / 2 - 102 + i * 34, 18, '#eaf3ff', 'center', 700);
  });
  label(ctx, 'Fly through all 12 rings, drop cargo on the',
    width / 2, height / 2 + 138, 16, '#9fc3e8', 'center', 700);
  label(ctx, 'glowing target, then land on the runway.',
    width / 2, height / 2 + 162, 16, '#9fc3e8', 'center', 700);
}
