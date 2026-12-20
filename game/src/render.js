// render.js — scene composition plus the title, pause and results screens.
// Order: sky, ground, runway, objects, rings, clouds, effects, aircraft, HUD.

import { GAME_TITLE, GAME_SUBTITLE, LIVERY_FLEET, clamp } from './config.js';
import { MISSIONS, FEATS, earnedFeats } from './missions.js';
import {
  makeProjector, drawSkyAndSun, drawGroundTerrain, drawCloudLayer,
  drawWorldObjects, drawCargoTargetMarker, drawTargetRings,
  drawRunwayAndApproachLights, drawContrailRibbon, drawParticlesBirdsAndCargo,
} from './terrain.js';
import { drawHeroAircraft, drawAircraftShadow } from './aircraft.js';
import {
  drawTopBar, drawCompassStrip, drawSpeedAndAltitudeTapes, drawMinimap,
  drawInstrumentPanel, drawFlightPathMarkerAndWarnings, drawHelpOverlay,
  panel, formatClock,
} from './hud.js';

export function renderScene(ctx, state, width, height) {
  const proj = makeProjector(state, width, height);
  ctx.save();
  if (state.shake > 0.01) {
    ctx.translate((Math.random() - 0.5) * 16 * state.shake, (Math.random() - 0.5) * 12 * state.shake);
  }
  drawSkyAndSun(ctx, state, proj);
  drawGroundTerrain(ctx, state, proj);
  drawRunwayAndApproachLights(ctx, state, proj);
  drawCargoTargetMarker(ctx, state, proj);
  drawWorldObjects(ctx, state, proj);
  drawContrailRibbon(ctx, state, proj);
  drawTargetRings(ctx, state, proj);
  drawParticlesBirdsAndCargo(ctx, state, proj);
  drawCloudLayer(ctx, state, proj);
  drawAircraftShadow(ctx, state, proj);
  drawHeroAircraft(ctx, state, width, height);
  ctx.restore();
  drawVignette(ctx, width, height);
  return proj;
}

function drawVignette(ctx, width, height) {
  const grad = ctx.createRadialGradient(
    width / 2, height / 2, height * 0.42, width / 2, height / 2, height * 0.95);
  grad.addColorStop(0, 'rgba(4,8,16,0)');
  grad.addColorStop(1, 'rgba(4,8,16,0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

export function renderFlightHud(ctx, state, width, height) {
  drawTopBar(ctx, state, width);
  drawCompassStrip(ctx, state, width);
  drawSpeedAndAltitudeTapes(ctx, state, width, height);
  drawMinimap(ctx, state, width);
  drawInstrumentPanel(ctx, state, width, height);
  drawFlightPathMarkerAndWarnings(ctx, state, width, height);
  if (state.showHelp) drawHelpOverlay(ctx, width, height);
  if (state.paused) {
    ctx.fillStyle = 'rgba(5,10,20,0.45)';
    ctx.fillRect(0, 0, width, height);
    panel(ctx, width / 2 - 190, height / 2 - 84, 380, 168, 20, 'rgba(8,14,25,0.92)');
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffd166';
    ctx.fillText('PAUSED', width / 2, height / 2 - 18);
    ctx.font = '700 17px system-ui, sans-serif'; ctx.fillStyle = '#dceaff';
    ctx.fillText('P resume · R restart · H help · M mute', width / 2, height / 2 + 22);
    ctx.fillText(state.muted ? 'Sound: OFF' : 'Sound: ON', width / 2, height / 2 + 52);
  }
}

const ROUTE_ICONS = ['☀', '⛰', '☾', '⛈'];
const ROUTE_TAGS = ['DAWN · COAST', 'SUNSET · SNOW RIDGE', 'NIGHT · CITY LIGHTS', 'STORM · SQUALL LINE'];

export function renderTitleScreen(ctx, state, width, height) {
  renderScene(ctx, state, width, height);
  ctx.fillStyle = 'rgba(6,12,24,0.30)';
  ctx.fillRect(0, 0, width, height);

  // Title block.
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.font = `900 ${Math.min(86, width * 0.068)}px system-ui, sans-serif`;
  const titleGrad = ctx.createLinearGradient(0, 40, 0, 140);
  titleGrad.addColorStop(0, '#ffffff');
  titleGrad.addColorStop(0.55, '#ffe3a3');
  titleGrad.addColorStop(1, '#ffb347');
  ctx.fillStyle = titleGrad;
  ctx.fillText(GAME_TITLE, width / 2, 108);
  ctx.shadowBlur = 0;
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillStyle = '#eaf6ff';
  ctx.fillText(GAME_SUBTITLE, width / 2, 142);

  // Scale chips: the numbers that sell the size of the game.
  const chips = ['48 TARGET RINGS', '4 ROUTES', '4 LIVERIES', '12 FEATS', '1,000+ WORLD OBJECTS', 'CARGO DROPS', 'SCORED LANDINGS'];
  ctx.font = '900 14.5px system-ui, sans-serif';
  const chipWidths = chips.map((c) => ctx.measureText(c).width + 30);
  const totalChipW = chipWidths.reduce((a, b) => a + b, 0) + (chips.length - 1) * 10;
  let chipX = width / 2 - totalChipW / 2;
  chips.forEach((chip, i) => {
    panel(ctx, chipX, 160, chipWidths[i], 34, 17, 'rgba(10,20,38,0.78)');
    ctx.fillStyle = i % 2 ? '#8fd8d2' : '#ffd166';
    ctx.fillText(chip, chipX + chipWidths[i] / 2, 182);
    chipX += chipWidths[i] + 10;
  });

  // Route cards.
  const cardW = Math.min(292, width * 0.235), cardH = 196;
  const gap = 18;
  const cardsX = width / 2 - (cardW * MISSIONS.length + gap * (MISSIONS.length - 1)) / 2;
  const cardsY = height - cardH - 118;
  MISSIONS.forEach((mission, i) => {
    const x = cardsX + i * (cardW + gap);
    const selected = i === state.missionIndex;
    panel(ctx, x, cardsY, cardW, cardH, 18,
      selected ? 'rgba(24,36,58,0.94)' : 'rgba(10,17,30,0.80)');
    if (selected) {
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(x, cardsY, cardW, cardH, 18); ctx.stroke();
    }
    ctx.font = '900 25px system-ui, sans-serif';
    ctx.fillStyle = ['#ffb347', '#ff8c5a', '#bfe3ff', '#9fd8c9'][i];
    ctx.fillText(`${ROUTE_ICONS[i]}  ${i + 1}. ${mission.name}`, x + cardW / 2, cardsY + 44);
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.fillStyle = '#8fd8d2';
    ctx.fillText(ROUTE_TAGS[i], x + cardW / 2, cardsY + 70);
    ctx.font = '600 15.5px system-ui, sans-serif';
    ctx.fillStyle = '#dceaff';
    wrapText(ctx, mission.brief, x + cardW / 2, cardsY + 100, cardW - 40, 21);
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillStyle = '#ffd9a0';
    ctx.fillText(`12 rings · par ${formatClock(mission.parSeconds)} · wind ${mission.windBase} kt`,
      x + cardW / 2, cardsY + cardH - 20);
  });

  // Livery selector strip.
  const stripY = height - 96;
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.fillStyle = '#eaf6ff';
  ctx.fillText('Q / E  LIVERY:', width / 2 - 330, stripY + 6);
  LIVERY_FLEET.forEach((livery, i) => {
    const x = width / 2 - 228 + i * 148;
    const selected = i === state.liveryIndex;
    panel(ctx, x, stripY - 18, 136, 40, 12, selected ? 'rgba(24,36,58,0.95)' : 'rgba(10,17,30,0.78)');
    if (selected) {
      ctx.strokeStyle = livery.accent; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.roundRect(x, stripY - 18, 136, 40, 12); ctx.stroke();
    }
    ctx.fillStyle = livery.accent;
    ctx.beginPath(); ctx.arc(x + 18, stripY + 2, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = livery.accent2;
    ctx.beginPath(); ctx.arc(x + 18, stripY + 2, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.font = '800 13.5px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(livery.name, x + 34, stripY + 7);
    ctx.textAlign = 'center';
  });

  const pulse = 0.72 + Math.sin(state.time * 3.4) * 0.28;
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.font = '900 25px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 10;
  ctx.fillText('PRESS ENTER OR CLICK TO TAKE OFF', width / 2, height - 30);
  ctx.restore();
  ctx.font = '700 14.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(234,246,255,0.92)';
  ctx.fillText('Arrows / WASD fly · Mouse steers · SHIFT throttle · SPACE cargo · B boost · H help',
    width / 2, height - 58);
}

function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, cx, yy);
      line = word; yy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, cx, yy);
}

export function renderResultsScreen(ctx, state, width, height) {
  renderScene(ctx, state, width, height);
  renderFlightHud(ctx, state, width, height);
  ctx.fillStyle = 'rgba(5,10,20,0.42)';
  ctx.fillRect(0, 0, width, height);
  const w = 680, h = 503, x = width / 2 - w / 2, y = height / 2 - h / 2;
  panel(ctx, x, y, w, h, 22, 'rgba(8,14,25,0.94)');
  ctx.textAlign = 'center';
  const crashed = state.phase === 'crashed';
  ctx.font = '900 42px system-ui, sans-serif';
  ctx.fillStyle = crashed ? '#ff8a7a' : '#2ee6a8';
  ctx.fillText(crashed ? 'FLIGHT OVER' : 'TOUCHDOWN!', width / 2, y + 62);
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillStyle = '#dceaff';
  ctx.fillText(state.finishReason, width / 2, y + 94);

  // Stars.
  for (let i = 0; i < 3; i++) {
    const sx = width / 2 + (i - 1) * 86, sy = y + 148;
    drawStar(ctx, sx, sy, 34, i < state.stars ? '#ffd166' : 'rgba(150,170,195,0.35)');
  }

  const rows = [
    ['Final score', state.score.toLocaleString('en-US')],
    ['Rings cleared', `${state.ringsHit} / ${state.rings.length}  (${state.ringsCentred} dead centre)`],
    ['Best combo', `×${state.bestCombo.toFixed(1)}`],
    ['Cargo delivered', `${state.cargo.scored} / ${state.cargo.dropped} dropped`],
    ['Flight time', `${formatClock(state.elapsed)}  (par ${formatClock(state.mission.parSeconds)})`],
    ['Fuel remaining', `${Math.round(state.plane.fuel)}%`],
  ];
  if (state.landing) {
    rows.push(['Landing grade',
      `${state.landing.grade} · sink ${Math.abs(Math.round(state.landing.sinkFpm))} fpm · ${Math.abs(Math.round(state.landing.centreOffsetM))} m off centre`]);
  }
  const feats = earnedFeats(state);
  rows.push([`Feats earned (${feats.length}/${FEATS.length})`,
    feats.length ? feats.slice(0, 3).map((f) => f.name).join(' · ') + (feats.length > 3 ? ` +${feats.length - 3}` : '') : 'none yet']);
  rows.forEach(([name, value], i) => {
    const ry = y + 212 + i * 33;
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillStyle = '#9fc3e8'; ctx.textAlign = 'left';
    ctx.fillText(name, x + 56, ry);
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'right';
    ctx.fillText(value, x + w - 56, ry);
  });
  ctx.textAlign = 'center';
  const pulse = 0.72 + Math.sin(state.time * 3.4) * 0.28;
  ctx.save(); ctx.globalAlpha = pulse;
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('ENTER fly again · 1/2/3/4 change route · Q/E livery', width / 2, y + h - 30);
  ctx.restore();
}

function drawStar(ctx, cx, cy, r, colour) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + i * Math.PI / 5;
    const radius = i % 2 === 0 ? r : r * 0.46;
    const px = cx + Math.cos(angle) * radius, py = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.shadowColor = colour;
  ctx.shadowBlur = 14;
  ctx.fill();
  ctx.shadowBlur = 0;
}

export function renderFrame(ctx, state, width, height) {
  if (state.phase === 'title') renderTitleScreen(ctx, state, width, height);
  else if (state.phase === 'finished' || state.phase === 'crashed') renderResultsScreen(ctx, state, width, height);
  else {
    renderScene(ctx, state, width, height);
    renderFlightHud(ctx, state, width, height);
  }
}
