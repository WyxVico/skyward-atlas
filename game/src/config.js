// config.js — every tunable number and palette for Skyward Atlas in one place.
// Skyward Atlas: 4 routes, 48 rings, 4 liveries, 12 feats, dawn / sunset / night / storm skies.

export const GAME_TITLE = 'SKYWARD ATLAS';
export const GAME_SUBTITLE = '48 Rings · 4 Routes · 4 Liveries · 12 Feats · One Runway Home';

export const FLIGHT_LIMITS = {
  minSpeedKt: 62,          // below this the wing stalls
  stallSpeedKt: 78,
  maxSpeedKt: 285,
  cruiseSpeedKt: 168,
  maxBankDeg: 58,
  maxPitchDeg: 24,
  ceilingM: 2600,
  ringRadiusM: 58,
  fuelBurnPerSecond: 0.16,
  boostFuelMultiplier: 3.2,
};

export const LIVERY_FLEET = [
  { id: 'sunrise', name: 'Sunrise Coral', body: '#f7f3ea', belly: '#e8ded0', accent: '#ff6b4a', accent2: '#ffb347', tail: '#d94f30', stripe: '#27324a', engine: '#39445e' },
  { id: 'lagoon', name: 'Lagoon Teal', body: '#f2f7f5', belly: '#d9e8e4', accent: '#0fb5a8', accent2: '#7fe3d4', tail: '#07847c', stripe: '#123a4a', engine: '#1d4e5e' },
  { id: 'violet', name: 'Violet Dusk', body: '#f4f0fb', belly: '#e2d9f2', accent: '#8b5cf6', accent2: '#f472b6', tail: '#6d28d9', stripe: '#2e1065', engine: '#3b2a63' },
  { id: 'gold', name: 'Mail Gold', body: '#fdf6e3', belly: '#f0e2bd', accent: '#f5b301', accent2: '#ff7847', tail: '#b45309', stripe: '#3f2d12', engine: '#57431d' },
];

export const SKY_PALETTES = {
  dawn: {
    skyTop: '#2e5f8a', skyMid: '#7fb2d9', skyLow: '#ffd9a0', horizon: '#ffe9c4',
    sun: '#fff3c4', sunGlow: 'rgba(255,190,90,0.55)', sea: '#1d6f8e', seaDeep: '#155a78',
    sand: '#ecd9a8', fieldA: '#7aa653', fieldB: '#86b05e', fieldC: '#6d9a4b',
    forest: '#3e7040', rock: '#6e6a63', snow: '#f4f7fa', city: '#9aa3ad',
    fog: 'rgba(255,220,170,', cloud: 'rgba(255,252,246,', cloudShade: 'rgba(210,190,180,',
    ambient: 1.0, night: 0,
  },
  sunset: {
    skyTop: '#2b2a5e', skyMid: '#8a4a7d', skyLow: '#ff8c5a', horizon: '#ffc46b',
    sun: '#ffe9a8', sunGlow: 'rgba(255,140,70,0.65)', sea: '#274b73', seaDeep: '#1b3a5e',
    sand: '#d9b98a', fieldA: '#647f45', fieldB: '#6f8a4d', fieldC: '#59733f',
    forest: '#2f5638', rock: '#554e58', snow: '#f6d9c8', city: '#7d7f92',
    fog: 'rgba(255,170,110,', cloud: 'rgba(255,214,190,', cloudShade: 'rgba(150,100,130,',
    ambient: 0.82, night: 0.25,
  },
  night: {
    skyTop: '#050914', skyMid: '#0d1b33', skyLow: '#1d3355', horizon: '#2c4a6e',
    sun: '#eef3ff', sunGlow: 'rgba(170,200,255,0.35)', sea: '#0d2c46', seaDeep: '#081f34',
    sand: '#5e6258', fieldA: '#24402e', fieldB: '#2e4f36', fieldC: '#1c3527',
    forest: '#16301f', rock: '#3c414d', snow: '#c9d6e8', city: '#2c3542',
    fog: 'rgba(30,50,80,', cloud: 'rgba(40,58,86,', cloudShade: 'rgba(18,28,48,',
    ambient: 0.55, night: 1,
  },
  storm: {
    skyTop: '#22303e', skyMid: '#46586a', skyLow: '#8fa3ad', horizon: '#c3cfc9',
    sun: '#f2f4e8', sunGlow: 'rgba(210,225,215,0.45)', sea: '#2c4a5a', seaDeep: '#1f3644',
    sand: '#b7ad94', fieldA: '#54683f', fieldB: '#5f7447', fieldC: '#485c38',
    forest: '#2c4a34', rock: '#4c5058', snow: '#dde5ea', city: '#6b7480',
    fog: 'rgba(160,175,180,', cloud: 'rgba(120,135,150,', cloudShade: 'rgba(70,85,100,',
    ambient: 0.72, night: 0.35,
  },
};

export const SCORE_VALUES = {
  ringBase: 1000,
  ringCentreBonus: 500,
  cargoBullseye: 1500,
  cargoNear: 600,
  timeBonusPerSecond: 12,
  landingPerfect: 3000,
  landingGood: 2000,
  landingFirm: 900,
};

export const KEY_HELP_LINES = [
  '← → / A D   bank & turn',
  '↑ ↓ / W S   climb & descend',
  'SHIFT / CTRL   throttle up / down',
  'SPACE   drop cargo      B   boost',
  'Mouse   steer (move to bank & pitch)',
  '1 2 3 4   route      Q / E   livery',
  'P pause · M mute · R restart · H help',
];

export function clamp(value, lo, hi) { return Math.max(lo, Math.min(hi, value)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function wrapAngleDeg(deg) { return ((deg % 360) + 360) % 360; }
export function angleDeltaDeg(a, b) { return ((a - b + 540) % 360) - 180; }
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export function hash2(x, z) {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
