// SOLSTICE MERIDIAN — dense towns: extra streets, civic buildings, props
// and ambient inhabitants layered AROUND the five existing villages
// (villagesCourier.js keeps its own buildings/NPCs untouched). Added
// buildings sit in rings/arcs 38–95 m from each centre, keeping clear of
// notice boards, safe-house plots, existing buildings, the Buffalo Bend
// corrals and the Riverlight dock corridor.
//
// Contract: createDenseTowns(ctx) ->
//   {group, step, interact: () => null, key: () => false,
//    moveOverride: () => false, stage, debug}
// stage('market') frames a busy Meridian Vale market square at dusk.
//
// Performance: static geometry is merged per town into a handful of
// vertex-coloured meshes (buildings / props / optional props / market
// stalls / festival banners / lit windows / lamp heads / streets) plus
// ~29 signed canvas-texture planes. Each ambient NPC is 3 meshes
// (merged body+head+arms, hat, one swinging leg box). A town group is
// visible only within 460 m of the player and only the nearest town's
// NPCs update; the rest stay frozen. English signs/UI. Original code.
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './worldHeightfield.js';

// ---------------------------------------------------------------- towns
// keepClear: [x, z, radius] around existing buildings / restaurants /
// tavern so added streets never swallow what is already there. Boards
// and safe-house plots are added from board/house below (>= 14 m clear).
const TOWNS = [
  {
    id: 'meridian', name: 'Meridian Vale', cx: 150, cz: 60,
    buildings: 36, npcs: 40, stalls: 10, lamps: 16,
    board: [161, 113], house: [120, 62], tavern: [188, 26],
    walls: [0xb5654a, 0xe8dcc0, 0xc98a6a, 0xf0e6d2, 0xa85a44, 0xd9c8a8],
    roofs: [0x7a3b2e, 0x5d4a3a, 0x8a4a34, 0x4a4d52, 0x9c5a3c],
    accent: 0xf4c44e, street: 0xc9b18a,
    civic: [
      ['Meridian Bakery', 'bakery'], ['Vale Clinic', 'clinic'],
      ['Meridian School', 'school'], ['Post & Parcels', 'post'],
      ['Meridian Bank', 'bank'], ['Sheriff Post', 'sheriff'],
      ['Community Hall', 'hall'], ['Wheelwright Workshop', 'workshop'],
      ['Meridian Water Tower', 'watertower'],
    ],
    keepClear: [[112, 26, 18], [188, 26, 18], [98, 68, 17], [136, 2, 15],
      [166, 2, 15], [86, 34, 15], [214, 36, 15], [88, 98, 15],
      [208, 104, 15], [196, 44, 15], [116, 112, 15], [129, 104, 8],
      [135, 116, 9], [167, 103, 10], [180, 95, 10], [190, 84, 10],
      [195, 68, 10], [190, 64, 9], [140, 142, 10], [160, 142, 10]],
    roles: ['merchant', 'stroller', 'guard', 'courier', 'farmer',
      'blacksmith', 'child', 'elder', 'merchant', 'stroller', 'farmer',
      'merchant', 'guard', 'stroller', 'child', 'courier', 'elder',
      'blacksmith', 'stroller', 'farmer'],
  },
  {
    id: 'amberfield', name: 'Amberfield', cx: -260, cz: -180,
    buildings: 22, npcs: 24, stalls: 6, lamps: 10,
    board: [-260, -184], house: [-235, -161], tavern: [-232, -148],
    walls: [0xd9b878, 0xc9a86a, 0xe8d8ae, 0xb98a52, 0xe3cfa3, 0xa8764e],
    roofs: [0x8a5a34, 0xa63d2e, 0x6e5a4a, 0xb5563c],
    accent: 0xe8a83c, street: 0xc9a86a,
    civic: [
      ['Amberfield School', 'school'], ['Seed Warehouse', 'warehouse'],
      ['Post & Parcels', 'post'], ['Field Clinic', 'clinic'],
      ['Tool Workshop', 'workshop'],
    ],
    keepClear: [[-274, -196, 14], [-246, -198, 13], [-287, -170, 14],
      [-240, -172, 13], [-258, -211, 13], [-267, -155, 12],
      [-231, -183, 13], [-232, -148, 14]],
    roles: ['farmer', 'farmer', 'merchant', 'child', 'elder', 'guard',
      'farmer', 'courier', 'blacksmith', 'stroller', 'farmer', 'merchant'],
  },
  {
    id: 'buffalo', name: 'Buffalo Bend', cx: 420, cz: -260,
    buildings: 22, npcs: 24, stalls: 6, lamps: 10,
    board: [434, -216], house: [408, -230], tavern: [462, -284],
    square: [434, -206],
    walls: [0xa63d2e, 0xc98a5e, 0x8a5a3c, 0xd9a878, 0xb5654a, 0xe0c8a0],
    roofs: [0x6e3524, 0x5d4a3a, 0x7a4a3a, 0x54504c],
    accent: 0xc65a35, street: 0xc7a075,
    civic: [
      ['Buffalo Water Tower', 'watertower'], ['Ranch Warehouse', 'warehouse'],
      ['Sheriff Post', 'sheriff'], ['Community Hall', 'hall'],
      ['Saddlery Workshop', 'workshop'],
    ],
    keepClear: [[370, -278, 14], [468, -290, 14], [368, -238, 16],
      [440, -312, 13], [474, -242, 13], [402, -314, 13], [428, -204, 14],
      [420, -222, 14]],
    roles: ['ranch', 'ranch', 'merchant', 'guard', 'child', 'elder',
      'courier', 'blacksmith', 'ranch', 'stroller', 'ranch', 'merchant'],
  },
  {
    id: 'riverlight', name: 'Riverlight Dock', cx: -230, cz: 500,
    buildings: 22, npcs: 24, stalls: 6, lamps: 10,
    board: [-230, 490], house: [-254, 480], tavern: [-208, 484],
    walls: [0x9a7a5e, 0xe8f0e8, 0xb8c4bc, 0x7a9a92, 0xd9c8a8, 0x8a6a4e],
    roofs: [0x2e6e6a, 0x4a3a30, 0x3d6e8f, 0x7a5a3a],
    accent: 0x2e8f86, street: 0xcbb489,
    civic: [
      ['Fish Warehouse', 'warehouse'], ['Post & Parcels', 'post'],
      ['River Clinic', 'clinic'], ['Net Workshop', 'workshop'],
      ['Community Hall', 'hall'],
    ],
    keepClear: [[-246, 514, 14], [-259, 494, 12], [-224, 527, 13],
      [-207, 519, 13], [-238, 533, 12], [-261, 521, 13], [-213, 483, 13],
      [-208, 484, 14]],
    roles: ['fisher', 'fisher', 'merchant', 'child', 'elder', 'guard',
      'courier', 'blacksmith', 'fisher', 'stroller', 'fisher', 'merchant'],
  },
  {
    id: 'pinewatch', name: 'Pinewatch', cx: 620, cz: 620,
    buildings: 22, npcs: 24, stalls: 6, lamps: 10,
    board: [620, 616], house: [634, 648], tavern: [600, 636],
    walls: [0xa8764e, 0xc9b18a, 0x8a6a48, 0xd9c4a0, 0x7a5a3c, 0xb89a72],
    roofs: [0x2e4a35, 0x3f5d43, 0x4a3524, 0x54504c],
    accent: 0x3f7a4d, street: 0xa89a82,
    civic: [
      ['Timber Warehouse', 'warehouse'], ['Pinewatch School', 'school'],
      ['Post & Parcels', 'post'], ['Pine Clinic', 'clinic'],
      ['Saw Workshop', 'workshop'],
    ],
    keepClear: [[604, 608, 13], [634, 602, 13], [595, 632, 14],
      [647, 630, 14], [624, 587, 12], [615, 647, 12], [651, 611, 13],
      [596, 640, 14]],
    roles: ['logger', 'logger', 'merchant', 'child', 'elder', 'guard',
      'courier', 'blacksmith', 'logger', 'stroller', 'logger', 'merchant'],
  },
];

// Buffalo Bend corrals and the Riverlight dock corridor stay empty.
const CORRAL = { x1: 380, x2: 460, z1: -292, z2: -228 };
const DOCK = { x1: -264, x2: -196, z1: 510, z2: 580 };
const inRect = (x, z, r) => x > r.x1 && x < r.x2 && z > r.z1 && z < r.z2;

const ROLE = {
  farmer: { label: 'Farmer', hat: 'straw', speed: 1.45,
    shirts: [0x7a8a3a, 0xc9752e, 0x5d7a4a, 0xa85a34], hats: [0xd9b878] },
  merchant: { label: 'Merchant', hat: 'cap', speed: 1.5,
    shirts: [0x7a4a6e, 0x2a6e8a, 0xc98a2a, 0x8a3a4a], hats: [0x4a3421] },
  blacksmith: { label: 'Blacksmith', hat: 'none', speed: 1.35,
    shirts: [0x3a3f4a, 0x5a4632, 0x6e3524], hats: [0x2c2620] },
  child: { label: 'Child', hat: 'cap', speed: 2.1,
    shirts: [0xd94a6e, 0x3d9ec9, 0xf4c44e, 0x6ec95d], hats: [0xb03a2e] },
  elder: { label: 'Elder', hat: 'flat', speed: 0.85,
    shirts: [0x6e6258, 0x5a4a6e, 0x746552], hats: [0x4a4238] },
  guard: { label: 'Guard', hat: 'guard', speed: 1.55,
    shirts: [0x2e4a63], hats: [0x22384e] },
  courier: { label: 'Courier', hat: 'cap', speed: 1.85,
    shirts: [0xc65a35, 0x2e8f86, 0xd9a03c], hats: [0x7a4a12] },
  ranch: { label: 'Ranch hand', hat: 'cowboy', speed: 1.5,
    shirts: [0xa63d2e, 0x8a5a34, 0x4a6b8a, 0xc98a5e], hats: [0x6e4a26] },
  fisher: { label: 'Fisher', hat: 'straw', speed: 1.4,
    shirts: [0x2e6e6a, 0x3d6e8f, 0xd9c84e, 0x5a7a8a], hats: [0xd9b878] },
  logger: { label: 'Logger', hat: 'flat', speed: 1.45,
    shirts: [0x8a3a2e, 0x3f5d43, 0x6e4a26], hats: [0x4a3524] },
  stroller: { label: 'Villager', hat: 'mixed', speed: 1.3,
    shirts: [0x9e6e8a, 0x5d8a9e, 0xc9a86a, 0x7a9a5d, 0xb5654a],
    hats: [0xd9b878, 0x6e4a26, 0x8a3a4a] },
};
const SKINS = [0xe8b88a, 0xc98a5e, 0x8a5a3c, 0xf0c8a0, 0xa8764e];
const TROUSERS = [0x4a3421, 0x3d4a63, 0x5a4632, 0x2c3a2e, 0x6e5540];

const GREETINGS = [
  'Morning, surveyor. Mind the carts on the ring road.',
  'Fine day for the valley, is it not?',
  'You walk like someone with parcels to deliver.',
  'The lamps come on at dusk — prettiest hour in town.',
  'Market day draws half the valley. Bring coin and patience.',
  'If you hear wood-knocks in the pines come October, walk on.',
  'Old folk say the river keeps a giant for the rainy month.',
  'December nights, the high peak lights up. Nobody climbs to check.',
  'A dog that trusts you is worth two lanterns on a wolf road.',
  'Name your horse well. A named horse answers a whistle anywhere.',
  'The notice board pays honest SOL for honest running.',
  'Chimney smoke means supper. Follow your nose, surveyor.',
];
const ROLE_LINES = {
  farmer: 'Rows are in, rain is due, and the exchange pays fair.',
  merchant: 'Stall is full today — bread, rope, dried fish, you name it.',
  blacksmith: 'Horseshoes, hinges, kettle mends. Mind the sparks.',
  child: 'Race you to the well! No? Grown-ups never race.',
  elder: 'I remember when this street was six houses and a goat.',
  guard: 'Roads are quiet. Keep it that way and we will get along.',
  courier: 'Two parcels, three villages, one pair of boots. Moving!',
  ranch: 'Corral fence holds, herd is calm, coffee is on.',
  fisher: 'Nets are mended and the river is generous this week.',
  logger: 'Pine comes down slow and goes up as somebody\'s roof.',
  stroller: 'Just taking the air. The square is lovely at this hour.',
};
const PARTNER_LINES = {
  dog: 'That is a fine dog. Wolves think twice around one of those.',
  horse: 'Handsome horse. The stable hands will spoil that one rotten.',
};

// ------------------------------------------------------------- utilities
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist2 = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);
function angLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * clamp(t, 0, 1);
}

// Merged vertex-coloured geometry batch. Parts are unit geometries
// scaled/rotated/translated by a matrix (optionally under a parent
// building matrix); colour rides in a vertex attribute, so a whole
// town street is one mesh with one shared material.
function prismGeometry() {
  // Gable roof: ridge along x, slopes facing +/-z, y from 0 to 1.
  const A = [-0.5, 0, 0.5], B = [0.5, 0, 0.5], C = [0.5, 1, 0], D = [-0.5, 1, 0];
  const E = [0.5, 0, -0.5], F = [-0.5, 0, -0.5];
  const tris = [A, B, C, A, C, D, E, F, D, E, D, C,
    B, E, C, F, A, D];
  const pos = new Float32Array(tris.flat());
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(
    new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}
const UNIT = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 18),
  cylT: new THREE.CylinderGeometry(0.34, 0.5, 1, 16),
  cone: new THREE.ConeGeometry(0.5, 1, 18),
  cone4: new THREE.ConeGeometry(0.72, 1, 4).rotateY(Math.PI / 4),
  sph: new THREE.SphereGeometry(0.5, 14, 10),
  plane: new THREE.PlaneGeometry(1, 1),
  ring: new THREE.RingGeometry(0.3, 0.5, 24),
  prism: prismGeometry(),
};
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _c = new THREE.Color();

class Batch {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; }
  add(geo, matrix, colorHex) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(matrix);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    _c.setHex(colorHex);
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
      this.col.push(_c.r, _c.g, _c.b);
    }
    g.dispose();
  }
  // part(parentMatrix|null, unitName, colour, x,y,z, sx,sy,sz, rx,ry,rz)
  part(parent, name, color, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e);
    _m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz));
    if (parent) _m.premultiply(parent);
    this.add(UNIT[name], _m, color);
  }
  quad(x1, z1, x2, z2, x3, z3, x4, z4, yOff, colorHex) {
    // Terrain-hugging ground quad (streets), corners in ring order.
    const pts = [[x1, z1], [x2, z2], [x3, z3], [x1, z1], [x3, z3], [x4, z4]];
    _c.setHex(colorHex);
    for (const [x, z] of pts) {
      this.pos.push(x, heightAt(x, z) + yOff, z);
      this.nor.push(0, 1, 0);
      this.uv.push(0, 0);
      this.col.push(_c.r, _c.g, _c.b);
    }
  }
  get empty() { return this.pos.length === 0; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',
      new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal',
      new THREE.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv',
      new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('color',
      new THREE.BufferAttribute(new Float32Array(this.col), 3));
    g.computeBoundingSphere();
    return g;
  }
  mesh(material, cast = false, receive = true) {
    if (this.empty) return null;
    const m = new THREE.Mesh(this.geometry(), material);
    m.castShadow = cast;
    m.receiveShadow = receive;
    m.matrixAutoUpdate = false;
    return m;
  }
}

function signTexture(text, accentHex) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 112;
  const g = cv.getContext('2d');
  g.fillStyle = '#3a2a1a'; g.fillRect(0, 0, 512, 112);
  g.fillStyle = '#f6ead2'; g.fillRect(8, 8, 496, 96);
  g.strokeStyle = '#' + accentHex.toString(16).padStart(6, '0');
  g.lineWidth = 6; g.strokeRect(14, 14, 484, 84);
  g.fillStyle = '#33241a';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 52;
  g.font = `700 ${size}px Georgia, serif`;
  while (g.measureText(text).width > 452 && size > 22) {
    size -= 3; g.font = `700 ${size}px Georgia, serif`;
  }
  g.fillText(text, 256, 58);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createDenseTowns(ctx) {
  const calendar = ctx.calendar || { hour: 9, minute: 0, day: 1, month: 6 };
  const say = typeof ctx.say === 'function' ? ctx.say : () => {};
  const store = ctx.store || {};
  const playerPos = () => (ctx.state && ctx.state.pos) ||
    (ctx.player && ctx.player.state && ctx.player.state.pos) ||
    { x: 150, y: 18, z: 60 };

  const group = new THREE.Group();
  group.name = 'denseTowns';

  // Shared materials. Windows and lamp heads share one emissive material
  // each, driven by the calendar hour in step().
  const solidMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.88, metalness: 0.02 });
  const streetMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const windowMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.35, emissive: 0xffb45e,
    emissiveIntensity: 0.1 });
  const lampMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.4, emissive: 0xffc37a,
    emissiveIntensity: 0.1 });
  const npcMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.85 });

  const towns = [];
  let signCount = 0;

  // ---------------------------------------------------------- placement
  // Town-layout rules (Executor playtest, 25 Dec 2026: buildings blocked
  // the Meridian gate, sat in roads, clipped each other and stood tilted).
  // Buildings now take frontage rows facing the two ring roads (r46, r70)
  // with a consistent setback, yaw snapped to the street (radial), and a
  // footprint (OBB) test against ring roads, radial lanes, the Meridian
  // gate corridor, the Meridian wall ring and every placed neighbour.
  // Road/gate/wall/lane clearance is never relaxed; only neighbour gap
  // and slope tolerance relax if a town struggles to fill.
  const RING_ROADS = [[46, 5.5], [70, 5]]; // radius, width (drawn below)
  const laneAngle = (townIndex, lane) => lane * Math.PI / 2 + 0.5 + townIndex * 0.35;

  function footprintCorners(b) {
    const c = Math.cos(b.ry), s = Math.sin(b.ry), out = [];
    for (const [lx, lz] of [[-b.w / 2, -b.d / 2], [b.w / 2, -b.d / 2],
        [b.w / 2, b.d / 2], [-b.w / 2, b.d / 2]]) {
      out.push([b.x + lx * c + lz * s, b.z - lx * s + lz * c]);
    }
    return out;
  }
  function obbOverlap(a, b, margin) {
    const axes = [];
    for (const o of [a, b]) {
      axes.push([Math.cos(o.ry), -Math.sin(o.ry)]);
      axes.push([Math.sin(o.ry), Math.cos(o.ry)]);
    }
    const ca = footprintCorners(a), cb = footprintCorners(b);
    for (const [ax, az] of axes) {
      let loA = 1e9, hiA = -1e9, loB = 1e9, hiB = -1e9;
      for (const [x, z] of ca) { const v = x * ax + z * az; loA = Math.min(loA, v); hiA = Math.max(hiA, v); }
      for (const [x, z] of cb) { const v = x * ax + z * az; loB = Math.min(loB, v); hiB = Math.max(hiB, v); }
      if (hiA + margin < loB || hiB + margin < loA) return false;
    }
    return true;
  }
  // Is a world point inside the footprint expanded by `pad` metres?
  function pointInFootprint(b, x, z, pad) {
    const dx = x - b.x, dz = z - b.z;
    const c = Math.cos(b.ry), s = Math.sin(b.ry);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    return Math.abs(lx) < b.w / 2 + pad && Math.abs(lz) < b.d / 2 + pad;
  }

  function placementOk(town, townIndex, cand, placed, gap, slopeMax) {
    const { x, z } = cand;
    const r = dist2(x, z, town.cx, town.cz);
    if (r < 34 || r > 96) return false;
    if (inRect(x, z, CORRAL) || inRect(x, z, DOCK)) return false;
    if (dist2(x, z, town.board[0], town.board[1]) < 15) return false;
    if (dist2(x, z, town.house[0], town.house[1]) < 15) return false;
    for (const [kx, kz, kr] of town.keepClear) {
      if (dist2(x, z, kx, kz) < kr + 1) return false;
    }
    const corners = footprintCorners(cand);
    const radii = corners.map(([px, pz]) => dist2(px, pz, town.cx, town.cz));
    const rMin = Math.min(...radii), rMax = Math.max(...radii);
    // Ring roads stay clear of every footprint (road edge + 0.85 m).
    for (const [roadR, roadW] of RING_ROADS) {
      if (rMin < roadR + roadW / 2 + 0.85 && rMax > roadR - roadW / 2 - 0.85) return false;
    }
    // Radial lanes stay clear (lane half-width 2.2 + 1.4 m margin).
    for (let lane = 0; lane < 4; lane++) {
      const a = laneAngle(townIndex, lane);
      const dx = Math.cos(a), dz = Math.sin(a);
      for (let rr = 32; rr <= 88; rr += 2.5) {
        if (pointInFootprint(cand, town.cx + dx * rr, town.cz + dz * rr, 3.6)) return false;
      }
    }
    if (town.id === 'meridian') {
      // Gate corridor: the entrance road (x=150) stays completely clear
      // for player, horse, NPCs and the menu camera sightline.
      for (const [px, pz] of corners) {
        if (Math.abs(px - 150) < 10.5 && pz > 50 && pz < 235) return false;
      }
      if (Math.abs(x - 150) < 12 && z > 50 && z < 235) return false;
      // Wall ring (r82): nothing straddles or clips the town wall.
      if (rMin < 85 && rMax > 79) return false;
    }
    for (const p of placed) {
      if (obbOverlap(cand, p, gap)) return false;
    }
    // Reject plots too steep for a foundation to civilise.
    const h = heightAt(x, z);
    let lo = h, hi = h;
    for (const [ox, oz] of [[5, 0], [-5, 0], [0, 5], [0, -5]]) {
      const hh = heightAt(x + ox, z + oz);
      lo = Math.min(lo, hh); hi = Math.max(hi, hh);
    }
    if (hi - lo > slopeMax) return false;
    if (h < heightAt(town.cx, town.cz) - 11) return false; // not in water
    return true;
  }

  function placeBuildings(town, townIndex, rng) {
    const placed = [];
    // Frontage rows: [ring road radius, side] — side -1 sits inside the
    // road facing out, +1 outside facing in. Centre radius is derived
    // from the building depth so every facade keeps the same setback.
    // Meridian has no outer-70 row: the town wall owns r82.
    const rows = town.id === 'meridian'
      ? [[46, -1], [46, 1], [70, -1], [90, 1]]
      : [[46, -1], [46, 1], [70, -1], [70, 1], [90, 1]];
    let guard = 0;
    while (placed.length < town.buildings && guard++ < 12000) {
      const i = placed.length;
      const civic = i < town.civic.length;
      const kind = civic ? town.civic[i][1]
        : rng() < 0.68 ? 'house'
        : rng() < 0.62 ? 'shop'
        : ['barn', 'stable', 'warehouse', 'workshop'][Math.floor(rng() * 4)];
      let w = 6 + rng() * 4.6, d = 5.5 + rng() * 3.4;
      if (kind === 'warehouse' || kind === 'stable' || kind === 'barn') { w += 2.6; d += 1.6; }
      if (kind === 'hall' || kind === 'school') w += 1.8;
      // Civic buildings front the inner ring road; homes fill outward.
      const row = civic ? rows[i % 2]
        : rows[Math.floor(Math.pow(rng(), 0.8) * rows.length)];
      const [roadR, side] = row;
      const roadHalf = roadR === 90 ? 0 : (roadR === 46 ? 2.75 : 2.5);
      const setback = 1.8 + (rng() - 0.5) * 0.7; // consistent, near-even
      const r = roadR === 90 ? 90 + (rng() - 0.5) * 3
        : roadR + side * (roadHalf + d / 2 + setback);
      const a = rng() * Math.PI * 2;
      const x = town.cx + Math.cos(a) * r;
      const z = town.cz + Math.sin(a) * r;
      // Yaw snapped to the street: facade square to the ring road, door
      // facing it. No random tilt in town; the outer rural row may lean
      // a barely-there 1 degree so the outskirts feel hand-built.
      const facingCentre = Math.atan2(town.cx - x, town.cz - z);
      const ry = (side < 0 ? facingCentre + Math.PI : facingCentre)
        + (roadR === 90 ? (rng() - 0.5) * 0.035 : 0);
      const cand = { x, z, w, d, ry };
      const relax = guard > 7000 ? 2 : guard > 3500 ? 1 : 0;
      const gap = [1.6, 1.0, 0.6][relax];
      const slopeMax = [4.2, 5.5, 7.5][relax];
      if (!placementOk(town, townIndex, cand, placed, gap, slopeMax)) continue;
      const b = {
        x, z, kind, civic, w, d, ry,
        sign: civic ? town.civic[i][0] : null,
        h: 3.4 + rng() * 2.4 + (civic ? 0.9 : 0) +
          (rng() < 0.22 ? 1.7 : 0) + (kind === 'hall' || kind === 'school' ? 0.8 : 0),
        wall: town.walls[Math.floor(rng() * town.walls.length)],
        roof: town.roofs[Math.floor(rng() * town.roofs.length)],
        seed: rng(),
      };
      b.y = heightAt(x, z) - 0.15;
      const fx = Math.sin(b.ry), fz = Math.cos(b.ry);
      b.front = { x: x + fx * (b.d / 2 + 3.2), z: z + fz * (b.d / 2 + 3.2) };
      b.matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(x, b.y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.ry, 0)),
        new THREE.Vector3(1, 1, 1));
      placed.push(b);
    }
    return placed;
  }

  // ----------------------------------------------------------- building
  function buildBuilding(town, b, B, W, rng) {
    const P = b.matrix;
    const { w, d, h } = b;
    const dark = 0x3a2a1c, trim = 0xf2e8d4;
    if (b.kind === 'watertower') {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        B.part(P, 'box', 0x6e5540, sx * 2.4, 4.4, sz * 2.4,
          0.42, 9.2, 0.42, sz * 0.13, 0, -sx * 0.13);
      }
      for (const sz of [-1, 1]) { // X-braces on the leg faces, not through the middle
        B.part(P, 'box', 0x6e5540, 0, 4.6, sz * 2.4, 6.4, 0.28, 0.28, 0, 0, 0.62);
        B.part(P, 'box', 0x6e5540, 0, 4.6, sz * 2.4, 6.4, 0.28, 0.28, 0, 0, -0.62);
        B.part(P, 'box', 0x6e5540, sz * 2.4, 4.6, 0, 0.28, 0.28, 6.4, 0.62, 0, 0);
        B.part(P, 'box', 0x6e5540, sz * 2.4, 4.6, 0, 0.28, 0.28, 6.4, -0.62, 0, 0);
      }
      B.part(P, 'cyl', town.accent, 0, 10.6, 0, 7.4, 4.6, 7.4);
      B.part(P, 'cyl', trim, 0, 8.6, 0, 7.7, 0.5, 7.7);
      B.part(P, 'cyl', trim, 0, 9.9, 0, 7.52, 0.22, 7.52);
      B.part(P, 'cyl', trim, 0, 11.7, 0, 7.52, 0.22, 7.52);
      for (const sz of [-1, 1]) // ladder up the east face to the tank rim
        B.part(P, 'box', dark, 3.82, 4.3, sz * 0.36, 0.1, 8.6, 0.1);
      for (let i = 0; i < 8; i++)
        B.part(P, 'box', dark, 3.82, 0.9 + i * 1.0, 0, 0.08, 0.08, 0.82);
      B.part(P, 'cone', b.roof, 0, 14.1, 0, 8.6, 2.6, 8.6);
      b.chimney = null;
      return;
    }
    // Foundation skirt swallows the slope; walls sit on a 0.25 m plinth.
    B.part(P, 'box', 0x8a7f72, 0, -1.05, 0, w + 0.5, 2.7, d + 0.5);
    B.part(P, 'box', b.wall, 0, 0.25 + h / 2, 0, w, h, d);
    B.part(P, 'box', trim, 0, 0.32, 0, w + 0.24, 0.22, d + 0.24);
    // Corner boards + a low siding band (split around the door on the
    // front) so plain walls read as built, not extruded.
    for (const [cx2, cz2] of [[-w / 2, -d / 2], [w / 2, -d / 2],
        [-w / 2, d / 2], [w / 2, d / 2]]) {
      B.part(P, 'box', trim, cx2, 0.25 + h / 2, cz2, 0.24, h, 0.24);
    }
    const bandM = b.kind === 'barn' || b.kind === 'stable' ? dark : trim;
    for (const sx of [-1, 1]) {
      B.part(P, 'box', bandM, sx * (w / 2 + 0.03), 0.88, 0, 0.06, 0.1, d - 0.2);
      B.part(P, 'box', bandM, sx * (w / 2 + 0.03), h - 0.12, 0, 0.06, 0.1, d - 0.2);
    }
    B.part(P, 'box', bandM, 0, 0.88, -d / 2 - 0.03, w - 0.2, 0.1, 0.06);
    const roofH = 1.7 + b.seed * 1.5;
    const roofStyle = b.kind === 'bank' || b.kind === 'clinic' ? 'flat'
      : b.seed < 0.62 ? 'gable' : 'hip';
    if (roofStyle === 'gable') {
      B.part(P, 'prism', b.roof, 0, 0.25 + h, 0, w + 0.8, roofH, d + 0.9);
      B.part(P, 'box', dark, 0, 0.28 + h + roofH, 0, w + 0.92, 0.18, 0.36);
      for (const sz of [-1, 1]) {
        B.part(P, 'box', dark, 0, 0.3 + h, sz * (d / 2 + 0.42),
          w + 0.86, 0.24, 0.12);
      }
      // Shingle courses following each slope + bargeboards on the
      // gable ends, all seated proud of the prism faces (no coplanar).
      const slopeA = Math.atan2(roofH, (d + 0.9) / 2);
      const slopeL = Math.hypot(roofH, (d + 0.9) / 2);
      for (const sz of [-1, 1]) {
        for (const t of [0.3, 0.55, 0.8]) {
          B.part(P, 'box', dark, 0, 0.31 + h + roofH * t,
            sz * (d / 2 + 0.45) * (1 - t), w + 0.84, 0.07, 0.36,
            sz * slopeA, 0, 0);
        }
        for (const sx of [-1, 1]) {
          B.part(P, 'box', trim, sx * (w / 2 + 0.44),
            0.28 + h + roofH / 2, sz * (d / 4 + 0.22),
            0.1, 0.18, slopeL, sz * slopeA, 0, 0);
        }
      }
    } else if (roofStyle === 'hip') {
      B.part(P, 'cone4', b.roof, 0, 0.25 + h + roofH / 2, 0,
        w + 1.0, roofH + 0.4, d + 1.0);
      B.part(P, 'sph', dark, 0, 0.5 + h + roofH, 0, 0.42, 0.42, 0.42);
      for (const sz of [-1, 1]) {
        B.part(P, 'box', dark, 0, 0.3 + h, sz * (d / 2 + 0.46),
          w + 0.95, 0.24, 0.12);
        B.part(P, 'box', dark, sz * (w / 2 + 0.46), 0.3 + h, 0,
          0.12, 0.24, d + 0.95);
      }
      // Two shingle-course ledges stepping in with the hip slope.
      for (const t of [0.32, 0.62]) {
        const hw2 = 0.51 * (w + 1.0) * (1 - t) + 0.04;
        const hd2 = 0.51 * (d + 1.0) * (1 - t) + 0.04;
        const by = 0.05 + h + (roofH + 0.4) * t;
        for (const sz of [-1, 1]) {
          B.part(P, 'box', dark, 0, by, sz * hd2, hw2 * 2, 0.08, 0.14);
          B.part(P, 'box', dark, sz * hw2, by, 0, 0.14, 0.08, hd2 * 2);
        }
      }
    } else {
      B.part(P, 'box', trim, 0, 0.2 + h, 0, w + 0.4, 0.2, d + 0.4);
      // Rooftop vent stack + cap, clear of the sign face.
      B.part(P, 'cyl', 0x8a7f72, -w * 0.32, 0.95 + h, -d * 0.22, 0.55, 1.1, 0.55);
      B.part(P, 'cone', dark, -w * 0.32, 1.62 + h, -d * 0.22, 0.85, 0.4, 0.85);
      B.part(P, 'box', b.roof, 0, 0.45 + h, 0, w + 0.7, 0.42, d + 0.7);
      B.part(P, 'box', b.wall, 0, 0.85 + h, 0, w * 0.55, 0.5, d * 0.55);
      B.part(P, 'box', b.roof, 0, 1.16 + h, 0, w * 0.62, 0.14, d * 0.62);
    }
    // Door, step, windows (front pair + upper row on tall houses).
    const doorX = (b.seed - 0.5) * w * 0.22;
    b.doorX = doorX;
    if (b.kind === 'stable' || b.kind === 'warehouse' || b.kind === 'barn') {
      B.part(P, 'box', 0x2c1e12, 0, 1.7, d / 2 + 0.04, w * 0.52, 3.1, 0.14);
      for (const fx of [-0.26, -0.13, 0, 0.13, 0.26]) {
        B.part(P, 'box', dark, w * fx, 1.7, d / 2 + 0.12, 0.16, 3.1, 0.1);
      }
      for (const fy of [0.55, 1.7, 2.85]) {
        B.part(P, 'box', dark, 0, fy, d / 2 + 0.13, w * 0.52, 0.2, 0.1);
      }
      B.part(P, 'box', trim, 0, 3.38, d / 2 + 0.08, w * 0.58, 0.26, 0.16);
      const diagA = Math.atan2(3.1, w * 0.52);
      const diagL = Math.hypot(3.1, w * 0.52) - 0.3;
      for (const sd of [-1, 1]) {
        B.part(P, 'box', 0x6e5540, 0, 1.7, d / 2 + 0.17, diagL, 0.2, 0.06,
          0, 0, sd * diagA);
        for (const hy of [0.7, 2.7]) {
          B.part(P, 'box', 0x2e2a24, sd * w * 0.24, hy, d / 2 + 0.18,
            0.5, 0.12, 0.05);
        }
      }
    } else {
      B.part(P, 'box', dark, doorX, 1.32, d / 2 + 0.05, 1.15, 2.35, 0.14);
      B.part(P, 'box', town.accent, doorX, 2.62, d / 2 + 0.06, 1.5, 0.24, 0.16);
      for (const sx of [-1, 1]) {
        B.part(P, 'box', trim, doorX + sx * 0.64, 1.32, d / 2 + 0.06,
          0.15, 2.42, 0.17);
      }
      B.part(P, 'box', dark, doorX, 1.32, d / 2 + 0.13, 0.07, 2.2, 0.05);
      B.part(P, 'sph', 0xf4c44e, doorX + 0.38, 1.25, d / 2 + 0.17,
        0.15, 0.15, 0.15);
      B.part(P, 'box', 0x9a8d7a, doorX, 0.14, d / 2 + 0.55, 1.9, 0.28, 1.1);
      for (const py of [1.92, 0.92]) { // raised door panels + kick plate
        B.part(P, 'box', trim, doorX, py, d / 2 + 0.135, 0.8, 0.78, 0.04);
        B.part(P, 'box', 0x4c3826, doorX, py, d / 2 + 0.15, 0.62, 0.6, 0.03);
      }
      B.part(P, 'box', 0xc9a24e, doorX, 0.32, d / 2 + 0.14, 1.0, 0.16, 0.04);
      // Lantern centred over the door, bracket seated on the wall.
      B.part(P, 'box', dark, doorX, 2.92, d / 2 + 0.14, 0.07, 0.07, 0.34);
      B.part(P, 'cone', dark, doorX, 2.94, d / 2 + 0.3, 0.42, 0.24, 0.42);
      W.part(P, 'sph', 0xffd9a0, doorX, 2.78, d / 2 + 0.3, 0.24, 0.28, 0.24);
    }
    const winY = Math.min(2.1, h - 0.9);
    const framedWindow = (cx, cy, cz, ww, wh, ry) => {
      W.part(P, 'plane', 0xffd9a0, cx, cy, cz, ww, wh, 1, 0, ry, 0);
      const fx = Math.sin(ry), fz = Math.cos(ry); // outward normal
      const ox = cx + fx * 0.015, oz = cz + fz * 0.015;
      B.part(P, 'box', trim, ox, cy + wh / 2 + 0.07, oz,
        ww + 0.26, 0.15, 0.12, 0, ry, 0);
      B.part(P, 'box', trim, ox, cy - wh / 2 - 0.07, oz,
        ww + 0.3, 0.14, 0.18, 0, ry, 0);
      for (const sd of [-1, 1]) {
        B.part(P, 'box', trim,
          ox + Math.cos(ry) * sd * (ww / 2 + 0.06), cy,
          oz - Math.sin(ry) * sd * (ww / 2 + 0.06),
          0.13, wh + 0.14, 0.12, 0, ry, 0);
      }
      B.part(P, 'box', dark, ox + fx * 0.02, cy, oz + fz * 0.02,
        0.07, wh, 0.05, 0, ry, 0);
      B.part(P, 'box', dark, ox + fx * 0.02, cy, oz + fz * 0.02,
        ww, 0.07, 0.05, 0, ry, 0);
    };
    for (const sx of [-1, 1]) {
      framedWindow(sx * w * 0.32, winY, d / 2 + 0.04, 1.0, 1.25, 0);
      // Flower box hung under the sill, blooms seated in the trough.
      B.part(P, 'box', dark, sx * w * 0.32, winY - 0.88, d / 2 + 0.16,
        1.24, 0.2, 0.26);
      for (const fx of [-0.38, 0, 0.38]) {
        B.part(P, 'sph', fx === 0 ? town.accent : 0x5d8a3a,
          sx * w * 0.32 + fx, winY - 0.74, d / 2 + 0.16, 0.3, 0.24, 0.26);
      }
      if (h > 5.2 && (!b.sign || h > 6.5)) {
        framedWindow(sx * w * 0.3, b.sign ? h - 1.45 : h - 1.15,
          d / 2 + 0.04, 0.92, 1.08, 0);
      }
    }
    framedWindow(w / 2 + 0.04, winY, 0, 0.98, 1.2, Math.PI / 2);
    framedWindow(-w / 2 - 0.04, winY, 0, 0.98, 1.2, -Math.PI / 2);
    // Shop / civic awning: slanted stripes in town accent + cream.
    const awning = b.kind === 'shop' || b.kind === 'bakery' ||
      b.kind === 'post' || b.kind === 'workshop';
    if (awning) {
      const aw = Math.min(w * 0.86, 7.5);
      for (let i = 0; i < 6; i++) {
        B.part(P, 'box', i % 2 ? trim : town.accent,
          -aw / 2 + (i + 0.5) * (aw / 6), 3.15, d / 2 + 0.85,
          aw / 6 + 0.02, 0.09, 1.9, 0.42, 0, 0);
      }
      for (const sx of [-1, 1]) {
        B.part(P, 'cyl', dark, sx * aw * 0.46, 1.42, d / 2 + 1.55,
          0.14, 2.85, 0.14);
        const brk = B.part(P, 'box', dark, sx * aw * 0.46, 2.98, d / 2 + 0.82,
          0.08, 0.08, 1.6, -0.42, 0, 0);
        void brk;
      }
      // Crossbar tying the post tops + valance on the awning lip.
      B.part(P, 'box', dark, 0, 2.82, d / 2 + 1.55, aw * 0.94, 0.13, 0.13);
      B.part(P, 'box', town.accent, 0, 2.58, d / 2 + 1.74, aw, 0.3, 0.06);
      B.part(P, 'box', trim, 0, 2.42, d / 2 + 1.74, aw, 0.07, 0.07);
    }
    // Porch on some houses.
    if (b.kind === 'house' && b.seed > 0.55) {
      B.part(P, 'box', b.roof, doorX, 3.05, d / 2 + 0.8, 3.2, 0.14, 1.9,
        0.3, 0, 0);
      B.part(P, 'box', dark, doorX, 2.74, d / 2 + 1.68, 3.24, 0.2, 0.1);
      for (const sx of [-1, 1]) {
        B.part(P, 'cyl', dark, doorX + sx * 1.4, 1.42, d / 2 + 1.5,
          0.16, 2.85, 0.16);
      }
      // Deck planks, entry step, side rails and the beam the posts carry.
      B.part(P, 'box', 0x8a6a48, doorX, 0.33, d / 2 + 0.95, 3.4, 0.18, 1.95);
      for (const pz of [0.35, 0.95, 1.55]) {
        B.part(P, 'box', dark, doorX, 0.43, d / 2 + pz, 3.3, 0.03, 0.06);
      }
      B.part(P, 'box', 0x9a8d7a, doorX, 0.15, d / 2 + 2.1, 1.9, 0.3, 0.55);
      B.part(P, 'box', dark, doorX, 2.68, d / 2 + 1.5, 3.0, 0.15, 0.15);
      for (const sx of [-1, 1]) {
        B.part(P, 'box', dark, doorX + sx * 1.58, 1.08, d / 2 + 0.95,
          0.09, 0.09, 1.8);
        for (const pz of [0.3, 0.95, 1.6]) {
          B.part(P, 'box', dark, doorX + sx * 1.58, 0.74, d / 2 + pz,
            0.07, 0.62, 0.07);
        }
      }
    }
    // Kind dressing.
    if (b.kind === 'clinic') { // rooftop cross, clear of the sign
      B.part(P, 'box', 0xc0392b, 0, h + 0.52, d / 2 + 0.42, 0.3, 0.95, 0.12);
      B.part(P, 'box', 0xc0392b, 0, h + 0.58, d / 2 + 0.42, 0.95, 0.3, 0.12);
      B.part(P, 'box', dark, 0, h + 0.45, d / 2 + 0.2, 0.16, 0.16, 0.45);
    } else if (b.kind === 'bank') { // flat portico roof seated on the wall
      for (const sx of [-0.36, 0, 0.36]) {
        B.part(P, 'cyl', trim, sx * w, 1.5, d / 2 + 1.15, 0.55, 2.9, 0.55);
        B.part(P, 'box', trim, sx * w, 2.98, d / 2 + 1.15, 0.72, 0.18, 0.72);
        B.part(P, 'box', trim, sx * w, 0.16, d / 2 + 1.15, 0.72, 0.32, 0.72);
      }
      B.part(P, 'box', trim, 0, 3.12, d / 2 + 1.0, w * 0.95, 0.24, 2.1);
      B.part(P, 'box', b.roof, 0, 3.28, d / 2 + 1.0, w * 0.98, 0.12, 2.2);
    } else if (b.kind === 'school') {
      B.part(P, 'box', b.wall, 0, h + roofH + 0.5, 0, 1.5, 1.7, 1.5);
      B.part(P, 'cone4', b.roof, 0, h + roofH + 1.9, 0, 2.1, 1.3, 2.1);
      B.part(P, 'box', dark, 0, h + roofH + 0.58, 0.76, 0.82, 1.02, 0.08);
      B.part(P, 'sph', 0xf4c44e, 0, h + roofH + 0.55, 0.88, 0.55, 0.65, 0.3);
    } else if (b.kind === 'sheriff') {
      B.part(P, 'box', 0xf4c44e, w * 0.36, 3.32, d / 2 + 0.09,
        0.72, 0.72, 0.12, 0, 0, Math.PI / 4);
    } else if (b.kind === 'hall') {
      B.part(P, 'cyl', 0x9a8d7a, w * 0.42, 0.22, d / 2 + 2.2, 0.7, 0.45, 0.7);
      B.part(P, 'cyl', dark, w * 0.42, 3.6, d / 2 + 2.2, 0.16, 7.2, 0.16);
      B.part(P, 'sph', 0xf4c44e, w * 0.42, 7.32, d / 2 + 2.2, 0.3, 0.3, 0.3);
      B.part(P, 'box', town.accent, w * 0.42 + 0.85, 6.6, d / 2 + 2.2,
        1.7, 0.95, 0.06);
    } else if (b.kind === 'stable') {
      for (let i = -2; i <= 2; i++) {
        B.part(P, 'box', 0x8a6a48, i * 1.9, 0.65, d / 2 + 4.6,
          0.16, 1.3, 0.16);
        B.part(P, 'box', 0x6e5540, i * 1.9, 1.34, d / 2 + 4.6,
          0.24, 0.09, 0.24);
      }
      B.part(P, 'box', 0x8a6a48, 0, 1.05, d / 2 + 4.6, 7.85, 0.14, 0.14);
      B.part(P, 'box', 0x8a6a48, 0, 0.55, d / 2 + 4.6, 7.85, 0.14, 0.14);
      for (const sx of [-1, 1]) { // side returns tie the fence to the stable
        B.part(P, 'box', 0x8a6a48, sx * 3.8, 1.05, d / 2 + 2.3,
          0.14, 0.14, 4.6);
        B.part(P, 'box', 0x8a6a48, sx * 3.8, 0.55, d / 2 + 2.3,
          0.14, 0.14, 4.6);
        B.part(P, 'box', 0x8a6a48, sx * 3.8, 0.65, d / 2 + 2.3,
          0.16, 1.3, 0.16);
      }
    }
    // Chimney on many homes/workshops; smoke anchors recorded.
    b.chimney = null;
    if ((b.kind === 'house' || b.kind === 'workshop' || b.kind === 'bakery') &&
        b.seed > 0.35) {
      const cxp = w * 0.3, czp = -d * 0.18;
      const topY = 0.25 + h + roofH * 0.75;
      B.part(P, 'box', 0x9a5a48, cxp, topY - 0.35, czp, 0.85, 2.6, 0.85);
      B.part(P, 'box', 0x7a4636, cxp, topY + 1.02, czp, 1.08, 0.24, 1.08);
      B.part(P, 'box', 0x2c2118, cxp, topY + 1.2, czp, 0.52, 0.18, 0.52);
      const wp = new THREE.Vector3(cxp, topY + 1.36, czp).applyMatrix4(P);
      b.chimney = { x: wp.x, y: wp.y, z: wp.z };
    }
    void rng;
  }

  // -------------------------------------------------------------- props
  function stall(batch, x, z, ry, accent, rng) {
    const y = heightAt(x, z);
    const P = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
      new THREE.Vector3(1, 1, 1));
    batch.part(P, 'box', 0x8a6a48, 0, 0.55, 0, 3.4, 1.1, 1.7);
    batch.part(P, 'box', 0xa87f56, 0, 1.16, 0, 3.7, 0.14, 2.0);
    for (const sx of [-1, 1]) { // rear posts taller: canopy falls to the front
      batch.part(P, 'cyl', 0x5d4630, sx * 1.65, 1.52, 0.9, 0.13, 3.05, 0.13);
      batch.part(P, 'cyl', 0x5d4630, sx * 1.65, 1.78, -0.9, 0.13, 3.55, 0.13);
    }
    for (let i = 0; i < 6; i++) { // striped awning
      batch.part(P, 'box', i % 2 ? 0xf6ead2 : accent,
        -1.95 + (i + 0.5) * 0.65, 3.3, 0, 0.67, 0.09, 2.7, 0.24, 0, 0);
    }
    batch.part(P, 'box', accent, 0, 2.86, 1.34, 3.95, 0.3, 0.08);
    batch.part(P, 'box', 0xf6ead2, 0, 2.68, 1.34, 3.95, 0.07, 0.09);
    batch.part(P, 'box', 0x5d4630, 0, 3.64, -1.26, 3.95, 0.1, 0.12);
    for (const py of [0.32, 0.62, 0.92]) { // counter front planks
      batch.part(P, 'box', py === 0.62 ? 0x9a7a56 : 0x7d5f3d, 0, py, 0.87,
        3.3, 0.24, 0.05);
    }
    for (const sx of [-1, 1]) { // canopy side braces, post to awning
      batch.part(P, 'box', 0x5d4630, sx * 1.65, 2.85, 0.45, 0.08, 0.08, 1.5,
        0.62, 0, 0);
      batch.part(P, 'cyl', 0x3a2a1c, sx * 1.8, 2.62, 1.3, 0.04, 0.3, 0.04);
      batch.part(P, 'sph', 0xffd9a0, sx * 1.8, 2.42, 1.3, 0.22, 0.26, 0.22);
    }
    const goods = [0xd94a3a, 0xf4c44e, 0x6ec95d, 0xe88ab0, 0x3d9ec9,
      0xf0e6d2];
    for (let i = 0; i < 5; i++) {
      batch.part(P, 'box', goods[Math.floor(rng() * goods.length)],
        -1.35 + i * 0.68, 1.45, (rng() - 0.5) * 0.8, 0.55, 0.42, 0.55,
        0, rng() * 0.6, 0);
    }
    for (let i = 0; i < 3; i++) { // produce trays with round goods
      const tx = -1.15 + i * 1.15;
      batch.part(P, 'box', 0x6e5540, tx, 1.3, 0.62, 1.0, 0.14, 0.55);
      for (const fx of [-0.28, 0.05, 0.34]) {
        batch.part(P, 'sph', goods[(i + (fx > 0 ? 2 : 0)) % goods.length],
          tx + fx, 1.48, 0.62, 0.3, 0.28, 0.3);
      }
    }
    batch.part(P, 'cyl', 0x9a6a42, 2.38, 0.45, 0.5, 0.85, 0.9, 0.85);
    batch.part(P, 'cyl', 0xa87f56, 2.38, 0.92, 0.5, 0.8, 0.06, 0.8);
    batch.part(P, 'cyl', 0x3a2a1c, 2.38, 0.72, 0.5, 0.89, 0.08, 0.89);
    batch.part(P, 'cyl', 0x3a2a1c, 2.38, 0.2, 0.5, 0.89, 0.08, 0.89);
    batch.part(P, 'box', 0xb08a5a, -2.3, 0.4, 0.75, 0.8, 0.8, 0.8, 0, 0.3, 0);
    return { x, z, ry, front: { x: x + Math.sin(ry) * 2.6,
      z: z + Math.cos(ry) * 2.6 } };
  }

  function pickup(batch, x, z, ry, color) {
    const y = heightAt(x, z);
    const P = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
      new THREE.Vector3(1, 1, 1));
    batch.part(P, 'box', color, 0, 0.78, -0.4, 1.9, 0.72, 4.6); // bed/body
    batch.part(P, 'box', color, 0, 1.42, 0.95, 1.8, 0.85, 1.7); // cab
    batch.part(P, 'box', 0x22384e, 0, 1.52, 1.06, 1.84, 0.5, 1.56); // glass
    batch.part(P, 'box', color, 0, 1.89, 0.95, 1.88, 0.12, 1.78); // cab roof
    batch.part(P, 'box', 0x4a3a2a, 0, 1.06, -1.55, 1.66, 0.3, 1.9); // load
    for (const rz of [-2.2, -1.55, -0.9]) { // bed floor ribs under the load
      batch.part(P, 'box', 0x3a2a1c, 0, 1.22, rz, 1.6, 0.05, 0.12);
    }
    for (const sx of [-1, 1]) { // cab pillars, door seam/handle, mirrors
      batch.part(P, 'box', color, sx * 0.87, 1.52, 1.8, 0.12, 0.58, 0.1);
      batch.part(P, 'box', color, sx * 0.87, 1.52, 0.32, 0.12, 0.58, 0.1);
      batch.part(P, 'box', 0x2e2a24, sx * 0.96, 1.05, 0.42, 0.03, 0.85, 0.05);
      batch.part(P, 'box', 0x2e2a24, sx * 0.97, 1.22, 0.62, 0.04, 0.06, 0.3);
      batch.part(P, 'box', 0x2e2a24, sx * 1.02, 1.62, 1.72, 0.22, 0.05, 0.05);
      batch.part(P, 'box', 0x22384e, sx * 1.14, 1.58, 1.72, 0.05, 0.3, 0.2);
      batch.part(P, 'box', 0x2e2a24, sx * 0.98, 0.38, 0.95, 0.16, 0.1, 1.1);
    }
    for (const sx of [-1, 1]) { // bed rails + headlights
      batch.part(P, 'box', 0x3a2a1c, sx * 0.88, 1.24, -1.55, 0.12, 0.3, 2.25);
      batch.part(P, 'box', 0xffe2b0, sx * 0.62, 0.92, 1.92, 0.36, 0.24, 0.09);
      batch.part(P, 'box', 0xb03a2e, sx * 0.68, 0.88, -2.72, 0.34, 0.2, 0.08);
    }
    batch.part(P, 'box', 0x3a2a1c, 0, 1.24, -2.64, 1.88, 0.3, 0.12); // tailgate
    batch.part(P, 'box', 0x2e2a24, 0, 0.72, 1.93, 0.8, 0.34, 0.1); // grille
    batch.part(P, 'box', 0x2e2a24, 0, 0.42, 1.98, 1.95, 0.26, 0.2); // bumpers
    batch.part(P, 'box', 0x2e2a24, 0, 0.42, -2.8, 1.95, 0.26, 0.2);
    for (const [sx, sz] of [[-1, 1.45], [1, 1.45], [-1, -1.45], [1, -1.45]]) {
      // unit cylinder: diameter on local x/z, thickness on local y
      batch.part(P, 'cyl', 0x1e1c1a, sx * 0.95, 0.42, sz, 0.84, 0.34, 0.84,
        0, 0, Math.PI / 2);
      batch.part(P, 'cyl', 0xb9c4d4, sx * 0.97, 0.42, sz, 0.38, 0.38, 0.38,
        0, 0, Math.PI / 2);
      // Arch trim ring seated on the body side, mudflap behind rears.
      batch.part(P, 'ring', 0x2e2a24, sx * 0.96, 0.46, sz, 1.02, 1.02, 1,
        0, Math.PI / 2, 0);
      if (sz < 0) {
        batch.part(P, 'box', 0x1e1c1a, sx * 0.95, 0.3, sz - 0.52,
          0.3, 0.55, 0.06);
      }
    }
  }

  function cart(batch, x, z, ry, rng) {
    const y = heightAt(x, z);
    const P = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
      new THREE.Vector3(1, 1, 1));
    batch.part(P, 'box', 0x8a6a48, 0, 0.95, 0, 1.9, 0.55, 3.0);
    batch.part(P, 'box', 0xa87f56, -0.98, 1.3, 0, 0.12, 0.75, 3.0);
    batch.part(P, 'box', 0xa87f56, 0.98, 1.3, 0, 0.12, 0.75, 3.0);
    batch.part(P, 'box', 0xa87f56, 0, 1.3, -1.46, 1.95, 0.75, 0.12);
    for (const sx of [-1, 1]) {
      // Spoked wheel: rim ring + three crossed spokes + hub, tyre
      // bottom resting on the ground (centre 0.74, outer radius 0.75).
      batch.part(P, 'ring', 0x5d4630, sx * 1.05, 0.74, -0.5,
        1.5, 1.5, 1, 0, Math.PI / 2, 0);
      for (const sa of [0, Math.PI / 3, 2 * Math.PI / 3]) {
        batch.part(P, 'box', 0x8a6a48, sx * 1.05, 0.74, -0.5,
          0.09, 1.36, 0.09, sa, 0, 0);
      }
      batch.part(P, 'cyl', 0x3a2a1c, sx * 1.05, 0.74, -0.5,
        0.36, 0.24, 0.36, 0, 0, Math.PI / 2);
      batch.part(P, 'box', 0x6e5540, sx * 0.55, 0.62, 2.3,
        0.12, 0.12, 1.9, 0.35, 0, 0);
      batch.part(P, 'box', 0x5d4630, sx * 0.72, 0.34, 1.32,
        0.12, 0.68, 0.12); // parked stand legs under the bed front
    }
    batch.part(P, 'box', 0x6e5540, 0, 0.32, 3.12, 1.24, 0.1, 0.1);
    const load = rng() < 0.5 ? 0xe3c878 : 0x9a7a52;
    batch.part(P, 'box', load, 0, 1.5, -0.3, 1.6, 0.65, 2.2, 0, 0.08, 0);
    batch.part(P, 'box', 0xb08a5a, 0.3, 2.05, 0.35, 0.8, 0.55, 0.8, 0, 0.4, 0);
  }

  function buildTown(def, index) {
    const rng = mulberry(1234 + index * 7919);
    const town = { ...def, group: new THREE.Group(), npcs: [],
      npcCount: def.npcs,
      sx: def.square ? def.square[0] : def.cx,
      sz: def.square ? def.square[1] : def.cz,
      stalls: [], chimneys: [], banners: null, marketMesh: null,
      optional: null, optional2: null };
    town.group.name = `dense-${def.id}`;
    const buildings = placeBuildings(def, index, rng);
    town.buildings = buildings;

    const bBatch = new Batch();   // buildings (cast shadows)
    const wBatch = new Batch();   // lit windows
    const pBatch = new Batch();   // always-on props
    const oBatch = new Batch();   // density-optional props
    const o2Batch = new Batch();  // high-density extras
    const mBatch = new Batch();   // market-day extra stalls
    const fBatch = new Batch();   // festival banners
    const lBatch = new Batch();   // lamp heads (emissive)
    const sBatch = new Batch();   // streets

    for (const b of buildings) {
      buildBuilding(def, b, bBatch, wBatch, rng);
      if (b.chimney) town.chimneys.push(b.chimney);
      if (b.sign) {
        signCount++;
        const tex = signTexture(b.sign, def.accent);
        const mat = tex
          ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })
          : new THREE.MeshStandardMaterial({ color: 0xf6ead2 });
        const tower = b.kind === 'watertower';
        const sw = tower ? 3.6 : Math.min(4.2, b.w * 0.7);
        const sh = sw * 112 / 512;
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), mat);
        const fx = Math.sin(b.ry), fz = Math.cos(b.ry);
        const raised = ['bakery', 'post', 'workshop', 'bank'].includes(b.kind);
        const lift = tower ? 10.6 : raised ? 3.98 : 3.34;
        const out = tower ? 3.78 : b.d / 2 + 0.115;
        const signX = b.kind === 'sheriff' ? -0.95 : 0; // clear of the star
        if (tower) { // brackets from tank wall to the flat board
          for (const bx of [-1.2, 1.2]) {
            bBatch.part(b.matrix, 'box', 0x3a2a1c, bx, 10.6, 3.5,
              0.13, 0.13, 0.75);
          }
        } else { // backing board seated on the facade, face proud of it
          bBatch.part(b.matrix, 'box', 0x3a2a1c, signX, lift, b.d / 2 + 0.05,
            sw + 0.2, sh + 0.2, 0.1);
        }
        sign.position.set(
          b.x + fx * out + Math.cos(b.ry) * signX,
          b.y + lift,
          b.z + fz * out - Math.sin(b.ry) * signX);
        sign.rotation.y = b.ry;
        sign.castShadow = false;
        town.group.add(sign);
      }
    }

    const clearOfBuildings = (x, z, r) =>
      buildings.every((b) => dist2(x, z, b.x, b.z) > r) &&
      def.keepClear.every(([kx, kz, kr]) => dist2(x, z, kx, kz) > kr * 0.72) &&
      dist2(x, z, def.board[0], def.board[1]) > 8 &&
      dist2(x, z, def.house[0], def.house[1]) > 10 &&
      !inRect(x, z, CORRAL) && !inRect(x, z, DOCK);

    // Streets: two ring roads + four radial lanes, terrain-hugging.
    for (const [radius, width] of [[46, 5.5], [70, 5]]) {
      const segs = 56;
      for (let i = 0; i < segs; i++) {
        const a1 = (i / segs) * Math.PI * 2;
        const a2 = ((i + 1) / segs) * Math.PI * 2;
        const mx = def.cx + Math.cos((a1 + a2) / 2) * radius;
        const mz = def.cz + Math.sin((a1 + a2) / 2) * radius;
        if (inRect(mx, mz, CORRAL) || inRect(mx, mz, DOCK)) continue;
        if (def.keepClear.some(([kx, kz]) => dist2(mx, mz, kx, kz) < 8.5)) continue; // road breaks around pre-existing core buildings
        const shade = i % 2 ? def.street : 0xbfae90;
        sBatch.quad(
          def.cx + Math.cos(a1) * (radius - width / 2),
          def.cz + Math.sin(a1) * (radius - width / 2),
          def.cx + Math.cos(a2) * (radius - width / 2),
          def.cz + Math.sin(a2) * (radius - width / 2),
          def.cx + Math.cos(a2) * (radius + width / 2),
          def.cz + Math.sin(a2) * (radius + width / 2),
          def.cx + Math.cos(a1) * (radius + width / 2),
          def.cz + Math.sin(a1) * (radius + width / 2), 0.1, shade);
      }
    }
    for (let lane = 0; lane < 4; lane++) {
      const a = laneAngle(index, lane);
      const dx = Math.cos(a), dz = Math.sin(a);
      const px = -dz, pz = dx;
      for (let r = 32; r < 88; r += 7) {
        const mx = def.cx + dx * (r + 3.5), mz = def.cz + dz * (r + 3.5);
        if (inRect(mx, mz, CORRAL) || inRect(mx, mz, DOCK)) continue;
        if (def.keepClear.some(([kx, kz]) => dist2(mx, mz, kx, kz) < 8.5)) continue; // road breaks around pre-existing core buildings
        sBatch.quad(
          def.cx + dx * r + px * 2.2, def.cz + dz * r + pz * 2.2,
          def.cx + dx * (r + 7) + px * 2.2, def.cz + dz * (r + 7) + pz * 2.2,
          def.cx + dx * (r + 7) - px * 2.2, def.cz + dz * (r + 7) - pz * 2.2,
          def.cx + dx * r - px * 2.2, def.cz + dz * r - pz * 2.2,
          0.1, def.street);
      }
    }

    // Lamps around the ring roads and square.
    let lampsPlaced = 0;
    for (let i = 0; i < def.lamps * 3 && lampsPlaced < def.lamps; i++) {
      const a = (i / (def.lamps * 3)) * Math.PI * 2 + rng() * 0.2;
      const r = i % 2 ? 50.5 : 30;
      const lx = r < 40 ? town.sx : def.cx;
      const lz = r < 40 ? town.sz : def.cz;
      const x = lx + Math.cos(a) * r, z = lz + Math.sin(a) * r;
      if (!clearOfBuildings(x, z, 6.5)) continue;
      const y = heightAt(x, z);
      pBatch.part(null, 'cyl', 0x3d3428, x, y + 1.9, z, 0.2, 3.8, 0.2);
      pBatch.part(null, 'cyl', 0x2e2a24, x, y + 0.18, z, 0.62, 0.36, 0.62);
      pBatch.part(null, 'cyl', 0x2e2a24, x, y + 3.52, z, 0.34, 0.16, 0.34);
      pBatch.part(null, 'cone', 0x2e2a24, x, y + 4.15, z, 1.0, 0.55, 1.0);
      pBatch.part(null, 'sph', 0x2e2a24, x, y + 4.5, z, 0.2, 0.2, 0.2);
      for (const [ox, oz] of [[-0.24, 0], [0.24, 0], [0, -0.24], [0, 0.24]]) {
        pBatch.part(null, 'box', 0x2e2a24, x + ox, y + 3.78, z + oz,
          0.05, 0.52, 0.05);
      }
      lBatch.part(null, 'sph', 0xffe2b0, x, y + 3.78, z, 0.52, 0.52, 0.52);
      lampsPlaced++;
    }

    // Market stalls around the square; half are market-day extras.
    let stallsPlaced = 0;
    for (let i = 0; i < 90 && stallsPlaced < def.stalls; i++) {
      const a = (i / 90) * Math.PI * 2 + rng() * 0.12;
      const r = 27 + (stallsPlaced % 2) * 6 + rng() * 2;
      const x = town.sx + Math.cos(a) * r, z = town.sz + Math.sin(a) * r;
      if (!clearOfBuildings(x, z, 9)) continue;
      if (def.id === 'meridian' && dist2(x, z, 136, 86) < 8) continue;
      const ry = Math.atan2(town.sx - x, town.sz - z);
      const extra = stallsPlaced >= Math.ceil(def.stalls / 2);
      const s = stall(extra ? mBatch : pBatch, x, z, ry, def.accent, rng);
      s.extra = extra;
      town.stalls.push(s);
      stallsPlaced++;
    }

    // Plaza paving: concentric cobble rings + radial paths so the square
    // reads as a worked market floor, not bare dirt (polish 2026-12-25).
    for (const [rIn, rOut, shade] of [[9, 13.5, 0xcbb691], [13.5, 18, 0xbfae90], [18, 23, 0xcbb691], [23, 28.5, 0xb3a184]]) {
      const segs = 44;
      for (let i = 0; i < segs; i++) {
        const a1 = (i / segs) * Math.PI * 2, a2 = ((i + 1) / segs) * Math.PI * 2;
        sBatch.quad(
          town.sx + Math.cos(a1) * rIn, town.sz + Math.sin(a1) * rIn,
          town.sx + Math.cos(a2) * rIn, town.sz + Math.sin(a2) * rIn,
          town.sx + Math.cos(a2) * rOut, town.sz + Math.sin(a2) * rOut,
          town.sx + Math.cos(a1) * rOut, town.sz + Math.sin(a1) * rOut,
          0.07, i % 2 ? shade : 0xa89478);
      }
    }
    // Crates, sacks and flower pots dressing each stall front.
    for (const st of town.stalls) {
      const fx = Math.sin(st.ry || 0), fz = Math.cos(st.ry || 0);
      const rx2 = Math.cos(st.ry || 0), rz2 = -Math.sin(st.ry || 0);
      const gy = heightAt(st.x, st.z);
      pBatch.part(null, 'box', 0xb08a5a, st.x + fx * 2.6 + rx2 * 1.9, gy + 0.42, st.z + fz * 2.6 + rz2 * 1.9, 0.85, 0.85, 0.85, 0, (st.ry || 0) + 0.3, 0);
      pBatch.part(null, 'box', 0x9a7a52, st.x + fx * 2.6 + rx2 * 1.85, gy + 1.18, st.z + fz * 2.6 + rz2 * 1.85, 0.68, 0.68, 0.68, 0, (st.ry || 0) - 0.2, 0);
      pBatch.part(null, 'sph', 0xd9c49a, st.x + fx * 2.7 - rx2 * 1.9, gy + 0.38, st.z + fz * 2.7 - rz2 * 1.9, 0.95, 0.76, 0.95);
      pBatch.part(null, 'cyl', 0xa8552e, st.x + fx * 2.5 - rx2 * 2.9, gy + 0.3, st.z + fz * 2.5 - rz2 * 2.9, 0.55, 0.6, 0.55);
      pBatch.part(null, 'sph', 0x5d8a3a, st.x + fx * 2.5 - rx2 * 2.9, gy + 0.78, st.z + fz * 2.5 - rz2 * 2.9, 0.72, 0.55, 0.72);
      pBatch.part(null, 'sph', 0xe88ab0, st.x + fx * 2.5 - rx2 * 2.75, gy + 0.95, st.z + fz * 2.5 - rz2 * 2.75, 0.3, 0.3, 0.3);
    }

    // Wells near the square.
    for (let i = 0, done = 0; i < 24 && done < 2; i++) {
      const a = rng() * Math.PI * 2, r = 19 + rng() * 7;
      const x = town.sx + Math.cos(a) * r, z = town.sz + Math.sin(a) * r;
      if (!clearOfBuildings(x, z, 8)) continue;
      const y = heightAt(x, z);
      const P = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)),
        new THREE.Vector3(1, 1, 1));
      pBatch.part(P, 'cyl', 0x9a8d7a, 0, 0.55, 0, 2.5, 1.1, 2.5);
      pBatch.part(P, 'cyl', 0x2e5a6e, 0, 1.02, 0, 2.0, 0.16, 2.0);
      for (const sx of [-1, 1]) {
        pBatch.part(P, 'box', 0x6e5540, sx * 1.15, 1.5, 0, 0.2, 3.0, 0.2);
      }
      pBatch.part(P, 'prism', def.roofs[0], 0, 2.95, 0, 3.1, 1.0, 2.7);
      pBatch.part(P, 'box', 0x5d4630, 0, 3.98, 0, 3.2, 0.16, 0.34);
      pBatch.part(P, 'cyl', 0x8a6a42, 0, 2.68, 0, 0.17, 2.5, 0.17,
        0, 0, Math.PI / 2);
      pBatch.part(P, 'cyl', 0x3a2a1c, 0, 2.36, 0, 0.06, 0.55, 0.06);
      pBatch.part(P, 'cyl', 0x7d7264, 0, 1.14, 0, 2.62, 0.18, 2.62);
      for (const sz of [-1, 1]) {
        pBatch.part(P, 'box', 0x5d4630, 0, 3.02, sz * 1.36, 3.16, 0.18, 0.1);
      }
      pBatch.part(P, 'box', 0x5d4630, 1.32, 2.5, 0, 0.08, 0.5, 0.08);
      pBatch.part(P, 'box', 0x5d4630, 1.45, 2.28, 0, 0.34, 0.08, 0.08);
      pBatch.part(P, 'cyl', 0x8a6a42, 0, 1.82, 0, 0.58, 0.6, 0.58);
      pBatch.part(P, 'cyl', 0x3a2a1c, 0, 2.1, 0, 0.64, 0.09, 0.64);
      done++;
    }

    // Parked pickups and carts along the outer ring.
    const vehicleColors = [0x8a3a2e, 0x3d5a73, 0xd9d2c2, 0x4a6b4a, 0xc98a2a];
    let vehicles = 0;
    for (let i = 0; i < 60 && vehicles < 6; i++) {
      const a = rng() * Math.PI * 2, r = 52 + rng() * 30;
      const x = def.cx + Math.cos(a) * r, z = def.cz + Math.sin(a) * r;
      if (!clearOfBuildings(x, z, 8.5)) continue;
      const tangent = Math.atan2(Math.cos(a), -Math.sin(a));
      if (vehicles % 2 === 0) {
        pickup(pBatch, x, z, tangent,
          vehicleColors[Math.floor(rng() * vehicleColors.length)]);
      } else {
        cart(pBatch, x, z, tangent + (rng() - 0.5) * 0.5, rng);
      }
      vehicles++;
    }
    town.cartPoint = town.stalls.length
      ? { x: town.stalls[0].x + 5, z: town.stalls[0].z + 4 }
      : { x: def.cx + 20, z: def.cz + 20 };

    // Per-house dressing: fences, garden rows, laundry, crates/barrels.
    buildings.forEach((b, bi) => {
      const P = b.matrix;
      const roll = rng();
      if (b.kind === 'house' && roll < 0.5) { // front fence, gap at the door
        const batch = bi % 3 === 0 ? oBatch : pBatch;
        const gx = b.doorX || 0;
        for (const side of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            batch.part(P, 'box', 0x9a7a56,
              gx + side * (1.6 + i * 1.7), 0.5, b.d / 2 + 3.4, 0.14, 1.0, 0.14);
            batch.part(P, 'box', 0x6e5540,
              gx + side * (1.6 + i * 1.7), 1.04, b.d / 2 + 3.4, 0.22, 0.09, 0.22);
          }
          batch.part(P, 'box', 0xa87f56, gx + side * 3.3, 0.78, b.d / 2 + 3.4,
            3.6, 0.12, 0.1);
          batch.part(P, 'box', 0xa87f56, gx + side * 3.3, 0.42, b.d / 2 + 3.4,
            3.6, 0.12, 0.1);
          batch.part(P, 'box', 0x8a6a48, gx + side * 3.3, 0.6, b.d / 2 + 3.34,
            3.5, 0.1, 0.06, 0, 0, side * 0.11);
        }
      }
      if ((b.kind === 'house' || b.kind === 'barn') && rng() < 0.45) {
        const batch = bi % 2 ? o2Batch : pBatch; // garden rows at the side
        const gx = b.w / 2 + 2.6;
        batch.part(P, 'box', 0x5d4630, gx, 0.12, 0, 3.6, 0.24, b.d * 0.8);
        for (let i = 0; i < 4; i++) {
          batch.part(P, 'box', i % 2 ? 0x5d8a3a : 0x7aa84a,
            gx - 1.3 + i * 0.87, 0.42, 0, 0.5, 0.4, b.d * 0.72);
        }
      }
      if (b.kind === 'house' && rng() < 0.34) { // laundry line
        const batch = bi % 2 ? oBatch : o2Batch;
        const lx = -b.w / 2 - 2.2;
        for (const sz of [-1, 1]) {
          batch.part(P, 'cyl', 0x6e5540, lx, 1.25, sz * 2.1, 0.13, 2.5, 0.13);
        }
        batch.part(P, 'box', 0xe8e2d4, lx, 2.42, 0, 0.05, 0.05, 4.2);
        const cloth = [0xf6ead2, 0x9ec9e8, 0xe88ab0, 0xf4c44e];
        for (let i = 0; i < 3; i++) {
          batch.part(P, 'box', cloth[Math.floor(rng() * cloth.length)],
            lx, 1.93, -1.35 + i * 1.35, 0.06, 1.05, 1.05);
        }
      }
      if (b.civic || b.kind === 'shop' || b.kind === 'warehouse') {
        const batch = bi % 3 === 0 ? oBatch : pBatch; // crates & barrels
        const cxp = b.w / 2 + 1.3;
        batch.part(P, 'box', 0xb08a5a, cxp, 0.45, b.d / 2 - 0.6,
          0.9, 0.9, 0.9, 0, rng() * 0.5, 0);
        batch.part(P, 'box', 0x9a7a52, cxp + 0.2, 1.26, b.d / 2 - 0.5,
          0.75, 0.75, 0.75, 0, rng() * 0.5, 0);
        batch.part(P, 'cyl', 0x8a5a34, cxp + 1.15, 0.52, b.d / 2 - 1.4,
          0.82, 1.05, 0.82);
        batch.part(P, 'cyl', 0x3a2a1c, cxp + 1.15, 0.84, b.d / 2 - 1.4,
          0.86, 0.08, 0.86);
        batch.part(P, 'cyl', 0x3a2a1c, cxp + 1.15, 0.24, b.d / 2 - 1.4,
          0.86, 0.08, 0.86);
        batch.part(P, 'cyl', 0xa87f56, cxp + 1.15, 1.06, b.d / 2 - 1.4,
          0.78, 0.06, 0.78);
        batch.part(P, 'box', 0x6e5540, cxp, 0.92, b.d / 2 - 0.6,
          0.94, 0.08, 0.94, 0, 0.2, 0);
        if (rng() < 0.6) {
          batch.part(P, 'cyl', 0x7a4a2a, cxp + 1.1, 0.52, b.d / 2 - 0.3,
            0.82, 1.05, 0.82);
          batch.part(P, 'cyl', 0x3a2a1c, cxp + 1.1, 0.84, b.d / 2 - 0.3,
            0.86, 0.08, 0.86);
        }
      }
    });

    // Festival bunting across the square (visible on festival days).
    const buntColors = [0xd94a3a, 0xf4c44e, 0x3d9ec9, 0x6ec95d, 0xe88ab0];
    for (let strand = 0; strand < 4; strand++) {
      const a = strand * Math.PI / 2 + 0.4;
      const x1 = town.sx + Math.cos(a) * 24, z1 = town.sz + Math.sin(a) * 24;
      const x2 = town.sx - Math.cos(a) * 24, z2 = town.sz - Math.sin(a) * 24;
      const y1 = heightAt(x1, z1) + 6.4, y2 = heightAt(x2, z2) + 6.4;
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const sag = Math.sin(t * Math.PI) * 1.6;
        fBatch.part(null, 'box', buntColors[i % buntColors.length],
          x1 + (x2 - x1) * t, y1 + (y2 - y1) * t - sag - 0.48,
          z1 + (z2 - z1) * t, 0.85, 1.05, 0.07, 0, -a, 0);
      }
      for (const [px, pz, py] of [[x1, z1, y1], [x2, z2, y2]]) {
        fBatch.part(null, 'cyl', 0x5d4630, px, py - 3.2, pz, 0.18, 6.4, 0.18);
      }
    }

    const addMesh = (batch, mat, cast) => {
      const m = batch.mesh(mat, cast, true);
      if (m) town.group.add(m);
      return m;
    };
    addMesh(sBatch, streetMat, false);
    addMesh(bBatch, solidMat, true);       // only buildings cast shadows
    addMesh(wBatch, windowMat, false);
    addMesh(pBatch, solidMat, false);
    town.optional = addMesh(oBatch, solidMat, false);
    town.optional2 = addMesh(o2Batch, solidMat, false);
    town.marketMesh = addMesh(mBatch, solidMat, false);
    town.banners = addMesh(fBatch, solidMat, false);
    addMesh(lBatch, lampMat, false);
    if (town.marketMesh) town.marketMesh.visible = false;
    if (town.banners) town.banners.visible = false;

    group.add(town.group);
    towns.push(town);
    return town;
  }

  for (let i = 0; i < TOWNS.length; i++) buildTown(TOWNS[i], i);

  // --------------------------------------------------------- inhabitants
  function makePerson(roleId, rng) {
    const role = ROLE[roleId];
    const shirt = role.shirts[Math.floor(rng() * role.shirts.length)];
    const skin = SKINS[Math.floor(rng() * SKINS.length)];
    const trousers = TROUSERS[Math.floor(rng() * TROUSERS.length)];
    const hatColor = role.hats[Math.floor(rng() * role.hats.length)];
    const g = new THREE.Group();

    const body = new Batch();
    body.part(null, 'cylT', shirt, 0, 1.34, 0, 0.8, 0.94, 0.6);
    body.part(null, 'box', shirt, 0, 1.72, 0, 0.74, 0.3, 0.44);
    for (const sx of [-1, 1]) {
      body.part(null, 'box', shirt, sx * 0.47, 1.3, 0, 0.2, 0.8, 0.24,
        0, 0, -sx * 0.16);
      body.part(null, 'sph', skin, sx * 0.54, 0.9, 0.02, 0.2, 0.2, 0.2);
    }
    body.part(null, 'box', roleId === 'guard' ? 0xf4c44e : 0x4a3421,
      0, 0.94, 0, 0.68, 0.16, 0.52);
    body.part(null, 'cyl', skin, 0, 1.9, 0, 0.24, 0.24, 0.24);
    body.part(null, 'sph', skin, 0, 2.1, 0, 0.48, 0.55, 0.48);
    // Role dressing, merged into the body mesh.
    if (roleId === 'merchant' || roleId === 'blacksmith' ||
        roleId === 'fisher') {
      body.part(null, 'box', roleId === 'blacksmith' ? 0x5a4030 : 0xe8dcc0,
        0, 1.24, 0.3, 0.54, 0.78, 0.07);
    } else if (roleId === 'guard') {
      body.part(null, 'box', 0xf4c44e, 0, 1.42, 0.29, 0.16, 0.95, 0.06,
        0, 0, 0.65);
      body.part(null, 'box', 0xf4c44e, -0.3, 1.88, 0, 0.3, 0.1, 0.46);
      body.part(null, 'box', 0xf4c44e, 0.3, 1.88, 0, 0.3, 0.1, 0.46);
    } else if (roleId === 'courier') {
      body.part(null, 'box', 0x8a5a34, 0.52, 1.02, 0.12, 0.34, 0.44, 0.42);
      body.part(null, 'box', 0x6e4630, 0, 1.45, 0.29, 0.13, 0.95, 0.05,
        0, 0, -0.6);
      body.part(null, 'box', 0xb08a5a, 0, 1.08, 0.48, 0.62, 0.5, 0.4);
    } else if (roleId === 'child') {
      body.part(null, 'box', 0xd94a3a, 0, 1.38, -0.34, 0.52, 0.66, 0.26);
    } else if (roleId === 'elder') {
      body.part(null, 'cyl', 0x6e4a26, 0.58, 0.55, 0.12, 0.09, 1.15, 0.09,
        0.1, 0, 0.1);
    } else if (roleId === 'fisher') {
      body.part(null, 'ring', 0xd9c8a0, 0.66, 1.2, 0.28, 0.9, 0.9, 1);
      body.part(null, 'cyl', 0x6e5540, 0.55, 0.72, 0.18, 0.08, 0.95, 0.08,
        0, 0, 0.45);
    } else if (roleId === 'logger' || roleId === 'blacksmith') {
      body.part(null, 'cyl', 0x8a6a42, 0.6, 1.05, 0.1, 0.09, 0.95, 0.09,
        0, 0, 0.5);
      body.part(null, 'box', 0x9aa4ae, 0.82, 1.42, 0.1, 0.36, 0.24, 0.09);
    } else if (roleId === 'farmer' || roleId === 'ranch') {
      body.part(null, 'cyl', 0x8a6a42, 0.6, 0.95, 0.08, 0.08, 1.5, 0.08,
        0, 0, 0.18);
      if (roleId === 'ranch') {
        body.part(null, 'ring', 0xd9b878, -0.5, 1.05, 0.14, 0.55, 0.55, 1);
      }
    }
    const bodyMesh = body.mesh(npcMat, true, false);
    bodyMesh.matrixAutoUpdate = true; // stoop / work-bob animate rotation
    g.add(bodyMesh);

    const legs = new Batch();
    legs.part(null, 'box', trousers, 0, -0.47, 0, 0.45, 0.95, 0.29);
    legs.part(null, 'box', 0x2c2118, 0, -0.92, 0.05, 0.47, 0.15, 0.42);
    const legMesh = legs.mesh(npcMat, false, false);
    legMesh.position.y = 0.95;
    legMesh.matrixAutoUpdate = true;
    g.add(legMesh);

    const hat = new Batch();
    let variant = role.hat;
    if (variant === 'mixed') {
      variant = ['straw', 'cap', 'cowboy', 'none'][Math.floor(rng() * 4)];
    }
    if (variant === 'cowboy') {
      hat.part(null, 'cyl', hatColor, 0, 2.3, 0, 0.95, 0.07, 0.95);
      hat.part(null, 'cylT', hatColor, 0, 2.47, 0, 0.54, 0.36, 0.54);
    } else if (variant === 'straw') {
      hat.part(null, 'cyl', hatColor, 0, 2.3, 0, 1.08, 0.06, 1.08);
      hat.part(null, 'cylT', hatColor, 0, 2.42, 0, 0.52, 0.26, 0.52);
    } else if (variant === 'cap') {
      hat.part(null, 'sph', hatColor, 0, 2.32, -0.02, 0.56, 0.36, 0.56);
      hat.part(null, 'box', hatColor, 0, 2.28, 0.34, 0.44, 0.06, 0.36);
    } else if (variant === 'flat') {
      hat.part(null, 'cyl', hatColor, 0, 2.34, 0, 0.58, 0.16, 0.58);
      hat.part(null, 'box', hatColor, 0, 2.28, 0.3, 0.4, 0.05, 0.3);
    } else if (variant === 'guard') {
      hat.part(null, 'cyl', hatColor, 0, 2.42, 0, 0.6, 0.32, 0.6);
      hat.part(null, 'cyl', 0xf4c44e, 0, 2.3, 0, 0.62, 0.09, 0.62);
      hat.part(null, 'box', 0x1c2c3e, 0, 2.27, 0.33, 0.46, 0.05, 0.34);
    } else { // bare head: hair cap
      hat.part(null, 'sph', [0x2c2118, 0x4a3421, 0x8a8a8a][Math.floor(rng() * 3)],
        0, 2.2, -0.05, 0.52, 0.44, 0.52);
    }
    const hatMesh = hat.mesh(npcMat, false, false);
    g.add(hatMesh);
    return { group: g, body: bodyMesh, legs: legMesh, hat: hatMesh };
  }

  function polar(town, r, a) {
    return { x: town.cx + Math.cos(a) * r, z: town.cz + Math.sin(a) * r };
  }

  function buildNpcs(town, index) {
    const rng = mulberry(9871 + index * 104729);
    const houses = town.buildings.filter((b) => b.kind === 'house');
    const homePool = houses.length ? houses : town.buildings;
    const civicFront = (kind) => {
      const b = town.buildings.find((x) => x.kind === kind);
      return b ? { ...b.front } : null;
    };
    for (let i = 0; i < town.npcCount; i++) {
      const roleId = town.roles[i % town.roles.length];
      const person = makePerson(roleId, rng);
      const homeB = homePool[(i * 7 + 3) % homePool.length];
      const home = { x: homeB.front.x + (rng() - 0.5) * 3,
        z: homeB.front.z + (rng() - 0.5) * 3 };
      const sqA = rng() * Math.PI * 2, sqR = 13 + rng() * 16;
      let square = { x: town.sx + Math.cos(sqA) * sqR,
        z: town.sz + Math.sin(sqA) * sqR };
      if (dist2(square.x, square.z, town.board[0], town.board[1]) < 7 ||
          inRect(square.x, square.z, CORRAL) ||
          inRect(square.x, square.z, DOCK)) {
        square = { x: town.sx + Math.cos(sqA) * 20,
          z: town.sz - Math.abs(Math.sin(sqA)) * 20 };
      }
      const tavernA = rng() * Math.PI * 2, tavernR = 2.5 + rng() * 5.5;
      const tavern = { x: town.tavern[0] + Math.cos(tavernA) * tavernR,
        z: town.tavern[1] + Math.sin(tavernA) * tavernR };
      // Work point by role.
      let work = { ...square };
      if (roleId === 'farmer' || roleId === 'logger') {
        work = polar(town, 88 + rng() * 20, rng() * Math.PI * 2);
        if (inRect(work.x, work.z, CORRAL)) work.z = CORRAL.z1 - 8;
        if (inRect(work.x, work.z, DOCK)) work.x = DOCK.x1 - 10;
      } else if (roleId === 'ranch') {
        work = town.id === 'buffalo'
          ? { x: 392 + rng() * 56, z: -222 + rng() * 6 }
          : (civicFront('stable') || polar(town, 70, rng() * 6.28));
      } else if (roleId === 'fisher') {
        work = town.id === 'riverlight'
          ? { x: -250 + rng() * 40, z: 522 + rng() * 12 }
          : (civicFront('warehouse') || { ...square });
      } else if (roleId === 'blacksmith') {
        work = civicFront('workshop') || { ...square };
      } else if (roleId === 'merchant') {
        const s = town.stalls[i % Math.max(1, town.stalls.length)];
        work = s ? { ...s.front } : (civicFront('bakery') || { ...square });
      } else if (roleId === 'child') {
        work = civicFront('school') || { ...square };
      } else if (roleId === 'courier') {
        work = { ...town.cartPoint };
      }
      work.x += (rng() - 0.5) * 2.4;
      work.z += (rng() - 0.5) * 2.4;
      const patrol = [0, 1, 2, 3].map((k) => {
        const p = polar(town, 44, k * Math.PI / 2 + 0.45 + i * 0.2);
        if (inRect(p.x, p.z, DOCK)) p.x = DOCK.x1 - 9;
        if (inRect(p.x, p.z, CORRAL)) p.z = CORRAL.z2 + 8;
        return p;
      });
      const npc = {
        town, role: roleId, ...person,
        x: home.x, z: home.z, heading: rng() * Math.PI * 2,
        target: { ...home }, anchor: { ...home }, kind: 'home',
        home, work, square, tavern, patrol,
        patrolIdx: i % 4, routeFlip: i % 2 === 0,
        speed: ROLE[roleId].speed * (0.88 + rng() * 0.3),
        phase: rng() * 6.28, idleT: rng() * 6, delay: 0,
        rank: roleId === 'guard' ? 0 : ((i + 1) * 0.61803) % 1,
        nightOwl: (roleId === 'child' || roleId === 'elder')
          ? 1 : rng(),
        hash: rng(), hash2: rng(),
        lane: (rng() - 0.5) * 2.2,
        greetCd: 0, faceT: 0, sideX: 0, sideZ: 0,
        scale: roleId === 'child' ? 0.65 : 0.94 + rng() * 0.12,
        stoop: roleId === 'elder' ? 0.17 : 0,
        stageHold: false, partner: null, moving: false,
      };
      npc.group.scale.setScalar(npc.scale);
      npc.body.rotation.x = npc.stoop;
      town.group.add(npc.group);
      town.npcs.push(npc);
    }
    town.npcs.forEach((npc, i) => {
      npc.partner = town.npcs[i ^ 1] || null;
    });
  }
  towns.forEach((town, i) => buildNpcs(town, i));

  // ------------------------------------------------------------ schedule
  let density = 1;
  let forceMarket = false;
  let bucket = null;
  let greetCounter = 0;
  let nextGreetAt = 0;

  const hourFloat = () => (calendar.hour || 0) + (calendar.minute || 0) / 60;
  const isMarketDay = () => ((calendar.day || 1) % 7) === 6;
  const isFestival = () => ((calendar.day || 1) % 28) === 13;
  function bucketOf(hour) {
    if (hour >= 20 || hour < 5) return 'night';
    if (hour < 8) return 'dawn';
    if (hour < 12) return 'morning';
    if (hour < 14) return 'midday';
    if (hour < 17) return 'afternoon';
    return 'evening';
  }
  const marketBoost = (town) => isMarketDay() || isFestival() ||
    (forceMarket && town.id === 'meridian');

  function desiredPoint(npc, bk) {
    const town = npc.town;
    const boost = marketBoost(town);
    if (npc.role === 'guard') {
      return { ...npc.patrol[npc.patrolIdx], kind: 'patrol' };
    }
    if (npc.role === 'courier' && bk !== 'night' && bk !== 'evening') {
      return npc.routeFlip
        ? { ...town.cartPoint, kind: 'cart' }
        : { x: town.board[0] + 2.5, z: town.board[1] + 2, kind: 'board' };
    }
    switch (bk) {
      case 'night':
        return npc.nightOwl < 0.3
          ? { ...npc.tavern, kind: 'tavern' }
          : { ...npc.home, kind: 'home' };
      case 'dawn':
        if (npc.role === 'child' || npc.role === 'elder') {
          return { ...npc.home, kind: 'home' };
        }
        if (npc.role === 'stroller') return { ...npc.square, kind: 'square' };
        return { ...npc.work, kind: 'work' };
      case 'morning':
        if (boost && npc.hash < 0.55 && npc.role !== 'blacksmith') {
          return { ...npc.square, kind: 'square' };
        }
        if (npc.role === 'elder') return { ...npc.square, kind: 'square' };
        if (npc.role === 'stroller') {
          return npc.hash < 0.5
            ? { ...npc.square, kind: 'square' }
            : { ...polar(town, 46, npc.hash * 6.28), kind: 'stroll' };
        }
        return { ...npc.work, kind: 'work' };
      case 'midday':
        if (npc.role === 'elder' && npc.hash < 0.4) {
          return { ...npc.home, kind: 'home' };
        }
        if (npc.role === 'merchant' && npc.hash < 0.45 && !boost) {
          return { ...npc.work, kind: 'work' };
        }
        return { ...npc.square, kind: 'square' };
      case 'afternoon':
        if (boost && npc.hash2 < 0.5 && npc.role !== 'blacksmith') {
          return { ...npc.square, kind: 'square' };
        }
        if (npc.role === 'elder') {
          return npc.hash < 0.5
            ? { ...npc.square, kind: 'square' }
            : { ...npc.home, kind: 'home' };
        }
        if (npc.role === 'stroller') {
          return { ...polar(town, 66, npc.hash2 * 6.28), kind: 'stroll' };
        }
        return { ...npc.work, kind: 'work' };
      default: // evening
        if (isFestival() || (forceMarket && town.id === 'meridian')) {
          return { ...npc.square, kind: 'square' };
        }
        if (npc.role === 'child') {
          return npc.hash < 0.55
            ? { ...npc.home, kind: 'home' }
            : { ...npc.square, kind: 'square' };
        }
        if (npc.role === 'elder') {
          return npc.hash < 0.5
            ? { ...npc.square, kind: 'square' }
            : { ...npc.home, kind: 'home' };
        }
        if (npc.hash < 0.45) return { ...npc.tavern, kind: 'tavern' };
        if (npc.hash < 0.8) return { ...npc.square, kind: 'square' };
        return { ...polar(town, 46, npc.hash2 * 6.28), kind: 'stroll' };
    }
  }

  function retarget(npc, bk, stagger = true) {
    const p = desiredPoint(npc, bk);
    npc.anchor = { x: p.x, z: p.z };
    npc.kind = p.kind;
    // Slight lane offset so two-way foot traffic does not collide.
    const dx = p.x - npc.x, dz = p.z - npc.z;
    const len = Math.hypot(dx, dz) || 1;
    const lane = (p.kind === 'work' || p.kind === 'stroll' ||
      p.kind === 'patrol') ? npc.lane : npc.lane * 0.35;
    npc.target = { x: p.x + (-dz / len) * lane, z: p.z + (dx / len) * lane };
    npc.delay = stagger ? npc.hash * 14 : 0;
    npc.idleT = 3 + npc.hash2 * 8;
    if (bk === 'night' && p.kind === 'home' && npc.role !== 'guard') {
      npc.x = npc.home.x; npc.z = npc.home.z; // indoors: no ghost commute
      npc.target = { ...npc.home };
    }
  }

  function readDensity() {
    try {
      if (typeof localStorage === 'undefined') return density;
      const raw = JSON.parse(
        localStorage.getItem('solstice-meridian-options') || 'null');
      const v = raw && Number(raw.townDensity);
      if (Number.isFinite(v)) density = clamp(v, 0.3, 1);
    } catch (e) { /* keep last good value */ }
    return density;
  }

  function daylight(hour) {
    if (hour >= 7 && hour < 17) return 1;
    if (hour >= 17 && hour < 19.5) return 1 - (hour - 17) / 2.5;
    if (hour >= 5 && hour < 7) return (hour - 5) / 2;
    return 0;
  }
  function applyLighting() {
    const dark = 1 - daylight(hourFloat());
    windowMat.emissiveIntensity = 0.08 + dark * 1.85;
    lampMat.emissiveIntensity = 0.06 + dark * 2.6;
  }

  function applyVisibility() {
    const p = playerPos();
    const bk = bucketOf(hourFloat());
    for (const town of towns) {
      const d = dist2(p.x, p.z, town.cx, town.cz);
      town.group.visible = d < 460 ||
        (forceMarket && town.id === 'meridian');
      const boost = marketBoost(town);
      const eff = boost ? Math.min(1, density + 0.35) : density;
      if (town.optional) {
        town.optional.visible = density >= 0.55 || boost;
      }
      if (town.optional2) {
        town.optional2.visible = density >= 0.85 || isFestival() ||
          (forceMarket && town.id === 'meridian');
      }
      if (town.marketMesh) town.marketMesh.visible = boost;
      if (town.banners) town.banners.visible = isFestival() || boost; // market-day bunting
      for (const npc of town.npcs) {
        let vis = npc.rank < eff || npc.stageHold;
        if (bk === 'night' && npc.role !== 'guard' && !npc.stageHold) {
          vis = vis && npc.nightOwl < 0.3; // ~70% indoors at night
        }
        npc.group.visible = vis;
      }
    }
    applyLighting();
  }

  // Initial placement: everyone already where the clock says they are.
  readDensity();
  bucket = bucketOf(hourFloat());
  for (const town of towns) {
    for (const npc of town.npcs) {
      retarget(npc, bucket, false);
      npc.x = npc.target.x + (npc.hash - 0.5) * 3;
      npc.z = npc.target.z + (npc.hash2 - 0.5) * 3;
      npc.group.position.set(npc.x, heightAt(npc.x, npc.z), npc.z);
      npc.group.rotation.y = npc.heading;
    }
  }
  applyVisibility();

  // -------------------------------------------------------- chimney smoke
  const smokePuffs = [];
  {
    let tex = null;
    if (typeof document !== 'undefined') {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const g = cv.getContext('2d');
      const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(244,240,232,0.85)');
      grad.addColorStop(1, 'rgba(244,240,232,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      tex = new THREE.CanvasTexture(cv);
    }
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex, transparent: true, opacity: 0, depthWrite: false });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      group.add(sprite);
      smokePuffs.push({ sprite, offset: i / 16, chimney: null });
    }
  }
  let smokeTown = null;
  function stepSmoke(elapsed, nearest, nearestDist) {
    const active = nearest && nearestDist < 190 && nearest.chimneys.length;
    if (active && smokeTown !== nearest) {
      smokeTown = nearest;
      const picks = nearest.chimneys.slice(0, 8);
      smokePuffs.forEach((puff, i) => {
        puff.chimney = picks[i % picks.length];
      });
    }
    const alpha = 0.16 + (1 - daylight(hourFloat())) * 0.2;
    for (const puff of smokePuffs) {
      if (!active || !puff.chimney) { puff.sprite.visible = false; continue; }
      const t = (elapsed * 0.09 + puff.offset) % 1;
      puff.sprite.visible = true;
      puff.sprite.position.set(
        puff.chimney.x + t * 3.2,
        puff.chimney.y + t * 7,
        puff.chimney.z + t * 1.1);
      const s = 1.1 + t * 3.6;
      puff.sprite.scale.set(s, s, 1);
      puff.sprite.material.opacity = alpha * (1 - t) *
        Math.min(1, t * 6);
    }
  }

  // ---------------------------------------------------------------- step
  let simTime = 0, checkT = 1, densityT = 0;
  let lastPlayer = null, playerSpeed = 0;

  function updateNpc(npc, dt, elapsed, p) {
    npc.greetCd = Math.max(0, npc.greetCd - dt);
    npc.faceT = Math.max(0, npc.faceT - dt);
    // Sidestep a fast player instead of being run through.
    const pd = dist2(npc.x, npc.z, p.x, p.z);
    if (playerSpeed > 8 && pd < 5 && pd > 0.01) {
      const push = (5 - pd) * 0.85;
      npc.sideX = ((npc.x - p.x) / pd) * push;
      npc.sideZ = ((npc.z - p.z) / pd) * push;
      npc.faceT = Math.max(npc.faceT, 0.8);
    } else {
      npc.sideX *= Math.max(0, 1 - dt * 2.2);
      npc.sideZ *= Math.max(0, 1 - dt * 2.2);
    }

    if (npc.delay > 0 && !npc.stageHold) npc.delay -= dt;
    const dx = npc.target.x - npc.x, dz = npc.target.z - npc.z;
    const dist = Math.hypot(dx, dz);
    npc.moving = false;
    if (npc.delay <= 0 && dist > 1.35 && !npc.stageHold) {
      npc.moving = true;
      const want = Math.atan2(dx, dz);
      npc.heading = angLerp(npc.heading, want, dt * 5);
      const speed = npc.speed * (dist > 55 ? 1.45 : 1);
      npc.x += Math.sin(npc.heading) * speed * dt;
      npc.z += Math.cos(npc.heading) * speed * dt;
      npc.phase += dt * speed * 3.6;
    } else {
      npc.idleT -= dt;
      // Chat pairs face each other; workers bob at their task.
      const partner = npc.partner;
      if (npc.faceT > 0) {
        npc.heading = angLerp(npc.heading,
          Math.atan2(p.x - npc.x, p.z - npc.z), dt * 6);
      } else if (partner && !partner.moving && partner.group.visible &&
          (npc.kind === 'square' || npc.kind === 'tavern') &&
          dist2(npc.x, npc.z, partner.x, partner.z) < 9) {
        npc.heading = angLerp(npc.heading,
          Math.atan2(partner.x - npc.x, partner.z - npc.z), dt * 3);
      }
      if (npc.idleT <= 0 && !npc.stageHold) {
        if (npc.kind === 'patrol') {
          npc.patrolIdx = (npc.patrolIdx + 1) % npc.patrol.length;
          retarget(npc, bucket, false);
          npc.idleT = 1.5 + npc.hash * 2.5;
        } else if (npc.kind === 'cart' || npc.kind === 'board') {
          npc.routeFlip = !npc.routeFlip;
          retarget(npc, bucket, false);
          npc.idleT = npc.kind === 'cart' ? 4 : 2.5; // loading pause
        } else if (npc.kind === 'stroll') {
          const a = npc.hash * 6.28 + elapsed * 0.01;
          npc.anchor = polar(npc.town, npc.hash2 < 0.5 ? 46 : 66, a);
          npc.target = { ...npc.anchor };
          npc.idleT = 4 + npc.hash * 8;
        } else {
          const r = npc.kind === 'square' || npc.kind === 'tavern' ? 6.5
            : npc.kind === 'work' ? 3.2 : 2.4;
          const a = (elapsed * 0.37 + npc.hash * 40) % 6.283;
          npc.target = {
            x: npc.anchor.x + Math.cos(a) * r * npc.hash2,
            z: npc.anchor.z + Math.sin(a) * r * npc.hash,
          };
          npc.idleT = 5 + npc.hash2 * 10;
        }
      }
    }
    const bob = npc.moving ? Math.abs(Math.sin(npc.phase)) * 0.07 : 0;
    npc.group.position.set(npc.x + npc.sideX,
      heightAt(npc.x, npc.z) + bob, npc.z + npc.sideZ);
    npc.group.rotation.y = npc.heading;
    npc.legs.rotation.x = npc.moving
      ? Math.sin(npc.phase) * 0.42
      : npc.legs.rotation.x * Math.max(0, 1 - dt * 8);
    const workBob = !npc.moving &&
      (npc.kind === 'work' || npc.kind === 'cart') &&
      ['blacksmith', 'farmer', 'merchant', 'courier', 'fisher',
        'logger', 'ranch'].includes(npc.role);
    npc.body.rotation.x = npc.stoop + (workBob
      ? Math.sin(elapsed * 2.3 + npc.phase) * 0.09
      : npc.moving ? Math.sin(npc.phase) * 0.03 : 0);
    npc.body.rotation.z = npc.moving ? Math.sin(npc.phase) * 0.035 : 0;

    // Greeting, throttled globally and per NPC.
    if (npc.group.visible && pd < 4 && npc.greetCd <= 0 &&
        elapsed >= nextGreetAt && bucket !== 'night' && !ctx.shot) {
      npc.greetCd = 50;
      npc.faceT = 2.6;
      nextGreetAt = elapsed + 7;
      greetCounter++;
      const partners = store.partners || {};
      let line;
      if (greetCounter % 3 === 0 && partners.dog && partners.dog.tamed) {
        line = PARTNER_LINES.dog;
      } else if (greetCounter % 3 === 0 &&
          partners.horse && partners.horse.tamed) {
        line = PARTNER_LINES.horse;
      } else if (greetCounter % 3 === 1) {
        line = ROLE_LINES[npc.role];
      } else {
        line = GREETINGS[greetCounter % GREETINGS.length];
      }
      say(`${ROLE[npc.role].label}: “${line}”`, 3800);
    }
  }

  function step(dt, elapsed) {
    const stepDt = clamp(Number(dt) || 0, 0, 0.05);
    simTime += stepDt;
    const p = playerPos();
    if (lastPlayer && stepDt > 0.001) {
      const raw = dist2(p.x, p.z, lastPlayer.x, lastPlayer.z) / stepDt;
      playerSpeed = playerSpeed * 0.6 + Math.min(raw, 40) * 0.4;
    }
    lastPlayer = { x: p.x, z: p.z };

    checkT += stepDt;
    densityT += stepDt;
    if (densityT > 3) { densityT = 0; readDensity(); }
    const bk = bucketOf(hourFloat());
    if (bk !== bucket) {
      bucket = bk;
      for (const town of towns) {
        for (const npc of town.npcs) {
          if (!npc.stageHold) retarget(npc, bucket, true);
        }
      }
    }
    if (checkT > 0.25) {
      checkT = 0;
      if (forceMarket && dist2(p.x, p.z, 150, 60) > 230) {
        forceMarket = false;
        for (const npc of towns[0].npcs) npc.stageHold = false;
      }
      applyVisibility();
    }

    let nearest = null, nearestDist = Infinity;
    for (const town of towns) {
      const d = dist2(p.x, p.z, town.cx, town.cz);
      if (d < nearestDist) { nearestDist = d; nearest = town; }
    }
    if (nearest && nearestDist < 460 && stepDt > 0) {
      for (const npc of nearest.npcs) updateNpc(npc, stepDt, elapsed, p);
    }
    stepSmoke(elapsed || simTime, nearest, nearestDist);
  }

  // --------------------------------------------------------------- stage
  function stage(name) {
    if (name !== 'market') return null;
    forceMarket = true;
    calendar.hour = 18;
    calendar.minute = 15;
    bucket = bucketOf(hourFloat());
    const town = towns[0]; // Meridian Vale
    const px = 154, pz = 79;
    // Fill the square: crowd around the stalls at golden hour.
    town.npcs.forEach((npc, i) => {
      if (i < 36) {
        const a = i * 2.399 + 0.4;
        const r = 11 + (i % 4) * 6.5 + npc.hash * 3;
        npc.x = town.cx + Math.cos(a) * r;
        npc.z = town.cz + Math.sin(a) * r;
        if (dist2(npc.x, npc.z, px, pz) < 3.2) {
          npc.x += 4; npc.z -= 3;
        }
        // Keep the camera corridor (south of the player) clear: no NPC
        // backs filling the foreground of the cover frame.
        if (npc.z > 68 && npc.x > 134 && npc.x < 170) {
          npc.x = npc.x < 151 ? 124 - npc.hash * 6 : 178 + npc.hash * 6;
          npc.z -= 12;
        }
        // Keep clear of the staged partners beside the player.
        if (dist2(npc.x, npc.z, 147, 76) < 5 || dist2(npc.x, npc.z, 157.5, 77) < 4) {
          npc.x += npc.x < 150 ? -7 : 7; npc.z -= 5;
        }
        npc.heading = Math.atan2(town.cx - npc.x, town.cz - npc.z) +
          (npc.hash - 0.5) * 1.1;
        npc.stageHold = true;
      } else {
        npc.x = town.tavern[0] + (npc.hash - 0.5) * 9;
        npc.z = town.tavern[1] + (npc.hash2 - 0.5) * 9;
        npc.heading = Math.atan2(town.cx - npc.x, town.cz - npc.z);
        npc.stageHold = true;
      }
      npc.target = { x: npc.x, z: npc.z };
      npc.anchor = { x: npc.x, z: npc.z };
      npc.kind = 'square';
      npc.delay = 0;
      npc.group.visible = true;
      npc.group.position.set(npc.x, heightAt(npc.x, npc.z), npc.z);
      npc.group.rotation.y = npc.heading;
    });
    town.group.visible = true;
    applyVisibility();
    // applyVisibility respects stageHold, but re-assert the crowd.
    for (const npc of town.npcs) npc.group.visible = true;
    const heading = Math.atan2(150 - px, 58 - pz);
    return {
      pos: [px, pz],
      heading,
      camYaw: heading + Math.PI - 0.55,
      camPitch: 0.14,
      camDist: 9.5, fov: 62,
      camLook: 3.0,
      camSide: -2.0,
      phase: 2, // dusk
      objective: 'Market day in Meridian Vale',
      quest: { title: 'COURIER WORK', lines: [
        '★ Gate Report · 51 m · 40 SOL',
        '◆ Parcels pay by distance & care',
        '📖 F1 Guide — mysteries & choices',
      ] },
      target: { x: 150, z: 130 },
      expression: 'warm',
    };
  }

  // --------------------------------------------------------------- debug
  let meshCount = 0;
  group.traverse((o) => { if (o.isMesh) meshCount++; });
  const countBy = (fn) => {
    const out = {};
    let total = 0;
    for (const town of towns) {
      out[town.id] = fn(town);
      total += out[town.id];
    }
    out.total = total;
    return out;
  };
  const debug = {
    buildings: countBy((t) => t.buildings.length),
    npcs: countBy((t) => t.npcs.length),
    stalls: countBy((t) => t.stalls.length),
    signs: signCount,
    meshes: meshCount,
    density: () => density,
    visibleTowns: () => towns.filter((t) => t.group.visible)
      .map((t) => t.id),
    marketDay: () => isMarketDay() || forceMarket,
    festival: () => isFestival(),
    bucket: () => bucket,
    plots: () => towns.flatMap((t) => t.buildings.map((b) => ({
      town: t.id, kind: b.kind, sign: b.sign,
      x: Math.round(b.x * 10) / 10, z: Math.round(b.z * 10) / 10,
      w: Math.round(b.w * 10) / 10, d: Math.round(b.d * 10) / 10,
      ry: Math.round(b.ry * 1000) / 1000,
      r: Math.round(dist2(b.x, b.z, t.cx, t.cz)),
    }))),
    towns: () => towns.map((t) => ({
      id: t.id, cx: t.cx, cz: t.cz,
      buildings: t.buildings.length, npcs: t.npcs.length,
      visibleNpcs: t.npcs.filter((n) => n.group.visible).length,
      chimneys: t.chimneys.length,
    })),
  };

  return {
    group,
    step,
    interact: () => null,
    key: () => false,
    moveOverride: () => false,
    stage,
    debug,
  };
}
