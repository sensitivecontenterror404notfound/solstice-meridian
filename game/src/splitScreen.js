// SOLSTICE MERIDIAN — local two-player split screen (one PC, shared world).
// P1 keeps WASD + mouse; P2 joins with F2 (Shift+F2 = own purse) and plays on
// arrow keys + numpad, or a gamepad. Each half has its own 360 camera, zoom,
// stances and HUD card (health/stamina, minimap, quest line, prompt).
// Local only — there is no online multiplayer. P2 profile (position, stance,
// purse choice, partner assignment) persists in localStorage.
import * as THREE from '../vendor/three.module.min.js';
import { createPlayer, stepPlayer } from './playerModes.js';
import { heightAt } from './worldHeightfield.js';

const P2_KEY = 'solstice-meridian-p2';
const PARTNERS = ['none', 'dog', 'horse', 'eagle'];

export function createSplitScreen(deps) {
  const { scene, renderer, camera } = deps;
  const p2 = createPlayer(scene);
  Object.assign(p2.state, { hp: 100, stamina: 100, stance: 'stand', noiseRadius: 1, sol: 120 });
  const cam2 = new THREE.PerspectiveCamera(58, 1, 0.1, 4000);
  let active = false;
  let orientation = 'vertical'; // vertical = side by side, horizontal = stacked
  let yaw = 2.6, pitch = 0.34, dist = 18, distTarget = 18;
  let sharedPurse = true, ownSol = 120, partnerIdx = 1;
  let prompt = '', questLine = '';
  const camSmooth = new THREE.Vector3(0, -999, 0);
  const prevKeys = {};

  // Restore P2 profile.
  try {
    const raw = JSON.parse(localStorage.getItem(P2_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (Number.isFinite(raw.x) && Number.isFinite(raw.z)) {
        p2.state.pos.set(raw.x, heightAt(raw.x, raw.z), raw.z);
      }
      if (typeof raw.sharedPurse === 'boolean') sharedPurse = raw.sharedPurse;
      if (Number.isFinite(raw.ownSol)) ownSol = raw.ownSol;
      if (Number.isFinite(raw.partnerIdx)) partnerIdx = Math.max(0, Math.min(3, raw.partnerIdx | 0));
      if (raw.orientation === 'horizontal' || raw.orientation === 'vertical') orientation = raw.orientation;
    }
  } catch { /* blocked/corrupt storage: defaults */ }
  for (const rig of Object.values(p2.rigs)) rig.visible = false;

  // ----- P2 HUD card (DOM, pinned to P2's half) -----
  const hud = document.createElement('div');
  hud.id = 'p2-hud';
  hud.style.cssText = 'position:fixed;z-index:6;display:none;pointer-events:none;' +
    'font-family:Georgia,serif;color:#fff3d6;text-shadow:0 2px 6px #000';
  hud.innerHTML =
    '<div style="position:absolute;top:12px;left:14px;background:rgba(16,14,38,.72);' +
    'border:2px solid #7fd4ff;border-radius:12px;padding:8px 12px;min-width:210px">' +
    '<div style="font-weight:700;letter-spacing:.08em">PLAYER 2 <span id="p2-purse" style="color:#ffe9b0"></span></div>' +
    '<div id="p2-quest" style="font-size:13px;margin:3px 0"></div>' +
    '<div style="height:8px;background:#3a1020;border-radius:4px;margin:3px 0"><div id="p2-hp" style="height:100%;width:100%;background:#e5484d;border-radius:4px"></div></div>' +
    '<div style="height:8px;background:#10301c;border-radius:4px"><div id="p2-st" style="height:100%;width:100%;background:#46c26a;border-radius:4px"></div></div>' +
    '<div id="p2-meta" style="font-size:12px;margin-top:3px"></div></div>' +
    '<canvas id="p2-map" width="132" height="132" style="position:absolute;left:14px;bottom:14px;top:auto;right:auto;' +
    'width:132px;height:132px;background:rgba(16,14,38,.72);border:2px solid #7fd4ff;border-radius:50%"></canvas>' +
    '<div id="p2-prompt" style="position:absolute;left:50%;bottom:9%;transform:translateX(-50%);' +
    'background:rgba(16,14,38,.8);border:1px solid #f4c44e;border-radius:999px;padding:5px 14px;' +
    'font-size:14px;white-space:nowrap"></div>' +
    '<div id="p2-divider" style="position:absolute;background:rgba(244,196,78,.85)"></div>';
  document.body.appendChild(hud);
  const el = id => hud.querySelector('#' + id);

  function layoutHud() {
    const w = innerWidth, h = innerHeight;
    if (orientation === 'vertical') {
      hud.style.cssText += `;left:${w / 2}px;top:0;width:${w / 2}px;height:${h}px`;
      el('p2-divider').style.cssText = 'left:0;top:0;width:3px;height:100%';
    } else {
      hud.style.cssText += `;left:0;top:${h / 2}px;width:${w}px;height:${h / 2}px`;
      el('p2-divider').style.cssText = 'left:0;top:0;width:100%;height:3px';
    }
  }

  function saveProfile() {
    try {
      localStorage.setItem(P2_KEY, JSON.stringify({
        x: p2.state.pos.x, z: p2.state.pos.z, sharedPurse, ownSol, partnerIdx, orientation,
      }));
    } catch { /* ignore */ }
  }

  function join(opts = {}) {
    if (active) return true;
    active = true;
    if (typeof opts.sharedPurse === 'boolean') sharedPurse = opts.sharedPurse;
    if (opts.orientation) orientation = opts.orientation;
    if (opts.spawnNear) {
      const s = opts.spawnNear;
      const sx = s.pos ? s.pos.x : s.x, sz = s.pos ? s.pos.z : s.z;
      if (Number.isFinite(sx) && Number.isFinite(sz)) {
        p2.state.pos.set(sx + 3.2, heightAt(sx + 3.2, sz + 1.5), sz + 1.5);
      }
      p2.state.heading = s.heading || 0;
      yaw = (s.heading || 0) + Math.PI;
      camSmooth.set(0, -999, 0);
    }
    if (!Number.isFinite(p2.state.pos.x) || !Number.isFinite(p2.state.pos.z)) p2.state.pos.set(153, heightAt(153, 156), 156);
    p2.state.mode = 'walk';
    for (const [name, rig] of Object.entries(p2.rigs)) rig.visible = name === 'walk';
    hud.style.display = 'block';
    layoutHud();
    saveProfile();
    return true;
  }
  function drop() {
    if (!active) return false;
    active = false;
    for (const rig of Object.values(p2.rigs)) rig.visible = false;
    hud.style.display = 'none';
    saveProfile();
    return true;
  }

  function pressed(keys, code) {
    const now = !!keys[code];
    const was = !!prevKeys[code];
    prevKeys[code] = now;
    return now && !was;
  }

  function setStance2(name) {
    const s = p2.state;
    s.stance = name;
    s.pose = name === 'stand' ? 'stand' : name;
    s.hidden = name !== 'stand';
    s.noiseRadius = name === 'prone' ? 0.3 : name === 'crouch' ? 0.55 : 1;
  }

  // Advance P2 one frame. keys is main's shared key map; P1 movement ignores
  // arrows while split is active (handled in main), so input stays isolated.
  function step(dt, keys, elapsed, blocked) {
    if (!active) return;
    const s = p2.state;
    let forward = 0, strafe = 0, boost = false, jump = false;
    if (!blocked) {
      forward = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
      strafe = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
      boost = !!(keys.ShiftRight || keys.NumpadEnter);
      jump = !!keys.Numpad0;
      const orbit = 2.4 * dt, tilt = 1.6 * dt;
      if (keys.Numpad4) yaw += orbit;
      if (keys.Numpad6) yaw -= orbit;
      if (keys.Numpad8) pitch = Math.min(1.25, pitch + tilt);
      if (keys.Numpad2) pitch = Math.max(-0.15, pitch - tilt);
      if (keys.Numpad7) distTarget = Math.max(4.5, distTarget * (1 - 1.8 * dt));
      if (keys.Numpad9) distTarget = Math.min(60, distTarget * (1 + 1.8 * dt));
      if (pressed(keys, 'Numpad1')) setStance2(s.stance === 'crouch' ? 'stand' : 'crouch');
      if (pressed(keys, 'Numpad3')) setStance2(s.stance === 'prone' ? 'stand' : 'prone');
      if (pressed(keys, 'Numpad5')) {
        partnerIdx = (partnerIdx + 1) % PARTNERS.length;
        prompt = 'P2 partner assignment: ' + PARTNERS[partnerIdx];
        saveProfile();
      }
      if (boost && s.stance && s.stance !== 'stand') setStance2('stand');
      // Gamepad (first connected pad drives P2; P1 stays keyboard+mouse).
      try {
        const pad = (navigator.getGamepads ? [...navigator.getGamepads()] : []).find(g => g && g.connected);
        if (pad) {
          const dz = v => Math.abs(v) > 0.18 ? v : 0;
          strafe += dz(pad.axes[0] || 0); forward -= dz(pad.axes[1] || 0);
          yaw -= dz(pad.axes[2] || 0) * 2.6 * dt;
          pitch = Math.max(-0.15, Math.min(1.25, pitch + dz(pad.axes[3] || 0) * 1.8 * dt));
          boost = boost || !!(pad.buttons[7] && pad.buttons[7].pressed);
          jump = jump || !!(pad.buttons[0] && pad.buttons[0].pressed);
          if (pad.buttons[6] && pad.buttons[6].pressed) distTarget = Math.max(4.5, distTarget * (1 - 1.8 * dt));
          if (pad.buttons[5] && pad.buttons[5].pressed) distTarget = Math.min(60, distTarget * (1 + 1.8 * dt));
        }
      } catch { /* no gamepad API */ }
    }
    stepPlayer(p2, { forward, strafe, up: jump ? 1 : 0, boost }, yaw, dt);
    dist += (distTarget - dist) * Math.min(1, dt * 7);
    const cx = s.pos.x + Math.sin(yaw) * Math.cos(pitch) * dist;
    const cz = s.pos.z + Math.cos(yaw) * Math.cos(pitch) * dist;
    const cy = Math.max(s.pos.y + Math.sin(pitch) * dist + 1.6, heightAt(cx, cz) + 1.4);
    if (camSmooth.y < -900 || camSmooth.distanceTo(new THREE.Vector3(cx, cy, cz)) > 80) camSmooth.set(cx, cy, cz);
    else camSmooth.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, dt * 9 + 0.25));
    cam2.position.copy(camSmooth);
    cam2.lookAt(s.pos.x, s.pos.y + 2.1, s.pos.z);
    updateHud(elapsed);
  }

  function updateHud(elapsed) {
    const s = p2.state;
    el('p2-purse').textContent = sharedPurse ? '· shared purse' : `· ${ownSol} SOL`;
    el('p2-quest').textContent = questLine || 'Co-op: ride, deliver, hunt and defend together';
    el('p2-hp').style.width = Math.max(0, Math.min(100, s.hp ?? 100)) + '%';
    el('p2-st').style.width = Math.max(0, Math.min(100, s.stamina ?? 100)) + '%';
    el('p2-meta').textContent =
      `${s.stance || 'stand'} · partner: ${PARTNERS[partnerIdx]} · Arrows move · Num4/6 orbit · Num7/9 zoom`;
    el('p2-prompt').textContent = prompt;
    el('p2-prompt').style.display = prompt ? '' : 'none';
    // Minimap: north-up dots — P2 centre, P1 and heliostat-ish landmarks relative.
    const ctx = el('p2-map').getContext('2d');
    ctx.clearRect(0, 0, 132, 132);
    ctx.fillStyle = 'rgba(46,74,52,.9)';
    ctx.beginPath(); ctx.arc(66, 66, 64, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe9b0'; ctx.font = 'bold 12px Georgia'; ctx.fillText('N', 61, 16);
    const dot = (x, z, colour, r) => {
      const dx = (x - s.pos.x) / 9, dz = (z - s.pos.z) / 9;
      const px = 66 + Math.max(-58, Math.min(58, dx));
      const py = 66 + Math.max(-58, Math.min(58, dz));
      ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    };
    if (deps.p1Pos) { const p = deps.p1Pos(); if (p) dot(p.x, p.z, '#f4c44e', 4); }
    dot(s.pos.x, s.pos.z, '#7fd4ff', 5);
    void elapsed;
  }

  // Render both halves with scissor viewports. P1 camera aspect follows its
  // half; restored by caller when split ends (main resize handler).
  function render() {
    const w = innerWidth, h = innerHeight;
    const pr = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
    renderer.setScissorTest(true);
    if (orientation === 'vertical') {
      camera.aspect = (w / 2) / h; camera.updateProjectionMatrix();
      renderer.setViewport(0, 0, w / 2, h); renderer.setScissor(0, 0, w / 2, h);
      renderer.render(scene, camera);
      cam2.aspect = (w / 2) / h; cam2.updateProjectionMatrix();
      renderer.setViewport(w / 2, 0, w / 2, h); renderer.setScissor(w / 2, 0, w / 2, h);
      renderer.render(scene, cam2);
    } else {
      camera.aspect = w / (h / 2); camera.updateProjectionMatrix();
      renderer.setViewport(0, h / 2, w, h / 2); renderer.setScissor(0, h / 2, w, h / 2);
      renderer.render(scene, camera);
      cam2.aspect = w / (h / 2); cam2.updateProjectionMatrix();
      renderer.setViewport(0, 0, w, h / 2); renderer.setScissor(0, 0, w, h / 2);
      renderer.render(scene, cam2);
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h);
    void pr;
  }

  return {
    join, drop, step, render, layoutHud,
    get player2() { return p2; },
    get active() { return active; },
    get orientation() { return orientation; },
    setOrientation(o) {
      if (o === 'vertical' || o === 'horizontal') { orientation = o; if (active) layoutHud(); saveProfile(); }
    },
    setQuest(line) { questLine = line || ''; },
    setPrompt(text) { prompt = text || ''; },
    debug: {
      get active() { return active; },
      get pos() { return { x: p2.state.pos.x, y: p2.state.pos.y, z: p2.state.pos.z }; },
      get yaw() { return yaw; },
      get dist() { return distTarget; },
      get stance() { return p2.state.stance || 'stand'; },
      get sharedPurse() { return sharedPurse; },
      get partner() { return PARTNERS[partnerIdx]; },
      join, drop,
    },
  };
}
