// SOLSTICE MERIDIAN — village cats & plaza pigeons.
// Twenty ambient cats (four per village) wander fences, stalls and porches;
// feed one twice and it may be adopted free, moves to the Meridian Vale
// homestead yard, follows you near home, sleeps curled at night, wears a
// bell collar or ribbon (15 SOL), keeps mice from the stores and may raise
// kittens. Cat side quests (roof rescue 20, tree rescue 16, kitten delivery
// 25) run one at a time from any cat panel. Each village plaza holds a
// 28-bird pigeon flock (140 total, instanced, only the nearest simulated):
// they peck, perch in rows, burst into a circling flight when you gallop
// through, gather for scattered seed, and Meridian's rare all-white pigeon
// pays 40 SOL for a calm photograph once a week. A dovecote at the homestead
// (700 SOL + 4 crops) sends homing-pigeon messages to your other houses.
// Original code. English UI. Local build only; nothing talks to a server.
//
// Contract: createCatsPigeons(ctx) ->
//   {group, step, interact, key, moveOverride, stage, debug}
// No hotkey is claimed; everything runs through the E interact prompt and
// panels. stage('plaza') frames Meridian plaza at golden hour with the flock
// mid-burst and cats on the fence — no panel, nothing persisted.
// Persistence: store.cats {friendship, adopted, kittens, quest, dovecote,
// lastPhotoDay} rides the normal autosave. Sibling state is only read
// (store.partners dog/eagle, store.safehouses.owned, store.chickens flavour).
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './worldHeightfield.js';

const VILLAGES = [
  { id: 'meridian', name: 'Meridian Vale', x: 150, z: 60 },
  { id: 'amberfield', name: 'Amberfield', x: -260, z: -180 },
  { id: 'buffalo', name: 'Buffalo Bend', x: 420, z: -260 },
  { id: 'riverlight', name: 'Riverlight Dock', x: -230, z: 500 },
  { id: 'pinewatch', name: 'Pinewatch', x: 620, z: 620 },
];
const HOUSE = { x: 120, z: 62 };            // Meridian Vale homestead
const CAT_HOME = { x: 124, z: 66 };         // adopted cat's yard point
const CAT_SLEEP = { x: 122.6, z: 64.2 };    // porch curl spot
const DOVECOTE = { x: 130, z: 52 };         // homestead yard plot
const CATS_PER_VILLAGE = 4;
const PIGEONS_PER_FLOCK = 28;
const COLLAR_PRICE = 15;
const DOVECOTE_PRICE = 700;
const DOVECOTE_CROPS = 4;
const PHOTO_PRIZE = 40;
const NAME_SUGGESTIONS = ['Miso', 'Pepper', 'Willow', 'Biscuit', 'Juno', 'Clover'];
const COATS = {
  ginger: { label: 'ginger tabby', body: 0xd9822e, belly: 0xf2c184, dark: 0xa85a18, ear: 0xe8a0a0 },
  black: { label: 'black', body: 0x2b2b30, belly: 0x3a3a40, dark: 0x17171a, ear: 0x8a6a72 },
  white: { label: 'white', body: 0xf3efe4, belly: 0xffffff, dark: 0xd8d2c2, ear: 0xf0b8c0 },
  grey: { label: 'grey', body: 0x8d929c, belly: 0xc9ccd2, dark: 0x5f646e, ear: 0xd8a8b0 },
  calico: { label: 'calico', body: 0xf3ead8, belly: 0xffffff, dark: 0x33302c, ear: 0xf0b8c0 },
  siamese: { label: 'siamese', body: 0xe8dcc4, belly: 0xf6efdd, dark: 0x4a3524, ear: 0x6a4a34 },
};
const COAT_ORDER = ['ginger', 'calico', 'black', 'siamese', 'grey', 'white'];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist2d = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);
const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const clampInt = (v, max = 99999) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
};
const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cleanName = (v, fallback) => {
  const s = String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, 18);
  return s || fallback;
};
function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * clamp(t, 0, 1);
}
// Deterministic placement rng so villages look the same on every load.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createCatsPigeons(ctx = {}) {
  const state = ctx.state || (ctx.player && ctx.player.state) ||
    { pos: new THREE.Vector3(150, 18, 72), vel: new THREE.Vector3(), heading: 0, sol: 0 };
  const store = isPlainObject(ctx.store) ? ctx.store : (ctx.store = {});
  const calendar = isPlainObject(ctx.calendar) ? ctx.calendar
    : { year: 2027, month: 6, day: 12, hour: 10, minute: 0 };
  const say = (t, ms) => { try { ctx.say && ctx.say(t, ms); } catch (e) { /* HUD optional */ } };
  const objective = (t, ms) => { try { ctx.setObjective && ctx.setObjective(t, ms); } catch (e) { /* optional */ } };
  const save = () => { try { ctx.save && ctx.save(); } catch (e) { /* optional */ } };
  const gainXp = (n) => { try { ctx.gainXp && ctx.gainXp(n); } catch (e) { /* optional */ } };
  const addSol = (n) => {
    if (typeof ctx.addSol === 'function') ctx.addSol(n);
    else state.sol = Math.max(0, (state.sol || 0) + Math.round(n));
  };
  const spendSol = (n, label) => {
    if (typeof ctx.spendSol === 'function') return Boolean(ctx.spendSol(n, label));
    if ((state.sol || 0) < n) { say(`Not enough SOL for ${label}.`); return false; }
    state.sol -= n; return true;
  };
  const playerPos = () => state.pos || { x: 150, z: 72 };
  const playerSpeed = () => (state.vel ? Math.hypot(state.vel.x || 0, state.vel.z || 0) : 0);
  const dayNum = () => calendar.year * 372 + (calendar.month - 1) * 31 + calendar.day;
  const absMinutes = () => dayNum() * 1440 + calendar.hour * 60 + (calendar.minute || 0);
  const isNight = () => calendar.hour >= 20 || calendar.hour < 6;
  const partnerTamed = (k) => isPlainObject(store.partners) &&
    isPlainObject(store.partners[k]) && store.partners[k].tamed === true;

  // ---- sanitise persisted cat state ----
  if (!isPlainObject(store.goods)) store.goods = {};
  for (const k of ['meat', 'fish', 'crop', 'treats']) store.goods[k] = clampInt(store.goods[k]);
  const raw = isPlainObject(store.cats) ? store.cats : {};
  const rawAdopted = isPlainObject(raw.adopted) ? raw.adopted : null;
  const rawKittens = isPlainObject(raw.kittens) ? raw.kittens
    : (Number.isFinite(raw.kittens) ? { count: raw.kittens } : {});
  const rawQuest = isPlainObject(raw.quest) ? raw.quest : null;
  const rawDove = isPlainObject(raw.dovecote) ? raw.dovecote : {};
  const section = {
    friendship: {},
    adopted: rawAdopted && typeof rawAdopted.id === 'string' ? {
      id: rawAdopted.id,
      name: cleanName(rawAdopted.name, NAME_SUGGESTIONS[0]),
      coat: COATS[rawAdopted.coat] ? rawAdopted.coat : 'ginger',
      decor: ['bell', 'ribbon'].includes(rawAdopted.decor) ? rawAdopted.decor : null,
      ownedDecor: Array.isArray(rawAdopted.ownedDecor)
        ? rawAdopted.ownedDecor.filter((d) => ['bell', 'ribbon'].includes(d)) : [],
      bond: clamp(clampInt(rawAdopted.bond, 100), 0, 100),
      adoptedDay: clampInt(rawAdopted.adoptedDay, 9999999),
      lastFedDay: clampInt(rawAdopted.lastFedDay, 9999999),
    } : null,
    kittens: {
      count: clamp(clampInt(rawKittens.count, 2), 0, 2),
      bornDay: clampInt(rawKittens.bornDay, 9999999),
      name: cleanName(rawKittens.name, ''),
    },
    quest: rawQuest && ['roof', 'tree', 'deliver'].includes(rawQuest.kind) &&
      Number.isFinite(rawQuest.x) && Number.isFinite(rawQuest.z) ? {
        kind: rawQuest.kind,
        villageId: String(rawQuest.villageId || 'meridian'),
        destId: String(rawQuest.destId || ''),
        x: rawQuest.x, z: rawQuest.z,
        yOff: Number.isFinite(rawQuest.yOff) ? rawQuest.yOff : 0,
        reward: clampInt(rawQuest.reward, 999) || 16,
        title: cleanName(rawQuest.title, 'Cat quest'),
        acceptedDay: clampInt(rawQuest.acceptedDay, 9999999),
      } : null,
    dovecote: {
      built: rawDove.built === true,
      lastSendDay: clampInt(rawDove.lastSendDay, 9999999),
      pending: isPlainObject(rawDove.pending) && typeof rawDove.pending.dest === 'string'
        ? { dest: rawDove.pending.dest, etaAbsMin: Number(rawDove.pending.etaAbsMin) || 0 }
        : null,
    },
    lastPhotoDay: clampInt(raw.lastPhotoDay, 9999999),
  };
  if (section.adopted && section.adopted.decor &&
      !section.adopted.ownedDecor.includes(section.adopted.decor)) {
    section.adopted.ownedDecor.push(section.adopted.decor);
  }
  if (isPlainObject(raw.friendship)) {
    for (const [k, v] of Object.entries(raw.friendship)) section.friendship[k] = clampInt(v, 9);
  }
  store.cats = section;

  const group = new THREE.Group(); group.name = 'catsPigeons';
  let elapsed = 0;
  let petCd = 0, standoffCd = 0, flavourCd = 20, eagleBurstCd = 0, kittenCheckCd = 0;
  let freezeT = 0, wakeT = 0, burstSayCd = 0;

  // ---- shared materials / geometries ----
  const matCache = new Map();
  const mat = (color, rough = 0.9) => {
    const key = `${color}|${rough}`;
    if (!matCache.has(key)) {
      matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 }));
    }
    return matCache.get(key);
  };
  const GEO = {
    sphere: new THREE.SphereGeometry(1, 16, 12),
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
    cone: new THREE.ConeGeometry(1, 1, 10),
    ear: new THREE.ConeGeometry(1, 1, 6),
    band: new THREE.TorusGeometry(1, 0.05, 8, 24),
    disc: new THREE.CircleGeometry(1, 14),
  };
  function mesh(parent, geo, material, x, y, z, sx, sy, sz) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz);
    parent.add(m); return m;
  }

  // ---- cat model: body, head, triangle ears, curved tail, legs, decor ----
  function buildCat(coatId, scale = 1) {
    const coat = COATS[coatId] || COATS.ginger;
    const bodyM = mat(coat.body), bellyM = mat(coat.belly), darkM = mat(coat.dark);
    const pointM = coatId === 'siamese' ? darkM : bodyM;   // siamese points
    const root = new THREE.Group();
    const bodyG = new THREE.Group(); bodyG.position.y = 0.34; root.add(bodyG);
    const torso = mesh(bodyG, GEO.sphere, bodyM, 0, 0, -0.02, 0.26, 0.24, 0.42);
    torso.castShadow = true;
    mesh(bodyG, GEO.sphere, bellyM, 0, -0.10, 0.06, 0.20, 0.16, 0.32);       // chest/belly
    mesh(bodyG, GEO.sphere, bodyM, 0, 0.03, -0.30, 0.24, 0.22, 0.24);        // haunches
    if (coatId === 'ginger' || coatId === 'grey') {                          // tabby bands hugging the torso
      for (let i = 0; i < 4; i++) {
        const z = 0.16 - i * 0.15;
        const f = Math.sqrt(Math.max(0.15, 1 - ((z + 0.02) / 0.42) ** 2));
        mesh(bodyG, GEO.band, darkM, 0, 0, z, 0.26 * f + 0.004, 0.24 * f + 0.004, 0.45);
      }
    }
    if (coatId === 'calico') {                                               // patches
      mesh(bodyG, GEO.sphere, mat(0xd9822e), 0.15, 0.09, -0.18, 0.13, 0.11, 0.18);
      mesh(bodyG, GEO.sphere, darkM, -0.16, 0.05, 0.08, 0.12, 0.13, 0.16);
      mesh(bodyG, GEO.sphere, mat(0xd9822e), -0.09, 0.15, -0.34, 0.11, 0.09, 0.12);
    }
    if (coatId === 'white') mesh(bodyG, GEO.sphere, mat(0xb9bec8), 0.14, 0.11, -0.22, 0.11, 0.09, 0.15);

    const headG = new THREE.Group(); headG.position.set(0, 0.16, 0.40); bodyG.add(headG);
    const skull = mesh(headG, GEO.sphere, pointM, 0, 0.02, 0.02, 0.20, 0.18, 0.19);
    skull.castShadow = true;
    mesh(headG, GEO.sphere, coatId === 'siamese' ? darkM : bellyM, 0, -0.05, 0.16, 0.11, 0.08, 0.10); // muzzle
    mesh(headG, GEO.sphere, mat(0xd96a7a, 0.55), 0, -0.015, 0.252, 0.032, 0.022, 0.02);                  // rounded nose
    mesh(headG, GEO.box, mat(0x8a5a62, 0.7), 0, -0.075, 0.235, 0.05, 0.014, 0.02);                     // mouth
    const eyeM = mat(0x1c2a1e, 0.35);
    for (const sx of [-1, 1]) {
      mesh(headG, GEO.sphere, eyeM, sx * 0.088, 0.055, 0.175, 0.034, 0.044, 0.022);
      mesh(headG, GEO.sphere, mat(0xffffff, 0.3), sx * 0.098, 0.078, 0.192, 0.011, 0.011, 0.008);
      for (const wy of [-0.03, -0.065]) {                                                              // whiskers
        const w = mesh(headG, GEO.box, mat(0xf6f2e8, 0.6), sx * 0.17, wy, 0.22, 0.2, 0.006, 0.006);
        w.rotation.y = sx * -0.5;
        w.rotation.z = sx * (wy === -0.03 ? 0.1 : -0.08);
      }
    }
    if (coatId === 'calico') mesh(headG, GEO.sphere, mat(0xd9822e), 0.11, 0.10, 0.05, 0.10, 0.09, 0.11);
    const ears = [];
    for (const sx of [-1, 1]) {
      const ear = new THREE.Group(); ear.position.set(sx * 0.115, 0.16, -0.01);
      ear.rotation.z = sx * -0.22; headG.add(ear);
      const outer = mesh(ear, GEO.ear, pointM, 0, 0.085, 0, 0.085, 0.19, 0.045);
      outer.rotation.y = Math.PI / 4;
      const inner = mesh(ear, GEO.ear, mat(coat.ear, 0.8), 0, 0.065, 0.028, 0.045, 0.11, 0.02);
      inner.rotation.y = Math.PI / 4;
      ears.push(ear);
    }
    // Whisker dots of character: two cheek tufts.
    for (const sx of [-1, 1]) mesh(headG, GEO.sphere, bellyM, sx * 0.17, -0.06, 0.08, 0.07, 0.06, 0.09);

    const legs = [];
    const legAt = (x, z, hind) => {
      const leg = new THREE.Group(); leg.position.set(x, 0.30, z); root.add(leg);
      mesh(leg, GEO.cyl, hind ? bodyM : pointM, 0, -0.13, 0, hind ? 0.075 : 0.055, 0.27, hind ? 0.09 : 0.055);
      mesh(leg, GEO.sphere, coatId === 'siamese' ? darkM : bellyM, 0, -0.26, 0.04, 0.06, 0.04, 0.09); // paw
      legs.push(leg); return leg;
    };
    for (const sx of [-1, 1]) mesh(bodyG, GEO.sphere, bodyM, sx * 0.15, -0.07, 0.24, 0.09, 0.14, 0.11); // shoulders into front legs
    legAt(-0.14, 0.26, false); legAt(0.14, 0.26, false);   // front L/R
    legAt(-0.16, -0.30, true); legAt(0.16, -0.30, true);   // hind L/R

    // Tail: a tube curving up from the haunches, flicked as one piece.
    const tailG = new THREE.Group(); tailG.position.set(0, 0.42, -0.46); root.add(tailG);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.10, -0.20),
      new THREE.Vector3(0.05, 0.32, -0.30), new THREE.Vector3(0.15, 0.50, -0.24),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.042, 8), pointM);
    tailG.add(tail);
    mesh(tailG, GEO.sphere, coatId === 'siamese' || coatId === 'ginger' ? darkM : bellyM,
      0.15, 0.50, -0.24, 0.055, 0.07, 0.055);

    // Decor: bell collar + ribbon, toggled by ownership/choice.
    const bellG = new THREE.Group(); bellG.position.set(0, 0.08, 0.31); bellG.rotation.x = 0.35; bodyG.add(bellG);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.03, 8, 22), mat(0xb03a4a, 0.7));
    bellG.add(collar);
    mesh(bellG, GEO.sphere, mat(0xf4c44e, 0.35), 0, -0.20, 0.03, 0.05, 0.055, 0.05);
    bellG.visible = false;
    const ribbonG = new THREE.Group(); ribbonG.position.set(0.16, 0.30, 0.38); bodyG.add(ribbonG);
    for (const sx of [-1, 1]) {
      const wing = mesh(ribbonG, GEO.cone, mat(0x7a4a9e, 0.75), sx * 0.09, 0, 0, 0.075, 0.16, 0.035);
      wing.rotation.z = sx * (Math.PI / 2 + 0.35);
    }
    mesh(ribbonG, GEO.sphere, mat(0x9a68c0, 0.7), 0, 0, 0.01, 0.045, 0.045, 0.045);
    ribbonG.visible = false;

    root.scale.setScalar(scale);
    return { group: root, bodyG, headG, ears, legs, tailG, bellG, ribbonG };
  }

  const POSES = {
    stand:   { bodyY: 0.34, pitch: 0,     headPitch: 0,    frontLeg: 0,     hindLeg: 0,    tailWrap: 0,    scaleY: 1 },
    walk:    { bodyY: 0.34, pitch: 0.02,  headPitch: -0.05, frontLeg: 0,    hindLeg: 0,    tailWrap: 0,    scaleY: 1 },
    sit:     { bodyY: 0.30, pitch: -0.52, headPitch: 0.40, frontLeg: 0,     hindLeg: 1.15, tailWrap: 0.95, scaleY: 1 },
    groom:   { bodyY: 0.30, pitch: -0.48, headPitch: 0.78, frontLeg: 0,     hindLeg: 1.15, tailWrap: 0.95, scaleY: 1 },
    loaf:    { bodyY: 0.23, pitch: -0.06, headPitch: 0.16, frontLeg: 1.25,  hindLeg: 1.25, tailWrap: 1.15, scaleY: 0.88 },
    stretch: { bodyY: 0.30, pitch: 0.34,  headPitch: 0.22, frontLeg: -1.05, hindLeg: 0.12, tailWrap: 0,    scaleY: 1 },
    sleep:   { bodyY: 0.20, pitch: 0.06,  headPitch: 0.58, frontLeg: 1.3,   hindLeg: 1.3,  tailWrap: 1.35, scaleY: 0.84 },
    freeze:  { bodyY: 0.38, pitch: -0.14, headPitch: -0.1, frontLeg: 0.18,  hindLeg: -0.18, tailWrap: 0,   scaleY: 1.18 },
  };
  function poseCat(actor, dt, t) {
    const moving = actor.speed > 0.25;
    const target = POSES[moving ? 'walk' : (POSES[actor.pose] ? actor.pose : 'stand')];
    const p = actor.p;
    const k = 1 - Math.exp(-dt * 7);
    for (const key of Object.keys(target)) p[key] = lerp(p[key], target[key], k);
    const parts = actor.parts;
    const breathe = actor.pose === 'sleep' && !moving ? Math.sin(t * 1.6 + actor.phase) * 0.035 : 0;
    parts.bodyG.position.y = p.bodyY + (moving ? Math.abs(Math.sin(t * 9 + actor.phase)) * 0.02 : 0);
    parts.bodyG.rotation.x = p.pitch;
    parts.bodyG.scale.y = p.scaleY + breathe;
    let headPitch = p.headPitch;
    if (actor.pose === 'groom' && !moving) headPitch += Math.sin(t * 6 + actor.phase) * 0.16;
    if (moving) headPitch += Math.sin(t * 9 + actor.phase) * 0.04;
    parts.headG.rotation.x = headPitch;
    parts.headG.rotation.z = actor.pose === 'sleep' && !moving ? 0.38 : 0;
    const swing = moving ? Math.sin(t * 10 + actor.phase) * 0.55 * clamp(actor.speed / 2.2, 0.4, 1.15) : 0;
    const offsets = [0, Math.PI, Math.PI, 0];
    parts.legs.forEach((leg, i) => {
      let rot = moving ? Math.sin(t * 10 + actor.phase + offsets[i]) * 0.55 * clamp(actor.speed / 2.2, 0.4, 1.15)
        : (i < 2 ? p.frontLeg : p.hindLeg);
      if (actor.pose === 'groom' && !moving && i === 0) rot = -0.85 + Math.sin(t * 6 + actor.phase) * 0.25;
      leg.rotation.x = rot;
      void swing;
    });
    // Tail: constant slow flick, faster when alert/frozen, wrapped when seated.
    const flickRate = actor.pose === 'freeze' ? 9 : 2.2;
    parts.tailG.rotation.y = p.tailWrap + Math.sin(t * flickRate + actor.phase * 2) * (actor.pose === 'sleep' ? 0.05 : 0.22);
    parts.tailG.rotation.x = actor.pose === 'stretch' ? -0.25 : 0;
    const puff = actor.pose === 'freeze' ? 1.5 : 1;
    parts.tailG.scale.setScalar(lerp(parts.tailG.scale.x, puff, k));
    const earBack = actor.pose === 'freeze' ? 0.75 : 0;
    parts.ears.forEach((ear, i) => {
      ear.rotation.x = lerp(ear.rotation.x, earBack, k);
      ear.rotation.z = (i === 0 ? 0.22 : -0.22) + (Math.sin(t * 0.7 + actor.phase + i * 2.4) > 0.985 ? 0.3 : 0);
    });
  }
  function makeCatActor(id, village, coatId, x, z, scale = 1) {
    const parts = buildCat(coatId, scale);
    parts.group.position.set(x, heightAt(x, z), z);
    group.add(parts.group);
    return {
      id, village, coat: coatId, parts, group: parts.group,
      heading: Math.random() * Math.PI * 2, speed: 0, mode: 'pause', pose: 'sit',
      timer: 1 + Math.random() * 4, tx: x, tz: z, phase: Math.random() * 6.28,
      perchY: 0, adopted: false, kind: 'ambient',
      p: { ...POSES.sit },
    };
  }
  function moveCatToward(actor, tx, tz, speed, dt, stopDist = 0.4) {
    const pos = actor.group.position;
    const dx = tx - pos.x, dz = tz - pos.z;
    const d = Math.hypot(dx, dz);
    if (d <= stopDist) { actor.speed = 0; return true; }
    actor.heading = angleLerp(actor.heading, Math.atan2(dx, dz), dt * 6);
    const stepLen = Math.min(d - stopDist * 0.5, speed * dt);
    pos.x += Math.sin(actor.heading) * stepLen;
    pos.z += Math.cos(actor.heading) * stepLen;
    pos.y = heightAt(pos.x, pos.z) + actor.perchY;
    actor.speed = speed;
    actor.group.rotation.y = actor.heading;
    return d - stepLen <= stopDist;
  }
  function faceCat(actor, x, z, dt) {
    const pos = actor.group.position;
    actor.heading = angleLerp(actor.heading, Math.atan2(x - pos.x, z - pos.z), dt * 5);
    actor.group.rotation.y = actor.heading;
  }

  // ---- plaza props: fence, stall crates, signpost (perch + interact point) ----
  const woodM = mat(0x7a5636), darkWoodM = mat(0x54381f), stoneM = mat(0x9a958c);
  function buildPlazaProps(village) {
    const g = new THREE.Group();
    const gy = (x, z) => heightAt(x, z);
    // Fence segment west of the plaza — cats sit on the top rail.
    const fx = village.x - 12, fz = village.z - 10;
    for (let i = 0; i < 5; i++) {
      const x = fx + i * 2;
      mesh(g, GEO.box, woodM, x, gy(x, fz) + 0.55, fz, 0.14, 1.1, 0.14);
    }
    for (const ry of [0.55, 1.02]) {
      const rail = mesh(g, GEO.box, darkWoodM, fx + 4, gy(fx + 4, fz) + ry, fz, 8.4, 0.09, 0.07);
      rail.castShadow = true;
    }
    // Stall crates east of the plaza — loafing spot.
    const cx = village.x + 11, cz = village.z - 9;
    const crate1 = mesh(g, GEO.box, mat(0xa87c4a), cx, gy(cx, cz) + 0.45, cz, 1.5, 0.9, 1.5);
    crate1.castShadow = true;
    mesh(g, GEO.box, mat(0x8a6438), cx + 0.2, gy(cx, cz) + 1.18, cz - 0.1, 1.1, 0.55, 1.1);
    mesh(g, GEO.cyl, mat(0x9e4a34), cx - 1.5, gy(cx - 1.5, cz + 0.6) + 0.5, cz + 0.6, 0.42, 1.0, 0.42); // barrel
    // Signpost south-east: pigeon perch row + plaza interact point.
    const sx = village.x + 6, sz = village.z + 4;
    mesh(g, GEO.cyl, darkWoodM, sx, gy(sx, sz) + 1.5, sz, 0.09, 3.0, 0.09);
    const bar = mesh(g, GEO.box, woodM, sx, gy(sx, sz) + 2.62, sz, 2.6, 0.12, 0.12);
    bar.castShadow = true;
    const board = mesh(g, GEO.box, mat(0xe8d3ae), sx + 0.55, gy(sx, sz) + 2.25, sz, 1.5, 0.42, 0.06);
    board.rotation.y = 0.2;
    group.add(g);
    return {
      fenceTop: { x: fx + 3, z: fz, yOff: 1.07 },
      crateTop: { x: cx + 0.2, z: cz - 0.1, yOff: 1.46 },
      signpost: { x: sx, z: sz },
    };
  }
  const plazaProps = {};
  for (const v of VILLAGES) plazaProps[v.id] = buildPlazaProps(v);

  // ---- ambient cats: four per village, coats rotating for variety ----
  const cats = [];
  VILLAGES.forEach((village, vi) => {
    const rng = seeded(1234 + vi * 777);
    for (let i = 0; i < CATS_PER_VILLAGE; i++) {
      const coat = COAT_ORDER[(vi * 2 + i) % COAT_ORDER.length];
      const ang = rng() * Math.PI * 2, rad = 8 + rng() * 18;
      const x = village.x + Math.sin(ang) * rad, z = village.z + Math.cos(ang) * rad;
      const actor = makeCatActor(`${village.id}-${i}`, village, coat, x, z, 0.92 + rng() * 0.18);
      actor.homeAng = ang;
      cats.push(actor);
    }
  });

  // ---- adopted cat (reuses its ambient actor so the coat/id persist) ----
  let adoptedActor = null;
  function applyDecor() {
    if (!adoptedActor) return;
    const decor = section.adopted ? section.adopted.decor : null;
    adoptedActor.parts.bellG.visible = decor === 'bell';
    adoptedActor.parts.ribbonG.visible = decor === 'ribbon';
  }
  function claimAdoptedActor() {
    if (!section.adopted) return null;
    let actor = cats.find((c) => c.id === section.adopted.id);
    if (!actor) {  // corrupt/unknown id: spawn the cat at home with its coat
      actor = makeCatActor(section.adopted.id, VILLAGES[0], section.adopted.coat, CAT_HOME.x, CAT_HOME.z);
      cats.push(actor);
    }
    actor.adopted = true; actor.kind = 'adopted'; actor.mode = 'home'; actor.pose = 'sit';
    actor.perchY = 0;
    actor.group.position.set(CAT_HOME.x, heightAt(CAT_HOME.x, CAT_HOME.z), CAT_HOME.z);
    adoptedActor = actor;
    applyDecor();
    return actor;
  }
  claimAdoptedActor();

  // ---- kittens at the homestead (visuals + count; grow over 14 days) ----
  const kittenActors = [];
  function refreshKittens() {
    while (kittenActors.length < section.kittens.count) {
      const i = kittenActors.length;
      const coat = section.adopted && i === 0 ? section.adopted.coat : COAT_ORDER[(i + 2) % COAT_ORDER.length];
      const actor = makeCatActor(`kitten-${i}`, VILLAGES[0], coat,
        CAT_HOME.x + 1.5 + i * 1.6, CAT_HOME.z + 1.2 - i, 0.45);
      actor.kind = 'kitten'; actor.mode = 'pause'; actor.pose = 'loaf';
      kittenActors.push(actor);
    }
    while (kittenActors.length > section.kittens.count) {
      const actor = kittenActors.pop();
      group.remove(actor.group);
    }
    const age = Math.max(0, dayNum() - (section.kittens.bornDay || dayNum()));
    const scale = 0.45 + clamp(age / 14, 0, 1) * 0.42;
    for (const k of kittenActors) k.group.scale.setScalar(scale);
  }
  refreshKittens();

  // ---- quest cat + marker + delivery basket + rescue tree ----
  const questCat = makeCatActor('quest-cat', VILLAGES[0], 'ginger', 0, -400, 0.95);
  questCat.kind = 'quest'; questCat.group.visible = false; questCat.pose = 'sit';
  let questDescendT = -1;
  const marker = new THREE.Group();
  const markerCone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 10),
    new THREE.MeshStandardMaterial({ color: 0xf4c44e, emissive: 0xcc7a00, emissiveIntensity: 0.95, roughness: 0.4 }));
  markerCone.rotation.x = Math.PI; marker.add(markerCone);
  const markerRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.07, 6, 24),
    new THREE.MeshStandardMaterial({ color: 0xf4c44e, emissive: 0x996600, emissiveIntensity: 0.7, roughness: 0.5 }));
  markerRing.rotation.x = Math.PI / 2; markerRing.position.y = -1.5; marker.add(markerRing);
  marker.visible = false; group.add(marker);

  const rescueTree = new THREE.Group();
  mesh(rescueTree, GEO.cyl, darkWoodM, 0, 2.1, 0, 0.34, 4.2, 0.42);
  const branch = mesh(rescueTree, GEO.cyl, darkWoodM, 0.9, 3.7, 0, 0.13, 2.0, 0.13);
  branch.rotation.z = Math.PI / 2.4;
  mesh(rescueTree, GEO.sphere, mat(0x4a7a3a), 0, 5.2, 0, 2.1, 1.7, 2.1);
  mesh(rescueTree, GEO.sphere, mat(0x5c8f46), 1.3, 4.5, 0.5, 1.4, 1.15, 1.4);
  mesh(rescueTree, GEO.sphere, mat(0x3f6d32), -1.2, 4.6, -0.4, 1.3, 1.05, 1.3);
  rescueTree.visible = false; group.add(rescueTree);

  const basket = new THREE.Group();
  mesh(basket, GEO.box, mat(0xb08a52), 0, 0, 0, 0.78, 0.42, 0.6);
  mesh(basket, GEO.box, mat(0x8a6438), 0, 0.23, 0, 0.86, 0.09, 0.68);
  mesh(basket, GEO.box, mat(0xe8dcc4), 0, 0.20, 0, 0.66, 0.10, 0.48);  // blanket
  const basketKitten = buildCat('calico', 0.42);
  basketKitten.group.position.set(0, 0.16, 0.02);
  basket.add(basketKitten.group);
  basket.visible = false; group.add(basket);

  function placeQuestProps() {
    const q = section.quest;
    rescueTree.visible = Boolean(q && q.kind === 'tree');
    basket.visible = Boolean(q && q.kind === 'deliver');
    marker.visible = Boolean(q);
    if (!q) { questCat.group.visible = false; return; }
    const gy = heightAt(q.x, q.z);
    marker.position.set(q.x, gy + q.yOff + 2.4, q.z);
    if (q.kind === 'tree') rescueTree.position.set(q.x, gy, q.z);
    if (q.kind === 'roof' || q.kind === 'tree') {
      questCat.group.visible = true;
      questCat.perchY = q.yOff;
      questCat.group.position.set(q.x, gy + q.yOff, q.z);
      questCat.pose = 'sit'; questCat.speed = 0;
      const p = playerPos();
      questCat.heading = Math.atan2(p.x - q.x, p.z - q.z);
      questCat.group.rotation.y = questCat.heading;
    } else {
      questCat.group.visible = false;
    }
  }
  placeQuestProps();

  // ---- dovecote at the homestead yard (foundation plot until built) ----
  const dovecoteGroup = new THREE.Group();
  const doveGy = heightAt(DOVECOTE.x, DOVECOTE.z);
  dovecoteGroup.position.set(DOVECOTE.x, doveGy, DOVECOTE.z);
  const foundation = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    mesh(foundation, GEO.sphere, stoneM, Math.sin(a) * 1.7, 0.14, Math.cos(a) * 1.7, 0.42, 0.26, 0.42);
  }
  mesh(foundation, GEO.cyl, darkWoodM, 2.1, 0.8, 0.4, 0.07, 1.6, 0.07);
  mesh(foundation, GEO.box, mat(0xe8d3ae), 2.1, 1.45, 0.4, 1.15, 0.5, 0.06);
  dovecoteGroup.add(foundation);
  const tower = new THREE.Group();
  mesh(tower, GEO.cyl, darkWoodM, 0, 1.6, 0, 0.22, 3.2, 0.3);                       // post
  const drum = mesh(tower, GEO.cyl, mat(0xf0e2c8), 0, 4.1, 0, 1.35, 1.9, 1.35);     // loft drum
  drum.castShadow = true;
  mesh(tower, GEO.cyl, mat(0xc65a35), 0, 5.15, 0, 1.5, 0.22, 1.5);                  // eaves ring
  const roof = mesh(tower, GEO.cone, mat(0x9e4a34), 0, 5.95, 0, 1.65, 1.5, 1.65);
  roof.castShadow = true;
  mesh(tower, GEO.sphere, mat(0xf4c44e, 0.4), 0, 6.8, 0, 0.14, 0.14, 0.14);       // finial
  for (let row = 0; row < 2; row++) {                                               // entry holes + ledges
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + row * 0.52;
      const hx = Math.sin(a) * 1.34, hz = Math.cos(a) * 1.34, hy = 3.75 + row * 0.75;
      const hole = mesh(tower, GEO.disc, mat(0x2a2018, 1), hx, hy, hz, 0.21, 0.26, 1);
      hole.lookAt(DOVECOTE.x + hx * 2, doveGy + hy, DOVECOTE.z + hz * 2);
      const ledge = mesh(tower, GEO.box, woodM, Math.sin(a) * 1.48, hy - 0.34, Math.cos(a) * 1.48, 0.5, 0.07, 0.3);
      ledge.rotation.y = a;
    }
  }
  dovecoteGroup.add(tower);
  group.add(dovecoteGroup);

  // Simple standalone pigeon (dovecote perches + homing messenger).
  function buildMiniPigeon(tint) {
    const g = new THREE.Group();
    const m = mat(tint, 0.95);
    const pale = tint > 0xc0c0c0;
    mesh(g, GEO.sphere, m, 0, 0.16, 0, 0.15, 0.14, 0.22);
    mesh(g, GEO.sphere, pale ? m : mat(0x2e7d6b, 0.45), 0, 0.24, 0.13, 0.105, 0.11, 0.11); // neck sheen
    mesh(g, GEO.sphere, pale ? m : mat(0x4a6a72, 0.7), 0, 0.31, 0.18, 0.09, 0.09, 0.095);
    mesh(g, GEO.sphere, mat(0xf2ead8, 0.8), 0, 0.315, 0.255, 0.032, 0.026, 0.03);            // cere
    mesh(g, GEO.cone, mat(0x3a3a3a, 0.6), 0, 0.30, 0.29, 0.028, 0.09, 0.028).rotation.x = Math.PI / 2;
    for (const sx of [-1, 1]) {
      mesh(g, GEO.sphere, mat(0xd86a2a, 0.4), sx * 0.072, 0.335, 0.215, 0.02, 0.02, 0.02);
      mesh(g, GEO.sphere, mat(0x14100c, 0.35), sx * 0.082, 0.335, 0.222, 0.011, 0.011, 0.011);
      mesh(g, GEO.cyl, mat(0xc65a4a, 0.7), sx * 0.05, 0.035, 0.02, 0.014, 0.07, 0.014);      // leg
      mesh(g, GEO.box, mat(0xc65a4a, 0.7), sx * 0.05, 0.008, 0.045, 0.07, 0.016, 0.1);       // foot
    }
    const tail = mesh(g, GEO.box, m, 0, 0.17, -0.27, 0.22, 0.028, 0.24);
    tail.rotation.x = 0.16;
    const tailBand = mesh(g, GEO.box, pale ? m : mat(0x3f454e, 0.95), 0, 0.187, -0.362, 0.2, 0.03, 0.055);
    tailBand.rotation.x = 0.16; // dark terminal band
    const wings = [];
    for (const sx of [-1, 1]) {
      const wing = new THREE.Group(); wing.position.set(sx * 0.10, 0.24, 0.02); g.add(wing);
      mesh(wing, GEO.sphere, m, sx * 0.21, 0, -0.03, 0.23, 0.022, 0.125);
      mesh(wing, GEO.sphere, pale ? m : mat(0x6d747e, 0.95), sx * 0.36, -0.004, -0.07, 0.11, 0.018, 0.09);
      const bar = mesh(wing, GEO.box, pale ? m : mat(0x3f454e, 0.95), sx * 0.3, 0.018, -0.06, 0.035, 0.01, 0.17);
      bar.rotation.y = sx * 0.15; // folded wing bar, rides the flap pivot
      wings.push(wing);
    }
    return { group: g, wings };
  }
  const dovePerchers = [];
  for (let i = 0; i < 4; i++) {
    const p = buildMiniPigeon([0x9aa0a8, 0xf2f0e8, 0x7d838e, 0xb8bcc2][i]);
    const a = i * 1.7 + 0.4;
    p.group.position.set(Math.sin(a) * 1.52, 3.41 + (i % 2) * 0.75, Math.cos(a) * 1.52);
    p.group.rotation.y = a;
    p.wings.forEach((w, wi) => { w.rotation.z = (wi === 0 ? 1 : -1) * -0.55; });
    tower.add(p.group); dovePerchers.push(p);
  }
  function refreshDovecote() {
    tower.visible = section.dovecote.built;
    foundation.visible = !section.dovecote.built;
  }
  refreshDovecote();

  const messenger = buildMiniPigeon(0xe8e4da);
  messenger.group.visible = false; group.add(messenger.group);
  let messengerT = -1, messengerDest = null, pendingReadyElapsed = -1;
  if (section.dovecote.pending) pendingReadyElapsed = elapsed + 60;

  // Scattered-seed visual (small pale grains at the gather point).
  const seedDisc = new THREE.Group();
  {
    const rng = seeded(99);
    for (let i = 0; i < 26; i++) {
      const a = rng() * Math.PI * 2, r = rng() * 1.5;
      mesh(seedDisc, GEO.sphere, mat(0xe8c96a, 1), Math.sin(a) * r, 0.03, Math.cos(a) * r, 0.05, 0.03, 0.05);
    }
  }
  seedDisc.visible = false; group.add(seedDisc);

  // ---- pigeon flocks: instanced parts, one flock simulated at a time ----
  const PIGEON_TINTS = [0x9aa0a8, 0x878e99, 0xb4b9c0, 0x767d88, 0xcacdd2, 0x8d94a4, 0xa8a49c];
  const HEAD_TINTS = [0x4a6a72, 0x5a5a72, 0x3f6d5e, 0x6a5a72];
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  const flocks = VILLAGES.map((village, vi) => {
    const rng = seeded(4242 + vi * 131);
    const centre = { x: village.x + 2, z: village.z - 2 };
    const centreY = heightAt(centre.x, centre.z);
    const sign = plazaProps[village.id].signpost;
    // Perch rows: signpost bar, a rooftop line, a chimney, stall beam.
    const perchSlots = [];
    for (let i = 0; i < 4; i++) {
      perchSlots.push({ x: sign.x - 0.95 + i * 0.62, z: sign.z, y: heightAt(sign.x, sign.z) + 2.82, heading: 0.4 + i * 0.3 });
    }
    for (let i = 0; i < 6; i++) {
      const x = village.x + 10 + i * 1.05, z = village.z - 13;
      perchSlots.push({ x, z, y: heightAt(x, z) + 5.3, heading: Math.PI + (rng() - 0.5) * 0.6 });
    }
    perchSlots.push({ x: village.x - 13, z: village.z + 9, y: heightAt(village.x - 13, village.z + 9) + 6.1, heading: 1.2 });
    perchSlots.push({ x: village.x - 12.2, z: village.z + 9.4, y: heightAt(village.x - 12.2, village.z + 9.4) + 6.1, heading: 1.5 });
    perchSlots.push({ x: village.x + 11, z: village.z - 10.6, y: heightAt(village.x + 11, village.z - 10.6) + 2.5, heading: Math.PI });
    perchSlots.push({ x: village.x + 11.8, z: village.z - 10.6, y: heightAt(village.x + 11.8, village.z - 10.6) + 2.5, heading: Math.PI });

    const birds = [];
    for (let i = 0; i < PIGEONS_PER_FLOCK; i++) {
      const white = village.id === 'meridian' && i === 0;
      const perch = i < perchSlots.length;
      const slot = perch ? perchSlots[i] : null;
      const ang = rng() * Math.PI * 2, rad = 1.5 + rng() * 5.5;
      const gx = centre.x + Math.sin(ang) * rad, gz = centre.z + Math.cos(ang) * rad;
      birds.push({
        index: i, white,
        x: perch ? slot.x : gx, y: perch ? slot.y : heightAt(gx, gz) + 0.16, z: perch ? slot.z : gz,
        heading: perch ? slot.heading : rng() * Math.PI * 2,
        pitch: 0, bank: 0, flap: 0, phase: rng() * 6.28,
        mode: perch ? 'perch' : 'ground', slot,
        homeX: gx, homeZ: gz, tx: gx, tz: gz,
        timer: rng() * 4, peckT: rng() * 2, vx: 0, vy: 0, vz: 0,
        circleA: rng() * Math.PI * 2, circleR: 11 + rng() * 8, circleH: 9 + rng() * 7,
        seedA: (i / PIGEONS_PER_FLOCK) * Math.PI * 2,
      });
    }
    const mkInst = (geo) => {
      const im = new THREE.InstancedMesh(geo,
        new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0.02 }), PIGEONS_PER_FLOCK);
      im.frustumCulled = false; im.visible = false;
      group.add(im); return im;
    };
    const wingGeoL = new THREE.SphereGeometry(1, 14, 8); wingGeoL.translate(-0.95, 0, -0.1);
    const wingGeoR = new THREE.SphereGeometry(1, 14, 8); wingGeoR.translate(0.95, 0, -0.1);
    const tailGeo = new THREE.CylinderGeometry(0.07, 0.135, 0.27, 6); tailGeo.rotateX(Math.PI / 2);
    const parts = {
      body: mkInst(new THREE.SphereGeometry(0.165, 14, 10)),
      head: mkInst(new THREE.SphereGeometry(0.092, 12, 9)),
      beak: mkInst(new THREE.ConeGeometry(0.034, 0.11, 8)),
      feet: mkInst(new THREE.BoxGeometry(0.09, 0.05, 0.13)),
      tail: mkInst(tailGeo),
      wingL: mkInst(wingGeoL), wingR: mkInst(wingGeoR),
    };
    const tint = new THREE.Color();
    birds.forEach((b, i) => {
      const bodyTint = b.white ? 0xffffff : PIGEON_TINTS[Math.floor(rng() * PIGEON_TINTS.length)];
      tint.setHex(bodyTint); parts.body.setColorAt(i, tint);
      tint.setHex(b.white ? 0xffffff : HEAD_TINTS[Math.floor(rng() * HEAD_TINTS.length)]);
      parts.head.setColorAt(i, tint);
      tint.setHex(b.white ? 0xffffff : bodyTint).multiplyScalar(0.82); parts.tail.setColorAt(i, tint);
      tint.setHex(b.white ? 0xffffff : bodyTint).multiplyScalar(0.92);
      parts.wingL.setColorAt(i, tint); parts.wingR.setColorAt(i, tint);
      tint.setHex(b.white ? 0xd8a0a8 : 0x3a3a3a); parts.beak.setColorAt(i, tint);
      tint.setHex(0xc65a4a); parts.feet.setColorAt(i, tint);
    });
    for (const im of Object.values(parts)) if (im.instanceColor) im.instanceColor.needsUpdate = true;
    return {
      village, centre, centreY, birds, parts,
      mode: 'calm', timer: 0, cooldown: 0, gatherPoint: null,
    };
  });
  let activeFlock = null;

  function writeFlockMatrices(flock, t) {
    const { birds, parts } = flock;
    birds.forEach((b, i) => {
      const fx = Math.sin(b.heading), fz = Math.cos(b.heading);
      const flying = b.mode === 'fly';
      const peck = !flying && b.mode === 'ground' && b.peckT > 0
        ? Math.max(0, Math.sin(b.peckT * 9)) * 0.5 : 0;
      // Body
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(b.pitch + peck * 0.7, b.heading, b.bank);
      dummy.scale.set(0.88, 0.88, 1.35);
      dummy.updateMatrix(); parts.body.setMatrixAt(i, dummy.matrix);
      // Head (dips when pecking) + beak pointing where the head points
      dummy.position.set(b.x + fx * (0.22 + peck * 0.05), b.y + 0.14 - peck * 0.14, b.z + fz * (0.22 + peck * 0.05));
      dummy.rotation.set(peck * 0.8, b.heading, 0);
      dummy.scale.set(1, 1, 1.1);
      dummy.updateMatrix(); parts.head.setMatrixAt(i, dummy.matrix);
      dummy.position.set(b.x + fx * (0.315 + peck * 0.06), b.y + 0.135 - peck * 0.16, b.z + fz * (0.315 + peck * 0.06));
      dummy.rotation.set(Math.PI / 2 + peck * 0.8, b.heading, 0);
      dummy.scale.set(1, 1, 0.8);
      dummy.updateMatrix(); parts.beak.setMatrixAt(i, dummy.matrix);
      // Feet: planted under a standing bird, tucked in flight
      dummy.position.set(b.x + fx * 0.03, b.y - 0.135, b.z + fz * 0.03);
      dummy.rotation.set(b.pitch, b.heading, b.bank);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix(); parts.feet.setMatrixAt(i, dummy.matrix);
      // Tail fan (narrow at the body, wide at the tip)
      dummy.position.set(b.x - fx * 0.26, b.y + 0.02, b.z - fz * 0.26);
      dummy.rotation.set(b.pitch - (flying ? 0.05 : 0.3), b.heading, b.bank);
      dummy.scale.set(flying ? 1.2 : 0.9, 0.22, 1);
      dummy.updateMatrix(); parts.tail.setMatrixAt(i, dummy.matrix);
      // Wings: flap in flight, folded droop on the ground/perch.
      const flap = flying ? Math.sin(t * 17 + b.phase * 3) * 0.95 : -0.55;
      const wingScale = flying ? 1 : 0.62;
      dummy.position.set(b.x, b.y + 0.06, b.z);
      dummy.scale.set(0.24 * wingScale, 0.02, 0.135);
      dummy.rotation.set(b.pitch, b.heading, b.bank - flap);
      dummy.updateMatrix(); parts.wingL.setMatrixAt(i, dummy.matrix);
      dummy.rotation.set(b.pitch, b.heading, b.bank + flap);
      dummy.updateMatrix(); parts.wingR.setMatrixAt(i, dummy.matrix);
      void b.flap;
    });
    for (const im of Object.values(parts)) im.instanceMatrix.needsUpdate = true;
  }
  function setFlockVisible(flock, visible) {
    for (const im of Object.values(flock.parts)) im.visible = visible;
  }
  function burstFlock(flock, reason) {
    if (!flock || flock.mode === 'burst' || flock.mode === 'circle') return false;
    flock.mode = 'burst'; flock.timer = 0.9; flock.cooldown = 14;
    seedDisc.visible = false;
    for (const b of flock.birds) {
      const away = Math.atan2(b.x - flock.centre.x, b.z - flock.centre.z) + (Math.random() - 0.5) * 0.9;
      const sp = 5.5 + Math.random() * 3.5;
      b.mode = 'fly';
      b.vx = Math.sin(away) * sp; b.vz = Math.cos(away) * sp;
      b.vy = 3.2 + Math.random() * 2.4;
      b.circleA = Math.atan2(b.x - flock.centre.x, b.z - flock.centre.z);
    }
    if (burstSayCd <= 0) {
      burstSayCd = 20;
      if (reason === 'eagle' || partnerTamed('eagle')) {
        say('Wings thunder up — the flock scatters from the eagle\'s shadow, then wheels overhead.', 4200);
      } else {
        say('The plaza pigeons burst into the air and circle above the rooftops.', 3800);
      }
    }
    return true;
  }
  function flyBirdToward(b, tx, ty, tz, dt, speed, agility = 2.6) {
    const dx = tx - b.x, dy = ty - b.y, dz = tz - b.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    const k = 1 - Math.exp(-dt * agility);
    b.vx = lerp(b.vx, (dx / d) * speed, k);
    b.vy = lerp(b.vy, (dy / d) * speed, k);
    b.vz = lerp(b.vz, (dz / d) * speed, k);
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const groundY = heightAt(b.x, b.z) + 0.16;
    if (b.y < groundY) b.y = groundY;
    const hSpeed = Math.hypot(b.vx, b.vz);
    if (hSpeed > 0.4) b.heading = angleLerp(b.heading, Math.atan2(b.vx, b.vz), dt * 6);
    b.pitch = clamp(-Math.atan2(b.vy, Math.max(1, hSpeed)) * 0.8, -0.7, 0.7);
    b.bank = lerp(b.bank, clamp((Math.atan2(b.vx, b.vz) - b.heading) * 0.6, -0.7, 0.7), dt * 4);
    return d;
  }

  // ---- quests ----
  const villageById = (id) => VILLAGES.find((v) => v.id === id) || VILLAGES[0];
  function nearestVillage(x, z) {
    let best = VILLAGES[0], bd = Infinity;
    for (const v of VILLAGES) { const d = dist2d(x, z, v.x, v.z); if (d < bd) { bd = d; best = v; } }
    return best;
  }
  function questOffer(kind, base) {
    if (kind === 'roof') return {
      kind, villageId: base.id, destId: '', x: base.x + 12, z: base.z - 10, yOff: 5.2, reward: 20,
      title: `Lost cat on a ${base.name} roof`,
      desc: `A cat is stranded on a rooftop in ${base.name}. Stand below the marker and press E to coax it down.`,
      objective: `Coax the stranded cat down from the ${base.name} roof (20 SOL)`,
    };
    if (kind === 'tree') return {
      kind, villageId: base.id, destId: '', x: base.x + 52, z: base.z - 40, yOff: 3.9, reward: 16,
      title: `Cat up a tree near ${base.name}`,
      desc: `A young cat climbed a forest-edge tree north-east of ${base.name} and cannot get down. Press E beneath it to coax it down.`,
      objective: `Coax the cat down from the tree north-east of ${base.name} (16 SOL)`,
    };
    const dest = VILLAGES[(VILLAGES.indexOf(base) + 1) % VILLAGES.length];
    return {
      kind: 'deliver', villageId: base.id, destId: dest.id, x: dest.x + 14, z: dest.z + 10, yOff: 0, reward: 25,
      title: `Deliver a kitten to ${dest.name}`,
      desc: `A family in ${dest.name} is waiting for this basket kitten. Carry it to the marked doorstep — it rides with you.`,
      objective: `Deliver the basket kitten to the marked doorstep in ${dest.name} (25 SOL)`,
    };
  }
  function acceptQuest(kind, baseVillage) {
    if (section.quest) { say('Finish the current cat quest first — one rescue at a time.'); return; }
    const offer = questOffer(kind, baseVillage);
    section.quest = {
      kind: offer.kind, villageId: offer.villageId, destId: offer.destId,
      x: offer.x, z: offer.z, yOff: offer.yOff, reward: offer.reward,
      title: offer.title, acceptedDay: dayNum(),
    };
    placeQuestProps(); save();
    objective(offer.objective, 12000);
    say(`${offer.title}. ${offer.desc}`, 6000);
  }
  function completeQuest() {
    const q = section.quest;
    if (!q) return;
    section.quest = null;
    marker.visible = false; basket.visible = false;
    addSol(q.reward); gainXp(8); save();
    if (q.kind === 'deliver') {
      questCat.group.visible = false; rescueTree.visible = false;
      say(`Delivered. The kitten is home, the family beams, and ${q.reward} SOL changes hands.`, 5200);
      objective(`Kitten delivered — +${q.reward} SOL`, 6000);
    } else {
      questDescendT = 2.2;   // visual climb-down; reward already banked
      questCat.pose = 'stretch';
      say(`Down it comes, tail high and dignity intact. +${q.reward} SOL for the rescue.`, 5200);
      objective(`Cat rescued — +${q.reward} SOL`, 6000);
    }
  }
  function abandonQuest() {
    if (!section.quest) return;
    section.quest = null; questDescendT = -1;
    placeQuestProps(); save();
    say('Cat quest set aside. The village cats will ask again when you are ready.');
  }

  // ---- homing pigeon ----
  function sendMessenger(destVillage, viaPostOffice) {
    if (!section.dovecote.built) return;
    if (section.dovecote.pending) { say('A messenger is already on the wing. Wait for its return letter.'); return; }
    if (section.dovecote.lastSendDay === dayNum()) {
      say('The loft birds rest until tomorrow — one homing flight a day keeps them keen.'); return;
    }
    section.dovecote.pending = { dest: destVillage.id, etaAbsMin: absMinutes() + 24 };
    section.dovecote.lastSendDay = dayNum();
    pendingReadyElapsed = elapsed + 60;
    messengerT = 0; messengerDest = destVillage;
    messenger.group.visible = true;
    save();
    say(viaPostOffice
      ? `The homing pigeon circles the loft once, then sets course for the ${destVillage.name} post office.`
      : `The homing pigeon circles the loft once, then sets course for your ${destVillage.name} house.`, 5200);
  }
  function deliverMessenger() {
    const pending = section.dovecote.pending;
    if (!pending) return;
    const dest = villageById(pending.dest);
    section.dovecote.pending = null; pendingReadyElapsed = -1;
    addSol(6); save();
    say(`A pigeon drops to the loft with a reply from ${dest.name}: "All well here — 6 SOL enclosed for seed and thanks."`, 6400);
  }

  // ---- panels ----
  function openPanel(title, html, onAction) {
    if (!ctx.ui || typeof ctx.ui.open !== 'function') { say(title, 5000); return; }
    try {
      ctx.ui.open(title, html, (root, close) => {
        root.querySelectorAll('[data-act]').forEach((el) => {
          el.addEventListener('click', () => onAction(el.getAttribute('data-act'), el, root, close));
        });
        const input = root.querySelector('input[type="text"]');
        if (input) {
          input.addEventListener('keydown', (e) => e.stopPropagation());
        }
      });
    } catch (e) { say(title, 5000); }
  }
  const feedButtons = () => ['meat', 'fish', 'treats'].map((k) => {
    const label = k === 'meat' ? 'Meat' : k === 'fish' ? 'Fish' : 'Treats';
    const n = clampInt(store.goods[k]);
    return `<button data-act="feed-${k}" ${n < 1 ? 'disabled' : ''}>Feed 1 ${label} (have ${n})</button>`;
  }).join('');
  function questBlockHtml(baseVillage) {
    if (section.quest) {
      const q = section.quest;
      const offer = questOffer(q.kind, villageById(q.villageId));
      return `<div class="card"><b>Active cat quest:</b> ${esc(q.title)} — ${q.reward} SOL<br>
        <span class="muted">${esc(offer.objective)}</span><br>
        <button data-act="quest-abandon" class="ghost">Set this quest aside</button></div>`;
    }
    return `<h3>Cat side quests <span class="muted">(one at a time)</span></h3>` +
      ['roof', 'tree', 'deliver'].map((kind) => {
        const o = questOffer(kind, baseVillage);
        return `<div class="card"><b>${esc(o.title)}</b> · <span class="gold">${o.reward} SOL</span><br>
          <span class="muted">${esc(o.desc)}</span><br>
          <button data-act="quest-${kind}">Accept</button></div>`;
      }).join('');
  }
  function consumeFeed(kind) {
    if (clampInt(store.goods[kind]) < 1) { say(`No ${kind} carried.`); return false; }
    store.goods[kind] = clampInt(store.goods[kind]) - 1;
    return true;
  }

  function openCatPanel(actor, nameDraft) {
    const isAdopted = actor.adopted && section.adopted;
    const coatLabel = COATS[actor.coat].label;
    const friendship = clampInt(section.friendship[actor.id], 9);
    let html = '';
    if (isAdopted) {
      const a = section.adopted;
      const decorLabel = a.decor === 'bell' ? 'bell collar' : a.decor === 'ribbon' ? 'ribbon' : 'no collar yet';
      html += `<p><b>${esc(a.name)}</b>, your ${coatLabel} house cat · bond <b>${a.bond}/100</b> · ${decorLabel}.</p>
        <p class="muted">${esc(a.name)} lives at the Meridian Vale homestead, follows you within the village,
        sleeps curled on the porch at night, and keeps mice out of the stores — the grain sacks stay whole.</p>`;
      if (isPlainObject(store.chickens) || (Array.isArray(store.chickens) && store.chickens.length) ||
          (Number.isFinite(store.chickens) && store.chickens > 0)) {
        html += `<p class="muted">With ${esc(a.name)} on patrol the hens lose no feed to mice — a quiet saving every week.</p>`;
      }
      html += `<div>${feedButtons()}
        <button data-act="pet" ${petCd > 0 ? 'disabled' : ''}>Pet ${esc(a.name)} (bond +2${petCd > 0 ? `, wait ${Math.ceil(petCd)}s` : ''})</button></div>
        <h3>Collar & ribbon <span class="muted">(${COLLAR_PRICE} SOL each, equip free after)</span></h3><div>` +
        [['bell', 'Bell collar'], ['ribbon', 'Ribbon']].map(([id, label]) => {
          const owned = a.ownedDecor.includes(id);
          const worn = a.decor === id;
          return `<button data-act="decor-${id}" ${worn ? 'disabled' : ''}>${worn ? `Wearing: ${label}` : owned ? `Wear ${label}` : `Buy ${label} — ${COLLAR_PRICE} SOL`}</button>`;
        }).join('') + `</div>`;
      if (section.kittens.count > 0) {
        const age = Math.max(0, dayNum() - (section.kittens.bornDay || dayNum()));
        html += `<div class="card"><b>Kittens:</b> ${section.kittens.count} at the homestead, ${age} day${age === 1 ? '' : 's'} old
          ${age >= 14 ? '(grown into young cats)' : '(growing — full size at 14 days)'}.
          ${section.kittens.name ? `The bold one answers to <b>${esc(section.kittens.name)}</b>.` : ''}
          <br><input type="text" id="cp-kitten-name" maxlength="18" placeholder="Name a kitten" value="${esc(section.kittens.name || '')}">
          <button data-act="kitten-name">Save kitten name</button></div>`;
      } else {
        const days = Math.max(0, dayNum() - (a.adoptedDay || dayNum()));
        html += `<p class="muted">Kittens: none yet. A settled, well-fed house cat may raise a litter after about ten days at home (day ${days} so far) — keep ${esc(a.name)} fed.</p>`;
      }
    } else {
      html += `<p>A ${coatLabel} village cat of ${esc(actor.village.name)}, watching you from a careful distance.</p>
        <p>Friendship: <b>${'♥'.repeat(Math.min(2, friendship))}${'♡'.repeat(Math.max(0, 2 - friendship))}</b>
        (${friendship}/2 feeds to earn trust${friendship > 2 ? ', and then some' : ''}).</p>
        <div>${feedButtons()}</div>`;
      if (section.adopted) {
        html += `<p class="muted">${esc(section.adopted.name)} already holds the homestead hearth — one house cat at a time. This one still appreciates a meal.</p>`;
      } else if (friendship >= 2) {
        html += `<div class="card"><b>This cat trusts you.</b> Adoption is free — it will live at your
          Meridian Vale homestead and follow you around the village.<br>
          <div style="margin:8px 0">${NAME_SUGGESTIONS.map((n) =>
            `<button data-act="suggest" data-name="${n}" class="ghost">${n}</button>`).join('')}</div>
          <input type="text" id="cp-name" maxlength="18" placeholder="Cat's name" value="${esc(nameDraft || NAME_SUGGESTIONS[0])}">
          <button data-act="adopt">Adopt this cat</button></div>`;
      } else {
        html += `<p class="muted">Feed it ${2 - friendship} more time${2 - friendship === 1 ? '' : 's'} and it may choose your hearth.</p>`;
      }
    }
    html += questBlockHtml(actor.village);
    const title = isAdopted ? `${section.adopted.name} — house cat` : `${coatLabel[0].toUpperCase()}${coatLabel.slice(1)} cat — ${actor.village.name}`;
    openPanel(title, html, (act, el, root, close) => {
      const rerender = (draft) => openCatPanel(actor, draft);
      if (act.startsWith('feed-')) {
        const kind = act.slice(5);
        if (!consumeFeed(kind)) return;
        wakeT = 20;
        if (isAdopted) {
          section.adopted.bond = clamp(section.adopted.bond + 3, 0, 100);
          section.adopted.lastFedDay = dayNum();
          actor.pose = 'sit'; actor.speed = 0;
          say(`${section.adopted.name} eats with great ceremony. Bond ${section.adopted.bond}/100.`);
        } else {
          section.friendship[actor.id] = clampInt(section.friendship[actor.id], 9) + 1;
          actor.pose = 'sit'; actor.speed = 0; actor.mode = 'pause'; actor.timer = Math.max(actor.timer, 4);
          const p = playerPos(); faceCat(actor, p.x, p.z, 1);
          const f = section.friendship[actor.id];
          say(f >= 2 && !section.adopted
            ? 'The cat rubs against your boot. It has chosen you — adoption is open below.'
            : `The cat eats, then sits a little closer than before. Friendship ${Math.min(2, f)}/2.`, 4600);
        }
        save(); rerender(root.querySelector('#cp-name')?.value);
        return;
      }
      if (act === 'suggest') {
        const input = root.querySelector('#cp-name');
        if (input) input.value = el.getAttribute('data-name');
        return;
      }
      if (act === 'adopt') {
        if (section.adopted) return;
        const name = cleanName(root.querySelector('#cp-name')?.value, NAME_SUGGESTIONS[0]);
        section.adopted = {
          id: actor.id, name, coat: actor.coat, decor: null, ownedDecor: [],
          bond: 20, adoptedDay: dayNum(), lastFedDay: dayNum(),
        };
        claimAdoptedActor();
        gainXp(10); save();
        say(`${name} is yours. ${name} trots home to the Meridian Vale homestead yard and claims the porch.`, 6000);
        objective(`${name} lives at your homestead — pet and feed ${name} to grow the bond`, 9000);
        rerender();
        return;
      }
      if (act === 'pet') {
        if (petCd > 0 || !section.adopted) return;
        petCd = 30; wakeT = 20;
        section.adopted.bond = clamp(section.adopted.bond + 2, 0, 100);
        actor.pose = 'sit';
        say(`${section.adopted.name} leans into your hand and purrs like a small engine. Bond ${section.adopted.bond}/100.`);
        save(); rerender();
        return;
      }
      if (act.startsWith('decor-') && section.adopted) {
        const id = act.slice(6);
        if (!section.adopted.ownedDecor.includes(id)) {
          if (!spendSol(COLLAR_PRICE, id === 'bell' ? 'bell collar' : 'ribbon')) return;
          section.adopted.ownedDecor.push(id);
        }
        section.adopted.decor = id;
        section.adopted.bond = clamp(section.adopted.bond + 1, 0, 100);
        applyDecor(); save();
        say(id === 'bell'
          ? `The little bell chimes as ${section.adopted.name} shakes it, very pleased.`
          : `The ribbon sits at a jaunty angle. ${section.adopted.name} knows it looks fine.`);
        rerender();
        return;
      }
      if (act === 'kitten-name') {
        section.kittens.name = cleanName(root.querySelector('#cp-kitten-name')?.value, '');
        save();
        say(section.kittens.name ? `The bold kitten is ${section.kittens.name} now.` : 'Kitten name cleared.');
        rerender();
        return;
      }
      if (act.startsWith('quest-')) {
        if (act === 'quest-abandon') { abandonQuest(); rerender(); return; }
        acceptQuest(act.slice(6), actor.village);
        if (close) close();
      }
    });
  }

  function whitePigeonState() {
    const flock = flocks[0];
    const bird = flock.birds[0];
    const p = playerPos();
    return {
      flock, bird,
      calm: flock.mode === 'calm' && (bird.mode === 'perch' || bird.mode === 'ground'),
      dist: dist2d(p.x, p.z, bird.x, bird.z),
      eligible: dayNum() - section.lastPhotoDay >= 7,
      daysLeft: Math.max(0, 7 - (dayNum() - section.lastPhotoDay)),
    };
  }
  function openWhitePanel() {
    const w = whitePigeonState();
    const canShoot = w.calm && w.dist <= 8 && w.eligible;
    const html = `<p>Among Meridian Vale's grey plaza flock sits one bird white as fresh snow.
      The village paper pays <b class="gold">${PHOTO_PRIZE} SOL</b> for a calm photograph — once a week.</p>
      <p class="muted">${!w.eligible
        ? `This week's photograph is already sold. Try again in ${w.daysLeft} day${w.daysLeft === 1 ? '' : 's'}.`
        : !w.calm ? 'The flock is unsettled — wait for the white pigeon to perch calmly again.'
        : w.dist > 8 ? `Too far for a good frame (${Math.round(w.dist)} m). Walk gently within 8 m.`
        : 'It preens in the light, perfectly still. Now.'}</p>
      <button data-act="photo" ${canShoot ? '' : 'disabled'}>Photograph the white pigeon — ${PHOTO_PRIZE} SOL</button>`;
    openPanel('The white pigeon of Meridian Vale', html, (act, el, root, close) => {
      if (act !== 'photo') return;
      const now = whitePigeonState();
      if (!(now.calm && now.dist <= 8 && now.eligible)) { openWhitePanel(); return; }
      section.lastPhotoDay = dayNum();
      addSol(PHOTO_PRIZE); gainXp(6); save();
      say(`Click. A white wing against golden stone — the paper pays ${PHOTO_PRIZE} SOL on the spot.`, 5600);
      if (close) close();
    });
  }

  function openDovecotePanel() {
    let html = '';
    if (!section.dovecote.built) {
      const crops = clampInt(store.goods.crop);
      html += `<p>A ring of foundation stones in the homestead yard, ready for a dovecote:
        a white loft tower where homing pigeons roost, preen and carry your messages.</p>
        <p>Build cost: <b class="gold">${DOVECOTE_PRICE} SOL</b> + <b>4 crops</b> for seed stock (you carry ${crops}).</p>
        <button data-act="build" ${crops < DOVECOTE_CROPS ? 'disabled' : ''}>Build the dovecote — ${DOVECOTE_PRICE} SOL + 4 crops</button>
        ${crops < DOVECOTE_CROPS ? '<p class="muted">Harvest or buy crops first; the birds need their seed.</p>' : ''}`;
    } else {
      const owned = isPlainObject(store.safehouses) && isPlainObject(store.safehouses.owned)
        ? store.safehouses.owned : {};
      const houseDests = VILLAGES.filter((v) => v.id !== 'meridian' && owned[v.id] === true);
      const dests = houseDests.length ? houseDests : VILLAGES.filter((v) => v.id !== 'meridian');
      html += `<p>The loft hums with soft cooing. Send a homing pigeon with a tiny parcel or message —
        one flight a day; a reply letter (and a little thanks) comes back within the minute.</p>`;
      if (section.dovecote.pending) {
        html += `<p class="muted">A messenger is on the wing to ${esc(villageById(section.dovecote.pending.dest).name)}.</p>`;
      } else if (section.dovecote.lastSendDay === dayNum()) {
        html += `<p class="muted">Today's flight is done — the birds rest until tomorrow.</p>`;
      } else {
        html += `<div>${dests.map((v) =>
          `<button data-act="send" data-dest="${v.id}">Send to ${houseDests.length ? `your ${esc(v.name)} house` : `${esc(v.name)} post office`}</button>`).join('')}</div>`;
      }
    }
    openPanel(section.dovecote.built ? 'Dovecote — homing loft' : 'Dovecote plot — homestead yard', html,
      (act, el, root, close) => {
        if (act === 'build') {
          if (clampInt(store.goods.crop) < DOVECOTE_CROPS) { say('The dovecote needs 4 crops of seed stock.'); return; }
          if (!spendSol(DOVECOTE_PRICE, 'dovecote')) return;
          store.goods.crop = clampInt(store.goods.crop) - DOVECOTE_CROPS;
          section.dovecote.built = true;
          refreshDovecote(); gainXp(12); save();
          say('The dovecote rises over the yard, white drum and red roof. Pigeons inspect it within the hour.', 6000);
          openDovecotePanel();
          return;
        }
        if (act === 'send') {
          const dest = villageById(el.getAttribute('data-dest'));
          const owned = isPlainObject(store.safehouses) && isPlainObject(store.safehouses.owned)
            ? store.safehouses.owned : {};
          sendMessenger(dest, owned[dest.id] !== true);
          if (close) close();
        }
      });
  }

  function scatterSeed(flock) {
    if (clampInt(store.goods.crop) < 1) { say('No crops carried to scatter as seed.'); return false; }
    store.goods.crop = clampInt(store.goods.crop) - 1;
    flock.mode = 'gather'; flock.timer = 20;
    flock.gatherPoint = { x: flock.centre.x + 1.5, z: flock.centre.z + 1.5 };
    seedDisc.position.set(flock.gatherPoint.x, heightAt(flock.gatherPoint.x, flock.gatherPoint.z) + 0.02, flock.gatherPoint.z);
    seedDisc.visible = true;
    for (const b of flock.birds) {
      const joins = b.mode === 'ground' || b.index % 2 === 0;
      if (!joins) continue;
      const d = dist2d(b.x, b.z, flock.gatherPoint.x, flock.gatherPoint.z);
      b.mode = d > 4 ? 'fly' : 'ground';
      b.vx = 0; b.vy = 0; b.vz = 0;
    }
    save();
    say('Seed scattered. The flock converges in a rustling, pecking ring.', 4200);
    return true;
  }

  function openPlazaPanel(village) {
    const flock = flocks.find((f) => f.village.id === village.id);
    const stateText = flock.mode === 'calm' ? 'pecking and perching, unbothered'
      : flock.mode === 'gather' ? 'gathered around scattered seed'
      : 'wheeling overhead after a burst';
    let html = `<p>${PIGEONS_PER_FLOCK} pigeons keep ${esc(village.name)} plaza — currently ${stateText}.
      Walk gently and they part around your boots; gallop through and the whole flock bursts skyward.</p>
      <div><button data-act="seed" ${clampInt(store.goods.crop) < 1 ? 'disabled' : ''}>
        Scatter seed — 1 crop (have ${clampInt(store.goods.crop)})</button></div>`;
    if (village.id === 'meridian') {
      const w = whitePigeonState();
      html += `<div class="card"><b>The white pigeon</b> — a calm photograph within 8 m pays
        <span class="gold">${PHOTO_PRIZE} SOL</span>, once a week.
        ${w.eligible ? (w.calm ? 'It is perched calmly now.' : 'Wait for the flock to settle.') : `Next chance in ${w.daysLeft} day${w.daysLeft === 1 ? '' : 's'}.`}
        <br><button data-act="white">About the white pigeon</button></div>
        <div class="card"><b>Dovecote</b> — ${section.dovecote.built
          ? 'your homing loft stands in the homestead yard, south-west of the plaza.'
          : `build a homing loft in the homestead yard for ${DOVECOTE_PRICE} SOL + 4 crops.`}
        <br><button data-act="dovecote">${section.dovecote.built ? 'Send a homing pigeon' : 'Visit the dovecote plot'}</button></div>`;
    }
    html += `<p class="muted">Village cats patrol the fence and stall crates nearby — feed one twice and it may adopt you back.</p>`;
    openPanel(`${village.name} plaza pigeons`, html, (act, el, root, close) => {
      if (act === 'seed') { if (scatterSeed(flock) && close) close(); return; }
      if (act === 'white') { openWhitePanel(); return; }
      if (act === 'dovecote') { openDovecotePanel(); }
    });
  }

  // ---- behaviour step ----
  const PAUSE_POSES = ['sit', 'groom', 'loaf', 'stretch', 'stand', 'sit'];
  function stepAmbientCat(actor, dt, t, p, speed) {
    const pos = actor.group.position;
    const distPlayer = dist2d(p.x, p.z, pos.x, pos.z);
    actor.group.visible = distPlayer <= 170;
    if (!actor.group.visible) { actor.speed = 0; return; }
    if (actor.mode === 'perch') {
      actor.speed = 0;
      actor.timer -= dt;
      if (actor.timer <= 0) {
        actor.perchY = 0; actor.mode = 'pause'; actor.timer = 2;
        pos.y = heightAt(pos.x, pos.z);
      }
      poseCat(actor, dt, t);
      return;
    }
    // Scatter from a galloping rider/runner.
    if (speed > 6.5 && distPlayer < 7 && actor.mode !== 'flee') {
      const away = Math.atan2(pos.x - p.x, pos.z - p.z) + (Math.random() - 0.5) * 0.8;
      let tx = pos.x + Math.sin(away) * 11, tz = pos.z + Math.cos(away) * 11;
      const dc = dist2d(tx, tz, actor.village.x, actor.village.z);
      if (dc > 32) { tx = actor.village.x + (tx - actor.village.x) / dc * 32; tz = actor.village.z + (tz - actor.village.z) / dc * 32; }
      actor.tx = tx; actor.tz = tz; actor.mode = 'flee'; actor.timer = 1.4;
    }
    if (actor.mode === 'flee') {
      actor.timer -= dt;
      if (moveCatToward(actor, actor.tx, actor.tz, 4.6, dt, 0.3) || actor.timer <= 0) {
        actor.mode = 'pause'; actor.pose = 'stand'; actor.timer = 2.5; actor.speed = 0;
        faceCat(actor, p.x, p.z, 1);
      }
    } else if (actor.mode === 'wander') {
      if (moveCatToward(actor, actor.tx, actor.tz, 1.15, dt, 0.4)) {
        actor.mode = 'pause'; actor.speed = 0;
        actor.pose = PAUSE_POSES[Math.floor(Math.random() * PAUSE_POSES.length)];
        actor.timer = 3 + Math.random() * 5;
      }
    } else {  // pause: sit / groom / loaf / stretch by the fence, stall or porch
      actor.speed = 0;
      actor.timer -= dt;
      if (distPlayer < 4.5) faceCat(actor, p.x, p.z, dt);
      if (actor.timer <= 0) {
        const ang = Math.random() * Math.PI * 2, rad = 4 + Math.random() * 26;
        actor.tx = actor.village.x + Math.sin(ang) * rad;
        actor.tz = actor.village.z + Math.cos(ang) * rad;
        actor.mode = 'wander';
      }
    }
    poseCat(actor, dt, t);
  }

  const STANDOFF_LINES = [
    'Cat and dog lock eyes across the yard. Neither blinks. The bell gives one tiny, traitorous chime.',
    'A standoff: arched back, wagging tail, two professionals pretending this is a duel.',
    'The dog sits. The cat sits higher. Honour is satisfied on both sides.',
  ];
  let standoffIdx = 0;
  function stepAdopted(dt, t, p) {
    const actor = adoptedActor;
    if (!actor || !section.adopted) return;
    const pos = actor.group.position;
    actor.group.visible = dist2d(p.x, p.z, pos.x, pos.z) <= 220 ||
      dist2d(p.x, p.z, HOUSE.x, HOUSE.z) <= 220;
    // Dog–cat standoff in the yard (dog position is not exposed via ctx, so
    // this is a throttled yard scene while your dog is tamed).
    if (freezeT <= 0 && standoffCd <= 0 && partnerTamed('dog') && !isNight() &&
        dist2d(pos.x, pos.z, HOUSE.x, HOUSE.z) < 26 &&
        dist2d(p.x, p.z, HOUSE.x, HOUSE.z) < 34) {
      freezeT = 3; standoffCd = 110;
      say(STANDOFF_LINES[standoffIdx++ % STANDOFF_LINES.length], 4800);
    }
    if (freezeT > 0) {
      freezeT -= dt; actor.speed = 0; actor.pose = 'freeze';
      faceCat(actor, HOUSE.x + 8, HOUSE.z + 6, dt);
      poseCat(actor, dt, t);
      return;
    }
    if (isNight() && wakeT <= 0) {
      if (moveCatToward(actor, CAT_SLEEP.x, CAT_SLEEP.z, 2.2, dt, 0.35)) {
        actor.speed = 0; actor.pose = 'sleep';
        actor.heading = angleLerp(actor.heading, 2.2, dt * 3);
        actor.group.rotation.y = actor.heading;
      }
      poseCat(actor, dt, t);
      return;
    }
    const playerHomeDist = dist2d(p.x, p.z, HOUSE.x, HOUSE.z);
    if (playerHomeDist <= 90) {
      const h = Number.isFinite(state.heading) ? state.heading : 0;
      const tx = p.x - Math.sin(h) * 1.9 + Math.cos(h) * 0.9;
      const tz = p.z - Math.cos(h) * 1.9 - Math.sin(h) * 0.9;
      const d = dist2d(pos.x, pos.z, p.x, p.z);
      if (d > 75) {  // cat shortcut through the gardens, as cats do
        pos.x = CAT_HOME.x; pos.z = CAT_HOME.z; pos.y = heightAt(pos.x, pos.z);
      } else if (d > 2.3) {
        moveCatToward(actor, tx, tz, clamp(d * 0.85, 1.7, 5.4), dt, 0.5);
      } else {
        actor.speed = 0;
        actor.timer -= dt;
        if (actor.timer <= 0) {
          actor.pose = Math.random() < 0.6 ? 'sit' : 'groom';
          actor.timer = 4 + Math.random() * 4;
        }
        faceCat(actor, p.x, p.z, dt);
      }
    } else {
      // Player away: patrol the homestead yard, mice beware.
      actor.timer -= dt;
      if (actor.mode !== 'wander' && actor.timer <= 0) {
        const ang = Math.random() * Math.PI * 2, rad = 2 + Math.random() * 7;
        actor.tx = CAT_HOME.x + Math.sin(ang) * rad;
        actor.tz = CAT_HOME.z + Math.cos(ang) * rad;
        actor.mode = 'wander';
      }
      if (actor.mode === 'wander') {
        if (moveCatToward(actor, actor.tx, actor.tz, 1.3, dt, 0.4)) {
          actor.mode = 'pause'; actor.speed = 0;
          actor.pose = PAUSE_POSES[Math.floor(Math.random() * PAUSE_POSES.length)];
          actor.timer = 3 + Math.random() * 5;
        }
      } else {
        actor.speed = 0;
      }
    }
    poseCat(actor, dt, t);
    // Mice / chicken-feed flavour near home (reads store.chickens, never writes it).
    if (flavourCd <= 0 && dist2d(p.x, p.z, HOUSE.x, HOUSE.z) < 26) {
      flavourCd = 85;
      const hasChickens = isPlainObject(store.chickens) ||
        (Array.isArray(store.chickens) && store.chickens.length > 0) ||
        (Number.isFinite(store.chickens) && store.chickens > 0);
      say(hasChickens
        ? `${section.adopted.name} patrols the hen run — not a mouse dares the feed sacks now.`
        : `${section.adopted.name} leaves a very smug look by the grain sacks. No mice in this house.`, 4600);
    }
    // Kittens after ten settled, fed days.
    if (kittenCheckCd <= 0) {
      kittenCheckCd = 5;
      if (section.kittens.count === 0 &&
          dayNum() - (section.adopted.adoptedDay || dayNum()) >= 10 &&
          (section.adopted.lastFedDay || 0) >= dayNum() - 2) {
        section.kittens.count = (section.adopted.adoptedDay % 2 === 0) ? 2 : 1;
        section.kittens.bornDay = dayNum();
        refreshKittens(); save();
        say(`Soft mewing from the porch basket — ${section.adopted.name} has ${section.kittens.count} kitten${section.kittens.count === 1 ? '' : 's'}! They will grow over the next two weeks.`, 6400);
      }
      refreshKittens();  // growth scale follows the calendar
    }
  }

  function stepKittens(dt, t, p) {
    for (const actor of kittenActors) {
      const pos = actor.group.position;
      actor.group.visible = dist2d(p.x, p.z, pos.x, pos.z) <= 170;
      if (!actor.group.visible) continue;
      if (isNight()) {
        if (moveCatToward(actor, CAT_SLEEP.x + 0.8, CAT_SLEEP.z + 0.5, 1.4, dt, 0.5)) {
          actor.speed = 0; actor.pose = 'sleep';
        }
      } else {
        actor.timer -= dt;
        if (actor.mode !== 'wander' && actor.timer <= 0) {
          const ang = Math.random() * Math.PI * 2, rad = Math.random() * 5;
          actor.tx = CAT_HOME.x + Math.sin(ang) * rad;
          actor.tz = CAT_HOME.z + Math.cos(ang) * rad;
          actor.mode = 'wander';
        }
        if (actor.mode === 'wander') {
          if (moveCatToward(actor, actor.tx, actor.tz, 1.5, dt, 0.35)) {
            actor.mode = 'pause'; actor.speed = 0;
            actor.pose = Math.random() < 0.5 ? 'loaf' : 'stretch';
            actor.timer = 2.5 + Math.random() * 4;
          }
        } else actor.speed = 0;
      }
      poseCat(actor, dt, t);
    }
  }

  function stepQuest(dt, t, p) {
    const q = section.quest;
    if (marker.visible && q) {
      marker.position.y = heightAt(q.x, q.z) + q.yOff + 2.4 + Math.sin(t * 2.4) * 0.25;
      marker.rotation.y += dt * 1.6;
    }
    if (questDescendT > 0) {
      questDescendT -= dt;
      questCat.perchY = Math.max(0, questCat.perchY - dt * 3.0);
      const pos = questCat.group.position;
      pos.y = heightAt(pos.x, pos.z) + questCat.perchY;
      if (questCat.perchY <= 0) {
        questCat.pose = 'sit';
        faceCat(questCat, p.x, p.z, dt);
      }
      poseCat(questCat, dt, t);
      if (questDescendT <= 0) {
        questCat.group.visible = false; questCat.perchY = 0;
        rescueTree.visible = false;
      }
      return;
    }
    if (!q) return;
    if (q.kind === 'roof' || q.kind === 'tree') {
      questCat.speed = 0; questCat.pose = 'sit';
      if (dist2d(p.x, p.z, q.x, q.z) < 18) faceCat(questCat, p.x, p.z, dt);
      poseCat(questCat, dt, t);
    } else if (q.kind === 'deliver') {
      const h = Number.isFinite(state.heading) ? state.heading : 0;
      const bx = p.x - Math.sin(h) * 0.85 + Math.cos(h) * 0.6;
      const bz = p.z - Math.cos(h) * 0.85 - Math.sin(h) * 0.6;
      basket.position.set(bx, heightAt(bx, bz) + 0.62 + Math.sin(t * 5.2) * 0.045, bz);
      basket.rotation.y = h;
      basketKitten.group.rotation.y = Math.sin(t * 0.9) * 0.5;
      if (dist2d(p.x, p.z, q.x, q.z) <= 5) completeQuest();
    }
  }

  function settleTarget(flock, b) {
    if (b.slot) return { x: b.slot.x, y: b.slot.y, z: b.slot.z, mode: 'perch' };
    return { x: b.homeX, y: heightAt(b.homeX, b.homeZ) + 0.16, z: b.homeZ, mode: 'ground' };
  }
  function stepFlock(dt, t, p, speed) {
    const nearest = nearestVillage(p.x, p.z);
    const flock = flocks.find((f) => f.village.id === nearest.id);
    const inRange = dist2d(p.x, p.z, flock.centre.x, flock.centre.z) <= 260;
    if (activeFlock !== (inRange ? flock : null)) {
      if (activeFlock) setFlockVisible(activeFlock, false);
      activeFlock = inRange ? flock : null;
      if (activeFlock) setFlockVisible(activeFlock, true);
      if (!activeFlock) seedDisc.visible = false;
    }
    if (!activeFlock) return;
    const f = activeFlock;
    f.cooldown = Math.max(0, f.cooldown - dt);
    const centreDist = dist2d(p.x, p.z, f.centre.x, f.centre.z);
    if ((f.mode === 'calm' || f.mode === 'gather') && f.cooldown <= 0) {
      if (speed > 7 && centreDist < 9) burstFlock(f, 'player');
      else if (partnerTamed('eagle') && eagleBurstCd <= 0 && centreDist < 16 && speed > 2.5) {
        eagleBurstCd = 85;
        burstFlock(f, 'eagle');
      }
    }
    if (f.mode === 'burst' || f.mode === 'circle') {
      f.timer -= dt;
      for (const b of f.birds) {
        b.circleA += dt * (9.5 / b.circleR);
        const tx = f.centre.x + Math.sin(b.circleA) * b.circleR;
        const tz = f.centre.z + Math.cos(b.circleA) * b.circleR;
        const ty = f.centreY + b.circleH + Math.sin(t * 1.3 + b.phase) * 0.9;
        flyBirdToward(b, tx, ty, tz, dt, f.mode === 'burst' ? 10.5 : 9.5, 2.2);
      }
      if (f.timer <= 0) {
        if (f.mode === 'burst') { f.mode = 'circle'; f.timer = 6 + Math.random() * 4; }
        else { f.mode = 'settle'; f.timer = 7; }
      }
    } else if (f.mode === 'settle') {
      f.timer -= dt;
      let allDown = true;
      for (const b of f.birds) {
        if (b.mode !== 'fly') continue;
        const target = settleTarget(f, b);
        const d = flyBirdToward(b, target.x, target.y, target.z, dt, 7.5, 3.2);
        if (d < 0.55 || f.timer <= 0) {
          b.x = target.x; b.y = target.y; b.z = target.z;
          b.mode = target.mode; b.vx = b.vy = b.vz = 0; b.pitch = 0; b.bank = 0;
          if (b.slot) b.heading = b.slot.heading;
          b.timer = 1 + Math.random() * 3;
        } else allDown = false;
      }
      if (allDown || f.timer <= 0) { f.mode = 'calm'; f.cooldown = Math.max(f.cooldown, 6); }
    } else if (f.mode === 'gather') {
      f.timer -= dt;
      for (const b of f.birds) {
        if (b.mode === 'perch') { b.pitch = Math.sin(t * 1.4 + b.phase) * 0.05; continue; }
        const ring = 0.65 + (b.index % 5) * 0.42;
        const tx = f.gatherPoint.x + Math.sin(b.seedA) * ring;
        const tz = f.gatherPoint.z + Math.cos(b.seedA) * ring;
        const ty = heightAt(tx, tz) + 0.16;
        if (b.mode === 'fly') {
          if (flyBirdToward(b, tx, ty, tz, dt, 6.5, 3.4) < 0.5) {
            b.mode = 'ground'; b.x = tx; b.y = ty; b.z = tz; b.pitch = 0; b.bank = 0;
          }
        } else {
          const d = dist2d(b.x, b.z, tx, tz);
          if (d > 0.25) {
            b.heading = angleLerp(b.heading, Math.atan2(tx - b.x, tz - b.z), dt * 7);
            b.x += Math.sin(b.heading) * Math.min(d, 0.85 * dt);
            b.z += Math.cos(b.heading) * Math.min(d, 0.85 * dt);
            b.y = heightAt(b.x, b.z) + 0.16;
            b.peckT = 0;
          } else {
            b.heading = angleLerp(b.heading, Math.atan2(f.gatherPoint.x - b.x, f.gatherPoint.z - b.z), dt * 5);
            b.peckT = (b.peckT + dt) % 1.1;
          }
        }
      }
      if (f.timer <= 0) { f.mode = 'settle'; f.timer = 7; seedDisc.visible = false;
        for (const b of f.birds) if (b.mode === 'ground' && !b.slot) { /* stays ground */ }
        for (const b of f.birds) if (b.mode === 'ground' && b.slot) b.mode = 'fly';
      }
    } else {  // calm: peck, wander, perch rows
      for (const b of f.birds) {
        if (b.mode === 'perch') {
          b.pitch = Math.sin(t * 1.2 + b.phase) * 0.06;
          b.heading = (b.slot ? b.slot.heading : b.heading) + Math.sin(t * 0.35 + b.phase) * 0.22;
          b.bank = 0;
          continue;
        }
        if (b.mode !== 'ground') { b.mode = 'ground'; }
        b.timer -= dt;
        const d = dist2d(b.x, b.z, b.tx, b.tz);
        if (d > 0.3 && b.timer > 0) {
          b.heading = angleLerp(b.heading, Math.atan2(b.tx - b.x, b.tz - b.z), dt * 6);
          const hop = 0.55 + Math.max(0, Math.sin(t * 7 + b.phase)) * 0.25;
          b.x += Math.sin(b.heading) * Math.min(d, hop * dt);
          b.z += Math.cos(b.heading) * Math.min(d, hop * dt);
          b.y = heightAt(b.x, b.z) + 0.16 + Math.max(0, Math.sin(t * 7 + b.phase)) * 0.02;
          b.peckT = 0; b.pitch = 0.08;
        } else {
          b.y = heightAt(b.x, b.z) + 0.16;
          b.pitch = 0;
          b.peckT = (b.peckT + dt) % (1.4 + (b.index % 3) * 0.5);
          if (b.timer <= 0) {
            const ang = Math.random() * Math.PI * 2, rad = 1 + Math.random() * 6.5;
            b.tx = f.centre.x + Math.sin(ang) * rad;
            b.tz = f.centre.z + Math.cos(ang) * rad;
            b.timer = 2.5 + Math.random() * 4;
          }
        }
      }
    }
    writeFlockMatrices(f, t);
  }

  function stepMessenger(dt, t) {
    if (messengerT >= 0 && messengerDest) {
      messengerT += dt;
      const duration = 14;
      const prog = clamp(messengerT / duration, 0, 1);
      const dx = messengerDest.x - DOVECOTE.x, dz = messengerDest.z - DOVECOTE.z;
      const dist = Math.min(Math.hypot(dx, dz), 320);
      const len = Math.hypot(dx, dz) || 1;
      const ease = prog * prog * (3 - 2 * prog);
      const x = DOVECOTE.x + (dx / len) * dist * ease + Math.sin(prog * 9) * 3 * (1 - prog);
      const z = DOVECOTE.z + (dz / len) * dist * ease + Math.cos(prog * 9) * 3 * (1 - prog);
      const y = doveGy + 6.2 + Math.sin(prog * Math.PI) * 30;
      messenger.group.position.set(x, y, z);
      messenger.group.rotation.y = Math.atan2(dx, dz);
      const flap = Math.sin(t * 16) * 0.85;
      messenger.wings[0].rotation.z = -flap;
      messenger.wings[1].rotation.z = flap;
      if (prog >= 1) { messengerT = -1; messenger.group.visible = false; }
    }
    const pending = section.dovecote.pending;
    if (pending && ((pendingReadyElapsed > 0 && elapsed >= pendingReadyElapsed) ||
        absMinutes() >= pending.etaAbsMin)) {
      deliverMessenger();
    }
  }

  function step(dt) {
    dt = clamp(Number(dt) || 0, 0, 0.05);
    if (dt <= 0) return;
    elapsed += dt;
    const t = elapsed;
    petCd = Math.max(0, petCd - dt);
    standoffCd = Math.max(0, standoffCd - dt);
    flavourCd = Math.max(0, flavourCd - dt);
    eagleBurstCd = Math.max(0, eagleBurstCd - dt);
    kittenCheckCd = Math.max(0, kittenCheckCd - dt);
    burstSayCd = Math.max(0, burstSayCd - dt);
    wakeT = Math.max(0, wakeT - dt);
    const p = playerPos();
    const speed = playerSpeed();
    for (const actor of cats) {
      if (actor.adopted) continue;
      stepAmbientCat(actor, dt, t, p, speed);
    }
    stepAdopted(dt, t, p);
    stepKittens(dt, t, p);
    stepQuest(dt, t, p);
    stepFlock(dt, t, p, speed);
    stepMessenger(dt, t);
    for (const perch of dovePerchers) {
      perch.group.rotation.y += Math.sin(t * 0.8 + perch.group.position.x) * dt * 0.12;
    }
  }

  // ---- contract: interact / key / stage / debug ----
  function interact() {
    if (ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) return null;
    const p = playerPos();
    const cands = [];
    const q = section.quest;
    if (q && (q.kind === 'roof' || q.kind === 'tree')) {
      const d = dist2d(p.x, p.z, q.x, q.z);
      if (d <= 6.5) cands.push({
        dist: d, label: `E — Coax the cat down (${q.reward} SOL)`,
        action: () => completeQuest(),
      });
    }
    for (const actor of cats) {
      const pos = actor.group.position;
      const d = dist2d(p.x, p.z, pos.x, pos.z);
      if (d > 3.5) continue;
      if (actor.adopted && section.adopted) {
        cands.push({
          dist: d, label: `E — ${section.adopted.name} · pet, feed, collar (bond ${section.adopted.bond}/100)`,
          action: () => openCatPanel(actor),
        });
      } else if (!actor.adopted) {
        const f = clampInt(section.friendship[actor.id], 9);
        cands.push({
          dist: d,
          label: section.adopted
            ? `E — ${COATS[actor.coat].label} cat · feed & cat quests`
            : `E — ${COATS[actor.coat].label} cat · feed & befriend (${Math.min(2, f)}/2)`,
          action: () => openCatPanel(actor),
        });
      }
    }
    const w = whitePigeonState();
    if (w.calm && w.dist <= 8) {
      cands.push({
        dist: Math.max(1.2, w.dist),
        label: w.eligible
          ? `E — Photograph the white pigeon (${PHOTO_PRIZE} SOL)`
          : 'E — The white pigeon (this week\'s photo is sold)',
        action: () => openWhitePanel(),
      });
    }
    for (const village of VILLAGES) {
      const sign = plazaProps[village.id].signpost;
      const d = dist2d(p.x, p.z, sign.x, sign.z);
      if (d <= 4.2) cands.push({
        dist: d, label: `E — ${village.name} plaza pigeons · scatter seed`,
        action: () => openPlazaPanel(village),
      });
    }
    const doveDist = dist2d(p.x, p.z, DOVECOTE.x, DOVECOTE.z);
    if (doveDist <= 4.8) cands.push({
      dist: doveDist,
      label: section.dovecote.built
        ? 'E — Dovecote · send a homing pigeon'
        : `E — Dovecote plot · build for ${DOVECOTE_PRICE} SOL + 4 crops`,
      action: () => openDovecotePanel(),
    });
    cands.sort((a, b) => a.dist - b.dist);
    return cands[0] || null;
  }

  function stage(name) {
    if (name !== 'plaza') return null;
    // Golden-hour Meridian plaza: flock mid-burst circling, cats on the
    // fence rail and stall crates, player centre. Ephemeral — no store
    // writes, no panel, no save.
    try { ctx.setPhase && ctx.setPhase(2); } catch (e) { /* phase optional */ }
    const flock = flocks[0];
    for (const f of flocks) setFlockVisible(f, f === flock);
    activeFlock = flock;
    seedDisc.visible = false;
    flock.mode = 'circle'; flock.timer = 9; flock.cooldown = 14;
    flock.birds.forEach((b, i) => {
      const a = (i / flock.birds.length) * Math.PI * 2 + b.phase * 0.12;
      b.mode = 'fly'; b.circleA = a;
      b.x = flock.centre.x + Math.sin(a) * b.circleR;
      b.z = flock.centre.z + Math.cos(a) * b.circleR;
      b.y = flock.centreY + b.circleH + (i % 4) * 0.7;
      b.heading = Math.atan2(Math.cos(a), -Math.sin(a));
      b.vx = Math.cos(a) * 9.5; b.vz = -Math.sin(a) * 9.5; b.vy = 0;
      b.pitch = -0.06; b.bank = 0.45;
    });
    writeFlockMatrices(flock, elapsed);
    const props = plazaProps.meridian;
    const pool = cats.filter((c) => c.village.id === 'meridian' && !c.adopted);
    const placePerch = (actor, spot, pose) => {
      if (!actor) return;
      actor.mode = 'perch'; actor.pose = pose; actor.speed = 0; actor.timer = 45;
      actor.perchY = spot.yOff;
      actor.group.position.set(spot.x, heightAt(spot.x, spot.z) + spot.yOff, spot.z);
      actor.heading = Math.atan2(150 - spot.x, 66 - spot.z);
      actor.group.rotation.y = actor.heading;
      actor.group.visible = true;
      poseCat(actor, 0.5, elapsed);
    };
    placePerch(pool[0], props.fenceTop, 'sit');
    placePerch(pool[1], props.crateTop, 'loaf');
    if (pool[2]) {
      pool[2].mode = 'pause'; pool[2].pose = 'sit'; pool[2].speed = 0; pool[2].timer = 45;
      pool[2].perchY = 0;
      pool[2].group.position.set(146.8, heightAt(146.8, 68.5), 68.5);
      pool[2].heading = Math.atan2(150 - 146.8, 72 - 68.5);
      pool[2].group.rotation.y = pool[2].heading;
      pool[2].group.visible = true;
      poseCat(pool[2], 0.5, elapsed);
    }
    if (adoptedActor) {
      adoptedActor.mode = 'pause'; adoptedActor.pose = 'sit'; adoptedActor.speed = 0;
      adoptedActor.group.position.set(153.2, heightAt(153.2, 68.8), 68.8);
      adoptedActor.heading = Math.atan2(150 - 153.2, 72 - 68.8);
      adoptedActor.group.rotation.y = adoptedActor.heading;
      adoptedActor.group.visible = true;
      poseCat(adoptedActor, 0.5, elapsed);
    }
    return {
      pos: [150, 72], heading: Math.PI,
      camYaw: Math.PI * 2 - 0.5, camPitch: 0.16, camDist: 15,
      phase: 2,
      objective: 'Plaza pigeons — walk gently, or scatter seed',
    };
  }

  const debug = {
    get cats() { return cats.filter((c) => !c.adopted).length; },
    get totalCats() { return cats.length; },
    get pigeons() { return flocks.reduce((n, f) => n + f.birds.length, 0); },
    adopted: () => (section.adopted ? { ...section.adopted } : null),
    burst: () => {
      const p = playerPos();
      const nearest = nearestVillage(p.x, p.z);
      const flock = (activeFlock && activeFlock.village.id === nearest.id)
        ? activeFlock : flocks.find((f) => f.village.id === nearest.id);
      setFlockVisible(flock, true);
      activeFlock = flock;
      flock.cooldown = 0;
      if (flock.mode === 'burst' || flock.mode === 'circle') { flock.mode = 'calm'; }
      const ok = burstFlock(flock, 'debug');
      writeFlockMatrices(flock, elapsed);
      return ok ? flock.village.id : null;
    },
    get flock() {
      return activeFlock
        ? { village: activeFlock.village.id, mode: activeFlock.mode, birds: activeFlock.birds.length }
        : null;
    },
    get quest() { return section.quest ? { ...section.quest } : null; },
    get kittens() { return { ...section.kittens }; },
    get dovecote() { return { built: section.dovecote.built, pending: Boolean(section.dovecote.pending) }; },
    whitePigeon: () => {
      const w = whitePigeonState();
      return { calm: w.calm, dist: Math.round(w.dist * 10) / 10, eligible: w.eligible, daysLeft: w.daysLeft };
    },
    friendship: () => ({ ...section.friendship }),
  };

  return {
    group, step, interact,
    key: () => false,
    moveOverride: () => false,
    stage, debug,
  };
}
