// world.js — the living map: coastline, islands, snow ridge, city, harbour,
// lighthouse, wind turbines, boats and birds. Everything is seeded, so every
// route flies over the same recognisable country each time.

import { hash2, seededRandom, clamp } from './config.js';

export const ISLANDS = [
  { x: -2300, z: -600, r: 620, h: 120 }, { x: -2750, z: -3300, r: 520, h: 95 },
  { x: -1950, z: -5600, r: 700, h: 140 }, { x: -3200, z: 1500, r: 560, h: 80 },
];
export const CITY_CENTRES = [
  { x: 1750, z: -2100, r: 780, name: 'Portside' },
  { x: 650, z: -5050, r: 620, name: 'Milltown' },
  { x: -250, z: 1250, r: 480, name: 'Ferrywick' },
];
// Airfield plateaus: ground is graded flat to strip altitude around each runway.
export const AIRFIELD_PLATEAUS = [
  { x: 1500, z: -8600, alt: 46, r: 1500 },
  { x: 1450, z: -8750, alt: 46, r: 1500 },
  { x: 1550, z: -8850, alt: 46, r: 1500 },
];
export const LIGHTHOUSE = { x: -1180, z: -2950 };
export const HARBOUR = { x: -980, z: -3380 };

export function coastlineX(z) {
  return -1250 + Math.sin(z * 0.00042) * 420 + Math.sin(z * 0.0013 + 1.7) * 160;
}

export function terrainHeightAt(x, z) {
  // Ocean floor, beach, rolling farmland, then the eastern snow ridge.
  let h = -14;
  const coast = coastlineX(z);
  const inland = x - coast;
  if (inland > 0) {
    h = 6 + Math.min(150, inland * 0.045)
      + Math.sin(x * 0.0011 + z * 0.0007) * 26
      + Math.sin(z * 0.0021) * 14;
    const ridge = clamp((x - 2650) / 1600, 0, 1);
    h += ridge * ridge * (470 + Math.sin(z * 0.0016 + 2.0) * 150 + Math.sin(x * 0.004) * 50);
  }
  for (const island of ISLANDS) {
    const d = Math.hypot(x - island.x, z - island.z);
    if (d < island.r) h = Math.max(h, island.h * Math.cos((d / island.r) * Math.PI * 0.5) ** 2 - 6);
  }
  // Flatten the ground under each city so buildings sit level.
  for (const city of CITY_CENTRES) {
    const d = Math.hypot(x - city.x, z - city.z);
    if (d < city.r) h = h * (d / city.r) + 42 * (1 - d / city.r);
  }
  for (const field of AIRFIELD_PLATEAUS) {
    const d = Math.hypot(x - field.x, z - field.z);
    if (d < field.r) {
      const t = Math.min(1, Math.max(0, (d - field.r * 0.45) / (field.r * 0.55)));
      h = field.alt * (1 - t * t) + h * t * t;
    }
  }
  return h;
}

export function terrainKindAt(x, z, height) {
  if (height < 1) return 'sea';
  if (height < 12) return 'sand';
  if (height > 665) return 'snow';
  if (height > 360) return 'rock';
  for (const city of CITY_CENTRES) {
    if (Math.hypot(x - city.x, z - city.z) < city.r * 0.82) return 'city';
  }
  const patch = hash2(Math.floor(x / 420), Math.floor(z / 420));
  if (patch > 0.78) return 'forest';
  if (patch > 0.52) return 'fieldA';
  if (patch > 0.26) return 'fieldB';
  return 'fieldC';
}

export function buildWorldObjects() {
  // ~900 placed objects: pines, city towers, boats, turbines, beach huts.
  const rand = seededRandom(20261219);
  const objects = [];
  for (let i = 0; i < 2400; i++) {
    const x = -3600 + rand() * 7600, z = 3600 - rand() * 14000;
    const h = terrainHeightAt(x, z);
    const kind = terrainKindAt(x, z, h);
    if ((kind === 'forest' || kind === 'fieldC') && h > 14 && h < 430) {
      objects.push({ type: 'pine', x, z, h, scale: 0.8 + rand() * 0.9, seed: rand() });
    }
  }
  for (const city of CITY_CENTRES) {
    const towers = city.name === 'Portside' ? 130 : 80;
    for (let i = 0; i < towers; i++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * city.r * 0.78;
      const x = city.x + Math.cos(a) * d, z = city.z + Math.sin(a) * d;
      const centreBoost = 1 - d / city.r;
      objects.push({
        type: 'building', x, z, h: terrainHeightAt(x, z),
        w: 34 + rand() * 46, depth: 34 + rand() * 46,
        height: 42 + rand() * 130 * (0.35 + centreBoost),
        seed: rand(), litSeed: rand(),
      });
    }
  }
  for (let i = 0; i < 64; i++) {
    const z = 3200 - rand() * 13200;
    const x = coastlineX(z) - 260 - rand() * 1900;
    objects.push({ type: 'boat', x, z, h: 0, heading: rand() * 360, seed: rand(), sail: rand() > 0.45 });
  }
  for (let i = 0; i < 16; i++) {
    const z = 2400 - i * 720 - rand() * 260;
    const x = 2750 + Math.sin(z * 0.0016) * 320 + rand() * 260;
    objects.push({ type: 'turbine', x, z, h: terrainHeightAt(x, z), seed: rand() });
  }
  for (let i = 0; i < 44; i++) {
    const z = 2600 - rand() * 12000;
    const x = coastlineX(z) + 60 + rand() * 130;
    objects.push({ type: 'hut', x, z, h: terrainHeightAt(x, z), seed: rand() });
  }
  objects.push({ type: 'lighthouse', x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, h: Math.max(8, terrainHeightAt(LIGHTHOUSE.x, LIGHTHOUSE.z)), seed: 0.5 });
  objects.push({ type: 'barge', x: HARBOUR.x, z: HARBOUR.z, h: 0, seed: 0.3 });
  return objects;
}

export const WORLD_OBJECTS = buildWorldObjects();

export function buildCloudField() {
  const rand = seededRandom(424242);
  const clouds = [];
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: -4200 + rand() * 9000, z: 4200 - rand() * 15500,
      alt: 980 + rand() * 980, scale: 0.7 + rand() * 1.7, seed: rand(),
    });
  }
  return clouds;
}
export const CLOUD_FIELD = buildCloudField();

export function spawnBirdFlock(state) {
  const p = state.plane;
  const ahead = 1400 + Math.random() * 900;
  const side = (Math.random() - 0.5) * 900;
  const rad = (p.heading * Math.PI) / 180;
  const flock = [];
  for (let i = 0; i < 9; i++) {
    flock.push({
      x: p.x + Math.sin(rad) * ahead + Math.cos(rad) * side + (i % 3 - 1) * 46,
      z: p.z - Math.cos(rad) * ahead + Math.sin(rad) * side + Math.floor(i / 3) * 52,
      alt: p.alt + (Math.random() - 0.5) * 130,
      heading: p.heading + 140 + Math.random() * 70,
      flap: Math.random() * Math.PI * 2, speed: 15 + Math.random() * 6,
    });
  }
  return flock;
}

export function updateBirds(state, dt) {
  if (Math.random() < dt * 0.05 && state.birds.length < 27) {
    state.birds.push(...spawnBirdFlock(state));
  }
  for (const bird of state.birds) {
    const rad = (bird.heading * Math.PI) / 180;
    bird.x += Math.sin(rad) * bird.speed * dt;
    bird.z -= Math.cos(rad) * bird.speed * dt;
    bird.flap += dt * 9;
  }
  state.birds = state.birds.filter((b) => Math.hypot(b.x - state.plane.x, b.z - state.plane.z) < 5200);
}

export function describeWorldScale() {
  return {
    placedObjects: WORLD_OBJECTS.length,
    clouds: CLOUD_FIELD.length,
    cities: CITY_CENTRES.length,
    islands: ISLANDS.length,
  };
}
