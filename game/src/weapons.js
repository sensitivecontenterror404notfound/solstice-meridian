// SOLSTICE MERIDIAN — weapon variety: civilian / hunter / security classes.
// Era pieces only (bow, crossbow, spear, knives, lasso, sling, club, old
// double-barrel shotgun, lever rifle, six-shot revolver, scoped + unscoped
// hunting rifles); alien laser exists only as the UFO-fate prize entry.
// Stats drive real behaviour: Power=damage, Accuracy=spread, Stealth=noise
// radius, Handling=draw/aim speed, Range=effective metres, Reload=seconds,
// Durability=shots before repair. Prices sit on the slow-economy ladder and
// vary by town. Town peace: aiming/firing in a village raises guard attention.
import * as THREE from '../vendor/three.module.min.js';

const PROFILE = {
  // class identity: security loud+strong, hunter quiet+accurate, civilian balanced
  security: { power: 88, accuracy: 84, stealth: 22, handling: 72, range: 62, reload: 74, durability: 92 },
  hunter:   { power: 62, accuracy: 92, stealth: 90, handling: 58, range: 90, reload: 42, durability: 68 },
  civilian: { power: 48, accuracy: 58, stealth: 58, handling: 82, range: 45, reload: 60, durability: 55 },
};
const FAMILY = {
  bow:      { label: 'Hunting bow', ammo: 'arrows', noise: 6, range: 55, dmg: 34, reload: 0.9, mag: 1 },
  crossbow: { label: 'Crossbow', ammo: 'bolts', noise: 8, range: 70, dmg: 52, reload: 2.4, mag: 1 },
  spear:    { label: 'Spear', ammo: 'spears', noise: 5, range: 32, dmg: 44, reload: 1.4, mag: 1 },
  knife:    { label: 'Knife', ammo: null, noise: 2, range: 3, dmg: 30, reload: 0.4, mag: 99 },
  lasso:    { label: 'Lasso', ammo: null, noise: 3, range: 14, dmg: 4, reload: 1.1, mag: 99 },
  sling:    { label: 'Sling', ammo: 'stones', noise: 7, range: 38, dmg: 18, reload: 0.8, mag: 1 },
  club:     { label: 'Wooden club', ammo: null, noise: 9, range: 3, dmg: 38, reload: 0.7, mag: 99 },
  shotgun:  { label: 'Double-barrel shotgun', ammo: 'shells', noise: 95, range: 34, dmg: 96, reload: 2.8, mag: 2 },
  lever:    { label: 'Lever-action rifle', ammo: 'cartridges', noise: 82, range: 95, dmg: 68, reload: 1.6, mag: 6 },
  revolver: { label: 'Six-shot revolver', ammo: 'cartridges', noise: 78, range: 48, dmg: 55, reload: 2.2, mag: 6 },
  scoped:   { label: 'Scoped hunting rifle', ammo: 'cartridges', noise: 85, range: 220, dmg: 88, reload: 3.2, mag: 4 },
  rifle:    { label: 'Hunting rifle (iron sights)', ammo: 'cartridges', noise: 80, range: 120, dmg: 74, reload: 2.4, mag: 5 },
  laser:    { label: 'Alien laser', ammo: 'cells', noise: 18, range: 140, dmg: 110, reload: 1.8, mag: 12 },
};
// [id, name, family, class, tier 1..4, basePrice SOL, townAffinity]
const RAW = [
  ['bow-simple', 'Simple field bow', 'bow', 'civilian', 1, 60, 'amberfield'],
  ['bow-hunter', 'Pinewatch hunting bow', 'bow', 'hunter', 2, 240, 'pinewatch'],
  ['bow-master', 'Masterwork recurve bow', 'bow', 'hunter', 4, 1400, 'pinewatch'],
  ['xbow-farm', 'Farm crossbow', 'crossbow', 'civilian', 1, 150, 'amberfield'],
  ['xbow-fine', 'Fine hunting crossbow', 'crossbow', 'hunter', 3, 450, 'pinewatch'],
  ['xbow-deputy', 'Deputy wall crossbow', 'crossbow', 'security', 3, 700, 'meridian'],
  ['spear-fish', 'Fishing spear', 'spear', 'civilian', 1, 45, 'riverlight'],
  ['spear-boar', 'Boar spear', 'spear', 'hunter', 2, 210, 'pinewatch'],
  ['knife-work', 'Work knife', 'knife', 'civilian', 1, 30, 'amberfield'],
  ['knife-skin', 'Skinning knife', 'knife', 'hunter', 2, 130, 'pinewatch'],
  ['knife-deputy', 'Deputy belt knife', 'knife', 'security', 3, 320, 'meridian'],
  ['lasso-ranch', 'Ranch lasso', 'lasso', 'civilian', 1, 40, 'buffalo'],
  ['lasso-sheriff', 'Sheriff capture lasso', 'lasso', 'security', 2, 180, 'meridian'],
  ['sling-herd', 'Herd sling', 'sling', 'civilian', 1, 25, 'amberfield'],
  ['sling-hunter', 'Hunter sling', 'sling', 'hunter', 2, 110, 'pinewatch'],
  ['club-oak', 'Oak club', 'club', 'civilian', 1, 35, 'buffalo'],
  ['staff-ranger', 'Ranger staff', 'club', 'hunter', 2, 160, 'pinewatch'],
  ['shot-farm', 'Farm shotgun', 'shotgun', 'civilian', 1, 380, 'amberfield'],
  ['shot-guard', 'Guard shotgun (badge plate)', 'shotgun', 'security', 3, 1500, 'meridian'],
  ['shot-heirloom', 'Heirloom double-barrel', 'shotgun', 'hunter', 4, 6000, 'meridian'],
  ['lever-ranch', 'Ranch lever rifle', 'lever', 'civilian', 2, 520, 'buffalo'],
  ['lever-deputy', 'Deputy lever rifle', 'lever', 'security', 3, 1600, 'meridian'],
  ['lever-fine', 'Fine lever rifle, engraved', 'lever', 'hunter', 4, 2900, 'pinewatch'],
  ['rev-pocket', 'Pocket revolver', 'revolver', 'civilian', 1, 340, 'riverlight'],
  ['rev-sheriff', 'Sheriff-issue revolver', 'revolver', 'security', 3, 1450, 'meridian'],
  ['rev-master', 'Masterwork revolver', 'revolver', 'hunter', 4, 1800, 'meridian'],
  ['scope-hunter', 'Scoped hunting rifle', 'scoped', 'hunter', 3, 1250, 'pinewatch'],
  ['scope-brass', 'Brass-scope ridge rifle', 'scoped', 'hunter', 4, 3400, 'pinewatch'],
  ['scope-deputy', 'Deputy marksman rifle', 'scoped', 'security', 4, 3900, 'meridian'],
  ['rifle-iron', 'Iron-sight hunting rifle', 'rifle', 'hunter', 2, 680, 'pinewatch'],
  ['rifle-trail', 'Trail rifle', 'rifle', 'civilian', 2, 560, 'buffalo'],
  ['rifle-guard', 'Guard rifle', 'rifle', 'security', 3, 1700, 'meridian'],
  ['laser-alien', 'Alien laser (UFO fate only)', 'laser', 'hunter', 4, 99999, 'none'],
];
export const WEAPON_CATALOG = RAW.map(([id, name, family, cls, tier, price, town]) => {
  const f = FAMILY[family], p = PROFILE[cls], t = (tier - 1) * 5;
  const stats = {};
  for (const k of Object.keys(p)) stats[k] = Math.max(5, Math.min(99, p[k] + t +
    (family === 'scoped' && k === 'range' ? 9 : 0) +
    ((family === 'bow' || family === 'crossbow' || family === 'knife') && k === 'stealth' ? 8 : 0) +
    (family === 'shotgun' && k === 'power' ? 10 : 0) +
    (family === 'shotgun' && k === 'stealth' ? -14 : 0)));
  return { id, name, family, cls, tier, price, town, ammo: f.ammo, mag: f.mag,
    noise: Math.round(f.noise * (1 - stats.stealth / 220)),
    range: Math.round(f.range * (0.7 + stats.range / 160)),
    damage: Math.round(f.dmg * (0.6 + stats.power / 110)),
    reloadSec: +(f.reload * (1.35 - stats.reload / 160)).toFixed(2),
    spreadDeg: +(6.5 - stats.accuracy / 18).toFixed(2), stats };
});
const AMMO_PRICE = { arrows: 2, bolts: 3, spears: 6, stones: 1, shells: 6, cartridges: 5, cells: 40 };
const TOWNS = [
  ['meridian', 'Meridian Vale', 150, 60], ['amberfield', 'Amberfield', -260, -180],
  ['buffalo', 'Buffalo Bend', 420, -260], ['riverlight', 'Riverlight Dock', -230, 500],
  ['pinewatch', 'Pinewatch', 620, 620],
];
export function priceInTown(w, townId) {
  if (w.town === townId) return w.price;
  const townFactor = { meridian: 1.08, amberfield: 0.96, buffalo: 1.0, riverlight: 1.04, pinewatch: 1.02 }[townId] || 1;
  return Math.round(w.price * 1.22 * townFactor);
}

// ---------- procedural models (original, era shapes) ----------
// Class identity reads at a glance: civilian = plain light wood + leather,
// hunter = dark wood + camo wrap bands, security = blued steel + brass
// badge plates. Tier 4 swaps fittings to brass. Barrels/bores, stocks,
// grips, scope tube/lens/turrets, bow limbs/string, crossbow prod/bolt,
// spear blade, knife edge, lasso coils and holster seating are modelled
// parts, not single boxes. Geometries are cached/shared across models.
const stdMat = (color, roughness, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: false,
    envMapIntensity: metalness > 0.4 ? 1.25 : 0.5, ...extra });
const MAT = {
  wood: stdMat(0x7a4a22, 0.82),
  woodLight: stdMat(0x96683a, 0.85),
  woodDark: stdMat(0x4e2f16, 0.88),
  steel: stdMat(0x46536a, 0.34, 0.88),
  steelDark: stdMat(0x2c333f, 0.42, 0.85),
  steelLight: stdMat(0xb9c6d6, 0.2, 0.95),
  brass: stdMat(0xc9a24a, 0.32, 0.92, { emissive: 0x3a2405, emissiveIntensity: 0.3 }),
  leather: stdMat(0x5d3a1e, 0.95),
  leatherDark: stdMat(0x3f2812, 0.97),
  rope: stdMat(0xcbb27a, 1),
  ropeDark: stdMat(0xa98f57, 1),
  camo: stdMat(0x55663c, 0.96),
  camoDark: stdMat(0x3e4c2e, 0.96),
  rubber: stdMat(0x1e2126, 0.95),
  feather: stdMat(0xe8dcc0, 0.95),
  stone: stdMat(0x8a8578, 0.95),
  lens: new THREE.MeshPhysicalMaterial({ color: 0x1d5a6e, roughness: 0.05, metalness: 0.1,
    clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.7,
    emissive: 0x0e4a5e, emissiveIntensity: 0.85 }),
  lensCore: new THREE.MeshBasicMaterial({ color: 0x9fe8ff }),
  glint: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  bore: new THREE.MeshBasicMaterial({ color: 0x0a0908 }),
  glow: new THREE.MeshBasicMaterial({ color: 0x7dfcff }),
  glowCore: stdMat(0xbffcff, 0.25, 0.1, { emissive: 0x2ec8d8, emissiveIntensity: 2.2 }),
};
const GEO = new Map();
const geo = (k, make) => { if (!GEO.has(k)) GEO.set(k, make()); return GEO.get(k); };
function box(w, h, d, mat, x = 0, y = 0, z = 0, rz = 0, rx = 0, ry = 0) {
  const m = new THREE.Mesh(geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m;
}
// Cylinder along z: r1 faces the shooter (+z, breech), r2 the muzzle (-z).
function cyl(r1, r2, len, mat, x = 0, y = 0, z = 0, axis = 'y', seg = 14) {
  const m = new THREE.Mesh(geo(`c${r1},${r2},${len},${seg}`,
    () => new THREE.CylinderGeometry(r1, r2, len, seg)), mat);
  m.position.set(x, y, z);
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  return m;
}
function cone(r, h, mat, x = 0, y = 0, z = 0, seg = 14) {
  const m = new THREE.Mesh(geo(`k${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg)), mat);
  m.position.set(x, y, z); return m;
}
function ball(r, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo(`s${r}`, () => new THREE.SphereGeometry(r, 16, 12)), mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m;
}
function torus(r, tube, mat, x = 0, y = 0, z = 0, arc = Math.PI * 2) {
  const m = new THREE.Mesh(geo(`t${r},${tube},${arc}`,
    () => new THREE.TorusGeometry(r, tube, 8, 24, arc)), mat);
  m.position.set(x, y, z); return m;
}
// Tapered rod between two points (bow limbs, strings, cords, bolt handles).
function rod(a, b, r, mat, seg = 8) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const m = new THREE.Mesh(geo(`r${r},${len.toFixed(3)},${seg}`,
    () => new THREE.CylinderGeometry(r * 0.82, r, len, seg)), mat);
  m.position.copy(va).lerp(vb, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.sub(va).normalize());
  return m;
}
// Flat disc facing -z (muzzle bore, objective lens) or +z (rear lens).
function disc(r, mat, x, y, z, facing = -1) {
  const m = new THREE.Mesh(geo(`d${r}`, () => new THREE.CircleGeometry(r, 20)), mat);
  m.position.set(x, y, z);
  if (facing < 0) m.rotation.y = Math.PI;
  m.userData.noShadow = true;
  return m;
}
function palette(w) {
  const hunter = w.cls === 'hunter', security = w.cls === 'security';
  return {
    hunter, security,
    stock: hunter || security ? MAT.woodDark : MAT.woodLight,
    fore: hunter ? MAT.woodDark : security ? MAT.wood : MAT.woodLight,
    grip: hunter ? MAT.camo : MAT.leather,
    metal: security ? MAT.steelDark : MAT.steel,
    fitting: w.tier >= 4 ? MAT.brass : security ? MAT.brass : MAT.steelDark,
    limb: security ? MAT.steelDark : MAT.woodDark,
  };
}
// Brass badge plate + star, both flanks (security class identity).
function badges(g, x, y, z, s = 1) {
  for (const side of [-1, 1]) {
    const plate = box(0.012, 0.07 * s, 0.055 * s, MAT.brass, side * x, y, z);
    const star = new THREE.Mesh(geo('badgeStar', () => new THREE.OctahedronGeometry(0.026)),
      MAT.brass);
    star.position.set(side * (x + 0.01), y, z);
    star.scale.set(0.35, s, s);
    g.add(plate, star);
  }
}
// Camo wrap bands around a forend/barrel (hunter class identity).
function camoWrap(g, y, zs, r = 0.04) {
  zs.forEach((z, i) => {
    const band = torus(r, 0.011, i % 2 ? MAT.camoDark : MAT.camo, 0, y, z);
    band.scale.set(0.92, 1.08, 1);
    g.add(band);
  });
}
function addStock(g, P) {
  g.add(box(0.055, 0.145, 0.34, P.stock, 0, -0.072, 0.33, 0, -0.16)); // butt
  g.add(box(0.06, 0.07, 0.2, P.hunter ? MAT.camo : P.stock, 0, -0.012, 0.35, 0, -0.16)); // cheek
  g.add(box(0.05, 0.13, 0.1, P.stock, 0, -0.085, 0.155, 0, 0.5)); // wrist/grip
  g.add(box(0.058, 0.165, 0.026, MAT.rubber, 0, -0.1, 0.505, 0, -0.16)); // buttplate
  const cap = ball(0.02, P.fitting, 0, -0.135, 0.19); g.add(cap); // grip cap
}
function addSling(g) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.015, -0.07, -0.44), new THREE.Vector3(0.03, -0.21, -0.16),
    new THREE.Vector3(0.03, -0.22, 0.14), new THREE.Vector3(0.015, -0.13, 0.4)]);
  const sling = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.009, 6), MAT.leather);
  g.add(sling);
  g.add(torus(0.02, 0.006, MAT.steelDark, 0.015, -0.07, -0.44));
  g.add(torus(0.02, 0.006, MAT.steelDark, 0.015, -0.13, 0.4));
}
function triggerGuard(g, y, z, r = 0.045) {
  const guard = torus(r, 0.008, MAT.steelDark, 0, y, z, Math.PI);
  guard.rotation.set(0, Math.PI / 2, Math.PI);
  guard.scale.set(1.3, 1, 1);
  g.add(guard);
  g.add(box(0.01, 0.045, 0.014, MAT.steelDark, 0, y + 0.012, z + 0.01, 0, 0.35));
}
function ironSights(g, frontZ, topY = 0.058) {
  g.add(box(0.008, 0.045, 0.008, MAT.steelDark, 0, topY + 0.02, frontZ));
  g.add(ball(0.009, MAT.brass, 0, topY + 0.047, frontZ));
  g.add(box(0.045, 0.016, 0.03, MAT.steelDark, 0, topY + 0.004, 0.12));
  for (const s of [-1, 1]) g.add(box(0.012, 0.032, 0.01, MAT.steelDark, s * 0.017, topY + 0.02, 0.12));
}
function scopeAssembly(g, P, w) {
  const y = 0.115, tubeMat = P.security ? MAT.steel : MAT.steelDark;
  const ringMat = w.tier >= 4 ? MAT.brass : MAT.steelDark;
  g.add(box(0.04, 0.018, 0.36, MAT.steelDark, 0, 0.05, -0.05)); // rail
  for (const z of [-0.16, 0.06]) {
    g.add(box(0.026, 0.055, 0.032, MAT.steelDark, 0, 0.072, z)); // mount post
    g.add(torus(0.034, 0.009, ringMat, 0, y, z)); // mount ring
  }
  g.add(cyl(0.03, 0.03, 0.36, tubeMat, 0, y, -0.04, 'z')); // main tube
  g.add(cyl(0.03, 0.044, 0.095, tubeMat, 0, y, -0.262, 'z')); // objective bell
  g.add(torus(0.044, 0.008, ringMat, 0, y, -0.308));
  g.add(disc(0.038, MAT.lens, 0, y, -0.31));
  g.add(disc(0.02, MAT.lensCore, 0, y, -0.312));
  g.add(disc(0.007, MAT.glint, 0.013, y + 0.014, -0.313));
  const retH = box(0.068, 0.003, 0.002, MAT.bore, 0, y, -0.314); retH.userData.noShadow = true;
  const retV = box(0.003, 0.068, 0.002, MAT.bore, 0, y, -0.314); retV.userData.noShadow = true;
  g.add(retH, retV);
  g.add(cyl(0.038, 0.03, 0.07, tubeMat, 0, y, 0.172, 'z')); // ocular bell
  g.add(torus(0.036, 0.011, MAT.rubber, 0, y, 0.21)); // eyecup
  g.add(disc(0.026, MAT.lens, 0, y, 0.208, 1));
  g.add(cyl(0.024, 0.026, 0.045, MAT.steelDark, 0, y + 0.05, -0.03)); // elevation turret
  g.add(cyl(0.027, 0.027, 0.016, ringMat, 0, y + 0.078, -0.03));
  const knurl = torus(0.027, 0.004, MAT.steelDark, 0, y + 0.07, -0.03);
  knurl.rotation.x = Math.PI / 2; g.add(knurl);
  g.add(cyl(0.022, 0.022, 0.042, MAT.steelDark, 0.045, y, -0.03, 'x')); // windage turret
  g.add(cyl(0.025, 0.025, 0.014, ringMat, 0.07, y, -0.03, 'x'));
}
function longarm(g, w, P, barrelLen, barrelZ, opts = {}) {
  const muzzleZ = barrelZ - barrelLen / 2;
  g.add(cyl(0.023, 0.015, barrelLen, MAT.steel, 0, 0.035, barrelZ, 'z', 16));
  g.add(torus(0.017, 0.005, MAT.steelDark, 0, 0.035, muzzleZ + 0.012));
  g.add(disc(0.009, MAT.bore, 0, 0.035, muzzleZ - 0.002));
  if (opts.magTube) {
    g.add(cyl(0.016, 0.016, barrelLen * 0.82, MAT.steelDark, 0, -0.006, barrelZ + 0.05, 'z'));
    g.add(ball(0.018, P.fitting, 0, -0.006, barrelZ + 0.05 - barrelLen * 0.41));
  }
  const fore = cyl(0.034, 0.038, 0.36, P.fore, 0, -0.018, -0.26, 'z');
  fore.scale.x = 0.85; g.add(fore);
  for (const z of [-0.4, -0.14]) {
    const band = torus(0.037, 0.006, P.fitting, 0, -0.008, z);
    band.scale.set(0.9, 1.06, 1); g.add(band);
  }
  if (P.hunter) camoWrap(g, -0.012, [-0.34, -0.26, -0.18], 0.04);
  g.add(box(0.06, 0.085, 0.26, P.metal, 0, 0, 0.03)); // receiver
  g.add(box(0.004, 0.032, 0.11, MAT.bore, 0.031, 0.012, 0.02)); // ejection port
  if (opts.bolt) {
    g.add(rod([0.028, 0.02, 0.1], [0.085, -0.012, 0.135], 0.009, MAT.steel));
    g.add(ball(0.019, MAT.woodDark, 0.09, -0.016, 0.14));
  }
  if (opts.lever) {
    g.add(box(0.016, 0.055, 0.03, MAT.steelDark, 0, 0.062, 0.13, 0, 0.5)); // hammer
    const loop = torus(0.055, 0.011, MAT.steel, 0, -0.105, 0.09);
    loop.rotation.y = Math.PI / 2; loop.scale.set(1.35, 1, 1); g.add(loop);
  }
  triggerGuard(g, -0.062, 0.045);
  addStock(g, P);
  addSling(g);
  if (P.security) badges(g, 0.034, -0.02, 0.33);
  if (opts.scope) scopeAssembly(g, P, w); else ironSights(g, muzzleZ + 0.05);
}

export function buildWeaponModel(w) {
  const g = new THREE.Group();
  const P = palette(w);
  const tierMat = w.tier >= 4 ? MAT.brass : MAT.steel;
  switch (w.family) {
    case 'bow': {
      for (const s of [-1, 1]) {
        g.add(rod([0, s * 0.12, 0.01], [0, s * 0.42, -0.15], 0.021, P.limb));
        g.add(rod([0, s * 0.42, -0.15], [0, s * 0.68, -0.06], 0.015, P.limb));
        g.add(ball(0.02, w.tier >= 4 ? MAT.brass : MAT.woodLight, 0, s * 0.685, -0.055));
      }
      g.add(cyl(0.026, 0.026, 0.27, P.grip, 0, 0, 0.02, 'y', 12));
      for (const y of [-0.085, 0.085]) {
        const wrap = torus(0.027, 0.006, MAT.leatherDark, 0, y, 0.02);
        wrap.rotation.x = Math.PI / 2; g.add(wrap);
      }
      g.add(box(0.02, 0.03, 0.05, MAT.woodDark, 0.02, 0.03, -0.02)); // arrow rest
      const str = rod([0, 0.68, -0.06], [0, -0.68, -0.06], 0.0035, MAT.feather, 5);
      str.userData.noShadow = true; g.add(str);
      g.add(rod([0, 0.09, -0.06], [0, -0.09, -0.06], 0.0065, MAT.leatherDark, 6)); // serving
      break;
    }
    case 'crossbow': {
      g.add(box(0.07, 0.085, 0.8, P.stock, 0, 0, 0.04));
      g.add(box(0.06, 0.13, 0.22, P.stock, 0, -0.032, 0.38, 0, -0.12));
      g.add(box(0.045, 0.025, 0.62, MAT.woodDark, 0, 0.055, -0.08)); // top rail
      g.add(box(0.014, 0.008, 0.55, MAT.bore, 0, 0.07, -0.1)); // bolt groove
      for (const s of [-1, 1]) {
        g.add(rod([s * 0.04, 0.03, -0.34], [s * 0.3, 0.035, -0.41], 0.02, P.limb));
        g.add(rod([s * 0.3, 0.035, -0.41], [s * 0.47, 0.03, -0.33], 0.014, P.limb));
        g.add(ball(0.017, P.fitting, s * 0.47, 0.03, -0.33));
        const str = rod([s * 0.47, 0.03, -0.33], [0, 0.065, 0.02], 0.0035, MAT.feather, 5);
        str.userData.noShadow = true; g.add(str);
        g.add(box(0.012, 0.06, 0.16, P.fitting, s * 0.041, 0.01, -0.28)); // prod plate
      }
      g.add(rod([0, 0.078, -0.52], [0, 0.078, 0.0], 0.008, MAT.woodLight, 8)); // bolt
      const tip = cone(0.016, 0.07, MAT.steelLight, 0, 0.078, -0.555);
      tip.rotation.x = -Math.PI / 2; g.add(tip);
      g.add(box(0.004, 0.05, 0.1, MAT.feather, 0, 0.095, -0.035));
      g.add(box(0.05, 0.004, 0.1, MAT.feather, 0, 0.078, -0.035));
      const stirrup = torus(0.09, 0.012, MAT.steel, 0, -0.03, -0.47);
      stirrup.scale.set(1, 0.78, 1); g.add(stirrup);
      triggerGuard(g, -0.07, 0.16, 0.04);
      g.add(box(0.04, 0.1, 0.06, P.grip, 0, -0.09, 0.3, 0, 0.4)); // grip
      if (P.hunter) for (const z of [-0.2, -0.12]) g.add(box(0.076, 0.092, 0.045, MAT.camo, 0, 0, z));
      if (P.security) badges(g, 0.04, -0.01, 0.3, 0.9);
      break;
    }
    case 'spear': {
      g.add(cyl(0.021, 0.025, 1.9, MAT.wood, 0, 0, 0, 'y', 12));
      g.add(cyl(0.028, 0.028, 0.36, P.grip, 0, -0.28, 0, 'y', 12));
      for (const y of [-0.42, -0.28, -0.14]) {
        const ring = torus(0.029, 0.005, MAT.leatherDark, 0, y, 0);
        ring.rotation.x = Math.PI / 2; g.add(ring);
      }
      g.add(cyl(0.026, 0.033, 0.17, tierMat, 0, 0.99, 0, 'y', 12)); // socket
      const blade = cone(0.052, 0.36, MAT.steelLight, 0, 1.24, 0, 12);
      blade.scale.set(1, 1, 0.36); g.add(blade);
      g.add(box(0.015, 0.32, 0.045, MAT.steel, 0, 1.22, 0)); // centre rib
      if (w.id.includes('boar')) g.add(cyl(0.014, 0.014, 0.36, MAT.brass, 0, 1.02, 0, 'x', 10));
      if (w.id.includes('fish')) for (const s of [-1, 1]) {
        const barb = cone(0.014, 0.09, MAT.steelLight, s * 0.045, 1.12, 0, 8);
        barb.rotation.z = s * 2.5; g.add(barb);
      }
      g.add(cyl(0.027, 0.027, 0.07, tierMat, 0, -0.97, 0, 'y', 12)); // butt cap
      const spike = cone(0.016, 0.09, MAT.steel, 0, -1.05, 0, 10);
      spike.rotation.x = Math.PI; g.add(spike);
      if (P.security) badges(g, 0.03, -0.28, 0, 0.8);
      break;
    }
    case 'knife': {
      g.add(box(0.042, 0.26, 0.01, MAT.steelLight, 0, 0.19, 0)); // blade
      const tip = cone(0.03, 0.11, MAT.steelLight, 0, 0.375, 0, 4);
      tip.rotation.y = Math.PI / 4; tip.scale.set(1.42, 1, 0.24); g.add(tip);
      g.add(box(0.007, 0.24, 0.011, MAT.glint, 0.02, 0.185, 0)); // edge
      g.add(box(0.01, 0.2, 0.012, MAT.steelDark, -0.007, 0.2, 0)); // fuller
      g.add(box(0.105, 0.024, 0.032, MAT.brass, 0, 0.045, 0)); // guard
      for (const s of [-1, 1]) g.add(ball(0.017, MAT.brass, s * 0.055, 0.045, 0));
      const grip = cyl(0.024, 0.027, 0.15, P.grip, 0, -0.045, 0, 'y', 12);
      grip.scale.z = 0.78; g.add(grip);
      for (const y of [-0.005, -0.045, -0.085]) {
        const ring = torus(0.026, 0.005, MAT.leatherDark, 0, y, 0);
        ring.rotation.x = Math.PI / 2; ring.scale.set(1, 0.8, 1); g.add(ring);
      }
      g.add(cyl(0.028, 0.028, 0.026, tierMat, 0, -0.135, 0, 'y', 12)); // pommel
      if (P.security) badges(g, 0.026, -0.045, 0, 0.62);
      break;
    }
    case 'lasso': {
      const coils = [[0.21, 0.032, MAT.rope, 0, 0, 0], [0.185, 0.03, MAT.ropeDark, 0.012, -0.01, 0.045],
        [0.16, 0.028, MAT.rope, -0.01, 0.012, -0.04]];
      for (const [r, tube, mat, x, y, z] of coils) {
        const coil = torus(r, tube, mat, x, y, z);
        coil.rotation.set(z * 1.4, x * 2, 0.12);
        g.add(coil);
      }
      const loop = torus(0.26, 0.025, MAT.rope, 0.06, -0.3, -0.02, 4.2);
      loop.rotation.z = 2.35; g.add(loop);
      g.add(ball(0.045, MAT.ropeDark, 0.17, -0.15, 0.03)); // knot
      g.add(torus(0.05, 0.012, P.security ? MAT.brass : MAT.steelDark, 0.19, -0.2, 0.03)); // honda
      g.add(rod([0.17, -0.17, 0.03], [0.24, -0.42, 0.05], 0.016, MAT.rope, 7));
      g.add(rod([0.24, -0.42, 0.05], [0.2, -0.62, 0.02], 0.014, MAT.ropeDark, 7));
      if (P.security) badges(g, 0.05, 0.1, 0.09, 0.85);
      break;
    }
    case 'sling': {
      for (const s of [-1, 1]) g.add(rod([0, 0.05, 0], [s * 0.11, -0.42, 0], 0.007, MAT.leather, 6));
      g.add(ball(0.09, P.hunter ? MAT.camo : MAT.leather, 0, -0.46, 0, 1.3, 0.4, 0.85)); // pouch
      g.add(ball(0.055, MAT.stone, 0, -0.425, 0, 1, 0.82, 1)); // stone
      g.add(torus(0.045, 0.008, MAT.leatherDark, 0, 0.1, 0)); // finger loop
      g.add(rod([0, 0.05, 0], [0.05, 0.16, 0.02], 0.007, MAT.leather, 6));
      break;
    }
    case 'club': {
      if (w.id === 'staff-ranger') {
        g.add(cyl(0.034, 0.025, 1.5, MAT.woodDark, 0, 0.08, 0, 'y', 12));
        g.add(ball(0.052, MAT.brass, 0, 0.88, 0));
        g.add(cyl(0.04, 0.04, 0.05, MAT.brass, 0, 0.8, 0, 'y', 12));
        for (const y of [0.55, 0.2, -0.15]) {
          const ring = torus(0.033, 0.006, MAT.camo, 0, y, 0);
          ring.rotation.x = Math.PI / 2; g.add(ring);
        }
        g.add(cyl(0.03, 0.03, 0.3, MAT.camo, 0, -0.02, 0, 'y', 12));
        g.add(cyl(0.028, 0.028, 0.06, MAT.brass, 0, -0.7, 0, 'y', 12));
      } else {
        g.add(cyl(0.054, 0.027, 0.85, MAT.wood, 0, 0, 0, 'y', 14));
        g.add(ball(0.064, MAT.woodDark, 0, 0.44, 0, 1, 0.85, 1)); // knob head
        for (const [y, r] of [[0.2, 0.047], [0.02, 0.04]]) {
          const band = torus(r, 0.006, MAT.woodDark, 0, y, 0);
          band.rotation.x = Math.PI / 2; g.add(band);
        }
        g.add(cyl(0.032, 0.032, 0.24, P.grip, 0, -0.32, 0, 'y', 12));
        const accent = torus(0.034, 0.008, P.hunter ? MAT.camo : MAT.leatherDark, 0, -0.18, 0);
        accent.rotation.x = Math.PI / 2; g.add(accent);
      }
      break;
    }
    case 'shotgun': {
      for (const s of [-1, 1]) {
        g.add(cyl(0.027, 0.023, 0.8, MAT.steel, s * 0.028, 0.035, -0.3, 'z', 16));
        g.add(torus(0.025, 0.006, MAT.steelDark, s * 0.028, 0.035, -0.688));
        g.add(disc(0.016, MAT.bore, s * 0.028, 0.035, -0.702));
        g.add(box(0.016, 0.055, 0.03, MAT.steelDark, s * 0.026, 0.068, 0.1, 0, 0.5)); // hammer
        g.add(ball(0.014, MAT.steelDark, s * 0.026, 0.09, 0.125));
      }
      g.add(box(0.018, 0.012, 0.78, MAT.steelDark, 0, 0.062, -0.3)); // top rib
      g.add(ball(0.009, MAT.brass, 0, 0.075, -0.66)); // bead
      const fore = cyl(0.04, 0.044, 0.36, P.fore, 0, -0.014, -0.28, 'z');
      fore.scale.x = 1.18; g.add(fore);
      for (const z of [-0.4, -0.3, -0.2]) {
        const band = torus(0.044, 0.005, P.hunter ? MAT.camo : MAT.woodDark, 0, -0.014, z);
        band.scale.set(1.18, 0.92, 1); g.add(band);
      }
      g.add(box(0.078, 0.088, 0.24, P.metal, 0, 0, 0.02)); // receiver
      g.add(box(0.03, 0.02, 0.07, P.fitting, 0, 0.052, 0.05)); // top lever
      triggerGuard(g, -0.068, 0.05, 0.048);
      addStock(g, P);
      addSling(g);
      if (P.security) { badges(g, 0.042, 0.0, 0.02, 1.05); badges(g, 0.034, -0.02, 0.33, 0.9); }
      break;
    }
    case 'lever': longarm(g, w, P, 0.88, -0.32, { magTube: true, lever: true }); break;
    case 'rifle': longarm(g, w, P, 0.94, -0.34, { magTube: true, bolt: true }); break;
    case 'scoped': longarm(g, w, P, 1.0, -0.36, { bolt: true, scope: true }); break;
    case 'revolver': {
      g.add(cyl(0.021, 0.018, 0.32, MAT.steel, 0, 0.035, -0.17, 'z', 16));
      g.add(box(0.014, 0.012, 0.3, MAT.steelDark, 0, 0.058, -0.17)); // top rib
      g.add(box(0.008, 0.04, 0.008, MAT.steelDark, 0, 0.078, -0.31));
      g.add(ball(0.008, MAT.brass, 0, 0.1, -0.31));
      g.add(torus(0.019, 0.005, MAT.steelDark, 0, 0.035, -0.325));
      g.add(disc(0.011, MAT.bore, 0, 0.035, -0.332));
      g.add(cyl(0.008, 0.008, 0.24, MAT.steelDark, 0, -0.006, -0.16, 'z', 8)); // ejector rod
      g.add(ball(0.013, P.fitting, 0, -0.006, -0.285));
      g.add(cyl(0.047, 0.047, 0.095, tierMat, 0, 0.012, 0.035, 'z', 18)); // cylinder
      for (let i = 0; i < 6; i++) { // chamber mouths on the rear face
        const a = (i / 6) * Math.PI * 2;
        g.add(disc(0.011, MAT.bore, Math.cos(a) * 0.028, 0.012 + Math.sin(a) * 0.028, 0.084, 1));
      }
      g.add(ball(0.012, MAT.steelDark, 0, 0.012, 0.086));
      g.add(box(0.042, 0.075, 0.16, P.metal, 0, 0.01, 0.1)); // frame
      g.add(box(0.03, 0.02, 0.22, P.metal, 0, 0.064, 0.01)); // top strap
      g.add(box(0.014, 0.055, 0.028, MAT.steelDark, 0, 0.078, 0.16, 0, 0.55)); // hammer
      g.add(box(0.03, 0.016, 0.04, MAT.steelDark, 0, 0.098, 0.185, 0, 0.3)); // spur
      triggerGuard(g, -0.055, 0.07, 0.04);
      g.add(box(0.042, 0.17, 0.065, P.stock, 0, -0.105, 0.145, 0, 0.38)); // grip
      g.add(box(0.04, 0.1, 0.055, P.stock, 0, -0.165, 0.185, 0, 0.14));
      for (const s of [-1, 1]) {
        g.add(box(0.008, 0.13, 0.05, P.hunter ? MAT.camo : MAT.woodDark, s * 0.023, -0.11, 0.15, 0, 0.38));
        const medallion = disc(0.016, P.security ? MAT.brass : P.fitting, s * 0.028, -0.1, 0.145, s);
        medallion.rotation.y = s * Math.PI / 2;
        g.add(medallion);
      }
      if (P.security) badges(g, 0.026, 0.01, 0.1, 0.72);
      break;
    }
    case 'laser': {
      g.add(box(0.07, 0.105, 0.52, MAT.steelDark, 0, 0, -0.03));
      for (const s of [-1, 1]) {
        g.add(box(0.01, 0.07, 0.34, MAT.steel, s * 0.04, 0.005, -0.06));
        const fin = box(0.008, 0.09, 0.16, MAT.steel, s * 0.055, 0.03, 0.16, s * 0.5);
        g.add(fin);
      }
      for (let i = 0; i < 4; i++) g.add(box(0.03, 0.018, 0.05, MAT.steel, 0, 0.062, -0.2 + i * 0.11));
      g.add(cyl(0.028, 0.044, 0.24, MAT.steel, 0, 0.02, -0.4, 'z', 16));
      const emitter = torus(0.043, 0.01, MAT.glow, 0, 0.02, -0.52);
      emitter.userData.noShadow = true; g.add(emitter);
      g.add(disc(0.03, MAT.glow, 0, 0.02, -0.525));
      g.add(ball(0.048, MAT.glowCore, 0, 0.02, -0.16));
      g.add(torus(0.064, 0.008, MAT.brass, 0, 0.02, -0.16));
      const cage = torus(0.064, 0.008, MAT.brass, 0, 0.02, -0.16);
      cage.rotation.x = Math.PI / 2; g.add(cage);
      for (let i = 0; i < 3; i++) {
        const cell = box(0.02, 0.014, 0.05, MAT.glow, 0, 0.058, 0.08 + i * 0.07);
        cell.userData.noShadow = true; g.add(cell);
      }
      triggerGuard(g, -0.075, 0.08, 0.042);
      g.add(box(0.04, 0.15, 0.06, MAT.woodDark, 0, -0.12, 0.14, 0, 0.3)); // grip
      g.add(box(0.05, 0.09, 0.16, MAT.steelDark, 0, -0.01, 0.3, 0, -0.12)); // stock
      break;
    }
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = !o.userData.noShadow; o.receiveShadow = false; } });
  return g;
}

// ---------- per-player weapon system ----------
export function createWeaponSystem(deps) {
  const { scene, getPlayer, getCamYaw, say, spendSol, label } = deps;
  const KEY = 'solstice-meridian-weapons' + (label === 'P2' ? '-p2' : '');
  let profile = { owned: ['knife-work', 'bow-simple', 'lasso-ranch'], equipped: 'bow-simple',
    ammo: { arrows: 24, bolts: 0, spears: 2, stones: 20, shells: 0, cartridges: 0, cells: 0 },
    licence: false, badge: false, wear: {} };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && Array.isArray(raw.owned)) profile = { ...profile, ...raw, ammo: { ...profile.ammo, ...(raw.ammo || {}) } };
  } catch { /* defaults */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch {} };
  const byId = id => WEAPON_CATALOG.find(w => w.id === id);
  let aiming = false, zoomLevel = 1, reloadUntil = 0, lastShotAt = 0, guardHeat = 0;
  let loaded = byId(profile.equipped)?.mag || 1;
  const models = new Map();
  const tracers = [];
  // scope reticle overlay
  const reticle = document.createElement('div');
  reticle.style.cssText = 'position:fixed;inset:0;z-index:7;display:none;pointer-events:none;' +
    'background:radial-gradient(circle at 50% 50%,transparent 31%,rgba(5,8,16,.92) 32.5%)';
  const milDots = [32, 38, 44, 56, 62, 68].map(p =>
    `<div style="position:absolute;left:${p}%;top:50%;width:5px;height:5px;border-radius:50%;` +
    `background:rgba(12,12,12,.88);transform:translate(-50%,-50%)"></div>` +
    `<div style="position:absolute;left:50%;top:${p}%;width:5px;height:5px;border-radius:50%;` +
    `background:rgba(12,12,12,.88);transform:translate(-50%,-50%)"></div>`).join('');
  const post = (css) => `<div style="position:absolute;background:rgba(10,10,10,.92);${css}"></div>`;
  reticle.innerHTML =
    '<div style="position:absolute;left:50%;top:50%;width:46vmin;height:46vmin;' +
    'transform:translate(-50%,-50%);border:3px solid rgba(8,8,10,.95);border-radius:50%;' +
    'overflow:hidden;background:radial-gradient(circle,rgba(190,225,205,.07) 55%,rgba(20,40,45,.20) 88%,rgba(5,10,14,.55) 100%);' +
    'box-shadow:inset 0 0 6vmin rgba(0,0,0,.55)">' +
    post('left:50%;top:0;width:5px;height:27%;transform:translateX(-50%)') +
    post('left:50%;bottom:0;width:5px;height:27%;transform:translateX(-50%)') +
    post('left:0;top:50%;width:27%;height:5px;transform:translateY(-50%)') +
    post('right:0;top:50%;width:27%;height:5px;transform:translateY(-50%)') +
    post('left:50%;top:18%;width:1.5px;height:64%;transform:translateX(-50%);background:rgba(10,10,10,.85)') +
    post('left:18%;top:50%;width:64%;height:1.5px;transform:translateY(-50%);background:rgba(10,10,10,.85)') +
    milDots +
    '<div style="position:absolute;left:50%;top:50%;width:5px;height:5px;border-radius:50%;' +
    'background:rgba(10,10,10,.95);transform:translate(-50%,-50%)"></div></div>' +
    '<div id="scope-zoom" style="position:absolute;left:50%;top:76%;transform:translateX(-50%);' +
    'color:#ffe9b0;font:700 15px Georgia;text-shadow:0 2px 6px #000"></div>';
  document.body.appendChild(reticle);

  function modelFor(w) {
    if (!models.has(w.id)) { const m = buildWeaponModel(w); m.visible = false; scene.add(m); models.set(w.id, m); }
    return models.get(w.id);
  }
  function equipped() { return byId(profile.equipped) || WEAPON_CATALOG[0]; }
  function equip(id) {
    if (!profile.owned.includes(id)) return false;
    profile.equipped = id; loaded = Math.min(byId(id).mag, loaded || byId(id).mag);
    if (byId(id).ammo && profile.ammo[byId(id).ammo] > 0) loaded = Math.min(byId(id).mag, profile.ammo[byId(id).ammo]);
    aiming = false; save(); return true;
  }
  function cycle(dir = 1) {
    const owned = WEAPON_CATALOG.filter(w => profile.owned.includes(w.id));
    const i = owned.findIndex(w => w.id === profile.equipped);
    const next = owned[(i + dir + owned.length) % owned.length];
    equip(next.id);
    if (say) say(`${label || 'P1'} weapon: ${next.name} (${next.cls}) — ${next.ammo ? profile.ammo[next.ammo] + ' ' + next.ammo : 'no ammo needed'}`, 2400);
    return next;
  }
  function inTown(pos) {
    return TOWNS.find(([, , x, z]) => Math.hypot(pos.x - x, pos.z - z) < 95) || null;
  }
  function nearestTown(pos) {
    let best = TOWNS[0], bd = 1e9;
    for (const t of TOWNS) { const d = Math.hypot(pos.x - t[2], pos.z - t[3]); if (d < bd) { bd = d; best = t; } }
    return best;
  }
  function canBuy(w) {
    if (w.family === 'laser') return 'Alien laser: only from the UFO fight fate';
    if (w.cls === 'security' && !profile.badge) return 'Security class: needs deputy badge + sheriff reputation';
    if (w.cls === 'hunter' && w.tier >= 3 && !profile.licence) return 'Needs a hunting licence (250 SOL, Pinewatch/Meridian)';
    return null;
  }
  function buy(id, townId) {
    const w = byId(id); if (!w) return { ok: false, why: 'unknown weapon' };
    const gate = canBuy(w); if (gate) return { ok: false, why: gate };
    if (profile.owned.includes(id)) return { ok: false, why: 'already owned' };
    const price = priceInTown(w, townId || nearestTown(getPlayer().state.pos)[0]);
    if (spendSol && !spendSol(price, w.name)) return { ok: false, why: 'not enough SOL', price };
    profile.owned.push(id); equip(id); save();
    return { ok: true, price };
  }
  function buyAmmo(type, count = 10) {
    const cost = (AMMO_PRICE[type] || 5) * count;
    if (spendSol && !spendSol(cost, count + ' ' + type)) return false;
    profile.ammo[type] = (profile.ammo[type] || 0) + count; save(); return true;
  }
  function craftAmmo(type) {
    // arrows/bolts/stones from gathered feathers, wood and stone — cheap, slow
    if (!['arrows', 'bolts', 'stones'].includes(type)) return false;
    if (spendSol && !spendSol(4, 'crafting materials')) return false;
    profile.ammo[type] = (profile.ammo[type] || 0) + 6; save(); return true;
  }
  function reload(now) {
    const w = equipped();
    if (!w.ammo) return true;
    const have = profile.ammo[w.ammo] || 0;
    if (have <= 0) { if (say) say(`No ${w.ammo} left — buy or craft more`, 2400); return false; }
    loaded = Math.min(w.mag, have);
    reloadUntil = now + w.reloadSec * 1000;
    if (say) say(`Reloading ${w.name}…`, Math.round(w.reloadSec * 1000));
    return true;
  }
  function fire(now) {
    const w = equipped(), s = getPlayer().state;
    if (now < reloadUntil) return { ok: false, why: 'reloading' };
    if (w.ammo && loaded <= 0) { reload(now); return { ok: false, why: 'empty' }; }
    if (w.ammo) { loaded--; profile.ammo[w.ammo] = Math.max(0, (profile.ammo[w.ammo] || 0) - 1); }
    lastShotAt = now;
    profile.wear[w.id] = (profile.wear[w.id] || 0) + 1;
    const stanceMul = s.stance === 'prone' ? 0.35 : s.stance === 'crouch' ? 0.6 : 1;
    const spread = w.spreadDeg * stanceMul * (aiming ? 0.45 : 1.6);
    const yaw = getCamYaw() + Math.PI + (Math.random() - 0.5) * spread * Math.PI / 90;
    const from = new THREE.Vector3(s.pos.x, s.pos.y + 1.55, s.pos.z);
    const dir = new THREE.Vector3(Math.sin(yaw), aiming && w.family === 'scoped' ? -0.01 : 0.01, Math.cos(yaw));
    // raycast the shared world: first solid hit within range takes the damage
    // Fast proximity hit test over top-level scene groups (full recursive
    // raycast over the whole instanced world stalls the frame).
    let hit = null;
    try {
      const d = dir.clone().normalize();
      for (const obj of scene.children) {
        if (!obj.visible || !obj.position) continue;
        const rel = obj.position.clone().sub(from);
        const t = rel.dot(d);
        if (t < 1.6 || t > w.range) continue;
        const perp = rel.addScaledVector(d, -t).length();
        const radius = obj.userData && obj.userData.hitRadius ? obj.userData.hitRadius : 2.2;
        if (perp < radius && (!hit || t < hit.distance)) {
          hit = { distance: t, point: from.clone().addScaledVector(d, t), object: obj };
        }
      }
    } catch { /* hit test is best-effort */ }
    const end = hit ? hit.point : from.clone().addScaledVector(dir, Math.min(w.range, 90));
    const geo = new THREE.BufferGeometry().setFromPoints([from, end]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
      color: w.family === 'laser' ? 0x7dfcff : 0xffe9a8, transparent: true, opacity: 0.9 }));
    scene.add(line); tracers.push({ line, until: now + 140 });
    const town = inTown(s.pos);
    if (town && w.noise > 25) {
      guardHeat = Math.min(5, guardHeat + 1);
      if (say) say(`Guards in ${town[1]} heard that — town peace! Heat ${guardHeat}/5`, 3200);
    }
    save();
    return { ok: true, weapon: w.id, damage: w.damage, noise: w.noise, spreadDeg: +spread.toFixed(2),
      range: w.range, hitDistance: hit ? +hit.distance.toFixed(1) : null,
      hitName: hit ? (hit.object.name || hit.object.parent?.name || 'world') : null,
      ammoLeft: w.ammo ? profile.ammo[w.ammo] : null, loaded, guardHeat };
  }
  function setAiming(on, camera) {
    const w = equipped();
    aiming = !!on;
    const scoped = aiming && w.family === 'scoped';
    reticle.style.display = scoped ? 'block' : 'none';
    if (camera) {
      camera.fov = scoped ? 58 / (zoomLevel * 2.2) : aiming ? 46 : 58;
      camera.updateProjectionMatrix();
    }
    if (scoped) reticle.querySelector('#scope-zoom').textContent =
      `${w.name} · ${zoomLevel}× · sway ${getPlayer().state.stance || 'stand'}`;
    const s = getPlayer().state, town = inTown(s.pos);
    if (aiming && town && w.noise > 25 && say) {
      say(`Weapon drawn in ${town[1]} — guards are watching. Holster with B.`, 2800);
    }
    return aiming;
  }
  function cycleZoom(camera) {
    zoomLevel = zoomLevel >= 4 ? 1 : zoomLevel * 2;
    if (aiming) setAiming(true, camera);
    return zoomLevel;
  }
  // Position equipped model (hands when aiming, back/holster otherwise) plus a
  // visible secondary longarm on the back for the cowboy silhouette.
  function step(now, camera) {
    const s = getPlayer().state, w = equipped();
    const back = WEAPON_CATALOG.find(x => profile.owned.includes(x.id) &&
      ['crossbow', 'rifle', 'scoped', 'lever', 'shotgun'].includes(x.family) && x.id !== w.id);
    for (const [id, m] of models) m.visible = id === w.id || (back && id === back.id);
    const m = modelFor(w);
    const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
    if (aiming) {
      m.position.set(s.pos.x + sin * 0.58, s.pos.y + 1.44, s.pos.z + cos * 0.58);
      m.rotation.set(0, s.heading + Math.PI, 0);
      if (['bow', 'spear', 'club', 'knife'].includes(w.family)) m.rotation.x = -0.5;
      if (['lasso', 'sling'].includes(w.family)) m.rotation.x = -0.25;
    } else if (['revolver', 'knife'].includes(w.family)) {
      m.position.set(s.pos.x + cos * 0.36, s.pos.y + 0.94, s.pos.z - sin * 0.36);
      m.rotation.set(0.55, s.heading, 0.2); // grip up at the hip, muzzle/blade down-back
    } else {
      m.position.set(s.pos.x - sin * 0.32, s.pos.y + 1.38, s.pos.z - cos * 0.32);
      m.rotation.set(0.22, s.heading + Math.PI, 0.72); // diagonal across the back, sling out
    }
    if (back) {
      const bm = modelFor(back);
      bm.position.set(s.pos.x - sin * 0.36 + cos * 0.14, s.pos.y + 1.42, s.pos.z - cos * 0.36 - sin * 0.14);
      bm.rotation.set(0.18, s.heading + Math.PI, -0.68); // crossed under the equipped piece
    }
    for (let i = tracers.length - 1; i >= 0; i--) {
      if (now > tracers[i].until) {
        scene.remove(tracers[i].line);
        tracers[i].line.geometry.dispose(); tracers[i].line.material.dispose();
        tracers.splice(i, 1);
      }
    }
    if (aiming && w.family === 'scoped') {
      const sway = (s.stance === 'prone' ? 2 : s.stance === 'crouch' ? 4 : 8) / zoomLevel;
      reticle.style.transform = `translate(${Math.sin(now / 700) * sway}px,${Math.cos(now / 900) * sway}px)`;
    }
    void camera;
  }

  // ----- shop / journal panel (stat bars match the real derived values) -----
  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;inset:0;z-index:8;display:none;align-items:center;justify-content:center;' +
    'background:rgba(8,10,28,.55);font-family:Georgia,serif;color:#fff3d6';
  document.body.appendChild(panel);
  let panelOpen = false;
  function bar(label, v) {
    return `<div style="display:flex;align-items:center;gap:6px;font-size:11px"><span style="width:74px">${label}</span>` +
      `<span style="flex:1;height:7px;background:#2a2444;border-radius:4px"><span style="display:block;height:100%;width:${v}%;background:#f4c44e;border-radius:4px"></span></span><b>${v}</b></div>`;
  }
  function renderPanel() {
    const town = nearestTown(getPlayer().state.pos);
    const rows = WEAPON_CATALOG.map(w => {
      const owned = profile.owned.includes(w.id), gate = canBuy(w);
      const price = priceInTown(w, town[0]);
      return `<div style="border:1px solid ${w.id === profile.equipped ? '#f4c44e' : '#4a4270'};border-radius:10px;padding:8px 10px">
        <b>${w.name}</b> <span style="opacity:.8">${w.cls} · tier ${w.tier} · ${w.ammo || 'no ammo'}</span>
        <div style="font-size:12px;opacity:.9">Damage ${w.damage} · range ${w.range} m · noise ${w.noise} m · reload ${w.reloadSec}s · spread ${w.spreadDeg}°</div>
        ${bar('Power', w.stats.power)}${bar('Accuracy', w.stats.accuracy)}${bar('Stealth', w.stats.stealth)}
        ${bar('Handling', w.stats.handling)}${bar('Range', w.stats.range)}${bar('Reload', w.stats.reload)}${bar('Durability', w.stats.durability)}
        <div style="margin-top:5px">${owned
          ? `<button data-equip="${w.id}">${w.id === profile.equipped ? 'Equipped' : 'Equip'}</button>`
          : gate ? `<span style="color:#ffb0a0;font-size:12px">${gate}</span>`
          : `<button data-buy="${w.id}">Buy — ${price} SOL in ${town[1]}</button>`}</div></div>`;
    }).join('');
    panel.innerHTML = `<div style="width:min(920px,95vw);max-height:92vh;overflow:auto;background:linear-gradient(160deg,rgba(26,20,52,.97),rgba(16,14,38,.98));border:2px solid #f4c44e;border-radius:16px;padding:16px 20px">
      <h2 style="margin:0 0 4px">Gunsmith &amp; weapon journal — ${town[1]}</h2>
      <p style="margin:0 0 10px;font-size:13px">Civilian pieces sold openly · hunter pieces need a licence at tier 3+ · security pieces are issued with a deputy badge, never sold publicly.
      Licence: ${profile.licence ? 'held' : 'not held'} · Badge: ${profile.badge ? 'held' : 'not held'} ·
      Ammo: ${Object.entries(profile.ammo).map(([k, v]) => `${k} ${v}`).join(' · ')}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
        ${profile.licence ? '' : '<button data-licence="1">Buy hunting licence — 250 SOL</button>'}
        ${Object.keys(AMMO_PRICE).map(a => `<button data-ammo="${a}">Buy 10 ${a} — ${AMMO_PRICE[a] * 10} SOL</button>`).join('')}
        <button data-craft="arrows">Craft 6 arrows — 4 SOL materials</button>
        <button data-craft="bolts">Craft 6 bolts — 4 SOL materials</button>
        <button data-close="1">Close (Esc)</button></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px">${rows}</div></div>`;
    panel.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => { buy(b.dataset.buy, town[0]); renderPanel(); });
    panel.querySelectorAll('[data-equip]').forEach(b => b.onclick = () => { equip(b.dataset.equip); renderPanel(); });
    panel.querySelectorAll('[data-ammo]').forEach(b => b.onclick = () => { buyAmmo(b.dataset.ammo, 10); renderPanel(); });
    panel.querySelectorAll('[data-craft]').forEach(b => b.onclick = () => { craftAmmo(b.dataset.craft); renderPanel(); });
    const lic = panel.querySelector('[data-licence]');
    if (lic) lic.onclick = () => {
      if (!spendSol || spendSol(250, 'hunting licence')) { profile.licence = true; save(); }
      renderPanel();
    };
    panel.querySelector('[data-close]').onclick = () => togglePanel(false);
  }
  function togglePanel(force) {
    panelOpen = force != null ? force : !panelOpen;
    panel.style.display = panelOpen ? 'flex' : 'none';
    if (panelOpen) renderPanel();
    return panelOpen;
  }

  return {
    cycle, equip, fire, reload, setAiming, cycleZoom, step, buy, buyAmmo, craftAmmo,
    togglePanel, equipped,
    get aiming() { return aiming; },
    get panelOpen() { return panelOpen; },
    get profile() { return profile; },
    debug: {
      catalog: () => WEAPON_CATALOG.map(w => ({ id: w.id, cls: w.cls, family: w.family, price: w.price,
        damage: w.damage, noise: w.noise, range: w.range, reloadSec: w.reloadSec, spreadDeg: w.spreadDeg, stats: w.stats })),
      priceInTown: (id, town) => priceInTown(byId(id), town),
      equip, cycle, fire: () => fire(performance.now()), reload: () => reload(performance.now()),
      buy, canBuy: id => canBuy(byId(id)),
      grantLicence: () => { profile.licence = true; save(); },
      grantBadge: () => { profile.badge = true; save(); },
      giveAmmo: (type, n) => { profile.ammo[type] = (profile.ammo[type] || 0) + n; save(); },
      get equipped() { return profile.equipped; },
      get ammo() { return { ...profile.ammo }; },
      get loaded() { return loaded; },
      get guardHeat() { return guardHeat; },
      get zoom() { return zoomLevel; },
    },
  };
}
