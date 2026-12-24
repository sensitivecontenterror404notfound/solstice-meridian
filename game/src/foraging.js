// SOLSTICE MERIDIAN — foraging & hunger: 90 wild fruit plants across the
// meadow/steppe, forest, riverbank, alpine slopes and swamp edge. Fruit
// visibly ripens green -> ripe colour over in-game days at species/season
// rates (Long Night is dormant for most; cloudberries peak in late High
// Sun; swamp figs peak in rainy August). Eat on the spot, collect into
// store.goods.fruit, sell to the village that pays best for that species,
// cook jam / pie / dried rations, and take rotating daily fruit requests.
//
// Hunger (store.foraging.hunger, 0..100, starts 80) is owned here and
// published as state.hunger. It drains with time and exertion; fed (>55)
// grants +4 stamina/s, hungry (<25) warns and gently drains stamina only
// while exerting. Hunger never touches HP — this is a friendly game.
// Restaurants currently restore HP/stamina only and do not set hunger;
// if any other system writes state.hunger, step() adopts that value, so
// a future restaurant meal that sets state.hunger will feed you here too.
//
// NOTE for coordinator: store.goods.fruit is a new goods key. Other
// systems tolerate extra keys, but backpack weight/load lists that name
// goods explicitly may ignore fruit until 'fruit' is added there.
// Hotkey: Digit8 opens the foraging journal / sell / cook panel anywhere
// (F = cook stew, V = catch journal, B = bow, H = partners are taken).
// Selling itself requires standing within 90 m of a village centre —
// that village is the buyer; the panel previews the nearest village's
// price and distance from anywhere. Golden fruit sells only at
// Meridian Vale. Original code. English UI. Local build only.
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './worldHeightfield.js';

const VILLAGES = [
  { id: 'meridian', name: 'Meridian Vale', x: 150, z: 60 },
  { id: 'amberfield', name: 'Amberfield', x: -260, z: -180 },
  { id: 'buffalo', name: 'Buffalo Bend', x: 420, z: -260 },
  { id: 'riverlight', name: 'Riverlight Dock', x: -230, z: 500 },
  { id: 'pinewatch', name: 'Pinewatch', x: 620, z: 620 },
];
const villageById = (id) => VILLAGES.find((v) => v.id === id) || VILLAGES[0];

// monthRate: ripe fraction gained per in-game day, Jan..Dec.
// Seasons: Planting Mar-May, High Sun Jun-Aug, Harvest Sep-Nov,
// Long Night Dec-Feb. bestPrice = SOL/fruit at the best-buyer village;
// home village pays 1, every other village pays the 2 SOL base
// (before the quality multiplier: sour x0.6, ripe x1, perfect x1.8).
const SPECIES = {
  berry: {
    label: 'Berry Bush', fruit: 'wild berries', biome: 'Meadow & Forest',
    form: 'bush', count: 24, ripeColor: 0xb03060, fruitR: 0.085,
    canopy: 0x3e7a34, yieldMin: 3, yieldMax: 5, hunger: 14, stamina: 10,
    home: 'meridian', best: 'pinewatch', bestPrice: 4,
    seasonText: 'Planting to Harvest; dormant in the Long Night',
    monthRate: [0.01, 0.01, 0.16, 0.2, 0.24, 0.3, 0.32, 0.3, 0.28, 0.24, 0.16, 0.02],
  },
  apple: {
    label: 'Wild Apple Tree', fruit: 'wild apples', biome: 'Meadow',
    form: 'tree', count: 16, ripeColor: 0xd63a2a, fruitR: 0.13,
    canopy: 0x4a8a38, yieldMin: 2, yieldMax: 4, hunger: 22, stamina: 14,
    home: 'meridian', best: 'buffalo', bestPrice: 3,
    seasonText: 'High Sun into Harvest; best Sep-Oct',
    monthRate: [0.005, 0.005, 0.03, 0.05, 0.08, 0.16, 0.22, 0.26, 0.32, 0.3, 0.18, 0.01],
  },
  plum: {
    label: 'Wild Plum Tree', fruit: 'wild plums', biome: 'Forest edge',
    form: 'tree', count: 14, ripeColor: 0x6a3a9a, fruitR: 0.11,
    canopy: 0x35703e, yieldMin: 3, yieldMax: 5, hunger: 20, stamina: 12,
    home: 'pinewatch', best: 'amberfield', bestPrice: 4,
    seasonText: 'Late High Sun to mid-Harvest (Jul-Oct)',
    monthRate: [0.005, 0.005, 0.02, 0.03, 0.05, 0.1, 0.26, 0.3, 0.28, 0.2, 0.06, 0.005],
  },
  melon: {
    label: 'River Melon Vine', fruit: 'river melons', biome: 'Riverbank',
    form: 'vine', count: 14, ripeColor: 0xe8a83c, fruitR: 0.24,
    canopy: 0x5a9a3a, yieldMin: 2, yieldMax: 3, hunger: 28, stamina: 18,
    home: 'riverlight', best: 'buffalo', bestPrice: 4,
    seasonText: 'High Sun only; gone by mid-Harvest',
    monthRate: [0, 0, 0.01, 0.02, 0.06, 0.2, 0.34, 0.34, 0.16, 0.03, 0, 0],
  },
  cloudberry: {
    label: 'Mountain Cloudberry', fruit: 'cloudberries', biome: 'Alpine',
    form: 'bush', count: 12, ripeColor: 0xf08a24, fruitR: 0.08,
    canopy: 0x4a7a4e, yieldMin: 2, yieldMax: 4, hunger: 16, stamina: 20,
    home: 'pinewatch', best: 'meridian', bestPrice: 4,
    seasonText: 'Late High Sun only (Jul-Aug, a little Sep)',
    monthRate: [0, 0, 0, 0.01, 0.02, 0.05, 0.3, 0.34, 0.1, 0.01, 0, 0],
  },
  fig: {
    label: 'Swamp Fig Tree', fruit: 'swamp figs', biome: 'Swamp edge',
    form: 'tree', count: 10, ripeColor: 0x7a2a5a, fruitR: 0.11,
    canopy: 0x2e6a44, yieldMin: 3, yieldMax: 5, hunger: 24, stamina: 12,
    home: 'riverlight', best: 'amberfield', bestPrice: 3,
    seasonText: 'Jun-Oct; finest in rainy August',
    monthRate: [0.01, 0.01, 0.02, 0.04, 0.08, 0.14, 0.22, 0.38, 0.24, 0.12, 0.03, 0.01],
  },
};
const SPECIES_IDS = Object.keys(SPECIES);
const QUALITIES = ['sour', 'ripe', 'perfect'];
const QUALITY_MULT = { sour: 0.6, ripe: 1, perfect: 1.8 };
const QUALITY_EAT = { sour: 0.6, ripe: 1, perfect: 1.6 };
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const FRUITS_PER_PLANT = 8;
const SELL_RADIUS = 90;
const GOLDEN_PRICE = 250;
const JAM_PRICE = 18;
const DRIED_PRICE = 14;

// Approximate road lines between villages; plants keep 7 m clear.
const ROADS = [
  [150, 60, -260, -180], [150, 60, 420, -260], [150, 60, -230, 500],
  [150, 60, 620, 620], [-260, -180, -230, 500], [420, -260, 620, 620],
];
const RIVER = [[300, 370], [140, 430], [-230, 500]];

const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const clampInt = (v, max = 99999) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
};
const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function distToSegment(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1;
  const t = clamp(((px - x1) * dx + (pz - z1) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(px - (x1 + dx * t), pz - (z1 + dz * t));
}

export function createForaging(ctx) {
  const store = ctx.store || (ctx.store = {});
  const state = ctx.state || {};
  const calendar = ctx.calendar || {};
  const say = typeof ctx.say === 'function' ? ctx.say : () => {};
  if (!isPlainObject(store.goods)) store.goods = {};
  store.goods.fruit = clampInt(store.goods.fruit);
  store.goods.treats = clampInt(store.goods.treats);

  const monthNow = () => clamp(Math.round(Number(calendar.month) || 6), 1, 12);
  const dayFloatNow = () => {
    const y = Number(calendar.year) || 2027;
    const m = monthNow();
    let doy = clamp(Math.round(Number(calendar.day) || 12), 1, 31);
    for (let i = 0; i < m - 1; i++) doy += DAYS_IN_MONTH[i];
    const hour = clamp(Number(calendar.hour) || 0, 0, 23);
    const minute = clamp(Number(calendar.minute) || 0, 0, 59);
    return y * 365 + doy + (hour + minute / 60) / 24;
  };
  const dateKey = () =>
    `${Number(calendar.year) || 2027}-${monthNow()}-${Math.round(Number(calendar.day) || 12)}`;

  // ---- sanitise persisted foraging state ----
  const raw = isPlainObject(store.foraging) ? store.foraging : {};
  const rawQuality = isPlainObject(raw.qualityMix) ? raw.qualityMix : {};
  const rawSpecies = isPlainObject(raw.speciesMix) ? raw.speciesMix : {};
  const section = {
    hunger: Number.isFinite(Number(raw.hunger)) && raw.hunger !== undefined
      ? clamp(Number(raw.hunger), 0, 100) : 80,
    qualityMix: Object.fromEntries(QUALITIES.map((q) => [q, clampInt(rawQuality[q])])),
    speciesMix: Object.fromEntries(SPECIES_IDS.map((id) => [id, clampInt(rawSpecies[id])])),
    goldenFruit: clampInt(raw.goldenFruit, 999),
    jam: clampInt(raw.jam, 999),
    dried: clampInt(raw.dried, 999),
    harvested: clampInt(raw.harvested),
    eaten: clampInt(raw.eaten),
    questsDone: clampInt(raw.questsDone),
    quest: null,
    ripe: Array.isArray(raw.ripe)
      ? raw.ripe.slice(0, 200).map((v) => clamp(Number(v) || 0, 0, 1)) : [],
    lastSeenDay: Number.isFinite(Number(raw.lastSeenDay)) ? Number(raw.lastSeenDay) : 0,
  };
  if (isPlainObject(raw.quest) && villageById(raw.quest.village).id === raw.quest.village) {
    section.quest = {
      id: String(raw.quest.id || ''),
      village: raw.quest.village,
      species: SPECIES[raw.quest.species] ? raw.quest.species : 'berry',
      need: clamp(clampInt(raw.quest.need, 99), 1, 99),
      reward: clamp(clampInt(raw.quest.reward, 999), 1, 999),
      acceptedOn: String(raw.quest.acceptedOn || ''),
    };
  }
  store.foraging = section;
  state.hunger = section.hunger;
  let lastPublishedHunger = section.hunger;

  function persist(saveNow) {
    section.ripe = plants.map((p) => Math.round(p.ripe * 1000) / 1000);
    section.lastSeenDay = Math.round(dayFloatNow() * 1000) / 1000;
    if (saveNow && !ctx.shot && typeof ctx.save === 'function') {
      try { ctx.save(); } catch (e) { /* save is best-effort */ }
    }
  }
  function addSol(n) {
    if (typeof ctx.addSol === 'function') ctx.addSol(n);
    else state.sol = Math.max(0, (state.sol || 0) + Math.round(n));
  }

  // ---- deterministic placement (~90 plants) ----
  const rng = mulberry32(20261224);
  const plants = [];
  function spotOk(x, z) {
    for (const v of VILLAGES) if (Math.hypot(x - v.x, z - v.z) < 45) return false;
    for (const r of ROADS) if (distToSegment(x, z, r[0], r[1], r[2], r[3]) < 7) return false;
    for (const p of plants) if (Math.hypot(x - p.x, z - p.z) < 14) return false;
    return true;
  }
  function addPlant(species, x, z) {
    const def = SPECIES[species];
    const rate = def.monthRate[monthNow() - 1];
    const ripe = rate >= 0.2 ? 0.5 + rng() * 0.48
      : rate >= 0.1 ? 0.22 + rng() * 0.4 : 0.05 + rng() * 0.3;
    const plant = {
      index: plants.length, species, biome: def.biome, x, z,
      y: heightAt(x, z), ripe, quality: 'ripe',
      scale: 0.85 + rng() * 0.4, rot: rng() * Math.PI * 2, seed: rng(),
    };
    plants.push(plant);
    return plant;
  }
  function placeInRect(species, n, x1, x2, z1, z2) {
    let placed = 0, guard = 0;
    while (placed < n && guard++ < n * 60) {
      const x = x1 + rng() * (x2 - x1), z = z1 + rng() * (z2 - z1);
      if (!spotOk(x, z)) continue;
      addPlant(species, x, z); placed++;
    }
    return placed;
  }
  function placeRiverbank(n) {
    let placed = 0, guard = 0;
    while (placed < n && guard++ < n * 80) {
      const seg = rng() < 0.45 ? 0 : 1;
      const [ax, az] = RIVER[seg], [bx, bz] = RIVER[seg + 1];
      const t = rng();
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
      const off = (8 + rng() * 20) * (rng() < 0.5 ? 1 : -1);
      const x = ax + dx * t + (-dz / len) * off;
      const z = az + dz * t + (dx / len) * off;
      if (!spotOk(x, z) || heightAt(x, z) < 4.6) continue; // keep off the lake surface
      addPlant('melon', x, z); placed++;
    }
    return placed;
  }
  function placeAround(species, n, cx, cz, rMin, rMax) {
    let placed = 0, guard = 0;
    while (placed < n && guard++ < n * 80) {
      const a = rng() * Math.PI * 2, r = rMin + rng() * (rMax - rMin);
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (!spotOk(x, z)) continue;
      addPlant(species, x, z); placed++;
    }
    return placed;
  }

  // Wildlife-neighbour plants first (encounters happen naturally there;
  // this module never moves wildlife actors) + the staged meadow apple.
  addPlant('apple', 62, 112);            // stage('forage') tree, meadow
  addPlant('apple', -72, -32);           // near deer steppe (-80,-40)
  addPlant('berry', -92, -52);           // deer steppe
  addPlant('berry', 38, 184);            // near rabbits (30,175)
  addPlant('berry', 368, 192);           // near boar forest (360,180)
  addPlant('plum', 348, 166);            // boar forest
  addPlant('plum', 512, 408);            // near bear ground (520,420)
  addPlant('berry', 532, 434);           // bear ground
  // Fill to species counts (forced plants above count toward them).
  const have = (id) => plants.filter((p) => p.species === id).length;
  placeInRect('berry', 8, -160, 180, -60, 220);
  placeInRect('berry', SPECIES.berry.count - have('berry'), 340, 460, 160, 450);
  placeInRect('apple', SPECIES.apple.count - have('apple'), -140, 220, -80, 240);
  placeInRect('plum', SPECIES.plum.count - have('plum'), 300, 500, 120, 470);
  placeRiverbank(SPECIES.melon.count);
  placeInRect('cloudberry', SPECIES.cloudberry.count, 650, 800, 650, 800);
  placeAround('fig', SPECIES.fig.count, -470, 690, 25, 130);

  // Restore persisted ripeness + offline regrowth by calendar date math.
  if (section.ripe.length === plants.length) {
    const offlineDays = clamp(dayFloatNow() - section.lastSeenDay, 0, 60);
    plants.forEach((p, i) => {
      p.ripe = clamp(section.ripe[i] +
        SPECIES[p.species].monthRate[monthNow() - 1] * offlineDays, 0, 1);
    });
  }
  for (const p of plants) p.quality = p.ripe > 0.92 ? 'perfect' : p.ripe > 0.62 ? 'ripe' : 'sour';

  // ---- visuals: instanced trunks / canopies / bushes / vines / fruit ----
  const group = new THREE.Group();
  const std = (color, rough = 0.95) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough });
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const greenFruit = new THREE.Color(0x7ab648);

  function buildInstanced(list, geometry, material, place, castShadow) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((p, i) => { place(p, i, mesh); });
    mesh.castShadow = castShadow;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    return mesh;
  }
  const trees = plants.filter((p) => SPECIES[p.species].form === 'tree');
  const bushes = plants.filter((p) => SPECIES[p.species].form === 'bush');
  const vines = plants.filter((p) => SPECIES[p.species].form === 'vine');

  buildInstanced(trees, new THREE.CylinderGeometry(0.16, 0.3, 2.6, 7),
    std(0x6a4a2c), (p, i, mesh) => {
      dummy.position.set(p.x, p.y + 1.3 * p.scale, p.z);
      dummy.rotation.set(0, p.rot, (p.seed - 0.5) * 0.08);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    }, true);
  buildInstanced(trees, new THREE.IcosahedronGeometry(1.9, 1),
    std(0xffffff), (p, i, mesh) => {
      dummy.position.set(p.x, p.y + 3.6 * p.scale, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(p.scale, p.scale * 0.82, p.scale);
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tmpColor.setHex(SPECIES[p.species].canopy)
        .offsetHSL(0, 0, (p.seed - 0.5) * 0.06));
    }, true);
  buildInstanced(bushes, new THREE.IcosahedronGeometry(0.95, 1),
    std(0xffffff), (p, i, mesh) => {
      const low = p.species === 'cloudberry' ? 0.55 : 0.8;
      dummy.position.set(p.x, p.y + 0.62 * p.scale * low + 0.18, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(p.scale, p.scale * low, p.scale);
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tmpColor.setHex(SPECIES[p.species].canopy)
        .offsetHSL(0, 0, (p.seed - 0.5) * 0.06));
    }, true);
  buildInstanced(vines, new THREE.IcosahedronGeometry(1.25, 1),
    std(0xffffff), (p, i, mesh) => {
      dummy.position.set(p.x, p.y + 0.22, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(p.scale * 1.25, 0.3, p.scale);
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tmpColor.setHex(SPECIES.melon.canopy)
        .offsetHSL(0, 0, (p.seed - 0.5) * 0.06));
    }, false);

  // One InstancedMesh for every visible fruit (90 x 8 = 720 instances).
  // Colour/scale lerp green-small -> ripe colour-full with p.ripe.
  const fruitOffsets = plants.map((p) => {
    const r = mulberry32(9000 + p.index * 131);
    const form = SPECIES[p.species].form;
    return Array.from({ length: FRUITS_PER_PLANT }, () => {
      const a = r() * Math.PI * 2;
      if (form === 'tree') {
        const rad = (1.25 + r() * 0.65) * p.scale;
        return [Math.cos(a) * rad, (2.9 + r() * 1.25) * p.scale, Math.sin(a) * rad];
      }
      if (form === 'vine') {
        const rad = 0.45 + r() * 0.85;
        return [Math.cos(a) * rad * p.scale, 0.3, Math.sin(a) * rad * p.scale];
      }
      const rad = (0.62 + r() * 0.4) * p.scale;
      const lift = p.species === 'cloudberry' ? 0.45 : 0.75;
      return [Math.cos(a) * rad, (lift + r() * 0.45) * p.scale, Math.sin(a) * rad];
    });
  });
  const fruitMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6), std(0xffffff, 0.55),
    plants.length * FRUITS_PER_PLANT);
  fruitMesh.castShadow = false;
  fruitMesh.frustumCulled = false;
  group.add(fruitMesh);

  const playerPos = () => state.pos || { x: 0, z: 0 };
  function updateFruitVisuals(forceAll) {
    const pos = playerPos();
    plants.forEach((p, pi) => {
      const near = forceAll || Math.hypot(pos.x - p.x, pos.z - p.z) <= 220;
      const def = SPECIES[p.species];
      tmpColor.copy(greenFruit).lerp(new THREE.Color(def.ripeColor), clamp(p.ripe, 0, 1));
      const s = near ? def.fruitR * (0.35 + 0.75 * p.ripe) : 0;
      fruitOffsets[pi].forEach((off, fi) => {
        const idx = pi * FRUITS_PER_PLANT + fi;
        dummy.position.set(p.x + off[0], p.y + off[1], p.z + off[2]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(Math.max(s, 0.0001));
        dummy.updateMatrix();
        fruitMesh.setMatrixAt(idx, dummy.matrix);
        fruitMesh.setColorAt(idx, tmpColor);
      });
    });
    fruitMesh.instanceMatrix.needsUpdate = true;
    if (fruitMesh.instanceColor) fruitMesh.instanceColor.needsUpdate = true;
  }
  updateFruitVisuals(false);

  // Eagle glint: golden sparkle above the nearest ripe tree (eagle tamed).
  function glintSprite() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255,240,180,1)');
    grad.addColorStop(0.35, 'rgba(255,196,64,0.75)');
    grad.addColorStop(1, 'rgba(255,196,64,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(255,230,160,0.9)'; g.lineWidth = 4;
    g.beginPath();
    g.moveTo(64, 4); g.lineTo(64, 124); g.moveTo(4, 64); g.lineTo(124, 64);
    g.stroke();
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial(
      { map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(2.4, 2.4, 1);
    sp.visible = false;
    return sp;
  }
  const glint = glintSprite();
  group.add(glint);

  // Staging basket + fallen fruit (hidden until stage('forage')).
  const basket = new THREE.Group();
  {
    const weave = std(0xa67c44, 1);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.45, 10, 1, true), weave);
    body.position.y = 0.23; body.castShadow = true; basket.add(body);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 10), weave);
    base.position.y = 0.03; basket.add(base);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.035, 6, 14, Math.PI), weave);
    handle.position.y = 0.45; basket.add(handle);
    const appleMat = std(SPECIES.apple.ripeColor, 0.5);
    const r = mulberry32(4242);
    for (let i = 0; i < 7; i++) {
      const a = r() * Math.PI * 2, rad = r() * 0.24;
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 9, 7), appleMat);
      m.position.set(Math.cos(a) * rad, 0.42 + r() * 0.08, Math.sin(a) * rad);
      basket.add(m);
    }
    for (let i = 0; i < 5; i++) { // fallen fruit around the basket
      const a = r() * Math.PI * 2, rad = 0.6 + r() * 0.9;
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 9, 7), appleMat);
      m.position.set(Math.cos(a) * rad, 0.13, Math.sin(a) * rad);
      basket.add(m);
    }
  }
  basket.visible = false;
  group.add(basket);

  // ---- hunger / eating ----
  const hungerLabel = () => section.hunger > 55 ? 'Fed'
    : section.hunger >= 25 ? 'Peckish' : section.hunger > 0 ? 'Hungry' : 'Starving (but safe — hunger never harms you)';
  function setHunger(v) {
    section.hunger = clamp(v, 0, 100);
    state.hunger = section.hunger;
    lastPublishedHunger = section.hunger;
  }
  function feed(hungerGain, staminaGain, healGain) {
    setHunger(section.hunger + hungerGain);
    if (staminaGain) state.stamina = clamp((state.stamina ?? 100) + staminaGain, 0, 100);
    if (healGain) {
      if (typeof ctx.heal === 'function') ctx.heal(healGain);
      else state.hp = clamp((state.hp ?? 100) + healGain, 0, 100);
    }
  }
  function rollQuality(ripe) {
    if (ripe > 0.92 && Math.random() < ((ripe - 0.92) / 0.08) * 0.65) return 'perfect';
    if (ripe < 0.62) return Math.random() < 0.75 ? 'sour' : 'ripe';
    if (ripe < 0.75) return Math.random() < 0.3 ? 'sour' : 'ripe';
    return 'ripe';
  }
  function partnerBondBump() {
    // Partners share fallen fruit: occasional +1 bond to each tamed partner.
    if (!isPlainObject(store.partners) || Math.random() >= 0.35) return '';
    const names = [];
    for (const kind of ['horse', 'dog', 'eagle']) {
      const rec = store.partners[kind];
      if (isPlainObject(rec) && rec.tamed) {
        rec.bond = clamp(Math.round(Number(rec.bond) || 0) + 1, 0, 100);
        names.push(rec.name || kind);
      }
    }
    return names.length ? ` ${names.join(', ')} snuffle up the fallen fruit — bond +1.` : '';
  }
  function goldenRoll(perfectCount) {
    for (let i = 0; i < perfectCount; i++) {
      if (Math.random() < 0.004) { // 0.4% per perfect fruit
        section.goldenFruit += 1;
        say('✦ A GOLDEN FRUIT! One in hundreds — collectors at Meridian Vale pay 250 SOL, ' +
          'and the old guides tie it to the valley legends. See your foraging journal (8).', 9000);
        return true;
      }
    }
    return false;
  }
  function harvestReset(plant) {
    plant.ripe = plant.species === 'melon' ? 0.05 : 0.08 + Math.random() * 0.1;
    plant.quality = 'sour';
    section.harvested += 1;
    updateFruitVisuals(false);
    persist(false);
  }

  // ---- fruit inventory helpers (mixes track what goods.fruit holds) ----
  function deductFruit(n) {
    let left = Math.min(n, clampInt(store.goods.fruit));
    store.goods.fruit = clampInt(store.goods.fruit) - left;
    const takeFrom = (mix, keys) => {
      let rem = left;
      while (rem > 0) {
        const key = keys.reduce((a, b) => ((mix[b] || 0) > (mix[a] || 0) ? b : a), keys[0]);
        if (!mix[key]) break;
        const take = Math.min(rem, mix[key]);
        mix[key] -= take; rem -= take;
      }
    };
    takeFrom(section.qualityMix, QUALITIES);
    takeFrom(section.speciesMix, SPECIES_IDS);
    return left;
  }
  function nearestVillage() {
    const pos = playerPos();
    let best = VILLAGES[0], bestDist = Infinity;
    for (const v of VILLAGES) {
      const d = Math.hypot(pos.x - v.x, pos.z - v.z);
      if (d < bestDist) { bestDist = d; best = v; }
    }
    return { village: best, dist: bestDist };
  }
  function pricePerFruit(villageId) {
    const fruit = clampInt(store.goods.fruit);
    if (!fruit) return 0;
    const speciesTotal = SPECIES_IDS.reduce((s, id) => s + section.speciesMix[id], 0);
    let speciesPrice = 2; // fallback for fruit with no recorded species
    if (speciesTotal > 0) {
      speciesPrice = SPECIES_IDS.reduce((s, id) => {
        const def = SPECIES[id];
        const p = villageId === def.best ? def.bestPrice
          : villageId === def.home ? 1 : 2;
        return s + p * section.speciesMix[id];
      }, 0) / speciesTotal;
    }
    const qualityTotal = QUALITIES.reduce((s, q) => s + section.qualityMix[q], 0);
    const qualityMult = qualityTotal > 0
      ? QUALITIES.reduce((s, q) => s + QUALITY_MULT[q] * section.qualityMix[q], 0) / qualityTotal
      : 1;
    return speciesPrice * qualityMult;
  }

  // ---- daily fruit requests (2 rotating offers, deterministic by date) ----
  function dailyOffers() {
    const r = mulberry32((Number(calendar.year) || 2027) * 372 +
      monthNow() * 31 + (Math.round(Number(calendar.day)) || 12));
    const offers = [];
    const usedVillages = new Set();
    for (let i = 0; i < 2; i++) {
      let village = VILLAGES[Math.floor(r() * VILLAGES.length)];
      let guard = 0;
      while (usedVillages.has(village.id) && guard++ < 9) {
        village = VILLAGES[Math.floor(r() * VILLAGES.length)];
      }
      usedVillages.add(village.id);
      const species = SPECIES_IDS[Math.floor(r() * SPECIES_IDS.length)];
      const need = 4 + Math.floor(r() * 6); // 4..9 fruit
      offers.push({
        id: `${dateKey()}-${i}`, village: village.id, species, need,
        reward: clamp(Math.round(need * (2.4 + r() * 1.2)), 12, 30),
      });
    }
    return offers;
  }

  // ---- panels ----
  let panelBody = null;
  let panelMode = 'journal'; // 'plant' | 'journal'
  let currentPlant = null;
  let message = '';

  const hungerBarHtml = () =>
    `<div class="card">🍎 Hunger <b>${Math.round(section.hunger)}/100</b> — ${esc(hungerLabel())}` +
    `<div style="height:10px;border-radius:5px;background:rgba(0,0,0,.35);margin-top:5px">` +
    `<div style="height:10px;border-radius:5px;width:${Math.round(section.hunger)}%;` +
    `background:${section.hunger > 55 ? '#7ac74f' : section.hunger >= 25 ? '#e8a83c' : '#d63a2a'}"></div></div>` +
    `<div class="muted">Fed (&gt;55): +4 stamina/s · Hungry (&lt;25): gentle stamina drain while exerting · ` +
    `Starving never costs HP. Eat fruit, jam, pie or dried rations to recover.</div></div>`;

  function plantPanelHtml() {
    const p = currentPlant;
    const def = SPECIES[p.species];
    const ripePct = Math.round(p.ripe * 100);
    const head = message ? `<div class="card"><span class="gold">${esc(message)}</span></div>` : '';
    const ready = p.ripe > 0.45;
    const outlook = p.ripe > 0.92 ? 'Perfect quality possible — and the faintest chance of a golden fruit.'
      : p.ripe > 0.75 ? 'Ripe and sweet.'
      : p.ripe > 0.62 ? 'Mostly ripe; a few sour ones.'
      : ready ? 'Edible but sour — waiting pays in quality.'
      : `Not ready yet. ${def.seasonText}. It ripens a little more each in-game day in season.`;
    return head + hungerBarHtml() +
      `<p><b>${esc(def.label)}</b> · ${esc(def.biome)} · ripeness <b>${ripePct}%</b></p>` +
      `<p class="muted">${esc(outlook)}<br>Season: ${esc(def.seasonText)} · ` +
      `Best buyer: ${esc(villageById(def.best).name)} (${def.bestPrice} SOL/fruit before quality) · ` +
      `${esc(villageById(def.home).name)} pays only 1 (it grows nearby) · elsewhere 2.</p>` +
      (ready
        ? `<button data-act="eat">Eat now — about +${def.hunger} hunger, +${def.stamina} stamina (by quality)</button>` +
          `<button data-act="collect">Collect ${def.yieldMin}-${def.yieldMax} ${esc(def.fruit)} into your pack</button>`
        : `<button disabled>Not ripe yet (${ripePct}% — pick above 45%)</button>`) +
      `<button data-act="journal" class="ghost">Foraging journal — sell, cook &amp; requests (key 8)</button>` +
      `<button data-act="leave" class="ghost">Leave it to ripen</button>` +
      `<p class="muted">You carry ${clampInt(store.goods.fruit)} fruit · ` +
      `${section.goldenFruit} golden · ${section.jam} jam · ${section.dried} dried rations.</p>`;
  }

  function journalHtml() {
    const head = message ? `<div class="card"><span class="gold">${esc(message)}</span></div>` : '';
    const fruit = clampInt(store.goods.fruit);
    const { village, dist } = nearestVillage();
    const inMarket = dist <= SELL_RADIUS;
    const perFruit = pricePerFruit(village.id);
    const fruitTotal = Math.round(perFruit * fruit);
    const atMeridian = Math.hypot(playerPos().x - 150, playerPos().z - 60) <= SELL_RADIUS;
    const mix = QUALITIES.map((q) => `${q} ${section.qualityMix[q]}`).join(' · ');
    const speciesHeld = SPECIES_IDS.filter((id) => section.speciesMix[id] > 0)
      .map((id) => `${SPECIES[id].fruit} ${section.speciesMix[id]}`).join(' · ') || 'none recorded';

    const rows = SPECIES_IDS.map((id) => {
      const d = SPECIES[id];
      const ripeHere = plants.filter((p) => p.species === id && p.ripe > 0.45).length;
      return `<div style="padding:3px 0;border-bottom:1px solid rgba(255,255,255,.08)">` +
        `<b>${esc(d.label)}</b> <span class="muted">${esc(d.biome)} · ${esc(d.seasonText)} · ` +
        `best: ${esc(villageById(d.best).name)} ${d.bestPrice} SOL · home ${esc(villageById(d.home).name)} 1 SOL · ` +
        `${ripeHere}/${d.count} ripe now</span></div>`;
    }).join('');

    let questHtml = '';
    if (section.quest) {
      const q = section.quest;
      const qv = villageById(q.village);
      const qDist = Math.hypot(playerPos().x - qv.x, playerPos().z - qv.z);
      const canDeliver = fruit >= q.need && qDist <= SELL_RADIUS;
      questHtml = `<h3>Accepted fruit request</h3>` +
        `<p>Deliver <b>${q.need} fruit</b> (they asked after ${esc(SPECIES[q.species].fruit)}, any fruit counts) ` +
        `to <b>${esc(qv.name)}</b> — reward <b>${q.reward} SOL</b> + reputation.<br>` +
        `<span class="muted">You carry ${fruit}/${q.need} · ${esc(qv.name)} is ${Math.round(qDist)} m away` +
        `${qDist <= SELL_RADIUS ? ' — you are there.' : ' — deliver within 90 m of its centre.'}</span></p>` +
        `<button data-act="quest-complete"${canDeliver ? '' : ' disabled'}>Deliver ${q.need} fruit — claim ${q.reward} SOL</button>` +
        `<button data-act="quest-abandon" class="ghost">Abandon request</button>`;
    } else {
      questHtml = `<h3>Today's fruit requests</h3>` + dailyOffers().map((o, i) =>
        `<div style="padding:3px 0"><b>${esc(villageById(o.village).name)}</b> wants ` +
        `${o.need} fruit (after ${esc(SPECIES[o.species].fruit)}) — <b>${o.reward} SOL</b> + reputation ` +
        `<button data-act="quest-accept" data-id="${i}" class="ghost">Accept</button></div>`).join('') +
        `<p class="muted">Two fresh requests rotate daily. One accepted request at a time; it keeps until delivered or abandoned.</p>`;
    }

    return head + hungerBarHtml() +
      `<p class="muted">${esc(calendar.label || dateKey())} · Press <b>8</b> anywhere for this journal. ` +
      `Walk to a ripe plant and press E to eat or collect.</p>` +
      `<h3>Your pack</h3>` +
      `<p>Fruit <b>${fruit}</b> <span class="muted">(${esc(mix)}; ${esc(speciesHeld)})</span><br>` +
      `Golden fruit <b>${section.goldenFruit}</b> · Jam <b>${section.jam}</b> · ` +
      `Dried rations <b>${section.dried}</b> · Treats <b>${clampInt(store.goods.treats)}</b></p>` +
      `<button data-act="eat-carried"${fruit ? '' : ' disabled'}>Eat 1 carried fruit — +18 hunger, +12 stamina</button>` +
      `<button data-act="eat-dried"${section.dried ? '' : ' disabled'}>Eat dried ration — +45 hunger, +30 stamina, +8 HP</button>` +
      `<h3>Sell ${inMarket ? `at ${esc(village.name)}` : ''}</h3>` +
      (inMarket
        ? `<p class="muted">${esc(village.name)} pays about <b>${perFruit.toFixed(2)} SOL/fruit</b> for your mix ` +
          `(species specialty x quality). Best-buyer villages pay 3-4, a species' home village pays 1, elsewhere 2.</p>`
        : `<p class="muted">Nearest market: <b>${esc(village.name)}</b>, ${Math.round(dist)} m away — ` +
          `it would pay about ${perFruit.toFixed(2)} SOL/fruit for your mix. Selling needs you within 90 m of a village centre.</p>`) +
      `<button data-act="sell-fruit"${fruit && inMarket ? '' : ' disabled'}>Sell all ${fruit} fruit — about ${fruitTotal} SOL</button>` +
      `<button data-act="sell-jam"${section.jam && inMarket ? '' : ' disabled'}>Sell all ${section.jam} jam — ${section.jam * JAM_PRICE} SOL (${JAM_PRICE} each)</button>` +
      `<button data-act="sell-dried"${section.dried && inMarket ? '' : ' disabled'}>Sell all ${section.dried} dried rations — ${section.dried * DRIED_PRICE} SOL (${DRIED_PRICE} each)</button>` +
      `<button data-act="sell-golden"${section.goldenFruit && atMeridian ? '' : ' disabled'}>` +
      `Sell 1 golden fruit at Meridian Vale — ${GOLDEN_PRICE} SOL${atMeridian ? '' : ' (travel to Meridian Vale)'}</button>` +
      `<h3>Cook (4 fruit each)</h3>` +
      `<button data-act="cook-jam"${fruit >= 4 ? '' : ' disabled'}>Cook jam — +1 jam (sells for ${JAM_PRICE} SOL)</button>` +
      `<button data-act="cook-pie"${fruit >= 4 ? '' : ' disabled'}>Bake fruit pie — +1 treat, eat a slice now (+15 hunger, +12 HP)</button>` +
      `<button data-act="cook-dried"${fruit >= 4 ? '' : ' disabled'}>Dry fruit rations — +1 dried ration (trail food, sells for ${DRIED_PRICE} SOL)</button>` +
      questHtml +
      `<h3>Field guide</h3>${rows}` +
      `<p class="muted">Quality: sour x0.6 · ripe x1 · perfect x1.8 (perfect only above 92% ripeness). ` +
      `A perfect harvest carries a 0.4% chance of a <b>golden fruit</b> — the guides tie it to the valley ` +
      `legends, and Meridian collectors pay ${GOLDEN_PRICE} SOL.<br>` +
      `Wildlife shares these groves: deer near the steppe apples, boar in the forest plums, rabbits by the ` +
      `meadow berries, bears around the far plum trees. A tamed dog noses toward ripe berries within 40 m; ` +
      `a tamed eagle's glint marks the nearest ripe tree within 160 m. Partners share fallen fruit on harvest.</p>`;
  }

  function rerender() {
    if (panelBody && ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) {
      panelBody.innerHTML = panelMode === 'plant' && currentPlant
        ? plantPanelHtml() : journalHtml();
    }
  }
  function openPanel(mode, plant) {
    if (!ctx.ui || typeof ctx.ui.open !== 'function') return;
    panelMode = mode;
    if (plant) currentPlant = plant;
    message = '';
    const title = mode === 'plant' && currentPlant
      ? `🍎 ${SPECIES[currentPlant.species].label}`
      : '🍎 Foraging Journal';
    ctx.ui.open(title, mode === 'plant' ? plantPanelHtml() : journalHtml(), (body) => {
      panelBody = body;
      body.addEventListener('click', (ev) => {
        const btn = ev.target && ev.target.closest
          ? ev.target.closest('button[data-act]') : null;
        if (!btn || btn.disabled) return;
        handleAction(btn.dataset.act, btn.dataset.id);
      });
    });
  }

  function handleAction(act, id) {
    if (ctx.shot && act !== 'leave' && act !== 'journal') {
      message = 'Screenshot mode: foraging actions are disabled so a staged shot changes nothing.';
      rerender(); return;
    }
    const fruit = clampInt(store.goods.fruit);
    const { village, dist } = nearestVillage();
    const inMarket = dist <= SELL_RADIUS;

    if (act === 'leave') { if (ctx.ui) ctx.ui.close(); return; }
    if (act === 'journal') { openPanel('journal'); return; }

    if (act === 'eat' && currentPlant) {
      const p = currentPlant, def = SPECIES[p.species];
      const quality = rollQuality(p.ripe);
      const mult = QUALITY_EAT[quality];
      feed(def.hunger * mult, def.stamina * mult, quality === 'perfect' ? 6 : 0);
      section.eaten += 1;
      const golden = goldenRoll(quality === 'perfect' ? 1 : 0);
      message = `You eat ${def.fruit} right off the ${def.form === 'vine' ? 'vine' : def.form} — ${quality}! ` +
        `Hunger ${Math.round(section.hunger)}/100.` + partnerBondBump() +
        (golden ? ' And one fruit was GOLDEN — see the journal.' : '');
      harvestReset(p);
      if (typeof ctx.gainXp === 'function') ctx.gainXp(4);
      persist(true);
    } else if (act === 'collect' && currentPlant) {
      const p = currentPlant, def = SPECIES[p.species];
      const span = def.yieldMax - def.yieldMin;
      const yieldN = Math.max(1, Math.round(
        (def.yieldMin + Math.random() * span) * (0.6 + 0.5 * p.ripe)));
      let perfects = 0;
      const counts = { sour: 0, ripe: 0, perfect: 0 };
      for (let i = 0; i < yieldN; i++) {
        const q = rollQuality(p.ripe);
        counts[q]++; if (q === 'perfect') perfects++;
        section.qualityMix[q] += 1;
      }
      section.speciesMix[p.species] += yieldN;
      store.goods.fruit = fruit + yieldN;
      const golden = goldenRoll(perfects);
      message = `Collected ${yieldN} ${def.fruit} ` +
        `(${QUALITIES.filter((q) => counts[q]).map((q) => `${counts[q]} ${q}`).join(', ')}). ` +
        `Pack fruit: ${store.goods.fruit}. Best buyer: ${villageById(def.best).name}.` +
        partnerBondBump() + (golden ? ' One was GOLDEN — see the journal!' : '');
      harvestReset(p);
      if (typeof ctx.gainXp === 'function') ctx.gainXp(6);
      persist(true);
    } else if (act === 'eat-carried') {
      if (!fruit) return;
      deductFruit(1);
      feed(18, 12, 0);
      section.eaten += 1;
      message = `You eat a carried fruit. Hunger ${Math.round(section.hunger)}/100.`;
      persist(true);
    } else if (act === 'eat-dried') {
      if (!section.dried) return;
      section.dried -= 1;
      feed(45, 30, 8);
      message = `Dried fruit ration eaten. Hunger ${Math.round(section.hunger)}/100.`;
      persist(true);
    } else if (act === 'sell-fruit') {
      if (!fruit || !inMarket) return;
      const total = Math.max(1, Math.round(pricePerFruit(village.id) * fruit));
      deductFruit(fruit);
      addSol(total);
      message = `Sold ${fruit} fruit at ${village.name} for ${total} SOL.`;
      say(message, 4200);
      persist(true);
    } else if (act === 'sell-jam') {
      if (!section.jam || !inMarket) return;
      const total = section.jam * JAM_PRICE;
      message = `Sold ${section.jam} jam at ${village.name} for ${total} SOL.`;
      section.jam = 0; addSol(total); say(message, 4200); persist(true);
    } else if (act === 'sell-dried') {
      if (!section.dried || !inMarket) return;
      const total = section.dried * DRIED_PRICE;
      message = `Sold ${section.dried} dried rations at ${village.name} for ${total} SOL.`;
      section.dried = 0; addSol(total); say(message, 4200); persist(true);
    } else if (act === 'sell-golden') {
      const atMeridian = Math.hypot(playerPos().x - 150, playerPos().z - 60) <= SELL_RADIUS;
      if (!section.goldenFruit || !atMeridian) return;
      section.goldenFruit -= 1;
      addSol(GOLDEN_PRICE);
      message = `A Meridian collector pays ${GOLDEN_PRICE} SOL for the golden fruit, ` +
        `and asks — very quietly — exactly where it grew.`;
      say(message, 6500);
      persist(true);
    } else if (act === 'cook-jam' || act === 'cook-pie' || act === 'cook-dried') {
      if (fruit < 4) return;
      deductFruit(4);
      if (act === 'cook-jam') {
        section.jam += 1;
        message = `Cooked 4 fruit into jam. Jam carried: ${section.jam} (sells for ${JAM_PRICE} SOL).`;
      } else if (act === 'cook-pie') {
        store.goods.treats = clampInt(store.goods.treats) + 1;
        feed(15, 6, 12);
        message = `Baked a fruit pie: +1 treat for your partners, and a warm slice for you. ` +
          `Hunger ${Math.round(section.hunger)}/100.`;
      } else {
        section.dried += 1;
        message = `Dried 4 fruit into a trail ration. Rations carried: ${section.dried}.`;
      }
      if (typeof ctx.gainXp === 'function') ctx.gainXp(5);
      persist(true);
    } else if (act === 'quest-accept') {
      const offer = dailyOffers()[Number(id) || 0];
      if (!offer || section.quest) return;
      section.quest = { ...offer, acceptedOn: dateKey() };
      message = `Accepted: deliver ${offer.need} fruit to ${villageById(offer.village).name} ` +
        `for ${offer.reward} SOL + reputation. Press 8 to check progress.`;
      if (typeof ctx.setObjective === 'function') {
        ctx.setObjective(`Fruit request: deliver ${offer.need} fruit to ${villageById(offer.village).name} (${offer.reward} SOL)`, 9000);
      }
      persist(true);
    } else if (act === 'quest-abandon') {
      section.quest = null;
      message = 'Request abandoned. Fresh requests rotate in tomorrow.';
      persist(true);
    } else if (act === 'quest-complete') {
      const q = section.quest;
      if (!q) return;
      const qv = villageById(q.village);
      if (fruit < q.need ||
          Math.hypot(playerPos().x - qv.x, playerPos().z - qv.z) > SELL_RADIUS) return;
      deductFruit(q.need);
      addSol(q.reward);
      section.questsDone += 1;
      section.quest = null;
      // Reputation note: mirror into courier/missions rep when present.
      if (isPlainObject(store.courier) && Number.isFinite(Number(store.courier.rep))) {
        store.courier.rep = Math.max(0, Math.round(Number(store.courier.rep)) + 1);
      }
      if (isPlainObject(store.missions) && Number.isFinite(Number(store.missions.rep))) {
        store.missions.rep = Math.round(Number(store.missions.rep)) + 1;
      }
      message = `Delivered ${q.need} fruit to ${qv.name}: +${q.reward} SOL, reputation +1. ` +
        `The cook insists you take the good chair next time.`;
      say(message, 6000);
      if (typeof ctx.gainXp === 'function') ctx.gainXp(10);
      persist(true);
    } else return;
    rerender();
  }

  // ---- step: hunger, regrowth, throttled visuals, partner hints ----
  let lastDayFloat = dayFloatNow();
  let pendingDays = 0;
  let visualTimer = 0;
  let hintTimer = 0;
  let dogHintCooldown = 0;
  let hungryWarnCooldown = 0;
  let elapsedSeen = 0;

  function step(dt, elapsed) {
    if (!(dt > 0)) return;
    const stepDt = Math.min(dt, 0.25);
    elapsedSeen = Number.isFinite(elapsed) ? elapsed : elapsedSeen + stepDt;

    // Adopt an external hunger write (e.g. a future restaurant meal
    // setting state.hunger) instead of overwriting it.
    if (Number.isFinite(state.hunger) &&
        Math.abs(state.hunger - lastPublishedHunger) > 0.01) {
      section.hunger = clamp(state.hunger, 0, 100);
    }

    // Hunger drain: base + exertion from actual velocity.
    const vel = state.vel || {};
    const speed = Math.hypot(Number(vel.x) || 0, Number(vel.z) || 0);
    let drain = 0.045; // ~2.7/min at rest: 80 -> hungry in ~20 min
    if (speed > 7) drain += 0.06;
    else if (speed > 3) drain += 0.025;
    setHunger(section.hunger - drain * stepDt);

    if (section.hunger > 55) {
      state.stamina = clamp((state.stamina ?? 100) + 4 * stepDt, 0, 100);
    } else if (section.hunger < 25 && speed > 6) {
      state.stamina = clamp((state.stamina ?? 100) - 1.5 * stepDt, 0, 100);
    }
    hungryWarnCooldown -= stepDt;
    if (section.hunger < 25 && hungryWarnCooldown <= 0 && !ctx.shot) {
      hungryWarnCooldown = 90;
      say(section.hunger <= 0
        ? '🍎 Starving — but hunger never harms you here. Eat fruit (E at a ripe plant, or press 8).'
        : '🍎 Hungry. Ripe fruit, jam or a dried ration would help — press 8 for the foraging journal.', 5200);
    }

    // Regrowth by in-game date math (sleep / calendar jumps included).
    const nowFloat = dayFloatNow();
    const deltaDays = nowFloat - lastDayFloat;
    lastDayFloat = nowFloat;
    if (deltaDays > 0) pendingDays += Math.min(deltaDays, 60);

    visualTimer -= stepDt;
    if (visualTimer <= 0) {
      visualTimer = 0.45;
      if (pendingDays > 0.0005) {
        const m = monthNow() - 1;
        for (const p of plants) {
          p.ripe = clamp(p.ripe + SPECIES[p.species].monthRate[m] * pendingDays, 0, 1);
          p.quality = p.ripe > 0.92 ? 'perfect' : p.ripe > 0.62 ? 'ripe' : 'sour';
        }
        pendingDays = 0;
        persist(false); // keep ripe/lastSeen fresh for the host autosave
      }
      updateFruitVisuals(false); // distance-gated at 220 m inside

      // Eagle glint over nearest ripe tree within 160 m (eagle tamed).
      const eagleTamed = isPlainObject(store.partners) &&
        isPlainObject(store.partners.eagle) && store.partners.eagle.tamed;
      let glintPlant = null, glintDist = 160;
      if (eagleTamed) {
        const pos = playerPos();
        for (const p of plants) {
          if (SPECIES[p.species].form !== 'tree' || p.ripe <= 0.45) continue;
          const d = Math.hypot(pos.x - p.x, pos.z - p.z);
          if (d < glintDist) { glintDist = d; glintPlant = p; }
        }
      }
      if (glintPlant) {
        glint.visible = true;
        glint.position.set(glintPlant.x,
          glintPlant.y + 5.6 * glintPlant.scale, glintPlant.z);
      } else if (!basket.visible) {
        glint.visible = false;
      }
    }
    if (glint.visible) {
      const pulse = 2.2 + Math.sin(elapsedSeen * 3.2) * 0.45;
      glint.scale.set(pulse, pulse, 1);
    }

    // Dog sniff hint: ripe bush within 40 m, throttled objective.
    hintTimer -= stepDt;
    dogHintCooldown -= stepDt;
    if (hintTimer <= 0) {
      hintTimer = 2;
      const dogTamed = isPlainObject(store.partners) &&
        isPlainObject(store.partners.dog) && store.partners.dog.tamed;
      if (dogTamed && dogHintCooldown <= 0 && !ctx.shot) {
        const pos = playerPos();
        let best = null, bestDist = 40;
        for (const p of plants) {
          if (SPECIES[p.species].form !== 'bush' || p.ripe <= 0.45) continue;
          const d = Math.hypot(pos.x - p.x, pos.z - p.z);
          if (d > 6 && d < bestDist) { bestDist = d; best = p; }
        }
        if (best) {
          dogHintCooldown = 60;
          const dogName = (store.partners.dog && store.partners.dog.name) || 'Your dog';
          const text = `🐾 ${dogName} noses toward ripe ${SPECIES[best.species].fruit} — ${Math.round(bestDist)} m`;
          if (typeof ctx.setObjective === 'function') ctx.setObjective(text, 6500);
          else say(text, 4500);
        }
      }
    }
  }

  function interact() {
    if (ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) return null;
    const pos = playerPos();
    let best = null;
    for (const p of plants) {
      const dist = Math.hypot(pos.x - p.x, pos.z - p.z);
      const ready = p.ripe > 0.45;
      if (ready ? dist > 4 : dist > 2.2) continue;
      if (best && dist >= best.dist) continue;
      const def = SPECIES[p.species];
      best = {
        label: ready
          ? `E — Forage ${def.label} (ripe ${Math.round(p.ripe * 100)}%) · hunger ${Math.round(section.hunger)}`
          : `E — ${def.label} (not ripe yet, ${Math.round(p.ripe * 100)}%)`,
        action: () => openPanel('plant', p),
        dist,
      };
    }
    return best;
  }

  function key(code) {
    if (code !== 'Digit8') return false;
    if (ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) return false;
    openPanel('journal');
    return true;
  }

  function stage(name) {
    if (name !== 'forage' && name !== 'foraging') return null;
    // Meadow apple at (62,112), forced ripe for the shot; basket of
    // fallen/collected apples at its base, golden glint in the canopy.
    // No panel opens. (Ripening this one tree is the only state touch;
    // in shot mode nothing is saved.)
    const tree = plants[0];
    tree.ripe = 0.97;
    tree.quality = 'perfect';
    updateFruitVisuals(true);
    basket.position.set(tree.x + 1.15, heightAt(tree.x + 1.15, tree.z + 1.5), tree.z + 1.5);
    basket.rotation.y = 0.6;
    basket.visible = true;
    glint.visible = true;
    glint.position.set(tree.x, tree.y + 5.4 * tree.scale, tree.z);
    const px = tree.x + 2.1, pz = tree.z + 2.4; // reaching distance, SE of trunk
    const heading = Math.atan2(tree.x - px, tree.z - pz);
    return {
      pos: [px, pz],
      heading,
      camYaw: heading + Math.PI,
      camPitch: 0.2,
      camDist: 11,
      camLook: 2.3,
      phase: 1,
      objective: 'Forage wild apples — eat, collect, or sell at market',
    };
  }

  const debug = {
    plants: plants.length,
    ripeCount: () => plants.filter((p) => p.ripe > 0.45).length,
    hunger: () => Math.round(section.hunger * 10) / 10,
    fruit: () => clampInt(store.goods.fruit),
    species: SPECIES_IDS.map((id) => ({
      id, label: SPECIES[id].label, biome: SPECIES[id].biome,
      count: plants.filter((p) => p.species === id).length,
      ripe: plants.filter((p) => p.species === id && p.ripe > 0.45).length,
      season: SPECIES[id].seasonText,
      bestBuyer: villageById(SPECIES[id].best).name,
      bestPrice: SPECIES[id].bestPrice,
      homeVillage: villageById(SPECIES[id].home).name,
    })),
    harvestNearest: () => {
      const pos = playerPos();
      let best = null, bestDist = 6;
      for (const p of plants) {
        if (p.ripe <= 0.45) continue;
        const d = Math.hypot(pos.x - p.x, pos.z - p.z);
        if (d < bestDist) { bestDist = d; best = p; }
      }
      if (!best) return false;
      currentPlant = best;
      handleAction('collect');
      return true;
    },
    openJournal: () => { openPanel('journal'); return true; },
    setHunger: (v) => { setHunger(Number(v) || 0); return section.hunger; },
    nearestRipe: () => {
      const pos = playerPos();
      let best = null, bestDist = Infinity;
      for (const p of plants) {
        if (p.ripe <= 0.45) continue;
        const d = Math.hypot(pos.x - p.x, pos.z - p.z);
        if (d < bestDist) { bestDist = d; best = p; }
      }
      return best ? { species: best.species, x: best.x, z: best.z,
        ripe: Math.round(best.ripe * 100) / 100, dist: Math.round(bestDist) } : null;
    },
  };

  return {
    group,
    step,
    interact,
    key,
    moveOverride: () => false,
    stage,
    debug,
  };
}
