// Instanced per-biome vegetation (wind shader) + parametric waterfalls.
// Exports: buildVegetation stepVegetation buildWaterfalls stepFalls FALLS
// Scatter points, counts and wind behaviour are unchanged; the polish is
// palette (desaturated sage/olive/dry-grass instead of neon green),
// layered canopies (pine + broadleaf), per-face colour jitter baked into
// the merged geometry, and softer layered waterfall sheets with foam.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD, HALF, heightAt, biomeAt, LAKE, FALLS as FALL_DEFS } from './worldHeightfield.js';
import { std, box, ball, cone } from './meshFactory.js';

const windTime = { value: 0 };
function windMat(opts, amp, hgt) {
  const m = new THREE.MeshStandardMaterial({
    roughness: 0.95, metalness: 0, flatShading: true, vertexColors: true,
    envMapIntensity: 0.35, ...opts,
  });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = windTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
       float sw = pow(clamp(position.y / ${hgt}, 0., 1.), 2.) * ${amp};
       float ph = instanceMatrix[3][0] * .045 + instanceMatrix[3][2] * .031;
       transformed.x += sin(uTime * 1.7 + ph) * sw;
       transformed.z += cos(uTime * 1.25 + ph * 1.7) * sw * .55;
       #endif`);
  };
  return m;
}

// Merge coloured parts into one geometry. Each face gets a deterministic
// brightness jitter and top-facing faces catch more light, so canopies
// and rocks read as many small facets instead of one flat fill.
function mergeParts(parts) {
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const [geo, hex, x, y, z, sx, sy, sz, rx = 0, rz = 0, ry = 0] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz)));
    const p = g.attributes.position, n = g.attributes.normal;
    c.setHex(hex);
    for (let i = 0; i < p.count; i += 3) {
      const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
      const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
      const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
      const hash = Math.sin(cx * 12.9898 + cy * 78.233 + cz * 37.719) * 43758.5453;
      const jitter = 0.93 + (hash - Math.floor(hash)) * 0.14;
      for (let k = 0; k < 3; k++) {
        pos.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k));
        nor.push(n.getX(i + k), n.getY(i + k), n.getZ(i + k));
        const topLight = 0.90 + Math.max(n.getY(i + k), 0) * 0.20;
        const f = jitter * topLight;
        col.push(c.r * f, c.g * f, c.b * f);
      }
    }
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return o;
}

const POCKETS = [[150, 185], [40, -60], [-700, -650], [760, -600], [-650, 700], [700, 730], [430, 345], [-60, 290], [-520, 565]];
let seed = 987654321;
const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
function scatter(count, share, accept) {
  const pts = []; let guard = 0;
  while (pts.length < count && guard++ < count * 60) {
    let x, z;
    if (rnd() < share) {
      const [cx, cz] = POCKETS[Math.floor(rnd() * 9)];
      x = cx + (rnd() + rnd() - 1) * 95; z = cz + (rnd() + rnd() - 1) * 95;
    } else { x = rnd() * (WORLD - 140) - HALF + 70; z = rnd() * (WORLD - 140) - HALF + 70; }
    const h = heightAt(x, z), b = biomeAt(x, z).id;
    if (Math.hypot(x - 150, z - 60) < 118) continue;
    if (Math.abs(x - 150) < 11 && z > 110 && z < 310) continue;
    if (Math.hypot(x - 430, z - 309) < 30 || Math.hypot(x + 520, z - 529) < 24) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * .92 && h < LAKE.y + 2) continue;
    if (accept(x, z, h, b)) pts.push([x, h, z, b]);
  }
  while (pts.length < count) {
    const [cx, cz] = POCKETS[pts.length % 9];
    const x = cx + 105 + rnd() * 20, z = cz + (rnd() - .5) * 60;
    pts.push([x, heightAt(x, z), z, biomeAt(x, z).id]);
  }
  return pts;
}
function instanced(geo, mat, pts, colours, sMin, sMax, shadow = false, receive = false) {
  const mesh = new THREE.InstancedMesh(geo, mat, pts.length);
  const d = new THREE.Object3D(), c = new THREE.Color();
  pts.forEach(([x, h, z, b], i) => {
    d.position.set(x, h - .15, z);
    d.rotation.set(0, rnd() * 6.283, 0);
    const s = sMin + rnd() * (sMax - sMin);
    d.scale.set(s, s * (.85 + rnd() * .45), s);
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
    // Per-instance hue/lightness drift so no two neighbours match exactly.
    c.setHex(colours[b] ?? 0xffffff)
      .offsetHSL((rnd() - .5) * .025, (rnd() - .5) * .07, (rnd() - .5) * .045)
      .multiplyScalar(.86 + rnd() * .28);
    mesh.setColorAt(i, c);
  });
  mesh.castShadow = shadow;
  mesh.receiveShadow = receive;
  mesh.frustumCulled = false;
  return mesh;
}
const prob = (b, t) => rnd() < (t[b] ?? 0.5);

const BARK = 0x6e4c2e, BARK_DARK = 0x54381f, BARK_LIGHT = 0x7f5c38;
function pineGeo() {
  return mergeParts([
    [new THREE.CylinderGeometry(.62, .98, .75, 8), BARK_DARK, 0, .3, 0, 1, 1, 1],
    [new THREE.CylinderGeometry(.30, .52, 3.2, 8, 1, true), BARK, 0, 1.9, 0, 1, 1, 1],
    [new THREE.CylinderGeometry(.15, .30, 3.6, 7, 1, true), BARK_LIGHT, .06, 4.9, 0, 1, 1, 1, 0, .045],
    [new THREE.CylinderGeometry(.06, .13, 2.3, 5, 1, true), BARK, .85, 4.3, .25, 1, 1, 1, .3, -.95],
    [new THREE.CylinderGeometry(.06, .12, 2.1, 5, 1, true), BARK, -.8, 5.0, -.3, 1, 1, 1, -.35, .9],
    [new THREE.CylinderGeometry(.05, .10, 1.8, 5, 1, true), BARK_LIGHT, .35, 5.9, -.7, 1, 1, 1, .95, -.4],
    [new THREE.ConeGeometry(3.5, 3.4, 8), 0x2c5736, 0, 5.7, 0, 1, 1, 1, 0, 0, .2],
    [new THREE.ConeGeometry(3.0, 3.7, 8, 1, true), 0x35663e, -.1, 7.5, .08, 1, 1, 1, 0, 0, .65],
    [new THREE.ConeGeometry(2.45, 3.9, 8, 1, true), 0x406f45, .12, 9.4, -.06, 1, 1, 1, 0, 0, .1],
    [new THREE.ConeGeometry(1.8, 3.7, 8, 1, true), 0x4d7f4c, -.08, 11.2, .05, 1, 1, 1, 0, 0, .5],
    [new THREE.ConeGeometry(1.05, 3.4, 7, 1, true), 0x5f9055, 0, 13.0, 0, 1, 1, 1],
    [new THREE.IcosahedronGeometry(.95, 0), 0x35663e, 1.75, 5.1, .55, 1.15, .68, 1],
    [new THREE.IcosahedronGeometry(.8, 0), 0x2c5736, -1.65, 6.2, -.45, 1.1, .66, 1],
  ]);
}
function broadleafGeo() {
  return mergeParts([
    [new THREE.CylinderGeometry(.66, 1.0, .7, 8), BARK_DARK, 0, .28, 0, 1, 1, 1],
    [new THREE.CylinderGeometry(.34, .60, 3.7, 8, 1, true), BARK, 0, 1.95, 0, 1, 1, 1, 0, .05],
    [new THREE.CylinderGeometry(.10, .20, 2.9, 6, 1, true), BARK_LIGHT, .95, 4.4, .3, 1, 1, 1, .25, -.75],
    [new THREE.CylinderGeometry(.09, .18, 2.7, 6, 1, true), BARK, -.9, 4.6, -.35, 1, 1, 1, -.3, .72],
    [new THREE.CylinderGeometry(.08, .15, 2.4, 6, 1, true), BARK_LIGHT, .1, 4.9, -.85, 1, 1, 1, .8, -.15],
    [new THREE.IcosahedronGeometry(2.65, 0), 0x4a7040, 0, 6.3, 0, 1.16, .82, 1.05],
    [new THREE.IcosahedronGeometry(2.0, 0), 0x557c46, 1.75, 7.4, .45, 1.1, .8, 1],
    [new THREE.IcosahedronGeometry(1.85, 0), 0x40663a, -1.75, 7.1, -.35, 1.08, .78, 1],
    [new THREE.IcosahedronGeometry(1.65, 0), 0x628a4e, .25, 8.7, -.25, 1.12, .8, 1],
    [new THREE.IcosahedronGeometry(1.15, 0), 0x72965a, -.65, 9.5, .55, 1.1, .76, 1],
    [new THREE.IcosahedronGeometry(.85, 0), 0x557c46, 1.15, 5.6, -1.15, 1.1, .72, 1],
  ]);
}
function grassGeo(dry) {
  const blades = dry
    ? [[0x7d9a54, 0, .85, 0, .05], [0x93a75e, .32, .68, .14, -.3], [0xa9b06a, -.3, .72, -.12, .28],
       [0x6b8c4c, .14, .55, -.3, -.12], [0x87995a, -.16, .6, .3, .14]]
    : [[0x5d8a48, 0, .85, 0, .05], [0x4f7d44, .32, .68, .14, -.3], [0x6f9a52, -.3, .72, -.12, .28],
       [0x87a95c, .14, .55, -.3, -.12], [0x557f46, -.16, .6, .3, .14]];
  const parts = blades.map(([hex, x, y, z, rz], i) =>
    [new THREE.ConeGeometry(.5 - i * .035, 1.7 - i * .14, 5, 1, true), hex, x, y, z, 1, 1, .42, (i - 2) * .14, rz]);
  if (dry) { // pale seed heads catch the light over dry meadows
    parts.push([new THREE.ConeGeometry(.13, .55, 5, 1, true), 0xd8c48e, .05, 1.85, .02, 1, 1, .7, 0, .08]);
    parts.push([new THREE.ConeGeometry(.11, .45, 5, 1, true), 0xcbb47e, -.34, 1.55, -.14, 1, 1, .7, 0, .3]);
  }
  return mergeParts(parts);
}
function flowerGeo(petal) {
  return mergeParts([
    [new THREE.CylinderGeometry(.035, .055, .85, 5, 1, true), 0x5f8552, 0, .42, 0, 1, 1, 1],
    [new THREE.ConeGeometry(.15, .5, 5), 0x4f7d44, .17, .34, 0, 1, 1, .4, 0, -1.05],
    [new THREE.ConeGeometry(.13, .44, 5), 0x5d8a48, -.15, .48, .05, 1, 1, .4, 0, 1.0],
    [new THREE.ConeGeometry(.23, .28, 7), 0x4a7040, 0, .86, 0, 1, 1, 1, Math.PI, 0],
    [new THREE.ConeGeometry(.37, .14, 8), petal, 0, 1.0, 0, 1, 1, 1],
    [new THREE.IcosahedronGeometry(.17, 0), 0xc47b2e, 0, 1.09, 0, 1, .68, 1],
  ]);
}

export function buildVegetation() {
  const g = new THREE.Group();
  // Trees: pines on alpine/salt and every third elsewhere, broadleaf in
  // the warm lowlands. Same scatter, same total count.
  const trees = scatter(645, .42, (x, z, h, b) => h < 112 && prob(b, { steppe: 1, alpine: .92, canyon: .55, dune: .16, salt: .05 }));
  const pinePts = trees.filter((p, i) => p[3] === 'alpine' || p[3] === 'salt' || i % 3 === 0);
  const leafPts = trees.filter((p, i) => !(p[3] === 'alpine' || p[3] === 'salt' || i % 3 === 0));
  const treeTints = { steppe: 0xe9edda, alpine: 0xbccfc4, canyon: 0xe8dcbc, dune: 0xefe3c2, salt: 0xd2e6dc };
  g.add(instanced(pineGeo(), windMat({ emissive: 0x0e2412, emissiveIntensity: .3 }, '0.30', '14.0'), pinePts, treeTints, .8, 1.55, true, true));
  g.add(instanced(broadleafGeo(), windMat({ emissive: 0x14260f, emissiveIntensity: .3 }, '0.22', '9.5'), leafPts, treeTints, .85, 1.6, true, true));
  // Grass: green and dry-seeded variants interleaved.
  const grass = scatter(3100, .5, (x, z, h, b) => h < 98 && prob(b, { steppe: 1, alpine: .8, canyon: .7, dune: .22, salt: .04 }));
  const grassTints = { steppe: 0xe4ecd4, alpine: 0xd2e2d4, canyon: 0xeee0b6, dune: 0xf4e8c0, salt: 0xcfe8de };
  g.add(instanced(grassGeo(false), windMat({ emissive: 0x16280e, emissiveIntensity: .28 }, '0.30', '1.7'),
    grass.filter((_, i) => i % 2 === 0), grassTints, .8, 1.7));
  g.add(instanced(grassGeo(true), windMat({ emissive: 0x201f0c, emissiveIntensity: .25 }, '0.34', '1.9'),
    grass.filter((_, i) => i % 2 === 1), grassTints, .8, 1.7));
  // Flowers: petal colour baked per group so stems stay green.
  const flowers = scatter(980, .62, (x, z, h, b) => h < 86 && (b === 'steppe' || b === 'alpine' || b === 'canyon'));
  [0xe0688f, 0xeebd4a, 0xa583cc, 0xf3ead8].forEach((hex, k) => {
    g.add(instanced(flowerGeo(hex), windMat({ emissive: hex, emissiveIntensity: .07 }, '0.16', '1.1'),
      flowers.filter((_, i) => i % 4 === k),
      { steppe: 0xffffff, alpine: 0xe8f0ee, canyon: 0xf7ecd2, dune: 0xffffff, salt: 0xffffff }, .85, 1.5));
  });
  // Bushes: deep sage blobs, sunlit crown, muted berries.
  const bushGeo = mergeParts([
    [new THREE.IcosahedronGeometry(1.05, 0), 0x3c6b3e, 0, .78, 0, 1.15, .78, 1.05],
    [new THREE.IcosahedronGeometry(.78, 0), 0x4a7a46, .72, .62, .3, 1.05, .75, 1],
    [new THREE.IcosahedronGeometry(.7, 0), 0x335f38, -.7, .58, -.28, 1, .72, 1.05],
    [new THREE.IcosahedronGeometry(.62, 0), 0x5c8a50, .08, 1.28, -.12, 1.1, .72, 1],
    [new THREE.IcosahedronGeometry(.45, 0), 0x6f9a5c, -.35, 1.18, .45, 1.1, .7, 1],
    [new THREE.OctahedronGeometry(.14), 0xd97b3f, .85, 1.02, .55, 1, 1, 1],
    [new THREE.OctahedronGeometry(.13), 0xe0a44a, -.55, 1.12, .62, 1, 1, 1],
    [new THREE.OctahedronGeometry(.13), 0xc95a3c, .28, .72, 1.02, 1, 1, 1],
    [new THREE.OctahedronGeometry(.12), 0xd97b3f, -1.05, .78, .18, 1, 1, 1],
    [new THREE.OctahedronGeometry(.12), 0xe8bc6b, .62, 1.5, -.3, 1, 1, 1],
  ]);
  const bushes = scatter(430, .5, (x, z, h, b) => h < 92 && prob(b, { steppe: 1, alpine: .7, canyon: .8, dune: .3, salt: .1 }));
  g.add(instanced(bushGeo, windMat({ emissive: 0x0f2410, emissiveIntensity: .28 }, '0.10', '1.9'), bushes,
    { steppe: 0xe8f0dc, alpine: 0xc9ded2, canyon: 0xf0e6c0, dune: 0xf4ecc8, salt: 0xd2ece2 }, .75, 1.6, false, true));
  // Rocks: warm/cool grey facets with a lichen cap.
  const rockGeo = mergeParts([
    [new THREE.DodecahedronGeometry(1, 0), 0x8d8172, 0, .3, 0, 1.15, .66, .9],
    [new THREE.DodecahedronGeometry(.55, 0), 0x7a6e5e, .85, .16, .35, 1, .6, .85],
    [new THREE.DodecahedronGeometry(.4, 0), 0x9c8f7c, -.8, .12, -.3, 1, .55, .9],
    [new THREE.DodecahedronGeometry(.3, 0), 0x6e6255, .35, .08, -.75, 1, .5, .9],
    [new THREE.OctahedronGeometry(.42), 0x8a9a6e, -.25, .82, .2, 1.25, .3, 1],
  ]);
  const rocks = scatter(380, .3, (x, z, h, b) => h < 150 && prob(b, { steppe: .8, alpine: 1, canyon: 1, dune: .7, salt: .9 }));
  g.add(instanced(rockGeo, windMat({ roughness: .98 }, '0.0', '1.0'), rocks,
    { steppe: 0xe6e0d2, alpine: 0xd6dee6, canyon: 0xeccfb4, dune: 0xf2e2c0, salt: 0xdcebe6 }, .55, 2.1, false, true));
  g.userData.counts = { trees: trees.length, grass: grass.length, flowers: flowers.length, bushes: bushes.length, rocks: rocks.length };
  return g;
}
export function stepVegetation(t) { windTime.value = t; }

export const FALLS = FALL_DEFS.map(f => {
  const lx = f.w * .78, lz = 7;
  return { ...f, y: heightAt(f.x, f.z) - 1,
    chestPos: { x: f.x + lx * Math.cos(f.ry) + lz * Math.sin(f.ry), z: f.z - lx * Math.sin(f.ry) + lz * Math.cos(f.ry) } };
});
const fallsAnim = [];

const FALL_FRAG = `varying vec2 vUv; uniform float uTime; uniform float uAlpha;
  void main(){
    float streak  = .5 + .5 * sin(vUv.x * 90. + sin(vUv.y * 10. - uTime * 2.6) * 2.4 + sin(vUv.x * 23.) * 3.);
    float streak2 = .5 + .5 * sin(vUv.x * 37. - 1.3 + sin(vUv.y * 6. - uTime * 1.8) * 1.8);
    float flow = fract(vUv.y * 2.2 + uTime * .42);
    float pulse = smoothstep(0., .25, flow) * smoothstep(1., .55, flow);
    vec3 col = mix(vec3(.08, .42, .55), vec3(.72, .90, .95), .32 + .30 * streak2 + .22 * pulse);
    col = mix(col, vec3(.93, .98, 1.), pow(streak, 3.) * .32);
    float foamN = .75 + .25 * sin(vUv.x * 150. + uTime * 6.5) * sin(vUv.x * 47. - uTime * 3.1);
    float foam = (smoothstep(.24, 0., vUv.y) + smoothstep(.92, 1., vUv.y) * .5) * foamN;
    float edge = smoothstep(0., .20, vUv.x) * smoothstep(1., .80, vUv.x);
    float alpha = (.40 + .26 * streak2 + .18 * pulse) * (.22 + .78 * edge) * uAlpha;
    gl_FragColor = vec4(mix(col, vec3(.97, .99, 1.), clamp(foam, 0., 1.)),
                        clamp(alpha + foam * .45 * uAlpha, 0., .94));
  }`;
function fallMat(alpha) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: windTime, uAlpha: { value: alpha } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: FALL_FRAG,
  });
}
// Bend a sheet: bulging belly, bottom kicking forward off the rock face.
function sheetGeo(w, h) {
  const geo = new THREE.PlaneGeometry(w, h, 6, 10);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const nx = p.getX(i) / w, t = p.getY(i) / h + .5;
    p.setZ(i, (1 - (nx * 2) * (nx * 2)) * 1.1 + (1 - t) * (1 - t) * 2.3);
  }
  geo.computeVertexNormals();
  return geo;
}

const rockGeoUnit = new THREE.IcosahedronGeometry(1, 1);
const mistGeo = new THREE.SphereGeometry(1, 14, 10);
function rockBall(parent, mat, r, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(rockGeoUnit, mat);
  m.position.set(x, y, z);
  m.scale.set(r * sx, r * sy, r * sz);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
function waterfall(f) {
  const g = new THREE.Group();
  g.position.set(f.x, f.y, f.z);
  g.rotation.y = f.ry;
  const rock = std(0x8a7c6c, .98, { flatShading: true });
  const rockD = std(0x65584c, .98, { flatShading: true });
  const rockWet = std(0x4c443c, .82, { flatShading: true });
  const moss = std(0x5c7a4a, .98, { flatShading: true });
  for (let i = 0; i < 14; i++) {
    const t = i / 13, x = (t - .5) * f.w * 2.1, y = f.h * (.24 + .5 * Math.sin(t * Math.PI));
    const r = rockBall(g, i % 3 === 0 ? rockD : rock, f.w * .34, x, y, -6.5, 1.15, y / (f.w * .34), .8);
    r.rotation.set(rnd(), rnd() * 3, rnd() * .4);
  }
  // Ledges the two tiers pour over, mossy on top, wet-dark underneath.
  const ledge1 = box(g, rockD, f.w * 1.5, f.h * .16, 7, 0, f.h * .52, -3.5); ledge1.rotation.z = .02;
  const ledge2 = box(g, rock, f.w * 1.25, f.h * .14, 6, 0, f.h * .97, -4.5); ledge2.rotation.z = -.015;
  for (let i = 0; i < 7; i++) {
    const mx = (rnd() - .5) * f.w * 1.7;
    rockBall(g, moss, .9 + rnd() * 1.4, mx, f.h * .585, -3 + rnd() * 2.5, 1.3, .32, 1);
    rockBall(g, moss, .8 + rnd() * 1.2, mx * .8, f.h * 1.035, -4 + rnd() * 2, 1.3, .3, 1);
  }
  for (const s of [-1, 1]) { // flanking boulder columns frame the drop
    for (let i = 0; i < 4; i++) {
      const b = rockBall(g, i % 2 ? rock : rockD, 2.2 + rnd() * 1.8,
        s * (f.w * .72 + rnd() * 1.5), 2 + i * f.h * .2, 1.5 - i * 1.2, 1.1, .85, .95);
      b.rotation.y = rnd() * 3;
    }
  }
  // Three layered sheets per tier: wide faint back, main body, bright core.
  const mats = [fallMat(.5), fallMat(1), fallMat(.72)];
  const sheet = (w, h, y, z, mi) => {
    const m = new THREE.Mesh(sheetGeo(w, h), mats[mi]);
    m.position.set(0, y, z);
    m.renderOrder = 3 + mi;
    m.frustumCulled = false;
    g.add(m);
  };
  for (const [w, h, y, z] of [[f.w, f.h * .46, f.h * .76, .6], [f.w * 1.12, f.h * .52, f.h * .27, 2.6]]) {
    sheet(w * 1.22, h * 1.02, y, z - .55, 0);
    sheet(w, h, y, z, 1);
    sheet(w * .55, h * .98, y, z + .55, 2);
  }
  // Plunge pool matching the lake's clearcoat water.
  const pool = new THREE.Mesh(new THREE.CircleGeometry(f.w * .95, 40),
    new THREE.MeshPhysicalMaterial({
      color: 0x1a7f96, roughness: .07, metalness: 0, transparent: true, opacity: .9,
      clearcoat: 1, clearcoatRoughness: .12, envMapIntensity: 1.3,
      emissive: 0x04262e, emissiveIntensity: .35,
    }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, .55, 9);
  pool.renderOrder = 2;
  pool.receiveShadow = true;
  g.add(pool);
  // Impact foam where the lower tier lands.
  const foam = new THREE.Mesh(new THREE.CircleGeometry(f.w * .46, 32),
    new THREE.MeshBasicMaterial({ color: 0xf2fbfc, transparent: true, opacity: .42, depthWrite: false }));
  foam.rotation.x = -Math.PI / 2;
  foam.scale.set(1.25, .62, 1);
  foam.position.set(0, .68, 5.6);
  foam.renderOrder = 4;
  g.add(foam);
  // Riverbank: wet boulders at the waterline, dry rock + reeds behind.
  const reedA = std(0x6b8c4c, .95, { flatShading: true });
  const reedB = std(0xa9a05e, .95, { flatShading: true });
  for (let i = 0; i < 13; i++) {
    const a = i / 13 * Math.PI * 2 + .3;
    if (Math.sin(a) < -.55) continue;
    const rr = f.w * .98;
    const b = rockBall(g, i % 3 === 0 ? rockWet : i % 2 ? rock : rockD, 1.1 + rnd() * 1.3,
      Math.cos(a) * rr, .1, 9 + Math.sin(a) * rr * .92, 1.15, .62, .95);
    b.rotation.y = rnd() * 3;
    if (i % 2 === 0) {
      for (let k = 0; k < 3; k++) {
        const reed = cone(g, k % 2 ? reedB : reedA, .09, 2.4 + rnd() * 1.2,
          Math.cos(a) * (rr + 1.2) + (rnd() - .5), 1.1, 9 + Math.sin(a) * (rr + 1.2) * .92 + (rnd() - .5), 5);
        reed.rotation.set((rnd() - .5) * .35, 0, (rnd() - .5) * .35);
        reed.castShadow = false;
      }
    }
  }
  const ripples = [], mists = [];
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(new THREE.RingGeometry(.92, 1, 40),
      new THREE.MeshBasicMaterial({ color: 0xd8fbff, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide }));
    r.rotation.x = -Math.PI / 2;
    r.position.set(0, .72, 8.2);
    r.renderOrder = 4;
    r.userData.ph = i / 3;
    g.add(r); ripples.push(r);
  }
  for (let i = 0; i < 7; i++) {
    const mr = 2.2 + rnd() * 2;
    const m = new THREE.Mesh(mistGeo,
      new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: .18, depthWrite: false }));
    m.position.set((rnd() - .5) * f.w * 1.1, 1.6 + rnd() * 2.6, 5.5 + rnd() * 4);
    m.scale.set(mr, mr * .55, mr);
    m.userData.r = mr;
    g.add(m);
    m.castShadow = m.receiveShadow = false;
    m.renderOrder = 6;
    m.userData.ph = rnd();
    mists.push(m);
  }
  if (f.chest) {
    const cave = new THREE.Mesh(new THREE.CircleGeometry(4.6, 24),
      new THREE.MeshBasicMaterial({ color: 0x0c0a12 }));
    cave.position.set(f.w * .78, 4.2, 1.2);
    g.add(cave);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(4.6, .55, 8, 24), rockD);
    rim.position.copy(cave.position);
    rim.castShadow = true;
    g.add(rim);
    const ch = new THREE.Group();
    ch.position.set(f.w * .78, .7, 7);
    g.add(ch);
    box(ch, std(0x7a4a22, .85), 2.2, 1.1, 1.4, 0, .55, 0);
    for (const px of [-.55, 0, .55]) box(ch, std(0x5d3a1a, .9), .07, 1.12, .04, px, .55, .71);
    box(ch, std(0x8f5a2a, .85), 2.3, .55, 1.5, 0, 1.3, -.25).rotation.x = -.5;
    box(ch, std(0xf4c44e, .32, { metalness: .85, emissive: 0x6e4a05, emissiveIntensity: .7 }), .4, .7, .16, 0, .95, .72);
    ball(ch, std(0xffd23e, .35, { metalness: .6, emissive: 0x8a5a00, emissiveIntensity: .85 }), .55, 0, 1.15, .2, 1.4, .55, 1);
    for (const bx of [-.72, .72]) box(ch, std(0x3a3f4a, .42, { metalness: .8 }), .18, 1.2, 1.52, bx, .62, 0);
    box(ch, std(0x5d3d24, .9), 2.34, .16, 1.54, 0, .14, 0);
  }
  fallsAnim.push({ ripples, mists, maxR: f.w * .85, foam });
  return g;
}
export function buildWaterfalls() {
  const g = new THREE.Group();
  for (const f of FALLS) g.add(waterfall(f));
  return g;
}
export function stepFalls(t) {
  for (const a of fallsAnim) {
    for (const r of a.ripples) {
      const f = (t * .2 + r.userData.ph) % 1, s = 1 + f * a.maxR;
      r.scale.set(s, s, 1);
      r.material.opacity = .5 * (1 - f);
    }
    for (const m of a.mists) {
      const f = (t * .12 + m.userData.ph) % 1;
      m.material.opacity = .20 * (1 - f);
      const s = (.7 + f * .95) * (m.userData.r || 1);
      m.scale.set(s, s * .55, s);
    }
    if (a.foam) a.foam.material.opacity = .36 + Math.sin(t * 2.3) * .07;
  }
}
