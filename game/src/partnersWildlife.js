// SOLSTICE MERIDIAN — Partners & Wildlife expansion (local build).
// Horse mount + tracking dog + scouting eagle, three short taming quests near
// Meridian Vale, naming with persisted nameplates, and a living ecosystem:
// deer herd, boar sounder, rabbits, wolf pack, territorial bear, mountain
// goats. Bow hunting (Q while pose==='bow') yields meat/hides/antlers/wool/
// horn into store.goods. Original low-poly articulated builders, shared
// materials/geometries via meshFactory, ~34 animals max, distance-culled AI.
// Coordinator contract: createPartnersWildlife(ctx) ->
//   {group, step, interact, key, moveOverride, debug, stage}
import * as THREE from '../vendor/three.module.min.js';
import { std, box, ball, cyl, cone } from './meshFactory.js';
import { heightAt, VILLAGE } from './worldHeightfield.js';
const sm = (c, r = 0.92) => std(c, r, { flatShading: false }); // smooth organic surfaces

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist2d = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
let seed = 20261224;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rr = (a, b) => a + rnd() * (b - a);
const cleanName = (s, fallback) => {
  const t = String(s == null ? '' : s).replace(/[<>&"'`]/g, '').trim().slice(0, 18);
  return t || fallback;
};
const SUGGESTIONS = {
  horse: ['Solace', 'Amber', 'Bramble', 'Northwind'],
  dog: ['Pepper', 'Scout', 'Rowan', 'Biscuit'],
  eagle: ['Vesper', 'Altair', 'Sable', 'Zephyr'],
};
const SPECIES_LABEL = { deer: 'deer', boar: 'wild boar', rabbit: 'rabbit', wolf: 'wolf', bear: 'bear', goat: 'mountain goat' };
const LOOT = {
  deer: { meat: 2, hides: 1, antlers: 1, xp: 18 },
  boar: { meat: 3, hides: 1, xp: 22 },
  rabbit: { meat: 1, xp: 6 },
  wolf: { meat: 1, hides: 1, xp: 26 },
  bear: { meat: 4, hides: 2, xp: 60 },
  goat: { meat: 2, wool: 1, horn: 1, xp: 20 },
};

// ---------- articulated low-poly animal builders (forward = +Z) ----------
function leg(parent, mat, dark, x, z, legLen, thick) {
  const pivot = new THREE.Group(); pivot.position.set(x, legLen, z); parent.add(pivot);
  ball(pivot, mat, thick * 0.72, 0, -legLen * 0.1, 0, 0.95, 1.45, 1.3); // shoulder/haunch into body
  const upper = cyl(pivot, mat, thick * 0.62, thick * 0.42, legLen * 0.6, 0, -legLen * 0.3, 0, 12); upper.scale.z = 1.28; // tapered thigh/forearm
  const shin = cyl(pivot, mat, thick * 0.4, thick * 0.33, legLen * 0.52, 0, -legLen * 0.74, 0, 12); shin.scale.z = 1.18; // cannon/shin
  const hoof = cyl(pivot, dark, thick * 0.44, thick * 0.5, legLen * 0.16, 0, -legLen + legLen * 0.08, thick * 0.18, 12); hoof.scale.z = 1.5; // hoof/paw, sole at y=0
  return pivot;
}
// spec: len wid hei leg neck head colours + feature flags
function buildQuadruped(s) {
  const g = new THREE.Group();
  const bodyG = new THREE.Group(); g.add(bodyG);
  const mBody = sm(s.body), mBelly = sm(s.belly ?? s.body), mDark = sm(s.dark ?? 0x2b2018, 0.85), mEye = sm(0x1a120c, 0.32);
  const bodyY = s.leg + s.hei / 2;
  const body = ball(bodyG, mBody, 0.5, 0, bodyY, 0, s.wid, s.hei, s.len);
  ball(bodyG, mBelly, 0.5, 0, bodyY - s.hei * 0.22, s.len * 0.04, s.wid * 0.82, s.hei * 0.7, s.len * 0.86);
  if (s.hump) ball(bodyG, mBody, 0.5, 0, bodyY + s.hei * 0.34, s.len * 0.18, s.wid * 0.78, s.hei * 0.5, s.len * 0.4);
  if (s.mane) { const mane = ball(bodyG, mDark, 0.5, 0, bodyY + s.hei * 0.5 + s.neck * 0.3, s.len * 0.43, s.wid * 0.17, s.neck * 0.98, s.wid * 0.36); mane.rotation.x = 0.5; } // rounded crest hugging the neck
  if (s.bristles) for (let i = 0; i < 7; i++) { const b = cone(bodyG, mDark, s.wid * 0.09, s.hei * 0.3, 0, bodyY + s.hei * 0.52, s.len * (0.34 - i * 0.113), 7); b.rotation.x = -0.35; }
  const headPivot = new THREE.Group();
  headPivot.position.set(0, bodyY + s.hei * 0.32, s.len * 0.46); bodyG.add(headPivot);
  ball(headPivot, mBody, s.wid * 0.3, 0, -s.hei * 0.04, -s.len * 0.02, 0.9, 1, 1.1); // chest into neck
  const neck = cyl(headPivot, mBody, s.wid * 0.2, s.wid * 0.28, s.neck * 1.08, 0, s.neck * 0.3, s.neck * 0.22, 14);
  neck.rotation.x = 0.5; neck.scale.z = 1.18; // oval tapered neck into chest and skull
  const hy = s.neck * 0.62, hz = s.neck * 0.5;
  const head = ball(headPivot, mBody, s.head * 0.5, 0, hy, hz, 1, 0.95, 1.25);
  const snout = ball(headPivot, s.snoutMat ? sm(s.snoutMat, 0.8) : mBelly, s.head * 0.31, 0, hy - s.head * 0.16, hz + s.head * (s.longSnout ? 1.05 : 0.85), 1, 0.88, s.longSnout ? 2.42 : 1.53);
  ball(headPivot, mEye, s.head * 0.16, 0, hy - s.head * 0.05, hz + s.head * (s.longSnout ? 1.85 : 1.35), 1, 0.8, 0.8); // nose
  for (const sx of [-1, 1]) {
    ball(headPivot, mEye, s.head * 0.11, sx * s.head * 0.42, hy + s.head * 0.18, hz + s.head * 0.42, 1, 1, 0.6); // eye
    if (s.ears === 'point') { const eh = s.earH ?? 0.62; const e = cone(headPivot, mBody, s.head * 0.2, s.head * eh, sx * s.head * 0.34, hy + s.head * (0.41 + eh / 2), hz - s.head * 0.1, 8); e.rotation.z = -sx * 0.18; e.scale.z = 0.62; const inner = cone(headPivot, mBelly, s.head * 0.11, s.head * eh * 0.62, sx * s.head * 0.36, hy + s.head * (0.44 + eh * 0.31), hz - s.head * 0.02, 7); inner.rotation.z = -sx * 0.18; inner.scale.z = 0.4; }
    else if (s.ears === 'flop') { const e = ball(headPivot, mDark, s.head * 0.5, sx * s.head * 0.55, hy - s.head * 0.12, hz - s.head * 0.05, 0.2, 0.88, 0.46); e.rotation.z = sx * 0.2; }
    else if (s.ears === 'round') { ball(headPivot, mBody, s.head * 0.19, sx * s.head * 0.38, hy + s.head * 0.48, hz - s.head * 0.15, 1, 1, 0.55); ball(headPivot, mBelly, s.head * 0.11, sx * s.head * 0.38, hy + s.head * 0.48, hz - s.head * 0.05, 1, 1, 0.4); }
    else if (s.ears === 'long') { const e = ball(headPivot, mBody, s.head * 0.5, sx * s.head * 0.26, hy + s.head * 1.15, hz - s.head * 0.12, 0.22, 1.72, 0.36); e.rotation.x = -0.28; e.rotation.z = -sx * 0.14; const inner = ball(headPivot, sm(0xe8a7b8, 0.8), s.head * 0.5, sx * s.head * 0.26, hy + s.head * 1.12, hz + s.head * 0.03, 0.11, 1.3, 0.12); inner.rotation.x = -0.28; inner.rotation.z = -sx * 0.14; }
    if (s.antlers) {
      const a1 = cyl(headPivot, sm(0xd9c39a, 0.75), 0.035, 0.055, s.head * 2.1, sx * s.head * 0.42, hy + s.head * 1.25, hz - s.head * 0.25, 8);
      a1.rotation.z = -sx * 0.42; a1.rotation.x = 0.28;
      const a2 = cyl(headPivot, sm(0xd9c39a, 0.75), 0.025, 0.04, s.head * 1.1, sx * s.head * 0.85, hy + s.head * 1.7, hz - s.head * 0.05, 7);
      a2.rotation.z = -sx * 0.95; a2.rotation.x = -0.3;
      const a3 = cyl(headPivot, sm(0xd9c39a, 0.75), 0.02, 0.032, s.head * 0.85, sx * s.head * 0.62, hy + s.head * 1.55, hz + s.head * 0.28, 7);
      a3.rotation.x = 0.85; a3.rotation.z = -sx * 0.3;
    }
    if (s.horns) {
      const h1 = cyl(headPivot, sm(0x8a7a63, 0.7), 0.045, 0.07, s.head * 1.0, sx * s.head * 0.36, hy + s.head * 0.78, hz - s.head * 0.18, 9);
      h1.rotation.x = -0.7; h1.rotation.z = -sx * 0.22;
      const h2 = cyl(headPivot, sm(0x8a7a63, 0.7), 0.03, 0.045, s.head * 0.62, sx * s.head * 0.5, hy + s.head * 1.02, hz - s.head * 0.72, 8);
      h2.rotation.x = -1.9; h2.rotation.z = -sx * 0.15;
    }
    if (s.tusks) { const t = cone(headPivot, sm(0xf2ead2, 0.55), s.head * 0.11, s.head * 0.62, sx * s.head * 0.38, hy - s.head * 0.3, hz + s.head * 1.02, 8); t.rotation.x = 0.45; t.rotation.z = -sx * 0.25; }
  }
  if (s.beard) cone(headPivot, mBelly, s.head * 0.18, s.head * 0.8, 0, hy - s.head * 0.68, hz + s.head * 0.72, 8).rotation.x = Math.PI;
  if (s.ruff) ball(headPivot, mBelly, s.head * 0.62, 0, hy - s.head * 0.08, hz - s.head * 0.3, 1.12, 1.05, 0.72); // cheek ruff
  if (s.spots) { // deer: pale rump cap + flank spots readable at distance
    ball(bodyG, mBelly, 0.5, 0, bodyY + s.hei * 0.08, -s.len * 0.42, s.wid * 0.66, s.hei * 0.66, s.len * 0.24);
    for (const sx of [-1, 1]) for (const zz of [-0.13, 0.1])
      ball(bodyG, mBelly, 0.5, sx * s.wid * 0.47, bodyY + s.hei * (zz < 0 ? 0.24 : 0.1), s.len * zz, s.wid * 0.1, s.hei * 0.15, s.len * 0.1);
  }
  if (s.saddleMark) ball(bodyG, mDark, 0.5, 0, bodyY + s.hei * 0.26, -s.len * 0.05, s.wid * 0.78, s.hei * 0.5, s.len * 0.72); // wolf dark saddle
  if (s.snoutDisc) { // brown boar rooting disc + nostrils (never pink farm-pig)
    const disc = cyl(headPivot, sm(0x8a6a58, 0.72), s.head * 0.3, s.head * 0.33, s.head * 0.17, 0, hy - s.head * 0.13, hz + s.head * 1.3, 14);
    disc.rotation.x = Math.PI / 2;
    for (const sx of [-1, 1]) ball(headPivot, mEye, s.head * 0.07, sx * s.head * 0.13, hy - s.head * 0.11, hz + s.head * 1.39, 1, 1.25, 0.5);
  }
  if (s.collar) { // partner dog: red collar seated on the neck + dark flank patch
    ball(bodyG, mDark, 0.5, s.wid * 0.45, bodyY + s.hei * 0.16, -s.len * 0.08, s.wid * 0.1, s.hei * 0.36, s.len * 0.36);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(s.wid * 0.31, 0.035, 8, 20), sm(0xb03a2e, 0.65));
    collar.position.set(0, s.neck * 0.34, s.neck * 0.24); collar.rotation.x = 1.08; collar.castShadow = false; headPivot.add(collar);
    ball(headPivot, sm(0xf4c44e, 0.35), 0.045, 0, s.neck * 0.1, s.neck * 0.62, 1, 1.15, 0.55); // tag
  }
  if (s.blaze) ball(headPivot, sm(0xf2e8d8, 0.9), s.head * 0.5, 0, hy + s.head * 0.02, hz + s.head * 0.95, 0.34, 0.5, 1.5); // horse face blaze
  const legs = [
    leg(bodyG, mBody, mDark, -s.wid * 0.32, s.len * 0.34, s.leg, s.wid * 0.24),
    leg(bodyG, mBody, mDark, s.wid * 0.32, s.len * 0.34, s.leg, s.wid * 0.24),
    leg(bodyG, mBody, mDark, -s.wid * 0.32, -s.len * 0.34, s.leg, s.wid * 0.27),
    leg(bodyG, mBody, mDark, s.wid * 0.32, -s.len * 0.34, s.leg, s.wid * 0.27),
  ];
  if (s.socks) legs.forEach((lp, i) => { const th = s.wid * (i < 2 ? 0.24 : 0.27); const sock = cyl(lp, sm(0xf2e8d8, 0.9), th * 0.42, th * 0.45, s.leg * 0.24, 0, -s.leg * 0.8, th * 0.1, 12); sock.scale.z = 1.3; });
  if (s.longFeet) for (const lp of [legs[2], legs[3]]) ball(lp, mBody, s.wid * 0.16, 0, -s.leg + s.wid * 0.09, s.wid * 0.2, 0.85, 0.55, 2.0); // rabbit hind feet, soles grounded
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, bodyY + s.hei * 0.22, -s.len * 0.42); bodyG.add(tailPivot);
  if (s.tail === 'long') { const t = cone(tailPivot, mDark, s.wid * 0.16, s.leg * 1.02, 0, -s.leg * 0.44, -s.wid * 0.13, 10); t.rotation.x = Math.PI + 0.18; }
  else if (s.tail === 'bushy') { const t = ball(tailPivot, mBody, 0.5, 0, -s.leg * 0.26, -s.len * 0.2, s.wid * 0.44, s.wid * 0.44, s.len * 0.48); t.rotation.x = -0.4; ball(tailPivot, mBelly, s.wid * 0.18, 0, -s.leg * 0.4, -s.len * 0.4, 1, 1, 1.4); } // pale tail tip
  else if (s.tail === 'wag') { const t = cyl(tailPivot, mBody, s.wid * 0.07, s.wid * 0.12, s.len * 0.46, 0, s.wid * 0.16, -s.len * 0.2, 9); t.rotation.x = -1.1; ball(tailPivot, mBelly, s.wid * 0.13, 0, s.wid * 0.3, -s.len * 0.42); }
  else if (s.tail === 'puff') ball(tailPivot, sm(0xffffff, 0.95), s.wid * 0.3, 0, -s.hei * 0.1, -s.len * 0.08);
  else if (s.tail === 'stub') ball(tailPivot, mBody, Math.min(s.wid * 0.2, 0.17), 0, 0, -s.len * 0.05);
  let saddle = null;
  if (s.saddle) {
    saddle = new THREE.Group(); saddle.position.set(0, bodyY + s.hei * 0.5, s.len * 0.02); bodyG.add(saddle);
    box(saddle, std(0x8a4b26), s.wid * 1.02, 0.12, s.len * 0.44, 0, 0, 0);                  // blanket
    for (const sx of [-1, 1]) { const drape = box(saddle, std(0x8a4b26), 0.07, s.hei * 0.42, s.len * 0.38, sx * s.wid * 0.5, -s.hei * 0.18, 0); drape.rotation.z = -sx * 0.28; }
    ball(saddle, sm(0x5d3319, 0.72), 0.5, 0, 0.13, 0, s.wid * 0.76, 0.3, s.len * 0.34);      // rounded seat on the blanket
    ball(saddle, sm(0x5d3319, 0.72), 0.5, 0, 0.25, s.len * 0.15, s.wid * 0.62, 0.36, 0.17); // pommel
    ball(saddle, sm(0x5d3319, 0.72), 0.5, 0, 0.27, -s.len * 0.15, s.wid * 0.66, 0.4, 0.17); // cantle
    box(saddle, std(0xc9a24e), s.wid * 0.78, 0.1, 0.1, 0, 0, -s.len * 0.225);               // brass trim
    for (const sx of [-1, 1]) {
      box(saddle, std(0x6e3f1e), 0.09, s.hei * 0.55, s.len * 0.2, sx * s.wid * 0.54, -s.hei * 0.32, -s.len * 0.1); // saddlebags, clear of stirrups
      box(saddle, sm(0x4a2c16, 0.8), 0.05, s.hei * 0.52, 0.09, sx * s.wid * 0.53, -s.hei * 0.3, s.len * 0.1);      // stirrup strap
      box(saddle, std(0x9aa0a6, 0.35, { flatShading: false, metalness: 0.7 }), 0.05, 0.16, 0.24, sx * s.wid * 0.55, -s.hei * 0.6, s.len * 0.1); // iron
    }
    const girth = new THREE.Mesh(new THREE.TorusGeometry(s.wid * 0.54, 0.035, 8, 26), sm(0x4a2c16, 0.8));
    girth.position.set(0, -s.hei * 0.5, s.len * 0.06); girth.scale.set(0.92, (s.hei / s.wid) * 0.98, 1); girth.castShadow = false; saddle.add(girth); // hides with the saddle
    const bridle = new THREE.Group(); bridle.visible = false; headPivot.add(bridle); saddle.userData.bridle = bridle;
    const noseband = new THREE.Mesh(new THREE.TorusGeometry(s.head * 0.34, 0.022, 7, 20), sm(0x4a2c16, 0.8));
    noseband.position.set(0, hy - s.head * 0.13, hz + s.head * 1.18); noseband.scale.y = 0.85; noseband.castShadow = false; bridle.add(noseband);
    box(bridle, sm(0x4a2c16, 0.8), s.head * 0.92, 0.045, 0.045, 0, hy + s.head * 0.34, hz + s.head * 0.42); // browband
    saddle.visible = false;
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = o === body || o === head; o.receiveShadow = false; } });
  return { group: g, bodyG, headPivot, legs, tailPivot, saddle, bodyY };
}
function buildEagle() {
  const g = new THREE.Group(); const bodyG = new THREE.Group(); g.add(bodyG);
  const mBody = sm(0x4a3421), mDark = sm(0x2e2015, 0.85), mWhite = sm(0xf5f1e6, 0.95), mGold = sm(0xe8a51c, 0.55);
  const body = ball(bodyG, mBody, 0.5, 0, 0.62, 0, 0.62, 0.58, 1.35);
  ball(bodyG, mWhite, 0.34, 0, 0.86, 0.62, 0.85, 0.85, 0.95);                              // white head
  ball(bodyG, mWhite, 0.3, 0, 0.8, 0.42, 0.78, 0.78, 0.78);                                // white neck collar
  ball(bodyG, mWhite, 0.5, 0, 0.6, -0.62, 0.5, 0.34, 0.5);                                 // tail coverts
  const beak = cone(bodyG, mGold, 0.115, 0.36, 0, 0.82, 0.98, 9); beak.rotation.x = Math.PI / 2 + 0.55; beak.scale.x = 0.82;
  const lowerBeak = cone(bodyG, sm(0xc47f14, 0.6), 0.07, 0.24, 0, 0.73, 0.92, 8); lowerBeak.rotation.x = Math.PI / 2 + 0.3; lowerBeak.scale.x = 0.8;
  for (const sx of [-1, 1]) { ball(bodyG, mDark, 0.055, sx * 0.2, 0.94, 0.82); ball(bodyG, mWhite, 0.018, sx * 0.228, 0.965, 0.862); ball(bodyG, mWhite, 0.09, sx * 0.17, 1.0, 0.79, 1.2, 0.42, 0.85); } // eye, glint, fierce brow
  const tail = ball(bodyG, mWhite, 0.5, 0, 0.58, -0.82, 0.68, 0.08, 0.58); tail.rotation.x = 0.05;
  box(bodyG, mDark, 0.58, 0.085, 0.1, 0, 0.575, -1.05); // dark tail tip band
  const wings = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.28, 0.78, 0.08); bodyG.add(pivot);
    const inner = ball(pivot, mBody, 0.5, sx * 0.57, 0, -0.02, 1.18, 0.11, 0.72); inner.rotation.y = sx * 0.1;   // rounded covert mass
    const outer = ball(pivot, mDark, 0.5, sx * 1.66, 0.02, -0.2, 1.28, 0.08, 0.52); outer.rotation.y = sx * 0.34; // tapered primary section
    for (let i = 0; i < 3; i++) { const f = ball(pivot, mDark, 0.5, sx * (2.08 + i * 0.09), 0.02, -0.4 - i * 0.15, 0.54, 0.055, 0.16); f.rotation.y = sx * (0.5 + i * 0.22); } // splayed feather tips
    wings.push(pivot);
  }
  for (const sx of [-1, 1]) { ball(bodyG, mBody, 0.16, sx * 0.18, 0.4, 0.16, 1, 1.3, 1.1); const t = cyl(bodyG, mGold, 0.05, 0.04, 0.38, sx * 0.18, 0.26, 0.18, 9); t.rotation.x = 0.3; for (const tx of [-0.06, 0, 0.06]) { const toe = cone(bodyG, mDark, 0.025, 0.16, sx * 0.18 + tx, 0.05, 0.22, 7); toe.rotation.x = Math.PI / 2 + 0.5; } }
  g.traverse(o => { if (o.isMesh) { o.castShadow = o === body; o.receiveShadow = false; } });
  return { group: g, bodyG, headPivot: bodyG, legs: [], tailPivot: tail, wings, saddle: null, bodyY: 0.62 };
}
const SPECS = {
  horse: { len: 2.55, wid: 0.84, hei: 0.95, leg: 1.12, neck: 1.05, head: 0.46, body: 0x7a4a28, belly: 0x8f5c33, dark: 0x2e1c10, ears: 'point', tail: 'long', mane: true, longSnout: true, saddle: true, blaze: true, socks: true },
  dog: { len: 1.05, wid: 0.5, hei: 0.52, leg: 0.48, neck: 0.34, head: 0.34, body: 0xb5773a, belly: 0xe8d3ae, dark: 0x4a2c14, ears: 'flop', tail: 'wag', longSnout: true, collar: true },
  deer: { len: 1.7, wid: 0.66, hei: 0.82, leg: 0.98, neck: 0.8, head: 0.34, body: 0xa9743f, belly: 0xe9d8b8, dark: 0x3a2814, ears: 'point', earH: 0.55, tail: 'stub', longSnout: true, spots: true },
  boar: { len: 1.6, wid: 0.92, hei: 0.92, leg: 0.58, neck: 0.36, head: 0.52, body: 0x59422e, belly: 0x6e5138, dark: 0x2e2118, ears: 'point', earH: 0.42, tail: 'stub', tusks: true, bristles: true, snoutMat: 0x7d5f4c, snoutDisc: true },
  rabbit: { len: 0.6, wid: 0.44, hei: 0.46, leg: 0.24, neck: 0.2, head: 0.3, body: 0x9a8d7d, belly: 0xefe6d4, dark: 0x3a332a, ears: 'long', tail: 'puff', longFeet: true },
  wolf: { len: 1.55, wid: 0.62, hei: 0.74, leg: 0.82, neck: 0.5, head: 0.42, body: 0x767c84, belly: 0xc9ced4, dark: 0x33373d, ears: 'point', earH: 0.58, tail: 'bushy', longSnout: true, ruff: true, saddleMark: true },
  bear: { len: 2.45, wid: 1.25, hei: 1.35, leg: 0.8, neck: 0.55, head: 0.7, body: 0x5f4028, belly: 0x77522f, dark: 0x2b1c10, ears: 'round', tail: 'stub', hump: true, snoutMat: 0xb08a5e },
  goat: { len: 1.35, wid: 0.62, hei: 0.78, leg: 0.74, neck: 0.62, head: 0.36, body: 0xcfc6b4, belly: 0xf2ecdf, dark: 0x4a4238, ears: 'point', earH: 0.5, tail: 'stub', horns: true, beard: true, longSnout: true },
};
function makeNameplate() {
  if (typeof document === 'undefined') return { sprite: new THREE.Group(), set() {} };
  const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 80;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(2.6, 0.65, 1); sprite.renderOrder = 20;
  const set = (name, sub) => {
    const c = canvas.getContext('2d'); c.clearRect(0, 0, 320, 80);
    c.fillStyle = 'rgba(18,14,24,0.62)';
    c.beginPath(); c.roundRect(30, 8, 260, 62, 16); c.fill();
    c.strokeStyle = 'rgba(244,196,78,0.9)'; c.lineWidth = 3; c.stroke();
    c.textAlign = 'center'; c.fillStyle = '#ffe9b0';
    c.font = '700 34px Georgia, serif'; c.fillText(name, 160, 44);
    c.font = '600 19px Georgia, serif'; c.fillStyle = '#d9c9a0'; c.fillText(sub, 160, 66);
    tex.needsUpdate = true;
  };
  return { sprite, set };
}

export function createPartnersWildlife(ctx = {}) {
  const state = ctx.state || (ctx.player && ctx.player.state) || { pos: new THREE.Vector3(150, 18, 120), heading: 0, pose: 'stand', mode: 'walk', hp: 100, stamina: 100 };
  const store = (ctx.store && typeof ctx.store === 'object' && !Array.isArray(ctx.store)) ? ctx.store : {};
  // ---- sanitize persisted partner data against corrupt types ----
  if (!store.partners || typeof store.partners !== 'object' || Array.isArray(store.partners)) store.partners = {};
  for (const k of ['horse', 'dog', 'eagle']) {
    const p = store.partners[k];
    const ok = p && typeof p === 'object' && !Array.isArray(p);
    store.partners[k] = {
      tamed: ok ? p.tamed === true : false,
      name: ok ? cleanName(p.name, '') : '',
      bond: ok && Number.isFinite(p.bond) ? clamp(Math.round(p.bond), 0, 100) : 0,
    };
  }
  if (!store.goods || typeof store.goods !== 'object' || Array.isArray(store.goods)) store.goods = {};
  for (const k of ['meat', 'hides', 'antlers', 'wool', 'horn'])
    store.goods[k] = Number.isFinite(store.goods[k]) ? Math.max(0, Math.floor(store.goods[k])) : 0;

  const say = (t, ms) => { try { ctx.say && ctx.say(t, ms); } catch (e) { /* HUD optional */ } };
  const objective = (t, ms) => { try { ctx.setObjective && ctx.setObjective(t, ms); } catch (e) { /* optional */ } };
  const save = () => { try { ctx.save && ctx.save(); } catch (e) { /* optional */ } };
  const gainXp = n => { try { ctx.gainXp ? ctx.gainXp(n) : (state.xp = (state.xp || 0) + n); } catch (e) { /* optional */ } };
  const hurtPlayer = (n, src) => {
    try { if (ctx.damage) { ctx.damage(n, src); return; } } catch (e) { /* fall through */ }
    state.hp = Math.max(1, (state.hp ?? 100) - n); say(`${src} hits you — ${Math.round(state.hp)} HP`);
  };
  const cdSay = {};
  function sayThrottled(key, text, ms, cdSec, now) {
    if (cdSay[key] && now - cdSay[key] < cdSec) return;
    cdSay[key] = now; say(text, ms);
  }

  const group = new THREE.Group(); group.name = 'partnersWildlife';
  let elapsed = 0, riding = false, horseSpeed = 0, horseStamina = 100, markerTarget = null, markerTimer = 0;
  const shots = [];

  function makeActor(kind, x, z, opts = {}) {
    const parts = kind === 'eagle' ? buildEagle() : buildQuadruped({ ...SPECS[kind], ...(opts.spec || {}) });
    const a = {
      kind, parts, group: parts.group, heading: rr(0, Math.PI * 2), speed: 0,
      home: { x, z }, state: 'graze', timer: rr(1, 5), phase: rr(0, 6), headPitch: 0,
      hp: opts.hp ?? 30, maxHp: opts.hp ?? 30, dead: false, respawnT: 0, fallT: 0,
      tx: x, tz: z, biteCd: 0, alertT: 0, fleeT: 0, chargeT: 0, restT: 0, leapT: -1, leapCd: rr(2, 6),
      yOff: 0, index: opts.index ?? 0, antlered: !!opts.antlered, progress: 0, actCd: 0, callT: 0,
      perched: false, stagingTamed: false, diveT: -1, diveCd: rr(3, 6), circleA: rr(0, 6), barkCd: 0,
    };
    a.group.position.set(x, heightAt(x, z), z);
    a.group.rotation.y = a.heading;
    if (opts.scale) a.group.scale.setScalar(opts.scale);
    group.add(a.group);
    return a;
  }

  // ---------- quest props: corral, dog blanket, eagle roost ----------
  (function props() {
    const wood = std(0x7a5636), darkWood = std(0x54381f);
    const corral = new THREE.Group(); corral.position.set(240, heightAt(240, 190), 190); group.add(corral);
    for (let i = -3; i <= 3; i++) {
      for (const zz of [-9, 9]) { cyl(corral, darkWood, 0.14, 0.17, 1.5, i * 4.3, 0.75, zz, 7); }
      if (i !== 0) for (const xx of [-13, 13]) cyl(corral, darkWood, 0.14, 0.17, 1.5, xx, 0.75, i * 2.6, 7);
    }
    for (const zz of [-9, 9]) for (const yy of [0.65, 1.2]) box(corral, wood, 26.5, 0.16, 0.12, 0, yy, zz);
    for (const xx of [-13, 13]) for (const yy of [0.65, 1.2]) box(corral, wood, 0.12, 0.16, 18.5, xx, yy, 0);
    const hay = cyl(corral, std(0xd9b95e), 0.85, 0.85, 1.3, -8, 0.85, -5, 10); hay.rotation.z = Math.PI / 2;
    box(corral, darkWood, 2.2, 0.55, 0.9, 7, 0.28, 5);                       // trough
    box(corral, std(0x3f7f9e), 2.0, 0.1, 0.7, 7, 0.58, 5);                    // water
    const blanket = new THREE.Group(); blanket.position.set(90, heightAt(90, 215), 215); group.add(blanket);
    box(blanket, std(0x9e3d34), 2.4, 0.14, 1.7, 0, 0.07, 0);
    box(blanket, std(0xe8d3ae), 2.4, 0.16, 0.3, 0, 0.08, 0.55);
    cyl(blanket, std(0x6d7278), 0.42, 0.3, 0.28, 1.7, 0.14, 0.4, 10);        // bowl
    const roost = new THREE.Group(); roost.position.set(310, heightAt(310, 30), 30); group.add(roost);
    cyl(roost, darkWood, 0.22, 0.34, 5.2, 0, 2.6, 0, 8);
    box(roost, wood, 2.6, 0.22, 0.5, 0, 5.25, 0);
    const nest = cyl(roost, std(0x8a6a42), 1.05, 0.7, 0.5, 0.7, 5.45, 0, 9);
    nest.scale.z = 0.8;
    roost.traverse(o => { if (o.isMesh) o.castShadow = true; });
    corral.traverse(o => { if (o.isMesh) o.castShadow = true; });
  })();

  // ---------- partners ----------
  const partners = {
    horse: makeActor('horse', 238, 188),
    dog: makeActor('dog', 91.5, 213.5),
    eagle: makeActor('eagle', 310.7, 30),
  };
  partners.eagle.perched = !store.partners.eagle.tamed;
  partners.eagle.group.position.y = heightAt(310, 30) + 5.7;
  const plates = {};
  for (const k of ['horse', 'dog', 'eagle']) {
    partners[k].key = k;
    const plate = makeNameplate(); plates[k] = plate;
    plate.sprite.position.y = k === 'horse' ? 3.65 : k === 'dog' ? 1.95 : 2.1;
    partners[k].group.add(plate.sprite);
  }
  const isTamed = p => p.stagingTamed || store.partners[p.key].tamed;
  const displayName = p => store.partners[p.key].name || SUGGESTIONS[p.key][0];
  function refreshPartnerVisual(p) {
    const tamed = isTamed(p);
    plates[p.key].sprite.visible = tamed;
    if (tamed) plates[p.key].set(displayName(p), p.key === 'horse' ? 'your mount · H call' : p.key === 'dog' ? 'tracker · H call' : 'scout · H call');
    if (p.parts.saddle) { p.parts.saddle.visible = tamed; if (p.parts.saddle.userData.bridle) p.parts.saddle.userData.bridle.visible = tamed; }
  }
  for (const k in partners) refreshPartnerVisual(partners[k]);

  // eagle dive-marker cone
  const marker = cone(group, std(0xf4c44e, 0.4, { emissive: 0xcc7a00, emissiveIntensity: 0.95 }), 0.85, 2.4, 0, -100, 0, 8);
  marker.rotation.x = Math.PI; marker.castShadow = false; marker.visible = false;

  // ---------- wildlife ----------
  const wild = [];
  const spawnHerd = (kind, cx, cz, n, hp, spread, opts = {}) => {
    for (let i = 0; i < n; i++) {
      const a = makeActor(kind, cx + rr(-spread, spread), cz + rr(-spread, spread),
        { hp, index: i, antlered: kind === 'deer' && i % 3 === 0, scale: opts.scale ? rr(opts.scale[0], opts.scale[1]) : 1,
          spec: kind === 'deer' && i % 3 === 0 ? { antlers: true } : undefined });
      wild.push(a);
    }
  };
  spawnHerd('deer', -80, -40, 7, 35, 16);
  spawnHerd('boar', 360, 180, 6, 58, 13, { scale: [0.72, 1.08] });
  spawnHerd('rabbit', 30, 175, 6, 8, 11, { scale: [0.85, 1.1] });
  spawnHerd('wolf', -175, 75, 5, 48, 10);
  spawnHerd('bear', 520, 420, 1, 230, 0, { scale: [1.12, 1.12] });
  spawnHerd('goat', 720, 720, 6, 32, 18);
  const aliveWild = () => wild.filter(a => !a.dead);
  function nearestWild(x, z, maxDist, kinds) {
    let best = null, bd = maxDist;
    for (const a of wild) {
      if (a.dead || (kinds && !kinds.includes(a.kind))) continue;
      const d = dist2d(x, z, a.group.position.x, a.group.position.z);
      if (d < bd) { bd = d; best = a; }
    }
    return best ? { actor: best, dist: bd } : null;
  }
  const playerDist = a => dist2d(state.pos.x, state.pos.z, a.group.position.x, a.group.position.z);
  const playerSpeed = () => state.vel ? Math.hypot(state.vel.x, state.vel.z) : 0;

  // ---------- naming + taming ----------
  function openNaming(p) {
    const title = `Name your ${p.key}`;
    const sugg = SUGGESTIONS[p.key];
    if (!ctx.ui || !ctx.ui.open) { say(`${displayName(p)} joins you. Press H to call.`); return; }
    const html = `<div style="font-family:Georgia,serif;color:#ffe9b0;max-width:420px">
      <p style="margin:0 0 10px">A bond is formed. Choose a name — it will show above your ${p.key} and in your objectives.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      ${sugg.map(n => `<button data-pw-name="${n}" style="padding:8px 14px;border-radius:999px;border:1px solid #f4c44e;background:rgba(244,196,78,.14);color:#ffe9b0;cursor:pointer;font:700 15px Georgia,serif">${n}</button>`).join('')}
      </div>
      <input id="pw-name" maxlength="18" value="${displayName(p)}" style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid #f4c44e;background:rgba(0,0,0,.35);color:#fff;font:700 17px Georgia,serif">
      <button id="pw-confirm" style="margin-top:12px;width:100%;padding:11px;border-radius:10px;border:0;background:#f4c44e;color:#241a08;cursor:pointer;font:700 16px Georgia,serif">That is the name</button></div>`;
    try {
      ctx.ui.open(title, html, (root, close) => {
        const input = root.querySelector('#pw-name');
        root.querySelectorAll('[data-pw-name]').forEach(b => b.addEventListener('click', () => { if (input) input.value = b.getAttribute('data-pw-name'); }));
        const confirm = () => {
          store.partners[p.key].name = cleanName(input && input.value, sugg[0]);
          refreshPartnerVisual(p); save();
          objective(`${displayName(p)} is yours — press H to call ${displayName(p)}`, 6000);
          say(`${displayName(p)} — a fine name. Bond ${store.partners[p.key].bond}/100.`);
          if (close) close(); else if (ctx.ui.close) ctx.ui.close();
        };
        const btn = root.querySelector('#pw-confirm');
        if (btn) btn.addEventListener('click', confirm);
        if (input) input.addEventListener('keydown', e => { if (e.key === 'Enter') confirm(); e.stopPropagation(); });
        if (input && input.focus) setTimeout(() => input.focus(), 30);
      });
    } catch (e) { say(`${displayName(p)} joins you. Press H to call.`); }
  }
  function completeTame(p, xp, line) {
    const rec = store.partners[p.key];
    rec.tamed = true; rec.bond = Math.max(rec.bond, 20);
    if (!rec.name) rec.name = SUGGESTIONS[p.key][0];
    if (p.key === 'eagle') p.perched = false;
    refreshPartnerVisual(p); gainXp(xp); save();
    say(line, 5200);
    objective(`Name your ${p.key} — then press H to call`, 5000);
    openNaming(p);
  }
  function tameStep(p) {
    if (p.actCd > 0) { say(p.key === 'horse' ? 'Let the horse settle… breathe slow.' : 'Wait a moment…'); return; }
    if (p.key === 'horse') {
      if (playerSpeed() > 7) { p.fleeT = 1.2; say('Too fast — the horse shies. Approach slowly, then calm with E.'); return; }
      p.progress += 1; p.actCd = 1.4; p.headPitch = 0.55;
      if (p.progress >= 3) completeTame(p, 30, 'The horse lowers its head into your hand. It is yours to ride — E to mount, H to call.');
      else { say(`Calming the horse… ${p.progress}/3. Stay slow and close.`); objective(`Calm the corral horse (${p.progress}/3) — approach slowly`, 5000); }
    } else if (p.key === 'dog') {
      p.progress += 1; p.actCd = 1.1;
      if (p.progress >= 2) completeTame(p, 20, 'The dog presses against your leg, tail thumping. A tracker joins you — it will scent herds and bark at danger.');
      else { say('The dog takes the food, watching you. Feed once more (E).'); objective('Feed the stray dog once more (E)', 5000); }
    } else {
      completeTame(p, 25, 'You splint the eagle\'s wing with cloth and patience. It launches, circles once, and chooses you — it will mark prey and predators from above.');
    }
  }

  // ---------- movement + animation ----------
  function moveToward(a, tx, tz, speed, dt, turnRate = 2.6) {
    const dx = tx - a.group.position.x, dz = tz - a.group.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05 || speed <= 0) { a.speed = lerp(a.speed, 0, Math.min(1, dt * 6)); return d; }
    const want = Math.atan2(dx, dz), diff = angDiff(want, a.heading);
    a.heading += clamp(diff, -turnRate * dt, turnRate * dt);
    const align = clamp(Math.cos(diff), 0.15, 1);
    const stepLen = Math.min(d, speed * align * dt);
    a.group.position.x = clamp(a.group.position.x + Math.sin(a.heading) * stepLen, -1120, 1120);
    a.group.position.z = clamp(a.group.position.z + Math.cos(a.heading) * stepLen, -1120, 1120);
    a.speed = dt > 0 ? stepLen / dt : 0;
    return d;
  }
  function faceToward(a, tx, tz, dt, rate = 3.2) {
    const want = Math.atan2(tx - a.group.position.x, tz - a.group.position.z);
    a.heading += clamp(angDiff(want, a.heading), -rate * dt, rate * dt);
    a.speed = lerp(a.speed, 0, Math.min(1, dt * 6));
  }
  function wander(a, dt, speed, radius) {
    a.timer -= dt;
    if (a.timer <= 0) {
      a.timer = rr(2.5, 6);
      const ang = rr(0, Math.PI * 2), rad = rr(0, radius);
      a.tx = a.home.x + Math.sin(ang) * rad; a.tz = a.home.z + Math.cos(ang) * rad;
    }
    if (moveToward(a, a.tx, a.tz, speed, dt) < 1.2) a.speed = lerp(a.speed, 0, Math.min(1, dt * 5));
  }
  function separate(a, dt) {
    for (const b of wild) {
      if (b === a || b.dead || b.kind !== a.kind) continue;
      const dx = a.group.position.x - b.group.position.x, dz = a.group.position.z - b.group.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.01 && d < 2.6) { a.group.position.x += dx / d * (2.6 - d) * dt * 1.6; a.group.position.z += dz / d * (2.6 - d) * dt * 1.6; }
    }
  }
  function animate(a, dt) {
    const p = a.parts, sp = a.speed;
    a.phase += sp * dt * (a.kind === 'rabbit' ? 3.4 : 1.9);
    const amp = clamp(sp / 7, 0, 1) * 0.62;
    const offs = [0, Math.PI, Math.PI, 0]; // diagonal gait
    p.legs.forEach((legPivot, i) => { legPivot.rotation.x = Math.sin(a.phase + offs[i]) * amp; });
    if (a.kind === 'dog' && a.state === 'point' && p.legs[0]) p.legs[0].rotation.x = -0.85; // raised foreleg
    if (a.kind === 'bear' && a.state === 'warn') { p.legs[0].rotation.x = -0.9; p.legs[1].rotation.x = -0.9; }
    const grazeStates = ['graze', 'root', 'rest'];
    const wantHead = a.state === 'alert' || a.state === 'point' ? -0.22
      : a.state === 'charge' || a.state === 'stalk' ? 0.34
      : grazeStates.includes(a.state) && sp < 0.6 ? 0.72 + Math.sin(elapsed * 0.9 + a.index * 2.1) * 0.14
      : sp > 1 ? 0.08 : 0.18;
    a.headPitch = lerp(a.headPitch, wantHead, Math.min(1, dt * 3.5));
    if (a.kind !== 'eagle') p.headPivot.rotation.x = a.headPitch;
    if (p.tailPivot && p.tailPivot.rotation) {
      const wag = a.kind === 'dog' ? (a.state === 'point' || a.barkCd > 6 ? 9 : 5) : 2.2;
      p.tailPivot.rotation.y = Math.sin(elapsed * wag + a.index) * (a.kind === 'dog' ? 0.55 : 0.22);
    }
    // body pitch / bob / species motion
    let pitch = clamp(sp * 0.006, 0, 0.09) * Math.sin(a.phase * 2);
    if (a.kind === 'bear' && a.state === 'warn') pitch = -0.68;
    if (a.kind === 'rabbit' && sp > 0.5) pitch = Math.sin(a.phase) * 0.32;
    if (a.kind === 'wolf' && a.state === 'stalk') pitch = 0.1;
    p.bodyG.rotation.x = lerp(p.bodyG.rotation.x, pitch, Math.min(1, dt * 5));
    p.bodyG.position.y = (a.kind === 'bear' && a.state === 'warn' ? 0.85 : 0) + Math.abs(Math.sin(a.phase)) * clamp(sp / 60, 0, 0.14);
    if (a.kind === 'eagle' && p.wings) {
      const gliding = a.perched ? 0 : (Math.sin(elapsed * 0.45) > 0.25 ? 0.12 : 1);
      const flap = a.perched ? 0 : Math.sin(elapsed * 7.5) * 0.75 * gliding + 0.18;
      p.wings[0].rotation.z = a.perched ? 0.35 : flap;
      p.wings[1].rotation.z = a.perched ? -0.35 : -flap;
      p.wings[0].rotation.y = a.perched ? 1.15 : 0;
      p.wings[1].rotation.y = a.perched ? -1.15 : 0;
    }
    // ground snap (+ hop/leap offsets)
    let yOff = 0;
    if (a.kind === 'rabbit' && sp > 0.5) yOff = Math.abs(Math.sin(a.phase)) * 0.34;
    if (a.leapT >= 0) yOff = Math.sin(Math.PI * clamp(a.leapT / 0.55, 0, 1)) * 1.7;
    if (!(a.kind === 'eagle' && !a.perched) && !(a.kind === 'eagle' && a.perched))
      a.group.position.y = heightAt(a.group.position.x, a.group.position.z) + yOff;
    a.group.rotation.y = a.heading;
    if (a.dead) { a.fallT = Math.min(1, a.fallT + dt * 1.8); a.group.rotation.z = a.fallT * 1.45; }
    else a.group.rotation.z = lerp(a.group.rotation.z, a.kind === 'eagle' && !a.perched ? (a.bank || 0) : 0, Math.min(1, dt * 4));
  }

  // ---------- partner AI ----------
  function nearestPredator(x, z, maxDist) { return nearestWild(x, z, maxDist, ['wolf', 'bear']); }
  function stepHorse(dt) {
    const h = partners.horse;
    if (riding) { h.speed = horseSpeed; animate(h, dt); return; }
    const d = playerDist(h);
    const threat = nearestPredator(h.group.position.x, h.group.position.z, 24);
    if (!isTamed(h)) {
      if (h.fleeT > 0) { h.fleeT -= dt; h.state = 'flee';
        moveToward(h, h.home.x + (h.group.position.x - state.pos.x), h.home.z + (h.group.position.z - state.pos.z), 8, dt, 3.4);
      } else if (d < 11 && playerSpeed() > 7.5) { h.fleeT = 1.1; h.progress = Math.max(0, h.progress - 1);
        sayThrottled('horseShy', 'The horse shies from your rush. Walk slowly inside the corral.', 3600, 7, elapsed);
      } else { h.state = 'graze'; wander(h, dt, 1.1, 8); }
    } else if (threat && d > 9) {
      h.state = 'flee';
      const t = threat.actor.group.position;
      moveToward(h, h.group.position.x + (h.group.position.x - t.x) * 2, h.group.position.z + (h.group.position.z - t.z) * 2, 15, dt, 3.2);
      sayThrottled('horseFlee', `${displayName(h)} bolts from the ${SPECIES_LABEL[threat.actor.kind]}! Press H to call ${displayName(h)} back.`, 3600, 12, elapsed);
    } else if (h.callT > 0 || (state.mode === 'walk' && d > 17)) {
      h.callT = Math.max(0, h.callT - dt); h.state = 'follow';
      const back = 4.5, side = 3.5;
      const tx = state.pos.x - Math.sin(state.heading) * back + Math.cos(state.heading) * side;
      const tz = state.pos.z - Math.cos(state.heading) * back - Math.sin(state.heading) * side;
      moveToward(h, h.callT > 0 ? state.pos.x + Math.cos(state.heading) * 3 : tx, h.callT > 0 ? state.pos.z - Math.sin(state.heading) * 3 : tz,
        clamp(d * 0.85, 4, 19), dt, 2.4);
      if (d < 5) { h.callT = 0; h.state = 'graze'; }
    } else { h.state = 'graze'; h.speed = lerp(h.speed, 0, Math.min(1, dt * 4)); }
    animate(h, dt);
  }
  function stepDog(dt) {
    const dog = partners.dog, d = playerDist(dog);
    if (!isTamed(dog)) {
      dog.state = dog.progress > 0 ? 'alert' : 'graze';
      if (d < 14) faceToward(dog, state.pos.x, state.pos.z, dt);
      else wander(dog, dt, 1.4, 7);
      animate(dog, dt); return;
    }
    dog.barkCd = Math.max(0, dog.barkCd - dt);
    const danger = nearestPredator(state.pos.x, state.pos.z, 58);
    const prey = nearestWild(state.pos.x, state.pos.z, 175, ['deer', 'boar', 'rabbit', 'goat']);
    if (danger) {
      dog.state = 'alert';
      const t = danger.actor.group.position;
      // stay at the player's flank, facing the threat, barking
      const fx = state.pos.x + Math.sin(state.heading) * 3.2, fz = state.pos.z + Math.cos(state.heading) * 3.2;
      if (dist2d(dog.group.position.x, dog.group.position.z, fx, fz) > 2.4) moveToward(dog, fx, fz, 13, dt, 3.6);
      else faceToward(dog, t.x, t.z, dt, 4.5);
      if (dog.barkCd <= 0) {
        dog.barkCd = 9;
        say(`${displayName(dog)} barks sharply — ${SPECIES_LABEL[danger.actor.kind]} ${Math.round(danger.dist)}m away!`, 3800);
        objective(`Danger: ${SPECIES_LABEL[danger.actor.kind]} near — ${displayName(dog)} has its scent`, 5000);
      }
    } else if (dog.callT > 0 || d > 85) {
      dog.callT = Math.max(0, dog.callT - dt); dog.state = 'follow';
      if (d > 110 && state.mode !== 'glide') { // catch-up so a call never soft-locks
        dog.group.position.x = state.pos.x - Math.sin(state.heading) * 14;
        dog.group.position.z = state.pos.z - Math.cos(state.heading) * 14;
      }
      moveToward(dog, state.pos.x - Math.sin(state.heading) * 3, state.pos.z - Math.cos(state.heading) * 3, clamp(d, 6, 19), dt, 3.4);
      if (d < 4.5) dog.callT = 0;
    } else if (prey && prey.dist < 115 && state.mode === 'walk' && !riding) {
      // scent-track: run to a point short of the herd, point, report
      const t = prey.actor.group.position;
      const px = t.x + (state.pos.x - t.x) / Math.max(1, prey.dist) * 17;
      const pz = t.z + (state.pos.z - t.z) / Math.max(1, prey.dist) * 17;
      if (dist2d(dog.group.position.x, dog.group.position.z, px, pz) > 3) {
        dog.state = 'follow'; moveToward(dog, px, pz, 14.5, dt, 3.4);
      } else { dog.state = 'point'; faceToward(dog, t.x, t.z, dt, 4); }
      if (dog.barkCd <= 0 && prey.dist < 95) {
        dog.barkCd = 16;
        say(`${displayName(dog)} found a scent — ${SPECIES_LABEL[prey.actor.kind]} ahead, about ${Math.round(prey.dist)}m. Crouch and use the bow (Q).`, 4400);
      }
    } else {
      dog.state = 'follow';
      const tx = state.pos.x - Math.sin(state.heading) * 3.4 - Math.cos(state.heading) * 2.6;
      const tz = state.pos.z - Math.cos(state.heading) * 3.4 + Math.sin(state.heading) * 2.6;
      if (dist2d(dog.group.position.x, dog.group.position.z, tx, tz) > 2.2)
        moveToward(dog, tx, tz, clamp(d * 1.1, 4, 17), dt, 3.6);
      else { dog.state = 'graze'; dog.speed = lerp(dog.speed, 0, Math.min(1, dt * 5)); }
    }
    animate(dog, dt);
  }
  function stepEagle(dt) {
    const e = partners.eagle;
    if (!isTamed(e)) {
      e.state = 'rest'; e.speed = 0;
      e.group.position.set(310.7, heightAt(310, 30) + 5.7, 30);
      e.heading = lerp(e.heading, Math.atan2(state.pos.x - 310, state.pos.z - 30), Math.min(1, dt * 1.5));
      animate(e, dt); return;
    }
    e.state = 'scout';
    e.circleA += dt * 0.5;
    const cx = state.pos.x, cz = state.pos.z;
    const baseY = Math.max(heightAt(cx, cz), state.pos.y) + 25;
    let tx = cx + Math.sin(e.circleA) * 16, tz = cz + Math.cos(e.circleA) * 16, ty = baseY + Math.sin(elapsed * 0.7) * 2.4;
    e.diveCd -= dt;
    if (markerTarget && !markerTarget.dead && e.diveT < 0 && e.diveCd <= 0) { e.diveT = 0; }
    if (e.diveT >= 0) {
      e.diveT += dt;
      const k = Math.sin(Math.PI * clamp(e.diveT / 2.3, 0, 1));
      const t = markerTarget && !markerTarget.dead ? markerTarget.group.position : null;
      if (t) { tx = lerp(tx, t.x, k * 0.92); tz = lerp(tz, t.z, k * 0.92); ty = lerp(ty, t.y + 6.5, k); }
      if (e.diveT >= 2.3) { e.diveT = -1; e.diveCd = rr(5, 8); }
    }
    const prevX = e.group.position.x, prevZ = e.group.position.z;
    const ease = Math.min(1, dt * 2.1);
    e.group.position.x = lerp(e.group.position.x, tx, ease);
    e.group.position.z = lerp(e.group.position.z, tz, ease);
    e.group.position.y = lerp(e.group.position.y, ty, Math.min(1, dt * 1.7));
    const vx = e.group.position.x - prevX, vz = e.group.position.z - prevZ;
    if (Math.hypot(vx, vz) > 0.001) {
      const want = Math.atan2(vx, vz);
      e.bank = clamp(angDiff(want, e.heading) * 1.6, -0.65, 0.65);
      e.heading += clamp(angDiff(want, e.heading), -2.6 * dt, 2.6 * dt);
    }
    e.speed = dt > 0 ? Math.hypot(vx, vz) / dt : 0;
    animate(e, dt);
    // marker cone over the scouted animal
    if (markerTarget && !markerTarget.dead && playerDist(markerTarget) < 235) {
      marker.visible = true;
      const t = markerTarget.group.position;
      marker.position.set(t.x, t.y + 4.6 + Math.sin(elapsed * 3.2) * 0.45, t.z);
      marker.rotation.y = elapsed * 2.2;
    } else marker.visible = false;
  }

  // ---------- wildlife AI ----------
  function preyThreat(a, alertR) {
    let best = null, bd = alertR;
    const pd = playerDist(a);
    const pR = alertR * (state.stance === 'prone' ? 0.35 : (state.hidden || state.pose === 'crouch' || state.pose === 'bow') ? 0.55 : 1);
    if (pd < pR) { best = { x: state.pos.x, z: state.pos.z, kind: 'player' }; bd = pd; }
    if (isTamed(partners.dog)) {
      const dd = dist2d(a.group.position.x, a.group.position.z, partners.dog.group.position.x, partners.dog.group.position.z);
      if (dd < bd) { best = { x: partners.dog.group.position.x, z: partners.dog.group.position.z, kind: 'dog' }; bd = dd; }
    }
    for (const w of wild) {
      if (w.dead || (w.kind !== 'wolf' && w.kind !== 'bear')) continue;
      const d = dist2d(a.group.position.x, a.group.position.z, w.group.position.x, w.group.position.z);
      if (d < bd) { best = { x: w.group.position.x, z: w.group.position.z, kind: w.kind }; bd = d; }
    }
    return best ? { ...best, dist: bd } : null;
  }
  function herdCentroid(kind) {
    let x = 0, z = 0, n = 0;
    for (const a of wild) if (a.kind === kind && !a.dead) { x += a.group.position.x; z += a.group.position.z; n++; }
    return n ? { x: x / n, z: z / n } : null;
  }
  function fleeFrom(a, threat, speed, dt, cohesionKind) {
    let dx = a.group.position.x - threat.x, dz = a.group.position.z - threat.z;
    const d = Math.max(0.1, Math.hypot(dx, dz)); dx /= d; dz /= d;
    if (cohesionKind) {
      const c = herdCentroid(cohesionKind);
      if (c) { dx += (c.x - a.group.position.x) * 0.012; dz += (c.z - a.group.position.z) * 0.012; }
    }
    // home pull so herds do not flee across the whole map
    const homeD = dist2d(a.group.position.x, a.group.position.z, a.home.x, a.home.z);
    if (homeD > 150) { dx += (a.home.x - a.group.position.x) / homeD * 0.9; dz += (a.home.z - a.group.position.z) / homeD * 0.9; }
    if (a.kind === 'goat') { // flee uphill: bias toward higher sampled ground
      let bestH = -1e9, bx = dx, bz = dz;
      for (let i = 0; i < 8; i++) {
        const ang = i / 8 * Math.PI * 2, sx = Math.sin(ang), sz = Math.cos(ang);
        if (sx * dx + sz * dz < 0.1) continue;
        const h = heightAt(a.group.position.x + sx * 22, a.group.position.z + sz * 22);
        if (h > bestH) { bestH = h; bx = sx; bz = sz; }
      }
      dx = bx; dz = bz;
    }
    a.state = 'flee';
    moveToward(a, a.group.position.x + dx * 30, a.group.position.z + dz * 30, speed, dt, a.kind === 'rabbit' ? 5 : 3.4);
  }
  function preyStep(a, dt, cfg) {
    const threat = preyThreat(a, cfg.alert);
    a.alertT = Math.max(0, a.alertT - dt);
    if (threat && (threat.dist < cfg.flee || a.alertT > 0 || (threat.kind === 'player' && playerSpeed() > 9 && threat.dist < cfg.alert))) {
      if (threat.dist < cfg.flee) a.alertT = Math.max(a.alertT, 2.2);
      fleeFrom(a, threat, cfg.speed, dt, cfg.cohesion);
      if (a.kind === 'goat') {
        a.leapCd -= dt;
        if (a.leapCd <= 0 && a.leapT < 0) { a.leapT = 0; a.leapCd = rr(0.9, 1.8); }
      }
    } else if (threat) {
      a.state = 'alert'; faceToward(a, threat.x, threat.z, dt, 3.6);
    } else {
      a.state = a.kind === 'rabbit' && rnd() < 0.002 ? 'alert' : 'graze';
      wander(a, dt, cfg.wander, cfg.radius);
      if (a.kind === 'goat') {
        a.leapCd -= dt;
        if (a.leapCd <= 0 && a.leapT < 0 && a.speed > 0.8) { a.leapT = 0; a.leapCd = rr(2.5, 6); }
      }
    }
    if (a.leapT >= 0) { a.leapT += dt; if (a.leapT > 0.55) a.leapT = -1; }
    separate(a, dt); animate(a, dt);
  }
  function boarStep(a, dt) {
    const d = playerDist(a);
    const wounded = a.hp < a.maxHp;
    a.chargeT = Math.max(0, a.chargeT - dt); a.restT = Math.max(0, a.restT - dt);
    if (a.state === 'paw') { // telegraph: pawing the ground before a charge
      a.timer -= dt; a.speed = 0; faceToward(a, state.pos.x, state.pos.z, dt, 3);
      if (a.timer <= 0) { a.state = 'charge'; a.chargeT = 2.6; }
    } else if (a.state === 'charge' && a.chargeT > 0) {
      moveToward(a, state.pos.x, state.pos.z, 12.5, dt, 1.7);
      if (d < 2.5 && a.biteCd <= 0) {
        a.biteCd = 1.5; hurtPlayer(9, 'The boar gores you');
        a.state = 'flee'; a.restT = 2.5;
      }
      if (d > 46) a.state = 'graze';
    } else if (d < 13 || (wounded && d < 32 && a.restT <= 0)) {
      a.state = 'paw'; a.timer = 0.75;
      sayThrottled('boarWarn', 'A wild boar paws the earth — it is about to charge!', 3200, 10, elapsed);
    } else if (d < 24) {
      a.state = 'alert'; faceToward(a, state.pos.x, state.pos.z, dt, 3);
    } else { a.state = 'root'; wander(a, dt, 1.5, 26); }
    separate(a, dt); animate(a, dt);
  }
  function wolfStep(a, dt) {
    const d = playerDist(a);
    const villageD = dist2d(a.group.position.x, a.group.position.z, VILLAGE.x, VILLAGE.z);
    const playerVillageD = dist2d(state.pos.x, state.pos.z, VILLAGE.x, VILLAGE.z);
    a.restT = Math.max(0, a.restT - dt); a.chargeT = Math.max(0, a.chargeT - dt);
    const bearNear = nearestWild(a.group.position.x, a.group.position.z, 42, ['bear']);
    const partnerTarget = ['dog', 'horse'].map(k => partners[k])
      .filter(p => isTamed(p) && !(k => k === 'horse' && riding)(p.key))
      .map(p => ({ p, d: dist2d(a.group.position.x, a.group.position.z, p.group.position.x, p.group.position.z) }))
      .filter(t => t.d < 34).sort((x, y) => x.d - y.d)[0];
    const campD = state.campfire ? dist2d(a.group.position.x, a.group.position.z, state.campfire.x, state.campfire.z) : 1e9;
    if (a.hp < a.maxHp * 0.35 || villageD < 92 || bearNear || campD < 20) {
      a.state = 'flee';
      moveToward(a, a.home.x, a.home.z, 12, dt, 3.2);
    } else if (d < 40 && playerVillageD > 98 && a.restT <= 0) {
      // threaten the player (surround offset per wolf), bite with cooldown
      const ang = a.index / 5 * Math.PI * 2 + elapsed * 0.25;
      if (d > 15) { a.state = 'stalk'; moveToward(a, state.pos.x + Math.sin(ang) * 11, state.pos.z + Math.cos(ang) * 11, 6.4, dt, 3); }
      else {
        a.state = 'chase'; moveToward(a, state.pos.x, state.pos.z, 12.8, dt, 3.4);
        if (d < 2.4 && a.biteCd <= 0) { a.biteCd = 1.7; a.restT = 3.2; hurtPlayer(7, 'A wolf snaps at you'); }
      }
      sayThrottled('wolfNear', isTamed(partners.dog)
        ? `${displayName(partners.dog)} snarls — the wolf pack is circling. Stay near the village or fight them off.`
        : 'Wolves are circling you. The village is safe ground — they will not follow there.', 4200, 16, elapsed);
    } else if (partnerTarget && a.restT <= 0) {
      // wolves can threaten partners; partners flee, nobody dies
      const t = partnerTarget.p;
      a.state = 'chase';
      moveToward(a, t.group.position.x, t.group.position.z, 12.4, dt, 3.4);
      if (partnerTarget.d < 2.6 && a.biteCd <= 0) {
        a.biteCd = 2.2; a.restT = 4;
        if (t.key === 'horse') t.fleeT = 1.6;
        say(`${displayName(t)} yelps and breaks away from a wolf — protect your partners!`, 4000);
        objective(`Protect ${displayName(t)} from the wolf pack`, 5000);
      }
    } else {
      // stalk the deer herd, but only hunt in earnest while the player can witness it
      const deer = nearestWild(a.group.position.x, a.group.position.z, 400, ['deer']);
      if (deer && d < 280) {
        const t = deer.actor.group.position;
        if (deer.dist > 30) { a.state = 'stalk'; moveToward(a, t.x, t.z, deer.dist > 90 ? 6 : 3.4, dt, 2.6); }
        else if (a.chargeT <= 0 && a.restT <= 0) { a.state = 'chase'; a.chargeT = 5.5; moveToward(a, t.x, t.z, 12.6, dt, 3.4); }
        else if (a.state === 'chase') {
          moveToward(a, t.x, t.z, 12.6, dt, 3.4);
          if (deer.dist < 2.4 && a.biteCd <= 0) {
            a.biteCd = 2.4; a.restT = 7; a.state = 'rest';
            damageAnimal(deer.actor, 14, 'wolf');
          }
          if (a.chargeT <= 0) { a.state = 'rest'; a.restT = 6; }
        } else { a.state = 'rest'; a.speed = lerp(a.speed, 0, Math.min(1, dt * 4)); }
      } else { a.state = 'graze'; wander(a, dt, 2.2, 34); }
    }
    separate(a, dt); animate(a, dt);
  }
  function bearStep(a, dt) {
    const d = playerDist(a);
    const homeD = dist2d(a.group.position.x, a.group.position.z, a.home.x, a.home.z);
    a.restT = Math.max(0, a.restT - dt);
    if ((d > 95 || homeD > 140) && a.state !== 'graze') a.state = 'return';
    if (a.state === 'return') {
      moveToward(a, a.home.x, a.home.z, 6.5, dt, 2.2);
      if (homeD < 12) a.state = 'graze';
    } else if (d < 36 || (a.hp < a.maxHp && d < 62)) {
      a.state = 'charge';
      moveToward(a, state.pos.x, state.pos.z, 12.2, dt, 1.9);
      if (d < 3.4 && a.biteCd <= 0) { a.biteCd = 1.9; hurtPlayer(16, 'The bear swipes you'); }
      sayThrottled('bearCharge', 'The bear is charging! Loose arrows (bow + Q) or break away past its territory.', 4000, 14, elapsed);
    } else if (d < 58) {
      a.state = 'warn'; a.speed = 0; faceToward(a, state.pos.x, state.pos.z, dt, 2.4);
      sayThrottled('bearWarn', 'A huge bear rears up and roars — this is its ground. Back away or be ready to fight.', 4600, 18, elapsed);
      objective('Bear territory — back away, or defend yourself', 5000);
    } else { a.state = 'graze'; wander(a, dt, 1.7, 30); }
    animate(a, dt);
  }
  function damageAnimal(a, dmg, source) {
    if (a.dead) return;
    a.hp -= dmg; a.alertT = 3;
    if (a.hp > 0) {
      if (source === 'arrow') say(`Hit — ${SPECIES_LABEL[a.kind]} wounded (${Math.max(0, Math.round(a.hp))} HP).`);
      if (a.kind === 'boar') { a.state = 'paw'; a.timer = 0.55; }
      if (a.kind === 'bear') a.state = 'charge';
      if (a.kind === 'wolf' && a.hp < a.maxHp * 0.5) a.state = 'flee';
      return;
    }
    a.dead = true; a.fallT = 0; a.respawnT = rr(95, 150); a.speed = 0; a.state = 'dead';
    if (source === 'arrow') {
      const loot = LOOT[a.kind] || { meat: 1, xp: 8 };
      const parts = [];
      for (const k of ['meat', 'hides', 'antlers', 'wool', 'horn']) {
        let n = loot[k] || 0;
        if (k === 'antlers' && !a.antlered) n = 0;
        if (n > 0) { store.goods[k] += n; parts.push(`+${n} ${k}`); }
      }
      gainXp(loot.xp || 8);
      if (a.kind === 'deer' && Number.isFinite(state.hunted)) state.hunted += 1;
      if (isTamed(partners.dog) && playerDist(partners.dog) < 60)
        store.partners.dog.bond = clamp(store.partners.dog.bond + 1, 0, 100);
      say(`${SPECIES_LABEL[a.kind][0].toUpperCase() + SPECIES_LABEL[a.kind].slice(1)} down — ${parts.join(', ')}. Sell goods at a village market.`, 5200);
      objective(`Hunting goods: ${store.goods.meat} meat · ${store.goods.hides} hides · ${store.goods.antlers} antlers`, 5200);
      save();
    }
  }
  function stepWildlife(dt) {
    for (const a of wild) {
      a.biteCd = Math.max(0, a.biteCd - dt);
      if (a.dead) {
        animate(a, dt);
        a.respawnT -= dt;
        if (a.respawnT <= 0) {
          a.dead = false; a.hp = a.maxHp; a.fallT = 0; a.group.rotation.z = 0; a.state = 'graze';
          a.group.position.x = a.home.x + rr(-24, 24); a.group.position.z = a.home.z + rr(-24, 24);
          a.group.visible = true;
        } else if (a.respawnT < 88) a.group.visible = false; // carcass fades from the field
        continue;
      }
      const d = playerDist(a);
      a.group.visible = d < 460;
      if (d >= 460) continue; // far herds sleep: performance guard
      if (a.kind === 'deer') preyStep(a, dt, { alert: 36, flee: 24, speed: 13.2, wander: 1.6, radius: 42, cohesion: 'deer' });
      else if (a.kind === 'rabbit') preyStep(a, dt, { alert: 20, flee: 13, speed: 9.5, wander: 1.2, radius: 20 });
      else if (a.kind === 'goat') preyStep(a, dt, { alert: 34, flee: 23, speed: 11, wander: 1.8, radius: 38, cohesion: 'goat' });
      else if (a.kind === 'boar') boarStep(a, dt);
      else if (a.kind === 'wolf') wolfStep(a, dt);
      else if (a.kind === 'bear') bearStep(a, dt);
    }
  }

  // ---------- riding ----------
  function syncRider() {
    const h = partners.horse;
    state.pos.x = h.group.position.x; state.pos.z = h.group.position.z;
    state.pos.y = heightAt(h.group.position.x, h.group.position.z) + 1.55;
    state.heading = h.heading; state.pose = 'sit';
    if (state.vel) state.vel.set(Math.sin(h.heading) * horseSpeed, 0, Math.cos(h.heading) * horseSpeed);
  }
  function mount() {
    riding = true; horseSpeed = 0;
    partners.horse.callT = 0;
    syncRider();
    say(`You mount ${displayName(partners.horse)}. WASD ride · SHIFT gallop · E dismount · H call partners.`, 4600);
    objective(`Riding ${displayName(partners.horse)} — gallop with SHIFT, mind steep slopes`, 5200);
  }
  function dismount() {
    const h = partners.horse;
    riding = false; horseSpeed = 0;
    const sideX = Math.cos(h.heading), sideZ = -Math.sin(h.heading);
    state.pos.x = h.group.position.x + sideX * 1.9;
    state.pos.z = h.group.position.z + sideZ * 1.9;
    state.pos.y = heightAt(state.pos.x, state.pos.z);
    state.pose = 'stand';
    if (state.vel) state.vel.set(0, 0, 0);
    say(`You dismount. ${displayName(h)} will follow — H calls ${displayName(h)} to you.`);
  }
  function moveOverride(dt, input, camYaw) {
    if (!riding) return false;
    if (state.mode && state.mode !== 'walk') { dismount(); return false; }
    const h = partners.horse;
    const yaw = Number.isFinite(camYaw) ? camYaw : (ctx.getCamYaw ? ctx.getCamYaw() : state.heading + Math.PI);
    const wishX = (input.strafe * Math.cos(yaw) - input.forward * Math.sin(yaw));
    const wishZ = (-input.strafe * Math.sin(yaw) - input.forward * Math.cos(yaw));
    const wishLen = Math.hypot(wishX, wishZ);
    const gallop = input.boost && horseStamina > 1;
    const maxSpeed = wishLen > 0.1 ? (gallop ? 21 : 12.5) : 0;
    if (gallop && wishLen > 0.1) horseStamina = Math.max(0, horseStamina - 13 * dt);
    else horseStamina = Math.min(100, horseStamina + 8.5 * dt);
    if (input.boost && horseStamina <= 1 && wishLen > 0.1)
      sayThrottled('horseWinded', `${displayName(h)} is winded — ease off SHIFT to recover stamina.`, 3000, 9, elapsed);
    if (wishLen > 0.1) {
      const want = Math.atan2(wishX, wishZ);
      const diff = angDiff(want, h.heading);
      h.heading += clamp(diff, -1.85 * dt, 1.85 * dt); // a horse turns, it does not strafe
      const align = clamp(Math.cos(diff), 0, 1);
      horseSpeed = lerp(horseSpeed, maxSpeed * (0.25 + 0.75 * align), Math.min(1, dt * 2.2));
    } else horseSpeed = lerp(horseSpeed, 0, Math.min(1, dt * 2.6));
    if (horseSpeed > 0.05 && dt > 0) {
      const nx = clamp(h.group.position.x + Math.sin(h.heading) * horseSpeed * dt, -1120, 1120);
      const nz = clamp(h.group.position.z + Math.cos(h.heading) * horseSpeed * dt, -1120, 1120);
      const here = heightAt(h.group.position.x, h.group.position.z);
      const ahead = heightAt(nx + Math.sin(h.heading) * 2.5, nz + Math.cos(h.heading) * 2.5);
      const rise = (ahead - here) / Math.max(1, horseSpeed * dt + 2.5);
      const lakeD = dist2d(nx, nz, -60, 430);
      if (rise > 0.92) {
        horseSpeed = Math.min(horseSpeed, 2.2);
        sayThrottled('horseSlope', `${displayName(h)} refuses the steep slope — find a gentler line, or go on foot.`, 3400, 8, elapsed);
      } else if (lakeD < 205 && heightAt(nx, nz) < 2.6) {
        horseSpeed = 0;
        sayThrottled('horseWater', `${displayName(h)} will not enter deep water. Cross at the shallows or the viaduct.`, 3400, 8, elapsed);
      } else { h.group.position.x = nx; h.group.position.z = nz; }
    }
    h.speed = horseSpeed; h.state = horseSpeed > 14 ? 'gallop' : horseSpeed > 1 ? 'follow' : 'graze';
    syncRider();
    return true;
  }

  // ---------- contract: interact / key ----------
  function interact() {
    const cands = [];
    if (riding) return { label: `E — Dismount ${displayName(partners.horse)}`, dist: 0, action: dismount };
    const h = partners.horse, dog = partners.dog, e = partners.eagle;
    if (!isTamed(h) && playerDist(h) < 6.5)
      cands.push({ dist: playerDist(h), label: `E — Calm the corral horse slowly (${h.progress}/3)`, action: () => tameStep(h) });
    if (isTamed(h) && playerDist(h) < 5.5)
      cands.push({ dist: playerDist(h), label: `E — Ride ${displayName(h)}`, action: mount });
    if (!isTamed(dog) && playerDist(dog) < 5)
      cands.push({ dist: playerDist(dog), label: `E — Feed the stray dog (${dog.progress}/2)`, action: () => tameStep(dog) });
    if (isTamed(dog) && playerDist(dog) < 3.4)
      cands.push({ dist: playerDist(dog), label: `E — Pat ${displayName(dog)} (bond ${store.partners.dog.bond}/100)`, action: () => {
        if (dog.actCd > 0) return; dog.actCd = 4;
        store.partners.dog.bond = clamp(store.partners.dog.bond + 2, 0, 100); save();
        say(`${displayName(dog)} leans into your hand. Bond ${store.partners.dog.bond}/100.`);
      } });
    if (!isTamed(e) && dist2d(state.pos.x, state.pos.z, 310, 30) < 7.5)
      cands.push({ dist: dist2d(state.pos.x, state.pos.z, 310, 30), label: 'E — Heal the injured eagle on the roost', action: () => tameStep(e) });
    cands.sort((x, y) => x.dist - y.dist);
    return cands[0] || null;
  }
  function key(code) {
    if (code === 'KeyQ') {
      // schedule our hit check but do NOT consume: coordinator looses the arrow
      if (state.pose === 'bow' && !riding)
        shots.push({ t: 0.35, heading: state.heading, x: state.pos.x, z: state.pos.z });
      return false;
    }
    if (code !== 'KeyH') return false;
    const tamed = ['horse', 'dog', 'eagle'].filter(k => isTamed(partners[k]));
    if (!tamed.length) {
      say('No partner answers yet. Tame the corral horse east of Meridian Vale, feed the stray dog south-west, or heal the eagle on its roost east.', 5600);
      objective('Tame a partner: horse corral (east) · stray dog (south-west) · eagle roost (east)', 6000);
      return true;
    }
    for (const k of tamed) {
      const p = partners[k]; p.callT = 22;
      if (k === 'horse' && !riding && playerDist(p) > 165) { // whistle arrival, keeps the call honest and useful
        p.group.position.x = state.pos.x - Math.sin(state.heading) * 26;
        p.group.position.z = state.pos.z - Math.cos(state.heading) * 26;
      }
      if (k === 'eagle') p.circleA = Math.atan2(p.group.position.x - state.pos.x, p.group.position.z - state.pos.z);
    }
    const names = tamed.map(k => displayName(partners[k])).join(', ');
    say(`You whistle — ${names} ${tamed.length > 1 ? 'come' : 'comes'} to you.`, 3600);
    objective(`Partners called: ${names}`, 4200);
    return true;
  }
  function resolveShots(dt) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]; s.t -= dt;
      if (s.t > 0) continue;
      shots.splice(i, 1);
      let best = null, bestScore = 1e9;
      for (const a of wild) {
        if (a.dead) continue;
        const dx = a.group.position.x - s.x, dz = a.group.position.z - s.z;
        const d = Math.hypot(dx, dz);
        if (d > 78 || d < 1.2) continue;
        const ang = Math.abs(angDiff(Math.atan2(dx, dz), s.heading));
        const tol = 0.045 + Math.atan2(a.kind === 'bear' ? 1.7 : 1.05, d);
        if (ang < tol && ang / tol + d / 400 < bestScore) { bestScore = ang / tol + d / 400; best = { a, d }; }
      }
      if (best) damageAnimal(best.a, (state.bowUpgraded ? 48 : 34) * (best.d > 56 ? 0.72 : 1), 'arrow');
    }
  }

  // ---------- contract: step ----------
  let howledDay = -1;
  function step(dtRaw, elapsedIn, input, camYaw) {
    const dt = clamp(Number.isFinite(dtRaw) ? dtRaw : 0, 0, 0.05);
    elapsed = Number.isFinite(elapsedIn) ? elapsedIn : elapsed + dt;
    for (const k in partners) partners[k].actCd = Math.max(0, partners[k].actCd - dt);
    if (riding && state.mode && state.mode !== 'walk') dismount();
    resolveShots(dt);
    // eagle scout target: predators first, then nearest herd animal
    markerTimer -= dt;
    if (markerTimer <= 0) {
      markerTimer = 0.5;
      if (isTamed(partners.eagle)) {
        const pred = nearestPredator(state.pos.x, state.pos.z, 205);
        const prey = nearestWild(state.pos.x, state.pos.z, 225, ['deer', 'boar', 'goat', 'rabbit']);
        const pick = pred || prey;
        const prev = markerTarget;
        markerTarget = pick ? pick.actor : null;
        if (pred && markerTarget !== prev)
          sayThrottled('eagleMark', `${displayName(partners.eagle)} screams and dives — marking a ${SPECIES_LABEL[pred.actor.kind]} ${Math.round(pred.dist)}m away. Follow the golden marker.`, 4200, 18, elapsed);
      } else markerTarget = null;
    }
    if (ctx.calendar && ctx.calendar.hour === 18 && howledDay !== ctx.calendar.day) {
      const w = nearestWild(state.pos.x, state.pos.z, 320, ['wolf']);
      if (w) { howledDay = ctx.calendar.day; say('A wolf howls in the dusk. The pack is moving — keep your partners close.', 4600); }
    }
    stepHorse(dt); stepDog(dt); stepEagle(dt);
    stepWildlife(dt);
    if (riding) syncRider();
  }

  // ---------- contract: stage (screenshots; staging tames never persist) ----------
  function stageTameAll() {
    for (const k in partners) { partners[k].stagingTamed = true; partners[k].perched = false; refreshPartnerVisual(partners[k]); }
  }
  function place(a, x, z, heading, st) {
    a.group.position.set(x, heightAt(x, z), z); a.heading = heading; a.speed = 0;
    if (st) a.state = st; a.group.visible = true; a.dead = false;
    animate(a, 0.016);
  }
  function stage(name) {
    if (name === 'market') {
      // Place the partners beside the cover player; denseTowns owns the
      // market framing, so return null and let its stage answer.
      stageTameAll(); riding = false;
      place(partners.horse, 147, 76, Math.PI - 0.35, 'alert');
      place(partners.dog, 157.5, 77, Math.PI + 0.3, 'point');
      partners.eagle.group.position.set(146, heightAt(150, 60) + 21, 66);
      partners.eagle.heading = Math.PI; partners.eagle.circleA = 0.6;
      return null;
    }
    if (name === 'cover') {
      stageTameAll();
      // open steppe looking toward the steppe heliostat (40,-60) and its beam
      const px = -24, pz = -112;
      const heading = Math.atan2(40 - px, -60 - pz); // toward the steppe heliostat + beam
      const fx = Math.sin(heading), fz = Math.cos(heading);
      const rx = Math.cos(heading), rz = -Math.sin(heading);
      place(partners.horse, px, pz, heading, 'graze');
      riding = true; horseSpeed = 0; syncRider();
      place(partners.dog, px + fx * 5.5 - rx * 3.4, pz + fz * 5.5 - rz * 3.4, heading + 0.15, 'point');
      partners.eagle.group.position.set(px + fx * 21 + rx * 7, heightAt(px, pz) + 9, pz + fz * 21 + rz * 7);
      partners.eagle.heading = heading + 0.8; partners.eagle.circleA = heading; partners.eagle.diveT = 1.05; partners.eagle.diveCd = 99;
      const deer = wild.filter(a => a.kind === 'deer');
      deer.forEach((a, i) => {
        const along = 17 + (i % 3) * 5, side = -8 + i * 2.8;
        place(a, px + fx * along + rx * side, pz + fz * along + rz * side, heading + Math.PI + (i - 3) * 0.22, i % 2 ? 'alert' : 'graze');
        a.hp = a.maxHp;
      });
      markerTarget = deer[2] || null;
      return {
        pos: [px, pz], heading, camYaw: heading + Math.PI - 1.32, camPitch: 0.12, camDist: 12.5,
        camLook: 3.2, camSide: 0.6, phase: 0,
        objective: `Ride with ${displayName(partners.horse)} — ${displayName(partners.dog)} tracks, ${displayName(partners.eagle)} watches`,
        quest: { title: 'PARTNERS', lines: [
          `★ ${displayName(partners.horse)} · E ride · SHIFT gallop`,
          `◆ ${displayName(partners.dog)} scents · ${displayName(partners.eagle)} marks`,
          '📖 F1 Guide — taming & gear',
        ] },
        target: { x: 40, z: -60 },
      };
    }
    if (name === 'bear') {
      stageTameAll();
      const px = -64, pz = -164;
      const bx = -54, bz = -157;
      const heading = Math.atan2(bx - px, bz - pz);
      const fx = Math.sin(heading), fz = Math.cos(heading);
      const rx = Math.cos(heading), rz = -Math.sin(heading);
      riding = false;
      state.pos.set(px, heightAt(px, pz), pz); state.heading = heading; state.pose = 'bow';
      const bear = wild.find(a => a.kind === 'bear');
      if (bear) { place(bear, bx, bz, Math.atan2(px - bx, pz - bz), 'charge'); bear.hp = bear.maxHp; bear.chargeT = 3; }
      place(partners.dog, px + fx * 4.5 + rx * 3.6, pz + fz * 4.5 + rz * 3.6, heading, 'alert');
      place(partners.horse, px - fx * 7 - rx * 5, pz - fz * 7 - rz * 5, heading + 0.7, 'alert');
      partners.eagle.group.position.set(bx - rx * 6, heightAt(bx, bz) + 13, bz - rz * 6);
      partners.eagle.heading = heading; partners.eagle.diveT = 0.7;
      markerTarget = bear || null;
      return {
        pos: [px, pz], heading, camYaw: heading + Math.PI - 0.34, camPitch: 0.1, camDist: 12,
        objective: `Defend yourself — bear attack! ${displayName(partners.dog)} barks at its flank, ${displayName(partners.eagle)} dives`,
      };
    }
    return null;
  }

  const debug = {
    get counts() {
      const c = { total: wild.length, alive: aliveWild().length };
      for (const a of wild) c[a.kind] = (c[a.kind] || 0) + (a.dead ? 0 : 1);
      return c;
    },
    get tamed() { return { horse: isTamed(partners.horse), dog: isTamed(partners.dog), eagle: isTamed(partners.eagle) }; },
    get names() { return { horse: displayName(partners.horse), dog: displayName(partners.dog), eagle: displayName(partners.eagle) }; },
    get bond() { return { ...store.partners }; },
    get riding() { return riding; },
    get horseStamina() { return Math.round(horseStamina); },
    get goods() { return { ...store.goods }; },
    groups: () => ({ horse: partners.horse.group, dog: partners.dog.group, eagle: partners.eagle.group }),
    tameAll() {
      for (const k in partners) {
        store.partners[k].tamed = true;
        store.partners[k].bond = Math.max(store.partners[k].bond, 20);
        if (!store.partners[k].name) store.partners[k].name = SUGGESTIONS[k][0];
        partners[k].perched = false; refreshPartnerVisual(partners[k]);
      }
      save(); say('All partners tamed (debug). H calls them; E rides the horse.');
      return debug.names;
    },
    nearestAnimal() {
      const n = nearestWild(state.pos.x, state.pos.z, 1e9);
      if (!n) return null;
      const a = n.actor;
      return { kind: a.kind, dist: Math.round(n.dist), x: Math.round(a.group.position.x), z: Math.round(a.group.position.z), hp: Math.round(a.hp), state: a.state };
    },
  };

  return { group, step, interact, key, moveOverride, debug, stage };
}
