// The five heliostats, the Solstice Ring and the Broken Arch:
// giant readable landmarks. Exports: buildHeliostat buildSolsticeRing buildSaltArch
// Materials lean on metalness/roughness/envMapIntensity (brass, blued
// steel, mirror glass) with just enough emissive to stay readable if the
// scene has no environment map. userData contracts used by main.js are
// preserved: {orb, petals, beam, mirrorMat} with beam.children[0]=sheath,
// [1]=core; ring {ring, inner, heart} with inner spinning around z.
import * as THREE from '../vendor/three.module.min.js';
import { HELIOSTATS, RING, heightAt, SALT_ARCH } from './worldHeightfield.js';

const stone = new THREE.MeshStandardMaterial({
  color: 0xe3d3ae, roughness: 0.82, metalness: 0, flatShading: false, envMapIntensity: 0.45 });
const stoneTrim = new THREE.MeshStandardMaterial({
  color: 0xf0e2c2, roughness: 0.76, metalness: 0, flatShading: false, envMapIntensity: 0.5 });
const darkStone = new THREE.MeshStandardMaterial({
  color: 0x4a4038, roughness: 0.94, metalness: 0, flatShading: false, envMapIntensity: 0.3 });
const brass = new THREE.MeshPhysicalMaterial({
  color: 0xc9973f, roughness: 0.32, metalness: 0.92, clearcoat: 0.35,
  envMapIntensity: 1.3, emissive: 0x4a2c05, emissiveIntensity: 0.32 });
const gold = new THREE.MeshPhysicalMaterial({
  color: 0xe0aa42, roughness: 0.24, metalness: 0.94, clearcoat: 0.5,
  envMapIntensity: 1.45, emissive: 0x6e4208, emissiveIntensity: 0.38 });
const steel = new THREE.MeshStandardMaterial({
  color: 0x93a7ba, roughness: 0.28, metalness: 0.95,
  envMapIntensity: 1.35, emissive: 0x1c2836, emissiveIntensity: 0.35 });
const steelDark = new THREE.MeshStandardMaterial({
  color: 0x3c4654, roughness: 0.42, metalness: 0.88,
  envMapIntensity: 1.1, emissive: 0x0d1218, emissiveIntensity: 0.3 });

function add(parent, geo, mat, x, y, z, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function halo(parent, r, color, opacity, y = 0) {
  const h = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16),
    new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false,
    }));
  h.position.y = y;
  h.renderOrder = 4;
  parent.add(h);
  return h;
}

export function buildHeliostat(site) {
  const g = new THREE.Group();
  g.position.set(site.x, site.y, site.z);
  add(g, new THREE.CylinderGeometry(24, 27, 2.6, 8), darkStone, 0, 1.3, 0);
  add(g, new THREE.CylinderGeometry(18.5, 20.5, 1.4, 8), stoneTrim, 0, 3.2, 0);
  add(g, new THREE.CylinderGeometry(16, 21, 6, 8), stone, 0, 5.4, 0);
  const inlay = add(g, new THREE.TorusGeometry(22.5, 0.45, 8, 8), brass, 0, 2.75, 0, false);
  inlay.rotation.x = Math.PI / 2;
  const inlay2 = add(g, new THREE.TorusGeometry(19.6, 0.22, 6, 48), steel, 0, 3.95, 0, false);
  inlay2.rotation.x = Math.PI / 2;
  const studGeo = new THREE.SphereGeometry(0.55, 12, 9);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    add(g, studGeo, brass, Math.cos(a) * 21, 3.1, Math.sin(a) * 21, false);
  }
  // Pylon: smooth tapered shaft, brass ribs following the taper, collars.
  add(g, new THREE.CylinderGeometry(3.0, 6.2, 56, 12), stone, 0, 36, 0);
  const ribGeo = new THREE.BoxGeometry(0.38, 47, 0.38);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const rib = add(g, ribGeo, brass, Math.cos(a) * 4.42, 35, Math.sin(a) * 4.42, false);
    rib.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(-Math.cos(a) * 0.057, 1, -Math.sin(a) * 0.057).normalize());
  }
  for (const [cy, cr] of [[14, 5.6], [30, 4.7], [48, 3.8]]) {
    add(g, new THREE.CylinderGeometry(cr, cr + 0.5, 1.6, 12), brass, 0, cy, 0);
    add(g, new THREE.CylinderGeometry(cr - 0.35, cr - 0.35, 0.45, 12), steel, 0, cy + 1.05, 0, false);
  }
  // Mirror petals: glass disc in a framed panel (dark backing, brass rim,
  // steel inner ring + spoke, brass hub with an amber heart).
  const mirrorMat = new THREE.MeshPhysicalMaterial({
    color: 0xd7f2ff, roughness: 0.06, metalness: 0.92, clearcoat: 1,
    clearcoatRoughness: 0.08, envMapIntensity: 1.7,
    emissive: 0x2a5a78, emissiveIntensity: 0.5, side: THREE.DoubleSide,
  });
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0xffc46b, roughness: 0.3, metalness: 0.2,
    emissive: 0xa8640a, emissiveIntensity: 0.9, flatShading: true });
  const discGeo = new THREE.CircleGeometry(8.5, 28);
  const backGeo = new THREE.CircleGeometry(8.95, 28);
  const rimGeo = new THREE.TorusGeometry(8.5, 0.38, 10, 36);
  const ringGeo = new THREE.TorusGeometry(5.4, 0.16, 8, 32);
  const spokeGeo = new THREE.BoxGeometry(16.5, 0.3, 0.14);
  const hubGeo = new THREE.SphereGeometry(1.05, 16, 12);
  const gemGeo = new THREE.IcosahedronGeometry(0.52, 0);
  const petals = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const petal = new THREE.Mesh(discGeo, mirrorMat);
    const a = (i / 8) * Math.PI * 2;
    petal.position.set(Math.cos(a) * 12, 62 + Math.sin(i * 2.3) * 3, Math.sin(a) * 12);
    petal.lookAt(new THREE.Vector3(site.x, site.y + 150, site.z).sub(g.position).add(petal.position));
    petal.castShadow = true;
    const back = new THREE.Mesh(backGeo, steelDark); back.position.z = -0.2; petal.add(back);
    petal.add(new THREE.Mesh(rimGeo, brass));
    const inner = new THREE.Mesh(ringGeo, steel); inner.position.z = 0.07; petal.add(inner);
    const spoke = new THREE.Mesh(spokeGeo, steelDark);
    spoke.position.z = 0.04; spoke.rotation.z = i * Math.PI / 4; petal.add(spoke);
    const hub = new THREE.Mesh(hubGeo, brass); hub.position.z = 0.45; petal.add(hub);
    const gem = new THREE.Mesh(gemGeo, gemMat); gem.position.z = 1.25; petal.add(gem);
    petals.add(petal);
  }
  g.add(petals);
  // Orb: smooth emissive sphere, brass equator, layered halo.
  const orb = add(g, new THREE.SphereGeometry(5.2, 28, 20),
    new THREE.MeshPhysicalMaterial({
      color: 0xfff2c8, roughness: 0.12, metalness: 0.15, clearcoat: 0.6,
      envMapIntensity: 1.0, emissive: 0xffb03a, emissiveIntensity: 0.9,
    }), 0, 66, 0, false);
  const equator = add(g, new THREE.TorusGeometry(5.45, 0.32, 10, 40), brass, 0, 66, 0, false);
  equator.rotation.x = Math.PI / 2.25;
  halo(g, 7.4, 0xffc46b, 0.16, 66);
  halo(g, 10.8, 0xff9e3c, 0.06, 66);
  // Guardian obelisks with brass bands and pyramid tips.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const ox = Math.cos(a) * 34, oz = Math.sin(a) * 34, oh = 30 + (i % 2) * 9;
    const ob = add(g, new THREE.BoxGeometry(4, oh, 4), darkStone, ox, 15, oz);
    ob.rotation.y = a;
    const band = add(g, new THREE.BoxGeometry(4.5, 0.8, 4.5), brass, ox, 15 + oh * 0.28, oz, false);
    band.rotation.y = a;
    const obBase = add(g, new THREE.BoxGeometry(7, 3, 7), stone, ox, 1.5, oz);
    obBase.rotation.y = a;
    const cap = add(g, new THREE.BoxGeometry(5, 1.2, 5), stoneTrim, ox, 15 + oh / 2 + 0.6, oz);
    cap.rotation.y = a;
    const tip = add(g, new THREE.ConeGeometry(3.4, 6, 4), gold, ox, 15 + oh / 2 + 4.2, oz, false);
    tip.rotation.y = a;
  }
  { // fast-travel signpost at the heliostat foot
    const wood = new THREE.MeshStandardMaterial({ color: 0x6e4525, roughness: 0.9, flatShading: false, envMapIntensity: 0.35 });
    const woodLight = new THREE.MeshStandardMaterial({ color: 0x8a5f36, roughness: 0.88, flatShading: false, envMapIntensity: 0.35 });
    add(g, new THREE.CylinderGeometry(1.1, 1.4, 0.5, 12), darkStone, 14, 0.25, 14);
    add(g, new THREE.CylinderGeometry(0.16, 0.21, 3.4, 10), wood, 14, 1.7, 14);
    for (let i = 0; i < 3; i++) {
      const board = add(g, new THREE.BoxGeometry(2.6 - i * 0.4, 0.42, 0.1),
        i % 2 ? woodLight : wood, 14 + (i % 2 ? 0.7 : -0.7), 3.0 - i * 0.55, 14);
      board.rotation.y = (i - 1) * 0.5;
      const edge = add(g, new THREE.BoxGeometry(2.6 - i * 0.4, 0.07, 0.13),
        brass, board.position.x, board.position.y + 0.24, 14, false);
      edge.rotation.y = board.rotation.y;
    }
    add(g, new THREE.ConeGeometry(0.22, 0.55, 10), brass, 14, 3.75, 14, false);
  }
  // Beam to the Ring: sheath + core (children 0/1, animated by main),
  // plus a wide faint outer wash and glow bulbs at both ends.
  const from = new THREE.Vector3(site.x, site.y + 66, site.z);
  const to = new THREE.Vector3(RING.x, RING.y, RING.z);
  const len = from.distanceTo(to);
  const beam = new THREE.Group();
  const beamMat = (color, opacity) => new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, fog: false });
  const sheath = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.6, len, 14, 1, true), beamMat(0xff9e22, 0.2));
  const core = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.0, len, 12, 1, true), beamMat(0xfff3cf, 0.72));
  const wash = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 10, len, 14, 1, true), beamMat(0xff8a1e, 0.07));
  beam.add(sheath, core, wash);
  for (const [ey, er, eo] of [[-len / 2, 6.5, 0.30], [len / 2, 9.5, 0.26]]) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(er, 20, 14), beamMat(0xffc46b, eo));
    bulb.position.y = ey;
    bulb.renderOrder = 4;
    beam.add(bulb);
  }
  beam.position.copy(from).lerp(to, 0.5);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  beam.visible = false;
  g.userData = { orb, petals, beam, mirrorMat };
  return { group: g, beam };
}

export function buildSolsticeRing() {
  const g = new THREE.Group();
  g.position.set(RING.x, RING.y, RING.z);
  const ring = add(g, new THREE.TorusGeometry(64, 4.6, 14, 96), gold, 0, 0, 0);
  // Inner assembly spins as one (main rotates userData.inner around z):
  // glowing ring, steel orbit ring, and the beads riding between them.
  const inner = new THREE.Group();
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffe9b0, transparent: true, opacity: 0.7,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(48, 1.5, 10, 80), glowMat);
  inner.add(glowRing);
  inner.add(new THREE.Mesh(new THREE.TorusGeometry(56, 0.55, 8, 88), steel));
  const beadGeo = new THREE.IcosahedronGeometry(1.7, 0);
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    const bead = new THREE.Mesh(beadGeo, glowMat);
    bead.position.set(Math.cos(a) * 56, Math.sin(a) * 56, 0);
    inner.add(bead);
  }
  g.add(inner);
  const shardGeo = new THREE.OctahedronGeometry(4.5);
  const collarGeo = new THREE.TorusGeometry(2.6, 0.5, 8, 20);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const shard = add(g, shardGeo, gold, Math.cos(a) * 64, Math.sin(a) * 64, 0, false);
    shard.rotation.z = a + Math.PI / 2;
    shard.scale.set(0.8, 1.35, 0.8);
    const collar = add(g, collarGeo, brass, Math.cos(a) * 64, Math.sin(a) * 64, 0, false);
    collar.rotation.z = a;
  }
  const heart = add(g, new THREE.SphereGeometry(9, 28, 20),
    new THREE.MeshPhysicalMaterial({
      color: 0xfff6d8, roughness: 0.14, metalness: 0.1, clearcoat: 0.7,
      envMapIntensity: 1.0, emissive: 0xffa028, emissiveIntensity: 1.05,
    }), 0, 0, 0, false);
  halo(g, 13.5, 0xffb84d, 0.14);
  halo(g, 19.5, 0xff9e3c, 0.055);
  const groundY = heightAt(RING.x, RING.z);
  const spireH = RING.y - groundY;
  add(g, new THREE.CylinderGeometry(2.2, 9, spireH, 12), stone, 0, -spireH / 2, 0);
  add(g, new THREE.CylinderGeometry(3.4, 4.2, 3, 12), brass, 0, -9, 0, false);
  for (const fy of [0.38, 0.62, 0.84]) {
    const r = 2.2 + (9 - 2.2) * fy + 0.35;
    add(g, new THREE.CylinderGeometry(r, r + 0.3, 1.1, 12), brass, 0, -spireH * fy, 0, false);
  }
  add(g, new THREE.CylinderGeometry(11, 14, 5, 12), darkStone, 0, -spireH + 2, 0);
  for (let i = 0; i < 4; i++) { // buttress fins at the spire foot
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const fin = add(g, new THREE.BoxGeometry(1.6, 16, 7), darkStone,
      Math.cos(a) * 10.5, -spireH + 8, Math.sin(a) * 10.5);
    fin.rotation.y = -a;
    fin.rotation.z = Math.cos(a) * 0.32;
    fin.rotation.x = -Math.sin(a) * 0.32;
  }
  g.userData = { ring, inner, heart };
  return g;
}

export function buildSaltArch() {
  const g = new THREE.Group();
  const x = SALT_ARCH.x, z = SALT_ARCH.z, y = heightAt(x, z);
  g.position.set(x, y, z);
  g.rotation.y = 0.65;
  for (const s of [-1, 1]) {
    const leg = add(g, new THREE.BoxGeometry(15, 92, 15), darkStone, s * 44, 46, 0);
    leg.rotation.z = -s * 0.10;
    add(g, new THREE.BoxGeometry(21, 6, 21), stone, s * 46, 3, 0);
    add(g, new THREE.BoxGeometry(18, 6, 18), stoneTrim, s * 40, 90, 0);
    // Masonry bands + brass plaque following the leg's lean.
    for (const by of [20, 46, 72]) {
      const d = (by - 46) / 0.995;
      const band = add(g, new THREE.BoxGeometry(16.2, 2.4, 16.2),
        by === 46 ? brass : stoneTrim, s * 44 + s * 0.0998 * d, by, 0, by !== 46);
      band.rotation.z = -s * 0.10;
    }
    const plaque = add(g, new THREE.BoxGeometry(5, 7, 0.6), brass, s * 42.4, 30, 7.8, false);
    plaque.rotation.z = -s * 0.10;
  }
  const arc = add(g, new THREE.TorusGeometry(46, 8, 12, 44, Math.PI), stone, 0, 88, 0);
  // Voussoir blocks over the arc: segmented masonry instead of a plain tube.
  for (let i = 0; i < 11; i++) {
    const a = (15 + i * 15) * Math.PI / 180;
    const block = add(g, new THREE.BoxGeometry(10.6, 17.6, 17.2),
      i % 2 ? stoneTrim : stone, Math.cos(a) * 46, 88 + Math.sin(a) * 46, 0);
    block.rotation.z = a - Math.PI / 2;
  }
  add(g, new THREE.TorusGeometry(37.5, 1.1, 8, 44, Math.PI), brass, 0, 88, 0, false);
  add(g, new THREE.TorusGeometry(54.6, 0.85, 8, 44, Math.PI), steel, 0, 88, 0, false);
  const key = add(g, new THREE.OctahedronGeometry(9), gold, 0, 138, 0, false);
  key.scale.set(0.85, 1.25, 0.85);
  const keyRing = add(g, new THREE.TorusGeometry(10.6, 0.7, 8, 36), brass, 0, 138, 0, false);
  keyRing.rotation.x = 0.35;
  halo(g, 13, 0xffc46b, 0.07, 138);
  return g;
}
