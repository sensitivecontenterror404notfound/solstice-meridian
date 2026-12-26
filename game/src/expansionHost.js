// SOLSTICE MERIDIAN — expansion host: calendar/clock, shared panel UI,
// persisted expansion store, and dispatch to the six expansion systems
// (partners & wildlife, villages & courier, river & ranch, valley
// legends, wardrobe, tavern games). Coordinator-owned integration file;
// each system lives in its own module behind the same small contract:
//   createX(ctx) -> {group, step, interact, key, moveOverride, stage, debug}
// English UI throughout. Local build only; nothing here talks to a server.
import { heightAt } from './worldHeightfield.js';
import { createPartnersWildlife } from './partnersWildlife.js';
import { createVillagesCourier } from './villagesCourier.js';
import { createRiverRanch } from './riverRanch.js';
import { createLegendsCalendar } from './legendsCalendar.js';
import { createWardrobe } from './wardrobe.js';
import { createTavernGames } from './tavernGames.js';
import { createMissionsEngine } from './missionsEngine.js';
import { createSafehouses } from './safehouses.js';
import { createBackpackTent } from './backpackTent.js';
import { createPartnerGear } from './partnerGear.js';
import { createHomeStudio } from './homeStudio.js';
import { createRestaurants } from './restaurants.js';
import { createForaging } from './foraging.js';
import { createChickens } from './chickens.js';
import { createFarmPigs } from './farmPigs.js';
import { createCatsPigeons } from './catsPigeons.js';
import { createDenseTowns } from './denseTowns.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SEASONS = ['Long Night', 'Long Night', 'Planting', 'Planting',
  'Planting', 'High Sun', 'High Sun', 'High Sun', 'Harvest', 'Harvest',
  'Harvest', 'Long Night'];
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}
function num(v, fallback, min, max) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}
// Deterministic per-date weather. August is the single rainy month:
// most August days rain; the rest of the year is mostly clear.
function weatherFor(year, month, day) {
  let h = (year * 372 + month * 31 + day) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  const r = ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  if (month === 8) return r < 0.62 ? 'Rain' : (r < 0.85 ? 'Storm' : 'Cloudy');
  if (r < 0.68) return 'Clear';
  if (r < 0.88) return 'Cloudy';
  return 'Rain';
}

export function createExpansionHost(deps) {
  const { scene, player, keys, shot, params } = deps;
  const state = player.state;
  const ephemeral = Boolean(shot) || params.has('stage') || params.has('legend');

  // ---- persisted store (sanitised shell; each module sanitises its own) ----
  const store = { goods: { meat: 0, hides: 0, antlers: 0, wool: 0, horn: 0, fish: 0, crop: 0, treats: 0 } };
  const calendar = { year: 2027, month: 6, day: 12, hour: 8, minute: 0 };
  if (!ephemeral) {
    try {
      const raw = JSON.parse(localStorage.getItem('solstice-meridian') || 'null');
      if (isPlainObject(raw)) {
        if (isPlainObject(raw.expansion)) {
          for (const [k, v] of Object.entries(raw.expansion)) {
            if (isPlainObject(v) || Array.isArray(v) ||
                ['number', 'string', 'boolean'].includes(typeof v)) store[k] = v;
          }
          if (!isPlainObject(store.goods)) store.goods = {};
          for (const k of ['meat', 'hides', 'antlers', 'wool', 'horn', 'fish', 'crop', 'treats']) {
            store.goods[k] = Math.round(num(store.goods[k], 0, 0, 99999));
          }
        }
        if (isPlainObject(raw.calendar)) {
          calendar.year = Math.round(num(raw.calendar.year, 2027, 2027, 2100));
          calendar.month = Math.round(num(raw.calendar.month, 6, 1, 12));
          calendar.day = Math.round(num(raw.calendar.day, 12, 1, 31));
          calendar.hour = Math.round(num(raw.calendar.hour, 8, 0, 23));
          calendar.minute = Math.round(num(raw.calendar.minute, 0, 0, 59));
        }
      }
    } catch (e) { /* corrupt save: defaults stand, game still boots */ }
  }
  function refreshCalendarDerived() {
    calendar.season = SEASONS[calendar.month - 1];
    calendar.weather = weatherFor(calendar.year, calendar.month, calendar.day);
    const dow = new Date(Date.UTC(calendar.year, calendar.month - 1, calendar.day)).getUTCDay();
    const hh = String(calendar.hour).padStart(2, '0');
    const mm = String(Math.floor(calendar.minute)).padStart(2, '0');
    calendar.label = `${DAYS[dow]}, ${calendar.day} ${MONTHS[calendar.month - 1]} ${calendar.year} · ${hh}:${mm} · ${calendar.season} · ${calendar.weather}`;
    calendar.dateKey = `${calendar.year}-${calendar.month}-${calendar.day}`;
  }
  refreshCalendarDerived();

  // ---- shared panel UI ----
  const style = document.createElement('style');
  style.textContent = `
    #expansion-panel{position:fixed;top:14px;right:14px;z-index:6;width:min(540px,94vw);
      max-height:calc(100vh - 28px);overflow:auto;display:none;pointer-events:auto;
      background:linear-gradient(160deg,rgba(24,20,44,.97),rgba(38,26,18,.97));
      border:2px solid #f4c44e;border-radius:16px;color:#fff3d6;
      font:500 15px/1.45 system-ui,sans-serif;padding:18px 20px 20px;
      box-shadow:0 18px 50px rgba(0,0,0,.55)}
    #expansion-panel h2{margin:0 34px 6px 0;font:700 23px Georgia,serif;color:#ffe9b0;letter-spacing:.4px}
    #expansion-panel h3{margin:16px 0 6px;font:700 16px Georgia,serif;color:#ffd166}
    #expansion-panel p{margin:6px 0}
    #expansion-panel button{font:700 14px system-ui,sans-serif;color:#241a10;
      background:linear-gradient(#ffd166,#f4a63e);border:2px solid #7a4a12;border-radius:10px;
      padding:8px 14px;margin:4px 6px 4px 0;cursor:pointer}
    #expansion-panel button:disabled{opacity:.45;cursor:default}
    #expansion-panel button.ghost{background:rgba(255,255,255,.08);color:#fff3d6;border-color:#8a6ec9}
    #expansion-panel input[type=text]{font:600 15px system-ui,sans-serif;padding:8px 10px;
      border-radius:9px;border:2px solid #8a6ec9;background:#171233;color:#fff;width:min(260px,80%)}
    #expansion-panel .close-x{position:absolute;top:10px;right:12px;width:32px;height:32px;
      padding:0;border-radius:50%;font-size:16px}
    #expansion-panel .card{background:rgba(255,255,255,.06);border:1px solid rgba(244,196,78,.45);
      border-radius:12px;padding:10px 12px;margin:8px 0}
    #expansion-panel .muted{color:rgba(255,243,214,.72);font-size:13px}
    #expansion-panel .gold{color:#ffd166;font-weight:800}
    @media (max-width:700px){#expansion-panel{top:auto;bottom:10px;right:3vw;left:3vw;width:auto;max-height:72vh}}`;
  document.head.appendChild(style);
  const panel = document.createElement('div');
  panel.id = 'expansion-panel';
  document.body.appendChild(panel);
  let panelOpen = false;
  const ui = {
    isOpen: () => panelOpen,
    open(title, html, bind) {
      panel.innerHTML = '';
      const closeBtn = document.createElement('button');
      closeBtn.className = 'close-x';
      closeBtn.textContent = '✕';
      closeBtn.setAttribute('aria-label', 'Close panel');
      closeBtn.addEventListener('click', () => ui.close());
      const h = document.createElement('h2');
      h.textContent = title;
      const body = document.createElement('div');
      body.innerHTML = html;
      panel.append(closeBtn, h, body);
      panel.style.display = 'block';
      panel.scrollTop = 0;
      panelOpen = true;
      for (const k in keys) keys[k] = false;
      if (bind) {
        try { bind(body, () => ui.close()); }
        catch (e) { console.error('panel bind failed', e); }
      }
    },
    close() {
      panel.style.display = 'none';
      panelOpen = false;
    },
  };

  // ---- objective override (courier/legend/fishing prompts) ----
  let objectiveText = '';
  let objectiveUntil = 0;
  let hostElapsed = 0;

  const ctx = {
    scene, state, player, keys, shot, params, store, calendar, ui,
    say: deps.say,
    gainXp: deps.gainXp,
    addSol(n) { state.sol = Math.max(0, state.sol + Math.round(n)); },
    spendSol: deps.spendSol,
    damage(n, src) {
      if (shot) return;
      state.hp = Math.max(1, state.hp - Math.max(0, n));
      if (src) deps.say(src, 3200);
    },
    heal(n) { state.hp = Math.min(100, state.hp + Math.max(0, n)); },
    save: deps.saveGame,
    teleport(x, z, heading) {
      state.pos.set(x, heightAt(x, z), z);
      state.vel.set(0, 0, 0);
      state.vy = 0;
      if (Number.isFinite(heading)) state.heading = heading;
    },
    setObjective(text, ms = 9000) {
      objectiveText = String(text || '');
      objectiveUntil = hostElapsed + ms / 1000;
    },
    openWardrobe(villageId) {
      if (modules.wardrobe && modules.wardrobe.openShop) modules.wardrobe.openShop(villageId);
    },
    grantClothing(id) {
      if (modules.wardrobe && modules.wardrobe.grant) modules.wardrobe.grant(id);
    },
    getCamYaw: deps.getCamYaw,
    setPhase: deps.setPhase,
  };

  const modules = {};
  const factories = [
    ['partners', createPartnersWildlife],
    ['villages', createVillagesCourier],
    ['river', createRiverRanch],
    ['legends', createLegendsCalendar],
    ['wardrobe', createWardrobe],
    ['tavern', createTavernGames],
    ['missions', createMissionsEngine],
    ['safehouses', createSafehouses],
    ['backpack', createBackpackTent],
    ['gear', createPartnerGear],
    ['home', createHomeStudio],
    ['restaurants', createRestaurants],
    ['foraging', createForaging],
    ['chickens', createChickens],
    ['pigs', createFarmPigs],
    ['cats', createCatsPigeons],
    ['towns', createDenseTowns],
  ];
  for (const [name, factory] of factories) {
    try {
      modules[name] = factory(ctx) || {};
      if (modules[name].group) scene.add(modules[name].group);
    } catch (e) {
      console.error(`expansion module ${name} failed to build`, e);
      modules[name] = {};
    }
  }
  const moduleList = Object.values(modules);
  // Performance: tiny props do not need shadow casting (shadow pass is the
  // expensive one on phone GPUs and headless software rendering).
  for (const m of moduleList) {
    if (!m.group) continue;
    m.group.traverse(o => {
      if (!o.isMesh || !o.castShadow || !o.geometry) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const r = o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 9;
      const s = Math.max(Math.abs(o.scale.x), Math.abs(o.scale.y), Math.abs(o.scale.z));
      if (r * s < 0.85) o.castShadow = false;
    });
  }

  let lastPhase = -1;
  function phaseForHour(hour) {
    if (hour >= 5 && hour < 8) return 0;   // dawn
    if (hour >= 8 && hour < 17) return 1;  // day
    if (hour >= 17 && hour < 20) return 2; // dusk
    return 3;                              // night
  }

  return {
    store, calendar, ui, modules,
    objective() {
      return hostElapsed < objectiveUntil ? objectiveText : '';
    },
    statusLine() {
      return calendar.label;
    },
    step(dt, elapsed, input, camYaw) {
      hostElapsed += dt;
      if (!shot && dt > 0) {
        // One game day ≈ 60 real minutes.
        calendar.minute += dt * 0.4;
        while (calendar.minute >= 60) {
          calendar.minute -= 60;
          calendar.hour += 1;
          if (calendar.hour >= 24) {
            calendar.hour = 0;
            calendar.day += 1;
            if (calendar.day > DAYS_IN_MONTH[calendar.month - 1]) {
              calendar.day = 1;
              calendar.month += 1;
              if (calendar.month > 12) { calendar.month = 1; calendar.year += 1; }
            }
          }
        }
        refreshCalendarDerived();
        const phase = phaseForHour(calendar.hour);
        if (phase !== lastPhase) {
          lastPhase = phase;
          deps.setPhase(phase, false);
        }
      }
      for (const m of moduleList) {
        if (m.step) {
          try { m.step(dt, elapsed, input, camYaw); }
          catch (e) { console.error('expansion step failed', e); m.step = null; }
        }
      }
    },
    moveOverride(dt, input, camYaw) {
      for (const m of moduleList) {
        if (m.moveOverride) {
          try { if (m.moveOverride(dt, input, camYaw)) return true; }
          catch (e) { console.error('expansion moveOverride failed', e); m.moveOverride = null; }
        }
      }
      return false;
    },
    interact() {
      let best = null;
      for (const m of moduleList) {
        if (!m.interact) continue;
        try {
          const found = m.interact();
          if (found && found.label && typeof found.action === 'function' &&
              Number.isFinite(found.dist) && (!best || found.dist < best.dist)) best = found;
        } catch (e) { console.error('expansion interact failed', e); m.interact = null; }
      }
      return best;
    },
    key(code) {
      for (const m of moduleList) {
        if (!m.key) continue;
        try { if (m.key(code)) return true; }
        catch (e) { console.error('expansion key failed', e); m.key = null; }
      }
      return false;
    },
    stage(name) {
      // Stage-name owners first: 'buffalo' is the river-ranch taming frame,
      // not the Buffalo Bend village frame, and so on.
      const owner = { cover: 'partners', bear: 'partners', buffalo: 'river',
        fishing: 'river', village: 'villages', courier: 'villages',
        amberfield: 'villages', riverlight: 'villages', pinewatch: 'villages',
        ufo: 'legends', bigfoot: 'legends', anaconda: 'legends',
        crocodile: 'legends', statue: 'legends', wardrobe: 'wardrobe',
        tavern: 'tavern', poker: 'tavern', dice: 'tavern',
        sheriff: 'missions', rescue: 'missions', estate: 'safehouses',
        safehouse: 'safehouses', camp: 'backpack', gear: 'gear',
        home: 'home', dining: 'restaurants', forage: 'foraging',
        yard: 'chickens', pigs: 'pigs', plaza: 'cats', market: 'partners' }[name];
      const ordered = owner && modules[owner]
        ? [modules[owner], ...moduleList.filter(m => m !== modules[owner])]
        : moduleList;
      for (const m of ordered) {
        if (!m.stage) continue;
        try {
          const framing = m.stage(name);
          if (framing) {
            if (framing.objective) ctx.setObjective(framing.objective, 60000);
            return framing;
          }
        } catch (e) { console.error('expansion stage failed', e); }
      }
      return null;
    },
    debug: Object.fromEntries(
      Object.entries(modules).map(([name, m]) => [name, m.debug || null])),
  };
}
