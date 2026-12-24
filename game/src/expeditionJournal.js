// SOLSTICE MERIDIAN — Expedition Journal
// A surveyor's field journal for the open world of Kaldur: it records which
// biomes and landmarks the player has actually reached, how far they have
// travelled on foot, by glider and by rover, and how high they have climbed.
// Press J in game to open or close the journal panel. Discovery toasts name
// each biome and landmark the first time the surveyor arrives there, and the
// record persists between visits. In screenshot staging (?shot=1..4) the
// journal stays silent and writes nothing, so staged frames stay clean.

import { HELIOSTATS, RING, LAKE, VILLAGE, FALLS, SALT_ARCH }
  from './worldHeightfield.js';

const STORAGE_KEY = 'solstice-meridian-journal-v1';

// One field note per biome, keyed by the biome ids from worldHeightfield.js.
export const BIOME_NOTES = {
  salt: {
    title: 'Turquoise Salt Flats',
    note: 'Mirror salt under a shallow turquoise skin. The broken arch ' +
      'marks the old survey road; thermals are weak here, so cross early.',
    hazard: 'Glare and distance — carry water from the caldera lake.',
  },
  dune: {
    title: 'Ochre Dunes',
    note: 'Crested ochre seas that sing in the wind. Sun-baked slopes throw ' +
      'the strongest thermals on Kaldur; a glider climbs fastest at noon.',
    hazard: 'Soft crests slow the rover. Ride the ridgelines, not the bowls.',
  },
  steppe: {
    title: 'Emerald Steppe',
    note: 'Rolling green heartland beneath the Solstice Ring. Meridian Vale, ' +
      'the caldera lake and the viaduct all sit on this grass.',
    hazard: 'Stag herds spook easily — crouch and use the glowing tracks.',
  },
  canyon: {
    title: 'Basalt Canyon',
    note: 'Carved black-red ridges and the Veridian Falls. Keepers keep ' +
      'lanterns lit on the canyon paths for travellers after dusk.',
    hazard: 'Ledges everywhere. The rover goes airborne; land nose-up.',
  },
  alpine: {
    title: 'Alpine Snowfield',
    note: 'True peaks above the weather. Snow falls harder with altitude, ' +
      'and the last heliostat watches the whole meridian from the summit.',
    hazard: 'Cold and thin air — cook a stew and pitch camp before night.',
  },
};

// Named places worth finding. Coordinates match the world builders:
// heliostat feet, both waterfalls, the village gate, the salt arch,
// the caldera lake shore and the ground beneath the Solstice Ring.
// Every coordinate below is derived from worldHeightfield.js constants —
// the same numbers the world builders place geometry with — so a landmark
// can never drift away from the place it names.
export const LANDMARKS = [
  { id: 'vale-gate', name: 'Meridian Vale Gate',
    x: VILLAGE.x, z: VILLAGE.z + VILLAGE.r, radius: 46,
    note: 'Red-brick wall, halberd guards, inn and tavern inside.' },
  { id: 'caldera-lake', name: 'Caldera Lake Shore',
    x: LAKE.x, z: LAKE.z - LAKE.r - 10, radius: 70,
    note: 'Turquoise water under the viaduct deck.' },
  { id: 'meridian-falls', name: 'Meridian Falls (Silverveil)',
    x: FALLS[0].x, z: FALLS[0].z, radius: 60,
    note: 'A 56 m two-tier fall into a mist pool; a cave chest hides behind it.' },
  { id: 'veridian-falls', name: 'Veridian Falls',
    x: FALLS[1].x, z: FALLS[1].z, radius: 60,
    note: 'A 36 m canyon fall marked with droplet signs on the map.' },
  { id: 'salt-arch', name: 'The Broken Arch',
    x: SALT_ARCH.x, z: SALT_ARCH.z, radius: 70,
    note: 'A colossal broken arch standing on the salt flats.' },
  { id: 'ring-ground', name: 'Beneath the Solstice Ring',
    x: RING.x, z: RING.z, radius: 60,
    note: 'Five heliostat beams converge on the Ring floating overhead.' },
  { id: 'heliostat-salt', name: 'Salt Heliostat',
    x: HELIOSTATS[0].x, z: HELIOSTATS[0].z, radius: 42,
    note: 'Eight mirror petals over the turquoise flats.' },
  { id: 'heliostat-dune', name: 'Dune Heliostat',
    x: HELIOSTATS[1].x, z: HELIOSTATS[1].z, radius: 42,
    note: 'The noon thermal here can lift a glider to the Ring.' },
  { id: 'heliostat-steppe', name: 'Steppe Heliostat',
    x: HELIOSTATS[2].x, z: HELIOSTATS[2].z, radius: 42,
    note: 'The nearest mirror to Meridian Vale — light it first.' },
  { id: 'heliostat-canyon', name: 'Canyon Heliostat',
    x: HELIOSTATS[3].x, z: HELIOSTATS[3].z, radius: 42,
    note: 'Basalt ridges guard the approach; follow the keeper lanterns.' },
  { id: 'heliostat-alpine', name: 'Alpine Heliostat',
    x: HELIOSTATS[4].x, z: HELIOSTATS[4].z, radius: 42,
    note: 'The summit mirror. Aurora nights are clearest from here.' },
];

// Expedition ranks, earned by discovery completion rather than combat.
const RANKS = [
  { at: 0.0, title: 'New Surveyor' },
  { at: 0.15, title: 'Pathfinder' },
  { at: 0.35, title: 'Meridian Walker' },
  { at: 0.55, title: 'Heliostat Keeper' },
  { at: 0.75, title: 'Cartographer of Kaldur' },
  { at: 0.92, title: 'Solstice Surveyor' },
];

const MODE_NAMES = { walk: 'On foot', glide: 'Thermal glider', rover: 'All-terrain rover' };

// Field achievements, each a pure test over the journal record so the panel,
// the unlock toast and any future save migration all agree on the truth.
export const ACHIEVEMENTS = [
  { id: 'first-biome', name: 'First Footfall',
    detail: 'Discover your first biome.',
    test: (record, done) => done.biomeFound >= 1 },
  { id: 'all-biomes', name: 'Fivefold Surveyor',
    detail: 'Discover all five biomes of Kaldur.',
    test: (record, done) => done.biomeFound >= done.biomeTotal },
  { id: 'first-landmark', name: 'Marked on the Map',
    detail: 'Record your first landmark.',
    test: (record, done) => done.landmarkFound >= 1 },
  { id: 'five-landmarks', name: 'Meridian Chain',
    detail: 'Record five landmarks.',
    test: (record, done) => done.landmarkFound >= 5 },
  { id: 'all-landmarks', name: 'Keeper of Places',
    detail: 'Record every landmark in the journal.',
    test: (record, done) => done.landmarkFound >= done.landmarkTotal },
  { id: 'walker-2km', name: 'Boots of the Steppe',
    detail: 'Travel 2 km on foot.',
    test: (record) => record.distanceByMode.walk >= 2000 },
  { id: 'glider-5km', name: 'Thermal Rider',
    detail: 'Travel 5 km by thermal glider.',
    test: (record) => record.distanceByMode.glide >= 5000 },
  { id: 'rover-5km', name: 'Rover of the Meridian',
    detail: 'Travel 5 km by all-terrain rover.',
    test: (record) => record.distanceByMode.rover >= 5000 },
  { id: 'altitude-150', name: 'Above the Weather',
    detail: 'Reach 150 m of altitude.',
    test: (record) => record.highestAltitude >= 150 },
  { id: 'altitude-260', name: 'Ring Height',
    detail: 'Reach 260 m of altitude, near the Solstice Ring itself.',
    test: (record) => record.highestAltitude >= 260 },
  { id: 'journal-keeper', name: 'Journal Keeper',
    detail: 'Open the expedition journal five times.',
    test: (record) => record.journalOpens >= 5 },
  { id: 'full-record', name: 'Solstice Surveyor',
    detail: 'Complete the whole journal: every biome and landmark.',
    test: (record, done) => done.share >= 1 },
];

function unlockedAchievements(record, done) {
  return ACHIEVEMENTS.filter((achievement) => achievement.test(record, done));
}

// A suggested expedition route: greedy nearest-neighbour over the places
// still unrecorded, starting from the surveyor. Greedy is not the shortest
// possible tour, but it is honest, stable and easy to follow on the map —
// and it recomputes from wherever the player actually stands.
function suggestedRoute(pos, record, limit = 4) {
  const remaining = LANDMARKS.filter((mark) => !record.landmarks[mark.id]);
  const route = [];
  let cursor = { x: pos.x, z: pos.z };
  let travelled = 0;
  while (remaining.length > 0 && route.length < limit) {
    let bestIndex = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const dist = Math.hypot(remaining[i].x - cursor.x, remaining[i].z - cursor.z);
      if (dist < bestDist) {
        bestDist = dist;
        bestIndex = i;
      }
    }
    const [mark] = remaining.splice(bestIndex, 1);
    travelled += bestDist;
    route.push({
      mark,
      legDistance: bestDist,
      cumulative: travelled,
      bearing: compassPoint(mark.x - cursor.x, mark.z - cursor.z),
    });
    cursor = mark;
  }
  return route;
}

function freshRecord() {
  return {
    biomes: {},          // biome id -> true once discovered
    landmarks: {},       // landmark id -> true once visited
    distanceByMode: { walk: 0, glide: 0, rover: 0 }, // metres travelled
    highestAltitude: 0,  // metres above the heightfield origin
    journalOpens: 0,
    achievementsSeen: {}, // achievement id -> true once its toast has shown
    firstOpenedAt: null, // ISO date of the first journal opening
  };
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// A damaged or hand-edited save must never reach step(): a truthy primitive
// where a map belongs (biomes: "x") would throw on assignment and freeze
// the frame loop. Keep only plain-object maps with boolean-true values.
function boolMap(value) {
  const out = {};
  if (isPlainObject(value)) {
    for (const [key, flag] of Object.entries(value)) if (flag) out[key] = true;
  }
  return out;
}

function finiteNonNegative(value, max = 1e9) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
}

function loadRecord() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshRecord();
    const parsed = JSON.parse(raw);
    const record = freshRecord();
    if (isPlainObject(parsed)) {
      record.biomes = boolMap(parsed.biomes);
      record.landmarks = boolMap(parsed.landmarks);
      if (isPlainObject(parsed.distanceByMode)) {
        for (const mode of Object.keys(record.distanceByMode)) {
          record.distanceByMode[mode] =
            finiteNonNegative(parsed.distanceByMode[mode], 1e7);
        }
      }
      record.highestAltitude = finiteNonNegative(parsed.highestAltitude, 10000);
      record.journalOpens =
        Math.round(finiteNonNegative(parsed.journalOpens, 1e6));
      record.achievementsSeen = boolMap(parsed.achievementsSeen);
      record.firstOpenedAt =
        typeof parsed.firstOpenedAt === 'string' &&
        !Number.isNaN(Date.parse(parsed.firstOpenedAt))
          ? parsed.firstOpenedAt : null;
    }
    return record;
  } catch {
    return freshRecord(); // private mode or blocked storage: play on in memory
  }
}

export function compassPoint(dx, dz) {
  // Map convention: +X is east, +Z is south (down the topo map, N on top).
  // atan2(dx, dz): 0 = south, +90 = east, 180 = north, -90 = west.
  const points = ['south', 'south-east', 'east', 'north-east',
    'north', 'north-west', 'west', 'south-west'];
  const angle = Math.atan2(dx, dz); // 0 = +Z (south on the topo map)
  const index = Math.round(((angle * 180 / Math.PI) + 360) / 45) % 8;
  return points[index];
}

function formatDistance(metres) {
  if (metres < 1000) return `${Math.round(metres)} m`;
  return `${(metres / 1000).toFixed(2)} km`;
}

export function createExpeditionJournal(options = {}) {
  const biomeAt = options.biomeAt;
  const silent = Boolean(options.silent); // screenshot staging: no toasts, no saves
  const record = silent ? freshRecord() : loadRecord();

  let open = false;
  let lastX = null;
  let lastZ = null;
  let currentBiomeId = null;
  let saveTimer = 0;
  let toastTimer = 0;
  let renderTimer = 0;
  let achievementTimer = 0;
  let panelDirty = true;
  let lastRenderX = null;
  let lastRenderZ = null;
  let healed = false;
  const toastQueue = [];

  // --- DOM: one panel and one toast, styled like the chunky RPG HUD. ---
  const panel = document.createElement('section');
  panel.id = 'expedition-journal';
  panel.setAttribute('aria-label', 'Expedition journal');
  panel.style.cssText = [
    'position:fixed', 'top:76px', 'right:18px', 'width:min(360px,86vw)',
    'max-height:calc(100vh - 110px)', 'overflow:auto', 'z-index:6',
    'display:none', 'pointer-events:none',
    'background:linear-gradient(160deg,rgba(24,20,44,.94),rgba(44,26,18,.94))',
    'border:3px solid #f4c44e', 'border-radius:16px',
    'box-shadow:0 14px 44px rgba(0,0,0,.55)',
    'color:#fff3d6', 'font:15px/1.45 Georgia,serif', 'padding:16px 18px 14px',
  ].join(';');
  document.body.appendChild(panel);

  const toast = document.createElement('div');
  toast.id = 'expedition-toast';
  toast.style.cssText = [
    'position:fixed', 'left:50%', 'bottom:118px', 'transform:translateX(-50%)',
    'z-index:6', 'display:none', 'pointer-events:none', 'text-align:center',
    'background:rgba(20,16,40,.88)', 'border:2px solid #f4c44e',
    'border-radius:999px', 'padding:9px 22px', 'color:#ffe9b0',
    'font:700 16px Georgia,serif', 'letter-spacing:.4px',
    'box-shadow:0 8px 28px rgba(0,0,0,.5)', 'white-space:normal',
    'max-width:92vw',
  ].join(';');
  document.body.appendChild(toast);

  function save() {
    if (silent) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch {
      // Storage full or blocked: the in-memory record still drives the panel.
    }
  }

  function announce(text) {
    if (silent) return;
    panelDirty = true;
    // Queue discoveries so a biome + landmark + achievement earned in the
    // same frame each get their moment instead of overwriting each other.
    if (toastQueue.length < 6) toastQueue.push(text);
    if (toastTimer <= 0) showNextToast();
  }

  function showNextToast() {
    const text = toastQueue.shift();
    if (!text) {
      toast.style.display = 'none';
      toastTimer = 0;
      return;
    }
    toast.textContent = text;
    toast.style.display = 'block';
    toastTimer = 4.2; // seconds on screen, counted down in step()
  }

  // Persist on the way out as well as on the gentle cadence in step().
  addEventListener('beforeunload', save);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save();
  });

  function completion() {
    const biomeTotal = Object.keys(BIOME_NOTES).length;
    const biomeFound = Object.keys(record.biomes).filter((id) => BIOME_NOTES[id]).length;
    const landmarkFound = LANDMARKS.filter((mark) => record.landmarks[mark.id]).length;
    const total = biomeTotal + LANDMARKS.length;
    return {
      biomeFound, biomeTotal, landmarkFound,
      landmarkTotal: LANDMARKS.length,
      share: total ? (biomeFound + landmarkFound) / total : 0,
    };
  }

  function rankTitle(share) {
    let title = RANKS[0].title;
    for (const rank of RANKS) if (share >= rank.at) title = rank.title;
    return title;
  }

  function nearestUnvisited(pos) {
    let best = null;
    for (const mark of LANDMARKS) {
      if (record.landmarks[mark.id]) continue;
      const dx = mark.x - pos.x;
      const dz = mark.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (!best || dist < best.dist) best = { mark, dist, dx, dz };
    }
    return best;
  }

  function render(pos) {
    const keepScroll = panel.scrollTop;
    const done = completion();
    const pct = Math.round(done.share * 100);
    const totalDistance = Object.values(record.distanceByMode)
      .reduce((sum, value) => sum + value, 0);
    const next = pos ? nearestUnvisited(pos) : null;

    const biomeRows = Object.entries(BIOME_NOTES).map(([id, info]) => {
      const found = Boolean(record.biomes[id]);
      const heading = found ? `◆ ${info.title}` : '◇ Undiscovered biome';
      const body = found
        ? `${info.note}<br><em>${info.hazard}</em>`
        : 'Cross Kaldur and let the land introduce itself.';
      return `<div style="margin:10px 0">
        <div style="font-weight:700;color:${found ? '#ffd166' : '#9d94b8'}">${heading}</div>
        <div style="font-size:13.5px;opacity:.92">${body}</div></div>`;
    }).join('');

    const landmarkRows = LANDMARKS.map((mark) => {
      const found = Boolean(record.landmarks[mark.id]);
      return `<div style="display:flex;justify-content:space-between;gap:10px;
        font-size:13.5px;padding:2px 0;opacity:${found ? 1 : 0.55}">
        <span>${found ? '◆' : '◇'} ${found ? mark.name : 'Unvisited landmark'}</span>
        <span>${found ? 'recorded' : ''}</span></div>`;
    }).join('');

    const route = pos ? suggestedRoute(pos, record) : [];
    const routeRows = route.map((leg, index) =>
      `<div style="display:flex;justify-content:space-between;gap:10px;
        font-size:13.5px;padding:2px 0">
        <span>${index + 1}. ${leg.mark.name} — ${leg.bearing}</span>
        <span>${formatDistance(leg.legDistance)}</span></div>`).join('');
    const routeTotal = route.length ? route[route.length - 1].cumulative : 0;

    const unlocked = unlockedAchievements(record, done);
    const achievementRows = ACHIEVEMENTS.map((achievement) => {
      const earned = unlocked.includes(achievement);
      return `<div style="font-size:13.5px;padding:2px 0;opacity:${earned ? 1 : 0.55}">
        <span>${earned ? '★' : '☆'} <strong>${achievement.name}</strong></span>
        <span style="display:block;font-size:12.5px;opacity:.85">
          ${achievement.detail}</span></div>`;
    }).join('');

    const modeRows = Object.entries(MODE_NAMES).map(([mode, label]) =>
      `<div style="display:flex;justify-content:space-between;font-size:13.5px">
        <span>${label}</span><span>${formatDistance(record.distanceByMode[mode] || 0)}</span>
      </div>`).join('');

    panel.innerHTML = `
      <button type="button" data-journal-close aria-label="Close journal"
        style="float:right;background:rgba(244,196,78,.16);color:#ffd166;
        border:2px solid #f4c44e;border-radius:10px;font:700 16px Georgia,serif;
        padding:2px 11px;cursor:pointer">✕</button>
      <div style="font-size:21px;font-weight:700;letter-spacing:2px;color:#ffd166">
        EXPEDITION JOURNAL</div>
      <div style="font-size:13.5px;opacity:.9">
        ${rankTitle(done.share)} · ${pct}% of Kaldur recorded ·
        ${done.biomeFound}/${done.biomeTotal} biomes ·
        ${done.landmarkFound}/${done.landmarkTotal} landmarks</div>
      <div style="height:9px;border:1px solid #f4c44e;border-radius:99px;
        margin:9px 0 4px;overflow:hidden;background:rgba(255,255,255,.08)">
        <div style="height:100%;width:${pct}%;
          background:linear-gradient(90deg,#f4a63e,#ffd166)"></div></div>
      ${next ? `<div style="font-size:14px;margin:8px 0">
        Next unrecorded place: <strong>${next.mark.name}</strong>,
        ${formatDistance(next.dist)} to the ${compassPoint(next.dx, next.dz)}.</div>`
        : '<div style="font-size:14px;margin:8px 0">Every landmark is recorded. ' +
          'The meridian is yours, surveyor.</div>'}
      <div style="border-top:1px solid rgba(244,196,78,.45);margin-top:8px;padding-top:6px">
        <div style="font-weight:700;color:#ffd166">Journey so far</div>
        ${modeRows}
        <div style="display:flex;justify-content:space-between;font-size:13.5px">
          <span>Total distance</span><span>${formatDistance(totalDistance)}</span></div>
        <div style="display:flex;justify-content:space-between;font-size:13.5px">
          <span>Highest altitude</span><span>${Math.round(record.highestAltitude)} m</span></div>
      </div>
      <div style="border-top:1px solid rgba(244,196,78,.45);margin-top:10px;padding-top:4px">
        <div style="font-weight:700;color:#ffd166">Biomes of Kaldur</div>
        ${biomeRows}
      </div>
      <div style="border-top:1px solid rgba(244,196,78,.45);margin-top:6px;padding-top:8px">
        <div style="font-weight:700;color:#ffd166">Landmarks</div>
        ${landmarkRows}
      </div>
      ${route.length ? `<div style="border-top:1px solid rgba(244,196,78,.45);
        margin-top:10px;padding-top:8px">
        <div style="font-weight:700;color:#ffd166">Suggested expedition route</div>
        ${routeRows}
        <div style="font-size:12.5px;opacity:.85">
          ${formatDistance(routeTotal)} of travel for the next ${route.length}
          unrecorded place${route.length === 1 ? '' : 's'}, nearest first.
          Fast-travel signposts at the Vale gate and every heliostat foot
          can shorten the chain.</div></div>` : ''}
      <div style="border-top:1px solid rgba(244,196,78,.45);margin-top:10px;padding-top:8px">
        <div style="font-weight:700;color:#ffd166">
          Field achievements — ${unlocked.length}/${ACHIEVEMENTS.length}</div>
        ${achievementRows}
      </div>
      <div style="font-size:12.5px;opacity:.75;margin-top:10px">
        Press J or ✕ to close the journal. M opens the topographic map.</div>`;
    panel.scrollTop = keepScroll; // re-render must not yank the reader back
    panelDirty = false;
    if (pos) { lastRenderX = pos.x; lastRenderZ = pos.z; }
  }

  function currentPos() {
    return lastX === null ? null : { x: lastX, z: lastZ };
  }

  function toggle(pos) {
    if (silent) return false; // staging frames stay clean, panel included
    if (!open && typeof options.canOpen === 'function' && !options.canOpen()) {
      return false; // title screen: the expedition has not started yet
    }
    try {
      open = !open;
      panel.style.display = open ? 'block' : 'none';
      // Scrollable only while open; closed panel never eats clicks.
      panel.style.pointerEvents = open ? 'auto' : 'none';
      if (open) {
        if (typeof options.onOpen === 'function') options.onOpen();
        record.journalOpens += 1;
        if (!record.firstOpenedAt) record.firstOpenedAt = new Date().toISOString();
        panel.scrollTop = 0;
        render(pos || currentPos());
        save();
      }
    } catch (error) {
      healOnce(error);
    }
    return open;
  }

  function close() {
    if (open) toggle(currentPos());
    return open;
  }

  // One-time self-heal: if a corrupt record ever slips past loadRecord,
  // reset it clean instead of throwing inside the frame loop every frame.
  function healOnce(error) {
    if (healed) return;
    healed = true;
    console.warn('Expedition journal record reset after corrupt state', error);
    Object.assign(record, freshRecord());
    panelDirty = true;
    save();
  }

  panel.addEventListener('click', (event) => {
    if (event.target.closest('[data-journal-close]')) close();
  });
  // Scrolling the panel must not zoom the camera behind it.
  panel.addEventListener('wheel', (event) => event.stopPropagation(),
    { passive: true });

  addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (event.code === 'Escape' && open) { close(); return; }
    if (event.code !== 'KeyJ') return;
    toggle(currentPos());
  });

  // Called once per frame from main.js with the player state.
  function step(dt, state) {
    try {
      stepInner(dt, state);
    } catch (error) {
      healOnce(error); // never freeze the frame loop on a corrupt record
    }
  }

  function stepInner(dt, state) {
    if (!state || !state.pos) return;
    const pos = state.pos;

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) showNextToast();
    }

    // Distance travelled, split by travel mode. Teleports (fast-travel
    // signposts, rescue, shot staging) jump hundreds of metres in one
    // frame; anything beyond a plausible frame step is not travel.
    if (lastX !== null && dt > 0) {
      const moved = Math.hypot(pos.x - lastX, pos.z - lastZ);
      const plausible = 90 * dt + 2; // rover boost and glider dive headroom
      if (moved > 0.01 && moved <= plausible) {
        const mode = MODE_NAMES[state.mode] ? state.mode : 'walk';
        record.distanceByMode[mode] += moved;
      }
    }
    lastX = pos.x;
    lastZ = pos.z;
    if (pos.y > record.highestAltitude) record.highestAltitude = pos.y;

    // Biome discovery: first arrival in each of the five biomes.
    if (typeof biomeAt === 'function') {
      const biome = biomeAt(pos.x, pos.z);
      if (biome && biome.id !== currentBiomeId) {
        currentBiomeId = biome.id;
        if (BIOME_NOTES[biome.id] && !record.biomes[biome.id]) {
          record.biomes[biome.id] = true;
          announce(`◆ Biome discovered — ${BIOME_NOTES[biome.id].title} ` +
            `(${completion().biomeFound}/5) · press J for the journal`);
          save();
        }
      }
    }

    // Landmark visits: arriving inside a landmark's radius records it.
    for (const mark of LANDMARKS) {
      if (record.landmarks[mark.id]) continue;
      if (Math.hypot(pos.x - mark.x, pos.z - mark.z) <= mark.radius) {
        record.landmarks[mark.id] = true;
        announce(`◆ Landmark recorded — ${mark.name} ` +
          `(${completion().landmarkFound}/${LANDMARKS.length})`);
        save();
      }
    }

    // Achievement unlocks: announce each once and remember it across
    // visits. Checked at 4 Hz — plenty for a toast, kinder per frame.
    achievementTimer += dt;
    if (achievementTimer >= 0.25) {
      achievementTimer = 0;
      for (const achievement of unlockedAchievements(record, completion())) {
        if (!record.achievementsSeen[achievement.id]) {
          record.achievementsSeen[achievement.id] = true;
          announce(`★ Achievement — ${achievement.name}: ${achievement.detail}`);
          save();
        }
      }
    }

    // Persist journey statistics at a gentle cadence, and keep an open
    // panel's bearings and distances fresh without rebuilding it per frame.
    saveTimer += dt;
    if (saveTimer > 15) {
      saveTimer = 0;
      save();
    }
    if (open) {
      // Rebuild at most once a second, and only when something changed or
      // the surveyor moved enough for bearings/distances to matter. The
      // reader's scroll position survives either way (see render()).
      renderTimer += dt;
      const movedSinceRender = lastRenderX === null ? Infinity
        : Math.hypot(pos.x - lastRenderX, pos.z - lastRenderZ);
      if (renderTimer > 1 && (panelDirty || movedSinceRender > 5)) {
        renderTimer = 0;
        render(pos);
      }
    }
  }

  return {
    step,
    toggle,
    close,
    isOpen: () => open,
    completion,
    nextPlace: (pos) => nearestUnvisited(pos),
    record: () => JSON.parse(JSON.stringify(record)),
  };
}
