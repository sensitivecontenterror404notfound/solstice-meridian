// SOLSTICE MERIDIAN — village restaurants & dining: one eatery per
// village (tavern terrace, farm kitchen, ranch grill, fish restaurant,
// lodge hall), each with dining tables, a named cook, a menu board,
// lanterns/string lights, a specialty prop, and partner feeding
// stations (horse trough, dog bowl, eagle perch) outside.
//
// Contract: createRestaurants(ctx) ->
//   {group, step, interact, key, moveOverride, stage, debug}
// Ordering closes the panel, seats the player at a table (pose 'sit')
// with a plate/mug prop for a few seconds, pays via spendSol first,
// then applies HP/stamina (capped 100) and any buff. Buffs are real
// module timers mirrored into store.restaurants.buffs as remaining
// minutes (approx) and published on state for other systems:
//   state.coldResistUntil / trackingUntil / courageUntil /
//   focusUntil / swayUntil  (elapsed-seconds timestamps),
//   stamina-regen is applied directly in step(), and focus drinks
//   also top up state.buff (the existing speed-buff seconds field).
// Beer ("Harvester Ale") is fictional, limited to 3 per daypart
// (morning/afternoon/evening); a 4th is refused with humour. Three
// ales set state.swayUntil: step() drains a little stamina and posts
// an objective note — it deliberately does NOT move the camera or
// fight the player's heading/controls.
// Takeaway rations (store.restaurants.rations) are eaten from the
// restaurant panel (+20 HP / +30 stamina); ingredient packs add
// +1 meat +1 crop to store.goods for tent cooking. No hotkey is
// claimed (F is tent stew in main). stage('dining') frames the
// Meridian terrace at dusk, ephemeral, never persisted.
// Original code. English UI. Local build only.
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './worldHeightfield.js';

const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clampInt = (v, max = 99999) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
};
const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const finiteOr = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

const RATION_PRICE = 14;      // takeaway ration, +20 HP / +30 stamina
const PACK_PRICE = 18;        // ingredient pack: +1 meat, +1 crop
const FEED_PRICE = 6;         // partner feeding, or 1 treats instead
const BEER_LIMIT = 3;         // ales per daypart

// Menu item: {name, price SOL, hp, stamina, kind, buff, buffSec, buffText}
// Hearty meals restore HP+stamina, soups/salads stamina mainly,
// grilled meat/fish HP mainly. buff kinds: regen | cold | tracking |
// courage | focus (see header for how each is implemented).
const STANDARD_MENU = [
  { name: 'Trail Soup', price: 7, hp: 8, stamina: 35, kind: 'soup',
    buff: 'regen', buffSec: 180, buffText: 'Stamina regen 3 min' },
  { name: 'Garden Salad', price: 6, hp: 5, stamina: 30, kind: 'salad',
    buff: 'focus', buffSec: 240, buffText: 'Focus (speed buff) 4 min' },
  { name: 'Grilled Meat Plate', price: 12, hp: 35, stamina: 15, kind: 'grill',
    buff: 'courage', buffSec: 180, buffText: 'Courage 3 min' },
  { name: 'Grilled Fish Plate', price: 12, hp: 32, stamina: 18, kind: 'grill',
    buff: 'regen', buffSec: 180, buffText: 'Stamina regen 3 min' },
  { name: 'Hearth Coffee', price: 3, hp: 0, stamina: 25, kind: 'drink',
    buff: 'focus', buffSec: 240, buffText: 'Focus (speed buff) 4 min' },
  { name: 'Mint Tea', price: 2, hp: 2, stamina: 20, kind: 'drink',
    buff: 'cold', buffSec: 300, buffText: 'Cold resistance 5 min' },
  { name: 'Berry Juice', price: 4, hp: 8, stamina: 22, kind: 'drink',
    buff: 'regen', buffSec: 120, buffText: 'Stamina regen 2 min' },
  { name: 'Warm Milk', price: 3, hp: 10, stamina: 15, kind: 'drink',
    buff: 'cold', buffSec: 240, buffText: 'Cold resistance 4 min' },
  { name: 'Harvester Ale', price: 3, hp: 0, stamina: 12, kind: 'beer',
    buff: 'courage', buffSec: 240, buffText: 'Courage 4 min (max 3 per daypart)' },
];

// One eatery per village. Positions avoid notice boards (meridian
// 161,113 / amberfield -260,-184 / buffalo 434,-216 / riverlight
// -230,490 / pinewatch 620,616), the Meridian poker tables
// (190,30)/(176,28), and the Buffalo corrals (x388-452, z-284..-236).
// Amberfield sits at (-232,-148) rather than the farm-kitchen offset
// (-236,-162) because the Amberfield cottage already stands there.
const DEFS = [
  { id: 'meridian', village: 'Meridian Vale', name: 'Harvester Flagon Dining',
    x: 196, z: 44, cx: 150, cz: 60, accent: 0xc9a227, prop: 'barrels',
    cook: 'Marla the Cook', coat: 0x7a2e35, hat: 0xf3e5c3,
    greeting: 'Marla: "Terrace seats are warm, courier. Roast is fresh, rumours are fresher."',
    menu: [
      { name: 'Roast Platter of the Vale', price: 18, hp: 55, stamina: 40, kind: 'hearty',
        buff: 'courage', buffSec: 300, buffText: 'Courage 5 min' },
      { name: 'Flagon Beef Stew', price: 15, hp: 40, stamina: 35, kind: 'hearty',
        buff: 'cold', buffSec: 300, buffText: 'Cold resistance 5 min' },
      { name: 'Sparkling Orchard Juice', price: 4, hp: 10, stamina: 28, kind: 'drink',
        buff: 'focus', buffSec: 240, buffText: 'Focus (speed buff) 4 min' },
    ] },
  { id: 'amberfield', village: 'Amberfield', name: 'Amberfield Farm Kitchen',
    x: -232, z: -148, cx: -260, cz: -180, accent: 0xe8a83c, prop: 'produce',
    cook: 'Bram the Farmer-Cook', coat: 0x8a9a5b, hat: 0xd8b078,
    greeting: 'Bram: "Everything on the plate grew within sight of this table. Sit, eat."',
    menu: [
      { name: 'Harvest Grain Bowl', price: 14, hp: 30, stamina: 55, kind: 'hearty',
        buff: 'regen', buffSec: 300, buffText: 'Stamina regen 5 min' },
      { name: 'Amberfield Crop Pie', price: 13, hp: 38, stamina: 40, kind: 'hearty',
        buff: 'cold', buffSec: 240, buffText: 'Cold resistance 4 min' },
      { name: 'Sunrise Farm Breakfast', price: 17, hp: 45, stamina: 60, kind: 'hearty',
        buff: 'focus', buffSec: 300, buffText: 'Focus (speed buff) 5 min' },
    ] },
  { id: 'buffalo', village: 'Buffalo Bend', name: 'Buffalo Bend Ranch Grill',
    x: 420, z: -222, cx: 420, cz: -260, accent: 0xc65a35, prop: 'grill',
    cook: 'Rosa the Grillmaster', coat: 0xa63a2e, hat: 0x4a3018,
    greeting: 'Rosa: "Smoke means supper, courier. Ribs off the grill in two minutes."',
    menu: [
      { name: 'Buffalo Bend Grill Feast', price: 18, hp: 65, stamina: 35, kind: 'hearty',
        buff: 'courage', buffSec: 360, buffText: 'Courage 6 min' },
      { name: 'Smoked Ranch Ribs', price: 16, hp: 50, stamina: 25, kind: 'grill',
        buff: 'regen', buffSec: 240, buffText: 'Stamina regen 4 min' },
      { name: 'Charred Corn & Beans', price: 11, hp: 20, stamina: 45, kind: 'hearty',
        buff: 'focus', buffSec: 240, buffText: 'Focus (speed buff) 4 min' },
    ] },
  { id: 'riverlight', village: 'Riverlight', name: 'Riverlight Fish Restaurant',
    x: -208, z: 484, cx: -230, cz: 500, accent: 0x2e8f86, prop: 'fishcrates',
    cook: 'Sef the Fisher-Cook', coat: 0x1f5c6b, hat: 0x2e8f86,
    greeting: 'Sef: "Catch came off the dock an hour ago. Soup sharpens the eyes, they say."',
    menu: [
      { name: 'Riverlight Grilled Catch', price: 18, hp: 55, stamina: 35, kind: 'grill',
        buff: 'regen', buffSec: 300, buffText: 'Stamina regen 5 min' },
      { name: 'Dockside Fish Soup', price: 12, hp: 25, stamina: 45, kind: 'soup',
        buff: 'tracking', buffSec: 300, buffText: 'Tracking (sharp eyes) 5 min' },
      { name: 'Lemon Herb Trout', price: 15, hp: 45, stamina: 30, kind: 'grill',
        buff: 'focus', buffSec: 300, buffText: 'Focus (speed buff) 5 min' },
    ] },
  { id: 'pinewatch', village: 'Pinewatch', name: 'Pinewatch Lodge Hall',
    x: 596, z: 640, cx: 620, cz: 620, accent: 0x3f7a4d, prop: 'fireplace',
    cook: 'Ingrid the Lodge Keeper', coat: 0x3f5a3a, hat: 0x6e4a2a,
    greeting: 'Ingrid: "Fire is lit and the stew is forest-deep. Warm yourself, courier."',
    menu: [
      { name: 'Pinewatch Forest Stew', price: 17, hp: 48, stamina: 40, kind: 'hearty',
        buff: 'tracking', buffSec: 360, buffText: 'Tracking (sharp eyes) 6 min' },
      { name: 'Lodge Venison Roast', price: 18, hp: 60, stamina: 35, kind: 'hearty',
        buff: 'cold', buffSec: 360, buffText: 'Cold resistance 6 min' },
      { name: 'Pine Nut & Mushroom Skillet', price: 14, hp: 35, stamina: 45, kind: 'hearty',
        buff: 'regen', buffSec: 300, buffText: 'Stamina regen 5 min' },
    ] },
];
for (const d of DEFS) d.fullMenu = [...d.menu, ...STANDARD_MENU];

// Legend clues as stated in-world (rotation in the panel footer).
const RUMOURS = [
  'Rumour: "In December, lights circle the highest summit — three visitors, three fates, say the old guides."',
  'Rumour: "October woods hide something tall and shy. Feed it secrets or face it — the forest remembers either way."',
  'Rumour: "In the rainy month, the river-mouth swamp wakes: a giant anaconda and a giant crocodile, never on the same night."',
  'Rumour: "A white stag crosses the dawn meadows. Hunters who follow it come home quieter — and richer in stories."',
  'Rumour: "Sun Stones hum near the heliostats at solstice. Collectors pay well, if the stones let you leave."',
  'Rumour: "Sheriff posts and notice boards have work — press N and read before you ride."',
];

export function createRestaurants(ctx) {
  const store = ctx.store || (ctx.store = {});
  const state = ctx.state || {};
  const calendar = ctx.calendar || {};
  const say = typeof ctx.say === 'function' ? ctx.say : () => {};
  if (!isPlainObject(store.goods)) store.goods = {};
  for (const k of ['meat', 'hides', 'antlers', 'wool', 'horn', 'fish', 'crop', 'treats']) {
    store.goods[k] = clampInt(store.goods[k]);
  }

  // ---- sanitise persisted restaurant state ----
  const raw = isPlainObject(store.restaurants) ? store.restaurants : {};
  const section = {
    rations: clampInt(raw.rations, 999),
    beerCount: Math.min(BEER_LIMIT, clampInt(raw.beerCount, 99)),
    beerDay: typeof raw.beerDay === 'string' ? raw.beerDay : '',
    buffs: {},
  };
  if (isPlainObject(raw.buffs)) {
    for (const k of ['regen', 'cold', 'tracking', 'courage', 'focus', 'sway']) {
      const mins = finiteOr(raw.buffs[k], 0);
      if (mins > 0) section.buffs[k] = Math.min(30, mins);
    }
  }
  store.restaurants = section;

  // Buff timers in elapsed-seconds; restored minutes are anchored on
  // the first step() so an unknown elapsed origin cannot expire them.
  let lastElapsed = 0;
  let timersAnchored = false;
  const buffUntil = {}; // kind -> elapsed timestamp
  for (const [k, mins] of Object.entries(section.buffs)) buffUntil[k] = mins * 60;

  function persist(saveNow) {
    section.buffs = {};
    for (const [k, until] of Object.entries(buffUntil)) {
      const remainMin = (until - lastElapsed) / 60;
      if (remainMin > 0.02) section.buffs[k] = Math.round(remainMin * 10) / 10;
    }
    if (saveNow && !ctx.shot && typeof ctx.save === 'function') ctx.save();
  }

  const hourNow = () => finiteOr(calendar.hour, 12);
  const daypartKey = () => {
    const h = hourNow();
    const part = h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
    return `${finiteOr(calendar.year, 2027)}-${finiteOr(calendar.month, 6)}-` +
      `${finiteOr(calendar.day, 12)}-${part}`;
  };
  function beerCountNow() {
    if (section.beerDay !== daypartKey()) { section.beerDay = daypartKey(); section.beerCount = 0; }
    return section.beerCount;
  }

  // ---- shared materials / geometry helpers ----
  const std = (color, rough = 0.9, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
  const MAT = {
    wood: std(0x6e4a2a), woodDark: std(0x4a3018), deck: std(0x8a6844, 0.95),
    cloth: std(0xf3e5c3, 0.98), plate: std(0xfdf8ec, 0.5),
    brass: std(0xc9a227, 0.35, { metalness: 0.8 }),
    iron: std(0x2e2226, 0.6, { metalness: 0.5 }),
    stone: std(0x7a756c, 1), skin: std(0xd9a37a, 0.75),
    hair: std(0x3a2a1c, 0.95), pants: std(0x3a3f4a, 0.95),
    food: std(0xa63a2e, 0.85), greens: std(0x5a8a3c, 0.9),
    water: std(0x2e6f8f, 0.3), hay: std(0xd8b078, 1),
    ember: new THREE.MeshBasicMaterial({ color: 0xff7a2e }),
  };
  const group = new THREE.Group();
  const box = (parent, mat, w, h, d, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true;
    parent.add(m); return m;
  };
  const cyl = (parent, mat, r1, r2, h, x, y, z, seg = 12) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
    m.position.set(x, y, z); m.castShadow = true;
    parent.add(m); return m;
  };
  const sph = (parent, mat, r, x, y, z) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat);
    m.position.set(x, y, z); parent.add(m); return m;
  };

  function textSprite(text, scaleX, accentCss) {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128;
    const g = cv.getContext('2d');
    g.fillStyle = 'rgba(24,16,8,0.78)';
    g.beginPath(); g.roundRect(12, 18, 1000, 92, 40); g.fill();
    g.strokeStyle = accentCss; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#ffe9bd';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = 54;
    g.font = `600 ${fs}px Georgia, serif`;
    while (fs > 24 && g.measureText(text).width > 920) {
      fs -= 3;
      g.font = `600 ${fs}px Georgia, serif`;
    }
    g.fillText(text, 512, 66);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial(
      { map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(scaleX, scaleX / 8, 1);
    return sp;
  }

  function makePerson({ coat, hat, seated = false, label = null }) {
    const p = new THREE.Group();
    const coatM = std(coat, 0.92), hatM = std(hat, 0.9);
    const hipY = seated ? 0.62 : 0.95;
    for (const s of [-1, 1]) {
      if (seated) {
        const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 3, 8), MAT.pants);
        thigh.rotation.x = Math.PI / 2; thigh.position.set(s * 0.16, hipY, 0.24); p.add(thigh);
        const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.36, 3, 8), MAT.pants);
        shin.position.set(s * 0.16, 0.3, 0.48); p.add(shin);
      } else {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.62, 3, 8), MAT.pants);
        leg.position.set(s * 0.16, 0.48, 0); p.add(leg);
        box(p, MAT.woodDark, 0.16, 0.1, 0.3, s * 0.16, 0.05, 0.05);
      }
    }
    cyl(p, MAT.pants, 0.27, 0.3, 0.26, 0, hipY - 0.02, 0, 10); // hips
    if (seated) {
      for (const s of [-1, 1]) box(p, MAT.woodDark, 0.15, 0.09, 0.28, s * 0.16, 0.045, 0.56);
    }
    const torso = cyl(p, coatM, 0.24, 0.32, 0.72, 0, hipY + 0.38, 0, 10);
    torso.castShadow = true;
    const apron = cyl(p, MAT.cloth, 0.26, 0.3, 0.3, 0, hipY + 0.42, 0.1, 10);
    apron.scale.set(0.84, 1, 0.92); // apron front, sides tucked into torso
    const arms = [];
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.3, hipY + 0.66, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.34, 3, 8), coatM);
      upper.position.y = -0.22; arm.add(upper);
      sph(arm, MAT.skin, 0.09, 0, -0.48, 0.1);
      arm.rotation.x = seated ? -0.95 : -0.7;
      arm.rotation.z = s * 0.18;
      p.add(arm); arms.push(arm);
    }
    const head = new THREE.Group();
    head.position.y = hipY + 0.95;
    const skull = sph(head, MAT.skin, 0.21, 0, 0, 0); skull.castShadow = true;
    sph(head, MAT.skin, 0.045, 0, -0.02, 0.2); // nose
    for (const s of [-1, 1]) sph(head, MAT.hair, 0.026, s * 0.075, 0.04, 0.195);
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, 1.4), MAT.hair);
    hairCap.position.y = 0.03; head.add(hairCap);
    cyl(head, hatM, 0.34, 0.36, 0.04, 0, 0.17, 0, 14);          // hat brim
    cyl(head, hatM, 0.19, 0.21, 0.22, 0, 0.29, 0, 12);          // hat crown
    cyl(head, MAT.woodDark, 0.215, 0.225, 0.07, 0, 0.21, 0, 12); // hat band
    p.add(head);
    if (label) {
      const sp = textSprite(label, 2.4, '#c9a227');
      sp.position.y = hipY + 1.82; p.add(sp);
    }
    p.userData = { head, arms };
    return p;
  }

  // ---- build one restaurant ----
  const TABLE_LOCAL = [[-3.2, 0.6], [0, 2.3], [3.2, 0.6]];
  const restaurants = [];

  function buildRestaurant(def) {
    const y = heightAt(def.x, def.z);
    const yaw = Math.atan2(def.cx - def.x, def.cz - def.z); // local +z faces village
    const root = new THREE.Group();
    root.position.set(def.x, y, def.z);
    root.rotation.y = yaw;
    group.add(root);
    const toWorld = (lx, lz) => ({
      x: def.x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
      z: def.z - lx * Math.sin(yaw) + lz * Math.cos(yaw),
    });
    const accentM = std(def.accent, 0.8);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffc46b });

    box(root, MAT.deck, 11, 0.18, 8.4, 0, 0.09, 0);                       // terrace deck
    box(root, accentM, 11.2, 0.2, 0.16, 0, 0.1, 4.28);                    // deck fascia
    box(root, MAT.woodDark, 11.2, 0.2, 0.16, 0, 0.1, -4.28);
    for (const s of [-1, 1]) box(root, MAT.woodDark, 0.16, 0.2, 8.4, s * 5.58, 0.1, 0);
    for (let i = 0; i < 7; i++) {                                          // plank seams
      box(root, MAT.woodDark, 10.8, 0.016, 0.05, 0, 0.184, -3.6 + i * 1.2);
    }
    for (const [fx, fz] of [[-5, -3.8], [5, -3.8], [-5, 3.8], [5, 3.8], [0, -3.8], [-5, 0], [5, 0]]) {
      box(root, MAT.stone, 0.85, 0.75, 0.85, fx, -0.3, fz);               // stone footings
    }
    box(root, MAT.deck, 2.4, 0.14, 0.62, 0, 0.07, 4.68);                  // entry step
    box(root, MAT.stone, 2.8, 0.12, 0.62, 0, -0.02, 5.2);
    // Counter + back shelf where the cook stands (gap fits the cook).
    box(root, MAT.woodDark, 5.4, 1.05, 0.8, 0, 0.7, -2.85);
    box(root, MAT.wood, 5.7, 0.12, 1.0, 0, 1.28, -2.85);
    for (let i = 0; i < 7; i++) {                                          // counter battens
      box(root, MAT.wood, 0.09, 0.85, 0.05, -2.4 + i * 0.8, 0.72, -2.43);
    }
    const footRail = cyl(root, MAT.brass, 0.035, 0.035, 5.0, 0, 0.32, -2.3, 8);
    footRail.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) box(root, MAT.iron, 0.06, 0.06, 0.22, s * 2.2, 0.32, -2.4);
    box(root, accentM, 5.74, 0.07, 1.04, 0, 1.37, -2.85);                 // counter top trim
    box(root, MAT.woodDark, 5.4, 2.74, 0.25, 0, 1.55, -4.05);             // back panel
    for (const py of [0.75, 1.55, 2.35]) {
      box(root, MAT.wood, 5.34, 0.09, 0.05, 0, py, -3.9);                 // panel plank bands
    }
    for (const sx of [-1, 1]) box(root, MAT.woodDark, 0.22, 2.85, 0.3, sx * 2.62, 1.6, -4.02);
    box(root, MAT.wood, 5.4, 0.09, 0.48, 0, 2.56, -3.82);                 // high shelf
    for (const s of [-1, 1]) box(root, MAT.woodDark, 0.09, 0.4, 0.38, s * 2.45, 2.32, -3.88);
    for (let i = 0; i < 5; i++) {                                          // shelf jars/mugs
      cyl(root, i % 2 ? MAT.brass : MAT.plate, 0.11, 0.13, 0.3, -2 + i, 2.76, -3.85, 14);
      cyl(root, MAT.woodDark, 0.12, 0.12, 0.05, -2 + i, 2.93, -3.85, 14); // jar lids
      box(root, accentM, 0.14, 0.12, 0.03, -2 + i, 2.74, -3.71);          // jar labels
      cyl(root, MAT.plate, 0.09, 0.09, 0.16, -2 + i, 1.49, -2.8, 14);
    }
    sph(root, MAT.brass, 0.11, 2.35, 1.47, -2.7).scale.y = 0.72;          // counter bell
    cyl(root, MAT.woodDark, 0.13, 0.15, 0.04, 2.35, 1.42, -2.7, 14);
    // Awning over counter on two posts, striped, with fascia + braces.
    for (const s of [-1, 1]) {
      cyl(root, MAT.woodDark, 0.07, 0.09, 3.02, s * 2.9, 1.69, -2.6, 10);
      box(root, MAT.stone, 0.4, 0.2, 0.4, s * 2.9, 0.26, -2.6);           // post foot
      const brace = box(root, MAT.woodDark, 0.07, 1.0, 0.07, s * 2.9, 2.68, -2.32);
      brace.rotation.x = 0.68;
    }
    box(root, MAT.woodDark, 5.95, 0.15, 0.15, 0, 3.1, -2.6);              // awning front beam
    for (const px of [-1.85, 0, 1.85]) {                                  // hanging pans
      cyl(root, MAT.iron, 0.018, 0.018, 0.34, px, 2.9, -2.6, 6);
      cyl(root, MAT.iron, 0.21, 0.17, 0.07, px, 2.7, -2.6, 18);
      box(root, MAT.woodDark, 0.05, 0.3, 0.05, px + 0.24, 2.82, -2.6).rotation.z = -0.5;
    }
    for (let i = 0; i < 4; i++) {                                         // order tickets
      const ticket = box(root, MAT.cloth, 0.2, 0.28, 0.02, -1.15 + i * 0.75, 2.86, -2.5);
      ticket.rotation.x = 0.1; ticket.rotation.z = (i % 2 ? 1 : -1) * 0.06;
    }
    const awning = box(root, accentM, 6.4, 0.08, 2.4, 0, 3.35, -3.2);
    awning.rotation.x = 0.18;
    for (let i = 0; i < 6; i += 2) {
      const stripe = box(root, MAT.cloth, 1.07, 0.03, 2.42,
        -2.67 + i * 1.07, 3.4, -3.2);
      stripe.rotation.x = 0.18;
    }
    const awningFascia = box(root, accentM, 6.4, 0.24, 0.06, 0, 3.04, -1.99);
    awningFascia.rotation.x = 0.18;
    box(root, MAT.cloth, 6.4, 0.07, 0.07, 0, 2.9, -1.97);                 // valance hem
    for (const s of [-1, 1]) {                                            // side valances
      const side = box(root, accentM, 0.06, 0.24, 2.42, s * 3.18, 3.22, -3.2);
      side.rotation.x = 0.18;
    }

    // Sign on a pole + menu board.
    cyl(root, MAT.stone, 0.34, 0.42, 0.34, -4.6, 0.32, -2.4, 14);
    cyl(root, MAT.woodDark, 0.08, 0.11, 4.35, -4.6, 2.32, -2.4, 10);
    sph(root, MAT.brass, 0.12, -4.6, 4.58, -2.4);
    box(root, MAT.woodDark, 4.15, 0.7, 0.09, -4.6, 3.78, -2.42);          // sign backing
    box(root, accentM, 4.25, 0.1, 0.12, -4.6, 4.17, -2.42);               // sign cap rail
    for (const s of [-1, 1]) {                                            // hanger chains
      const chain = cyl(root, MAT.iron, 0.02, 0.02, 1.72, -4.6 + s * 0.82, 4.34, -2.42, 6);
      chain.rotation.z = Math.PI / 2 - s * 0.24;
    }
    const sign = textSprite(def.name,
      3.95, `#${def.accent.toString(16).padStart(6, '0')}`);
    sign.position.set(-4.6, 3.78, -2.34); root.add(sign);
    const menu = new THREE.Group();                                        // menu board on legs
    menu.position.set(3.6, 0.18, -2.9);
    menu.rotation.y = -0.35;
    root.add(menu);
    for (const s of [-1, 1]) box(menu, MAT.woodDark, 0.09, 1.78, 0.09, s * 0.48, 0.89, -0.04);
    box(menu, MAT.woodDark, 1.05, 0.08, 0.08, 0, 0.3, -0.04);
    box(menu, MAT.woodDark, 1.15, 1.5, 0.09, 0, 1.08, 0);
    box(menu, MAT.cloth, 0.95, 1.3, 0.04, 0, 1.1, 0.065);
    box(menu, accentM, 0.72, 0.11, 0.02, 0, 1.6, 0.095);
    for (let i = 0; i < 4; i++) {
      box(menu, MAT.woodDark, 0.68 - i * 0.07, 0.06, 0.02,
        -0.04, 1.34 - i * 0.26, 0.095);
    }
    const menuCap = box(menu, accentM, 1.32, 0.08, 0.26, 0, 1.86, 0.03);
    menuCap.rotation.x = 0.18;
    for (const s of [-1, 1]) {
      box(menu, MAT.woodDark, 0.22, 0.07, 0.42, s * 0.48, 0.035, 0.02);   // feet
      const stay = box(menu, MAT.woodDark, 0.07, 1.25, 0.07, s * 0.48, 0.62, -0.34);
      stay.rotation.x = -0.52;                                            // rear stay legs
    }
    sph(menu, MAT.brass, 0.055, 0, 1.86, 0.18);                           // cap finial

    // Cook figure behind the counter, facing the tables (+z local).
    const cook = makePerson({ coat: def.coat, hat: def.hat, label: def.cook });
    cook.position.set(-0.6, 0.18, -3.68);
    root.add(cook);

    // Dining tables with benches and tableware.
    const tables = TABLE_LOCAL.map(([lx, lz]) => {
      const t = new THREE.Group();
      t.position.set(lx, 0.18, lz); root.add(t);
      box(t, MAT.cloth, 1.9, 0.07, 1.15, 0, 0.78, 0);
      box(t, MAT.wood, 1.8, 0.09, 1.05, 0, 0.72, 0);
      for (const [px, pz] of [[-0.75, -0.4], [0.75, -0.4], [-0.75, 0.4], [0.75, 0.4]]) {
        box(t, MAT.woodDark, 0.1, 0.72, 0.1, px, 0.36, pz);
      }
      for (const s of [-1, 1]) box(t, MAT.woodDark, 1.5, 0.13, 0.06, 0, 0.61, s * 0.4);
      for (const s of [-1, 1]) box(t, MAT.woodDark, 0.06, 0.13, 0.8, s * 0.75, 0.61, 0);
      for (const s of [-1, 1]) {                                           // benches
        box(t, MAT.wood, 1.7, 0.08, 0.36, 0, 0.46, s * 0.95);
        box(t, MAT.woodDark, 0.1, 0.46, 0.3, -0.7, 0.23, s * 0.95);
        box(t, MAT.woodDark, 0.1, 0.46, 0.3, 0.7, 0.23, s * 0.95);
        box(t, MAT.woodDark, 1.4, 0.06, 0.06, 0, 0.17, s * 0.95);
      }
      for (const s of [-1, 1]) {                                           // plates + mugs
        cyl(t, MAT.plate, 0.19, 0.14, 0.04, s * 0.45, 0.855, s * 0.28, 20);
        const mound = sph(t, s < 0 ? MAT.food : MAT.greens, 0.11, s * 0.45, 0.9, s * 0.28);
        mound.scale.y = 0.55;
        cyl(t, MAT.brass, 0.07, 0.06, 0.14, s * 0.45 + 0.3, 0.89, s * 0.28 - 0.12, 10);
      }
      box(t, accentM, 1.7, 0.025, 0.34, 0, 0.83, 0);                      // table runner
      for (const s of [-1, 1]) {
        box(t, accentM, 1.55, 0.07, 0.32, 0, 0.535, s * 0.95);            // bench cushions
        box(t, MAT.brass, 0.035, 0.02, 0.24, s * 0.45 - 0.28, 0.85, s * 0.28); // cutlery
        box(t, MAT.brass, 0.035, 0.02, 0.24, s * 0.45 + 0.62, 0.85, s * 0.28 - 0.12);
      }
      cyl(t, MAT.brass, 0.05, 0.07, 0.22, 0, 0.93, 0, 12);                // candle holder
      cyl(t, std(0xd8ecf2, 0.15, { transparent: true, opacity: 0.32 }), 0.075, 0.085, 0.24, 0, 1.06, 0, 14);
      sph(t, bulbMat, 0.05, 0, 1.07, 0);                                   // candle flame
      const w = toWorld(lx, lz);
      const seat = toWorld(lx, lz + 0.95);
      return { x: w.x, z: w.z, seatX: seat.x, seatZ: seat.z,
        heading: yaw + Math.PI, topY: y + 0.18 + 0.82 };
    });

    // Lantern poles at deck corners + string lights over the tables.
    const lanterns = [];
    for (const [lx, lz] of [[-5, 3.6], [5, 3.6], [-5, -1.2], [5, -1.2]]) {
      cyl(root, MAT.stone, 0.17, 0.2, 0.2, lx, 0.28, lz, 10);
      cyl(root, MAT.woodDark, 0.05, 0.07, 2.7, lx, 1.53, lz, 8);
      cyl(root, MAT.iron, 0.1, 0.1, 0.1, lx, 2.8, lz, 8);
      box(root, MAT.iron, 0.36, 0.07, 0.36, lx, 2.86, lz);
      box(root, MAT.iron, 0.36, 0.07, 0.36, lx, 3.18, lz);
      for (const [cx, cz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) {
        box(root, MAT.iron, 0.05, 0.34, 0.05, lx + cx, 3.02, lz + cz);
      }
      lanterns.push(sph(root, bulbMat, 0.13, lx, 3.02, lz));
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.22, 4), MAT.brass);
      cap.position.set(lx, 3.33, lz); cap.rotation.y = Math.PI / 4; root.add(cap);
      sph(root, MAT.brass, 0.05, lx, 3.47, lz);
    }
    for (const s of [-1, 1]) { // string-light end poles
      cyl(root, MAT.woodDark, 0.045, 0.06, 2.9, s * 5.05, 1.63, 1.6, 8);
      sph(root, MAT.brass, 0.07, s * 5.05, 3.12, 1.6);
    }
    const stringBulbs = [];
    let prevPt = null;
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const lx = -5.05 + t * 10.1;
      const ly = 3.05 - Math.sin(t * Math.PI) * 0.55;
      cyl(root, MAT.iron, 0.032, 0.032, 0.09, lx, ly + 0.09, 1.6, 6); // socket
      stringBulbs.push({ mesh: sph(root, bulbMat, 0.07, lx, ly, 1.6), baseY: ly, phase: i * 0.7 });
      if (prevPt) { // wire segment between neighbouring sockets
        const dx = lx - prevPt[0], dy = (ly + 0.13) - prevPt[1];
        const seg = cyl(root, MAT.iron, 0.014, 0.014, Math.hypot(dx, dy),
          (lx + prevPt[0]) / 2, (ly + 0.13 + prevPt[1]) / 2, 1.6, 5);
        seg.rotation.z = Math.atan2(-dx, dy);
        seg.castShadow = false;
      }
      prevPt = [lx, ly + 0.13];
    }
    const light = new THREE.PointLight(0xffb45e, 0, 26, 1.6);
    light.position.set(0, 3.1, 0.6); root.add(light);

    // Specialty prop.
    const smoke = [];
    const propAt = (lx, lz) => { const g = new THREE.Group(); g.position.set(lx, 0.18, lz); root.add(g); return g; };
    if (def.prop === 'barrels') {
      const g = propAt(4.35, -3.05);
      for (const [bx, bz] of [[0, 0], [0.75, 0.25], [0.35, -0.65]]) {
        cyl(g, MAT.wood, 0.32, 0.36, 0.85, bx, 0.43, bz, 18);
        cyl(g, MAT.iron, 0.345, 0.345, 0.07, bx, 0.68, bz, 18);
        cyl(g, MAT.iron, 0.365, 0.365, 0.07, bx, 0.2, bz, 18);
      }
      for (const [bx, bz] of [[0, 0], [0.75, 0.25], [0.35, -0.65]]) {
        cyl(g, MAT.woodDark, 0.3, 0.3, 0.04, bx, 0.87, bz, 18);
      }
      cyl(g, MAT.brass, 0.08, 0.07, 0.16, 0, 0.97, 0, 12);
      sph(g, std(0xf7d774, 0.6), 0.07, 0, 1.06, 0).scale.y = 0.6;        // foam top
    } else if (def.prop === 'produce') {
      const g = propAt(4.4, 2.9);
      box(g, MAT.wood, 1.9, 0.12, 0.9, 0, 0.75, 0);
      for (const s of [-1, 1]) box(g, MAT.woodDark, 0.1, 0.75, 0.8, s * 0.85, 0.38, 0);
      const produceMats = [std(0xd8542e, 0.8), std(0xe8a83c, 0.8), MAT.greens];
      for (let i = 0; i < 9; i++) {
        sph(g, produceMats[i % 3], 0.16, -0.7 + (i % 3) * 0.7, 0.95, -0.25 + Math.floor(i / 3) * 0.25);
      }
      box(g, MAT.woodDark, 0.8, 0.5, 0.6, -0.4, 0.25, 0.85);              // crate
      for (const sy of [0.13, 0.37]) box(g, MAT.wood, 0.84, 0.09, 0.04, -0.4, sy, 1.16);
      box(g, accentM, 1.9, 0.17, 0.05, 0, 0.6, 0.47);                      // stand fascia
      box(g, MAT.wood, 1.7, 0.08, 0.75, 0, 0.3, 0);                       // lower shelf
      for (let i = 0; i < 4; i++) sph(g, produceMats[(i + 1) % 3], 0.14, -0.6 + i * 0.4, 0.46, 0.05);
      box(g, MAT.woodDark, 0.85, 0.5, 0.06, 0.45, 1.18, 0.42).rotation.x = -0.18; // price board
      box(g, MAT.cloth, 0.7, 0.36, 0.03, 0.45, 1.19, 0.46).rotation.x = -0.18;
      for (let i = 0; i < 3; i++) box(g, MAT.woodDark, 0.5 - i * 0.08, 0.05, 0.02, 0.45, 1.28 - i * 0.13, 0.485).rotation.x = -0.18;
      const hayBale = sph(g, MAT.hay, 0.34, 0.75, 0.28, 0.9);              // hay bale
      hayBale.scale.y = 0.82;
    } else if (def.prop === 'grill') {
      const g = propAt(-4.5, 2.9);
      box(g, MAT.iron, 1.7, 0.55, 0.85, 0, 0.62, 0);
      for (const s of [-1, 1]) box(g, MAT.iron, 0.09, 0.62, 0.7, s * 0.75, 0.31, 0);
      for (let i = 0; i < 5; i++) box(g, MAT.brass, 1.6, 0.03, 0.05, 0, 0.93, -0.32 + i * 0.16);
      for (let i = 0; i < 3; i++) {
        const cut = box(g, MAT.food, 0.42, 0.09, 0.26, -0.5 + i * 0.5, 0.99, (i % 2) * 0.24 - 0.12);
        cut.rotation.y = i * 0.4;
      }
      const emberGlow = box(g, MAT.ember, 1.5, 0.06, 0.65, 0, 0.88, 0);
      emberGlow.castShadow = false;
      const lid = box(g, MAT.iron, 1.7, 0.07, 0.85, 0, 1.34, -0.6);        // open grill lid
      lid.rotation.x = -0.92;
      const hinge = cyl(g, MAT.iron, 0.04, 0.04, 1.6, 0, 0.96, -0.44, 8);
      hinge.rotation.z = Math.PI / 2;
      const handle = cyl(g, MAT.wood, 0.035, 0.035, 1.2, 0, 0.76, 0.6, 8);
      handle.rotation.z = Math.PI / 2;
      for (const s of [-1, 1]) box(g, MAT.iron, 0.06, 0.06, 0.2, s * 0.55, 0.76, 0.5);
      for (const sx of [-1, 1]) {
        const wheel = cyl(g, MAT.iron, 0.21, 0.21, 0.09, sx * 0.78, 0.21, 0.32, 18);
        wheel.rotation.z = Math.PI / 2;
        cyl(g, MAT.brass, 0.07, 0.07, 0.12, sx * 0.78, 0.21, 0.32, 10).rotation.z = Math.PI / 2;
      }
      box(g, MAT.iron, 1.2, 0.16, 0.55, 0, 0.22, 0.1);                    // ash tray
      box(g, MAT.wood, 0.55, 0.06, 0.7, 1.14, 0.82, 0);                    // side shelf
      box(g, MAT.iron, 0.3, 0.03, 0.09, 1.14, 0.88, -0.18).rotation.y = 0.4; // spatula
      box(g, MAT.woodDark, 0.26, 0.04, 0.05, 1.02, 0.88, -0.3).rotation.y = 0.4;
      cyl(g, MAT.brass, 0.08, 0.07, 0.15, 1.2, 0.93, 0.18, 12);           // sauce pot
      const shelfBrace = box(g, MAT.iron, 0.06, 0.62, 0.06, 1.02, 0.55, 0);
      shelfBrace.rotation.z = 0.55;
      const smokeMat = new THREE.MeshBasicMaterial(
        { color: 0xd8d4cc, transparent: true, opacity: 0.35, depthWrite: false });
      for (let i = 0; i < 5; i++) {
        const puff = sph(g, smokeMat, 0.22 + i * 0.06, 0, 1.3 + i * 0.45, 0);
        puff.castShadow = false;
        smoke.push({ mesh: puff, phase: i / 5 });
      }
    } else if (def.prop === 'fishcrates') {
      const g = propAt(4.5, 2.9);
      for (const [cx2, cy2, cz2] of [[0, 0.28, 0], [0.1, 0.86, 0.05], [-0.95, 0.28, 0.3]]) {
        box(g, MAT.wood, 0.95, 0.55, 0.7, cx2, cy2, cz2);
        box(g, MAT.woodDark, 1.0, 0.08, 0.75, cx2, cy2 + 0.3, cz2);
        for (const sy of [-0.14, 0.14]) {
          box(g, MAT.woodDark, 0.99, 0.09, 0.04, cx2, cy2 + sy, cz2 + 0.36);
        }
      }
      const fishM = std(0x9fc4d8, 0.4, { metalness: 0.4 });
      box(g, std(0xeaf4f8, 0.3), 0.92, 0.08, 0.62, 0.1, 1.22, 0.05);      // ice bed
      for (let i = 0; i < 3; i++) {
        const fish = sph(g, fishM, 0.16, -0.25 + i * 0.28, 1.3, 0.05);
        fish.scale.set(1.9, 0.45, 0.6); fish.rotation.y = i * 0.5;
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 8), fishM);
        tail.position.set(-0.25 + i * 0.28 - Math.cos(i * 0.5) * 0.34, 1.3,
          0.05 + Math.sin(i * 0.5) * 0.34);
        tail.rotation.z = Math.PI / 2; tail.rotation.y = i * 0.5; tail.scale.z = 0.45;
        g.add(tail);
        sph(g, MAT.iron, 0.025, -0.25 + i * 0.28 + Math.cos(i * 0.5) * 0.24, 1.34,
          0.05 - Math.sin(i * 0.5) * 0.24);
      }
      cyl(g, MAT.woodDark, 0.05, 0.05, 2.4, -1.1, 1.2, -0.5, 6);          // drying rack
      cyl(g, MAT.woodDark, 0.05, 0.05, 2.4, 0.9, 1.2, -0.5, 6);
      const rail = cyl(g, MAT.woodDark, 0.04, 0.04, 2.0, -0.1, 2.35, -0.5, 6);
      rail.rotation.z = Math.PI / 2;
      for (let i = 0; i < 4; i++) {
        cyl(g, MAT.woodDark, 0.012, 0.012, 0.2, -0.85 + i * 0.5, 2.3, -0.5, 5); // hanging string
        const fish = sph(g, fishM, 0.15, -0.85 + i * 0.5, 2.05, -0.5);
        fish.scale.set(0.5, 1.8, 0.35);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 8), fishM);
        tail.position.set(-0.85 + i * 0.5, 1.72, -0.5);
        tail.rotation.x = Math.PI;
        tail.scale.z = 0.4;
        g.add(tail);
      }
    } else if (def.prop === 'fireplace') {
      const g = propAt(-4.6, -3.0);
      box(g, MAT.stone, 1.9, 0.1, 1.15, 0, 0.05, 0.25);                    // hearth slab
      box(g, MAT.stone, 1.7, 2.3, 0.8, 0, 1.15, 0);
      box(g, MAT.iron, 0.95, 0.85, 0.5, 0, 0.55, 0.12);
      box(g, MAT.stone, 1.86, 0.15, 0.96, 0, 2.37, 0);                     // chimney cap
      box(g, MAT.stone, 0.72, 0.36, 0.56, 0, 2.62, -0.05);
      box(g, MAT.iron, 0.52, 0.07, 0.38, 0, 2.82, -0.05);
      for (const s of [-1, 1]) box(g, MAT.stone, 0.2, 0.26, 0.55, s * 0.68, 1.36, 0.12);
      const fire = sph(g, MAT.ember, 0.34, 0, 0.5, 0.3);
      fire.scale.y = 1.25; fire.castShadow = false;
      smoke.push({ mesh: fire, phase: 0, fire: true });
      const log1 = cyl(g, MAT.woodDark, 0.09, 0.09, 0.8, -0.15, 0.32, 0.3, 8);
      log1.rotation.z = Math.PI / 2; log1.rotation.y = 0.4;
      const log2 = cyl(g, MAT.woodDark, 0.09, 0.09, 0.8, 0.15, 0.4, 0.3, 8);
      log2.rotation.z = Math.PI / 2; log2.rotation.y = -0.4;
      for (const cy of [1.18, 1.95]) {
        box(g, MAT.woodDark, 1.72, 0.07, 0.05, 0, cy, 0.42);              // stone courses
      }
      for (const sx of [-1, 1]) box(g, MAT.woodDark, 0.42, 0.07, 0.05, sx * 0.64, 0.5, 0.42);
      for (const sx of [-1, 1]) box(g, MAT.stone, 0.24, 2.3, 0.86, sx * 0.82, 1.15, 0);
      box(g, std(0x8c3a4a, 0.95), 1.9, 0.04, 0.9, 0, 0.03, 0.95);         // hearth rug
      box(g, std(0xd9a83c, 0.9), 1.9, 0.045, 0.14, 0, 0.035, 1.32);
      cyl(g, MAT.woodDark, 0.34, 0.27, 0.5, 1.25, 0.25, 0.45, 14);        // log basket
      cyl(g, MAT.iron, 0.35, 0.35, 0.06, 1.25, 0.48, 0.45, 14);
      for (const [lx, lz, rz] of [[1.12, 0.38, 0.4], [1.38, 0.5, -0.35], [1.25, 0.58, 0.1]]) {
        const log = cyl(g, MAT.wood, 0.075, 0.075, 0.75, lx, 0.62, lz, 10);
        log.rotation.z = rz;
      }
      cyl(g, MAT.iron, 0.03, 0.03, 0.95, -1.18, 0.48, 0.5, 8);            // poker stand
      cyl(g, MAT.iron, 0.16, 0.19, 0.06, -1.18, 0.03, 0.5, 12);
      const poker = cyl(g, MAT.iron, 0.018, 0.018, 0.85, -1.05, 0.45, 0.55, 6);
      poker.rotation.z = 0.28;
      box(g, MAT.wood, 1.9, 0.1, 0.95, 0, 1.55, 0.05);                    // mantel
      cyl(g, MAT.brass, 0.07, 0.06, 0.15, -0.6, 1.68, 0.1, 8);
      cyl(g, MAT.brass, 0.07, 0.06, 0.15, 0.6, 1.68, 0.1, 8);
    }

    // Partner feeding stations outside the deck.
    const stations = [];
    { // horse trough
      const g = propAt(-7.2, 3.4); g.position.y = 0;
      for (const s of [-1, 1]) box(g, MAT.woodDark, 0.16, 0.24, 0.72, s * 0.9, 0.12, 0);
      box(g, MAT.woodDark, 2.2, 0.5, 0.8, 0, 0.42, 0);
      for (const s of [-1, 1]) {
        box(g, MAT.wood, 2.32, 0.09, 0.13, 0, 0.7, s * 0.4);
        box(g, MAT.wood, 0.13, 0.09, 0.92, s * 1.1, 0.7, 0);
      }
      box(g, MAT.water, 2.0, 0.05, 0.62, 0, 0.68, 0);
      for (const s of [-1, 1]) {
        box(g, MAT.wood, 2.24, 0.09, 0.05, 0, 0.42, s * 0.42);            // trough plank bands
        box(g, MAT.iron, 0.08, 0.52, 0.86, s * 0.95, 0.42, 0);            // iron straps
      }
      const hayPile = sph(g, MAT.hay, 0.4, 1.55, 0.3, 0.4);
      hayPile.scale.y = 0.75;
      const w = toWorld(-7.2, 3.4);
      stations.push({ kind: 'horse', label: 'horse trough', x: w.x, z: w.z });
    }
    { // dog bowl
      const g = propAt(6.4, 4.0); g.position.y = 0;
      box(g, MAT.wood, 1.85, 0.08, 0.78, 0.28, 0.04, 0);
      cyl(g, MAT.brass, 0.42, 0.28, 0.22, 0, 0.18, 0, 14);
      const foodMound = sph(g, MAT.food, 0.3, 0, 0.27, 0);
      foodMound.scale.y = 0.45;
      cyl(g, MAT.brass, 0.27, 0.19, 0.17, 0.82, 0.16, 0.08, 12);
      cyl(g, MAT.water, 0.23, 0.23, 0.04, 0.82, 0.24, 0.08, 12);
      const w = toWorld(6.4, 4.0);
      stations.push({ kind: 'dog', label: 'dog bowl', x: w.x, z: w.z });
    }
    { // eagle perch with a treat
      const g = propAt(6.8, -1.6); g.position.y = 0;
      cyl(g, MAT.woodDark, 0.09, 0.13, 2.1, 0, 1.05, 0, 8);
      const bar = cyl(g, MAT.wood, 0.06, 0.06, 1.3, 0, 2.12, 0, 8);
      bar.rotation.z = Math.PI / 2;
      sph(g, MAT.food, 0.13, 0.42, 2.26, 0);                               // treat morsel
      for (const wx of [-0.45, -0.2, 0.05, 0.3]) {
        const wrap = cyl(g, MAT.hay, 0.075, 0.075, 0.09, wx, 2.12, 0, 10); // rope wrap on perch
        wrap.rotation.z = Math.PI / 2;
      }
      cyl(g, MAT.brass, 0.2, 0.13, 0.14, 0.55, 0.32, 0.45, 14);           // treat bowl on base
      box(g, MAT.stone, 0.85, 0.14, 0.85, 0, 0.3, 0);                     // base cap stone
      for (const s of [-1, 1]) {
        sph(g, MAT.wood, 0.085, s * 0.66, 2.12, 0);                       // bar caps
        const brace = box(g, MAT.woodDark, 0.08, 1.05, 0.08, s * 0.3, 0.5, 0);
        brace.rotation.z = -s * 0.58;
      }
      cyl(g, MAT.iron, 0.014, 0.014, 0.16, -0.4, 2.02, 0, 5);
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.14, 10), MAT.brass);
      bell.position.set(-0.4, 1.9, 0); g.add(bell);
      box(g, MAT.stone, 0.7, 0.25, 0.7, 0, 0.12, 0);
      const w = toWorld(6.8, -1.6);
      stations.push({ kind: 'eagle', label: 'eagle perch', x: w.x, z: w.z });
    }

    const cookW = toWorld(-0.6, -3.1);
    const rest = { def, root, yaw, y, tables, stations, cook, cookPos: cookW,
      bulbMat, lanterns, stringBulbs, smoke, light,
      greetedEvening: '', phase: Math.random() * 6.28 };
    restaurants.push(rest);
    return rest;
  }
  for (const def of DEFS) buildRestaurant(def);
  const meridian = restaurants[0];

  // Two diner figures at the Meridian terrace (table 0), always seated
  // so the terrace reads alive; stage('dining') frames them with you.
  const diners = [];
  for (const [coat, hat, side, label] of [
    [0x2c4a7c, 0x6e4a2a, -1, 'Tam, off duty'],
    [0x1f6f6b, 0xd8b078, 1, 'June, off duty'],
  ]) {
    const d = makePerson({ coat, hat, seated: true, label });
    const [lx, lz] = TABLE_LOCAL[0];
    d.position.set(lx + side * 0.45, 0.17, lz + 0.95);
    d.rotation.y = Math.PI; // face the table (local -z)
    meridian.root.add(d);
    diners.push(d);
  }

  // Reusable serving prop (plate + food + mug) shown while eating.
  const serving = new THREE.Group();
  cyl(serving, MAT.plate, 0.24, 0.17, 0.05, 0, 0.03, 0, 16);
  const servingFood = sph(serving, MAT.food, 0.15, 0, 0.08, 0);
  servingFood.scale.y = 0.55;
  cyl(serving, MAT.brass, 0.085, 0.07, 0.18, 0.38, 0.09, 0.1, 12);
  sph(serving, std(0xf7d774, 0.6), 0.075, 0.38, 0.19, 0.1);               // foam / drink top
  serving.visible = false;
  group.add(serving);

  // ---- buffs ----
  const BUFF_LABEL = { regen: 'Stamina regen', cold: 'Cold resistance',
    tracking: 'Tracking', courage: 'Courage', focus: 'Focus', sway: 'Ale sway' };
  function applyBuff(kind, seconds) {
    if (!kind || !(seconds > 0)) return;
    buffUntil[kind] = Math.max(buffUntil[kind] || 0, lastElapsed + seconds);
    const until = buffUntil[kind];
    if (kind === 'cold') state.coldResistUntil = until;
    if (kind === 'tracking') {
      state.trackingUntil = until;
      if (typeof ctx.setObjective === 'function') {
        ctx.setObjective('Tracking: sharp eyes — watch for tracks, herds and legend signs.', 9000);
      }
    }
    if (kind === 'courage') state.courageUntil = until;
    if (kind === 'focus') {
      state.focusUntil = until;
      state.buff = Math.max(finiteOr(state.buff, 0), Math.min(seconds, 90));
    }
    if (kind === 'sway') state.swayUntil = until;
  }
  const buffActive = (kind) => (buffUntil[kind] || 0) > lastElapsed;
  function activeBuffs() {
    const out = {};
    for (const [k, until] of Object.entries(buffUntil)) {
      const remain = Math.round(until - lastElapsed);
      if (remain > 0) out[k] = remain;
    }
    return out;
  }

  // ---- eating / ordering ----
  let eating = null; // {until, seatX, seatZ}
  let panelRest = null;
  let panelBody = null;
  let panelClose = null;
  let rumourIdx = Math.floor(Math.random() * RUMOURS.length);
  let stagedEvening = false;

  function closePanel() {
    panelRest = null; panelBody = null;
    if (panelClose) { const c = panelClose; panelClose = null; c(); }
    else if (ctx.ui && typeof ctx.ui.close === 'function') ctx.ui.close();
  }

  function seatAndServe(rest, item) {
    // Nearest table to the player (table 1 at Meridian keeps diners clear).
    const p = state.pos || { x: rest.def.x, z: rest.def.z };
    let table = rest.tables[1];
    let best = Infinity;
    rest.tables.forEach((t, i) => {
      if (rest === meridian && i === 0) return; // diners' table
      const d = Math.hypot(p.x - t.seatX, p.z - t.seatZ);
      if (d < best) { best = d; table = t; }
    });
    if (typeof ctx.teleport === 'function') ctx.teleport(table.seatX, table.seatZ, table.heading);
    else if (state.pos && typeof state.pos.set === 'function') {
      state.pos.set(table.seatX, heightAt(table.seatX, table.seatZ), table.seatZ);
      state.heading = table.heading;
    }
    state.pose = 'sit';
    const dx = table.x - table.seatX, dz = table.z - table.seatZ;
    const len = Math.hypot(dx, dz) || 1;
    serving.position.set(table.x - (dx / len) * 0.32, table.topY, table.z - (dz / len) * 0.32);
    servingFood.material = item.kind === 'salad' || item.kind === 'soup' ? MAT.greens : MAT.food;
    servingFood.visible = item.kind !== 'drink' && item.kind !== 'beer';
    serving.visible = true;
    const seconds = (item.kind === 'drink' || item.kind === 'beer') ? 2.5 : 4;
    eating = { until: lastElapsed + seconds, seatX: table.seatX, seatZ: table.seatZ };
  }

  function orderItem(rest, item) {
    if (!rest || !item) return false;
    if (item.kind === 'beer' && beerCountNow() >= BEER_LIMIT) {
      say(`${rest.def.cook.split(' ')[0]}: "Three ales this ${daypartKey().split('-').pop()}, ` +
        'courier — the fourth is where heroes become furniture. Coffee? Juice? Milk?"', 5200);
      return false;
    }
    if (typeof ctx.spendSol !== 'function' || !ctx.spendSol(item.price, item.name)) {
      say(`Not enough SOL for ${item.name} (${item.price} SOL). ` +
        'Sheriff posts and notice boards have work — press N.', 4200);
      return false;
    }
    closePanel();
    seatAndServe(rest, item);
    if (item.hp > 0) {
      if (typeof ctx.heal === 'function') ctx.heal(item.hp);
      else state.hp = Math.min(100, finiteOr(state.hp, 100) + item.hp);
    }
    if (item.stamina) {
      state.stamina = Math.max(0, Math.min(100, finiteOr(state.stamina, 100) + item.stamina));
    }
    if (item.buff) applyBuff(item.buff, item.buffSec);
    let extra = '';
    if (item.kind === 'beer') {
      section.beerCount = beerCountNow() + 1;
      if (section.beerCount >= BEER_LIMIT) {
        applyBuff('sway', 90);
        extra = ' The terrace tilts very slightly; your legs file a formal protest.';
        if (typeof ctx.setObjective === 'function') {
          ctx.setObjective('Three ales: mild sway — stamina drains a little. Water and a walk will fix it.', 9000);
        }
      } else {
        extra = ` (${section.beerCount} of ${BEER_LIMIT} ales this ${daypartKey().split('-').pop()}.)`;
      }
    }
    if (typeof ctx.gainXp === 'function') ctx.gainXp(2);
    const gains = [
      item.hp ? `+${item.hp} HP` : null,
      item.stamina ? `+${item.stamina} stamina` : null,
      item.buffText || null,
    ].filter(Boolean).join(' · ');
    say(`${item.name} at ${rest.def.name}. ${gains}.${extra}`, 5200);
    persist(true);
    return true;
  }

  function buyRation(rest) {
    if (typeof ctx.spendSol !== 'function' || !ctx.spendSol(RATION_PRICE, 'Takeaway ration')) {
      say(`Not enough SOL for a ration (${RATION_PRICE} SOL).`, 3600);
      return false;
    }
    section.rations += 1;
    say(`Takeaway ration packed (${section.rations} carried). Eat it from any restaurant panel.`, 4200);
    persist(true);
    return true;
  }
  function eatRation() {
    if (section.rations <= 0) { say('No rations carried. Buy one here for the road.', 3600); return false; }
    section.rations -= 1;
    if (typeof ctx.heal === 'function') ctx.heal(20);
    else state.hp = Math.min(100, finiteOr(state.hp, 100) + 20);
    state.stamina = Math.min(100, finiteOr(state.stamina, 100) + 30);
    say(`Ration eaten: +20 HP, +30 stamina. ${section.rations} left.`, 4200);
    persist(true);
    return true;
  }
  function buyIngredientPack(rest) {
    if (typeof ctx.spendSol !== 'function' ||
        !ctx.spendSol(PACK_PRICE, 'Tent ingredient pack')) {
      say(`Not enough SOL for an ingredient pack (${PACK_PRICE} SOL).`, 3600);
      return false;
    }
    store.goods.meat = clampInt(store.goods.meat) + 1;
    store.goods.crop = clampInt(store.goods.crop) + 1;
    say('Ingredient pack: +1 meat, +1 crop for tent cooking.', 4200);
    persist(true);
    return true;
  }

  // ---- partner feeding ----
  function partnerOf(kind) {
    const partners = isPlainObject(store.partners) ? store.partners : {};
    const p = isPlainObject(partners[kind]) ? partners[kind] : null;
    return p && p.tamed ? p : null;
  }
  function feedPartner(rest, station) {
    const partner = partnerOf(station.kind);
    if (!partner) {
      const flavour = {
        horse: 'The trough is full and waiting. A tamed horse would drink deep here.',
        dog: 'A clean bowl by the terrace. Somewhere, a dog you have not met yet is hungry.',
        eagle: 'A treat waits on the perch. Only a tamed eagle would dare land for it.',
      }[station.kind];
      say(flavour, 4200);
      return false;
    }
    const name = typeof partner.name === 'string' && partner.name
      ? partner.name : station.kind;
    let paidWith;
    if (clampInt(store.goods.treats) > 0) {
      store.goods.treats = clampInt(store.goods.treats) - 1;
      paidWith = 'a treat from your pack';
    } else if (typeof ctx.spendSol === 'function' &&
               ctx.spendSol(FEED_PRICE, `Feed ${name}`)) {
      paidWith = `${FEED_PRICE} SOL of ${rest.def.village} best`;
    } else {
      say(`Feeding ${name} costs ${FEED_PRICE} SOL or 1 treat — you have neither to spare.`, 4200);
      return false;
    }
    partner.bond = Math.min(100, finiteOr(partner.bond, 0) + 3);
    say(`${name} enjoys ${paidWith} at the ${station.label}. Bond +3 (now ${Math.round(partner.bond)}).`, 4600);
    persist(true);
    return true;
  }

  // ---- menu panel ----
  function panelHtml(rest) {
    const def = rest.def;
    const sol = Math.round(finiteOr(state.sol, 0));
    const buffs = activeBuffs();
    const buffLine = Object.keys(buffs).length
      ? Object.entries(buffs).map(([k, s]) =>
          `${BUFF_LABEL[k] || k} ${Math.ceil(s / 60)} min`).join(' · ')
      : 'No active meal buffs.';
    const row = (item, i, specialty) => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;
        border-bottom:1px solid #5a4630;padding:7px 2px">
        <div style="font:14px Georgia,serif;color:#f3e5c3">
          <b>${esc(item.name)}</b>${specialty ? ' <span style="color:#ffd24e">★ specialty</span>' : ''}
          — ${item.price} SOL<br>
          <span style="color:#d8c49a;font-size:13px">
            ${item.hp ? `+${item.hp} HP ` : ''}${item.stamina ? `+${item.stamina} stamina ` : ''}
            ${item.buffText ? `· ${esc(item.buffText)}` : ''}</span></div>
        <button data-act="order" data-i="${i}" ${sol < item.price ? 'disabled' : ''}
          style="font:600 13px Georgia,serif;padding:6px 12px;border-radius:8px;
          border:1px solid #a97c3f;background:#3a2a16;color:#ffe9bd;cursor:pointer">
          Order</button></div>`;
    const specialties = def.menu.map((item, i) => row(item, i, true)).join('');
    const standard = STANDARD_MENU.map((item, i) => row(item, def.menu.length + i, false)).join('');
    const evening = hourNow() >= 18;
    return `<div style="background:linear-gradient(180deg,#2e2114,#241a10);
      border:2px solid #a97c3f;border-radius:14px;padding:14px 16px;max-width:640px;
      margin:0 auto;box-shadow:0 10px 40px rgba(0,0,0,.55)">
      <p style="font:15px Georgia,serif;color:#f3e5c3;margin:2px 0">
        ${esc(def.cook)} presides over ${esc(def.name)}${evening ? ' — lanterns lit, terrace humming' : ''}.
        You carry <b>${sol} SOL</b> · HP ${Math.round(finiteOr(state.hp, 100))} ·
        stamina ${Math.round(finiteOr(state.stamina, 100))} ·
        ales this ${daypartKey().split('-').pop()}: ${beerCountNow()}/${BEER_LIMIT}</p>
      <p style="font:italic 13px Georgia,serif;color:#c9b48a;margin:2px 0 8px">${esc(buffLine)}</p>
      <h3 style="font:600 15px Georgia,serif;color:#ffd24e;margin:8px 0 2px">Village specialties</h3>
      ${specialties}
      <h3 style="font:600 15px Georgia,serif;color:#ffd24e;margin:12px 0 2px">Standard fare &amp; drinks</h3>
      ${standard}
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px">
        <button data-act="ration-buy" ${sol < RATION_PRICE ? 'disabled' : ''}
          style="font:600 13px Georgia,serif;padding:7px 12px;border-radius:8px;border:1px solid #a97c3f;background:#3a2a16;color:#ffe9bd;cursor:pointer">
          Buy takeaway ration (${RATION_PRICE} SOL)</button>
        <button data-act="ration-eat" ${section.rations <= 0 ? 'disabled' : ''}
          style="font:600 13px Georgia,serif;padding:7px 12px;border-radius:8px;border:1px solid #a97c3f;background:#3a2a16;color:#ffe9bd;cursor:pointer">
          Eat a ration (${section.rations} carried, +20 HP/+30 stamina)</button>
        <button data-act="pack" ${sol < PACK_PRICE ? 'disabled' : ''}
          style="font:600 13px Georgia,serif;padding:7px 12px;border-radius:8px;border:1px solid #a97c3f;background:#3a2a16;color:#ffe9bd;cursor:pointer">
          Tent ingredient pack (${PACK_PRICE} SOL: +1 meat, +1 crop)</button>
      </div>
      <p style="font:13px Georgia,serif;color:#d8c49a;margin:10px 0 0">
        Partner stations outside: horse trough, dog bowl, eagle perch
        (${FEED_PRICE} SOL or 1 treat, bond +3).
        Sheriff posts and notice boards have work — press N.</p>
      <div style="margin-top:10px;border-top:1px solid #5a4630;padding-top:7px;
        font:italic 13px Georgia,serif;color:#c9b48a">${esc(RUMOURS[rumourIdx % RUMOURS.length])}</div>
    </div>`;
  }
  function bindPanel(body, rest) {
    body.querySelectorAll('[data-act]').forEach((el) => {
      el.addEventListener('click', () => {
        const act = el.getAttribute('data-act');
        if (act === 'order') {
          const item = rest.def.fullMenu[Number(el.getAttribute('data-i'))];
          if (!orderItem(rest, item) && panelRest === rest) renderPanel(rest);
          return;
        }
        if (act === 'ration-buy') buyRation(rest);
        else if (act === 'ration-eat') eatRation();
        else if (act === 'pack') buyIngredientPack(rest);
        else return;
        if (panelRest === rest) renderPanel(rest);
      });
    });
  }
  function renderPanel(rest) {
    if (panelBody && typeof document !== 'undefined' && document.contains(panelBody)) {
      panelBody.innerHTML = panelHtml(rest);
      bindPanel(panelBody, rest);
    } else if (ctx.ui && typeof ctx.ui.open === 'function') {
      panelRest = rest;
      rumourIdx += 1;
      ctx.ui.open(`${rest.def.name} — Menu`, panelHtml(rest), (body, close) => {
        panelBody = body; panelClose = close; bindPanel(body, rest);
      });
    }
  }
  function openPanel(rest) {
    panelRest = rest;
    renderPanel(rest);
  }

  // ---- interact: nearest table/cook (<=5 m) or station (<=4 m) ----
  function interact() {
    const p = state.pos || { x: 0, z: 0 };
    const candidates = [];
    for (const rest of restaurants) {
      let tableDist = Math.hypot(p.x - rest.cookPos.x, p.z - rest.cookPos.z);
      for (const t of rest.tables) {
        tableDist = Math.min(tableDist, Math.hypot(p.x - t.x, p.z - t.z));
      }
      if (tableDist <= 5) {
        candidates.push({ dist: tableDist,
          label: `Eat at ${rest.def.name} (${rest.def.cook})`,
          action: () => openPanel(rest) });
      }
      for (const station of rest.stations) {
        const d = Math.hypot(p.x - station.x, p.z - station.z);
        if (d > 4) continue;
        const partner = partnerOf(station.kind);
        const who = partner
          ? (typeof partner.name === 'string' && partner.name ? partner.name : station.kind)
          : null;
        candidates.push({ dist: d,
          label: who
            ? `Feed ${who} at the ${station.label} (${FEED_PRICE} SOL or 1 treat, bond +3)`
            : `Look at the ${station.label}`,
          action: () => feedPartner(rest, station) });
      }
    }
    if (!candidates.length) return null;
    candidates.sort((a, b) => a.dist - b.dist);
    return candidates[0];
  }

  // ---- step: buffs, eating timer, gated ambience ----
  let throttle = 0;
  let mirrorTimer = 0;
  function step(dt, elapsed) {
    const t = Number.isFinite(elapsed) ? elapsed : lastElapsed + (dt || 0);
    if (!timersAnchored) {
      // Shift restored buff timers onto the real elapsed clock.
      for (const k of Object.keys(buffUntil)) buffUntil[k] += t;
      if (buffUntil.cold) state.coldResistUntil = buffUntil.cold;
      if (buffUntil.tracking) state.trackingUntil = buffUntil.tracking;
      if (buffUntil.courage) state.courageUntil = buffUntil.courage;
      if (buffUntil.focus) state.focusUntil = buffUntil.focus;
      if (buffUntil.sway) state.swayUntil = buffUntil.sway;
      timersAnchored = true;
    }
    lastElapsed = t;
    const stepDt = Math.max(0, Math.min(0.1, finiteOr(dt, 0)));

    if (buffActive('regen')) {
      state.stamina = Math.min(100, finiteOr(state.stamina, 100) + 2.2 * stepDt);
    }
    if (buffActive('sway')) {
      // Mild ale sway, honestly: a stamina drain + the objective note
      // posted at order time. Camera and heading are never touched.
      state.stamina = Math.max(5, finiteOr(state.stamina, 100) - 0.35 * stepDt);
    }
    if (eating) {
      const p = state.pos || { x: eating.seatX, z: eating.seatZ };
      const wandered = Math.hypot(p.x - eating.seatX, p.z - eating.seatZ) > 3;
      if (t >= eating.until || wandered) {
        eating = null;
        serving.visible = false;
        if (state.pose === 'sit' && !wandered) state.pose = 'stand';
      }
    }

    throttle -= stepDt;
    mirrorTimer -= stepDt;
    if (mirrorTimer <= 0) { mirrorTimer = 4; persist(false); }
    if (throttle > 0) return;
    throttle = 0.08; // ~12 Hz ambience is plenty

    const p = state.pos || { x: 0, z: 0 };
    const evening = stagedEvening || hourNow() >= 18 || hourNow() < 5;
    for (const rest of restaurants) {
      const dist = Math.hypot(p.x - rest.def.x, p.z - rest.def.z);
      const near = dist <= 180;
      rest.root.visible = dist <= 320;
      if (!near) { rest.light.intensity = 0; continue; }
      // Lanterns/string lights: brighter after 18:00, gentle flicker.
      const glow = evening ? 1.35 : 0.75;
      const flicker = 0.92 + Math.sin(t * 7.1 + rest.phase) * 0.08;
      rest.bulbMat.color.setRGB(1 * glow * flicker, 0.77 * glow * flicker, 0.42 * glow);
      rest.light.intensity = evening && dist <= 70 ? 16 + Math.sin(t * 6.3 + rest.phase) * 2 : 0;
      for (const b of rest.stringBulbs) {
        b.mesh.position.y = b.baseY + Math.sin(t * 1.6 + b.phase) * 0.03;
      }
      // Cook idle bob + head turns; diners only exist at Meridian.
      rest.cook.position.y = 0.18 + Math.abs(Math.sin(t * 1.5 + rest.phase)) * 0.025;
      rest.cook.userData.head.rotation.y = Math.sin(t * 0.45 + rest.phase) * 0.4;
      rest.cook.userData.arms[1].rotation.x = -0.7 + Math.sin(t * 2.1 + rest.phase) * 0.18;
      for (const s of rest.smoke) {
        if (s.fire) {
          const f = 1.15 + Math.sin(t * 9) * 0.18;
          s.mesh.scale.set(1, f, 1);
        } else {
          const cycle = (t * 0.16 + s.phase) % 1;
          s.mesh.position.y = 1.25 + cycle * 2.3;
          s.mesh.position.x = Math.sin(t * 0.8 + s.phase * 6) * 0.18 * cycle;
          const sc = 0.7 + cycle * 1.1;
          s.mesh.scale.set(sc, sc, sc);
        }
      }
      // Evening greeting, once per restaurant per evening.
      if (evening && dist <= 9 && !ctx.shot) {
        const key2 = daypartKey();
        if (rest.greetedEvening !== key2) {
          rest.greetedEvening = key2;
          say(rest.def.greeting, 5200);
        }
      }
    }
    for (let i = 0; i < diners.length; i++) {
      const d = diners[i];
      d.position.y = 0.32 + Math.sin(t * 1.1 + i * 2.1) * 0.015;
      d.userData.head.rotation.y = Math.sin(t * 0.4 + i * 1.7) * 0.35;
      d.userData.arms[1].rotation.x = -0.95 + Math.sin(t * 0.85 + i * 2.4) * 0.12;
    }
  }

  function key(code) {
    if (panelRest && code === 'Escape') { closePanel(); return true; }
    return false;
  }

  // ---- staging: Meridian terrace dinner at dusk ----
  function stage(name) {
    if (name !== 'dining') return null;
    if (ctx.ui && typeof ctx.ui.isOpen === 'function' && ctx.ui.isOpen()) ctx.ui.close();
    closePanel();
    stagedEvening = true; // lanterns bright for the shot; ephemeral
    const table = meridian.tables[1];
    state.pose = 'sit';
    serving.position.set(table.x, table.topY, table.z - 0.1);
    servingFood.visible = true;
    serving.visible = true;
    eating = null;
    const objective = 'Dinner at the Harvester Flagon — eat, drink, hear the rumours';
    if (typeof ctx.setObjective === 'function') ctx.setObjective(objective, 60000);
    if (typeof ctx.setPhase === 'function') ctx.setPhase(2);
    return {
      pos: [table.seatX, table.seatZ],
      heading: table.heading,
      mode: 'walk',
      pose: 'sit',
      expression: 'warm',
      camYaw: table.heading + Math.PI + 0.55, // three-quarter view: diners + lanterns
      camPitch: 0.24,
      camDist: 10,
      camLook: 1.4,
      fov: 50,
      phase: 2, // dusk
      objective,
    };
  }

  const debug = {
    restaurants: DEFS.map((d) => ({ id: d.id, name: d.name, x: d.x, z: d.z })),
    menu: (id) => {
      const def = DEFS.find((d) => d.id === id);
      return def ? def.fullMenu.map((item) => ({ ...item })) : [];
    },
    buffs: () => activeBuffs(),
    rations: () => section.rations,
    beer: () => ({ count: beerCountNow(), limit: BEER_LIMIT, daypart: daypartKey() }),
    order: (villageId, itemName) => {
      const rest = restaurants.find((r) => r.def.id === villageId);
      const item = rest && rest.def.fullMenu.find((i) => i.name === itemName);
      return item ? orderItem(rest, item) : false;
    },
    eatRation,
    openPanel: (id) => {
      const rest = restaurants.find((r) => r.def.id === id);
      if (rest) openPanel(rest);
      return Boolean(rest);
    },
  };

  return { group, step, interact, key, moveOverride: () => false, stage, debug };
}
