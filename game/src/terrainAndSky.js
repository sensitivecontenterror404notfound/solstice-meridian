// Terrain mesh with baked biome colours, caldera lake, gradient sky dome,
// clouds and the lake viaduct. Exports: buildTerrain buildLake buildSky
// buildClouds buildViaduct
// Visual notes: heightfield/gameplay geometry is untouched. The raw biome
// palette from worldHeightfield is neon-bright, so colours are re-graded
// here (desaturate, dry-grass/sand/salt targets, slope rock, snowline,
// shoreline) and shaded smooth with a subtle procedural detail breakup
// in the fragment shader instead of faceted posterised fog.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD, HALF, heightAt, groundColour, LAKE, fbm, VIADUCT } from './worldHeightfield.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix3 = (c, t, k) => [c[0] + (t[0] - c[0]) * k, c[1] + (t[1] - c[1]) * k, c[2] + (t[2] - c[2]) * k];

// Re-grade one raw biome colour (sRGB-ish 0..1) into a natural palette.
function gradeGround(x, z, h, slope) {
  let c = groundColour(x, z, h, slope);
  // 1. Pull saturation down toward luminance: kills the neon cast while
  //    keeping each biome's hue identity.
  const lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  c = mix3(c, [lum, lum, lum], 0.34);
  const rockAmt = sstep(0.30, 0.68, slope);
  const greenDom = c[1] - Math.max(c[0], c[2]);
  const redDom = c[0] - Math.max(c[1], c[2]);
  // 2. Steppe greens -> meadow, with dry-grass patches drifting through.
  if (greenDom > 0.04) {
    c = mix3(c, [0.36, 0.50, 0.27], Math.min(0.55, greenDom * 1.7));
    const dry = sstep(0.52, 0.80, fbm(x / 170 + 7, z / 170 - 3)) * sstep(52, 30, h) * (1 - rockAmt);
    c = mix3(c, [0.67, 0.58, 0.33], dry * 0.55);
    const lush = sstep(340, 150, Math.hypot(x - LAKE.x, z - LAKE.z)) * sstep(26, 12, h);
    c = mix3(c, [0.29, 0.47, 0.27], lush * 0.35); // greener near the lake
  }
  // 3. Dune/canyon reds -> sand low down, terracotta rock higher up.
  if (redDom > 0.04) {
    const target = mix3([0.79, 0.63, 0.42], [0.57, 0.38, 0.28], sstep(16, 62, h));
    c = mix3(c, target, Math.min(0.62, redDom * 1.6));
  }
  // 4. Salt flats: pale mineral crust, not turquoise plastic.
  if (c[2] > c[0] + 0.07 && c[1] > c[0] + 0.07 && h < 30) {
    c = mix3(c, [0.81, 0.87, 0.84], 0.62);
    c = mix3(c, [0.94, 0.96, 0.94], sstep(0.62, 0.85, fbm(x / 65 + 21, z / 65)) * 0.35);
  }
  // 5. High pale ground cools toward alpine blue-grey before the snowline.
  if (h > 38 && c[2] >= c[1] - 0.05) c = mix3(c, [0.80, 0.85, 0.93], sstep(38, 78, h) * 0.38);
  // 6. Broad mottling so large flats never read as one flat fill.
  const mottle = 0.93 + 0.14 * fbm(x / 44, z / 44) + 0.05 * (fbm(x / 13 + 31, z / 13) - 0.5);
  c = [c[0] * mottle, c[1] * mottle, c[2] * mottle];
  // 7. Slope rock: warm brown low, cool granite high, faint strata bands.
  if (rockAmt > 0.01) {
    let rock = mix3([0.42, 0.36, 0.30], [0.46, 0.48, 0.53], sstep(52, 118, h));
    const band = 0.92 + 0.08 * Math.sin(h * 1.35 + fbm(x / 60, z / 60) * 3.2);
    rock = [rock[0] * band, rock[1] * band, rock[2] * band];
    c = mix3(c, rock, rockAmt * 0.92);
  }
  // 8. Snowline with a noise-broken edge, thinner on steep faces.
  const snow = sstep(66, 102, h + (fbm(x / 95 + 13, z / 95) - 0.5) * 16) * (1 - rockAmt * 0.55);
  if (snow > 0.01) c = mix3(c, [0.93, 0.95, 0.99], snow);
  // 9. Lake shoreline: pale sand, then a darker wet band at the waterline.
  if (Math.hypot(x - LAKE.x, z - LAKE.z) < 345) {
    c = mix3(c, [0.80, 0.71, 0.53], sstep(7.6, 4.4, h) * 0.65 * (1 - rockAmt));
    c = mix3(c, [0.54, 0.47, 0.37], sstep(4.7, 3.4, h) * 0.5);
  }
  // Vertex colours live in linear space; convert the sRGB grade properly
  // (the old ^1.85 both darkened and re-saturated the result).
  return [Math.pow(clamp(c[0], 0, 1), 2.2), Math.pow(clamp(c[1], 0, 1), 2.2), Math.pow(clamp(c[2], 0, 1), 2.2)];
}

export function buildTerrain() {
  const SEG = 185;
  const geo = new THREE.PlaneGeometry(WORLD, WORLD, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), z = pos.getZ(i);
    const jh = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
    if (Math.hypot(x - 150, z - 60) > 165 && !(Math.abs(x - 150) < 16 && z > 60 && z < 320) && Math.abs(x) < 1180 && Math.abs(z) < 1180) {
      x += ((jh - Math.floor(jh)) - 0.5) * 7;
      z += ((jh * 7 % 1) - 0.5) * 7;
      pos.setX(i, x); pos.setZ(i, z);
    }
    const h = heightAt(x, z);
    pos.setY(i, h);
    const e = 9;
    const slope = Math.min(1, Math.hypot(heightAt(x + e, z) - h, heightAt(x, z + e) - h) / e);
    colours.set(gradeGround(x, z, h, slope), i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geo.computeVertexNormals(); // smooth rolling shade; colour carries the detail
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.97, metalness: 0,
    flatShading: false, envMapIntensity: 0.35, dithering: true,
  });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying float vH; varying vec3 vWp;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vH = position.y; vWp = position;');
    sh.fragmentShader = `varying float vH; varying vec3 vWp;
      float gHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float gNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x),
                   mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y); }
    ` + sh.fragmentShader
      // Close-range ground breakup (grass/dirt grain), faded out with
      // distance so it never shimmers on the horizon.
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gFade = smoothstep(280.0, 55.0, length(vViewPosition));
        float gDet = gNoise(vWp.xz * 0.55) * 0.62 + gNoise(vWp.xz * 2.7) * 0.38;
        diffuseColor.rgb *= mix(1.0, 0.90 + gDet * 0.20, gFade);
        diffuseColor.rgb *= mix(1.0, 0.965 + gNoise(vWp.xz * 9.0) * 0.07, gFade);`)
      // Only a whisper of emissive now: cool shadow lift, warm sunlit tops,
      // faint blue snow glow. (The old values washed the whole map flat.)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float snowMask = smoothstep(70.0, 112.0, vH);
        totalEmissiveRadiance += vec3(0.10, 0.14, 0.22) * 0.10 * snowMask;
        float band = smoothstep(0.35, 0.95, normal.y);
        totalEmissiveRadiance += mix(vec3(0.012, 0.016, 0.028), vec3(0.030, 0.020, 0.006), band);`)
      // Smooth height-attenuated fog (peaks stay readable); no posterising.
      .replace('#include <fog_fragment>', `
        float fogFactor = smoothstep(fogNear, fogFar, vFogDepth)
          * exp(-max(vH - 35.0, 0.0) / 95.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(fogFactor, 0.0, 0.96));`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

// Soft radial alpha texture (sun glint on water, lamp halos).
let radialTex = null;
function radialTexture() {
  if (radialTex) return radialTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  const gr = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.4, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128);
  radialTex = new THREE.CanvasTexture(cv);
  return radialTex;
}

export function buildLake() {
  const g = new THREE.Group();
  // Deep body under a clearcoat surface gives the water depth at the rim
  // instead of one flat translucent disc.
  const deep = new THREE.Mesh(
    new THREE.CircleGeometry(LAKE.r * 0.995, 72),
    new THREE.MeshStandardMaterial({ color: 0x0b5a72, roughness: 0.35, metalness: 0, envMapIntensity: 0.6 }));
  deep.geometry.rotateX(-Math.PI / 2);
  deep.position.set(LAKE.x, LAKE.y - 0.4, LAKE.z);
  g.add(deep);
  const surfGeo = new THREE.CircleGeometry(LAKE.r, 72);
  surfGeo.rotateX(-Math.PI / 2);
  const surf = new THREE.Mesh(surfGeo, new THREE.MeshPhysicalMaterial({
    color: 0x1a7f96, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.88,
    clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.45,
    emissive: 0x04262e, emissiveIntensity: 0.35,
  }));
  surf.position.set(LAKE.x, LAKE.y, LAKE.z);
  surf.receiveShadow = true;
  g.add(surf);
  // Foam lace + wet-sand ring feather the shoreline into the terrain.
  const rings = [
    [0.962, 1.0, 0xeaf7f2, 0.34, -0.06],
    [1.0, 1.045, 0xd8efe8, 0.16, -0.13],
    [1.045, 1.11, 0x8a7a5c, 0.20, -0.22],
  ];
  for (const [a, b, col, op, dy] of rings) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(LAKE.r * a, LAKE.r * b, 72),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(LAKE.x, LAKE.y + dy, LAKE.z);
    ring.renderOrder = 1;
    g.add(ring);
  }
  // Sun glint path toward the dawn sun azimuth (-0.78, -0.50).
  for (const [dist, sx, sz, op] of [[95, 155, 48, 0.10], [165, 85, 24, 0.13]]) {
    const glintGeo = new THREE.CircleGeometry(1, 40);
    glintGeo.rotateX(-Math.PI / 2);
    const glint = new THREE.Mesh(glintGeo, new THREE.MeshBasicMaterial({
      map: radialTexture(), color: 0xffe2b0, transparent: true, opacity: op,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    glint.scale.set(sx, 1, sz);
    glint.rotation.y = -Math.atan2(-0.50, -0.78);
    glint.position.set(LAKE.x - 0.78 * dist, LAKE.y + 0.07, LAKE.z - 0.50 * dist);
    glint.renderOrder = 2;
    g.add(glint);
  }
  return g;
}

export function buildSky() {
  const geo = new THREE.SphereGeometry(4200, 32, 18);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: new THREE.Vector3(-0.78, 0.20, -0.50).normalize() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 sunDir;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        float h = vDir.y;
        vec3 horizon = vec3(0.98, 0.84, 0.65);
        vec3 low     = vec3(0.72, 0.82, 0.92);
        vec3 mid     = vec3(0.42, 0.65, 0.90);
        vec3 zenith  = vec3(0.15, 0.37, 0.78);
        vec3 col = mix(horizon, low,  smoothstep(0.0, 0.10, h));
        col = mix(col, mid,    smoothstep(0.08, 0.34, h));
        col = mix(col, zenith, smoothstep(0.30, 0.90, h));
        // Warm dust band hugging the horizon, strongest toward the sun.
        float s = max(dot(vDir, sunDir), 0.0);
        float az = pow(max(dot(normalize(vec3(vDir.x, 0.0, vDir.z)),
                               normalize(vec3(sunDir.x, 0.0, sunDir.z))), 0.0), 2.0);
        col += vec3(0.98, 0.62, 0.34) * pow(1.0 - clamp(h, 0.0, 1.0), 7.0) * (0.08 + 0.20 * az);
        // Faint cirrus strata low in the sky.
        float strata = sin(h * 44.0 + sin(atan(vDir.z, vDir.x) * 2.0) * 1.6);
        col += vec3(1.0, 0.96, 0.91) * smoothstep(0.72, 1.0, strata)
             * smoothstep(0.34, 0.12, h) * smoothstep(0.015, 0.09, h) * 0.04;
        // Layered sun: broad warm wash, inner glow, corona, crisp disc.
        col += vec3(1.0, 0.58, 0.28) * pow(s, 6.0)   * 0.20;
        col += vec3(1.0, 0.66, 0.34) * pow(s, 28.0)  * 0.38;
        col += vec3(1.0, 0.82, 0.55) * pow(s, 180.0) * 0.55;
        col += vec3(1.0, 0.93, 0.78) * smoothstep(0.99925, 0.99965, s) * 2.6;
        // Below the horizon fade to haze so the terrain edge melts into sky.
        col = mix(vec3(0.72, 0.79, 0.86), col, smoothstep(-0.09, 0.015, h));
        col += (hash(gl_FragCoord.xy) - 0.5) / 255.0; // dither vs banding
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  return new THREE.Mesh(geo, mat);
}

export function buildClouds() {
  const group = new THREE.Group();
  // Smooth flattened puffs in three shared tints: sunlit tops, warm mid,
  // blue-grey bellies. depthWrite off so overlapping puffs melt together
  // instead of cutting hard ellipsoid intersections.
  const mkMat = (color, emissive, ei, op) => new THREE.MeshStandardMaterial({
    color, roughness: 1, metalness: 0, flatShading: false, transparent: true,
    opacity: op, emissive, emissiveIntensity: ei, depthWrite: false, fog: false,
    envMapIntensity: 0.3,
  });
  const topMat = mkMat(0xfff6e8, 0xffd9ae, 0.20, 0.90);
  const midMat = mkMat(0xffeedd, 0xffc9a0, 0.14, 0.86);
  const bellyMat = mkMat(0xdbe6f2, 0x93aec9, 0.12, 0.82);
  const puffGeo = new THREE.SphereGeometry(1, 14, 10);
  const cloudMats = [topMat, midMat, bellyMat];
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // Puffs are merged per tint into one geometry per cloud: ~3 draw calls
  // per cloud instead of one per puff, with smooth normals preserved.
  function mergedPuffs(puffs, matIndex) {
    const pos = [], nor = [], uv = [], idx = [];
    const m4 = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
    for (const pf of puffs) {
      if (pf.mat !== matIndex) continue;
      m4.compose(new THREE.Vector3(...pf.pos),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, pf.rotY, 0)),
        new THREE.Vector3(...pf.scale));
      nm.getNormalMatrix(m4);
      const base = pos.length / 3;
      const pa = puffGeo.attributes.position, na = puffGeo.attributes.normal, ua = puffGeo.attributes.uv;
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i).applyMatrix4(m4);
        pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize();
        nor.push(v.x, v.y, v.z);
        uv.push(ua.getX(i), ua.getY(i));
      }
      for (let i = 0; i < puffGeo.index.count; i++) idx.push(base + puffGeo.index.getX(i));
    }
    if (!idx.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, cloudMats[matIndex]);
    mesh.renderOrder = 1;
    return mesh;
  }
  function cloud(scale) {
    const puffs = [];
    const n = 5 + Math.floor(rnd() * 3);
    // Wide flat belly first, then domed tops rising toward the middle.
    puffs.push({ mat: 2, rotY: 0,
      pos: [0, -6 * scale, 0],
      scale: [(95 + rnd() * 45) * scale, (13 + rnd() * 6) * scale, (42 + rnd() * 18) * scale] });
    for (let p = 0; p < n; p++) {
      const t = n === 1 ? 0.5 : p / (n - 1);
      const dome = 1 - Math.abs(t - 0.5) * 1.5;
      puffs.push({ mat: p % 3 === 2 ? 1 : 0, rotY: rnd() * 3,
        pos: [(t - 0.5) * 150 * scale + (rnd() - 0.5) * 22 * scale,
          dome * 15 * scale + rnd() * 6 * scale, (rnd() - 0.5) * 44 * scale],
        scale: [(34 + rnd() * 40) * scale, (10 + rnd() * 9 + dome * 9) * scale, (24 + rnd() * 20) * scale] });
    }
    const c = new THREE.Group();
    for (let mi = 0; mi < 3; mi++) {
      const mesh = mergedPuffs(puffs, mi);
      if (mesh) c.add(mesh);
    }
    return c;
  }
  for (let i = 0; i < 22; i++) {
    const c = cloud(0.8 + rnd() * 0.7);
    c.position.set(rnd() * 3600 - 1800, 330 + rnd() * 190, rnd() * 3600 - 1800);
    c.rotation.y = rnd() * Math.PI;
    group.add(c);
  }
  // Distant horizon ring: big, flat, slow-looking silhouettes.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rnd() * 0.5;
    const c = cloud(2.1 + rnd() * 1.1);
    c.position.set(Math.cos(a) * (2250 + rnd() * 450), 280 + rnd() * 150, Math.sin(a) * (2250 + rnd() * 450));
    c.rotation.y = -a + Math.PI / 2;
    group.add(c);
  }
  return group;
}

export function buildViaduct() {
  const g = new THREE.Group(), v = VIADUCT;
  const len = Math.hypot(v.x2 - v.x1, v.z2 - v.z1), cx = (v.x1 + v.x2) / 2, cz = (v.z1 + v.z2) / 2;
  const stone = new THREE.MeshStandardMaterial({ color: 0xa79a82, roughness: 0.9, flatShading: false, envMapIntensity: 0.4 });
  const stoneDark = new THREE.MeshStandardMaterial({ color: 0x84755f, roughness: 0.94, flatShading: false, envMapIntensity: 0.35 });
  const pierA = new THREE.MeshStandardMaterial({ color: 0x97876e, roughness: 0.93, flatShading: false, envMapIntensity: 0.35 });
  const pierB = new THREE.MeshStandardMaterial({ color: 0x8a7a62, roughness: 0.93, flatShading: false, envMapIntensity: 0.35 });
  const brass = new THREE.MeshStandardMaterial({
    color: 0xb08a3e, roughness: 0.36, metalness: 0.9, envMapIntensity: 1.2,
    emissive: 0x3a2405, emissiveIntensity: 0.3,
  });
  const add = (geo, mat, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow; m.receiveShadow = true;
    g.add(m);
    return m;
  };
  add(new THREE.BoxGeometry(len, 1.6, v.w * 2), stone, cx, v.y - 0.8, cz);
  add(new THREE.BoxGeometry(len, 1.1, 3.2), stoneDark, cx, v.y - 2.1, cz);
  // Expansion joints + brass guide plates break up the long deck slab.
  const jointGeo = new THREE.BoxGeometry(0.5, 0.05, v.w * 2 - 0.5);
  const plateGeo = new THREE.BoxGeometry(2.4, 0.06, 0.7);
  for (let i = 1; i < 16; i++) {
    const x = v.x1 + (v.x2 - v.x1) * i / 16;
    add(jointGeo, stoneDark, x, v.y + 0.02, cz, false);
    if (i % 2 === 0) add(plateGeo, brass, x, v.y + 0.03, cz, false);
  }
  const finialGeo = new THREE.SphereGeometry(0.27, 12, 9);
  const lampGeo = new THREE.SphereGeometry(0.34, 14, 10);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffe9b8, roughness: 0.4, emissive: 0xffb84d, emissiveIntensity: 1.6,
  });
  const haloMat = new THREE.SpriteMaterial({
    map: radialTexture(), color: 0xffc46b, transparent: true, opacity: 0.32,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(len, 0.55, 0.9), stone, cx, v.y + 0.25, cz + s * (v.w - 0.45));
    add(new THREE.BoxGeometry(len, 0.3, 0.3), brass, cx, v.y + 1.35, cz + s * (v.w - 0.45), false);
    add(new THREE.BoxGeometry(len, 0.18, 0.18), brass, cx, v.y + 0.85, cz + s * (v.w - 0.45), false);
    for (let i = 0; i <= 16; i++) {
      const x = v.x1 + (v.x2 - v.x1) * i / 16;
      const lamp = i % 4 === 0;
      add(new THREE.BoxGeometry(0.32, lamp ? 2.5 : 1.15, 0.32), brass, x, v.y + (lamp ? 1.5 : 0.85), cz + s * (v.w - 0.45), false);
      if (lamp) {
        add(lampGeo, lampMat, x, v.y + 2.95, cz + s * (v.w - 0.45), false);
        const halo = new THREE.Sprite(haloMat); // billboarded lamp glow
        halo.scale.set(5.2, 5.2, 1);
        halo.position.set(x, v.y + 2.95, cz + s * (v.w - 0.45));
        halo.renderOrder = 3;
        g.add(halo);
      } else {
        add(finialGeo, brass, x, v.y + 1.58, cz + s * (v.w - 0.45), false);
      }
    }
  }
  for (let i = 0; i <= 8; i++) {
    const x = v.x1 + (v.x2 - v.x1) * i / 8;
    const pierM = i % 2 ? pierA : pierB;
    add(new THREE.CylinderGeometry(3.0, 4.6, v.y, 14), pierM, x, v.y / 2 - 1, cz);
    add(new THREE.CylinderGeometry(4.6, 3.4, 2.2, 14), stone, x, v.y - 2.6, cz);
    add(new THREE.CylinderGeometry(3.45, 3.45, 0.55, 14), brass, x, v.y - 4.0, cz, false);
    add(new THREE.CylinderGeometry(5.6, 6.8, 2.4, 14), pierM, x, 0.4, cz);
  }
  return g;
}
