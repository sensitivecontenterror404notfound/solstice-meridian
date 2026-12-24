// SOLSTICE MERIDIAN — backpack & tent camp: a visible pack worn on the
// walk rig (tier colours, bulge grows with load), a capacity model over
// store.goods that publishes state.overloaded / packLoad / packCapacity,
// Key K pack panel with sequential pack upgrades, and a pitchable tent
// camp (A-frame tent, campfire, tripod pot, log seats, lantern) that
// acts as a temporary safe house: save, sleep to 06:00, cook, feed
// partners, pack up. While pitched, state.campfire = {x, z} at the fire
// so wolves keep their distance (partnersWildlife reads it). Original
// code. English UI. Local build only; nothing here talks to a server.
//
// Contract: createBackpackTent(ctx) ->
//   {group, step, interact, key, moveOverride, stage, debug}
// The pack is attached to the walk rig's chest only; glide/rover rigs
// stow it (their humanoids keep the built-in outfit). Character forward
// is +z local (buckle/chest plate at +z, quiver at -z in
// characterAnatomy), so the pack sits behind the torso at -z and is
// sized to cover the walk rig's small built-in surveyor pack.
// Persistence: store.backpack = {tier, tent:{x,z,heading}|null} rides
// the normal save. Staged camps (stage('camp') / ctx.shot) never write
// the persisted tent record.
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './worldHeightfield.js';

// [key, label, weight per unit] — treats are weightless pocket snacks.
const GOODS = [
  ['meat', 'Meat', 2], ['hides', 'Hides', 2], ['antlers', 'Antlers', 3],
  ['wool', 'Wool', 1], ['horn', 'Horn', 2], ['fish', 'Fish', 1],
  ['crop', 'Crops', 1], ['treats', 'Treats', 0],
];
// Tier 0 is the starting pack; upgrades are bought strictly in order.
const TIERS = [
  { name: 'Canvas Day Pack', cap: 24, price: 0,
    body: 0xc7a873, flap: 0xa9854f, accent: 0x7a5a34, bedroll: 0x8a9a5b, strap: 0x6e4f2c },
  { name: 'Trail Pack', cap: 40, price: 120,
    body: 0x8a5a34, flap: 0x6e4525, accent: 0xd8b078, bedroll: 0xa63a2e, strap: 0x4e3220 },
  { name: 'Ranger Pack', cap: 64, price: 350,
    body: 0x1f6f6b, flap: 0x17524f, accent: 0xf4c44e, bedroll: 0xd9a441, strap: 0x3a2c1c },
  { name: 'Expedition Pack', cap: 96, price: 900,
    body: 0xa61e32, flap: 0x7c1424, accent: 0xffd24e, bedroll: 0x2c4a7c, strap: 0x2c1c10 },
];
const PARTNER_KINDS = [['horse', 'Horse'], ['dog', 'Dog'], ['eagle', 'Eagle']];
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const OVERLOAD_TEXT =
  'Pack overloaded — sprint slowed, giant leap blocked. Store goods at a safe house.';

const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clampInt = (v, max = 99999) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
};
const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const finiteOr = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

export function createBackpackTent(ctx) {
  const store = ctx.store || (ctx.store = {});
  const state = ctx.state || {};
  const calendar = ctx.calendar || {};
  const say = typeof ctx.say === 'function' ? ctx.say : () => {};

  // ---- sanitise persisted backpack state ----
  if (!isPlainObject(store.goods)) store.goods = {};
  for (const [key] of GOODS) store.goods[key] = clampInt(store.goods[key]);
  const raw = isPlainObject(store.backpack) ? store.backpack : {};
  let tier = Math.max(0, Math.min(TIERS.length - 1, Math.round(finiteOr(raw.tier, 0))));
  let savedTent = null;
  if (isPlainObject(raw.tent) &&
      Number.isFinite(Number(raw.tent.x)) && Number.isFinite(Number(raw.tent.z))) {
    savedTent = {
      x: Math.max(-1140, Math.min(1140, Number(raw.tent.x))),
      z: Math.max(-1140, Math.min(1140, Number(raw.tent.z))),
      heading: finiteOr(raw.tent.heading, 0),
    };
  }
  const section = { tier, tent: savedTent };
  store.backpack = section;

  function persist() {
    section.tier = tier;
    if (ctx.shot || typeof ctx.save !== 'function') return;
    try { ctx.save(); } catch (e) { /* save is best-effort */ }
  }

  // ---- shared mesh helpers ----
  const group = new THREE.Group();
  group.name = 'backpackTent';
  const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({
    color, roughness: opts.rough ?? 0.88, metalness: opts.metal ?? 0,
    flatShading: Boolean(opts.flat),
    side: opts.double ? THREE.DoubleSide : THREE.FrontSide,
    emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.glow ?? 0,
    transparent: Boolean(opts.transparent), opacity: opts.opacity ?? 1,
  });
  function add(parent, geometry, material, x, y, z, o = {}) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    if (o.r) m.rotation.set(o.r[0] || 0, o.r[1] || 0, o.r[2] || 0);
    if (o.s) m.scale.set(o.s[0], o.s[1], o.s[2]);
    m.castShadow = Boolean(o.shadow);
    m.receiveShadow = Boolean(o.receive);
    parent.add(m);
    return m;
  }
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const sphereGeo = new THREE.SphereGeometry(1, 18, 12);
  const box = (p, material, x, y, z, w, h, d, o = {}) =>
    add(p, boxGeo, material, x, y, z, { ...o, s: [w, h, d] });
  const ball = (p, material, x, y, z, sx, sy, sz, o = {}) =>
    add(p, sphereGeo, material, x, y, z, { ...o, s: [sx, sy, sz] });
  const cyl = (p, material, x, y, z, rt, rb, h, o = {}) =>
    add(p, new THREE.CylinderGeometry(rt, rb, h, o.seg || 16), material, x, y, z, o);
  // Cylinder stretched between two local points (poles, ropes, tripod).
  const UP = new THREE.Vector3(0, 1, 0);
  function tube(parent, material, a, b, r, o = {}) {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const dir = vb.clone().sub(va);
    const len = dir.length() || 0.001;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 10), material);
    m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, dir.normalize());
    m.scale.set(1, len, 1);
    m.castShadow = Boolean(o.shadow);
    parent.add(m);
    return m;
  }
  // Flat polygon (tent gables) from [x, y] points at a fixed z.
  function gable(parent, material, points, z) {
    const shape = new THREE.Shape();
    points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
    shape.closePath();
    return add(parent, new THREE.ShapeGeometry(shape), material, 0, 0, z);
  }

  // ---- visible backpack on the walk rig's chest ----
  const packMats = {
    body: mat(TIERS[tier].body), flap: mat(TIERS[tier].flap),
    accent: mat(TIERS[tier].accent), bedroll: mat(TIERS[tier].bedroll),
    strap: mat(TIERS[tier].strap, { rough: 0.75 }),
    metal: mat(0xd8d8e0, { metal: 0.85, rough: 0.3 }),
    lanternGlass: mat(0xffc46b, { emissive: 0xff9a2e, glow: 1.8, rough: 0.4 }),
  };
  const packRoot = new THREE.Group();
  packRoot.name = 'backpack';
  // Behind the torso (-z is the back). Sized to swallow the walk rig's
  // built-in surveyor pack (0.30 x 0.42 x 0.17 at z -0.19) whole.
  packRoot.position.set(0, 0.03, -0.27);
  packRoot.rotation.x = 0.05;
  const packBulge = new THREE.Group(); // scales with load fraction
  packRoot.add(packBulge);

  ball(packBulge, packMats.body, 0, 0, 0, 0.195, 0.265, 0.125, { shadow: true }); // rounded body
  ball(packBulge, packMats.strap, 0, -0.235, -0.01, 0.175, 0.075, 0.115); // reinforced base
  ball(packBulge, packMats.flap, 0, -0.10, -0.105, 0.135, 0.15, 0.055, { shadow: true }); // back pocket
  box(packBulge, packMats.strap, 0, 0.015, -0.138, 0.15, 0.018, 0.014); // pocket zipper
  box(packBulge, packMats.metal, 0.06, 0.015, -0.146, 0.028, 0.045, 0.012); // zipper pull
  for (const sy of [-0.06, -0.16]) // pocket stitch rows
    box(packBulge, packMats.accent, 0, sy, -0.152, 0.2, 0.012, 0.01);
  box(packBulge, packMats.accent, 0, 0.245, -0.088, 0.32, 0.018, 0.012,
    { r: [0.42, 0, 0] }); // flap stitch line
  box(packBulge, packMats.flap, 0, 0.205, -0.055, 0.37, 0.21, 0.045,
    { r: [0.42, 0, 0], shadow: true }); // top flap folding over the back
  for (const s of [-1, 1]) {
    box(packBulge, packMats.strap, s * 0.095, -0.02, -0.128, 0.045, 0.44, 0.016); // flap straps
    box(packBulge, packMats.metal, s * 0.095, 0.055, -0.14, 0.055, 0.045, 0.018); // buckles
    ball(packBulge, packMats.flap, s * 0.215, -0.09, -0.01, 0.07, 0.115, 0.095,
      { shadow: true }); // side pouches
    box(packBulge, packMats.accent, s * 0.245, 0.005, -0.01, 0.045, 0.035, 0.13); // pouch lids
    box(packBulge, packMats.strap, s * 0.262, -0.1, -0.01, 0.025, 0.2, 0.045); // pouch strap
    box(packBulge, packMats.metal, s * 0.272, -0.03, -0.01, 0.03, 0.05, 0.06); // pouch buckle
    ball(packBulge, packMats.strap, s * 0.2, -0.245, 0.1, 0.095, 0.05, 0.1,
      { r: [0, s * 0.5, 0] }); // hip-belt wing wrapping toward the torso
  }
  // Bedroll on top, strapped down; spare roll slung underneath.
  cyl(packBulge, packMats.bedroll, 0, 0.325, -0.02, 0.088, 0.088, 0.46,
    { r: [0, 0, Math.PI / 2], shadow: true });
  for (const s of [-1, 1]) {
    add(packBulge, new THREE.TorusGeometry(0.09, 0.013, 7, 18), packMats.strap,
      s * 0.14, 0.325, -0.02, { r: [0, Math.PI / 2, 0] });
    ball(packBulge, packMats.accent, s * 0.235, 0.325, -0.02, 0.018, 0.07, 0.07); // roll ends
    add(packBulge, new THREE.TorusGeometry(0.045, 0.011, 6, 14), packMats.strap,
      s * 0.242, 0.325, -0.02, { r: [0, Math.PI / 2, 0] }); // rolled spiral ring
  }
  cyl(packBulge, packMats.accent, 0, -0.285, -0.02, 0.06, 0.06, 0.38,
    { r: [0, 0, Math.PI / 2] });
  // Reinforced cross-straps (Ranger+) and gold trim (Expedition).
  const reinforced = new THREE.Group();
  for (const s of [-1, 1]) {
    box(reinforced, packMats.strap, 0, -0.02, -0.135, 0.04, 0.5, 0.014, { r: [0, 0, s * 0.62] });
  }
  packBulge.add(reinforced);
  const goldTrim = new THREE.Group();
  box(goldTrim, packMats.accent, 0, 0.13, -0.145, 0.3, 0.03, 0.016);
  ball(goldTrim, packMats.accent, 0, -0.10, -0.165, 0.045, 0.045, 0.02); // sun badge
  packBulge.add(goldTrim);

  // Shoulder straps: full loops in the yz plane at x ±0.14 — front and
  // back runs show, the top/bottom runs hide inside the torso/shoulders.
  for (const s of [-1, 1]) {
    add(packRoot, new THREE.TorusGeometry(0.19, 0.026, 8, 24), packMats.strap,
      s * 0.14, 0.03, 0.245, { r: [0, Math.PI / 2, 0], s: [1, 1.05, 1], shadow: true });
  }
  // Chest strap across the front (z +0.16 in chest space = packRoot z
  // +0.43, since packRoot sits at chest z -0.27).
  box(packRoot, packMats.strap, 0, 0.05, 0.43, 0.27, 0.035, 0.016);
  box(packRoot, packMats.metal, 0, 0.05, 0.445, 0.05, 0.045, 0.018);
  for (const s of [-1, 1]) // chest-strap adjusters
    box(packRoot, packMats.metal, s * 0.095, 0.05, 0.442, 0.035, 0.05, 0.016);

  // Lantern swinging from a hook on the right side of the pack.
  const lanternPivot = new THREE.Group();
  lanternPivot.position.set(0.29, 0.16, -0.06);
  packRoot.add(lanternPivot);
  add(lanternPivot, new THREE.TorusGeometry(0.035, 0.009, 6, 14), packMats.metal,
    0, 0, 0, { r: [0, Math.PI / 2, 0] });
  box(lanternPivot, packMats.metal, 0, -0.055, 0, 0.082, 0.025, 0.082);
  box(lanternPivot, packMats.lanternGlass, 0, -0.115, 0, 0.056, 0.095, 0.056);
  for (const cx of [-1, 1]) for (const cz of [-1, 1]) {
    box(lanternPivot, packMats.metal, cx * 0.034, -0.115, cz * 0.034, 0.011, 0.105, 0.011);
  }
  box(lanternPivot, packMats.metal, 0, -0.175, 0, 0.082, 0.025, 0.082);

  function applyTierLook() {
    const t = TIERS[tier];
    packMats.body.color.setHex(t.body);
    packMats.flap.color.setHex(t.flap);
    packMats.accent.color.setHex(t.accent);
    packMats.bedroll.color.setHex(t.bedroll);
    packMats.strap.color.setHex(t.strap);
    reinforced.visible = tier >= 2;
    goldTrim.visible = tier >= 3;
  }
  applyTierLook();

  function attachPack() {
    const humanoid = ctx.player && ctx.player.rigs && ctx.player.rigs.walk &&
      ctx.player.rigs.walk.userData && ctx.player.rigs.walk.userData.humanoid;
    const chest = humanoid && humanoid.chest;
    if (!chest) return false;
    if (packRoot.parent !== chest) chest.add(packRoot);
    return true;
  }
  attachPack();

  // ---- capacity model ----
  const capacity = () => TIERS[tier].cap;
  function loadUnits() {
    let total = 0;
    for (const [key, , weight] of GOODS) total += clampInt(store.goods[key]) * weight;
    return total;
  }
  let wasOverloaded = false;
  let shownLoad = -1;
  function publishLoad() {
    const load = loadUnits();
    const cap = capacity();
    state.packLoad = load;
    state.packCapacity = cap;
    state.overloaded = load > cap;
    if (load !== shownLoad) {
      shownLoad = load;
      const frac = Math.min(load / cap, 1.3);
      packBulge.scale.set(1 + 0.10 * frac, 1 + 0.05 * frac, 1 + 0.24 * frac);
    }
    return state.overloaded;
  }
  function refreshLoad(announce) {
    const overloaded = publishLoad();
    if (announce && overloaded && !wasOverloaded && !ctx.shot) {
      if (typeof ctx.setObjective === 'function') ctx.setObjective(OVERLOAD_TEXT, 9000);
      else say(OVERLOAD_TEXT, 5200);
    }
    wasOverloaded = overloaded;
    return overloaded;
  }
  publishLoad(); // state fields live from boot; first step announces if overloaded

  // ---- partners (read-only records; partnersWildlife owns them) ----
  function tamedPartners() {
    const partners = isPlainObject(store.partners) ? store.partners : {};
    return PARTNER_KINDS
      .map(([key, label]) => ({ key, label, rec: partners[key] }))
      .filter((p) => isPlainObject(p.rec) && p.rec.tamed === true)
      .map((p) => ({
        ...p,
        name: typeof p.rec.name === 'string' && p.rec.name.trim()
          ? p.rec.name.trim().slice(0, 40) : p.label,
        bond: clampInt(p.rec.bond, 100),
      }));
  }
  function addBond(partners, amount) {
    for (const p of partners) {
      p.rec.bond = Math.min(100, clampInt(p.rec.bond, 100) + amount);
    }
  }

  // ---- tent camp meshes ----
  // Local layout: tent at z -2.2 (door facing +z), campfire z +0.6,
  // seat logs around the fire, lantern post by the door. Local +z is
  // the open front of the camp.
  const camp = new THREE.Group();
  camp.name = 'tentCamp';
  camp.visible = false;
  group.add(camp);

  const canvasMat = mat(0xe0bd8a, { double: true });
  const canvasDarkMat = mat(0xb98d55, { double: true });
  const tentAccentMat = mat(0xb4562e, { double: true });
  const woodMat = mat(0x7a5230);
  const darkWoodMat = mat(0x54371e);
  const stoneMat = mat(0x8d929c);
  const ironMat = mat(0x33363e, { metal: 0.55, rough: 0.5 });

  // Ground cloth so the camp reads as one place on the meadow.
  add(camp, new THREE.CircleGeometry(2.7, 36),
    mat(0xcbb27f, { transparent: true, opacity: 0.30 }),
    0, 0.035, -0.4, { r: [-Math.PI / 2, 0, 0], receive: true }).renderOrder = 1;
  add(camp, new THREE.RingGeometry(2.52, 2.7, 36),
    mat(0xb4562e, { transparent: true, opacity: 0.4, double: true }),
    0, 0.048, -0.4, { r: [-Math.PI / 2, 0, 0] }).renderOrder = 2;

  // A-frame tent: two sloped panels, ridge pole, gables, open door flap.
  const slope = Math.atan2(1.9, 1.3); // ridge 1.9 high, half-width 1.3
  for (const s of [-1, 1]) {
    box(camp, canvasMat, s * 0.65, 0.95, -2.2, 2.32, 0.06, 3.0,
      { r: [0, 0, -s * slope], shadow: true, receive: true });
    for (const seamZ of [-3.15, -2.2, -1.25]) { // stitched canvas seams down the slope
      box(camp, canvasDarkMat, s * 0.683, 0.973, seamZ, 2.3, 0.025, 0.07,
        { r: [0, 0, -s * slope] });
    }
    box(camp, tentAccentMat, s * 0.21, 1.68, -2.2, 0.62, 0.05, 3.04,
      { r: [0, 0, -s * slope] }); // rust ridge cap strip
    box(camp, tentAccentMat, s * 1.31, 0.06, -2.2, 0.09, 0.12, 3.02); // eave trim
    tube(camp, woodMat, [s * 1.28, 0, -0.72], [0, 1.94, -0.72], 0.04, { shadow: true });
    tube(camp, woodMat, [s * 1.28, 0, -3.68], [0, 1.94, -3.68], 0.04);
    // Guy ropes to ground stakes.
    for (const z of [-0.85, -3.55]) {
      tube(camp, darkWoodMat, [s * 1.24, 0.32, z], [s * 1.95, 0.02, z + (z < -2 ? -0.35 : 0.35)], 0.012);
      add(camp, new THREE.ConeGeometry(0.05, 0.24, 10), darkWoodMat,
        s * 1.95, 0.08, z + (z < -2 ? -0.35 : 0.35), { r: [Math.PI, 0, s * 0.3] });
    }
  }
  cyl(camp, woodMat, 0, 1.94, -2.2, 0.045, 0.045, 3.35, { r: [Math.PI / 2, 0, 0], shadow: true });
  ball(camp, tentAccentMat, 0, 2.02, -0.55, 0.07, 0.07, 0.07); // ridge finial
  gable(camp, canvasDarkMat, [[-1.3, 0], [1.3, 0], [0, 1.9]], -3.68); // back wall
  // Front gable in two halves, leaving a 0.9 m door gap.
  gable(camp, canvasMat, [[-1.3, 0], [-0.45, 0], [-0.45, 1.24], [0, 1.9]], -0.72);
  gable(camp, canvasMat, [[1.3, 0], [0.45, 0], [0.45, 1.24], [0, 1.9]], -0.72);
  gable(camp, canvasDarkMat, [[-0.92, 0], [0.92, 0], [0, 1.35]], -1.55); // dark interior
  box(camp, tentAccentMat, 0.55, 0.62, -0.55, 0.82, 1.26, 0.04,
    { r: [0, -0.85, 0], shadow: true }); // door flap swung open
  tube(camp, darkWoodMat, [0.92, 0.85, -0.38], [1.28, 0.55, -0.72], 0.016); // flap tie-back cord
  ball(camp, tentAccentMat, 1.28, 0.55, -0.72, 0.045, 0.045, 0.045); // tie toggle
  box(camp, mat(0x8c3a4a), 0, 0.035, -2.2, 2.1, 0.05, 2.7, { receive: true }); // floor rug
  for (const rz of [-3.42, -0.98]) box(camp, mat(0xd9a83c), 0, 0.065, rz, 2.1, 0.02, 0.14); // rug border
  box(camp, mat(0x6e2c3a), 0, 0.065, -2.2, 1.5, 0.02, 0.5); // rug centre band
  box(camp, tentAccentMat, 0, 0.045, -0.6, 1.05, 0.05, 0.3); // door threshold
  box(camp, canvasDarkMat, 0, 0.03, -0.42, 1.3, 0.035, 0.22); // groundsheet lip
  cyl(camp, mat(0x2e7a7a), -0.45, 0.16, -2.35, 0.14, 0.14, 1.9,
    { r: [Math.PI / 2, 0, 0] }); // bedroll inside
  for (const bz of [-2.95, -1.85]) // bedroll straps
    add(camp, new THREE.TorusGeometry(0.145, 0.02, 8, 22), darkWoodMat, -0.45, 0.16, bz);
  box(camp, mat(0xf0e6cc), -0.45, 0.16, -1.32, 0.42, 0.14, 0.3); // pillow
  box(camp, mat(0xd9c9a3), -0.45, 0.16, -1.32, 0.44, 0.05, 0.32); // pillow seam band
  tube(camp, darkWoodMat, [0.05, 1.88, -0.82], [0.34, 1.42, -0.88], 0.012); // pouch cord
  ball(camp, tentAccentMat, 0.36, 1.3, -0.9, 0.11, 0.13, 0.09, { shadow: true }); // hanging pouch
  add(camp, new THREE.TorusGeometry(0.055, 0.016, 8, 18), darkWoodMat,
    0.36, 1.43, -0.9, { r: [Math.PI / 2, 0, 0] });

  // Campfire: stone ring, crossed logs, embers, animated flame cones.
  const FIRE = { x: 0, z: 0.6 };
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + (i % 3) * 0.07;
    const sr = 0.55 + (i % 4) * 0.02, ss = 0.11 + (i % 3) * 0.035;
    ball(camp, i % 4 === 0 ? mat(0x767c88) : stoneMat,
      FIRE.x + Math.sin(a) * sr, 0.07 + (i % 2) * 0.03, FIRE.z + Math.cos(a) * sr,
      ss * 1.25, ss * 0.8, ss, { r: [(i % 3) * 0.2, a, (i % 2) * 0.25], shadow: true });
  }
  for (let i = 0; i < 7; i++) { // glowing ember coals between the logs
    const a = i * 2.4;
    ball(camp, mat(0xff7a26, { emissive: 0xe85a08, glow: 1.9 }),
      FIRE.x + Math.sin(a) * 0.2, 0.09, FIRE.z + Math.cos(a) * 0.2, 0.07, 0.05, 0.07);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    tube(camp, darkWoodMat,
      [FIRE.x + Math.sin(a) * 0.42, 0.05, FIRE.z + Math.cos(a) * 0.42],
      [FIRE.x - Math.sin(a) * 0.10, 0.34, FIRE.z - Math.cos(a) * 0.10], 0.055, { shadow: true });
  }
  add(camp, new THREE.CircleGeometry(0.52, 24),
    mat(0x9a938a, { rough: 1 }),
    FIRE.x, 0.032, FIRE.z, { r: [-Math.PI / 2, 0, 0], receive: true }).renderOrder = 1;
  add(camp, new THREE.CircleGeometry(0.42, 24),
    mat(0xff6a1e, { emissive: 0xd94e08, glow: 1.6 }),
    FIRE.x, 0.045, FIRE.z, { r: [-Math.PI / 2, 0, 0] }); // ember bed
  const flames = [];
  const flameDefs = [
    [0.34, 0.85, 0xff7a26, 0.82, 0, 0],
    [0.24, 0.66, 0xffb03a, 0.9, 0.09, 0.05],
    [0.15, 0.48, 0xffe08a, 0.95, -0.06, -0.04],
  ];
  for (const [r, h, color, opacity, ox, oz] of flameDefs) {
    const geo = new THREE.ConeGeometry(r, h, 12);
    geo.translate(0, h / 2, 0); // scale flicker grows from the base
    const flame = add(camp, geo, new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, depthWrite: false,
    }), FIRE.x + ox, 0.10, FIRE.z + oz);
    flame.userData.baseH = h;
    flames.push(flame);
  }
  const fireLight = new THREE.PointLight(0xff9a3c, 13, 19, 1.7);
  fireLight.position.set(FIRE.x, 0.95, FIRE.z);
  camp.add(fireLight);
  // Drifting smoke puffs (scale/height loop in step).
  const smoke = [];
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0xd8dce8, transparent: true, opacity: 0.16, depthWrite: false,
  });
  for (let i = 0; i < 5; i++) {
    const puff = add(camp, sphereGeo, smokeMat, FIRE.x, 1.2, FIRE.z, { s: [0.2, 0.16, 0.2] });
    puff.userData.phase = i / 5;
    smoke.push(puff);
  }

  // Tripod + hanging cooking pot over the fire.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    tube(camp, woodMat,
      [FIRE.x + Math.sin(a) * 0.78, 0, FIRE.z + Math.cos(a) * 0.78],
      [FIRE.x, 1.42, FIRE.z], 0.035, { shadow: true });
  }
  for (const [ly, lr] of [[1.4, 0.09], [1.32, 0.115]]) // lashing where poles meet
    add(camp, new THREE.TorusGeometry(lr, 0.028, 8, 20), darkWoodMat,
      FIRE.x, ly, FIRE.z, { r: [Math.PI / 2, 0, 0] });
  cyl(camp, ironMat, FIRE.x, 1.16, FIRE.z, 0.014, 0.014, 0.5); // chain
  add(camp, new THREE.TorusGeometry(0.045, 0.013, 8, 18), ironMat,
    FIRE.x, 0.94, FIRE.z, { r: [0, 0.5, 0] }); // chain hook at the bail
  cyl(camp, ironMat, FIRE.x, 0.78, FIRE.z, 0.23, 0.17, 0.27, { shadow: true }); // pot
  add(camp, new THREE.TorusGeometry(0.225, 0.022, 6, 20), ironMat,
    FIRE.x, 0.915, FIRE.z, { r: [Math.PI / 2, 0, 0] }); // rolled rim
  add(camp, new THREE.TorusGeometry(0.21, 0.016, 6, 18, Math.PI), ironMat,
    FIRE.x, 0.9, FIRE.z, { r: [0, 0.5, 0] }); // bail handle up to the chain
  for (const s of [-1, 1]) {
    add(camp, new THREE.TorusGeometry(0.055, 0.014, 6, 12, Math.PI), ironMat,
      FIRE.x + s * 0.24, 0.82, FIRE.z, { r: [0, Math.PI / 2, s * Math.PI / 2] }); // side grips
  }
  cyl(camp, darkWoodMat, FIRE.x, 0.945, FIRE.z, 0.215, 0.23, 0.04); // lid
  ball(camp, woodMat, FIRE.x, 1.0, FIRE.z, 0.045, 0.04, 0.045); // lid knob
  tube(camp, woodMat, [FIRE.x + 0.02, 0.98, FIRE.z], [FIRE.x + 0.42, 0.94, FIRE.z + 0.16], 0.016); // ladle handle
  ball(camp, ironMat, FIRE.x + 0.45, 0.94, FIRE.z + 0.18, 0.055, 0.03, 0.055); // ladle cup

  // Log seats: one facing the tent across the fire, one at the side.
  function logSeat(x, z, ry) {
    const seat = new THREE.Group();
    seat.position.set(x, 0, z);
    seat.rotation.y = ry;
    camp.add(seat);
    cyl(seat, woodMat, 0, 0.19, 0, 0.19, 0.19, 2.0, { r: [0, 0, Math.PI / 2], shadow: true });
    for (const bx of [-0.58, 0, 0.58]) // bark bands
      add(seat, new THREE.TorusGeometry(0.192, 0.018, 8, 24), darkWoodMat,
        bx, 0.19, 0, { r: [0, Math.PI / 2, 0] });
    for (const s of [-1, 1]) {
      cyl(seat, mat(0xd8b078), s * 1.01, 0.19, 0, 0.165, 0.165, 0.03, { r: [0, 0, Math.PI / 2] });
      add(seat, new THREE.TorusGeometry(0.105, 0.014, 8, 22), mat(0xb98d55),
        s * 1.03, 0.19, 0, { r: [0, Math.PI / 2, 0] }); // growth ring
      ball(seat, stoneMat, s * 0.78, 0.04, 0, 0.24, 0.09, 0.2); // support stone
    }
  }
  logSeat(0, 1.95, 0);
  logSeat(-1.75, 0.6, Math.PI / 2);
  { // firewood stack beside the front seat
    const stack = [[1.25, 0.1, 1.42], [1.25, 0.1, 1.62], [1.25, 0.27, 1.52]];
    for (const [lx, ly, lz] of stack) {
      cyl(camp, woodMat, lx, ly, lz, 0.095, 0.095, 0.95,
        { r: [0, 0, Math.PI / 2], shadow: true });
      for (const s of [-1, 1])
        cyl(camp, mat(0xd8b078), lx + s * 0.48, ly, lz, 0.08, 0.08, 0.025,
          { r: [0, 0, Math.PI / 2] });
    }
  }

  // Lantern post by the tent door + a supply crate.
  cyl(camp, darkWoodMat, 1.6, 0.75, -0.35, 0.045, 0.055, 1.5, { shadow: true });
  ball(camp, darkWoodMat, 1.6, 1.54, -0.35, 0.06, 0.06, 0.06); // post cap
  for (const [ox, oz] of [[-0.16, 0.1], [0.15, -0.12], [0.02, 0.2]])
    ball(camp, stoneMat, 1.6 + ox, 0.05, -0.35 + oz, 0.13, 0.07, 0.11);
  tube(camp, darkWoodMat, [1.6, 1.48, -0.35], [1.28, 1.56, -0.35], 0.03);
  tube(camp, darkWoodMat, [1.6, 1.12, -0.35], [1.34, 1.52, -0.35], 0.02); // arm brace
  add(camp, new THREE.TorusGeometry(0.04, 0.012, 8, 18), ironMat,
    1.26, 1.5, -0.35, { r: [0, Math.PI / 2, 0] }); // hanging ring
  box(camp, ironMat, 1.26, 1.42, -0.35, 0.17, 0.05, 0.17);
  box(camp, packMats.lanternGlass, 1.26, 1.28, -0.35, 0.12, 0.2, 0.12);
  for (const cx of [-1, 1]) for (const cz of [-1, 1]) {
    box(camp, ironMat, 1.26 + cx * 0.072, 1.28, -0.35 + cz * 0.072, 0.02, 0.24, 0.02);
  }
  box(camp, ironMat, 1.26, 1.15, -0.35, 0.17, 0.05, 0.17);
  const lanternLight = new THREE.PointLight(0xffc46b, 4, 8, 1.8);
  lanternLight.position.set(1.26, 1.3, -0.35);
  camp.add(lanternLight);
  box(camp, mat(0xa8763e), -1.75, 0.3, -1.15, 0.62, 0.6, 0.62, { r: [0, 0.3, 0], shadow: true });
  for (const cy of [0.12, 0.48]) { // crate battens, rotated with the crate
    box(camp, darkWoodMat, -1.75, cy, -1.15, 0.66, 0.09, 0.66, { r: [0, 0.3, 0] });
  }
  cyl(camp, packMats.bedroll, -1.75, 0.72, -1.15, 0.13, 0.13, 0.7, { r: [0, 0, Math.PI / 2] });
  for (const [cx, cz] of [[-0.31, -0.31], [0.31, -0.31], [-0.31, 0.31], [0.31, 0.31]]) {
    const ca = Math.cos(0.3), sa = Math.sin(0.3);
    box(camp, darkWoodMat, -1.75 + cx * ca + cz * sa, 0.3, -1.15 - cx * sa + cz * ca,
      0.09, 0.62, 0.09, { r: [0, 0.3, 0] }); // crate corner battens
  }
  cyl(camp, mat(0xb4562e), -1.55, 0.66, -0.92, 0.055, 0.048, 0.11); // enamel mug on the crate
  add(camp, new THREE.TorusGeometry(0.04, 0.011, 8, 18, Math.PI), ironMat,
    -1.49, 0.66, -0.92, { r: [0, 0, -Math.PI / 2] });
  cyl(camp, mat(0xe8dcc0), -2.02, 0.615, -1.38, 0.14, 0.11, 0.025); // plate
  ball(camp, canvasDarkMat, -2.42, 0.24, -0.82, 0.29, 0.26, 0.29, { shadow: true }); // supply sack
  add(camp, new THREE.TorusGeometry(0.13, 0.028, 8, 20), darkWoodMat,
    -2.42, 0.46, -0.82, { r: [Math.PI / 2, 0, 0] }); // sack tie
  ball(camp, canvasMat, -2.42, 0.52, -0.82, 0.12, 0.09, 0.12);

  // ---- pitch / pack up ----
  let tent = null; // {x, z, heading, staged, fireX, fireZ}
  let dogNoteShown = false;
  function localToWorld(lx, lz, heading, cx, cz) {
    return {
      x: cx + lx * Math.cos(heading) + lz * Math.sin(heading),
      z: cz - lx * Math.sin(heading) + lz * Math.cos(heading),
    };
  }
  function pitch(x, z, heading, opts = {}) {
    const cx = Math.max(-1140, Math.min(1140, x));
    const cz = Math.max(-1140, Math.min(1140, z));
    camp.position.set(cx, heightAt(cx, cz), cz);
    camp.rotation.y = heading;
    camp.visible = true;
    const fire = localToWorld(FIRE.x, FIRE.z, heading, cx, cz);
    tent = { x: cx, z: cz, heading, staged: Boolean(opts.staged), fireX: fire.x, fireZ: fire.z };
    state.campfire = { x: fire.x, z: fire.z };
    dogNoteShown = false;
    if (!opts.staged && !ctx.shot) {
      section.tent = { x: cx, z: cz, heading };
      if (opts.persist !== false) persist();
    }
    return tent;
  }
  function packUp() {
    if (!tent) return false;
    const wasStaged = tent.staged;
    tent = null;
    camp.visible = false;
    state.campfire = null;
    if (!wasStaged && !ctx.shot) {
      section.tent = null;
      persist();
    }
    return true;
  }
  function pitchHere() {
    if (state.mode && state.mode !== 'walk') {
      say('Pitch the tent on foot — land or park first, then open your pack (K).', 4200);
      return false;
    }
    const p = state.pos || { x: 0, z: 0 };
    const heading = finiteOr(state.heading, 0);
    const cx = p.x + Math.sin(heading) * 3.5;
    const cz = p.z + Math.cos(heading) * 3.5;
    const samples = [heightAt(cx, cz), heightAt(cx + 2.5, cz), heightAt(cx - 2.5, cz),
      heightAt(cx, cz + 2.5), heightAt(cx, cz - 2.5)];
    if (Math.max(...samples) - Math.min(...samples) > 3) {
      say('Too steep to pitch here — find flatter ground for the tent.', 4200);
      return false;
    }
    // Camp front (+z: door, fire, seats) faces back toward the player.
    pitch(cx, cz, heading + Math.PI);
    say('Tent pitched — press E at the campfire to cook, sleep and save. ' +
      'Firelight keeps wolves back.', 5600);
    return true;
  }
  // Restore a persisted camp from a previous session.
  if (section.tent) {
    pitch(section.tent.x, section.tent.z, section.tent.heading, { persist: false });
  } else if (state.campfire && !tent) {
    state.campfire = null; // no camp of ours is pitched; clear stale flag
  }

  const playerPos = () => state.pos || { x: 0, z: 0 };
  const distToFire = () => {
    if (!tent) return Infinity;
    const p = playerPos();
    return Math.hypot(p.x - tent.fireX, p.z - tent.fireZ);
  };

  // ---- camp actions ----
  const MEALS = [
    ['meat', 'trail meat skillet'], ['fish', 'fire-grilled fish'],
    ['crop', 'roasted harvest vegetables'],
  ];
  const bestMeal = () => MEALS.find(([key]) => clampInt(store.goods[key]) > 0) || null;

  function cookMeal() {
    const meal = bestMeal();
    if (!meal) return 'Nothing to cook — carry meat, fish or crops to the fire.';
    const [key, dish] = meal;
    store.goods[key] = clampInt(store.goods[key]) - 1;
    if (typeof ctx.heal === 'function') ctx.heal(35);
    else state.hp = Math.min(100, finiteOr(state.hp, 100) + 35);
    state.stamina = 100;
    const partners = tamedPartners();
    addBond(partners, 2);
    refreshLoad(true);
    persist();
    const shared = partners.length
      ? ` ${partners.map((p) => p.name).join(', ')} share${partners.length === 1 ? 's' : ''} the meal (bond +2 each).`
      : '';
    const message = `You cook a ${dish} over the campfire. +35 HP, stamina full.${shared}`;
    say(message, 5600);
    return message;
  }
  function feedPartners() {
    const partners = tamedPartners();
    if (!partners.length) return 'No partners yet — tame a horse, dog and eagle out in the valley.';
    if (clampInt(store.goods.treats) < 1) return 'No treats carried — treats are weightless, stock up in a village.';
    store.goods.treats = clampInt(store.goods.treats) - 1;
    addBond(partners, 5);
    persist();
    const message = `${partners.map((p) => p.name).join(', ')} ` +
      `enjoy${partners.length === 1 ? 's' : ''} a treat by the fire. Bond +5 each.`;
    say(message, 5200);
    return message;
  }
  function sleepToMorning() {
    // Coming 06:00: same day if before 06:00, otherwise the next day.
    calendar.year = Math.round(finiteOr(calendar.year, 2027));
    calendar.month = Math.max(1, Math.min(12, Math.round(finiteOr(calendar.month, 6))));
    calendar.day = Math.max(1, Math.min(31, Math.round(finiteOr(calendar.day, 12))));
    if (!(finiteOr(calendar.hour, 8) < 6)) {
      calendar.day += 1;
      if (calendar.day > DAYS_IN_MONTH[calendar.month - 1]) {
        calendar.day = 1;
        calendar.month += 1;
        if (calendar.month > 12) { calendar.month = 1; calendar.year += 1; }
      }
    }
    calendar.hour = 6;
    calendar.minute = 0;
    if (typeof ctx.setPhase === 'function') ctx.setPhase(0);
    state.hp = 100;
    state.stamina = 100;
    if (typeof ctx.heal === 'function') ctx.heal(100);
    persist();
    say(`You sleep in the tent and wake at dawn, fully rested. ` +
      `(${calendar.day}/${calendar.month}/${calendar.year}, 06:00)`, 6000);
    if (ctx.ui) ctx.ui.close();
  }
  function saveAtCamp() {
    if (ctx.shot) return 'Saving is disabled in screenshot mode.';
    if (typeof ctx.save !== 'function') return 'Save is unavailable right now.';
    try { ctx.save(); } catch (e) { return 'Save failed — browser storage is unavailable or full.'; }
    say('Game saved at your tent camp.', 4200);
    return 'Game saved at your tent camp — your temporary safe house holds.';
  }
  function buyUpgrade(nextTier) {
    if (nextTier !== tier + 1 || nextTier >= TIERS.length) return '';
    const target = TIERS[nextTier];
    let paid = false;
    if (typeof ctx.spendSol === 'function') {
      paid = Boolean(ctx.spendSol(target.price, target.name));
    } else if (finiteOr(state.sol, 0) >= target.price) {
      state.sol -= target.price;
      paid = true;
    }
    if (!paid) return `Not enough SOL for the ${target.name} (${target.price} SOL).`;
    tier = nextTier;
    section.tier = tier;
    applyTierLook();
    refreshLoad(true);
    persist();
    say(`New pack: ${target.name} — capacity ${target.cap} units (−${target.price} SOL).`, 5200);
    return `You shoulder the ${target.name}. Capacity ${target.cap} units; ` +
      `carrying ${state.packLoad}.`;
  }

  // ---- panels ----
  let panelBody = null;
  let panelKind = null; // 'pack' | 'camp'
  let panelMessage = '';

  function packHtml() {
    const load = loadUnits();
    const cap = capacity();
    const overloaded = load > cap;
    const pct = Math.min(100, Math.round((load / cap) * 100));
    const barColor = overloaded ? '#ff6a5e' : pct >= 80 ? '#ffb84e' : '#7ed492';
    const sol = Number.isFinite(state.sol) ? Math.floor(state.sol) : '?';
    const rows = GOODS.map(([key, label, weight]) => {
      const count = clampInt(store.goods[key]);
      const units = count * weight;
      return `<div style="display:flex;gap:8px;padding:2px 0">` +
        `<span style="flex:1">${label}</span>` +
        `<span class="muted">× ${count} · ${weight ? `${weight} unit${weight > 1 ? 's' : ''} each` : 'weightless'}</span>` +
        `<b style="min-width:64px;text-align:right">${units} units</b></div>`;
    }).join('');
    const upgrades = TIERS.slice(1).map((t, i) => {
      const idx = i + 1;
      let action;
      if (tier >= idx) action = '<span class="gold">Owned</span>';
      else if (idx === tier + 1) {
        const afford = finiteOr(state.sol, 0) >= t.price;
        action = `<button data-act="upgrade" data-id="${idx}"${afford ? '' : ' disabled'}>` +
          `Buy — ${t.price} SOL</button>` +
          (afford ? '' : ` <span class="muted">need ${t.price - Math.floor(finiteOr(state.sol, 0))} more SOL</span>`);
      } else {
        action = `<button disabled>Buy the ${TIERS[idx - 1].name} first</button>`;
      }
      return `<div class="card" style="margin:6px 0"><b>${t.name}</b> ` +
        `<span class="muted">capacity ${t.cap} units</span><div style="margin-top:4px">${action}</div></div>`;
    }).join('');
    let tentSection;
    if (tent) {
      const dist = Math.round(distToFire());
      const near = distToFire() <= 12;
      tentSection = `<p>Your tent camp is pitched at ` +
        `<b>${Math.round(tent.x)}, ${Math.round(tent.z)}</b> (${dist} m from you). ` +
        `Press E at its campfire to cook, sleep and save.</p>` +
        `<button data-act="packup"${near ? '' : ' disabled'}>Pack up tent</button>` +
        (near ? '' : '<span class="muted">Return to camp to pack it up.</span>');
    } else {
      const onFoot = !state.mode || state.mode === 'walk';
      tentSection = `<button data-act="pitch"${onFoot ? '' : ' disabled'}>Pitch tent here</button>` +
        (onFoot ? '' : '<span class="muted">Land or park first — tents pitch on foot.</span>');
    }
    return (panelMessage ? `<div class="card"><span class="gold">${esc(panelMessage)}</span></div>` : '') +
      `<p class="muted">You carry <b>${sol} SOL</b>. Your pack shows on foot; ` +
      `the glider and rover stow it.</p>` +
      `<div class="card"><b>${TIERS[tier].name}</b> <span class="muted">(tier ${tier + 1} of ${TIERS.length})</span>` +
      `<div style="height:14px;border-radius:7px;background:rgba(255,255,255,.12);margin:8px 0 4px;overflow:hidden">` +
      `<div style="height:100%;width:${pct}%;background:${barColor}"></div></div>` +
      `<div>${load} / ${cap} units ${overloaded
        ? '<span style="color:#ff6a5e;font-weight:800">— OVERLOADED: sprint slowed, giant leap blocked</span>'
        : `<span class="muted">(${cap - load} units of headroom)</span>`}</div></div>` +
      `<h3>Carried goods</h3>${rows}` +
      `<p class="muted">Deposit goods at any village safe house to lighten the pack.</p>` +
      `<h3>Pack upgrades</h3>${upgrades}` +
      `<h3>Tent camp</h3>${tentSection}` +
      `<p class="muted">A pitched tent is a temporary safe house: save, sleep to ` +
      `morning, cook a meal and feed partners at its fire. Firelight keeps ` +
      `wolves back about 20 m. Partners settle around camp when called (H).</p>`;
  }

  function campHtml() {
    const partners = tamedPartners();
    const meal = bestMeal();
    const treats = clampInt(store.goods.treats);
    const partnerList = partners.length
      ? partners.map((p) =>
          `<div>${esc(p.name)} <span class="muted">(${p.label})</span> — bond <b>${p.bond}/100</b></div>`).join('')
      : '<p class="muted">No partners yet — tame a horse, dog and eagle out in the valley.</p>';
    const dog = partners.find((p) => p.key === 'dog');
    return (panelMessage ? `<div class="card"><span class="gold">${esc(panelMessage)}</span></div>` : '') +
      `<p class="muted">${esc(calendar.label || 'Tent camp')} · ` +
      `HP ${Math.round(finiteOr(state.hp, 100))}/100 · ` +
      `Stamina ${Math.round(finiteOr(state.stamina, 100))}/100 · ` +
      `Pack ${state.packLoad ?? loadUnits()}/${capacity()} units</p>` +
      `<p>Your tent camp — a temporary safe house under the open sky. ` +
      `The firelight keeps wolves back about 20 m` +
      (dog ? `, and ${esc(dog.name)} rests by the fire with ears up for trouble` : '') +
      `.</p>` +
      `<div><button data-act="save">Save game</button>` +
      `<button data-act="sleep">Sleep to morning (06:00)</button></div>` +
      `<h3>Campfire cooking</h3>` +
      `<button data-act="cook"${meal ? '' : ' disabled'}>` +
      (meal ? `Cook meal — ${meal[1]} (uses 1 ${meal[0]})` : 'Cook meal — no meat, fish or crops carried') +
      `</button>` +
      `<p class="muted">A cooked meal restores 35 HP and full stamina` +
      (partners.length ? ', and sharing it adds +2 bond to each partner.' : '.') + `</p>` +
      `<h3>Partners at camp</h3>${partnerList}` +
      `<div style="margin-top:6px"><button data-act="feed"` +
      `${partners.length && treats > 0 ? '' : ' disabled'}>Feed partners — 1 treat (you carry ${treats})</button></div>` +
      `<p class="muted">Partners settle around the camp when called (H); ` +
      `a shared treat adds +5 bond to each.</p>` +
      `<h3>Break camp</h3>` +
      `<button data-act="packup" class="ghost">Pack up tent</button>` +
      `<button data-act="open-pack" class="ghost">Backpack (K)</button>`;
  }

  function rerender() {
    if (!panelBody || !ctx.ui || !ctx.ui.isOpen()) return;
    panelBody.innerHTML = panelKind === 'camp' ? campHtml() : packHtml();
  }
  function openPanel(kind) {
    if (!ctx.ui || typeof ctx.ui.open !== 'function') return;
    panelKind = kind;
    panelMessage = '';
    refreshLoad(false);
    const title = kind === 'camp' ? 'Tent Camp' : `Backpack — ${TIERS[tier].name}`;
    ctx.ui.open(title, kind === 'camp' ? campHtml() : packHtml(), (body, close) => {
      panelBody = body;
      body.addEventListener('click', (ev) => {
        const btn = ev.target && ev.target.closest
          ? ev.target.closest('button[data-act]') : null;
        if (!btn || btn.disabled) return;
        const act = btn.dataset.act;
        if (act === 'upgrade') panelMessage = buyUpgrade(Number(btn.dataset.id));
        else if (act === 'pitch') { if (pitchHere()) { close(); return; } panelMessage = ''; }
        else if (act === 'packup') {
          if (packUp()) say('Tent packed away. The valley is your road again.', 4200);
          close();
          return;
        } else if (act === 'save') panelMessage = saveAtCamp();
        else if (act === 'sleep') { sleepToMorning(); return; }
        else if (act === 'cook') panelMessage = cookMeal();
        else if (act === 'feed') panelMessage = feedPartners();
        else if (act === 'open-pack') { openPanel('pack'); return; }
        else return;
        rerender();
      });
    });
  }

  // ---- contract ----
  let throttle = 0;
  function step(dt, elapsed) {
    const t = finiteOr(elapsed, 0);
    // Pack lantern sway + campfire life: a handful of transforms, and
    // only while the camp is pitched. Lights cull by distance.
    lanternPivot.rotation.z = Math.sin(t * 2.2) * 0.12;
    lanternPivot.rotation.x = Math.sin(t * 1.7 + 0.6) * 0.08;
    if (camp.visible) {
      flames.forEach((flame, i) => {
        const flicker = 0.86 + Math.sin(t * 11 + i * 2.1) * 0.10 +
          Math.sin(t * 23.7 + i * 4.3) * 0.06;
        flame.scale.set(2 - flicker, flicker, 2 - flicker);
        flame.rotation.y = t * (0.7 + i * 0.35);
      });
      fireLight.intensity = 13 + Math.sin(t * 11) * 1.8 + Math.sin(t * 23.7) * 1.1;
      for (const puff of smoke) {
        const cycle = (t * 0.14 + puff.userData.phase) % 1;
        puff.position.set(FIRE.x + cycle * 0.9, 1.15 + cycle * 1.9, FIRE.z + cycle * 0.25);
        const s = 0.16 + cycle * 0.42;
        puff.scale.set(s, s * 0.78, s);
      }
    }
    throttle += Math.max(0, finiteOr(dt, 0));
    if (throttle < 0.25) return;
    throttle = 0;
    attachPack(); // re-attach if the walk rig was rebuilt
    refreshLoad(true);
    if (tent) {
      const dist = distToFire();
      fireLight.visible = dist < 60;
      lanternLight.visible = dist < 40;
      // Honest flavour only: we cannot see wolves from here, so this
      // never claims a detection — once per pitched night, if the dog
      // is tamed and you are actually at camp.
      const hour = finiteOr(calendar.hour, 12);
      const night = hour >= 20 || hour < 5;
      if (night && !dogNoteShown && dist < 25 && !ctx.shot) {
        const dog = tamedPartners().find((p) => p.key === 'dog');
        if (dog && typeof ctx.setObjective === 'function') {
          dogNoteShown = true;
          ctx.setObjective(
            `Campfire lit — wolves keep their distance, and ${dog.name} rests with ears up.`,
            7000);
        }
      }
    }
  }

  function interact() {
    if (ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) return null;
    if (!tent) return null;
    const dist = distToFire();
    if (dist > 4) return null;
    return {
      label: 'E — Tent camp · cook, sleep, save',
      dist,
      action: () => openPanel('camp'),
    };
  }

  function key(code) {
    if (code !== 'KeyK') return false;
    if (ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) ctx.ui.close();
    else openPanel('pack');
    return true;
  }

  function stage(name) {
    if (name !== 'camp') return null;
    if (ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) ctx.ui.close();
    // Meadow camp at (60, 190), tent backed toward the steppe heliostat
    // (40, -60) so it stands in the backdrop; player sits on the log
    // beside the fire, pack to camera, facing fire, tent and heliostat.
    const cx = 60;
    const cz = 190;
    const toHeliostat = Math.atan2(40 - cx, -60 - cz);
    const campHeading = toHeliostat + Math.PI; // camp front faces camera side
    pitch(cx, cz, campHeading, { staged: true }); // ephemeral: never persisted
    const seat = localToWorld(0.6, 1.95, campHeading, cx, cz);
    const objective = 'Tent camp — cook, rest, save under the stars';
    if (typeof ctx.setObjective === 'function') ctx.setObjective(objective, 60000);
    return {
      pos: [seat.x, seat.z],
      heading: toHeliostat,
      mode: 'walk',
      pose: 'sit',
      expression: 'warm',
      camYaw: toHeliostat + Math.PI + 0.38, // behind-side: pack, fire, tent, heliostat
      camPitch: 0.20,
      camDist: 13,
      camLook: 1.5,
      camHeight: 0.6,
      camSide: 0.8,
      fov: 50,
      phase: 2, // golden dusk
      objective,
    };
  }

  const debug = {
    load: () => loadUnits(),
    capacity,
    tier: () => tier,
    overloaded: () => Boolean(state.overloaded),
    tent: () => (tent ? { ...tent } : null),
    packAttached: () => Boolean(packRoot.parent),
    pitchHere,
    packUp,
    openPack: () => openPanel('pack'),
    openCamp: () => openPanel('camp'),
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
