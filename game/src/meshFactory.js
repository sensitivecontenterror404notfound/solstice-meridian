// Cached mesh/material factory: shared geometries and materials.
// HD defaults: smooth shading (callers opt into facets with
// {flatShading:true} for rock/canopy work), round parts get enough
// segments to read as turned/organic rather than polygonal, and
// envMapIntensity is preset so metals pick up scene.environment
// while cloth/wood/stone stay mostly diffuse-lit.
// Exports: std box ball cyl cone inkOutline
import * as THREE from '../vendor/three.module.min.js';

const mats = new Map(), geos = new Map();

export function std(c, r = 0.88, x = {}) {
  const k = c + '|' + r + '|' + JSON.stringify(x);
  if (!mats.has(k)) {
    const metal = x.metalness || 0;
    mats.set(k, new THREE.MeshStandardMaterial({
      color: c,
      roughness: r,
      metalness: metal,
      flatShading: false,
      // Metals need the environment to read as metal; dielectrics get
      // just enough env sheen to lift shadowed sides without washing out.
      envMapIntensity: metal > 0.4 ? 1.25 : metal > 0 ? 0.9 : 0.5,
      dithering: true,
      ...x,
    }));
  }
  return mats.get(k);
}

function geo(k, make) { if (!geos.has(k)) geos.set(k, make()); return geos.get(k); }
function put(p, g, m, x, y, z) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  p.add(o);
  return o;
}

export const box = (p, m, w, h, d, x, y, z, ry = 0) => {
  const o = put(p, geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), m, x, y, z);
  o.rotation.y = ry;
  return o;
};

// seg=0 (default) picks by radius: hair-thin poles stay cheap, anything
// hand-sized or larger gets 16 sides so highlights roll instead of stepping.
// An explicit seg from a caller is always honoured (e.g. octagonal plinths).
export const cyl = (p, m, rt, rb, h, x, y, z, seg = 0) => {
  const s = seg || (Math.max(rt, rb) < 0.055 ? 10 : 16);
  return put(p, geo(`c${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s)), m, x, y, z);
};
export const cone = (p, m, r, h, x, y, z, seg = 0) => {
  const s = seg || (r < 0.08 ? 10 : 16);
  return put(p, geo(`k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s)), m, x, y, z);
};
// Sphere density scales with radius: eyes/bolts/berries stay light,
// boulders, orbs and mist puffs get a clean 20x14 silhouette. Geometries
// are cached per radius, so the extra triangles are draw-time only and
// bounded by how many balls are actually on screen.
export const ball = (p, m, r, x, y, z, sx = 1, sy = 1, sz = 1) => {
  const [w, h] = r < 0.12 ? [12, 9] : r < 0.6 ? [16, 12] : [20, 14];
  const o = put(p, geo(`s${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h)), m, x, y, z);
  o.scale.set(sx, sy, sz);
  return o;
};

// Selective ink outline (inverted hull). Kept thin and warm-dark so it
// reads as a drawn edge, not a black shell: the caller's scale factor is
// compressed toward 1 (1.05 -> ~1.028, 1.04 -> ~1.022). Transparent,
// emissive-glow and already-outlined parts are skipped.
const inkMat = new THREE.MeshBasicMaterial({ color: 0x241a12, side: THREE.BackSide });
export function inkOutline(root, s = 1.05) {
  const t = 1 + (s - 1) * 0.55;
  const parts = [];
  root.traverse(o => { if (o.isMesh) parts.push(o); });
  for (const o of parts) {
    if (o.userData.__ink || o.material === inkMat) continue;
    const m = o.material;
    if (m && (m.transparent || m.isMeshBasicMaterial)) continue; // glass/glow/eyes
    o.geometry.computeBoundingSphere();
    if (o.geometry.boundingSphere.radius < 0.035) continue; // skip bolts/pins
    const c = new THREE.Mesh(o.geometry, inkMat);
    c.scale.setScalar(t);
    c.castShadow = c.receiveShadow = false;
    c.raycast = () => {};
    o.userData.__ink = true;
    o.add(c);
  }
}
