// SOLSTICE MERIDIAN — partner gear: 176 catalogued tack/armour pieces for
// the horse (60), dog (36) and eagle (80). Every piece is a real parametric
// overlay (colour pair + 1 of 6 geometry styles + trim variant) worn on the
// partner in the world. Sources: shop (buyable with SOL), quest rewards,
// Solstice Festival prizes, and valley-legend pieces locked behind the
// legends fates in store.legends.fates (claimable in the panel once the
// fate is sealed). Key U opens the panel. English UI. Local build only.
//
// Partner groups are not in ctx, so they are found in the scene graph:
// partnersWildlife gives each partner a nameplate Sprite with renderOrder
// 20, depthTest off, scale 3.4x0.85, at local y 3.1 (horse) / 1.75 (dog) /
// 2.1 (eagle) — no other module's sprites match that fingerprint. The
// sprite's parent is the partner group (forward = +Z). Inside it, bodyG is
// the first Group child; head/tail/leg pivots are classified by their
// position signatures so head, tail and leg gear follow the partner's own
// animation. Overlays live in this module's own group and copy the partner
// transform each frame (search is throttled and cached); nothing is
// parented into the sibling hierarchy.
//
// Contract: createPartnerGear(ctx) ->
//   {group, step, interact:()=>null, key, moveOverride:()=>false, stage, debug}
import * as THREE from '../vendor/three.module.min.js';

const STAT_KEYS = ['protection', 'speed', 'stamina', 'carry', 'tracking'];
const STAT_LABEL = {
  protection: 'Protection', speed: 'Speed', stamina: 'Stamina',
  carry: 'Carry', tracking: 'Tracking',
};
const SPECIES = ['horse', 'dog', 'eagle'];
const SPECIES_LABEL = { horse: 'Horse', dog: 'Dog', eagle: 'Eagle' };
// Nameplate local heights in partnersWildlife (the identification key).
const PLATE_Y = { horse: 3.1, dog: 1.75, eagle: 2.1 };

// 20 prestige-ordered themes; a slot of N pieces samples them evenly, so
// the last (legend) pieces always carry the legend themes and matching
// indices across slots form a coherent set.
const THEMES = [
  ['Vale', 0x8a5a34, 0xf2d492], ['Amber Harvest', 0xd9a441, 0x5c7a3a],
  ['Meridian Blue', 0x2c4a7c, 0xf4c44e], ['Buffalo Ranch', 0x9a6a3e, 0x3ec6b8],
  ['Riverlight', 0x2e7a5c, 0xf2d24e], ['Pinewatch', 0x2e5238, 0xd8b078],
  ['Heliostat Brass', 0xb08a3e, 0x46586e], ['Sundial Crimson', 0xa63a2e, 0xffd24e],
  ['Corral Iron', 0x4a4a52, 0xc9a24e], ['Dustroad Scarlet', 0xb01e3c, 0x2e2a26],
  ['Starfall Violet', 0x4a2e7c, 0x9ad6ff], ['Nightwatch', 0x1c1c26, 0x8a6ec9],
  ['Festival Ribbon', 0x6e2e8c, 0xff6ea8], ['Courier Guild', 0x14555c, 0xffd24e],
  ['Warbanner', 0x7a1e1e, 0xffb84e], ['Guardian White', 0xf4eedd, 0xffc23e],
  ['Alien-Thread', 0x1e5c5c, 0x9a6eff], ['Laser-Trim', 0x22222c, 0xff3a3a],
  ['Bigfoot Pine', 0x2e4630, 0x8a6a42], ['Solstice Crown', 0x8c6a1e, 0xffe9b0],
];
// Legend fates as written by legendsCalendar: store.legends.fates.ufo is
// 'guardian'|'cooperate'|'fight', .bigfoot is 'cooperate'|'kill'.
const FATES = [
  ['ufo', 'guardian', 'Seal the Guardian of the Valley fate at the December summit'],
  ['ufo', 'cooperate', 'Cooperate with the visitors at the December summit'],
  ['ufo', 'fight', 'Fight the visitors at the December summit'],
  ['bigfoot', 'cooperate', 'Protect the Giant of the Pines in the October forest'],
  ['bigfoot', 'kill', 'Defeat the Giant of the Pines in the October forest'],
];

// Slot definitions: count, label, 6 style nouns (style = index % 6, each a
// different geometry), stat profile weights [protection,speed,stamina,
// carry,tracking] scaled by tier.
const SLOT_DEFS = {
  horse: {
    saddle: { n: 12, label: 'Saddle', profile: [2, 1, 4, 5, 0],
      nouns: ['Trail Saddle', 'War Saddle', 'Courier Saddle', 'Knight Saddle', 'Festival Saddle', 'Banner Saddle'] },
    neck: { n: 12, label: 'Neck armour', profile: [5, 0, 2, 0, 0],
      nouns: ['Neck Bands', 'Neck Plates', 'Gorget Rings', 'Crinet Armour', 'Mane Guard', 'War Crinet'] },
    head: { n: 12, label: 'Head / chamfron', profile: [5, 0, 1, 0, 2],
      nouns: ['Chamfron', 'Plumed Chamfron', 'Brow Guard', 'War Mask', 'Festival Plume', 'Crown Chamfron'] },
    legs: { n: 12, label: 'Leg gear', profile: [3, 5, 3, 0, 0],
      nouns: ['Leg Bands', 'Shin Guards', 'Greaves', 'Spiked Greaves', 'Ribbon Wraps', 'War Greaves'] },
    tail: { n: 12, label: 'Tail gear', profile: [2, 2, 1, 1, 1],
      nouns: ['Tail Ribbons', 'Tail Rings', 'Ribbon Braid', 'Tail Armour', 'Festival Streamers', 'War Tail Guard'] },
  },
  dog: {
    collar: { n: 10, label: 'Collar', profile: [3, 1, 2, 0, 5],
      nouns: ['Spiked Collar', 'Studded Collar', 'Tracker Collar', 'War Collar', 'Festival Collar', 'Guardian Collar'] },
    neck: { n: 8, label: 'Neck protection', profile: [5, 0, 2, 0, 1],
      nouns: ['Throat Guard', 'Chest Plate', 'Layered Gorget', 'Ranger Guard', 'Festival Bib', 'War Gorget'] },
    legs: { n: 8, label: 'Leg gear', profile: [2, 5, 3, 0, 2],
      nouns: ['Paw Wraps', 'Leg Bands', 'Shin Guards', 'Spiked Wraps', 'Ribbon Wraps', 'War Greaves'] },
    armour: { n: 10, label: 'Armour', profile: [5, 0, 2, 4, 0],
      nouns: ['Back Plate', 'Side Barding', 'Segmented Armour', 'Ranger Harness', 'Festival Barding', 'War Barding'] },
  },
  eagle: {
    chest: { n: 20, label: 'Chest', profile: [5, 1, 2, 3, 1],
      nouns: ['Chest Bib', 'Chevron Plate', 'Scout Harness', 'War Bib', 'Festival Bib', 'Guardian Breastplate'] },
    neck: { n: 20, label: 'Neck ruff', profile: [4, 1, 2, 0, 2],
      nouns: ['Neck Ruff', 'Feather Ruff', 'Layered Ruff', 'Ranger Ruff', 'Festival Ruff', 'War Ruff'] },
    head: { n: 20, label: 'Head crest', profile: [3, 1, 1, 0, 5],
      nouns: ['Crest', 'Plumed Crest', 'Brow Band', 'War Crest', 'Festival Crest', 'Crown Crest'] },
    legs: { n: 20, label: 'Leg jesses', profile: [2, 3, 3, 2, 4],
      nouns: ['Jesses', 'Bell Jesses', 'Ribbon Jesses', 'Tracker Jesses', 'Festival Bells', 'Guardian Jesses'] },
  },
};
const SLOTS = Object.fromEntries(SPECIES.map((s) => [s, Object.keys(SLOT_DEFS[s])]));

// Deterministic catalog: 60 + 36 + 80 = 176 pieces. Per slot the top
// pieces are locked (legend x3 for eagle slots, x1 otherwise, then one
// quest and one festival piece); the rest are shop-buyable.
function buildCatalog() {
  const items = [];
  let fateCursor = 0;
  for (const species of SPECIES) {
    for (const slot of SLOTS[species]) {
      const def = SLOT_DEFS[species][slot];
      const legendCount = def.n >= 20 ? 3 : 1;
      for (let i = 0; i < def.n; i++) {
        const tier = def.n > 1 ? i / (def.n - 1) : 0;
        const theme = THEMES[Math.round(tier * (THEMES.length - 1))];
        const style = i % 6;
        const fromTop = def.n - 1 - i;
        let source = 'shop', requirement = '', fate = null;
        if (fromTop < legendCount) {
          source = 'legend';
          const f = FATES[fateCursor++ % FATES.length];
          fate = { key: f[0], value: f[1] };
          requirement = f[2];
        } else if (fromTop === legendCount) {
          source = 'quest';
          requirement = 'Quest reward — earned helping the valley (not sold)';
        } else if (fromTop === legendCount + 1) {
          source = 'festival';
          requirement = 'Solstice Festival prize (not sold)';
        }
        const stats = {};
        STAT_KEYS.forEach((k, ki) => {
          const jitter = ((i * 7 + ki * 3 + slot.length) % 3) - 1;
          stats[k] = Math.max(0, Math.min(6,
            Math.round(def.profile[ki] * (0.25 + tier * 0.95)) + (def.profile[ki] > 0 ? jitter : 0)));
        });
        items.push({
          id: `${species}-${slot}-${i}`,
          species, slot, index: i, style, variant: Math.floor(i / 6),
          name: `${theme[0]} ${def.nouns[style]}`,
          price: source === 'shop' ? Math.round(40 + tier * tier * 1400 + style * 9)
            : Math.round(500 + tier * 1600),
          colors: [theme[1], theme[2]],
          stats, source, requirement, fate,
        });
      }
    }
  }
  return items;
}
const CATALOG = buildCatalog();
const BY_ID = new Map(CATALOG.map((it) => [it.id, it]));
const SOURCE_LABEL = {
  shop: 'Tack shop', quest: 'Quest reward',
  festival: 'Festival prize', legend: 'Valley legend',
};

// ---- small parametric mesh helpers (own geometry/materials, disposed on
// unequip/replace; nothing shared with meshFactory's cache) ----
function mats(item) {
  const [a, b] = item.colors;
  return {
    a: new THREE.MeshStandardMaterial({ color: a, roughness: 0.68, flatShading: false }),
    b: new THREE.MeshStandardMaterial({ color: b, roughness: 0.5, flatShading: false }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2b2018, roughness: 0.82, flatShading: false }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.32, metalness: 0.8, flatShading: false }),
    gem: new THREE.MeshStandardMaterial({ color: b, roughness: 0.22, emissive: b, emissiveIntensity: 0.45, flatShading: false }),
  };
}
function put(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
  o.castShadow = true; o.receiveShadow = true;
  parent.add(o); return o;
}
const bx = (p, m, w, h, d, x, y, z, rx, ry, rz) => put(p, new THREE.BoxGeometry(w, h, d), m, x, y, z, rx, ry, rz);
const bl = (p, m, r, x, y, z, sx = 1, sy = 1, sz = 1) => {
  const o = put(p, new THREE.SphereGeometry(r, 16, 12), m, x, y, z); o.scale.set(sx, sy, sz); return o;
};
const cy = (p, m, rt, rb, h, x, y, z, rx, ry, rz, seg = 16) =>
  put(p, new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, rx, ry, rz);
const cn = (p, m, r, h, x, y, z, rx, ry, rz, seg = 10) =>
  put(p, new THREE.ConeGeometry(r, h, seg), m, x, y, z, rx, ry, rz);
const tor = (p, m, r, tube, x, y, z, rx, ry, rz, arc) =>
  put(p, new THREE.TorusGeometry(r, tube, 10, 24, arc || Math.PI * 2), m, x, y, z, rx, ry, rz);
// Cone pointing along a direction (spikes around collars/ruffs).
function spike(p, m, r, h, cx, cy2, cz, dir) {
  const o = put(p, new THREE.ConeGeometry(r, h, 9), m,
    cx + dir.x * h * 0.32, cy2 + dir.y * h * 0.32, cz + dir.z * h * 0.32);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(dir.x, dir.y, dir.z).normalize());
  return o;
}
function disposeNode(node) {
  const seenMat = new Set();
  node.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) if (!seenMat.has(m)) { seenMat.add(m); m.dispose(); }
  });
  if (node.parent) node.parent.remove(node);
}

// Anchor geometry copied from partnersWildlife builders (forward = +Z):
// horse bodyY 1.55 top ~2.05, headPivot (0,1.87,1.06), head centre rel
// pivot (0,0.59,0.48); legs x±0.29 z±0.78 len 1.05; tail (0,1.77,-0.97).
// dog bodyY 0.74 top ~1.0, headPivot (0,0.91,0.48); legs x±0.16 z±0.36
// len 0.48; tail (0,0.85,-0.44). eagle body centre (0,0.62,0), head ball
// (0,0.86,0.62), legs x±0.18 z 0.18. Head/neck builders use headPivot-
// relative coords; saddle/armour/chest use body coords; leg builders use
// leg-pivot-relative coords (pivot at hip/shoulder, leg hangs to -len).
const RIG = {
  horse: { head: [0, 1.87, 1.058], tail: [0, 1.77, -0.966],
    legs: [[-0.294, 1.05, 0.782], [0.294, 1.05, 0.782], [-0.294, 1.05, -0.782], [0.294, 1.05, -0.782]] },
  dog: { head: [0, 0.906, 0.483], tail: [0, 0.854, -0.441],
    legs: [[-0.16, 0.48, 0.357], [0.16, 0.48, 0.357], [-0.16, 0.48, -0.357], [0.16, 0.48, -0.357]] },
  eagle: { head: [0, 0, 0], tail: [0, 0.58, -0.85],
    legs: [[-0.18, 0.3, 0.18], [0.18, 0.3, 0.18], [-0.18, 0.3, 0.18], [0.18, 0.3, 0.18]] },
};

const BUILDERS = {
  // ---------- horse ----------
  'horse:saddle'(item) {
    const m = mats(item), g = new THREE.Group(), s = item.style;
    bx(g, m.a, 1.0, 0.1, 1.14, 0, 2.08, 0.02);                         // blanket (covers built-in saddle)
    for (const sx of [-1, 1]) bx(g, m.a, 0.07, 0.58, 0.98, sx * 0.485, 1.73, 0.02, 0, 0, sx * 0.06); // draped sides
    bx(g, m.b, 0.96, 0.03, 0.12, 0, 2.135, -0.48);                     // rear trim strip on the blanket
    bl(g, m.dark, 0.5, 0, 2.24, 0.02, 0.78, 0.34, 0.86);               // rounded seat
    bl(g, m.a, 0.5, 0, 2.38 + s * 0.012, 0.4, 0.64, 0.42, 0.2);        // pommel
    bl(g, m.a, 0.5, 0, 2.4 + (s % 3) * 0.035, -0.4, 0.68, 0.46, 0.2);  // cantle
    bl(g, m.gem, 0.075, 0, 2.52 + s * 0.012, 0.46);                    // pommel gem
    for (const sx of [-1, 1]) {
      bx(g, m.dark, 0.06, 0.78, 0.11, sx * 0.53, 1.62, 0.08);           // stirrup strap
      tor(g, m.metal, 0.13, 0.032, sx * 0.53, 1.14, 0.08, 0, Math.PI / 2, 0); // stirrup
      if (s >= 2) {                                                     // saddlebags
        bx(g, m.a, 0.2, 0.44, 0.52, sx * 0.56, 1.68, -0.34);
        bx(g, m.b, 0.22, 0.1, 0.54, sx * 0.56, 1.92, -0.34);
      }
      if (s === 4) for (let i = 0; i < 4; i++)                         // festival tassels
        cn(g, i % 2 ? m.b : m.a, 0.055, 0.28, sx * 0.5, 1.4, -0.36 + i * 0.24, Math.PI);
    }
    const studs = 4 + item.variant * 2 + (s >= 3 ? 3 : 0);
    for (let i = 0; i < studs; i++)                                     // trim studs along blanket
      bl(g, m.metal, 0.04, -0.44 + (i / Math.max(1, studs - 1)) * 0.88, 2.14, 0.52);
    if (s === 5) {                                                      // banner pole + flag
      cy(g, m.dark, 0.035, 0.035, 1.5, 0.42, 2.82, -0.48);
      bx(g, m.a, 0.05, 0.52, 0.78, 0.42, 3.32, -0.86);
      bx(g, m.b, 0.06, 0.16, 0.78, 0.42, 3.5, -0.86);
    }
    if (s === 1 || s === 3) for (const sx of [-1, 1])                   // war side plates
      bx(g, m.metal, 0.06, 0.5, 0.7, sx * 0.545, 1.82, 0.18, 0, 0, sx * 0.18);
    return [g];
  },
  'horse:neck'(item) {
    const m = mats(item), g = new THREE.Group(), s = item.style;
    const rings = 3 + (s % 3) + item.variant;
    for (let i = 0; i < rings; i++) {                                   // crinet rings up the neck
      const t = rings === 1 ? 0.5 : i / (rings - 1);
      tor(g, i % 2 ? m.b : m.a, 0.26 - t * 0.03, 0.052, 0, t * 0.54, 0.05 + t * 0.3, -1.04);
    }
    bl(g, m.gem, 0.085, 0, -0.04, 0.28);                              // chest medallion
    if (s >= 2) for (const sx of [-1, 1])                               // side cheek plates
      bx(g, m.a, 0.07, 0.52, 0.34, sx * 0.24, 0.3, 0.22, 0.48, 0, sx * 0.15);
    if (s >= 4) {                                                       // mane guard crest
      const crest = bx(g, m.b, 0.085, 0.9, 0.16, 0, 0.5, -0.16, 0.5);
      crest.scale.y = 1 + item.variant * 0.12;
      for (let i = 0; i < 4; i++) cn(g, m.a, 0.07, 0.3, 0, 0.28 + i * 0.2, -0.34 + i * 0.11, -0.5);
    }
    if (s === 1 || s === 5) for (let i = 0; i < 5; i++)                 // front plate scales
      bx(g, m.metal, 0.32 - i * 0.025, 0.16, 0.06, 0, 0.02 + i * 0.13, 0.29 + i * 0.072, 0.42);
    return [g];
  },
  'horse:head'(item) {
    const m = mats(item), g = new THREE.Group(), s = item.style;
    bx(g, m.a, 0.24, 0.44, 0.09, 0, 0.62, 0.75, 0.22);                  // chamfron face plate
    bx(g, m.b, 0.14, 0.06, 0.58, 0, 0.65, 0.95, 0.12);                   // nose strip
    bx(g, m.b, 0.44, 0.1, 0.3, 0, 0.8, 0.58, 0.18);                     // brow band
    bl(g, m.gem, 0.075, 0, 0.72, 0.79);                                // forehead gem
    for (const sx of [-1, 1]) {
      cy(g, m.metal, 0.125, 0.125, 0.06, sx * 0.21, 0.52, 0.5, 0, 0, Math.PI / 2); // cheek discs
      if (s >= 2) cn(g, m.a, 0.095, 0.3, sx * 0.155, 0.92, 0.41, -0.25, 0, -sx * 0.2); // ear guards
      if (s === 3) cn(g, m.metal, 0.05, 0.34, sx * 0.25, 0.72, 0.66, 0.9, 0, -sx * 0.7); // war side spikes
    }
    const plumes = s === 0 ? 0 : s === 4 ? 5 : 1 + (s % 3);
    for (let i = 0; i < plumes; i++) {                                  // plume fan
      const spread = plumes === 1 ? 0 : (i / (plumes - 1) - 0.5) * 0.55;
      cn(g, i % 2 ? m.b : m.a, 0.09, 0.58 + item.variant * 0.12,
        spread * 0.5, 1.12, 0.36 - Math.abs(spread) * 0.12, -0.45, 0, -spread);
    }
    if (s === 5) tor(g, m.gem, 0.22, 0.04, 0, 0.86, 0.46, 1.15);        // crown ring
    return [g];
  },
  'horse:legs': (item) => legGear(item, 1.05, 0.16, 0.19),
  'horse:tail'(item) {
    const m = mats(item), g = new THREE.Group(), s = item.style;
    bx(g, m.a, 0.3, 0.26, 0.34, 0, 0.02, -0.08, 0.2);                   // tail cap
    bl(g, m.gem, 0.08, 0, 0.1, -0.24);
    const ribbons = s === 3 ? 2 : 3 + (s % 3) + item.variant * 2;
    for (let i = 0; i < ribbons; i++) {
      const x = ribbons === 1 ? 0 : (i / (ribbons - 1) - 0.5) * 0.3;
      const len = 0.75 + ((i * 37) % 4) * 0.14;
      bx(g, i % 2 ? m.b : m.a, 0.075, len, 0.032, x, -0.12 - len / 2, -0.2, 0.22, 0, x * 0.5);
    }
    if (s === 1 || s === 3 || s === 5) for (let i = 0; i < 3; i++)      // armour rings down the tail
      tor(g, i % 2 ? m.b : m.metal, 0.115 - i * 0.03, 0.032 - i * 0.004, 0, -0.28 - i * 0.27, -0.087 - i * 0.05, Math.PI / 2 - 0.22);
    if (s === 4) for (const sx of [-1, 1])                              // festival bows
      bx(g, m.b, 0.22, 0.11, 0.055, sx * 0.17, -0.05, -0.21, 0, sx * 0.5, sx * 0.4);
    cn(g, m.b, 0.1, 0.32, 0, -1.02, -0.26, Math.PI + 0.18);            // tip tassel
    return [g];
  },
  // ---------- dog ----------
  'dog:collar'(item) {
    const m = mats(item), g = new THREE.Group(), s = item.style;
    tor(g, m.a, 0.185, 0.045, 0, 0.08, 0.06, -1.0);                     // collar ring
    if (s >= 3) tor(g, m.b, 0.195, 0.03, 0, 0.035, 0.025, -1.0);          // second ring
    const spikes = 8 + s * 2 + item.variant * 3;
    for (let i = 0; i < spikes; i++) {                                  // spikes/studs around the ring
      const th = (i / spikes) * Math.PI * 2;
      if (Math.sin(th) < -0.82) continue;                               // leave the throat clear
      const dir = { x: Math.cos(th), y: Math.sin(th) * 0.51, z: -Math.sin(th) * 0.86 };
      const c = { x: dir.x * 0.185, y: 0.08 + dir.y * 0.185, z: 0.06 + dir.z * 0.185 };
      if (s === 1 || s === 4) bl(g, m.metal, 0.042, c.x, c.y, c.z);     // studs
      else spike(g, m.metal, 0.038, 0.13 + (s === 3 ? 0.04 : 0), c.x, c.y, c.z, dir);
    }
    cy(g, m.gem, 0.06, 0.06, 0.035, 0, -0.085, 0.225, Math.PI / 2 - 0.4); // tag / medallion
    bx(g, m.metal, 0.12, 0.07, 0.05, 0, 0.195, -0.12, -0.5);           // buckle
    if (s === 2) bl(g, m.gem, 0.05, 0.185, 0.11, 0.09);                // tracker light
    if (s === 5) tor(g, m.gem, 0.2, 0.026, 0, 0.095, 0.07, -1.0);       // guardian glow ring
    return [g];
  },
  'dog:neck'(item) {
    const m = mats(item), g = new THREE.Group(), s = item.style;
    const rows = 2 + (s % 3) + item.variant;
    for (let i = 0; i < rows; i++)                                      // layered throat/chest plates
      bx(g, i % 2 ? m.b : m.a, 0.38 - i * 0.03, 0.2, 0.07,
        0, 0.9 - i * 0.11, 0.5 - Math.abs(i - 1) * 0.035 - Math.max(0, i - 2) * 0.05, 0.3);
    for (const sx of [-1, 1])
      bx(g, m.a, 0.07, 0.4, 0.26, sx * 0.2, 0.74, 0.37, 0.3, -sx * 0.38, sx * 0.12); // side guards
    bl(g, m.gem, 0.07, 0, 0.72, 0.52);                                 // chest gem
    if (s === 4) for (let i = 0; i < 5; i++)                            // festival fringe
      cn(g, i % 2 ? m.b : m.a, 0.05, 0.24, -0.18 + i * 0.09, 0.44, 0.42, Math.PI);
    if (s === 5) for (const sx of [-1, 1])
      cn(g, m.metal, 0.045, 0.26, sx * 0.22, 0.92, 0.36, -0.4, 0, -sx * 0.5); // shoulder spikes
    return [g];
  },
  'dog:legs': (item) => legGear(item, 0.48, 0.105, 0.12),
  'dog:armour'(item) {
    const m = mats(item), g = new THREE.Group(), s = item.style;
    bl(g, m.a, 0.5, 0, 0.94, -0.04, 0.56, 0.22, 0.86);                 // rounded back shell
    const strips = 3 + (s % 3);
    for (let i = 0; i < strips; i++) {                                  // segmented strips
      const sz = 0.3 - i * (0.62 / Math.max(1, strips - 1));
      bx(g, i % 2 ? m.b : m.a, 0.5, 0.06, 0.13, 0, 1.04 - Math.pow(Math.abs(sz) / 0.55, 2) * 0.1, sz);
    }
    for (const sx of [-1, 1])
      bx(g, m.a, 0.07, 0.42, 0.78, sx * 0.265, 0.76, -0.04, 0, 0, sx * 0.12); // side skirts
    tor(g, m.dark, 0.238, 0.03, 0, 0.74, 0.2).scale.y = 1.02;           // chest strap
    tor(g, m.dark, 0.238, 0.03, 0, 0.74, -0.24).scale.y = 1.02;         // belly strap
    if (s >= 3) for (let i = 0; i < 4; i++)                             // spine ridge
      cn(g, m.b, 0.06, 0.2, 0, 1.08, 0.28 - i * 0.2, -0.35);
    if (s === 2 || s === 5) for (const sx of [-1, 1])                   // carry pouches
      bx(g, m.b, 0.14, 0.3, 0.4, sx * 0.345, 0.72, -0.18);
    bl(g, m.gem, 0.06, 0, 1.01, 0.34);
    return [g];
  },
  // ---------- eagle (body coords; head ball (0,0.86,0.62), beak z~1.0) ----------
  'eagle:chest'(item) {
    const m = mats(item), g = new THREE.Group(), s = item.style;
    bl(g, m.a, 0.5, 0, 0.62, 0.6, 0.44, 0.5, 0.18);                    // curved chest bib shell
    const rows = 2 + (s % 3);
    for (let i = 0; i < rows; i++) {                                    // chevron strips
      const cy2 = 0.745 - i * 0.075;
      for (const sx of [-1, 1])
        bx(g, i % 2 ? m.b : m.metal, 0.26, 0.07, 0.05,
          sx * 0.125, cy2, 0.632 - Math.abs(cy2 - 0.62) * 0.12, 0.3, 0, sx * 0.5);
    }
    bl(g, m.gem, 0.08, 0, 0.62, 0.66);                                  // heart gem
    for (const sx of [-1, 1]) {                                         // wing-root guards
      bl(g, m.a, 0.15, sx * 0.3, 0.76, 0.22, 1, 0.75, 1.25);
      if (s >= 3) cn(g, m.b, 0.06, 0.26, sx * 0.38, 0.9, 0.14, -0.5, 0, -sx * 0.4);
    }
    if (s === 2 || s === 5) bx(g, m.b, 0.28, 0.24, 0.14, 0, 0.38, 0.36, 0.3); // message pouch
    if (s === 4) for (let i = 0; i < 5; i++)                            // festival fringe
      cn(g, i % 2 ? m.b : m.a, 0.045, 0.24, -0.16 + i * 0.08, 0.3, 0.5, Math.PI);
    return [g];
  },
  'eagle:neck'(item) {
    const m = mats(item), g = new THREE.Group(), s = item.style;
    tor(g, m.a, 0.29, 0.075, 0, 0.8, 0.4, -0.42);                       // ruff ring
    tor(g, m.b, 0.255, 0.045, 0, 0.88, 0.48, -0.42);                    // inner trim ring
    const feathers = 9 + s * 2 + item.variant * 2;
    for (let i = 0; i < feathers; i++) {                                // feather spikes sweeping back
      const th = (i / feathers) * Math.PI * 2;
      const dir = { x: Math.cos(th), y: Math.sin(th) * 0.9, z: -Math.sin(th) * 0.42 - 0.55 };
      const c = { x: Math.cos(th) * 0.3, y: 0.8 + Math.sin(th) * 0.28, z: 0.4 - Math.sin(th) * 0.13 };
      spike(g, i % 2 ? m.b : m.a, 0.048, 0.24 + (s >= 4 ? 0.08 : 0), c.x, c.y, c.z, dir);
    }
    if (s === 5) tor(g, m.gem, 0.315, 0.03, 0, 0.78, 0.37, -0.42);
    return [g];
  },
  'eagle:head'(item) {
    const m = mats(item), g = new THREE.Group(), s = item.style;
    tor(g, m.a, 0.265, 0.042, 0, 0.93, 0.59, -0.42);                    // brow band
    bl(g, m.gem, 0.065, 0, 1.0, 0.84);                                  // forehead gem
    bx(g, m.metal, 0.11, 0.055, 0.26, 0, 0.92, 0.9, 0.35);             // beak guard
    for (const sx of [-1, 1])
      cy(g, m.b, 0.09, 0.09, 0.05, sx * 0.285, 0.84, 0.62, 0, 0, Math.PI / 2); // cheek discs
    const crest = s === 2 ? 0 : 1 + (s % 3) + (s === 4 ? 3 : 0);
    for (let i = 0; i < crest; i++) {                                   // crest fan
      const spread = crest === 1 ? 0 : (i / (crest - 1) - 0.5) * 0.7;
      cn(g, i % 2 ? m.b : m.a, 0.07, 0.4 + item.variant * 0.07,
        spread * 0.42, 1.24, 0.52 - Math.abs(spread) * 0.1, -0.55, 0, -spread);
    }
    if (s === 5) tor(g, m.gem, 0.17, 0.035, 0, 1.12, 0.55, 1.25);       // crown ring
    if (s === 3) for (const sx of [-1, 1])
      cn(g, m.metal, 0.045, 0.28, sx * 0.29, 1.02, 0.5, -0.6, 0, -sx * 0.6); // war horns
    return [g];
  },
  'eagle:legs'(item) {
    const m = mats(item), g = new THREE.Group(), s = item.style;
    for (const sx of [-1, 1]) {
      tor(g, m.a, 0.085, 0.03, sx * 0.18, 0.32, 0.2, Math.PI / 2 - 0.3); // jess ring
      bx(g, m.a, 0.07, 0.26, 0.03, sx * 0.18, 0.15, 0.1, 0.25);         // hanging strap
      const bells = 1 + (s % 3) + (s === 4 ? 2 : 0);
      for (let i = 0; i < bells; i++)
        bl(g, i % 2 ? m.b : m.gem, 0.048, sx * 0.18 + (i - (bells - 1) / 2) * 0.085, 0.075, 0.14);
      if (s === 2 || s === 4) for (let i = 0; i < 3; i++)               // ribbon streamers
        bx(g, i % 2 ? m.b : m.a, 0.05, 0.26, 0.02, sx * 0.18 + (i - 1) * 0.07, 0.13, 0.02, 0.5, 0, (i - 1) * 0.3);
      if (s >= 3) tor(g, m.metal, 0.07, 0.022, sx * 0.18, 0.15, 0.155, Math.PI / 2 - 0.3); // talon ring
    }
    return [g];
  },
};
// Shared quadruped leg gear: one sub-group per leg pivot so bands swing
// with the partner's gait. len = leg length, r = band radius, w = plate w.
function legGear(item, len, r, w) {
  const m = mats(item), s = item.style, nodes = [];
  for (let leg = 0; leg < 4; leg++) {
    const g = new THREE.Group();
    tor(g, m.a, r * 0.82, r * 0.26, 0, -len * 0.26, 0, Math.PI / 2);    // upper band
    tor(g, m.b, r * 0.62, r * 0.21, 0, -len * 0.74, 0, Math.PI / 2);    // lower band
    if (s >= 1) bx(g, m.a, w * 0.82, len * 0.5, 0.05, 0, -len * 0.52, r * 0.72, 0.12); // shin plate
    if (s >= 2) for (const sx of [-1, 1])                               // greave side plates
      bx(g, m.a, 0.045, len * 0.48, w * 0.82, sx * r * 0.72, -len * 0.52, 0, 0, 0, -sx * 0.08);
    bl(g, m.gem, r * 0.3, 0, -len * 0.44, r * 0.95);                    // knee gem
    if (s === 3 || s === 5) for (let i = 0; i < 4; i++) {               // spikes around upper band
      const th = (i / 4) * Math.PI * 2 + 0.4;
      spike(g, m.metal, r * 0.2, r * 0.7, Math.cos(th) * r * 0.82, -len * 0.26,
        Math.sin(th) * r * 0.82, { x: Math.cos(th), y: 0.15, z: Math.sin(th) });
    }
    if (s === 4) for (const sx of [-1, 1])                              // ribbon bows
      bx(g, m.b, w * 0.75, Math.max(0.05, len * 0.1), 0.035, sx * r * 0.95, -len * 0.3, 0, 0, sx * 0.6, sx * 0.45);
    tor(g, m.metal, r * 0.72, r * 0.18, 0, -len * 0.94, r * 0.18, Math.PI / 2); // shoe / paw ring
    nodes.push(g);
  }
  return nodes;
}
// Which anchor each slot hangs from.
const SLOT_ANCHOR = {
  horse: { saddle: 'body', neck: 'head', head: 'head', legs: 'legs', tail: 'tail' },
  dog: { collar: 'head', neck: 'body', legs: 'legs', armour: 'body' },
  eagle: { chest: 'body', neck: 'body', head: 'body', legs: 'body' },
};

const esc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');
const hexCss = (c) => `#${c.toString(16).padStart(6, '0')}`;
const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

export function createPartnerGear(ctx = {}) {
  const state = ctx.state || {};
  const store = isObj(ctx.store) ? ctx.store : (ctx.store = {});
  const say = (t, ms) => { try { ctx.say && ctx.say(t, ms); } catch (e) { /* optional */ } };

  // ---- sanitise persisted gear ----
  const raw = isObj(store.partnerGear) ? store.partnerGear : {};
  const owned = new Set((Array.isArray(raw.owned) ? raw.owned : [])
    .filter((id) => BY_ID.has(id)));
  const cleanEquipped = (src) => {
    const out = {};
    for (const species of SPECIES) {
      out[species] = {};
      const rec = isObj(src) && isObj(src[species]) ? src[species] : {};
      for (const slot of SLOTS[species]) {
        const id = rec[slot];
        out[species][slot] = BY_ID.has(id) && BY_ID.get(id).species === species
          && BY_ID.get(id).slot === slot ? id : null;
      }
    }
    return out;
  };
  let equipped = cleanEquipped(raw.equipped);
  for (const species of SPECIES)
    for (const slot of SLOTS[species])
      if (equipped[species][slot]) owned.add(equipped[species][slot]);
  let loadouts = [0, 1, 2].map((i) => {
    const entry = Array.isArray(raw.loadouts) ? raw.loadouts[i] : null;
    return isObj(entry) ? cleanEquipped(entry) : null;
  });

  function persist() {
    store.partnerGear = {
      owned: [...owned],
      equipped: JSON.parse(JSON.stringify(equipped)),
      loadouts: JSON.parse(JSON.stringify(loadouts)),
    };
    if (!ctx.shot && typeof ctx.save === 'function') {
      try { ctx.save(); } catch (e) { /* save optional */ }
    }
  }

  // ---- overlay anchors ----
  const group = new THREE.Group(); group.name = 'partnerGear';
  const anchors = {};   // species -> {root, body, head, tail, legs[4]}
  const slotNodes = {}; // species -> slot -> [nodes]
  for (const species of SPECIES) {
    const root = new THREE.Group(); root.name = `partnerGear-${species}`;
    root.visible = false;
    const body = new THREE.Group(); root.add(body);
    const mk = (pos) => {
      const a = new THREE.Group(); a.position.set(pos[0], pos[1], pos[2]);
      body.add(a); return a;
    };
    anchors[species] = {
      root, body,
      head: mk(RIG[species].head), tail: mk(RIG[species].tail),
      legs: RIG[species].legs.map(mk),
    };
    group.add(root);
    slotNodes[species] = {};
  }

  function rebuildSlot(species, slot) {
    for (const node of slotNodes[species][slot] || []) disposeNode(node);
    slotNodes[species][slot] = [];
    const id = equipped[species][slot];
    if (!id) return;
    const item = BY_ID.get(id);
    const nodes = BUILDERS[`${species}:${slot}`](item);
    const anchorKind = SLOT_ANCHOR[species][slot];
    nodes.forEach((node, i) => {
      const parent = anchorKind === 'legs' ? anchors[species].legs[i % 4]
        : anchors[species][anchorKind];
      parent.add(node);
    });
    slotNodes[species][slot] = nodes;
  }
  function rebuildAll() {
    for (const species of SPECIES)
      for (const slot of SLOTS[species]) rebuildSlot(species, slot);
  }

  // ---- stats (published; light bonuses) ----
  function totalsFor(species) {
    const t = Object.fromEntries(STAT_KEYS.map((k) => [k, 0]));
    for (const slot of SLOTS[species]) {
      const item = BY_ID.get(equipped[species][slot]);
      if (item) for (const k of STAT_KEYS) t[k] += item.stats[k];
    }
    return t;
  }
  function publishStats() {
    // Honest integration point: totals are published for partner/pack
    // systems to read. No backpack module currently reads carry, so it is
    // a published pack-capacity bonus value, not yet an applied one.
    state.partnerGearStats = {
      horse: totalsFor('horse'), dog: totalsFor('dog'), eagle: totalsFor('eagle'),
    };
    return state.partnerGearStats;
  }

  // ---- equip / buy / claim ----
  function fateSealed(item) {
    if (!item.fate) return false;
    const fates = isObj(store.legends) && isObj(store.legends.fates)
      ? store.legends.fates : {};
    return fates[item.fate.key] === item.fate.value;
  }
  function equip(id, opts = {}) {
    const item = BY_ID.get(id);
    if (!item || !owned.has(id)) return false;
    equipped[item.species][item.slot] = id;
    rebuildSlot(item.species, item.slot);
    publishStats(); persist();
    if (!opts.quiet) say(`${item.name} equipped on your ${item.species}. Press U for partner gear.`, 3400);
    return true;
  }
  function unequip(species, slot) {
    if (!equipped[species] || !equipped[species][slot]) return false;
    equipped[species][slot] = null;
    rebuildSlot(species, slot);
    publishStats(); persist();
    return true;
  }
  function buy(id) {
    const item = BY_ID.get(id);
    if (!item || owned.has(id) || item.source !== 'shop') return false;
    let paid = false;
    if (typeof ctx.spendSol === 'function') paid = ctx.spendSol(item.price, item.name);
    else if (Number.isFinite(state.sol) && state.sol >= item.price) {
      state.sol -= item.price; paid = true;
    } else say(`Not enough SOL for ${item.name} (${item.price} SOL).`, 3600);
    if (!paid) return false;
    owned.add(id);
    equip(id, { quiet: true });
    say(`Bought & equipped ${item.name} (−${item.price} SOL)`, 4200);
    return true;
  }
  function claim(id) {
    const item = BY_ID.get(id);
    if (!item || owned.has(id) || item.source !== 'legend' || !fateSealed(item)) return false;
    owned.add(id);
    equip(id, { quiet: true });
    say(`Legend claimed: ${item.name} — your ${item.species} wears the fate you sealed.`, 5200);
    return true;
  }
  function grant(id, opts = {}) {
    if (!BY_ID.has(id)) return false;
    owned.add(id); persist();
    if (!opts.quiet) say(`New partner gear: ${BY_ID.get(id).name} — press U to equip.`, 4600);
    return true;
  }

  // ---- find partner groups in the scene (nameplate fingerprint) ----
  const found = { horse: null, dog: null, eagle: null }; // {group, bodyG, head, tail, legs}
  function classifyRig(partnerGroup, species) {
    const bodyG = partnerGroup.children.find((c) => c.isGroup) || null;
    const rig = { group: partnerGroup, bodyG, head: null, tail: null, legs: [] };
    if (!bodyG || species === 'eagle') return rig;
    const pivots = bodyG.children.filter((c) => c.isGroup);
    for (const p of pivots) {
      const { x, y, z } = p.position;
      if (Math.abs(x) < 0.02 && z > 0.3 && y > 0.7) rig.head = p;
      else if (Math.abs(x) < 0.02 && z < -0.3) rig.tail = p;
      else if (Math.abs(x) > 0.05 && y < 1.2) rig.legs.push(p);
    }
    // Builder order: front-left, front-right, rear-left, rear-right.
    rig.legs.sort((a, b) => (b.position.z - a.position.z) || (a.position.x - b.position.x));
    if (rig.legs.length !== 4) rig.legs = [];
    return rig;
  }
  function findPartners() {
    if (!ctx.scene || typeof ctx.scene.traverse !== 'function') return found;
    const hits = {};
    ctx.scene.traverse((o) => {
      if (!o.isSprite || o.renderOrder !== 20 || !o.parent) return;
      if (Math.abs(o.scale.x - 3.4) > 0.05 || Math.abs(o.scale.y - 0.85) > 0.05) return;
      if (Math.abs(o.position.x) > 0.02 || Math.abs(o.position.z) > 0.02) return;
      if (!o.material || o.material.depthTest !== false) return;
      for (const species of SPECIES) {
        if (Math.abs(o.position.y - PLATE_Y[species]) < 0.05 && !hits[species])
          hits[species] = o.parent;
      }
    });
    for (const species of SPECIES) {
      if (hits[species] && (!found[species] || found[species].group !== hits[species]))
        found[species] = classifyRig(hits[species], species);
    }
    return found;
  }
  const _pos = new THREE.Vector3(), _quat = new THREE.Quaternion(), _scale = new THREE.Vector3();
  function syncAnchors() {
    for (const species of SPECIES) {
      const rig = found[species], anchor = anchors[species];
      if (!rig || !rig.group.parent) { anchor.root.visible = false; continue; }
      rig.group.getWorldPosition(_pos);
      rig.group.getWorldQuaternion(_quat);
      rig.group.getWorldScale(_scale);
      anchor.root.position.copy(_pos);
      anchor.root.quaternion.copy(_quat);
      anchor.root.scale.copy(_scale);
      anchor.root.visible = rig.group.visible !== false;
      if (rig.bodyG) {
        anchor.body.position.y = rig.bodyG.position.y;
        anchor.body.rotation.x = rig.bodyG.rotation.x;
      }
      if (rig.head) anchor.head.rotation.x = rig.head.rotation.x;
      if (rig.tail) anchor.tail.rotation.y = rig.tail.rotation.y;
      rig.legs.forEach((pivot, i) => {
        if (anchor.legs[i]) anchor.legs[i].rotation.x = pivot.rotation.x;
      });
    }
  }

  let searchAcc = 1; // search on the first step, then throttle to 10 Hz
  function step(dt) {
    searchAcc += Number.isFinite(dt) ? dt : 0;
    const missing = SPECIES.some((s) => !found[s] || !found[s].group.parent);
    if (missing && searchAcc >= 0.1) { searchAcc = 0; findPartners(); }
    syncAnchors();
  }

  // ---- panel UI (Key U) ----
  const view = { species: 'horse', slot: 'saddle' };
  let panelRoot = null, panelOurs = false;
  const partnerName = (species) => {
    const rec = isObj(store.partners) && isObj(store.partners[species])
      ? store.partners[species] : {};
    return rec.name ? `${rec.name} (${species})` : `Your ${species}${rec.tamed ? '' : ' — not yet tamed'}`;
  };
  const swatches = (item) => item.colors.map((c) =>
    `<span style="display:inline-block;width:16px;height:16px;border-radius:50%;` +
    `background:${hexCss(c)};border:2px solid rgba(255,243,214,.7);vertical-align:-3px;margin-right:3px"></span>`).join('');
  const statsLine = (item) => STAT_KEYS.filter((k) => item.stats[k] > 0)
    .map((k) => `${STAT_LABEL[k]} +${item.stats[k]}`).join(' · ') || 'No stat bonus';
  const totalsLine = (species) => {
    const t = totalsFor(species);
    return STAT_KEYS.map((k) => `${STAT_LABEL[k]} <b>${t[k]}</b>`).join(' · ');
  };

  function itemCard(item) {
    const isEquipped = equipped[item.species][item.slot] === item.id;
    const isOwned = owned.has(item.id);
    let action;
    if (isEquipped) action = '<span class="gold">Worn now</span>';
    else if (isOwned) action = `<button data-act="equip" data-id="${item.id}">Equip</button>`;
    else if (item.source === 'shop')
      action = `<button data-act="buy" data-id="${item.id}">Buy &amp; equip — ${item.price} SOL</button>`;
    else if (item.source === 'legend' && fateSealed(item))
      action = `<button data-act="claim" data-id="${item.id}">Claim legend &amp; equip</button>`;
    else action = `<button disabled>Locked</button> <span class="muted">${esc(item.requirement)}</span>`;
    return `<div class="card" style="margin:0${isEquipped ? ';border-color:#ffd166' : ''}">` +
      `<div>${swatches(item)}<b>${esc(item.name)}</b></div>` +
      `<div class="muted">${esc(SOURCE_LABEL[item.source])}` +
      `${isOwned ? ' · owned' : item.source === 'shop' ? ` · ${item.price} SOL` : ''}</div>` +
      `<div class="muted">${statsLine(item)}</div>` +
      `<div style="margin-top:6px">${action}</div></div>`;
  }

  function panelHtml() {
    const species = view.species;
    if (!SLOTS[species].includes(view.slot)) view.slot = SLOTS[species][0];
    const sol = Number.isFinite(state.sol) ? Math.floor(state.sol) : '?';
    const tabs = SPECIES.map((s) => {
      const count = CATALOG.filter((it) => it.species === s && owned.has(it.id)).length;
      const total = CATALOG.filter((it) => it.species === s).length;
      return `<button data-act="species" data-id="${s}"${s === species ? '' : ' class="ghost"'}>` +
        `${SPECIES_LABEL[s]} ${count}/${total}</button>`;
    }).join('');
    const slotRows = SLOTS[species].map((slot) => {
      const item = BY_ID.get(equipped[species][slot]);
      return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px 0">` +
        `<span><b>${esc(SLOT_DEFS[species][slot].label)}:</b> ` +
        `${item ? `${swatches(item)}${esc(item.name)}` : '<span class="muted">nothing worn</span>'}</span>` +
        `<span><button data-act="slot" data-id="${slot}"${slot === view.slot ? '' : ' class="ghost"'}>Browse</button>` +
        `${item ? `<button data-act="unequip" data-id="${slot}" class="ghost">Unequip</button>` : ''}</span></div>`;
    }).join('');
    const grid = CATALOG
      .filter((it) => it.species === species && it.slot === view.slot)
      .map(itemCard).join('');
    const loadoutCards = loadouts.map((entry, i) => {
      const summary = entry ? SPECIES.map((s) => {
        const worn = SLOTS[s].filter((slot) => entry[s][slot]).length;
        return `${SPECIES_LABEL[s]} ${worn}/${SLOTS[s].length}`;
      }).join(' · ') : '<span class="muted">Empty — save what your partners wear now.</span>';
      return `<div class="card" style="margin:0"><b>Favourite loadout ${i + 1}</b>` +
        `<div class="muted" style="margin:4px 0">${summary}</div>` +
        `<button data-act="loadout-save" data-id="${i}">Save current</button>` +
        `${entry ? `<button data-act="loadout-apply" data-id="${i}" class="ghost">Apply</button>` : ''}</div>`;
    }).join('');
    return `<div style="width:min(520px,92vw);max-height:calc(100vh - 130px);overflow:auto;padding-right:4px">` +
      `<p class="muted">War-tack and finery for your partners — every piece is worn live ` +
      `in the world. You carry <b>${sol} SOL</b>. Collection: <b>${owned.size} / ${CATALOG.length}</b> pieces.</p>` +
      `<div>${tabs}</div>` +
      `<h3>${esc(partnerName(species))} — worn now</h3>${slotRows}` +
      `<p class="muted">Totals: ${totalsLine(species)}</p>` +
      `<h3>${esc(SLOT_DEFS[species][view.slot].label)} (${SLOT_DEFS[species][view.slot].n} pieces)</h3>` +
      `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:8px">${grid}</div>` +
      `<h3>Favourite loadouts (all partners)</h3>` +
      `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:8px">${loadoutCards}</div>` +
      `<p class="muted">Stats are light bonuses, published in state.partnerGearStats for ` +
      `partner systems to read. Carry is published as a pack-capacity bonus value; no pack ` +
      `module reads it yet, so it does not change your pack today. Legend pieces unlock ` +
      `when their fate is sealed; quest and festival pieces must be earned.</p></div>`;
  }
  function rerender() {
    if (panelRoot && panelOurs && ctx.ui && ctx.ui.isOpen())
      panelRoot.innerHTML = panelHtml();
  }
  function openPanel() {
    if (!ctx.ui || !ctx.ui.open) { say('Partner gear: press U near your partners to dress them.'); return; }
    panelOurs = true;
    ctx.ui.open('Partner Gear — 176 pieces', panelHtml(), (root, close) => {
      panelRoot = root;
      root.addEventListener('click', (ev) => {
        const btn = ev.target.closest ? ev.target.closest('button[data-act]') : null;
        if (!btn || btn.disabled) return;
        const { act, id } = btn.dataset;
        if (act === 'species') { view.species = id; view.slot = SLOTS[id][0]; }
        else if (act === 'slot') view.slot = id;
        else if (act === 'equip') equip(id);
        else if (act === 'buy') buy(id);
        else if (act === 'claim') claim(id);
        else if (act === 'unequip') unequip(view.species, id);
        else if (act === 'loadout-save') {
          loadouts[Number(id)] = JSON.parse(JSON.stringify(equipped));
          persist(); say(`Loadout ${Number(id) + 1} saved for all partners.`, 3000);
        } else if (act === 'loadout-apply') {
          const entry = loadouts[Number(id)];
          let worn = 0, wanted = 0;
          if (entry) {
            for (const s of SPECIES) for (const slot of SLOTS[s]) {
              const want = entry[s][slot];
              if (!want) continue;
              wanted++;
              if (owned.has(want)) { equipped[s][slot] = want; rebuildSlot(s, slot); worn++; }
            }
            publishStats(); persist();
            say(wanted === 0 ? `Loadout ${Number(id) + 1} is empty.`
              : `Loadout ${Number(id) + 1}: ${worn}/${wanted} pieces owned and worn.`, 3600);
          }
        } else if (act === 'close') { panelOurs = false; close(); return; }
        rerender();
      });
    });
  }

  // ---- stage: war-horse showcase (in-session only; persist never saves
  // in shot mode, and the showcase grant is not written to the real save) --
  function stage(name) {
    if (name !== 'gear') return null;
    const showcase = {
      horse: { saddle: 10, neck: 9, head: 11, legs: 9, tail: 10 },
      dog: { collar: 8, neck: 6, legs: 6, armour: 8 },
      eagle: { chest: 17, neck: 16, head: 18, legs: 16 },
    };
    for (const species of SPECIES)
      for (const slot of SLOTS[species]) {
        const id = `${species}-${slot}-${showcase[species][slot]}`;
        owned.add(id);
        equipped[species][slot] = id;
        rebuildSlot(species, slot);
      }
    publishStats(); persist(); // no-op save while ctx.shot
    if (panelOurs && ctx.ui && ctx.ui.isOpen()) { ctx.ui.close(); panelOurs = false; }
    findPartners(); syncAnchors();
    const horse = found.horse && found.horse.group;
    if (horse) { horse.position.set(214, horse.position.y, 222); horse.rotation.y = 0.9; }
    const hx = horse ? horse.position.x : 238;
    const hz = horse ? horse.position.z : 188;
    const hh = horse ? horse.rotation.y : 0.6;
    // Player at the horse's front-right quarter, facing it; camera behind
    // the player's shoulder so saddle, neck, head, legs and tail all read.
    const fx = Math.sin(hh), fz = Math.cos(hh);
    const rx = Math.cos(hh), rz = -Math.sin(hh);
    const px = hx + rx * 3.6 + fx * 1.4, pz = hz + rz * 3.6 + fz * 1.4;
    const heading = Math.atan2(hx - px, hz - pz);
    const objective = 'War-horse tack — every piece visible';
    try { ctx.setObjective && ctx.setObjective(objective, 60000); } catch (e) { /* optional */ }
    return {
      pos: [px, pz], heading, mode: 'walk', pose: 'stand', expression: 'warm',
      camYaw: heading + Math.PI - 0.5, camPitch: 0.12, camDist: 7.5,
      camLook: 1.7, camHeight: 0.6, camSide: 0.8, fov: 50, phase: 1,
      objective,
    };
  }

  rebuildAll();
  publishStats();
  persist();
  findPartners();
  syncAnchors();

  const counts = {};
  for (const species of SPECIES) {
    counts[species] = { total: 0 };
    for (const slot of SLOTS[species]) {
      counts[species][slot] = CATALOG
        .filter((it) => it.species === species && it.slot === slot).length;
      counts[species].total += counts[species][slot];
    }
  }
  counts.total = CATALOG.length;

  return {
    group,
    step,
    interact: () => null,
    key(code) {
      if (code !== 'KeyU') return false;
      if (panelOurs && ctx.ui && ctx.ui.isOpen()) { ctx.ui.close(); panelOurs = false; }
      else openPanel();
      return true;
    },
    moveOverride: () => false,
    stage,
    grant,
    debug: {
      counts,
      owned: () => owned.size,
      equipped: () => JSON.parse(JSON.stringify(equipped)),
      stats: () => publishStats(),
      catalog: () => CATALOG.map((it) => ({ ...it, colors: [...it.colors], stats: { ...it.stats } })),
      found: () => Object.fromEntries(SPECIES.map((s) => [s, Boolean(found[s])])),
      findPartners: () => { findPartners(); syncAnchors(); return Object.fromEntries(SPECIES.map((s) => [s, Boolean(found[s])])); },
      // Debug convenience: grants first so any piece can be previewed.
      equip(id) { return grant(id, { quiet: true }) && equip(id, { quiet: true }); },
      unequip,
      grantAll() {
        for (const it of CATALOG) owned.add(it.id);
        persist(); rerender();
        return owned.size;
      },
    },
  };
}
