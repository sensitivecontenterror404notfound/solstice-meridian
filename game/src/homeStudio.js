// SOLSTICE MERIDIAN — Home Studio: furniture, decorating and house building
// for houses the player owns. The home is where the core loop lands:
//   earn (courier runs, hunting, fishing, ranch and garden income)
//   -> decorate (500 catalogued furniture variants, five village styles)
//   -> explore (partners rest at home; map desk boosts courier pay)
//   -> legend hunt (trophy displays show what the valley legends cost you)
// Original code, English UI, local build only; nothing talks to a server.
//
// Contract: createHomeStudio(ctx) ->
//   {group, step, interact, key, moveOverride: () => false, stage, debug}
// ctx = {scene, state, player, keys, shot, params, store, calendar, ui, say,
//        gainXp, addSol, spendSol, damage, heal, save, teleport,
//        setObjective, openWardrobe, grantClothing, getCamYaw, setPhase}
//
// Houses come from HOUSE_DEFS in safehouses.js (sibling-owned). The import
// is via namespace so a missing/renamed export can never break module
// linking; a defensive fallback table matching the agreed coordinates and
// capacities is used until/unless the real export is present. Ownership is
// read live from store.safehouses.owned every time it matters, so module
// load order against safehouses.js does not matter.
//
// Honest shape of the feature: each house gains an open-front "dollhouse"
// annex behind the lodge (offset opposite the front direction, ~9.5 m;
// beside the lodge at Buffalo Bend, where "behind" is the ranch corral),
// opening away from the lodge so the interior is always visible and the
// camera never clips through the lodge. It is a furnished annex room, not
// a true walk-in interior of the lodge itself. Furniture is parametric:
// 20 category builders x 5 village style palettes x 5 quality tiers =
// 500 catalogued variants (not 500 unique models). One PointLight total,
// moved to the nearest owned annex; annexes are distance-gated at 160 m.
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './worldHeightfield.js';
import * as safehousesModule from './safehouses.js';

// ---------------------------------------------------------------- houses --
const FALLBACK_HOUSES = [
  { id: 'meridian', village: 'Meridian Vale', name: 'Meridian Vale Lodge', tier: 1, price: 0, x: 120, z: 62, cx: 150, cz: 60, capacity: 10 },
  { id: 'amberfield', village: 'Amberfield', name: 'Amberfield Farmhouse', tier: 2, price: 2500, x: -235, z: -161, cx: -260, cz: -180, capacity: 14 },
  { id: 'buffalo', village: 'Buffalo Bend', name: 'Buffalo Bend Ranch House', tier: 3, price: 18000, x: 408, z: -230, cx: 420, cz: -260, capacity: 18, front: [0, 1] },
  { id: 'riverlight', village: 'Riverlight Dock', name: 'Riverlight Dock House', tier: 4, price: 7500, x: -254, z: 480, cx: -230, cz: 500, capacity: 22 },
  { id: 'pinewatch', village: 'Pinewatch', name: 'Pinewatch Lodge', tier: 5, price: 85000, x: 634, z: 648, cx: 620, cz: 620, capacity: 28 },
];
const FALLBACK_CAPACITY = { meridian: 10, amberfield: 14, buffalo: 18, riverlight: 22, pinewatch: 28 };

function normaliseHouse(raw, fallback) {
  const h = { ...fallback, ...(raw && typeof raw === 'object' ? raw : {}) };
  h.id = String(h.id || fallback.id);
  h.village = String(h.village || fallback.village || h.id);
  h.name = String(h.name || fallback.name || h.village);
  h.tier = Number.isFinite(h.tier) ? h.tier : fallback.tier;
  h.price = Number.isFinite(h.price) ? h.price : fallback.price;
  h.x = Number.isFinite(h.x) ? h.x : fallback.x;
  h.z = Number.isFinite(h.z) ? h.z : fallback.z;
  h.cx = Number.isFinite(h.cx) ? h.cx : fallback.cx;
  h.cz = Number.isFinite(h.cz) ? h.cz : fallback.cz;
  h.capacity = Number.isFinite(h.capacity) && h.capacity > 0
    ? Math.round(h.capacity) : (FALLBACK_CAPACITY[h.id] || 10);
  let front = null;
  if (Array.isArray(h.front) && h.front.length >= 2) front = [Number(h.front[0]), Number(h.front[1])];
  else if (h.front && typeof h.front === 'object') front = [Number(h.front.x), Number(h.front.z)];
  if (!front || !Number.isFinite(front[0]) || !Number.isFinite(front[1]) ||
      Math.hypot(front[0], front[1]) < 0.01) {
    const dx = h.cx - h.x, dz = h.cz - h.z, len = Math.hypot(dx, dz) || 1;
    front = [dx / len, dz / len];
  }
  const fl = Math.hypot(front[0], front[1]) || 1;
  h.front = [front[0] / fl, front[1] / fl];
  if (h.door && Number.isFinite(h.door.x) && Number.isFinite(h.door.z)) {
    h.door = { x: h.door.x, z: h.door.z };
  } else {
    h.door = { x: h.x + h.front[0] * 4.6, z: h.z + h.front[1] * 4.6 };
  }
  return h;
}
const RAW_HOUSE_DEFS = Array.isArray(safehousesModule.HOUSE_DEFS) &&
  safehousesModule.HOUSE_DEFS.length ? safehousesModule.HOUSE_DEFS : null;
export const HOUSE_DEFS_USED = FALLBACK_HOUSES.map((fb) => {
  const match = RAW_HOUSE_DEFS
    ? RAW_HOUSE_DEFS.find((h) => h && String(h.id) === fb.id) : null;
  return normaliseHouse(match, fb);
});

// ------------------------------------------------------------- catalogue --
export const FURNITURE_CATEGORIES = [
  { id: 'table', label: 'Table', base: 60, foot: [1.5, 0.95] },
  { id: 'chair', label: 'Chair', base: 35, foot: [0.55, 0.55] },
  { id: 'wardrobe', label: 'Wardrobe', base: 140, foot: [1.25, 0.6], big: true },
  { id: 'bed', label: 'Bed', base: 160, foot: [1.5, 2.15], big: true },
  { id: 'stove', label: 'Stove', base: 180, foot: [0.85, 0.8] },
  { id: 'cabinet', label: 'Cabinet', base: 110, foot: [1.15, 0.55] },
  { id: 'lamp', label: 'Lamp', base: 45, foot: [0.45, 0.45] },
  { id: 'rug', label: 'Rug', base: 40, foot: [1.9, 1.35] },
  { id: 'painting', label: 'Painting', base: 70, foot: [1.05, 0.12], wall: true },
  { id: 'bookshelf', label: 'Bookshelf', base: 130, foot: [1.2, 0.42], big: true },
  { id: 'trophy-display', label: 'Trophy Display', base: 220, foot: [1.35, 0.55], big: true },
  { id: 'storage-chest', label: 'Storage Chest', base: 90, foot: [1.05, 0.6] },
  { id: 'partner-bed', label: 'Partner Bed', base: 80, foot: [1.25, 0.95] },
  { id: 'perch', label: 'Eagle Perch', base: 55, foot: [0.7, 0.7] },
  { id: 'fireplace', label: 'Fireplace', base: 300, foot: [1.55, 0.7], big: true },
  { id: 'map-desk', label: 'Map Desk', base: 200, foot: [1.5, 0.85], big: true },
  { id: 'plant', label: 'Plant', base: 30, foot: [0.55, 0.55] },
  { id: 'curtain', label: 'Curtain', base: 50, foot: [1.3, 0.14], wall: true },
  { id: 'clock', label: 'Clock', base: 85, foot: [0.62, 0.14], wall: true },
  { id: 'radio', label: 'Radio', base: 120, foot: [0.75, 0.45] },
];
export const FURNITURE_STYLES = [
  { id: 'amberfield', label: 'Amberfield farm wood', short: 'Amberfield',
    pal: { wood: 0xa8763e, dark: 0x6b4423, fabric: 0xc65a35, accent: 0xe8a83c, metal: 0x8a8f96, pale: 0xf0dfba } },
  { id: 'buffalo', label: 'Buffalo Bend ranch leather', short: 'Buffalo Bend',
    pal: { wood: 0x7a4a2a, dark: 0x4a2c17, fabric: 0x8a4a2e, accent: 0xc65a35, metal: 0x6e6a63, pale: 0xe4cfa3 } },
  { id: 'riverlight', label: 'Riverlight teak', short: 'Riverlight',
    pal: { wood: 0x9a6a38, dark: 0x5d3f1e, fabric: 0x2e8f86, accent: 0x35b5a6, metal: 0xb08d4f, pale: 0xf3e6c8 } },
  { id: 'pinewatch', label: 'Pinewatch pine lodge', short: 'Pinewatch',
    pal: { wood: 0xb08a56, dark: 0x5a4630, fabric: 0x3f7a4d, accent: 0x7fae5a, metal: 0x777d84, pale: 0xe9e2cc } },
  { id: 'meridian', label: 'Meridian elegant', short: 'Meridian',
    pal: { wood: 0x7a5230, dark: 0x3e2a4a, fabric: 0x5a4a8a, accent: 0xf4c44e, metal: 0xd9a441, pale: 0xf7ecd2 } },
];
export const FURNITURE_TIERS = [
  { id: 'common', label: 'Common', mult: 1, scale: 0.96 },
  { id: 'sturdy', label: 'Sturdy', mult: 2.4, scale: 1.0 },
  { id: 'fine', label: 'Fine', mult: 6, scale: 1.04 },
  { id: 'masterwork', label: 'Masterwork', mult: 14, scale: 1.08 },
  { id: 'premium', label: 'Premium heirloom', mult: 32, scale: 1.13 },
];
const SLEEP_STAMINA = [5, 10, 16, 24, 35];
function bonusText(catId, tier) {
  switch (catId) {
    case 'bed': return `Sleep stamina +${SLEEP_STAMINA[tier]} after resting here`;
    case 'wardrobe': return `Storage capacity +${(tier + 1) * 8}`;
    case 'storage-chest': return `Storage capacity +${(tier + 1) * 5}`;
    case 'stove': return `Meal strength +${(tier + 1) * 6}% when cooking at home`;
    case 'trophy-display': return 'Displays your legend trophies';
    case 'map-desk': return `Courier pay +${(tier + 1) * 2}% (route planning)`;
    case 'partner-bed': return 'Horse & dog rest properly at home';
    case 'perch': return 'Eagle rests properly at home';
    case 'fireplace': return `Comfort +${(tier + 1) * 2}, warm annex light`;
    default: return `Comfort +${tier + 1}`;
  }
}
export const FURNITURE_CATALOG = [];
for (const cat of FURNITURE_CATEGORIES) {
  for (const style of FURNITURE_STYLES) {
    for (let t = 0; t < FURNITURE_TIERS.length; t++) {
      const tier = FURNITURE_TIERS[t];
      FURNITURE_CATALOG.push({
        id: `${cat.id}:${style.id}:${tier.id}`,
        cat: cat.id, catLabel: cat.label, style: style.id, styleLabel: style.label,
        tier: t, tierId: tier.id, tierLabel: tier.label,
        name: `${tier.label} ${style.short} ${cat.label}`,
        price: Math.min(8000, Math.round(cat.base * tier.mult)),
        wall: Boolean(cat.wall), big: Boolean(cat.big),
        bonus: bonusText(cat.id, t),
      });
    }
  }
}
const CATALOG_BY_ID = new Map(FURNITURE_CATALOG.map((it) => [it.id, it]));
const CATEGORY_BY_ID = new Map(FURNITURE_CATEGORIES.map((c) => [c.id, c]));
const STYLE_BY_ID = new Map(FURNITURE_STYLES.map((s) => [s.id, s]));

// ------------------------------------------------------------- expansions --
export const EXPANSION_DEFS = [
  { id: 'porch', label: 'Porch', price: 900, crop: 4, days: 0, capBonus: 2,
    desc: 'Covered front porch with rails and steps. +2 furniture slots.' },
  { id: 'stable', label: 'Stable', price: 4500, crop: 10, days: 2, capBonus: 0,
    desc: 'Open-front stable beside the house for your horse. 2 days to build.' },
  { id: 'garden', label: 'Garden Plot', price: 800, crop: 6, days: 0, capBonus: 0,
    desc: 'Vegetable rows that earn 18 SOL/day, collected here (up to 7 days banked).' },
  { id: 'fence', label: 'Fence & Gate', price: 700, crop: 3, days: 0, capBonus: 0,
    desc: 'Split-rail fence around the front yard with a swinging gate.' },
  { id: 'well', label: 'Well', price: 1100, crop: 2, days: 0, capBonus: 0,
    desc: 'Stone well with a little roof, crank and bucket.' },
  { id: 'workshop', label: 'Workshop', price: 6000, crop: 12, days: 2, capBonus: 2,
    desc: 'Work shed with bench and barrels. +2 slots, +20 storage. 2 days to build.' },
  { id: 'trophy-hall', label: 'Trophy Hall', price: 9000, crop: 8, days: 2, capBonus: 4,
    desc: 'Open hall with pedestals for legend trophies. +4 furniture slots. 2 days to build.' },
  { id: 'repaint', label: 'Repaint Annex Walls', price: 250, crop: 0, days: 0, capBonus: 0, repeatable: true,
    desc: 'Cycle the annex wall colour. Buy again to cycle further.' },
  { id: 'roof', label: 'Roof Style & Colour', price: 600, crop: 0, days: 0, capBonus: 0, repeatable: true,
    desc: 'Cycle annex roof material and pitch. Buy again to cycle further.' },
  { id: 'sign', label: 'House Sign', price: 200, crop: 0, days: 0, capBonus: 0,
    desc: 'Carved sign by the path with the house name.' },
  { id: 'lanterns', label: 'Yard Lanterns', price: 450, crop: 0, days: 0, capBonus: 0,
    desc: 'Warm lantern posts at the porch and the annex opening.' },
  { id: 'yard-trees', label: 'Yard Trees', price: 500, crop: 4, days: 0, capBonus: 0,
    desc: 'Three young shade trees planted around the yard.' },
  { id: 'flower-beds', label: 'Flower Beds', price: 300, crop: 5, days: 0, capBonus: 0,
    desc: 'Flower beds flanking the annex opening and the lodge front.' },
];
const EXPANSION_BY_ID = new Map(EXPANSION_DEFS.map((e) => [e.id, e]));
const GARDEN_SOL_PER_DAY = 18;
const PAINT_COLORS = [
  { label: 'Warm cream', color: 0xe8d9b8 }, { label: 'Sage green', color: 0xa8b89a },
  { label: 'River teal', color: 0x7fb5ad }, { label: 'Barn red', color: 0xb56a55 },
  { label: 'Meridian plum', color: 0x9a86b8 }, { label: 'Pine honey', color: 0xd9b878 },
];
const ROOF_STYLES = [
  { label: 'Slate grey', color: 0x5a6270, pitch: 0.32 },
  { label: 'Terracotta', color: 0xb05a38, pitch: 0.42 },
  { label: 'Pine shingle', color: 0x7a5a38, pitch: 0.5 },
  { label: 'Teal copper', color: 0x2e8f86, pitch: 0.36 },
  { label: 'Golden thatch', color: 0xd9a441, pitch: 0.58 },
];
const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

export function createHomeStudio(ctx) {
  const store = ctx.store || (ctx.store = {});
  const calendar = ctx.calendar || { year: 2027, month: 6, day: 12 };
  const say = (t, ms = 4200) => { try { ctx.say && ctx.say(t, ms); } catch (e) { /* HUD optional */ } };
  const objective = (t, ms = 9000) => { try { ctx.setObjective && ctx.setObjective(t, ms); } catch (e) { /* optional */ } };
  const playerState = () => (ctx.player && ctx.player.state) || ctx.state || {};
  const playerPos = () => playerState().pos || { x: 0, y: 0, z: 0 };
  const solBalance = () => {
    const s = playerState().sol;
    return Number.isFinite(s) ? Math.round(s) : 0;
  };
  function spend(price, what) {
    if (typeof ctx.spendSol === 'function') return Boolean(ctx.spendSol(price, what));
    const st = playerState();
    if (!Number.isFinite(st.sol) || st.sol < price) { say(`Not enough SOL for ${what}`); return false; }
    st.sol -= price; return true;
  }
  function earn(amount) {
    if (typeof ctx.addSol === 'function') { ctx.addSol(amount); return; }
    const st = playerState();
    if (Number.isFinite(st.sol)) st.sol += amount;
  }
  function persist() {
    if (ctx.shot || typeof ctx.save !== 'function') return;
    try { ctx.save(); } catch (e) { /* save is best-effort */ }
  }
  // Ownership is read live: safehouses.js may load before or after us.
  function ownedMap() {
    const sh = isPlainObject(store.safehouses) ? store.safehouses : null;
    return sh && isPlainObject(sh.owned) ? sh.owned : null;
  }
  function isOwned(houseId) {
    const owned = ownedMap();
    if (!owned) return houseId === 'meridian'; // agreed starter house
    return Boolean(owned[houseId]);
  }
  function cropHeld() {
    return isPlainObject(store.goods) && Number.isFinite(store.goods.crop)
      ? Math.max(0, Math.floor(store.goods.crop)) : 0;
  }
  // Real calendar days (host calendar uses real month lengths).
  const dayNumOf = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 86400000);
  const todayNum = () => dayNumOf(calendar.year || 2027, calendar.month || 1, calendar.day || 1);
  const keyOfDayNum = (n) => {
    const dt = new Date(n * 86400000);
    return `${dt.getUTCFullYear()}-${dt.getUTCMonth() + 1}-${dt.getUTCDate()}`;
  };
  const dayNumOfKey = (key) => {
    const p = String(key || '').split('-').map(Number);
    return p.length === 3 && p.every(Number.isFinite) ? dayNumOf(p[0], p[1], p[2]) : null;
  };
  const todayKey = () => calendar.dateKey ||
    `${calendar.year}-${calendar.month}-${calendar.day}`;

  // ------------------------------------------------ sanitise store.home --
  if (!isPlainObject(store.goods)) store.goods = {};
  if (!Number.isFinite(store.goods.crop)) store.goods.crop = 0;
  const raw = isPlainObject(store.home) ? store.home : {};
  const home = {
    placed: {}, ownedFurniture: [], expansions: {}, pending: [],
    paint: {}, roof: {}, garden: {}, bonuses: {},
  };
  for (const def of HOUSE_DEFS_USED) {
    const rawPlaced = isPlainObject(raw.placed) && Array.isArray(raw.placed[def.id])
      ? raw.placed[def.id] : [];
    const seenSlots = new Set();
    home.placed[def.id] = [];
    for (const entry of rawPlaced.slice(0, 48)) {
      if (!isPlainObject(entry) || !CATALOG_BY_ID.has(entry.itemId)) continue;
      const slot = Math.floor(Number(entry.slot));
      if (!Number.isFinite(slot) || slot < 0 || slot > 63 || seenSlots.has(slot)) continue;
      seenSlots.add(slot);
      const rot = ((Math.floor(Number(entry.rot)) || 0) % 4 + 4) % 4;
      home.placed[def.id].push({ itemId: entry.itemId, slot, rot });
    }
    const rawExp = isPlainObject(raw.expansions) && Array.isArray(raw.expansions[def.id])
      ? raw.expansions[def.id] : [];
    home.expansions[def.id] = [...new Set(rawExp.filter((id) => EXPANSION_BY_ID.has(id)))];
    const paintIdx = Math.floor(Number(isPlainObject(raw.paint) ? raw.paint[def.id] : 0));
    home.paint[def.id] = Number.isFinite(paintIdx)
      ? ((paintIdx % PAINT_COLORS.length) + PAINT_COLORS.length) % PAINT_COLORS.length : 0;
    const roofIdx = Math.floor(Number(isPlainObject(raw.roof) ? raw.roof[def.id] : 0));
    home.roof[def.id] = Number.isFinite(roofIdx)
      ? ((roofIdx % ROOF_STYLES.length) + ROOF_STYLES.length) % ROOF_STYLES.length : 0;
    const gardenKey = isPlainObject(raw.garden) ? raw.garden[def.id] : '';
    home.garden[def.id] = typeof gardenKey === 'string' && dayNumOfKey(gardenKey) !== null
      ? gardenKey : '';
  }
  home.ownedFurniture = (Array.isArray(raw.ownedFurniture) ? raw.ownedFurniture : [])
    .filter((id) => CATALOG_BY_ID.has(id)).slice(0, 200);
  home.pending = (Array.isArray(raw.pending) ? raw.pending : [])
    .filter((p) => isPlainObject(p) &&
      HOUSE_DEFS_USED.some((h) => h.id === p.houseId) &&
      EXPANSION_BY_ID.has(p.id) && EXPANSION_BY_ID.get(p.id).days > 0 &&
      dayNumOfKey(p.readyDayKey) !== null &&
      !home.expansions[p.houseId].includes(p.id))
    .map((p) => ({ houseId: p.houseId, id: p.id, readyDayKey: String(p.readyDayKey) }))
    .slice(0, 20);
  store.home = home;

  // ------------------------------------------- shared geometry/materials --
  const group = new THREE.Group();
  group.name = 'homeStudio';
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 18);
  const coneGeo = new THREE.ConeGeometry(0.5, 1, 18);
  const sphGeo = new THREE.SphereGeometry(0.5, 16, 12);
  const torusGeo = new THREE.TorusGeometry(0.5, 0.07, 10, 28);
  const matCache = new Map();
  function mat(color, opts = {}) {
    const key = `${color}|${opts.emissive || 0}|${opts.glow || 0}|${opts.rough ?? 0.9}|${opts.opacity ?? 1}|${opts.flat ? 1 : 0}`;
    if (!matCache.has(key)) {
      matCache.set(key, new THREE.MeshStandardMaterial({
        color, roughness: opts.rough ?? 0.9, flatShading: Boolean(opts.flat),
        emissive: opts.emissive || 0x000000, emissiveIntensity: opts.glow || 0,
        transparent: (opts.opacity ?? 1) < 1, opacity: opts.opacity ?? 1,
      }));
    }
    return matCache.get(key);
  }
  const M = {
    stone: mat(0x8d8578), stoneDark: mat(0x5f594e), iron: mat(0x3a3f47, { rough: 0.55 }),
    black: mat(0x1c1712), white: mat(0xf7f1de), leaf: mat(0x4d7a3a), leafLight: mat(0x6fa04e),
    soil: mat(0x4a3421), hay: mat(0xd9b45e), gold: mat(0xd9a441, { rough: 0.35, emissive: 0x6e4a08, glow: 0.35 }),
    flame: mat(0xff8a2a, { emissive: 0xff6a12, glow: 2.2 }),
    flameCore: mat(0xffd166, { emissive: 0xffb63e, glow: 2.6 }),
    lampGlow: mat(0xffc98a, { emissive: 0xffa64d, glow: 1.9 }),
    glass: mat(0xbfe3e8, { opacity: 0.35, rough: 0.25 }),
    windowGlow: mat(0xffe2ae, { emissive: 0xffbe6b, glow: 0.85 }),
  };
  function put(parent, geo, material, sx, sy, sz, x, y, z, cast = false) {
    const o = new THREE.Mesh(geo, material);
    o.scale.set(sx, sy, sz);
    o.position.set(x, y, z);
    o.castShadow = cast;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  }
  const B = (p, m, w, h, d, x, y, z, ry = 0, cast = false) => {
    const o = put(p, boxGeo, m, w, h, d, x, y, z, cast); o.rotation.y = ry; return o;
  };
  const CY = (p, m, r, h, x, y, z, cast = false) =>
    put(p, cylGeo, m, r * 2, h, r * 2, x, y, z, cast);
  const CN = (p, m, r, h, x, y, z, cast = false) =>
    put(p, coneGeo, m, r * 2, h, r * 2, x, y, z, cast);
  const SP = (p, m, r, x, y, z, sx = 1, sy = 1, sz = 1) =>
    put(p, sphGeo, m, r * 2 * sx, r * 2 * sy, r * 2 * sz, x, y, z);
  function clearGroup(g) {
    // Shared unit geometries and cached materials are never disposed;
    // only per-instance resources flagged userData.own are released.
    for (let i = g.children.length - 1; i >= 0; i--) {
      const child = g.children[i];
      child.traverse((o) => {
        if (o.userData && o.userData.own) {
          if (o.geometry) o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const mm of mats) {
            if (mm && mm.map) mm.map.dispose();
            if (mm) mm.dispose();
          }
        }
      });
      g.remove(child);
    }
  }

  // ------------------------------------------------ furniture builders --
  // One parametric builder per category. P = style palette materials,
  // T = quality tier index 0..4 (trim, gold accents, glow grow with T).
  function paletteMats(styleId, tier) {
    const pal = (STYLE_BY_ID.get(styleId) || FURNITURE_STYLES[4]).pal;
    return {
      wood: mat(pal.wood), dark: mat(pal.dark), fabric: mat(pal.fabric),
      accent: mat(pal.accent), metal: mat(pal.metal, { rough: 0.45 }),
      pale: mat(pal.pale),
      trim: tier >= 3 ? M.gold : tier === 2 ? mat(pal.accent) : tier === 1 ? mat(pal.metal, { rough: 0.45 }) : mat(pal.dark),
      glow: mat(pal.accent, { emissive: pal.accent, glow: 0.6 + tier * 0.35 }),
    };
  }
  const BOOK_COLORS = [0xc65a35, 0x2e8f86, 0xe8a83c, 0x5a4a8a, 0x3f7a4d, 0xb03a4a];
  const BUILDERS = {
    table(g, P, T) {
      B(g, P.wood, 1.5, 0.09, 0.95, 0, 0.74, 0);
      B(g, P.trim, 1.54, 0.04, 0.99, 0, 0.7, 0);
      for (const [x, z] of [[-0.64, -0.36], [0.64, -0.36], [-0.64, 0.36], [0.64, 0.36]])
        B(g, P.dark, 0.09, 0.7, 0.09, x, 0.35, z);
      for (const sz of [-1, 1]) B(g, P.dark, 1.28, 0.13, 0.06, 0, 0.61, sz * 0.36);
      for (const sx of [-1, 1]) B(g, P.dark, 0.06, 0.13, 0.72, sx * 0.64, 0.61, 0);
      CY(g, P.accent, 0.11, 0.22, -0.35, 0.9, 0.1);
      SP(g, M.leafLight, 0.13, -0.35, 1.08, 0.1, 1, 0.8, 1);
      B(g, P.fabric, 0.42, 0.05, 0.3, 0.32, 0.81, -0.08, 0.3);
      if (T >= 2) { CY(g, M.gold, 0.05, 0.16, 0.55, 0.87, 0.28); SP(g, M.lampGlow, 0.045, 0.55, 0.98, 0.28); }
    },
    chair(g, P, T) {
      B(g, P.wood, 0.52, 0.07, 0.5, 0, 0.46, 0);
      B(g, P.fabric, 0.46, 0.06, 0.44, 0, 0.52, 0);
      for (const [x, z] of [[-0.21, -0.2], [0.21, -0.2], [-0.21, 0.2], [0.21, 0.2]])
        B(g, P.dark, 0.06, 0.46, 0.06, x, 0.23, z);
      for (const sx of [-1, 1]) B(g, P.dark, 0.06, 0.74, 0.06, sx * 0.21, 0.82, -0.23);
      for (const sx of [-1, 1]) B(g, P.dark, 0.05, 0.05, 0.4, sx * 0.21, 0.16, 0);
      B(g, P.dark, 0.42, 0.05, 0.05, 0, 0.16, 0.2);
      B(g, P.wood, 0.52, 0.62, 0.07, 0, 0.85, -0.23);
      B(g, P.fabric, 0.42, 0.4, 0.05, 0, 0.88, -0.19);
      B(g, P.trim, 0.56, 0.07, 0.1, 0, 1.18, -0.23);
      if (T >= 3) { SP(g, M.gold, 0.05, -0.26, 1.24, -0.23); SP(g, M.gold, 0.05, 0.26, 1.24, -0.23); }
    },
    wardrobe(g, P, T) {
      B(g, P.wood, 1.25, 2.05, 0.58, 0, 1.08, 0);
      B(g, P.dark, 1.18, 0.15, 0.52, 0, 0.075, 0);
      for (const sx of [-1, 1]) B(g, P.trim, 0.07, 1.72, 0.04, sx * 0.575, 1.05, 0.3);
      B(g, P.trim, 1.18, 0.08, 0.04, 0, 1.9, 0.3);
      B(g, P.trim, 1.18, 0.08, 0.04, 0, 0.22, 0.3);
      B(g, P.dark, 0.04, 1.8, 0.03, 0, 1.05, 0.305);
      B(g, P.fabric, 0.5, 1.55, 0.03, -0.3, 1.05, 0.3);
      B(g, P.fabric, 0.5, 1.55, 0.03, 0.3, 1.05, 0.3);
      SP(g, M.gold, 0.045, -0.09, 1.05, 0.34); SP(g, M.gold, 0.045, 0.09, 1.05, 0.34);
      B(g, P.trim, 1.36, 0.12, 0.66, 0, 2.16, 0);
      for (const x of [-0.52, 0.52]) B(g, P.dark, 0.1, 0.12, 0.5, x, 0.06, 0);
      if (T >= 3) B(g, M.gold, 1.28, 0.05, 0.6, 0, 1.92, 0);
    },
    bed(g, P, T) {
      B(g, P.dark, 1.5, 0.32, 2.15, 0, 0.24, 0);
      B(g, P.pale, 1.38, 0.24, 2.0, 0, 0.5, 0);
      B(g, P.fabric, 1.42, 0.14, 1.35, 0, 0.58, 0.3);
      B(g, P.accent, 1.42, 0.06, 0.3, 0, 0.63, 0.82);
      for (const [x, z] of [[-0.65, -0.95], [0.65, -0.95], [-0.65, 0.95], [0.65, 0.95]])
        B(g, P.dark, 0.1, 0.14, 0.1, x, 0.07, z);
      B(g, P.wood, 1.5, 1.2, 0.1, 0, 0.65, -1.05);
      B(g, P.trim, 1.56, 0.1, 0.14, 0, 1.28, -1.05);
      B(g, P.wood, 1.5, 0.55, 0.09, 0, 0.5, 1.05);
      B(g, P.trim, 1.56, 0.08, 0.13, 0, 0.8, 1.05);
      B(g, M.white, 0.62, 0.16, 0.42, -0.34, 0.68, -0.72, 0.06);
      B(g, M.white, 0.62, 0.16, 0.42, 0.34, 0.68, -0.72, -0.06);
      if (T >= 3) for (const x of [-0.72, 0.72]) { CY(g, P.dark, 0.05, 1.5, x, 0.75, -1.05); SP(g, M.gold, 0.075, x, 1.56, -1.05); }
    },
    stove(g, P, T) {
      B(g, M.iron, 0.85, 0.95, 0.78, 0, 0.55, 0);
      B(g, M.black, 0.52, 0.55, 0.04, 0, 0.52, 0.4);
      B(g, M.flame, 0.4, 0.1, 0.03, 0, 0.42, 0.42);
      for (const x of [-0.34, 0.34]) B(g, M.iron, 0.09, 0.14, 0.09, x, 0.07, -0.28);
      for (const fx of [-0.13, 0, 0.13]) {
        const fl = CN(g, M.flame, 0.065, 0.24, fx, 0.46, 0.43);
        fl.scale.z = 0.35;
      }
      B(g, P.trim, 0.9, 0.07, 0.83, 0, 1.06, 0);
      CY(g, M.iron, 0.16, 0.09, -0.24, 1.12, -0.2);
      CY(g, M.iron, 0.11, 1.15, -0.24, 1.65, -0.2);
      CN(g, M.iron, 0.19, 0.16, -0.24, 2.3, -0.2);
      SP(g, P.metal, 0.17, 0.18, 1.22, 0.08, 1, 0.85, 1);
      CY(g, P.metal, 0.035, 0.22, 0.34, 1.3, 0.08).rotation.z = -0.7;
      for (const x of [-0.34, 0.34]) B(g, M.iron, 0.09, 0.14, 0.09, x, 0.07, 0.28);
      if (T >= 2) B(g, M.gold, 0.56, 0.05, 0.03, 0, 0.86, 0.42);
    },
    cabinet(g, P, T) {
      B(g, P.wood, 1.15, 1.15, 0.55, 0, 0.62, 0);
      B(g, P.dark, 1.06, 0.11, 0.48, 0, 0.055, 0);
      B(g, P.dark, 0.03, 0.95, 0.03, 0, 0.6, 0.295);
      B(g, P.fabric, 0.44, 0.8, 0.03, -0.28, 0.6, 0.29);
      B(g, P.fabric, 0.44, 0.8, 0.03, 0.28, 0.6, 0.29);
      SP(g, M.gold, 0.04, -0.08, 0.62, 0.33); SP(g, M.gold, 0.04, 0.08, 0.62, 0.33);
      B(g, P.trim, 1.22, 0.07, 0.6, 0, 1.23, 0);
      CY(g, P.accent, 0.09, 0.2, -0.36, 1.37, 0); CY(g, P.pale, 0.07, 0.15, -0.12, 1.34, 0.05);
      B(g, P.dark, 0.34, 0.06, 0.24, 0.32, 1.3, 0, 0.2);
    },
    lamp(g, P, T) {
      CY(g, P.dark, 0.2, 0.06, 0, 0.03, 0);
      CY(g, P.metal, 0.035, 1.35, 0, 0.72, 0);
      CN(g, P.glow, 0.3, 0.42, 0, 1.55, 0);
      const shadeRim = put(g, torusGeo, P.trim, 0.6, 0.6, 0.6, 0, 1.35, 0);
      shadeRim.rotation.x = Math.PI / 2;
      SP(g, M.lampGlow, 0.11, 0, 1.42, 0);
      SP(g, P.trim, 0.045, 0, 1.79, 0);
      CY(g, P.metal, 0.012, 0.26, 0.25, 1.2, 0);
      SP(g, P.trim, 0.032, 0.25, 1.05, 0);
      if (T >= 3) { const ring = put(g, torusGeo, M.gold, 0.62, 0.62, 0.62, 0, 1.36, 0); ring.rotation.x = Math.PI / 2; }
    },
    rug(g, P, T) {
      B(g, P.fabric, 1.9, 0.035, 1.35, 0, 0.025, 0);
      B(g, P.accent, 1.7, 0.045, 1.15, 0, 0.048, 0);
      B(g, P.fabric, 1.45, 0.055, 0.92, 0, 0.072, 0);
      B(g, P.trim, 0.55, 0.06, 0.55, 0, 0.096, 0, Math.PI / 4);
      if (T >= 3) for (const [x, z] of [[-0.8, -0.52], [0.8, -0.52], [-0.8, 0.52], [0.8, 0.52]])
        B(g, M.gold, 0.16, 0.06, 0.16, x, 0.08, z, Math.PI / 4);
    },
    painting(g, P, T) {
      B(g, P.trim, 1.08, 0.82, 0.07, 0, 0, 0);
      B(g, P.pale, 0.92, 0.66, 0.04, 0, 0, 0.04);
      B(g, P.fabric, 0.92, 0.3, 0.045, 0, -0.18, 0.045);
      SP(g, P.glow, 0.13, 0.26, 0.16, 0.06, 1, 1, 0.25);
      CN(g, P.dark, 0.2, 0.42, -0.26, -0.02, 0.05).scale.z = 0.05;
      if (T >= 3) B(g, M.gold, 0.4, 0.09, 0.03, 0, -0.45, 0.05);
    },
    bookshelf(g, P, T) {
      for (const x of [-0.56, 0.56]) B(g, P.wood, 0.08, 1.95, 0.42, x, 0.98, 0);
      B(g, P.dark, 1.2, 1.95, 0.05, 0, 0.98, -0.19);
      B(g, P.trim, 1.28, 0.09, 0.48, 0, 2.0, 0);
      B(g, P.dark, 1.2, 0.13, 0.05, 0, 0.065, 0.19);
      for (let s = 0; s < 4; s++) {
        const y = 0.12 + s * 0.47;
        B(g, P.wood, 1.08, 0.06, 0.4, 0, y, 0);
        let x = -0.48;
        for (let b = 0; b < 7 && x < 0.42; b++) {
          const w = 0.07 + ((b * 3 + s * 5) % 3) * 0.025;
          const bk = B(g, mat(BOOK_COLORS[(b + s * 2) % BOOK_COLORS.length]),
            w, 0.3 + ((b + s) % 3) * 0.04, 0.26, x + w / 2, y + 0.19, 0.02,
            (b === 6 ? 0.18 : 0));
          if (b === 6) bk.position.z = 0.07; // last book pulled out, not yawed through the shelf
          x += w + 0.018;
        }
      }
      if (T >= 3) SP(g, M.gold, 0.09, 0.38, 1.72, 0.05, 1, 1.25, 1);
    },
    'trophy-display'(g, P, T) {
      B(g, P.dark, 1.35, 0.62, 0.55, 0, 0.31, 0);
      B(g, P.trim, 1.42, 0.07, 0.6, 0, 0.66, 0);
      B(g, M.glass, 1.24, 0.95, 0.46, 0, 1.18, 0);
      B(g, P.trim, 1.32, 0.08, 0.54, 0, 1.69, 0);
      for (const [x, z] of [[-0.62, -0.23], [0.62, -0.23], [-0.62, 0.23], [0.62, 0.23]])
        B(g, P.trim, 0.06, 0.98, 0.06, x, 1.18, z);
      B(g, P.wood, 1.2, 0.05, 0.42, 0, 1.16, 0);
      // Gold cup centrepiece, kept inside the case.
      CY(g, M.gold, 0.05, 0.22, 0, 1.3, 0);
      CN(g, M.gold, 0.17, 0.3, 0, 1.5, 0).rotation.x = Math.PI;
      SP(g, M.gold, 0.055, 0, 1.6, 0);
      // Antler pair and a plaque: legend trophies live here.
      for (const s of [-1, 1]) {
        const a = CY(g, P.pale, 0.03, 0.55, s * 0.42, 1.42, 0);
        a.rotation.z = s * 0.55;
        const a2 = CY(g, P.pale, 0.02, 0.26, s * 0.47, 1.53, 0);
        a2.rotation.z = s * 1.0;
      }
      B(g, M.gold, 0.5, 0.16, 0.03, 0, 0.38, 0.29);
      if (T >= 2) B(g, P.glow, 1.24, 0.05, 0.05, 0, 1.68, 0.24);
    },
    'storage-chest'(g, P, T) {
      B(g, P.wood, 1.05, 0.55, 0.6, 0, 0.3, 0);
      const lid = CY(g, P.dark, 0.31, 1.05, 0, 0.58, 0);
      lid.rotation.z = Math.PI / 2; lid.scale.y = 1.05;
      for (const x of [-0.36, 0, 0.36]) {
        B(g, P.metal, 0.09, 0.62, 0.64, x, 0.32, 0);
        const strapF = B(g, P.metal, 0.09, 0.38, 0.04, x, 0.73, 0.245);
        strapF.rotation.x = -0.55;
        const strapB = B(g, P.metal, 0.09, 0.38, 0.04, x, 0.73, -0.245);
        strapB.rotation.x = 0.55;
        B(g, P.metal, 0.09, 0.04, 0.36, x, 0.885, 0);
      }
      for (const [x, z] of [[-0.42, -0.2], [0.42, -0.2], [-0.42, 0.2], [0.42, 0.2]])
        B(g, P.dark, 0.12, 0.07, 0.12, x, 0.035, z);
      B(g, M.gold, 0.16, 0.2, 0.05, 0, 0.48, 0.32);
      SP(g, M.gold, 0.045, 0, 0.42, 0.35);
      if (T >= 3) B(g, P.fabric, 0.9, 0.07, 0.34, 0, 0.875, 0);
    },
    'partner-bed'(g, P, T) {
      CY(g, P.fabric, 0.62, 0.22, 0, 0.11, 0).scale.z = 0.95;
      CY(g, P.pale, 0.48, 0.16, 0, 0.2, 0).scale.z = 0.72;
      const rim = put(g, torusGeo, P.accent, 1.24, 0.95, 1.0, 0, 0.24, 0);
      rim.rotation.x = Math.PI / 2;
      SP(g, P.dark, 0.09, 0, 0.3, 0.05, 1, 0.35, 1.2);
      for (const [x, z] of [[-0.16, -0.12], [0.16, -0.12], [-0.2, 0.08], [0.2, 0.08]])
        SP(g, P.dark, 0.05, x, 0.3, z, 1, 0.35, 1.2);
      B(g, P.trim, 0.4, 0.12, 0.04, 0, 0.16, 0.47);
      if (T >= 3) SP(g, M.gold, 0.06, -0.2, 0.16, 0.48), SP(g, M.gold, 0.06, 0.2, 0.16, 0.48);
    },
    perch(g, P, T) {
      CY(g, P.dark, 0.34, 0.08, 0, 0.04, 0);
      CY(g, P.wood, 0.06, 1.5, 0, 0.8, 0);
      const bar = CY(g, P.wood, 0.045, 0.95, 0, 1.58, 0);
      bar.rotation.z = Math.PI / 2;
      for (const x of [-0.48, 0.48]) SP(g, P.trim, 0.07, x, 1.58, 0);
      CY(g, P.metal, 0.015, 0.4, 0.3, 1.36, 0);
      SP(g, P.accent, 0.09, 0.3, 1.1, 0, 1, 1.2, 1);
      B(g, P.wood, 0.36, 0.04, 0.05, -0.15, 1.13, 0.06, 0.38);
      CY(g, P.metal, 0.14, 0.07, -0.3, 1.18, 0.12);
      if (T >= 3) {
        const ring = put(g, torusGeo, M.gold, 0.3, 0.3, 0.3, 0, 1.78, 0);
        CY(g, P.metal, 0.014, 0.12, 0, 1.65, 0);
        void ring;
      }
    },
    fireplace(g, P, T) {
      B(g, M.stone, 1.55, 1.5, 0.62, 0, 0.75, -0.05);
      B(g, M.stoneDark, 1.7, 0.12, 0.95, 0, 0.06, 0.08);
      B(g, M.black, 0.85, 0.85, 0.5, 0, 0.55, 0.0);
      B(g, P.wood, 1.68, 0.11, 0.78, 0, 1.56, 0);
      B(g, P.trim, 1.6, 0.06, 0.7, 0, 1.65, 0);
      B(g, M.stone, 0.62, 0.85, 0.5, 0, 2.05, -0.12);
      for (const [x, rz] of [[-0.14, 0.5], [0.12, -0.4], [0, 0.1]]) {
        const log = CY(g, P.dark, 0.07, 0.62, x, 0.2, 0.18);
        log.rotation.z = Math.PI / 2; log.rotation.y = rz;
      }
      CN(g, M.flame, 0.3, 0.72, 0, 0.52, 0.18);
      CN(g, M.flameCore, 0.18, 0.52, 0.05, 0.48, 0.2);
      for (const sx of [-1, 1]) B(g, P.dark, 0.18, 0.24, 0.5, sx * 0.62, 1.39, 0.05);
      CY(g, P.accent, 0.06, 0.18, -0.55, 1.76, 0.05);
      B(g, P.fabric, 0.3, 0.22, 0.04, 0.52, 1.79, 0.02, 0.15);
      if (T >= 3) { SP(g, M.gold, 0.07, -0.72, 1.72, 0.2); SP(g, M.gold, 0.07, 0.72, 1.72, 0.2); }
    },
    'map-desk'(g, P, T) {
      B(g, P.wood, 1.5, 0.09, 0.85, 0, 0.76, 0);
      B(g, P.dark, 0.42, 0.68, 0.72, -0.5, 0.38, 0);
      B(g, P.dark, 0.42, 0.68, 0.72, 0.5, 0.38, 0);
      for (const x of [-0.5, 0.5]) for (let i = 0; i < 3; i++) {
        B(g, P.fabric, 0.34, 0.14, 0.03, x, 0.2 + i * 0.2, 0.37);
        SP(g, M.gold, 0.03, x, 0.2 + i * 0.2, 0.4);
      }
      for (const x of [-0.5, 0.5]) B(g, P.dark, 0.46, 0.09, 0.76, x, 0.045, 0);
      B(g, P.dark, 0.58, 0.52, 0.05, 0, 0.45, -0.3);
      const mapSheet = B(g, P.pale, 0.95, 0.025, 0.62, -0.08, 0.818, 0, 0.12);
      B(g, P.accent, 0.7, 0.03, 0.05, -0.1, 0.845, 0.05, 0.5);
      B(g, P.fabric, 0.45, 0.03, 0.05, 0.02, 0.845, -0.12, -0.35);
      SP(g, M.flame, 0.045, -0.38, 0.87, 0.18, 1, 0.5, 1);
      SP(g, M.flame, 0.045, 0.24, 0.87, -0.16, 1, 0.5, 1);
      CY(g, M.gold, 0.09, 0.04, 0.56, 0.826, 0.22);
      const scroll = CY(g, P.pale, 0.05, 0.55, 0.58, 0.86, -0.2);
      scroll.rotation.z = Math.PI / 2; scroll.rotation.y = 0.4;
      if (T >= 2) {
        CY(g, P.metal, 0.075, 0.035, -0.64, 0.822, -0.28);
        CY(g, P.metal, 0.04, 0.3, -0.64, 0.96, -0.28);
        CN(g, P.accent, 0.12, 0.15, -0.64, 1.17, -0.28);
        SP(g, M.lampGlow, 0.065, -0.64, 1.1, -0.28);
      }
      void mapSheet;
    },
    plant(g, P, T) {
      CY(g, P.dark, 0.32, 0.04, 0, 0.02, 0);
      CY(g, P.dark, 0.17, 0.09, 0, 0.06, 0);
      CN(g, P.accent, 0.26, 0.42, 0, 0.21, 0).rotation.x = Math.PI;
      CY(g, P.trim, 0.27, 0.07, 0, 0.44, 0);
      CY(g, M.soil, 0.23, 0.05, 0, 0.455, 0);
      CY(g, P.dark, 0.035, 0.5, 0, 0.7, 0);
      SP(g, M.leaf, 0.3, 0, 1.05, 0, 1, 0.9, 1);
      SP(g, M.leafLight, 0.22, 0.2, 0.9, 0.12);
      SP(g, M.leafLight, 0.2, -0.2, 0.94, -0.1);
      if (T >= 2) for (const [x, y, z] of [[0.18, 1.2, 0.15], [-0.22, 1.12, 0.08], [0.02, 1.32, -0.12]])
        SP(g, P.glow, 0.055, x, y, z);
    },
    curtain(g, P, T) {
      const rod = CY(g, P.metal, 0.03, 1.45, 0, 0.72, 0.06);
      rod.rotation.z = Math.PI / 2;
      SP(g, P.trim, 0.06, -0.74, 0.72, 0.06); SP(g, P.trim, 0.06, 0.74, 0.72, 0.06);
      B(g, M.windowGlow, 0.78, 1.3, 0.03, 0, 0, -0.02);
      for (const sx of [-1, 1]) B(g, P.dark, 0.07, 1.38, 0.05, sx * 0.425, 0, 0);
      for (const sy of [-1, 1]) B(g, P.dark, 0.92, 0.07, 0.05, 0, sy * 0.685, 0);
      B(g, P.dark, 0.045, 1.3, 0.03, 0, 0, 0.005);
      B(g, P.dark, 0.78, 0.045, 0.03, 0, 0, 0.005);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++)
          B(g, i === 1 ? P.accent : P.fabric, 0.17, 1.42, 0.07,
            s * (0.34 + i * 0.15), -0.02, 0.05 + (i % 2) * 0.035);
        B(g, M.gold, 0.3, 0.06, 0.1, s * 0.48, -0.28, 0.08);
      }
      B(g, P.fabric, 1.3, 0.2, 0.08, 0, 0.58, 0.06);
      if (T >= 3) B(g, M.gold, 1.3, 0.05, 0.09, 0, 0.46, 0.06);
    },
    clock(g, P, T) {
      CY(g, P.dark, 0.34, 0.09, 0, 0.18, 0).rotation.x = Math.PI / 2;
      CY(g, P.pale, 0.29, 0.1, 0, 0.18, 0.01).rotation.x = Math.PI / 2;
      const ring = put(g, torusGeo, P.trim, 0.66, 0.66, 0.66, 0, 0.18, 0.05);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        B(g, P.dark, 0.035, 0.09, 0.02, Math.sin(a) * 0.23, 0.18 + Math.cos(a) * 0.23, 0.07)
          .rotation.z = -a;
      }
      B(g, P.dark, 0.04, 0.2, 0.02, 0.05, 0.26, 0.07).rotation.z = -0.7;
      B(g, P.accent, 0.03, 0.26, 0.02, -0.08, 0.12, 0.07).rotation.z = 1.9;
      SP(g, M.gold, 0.04, 0, 0.18, 0.08, 1, 1, 0.5);
      B(g, P.wood, 0.3, 0.55, 0.08, 0, -0.42, -0.01);
      for (const sx of [-1, 1]) B(g, P.dark, 0.045, 0.56, 0.06, sx * 0.15, -0.42, 0.04);
      B(g, P.dark, 0.35, 0.05, 0.06, 0, -0.68, 0.04);
      B(g, M.glass, 0.26, 0.5, 0.02, 0, -0.42, 0.075);
      CY(g, P.metal, 0.015, 0.4, 0.06, -0.42, 0.05).rotation.z = 0.16;
      SP(g, M.gold, 0.07, 0.1, -0.62, 0.05, 1, 1, 0.45);
      void ring;
    },
    radio(g, P, T) {
      B(g, P.wood, 0.75, 0.48, 0.42, 0, 0.3, 0);
      B(g, P.trim, 0.79, 0.06, 0.46, 0, 0.56, 0);
      CY(g, P.dark, 0.16, 0.04, -0.18, 0.3, 0.22).rotation.x = Math.PI / 2;
      CY(g, P.fabric, 0.11, 0.045, -0.18, 0.3, 0.22).rotation.x = Math.PI / 2;
      B(g, P.glow, 0.26, 0.12, 0.03, 0.18, 0.4, 0.22);
      SP(g, M.gold, 0.045, 0.12, 0.18, 0.23); SP(g, M.gold, 0.045, 0.26, 0.18, 0.23);
      const antenna = CY(g, P.metal, 0.012, 0.85, 0.42, 0.92, -0.1);
      antenna.rotation.z = -0.5;
      SP(g, P.accent, 0.035, 0.62, 1.3, -0.1);
      for (const gy of [0.2, 0.3, 0.4]) B(g, P.dark, 0.25, 0.028, 0.02, -0.18, gy, 0.25);
      for (const x of [-0.22, 0.22]) B(g, P.dark, 0.045, 0.11, 0.045, x, 0.64, 0);
      B(g, P.dark, 0.49, 0.045, 0.055, 0, 0.71, 0);
      for (const x of [-0.3, 0.3]) B(g, P.dark, 0.08, 0.07, 0.34, x, 0.035, 0);
      if (T >= 3) B(g, M.gold, 0.75, 0.04, 0.43, 0, 0.08, 0);
    },
  };
  function buildFurniture(item) {
    const g = new THREE.Group();
    const cat = CATEGORY_BY_ID.get(item.cat);
    const P = paletteMats(item.style, item.tier);
    (BUILDERS[item.cat] || BUILDERS.table)(g, P, item.tier);
    // Tier read: plinth from sturdy up, gold studs on premium pieces.
    if (!item.wall && item.tier >= 1 && cat && item.cat !== 'rug') {
      B(g, item.tier >= 3 ? M.gold : P.dark,
        cat.foot[0] + 0.1, 0.045, cat.foot[1] + 0.1, 0, 0.022, 0);
    }
    if (item.tier >= 4 && cat && !item.wall) {
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
        SP(g, M.gold, 0.04, x * (cat.foot[0] / 2 + 0.03), 0.07, z * (cat.foot[1] / 2 + 0.03));
    }
    const s = FURNITURE_TIERS[item.tier].scale;
    g.scale.setScalar(s);
    return g;
  }

  // ------------------------------------------------------ house runtime --
  const ANNEX_OFFSET = 9.5; // metres behind the lodge, opposite front
  const houses = HOUSE_DEFS_USED.map((def) => {
    const f = def.front;
    const side = [f[1], -f[0]];
    const yawFront = Math.atan2(f[0], f[1]); // local +Z -> front
    const W = 6.5 + def.capacity * 0.22;
    const D = 5.5 + def.capacity * 0.06;
    const root = new THREE.Group();
    root.name = `home-${def.id}`;
    group.add(root);
    const toWorld = (lx, lz) => ({
      x: def.x + side[0] * lx + f[0] * lz,
      z: def.z + side[1] * lx + f[1] * lz,
    });
    // Annex sits behind the lodge (opposite front), except Buffalo Bend
    // where behind is the ranch corral (x 388-452, z -284..-236), so its
    // annex goes beside the lodge instead. annexDir points lodge->annex;
    // the dollhouse opening faces along annexDir, away from the lodge.
    const annexLocal = def.id === 'buffalo'
      ? { lx: -10.5, lz: 0 } : { lx: 0, lz: -ANNEX_OFFSET };
    const annexCentre = toWorld(annexLocal.lx, annexLocal.lz);
    const annexX = annexCentre.x, annexZ = annexCentre.z;
    const annexY = heightAt(annexX, annexZ);
    const adx = side[0] * annexLocal.lx + f[0] * annexLocal.lz;
    const adz = side[1] * annexLocal.lx + f[1] * annexLocal.lz;
    const adLen = Math.hypot(adx, adz) || 1;
    const annexDir = [adx / adLen, adz / adLen];
    // Slots in annex-local space (annex +Z faces away from the lodge,
    // i.e. out of the open dollhouse front; back wall is at -D/2).
    const slots = [];
    const cols = Math.max(3, Math.round((W - 2.2) / 1.45) + 1);
    const colX = [];
    for (let i = 0; i < cols; i++)
      colX.push(cols === 1 ? 0 : -(W / 2 - 1.1) + (i * (W - 2.2)) / (cols - 1));
    const centreOut = [...colX].sort((a, b) => Math.abs(a) - Math.abs(b));
    const rowZ = [0, 1, 2, 3].map((r) => -(D / 2 - 1.0) + (r * (D - 2.0)) / 3);
    for (const r of [0, 1, 3, 2]) // back rows first, centre walkway last
      for (const x of centreOut)
        slots.push({ kind: 'floor', x, y: 0.22, z: rowZ[r], ry: 0 });
    for (const x of centreOut)
      slots.push({ kind: 'wall', x, y: 1.95, z: -D / 2 + 0.32, ry: 0 });
    for (const s of [-1, 1]) for (const z of [-1.2, 0.9])
      slots.push({ kind: 'wall', x: s * (W / 2 - 0.32), y: 1.95, z, ry: s < 0 ? Math.PI / 2 : -Math.PI / 2 });
    slots.forEach((s, i) => { s.i = i; });

    const rt = {
      def, f, side, yawFront, W, D, root, toWorld, slots,
      annexX, annexZ, annexY, annexLocal, annexDir,
      doorWorld: {
        x: annexX + annexDir[0] * (D / 2 + 0.9),
        z: annexZ + annexDir[1] * (D / 2 + 0.9),
      },
      paintMat: new THREE.MeshStandardMaterial({
        color: PAINT_COLORS[home.paint[def.id]].color, roughness: 0.92, flatShading: true }),
      roofMat: new THREE.MeshStandardMaterial({
        color: ROOF_STYLES[home.roof[def.id]].color, roughness: 0.88, flatShading: true }),
      roofSlabs: [], annex: null, furnGroup: null, expGroup: null,
    };
    buildAnnex(rt);
    rt.expGroup = new THREE.Group();
    root.add(rt.expGroup);
    return rt;
  });
  const houseById = new Map(houses.map((h) => [h.def.id, h]));

  function buildAnnex(rt) {
    const { def, W, D } = rt;
    const stylePal = (STYLE_BY_ID.get(def.id) || FURNITURE_STYLES[4]).pal;
    const wood = mat(stylePal.wood), dark = mat(stylePal.dark), accent = mat(stylePal.accent);
    const annex = new THREE.Group();
    annex.position.set(rt.annexX, rt.annexY, rt.annexZ);
    // Local +Z (the open dollhouse front) faces along annexDir, away
    // from the lodge; back wall is toward the lodge.
    annex.rotation.y = Math.atan2(rt.annexDir[0], rt.annexDir[1]);
    rt.root.add(annex);
    rt.annex = annex;
    // Foundation skirt + floor platform (top at y=0.22, the slot height).
    B(annex, M.stoneDark, W + 0.3, 1.3, D + 0.3, 0, -0.45, 0);
    B(annex, wood, W, 0.24, D, 0, 0.1, 0);
    for (let i = 0; i < 6; i++) // floor plank seams, near-flush with the floor
      B(annex, dark, W - 0.2, 0.02, 0.05, 0, 0.22, -D / 2 + 0.6 + i * ((D - 1.2) / 5));
    // Back + side walls (paint material is per-house so repaint works).
    B(annex, rt.paintMat, W, 3.1, 0.24, 0, 1.77, -D / 2);
    B(annex, rt.paintMat, 0.24, 3.1, D, -W / 2, 1.77, 0);
    B(annex, rt.paintMat, 0.24, 3.1, D, W / 2, 1.77, 0);
    // Wainscot + trim inside the back wall, glowing side windows.
    B(annex, dark, W - 0.3, 0.85, 0.06, 0, 0.65, -D / 2 + 0.145);
    B(annex, accent, W - 0.3, 0.09, 0.07, 0, 1.12, -D / 2 + 0.15);
    B(annex, dark, W - 0.3, 0.14, 0.08, 0, 3.18, -D / 2 + 0.16);
    for (const s of [-1, 1]) { // side windows read from inside AND outside
      B(annex, dark, 0.08, 1.15, 1.35, s * (W / 2 - 0.1), 1.95, -0.4);
      B(annex, M.windowGlow, 0.06, 0.95, 1.15, s * (W / 2 - 0.12), 1.95, -0.4);
      B(annex, dark, 0.07, 0.95, 0.07, s * (W / 2 - 0.17), 1.95, -0.4);
      B(annex, dark, 0.07, 0.07, 1.15, s * (W / 2 - 0.17), 1.95, -0.4);
      B(annex, dark, 0.18, 0.09, 1.48, s * (W / 2 - 0.13), 1.34, -0.4);
      B(annex, dark, 0.08, 1.15, 1.35, s * (W / 2 + 0.13), 1.95, -0.4);
      B(annex, M.windowGlow, 0.06, 0.95, 1.15, s * (W / 2 + 0.16), 1.95, -0.4);
      B(annex, dark, 0.05, 0.95, 0.07, s * (W / 2 + 0.19), 1.95, -0.4);
      B(annex, dark, 0.05, 0.07, 1.15, s * (W / 2 + 0.19), 1.95, -0.4);
      B(annex, dark, 0.2, 0.09, 1.48, s * (W / 2 + 0.15), 1.34, -0.4);
    }
    for (const s of [-1, 1]) { // exterior siding bands + rear corner boards
      for (const by of [0.72, 3.08]) B(annex, dark, 0.06, 0.13, D - 0.15, s * (W / 2 + 0.13), by, 0);
      B(annex, dark, 0.3, 3.1, 0.3, s * W / 2, 1.77, -D / 2);
      B(annex, accent, 0.34, 0.14, 0.34, s * W / 2, 3.24, -D / 2);
    }
    for (const by of [0.72, 3.08]) B(annex, dark, W - 0.15, 0.13, 0.06, 0, by, -(D / 2 + 0.13));
    // Open-front posts + header beam, entry steps.
    for (const s of [-1, 1]) {
      B(annex, dark, 0.22, 3.1, 0.22, s * (W / 2 - 0.11), 1.77, D / 2 - 0.11);
      B(annex, M.stone, 0.38, 0.34, 0.38, s * (W / 2 - 0.11), 0.39, D / 2 - 0.11);
      B(annex, accent, 0.34, 0.14, 0.34, s * (W / 2 - 0.11), 3.06, D / 2 - 0.11);
      SP(annex, accent, 0.11, s * (W / 2 - 0.11), 3.53, D / 2 - 0.11);
    }
    B(annex, dark, W, 0.26, 0.24, 0, 3.3, D / 2 - 0.11);
    B(annex, accent, W - 0.4, 0.09, 0.06, 0, 3.12, D / 2 + 0.02);
    B(annex, M.stone, 2.2, 0.18, 0.7, 0, 0.09, D / 2 + 0.32);
    B(annex, M.stoneDark, 2.6, 0.34, 0.8, 0, -0.15, D / 2 + 0.62);
    // Gabled roof slabs over the back two-thirds; front stays open like a
    // dollhouse cutaway so the room reads from outside and from staging.
    // layoutAnnexRoof seats eaves on the wall tops and meets at the ridge
    // for any annex width / cycled pitch (fixed slab centres used to sink
    // the eaves halfway down the side walls on wide, steep roofs).
    rt.roofSlabs = [];
    rt.roofFascia = [];
    rt.roofBands = [];
    for (const s of [-1, 1]) {
      rt.roofSlabs.push(B(annex, rt.roofMat, 1, 0.13, D * 0.74, 0, 4, 0, 0, true));
      rt.roofFascia.push(B(annex, dark, 1, 0.22, 0.09, 0, 4, 0));
      for (const t of [0.3, 0.56, 0.82]) {
        rt.roofBands.push({ s, t, mesh: B(annex, dark, 0.15, 0.05, D * 0.74, 0, 4, 0) });
      }
      B(annex, dark, 0.12, 0.24, D * 0.74, s * (W / 2 + 0.44), 3.36,
        -D / 2 + D * 0.35); // eave fascia
    }
    rt.roofRidge = B(annex, dark, 0.26, 0.2, D * 0.76, 0, 4.6, -D / 2 + D * 0.35);
    rt.roofGable = put(annex, coneGeo, rt.paintMat, W, 1.4, 0.3,
      0, 4.0, -D / 2 + 0.04, true); // flattened cone = triangular gable
    layoutAnnexRoof(rt);
    B(annex, dark, W - 0.1, 0.15, 0.18, 0, 3.34, -D / 6); // pendant beam
    // Fake warm interior light points (emissive only; one real PointLight
    // is shared across all houses and moved to the nearest owned annex).
    for (const x of [-W / 4, W / 4]) {
      CY(annex, dark, 0.02, 0.55, x, 3.05, -D / 6);
      CN(annex, accent, 0.22, 0.3, x, 2.72, -D / 6);
      const shadeRim = put(annex, torusGeo, dark, 0.44, 0.44, 0.44, x, 2.58, -D / 6);
      shadeRim.rotation.x = Math.PI / 2;
      SP(annex, M.lampGlow, 0.1, x, 2.58, -D / 6);
    }
    rt.furnGroup = new THREE.Group();
    annex.add(rt.furnGroup);
  }
  function layoutAnnexRoof(rt) {
    const style = ROOF_STYLES[home.roof[rt.def.id]];
    const half = rt.W / 2 + 0.45;               // eave line, past the wall
    const rise = Math.min(Math.tan(style.pitch) * half, 1.3 + rt.W * 0.09);
    const ang = Math.atan2(rise, half);
    const len = Math.hypot(half, rise) + 0.2;
    const zc = -rt.D / 2 + rt.D * 0.35;
    rt.roofSlabs.forEach((slab, i) => {
      const s = i === 0 ? -1 : 1;
      slab.scale.set(len, 0.13, rt.D * 0.74);
      slab.position.set(s * half / 2, 3.42 + rise / 2, zc);
      slab.rotation.z = -s * ang;
      const fascia = rt.roofFascia[i];
      if (fascia) { // cutaway front edge trim, following the slope
        fascia.scale.set(len, 0.22, 0.09);
        fascia.position.set(s * half / 2, 3.4 + rise / 2, zc + rt.D * 0.37);
        fascia.rotation.z = -s * ang;
      }
    });
    for (const band of rt.roofBands || []) { // shingle courses on the slope
      band.mesh.position.set(
        band.s * half * (1 - band.t) + band.s * Math.sin(ang) * 0.09,
        3.42 + rise * band.t + Math.cos(ang) * 0.09, zc);
      band.mesh.rotation.z = -band.s * ang;
    }
    if (rt.roofRidge) rt.roofRidge.position.set(0, 3.47 + rise, zc);
    if (rt.roofGable) {
      rt.roofGable.scale.set(rt.W, rise + 0.12, 0.3);
      rt.roofGable.position.set(0, 3.3 + (rise + 0.12) / 2, -rt.D / 2 + 0.04);
    }
  }
  function applyPaintRoof(rt) {
    rt.paintMat.color.setHex(PAINT_COLORS[home.paint[rt.def.id]].color);
    const style = ROOF_STYLES[home.roof[rt.def.id]];
    rt.roofMat.color.setHex(style.color);
    layoutAnnexRoof(rt);
  }

  // Capacity, placed state, showcase override (in-session only).
  let showcase = null; // {houseId, placed:[{itemId,slot,rot}]} never persisted
  function capacityOf(houseId) {
    const rt = houseById.get(houseId);
    let cap = rt ? rt.def.capacity : 10;
    for (const id of home.expansions[houseId] || []) {
      const exp = EXPANSION_BY_ID.get(id);
      if (exp) cap += exp.capBonus;
    }
    return cap;
  }
  function placedOf(houseId) {
    if (showcase && showcase.houseId === houseId) return showcase.placed;
    return home.placed[houseId] || [];
  }
  function rebuildFurniture(rt) {
    clearGroup(rt.furnGroup);
    for (const entry of placedOf(rt.def.id)) {
      const item = CATALOG_BY_ID.get(entry.itemId);
      const slot = rt.slots[entry.slot];
      if (!item || !slot) continue;
      const mesh = buildFurniture(item);
      mesh.position.set(slot.x, slot.y, slot.z);
      mesh.rotation.y = slot.ry + entry.rot * Math.PI / 2;
      rt.furnGroup.add(mesh);
    }
  }
  function freeSlot(rt, item, afterIndex = -1) {
    const used = new Set(placedOf(rt.def.id).map((e) => e.slot));
    const kind = item.wall ? 'wall' : 'floor';
    const ordered = rt.slots.filter((s) => s.kind === kind);
    for (const s of ordered) if (s.i > afterIndex && !used.has(s.i)) return s;
    for (const s of ordered) if (!used.has(s.i)) return s;
    return null;
  }

  // ------------------------------------------------- expansion meshes --
  // Annex offset direction in house-local (lx, lz) coordinates.
  function annexDirLocal(rt) {
    const len = Math.hypot(rt.annexLocal.lx, rt.annexLocal.lz) || 1;
    return [rt.annexLocal.lx / len, rt.annexLocal.lz / len];
  }
  function expGroupAt(rt, lx, lz, ry = 0, opts = {}) {
    // Buffalo Bend: rear-yard expansions would land in the ranch corral,
    // so mirror them to the front yard (annex-relative spots pass raw).
    if (!opts.raw && rt.def.id === 'buffalo' && lz < -2) lz = -lz;
    const w = rt.toWorld(lx, lz);
    const g = new THREE.Group();
    g.position.set(w.x, heightAt(w.x, w.z), w.z);
    g.rotation.y = rt.yawFront + ry;
    rt.expGroup.add(g);
    return g;
  }
  function signMesh(rt, lx, lz, title, sub) {
    const g = expGroupAt(rt, lx, lz);
    const pal = (STYLE_BY_ID.get(rt.def.id) || FURNITURE_STYLES[4]).pal;
    for (const x of [-0.85, 0.85]) {
      CY(g, mat(pal.dark), 0.07, 1.78, x, 0.89, -0.1, true);
      CY(g, M.stone, 0.21, 0.17, x, 0.085, -0.1);
      SP(g, M.gold, 0.055, x, 1.82, -0.1);
    }
    B(g, mat(pal.dark), 1.78, 0.09, 0.06, 0, 1.16, -0.1);
    B(g, mat(pal.dark), 1.78, 0.09, 0.06, 0, 1.72, -0.1);
    const frameMat = new THREE.MeshStandardMaterial(
      { color: pal.dark, roughness: 0.9, flatShading: true });
    let boardMat = frameMat;
    if (typeof document !== 'undefined' && document.createElement) {
      try {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 160;
        const ctx2d = c.getContext('2d');
        ctx2d.fillStyle = '#2e1c10'; ctx2d.fillRect(0, 0, 512, 160);
        ctx2d.strokeStyle = '#f4c44e'; ctx2d.lineWidth = 7; ctx2d.strokeRect(9, 9, 494, 142);
        ctx2d.textAlign = 'center'; ctx2d.textBaseline = 'middle';
        const fit = (text, weight, size, maxW) => {
          let fs = size;
          ctx2d.font = `${weight} ${fs}px Georgia, serif`;
          while (fs > 18 && ctx2d.measureText(text).width > maxW) {
            fs -= 2;
            ctx2d.font = `${weight} ${fs}px Georgia, serif`;
          }
        };
        ctx2d.fillStyle = '#ffe9b0';
        fit(title.toUpperCase(), '700', 44, 462);
        ctx2d.fillText(title.toUpperCase(), 256, 58);
        ctx2d.fillStyle = '#e8d9b8';
        fit(sub, 'italic', 30, 452);
        ctx2d.fillText(sub, 256, 112);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
        boardMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
      } catch (e) { /* plain board stands */ }
    }
    const board = put(g, boxGeo,
      [frameMat, frameMat, frameMat, frameMat, boardMat, frameMat],
      2.3, 0.72, 0.09, 0, 1.45, 0, true);
    board.userData.own = true;
    for (const sy of [-1, 1]) B(g, mat(pal.dark), 2.38, 0.09, 0.05, 0, 1.45 + sy * 0.4, 0.055);
    for (const sx of [-1, 1]) B(g, mat(pal.dark), 0.09, 0.88, 0.05, sx * 1.19, 1.45, 0.055);
    CN(g, mat(pal.wood), 1.32, 0.4, 0, 1.98, 0, true).scale.z = 0.38;
    SP(g, M.gold, 0.07, 0, 2.22, 0);
    return g;
  }
  const EXPANSION_BUILDERS = {
    porch(rt) {
      const pal = (STYLE_BY_ID.get(rt.def.id) || FURNITURE_STYLES[4]).pal;
      const g = expGroupAt(rt, 0, 5.6);
      B(g, mat(pal.wood), 6.4, 0.3, 2.8, 0, 0.15, 0, 0, true);
      for (let i = 0; i < 5; i++) B(g, mat(pal.dark), 6.3, 0.025, 0.05, 0, 0.305, -1.1 + i * 0.55);
      B(g, M.stone, 2.0, 0.18, 0.7, 0, 0.09, 1.7);
      B(g, M.stoneDark, 2.4, 0.16, 0.6, 0, 0.02, 2.05);
      for (const sx of [-1, 1]) { // front rails either side of the steps
        B(g, mat(pal.wood), 1.85, 0.1, 0.1, sx * 2.0, 1.08, 1.15);
        B(g, mat(pal.wood), 1.85, 0.09, 0.09, sx * 2.0, 0.66, 1.15);
        for (const bx of [1.25, 1.85, 2.45]) B(g, mat(pal.dark), 0.07, 0.78, 0.07, sx * bx, 0.69, 1.15);
        B(g, M.stone, 0.36, 0.3, 0.36, sx * 2.9, 0.42, 1.15);
        B(g, mat(pal.accent), 0.3, 0.12, 0.3, sx * 2.9, 2.62, 1.15);
      }
      for (const x of [-2.9, 2.9]) {
        B(g, mat(pal.dark), 0.2, 2.6, 0.2, x, 1.55, 1.15, 0, true);
        B(g, mat(pal.dark), 0.2, 2.85, 0.2, x, 1.68, -1.15, 0, true);
        B(g, mat(pal.wood), 0.12, 0.1, 2.4, x, 1.05, 0);
        B(g, mat(pal.wood), 0.12, 0.1, 2.4, x, 0.62, 0);
        const sideBeam = B(g, mat(pal.dark), 0.14, 0.16, 2.55, x, 2.98, 0);
        sideBeam.rotation.x = 0.16;
        CY(g, mat(pal.dark), 0.016, 0.3, x * 0.76, 2.62, 1.15);
        CN(g, mat(pal.dark), 0.19, 0.16, x * 0.76, 2.44, 1.15);
        B(g, M.lampGlow, 0.2, 0.26, 0.2, x * 0.76, 2.26, 1.15);
        B(g, mat(pal.dark), 0.26, 0.05, 0.26, x * 0.76, 2.11, 1.15);
      }
      B(g, mat(pal.dark), 6.0, 0.18, 0.16, 0, 2.8, 1.15);
      const roof = B(g, rt.roofMat, 6.9, 0.13, 3.3, 0, 3.05, 0.15, 0, true);
      roof.rotation.x = 0.16;
      const fascia = B(g, mat(pal.dark), 6.9, 0.2, 0.08, 0, 2.74, 1.82);
      fascia.rotation.x = 0.16;
      B(g, mat(pal.accent), 2.2, 0.5, 0.08, 0, 2.46, 1.24);
      B(g, M.gold, 2.24, 0.07, 0.1, 0, 2.2, 1.24);
      B(g, mat(pal.dark), 2.24, 0.07, 0.1, 0, 2.72, 1.24);
      for (const x of [-0.9, 0.9]) B(g, mat(pal.dark), 0.06, 0.26, 0.04, x, 2.72, 1.24);
      CY(g, mat(pal.fabric), 0.32, 0.5, -2.2, 0.55, 0.4);
      SP(g, M.leafLight, 0.34, -2.2, 1.0, 0.4);
      B(g, mat(pal.wood), 1.8, 0.09, 0.45, 1.9, 0.72, -0.72); // porch bench
      B(g, mat(pal.fabric), 1.66, 0.1, 0.4, 1.9, 0.81, -0.72);
      B(g, mat(pal.accent), 0.42, 0.34, 0.14, 1.35, 1.0, -0.88);
      for (const x of [1.15, 2.65]) B(g, mat(pal.dark), 0.1, 0.44, 0.4, x, 0.5, -0.72);
      B(g, mat(pal.wood), 1.8, 0.48, 0.07, 1.9, 1.06, -0.96);
      for (const x of [1.12, 2.68]) B(g, mat(pal.dark), 0.08, 0.62, 0.08, x, 0.98, -0.96);
    },
    stable(rt) {
      const pal = (STYLE_BY_ID.get(rt.def.id) || FURNITURE_STYLES[4]).pal;
      const g = expGroupAt(rt, 9.8, -3.5, -Math.PI / 2);
      B(g, mat(pal.wood), 5.4, 2.9, 0.24, 0, 1.45, -2.1, 0, true);
      B(g, mat(pal.wood), 0.24, 2.9, 4.4, -2.7, 1.45, 0, 0, true);
      B(g, mat(pal.wood), 0.24, 2.9, 4.4, 2.7, 1.45, 0, 0, true);
      for (const s of [-1, 1]) {
        const slab = B(g, rt.roofMat, 3.2, 0.13, 5.0, s * 1.45, 3.45, 0, 0, true);
        slab.rotation.z = -s * 0.42;
        B(g, mat(pal.dark), 0.09, 0.22, 5.0, s * 2.93, 2.74, 0);
        B(g, mat(pal.dark), 0.2, 2.9, 0.2, s * 2.62, 1.45, 2.12, 0, true);
      }
      B(g, mat(pal.dark), 0.24, 0.2, 5.1, 0, 4.13, 0);
      for (const sz of [-1, 1]) {
        const gb = put(g, coneGeo, mat(pal.wood, { flat: true }), 5.4, 1.22, 0.3,
          0, 3.5, sz * 2.06, true);
        void gb;
      }
      B(g, mat(pal.dark), 5.55, 0.24, 0.2, 0, 2.8, 2.12);
      B(g, mat(pal.dark), 5.4, 0.5, 0.14, 0, 0.55, 2.15);
      B(g, mat(pal.dark), 5.4, 0.14, 0.14, 0, 1.25, 2.15);
      for (const x of [-1.8, 0, 1.8]) B(g, mat(pal.wood), 0.13, 1.05, 0.1, x, 0.82, 2.2);
      for (const x of [-1.7, 1.7]) {
        const bale = CY(g, M.hay, 0.55, 0.9, x, 0.67, -1.2, true);
        bale.rotation.z = Math.PI / 2;
        for (const off of [-0.26, 0.26]) {
          const band = CY(g, mat(pal.dark), 0.565, 0.07, x + off, 0.67, -1.2);
          band.rotation.z = Math.PI / 2;
        }
      }
      B(g, mat(pal.dark), 1.8, 0.42, 0.6, 0, 0.33, 1.2);
      B(g, mat(pal.wood), 1.92, 0.08, 0.72, 0, 0.56, 1.2);
      B(g, mat(0x7fb5d9, { rough: 0.3 }), 1.66, 0.05, 0.46, 0, 0.6, 1.2);
      B(g, M.soil, 5.0, 0.12, 3.9, 0, 0.06, 0);
      for (const sx of [-1, 1]) {
        for (const by of [0.85, 1.7, 2.55]) B(g, mat(pal.dark), 0.06, 0.13, 4.35, sx * 2.84, by, 0);
        B(g, mat(pal.dark), 0.28, 2.9, 0.28, sx * 2.7, 1.45, -2.1);
        for (const t of [0.32, 0.62]) { // roof shingle courses
          const band = B(g, mat(pal.dark), 0.17, 0.05, 5.0,
            sx * 2.91 * (1 - t), 2.88 + 1.3 * t, 0);
          band.rotation.z = -sx * 0.42;
        }
      }
      for (const by of [0.85, 1.7, 2.55]) B(g, mat(pal.dark), 5.35, 0.13, 0.06, 0, by, -2.24);
      for (const pz of [-1.95, -0.55]) B(g, mat(pal.dark), 0.13, 1.4, 0.13, 0, 0.82, pz);
      B(g, mat(pal.wood), 0.1, 0.12, 1.55, 0, 1.48, -1.25); // stall divider rails
      B(g, mat(pal.wood), 0.09, 0.1, 1.55, 0, 0.95, -1.25);
      B(g, mat(pal.dark), 1.5, 0.11, 0.11, -1.7, 1.62, 2.28); // saddle rail on the gate
      for (const bx of [-2.3, -1.1]) B(g, mat(pal.dark), 0.08, 0.52, 0.08, bx, 1.4, 2.24);
      B(g, mat(0x7a4a2c), 0.85, 0.26, 0.55, -1.7, 1.82, 2.28);
      B(g, mat(pal.accent), 0.72, 0.12, 0.64, -1.7, 1.7, 2.28);
      CY(g, M.iron, 0.24, 0.42, 2.25, 0.33, 1.75); // water bucket
      CY(g, mat(0x3a6e8a, { rough: 0.25 }), 0.2, 0.05, 2.25, 0.52, 1.75);
    },
    garden(rt) {
      // Buffalo's annex occupies the west side; its garden goes out front.
      const g = rt.def.id === 'buffalo'
        ? expGroupAt(rt, -2, 11.5) : expGroupAt(rt, -8.6, -1.0);
      B(g, M.soil, 5.6, 0.22, 4.2, 0, 0.11, 0, 0, true);
      for (let r = 0; r < 4; r++) {
        const z = -1.55 + r * 1.02;
        B(g, mat(0x5d422a), 5.2, 0.18, 0.62, 0, 0.28, z);
        for (let i = 0; i < 7; i++) {
          const x = -2.25 + i * 0.75;
          CN(g, i % 2 ? M.leaf : M.leafLight, 0.24, 0.55, x, 0.62, z);
          if ((i + r) % 3 === 0) SP(g, mat(0xe86a3a), 0.11, x + 0.12, 0.52, z + 0.14);
        }
      }
      for (const [x, z] of [[-2.9, -2.2], [2.9, -2.2], [-2.9, 2.2], [2.9, 2.2]]) {
        B(g, mat(0x6b4423), 0.14, 0.9, 0.14, x, 0.45, z);
        B(g, mat(0x6b4423), 0.22, 0.08, 0.22, x, 0.93, z);
      }
      for (const y of [0.45, 0.78]) {
        for (const sz of [-1, 1]) B(g, mat(0x8a5a34), 5.85, 0.09, 0.07, 0, y, sz * 2.2);
        for (const sx of [-1, 1]) B(g, mat(0x8a5a34), 0.07, 0.09, 4.45, sx * 2.9, y, 0);
      }
      CY(g, mat(0x8a8f96, { rough: 0.45 }), 0.22, 0.42, 3.3, 0.21, 1.6);
      const spout = CY(g, mat(0x8a8f96, { rough: 0.45 }), 0.04, 0.48, 3.56, 0.3, 1.6);
      spout.rotation.z = 0.95;
      const canHandle = put(g, torusGeo, mat(0x8a8f96, { rough: 0.45 }),
        0.34, 0.34, 0.34, 3.3, 0.5, 1.6);
      canHandle.rotation.y = Math.PI / 2;
    },
    fence(rt) {
      const pal = (STYLE_BY_ID.get(rt.def.id) || FURNITURE_STYLES[4]).pal;
      const wood = mat(pal.wood), dark = mat(pal.dark);
      const run = (x1, z1, x2, z2) => {
        const len = Math.hypot(x2 - x1, z2 - z1);
        const g = expGroupAt(rt, (x1 + x2) / 2, (z1 + z2) / 2,
          Math.atan2(x2 - x1, z2 - z1) - Math.PI / 2);
        const posts = Math.max(2, Math.round(len / 1.8) + 1);
        for (let i = 0; i < posts; i++) {
          const px = -len / 2 + (i * len) / (posts - 1);
          B(g, dark, 0.14, 1.15, 0.14, px, 0.57, 0, 0, true);
          B(g, dark, 0.22, 0.08, 0.22, px, 1.18, 0);
        }
        B(g, wood, len + 0.14, 0.11, 0.07, 0, 0.95, 0);
        B(g, wood, len + 0.14, 0.11, 0.07, 0, 0.5, 0);
      };
      run(-7.5, 7.5, -1.3, 7.5); run(1.3, 7.5, 7.5, 7.5); // front with gate gap
      run(-7.5, 7.5, -7.5, -1); run(7.5, 7.5, 7.5, -1);   // sides
      const gate = expGroupAt(rt, -1.3, 7.5, 0.5); // hinged at fence end, ajar
      B(gate, wood, 2.4, 0.1, 0.07, 1.2, 0.95, 0);
      B(gate, wood, 2.4, 0.1, 0.07, 1.2, 0.45, 0);
      const brace = B(gate, wood, 2.25, 0.09, 0.06, 1.2, 0.7, -0.03);
      brace.rotation.z = 0.21;
      for (const x of [0.15, 1.2, 2.25]) B(gate, dark, 0.11, 1.1, 0.09, x, 0.6, 0);
      for (const y of [0.95, 0.45]) B(gate, M.iron, 0.34, 0.07, 0.1, 0.1, y, 0.05);
      B(gate, M.iron, 0.1, 0.16, 0.12, 2.36, 0.85, 0.04); // latch
    },
    well(rt) {
      const pal = (STYLE_BY_ID.get(rt.def.id) || FURNITURE_STYLES[4]).pal;
      const g = expGroupAt(rt, 6.6, 4.9);
      CY(g, M.stone, 0.85, 0.95, 0, 0.48, 0, true);
      const rim = put(g, torusGeo, M.stoneDark, 1.7, 1.7, 1.0, 0, 0.98, 0);
      rim.rotation.x = Math.PI / 2;
      CY(g, mat(0x3a6e8a, { rough: 0.25 }), 0.7, 0.06, 0, 0.88, 0);
      for (const x of [-0.85, 0.85]) B(g, mat(pal.dark), 0.16, 2.1, 0.16, x, 1.35, 0, 0, true);
      const crank = CY(g, mat(pal.wood), 0.09, 1.9, 0, 2.05, 0);
      crank.rotation.z = Math.PI / 2;
      B(g, mat(pal.dark), 0.06, 0.44, 0.06, 1.0, 1.86, 0);
      const grip = CY(g, mat(pal.wood), 0.04, 0.32, 1.16, 1.66, 0);
      grip.rotation.z = Math.PI / 2;
      CY(g, mat(pal.dark), 0.02, 0.85, 0, 1.62, 0);
      CN(g, mat(pal.wood), 0.24, 0.4, 0, 1.05, 0).rotation.x = Math.PI;
      CY(g, mat(0x3a6e8a, { rough: 0.25 }), 0.21, 0.04, 0, 1.22, 0); // bucket water
      for (const s of [-1, 1]) {
        const slab = B(g, rt.roofMat, 1.35, 0.1, 2.0, s * 0.55, 2.56, 0, 0, true);
        slab.rotation.z = -s * 0.5;
      }
      B(g, mat(pal.dark), 0.18, 0.15, 2.05, 0, 2.9, 0);
    },
    workshop(rt) {
      const pal = (STYLE_BY_ID.get(rt.def.id) || FURNITURE_STYLES[4]).pal;
      const g = expGroupAt(rt, -10.2, -8.6, Math.PI / 2);
      B(g, mat(pal.wood), 4.8, 2.7, 0.24, 0, 1.35, -1.8, 0, true);
      B(g, mat(pal.wood), 0.24, 2.7, 3.8, -2.4, 1.35, 0, 0, true);
      B(g, mat(pal.wood), 0.24, 2.7, 3.8, 2.4, 1.35, 0, 0, true);
      B(g, M.stoneDark, 5.0, 0.14, 4.0, 0, 0.07, 0, 0, true);
      B(g, mat(pal.dark), 4.8, 0.7, 0.16, 0, 2.5, 1.85);
      for (const s of [-1, 1]) {
        const slab = B(g, rt.roofMat, 2.9, 0.13, 4.4, s * 1.3, 3.2, 0, 0, true);
        slab.rotation.z = -s * 0.4;
        B(g, mat(pal.dark), 0.18, 2.7, 0.18, s * 2.28, 1.35, 1.82, 0, true);
      }
      B(g, mat(pal.dark), 0.22, 0.18, 4.5, 0, 3.79, 0);
      for (const sz of [-1, 1]) {
        put(g, coneGeo, mat(pal.wood, { flat: true }), 4.8, 1.08, 0.3, 0, 3.22, sz * 1.76, true);
      }
      B(g, mat(pal.dark), 2.3, 1.15, 0.07, -0.7, 1.82, -1.7); // tool board
      for (let i = 0; i < 4; i++) {
        B(g, mat(pal.accent), 0.09, 0.62, 0.05, -1.55 + i * 0.55, 1.78, -1.64);
        B(g, M.iron, 0.24, 0.12, 0.06, -1.55 + i * 0.55, 2.12, -1.64);
      }
      B(g, mat(pal.dark), 2.6, 0.12, 0.9, -0.7, 0.95, 0.9);
      for (const x of [-1.85, 0.45]) B(g, mat(pal.dark), 0.14, 0.9, 0.8, x, 0.45, 0.9);
      B(g, M.iron, 0.55, 0.3, 0.3, -1.2, 1.16, 0.9);
      const horn = CN(g, M.iron, 0.11, 0.36, -0.8, 1.2, 0.9);
      horn.rotation.z = -Math.PI / 2;
      B(g, mat(pal.accent), 0.7, 0.08, 0.4, -0.2, 1.05, 0.9, 0.3);
      for (const [x, z] of [[1.6, 1.1], [2.05, 0.45]]) {
        CY(g, mat(pal.wood), 0.34, 0.85, x, 0.43, z, true);
        CY(g, mat(pal.dark), 0.36, 0.08, x, 0.65, z);
      }
      CY(g, M.stoneDark, 0.2, 1.3, 1.7, 3.6, -1.2, true);
      CY(g, M.stoneDark, 0.27, 0.12, 1.7, 3.1, -1.2);
      CN(g, M.iron, 0.31, 0.22, 1.7, 4.36, -1.2);
      B(g, mat(pal.dark), 0.07, 0.07, 0.55, 0.9, 2.68, 1.66); // lamp bracket
      CY(g, mat(pal.dark), 0.016, 0.5, 0.9, 2.42, 1.6);
      CN(g, mat(pal.dark), 0.18, 0.17, 0.9, 2.13, 1.6);
      SP(g, M.lampGlow, 0.12, 0.9, 1.98, 1.6);
      CY(g, mat(pal.dark), 0.11, 0.04, 0.9, 1.85, 1.6);
      for (const sx of [-1, 1]) {
        for (const by of [0.8, 2.35]) B(g, mat(pal.dark), 0.06, 0.13, 3.75, sx * 2.54, by, 0);
        B(g, mat(pal.dark), 0.26, 2.7, 0.26, sx * 2.4, 1.35, -1.8);
      }
      for (const by of [0.8, 2.35]) B(g, mat(pal.dark), 4.75, 0.13, 0.06, 0, by, -1.94);
      // framed side window on the east wall
      B(g, mat(pal.dark), 0.08, 1.05, 1.2, 2.54, 1.75, -0.55);
      B(g, M.windowGlow, 0.06, 0.87, 1.02, 2.57, 1.75, -0.55);
      B(g, mat(pal.dark), 0.05, 0.87, 0.07, 2.6, 1.75, -0.55);
      B(g, mat(pal.dark), 0.05, 0.07, 1.02, 2.6, 1.75, -0.55);
      B(g, mat(pal.dark), 0.2, 0.09, 1.34, 2.58, 1.18, -0.55);
      for (let i = 0; i < 4; i++) // plank stack against the back wall
        B(g, mat(pal.wood), 1.9, 0.11, 0.34, 1.35, 0.24 + i * 0.13, -1.42, (i % 2) * 0.04);
      B(g, mat(pal.accent), 0.62, 0.3, 0.34, -1.75, 1.16, 0.9); // toolbox on the bench
      const tbHandle = put(g, torusGeo, M.iron, 0.42, 0.42, 0.42, -1.75, 1.34, 0.9);
      tbHandle.rotation.y = Math.PI / 2;
      CY(g, mat(pal.wood), 0.3, 0.09, 0.35, 0.62, 1.45); // stool
      CY(g, mat(pal.dark), 0.07, 0.58, 0.35, 0.3, 1.45);
    },
    'trophy-hall'(rt) {
      const pal = (STYLE_BY_ID.get(rt.def.id) || FURNITURE_STYLES[4]).pal;
      const g = expGroupAt(rt, 10.4, -9.5, -Math.PI / 2);
      B(g, M.stone, 5.6, 0.3, 4.4, 0, 0.15, 0, 0, true);
      B(g, rt.paintMat, 5.6, 3.0, 0.24, 0, 1.8, -2.1, 0, true);
      B(g, rt.paintMat, 0.24, 3.0, 4.4, -2.8, 1.8, 0, 0, true);
      B(g, rt.paintMat, 0.24, 3.0, 4.4, 2.8, 1.8, 0, 0, true);
      for (const s of [-1, 1]) {
        B(g, mat(pal.dark), 0.24, 3.0, 0.24, s * 2.68, 1.8, 2.08, 0, true);
        const slab = B(g, rt.roofMat, 3.3, 0.13, 5.0, s * 1.5, 3.85, 0, 0, true);
        slab.rotation.z = -s * 0.4;
        B(g, mat(pal.dark), 0.1, 0.24, 5.0, s * 3.04, 3.18, 0);
      }
      B(g, mat(pal.dark), 0.24, 0.2, 5.1, 0, 4.5, 0);
      for (const sz of [-1, 1]) {
        put(g, coneGeo, rt.paintMat, 5.6, 1.22, 0.3, 0, 3.9, sz * 2.06, true);
      }
      B(g, mat(pal.fabric), 2.6, 0.85, 0.08, 0, 2.55, -1.93);
      B(g, M.gold, 2.6, 0.1, 0.09, 0, 2.08, -1.93);
      const rod = CY(g, mat(pal.dark), 0.035, 2.95, 0, 3.04, -1.9);
      rod.rotation.z = Math.PI / 2;
      for (const sx of [-1, 1]) SP(g, M.gold, 0.065, sx * 1.5, 3.04, -1.9);
      const trophies = (store.legends && Array.isArray(store.legends.trophies))
        ? store.legends.trophies.length : 0;
      for (let i = 0; i < 3; i++) {
        const x = -1.7 + i * 1.7;
        B(g, M.stoneDark, 0.7, 0.95, 0.7, x, 0.78, -0.9, 0, true);
        if (i < Math.min(3, trophies)) {
          CY(g, M.gold, 0.06, 0.3, x, 1.4, -0.9);
          CN(g, M.gold, 0.24, 0.42, x, 1.78, -0.9).rotation.x = Math.PI;
          SP(g, M.gold, 0.09, x, 2.05, -0.9);
        } else {
          B(g, mat(pal.pale), 0.44, 0.1, 0.04, x, 1.05, -0.53);
        }
      }
      B(g, mat(pal.dark), 5.5, 0.16, 0.18, 0, 3.38, 0.8); // pendant beam
      CY(g, mat(pal.dark), 0.016, 0.62, 0, 3.04, 0.8);
      CN(g, mat(pal.accent), 0.25, 0.25, 0, 2.72, 0.8);
      SP(g, M.lampGlow, 0.13, 0, 2.58, 0.8);
      for (const sx of [-1, 1]) {
        for (const by of [0.95, 3.05]) B(g, mat(pal.dark), 0.06, 0.14, 4.35, sx * 2.94, by, 0);
        B(g, mat(pal.dark), 0.3, 3.0, 0.3, sx * 2.8, 1.8, -2.1);
        B(g, mat(pal.dark), 0.08, 1.15, 1.3, sx * 2.94, 2.0, -0.5); // side window
        B(g, M.windowGlow, 0.06, 0.97, 1.12, sx * 2.97, 2.0, -0.5);
        B(g, mat(pal.dark), 0.05, 0.97, 0.07, sx * 3.0, 2.0, -0.5);
        B(g, mat(pal.dark), 0.05, 0.07, 1.12, sx * 3.0, 2.0, -0.5);
        B(g, mat(pal.dark), 0.2, 0.09, 1.44, sx * 2.98, 1.38, -0.5);
        CY(g, M.gold, 0.05, 0.85, sx * 1.95, 0.72, 0.65); // rope-barrier stanchions
        SP(g, M.gold, 0.085, sx * 1.95, 1.19, 0.65);
        CY(g, M.stoneDark, 0.2, 0.09, sx * 1.95, 0.35, 0.65);
      }
      for (const by of [0.95, 3.05]) B(g, mat(pal.dark), 5.55, 0.14, 0.06, 0, by, -2.24);
      B(g, M.stone, 2.4, 0.18, 0.75, 0, 0.12, 2.5); // entry step
      B(g, mat(pal.fabric), 1.7, 0.045, 3.4, 0, 0.325, 0.55); // runner carpet
      B(g, M.gold, 1.5, 0.05, 3.2, 0, 0.335, 0.55);
      B(g, mat(pal.fabric), 1.3, 0.055, 3.0, 0, 0.345, 0.55);
      for (const [rx, rz2] of [[-1.3, 0.1], [0, -0.14], [1.3, 0.1]]) {
        const ropeSeg = B(g, mat(pal.accent), 1.36, 0.07, 0.07, rx, 1.06 + rz2 * 0.4, 0.65);
        ropeSeg.rotation.z = rz2;
      }
    },
    sign(rt) { signMesh(rt, 3.1, 6.4, rt.def.name, 'home sweet home'); },
    lanterns(rt) {
      const pal = (STYLE_BY_ID.get(rt.def.id) || FURNITURE_STYLES[4]).pal;
      const dirL = annexDirLocal(rt), perp = [dirL[1], -dirL[0]];
      const base = [rt.annexLocal.lx + dirL[0] * (rt.D / 2 + 0.7),
        rt.annexLocal.lz + dirL[1] * (rt.D / 2 + 0.7)];
      const spots = [[-3.6, 6.2], [3.6, 6.2],
        [base[0] - perp[0] * (rt.W / 2 - 0.3), base[1] - perp[1] * (rt.W / 2 - 0.3)],
        [base[0] + perp[0] * (rt.W / 2 - 0.3), base[1] + perp[1] * (rt.W / 2 - 0.3)]];
      for (const [lx, lz] of spots) {
        const g = expGroupAt(rt, lx, lz, 0, { raw: true });
        CY(g, mat(pal.dark), 0.15, 0.14, 0, 0.07, 0);
        CY(g, mat(pal.dark), 0.06, 2.1, 0, 1.05, 0, true);
        B(g, M.iron, 0.37, 0.07, 0.37, 0, 2.05, 0);
        B(g, M.iron, 0.37, 0.07, 0.37, 0, 2.46, 0);
        for (const [cx, cz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]])
          B(g, M.iron, 0.05, 0.42, 0.05, cx, 2.25, cz);
        B(g, M.lampGlow, 0.24, 0.34, 0.24, 0, 2.25, 0);
        CN(g, mat(pal.dark), 0.36, 0.27, 0, 2.62, 0);
        SP(g, M.gold, 0.05, 0, 2.79, 0);
      }
    },
    'yard-trees'(rt) {
      // Buffalo spots avoid its west-side annex and mirrored stable
      // (negative lz mirrors to the front yard there; see expGroupAt).
      const spots = rt.def.id === 'buffalo'
        ? [[5.5, -6, 0.9], [-7.4, -13.5, 1.25], [7.2, -12.5, 1.1]]
        : [[-8.2, 3.4, 1.1], [8.6, 1.2, 0.9], [-7.4, -13.5, 1.25]];
      for (const [lx, lz, s] of spots) {
        const g = expGroupAt(rt, lx, lz);
        CY(g, M.soil, 0.85 * s, 0.09, 0, 0.045, 0);
        CN(g, mat(0x5d422a), 0.36 * s, 0.42 * s, 0, 0.2 * s, 0);
        CY(g, mat(0x5d422a), 0.17 * s, 2.2 * s, 0, 1.1 * s, 0, true);
        for (const sd of [-1, 1]) {
          const branch = CY(g, mat(0x5d422a), 0.065 * s, 1.15 * s,
            sd * 0.4 * s, 2.35 * s, sd * 0.14 * s);
          branch.rotation.z = -sd * 0.72;
          branch.rotation.x = sd * 0.18;
        }
        SP(g, M.leaf, 1.25 * s, 0, 3.0 * s, 0, 1, 0.92, 1);
        SP(g, M.leafLight, 0.85 * s, 0.75 * s, 2.5 * s, 0.3 * s);
        SP(g, M.leaf, 0.8 * s, -0.7 * s, 2.65 * s, -0.35 * s);
        for (let i = 0; i < 5; i++) {
          const a = i * 1.26;
          SP(g, mat(0xe86a3a), 0.09 * s, Math.sin(a) * 1.05 * s, (2.7 + (i % 2) * 0.5) * s, Math.cos(a) * 1.05 * s);
        }
      }
    },
    'flower-beds'(rt) {
      const cols = [0xe86a9a, 0xf4c44e, 0xb56ad9, 0xe86a3a, 0xf7f1de];
      const bed = (lx, lz, w, ry = 0) => {
        const g = expGroupAt(rt, lx, lz, ry, { raw: true });
        B(g, M.soil, w, 0.24, 0.95, 0, 0.12, 0, 0, true);
        B(g, mat(0x8a5a34), w + 0.12, 0.14, 1.05, 0, 0.07, 0);
        for (const sz of [-1, 1]) B(g, mat(0x6b4423), w + 0.18, 0.1, 0.1, 0, 0.17, sz * 0.53);
        for (const sx of [-1, 1]) B(g, mat(0x6b4423), 0.1, 0.1, 1.12, sx * (w / 2 + 0.05), 0.17, 0);
        const n = Math.round(w / 0.42);
        for (let i = 0; i < n; i++) {
          const x = -w / 2 + 0.25 + i * 0.42;
          CN(g, M.leaf, 0.15, 0.4, x, 0.42, (i % 2 ? 0.2 : -0.2));
          SP(g, mat(cols[i % cols.length]), 0.1, x, 0.66, (i % 2 ? 0.2 : -0.2));
        }
      };
      const dirL = annexDirLocal(rt), perp = [dirL[1], -dirL[0]];
      const base = [rt.annexLocal.lx + dirL[0] * (rt.D / 2 + 0.85),
        rt.annexLocal.lz + dirL[1] * (rt.D / 2 + 0.85)];
      const bedRy = Math.atan2(dirL[0], dirL[1]);
      bed(base[0] - perp[0] * (rt.W / 4 + 1.4), base[1] - perp[1] * (rt.W / 4 + 1.4), 3.2, bedRy);
      bed(base[0] + perp[0] * (rt.W / 4 + 1.4), base[1] + perp[1] * (rt.W / 4 + 1.4), 3.2, bedRy);
      bed(-3.4, 4.6, 2.6); bed(3.4, 4.6, 2.6);
    },
  };
  const PENDING_SPOTS = {
    stable: [9.8, -3.5], workshop: [-10.2, -8.6], 'trophy-hall': [10.4, -9.5],
  };
  function scaffolding(rt, expId) {
    const spot = PENDING_SPOTS[expId] || [8, -6];
    const g = expGroupAt(rt, spot[0], spot[1]);
    const pole = mat(0x8a6a42);
    for (const [x, z] of [[-2.4, -1.9], [2.4, -1.9], [-2.4, 1.9], [2.4, 1.9]])
      CY(g, pole, 0.07, 3.4, x, 1.7, z, true);
    for (const y of [1.5, 3.0]) {
      B(g, pole, 5.0, 0.1, 0.12, 0, y, -1.9);
      B(g, pole, 5.0, 0.1, 0.12, 0, y, 1.9);
      B(g, pole, 0.12, 0.1, 4.0, -2.4, y, 0);
      B(g, pole, 0.12, 0.1, 4.0, 2.4, y, 0);
    }
    B(g, mat(0xb08a56), 4.9, 0.09, 1.1, 0, 3.08, -1.3);
    const diag = B(g, pole, 5.1, 0.09, 0.09, 0, 2.25, 1.94);
    diag.rotation.z = 0.42;
    const diag2 = B(g, pole, 5.1, 0.09, 0.09, 0, 2.25, -1.94);
    diag2.rotation.z = -0.42;
    const tarp = B(g, mat(0xd9c9a3), 2.6, 0.06, 2.2, -1.1, 3.06, 0.7, 0.2);
    tarp.rotation.z = 0.05; tarp.rotation.x = -0.04;
    for (const lx of [1.35, 1.85]) B(g, pole, 0.07, 3.15, 0.07, lx, 1.58, 2.04);
    for (let i = 0; i < 6; i++) B(g, pole, 0.56, 0.06, 0.06, 1.6, 0.45 + i * 0.5, 2.04);
    for (let i = 0; i < 3; i++) // neat brick stack
      B(g, mat(0xa85a44), 0.95, 0.22, 0.58, -1.85 + (i % 2) * 0.07, 0.3 + i * 0.24, -1.15, (i % 2) * 0.06);
    CY(g, M.iron, 0.23, 0.42, 2.0, 0.21, -1.25);
    const bucketHandle = put(g, torusGeo, M.iron, 0.44, 0.44, 0.44, 2.0, 0.44, -1.25);
    bucketHandle.rotation.y = 0.5;
    B(g, M.soil, 4.6, 0.18, 3.6, 0, 0.09, 0);
    for (const [x, z] of [[1.8, 1.4], [2.3, 0.7], [-2.0, 1.5]])
      B(g, mat(0xa8763e), 0.9, 0.14, 0.3, x, 0.25, z, x);
    signMesh(rt, spot[0], spot[1] + 3.1, 'Building', 'ready in 2 days');
  }
  function rebuildExpansions(rt) {
    clearGroup(rt.expGroup);
    for (const id of home.expansions[rt.def.id] || []) {
      const builder = EXPANSION_BUILDERS[id];
      if (builder) builder(rt);
    }
    for (const p of home.pending)
      if (p.houseId === rt.def.id) scaffolding(rt, p.id);
    applyPaintRoof(rt);
  }

  // ---------------------------------------------------------- bonuses --
  function computeBonuses() {
    const b = {
      sleepStamina: 0, storageBonus: 0, mealStrengthPct: 0,
      courierBonusPct: 0, comfort: 0, partnerRest: false, eagleRest: false,
      trophyDisplays: 0, canDisplayLegends: false, displayedTrophies: [],
      gardenIncomePerDay: 0, capacityByHouse: {}, placedTotal: 0, notes: [],
    };
    for (const rt of houses) {
      b.capacityByHouse[rt.def.id] = capacityOf(rt.def.id);
      if (!isOwned(rt.def.id)) continue;
      if ((home.expansions[rt.def.id] || []).includes('garden'))
        b.gardenIncomePerDay += GARDEN_SOL_PER_DAY;
      if ((home.expansions[rt.def.id] || []).includes('workshop'))
        b.storageBonus += 20;
      for (const entry of home.placed[rt.def.id] || []) {
        const item = CATALOG_BY_ID.get(entry.itemId);
        if (!item) continue;
        b.placedTotal += 1;
        const t = item.tier;
        switch (item.cat) {
          case 'bed': b.sleepStamina = Math.max(b.sleepStamina, SLEEP_STAMINA[t]); break;
          case 'wardrobe': b.storageBonus += (t + 1) * 8; break;
          case 'storage-chest': b.storageBonus += (t + 1) * 5; break;
          case 'stove': b.mealStrengthPct = Math.max(b.mealStrengthPct, (t + 1) * 6); break;
          case 'map-desk': b.courierBonusPct = Math.max(b.courierBonusPct, (t + 1) * 2); break;
          case 'trophy-display': b.trophyDisplays += 1; b.comfort += t + 1; break;
          case 'partner-bed': b.partnerRest = true; b.comfort += t + 1; break;
          case 'perch': b.eagleRest = true; b.comfort += t + 1; break;
          case 'fireplace': b.comfort += (t + 1) * 2; break;
          default: b.comfort += t + 1;
        }
      }
    }
    const legends = isPlainObject(store.legends) ? store.legends : {};
    const trophies = Array.isArray(legends.trophies) ? legends.trophies : [];
    b.canDisplayLegends = b.trophyDisplays > 0 ||
      houses.some((rt) => isOwned(rt.def.id) &&
        (home.expansions[rt.def.id] || []).includes('trophy-hall'));
    b.displayedTrophies = b.canDisplayLegends ? [...trophies] : [];
    if (b.sleepStamina) b.notes.push(`Sleep stamina +${b.sleepStamina} (best bed)`);
    if (b.storageBonus) b.notes.push(`Storage capacity +${b.storageBonus}`);
    if (b.mealStrengthPct) b.notes.push(`Meal strength +${b.mealStrengthPct}% (best stove)`);
    if (b.courierBonusPct) b.notes.push(`Courier pay +${b.courierBonusPct}% (best map desk)`);
    if (b.comfort) b.notes.push(`Home comfort ${b.comfort}`);
    if (b.gardenIncomePerDay) b.notes.push(`Garden income ${b.gardenIncomePerDay} SOL/day`);
    home.bonuses = b;
    return b;
  }
  function refreshAll(rt) {
    if (rt) { rebuildFurniture(rt); rebuildExpansions(rt); }
    computeBonuses();
  }
  for (const rt of houses) { rebuildFurniture(rt); rebuildExpansions(rt); }
  computeBonuses();

  // One real light for every annex, moved to the nearest owned house.
  const annexLight = new THREE.PointLight(0xffb36b, 0, 21, 1.7);
  annexLight.name = 'home-annex-light';
  group.add(annexLight);
  let stagedHouseId = null;

  // ------------------------------------------------------------ panel --
  const view = { houseId: 'meridian', tab: 'furniture', cat: 'all', style: 'meridian', tier: 'common' };
  let panelRoot = null;
  const SELECT_STYLE = 'background:#171233;color:#fff3d6;border:2px solid #8a6ec9;' +
    'border-radius:9px;padding:7px;margin:4px 6px 4px 0;font:600 14px system-ui,sans-serif;max-width:100%';
  const GRID_STYLE = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:8px';
  function gardenAccrued(houseId) {
    if (!(home.expansions[houseId] || []).includes('garden')) return 0;
    const last = dayNumOfKey(home.garden[houseId]);
    if (last === null) return 0;
    return Math.min(Math.max(0, todayNum() - last), 7) * GARDEN_SOL_PER_DAY;
  }
  function houseOptions(selectedId) {
    return houses.map((rt) => {
      const owned = isOwned(rt.def.id);
      return `<option value="${rt.def.id}"${rt.def.id === selectedId ? ' selected' : ''}>` +
        `${esc(rt.def.name)}${owned ? '' : ' (not owned)'}</option>`;
    }).join('');
  }
  function panelHeader(rt) {
    const owned = isOwned(rt.def.id);
    const placed = (home.placed[rt.def.id] || []).length;
    const tabs = [['furniture', 'Furniture'], ['placed', 'Placed & Storage'],
      ['build', 'Build'], ['bonuses', 'Bonuses']];
    return `<p><select data-sel="house" style="${SELECT_STYLE}" aria-label="House">${houseOptions(rt.def.id)}</select></p>` +
      `<p class="muted">${esc(rt.def.village)} · ${owned ? 'owned' : 'not owned'} · ` +
      `furniture ${placed}/${capacityOf(rt.def.id)} slots · ` +
      `<span class="gold">${solBalance()} SOL</span> · ${cropHeld()} crop (produce) in pack</p>` +
      (owned ? `<p>${tabs.map(([id, label]) =>
        `<button data-act="tab" data-id="${id}"${view.tab === id ? '' : ' class="ghost"'}>${label}</button>`).join('')}</p>` : '');
  }
  function furnitureTab(rt) {
    const items = FURNITURE_CATALOG.filter((it) =>
      (view.cat === 'all' || it.cat === view.cat) &&
      it.style === view.style &&
      (view.tier === 'all' || it.tierId === view.tier));
    const shown = items.slice(0, 60);
    const catOpts = `<option value="all"${view.cat === 'all' ? ' selected' : ''}>All categories</option>` +
      FURNITURE_CATEGORIES.map((c) =>
        `<option value="${c.id}"${view.cat === c.id ? ' selected' : ''}>${c.label}</option>`).join('');
    const styleOpts = FURNITURE_STYLES.map((s) =>
      `<option value="${s.id}"${view.style === s.id ? ' selected' : ''}>${s.label}</option>`).join('');
    const tierOpts = `<option value="all"${view.tier === 'all' ? ' selected' : ''}>All qualities</option>` +
      FURNITURE_TIERS.map((t) =>
        `<option value="${t.id}"${view.tier === t.id ? ' selected' : ''}>${t.label}</option>`).join('');
    const full = (home.placed[rt.def.id] || []).length >= capacityOf(rt.def.id);
    let html = `<p><select data-sel="cat" style="${SELECT_STYLE}" aria-label="Category">${catOpts}</select>` +
      `<select data-sel="style" style="${SELECT_STYLE}" aria-label="Style">${styleOpts}</select>` +
      `<select data-sel="tier" style="${SELECT_STYLE}" aria-label="Quality">${tierOpts}</select></p>` +
      `<p class="muted">${items.length} of 500 catalogued variants match` +
      `${items.length > shown.length ? ` — showing first ${shown.length}, refine the filters` : ''}. ` +
      `Buy &amp; place uses the first free ${'slot'}; wall pieces (painting, curtain, clock) use wall slots.</p>` +
      (full ? `<p class="gold">This house is full (${capacityOf(rt.def.id)} slots). ` +
        `Store or sell a piece, or build a porch, workshop or trophy hall for more slots.</p>` : '');
    html += `<div style="${GRID_STYLE}">` + shown.map((it) =>
      `<div class="card"><b>${esc(it.name)}</b><br>` +
      `<span class="muted">${esc(it.bonus)}${it.wall ? ' · wall slot' : ''}</span><br>` +
      `<span class="gold">${it.price} SOL</span>` +
      (it.big ? `<br><span class="muted">Big piece — delivered by wagon. ` +
        `Escorting it is optional; skip the escort, no fuss.</span>` : '') +
      `<br><button data-act="buy-place" data-id="${it.id}"${full ? ' disabled' : ''}>` +
      `${it.big ? 'Buy & place (wagon delivery)' : 'Buy & place'}</button>` +
      `<button class="ghost" data-act="buy-storage" data-id="${it.id}">Buy to storage</button></div>`
    ).join('') + '</div>';
    return html;
  }
  function placedTab(rt) {
    let html = '';
    if (showcase && showcase.houseId === rt.def.id)
      html += `<div class="card"><b>Showcase staging is showing</b> — premium pieces ` +
        `placed for display only, not saved. <button data-act="clear-showcase">Clear showcase</button></div>`;
    const placed = home.placed[rt.def.id] || [];
    html += `<h3>Placed in ${esc(rt.def.name)} (${placed.length}/${capacityOf(rt.def.id)})</h3>`;
    if (!placed.length) html += '<p class="muted">Nothing placed yet. The Furniture tab is full of ideas.</p>';
    html += placed.map((entry, idx) => {
      const it = CATALOG_BY_ID.get(entry.itemId);
      const slot = rt.slots[entry.slot];
      if (!it) return '';
      return `<div class="card"><b>${esc(it.name)}</b> ` +
        `<span class="muted">${slot ? slot.kind : '?'} slot ${entry.slot + 1} · facing ${entry.rot * 90}° · ${esc(it.bonus)}</span><br>` +
        `<button data-act="rotate" data-idx="${idx}">Rotate</button>` +
        `<button data-act="move" data-idx="${idx}">Move to next slot</button>` +
        `<button class="ghost" data-act="store-placed" data-idx="${idx}">Store</button>` +
        `<button class="ghost" data-act="sell-placed" data-idx="${idx}">Sell back ${Math.floor(it.price / 2)} SOL</button></div>`;
    }).join('');
    html += `<h3>Storage (${home.ownedFurniture.length} pieces, shared between houses)</h3>`;
    if (!home.ownedFurniture.length)
      html += '<p class="muted">Storage is empty. Buy to storage, or store a placed piece.</p>';
    html += home.ownedFurniture.map((id, idx) => {
      const it = CATALOG_BY_ID.get(id);
      if (!it) return '';
      return `<div class="card"><b>${esc(it.name)}</b> ` +
        `<span class="muted">${esc(it.bonus)}</span><br>` +
        `<button data-act="place-stored" data-idx="${idx}">Place here</button>` +
        `<button class="ghost" data-act="sell-stored" data-idx="${idx}">Sell ${Math.floor(it.price / 2)} SOL</button></div>`;
    }).join('');
    return html;
  }
  function buildTab(rt) {
    const owned = home.expansions[rt.def.id] || [];
    let html = `<p class="muted">Expansions cost SOL plus crop bundles (produce) as building ` +
      `material. Small work is instant; the stable, workshop and trophy hall take ` +
      `2 in-game days under scaffolding.</p>`;
    html += `<div style="${GRID_STYLE}">` + EXPANSION_DEFS.map((exp) => {
      const isBuilt = owned.includes(exp.id);
      const pending = home.pending.find((p) => p.houseId === rt.def.id && p.id === exp.id);
      let stateLine = '';
      let button = '';
      if (pending) {
        stateLine = `<br><span class="gold">Under construction — ready ${esc(pending.readyDayKey)}</span>`;
        button = '<button disabled>Building…</button>';
      } else if (exp.id === 'repaint') {
        stateLine = `<br><span class="muted">Current: ${PAINT_COLORS[home.paint[rt.def.id]].label}</span>`;
        button = `<button data-act="build" data-id="${exp.id}">Repaint — ${exp.price} SOL</button>`;
      } else if (exp.id === 'roof') {
        stateLine = `<br><span class="muted">Current: ${ROOF_STYLES[home.roof[rt.def.id]].label}</span>`;
        button = `<button data-act="build" data-id="${exp.id}">Change roof — ${exp.price} SOL</button>`;
      } else if (isBuilt) {
        stateLine = '<br><span class="gold">Built</span>';
        button = '<button disabled>Built</button>';
        if (exp.id === 'garden') {
          const accrued = gardenAccrued(rt.def.id);
          stateLine += `<br><span class="muted">${GARDEN_SOL_PER_DAY} SOL/day · ` +
            `${accrued} SOL ready to collect</span>`;
          button = `<button data-act="collect-garden"${accrued > 0 ? '' : ' disabled'}>` +
            `Collect ${accrued} SOL</button>`;
        }
      } else {
        button = `<button data-act="build" data-id="${exp.id}">Build — ${exp.price} SOL` +
          `${exp.crop ? ` + ${exp.crop} crop` : ''}${exp.days ? ` · ${exp.days} days` : ''}</button>`;
      }
      return `<div class="card"><b>${exp.label}</b><br>` +
        `<span class="muted">${esc(exp.desc)}</span>${stateLine}<br>${button}</div>`;
    }).join('') + '</div>';
    return html;
  }
  function bonusesTab(rt) {
    const b = computeBonuses();
    const legends = isPlainObject(store.legends) ? store.legends : {};
    const trophies = Array.isArray(legends.trophies) ? legends.trophies : [];
    const fates = isPlainObject(legends.fates) ? legends.fates : {};
    const fateLines = Object.entries(fates).filter(([, v]) => v)
      .map(([k, v]) => `${k}: ${v}`);
    const row = (label, value) =>
      `<div class="card"><b>${label}</b><br><span class="muted">${esc(value)}</span></div>`;
    let html = '<p class="muted">Active bonuses across every house you own. ' +
      'These numbers are published for other systems (sleep, storage, cooking, courier pay) to read.</p>';
    html += row('Sleep stamina', b.sleepStamina ? `+${b.sleepStamina} from your best bed` : 'No bed placed yet');
    html += row('Storage capacity', b.storageBonus ? `+${b.storageBonus} from wardrobes, chests and workshops` : 'No wardrobe, chest or workshop yet');
    html += row('Meal strength', b.mealStrengthPct ? `+${b.mealStrengthPct}% from your best stove` : 'No stove placed yet');
    html += row('Courier pay', b.courierBonusPct ? `+${b.courierBonusPct}% route-planning bonus from your best map desk` : 'No map desk placed yet');
    html += row('Home comfort', `${b.comfort} from ${b.placedTotal} placed pieces`);
    html += row('Partners at home',
      `${b.partnerRest ? 'Horse & dog have a proper bed. ' : 'No partner bed yet. '}` +
      `${b.eagleRest ? 'Eagle has a perch.' : 'No eagle perch yet.'}`);
    html += row('Garden income', b.gardenIncomePerDay
      ? `${b.gardenIncomePerDay} SOL/day across your gardens (collect in the Build tab)`
      : 'No garden plot built yet');
    html += `<h3>Legend trophies</h3>`;
    if (!b.canDisplayLegends)
      html += '<p class="muted">Place a trophy display or build a trophy hall to show legend trophies at home.</p>';
    else if (!trophies.length)
      html += '<p class="muted">Your display stands ready — no legend trophies won yet. ' +
        'The legends are out there, on their calendar dates.</p>';
    else
      html += `<div class="card"><b>On display:</b> ${trophies.map((t) => esc(String(t))).join(', ')}</div>`;
    if (fateLines.length)
      html += `<div class="card"><b>Legend fates:</b> ${fateLines.map(esc).join(' · ')}</div>`;
    html += `<p class="muted">This house: ${esc(rt.def.name)}, ` +
      `${(home.placed[rt.def.id] || []).length}/${capacityOf(rt.def.id)} furniture slots used.</p>`;
    return html;
  }
  function panelHtml() {
    const rt = houseById.get(view.houseId) || houses[0];
    let html = panelHeader(rt);
    if (!isOwned(rt.def.id)) {
      html += `<div class="card"><b>${esc(rt.def.name)} is not yours yet.</b><br>` +
        `<span class="muted">Buy the house first at its safe house sign` +
        `${rt.def.price ? ` (${rt.def.price} SOL)` : ''}, then come back to furnish and build. ` +
        `The empty annex behind the lodge shows the room waiting for you.</span></div>` +
        `<p class="muted">Tip: press Y anywhere to open the studio for your nearest owned house.</p>`;
      return html;
    }
    if (view.tab === 'placed') html += placedTab(rt);
    else if (view.tab === 'build') html += buildTab(rt);
    else if (view.tab === 'bonuses') html += bonusesTab(rt);
    else html += furnitureTab(rt);
    html += '<p class="muted">Earn out in the valley, decorate at home, explore with rested ' +
      'partners, and bring the legend trophies back to the display. Press Y for your nearest owned house.</p>';
    return html;
  }
  function rerender() {
    if (panelRoot && ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen())
      panelRoot.innerHTML = panelHtml();
  }
  function openPanel(houseId) {
    if (!ctx.ui || typeof ctx.ui.open !== 'function') {
      say('Home Studio panel is unavailable right now.');
      return;
    }
    const rt = houseById.get(houseId) || houses[0];
    view.houseId = rt.def.id;
    view.style = STYLE_BY_ID.has(rt.def.id) ? rt.def.id : 'meridian';
    ctx.ui.open('Home Studio — Furnish & Build', panelHtml(), (root, close) => {
      panelRoot = root;
      root.addEventListener('click', (ev) => {
        const btn = ev.target.closest ? ev.target.closest('button[data-act]') : null;
        if (!btn || btn.disabled) return;
        handleAction(btn.dataset.act, btn.dataset, close);
      });
      root.addEventListener('change', (ev) => {
        const sel = ev.target.closest ? ev.target.closest('select[data-sel]') : null;
        if (!sel) return;
        const kind = sel.dataset.sel;
        if (kind === 'house') {
          view.houseId = sel.value;
          view.style = STYLE_BY_ID.has(sel.value) ? sel.value : 'meridian';
        } else if (kind === 'cat') view.cat = sel.value;
        else if (kind === 'style') view.style = sel.value;
        else if (kind === 'tier') view.tier = sel.value;
        rerender();
      });
    });
  }

  // ----------------------------------------------------------- actions --
  function gainXp(n) { try { ctx.gainXp && ctx.gainXp(n); } catch (e) { /* optional */ } }
  function guardOwned(rt) {
    if (isOwned(rt.def.id)) return true;
    say(`Buy ${rt.def.name} first at its safe house sign, then furnish it.`, 4600);
    return false;
  }
  function guardShowcase(rt) {
    if (showcase && showcase.houseId === rt.def.id) {
      say('Showcase staging is showing here — clear it in Placed & Storage before decorating.', 4600);
      return false;
    }
    return true;
  }
  function afterChange(rt) {
    refreshAll(rt);
    persist();
    rerender();
  }
  function buyPlace(rt, item) {
    if (!guardOwned(rt) || !guardShowcase(rt)) return;
    if ((home.placed[rt.def.id] || []).length >= capacityOf(rt.def.id)) {
      say(`${rt.def.name} is full — store or sell a piece, or build for more slots.`, 4600);
      return;
    }
    const slot = freeSlot(rt, item);
    if (!slot) {
      say(item.wall ? 'No free wall slot in this annex.' : 'No free floor slot in this annex.', 4600);
      return;
    }
    if (!spend(item.price, item.name)) { rerender(); return; }
    home.placed[rt.def.id].push({ itemId: item.id, slot: slot.i, rot: 0 });
    gainXp(3);
    say(item.big
      ? `The wagon crew delivers your ${item.name} and sets it in place — escort skipped, no fuss. (−${item.price} SOL)`
      : `Placed ${item.name} in ${rt.def.name}. (−${item.price} SOL)`, 4600);
    afterChange(rt);
  }
  function handleAction(act, data, close) {
    const rt = houseById.get(view.houseId) || houses[0];
    const idx = Number(data.idx);
    if (act === 'tab') { view.tab = data.id; rerender(); return; }
    if (act === 'close') { close(); return; }
    if (act === 'clear-showcase') { clearShowcase(); rerender(); return; }
    if (act === 'buy-place' || act === 'buy-storage') {
      const item = CATALOG_BY_ID.get(data.id);
      if (!item) return;
      if (act === 'buy-place') { buyPlace(rt, item); return; }
      if (!guardOwned(rt)) return;
      if (!spend(item.price, item.name)) { rerender(); return; }
      home.ownedFurniture.push(item.id);
      gainXp(3);
      say(`${item.name} bought into storage. (−${item.price} SOL)`, 4200);
      afterChange(rt);
      return;
    }
    if (act === 'place-stored') {
      const item = CATALOG_BY_ID.get(home.ownedFurniture[idx]);
      if (!item || !guardOwned(rt) || !guardShowcase(rt)) return;
      if ((home.placed[rt.def.id] || []).length >= capacityOf(rt.def.id)) {
        say(`${rt.def.name} is full — build a porch, workshop or trophy hall for more slots.`, 4600);
        return;
      }
      const slot = freeSlot(rt, item);
      if (!slot) { say('No free slot of the right kind in this annex.', 4600); return; }
      home.ownedFurniture.splice(idx, 1);
      home.placed[rt.def.id].push({ itemId: item.id, slot: slot.i, rot: 0 });
      say(`Placed ${item.name} in ${rt.def.name}.`);
      afterChange(rt);
      return;
    }
    if (act === 'sell-stored' || act === 'sell-placed') {
      const list = act === 'sell-stored' ? home.ownedFurniture : home.placed[rt.def.id];
      const entry = list && list[idx];
      const item = CATALOG_BY_ID.get(act === 'sell-stored' ? entry : entry && entry.itemId);
      if (!item) return;
      list.splice(idx, 1);
      const value = Math.floor(item.price / 2);
      earn(value);
      say(`Sold ${item.name} back for ${value} SOL (half price).`);
      afterChange(rt);
      return;
    }
    if (act === 'rotate' || act === 'move' || act === 'store-placed') {
      const entry = (home.placed[rt.def.id] || [])[idx];
      const item = entry && CATALOG_BY_ID.get(entry.itemId);
      if (!entry || !item || !guardShowcase(rt)) return;
      if (act === 'rotate') entry.rot = (entry.rot + 1) % 4;
      else if (act === 'move') {
        const slot = freeSlot(rt, item, entry.slot);
        if (!slot || slot.i === entry.slot) { say('No other free slot of that kind here.'); return; }
        entry.slot = slot.i;
      } else {
        home.placed[rt.def.id].splice(idx, 1);
        home.ownedFurniture.push(item.id);
        say(`${item.name} moved to storage.`);
      }
      afterChange(rt);
      return;
    }
    if (act === 'collect-garden') {
      const accrued = gardenAccrued(rt.def.id);
      if (accrued <= 0) { say('The garden needs another day before it pays out.'); return; }
      earn(accrued);
      home.garden[rt.def.id] = todayKey();
      gainXp(5);
      say(`Collected ${accrued} SOL of garden produce money at ${rt.def.name}.`, 4600);
      afterChange(rt);
      return;
    }
    if (act === 'build') {
      const exp = EXPANSION_BY_ID.get(data.id);
      if (!exp || !guardOwned(rt)) return;
      const built = home.expansions[rt.def.id] || [];
      if (built.includes(exp.id) && !exp.repeatable) { say(`${exp.label} is already built here.`); return; }
      if (home.pending.some((p) => p.houseId === rt.def.id && p.id === exp.id)) {
        say(`${exp.label} is already under construction here.`); return;
      }
      if (exp.crop > cropHeld()) {
        say(`Building ${exp.label} needs ${exp.crop} crop bundles as material — you hold ${cropHeld()}. ` +
          'Harvest fields or buy produce first.', 5200);
        return;
      }
      if (!spend(exp.price, exp.label)) { rerender(); return; }
      if (exp.crop) store.goods.crop = cropHeld() - exp.crop;
      gainXp(15);
      if (exp.id === 'repaint') {
        home.paint[rt.def.id] = (home.paint[rt.def.id] + 1) % PAINT_COLORS.length;
        if (!built.includes(exp.id)) built.push(exp.id);
        say(`Annex repainted ${PAINT_COLORS[home.paint[rt.def.id]].label} at ${rt.def.name}. (−${exp.price} SOL)`, 4600);
      } else if (exp.id === 'roof') {
        home.roof[rt.def.id] = (home.roof[rt.def.id] + 1) % ROOF_STYLES.length;
        if (!built.includes(exp.id)) built.push(exp.id);
        say(`New annex roof: ${ROOF_STYLES[home.roof[rt.def.id]].label} at ${rt.def.name}. (−${exp.price} SOL)`, 4600);
      } else if (exp.days > 0) {
        const readyDayKey = keyOfDayNum(todayNum() + exp.days);
        home.pending.push({ houseId: rt.def.id, id: exp.id, readyDayKey });
        say(`Construction started: ${exp.label} at ${rt.def.name}. Scaffolding is up — ` +
          `ready on ${readyDayKey} (${exp.days} in-game days). (−${exp.price} SOL` +
          `${exp.crop ? `, −${exp.crop} crop` : ''})`, 5600);
      } else {
        built.push(exp.id);
        if (exp.id === 'garden') home.garden[rt.def.id] = todayKey();
        say(`Built ${exp.label} at ${rt.def.name}. (−${exp.price} SOL` +
          `${exp.crop ? `, −${exp.crop} crop` : ''})`, 4600);
      }
      afterChange(rt);
    }
  }

  // ------------------------------------------------- interact / key --
  function interact() {
    const p = playerPos();
    let best = null;
    for (const rt of houses) {
      const dist = Math.hypot(p.x - rt.doorWorld.x, p.z - rt.doorWorld.z);
      if (dist <= 6 && (!best || dist < best.dist)) {
        const owned = isOwned(rt.def.id);
        best = {
          label: owned
            ? `E — Furnish & build — ${rt.def.name}`
            : `E — Furnish & build — ${rt.def.name} (buy the house first)`,
          action: () => openPanel(rt.def.id),
          dist,
        };
      }
    }
    return best;
  }
  function key(code) {
    if (code !== 'KeyY') return false;
    if (ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) { ctx.ui.close(); return true; }
    const p = playerPos();
    let nearest = null;
    for (const rt of houses) {
      if (!isOwned(rt.def.id)) continue;
      const dist = Math.hypot(p.x - rt.def.x, p.z - rt.def.z);
      if (!nearest || dist < nearest.dist) nearest = { rt, dist };
    }
    if (!nearest) {
      say('You do not own a house yet — buy one at a safe house sign, then press Y to furnish it.', 5200);
      return true;
    }
    openPanel(nearest.rt.def.id);
    return true;
  }

  // ------------------------------------------------------------- step --
  let throttle = 0;
  let lightBase = 0;
  let lastSignature = '';
  function updateVisibilityAndLight() {
    const p = playerPos();
    let nearestOwned = null;
    for (const rt of houses) {
      const dist = Math.hypot(p.x - rt.def.x, p.z - rt.def.z);
      rt.root.visible = dist < 160 || stagedHouseId === rt.def.id;
      if (isOwned(rt.def.id) || stagedHouseId === rt.def.id) {
        const annexDist = Math.hypot(p.x - rt.annexX, p.z - rt.annexZ);
        if (!nearestOwned || annexDist < nearestOwned.dist)
          nearestOwned = { rt, dist: annexDist };
      }
    }
    if (nearestOwned && (nearestOwned.dist < 45 || stagedHouseId === nearestOwned.rt.def.id)) {
      annexLight.position.set(nearestOwned.rt.annexX,
        nearestOwned.rt.annexY + 2.5, nearestOwned.rt.annexZ);
      lightBase = 26;
    } else lightBase = 0;
    annexLight.intensity = lightBase;
  }
  function checkConstruction() {
    if (!home.pending.length) return;
    const today = todayNum();
    const finished = [];
    home.pending = home.pending.filter((p) => {
      const ready = dayNumOfKey(p.readyDayKey);
      if (ready !== null && ready <= today) { finished.push(p); return false; }
      return true;
    });
    for (const p of finished) {
      const rt = houseById.get(p.houseId);
      const exp = EXPANSION_BY_ID.get(p.id);
      if (!rt || !exp) continue;
      if (!home.expansions[p.houseId].includes(p.id))
        home.expansions[p.houseId].push(p.id);
      say(`Construction finished: ${exp.label} at ${rt.def.name}. ` +
        'Come and see it — press Y at home to keep building.', 6000);
      objective(`Home — ${exp.label} finished at ${rt.def.name}`, 9000);
      refreshAll(rt);
    }
    if (finished.length) { persist(); rerender(); }
  }
  function step(dt, elapsed) {
    if (lightBase > 0)
      annexLight.intensity = lightBase + Math.sin((elapsed || 0) * 11) * 1.4 +
        Math.sin((elapsed || 0) * 23.7) * 0.8;
    throttle += Math.max(0, dt || 0);
    if (throttle < 0.25) return;
    throttle = 0;
    updateVisibilityAndLight();
    checkConstruction();
    // Ownership or legend trophies may change under us (other modules).
    const trophies = store.legends && Array.isArray(store.legends.trophies)
      ? store.legends.trophies.length : 0;
    const signature = houses.map((rt) => (isOwned(rt.def.id) ? '1' : '0')).join('') +
      `|${trophies}`;
    if (signature !== lastSignature) {
      const first = lastSignature === '';
      lastSignature = signature;
      computeBonuses();
      if (!first) {
        for (const rt of houses)
          if ((home.expansions[rt.def.id] || []).includes('trophy-hall'))
            rebuildExpansions(rt);
        rerender();
      }
    }
  }
  updateVisibilityAndLight();

  // ------------------------------------------------------------ stage --
  function makeShowcase() {
    // Premium Meridian pieces, hand-slotted (floor slots: back row 0-4,
    // next row 5-9, front row 10-14, centre row 15-19, wall 20-28).
    // Rug shares the table's slot so it sits underneath it.
    const piece = (cat, slot, rot = 0) =>
      ({ itemId: `${cat}:meridian:premium`, slot, rot });
    return [
      piece('fireplace', 0), piece('wardrobe', 3), piece('trophy-display', 4),
      piece('bed', 6), piece('map-desk', 7), piece('lamp', 9),
      piece('rug', 15), piece('table', 15), piece('chair', 16, 1),
      piece('painting', 22), piece('curtain', 21),
      piece('partner-bed', 11), piece('perch', 12), piece('plant', 14),
    ];
  }
  function clearShowcase() {
    if (!showcase) return;
    const rt = houseById.get(showcase.houseId);
    showcase = null;
    if (stagedHouseId === (rt && rt.def.id)) stagedHouseId = null;
    if (rt) rebuildFurniture(rt);
    updateVisibilityAndLight();
  }
  function stage(name) {
    if (name !== 'home') return null;
    const rt = houseById.get('meridian') || houses[0];
    showcase = { houseId: rt.def.id, placed: makeShowcase() };
    stagedHouseId = rt.def.id;
    rt.root.visible = true;
    rebuildFurniture(rt);
    annexLight.position.set(rt.annexX, rt.annexY + 2.5, rt.annexZ);
    lightBase = 30;
    annexLight.intensity = lightBase;
    // Player inside the annex near the open front, facing the room
    // (toward the back wall and the lodge beyond it).
    const yawA = Math.atan2(rt.annexDir[0], rt.annexDir[1]);
    const localX = [Math.cos(yawA), -Math.sin(yawA)];
    const lx = 0.9, lz = rt.D / 2 - 1.15;
    const px = rt.annexX + localX[0] * lx + rt.annexDir[0] * lz;
    const pz = rt.annexZ + localX[1] * lx + rt.annexDir[1] * lz;
    const heading = Math.atan2(-rt.annexDir[0], -rt.annexDir[1]);
    objective('Home — furnish, build, and make it yours', 60000);
    try { ctx.setPhase && ctx.setPhase(2); } catch (e) { /* phase optional */ }
    return {
      pos: [px, pz], heading, mode: 'walk', pose: 'stand', expression: 'warm',
      camYaw: yawA - 0.22, camPitch: 0.2,
      camDist: 9, camLook: 1.15, camHeight: 1.5, camSide: 0.4, fov: 52,
      phase: 2, objective: 'Home — furnish, build, and make it yours',
    };
  }

  const debug = {
    catalogCount: FURNITURE_CATALOG.length,
    categories: FURNITURE_CATEGORIES.map((c) => c.id),
    styles: FURNITURE_STYLES.map((s) => s.id),
    tiers: FURNITURE_TIERS.map((t) => t.id),
    expansions: EXPANSION_DEFS.map((e) => e.id),
    placedCount: () => houses.reduce(
      (n, rt) => n + (home.placed[rt.def.id] || []).length, 0),
    bonuses: () => home.bonuses,
    capacity: (houseId) => capacityOf(houseId),
    houses: () => houses.map((rt) => ({
      id: rt.def.id, name: rt.def.name, owned: isOwned(rt.def.id),
      capacity: capacityOf(rt.def.id), slots: rt.slots.length,
      placed: (home.placed[rt.def.id] || []).length,
      annex: [Math.round(rt.annexX), Math.round(rt.annexZ)],
    })),
    grantShowcase() {
      const rt = houseById.get('meridian') || houses[0];
      showcase = { houseId: rt.def.id, placed: makeShowcase() };
      stagedHouseId = rt.def.id;
      rt.root.visible = true;
      rebuildFurniture(rt);
      updateVisibilityAndLight();
      say('Showcase staged in the Meridian annex (display only, not saved). ' +
        'Clear it from Placed & Storage to decorate for real.', 5600);
      return showcase.placed.length;
    },
    clearShowcase,
    openPanel,
  };

  return {
    group, step, interact, key,
    moveOverride: () => false,
    stage, debug,
  };
}
