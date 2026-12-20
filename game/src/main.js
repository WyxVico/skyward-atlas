// main.js — boot, game loop, screen flow and wiring between input, physics,
// audio and rendering. Skyward Atlas: 48 rings, 4 routes, 4 liveries, 12 feats.

import { LIVERY_FLEET } from './config.js';
import { MISSIONS, createGameState, resetForMission } from './missions.js';
import { updateFlight, dropCargo } from './physics.js';
import { createInputState, attachInput, readFlightControls, drainPressedKeys } from './input.js';
import {
  createAudioEngine, ensureAudioStarted, updateEngineAndWind, updateMusicPad,
  playRingChime, playCargoWhistle, playSuccessFanfare, playStallWarning,
  playThud, playClick, setMuted,
} from './audio.js';
import { renderFrame } from './render.js';
import { stateForShotQuery } from './shots.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const ctx = canvas.getContext('2d');

let viewWidth = 1280, viewHeight = 800;
function resizeCanvasToWindow() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  viewWidth = window.innerWidth;
  viewHeight = window.innerHeight;
  canvas.width = Math.round(viewWidth * dpr);
  canvas.height = Math.round(viewHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeCanvasToWindow);
resizeCanvasToWindow();

const shotState = stateForShotQuery(window.location.search);
let state = shotState || createGameState(0, 0);
const input = createInputState();
const audio = createAudioEngine();
let stallBeepTimer = 0;
let statusTimer = 0;

attachInput(input, canvas, () => state.time);

function startRoute(missionIndex) {
  const muted = state.muted;
  state = resetForMission(state, missionIndex);
  state.muted = muted;
  state.banner = `${MISSIONS[missionIndex].name.toUpperCase()} — RING 1 AHEAD`;
  state.bannerTimer = 2.8;
  ensureAudioStarted(audio);
  playClick(audio);
  announce(`Takeoff on ${MISSIONS[missionIndex].name}. Fly through 12 rings, then land.`);
}

function selectRouteOnTitle(missionIndex) {
  const livery = state.liveryIndex, muted = state.muted;
  state = createGameState(missionIndex, livery);
  state.muted = muted;
  playClick(audio);
}

function cycleLivery(step) {
  state.liveryIndex = (state.liveryIndex + step + LIVERY_FLEET.length) % LIVERY_FLEET.length;
  state.message = `Livery: ${LIVERY_FLEET[state.liveryIndex].name}`;
  state.messageTimer = 2.2;
  playClick(audio);
}

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function handlePressedKeys() {
  for (const code of drainPressedKeys(input)) {
    ensureAudioStarted(audio);
    if (code === 'KeyM') {
      state.muted = !state.muted;
      setMuted(audio, state.muted);
      state.message = state.muted ? 'Sound off' : 'Sound on';
      state.messageTimer = 1.8;
      continue;
    }
    if (code === 'KeyH') { state.showHelp = !state.showHelp; continue; }
    if (code === 'KeyQ') { cycleLivery(-1); continue; }
    if (code === 'KeyE') { cycleLivery(1); continue; }
    if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3' || code === 'Digit4') {
      const index = Number(code.slice(-1)) - 1;
      if (state.phase === 'title') selectRouteOnTitle(index);
      else startRoute(index);
      continue;
    }
    if (state.phase === 'title') {
      if (code === 'Enter' || code === 'Space' || code === 'PointerDown') {
        if (code === 'PointerDown') {
          // Clicking a route card starts that route.
          const cardH = 196, cardsY = viewHeight - cardH - 118;
          const cardW = Math.min(292, viewWidth * 0.235), gap = 18;
          const cardsX = viewWidth / 2 - (cardW * MISSIONS.length + gap * (MISSIONS.length - 1)) / 2;
          for (let i = 0; i < MISSIONS.length; i++) {
            const x = cardsX + i * (cardW + gap);
            if (input.clickX >= x && input.clickX <= x + cardW
              && input.clickY >= cardsY && input.clickY <= cardsY + cardH) {
              state.missionIndex = i;
            }
          }
        }
        startRoute(state.missionIndex);
      }
      continue;
    }
    if (state.phase === 'finished' || state.phase === 'crashed') {
      if (code === 'Enter' || code === 'Space' || code === 'PointerDown') startRoute(state.missionIndex);
      continue;
    }
    // In flight.
    if (code === 'KeyP' || code === 'Escape') state.paused = !state.paused;
    else if (code === 'KeyR') startRoute(state.missionIndex);
    else if (code === 'Space' && !state.paused) {
      const events = [];
      dropCargo(state, events);
      if (events.includes('cargo-drop')) playCargoWhistle(audio);
    }
  }
}

function playEventSounds(events) {
  for (const event of events) {
    if (event === 'ring') playRingChime(audio, false);
    else if (event === 'ring-centre') playRingChime(audio, true);
    else if (event === 'cargo-score') playSuccessFanfare(audio);
    else if (event === 'landing-phase') playSuccessFanfare(audio);
    else if (event === 'landed') { playThud(audio); playSuccessFanfare(audio); }
    else if (event === 'crashed') playThud(audio);
  }
}

let lastTimestamp = performance.now();
function gameLoop(timestamp) {
  requestAnimationFrame(gameLoop);
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;

  if (state.shotMode) { // frozen deterministic screenshot scene
    renderFrame(ctx, state, viewWidth, viewHeight);
    return;
  }

  handlePressedKeys();
  const flying = (state.phase === 'flying' || state.phase === 'landing') && !state.paused;
  if (!state.paused) {
    state.time += dt;
    state.messageTimer = Math.max(0, state.messageTimer - dt);
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    state.shake = Math.max(0, state.shake - dt * 1.6);
    if (flying) {
      readFlightControls(input, state.time);
      const events = updateFlight(state, input, dt);
      playEventSounds(events);
      if (state.plane.stall) {
        stallBeepTimer -= dt;
        if (stallBeepTimer <= 0) { playStallWarning(audio); stallBeepTimer = 0.85; }
      }
    } else if (state.phase === 'title') {
      // Gentle title drift: bank sway so the scene behind the cards lives.
      state.plane.bankDeg = Math.sin(state.time * 0.45) * 13;
      state.plane.pitchDeg = 3 + Math.sin(state.time * 0.6) * 2;
    }
  }
  updateEngineAndWind(audio, state.plane, flying);
  updateMusicPad(audio, dt, flying || state.phase === 'title');

  statusTimer -= dt;
  if (statusTimer <= 0 && flying) {
    statusTimer = 4;
    announce(`Altitude ${Math.round(state.plane.alt * 3.28084)} feet, speed ${Math.round(state.plane.speedKt)} knots, heading ${Math.round(state.plane.heading)} degrees, ring ${Math.min(state.nextRing + 1, 12)} of 12.`);
  }
  renderFrame(ctx, state, viewWidth, viewHeight);
}
requestAnimationFrame(gameLoop);
