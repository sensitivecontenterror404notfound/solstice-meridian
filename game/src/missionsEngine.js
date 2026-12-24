// SOLSTICE MERIDIAN — missions runtime: 100 chained main missions across
// five village arcs plus rotating daily side quests, wanted level and
// non-lethal sheriff/guard play. Catalog data lives in ./missionCatalog.js
// (VILLAGES, MAIN_MISSIONS, SIDE_QUEST_TEMPLATES); this file is only the
// generic objective engine that makes every catalog type playable:
//   deliver · fetch · visit · investigate · escort · missing · sheriff ·
//   race · smuggle · illegal · legend-clue   (+ side fetch/deliver/visit/search)
// Contract: createMissionsEngine(ctx) ->
//   {group, step, interact, key, moveOverride, stage, debug}
// Entry points: KeyN anywhere, or the SHERIFF post near each village centre
// (the courier boards belong to villagesCourier; we never compete there).
// Progress persists in store.missions and the done map only ever grows.
// English UI. Original code; shared meshes via meshFactory.
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './worldHeightfield.js';
import { std, box, cyl, cone, ball } from './meshFactory.js';
import { VILLAGES as CATALOG_VILLAGES, MAIN_MISSIONS, SIDE_QUEST_TEMPLATES } from './missionCatalog.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ---------- villages (catalog first, known roster as fallback) ----------
const FALLBACK_VILLAGES = [
  { id: 'meridian', name: 'Meridian Vale', x: 150, z: 60, board: [161, 113] },
  { id: 'amberfield', name: 'Amberfield', x: -260, z: -180, board: [-260, -184] },
  { id: 'buffalo', name: 'Buffalo Bend', x: 420, z: -260, board: [434, -216] },
  { id: 'riverlight', name: 'Riverlight Dock', x: -230, z: 500, board: [-230, 490] },
  { id: 'pinewatch', name: 'Pinewatch', x: 620, z: 620, board: [620, 616] },
];
function normaliseVillages(raw) {
  const list = (Array.isArray(raw) && raw.length ? raw : FALLBACK_VILLAGES)
    .filter(v => isObj(v) && Number.isFinite(+v.x) && Number.isFinite(+v.z))
    .map(v => {
      const board = Array.isArray(v.board) && v.board.length >= 2
        ? [+v.board[0], +v.board[1]]
        : (isObj(v.board) ? [+v.board.x, +v.board.z] : [v.x, v.z]);
      // Sheriff post ~21 m from the centre, on the opposite side from the
      // courier board so the two interact points never fight.
      let dx = v.x - board[0], dz = v.z - board[1];
      const len = Math.hypot(dx, dz);
      if (len < 2) { dx = 21; dz = 0; } else { dx = dx / len * 21; dz = dz / len * 21; }
      return {
        id: String(v.id || v.name || 'village').toLowerCase(),
        name: String(v.name || v.id || 'Village'),
        x: +v.x, z: +v.z, board,
        post: { x: Math.round((v.x + dx) * 10) / 10, z: Math.round((v.z + dz) * 10) / 10 },
      };
    });
  return list.length ? list : normaliseVillages(FALLBACK_VILLAGES);
}
const VILLAGES = normaliseVillages(CATALOG_VILLAGES);
const villageById = id => VILLAGES.find(v => v.id === String(id || '').toLowerCase()) || null;
function villageForArc(arc, mission) {
  const key = String(arc || (mission && mission.village) || '').toLowerCase();
  return VILLAGES.find(v => v.id === key || v.name.toLowerCase() === key ||
    (key && (key.includes(v.id) || v.name.toLowerCase().includes(key)))) || VILLAGES[0];
}
function nearestVillage(x, z) {
  let best = VILLAGES[0], bd = Infinity;
  for (const v of VILLAGES) { const d = dist2(x, z, v.x, v.z); if (d < bd) { bd = d; best = v; } }
  return { village: best, dist: bd };
}

// Resolve any catalog point shape to {x,z}: [x,z], {x,z}, {pos:[x,z]},
// a village id/name string (its board), or {village:'id'}.
function pt(p) {
  if (p == null) return null;
  if (typeof p === 'string') {
    const v = villageById(p) || VILLAGES.find(vv => vv.name.toLowerCase() === p.toLowerCase());
    return v ? { x: v.board[0], z: v.board[1] } : null;
  }
  if (Array.isArray(p) && p.length >= 2 && Number.isFinite(+p[0]) && Number.isFinite(+p[1])) {
    return { x: +p[0], z: +p[1] };
  }
  if (isObj(p)) {
    if (Number.isFinite(+p.x) && Number.isFinite(+p.z)) return { x: +p.x, z: +p.z };
    if (p.pos) return pt(p.pos);
    if (p.village) return pt(String(p.village));
    if (p.at) return pt(p.at);
  }
  return null;
}
const ptList = arr => (Array.isArray(arr) ? arr.map(pt).filter(Boolean) : []);

const GOODS_KEYS = ['meat', 'hides', 'antlers', 'wool', 'horn', 'fish', 'crop', 'treats'];
const GOOD_ALIASES = { hide: 'hides', leather: 'hides', antler: 'antlers', crops: 'crop', treat: 'treats' };
function goodKey(good) {
  const g = String(good || 'meat').toLowerCase();
  if (GOODS_KEYS.includes(g)) return g;
  return GOOD_ALIASES[g] || 'meat';
}
const TYPE_LABELS = {
  deliver: 'Delivery', fetch: 'Fetch & hand in', visit: 'Visit', investigate: 'Investigate',
  escort: 'Escort', missing: 'Missing person', sheriff: 'Sheriff — capture',
  race: 'Race', smuggle: 'Smuggling (risky)', illegal: 'Illegal job (risky)',
  'legend-clue': 'Legend clue',
};
const SIDE_NAMES = ['Wren', 'Tobias', 'Mabel', 'Jasper', 'Odette', 'Silas', 'Fern', 'Ambrose', 'Clara', 'Emmett'];

export function createMissionsEngine(ctx) {
  const { state, store, calendar, ui } = ctx;
  const ephemeral = Boolean(ctx.shot); // screenshot staging: never save/pursue
  const say = (t, ms) => { try { ctx.say(t, ms || 4200); } catch (e) { /* host toast optional */ } };
  const save = () => { if (!ephemeral && ctx.save) { try { ctx.save(); } catch (e) { /* autosave best-effort */ } } };
  const playerPos = () => state.pos;

  // ---------- catalog index ----------
  const missions = (Array.isArray(MAIN_MISSIONS) ? MAIN_MISSIONS : []).filter(m => isObj(m) && m.id != null);
  const byId = new Map(missions.map(m => [String(m.id), m]));
  const arcs = new Map(); // arcKey -> missions sorted by order
  for (const m of missions) {
    const key = String(m.arc || m.village || 'meridian');
    if (!arcs.has(key)) arcs.set(key, []);
    arcs.get(key).push(m);
  }
  for (const list of arcs.values()) {
    list.sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  }
  const templates = (Array.isArray(SIDE_QUEST_TEMPLATES) ? SIDE_QUEST_TEMPLATES : [])
    .filter(t => isObj(t) && t.id != null && ['fetch', 'deliver', 'visit', 'search'].includes(t.type));

  // ---------- persisted state (sanitised; done only grows) ----------
  if (!isObj(store.goods)) store.goods = {};
  for (const k of GOODS_KEYS) {
    const n = Number(store.goods[k]);
    store.goods[k] = Number.isFinite(n) ? clamp(Math.round(n), 0, 99999) : 0;
  }
  if (!isObj(store.missions)) store.missions = {};
  const M = store.missions;
  if (!isObj(M.done)) M.done = {};
  for (const [k, v] of Object.entries(M.done)) {
    M.done[k] = ['done', 'reported', 'refused'].includes(v) ? v : (v ? 'done' : undefined);
    if (!M.done[k]) delete M.done[k];
  }
  M.wanted = clamp(Math.round(Number(M.wanted) || 0), 0, 3);
  M.rep = clamp(Math.round(Number(M.rep) || 0), -999, 99999);
  M.sideCompleted = clamp(Math.round(Number(M.sideCompleted) || 0), 0, 99999);
  M.sideDoneDay = typeof M.sideDoneDay === 'string' ? M.sideDoneDay : '';
  M.sideDoneKeys = Array.isArray(M.sideDoneKeys)
    ? M.sideDoneKeys.filter(k => typeof k === 'string').slice(-12) : [];
  function sanitiseActive(a, isSide) {
    if (!isObj(a)) return null;
    if (!isSide && !byId.has(String(a.id))) return null; // unknown mission: clear
    if (isSide && !['fetch', 'deliver', 'visit', 'search'].includes(a.type)) return null;
    a.stage = clamp(Math.round(Number(a.stage) || 0), 0, 40);
    a.baseline = clamp(Math.round(Number(a.baseline) || 0), 0, 99999);
    a.elapsed = clamp(Number(a.elapsed) || 0, 0, 86400);
    if (a.escape != null && !pt(a.escape)) a.escape = null;
    return a;
  }
  M.active = sanitiseActive(M.active, false);
  M.sideActive = sanitiseActive(M.sideActive, true);

  const doneCount = () => missions.reduce((n, m) => n + (M.done[String(m.id)] ? 1 : 0), 0);
  const isDone = m => Boolean(M.done[String(m.id)]);
  function nextInArc(list) {
    return list.find(m => !isDone(m) &&
      list.every(o => (Number(o.order) || 0) >= (Number(m.order) || 0) || isDone(o))) || null;
  }
  function repAdd(n) {
    if (!n) return;
    M.rep = clamp(M.rep + n, -999, 99999);
    if (isObj(store.courier) && typeof store.courier.rep === 'number') store.courier.rep += n;
  }
  function setWanted(n, why) {
    const next = clamp(Math.round(n), 0, 3);
    if (next === M.wanted) return;
    M.wanted = next;
    if (why) say(why, 5200);
    save();
  }

  // ---------- runtime figure/marker state (built below) ----------
  let staged = false;               // screenshot stage() owns the scene
  const outlawPos = { x: 0, z: 0, homeX: 0, homeZ: 0, active: false };
  const guardState = { active: false, pos: [{ x: 0, z: 0 }, { x: 0, z: 0 }] };
  let objectiveTimer = 0, checkTimer = 0, elapsedTotal = 0;

  // =====================================================================
  // Objective descriptors: one per (mission, stage). Each returns
  // {point, instruction, interactLabel|null, onInteract, autoRadius, onArrive,
  //  follow:'person'|'outlaw'|null, waiting:point|null}
  // =====================================================================
  function escapePoint(from, metres) {
    const { village } = nearestVillage(from.x, from.z);
    let dx = from.x - village.x, dz = from.z - village.z;
    const len = Math.hypot(dx, dz) || 1;
    if (len < 4) { dx = 1; dz = 0.4; }
    const l2 = Math.hypot(dx, dz);
    return {
      x: clamp(from.x + dx / l2 * metres, -1100, 1100),
      z: clamp(from.z + dz / l2 * metres, -1100, 1100),
    };
  }
  const rewardSol = m => Math.max(0, Math.round(Number(m.rewardSol ?? m.reward ?? m.pay) || 0));
  const rewardXp = m => Math.max(0, Math.round(Number(m.rewardXp ?? m.xp) || Math.round(rewardSol(m) * 0.6)));

  function completeMain(m, mode = 'done', scale = 1, repDelta = null) {
    const sol = Math.round(rewardSol(m) * scale);
    const xp = Math.round(rewardXp(m) * scale);
    M.done[String(m.id)] = mode;              // progress never disappears
    if (M.active && String(M.active.id) === String(m.id)) M.active = null;
    outlawPos.active = false;
    if (sol > 0) ctx.addSol(sol);
    if (xp > 0 && ctx.gainXp) ctx.gainXp(xp);
    repAdd(repDelta != null ? repDelta
      : mode === 'reported' ? 3
      : mode === 'refused' ? 0
      : (m.type === 'illegal' || m.type === 'smuggle') ? 0
      : m.type === 'sheriff' ? 3 : 2);
    const verb = mode === 'reported' ? 'Reported to the sheriff'
      : mode === 'refused' ? 'Refused — the arc moves on' : 'Mission complete';
    say(`★ ${verb}: ${m.title}${sol ? ` · +${sol} SOL` : ''}${xp ? ` · +${xp} XP` : ''}`, 6500);
    save();
    refreshObjective(true);
  }
  function setStage(n) {
    if (!M.active) return;
    M.active.stage = n;
    save();
    refreshObjective(true);
  }
  function acceptMain(m, opts = {}) {
    if (!m || isDone(m)) return false;
    if (M.active) { say('Finish or abandon your active main mission first (KeyN).'); return false; }
    if (!opts.debug && m.type === 'sheriff' && M.wanted > 0) {
      say('The sheriff will not hire a wanted rider. Clear your wanted level first.');
      return false;
    }
    const good = m.type === 'fetch' ? goodKey(m.good) : null;
    M.active = {
      id: String(m.id), stage: 0, elapsed: 0,
      baseline: good ? (store.goods[good] || 0) : 0,
      started: calendar && calendar.label ? calendar.label : '',
      escape: null,
    };
    if (m.type === 'sheriff') {
      const o = pt(m.outlaw) || villageForArc(m.arc, m).post;
      outlawPos.x = outlawPos.homeX = o.x;
      outlawPos.z = outlawPos.homeZ = o.z;
      outlawPos.active = false; // wakes at the capture stage
    }
    say(`★ Mission accepted: ${m.title} — ${m.giver || 'the village'} is counting on you.`, 5200);
    save();
    refreshObjective(true);
    return true;
  }
  function abandonMain() {
    if (!M.active) return;
    const m = byId.get(String(M.active.id));
    M.active = null;
    outlawPos.active = false;
    say(`Mission set aside${m ? `: ${m.title}` : ''}. It stays available at the sheriff post. Wanted level, if any, remains.`);
    save();
    refreshObjective(true);
  }

  function mainDescriptor() {
    if (!M.active) return null;
    const m = byId.get(String(M.active.id));
    if (!m) return null;
    const stage = M.active.stage;
    const village = villageForArc(m.arc, m);
    const post = village.post;
    const cargo = m.cargo || 'the cargo';
    const personName = m.personName || m.person_name || 'the traveller';
    const outlawName = m.outlawName || 'the outlaw';
    const D = (point, instruction, extra = {}) =>
      ({ mission: m, point: point || post, instruction, interactLabel: null, onInteract: null,
         autoRadius: null, onArrive: null, follow: null, waiting: null, ...extra });

    switch (m.type) {
      case 'deliver':
        if (stage === 0) return D(pt(m.from) || post, `pick up ${cargo}`,
          { interactLabel: `Pick up ${cargo}`, onInteract: () => { say(`Loaded: ${cargo}. Ride carefully.`); setStage(1); } });
        return D(pt(m.to) || post, `deliver ${cargo} to the marker`,
          { interactLabel: `Hand over ${cargo}`, onInteract: () => completeMain(m) });

      case 'smuggle': {
        if (stage === 0) return D(pt(m.from) || post, `quietly pick up ${cargo} (no questions asked)`,
          { interactLabel: `Take ${cargo}`, onInteract: () => { say('Cargo aboard. Keep it out of sight.'); setStage(1); } });
        if (stage === 1) return D(pt(m.to) || post, `reach the drop point — expect an inspection`,
          { interactLabel: 'Face the inspection', onInteract: () => openInspection(m) });
        const escPt = pt(M.active.escape) || escapePoint(pt(m.to) || post, 120);
        return D(escPt, 'slip away to the escape marker — guards are coming',
          { autoRadius: 8, onArrive: () => { say('You melt into the countryside. The client pays in full.'); completeMain(m); } });
      }

      case 'fetch': {
        const good = goodKey(m.good);
        const qty = Math.max(1, Math.round(Number(m.qty) || 1));
        const have = clamp((store.goods[good] || 0) - (M.active.baseline || 0), 0, qty);
        const ready = have >= qty;
        return D(post,
          ready ? `hand in ${qty} × ${good} at the ${village.name} sheriff post`
                : `gather ${good} — ${have}/${qty} collected since accepting (hunt, fish, farm or trade), then hand in at the ${village.name} sheriff post`,
          ready ? { interactLabel: `Hand in ${qty} × ${good}`,
            onInteract: () => {
              store.goods[good] = Math.max(0, (store.goods[good] || 0) - qty);
              say(`Handed in ${qty} × ${good}. The village thanks you.`);
              completeMain(m);
            } } : {});
      }

      case 'visit':
        return D(pt(m.at) || post, m.action || 'go to the marker and do the job',
          { interactLabel: m.action || 'Do it', onInteract: () => { say(m.doneText || 'Done. Word will travel back to the village.'); completeMain(m); } });

      case 'legend-clue':
        return D(pt(m.at) || post, `examine the ${m.legend || 'legend'} trace`,
          { interactLabel: 'Examine the trace', onInteract: () => {
              say(m.clue || m.twist || 'Old marks, older stories. You sketch them in your journal.', 8000);
              completeMain(m);
            } });

      case 'investigate': {
        const points = ptList(m.points);
        const i = clamp(stage, 0, Math.max(0, points.length - 1));
        const last = stage >= points.length - 1;
        return D(points[i] || post, `examine clue ${i + 1}/${Math.max(1, points.length)}`,
          { interactLabel: `Examine clue ${i + 1}`, onInteract: () => {
              say(last ? 'The pieces fit. You know what happened here now.'
                       : ['Fresh tracks — someone passed this way recently.',
                          'A dropped keepsake. The trail is warm.',
                          'Scuffed earth and a broken branch: the story continues.'][i % 3], 5200);
              if (last) completeMain(m); else setStage(stage + 1);
            } });
      }

      case 'escort':
      case 'missing': {
        const clues = m.type === 'missing' ? ptList(m.clues) : [];
        if (stage < clues.length) {
          const flavour = stage % 2 === 0
            ? 'your dog has the scent — follow it to the next sign'
            : 'your eagle circles above the next sign';
          return D(clues[stage], `${flavour} (clue ${stage + 1}/${clues.length})`,
            { interactLabel: `Examine the sign (${stage + 1}/${clues.length})`,
              onInteract: () => { say('The trail is clearer. Keep going — someone is waiting to be found.'); setStage(stage + 1); } });
        }
        const personPt = pt(m.person) || post;
        if (stage === clues.length) {
          return D(personPt, `reach ${personName}`,
            { waiting: personPt, waitingName: personName,
              interactLabel: `Talk to ${personName}`,
              onInteract: () => { say(`${personName}: "You found me! Lead the way — I will keep up."`, 6000); setStage(stage + 1); } });
        }
        return D(pt(m.to) || post, `escort ${personName} safely to the marker`,
          { follow: 'person', followName: personName, autoRadius: 8,
            onArrive: () => { say(`${personName} is safe. A grateful village remembers this.`); completeMain(m); } });
      }

      case 'sheriff': {
        if (stage === 0) return D(pt(m.clue) || post,
          `examine the clue — ${m.crime || 'a crime'}; your dog sniffs the trail, your eagle watches from above`,
          { interactLabel: 'Examine the clue', onInteract: () => {
              const o = pt(m.outlaw) || post;
              outlawPos.x = outlawPos.homeX = o.x;
              outlawPos.z = outlawPos.homeZ = o.z;
              outlawPos.active = true;
              say(`The trail leads to ${outlawName}. Lasso, don't harm — bring them in alive.`, 6000);
              setStage(1);
            } });
        if (stage === 1) {
          if (!outlawPos.active) { // restored save mid-capture
            const o = pt(m.outlaw) || post;
            outlawPos.x = outlawPos.homeX = o.x;
            outlawPos.z = outlawPos.homeZ = o.z;
            outlawPos.active = true;
          }
          return D({ x: outlawPos.x, z: outlawPos.z },
            `lasso ${outlawName} — non-lethal capture (dog on the scent, eagle overhead)`,
            { interactRadius: 6.5, interactLabel: `Lasso ${outlawName} (non-lethal)`,
              onInteract: () => {
                outlawPos.active = false;
                say(`Lassoed! ${outlawName} is tied, unharmed, and grumbling. Escort them to the ${village.name} sheriff post.`, 6500);
                setStage(2);
              } });
        }
        return D(post, `escort the captured ${outlawName} to the ${village.name} sheriff post`,
          { follow: 'outlaw', followName: `${outlawName} (captured)`, autoRadius: 8,
            onArrive: () => { say(`The sheriff locks the cell — gently. ${outlawName} will face a fair hearing.`); completeMain(m); } });
      }

      case 'race': {
        const cps = ptList(m.checkpoints);
        const i = clamp(stage, 0, Math.max(0, cps.length - 1));
        const par = Math.max(10, Number(m.parSeconds) || 120);
        const t = Math.floor(M.active.elapsed || 0);
        return D(cps[i] || post,
          `checkpoint ${i + 1}/${Math.max(1, cps.length)} · ${t}s / par ${par}s${t > par ? ' (over par — 60% pay)' : ''}`,
          { autoRadius: 9, onArrive: () => {
              if (stage >= cps.length - 1) {
                const full = (M.active.elapsed || 0) <= par;
                say(full ? `Finish! ${t}s — inside par ${par}s. Full purse.` : `Finish in ${t}s, over par ${par}s — 60% pay, still a fine ride.`, 6500);
                completeMain(m, 'done', full ? 1 : 0.6);
              } else { say(`Checkpoint ${i + 1} cleared — ${t}s.`); setStage(stage + 1); }
            } });
      }

      case 'illegal': {
        const kindText = {
          theft: 'lift the strongbox while the yard is quiet',
          'free-outlaw': 'spring the prisoner from the holding pen',
          'plant-evidence': 'plant the false evidence where the sheriff will find it',
        }[m.kind] || 'do the shady job';
        if (stage === 0) return D(pt(m.at) || post, `${kindText} for ${m.client || 'your client'} (wanted +2)`,
          { interactLabel: `Do it: ${kindText}`, onInteract: () => {
              const at = pt(m.at) || post;
              M.active.escape = (() => { const e = pt(m.escape) || escapePoint(at, 150); return [e.x, e.z]; })();
              setWanted(M.wanted + 2, '★ Wanted level rose! Guards near villages will chase you — reach the escape marker.');
              say('Done — and someone saw. Run for the escape marker; stay clear of village guards.', 6500);
              setStage(1);
            } });
        const escPt = pt(M.active.escape) || escapePoint(pt(m.at) || post, 150);
        return D(escPt, 'reach the escape marker and lie low',
          { autoRadius: 8, onArrive: () => { say('You slip away clean. The client pays; your conscience files a complaint.'); completeMain(m); } });
      }

      default:
        return D(post, 'report to the sheriff post',
          { interactLabel: 'Report in', onInteract: () => completeMain(m) });
    }
  }

  function openInspection(m) {
    const fine = Math.round(rewardSol(m) * 0.3);
    ui.open('Inspection!', `
      <p>A guard steps out at the drop point and eyes your cargo.
      “Papers for <span class="gold">${esc(m.cargo || 'this load')}</span>, rider?”</p>
      <p class="muted">Choose carefully — each road ends this job differently.</p>
      <p><button data-act="pay">Pay the fine (${fine} SOL) — job done, full paperwork</button></p>
      <p><button data-act="sheriff">Hand the cargo to the sheriff — honest reward (60%) + reputation</button></p>
      <p><button data-act="slip" class="ghost">Slip away — wanted +1, escape marker, full pay if you make it</button></p>`,
      (body, close) => {
        body.querySelectorAll('button[data-act]').forEach(btn => {
          btn.addEventListener('click', () => {
            const act = btn.getAttribute('data-act');
            if (act === 'pay') {
              if (ctx.spendSol && !ctx.spendSol(fine, 'the inspection fine')) {
                say(`You cannot cover the ${fine} SOL fine. Choose another road.`);
                return; // panel stays open
              }
              close();
              say('Fine paid, cargo waved through. The client covers the rest.');
              completeMain(m, 'done', 1);
            } else if (act === 'sheriff') {
              close();
              say('You hand the whole load to the sheriff. Honest work pays honestly.');
              completeMain(m, 'reported', 0.6, 3);
            } else {
              const dest = pt(m.to) || villageForArc(m.arc, m).post;
              const e = escapePoint(dest, 120);
              if (M.active) M.active.escape = [e.x, e.z];
              close();
              setWanted(M.wanted + 1, '★ Wanted level rose! Reach the escape marker — guards will pursue near villages.');
              setStage(2);
            }
          });
        });
      });
  }

  // =====================================================================
  // Side quests: 3 deterministic daily offers from templates.
  // =====================================================================
  const dateKey = () => (calendar && calendar.dateKey) ||
    `${calendar.year}-${calendar.month}-${calendar.day}`;
  function fillText(text, vars) {
    return String(text || '')
      .replace(/\{name\}/g, vars.name).replace(/\{item\}/g, vars.item)
      .replace(/\{village\}/g, vars.village).replace(/\{good\}/g, vars.good)
      .replace(/\{qty\}/g, String(vars.qty));
  }
  function sideOffers() {
    if (!templates.length) return [];
    const day = dateKey();
    const seed = hashStr(`side:${day}`);
    const rng = mulberry(seed);
    const order = templates.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { // deterministic shuffle
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const offers = [];
    for (let n = 0; n < Math.min(3, order.length); n++) {
      const t = templates[order[n]];
      const village = VILLAGES[Math.floor(rng() * VILLAGES.length)];
      const r = mulberry(hashStr(`side:${day}:${t.id}:${village.id}`));
      const name = SIDE_NAMES[Math.floor(r() * SIDE_NAMES.length)];
      const good = goodKey(t.good);
      const qty = Math.max(1, Math.round(Number(t.qty) || 2));
      const cargo = t.cargo || t.item || `${good} bundle`;
      const vars = { name, item: t.item || cargo, village: village.name, good, qty };
      const near = (minD, maxD) => {
        const a = r() * Math.PI * 2, d = minD + r() * (maxD - minD);
        return [Math.round(clamp(village.x + Math.cos(a) * d, -1100, 1100)),
                Math.round(clamp(village.z + Math.sin(a) * d, -1100, 1100))];
      };
      const others = VILLAGES.filter(v => v.id !== village.id);
      const dest = others[Math.floor(r() * others.length)] || village;
      offers.push({
        key: `${day}:${t.id}:${village.id}`,
        templateId: String(t.id), type: t.type,
        title: fillText(t.title || 'Village errand', vars),
        brief: fillText(t.brief || 'A neighbour in {village} needs a hand.', vars),
        village: village.id, villageName: village.name, name, good, qty, cargo,
        from: village.board, to: dest.board, toName: dest.name,
        at: near(60, 140), clues: [near(45, 85), near(80, 125)], person: near(95, 155),
        rewardSol: Math.max(5, Math.round(Number(t.rewardSol) || 40)),
        rewardXp: Math.max(5, Math.round(Number(t.rewardXp) || 25)),
      });
    }
    return offers.filter(o => !M.sideDoneKeys.includes(o.key));
  }
  function acceptSide(offer) {
    if (M.sideActive) { say('Finish or abandon your active side quest first (KeyN).'); return false; }
    M.sideActive = {
      ...offer, stage: 0, elapsed: 0,
      baseline: offer.type === 'fetch' ? (store.goods[offer.good] || 0) : 0,
      started: calendar && calendar.label ? calendar.label : '',
    };
    say(`☆ Side quest accepted: ${offer.title} (${offer.villageName})`, 5200);
    save();
    refreshObjective(true);
    return true;
  }
  function completeSide() {
    const s = M.sideActive;
    if (!s) return;
    M.sideActive = null;
    M.sideCompleted += 1;
    M.sideDoneDay = dateKey();
    if (s.key && !M.sideDoneKeys.includes(s.key)) M.sideDoneKeys.push(s.key);
    M.sideDoneKeys = M.sideDoneKeys.slice(-12);
    if (s.rewardSol > 0) ctx.addSol(s.rewardSol);
    if (s.rewardXp > 0 && ctx.gainXp) ctx.gainXp(s.rewardXp);
    repAdd(1);
    say(`☆ Side quest complete: ${s.title} · +${s.rewardSol} SOL · +${s.rewardXp} XP · reputation +1`, 6500);
    save();
    refreshObjective(true);
  }
  function abandonSide() {
    if (!M.sideActive) return;
    say(`Side quest set aside: ${M.sideActive.title}. Fresh offers arrive each day.`);
    M.sideActive = null;
    save();
    refreshObjective(true);
  }
  function sideDescriptor() {
    const s = M.sideActive;
    if (!s) return null;
    const village = villageById(s.village) || VILLAGES[0];
    const post = village.post;
    const stage = s.stage || 0;
    const setSideStage = n => { s.stage = n; save(); refreshObjective(true); };
    const D = (point, instruction, extra = {}) =>
      ({ side: s, point: point || post, instruction, interactLabel: null, onInteract: null,
         autoRadius: null, onArrive: null, follow: null, waiting: null, ...extra });
    switch (s.type) {
      case 'fetch': {
        const qty = Math.max(1, Math.round(Number(s.qty) || 1));
        const have = clamp((store.goods[s.good] || 0) - (s.baseline || 0), 0, qty);
        const ready = have >= qty;
        return D(post, ready
          ? `hand in ${qty} × ${s.good} at the ${village.name} sheriff post`
          : `gather ${s.good} — ${have}/${qty} collected, then hand in at the ${village.name} sheriff post`,
          ready ? { interactLabel: `Hand in ${qty} × ${s.good} (side quest)`,
            onInteract: () => {
              store.goods[s.good] = Math.max(0, (store.goods[s.good] || 0) - qty);
              completeSide();
            } } : {});
      }
      case 'deliver':
        if (stage === 0) return D(pt(s.from) || post, `pick up ${s.cargo} at the ${village.name} board`,
          { interactLabel: `Pick up ${s.cargo} (side quest)`,
            onInteract: () => { say(`Loaded: ${s.cargo}. Next stop ${s.toName || 'the destination'}.`); setSideStage(1); } });
        return D(pt(s.to) || post, `deliver ${s.cargo} to ${s.toName || 'the destination board'}`,
          { interactLabel: `Hand over ${s.cargo} (side quest)`, onInteract: () => completeSide() });
      case 'visit':
        return D(pt(s.at) || post, `go to the marker near ${village.name} and help ${s.name || 'your neighbour'}`,
          { interactLabel: 'Help out (side quest)',
            onInteract: () => { say(`${s.name || 'Your neighbour'}: "That is exactly what I needed. Thank you!"`); completeSide(); } });
      case 'search': {
        const clues = ptList(s.clues);
        if (stage < clues.length) {
          return D(clues[stage], `follow the signs — clue ${stage + 1}/${clues.length} (your dog helps)`,
            { interactLabel: `Examine the sign (${stage + 1}/${clues.length})`,
              onInteract: () => { say('Paw prints and a dropped ribbon — getting warmer.'); setSideStage(stage + 1); } });
        }
        const personPt = pt(s.person) || post;
        return D(personPt, `find ${s.name || 'the lost one'} at the marker`,
          { waiting: personPt, waitingName: s.name || 'Lost friend',
            interactLabel: `Found you, ${s.name || 'friend'}! (side quest)`,
            onInteract: () => { say(`Found! ${s.name || 'They'} is safe, muddy, and very relieved.`); completeSide(); } });
      }
      default:
        return D(post, 'report to the sheriff post',
          { interactLabel: 'Report in (side quest)', onInteract: () => completeSide() });
    }
  }

  // ---------- objective line ----------
  function objectiveText() {
    const p = playerPos();
    const main = mainDescriptor();
    if (main) {
      const d = Math.round(dist2(p.x, p.z, main.point.x, main.point.z));
      return `★ ${main.mission.title} — ${main.instruction} (${d} m)`;
    }
    const side = sideDescriptor();
    if (side) {
      const d = Math.round(dist2(p.x, p.z, side.point.x, side.point.z));
      return `☆ ${side.side.title} — ${side.instruction} (${d} m)`;
    }
    return '';
  }
  function refreshObjective(force) {
    if (ephemeral || staged) return;
    const text = objectiveText();
    if (text && ctx.setObjective) ctx.setObjective(text, 2600);
    if (force) objectiveTimer = 0;
  }

  // =====================================================================
  // Missions panel (KeyN anywhere / sheriff post for a focused village)
  // =====================================================================
  function stars() {
    return '★'.repeat(M.wanted) + '☆'.repeat(3 - M.wanted);
  }
  function atSheriffPost(focusVillageId) {
    if (focusVillageId) return villageById(focusVillageId);
    const p = playerPos();
    return VILLAGES.find(v => dist2(p.x, p.z, v.post.x, v.post.z) <= 8) || null;
  }
  function openPanel(focusVillageId) {
    const focus = focusVillageId ? villageById(focusVillageId) : null;
    const postHere = atSheriffPost(focusVillageId);
    const total = missions.length;
    const done = doneCount();
    const activeM = M.active ? byId.get(String(M.active.id)) : null;
    const mainDesc = mainDescriptor();
    const sideDesc = sideDescriptor();
    let html = `
      <p><span class="gold">Main missions ${done}/${total}</span> ·
      Wanted <span class="gold">${stars()}</span> (${M.wanted}/3) · ${savingsGoalHtml()} ·
      Reputation <span class="gold">${M.rep}</span> ·
      Side quests done <span class="gold">${M.sideCompleted}</span></p>
      <p class="muted">One main mission and one side quest at a time. Follow the
      golden pillar (main) or teal pillar (side). Press E at the marker.
      Sheriff captures are always non-lethal — lasso, never harm.</p>`;
    if (focus) html += `<p class="muted">Sheriff post of <span class="gold">${esc(focus.name)}</span> — wanted posters, honest work, and fine payment.</p>`;
    if (M.wanted > 0) {
      const fine = 60 * M.wanted;
      html += `<div class="card"><p>★ You are wanted (${stars()}). Guards near villages will chase and tackle you — gently but firmly.
        Sheriff missions are locked until this clears.</p>
        ${postHere
          ? `<button data-act="pay-fine">Pay fine / restitution (${fine} SOL) — clear wanted</button>`
          : `<p class="muted">Visit any sheriff post to pay ${fine} SOL restitution and clear your name.</p>`}
        </div>`;
    }
    if (activeM) {
      html += `<h3>Active main mission</h3><div class="card">
        <p><span class="gold">★ ${esc(activeM.title)}</span> · ${esc(TYPE_LABELS[activeM.type] || activeM.type)}
        · from ${esc(activeM.giver || villageForArc(activeM.arc, activeM).name)}
        · reward ${rewardSol(activeM)} SOL / ${rewardXp(activeM)} XP</p>
        <p>${esc(activeM.brief || '')}</p>
        <p class="muted">Now: ${esc(mainDesc ? mainDesc.instruction : 'follow the golden pillar')}</p>
        <button data-act="abandon-main" class="ghost">Abandon (no penalty; stays available)</button></div>`;
    }
    html += `<h3>${activeM ? 'Next in each arc (accept after finishing the active mission)' : 'Available — next mission in each village arc'}</h3>`;
    const arcEntries = [...arcs.entries()].sort((a, b) =>
      villageForArc(a[0]).name.localeCompare(villageForArc(b[0]).name));
    for (const [arcKey, list] of arcEntries) {
      const village = villageForArc(arcKey, list[0]);
      const arcDone = list.filter(isDone).length;
      const next = nextInArc(list);
      if (!next) {
        html += `<div class="card"><p><span class="gold">${esc(village.name)}</span> arc complete — ${arcDone}/${list.length}. The village tells your story now.</p></div>`;
        continue;
      }
      const lockedSheriff = next.type === 'sheriff' && M.wanted > 0;
      const risky = next.type === 'smuggle' || next.type === 'illegal';
      const isActive = activeM && String(activeM.id) === String(next.id);
      html += `<div class="card">
        <p><span class="gold">${esc(village.name)}</span> ${arcDone}/${list.length} ·
        <b>${esc(next.title)}</b> · ${esc(TYPE_LABELS[next.type] || next.type)}
        · from ${esc(next.giver || village.name)}
        · reward <span class="gold">${rewardSol(next)} SOL / ${rewardXp(next)} XP</span></p>
        <p>${esc(next.brief || '')}</p>
        ${next.twist ? `<p class="muted">Twist: ${esc(next.twist)}</p>` : ''}
        ${lockedSheriff ? `<p class="muted">Locked: the sheriff will not hire a wanted rider (${stars()}). Clear your wanted level at a sheriff post first.</p>` : ''}
        ${isActive ? '<p class="muted">This is your active mission.</p>' : `
          <button data-act="accept" data-id="${esc(next.id)}" ${activeM || lockedSheriff ? 'disabled' : ''}>Accept</button>
          ${risky ? `<button data-act="report" data-id="${esc(next.id)}" class="ghost" ${activeM ? 'disabled' : ''}>Report client to sheriff (honest 50% + reputation)</button>
          <button data-act="refuse" data-id="${esc(next.id)}" class="ghost" ${activeM ? 'disabled' : ''}>Refuse (no reward, arc moves on)</button>` : ''}`}
        </div>`;
    }
    html += `<h3>Side quests — today's village offers</h3>`;
    if (M.sideActive) {
      const s = M.sideActive;
      html += `<div class="card"><p><span class="gold">☆ ${esc(s.title)}</span> · ${esc(s.villageName || '')}
        · reward ${s.rewardSol} SOL / ${s.rewardXp} XP</p>
        <p>${esc(s.brief || '')}</p>
        <p class="muted">Now: ${esc(sideDesc ? sideDesc.instruction : 'follow the teal pillar')}</p>
        <button data-act="abandon-side" class="ghost">Abandon side quest</button></div>`;
    } else {
      const offers = sideOffers();
      if (!offers.length) {
        html += `<p class="muted">No offers left today — fresh village errands arrive tomorrow.</p>`;
      }
      offers.forEach((o, i) => {
        html += `<div class="card"><p><span class="gold">☆ ${esc(o.title)}</span> · ${esc(o.villageName)}
          · ${esc(TYPE_LABELS[o.type] || o.type)} · reward ${o.rewardSol} SOL / ${o.rewardXp} XP</p>
          <p>${esc(o.brief)}</p>
          <button data-act="accept-side" data-i="${i}">Accept side quest</button></div>`;
      });
    }
    html += `<p class="muted">Completed main missions: ${done} of ${total}. Reported/refused jobs count as resolved and unlock the next in their arc.</p>`;

    ui.open('Missions & Sheriff Posts', html, (body, close) => {
      body.querySelectorAll('button[data-act]').forEach(btn => {
        btn.addEventListener('click', () => {
          const act = btn.getAttribute('data-act');
          const id = btn.getAttribute('data-id');
          if (act === 'accept') {
            if (acceptMain(byId.get(String(id)))) close();
          } else if (act === 'report' || act === 'refuse') {
            const m = byId.get(String(id));
            if (m && !M.active && !isDone(m)) {
              if (act === 'report') {
                say(`You report ${m.client || 'the client'} to the sheriff. Honest work, honest pay.`, 6000);
                completeMain(m, 'reported', 0.5, 3);
              } else {
                say('You walk away. No reward, no stain — the arc moves on.');
                completeMain(m, 'refused', 0, 0);
              }
            }
            openPanel(focusVillageId);
          } else if (act === 'abandon-main') {
            abandonMain();
            openPanel(focusVillageId);
          } else if (act === 'abandon-side') {
            abandonSide();
            openPanel(focusVillageId);
          } else if (act === 'accept-side') {
            const offer = sideOffers()[Number(btn.getAttribute('data-i'))];
            if (offer && acceptSide(offer)) close();
          } else if (act === 'pay-fine') {
            const fine = 60 * M.wanted;
            if (M.wanted > 0 && ctx.spendSol && ctx.spendSol(fine, 'fine and restitution')) {
              setWanted(0);
              guardState.active = false;
              say(`Restitution paid (${fine} SOL). Your name is clear — sheriff work is open again.`, 6000);
              save();
            } else if (M.wanted > 0) {
              say(`You need ${fine} SOL to clear your name. Earn it honestly — side quests pay.`);
            }
            openPanel(focusVillageId);
          }
        });
      });
    });
  }

  // =====================================================================
  // Scene dressing: sheriff posts, objective pillars, simple figures.
  // =====================================================================
  const group = new THREE.Group();
  const WOOD = 0x8a5a34, DARKWOOD = 0x5d3b22;

  function labelSprite(text, sub, w = 3.4) {
    const c = document.createElement('canvas'); c.width = 384; c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(24,16,10,0.78)';
    g.beginPath(); g.roundRect(6, 6, 372, 84, 16); g.fill();
    g.strokeStyle = 'rgba(244,196,78,0.95)'; g.lineWidth = 4; g.stroke();
    g.textAlign = 'center'; g.fillStyle = '#ffe9b0';
    g.font = '700 40px Georgia, serif';
    g.fillText(text, 192, sub ? 44 : 62);
    if (sub) { g.fillStyle = '#e8d9b8'; g.font = 'italic 26px Georgia, serif'; g.fillText(sub, 192, 78); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(w, w / 4, 1);
    return sp;
  }
  function posterTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 320;
    const g = c.getContext('2d');
    g.fillStyle = '#e8d9b0'; g.fillRect(0, 0, 256, 320);
    g.strokeStyle = '#5d3b22'; g.lineWidth = 8; g.strokeRect(10, 10, 236, 300);
    g.fillStyle = '#3a2417'; g.textAlign = 'center';
    g.font = '700 44px Georgia, serif'; g.fillText('WANTED', 128, 58);
    g.font = 'italic 22px Georgia, serif'; g.fillText('— bring them in alive —', 128, 88);
    g.fillStyle = '#6e5640';
    g.beginPath(); g.arc(128, 150, 42, 0, Math.PI * 2); g.fill();       // head
    g.beginPath(); g.ellipse(128, 232, 62, 34, 0, Math.PI, 0); g.fill(); // shoulders
    g.fillStyle = '#3a2417'; g.fillRect(72, 118, 112, 12);               // hat brim
    g.fillRect(96, 84, 64, 38);                                          // hat top
    g.fillStyle = '#f4c44e';
    g.beginPath(); // sheriff star
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 9 : 22;
      const x = 128 + Math.cos(a) * r, y = 272 + Math.sin(a) * r;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath(); g.fill();
    g.fillStyle = '#3a2417'; g.font = '700 20px Georgia, serif';
    g.fillText('REWARD · LASSO, NEVER HARM', 128, 306);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const sharedPoster = posterTexture();
  for (const v of VILLAGES) {
    const { x, z } = v.post;
    const y = heightAt(x, z);
    const post = new THREE.Group();
    post.position.set(x, y, z);
    post.rotation.y = Math.atan2(v.x - x, v.z - z); // face the village centre
    cyl(post, std(DARKWOOD, 0.95), 0.14, 0.18, 3.1, -0.95, 1.55, 0, 8);
    cyl(post, std(DARKWOOD, 0.95), 0.14, 0.18, 3.1, 0.95, 1.55, 0, 8);
    box(post, std(WOOD, 0.92), 2.3, 1.65, 0.12, 0, 1.78, 0);
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.44),
      new THREE.MeshStandardMaterial({ map: sharedPoster, roughness: 0.9 }));
    poster.position.set(-0.48, 1.78, 0.075);
    post.add(poster);
    box(post, std(0xf7e3b0, 0.9), 0.78, 1.1, 0.03, 0.62, 1.86, 0.07); // notice sheet
    box(post, std(0x3a2417, 0.9), 0.62, 0.09, 0.04, 0.62, 2.22, 0.09);
    box(post, std(0x3a2417, 0.9), 0.62, 0.09, 0.04, 0.62, 2.02, 0.09);
    box(post, std(0x3a2417, 0.9), 0.62, 0.09, 0.04, 0.62, 1.82, 0.09);
    const roof = box(post, std(0x7a3b26, 0.9), 2.7, 0.14, 0.9, 0, 2.78, 0);
    roof.rotation.x = 0.18;
    const lantern = ball(post, new THREE.MeshBasicMaterial({ color: 0xffc46b }), 0.16, 1.18, 2.45, 0.25);
    lantern.castShadow = false;
    const sign = labelSprite('SHERIFF', v.name);
    sign.position.set(0, 3.45, 0);
    post.add(sign);
    for (let i = 0; i < 6; i++) { // stone ring
      const a = i / 6 * Math.PI * 2;
      ball(post, std(0x9a938c, 0.98), 0.22, Math.cos(a) * 1.7, 0.1, Math.sin(a) * 1.7, 1, 0.55, 1);
    }
    group.add(post);
  }

  function makeMarker(color, opacity) {
    const g = new THREE.Group();
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.7, 30, 18, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    pillar.position.y = 15;
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.58),
      new THREE.MeshBasicMaterial({ color }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.09, 8, 42),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.28;
    g.add(pillar, diamond, ring);
    g.visible = false;
    group.add(g);
    return { group: g, diamond, ring, baseY: 0,
      place(point) {
        this.baseY = heightAt(point.x, point.z);
        g.position.set(point.x, this.baseY, point.z);
        g.visible = true;
      },
      hide() { g.visible = false; },
      tick(t) {
        if (!g.visible) return;
        diamond.position.y = 3.4 + Math.sin(t * 2.4) * 0.45;
        diamond.rotation.y = t * 2.2;
        const s = 1 + Math.sin(t * 3.1) * 0.12;
        ring.scale.set(s, s, 1);
      } };
  }
  const mainMarker = makeMarker(0xf4c44e, 0.24);  // golden pillar: main mission
  const sideMarker = makeMarker(0x2ee6c8, 0.18);  // teal pillar: side quest

  function makePerson({ coat, hat, pants = 0x4a3a2c, badge = false }) {
    const g = new THREE.Group();
    const torso = box(g, std(coat, 0.9), 0.62, 0.78, 0.36, 0, 1.26, 0);
    box(g, std(0x2c2018, 0.9), 0.64, 0.14, 0.38, 0, 0.92, 0); // belt
    if (badge) box(g, std(0xf4c44e, 0.35, { metalness: 0.5 }), 0.16, 0.16, 0.04, 0.18, 1.42, 0.2);
    ball(g, std(0xd9a37e, 0.75), 0.21, 0, 1.82, 0);            // head
    cyl(g, std(hat, 0.92), 0.36, 0.38, 0.05, 0, 1.97, 0, 14);  // hat brim
    cyl(g, std(hat, 0.92), 0.2, 0.23, 0.26, 0, 2.1, 0, 12);    // hat top
    const limb = (x, y, w, len, color) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      box(pivot, std(color, 0.92), w, len, w, 0, -len / 2, 0);
      g.add(pivot);
      return pivot;
    };
    const legL = limb(-0.17, 0.92, 0.2, 0.88, pants);
    const legR = limb(0.17, 0.92, 0.2, 0.88, pants);
    const armL = limb(-0.42, 1.56, 0.16, 0.72, coat);
    const armR = limb(0.42, 1.56, 0.16, 0.72, coat);
    // name sprite (redrawable)
    const c = document.createElement('canvas'); c.width = 320; c.height = 80;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sprite.scale.set(3.2, 0.8, 1);
    sprite.position.y = 2.62;
    g.add(sprite);
    g.visible = false;
    group.add(g);
    const fig = { group: g, torso, legL, legR, armL, armR, x: 0, z: 0, heading: 0,
      phase: 0, name: '', role: '',
      setName(name) {
        if (this.name === name) return;
        this.name = name;
        const ctx2 = c.getContext('2d');
        ctx2.clearRect(0, 0, 320, 80);
        ctx2.fillStyle = 'rgba(24,16,10,0.72)';
        ctx2.beginPath(); ctx2.roundRect(6, 10, 308, 60, 14); ctx2.fill();
        ctx2.strokeStyle = 'rgba(244,196,78,0.9)'; ctx2.lineWidth = 3; ctx2.stroke();
        ctx2.textAlign = 'center'; ctx2.fillStyle = '#ffe9b0';
        ctx2.font = '700 30px Georgia, serif';
        ctx2.fillText(name.slice(0, 26), 160, 50);
        tex.needsUpdate = true;
      },
      place(x, z, heading) {
        this.x = x; this.z = z;
        if (Number.isFinite(heading)) this.heading = heading;
        g.position.set(x, heightAt(x, z), z);
        g.rotation.y = this.heading;
        g.visible = true;
      },
      hide() { g.visible = false; },
      pose(speed, dt, captured = false) {
        this.phase += dt * (2 + speed * 1.35);
        const swing = Math.sin(this.phase) * clamp(speed * 0.1, 0.04, 0.75);
        this.legL.rotation.x = swing;
        this.legR.rotation.x = -swing;
        if (captured) { this.armL.rotation.x = -2.75; this.armR.rotation.x = -2.75; }
        else { this.armL.rotation.x = -swing * 0.8; this.armR.rotation.x = swing * 0.8; }
        g.position.y = heightAt(this.x, this.z) + Math.abs(Math.sin(this.phase)) * clamp(speed * 0.012, 0, 0.09);
      },
      moveToward(tx, tz, speed, dt, captured = false) {
        const dx = tx - this.x, dz = tz - this.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.05 && speed > 0) {
          const step = Math.min(d, speed * dt);
          this.x += dx / d * step;
          this.z += dz / d * step;
          this.heading = Math.atan2(dx, dz);
          this.place(this.x, this.z, this.heading);
          this.pose(Math.min(speed, d / Math.max(dt, 0.001)), dt, captured);
        } else {
          this.place(this.x, this.z, this.heading);
          this.pose(0, dt, captured);
        }
        return Math.hypot(tx - this.x, tz - this.z);
      } };
    return fig;
  }
  const follower = makePerson({ coat: 0x2e7f86, hat: 0x6b4a2a });
  const outlawFig = makePerson({ coat: 0x6e2434, hat: 0x1c1c22, pants: 0x2c2c34 });
  const guards = [0, 1].map(() => {
    const f = makePerson({ coat: 0x27355e, hat: 0x1d2745, pants: 0x232b42, badge: true });
    f.setName('Village Guard');
    return f;
  });

  // =====================================================================
  // Per-frame behaviour
  // =====================================================================
  function caughtByGuards() {
    const fine = Math.min(Math.max(0, Math.round(state.sol || 0)), 50 * M.wanted);
    if (fine > 0) ctx.addSol(-fine);
    repAdd(-2);
    M.wanted = 0;
    guardState.active = false;
    guards.forEach(g => g.hide());
    let extra = '';
    if (M.active) {
      const m = byId.get(String(M.active.id));
      if (m && ((m.type === 'illegal' && M.active.stage >= 1) ||
                (m.type === 'smuggle' && M.active.stage >= 2))) {
        M.active = null; // failed back to available, not done
        extra = ` The job falls through — “${m.title}” is available again at the sheriff post.`;
      }
    }
    say(`The guards tackle you gently but firmly. Fine paid: ${fine} SOL, reputation −2, wanted cleared.${extra}`, 7500);
    save();
    refreshObjective(true);
  }
  function updateGuards(dt) {
    const p = playerPos();
    const { village, dist: dMin } = nearestVillage(p.x, p.z);
    const spotR = 70 * (state.stance === 'prone' ? 0.45 : state.stance === 'crouch' ? 0.7 : 1);
    if (!guardState.active && M.wanted > 0 && dMin < spotR) {
      guardState.active = true;
      const a = Math.atan2(p.x - village.x, p.z - village.z);
      guardState.pos = [0, 1].map(i => ({
        x: village.x + Math.sin(a + (i ? 0.5 : -0.5)) * 26,
        z: village.z + Math.cos(a + (i ? 0.5 : -0.5)) * 26,
      }));
      guards.forEach((g, i) => g.place(guardState.pos[i].x, guardState.pos[i].z, a));
      say('★ Village guards spot you and give chase — outrun them or clear your name at a sheriff post!', 5200);
    }
    if (!guardState.active) return;
    if (M.wanted <= 0 || dMin > 120) {
      guardState.active = false;
      guards.forEach(g => g.hide());
      if (M.wanted > 0) say('You shake the guards off beyond the village. Your wanted level remains.');
      return;
    }
    if (ui.isOpen()) return; // never tackle a player reading a panel
    guards.forEach((g, i) => {
      const d = g.moveToward(p.x, p.z, 7.6, dt); // slower than gallop/rover
      guardState.pos[i] = { x: g.x, z: g.z };
      if (d < 3.5 && guardState.active) caughtByGuards();
    });
  }
  function updateOutlaw(dt, mainDesc) {
    const chasing = mainDesc && mainDesc.mission.type === 'sheriff' && M.active && M.active.stage === 1;
    if (!chasing) { if (!staged) outlawFig.hide(); return; }
    const p = playerPos();
    const d = dist2(p.x, p.z, outlawPos.x, outlawPos.z);
    outlawFig.setName(mainDesc.mission.outlawName || 'Outlaw');
    if (d < 48 * (state.stance === 'prone' ? 0.4 : state.stance === 'crouch' ? 0.65 : 1) && !ui.isOpen()) {
      let dx = outlawPos.x - p.x, dz = outlawPos.z - p.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      const homeD = dist2(outlawPos.x, outlawPos.z, outlawPos.homeX, outlawPos.homeZ);
      if (homeD > 55) { // leash: curve back toward home ground
        const hx = (outlawPos.homeX - outlawPos.x) / (homeD || 1);
        const hz = (outlawPos.homeZ - outlawPos.z) / (homeD || 1);
        dx = dx * 0.35 + hx * 0.95;
        dz = dz * 0.35 + hz * 0.95;
        const l2 = Math.hypot(dx, dz) || 1;
        dx /= l2; dz /= l2;
      }
      const speed = 7.0; // slightly slower than a run; a horse settles it
      outlawPos.x = clamp(outlawPos.x + dx * speed * dt, -1100, 1100);
      outlawPos.z = clamp(outlawPos.z + dz * speed * dt, -1100, 1100);
      outlawFig.place(outlawPos.x, outlawPos.z, Math.atan2(dx, dz));
      outlawFig.pose(speed, dt);
    } else {
      outlawFig.place(outlawPos.x, outlawPos.z,
        Math.atan2(outlawPos.x - p.x, outlawPos.z - p.z));
      outlawFig.pose(0, dt);
    }
  }
  function updateFollower(dt, mainDesc, sideDesc) {
    const p = playerPos();
    const follow = mainDesc && mainDesc.follow ? mainDesc : null;
    const waiting = !follow && ((mainDesc && mainDesc.waiting) ? mainDesc
      : (sideDesc && sideDesc.waiting) ? sideDesc : null);
    if (follow) {
      const captured = follow.follow === 'outlaw';
      follower.setName(follow.followName || 'Companion');
      if (follower.role !== follow.follow) {
        follower.role = follow.follow;
        follower.torso.material = std(captured ? 0x6e2434 : 0x2e7f86, 0.9);
      }
      if (!follower.group.visible || dist2(follower.x, follower.z, p.x, p.z) > 60) {
        follower.place(p.x - Math.sin(state.heading || 0) * 2.4,
                       p.z - Math.cos(state.heading || 0) * 2.4, state.heading || 0);
      }
      const back = 2.3, side = captured ? -1.1 : 1.1;
      const h = state.heading || 0;
      const tx = p.x - Math.sin(h) * back + Math.cos(h) * side;
      const tz = p.z - Math.cos(h) * back - Math.sin(h) * side;
      const d = dist2(follower.x, follower.z, tx, tz);
      const speed = d < 2.6 ? 0 : clamp(d * 1.15, 2.5, 13.5); // matches gallop-ish pace
      follower.moveToward(tx, tz, speed, dt, captured);
    } else if (waiting) {
      follower.setName(waiting.waitingName || 'Traveller');
      if (follower.role !== 'waiting') {
        follower.role = 'waiting';
        follower.torso.material = std(0x2e7f86, 0.9);
      }
      follower.place(waiting.waiting.x, waiting.waiting.z,
        Math.atan2(p.x - waiting.waiting.x, p.z - waiting.waiting.z));
      follower.pose(0, dt);
    } else if (!staged) {
      follower.hide();
      follower.role = '';
    }
  }

  function savingsGoalHtml() {
    const ladder = [['amberfield', 'Amberfield Cottage', 2500], ['riverlight', 'Riverlight Teak House', 7500],
      ['buffalo', 'Buffalo Bend Ranch House', 18000], ['pinewatch', 'Pinewatch Lodge Estate', 85000]];
    const owned = (store.safehouses && store.safehouses.owned) || {};
    const next = ladder.find(([id]) => !owned[id]);
    const sol = Math.round(state.sol || 0);
    if (!next) return `Savings goal: every house owned · ${sol} SOL in hand`;
    const pct = Math.min(100, Math.floor(sol / next[2] * 100));
    return `Savings goal: ${next[1]} ${next[2]} SOL — you have ${sol} (${pct}%)`;
  }
  let milestoneT = 0;
  function checkMilestones(dt) {
    if (ctx.shot) return; // never toast over approval screenshots
    milestoneT -= dt;
    if (milestoneT > 0) return;
    milestoneT = 4;
    if (!Array.isArray(M.milestones)) M.milestones = [];
    for (const t of [100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000]) {
      if ((state.sol || 0) >= t && !M.milestones.includes(t)) {
        M.milestones.push(t);
        say(`★ Savings milestone: ${t} SOL in hand. Small steps, big valley — the next house, pack or heirloom is closer.`, 5200);
        save();
      }
    }
  }
  function step(dtRaw, elapsed) {
    checkMilestones(Math.min(dtRaw || 0, 0.1));
    const dt = clamp(Number(dtRaw) || 0, 0, 0.1);
    elapsedTotal += dt;
    mainMarker.tick(elapsedTotal);
    sideMarker.tick(elapsedTotal + 1.7);
    if (staged || ephemeral) return; // screenshot staging owns figures/objective
    const mainDesc = mainDescriptor();
    const sideDesc = sideDescriptor();
    if (mainDesc) mainMarker.place(mainDesc.point); else mainMarker.hide();
    if (sideDesc) sideMarker.place(sideDesc.point); else sideMarker.hide();
    updateOutlaw(dt, mainDesc);
    updateFollower(dt, mainDesc, sideDesc);
    updateGuards(dt);
    if (M.active) {
      M.active.elapsed = (M.active.elapsed || 0) + dt;
      if (mainDesc && mainDesc.mission.type === 'race' &&
          Math.floor(M.active.elapsed) % 5 === 0 &&
          Math.floor(M.active.elapsed - dt) % 5 !== 0) save(); // keep race clock honest
    }
    checkTimer += dt;
    if (checkTimer >= 0.15) {
      checkTimer = 0;
      const p = playerPos();
      if (mainDesc && mainDesc.autoRadius &&
          dist2(p.x, p.z, mainDesc.point.x, mainDesc.point.z) <= mainDesc.autoRadius) {
        mainDesc.onArrive();
      } else if (sideDesc && sideDesc.autoRadius &&
          dist2(p.x, p.z, sideDesc.point.x, sideDesc.point.z) <= sideDesc.autoRadius) {
        sideDesc.onArrive();
      }
    }
    objectiveTimer += dt;
    if (objectiveTimer >= 1) {
      objectiveTimer = 0;
      refreshObjective(false);
    }
  }

  function interact() {
    if (ui.isOpen() || staged) return null;
    const p = playerPos();
    const candidates = [];
    const mainDesc = mainDescriptor();
    if (mainDesc && mainDesc.interactLabel) {
      const d = dist2(p.x, p.z, mainDesc.point.x, mainDesc.point.z);
      if (d <= (mainDesc.interactRadius || 6)) {
        candidates.push({ label: mainDesc.interactLabel, action: mainDesc.onInteract, dist: d * 0.95 });
      }
    }
    const sideDesc = sideDescriptor();
    if (sideDesc && sideDesc.interactLabel) {
      // Side-deliver board points sit a few metres off the courier board so
      // the two E prompts do not sit exactly on top of each other.
      let point = sideDesc.point;
      if (sideDesc.side.type === 'deliver') {
        const v = villageById(sideDesc.side.village) || VILLAGES[0];
        const dx = v.x - point.x, dz = v.z - point.z, len = Math.hypot(dx, dz) || 1;
        point = { x: point.x + dx / len * 4, z: point.z + dz / len * 4 };
      }
      const d = dist2(p.x, p.z, point.x, point.z);
      if (d <= 6) candidates.push({ label: sideDesc.interactLabel, action: sideDesc.onInteract, dist: d });
    }
    for (const v of VILLAGES) {
      const d = dist2(p.x, p.z, v.post.x, v.post.z);
      if (d <= 5) {
        candidates.push({
          label: `Sheriff post — missions & wanted board (${v.name})`,
          action: () => openPanel(v.id), dist: d,
        });
      }
    }
    candidates.sort((a, b) => a.dist - b.dist);
    return candidates[0] || null;
  }

  function key(code) {
    if (code !== 'KeyN') return false;
    if (ui.isOpen()) ui.close();
    else openPanel(null);
    return true;
  }

  // Screenshot staging: gameplay framing only — no panels, no save writes,
  // no store mutation.
  function stage(name) {
    if (name === 'sheriff') {
      const m = missions.find(mm => mm.type === 'sheriff' &&
        villageForArc(mm.arc, mm).id === 'pinewatch') ||
        missions.find(mm => mm.type === 'sheriff');
      let o = (m && pt(m.outlaw)) || { x: 655, z: 588 };
      // Frame near Pinewatch even if that arc's outlaw roams far away.
      if (dist2(o.x, o.z, 620, 620) > 130) o = { x: 655, z: 588 };
      const px = o.x - 6.2, pz = o.z - 5.2;
      const heading = Math.atan2(o.x - px, o.z - pz);
      staged = true;
      outlawFig.setName((m && m.outlawName) || 'Outlaw');
      outlawFig.place(o.x, o.z, heading); // fleeing away from the player
      outlawFig.phase = 1.15;
      outlawFig.pose(7, 0.001);
      mainMarker.place(o);
      sideMarker.hide();
      follower.hide();
      guards.forEach(g => g.hide());
      if (ctx.teleport) ctx.teleport(px, pz, heading);
      return { pos: [px, pz], heading, camYaw: heading + Math.PI, camPitch: 0.3,
        camDist: 11.5, objective: 'Lasso the outlaw — non-lethal capture for the sheriff' };
    }
    if (name === 'rescue') {
      const px = 578, pz = 648; // forest edge south-west of Pinewatch
      const heading = Math.atan2(620 - px, 620 - pz);
      staged = true;
      follower.setName('Lost courier');
      follower.role = 'waiting';
      follower.torso.material = std(0x2e7f86, 0.9);
      const fx = px + Math.cos(heading) * 2.5 - Math.sin(heading) * 0.6;
      const fz = pz - Math.sin(heading) * 2.5 - Math.cos(heading) * 0.6;
      follower.place(fx, fz, heading);
      follower.phase = 0.7;
      follower.pose(3.2, 0.001);
      mainMarker.place(villageById('pinewatch') ? villageById('pinewatch').post : { x: 620, z: 641 });
      sideMarker.hide();
      outlawFig.hide();
      guards.forEach(g => g.hide());
      if (ctx.teleport) ctx.teleport(px, pz, heading);
      return { pos: [px, pz], heading, camYaw: heading + Math.PI, camPitch: 0.3,
        camDist: 12, objective: 'Escort the lost courier home' };
    }
    return null;
  }

  const debug = {
    progress: () => [doneCount(), missions.length],
    active: () => {
      if (!M.active) return null;
      const m = byId.get(String(M.active.id));
      return m ? { id: String(m.id), title: m.title, type: m.type, stage: M.active.stage } : null;
    },
    sideActive: () => M.sideActive
      ? { title: M.sideActive.title, type: M.sideActive.type, stage: M.sideActive.stage } : null,
    wanted: () => M.wanted,
    rep: () => M.rep,
    catalogSize: missions.length,
    templateCount: templates.length,
    villages: () => VILLAGES.map(v => ({ id: v.id, name: v.name, post: [v.post.x, v.post.z] })),
    offers: () => sideOffers().map(o => ({ key: o.key, title: o.title, type: o.type, village: o.village })),
    // Test hook: accept any not-done mission, bypassing arc chaining and the
    // sheriff wanted-lock (still one active main at a time).
    accept: id => acceptMain(byId.get(String(id)), { debug: true }),
    debugFinish: () => {
      if (M.active) {
        const m = byId.get(String(M.active.id));
        if (m) { completeMain(m); return true; }
      }
      if (M.sideActive) { completeSide(); return true; }
      return false;
    },
    openPanel: villageId => openPanel(villageId || null),
    state: () => ({ done: doneCount(), total: missions.length, wanted: M.wanted,
      rep: M.rep, activeId: M.active ? String(M.active.id) : null,
      sideTitle: M.sideActive ? M.sideActive.title : null, sideCompleted: M.sideCompleted }),
  };

  refreshObjective(true);
  return { group, step, interact, key, moveOverride: () => false, stage, debug };
}
