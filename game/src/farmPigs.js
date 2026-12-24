// SOLSTICE MERIDIAN — farm pigs: pink, friendly, mud-loving livestock.
// Deliberately NOT wild boar: boar (partnersWildlife.js) are brown,
// tusked, forest animals that can charge and be hunted. Farm Pigs are
// round pink pen animals with floppy ears and curly tails; they are
// never hunted and never slaughtered — grown pigs are sold LIVE at
// market and leave by wagon to a neighbouring farm.
//
// Economy is intentionally slow: a piglet costs 90 SOL and needs weeks
// of daily scraps (1 crop or 2 fruit) before it can be sold live at
// 21+ days for 380–620 SOL by weight/age. A grown sow costs 720 SOL
// (above the maximum live-sale price, so there is no buy/sell loop)
// and, once 30+ days old and fed, produces one piglet about every
// 14 days. Truffles sniffed out on a lead-rope walk sell for 35 SOL.
// Original code. English UI. Local build only.
//
// Contract: createFarmPigs(ctx) ->
//   {group, step, interact, key, moveOverride: () => false, stage, debug}
// Digit9 opens the Farm Pig journal anywhere; E at a pen sign, the
// Meridian yard pen site, or a restaurant produce point opens the
// same panel with local actions enabled. stage('pigs') frames the
// Meridian yard wallow with pink piglets and a bow-wearing favourite;
// no panel opens and nothing is persisted.
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './worldHeightfield.js';

const CAP = 8;
const PIGLET_PRICE = 90;
const SOW_PRICE = 720;
const PEN_PRICE = 650;
const PEN_CROP = 8;
const DECOR_PRICE = 14;
const TRUFFLE_PRICE = 35;
const SELL_MIN_AGE = 21;
const SOW_MIN_AGE = 30;
const PIGLET_INTERVAL = 14;
const FOREST = { x1: 300, x2: 520, z1: 120, z2: 520 };
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const NAME_SUGGESTIONS = ['Rosie', 'Biscuit', 'Pudding', 'Truffle', 'Mabel', 'Poppy'];

// Village pens sit clear of the Buffalo Bend corrals (x 388–452,
// z −284…−236) and its board (434,−216): east of the corrals instead.
// Amberfield pen is north-east of the village centre (−260,−180).
// The player's own pen is in the Meridian house (120,62) yard.
const PENS = [
  { id: 'buffalo', village: 'Buffalo Bend', x: 462, z: -246, w: 17, d: 13,
    gate: 'W', ambient: 5, wallow: [-2.5, 1.0], wallowR: 2.7 },
  { id: 'amber', village: 'Amberfield', x: -284, z: -158, w: 16, d: 12,
    gate: 'E', ambient: 4, wallow: [2.0, 0.5], wallowR: 2.5 },
  { id: 'home', village: 'Meridian Vale', x: 104, z: 48, w: 14, d: 11,
    gate: 'S', ambient: 0, wallow: [-2.0, 0.6], wallowR: 2.4 },
];
const HOME_PEN = PENS[2];
const RESTAURANTS = [
  { id: 'meridian', name: 'Meridian Vale restaurant', x: 191, z: 39 },
  { id: 'riverlight', name: 'Riverlight restaurant', x: -203, z: 479 },
];
const RACE_POINTS = [
  [112, 58], [134, 68], [152, 86], [128, 36], [104, 57],
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clampInt = (v, max = 99999) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
};
const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * clamp(t, 0, 1);
}

export function createFarmPigs(ctx) {
  const store = ctx.store || (ctx.store = {});
  const state = ctx.state || {};
  const calendar = ctx.calendar || {};
  const say = typeof ctx.say === 'function' ? ctx.say : () => {};
  const rng = mulberry32(20261224);
  if (!isPlainObject(store.goods)) store.goods = {};
  store.goods.crop = clampInt(store.goods.crop);
  store.goods.fruit = clampInt(store.goods.fruit);
  store.goods.truffles = clampInt(store.goods.truffles);
  store.goods.treats = clampInt(store.goods.treats);

  // ---- calendar helpers (absolute day/minute for ageing + follow) ----
  function absDayFloat() {
    const y = Number(calendar.year) || 2027;
    const m = clamp(Math.round(Number(calendar.month) || 6), 1, 12);
    let doy = clamp(Math.round(Number(calendar.day) || 12), 1, 31);
    for (let i = 0; i < m - 1; i++) doy += DAYS_IN_MONTH[i];
    const hour = clamp(Number(calendar.hour) || 0, 0, 23);
    const minute = clamp(Number(calendar.minute) || 0, 0, 59);
    return y * 365 + doy + (hour + minute / 60) / 24;
  }
  const absDay = () => Math.floor(absDayFloat());
  const absMinute = () => absDayFloat() * 1440;

  // ---- sanitise persisted farm-pig state ----
  const raw = isPlainObject(store.pigs) ? store.pigs : {};
  const rawPen = isPlainObject(raw.pen) ? raw.pen : {};
  const today = absDay();
  const seenIds = new Set();
  let favouriteSeen = false;
  const list = (Array.isArray(raw.list) ? raw.list : []).slice(0, CAP)
    .filter(isPlainObject).map((p, i) => {
      let id = clampInt(p.id, 1000000);
      if (!id || seenIds.has(id)) id = 1000 + i;
      while (seenIds.has(id)) id += 1;
      seenIds.add(id);
      const age0 = clamp(Math.floor(Number(p.ageDays) || 0), 0, 4000);
      const born = Number.isFinite(Number(p.bornAbsDay)) && p.bornAbsDay !== undefined
        ? Math.floor(Number(p.bornAbsDay)) : today - age0;
      const favourite = p.favourite === true && !favouriteSeen;
      if (favourite) favouriteSeen = true;
      const decor = ['bow', 'bandana', 'ribbon'].includes(p.decor) ? p.decor : '';
      const ownedDecor = Array.isArray(p.ownedDecor)
        ? p.ownedDecor.filter((d) => ['bow', 'bandana', 'ribbon'].includes(d)) : [];
      if (decor && !ownedDecor.includes(decor)) ownedDecor.push(decor);
      return {
        id,
        bornAbsDay: born,
        ageDays: clamp(today - born, 0, 4000),
        weight: clamp(Number(p.weight) || 8, 4, 115),
        favourite,
        name: String(p.name || '').replace(/[<>"']/g, '').trim().slice(0, 18),
        decor,
        ownedDecor,
        sow: p.sow === true,
        fedDays: clampInt(p.fedDays, 10000),
        lastPigletAbsDay: Number.isFinite(Number(p.lastPigletAbsDay)) &&
          p.lastPigletAbsDay !== undefined
          ? Math.floor(Number(p.lastPigletAbsDay)) : born + 16,
      };
    });
  let quest = null;
  if (isPlainObject(raw.quest) &&
      ['escaped', 'race', 'produce'].includes(raw.quest.type)) {
    const q = raw.quest;
    quest = {
      type: q.type,
      phase: ['loose', 'led', 'run', 'deliver'].includes(q.phase) ? q.phase : 'loose',
      anchor: PENS.some((p) => p.id === q.anchor) ? q.anchor : 'home',
      x: Number.isFinite(Number(q.x)) ? Number(q.x) : HOME_PEN.x + 30,
      z: Number.isFinite(Number(q.z)) ? Number(q.z) : HOME_PEN.z + 20,
      checkpoint: clampInt(q.checkpoint, RACE_POINTS.length),
      elapsed: clamp(Number(q.elapsed) || 0, 0, 100000),
      dest: RESTAURANTS.some((r) => r.id === q.dest) ? q.dest : 'meridian',
      chaseTime: clamp(Number(q.chaseTime) || 0, 0, 100000),
    };
  }
  const section = {
    list,
    pen: {
      built: rawPen.built === true,
      lastFeedDay: Number.isFinite(Number(rawPen.lastFeedDay)) &&
        rawPen.lastFeedDay !== undefined ? Math.floor(Number(rawPen.lastFeedDay)) : -1,
      // Lead-rope follow expiry, absolute calendar minutes. A walk is
      // 240 game-minutes ≈ 10 real minutes at the host clock speed
      // (1 game day ≈ 60 real minutes), long enough to reach the
      // forest and get several 45-second sniff checks in.
      followUntil: Number.isFinite(Number(rawPen.followUntil))
        ? Number(rawPen.followUntil) : 0,
      nextId: Math.max(clampInt(rawPen.nextId, 1000000),
        list.reduce((m, p) => Math.max(m, p.id), 0) + 1),
      bestRaceSec: clamp(Number(rawPen.bestRaceSec) || 0, 0, 100000),
    },
    quest,
  };
  store.pigs = section;

  // ---- small shared helpers ----
  const group = new THREE.Group();
  const playerPos = () => (state.pos && Number.isFinite(state.pos.x)
    ? state.pos : { x: 150, z: 60 });
  const distTo = (x, z) => {
    const p = playerPos();
    return Math.hypot(p.x - x, p.z - z);
  };
  function persist(saveNow) {
    updateAges();
    if (saveNow && !ctx.shot && typeof ctx.save === 'function') {
      try { ctx.save(); } catch (e) { /* save is best-effort */ }
    }
  }
  function earn(n) {
    if (typeof ctx.addSol === 'function') ctx.addSol(n);
    else state.sol = Math.max(0, (state.sol || 0) + Math.round(n));
  }
  function spend(n, what) {
    if (typeof ctx.spendSol === 'function') return ctx.spendSol(n, what) === true;
    if ((state.sol || 0) < n) { say(`Not enough SOL for ${what}.`, 4200); return false; }
    state.sol -= n;
    return true;
  }
  function objective(text, ms = 9000) {
    if (typeof ctx.setObjective === 'function') ctx.setObjective(text, ms);
  }
  function updateAges() {
    const t = absDay();
    for (const p of section.list) p.ageDays = clamp(t - p.bornAbsDay, 0, 4000);
  }
  const favouritePig = () => section.list.find((p) => p.favourite) || null;
  const pigLabel = (p) => (p.name ? `${p.name} the Farm Pig` : 'Farm Pig');
  function stageLabel(p) {
    if (p.ageDays < 10) return 'piglet';
    if (p.ageDays < SELL_MIN_AGE) return 'young Farm Pig';
    if (p.sow && p.ageDays >= SOW_MIN_AGE) return 'sow';
    return 'grown Farm Pig';
  }
  // Live-sale price: weight is the main driver, age adds a little.
  // A piglet fed daily sells for ~410 SOL at 21 days and approaches
  // the 620 cap only after many more weeks of feeding.
  function priceFor(p) {
    if (p.ageDays < SELL_MIN_AGE) return 0;
    return Math.round(clamp(
      380 + (p.weight - 42) * 3.55 + Math.min(p.ageDays - SELL_MIN_AGE, 30) * 1.2,
      380, 620));
  }
  const walkActive = () => absMinute() < section.pen.followUntil;

  // ---- shared geometry / materials ----
  const GEO = {
    sphere: new THREE.SphereGeometry(1, 18, 13),
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
    cone: new THREE.ConeGeometry(1, 1, 12),
    circle: new THREE.CircleGeometry(1, 26),
    tail: new THREE.TorusGeometry(0.15, 0.038, 8, 18, Math.PI * 1.55),
    ring: new THREE.TorusGeometry(1, 0.07, 10, 36),
  };
  const std = (color, rough = 0.85, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
  const MAT = {
    pink: std(0xf2a7b8, 0.62),
    pinkLight: std(0xf8c9d4, 0.62),
    snout: std(0xe88ca0, 0.55),
    dark: std(0x2b1c20, 0.5),
    mudPatch: std(0x6b4a2e, 0.95),
    mud: std(0x5d4128, 0.38),
    mudWet: std(0x7a5a38, 0.22),
    wood: std(0x7d5833, 0.9),
    woodDark: std(0x5a3d22, 0.9),
    straw: std(0xd9b45c, 0.95),
    feed: std(0xb98a44, 0.95),
    roof: std(0x9a5a38, 0.9),
    bow: std(0xd83a5e, 0.6),
    bandana: std(0x2e7f9e, 0.7),
    ribbon: std(0xf4c44e, 0.45),
    gold: std(0xffd166, 0.35, { emissive: 0x8a5a00, emissiveIntensity: 0.7 }),
  };
  function mesh(parent, geo, mat, x, y, z, sx, sy, sz, shadow = false) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    if (shadow) m.castShadow = true;
    parent.add(m);
    return m;
  }

  // ---- signs (canvas boards, like the ranch signs) ----
  function makeSign(x, z, ry, title, sub) {
    const g = new THREE.Group();
    g.position.set(x, heightAt(x, z), z);
    g.rotation.y = ry;
    mesh(g, GEO.cyl, MAT.woodDark, 0, 1.0, 0, 0.09, 2.0, 0.09, true);
    mesh(g, GEO.box, MAT.wood, 0, 1.95, 0, 3.0, 1.25, 0.12, true);
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 214;
      const t = c.getContext('2d');
      t.fillStyle = '#5a3d22'; t.fillRect(0, 0, 512, 214);
      t.strokeStyle = '#f2a7b8'; t.lineWidth = 8; t.strokeRect(10, 10, 492, 194);
      t.textAlign = 'center';
      t.fillStyle = '#ffd9e2';
      t.font = 'bold 58px Georgia, serif';
      t.fillText(title, 256, 92);
      t.font = '36px Georgia, serif';
      t.fillStyle = '#f7e3c2';
      t.fillText(sub, 256, 156);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.18),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) }));
      face.position.set(0, 1.95, 0.075);
      g.add(face);
    }
    group.add(g);
    return g;
  }

  // ---- pen scenery: fence with gate gap, wallow, trough, shelter ----
  function gatePoint(def) {
    if (def.gate === 'W') return { x: def.x - def.w / 2, z: def.z, ry: -Math.PI / 2 };
    if (def.gate === 'E') return { x: def.x + def.w / 2, z: def.z, ry: Math.PI / 2 };
    return { x: def.x, z: def.z + def.d / 2, ry: 0 };
  }
  function buildPenVisual(def, withSign) {
    const pen = new THREE.Group();
    const cy = heightAt(def.x, def.z);
    pen.position.set(def.x, cy, def.z);
    const localY = (wx, wz) => heightAt(wx, wz) - cy;
    // Perimeter posts + rails, leaving a 2.4 m gate gap.
    const hw = def.w / 2, hd = def.d / 2;
    const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
    const sides = ['N', 'E', 'S', 'W'];
    for (let s = 0; s < 4; s++) {
      const [ax, az] = corners[s];
      const [bx, bz] = corners[(s + 1) % 4];
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(2, Math.round(len / 2.2));
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const lx = ax + (bx - ax) * (i / n);
        const lz = az + (bz - az) * (i / n);
        const along = sides[s] === 'N' || sides[s] === 'S' ? lx : lz;
        const inGate = sides[s] === def.gate && Math.abs(along) < 1.2;
        const gy = localY(def.x + lx, def.z + lz);
        if (!inGate || i === 0 || i === n) {
          mesh(pen, GEO.cyl, MAT.woodDark, lx, gy + 0.52, lz, 0.075, 1.05, 0.075, true);
        }
        const pt = { lx, lz, gy, inGate };
        if (prev && !prev.inGate && !pt.inGate) {
          const mx = (prev.lx + lx) / 2, mz = (prev.lz + lz) / 2;
          const segLen = Math.hypot(lx - prev.lx, lz - prev.lz);
          const yaw = Math.atan2(-(lz - prev.lz), lx - prev.lx);
          for (const h of [0.55, 0.9]) {
            const rail = mesh(pen, GEO.box, MAT.wood, mx,
              (prev.gy + gy) / 2 + h, mz, segLen + 0.08, 0.09, 0.05);
            rail.rotation.y = yaw;
          }
        }
        prev = pt;
      }
    }
    // Mud wallow: dark glossy disc + wet centre + rim.
    const [wx, wz] = def.wallow;
    const wy = localY(def.x + wx, def.z + wz);
    const wallow = mesh(pen, GEO.circle, MAT.mud, wx, wy + 0.04, wz,
      def.wallowR, def.wallowR, 1);
    wallow.rotation.x = -Math.PI / 2;
    wallow.receiveShadow = true;
    const wet = mesh(pen, GEO.circle, MAT.mudWet, wx + 0.3, wy + 0.06, wz - 0.2,
      def.wallowR * 0.62, def.wallowR * 0.62, 1);
    wet.rotation.x = -Math.PI / 2;
    const rim = mesh(pen, GEO.ring, MAT.mudPatch, wx, wy + 0.05, wz,
      def.wallowR, def.wallowR, 0.35);
    rim.rotation.x = Math.PI / 2;
    // Trough with feed.
    const tx = hw - 2.3, tz = -hd + 1.7;
    const ty = localY(def.x + tx, def.z + tz);
    mesh(pen, GEO.box, MAT.woodDark, tx, ty + 0.28, tz, 2.2, 0.42, 0.75, true);
    mesh(pen, GEO.box, MAT.feed, tx, ty + 0.5, tz, 1.95, 0.1, 0.55);
    // Shelter: back + side walls, slanted roof, straw bed.
    const sx = -hw + 2.4, sz = -hd + 1.9;
    const sy = localY(def.x + sx, def.z + sz);
    mesh(pen, GEO.box, MAT.wood, sx, sy + 0.85, sz - 1.05, 4.2, 1.7, 0.14, true);
    mesh(pen, GEO.box, MAT.wood, sx - 2.05, sy + 0.8, sz, 0.14, 1.6, 2.2, true);
    mesh(pen, GEO.box, MAT.wood, sx + 2.05, sy + 0.8, sz, 0.14, 1.6, 2.2, true);
    const roof = mesh(pen, GEO.box, MAT.roof, sx, sy + 1.85, sz + 0.1,
      4.7, 0.14, 2.9, true);
    roof.rotation.x = 0.16;
    mesh(pen, GEO.box, MAT.straw, sx, sy + 0.09, sz + 0.2, 3.7, 0.18, 1.9);
    group.add(pen);
    let sign = null;
    if (withSign) {
      const gp = gatePoint(def);
      const out = def.gate === 'W' ? [-1.6, 2.6]
        : def.gate === 'E' ? [1.6, 2.6] : [2.8, 1.6];
      sign = makeSign(gp.x + out[0], gp.z + out[1], gp.ry,
        'FARM PIGS', 'live sales · press 9');
      def.signX = gp.x + out[0];
      def.signZ = gp.z + out[1];
    }
    return { group: pen, sign };
  }

  // ---- the Farm Pig model: round, pink, floppy-eared, curly-tailed ----
  // Forward is +z. Nothing here resembles the brown tusked wild boar:
  // smooth pink body, big drooping ears, disc snout, torus-curl tail.
  function buildPigActor() {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const torso = mesh(body, GEO.sphere, MAT.pink, 0, 0.64, -0.05,
      0.54, 0.48, 0.8, true);
    mesh(body, GEO.sphere, MAT.pinkLight, 0, 0.5, 0.02, 0.47, 0.4, 0.7);
    mesh(body, GEO.sphere, MAT.pink, -0.27, 0.62, -0.68, 0.27, 0.31, 0.26);
    mesh(body, GEO.sphere, MAT.pink, 0.27, 0.62, -0.68, 0.27, 0.31, 0.26);
    mesh(body, GEO.sphere, MAT.pinkLight, -0.5, 0.78, -0.18, 0.1, 0.2, 0.3);
    mesh(body, GEO.sphere, MAT.pinkLight, 0.5, 0.86, -0.42, 0.09, 0.16, 0.24); // balancing flank spot
    mesh(body, GEO.sphere, MAT.pink, -0.34, 0.58, 0.38, 0.2, 0.27, 0.25);     // shoulder over front leg
    mesh(body, GEO.sphere, MAT.pink, 0.34, 0.58, 0.38, 0.2, 0.27, 0.25);
    const head = new THREE.Group();
    head.position.set(0, 0.78, 0.72);
    body.add(head);
    mesh(head, GEO.sphere, MAT.pink, 0, 0, 0, 0.4, 0.38, 0.4, true);
    mesh(head, GEO.sphere, MAT.pinkLight, -0.24, -0.14, 0.2, 0.17, 0.15, 0.17);
    mesh(head, GEO.sphere, MAT.pinkLight, 0.24, -0.14, 0.2, 0.17, 0.15, 0.17);
    const snoutBase = mesh(head, GEO.cyl, MAT.snout, 0, -0.05, 0.35, 0.24, 0.14, 0.24, true);
    snoutBase.rotation.x = Math.PI / 2;
    const snout = mesh(head, GEO.cyl, MAT.pinkLight, 0, -0.05, 0.43, 0.205, 0.1, 0.205, true);
    snout.rotation.x = Math.PI / 2;
    mesh(head, GEO.sphere, MAT.dark, -0.08, -0.04, 0.49, 0.04, 0.055, 0.03);
    mesh(head, GEO.sphere, MAT.dark, 0.08, -0.04, 0.49, 0.04, 0.055, 0.03);
    const mouth = mesh(head, GEO.box, MAT.snout, 0, -0.27, 0.34, 0.2, 0.035, 0.05);
    mouth.rotation.x = 0.35;
    for (const side of [-1, 1]) {
      mesh(head, GEO.sphere, MAT.dark, side * 0.2, 0.14, 0.31, 0.055, 0.065, 0.055);
      mesh(head, GEO.sphere, MAT.pinkLight, side * 0.218, 0.178, 0.352, 0.018, 0.018, 0.018); // glint on the outer-upper eye
      const brow = mesh(head, GEO.sphere, MAT.pink, side * 0.2, 0.23, 0.27, 0.09, 0.045, 0.07);
      brow.rotation.z = side * -0.25;
    }
    // Big floppy ears drooping beside the head.
    const ears = [];
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.3, 0.34, -0.02);
      mesh(ear, GEO.sphere, MAT.pink, 0, -0.02, 0, 0.14, 0.12, 0.1, true);
      const flap = mesh(ear, GEO.sphere, MAT.pink, side * 0.13, -0.2, 0,
        0.17, 0.32, 0.07, true);
      flap.rotation.z = side * 0.35;
      mesh(ear, GEO.sphere, MAT.snout, side * 0.15, -0.22, 0.045,
        0.1, 0.22, 0.03);
      ear.rotation.z = side * 0.55;
      head.add(ear);
      ears.push(ear);
    }
    // Short legs with darker trotters.
    const legs = [];
    for (const [lx, lz] of [[-0.3, 0.42], [0.3, 0.42], [-0.3, -0.48], [0.3, -0.48]]) {
      const leg = new THREE.Group();
      leg.position.set(lx, 0.42, lz);
      mesh(leg, GEO.cyl, MAT.pink, 0, -0.17, 0, 0.11, 0.38, 0.11, true);
      mesh(leg, GEO.cyl, MAT.snout, 0, -0.375, 0.01, 0.115, 0.09, 0.12);
      mesh(leg, GEO.sphere, MAT.snout, -0.055, -0.378, 0.09, 0.055, 0.045, 0.07);
      mesh(leg, GEO.sphere, MAT.snout, 0.055, -0.378, 0.09, 0.055, 0.045, 0.07);
      body.add(leg);
      legs.push(leg);
    }
    // Curly tail: a torus arc standing off the rump.
    const tailBase = mesh(body, GEO.cyl, MAT.pink, 0, 0.79, -0.8, 0.045, 0.22, 0.045);
    tailBase.rotation.x = Math.PI / 2.6;
    const tail = mesh(body, GEO.tail, MAT.snout, 0, 0.85, -0.91, 1.1, 1.1, 1.1);
    tail.rotation.set(0.4, Math.PI / 2, 0.6);
    // Mud patches, shown while wallowing and for a while after.
    const mud = new THREE.Group();
    mesh(mud, GEO.sphere, MAT.mudPatch, -0.47, 0.62, -0.2, 0.12, 0.3, 0.42);
    mesh(mud, GEO.sphere, MAT.mudPatch, 0.48, 0.55, 0.25, 0.11, 0.26, 0.34);
    mesh(mud, GEO.sphere, MAT.mudPatch, 0.1, 1.04, -0.35, 0.3, 0.1, 0.36);
    mud.visible = false;
    body.add(mud);
    // Decorations (toggled): bow, bandana, festival ribbon.
    const bow = new THREE.Group();
    bow.position.set(0.14, 0.4, 0.16);
    for (const side of [-1, 1]) {
      const wing = mesh(bow, GEO.cone, MAT.bow, side * 0.16, 0, 0, 0.13, 0.3, 0.07);
      wing.rotation.z = side * Math.PI / 2;
    }
    mesh(bow, GEO.sphere, MAT.bow, 0, 0, 0.02, 0.08, 0.08, 0.08);
    bow.visible = false;
    head.add(bow);
    const bandana = new THREE.Group();
    const collar = mesh(bandana, GEO.ring, MAT.bandana, 0, 0.7, 0.5, 0.37, 0.37, 0.9);
    collar.rotation.x = Math.PI / 2 - 0.35;
    const flapB = mesh(bandana, GEO.cone, MAT.bandana, 0, 0.4, 0.68, 0.2, 0.42, 0.05);
    flapB.rotation.x = Math.PI - 0.28;
    bandana.visible = false;
    body.add(bandana);
    const ribbon = new THREE.Group();
    ribbon.position.set(-0.15, 0.38, 0.14);
    const rosette = mesh(ribbon, GEO.cyl, MAT.ribbon, 0, 0, 0, 0.13, 0.05, 0.13);
    rosette.rotation.x = Math.PI / 2 - 0.45;
    for (const side of [-1, 1]) {
      const tailR = mesh(ribbon, GEO.box, MAT.ribbon, side * 0.07, -0.2, -0.02,
        0.09, 0.3, 0.03);
      tailR.rotation.z = side * 0.25;
    }
    ribbon.visible = false;
    head.add(ribbon);
    // Name sprite (favourite only), redrawn on rename.
    let nameSprite = null;
    let nameCanvas = null;
    if (typeof document !== 'undefined') {
      nameCanvas = document.createElement('canvas');
      nameCanvas.width = 384; nameCanvas.height = 96;
      nameSprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(nameCanvas), transparent: true,
        depthWrite: false,
      }));
      nameSprite.visible = false;
      root.add(nameSprite);
    }
    const actor = {
      root, body, head, ears, legs, tail, mud, torso,
      decorGroups: { bow, bandana, ribbon },
      nameSprite, nameCanvas,
      x: 0, z: 0, yaw: 0, phase: rng() * 10, mode: 'root',
      timer: 1 + rng() * 3, tx: 0, tz: 0, speedNow: 0,
      muddy: 0, digTimer: 0, scaleNow: 1, pen: null, pigId: 0,
      setDecor(decor) {
        for (const [k, g] of Object.entries(actor.decorGroups)) {
          g.visible = k === decor;
        }
      },
      setName(name) {
        if (!nameSprite || !nameCanvas) return;
        if (!name) { nameSprite.visible = false; return; }
        const t = nameCanvas.getContext('2d');
        t.clearRect(0, 0, 384, 96);
        t.fillStyle = 'rgba(58,32,44,0.78)';
        if (typeof t.roundRect === 'function') {
          t.beginPath();
          t.roundRect(42, 14, 300, 68, 30);
          t.fill();
          t.strokeStyle = '#f2a7b8'; t.lineWidth = 4; t.stroke();
        } else {
          t.fillRect(42, 14, 300, 68);
          t.strokeStyle = '#f2a7b8'; t.lineWidth = 4;
          t.strokeRect(42, 14, 300, 68);
        }
        t.fillStyle = '#ffe3ec';
        t.font = 'bold 40px Georgia, serif';
        t.textAlign = 'center';
        t.fillText(name, 192, 62);
        nameSprite.material.map.needsUpdate = true;
        nameSprite.visible = true;
      },
      place(x, z, yaw) {
        actor.x = x; actor.z = z;
        if (Number.isFinite(yaw)) actor.yaw = yaw;
        actor.root.position.set(x, heightAt(x, z), z);
        actor.root.rotation.y = actor.yaw;
      },
    };
    group.add(root);
    return actor;
  }

  // ---- build pens + ambient village pigs ----
  const penVisuals = {};
  for (const def of PENS) {
    if (def.id === 'home') continue;
    penVisuals[def.id] = buildPenVisual(def, true);
  }
  // Player pen: built scenery + an unbuilt "future pen" stake outline.
  const homeVisual = buildPenVisual(HOME_PEN, true);
  penVisuals.home = homeVisual;
  const stakes = new THREE.Group();
  {
    const cy = heightAt(HOME_PEN.x, HOME_PEN.z);
    stakes.position.set(HOME_PEN.x, cy, HOME_PEN.z);
    for (const [lx, lz] of [[-7, -5.5], [7, -5.5], [7, 5.5], [-7, 5.5],
        [0, -5.5], [0, 5.5], [-7, 0], [7, 0]]) {
      const gy = heightAt(HOME_PEN.x + lx, HOME_PEN.z + lz) - cy;
      const post = mesh(stakes, GEO.cyl, MAT.wood, lx, gy + 0.45, lz,
        0.06, 0.9, 0.06, true);
      post.rotation.z = (rng() - 0.5) * 0.12;
    }
    const patch = mesh(stakes, GEO.circle, MAT.mudPatch,
      HOME_PEN.wallow[0], 0.05, HOME_PEN.wallow[1],
      HOME_PEN.wallowR * 0.8, HOME_PEN.wallowR * 0.8, 1);
    patch.rotation.x = -Math.PI / 2;
    group.add(stakes);
  }
  let staged = false;
  function refreshPenVisual() {
    const built = section.pen.built || staged;
    homeVisual.group.visible = built;
    stakes.visible = !built;
  }
  refreshPenVisual();

  function penBounds(def, inset = 1.1) {
    return {
      x1: def.x - def.w / 2 + inset, x2: def.x + def.w / 2 - inset,
      z1: def.z - def.d / 2 + inset, z2: def.z + def.d / 2 - inset,
    };
  }
  function randomPenSpot(def) {
    const b = penBounds(def);
    return [b.x1 + rng() * (b.x2 - b.x1), b.z1 + rng() * (b.z2 - b.z1)];
  }
  const ambientPigs = [];
  for (const def of PENS) {
    for (let i = 0; i < def.ambient; i++) {
      const actor = buildPigActor();
      actor.pen = def;
      actor.scaleNow = i === 0 ? 0.55 : 0.85 + rng() * 0.3;
      actor.root.scale.setScalar(actor.scaleNow);
      if (i < 2) {
        actor.mode = 'wallow';
        actor.place(def.x + def.wallow[0] + (rng() - 0.5) * 2,
          def.z + def.wallow[1] + (rng() - 0.5) * 2, rng() * Math.PI * 2);
        actor.muddy = 999;
      } else {
        const [x, z] = randomPenSpot(def);
        actor.place(x, z, rng() * Math.PI * 2);
        actor.mode = i % 2 ? 'root' : 'wander';
      }
      actor.timer = 2 + rng() * 5;
      ambientPigs.push(actor);
    }
  }

  // ---- owned herd actors, synced to store.pigs.list ----
  const ownedActors = new Map();
  function pigScale(p) {
    return clamp(0.42 + p.weight / 95, 0.45, 1.18);
  }
  function syncHerdActors() {
    updateAges();
    const alive = new Set(section.list.map((p) => p.id));
    for (const [id, actor] of [...ownedActors]) {
      if (!alive.has(id)) {
        group.remove(actor.root);
        ownedActors.delete(id);
      }
    }
    section.list.forEach((p, i) => {
      let actor = ownedActors.get(p.id);
      if (!actor) {
        actor = buildPigActor();
        actor.pigId = p.id;
        actor.pen = HOME_PEN;
        const b = penBounds(HOME_PEN, 1.6);
        const gx = b.x1 + ((i * 2.7) % Math.max(1, b.x2 - b.x1));
        const gz = b.z1 + ((i * 1.9) % Math.max(1, b.z2 - b.z1));
        actor.place(gx, gz, rng() * Math.PI * 2);
        actor.mode = i % 3 === 0 ? 'wallow' : 'wander';
        if (actor.mode === 'wallow') {
          actor.place(HOME_PEN.x + HOME_PEN.wallow[0] + (rng() - 0.5) * 1.6,
            HOME_PEN.z + HOME_PEN.wallow[1] + (rng() - 0.5) * 1.6,
            rng() * Math.PI * 2);
        }
        ownedActors.set(p.id, actor);
      }
      actor.scaleNow = pigScale(p);
      actor.root.scale.setScalar(actor.scaleNow);
      actor.setDecor(p.decor);
      actor.setName(p.favourite ? (p.name || 'Farm Pig') : '');
      if (actor.nameSprite) {
        const s = actor.scaleNow;
        actor.nameSprite.scale.set(2.3 / s, 0.58 / s, 1);
        actor.nameSprite.position.y = 1.5 / s;
      }
    });
  }
  syncHerdActors();

  // Escaped-pig quest actor + markers + lead rope + dig sparkle.
  const escapedActor = buildPigActor();
  escapedActor.scaleNow = 0.8;
  escapedActor.root.scale.setScalar(0.8);
  escapedActor.root.visible = false;
  const questMarker = new THREE.Group();
  {
    const ring = mesh(questMarker, GEO.ring, MAT.gold, 0, 0.25, 0, 1.6, 1.6, 0.6);
    ring.rotation.x = Math.PI / 2;
    const beam = mesh(questMarker, GEO.cyl,
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.22 }),
      0, 3.2, 0, 0.35, 6.4, 0.35);
    beam.castShadow = false;
    questMarker.visible = false;
    group.add(questMarker);
  }
  const sparkle = new THREE.Group();
  {
    const gem = mesh(sparkle, new THREE.OctahedronGeometry(0.32), MAT.gold, 0, 0.7, 0, 1, 1.5, 1);
    gem.castShadow = false;
    mesh(sparkle, GEO.cone, MAT.mudPatch, 0, 0.16, 0, 0.55, 0.34, 0.55);
    sparkle.visible = false;
    group.add(sparkle);
  }
  let sparkleTimer = 0;
  const ropeGeo = new THREE.BufferGeometry().setFromPoints(
    [new THREE.Vector3(), new THREE.Vector3()]);
  const rope = new THREE.Line(ropeGeo,
    new THREE.LineBasicMaterial({ color: 0xd9b45c }));
  rope.visible = false;
  rope.frustumCulled = false;
  group.add(rope);

  // Stage-only piglets + bow favourite (hidden in normal play).
  const stagePigs = [];
  for (let i = 0; i < 4; i++) {
    const actor = buildPigActor();
    actor.pen = HOME_PEN;
    actor.root.visible = false;
    stagePigs.push(actor);
  }

  // ---- pig animation: trot, root, wallow roll, dig, piglet hop ----
  function animatePig(actor, dt, t) {
    const moving = actor.speedNow > 0.15;
    const trot = moving ? clamp(actor.speedNow / 3, 0.4, 2.2) : 0;
    actor.phase += dt * (moving ? 6 + trot * 5 : 1.6);
    const ph = actor.phase;
    const digging = actor.digTimer > 0;
    if (digging) actor.digTimer -= dt;
    if (actor.mode === 'wallow' && !moving && !digging) {
      // Happy wallow roll, mud patches on show.
      actor.body.rotation.z = Math.sin(t * 1.7 + ph) * 0.55;
      actor.body.rotation.x = Math.sin(t * 1.1 + ph) * 0.12;
      actor.body.position.y = -0.16 + Math.abs(Math.sin(t * 1.7 + ph)) * 0.05;
      actor.head.rotation.x = 0.25 + Math.sin(t * 2.1 + ph) * 0.15;
      for (const leg of actor.legs) leg.rotation.x = Math.sin(t * 3.4 + ph) * 0.5;
      actor.muddy = Math.max(actor.muddy, 20);
    } else {
      actor.body.rotation.z = moving ? Math.sin(ph) * 0.06 : Math.sin(t * 1.3 + ph) * 0.02;
      actor.body.rotation.x = digging ? 0.22 : 0;
      const hop = actor.scaleNow < 0.65 && moving
        ? Math.abs(Math.sin(ph * 1.4)) * 0.14 : 0;
      actor.body.position.y = (moving ? Math.abs(Math.sin(ph)) * 0.05 : 0) + hop;
      if (digging) {
        actor.head.rotation.x = 0.85 + Math.sin(t * 14) * 0.18;
        actor.legs[0].rotation.x = Math.sin(t * 16) * 0.9;
        actor.legs[1].rotation.x = Math.sin(t * 16 + Math.PI) * 0.9;
        actor.legs[2].rotation.x = 0.15;
        actor.legs[3].rotation.x = -0.15;
      } else if (actor.mode === 'root' && !moving) {
        actor.head.rotation.x = 0.62 + Math.sin(t * 2.6 + ph) * 0.16;
        for (const leg of actor.legs) leg.rotation.x *= 0.8;
      } else {
        actor.head.rotation.x = moving ? Math.sin(ph * 2) * 0.07 : Math.sin(t * 0.9 + ph) * 0.06;
        const swing = moving ? 0.65 : 0;
        actor.legs[0].rotation.x = Math.sin(ph) * swing;
        actor.legs[3].rotation.x = Math.sin(ph) * swing;
        actor.legs[1].rotation.x = Math.sin(ph + Math.PI) * swing;
        actor.legs[2].rotation.x = Math.sin(ph + Math.PI) * swing;
      }
    }
    const flap = moving ? Math.sin(ph * 2) * 0.22 : Math.sin(t * 1.8 + ph) * 0.07;
    actor.ears[0].rotation.z = -0.55 - flap;
    actor.ears[1].rotation.z = 0.55 + flap;
    actor.tail.rotation.z = 0.6 + Math.sin(t * (moving ? 9 : 4) + ph) * 0.35;
    if (actor.muddy > 0 && actor.muddy < 900) actor.muddy -= dt;
    actor.mud.visible = actor.muddy > 0 || actor.mode === 'wallow';
  }
  function moveActor(actor, tx, tz, speed, dt) {
    const dx = tx - actor.x, dz = tz - actor.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) { actor.speedNow = 0; return dist; }
    const wantYaw = Math.atan2(dx, dz);
    actor.yaw = angleLerp(actor.yaw, wantYaw, dt * 5);
    const stepLen = Math.min(dist, speed * dt);
    actor.x += Math.sin(actor.yaw) * stepLen;
    actor.z += Math.cos(actor.yaw) * stepLen;
    actor.speedNow = speed;
    actor.place(actor.x, actor.z, actor.yaw);
    return dist;
  }
  // Pen wander AI shared by ambient + non-favourite owned pigs.
  function penWander(actor, dt, t) {
    const def = actor.pen || HOME_PEN;
    actor.timer -= dt;
    if (actor.mode === 'wander') {
      const d = moveActor(actor, actor.tx, actor.tz,
        actor.scaleNow < 0.65 ? 2.6 : 1.7, dt);
      if (d < 0.5 || actor.timer <= 0) {
        actor.mode = rng() < 0.4 ? 'wallow' : 'root';
        actor.timer = 3 + rng() * 6;
        actor.speedNow = 0;
        if (actor.mode === 'wallow') {
          actor.tx = def.x + def.wallow[0] + (rng() - 0.5) * 1.8;
          actor.tz = def.z + def.wallow[1] + (rng() - 0.5) * 1.8;
          actor.mode = 'toWallow';
        }
      }
    } else if (actor.mode === 'toWallow') {
      const d = moveActor(actor, actor.tx, actor.tz, 2.0, dt);
      if (d < 0.45) { actor.mode = 'wallow'; actor.timer = 5 + rng() * 7; actor.speedNow = 0; }
    } else {
      actor.speedNow = 0;
      if (actor.timer <= 0) {
        const [x, z] = randomPenSpot(def);
        actor.tx = x; actor.tz = z;
        actor.mode = 'wander';
        actor.timer = 8 + rng() * 6;
      }
    }
    const b = penBounds(def, 0.7);
    actor.x = clamp(actor.x, b.x1, b.x2);
    actor.z = clamp(actor.z, b.z1, b.z2);
    actor.place(actor.x, actor.z, actor.yaw);
    animatePig(actor, dt, t);
  }

  // ---- herd actions ----
  function addPig({ ageDays, weight, sow, favourite = false, name = '', decor = '' }) {
    if (section.list.length >= CAP) return null;
    const pig = {
      id: section.pen.nextId++,
      bornAbsDay: absDay() - ageDays,
      ageDays,
      weight,
      favourite,
      name,
      decor,
      ownedDecor: decor ? [decor] : [],
      sow,
      fedDays: 0,
      lastPigletAbsDay: absDay() - ageDays + 16,
    };
    section.list.push(pig);
    syncHerdActors();
    return pig;
  }
  function maybeSowPiglet() {
    // One birth per feeding day at most; sows must be 30+ days, fed
    // today, and at least 14 days since their last piglet.
    if (section.pen.lastFeedDay !== absDay()) return;
    const sow = section.list.find((p) => p.sow &&
      p.ageDays >= SOW_MIN_AGE &&
      absDay() - p.lastPigletAbsDay >= PIGLET_INTERVAL);
    if (!sow) return;
    if (section.list.length >= CAP) {
      say('A sow is ready for a piglet, but the pen is full (8 Farm Pigs).', 5200);
      return;
    }
    sow.lastPigletAbsDay = absDay();
    const piglet = addPig({
      ageDays: 0, weight: 6, sow: rng() < 0.45,
    });
    if (piglet) {
      const actor = ownedActors.get(piglet.id);
      const sowActor = ownedActors.get(sow.id);
      if (actor && sowActor) actor.place(sowActor.x + 0.9, sowActor.z + 0.6, sowActor.yaw);
      say(`🐷 A new Farm Pig piglet has arrived beside ${pigLabel(sow)} — pink, squeaky, and already mud-curious.`, 6500);
      objective('A piglet was born in your Farm Pig pen — feed the herd daily', 9000);
    }
  }
  function feedHerd(kind) {
    if (!section.list.length) return 'No Farm Pigs to feed yet.';
    if (section.pen.lastFeedDay === absDay()) {
      return 'The herd has had today\'s scraps already — one feeding per day keeps growth slow and healthy.';
    }
    if (kind === 'crop') {
      if (clampInt(store.goods.crop) < 1) return 'No crop bundles in your pack (feeding costs 1 crop or 2 fruit).';
      store.goods.crop -= 1;
    } else {
      if (clampInt(store.goods.fruit) < 2) return 'Not enough fruit (feeding costs 1 crop or 2 fruit).';
      store.goods.fruit -= 2;
    }
    section.pen.lastFeedDay = absDay();
    updateAges();
    for (const p of section.list) {
      const gain = p.ageDays < 14 ? 2.6 : p.ageDays < 28 ? 2.2 : 1.5;
      p.weight = Math.min(115, p.weight + gain);
      p.fedDays += 1;
    }
    syncHerdActors();
    if (typeof ctx.gainXp === 'function') ctx.gainXp(3);
    maybeSowPiglet();
    persist(true);
    const fav = favouritePig();
    return `Scraps scattered — the Farm Pigs trot in, ears flapping${fav ? `, ${pigLabel(fav)} first` : ''}. Fed days grow weight; unfed days simply pause growth.`;
  }
  function sellPig(pig) {
    const price = priceFor(pig);
    if (!price) return `${pigLabel(pig)} is ${pig.ageDays} days old — live sale opens at ${SELL_MIN_AGE} days.`;
    section.list = section.list.filter((p) => p.id !== pig.id);
    earn(price);
    if (typeof ctx.gainXp === 'function') ctx.gainXp(8);
    if (pig.favourite && section.quest && section.quest.type === 'race') {
      section.quest = null;
      questMarker.visible = false;
    }
    syncHerdActors();
    persist(true);
    const text = `${pigLabel(pig)} sold live for ${price} SOL and trots up the ramp into a straw-lined wagon, bound for a neighbouring farm.`;
    say(`🐷 ${text}`, 6500);
    return text;
  }

  // ---- side quests: escaped pig, festival race, produce order ----
  function anchorDef(id) {
    return PENS.find((p) => p.id === id) || HOME_PEN;
  }
  function questText() {
    const q = section.quest;
    if (!q) return '';
    if (q.type === 'escaped') {
      const def = anchorDef(q.anchor);
      if (q.phase === 'led') {
        return `Lead the escaped Farm Pig home to the ${def.village} pen (${Math.round(distTo(def.x, def.z))} m) — 24 SOL`;
      }
      return `Find the escaped Farm Pig (${Math.round(distTo(q.x, q.z))} m, gold marker) and press E to lead it home — 24 SOL`;
    }
    if (q.type === 'race') {
      return `Festival pig race: checkpoint ${Math.min(q.checkpoint + 1, RACE_POINTS.length)}/${RACE_POINTS.length} with your favourite Farm Pig close by · ${q.elapsed.toFixed(0)}s — prize 30 SOL + ribbon`;
    }
    const dest = RESTAURANTS.find((r) => r.id === q.dest) || RESTAURANTS[0];
    return `Restaurant produce order: deliver 1 truffle + 4 crop to the ${dest.name} (${Math.round(distTo(dest.x, dest.z))} m) — 40 SOL`;
  }
  function acceptQuest(type) {
    if (section.quest) return 'One Farm Pig request at a time — finish or abandon the current one first.';
    if (type === 'escaped') {
      let best = HOME_PEN, bestD = Infinity;
      for (const def of PENS) {
        const d = distTo(def.x, def.z);
        if (d < bestD) { bestD = d; best = def; }
      }
      // At Buffalo Bend bias the spawn east, clear of the ranch corrals.
      const ang = best.id === 'buffalo'
        ? Math.PI / 2 + (rng() - 0.5) * 1.8
        : rng() * Math.PI * 2;
      const x = best.x + Math.sin(ang) * 36;
      const z = best.z + Math.cos(ang) * 36;
      section.quest = {
        type, phase: 'loose', anchor: best.id, x, z,
        checkpoint: 0, elapsed: 0, dest: 'meridian', chaseTime: 0,
      };
      escapedActor.place(x, z, rng() * Math.PI * 2);
      escapedActor.mode = 'root';
      escapedActor.timer = 2;
      escapedActor.root.visible = true;
      objective(questText(), 12000);
      persist(true);
      return `A Farm Pig has slipped its ${best.village} pen and is rooting happily somewhere nearby. Follow the gold marker, corner it gently, and press E to lead it home.`;
    }
    if (type === 'race') {
      const fav = favouritePig();
      if (!fav) return 'The festival race needs a favourite Farm Pig — buy a piglet and mark it favourite first.';
      section.quest = {
        type, phase: 'run', anchor: 'home', x: RACE_POINTS[0][0],
        z: RACE_POINTS[0][1], checkpoint: 0, elapsed: 0,
        dest: 'meridian', chaseTime: 0,
      };
      objective(questText(), 12000);
      persist(true);
      return `Festival pig race! Run the gold rings around Meridian Vale with ${pigLabel(fav)} trotting close. Prize: 30 SOL and a festival ribbon.`;
    }
    const dest = absDay() % 2 === 0 ? RESTAURANTS[1] : RESTAURANTS[0];
    section.quest = {
      type: 'produce', phase: 'deliver', anchor: 'home', x: dest.x, z: dest.z,
      checkpoint: 0, elapsed: 0, dest: dest.id, chaseTime: 0,
    };
    objective(questText(), 12000);
    persist(true);
    return `The ${dest.name} wants 1 truffle + 4 crop bundles for a festival menu. Deliver them there for 40 SOL.`;
  }
  function completeQuest(reward, text) {
    section.quest = null;
    questMarker.visible = false;
    escapedActor.root.visible = false;
    rope.visible = false;
    earn(reward);
    if (typeof ctx.gainXp === 'function') ctx.gainXp(12);
    say(`🐷 ${text} (+${reward} SOL)`, 6500);
    objective(`Farm Pig request complete — +${reward} SOL`, 7000);
    persist(true);
    return text;
  }
  function abandonQuest() {
    section.quest = null;
    questMarker.visible = false;
    escapedActor.root.visible = false;
    rope.visible = false;
    persist(true);
    return 'Request set aside. The Farm Pigs carry on wallowing regardless.';
  }
  function deliverProduce() {
    const q = section.quest;
    if (!q || q.type !== 'produce') return 'No produce order is active.';
    const dest = RESTAURANTS.find((r) => r.id === q.dest) || RESTAURANTS[0];
    if (distTo(dest.x, dest.z) > 12) {
      return `Deliver at the ${dest.name} — you are ${Math.round(distTo(dest.x, dest.z))} m away.`;
    }
    if (clampInt(store.goods.truffles) < 1 || clampInt(store.goods.crop) < 4) {
      return `The order needs 1 truffle + 4 crop. You carry ${clampInt(store.goods.truffles)} truffles and ${clampInt(store.goods.crop)} crop.`;
    }
    store.goods.truffles -= 1;
    store.goods.crop -= 4;
    return completeQuest(40,
      `Produce delivered to the ${dest.name}. The cook declares the truffle "worth every muddy step".`);
  }

  // ---- panel ----
  let panelMode = 'journal'; // journal | pen | village:buffalo | village:amber | restaurant:<id>
  let panelBody = null;
  let panelMessage = '';
  function panelContext() {
    const nearHome = distTo(HOME_PEN.x, HOME_PEN.z) <= 16;
    const nearVillage = PENS.slice(0, 2).some((d) => distTo(d.x, d.z) <= 18);
    const rest = RESTAURANTS.find((r) => distTo(r.x, r.z) <= 12) || null;
    return {
      nearHome, nearVillage, rest,
      canBuy: panelMode.startsWith('village:') || nearVillage,
      canSell: nearHome || nearVillage,
      canFeed: nearHome,
      canTruffleSell: nearHome || nearVillage || Boolean(rest),
    };
  }
  function contrastNote() {
    return `<div class="card"><b>🐷 Farm Pig, not wild boar.</b> ` +
      `Farm Pigs are pink, round, floppy-eared and friendly — pen animals, ` +
      `never hunted, always sold live. Wild boar are a different animal: ` +
      `brown, tusked, forest-dwelling and dangerous when cornered. ` +
      `Admire boar from a distance; bring scraps for Farm Pigs.</div>`;
  }
  function herdHtml(c) {
    updateAges();
    if (!section.list.length) {
      return `<p>No Farm Pigs yet. ${section.pen.built
        ? `Buy a piglet (${PIGLET_PRICE} SOL) at the Buffalo Bend or Amberfield pen.`
        : `First build your pen in the Meridian house yard (${PEN_PRICE} SOL + ${PEN_CROP} crop), then buy a piglet at a village pen.`}</p>`;
    }
    const fedToday = section.pen.lastFeedDay === absDay();
    let html = `<h3>Your herd (${section.list.length}/${CAP})${fedToday ? ' · fed today ✓' : ' · not fed today'}</h3>`;
    for (const p of section.list) {
      const price = priceFor(p);
      html += `<div class="card"><b>${esc(pigLabel(p))}</b>${p.favourite ? ' ⭐ favourite' : ''}` +
        ` — ${stageLabel(p)}, ${p.ageDays} days, ${p.weight.toFixed(0)} kg` +
        `${p.decor ? `, wearing a ${p.decor}` : ''}<br>` +
        `<span class="muted">${price
          ? `Live-sale value now: <span class="gold">${price} SOL</span> (wagon to a neighbouring farm).`
          : `Live sale opens at ${SELL_MIN_AGE} days; feed daily to grow weight (value 380–620 SOL by weight/age).`}` +
        `${p.sow ? ` Sow: piglets from ${SOW_MIN_AGE} days, about every ${PIGLET_INTERVAL} fed days.` : ''}` +
        `${p.favourite ? ' Selling your favourite ends the companionship.' : ''}</span><br>` +
        (p.favourite ? '' : `<button data-act="favourite" data-id="${p.id}">⭐ Make favourite</button>`) +
        (price ? `<button data-act="sell-pig" data-id="${p.id}" ${c.canSell ? '' : 'disabled'}>Sell live · ${price} SOL</button>` : '') +
        `</div>`;
    }
    if (!c.canSell && section.list.some((p) => priceFor(p))) {
      html += `<p class="muted">Live sales happen at your pen or a village pen.</p>`;
    }
    return html;
  }
  function favouriteHtml() {
    const fav = favouritePig();
    if (!fav) {
      return `<h3>Favourite Farm Pig</h3><p class="muted">Mark one pig ⭐ favourite and it will follow you around the yard and village, wear a bow or bandana, and sniff out truffles on a lead-rope walk.</p>`;
    }
    const chips = NAME_SUGGESTIONS.map((n) =>
      `<button class="ghost" data-act="name-chip" data-id="${n}">${n}</button>`).join('');
    const decorBtn = (kind, label) => {
      const owned = fav.ownedDecor.includes(kind);
      const wearing = fav.decor === kind;
      return `<button data-act="decor" data-id="${kind}" ${wearing ? 'disabled' : ''}>` +
        `${label}${wearing ? ' ✓' : owned ? '' : ` · ${DECOR_PRICE} SOL`}</button>`;
    };
    return `<h3>⭐ ${esc(pigLabel(fav))}</h3>` +
      `<p>${fav.name ? 'Rename' : 'Give your favourite a name'} — suggested names or your own:</p>` +
      `<p>${chips}</p>` +
      `<p><input type="text" id="pig-name" maxlength="18" placeholder="Farm Pig name" value="${esc(fav.name)}"> ` +
      `<button data-act="save-name">Save name</button></p>` +
      `<p>${decorBtn('bow', '🎀 Bow')}${decorBtn('bandana', '🧣 Bandana')}` +
      `${fav.ownedDecor.includes('ribbon') ? decorBtn('ribbon', '🏅 Festival ribbon') : ''}</p>` +
      (walkActive()
        ? `<p>🦮 Lead-rope truffle walk in progress. Head for the forest (east, past the falls road) — ${esc(pigLabel(fav))} digs every ~45 seconds there. <button data-act="end-walk">End walk</button></p>`
        : `<p><button data-act="truffle-walk">🌰 Truffle walk (lead rope, 10 minutes)</button><br>` +
          `<span class="muted">Your favourite follows anywhere on the rope. In the forest it periodically digs up truffles (sell for ${TRUFFLE_PRICE} SOL) or mushroom snacks.</span></p>`);
  }
  function questsHtml() {
    const q = section.quest;
    if (q) {
      let extra = '';
      if (q.type === 'produce') {
        extra = `<button data-act="deliver">Deliver 1 truffle + 4 crop · 40 SOL</button>`;
      }
      return `<h3>Active request</h3><div class="card">${esc(questText())}<br>` +
        `${extra}<button class="ghost" data-act="quest-abandon">Abandon request</button></div>`;
    }
    const featured = absDay() % 3;
    const offers = [
      ['escaped', '🐷 Escaped Farm Pig', 'Track a runaway pen pig by its gold marker, press E to lead it home. 24 SOL.'],
      ['race', '🏁 Festival pig race', 'Run the gold rings around Meridian Vale with your favourite trotting close. 30 SOL + festival ribbon.'],
      ['produce', '🍽️ Restaurant produce order', 'Deliver 1 truffle + 4 crop to a restaurant kitchen. 40 SOL.'],
    ];
    let html = '<h3>Farm Pig requests (one at a time, featured request rotates daily)</h3>';
    offers.forEach(([type, title, desc], i) => {
      html += `<div class="card"><b>${title}</b>${i === featured ? ' · ⭐ today\'s featured request' : ''}<br>` +
        `<span class="muted">${desc}</span><br>` +
        `<button data-act="quest-accept" data-id="${type}">Accept</button></div>`;
    });
    if (section.pen.bestRaceSec > 0) {
      html += `<p class="muted">Best festival race time: ${section.pen.bestRaceSec.toFixed(0)}s.</p>`;
    }
    return html;
  }
  function panelHtml() {
    const c = panelContext();
    const sol = Math.round(state.sol || 0);
    let html = '';
    if (panelMessage) html += `<div class="card">${esc(panelMessage)}</div>`;
    html += `<p>🪙 <b>${sol} SOL</b> · 🌾 ${clampInt(store.goods.crop)} crop · ` +
      `🍎 ${clampInt(store.goods.fruit)} fruit · 🌰 ${clampInt(store.goods.truffles)} truffles</p>`;
    html += contrastNote();
    if (panelMode.startsWith('village:')) {
      const def = anchorDef(panelMode.split(':')[1]);
      html += `<h3>${esc(def.village)} Farm Pig pen — live sales</h3>` +
        `<p>Pink Farm Pigs wallow and root behind the fence. Piglets need your own pen built first ` +
        `(Meridian house yard, ${PEN_PRICE} SOL + ${PEN_CROP} crop) and grow slowly on daily scraps.</p>` +
        `<p><button data-act="buy-piglet" ${section.pen.built && section.list.length < CAP ? '' : 'disabled'}>Buy piglet · ${PIGLET_PRICE} SOL</button>` +
        `<button data-act="buy-sow" ${section.pen.built && section.list.length < CAP ? '' : 'disabled'}>Buy grown sow · ${SOW_PRICE} SOL</button></p>` +
        `<p class="muted">Piglet: 3 days old, live sale from ${SELL_MIN_AGE} days at 380–620 SOL by weight/age after weeks of feeding. ` +
        `Sow: 35 days old; fed sows of ${SOW_MIN_AGE}+ days produce a piglet about every ${PIGLET_INTERVAL} days (herd cap ${CAP}).` +
        `${section.pen.built ? '' : ' <b>Build your Meridian yard pen before buying.</b>'}` +
        `${section.list.length >= CAP ? ' <b>Your pen is full.</b>' : ''}</p>`;
    }
    if (panelMode === 'pen' || panelMode === 'journal') {
      if (!section.pen.built) {
        html += `<h3>Your Farm Pig pen site — Meridian house yard</h3>` +
          `<p>Stakes mark out a pen with a mud wallow, trough and shelter beside the homestead.</p>` +
          `<p><button data-act="build-pen" ${c.nearHome ? '' : 'disabled'}>Build pen + wallow · ${PEN_PRICE} SOL + ${PEN_CROP} crop</button></p>` +
          (c.nearHome ? '' : '<p class="muted">Travel to the staked yard plot (west of the Meridian house) to build.</p>');
      } else {
        const fedToday = section.pen.lastFeedDay === absDay();
        html += `<h3>Your Farm Pig pen — Meridian house yard</h3>` +
          `<p><button data-act="feed-crop" ${c.canFeed && !fedToday && section.list.length ? '' : 'disabled'}>Feed scraps · 1 crop</button>` +
          `<button data-act="feed-fruit" ${c.canFeed && !fedToday && section.list.length ? '' : 'disabled'}>Feed scraps · 2 fruit</button></p>` +
          `<p class="muted">${fedToday
            ? 'Fed today ✓ — growth happens on fed days; come back tomorrow.'
            : 'One feeding per day for the whole herd. Scraps are crop/fruit only — Farm Pigs here eat garden food.'}` +
          `${c.canFeed ? '' : ' Feeding happens at the pen.'}</p>`;
      }
    }
    if (panelMode.startsWith('restaurant:')) {
      const rest = RESTAURANTS.find((r) => r.id === panelMode.split(':')[1]);
      html += `<h3>${esc(rest ? rest.name : 'Restaurant')} — produce &amp; truffles</h3>` +
        `<p>The kitchen buys truffles at ${TRUFFLE_PRICE} SOL each and posts produce orders for festival menus.</p>`;
    }
    if (c.canTruffleSell) {
      const n = clampInt(store.goods.truffles);
      html += `<p><button data-act="sell-truffle" ${n ? '' : 'disabled'}>Sell 1 truffle · ${TRUFFLE_PRICE} SOL</button>` +
        `<button data-act="sell-truffles-all" ${n ? '' : 'disabled'}>Sell all ${n} truffles · ${n * TRUFFLE_PRICE} SOL</button></p>`;
    }
    html += herdHtml(c);
    html += favouriteHtml();
    html += questsHtml();
    html += `<p class="muted">Slow, friendly farming: piglet ${PIGLET_PRICE} SOL → weeks of scraps → live sale 380–620 SOL. ` +
      `No Farm Pig is ever hunted or slaughtered. Press 9 for this journal anywhere.</p>` +
      `<p><button class="ghost" data-act="close">Leave the pigs to their mud</button></p>`;
    return html;
  }
  function panelTitle() {
    if (panelMode.startsWith('village:')) {
      return `🐷 Farm Pigs — ${anchorDef(panelMode.split(':')[1]).village}`;
    }
    if (panelMode === 'pen') return '🐷 Farm Pigs — Meridian Yard Pen';
    if (panelMode.startsWith('restaurant:')) return '🐷 Farm Pig Produce';
    return '🐷 Farm Pig Journal';
  }
  function rerender() {
    if (panelBody && ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) {
      panelBody.innerHTML = panelHtml();
    }
  }
  function openPanel(mode) {
    if (!ctx.ui || typeof ctx.ui.open !== 'function') return;
    panelMode = mode;
    panelMessage = '';
    ctx.ui.open(panelTitle(), panelHtml(), (body) => {
      panelBody = body;
      body.addEventListener('click', (ev) => {
        const btn = ev.target && ev.target.closest
          ? ev.target.closest('button[data-act]') : null;
        if (!btn || btn.disabled) return;
        handleAction(btn.dataset.act, btn.dataset.id, body);
      });
    });
  }
  function handleAction(act, id, body) {
    if (act === 'close') { if (ctx.ui) ctx.ui.close(); return; }
    if (ctx.shot) {
      panelMessage = 'Screenshot mode: Farm Pig actions are disabled so a staged shot changes nothing.';
      rerender();
      return;
    }
    const c = panelContext();
    if (act === 'name-chip') {
      const input = body && body.querySelector('#pig-name');
      if (input) input.value = id;
      return;
    } else if (act === 'build-pen') {
      if (!c.nearHome) panelMessage = 'Build at the staked yard plot west of the Meridian house.';
      else if (section.pen.built) panelMessage = 'Your Farm Pig pen is already built.';
      else if (clampInt(store.goods.crop) < PEN_CROP) {
        panelMessage = `Building needs ${PEN_CROP} crop bundles for bedding and fencing (you carry ${clampInt(store.goods.crop)}). Harvest fields or buy produce first.`;
      } else if (!spend(PEN_PRICE, 'the Farm Pig pen')) {
        panelMessage = `The pen costs ${PEN_PRICE} SOL + ${PEN_CROP} crop.`;
      } else {
        store.goods.crop -= PEN_CROP;
        section.pen.built = true;
        refreshPenVisual();
        panelMessage = 'Pen built: fence, mud wallow, trough and shelter in the Meridian yard. Buy a piglet at Buffalo Bend or Amberfield.';
        say('🐷 Farm Pig pen built — wallow ready and waiting.', 5200);
        objective('Buy a Farm Pig piglet at Buffalo Bend or Amberfield (90 SOL)', 10000);
        persist(true);
      }
    } else if (act === 'buy-piglet' || act === 'buy-sow') {
      const sow = act === 'buy-sow';
      const price = sow ? SOW_PRICE : PIGLET_PRICE;
      if (!c.canBuy) panelMessage = 'Farm Pigs are bought live at the Buffalo Bend or Amberfield pen.';
      else if (!section.pen.built) panelMessage = 'Build your Meridian yard pen first, so the pig has a home and a wallow.';
      else if (section.list.length >= CAP) panelMessage = `Your pen is full (${CAP} Farm Pigs). Sell one live before buying another.`;
      else if (!spend(price, sow ? 'a grown sow' : 'a Farm Pig piglet')) {
        panelMessage = `That costs ${price} SOL.`;
      } else {
        const first = section.list.length === 0;
        const pig = addPig(sow
          ? { ageDays: 35, weight: 88, sow: true, favourite: first }
          : { ageDays: 3, weight: 8, sow: section.pen.nextId % 2 === 0, favourite: first });
        if (sow && pig) pig.lastPigletAbsDay = absDay() - 7;
        panelMessage = sow
          ? 'A grown sow trots into the wagon, then into your pen. Feed her daily; a piglet may arrive in about a week, then roughly every 14 days.'
          : `A pink piglet squeaks all the way home to your pen.${first ? ' It is your favourite — give it a name below!' : ''} Feed scraps daily; live sale opens at ${SELL_MIN_AGE} days.`;
        say('🐷 New Farm Pig settled into your Meridian yard pen.', 5200);
        persist(true);
      }
    } else if (act === 'feed-crop' || act === 'feed-fruit') {
      panelMessage = c.canFeed
        ? feedHerd(act === 'feed-crop' ? 'crop' : 'fruit')
        : 'Feeding happens at your Meridian yard pen.';
    } else if (act === 'sell-pig') {
      const pig = section.list.find((p) => p.id === Number(id));
      panelMessage = !pig ? 'That Farm Pig is no longer in your herd.'
        : !c.canSell ? 'Live sales happen at your pen or a village pen — the wagon comes to the fence.'
        : sellPig(pig);
    } else if (act === 'favourite') {
      const pig = section.list.find((p) => p.id === Number(id));
      if (pig) {
        for (const p of section.list) p.favourite = p.id === pig.id;
        syncHerdActors();
        panelMessage = `${pigLabel(pig)} is now your favourite. It follows you around the yard and village; name it and pick a decoration below.`;
        persist(true);
      }
    } else if (act === 'save-name') {
      const fav = favouritePig();
      const input = body && body.querySelector('#pig-name');
      const name = input ? String(input.value || '').replace(/[<>"']/g, '').trim().slice(0, 18) : '';
      if (!fav) panelMessage = 'Mark a favourite Farm Pig first.';
      else if (!name) panelMessage = 'Type a name, or tap a suggested one.';
      else {
        fav.name = name;
        syncHerdActors();
        panelMessage = `${name} the Farm Pig it is. The name floats above your favourite so you can spot it in the mud.`;
        say(`🐷 ${name} the Farm Pig approves of the name.`, 4200);
        persist(true);
      }
    } else if (act === 'decor') {
      const fav = favouritePig();
      if (!fav) panelMessage = 'Decorations are for your favourite Farm Pig.';
      else if (!fav.ownedDecor.includes(id)) {
        if (!spend(DECOR_PRICE, `a ${id} for your Farm Pig`)) {
          panelMessage = `A ${id} costs ${DECOR_PRICE} SOL.`;
        } else {
          fav.ownedDecor.push(id);
          fav.decor = id;
          syncHerdActors();
          panelMessage = `${pigLabel(fav)} now wears a ${id}. Very smart. The mud disagrees, but only slightly.`;
          persist(true);
        }
      } else {
        fav.decor = id;
        syncHerdActors();
        panelMessage = `${pigLabel(fav)} now wears the ${id}.`;
        persist(true);
      }
    } else if (act === 'truffle-walk') {
      const fav = favouritePig();
      const actor = fav ? ownedActors.get(fav.id) : null;
      if (!fav || !actor) panelMessage = 'You need a favourite Farm Pig for a truffle walk.';
      else if (distTo(actor.x, actor.z) > 30 && distTo(HOME_PEN.x, HOME_PEN.z) > 30) {
        panelMessage = `Start the walk near ${pigLabel(fav)} at your pen, so the lead rope can be clipped on.`;
      } else {
        section.pen.followUntil = absMinute() + 240;
        digTimer = 18;
        panelMessage = `Lead rope clipped on. ${pigLabel(fav)} will follow anywhere for 10 minutes. Head east into the forest (x 300–520, z 120–520); digging happens about every 45 seconds there.`;
        objective(`Truffle walk: lead ${pigLabel(fav)} into the eastern forest`, 12000);
        say(`🐷 ${pigLabel(fav)} sniffs the breeze, ready for truffles.`, 4600);
        persist(true);
      }
    } else if (act === 'end-walk') {
      section.pen.followUntil = 0;
      rope.visible = false;
      panelMessage = 'Lead rope unclipped. Your favourite will amble home to the pen.';
      persist(true);
    } else if (act === 'sell-truffle' || act === 'sell-truffles-all') {
      const n = clampInt(store.goods.truffles);
      if (!c.canTruffleSell) panelMessage = 'Truffles sell at a Farm Pig pen or a restaurant.';
      else if (!n) panelMessage = 'No truffles in your pack. Take your favourite on a forest truffle walk.';
      else {
        const sold = act === 'sell-truffle' ? 1 : n;
        store.goods.truffles -= sold;
        earn(sold * TRUFFLE_PRICE);
        panelMessage = `Sold ${sold} truffle${sold > 1 ? 's' : ''} for ${sold * TRUFFLE_PRICE} SOL. The kitchen sends its compliments to your pig.`;
        say(panelMessage, 4600);
        persist(true);
      }
    } else if (act === 'quest-accept') {
      panelMessage = acceptQuest(id);
    } else if (act === 'quest-abandon') {
      panelMessage = abandonQuest();
    } else if (act === 'deliver') {
      panelMessage = deliverProduce();
    } else return;
    rerender();
  }

  // ---- runtime state for step() ----
  let digTimer = 45;
  let prevWalk = walkActive();
  let lastDaySeen = absDay();
  let visTimer = 0;
  let objectiveTimer = 0;
  if (section.quest && section.quest.type === 'escaped') {
    escapedActor.place(section.quest.x, section.quest.z, 0);
    escapedActor.root.visible = true;
  }
  function followActor(actor, dt, t, stopDist = 2.6, maxSpeed = 8) {
    const p = playerPos();
    const d = Math.hypot(p.x - actor.x, p.z - actor.z);
    if (d > 75) {
      // Lead-rope catch-up so a fast rider never loses the pig forever.
      actor.place(p.x + 3, p.z + 2, actor.yaw);
      actor.speedNow = 0;
    } else if (d > stopDist) {
      moveActor(actor, p.x, p.z, clamp(d * 1.15, 2.2, maxSpeed), dt);
    } else {
      actor.speedNow = 0;
      actor.yaw = angleLerp(actor.yaw, Math.atan2(p.x - actor.x, p.z - actor.z), dt * 4);
      actor.place(actor.x, actor.z, actor.yaw);
    }
    animatePig(actor, dt, t);
    return d;
  }
  function updateRope(actor) {
    if (!actor) { rope.visible = false; return; }
    const p = playerPos();
    const pos = ropeGeo.attributes.position;
    pos.setXYZ(0, p.x, heightAt(p.x, p.z) + 1.15, p.z);
    pos.setXYZ(1, actor.x,
      heightAt(actor.x, actor.z) + 0.78 * actor.scaleNow, actor.z);
    pos.needsUpdate = true;
    rope.visible = true;
  }

  function step(dt, elapsed) {
    if (!(dt > 0)) return;
    const stepDt = Math.min(dt, 0.25);
    const t = Number.isFinite(elapsed) ? elapsed : 0;
    const p = playerPos();

    // Calendar-day rollover: ageing, gentle feeding reminder near home.
    const dayNow = absDay();
    if (dayNow !== lastDaySeen) {
      lastDaySeen = dayNow;
      updateAges();
      syncHerdActors();
      if (section.list.length && section.pen.lastFeedDay < dayNow &&
          distTo(HOME_PEN.x, HOME_PEN.z) < 90 && !ctx.shot) {
        say('🐷 Your Farm Pigs are waiting by the trough for today\'s scraps (1 crop or 2 fruit).', 5200);
      }
      persist(false);
    }

    // Distance-gated visibility (cheap on phone GPUs).
    visTimer -= stepDt;
    if (visTimer <= 0) {
      visTimer = 0.5;
      for (const def of PENS) {
        const near = distTo(def.x, def.z) < 285 || (staged && def.id === 'home');
        const vis = penVisuals[def.id];
        if (def.id === 'home') {
          vis.group.visible = near && (section.pen.built || staged);
          stakes.visible = near && !section.pen.built && !staged;
        } else {
          vis.group.visible = near;
        }
        if (vis.sign) vis.sign.visible = near;
      }
      for (const actor of ambientPigs) {
        actor.root.visible = distTo(actor.x, actor.z) < 285;
      }
      const fav = favouritePig();
      for (const pig of section.list) {
        const actor = ownedActors.get(pig.id);
        if (actor) {
          actor.root.visible = !staged &&
            (pig.favourite || distTo(actor.x, actor.z) < 285);
        }
      }
      if (fav && staged) {
        const actor = ownedActors.get(fav.id);
        if (actor) actor.root.visible = false;
      }
    }

    // Ambient village pigs: only animate pens the player can see.
    for (const actor of ambientPigs) {
      if (actor.root.visible && distTo(actor.x, actor.z) < 120) {
        penWander(actor, stepDt, t);
      }
    }
    // Stage pigs wallow for the screenshot.
    if (staged) {
      for (const actor of stagePigs) {
        actor.speedNow = 0;
        animatePig(actor, stepDt, t);
      }
    }

    // Owned herd + favourite following rules.
    const fav = favouritePig();
    const favActor = fav ? ownedActors.get(fav.id) : null;
    const raceActive = Boolean(section.quest && section.quest.type === 'race');
    const walking = walkActive();
    if (prevWalk && !walking && !ctx.shot) {
      section.pen.followUntil = 0;
      if (fav) say(`🐷 The lead-rope walk is over — ${pigLabel(fav)} ambles home toward the pen.`, 4600);
      persist(false);
    }
    prevWalk = walking;
    const nearBase = distTo(HOME_PEN.x, HOME_PEN.z) < 62 ||
      Math.hypot(p.x - 150, p.z - 60) < 62;
    for (const pig of section.list) {
      const actor = ownedActors.get(pig.id);
      if (!actor || staged) continue;
      if (pig.favourite && (walking || raceActive || nearBase)) {
        actor.mode = 'follow';
        followActor(actor, stepDt, t, 2.6, raceActive ? 8.5 : 8);
      } else if (pig.favourite &&
          Math.hypot(actor.x - HOME_PEN.x, actor.z - HOME_PEN.z) > 9) {
        actor.mode = 'travel';
        moveActor(actor, HOME_PEN.x, HOME_PEN.z + 3.5, 3.4, stepDt);
        animatePig(actor, stepDt, t);
      } else if (distTo(actor.x, actor.z) < 125) {
        penWander(actor, stepDt, t);
      } else {
        actor.speedNow = 0;
      }
    }

    // Truffle sniffing: forest only, favourite on the rope, ~45 s checks.
    if (walking && fav && favActor && !ctx.shot) {
      const inForest = p.x >= FOREST.x1 && p.x <= FOREST.x2 &&
        p.z >= FOREST.z1 && p.z <= FOREST.z2;
      if (inForest && Math.hypot(p.x - favActor.x, p.z - favActor.z) < 16) {
        digTimer -= stepDt;
        if (digTimer <= 0) {
          digTimer = 45;
          favActor.digTimer = 1.8;
          sparkle.position.set(
            favActor.x + Math.sin(favActor.yaw) * 0.9,
            heightAt(favActor.x, favActor.z),
            favActor.z + Math.cos(favActor.yaw) * 0.9);
          sparkle.visible = true;
          sparkleTimer = 2.8;
          const roll = rng();
          if (roll < 0.4) {
            store.goods.truffles = clampInt(store.goods.truffles) + 1;
            if (typeof ctx.gainXp === 'function') ctx.gainXp(4);
            say(`🌰 ${pigLabel(fav)} digs furiously and unearths a truffle! Pack: ${store.goods.truffles} (sells for ${TRUFFLE_PRICE} SOL at a pen or restaurant).`, 6000);
            objective(`Truffle found — ${store.goods.truffles} in pack, ${TRUFFLE_PRICE} SOL each at a pen/restaurant`, 8000);
            persist(true);
          } else if (roll < 0.75) {
            store.goods.treats = clampInt(store.goods.treats) + 1;
            say(`🍄 ${pigLabel(fav)} digs up a fat mushroom — packed as a partner treat. No truffle this time.`, 5200);
            persist(false);
          } else {
            say(`🐷 ${pigLabel(fav)} digs up a very interesting root, snorts at it, and trots on.`, 4600);
          }
        }
      }
    }
    if (sparkleTimer > 0) {
      sparkleTimer -= stepDt;
      sparkle.rotation.y += stepDt * 3;
      sparkle.position.y = heightAt(sparkle.position.x, sparkle.position.z) +
        Math.sin(t * 5) * 0.08;
      if (sparkleTimer <= 0) sparkle.visible = false;
    }

    // Quest runtime: escaped pig, race checkpoints, markers, rope.
    const q = section.quest;
    let ropeTarget = null;
    if ((walking || raceActive) && favActor && !staged) ropeTarget = favActor;
    if (q && q.type === 'escaped') {
      const def = anchorDef(q.anchor);
      escapedActor.root.visible = true;
      if (q.phase === 'loose') {
        const dPlayer = Math.hypot(p.x - escapedActor.x, p.z - escapedActor.z);
        if (dPlayer < 7.5) {
          q.chaseTime += stepDt;
          const speed = q.chaseTime > 18 ? 3.1 : 4.7; // it tires, kindly
          let fx = escapedActor.x - p.x, fz = escapedActor.z - p.z;
          const fl = Math.hypot(fx, fz) || 1;
          fx /= fl; fz /= fl;
          if (Math.hypot(escapedActor.x - def.x, escapedActor.z - def.z) > 58) {
            fx += (def.x - escapedActor.x) / 58;
            fz += (def.z - escapedActor.z) / 58;
            const l2 = Math.hypot(fx, fz) || 1;
            fx /= l2; fz /= l2;
          }
          escapedActor.mode = 'flee';
          moveActor(escapedActor,
            escapedActor.x + fx * 6, escapedActor.z + fz * 6, speed, stepDt);
        } else {
          escapedActor.timer -= stepDt;
          if (escapedActor.timer <= 0) {
            escapedActor.mode = rng() < 0.5 ? 'root' : 'wander';
            escapedActor.tx = q.x + (rng() - 0.5) * 14;
            escapedActor.tz = q.z + (rng() - 0.5) * 14;
            escapedActor.timer = 3 + rng() * 4;
          }
          if (escapedActor.mode === 'wander') {
            const d = moveActor(escapedActor, escapedActor.tx, escapedActor.tz, 1.6, stepDt);
            if (d < 0.5) { escapedActor.mode = 'root'; escapedActor.speedNow = 0; }
          } else escapedActor.speedNow = 0;
        }
        q.x = escapedActor.x;
        q.z = escapedActor.z;
        questMarker.position.set(escapedActor.x,
          heightAt(escapedActor.x, escapedActor.z), escapedActor.z);
        questMarker.visible = true;
      } else { // led home
        escapedActor.mode = 'follow';
        followActor(escapedActor, stepDt, t, 2.8, 7.5);
        ropeTarget = escapedActor;
        q.x = escapedActor.x;
        q.z = escapedActor.z;
        questMarker.position.set(def.x, heightAt(def.x, def.z), def.z);
        questMarker.visible = true;
        if (Math.hypot(escapedActor.x - def.x, escapedActor.z - def.z) < 9.5) {
          completeQuest(24,
            `The escaped Farm Pig is home in the ${def.village} pen, straight into the wallow as if nothing happened.`);
        }
      }
      if (section.quest === q) animatePig(escapedActor, stepDt, t);
    } else if (q && q.type === 'race') {
      q.elapsed += stepDt;
      const point = RACE_POINTS[Math.min(q.checkpoint, RACE_POINTS.length - 1)];
      questMarker.position.set(point[0], heightAt(point[0], point[1]), point[1]);
      questMarker.visible = true;
      const favNear = favActor &&
        Math.hypot(favActor.x - point[0], favActor.z - point[1]) < 14;
      if (Math.hypot(p.x - point[0], p.z - point[1]) < 4.6 && favNear) {
        q.checkpoint += 1;
        if (q.checkpoint >= RACE_POINTS.length) {
          const secs = q.elapsed;
          if (!section.pen.bestRaceSec || secs < section.pen.bestRaceSec) {
            section.pen.bestRaceSec = secs;
          }
          if (fav) {
            if (!fav.ownedDecor.includes('ribbon')) fav.ownedDecor.push('ribbon');
            fav.decor = 'ribbon';
            syncHerdActors();
          }
          completeQuest(30,
            `Festival pig race finished in ${secs.toFixed(0)}s with ${fav ? pigLabel(fav) : 'your favourite'} — ribbon awarded, crowd delighted, pig unbothered.`);
        } else {
          say(`🏁 Checkpoint ${q.checkpoint}/${RACE_POINTS.length} — ${q.elapsed.toFixed(0)}s. Keep your Farm Pig close!`, 3600);
          objective(questText(), 9000);
          persist(false);
        }
      }
    } else if (q && q.type === 'produce') {
      const dest = RESTAURANTS.find((r) => r.id === q.dest) || RESTAURANTS[0];
      questMarker.position.set(dest.x, heightAt(dest.x, dest.z), dest.z);
      questMarker.visible = true;
    } else {
      questMarker.visible = false;
    }
    if (questMarker.visible) {
      questMarker.rotation.y += stepDt * 1.6;
      questMarker.position.y += Math.sin(t * 3) * 0.002;
    }
    updateRope(ropeTarget);

    objectiveTimer -= stepDt;
    if (objectiveTimer <= 0) {
      objectiveTimer = 2.4;
      if (section.quest && !ctx.shot) objective(questText(), 2600);
    }
  }

  function interact() {
    if (ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) return null;
    const candidates = [];
    const q = section.quest;
    if (q && q.type === 'escaped' && q.phase === 'loose') {
      const d = distTo(escapedActor.x, escapedActor.z);
      if (d < 3.6) {
        candidates.push({
          label: 'E — Lead the escaped Farm Pig home',
          dist: d * 0.4,
          action: () => {
            q.phase = 'led';
            say('🐷 Rope on, scraps promised — the escaped Farm Pig trots along happily. Lead it back to its pen.', 5600);
            objective(questText(), 12000);
            persist(true);
          },
        });
      }
    }
    for (const def of PENS.slice(0, 2)) {
      const d = distTo(def.signX, def.signZ);
      if (d < 6.5) {
        candidates.push({
          label: `E — Farm Pigs, live sales (${def.village})`,
          dist: d,
          action: () => openPanel(`village:${def.id}`),
        });
      }
    }
    {
      const d = distTo(HOME_PEN.signX, HOME_PEN.signZ);
      const dPen = distTo(HOME_PEN.x, HOME_PEN.z);
      const dd = Math.min(d, dPen);
      if (dd < 7) {
        candidates.push({
          label: section.pen.built
            ? 'E — Your Farm Pig pen (feed, sell live, truffle walk)'
            : `E — Build a Farm Pig pen here (${PEN_PRICE} SOL + ${PEN_CROP} crop)`,
          dist: dd,
          action: () => openPanel('pen'),
        });
      }
    }
    for (const rest of RESTAURANTS) {
      const d = distTo(rest.x, rest.z);
      if (d < 5.5) {
        candidates.push({
          label: 'E — Farm Pig produce & truffles (restaurant)',
          dist: d,
          action: () => openPanel(`restaurant:${rest.id}`),
        });
      }
    }
    if (!candidates.length) return null;
    candidates.sort((a, b) => a.dist - b.dist);
    return candidates[0];
  }

  function key(code) {
    if (code !== 'Digit9') return false;
    if (ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) return false;
    openPanel('journal');
    return true;
  }

  function stage(name) {
    if (name !== 'pigs' && name !== 'farmPigs' && name !== 'farm-pigs') return null;
    staged = true;
    if (ctx.ui && ctx.ui.close) ctx.ui.close();
    refreshPenVisual();
    homeVisual.group.visible = true;
    stakes.visible = false;
    if (homeVisual.sign) homeVisual.sign.visible = true;
    for (const actor of ownedActors.values()) actor.root.visible = false;
    // Three pink piglets wallowing, favourite with a bow at the fence.
    const wx = HOME_PEN.x + HOME_PEN.wallow[0];
    const wz = HOME_PEN.z + HOME_PEN.wallow[1];
    const spots = [
      { x: wx - 0.9, z: wz + 0.5, yaw: 0.7, s: 0.5 },
      { x: wx + 0.8, z: wz - 0.4, yaw: -1.9, s: 0.56 },
      { x: wx + 0.1, z: wz + 1.2, yaw: 2.6, s: 0.44 },
    ];
    spots.forEach((spot, i) => {
      const actor = stagePigs[i];
      actor.scaleNow = spot.s;
      actor.root.scale.setScalar(spot.s);
      actor.mode = 'wallow';
      actor.muddy = 999;
      actor.setDecor('');
      actor.setName('');
      actor.place(spot.x, spot.z, spot.yaw);
      actor.root.visible = true;
    });
    const favActor = stagePigs[3];
    favActor.scaleNow = 1.02;
    favActor.root.scale.setScalar(1.02);
    favActor.mode = 'root';
    favActor.muddy = 30;
    favActor.setDecor('bow');
    favActor.setName('Rosie');
    if (favActor.nameSprite) {
      favActor.nameSprite.scale.set(2.3 / 1.02, 0.58 / 1.02, 1);
      favActor.nameSprite.position.y = 1.5 / 1.02;
    }
    favActor.place(HOME_PEN.x + 2.6, HOME_PEN.z + 3.8, 0.25);
    favActor.root.visible = true;
    const px = HOME_PEN.x - 0.5, pz = HOME_PEN.z + 4.2;
    const heading = Math.atan2(HOME_PEN.x - px, HOME_PEN.z - pz);
    return {
      pos: [px, pz],
      heading,
      camYaw: heading + Math.PI - 0.7,
      camPitch: 0.35,
      camDist: 7.5,
      camLook: 1.5,
      phase: 1,
      objective: 'Farm pigs — pink, friendly, and very fond of mud',
    };
  }

  const herdSummary = () => {
    updateAges();
    return section.list.map((p) => ({
      id: p.id, name: p.name, label: pigLabel(p), stage: stageLabel(p),
      ageDays: p.ageDays, weight: Math.round(p.weight * 10) / 10,
      favourite: p.favourite, decor: p.decor, sow: p.sow,
      fedDays: p.fedDays, liveSalePrice: priceFor(p),
    }));
  };
  const debug = {
    herd: herdSummary,
    ambient: ambientPigs.length,
    grantPig: () => {
      if (section.list.length < CAP) {
        section.pen.built = true;
        refreshPenVisual();
        const hasFav = Boolean(favouritePig());
        addPig({
          ageDays: 3, weight: 8, sow: false,
          favourite: !hasFav, name: hasFav ? '' : 'Rosie',
          decor: hasFav ? '' : 'bow',
        });
        persist(true);
      }
      return herdSummary();
    },
    truffles: () => clampInt(store.goods.truffles),
    pen: () => ({ ...section.pen, x: HOME_PEN.x, z: HOME_PEN.z }),
    quest: () => (section.quest ? { ...section.quest, text: questText() } : null),
    walkActive,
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
