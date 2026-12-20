// missions.js — the four routes: Coastal Dawn, Alpine Dusk, Night Mail, Storm Courier.
// Each route is 12 rings threaded through waypoints, then a scored runway landing.

import { seededRandom } from './config.js';

export const MISSIONS = [
  {
    id: 'coastal', name: 'Coastal Dawn', sky: 'dawn', parSeconds: 210,
    brief: 'Skim the bay, thread the lighthouse rings, drop cargo on the harbour barge.',
    start: { x: -1500, z: 2600, alt: 420, heading: 18, speed: 172 },
    waypoints: [
      [-1050, 1500, 430], [-350, 700, 470], [420, 60, 520], [1050, -720, 560],
      [760, -1620, 610], [80, -2350, 560], [-720, -3050, 500], [-1280, -3950, 470],
      [-760, -4850, 520], [60, -5500, 560], [760, -6250, 500], [1150, -7100, 430],
    ],
    cargoTarget: { x: -980, z: -3380, label: 'Harbour Barge' },
    runway: { x: 1500, z: -8600, heading: 24, length: 1900, width: 92, name: 'RWY 02 · Seabreeze Field' },
    windBase: 6, gustStrength: 0.5, cloudCover: 0.45,
  },
  {
    id: 'alpine', name: 'Alpine Dusk', sky: 'sunset', parSeconds: 225,
    brief: 'Climb the snow ridge at sunset, ride the gusts, land in the valley strip.',
    start: { x: -1900, z: 3000, alt: 650, heading: 32, speed: 178 },
    waypoints: [
      [-1150, 1850, 760], [-260, 1050, 920], [700, 420, 1080], [1620, -260, 1210],
      [2050, -1250, 1160], [1450, -2250, 1040], [520, -2950, 960], [-420, -3650, 900],
      [-1050, -4600, 860], [-520, -5600, 790], [380, -6350, 720], [1050, -7150, 640],
    ],
    cargoTarget: { x: 1180, z: -2680, label: 'Refuge Hut' },
    runway: { x: 1450, z: -8750, heading: 16, length: 1900, width: 92, name: 'RWY 02 · Valley Strip' },
    windBase: 11, gustStrength: 1.0, cloudCover: 0.6,
  },
  {
    id: 'nightmail', name: 'Night Mail', sky: 'night', parSeconds: 215,
    brief: 'Carry the mail over the lit city, follow the beacon rings, land by the lights.',
    start: { x: -1700, z: 2800, alt: 520, heading: 22, speed: 176 },
    waypoints: [
      [-1000, 1650, 560], [-180, 850, 620], [720, 220, 680], [1400, -620, 720],
      [1150, -1600, 760], [320, -2350, 700], [-560, -3100, 640], [-1150, -4050, 600],
      [-700, -5000, 640], [180, -5700, 680], [900, -6450, 610], [1250, -7250, 520],
    ],
    cargoTarget: { x: 620, z: -2050, label: 'City Depot' },
    runway: { x: 1550, z: -8850, heading: 20, length: 1950, width: 94, name: 'RWY 02 · Night Mail Field' },
    windBase: 8, gustStrength: 0.7, cloudCover: 0.35,
  },
  {
    id: 'storm', name: 'Storm Courier', sky: 'storm', parSeconds: 235,
    brief: 'Thread the squall line, drop medicine on the island clinic, land through the gusts.',
    start: { x: -2100, z: 3200, alt: 580, heading: 26, speed: 184 },
    waypoints: [
      [-1350, 2050, 640], [-420, 1200, 720], [560, 420, 800], [1480, -380, 860],
      [1900, -1400, 820], [1280, -2400, 760], [300, -3200, 700], [-640, -4000, 660],
      [-1180, -4950, 620], [-620, -5900, 580], [320, -6600, 540], [1080, -7350, 470],
    ],
    cargoTarget: { x: 980, z: -2920, label: 'Island Clinic' },
    runway: { x: 1500, z: -8900, heading: 22, length: 1950, width: 94, name: 'RWY 02 · Stormhaven Strip' },
    windBase: 17, gustStrength: 1.6, cloudCover: 0.85,
  },
];

export function buildRingCourse(mission) {
  // One ring per waypoint, each with a gentle seeded altitude wobble so the
  // course feels hand-flown rather than ruler-straight.
  const rand = seededRandom(mission.id.length * 7919 + 13);
  return mission.waypoints.map(([x, z, alt], i) => ({
    index: i, x, z, alt: alt + (rand() - 0.5) * 36,
    radius: 58, passed: false, missed: false, pulse: rand() * Math.PI * 2,
  }));
}

export function createGameState(missionIndex = 0, liveryIndex = 0) {
  const mission = MISSIONS[missionIndex];
  return {
    phase: 'title', // title | flying | landing | finished | crashed
    missionIndex, liveryIndex, mission,
    plane: {
      x: mission.start.x, z: mission.start.z, alt: mission.start.alt,
      heading: mission.start.heading, speedKt: mission.start.speed,
      pitchDeg: 2, bankDeg: -8, throttle: 0.62, verticalSpeedFpm: 240,
      fuel: 100, stall: false, boost: false, gearDown: true,
    },
    rings: buildRingCourse(mission),
    nextRing: 0, ringsHit: 0, ringsCentred: 0,
    score: 0, combo: 1, bestCombo: 1, elapsed: 0,
    cargo: { carried: 3, dropped: 0, scored: 0 },
    windKt: mission.windBase, gustPhase: 0,
    message: '', messageTimer: 0, banner: '', bannerTimer: 0,
    particles: [], cargoDrops: [], birds: [], contrail: [],
    landing: null, finishReason: '', stars: 0,
    paused: false, muted: false, showHelp: false, time: 0, shake: 0,
    prevRingDistance: Infinity, shotMode: '',
  };
}

export function resetForMission(state, missionIndex) {
  const fresh = createGameState(missionIndex, state.liveryIndex);
  fresh.phase = 'flying';
  fresh.muted = state.muted;
  return fresh;
}

export function currentObjective(state) {
  if (state.nextRing < state.rings.length) {
    const ring = state.rings[state.nextRing];
    return { kind: 'ring', x: ring.x, z: ring.z, alt: ring.alt, label: `RING ${state.nextRing + 1} / ${state.rings.length}` };
  }
  const r = state.mission.runway;
  return { kind: 'runway', x: r.x, z: r.z, alt: 60, label: `LAND · ${r.name.split('·')[0].trim()}` };
}

export function gradeLanding(touchdown) {
  // touchdown: { sinkFpm, centreOffsetM, speedKt, headingErrorDeg }
  const sink = Math.abs(touchdown.sinkFpm);
  const off = Math.abs(touchdown.centreOffsetM);
  if (sink < 220 && off < 12 && touchdown.headingErrorDeg < 6) return { grade: 'PERFECT', points: 3000, stars: 3 };
  if (sink < 420 && off < 26 && touchdown.headingErrorDeg < 12) return { grade: 'SMOOTH', points: 2000, stars: 2 };
  if (sink < 750 && off < 44) return { grade: 'FIRM', points: 900, stars: 1 };
  return { grade: 'ROUGH', points: 250, stars: 0 };
}

export function computeStars(state) {
  const ringRatio = state.ringsHit / state.rings.length;
  let stars = 0;
  if (ringRatio >= 0.5) stars = 1;
  if (ringRatio >= 0.8) stars = 2;
  if (ringRatio >= 0.95 && state.landing && state.landing.stars >= 2) stars = 3;
  if (state.phase === 'crashed') stars = Math.min(stars, 1);
  return stars;
}

// 12 feats: named achievements judged from the finished flight's own numbers.
export const FEATS = [
  { id: 'first-ring', name: 'First Thread', test: (s) => s.ringsHit >= 1 },
  { id: 'half-course', name: 'Half the Atlas', test: (s) => s.ringsHit >= 6 },
  { id: 'clean-sweep', name: 'Clean Sweep', test: (s) => s.ringsHit >= s.rings.length },
  { id: 'dead-centre', name: 'Dead Centre', test: (s) => s.ringsCentred >= 1 },
  { id: 'sharpshooter', name: 'Ring Sharpshooter', test: (s) => s.ringsCentred >= 4 },
  { id: 'combo', name: 'Combo Pilot', test: (s) => s.bestCombo >= 2.5 },
  { id: 'max-combo', name: 'Unbroken Chain', test: (s) => s.bestCombo >= 3.5 },
  { id: 'cargo', name: 'Cargo Delivered', test: (s) => s.cargo.scored >= 1 },
  { id: 'all-cargo', name: 'Full Manifest', test: (s) => s.cargo.scored >= 3 },
  { id: 'smooth', name: 'Greased It', test: (s) => !!s.landing && (s.landing.grade === 'SMOOTH' || s.landing.grade === 'PERFECT') },
  { id: 'perfect', name: 'Perfect Touchdown', test: (s) => !!s.landing && s.landing.grade === 'PERFECT' },
  { id: 'under-par', name: 'Ahead of Schedule', test: (s) => s.phase === 'finished' && s.elapsed > 0 && s.elapsed <= s.mission.parSeconds },
];

export function earnedFeats(state) {
  return FEATS.filter((f) => { try { return f.test(state); } catch { return false; } });
}
