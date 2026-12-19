// aircraft.js — the hero aircraft, drawn large in chase view from behind and
// above: a long tapered fuselage (small nose far ahead, wide tail cone near
// the camera), swept wings with winglets, twin engines, a tall livery tail
// fin, horizontal stabilisers, lit windows, nav lights, gear and a soft
// ground shadow. Four liveries share the same airframe.
//
// Design space: wingspan 500 units, nose at y=-165, tail cone tip at y=+130,
// max fuselage half-width 30 — length/width ratio ~4.8, like a real airliner
// foreshortened by the chase camera.

import { LIVERY_FLEET, clamp } from './config.js';
import { terrainHeightAt } from './world.js';

export function drawAircraftShadow(ctx, state, proj) {
  const p = state.plane;
  const ground = Math.max(0, terrainHeightAt(p.x, p.z));
  const heightAbove = p.alt - ground;
  if (heightAbove > 900) return;
  const pt = proj.project(p.x, p.z, ground + 1);
  if (!pt) return;
  const w = clamp(150 * pt.scale, 8, 240);
  ctx.save();
  ctx.globalAlpha = clamp(0.42 - heightAbove / 2200, 0.06, 0.42);
  ctx.fillStyle = '#0a1420';
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y, w, w * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(pt.x, pt.y, w * 0.16, w * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Fuselage half-width profile: [y, halfWidth] from nose tip to tail cone.
const FUSE_PROFILE = [
  [-165, 0], [-158, 6.5], [-145, 11], [-125, 15], [-95, 19], [-55, 23],
  [-10, 26.5], [35, 29], [70, 30], [95, 27.5], [112, 22], [123, 14],
  [128, 7], [131, 0],
];

function halfWidthAt(y) {
  const pts = FUSE_PROFILE;
  if (y <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (y <= pts[i][0]) {
      const [y0, w0] = pts[i - 1];
      const [y1, w1] = pts[i];
      return w0 + ((w1 - w0) * (y - y0)) / (y1 - y0);
    }
  }
  return 0;
}

// Smooth closed path through points (quadratic curves via midpoints).
function smoothPath(ctx, pts) {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let m = mid(pts[pts.length - 1], pts[0]);
  ctx.moveTo(m[0], m[1]);
  for (let i = 0; i < pts.length; i++) {
    const next = pts[(i + 1) % pts.length];
    m = mid(pts[i], next);
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
  }
  ctx.closePath();
}

function wingShape(ctx, side, u, livery, night) {
  // Swept-back wing: root chord y=-2..58, tip at x=248 with chord y=50..78,
  // a gentle dihedral bow lifting the mid-span, accent winglet at the tip.
  const X = (v) => side * v * u;
  const grad = ctx.createLinearGradient(0, 28 * u, X(248), 64 * u);
  grad.addColorStop(0, livery.body);
  grad.addColorStop(0.7, livery.belly);
  grad.addColorStop(1, livery.accent2);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(X(14), -2 * u);
  ctx.quadraticCurveTo(X(130), 24 * u, X(248), 60 * u);   // leading edge, swept
  ctx.lineTo(X(243), 84 * u);                              // tip chord
  ctx.quadraticCurveTo(X(130), 66 * u, X(16), 58 * u);    // trailing edge
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,60,0.30)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Leading-edge highlight.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2.2 * u;
  ctx.beginPath();
  ctx.moveTo(X(20), 0);
  ctx.quadraticCurveTo(X(130), 26 * u, X(244), 61 * u);
  ctx.stroke();
  // Winglet: accent fin rising from the tip.
  const tipGrad = ctx.createLinearGradient(0, 84 * u, 0, 24 * u);
  tipGrad.addColorStop(0, livery.accent);
  tipGrad.addColorStop(1, livery.tail);
  ctx.fillStyle = tipGrad;
  ctx.beginPath();
  ctx.moveTo(X(248), 62 * u);
  ctx.quadraticCurveTo(X(254), 40 * u, X(246), 24 * u);
  ctx.quadraticCurveTo(X(238), 44 * u, X(235), 82 * u);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,60,0.28)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  // Aileron / flap hinge line + flap-track fairings.
  ctx.strokeStyle = 'rgba(30,40,60,0.22)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(X(40), 46 * u);
  ctx.quadraticCurveTo(X(140), 56 * u, X(237), 74 * u);
  ctx.stroke();
  ctx.fillStyle = 'rgba(60,72,92,0.45)';
  for (let i = 0; i < 3; i++) {
    const fx = X(84 + i * 52);
    const fy = (57 + i * 6) * u;
    ctx.beginPath();
    ctx.ellipse(fx, fy, 9 * u, 3.2 * u, side * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
  if (night > 0.3) { // landing-light wash on the wing root
    const wash = ctx.createRadialGradient(X(46), 28 * u, 4, X(46), 28 * u, 105 * u);
    wash.addColorStop(0, 'rgba(255,244,200,0.30)');
    wash.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = wash;
    ctx.beginPath();
    ctx.ellipse(X(82), 30 * u, 88 * u, 26 * u, side * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function stabiliser(ctx, side, u, livery) {
  // Horizontal stabiliser at the tail cone, swept, accent tip cap.
  const X = (v) => side * v * u;
  const grad = ctx.createLinearGradient(0, 116 * u, X(110), 126 * u);
  grad.addColorStop(0, livery.body);
  grad.addColorStop(1, livery.belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(X(8), 100 * u);
  ctx.quadraticCurveTo(X(62), 106 * u, X(110), 116 * u);
  ctx.lineTo(X(105), 133 * u);
  ctx.quadraticCurveTo(X(58), 130 * u, X(10), 129 * u);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,60,0.30)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = livery.accent;
  ctx.beginPath();
  ctx.moveTo(X(84), 111 * u);
  ctx.quadraticCurveTo(X(98), 113.5 * u, X(110), 116 * u);
  ctx.lineTo(X(105), 133 * u);
  ctx.quadraticCurveTo(X(94), 131 * u, X(82), 129.5 * u);
  ctx.closePath();
  ctx.fill();
  // Elevator hinge line.
  ctx.strokeStyle = 'rgba(30,40,60,0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(X(22), 121 * u);
  ctx.quadraticCurveTo(X(64), 122 * u, X(102), 128 * u);
  ctx.stroke();
}

function enginePod(ctx, side, u, livery, state) {
  // Nacelle under the wing seen from behind: pylon, intake ring, fan disc.
  const x = side * 112 * u;
  const y = 66 * u;
  const rx = 19 * u;
  const ry = 22 * u;
  // Pylon up to the wing underside.
  ctx.fillStyle = livery.belly;
  ctx.beginPath();
  ctx.moveTo(x - 7 * u, y - 14 * u);
  ctx.quadraticCurveTo(x - 4 * u, y - 34 * u, x + side * 14 * u, y - 40 * u);
  ctx.lineTo(x + side * 26 * u, y - 30 * u);
  ctx.quadraticCurveTo(x + 10 * u, y - 22 * u, x + 8 * u, y - 12 * u);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,60,0.25)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Nacelle body.
  const grad = ctx.createLinearGradient(x - rx, y, x + rx, y);
  grad.addColorStop(0, livery.engine);
  grad.addColorStop(0.38, livery.body);
  grad.addColorStop(0.62, '#ffffff');
  grad.addColorStop(1, livery.engine);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(24,32,48,0.42)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Accent band around the nacelle crown.
  ctx.strokeStyle = livery.accent;
  ctx.lineWidth = 4.5 * u;
  ctx.beginPath();
  ctx.ellipse(x, y - 2 * u, rx - 2.5 * u, ry - 2.5 * u, 0, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  // Fan disc.
  const fy = y + 3 * u;
  ctx.fillStyle = '#141a26';
  ctx.beginPath();
  ctx.ellipse(x, fy, 13 * u, 15 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,205,225,0.6)';
  ctx.lineWidth = 1.3;
  const spin = state.time * 26;
  for (let b = 0; b < 9; b++) {
    const a = spin + b * ((Math.PI * 2) / 9);
    ctx.beginPath();
    ctx.moveTo(x, fy);
    ctx.lineTo(x + Math.cos(a) * 11.5 * u, fy + Math.sin(a) * 13.5 * u);
    ctx.stroke();
  }
  ctx.fillStyle = '#d7e1ee';
  ctx.beginPath();
  ctx.arc(x, fy, 3.6 * u, 0, Math.PI * 2);
  ctx.fill();
  if (state.plane.boost) {
    const flame = ctx.createRadialGradient(x, y + 20 * u, 2, x, y + 42 * u, 38 * u);
    flame.addColorStop(0, 'rgba(255,220,150,0.95)');
    flame.addColorStop(0.4, 'rgba(255,140,60,0.75)');
    flame.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.ellipse(x, y + 40 * u, 11 * u, 27 * u, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawHeroAircraft(ctx, state, width, height) {
  const p = state.plane;
  const livery = LIVERY_FLEET[state.liveryIndex];
  const night = state.mission.sky === 'night' ? 1 : state.mission.sky === 'sunset' ? 0.45 : 0;
  const title = state.phase === 'title';
  const span = Math.min(width * 0.45, 585) * (title ? 0.72 : 1);
  const cx = width / 2;
  const bobY = Math.sin(state.time * 1.7) * 3.2;
  const cy = height * (title ? 0.418 : 0.55) - p.pitchDeg * height * 0.0022 + bobY;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((p.bankDeg * 0.72 * Math.PI) / 180);
  const u = span / 500; // unit scale: design span 500

  // Main wings, then stabilisers, then engines under the wings.
  wingShape(ctx, -1, u, livery, night);
  wingShape(ctx, 1, u, livery, night);
  stabiliser(ctx, -1, u, livery);
  stabiliser(ctx, 1, u, livery);
  enginePod(ctx, -1, u, livery, state);
  enginePod(ctx, 1, u, livery, state);

  // Fuselage: long tapered tube, narrow nose far ahead, tail cone near.
  const fuseGrad = ctx.createLinearGradient(-30 * u, 0, 30 * u, 0);
  fuseGrad.addColorStop(0, livery.belly);
  fuseGrad.addColorStop(0.3, livery.body);
  fuseGrad.addColorStop(0.52, '#ffffff');
  fuseGrad.addColorStop(0.78, livery.body);
  fuseGrad.addColorStop(1, livery.belly);
  ctx.fillStyle = fuseGrad;
  ctx.beginPath();
  const outline = [];
  for (const [y, w] of FUSE_PROFILE) outline.push([w * u, y * u]);
  for (let i = FUSE_PROFILE.length - 2; i >= 1; i--) {
    outline.push([-FUSE_PROFILE[i][1] * u, FUSE_PROFILE[i][0] * u]);
  }
  smoothPath(ctx, outline);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,60,0.32)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Spine highlight + rear belly shading for roundness.
  const spine = ctx.createRadialGradient(0, -40 * u, 2, 0, -40 * u, 130 * u);
  spine.addColorStop(0, 'rgba(255,255,255,0.5)');
  spine.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spine;
  ctx.beginPath();
  ctx.ellipse(0, -38 * u, 11 * u, 118 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  const bellyShade = ctx.createRadialGradient(0, 118 * u, 2, 0, 118 * u, 52 * u);
  bellyShade.addColorStop(0, 'rgba(40,50,75,0.20)');
  bellyShade.addColorStop(1, 'rgba(40,50,75,0)');
  ctx.fillStyle = bellyShade;
  ctx.beginPath();
  ctx.ellipse(0, 104 * u, 26 * u, 34 * u, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cheatlines: slim accent ribbons hugging the fuselage contour.
  for (const side of [-1, 1]) {
    for (const [frac, lw, colour] of [[0.95, 4.6, livery.accent], [0.86, 2.0, livery.accent2]]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = lw * u;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let y = -120; y <= 106; y += 6) {
        const x = side * halfWidthAt(y) * frac * u;
        if (y === -120) ctx.moveTo(x, y * u);
        else ctx.lineTo(x, y * u);
      }
      ctx.stroke();
    }
  }

  // Window line along both sides, dots growing toward the camera.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const wy = -112 + t * 212;
      const wx = side * halfWidthAt(wy) * 0.76 * u;
      const wr = (1.9 + t * 1.9) * u;
      ctx.fillStyle = night > 0.25 ? '#ffd98a' : '#22344d';
      ctx.shadowColor = night > 0.25 ? 'rgba(255,200,110,0.95)' : 'transparent';
      ctx.shadowBlur = night > 0.25 ? 7 : 0;
      ctx.beginPath();
      ctx.ellipse(wx, wy * u, wr * 0.8, wr * 1.3, side * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    // Front and rear door outlines.
    ctx.strokeStyle = 'rgba(30,40,60,0.35)';
    ctx.lineWidth = 1.2;
    for (const dy of [-124, 104]) {
      const dx = side * halfWidthAt(dy) * 0.78 * u;
      const dh = (dy < 0 ? 11 : 15) * u;
      ctx.beginPath();
      ctx.ellipse(dx, dy * u, 3.4 * u, dh / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Cockpit windshield: a dark wrap-around visor on the nose.
  const visorGrad = ctx.createLinearGradient(0, -154 * u, 0, -134 * u);
  visorGrad.addColorStop(0, night > 0.25 ? '#3d5a80' : '#2c4a73');
  visorGrad.addColorStop(1, '#101e33');
  ctx.fillStyle = visorGrad;
  ctx.beginPath();
  ctx.moveTo(-11.5 * u, -140 * u);
  ctx.quadraticCurveTo(-11 * u, -153 * u, 0, -154.5 * u);
  ctx.quadraticCurveTo(11 * u, -153 * u, 11.5 * u, -140 * u);
  ctx.quadraticCurveTo(6 * u, -134.5 * u, 0, -134.5 * u);
  ctx.quadraticCurveTo(-6 * u, -134.5 * u, -11.5 * u, -140 * u);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,50,0.5)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Pane dividers + glass highlight.
  ctx.strokeStyle = 'rgba(230,242,255,0.65)';
  ctx.lineWidth = 1.4 * u;
  for (const px of [-5.8, 0, 5.8]) {
    ctx.beginPath();
    ctx.moveTo(px * u, -153 * u);
    ctx.quadraticCurveTo(px * 1.08 * u, -144 * u, px * 1.05 * u, -135.5 * u);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(190,225,255,0.8)';
  ctx.beginPath();
  ctx.ellipse(-4.6 * u, -149 * u, 3.4 * u, 1.7 * u, -0.35, 0, Math.PI * 2);
  ctx.fill();
  // Radome seam near the nose tip.
  ctx.strokeStyle = 'rgba(30,40,60,0.28)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(0, -159 * u, 6.2 * u, 3.4 * u, 0, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Dorsal fillet sweeping forward from the fin along the spine.
  ctx.fillStyle = livery.accent;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(-4.5 * u, 62 * u);
  ctx.quadraticCurveTo(-3 * u, 18 * u, 0, -16 * u);
  ctx.quadraticCurveTo(3 * u, 18 * u, 4.5 * u, 62 * u);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Vertical fin: tall livery blade over the rear fuselage.
  const finGrad = ctx.createLinearGradient(0, 26 * u, 0, 128 * u);
  finGrad.addColorStop(0, livery.accent2);
  finGrad.addColorStop(0.5, livery.accent);
  finGrad.addColorStop(1, livery.tail);
  ctx.fillStyle = finGrad;
  ctx.beginPath();
  ctx.moveTo(-13 * u, 127 * u);
  ctx.quadraticCurveTo(-12.5 * u, 72 * u, -8.5 * u, 38 * u);
  ctx.quadraticCurveTo(-7 * u, 27 * u, 0, 26 * u);
  ctx.quadraticCurveTo(7 * u, 27 * u, 8.5 * u, 38 * u);
  ctx.quadraticCurveTo(12.5 * u, 72 * u, 13 * u, 127 * u);
  ctx.quadraticCurveTo(0, 133 * u, -13 * u, 127 * u);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,60,0.35)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Leading-edge light stripe + rudder hinge line.
  ctx.strokeStyle = 'rgba(255,248,225,0.75)';
  ctx.lineWidth = 2.4 * u;
  ctx.beginPath();
  ctx.moveTo(-11.8 * u, 118 * u);
  ctx.quadraticCurveTo(-11.5 * u, 70 * u, -7.8 * u, 39 * u);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(30,20,40,0.30)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(7.5 * u, 42 * u);
  ctx.quadraticCurveTo(9.5 * u, 80 * u, 10 * u, 122 * u);
  ctx.stroke();
  // Sun disc + ring emblem (the Atlas mark), large on the fin.
  ctx.fillStyle = 'rgba(255,248,225,0.97)';
  ctx.beginPath(); ctx.arc(0, 63 * u, 10.5 * u, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = livery.stripe;
  ctx.lineWidth = 2.6 * u;
  ctx.beginPath(); ctx.arc(0, 63 * u, 14 * u, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = livery.accent;
  ctx.beginPath(); ctx.arc(0, 63 * u, 5.4 * u, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(0, 103 * u);
  ctx.rotate(Math.PI / 2);
  ctx.font = `800 ${13 * u}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,250,238,0.96)';
  ctx.fillText('ATLAS', 0, 4.5 * u);
  ctx.restore();

  // Registration on both sides of the rear fuselage.
  ctx.font = `700 ${9 * u}px system-ui, sans-serif`;
  ctx.fillStyle = livery.stripe;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 21.5 * u, 92 * u);
    ctx.rotate(side * Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillText('SKY·36', 0, 3 * u);
    ctx.restore();
  }

  // APU exhaust at the tail cone tip.
  ctx.fillStyle = livery.engine;
  ctx.beginPath();
  ctx.ellipse(0, 129 * u, 6.5 * u, 4.6 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#141a26';
  ctx.beginPath();
  ctx.ellipse(0, 130 * u, 3.6 * u, 2.6 * u, 0, 0, Math.PI * 2);
  ctx.fill();

  // Landing gear: twin mains under the wing roots (nose gear hidden by the fuselage).
  ctx.strokeStyle = '#39445e';
  ctx.lineWidth = 3.6 * u;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 33 * u, 66 * u);
    ctx.lineTo(side * 45 * u, 118 * u);
    ctx.stroke();
    ctx.fillStyle = livery.belly;
    ctx.beginPath();
    ctx.ellipse(side * 39 * u, 92 * u, 4.6 * u, 17 * u, side * -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c2331';
    ctx.beginPath();
    ctx.ellipse(side * 46 * u, 128 * u, 8 * u, 11 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#aeb9c9';
    ctx.beginPath();
    ctx.arc(side * 46 * u, 128 * u, 3.4 * u, 0, Math.PI * 2);
    ctx.fill();
  }

  // Navigation lights: red port, green starboard, white tail strobe.
  const strobe = (state.time % 1.1) < 0.07;
  const navLight = (x, y, colour, r) => {
    ctx.fillStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  };
  navLight(-245 * u, 72 * u, '#ff3b30', 4.4 * u);
  navLight(245 * u, 72 * u, '#30d158', 4.4 * u);
  if (strobe) navLight(0, 132 * u, '#ffffff', 5.4 * u);
  // Red anti-collision beacon pulse on the spine.
  const beacon = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 3.4));
  ctx.globalAlpha = beacon;
  navLight(0, -24 * u, '#ff453a', 4 * u);
  ctx.globalAlpha = 1;

  ctx.restore();

  // Speed streaks at the frame edges when fast or boosting.
  if (p.speedKt > 215 || p.boost) {
    ctx.save();
    ctx.strokeStyle = p.boost ? 'rgba(255,205,150,0.5)' : 'rgba(255,255,255,0.34)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const seedA = (i * 137.5 + Math.floor(state.time * 9) * 61) % 360;
      const a = (seedA * Math.PI) / 180;
      const r0 = height * (0.34 + ((i * 29) % 40) / 130);
      const len = 26 + (i % 5) * 13;
      ctx.lineWidth = 1.6 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, height * 0.52 + Math.sin(a) * r0 * 0.72);
      ctx.lineTo(cx + Math.cos(a) * (r0 + len), height * 0.52 + Math.sin(a) * (r0 + len) * 0.72);
      ctx.stroke();
    }
    ctx.restore();
  }
}
