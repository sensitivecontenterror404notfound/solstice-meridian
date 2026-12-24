// SOLSTICE MERIDIAN — NPC activity scenes everywhere.
// Activity anchors (role + prop + animation) claimed by the clock schedule:
// market haggling and queues, field work, dock loading, net mending, fruit
// picking, diners and waiters, inn reception, gunsmith customers, buskers,
// porch chess, children chasing pigeons. Anchors fill in their busy hours and
// release outside them. Full animation only near the player (LOD); figures
// greet the player, share rumours and legend clues, and step aside up close.
import * as THREE from '../vendor/three.module.min.js';
import { buildHumanoid, applyPose } from './characterAnatomy.js';
import { heightAt } from './worldHeightfield.js';

const TUNICS = [0x2f4aa8, 0x8a3324, 0x2e6b4f, 0xc9a24a, 0x6b3a7a, 0x3a6b8a, 0xa85a2e, 0x54443a];
const TROUSERS = [0x4a4258, 0x5c4630, 0x35507c, 0x6b7245, 0x54443a, 0x7a5c3e];
const SCARVES = [0xc2502a, 0xe8dcc0, 0x2e7a7a, 0xc9a24a, 0x8a3324, 0x3a6b8a];
const shade = (hex, f) => {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
  const b = Math.min(255, Math.round((hex & 255) * f));
  return (r << 16) | (g << 8) | b;
};
function holdCrate(rig) { // both hands up to the crate on the chest
  rig.shoulders.L.rotation.x = -0.85; rig.shoulders.R.rotation.x = -0.85;
  rig.elbows.L.rotation.x = -0.5; rig.elbows.R.rotation.x = -0.5;
}
const RUMOURS = [
  'Heard the ridge radio crackle last December night… something hangs over Solstice Peak.',
  'Pinewatch rangers found footprints bigger than a dinner plate. October, they say.',
  'Riverlight folk swear the swamp giants only stir in the August rains — never together.',
  'My cousin sold perfect cloudberries in Meridian Vale for triple the Pinewatch price.',
  'The sheriff pays well for live captures. Lasso, do not shoot, that is the rule.',
  'Golden fish bite at the river mouth under a full moon. Or so the ferryman claims.',
  'Fresh bread at the bakery queue by seven — the whole town knows it.',
];
const wood = new THREE.MeshStandardMaterial({ color: 0x7a4a22, roughness: 0.9 });
const woodDark = new THREE.MeshStandardMaterial({ color: 0x4e2f16, roughness: 0.95 });
const canvasMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 1 });
const steel = new THREE.MeshStandardMaterial({ color: 0x3a4152, roughness: 0.4, metalness: 0.7 });

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
}
function cyl(r, len, mat, x = 0, y = 0, z = 0, axis = 'y') {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat);
  m.position.set(x, y, z);
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  m.castShadow = m.receiveShadow = true; return m;
}
function prop(kind) {
  const g = new THREE.Group();
  if (kind === 'crate') { g.add(box(0.62, 0.62, 0.62, wood, 0, 0.31)); g.add(box(0.66, 0.08, 0.66, woodDark, 0, 0.62)); g.add(box(0.66, 0.09, 0.03, woodDark, 0, 0.14, 0.325)); g.add(box(0.66, 0.09, 0.03, woodDark, 0, 0.5, 0.325)); }
  else if (kind === 'barrel') {
    const pts = [[0.001, -0.425], [0.29, -0.425], [0.335, -0.25], [0.35, 0], [0.335, 0.25], [0.29, 0.425], [0.001, 0.425]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), wood);
    body.position.y = 0.425; body.castShadow = body.receiveShadow = true; g.add(body);
    for (const [y, r] of [[0.68, 0.337], [0.43, 0.352], [0.18, 0.34]]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.02, 8, 24), steel);
      hoop.rotation.x = Math.PI / 2; hoop.position.y = y; hoop.castShadow = true; g.add(hoop);
    }
  }
  else if (kind === 'table') { g.add(box(1.5, 0.08, 0.9, wood, 0, 0.76)); for (const [x, z] of [[-0.65, -0.35], [0.65, -0.35], [-0.65, 0.35], [0.65, 0.35]]) g.add(box(0.08, 0.76, 0.08, woodDark, x, 0.38, z)); g.add(cyl(0.045, 0.09, canvasMat, -0.3, 0.845)); g.add(cyl(0.045, 0.09, canvasMat, 0.35, 0.845)); g.add(cyl(0.11, 0.02, canvasMat, 0.02, 0.81, 0.12)); }
  else if (kind === 'bench') { g.add(box(1.7, 0.09, 0.45, wood, 0, 0.48)); g.add(box(0.1, 0.48, 0.4, woodDark, -0.7, 0.24)); g.add(box(0.1, 0.48, 0.4, woodDark, 0.7, 0.24)); g.add(box(1.3, 0.07, 0.07, woodDark, 0, 0.18)); }
  else if (kind === 'stall') {
    g.add(box(2.2, 0.1, 1.1, wood, 0, 0.95));
    for (const [x, z] of [[-1, -0.45], [1, -0.45], [-1, 0.45], [1, 0.45]]) g.add(box(0.09, 2.1, 0.09, woodDark, x, 1.05, z));
    const roof = box(2.5, 0.07, 1.5, new THREE.MeshStandardMaterial({ color: 0xb84a32, roughness: 0.95 }), 0, 2.14);
    roof.rotation.x = 0.16; g.add(roof);
    g.add(box(2.2, 0.5, 0.05, woodDark, 0, 0.68, 0.53)); // counter front
    for (let i = 0; i < 5; i++) {
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10),
        new THREE.MeshStandardMaterial({ color: [0xd94f30, 0xe8a33a, 0x7ab648][i % 3], roughness: 0.55 }));
      fruit.scale.y = 0.92; fruit.castShadow = true;
      fruit.position.set(-0.8 + i * 0.4, 1.1, 0.18); g.add(fruit);
    }
  }
  else if (kind === 'ladder') {
    for (const s of [-1, 1]) { const rail = box(0.07, 3.4, 0.07, wood, s * 0.26, 1.7); rail.rotation.x = -0.22; g.add(rail); }
    for (let i = 0; i < 6; i++) g.add(cyl(0.03, 0.52, woodDark, 0, 0.45 + i * 0.52, 0.28 - i * 0.116, 'x'));
  }
  else if (kind === 'basket') {
    const weave = new THREE.MeshStandardMaterial({ color: 0xb08a4a, roughness: 1, side: THREE.DoubleSide });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.27, 0.42, 14, 1, true), weave);
    body.position.y = 0.21; body.castShadow = body.receiveShadow = true; g.add(body);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.025, 8, 24), woodDark);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.42; rim.castShadow = true; g.add(rim);
    const fill = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), canvasMat);
    fill.scale.set(1, 0.35, 1); fill.position.y = 0.4; fill.castShadow = true; g.add(fill);
  }
  else if (kind === 'anvil') {
    g.add(box(0.7, 0.28, 0.3, steel, 0, 0.62)); g.add(box(0.4, 0.5, 0.4, woodDark, 0, 0.25));
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.35, 12), steel);
    horn.rotation.z = -Math.PI / 2; horn.position.set(0.48, 0.68, 0); horn.castShadow = true; g.add(horn);
  }
  else if (kind === 'rack') {
    g.add(box(2.4, 0.09, 0.4, woodDark, 0, 1.75)); g.add(box(2.4, 0.09, 0.4, woodDark, 0, 0.35));
    for (let i = 0; i < 4; i++) {
      const x = -0.85 + i * 0.57;
      g.add(cyl(0.022, 0.95, steel, x, 1.08));
      g.add(box(0.06, 0.5, 0.09, woodDark, x, 0.62));
      if (i === 1) g.add(cyl(0.035, 0.34, new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.8, roughness: 0.35 }), x, 1.24));
    }
  }
  else if (kind === 'net') {
    const net = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1, 6, 4),
      new THREE.MeshStandardMaterial({ color: 0xd8cba8, wireframe: true, side: THREE.DoubleSide }));
    net.position.y = 0.8; g.add(net);
    g.add(box(0.08, 1.5, 0.08, woodDark, -0.95, 0.75)); g.add(box(0.08, 1.5, 0.08, woodDark, 0.95, 0.75)); g.add(cyl(0.025, 1.9, woodDark, 0, 1.36, 0, 'x'));
  }
  else if (kind === 'guitar') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), wood);
    body.scale.set(1, 1.2, 0.42); body.position.y = 0.34;
    body.castShadow = body.receiveShadow = true; g.add(body);
    g.add(cyl(0.09, 0.02, woodDark, 0, 0.38, 0.125, 'z')); // sound hole
    const neck = box(0.07, 0.62, 0.05, woodDark, 0.24, 0.72); neck.rotation.z = -0.55; g.add(neck);
  }
  else if (kind === 'luggage') {
    g.add(box(0.62, 0.44, 0.24, new THREE.MeshStandardMaterial({ color: 0x6b3a22, roughness: 0.9 }), 0, 0.22));
    g.add(box(0.08, 0.46, 0.26, woodDark, -0.15, 0.22));
    g.add(box(0.5, 0.34, 0.2, canvasMat, 0.1, 0.62));
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 16, Math.PI), woodDark);
    handle.position.set(0.1, 0.79, 0); handle.castShadow = true; g.add(handle);
  }
  return g;
}

// anchor: [scene, x, z, facing, hours [from,to], figures, props, anim]
const ANCHORS = [
  ['market haggle', 146, 74, 2.6, [7, 18], 3, ['stall'], 'haggle'],
  ['bakery queue', 158, 82, -1.2, [6, 11], 4, [], 'queue'],
  ['blacksmith', 138, 88, 0.6, [7, 18], 2, ['anvil', 'barrel'], 'hammer'],
  ['plaza busker', 152, 52, 3.1, [10, 21], 3, ['guitar'], 'busk'],
  ['children pigeons', 143, 58, 1.4, [9, 18], 3, [], 'chase'],
  ['porch chess', 166, 44, -2.2, [14, 21], 2, ['table', 'bench', 'bench'], 'sit'],
  ['inn reception', 134, 42, 1.1, [6, 23], 3, ['luggage', 'table'], 'reception'],
  ['restaurant diners', 162, 96, -0.7, [11, 22], 4, ['table', 'table', 'bench', 'bench'], 'dine'],
  ['gunsmith customers', 128, 70, 2.2, [8, 19], 3, ['rack', 'table'], 'examine'],
  ['well queue', 155, 34, 0.2, [6, 19], 3, ['barrel', 'basket'], 'queue'],
  ['field hoeing', -248, -168, 0.9, [6, 17], 3, ['basket'], 'hoe'],
  ['field watering', -272, -196, -0.5, [6, 12], 2, ['barrel'], 'water'],
  ['harvest baskets', -238, -202, 2.4, [7, 18], 3, ['basket', 'crate'], 'carry'],
  ['amberfield stall', -254, -172, 1.8, [7, 18], 3, ['stall'], 'haggle'],
  ['ranch roping', 432, -248, -1.6, [7, 18], 2, ['barrel'], 'rope'],
  ['feed chickens', 410, -274, 0.4, [6, 10], 1, ['basket'], 'feed'],
  ['dock loading', -222, 512, 2.9, [6, 19], 4, ['crate', 'crate', 'barrel'], 'load'],
  ['net mending', -242, 492, -0.9, [7, 18], 2, ['net', 'basket'], 'mend'],
  ['ferryman', -216, 524, 3.0, [6, 20], 2, ['barrel'], 'queue'],
  ['dock fishing', -248, 518, 1.2, [5, 20], 2, ['basket'], 'fish'],
  ['fruit tree picking', 118, 128, 0.8, [8, 17], 2, ['ladder', 'basket'], 'climb'],
  ['hunters setting out', 608, 606, -2.4, [5, 9], 2, ['crate'], 'carry'],
  ['timber sawing', 634, 634, 1.0, [7, 17], 2, ['crate'], 'saw'],
  ['lodge diners', 614, 646, -1.1, [11, 22], 3, ['table', 'bench', 'bench'], 'dine'],
  ['laundry line', 172, 66, 2.0, [8, 13], 1, ['basket'], 'laundry'],
  ['sweeping porch', 140, 36, -0.3, [7, 11], 1, [], 'sweep'],
  ['courier loading', 161, 112, 2.7, [6, 19], 3, ['crate', 'crate'], 'load'],
  ['guard patrol post', 150, 118, 0.0, [0, 24], 2, [], 'patrol'],
];

export function createLivingScenes(deps) {
  const { scene, getPlayerPos, getHour, say } = deps;
  const group = new THREE.Group();
  scene.add(group);
  let rumourIdx = 0, lastGreetAt = 0;
  const scenes = ANCHORS.map(([name, x, z, facing, hours, nFig, props, anim], ai) => {
    const g = new THREE.Group();
    const y = heightAt(x, z);
    g.position.set(x, y, z); g.rotation.y = facing;
    let tableIdx = 0, benchIdx = 0;
    const nTables = props.filter((p) => p === 'table').length;
    props.forEach((p, i) => {
      const pr = prop(p);
      if ((anim === 'dine' || anim === 'sit') && p === 'table') {
        pr.position.set((tableIdx++ - (nTables - 1) / 2) * 1.7, 0, 0);
      } else if ((anim === 'dine' || anim === 'sit') && p === 'bench') {
        pr.position.set(0, 0, benchIdx++ ? -0.72 : 0.72); // benches under the seat rows
      } else if (anim === 'busk' && p === 'guitar') {
        pr.position.set(0.42, 0.02, 0.28); pr.rotation.set(0, -0.5, 0.12); // leaning by the busker
      } else {
        pr.position.set((i - (props.length - 1) / 2) * 1.5, 0, -0.4);
        if (anim === 'climb' && p === 'ladder') pr.position.set(0.7, 0, -0.7);
      }
      g.add(pr);
    });
    const figures = [];
    // Seat rows face the table (front = +Z); chess opponents sit opposite.
    const seats = anim === 'sit'
      ? [[0, 0.72, Math.PI], [0, -0.72, 0]]
      : [[-0.45, 0.72, Math.PI], [0.45, 0.72, Math.PI], [-0.45, -0.72, 0], [0.45, -0.72, 0]];
    for (let i = 0; i < nFig; i++) {
      const tunic = TUNICS[(ai + i) % TUNICS.length];
      const rig = buildHumanoid({ tunic, tunicDark: shade(tunic, 0.62),
        trousers: TROUSERS[(ai * 2 + i) % TROUSERS.length],
        scarf: SCARVES[(ai + i * 2) % SCARVES.length],
        quiver: /hunters|guard/.test(name), // townsfolk do not wear quivers
        hair: [0x2e1c12, 0x14100c, 0x6b4a22, 0x9a9a9a][(ai + i) % 4] });
      // Default: work row facing the prop at z -0.4. Scenes below override.
      let fx = (i - (nFig - 1) / 2) * 1.05, fz = 0.6, baseY = 0;
      let rotY = Math.PI + (i % 2 ? 0.22 : -0.22);
      if (anim === 'queue') { fx = i % 2 ? 0.07 : -0.07; fz = i * 0.92; rotY = Math.PI; }
      else if (anim === 'dine' || anim === 'sit') { [fx, fz, rotY] = seats[i % seats.length]; baseY = 0.03; }
      else if (anim === 'haggle' || anim === 'examine' || anim === 'reception') {
        if (i === 0) { fx = 0; fz = -1.05; rotY = 0; } // vendor/clerk behind the counter
        else { fx = (i - 1 - (nFig - 2) / 2) * 1.1; fz = 0.85; rotY = Math.PI + (i % 2 ? 0.18 : -0.18); }
      } else if (anim === 'carry' || anim === 'load') {
        fx = (i - (nFig - 1) / 2) * 1.2; fz = 0.55; rotY = Math.PI / 2; // lane clear of the crates
        rig.chest.add(box(0.36, 0.3, 0.3, wood, 0, -0.04, 0.32));
        rig.chest.add(box(0.38, 0.06, 0.32, woodDark, 0, 0.09, 0.32));
      } else if (anim === 'chase') { fx = 0; fz = 0; rotY = 0; }
      else if (anim === 'climb') {
        if (i === 0) { fx = 0.7; fz = -0.66; baseY = 2.01; rotY = Math.PI; } // feet on a rung
        else { fx = -0.5; fz = 0.35; rotY = Math.PI + 0.3; }
      } else if (anim === 'busk') {
        if (i === 0) { fx = 0; fz = -0.2; rotY = 0; } // performer faces the listeners
        else { fx = i === 1 ? -0.95 : 0.95; fz = 0.95; rotY = Math.PI + (i === 1 ? 0.3 : -0.3); }
      } else if (anim === 'patrol') { fx = 0; fz = i ? 0.45 : -0.45; rotY = Math.PI / 2; }
      rig.root.position.set(fx, baseY, fz);
      rig.root.rotation.y = rotY;
      const scale = anim === 'chase' ? [0.66, 0.72, 0.78][i % 3] : 0.94 + ((ai + i) % 3) * 0.05;
      rig.root.scale.setScalar(scale);
      // Correct static pose for far LOD (step only animates within 170 m):
      // diners were previously buried to the waist by sitCamp at y -0.42.
      if (anim === 'dine' || anim === 'sit') applyPose(rig, 'roverDrive', i * 1.7);
      else if (anim === 'carry' || anim === 'load') holdCrate(rig);
      g.add(rig.root);
      figures.push({ rig, baseX: fx, baseZ: fz, baseY, baseRotY: rotY,
        phase: (ai * 1.7 + i * 2.3) % 6.28 });
    }
    group.add(g);
    return { name, x, z, hours, anim, group: g, figures, active: true };
  });

  function step(dt, elapsed, nowMs) {
    const pos = getPlayerPos();
    const hour = getHour();
    let animated = 0;
    for (const sc of scenes) {
      const [from, to] = sc.hours;
      const inHours = from <= to ? (hour >= from && hour < to) : (hour >= from || hour < to);
      const dist = Math.hypot(pos.x - sc.x, pos.z - sc.z);
      const show = (inHours || dist < 26) && dist < 420; // distance cull (cheap LOD) // busy places never frozen/empty up close
      if (sc.group.visible !== show) sc.group.visible = show;
      if (!show || dist > 170) continue; // LOD: full behaviour near player only
      animated++;
      const t = elapsed;
      sc.figures.forEach((f, i) => {
        const root = f.rig.root, ph = f.phase;
        const nearPlayer = dist < 7;
        const seated = sc.anim === 'dine' || sc.anim === 'sit';
        const climber = sc.anim === 'climb' && i === 0;
        if (nearPlayer) {
          if (seated) { // stay on the bench, turn the head via the pose sway
            root.position.set(f.baseX, f.baseY, f.baseZ);
            root.rotation.set(0, f.baseRotY, 0);
            applyPose(f.rig, 'roverDrive', t + ph);
          } else if (climber) { // stay on the ladder
            root.position.set(f.baseX, f.baseY, f.baseZ);
            root.rotation.set(-0.14, f.baseRotY, 0);
            applyPose(f.rig, 'idle', t + ph);
          } else {
            // greet: turn toward the player (shortest arc), wave via idle nod
            const want = Math.atan2(pos.x - sc.x, pos.z - sc.z) - sc.group.rotation.y;
            const diff = Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y));
            root.rotation.y += diff * Math.min(1, dt * 3);
            root.rotation.x = 0;
            root.position.x = f.baseX; root.position.z = f.baseZ;
            root.position.y = f.baseY + Math.abs(Math.sin(t * 5 + ph)) * 0.04;
            applyPose(f.rig, 'idle', t + ph);
            if (sc.anim === 'carry' || sc.anim === 'load') holdCrate(f.rig);
          }
          if (nowMs - lastGreetAt > 26000 && say && i === 0) {
            lastGreetAt = nowMs;
            say('“' + RUMOURS[rumourIdx++ % RUMOURS.length] + '”', 4600);
          }
          // step aside when the player is right on top of the anchor
          if (dist < 2.2 && !seated && !climber) {
            root.position.x = f.baseX + Math.sign(f.baseX || 1) * 0.7;
          }
          return;
        }
        root.position.set(f.baseX, f.baseY, f.baseZ);
        root.rotation.x = 0;
        switch (sc.anim) {
          case 'hammer': case 'saw': case 'hoe': case 'sweep': case 'laundry':
            // facing -Z toward the prop, so a negative X tilt leans into it
            root.rotation.x = -(0.16 + Math.sin(t * 3.2 + ph) * 0.13);
            root.position.y = f.baseY + Math.abs(Math.sin(t * 3.2 + ph)) * 0.03;
            applyPose(f.rig, 'idle', t + ph); break;
          case 'haggle': case 'examine': case 'reception':
            root.rotation.y = f.baseRotY + Math.sin(t * 1.6 + ph) * 0.28;
            root.position.y = f.baseY + Math.abs(Math.sin(t * 2.6 + ph)) * 0.035;
            applyPose(f.rig, 'idle', t + ph); break;
          case 'queue':
            root.position.z = f.baseZ + Math.sin(t * 0.5 + ph) * 0.1;
            root.position.y = f.baseY + Math.abs(Math.sin(t * 2.2 + ph)) * 0.015;
            root.rotation.y = Math.PI + Math.sin(t * 0.8 + ph) * 0.15;
            applyPose(f.rig, 'idle', t + ph); break;
          case 'carry': case 'load':
            root.position.x = f.baseX + Math.sin(t * 0.7 + ph) * 1.3;
            root.rotation.y = Math.cos(t * 0.7 + ph) > 0 ? Math.PI / 2 : -Math.PI / 2;
            root.position.y = f.baseY + Math.abs(Math.sin(t * 6 + ph)) * 0.04;
            applyPose(f.rig, 'walk', t + ph, t * 6 + ph); holdCrate(f.rig); break;
          case 'chase': {
            const rx = 2.6 - i * 0.35, rz = 1.8 - i * 0.25; // separate orbits, no overlap
            root.position.x = Math.sin(t * 0.9 + ph) * rx;
            root.position.z = Math.cos(t * 1.3 + ph) * rz;
            root.rotation.y = Math.atan2(Math.cos(t * 0.9 + ph) * rx, -Math.sin(t * 1.3 + ph) * rz);
            root.position.y = f.baseY + Math.abs(Math.sin(t * 8 + ph)) * 0.07;
            applyPose(f.rig, 'walk', t + ph, t * 9 + ph); break;
          }
          case 'climb':
            if (i === 0) {
              root.position.y = f.baseY + Math.sin(t * 1.4) * 0.04; // feet stay near the rung
              root.rotation.x = -0.14;
              applyPose(f.rig, 'idle', t + ph);
              f.rig.shoulders.L.rotation.x = -2.4; f.rig.shoulders.R.rotation.x = -2.2;
              f.rig.elbows.L.rotation.x = -0.4; f.rig.elbows.R.rotation.x = -0.55;
            } else {
              root.position.y = f.baseY + Math.abs(Math.sin(t * 3 + ph)) * 0.04;
              applyPose(f.rig, 'idle', t + ph);
            }
            break;
          case 'dine': case 'sit':
            root.rotation.y = f.baseRotY;
            applyPose(f.rig, 'roverDrive', t + ph); break;
          case 'fish': case 'mend': case 'feed': case 'water': case 'rope':
            root.rotation.x = -(0.14 + Math.sin(t * 2 + ph) * 0.12);
            applyPose(f.rig, 'idle', t + ph); break;
          case 'busk':
            if (i === 0) {
              root.rotation.y = Math.sin(t * 0.9 + ph) * 0.4;
              root.position.y = f.baseY + Math.abs(Math.sin(t * 4 + ph)) * 0.05;
              applyPose(f.rig, 'keeper', t + ph);
            } else {
              root.rotation.y = f.baseRotY + Math.sin(t * 1.8 + ph) * 0.1;
              root.position.y = f.baseY + Math.abs(Math.sin(t * 4 + ph)) * 0.025;
              applyPose(f.rig, 'idle', t + ph);
            }
            break;
          case 'patrol':
            root.position.x = Math.sin(t * 0.35 + ph) * 3.2;
            root.rotation.y = Math.cos(t * 0.35 + ph) > 0 ? Math.PI / 2 : -Math.PI / 2;
            root.position.y = f.baseY + Math.abs(Math.sin(t * 5.4 + ph)) * 0.03;
            applyPose(f.rig, 'walk', t + ph, t * 5.4 + ph); break;
          default:
            applyPose(f.rig, 'idle', t + ph);
        }
      });
    }
    return animated;
  }

  return {
    step,
    debug: {
      scenes: () => scenes.map(s => ({ name: s.name, x: s.x, z: s.z, hours: s.hours,
        figures: s.figures.length, visible: s.group.visible })),
      count: scenes.length,
      figures: scenes.reduce((a, s) => a + s.figures.length, 0),
    },
  };
}
