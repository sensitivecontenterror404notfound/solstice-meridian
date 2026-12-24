// SOLSTICE MERIDIAN — chickens: free-ranging village hens, a player flock
// with a named favourite, a buildable coop at the Meridian Vale homestead,
// slow egg/feather income, night fox raids, and rotating pen side quests.
// Original code. English UI. Local build only; nothing talks to a server.
//
// Contract: createChickens(ctx) ->
//   {group, step(dt, elapsed, input, camYaw), interact(), key(code),
//    moveOverride: () => false, stage(name), debug}
// No hotkey is claimed; everything happens through E interact prompts at
// the two market pens and at the coop. stage('yard') frames the morning
// coop yard — no panel opens in staging and nothing persists in shot mode.
//
// Economy (deliberately slow, little by little): hen 35 SOL, rooster 60,
// chick 8, eggs sell 2 SOL each, feathers 1 SOL each, favourite decor
// 12 SOL each, coop 450 SOL + 6 crops. A full cared-for flock of hens
// lays one egg per hen per day; uncared-for hens lay half (rounded).
//
// Placement notes (checked against villagesCourier / riverRanch /
// safehouses): the Amberfield pen sits at (-236,-204), clear of the
// bakery (-246,-198), the crates (-236,-192), the silo (-225,-205) and
// the notice board (-260,-184). The Buffalo Bend pen sits at (444,-226),
// south of the ranch corral fence (corrals span x 388–452, z −284…−236,
// gate gap x 432–440), clear of the board plaza (434,-216) and the
// rodeo ring (460,-222, r13). The coop yard is at (112,74), south-west
// of the free Meridian homestead (120,62, front facing east), clear of
// its door (124.6,61.7) and of the Sunforge building.
//
// Persistence: store.chickens = {hens, rooster, chicks:[{ageDays, born}],
// eggs, feathers, favourite:{name, breed, decor, decorOwned},
// coop:{built, closed, lastEggDay, lastFeedDay, lastWaterDay, ...},
// quest, questNext}. Eggs/feathers are mirrored into store.goods.eggs /
// store.goods.feathers (the canonical carried-goods keys other systems
// can read); the section copies are kept in sync on every change.
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './worldHeightfield.js';

// ---- prices & tuning (slow money on purpose) ----
const PRICE = { hen: 35, rooster: 60, chick: 8, decor: 12, coop: 450, coopCrop: 6 };
const SELL = { egg: 2, feather: 1, cake: 16 };
const FLOCK_CAP = 12;
const CHICK_ADULT_DAYS = 14;
const RAID_CHANCE = 38; // percent of nights, deterministic by date

const BREEDS = [
  { id: 'leghorn', label: 'White Leghorn', body: 0xf6f1e2, wing: 0xe9e0c8, tail: 0xfbf7ea },
  { id: 'rhode', label: 'Rhode Island Red', body: 0x9c4a26, wing: 0x7e3a1e, tail: 0x4a2c1c },
  { id: 'barred', label: 'Barred Rock', body: 0x4c4f57, wing: 0x3a3d44, tail: 0x2e3036, stripes: 0xd8dce2 },
  { id: 'buff', label: 'Golden Buff', body: 0xe0a83e, wing: 0xc98a2a, tail: 0xb57724 },
  { id: 'australorp', label: 'Black Australorp', body: 0x23242a, wing: 0x17181d, tail: 0x1d3a34 },
  { id: 'sussex', label: 'Speckled Sussex', body: 0x8a5a34, wing: 0x71482a, tail: 0x54341e, speckles: 0xf2e8d4 },
];
const breedById = (id) => BREEDS.find((b) => b.id === id) || BREEDS[0];
const DECORS = [
  { id: 'scarf', label: 'Tiny scarf' },
  { id: 'hat', label: 'Tiny hat' },
  { id: 'bow', label: 'Hair bow' },
];
const SUGGESTED_NAMES = ['Poppy', 'Clover', 'Henrietta', 'Mabel', 'Sunny', 'Pepper', 'Willow', 'Biscuit'];

const PENS = [
  { id: 'amberfield', village: 'Amberfield', x: -236, z: -204, ry: 0.5 },
  { id: 'buffalo', village: 'Buffalo Bend', x: 444, z: -226, ry: -0.4 },
];
const COOP = { x: 112, z: 74, ry: 0.35 };
const HOUSE = { x: 120, z: 62 };
const VILLAGE_CENTRE = { x: 150, z: 60 };
// Free-ranging yards: Amberfield 5, Buffalo Bend 5, Meridian Vale 4 = 14.
const AMBIENT_YARDS = [
  { village: 'amberfield', x: -246, z: -212, r: 8, hens: 4, roosters: 1 },
  { village: 'buffalo', x: 424, z: -220, r: 8, hens: 4, roosters: 1 },
  { village: 'meridian', x: 132, z: 98, r: 7, hens: 4, roosters: 0 },
];
const QUEST_DEFS = [
  { id: 'escaped', title: 'The Escaped Prize Hen', reward: 18 },
  { id: 'eggs', title: 'Egg Delivery', reward: 22 },
  { id: 'counting', title: 'Festival Chicken-Counting', reward: 15 },
  { id: 'lostchick', title: 'The Lost Chick', reward: 14 },
];
const CLUE_POINTS = [[103, 84], [121, 85], [107, 65]]; // around the coop yard

const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clampInt = (v, max = 99999) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
};
const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const dist2d = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
// Deterministic 0..1 hash from an integer seed (date ordinals etc.).
function hash01(n) {
  let h = (Math.imul(n | 0, 2654435761)) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 1274126177) >>> 0; h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
const ordinalOf = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / 86400000);
function parseKey(key) {
  const p = String(key || '').split('-').map(Number);
  return p.length === 3 && p.every(Number.isFinite) ? ordinalOf(p[0], p[1], p[2]) : null;
}

export function createChickens(ctx) {
  const store = ctx.store || (ctx.store = {});
  const calendar = ctx.calendar || { year: 2027, month: 6, day: 12, hour: 8, minute: 0 };
  const say = typeof ctx.say === 'function' ? ctx.say : () => {};
  const objective = (text, ms = 9000) => {
    if (typeof ctx.setObjective === 'function') {
      try { ctx.setObjective(text, ms); } catch (e) { /* optional */ }
    }
  };
  const gainXp = (n) => { if (typeof ctx.gainXp === 'function') ctx.gainXp(n); };
  function persist() {
    if (ctx.shot || typeof ctx.save !== 'function') return;
    try { ctx.save(); } catch (e) { /* save is best-effort */ }
  }
  function todayOrdinal() {
    return ordinalOf(calendar.year || 2027, calendar.month || 1, calendar.day || 1);
  }
  function todayKey() {
    return calendar.dateKey || `${calendar.year}-${calendar.month}-${calendar.day}`;
  }
  function playerPos() {
    const p = ctx.state && ctx.state.pos;
    return p && Number.isFinite(p.x) ? p : { x: 150, z: 60 };
  }
  function addSol(n) {
    if (typeof ctx.addSol === 'function') ctx.addSol(n);
    else if (ctx.state) ctx.state.sol = Math.max(0, (ctx.state.sol || 0) + n);
  }
  function spendSol(n, what) {
    if (ctx.shot) return false;
    if (typeof ctx.spendSol === 'function') return Boolean(ctx.spendSol(n, what));
    if (ctx.state && (ctx.state.sol || 0) >= n) { ctx.state.sol -= n; return true; }
    return false;
  }
  const solCarried = () => Math.round((ctx.state && ctx.state.sol) || 0);

  // ---- sanitise persisted flock state ----
  if (!isPlainObject(store.goods)) store.goods = {};
  const raw = isPlainObject(store.chickens) ? store.chickens : {};
  const rawCoop = isPlainObject(raw.coop) ? raw.coop : {};
  const rawFav = isPlainObject(raw.favourite) ? raw.favourite : {};
  const todayOrd0 = todayOrdinal();
  const cleanName = (v) => String(v || '').replace(/[^\p{L}\p{M} '-]/gu, '').trim().slice(0, 16);
  const section = {
    hens: clampInt(raw.hens, FLOCK_CAP),
    rooster: raw.rooster === true,
    chicks: (Array.isArray(raw.chicks) ? raw.chicks : []).slice(0, FLOCK_CAP)
      .filter(isPlainObject)
      .map((c) => {
        const age = clampInt(c.ageDays, 60);
        const born = Number.isFinite(c.born) ? Math.floor(c.born) : todayOrd0 - age;
        return { ageDays: Math.max(0, todayOrd0 - born), born };
      }),
    eggs: 0,
    feathers: 0,
    favourite: {
      name: cleanName(rawFav.name),
      breed: BREEDS.some((b) => b.id === rawFav.breed) ? rawFav.breed : 'buff',
      decor: DECORS.some((d) => d.id === rawFav.decor) ? rawFav.decor : '',
      decorOwned: (Array.isArray(rawFav.decorOwned) ? rawFav.decorOwned : [])
        .filter((d) => DECORS.some((x) => x.id === d)),
    },
    coop: {
      built: rawCoop.built === true,
      closed: rawCoop.closed === true,
      lastEggDay: typeof rawCoop.lastEggDay === 'string' ? rawCoop.lastEggDay : '',
      lastFeedDay: typeof rawCoop.lastFeedDay === 'string' ? rawCoop.lastFeedDay : '',
      lastWaterDay: typeof rawCoop.lastWaterDay === 'string' ? rawCoop.lastWaterDay : '',
      lastRaidNight: typeof rawCoop.lastRaidNight === 'string' ? rawCoop.lastRaidNight : '',
      openSince: Number.isFinite(rawCoop.openSince) ? rawCoop.openSince : 0,
      builtDay: Number.isFinite(rawCoop.builtDay) ? Math.floor(rawCoop.builtDay) : 0,
    },
    quest: null,
    questNext: clampInt(raw.questNext, QUEST_DEFS.length - 1),
    lastCrowDay: typeof raw.lastCrowDay === 'string' ? raw.lastCrowDay : '',
    pendingReport: typeof raw.pendingReport === 'string' ? raw.pendingReport.slice(0, 240) : '',
  };
  if (isPlainObject(raw.quest) && QUEST_DEFS.some((q) => q.id === raw.quest.id)) {
    section.quest = {
      id: raw.quest.id,
      stage: clampInt(raw.quest.stage, 9),
      from: PENS.some((p) => p.id === raw.quest.from) ? raw.quest.from : 'amberfield',
      to: PENS.some((p) => p.id === raw.quest.to) ? raw.quest.to : 'buffalo',
      x: Number.isFinite(raw.quest.x) ? raw.quest.x : COOP.x,
      z: Number.isFinite(raw.quest.z) ? raw.quest.z : COOP.z,
      trueClue: clampInt(raw.quest.trueClue, CLUE_POINTS.length - 1),
    };
  }
  // Flock cap: trim chicks first, then hens; a named favourite keeps 1 hen.
  while (section.hens + (section.rooster ? 1 : 0) + section.chicks.length > FLOCK_CAP) {
    if (section.chicks.length) section.chicks.pop();
    else if (section.hens > (section.favourite.name ? 1 : 0)) section.hens -= 1;
    else break;
  }
  if (!section.coop.lastEggDay) section.coop.lastEggDay = todayKey();
  store.chickens = section;
  // Eggs/feathers: store.goods is canonical; section mirrors it.
  store.goods.eggs = clampInt(
    store.goods.eggs !== undefined ? store.goods.eggs : raw.eggs, 9999);
  store.goods.feathers = clampInt(
    store.goods.feathers !== undefined ? store.goods.feathers : raw.feathers, 9999);
  store.goods.crop = clampInt(store.goods.crop);
  function syncGoods() {
    section.eggs = clampInt(store.goods.eggs, 9999);
    section.feathers = clampInt(store.goods.feathers, 9999);
  }
  syncGoods();
  const eggs = () => clampInt(store.goods.eggs, 9999);
  const feathers = () => clampInt(store.goods.feathers, 9999);
  const flockTotal = () => section.hens + (section.rooster ? 1 : 0) + section.chicks.length;
  const favouriteCount = () => (section.favourite.name && section.hens > 0 ? 1 : 0);
  const partnerTamed = (kind) => Boolean(
    isPlainObject(store.partners) && isPlainObject(store.partners[kind]) &&
    store.partners[kind].tamed);

  // ---- shared geometry & materials ----
  const group = new THREE.Group();
  group.name = 'chickens';
  const sphereGeo = new THREE.SphereGeometry(1, 16, 12);
  const coneGeo = new THREE.ConeGeometry(1, 1, 10);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  const torusGeo = new THREE.TorusGeometry(1, 0.16, 8, 20);
  const matCache = new Map();
  function mat(color, opts = {}) {
    const key = `${color}|${opts.metal || 0}|${opts.emissive || 0}|${opts.opacity ?? 1}`;
    if (!matCache.has(key)) {
      matCache.set(key, new THREE.MeshStandardMaterial({
        color, roughness: 0.92, flatShading: false, // smooth organic bodies/feathers
        metalness: opts.metal || 0,
        emissive: opts.emissive || 0x000000,
        emissiveIntensity: opts.emissive ? 0.35 : 0,
        transparent: (opts.opacity ?? 1) < 1, opacity: opts.opacity ?? 1,
      }));
    }
    return matCache.get(key);
  }
  const M = {
    beak: mat(0xe8762a), comb: mat(0xd63a2e), leg: mat(0xd9a441),
    eye: mat(0x1c1410), chick: mat(0xf7d54a), chickWing: mat(0xeec93e),
    roosterTail: mat(0x1d6e5e, { metal: 0.35, emissive: 0x0a3a30 }),
    wood: mat(0x8a5a34), woodDark: mat(0x5d3b22), woodPale: mat(0xc9a86a),
    roof: mat(0xa63d2e), straw: mat(0xe8c46b), dark: mat(0x2a1c12),
    water: mat(0x3d8fbf), feed: mat(0xf4c44e), eggShell: mat(0xf6efdd),
    fox: mat(0xd96a26), foxCream: mat(0xf2e3c2), foxDark: mat(0x4a3226),
    scarf: mat(0xc63a4e), hat: mat(0x3d6e8f), bow: mat(0xe86a9e),
    marker: new THREE.MeshBasicMaterial({
      color: 0xffd23e, transparent: true, opacity: 0.85, depthWrite: false, fog: false,
    }),
    markerPillar: new THREE.MeshBasicMaterial({
      color: 0xffd23e, transparent: true, opacity: 0.16, depthWrite: false, fog: false,
    }),
  };
  function part(parent, geo, material, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  }

  // Canvas sign / name sprites (colour fallback when headless).
  function textSprite(text, sub, w, h, fg = '#ffe9b0', bg = '#3a2817') {
    if (typeof document === 'undefined') {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xf4c44e, transparent: true }));
      s.scale.set(w, h, 1);
      return s;
    }
    const c = document.createElement('canvas');
    c.width = 512; c.height = Math.round(512 * h / w);
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = '#f4c44e'; g.lineWidth = 7;
    g.strokeRect(8, 8, c.width - 16, c.height - 16);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = fg;
    let size = sub ? c.height * 0.42 : c.height * 0.52;
    g.font = `800 ${size}px Georgia, serif`;
    while (size > 18 && g.measureText(text).width > c.width - 48) {
      size -= 3; g.font = `800 ${size}px Georgia, serif`;
    }
    g.fillText(text, c.width / 2, sub ? c.height * 0.36 : c.height / 2);
    if (sub) {
      g.fillStyle = '#e8d9b8';
      g.font = `italic ${Math.round(c.height * 0.26)}px Georgia, serif`;
      g.fillText(sub, c.width / 2, c.height * 0.74);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, depthWrite: false,
    }));
    s.scale.set(w, h, 1);
    return s;
  }

  // ---- chicken model builder ----
  // kind: 'hen' | 'rooster' | 'chick'. Forward is local +z.
  function buildChicken(kind, breedId, opts = {}) {
    const breed = breedById(breedId);
    const chick = kind === 'chick';
    const rooster = kind === 'rooster';
    const bodyMat = chick ? M.chick : mat(breed.body);
    const wingMat = chick ? M.chickWing : mat(breed.wing);
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const s = chick ? 0.42 : rooster ? 1.22 : 1;
    body.scale.setScalar(s);
    // Round body + breast.
    part(body, sphereGeo, bodyMat, 0, 0.44, 0, 0.30, 0.29, 0.38);
    part(body, sphereGeo, bodyMat, 0, 0.38, 0.24, 0.24, 0.24, 0.24);
    if (!chick && breed.stripes) {
      const stripeMat = mat(breed.stripes);
      for (const z of [-0.18, -0.02, 0.14]) {
        const f = Math.sqrt(Math.max(0.2, 1 - (z / 0.38) ** 2));
        part(body, torusGeo, stripeMat, 0, 0.44, z, 0.30 * f + 0.004, 0.29 * f + 0.004, 0.30);
      }
    }
    if (!chick && breed.speckles) {
      const spMat = mat(breed.speckles);
      const spots = [[0.24, 0.55, 0.1], [-0.25, 0.5, -0.12], [0.18, 0.66, -0.2],
        [-0.16, 0.68, 0.16], [0, 0.72, -0.02]];
      for (const [x, y, z] of spots) part(body, sphereGeo, spMat, x, y, z, 0.055, 0.04, 0.055);
    }
    // Neck bridge so the head sits on the breast; roosters get a
    // contrasting hackle and saddle, chicks a downy cheek ruff.
    if (chick) {
      part(body, sphereGeo, bodyMat, 0, 0.58, 0.30, 0.17, 0.17, 0.17);
    } else {
      part(body, sphereGeo, rooster ? wingMat : bodyMat, 0, 0.62, 0.29, 0.155, 0.21, 0.17, 0.35);
      if (rooster) {
        part(body, sphereGeo, wingMat, 0, 0.66, -0.22, 0.24, 0.13, 0.24, -0.3);
      }
    }
    // Tail feather fan.
    const tail = new THREE.Group();
    tail.position.set(0, 0.56, -0.34);
    body.add(tail);
    part(tail, sphereGeo, bodyMat, 0, 0.01, 0.03, 0.17, 0.13, 0.15); // covert mound anchoring the fan
    const tailMat = rooster ? M.roosterTail : chick ? M.chickWing : mat(breed.tail);
    const tailN = chick ? 2 : rooster ? 5 : 3;
    for (let i = 0; i < tailN; i++) {
      const spread = (i / (tailN - 1) - 0.5) * (rooster ? 0.9 : 0.7);
      const len = chick ? 0.16 : rooster ? 0.62 : 0.4;
      part(tail, coneGeo, tailMat, Math.sin(spread) * 0.16, len * 0.32, -len * 0.28,
        0.075, len, 0.03, -0.85 - Math.abs(spread) * 0.3, 0, spread);
    }
    // Wings on shoulder pivots (flap when scattering / hopping).
    const wings = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.24, 0.54, 0.02);
      body.add(pivot);
      part(pivot, sphereGeo, wingMat, side * 0.07, -0.1, -0.06, 0.09, 0.2, 0.3, 0.25, 0, side * 0.18);
      part(pivot, sphereGeo, bodyMat, side * 0.05, 0.02, 0.05, 0.085, 0.11, 0.2, 0.2, 0, side * 0.15);
      part(pivot, coneGeo, chick ? wingMat : mat(breed.tail), side * 0.08, -0.2, -0.3,
        0.055, chick ? 0.16 : 0.3, 0.025, -1.25, 0, side * 0.12);
      wings.push(pivot);
    }
    // Head group: head, beak, comb, wattle, eyes. Pecks by rotating x.
    const head = new THREE.Group();
    head.position.set(0, chick ? 0.62 : 0.74, 0.36);
    body.add(head);
    const headR = chick ? 0.2 : 0.165;
    part(head, sphereGeo, bodyMat, 0, 0.05, 0.02, headR, headR * 0.95, headR);
    part(head, coneGeo, M.beak, 0, 0.03, 0.24, 0.055, chick ? 0.12 : 0.17, 0.045, Math.PI / 2);
    if (!chick) {
      part(head, coneGeo, M.leg, 0, -0.035, 0.21, 0.042, 0.13, 0.032, Math.PI / 2);
      // Lobed comb (three bumps read as a comb, not a blob) and a
      // paired wattle under the beak; roosters get both much larger.
      const combS = rooster ? 0.105 : 0.062;
      for (const [cz, cs] of [[0.1, 0.8], [0.0, 1], [-0.1, 0.85]]) {
        part(head, sphereGeo, M.comb, 0, 0.17 + combS * cs * 0.55, cz,
          combS * 0.42, combS * cs, combS * 0.72);
      }
      for (const side of [-1, 1]) {
        part(head, sphereGeo, M.comb, side * 0.045, -0.15, 0.13,
          0.04, rooster ? 0.115 : 0.07, 0.045);
        if (rooster) {
          part(head, sphereGeo, mat(0xf6efdd), side * 0.145, -0.02, 0.02, 0.03, 0.055, 0.06);
        }
      }
    }
    for (const side of [-1, 1]) {
      const eyeR = chick ? 0.04 : 0.032;
      part(head, sphereGeo, M.eye, side * headR * 0.84, 0.09, 0.105, eyeR, eyeR, eyeR);
      part(head, sphereGeo, mat(0xffffff), side * headR * 0.88, 0.105, 0.13, 0.011, 0.011, 0.011);
    }
    // Thin legs on hip pivots + flat feet.
    const legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.11, 0.3, 0.03);
      body.add(hip);
      part(hip, cylGeo, M.leg, 0, -0.14, 0, 0.022, 0.28, 0.022);
      part(hip, boxGeo, M.leg, 0, -0.29, 0.0, 0.07, 0.025, 0.09);
      for (const a of [-0.55, 0, 0.55]) {
        part(hip, boxGeo, M.leg, Math.sin(a) * 0.065, -0.29, 0.045 + Math.cos(a) * 0.06,
          0.034, 0.02, 0.13, 0, a, 0);
      }
      if (rooster) {
        part(hip, coneGeo, M.leg, 0, -0.22, -0.05, 0.018, 0.09, 0.018, -Math.PI / 2.4);
      }
      legs.push(hip);
    }
    // Favourite decorations (only built for the favourite / staging hen,
    // toggled visible; other birds skip these meshes entirely).
    const decor = {};
    if (opts.decor) {
    const scarf = new THREE.Group();
    part(scarf, torusGeo, M.scarf, 0, 0.66, 0.3, 0.17, 0.17, 0.17, 1.15);
    part(scarf, boxGeo, M.scarf, 0.15, 0.46, 0.44, 0.09, 0.24, 0.03, 0.22, 0, 0.1);
    scarf.visible = false;
    body.add(scarf);
    decor.scarf = scarf;
    const hat = new THREE.Group();
    part(hat, cylGeo, M.hat, 0, 0.215, 0.02, 0.2, 0.03, 0.2);
    part(hat, cylGeo, M.hat, 0, 0.295, 0.02, 0.12, 0.14, 0.12);
    part(hat, torusGeo, M.bow, 0, 0.24, 0.02, 0.125, 0.125, 0.125, Math.PI / 2);
    hat.rotation.z = 0.1;
    hat.visible = false;
    head.add(hat);
    decor.hat = hat;
    const bow = new THREE.Group();
    part(bow, coneGeo, M.bow, -0.09, 0, 0, 0.07, 0.16, 0.04, 0, 0, Math.PI / 2 + 0.35);
    part(bow, coneGeo, M.bow, 0.09, 0, 0, 0.07, 0.16, 0.04, 0, 0, -Math.PI / 2 - 0.35);
    part(bow, sphereGeo, M.scarf, 0, 0, 0.01, 0.04, 0.04, 0.04);
    bow.position.set(0.11, 0.165, 0.07);
    bow.visible = false;
    head.add(bow);
    decor.bow = bow;
    }

    return {
      root, body, head, tail, wings, legs, decor, kind, breed: breed.id,
      setDecor(id) {
        for (const key of Object.keys(decor)) decor[key].visible = key === id;
      },
    };
  }

  // Fox for night raids: orange, bushy white-tipped tail, no violence shown.
  function buildFox() {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    part(body, sphereGeo, M.fox, 0, 0.52, 0, 0.3, 0.3, 0.55);
    part(body, sphereGeo, M.foxCream, 0, 0.44, 0.34, 0.22, 0.24, 0.26);
    part(body, sphereGeo, M.fox, 0, 0.63, 0.44, 0.2, 0.2, 0.22); // neck bridge into the skull
    for (const side of [-1, 1]) part(body, sphereGeo, M.fox, side * 0.17, 0.46, -0.36, 0.13, 0.18, 0.21); // hind haunches over the legs
    const head = new THREE.Group();
    head.position.set(0, 0.72, 0.58);
    body.add(head);
    part(head, sphereGeo, M.fox, 0, 0, 0, 0.21, 0.2, 0.22);
    part(head, coneGeo, M.foxCream, 0, -0.05, 0.3, 0.1, 0.34, 0.09, Math.PI / 2);
    part(head, sphereGeo, M.eye, 0, -0.03, 0.46, 0.045, 0.04, 0.04);
    for (const side of [-1, 1]) {
      part(head, coneGeo, M.fox, side * 0.13, 0.24, -0.03, 0.09, 0.26, 0.05, -0.15, 0, side * -0.2);
      part(head, coneGeo, M.foxCream, side * 0.125, 0.22, 0.015, 0.045, 0.16, 0.025, -0.15, 0, side * -0.2);
      part(head, coneGeo, M.foxDark, side * 0.155, 0.325, -0.05, 0.04, 0.11, 0.026, -0.15, 0, side * -0.2); // dark ear tip
      part(head, sphereGeo, M.foxCream, side * 0.17, -0.12, 0.1, 0.1, 0.12, 0.14);
      part(head, sphereGeo, M.eye, side * 0.13, 0.05, 0.16, 0.03, 0.03, 0.03);
    }
    const tail = new THREE.Group();
    tail.position.set(0, 0.56, -0.52);
    body.add(tail);
    part(tail, sphereGeo, M.fox, 0, 0.02, -0.3, 0.19, 0.2, 0.42, 0.35);
    part(tail, sphereGeo, M.foxCream, 0, -0.08, -0.62, 0.15, 0.16, 0.24, 0.35);
    const legs = [];
    for (const [lx, lz] of [[-0.16, 0.34], [0.16, 0.34], [-0.16, -0.36], [0.16, -0.36]]) {
      const hip = new THREE.Group();
      hip.position.set(lx, 0.42, lz);
      body.add(hip);
      part(hip, cylGeo, M.foxDark, 0, -0.2, 0, 0.05, 0.42, 0.05);
      part(hip, boxGeo, M.foxDark, 0, -0.395, 0.045, 0.1, 0.045, 0.17);
      legs.push(hip);
    }
    root.visible = false;
    return { root, body, head, tail, legs, wings: [], decor: {}, setDecor() {} };
  }

  // ---- fences, pens, coop ----
  function fenceRect(parent, w, d, h = 0.95) {
    const g = new THREE.Group();
    parent.add(g);
    const sides = [
      { x: 0, z: -d / 2, len: w, ry: 0 }, { x: 0, z: d / 2, len: w, ry: 0 },
      { x: -w / 2, z: 0, len: d, ry: Math.PI / 2 }, { x: w / 2, z: 0, len: d, ry: Math.PI / 2 },
    ];
    for (const side of sides) {
      const posts = Math.max(2, Math.round(side.len / 2.2));
      for (let i = 0; i <= posts; i++) {
        const t = -side.len / 2 + (i / posts) * side.len;
        const px = side.x + (side.ry ? 0 : t);
        const pz = side.z + (side.ry ? t : 0);
        part(g, cylGeo, M.woodDark, px, h / 2, pz, 0.055, h, 0.055);
      }
      for (const ry2 of [h * 0.45, h * 0.88]) {
        part(g, boxGeo, M.wood, side.x, ry2, side.z,
          side.ry ? 0.05 : side.len, 0.07, side.ry ? side.len : 0.05);
      }
    }
    return g;
  }
  function trough(parent, x, z, ry = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    parent.add(g);
    part(g, boxGeo, M.woodDark, 0, 0.16, 0, 1.5, 0.32, 0.55);
    const water = part(g, boxGeo, M.water, 0, 0.31, 0, 1.34, 0.05, 0.42);
    return water;
  }
  function eggCrate(parent, x, z, ry = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    parent.add(g);
    part(g, boxGeo, M.woodPale, 0, 0.18, 0, 0.95, 0.36, 0.7);
    part(g, boxGeo, M.straw, 0, 0.38, 0, 0.85, 0.08, 0.6);
    for (let i = 0; i < 6; i++) {
      part(g, sphereGeo, M.eggShell, -0.28 + (i % 3) * 0.28, 0.47,
        -0.15 + Math.floor(i / 3) * 0.3, 0.09, 0.115, 0.09);
    }
    return g;
  }

  const penGroups = new Map();
  for (const pen of PENS) {
    const g = new THREE.Group();
    g.position.set(pen.x, heightAt(pen.x, pen.z), pen.z);
    g.rotation.y = pen.ry;
    group.add(g);
    fenceRect(g, 6.4, 5.2, 1.0);
    // Little shelter with a sloped roof in the back corner.
    part(g, boxGeo, M.wood, -2.1, 0.55, -1.6, 1.9, 1.1, 1.5);
    part(g, boxGeo, M.roof, -2.1, 1.22, -1.6, 2.2, 0.12, 1.8, 0.18);
    part(g, boxGeo, M.dark, -2.1, 0.45, -0.83, 0.7, 0.8, 0.06);
    trough(g, 1.9, -1.7, 0.2);
    eggCrate(g, 2.5, 1.7, -0.4);
    part(g, cylGeo, M.straw, -2.4, 0.42, 1.6, 0.55, 0.85, 0.55, Math.PI / 2, 0, 0.4);
    const sign = textSprite('CHICKENS', `hens ${PRICE.hen} · rooster ${PRICE.rooster} · chicks ${PRICE.chick}`, 4.6, 1.15);
    sign.position.set(0, 2.15, 2.75);
    g.add(sign);
    for (const sx of [-1.7, 1.7]) part(g, cylGeo, M.woodDark, sx, 0.95, 2.72, 0.07, 1.9, 0.07);
    penGroups.set(pen.id, g);
  }

  // Coop: plot stakes + sign until built, then house + run + gate.
  const coopGroup = new THREE.Group();
  coopGroup.position.set(COOP.x, heightAt(COOP.x, COOP.z), COOP.z);
  coopGroup.rotation.y = COOP.ry;
  group.add(coopGroup);
  const plotGroup = new THREE.Group();
  coopGroup.add(plotGroup);
  for (const [px, pz] of [[-4.5, -3.5], [4.5, -3.5], [-4.5, 3.5], [4.5, 3.5]]) {
    part(plotGroup, cylGeo, M.woodDark, px, 0.4, pz, 0.06, 0.8, 0.06);
  }
  part(plotGroup, boxGeo, M.straw, 0, 0.06, 0, 9.2, 0.1, 7.2);
  const plotSign = textSprite('COOP PLOT', `build: ${PRICE.coop} SOL + ${PRICE.coopCrop} crops`, 4.4, 1.1);
  plotSign.position.set(0, 1.9, 3.9);
  plotGroup.add(plotSign);
  for (const sx of [-1.6, 1.6]) part(plotGroup, cylGeo, M.woodDark, sx, 0.85, 3.88, 0.07, 1.7, 0.07);

  const builtGroup = new THREE.Group();
  coopGroup.add(builtGroup);
  // Raised coop house with roof, door, ramp and nest boxes.
  const coopHouse = new THREE.Group();
  coopHouse.position.set(-2.2, 0, -1.2);
  builtGroup.add(coopHouse);
  for (const [lx, lz] of [[-1.4, -1], [1.4, -1], [-1.4, 1], [1.4, 1]]) {
    part(coopHouse, cylGeo, M.woodDark, lx, 0.35, lz, 0.09, 0.7, 0.09);
  }
  part(coopHouse, boxGeo, M.wood, 0, 1.45, 0, 3.3, 1.5, 2.4);
  part(coopHouse, boxGeo, M.woodPale, 0, 1.45, 1.21, 3.0, 1.2, 0.05);
  const roofL = part(coopHouse, boxGeo, M.roof, -0.92, 2.5, 0, 2.1, 0.12, 2.9);
  roofL.rotation.z = 0.62;
  const roofR = part(coopHouse, boxGeo, M.roof, 0.92, 2.5, 0, 2.1, 0.12, 2.9);
  roofR.rotation.z = -0.62;
  part(coopHouse, boxGeo, M.woodDark, 0, 2.98, 0, 0.24, 0.16, 2.9);
  part(coopHouse, boxGeo, M.dark, 0.55, 1.25, 1.24, 0.85, 1.05, 0.06); // pop door
  const doorFlap = part(coopHouse, boxGeo, M.woodDark, 0.55, 1.25, 1.3, 0.95, 1.15, 0.07);
  const ramp = part(coopHouse, boxGeo, M.woodPale, 0.55, 0.42, 2.15, 0.8, 0.08, 2.1);
  ramp.rotation.x = 0.42;
  for (let i = 0; i < 4; i++) {
    part(coopHouse, boxGeo, M.woodDark, 0.55, 0.18 + i * 0.17, 2.95 - i * 0.42, 0.8, 0.05, 0.09);
  }
  for (let i = 0; i < 3; i++) { // nest boxes on the side, eggs inside
    const nx = -1.85;
    const nz = -0.8 + i * 0.8;
    part(coopHouse, boxGeo, M.woodPale, nx, 1.3, nz, 0.55, 0.7, 0.7);
    part(coopHouse, sphereGeo, M.dark, nx - 0.29, 1.35, nz, 0.05, 0.2, 0.2);
    part(coopHouse, sphereGeo, M.eggShell, nx - 0.3, 1.18, nz, 0.09, 0.11, 0.09);
  }
  const coopSign = textSprite('CHICKEN COOP', 'feed · water · close the gate at night', 4.2, 1.05);
  coopSign.position.set(0.6, 3.6, 1.6);
  builtGroup.add(coopSign);
  fenceRect(builtGroup, 9.4, 7.4, 1.05);
  // Swinging run gate on the east side; rotation shows open vs closed.
  const gatePivot = new THREE.Group();
  gatePivot.position.set(4.7, 0, 0.9);
  builtGroup.add(gatePivot);
  part(gatePivot, boxGeo, M.wood, 0, 0.55, -0.9, 0.06, 0.09, 1.8);
  part(gatePivot, boxGeo, M.wood, 0, 0.95, -0.9, 0.06, 0.09, 1.8);
  for (let i = 0; i < 4; i++) {
    part(gatePivot, cylGeo, M.woodDark, 0, 0.55, -0.25 - i * 0.45, 0.04, 1.05, 0.04);
  }
  const coopWater = trough(builtGroup, 3.4, -2.6, -0.3);
  part(builtGroup, boxGeo, M.woodDark, 3.2, 0.1, 2.4, 1.6, 0.2, 0.7); // feed tray
  eggCrate(builtGroup, -3.9, 2.7, 0.5);
  // Scattered feed dots (shown after feeding and in the yard staging).
  const feedDots = new THREE.Group();
  feedDots.position.set(COOP.x + 3.4, heightAt(COOP.x + 3.4, COOP.z + 3.2) + 0.05, COOP.z + 3.2);
  for (let i = 0; i < 16; i++) {
    const a = hash01(i * 7 + 3) * Math.PI * 2;
    const r = hash01(i * 13 + 5) * 1.7;
    part(feedDots, sphereGeo, M.feed, Math.cos(a) * r, 0, Math.sin(a) * r, 0.05, 0.035, 0.05);
  }
  feedDots.visible = false;
  group.add(feedDots);
  // Quest marker: golden ring + light pillar at the current target.
  const marker = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 28), M.marker);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.12;
  marker.add(ring);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.5, 7, 10, 1, true), M.markerPillar);
  pillar.position.y = 3.5;
  marker.add(pillar);
  marker.visible = false;
  group.add(marker);

  let stageMode = false;
  function refreshCoopVisual() {
    const built = section.coop.built || stageMode;
    builtGroup.visible = built;
    plotGroup.visible = !built;
    const closed = section.coop.closed && !stageMode;
    gatePivot.rotation.y = closed ? 0 : -1.9;
    doorFlap.visible = closed;
    coopWater.visible = section.coop.lastWaterDay === todayKey() || stageMode;
  }

  // ---- actors ----
  function makeActor(parts, x, z, home, opts = {}) {
    const actor = {
      parts, x, z, home,
      heading: hash01(Math.round(x * 10 + z)) * Math.PI * 2,
      tx: x, tz: z, timer: hash01(Math.round(z * 7 - x)) * 3,
      phase: hash01(Math.round(x * 3 + z * 11)) * 20,
      speed: opts.speed || 0.85,
      mode: opts.mode || 'wander', // wander | follow | stay | flee
      flap: 0, hop: 0, moving: 0,
      nameSprite: null,
    };
    parts.root.position.set(x, heightAt(x, z), z);
    group.add(parts.root);
    return actor;
  }
  const ambient = [];
  {
    let breedIdx = 0;
    for (const yard of AMBIENT_YARDS) {
      const total = yard.hens + yard.roosters;
      for (let i = 0; i < total; i++) {
        const rooster = i >= yard.hens;
        const a = hash01(yard.x + i * 31) * Math.PI * 2;
        const r = 1.5 + hash01(yard.z + i * 17) * (yard.r - 2.5);
        const parts = buildChicken(rooster ? 'rooster' : 'hen', BREEDS[breedIdx++ % BREEDS.length].id);
        ambient.push(makeActor(parts,
          yard.x + Math.cos(a) * r, yard.z + Math.sin(a) * r,
          { x: yard.x, z: yard.z, r: yard.r, village: yard.village },
          { speed: rooster ? 0.95 : 0.8 }));
      }
    }
  }
  const ambientAmberCount = ambient.filter((a) => a.home.village === 'amberfield').length;
  // Display birds inside each market pen (not part of the counting quiz).
  const penBirds = [];
  for (const pen of PENS) {
    const kinds = [['hen', 'leghorn'], ['hen', 'rhode'], ['chick', 'buff']];
    kinds.forEach(([kind, breed], i) => {
      const lx = -1.2 + i * 1.3;
      const lz = 0.6 - (i % 2) * 1.4;
      const wx = pen.x + lx * Math.cos(pen.ry) + lz * Math.sin(pen.ry);
      const wz = pen.z - lx * Math.sin(pen.ry) + lz * Math.cos(pen.ry);
      penBirds.push(makeActor(buildChicken(kind, breed), wx, wz,
        { x: pen.x, z: pen.z, r: 2.1 }, { speed: 0.55 }));
    });
  }
  // Player flock actors, rebuilt whenever the flock composition changes.
  let flockActors = [];
  let favouriteActor = null;
  function clearFlockActors() {
    for (const a of flockActors) group.remove(a.parts.root);
    flockActors = [];
    favouriteActor = null;
  }
  function syncFlockVisuals() {
    clearFlockActors();
    const fav = section.favourite;
    for (let i = 0; i < section.hens; i++) {
      const isFav = i === 0 && Boolean(fav.name);
      const breed = isFav ? fav.breed : BREEDS[(i + 2) % BREEDS.length].id;
      const a = makeActor(buildChicken('hen', breed, { decor: isFav }),
        COOP.x - 2 + hash01(i * 41) * 6, COOP.z - 1 + hash01(i * 23) * 5,
        { x: COOP.x + 0.6, z: COOP.z + 0.6, r: 3.6 }, { speed: 0.85 });
      a.isFavourite = isFav;
      if (isFav) {
        favouriteActor = a;
        a.parts.setDecor(fav.decor);
        a.nameSprite = textSprite(fav.name, '', 1.7, 0.42, '#fff3d6', 'rgba(42,28,18,0.85)');
        a.nameSprite.position.y = 1.35;
        a.parts.root.add(a.nameSprite);
      }
      flockActors.push(a);
    }
    if (section.rooster) {
      const a = makeActor(buildChicken('rooster', 'rhode'),
        COOP.x + 2.6, COOP.z - 2.2, { x: COOP.x + 0.6, z: COOP.z + 0.6, r: 3.8 },
        { speed: 0.95 });
      a.isRooster = true;
      flockActors.push(a);
    }
    section.chicks.forEach((chick, i) => {
      const grow = Math.min(1, 0.55 + chick.ageDays / CHICK_ADULT_DAYS * 0.45);
      const a = makeActor(buildChicken('chick', 'buff'),
        COOP.x + hash01(i * 53) * 5 - 1, COOP.z + 1.6 + hash01(i * 29) * 3,
        { x: COOP.x + 0.6, z: COOP.z + 0.8, r: 3.2 }, { speed: 1.05 });
      a.parts.root.scale.setScalar(grow);
      a.isChick = true;
      flockActors.push(a);
    });
  }
  syncFlockVisuals();
  refreshCoopVisual();

  // Quest / raid actors (hidden until needed).
  const prizeHen = makeActor(buildChicken('hen', 'buff'), COOP.x, COOP.z,
    { x: COOP.x, z: COOP.z, r: 2.5 }, { speed: 0.7 });
  prizeHen.parts.root.scale.setScalar(1.12);
  prizeHen.parts.root.visible = false;
  const lostChick = makeActor(buildChicken('chick', 'buff'), COOP.x, COOP.z,
    { x: COOP.x, z: COOP.z, r: 1.2 }, { speed: 0.6 });
  lostChick.parts.root.visible = false;
  const foxParts = buildFox();
  group.add(foxParts.root);
  const fox = {
    active: false, phase: 'sneak', x: 0, z: 0, heading: 0, timer: 0,
    alarmed: false, eagleWarned: false, phaseT: 0,
  };

  // ---- actor animation & movement ----
  let gatherT = 0; // seconds the flock gathers at scattered feed
  function poseActor(a, elapsed, dt) {
    const p = a.parts;
    const t = elapsed + a.phase;
    const moving = a.moving; // 0 idle/peck .. 1 walking
    // Peck cycle when standing still; head bobs forward while walking.
    const peckWave = Math.max(0, Math.sin(t * 2.6)) ** 3;
    const peck = (1 - moving) * peckWave;
    p.head.rotation.x = peck * 0.95 - moving * 0.12 + Math.sin(t * 7) * 0.05 * moving;
    p.head.position.z = (p.kind === 'chick' ? 0.36 : 0.36) + peck * 0.1;
    p.body.rotation.x = peck * 0.22 + moving * 0.06;
    p.body.rotation.z = Math.sin(t * (2 + moving * 6)) * (0.03 + moving * 0.07); // waddle
    p.body.position.y = Math.abs(Math.sin(t * (3 + moving * 7))) * (0.012 + moving * 0.035) + a.hop;
    p.tail.rotation.x = Math.sin(t * 3.1) * 0.08 - peck * 0.15;
    // Scratch hop: brief deterministic burst every ~9 s while idle.
    const scratchCycle = (t % 9);
    const scratching = moving < 0.2 && scratchCycle < 0.55 && p.kind !== 'chick';
    if (scratching) {
      const k = Math.sin(scratchCycle / 0.55 * Math.PI);
      a.hop = k * 0.09;
      p.legs[0].rotation.x = -k * 1.1;
      p.legs[1].rotation.x = k * 0.5;
    } else {
      a.hop = Math.max(0, a.hop - dt * 0.5);
      const swing = Math.sin(t * 9) * 0.55 * moving;
      p.legs[0].rotation.x = swing;
      p.legs[1].rotation.x = -swing;
    }
    // Wing flap while scattering or hopping after the player.
    a.flap = Math.max(0, a.flap - dt * 1.4);
    const flapAmt = a.flap > 0 ? Math.sin(elapsed * 26 + a.phase) * 0.85 * Math.min(1, a.flap) : 0;
    if (p.wings[0]) p.wings[0].rotation.z = -flapAmt;
    if (p.wings[1]) p.wings[1].rotation.z = flapAmt;
  }
  function moveActor(a, dt, tx, tz, speed) {
    const dx = tx - a.x;
    const dz = tz - a.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.15 || dt <= 0) { a.moving = Math.max(0, a.moving - dt * 4); return d; }
    const want = Math.atan2(dx, dz);
    let dh = want - a.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    a.heading += Math.max(-3.2 * dt, Math.min(3.2 * dt, dh));
    const stepLen = Math.min(d, speed * dt);
    a.x += Math.sin(a.heading) * stepLen;
    a.z += Math.cos(a.heading) * stepLen;
    a.moving = Math.min(1, a.moving + dt * 5);
    return d;
  }
  function placeActor(a) {
    a.parts.root.position.set(a.x, heightAt(a.x, a.z), a.z);
    a.parts.root.rotation.y = a.heading;
  }
  function wanderActor(a, dt, elapsed, player, playerSpeed) {
    // Scatter if the player runs close.
    const pd = dist2d(a.x, a.z, player.x, player.z);
    if (pd < 4.2 && playerSpeed > 4.4 && a.mode !== 'flee') {
      a.mode = 'flee';
      a.timer = 1.1;
      a.flap = 1;
      const away = Math.atan2(a.x - player.x, a.z - player.z);
      a.tx = a.home.x + Math.max(-a.home.r, Math.min(a.home.r,
        (a.x - a.home.x) + Math.sin(away) * 5));
      a.tz = a.home.z + Math.max(-a.home.r, Math.min(a.home.r,
        (a.z - a.home.z) + Math.cos(away) * 5));
    }
    if (a.mode === 'flee') {
      moveActor(a, dt, a.tx, a.tz, 3.1);
      a.timer -= dt;
      if (a.timer <= 0) { a.mode = 'wander'; a.timer = 0.5; }
    } else {
      a.timer -= dt;
      if (a.timer <= 0) {
        a.timer = 1.6 + hash01(Math.floor(elapsed * 2) + Math.round(a.phase * 10)) * 3.4;
        if (hash01(Math.floor(elapsed) + Math.round(a.phase * 7)) < 0.45) {
          a.tx = a.x; a.tz = a.z; // stay and peck a while
        } else {
          const ang = hash01(Math.floor(elapsed * 3) + Math.round(a.phase * 13)) * Math.PI * 2;
          const r = Math.sqrt(hash01(Math.floor(elapsed * 5) + Math.round(a.phase * 3))) * a.home.r;
          a.tx = a.home.x + Math.cos(ang) * r;
          a.tz = a.home.z + Math.sin(ang) * r;
        }
      }
      moveActor(a, dt, a.tx, a.tz, a.speed);
    }
    placeActor(a);
    poseActor(a, elapsed, dt);
  }

  // ---- economy actions (return a panel message) ----
  function flockSummary() {
    const bits = [`${section.hens} hen${section.hens === 1 ? '' : 's'}`];
    if (section.rooster) bits.push('1 rooster');
    if (section.chicks.length) bits.push(`${section.chicks.length} chick${section.chicks.length === 1 ? '' : 's'}`);
    return bits.join(', ');
  }
  function buyBird(kind) {
    if (ctx.shot) return 'Buying is disabled in screenshot mode.';
    if (flockTotal() >= FLOCK_CAP) {
      return `Your flock is full (${FLOCK_CAP} birds). The coop run cannot hold more.`;
    }
    if (kind === 'rooster' && section.rooster) return 'You already have a rooster — one is plenty.';
    const price = PRICE[kind];
    if (!spendSol(price, `a ${kind}`)) {
      return `Not enough SOL — a ${kind} costs ${price} SOL and you carry ${solCarried()} SOL.`;
    }
    if (kind === 'hen') section.hens += 1;
    else if (kind === 'rooster') section.rooster = true;
    else section.chicks.push({ ageDays: 0, born: todayOrdinal() });
    syncFlockVisuals();
    persist();
    const home = section.coop.built
      ? 'It settles into your coop run at the Meridian homestead.'
      : 'It waits in your homestead yard — build the coop so hens can lay.';
    const msg = `Bought a ${kind} for ${price} SOL. Flock: ${flockSummary()}. ${home}`;
    say(msg, 5200);
    return msg;
  }
  function buildCoop() {
    if (ctx.shot) return 'Building is disabled in screenshot mode.';
    if (section.coop.built) return 'Your coop is already built.';
    if (clampInt(store.goods.crop) < PRICE.coopCrop) {
      return `The coop needs ${PRICE.coopCrop} crops for bedding and feed stores — ` +
        `you carry ${clampInt(store.goods.crop)}. Grow or buy crops first.`;
    }
    if (!spendSol(PRICE.coop, 'the chicken coop')) {
      return `Not enough SOL — the coop costs ${PRICE.coop} SOL and you carry ${solCarried()} SOL.`;
    }
    store.goods.crop = clampInt(store.goods.crop) - PRICE.coopCrop;
    section.coop.built = true;
    section.coop.closed = false;
    section.coop.builtDay = todayOrdinal(); // first night is raid-free grace
    section.coop.openSince = todayOrdinal() * 24 + (calendar.hour || 0);
    refreshCoopVisual();
    persist();
    gainXp(10);
    const msg = `Coop built at your Meridian homestead for ${PRICE.coop} SOL + ${PRICE.coopCrop} crops. ` +
      'Feed and water the hens each day, gather eggs each morning, and close the gate at night.';
    say(msg, 7000);
    return msg;
  }
  function sellAll(kind) {
    if (ctx.shot) return 'Selling is disabled in screenshot mode.';
    const n = kind === 'egg' ? eggs() : feathers();
    if (!n) return kind === 'egg' ? 'No eggs to sell yet.' : 'No feathers to sell yet.';
    const total = n * SELL[kind];
    store.goods[kind === 'egg' ? 'eggs' : 'feathers'] = 0;
    syncGoods();
    addSol(total);
    persist();
    const msg = `Sold ${n} ${kind}${n === 1 ? '' : 's'} for ${total} SOL (${SELL[kind]} SOL each).`;
    say(msg, 4200);
    return msg;
  }
  function cookOmelette() {
    if (ctx.shot) return 'Cooking is disabled in screenshot mode.';
    if (eggs() < 3) return `An omelette needs 3 eggs — you carry ${eggs()}.`;
    store.goods.eggs = eggs() - 3;
    syncGoods();
    if (typeof ctx.heal === 'function') ctx.heal(25);
    else if (ctx.state) ctx.state.hp = Math.min(100, (ctx.state.hp || 0) + 25);
    if (ctx.state) ctx.state.stamina = Math.min(100, (ctx.state.stamina || 0) + 40);
    gainXp(3);
    persist();
    const msg = 'Farm omelette eaten: +25 HP, +40 stamina.';
    say(msg, 4200);
    return msg;
  }
  function bakeCake(eatIt) {
    if (ctx.shot) return 'Cooking is disabled in screenshot mode.';
    if (eggs() < 4 || clampInt(store.goods.crop) < 1) {
      return `A cake needs 4 eggs + 1 crop — you carry ${eggs()} eggs and ${clampInt(store.goods.crop)} crops.`;
    }
    store.goods.eggs = eggs() - 4;
    store.goods.crop = clampInt(store.goods.crop) - 1;
    syncGoods();
    gainXp(3);
    let msg;
    if (eatIt) {
      if (typeof ctx.heal === 'function') ctx.heal(40);
      else if (ctx.state) ctx.state.hp = Math.min(100, (ctx.state.hp || 0) + 40);
      msg = 'Golden sponge cake eaten: +40 HP.';
    } else {
      addSol(SELL.cake);
      msg = `Golden sponge cake sold for ${SELL.cake} SOL.`;
    }
    persist();
    say(msg, 4200);
    return msg;
  }
  function scatterFeed() {
    if (ctx.shot) return 'Feeding is disabled in screenshot mode.';
    if (!flockTotal()) return 'No flock to feed yet — buy a hen first.';
    if (section.coop.lastFeedDay === todayKey()) {
      return 'The hens were already fed today. Scatter more feed tomorrow.';
    }
    if (clampInt(store.goods.crop) < 1) {
      return 'Scattering feed uses 1 crop — you carry none. Buy or grow crops first.';
    }
    store.goods.crop = clampInt(store.goods.crop) - 1;
    section.coop.lastFeedDay = todayKey();
    gatherT = 20;
    feedDots.visible = true;
    persist();
    const msg = 'Feed scattered (1 crop). The flock comes running — fed for today.';
    say(msg, 4200);
    return msg;
  }
  function fillWater() {
    if (ctx.shot) return 'Unavailable in screenshot mode.';
    if (section.coop.lastWaterDay === todayKey()) return 'The trough is already full today.';
    section.coop.lastWaterDay = todayKey();
    refreshCoopVisual();
    persist();
    const msg = 'Water trough filled for today.';
    say(msg, 3600);
    return msg;
  }
  function toggleCoop() {
    if (ctx.shot) return 'Unavailable in screenshot mode.';
    if (!section.coop.built) return 'Build the coop first — there is no gate to close yet.';
    section.coop.closed = !section.coop.closed;
    if (!section.coop.closed) {
      section.coop.openSince = todayOrdinal() * 24 + (calendar.hour || 0);
    }
    refreshCoopVisual();
    persist();
    const msg = section.coop.closed
      ? 'Coop gate closed for the night. Foxes cannot reach the hens.'
      : 'Coop gate opened. The hens can range the run — remember to close it at night.';
    say(msg, 4600);
    return msg;
  }
  function setFavourite(name, breedId) {
    if (ctx.shot) return 'Unavailable in screenshot mode.';
    if (section.hens < 1) return 'Buy a hen first, then choose your favourite.';
    const clean = cleanName(name);
    if (!clean) return 'Give your favourite hen a name first.';
    section.favourite.name = clean;
    section.favourite.breed = breedById(breedId).id;
    syncFlockVisuals();
    persist();
    const msg = `${clean} the ${breedById(breedId).label} is now your favourite hen. ` +
      'She will follow you around the homestead and Meridian Vale.';
    say(msg, 5600);
    return msg;
  }
  function buyOrEquipDecor(id) {
    if (ctx.shot) return 'Unavailable in screenshot mode.';
    const decor = DECORS.find((d) => d.id === id);
    if (!decor) return '';
    if (!section.favourite.name) return 'Choose a favourite hen first — decor is made for her.';
    if (!section.favourite.decorOwned.includes(id)) {
      if (!spendSol(PRICE.decor, `a ${decor.label.toLowerCase()}`)) {
        return `Not enough SOL — the ${decor.label.toLowerCase()} costs ${PRICE.decor} SOL ` +
          `and you carry ${solCarried()} SOL.`;
      }
      section.favourite.decorOwned.push(id);
    }
    section.favourite.decor = section.favourite.decor === id ? '' : id;
    if (favouriteActor) favouriteActor.parts.setDecor(section.favourite.decor);
    persist();
    const msg = section.favourite.decor
      ? `${section.favourite.name} now wears her ${decor.label.toLowerCase()}.`
      : `${section.favourite.name}'s ${decor.label.toLowerCase()} is put away.`;
    say(msg, 4200);
    return msg;
  }

  // ---- side quests ----
  const penById = (id) => PENS.find((p) => p.id === id) || PENS[0];
  function questDef(id) { return QUEST_DEFS.find((q) => q.id === id); }
  function questObjectiveText(q) {
    if (!q) return '';
    if (q.id === 'escaped') {
      return q.stage === 0
        ? `Escaped prize hen — follow the golden marker and press E to catch her (${questDef(q.id).reward} SOL)`
        : `Carry the prize hen back to the ${penById(q.from).village} chicken pen (${questDef(q.id).reward} SOL)`;
    }
    if (q.id === 'eggs') {
      return `Egg delivery — take 6 eggs to the ${penById(q.to).village} chicken pen ` +
        `(you carry ${eggs()}) · ${questDef(q.id).reward} SOL`;
    }
    if (q.id === 'counting') {
      return `Festival chicken-counting — count the free-ranging chickens in the Amberfield yard, ` +
        `then answer at a chicken pen (${questDef(q.id).reward} SOL)`;
    }
    return `Lost chick — search the clue points around your coop yard (${questDef(q.id).reward} SOL)`;
  }
  function refreshQuestVisuals() {
    const q = section.quest;
    prizeHen.parts.root.visible = Boolean(q && q.id === 'escaped' && q.stage === 0);
    lostChick.parts.root.visible = Boolean(q && q.id === 'lostchick');
    if (q && q.id === 'escaped' && q.stage === 0) {
      prizeHen.x = q.x; prizeHen.z = q.z;
      prizeHen.home = { x: q.x, z: q.z, r: 2.5 };
      placeActor(prizeHen);
    }
    if (q && q.id === 'lostchick') {
      const [cx, cz] = CLUE_POINTS[q.trueClue];
      lostChick.x = cx; lostChick.z = cz;
      lostChick.home = { x: cx, z: cz, r: 1.2 };
      placeActor(lostChick);
    }
    let target = null;
    if (q) {
      if (q.id === 'escaped') {
        target = q.stage === 0 ? { x: q.x, z: q.z } : penById(q.from);
      } else if (q.id === 'eggs') target = penById(q.to);
      else if (q.id === 'lostchick') {
        const [cx, cz] = CLUE_POINTS[Math.min(q.stage, CLUE_POINTS.length - 1)];
        target = { x: cx, z: cz };
      }
    }
    marker.visible = Boolean(target) && !stageMode;
    if (target) marker.position.set(target.x, heightAt(target.x, target.z), target.z);
  }
  function completeQuest(msg) {
    const q = section.quest;
    if (!q) return msg;
    const def = questDef(q.id);
    const idx = QUEST_DEFS.findIndex((d) => d.id === q.id);
    section.quest = null;
    section.questNext = (idx + 1) % QUEST_DEFS.length;
    addSol(def.reward);
    gainXp(8);
    refreshQuestVisuals();
    persist();
    const full = `${msg} +${def.reward} SOL.`;
    say(full, 6000);
    objective(full, 6000);
    return full;
  }
  function acceptQuest(fromPenId) {
    if (ctx.shot) return 'Quests are disabled in screenshot mode.';
    if (section.quest) return `Finish "${questDef(section.quest.id).title}" first — one job at a time.`;
    const def = QUEST_DEFS[section.questNext];
    const from = penById(fromPenId);
    const other = PENS.find((p) => p.id !== from.id);
    const q = { id: def.id, stage: 0, from: from.id, to: other.id, x: COOP.x, z: COOP.z, trueClue: 0 };
    if (def.id === 'escaped') {
      // Deterministic escape point a short walk from the accepting pen.
      const ang = hash01(todayOrdinal() * 3 + (from.id === 'buffalo' ? 7 : 1)) * Math.PI * 2;
      q.x = Math.round(from.x + Math.cos(ang) * 34);
      q.z = Math.round(from.z + Math.sin(ang) * 34);
    }
    if (def.id === 'lostchick') {
      q.trueClue = Math.floor(hash01(todayOrdinal() * 5 + 2) * CLUE_POINTS.length);
    }
    section.quest = q;
    refreshQuestVisuals();
    persist();
    const text = questObjectiveText(q);
    say(`${def.title}: ${text}`, 8000);
    objective(text, 14000);
    return `${def.title} accepted. ${text}`;
  }
  function abandonQuest() {
    if (!section.quest) return 'No active chicken quest.';
    const title = questDef(section.quest.id).title;
    section.quest = null;
    refreshQuestVisuals();
    persist();
    return `"${title}" set aside. The pen keeper will offer it again.`;
  }
  function answerCounting(value) {
    const q = section.quest;
    if (!q || q.id !== 'counting') return 'No counting job is active.';
    if (value === ambientAmberCount) {
      return completeQuest(
        `Correct — ${ambientAmberCount} free-ranging chickens (hens and the rooster) ` +
        'peck around the Amberfield yard. The festival judge pays up.');
    }
    return 'Not quite. Count again in the Amberfield yard — every free-ranging hen ' +
      'and the rooster, but not the birds inside the market pen.';
  }
  refreshQuestVisuals();

  // ---- panel ----
  let panelContext = { kind: 'pen', id: 'amberfield' };
  let panelBody = null;
  let panelMessage = '';
  let selectedBreed = section.favourite.breed;
  function careLine() {
    const fed = section.coop.lastFeedDay === todayKey();
    const watered = section.coop.lastWaterDay === todayKey();
    return `Fed today: <b>${fed ? 'yes' : 'no'}</b> · Watered today: <b>${watered ? 'yes' : 'no'}</b> · ` +
      `Coop: <b>${section.coop.built ? (section.coop.closed ? 'built, gate closed' : 'built, gate open') : 'not built'}</b>`;
  }
  function questHtml() {
    const q = section.quest;
    if (!q) {
      const def = QUEST_DEFS[section.questNext];
      const desc = {
        escaped: 'A prize hen slipped her pen. Follow the golden marker, catch her with E, and carry her back.',
        eggs: 'The other village pen needs 6 eggs. Gather them from your coop and deliver them in person.',
        counting: 'The festival judge needs an honest count of the free-ranging chickens in the Amberfield yard (pen birds do not count).',
        lostchick: 'A chick wandered from your coop yard. Search the marked clue points around the homestead.',
      }[def.id];
      return `<h3>Pen work</h3><div class="card"><b>${esc(def.title)}</b> — ${def.reward} SOL` +
        `<div class="muted">${esc(desc)}</div></div>` +
        (panelContext.kind === 'pen'
          ? `<button data-act="quest-accept">Take this job</button>`
          : '<p class="muted">Visit a market chicken pen in Amberfield or Buffalo Bend to take pen work.</p>');
    }
    let extra = '';
    if (q.id === 'counting') {
      const choices = [ambientAmberCount - 2, ambientAmberCount, ambientAmberCount + 2];
      const rot = todayOrdinal() % 3;
      const ordered = choices.slice(rot).concat(choices.slice(0, rot));
      extra = '<p>How many free-ranging chickens peck around the Amberfield yard?</p>' +
        ordered.map((n) => `<button data-act="quiz" data-id="${n}">${n} chickens</button>`).join('');
    }
    if (q.id === 'eggs' && panelContext.kind === 'pen' && panelContext.id === q.to) {
      extra = `<button data-act="quest-deliver"${eggs() >= 6 ? '' : ' disabled'}>` +
        `Deliver 6 eggs (${eggs()} carried)</button>`;
    }
    return `<h3>Pen work — active</h3><div class="card"><b>${esc(questDef(q.id).title)}</b> — ${questDef(q.id).reward} SOL` +
      `<div class="muted">${esc(questObjectiveText(q))}</div></div>${extra}` +
      `<button data-act="quest-abandon" class="ghost">Set this job aside</button>`;
  }
  function panelHtml() {
    const fav = section.favourite;
    const dis = ctx.shot ? ' disabled' : '';
    const head = panelMessage
      ? `<div class="card"><span class="gold">${esc(panelMessage)}</span></div>` : '';
    const chickAges = section.chicks.length
      ? ` <span class="muted">(ages ${section.chicks.map((c) => `${c.ageDays}d`).join(', ')}; ` +
        `adult hens at ${CHICK_ADULT_DAYS} days)</span>` : '';
    const breedButtons = BREEDS.map((b) =>
      `<button data-act="fav-breed" data-id="${b.id}" class="${selectedBreed === b.id ? '' : 'ghost'}">${esc(b.label)}</button>`).join('');
    const nameButtons = SUGGESTED_NAMES.map((n) =>
      `<button data-act="fav-name" data-id="${esc(n)}" class="ghost">${esc(n)}</button>`).join('');
    const decorButtons = DECORS.map((d) => {
      const owned = fav.decorOwned.includes(d.id);
      const worn = fav.decor === d.id;
      return `<button data-act="decor" data-id="${d.id}"${dis}>${esc(d.label)} — ` +
        `${worn ? 'worn (tap to remove)' : owned ? 'owned, wear it' : `${PRICE.decor} SOL`}</button>`;
    }).join('');
    return head +
      `<div class="card"><span class="gold">Flock: ${esc(flockSummary())}</span>${chickAges}` +
      `<div class="muted">${esc(calendar.label || todayKey())} · ${solCarried()} SOL · ` +
      `eggs <b>${eggs()}</b> · feathers <b>${feathers()}</b> · crops <b>${clampInt(store.goods.crop)}</b></div>` +
      `<div class="muted">${careLine()}</div></div>` +
      `<p class="muted">Slow, honest money: hens lay one egg each on a cared-for morning ` +
      `(half, rounded, if unfed or unwatered the day before). Eggs sell for ${SELL.egg} SOL, ` +
      `feathers for ${SELL.feather} SOL. Close the coop gate at night — foxes test open runs.</p>` +
      `<h3>Buy birds (flock cap ${FLOCK_CAP}, now ${flockTotal()})</h3>` +
      `<button data-act="buy-hen"${dis}>Buy a hen — ${PRICE.hen} SOL</button>` +
      `<button data-act="buy-rooster"${dis || section.rooster ? ' disabled' : ''}>` +
      `${section.rooster ? 'Rooster owned' : `Buy a rooster — ${PRICE.rooster} SOL`}</button>` +
      `<button data-act="buy-chick"${dis}>Buy a chick — ${PRICE.chick} SOL</button>` +
      `<p class="muted">A rooster crows at dawn and keeps the hens calm. Chicks grow into hens ` +
      `after ${CHICK_ADULT_DAYS} days. Birds live at your Meridian homestead yard.</p>` +
      `<h3>Coop at the Meridian homestead</h3>` +
      (section.coop.built
        ? `<button data-act="coop-toggle"${dis}>${section.coop.closed ? 'Open the coop gate' : 'Close the coop gate for the night'}</button>`
        : `<button data-act="build-coop"${dis}>Build the coop — ${PRICE.coop} SOL + ${PRICE.coopCrop} crops</button>` +
          '<p class="muted">Hens only lay in nest boxes, so the coop comes before egg money. ' +
          'The plot is marked south-west of your house.</p>') +
      `<button data-act="feed"${dis}>Scatter feed — 1 crop (fed today)</button>` +
      `<button data-act="water"${dis}>Fill the water trough — free</button>` +
      `<h3>Sell &amp; cook</h3>` +
      `<button data-act="sell-eggs"${dis || !eggs() ? ' disabled' : ''}>Sell all eggs — ${eggs() * SELL.egg} SOL</button>` +
      `<button data-act="sell-feathers"${dis || !feathers() ? ' disabled' : ''}>Sell all feathers — ${feathers() * SELL.feather} SOL</button>` +
      `<button data-act="omelette"${dis || eggs() < 3 ? ' disabled' : ''}>Cook omelette — 3 eggs (+25 HP, +40 stamina)</button>` +
      `<button data-act="cake-sell"${dis || eggs() < 4 || clampInt(store.goods.crop) < 1 ? ' disabled' : ''}>Bake &amp; sell cake — 4 eggs + 1 crop (${SELL.cake} SOL)</button>` +
      `<button data-act="cake-eat"${dis || eggs() < 4 || clampInt(store.goods.crop) < 1 ? ' disabled' : ''}>Bake &amp; eat cake — 4 eggs + 1 crop (+40 HP)</button>` +
      `<h3>Favourite hen</h3>` +
      (fav.name
        ? `<p><b>${esc(fav.name)}</b> the ${esc(breedById(fav.breed).label)} follows you around ` +
          `the homestead and Meridian Vale${fav.decor ? `, wearing her ${esc(DECORS.find((d) => d.id === fav.decor).label.toLowerCase())}` : ''}. ` +
          `A fox will never take her.</p>`
        : '<p class="muted">Name one hen as your favourite. She follows you near home, ' +
          'wears decor, and a fox will never take her.</p>') +
      `<p><input type="text" id="chick-name" maxlength="16" placeholder="Her name" value="${esc(fav.name)}"></p>` +
      `<div>${nameButtons}</div><div style="margin-top:6px">${breedButtons}</div>` +
      `<div style="margin-top:6px"><button data-act="fav-set"${dis}>Make her my favourite</button></div>` +
      `<div style="margin-top:6px">${decorButtons}</div>` +
      questHtml();
  }
  function rerenderPanel(keepName = true) {
    if (!panelBody || !ctx.ui || (ctx.ui.isOpen && !ctx.ui.isOpen())) return;
    const input = keepName && panelBody.querySelector
      ? panelBody.querySelector('#chick-name') : null;
    const typed = input ? input.value : null;
    panelBody.innerHTML = panelHtml();
    if (typed !== null) {
      const next = panelBody.querySelector('#chick-name');
      if (next) next.value = typed;
    }
  }
  function openPanel(context) {
    if (!ctx.ui || typeof ctx.ui.open !== 'function') return;
    panelContext = context;
    panelMessage = '';
    selectedBreed = section.favourite.breed;
    const title = context.kind === 'pen'
      ? `${penById(context.id).village} Chicken Pen`
      : section.coop.built ? 'Your Chicken Coop' : 'Coop Plot — Meridian Homestead';
    ctx.ui.open(title, panelHtml(), (body) => {
      panelBody = body;
      body.addEventListener('click', (ev) => {
        const btn = ev.target && ev.target.closest
          ? ev.target.closest('button[data-act]') : null;
        if (!btn || btn.disabled) return;
        const act = btn.dataset.act;
        const id = btn.dataset.id;
        if (act === 'fav-name') {
          const input = body.querySelector('#chick-name');
          if (input) input.value = id;
          return;
        }
        if (act === 'fav-breed') { selectedBreed = id; rerenderPanel(); return; }
        if (act === 'buy-hen') panelMessage = buyBird('hen');
        else if (act === 'buy-rooster') panelMessage = buyBird('rooster');
        else if (act === 'buy-chick') panelMessage = buyBird('chick');
        else if (act === 'build-coop') panelMessage = buildCoop();
        else if (act === 'coop-toggle') panelMessage = toggleCoop();
        else if (act === 'feed') panelMessage = scatterFeed();
        else if (act === 'water') panelMessage = fillWater();
        else if (act === 'sell-eggs') panelMessage = sellAll('egg');
        else if (act === 'sell-feathers') panelMessage = sellAll('feather');
        else if (act === 'omelette') panelMessage = cookOmelette();
        else if (act === 'cake-sell') panelMessage = bakeCake(false);
        else if (act === 'cake-eat') panelMessage = bakeCake(true);
        else if (act === 'fav-set') {
          const input = body.querySelector('#chick-name');
          panelMessage = setFavourite(input ? input.value : '', selectedBreed);
          rerenderPanel(false);
          return;
        } else if (act === 'decor') panelMessage = buyOrEquipDecor(id);
        else if (act === 'quest-accept') {
          panelMessage = acceptQuest(panelContext.kind === 'pen' ? panelContext.id : 'amberfield');
        } else if (act === 'quest-abandon') panelMessage = abandonQuest();
        else if (act === 'quiz') panelMessage = answerCounting(Number(id));
        else if (act === 'quest-deliver') panelMessage = deliverEggs();
        else return;
        rerenderPanel();
      });
    });
  }
  function deliverEggs() {
    const q = section.quest;
    if (!q || q.id !== 'eggs') return 'No egg delivery is active.';
    if (eggs() < 6) return `The ${penById(q.to).village} pen needs 6 eggs — you carry ${eggs()}.`;
    store.goods.eggs = eggs() - 6;
    syncGoods();
    return completeQuest(`Six eggs delivered to the ${penById(q.to).village} chicken pen, ` +
      'not one cracked. The keeper nods approval.');
  }

  // ---- day rollover: eggs, feathers, chick growth, overnight raid ----
  function raidEligible(nightOrdinal) {
    // Deterministic by date; never on the night the coop was built.
    return nightOrdinal > section.coop.builtDay &&
      hash01(nightOrdinal * 7 + 11) * 100 < RAID_CHANCE;
  }
  function loseHenToFox() {
    if (section.hens <= favouriteCount()) return false;
    section.hens -= 1;
    syncFlockVisuals();
    return true;
  }
  function resolveOvernightRaid(nightOrdinal, nightKey) {
    // Only when the coop stood open through that night (openSince stamp
    // is ordinal*24+hour; nightfall taken as 21:00 of the night date).
    if (!section.coop.built || section.coop.closed || !flockTotal()) return '';
    if (section.coop.lastRaidNight === nightKey) return '';
    if (!raidEligible(nightOrdinal)) return '';
    if (section.coop.openSince > nightOrdinal * 24 + 21) return '';
    section.coop.lastRaidNight = nightKey;
    if (partnerTamed('dog')) {
      return 'Morning report: your dog barked a fox away from the open coop in the night. ' +
        'Every hen is accounted for — close the gate tonight all the same.';
    }
    if (loseHenToFox()) {
      return 'Morning report: a fox slipped into the open coop in the night and one hen is gone. ' +
        (section.favourite.name ? `${section.favourite.name} is safe. ` : '') +
        'Close the coop gate before dark.';
    }
    return 'Morning report: fox tracks circle the open coop, but ' +
      (section.favourite.name ? `${section.favourite.name} hid in the nest box` : 'the flock hid') +
      ' and no bird was taken. Close the gate tonight.';
  }
  function processDayRollover() {
    const lastOrd = parseKey(section.coop.lastEggDay);
    const todayOrd = todayOrdinal();
    if (lastOrd === null) { section.coop.lastEggDay = todayKey(); return; }
    if (todayOrd <= lastOrd) return;
    const days = Math.min(todayOrd - lastOrd, 3); // cap catch-up, no windfalls
    let eggsGained = 0;
    let feathersGained = 0;
    let report = '';
    for (let i = 0; i < days; i++) {
      const dayOrd = lastOrd + i; // the day that just ended
      if (section.coop.built && section.hens > 0) {
        const fedOrd = parseKey(section.coop.lastFeedDay);
        const waterOrd = parseKey(section.coop.lastWaterDay);
        const fullCare = i === 0 && fedOrd === dayOrd && waterOrd === dayOrd;
        eggsGained += fullCare ? section.hens : Math.round(section.hens / 2);
        feathersGained += Math.floor(hash01(dayOrd * 13 + 4) * 3); // 0..2
      }
      // Overnight raid for the night beginning on dayOrd, resolved only
      // once morning has actually arrived (not at the midnight tick).
      const hour = calendar.hour || 0;
      if (i === days - 1 && todayOrd === lastOrd + days && hour >= 5) {
        const nightKey = section.coop.lastEggDay && i === 0
          ? section.coop.lastEggDay : null;
        if (nightKey) report = resolveOvernightRaid(dayOrd, nightKey);
      }
    }
    section.coop.lastEggDay = todayKey();
    if (eggsGained || feathersGained) {
      store.goods.eggs = eggs() + eggsGained;
      store.goods.feathers = feathers() + feathersGained;
      syncGoods();
    }
    // Chick growth by calendar date; adults join the hens.
    let grown = 0;
    section.chicks = section.chicks.filter((chick) => {
      chick.ageDays = Math.max(0, todayOrd - chick.born);
      if (chick.ageDays >= CHICK_ADULT_DAYS) { grown += 1; return false; }
      return true;
    });
    if (grown) {
      section.hens = Math.min(FLOCK_CAP, section.hens + grown);
      syncFlockVisuals();
    } else if (section.chicks.length) {
      syncFlockVisuals(); // refresh chick sizes
    }
    refreshCoopVisual();
    persist();
    const bits = [];
    if (eggsGained) bits.push(`+${eggsGained} egg${eggsGained === 1 ? '' : 's'} in the nest boxes`);
    if (feathersGained) bits.push(`+${feathersGained} feather${feathersGained === 1 ? '' : 's'} gathered`);
    if (grown) bits.push(`${grown} chick${grown === 1 ? ' has' : 's have'} grown into ${grown === 1 ? 'a hen' : 'hens'}`);
    if (bits.length) say(`Morning at the coop: ${bits.join(', ')}.`, 6500);
    if (report) {
      if ((calendar.hour || 0) >= 6) say(report, 9000);
      else section.pendingReport = report;
    }
  }

  // ---- live fox raid ----
  function nightInfo() {
    const hour = calendar.hour || 0;
    if (hour >= 21) return { night: true, ordinal: todayOrdinal(), key: todayKey() };
    if (hour < 5) {
      const ord = todayOrdinal() - 1;
      const d = new Date(ord * 86400000);
      return {
        night: true, ordinal: ord,
        key: `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`,
      };
    }
    return { night: false, ordinal: todayOrdinal(), key: todayKey() };
  }
  function startFox(night) {
    const ang = hash01(night.ordinal * 17 + 6) * Math.PI * 2;
    fox.x = COOP.x + Math.cos(ang) * 27;
    fox.z = COOP.z + Math.sin(ang) * 27;
    fox.heading = Math.atan2(COOP.x - fox.x, COOP.z - fox.z);
    fox.active = true;
    fox.phase = 'sneak';
    fox.timer = 50;
    fox.alarmed = false;
    fox.eagleWarned = false;
    foxParts.root.visible = true;
    section.coop.lastRaidNight = night.key;
    persist();
    if (partnerTamed('eagle')) {
      fox.eagleWarned = true;
      say('Your eagle screams a warning from the dark — a fox is circling the coop!', 6500);
      objective('Fox at the coop — get close to scare it off, or trust your partners', 12000);
    }
  }
  function endFox(message) {
    fox.active = false;
    foxParts.root.visible = false;
    if (message) say(message, 7000);
    persist();
  }
  function stepFox(dt, elapsed, player) {
    if (!fox.active) return;
    const fake = { parts: foxParts, x: fox.x, z: fox.z, heading: fox.heading, moving: 1, phase: 3, flap: 0, hop: 0 };
    const playerDist = dist2d(player.x, player.z, fox.x, fox.z);
    if (fox.phase === 'sneak') {
      const coopDist = dist2d(fox.x, fox.z, COOP.x, COOP.z);
      if (partnerTamed('dog') && !fox.alarmed && coopDist < 17) {
        fox.alarmed = true;
        fox.timer = Math.min(fox.timer, 20);
        say('Your dog erupts in barking at the coop — a fox is testing the open gate!', 6500);
        objective('Fox at the coop — your dog is holding it off; get close to send it running', 12000);
      }
      if (playerDist < 12) {
        fox.phase = 'flee';
        say('The fox bolts into the dark, empty-pawed. The hens settle, ruffled but safe.', 6000);
      } else if (coopDist > 4.5) {
        moveActor(fake, dt, COOP.x, COOP.z, fox.alarmed ? 0.25 : 1.05);
      } else {
        fake.moving = 0.25; // nosing at the run fence
        fake.heading += Math.sin(elapsed * 0.7) * dt * 0.6;
      }
      fox.timer -= dt;
      if (fox.phase === 'sneak' && fox.timer <= 0) {
        if (fox.alarmed) {
          fox.phase = 'flee';
          say('Your dog\'s barking finally sends the fox slinking away. Every hen is safe.', 6500);
        } else if (dist2d(player.x, player.z, COOP.x, COOP.z) > 40 && loseHenToFox()) {
          fox.phase = 'flee';
          section.pendingReport = 'Morning report: a fox slipped into the open coop in the night ' +
            'and one hen is gone. ' +
            (section.favourite.name ? `${section.favourite.name} is safe. ` : '') +
            'Close the coop gate before dark.';
          persist();
        } else {
          fox.phase = 'flee';
          say('The fox gives up and melts into the dark. ' +
            (section.favourite.name && section.hens <= favouriteCount()
              ? `${section.favourite.name} hid in the nest box — no bird taken.`
              : 'No bird taken — but close the gate tonight.'), 6500);
        }
      }
    } else { // flee
      const away = Math.atan2(fox.x - COOP.x, fox.z - COOP.z);
      moveActor(fake, dt, fox.x + Math.sin(away) * 30, fox.z + Math.cos(away) * 30, 4.2);
      if (dist2d(fox.x, fox.z, COOP.x, COOP.z) > 46) {
        fox.x = fake.x; fox.z = fake.z; fox.heading = fake.heading;
        endFox('');
        return;
      }
    }
    fox.x = fake.x; fox.z = fake.z; fox.heading = fake.heading;
    foxParts.root.position.set(fox.x, heightAt(fox.x, fox.z), fox.z);
    foxParts.root.rotation.y = fox.heading;
    foxParts.body.position.y = Math.abs(Math.sin(elapsed * 8)) * 0.04;
    foxParts.tail.rotation.y = Math.sin(elapsed * 2.4) * 0.25;
    foxParts.head.rotation.x = fox.phase === 'sneak' ? 0.35 : 0; // low, sneaking
    const swing = Math.sin(elapsed * 10) * 0.5 * fake.moving;
    foxParts.legs[0].rotation.x = swing;
    foxParts.legs[3].rotation.x = swing;
    foxParts.legs[1].rotation.x = -swing;
    foxParts.legs[2].rotation.x = -swing;
  }

  // ---- main step ----
  let checkT = 0;
  let prevPlayer = null;
  let playerSpeed = 0;
  function step(dt, elapsed, input) {
    const player = playerPos();
    if (prevPlayer && dt > 0) {
      const moved = dist2d(player.x, player.z, prevPlayer.x, prevPlayer.z);
      const speed = moved > 20 ? 0 : moved / dt; // ignore teleports
      playerSpeed = playerSpeed * 0.7 + speed * 0.3;
    }
    prevPlayer = { x: player.x, z: player.z };
    if (input && input.boost && (input.forward || input.strafe)) {
      playerSpeed = Math.max(playerSpeed, 5);
    }
    gatherT = Math.max(0, gatherT - dt);
    if (gatherT <= 0 && !stageMode) feedDots.visible = false;
    if (marker.visible) {
      const s = 1 + Math.sin(elapsed * 3.2) * 0.12;
      ring.scale.set(s, s, 1);
    }

    // Ambient + pen birds: animate only within 160 m of the player.
    for (const list of [ambient, penBirds]) {
      for (const a of list) {
        const near = dist2d(a.x, a.z, player.x, player.z) < 160;
        a.parts.root.visible = near;
        if (!near) continue;
        if (stageMode || dt <= 0) { placeActor(a); poseActor(a, elapsed, 0); }
        else wanderActor(a, dt, elapsed, player, playerSpeed);
      }
    }
    // Player flock at the coop; favourite follows near home.
    const nearHome = dist2d(player.x, player.z, HOUSE.x, HOUSE.z) < 60 ||
      dist2d(player.x, player.z, VILLAGE_CENTRE.x, VILLAGE_CENTRE.z) < 60;
    for (const a of flockActors) {
      const near = dist2d(a.x, a.z, player.x, player.z) < 160;
      a.parts.root.visible = near && !stageMode;
      if (!near || stageMode) continue;
      if (a.isFavourite && nearHome && dt > 0) {
        const d = dist2d(a.x, a.z, player.x, player.z);
        if (d > 2.4) {
          const speed = d > 9 ? 3.4 : 2.1;
          moveActor(a, dt, player.x, player.z, speed);
          if (d > 5) { a.flap = Math.max(a.flap, 0.6); a.hop = Math.abs(Math.sin(elapsed * 9 + a.phase)) * 0.12; }
          placeActor(a);
          poseActor(a, elapsed, dt);
        } else {
          a.moving = Math.max(0, a.moving - dt * 4);
          a.heading += Math.sin(elapsed * 0.8 + a.phase) * dt * 0.4;
          placeActor(a);
          poseActor(a, elapsed, dt);
        }
      } else if (gatherT > 0 && dt > 0) {
        const gx = COOP.x + 3.4 + Math.cos(a.phase) * 1.2;
        const gz = COOP.z + 3.2 + Math.sin(a.phase) * 1.2;
        if (dist2d(a.x, a.z, gx, gz) > 0.7) moveActor(a, dt, gx, gz, 1.7);
        else a.moving = Math.max(0, a.moving - dt * 4);
        placeActor(a);
        poseActor(a, elapsed, dt);
      } else if (dt > 0) {
        wanderActor(a, dt, elapsed, player, playerSpeed);
      } else {
        placeActor(a);
        poseActor(a, elapsed, 0);
      }
    }
    if (stageMode && stageFlock) {
      for (const a of stageFlock) { placeActor(a); poseActor(a, elapsed, dt); }
    }
    // Quest actors.
    const q = section.quest;
    if (q && q.id === 'escaped' && q.stage === 0 && dt > 0 && !stageMode) {
      wanderActor(prizeHen, dt, elapsed, player, playerSpeed);
    } else if (prizeHen.parts.root.visible) {
      placeActor(prizeHen); poseActor(prizeHen, elapsed, 0);
    }
    if (q && q.id === 'lostchick' && dt > 0 && !stageMode) {
      wanderActor(lostChick, dt, elapsed, player, playerSpeed);
    } else if (lostChick.parts.root.visible) {
      placeActor(lostChick); poseActor(lostChick, elapsed, 0);
    }
    if (dt > 0 && !stageMode) stepFox(dt, elapsed, player);

    // Throttled calendar checks (twice a second is plenty).
    checkT -= dt;
    if (checkT <= 0 && !ctx.shot) {
      checkT = 0.5;
      processDayRollover();
      const hour = calendar.hour || 0;
      if (section.pendingReport && hour >= 6 && hour < 18) {
        say(section.pendingReport, 9000);
        section.pendingReport = '';
        persist();
      }
      // Rooster dawn crow, once a day, when the player is near home.
      if (section.rooster && hour >= 5 && hour < 7 &&
          section.lastCrowDay !== todayKey() &&
          dist2d(player.x, player.z, COOP.x, COOP.z) < 150) {
        section.lastCrowDay = todayKey();
        say('Cock-a-doodle-doo! Your rooster announces the dawn from the coop fence.', 5000);
        persist();
      }
      // Night raid trigger / safe-night bookkeeping.
      const night = nightInfo();
      if (night.night && !fox.active) {
        if (!section.coop.built || section.coop.closed || !flockTotal()) {
          if (section.coop.lastRaidNight !== night.key) {
            section.coop.lastRaidNight = night.key; // safe night, recorded
          }
        } else if (section.coop.lastRaidNight !== night.key && raidEligible(night.ordinal)) {
          startFox(night);
        }
      }
      // Morning-after check for nights slept through entirely.
      if (hour >= 6 && hour < 12 && section.coop.built && !section.coop.closed && flockTotal()) {
        const yOrd = todayOrdinal() - 1;
        const d = new Date(yOrd * 86400000);
        const yKey = `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
        if (section.coop.lastRaidNight !== yKey) {
          const report = resolveOvernightRaid(yOrd, yKey);
          if (report) { say(report, 9000); persist(); }
          else if (!raidEligible(yOrd)) section.coop.lastRaidNight = yKey;
        }
      }
    }
  }

  // ---- interact ----
  function interact() {
    if (ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) return null;
    const player = playerPos();
    const q = section.quest;
    const candidates = [];
    if (q && q.id === 'escaped' && q.stage === 0) {
      const d = dist2d(player.x, player.z, prizeHen.x, prizeHen.z);
      if (d <= 4) {
        candidates.push({
          label: 'E — Catch the escaped prize hen (gently!)',
          dist: Math.max(0.4, d - 2),
          action: () => {
            q.stage = 1;
            refreshQuestVisuals();
            persist();
            say(`Got her! Carry the prize hen back to the ${penById(q.from).village} chicken pen.`, 6000);
            objective(questObjectiveText(q), 14000);
          },
        });
      }
    }
    if (q && q.id === 'lostchick') {
      const [cx, cz] = CLUE_POINTS[Math.min(q.stage, CLUE_POINTS.length - 1)];
      const d = dist2d(player.x, player.z, cx, cz);
      if (d <= 4) {
        candidates.push({
          label: q.stage === q.trueClue
            ? 'E — Search here… something is cheeping'
            : 'E — Search this clue point for the lost chick',
          dist: Math.max(0.4, d - 2),
          action: () => {
            if (q.stage === q.trueClue) {
              completeQuest('Found her — the lost chick was hiding in the grass, ' +
                'cheeping indignantly. She rides home in your hat, safe and sound.');
            } else {
              q.stage += 1;
              refreshQuestVisuals();
              persist();
              say('Tiny three-toed footprints in the dust, leading onward. ' +
                'Follow the golden marker to the next clue point.', 6000);
              objective(questObjectiveText(q), 12000);
            }
          },
        });
      }
    }
    for (const pen of PENS) {
      const d = dist2d(player.x, player.z, pen.x, pen.z);
      if (d > 6.5) continue;
      if (q && q.id === 'escaped' && q.stage === 1 && q.from === pen.id) {
        candidates.push({
          label: `E — Return the prize hen to the ${pen.village} pen`,
          dist: Math.max(0.4, d - 2),
          action: () => completeQuest(
            `The prize hen struts back into the ${pen.village} pen like she never left. ` +
            'The keeper pays with a grin.'),
        });
      }
      if (q && q.id === 'eggs' && q.to === pen.id) {
        candidates.push({
          label: eggs() >= 6
            ? `E — Deliver 6 eggs to the ${pen.village} pen`
            : `Egg delivery: 6 needed, you carry ${eggs()} — E for the pen`,
          dist: Math.max(0.4, d - 2),
          action: () => { if (eggs() >= 6) deliverEggs(); else openPanel({ kind: 'pen', id: pen.id }); },
        });
      }
      candidates.push({
        label: `E — ${pen.village} chicken pen · buy hens ${PRICE.hen} SOL, sell eggs, pen work`,
        dist: d,
        action: () => openPanel({ kind: 'pen', id: pen.id }),
      });
    }
    const coopDist = dist2d(player.x, player.z, COOP.x, COOP.z);
    if (coopDist <= 7) {
      candidates.push({
        label: section.coop.built
          ? `E — Your chicken coop · ${flockSummary()}, ${eggs()} eggs · feed, water, gate`
          : `E — Coop plot · build your coop for ${PRICE.coop} SOL + ${PRICE.coopCrop} crops`,
        dist: coopDist,
        action: () => openPanel({ kind: 'coop' }),
      });
    }
    candidates.sort((a, b) => a.dist - b.dist);
    return candidates[0] || null;
  }

  // ---- staging: morning yard (ephemeral, no panel, no persistence) ----
  let stageFlock = null;
  function stage(name) {
    if (name !== 'yard') return null;
    stageMode = true;
    refreshCoopVisual();
    marker.visible = false;
    feedDots.visible = true;
    feedDots.position.set(134.4, heightAt(134.4, 78.6) + 0.05, 78.6);
    if (!stageFlock) {
      stageFlock = [];
      const favName = section.favourite.name || 'Poppy';
      const favBreed = section.favourite.name ? section.favourite.breed : 'buff';
      const fav = makeActor(buildChicken('hen', favBreed, { decor: true }), 135.1, 79.6,
        { x: 135.1, z: 79.6, r: 1 }, { mode: 'stay' });
      fav.parts.setDecor('scarf');
      fav.nameSprite = textSprite(favName, '', 1.7, 0.42, '#fff3d6', 'rgba(42,28,18,0.85)');
      fav.nameSprite.position.y = 1.35;
      fav.parts.root.add(fav.nameSprite);
      fav.heading = Math.atan2(137 - 135.1, 81.5 - 79.6); // looking up at the player
      stageFlock.push(fav);
      const hensAt = [
        ['leghorn', 133.2, 77.6], ['rhode', 132.3, 79.3],
        ['barred', 134.9, 76.9], ['sussex', 131.6, 76.2],
      ];
      for (const [breed, x, z] of hensAt) {
        const a = makeActor(buildChicken('hen', breed), x, z, { x, z, r: 1 }, { mode: 'stay' });
        a.heading = Math.atan2(134.4 - x, 78.6 - z); // pecking at the feed
        stageFlock.push(a);
      }
      const rooster = makeActor(buildChicken('rooster', 'rhode'), 128.6, 71.2,
        { x: 128.6, z: 71.2, r: 1 }, { mode: 'stay' });
      rooster.heading = Math.atan2(137 - 128.6, 81.5 - 71.2);
      stageFlock.push(rooster);
      for (const [x, z] of [[135.9, 78.7], [134.2, 80.1], [133.6, 78.9]]) {
        const a = makeActor(buildChicken('chick', 'buff'), x, z, { x, z, r: 1 }, { mode: 'stay' });
        a.heading = Math.atan2(134.4 - x, 78.6 - z);
        stageFlock.push(a);
      }
    }
    for (const a of stageFlock) {
      a.parts.root.visible = true;
      placeActor(a);
      poseActor(a, 12.5, 0);
    }
    for (const a of flockActors) a.parts.root.visible = false;
    const px = 137;
    const pz = 81.5;
    const heading = Math.atan2(134.4 - px, 78.6 - pz);
    return {
      pos: [px, pz],
      heading,
      camYaw: heading + Math.PI + 0.3,
      camPitch: 0.3,
      camDist: 9,
      camLook: 1.7,
      phase: 0, // dawn
      mode: 'walk',
      pose: 'crouch', // low, scattering feed (closest available pose)
      expression: 'warm',
      objective: 'Morning yard — feed the hens, gather the eggs',
    };
  }

  const debug = {
    flock: () => ({
      hens: section.hens,
      rooster: section.rooster,
      chicks: section.chicks.map((c) => c.ageDays),
      total: flockTotal(),
      cap: FLOCK_CAP,
      favourite: { ...section.favourite },
      coop: { ...section.coop },
      eggs: eggs(),
      feathers: feathers(),
      quest: section.quest ? { ...section.quest } : null,
      questNext: QUEST_DEFS[section.questNext].id,
    }),
    eggs: () => store.goods.eggs || 0,
    feathers: () => store.goods.feathers || 0,
    ambient: ambient.length,
    ambientByVillage: Object.fromEntries(AMBIENT_YARDS.map((y) => [
      y.village, ambient.filter((a) => a.home.village === y.village).length,
    ])),
    pens: PENS.map((p) => ({ ...p })),
    coopPos: { ...COOP },
    prices: { ...PRICE, sellEgg: SELL.egg, sellFeather: SELL.feather, sellCake: SELL.cake },
    // Test hook: a ready-made cared-for flock (visuals + save updated).
    grantFlock() {
      section.hens = 5;
      section.rooster = true;
      section.chicks = [
        { ageDays: 3, born: todayOrdinal() - 3 },
        { ageDays: 9, born: todayOrdinal() - 9 },
      ];
      section.favourite = {
        name: 'Poppy', breed: 'buff', decor: 'scarf', decorOwned: ['scarf'],
      };
      section.coop.built = true;
      section.coop.closed = false;
      section.coop.builtDay = todayOrdinal() - 7;
      section.coop.openSince = todayOrdinal() * 24 + (calendar.hour || 0);
      store.goods.eggs = eggs() + 6;
      store.goods.feathers = feathers() + 3;
      syncGoods();
      syncFlockVisuals();
      refreshCoopVisual();
      persist();
      return debug.flock();
    },
    openPanel: (id) => {
      openPanel(id === 'coop' ? { kind: 'coop' } : { kind: 'pen', id: penById(id).id });
      return panelContext;
    },
  };

  return {
    group,
    step,
    interact,
    key: () => false,
    moveOverride: () => false,
    stage,
    debug,
  };
}
