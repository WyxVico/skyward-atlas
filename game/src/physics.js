// physics.js — flight model: throttle, pitch, bank-turns, stall, wind gusts,
// ring detection, cargo ballistics, ground collision and the landing check.

import { FLIGHT_LIMITS, SCORE_VALUES, clamp, angleDeltaDeg } from './config.js';
import { terrainHeightAt, updateBirds } from './world.js';
import { gradeLanding, computeStars } from './missions.js';

export function headingVector(headingDeg) {
  const rad = (headingDeg * Math.PI) / 180;
  return { x: Math.sin(rad), z: -Math.cos(rad) };
}

export function distanceTo(state, x, z) {
  return Math.hypot(x - state.plane.x, z - state.plane.z);
}

export function bearingTo(state, x, z) {
  const deg = (Math.atan2(x - state.plane.x, -(z - state.plane.z)) * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}

function pushMessage(state, text, banner = false) {
  if (banner) { state.banner = text; state.bannerTimer = 2.6; }
  else { state.message = text; state.messageTimer = 3.2; }
}

export function burstParticles(state, x, z, alt, colour, count = 42) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, sp = 14 + Math.random() * 46;
    state.particles.push({
      x, z, alt, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp,
      vy: (Math.random() - 0.35) * 30, life: 0.9 + Math.random() * 0.8,
      maxLife: 1.7, colour, size: 2 + Math.random() * 3.4,
    });
  }
}

export function dropCargo(state, events) {
  if (state.cargo.carried <= 0 || state.phase !== 'flying') return;
  const p = state.plane, fwd = headingVector(p.heading);
  const speedMs = p.speedKt * 0.514;
  state.cargo.carried--; state.cargo.dropped++;
  state.cargoDrops.push({
    x: p.x, z: p.z, alt: p.alt - 8,
    vx: fwd.x * speedMs * 0.82, vz: fwd.z * speedMs * 0.82, vy: -4,
    landed: false, scored: false, sway: Math.random() * 6,
  });
  pushMessage(state, `Cargo away! ${state.cargo.carried} crate${state.cargo.carried === 1 ? '' : 's'} left`);
  events.push('cargo-drop');
}

function updateCargoDrops(state, dt, events) {
  const target = state.mission.cargoTarget;
  for (const drop of state.cargoDrops) {
    if (drop.landed) continue;
    drop.vy = Math.max(drop.vy - 22 * dt, -26); // parachute caps the fall
    drop.vx *= (1 - 0.55 * dt); drop.vz *= (1 - 0.55 * dt);
    drop.x += drop.vx * dt; drop.z += drop.vz * dt; drop.alt += drop.vy * dt;
    drop.sway += dt * 2.2;
    const ground = Math.max(0, terrainHeightAt(drop.x, drop.z));
    if (drop.alt <= ground + 4) {
      drop.alt = ground + 4; drop.landed = true;
      const d = Math.hypot(drop.x - target.x, drop.z - target.z);
      if (d < 150) {
        const pts = d < 65 ? SCORE_VALUES.cargoBullseye : SCORE_VALUES.cargoNear;
        state.score += pts; state.cargo.scored++;
        pushMessage(state, d < 65 ? `BULLSEYE on ${target.label}! +${pts}` : `Cargo delivered to ${target.label} +${pts}`, true);
        burstParticles(state, drop.x, drop.z, drop.alt + 16, '#ffd166', 52);
        events.push('cargo-score');
      } else {
        pushMessage(state, `Cargo landed ${Math.round(d)} m from ${target.label}`);
        events.push('cargo-miss');
      }
    }
  }
}

function checkRingPass(state, events) {
  const ring = state.rings[state.nextRing];
  if (!ring) return;
  const p = state.plane;
  const d = Math.hypot(ring.x - p.x, ring.z - p.z);
  const altErr = Math.abs(ring.alt - p.alt);
  // Crossing the ring plane: distance bottoms out, then grows again.
  const crossed = d > state.prevRingDistance + 2 && state.prevRingDistance < 320;
  if ((d < 46 && altErr < ring.radius) || (crossed && state.prevRingDistance < 120)) {
    const centreErr = Math.hypot(state.prevRingDistance, altErr);
    if (centreErr < ring.radius * 1.25) {
      ring.passed = true; state.ringsHit++;
      const centred = centreErr < 26;
      if (centred) state.ringsCentred++;
      const pts = Math.round((SCORE_VALUES.ringBase + (centred ? SCORE_VALUES.ringCentreBonus : 0)) * state.combo);
      state.score += pts;
      state.combo = Math.min(4, state.combo + 0.5);
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      pushMessage(state, centred ? `DEAD CENTRE! Ring ${ring.index + 1} +${pts}` : `Ring ${ring.index + 1} cleared +${pts}`, centred);
      burstParticles(state, ring.x, ring.z, ring.alt, centred ? '#ffd166' : '#5eead4', centred ? 70 : 44);
      events.push(centred ? 'ring-centre' : 'ring');
      state.nextRing++; state.prevRingDistance = Infinity;
      if (state.nextRing >= state.rings.length) {
        state.phase = 'landing';
        pushMessage(state, `All rings done — land on ${state.mission.runway.name}`, true);
        events.push('landing-phase');
      }
      return;
    }
  }
  if (crossed && state.prevRingDistance >= 120 && d > 420) {
    ring.missed = true; state.combo = 1;
    pushMessage(state, `Ring ${ring.index + 1} missed — combo reset`);
    events.push('ring-miss');
    state.nextRing++; state.prevRingDistance = Infinity;
    if (state.nextRing >= state.rings.length) state.phase = 'landing';
    return;
  }
  state.prevRingDistance = Math.min(state.prevRingDistance, d);
  if (d > 900) state.prevRingDistance = d;
}

function checkLandingOrCrash(state, events) {
  const p = state.plane, r = state.mission.runway;
  const ground = Math.max(0, terrainHeightAt(p.x, p.z));
  // Runway-local coordinates: along / across the strip.
  const rad = (r.heading * Math.PI) / 180;
  const dx = p.x - r.x, dz = p.z - r.z;
  const along = dx * Math.sin(rad) - dz * Math.cos(rad);
  const across = dx * Math.cos(rad) + dz * Math.sin(rad);
  const onStrip = Math.abs(along) < r.length / 2 + 60 && Math.abs(across) < r.width / 2 + 26;
  const stripAlt = 46;
  if (state.phase === 'landing' && onStrip && p.alt <= stripAlt + 10) {
    const touchdown = {
      sinkFpm: p.verticalSpeedFpm, centreOffsetM: across,
      speedKt: p.speedKt, headingErrorDeg: Math.abs(angleDeltaDeg(p.heading, r.heading)),
    };
    const verdict = gradeLanding(touchdown);
    state.landing = { ...touchdown, ...verdict };
    const timeBonus = Math.max(0, Math.round((state.mission.parSeconds - state.elapsed) * SCORE_VALUES.timeBonusPerSecond));
    state.score += verdict.points + timeBonus;
    state.phase = 'finished';
    state.finishReason = `${verdict.grade} landing on ${r.name}`;
    state.stars = computeStars(state);
    burstParticles(state, p.x, p.z, p.alt + 10, '#a7f3d0', 60);
    events.push('landed');
    return;
  }
  if (p.alt <= ground + 7 && !(state.phase === 'landing' && onStrip)) {
    state.phase = 'crashed';
    state.finishReason = ground < 2 ? 'Ditched in the sea' : 'Struck the terrain';
    state.stars = computeStars(state);
    state.shake = 1;
    burstParticles(state, p.x, p.z, p.alt + 12, '#fb923c', 80);
    events.push('crashed');
  }
}

export function updateFlight(state, input, dt) {
  const events = [];
  if (state.phase !== 'flying' && state.phase !== 'landing') return events;
  const p = state.plane, L = FLIGHT_LIMITS;

  // --- controls: bank rolls into a turn, pitch trades speed for height ---
  const bankTarget = input.roll * L.maxBankDeg;
  p.bankDeg += (bankTarget - p.bankDeg) * Math.min(1, dt * 3.4);
  const pitchTarget = input.pitch * L.maxPitchDeg;
  p.pitchDeg += (pitchTarget - p.pitchDeg) * Math.min(1, dt * 2.6);
  if (input.throttleUp) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
  p.boost = input.boost && p.fuel > 1;

  // --- wind gusts push the nose around, stronger on the alpine route ---
  state.gustPhase += dt * (0.6 + state.mission.gustStrength * 0.5);
  const gust = Math.sin(state.gustPhase * 1.7) * Math.sin(state.gustPhase * 0.43 + 2)
    * state.mission.gustStrength;
  state.windKt = Math.max(0, state.mission.windBase + gust * 9);
  p.bankDeg += gust * dt * 3.4;
  p.pitchDeg += Math.sin(state.gustPhase * 2.3) * state.mission.gustStrength * dt * 1.1;

  // --- airspeed: engine thrust vs drag vs gravity along the flight path ---
  const thrust = p.throttle * (p.boost ? 62 : 38);
  const drag = (p.speedKt - 55) * 0.16;
  const gravity = Math.sin((p.pitchDeg * Math.PI) / 180) * 58;
  p.speedKt = clamp(p.speedKt + (thrust - drag - gravity) * dt, L.minSpeedKt, L.maxSpeedKt);
  p.stall = p.speedKt < L.stallSpeedKt;
  if (p.stall) { p.pitchDeg -= dt * 16; p.bankDeg += Math.sin(state.time * 7) * dt * 22; }

  // --- heading from bank (coordinated turn), position from speed ---
  const turnRate = Math.tan((p.bankDeg * Math.PI) / 180) * (155 / Math.max(70, p.speedKt)) * 26;
  p.heading = ((p.heading + turnRate * dt) % 360 + 360) % 360;
  const speedMs = p.speedKt * 0.514;
  const fwd = headingVector(p.heading);
  p.x += fwd.x * speedMs * dt;
  p.z += fwd.z * speedMs * dt;
  const climbMs = Math.sin((p.pitchDeg * Math.PI) / 180) * speedMs * (p.stall ? 0.25 : 1)
    - (p.stall ? 13 : 0);
  p.alt = clamp(p.alt + climbMs * dt, 0, L.ceilingM);
  p.verticalSpeedFpm = climbMs * 196.85;

  // --- fuel, score clock, world life ---
  p.fuel = Math.max(0, p.fuel - L.fuelBurnPerSecond * (0.35 + p.throttle) * (p.boost ? L.boostFuelMultiplier : 1) * dt);
  if (p.fuel <= 0) { p.throttle = Math.min(p.throttle, 0.12); if (!state.fuelWarned) { pushMessage(state, 'Fuel empty — glide her home!', true); state.fuelWarned = true; } }
  state.elapsed += dt;
  state.score += Math.round(dt * 6 * state.combo);

  // Contrail ribbon behind the wingtips.
  state.contrail.unshift({ x: p.x, z: p.z, alt: p.alt, bank: p.bankDeg, heading: p.heading, age: 0 });
  if (state.contrail.length > 90) state.contrail.pop();
  for (const c of state.contrail) c.age += dt;

  updateCargoDrops(state, dt, events);
  updateBirds(state, dt);
  checkRingPass(state, events);
  checkLandingOrCrash(state, events);

  for (const particle of state.particles) {
    particle.x += particle.vx * dt; particle.z += particle.vz * dt;
    particle.alt += particle.vy * dt; particle.vy -= 9 * dt; particle.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  return events;
}

export function simulateHeadlessRoute(state, seconds = 30) {
  // Pure-logic sanity path used by tests: autopilot toward each ring.
  const input = { roll: 0, pitch: 0, throttleUp: false, throttleDown: false, boost: false };
  const steps = Math.floor(seconds * 30);
  for (let i = 0; i < steps; i++) {
    const ring = state.rings[state.nextRing];
    if (ring) {
      const err = angleDeltaDeg(bearingTo(state, ring.x, ring.z), state.plane.heading);
      input.roll = clamp(err / 26, -1, 1);
      input.pitch = clamp((ring.alt - state.plane.alt) / 170, -0.8, 0.8);
    }
    updateFlight(state, input, 1 / 30);
    if (state.phase !== 'flying' && state.phase !== 'landing') break;
  }
  return state;
}
