// SOLSTICE MERIDIAN — River, Ranch & Fishing (original low-poly systems).
// A terrain-hugging animated river from Meridian Falls through the lake to
// the estuary swamp, four fishing spots with a cast/bite/tension minigame,
// ordinary crocodiles, the Buffalo Bend ranch (cattle, buffalo, one tameable
// buffalo), crop fields, and a rowboat for lake + river corridor.
// Exports: createRiverRanch(ctx) -> {group, step, interact, key,
//          moveOverride, debug, stage}
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './worldHeightfield.js';
import { std, box, cyl, cone, ball } from './meshFactory.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
function mulberry(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bar = (f) => { const n = Math.round(clamp(f, 0, 1) * 10); return '█'.repeat(n) + '░'.repeat(10 - n); };

const LAKE = { x: -60, z: 430, y: 3.2, r: 240 };
const DOCK = { x: -215, z: 492 };
const RANCH = { x: 420, z: -260 };
const RIVER_PTS = [[430, 300], [300, 370], [140, 430], [-160, 520], [-330, 600], [-470, 690]];
const SPOTS = [
  { id: 'falls', name: 'Meridian Falls Run', x: 386, z: 332, kind: 'river', sign: 'Trout water — mind the rapids' },
  { id: 'stillwater', name: 'Stillwater Bend', x: 152, z: 460, kind: 'lake', sign: 'Lake bass at dawn and dusk' },
  { id: 'dock', name: 'Riverlight Dock', x: -224, z: 502, kind: 'dock', sign: 'Carp by day, catfish by night' },
  { id: 'estuary', name: 'Estuary Swamp', x: -436, z: 666, kind: 'swamp', sign: 'Crocodiles. Fish at your own risk' },
];
const FIELDS = [
  { id: 'amber', name: 'Amberfield crop field', x: -292, z: -150, ry: 0.35 },
  { id: 'bend', name: 'Buffalo Bend crop field', x: 420, z: -324, ry: 0.05 },
];
const SPECIES = {
  'River Trout': { xp: 14, w: [0.3, 2.4] },
  'Lake Bass': { xp: 16, w: [0.5, 4.2] },
  'Steppe Carp': { xp: 12, w: [0.8, 6.5] },
  'Night Catfish': { xp: 22, w: [1.2, 9.0] },
  'Golden Koi': { xp: 90, w: [0.6, 3.0] },
};

export function createRiverRanch(ctx) {
  const rng = mulberry(20261224);
  const store = ctx.store || (ctx.store = {});
  // --- sanitize persisted state -------------------------------------------
  if (!store.river || typeof store.river !== 'object') store.river = {};
  const R = store.river;
  if (!R.catchLog || typeof R.catchLog !== 'object') R.catchLog = {};
  for (const k of Object.keys(R.catchLog)) if (!Number.isFinite(R.catchLog[k]) || R.catchLog[k] < 0) delete R.catchLog[k];
  R.totalFish = Number.isFinite(R.totalFish) ? Math.max(0, R.totalFish | 0) : 0;
  if (!R.biggest || !SPECIES[R.biggest.species] || !Number.isFinite(R.biggest.kg)) R.biggest = null;
  if (!R.buffalo || typeof R.buffalo !== 'object') R.buffalo = {};
  R.buffalo.name = typeof R.buffalo.name === 'string' ? R.buffalo.name.slice(0, 16) : '';
  R.buffalo.tamed = !!R.buffalo.tamed;
  R.buffalo.follow = !!R.buffalo.follow;
  if (!R.fields || typeof R.fields !== 'object') R.fields = {};
  if (!R.boat || !Number.isFinite(R.boat.x) || !Number.isFinite(R.boat.z)) R.boat = { x: DOCK.x, z: DOCK.z, heading: 2.6 };
  if (!Number.isFinite(R.boat.heading)) R.boat.heading = 2.6;
  if (!store.goods || typeof store.goods !== 'object') store.goods = {};
  store.goods.fish = Number.isFinite(store.goods.fish) ? Math.max(0, store.goods.fish) : 0;
  store.goods.crop = Number.isFinite(store.goods.crop) ? Math.max(0, store.goods.crop) : 0;

  const P = (ctx.player && ctx.player.state) || ctx.state || ctx.player || {};
  if (!P.pos) P.pos = new THREE.Vector3(150, 20, 154);
  const say = (t, ms) => { try { ctx.say && ctx.say(t, ms); } catch (e) { /* HUD optional */ } };
  const objective = (t, ms) => { try { ctx.setObjective && ctx.setObjective(t, ms); } catch (e) { /* optional */ } };
  const save = () => { try { ctx.save && ctx.save(); } catch (e) { /* optional */ } };
  const calendar = () => {
    try { const c = typeof ctx.calendar === 'function' ? ctx.calendar() : ctx.calendar; if (c) return c; } catch (e) { /* fall through */ }
    return { year: 2027, month: 6, day: 12, hour: 12, minute: 0, season: 'High Sun', weather: 'Clear', label: '' };
  };

  const group = new THREE.Group();
  group.name = 'riverRanch';
  if (ctx.scene) ctx.scene.add(group);

  // --- river path samples --------------------------------------------------
  const curve = new THREE.CatmullRomCurve3(RIVER_PTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.35);
  const raw = curve.getSpacedPoints(160);
  const samples = raw.map((p, i) => ({ x: p.x, z: p.z, t: i / (raw.length - 1), ground: heightAt(p.x, p.z), y: 0 }));
  { // smooth the waterline, but never bury the ribbon under the terrain
    let ys = samples.map((s) => s.ground);
    for (let pass = 0; pass < 3; pass++) ys = ys.map((y, i) => (ys[Math.max(0, i - 2)] + ys[Math.max(0, i - 1)] * 2 + y * 3 + ys[Math.min(ys.length - 1, i + 1)] * 2 + ys[Math.min(ys.length - 1, i + 2)]) / 9);
    samples.forEach((s, i) => { s.y = Math.max(ys[i] + 0.35, s.ground + 0.28); });
  }
  function nearestSample(x, z) {
    let best = samples[0], bd = 1e12;
    for (const s of samples) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = s; } }
    return { s: best, d: Math.sqrt(bd) };
  }
  function distToPath(x, z) {
    let bd = 1e12;
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i], b = samples[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / L2, 0, 1);
      const d = (x - (a.x + dx * t)) ** 2 + (z - (a.z + dz * t)) ** 2;
      if (d < bd) bd = d;
    }
    return Math.sqrt(bd);
  }
  const dockWaterY = heightAt(DOCK.x, DOCK.z) + 0.3;
  function waterYAt(x, z) {
    const lakeD = dist2(x, z, LAKE.x, LAKE.z);
    if (lakeD < 175 && heightAt(x, z) < 7) return LAKE.y;
    const pathY = nearestSample(x, z).s.y;
    const dockD = dist2(x, z, DOCK.x, DOCK.z);
    if (dockD < 62) return lerp(dockWaterY, pathY, clamp((dockD - 26) / 36, 0, 1));
    return pathY;
  }
  function navigable(x, z) {
    return dist2(x, z, LAKE.x, LAKE.z) < 232 || distToPath(x, z) < 17
      || dist2(x, z, DOCK.x, DOCK.z) < 58 || dist2(x, z, -470, 690) < 72;
  }

  // --- animated water ribbon ----------------------------------------------
  let riverTex = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#17779c'; g.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 7; i++) { // deep-water lanes
      g.fillStyle = 'rgba(8,64,92,0.35)';
      g.fillRect(rng() * 56, 0, 3 + rng() * 5, 128);
    }
    for (let i = 0; i < 52; i++) {
      g.fillStyle = i % 3 ? 'rgba(190,240,255,0.32)' : 'rgba(255,255,255,0.5)';
      const y = rng() * 128, len = 8 + rng() * 26;
      g.fillRect(4 + rng() * 52, y, 2, len);
    }
    for (let i = 0; i < 26; i++) { // foam flecks
      g.fillStyle = 'rgba(240,252,255,0.65)';
      g.fillRect(rng() * 62, rng() * 128, 2.5, 2.5);
    }
    riverTex = new THREE.CanvasTexture(c);
    riverTex.wrapS = riverTex.wrapT = THREE.RepeatWrapping;
  }
  {
    const N = samples.length - 1, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const s = samples[i], a = samples[Math.max(0, i - 1)], b = samples[Math.min(N, i + 1)];
      let dx = b.x - a.x, dz = b.z - a.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const half = (5.5 + s.t * 5 + 7 * Math.exp(-(((s.t - 0.46) / 0.13) ** 2)));
      for (const side of [-1, 1]) {
        const ex = s.x - dz * half * side, ez = s.z + dx * half * side;
        const ey = clamp(Math.max(s.y - 0.12, heightAt(ex, ez) + 0.2), s.y - 0.6, s.y + 0.9);
        pos.push(ex, ey, ez); uv.push(side < 0 ? 0 : 1, s.t * 90);
      }
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: 0xcfeef6, map: riverTex, transparent: true, opacity: 0.84,
      roughness: 0.18, metalness: 0.05, emissive: 0x07303f, emissiveIntensity: 0.3,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const ribbon = new THREE.Mesh(geo, mat);
    ribbon.renderOrder = 2; ribbon.receiveShadow = false;
    group.add(ribbon);
    // dock basin water so the moored boat floats at dock height
    const basin = new THREE.Mesh(new THREE.CircleGeometry(30, 28),
      new THREE.MeshStandardMaterial({ color: 0x1d9db6, transparent: true, opacity: 0.78, roughness: 0.2, emissive: 0x06333e, emissiveIntensity: 0.4, depthWrite: false }));
    basin.rotation.x = -Math.PI / 2; basin.position.set(DOCK.x - 6, dockWaterY, DOCK.z + 8);
    basin.renderOrder = 2; group.add(basin);
  }
  // rapids foam discs (instanced, material pulses)
  const foamMat = new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.36, depthWrite: false });
  {
    const spots = [];
    for (let i = 4; i < samples.length - 4 && spots.length < 44; i += 2) {
      const slope = Math.abs(samples[i + 3].y - samples[i - 3].y);
      if (slope > 1.1 || (i % 18 === 0 && samples[i].t < 0.55)) spots.push(samples[i]);
    }
    const foam = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 10), foamMat, Math.max(1, spots.length));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(-Math.PI / 2, 0, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
    spots.forEach((s, i) => {
      e.z = rng() * Math.PI; q.setFromEuler(e);
      v.set(s.x + (rng() - 0.5) * 6, s.y + 0.09, s.z + (rng() - 0.5) * 6);
      sc.set(1.6 + rng() * 2.6, 0.9 + rng() * 1.4, 1);
      m.compose(v, q, sc); foam.setMatrixAt(i, m);
    });
    foam.renderOrder = 3; foam.frustumCulled = false;
    group.add(foam);
  }

  // --- instanced vegetation pockets: grass/reeds, flowers, rocks ---------
  {
    const grassPts = [], flowerPts = [], rockPts = [];
    const inRanch = (x, z) => x > 384 && x < 456 && z > -288 && z < -232;
    const inField = (x, z) => FIELDS.some((f) => dist2(x, z, f.x, f.z) < 30);
    // reeds along both banks
    for (let i = 0; i < 560; i++) {
      const s = samples[(rng() * samples.length) | 0];
      const a = rng() * Math.PI * 2, off = 6.5 + rng() * 5;
      const x = s.x + Math.cos(a) * off, z = s.z + Math.sin(a) * off;
      grassPts.push({ x, z, s: 1.5 + rng() * 1.3, reed: true });
    }
    const pockets = [
      [0, 120, 150], [-260, -180, 90], [420, -260, 110], [-230, 500, 80],
      [150, 60, 90], [-80, 300, 110], [300, 120, 120], [-420, 640, 90], [520, -120, 110],
    ];
    for (const [cx, cz, r] of pockets) {
      for (let i = 0; i < 150; i++) {
        const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * r;
        const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (inRanch(x, z) || inField(x, z)) continue;
        grassPts.push({ x, z, s: 0.7 + rng() * 0.9 });
        if (rng() < 0.45) flowerPts.push({ x: x + (rng() - 0.5) * 5, z: z + (rng() - 0.5) * 5, s: 0.7 + rng() * 0.8 });
        if (rng() < 0.16) rockPts.push({ x: x + (rng() - 0.5) * 9, z: z + (rng() - 0.5) * 9, s: 0.35 + rng() * 1.5, rock: true });
      }
    }
    for (let i = 0; i < 150; i++) { // bank rocks
      const s = samples[(rng() * samples.length) | 0];
      const a = rng() * Math.PI * 2, off = 6 + rng() * 7;
      rockPts.push({ x: s.x + Math.cos(a) * off, z: s.z + Math.sin(a) * off, s: 0.4 + rng() * 1.8, rock: true });
    }
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    const makeInst = (geo, pts, paint, yOff) => {
      const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true }), pts.length);
      pts.forEach((p, i) => {
        dummy.position.set(p.x, heightAt(p.x, p.z) + yOff * p.s, p.z);
        const tilt = p.rock ? 0.1 : 0.25;
        dummy.rotation.set((rng() - 0.5) * tilt, rng() * Math.PI * 2, (rng() - 0.5) * tilt);
        if (p.rock) dummy.scale.set(p.s * (0.85 + rng() * 0.55), p.s * 0.6, p.s * (0.8 + rng() * 0.45));
        else dummy.scale.set(p.s, p.s * (p.reed ? 1.9 : 1), p.s);
        dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
        im.setColorAt(i, paint(p, col));
      });
      im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      group.add(im); return im;
    };
    makeInst(new THREE.ConeGeometry(0.42, 1.15, 6), grassPts.slice(0, 1900),
      (p, c) => c.setHSL(p.reed ? 0.37 + rng() * 0.03 : 0.27 + rng() * 0.07, p.reed ? 0.5 : 0.55, 0.27 + rng() * 0.15), 0.5);
    makeInst(new THREE.IcosahedronGeometry(0.3, 0), flowerPts.slice(0, 750),
      (p, c) => c.setHSL([0.02, 0.09, 0.13, 0.85, 0.58][(rng() * 5) | 0], 0.8, 0.6), 0.3);
    makeInst(new THREE.DodecahedronGeometry(0.8, 0), rockPts.slice(0, 380),
      (p, c) => c.setHSL(0.07 + rng() * 0.03, 0.12 + rng() * 0.14, 0.36 + rng() * 0.18), 0.3);
  }

  // --- fishing-spot signs + bobbing marker floats --------------------------
  const spotFloats = [];
  function makeSign(x, z, ry, title, sub) {
    const g = new THREE.Group();
    const gy = heightAt(x, z);
    g.position.set(x, gy, z); g.rotation.y = ry;
    cyl(g, std(0x5d3d24, 0.92, { flatShading: false }), 0.09, 0.12, 2.55, 0, 1.24, 0, 10);
    const brace = box(g, std(0x5d3d24), 0.09, 1.5, 0.09, 0, 0.62, -0.42);
    brace.rotation.x = 0.62;
    for (const [ox, oz] of [[-0.34, 0.18], [0.36, -0.1], [0.02, 0.44]])
      ball(g, std(0x8d8578, 0.98, { flatShading: false }), 0.23, ox, 0.08, oz, 1, 0.6, 1);
    box(g, std(0x7d5833), 2.9, 1.25, 0.12, 0, 2.15, 0);
    for (const sy of [-1, 1]) box(g, std(0x5d3d24), 3.02, 0.13, 0.16, 0, 2.15 + sy * 0.66, 0.01);
    for (const sx of [-1, 1]) box(g, std(0x5d3d24), 0.13, 1.42, 0.16, sx * 1.48, 2.15, 0.01);
    const cap = box(g, std(0x8a6844), 3.25, 0.1, 0.46, 0, 2.92, 0.03);
    cap.rotation.x = -0.28;
    for (const sx of [-1.25, 1.25]) box(g, std(0x5d3d24), 0.08, 0.24, 0.08, sx, 2.8, -0.05);
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas'); c.width = 384; c.height = 168;
      const t = c.getContext('2d');
      t.fillStyle = '#5a3d22'; t.fillRect(0, 0, 384, 168);
      t.strokeStyle = '#f4c44e'; t.lineWidth = 6; t.strokeRect(8, 8, 368, 152);
      t.fillStyle = '#ffe9b0'; t.textAlign = 'center'; t.textBaseline = 'middle';
      let fs = 40;
      t.font = `bold ${fs}px Georgia, serif`;
      while (fs > 19 && t.measureText(title).width > 344) { fs -= 2; t.font = `bold ${fs}px Georgia, serif`; }
      t.fillText(title, 192, 58);
      let ss = 27;
      t.font = `${ss}px Georgia, serif`; t.fillStyle = '#f7e3c2';
      while (ss > 15 && t.measureText(sub).width > 344) { ss -= 1; t.font = `${ss}px Georgia, serif`; }
      t.fillText(sub, 192, 116);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.18),
        new THREE.MeshBasicMaterial({ map: tex }));
      face.position.set(0, 2.15, 0.075); g.add(face);
    }
    group.add(g); return g;
  }
  for (const spot of SPOTS) {
    const near = nearestSample(spot.x, spot.z).s;
    spot.wx = near.x; spot.wz = near.z; spot.wy = near.y;
    const ry = Math.atan2(spot.x - near.x, spot.z - near.z);
    makeSign(spot.x, spot.z, ry, spot.name, spot.sign);
    const f = new THREE.Group();
    ball(f, std(0xf2f2f2, 0.5), 0.17, 0, 0, 0);
    ball(f, std(0xd83a2e, 0.5), 0.15, 0, 0.13, 0);
    f.position.set(near.x, near.y + 0.12, near.z);
    group.add(f); spotFloats.push({ g: f, y: near.y + 0.12, ph: rng() * 6 });
  }
  makeSign(-206, 478, 2.4, 'Riverlight Dock', 'Rowboat moored — crocodiles about');

  // --- estuary swamp dressing (traces only; giants live elsewhere) --------
  const fogDiscs = [];
  {
    const cx = -470, cz = 690;
    const mud = new THREE.Mesh(new THREE.CircleGeometry(85, 26),
      new THREE.MeshStandardMaterial({ color: 0x54402a, transparent: true, opacity: 0.45, roughness: 1, depthWrite: false }));
    mud.rotation.x = -Math.PI / 2; mud.position.set(cx, heightAt(cx, cz) + 0.22, cz);
    mud.renderOrder = 1; group.add(mud);
    const fogMat = new THREE.MeshBasicMaterial({ color: 0xeaf4f2, transparent: true, opacity: 0.13, depthWrite: false });
    for (let i = 0; i < 10; i++) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(13 + rng() * 18, 20), fogMat);
      d.rotation.x = -Math.PI / 2;
      const a = rng() * Math.PI * 2, r = rng() * 65;
      d.position.set(cx + Math.cos(a) * r, heightAt(cx, cz) + 2 + rng() * 3.5, cz + Math.sin(a) * r);
      d.renderOrder = 4; group.add(d);
      fogDiscs.push({ g: d, x: d.position.x, ph: rng() * 6 });
    }
    const trunkM = std(0x4e3b28), leafM = std(0x2e5d3a), leafM2 = std(0x3a7048);
    for (let i = 0; i < 9; i++) { // mangrove-like trees with stilt roots
      const a = (i / 9) * Math.PI * 2 + rng() * 0.4, r = 30 + rng() * 48;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, gy = heightAt(x, z);
      const tree = new THREE.Group(); tree.position.set(x, gy, z); tree.rotation.y = rng() * 6;
      for (let k = 0; k < 5; k++) {
        const root = cyl(tree, trunkM, 0.07, 0.1, 2.4, Math.cos(k * 1.26) * 0.8, 0.9, Math.sin(k * 1.26) * 0.8, 6);
        root.rotation.z = Math.cos(k * 1.26) * 0.5; root.rotation.x = -Math.sin(k * 1.26) * 0.5;
      }
      const trunk = cyl(tree, trunkM, 0.28, 0.45, 5.5, 0, 4.2, 0, 8);
      trunk.rotation.z = (rng() - 0.5) * 0.22;
      ball(tree, leafM, 2.6, 0, 7.6, 0, 1.25, 0.72, 1.25);
      ball(tree, leafM2, 1.9, 1.6, 6.8, 0.7, 1.2, 0.7, 1.2);
      ball(tree, leafM, 1.7, -1.5, 6.9, -0.8, 1.2, 0.7, 1.2);
      ball(tree, leafM2, 1.35, 0.3, 8.6, -0.4, 1.15, 0.66, 1.15);
      for (let k = 0; k < 4; k++) { // hanging aerial roots
        cyl(tree, trunkM, 0.03, 0.05, 2.6, Math.cos(k * 1.7 + 0.5) * 2.1, 5.2, Math.sin(k * 1.7 + 0.5) * 2.1, 5);
      }
      group.add(tree);
    }
    // claw-marked trunks: pale slash scars
    for (const [x, z] of [[-438, 652], [-502, 668], [-462, 724]]) {
      const gy = heightAt(x, z), t = new THREE.Group();
      t.position.set(x, gy, z); t.rotation.y = rng() * 6;
      cyl(t, std(0x5d4630), 0.5, 0.75, 8, 0, 4, 0, 9);
      ball(t, leafM, 2.4, 0, 8.6, 0, 1.2, 0.75, 1.2);
      for (let k = 0; k < 4; k++) {
        const slash = box(t, std(0xe8dcc0, 0.95), 0.13, 2.6 - k * 0.25, 0.06, -0.45 + k * 0.3, 2.6, 0.62);
        slash.rotation.z = 0.42;
      }
      group.add(t);
    }
    // huge shed snakeskin draped over a fallen log
    const log = cyl(group, trunkM, 0.55, 0.65, 11, -448, heightAt(-448, 700) + 0.7, 700, 9);
    log.rotation.z = Math.PI / 2; log.rotation.y = 0.5;
    const skinM = new THREE.MeshStandardMaterial({ color: 0xd9e6c8, transparent: true, opacity: 0.85, roughness: 0.6, side: THREE.DoubleSide });
    for (let i = 0; i < 5; i++) {
      const seg = new THREE.Mesh(new THREE.TorusGeometry(1.5 - i * 0.12, 0.34, 7, 14, Math.PI * 1.25), skinM);
      seg.position.set(-452 + i * 2.1, heightAt(-448, 700) + 1.15, 698 + i * 1.05);
      seg.rotation.set(0.4, 0.5 + i * 0.22, 2.2);
      seg.castShadow = true; group.add(seg);
    }
    // half-sunk boat
    const wreck = new THREE.Group();
    wreck.position.set(-492, waterYAt(-492, 706) - 0.5, 706);
    wreck.rotation.set(0.12, 0.9, 0.38);
    box(wreck, std(0x6e5136), 2.3, 0.9, 6.4, 0, 0.45, 0);
    box(wreck, std(0x7d5f40), 2.5, 0.35, 6.6, 0, 0.95, 0);
    for (const side of [-1, 1]) for (const py of [0.28, 0.58]) {
      box(wreck, std(0x59422c), 0.06, 0.1, 6.3, side * 1.17, py, 0);
    }
    const wreckRail = box(wreck, std(0x59422c), 0.14, 0.16, 3.4, 1.18, 1.3, -1.2);
    wreckRail.rotation.x = 0.16;
    const mast = cyl(wreck, trunkM, 0.07, 0.1, 5.2, 0, 3.2, 0.6, 7); mast.rotation.z = 0.3;
    box(wreck, std(0xcfc4a8), 0.08, 2.2, 1.7, 0.75, 3.4, 0.6);
    for (const rz of [-2.4, -1.2, 0, 1.2, 2.4]) box(wreck, std(0x59422c), 2.36, 0.1, 0.16, 0, 1.16, rz);
    box(wreck, std(0x4a3520), 1.9, 0.08, 5.6, 0, 1.05, 0); // flooded interior floor
    const wreckOar = cyl(wreck, trunkM, 0.04, 0.04, 3.0, -1.5, 0.7, 0.8, 7);
    wreckOar.rotation.z = 1.15; wreckOar.rotation.x = 0.3;
    group.add(wreck);
  }

  // --- ranch: split-rail corrals, hay, trough ------------------------------
  const ranchY = heightAt(RANCH.x, RANCH.z);
  const railM = std(0x8a6844), postM = std(0x6e5136);
  function fenceRun(x1, z1, x2, z2) {
    const len = dist2(x1, z1, x2, z2), ry = Math.atan2(x2 - x1, z2 - z1);
    const posts = Math.max(2, Math.round(len / 6));
    const pts = [];
    for (let i = 0; i <= posts; i++) {
      const x = lerp(x1, x2, i / posts), z = lerp(z1, z2, i / posts);
      const gy = heightAt(x, z);
      pts.push([x, gy, z]);
      cyl(group, postM, 0.11, 0.14, 1.6, x, gy + 0.72, z, 9);
      cone(group, postM, 0.17, 0.2, x, gy + 1.6, z, 9); // weather cap
    }
    // Rails pitched between neighbouring posts so they stay seated on
    // sloping ground instead of floating at the ranch-centre height.
    for (let i = 0; i < posts; i++) {
      const [ax, ay, az] = pts[i], [bx, by, bz] = pts[i + 1];
      const span = Math.hypot(bx - ax, bz - az);
      for (const h of [0.45, 0.85, 1.25]) {
        const rail = box(group, railM, 0.15, 0.19,
          Math.hypot(span, by - ay) + 0.12,
          (ax + bx) / 2, (ay + by) / 2 + h, (az + bz) / 2, ry);
        rail.rotation.order = 'YXZ';
        rail.rotation.x = -Math.atan2(by - ay, span);
      }
    }
  }
  // cattle corral west, buffalo corral east, gate gap on buffalo south side
  fenceRun(388, -284, 420, -284); fenceRun(420, -284, 452, -284);
  fenceRun(388, -284, 388, -236); fenceRun(452, -284, 452, -236);
  fenceRun(420, -284, 420, -236);
  fenceRun(388, -236, 420, -236);
  fenceRun(420, -236, 432, -236); fenceRun(440, -236, 452, -236);
  // gate posts + hanging gate, swung open
  cyl(group, postM, 0.14, 0.16, 1.9, 432, heightAt(432, -236) + 0.9, -236, 8);
  cyl(group, postM, 0.14, 0.16, 1.9, 440, heightAt(440, -236) + 0.9, -236, 8);
  cone(group, postM, 0.2, 0.24, 432, heightAt(432, -236) + 1.95, -236, 7);
  cone(group, postM, 0.2, 0.24, 440, heightAt(440, -236) + 1.95, -236, 7);
  { const gate = new THREE.Group(); gate.position.set(432, ranchY, -236); gate.rotation.y = -0.85;
    for (const h of [0.45, 0.85, 1.25]) box(gate, railM, 0.12, 0.15, 7.6, 0, h, 3.8);
    box(gate, railM, 0.12, 1.25, 0.15, 0, 0.85, 7.4);
    box(gate, railM, 0.12, 1.25, 0.15, 0, 0.85, 0.25);
    const diag = box(gate, railM, 0.1, 0.14, 7.9, 0, 0.85, 3.85);
    diag.rotation.x = 0.102;
    for (const h of [0.45, 1.25]) box(gate, std(0x33363e, 0.55, { metalness: 0.55 }), 0.2, 0.12, 0.85, 0, h, 0.35);
    box(gate, std(0x33363e, 0.55, { metalness: 0.55 }), 0.2, 0.3, 0.14, 0, 1.05, 7.45); // latch
    group.add(gate); }
  { // hitching rails, hand pump and saddle stand outside the gate
    const gy = heightAt(436, -230.5);
    for (const [hx1, hx2] of [[424, 431], [441, 448]]) {
      for (const hx of [hx1, hx2]) {
        cyl(group, postM, 0.1, 0.13, 1.35, hx, heightAt(hx, -230.5) + 0.62, -230.5, 9);
        cone(group, postM, 0.16, 0.18, hx, heightAt(hx, -230.5) + 1.38, -230.5, 9);
      }
      const rail = box(group, railM, hx2 - hx1, 0.13, 0.13, (hx1 + hx2) / 2,
        (heightAt(hx1, -230.5) + heightAt(hx2, -230.5)) / 2 + 1.18, -230.5);
      rail.rotation.z = Math.atan2(heightAt(hx2, -230.5) - heightAt(hx1, -230.5), hx2 - hx1);
    }
    cyl(group, std(0x8c3a2e, 0.6, { metalness: 0.35, flatShading: false }), 0.17, 0.2, 1.15, 439.5, gy + 0.58, -229.2, 14);
    cyl(group, std(0x33363e, 0.55, { metalness: 0.55, flatShading: false }), 0.06, 0.06, 0.62, 439.5, gy + 1.02, -228.85, 10).rotation.x = Math.PI / 2.4;
    const pumpArm = box(group, std(0x33363e, 0.55, { metalness: 0.55 }), 0.07, 0.07, 1.05, 439.5, gy + 1.32, -229.55);
    pumpArm.rotation.x = -0.5;
    cyl(group, std(0x707880, 0.5, { metalness: 0.5, flatShading: false }), 0.3, 0.24, 0.45, 439.5, gy + 0.23, -228.45, 14);
    cyl(group, std(0x1d9db6, 0.25, { flatShading: false }), 0.26, 0.26, 0.05, 439.5, gy + 0.44, -228.45, 14);
    box(group, postM, 1.7, 0.12, 0.12, 433, gy + 1.18, -229.2); // saddle stand
    for (const sx of [-0.72, 0.72]) box(group, postM, 0.12, 1.18, 0.5, 433 + sx, gy + 0.59, -229.2);
    box(group, std(0x7a4a2c, 0.9), 0.95, 0.3, 0.62, 433, gy + 1.4, -229.2);
    box(group, std(0x8c3a2e, 0.9), 0.8, 0.14, 0.72, 433, gy + 1.28, -229.2);
  }
  makeSign(436, -232.5, Math.PI, 'Buffalo Bend Ranch', 'Cattle west · buffalo east');
  for (const [x, z] of [[398, -272], [406, -248], [444, -272], [430, -246]]) { // hay bales
    const bale = cyl(group, std(0xe0bc5e, 0.95, { flatShading: false }), 0.95, 0.95, 1.5, x, heightAt(x, z) + 0.92, z, 22);
    bale.rotation.z = Math.PI / 2; bale.rotation.y = rng() * 3;
    for (const off of [-0.45, 0, 0.45]) {
      const twine = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.028, 6, 28), std(0xa8763e, 0.95));
      twine.rotation.x = Math.PI / 2; twine.position.y = off; bale.add(twine);
    }
    for (const off of [-0.76, 0.76]) {
      const end = new THREE.Mesh(new THREE.CircleGeometry(0.8, 22), std(0xcfa54e, 0.95));
      end.rotation.x = off < 0 ? Math.PI / 2 : -Math.PI / 2; end.position.y = off; bale.add(end);
    }
  }
  for (const [x, z] of [[404, -260], [436, -262]]) { // water troughs
    const gy = heightAt(x, z);
    box(group, std(0x6e5136, 0.9), 3.5, 0.62, 1.35, x, gy + 0.42, z);
    for (const sz of [-1, 1]) box(group, std(0x8a6844, 0.9), 3.66, 0.14, 0.2, x, gy + 0.76, z + sz * 0.65);
    for (const sx of [-1, 1]) box(group, std(0x8a6844, 0.9), 0.2, 0.14, 1.5, x + sx * 1.73, gy + 0.76, z);
    for (const sx of [-1.2, 0, 1.2]) box(group, std(0x33363e, 0.6, { metalness: 0.5 }), 0.09, 0.64, 1.4, x + sx, gy + 0.42, z);
    for (const lx of [-1.45, 1.45]) for (const lz of [-0.45, 0.45]) {
      box(group, postM, 0.18, 0.34, 0.18, x + lx, gy + 0.14, z + lz);
    }
    const w = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.08),
      new THREE.MeshStandardMaterial({ color: 0x1d9db6, transparent: true, opacity: 0.82, roughness: 0.15, emissive: 0x06333e, emissiveIntensity: 0.35 }));
    w.rotation.x = -Math.PI / 2; w.position.set(x, gy + 0.74, z); group.add(w);
  }

  // --- cattle & buffalo -----------------------------------------------------
  function buildBovine(kind, bodyColor, patchColor, special) {
    const g = new THREE.Group();
    const s = kind === 'buffalo' ? 1.22 : 1.0;
    const bodyM = std(bodyColor, 0.95), darkM = std(0x2e2118, 0.95);
    const body = ball(g, bodyM, 1, 0, 1.32, 0, 0.78, 0.72, 1.28);
    if (kind === 'buffalo') ball(g, bodyM, 0.72, 0, 1.62, 0.72, 0.95, 0.8, 0.9); // shoulder hump
    if (patchColor) { ball(g, std(patchColor, 0.95), 0.62, 0.55, 1.42, -0.25, 0.55, 0.75, 1.0);
      ball(g, std(patchColor, 0.95), 0.5, -0.58, 1.3, 0.45, 0.5, 0.7, 0.85); }
    if (kind === 'cattle') ball(g, std(0xe8b8c4, 0.9), 0.34, 0, 0.78, -0.72, 1, 0.8, 1); // udder
    const head = new THREE.Group(); head.position.set(0, 1.5, 1.18); g.add(head);
    ball(head, bodyM, 0.52, 0, 0.05, 0.34, 0.78, 0.85, 1.05);
    box(head, std(kind === 'buffalo' ? 0x3a2c20 : 0xc98d7a, 0.9), 0.52, 0.42, 0.5, 0, -0.18, 0.82); // muzzle
    ball(head, darkM, 0.07, -0.3, 0.22, 0.62); ball(head, darkM, 0.07, 0.3, 0.22, 0.62); // eyes
    ball(head, darkM, 0.055, -0.14, -0.24, 1.08); ball(head, darkM, 0.055, 0.14, -0.24, 1.08); // nostrils
    if (kind === 'buffalo') cone(head, darkM, 0.16, 0.55, 0, -0.62, 0.55, 7).rotation.x = Math.PI; // chin beard
    else {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 6, 14), std(0x8c3a2e, 0.85));
      collar.position.set(0, -0.28, 0.02); collar.rotation.x = 0.5; head.add(collar);
      ball(head, std(0xe8b84b, 0.4, { emissive: 0x6e4a05, emissiveIntensity: 0.5 }), 0.11, -0.66, 0.18); // bell
    }
    for (const side of [-1, 1]) {
      const ear = box(head, bodyM, 0.42, 0.12, 0.26, side * 0.55, 0.28, 0.12);
      ear.rotation.z = side * -0.35;
      if (kind === 'buffalo') { // big swept horns
        const horn = cyl(head, std(0xd8cdb4, 0.7), 0.05, 0.11, 1.15, side * 0.78, 0.42, 0.18, 7);
        horn.rotation.z = side * 1.85; horn.rotation.x = -0.25;
      } else {
        const horn = cone(head, std(0xe6dcc4, 0.7), 0.09, 0.5, side * 0.42, 0.55, 0.15, 7);
        horn.rotation.z = side * -0.7;
      }
    }
    if (special) { // white forehead blaze + rope halter: the tameable one
      ball(head, std(0xf5efe2, 0.95), 0.34, 0, 0.34, 0.55, 0.8, 0.7, 0.8);
      const halter = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 6, 16), std(0xc23b2e, 0.8));
      halter.position.set(0, -0.12, 0.78); head.add(halter);
    }
    const legs = [];
    for (const [lx, lz] of [[-0.42, 0.72], [0.42, 0.72], [-0.42, -0.78], [0.42, -0.78]]) {
      const hip = new THREE.Group(); hip.position.set(lx, 0.98, lz); g.add(hip);
      cyl(hip, bodyM, 0.13, 0.1, 0.95, 0, -0.46, 0, 7);
      box(hip, darkM, 0.22, 0.14, 0.3, 0, -0.95, 0.04);
      legs.push(hip);
    }
    const tail = new THREE.Group(); tail.position.set(0, 1.72, -1.24); g.add(tail);
    const tailRod = cyl(tail, bodyM, 0.045, 0.035, 1.05, 0, -0.5, -0.08, 6); tailRod.rotation.x = 0.18;
    ball(tail, darkM, 0.13, 0, -1.05, -0.18, 1, 1.5, 1);
    g.scale.setScalar(s);
    group.add(g);
    return { g, head, tail, legs, kind, special: !!special, heading: rng() * 6.28,
      tx: 0, tz: 0, timer: rng() * 4, ph: rng() * 6.28, moving: 0, home: { x: 0, z: 0 },
      bounds: null };
  }
  const animals = [];
  const cattleCols = [[0x8a5a34, 0xf0e6d4], [0x5d3d24, null], [0xd8cfc0, 0x8a5a34], [0x3a2c20, 0xf0e6d4],
    [0xa8743f, null], [0x74522f, 0xe8dcc4], [0x4e3620, null], [0xc4a06a, 0x5d3d24]];
  cattleCols.forEach(([c, p], i) => {
    const a = buildBovine('cattle', c, p, false);
    a.home = { x: 396 + (i % 4) * 6, z: -274 + Math.floor(i / 4) * 20 };
    a.bounds = { x1: 391, x2: 417, z1: -281, z2: -239 };
    a.g.position.set(a.home.x, heightAt(a.home.x, a.home.z), a.home.z);
    a.tx = a.home.x; a.tz = a.home.z;
    animals.push(a);
  });
  let heroBuffalo = null;
  for (let i = 0; i < 6; i++) {
    const special = i === 0;
    const a = buildBovine('buffalo', special ? 0x33261c : [0x4a3826, 0x3c2e20, 0x55402c][i % 3], null, special);
    a.home = special ? { x: 436, z: -258 } : { x: 428 + (i % 3) * 8, z: -276 + Math.floor(i / 3) * 22 };
    a.bounds = { x1: 423, x2: 449, z1: -281, z2: -239 };
    a.g.position.set(a.home.x, heightAt(a.home.x, a.home.z), a.home.z);
    a.tx = a.home.x; a.tz = a.home.z;
    animals.push(a);
    if (special) heroBuffalo = a;
  }

  // --- crop fields + scarecrows ---------------------------------------------
  const fieldState = FIELDS.map((f) => {
    const g = new THREE.Group();
    const gy = heightAt(f.x, f.z);
    g.position.set(f.x, gy, f.z); g.rotation.y = f.ry;
    box(g, std(0x5d4630, 1), 34, 0.35, 22, 0, 0.1, 0); // tilled soil
    for (const sz of [-1, 1]) box(g, postM, 34.3, 0.42, 0.22, 0, 0.24, sz * 11.05);
    for (const sx of [-1, 1]) box(g, postM, 0.22, 0.42, 22.3, sx * 17.05, 0.24, 0);
    { // solar irrigation pump at the field corner
      cyl(g, postM, 0.07, 0.09, 1.5, -15.4, 0.95, 10.4, 8);
      const panel = box(g, std(0x1d3f6e, 0.32, { metalness: 0.35, flatShading: false }), 2.3, 0.1, 1.55, -15.4, 1.85, 10.4);
      panel.rotation.x = -0.48;
      box(g, std(0xb9c4cc, 0.5, { metalness: 0.4 }), 2.36, 0.07, 0.12, -15.4, 2.2, 9.72).rotation.x = -0.48;
      box(g, std(0x4a5a63, 0.7), 0.85, 1.0, 0.65, -13.9, 0.72, 10.4);
      ball(g, std(0x53e9ff, 0.3, { emissive: 0x1d7f99, emissiveIntensity: 1.2, flatShading: false }), 0.07, -13.9, 1.05, 10.76);
      const pipe = cyl(g, std(0x707880, 0.5, { metalness: 0.45, flatShading: false }), 0.09, 0.09, 29, 0.5, 0.42, 10.55, 10);
      pipe.rotation.z = Math.PI / 2;
      for (const px of [-10, -3, 4, 11]) {
        cyl(g, std(0x707880, 0.5, { metalness: 0.45 }), 0.045, 0.045, 0.85, px, 0.75, 10.55, 8);
        cone(g, std(0xb9c4cc, 0.4, { metalness: 0.5, flatShading: false }), 0.14, 0.18, px, 1.24, 10.55, 10);
      }
    }
    for (let i = 0; i < 6; i++) {
      box(g, std(i % 2 ? 0xd9a83c : 0x7fae3f, 0.95), 32, 0.34, 2.5, 0, 0.36, -8.8 + i * 3.55);
      if (i < 5) box(g, std(0x4a3520, 1), 32, 0.16, 0.9, 0, 0.3, -7.02 + i * 3.55); // furrow
    }
    // scarecrow
    const sc = new THREE.Group(); sc.position.set(10, 0, 6); sc.rotation.y = 0.6;
    cyl(sc, postM, 0.08, 0.1, 3.1, 0, 1.55, 0, 7);
    const arms = cyl(sc, postM, 0.06, 0.06, 2.4, 0, 2.35, 0, 6); arms.rotation.z = Math.PI / 2;
    box(sc, std(0x3f6ea8, 0.95), 0.85, 1.15, 0.4, 0, 2.05, 0); // shirt
    for (const sx of [-1, 1]) {
      cyl(sc, std(0x5d4a63, 0.95), 0.13, 0.16, 1.35, sx * 0.2, 0.85, 0, 8); // trouser legs
      cone(sc, std(0xe3c26a, 0.95), 0.15, 0.45, sx * 0.2, 0.16, 0, 7).rotation.x = Math.PI;
    }
    for (const by of [1.8, 2.05, 2.3]) ball(sc, std(0x2c2620, 0.8, { flatShading: false }), 0.045, 0, by, 0.22);
    cyl(sc, std(0x8c3a2e, 0.9, { flatShading: false }), 0.64, 0.64, 0.09, 0, 3.22, 0, 16); // hat band
    box(sc, std(0x8c3a2e, 0.95), 0.5, 0.18, 0.46, 0, 2.62, 0); // scarf
    for (const side of [-1, 1]) cone(sc, std(0xe3c26a, 0.95), 0.16, 0.55, side * 1.3, 2.3, 0, 7).rotation.z = side * 1.25; // straw hands
    ball(sc, std(0xe3c26a, 0.95), 0.34, 0, 2.95, 0); // straw head
    cyl(sc, std(0xcfa54e, 0.95), 0.62, 0.62, 0.07, 0, 3.18, 0, 12); // hat brim
    cone(sc, std(0xd9a83c, 0.95), 0.42, 0.42, 0, 3.4, 0, 10); // hat crown
    g.add(sc);
    group.add(g);
    makeSign(f.x + 14, f.z + 13, f.ry + 2.6, f.id === 'amber' ? 'Amberfield Fields' : 'Buffalo Bend Fields',
      'Harvest when golden — regrows daily');
    return { ...f, g, ready: true };
  });
  // crop tufts, one instanced mesh across both fields (scale = readiness)
  const tuftBase = [];
  for (const f of fieldState) {
    for (let i = 0; i < 90; i++) {
      const lx = (rng() - 0.5) * 31, lz = -8.8 + ((rng() * 6) | 0) * 3.55 + (rng() - 0.5) * 1.6;
      const cos = Math.cos(f.ry), sin = Math.sin(f.ry);
      tuftBase.push({ f, x: f.x + lx * cos + lz * sin, z: f.z - lx * sin + lz * cos, s: 0.8 + rng() * 0.7, rot: rng() * 6 });
    }
  }
  const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.34, 1.25, 6),
    new THREE.MeshStandardMaterial({ color: 0xe8c04a, roughness: 0.95, flatShading: true }), tuftBase.length);
  tufts.frustumCulled = false; group.add(tufts);
  function refreshTufts() {
    const d = new THREE.Object3D();
    tuftBase.forEach((t, i) => {
      const k = t.f.ready ? 1 : 0.22;
      d.position.set(t.x, heightAt(t.x, t.z) + 0.62 * t.s * k + 0.25, t.z);
      d.rotation.set(0, t.rot, 0); d.scale.set(t.s, t.s * k, t.s);
      d.updateMatrix(); tufts.setMatrixAt(i, d.matrix);
    });
    tufts.instanceMatrix.needsUpdate = true;
  }
  const todayKey = () => { const c = calendar(); return `${c.year}-${c.month}-${c.day}`; };
  function refreshFields() {
    let changed = false;
    for (const f of fieldState) {
      const ready = R.fields[f.id] !== todayKey();
      if (ready !== f.ready) { f.ready = ready; changed = true; }
    }
    if (changed) refreshTufts();
  }
  fieldState.forEach((f) => { f.ready = R.fields[f.id] !== todayKey(); });
  refreshTufts();

  // --- ordinary crocodiles ---------------------------------------------------
  function buildCroc(x, z) {
    const g = new THREE.Group();
    const hide = std(0x4a5d3a, 0.85), hideD = std(0x37482c, 0.9);
    ball(g, hide, 1, 0, 0, 0, 0.85, 0.42, 2.1); // back, half-submerged
    box(g, hide, 0.95, 0.42, 1.7, 0, 0.02, 2.3); // snout
    box(g, hideD, 0.8, 0.18, 1.5, 0, -0.22, 2.35); // jaw
    for (const side of [-1, 1]) {
      ball(g, hideD, 0.2, side * 0.34, 0.42, 1.55); // eye bumps
      ball(g, std(0x14100c, 0.4), 0.1, side * 0.34, 0.56, 1.6); // eyes
      ball(g, hideD, 0.09, side * 0.22, 0.26, 3.05); // nostrils
      for (let i = 0; i < 4; i++) cone(g, hideD, 0.16, 0.34, side * 0.3, 0.42, 0.9 - i * 0.85, 5); // back ridges
    }
    for (let i = 0; i < 3; i++) ball(g, hide, 0.7 - i * 0.17, 0, -0.02, -2.1 - i * 1.05, 0.72, 0.36, 1.15); // tail
    for (let i = 0; i < 6; i++) cone(g, hideD, 0.13, 0.3, 0, 0.44 - i * 0.03, 1.1 - i * 0.72, 5); // centre scutes
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      cone(g, std(0xf2ead2, 0.6), 0.045, 0.16, side * 0.46, -0.08, 1.75 + i * 0.42, 5).rotation.x = Math.PI; // teeth
    }
    const y = waterYAt(x, z);
    g.position.set(x, y + 0.02, z);
    group.add(g);
    return { g, home: { x, z }, heading: rng() * 6.28, state: 'idle', t: rng() * 5,
      cooldown: 0, warned: 0, ph: rng() * 6 };
  }
  const crocs = [buildCroc(214, 402), buildCroc(-118, 498), buildCroc(-262, 566), buildCroc(-392, 648)];

  // --- rowboat ----------------------------------------------------------------
  function buildBoatMesh() {
    const g = new THREE.Group();
    const hullM = std(0x8a5a34, 0.85), trimM = std(0x5d3d24, 0.85);
    box(g, hullM, 2.1, 0.75, 5.0, 0, 0.38, -0.3);
    box(g, std(0x7a4e2c, 0.9), 1.86, 0.3, 4.7, 0, 0.06, -0.3); // keel shadow board
    const bow = box(g, hullM, 1.5, 0.75, 1.9, 0, 0.42, 2.85); bow.rotation.y = Math.PI / 4; bow.scale.set(1, 1, 0.72);
    box(g, trimM, 2.14, 0.8, 0.16, 0, 0.42, -2.82); // stern transom
    for (const side of [-1, 1]) {
      const rail = box(g, trimM, 0.18, 0.22, 5.4, side * 1.08, 0.82, 0);
      rail.rotation.z = side * -0.16;
      box(g, std(0x2e7a7a, 0.8), 0.05, 0.16, 4.95, side * 1.06, 0.52, -0.3); // painted waterline stripe
      for (const py of [0.24, 0.68]) box(g, std(0x6e4525, 0.9), 0.04, 0.07, 4.95, side * 1.06, py, -0.3); // plank seams
    }
    box(g, std(0x4a3520, 0.95), 1.78, 0.07, 4.55, 0, 0.79, -0.3); // interior floor
    for (const rz of [-2.2, -1.2, 0.4, 2.1]) box(g, trimM, 1.82, 0.06, 0.14, 0, 0.84, rz); // floor ribs
    for (const side of [-1, 1]) box(g, std(0x6e4525, 0.9), 0.12, 0.3, 4.7, side * 0.94, 0.72, -0.3); // inner strakes
    for (const bz of [-0.5, 1.35]) {
      box(g, trimM, 1.9, 0.15, 0.55, 0, 0.97, bz); // bench, clear of the hull top
      box(g, std(0x8a6844, 0.9), 1.94, 0.05, 0.6, 0, 1.06, bz);
      for (const side of [-1, 1]) box(g, trimM, 0.14, 0.32, 0.44, side * 0.78, 0.82, bz);
    }
    box(g, std(0xd9a83c, 0.9), 0.8, 0.55, 0.8, -0.45, 1.1, -1.7); // cargo crate on the floor
    for (const cy of [0.93, 1.27]) box(g, trimM, 0.86, 0.09, 0.86, -0.45, cy, -1.7); // crate slats
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 8, 22), std(0xc9b083, 0.95, { flatShading: false }));
    coil.rotation.x = Math.PI / 2; coil.position.set(0.55, 0.9, -1.75); coil.castShadow = true; g.add(coil); // rope coil
    const bowDeck = box(g, trimM, 1.52, 0.1, 1.52, 0, 0.84, 2.85);
    bowDeck.rotation.y = Math.PI / 4; bowDeck.scale.set(1, 1, 0.72);
    const stem = cyl(g, trimM, 0.07, 0.09, 1.15, 0, 0.72, 3.62, 9);
    stem.rotation.x = 0.52; // prow stem
    ball(g, std(0xd9a83c, 0.7, { flatShading: false }), 0.11, 0, 1.28, 3.86);
    for (const side of [-1, 1]) { // gunwale rails sweeping into the bow
      const gr = box(g, trimM, 0.16, 0.15, 1.75, side * 0.56, 0.92, 3.12, side * -0.72);
      gr.rotation.x = -0.07;
      cyl(g, std(0x33363e, 0.55, { metalness: 0.55, flatShading: false }), 0.045, 0.045, 0.34, side * 1.1, 1.05, -0.4, 8); // oarlock
      ball(g, std(0x33363e, 0.55, { metalness: 0.55, flatShading: false }), 0.07, side * 1.1, 1.24, -0.4);
    }
    box(g, trimM, 2.2, 0.14, 0.16, 0, 0.86, -2.86); // transom cap
    box(g, std(0x2e7a7a, 0.8), 1.5, 0.34, 0.06, 0, 0.58, -2.92); // name board
    cyl(g, trimM, 0.05, 0.06, 2.1, 0.85, 1.6, -2.35, 9); // lantern pole
    ball(g, std(0xffc46b, 0.35, { emissive: 0xcc7a1a, emissiveIntensity: 1.4, flatShading: false }), 0.19, 0.85, 2.72, -2.35);
    for (const [ox, oz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]])
      box(g, std(0x33363e, 0.5, { metalness: 0.6 }), 0.04, 0.46, 0.04, 0.85 + ox, 2.72, -2.35 + oz);
    cone(g, std(0x33363e, 0.5, { metalness: 0.6, flatShading: false }), 0.3, 0.24, 0.85, 3.06, -2.35, 14); // lantern cap
    cyl(g, std(0x33363e, 0.5, { metalness: 0.6, flatShading: false }), 0.23, 0.25, 0.09, 0.85, 2.48, -2.35, 14); // lantern base
    for (const side of [-1, 1]) {
      const oar = cyl(g, trimM, 0.045, 0.045, 3.0, side * 1.35, 0.55, -0.4, 6);
      oar.rotation.z = side * -1.15; oar.rotation.x = 0.25;
      const blade = box(g, trimM, 0.9, 0.3, 0.05, side * 2.66, 1.14, -0.72);
      blade.rotation.z = side * 0.43; blade.rotation.x = 0.25;
    }
    group.add(g);
    return g;
  }
  const boatMesh = buildBoatMesh();
  const boat = { aboard: false, x: R.boat.x, z: R.boat.z, heading: R.boat.heading, speed: 0, shallowWarn: 0 };
  function syncBoatMesh(t) {
    const x = boat.aboard ? P.pos.x : boat.x, z = boat.aboard ? P.pos.z : boat.z;
    const bob = Math.sin(t * 1.7) * 0.07;
    boatMesh.position.set(x, waterYAt(x, z) + 0.12 + bob, z);
    boatMesh.rotation.set(Math.sin(t * 1.3) * 0.02, boat.heading, Math.sin(t * 1.7 + 1) * 0.03);
  }
  // wake foam pool
  const wake = [];
  for (let i = 0; i < 22; i++) {
    const d = new THREE.Mesh(new THREE.CircleGeometry(1, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    d.rotation.x = -Math.PI / 2; d.visible = false; d.renderOrder = 3;
    group.add(d); wake.push({ g: d, life: 0 });
  }
  let wakeTimer = 0;

  // --- fishing rod, line, bobber, splash rings, leaping fish ------------------
  const rod = new THREE.Group(); rod.visible = false; group.add(rod);
  {
    const shaft = cyl(rod, std(0x6e5136, 0.7), 0.022, 0.045, 3.1, 0, 1.05, 0.95, 6);
    shaft.rotation.x = 0.98;
    cyl(rod, std(0x3a2c20, 0.9), 0.055, 0.055, 0.55, 0, 0.12, -0.05, 7).rotation.x = 0.98;
    ball(rod, std(0xc23b2e, 0.6), 0.09, 0.14, 0.32, 0.28); // reel
  }
  const bobber = new THREE.Group(); bobber.visible = false; group.add(bobber);
  ball(bobber, std(0xf2f2f2, 0.5), 0.16, 0, 0, 0);
  ball(bobber, std(0xd83a2e, 0.5), 0.14, 0, 0.13, 0);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xf7e3c2, transparent: true, opacity: 0.85 }));
  line.visible = false; line.frustumCulled = false; group.add(line);
  const splashRings = [];
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 22),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    r.rotation.x = -Math.PI / 2; r.visible = false; r.renderOrder = 3;
    group.add(r); splashRings.push({ g: r, t: 1e9 });
  }
  function splash(x, y, z, big) {
    splashRings.forEach((r, i) => {
      r.g.position.set(x, y + 0.1, z); r.g.visible = true;
      r.t = -i * 0.14; r.big = big ? 3.2 : 1.7;
    });
  }
  const leapFish = new THREE.Group(); leapFish.visible = false; group.add(leapFish);
  {
    const gold = std(0xf4c44e, 0.35, { emissive: 0x8a5a08, emissiveIntensity: 0.55 });
    ball(leapFish, gold, 0.5, 0, 0, 0, 0.36, 0.48, 1.15);
    const tailFin = cone(leapFish, gold, 0.34, 0.65, 0, 0, -0.85, 6);
    tailFin.rotation.x = -Math.PI / 2; tailFin.scale.set(0.25, 1, 1);
    cone(leapFish, gold, 0.2, 0.42, 0, 0.34, -0.05, 5);
    ball(leapFish, std(0x14100c, 0.4), 0.07, 0.16, 0.1, 0.42);
    ball(leapFish, std(0x14100c, 0.4), 0.07, -0.16, 0.1, 0.42);
  }
  const leap = { active: false, t: 0, dur: 1.15, from: new THREE.Vector3(), to: new THREE.Vector3(), loop: false, timer: 0 };
  function startLeap(from, to, loop) {
    leap.from.copy(from); leap.to.copy(to); leap.t = 0; leap.active = true; leap.loop = !!loop;
    leapFish.visible = true;
  }
  // lasso ring + rope for taming / staging
  const lasso = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 7, 22), std(0xd9b878, 0.9));
  lasso.visible = false; group.add(lasso);
  const ropeGeo = new THREE.BufferGeometry();
  ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
  const rope = new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: 0xd9b878, transparent: true, opacity: 0.9 }));
  rope.visible = false; rope.frustumCulled = false; group.add(rope);
  // A real tube so the lasso rope reads at screenshot distance (a 1px
  // line vanished against the grass).
  const ropeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 6), std(0xe8cc8f, 0.9));
  ropeTube.visible = false; ropeTube.frustumCulled = false; group.add(ropeTube);

  // --- gameplay state ---------------------------------------------------------
  const fish = { phase: 'idle', spot: null, t: 0, biteAt: 0, window: 0, progress: 0,
    tension: 0, strength: 1, species: null, kg: 0, objTimer: 0, staged: false };
  const tame = { active: false, phase: 'wait', t: 0, cueAt: 0, round: 0, misses: 0, cooldown: 0, staged: false };
  let clock = 0, lastPress = -1, fieldTimer = 0;

  function pickSpecies(spot) {
    const c = calendar();
    const night = c.hour >= 20 || c.hour < 5;
    const fullMoonish = c.day >= 13 && c.day <= 16;
    const r = Math.random();
    if (fullMoonish && (spot.kind === 'lake' || spot.kind === 'swamp') && r < 0.09) return 'Golden Koi';
    if (night && r < 0.42) return 'Night Catfish';
    if (spot.kind === 'river') return r < 0.78 ? 'River Trout' : 'Steppe Carp';
    if (spot.kind === 'lake') return r < 0.72 ? 'Lake Bass' : 'Steppe Carp';
    if (spot.kind === 'swamp') return r < 0.55 ? 'Night Catfish' : 'Steppe Carp';
    return r < 0.62 ? 'Steppe Carp' : 'Lake Bass';
  }
  function castTarget(spot) {
    return new THREE.Vector3(spot.wx + (Math.random() - 0.5) * 3, spot.wy + 0.1, spot.wz + (Math.random() - 0.5) * 3);
  }
  function startCast(spot) {
    fish.spot = spot; fish.phase = 'wait'; fish.t = 0;
    fish.biteAt = 2 + Math.random() * 4;
    fish.species = pickSpecies(spot);
    const [lo, hi] = SPECIES[fish.species].w;
    fish.kg = +(lo + Math.pow(Math.random(), 1.6) * (hi - lo)).toFixed(2);
    fish.strength = clamp(0.55 + fish.kg / 6, 0.55, 1.9);
    bobber.position.copy(castTarget(spot));
    bobber.visible = true; rod.visible = true; line.visible = true;
    splash(bobber.position.x, bobber.position.y, bobber.position.z, false);
    P.heading = Math.atan2(spot.wx - P.pos.x, spot.wz - P.pos.z);
    objective(`Fishing at ${spot.name} — wait for the bite… (E reels in)`, 9000);
    say(`Cast into ${spot.name}. Patience, surveyor.`, 2600);
  }
  function endFishing(msg) {
    fish.phase = 'idle'; fish.staged = false;
    bobber.visible = false; rod.visible = false; line.visible = false;
    if (msg) say(msg, 3400);
  }
  function triggerBite() {
    fish.phase = 'bite'; fish.window = 0.9;
    splash(bobber.position.x, bobber.position.y, bobber.position.z, true);
    say('Bite! Press E now!', 1400);
    objective('BITE! Press E to hook the fish!', 1600);
  }
  function catchFish() {
    const sp = fish.species, kg = fish.kg;
    R.catchLog[sp] = (R.catchLog[sp] || 0) + 1;
    R.totalFish += 1;
    store.goods.fish += 1;
    if (!R.biggest || kg > R.biggest.kg) R.biggest = { species: sp, kg };
    try { ctx.gainXp && ctx.gainXp(SPECIES[sp].xp); } catch (e) { /* optional */ }
    startLeap(bobber.position.clone(),
      new THREE.Vector3(P.pos.x, P.pos.y + 1.2, P.pos.z), false);
    endFishing(`Caught a ${sp} — ${kg.toFixed(2)} kg! (+${SPECIES[sp].xp} XP, V = catch journal)`);
    objective(`Caught: ${sp} ${kg.toFixed(2)} kg — fish in pack: ${store.goods.fish}`, 5200);
    save();
  }
  function pressFishing() {
    if (fish.phase === 'wait') { endFishing('Reeled in. The river keeps its secrets a little longer.'); return true; }
    if (fish.phase === 'bite') {
      fish.phase = 'tension'; fish.progress = 0.12; fish.tension = 0.35; fish.t = 0; fish.objTimer = 0;
      say('Hooked! Press E to reel — ease off when tension runs high!', 3000);
      objective('Reel! Press E in bursts — do not snap the line', 4000);
      return true;
    }
    if (fish.phase === 'tension') {
      fish.progress += 0.16 / fish.strength;
      fish.tension += 0.1 + fish.strength * 0.035;
      splash(bobber.position.x, bobber.position.y, bobber.position.z, false);
      if (fish.tension >= 1) { endFishing('The line snapped! That one was too strong, or reeled too hard.'); }
      else if (fish.progress >= 1) catchFish();
      return true;
    }
    return false;
  }

  // --- buffalo taming ---------------------------------------------------------
  function startTame() {
    if (tame.cooldown > 0) { say('The buffalo is still wary. Give it a little time.', 3000); return; }
    tame.active = true; tame.phase = 'wait'; tame.t = 0; tame.round = 0; tame.misses = 0;
    tame.cueAt = 1.3 + Math.random() * 1.4;
    lasso.visible = true; rope.visible = true;
    objective('Tame the buffalo — press E the instant you hear NOW (3 rounds)', 12000);
    say('Easy now… watch the buffalo. Press E only on NOW.', 3600);
  }
  function endTame(msg) {
    tame.active = false; tame.staged = false;
    lasso.visible = false; rope.visible = false;
    if (msg) say(msg, 4200);
  }
  function finishTame() {
    R.buffalo.tamed = true; R.buffalo.follow = true;
    if (!R.buffalo.name) R.buffalo.name = 'Boulder';
    endTame(null);
    objective(`${R.buffalo.name} the buffalo trusts you now — E near it toggles follow / stay`, 8000);
    save();
    openNaming();
  }
  function pressTame() {
    if (!tame.active) return false;
    if (tame.phase === 'cue') {
      tame.round += 1;
      splash(heroBuffalo.g.position.x, heroBuffalo.g.position.y + 0.4, heroBuffalo.g.position.z, false);
      if (tame.round >= 3) { finishTame(); return true; }
      say(`Round ${tame.round} of 3 — the rope holds. Again, on NOW.`, 2800);
      objective(`Tame the buffalo — round ${tame.round + 1} of 3, press E on NOW`, 9000);
      tame.phase = 'wait'; tame.t = 0; tame.cueAt = 1.2 + Math.random() * 1.5;
      return true;
    }
    tame.misses += 1;
    say('Too soon! The buffalo stamps and shakes the rope loose.', 2800);
    if (tame.misses >= 3) { tame.cooldown = 20; endTame('The buffalo wins this round. Let it calm down, then try again.'); }
    else { tame.t = 0; tame.cueAt = 1.4 + Math.random() * 1.4; }
    return true;
  }
  function openNaming() {
    const names = ['Boulder', 'Meridian', 'Dustfall', 'Solace'];
    if (!ctx.ui || !ctx.ui.open) { say(`You named the buffalo ${R.buffalo.name}.`, 4200); return; }
    const html = `<p>The great buffalo lowers its head and breathes against your palm. It is yours to name.</p>
      <p>${names.map((n) => `<button data-name="${n}" style="margin:2px;padding:6px 12px;cursor:pointer">${n}</button>`).join('')}</p>
      <p><input id="rr-buffalo-name" maxlength="16" value="${esc(R.buffalo.name)}" style="padding:6px 10px;font-size:16px" aria-label="Buffalo name">
      <button id="rr-buffalo-confirm" style="padding:6px 14px;cursor:pointer">Name the buffalo</button></p>`;
    try {
      ctx.ui.open('Name your buffalo', html, (root, close) => {
        const input = root.querySelector('#rr-buffalo-name');
        root.querySelectorAll('[data-name]').forEach((b) => b.addEventListener('click', () => { if (input) input.value = b.dataset.name; }));
        const confirm = root.querySelector('#rr-buffalo-confirm');
        if (confirm) confirm.addEventListener('click', () => {
          const v = (input && input.value || '').trim().slice(0, 16);
          if (v) R.buffalo.name = v;
          save(); close();
          say(`${R.buffalo.name} will follow you on land. E near ${R.buffalo.name} toggles follow / stay at the ranch.`, 5200);
        });
      });
    } catch (e) { say(`You named the buffalo ${R.buffalo.name}.`, 4200); }
  }

  // --- catch journal (KeyV) -----------------------------------------------------
  function openJournal() {
    if (!ctx.ui || !ctx.ui.open) {
      say(`Catch journal: ${R.totalFish} fish caught. Fish in pack: ${store.goods.fish}, crops: ${store.goods.crop}.`, 5200);
      return;
    }
    if (ctx.ui.isOpen && ctx.ui.isOpen()) { ctx.ui.close(); return; }
    const rows = Object.keys(SPECIES).map((sp) =>
      `<tr><td>${sp}</td><td style="text-align:right">${R.catchLog[sp] || 0}</td></tr>`).join('');
    const html = `<p><b>Riverlight catch journal</b> — ${R.totalFish} fish landed all told.</p>
      <table style="width:100%;border-collapse:collapse">${rows}</table>
      <p>${R.biggest ? `Biggest catch: <b>${esc(R.biggest.species)}</b>, ${R.biggest.kg.toFixed(2)} kg.` : 'No catch yet — cast at a signed fishing spot with E.'}</p>
      <p>Pack: ${store.goods.fish} fish · ${store.goods.crop} crop bundles.<br>
      ${R.buffalo.tamed ? `Buffalo partner: <b>${esc(R.buffalo.name)}</b> (${R.buffalo.follow ? 'following' : 'staying at Buffalo Bend'}).` : 'The white-blazed buffalo at Buffalo Bend is still wild.'}<br>
      Golden Koi rise only near the full moon (days 13–16) at Stillwater Bend and the estuary. Catfish bite at night.</p>`;
    try { ctx.ui.open('Catch Journal', html, () => {}); } catch (e) { /* panel optional */ }
  }

  // --- boat boarding --------------------------------------------------------------
  function boardBoat() {
    boat.aboard = true; boat.speed = 0; // keep moored heading; player turns by rowing
    P.pos.x = boat.x; P.pos.z = boat.z;
    P.pos.y = waterYAt(boat.x, boat.z) + 0.6;
    P.heading = boat.heading; P.pose = 'sit';
    if (P.vel) P.vel.set(0, 0, 0);
    objective('Rowboat — WASD to row the lake and river, E near shore to step off', 8000);
    say('Aboard. The river road is yours, surveyor.', 3200);
  }
  function canAlight() {
    if (dist2(P.pos.x, P.pos.z, DOCK.x, DOCK.z) < 20) return true;
    const pd = distToPath(P.pos.x, P.pos.z);
    if (pd > 9 && pd < 30) return true;
    const ld = dist2(P.pos.x, P.pos.z, LAKE.x, LAKE.z);
    return ld > 195 && ld < 265;
  }
  function alightBoat() {
    boat.aboard = false; boat.speed = 0;
    boat.x = P.pos.x; boat.z = P.pos.z; boat.heading = P.heading;
    R.boat = { x: boat.x, z: boat.z, heading: boat.heading };
    // step toward the nearest bank: away from path centre / lake centre
    const near = nearestSample(P.pos.x, P.pos.z).s;
    let dx = P.pos.x - near.x, dz = P.pos.z - near.z;
    if (Math.hypot(dx, dz) < 2) { dx = P.pos.x - LAKE.x; dz = P.pos.z - LAKE.z; }
    const L = Math.hypot(dx, dz) || 1;
    P.pos.x += (dx / L) * 7; P.pos.z += (dz / L) * 7;
    P.pos.y = heightAt(P.pos.x, P.pos.z);
    P.pose = 'stand';
    if (P.vel) P.vel.set(0, 0, 0);
    say('Ashore. The boat waits where you left it.', 3200);
    save();
  }

  function pressE() {
    const now = (typeof performance !== 'undefined' ? performance.now() : clock * 1000);
    if (now - lastPress < 160) return; // interact action + key() may both fire
    lastPress = now;
    if (fish.phase !== 'idle') { pressFishing(); return; }
    if (tame.active) pressTame();
  }

  // --- contract: interact ---------------------------------------------------------
  function interact() {
    const px = P.pos.x, pz = P.pos.z;
    if (fish.phase !== 'idle') {
      const label = fish.phase === 'wait' ? 'E — Reel in (waiting for a bite…)'
        : fish.phase === 'bite' ? 'E — HOOK IT NOW!' : 'E — Reel! (ease off at high tension)';
      return { label, action: pressE, dist: 0 };
    }
    if (tame.active) {
      return { label: tame.phase === 'cue' ? 'E — NOW! Lasso!' : `E — Wait for NOW… (round ${tame.round + 1}/3)`,
        action: pressE, dist: dist2(px, pz, heroBuffalo.g.position.x, heroBuffalo.g.position.z) };
    }
    if (boat.aboard) {
      return canAlight()
        ? { label: 'E — Step ashore (leave the boat here)', action: alightBoat, dist: 0 }
        : { label: 'Row closer to a bank or dock to step off', action: () => say('Too deep here — row toward a bank, the dock, or the lake shore.', 3000), dist: 0 };
    }
    const cands = [];
    const boatD = dist2(px, pz, boat.x, boat.z);
    if (boatD < 8) cands.push({ label: 'E — Board the rowboat', action: boardBoat, dist: boatD });
    const bufD = dist2(px, pz, heroBuffalo.g.position.x, heroBuffalo.g.position.z);
    if (bufD < 11) {
      if (!R.buffalo.tamed) cands.push({ label: 'E — Tame the white-blazed buffalo (lasso timing)', action: startTame, dist: bufD });
      else cands.push({
        label: R.buffalo.follow ? `E — Ask ${R.buffalo.name} to stay at the ranch` : `E — Ask ${R.buffalo.name} to follow you`,
        action: () => {
          R.buffalo.follow = !R.buffalo.follow; save();
          say(R.buffalo.follow ? `${R.buffalo.name} lumbers after you.` : `${R.buffalo.name} settles back into the corral.`, 3600);
        }, dist: bufD });
    }
    for (const spot of SPOTS) {
      const d = dist2(px, pz, spot.x, spot.z);
      if (d < 10) cands.push({ label: `E — Cast a line at ${spot.name}`, action: () => startCast(spot), dist: d });
    }
    for (const f of fieldState) {
      const d = dist2(px, pz, f.x, f.z);
      if (d < 24) cands.push({
        label: f.ready ? `E — Harvest ${f.name} (+3 crop bundles)` : `${f.name} is regrowing — come back tomorrow`,
        action: () => {
          if (!f.ready) { say('Green shoots only. The field needs another day.', 3200); return; }
          f.ready = false; R.fields[f.id] = todayKey();
          store.goods.crop += 3; refreshTufts(); save();
          try { ctx.gainXp && ctx.gainXp(8); } catch (e) { /* optional */ }
          say(`Harvested 3 crop bundles. Pack now holds ${store.goods.crop}.`, 4000);
          objective(`Crop bundles in pack: ${store.goods.crop} — Amberfield pays best for produce`, 5200);
        }, dist: d });
    }
    cands.sort((a, b) => a.dist - b.dist);
    return cands[0] || null;
  }

  function key(code) {
    if (code === 'KeyV') { openJournal(); return true; }
    if (code === 'KeyE' && (fish.phase !== 'idle' || tame.active)) { pressE(); return true; }
    return false;
  }

  // --- contract: boat movement ------------------------------------------------------
  function moveOverride(dt, input, camYaw) {
    if (!boat.aboard) return false;
    input = input || { forward: 0, strafe: 0, boost: false };
    const sin = Math.sin(camYaw || 0), cos = Math.cos(camYaw || 0);
    const wishX = input.strafe * cos - input.forward * sin;
    const wishZ = -input.strafe * sin - input.forward * cos;
    const wishLen = Math.hypot(wishX, wishZ);
    const maxSpeed = input.boost ? 15 : 10.5;
    if (wishLen > 0.1) {
      const target = Math.atan2(wishX, wishZ);
      boat.heading += clamp(angDiff(target, boat.heading), -dt * 1.5, dt * 1.5);
      boat.speed = Math.min(maxSpeed, boat.speed + dt * 7);
    } else {
      boat.speed = Math.max(0, boat.speed - dt * 5);
    }
    if (boat.speed > 0.05 && dt > 0) {
      const nx = P.pos.x + Math.sin(boat.heading) * boat.speed * dt;
      const nz = P.pos.z + Math.cos(boat.heading) * boat.speed * dt;
      if (navigable(nx, nz)) { P.pos.x = nx; P.pos.z = nz; }
      else {
        // try sliding along each axis before giving up
        if (navigable(nx, P.pos.z)) P.pos.x = nx;
        else if (navigable(P.pos.x, nz)) P.pos.z = nz;
        else {
          boat.speed = 0;
          if (clock > boat.shallowWarn) { boat.shallowWarn = clock + 4; say('Too shallow — the hull scrapes gravel. Turn back to deep water.', 3200); }
        }
      }
    }
    P.pos.y = waterYAt(P.pos.x, P.pos.z) + 0.6 + Math.sin(clock * 1.7) * 0.07;
    P.heading = boat.heading; P.pose = 'sit';
    if (P.vel) P.vel.set(Math.sin(boat.heading) * boat.speed, 0, Math.cos(boat.heading) * boat.speed);
    boat.x = P.pos.x; boat.z = P.pos.z;
    const rig = ctx.player && ctx.player.rigs && ctx.player.rigs[P.mode || 'walk'];
    if (rig) { rig.position.copy(P.pos); rig.rotation.y = P.heading; }
    return true;
  }

  // --- per-frame step -----------------------------------------------------------------
  function stepAnimal(a, dt, t) {
    const pos = a.g.position;
    let speed = 0;
    const isHero = a === heroBuffalo;
    if (isHero && (tame.active || tame.staged)) {
      // stand alert, face the player, head high
      const want = Math.atan2(P.pos.x - pos.x, P.pos.z - pos.z);
      a.heading += clamp(angDiff(want, a.heading), -dt * 2.2, dt * 2.2);
      a.head.rotation.x = lerp(a.head.rotation.x, -0.12 + Math.sin(t * 2.4) * 0.05, dt * 4);
    } else if (isHero && R.buffalo.tamed && R.buffalo.follow && !boat.aboard) {
      const d = dist2(pos.x, pos.z, P.pos.x, P.pos.z);
      if (d > 7) {
        const want = Math.atan2(P.pos.x - pos.x, P.pos.z - pos.z);
        a.heading += clamp(angDiff(want, a.heading), -dt * 2.4, dt * 2.4);
        speed = d > 55 ? 13.5 : d > 22 ? 8.5 : 5.2;
        pos.x += Math.sin(a.heading) * speed * dt;
        pos.z += Math.cos(a.heading) * speed * dt;
      }
      a.head.rotation.x = lerp(a.head.rotation.x, speed > 0.5 ? 0.05 : 0.55 + Math.sin(t * 0.9 + a.ph) * 0.3, dt * 3);
    } else {
      a.timer -= dt;
      const d = dist2(pos.x, pos.z, a.tx, a.tz);
      if (d < 1.6 || a.timer <= 0) {
        a.timer = 4 + rng() * 7;
        if (rng() < 0.55) { a.tx = pos.x; a.tz = pos.z; } // graze in place
        else if (isHero && R.buffalo.tamed) { // stay near home corral
          a.tx = a.home.x + (rng() - 0.5) * 16; a.tz = a.home.z + (rng() - 0.5) * 16;
        } else {
          a.tx = lerp(a.bounds.x1 + 3, a.bounds.x2 - 3, rng());
          a.tz = lerp(a.bounds.z1 + 3, a.bounds.z2 - 3, rng());
        }
      }
      if (d > 1.6) {
        const want = Math.atan2(a.tx - pos.x, a.tz - pos.z);
        a.heading += clamp(angDiff(want, a.heading), -dt * 1.8, dt * 1.8);
        speed = 1.35;
        pos.x += Math.sin(a.heading) * speed * dt;
        pos.z += Math.cos(a.heading) * speed * dt;
      }
      const graze = speed > 0.1 ? 0.08 : 0.62 + Math.sin(t * 0.8 + a.ph) * 0.34;
      a.head.rotation.x = lerp(a.head.rotation.x, graze, dt * 2.5);
    }
    a.moving = lerp(a.moving, speed, Math.min(1, dt * 5));
    pos.y = heightAt(pos.x, pos.z);
    a.g.rotation.y = a.heading;
    const swing = Math.sin(t * (2.2 + a.moving * 0.9) + a.ph) * clamp(a.moving / 5, 0.06, 0.62);
    a.legs[0].rotation.x = swing; a.legs[3].rotation.x = swing;
    a.legs[1].rotation.x = -swing; a.legs[2].rotation.x = -swing;
    a.tail.rotation.z = Math.sin(t * 2.6 + a.ph * 2) * 0.45;
    a.tail.rotation.x = Math.sin(t * 1.7 + a.ph) * 0.12;
  }

  function stepCroc(c, dt, t) {
    const pos = c.g.position;
    const guardian = !!(store.legends && store.legends.guardian);
    const d = dist2(pos.x, pos.z, P.pos.x, P.pos.z);
    c.cooldown = Math.max(0, c.cooldown - dt);
    let speed = 0, want = c.heading;
    if (guardian && d < 38) {
      // a tamed river giant escorts the player: ordinary crocs flee
      want = Math.atan2(pos.x - P.pos.x, pos.z - P.pos.z);
      speed = 6.5; c.state = 'flee';
    } else if (c.state === 'lunge') {
      c.t -= dt; speed = 13;
      want = Math.atan2(P.pos.x - pos.x, P.pos.z - pos.z);
      if (d < 2.6 && !c.bit) {
        c.bit = true;
        try { ctx.damage && ctx.damage(12, 'crocodile'); } catch (e) { /* optional */ }
        say('Crocodile bite! Get to high ground!', 3600);
      }
      if (c.t <= 0) { c.state = 'retreat'; c.t = 2.2; c.cooldown = 7; }
    } else if (c.state === 'retreat' || c.state === 'flee') {
      c.t = (c.t || 0) - dt; speed = 5;
      want = Math.atan2(c.home.x - pos.x, c.home.z - pos.z);
      if (dist2(pos.x, pos.z, c.home.x, c.home.z) < 3 || c.t <= -4) c.state = 'idle';
    } else {
      c.t -= dt;
      if (c.t <= 0) { c.t = 5 + rng() * 6; c.heading += (rng() - 0.5) * 1.6; }
      speed = 0.55; want = c.heading;
      if (dist2(pos.x, pos.z, c.home.x, c.home.z) > 20) { // home leash: never drift away for good
        want = Math.atan2(c.home.x - pos.x, c.home.z - pos.z); speed = 1.4;
      }
      const wading = !boat.aboard && P.pos.y < waterYAt(P.pos.x, P.pos.z) + 1.7
        && (distToPath(P.pos.x, P.pos.z) < 15 || dist2(P.pos.x, P.pos.z, LAKE.x, LAKE.z) < 235);
      if (wading && d < 14 && c.cooldown <= 0) { // slow stalk toward a wading player
        want = Math.atan2(P.pos.x - pos.x, P.pos.z - pos.z); speed = 1.7;
      }
      if (d < 13 && wading && clock > c.warned) {
        c.warned = clock + 9;
        say('Crocodile eyes in the water — back away from the bank!', 3400);
      }
      if (d < 7 && wading && c.cooldown <= 0) {
        c.state = 'lunge'; c.t = 0.55; c.bit = false;
        splash(pos.x, waterYAt(pos.x, pos.z), pos.z, true);
        say('The crocodile lunges!', 2200);
      }
    }
    c.heading += clamp(angDiff(want, c.heading), -dt * 2.6, dt * 2.6);
    if (speed > 0) {
      pos.x += Math.sin(c.heading) * speed * dt;
      pos.z += Math.cos(c.heading) * speed * dt;
    }
    const alert = d < 15 ? 0.22 : 0;
    pos.y = waterYAt(pos.x, pos.z) + 0.02 + alert + Math.sin(t * 1.4 + c.ph) * 0.05;
    c.g.rotation.y = c.heading;
    c.g.rotation.z = Math.sin(t * 1.1 + c.ph) * 0.03;
  }

  function step(dt, elapsed) {
    dt = clamp(dt || 0, 0, 0.1);
    clock += dt;
    const t = Number.isFinite(elapsed) ? elapsed : clock;
    if (riverTex) riverTex.offset.y -= dt * 0.55;
    foamMat.opacity = 0.42 + Math.sin(t * 2.2) * 0.14;
    for (const f of fogDiscs) f.g.position.x = f.x + Math.sin(t * 0.07 + f.ph) * 7;
    for (const f of spotFloats) {
      f.g.position.y = f.y + Math.sin(t * 2 + f.ph) * 0.09;
      f.g.rotation.z = Math.sin(t * 1.6 + f.ph) * 0.18;
    }
    fieldTimer -= dt;
    if (fieldTimer <= 0) { fieldTimer = 2; refreshFields(); }
    tame.cooldown = Math.max(0, tame.cooldown - dt);

    for (const a of animals) stepAnimal(a, dt, t);
    for (const c of crocs) stepCroc(c, dt, t);
    syncBoatMesh(t);
    // wake
    wakeTimer -= dt;
    if (boat.aboard && boat.speed > 2.2 && wakeTimer <= 0) {
      wakeTimer = 0.16;
      const w = wake.find((x) => x.life <= 0);
      if (w) {
        w.life = 1.4; w.g.visible = true;
        w.g.position.set(P.pos.x - Math.sin(boat.heading) * 3, waterYAt(P.pos.x, P.pos.z) + 0.14,
          P.pos.z - Math.cos(boat.heading) * 3);
        w.g.scale.setScalar(0.8);
      }
    }
    for (const w of wake) {
      if (w.life <= 0) continue;
      w.life -= dt;
      const k = 1 - Math.max(0, w.life) / 1.4;
      w.g.scale.setScalar(0.8 + k * 3.4);
      w.g.material.opacity = 0.5 * (1 - k);
      if (w.life <= 0) w.g.visible = false;
    }

    // fishing timers
    if (fish.phase === 'wait') {
      fish.t += dt;
      bobber.position.y = fish.spot.wy + 0.1 + Math.sin(t * 2.3) * 0.07;
      if (dist2(P.pos.x, P.pos.z, fish.spot.x, fish.spot.z) > 16 && !fish.staged) endFishing('You wandered from the spot — line reeled in.');
      else if (fish.t >= fish.biteAt) triggerBite();
    } else if (fish.phase === 'bite') {
      fish.window -= dt;
      bobber.position.y = fish.spot.wy - 0.12 + Math.sin(t * 14) * 0.05;
      if (fish.window <= 0 && !fish.staged) endFishing('Too slow — the fish stole the bait and vanished.');
      else if (fish.window <= 0) fish.window = 0.9; // staged shot keeps the bite alive
    } else if (fish.phase === 'tension') {
      fish.t += dt;
      const pull = Math.max(0, Math.sin(fish.t * 2.1)) * fish.strength;
      fish.tension = clamp(fish.tension + dt * (pull * 0.34 - 0.3), 0, 1.2);
      fish.progress = Math.max(0, fish.progress - dt * 0.008);
      bobber.position.y = fish.spot.wy + 0.05 + Math.sin(t * 9) * 0.09;
      if (Math.random() < dt * 1.6) splash(bobber.position.x, bobber.position.y, bobber.position.z, false);
      fish.objTimer -= dt;
      if (fish.objTimer <= 0) {
        fish.objTimer = 0.28;
        objective(`Reeling ${fish.species} — progress ${bar(fish.progress)}  tension ${bar(fish.tension)}${fish.tension > 0.78 ? '  EASE OFF!' : '  press E'}`, 900);
      }
      if (fish.tension >= 1) endFishing('The line snapped under the strain!');
      else if (fish.t > 16) endFishing('It shook the hook after a long fight. The river wins this one.');
    }
    if (rod.visible) {
      const fx = Math.sin(P.heading), fz = Math.cos(P.heading);
      rod.position.set(P.pos.x + fz * 0.35, P.pos.y + 1.15, P.pos.z - fx * 0.35);
      rod.rotation.y = P.heading;
      rod.rotation.x = fish.phase === 'tension' ? -0.22 - fish.tension * 0.3 : -0.05;
      const tip = new THREE.Vector3(P.pos.x + fx * 2.1, P.pos.y + 2.75, P.pos.z + fz * 2.1);
      const arr = lineGeo.attributes.position.array;
      arr[0] = tip.x; arr[1] = tip.y; arr[2] = tip.z;
      arr[3] = bobber.position.x; arr[4] = bobber.position.y + 0.15; arr[5] = bobber.position.z;
      lineGeo.attributes.position.needsUpdate = true;
    }
    for (const r of splashRings) {
      if (!r.g.visible) continue;
      r.t += dt;
      if (r.t < 0) { r.g.material.opacity = 0; continue; }
      const k = r.t / 0.85;
      if (k >= 1) { r.g.visible = false; r.g.material.opacity = 0; continue; }
      r.g.scale.setScalar(0.4 + k * (r.big || 1.7));
      r.g.material.opacity = 0.75 * (1 - k);
    }
    // leaping fish arc (catch celebration + staged loop)
    if (leap.active) {
      leap.t += dt / leap.dur;
      if (leap.t >= 1) {
        if (leap.loop) { leap.t = 0; }
        else { leap.active = false; leapFish.visible = false; }
      } else {
        const k = leap.t;
        leapFish.position.lerpVectors(leap.from, leap.to, k);
        leapFish.position.y += Math.sin(k * Math.PI) * 2.3;
        leapFish.rotation.y = Math.atan2(leap.to.x - leap.from.x, leap.to.z - leap.from.z);
        leapFish.rotation.x = Math.cos(k * Math.PI) * -0.85;
      }
    }

    // taming timers + lasso visuals
    if (tame.active) {
      tame.t += dt;
      if (tame.phase === 'wait' && tame.t >= tame.cueAt) {
        tame.phase = 'cue'; tame.t = 0;
        say('NOW!', 900);
        objective(`NOW! Press E — lasso round ${tame.round + 1} of 3`, 1400);
      } else if (tame.phase === 'cue' && tame.t > 0.75) {
        tame.misses += 1;
        if (tame.misses >= 3) { tame.cooldown = 20; endTame('The buffalo shakes free and trots off. Let it calm down, then try again.'); }
        else {
          say('Missed the moment — the rope slips. Watch for the next NOW.', 2800);
          tame.phase = 'wait'; tame.t = 0; tame.cueAt = 1.3 + Math.random() * 1.5;
        }
      }
    }
    if (!lasso.visible) ropeTube.visible = false;
    if (lasso.visible) {
      const bp = heroBuffalo.g.position;
      const pulse = tame.phase === 'cue' ? 1 + Math.sin(t * 16) * 0.1 : 1 + Math.sin(t * 3) * 0.05;
      lasso.position.set(bp.x + Math.sin(heroBuffalo.heading) * 1.7, bp.y + 2.0, bp.z + Math.cos(heroBuffalo.heading) * 1.7);
      lasso.rotation.set(0.5, heroBuffalo.heading, 0);
      lasso.scale.setScalar(pulse);
      const arr = ropeGeo.attributes.position.array;
      arr[0] = P.pos.x; arr[1] = P.pos.y + 1.5; arr[2] = P.pos.z;
      arr[3] = lasso.position.x; arr[4] = lasso.position.y; arr[5] = lasso.position.z;
      ropeGeo.attributes.position.needsUpdate = true;
      const _a = new THREE.Vector3(arr[0], arr[1], arr[2]);
      const _b = new THREE.Vector3(arr[3], arr[4], arr[5]);
      const _d = _b.clone().sub(_a); const _len = Math.max(0.01, _d.length());
      ropeTube.visible = rope.visible;
      ropeTube.position.copy(_a).addScaledVector(_d, 0.5);
      ropeTube.scale.set(1, _len, 1);
      ropeTube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _d.normalize());
    }
  }

  // --- contract: staging ---------------------------------------------------------------
  function stage(name) {
    if (name === 'buffalo') {
      // cowboy frame: player at the open gate, hero buffalo alert in the corral,
      // cattle + crop field behind; lasso rope already in the air
      heroBuffalo.g.position.set(426, heightAt(426, -252), -252);
      heroBuffalo.heading = Math.atan2(418 - 426, -240 + 252);
      heroBuffalo.head.rotation.x = -0.12;
      tame.staged = true; tame.active = false; tame.phase = 'cue'; tame.round = 1;
      lasso.visible = true; rope.visible = true;
      objective('Tame the white-blazed buffalo — round 2 of 3', 20000);
      return { pos: [420, -243], heading: Math.atan2(426 - 420, -252 + 243),
        camYaw: Math.atan2(426 - 420, -252 + 243) + Math.PI - 0.42, camPitch: 0.13, camDist: 10.5,
        camLook: 2.8, camSide: -1.4,
        objective: 'Tame the white-blazed buffalo — round 2 of 3',
        quest: { title: 'RANCH WORK', lines: [
          '★ Lasso timing — E on the NOW cue',
          '◆ Name it — follows or stays (E)',
          '📖 F1 Guide — partners & ranching',
        ] },
        target: { x: 426, z: -252 } };
    }
    if (name === 'fishing') {
      const spot = SPOTS[1]; // Stillwater Bend, golden water
      fish.spot = spot; fish.phase = 'bite'; fish.window = 0.9; fish.staged = true;
      fish.species = 'Golden Koi'; fish.kg = 2.4; fish.strength = 1.1;
      bobber.position.set(spot.wx, spot.wy + 0.1, spot.wz);
      bobber.visible = true; rod.visible = true; line.visible = true;
      splash(spot.wx, spot.wy, spot.wz, true);
      // crocodile eyes in the foreground water
      const c = crocs[0];
      c.g.position.set(spot.wx + 7, waterYAt(spot.wx + 7, spot.wz + 9) + 0.24, spot.wz + 9);
      c.heading = Math.atan2(spot.x - c.g.position.x, spot.z - c.g.position.z);
      c.state = 'idle'; c.cooldown = 999;
      startLeap(new THREE.Vector3(spot.wx - 2, spot.wy + 0.2, spot.wz - 1),
        new THREE.Vector3(spot.wx + 3, spot.wy + 0.2, spot.wz + 2), true);
      objective('Hook the Golden Koi — press E on the bite!', 20000);
      return { pos: [spot.x, spot.z], heading: Math.atan2(spot.wx - spot.x, spot.wz - spot.z),
        camYaw: Math.atan2(spot.x - spot.wx, spot.z - spot.wz) + 0.45,
        camPitch: 0.24, camDist: 15, objective: 'Hook the Golden Koi — press E on the bite!' };
    }
    return null;
  }

  const debug = {
    castNow() {
      let best = SPOTS[0], bd = 1e12;
      for (const s of SPOTS) { const d = dist2(P.pos.x, P.pos.z, s.x, s.z); if (d < bd) { bd = d; best = s; } }
      startCast(best); return best.id;
    },
    forceBite() {
      if (fish.phase === 'idle') debug.castNow();
      if (fish.phase === 'wait') triggerBite();
      return fish.phase;
    },
    boatState() { return { aboard: boat.aboard, x: boat.x, z: boat.z, heading: boat.heading, speed: boat.speed }; },
    buffaloState() {
      const p = heroBuffalo.g.position;
      return { name: R.buffalo.name, tamed: R.buffalo.tamed, follow: R.buffalo.follow, x: p.x, z: p.z, taming: tame.active, round: tame.round };
    },
    get boat() { return debug.boatState(); },
    get buffalo() { return debug.buffaloState(); },
    fishingState() { return { phase: fish.phase, spot: fish.spot && fish.spot.id, species: fish.species, kg: fish.kg, progress: fish.progress, tension: fish.tension }; },
    waterYAt, navigable, distToPath,
  };

  // perf: tiny parts (eyes, ears, posts, ridges) do not need shadow casting
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    o.geometry.computeBoundingSphere();
    const r = o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 1;
    const s = Math.max(Math.abs(o.scale.x), Math.abs(o.scale.y), Math.abs(o.scale.z));
    if (r * s < 0.38) o.castShadow = false;
  });
  syncBoatMesh(0);
  return { group, step, interact, key, moveOverride, debug, stage };
}
