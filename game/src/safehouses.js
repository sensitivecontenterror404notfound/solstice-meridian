// SOLSTICE MERIDIAN — safe houses & house ownership: one house near each
// village. The Meridian Vale homestead is free and owned from the start;
// the other four are bought with SOL at rising tiers (cottage, teak house,
// ranch house, lodge estate). An owned house offers manual save slots (x3),
// sleep until morning, wardrobe access, shared valley storage, partner
// rest & feed, and a daily garden-income collect. Unowned houses show a
// FOR SALE sign and a buy panel only — no safe-house functions until owned.
// Original code. English UI. Local build only; nothing talks to a server.
//
// Contract: createSafehouses(ctx) ->
//   {group, step, interact, key, moveOverride, stage, debug}
// HOUSE_DEFS is exported for the furniture module (positions + capacity).
// No hotkey is claimed (H/L/O/V/G/T/E/Q are taken); everything happens
// through the E interact prompt at the house door. stage('safehouse')
// frames the Meridian Vale homestead exterior and stage('estate') frames
// the Pinewatch lodge estate with its FOR SALE sign — panels never open
// in staging, so screenshots stay gameplay-only.
//
// Persistence notes: slots copy the main save ('solstice-meridian') into
// 'solstice-meridian-slot-N'. Loading writes a slot back, sets the
// 'solstice-autostart' session flag and reloads. Ownership, storage, the
// free daily rest and garden-collect dates live in store.safehouses and
// ride the normal autosave. Saves from before ownership existed have no
// `owned` map and migrate to owning only the free Meridian homestead.
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './worldHeightfield.js';

const MAIN_KEY = 'solstice-meridian';
const SLOT_KEY = (n) => `solstice-meridian-slot-${n}`;
const GOODS = [
  ['meat', 'Meat'], ['hides', 'Hides'], ['antlers', 'Antlers'],
  ['wool', 'Wool'], ['horn', 'Horn'], ['fish', 'Fish'],
  ['crop', 'Crops'], ['treats', 'Treats'],
];
const PARTNER_KINDS = [['horse', 'Horse'], ['dog', 'Dog'], ['eagle', 'Eagle']];
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// Tier perks that are actually implemented: garden SOL collected once per
// calendar day at that house, and the partner-rest bond bonus. Sleep fully
// heals at every tier; storage is one shared stash across owned houses.
// Ranch/estate also carry labelled stable + trophy-room spaces (flavour
// spaces only — no separate stable/trophy mechanics).
const TIERS = {
  homestead: { label: 'Homestead', garden: 8, bondBonus: 6 },
  cottage: { label: 'Simple Cottage', garden: 10, bondBonus: 5 },
  teak: { label: 'Teak House', garden: 22, bondBonus: 7 },
  ranch: { label: 'Ranch House', garden: 45, bondBonus: 9 },
  estate: { label: 'Lodge Estate', garden: 120, bondBonus: 12 },
};

// One house per village, 30–32 m from the centre at a distinct bearing,
// clear of notice boards, shops and (at Buffalo Bend) the ranch corrals
// (x 388–452, z −284…−236), so that house sits south of the corral fence
// facing the board plaza instead of the village centre. capacity is the
// furniture-slot count for the tier.
const HOUSE_BASE = [
  { id: 'meridian', village: 'Meridian Vale', name: 'Meridian Vale Homestead', tier: 'homestead', price: 0, capacity: 14, cx: 150, cz: 60, x: 120, z: 62, accent: 0xf4c44e },
  { id: 'amberfield', village: 'Amberfield', name: 'Amberfield Cottage', tier: 'cottage', price: 2500, capacity: 10, cx: -260, cz: -180, x: -235, z: -161, accent: 0xe8a83c },
  { id: 'riverlight', village: 'Riverlight Dock', name: 'Riverlight Teak House', tier: 'teak', price: 7500, capacity: 18, cx: -230, cz: 500, x: -254, z: 480, accent: 0x2e8f86 },
  { id: 'buffalo', village: 'Buffalo Bend', name: 'Buffalo Bend Ranch House', tier: 'ranch', price: 18000, capacity: 22, cx: 420, cz: -260, x: 408, z: -230, accent: 0xc65a35, front: [0, 1] },
  { id: 'pinewatch', village: 'Pinewatch', name: 'Pinewatch Lodge Estate', tier: 'estate', price: 85000, capacity: 28, cx: 620, cz: 620, x: 634, z: 648, accent: 0x3f7a4d },
];
for (const h of HOUSE_BASE) {
  if (!h.front) {
    const dx = h.cx - h.x, dz = h.cz - h.z, len = Math.hypot(dx, dz) || 1;
    h.front = [dx / len, dz / len];
  }
  h.door = { x: h.x + h.front[0] * 4.6, z: h.z + h.front[1] * 4.6 };
  h.y = heightAt(h.x, h.z);
}

// Public house definitions for sibling modules (furniture placement).
// Positions match the built houses below; door is the interact point and
// front is the unit facing vector (local +z of the house group).
export const HOUSE_DEFS = HOUSE_BASE.map((h) => ({
  id: h.id, village: h.village, name: h.name, tier: h.tier,
  price: h.price, x: h.x, z: h.z, cx: h.cx, cz: h.cz,
  door: { x: h.door.x, z: h.door.z },
  front: [h.front[0], h.front[1]],
  capacity: h.capacity,
}));

const HOUSES = HOUSE_BASE.map((h) => ({
  ...h,
  door: { x: h.door.x, z: h.door.z },
  front: [h.front[0], h.front[1]],
  tierLabel: TIERS[h.tier].label,
  garden: TIERS[h.tier].garden,
  bondBonus: TIERS[h.tier].bondBonus,
}));

const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clampInt = (v, max = 99999) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
};
const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const fmtSol = (n) => `${Math.round(n).toLocaleString('en-US')} SOL`;

export function createSafehouses(ctx) {
  const store = ctx.store || (ctx.store = {});
  const calendar = ctx.calendar || {};
  const say = typeof ctx.say === 'function' ? ctx.say : () => {};

  // ---- sanitise persisted safe-house state ----
  if (!isPlainObject(store.goods)) store.goods = {};
  for (const [key] of GOODS) store.goods[key] = clampInt(store.goods[key]);
  const rawSection = isPlainObject(store.safehouses) ? store.safehouses : {};
  const rawStorage = isPlainObject(rawSection.storage) ? rawSection.storage : {};
  const rawOwned = isPlainObject(rawSection.owned) ? rawSection.owned : {};
  const rawCollect = isPlainObject(rawSection.lastCollect) ? rawSection.lastCollect : {};
  const section = {
    storage: Object.fromEntries(GOODS.map(([key]) => [key, clampInt(rawStorage[key])])),
    lastRestDay: typeof rawSection.lastRestDay === 'string' ? rawSection.lastRestDay : '',
    // Migration: saves without an owned map own only the free main house.
    // The Meridian homestead is always owned; unknown ids are dropped.
    owned: Object.fromEntries(HOUSES.map((h) => [
      h.id, h.id === 'meridian' ? true : rawOwned[h.id] === true,
    ])),
    lastCollect: Object.fromEntries(HOUSES.map((h) => [
      h.id, typeof rawCollect[h.id] === 'string' ? rawCollect[h.id] : '',
    ])),
  };
  store.safehouses = section;

  const isOwned = (house) => section.owned[house.id] === true;

  function persist() {
    if (ctx.shot || typeof ctx.save !== 'function') return;
    try { ctx.save(); } catch (e) { /* save is best-effort */ }
  }
  function todayKey() {
    return calendar.dateKey ||
      `${calendar.year}-${calendar.month}-${calendar.day}`;
  }

  // ---- house meshes per house + 5 sign sprites ----
  const group = new THREE.Group();
  group.name = 'safehouses';
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const roofGeo = new THREE.ConeGeometry(5.6, 2.4, 4);
  const postGeo = new THREE.CylinderGeometry(0.09, 0.11, 1.25, 10);
  const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({
    color, roughness: opts.rough ?? 0.9, flatShading: Boolean(opts.flat),
    emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.glow ?? 0,
  });
  const wallMat = mat(0xe8d9b8);
  const deckMat = mat(0x8a5a34);
  const darkWoodMat = mat(0x5d3b22);
  const crateMat = mat(0xa8763e);
  const stoneMat = mat(0x8d8578);
  const windowMat = mat(0xffd9a0, { emissive: 0xffb45e, glow: 0.85, rough: 0.4 });
  const barrelGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.9, 18);
  const hoopGeo = new THREE.CylinderGeometry(0.365, 0.365, 0.08, 18);
  const roofMat = mat(0x5d3b22, { flat: true }); // pyramid roof keeps facets

  // Per-house sign: FOR SALE + price + tier while unowned, house name once
  // owned. Redrawn in place on purchase so the world updates immediately.
  const signUpdaters = new Map();
  function makeSign(house) {
    if (typeof document === 'undefined') {
      const material = new THREE.SpriteMaterial({
        color: isOwned(house) ? 0xf4c44e : 0xc65a35, transparent: true,
      });
      signUpdaters.set(house.id, () => {
        material.color.setHex(isOwned(house) ? 0xf4c44e : 0xc65a35);
      });
      return material;
    }
    const c = document.createElement('canvas');
    c.width = 640; c.height = 160;
    const g = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const fitFont = (text, weight, size, family) => {
      let s = size;
      g.font = `${weight} ${s}px ${family}`;
      while (s > 20 && g.measureText(text).width > 588) {
        s -= 2;
        g.font = `${weight} ${s}px ${family}`;
      }
    };
    const draw = () => {
      const owned = isOwned(house);
      g.fillStyle = owned ? '#2e1c10' : '#3a1408';
      g.fillRect(0, 0, 640, 160);
      g.strokeStyle = owned ? '#f4c44e' : '#ff9a3c';
      g.lineWidth = 8; g.strokeRect(10, 10, 620, 140);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const main = owned ? house.name : `FOR SALE — ${fmtSol(house.price)}`;
      g.fillStyle = owned ? '#ffe9b0' : '#ffd9a0';
      fitFont(main, '700', 60, 'Georgia, serif');
      g.fillText(main, 320, 62);
      const sub = owned
        ? (house.id === 'meridian'
          ? 'SAFE HOUSE · your free main house'
          : `SAFE HOUSE · ${house.tierLabel}`)
        : `${house.tierLabel} · ${house.village}`;
      g.fillStyle = '#e8d9b8';
      fitFont(sub, 'italic', 34, 'Georgia, serif');
      g.fillText(sub, 320, 122);
      tex.needsUpdate = true;
    };
    draw();
    signUpdaters.set(house.id, draw);
    return new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  }
  function updateSign(house) {
    const update = signUpdaters.get(house.id);
    if (update) update();
  }

  const lanternMats = [];
  function box(parent, material, x, y, z, w, h, d, opts = {}) {
    const m = new THREE.Mesh(boxGeo, material);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.rz) m.rotation.z = opts.rz;
    m.castShadow = Boolean(opts.shadow);
    m.receiveShadow = Boolean(opts.receive);
    parent.add(m);
    return m;
  }

  for (const house of HOUSES) {
    const lodge = new THREE.Group();
    lodge.position.set(house.x, house.y, house.z);
    // Local +z is the open front, turned toward the village (or plaza).
    lodge.rotation.y = Math.atan2(house.front[0], house.front[1]);
    group.add(lodge);
    const accentMat = mat(house.accent, { rough: 0.75 });

    box(lodge, deckMat, 0, -0.1, 0.6, 8.2, 0.9, 8.6, { receive: true }); // deck + porch
    box(lodge, darkWoodMat, 0, 0.27, 4.94, 8.3, 0.18, 0.16);             // deck fascia
    for (const sx of [-1, 1]) {
      box(lodge, darkWoodMat, sx * 4.14, 0.27, 0.6, 0.16, 0.18, 8.6);
    }
    for (let i = 0; i < 6; i++) { // deck plank seams, near-flush
      box(lodge, darkWoodMat, 0, 0.355, -3.1 + i * 1.42, 8.0, 0.025, 0.055);
    }
    for (const [fx, fz] of [[-3.7, 4.55], [3.7, 4.55], [-3.7, -3.55], [3.7, -3.55], [0, -3.55]]) {
      box(lodge, stoneMat, fx, -0.42, fz, 0.95, 0.85, 0.95); // foundation piers
    }
    for (const sx of [-1, 1]) { // porch side rails, centre entry left open
      box(lodge, darkWoodMat, sx * 2.85, 1.28, 4.72, 2.15, 0.1, 0.1);
      box(lodge, darkWoodMat, sx * 3.92, 1.28, 3.95, 0.1, 0.1, 1.65);
      for (const bx of [1.95, 2.85, 3.75]) box(lodge, darkWoodMat, sx * bx, 0.82, 4.72, 0.07, 0.88, 0.07);
      for (const bz of [3.35, 3.95, 4.55]) box(lodge, darkWoodMat, sx * 3.92, 0.82, bz, 0.07, 0.88, 0.07);
      box(lodge, darkWoodMat, sx * 3.92, 0.88, 4.72, 0.16, 1.05, 0.16);
      box(lodge, accentMat, sx * 3.92, 1.44, 4.72, 0.24, 0.09, 0.24);
    }
    box(lodge, accentMat, 0, 0.38, 4.35, 1.7, 0.045, 0.85); // welcome mat
    box(lodge, deckMat, 0, 0.16, 5.18, 2.3, 0.24, 0.72, { receive: true }); // entry steps
    box(lodge, stoneMat, 0, 0.02, 5.72, 2.7, 0.28, 0.72, { receive: true });
    box(lodge, wallMat, 0, 1.95, -3, 7.3, 3.2, 0.32, { shadow: true });  // back wall
    box(lodge, wallMat, -3.5, 1.95, 0, 0.32, 3.2, 6.3, { shadow: true }); // side walls
    box(lodge, wallMat, 3.5, 1.95, 0, 0.32, 3.2, 6.3, { shadow: true });
    box(lodge, accentMat, 0, 3.25, 3, 7.3, 0.62, 0.32, { shadow: true }); // front lintel, open below
    for (const sx of [-1, 1]) { // front posts carry the lintel corners
      box(lodge, darkWoodMat, sx * 3.5, 1.65, 3, 0.34, 2.62, 0.34, { shadow: true });
      box(lodge, accentMat, sx * 3.5, 2.88, 3, 0.46, 0.16, 0.46);
      box(lodge, stoneMat, sx * 3.5, 0.42, 3, 0.5, 0.18, 0.5);
    }
    // Framed glowing windows: both side walls + back wall, glass proud
    // of the frame, mullions proud of the glass (no coplanar faces).
    for (const sx of [-1, 1]) {
      box(lodge, darkWoodMat, sx * 3.68, 2.2, -0.6, 0.08, 1.16, 1.26);
      box(lodge, windowMat, sx * 3.72, 2.2, -0.6, 0.06, 0.98, 1.08);
      box(lodge, darkWoodMat, sx * 3.76, 2.2, -0.6, 0.05, 0.98, 0.08);
      box(lodge, darkWoodMat, sx * 3.76, 2.2, -0.6, 0.05, 0.08, 1.08);
      box(lodge, darkWoodMat, sx * 3.72, 1.58, -0.6, 0.18, 0.1, 1.4);
    }
    box(lodge, darkWoodMat, 1.6, 2.2, -3.18, 1.26, 1.16, 0.08);
    box(lodge, windowMat, 1.6, 2.2, -3.22, 1.08, 0.98, 0.06);
    box(lodge, darkWoodMat, 1.6, 2.2, -3.26, 0.08, 0.98, 0.05);
    box(lodge, darkWoodMat, 1.6, 2.2, -3.26, 1.08, 0.08, 0.05);
    box(lodge, darkWoodMat, 1.6, 1.58, -3.22, 1.4, 0.1, 0.18);
    for (const sx of [-1, 1]) {
      for (const by of [1.0, 3.28]) box(lodge, darkWoodMat, sx * 3.68, by, 0, 0.07, 0.13, 6.1);
      box(lodge, darkWoodMat, sx * 3.58, 1.95, -3.08, 0.3, 3.2, 0.3); // rear corner boards
      // shutters + flower box on the side window
      for (const sd of [-1, 1]) {
        box(lodge, accentMat, sx * 3.7, 2.2, -0.6 + sd * 0.92, 0.07, 1.24, 0.44);
        for (const ly of [1.82, 2.2, 2.58]) box(lodge, darkWoodMat, sx * 3.75, ly, -0.6 + sd * 0.92, 0.05, 0.07, 0.38);
      }
      box(lodge, darkWoodMat, sx * 3.82, 1.42, -0.6, 0.3, 0.2, 1.35);
      for (const fz of [-1.05, -0.6, -0.15]) {
        const bloom = box(lodge, fz === -0.6 ? accentMat : mat(0x5d9448), sx * 3.84, 1.6, fz, 0.26, 0.22, 0.3);
        bloom.rotation.y = 0.4;
      }
    }
    for (const by of [1.0, 3.28]) box(lodge, darkWoodMat, 0, by, -3.18, 7.1, 0.13, 0.07);
    // Sliding barn door parked open on its rail (front stays walkable).
    box(lodge, darkWoodMat, 0, 2.92, 3.22, 6.9, 0.12, 0.12);
    box(lodge, accentMat, -2.35, 1.62, 3.14, 1.95, 2.5, 0.1, { shadow: true });
    for (const sd of [-1, 1]) {
      box(lodge, darkWoodMat, -2.35, 1.62, 3.21, 2.65, 0.2, 0.05, { rz: sd * 0.9 });
      box(lodge, darkWoodMat, -2.35 + sd * 0.55, 2.82, 3.2, 0.1, 0.34, 0.08);
    }
    box(lodge, darkWoodMat, -2.35, 2.78, 3.21, 1.95, 0.18, 0.05);
    box(lodge, darkWoodMat, -2.35, 0.48, 3.21, 1.95, 0.18, 0.05);
    box(lodge, mat(0x33363e, { rough: 0.55 }), -1.52, 1.62, 3.24, 0.09, 0.55, 0.07);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, 4.75, 0);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.08, 1, 0.92); // real eaves overhang on all four sides
    roof.castShadow = true;
    lodge.add(roof);
    box(lodge, accentMat, 0, 3.5, 3.3, 7.95, 0.18, 0.2);                 // eave trim
    box(lodge, accentMat, 0, 3.5, -3.3, 7.95, 0.18, 0.2);
    for (const sx of [-1, 1]) {
      box(lodge, accentMat, sx * 3.8, 3.5, 0, 0.2, 0.18, 6.75);
    }
    for (const t of [0.3, 0.55, 0.78]) { // shingle-course ledges stepping in
      const hw = 4.28 * (1 - t) + 0.05, hd = 3.64 * (1 - t) + 0.05;
      const by = 3.55 + 2.4 * t;
      for (const sz of [-1, 1]) {
        box(lodge, darkWoodMat, 0, by, sz * hd, hw * 2, 0.09, 0.16);
        box(lodge, darkWoodMat, sz * hw, by, 0, 0.16, 0.09, hd * 2);
      }
    }
    box(lodge, darkWoodMat, 0, 5.98, 0, 0.36, 0.22, 0.36, { ry: Math.PI / 4 }); // finial
    box(lodge, accentMat, 0, 6.16, 0, 0.2, 0.18, 0.2, { ry: Math.PI / 4 });
    box(lodge, stoneMat, 2.2, 5.0, -1.6, 0.7, 1.7, 0.7, { shadow: true }); // chimney
    box(lodge, darkWoodMat, 2.2, 4.42, -1.6, 1.05, 0.16, 1.05); // flashing collar
    box(lodge, stoneMat, 2.2, 5.9, -1.6, 0.92, 0.18, 0.92);
    box(lodge, darkWoodMat, 2.2, 6.08, -1.6, 0.48, 0.2, 0.48);
    // Bed seen through the open front: frame, mattress, blanket, pillows.
    box(lodge, darkWoodMat, -1.9, 0.56, -1.1, 1.7, 0.42, 3.4);
    box(lodge, wallMat, -1.9, 0.89, -1.1, 1.56, 0.24, 3.24);
    box(lodge, accentMat, -1.9, 1.03, -0.55, 1.62, 0.13, 2.0);
    box(lodge, wallMat, -2.28, 1.08, -2.35, 0.68, 0.18, 0.6);
    box(lodge, wallMat, -1.52, 1.08, -2.35, 0.68, 0.18, 0.6);
    box(lodge, darkWoodMat, -1.9, 1.05, -2.74, 1.74, 1.25, 0.14);
    box(lodge, accentMat, -1.9, 1.72, -2.74, 1.82, 0.12, 0.2);
    box(lodge, accentMat, 0.1, 0.42, -0.4, 0.85, 0.05, 2.6); // rug beside the bed
    box(lodge, wallMat, 0.1, 0.45, -0.4, 0.6, 0.03, 2.3);
    box(lodge, darkWoodMat, -1.9, 0.82, 0.72, 1.74, 0.95, 0.14); // footboard
    box(lodge, accentMat, -1.9, 1.34, 0.72, 1.82, 0.11, 0.2);
    box(lodge, wallMat, -1.9, 1.12, 0.28, 1.62, 0.09, 0.42); // blanket fold
    box(lodge, darkWoodMat, 1.55, 0.78, 0.9, 1.25, 0.09, 0.8); // side table
    for (const [lx, lz] of [[1.05, 0.6], [2.05, 0.6], [1.05, 1.2], [2.05, 1.2]]) {
      box(lodge, darkWoodMat, lx, 0.55, lz, 0.09, 0.42, 0.09);
    }
    box(lodge, crateMat, 0.75, 0.62, 1.35, 0.52, 0.1, 0.52); // stool seat
    for (const [lx, lz] of [[0.58, 1.18], [0.92, 1.18], [0.58, 1.52], [0.92, 1.52]]) {
      box(lodge, darkWoodMat, lx, 0.48, lz, 0.08, 0.28, 0.08);
    }
    box(lodge, mat(0xffc46b, { emissive: 0xff9a2e, glow: 1.5 }), 1.85, 1.02, 0.72, 0.26, 0.36, 0.26);
    box(lodge, darkWoodMat, 1.85, 1.24, 0.72, 0.34, 0.07, 0.34);
    box(lodge, darkWoodMat, 1.85, 0.8, 0.72, 0.34, 0.07, 0.34);
    box(lodge, crateMat, 2.3, 1.0, -1.85, 1.3, 1.3, 1.3, { ry: 0.3, shadow: true }); // storage crates
    box(lodge, darkWoodMat, 2.3, 1.62, -1.85, 1.38, 0.12, 1.38, { ry: 0.3 });
    box(lodge, darkWoodMat, 2.3, 0.98, -1.85, 1.36, 0.11, 1.36, { ry: 0.3 });
    box(lodge, crateMat, 2.24, 2.04, -1.8, 0.8, 0.8, 0.8, { ry: -0.14, shadow: true });
    box(lodge, darkWoodMat, 2.24, 2.42, -1.8, 0.86, 0.1, 0.86, { ry: -0.14 });
    const barrel = new THREE.Mesh(barrelGeo, crateMat);
    barrel.position.set(2.85, 0.8, 0.6);
    barrel.castShadow = true;
    lodge.add(barrel);
    for (const hy of [0.55, 1.05]) {
      const hoop = new THREE.Mesh(hoopGeo, darkWoodMat);
      hoop.position.set(2.85, hy, 0.6);
      lodge.add(hoop);
    }
    box(lodge, darkWoodMat, 2.85, 1.27, 0.6, 0.58, 0.06, 0.58, { ry: 0.4 }); // barrel lid
    for (const px of [-6.05, -4.7, -3.35]) { // hitching rail on three posts
      const post = new THREE.Mesh(postGeo, darkWoodMat);
      post.position.set(px, 0.62, 4.3);
      post.castShadow = true;
      lodge.add(post);
      box(lodge, darkWoodMat, px, 1.29, 4.3, 0.24, 0.09, 0.24);
    }
    box(lodge, darkWoodMat, -4.7, 1.16, 4.3, 2.95, 0.14, 0.14);          // hitching rail
    box(lodge, darkWoodMat, -4.7, 0.68, 4.3, 2.95, 0.11, 0.11);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.085, 8, 22), crateMat);
    coil.position.set(-3.35, 0.92, 4.48); coil.castShadow = true; lodge.add(coil);
    box(lodge, mat(0x707880, { rough: 0.55 }), -5.6, 0.24, 4.75, 0.52, 0.48, 0.52); // water bucket
    box(lodge, mat(0x3d8fbf, { rough: 0.3 }), -5.6, 0.47, 4.75, 0.44, 0.05, 0.44);
    const lanternMat = mat(0xffc46b, { emissive: 0xff9a2e, glow: 1.7 });
    lanternMats.push({ house, material: lanternMat });
    box(lodge, darkWoodMat, 2.9, 2.92, 3.34, 0.09, 0.09, 0.62);          // lantern bracket + chain
    box(lodge, darkWoodMat, 2.9, 2.74, 3.6, 0.045, 0.3, 0.045);
    box(lodge, darkWoodMat, 2.9, 2.6, 3.6, 0.46, 0.08, 0.46);
    box(lodge, lanternMat, 2.9, 2.34, 3.6, 0.34, 0.46, 0.34);            // porch lantern
    box(lodge, darkWoodMat, 2.9, 2.08, 3.6, 0.42, 0.07, 0.42);
    box(lodge, darkWoodMat, 0, 4.12, 3.76, 4.5, 1.22, 0.1); // sign backing board
    box(lodge, accentMat, 0, 4.78, 3.76, 4.6, 0.13, 0.16); // sign cap rail
    for (const sx of [-1, 1]) { // struts from porch posts to the board
      box(lodge, darkWoodMat, sx * 2.72, 3.28, 3.38, 0.1, 1.9, 0.1,
        { rz: sx * -0.68, rx: 0.34 });
    }
    const sign = new THREE.Sprite(makeSign(house));
    sign.position.set(0, 4.12, 3.86);
    sign.scale.set(4.3, 1.075, 1); // face seated on the backing board
    lodge.add(sign);
  }

  // ---- ownership: buying and garden income ----
  function buyHouse(house) {
    if (isOwned(house)) return `You already own the ${house.name}.`;
    if (ctx.shot) return 'Buying is disabled in screenshot mode.';
    if (typeof ctx.spendSol !== 'function') {
      return 'Buying is unavailable right now — no payment route is connected.';
    }
    if (!ctx.spendSol(house.price, house.name)) {
      const have = Math.round((ctx.state && ctx.state.sol) || 0);
      return `Not enough SOL for the ${house.name} — it costs ${fmtSol(house.price)} ` +
        `and you carry ${fmtSol(have)}. Earn the difference from deliveries, hunting and sales.`;
    }
    section.owned[house.id] = true;
    updateSign(house);
    persist();
    const message = `You bought the ${house.name} (${house.tierLabel}) for ${fmtSol(house.price)}. ` +
      'Save slots, sleep, wardrobe, shared storage, partner rest and garden income are now yours here.';
    say(message, 7000);
    return message;
  }

  function gardenReady(house) {
    return isOwned(house) && section.lastCollect[house.id] !== todayKey();
  }
  function collectGarden(house) {
    if (!isOwned(house)) return 'Buy this house before collecting its garden income.';
    if (ctx.shot) return 'Garden income is disabled in screenshot mode.';
    if (!gardenReady(house)) {
      return `Today's garden income at the ${house.name} is already collected. ` +
        'Come back tomorrow — missed days do not accumulate.';
    }
    section.lastCollect[house.id] = todayKey();
    if (typeof ctx.addSol === 'function') ctx.addSol(house.garden);
    else if (ctx.state) ctx.state.sol = Math.max(0, (ctx.state.sol || 0) + house.garden);
    persist();
    const message = `Collected ${fmtSol(house.garden)} of garden income at the ${house.name}.`;
    say(message, 5000);
    return message;
  }

  // ---- save slots ----
  function readSlot(n) {
    try {
      const parsed = JSON.parse(localStorage.getItem(SLOT_KEY(n)) || 'null');
      if (!isPlainObject(parsed) || !isPlainObject(parsed.data)) return null;
      return {
        savedAt: Number.isFinite(parsed.savedAt) ? parsed.savedAt : 0,
        label: typeof parsed.label === 'string' ? parsed.label : 'Saved game',
        data: parsed.data,
      };
    } catch (e) { return null; }
  }
  function saveSlot(n, house) {
    if (ctx.shot) return 'Save slots are disabled in screenshot mode.';
    try {
      if (typeof ctx.save === 'function') ctx.save();
      const data = JSON.parse(localStorage.getItem(MAIN_KEY) || 'null');
      if (!isPlainObject(data)) {
        return 'Nothing to save yet — the main save could not be written.';
      }
      const label = `${calendar.label || todayKey()} · ${house.name} Safe House`;
      localStorage.setItem(SLOT_KEY(n),
        JSON.stringify({ savedAt: Date.now(), label, data }));
      return `Saved to slot ${n} at ${house.name}.`;
    } catch (e) {
      return 'Save failed — browser storage is unavailable or full.';
    }
  }
  // main.js autosaves on beforeunload, which would overwrite the restored
  // save during the reload. Swallow writes to the main key until the page
  // unloads (restored after a few seconds if the reload never happens).
  function guardUnloadSave() {
    try {
      if (typeof Storage === 'undefined' || !Storage.prototype) return;
      const proto = Storage.prototype;
      if (proto.__solsticeGuarded) return;
      const original = proto.setItem;
      proto.__solsticeGuarded = true;
      proto.setItem = function (key, value) {
        if (key === MAIN_KEY) return;
        return original.call(this, key, value);
      };
      setTimeout(() => {
        proto.setItem = original;
        delete proto.__solsticeGuarded;
      }, 4000);
    } catch (e) { /* guard is best-effort; the reload still proceeds */ }
  }
  function loadSlot(n) {
    if (ctx.shot) return 'Save slots are disabled in screenshot mode.';
    const slot = readSlot(n);
    if (!slot) return `Slot ${n} is empty.`;
    try {
      localStorage.setItem(MAIN_KEY, JSON.stringify(slot.data));
      sessionStorage.setItem('solstice-autostart', '1');
      guardUnloadSave();
      location.reload();
      return `Loading slot ${n}…`;
    } catch (e) {
      return 'Load failed — browser storage is unavailable.';
    }
  }
  function deleteSlot(n) {
    if (ctx.shot) return 'Save slots are disabled in screenshot mode.';
    try {
      localStorage.removeItem(SLOT_KEY(n));
      return `Slot ${n} deleted.`;
    } catch (e) {
      return 'Delete failed — browser storage is unavailable.';
    }
  }

  // ---- sleep, storage, partner rest ----
  function sleepUntilMorning(house) {
    // Coming 06:00: same day if before 06:00, otherwise the next day.
    if (!(calendar.hour < 6)) {
      calendar.day = (calendar.day || 1) + 1;
      if (calendar.day > DAYS_IN_MONTH[(calendar.month || 1) - 1]) {
        calendar.day = 1;
        calendar.month = (calendar.month || 1) + 1;
        if (calendar.month > 12) {
          calendar.month = 1;
          calendar.year = (calendar.year || 2027) + 1;
        }
      }
    }
    calendar.hour = 6;
    calendar.minute = 0;
    if (typeof ctx.setPhase === 'function') ctx.setPhase(0);
    if (ctx.state) {
      ctx.state.hp = 100;
      ctx.state.stamina = 100;
    }
    if (typeof ctx.heal === 'function') ctx.heal(100);
    persist();
    say(`You sleep at the ${house.name} and wake at dawn, ` +
      `fully rested. (${calendar.day}/${calendar.month}/${calendar.year}, 06:00)`, 6000);
    if (ctx.ui) ctx.ui.close();
  }

  function moveGood(key, amount) {
    // amount > 0 deposits into storage; amount < 0 withdraws.
    const carried = clampInt(store.goods[key]);
    const stored = clampInt(section.storage[key]);
    const moved = amount > 0
      ? Math.min(amount, carried)
      : -Math.min(-amount, stored);
    if (!moved) return 0;
    store.goods[key] = carried - moved;
    section.storage[key] = stored + moved;
    persist();
    return moved;
  }
  function moveAllGoods(direction) {
    let total = 0;
    for (const [key] of GOODS) {
      const carried = clampInt(store.goods[key]);
      const stored = clampInt(section.storage[key]);
      if (direction > 0 && carried) {
        section.storage[key] = stored + carried;
        store.goods[key] = 0;
        total += carried;
      } else if (direction < 0 && stored) {
        store.goods[key] = carried + stored;
        section.storage[key] = 0;
        total += stored;
      }
    }
    if (total) persist();
    return total;
  }

  function tamedPartners() {
    const partners = isPlainObject(store.partners) ? store.partners : {};
    return PARTNER_KINDS
      .map(([key, label]) => ({ key, label, rec: partners[key] }))
      .filter((p) => isPlainObject(p.rec) && p.rec.tamed)
      .map((p) => ({
        ...p,
        name: typeof p.rec.name === 'string' && p.rec.name.trim()
          ? p.rec.name.trim() : p.label,
        bond: clampInt(p.rec.bond, 100),
      }));
  }
  function restPartners(house) {
    const partners = tamedPartners();
    if (!partners.length) return 'No partners to rest yet.';
    let fed = false;
    if (clampInt(store.goods.treats) > 0) {
      store.goods.treats = clampInt(store.goods.treats) - 1;
      fed = true;
    } else if (section.lastRestDay !== todayKey()) {
      section.lastRestDay = todayKey();
    } else {
      return 'No carried treats left, and today\'s free rest is already used. ' +
        'Bring treats tomorrow, or sleep until morning.';
    }
    for (const p of partners) {
      p.rec.bond = Math.min(100, clampInt(p.rec.bond, 100) + house.bondBonus);
    }
    if (typeof ctx.heal === 'function') ctx.heal(25);
    else if (ctx.state) ctx.state.hp = Math.min(100, (ctx.state.hp || 0) + 25);
    persist();
    const names = partners.map((p) => p.name).join(', ');
    const message = fed
      ? `${names} rest${partners.length === 1 ? 's' : ''} and share a treat ` +
        `at the ${house.name}. Bond +${house.bondBonus} each, you recover 25 HP.`
      : `${names} rest${partners.length === 1 ? 's' : ''} at the ${house.name} ` +
        `(free rest for today). Bond +${house.bondBonus} each, you recover 25 HP.`;
    say(message, 6000);
    return message;
  }

  // ---- panel ----
  let currentHouse = HOUSES[0];
  let panelBody = null;
  let message = '';
  let confirmLoad = 0; // slot number awaiting load confirmation, 0 = none

  function statusLine(house) {
    if (house.id === 'meridian') {
      return `Tier: ${house.tierLabel} · Your free main house — owned from the start`;
    }
    return isOwned(house)
      ? `Tier: ${house.tierLabel} · Owned`
      : `Tier: ${house.tierLabel} · For sale — ${fmtSol(house.price)}`;
  }

  // Only implemented perks are claimed. Stable/trophy at ranch/estate are
  // labelled spaces; their working bonus is the higher rest bond.
  function perksHtml(house) {
    const lines = [
      'Manual save slots ×3, sleep until 06:00 with full HP and stamina, and wardrobe access',
      'Shared valley storage — one stash, reachable at every house you own',
      `Partner rest &amp; feed here: bond +${house.bondBonus} to each partner`,
      `Garden income: ${fmtSol(house.garden)} collected once per calendar day at this house (missed days do not accumulate)`,
      `Furniture capacity: ${house.capacity} slots`,
      'Rescue respawn: you return to your nearest owned house',
    ];
    if (house.tier === 'ranch' || house.tier === 'estate') {
      lines.push('Labelled stable space and trophy-room space ' +
        '(spaces only, no separate mechanics yet — the higher partner-rest bond above is the working bonus)');
    }
    return lines.map((line) => `<div>· ${line}</div>`).join('');
  }

  function slotHtml(n) {
    const slot = readSlot(n);
    const disabled = ctx.shot ? ' disabled' : '';
    const when = slot && slot.savedAt
      ? new Date(slot.savedAt).toLocaleString() : '';
    const head = slot
      ? `<b>Slot ${n}</b> — ${esc(slot.label)}` +
        (when ? `<div class="muted">Saved ${esc(when)}</div>` : '')
      : `<b>Slot ${n}</b> — <span class="muted">Empty</span>`;
    let loadButtons;
    if (!slot) {
      loadButtons = `<button data-act="load" data-id="${n}" disabled>Load</button>`;
    } else if (confirmLoad === n) {
      loadButtons =
        `<button data-act="load-confirm" data-id="${n}"${disabled}>Confirm load — replaces current progress</button>` +
        `<button data-act="load-cancel" class="ghost">Cancel</button>`;
    } else {
      loadButtons = `<button data-act="load" data-id="${n}"${disabled}>Load</button>`;
    }
    return `<div class="card">${head}<div style="margin-top:6px">` +
      `<button data-act="save" data-id="${n}"${disabled}>Save to slot ${n}</button>` +
      loadButtons +
      `<button data-act="delete" data-id="${n}" class="ghost"${slot ? disabled : ' disabled'}>Delete</button>` +
      `</div></div>`;
  }

  function unownedPanelHtml(house, state) {
    const have = Math.round(state.sol ?? 0);
    const short = house.price - have;
    return `<div class="card"><span class="gold">${esc(statusLine(house))}</span></div>` +
      `<p class="muted">${esc(calendar.label || todayKey())} · You carry ${fmtSol(have)}</p>` +
      `<p>This ${esc(house.tierLabel.toLowerCase())} in ${esc(house.village)} is for sale. ` +
      `Full safe-house functions — save slots, sleep, wardrobe, shared storage, partner rest ` +
      `and garden income — unlock when you own it. Nothing here can be used yet.</p>` +
      `<h3>What ownership gives you</h3>${perksHtml(house)}` +
      `<h3>Price</h3>` +
      `<p><b>${fmtSol(house.price)}</b>` +
      (short > 0
        ? ` <span class="muted">— you need ${fmtSol(short)} more. Deliveries, hunting and market sales earn SOL.</span>`
        : ' <span class="muted">— you can afford this house.</span>') +
      `</p>` +
      (ctx.shot
        ? '<p class="muted">Screenshot mode: buying is disabled so a staged shot can never spend your SOL.</p>'
        : '') +
      `<button data-act="buy"${ctx.shot ? ' disabled' : ''}>Buy the ${esc(house.name)} — ${fmtSol(house.price)}</button>`;
  }

  function panelHtml() {
    const house = currentHouse;
    const state = ctx.state || {};
    const head = (message ? `<div class="card"><span class="gold">${esc(message)}</span></div>` : '');
    if (!isOwned(house)) return head + unownedPanelHtml(house, state);

    const partners = tamedPartners();
    const treats = clampInt(store.goods.treats);
    const freeRest = section.lastRestDay !== todayKey();
    const partnerList = partners.length
      ? partners.map((p) =>
          `<div>${esc(p.name)} <span class="muted">(${p.label})</span> — bond <b>${p.bond}/100</b></div>`).join('')
      : '<p class="muted">No partners yet — tame a horse, dog and eagle out in the valley.</p>';
    const restNote = !partners.length
      ? 'Rest &amp; feed unlocks once a partner is tamed.'
      : treats > 0
        ? `Uses 1 carried treat (you carry ${treats}). Bond +${house.bondBonus} to each partner, you recover 25 HP.`
        : freeRest
          ? `No carried treats — today's free rest is available. Bond +${house.bondBonus} to each partner, you recover 25 HP.`
          : 'No carried treats, and today\'s free rest is used. Withdraw treats from storage or sleep.';
    const storageRows = GOODS.map(([key, label]) => {
      const carried = clampInt(store.goods[key]);
      const stored = clampInt(section.storage[key]);
      return `<div style="display:flex;align-items:center;gap:8px;padding:2px 0">` +
        `<span style="flex:1">${label}</span>` +
        `<span class="muted">carried <b>${carried}</b> · stored <b>${stored}</b></span>` +
        `<button data-act="withdraw1" data-id="${key}" class="ghost"${stored ? '' : ' disabled'}>−1 take</button>` +
        `<button data-act="deposit1" data-id="${key}"${carried ? '' : ' disabled'}>+1 store</button></div>`;
    }).join('');
    const ready = gardenReady(house);
    return head +
      `<div class="card"><span class="gold">${esc(statusLine(house))}</span></div>` +
      `<p class="muted">${esc(calendar.label || todayKey())} · ` +
      `HP ${Math.round(state.hp ?? 100)}/100 · Stamina ${Math.round(state.stamina ?? 100)}/100 · ` +
      `${fmtSol(state.sol ?? 0)}</p>` +
      `<p>Your own ${esc(house.tierLabel.toLowerCase())} in ${esc(house.village)}. ` +
      `Missions, partners, wardrobe, money, reputation, legend clues and fate choices ` +
      `persist in your save and never disappear. Autosave runs on mission completion.</p>` +
      `<h3>House perks</h3>${perksHtml(house)}` +
      `<h3>Garden income</h3>` +
      `<button data-act="garden"${ready && !ctx.shot ? '' : ' disabled'}>` +
      (ready
        ? `Collect garden income — ${fmtSol(house.garden)}`
        : `Garden income collected today — ${fmtSol(house.garden)} again tomorrow`) +
      `</button>` +
      (ctx.shot
        ? '<p class="muted">Screenshot mode: garden income is disabled so a staged shot can never change your SOL.</p>'
        : '<p class="muted">Collected once per calendar day at this house; missed days do not accumulate.</p>') +
      `<h3>Manual save slots</h3>` +
      (ctx.shot
        ? '<p class="muted">Screenshot mode: save, load and delete are disabled so a staged shot can never touch your real saves.</p>'
        : '<p class="muted">Saving copies your current progress into the slot. Loading asks for confirmation, then restarts from that slot.</p>') +
      [1, 2, 3].map(slotHtml).join('') +
      `<h3>Rest</h3>` +
      `<button data-act="sleep">Sleep until morning (06:00)</button>` +
      `<button data-act="wardrobe" class="ghost">Wardrobe — change clothes</button>` +
      `<p class="muted">Sleeping advances the calendar to the next 06:00 and fully restores HP and stamina.</p>` +
      `<h3>Valley storage</h3>` +
      `<p class="muted">One shared stash: goods stored here can be withdrawn at any safe house you own.</p>` +
      `<button data-act="deposit-all">Deposit all goods</button>` +
      `<button data-act="withdraw-all" class="ghost">Withdraw all</button>` +
      storageRows +
      `<h3>Partner rest &amp; feed</h3>${partnerList}` +
      `<div style="margin-top:6px"><button data-act="rest"${partners.length ? '' : ' disabled'}>Rest &amp; feed partners</button></div>` +
      `<p class="muted">${restNote}</p>`;
  }

  function rerender() {
    if (panelBody && ctx.ui && ctx.ui.isOpen()) panelBody.innerHTML = panelHtml();
  }

  function openPanel(house) {
    if (!ctx.ui || typeof ctx.ui.open !== 'function') return;
    currentHouse = house;
    message = '';
    confirmLoad = 0;
    ctx.ui.open(`${house.name} · ${house.tierLabel}`, panelHtml(), (body) => {
      panelBody = body;
      body.addEventListener('click', (ev) => {
        const btn = ev.target && ev.target.closest
          ? ev.target.closest('button[data-act]') : null;
        if (!btn || btn.disabled) return;
        const act = btn.dataset.act;
        const id = btn.dataset.id;
        // Unowned houses expose only the buy action; every safe-house
        // function below is unreachable until the house is owned.
        if (act === 'buy') { message = buyHouse(currentHouse); confirmLoad = 0; }
        else if (!isOwned(currentHouse)) return;
        else if (act === 'garden') { message = collectGarden(currentHouse); }
        else if (act === 'save') { message = saveSlot(Number(id), currentHouse); confirmLoad = 0; }
        else if (act === 'load') { confirmLoad = Number(id); message = ''; }
        else if (act === 'load-cancel') { confirmLoad = 0; message = ''; }
        else if (act === 'load-confirm') { confirmLoad = 0; message = loadSlot(Number(id)); }
        else if (act === 'delete') { message = deleteSlot(Number(id)); confirmLoad = 0; }
        else if (act === 'sleep') { sleepUntilMorning(currentHouse); return; }
        else if (act === 'wardrobe') {
          if (typeof ctx.openWardrobe === 'function') ctx.openWardrobe(currentHouse.id);
          return;
        } else if (act === 'deposit-all') {
          const total = moveAllGoods(1);
          message = total ? `Stored ${total} goods in the valley stash.` : 'Nothing carried to deposit.';
        } else if (act === 'withdraw-all') {
          const total = moveAllGoods(-1);
          message = total ? `Withdrew ${total} goods from the valley stash.` : 'The valley stash is empty.';
        } else if (act === 'deposit1') {
          message = moveGood(id, 1) ? '' : 'None carried to store.';
        } else if (act === 'withdraw1') {
          message = moveGood(id, -1) ? '' : 'None stored to take.';
        } else if (act === 'rest') {
          message = restPartners(currentHouse);
        } else return;
        rerender();
      });
    });
  }

  // ---- contract ----
  function playerPos() {
    return (ctx.state && ctx.state.pos) || { x: 0, z: 0 };
  }

  function step(dt, elapsed) {
    // Near-zero cost: five distance checks; only the nearest lantern
    // within 45 m flickers, everything else is static geometry.
    const p = playerPos();
    let nearest = null;
    let nearestDist = 45;
    for (const entry of lanternMats) {
      const d = Math.hypot(p.x - entry.house.x, p.z - entry.house.z);
      if (d < nearestDist) { nearestDist = d; nearest = entry; }
    }
    if (nearest) {
      const t = elapsed || 0;
      nearest.material.emissiveIntensity =
        1.65 + Math.sin(t * 11 + nearest.house.x) * 0.22 + Math.sin(t * 23.7) * 0.1;
    }
  }

  function interact() {
    if (ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) return null;
    const p = playerPos();
    let best = null;
    for (const house of HOUSES) {
      const dist = Math.hypot(p.x - house.door.x, p.z - house.door.z);
      if (dist <= 5 && (!best || dist < best.dist)) {
        best = {
          label: isOwned(house)
            ? `E — ${house.name} · save slots, sleep, storage, partner rest`
            : `E — ${house.name} FOR SALE · ${fmtSol(house.price)} (${house.tierLabel})`,
          action: () => openPanel(house),
          dist,
        };
      }
    }
    return best;
  }

  function frameHouse(house, objective, frontDist, sideDist, camDist, camPitch, camLook) {
    const side = [house.front[1], -house.front[0]];
    const px = house.door.x + house.front[0] * frontDist + side[0] * sideDist;
    const pz = house.door.z + house.front[1] * frontDist + side[1] * sideDist;
    const heading = Math.atan2(house.x - px, house.z - pz);
    return {
      pos: [px, pz],
      heading,
      camYaw: heading + Math.PI,
      camPitch,
      camDist,
      camLook,
      phase: 1,
      objective,
    };
  }

  function stage(name) {
    if (name === 'safehouse' || name === 'safe-house') {
      // Meridian Vale homestead, front facing east — framing unchanged.
      return frameHouse(HOUSES[0],
        'Safe house — save slots, sleep, storage, partner rest',
        3.4, 1.7, 12.5, 0.28, 2.4);
    }
    if (name === 'estate') {
      // Pinewatch lodge estate with its FOR SALE sign (shown while the
      // house is unowned, as on a fresh save) — no panel, gameplay only.
      const house = HOUSES.find((h) => h.id === 'pinewatch');
      return frameHouse(house,
        `Pinewatch Lodge Estate — FOR SALE ${fmtSol(house.price)} · ` +
        `${house.tierLabel} tier, garden ${fmtSol(house.garden)}/day`,
        4.2, 2.2, 14, 0.24, 2.6);
    }
    return null;
  }

  function respawnPoint() {
    // Nearest owned house door; Meridian is always owned, so this always
    // resolves even on a fresh or migrated save.
    const p = playerPos();
    let best = null;
    for (const house of HOUSES) {
      if (!isOwned(house)) continue;
      const dist = Math.hypot(p.x - house.door.x, p.z - house.door.z);
      if (!best || dist < best.dist) best = { house, dist };
    }
    const house = best ? best.house : HOUSES[0];
    return { x: house.door.x, z: house.door.z, label: `${house.name} safe house` };
  }

  const debug = {
    get houses() {
      return HOUSES.map((h) => ({
        id: h.id, village: h.village, name: h.name, tier: h.tier,
        price: h.price, capacity: h.capacity, owned: isOwned(h),
        x: h.x, z: h.z,
        door: { x: Math.round(h.door.x * 10) / 10, z: Math.round(h.door.z * 10) / 10 },
        distFromCentre: Math.round(Math.hypot(h.x - h.cx, h.z - h.cz) * 10) / 10,
      }));
    },
    get storage() { return { ...section.storage }; },
    get lastRestDay() { return section.lastRestDay; },
    get lastCollect() { return { ...section.lastCollect }; },
    owned: () => ({ ...section.owned }),
    // Test hook: grants ownership without payment (sign + save updated).
    debugGrant: (id) => {
      const house = HOUSES.find((h) => h.id === id);
      if (!house) return null;
      section.owned[house.id] = true;
      updateSign(house);
      persist();
      rerender();
      return { id: house.id, owned: true };
    },
    respawnPoint,
    slots: () => [1, 2, 3].map((n) => {
      const slot = readSlot(n);
      return slot
        ? { slot: n, savedAt: slot.savedAt, label: slot.label }
        : { slot: n, savedAt: null, label: null };
    }),
    openPanel: (id) => {
      const house = HOUSES.find((h) => h.id === id) || HOUSES[0];
      openPanel(house);
      return house.id;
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
