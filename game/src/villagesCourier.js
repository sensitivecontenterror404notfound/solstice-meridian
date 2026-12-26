// SOLSTICE MERIDIAN — four new modern-cowboy villages + Meridian Courier economy.
// Amberfield (farming), Buffalo Bend (ranch), Riverlight Dock (fishing),
// Pinewatch (forest/mountain), plus a courier board + signpost in Meridian Vale.
// Contract: createVillagesCourier(ctx) -> {group, step, interact, key, debug, stage}
// Original low-poly code; shared materials/geometries via meshFactory.
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './worldHeightfield.js';
import { std, box, cyl, cone, ball } from './meshFactory.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
function mulberry(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- village roster ----------
const VILLAGES = [
  { id: 'meridian', name: 'Meridian Vale', x: 150, z: 60, board: [161, 113], signpost: [155, 108], accent: 0xf4c44e, specialty: 'Courier hub — fair prices on everything', priceMult: {} },
  { id: 'amberfield', name: 'Amberfield', x: -260, z: -180, board: [-260, -184], signpost: [-255, -178], accent: 0xe8a83c, specialty: 'Best prices: crops & feed', priceMult: { crop: 2.2, wool: 1.4, meat: 0.9, fish: 0.8 } },
  { id: 'buffalo', name: 'Buffalo Bend', x: 420, z: -260, board: [434, -216], signpost: [440, -220], accent: 0xc65a35, specialty: 'Best prices: meat, leather & horn', priceMult: { meat: 2.0, hides: 1.8, horn: 1.6, fish: 0.7, crop: 0.9 } },
  { id: 'riverlight', name: 'Riverlight Dock', x: -230, z: 500, board: [-230, 490], signpost: [-226, 498], accent: 0x2e8f86, specialty: 'Best prices: fresh fish', priceMult: { fish: 2.4, meat: 0.8, hides: 0.9, crop: 0.85 } },
  { id: 'pinewatch', name: 'Pinewatch', x: 620, z: 620, board: [620, 616], signpost: [626, 622], accent: 0x3f7a4d, specialty: 'Best prices: hides & antlers', priceMult: { hides: 2.0, antlers: 2.2, wool: 1.5, fish: 0.75, crop: 0.8 } },
];
const byId = id => VILLAGES.find(v => v.id === id) || VILLAGES[0];

const GOODS = [
  ['meat', 'Meat / venison', 10], ['hides', 'Hides & leather', 12], ['antlers', 'Antlers', 18],
  ['wool', 'Wool', 7], ['horn', 'Horn', 14], ['fish', 'Fresh fish', 7], ['crop', 'Crops & feed', 5],
];
const TYPES = {
  normal: { label: 'Standard parcel', base: 14, rate: 0.02, rep: 1, cargo: ['seed sacks', 'tool crate', 'mail bundle', 'lamp oil', 'rope & canvas', 'school books'] },
  fragile: { label: 'Fragile — handle gently', base: 20, rate: 0.028, rep: 2, cargo: ['glass jars', 'solar cells', 'medicine vials', 'ceramic tiles', 'radio valves'] },
  heavy: { label: 'Heavy — horse or rover advised', base: 24, rate: 0.032, rep: 2, cargo: ['anvil crate', 'timber beams', 'water pump', 'grain millstone', 'iron plough'] },
  timed: { label: 'Timed — speed bonus', base: 22, rate: 0.035, rep: 3, cargo: ['urgent letters', 'vet supplies', 'festival banners', 'spare radio', 'wedding cake'] },
  cold: { label: 'Cold-chain — keep it fresh', base: 23, rate: 0.035, rep: 3, cargo: ['fresh fish on ice', 'smoked trout', 'river prawns', 'cold-chain medicine', 'cream & butter'] },
};
const TYPE_ORDER = Object.keys(TYPES);
const REP_TIERS = [
  [0, 'Errand Runner'], [6, 'Trail Courier'], [15, 'Meridian Courier'],
  [30, 'Swift Hand'], [55, 'Master of Roads'], [90, 'Legend of the Vale'],
];
const SIDE_QUESTS = {
  meridian: { title: 'Gate Report', kind: 'visit', target: [150, 130], reward: 40, xp: 20, text: 'Walk to the Vale south gate and check the road sign, then report back here in spirit — the board pays on arrival.' },
  amberfield: { title: 'Windmill Oil', kind: 'visit', target: [-298, -210], reward: 50, xp: 25, text: 'Carry oil to the great windmill west of Amberfield and check its sails.' },
  buffalo: { title: 'Feed the Ranch Hands', kind: 'fetch', good: 'meat', count: 2, reward: 70, xp: 30, text: 'Bring 2 meat to the Buffalo Bend board — rodeo week makes hungry hands.' },
  riverlight: { title: 'Smokehouse Order', kind: 'fetch', good: 'fish', count: 3, reward: 75, xp: 30, text: 'Bring 3 fresh fish to the Riverlight board for the smokehouse.' },
  pinewatch: { title: "Ranger's Watch", kind: 'visit', target: [586, 594], reward: 60, xp: 30, text: 'Climb to the Pinewatch lookout tower and scan the ridge for wolf sign.' },
};

// ---------- canvas signs / labels ----------
const signCache = new Map();
function signTexture(title, sub, bg, fg) {
  const k = title + '|' + (sub || '') + '|' + bg;
  if (signCache.has(k)) return signCache.get(k);
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, 496, 112);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const t = title.toUpperCase();
  let fs = 44;
  g.font = `700 ${fs}px Georgia, serif`;
  while (fs > 20 && g.measureText(t).width > 462) { fs -= 2; g.font = `700 ${fs}px Georgia, serif`; }
  g.fillText(t, 256, sub ? 44 : 64);
  if (sub) {
    let ss = 30;
    g.font = `italic ${ss}px Georgia, serif`;
    while (ss > 16 && g.measureText(sub).width > 462) { ss -= 2; g.font = `italic ${ss}px Georgia, serif`; }
    g.fillText(sub, 256, 92);
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  signCache.set(k, tex); return tex;
}
function signPlane(parent, title, sub, w, x, y, z, ry = 0, bg = '#3a2417', fg = '#f7e3b0') {
  // Timber backing board seated behind the face so signs read mounted
  // (never floating planes, never mirrored text from behind).
  box(parent, std(0x4a3018, 0.92), w + 0.2, w / 4 + 0.2, 0.1,
    x - Math.sin(ry) * 0.055, y, z - Math.cos(ry) * 0.055, ry);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4),
    new THREE.MeshStandardMaterial({ map: signTexture(title, sub, bg, fg), roughness: 0.85 }));
  m.position.set(x, y, z); m.rotation.y = ry; parent.add(m); return m;
}
function nameSprite(name, role) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(24,16,10,0.72)';
  g.beginPath(); g.roundRect(6, 6, 308, 68, 14); g.fill();
  g.strokeStyle = 'rgba(244,196,78,0.9)'; g.lineWidth = 3; g.stroke();
  g.textAlign = 'center'; g.fillStyle = '#ffe9b0';
  let nfs = 30; g.font = `700 ${nfs}px Georgia, serif`;
  while (nfs > 16 && g.measureText(name).width > 292) { nfs -= 2; g.font = `700 ${nfs}px Georgia, serif`; }
  g.fillText(name, 160, 38);
  g.fillStyle = '#e8d9b8';
  let rfs = 22; g.font = `italic ${rfs}px Georgia, serif`;
  while (rfs > 13 && g.measureText(role).width > 292) { rfs -= 1; g.font = `italic ${rfs}px Georgia, serif`; }
  g.fillText(role, 160, 64);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(3.6, 0.9, 1); return sp;
}

// ---------- shared prop builders ----------
const WOOD = 0x8a5a34, DARKWOOD = 0x5d3b22, STONE = 0x9a938c;
const groundY = (x, z) => heightAt(x, z) + 0.18;
function pad(parent, x, z, r, color) {
  const top = heightAt(x, z) + 0.18;
  const m = cyl(parent, std(color, 0.98), r, r + 2.4, 3.2, x, top - 1.6, z, 28);
  m.castShadow = false; return top;
}
function solarPanel(parent, x, y, z, ry = 0, tilt = -0.5, s = 1) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const p = box(g, std(0x1d3f6e, 0.32, { metalness: 0.35, flatShading: false }), 2.7 * s, 0.12, 1.8 * s, 0, 0.55 * s, 0);
  p.rotation.x = tilt;
  const frameM = std(0xb9c4cc, 0.5, { metalness: 0.4, flatShading: false });
  for (const ez of [-0.9, 0.9]) {
    box(g, frameM, 2.82 * s, 0.08, 0.12, 0,
      0.55 * s - Math.sin(tilt) * ez * s, Math.cos(tilt) * ez * s).rotation.x = tilt;
  }
  for (const ex of [-1.36, 1.36]) {
    box(g, frameM, 0.1, 0.08, 1.86 * s, ex * s, 0.55 * s, 0).rotation.x = tilt;
  }
  for (const cx of [-0.45, 0.45]) { // cell divider lines on the glass
    box(g, std(0x7fb5d9, 0.4, { flatShading: false }), 0.035, 0.03, 1.72 * s,
      cx * s, 0.63 * s, 0).rotation.x = tilt;
  }
  for (const lx of [-1.1, 1.1]) { // tall front legs + short rear legs
    cyl(g, std(0x6b6f73, 0.6), 0.06, 0.06, 1.05 * s, lx * s, 0.42 * s, 0.55 * s, 8);
    cyl(g, std(0x6b6f73, 0.6), 0.06, 0.06, 0.42 * s, lx * s, 0.12 * s, -0.55 * s, 8);
  }
  box(g, std(0x6b6f73, 0.6), 2.3 * s, 0.07, 0.07, 0, 0.3 * s, 0.55 * s);
  return g;
}
function crates(parent, x, z, n, seed) {
  const rnd = mulberry(seed);
  const spots = [[-0.52, -0.5], [0.55, -0.42], [-0.45, 0.55], [0.6, 0.6], [0.05, 0.05]];
  for (let i = 0; i < n; i++) {
    const top = i === 4;
    const s = top ? 0.82 : 0.94;
    const cx = x + spots[i][0], cz = z + spots[i][1];
    const baseY = top ? groundY(x, z) + 0.94 : groundY(cx, cz);
    const ry = (rnd() - 0.5) * 0.22;
    box(parent, std([0xa97c50, 0x96703f, 0xb98d5a][i % 3], 0.95), s, s, s, cx, baseY + s / 2, cz, ry);
    box(parent, std(0x6e4a26, 0.95), s + 0.07, 0.1, s + 0.07, cx, baseY + s - 0.06, cz, ry);
    box(parent, std(0x6e4a26, 0.95), s + 0.05, 0.09, s + 0.05, cx, baseY + s * 0.45, cz, ry);
  }
}
function barrels(parent, x, z, n, color = 0x7a4e2c) {
  for (let i = 0; i < n; i++) {
    const bx = x + (i % 3) * 0.95, bz = z + Math.floor(i / 3) * 0.95, y = groundY(bx, bz);
    cyl(parent, std(color, 0.9, { flatShading: false }), 0.4, 0.45, 1.05, bx, y + 0.53, bz, 18);
    cyl(parent, std(0x6e4a26, 0.92, { flatShading: false }), 0.39, 0.39, 0.05, bx, y + 1.07, bz, 18);
    for (const hy of [0.24, 0.82]) {
      cyl(parent, std(0x4a4d52, 0.55, { metalness: 0.4, flatShading: false }),
        0.465 - hy * 0.03, 0.465 - hy * 0.03, 0.09, bx, y + hy, bz, 18);
    }
  }
}
function hayBale(parent, x, z, ry = 0) {
  const m = cyl(parent, std(0xe3b95c, 1, { flatShading: false }), 0.85, 0.85, 1.3, x, groundY(x, z) + 0.85, z, 20);
  m.rotation.z = Math.PI / 2; m.rotation.y = ry;
  for (const off of [-0.42, 0, 0.42]) {
    cyl(m, std(0xa8763e, 0.95, { flatShading: false }), 0.865, 0.865, 0.07, 0, off, 0, 20);
  }
  return m;
}
function fridgeBox(parent, x, z, ry, label) {
  const g = new THREE.Group(); g.position.set(x, groundY(x, z), z); g.rotation.y = ry; parent.add(g);
  box(g, std(0x8a6a45, 0.95), 3.2, 0.22, 2, 0, 0.11, 0); // pallet
  for (const px of [-1.35, -0.45, 0.45, 1.35]) box(g, std(0x6e4a26, 0.95), 0.34, 0.24, 2.04, px, 0.11, 0);
  box(g, std(0xf2f4f4, 0.45), 3, 2.2, 1.8, 0, 1.32, 0);
  box(g, std(0x2e7fb8, 0.5), 3.02, 0.4, 1.82, 0, 0.75, 0);
  for (let i = 0; i < 4; i++) box(g, std(0x9fb4bc, 0.6), 0.9, 0.08, 0.05, -0.85, 1.7 + i * 0.18, 0.92);
  signPlane(g, label || 'COLD CHAIN', 'keep frozen · courier', 2.2, 0.35, 2.05, 0.93, 0, '#14486e', '#dff3ff');
  ball(g, std(0x53e9ff, 0.3, { emissive: 0x1d7f99, emissiveIntensity: 1.4, flatShading: false }), 0.09, 1.35, 2.3, 0.92);
  box(g, std(0x9fb4bc, 0.6), 0.05, 2.0, 0.04, -0.18, 1.36, 0.92); // door seam
  box(g, std(0x4a4d52, 0.5, { metalness: 0.5 }), 0.07, 0.85, 0.07, -0.34, 1.5, 0.96); // handle
  for (const hy of [0.62, 2.1]) box(g, std(0x4a4d52, 0.5, { metalness: 0.5 }), 0.22, 0.12, 0.05, 1.42, hy, 0.92);
  box(g, std(0x2e7fb8, 0.5), 3.04, 0.1, 1.84, 0, 2.44, 0); // top trim
  return g;
}
function pickup(parent, x, z, ry, color) {
  const g = new THREE.Group(); g.position.set(x, groundY(x, z), z); g.rotation.y = ry; parent.add(g);
  const body = std(color, 0.45, { metalness: 0.25, flatShading: false });
  box(g, body, 2, 0.75, 5.2, 0, 0.85, 0);                       // chassis/bed base
  box(g, body, 1.9, 0.95, 1.7, 0, 1.68, 1.15);                  // cab
  box(g, std(0x22303c, 0.2, { metalness: 0.4 }), 1.94, 0.5, 1.74, 0, 1.85, 1.15); // glass band
  box(g, body, 2, 0.55, 0.18, 0, 1.35, -2.55);                  // tailgate
  box(g, body, 0.16, 0.55, 2.5, -0.95, 1.35, -1.3); box(g, body, 0.16, 0.55, 2.5, 0.95, 1.35, -1.3);
  box(g, std(0xd8dde0, 0.35, { metalness: 0.5 }), 1.9, 0.4, 0.15, 0, 0.8, 2.65); // bumper/grille
  for (const sx of [-1, 1]) {
    cyl(g, std(0x2c2620, 0.6, { flatShading: false }), 0.21, 0.21, 0.12, sx * 0.68, 1.05, 2.6, 14).rotation.x = Math.PI / 2;
    ball(g, std(0xffe9a8, 0.3, { emissive: 0xffc95e, emissiveIntensity: 0.9, flatShading: false }), 0.16, sx * 0.68, 1.05, 2.66);
    box(g, std(0xb03a2e, 0.5, { emissive: 0x6e1408, emissiveIntensity: 0.6 }), 0.34, 0.18, 0.07, sx * 0.7, 1.0, -2.66);
  }
  for (const [wx, wz] of [[-0.95, 1.7], [0.95, 1.7], [-0.95, -1.7], [0.95, -1.7]]) {
    const w = cyl(g, std(0x1c1c1e, 0.95, { flatShading: false }), 0.48, 0.48, 0.34, wx, 0.48, wz, 22); w.rotation.z = Math.PI / 2;
    const hub = cyl(g, std(0xb9c4cc, 0.4, { metalness: 0.5, flatShading: false }), 0.2, 0.2, 0.37, wx, 0.48, wz, 14); hub.rotation.z = Math.PI / 2;
    const cap = cyl(g, std(0x4a4d52, 0.5, { metalness: 0.5, flatShading: false }), 0.08, 0.08, 0.4, wx, 0.48, wz, 10); cap.rotation.z = Math.PI / 2;
  }
  box(g, body, 1.98, 0.14, 1.82, 0, 2.2, 1.15); // cab roof cap
  for (const sx of [-1, 1]) {
    box(g, body, 0.13, 0.95, 0.13, sx * 0.9, 1.68, 1.95); // A-pillars
    box(g, body, 0.13, 0.95, 0.13, sx * 0.9, 1.68, 0.36); // B-pillars
    box(g, std(0x2c2620, 0.7), 0.04, 0.9, 0.05, sx * 1.01, 1.05, 0.55); // door seam
    box(g, std(0x2c2620, 0.7), 0.05, 0.06, 0.32, sx * 1.02, 1.28, 0.78); // handle
    box(g, std(0x2c2620, 0.7), 0.24, 0.05, 0.05, sx * 1.06, 1.92, 1.9); // mirror arm
    box(g, std(0x22303c, 0.25, { metalness: 0.4, flatShading: false }), 0.06, 0.32, 0.22, sx * 1.2, 1.88, 1.9);
    box(g, std(0x2c2620, 0.8), 0.18, 0.1, 1.2, sx * 1.02, 0.42, 0.9); // side step
    for (const wz of [1.7, -1.7]) { // wheel-arch trim ring on the body side
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.07, 8, 20, Math.PI),
        std(0x2c2620, 0.8, { flatShading: false }));
      arch.position.set(sx * 1.0, 0.5, wz); arch.rotation.y = Math.PI / 2;
      arch.castShadow = true; g.add(arch);
    }
    box(g, std(0x1c1c1e, 0.95), 0.34, 0.55, 0.06, sx * 0.95, 0.32, -2.28); // mudflap
  }
  for (const rz of [-2.25, -1.55, -0.85]) box(g, std(0x5d3b22, 0.95), 1.7, 0.05, 0.14, 0, 1.26, rz);
  box(g, std(0xa97c50, 0.95), 0.9, 0.7, 0.9, -0.4, 1.62, -1.6, 0.2); // crate in bed
  box(g, std(0x6e4a26, 0.95), 0.96, 0.1, 0.96, -0.4, 1.94, -1.6, 0.2);
  box(g, std(0x6e4a26, 0.95), 0.94, 0.09, 0.94, -0.4, 1.5, -1.6, 0.2);
  return g;
}
function tractor(parent, x, z, ry, color = 0x3f7a3a) {
  const g = new THREE.Group(); g.position.set(x, groundY(x, z), z); g.rotation.y = ry; parent.add(g);
  const body = std(color, 0.5, { metalness: 0.2 });
  box(g, body, 1.5, 1, 2.6, 0, 1.25, 0.9);                      // hood
  box(g, std(0x2c2c2e, 0.7), 1.3, 0.7, 0.2, 0, 1.15, 2.25);     // grille
  box(g, body, 1.7, 0.25, 1.7, 0, 2.95, -0.9);                  // cab roof
  box(g, std(0x22303c, 0.2, { metalness: 0.4 }), 1.6, 1.35, 1.6, 0, 2.15, -0.9); // cab glass
  cyl(g, std(0x333336, 0.6, { flatShading: false }), 0.09, 0.09, 1.3, 0.55, 2.2, 1.7, 12); // exhaust
  cone(g, std(0x333336, 0.6, { flatShading: false }), 0.17, 0.18, 0.55, 2.92, 1.7, 12);
  box(g, body, 1.86, 0.16, 1.86, 0, 3.12, -0.9); // cab roof overhang
  for (const [px, pz] of [[-0.78, -0.14], [0.78, -0.14], [-0.78, -1.66], [0.78, -1.66]])
    box(g, body, 0.13, 1.4, 0.13, px, 2.18, pz); // cab pillars
  for (let i = 0; i < 4; i++) box(g, std(0xb9c4cc, 0.45, { metalness: 0.5 }), 1.14, 0.07, 0.04, 0, 0.92 + i * 0.17, 2.37);
  for (const sx of [-1, 1]) {
    cyl(g, std(0x2c2620, 0.6, { flatShading: false }), 0.17, 0.17, 0.14, sx * 0.58, 1.62, 2.18, 12).rotation.x = Math.PI / 2;
    ball(g, std(0xffe9a8, 0.3, { emissive: 0xffc95e, emissiveIntensity: 0.9, flatShading: false }), 0.13, sx * 0.58, 1.62, 2.26);
    box(g, std(0x4a4d52, 0.6, { metalness: 0.4 }), 0.55, 0.08, 0.4, sx * 0.95, 0.62, -0.05); // step
    box(g, std(0x4a4d52, 0.6, { metalness: 0.4 }), 0.5, 0.08, 0.36, sx * 0.92, 1.02, -0.05);
    const fender = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.13, 8, 22, Math.PI),
      std(color, 0.5, { metalness: 0.2, flatShading: false }));
    fender.position.set(sx * 0.95, 1.08, -1.05); fender.rotation.y = Math.PI / 2;
    fender.scale.set(1, 1, 2.2); fender.castShadow = true; g.add(fender);
  }
  box(g, std(0x2c2c2e, 0.7), 0.7, 0.5, 0.16, 0, 1.55, -1.78); // rear hitch block
  for (const sx of [-1, 1]) {
    const rear = cyl(g, std(0x1c1c1e, 0.95, { flatShading: false }), 1.05, 1.05, 0.5, sx * 0.95, 1.05, -1.05, 26); rear.rotation.z = Math.PI / 2;
    const hub = cyl(g, std(0xe8c84a, 0.5, { flatShading: false }), 0.42, 0.42, 0.54, sx * 0.95, 1.05, -1.05, 16); hub.rotation.z = Math.PI / 2;
    const front = cyl(g, std(0x1c1c1e, 0.95, { flatShading: false }), 0.55, 0.55, 0.36, sx * 0.8, 0.55, 1.85, 22); front.rotation.z = Math.PI / 2;
    const fhub = cyl(g, std(0xe8c84a, 0.5, { flatShading: false }), 0.2, 0.2, 0.4, sx * 0.8, 0.55, 1.85, 12); fhub.rotation.z = Math.PI / 2;
  }
  return g;
}
function radioMast(parent, x, z, animators) {
  const g = new THREE.Group(); g.position.set(x, groundY(x, z), z); parent.add(g);
  cyl(g, std(0x707880, 0.5, { metalness: 0.5 }), 0.09, 0.22, 15, 0, 7.5, 0, 8);
  for (let i = 0; i < 4; i++) box(g, std(0x707880, 0.5, { metalness: 0.5 }), 2.2 - i * 0.4, 0.09, 0.09, 0, 9.5 + i * 1.6, 0, i * 0.7);
  const dish = cone(g, std(0xd8dde0, 0.4, { flatShading: false }), 0.85, 0.5, 0.8, 11.5, 0, 20); dish.rotation.z = -1.1;
  box(g, std(0x707880, 0.5, { metalness: 0.5 }), 0.85, 0.09, 0.09, 0.42, 11.5, 0);
  for (let i = 0; i < 3; i++) { // guy wires to ground anchors
    const a = i / 3 * Math.PI * 2 + 0.6;
    const top = new THREE.Vector3(0, 12.6, 0);
    const foot = new THREE.Vector3(Math.cos(a) * 5.2, 0.05, Math.sin(a) * 5.2);
    const dir = foot.clone().sub(top);
    const wire = cyl(g, std(0x3a3f47, 0.6, { metalness: 0.5 }), 0.022, 0.022, dir.length(),
      (top.x + foot.x) / 2, (top.y + foot.y) / 2, (top.z + foot.z) / 2, 5);
    wire.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    wire.castShadow = false;
    box(g, std(0x8d8578, 0.95), 0.55, 0.35, 0.55, foot.x, 0.17, foot.z);
  }
  box(g, std(0x2c3438, 0.7), 0.9, 0.08, 0.05, 0.9, 1.15, 0.37); // cabinet vent
  ball(g, std(0x53e9ff, 0.3, { emissive: 0x1d7f99, emissiveIntensity: 1.2, flatShading: false }), 0.07, 0.55, 1.32, 0.37);
  const beacon = ball(g, new THREE.MeshBasicMaterial({ color: 0xff4444 }), 0.22, 0, 15.2, 0);
  beacon.castShadow = false;
  box(g, std(0x4a5a63, 0.7), 1.2, 1.5, 0.7, 0.9, 0.75, 0); // radio cabinet
  animators.push((dt, t) => { beacon.visible = Math.sin(t * 2.4 + x) > -0.2; });
  return g;
}
function fenceRun(parent, x1, z1, x2, z2, h = 1.15) {
  const len = dist2(x1, z1, x2, z2), n = Math.max(1, Math.round(len / 4.5));
  const ry = Math.atan2(x2 - x1, z2 - z1);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const px = x1 + (x2 - x1) * i / n, pz = z1 + (z2 - z1) * i / n;
    const gy = groundY(px, pz);
    pts.push([px, gy, pz]);
    box(parent, std(DARKWOOD, 0.95), 0.16, h + 0.3, 0.16, px, gy + (h + 0.3) / 2 - 0.12, pz, ry);
    box(parent, std(DARKWOOD, 0.95), 0.24, 0.08, 0.24, px, gy + h + 0.2, pz, ry);
  }
  // Rails per span, pitched between post tops so they never float or
  // sink on a slope (one long rail used the midpoint height).
  for (let i = 0; i < n; i++) {
    const [ax, ay, az] = pts[i], [bx, by, bz] = pts[i + 1];
    const span = Math.hypot(bx - ax, bz - az);
    for (const fy of [0.45, 0.95]) {
      const rail = box(parent, std(WOOD, 0.95), 0.09, 0.14,
        Math.hypot(span, by - ay) + 0.1,
        (ax + bx) / 2, (ay + by) / 2 + fy * h, (az + bz) / 2, ry);
      rail.rotation.order = 'YXZ';
      rail.rotation.x = -Math.atan2(by - ay, span);
    }
  }
}
function fenceRing(parent, cx, cz, r, gapAt = null) {
  const seg = 20;
  for (let i = 0; i < seg; i++) {
    const a1 = i / seg * Math.PI * 2, a2 = (i + 1) / seg * Math.PI * 2;
    if (gapAt !== null && Math.abs(((a1 - gapAt + Math.PI * 3) % (Math.PI * 2)) - Math.PI) > Math.PI - 0.35) continue;
    fenceRun(parent, cx + Math.cos(a1) * r, cz + Math.sin(a1) * r, cx + Math.cos(a2) * r, cz + Math.sin(a2) * r, 1.3);
  }
}
function pineTree(parent, x, z, s = 1) {
  const y = heightAt(x, z);
  cyl(parent, std(0x5d4030, 1), 0.22 * s, 0.34 * s, 2.2 * s, x, y + 1.1 * s, z, 8);
  cone(parent, std(0x2e5d3a, 0.95), 1.9 * s, 3.6 * s, x, y + 3.6 * s, z, 10);
  cone(parent, std(0x35704a, 0.95), 1.35 * s, 2.8 * s, x, y + 5.6 * s, z, 10);
  cone(parent, std(0x3f8557, 0.95), 0.8 * s, 2 * s, x, y + 7.3 * s, z, 8);
}
function roundTree(parent, x, z, s = 1, leaf = 0x5d9448) {
  const y = heightAt(x, z);
  cyl(parent, std(0x6b4a2e, 1), 0.24 * s, 0.4 * s, 2.6 * s, x, y + 1.3 * s, z, 8);
  ball(parent, std(leaf, 0.95), 1.9 * s, x, y + 3.9 * s, z, 1, 0.88, 1);
  ball(parent, std(leaf, 0.95), 1.25 * s, x + 1.2 * s, y + 3.1 * s, z + 0.5 * s);
  ball(parent, std(leaf, 0.95), 1.05 * s, x - 1.15 * s, y + 3.3 * s, z - 0.4 * s);
}

// Building with hip roof, porch, sign, windows; kind: house|barn|stable|shed|lodge
function building(parent, village, spec) {
  const { dx, dz, w = 9, d = 7.5, h = 4.4, wall = 0xf0e0c0, roof = 0xa8542f, sign, sub, kind = 'house', solar = false, chimney = false } = spec;
  const x = village.x + dx, z = village.z + dz;
  const ry = spec.ry !== undefined ? spec.ry : Math.atan2(-dx, -dz);
  pad(parent, x, z, Math.max(w, d) * 0.8, village.padColor);
  const g = new THREE.Group(); g.position.set(x, heightAt(x, z) + 0.13, z); g.rotation.y = ry; parent.add(g);
  const wallM = std(wall, 0.92), roofM = std(roof, 0.9), trimM = std(DARKWOOD, 0.9);
  box(g, std(STONE, 0.98), w + 0.5, 0.7, d + 0.5, 0, 0.35, 0); // stone base
  if (kind === 'stable' || kind === 'shed') {
    box(g, wallM, w, h, 0.35, 0, h / 2 + 0.4, -d / 2);
    box(g, wallM, 0.35, h, d, -w / 2, h / 2 + 0.4, 0);
    box(g, wallM, 0.35, h, d, w / 2, h / 2 + 0.4, 0);
    for (const px of [-w / 2 + 0.3, 0, w / 2 - 0.3]) cyl(g, trimM, 0.14, 0.14, h, px, h / 2 + 0.4, d / 2 - 0.2, 10);
    box(g, trimM, w, 0.3, 0.24, 0, h + 0.28, d / 2 - 0.2); // header beam on the posts
    for (const px of [-w / 2 + 0.3, w / 2 - 0.3]) { // knee braces
      const kb = box(g, trimM, 0.12, 1.15, 0.12, px + (px < 0 ? 0.34 : -0.34), h - 0.25, d / 2 - 0.2);
      kb.rotation.z = px < 0 ? -0.72 : 0.72;
    }
    for (let i = 0; i < 4; i++) { // stall gate rails across the open front
      const gx = -w / 2 + (i + 0.5) * w / 4;
      if (kind !== 'stable') break;
      box(g, std(WOOD, 0.95), w / 4 - 0.35, 0.13, 0.09, gx, 1.28, d / 2 - 0.22);
      box(g, std(WOOD, 0.95), w / 4 - 0.35, 0.13, 0.09, gx, 0.78, d / 2 - 0.22);
    }
    if (kind === 'stable') { // trough + saddle rail by the front posts
      box(g, std(0x6e4a26, 0.95), 2.6, 0.5, 0.8, -w / 4, 0.62, d / 2 + 0.75);
      box(g, std(0x3d8fbf, 0.25, { flatShading: false }), 2.35, 0.08, 0.58, -w / 4, 0.86, d / 2 + 0.75);
      box(g, trimM, 2.2, 0.1, 0.1, w / 4, 1.45, d / 2 + 0.55);
      for (const px of [w / 4 - 1.0, w / 4 + 1.0]) cyl(g, trimM, 0.07, 0.07, 1.45, px, 0.72, d / 2 + 0.55, 8);
      box(g, std(0x8c3a2e, 0.9), 0.85, 0.28, 0.55, w / 4, 1.62, d / 2 + 0.55); // saddle
    }
    if (kind === 'stable') for (let i = 1; i < 4; i++) {
      box(g, std(WOOD, 0.95), 0.14, 1.5, d - 1.4, -w / 2 + i * w / 4, 1.15, -0.4);
      box(g, std(0xe3b95c, 1), w / 4 - 0.7, 0.5, 1.4, -w / 2 + (i - 0.5) * w / 4, 0.65, -d / 2 + 1.2); // hay in stall
    }
  } else {
    box(g, wallM, w, h, d, 0, h / 2 + 0.4, 0);
    // corner timbers (modern-cowboy lodge feel)
    for (const [cx, cz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]])
      box(g, trimM, 0.34, h, 0.34, cx, h / 2 + 0.4, cz);
    // door + windows on front (+z)
    if (kind === 'barn') {
      box(g, std(0x6e3524, 0.95), 3.4, 3.6, 0.16, 0, 2.2, d / 2 + 0.05);
      const d1 = box(g, trimM, 0.24, 4.6, 0.1, 0, 2.2, d / 2 + 0.16); d1.rotation.z = 0.72;
      const d2 = box(g, trimM, 0.24, 4.6, 0.1, 0, 2.2, d / 2 + 0.16); d2.rotation.z = -0.72;
      for (const sx of [-1, 1]) box(g, trimM, 0.3, 3.9, 0.22, sx * 1.85, 2.25, d / 2 + 0.08);
      box(g, trimM, 4.0, 0.32, 0.22, 0, 4.22, d / 2 + 0.08);
      box(g, trimM, 0.14, 3.6, 0.08, 0, 2.2, d / 2 + 0.17); // centre seam
      for (const sx of [-1, 1]) for (const hy of [1.0, 3.4])
        box(g, std(0x2c2620, 0.6, { metalness: 0.5 }), 0.7, 0.14, 0.06, sx * 1.35, hy, d / 2 + 0.19);
      // loft hatch above the doors, framed with a cross brace
      box(g, std(0x6e3524, 0.95), 1.3, 1.3, 0.14, -w / 2 + 1.7, h - 0.85, d / 2 + 0.05);
      box(g, trimM, 1.46, 0.16, 0.18, -w / 2 + 1.7, h - 0.14, d / 2 + 0.07);
      box(g, trimM, 1.46, 0.16, 0.18, -w / 2 + 1.7, h - 1.56, d / 2 + 0.07);
      const lb = box(g, trimM, 0.16, 1.7, 0.08, -w / 2 + 1.7, h - 0.85, d / 2 + 0.15);
      lb.rotation.z = 0.65;
    } else {
      box(g, std(0x4c3018, 0.9), 1.25, 2.5, 0.16, 0, 1.65, d / 2 + 0.05);
      for (const sx of [-1, 1]) box(g, trimM, 0.2, 2.72, 0.2, sx * 0.72, 1.68, d / 2 + 0.07);
      box(g, trimM, 1.66, 0.24, 0.22, 0, 3.06, d / 2 + 0.07);
      for (const py of [2.28, 1.05]) { // raised door panels
        box(g, std(0x6e4a26, 0.9), 0.88, 0.95, 0.05, 0, py, d / 2 + 0.14);
        box(g, std(0x4c3018, 0.9), 0.66, 0.74, 0.04, 0, py, d / 2 + 0.17);
      }
      box(g, std(0xc9a24e, 0.45, { metalness: 0.6 }), 1.1, 0.18, 0.04, 0, 0.52, d / 2 + 0.14);
      ball(g, std(0xf4c44e, 0.35, { metalness: 0.6, flatShading: false }), 0.09, 0.42, 1.65, d / 2 + 0.2);
      box(g, std(STONE, 0.98), 1.9, 0.2, 0.7, 0, 0.42, d / 2 + 0.4); // threshold stone
    }
    const winM = std(0xffd98a, 0.35, { emissive: 0xffb84d, emissiveIntensity: 0.5 });
    const shutterM = std(village.accent, 0.88);
    for (const wx of [-w / 2 + 1.6, w / 2 - 1.6]) {
      box(g, trimM, 1.3, 1.5, 0.12, wx, 2.5, d / 2 + 0.04);
      box(g, winM, 1.05, 1.25, 0.1, wx, 2.5, d / 2 + 0.08);
      box(g, trimM, 0.08, 1.25, 0.06, wx, 2.5, d / 2 + 0.14); // mullions
      box(g, trimM, 1.05, 0.08, 0.06, wx, 2.5, d / 2 + 0.14);
      box(g, trimM, 1.5, 0.14, 0.26, wx, 1.7, d / 2 + 0.1); // sill
      box(g, trimM, 1.44, 0.16, 0.2, wx, 3.32, d / 2 + 0.08); // header
      for (const sd of [-1, 1]) { // louvred shutters, seated on the wall
        box(g, shutterM, 0.42, 1.42, 0.07, wx + sd * 0.9, 2.5, d / 2 + 0.06);
        for (const ly of [2.05, 2.5, 2.95])
          box(g, trimM, 0.36, 0.07, 0.04, wx + sd * 0.9, ly, d / 2 + 0.11);
      }
      box(g, trimM, 1.2, 0.18, 0.3, wx, 1.52, d / 2 + 0.18); // flower trough
      for (const fx of [-0.36, 0, 0.36])
        ball(g, std(fx ? 0x5d9448 : 0xd94a6e, 0.9, { flatShading: false }), 0.16, wx + fx, 1.68, d / 2 + 0.18, 1, 0.8, 1);
    }
    for (const sx of [-1, 1]) { // side windows framed like the front
      box(g, trimM, 0.12, 1.34, 1.34, sx * (w / 2 + 0.04), 2.6, 0);
      box(g, winM, 0.1, 1.1, 1.1, sx * (w / 2 + 0.08), 2.6, 0);
      box(g, trimM, 0.06, 1.1, 0.08, sx * (w / 2 + 0.14), 2.6, 0);
      box(g, trimM, 0.06, 0.08, 1.1, sx * (w / 2 + 0.14), 2.6, 0);
      box(g, trimM, 0.26, 0.14, 1.54, sx * (w / 2 + 0.1), 1.86, 0);
    }
    // Siding bands: low band split around the door, high band under eaves.
    for (const sx of [-1, 1]) {
      const segW = w / 2 - 1.05;
      if (kind !== 'barn') box(g, trimM, segW, 0.12, 0.07, sx * (1.0 + segW / 2), 1.02, d / 2 + 0.035);
      box(g, trimM, 0.07, 0.12, d - 0.3, sx * (w / 2 + 0.035), 1.02, 0);
      if (h > 4.3) box(g, trimM, 0.07, 0.12, d - 0.3, sx * (w / 2 + 0.035), h - 0.05, 0);
    }
    box(g, trimM, w - 0.3, 0.12, 0.07, 0, 1.02, -d / 2 - 0.035);
    // porch
    if (kind !== 'barn') {
      box(g, std(WOOD, 0.95), w * 0.82, 0.22, 2, 0, 0.5, d / 2 + 1);
      for (let i = 0; i < 5; i++) // deck plank seams, near-flush
        box(g, trimM, w * 0.8, 0.025, 0.05, 0, 0.615, d / 2 + 0.25 + i * 0.42);
      box(g, trimM, w * 0.84, 0.2, 0.14, 0, 0.48, d / 2 + 2.02); // deck fascia
      box(g, std(STONE, 0.98), 2.2, 0.2, 0.65, 0, 0.3, d / 2 + 2.35); // entry steps
      box(g, std(STONE, 0.98), 2.6, 0.18, 0.65, 0, 0.1, d / 2 + 2.85);
      const awn = box(g, roofM, w * 0.86, 0.14, 2.3, 0, 3.35, d / 2 + 1.05); awn.rotation.x = 0.22;
      for (let i = 0; i < 4; i++) { // awning battens following the slope
        const bat = box(g, trimM, w * 0.86, 0.05, 0.1, 0,
          3.35 - Math.sin(0.22) * (-0.85 + i * 0.57) + 0.09,
          d / 2 + 1.05 + Math.cos(0.22) * (-0.85 + i * 0.57));
        bat.rotation.x = 0.22;
      }
      box(g, trimM, w * 0.86, 0.26, 0.08, 0, 3.02, d / 2 + 2.18); // awning valance
      for (const px of [-w * 0.38, w * 0.38]) {
        // Post top meets the awning underside (was poking through it).
        cyl(g, trimM, 0.11, 0.13, 2.5, px, 1.85, d / 2 + 1.85, 10);
        box(g, std(STONE, 0.98), 0.42, 0.22, 0.42, px, 0.68, d / 2 + 1.85);
        box(g, trimM, 0.3, 0.14, 0.3, px, 3.02, d / 2 + 1.85); // capital
        const brace = box(g, trimM, 0.09, 1.05, 0.09, px, 2.72, d / 2 + 1.52);
        brace.rotation.x = 0.72;
        // side rail from post back to the wall
        box(g, trimM, 0.08, 0.09, 1.85, px, 1.42, d / 2 + 0.95);
        for (const rz of [0.35, 0.95, 1.55])
          box(g, trimM, 0.06, 0.78, 0.06, px, 1.0, d / 2 + rz);
      }
      box(g, trimM, w * 0.8, 0.16, 0.16, 0, 3.06, d / 2 + 1.85); // porch beam
    }
  }
  // hip roof (4-sided cone, elongated)
  const roofH = 1.6 + Math.min(w, d) * 0.22;
  const roofHolder = new THREE.Group(); roofHolder.position.y = h + 0.4 + roofH / 2; g.add(roofHolder);
  cone(roofHolder, roofM, Math.hypot(w, d) / 2 + 0.55, roofH, 0, 0, 0, 4).rotation.y = Math.PI / 4;
  roofHolder.scale.set((w + 1.1) / (Math.hypot(w, d) + 1.1) * Math.SQRT2, 1, (d + 1.1) / (Math.hypot(w, d) + 1.1) * Math.SQRT2);
  box(g, trimM, w + 0.7, 0.28, d + 0.7, 0, h + 0.42, 0); // eaves beam
  ball(g, trimM, 0.3, 0, h + 0.4 + roofH + 0.08, 0, 1, 0.75, 1); // ridge cap
  cyl(g, trimM, 0.07, 0.07, 0.55, 0, h + 0.4 + roofH + 0.3, 0, 8);
  ball(g, std(village.accent, 0.7, { flatShading: false }), 0.13, 0, h + 0.4 + roofH + 0.62, 0);
  if (chimney) {
    box(g, std(0x8a5a4a, 0.95), 0.8, 2.2, 0.8, w / 4, h + roofH * 0.75, -d / 5);
    box(g, std(0x6e4636, 0.95), 1.02, 0.2, 1.02, w / 4, h + roofH * 0.75 + 1.16, -d / 5);
    box(g, std(0x2c2620, 0.9), 0.5, 0.22, 0.5, w / 4, h + roofH * 0.75 + 1.34, -d / 5);
    box(g, trimM, 1.1, 0.14, 1.1, w / 4, h + roofH * 0.75 - 0.55, -d / 5); // flashing
  }
  if (solar) solarPanel(g, -w / 5, h + roofH * 0.62, d / 6, 0.15, -0.42, 1.05);
  if (sign) {
    const bg = '#' + new THREE.Color(village.accent).multiplyScalar(0.42).getHexString();
    if (kind === 'barn') {
      // Above the barn doors, clear of the eaves beam.
      signPlane(g, sign, sub, Math.min(w * 0.52, 5.6), w * 0.2, h - 0.48, d / 2 + 0.14, 0, bg, '#fff3d0');
    } else if (kind === 'stable' || kind === 'shed') {
      // On the header beam face of the open front.
      const sw2 = Math.min(w * 0.66, 6.4);
      signPlane(g, sign, sub, sw2, 0, h - 0.62, d / 2 + 0.16, 0, bg, '#fff3d0');
      for (const sx of [-1, 1]) // hanger straps header -> sign back
        box(g, trimM, 0.12, 0.7, 0.34, sx * sw2 * 0.36, h - 0.05, d / 2 + 0.02);
    } else {
      // False-front sign over the porch: the old wall position sliced
      // through both the porch awning and the eaves beam on low houses.
      const sw = Math.min(w * 0.84, 7.0);
      signPlane(g, sign, sub, sw, 0, 2.86, d / 2 + 2.3, 0, bg, '#fff3d0');
      for (const sx of [-1, 1]) { // struts from porch beam to sign back
        const strut = cyl(g, trimM, 0.05, 0.05, 0.62, sx * sw * 0.36, 3.3, d / 2 + 2.02, 8);
        strut.rotation.x = 0.62; // beam top -> sign back, ends seated
        box(g, trimM, 0.12, 0.5, 0.12, sx * sw * 0.36, 3.62, d / 2 + 2.24);
      }
      box(g, trimM, sw + 0.3, 0.14, 0.16, 0, 2.86 + sw / 8 + 0.17, d / 2 + 2.28);
    }
  }
  const front = { x: x + Math.sin(ry) * (d / 2 + 2.2), z: z + Math.cos(ry) * (d / 2 + 2.2) };
  return { group: g, x, z, ry, front, spec };
}

function person(parent, village, spec) {
  const x = village.x + spec.dx, z = village.z + spec.dz;
  const g = new THREE.Group(); g.position.set(x, groundY(x, z), z);
  g.rotation.y = spec.ry !== undefined ? spec.ry : Math.atan2(-spec.dx, -spec.dz);
  parent.add(g);
  const skin = std(spec.skin || 0xd9a066, 0.8), top = std(spec.top, 0.92), legs = std(spec.legs || 0x3d4a63, 0.95);
  box(g, legs, 0.34, 0.92, 0.38, -0.21, 0.46, 0); box(g, legs, 0.34, 0.92, 0.38, 0.21, 0.46, 0);
  box(g, std(0x4c3018, 0.9), 0.38, 0.24, 0.62, -0.21, 0.12, 0.1); box(g, std(0x4c3018, 0.9), 0.38, 0.24, 0.62, 0.21, 0.12, 0.1); // boots
  box(g, top, 0.86, 0.98, 0.5, 0, 1.42, 0);                        // torso
  box(g, std(0x6e4a26, 0.9), 0.88, 0.2, 0.52, 0, 0.98, 0);         // belt
  const armL = box(g, top, 0.26, 0.92, 0.3, -0.58, 1.38, 0); armL.rotation.z = 0.14;
  const armR = box(g, top, 0.26, 0.92, 0.3, 0.58, 1.38, 0); armR.rotation.z = -0.14;
  ball(g, skin, 0.34, 0, 2.22, 0, 0.92, 1.05, 0.95);               // head
  const hatM = std(spec.hatColor || 0x8a5a34, 0.95);
  if (spec.hat === 'cap') {
    ball(g, hatM, 0.37, 0, 2.38, 0, 1, 0.55, 1);
    box(g, hatM, 0.55, 0.07, 0.5, 0, 2.34, 0.42);
  } else if (spec.hat === 'straw') {
    cyl(g, hatM, 0.62, 0.66, 0.07, 0, 2.44, 0, 16);
    cyl(g, hatM, 0.3, 0.36, 0.3, 0, 2.58, 0, 12);
  } else { // cowboy hat
    const brim = cyl(g, hatM, 0.58, 0.62, 0.07, 0, 2.46, 0, 16); brim.rotation.x = 0.06;
    cyl(g, hatM, 0.3, 0.37, 0.38, 0, 2.64, 0, 12);
    cyl(g, std(village.accent, 0.8), 0.38, 0.38, 0.1, 0, 2.5, 0, 12);
  }
  const label = nameSprite(spec.name, spec.role); label.position.y = 3.35; g.add(label);
  return { ...spec, village: village.id, x, z, group: g, baseY: g.position.y, line: 0, phase: Math.random() * 6.28 };
}

function noticeBoard(parent, village) {
  const [x, z] = village.board;
  const ry = Math.atan2(village.x - x, village.z - z) + Math.PI; // face outward approach
  const g = new THREE.Group(); g.position.set(x, groundY(x, z), z); g.rotation.y = ry; parent.add(g);
  pad(parent, x, z, 4.2, village.padColor || 0xc9b18a);
  cyl(g, std(DARKWOOD, 0.95), 0.14, 0.16, 3.1, -1.5, 1.55, 0, 8);
  cyl(g, std(DARKWOOD, 0.95), 0.14, 0.16, 3.1, 1.5, 1.55, 0, 8);
  box(g, std(0x6e4a26, 0.95), 3.6, 2.3, 0.18, 0, 2.15, 0);
  // pinned papers
  const c = document.createElement('canvas'); c.width = 512; c.height = 320;
  const ctx2 = c.getContext('2d');
  ctx2.fillStyle = '#8a6a45'; ctx2.fillRect(0, 0, 512, 320);
  const rnd = mulberry(x * 10 + z);
  for (let i = 0; i < 14; i++) {
    ctx2.save(); ctx2.translate(40 + rnd() * 430, 40 + rnd() * 240); ctx2.rotate((rnd() - 0.5) * 0.35);
    ctx2.fillStyle = ['#fff6dd', '#ffe9b0', '#e8f2e0', '#fde8e8'][i % 4]; ctx2.fillRect(-42, -52, 84, 104);
    ctx2.fillStyle = 'rgba(60,40,20,0.75)';
    for (let l = 0; l < 6; l++) ctx2.fillRect(-32, -34 + l * 14, 46 + rnd() * 20, 5);
    ctx2.fillStyle = '#c0392b'; ctx2.beginPath(); ctx2.arc(0, -46, 6, 0, 6.29); ctx2.fill();
    ctx2.restore();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const papers = new THREE.Mesh(new THREE.PlaneGeometry(3.35, 2.05),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
  papers.position.set(0, 2.15, 0.11); g.add(papers);
  const roofSlab = box(g, std(village.accent, 0.85), 4.1, 0.16, 1.1, 0, 3.5, 0.15); roofSlab.rotation.x = 0.28;
  box(g, std(DARKWOOD, 0.95), 4.14, 0.14, 0.1, 0, 3.36, 0.68); // roof fascia
  for (const sx of [-1.5, 1.5]) cyl(g, std(DARKWOOD, 0.95), 0.08, 0.08, 1.7, sx, 3.85, -0.02, 8);
  signPlane(g, village.name, 'Courier · Quests · Trade', 3.9, 0, 4.18, 0.12, 0, '#3a2417', '#f7e3b0');
  // lanterns on drop rods from the roof edge, with caps
  for (const sx of [-1.85, 1.85]) {
    cyl(g, std(0x2c2620, 0.6, { metalness: 0.5 }), 0.025, 0.025, 0.34, sx, 3.42, 0.42, 6);
    cone(g, std(0x2c2620, 0.6, { metalness: 0.5, flatShading: false }), 0.27, 0.2, sx, 3.32, 0.42, 12);
    ball(g, std(0xffd98a, 0.3, { emissive: 0xffb84d, emissiveIntensity: 1.1, flatShading: false }), 0.16, sx, 3.12, 0.42);
    cyl(g, std(0x2c2620, 0.6, { metalness: 0.5, flatShading: false }), 0.13, 0.15, 0.07, sx, 2.94, 0.42, 12);
  }
  box(g, std(0x6e4a26, 0.95), 3.7, 0.14, 0.24, 0, 0.92, 0.02); // board lower rail
  for (const sx of [-1.5, 1.5]) box(g, std(STONE, 0.98), 0.5, 0.3, 0.5, sx, 0.15, 0);
  return g;
}

function signpost(parent, village, arrows) {
  const [x, z] = village.signpost;
  const g = new THREE.Group(); g.position.set(x, groundY(x, z), z); parent.add(g);
  cyl(g, std(DARKWOOD, 0.95), 0.13, 0.17, 3.6, 0, 1.8, 0, 8);
  cone(g, std(village.accent, 0.85), 0.42, 0.55, 0, 3.85, 0, 8);
  arrows.forEach((name, i) => {
    const ry = i * 2.2 + village.x * 0.01;
    const board = box(g, std(WOOD, 0.95), 2.34, 0.62, 0.09, Math.sin(ry) * 0.85, 3.15 - i * 0.66, Math.cos(ry) * 0.85, ry + Math.PI / 2);
    board.castShadow = true;
    signPlane(g, name, '', 2.1, Math.sin(ry) * 0.85 + Math.cos(ry) * 0.075, 3.15 - i * 0.66,
      Math.cos(ry) * 0.85 - Math.sin(ry) * 0.075, ry + Math.PI / 2, '#5d3b22', '#ffe9b0');
  });
  box(g, std(DARKWOOD, 0.95), 0.08, 0.08, 0.62, 0, 3.72, 0.28); // lantern arm
  cyl(g, std(0x2c2620, 0.6, { metalness: 0.5 }), 0.02, 0.02, 0.22, 0, 3.6, 0.55, 6);
  cone(g, std(0x2c2620, 0.6, { metalness: 0.5, flatShading: false }), 0.24, 0.18, 0, 3.52, 0.55, 12);
  ball(g, std(0xffd98a, 0.3, { emissive: 0xffb84d, emissiveIntensity: 1, flatShading: false }), 0.14, 0, 3.36, 0.55);
  for (const [ox, oz] of [[-0.32, 0.2], [0.34, -0.14], [0.05, 0.42]])
    ball(g, std(STONE, 0.98, { flatShading: false }), 0.24, ox, 0.1, oz, 1, 0.62, 1);
  return g;
}

// ---------- main factory ----------
export function createVillagesCourier(ctx) {
  const state = ctx.state || (ctx.player && ctx.player.state) || {};
  const store = ctx.store || (ctx.store = {});
  const say = ctx.say || ((t) => console.log('[courier]', t));
  const addSol = ctx.addSol || (n => { state.sol = (state.sol || 0) + n; });
  const gainXp = ctx.gainXp || (() => {});
  const save = ctx.save || (() => {});
  const setObjective = ctx.setObjective || (() => {});
  const calendar = () => ctx.calendar || { year: 2027, month: 6, day: 12, hour: 9, minute: 0 };
  const playerPos = () => state.pos || (ctx.player && ctx.player.pos) || { x: 150, y: 18, z: 60 };

  // --- sanitize persisted store ---
  if (!store.courier || typeof store.courier !== 'object') store.courier = {};
  const C = store.courier;
  C.rep = Math.max(0, Math.floor(+C.rep || 0));
  C.delivered = Math.max(0, Math.floor(+C.delivered || 0));
  if (!Array.isArray(C.discovered)) C.discovered = ['meridian'];
  C.discovered = [...new Set(['meridian', ...C.discovered.filter(id => VILLAGES.some(v => v.id === id))])];
  if (!C.sideDay || typeof C.sideDay !== 'object') C.sideDay = {};
  if (C.active && (!byId(C.active.to) || !TYPES[C.active.type])) C.active = null;
  if (C.sideActive && !SIDE_QUESTS[C.sideActive.village]) C.sideActive = null;
  C.heavySlow = !!(C.active && C.active.type === 'heavy');
  if (!store.goods || typeof store.goods !== 'object') store.goods = {};
  for (const [key] of GOODS) store.goods[key] = Math.max(0, Math.floor(+store.goods[key] || 0));

  const group = new THREE.Group(); group.name = 'villagesCourier';
  if (ctx.scene) ctx.scene.add(group);
  const animators = [], npcs = [], shops = [], villageGroups = [];
  for (const v of VILLAGES) v.padColor = { meridian: 0xc9b18a, amberfield: 0xc9a86a, buffalo: 0xc7a075, riverlight: 0xcbb489, pinewatch: 0xa89a82 }[v.id];

  // ================= AMBERFIELD =================
  {
    const v = byId('amberfield'); const g = new THREE.Group(); group.add(g); villageGroups.push({ v, g });
    pad(g, v.x, v.z, 19, v.padColor);
    shops.push({ village: v, ...building(g, v, { dx: -14, dz: -16, w: 10, d: 8, h: 4.8, wall: 0xf2e3c2, roof: 0xb5563c, sign: 'AMBERFIELD', sub: 'Seed & Supply Co. · clothing', solar: true }) });
    building(g, v, { dx: 14, dz: -18, w: 9, d: 7.5, wall: 0xeed9ae, roof: 0x9c4a2f, sign: 'Golden Crust Bakery', sub: 'bread · pies · coffee', chimney: true });
    building(g, v, { dx: -27, dz: 10, w: 12, d: 9, h: 5.6, wall: 0xa63d2e, roof: 0x6e5a4a, sign: 'Harvest Barn', sub: 'grain store', kind: 'barn' });
    building(g, v, { dx: 20, dz: 8, w: 9, d: 7.5, wall: 0xf6efdd, roof: 0x5d7a4a, sign: 'Miller Farmhouse', sub: 'rooms for couriers', solar: true, chimney: true });
    building(g, v, { dx: 2, dz: -31, w: 11, d: 8, h: 4.6, wall: 0xd9bd8f, roof: 0x54504c, sign: 'Tractor & Tool Shed', sub: 'repairs · parts', kind: 'shed' });
    building(g, v, { dx: -7, dz: 25, w: 8, d: 7, wall: 0xe8dcc0, roof: 0xb5563c, sign: 'Irrigation Cottage', sub: 'pump house no. 3' });
    building(g, v, { dx: 29, dz: -3, w: 9, d: 7.5, h: 5, wall: 0xe3cfa3, roof: 0x8a5a34, sign: 'Grain Exchange', sub: 'best crop prices', solar: true });
    // windmill (animated rotor)
    const wx = v.x - 38, wz = v.z - 30, wy = groundY(wx, wz);
    pad(g, wx, wz, 6, v.padColor);
    cyl(g, std(0xd9c9a8, 0.95), 1.1, 2.1, 13, wx, wy + 6.5, wz, 12);
    cone(g, std(0xb5563c, 0.9), 1.9, 2.4, wx, wy + 14.1, wz, 12);
    box(g, std(0xf2e3c2, 0.9), 1.34, 2.44, 0.14, wx, wy + 1.22, wz + 1.98);
    box(g, std(DARKWOOD, 0.9), 1.1, 2.2, 0.16, wx, wy + 1.1, wz + 2.04);
    box(g, std(0x6e4a26, 0.9), 0.82, 0.9, 0.05, wx, wy + 1.62, wz + 2.14);
    box(g, std(0x6e4a26, 0.9), 0.82, 0.78, 0.05, wx, wy + 0.58, wz + 2.14);
    ball(g, std(0xf4c44e, 0.35, { metalness: 0.6, flatShading: false }), 0.08, wx + 0.38, wy + 1.1, wz + 2.16);
    box(g, std(STONE, 0.98), 1.7, 0.22, 0.8, wx, wy + 0.11, wz + 2.35);
    box(g, std(DARKWOOD, 0.9), 0.78, 0.95, 0.12, wx, wy + 5.6, wz + 1.62);
    box(g, std(0xffd98a, 0.35, { emissive: 0xffb84d, emissiveIntensity: 0.5 }), 0.58, 0.76, 0.1, wx, wy + 5.6, wz + 1.68);
    box(g, std(DARKWOOD, 0.9), 0.07, 0.76, 0.06, wx, wy + 5.6, wz + 1.74);
    cyl(g, std(0x6e4a26, 0.9, { flatShading: false }), 0.13, 0.13, 1.15, wx, wy + 12.6, wz + 1.32, 10).rotation.x = Math.PI / 2;
    const rotor = new THREE.Group(); rotor.position.set(wx, wy + 12.6, wz + 1.7); g.add(rotor);
    ball(rotor, std(0x6e4a26, 0.9), 0.42, 0, 0, 0);
    for (let i = 0; i < 8; i++) {
      const blade = box(rotor, std(0xf2e3c2, 0.9), 0.85, 4.6, 0.09, 0, 2.7, 0);
      const holder = new THREE.Group(); holder.rotation.z = i / 8 * Math.PI * 2;
      rotor.remove(blade); holder.add(blade); rotor.add(holder);
      box(holder, std(0x6e4a26, 0.9), 0.09, 4.6, 0.11, 0.46, 2.7, 0.02);
      for (const by of [1.2, 2.7, 4.2]) box(holder, std(0x6e4a26, 0.9), 0.92, 0.09, 0.11, 0, by, 0.02);
    }
    animators.push(dt => { rotor.rotation.z += dt * 0.55; });
    // silo
    const sx = v.x + 35, sz = v.z - 25;
    cyl(g, std(0xc8ccd0, 0.45, { metalness: 0.45 }), 3.1, 3.1, 12.5, sx, groundY(sx, sz) + 6.25, sz, 18);
    cone(g, std(0x9c4a2f, 0.8), 3.5, 2.6, sx, groundY(sx, sz) + 13.8, sz, 18);
    for (let i = 0; i < 4; i++) cyl(g, std(0x9aa2a8, 0.5, { metalness: 0.4 }), 3.16, 3.16, 0.22, sx, groundY(sx, sz) + 2.5 + i * 3, sz, 18);
    signPlane(g, 'AMBERFIELD GRAIN', '', 3.7, sx, groundY(sx, sz) + 9.5, sz + 3.24, 0, '#7a4a1e', '#ffe9b0');
    for (const ox of [-1.35, 1.35]) for (const oy of [9.15, 9.85])
      cyl(g, std(0x4a4d52, 0.55, { metalness: 0.45, flatShading: false }), 0.05, 0.05, 0.85,
        sx + ox, groundY(sx, sz) + oy, sz + 2.82, 8).rotation.x = Math.PI / 2;
    for (const sd of [-1, 1]) box(g, std(0x4a4d52, 0.55, { metalness: 0.45 }), 0.08, 11.6, 0.08, sx + 2.62 + sd * 0.32, groundY(sx, sz) + 5.9, sz + 1.72);
    for (let i = 0; i < 13; i++) box(g, std(0x4a4d52, 0.55, { metalness: 0.45 }), 0.68, 0.07, 0.07, sx + 2.62, groundY(sx, sz) + 0.7 + i * 0.88, sz + 1.72);
    // golden field strips (segmented to follow terrain) + wheat
    const stripColors = [0xe8b84a, 0x7fae4c, 0xd9a83c, 0xc9b06a, 0x8fbf57, 0xe8c95e];
    const wheatRnd = mulberry(1234);
    for (let s = 0; s < 6; s++) {
      const cz = v.z + 44 + s * 8.5, cx = v.x + 4;
      for (let seg = 0; seg < 5; seg++) {
        const px = cx - 36 + seg * 18;
        const m = box(g, std(stripColors[s], 1), 18.2, 0.3, 7.6, px, heightAt(px, cz) + 0.22, cz, 0.04);
        m.castShadow = false;
      }
      if (s % 2 === 0) for (let i = 0; i < 15; i++) {
        const px = cx - 42 + wheatRnd() * 84, pz = cz - 3 + wheatRnd() * 6;
        cone(g, std(0xf0cd6a, 1), 0.22, 1.05, px, heightAt(px, pz) + 0.85, pz, 6).castShadow = false;
      }
    }
    fenceRun(g, v.x - 44, v.z + 38, v.x + 48, v.z + 38);
    hayBale(g, v.x - 18, v.z + 34); hayBale(g, v.x - 15.5, v.z + 36, 0.7); hayBale(g, v.x + 30, v.z + 30, 1.4);
    tractor(g, v.x + 9, v.z - 23, 0.7);
    pickup(g, v.x - 21, v.z - 6, 1.2, 0xb5563c);
    fridgeBox(g, v.x - 7, v.z - 25, 0.3, 'COLD CHAIN');
    solarPanel(g, v.x - 35, groundY(v.x - 35, v.z + 22), v.z + 22, 0.4, -0.5, 1.5);
    solarPanel(g, v.x - 31, groundY(v.x - 31, v.z + 25), v.z + 25, 0.4, -0.5, 1.5);
    radioMast(g, v.x + 37, v.z + 17, animators);
    crates(g, v.x + 24, v.z - 12, 5, 77); barrels(g, v.x - 20, v.z - 20, 4);
    roundTree(g, v.x - 34, v.z - 8, 1.15); roundTree(g, v.x + 33, v.z + 12, 1); roundTree(g, v.x - 12, v.z + 34, 0.9, 0x6fae52);
    const frnd = mulberry(55);
    for (let i = 0; i < 18; i++) {
      const a = frnd() * 6.28, r = 8 + frnd() * 16, px = v.x + Math.cos(a) * r, pz = v.z + Math.sin(a) * r;
      ball(g, std([0xf28bb4, 0xffe066, 0xffffff, 0xb48be8][i % 4], 0.9), 0.17, px, groundY(px, pz) + 0.32, pz);
      cyl(g, std(0x4d7a3a, 1), 0.035, 0.035, 0.34, px, groundY(px, pz) + 0.15, pz, 5);
    }
    npcs.push(person(g, v, { name: 'Mara Till', role: 'Seed Keeper', dx: -11, dz: -9, top: 0xc9752e, hat: 'straw', hatColor: 0xe3c878, skin: 0xb87a4e, lines: [
      'Seed, tools, and honest crop prices — Amberfield feeds the whole valley, courier.',
      'Found a perfect flat circle in my wheat one December dawn. No tracks in, no tracks out. The legends are real, mark me.',
      'Cold-chain fish from Riverlight pays well if you keep the box shut and the wheels turning.'] }));
    npcs.push(person(g, v, { name: 'Jonah Fields', role: 'Irrigation Hand', dx: 6, dz: 33, top: 0x4d7a9e, hat: 'cap', hatColor: 0x3d5a73, lines: [
      'Pump three sings when the river is high. Tractor does the heavy work now, but the old windmill still grinds our flour.',
      'Heavy crates? Take a horse or the rover. Your back will thank you, and so will the paymaster — speed bonus, see?',
      'Wolves keep off the lit fields. Out past the fence line at dusk, that is their country.'] }));
    npcs.push(person(g, v, { name: 'Old Petra', role: 'Baker', dx: 11, dz: -11, top: 0x9e4d6e, hat: 'straw', hatColor: 0xd9b878, skin: 0xe8b88a, lines: [
      'Golden Crust, dear. A timed wedding cake to Buffalo Bend once paid for my new oven — do not drop it.',
      'My grandmother swore a white stag walks the fog at solstice dawn. Follow it, never shoot it, she said.',
      'Sell your crops here, not at the Vale. Grain Exchange pays double and I bake with the best of it.'] }));
  }

  // ================= BUFFALO BEND =================
  // Centre ~40 m left clear for the ranch agent's cattle/buffalo + corrals.
  {
    const v = byId('buffalo'); const g = new THREE.Group(); group.add(g); villageGroups.push({ v, g });
    shops.push({ village: v, ...building(g, v, { dx: -50, dz: -18, w: 11, d: 8.5, h: 5, wall: 0xf2ead8, roof: 0x7a4a3a, sign: 'BUFFALO BEND', sub: 'Vet Clinic · Ranch Supply · clothing', solar: true }) });
    signPlane(g, '+ VET', '', 2.4, v.x - 50 + Math.sin(Math.atan2(50, 18)) * 4.42, groundY(v.x - 50, v.z - 18) + 4.68,
      v.z - 18 + Math.cos(Math.atan2(50, 18)) * 4.42, Math.atan2(50, 18), '#1e6e4a', '#eafff2');
    building(g, v, { dx: 48, dz: -30, w: 11, d: 8.5, h: 5.2, wall: 0xd9a878, roof: 0x6e3524, sign: 'Dusty Spur Saloon', sub: 'bar games · tokens · rooms', chimney: true });
    building(g, v, { dx: -52, dz: 22, w: 15, d: 9.5, h: 5.4, wall: 0xa8764e, roof: 0x5d4a3a, sign: 'Longhorn Stables', sub: 'horse care · saddles', kind: 'stable' });
    building(g, v, { dx: 20, dz: -52, w: 10, d: 8, wall: 0xe3cfa3, roof: 0x8a5a34, sign: 'Feed & Tack Store', sub: 'best meat & leather prices', solar: true });
    building(g, v, { dx: 54, dz: 18, w: 10, d: 8, wall: 0xc9b18a, roof: 0x7a4a3a, sign: 'Ranch Bunkhouse', sub: 'hands & herders' });
    building(g, v, { dx: -18, dz: -54, w: 9, d: 8, wall: 0xb8a898, roof: 0x4a4d52, sign: 'Ironhoof Smithy', sub: 'shoes · tools · repairs', chimney: true });
    building(g, v, { dx: 8, dz: 56, w: 12, d: 9, h: 5.6, wall: 0xe8dcc0, roof: 0xc65a35, sign: 'Rodeo Hall', sub: 'prizes · dances · notices', solar: true });
    // rodeo ring at the edge of the clear centre
    const rx = v.x + 40, rz = v.z + 38;
    pad(g, rx, rz, 15, 0xd9bc8f);
    fenceRing(g, rx, rz, 13, 2.4);
    barrels(g, rx - 3, rz + 2, 3, 0xc65a35); barrels(g, rx + 4, rz - 3, 2, 0x3d6e8f);
    for (const sx of [-1, 1]) {
      cyl(g, std(DARKWOOD, 0.95), 0.15, 0.18, 5.9, rx + sx * 3.7, groundY(rx + sx * 3.7, rz - 13) + 2.95, rz - 13.18, 10);
      ball(g, std(0xf4c44e, 0.4, { metalness: 0.5, flatShading: false }), 0.19, rx + sx * 3.7, groundY(rx + sx * 3.7, rz - 13) + 6.02, rz - 13.18);
      box(g, std(STONE, 0.98), 0.6, 0.4, 0.6, rx + sx * 3.7, groundY(rx + sx * 3.7, rz - 13) + 0.2, rz - 13.18);
    }
    box(g, std(DARKWOOD, 0.95), 7.7, 0.18, 0.18, rx, groundY(rx, rz - 13) + 5.42, rz - 13.18);
    signPlane(g, 'RODEO RING', 'Sundays · all welcome', 8.2, rx, groundY(rx, rz - 13) + 4.25, rz - 13, 0, '#6e3524', '#ffe9b0');
    // small empty corral at the far edge (centre stays clear)
    fenceRing(g, v.x - 38, v.z + 44, 10, 0.6);
    pad(g, v.x + 14, v.z + 44, 9, v.padColor); // board plaza
    pickup(g, v.x + 42, v.z - 20, -0.5, 0x3d6e8f);
    tractor(g, v.x - 44, v.z - 36, 2.2, 0xb5563c);
    fridgeBox(g, v.x - 41, v.z - 27, 0.9, 'VET COLD CHAIN');
    radioMast(g, v.x - 59, v.z - 4, animators);
    solarPanel(g, v.x + 47, groundY(v.x + 47, v.z + 27), v.z + 27, -0.4, -0.5, 1.5);
    hayBale(g, v.x - 44, v.z + 34); hayBale(g, v.x - 41, v.z + 37, 0.9); hayBale(g, v.x + 30, v.z - 46, 0.4);
    crates(g, v.x + 26, v.z - 45, 5, 91); barrels(g, v.x + 42, v.z - 38, 5);
    // water troughs near stable
    for (let i = 0; i < 2; i++) {
      const tx = v.x - 40 + i * 5, tz = v.z + 30;
      box(g, std(0x707880, 0.55, { metalness: 0.4 }), 3.4, 0.62, 1.1, tx, groundY(tx, tz) + 0.42, tz, 0.3);
      box(g, std(0x596066, 0.55, { metalness: 0.4 }), 3.56, 0.12, 1.26, tx, groundY(tx, tz) + 0.76, tz, 0.3);
      box(g, std(0x3d8fbf, 0.25, { flatShading: false }), 3.2, 0.07, 0.92, tx, groundY(tx, tz) + 0.8, tz, 0.3);
      for (const [ox, oz] of [[-1.45, -0.38], [1.45, -0.38], [-1.45, 0.38], [1.45, 0.38]]) {
        const c = Math.cos(0.3), sn = Math.sin(0.3);
        box(g, std(0x4a4d52, 0.6, { metalness: 0.4 }), 0.14, 0.3, 0.14,
          tx + ox * c + oz * sn, groundY(tx, tz) + 0.13, tz - ox * sn + oz * c, 0.3);
      }
    }
    roundTree(g, v.x + 58, v.z - 8, 1.2, 0x7a9e4d); roundTree(g, v.x - 58, v.z + 40, 1, 0x7a9e4d); roundTree(g, v.x + 2, v.z - 62, 1.1, 0x86a854);
    npcs.push(person(g, v, { name: 'Rosa Delgado', role: 'Ranch Vet', dx: -43, dz: -12, top: 0x2e7d6e, hat: 'cowboy', hatColor: 0x6e4a26, skin: 0xa86a42, lines: [
      'Vet clinic and ranch supply. Meat and leather fetch their best price right here at Buffalo Bend.',
      'Dawn of the first Sunday each month, watch the herd edge. An albino buffalo stands apart, white as salt. The legends are real.',
      'Fragile medicine vials? Ride smooth. Every hard knock comes out of your pay — I have seen the ledger.'] }));
    npcs.push(person(g, v, { name: 'Cole Brandt', role: 'Rodeo Hand', dx: 34, dz: 30, top: 0xb5563c, hat: 'cowboy', hatColor: 0x3a2a1c, lines: [
      'Rodeo ring is mine on Sundays. Eight seconds on a buffalo beats any office job, courier.',
      'Wolves test the corrals some nights. A good dog and a lit lantern send them thinking elsewhere.',
      'Heavy anvil crate to Pinewatch once — took the rover, earned the speed bonus, kept my spine.'] }));
    npcs.push(person(g, v, { name: 'June Hart', role: 'Stable Master', dx: -44, dz: 15, top: 0x6e4a7a, hat: 'cowboy', hatColor: 0x8a5a34, skin: 0xe8b88a, lines: [
      'Longhorn Stables. A horse carries heavy parcels over trails no rover will climb.',
      'Tame them kindly and name them well — a named horse answers a whistle across the whole bend.',
      'Bigfoot? Pinewatch folk swear by October fog and wood-knocks. I keep my horses close that month.'] }));
  }

  // ================= RIVERLIGHT DOCK =================
  {
    const v = byId('riverlight'); const g = new THREE.Group(); group.add(g); villageGroups.push({ v, g });
    pad(g, v.x - 6, v.z + 6, 20, v.padColor);
    shops.push({ village: v, ...building(g, v, { dx: -16, dz: 14, w: 11, d: 8.5, h: 5, wall: 0xe8f0e8, roof: 0x2e6e6a, sign: 'RIVERLIGHT DOCK', sub: 'Fish Market & Tackle · clothing', solar: true }) });
    building(g, v, { dx: -29, dz: -6, w: 8.5, d: 7.5, h: 4.6, wall: 0x9a7a5e, roof: 0x4a3a30, sign: 'Smokehouse', sub: 'smoked trout · river prawns', chimney: true });
    building(g, v, { dx: 6, dz: 27, w: 10, d: 8, h: 5.2, wall: 0xf0e6ce, roof: 0x2e6e6a, sign: 'Lantern & Oar Inn', sub: 'rooms · fish suppers', chimney: true });
    building(g, v, { dx: 23, dz: 19, w: 11, d: 8.5, h: 5, wall: 0xb8c4bc, roof: 0x54504c, sign: 'Boatwright Shed', sub: 'boats built & mended', kind: 'shed' });
    building(g, v, { dx: -8, dz: 33, w: 8, d: 7, wall: 0xe3dcc8, roof: 0x7a5a3a, sign: 'Netmender Cottage', sub: 'nets · rope · sailcloth' });
    building(g, v, { dx: -31, dz: 21, w: 9, d: 7.5, h: 4.8, wall: 0xdfe8ea, roof: 0x3d6e8f, sign: 'Cold Store', sub: 'ice & bait · cold-chain', solar: true });
    building(g, v, { dx: 17, dz: -17, w: 8, d: 7, wall: 0xe8dcc0, roof: 0x8a5a34, sign: 'River Warden Post', sub: 'crocodile watch · permits' });
    // market stalls with striped awnings + fish crates
    const stallAt = (dx, dz, ry, c1) => {
      const x = v.x + dx, z = v.z + dz, y = groundY(x, z);
      const s = new THREE.Group(); s.position.set(x, y, z); s.rotation.y = ry; g.add(s);
      box(s, std(WOOD, 0.95), 3.6, 0.18, 1.7, 0, 1.05, 0);
      box(s, std(DARKWOOD, 0.95), 3.4, 0.9, 1.5, 0, 0.5, 0);
      for (const py of [0.28, 0.55, 0.82]) box(s, std(py === 0.55 ? WOOD : DARKWOOD, 0.95), 3.3, 0.22, 0.05, 0, py, 0.78);
      // Front posts shorter than rear: canopy falls toward the customer
      // and every post top meets its underside (rear pair floated before).
      for (const px of [-1.7, 1.7]) {
        cyl(s, std(DARKWOOD, 0.95), 0.07, 0.08, 2.72, px, 1.36, 0.75, 8);
        cyl(s, std(DARKWOOD, 0.95), 0.07, 0.08, 3.02, px, 1.51, -0.75, 8);
        const brace = box(s, std(DARKWOOD, 0.95), 0.07, 0.07, 1.35, px, 2.55, 0.18);
        brace.rotation.x = 0.6;
      }
      box(s, std(DARKWOOD, 0.95), 3.55, 0.12, 0.12, 0, 2.68, 0.75);
      box(s, std(DARKWOOD, 0.95), 3.55, 0.12, 0.12, 0, 2.98, -0.75);
      for (let i = 0; i < 6; i++) {
        const stripe = box(s, std(i % 2 ? 0xf6efdd : c1, 0.9), 0.72, 0.09, 2.5, -1.8 + i * 0.72, 2.85, 0);
        stripe.rotation.x = 0.18;
      }
      box(s, std(c1, 0.9), 4.35, 0.3, 0.07, 0, 2.48, 1.24); // valance
      box(s, std(0xf6efdd, 0.9), 4.35, 0.08, 0.08, 0, 2.31, 1.24);
      box(s, std(0xeaf4f8, 0.35, { flatShading: false }), 3.3, 0.14, 1.35, 0, 1.2, 0); // ice bed
      for (let i = 0; i < 7; i++)
        ball(s, std([0xb8ccd8, 0x8fb4c8, 0xd8e4ea][i % 3], 0.4, { metalness: 0.35, flatShading: false }), 0.3, -1.4 + i * 0.47, 1.36, (i % 2 ? 0.35 : -0.3), 1.5, 0.45, 0.6);
      for (const px of [-1.55, 1.55]) { // hanging lanterns under the valance
        cyl(s, std(0x2c2620, 0.6, { metalness: 0.5 }), 0.02, 0.02, 0.3, px, 2.42, 1.1, 6);
        cone(s, std(0x2c2620, 0.6, { metalness: 0.5, flatShading: false }), 0.22, 0.16, px, 2.3, 1.1, 12);
        ball(s, std(0xffd98a, 0.3, { emissive: 0xffb84d, emissiveIntensity: 1.1, flatShading: false }), 0.13, px, 2.14, 1.1);
      }
      crates(g, x + 2.6, z + 1, 3, dx * 7 + dz);
    };
    stallAt(-6, 5, 0.4, 0x2e8f86); stallAt(3, 11, -0.3, 0xc65a35); stallAt(-15, 1, 0.9, 0xe8a83c);
    // smokehouse smoke puffs
    const smokeX = v.x - 29 + 2.1, smokeZ = v.z - 6 - 1.5, smokeBase = groundY(smokeX, smokeZ) + 7.4;
    const puffs = [];
    for (let i = 0; i < 4; i++) {
      const p = ball(g, new THREE.MeshStandardMaterial({ color: 0xd8dde0, transparent: true, opacity: 0.35, roughness: 1 }),
        0.55, smokeX, smokeBase, smokeZ);
      p.castShadow = false; puffs.push(p);
    }
    animators.push((dt, t) => puffs.forEach((p, i) => {
      const f = ((t * 0.14 + i / 4) % 1);
      p.position.set(smokeX + f * 2.4, smokeBase + f * 4.2, smokeZ + f * 0.8);
      const s = 0.7 + f * 1.7; p.scale.set(s, s * 0.8, s); p.material.opacity = 0.36 * (1 - f);
    }));
    // dock toward the lake (direction of LAKE centre), end left clear for a boat
    const dirX = 0.92, dirZ = -0.38, perpX = 0.38, perpZ = 0.92;
    const dockStart = [v.x + 14, v.z - 6];
    const dockLen = 40;
    for (let t = 0; t <= dockLen; t += 2.2) {
      const px = dockStart[0] + dirX * t, pz = dockStart[1] + dirZ * t;
      const py = Math.max(heightAt(px, pz) + 1.05, 4.6);
      const plank = box(g, std(t % 4.4 < 2.2 ? 0xa97c50 : 0x96703f, 0.95), 4.6, 0.24, 2.05, px, py, pz, Math.atan2(dirX, dirZ));
      plank.castShadow = false;
      if (t % 6.6 < 2.2) for (const side of [-1, 1]) {
        const qx = px + perpX * side * 2.1, qz = pz + perpZ * side * 2.1;
        cyl(g, std(DARKWOOD, 1), 0.17, 0.2, 3.4, qx, py - 1.5, qz, 8);
      }
    }
    // Edge stringers tying plank ends together, following deck height.
    for (let t = 0; t < dockLen; t += 4.4) {
      const ax = dockStart[0] + dirX * t, az = dockStart[1] + dirZ * t;
      const bx = dockStart[0] + dirX * (t + 4.4), bz = dockStart[1] + dirZ * (t + 4.4);
      const ay = Math.max(heightAt(ax, az) + 1.05, 4.6), by = Math.max(heightAt(bx, bz) + 1.05, 4.6);
      for (const side of [-1, 1]) {
        const str = box(g, std(DARKWOOD, 0.95), 0.22, 0.3, Math.hypot(4.4, by - ay) + 0.15,
          (ax + bx) / 2 + perpX * side * 2.32, (ay + by) / 2 - 0.04,
          (az + bz) / 2 + perpZ * side * 2.32, Math.atan2(dirX, dirZ));
        str.rotation.order = 'YXZ';
        str.rotation.x = -Math.atan2(by - ay, 4.4);
      }
    }
    const endX = dockStart[0] + dirX * (dockLen + 3), endZ = dockStart[1] + dirZ * (dockLen + 3);
    const endY = Math.max(heightAt(endX, endZ) + 1.05, 4.6);
    box(g, std(0xa97c50, 0.95), 8, 0.26, 8, endX, endY, endZ, Math.atan2(dirX, dirZ));
    for (let i = -3; i <= 3; i++) { // end platform plank seams
      const seam = box(g, std(DARKWOOD, 0.95), 7.9, 0.03, 0.07,
        endX + dirX * i * 1.1, endY + 0.145, endZ + dirZ * i * 1.1, Math.atan2(dirX, dirZ));
      seam.castShadow = false;
    }
    for (const [tt, side] of [[6, -1], [18, 1], [30, -1], [39, 1]]) { // bollards
      const px = dockStart[0] + dirX * tt + perpX * side * 1.95;
      const pz = dockStart[1] + dirZ * tt + perpZ * side * 1.95;
      const py = Math.max(heightAt(px, pz) + 1.05, 4.6);
      cyl(g, std(0x33363e, 0.55, { metalness: 0.55, flatShading: false }), 0.17, 0.21, 0.72, px, py + 0.48, pz, 14);
      cyl(g, std(0x33363e, 0.55, { metalness: 0.55, flatShading: false }), 0.26, 0.26, 0.16, px, py + 0.88, pz, 14);
    }
    for (const tt of [12, 34]) { // dock lamps on the landward edge
      const px = dockStart[0] + dirX * tt - perpX * 2.0;
      const pz = dockStart[1] + dirZ * tt - perpZ * 2.0;
      const py = Math.max(heightAt(px, pz) + 1.05, 4.6);
      cyl(g, std(DARKWOOD, 0.95), 0.08, 0.11, 3.1, px, py + 1.65, pz, 10);
      cone(g, std(0x2c2620, 0.6, { metalness: 0.5, flatShading: false }), 0.42, 0.34, px, py + 3.42, pz, 14);
      ball(g, std(0xffd98a, 0.3, { emissive: 0xffb84d, emissiveIntensity: 1.2, flatShading: false }), 0.2, px, py + 3.18, pz);
      cyl(g, std(0x2c2620, 0.6, { metalness: 0.5, flatShading: false }), 0.17, 0.19, 0.09, px, py + 2.96, pz, 12);
    }
    { // ladder down the end platform side + coiled rope + fish crates
      const lx = endX + perpX * 4.05, lz = endZ + perpZ * 4.05;
      for (const off of [-0.32, 0.32]) {
        cyl(g, std(DARKWOOD, 0.95), 0.055, 0.055, 3.4,
          lx + dirX * off, endY - 1.45, lz + dirZ * off, 8);
      }
      for (let i = 0; i < 6; i++) {
        const rung = cyl(g, std(WOOD, 0.95), 0.04, 0.04, 0.68,
          lx, endY - 0.35 - i * 0.52, lz, 8);
        rung.rotation.z = Math.PI / 2; rung.rotation.y = -Math.atan2(dirX, dirZ);
      }
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.11, 8, 22),
        std(0xc9b083, 0.95, { flatShading: false }));
      coil.rotation.x = Math.PI / 2;
      coil.position.set(endX - perpX * 2.9, endY + 0.24, endZ - perpZ * 2.9);
      coil.castShadow = true; g.add(coil);
      for (const [ox, oz, oy] of [[0, 0, 0], [1.05, 0.3, 0], [0.5, 0.15, 0.92]]) {
        const cxp = endX - perpX * 2.7 + dirX * (1.8 + ox) + perpX * oz;
        const czp = endZ - perpZ * 2.7 + dirZ * (1.8 + ox) + perpZ * oz;
        box(g, std(0xa97c50, 0.95), 0.92, 0.92, 0.92, cxp, endY + 0.59 + oy, czp, Math.atan2(dirX, dirZ));
        box(g, std(DARKWOOD, 0.95), 0.99, 0.1, 0.99, cxp, endY + 1.0 + oy, czp, Math.atan2(dirX, dirZ));
      }
    }
    // boats moored beside the dock (end edge kept clear)
    const boat = (t, side, hullColor, cabin) => {
      const px = dockStart[0] + dirX * t + perpX * side * 6, pz = dockStart[1] + dirZ * t + perpZ * side * 6;
      const py = Math.max(heightAt(px, pz) + 0.35, 3.7);
      const b = new THREE.Group(); b.position.set(px, py, pz); b.rotation.y = Math.atan2(dirX, dirZ) + (side > 0 ? 0.06 : -0.06); g.add(b);
      box(b, std(hullColor, 0.8), 2.6, 1.1, 7.5, 0, 0.55, 0);
      const bow = cone(b, std(hullColor, 0.8), 1.3, 2.6, 0, 0.55, 5, 4); bow.rotation.x = Math.PI / 2; bow.scale.set(1, 1, 0.85);
      box(b, std(0xd9c9a8, 0.95), 2.3, 0.16, 7.2, 0, 1.16, 0);
      for (const sx of [-1, 1]) {
        box(b, std(0xf2ead8, 0.85), 0.07, 0.2, 7.3, sx * 1.32, 0.82, 0); // waterline stripe
        box(b, std(DARKWOOD, 0.9), 0.16, 0.14, 7.5, sx * 1.28, 1.14, 0); // gunwale rail
        for (const pz of [-3.2, -1.6, 0, 1.6, 3.2])
          cyl(b, std(DARKWOOD, 0.9), 0.045, 0.045, 0.42, sx * 1.28, 1.38, pz, 8);
        box(b, std(DARKWOOD, 0.9), 0.07, 0.07, 6.6, sx * 1.28, 1.6, 0); // lifeline rail
      }
      box(b, std(DARKWOOD, 0.9), 2.5, 0.16, 0.18, 0, 1.14, -3.72); // stern rail
      box(b, std(WOOD, 0.95), 2.0, 0.12, 0.55, 0, 1.32, -3.1); // stern bench
      if (cabin) {
        box(b, std(0xf2ead8, 0.85), 1.9, 1.5, 2.2, 0, 1.95, -0.6);
        box(b, std(0x22303c, 0.25, { flatShading: false }), 1.94, 0.55, 2.24, 0, 2.2, -0.6);
        box(b, std(hullColor, 0.8), 2.14, 0.16, 2.44, 0, 2.78, -0.6); // cabin roof
        for (const [px, pz] of [[-0.92, 0.46], [0.92, 0.46], [-0.92, -1.66], [0.92, -1.66]])
          box(b, std(DARKWOOD, 0.9), 0.13, 1.56, 0.13, px, 1.98, pz);
        for (const sx of [-1, 1]) for (const mz of [-1.25, -0.6, 0.05])
          box(b, std(DARKWOOD, 0.9), 0.05, 0.55, 0.08, sx * 0.99, 2.2, mz);
        box(b, std(DARKWOOD, 0.9), 0.8, 1.25, 0.08, 0, 1.85, 0.54); // cabin door
        ball(b, std(0xf4c44e, 0.35, { metalness: 0.6, flatShading: false }), 0.07, 0.28, 1.85, 0.6);
      }
      cyl(b, std(DARKWOOD, 0.95, { flatShading: false }), 0.09, 0.11, 5.2, 0, 3.4, 1.6, 10);
      ball(b, std(0xf4c44e, 0.4, { metalness: 0.5, flatShading: false }), 0.13, 0, 6.08, 1.6);
      const boom = cyl(b, std(DARKWOOD, 0.95), 0.055, 0.055, 2.7, 0, 1.98, 0.35, 8);
      boom.rotation.x = Math.PI / 2 - 0.1;
      const sail = box(b, std(0xf6efdd, 0.95), 0.07, 3.4, 2.2, 0, 3.6, 0.55); sail.rotation.x = 0.12;
      for (const sy of [2.7, 3.6, 4.5]) { // sail seams
        const seam = box(b, std(0xd9c9a8, 0.95), 0.09, 0.06, 2.16, 0, sy, 0.55 + (3.6 - sy) * 0.12);
        seam.rotation.x = 0.12;
      }
      box(b, std(hullColor, 0.85), 0.09, 0.5, 2.2, 0, 5.42, 0.34).rotation.x = 0.12; // sail head band
      box(b, std(0xa97c50, 0.95), 0.9, 0.7, 0.9, -0.5, 1.6, -2.8, 0.3);
      ball(b, std(0x6e7a63, 1), 0.55, 0.55, 1.45, -2.7, 1, 0.55, 1); // net bundle
      animators.push((dt, t2) => { b.position.y = py + Math.sin(t2 * 0.9 + t) * 0.09; b.rotation.z = Math.sin(t2 * 0.7 + t) * 0.02; });
      return b;
    };
    boat(15, 1, 0x2e6e6a, true); boat(27, 1, 0xc65a35, false); boat(21, -1, 0x3d6e8f, true);
    // crocodile warning signs
    const warn = (x, z, ry) => {
      cyl(g, std(DARKWOOD, 0.95), 0.09, 0.11, 3.0, x, groundY(x, z) + 1.5, z, 10);
      box(g, std(STONE, 0.98), 0.55, 0.3, 0.55, x, groundY(x, z) + 0.15, z);
      signPlane(g, 'WARNING', 'CROCODILES — NO SWIMMING', 3.1, x, groundY(x, z) + 2.5, z, ry, '#e8c84a', '#2a1c08');
    };
    warn(v.x + 11, v.z - 1, 0.7); warn(v.x + 26, v.z - 19, 1.1); warn(dockStart[0] + dirX * 18 + perpX * 3.4, dockStart[1] + dirZ * 18 + perpZ * 3.4, Math.atan2(dirX, dirZ) + Math.PI / 2);
    // reeds along the shore
    const reedRnd = mulberry(88);
    for (let i = 0; i < 28; i++) {
      const t = reedRnd() * 44, side = reedRnd() > 0.5 ? 1 : -1, off = 5 + reedRnd() * 7;
      const px = dockStart[0] + dirX * t + perpX * side * off, pz = dockStart[1] + dirZ * t + perpZ * side * off;
      cone(g, std(i % 3 ? 0x5d8f4d : 0x7fae57, 1), 0.16, 1.6 + reedRnd(), px, Math.max(heightAt(px, pz), 3.4) + 0.8, pz, 6).castShadow = false;
    }
    fridgeBox(g, v.x - 24, v.z + 15, 0.5, 'COLD CHAIN FISH');
    fridgeBox(g, v.x - 21, v.z + 18, 0.5, 'ICE · BAIT');
    pickup(g, v.x - 23, v.z + 29, 2.4, 0x2e8f86);
    radioMast(g, v.x - 37, v.z + 7, animators);
    barrels(g, v.x - 3, v.z + 17, 6); crates(g, v.x + 12, v.z + 14, 5, 33);
    roundTree(g, v.x - 36, v.z - 14, 1.1, 0x4d8f5d); roundTree(g, v.x + 2, v.z - 24, 0.95, 0x5d9e6a);
    npcs.push(person(g, v, { name: 'Wren Okafor', role: 'Fishmonger', dx: -9, dz: 8, top: 0x2e8f86, hat: 'cap', hatColor: 0xe8a83c, skin: 0x7a4a2e, lines: [
      'Fresh fish sells best right here at Riverlight — double the Vale price on a good morning.',
      'Cold-chain runs to Amberfield pay a speed bonus. Late fish spoils, and the pay spoils with it. Honest trade.',
      'Full-moon midnight at the river mouth, the water glows faint. Golden fish. My grandfather caught one. The legends are real.'] }));
    npcs.push(person(g, v, { name: 'Sal Moretti', role: 'Boatwright', dx: 19, dz: 12, top: 0x8a5a34, hat: 'straw', hatColor: 0xd9b878, skin: 0xc98a5e, lines: [
      'Boats built and mended. Mind the dock end — I keep it clear for the next hull coming in.',
      'August, when the river rises, the swamp goes silent. Old King crocodile one night, Mother of Reeds another. Never together. Never swim then.',
      'A tamed river guardian would escort your boat and scatter every small croc. Hard August work, that.'] }));
    npcs.push(person(g, v, { name: 'Ada Rivers', role: 'River Warden', dx: 13, dz: -12, top: 0x3d6e8f, hat: 'cowboy', hatColor: 0x2e4a63, lines: [
      'River Warden. Read the yellow signs, courier — crocodiles lurk half-sunk by the banks, eyes above water.',
      'Your dog will bark before you see one. Your eagle marks it from above. Trust your partners.',
      'Photo evidence of the Old King earns a village bounty. Proof first, heroics second.'] }));
  }

  // ================= PINEWATCH =================
  {
    const v = byId('pinewatch'); const g = new THREE.Group(); group.add(g); villageGroups.push({ v, g });
    pad(g, v.x, v.z, 18, v.padColor);
    shops.push({ village: v, ...building(g, v, { dx: -16, dz: -12, w: 10, d: 8, h: 4.8, wall: 0xd9c4a0, roof: 0x3f5d43, sign: 'PINEWATCH', sub: 'Ranger Supply & Furs · clothing', solar: true }) });
    building(g, v, { dx: 14, dz: -18, w: 9.5, d: 8, h: 5, wall: 0xc9b18a, roof: 0x2e4a35, sign: 'Ranger Post', sub: 'bounties · trail reports', chimney: true });
    building(g, v, { dx: -25, dz: 12, w: 12, d: 9, h: 5.8, wall: 0xa8764e, roof: 0x4a3524, sign: 'Pinewatch Lodge', sub: 'fireplace · hot stew · beds', kind: 'lodge', chimney: true });
    building(g, v, { dx: 27, dz: 10, w: 12, d: 9, h: 5.2, wall: 0xb89a72, roof: 0x54504c, sign: 'Timber Yard', sub: 'sawn pine · beams', kind: 'shed' });
    building(g, v, { dx: 4, dz: -33, w: 8, d: 7, wall: 0xe3dcc8, roof: 0x3d4a63, sign: 'Starwatch Cabin', sub: 'astronomer · radio parts', solar: true });
    building(g, v, { dx: -5, dz: 27, w: 8, d: 7, wall: 0xd9c4a0, roof: 0x6e4a26, sign: 'Trapper Cottage', sub: 'hides bought here', chimney: true });
    building(g, v, { dx: 31, dz: -9, w: 9, d: 7.5, wall: 0xc4b498, roof: 0x7a4a3a, sign: 'Trail Workshop', sub: 'bows · boots · repairs' });
    // lookout tower
    const tx = v.x - 34, tz = v.z - 26, ty = groundY(tx, tz);
    pad(g, tx, tz, 6.5, v.padColor);
    for (const [lx, lz] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) {
      const leg = cyl(g, std(DARKWOOD, 0.95), 0.22, 0.3, 15, tx + lx * 0.82, ty + 7.5, tz + lz * 0.82, 8);
      leg.rotation.z = -lx * 0.045; leg.rotation.x = lz * 0.045;
    }
    for (let i = 0; i < 5; i++) box(g, std(WOOD, 0.95), 4.6 - i * 0.35, 0.18, 0.18, tx, ty + 3 + i * 2.8, tz - 2 + i * 0.16);
    box(g, std(WOOD, 0.95), 6.6, 0.28, 6.6, tx, ty + 14.92, tz); // deck platform
    box(g, std(DARKWOOD, 0.95), 6.75, 0.18, 6.75, tx, ty + 14.72, tz);
    for (const [ox, oz] of [[-3.1, -3.1], [3.1, -3.1], [-3.1, 3.1], [3.1, 3.1]])
      cyl(g, std(DARKWOOD, 0.95), 0.09, 0.09, 1.15, tx + ox, ty + 15.6, tz + oz, 8);
    for (const sz of [-1, 1]) box(g, std(DARKWOOD, 0.95), 6.3, 0.1, 0.1, tx, ty + 16.15, tz + sz * 3.1);
    box(g, std(DARKWOOD, 0.95), 0.1, 0.1, 6.3, tx - 3.1, ty + 16.15, tz);
    box(g, std(0xd9c4a0, 0.92), 5.4, 3.2, 5.4, tx, ty + 16.6, tz);
    box(g, std(0x22303c, 0.25, { flatShading: false }), 5.5, 1.1, 5.5, tx, ty + 17.2, tz);
    for (const mx of [-1.8, 0, 1.8]) {
      box(g, std(DARKWOOD, 0.9), 0.14, 1.14, 0.08, tx + mx, ty + 17.2, tz + 2.78);
      box(g, std(DARKWOOD, 0.9), 0.14, 1.14, 0.08, tx + mx, ty + 17.2, tz - 2.78);
      box(g, std(DARKWOOD, 0.9), 0.08, 1.14, 0.14, tx - 2.78, ty + 17.2, tz + mx);
      box(g, std(DARKWOOD, 0.9), 0.08, 1.14, 0.14, tx + 2.78, ty + 17.2, tz + mx);
    }
    for (const [ox, oz] of [[-2.66, -2.66], [2.66, -2.66], [-2.66, 2.66], [2.66, 2.66]])
      box(g, std(DARKWOOD, 0.9), 0.24, 3.24, 0.24, tx + ox, ty + 16.6, tz + oz);
    box(g, std(DARKWOOD, 0.9), 6.15, 0.2, 6.15, tx, ty + 18.28, tz); // eave slab
    cone(g, std(0x3f5d43, 0.9), 4.6, 2.6, tx, ty + 19.5, tz, 4).rotation.y = Math.PI / 4;
    ball(g, std(0xf4c44e, 0.4, { metalness: 0.5, flatShading: false }), 0.2, tx, ty + 20.9, tz);
    signPlane(g, 'LOOKOUT', 'wolf & fire watch', 3.8, tx, ty + 15.55, tz + 2.82, 0, '#2e4a35', '#eaffea');
    for (let i = 0; i < 9; i++) box(g, std(WOOD, 0.95), 1.6, 0.16, 0.55, tx + 3.4, ty + 1 + i * 1.65, tz + 2.6 - i * 0.28);
    for (const ox of [2.68, 4.12]) { // stair stringers + handrail
      const str = box(g, std(DARKWOOD, 0.95), 0.13, 14.2, 0.13, tx + ox, ty + 7.55, tz + 1.5);
      str.rotation.x = -0.168;
    }
    const hrail = box(g, std(DARKWOOD, 0.95), 0.09, 14.2, 0.09, tx + 4.12, ty + 8.55, tz + 1.5);
    hrail.rotation.x = -0.168;
    // eagle roost with a perched eagle (wing-flap animator)
    const ex = v.x + 37, ez = v.z - 27, ey = groundY(ex, ez);
    cyl(g, std(DARKWOOD, 1), 0.24, 0.4, 9, ex, ey + 4.5, ez, 8);
    cyl(g, std(0x6e4a26, 1), 1.7, 1.35, 0.7, ex, ey + 9.2, ez, 12); // nest
    const eagle = new THREE.Group(); eagle.position.set(ex, ey + 9.55, ez); eagle.rotation.y = -0.7; g.add(eagle);
    ball(eagle, std(0x5d4030, 0.95), 0.52, 0, 0.55, 0, 0.85, 1.15, 1.25);
    ball(eagle, std(0xf6efdd, 0.9), 0.34, 0, 1.25, 0.28);
    cone(eagle, std(0xe8a83c, 0.8), 0.16, 0.42, 0, 1.18, 0.62, 8).rotation.x = Math.PI / 2;
    const wingL = box(eagle, std(0x4a3324, 0.95), 1.7, 0.12, 0.85, -1.05, 0.85, -0.1);
    const wingR = box(eagle, std(0x4a3324, 0.95), 1.7, 0.12, 0.85, 1.05, 0.85, -0.1);
    box(eagle, std(0xf6efdd, 0.9), 0.55, 0.1, 0.8, 0, 0.35, -0.85);
    box(g, std(DARKWOOD, 0.95), 2.9, 0.16, 0.14, ex, ey + 3.4, ez + 0.3);
    signPlane(g, 'EAGLE ROOST', 'do not disturb', 3.0, ex, ey + 3.4, ez + 0.48, 0, '#2e4a35', '#eaffea');
    animators.push((dt, t) => {
      const flap = Math.max(0, Math.sin(t * 0.45)) ** 6 * Math.sin(t * 9) * 0.5;
      wingL.rotation.z = 0.18 + flap; wingR.rotation.z = -0.18 - flap;
      eagle.rotation.y = -0.7 + Math.sin(t * 0.3) * 0.35;
    });
    // telescope at the astronomer cabin
    const telX = v.x + 9, telZ = v.z - 30, telY = groundY(telX, telZ);
    for (let i = 0; i < 3; i++) {
      const leg = cyl(g, std(0x4a4d52, 0.5, { metalness: 0.5 }), 0.05, 0.05, 1.7,
        telX + Math.cos(i * 2.1) * 0.45, telY + 0.8, telZ + Math.sin(i * 2.1) * 0.45, 6);
      leg.rotation.z = Math.cos(i * 2.1) * 0.4; leg.rotation.x = -Math.sin(i * 2.1) * 0.4;
    }
    cyl(g, std(0x4a4d52, 0.5, { metalness: 0.5, flatShading: false }), 0.16, 0.2, 0.5, telX, telY + 1.55, telZ, 12);
    const scope = cyl(g, std(0xb9c4cc, 0.35, { metalness: 0.6, flatShading: false }), 0.17, 0.23, 1.9, telX, telY + 1.95, telZ, 16);
    scope.rotation.z = 0.85; scope.rotation.y = 0.5;
    const finder = cyl(g, std(0x8a929c, 0.4, { metalness: 0.55, flatShading: false }), 0.05, 0.06, 0.8, telX + 0.18, telY + 2.28, telZ - 0.1, 10);
    finder.rotation.z = 0.85; finder.rotation.y = 0.5;
    ball(g, std(0x22303c, 0.25, { flatShading: false }), 0.15, telX - 0.72, telY + 2.52, telZ + 0.38);
    // timber stacks
    const logStack = (lx, lz, ry) => {
      const s = new THREE.Group(); s.position.set(lx, groundY(lx, lz), lz); s.rotation.y = ry; g.add(s);
      const rows = [4, 3, 2];
      rows.forEach((n, r) => { for (let i = 0; i < n; i++) {
        const log = cyl(s, std(r % 2 ? 0x9a6e42 : 0x8a5f36, 1, { flatShading: false }), 0.34, 0.34, 5.2, (i - (n - 1) / 2) * 0.72, 0.36 + r * 0.6, 0, 14);
        log.rotation.x = Math.PI / 2;
        for (const ez of [-2.62, 2.62]) {
          const cap = cyl(s, std(0xd8b078, 0.95, { flatShading: false }), 0.29, 0.29, 0.05,
            (i - (n - 1) / 2) * 0.72, 0.36 + r * 0.6, ez, 14);
          cap.rotation.x = Math.PI / 2;
        }
      } });
      for (const sx of [-1.65, 1.65]) for (const sz of [-2.2, 2.2])
        cyl(s, std(DARKWOOD, 0.95), 0.07, 0.09, 1.7, sx, 0.85, sz, 8);
    };
    logStack(v.x + 20, v.z + 20, 0.4); logStack(v.x + 33, v.z + 19, -0.2); logStack(v.x - 33, v.z + 24, 1.1);
    // pine forest ring + rocks
    const prnd = mulberry(2024);
    for (let i = 0; i < 25; i++) {
      const a = prnd() * Math.PI * 2, r = 42 + prnd() * 42;
      const px = v.x + Math.cos(a) * r, pz = v.z + Math.sin(a) * r;
      if (Math.abs(px - tx) < 9 && Math.abs(pz - tz) < 9) continue;
      pineTree(g, px, pz, 0.85 + prnd() * 0.8);
    }
    pineTree(g, v.x - 38, v.z + 2, 1.2); pineTree(g, v.x + 40, v.z + 4, 1.05); pineTree(g, v.x - 12, v.z - 40, 1.3);
    for (let i = 0; i < 9; i++) {
      const a = prnd() * 6.28, r = 24 + prnd() * 30, px = v.x + Math.cos(a) * r, pz = v.z + Math.sin(a) * r;
      ball(g, std(0x8a8d90, 1), 0.8 + prnd() * 1.3, px, heightAt(px, pz) + 0.4, pz, 1, 0.62, 0.85);
    }
    pickup(g, v.x + 22, v.z - 26, 0.9, 0x3f5d43);
    fridgeBox(g, v.x - 8, v.z - 20, -0.4, 'COLD CHAIN');
    radioMast(g, v.x + 40, v.z - 16, animators);
    barrels(g, v.x - 19, v.z + 20, 4); crates(g, v.x + 8, v.z + 20, 4, 64);
    solarPanel(g, v.x - 31, groundY(v.x - 31, v.z - 20), v.z - 20, 0.8, -0.55, 1.4);
    npcs.push(person(g, v, { name: 'Elias Thorn', role: 'Head Ranger', dx: 10, dz: -11, top: 0x3f5d43, hat: 'cowboy', hatColor: 0x4a3524, skin: 0xc98a5e, lines: [
      'Ranger Post. Wolf and bear bounties on the board, hides and antlers pay best here at Pinewatch.',
      'October fog, deep pines: wood-knocks answering each other, prints too big for any bear. Bigfoot walks then. The legends are real — bring a camera, not a rifle.',
      'Mountain goats leap ledges no horse can climb. Your eagle spots them; your dog waits below.'] }));
    npcs.push(person(g, v, { name: 'Noa Lindqvist', role: 'Astronomer', dx: 7, dz: -27, top: 0x3d4a63, hat: 'cap', hatColor: 0x2a3448, skin: 0xf0c8a0, lines: [
      'Starwatch Cabin. Deliver my radio parts and I will tell you when the summit sky goes strange.',
      'December, clear new-moon night, highest peak only: a silent craft, slow-pulsing lights. Radios hiss, compasses spin, goats scatter. Nowhere else. Ever.',
      'Three of them, the old charts say. Cooperate, fight, or guard the valley — choose carefully when the night comes.'] }));
    npcs.push(person(g, v, { name: 'Bram Keller', role: 'Timber Boss', dx: 23, dz: 3, top: 0x9e5a2e, hat: 'straw', hatColor: 0xc9a85e, lines: [
      'Timber Yard. Heavy beams to Amberfield pay fine if your rover has the spine for the climb.',
      'Seven Sun Stones glint at seven hours. Align them at solstice noon and the beams point somewhere sealed.',
      'Eagle on the roost watches the whole ridge. Earn one of your own and the valley opens up.'] }));
  }

  // boards + signposts for every village (Meridian Vale buildings already exist)
  const ARROWS = {
    meridian: ['Amberfield', 'Buffalo Bend', 'Riverlight Dock'],
    amberfield: ['Meridian Vale', 'Buffalo Bend', 'Riverlight Dock'],
    buffalo: ['Meridian Vale', 'Amberfield', 'Pinewatch'],
    riverlight: ['Meridian Vale', 'Amberfield', 'Pinewatch'],
    pinewatch: ['Buffalo Bend', 'Riverlight Dock', 'Meridian Vale'],
  };
  for (const v of VILLAGES) { noticeBoard(group, v); signpost(group, v, ARROWS[v.id]); }
  // small props at the Meridian board so it reads as the courier hub corner
  crates(group, 165, 110, 4, 12); barrels(group, 157, 116, 3);
  fridgeBox(group, 166, 117, -0.6, 'COLD CHAIN');

  // destination marker: light pillar + floating diamond + ground ring
  const marker = new THREE.Group(); marker.visible = false; group.add(marker);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.6, 110, 18, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xf4c44e, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  pillar.position.y = 55; marker.add(pillar);
  const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(2.1),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8, fog: false }));
  diamond.position.y = 13; marker.add(diamond);
  const ring = new THREE.Mesh(new THREE.RingGeometry(6.5, 8, 40),
    new THREE.MeshBasicMaterial({ color: 0xf4c44e, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.6; marker.add(ring);
  function refreshMarker() {
    if (!C.active) { marker.visible = false; return; }
    const dest = byId(C.active.to);
    marker.position.set(dest.board[0], heightAt(dest.board[0], dest.board[1]), dest.board[1]);
    marker.visible = true;
  }
  refreshMarker();

  // performance: tiny props do not cast shadows
  group.traverse(o => {
    if (o.isMesh && o.geometry) {
      o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere && o.geometry.boundingSphere.radius < 0.38) o.castShadow = false;
    }
  });

  // ---------- courier logic ----------
  const dayIndex = () => { const c = calendar(); return (c.year || 2027) * 372 + (c.month || 1) * 31 + (c.day || 1); };
  const absMinutes = () => { const c = calendar(); return dayIndex() * 1440 + (c.hour || 0) * 60 + (c.minute || 0); };
  function repTier() {
    let tier = 0;
    REP_TIERS.forEach(([need], i) => { if (C.rep >= need) tier = i; });
    return { tier, title: REP_TIERS[tier][1], mult: 1 + tier * 0.08, next: REP_TIERS[tier + 1] || null };
  }
  function contractsFor(village) {
    const vi = VILLAGES.indexOf(village), day = dayIndex();
    const others = VILLAGES.filter(v => v.id !== village.id);
    const out = [];
    for (let i = 0; i < 3; i++) {
      const dest = others[(day + vi + i * 1) % others.length === (day + vi) % others.length && i > 0
        ? (day + vi + i + 1) % others.length : (day + vi + i) % others.length];
      const type = TYPE_ORDER[(day * 3 + vi * 2 + i * 2) % TYPE_ORDER.length];
      const meta = TYPES[type];
      const d = Math.round(dist2(village.board[0], village.board[1], dest.board[0], dest.board[1]));
      const cargo = meta.cargo[(day + vi + i) % meta.cargo.length];
      const deadlineSpan = type === 'timed' ? clamp(Math.round(d / 7), 40, 180)
        : type === 'cold' ? clamp(Math.round(d / 6), 50, 200) : null;
      out.push({
        from: village.id, to: dest.id, type, cargo, dist: d, base: meta.base, rate: meta.rate,
        repGain: meta.rep, deadlineSpan,
        payPreview: Math.round((meta.base + d * meta.rate) * repTier().mult),
      });
    }
    // guarantee three distinct destinations
    const seen = new Set(); const uniq = [];
    for (const c of out) if (!seen.has(c.to)) { seen.add(c.to); uniq.push(c); }
    for (const dest of others) {
      if (uniq.length >= 3) break;
      if (seen.has(dest.id)) continue;
      const type = TYPE_ORDER[(day + uniq.length) % TYPE_ORDER.length], meta = TYPES[type];
      const d = Math.round(dist2(village.board[0], village.board[1], dest.board[0], dest.board[1]));
      uniq.push({ from: village.id, to: dest.id, type, cargo: meta.cargo[day % meta.cargo.length], dist: d,
        base: meta.base, rate: meta.rate, repGain: meta.rep,
        deadlineSpan: type === 'timed' ? clamp(Math.round(d / 7), 40, 180) : type === 'cold' ? clamp(Math.round(d / 6), 50, 200) : null,
        payPreview: Math.round((meta.base + d * meta.rate) * repTier().mult) });
      seen.add(dest.id);
    }
    return uniq;
  }
  function courierObjective() {
    const a = C.active; if (!a) return '';
    const dest = byId(a.to), p = playerPos();
    const d = Math.round(dist2(p.x, p.z, dest.board[0], dest.board[1]));
    let s = `Courier: deliver ${a.cargo} to ${dest.name} — ${d} m · about ${a.payPreview} SOL`;
    if (a.type === 'fragile') s += ` · condition ${Math.max(20, 100 - Math.round((a.damage || 0) * 2))}%`;
    if (a.deadlineAbs) {
      const left = a.deadlineAbs - absMinutes();
      s += left >= 0 ? ` · ${left} game-min left for speed bonus` : ' · deadline passed, no speed bonus';
    }
    if (a.type === 'heavy' && (state.mode || 'walk') === 'walk') s += ' · heavy crate: horse or rover advised, on foot earns no speed bonus';
    return s;
  }
  function acceptContract(contract) {
    if (!contract) return null;
    const now = absMinutes();
    C.active = {
      ...contract, damage: 0, walkedHeavy: 0, acceptedAbs: now,
      deadlineAbs: contract.deadlineSpan ? now + contract.deadlineSpan : null,
      mult: repTier().mult,
    };
    C.heavySlow = contract.type === 'heavy';
    refreshMarker(); save();
    setObjective(courierObjective(), 9000);
    say(`CONTRACT ACCEPTED — ${contract.cargo} to ${byId(contract.to).name} · about ${contract.payPreview} SOL` +
      (contract.deadlineSpan ? ` · speed bonus within ${contract.deadlineSpan} game-minutes` : ''), 5600);
    return C.active;
  }
  function deliver(force = false) {
    const a = C.active; if (!a) return null;
    const dest = byId(a.to), p = playerPos();
    if (!force && dist2(p.x, p.z, dest.board[0], dest.board[1]) > 18) return null;
    const meta = TYPES[a.type];
    const subtotal = a.base + a.dist * a.rate;
    let speedBonus = 0, note = '';
    if (a.deadlineAbs) {
      const left = a.deadlineAbs - absMinutes();
      if (left >= 0 && !(a.type === 'heavy' && a.walkedHeavy > 15))
        speedBonus = Math.round(a.base * 0.5 * clamp(left / Math.max(1, a.deadlineSpan || 1), 0, 1));
      else if (a.type === 'cold' && left < 0) note = ' · late: cold-chain spoilage −25%';
    } else if (a.type === 'heavy' && a.walkedHeavy <= 15) {
      speedBonus = Math.round(a.base * 0.25); note = ' · hauled by mount/rover bonus';
    }
    let pay = (subtotal + speedBonus) * (a.mult || 1);
    if (a.type === 'cold' && a.deadlineAbs && absMinutes() > a.deadlineAbs) pay *= 0.75;
    let damageCut = 0;
    if (a.type === 'fragile' && a.damage > 0) {
      damageCut = Math.round(pay * Math.min(0.6, a.damage / 50));
      pay -= damageCut;
    }
    pay = Math.max(5, Math.round(pay));
    const repBefore = repTier().tier;
    C.rep += a.repGain || meta.rep; C.delivered += 1;
    C.active = null; C.heavySlow = false;
    refreshMarker(); save();
    addSol(pay); gainXp(18 + a.repGain * 6);
    const tierNow = repTier();
    say(`DELIVERED to ${dest.name} — +${pay} SOL` +
      (speedBonus ? ` (speed bonus +${speedBonus})` : '') +
      (damageCut ? ` (fragile damage −${damageCut})` : '') + note +
      (tierNow.tier > repBefore ? ` · REPUTATION UP: ${tierNow.title} (pay ×${tierNow.mult.toFixed(2)})` : ''), 6400);
    setObjective('Courier boards in every village pay best — check the notice board', 7000);
    return pay;
  }
  function priceAt(village, key) {
    const base = GOODS.find(([k]) => k === key)[2];
    const mult = (village.priceMult && village.priceMult[key]) || (village.id === 'meridian' ? 1.15 : 1);
    return Math.max(1, Math.round(base * mult));
  }
  function sellGood(village, key) {
    const count = store.goods[key] || 0;
    if (!count) { say(`No ${key} to sell — hunt, fish, or harvest first`); return 0; }
    const total = count * priceAt(village, key);
    store.goods[key] = 0; addSol(total); save();
    say(`SOLD ${count} × ${key} at ${village.name} — +${total} SOL`, 4600);
    return total;
  }
  function completeSideQuest() {
    const s = C.sideActive; if (!s) return false;
    const q = SIDE_QUESTS[s.village];
    if (q.kind === 'fetch') {
      if ((store.goods[q.good] || 0) < q.count) { say(`Need ${q.count} ${q.good} for “${q.title}” — you carry ${store.goods[q.good] || 0}`); return false; }
      store.goods[q.good] -= q.count;
    }
    C.sideDay[s.village] = dayIndex();
    C.sideActive = null; save();
    addSol(q.reward); gainXp(q.xp);
    say(`SIDE QUEST DONE — ${q.title} · +${q.reward} SOL`, 5600);
    setObjective(C.active ? courierObjective() : 'Explore the five villages — courier boards pay best', 7000);
    return true;
  }

  // ---------- courier panel ----------
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const btn = (act, label, gold) => `<button data-act="${act}" style="display:inline-block;margin:3px 4px 3px 0;padding:7px 13px;border-radius:9px;border:1px solid ${gold ? '#f4c44e' : '#8a6a45'};background:${gold ? 'rgba(244,196,78,.18)' : 'rgba(255,246,221,.08)'};color:#ffe9b0;font:700 14px Georgia,serif;cursor:pointer">${label}</button>`;
  function openPanel(village) {
    if (!ctx.ui || !ctx.ui.open) {
      const list = contractsFor(village).map(c => `${c.cargo} → ${byId(c.to).name} (${c.payPreview} SOL)`).join(' · ');
      say(`${village.name} board: ${list}`, 7000); return;
    }
    const rep = repTier();
    let html = `<div style="font-family:Georgia,serif;color:#f5e6c8;line-height:1.45">`;
    html += `<div style="font-size:15px;opacity:.92">${esc(village.specialty)} · Courier reputation: <b>${esc(rep.title)}</b> (${C.rep} rep, pay ×${rep.mult.toFixed(2)}${rep.next ? `, next tier at ${rep.next[0]}` : ', highest tier'}) · ${C.delivered} deliveries</div>`;
    if (C.active) {
      const a = C.active;
      html += `<h3 style="margin:14px 0 4px;color:#f4c44e">Active contract</h3><div>${esc(a.cargo)} — ${esc(TYPES[a.type].label)}<br>Deliver to <b>${esc(byId(a.to).name)}</b> notice board (${a.dist} m route, about ${a.payPreview} SOL${a.type === 'fragile' ? `, condition ${Math.max(20, 100 - Math.round((a.damage || 0) * 2))}%` : ''}${a.deadlineAbs ? `, ${Math.max(0, a.deadlineAbs - absMinutes())} game-min left for speed bonus` : ''}). Follow the golden pillar.</div>`;
      html += btn('abandon', 'Abandon contract');
    } else {
      html += `<h3 style="margin:14px 0 4px;color:#f4c44e">Courier contracts from ${esc(village.name)}</h3>`;
      contractsFor(village).forEach((c, i) => {
        html += `<div style="margin:7px 0;padding:9px 11px;border:1px solid rgba(244,196,78,.35);border-radius:10px;background:rgba(0,0,0,.18)">
          <b>${esc(c.cargo)}</b> → <b>${esc(byId(c.to).name)}</b> · ${esc(TYPES[c.type].label)}<br>
          <span style="opacity:.9">${c.dist} m · pay about <b>${c.payPreview} SOL</b> (base ${c.base} + distance${c.deadlineSpan ? `, speed bonus within ${c.deadlineSpan} game-min` : ''}${c.type === 'fragile' ? ', damage cuts pay' : ''}${c.type === 'heavy' ? ', on foot earns no speed bonus' : ''}) · +${c.repGain} reputation</span><br>
          ${btn('accept:' + i, 'Accept contract', true)}</div>`;
      });
    }
    // side quest
    const q = SIDE_QUESTS[village.id];
    html += `<h3 style="margin:16px 0 4px;color:#f4c44e">Village side quest</h3>`;
    if (C.sideActive && C.sideActive.village === village.id) {
      html += `<div><b>${esc(q.title)}</b> — ${esc(q.text)} Reward ${q.reward} SOL.</div>`;
      if (q.kind === 'fetch') html += btn('sideComplete', `Hand over ${q.count} ${q.good} (you carry ${store.goods[q.good] || 0})`, true);
      else html += `<div style="opacity:.9">Travel to the marked place — payment is automatic on arrival.</div>`;
      html += btn('sideAbandon', 'Give up quest');
    } else if (C.sideActive) {
      html += `<div style="opacity:.9">You already carry “${esc(SIDE_QUESTS[C.sideActive.village].title)}” for ${esc(byId(C.sideActive.village).name)}. Finish or give it up there first.</div>`;
    } else if (C.sideDay[village.id] === dayIndex()) {
      html += `<div style="opacity:.9">“${esc(q.title)}” done today. Come back tomorrow — the village always needs hands.</div>`;
    } else {
      html += `<div><b>${esc(q.title)}</b> — ${esc(q.text)} Reward <b>${q.reward} SOL</b>.</div>` + btn('sideAccept', 'Accept side quest', true);
    }
    // sell goods + wardrobe
    html += `<h3 style="margin:16px 0 4px;color:#f4c44e">Sell goods at ${esc(village.name)}</h3><div>`;
    let anyGoods = false;
    for (const [key, label] of GOODS) {
      const count = store.goods[key] || 0, price = priceAt(village, key);
      if (count > 0) anyGoods = true;
      html += `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin:2px 0">
        <span>${esc(label)} × ${count} <span style="opacity:.8">(${price} SOL each here)</span></span>
        ${count ? btn('sell:' + key, `Sell all · ${count * price} SOL`) : '<span style="opacity:.55">none carried</span>'}</div>`;
    }
    html += `</div>`;
    if (anyGoods) html += btn('sellAll', 'Sell everything here', true);
    else html += `<div style="opacity:.85">Nothing to sell yet — hunting, fishing and harvest goods land in your pack automatically.</div>`;
    html += `<div style="margin-top:14px">${btn('wardrobe', `Clothing shop — ${esc(village.name)} styles`, true)}${btn('close', 'Close board')}</div>`;
    html += `<div style="margin-top:8px;font-size:13px;opacity:.75">Signposts fast-travel between discovered villages. The legends of this valley are real — listen to the locals.</div></div>`;
    ctx.ui.open(`${village.name} — Notice Board`, html, (root, close) => {
      root.querySelectorAll('[data-act]').forEach(el => {
        el.addEventListener('click', () => {
          const act = el.getAttribute('data-act');
          if (act === 'close') { close(); return; }
          if (act.startsWith('accept:')) {
            const c = contractsFor(village)[+act.slice(7)];
            close(); acceptContract(c); return;
          }
          if (act === 'abandon') {
            C.active = null; C.heavySlow = false; refreshMarker(); save();
            say('Contract abandoned — the board will find another courier', 4200);
            setObjective('Check a village notice board for courier work', 6000);
            openPanel(village); return;
          }
          if (act.startsWith('sell:')) { sellGood(village, act.slice(5)); openPanel(village); return; }
          if (act === 'sellAll') { for (const [key] of GOODS) if (store.goods[key]) sellGood(village, key); openPanel(village); return; }
          if (act === 'sideAccept') {
            C.sideActive = { village: village.id }; save();
            say(`SIDE QUEST — ${q.title}: ${q.text}`, 6200);
            setObjective(`${q.title} (${village.name}) — ${q.kind === 'visit' ? 'travel to the marked place' : `bring ${q.count} ${q.good} to the board`}`, 9000);
            openPanel(village); return;
          }
          if (act === 'sideComplete') { if (completeSideQuest()) openPanel(village); return; }
          if (act === 'sideAbandon') { C.sideActive = null; save(); say('Side quest set aside', 3600); openPanel(village); return; }
          if (act === 'wardrobe') {
            close();
            if (ctx.openWardrobe) ctx.openWardrobe(village.id);
            else say(`${village.name} clothing shop opens with the wardrobe update`, 4600);
          }
        });
      });
    });
  }

  // ---------- interaction ----------
  let travelCooldown = 0;
  function fastTravel(fromVillage) {
    const known = VILLAGES.filter(v => C.discovered.includes(v.id));
    if (known.length < 2) { say('Signpost: discover another village first — follow the courier pillar or explore', 5200); return; }
    const idx = known.findIndex(v => v.id === fromVillage.id);
    const dest = known[(idx + 1) % known.length];
    const sx = dest.board[0] + 5, sz = dest.board[1] + 5;
    const heading = Math.atan2(dest.board[0] - sx, dest.board[1] - sz);
    if (ctx.teleport) ctx.teleport(sx, sz, heading);
    else { const p = playerPos(); p.x = sx; p.z = sz; if ('y' in p) p.y = heightAt(sx, sz); }
    say(`FAST TRAVEL — ${dest.name}`, 4200);
    if (C.active) setObjective(courierObjective(), 8000);
  }
  function interact() {
    const p = playerPos();
    let best = null;
    const consider = (dist, max, label, action) => {
      if (dist <= max && (!best || dist < best.dist)) best = { label, action, dist };
    };
    for (const v of VILLAGES) {
      consider(dist2(p.x, p.z, v.board[0], v.board[1]), 8,
        `E — ${v.name} notice board · courier contracts, quests & trade`, () => openPanel(v));
      const known = VILLAGES.filter(x => C.discovered.includes(x.id));
      const next = known.length > 1 ? known[(known.findIndex(x => x.id === v.id) + 1) % known.length] : null;
      consider(dist2(p.x, p.z, v.signpost[0], v.signpost[1]), 6.5,
        next ? `E — Signpost · fast travel to ${next.name}` : 'E — Signpost · discover more villages to fast-travel',
        () => fastTravel(v));
    }
    for (const s of shops) {
      consider(dist2(p.x, p.z, s.front.x, s.front.z), 9,
        `E — ${s.village.name} specialty shop · clothing & gear (sell goods at the board)`,
        () => {
          if (ctx.openWardrobe) ctx.openWardrobe(s.village.id);
          else openPanel(s.village);
        });
    }
    for (const npc of npcs) {
      consider(dist2(p.x, p.z, npc.x, npc.z), 6.5,
        `E — Talk to ${npc.name} · ${npc.role}`,
        () => {
          say(`${npc.name} · ${npc.role}: “${npc.lines[npc.line % npc.lines.length]}”`, 6400);
          npc.line += 1;
        });
    }
    return best;
  }
  function key(code) {
    if (code === 'Escape' && ctx.ui && ctx.ui.isOpen && ctx.ui.isOpen()) { ctx.ui.close(); return true; }
    return false;
  }

  // ---------- per-frame step ----------
  let lastHp = state.hp !== undefined ? state.hp : 100;
  let lastSpeed = 0, pendingFall = 0, discoverTimer = 0, objectiveTimer = 0;
  function step(dt, elapsed) {
    dt = Math.min(dt || 0.016, 0.1);
    const t = elapsed || 0;
    for (const fn of animators) fn(dt, t);
    const p = playerPos();
    // NPC idle + face the player when close
    for (const npc of npcs) {
      const d = dist2(p.x, p.z, npc.x, npc.z);
      if (d > 90) continue;
      npc.group.position.y = npc.baseY + Math.sin(t * 1.7 + npc.phase) * 0.035;
      if (d < 13) {
        const target = Math.atan2(p.x - npc.x, p.z - npc.z);
        let diff = target - npc.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        npc.group.rotation.y += diff * Math.min(1, dt * 4);
      } else {
        npc.group.rotation.y += Math.sin(t * 0.35 + npc.phase) * dt * 0.12;
      }
    }
    // marker animation
    if (marker.visible) {
      diamond.rotation.y += dt * 1.8;
      diamond.position.y = 13 + Math.sin(t * 2.1) * 1.1;
      pillar.material.opacity = 0.18 + Math.sin(t * 2.6) * 0.06;
      const s = 1 + Math.sin(t * 2.6) * 0.08; ring.scale.set(s, s, 1);
    }
    // discovery
    discoverTimer -= dt;
    if (discoverTimer <= 0) {
      discoverTimer = 0.5;
      for (const { v, g } of villageGroups) g.visible = dist2(p.x, p.z, v.x, v.z) < 560;
      for (const v of VILLAGES) {
        if (C.discovered.includes(v.id)) continue;
        if (dist2(p.x, p.z, v.x, v.z) < 78) {
          C.discovered.push(v.id); save(); gainXp(15);
          if (!ctx.shot) say(`DISCOVERED — ${v.name} · signpost fast travel unlocked · ${v.specialty}`, 6000);
        }
      }
    }
    // courier: damage tracking, heavy-on-foot, delivery
    const hp = state.hp !== undefined ? state.hp : 100;
    const vel = state.vel || { x: 0, z: 0 };
    const speed = Math.hypot(vel.x || 0, vel.z || 0);
    const vy = state.vy || 0;
    if (C.active) {
      const a = C.active;
      if (a.type === 'fragile') {
        if (hp < lastHp - 0.5) a.damage = Math.min(40, (a.damage || 0) + (lastHp - hp) * 0.6);
        if (vy < -16) pendingFall = Math.min(pendingFall, vy);
        else if (pendingFall < -16 && vy > -3) {
          a.damage = Math.min(40, (a.damage || 0) + Math.min(20, -pendingFall - 14));
          pendingFall = 0;
          say('FRAGILE CARGO RATTLED — condition dropping, pay will suffer', 4200);
        }
        if ((state.mode === 'rover') && lastSpeed > 19 && speed < lastSpeed - 13) {
          a.damage = Math.min(40, (a.damage || 0) + 6);
          say('FRAGILE CARGO SLAMMED — ease off the boost near rocks', 4200);
        }
      }
      if (a.type === 'heavy' && (state.mode || 'walk') === 'walk' && speed > 1)
        a.walkedHeavy = (a.walkedHeavy || 0) + dt;
      C.heavySlow = a.type === 'heavy';
      objectiveTimer -= dt;
      if (objectiveTimer <= 0) { objectiveTimer = 4; setObjective(courierObjective(), 9000); }
      const dest = byId(a.to);
      if (dist2(p.x, p.z, dest.board[0], dest.board[1]) < 18) deliver(false);
    } else {
      C.heavySlow = false; pendingFall = 0;
    }
    lastHp = hp; lastSpeed = speed;
    // side quest visit completion
    if (C.sideActive) {
      const q = SIDE_QUESTS[C.sideActive.village];
      if (q.kind === 'visit' && dist2(p.x, p.z, q.target[0], q.target[1]) < 8) completeSideQuest();
    }
    travelCooldown = Math.max(0, travelCooldown - dt);
  }

  // ---------- staging for screenshots / QA ----------
  function stage(name) {
    const frame = (village, px, pz, lookX, lookZ, objective, camDist = 30) => {
      const heading = Math.atan2(lookX - px, lookZ - pz);
      if (ctx.teleport) ctx.teleport(px, pz, heading);
      else { const p = playerPos(); p.x = px; p.z = pz; if ('y' in p) p.y = heightAt(px, pz); }
      if (!C.discovered.includes(village.id)) { C.discovered.push(village.id); save(); }
      setObjective(objective, 12000);
      return { pos: [px, pz], heading, camYaw: heading + Math.PI, camPitch: 0.32, camDist, objective };
    };
    if (name === 'village' || name === 'amberfield') {
      const v = byId('amberfield');
      return frame(v, v.x + 17, v.z + 21, v.x - 20, v.z - 22,
        'Take a courier contract at the Amberfield notice board', 34);
    }
    if (name === 'buffalo') {
      const v = byId('buffalo');
      return frame(v, v.x + 6, v.z + 34, v.x + 40, v.z + 38,
        'Buffalo Bend — sell meat & leather, take a courier contract at the board', 36);
    }
    if (name === 'riverlight') {
      const v = byId('riverlight');
      return frame(v, v.x - 2, v.z + 16, v.x + 34, v.z - 16,
        'Riverlight Dock — cold-chain fish contracts at the notice board', 34);
    }
    if (name === 'pinewatch') {
      const v = byId('pinewatch');
      return frame(v, v.x + 14, v.z + 18, v.x - 30, v.z - 24,
        'Pinewatch — hides & antlers pay best; check the Ranger Post board', 34);
    }
    if (name === 'courier') {
      // sample contract Buffalo Bend -> Amberfield; frame board + golden pillar
      const from = byId('buffalo'), dest = byId('amberfield');
      const sample = contractsFor(from).find(c => c.to === 'amberfield') ||
        { from: 'buffalo', to: 'amberfield', type: 'cold', cargo: 'fresh fish on ice', dist: Math.round(dist2(from.board[0], from.board[1], dest.board[0], dest.board[1])), base: 46, rate: 0.08, repGain: 3, deadlineSpan: 120, payPreview: 0 };
      sample.payPreview = Math.round((sample.base + sample.dist * sample.rate) * repTier().mult);
      acceptContract(sample);
      const bx = from.board[0], bz = from.board[1];
      const dx = dest.board[0] - bx, dz = dest.board[1] - bz, len = Math.hypot(dx, dz);
      const px = bx - dx / len * 15 - dz / len * 5, pz = bz - dz / len * 15 + dx / len * 5;
      const framed = frame(from, px, pz, dest.board[0], dest.board[1], '', 26);
      framed.objective = courierObjective();
      setObjective(framed.objective, 12000);
      return framed;
    }
    return null;
  }

  const debug = {
    villages: VILLAGES.map(v => ({ id: v.id, name: v.name, x: v.x, z: v.z, board: v.board, signpost: v.signpost,
      get discovered() { return C.discovered.includes(v.id); } })),
    contractsFor: id => contractsFor(byId(id || 'meridian')),
    acceptContract(i = 0, villageId) {
      let village = villageId ? byId(villageId) : null;
      if (!village) {
        const p = playerPos();
        village = VILLAGES.reduce((best, v) =>
          dist2(p.x, p.z, v.board[0], v.board[1]) < dist2(p.x, p.z, best.board[0], best.board[1]) ? v : best, VILLAGES[0]);
      }
      const c = contractsFor(village)[i] || contractsFor(village)[0];
      return acceptContract(c);
    },
    deliverNow() {
      if (!C.active) debug.acceptContract(0, 'meridian');
      return deliver(true);
    },
    discoverAll() { C.discovered = VILLAGES.map(v => v.id); save(); return [...C.discovered]; },
    openPanel: id => openPanel(byId(id || 'meridian')),
    active: () => C.active,
    tier: () => repTier(),
    get rep() { return C.rep; },
  };

  return { group, step, interact, key, debug, stage };
}
