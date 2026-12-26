// SOLSTICE MERIDIAN — Valley Legends & annual legend calendar.
// Original low-poly systems, English UI. Rarity is real in normal play:
// each legend owns one month, a seeded date window inside that month, a
// narrow time-of-day window and one place. Outside the window only traces,
// rumours and clues exist. stage()/debug.forceLegend() may force a window
// for screenshots; they never fake a locked fate or a saved reward.
// Exports: createLegendsCalendar(ctx) -> {group, step, interact, key,
//          moveOverride, debug, stage}
// Controls added here: L Valley Legends guide · Q bow/laser shot at an
// active legend target · G Stride-of-the-Giant leap (after that fate) ·
// E land the stolen UFO while flying it (boarding is the E interact).
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './worldHeightfield.js';
import { std, box, ball, cyl, cone } from './meshFactory.js';

// Highest reachable point found by sampling heightAt over x,z in 650..1050
// (5 m grid, refined to 1 m): the rim plateau east of the alpine heliostat.
// Slope there is gentle (~0.09), so the summit is walkable from the west.
export const SOLSTICE_PEAK = { x: 1050, z: 745, y: 249.35 };
const FOREST = { x: 430, z: 430 };          // dense pine forest (Bigfoot, stag)
const SWAMP = { x: -470, z: 690 };          // estuary swamp (giants)
const VALE = { x: 150, z: 60 };             // Meridian Vale plaza
const BOARD = { x: 161, z: 113 };           // courier-office legends board
const PINEWATCH_SIGN = { x: 613, z: 611 };  // rumour sign, Pinewatch 620,620
const RIVERLIGHT_SIGN = { x: -418, z: 606 };// rumour sign on the swamp road
const RANCH = { x: 404, z: -214 };          // Buffalo Bend ranch pasture edge (village centre 420,-260)
const STATION = { x: -262, z: -302 };       // abandoned courier station
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const MONTHS = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// Seeded date window inside the legend's month, stable per in-game year.
function seededWindow(id, year, month) {
  const r = hashStr(year + ':' + id);
  let lo = 3, span = Math.max(4, DAYS[month] - 10);
  if (id === 'anaconda') { lo = 2; span = 8; }        // early August only
  if (id === 'crocodile') { lo = 20; span = 7; }      // late August only
  if (id === 'ufo') { lo = 16; span = 11; }           // deep December nights
  const start = lo + Math.floor(r * span);
  return { start, end: Math.min(DAYS[month], start + 3) };
}

const LEGENDS = [
  { id: 'stag', name: 'The White Stag', month: 3, minor: true,
    where: 'The pine clearing west of the dense forest, where the herd goes silent.',
    when: 'March, seeded dawns, 05:10-06:40, in fog or first light. Follow, never shoot.',
    before: 'Herd-protection work around Pinewatch; a holstered bow and patience.',
    sign: 'Deer all face one way. Your dog sits down and will not bark.' },
  { id: 'goldenFish', name: 'The Golden Fish', month: 4, minor: true,
    where: 'The still pool at the river mouth, below the Riverlight road.',
    when: 'April, seeded nights, 23:20-00:40, spring flood water.',
    before: 'A rod you trust and a quiet bank. Cast, wait for the glow, strike once.',
    sign: 'The surface shines from underneath; small fish scatter outward.' },
  { id: 'albinoBuffalo', name: 'The Albino Buffalo', month: 5, minor: true,
    where: 'The Buffalo Bend ranch pasture, east of Meridian Vale, at the herd\'s far fence.',
    when: 'May, seeded dawns, 05:20-07:00, calving season.',
    before: 'Buffalo Bend trust. Approach slowly; never run at the herd.',
    sign: 'The herd parts around one white shape. Your horse nickers softly.' },
  { id: 'sunStones', name: 'The Seven Sun Stones', month: 6, minor: true,
    where: 'Seven carved stones scattered from the Vale to the pine forest.',
    when: 'June, 10:00-14:30. Each stone glints only under a high sun.',
    before: 'Clues first: rumours at Pinewatch and the courier board.',
    sign: 'A heliostat hum in your teeth; one stone flashes like a mirror.' },
  { id: 'anaconda', name: 'Mother of Reeds — Giant Anaconda', month: 8,
    where: 'The reed beds of the estuary swamp, west of Riverlight Dock.',
    when: 'Early August only, seeded rainy nights, 22:00-02:00. Never with the Old King.',
    before: 'Riverlight warnings heard, bait prepared, partners left on dry ground.',
    sign: 'The whole swamp goes silent. A shed skin longer than a boat hangs in the reeds.' },
  { id: 'crocodile', name: 'The Old King — Giant Crocodile', month: 8,
    where: 'The open black channels of the estuary swamp.',
    when: 'Late August only, seeded storm nights, 22:00-02:00. Never with Mother of Reeds.',
    before: 'Riverlight warnings heard, a strong bow, and a retreat you have already walked.',
    sign: 'Claw-scored trunks, half-sunk boats, two eyes that do not blink.' },
  { id: 'package', name: 'The Anonymous Package', month: 9, minor: true,
    where: 'It appears with no sender, addressed to map coordinates, not a village.',
    when: 'September, seeded evenings after 19:00, harvest fog or rain.',
    before: 'Courier reputation. The board at Meridian Vale carries the contract.',
    sign: 'No sender. Fresh footprints. A tip left under a stone.' },
  { id: 'bigfoot', name: 'The Giant of the Pines', month: 10,
    where: 'The dense pine forest south-west of Pinewatch. On foot; canopy hides it from above.',
    when: 'October, seeded days, foggy dawn 05:10-06:10 or dusk 18:10-19:10.',
    before: 'The ranger\'s trail-camera work and a dog that trusts you.',
    sign: 'Wood-knocks answering each other, branches snapped above head height, giant footprints.' },
  { id: 'station', name: 'The Abandoned Courier Station', month: 11, minor: true,
    where: 'A ruined station on the old south-west road, a century off every map.',
    when: 'November, seeded nights, 22:30-01:30. The radio whispers route numbers.',
    before: 'Nothing but nerve. One package was never delivered.',
    sign: 'Static that forms numbers. A lamp that should not still burn.' },
  { id: 'ufo', name: 'The Visitors of Solstice Peak', month: 12,
    where: 'Solstice Peak, the highest summit in the basin, above Pinewatch. Nowhere else. Ever.',
    when: 'December, seeded clear nights, 23:40-00:20. You must stand on the summit.',
    before: 'The Pinewatch astronomer\'s "Static on the Ridge" radio work.',
    sign: 'Radio static, a spinning compass, goats scattering downhill in the dark.' },
];
const LEGEND_BY_ID = Object.fromEntries(LEGENDS.map(l => [l.id, l]));
const SUN_STONES = [[196, 128], [300, 260], [392, 388], [88, 320], [-60, 180], [520, 520], [250, -60]];
const RARE_SPECIES = [
  { id: 'silver-wolf-pup', name: 'Silver Wolf Pup', names: ['Mist', 'Sable', 'Luna'] },
  { id: 'black-mustang-foal', name: 'Black Mustang Foal', names: ['Ember', 'Jet', 'Nocturne'] },
  { id: 'golden-eagle-chick', name: 'Golden Eagle Chick', names: ['Aurelia', 'Sol', 'Kite'] },
  { id: 'white-deer-fawn', name: 'White Deer Fawn', names: ['Pale', 'Willow', 'Frost'] },
  { id: 'albino-buffalo-calf', name: 'Albino Buffalo Calf', names: ['Pearl', 'Alba', 'Snow'] },
];

export function createLegendsCalendar(ctx) {
  const scene = ctx.scene, store = ctx.store || (ctx.store = {});
  const cal = ctx.calendar || (ctx.calendar = { year: 2027, month: 1, day: 1, hour: 8, minute: 0, season: '', weather: '', label: '' });
  const say = (t, ms = 4200) => { try { ctx.say && ctx.say(t, ms); } catch (e) { /* HUD optional */ } };
  const objective = (t, ms = 6000) => { try { ctx.setObjective && ctx.setObjective(t, ms); } catch (e) { /* optional */ } };
  const gainXp = n => { try { ctx.gainXp && ctx.gainXp(n); } catch (e) { /* optional */ } };
  const addSol = n => { try { ctx.addSol && ctx.addSol(n); } catch (e) { /* optional */ } };
  const damage = (n, src) => { try { ctx.damage && ctx.damage(n, src); } catch (e) { /* optional */ } };
  const heal = n => { try { ctx.heal && ctx.heal(n); } catch (e) { /* optional */ } };
  const grant = id => { try { ctx.grantClothing && ctx.grantClothing(id); } catch (e) { /* optional */ } };
  const save = () => { try { ctx.save && ctx.save(); } catch (e) { /* optional */ } };
  const P = () => (ctx.player && ctx.player.state) || ctx.player || {};
  const pos = () => P().pos || { x: 0, y: 0, z: 0 };

  // ---- persisted state, sanitised -------------------------------------
  const L = (store.legends && typeof store.legends === 'object') ? store.legends : (store.legends = {});
  L.clues = (L.clues && typeof L.clues === 'object') ? L.clues : {};
  L.fates = Object.assign({ ufo: null, bigfoot: null, anaconda: null, crocodile: null }, L.fates || {});
  L.abilities = Object.assign({ stride: false, laser: false, ufo: false }, L.abilities || {});
  L.minor = (L.minor && typeof L.minor === 'object') ? L.minor : {};
  L.sunStones = Array.isArray(L.sunStones) ? L.sunStones.filter(i => i >= 0 && i < 7) : [];
  L.rareAnimals = Array.isArray(L.rareAnimals) ? L.rareAnimals : [];
  L.trophies = Array.isArray(L.trophies) ? L.trophies : [];
  L.seen = (L.seen && typeof L.seen === 'object') ? L.seen : {};
  L.guardian = (L.guardian && (L.guardian.kind === 'anaconda' || L.guardian.kind === 'crocodile')) ? L.guardian : null;
  L.statue = !!L.statue || L.fates.ufo === 'guardian';
  L.ufoPos = (L.ufoPos && isFinite(L.ufoPos.x)) ? L.ufoPos : { x: SOLSTICE_PEAK.x, z: SOLSTICE_PEAK.z };
  L.ufoEnergy = clamp(isFinite(L.ufoEnergy) ? L.ufoEnergy : 100, 0, 100);
  L.giftYear = L.giftYear || 0;

  const group = new THREE.Group(); group.name = 'legendsCalendar';
  if (scene && scene.add) scene.add(group);
  const M = (c, r = 0.9, x = {}) => std(c, r, { flatShading: false, ...x }); // smooth organic/metal curves
  const glow = (c, i = 1.6) => std(c, 0.4, { flatShading: false, emissive: c, emissiveIntensity: i });
  const gy = (x, z) => heightAt(x, z);
  const place = (g, x, z, dy = 0) => { g.position.set(x, gy(x, z) + dy, z); return g; };

  // ---- shared builders -------------------------------------------------
  function signpost(x, z, colour) {
    const g = new THREE.Group(); place(g, x, z);
    cyl(g, M(0x6b4a2c), 0.09, 0.11, 2.4, 0, 1.2, 0, 8);
    box(g, M(colour), 1.7, 0.85, 0.09, 0, 2.0, 0);
    box(g, M(0xf3e6c8), 1.45, 0.6, 0.11, 0, 2.0, 0);
    for (let i = 0; i < 3; i++) box(g, M(0x4a3826), 1.1 - i * 0.25, 0.07, 0.13, -0.1, 2.18 - i * 0.2, 0);
    cone(g, M(0x8a5a34), 1.15, 0.5, 0, 2.68, 0, 4);
    group.add(g); return g;
  }
  function footprints(x, z, heading, n, scale, colour = 0x2e2418) {
    const g = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const px = x + Math.sin(heading) * i * 1.5 * scale + (i % 2 ? 0.35 : -0.35) * scale;
      const pz = z + Math.cos(heading) * i * 1.5 * scale;
      const f = ball(g, M(colour, 1), 0.32 * scale, px, gy(px, pz) + 0.04, pz, 0.75, 0.16, 1.5);
      f.rotation.y = heading; f.castShadow = false;
    }
    group.add(g); return g;
  }
  function quadruped(bodyC, bellyC, s = 1, antlers = false, horns = false) {
    const g = new THREE.Group();
    ball(g, M(bodyC), 0.62 * s, 0, 0.95 * s, 0, 0.82, 0.78, 1.45);
    ball(g, M(bellyC), 0.5 * s, 0, 0.82 * s, 0.1 * s, 0.72, 0.62, 1.2);
    const neck = cyl(g, M(bodyC), 0.2 * s, 0.3 * s, 0.85 * s, 0, 1.35 * s, 0.85 * s, 12); neck.rotation.x = 0.6; neck.scale.z = 1.15;
    ball(g, M(bodyC), 0.34 * s, 0, 1.72 * s, 1.18 * s, 0.72, 0.8, 1.25);
    ball(g, M(bellyC), 0.2 * s, 0, 1.6 * s, 1.5 * s, 0.7, 0.65, 1);
    ball(g, M(0x14100c, 0.35), 0.055 * s, 0.17 * s, 1.82 * s, 1.32 * s);
    ball(g, M(0x14100c, 0.35), 0.055 * s, -0.17 * s, 1.82 * s, 1.32 * s);
    ball(g, M(0x2e2620, 0.6), 0.032 * s, 0.07 * s, 1.58 * s, 1.68 * s, 1, 0.8, 0.6);  // nostrils on the muzzle
    ball(g, M(0x2e2620, 0.6), 0.032 * s, -0.07 * s, 1.58 * s, 1.68 * s, 1, 0.8, 0.6);
    for (const sx of [-1, 1]) {
      const ear = cone(g, M(bodyC), 0.11 * s, 0.34 * s, sx * 0.3 * s, 1.98 * s, 1.05 * s, 8); ear.scale.z = 0.6;
      ear.rotation.z = -sx * 0.7;
      if (antlers) for (let i = 0; i < 3; i++) {
        const a = cyl(g, M(0xd8c49a, 0.75), 0.03 * s, 0.05 * s, (0.85 - i * 0.18) * s, sx * (0.22 + i * 0.14) * s, (2.25 + i * 0.22) * s, (1.0 - i * 0.1) * s, 8);
        a.rotation.z = -sx * (0.5 + i * 0.35); a.rotation.x = -0.25;
      }
      if (horns) { // buffalo horn: out from the skull, then tip swept up (thin end outward/up)
        const h1 = cyl(g, M(0xe6dcc4, 0.7), 0.05 * s, 0.078 * s, 0.46 * s, sx * 0.41 * s, 1.87 * s, 1.08 * s, 9); h1.rotation.z = -sx * 1.25;
        const h2 = cyl(g, M(0xd9c9a8, 0.7), 0.018 * s, 0.046 * s, 0.44 * s, sx * 0.69 * s, 2.0 * s, 1.08 * s, 8); h2.rotation.z = -sx * 0.42;
      }
    }
    for (const [lx, lz] of [[-0.32, 0.55], [0.32, 0.55], [-0.32, -0.6], [0.32, -0.6]]) {
      cyl(g, M(bodyC), 0.09 * s, 0.07 * s, 0.95 * s, lx * s, 0.48 * s, lz * s, 10);
      box(g, M(0x2e2620, 0.65), 0.15 * s, 0.09 * s, 0.21 * s, lx * s, 0.045 * s, (lz + 0.03) * s); // hoof, sole grounded
    }
    const tail = cyl(g, M(bodyC), 0.05 * s, 0.09 * s, 0.7 * s, 0, 1.05 * s, -0.95 * s, 8); tail.rotation.x = 0.7;
    ball(g, M(bellyC), 0.11 * s, 0, 0.74 * s, -1.18 * s, 0.8, 1.3, 0.8); // tail tuft at the tip
    g.userData.headY = 1.72 * s;
    return g;
  }
  function bird(bodyC, wingC, s = 1) {
    const g = new THREE.Group();
    ball(g, M(bodyC), 0.34 * s, 0, 0.55 * s, 0, 0.8, 0.85, 1.35);
    ball(g, M(bodyC), 0.26 * s, 0, 0.72 * s, 0.3 * s, 0.85, 1, 0.9); // neck bridge
    ball(g, M(bodyC), 0.22 * s, 0, 0.92 * s, 0.42 * s);
    cone(g, M(0xe8a33a, 0.55), 0.09 * s, 0.3 * s, 0, 0.88 * s, 0.68 * s, 9).rotation.x = Math.PI / 2;
    cone(g, M(0xc47f14, 0.6), 0.055 * s, 0.2 * s, 0, 0.8 * s, 0.64 * s, 8).rotation.x = Math.PI / 2;
    for (const sx of [-1, 1]) {
      ball(g, M(0x14100c, 0.35), 0.037 * s, sx * 0.14 * s, 0.98 * s, 0.56 * s);
      const w = ball(g, M(wingC), 0.5 * s, sx * 0.72 * s, 0.72 * s, -0.05 * s, 2.3, 0.13, 1.0);
      w.rotation.z = sx * 0.38; w.name = sx < 0 ? 'wingL' : 'wingR';
      const tip = ball(g, M(wingC), 0.5 * s, sx * 1.2 * s, 0.88 * s, -0.12 * s, 1.05, 0.09, 0.68);
      tip.rotation.z = sx * 0.55; // tapered feather tip continuing the wing line
      cyl(g, M(0xe8a33a, 0.6), 0.03 * s, 0.03 * s, 0.4 * s, sx * 0.14 * s, 0.2 * s, 0.05 * s, 8);
      box(g, M(0xe8a33a, 0.6), 0.16 * s, 0.05 * s, 0.26 * s, sx * 0.14 * s, 0.025 * s, 0.11 * s); // foot flat on the ground
    }
    ball(g, M(wingC), 0.5 * s, 0, 0.5 * s, -0.62 * s, 0.82, 0.1, 1.1); // rounded tail fan
    return g;
  }

  // ---- traces & scenery (visible all year; creatures are not) ----------
  signpost(BOARD.x, BOARD.z, 0x31556e);
  signpost(PINEWATCH_SIGN.x, PINEWATCH_SIGN.z, 0x3d5a34);
  signpost(RIVERLIGHT_SIGN.x, RIVERLIGHT_SIGN.z, 0x6e4a2a);
  // Scorched circle + warm fragment on the summit ledge (UFO trace).
  {
    const g = new THREE.Group(); place(g, SOLSTICE_PEAK.x - 14, SOLSTICE_PEAK.z + 9);
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.6, 5.6, 28),
      new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 1, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12; ring.receiveShadow = true; g.add(ring);
    ball(g, glow(0xff9a3a, 0.9), 0.22, 3.4, 0.25, 2.2, 1, 0.5, 1.6);
    group.add(g);
  }
  // Dense pine cluster around the forest heart (instanced, cheap).
  {
    const r = rng(20261031), N = 110;
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.38, 3.4, 7), M(0x4c3620, 1), N);
    const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(2.1, 7.5, 8), M(0x23402a, 1), N);
    const crown2 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.45, 5.2, 8), M(0x2c5233, 1), N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    let placed = 0, guard = 0;
    while (placed < N && guard++ < 900) {
      const a = r() * Math.PI * 2, d = 20 + Math.pow(r(), 0.7) * 135;
      const x = FOREST.x + Math.cos(a) * d, z = FOREST.z + Math.sin(a) * d;
      if (dist2(x, z, 395, 470) < 16) continue; // stag clearing stays open
      const s = 0.8 + r() * 0.75, y = gy(x, z);
      e.set((r() - 0.5) * 0.06, r() * Math.PI, (r() - 0.5) * 0.06); q.setFromEuler(e);
      sc.set(s, s, s);
      v.set(x, y + 1.7 * s, z); m4.compose(v, q, sc); trunk.setMatrixAt(placed, m4);
      v.set(x, y + (3.4 + 3.4) * s, z); m4.compose(v, q, sc); crown.setMatrixAt(placed, m4);
      v.set(x, y + (3.4 + 6.4) * s, z); m4.compose(v, q, sc); crown2.setMatrixAt(placed, m4);
      placed++;
    }
    trunk.count = crown.count = crown2.count = placed;
    trunk.castShadow = crown.castShadow = crown2.castShadow = true;
    group.add(trunk, crown, crown2);
    // Snapped branches high above head height + a fallen giant pine.
    for (let i = 0; i < 7; i++) {
      const x = FOREST.x + (r() - 0.5) * 120, z = FOREST.z + (r() - 0.5) * 120;
      const b = cyl(group, M(0x5a4128, 1), 0.06, 0.11, 2.6, x, gy(x, z) + 3.6 + r() * 1.5, z, 6);
      b.rotation.z = 1.1 + r() * 0.5; b.rotation.y = r() * 3;
    }
    footprints(FOREST.x - 34, FOREST.z - 26, 0.8, 9, 2.6);
  }
  // Swamp traces: shed skin, claw-scored trunks, half-sunk boat, reeds.
  {
    const r = rng(20260815);
    for (let i = 0; i < 46; i++) {
      const a = r() * Math.PI * 2, d = 14 + r() * 62;
      const x = SWAMP.x + Math.cos(a) * d, z = SWAMP.z + Math.sin(a) * d * 0.8;
      const reed = cone(group, M(i % 3 ? 0x4a6636 : 0x6b7d3a, 1), 0.32, 2.6 + r() * 1.8, x, gy(x, z) + 1.1, z, 6);
      reed.rotation.z = (r() - 0.5) * 0.24; reed.castShadow = false;
    }
    for (let i = 0; i < 6; i++) { // drowned mangrove-like trees
      const x = SWAMP.x + (r() - 0.5) * 130, z = SWAMP.z + (r() - 0.5) * 95;
      const t = cyl(group, M(0x3d3226, 1), 0.3, 0.55, 7.5, x, gy(x, z) + 3.2, z, 7);
      t.rotation.z = (r() - 0.5) * 0.3;
      ball(group, M(0x39512e, 1), 2.6, x, gy(x, z) + 7.6, z, 1.25, 0.55, 1.25);
      for (let k = 0; k < 3; k++) box(group, M(0xd9cfb4, 1), 0.09, 1.7, 0.09, x + 0.5, gy(x, z) + 2 + k * 0.2, z + (k - 1) * 0.34); // claw scores
    }
    const skin = new THREE.Group(); place(skin, SWAMP.x - 26, SWAMP.z - 18);
    for (let i = 0; i < 8; i++) {
      const seg = ball(skin, std(0xcbb98e, 0.65, { flatShading: false,  transparent: true, opacity: 0.82 }), 0.85, i * 1.25 - 4, 0.55 + Math.sin(i * 1.2) * 0.4, Math.cos(i * 1.1) * 1.1, 1, 0.62, 1);
      seg.castShadow = false;
    }
    group.add(skin);
    const boat = new THREE.Group(); place(boat, SWAMP.x + 30, SWAMP.z + 16); boat.rotation.set(0.16, 0.7, 0.22);
    box(boat, M(0x5d4630, 1), 2.2, 0.7, 6.4, 0, 0.2, 0);
    box(boat, M(0x74604a, 1), 1.8, 0.16, 5.6, 0, 0.62, 0);
    cyl(boat, M(0x4c3620, 1), 0.07, 0.09, 3.4, 0, 1.8, 0.6, 7).rotation.z = 0.24;
    group.add(boat);
  }
  // Seven Sun Stones (traces all year; glint + collect only in June sun).
  const stoneMeshes = SUN_STONES.map(([x, z], i) => {
    const g = new THREE.Group(); place(g, x, z); g.rotation.y = i * 0.9;
    const s = box(g, M(0x9a8d78, 0.95), 1.15, 2.3, 0.55, 0, 1.05, 0); s.rotation.z = (i % 3 - 1) * 0.09;
    const disc = cyl(g, glow(0xffc95e, 0.25), 0.34, 0.34, 0.1, 0, 1.62, 0.3, 18); disc.rotation.x = Math.PI / 2;
    for (let k = 0; k < 7; k++) box(g, M(0x6e604a), 0.07, 0.3, 0.06, Math.sin(k / 7 * 6.28) * 0.46, 1.62 + Math.cos(k / 7 * 6.28) * 0.46, 0.31);
    group.add(g);
    return { g, disc, x, z, i };
  });
  // Abandoned courier station (November legend; ruin visible all year).
  const stationRadio = (() => {
    const g = new THREE.Group(); place(g, STATION.x, STATION.z); g.rotation.y = 0.6;
    box(g, M(0x8a7a62, 1), 7, 3.4, 5.4, 0, 1.7, 0);
    box(g, M(0x4e4234, 1), 7.8, 0.35, 6.2, 0, 3.65, 0).rotation.z = 0.07;
    box(g, M(0x2c241c, 1), 1.15, 2.3, 0.14, -1.6, 1.15, 2.74);
    box(g, glow(0xffb85e, 0.7), 1.0, 1.0, 0.12, 1.7, 2.0, 2.74); // lamp that should not burn
    box(g, M(0x6b4a2c), 2.6, 0.12, 1.1, 0.4, 1.02, 3.4);
    const radio = box(g, M(0x37424a, 0.6), 0.85, 0.55, 0.4, 0.1, 1.36, 3.4);
    ball(g, glow(0x7dffce, 1.2), 0.07, 0.32, 1.48, 3.62);
    cyl(g, M(0x222222, 0.5), 0.02, 0.02, 1.7, -0.28, 2.3, 3.4, 5).rotation.z = 0.35;
    box(g, M(0xc9a86a), 0.9, 0.62, 0.9, 1.35, 1.4, 3.35); // century package
    box(g, M(0x8a2f2a), 0.94, 0.1, 0.94, 1.35, 1.55, 3.35);
    signpost(STATION.x + 6, STATION.z + 5, 0x555049);
    group.add(g);
    return radio;
  })();
  // Minor-legend actors (hidden outside their windows).
  const stag = quadruped(0xf4f1e8, 0xe2dccb, 1.12, true); stag.visible = false; group.add(stag);
  const buffalo = quadruped(0xf1ead9, 0xded2ba, 1.5, false, true); buffalo.visible = false;
  ball(buffalo, M(0xe6dcc4, 1), 0.62, 0, 1.55, 0.75, 1.05, 0.9, 0.9); // shoulder hump
  ball(buffalo, M(0xd8c9a8, 1), 0.6, 0, 1.95, 1.32, 0.95, 1.1, 0.8); // shaggy neck cape behind the skull
  group.add(buffalo);
  const goldenFish = new THREE.Group(); goldenFish.visible = false;
  {
    const pool = new THREE.Mesh(new THREE.CircleGeometry(7, 24),
      new THREE.MeshStandardMaterial({ color: 0x1d4a4a, roughness: 0.25, transparent: true, opacity: 0.85, emissive: 0xffc95e, emissiveIntensity: 0.12 }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.16; goldenFish.add(pool);
    const fish = ball(goldenFish, glow(0xffcf5e, 1.5), 0.42, 0, 0.4, 0, 0.65, 0.6, 1.7); fish.name = 'fish';
    const fishTail = cone(goldenFish, glow(0xffb03a, 1.2), 0.34, 0.7, 0, 0.4, -0.85, 8); fishTail.rotation.x = -Math.PI / 2; fishTail.scale.x = 0.4; // vertical tail fin
    const dorsal = cone(goldenFish, glow(0xffb03a, 1.2), 0.2, 0.42, 0, 0.72, -0.1, 8); dorsal.scale.x = 0.35; dorsal.rotation.x = -0.35;
    for (const sx of [-1, 1]) ball(goldenFish, M(0x2a1c08, 0.4), 0.045, sx * 0.17, 0.48, 0.5);
    place(goldenFish, -438, 648); group.add(goldenFish);
  }
  const anonCrate = new THREE.Group(); anonCrate.visible = false;
  box(anonCrate, M(0x9a7a4e), 1.1, 0.8, 1.1, 0, 0.42, 0);
  box(anonCrate, M(0x2e2a26), 1.14, 0.14, 1.14, 0, 0.68, 0);
  ball(anonCrate, glow(0xffe9a8, 1.1), 0.12, 0, 1.0, 0);
  place(anonCrate, BOARD.x + 4, BOARD.z - 3); group.add(anonCrate);
  const anonDrop = new THREE.Group(); anonDrop.visible = false;
  cyl(anonDrop, glow(0xffe9a8, 1.4), 0.16, 0.16, 7, 0, 3.5, 0, 8);
  place(anonDrop, -176, 238); group.add(anonDrop);
  footprints(-182, 232, 2.4, 7, 1.1);

  // ---- UFO, aliens, beacon, probes, statue, fate monuments -------------
  const ufo = new THREE.Group(); ufo.visible = false; group.add(ufo);
  const ufoParts = {};
  {
    const hull = std(0x3a342c, 0.42, { flatShading: false,  metalness: 0.72 });       // charcoal-bronze
    const bronze = std(0x8a6a3e, 0.38, { flatShading: false,  metalness: 0.8 });
    cyl(ufo, hull, 9.5, 13.5, 2.6, 0, 0, 0, 28);
    cyl(ufo, bronze, 13.5, 12.2, 1.1, 0, -1.55, 0, 28);
    cyl(ufo, hull, 5.2, 8.6, 1.7, 0, 2.0, 0, 24);
    const dome = ball(ufo, std(0x1c2a30, 0.16, { flatShading: false,  metalness: 0.4, transparent: true, opacity: 0.78 }), 4.1, 0, 2.9, 0, 1, 0.62, 1);
    dome.castShadow = false;
    for (let i = 0; i < 12; i++) { // twelve petal panels + amber rim lights
      const a = i / 12 * Math.PI * 2;
      const petal = box(ufo, i % 2 ? hull : bronze, 5.6, 0.42, 3.4, Math.cos(a) * 10.6, 0.85, Math.sin(a) * 10.6);
      petal.rotation.y = -a; petal.rotation.z = Math.cos(a) * 0.16; petal.rotation.x = -Math.sin(a) * 0.16;
      ball(ufo, glow(0xffb03a, 2.2), 0.42, Math.cos(a + 0.26) * 13.1, -1.15, Math.sin(a + 0.26) * 13.1).castShadow = false;
      const etch = box(ufo, glow(0x2ee6c8, 0.55), 2.6, 0.1, 0.16, Math.cos(a) * 7.4, 2.92, Math.sin(a) * 7.4); // solar-ring etching
      etch.rotation.y = -a + Math.PI / 2; etch.castShadow = false;
    }
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(13.15, 0.3, 8, 40), bronze);
    rimRing.rotation.x = Math.PI / 2; rimRing.position.y = -1.12; ufo.add(rimRing);
    const domeRim = new THREE.Mesh(new THREE.TorusGeometry(4.18, 0.24, 8, 28), bronze);
    domeRim.rotation.x = Math.PI / 2; domeRim.position.y = 2.78; ufo.add(domeRim);
    ball(ufo, glow(0x2ee6c8, 1.5), 1.7, 0, 3.15, 0, 1, 0.72, 1).castShadow = false; // lit core in the dome
    for (let i = 0; i < 8; i++) { // windows around the upper hull
      const a = i / 8 * Math.PI * 2 + 0.39;
      const win = box(ufo, glow(0xffd9a0, 1.8), 1.15, 0.5, 0.2, Math.cos(a) * 6.55, 2.28, Math.sin(a) * 6.55);
      win.rotation.y = -a + Math.PI / 2; win.castShadow = false;
    }
    const underRing = new THREE.Mesh(new THREE.TorusGeometry(7.6, 0.24, 8, 32), bronze);
    underRing.rotation.x = Math.PI / 2; underRing.position.y = -2.05; ufo.add(underRing);
    const under = cyl(ufo, glow(0x2ee6c8, 1.7), 5.6, 4.2, 0.7, 0, -2.35, 0, 24); under.castShadow = false;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 6.4, 17, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x54f2d8, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    beam.position.y = -10.6; beam.name = 'beam'; ufo.add(beam); ufoParts.beam = beam;
    const light = new THREE.PointLight(0x54f2d8, 900, 95, 1.9); light.position.y = -4; ufo.add(light);
    ufoParts.light = light;
  }
  function alienFigure() {
    const g = new THREE.Group();
    const skin = std(0x9db8a4, 0.55, { flatShading: false,  emissive: 0x1d3a30, emissiveIntensity: 0.35 });
    const suit = std(0x2c3438, 0.5, { flatShading: false,  metalness: 0.35 });
    ball(g, suit, 0.34, 0, 1.02, 0, 0.78, 1.25, 0.62);
    cyl(g, skin, 0.085, 0.11, 0.3, 0, 1.5, 0, 12);                       // long neck
    cyl(g, suit, 0.17, 0.2, 0.14, 0, 1.42, 0, 14);                       // suit collar
    cyl(g, std(0x8a6a3e, 0.4, { flatShading: false,  metalness: 0.7 }), 0.27, 0.29, 0.1, 0, 0.8, 0, 12); // belt
    box(g, suit, 0.36, 0.52, 0.17, 0, 1.12, -0.27);                      // tech pack
    ball(g, glow(0x2ee6c8, 1.6), 0.055, -0.09, 1.28, -0.37).castShadow = false;
    ball(g, glow(0xffb03a, 1.6), 0.055, 0.09, 1.28, -0.37).castShadow = false;
    ball(g, skin, 0.34, 0, 1.82, 0, 0.92, 1.12, 0.95);                   // cranium
    ball(g, skin, 0.2, 0, 1.6, 0.09, 0.72, 0.82, 0.8);                   // narrow jaw
    ball(g, skin, 0.045, -0.035, 1.68, 0.27, 0.7, 0.9, 0.6);             // nostrils
    ball(g, skin, 0.045, 0.035, 1.68, 0.27, 0.7, 0.9, 0.6);
    box(g, std(0x2c3a34, 0.7, { flatShading: false }), 0.09, 0.018, 0.03, 0, 1.56, 0.24);        // small mouth
    for (const sx of [-1, 1]) {
      const eye = ball(g, std(0x05080a, 0.15, { flatShading: false,  emissive: 0x2ee6c8, emissiveIntensity: 0.5 }), 0.11, sx * 0.15, 1.88, 0.27, 1, 1.5, 0.55);
      eye.rotation.z = sx * 0.5; eye.castShadow = false;
      const arm = new THREE.Group(); arm.position.set(sx * 0.3, 1.4, 0.02);
      arm.rotation.z = sx * 0.3; arm.name = sx < 0 ? 'armL' : 'armR'; g.add(arm);
      ball(arm, suit, 0.14, 0, 0, 0);                                     // shoulder
      cyl(arm, skin, 0.055, 0.038, 0.95, 0, -0.46, 0.02, 10);
      ball(arm, skin, 0.062, 0, -0.5, 0.02); // elbow joint
      ball(arm, skin, 0.09, 0, -0.98, 0.04, 0.8, 1.5, 0.8);               // long hand
      for (const fx of [-0.055, 0, 0.055]) {                              // three fingers
        const fin = cyl(arm, skin, 0.017, 0.012, 0.24, fx, -1.16, 0.05, 5);
        fin.rotation.z = fx * 4;
      }
      cyl(g, suit, 0.085, 0.06, 0.78, sx * 0.15, 0.4, 0, 10);
      ball(g, suit, 0.082, sx * 0.15, 0.42, 0.045, 1, 1, 0.85); // knee
      ball(g, suit, 0.11, sx * 0.15, 0.05, 0.08, 0.85, 0.5, 1.9);         // boot
    }
    cyl(g, glow(0xffb03a, 1.6), 0.13, 0.13, 0.07, 0, 1.28, 0.22, 12).rotation.x = Math.PI / 2;
    g.visible = false; group.add(g);
    return { g, hp: 100, alive: true, angle: 0, shootT: 2 + Math.random() * 2, teleT: 0 };
  }
  const aliens = [alienFigure(), alienFigure(), alienFigure()];
  const beacon = new THREE.Group(); place(beacon, SOLSTICE_PEAK.x - 6, SOLSTICE_PEAK.z - 7); beacon.visible = false; group.add(beacon);
  {
    cyl(beacon, M(0x7d7264, 0.95), 1.5, 2.0, 1.1, 0, 0.55, 0, 9);
    cyl(beacon, M(0x4a4238, 0.8), 0.32, 0.5, 2.6, 0, 2.2, 0, 8);
    const crystal = cone(beacon, glow(0xffc95e, 1.5), 0.62, 1.9, 0, 4.4, 0, 6); crystal.name = 'crystal';
    const l = new THREE.PointLight(0xffc95e, 260, 55, 1.9); l.position.y = 4.6; beacon.add(l);
  }
  const probes = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group(); g.visible = false;
    ball(g, std(0x33302c, 0.4, { flatShading: false,  metalness: 0.7 }), 0.72, 0, 0, 0, 1, 0.72, 1);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.11, 8, 20), std(0x8a6a3e, 0.4, { flatShading: false,  metalness: 0.8 }));
    ring.rotation.x = Math.PI / 2.4; g.add(ring);
    ball(g, glow(0xff4a3a, 2.4), 0.2, 0, -0.28, 0.55).castShadow = false;
    cyl(g, std(0x33302c, 0.4, { flatShading: false,  metalness: 0.7 }), 0.05, 0.07, 0.5, 0, 0.62, 0, 6);
    ball(g, glow(0xffb03a, 2), 0.11, 0, 0.92, 0).castShadow = false;
    const underGlow = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.07, 6, 16), glow(0x2ee6c8, 1.8));
    underGlow.rotation.x = Math.PI / 2; underGlow.position.y = -0.42; g.add(underGlow);
    group.add(g);
    probes.push({ g, hp: 50, alive: false, angle: i * 1.26, shootT: 2 + i * 0.7 });
  }
  // Guardian statue: player + horse + dog + eagle, Meridian Vale plaza.
  // Built always, shown only if the Guardian fate is locked (or as a clearly
  // labelled staging preview that writes nothing to the save).
  const statue = new THREE.Group(); place(statue, VALE.x, VALE.z + 9); statue.rotation.y = Math.PI; statue.visible = false; group.add(statue);
  {
    const bronze = std(0x8a6a3b, 0.45, { flatShading: false,  metalness: 0.65 });
    const darkBronze = std(0x6b4f2c, 0.5, { flatShading: false,  metalness: 0.6 });
    box(statue, M(0x9a8d78, 0.95), 7.6, 1.1, 5.6, 0, 0.55, 0);
    box(statue, M(0x84755e, 0.95), 6.4, 0.7, 4.6, 0, 1.45, 0);
    box(statue, darkBronze, 2.6, 1.15, 0.18, 0, 0.72, 2.86); // plaque (names/date in guide text)
    const horse = quadruped(0x8a6a3b, 0x75582f, 1.55); horse.position.set(-0.6, 1.8, -0.4); horse.rotation.y = 0.35;
    horse.traverse(o => { if (o.isMesh) o.material = bronze; }); statue.add(horse);
    const hero = new THREE.Group(); hero.position.set(2.15, 1.8, 0.9); hero.rotation.y = -0.25; statue.add(hero);
    cyl(hero, bronze, 0.21, 0.3, 1.05, 0, 1.05, 0, 9);
    ball(hero, bronze, 0.24, 0, 1.92, 0, 0.9, 1.05, 0.95);
    cyl(hero, darkBronze, 0.42, 0.46, 0.07, 0, 2.12, 0, 14);           // cowboy hat brim
    cyl(hero, darkBronze, 0.24, 0.27, 0.3, 0, 2.28, 0, 12);
    for (const sx of [-1, 1]) {
      cyl(hero, bronze, 0.1, 0.085, 0.85, sx * 0.17, 0.43, 0, 7);
      const arm = cyl(hero, bronze, 0.075, 0.06, 0.85, sx * 0.42, 1.28, 0.05, 7);
      arm.rotation.z = sx * (sx > 0 ? 1.85 : 0.35);                      // right arm raised for the eagle
    }
    const dog = quadruped(0x8a6a3b, 0x75582f, 0.52); dog.position.set(1.15, 1.8, 1.75); dog.rotation.y = 0.5;
    dog.traverse(o => { if (o.isMesh) o.material = bronze; }); statue.add(dog);
    const eagle = bird(0x8a6a3b, 0x6b4f2c, 0.85); eagle.position.set(2.95, 3.62, 0.95); eagle.rotation.y = -0.4;
    eagle.traverse(o => { if (o.isMesh) o.material = bronze; }); statue.add(eagle);
  }
  // Other fates' exclusive monuments (never the statue).
  const vaultWing = new THREE.Group(); place(vaultWing, 174, 86); vaultWing.visible = false; group.add(vaultWing);
  {
    box(vaultWing, M(0x4a4238, 0.7), 6.5, 3.6, 5, 0, 1.8, 0);
    cyl(vaultWing, std(0x8a6a3e, 0.4, { flatShading: false,  metalness: 0.8 }), 2.2, 2.2, 0.5, 0, 3.85, 0, 20);
    const door = cyl(vaultWing, std(0xb08a4e, 0.35, { flatShading: false,  metalness: 0.85 }), 1.25, 1.25, 0.28, 0, 1.75, 2.55, 22);
    door.rotation.x = Math.PI / 2;
    ball(vaultWing, glow(0x2ee6c8, 1.6), 0.18, 0, 1.75, 2.78).castShadow = false;
  }
  const hangarSign = new THREE.Group(); place(hangarSign, 124, 92); hangarSign.visible = false; group.add(hangarSign);
  {
    cyl(hangarSign, M(0x6b4a2c), 0.12, 0.14, 3.2, -1.6, 1.6, 0, 8);
    cyl(hangarSign, M(0x6b4a2c), 0.12, 0.14, 3.2, 1.6, 1.6, 0, 8);
    box(hangarSign, std(0x3a342c, 0.5, { flatShading: false,  metalness: 0.5 }), 4.4, 1.5, 0.18, 0, 3.1, 0);
    cyl(hangarSign, glow(0x2ee6c8, 1.1), 0.55, 0.75, 0.22, -1.35, 3.1, 0.12, 16).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) box(hangarSign, glow(0xffb03a, 1.2), 0.5, 0.12, 0.1, 0.35 + i * 0.75, 3.1, 0.13);
    cyl(hangarSign, M(0x8a8578, 0.9), 4.6, 4.6, 0.18, 0, 0.09, 5.5, 22); // landing pad
  }

  // ---- Bigfoot ----------------------------------------------------------
  const bigfoot = new THREE.Group(); bigfoot.visible = false; group.add(bigfoot);
  const bfParts = {};
  {
    const fur = M(0x4a3520, 1), furDark = M(0x33241a, 1), skinBf = M(0x7a5c3e, 0.9);
    ball(bigfoot, fur, 0.72, 0, 1.95, 0, 0.95, 1.3, 0.72);
    ball(bigfoot, furDark, 0.55, 0, 1.35, 0.08, 0.9, 1.0, 0.7);
    ball(bigfoot, fur, 0.55, 0, 2.68, -0.04, 1.3, 0.55, 0.78);           // trapezius shelf
    ball(bigfoot, M(0x5a4230, 1), 0.34, -0.3, 2.32, 0.42, 0.95, 0.8, 0.55); // chest
    ball(bigfoot, M(0x5a4230, 1), 0.34, 0.3, 2.32, 0.42, 0.95, 0.8, 0.55);
    ball(bigfoot, fur, 0.4, 0, 3.02, 0.05, 0.88, 1.05, 0.9);
    ball(bigfoot, furDark, 0.26, 0, 2.6, 0.27, 0.95, 1.2, 0.65); // beard mass under the jaw
    ball(bigfoot, skinBf, 0.3, 0, 2.88, 0.3, 0.85, 0.8, 0.7); // face
    ball(bigfoot, furDark, 0.2, 0, 3.16, 0.34, 1.25, 0.42, 0.6);         // brow ridge
    ball(bigfoot, skinBf, 0.11, 0, 2.94, 0.52, 0.85, 0.75, 0.7);         // nose
    box(bigfoot, M(0x241812, 0.9), 0.24, 0.045, 0.06, 0, 2.74, 0.48);    // mouth
    for (const sx of [-1, 1]) {
      ball(bigfoot, glow(0xffb03a, 1.8), 0.065, sx * 0.14, 3.07, 0.44).castShadow = false;
      ball(bigfoot, skinBf, 0.1, sx * 0.37, 3.02, 0.02, 0.45, 0.8, 0.7);  // ear
      const arm = new THREE.Group(); arm.position.set(sx * 0.72, 2.55, 0); bigfoot.add(arm);
      ball(arm, fur, 0.27, 0, 0.02, 0, 0.95, 1.05, 0.95);                 // deltoid
      cyl(arm, fur, 0.17, 0.13, 1.55, 0, -0.72, 0, 11);
      ball(arm, fur, 0.19, 0, -1.08, 0.02, 0.9, 1.25, 0.9);               // forearm mass
      ball(arm, furDark, 0.2, 0, -1.55, 0.04, 0.85, 1.35, 0.9);
      ball(arm, furDark, 0.09, sx * -0.16, -1.48, 0.16, 0.8, 1.3, 0.8);   // thumb
      for (const fx of [-0.11, 0, 0.11]) ball(arm, furDark, 0.055, fx, -1.79, 0.07, 0.85, 1.65, 0.85); // hanging fingers
      bfParts[sx < 0 ? 'armL' : 'armR'] = arm;
      const leg = new THREE.Group(); leg.position.set(sx * 0.34, 1.25, 0); bigfoot.add(leg);
      cyl(leg, fur, 0.24, 0.16, 1.25, 0, -0.6, 0, 11);
      ball(leg, fur, 0.27, 0, -0.42, 0.03, 0.92, 1.15, 0.95);             // thigh
      ball(leg, furDark, 0.24, 0, -1.16, 0.22, 0.8, 0.38, 1.9); // huge foot, sole on the ground
      for (const tx of [-0.13, 0, 0.13]) {
        ball(leg, skinBf, 0.075, tx, -1.2, 0.64, 0.9, 0.65, 1.5);         // toes, soles grounded
      }
      bfParts[sx < 0 ? 'legL' : 'legR'] = leg;
    }
    const crest = cone(bigfoot, furDark, 0.34, 0.8, 0, 3.48, -0.08, 7); // crest
    crest.scale.set(0.85, 1, 0.62); crest.rotation.x = -0.18;
  }
  const trackSites = [[398, 452], [452, 408], [438, 468]].map(([x, z], i) => ({
    x, z, done: false, g: footprints(x, z, i * 2.1, 5, 2.6, 0x241a10),
  }));
  const trailCam = new THREE.Group(); place(trailCam, 414, 444); trailCam.visible = false; group.add(trailCam);
  cyl(trailCam, M(0x4c3620, 1), 0.3, 0.42, 6.5, 0, 3.25, 0, 8);
  box(trailCam, M(0x2e3a2a, 0.6), 0.42, 0.32, 0.3, 0, 1.7, 0.42);
  ball(trailCam, glow(0xff4a3a, 1.6), 0.05, 0.12, 1.78, 0.6).castShadow = false;
  // Rare-animal follower (kept gift or live-cargo escort).
  const rareFollower = new THREE.Group(); rareFollower.visible = false; group.add(rareFollower);
  let rareBody = null;
  function buildRareBody(speciesId) {
    if (rareBody) rareFollower.remove(rareBody);
    if (speciesId === 'golden-eagle-chick') rareBody = bird(0xc9973f, 0x8a6428, 0.8);
    else if (speciesId === 'silver-wolf-pup') rareBody = quadruped(0xb9c2c9, 0xe8edf0, 0.55);
    else if (speciesId === 'black-mustang-foal') rareBody = quadruped(0x211d1a, 0x38302a, 0.85);
    else if (speciesId === 'albino-buffalo-calf') rareBody = quadruped(0xf1ead9, 0xded2ba, 0.8, false, true);
    else rareBody = quadruped(0xf4f1e8, 0xe2dccb, 0.62, false);
    rareFollower.add(rareBody);
  }

  // ---- Swamp giants -----------------------------------------------------
  function buildAnaconda() {
    const g = new THREE.Group(); g.visible = false; group.add(g);
    const hide = std(0x4a5a2e, 0.55, { flatShading: false,  emissive: 0x14200c, emissiveIntensity: 0.4 });
    const belly = M(0xb8a878, 0.8);
    const segs = [];
    for (let i = 0; i < 15; i++) {
      const r = i < 4 ? 0.78 + i * 0.045 : Math.max(0.3, 0.96 - (i - 4) * 0.062);
      const s = ball(g, hide, r, 0, 0, -i * 1.55, 1, 0.82, 1.25);
      segs.push(s);
      // Belly crescent + dark saddle, parented to the segment so both
      // ride the slither sway instead of floating beside the body.
      ball(s, belly, 0.72, 0, -0.55, 0, 0.8, 0.42, 1.02).castShadow = false;
      if (i % 2 === 0) ball(s, M(0x2e3d1e, 0.7), 0.58, 0, 0.72, 0, 0.95, 0.36, 1.0).castShadow = false;
    }
    const head = new THREE.Group(); head.position.set(0, 0.4, 1.5); g.add(head);
    ball(head, hide, 0.95, 0, 0, 0, 0.92, 0.72, 1.35);
    const jaw = ball(head, belly, 0.78, 0, -0.42, 0.35, 0.85, 0.42, 1.3); jaw.name = 'jaw';
    ball(head, M(0x7a2e35, 0.6), 0.55, 0, -0.12, 0.72, 0.8, 0.5, 1).name = 'mouth';
    for (const sx of [-1, 1]) {
      ball(head, hide, 0.24, sx * 0.5, 0.42, 0.66, 1, 0.55, 1.15);        // brow ridge
      ball(head, glow(0xffd23a, 2), 0.13, sx * 0.52, 0.36, 0.74).castShadow = false;
      ball(head, M(0x1e2a16, 0.8), 0.055, sx * 0.2, 0.2, 1.24).castShadow = false; // nostril
      for (let i = 0; i < 4; i++) cone(head, M(0xf2ead2, 0.4), 0.05, 0.3, sx * (0.3 + i * 0.13), -0.34, 1.05 - i * 0.3, 5).rotation.x = Math.PI;
      const tongue = box(head, M(0xb03a4a, 0.5), 0.07, 0.025, 0.62, sx * 0.09, -0.3, 1.42);
      tongue.rotation.y = sx * 0.22; tongue.castShadow = false;           // forked tongue
    }
    const trap = new THREE.Group(); trap.position.set(1.0, 0.5, -9); g.add(trap); // poacher snare to remove
    const snare = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.09, 7, 18), M(0x8a8f96, 0.45));
    snare.rotation.x = 0.4; trap.add(snare);
    box(trap, M(0x5d4630, 1), 0.16, 1.1, 0.16, 0.8, -0.4, 0);
    return { g, head, jaw, segs, trap };
  }
  function buildCrocodile() {
    const g = new THREE.Group(); g.visible = false; group.add(g);
    const hide = std(0x3d4a34, 0.6, { flatShading: false,  emissive: 0x101a0e, emissiveIntensity: 0.35 });
    const belly = M(0xc2b490, 0.85);
    ball(g, hide, 1.55, 0, 0, 0, 0.95, 0.62, 2.5);
    ball(g, belly, 1.35, 0, -0.36, 0.2, 0.88, 0.5, 2.3);
    for (let i = 0; i < 9; i++) {
      const z = 2.6 - i * 0.95;
      const topY = 0.96 * Math.sqrt(Math.max(0.1, 1 - (z / 3.875) ** 2));
      for (const sx of [-1, 1]) {
        cone(g, M(0x2c3826, 0.8), 0.24, 0.52, sx * 0.44, topY - 0.04, z, 7); // twin scute rows
      }
    }
    const tailSegs = [];
    for (let i = 0; i < 7; i++) {
      const seg = ball(g, hide, 1.05 - i * 0.13, 0, -0.1, -3.6 - i * 1.35, 0.9 - i * 0.07, 0.55, 1.2);
      tailSegs.push(seg);
      cone(seg, M(0x2c3826, 0.8), 0.2, 0.55, 0, 1.0, 0, 7).castShadow = false; // tail spike rides the sway
    }
    for (const [lx, lz] of [[-1.5, 2.2], [1.5, 2.2], [-1.5, -2.4], [1.5, -2.4]]) {
      const leg = cyl(g, hide, 0.34, 0.26, 1.7, lx, -0.35, lz, 11); leg.rotation.z = lx > 0 ? 1.05 : -1.05;
      const footX = lx + Math.sign(lx) * 0.78;
      ball(g, hide, 0.34, footX, -0.72, lz + 0.18, 0.95, 0.45, 1.45);      // splayed foot
      for (const tx of [-0.2, 0, 0.2]) {
        cone(g, M(0xe6dcc4, 0.5), 0.07, 0.34, footX + tx, -0.74, lz + 0.72, 7).rotation.x = Math.PI / 2;
      }
    }
    for (let i = 0; i < 3; i++) {                                          // old scars on the flank
      const scar = box(g, M(0xd9cfb4, 0.9), 0.07, 0.85 - i * 0.14, 0.07, 1.42, 0.28, 0.7 - i * 0.42);
      scar.rotation.z = 0.5; scar.rotation.y = 0.35; scar.castShadow = false;
    }
    const head = new THREE.Group(); head.position.set(0, 0.28, 4.1); g.add(head);
    ball(head, hide, 1.05, 0, 0, 0.4, 0.92, 0.55, 1.75);
    ball(head, hide, 0.72, 0, -0.04, 1.55, 0.78, 0.42, 1.1);              // tapered snout
    for (const sx of [-1, 1]) {
      ball(head, hide, 0.14, sx * 0.22, 0.26, 2.08, 1, 0.7, 1.2);          // nostril bump
      ball(head, M(0x141c10, 0.8), 0.055, sx * 0.22, 0.34, 2.14).castShadow = false;
    }
    const jaw = ball(head, belly, 0.92, 0, -0.42, 0.75, 0.85, 0.34, 1.7); jaw.name = 'jaw';
    for (const sx of [-1, 1]) ball(head, hide, 0.34, sx * 0.7, -0.24, -0.52, 0.72, 0.85, 1.15); // jaw hinge muscles into the skull
    ball(head, M(0x7a2e35, 0.6), 0.7, 0, -0.18, 1.05, 0.82, 0.42, 1.5).name = 'mouth';
    for (const sx of [-1, 1]) {
      ball(head, hide, 0.3, sx * 0.55, 0.48, 0.15);
      ball(head, glow(0xffd23a, 2), 0.13, sx * 0.55, 0.66, 0.34).castShadow = false;
      // Upper teeth follow the jaw taper: narrow at the snout, wide at the hinge.
      for (let i = 0; i < 6; i++) cone(head, M(0xf2ead2, 0.4), 0.07, 0.42, sx * (0.48 + i * 0.07), -0.34, 1.9 - i * 0.42, 7).rotation.x = Math.PI;
      // Lower fang + teeth parented to the jaw so they drop when it opens.
      cone(jaw, M(0xf2ead2, 0.4), 0.1, 1.6, sx * 0.59, 1.05, 0.47, 7);
      for (let i = 0; i < 3; i++) cone(jaw, M(0xf2ead2, 0.4), 0.08, 0.95, sx * (0.66 + i * 0.09), 0.85, 0.1 - i * 0.3, 7);
    }
    const trap = new THREE.Group(); trap.position.set(1.5, 0.3, 4.6); g.add(trap); // poacher hook rig
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 7, 16, 4.2), M(0x8a8f96, 0.4));
    hook.rotation.z = 2.4; trap.add(hook);
    cyl(trap, M(0x6b5a3e, 1), 0.05, 0.05, 2.6, 0.4, 1.2, 0, 6).rotation.z = 0.4;
    return { g, head, jaw, segs: tailSegs, trap };
  }
  const giantMesh = { anaconda: buildAnaconda(), crocodile: buildCrocodile() };
  const trophyMark = new THREE.Group(); trophyMark.visible = false; group.add(trophyMark);
  {
    place(trophyMark, RIVERLIGHT_SIGN.x + 3, RIVERLIGHT_SIGN.z + 2);
    cyl(trophyMark, M(0x6b4a2c), 0.14, 0.17, 3.4, 0, 1.7, 0, 8);
    ball(trophyMark, M(0xe6dcc4, 0.8), 0.85, 0, 3.6, 0, 0.9, 0.6, 1.7); // mounted skull
    for (let i = 0; i < 6; i++) cone(trophyMark, M(0xf2ead2, 0.4), 0.07, 0.45, (i % 2 ? 0.5 : -0.5), 3.25, 1.1 - Math.floor(i / 2) * 0.55, 5).rotation.x = Math.PI;
  }

  // ---- projectiles & shot visual (pooled) -------------------------------
  const projectiles = [];
  for (let i = 0; i < 14; i++) {
    const bolt = ball(group, glow(0x54f2d8, 2.6), 0.16, 0, -50, 0, 1, 1, 3.2); bolt.visible = false; bolt.castShadow = false;
    const rock = ball(group, M(0x6e6252, 1), 0.42, 0, -50, 0, 1, 0.85, 1); rock.visible = false;
    projectiles.push({ bolt, rock, active: false, kind: 'bolt', vx: 0, vy: 0, vz: 0, dmg: 9, life: 0 });
  }
  function fireProjectile(kind, from, tx, ty, tz, speed, dmg, arc = 0) {
    const pr = projectiles.find(p => !p.active); if (!pr) return;
    const dx = tx - from.x, dy = ty - from.y, dz = tz - from.z;
    const d = Math.max(1, Math.hypot(dx, dy, dz));
    pr.active = true; pr.kind = kind; pr.dmg = dmg; pr.life = 4;
    pr.vx = dx / d * speed; pr.vz = dz / d * speed; pr.vy = dy / d * speed + arc;
    const mesh = kind === 'rock' ? pr.rock : pr.bolt;
    mesh.position.set(from.x, from.y, from.z); mesh.visible = true;
    mesh.lookAt(tx, ty, tz);
    (kind === 'rock' ? pr.bolt : pr.rock).visible = false;
  }
  const shotLine = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0 }));
  shotLine.visible = false; group.add(shotLine);
  let shotLineT = 0;
  function showShot(from, to, laser) {
    const dir = new THREE.Vector3(to.x - from.x, to.y - from.y, to.z - from.z);
    const len = Math.max(1, dir.length());
    shotLine.scale.set(laser ? 2.4 : 1, len, laser ? 2.4 : 1);
    shotLine.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    shotLine.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    shotLine.material.color.set(laser ? 0x54f2d8 : 0xffe9a8);
    shotLine.material.opacity = 0.95; shotLine.visible = true; shotLineT = laser ? 0.22 : 0.16;
  }

  // ---- runtime state ----------------------------------------------------
  const S = {
    t: 0, staged: {}, statuePreview: false, hinted: {},
    ufoMode: 'hidden', // hidden|hover|descend|fate|fight|guardian|depart|parked|flying
    ufoY: 0, descendT: 0, departT: 0, beaconHp: 300, wave: 0, waveState: 'idle', repairCd: 0,
    flying: false, flyY: 0,
    bfMode: 'hidden', // hidden|roam|fight|secrecy|gift|gone
    bfHp: 650, bfTarget: null, bfLeap: null, bfPause: 0, bfAttackT: 3, knockT: 6, secrecyStep: 0,
    giant: { anaconda: null, crocodile: null }, // per-kind encounter state or null
    stagState: 'idle', stagT: 0, fishState: 'idle', fishT: 0, buffaloFled: false,
    packageState: 'idle', stationState: 'idle',
    pendingShot: null, shotCd: 0, stamina: 100, leap: null, leapCd: 0, spaceWas: false,
    escort: null, // {species, name, buyer, dest:{x,z,label}, price}
    objectiveT: 0, lastObjective: '',
  };
  const mins = () => (cal.hour || 0) * 60 + (cal.minute || 0);
  const inMins = (a, b) => { const m = mins(); return a <= b ? (m >= a && m <= b) : (m >= a || m <= b); };
  const weatherIs = re => !cal.weather || re.test(String(cal.weather));
  function windowOpen(id) {
    if (S.staged[id]) return true;
    const def = LEGEND_BY_ID[id];
    if (!def || cal.month !== def.month) return false;
    const w = seededWindow(id, cal.year || 2027, def.month);
    if (cal.day < w.start || cal.day > w.end) return false;
    switch (id) {
      case 'ufo': return inMins(23 * 60 + 40, 20) && weatherIs(/clear|fair|calm/i);
      case 'bigfoot': return (inMins(310, 370) || inMins(1090, 1150)) && weatherIs(/fog|mist|rain|drizzle/i);
      case 'anaconda': case 'crocodile': return inMins(22 * 60, 2 * 60) && weatherIs(/rain|storm|fog|mist/i);
      case 'stag': return inMins(310, 400);
      case 'goldenFish': return inMins(23 * 60 + 20, 40);
      case 'albinoBuffalo': return inMins(320, 420);
      case 'sunStones': return inMins(600, 870);
      case 'package': return mins() >= 19 * 60 && weatherIs(/rain|fog|mist|storm/i);
      case 'station': return inMins(22 * 60 + 30, 90);
      default: return false;
    }
  }
  function grantClue(id, level, msg) {
    const cur = L.clues[id] || 0;
    if (level > cur) {
      L.clues[id] = level; save();
      say('Legend clue recorded — ' + LEGEND_BY_ID[id].name + (msg ? '. ' + msg : ''), 5200);
      gainXp(15);
    } else if (msg) say(msg, 4200);
  }
  function seenOnce(id) {
    if (!L.seen[id]) {
      L.seen[id] = (cal.year || '') + '-' + (cal.month || '') + '-' + (cal.day || '');
      say('Legend sighted — ' + LEGEND_BY_ID[id].name + ' · ' + (cal.label || (MONTHS[cal.month] + ' ' + cal.day)), 6000);
      gainXp(60); save();
    }
  }
  const clueLevel = id => L.clues[id] || 0;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  // ---- panels ------------------------------------------------------------
  function openPanel(title, html, onAct) {
    if (!ctx.ui || !ctx.ui.open) { say(title, 5000); return; }
    ctx.ui.open(title, html, (root, close) => {
      root.querySelectorAll('[data-act]').forEach(btn => {
        btn.addEventListener('click', () => onAct(btn.getAttribute('data-act'), root, close));
      });
    });
  }
  const btn = (act, label, sub = '') =>
    '<button data-act="' + act + '" style="display:block;width:100%;text-align:left;margin:6px 0;padding:10px 12px;border-radius:10px;border:1px solid #8a6a3e;background:rgba(38,30,20,.92);color:#f3e6c8;cursor:pointer;font:inherit">' +
    '<b>' + label + '</b>' + (sub ? '<div style="opacity:.82;font-size:.88em;margin-top:2px">' + sub + '</div>' : '') + '</button>';
  function guideHtml() {
    const year = cal.year || 2027;
    let h = '<div style="max-width:640px;line-height:1.45">';
    h += '<p style="font-style:italic">“The legends of Sundial Basin are real. Rare things walk this valley. Watch the dates, the weather, and your partners.”</p>';
    h += '<p>Each legend owns <b>one month</b> and a seeded date window inside it. Outside the window you will find only traces, rumours and clues — never the creature. Rumours at the Pinewatch and Riverlight signs, and this board, fill the clue slots below. Press <b>L</b> any time to reopen this guide.</p>';
    h += '<h3>Annual legend calendar</h3><ul style="margin:4px 0 10px 18px;padding:0">';
    const calRows = [
      ['January – February', 'Quiet months. Clues, preparation, minor traces only.'],
      ['March', 'The White Stag — equinox dawns.'],
      ['April', 'The Golden Fish — spring-flood nights.'],
      ['May', 'The Albino Buffalo — calving-season dawns.'],
      ['June', 'The Seven Sun Stones — high-sun glints, solstice alignment.'],
      ['July', 'River festival and preparation. No major legend.'],
      ['August', 'The rainy month. Giant anaconda early, giant crocodile late — never together.'],
      ['September', 'The Anonymous Package — harvest-fog evenings.'],
      ['October', 'The Giant of the Pines — fog at dawn and dusk.'],
      ['November', 'The Abandoned Courier Station — long-night radio.'],
      ['December', 'The Visitors of Solstice Peak — clear nights, highest summit only.'],
    ];
    for (const [m, t] of calRows) h += '<li><b>' + m + ':</b> ' + t + '</li>';
    h += '</ul><h3>Legends</h3>';
    for (const def of LEGENDS) {
      const lv = clueLevel(def.id), w = seededWindow(def.id, year, def.month);
      const fate = L.fates[def.id];
      h += '<div style="border:1px solid rgba(138,106,62,.55);border-radius:10px;padding:9px 12px;margin:8px 0">';
      h += '<b>' + esc(def.name) + '</b> <span style="opacity:.75">· ' + MONTHS[def.month] + (fate ? ' · fate sealed: ' + esc(fate) : '') + (L.seen[def.id] ? ' · sighted ' + esc(L.seen[def.id]) : '') + '</span>';
      h += '<div><b>Where:</b> ' + (lv >= 1 ? esc(def.where) : '??? — ask around, read the signs.') + '</div>';
      h += '<div><b>When:</b> ' + (lv >= 2 ? esc(def.when) + ' <b>' + year + ' window: ' + MONTHS[def.month] + ' ' + w.start + '–' + w.end + '.</b>' : '??? — ' + MONTHS[def.month] + ' is its month; the exact seeded nights are still unknown.') + '</div>';
      h += '<div><b>Before that:</b> ' + (lv >= 3 ? esc(def.before) : '???') + '</div>';
      h += '<div><b>Sign:</b> ' + (lv >= 3 ? esc(def.sign) : '???') + '</div></div>';
    }
    if (L.abilities.stride) h += '<p><b>Stride of the Giant:</b> G = charged leap · hold Shift on foot = sprint burst · Space jumps higher. Stamina and cooldown apply.</p>';
    if (L.abilities.laser) h += '<p><b>Laser weapon:</b> Q fires a fast teal bolt instead of a bow shot.</p>';
    if (L.abilities.ufo) h += '<p><b>Stolen UFO:</b> board it where it rests, fly with W/A/S/D + Space/C, land with E. Energy cells drain in flight and recharge on the ground.</p>';
    if (L.guardian) h += '<p><b>River guardian:</b> ' + esc(L.guardian.name) + ' (' + (L.guardian.kind === 'anaconda' ? 'Mother of Reeds' : 'the Old King') + ') escorts your boat and drives off normal crocodiles and snakes.</p>';
    if (L.rareAnimals.length) h += '<p><b>Rare animals kept:</b> ' + L.rareAnimals.map(a => esc(a.name) + ' the ' + esc(a.speciesName)).join(', ') + '.</p>';
    h += btn('close', 'Close guide');
    return h + '</div>';
  }
  function openGuide() {
    if (ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) { ctx.ui.close(); return; }
    openPanel('Valley Legends', guideHtml(), (act, root, close) => { if (act === 'close') close(); });
  }
  function fatePanel(title, intro, options, onPick) {
    let h = '<div style="max-width:560px;line-height:1.45"><p>' + intro + '</p>';
    h += '<p style="color:#ffb03a"><b>Warning: this choice seals a fate for this save. The other paths close forever.</b></p>';
    for (const o of options) h += btn(o.act, o.label, o.sub);
    h += btn('leave', 'Not yet — step back', 'Nothing is sealed. The window may not wait, though.');
    openPanel(title, h + '</div>', (act, root, close) => { close(); if (act !== 'leave') onPick(act); });
  }
  function namingPanel(title, intro, suggestions, onName) {
    let h = '<div style="max-width:520px;line-height:1.45"><p>' + intro + '</p>';
    h += '<input id="lg-name" maxlength="24" placeholder="Type a name…" style="width:100%;padding:10px;border-radius:10px;border:1px solid #8a6a3e;background:rgba(20,16,12,.95);color:#f3e6c8;font:inherit;box-sizing:border-box">';
    h += btn('typed', 'Give this name');
    for (const s of suggestions) h += btn('name:' + s, 'Name: ' + s);
    openPanel(title, h + '</div>', (act, root, close) => {
      let name = suggestions[0] || 'Friend';
      if (act === 'typed') { const inp = root.querySelector('#lg-name'); if (inp && inp.value.trim()) name = inp.value.trim(); }
      else if (act.startsWith('name:')) name = act.slice(5);
      close(); onName(name);
    });
  }

  // ---- encounter logic ---------------------------------------------------
  const pDist = (x, z) => dist2(pos().x, pos().z, x, z);
  const peakGroundY = gy(SOLSTICE_PEAK.x, SOLSTICE_PEAK.z);
  function setBossObjective(text) {
    if (text !== S.lastObjective && S.t - S.objectiveT > 0.45) {
      S.lastObjective = text; S.objectiveT = S.t; objective(text, 1600);
    }
  }
  // UFO ------------------------------------------------------------------
  function spawnUfoEncounter() {
    S.ufoMode = 'descend'; S.descendT = 0; S.ufoY = peakGroundY + 17;
    ufo.visible = true; ufoParts.beam.visible = true;
    ufo.position.set(SOLSTICE_PEAK.x, S.ufoY, SOLSTICE_PEAK.z);
    aliens.forEach((a, i) => {
      a.hp = 100; a.alive = true; a.angle = i / 3 * Math.PI * 2 + 0.5; a.shootT = 2.4 + i;
      a.g.visible = true;
      a.g.position.set(SOLSTICE_PEAK.x + Math.cos(a.angle) * 3, S.ufoY - 5, SOLSTICE_PEAK.z + Math.sin(a.angle) * 3);
    });
    seenOnce('ufo');
    say('Radio static. A silent craft hangs over Solstice Peak — and three figures are descending in its light.', 7000);
    objective('The Visitors of Solstice Peak — approach the three figures (E)', 9000);
  }
  function hideUfoEncounter() {
    S.ufoMode = 'hidden'; ufo.visible = false;
    aliens.forEach(a => { a.g.visible = false; });
    probes.forEach(p => { p.alive = false; p.g.visible = false; });
    beacon.visible = false;
  }
  function openUfoFate() {
    if (L.fates.ufo) { say('The summit is quiet. That December choice is sealed: ' + L.fates.ufo + '.', 5000); return; }
    fatePanel('The Three Visitors',
      'Three slender figures stand in the teal light. One raises a hand — an offer, a warning, and a question, all at once. The valley below holds five villages who never asked for visitors.',
      [
        { act: 'cooperate', label: 'Fate 1 — Cooperate', sub: 'Take their payment: +5,000 SOL and an alien-thread jacket. The villages will wonder where the money came from.' },
        { act: 'fight', label: 'Fate 2 — Fight and steal the craft', sub: 'Three laser-armed aliens, on their ground. Win and the laser weapon and the UFO are yours — with limited energy cells.' },
        { act: 'guardian', label: 'Fate 3 — Guardian of the Valley', sub: 'Refuse both. Hold the summit beacon against their probes and drive them off without killing them. Only this fate earns the Meridian Vale statue.' },
      ], pick => {
        if (pick === 'cooperate') {
          L.fates.ufo = 'cooperate'; addSol(5000); grant('alien-thread-jacket'); gainXp(250);
          vaultWing.visible = true; S.ufoMode = 'depart'; S.departT = 0; save();
          say('A case of SOL, a jacket woven with thread that hums, and silence. +5,000 SOL. An alien-funded vault wing rises in Meridian Vale.', 8000);
          objective('Fate sealed: Cooperate. The visitors depart.', 7000);
        } else if (pick === 'fight') {
          L.fates.ufo = 'fight'; S.ufoMode = 'fight'; save();
          say('You draw your bow on the summit of the world. The three visitors raise weapons that glow teal. Q to shoot — keep moving!', 7000);
          objective('Defeat the three visitors — Q to shoot', 8000);
        } else if (pick === 'guardian') {
          L.fates.ufo = 'guardian'; S.ufoMode = 'guardian'; S.wave = 0; S.waveState = 'between';
          S.beaconHp = 300; S.waveT = 2.5; beacon.visible = true; save();
          say('“This valley is not for sale, and not for taking.” The visitors withdraw to their craft — and their probes descend on the beacon. Defend it! Q to shoot, E at the beacon to repair.', 8500);
          objective('Guardian of the Valley — defend the summit beacon', 8000);
        }
      });
  }
  function completeGuardian() {
    L.statue = true; grant('guardian-ceremony-coat'); gainXp(400);
    L.partnerBond = 'maximum'; statue.visible = true; S.statuePreview = false;
    S.ufoMode = 'depart'; S.departT = 0; beacon.visible = false; save();
    say('The probes fall silent. In the craft\'s light, three figures bow — and leave the valley in peace. At dawn, Meridian Vale unveils your statue: you, your horse, your dog, your eagle. Guardian ceremony coat granted.', 10000);
    objective('Guardian of the Valley — see your statue in Meridian Vale plaza', 10000);
  }
  function completeUfoFight() {
    L.abilities.laser = true; L.abilities.ufo = true;
    L.ufoPos = { x: SOLSTICE_PEAK.x, z: SOLSTICE_PEAK.z }; L.ufoEnergy = 100;
    grant('laser-trim-jacket'); gainXp(400); hangarSign.visible = true;
    S.ufoMode = 'parked'; save();
    say('The last visitor falls. Their laser weapon is yours — Q now fires a teal bolt — and the craft settles onto the summit, waiting. Board it with E. A hangar sign and landing pad mark Meridian Vale.', 10000);
    objective('Board the stolen UFO (E) — Space/C rise and sink, E to land', 10000);
  }
  function startWave(n) {
    S.wave = n; S.waveState = 'active';
    const count = [3, 4, 5][n - 1] || 5;
    probes.forEach((p, i) => {
      p.alive = i < count; p.hp = 50; p.angle = i / count * Math.PI * 2 + n;
      p.shootT = 2.2 + i * 0.8; p.g.visible = p.alive;
    });
    say('Probe wave ' + n + ' of 3 — ' + count + ' machines circling the beacon. Shoot them down (Q)!', 5500);
  }
  // Bigfoot ----------------------------------------------------------------
  function spawnBigfoot() {
    S.bfMode = 'roam'; S.bfHp = 650; S.bfPause = 2.5; S.bfLeap = null; S.knockT = 5;
    bigfoot.visible = true;
    place(bigfoot, FOREST.x - 12, FOREST.z - 8);
    seenOnce('bigfoot');
    say('Wood-knock. Answering wood-knock. Something very tall is moving between the pines — approach slowly and speak with E when it pauses.', 7000);
    objective('The Giant of the Pines — approach when it pauses (E)', 9000);
  }
  function openBigfootFate() {
    if (L.fates.bigfoot === 'kill') { say('The deep forest is silent now. It stays silent.', 4500); return; }
    if (L.fates.bigfoot === 'cooperate') { startSecrecy(); return; }
    fatePanel('The Giant of the Pines',
      'It could kill you with one swing. Instead it watches, breathing fog, one huge hand resting on a pine it snapped like kindling. Hunters would pay a fortune for proof. The ranger would pay for a photograph. It is waiting to see what you are.',
      [
        { act: 'kill', label: 'Fate 1 — Kill it and take its stride', sub: 'A boss fight: leaping charges and thrown rocks, 650 HP. Victory grants Stride of the Giant (G leap, sprint burst, high jump) and a forest cloak. The forest goes silent.' },
        { act: 'cooperate', label: 'Fate 2 — Protect its secret', sub: 'Erase its tracks, move the trail camera, tell no one. In return it leads you to a super-rare animal each year — keep it, or sell it for a very high price.' },
      ], pick => {
        if (pick === 'kill') {
          L.fates.bigfoot = 'kill'; S.bfMode = 'fight'; S.bfAttackT = 2.2; save();
          say('It understands. The roar shakes needles from every pine. Q to shoot — dodge the leaping charges and rocks!', 7000);
          objective('The Giant of the Pines — HP 650/650 · Q to shoot', 8000);
        } else {
          L.fates.bigfoot = 'cooperate'; save(); startSecrecy();
        }
      });
  }
  function startSecrecy() {
    if (L.giftYear === (cal.year || 2027)) {
      say('The giant knocks once, gently, from the dark. This year\'s gift is already given. Come back next October.', 6000);
      S.bfMode = 'roam'; return;
    }
    S.bfMode = 'secrecy'; S.secrecyStep = 0;
    trackSites.forEach(t => { t.done = false; t.g.visible = true; });
    trailCam.visible = true;
    say('It presses one finger to its lips — an old, old gesture. Erase its three track sites before the hunters find them, then move the ranger\'s trail camera.', 8000);
    objective('Protect the secret — erase 3 track sites (E), then move the trail camera', 10000);
  }
  function secrecyProgress() {
    const erased = trackSites.filter(t => t.done).length;
    if (erased < 3) objective('Protect the secret — track sites erased ' + erased + '/3 (E at the giant footprints)', 8000);
    else objective('Protect the secret — move the trail camera on the marked pine (E)', 8000);
  }
  function offerRareGift() {
    S.bfMode = 'gift';
    const species = RARE_SPECIES[Math.abs((cal.year || 2027)) % RARE_SPECIES.length];
    trailCam.visible = false;
    fatePanel('A Gift From the Giant',
      'At dawn it leads you to a hollow where a ' + species.name.toLowerCase() + ' waits, orphaned and unafraid. The giant watches what you choose. One such gift each year — never more.',
      [
        { act: 'keep', label: 'Keep and name it', sub: 'It follows you as a rare partner and is recorded in your legends.' },
        { act: 'sell-collector', label: 'Sell to the Meridian collector — 3,000 SOL', sub: 'Live-cargo escort to the courier office in Meridian Vale. Highest cash; the giant will know.' },
        { act: 'sell-conservation', label: 'Sell to Buffalo Bend conservation — 1,800 SOL', sub: 'Live-cargo escort to the ranch edge. Less cash, full trust kept.' },
      ], pick => {
        L.giftYear = cal.year || 2027; save();
        if (pick === 'keep') {
          namingPanel('Name your ' + species.name, 'It looks up at you. A name, then, for the rarest partner in the basin.', species.names, name => {
            L.rareAnimals.push({ species: species.id, speciesName: species.name, name, year: cal.year || 2027 });
            buildRareBody(species.id); rareFollower.visible = true;
            place(rareFollower, pos().x + 3, pos().z + 2);
            gainXp(200); save();
            say(name + ' the ' + species.name + ' joins you. The giant knocks once and is gone between the pines.', 7000);
            objective(name + ' follows you — a gift of the Giant of the Pines', 7000);
            S.bfMode = 'roam';
          });
        } else {
          const collector = pick === 'sell-collector';
          buildRareBody(species.id); rareFollower.visible = true;
          place(rareFollower, pos().x + 3, pos().z + 2);
          S.escort = {
            species, name: species.name, price: collector ? 3000 : 1800,
            dest: collector ? { x: BOARD.x, z: BOARD.z, label: 'the Meridian collector at the courier office' }
                             : { x: RANCH.x, z: RANCH.z, label: 'the Buffalo Bend conservation ranch' },
          };
          say('Live cargo: the ' + species.name + ' follows you. Keep it close and deliver it to ' + S.escort.dest.label + ' for ' + S.escort.price.toLocaleString('en-US') + ' SOL.', 8000);
          objective('Escort the ' + species.name + ' to ' + S.escort.dest.label, 10000);
          S.bfMode = 'roam';
        }
      });
  }
  function completeBigfootKill() {
    L.abilities.stride = true; grant('bigfoot-forest-cloak'); gainXp(400); save();
    S.bfMode = 'gone';
    say('It falls like a cut pine. Something of its stride stays in your legs: G = charged leap, hold Shift = sprint burst, Space jumps higher. Bigfoot forest cloak granted. The deep forest goes silent.', 10000);
    objective('Stride of the Giant gained — try G', 8000);
  }
  // Giants -----------------------------------------------------------------
  function newGiantState(kind) {
    return { kind, mode: 'encounter', hp: kind === 'anaconda' ? 900 : 1100, maxHp: kind === 'anaconda' ? 900 : 1100,
      angle: Math.random() * 6.28, feed: 0, feedCd: 0, trapRemoved: false, testT: 0, lunges: 0,
      attackT: 3.5, mouthT: 0, mouthOpen: false, chargeT: 0, x: SWAMP.x, z: SWAMP.z, heading: 0, speed: 3.2 };
  }
  function spawnGiant(kind) {
    S.giant[kind] = newGiantState(kind);
    const m = giantMesh[kind]; m.g.visible = true; m.trap.visible = true;
    seenOnce(kind);
    if (kind === 'anaconda') say('The reeds part. Mother of Reeds rises from black water, longer than the half-sunk boat. Approach and choose with E — or back away slowly.', 7500);
    else say('Two unblinking eyes. Then the channel itself stands up: the Old King, scarred and enormous. Approach and choose with E — or back away slowly.', 7500);
    objective((kind === 'anaconda' ? 'Mother of Reeds' : 'The Old King') + ' — approach and choose its fate (E)', 9000);
  }
  function openGiantFate(kind) {
    const g = S.giant[kind]; if (!g) return;
    const name = kind === 'anaconda' ? 'Mother of Reeds' : 'The Old King';
    if (L.fates[kind]) { say(name + '\'s fate is already sealed: ' + L.fates[kind] + '.', 5000); return; }
    fatePanel(name,
      'Villages pooled a fortune for this creature\'s death. But Riverlight elders whisper another path: feed it, free it from the poachers\' ' + (kind === 'anaconda' ? 'snare' : 'hook rig') + ', survive its test — and it may guard your boat for life. It can never be both.',
      [
        { act: 'kill', label: 'Fate 1 — Kill it for the bounty', sub: (kind === 'anaconda' ? '900' : '1,100') + ' HP, phases and weak points: shoot the open mouth. Reward 4,000 SOL and a trophy at Riverlight.' },
        { act: 'tame', label: 'Fate 2 — Tame it as your river guardian', sub: 'Feed it three times (E, with pauses), remove the poacher trap (E), then survive its test charge without shooting. Then name it.' },
      ], pick => {
        if (pick === 'kill') {
          g.mode = 'fight'; g.attackT = 2.5;
          say(name + ' strikes! Q to shoot — the open mouth and ' + (kind === 'anaconda' ? 'constricting coils' : 'rolling belly') + ' take heavy damage.', 7000);
          objective(name + ' — HP ' + g.hp + '/' + g.maxHp + ' · Q to shoot', 8000);
        } else {
          g.mode = 'tame-feed'; g.feed = 0; g.feedCd = 0;
          say('Slowly. Offer food from the bank (E), three times, letting it settle between each. Do not shoot.', 7000);
          objective('Tame ' + name + ' — feed it 0/3 (E when close)', 9000);
        }
      });
  }
  function completeGiantKill(kind) {
    const name = kind === 'anaconda' ? 'Mother of Reeds' : 'The Old King';
    L.fates[kind] = 'kill'; L.trophies.push(kind); addSol(4000); gainXp(400);
    trophyMark.visible = true; giantMesh[kind].g.visible = false; S.giant[kind] = null; save();
    say(name + ' is dead. The pooled village bounty pays 4,000 SOL, and its skull is mounted at the Riverlight sign. The swamp feels smaller already.', 9000);
    objective(name + ' slain — +4,000 SOL bounty', 8000);
  }
  function completeGiantTame(kind) {
    const name = kind === 'anaconda' ? 'Mother of Reeds' : 'The Old King';
    const suggestions = kind === 'anaconda' ? ['Reeda', 'Sister', 'Longwater'] : ['Old King', 'Bishop', 'Granite'];
    namingPanel('Name your river guardian', name + ' settles beside the bank, watching you with ancient patience. A guardian deserves a name of its own.', suggestions, chosen => {
      L.fates[kind] = 'tame';
      L.guardian = { kind, name: chosen };
      grant('swamp-guardian-waders'); gainXp(400); save();
      const g = S.giant[kind]; if (g) g.mode = 'guardian-idle';
      giantMesh[kind].trap.visible = false;
      say(chosen + ' is your river guardian now. Whenever you ride a boat, ' + chosen + ' swims alongside and normal crocodiles and snakes flee. Swamp guardian waders granted.', 9500);
      objective(chosen + ' guards your boat — take to the river', 8000);
    });
  }

  // Minor legends ------------------------------------------------------------
  function minorDoneThisYear(id) { return L.minor[id + 'Year'] === (cal.year || 2027); }
  function minorReward(id, sol, xp, text) {
    L.minor[id + 'Year'] = cal.year || 2027; if (sol) addSol(sol); gainXp(xp); save();
    say(text, 8000);
  }
  // Shooting: Q schedules a delayed cone check (bow draw / laser instant).
  function fireShot(camYaw) {
    if (S.shotCd > 0) return;
    const laser = !!L.abilities.laser;
    S.shotCd = laser ? 0.32 : 0.75;
    S.pendingShot = { at: S.t + (laser ? 0.07 : 0.34), camYaw: camYaw != null ? camYaw : (ctx.getCamYaw ? ctx.getCamYaw() : 0), laser };
    // Scaring the white stag / albino buffalo with a shot is a real choice.
    if (stag.visible && pDist(stag.position.x, stag.position.z) < 45 && S.stagState !== 'done') {
      S.stagState = 'fled'; say('The white stag vanishes into the fog. It was never a target.', 5000);
    }
    if (buffalo.visible && pDist(buffalo.position.x, buffalo.position.z) < 40 && !S.buffaloFled) {
      S.buffaloFled = true; say('The albino buffalo melts into the herd. Dawn is over for that legend.', 5000);
    }
    const g = S.giant.anaconda || S.giant.crocodile;
    if (g && g.mode.startsWith('tame') && pDist(g.x, g.z) < 55) {
      g.mode = 'fight'; g.attackT = 1.2;
      say('You shot at it during the taming. Trust is gone — it attacks! (Its fate is not sealed; survive or retreat.)', 6500);
    }
  }
  function resolveShot(shot) {
    const p = pos();
    const fx = -Math.sin(shot.camYaw), fz = -Math.cos(shot.camYaw);
    const targets = [];
    const add = (x, y, z, r, hit) => targets.push({ x, y, z, r, hit });
    aliens.forEach(a => { if (a.alive && a.g.visible && S.ufoMode === 'fight') add(a.g.position.x, a.g.position.y + 1.3, a.g.position.z, 1.5, () => {
      a.hp -= shot.laser ? 60 : 34;
      if (a.hp <= 0) { a.alive = false; a.g.rotation.x = -Math.PI / 2; a.g.position.y = gy(a.g.position.x, a.g.position.z) + 0.4;
        const left = aliens.filter(o => o.alive).length;
        say(left ? 'One visitor down. ' + left + ' still standing.' : 'The last visitor falls.', 4500);
        if (!left) completeUfoFight();
      } else say('Hit! A visitor staggers — HP ' + Math.max(0, a.hp) + '/100.', 2600);
    }); });
    probes.forEach(pr => { if (pr.alive) add(pr.g.position.x, pr.g.position.y, pr.g.position.z, 1.7, () => {
      pr.hp -= shot.laser ? 60 : 50;
      if (pr.hp <= 0) { pr.alive = false; pr.g.visible = false; say('Probe destroyed in a shower of bronze sparks.', 3000); }
      else say('Probe hit — HP ' + pr.hp + '/50.', 2200);
    }); });
    if (bigfoot.visible && S.bfMode === 'fight') add(bigfoot.position.x, bigfoot.position.y + 2.2, bigfoot.position.z, 2.3, () => {
      S.bfHp -= shot.laser ? 70 : 45;
      if (S.bfHp <= 0) { bigfoot.rotation.x = -Math.PI / 2; bigfoot.position.y = gy(bigfoot.position.x, bigfoot.position.z) + 0.7; completeBigfootKill(); }
      else setBossObjective('The Giant of the Pines — HP ' + Math.max(0, S.bfHp) + '/650 · Q to shoot, dodge its leaps');
    });
    for (const kind of ['anaconda', 'crocodile']) {
      const g = S.giant[kind];
      if (g && (g.mode === 'fight' || g.mode === 'test')) {
        const name = kind === 'anaconda' ? 'Mother of Reeds' : 'The Old King';
        add(g.x, gy(g.x, g.z) + 1.6, g.z, 4.6, () => {
          const weak = g.mouthOpen || g.chargeT > 0;
          const dmg = Math.round((shot.laser ? 80 : 55) * (weak ? 2.5 : 1));
          g.hp -= dmg;
          if (weak) say('Weak point! ' + dmg + ' damage into the open mouth of ' + name + '.', 3200);
          if (g.hp <= 0) completeGiantKill(kind);
          else setBossObjective(name + ' — HP ' + Math.max(0, g.hp) + '/' + g.maxHp + (weak ? ' · weak point!' : ' · wait for the open mouth'));
        });
      }
    }
    let best = null, bestScore = 1e9;
    for (const t of targets) {
      const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
      if (d > 68) continue;
      if (d < 3.4) { if (d < bestScore) { bestScore = d; best = t; } continue; }
      const dot = (dx * fx + dz * fz) / d;
      const ang = Math.acos(clamp(dot, -1, 1));
      const allowed = 0.34 + Math.atan2(t.r, d);
      if (ang < allowed && d + ang * 40 < bestScore) { bestScore = d + ang * 40; best = t; }
    }
    const from = { x: p.x, y: p.y + 1.55, z: p.z };
    if (best) { showShot(from, best, shot.laser); best.hit(); }
    else {
      showShot(from, { x: p.x + fx * 42, y: p.y + 1.4, z: p.z + fz * 42 }, shot.laser);
      if (targets.length) say(shot.laser ? 'The bolt cracks past its target.' : 'The arrow falls wide. Aim with the camera, then Q.', 2600);
    }
  }

  // ---- per-frame step -----------------------------------------------------
  function step(dt, elapsed, input, camYaw) {
    dt = clamp(dt || 0, 0, 0.1); S.t += dt;
    const p = pos(), t = S.t;
    S.shotCd = Math.max(0, S.shotCd - dt);
    S.leapCd = Math.max(0, S.leapCd - dt);
    S.repairCd = Math.max(0, S.repairCd - dt);
    S.stamina = clamp(S.stamina + dt * 16, 0, 100);
    if (S.pendingShot && t >= S.pendingShot.at) { const s = S.pendingShot; S.pendingShot = null; resolveShot(s); }
    if (shotLine.visible) { shotLineT -= dt; shotLine.material.opacity = Math.max(0, shotLineT * 4); if (shotLineT <= 0) shotLine.visible = false; }
    // Stride high jump: boost a normal jump's upward velocity once.
    const space = !!(ctx.keys && ctx.keys.Space);
    if (space && !S.spaceWas && L.abilities.stride && !S.flying) {
      const st = P();
      if (typeof st.vy === 'number' && st.vy > 0.5 && st.vy < 11 && S.stamina >= 12) { st.vy = 12.5; S.stamina -= 12; }
    }
    S.spaceWas = space;
    // Projectiles vs player.
    for (const pr of projectiles) {
      if (!pr.active) continue;
      pr.life -= dt;
      const mesh = pr.kind === 'rock' ? pr.rock : pr.bolt;
      if (pr.kind === 'rock') pr.vy -= 15 * dt;
      mesh.position.x += pr.vx * dt; mesh.position.y += pr.vy * dt; mesh.position.z += pr.vz * dt;
      const d = Math.hypot(mesh.position.x - p.x, mesh.position.y - (p.y + 1.1), mesh.position.z - p.z);
      if (d < 1.7) { damage(pr.dmg, pr.kind === 'rock' ? 'a thrown rock' : 'alien laser fire'); pr.active = false; mesh.visible = false; }
      else if (pr.life <= 0 || mesh.position.y < gy(mesh.position.x, mesh.position.z) - 0.5) { pr.active = false; mesh.visible = false; }
    }
    // Persistent monuments / statue visibility.
    statue.visible = !!L.statue || S.statuePreview;
    vaultWing.visible = L.fates.ufo === 'cooperate';
    hangarSign.visible = L.fates.ufo === 'fight';
    trophyMark.visible = L.trophies.length > 0;
    beacon.visible = S.ufoMode === 'guardian' || (pDist(SOLSTICE_PEAK.x, SOLSTICE_PEAK.z) < 240 && !L.fates.ufo);
    if (beacon.visible) { const c = beacon.getObjectByName('crystal'); if (c) { c.rotation.y += dt * 0.8; c.position.y = 4.4 + Math.sin(t * 2) * 0.12; } }

    // ---- UFO lifecycle: December + summit + near, or it does not exist.
    const nearPeak = pDist(SOLSTICE_PEAK.x, SOLSTICE_PEAK.z);
    if (!L.fates.ufo && S.ufoMode === 'hidden' && windowOpen('ufo') && nearPeak < 220) spawnUfoEncounter();
    if (S.ufoMode === 'descend' || S.ufoMode === 'fate') {
      if (!windowOpen('ufo') && nearPeak > 260) hideUfoEncounter();
      else {
        S.descendT += dt;
        ufo.position.y = peakGroundY + 17 + Math.sin(t * 0.7) * 0.8;
        ufo.rotation.y += dt * 0.12;
        ufoParts.beam.material.opacity = 0.13 + Math.sin(t * 3) * 0.04;
        aliens.forEach((a, i) => {
          const gx = SOLSTICE_PEAK.x + Math.cos(a.angle) * 7, gz = SOLSTICE_PEAK.z + Math.sin(a.angle) * 7;
          const k = clamp((S.descendT - i * 0.9) / 3.2, 0, 1);
          a.g.position.set(lerp(SOLSTICE_PEAK.x, gx, k), lerp(peakGroundY + 12, gy(gx, gz), k * k) + (k >= 1 ? Math.sin(t * 1.6 + i * 2) * 0.05 : 0), lerp(SOLSTICE_PEAK.z, gz, k));
          a.g.rotation.y = Math.atan2(p.x - a.g.position.x, p.z - a.g.position.z);
        });
        if (S.descendT > 5) S.ufoMode = 'fate';
      }
    } else if (S.ufoMode === 'fight') {
      ufo.position.y = peakGroundY + 17 + Math.sin(t * 0.7) * 0.8; ufo.rotation.y += dt * 0.2;
      let alive = 0;
      aliens.forEach((a, i) => {
        if (!a.alive) return; alive++;
        a.angle += dt * (0.24 + i * 0.05) * (i % 2 ? -1 : 1);
        const r = 11 + Math.sin(t * 0.9 + i * 2.1) * 3;
        const gx = SOLSTICE_PEAK.x + Math.cos(a.angle) * r, gz = SOLSTICE_PEAK.z + Math.sin(a.angle) * r;
        a.g.position.set(gx, gy(gx, gz) + Math.abs(Math.sin(t * 5 + i)) * 0.14, gz);
        a.g.rotation.y = Math.atan2(p.x - gx, p.z - gz);
        a.shootT -= dt;
        const arm = a.g.getObjectByName('armR'); if (arm) arm.rotation.x = a.shootT < 0.45 ? -1.5 : -0.4;
        if (a.shootT <= 0 && nearPeak < 90) {
          a.shootT = 2.1 + Math.random() * 1.1;
          fireProjectile('bolt', { x: gx, y: a.g.position.y + 1.35, z: gz }, p.x, p.y + 1.15, p.z, 42, 9);
        }
      });
      if (alive) setBossObjective('The three visitors — ' + alive + ' standing · Q to shoot, keep moving');
    } else if (S.ufoMode === 'guardian' && nearPeak > 300) {
      if (S.waveState === 'active') { S.wave = 0; S.waveState = 'between'; S.waveT = 3;
        probes.forEach(pr => { pr.alive = false; pr.g.visible = false; });
        say('You left the summit. The probes withdraw and the beacon recharges — return to Solstice Peak to hold it again.', 6000); }
      ufo.visible = false;
    } else if (S.ufoMode === 'guardian') {
      ufo.visible = true;
      ufo.position.y = peakGroundY + 19 + Math.sin(t * 0.6) * 0.9; ufo.rotation.y += dt * 0.16;
      aliens.forEach(a => { a.g.visible = false; });
      if (S.waveState === 'between') { S.waveT -= dt; if (S.waveT <= 0) startWave(S.wave + 1); }
      else if (S.waveState === 'active') {
        let alive = 0;
        for (const pr of probes) {
          if (!pr.alive) continue; alive++;
          pr.angle += dt * 0.55;
          const bx = beacon.position.x, bz = beacon.position.z;
          pr.g.position.set(bx + Math.cos(pr.angle) * 15, beacon.position.y + 6.5 + Math.sin(t * 2.2 + pr.angle * 3) * 1.1, bz + Math.sin(pr.angle) * 15);
          pr.g.rotation.y += dt * 2.4;
          pr.shootT -= dt;
          if (pr.shootT <= 0) {
            pr.shootT = 3.4 + Math.random() * 1.4;
            S.beaconHp -= 5;
            fireProjectile('bolt', pr.g.position, bx, beacon.position.y + 4.2, bz, 34, 0);
            if (t - (S.hinted.beaconWarn || 0) > 7) { S.hinted.beaconWarn = t; say('A probe scorches the beacon — beacon HP ' + Math.max(0, Math.round(S.beaconHp)) + '/300. Repair with E beside it.', 3000); }
          }
        }
        setBossObjective('Guardian of the Valley — wave ' + S.wave + '/3 · probes ' + alive + ' · beacon HP ' + Math.max(0, Math.round(S.beaconHp)) + '/300');
        if (S.beaconHp <= 0) {
          S.beaconHp = 300; S.wave = 0; S.waveState = 'between'; S.waveT = 4;
          probes.forEach(pr => { pr.alive = false; pr.g.visible = false; });
          say('The beacon goes dark and the probes withdraw to recharge. It relights itself — hold the summit and try the waves again. Your fate is sealed; the valley still needs its guardian.', 8000);
        } else if (alive === 0) {
          if (S.wave >= 3) completeGuardian();
          else { S.waveState = 'between'; S.waveT = 3.5; say('Wave ' + S.wave + ' destroyed. The beacon hums. They are sending more…', 4500); }
        }
      }
    } else if (S.ufoMode === 'depart') {
      S.departT += dt;
      ufo.position.y += dt * (4 + S.departT * 7); ufo.rotation.y += dt * (0.4 + S.departT * 0.5);
      ufoParts.beam.visible = false;
      aliens.forEach(a => { a.g.visible = false; });
      if (S.departT > 7) { ufo.visible = false; S.ufoMode = 'hidden'; }
    } else if (L.abilities.ufo && !S.flying) {
      // Parked stolen craft: real, boardable, where you left it.
      S.ufoMode = 'parked';
      const d = pDist(L.ufoPos.x, L.ufoPos.z);
      ufo.visible = d < 340;
      if (ufo.visible) {
        ufo.position.set(L.ufoPos.x, gy(L.ufoPos.x, L.ufoPos.z) + 3.4 + Math.sin(t * 1.1) * 0.25, L.ufoPos.z);
        ufo.rotation.y += dt * 0.05; ufoParts.beam.visible = false;
        L.ufoEnergy = clamp(L.ufoEnergy + dt * 2.2, 0, 100);
      }
    }
    if (S.flying) { // keep craft + pilot glued; movement in moveOverride
      ufo.visible = true; ufoParts.beam.visible = true;
      ufo.position.set(p.x, S.flyY, p.z);
      ufo.rotation.y = -(camYaw || 0);
      L.ufoEnergy = clamp(L.ufoEnergy - dt * ((input && input.boost) ? 2.6 : 1.25), 0, 100);
      if (L.ufoEnergy <= 0) { say('Energy cells empty — the craft settles to the ground to recharge.', 5000); landUfo(); }
      else if (((t * 2) | 0) !== (((t - dt) * 2) | 0)) setBossObjective('Flying the stolen UFO — energy ' + Math.round(L.ufoEnergy) + '% · Space/C rise/sink · E to land');
    }

    // ---- Bigfoot lifecycle: October fog dawn/dusk, dense forest only.
    const nearForest = pDist(FOREST.x, FOREST.z);
    if (S.bfMode === 'hidden' && L.fates.bigfoot !== 'kill' && windowOpen('bigfoot') && nearForest < 190) spawnBigfoot();
    if (bigfoot.visible && S.bfMode !== 'gone') {
      if ((S.bfMode === 'roam') && (!windowOpen('bigfoot') || nearForest > 260)) {
        bigfoot.visible = false; S.bfMode = 'hidden';
        say('A final wood-knock, far off. The giant is gone until its next fog.', 4500);
      } else if (S.bfMode === 'roam' || S.bfMode === 'secrecy' || S.bfMode === 'gift') {
        // Bounds far and fast between trees, then pauses and watches.
        if (S.bfLeap) {
          const lp = S.bfLeap; lp.t += dt / lp.dur;
          const k = clamp(lp.t, 0, 1);
          bigfoot.position.set(lerp(lp.x0, lp.x1, k), lerp(gy(lp.x0, lp.z0), gy(lp.x1, lp.z1), k) + Math.sin(k * Math.PI) * lp.h, lerp(lp.z0, lp.z1, k));
          bigfoot.rotation.y = Math.atan2(lp.x1 - lp.x0, lp.z1 - lp.z0);
          bfParts.armL.rotation.x = -2.4 + k * 1.6; bfParts.armR.rotation.x = -2.4 + k * 1.6;
          bfParts.legL.rotation.x = Math.sin(k * 9) * 0.8; bfParts.legR.rotation.x = -Math.sin(k * 9) * 0.8;
          if (lp.t >= 1) { S.bfLeap = null; S.bfPause = 3.2 + Math.random() * 2.4; }
        } else {
          S.bfPause -= dt;
          bigfoot.rotation.y = Math.atan2(p.x - bigfoot.position.x, p.z - bigfoot.position.z);
          bigfoot.position.y = gy(bigfoot.position.x, bigfoot.position.z) + Math.sin(t * 1.7) * 0.05;
          bfParts.armL.rotation.x = Math.sin(t * 1.7) * 0.12; bfParts.armR.rotation.x = -Math.sin(t * 1.7) * 0.12;
          if (S.bfPause <= 0) {
            const a = Math.random() * Math.PI * 2, d = 26 + Math.random() * 30;
            const tx = clamp(FOREST.x + Math.cos(a) * d, FOREST.x - 85, FOREST.x + 85);
            const tz = clamp(FOREST.z + Math.sin(a) * d, FOREST.z - 85, FOREST.z + 85);
            S.bfLeap = { x0: bigfoot.position.x, z0: bigfoot.position.z, x1: tx, z1: tz, t: 0, dur: clamp(d / 17, 0.8, 2.2), h: 3.5 + Math.random() * 3 };
          }
        }
        S.knockT -= dt;
        if (S.knockT <= 0) { S.knockT = 9 + Math.random() * 8; if (nearForest < 150) say('Wood-knock… wood-knock. It knows exactly where you are.', 3600); }
      } else if (S.bfMode === 'fight') {
        S.bfAttackT -= dt;
        if (S.bfLeap) {
          const lp = S.bfLeap; lp.t += dt / lp.dur;
          const k = clamp(lp.t, 0, 1);
          bigfoot.position.set(lerp(lp.x0, lp.x1, k), lerp(gy(lp.x0, lp.z0), gy(lp.x1, lp.z1), k) + Math.sin(k * Math.PI) * lp.h, lerp(lp.z0, lp.z1, k));
          bigfoot.rotation.y = Math.atan2(lp.x1 - lp.x0, lp.z1 - lp.z0);
          bfParts.armL.rotation.x = -2.8; bfParts.armR.rotation.x = -2.8;
          if (lp.t >= 1) {
            S.bfLeap = null;
            if (pDist(bigfoot.position.x, bigfoot.position.z) < 4.2) { damage(16, 'the Giant of the Pines'); say('It lands like a falling tree — 16 damage. Keep your distance and shoot (Q).', 3800); }
            else say('The ground shakes where it lands. That was meant for you.', 3200);
          }
        } else {
          bigfoot.rotation.y = Math.atan2(p.x - bigfoot.position.x, p.z - bigfoot.position.z);
          const d = pDist(bigfoot.position.x, bigfoot.position.z);
          if (d > 13) { // very fast run between attacks
            const sp = (S.bfHp < 220 ? 13.5 : 10.5) * dt;
            bigfoot.position.x += (p.x - bigfoot.position.x) / d * sp;
            bigfoot.position.z += (p.z - bigfoot.position.z) / d * sp;
            bigfoot.position.y = gy(bigfoot.position.x, bigfoot.position.z) + Math.abs(Math.sin(t * 9)) * 0.22;
            bfParts.legL.rotation.x = Math.sin(t * 9) * 0.95; bfParts.legR.rotation.x = -Math.sin(t * 9) * 0.95;
            bfParts.armL.rotation.x = -Math.sin(t * 9) * 0.8; bfParts.armR.rotation.x = Math.sin(t * 9) * 0.8;
          } else {
            bigfoot.position.y = gy(bigfoot.position.x, bigfoot.position.z);
            if (S.bfAttackT <= 0) {
              S.bfAttackT = S.bfHp < 220 ? 2.4 : 3.4;
              if (Math.random() < 0.55) {
                S.bfLeap = { x0: bigfoot.position.x, z0: bigfoot.position.z, x1: p.x, z1: p.z, t: 0, dur: clamp(d / 19, 0.55, 1.4), h: 4.6 };
                say('It leaps — move!', 2200);
              } else {
                fireProjectile('rock', { x: bigfoot.position.x, y: bigfoot.position.y + 3.1, z: bigfoot.position.z }, p.x, p.y + 1, p.z, 24, 12, 6.5);
                say('It hurls a rock the size of a helmet!', 2400);
              }
            }
          }
        }
        setBossObjective('The Giant of the Pines — HP ' + Math.max(0, S.bfHp) + '/650 · Q to shoot');
        if (nearForest > 320) { S.bfMode = 'hidden'; bigfoot.visible = false; say('You outran the fog. The giant does not leave its forest — and it will remember this.', 5500); }
      }
    }
    // Rare follower / live-cargo escort.
    if (rareFollower.visible) {
      let d = pDist(rareFollower.position.x, rareFollower.position.z);
      if (d > 95) { // off-screen catch-up so escorts never soft-lock
        rareFollower.position.x = p.x + 6; rareFollower.position.z = p.z + 5; d = pDist(rareFollower.position.x, rareFollower.position.z);
      }
      if (d > 3.4) {
        const sp = clamp(d * 0.9, 2.5, 11) * dt;
        rareFollower.position.x += (p.x - rareFollower.position.x) / d * sp;
        rareFollower.position.z += (p.z - rareFollower.position.z) / d * sp;
        rareFollower.rotation.y = Math.atan2(p.x - rareFollower.position.x, p.z - rareFollower.position.z);
      }
      rareFollower.position.y = gy(rareFollower.position.x, rareFollower.position.z) + Math.abs(Math.sin(t * 7)) * 0.08;
      if (S.escort && pDist(S.escort.dest.x, S.escort.dest.z) < 9 && d < 14) {
        addSol(S.escort.price); gainXp(150);
        say('Delivered safely to ' + S.escort.dest.label + '. +' + S.escort.price.toLocaleString('en-US') + ' SOL. Somewhere in the pines, a giant knocks once.', 8000);
        objective('Live cargo delivered — +' + S.escort.price.toLocaleString('en-US') + ' SOL', 7000);
        S.escort = null; rareFollower.visible = false; save();
      }
    }

    // ---- Swamp giants: August only, separate windows, never together.
    const nearSwamp = pDist(SWAMP.x, SWAMP.z);
    for (const kind of ['anaconda', 'crocodile']) {
      const other = kind === 'anaconda' ? 'crocodile' : 'anaconda';
      if (!S.giant[kind] && !L.fates[kind] && windowOpen(kind) && nearSwamp < 200 && !S.giant[other]) spawnGiant(kind);
      const g = S.giant[kind];
      const mesh = giantMesh[kind];
      if (!g) {
        // A tamed guardian outside its encounter: escort logic below owns it.
        if (!(L.guardian && L.guardian.kind === kind)) mesh.g.visible = false;
        continue;
      }
      const name = kind === 'anaconda' ? 'Mother of Reeds' : 'The Old King';
      if ((g.mode === 'encounter') && (!windowOpen(kind) || nearSwamp > 280)) {
        S.giant[kind] = null; mesh.g.visible = false;
        say('The swamp goes quiet and ordinary again. ' + name + ' has withdrawn until its next August night.', 5200);
        continue;
      }
      // Movement: slow patrol circles; approach the player when fighting/taming.
      g.angle += dt * 0.05;
      let tx = SWAMP.x + Math.cos(g.angle) * 17, tz = SWAMP.z + Math.sin(g.angle) * 13;
      const dPlayer = pDist(g.x, g.z);
      if (g.mode === 'fight' || g.mode === 'test') { tx = p.x; tz = p.z; }
      else if (g.mode.startsWith('tame')) { tx = p.x; tz = p.z; }
      else if (g.mode === 'encounter' && dPlayer < 70) { tx = p.x; tz = p.z; } // curious: drifts toward you, stops at 16 m
      const dx = tx - g.x, dz = tz - g.z, dd = Math.hypot(dx, dz) || 1;
      const wantDist = g.mode === 'encounter' ? (dPlayer < 70 ? 16 : 0) : (g.mode.startsWith('tame') ? 13 : 7.5);
      let speed = g.mode === 'fight' ? (g.hp < g.maxHp * 0.33 ? 6.4 : 4.6) : 3.0;
      if (g.chargeT > 0) { g.chargeT -= dt; speed = 13; }
      if (dd > wantDist) { g.x += dx / dd * speed * dt; g.z += dz / dd * speed * dt; }
      g.heading = Math.atan2(dx, dz);
      const waterY = gy(g.x, g.z);
      mesh.g.position.set(g.x, waterY + 0.55 + Math.sin(t * 1.3 + (kind === 'anaconda' ? 0 : 2)) * 0.14, g.z);
      mesh.g.rotation.y = g.heading;
      mesh.g.rotation.z = (kind === 'crocodile' && g.chargeT > 0) ? Math.sin(t * 9) * 0.55 : 0; // death-roll belly
      if (kind === 'anaconda') mesh.segs.forEach((s, i) => { s.position.x = Math.sin(t * 2.1 - i * 0.75) * (0.35 + i * 0.09); });
      else mesh.segs.forEach((s, i) => { s.position.x = Math.sin(t * 2.4 - i * 0.8) * (0.25 + i * 0.16); });
      // Mouth / weak-point cycle.
      g.mouthT -= dt;
      if (g.mouthT <= 0) { g.mouthOpen = !g.mouthOpen; g.mouthT = g.mouthOpen ? 2.6 : 3.8; }
      mesh.jaw.position.y = g.mouthOpen ? -0.85 : -0.42;
      mesh.head.rotation.x = g.mouthOpen ? -0.28 : 0.05;
      mesh.trap.visible = !g.trapRemoved && g.mode !== 'fight';
      if (g.mode === 'fight' || g.mode === 'test') {
        g.attackT -= dt;
        if (g.attackT <= 0) {
          g.attackT = g.hp < g.maxHp * 0.33 ? 3.0 : 4.2;
          g.chargeT = 1.15; g.mouthOpen = true; g.mouthT = 1.6;
          say(kind === 'anaconda' ? 'Mother of Reeds coils and lunges — mouth wide open. Shoot the weak point (Q) or move!'
                                  : 'The Old King death-rolls toward you, belly and jaws exposed. Shoot the weak point (Q) or move!', 3400);
          if (g.mode === 'test') {
            g.lunges++;
            if (g.lunges >= 3) { g.mode = 'tame-done'; completeGiantTame(kind); }
            else objective('Survive the test — lunge ' + g.lunges + '/3 · do not shoot', 6000);
          }
        }
        if (dPlayer < 6.5 && g.chargeT > 0 && !g.hitThisCharge) {
          g.hitThisCharge = true;
          damage(kind === 'anaconda' ? 18 : 22, name);
          say(name + (kind === 'anaconda' ? ' constricts you — 18 damage. Break away to the bank!' : ' snaps shut on you — 22 damage. Break away to the bank!'), 4000);
          if (store.river && store.river.boating) say('The hull groans — your boat takes the worst of it. The giant is damaging the boat!', 4000);
        }
        if (g.chargeT <= 0) g.hitThisCharge = false;
        if (g.mode === 'fight') setBossObjective(name + ' — HP ' + Math.max(0, g.hp) + '/' + g.maxHp + (g.mouthOpen ? ' · mouth open: weak point!' : ' · armoured hide: wait for the mouth'));
        if (nearSwamp > 340 && g.mode === 'fight') {
          g.hp = Math.min(g.maxHp, g.hp + g.maxHp * 0.4); g.mode = 'encounter';
          say('You escaped the swamp. ' + name + ' sinks and recovers some strength — retreat is allowed, but it is not free.', 6000);
        }
      }
      if (g.mode.startsWith('tame')) g.feedCd = Math.max(0, g.feedCd - dt);
    }
    // Guardian escort: swims alongside the boat, drives off normal crocs
    // (the river module reads store.legends.guardian for their flee logic).
    if (L.guardian) {
      const kind = L.guardian.kind, mesh = giantMesh[kind];
      const otherActive = S.giant[kind === 'anaconda' ? 'crocodile' : 'anaconda'];
      const boating = !!(store.river && store.river.boating) ||
        (p.x < -330 && p.z > 520 && p.y <= gy(p.x, p.z) + 1.6 && Math.hypot((P().vel && P().vel.x) || 0, (P().vel && P().vel.z) || 0) > 3);
      if (boating && !otherActive && !S.giant[kind]) {
        mesh.g.visible = true; mesh.trap.visible = false;
        const yaw = camYaw || 0;
        const sideX = Math.cos(yaw) * 11, sideZ = -Math.sin(yaw) * 11;
        const gx = p.x + sideX, gz = p.z + sideZ;
        mesh.g.position.x = lerp(mesh.g.position.x || gx, gx, clamp(dt * 1.6, 0, 1));
        mesh.g.position.z = lerp(mesh.g.position.z || gz, gz, clamp(dt * 1.6, 0, 1));
        mesh.g.position.y = gy(mesh.g.position.x, mesh.g.position.z) + 0.55 + Math.sin(t * 1.4) * 0.15;
        mesh.g.rotation.y = Math.atan2(-Math.sin(yaw), -Math.cos(yaw));
        mesh.segs.forEach((s, i) => { s.position.x = Math.sin(t * 2.2 - i * 0.75) * (0.3 + i * 0.1); });
        if (!S.hinted.guardianEscort) { S.hinted.guardianEscort = true; say(L.guardian.name + ' surfaces alongside your boat. Normal crocodiles and snakes scatter — your guardian is on watch.', 6500); }
      } else if (!S.giant[kind]) {
        mesh.g.visible = false; S.hinted.guardianEscort = false;
      }
    }

    // ---- Minor legends ---------------------------------------------------
    // White stag (March dawn): follow quietly, never shoot.
    const stagActive = windowOpen('stag') && !minorDoneThisYear('stag') && pDist(395, 470) < 210;
    if (stagActive && S.stagState === 'idle') { S.stagState = 'waiting'; stag.visible = true; place(stag, 395, 470); seenOnce('stag'); say('In the dawn fog, a white stag stands in the clearing, watching you. Follow it quietly (E to begin) — holstered bow, soft steps.', 7000); }
    if (stag.visible) {
      if (!stagActive && S.stagState !== 'following') { stag.visible = false; if (S.stagState === 'waiting' || S.stagState === 'fled') S.stagState = 'idle'; }
      else if (S.stagState === 'following') {
        S.stagT += dt;
        const k = clamp(S.stagT / 42, 0, 1);
        const sx = lerp(395, 462, k), sz = lerp(470, 512, k);
        stag.position.set(sx, gy(sx, sz), sz);
        stag.rotation.y = Math.atan2(462 - 395, 512 - 470);
        const d = pDist(sx, sz);
        if (d > 42) { S.stagState = 'fled'; stag.visible = false; say('You lost the white stag in the fog. Follow closer next dawn — but never crowd it.', 5500); }
        else if (d < 5.5) { S.stagState = 'fled'; stag.visible = false; say('Too close. The white stag bounds away without a sound.', 5000); }
        else if (k >= 1) {
          S.stagState = 'done'; stag.visible = false; heal(40);
          minorReward('stag', 300, 150, 'The stag stops at a grove of pale flowers and bows its crowned head. A blessing, a photograph no one will believe, and 300 SOL of antler-shed luck. (+40 health)');
          objective('The White Stag — blessing received', 7000);
        } else setBossObjective('Follow the white stag quietly — stay 6–40 m behind it');
      } else if (S.stagState === 'waiting') {
        stag.position.y = gy(395, 470); stag.rotation.y = Math.atan2(p.x - 395, p.z - 470);
      }
    }
    // Golden fish (April night): cast, wait for the glow, strike once.
    const fishActive = windowOpen('goldenFish') && !minorDoneThisYear('goldenFish') && pDist(-438, 648) < 200;
    goldenFish.visible = fishActive || S.fishState !== 'idle';
    if (goldenFish.visible) {
      const fish = goldenFish.getObjectByName('fish');
      const leap = Math.max(0, Math.sin(t * 0.9)) ** 3;
      if (fish) { fish.position.y = 0.35 + leap * 1.5; fish.rotation.x = -leap * 0.7; }
      if (fishActive && S.fishState === 'idle' && !S.hinted.fish) { S.hinted.fish = true; seenOnce('goldenFish'); say('The pool at the river mouth glows from underneath. The Golden Fish is here — cast with E.', 6500); }
      if (S.fishState === 'waiting') {
        S.fishT -= dt;
        if (S.fishT <= 0) { S.fishState = 'bite'; S.fishT = 1.25; say('The glow surges — STRIKE NOW (E)!', 1800); objective('The Golden Fish bites — strike with E!', 2000); }
      } else if (S.fishState === 'bite') {
        S.fishT -= dt;
        if (S.fishT <= 0) { S.fishState = 'idle'; say('Too slow. The glow sinks. Cast again while the window lasts.', 4500); }
      }
    }
    // Albino buffalo (May dawn): approach slowly, photograph.
    const buffActive = windowOpen('albinoBuffalo') && !minorDoneThisYear('albinoBuffalo') && pDist(RANCH.x, RANCH.z) < 210;
    if (buffActive && !buffalo.visible && !S.buffaloFled) {
      buffalo.visible = true; place(buffalo, RANCH.x - 14, RANCH.z + 10); seenOnce('albinoBuffalo');
      say('The herd parts around one white shape at the far fence: the Albino Buffalo. Walk — do not run — and photograph it up close (E).', 7000);
    }
    if (buffalo.visible) {
      buffalo.rotation.y = Math.atan2(p.x - buffalo.position.x, p.z - buffalo.position.z);
      buffalo.position.y = gy(buffalo.position.x, buffalo.position.z);
      const vel = P().vel, speed = vel ? Math.hypot(vel.x || 0, vel.z || 0) : 0;
      if (!buffActive || S.buffaloFled) { buffalo.visible = false; if (!buffActive) S.buffaloFled = false; }
      else if (speed > 7.5 && pDist(buffalo.position.x, buffalo.position.z) < 30) {
        S.buffaloFled = true; buffalo.visible = false;
        say('You ran at the herd. The albino buffalo is gone into a wall of brown backs.', 5500);
      }
    }
    // Sun Stones glint (June high sun).
    const stonesGlint = windowOpen('sunStones');
    stoneMeshes.forEach(sm => {
      const collected = L.sunStones.includes(sm.i);
      sm.disc.material = glow(collected ? 0x8a6a3e : 0xffc95e, stonesGlint && !collected ? 1.8 + Math.sin(t * 5 + sm.i) * 0.9 : 0.25);
      sm.g.visible = pDist(sm.x, sm.z) < 320;
    });
    // Anonymous package (September evening).
    const pkgActive = windowOpen('package') && !minorDoneThisYear('package');
    anonCrate.visible = pkgActive && S.packageState === 'idle';
    anonDrop.visible = S.packageState === 'carrying';
    if (anonCrate.visible && !S.hinted.pkg) { S.hinted.pkg = true; seenOnce('package'); say('On the courier board: a package with no sender, addressed only to coordinates. It is waiting beside the board (E).', 7000); }
    if (!pkgActive) S.hinted.pkg = false;
    // Abandoned station radio (November night).
    if (windowOpen('station') && pDist(STATION.x, STATION.z) < 160 && !S.hinted.station) {
      S.hinted.station = true; seenOnce('station');
      say('Static from the ruined station… resolving, for a second, into numbers. The radio is on the porch table (E).', 6500);
    }
    if (!windowOpen('station')) S.hinted.station = false;
    if (!fishActive) S.hinted.fish = false;
  }
  function landUfo() {
    if (!S.flying) return;
    S.flying = false; S.ufoMode = 'parked';
    const p = pos();
    L.ufoPos = { x: p.x, z: p.z }; save();
    p.y = gy(p.x + 16, p.z);
    if (ctx.teleport) { try { ctx.teleport(p.x + 16, p.z, ctx.getCamYaw ? ctx.getCamYaw() : 0); } catch (e) { p.x += 16; } }
    else p.x += 16;
    say('The craft settles and cools, ticking like a stove. Energy recharging. Board again with E where it rests.', 5500);
    objective('UFO parked — energy ' + Math.round(L.ufoEnergy) + '% and recharging', 6000);
  }

  // ---- interact candidates (nearest wins) --------------------------------
  function interact() {
    const p = pos(), cands = [];
    const add = (x, z, dist, label, action) => {
      const d = dist2(p.x, p.z, x, z);
      if (d <= dist) cands.push({ label, action, dist: d });
    };
    add(BOARD.x, BOARD.z, 7, S.stationState === 'carrying' ? 'Deliver the century package' : 'Read the Valley Legends board (L)', () => {
      if (S.stationState === 'carrying') {
        S.stationState = 'done';
        minorReward('station', 1200, 200, 'The board keeper goes pale at the postmark, then pays the century-old delivery fee with interest: +1,200 SOL. That night, no static. Route seven is complete.');
        objective('The Abandoned Courier Station — route seven complete (+1,200 SOL)', 8000);
        return;
      }
      for (const def of LEGENDS) if (clueLevel(def.id) < 1) L.clues[def.id] = 1;
      save(); openGuide();
    });
    add(PINEWATCH_SIGN.x, PINEWATCH_SIGN.z, 7, 'Ask Pinewatch rangers about the legends', () => {
      grantClue('bigfoot', Math.min(3, clueLevel('bigfoot') + 1), '“Fog, dawn or dusk, October. Knock twice and listen.”');
      grantClue('ufo', Math.min(3, clueLevel('ufo') + 1), 'The astronomer: “December. The highest summit. Nowhere else — I have checked.”');
      grantClue('stag', Math.min(3, clueLevel('stag') + 1));
      grantClue('sunStones', Math.min(3, clueLevel('sunStones') + 1));
    });
    add(RIVERLIGHT_SIGN.x, RIVERLIGHT_SIGN.z, 7, 'Ask Riverlight fishers about the swamp', () => {
      grantClue('anaconda', Math.min(3, clueLevel('anaconda') + 1), '“Early August rains, the reeds. She never shares the swamp.”');
      grantClue('crocodile', Math.min(3, clueLevel('crocodile') + 1), '“Late August storms, the open channels. The Old King rules alone.”');
      grantClue('goldenFish', Math.min(3, clueLevel('goldenFish') + 1));
      grantClue('albinoBuffalo', Math.min(3, clueLevel('albinoBuffalo') + 1));
      grantClue('package', Math.min(3, clueLevel('package') + 1));
      grantClue('station', Math.min(3, clueLevel('station') + 1));
    });
    if (S.ufoMode === 'fate' || S.ufoMode === 'descend')
      add(SOLSTICE_PEAK.x, SOLSTICE_PEAK.z, 20, 'Face the three visitors — choose a fate', openUfoFate);
    if (S.ufoMode === 'guardian')
      add(beacon.position.x, beacon.position.z, 8, 'Repair the summit beacon', () => {
        if (S.repairCd > 0) { say('The crystal needs a moment to cool.', 2600); return; }
        S.repairCd = 6; S.beaconHp = clamp(S.beaconHp + 45, 0, 300);
        say('You reseat the crystal. Beacon HP ' + Math.round(S.beaconHp) + '/300.', 3200);
      });
    if (L.abilities.ufo && !S.flying)
      add(L.ufoPos.x, L.ufoPos.z, 19, 'Board the stolen UFO (energy ' + Math.round(L.ufoEnergy) + '%)', () => {
        if (L.ufoEnergy < 8) { say('Energy cells nearly empty — let the craft recharge on the ground.', 4500); return; }
        S.flying = true; S.ufoMode = 'flying';
        const st = P(); S.flyY = gy(L.ufoPos.x, L.ufoPos.z) + 6;
        if (st.pos) { st.pos.x = L.ufoPos.x; st.pos.z = L.ufoPos.z; st.pos.y = S.flyY - 2.5; }
        if (typeof st.vy === 'number') st.vy = 0;
        say('The dome seals with a sigh. W/A/S/D fly, Space rises, C sinks, Shift burns energy for speed, E lands.', 7000);
        objective('Flying the stolen UFO — E to land', 7000);
      });
    if (bigfoot.visible && (S.bfMode === 'roam') && !S.bfLeap)
      add(bigfoot.position.x, bigfoot.position.z, 24,
        L.fates.bigfoot === 'cooperate' ? 'Speak with the Giant of the Pines' : 'Face the Giant of the Pines — choose a fate',
        openBigfootFate);
    if (S.bfMode === 'secrecy') {
      trackSites.forEach((site, i) => {
        if (!site.done) add(site.x, site.z, 7, 'Erase the giant track site (' + (trackSites.filter(s => s.done).length) + '/3)', () => {
          site.done = true; site.g.visible = false; gainXp(25);
          say('You rake leaves and mud over footprints longer than your forearm. Site ' + (i + 1) + ' erased.', 4200);
          secrecyProgress();
        });
      });
      if (trackSites.every(s => s.done))
        add(414, 444, 8, 'Move the ranger\'s trail camera', () => {
          say('You turn the trail camera to face a very photogenic empty pine. The giant, watching, makes a sound almost like laughter.', 6000);
          offerRareGift();
        });
    }
    for (const kind of ['anaconda', 'crocodile']) {
      const g = S.giant[kind]; if (!g) continue;
      const name = kind === 'anaconda' ? 'Mother of Reeds' : 'The Old King';
      if (g.mode === 'encounter')
        add(g.x, g.z, 27, 'Face ' + name + ' — choose its fate', () => openGiantFate(kind));
      else if (g.mode === 'tame-feed')
        add(g.x, g.z, 19, 'Feed ' + name + ' (' + g.feed + '/3)' + (g.feedCd > 0 ? ' — let it settle…' : ''), () => {
          if (g.feedCd > 0) { say('It is still swallowing. Wait, calm and still.', 3200); return; }
          g.feed++; g.feedCd = 8; g.mouthOpen = true; g.mouthT = 2;
          if (g.feed >= 3) {
            g.mode = 'tame-trap';
            say('Three feedings. It no longer watches you as food. Now remove the poachers\' ' + (kind === 'anaconda' ? 'snare' : 'hook rig') + ' (E, close and careful).', 7000);
            objective('Tame ' + name + ' — remove the poacher trap (E)', 9000);
          } else {
            say('It takes the offering with terrible gentleness. ' + g.feed + '/3 feedings.', 4500);
            objective('Tame ' + name + ' — feed it ' + g.feed + '/3 (E, with pauses)', 8000);
          }
        });
      else if (g.mode === 'tame-trap')
        add(g.x, g.z, 17, 'Remove the poacher trap from ' + name, () => {
          g.trapRemoved = true; giantMesh[kind].trap.visible = false; gainXp(80);
          g.mode = 'test'; g.lunges = 0; g.attackT = 3;
          say('The trap comes free. ' + name + ' surges up — the test. Survive three lunges. Do NOT shoot.', 7000);
          objective('Survive the test — lunge 0/3 · do not shoot', 9000);
        });
    }
    // Minor legends.
    if (stag.visible && S.stagState === 'waiting')
      add(stag.position.x, stag.position.z, 26, 'Follow the white stag quietly', () => {
        S.stagState = 'following'; S.stagT = 0;
        objective('Follow the white stag quietly — stay 6–40 m behind it', 9000);
        say('It turns and walks into the fog, expecting you to understand.', 4500);
      });
    if (goldenFish.visible && pDist(-438, 648) < 16 && !minorDoneThisYear('goldenFish')) {
      if (S.fishState === 'idle') add(-438, 648, 16, 'Cast for the Golden Fish', () => {
        S.fishState = 'waiting'; S.fishT = 2.2 + Math.random() * 3;
        say('The line settles on glowing water. Wait for the surge…', 4200);
        objective('Wait for the Golden Fish to bite…', 7000);
      });
      else if (S.fishState === 'bite') add(-438, 648, 18, 'STRIKE!', () => {
        S.fishState = 'idle';
        minorReward('goldenFish', 800, 150, 'Gold breaks the surface — the Golden Fish, warm as a coin in sun. You photograph it, kiss its luck, and let it go. A collector pays 800 SOL for the story and the scale it left behind.');
        objective('The Golden Fish — caught and released', 7000);
      });
      else add(-438, 648, 16, 'Wait for the bite…', () => say('Not yet. The glow is circling your line.', 2600));
    }
    if (buffalo.visible && !minorDoneThisYear('albinoBuffalo'))
      add(buffalo.position.x, buffalo.position.z, 13, 'Photograph the Albino Buffalo', () => {
        buffalo.visible = false;
        minorReward('albinoBuffalo', 350, 150, 'Close enough to see pink eyes and dawn on white hide. The photograph sells to three papers: +350 SOL. The herd closes around it like a curtain.');
        objective('The Albino Buffalo — photographed', 7000);
      });
    stoneMeshes.forEach(sm => {
      if (!L.sunStones.includes(sm.i))
        add(sm.x, sm.z, 6, windowOpen('sunStones') ? 'Take the glinting Sun Stone (' + L.sunStones.length + '/7)' : 'Examine the carved Sun Stone', () => {
          if (!windowOpen('sunStones')) {
            grantClue('sunStones', Math.max(2, clueLevel('sunStones')), 'A carved sun disc, cold and dull. It wants a June noon — 10:00 to 14:30 — before it will glint and come free.');
            return;
          }
          L.sunStones.push(sm.i); gainXp(40); save();
          if (L.sunStones.length >= 7) {
            addSol(1000);
            say('Seven Sun Stones align in your hands and hum one clear note. Somewhere, heliostat beams lean toward a sealed cache — and the cache, opened, pays 1,000 SOL.', 9000);
            objective('The Seven Sun Stones — alignment complete (+1,000 SOL)', 8000);
          } else {
            say('The stone comes free, warm as bread. Sun Stones: ' + L.sunStones.length + '/7. The guide (L) remembers the rest.', 5500);
            objective('Sun Stones collected ' + L.sunStones.length + '/7', 7000);
          }
        });
    });
    if (anonCrate.visible)
      add(BOARD.x + 4, BOARD.z - 3, 7, 'Take the anonymous package', () => {
        S.packageState = 'carrying'; anonCrate.visible = false;
        say('No sender. No name. Only coordinates, written in a hand like your own. Deliver it to the marked hollow west of the river road — and do not open it.', 7500);
        objective('Deliver the anonymous package to the marked coordinates', 10000);
      });
    if (S.packageState === 'carrying')
      add(-176, 238, 8, 'Leave the package at the coordinates', () => {
        S.packageState = 'done';
        minorReward('package', 900, 150, 'Fresh footprints circle the hollow. Under a flat stone: 900 SOL, exact change, and a note — “Again next September.” You never saw a soul.');
        objective('The Anonymous Package — delivered (+900 SOL)', 7000);
      });
    if (pDist(STATION.x, STATION.z) < 30) {
      add(STATION.x, STATION.z, 12, windowOpen('station') ? 'Listen to the station radio' : 'Examine the abandoned station', () => {
        if (!windowOpen('station')) {
          grantClue('station', Math.max(2, clueLevel('station')), 'A century-dead courier station. The lamp burns anyway. Come back on a November night, 22:30–01:30, and listen.');
          return;
        }
        if (S.stationState === 'idle') {
          S.stationState = 'heard'; gainXp(60);
          say('Static… then a voice, patient as dust: “Route seven… route seven… one package outstanding…” On the table sits that package, a hundred years undelivered. Take it home to Meridian Vale (E).', 9000);
          objective('Take the century package to the Meridian Vale board', 10000);
        } else say('“Route seven… thank you… route seven…” The static closes like water.', 5000);
      });
      if (S.stationState === 'heard')
        add(STATION.x + 1, STATION.z + 3, 10, 'Take the century package', () => {
          S.stationState = 'carrying';
          say('It is lighter than it should be, and warm. Deliver it to the courier board in Meridian Vale.', 6000);
          objective('Deliver the century package to the Meridian Vale board', 10000);
        });
    }
    if (S.stationState === 'carrying')
      add(BOARD.x, BOARD.z, 8, 'Deliver the century package', () => {
        S.stationState = 'done';
        minorReward('station', 1200, 200, 'The board keeper goes pale at the postmark, then pays the century-old delivery fee with interest: +1,200 SOL. That night, no static. Route seven is complete.');
        objective('The Abandoned Courier Station — route seven complete (+1,200 SOL)', 8000);
      });
    if (!cands.length) return null;
    cands.sort((a, b) => a.dist - b.dist);
    return cands[0];
  }

  // ---- keys & movement override -------------------------------------------
  function key(code) {
    if (code === 'KeyL') { openGuide(); return true; }
    if (code === 'KeyQ') { fireShot(ctx.getCamYaw ? ctx.getCamYaw() : 0); return true; }
    if (code === 'KeyE' && S.flying) { landUfo(); return true; }
    if (code === 'KeyG') {
      if (!L.abilities.stride) { say('Your legs remember no giant stride. That gift belongs to one October fate.', 4200); return true; }
      if (ctx.state && ctx.state.overloaded) { say('Your pack is overloaded — the giant leap will not carry it. Store or drop goods first.', 3600); return true; }
      if (S.leap || S.flying) return true;
      if (S.leapCd > 0) { say('Stride recovering — ' + S.leapCd.toFixed(1) + 's.', 2000); return true; }
      if (S.stamina < 30) { say('Too winded for the giant leap. Breathe.', 2800); return true; }
      const yaw = ctx.getCamYaw ? ctx.getCamYaw() : 0;
      const p = pos();
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      S.stamina -= 30; S.leapCd = 2.6;
      S.leap = { x0: p.x, z0: p.z, x1: p.x + fx * 27, z1: p.z + fz * 27, y0: p.y, t: 0, dur: 0.95 };
      say('Stride of the Giant!', 1800);
      return true;
    }
    if (code === 'Space' && L.abilities.stride && !S.flying) {
      const st = P();
      if (typeof st.vy === 'number' && Math.abs(pDist(pos().x, pos().z)) >= 0 && pos().y <= gy(pos().x, pos().z) + 0.6 && S.stamina >= 12) {
        st.vy = 12.5; S.stamina -= 12;
      }
      return false; // let normal jump handling also run
    }
    return false;
  }
  function moveOverride(dt, input, camYaw) {
    dt = clamp(dt || 0, 0, 0.1);
    const p = pos(), st = P();
    if (S.flying) {
      const yaw = camYaw || 0;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const speed = input && input.boost ? 44 : 25;
      const f = (input && input.forward) || 0, s = (input && input.strafe) || 0;
      p.x = clamp(p.x + (fx * f + rx * s) * speed * dt, -1140, 1140);
      p.z = clamp(p.z + (fz * f + rz * s) * speed * dt, -1140, 1140);
      const up = ((input && input.up) || 0) + ((ctx.keys && ctx.keys.Space) ? 1 : 0) - ((ctx.keys && (ctx.keys.KeyC || ctx.keys.ControlLeft)) ? 1 : 0);
      S.flyY = clamp(S.flyY + up * 15 * dt, gy(p.x, p.z) + 4.2, 340);
      p.y = S.flyY - 2.5;
      if (typeof st.vy === 'number') st.vy = 0;
      ufo.position.set(p.x, S.flyY, p.z);
      ufo.rotation.z = clamp(-s * 0.22, -0.3, 0.3);
      ufo.rotation.x = clamp(f * 0.14, -0.2, 0.2);
      return true;
    }
    if (S.leap) {
      const lp = S.leap; lp.t += dt / lp.dur;
      const k = clamp(lp.t, 0, 1);
      p.x = lerp(lp.x0, lp.x1, k); p.z = lerp(lp.z0, lp.z1, k);
      p.y = lerp(lp.y0, gy(lp.x1, lp.z1), k) + Math.sin(k * Math.PI) * 7.5;
      if (typeof st.vy === 'number') st.vy = 0;
      if (lp.t >= 1) { p.y = gy(p.x, p.z); S.leap = null; }
      return true;
    }
    // Sprint burst: extra displacement layered on normal foot movement.
    // Returns false so the coordinator's own movement still applies.
    if (L.abilities.stride && input && input.boost && input.forward > 0 && S.stamina > 1 &&
        p.y <= gy(p.x, p.z) + 1.2) {
      const yaw = camYaw || 0;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const s = input.strafe || 0;
      const len = Math.hypot(input.forward, s) || 1;
      p.x += (fx * input.forward + rx * s) / len * 7.5 * dt;
      p.z += (fz * input.forward + rz * s) / len * 7.5 * dt;
      S.stamina = Math.max(0, S.stamina - dt * 20);
    }
    return false;
  }

  // ---- staging & debug ------------------------------------------------------
  function setCalendar(month, day, hour, minute, weather) {
    cal.month = month; cal.day = day; cal.hour = hour; cal.minute = minute;
    if (weather) cal.weather = weather;
    cal.label = MONTHS[month] + ' ' + day + ', ' + String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0');
  }
  const lookYaw = (fromX, fromZ, toX, toZ) => Math.atan2(-(toX - fromX), -(toZ - fromZ));
  function stage(name) {
    const year = cal.year || 2027;
    S.statuePreview = false;
    if (name === 'ufo') {
      const w = seededWindow('ufo', year, 12);
      setCalendar(12, w.start, 23, 50, 'Clear');
      S.staged.ufo = true;
      if (ctx.setPhase) ctx.setPhase(3);
      if (!L.fates.ufo && S.ufoMode === 'hidden') spawnUfoEncounter();
      S.descendT = Math.max(S.descendT, 4.6); // figures nearly landed for the frame
      const px = SOLSTICE_PEAK.x - 13, pz = SOLSTICE_PEAK.z + 4;
      return { pos: { x: px, z: pz }, heading: lookYaw(px, pz, SOLSTICE_PEAK.x, SOLSTICE_PEAK.z),
        camYaw: lookYaw(px, pz, SOLSTICE_PEAK.x, SOLSTICE_PEAK.z) - 0.32, camPitch: 0.02, camDist: 30,
        camLook: 5.6, camSide: 0.8, phase: 3,
        objective: 'December — the Visitors of Solstice Peak',
        quest: { title: 'VALLEY MYSTERY', lines: [
          '★ Approach Visitors (E) — choose',
          '◆ Cooperate · fight · guard',
          '📖 F1 · Valley Mysteries & Choices',
        ] },
        target: { x: SOLSTICE_PEAK.x, z: SOLSTICE_PEAK.z } };
    }
    if (name === 'bigfoot') {
      const w = seededWindow('bigfoot', year, 10);
      setCalendar(10, w.start, 5, 40, 'Fog');
      S.staged.bigfoot = true;
      if (ctx.setPhase) ctx.setPhase(0);
      if (S.bfMode === 'hidden' && L.fates.bigfoot !== 'kill') spawnBigfoot();
      S.bfLeap = null; S.bfPause = 6;
      place(bigfoot, FOREST.x - 34, FOREST.z - 22);
      bigfoot.scale.setScalar(1.18);
      const px = FOREST.x - 42, pz = FOREST.z - 29;
      return { pos: { x: px, z: pz }, heading: Math.atan2(15, 13),
        camYaw: lookYaw(px, pz, FOREST.x - 34, FOREST.z - 22) - 0.3, camPitch: 0.08, camDist: 12.5, phase: 0,
        objective: 'October fog, 05:40 — the Giant of the Pines. Approach when it pauses (E) and choose its fate.' };
    }
    if (name === 'anaconda' || name === 'crocodile') {
      const w = seededWindow(name, year, 8);
      setCalendar(8, w.start, 23, 10, name === 'anaconda' ? 'Rain' : 'Storm');
      S.staged[name] = true;
      const other = name === 'anaconda' ? 'crocodile' : 'anaconda';
      delete S.staged[other];
      if (S.giant[other]) { S.giant[other] = null; giantMesh[other].g.visible = false; }
      if (ctx.setPhase) ctx.setPhase(3);
      if (!S.giant[name] && !L.fates[name]) spawnGiant(name);
      const g = S.giant[name];
      if (g) { g.x = SWAMP.x - 6; g.z = SWAMP.z - 6; g.heading = 2.6; g.mouthOpen = true; g.mouthT = 4; }
      if (giantMesh[name]) giantMesh[name].g.scale.setScalar(1.6);
      const px = SWAMP.x - 3, pz = SWAMP.z - 15;
      return { pos: { x: px, z: pz }, heading: Math.atan2(SWAMP.x - px, SWAMP.z - pz),
        camYaw: lookYaw(px, pz, SWAMP.x - 6, SWAMP.z - 6) - 0.22, camPitch: 0.3, camDist: 11, phase: 2,
        objective: (name === 'anaconda' ? 'Early August rain, 23:10 — Mother of Reeds, the giant anaconda. Approach and choose its fate (E).'
                                       : 'Late August storm, 23:10 — the Old King, the giant crocodile. Approach and choose its fate (E).') };
    }
    if (name === 'statue') {
      setCalendar(12, 21, 8, 30, 'Clear');
      if (ctx.setPhase) ctx.setPhase(1);
      if (!L.statue) S.statuePreview = true; // preview only; writes no fate, no save
      statue.visible = true;
      const px = VALE.x, pz = VALE.z - 16;
      return { pos: { x: px, z: pz }, heading: lookYaw(px, pz, VALE.x, VALE.z + 9),
        camYaw: lookYaw(px, pz, VALE.x, VALE.z + 9), camPitch: 0.14, camDist: 25,
        objective: L.statue ? 'The Guardian statue — earned by refusing both offers on Solstice Peak.'
                            : 'Guardian statue (Guardian fate only) — staging preview; in normal play this plaza stays empty until that fate is sealed.' };
    }
    return null;
  }
  const debug = {
    peak: SOLSTICE_PEAK,
    fates: () => ({ ...L.fates, statue: L.statue, guardian: L.guardian, abilities: { ...L.abilities },
      clues: { ...L.clues }, rareAnimals: L.rareAnimals.slice(), ufoMode: S.ufoMode, bfMode: S.bfMode,
      giants: { anaconda: S.giant.anaconda && S.giant.anaconda.mode, crocodile: S.giant.crocodile && S.giant.crocodile.mode } }),
    windowOpen,
    positions: () => ({ ufo: ufo.visible ? { x: ufo.position.x, y: ufo.position.y, z: ufo.position.z } : null,
      aliens: aliens.filter(a => a.alive && a.g.visible).map(a => ({ x: a.g.position.x, z: a.g.position.z, hp: a.hp })),
      probes: probes.filter(p => p.alive).map(p => ({ x: p.g.position.x, y: p.g.position.y, z: p.g.position.z, hp: p.hp })),
      bigfoot: bigfoot.visible ? { x: bigfoot.position.x, z: bigfoot.position.z, hp: S.bfHp, mode: S.bfMode } : null,
      giants: Object.fromEntries(['anaconda','crocodile'].map(k => [k, S.giant[k] ? { x: S.giant[k].x, z: S.giant[k].z, hp: S.giant[k].hp, mode: S.giant[k].mode } : null])) }),
    seededWindow: id => seededWindow(id, cal.year || 2027, LEGEND_BY_ID[id].month),
    forceLegend(name) {
      if (['ufo', 'bigfoot', 'anaconda', 'crocodile', 'statue'].includes(name)) return stage(name);
      const def = LEGEND_BY_ID[name];
      if (!def) return null;
      S.staged[name] = true;
      const times = { stag: [5, 40, 'Fog', 0], goldenFish: [23, 50, 'Clear', 3], albinoBuffalo: [6, 0, 'Clear', 0],
        sunStones: [12, 0, 'Clear', 1], package: [20, 0, 'Rain', 2], station: [23, 55, 'Clear', 3] };
      const [h, m, w, phase] = times[name] || [12, 0, 'Clear', 1];
      setCalendar(def.month, seededWindow(name, cal.year || 2027, def.month).start, h, m, w);
      if (ctx.setPhase) ctx.setPhase(phase);
      const spots = { stag: [380, 452, 395, 470], goldenFish: [-438, 632, -438, 648], albinoBuffalo: [RANCH.x, RANCH.z - 8, RANCH.x - 14, RANCH.z + 10],
        sunStones: [SUN_STONES[0][0] - 9, SUN_STONES[0][1] - 9, SUN_STONES[0][0], SUN_STONES[0][1]],
        package: [BOARD.x - 6, BOARD.z - 8, BOARD.x + 4, BOARD.z - 3], station: [STATION.x + 8, STATION.z + 10, STATION.x, STATION.z] };
      const [px, pz, tx, tz] = spots[name] || [VALE.x, VALE.z, VALE.x, VALE.z + 9];
      return { pos: { x: px, z: pz }, heading: Math.atan2(tx - px, tz - pz), camYaw: lookYaw(px, pz, tx, tz),
        camPitch: 0.12, camDist: 24, objective: def.name + ' — forced window for testing/screenshots. Normal play obeys the calendar.' };
    },
    clearStaged() { S.staged = {}; S.statuePreview = false; },
  };
  return { group, step, interact, key, moveOverride, debug, stage };
}
