// shots.js — deterministic screenshot scenes (?shot=cover|title|night|landing).
// Each arranges a real game state at a rich moment and freezes time, so the
// screenshots in screenshots/ are honest renders of the game's own code.

import { MISSIONS, createGameState } from './missions.js';
import { headingVector, bearingTo, burstParticles } from './physics.js';

function placeBeforeRing(state, ringIndex, distanceM, altOffset = 0) {
  const ring = state.rings[ringIndex];
  const prev = ringIndex > 0 ? state.rings[ringIndex - 1] : state.mission.start;
  const approachHeading = bearingTo(
    { plane: { x: prev.x, z: prev.z } }, ring.x, ring.z);
  const back = headingVector(approachHeading);
  state.plane.x = ring.x - back.x * distanceM;
  state.plane.z = ring.z - back.z * distanceM;
  state.plane.alt = ring.alt + altOffset;
  state.plane.heading = approachHeading;
  state.nextRing = ringIndex;
  state.rings.forEach((r, i) => { r.passed = i < ringIndex; r.missed = false; });
  state.ringsHit = ringIndex;
  return ring;
}

function addDeterministicBirds(state, count = 9) {
  const p = state.plane;
  const fwd = headingVector(p.heading);
  const right = { x: fwd.z * -1, z: fwd.x };
  state.birds = [];
  for (let i = 0; i < count; i++) {
    state.birds.push({
      x: p.x + fwd.x * (950 + i * 55) + right.x * (-520 + (i % 3) * 90),
      z: p.z + fwd.z * (950 + i * 55) + right.z * (-520 + (i % 3) * 90),
      alt: p.alt + 60 + (i % 4) * 26,
      heading: p.heading + 150, flap: i * 0.9, speed: 16,
    });
  }
}

function addContrailTrail(state) {
  const p = state.plane;
  const fwd = headingVector(p.heading);
  state.contrail = [];
  for (let i = 0; i < 46; i++) {
    state.contrail.push({
      x: p.x - fwd.x * i * 26, z: p.z - fwd.z * i * 26,
      alt: p.alt + Math.sin(i * 0.4) * 4, bank: p.bankDeg,
      heading: p.heading, age: i * 0.14,
    });
  }
}

export function buildCoverShot() {
  // Sunset coast, big aircraft, golden ring dead ahead, runway beyond it.
  const state = createGameState(0, 0);
  state.mission = { ...MISSIONS[0], sky: 'sunset' };
  state.phase = 'flying';
  const runway = state.mission.runway;
  const fwd = headingVector(runway.heading);
  const right = { x: fwd.z * -1, z: fwd.x };
  state.plane.x = runway.x - fwd.x * 2350 - right.x * 340;
  state.plane.z = runway.z - fwd.z * 2350 - right.z * 340;
  state.plane.alt = 470;
  state.plane.heading = runway.heading;
  state.plane.speedKt = 188;
  state.plane.bankDeg = -15;
  state.plane.pitchDeg = 3;
  state.plane.throttle = 0.74;
  state.plane.verticalSpeedFpm = 620;
  state.plane.fuel = 68;
  state.nextRing = 8;
  state.rings.forEach((ring, i) => {
    ring.passed = i < 8; ring.missed = false;
    if (i >= 8) { // thread the last rings down the approach path
      const d = 500 + (i - 8) * 560;
      const ringFwd = headingVector(state.plane.heading);
      ring.x = state.plane.x + ringFwd.x * d;
      ring.z = state.plane.z + ringFwd.z * d;
      ring.alt = 505 - (i - 8) * 58;
    }
  });
  state.ringsHit = 8;
  state.ringsCentred = 3;
  state.score = 18450;
  state.combo = 2.5; state.bestCombo = 3;
  state.elapsed = 167;
  state.cargo = { carried: 2, dropped: 1, scored: 1 };
  state.windKt = 9;
  state.banner = 'RING 9 — DEAD AHEAD';
  state.bannerTimer = 2.4;
  state.time = 41.2;
  addDeterministicBirds(state);
  addContrailTrail(state);
  return state;
}

export function buildTitleShot() {
  const state = createGameState(1, 2);
  state.phase = 'title';
  placeBeforeRing(state, 1, 1250, 40);
  state.plane.bankDeg = -19;
  state.plane.pitchDeg = 5;
  state.plane.speedKt = 196;
  state.time = 24.05;
  addDeterministicBirds(state, 7);
  addContrailTrail(state);
  return state;
}

export function buildNightShot() {
  // Night Mail over the lit city: instruments glowing, teal rings ahead.
  const state = createGameState(2, 3);
  state.phase = 'flying';
  state.plane.x = 120;
  state.plane.z = -2520;
  state.plane.alt = 700;
  state.plane.heading = 80;
  state.plane.bankDeg = 15;
  state.plane.pitchDeg = 2;
  state.plane.speedKt = 174;
  state.plane.throttle = 0.66;
  state.plane.verticalSpeedFpm = 380;
  state.plane.fuel = 74;
  const fwd = headingVector(state.plane.heading);
  state.nextRing = 4;
  state.rings.forEach((ring, i) => {
    ring.passed = i < 4; ring.missed = false;
    if (i >= 4) {
      const d = 560 + (i - 4) * 780;
      ring.x = state.plane.x + fwd.x * d + (i - 4) * 130;
      ring.z = state.plane.z + fwd.z * d;
      ring.alt = 742 + (i - 4) * 30;
    }
  });
  state.ringsHit = 4;
  state.ringsCentred = 2;
  state.score = 11200;
  state.combo = 2; state.bestCombo = 2.5;
  state.elapsed = 104;
  state.cargo = { carried: 3, dropped: 0, scored: 0 };
  state.windKt = 8;
  state.message = 'Night Mail over Portside — follow the beacon rings';
  state.messageTimer = 3;
  state.time = 57.9;
  addContrailTrail(state);
  return state;
}

export function buildLandingShot() {
  // Final approach at dawn: runway filling the windscreen, PAPI lit.
  const state = createGameState(0, 1);
  state.phase = 'landing';
  const runway = state.mission.runway;
  const fwd = headingVector(runway.heading);
  const thresholdAlong = -runway.length / 2;
  const threshold = {
    x: runway.x + fwd.x * thresholdAlong,
    z: runway.z + fwd.z * thresholdAlong,
  };
  const right = { x: fwd.z * -1, z: fwd.x };
  state.plane.x = threshold.x - fwd.x * 1520 + right.x * 540;
  state.plane.z = threshold.z - fwd.z * 1520 + right.z * 540;
  state.plane.alt = 312;
  state.plane.heading = runway.heading;
  state.plane.speedKt = 121;
  state.plane.bankDeg = -4;
  state.plane.pitchDeg = -3;
  state.plane.throttle = 0.34;
  state.plane.verticalSpeedFpm = -640;
  state.plane.fuel = 41;
  state.nextRing = state.rings.length;
  state.rings.forEach((ring) => { ring.passed = true; });
  state.ringsHit = 11;
  state.ringsCentred = 5;
  state.score = 26780;
  state.combo = 3; state.bestCombo = 3.5;
  state.elapsed = 198;
  state.cargo = { carried: 1, dropped: 2, scored: 2 };
  state.windKt = 6;
  state.banner = 'FINAL APPROACH · RWY 02';
  state.bannerTimer = 2.4;
  state.time = 88.4;
  addContrailTrail(state);
  return state;
}

export const SHOT_BUILDERS = {
  cover: buildCoverShot,
  title: buildTitleShot,
  night: buildNightShot,
  landing: buildLandingShot,
};

export function stateForShotQuery(search) {
  const params = new URLSearchParams(search);
  const shot = params.get('shot');
  if (!shot || !SHOT_BUILDERS[shot]) return null;
  const state = SHOT_BUILDERS[shot]();
  state.shotMode = shot;
  return state;
}
