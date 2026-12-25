// SOLSTICE MERIDIAN — PC main menu, pause menu, options, Field Guide,
// controls guide and first-minutes tutorial prompts. Integration file.
//
// The game is fully playable with keyboard + mouse: Continue / New Game /
// Field Guide / Options / Controls / Credits from the main menu, Esc (or P)
// pauses with help reopenable at any time, F1 jumps straight to the Field
// Guide (first day, earning SOL, partners, villages, survival, weapons,
// split screen — and Valley Mysteries & Choices, the branching legend
// fates). Guide text itself lives in fieldGuide.js as reviewable data.
// Options persist in localStorage ('solstice-meridian-options'); tutorial
// completion persists separately so prompts fade once learned. English UI,
// original code, no network requests.

import { GUIDE_SECTIONS } from './fieldGuide.js';

const OPTIONS_KEY = 'solstice-meridian-options';
const TUTORIAL_KEY = 'solstice-meridian-tutorial-done';

const DEFAULTS = {
  quality: 'high',       // low | medium | high | ultra | custom
  resScale: 1,           // resolution scale 0.5 .. 1.25
  shadows: true,
  vegetation: 1,         // instanced vegetation/scatter density 0.3 .. 1
  master: 0.8,
  ambience: 0.5,
  sfx: 0.7,
  sensitivity: 1,        // mouse orbit sensitivity 0.4 .. 2
  invertY: false,
  fov: 58,               // 45 .. 80
  hudScale: 1,           // HUD + panel text scale 0.85 .. 1.2
  tutorial: true,
  camDist: 26,           // remembered camera zoom 4.5 .. 90
  autoRecenter: false,   // camera eases behind you while moving
  townDensity: 1,        // ambient townsfolk density 0.3 .. 1
  splitOrientation: 'vertical', // local split screen: vertical | horizontal
};
const QUALITY_PRESETS = {
  low: { resScale: 0.6, shadows: false, vegetation: 0.4 },
  medium: { resScale: 0.8, shadows: true, vegetation: 0.7 },
  high: { resScale: 1, shadows: true, vegetation: 1 },
  ultra: { resScale: 1.25, shadows: true, vegetation: 1 },
};

const CONTROL_PAGES = [
  ['Basics & camera', [
    ['W A S D / Arrows', 'Move (camera-relative)'],
    ['Mouse drag', 'Orbit the camera around the surveyor'],
    ['Mouse wheel or [ ]', 'Zoom camera — close over-the-shoulder to wide scenic (remembered)'],
    ['X / Z', 'Crouch (sneak-walk, quiet) / prone crawl (slowest, hardest to spot). Shift or Space stands up'],
    ['Shift', 'Run · gallop on horseback · boost in rover / glider dive'],
    ['Space', 'Jump · climb in the glider · rise in the UFO'],
    ['E', 'Interact — the prompt on screen always names the exact action'],
    ['1 / 2 / 3 or Tab', 'Walk / thermal glider / rover'],
    ['4 – 7', 'Quick slots: bow, golden ale, venison, map'],
    ['Esc or P', 'Pause menu (help, options, save) — Esc also closes panels'],
    ['F1', 'Open the Field Guide at any time — first day, earning SOL, partners, villages, mysteries & choices (this controls guide lives inside it)'],
    ['R', 'Rescue — return to safe ground if you are stuck'],
  ], 'The objective card (top left) always tells you the current goal; the compass ribbon points to heliostats and your courier destination.'],
  ['Partners & mounts', [
    ['E (slow approach)', 'Tame the horse, feed the stray dog, heal the eagle — each asks you to name them'],
    ['E beside horse', 'Mount / dismount. W A S D steer, Shift gallops (watch horse stamina)'],
    ['H', 'Whistle — call every tamed partner to you'],
    ['E beside dog', 'Pat your dog (bond grows; a bonded dog scent-tracks herds and warns of wolves and bears)'],
    ['E at buffalo', 'Lasso timing game at Buffalo Bend — press E on “NOW”, three rounds, then name your buffalo'],
    ['G', 'Stride of the Giant leap (only if you earned it from the Bigfoot legend)'],
  ], 'Your eagle circles overhead and dive-marks prey and predators with a golden cone. Wolves may chase your partners — partners flee and are never killed, but keep them close at dusk.'],
  ['Travel: rover, glider, boat', [
    ['3 then W A S D', 'Drive the rover — Shift boosts; it auto-rights and unsticks itself'],
    ['2 then W A S D', 'Glider — Space climbs in thermals, Shift dives'],
    ['E at the dock boat', 'Board / step ashore (Riverlight Dock). W A S D row; the boat stays where you leave it'],
    ['E at a signpost', 'Fast travel — Vale gate, heliostat feet and every discovered village'],
    ['T', 'Sleep through dawn / day / dusk / aurora night (at a tavern table, T opens the card game instead)'],
    ['C / F', 'Pitch or pack camp / cook venison stew for a speed buff'],
  ], 'Courier tip: horse trails beat the rover off-road, the rover wins on open ground with heavy parcels, and the glider is fastest downhill.'],
  ['Living off the land', [
    ['B then Q', 'Draw the sun-bow, loose an arrow. X crouches to stalk unseen'],
    ['Hunting', 'Deer, boar, rabbits, wolves, bear and mountain goats drop meat, hides, antlers, wool and horn — sell at village boards, best prices at each village specialty'],
    ['E at a fishing sign', 'Cast, wait for the splash, E to strike, then tap E in bursts to reel without snapping the line'],
    ['V', 'Catch journal — species, weights and your biggest fish'],
    ['E at a notice board', 'Courier contracts between the five villages: normal, fragile, heavy, timed and cold-chain fish. Pay = base + distance + speed bonus − damage'],
    ['E in a crop field', 'Harvest crops (they regrow next day) and sell them at Amberfield'],
  ], 'Reputation tiers raise courier pay. Fragile parcels break if you fall or crash; cold-chain fish spoil if you are late.'],
  ['Panels, tavern & saving', [
    ['M', 'Topographic map of the whole basin'],
    ['J', 'Expedition journal — biomes, landmarks, travel record, achievements'],
    ['I', 'Inventory — SOL, arrows, goods and bar tokens'],
    ['O', 'Wardrobe — 120 visible clothing pieces, presets and set bonuses; village shops sell their specialty lines'],
    ['L', 'Valley Legends guide — the legends are real; follow Where / When / Before that / Sign'],
    ['N', 'Missions — 100 main missions in five village arcs, side quests, wanted level (also at sheriff posts)'],
    ['K', 'Backpack & tent — pack load and upgrades, pitch a tent camp (save, sleep, cook; firelight keeps wolves back)'],
    ['U', 'Partner gear — war-horse tack, dog armour, eagle decorations, favourite loadouts'],
    ['Y', 'Furnish & build — furniture and expansions for houses you own (Meridian Vale home is free; other village houses are for sale)'],
    ['8', 'Foraging journal — wild fruit species, seasons, best buyers, hunger meter. E at ripe plants to eat or collect'],
    ['T at tavern tables', 'Poker (keys 1–5 hold cards, Enter draws) and dice vs the regulars. Bar tokens only — prizes are clothing and items, never SOL'],
    ['Saving', 'Autosaves as you play and when you leave. Pause (Esc) → Save now any time; Continue resumes from the main menu'],
  ], 'Watch the calendar in the HUD: seasons, weather and legend windows follow the date. August is the one rainy month.'],
  ['Weapons & gunsmith', [
    ['` (backquote)', 'Cycle equipped weapon (Shift+` cycles back). Equipped piece rides your back or hip holster; a second longarm shows on your back'],
    ['B / Q / Shift+Q', 'Aim / fire / reload. Bow keeps its draw-and-loose; every other weapon aims with B and fires with Q'],
    ['Scoped rifle', 'B opens the true through-scope view with reticle; [ ] changes zoom 1x-2x-4x; crouch/prone steadies sway'],
    ['\\ (backslash)', 'Gunsmith & weapon journal — civilian / hunter / security classes, stat bars, prices by town, ammo and crafting'],
    ['Classes', 'Civilian: balanced, cheap, sold openly. Hunter: quiet, accurate, long range; tier 3+ needs a hunting licence. Security: strongest, loudest, issued only with a deputy badge — never public sale'],
    ['Town peace', 'Weapons stay holstered in villages. Aiming or firing loud pieces draws guard attention and wanted risk'],
    ['Ammo', 'Arrows, bolts, spears, stones, shells, cartridges — buy at the gunsmith or craft arrows/bolts from gathered materials'],
    ['Player 2 weapons', 'Numpad . cycles, Numpad * aims, Numpad - fires (Shift+Numpad - reloads)'],
  ], 'Era pieces only: bows, crossbows, spears, knives, lasso, sling, club, old double-barrel shotgun, lever rifle, six-shot revolver, scoped and iron-sight hunting rifles. Quiet weapons keep herds calm; a shotgun blast scatters them and alerts every guard in earshot.'],
  ['Split screen (2 players, one PC)', [
    ['F2', 'Player 2 joins / drops out any time (also in the pause menu). Shift+F2 joins with an own purse; plain F2 shares Player 1 purse'],
    ['Player 1', 'W A S D + mouse, exactly as solo. Arrow keys belong to Player 2 while split is active'],
    ['Player 2 move', 'Arrow keys (camera-relative), Right Shift or Numpad Enter runs, Numpad 0 jumps'],
    ['Player 2 camera', 'Numpad 4 / 6 orbit a full 360°, Numpad 8 / 2 tilt, Numpad 7 / 9 zoom in and out'],
    ['Player 2 stance', 'Numpad 1 crouch / sneak-walk, Numpad 3 prone crawl, run to stand'],
    ['Numpad 5', 'Cycle Player 2 partner assignment: none / dog / horse / eagle'],
    ['Gamepad', 'First connected gamepad drives Player 2: left stick moves, right stick orbits, triggers zoom, A jumps'],
    ['Options', 'Split orientation (side-by-side or stacked) lives in Options. Each half has its own HUD, minimap, quest line and prompts'],
  ], 'Shared-world co-op on one screen: ride, deliver courier parcels, hunt, fish, defend each other from bears and wolves, capture outlaws for the sheriff together, build and furnish the shared house, and play tavern poker/dice against each other and the regulars. Local only — no online multiplayer.'],
];

const TUTORIAL_STEPS = [
  { text: 'Welcome, surveyor. Move with W A S D — hold Shift to run.', keys: ['KeyW', 'KeyA', 'KeyS', 'KeyD'] },
  { text: 'Drag the mouse to orbit the camera. Mouse wheel zooms.', drag: true },
  { text: 'Press E to interact — talk to the gate guards ahead.', keys: ['KeyE'] },
  { text: 'M opens the map, J your expedition journal, I your inventory.', keys: ['KeyM', 'KeyJ', 'KeyI'] },
  { text: 'Tame a horse, dog and eagle out in the valley — then H whistles them to you.', keys: ['KeyH'] },
  { text: 'X crouches to sneak, Z goes prone in tall grass — wildlife and guards spot you later. Shift stands.', keys: ['KeyX', 'KeyZ'] },
  { text: 'F1 is your Field Guide — first day, earning SOL, and the valley mysteries. L tracks legend clues, N your missions. Esc pauses. Good luck!', keys: ['F1', 'KeyL', 'KeyN', 'Escape'] },
];

function loadOptions() {
  const out = { ...DEFAULTS };
  try {
    const raw = JSON.parse(localStorage.getItem(OPTIONS_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      for (const k of Object.keys(DEFAULTS)) {
        if (typeof raw[k] === typeof DEFAULTS[k]) out[k] = raw[k];
      }
    }
  } catch { /* blocked storage: defaults */ }
  out.resScale = Math.max(0.5, Math.min(1.25, out.resScale || 1));
  out.vegetation = Math.max(0.3, Math.min(1, out.vegetation || 1));
  out.fov = Math.max(45, Math.min(80, out.fov || 58));
  out.hudScale = Math.max(0.85, Math.min(1.2, out.hudScale || 1));
  out.sensitivity = Math.max(0.4, Math.min(2, out.sensitivity || 1));
  out.camDist = Math.max(4.5, Math.min(90, out.camDist || 26));
  return out;
}

export function createMainMenu(deps) {
  const { renderer, scene, camera, shot } = deps;
  const options = loadOptions();
  let view = null;          // main | pause | options | controls | guide | credits
  let returnTo = 'main';    // main | pause | game (guide opened mid-ride)
  let controlPage = 0;
  let guidePage = 0;
  let controlsFromGuide = false;
  let confirmNew = false;
  let statusText = '';

  // ---------- DOM ----------
  const style = document.createElement('style');
  style.textContent = `
  #game-menu{position:fixed;inset:0;z-index:8;display:none;font-family:Georgia,serif;color:#fff3d6}
  #game-menu.main{display:block;background:linear-gradient(90deg,rgba(10,14,34,.78) 0%,rgba(10,14,34,.45) 46%,transparent 72%),linear-gradient(transparent 58%,rgba(10,14,34,.66))}
  #game-menu.card{display:flex;align-items:center;justify-content:center;background:rgba(8,10,28,.55)}
  #game-menu .sheet{max-height:94vh;overflow:auto;width:min(880px,94vw);background:linear-gradient(160deg,rgba(26,20,52,.96),rgba(16,14,38,.97));border:2px solid #f4c44e;border-radius:16px;padding:1.2em 1.5em 1.4em;box-shadow:0 18px 60px rgba(0,0,0,.6)}
  #game-menu .main-col{position:absolute;left:6vw;top:12vh;width:min(430px,88vw)}
  #game-menu h1{font-size:3.1em;letter-spacing:.12em;margin:0;color:#ffe9b0;text-shadow:0 3px 18px #000;line-height:1.05}
  #game-menu .tag{font-size:1.05em;color:#fff3d6;text-shadow:0 2px 8px #000;margin:.7em 0 1.3em;line-height:1.45}
  #game-menu h2{font-size:1.7em;margin:0 0 .5em;color:#ffe9b0;letter-spacing:.04em}
  #game-menu .btn{display:block;width:100%;text-align:left;font:700 1.12em Georgia,serif;letter-spacing:.06em;color:#ffe9b0;background:rgba(20,16,44,.72);border:2px solid rgba(244,196,78,.65);border-radius:12px;padding:.62em .9em;margin:.42em 0;cursor:pointer}
  #game-menu .btn:hover:not(:disabled),#game-menu .btn:focus-visible{background:linear-gradient(#ffd166,#f4a63e);color:#241a10;outline:none}
  #game-menu .btn:disabled{opacity:.42;cursor:default}
  #game-menu .btn .sub{display:block;font:400 .72em system-ui,sans-serif;letter-spacing:0;opacity:.85;margin-top:.15em}
  #game-menu .row{display:flex;gap:.6em;flex-wrap:wrap;margin-top:1em}
  #game-menu .row .btn{width:auto;flex:1 1 auto;text-align:center}
  #game-menu .tabs{display:flex;gap:.4em;flex-wrap:wrap;margin:.4em 0 .8em}
  #game-menu .tab{font:700 .92em Georgia,serif;color:#ffe9b0;background:rgba(255,255,255,.07);border:2px solid rgba(244,196,78,.45);border-radius:999px;padding:.4em .85em;cursor:pointer}
  #game-menu .tab.on{background:linear-gradient(#ffd166,#f4a63e);color:#241a10}
  #game-menu table{width:100%;border-collapse:collapse;font-family:system-ui,sans-serif;font-size:.98em}
  #game-menu td{padding:.42em .5em;border-bottom:1px solid rgba(244,196,78,.22);vertical-align:top;line-height:1.4}
  #game-menu td.k{white-space:nowrap;font-weight:800;color:#ffd166;width:11.5em}
  #game-menu .note{font-family:system-ui,sans-serif;font-size:.95em;line-height:1.5;color:rgba(255,243,214,.88);margin:.9em 0 0}
  #game-menu .opt{display:grid;grid-template-columns:1fr auto;gap:.3em 1em;align-items:center;padding:.5em 0;border-bottom:1px solid rgba(244,196,78,.18);font-family:system-ui,sans-serif}
  #game-menu .opt label{font-weight:700}
  #game-menu .opt .hint{grid-column:1/-1;font-size:.85em;color:rgba(255,243,214,.7)}
  #game-menu .opt input[type=range]{width:13em;accent-color:#f4a63e}
  #game-menu .opt select{font:600 1em system-ui,sans-serif;background:#171233;color:#fff;border:2px solid #8a6ec9;border-radius:8px;padding:.3em .5em}
  #game-menu .opt input[type=checkbox]{width:1.3em;height:1.3em;accent-color:#f4a63e}
  #game-menu .val{font-variant-numeric:tabular-nums;color:#ffd166;font-weight:800;min-width:3.2em;text-align:right}
  #game-menu .status{min-height:1.3em;color:#ffd166;font-family:system-ui,sans-serif;font-weight:700;margin-top:.6em}
  #game-menu .foot{position:absolute;left:6vw;bottom:4vh;font-family:system-ui,sans-serif;font-size:.88em;color:rgba(255,243,214,.85);text-shadow:0 1px 6px #000}
  #tutorial-pill{position:fixed;left:50%;bottom:5.5vh;transform:translateX(-50%) translateY(12px);z-index:7;max-width:min(640px,92vw);background:rgba(16,14,38,.92);border:2px solid #f4c44e;border-radius:999px;color:#fff3d6;font:600 15px system-ui,sans-serif;padding:10px 18px;text-align:center;opacity:0;pointer-events:none;transition:opacity .45s,transform .45s;box-shadow:0 10px 34px rgba(0,0,0,.5)}
  #tutorial-pill.show{opacity:1;transform:translateX(-50%) translateY(0);pointer-events:auto}
  #tutorial-pill button{margin-left:12px;font:700 13px system-ui,sans-serif;color:#241a10;background:linear-gradient(#ffd166,#f4a63e);border:0;border-radius:999px;padding:4px 12px;cursor:pointer}
  #game-menu h3{font-size:1.18em;margin:1.05em 0 .35em;color:#ffd166;letter-spacing:.03em}
  #game-menu .guide-intro{font-family:system-ui,sans-serif;font-size:1em;line-height:1.55;color:rgba(255,243,214,.94);margin:.2em 0 .4em}
  #game-menu .guide-next{font-family:system-ui,sans-serif;background:linear-gradient(90deg,rgba(244,196,78,.22),rgba(244,196,78,.06));border:2px solid #f4c44e;border-radius:12px;padding:.65em .9em;margin:.7em 0 .2em;line-height:1.45}
  #game-menu .guide-next b{color:#ffd166;letter-spacing:.05em}
  #game-menu ul.guide-list{font-family:system-ui,sans-serif;font-size:.98em;line-height:1.5;color:rgba(255,243,214,.92);margin:.3em 0 .2em;padding-left:1.25em}
  #game-menu ul.guide-list li{margin:.32em 0}
  #guide-hint{position:fixed;right:18px;bottom:128px;z-index:7;font:700 14px system-ui,sans-serif;color:#ffe9b0;background:rgba(16,14,38,.88);border:2px solid rgba(244,196,78,.8);border-radius:999px;padding:7px 14px;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.45)}
  #guide-hint:hover,#guide-hint:focus-visible{background:linear-gradient(#ffd166,#f4a63e);color:#241a10;outline:none}
  @media (max-width:700px){#game-menu h1{font-size:2em}#game-menu .main-col{left:5vw;top:7vh}#game-menu td.k{width:8.5em;white-space:normal}#game-menu .opt input[type=range]{width:9em}#guide-hint{right:12px;bottom:128px;font-size:13px;padding:6px 11px}}`;
  document.head.appendChild(style);
  const root = document.createElement('div');
  root.id = 'game-menu';
  document.body.appendChild(root);
  const pill = document.createElement('div');
  pill.id = 'tutorial-pill';
  document.body.appendChild(pill);
  // Always-visible way into the guide during play (also the touch target).
  // Hidden in screenshot staging, while any menu is open, and in split
  // screen, where the right half belongs to Player 2.
  const guideHint = document.createElement('button');
  guideHint.id = 'guide-hint';
  guideHint.type = 'button';
  guideHint.textContent = '📖 F1 · Field Guide';
  guideHint.style.display = 'none';
  document.body.appendChild(guideHint);
  function refreshHint() {
    const splitOn = deps.isSplitActive && deps.isSplitActive();
    guideHint.style.display = (!shot && !view && !splitOn) ? '' : 'none';
  }
  guideHint.addEventListener('click', () => { click(); show('guide', 'game'); });

  // ---------- audio (procedural ambience + interface clicks) ----------
  let audio = null;
  function ensureAudio() {
    if (audio) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const master = ctx.createGain(); master.connect(ctx.destination);
      const ambGain = ctx.createGain(); ambGain.connect(master);
      const len = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { // soft brown-ish wind
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
      const lfoGain = ctx.createGain(); lfoGain.gain.value = 140;
      lfo.connect(lfoGain); lfoGain.connect(filter.frequency);
      src.connect(filter); filter.connect(ambGain); src.start(); lfo.start();
      audio = { ctx, master, ambGain };
      applyAudio();
    } catch { audio = null; }
  }
  function applyAudio() {
    if (!audio) return;
    audio.master.gain.value = options.master;
    audio.ambGain.gain.value = options.ambience * 0.16;
  }
  function click() {
    ensureAudio();
    if (!audio) return;
    const { ctx, master } = audio;
    const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.type = 'sine'; osc.frequency.value = 660;
    gain.gain.setValueAtTime(options.sfx * 0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.12);
    osc.connect(gain); gain.connect(master);
    osc.start(); osc.stop(ctx.currentTime + 0.13);
  }

  // ---------- apply options to the live game ----------
  let shadowsApplied = null;
  function applyAll() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * options.resScale);
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (shadowsApplied !== options.shadows) {
      shadowsApplied = options.shadows;
      renderer.shadowMap.enabled = options.shadows;
      scene.traverse(o => {
        const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (const m of mats) m.needsUpdate = true;
      });
    }
    scene.traverse(o => {
      if (o.isInstancedMesh) {
        if (o.userData.fullCount == null) o.userData.fullCount = o.count;
        o.count = Math.max(1, Math.floor(o.userData.fullCount * options.vegetation));
      }
    });
    if (!shot) { camera.fov = options.fov; camera.updateProjectionMatrix(); }
    const hud = document.getElementById('hud');
    if (hud) hud.style.transform = `scale(${options.hudScale})`;
    const panel = document.getElementById('expansion-panel');
    if (panel) panel.style.zoom = options.hudScale;
    root.style.fontSize = `${16 * options.hudScale}px`;
    applyAudio();
    try { localStorage.setItem(OPTIONS_KEY, JSON.stringify(options)); } catch { /* ignore */ }
  }

  // ---------- rendering views ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function btn(id, label, sub = '', disabled = false) {
    return `<button class="btn" data-act="${id}" ${disabled ? 'disabled' : ''}>${esc(label)}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</button>`;
  }
  function render() {
    refreshHint();
    root.className = view === 'main' ? 'main' : (view ? 'card' : '');
    root.style.display = view ? '' : 'none';
    if (!view) { root.innerHTML = ''; return; }
    if (view === 'main') {
      const has = deps.hasSave();
      root.innerHTML = `<div class="main-col">
        <h1>SOLSTICE<br>MERIDIAN</h1>
        <p class="tag">Five villages, three partners, one valley of legends — light the heliostats, ride the courier trails, and watch the calendar.</p>
        ${btn('continue', '▶  Continue', has ? 'Resume your saved expedition' : 'No saved expedition yet', !has)}
        ${confirmNew
          ? btn('new-confirm', '⚠  Erase save & start new game?', 'This deletes the saved expedition on this device')
            + btn('new-cancel', 'Keep my save')
          : btn('new', '✦  New Game', has ? 'Start a fresh expedition' : 'Begin your first expedition')}
        ${btn('guide', '📖  Field Guide', 'Your first day, earning SOL, partners, villages — and Valley Mysteries & Choices')}
        ${btn('options', '⚙  Options', 'Graphics, audio, mouse, field of view')}
        ${btn('controls', '⌨  Controls', 'Keyboard & mouse guide — every system explained')}
        ${btn('credits', '★  Credits')}
        <div class="status">${esc(statusText)}</div>
      </div>
      <div class="foot">Keyboard + mouse recommended · Esc pauses · F1 Field Guide · progress autosaves on this device</div>`;
    } else if (view === 'pause') {
      root.innerHTML = `<div class="sheet" style="width:min(460px,94vw)">
        <h2>Paused — Sundial Basin</h2>
        ${btn('resume', '▶  Resume')}
        ${btn('guide', '📖  Field Guide (F1)', 'First day, earning SOL, partners — and Valley Mysteries & Choices')}
        ${btn('controls', '⌨  Controls guide')}
        ${btn('options', '⚙  Options')}
        ${btn('split', deps.isSplitActive && deps.isSplitActive() ? '👥  Player 2 drop out (F2)' : '👥  Player 2 join split screen (F2)', 'Local co-op on this PC — arrows + numpad or gamepad')}
        ${btn('save', '💾  Save now')}
        ${btn('to-main', '⌂  Save & main menu')}
        <div class="status">${esc(statusText)}</div>
      </div>`;
    } else if (view === 'controls') {
      const [title, rows, note] = CONTROL_PAGES[controlPage];
      root.innerHTML = `<div class="sheet">
        <h2>Controls — ${esc(title)}</h2>
        <div class="tabs">${CONTROL_PAGES.map((p, i) =>
          `<button class="tab ${i === controlPage ? 'on' : ''}" data-page="${i}">${esc(p[0])}</button>`).join('')}</div>
        <table>${rows.map(([k, a]) => `<tr><td class="k">${esc(k)}</td><td>${esc(a)}</td></tr>`).join('')}</table>
        <p class="note">${esc(note)}</p>
        <div class="row">${btn('back', '← Back')}</div>
      </div>`;
    } else if (view === 'guide') {
      const section = GUIDE_SECTIONS[guidePage];
      const objective = section.id === 'first-day' && deps.getObjective
        ? String(deps.getObjective() || '').trim() : '';
      const blockHtml = section.blocks.map(block => {
        let html = '';
        if (block.h) html += `<h3>${esc(block.h)}</h3>`;
        if (block.p) html += `<p class="guide-intro">${esc(block.p)}</p>`;
        if (block.rows) html += `<table>${block.rows.map(([k, a]) =>
          `<tr><td class="k">${esc(k)}</td><td>${esc(a)}</td></tr>`).join('')}</table>`;
        if (block.list) html += `<ul class="guide-list">${block.list.map(item =>
          `<li>${esc(item)}</li>`).join('')}</ul>`;
        return html;
      }).join('');
      root.innerHTML = `<div class="sheet" style="width:min(940px,94vw)">
        <h2>📖 Field Guide — ${esc(section.title)}</h2>
        <div class="tabs">${GUIDE_SECTIONS.map((s, i) =>
          `<button class="tab ${i === guidePage ? 'on' : ''}" data-guide-page="${i}">${esc(s.label)}</button>`).join('')}</div>
        <p class="guide-intro">${esc(section.intro)}</p>
        ${objective ? `<div class="guide-next"><b>NEXT STEP</b> — ${esc(objective)}<br>
          <span style="opacity:.85">That is your live objective from the HUD card. Finish it, then check the card again — the valley always tells you what is next.</span></div>` : ''}
        ${blockHtml}
        <div class="row">
          ${section.id === 'controls' ? btn('guide-controls', '⌨  Open the full controls guide') : ''}
          ${btn('back', returnTo === 'game' ? '← Back to the valley' : '← Back')}
        </div>
      </div>`;
    } else if (view === 'credits') {
      root.innerHTML = `<div class="sheet" style="width:min(560px,94vw)">
        <h2>Credits</h2>
        <p class="note"><b>SOLSTICE MERIDIAN</b> — an original open-world expedition across Kaldur:
        five villages, three partners, a courier economy, a living calendar and a valley of legends.</p>
        <p class="note">Design &amp; code: Elleoranova (Nova) with Executor.<br>
        Built with Three.js. Every place, person, animal and legend in Sundial Basin is fictional and original.</p>
        <p class="note">The tavern games use bar tokens only — prizes are clothing and items.
        No real-money wagering, no cash-out, ever.</p>
        <div class="row">${btn('back', '← Back')}</div>
      </div>`;
    } else if (view === 'options') {
      const o = options;
      const range = (id, label, min, max, step, val, fmt, hint = '') => `
        <div class="opt"><label for="opt-${id}">${label}</label>
        <span><input type="range" id="opt-${id}" data-opt="${id}" min="${min}" max="${max}" step="${step}" value="${val}">
        <span class="val" data-val="${id}">${fmt(val)}</span></span>
        ${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
      const check = (id, label, val, hint = '') => `
        <div class="opt"><label for="opt-${id}">${label}</label>
        <input type="checkbox" id="opt-${id}" data-opt="${id}" ${val ? 'checked' : ''}>
        ${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
      const pct = v => `${Math.round(v * 100)}%`;
      root.innerHTML = `<div class="sheet">
        <h2>Options</h2>
        <div class="opt"><label for="opt-quality">Graphics quality</label>
          <select id="opt-quality" data-opt="quality">
            ${['low', 'medium', 'high', 'ultra', 'custom'].map(q =>
              `<option value="${q}" ${o.quality === q ? 'selected' : ''}>${q[0].toUpperCase() + q.slice(1)}</option>`).join('')}
          </select>
          <span class="hint">Presets set resolution, shadows and vegetation together. Low suits older phones and laptops.</span></div>
        ${range('resScale', 'Resolution scale', 0.5, 1.25, 0.05, o.resScale, pct, 'Lower = faster. 100% is your display’s native sharpness (capped at 2×).')}
        ${check('shadows', 'Shadows', o.shadows)}
        ${range('vegetation', 'Vegetation density', 0.3, 1, 0.05, o.vegetation, pct, 'Grass, flowers, reeds and scatter. Lower it if the valley stutters.')}
        <div class="opt"><label>Fullscreen</label>
          <button class="tab" data-act="fullscreen">${document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen'}</button></div>
        ${range('master', 'Master volume', 0, 1, 0.05, o.master, pct)}
        ${range('ambience', 'Ambience volume', 0, 1, 0.05, o.ambience, pct, 'Procedural valley wind. Starts after your first click.')}
        ${range('sfx', 'Interface volume', 0, 1, 0.05, o.sfx, pct)}
        ${range('sensitivity', 'Mouse sensitivity', 0.4, 2, 0.05, o.sensitivity, v => `${Number(v).toFixed(2)}×`)}
        ${check('invertY', 'Invert mouse Y', o.invertY)}
        ${range('fov', 'Field of view', 45, 80, 1, o.fov, v => `${Math.round(v)}°`)}
        ${range('hudScale', 'HUD & text scale', 0.85, 1.2, 0.05, o.hudScale, pct)}
        ${check('autoRecenter', 'Camera auto-recenter', o.autoRecenter, 'While moving, the camera eases back behind you. Dragging always wins. Zoom with wheel or [ ] keys.')}
        ${range('townDensity', 'Town crowd density', 0.3, 1, 0.05, o.townDensity, pct, 'Ambient townsfolk in the five villages. Lower it on older phones.')}
        ${check('tutorial', 'Tutorial prompts', o.tutorial, 'Short first-minutes hints that fade once learned.')}
        <div class="opt"><label for="opt-splitOrientation">Split screen layout</label>
          <select id="opt-splitOrientation" data-opt="splitOrientation">
            <option value="vertical" ${o.splitOrientation === 'vertical' ? 'selected' : ''}>Side by side (vertical)</option>
            <option value="horizontal" ${o.splitOrientation === 'horizontal' ? 'selected' : ''}>Stacked (horizontal)</option>
          </select>
          <span class="hint">Two-player local co-op: F2 joins/drops Player 2 any time. Lower vegetation/town density if two viewports stutter.</span></div>
        <div class="row">
          <button class="btn" data-act="reset-tutorial">Replay tutorial</button>
          <button class="btn" data-act="reset-options">Reset options</button>
          <button class="btn" data-act="back">← Back</button>
        </div>
        <div class="status">${esc(statusText)}</div>
      </div>`;
      root.querySelectorAll('[data-opt]').forEach(el => {
        el.addEventListener('input', () => {
          const id = el.dataset.opt;
          if (id === 'quality') {
            options.quality = el.value;
            const preset = QUALITY_PRESETS[el.value];
            if (preset) Object.assign(options, preset);
            applyAll(); render(); return;
          }
          if (el.type === 'checkbox') options[id] = el.checked;
          else if (id === 'splitOrientation') { options[id] = el.value; if (deps.onSplitOrientation) deps.onSplitOrientation(el.value); }
          else options[id] = Number(el.value);
          if (['resScale', 'shadows', 'vegetation'].includes(id)) options.quality = 'custom';
          const valEl = root.querySelector(`[data-val="${id}"]`);
          if (valEl) {
            valEl.textContent = id === 'fov' ? `${Math.round(options[id])}°`
              : id === 'sensitivity' ? `${options[id].toFixed(2)}×`
              : `${Math.round(options[id] * 100)}%`;
          }
          const q = root.querySelector('#opt-quality');
          if (q) q.value = options.quality;
          applyAll();
        });
      });
    }
    root.querySelectorAll('[data-act]').forEach(el =>
      el.addEventListener('click', () => act(el.dataset.act)));
    root.querySelectorAll('[data-page]').forEach(el =>
      el.addEventListener('click', () => { controlPage = Number(el.dataset.page); click(); render(); }));
    root.querySelectorAll('[data-guide-page]').forEach(el =>
      el.addEventListener('click', () => {
        guidePage = Number(el.dataset.guidePage); click(); render();
        const sheet = root.querySelector('.sheet');
        if (sheet) sheet.scrollTop = 0;
      }));
    const first = root.querySelector('.btn:not(:disabled), .tab');
    if (first && view !== 'options') first.focus({ preventScroll: true });
  }

  function show(next, from) {
    if (from) returnTo = from;
    view = next;
    statusText = '';
    render();
  }
  function close() { view = null; confirmNew = false; render(); }

  function act(action) {
    click();
    if (action === 'continue') { close(); deps.onContinue(); }
    else if (action === 'new') {
      if (deps.hasSave()) { confirmNew = true; render(); }
      else { close(); deps.onContinue(); }
    } else if (action === 'new-confirm') { confirmNew = false; deps.onNewGame(); }
    else if (action === 'new-cancel') { confirmNew = false; render(); }
    else if (action === 'options') show('options', view === 'pause' ? 'pause' : 'main');
    else if (action === 'guide') show('guide', view === 'pause' ? 'pause' : 'main');
    else if (action === 'guide-controls') { controlPage = 0; controlsFromGuide = true; show('controls'); }
    else if (action === 'controls') { controlPage = 0; show('controls', view === 'pause' ? 'pause' : 'main'); }
    else if (action === 'credits') show('credits', 'main');
    else if (action === 'resume') close();
    else if (action === 'split') { if (deps.onToggleSplit) deps.onToggleSplit(); render(); }
    else if (action === 'save') {
      deps.onSaveNow();
      statusText = '✓ Expedition saved on this device.';
      render();
    } else if (action === 'to-main') { deps.onSaveNow(); show('main'); }
    else if (action === 'back') {
      if (view === 'controls' && controlsFromGuide) { controlsFromGuide = false; show('guide'); }
      else if (returnTo === 'game') close();
      else show(returnTo === 'pause' ? 'pause' : 'main');
    }
    else if (action === 'fullscreen') {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else document.documentElement.requestFullscreen().catch(() => {});
      setTimeout(render, 350);
    } else if (action === 'reset-tutorial') {
      try { localStorage.removeItem(TUTORIAL_KEY); } catch { /* ignore */ }
      statusText = 'Tutorial will replay next time you enter the valley.';
      render();
    } else if (action === 'reset-options') {
      Object.assign(options, DEFAULTS);
      applyAll(); render();
    }
  }

  // ---------- tutorial ----------
  let tutStep = -1;
  let tutTimer = 0;
  function tutorialDone() {
    try { return localStorage.getItem(TUTORIAL_KEY) === '1'; } catch { return false; }
  }
  function endTutorial() {
    tutStep = -1;
    clearTimeout(tutTimer);
    pill.classList.remove('show');
    try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch { /* ignore */ }
  }
  function showStep() {
    if (tutStep < 0 || tutStep >= TUTORIAL_STEPS.length) { endTutorial(); return; }
    pill.innerHTML = `${esc(TUTORIAL_STEPS[tutStep].text)}<button type="button">Skip</button>`;
    pill.querySelector('button').addEventListener('click', endTutorial);
    pill.classList.add('show');
    clearTimeout(tutTimer);
    tutTimer = setTimeout(() => { tutStep += 1; showStep(); }, 16000);
  }
  let dragStart = null;
  renderer.domElement.addEventListener('pointerdown', e => { dragStart = [e.clientX, e.clientY]; });
  window.addEventListener('pointermove', e => {
    if (tutStep >= 0 && TUTORIAL_STEPS[tutStep]?.drag && dragStart &&
        Math.hypot(e.clientX - dragStart[0], e.clientY - dragStart[1]) > 36) {
      tutStep += 1; showStep();
    }
  });

  applyAll();
  return {
    options,
    get view() { return view; },
    isOpen: () => view !== null,
    showMain: () => show('main'),
    showControls: from => { controlPage = 0; controlsFromGuide = false; show('controls', from || 'main'); },
    showGuide: (from, page) => {
      if (Number.isInteger(page)) {
        guidePage = Math.max(0, Math.min(GUIDE_SECTIONS.length - 1, page));
      }
      show('guide', from || 'main');
    },
    refreshHint,
    showOptions: from => show('options', from || 'main'),
    openPause: () => show('pause'),
    close,
    escape() {
      if (view === 'controls' && controlsFromGuide) { controlsFromGuide = false; show('guide'); }
      else if (view === 'guide' && returnTo === 'game') close();
      else if (view === 'options' || view === 'controls' || view === 'guide' || view === 'credits') {
        show(returnTo === 'pause' ? 'pause' : 'main');
      } else if (view === 'pause') close();
      // main menu: Esc does nothing (choose Continue / New Game)
    },
    startTutorial() {
      if (shot || !options.tutorial || tutorialDone() || tutStep >= 0) return;
      tutStep = 0;
      showStep();
    },
    noteKey(code) {
      if (tutStep < 0) return;
      const step = TUTORIAL_STEPS[tutStep];
      if (step && step.keys && step.keys.includes(code)) { tutStep += 1; showStep(); }
    },
    applyAll,
    saveOptions() {
      try { localStorage.setItem(OPTIONS_KEY, JSON.stringify(options)); } catch { /* ignore */ }
    },
  };
}
