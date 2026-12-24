// SOLSTICE MERIDIAN — Meridian Vale tavern bar games (original code).
// Clean-path locked design: fictional BAR TOKENS only. No SOL wagering, no
// real money, no buying tokens, no cash-out. Prizes are clothing and goods.
// Daily token-earning cap keeps courier/hunting/fishing the real income.
import * as THREE from '../vendor/three.module.min.js';
import { std } from './meshFactory.js';
import { heightAt } from './worldHeightfield.js';

const POKER_POS = { x: 190, z: 30 };
const DICE_POS = { x: 176, z: 28 };
const DAILY_CAP = 120;
const POKER_ANTE = 5;
const DICE_ANTE = 3;
const STARTER_TOKENS = 50;
const BARTENDER_TOKENS = 20;

const REGULARS = [
  {
    id: 'marla', name: 'Marla "Deadeye" Voss', role: 'ex-courier, calm as still water',
    coat: 0x7a2e35, hat: 0x2e2226, skin: 0xc98d64, hair: 0x241a16,
    lines: [
      'Marla taps a token twice. "Roads taught me patience, courier. Cards too."',
      '"I once outran a dust storm with a wedding cake. A pair of queens does not scare me."',
      'Marla studies you over her cards. "You deliver packages. I deliver verdicts."',
    ],
    winLine: 'Marla nods once. "Clean hand. The road respects that."',
    loseLine: 'Marla gathers the tokens. "Walk it off. The valley is big."',
  },
  {
    id: 'tam', name: 'Old Tam Brindle', role: 'storyteller, bluffs with jokes',
    coat: 0x3f5a3a, hat: 0x8a6b3f, skin: 0xd9a877, hair: 0xb8b0a4,
    lines: [
      'Tam hums an old trail song, grinning at nothing in particular.',
      '"Did I tell you about the crocodile that owed me money? August, friend. August."',
      'Tam winks. "My cards are terrible. That is exactly what a winner would say."',
    ],
    winLine: 'Tam laughs into his beard. "Beaten fair! That goes in the story, courier."',
    loseLine: 'Tam bows from his stool. "The tokens visit me. They always visit."',
  },
  {
    id: 'june', name: 'Sister June Park', role: 'former heliostat engineer, precise',
    coat: 0x2e4a6b, hat: 0xd8cfb8, skin: 0xe3b48f, hair: 0x191512,
    lines: [
      'June straightens her cards into a perfect fan. "Probability is a lantern, not a leash."',
      '"The heliostat array hums at dawn. So do I, when the draw is kind."',
      'June counts tokens by touch. "Evening tournament. Three rounds. Bring your nerve."',
    ],
    winLine: 'June inclines her head. "Well calculated. Or well blessed. Either way — yours."',
    loseLine: 'June stacks the tokens in a neat column. "Variance, courier. Come back at dusk."',
  },
];

const RUMOURS = [
  'Overheard: "The legends of this valley are real. Rare things walk it — watch the dates, the weather, and your partners."',
  'Overheard: "Something silent hovers over the highest peak in December. Goats scatter first. Then the compass spins."',
  'Overheard: "Wood-knocks in the deep pines, October fog. The ranger pays for trail-camera photos — blurred ones, mind."',
  'Overheard: "August river rises, and the swamp goes quiet. Two old giants, never the same night. Dogs refuse to enter."',
  'Courier tip: "Amberfield pays best for crops and feed. Riverlight wants fish still cold from the water."',
  'Courier tip: "Buffalo Bend tips well for saddle work. Pinewatch hides fetch a premium after wolf season."',
  'Overheard: "Seven Sun Stones glint at their own hours. At solar noon on the solstice, the beams point somewhere sealed."',
  'Overheard: "A white stag walks the solstice dawn fog. Follow it, never shoot it. That is the whole rule."',
];

const SHELF = [
  { id: 'stew', name: 'Trail Stew (hot meal)', price: 8, desc: 'Restores 35 health at the bar.' },
  { id: 'treats', name: 'Partner Treats x3', price: 10, desc: 'For horse, dog and eagle. Stored in your goods.' },
  { id: 'decor', name: 'Lantern String (tavern decor)', price: 40, desc: 'Hang a second string of lanterns over the tables. One-time.' },
  { id: 'tavern-dice-boots', name: 'Dice Boots', price: 120, desc: 'Clothing prize. Also free after 5 dice-duel wins.', clothing: true },
  { id: 'tavern-ace-hat', name: 'Ace Hat', price: 150, desc: 'Clothing prize. Also the evening-tournament trophy.', clothing: true },
  { id: 'tavern-royal-jacket', name: 'Royal Jacket', price: 300, desc: 'Clothing prize. Tournament champions earn it after the Ace Hat.', clothing: true },
];

// ---------- pure card logic (exported via debug.evaluate for QA) ----------
const SUITS = ['♠', '♥', '♦', '♣'];
const RANK_LABEL = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const rankLabel = (r) => RANK_LABEL[r] || String(r);

function parseCard(c) {
  if (c && typeof c === 'object') {
    const r = c.r ?? c.rank, s = c.s ?? c.suit ?? 0;
    return { r: typeof r === 'string' ? parseRank(r) : r, s: typeof s === 'string' ? parseSuit(s) : s };
  }
  const str = String(c).trim().toUpperCase();
  const suitCh = str.slice(-1), rankCh = str.slice(0, -1);
  return { r: parseRank(rankCh), s: parseSuit(suitCh) };
}
function parseRank(x) {
  const m = { A: 14, K: 13, Q: 12, J: 11, T: 10 };
  return m[x] ?? parseInt(x, 10);
}
function parseSuit(x) {
  const m = { S: 0, '♠': 0, H: 1, '♥': 1, D: 2, '♦': 2, C: 3, '♣': 3 };
  return m[x] ?? 0;
}

const CAT_NAMES = ['High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight',
  'Flush', 'Full House', 'Four of a Kind', 'Straight Flush'];

export function evaluateHand(cards) {
  const hand = cards.map(parseCard);
  const ranks = hand.map((c) => c.r).sort((a, b) => b - a);
  const flush = hand.every((c) => c.s === hand[0].s);
  const uniq = [...new Set(ranks)];
  let straightTop = 0;
  if (uniq.length === 5) {
    if (uniq[0] - uniq[4] === 4) straightTop = uniq[0];
    else if (uniq.join(',') === '14,5,4,3,2') straightTop = 5; // wheel
  }
  const counts = {};
  for (const r of ranks) counts[r] = (counts[r] || 0) + 1;
  // groups sorted by count desc, then rank desc — standard tiebreak order
  const groups = Object.entries(counts)
    .map(([r, n]) => ({ r: +r, n }))
    .sort((a, b) => b.n - a.n || b.r - a.r);
  const kickers = groups.map((g) => g.r);
  let cat, score;
  if (straightTop && flush) { cat = 8; score = [straightTop]; }
  else if (groups[0].n === 4) { cat = 7; score = kickers; }
  else if (groups[0].n === 3 && groups[1].n === 2) { cat = 6; score = kickers; }
  else if (flush) { cat = 5; score = ranks; }
  else if (straightTop) { cat = 4; score = [straightTop]; }
  else if (groups[0].n === 3) { cat = 3; score = kickers; }
  else if (groups[0].n === 2 && groups[1].n === 2) { cat = 2; score = kickers; }
  else if (groups[0].n === 2) { cat = 1; score = kickers; }
  else { cat = 0; score = ranks; }
  const name = cat === 8 && straightTop === 14 ? 'Royal Flush' : CAT_NAMES[cat];
  const detail = cat === 1 || cat === 3 || cat === 7 ? `${name} of ${rankLabel(groups[0].r)}s`
    : cat === 6 ? `${name}, ${rankLabel(groups[0].r)}s over ${rankLabel(groups[1].r)}s`
    : cat === 2 ? `${name}, ${rankLabel(groups[0].r)}s and ${rankLabel(groups[1].r)}s`
    : cat === 8 && straightTop === 14 ? 'Royal Flush'
    : (cat === 4 || cat === 8) ? `${name} to the ${rankLabel(straightTop)}`
    : `${name}, ${rankLabel(ranks[0])} high`;
  return { cat, name, detail, score };
}
function compareEval(a, b) {
  if (a.cat !== b.cat) return a.cat - b.cat;
  for (let i = 0; i < Math.max(a.score.length, b.score.length); i++) {
    const d = (a.score[i] || 0) - (b.score[i] || 0);
    if (d) return d;
  }
  return 0;
}
function freshDeck() {
  const deck = [];
  for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) deck.push({ r, s });
  for (let i = deck.length - 1; i > 0; i--) { // Fisher-Yates, fair shuffle
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
// NPC draw heuristic: keep made hands, chase 4-flush / open draws, else keep high cards.
function npcKeep(hand) {
  const counts = {};
  for (const c of hand) counts[c.r] = (counts[c.r] || 0) + 1;
  const paired = hand.map((c) => counts[c.r] >= 2);
  if (paired.some(Boolean)) return paired;
  const suitCounts = [0, 0, 0, 0];
  for (const c of hand) suitCounts[c.s]++;
  const flushSuit = suitCounts.findIndex((n) => n === 4);
  if (flushSuit >= 0) return hand.map((c) => c.s === flushSuit);
  const sorted = [...hand].sort((a, b) => b.r - a.r);
  const keepRanks = new Set(sorted.filter((c) => c.r >= 11).slice(0, 2).map((c) => c.r));
  if (!keepRanks.size) keepRanks.add(sorted[0].r);
  let kept = 0;
  return hand.map((c) => keepRanks.has(c.r) && kept++ < 2);
}
function rollDie(rng = Math.random) { return 1 + Math.floor(rng() * 6); }
function seededRng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}

// ---------- module ----------
export function createTavernGames(ctx) {
  const store = ctx.store || (ctx.store = {});
  if (!store.tavern || typeof store.tavern !== 'object') store.tavern = {};
  const T = store.tavern;
  const num = (v, d) => (Number.isFinite(v) ? Math.max(0, Math.floor(v)) : d);
  T.tokens = num(T.tokens, STARTER_TOKENS);
  T.earnedToday = num(T.earnedToday, 0);
  T.lastDay = typeof T.lastDay === 'string' ? T.lastDay : '';
  if (!T.wins || typeof T.wins !== 'object') T.wins = { poker: num(T.wins, 0), dice: 0 };
  T.wins.poker = num(T.wins.poker, 0);
  T.wins.dice = num(T.wins.dice, 0);
  if (!Array.isArray(T.prizesClaimed)) T.prizesClaimed = [];
  T.prizesClaimed = T.prizesClaimed.filter((x) => typeof x === 'string');
  T.bartenderDay = typeof T.bartenderDay === 'string' ? T.bartenderDay : '';
  T.rumourIdx = num(T.rumourIdx, 0);
  T.decor = !!T.decor;
  if (!store.goods || typeof store.goods !== 'object') store.goods = {};
  store.goods.treats = num(store.goods.treats, 0);

  const dayKey = () => {
    const c = ctx.calendar || {};
    return `${c.year ?? 1}-${c.month ?? 1}-${c.day ?? 1}`;
  };
  function rollDay() {
    const k = dayKey();
    if (T.lastDay !== k) {
      if (T.lastDay !== '') T.earnedToday = 0; // new calendar day resets the cap
      T.lastDay = k;
    }
  }
  rollDay();
  const save = () => { try { ctx.save?.(); } catch { /* host owns persistence */ } };
  // Award winnings under the daily cap; returns how many were actually given.
  function award(n) {
    rollDay();
    const give = Math.max(0, Math.min(n, DAILY_CAP - T.earnedToday));
    T.tokens += give; T.earnedToday += give;
    return give;
  }
  // Pot payout: your own ante always comes back; only winnings count to the cap.
  function payout(pot, ante) {
    const winnings = Math.max(0, pot - ante);
    const given = award(winnings);
    T.tokens += ante;
    return { total: ante + given, capped: winnings - given };
  }
  function claimClothing(id, label) {
    if (T.prizesClaimed.includes(id)) return false;
    T.prizesClaimed.push(id);
    try { ctx.grantClothing?.(id); } catch { /* wardrobe may load later; claim is recorded */ }
    ctx.say?.(`Prize claimed: ${label} — check your wardrobe.`, 4200);
    save();
    return true;
  }
  function nextRumour() { T.rumourIdx = (T.rumourIdx + 1) % RUMOURS.length; }

  // ----- game state -----
  let staged = false;
  let pokerTurn = 0, diceTurn = 1;
  let tab = 'poker';
  const P = { phase: 'idle', npc: REGULARS[0], deck: [], player: [], npcHand: [],
    hold: [false, false, false, false, false], pot: 0, message: '', tourney: null };
  const D = { phase: 'idle', npc: REGULARS[1], round: 1, pWins: 0, nWins: 0,
    pDice: [0, 0], nDice: [0, 0], rerolled: false, pot: 0, message: '', lastRound: '' };

  function startPokerHand(npc) {
    if (T.tokens < POKER_ANTE) { P.message = 'Not enough tokens for the ante. Ask the bartender.'; return false; }
    T.tokens -= POKER_ANTE;
    P.npc = npc; P.deck = freshDeck();
    P.player = P.deck.splice(0, 5);
    P.npcHand = P.deck.splice(0, 5);
    P.hold = [false, false, false, false, false];
    P.pot = POKER_ANTE * 2;
    P.phase = 'draw';
    P.message = npc.lines[Math.floor(Math.random() * npc.lines.length)];
    save();
    return true;
  }
  function resolvePoker() {
    const keep = npcKeep(P.npcHand);
    P.npcHand = P.npcHand.map((c, i) => (keep[i] ? c : P.deck.pop()));
    P.player = P.player.map((c, i) => (P.hold[i] ? c : P.deck.pop()));
    const pe = evaluateHand(P.player), ne = evaluateHand(P.npcHand);
    const cmp = compareEval(pe, ne);
    P.phase = 'showdown';
    P.pe = pe; P.ne = ne;
    let result;
    if (cmp > 0) {
      const pay = payout(P.pot, POKER_ANTE);
      T.wins.poker++;
      result = `You win ${pay.total} tokens${pay.capped ? ` (${pay.capped} held by the daily cap)` : ''}. ${P.npc.winLine}`;
    } else if (cmp < 0) {
      result = `${P.npc.name.split(' ')[0]} takes the pot. ${P.npc.loseLine}`;
    } else {
      T.tokens += POKER_ANTE;
      result = 'Dead tie — antes returned. The table approves of the drama.';
    }
    if (P.tourney) {
      if (cmp > 0) P.tourney.wins++; else if (cmp < 0) P.tourney.losses++;
      if (P.tourney.round >= 3) result += ' ' + finishTourney();
      else result += ` Tournament: round ${P.tourney.round} of 3 done (${P.tourney.wins}W–${P.tourney.losses}L).`;
    }
    P.message = result;
    nextRumour();
    save();
  }
  function finishTourney() {
    const t = P.tourney; P.tourney = null;
    if (t.wins >= 2) {
      const bonus = award(30);
      ctx.gainXp?.(15);
      let prize = '';
      if (!T.prizesClaimed.includes('tavern-ace-hat')) { claimClothing('tavern-ace-hat', 'Ace Hat'); prize = ' The Ace Hat is yours.'; }
      else if (!T.prizesClaimed.includes('tavern-royal-jacket')) { claimClothing('tavern-royal-jacket', 'Royal Jacket'); prize = ' The Royal Jacket is yours.'; }
      ctx.say?.('Evening tournament champion of Meridian Vale!', 4200);
      return `TOURNAMENT CHAMPION (${t.wins}W–${t.losses}L)! Bonus ${bonus} tokens.${prize}`;
    }
    return `Tournament over (${t.wins}W–${t.losses}L). The regulars keep the trophy tonight — dusk comes again tomorrow.`;
  }
  function startTourney() {
    const hour = ctx.calendar?.hour ?? 12;
    if (hour < 17 && !staged) { P.message = 'The evening tournament starts at 17:00. Come back at dusk.'; return; }
    if (T.tokens < POKER_ANTE) { P.message = 'You need 5 tokens to enter the tournament.'; return; }
    P.tourney = { round: 1, wins: 0, losses: 0 };
    if (!startPokerHand(REGULARS[0])) P.tourney = null;
    else P.message = `Evening tournament, round 1 of 3 vs ${REGULARS[0].name}. Win 2 rounds for the trophy. ` + P.message;
  }
  function nextTourneyRound() {
    if (!P.tourney) return;
    P.tourney.round++;
    const npc = REGULARS[P.tourney.round - 1];
    if (!startPokerHand(npc)) {
      P.message = 'Out of tokens mid-tournament — the regulars buy you a stew and call it honourable defeat.';
      P.tourney = null; P.phase = 'idle';
    } else {
      P.message = `Tournament round ${P.tourney.round} of 3 vs ${npc.name}. ` + P.message;
    }
  }

  function startDiceMatch() {
    if (T.tokens < DICE_ANTE) { D.message = 'Not enough tokens for the ante. Ask the bartender.'; return; }
    T.tokens -= DICE_ANTE;
    D.npc = REGULARS[diceTurn++ % REGULARS.length];
    D.round = 1; D.pWins = 0; D.nWins = 0; D.pot = DICE_ANTE * 2;
    D.lastRound = '';
    D.message = `${D.npc.name} shakes the cup. "Best of three rounds. One reroll each round — choose well."`;
    rollDiceRound();
    save();
  }
  function rollDiceRound() {
    D.pDice = [rollDie(), rollDie()];
    D.nDice = [rollDie(), rollDie()];
    D.rerolled = false;
    D.phase = 'rolled';
  }
  function confirmDiceRound() {
    const p = D.pDice[0] + D.pDice[1], n = D.nDice[0] + D.nDice[1];
    const first = D.npc.name.split(' ')[0];
    if (p === n) {
      D.lastRound = `Round ${D.round}: ${p} vs ${n} — tie, roll again.`;
      rollDiceRound();
      return;
    }
    if (p > n) { D.pWins++; D.lastRound = `Round ${D.round}: you ${p} beats ${first} ${n}.`; }
    else { D.nWins++; D.lastRound = `Round ${D.round}: ${first} ${n} beats your ${p}.`; }
    if (D.pWins >= 2 || D.nWins >= 2) {
      D.phase = 'done';
      if (D.pWins >= 2) {
        const pay = payout(D.pot, DICE_ANTE);
        T.wins.dice++;
        D.message = `Match won ${D.pWins}–${D.nWins}! +${pay.total} tokens${pay.capped ? ` (${pay.capped} held by the daily cap)` : ''}. Dice wins: ${T.wins.dice}/5 toward the Dice Boots.`;
        if (T.wins.dice >= 5) claimClothing('tavern-dice-boots', 'Dice Boots');
      } else {
        D.message = `${first} wins the match ${D.nWins}–${D.pWins}. "The cup remembers, courier. So will you."`;
      }
      nextRumour();
    } else {
      D.round++;
      rollDiceRound();
      D.message = `Score ${D.pWins}–${D.nWins}. Round ${D.round} — reroll one die if the cup was unkind.`;
    }
    save();
  }

  // ----- panel UI -----
  let panelRoot = null, closeFn = null, panelOpen = false;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const btn = (act, label, disabled = false, extra = '') =>
    `<button data-act="${act}" ${extra} ${disabled ? 'disabled' : ''} style="padding:8px 14px;margin:3px;border-radius:8px;border:1px solid #a97c3f;background:${disabled ? '#4a4238' : '#6b4a1f'};color:${disabled ? '#9a8f7d' : '#ffe9bd'};font:600 14px Georgia,serif;cursor:${disabled ? 'default' : 'pointer'}">${label}</button>`;
  function cardHtml(c, i, clickable) {
    const red = c.s === 1 || c.s === 2;
    const held = clickable && P.hold[i];
    return `<button data-act="card" data-i="${i}" ${clickable ? '' : 'disabled'} title="${clickable ? 'Click to hold / discard' : ''}"
      style="width:56px;height:80px;margin:3px;border-radius:8px;border:2px solid ${held ? '#ffd166' : '#cbb98f'};background:${held ? '#fff3cf' : '#fdf8ec'};color:${red ? '#b3232a' : '#22252e'};cursor:${clickable ? 'pointer' : 'default'};vertical-align:top;padding:4px">
      <div style="font:700 17px Georgia,serif;text-align:left;line-height:1">${rankLabel(c.r)}${SUITS[c.s]}</div>
      <div style="font-size:30px;line-height:1.25">${SUITS[c.s]}</div>
      <div style="font:700 10px Georgia,serif;letter-spacing:1px;color:${held ? '#8a5a00' : '#b8ab8d'}">${held ? 'HOLD' : (clickable ? 'discard' : '')}</div></button>`;
  }
  const DIE_FACES = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  function dieHtml(v, i, clickable) {
    return `<button data-act="die" data-i="${i}" ${clickable ? '' : 'disabled'} title="${clickable ? 'Reroll this die (once per round)' : ''}"
      style="width:64px;height:64px;margin:3px;border-radius:12px;border:2px solid ${clickable ? '#ffd166' : '#cbb98f'};background:#fdf8ec;color:#22252e;font-size:46px;line-height:1;cursor:${clickable ? 'pointer' : 'default'}">${DIE_FACES[v] || '?'}</button>`;
  }
  function headerHtml() {
    rollDay();
    const hour = ctx.calendar?.hour ?? 12;
    const refillReady = T.bartenderDay !== dayKey() && T.earnedToday < DAILY_CAP;
    return `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
      <div style="font:700 16px Georgia,serif;color:#ffe9bd">🪙 ${T.tokens} bar tokens
        <span style="font:400 12px Georgia,serif;color:#d8c49a">• earned today ${T.earnedToday}/${DAILY_CAP} (daily cap) • ${String(hour).padStart(2, '0')}:${String(ctx.calendar?.minute ?? 0).padStart(2, '0')}</span></div>
      <div>${btn('tab-poker', '🂡 Poker')}${btn('tab-dice', '🎲 Dice')}${btn('tab-shelf', '🏆 Prize Shelf')}${btn('close', '✕ Leave table')}</div></div>
      <div style="font:italic 12px Georgia,serif;color:#cbb98f;margin:2px 0 8px">Bar tokens only — no SOL wagering, no real money, no cash-out. Prizes are clothing &amp; goods.</div>
      ${T.tokens < POKER_ANTE ? `<div style="background:#3a2c18;border:1px solid #a97c3f;border-radius:8px;padding:7px 10px;margin-bottom:8px;font:14px Georgia,serif;color:#ffe9bd">
        The bartender slides a token cup your way. ${btn('bartender', `Ask bartender for daily tokens (+${BARTENDER_TOKENS})`, !refillReady)}
        ${refillReady ? '' : '<span style="color:#d8c49a">Already claimed today, or daily cap reached — earn tokens on the road, courier.</span>'}</div>` : ''}`;
  }
  function pokerHtml() {
    const hour = ctx.calendar?.hour ?? 12;
    const tourneyOpen = hour >= 17 || staged;
    let body = '';
    if (P.phase === 'idle') {
      const next = REGULARS[pokerTurn % REGULARS.length];
      body = `<p style="font:15px Georgia,serif;color:#f3e5c3">Five-card draw vs <b>${esc(next.name)}</b> — ${esc(next.role)}.
        Ante ${POKER_ANTE} tokens each, pot ${POKER_ANTE * 2}. Click cards to hold, draw once, best hand wins. Hands are shown openly at showdown.</p>
        ${btn('deal', `Deal vs ${esc(next.name.split(' ')[0])} (ante ${POKER_ANTE})`, T.tokens < POKER_ANTE)}
        ${btn('tourney', tourneyOpen ? '🌙 Evening Tournament — 3 rounds, trophy clothing' : '🌙 Evening Tournament (opens 17:00)', !tourneyOpen || T.tokens < POKER_ANTE)}
        <p style="font:13px Georgia,serif;color:#d8c49a">Tournament: one round against each regular; win 2 of 3 for bonus tokens and the Ace Hat (then the Royal Jacket). Poker wins so far: ${T.wins.poker}.</p>`;
    } else if (P.phase === 'draw') {
      body = `<p style="font:15px Georgia,serif;color:#f3e5c3"><b>${esc(P.npc.name)}</b> — ${esc(P.npc.role)} • Pot: <b>${P.pot} tokens</b>${P.tourney ? ` • Tournament round ${P.tourney.round}/3 (${P.tourney.wins}W–${P.tourney.losses}L)` : ''}</p>
        <div style="font:italic 14px Georgia,serif;color:#ffd9a0;margin:4px 0">${esc(P.message)}</div>
        <div style="font:13px Georgia,serif;color:#d8c49a">${esc(P.npc.name.split(' ')[0])}'s hand: 🂠 🂠 🂠 🂠 🂠 (draws after you)</div>
        <div>${P.player.map((c, i) => cardHtml(c, i, true)).join('')}</div>
        <div style="font:13px Georgia,serif;color:#d8c49a">Your hand so far: <b style="color:#ffe9bd">${esc(evaluateHand(P.player).detail)}</b> — click cards to HOLD, the rest are replaced.</div>
        ${btn('draw', `Draw ${P.hold.filter((h) => !h).length} card(s) & showdown`)}${btn('holdall', 'Hold all five')}`;
    } else { // showdown
      body = `<p style="font:15px Georgia,serif;color:#f3e5c3"><b>${esc(P.npc.name)}</b> shows: <b style="color:#ffb3a0">${esc(P.ne.detail)}</b></p>
        <div>${P.npcHand.map((c, i) => cardHtml(c, i, false)).join('')}</div>
        <p style="font:15px Georgia,serif;color:#f3e5c3">You show: <b style="color:#b7e4a8">${esc(P.pe.detail)}</b></p>
        <div>${P.player.map((c, i) => cardHtml(c, i, false)).join('')}</div>
        <div style="font:600 15px Georgia,serif;color:#ffe9bd;margin:6px 0">${esc(P.message)}</div>
        ${P.tourney
          ? btn('tourney-next', `Next tournament round vs ${esc(REGULARS[P.tourney.round].name.split(' ')[0])} (ante ${POKER_ANTE})`, T.tokens < POKER_ANTE)
          : btn('deal', `Deal again vs ${esc(REGULARS[pokerTurn % REGULARS.length].name.split(' ')[0])} (ante ${POKER_ANTE})`, T.tokens < POKER_ANTE) +
            btn('tourney', tourneyOpen ? '🌙 Evening Tournament' : '🌙 Tournament opens 17:00', !tourneyOpen || T.tokens < POKER_ANTE)}`;
    }
    return body;
  }
  function diceHtml() {
    let body = '';
    if (D.phase === 'idle') {
      body = `<p style="font:15px Georgia,serif;color:#f3e5c3">Dice duel vs the regulars: best of 3 rounds, two dice each, higher total takes the round.
        Once per round you may <b>reroll one of your dice</b> — that decision is the game. Ante ${DICE_ANTE} tokens each, pot ${DICE_ANTE * 2}.</p>
        ${btn('dice-start', `Start duel (ante ${DICE_ANTE})`, T.tokens < DICE_ANTE)}
        <p style="font:13px Georgia,serif;color:#d8c49a">Dice wins: ${T.wins.dice}/5 toward the Dice Boots clothing prize.</p>`;
    } else {
      const canReroll = D.phase === 'rolled' && !D.rerolled;
      const pSum = D.pDice[0] + D.pDice[1], nSum = D.nDice[0] + D.nDice[1];
      body = `<p style="font:15px Georgia,serif;color:#f3e5c3"><b>${esc(D.npc.name)}</b> • Round ${D.round} • Score <b>${D.pWins}–${D.nWins}</b> • Pot ${D.pot} tokens</p>
        ${D.lastRound ? `<div style="font:italic 14px Georgia,serif;color:#ffd9a0">${esc(D.lastRound)}</div>` : ''}
        <div style="font:13px Georgia,serif;color:#d8c49a">${esc(D.npc.name.split(' ')[0])} rolled <b style="color:#ffb3a0">${nSum}</b>:</div>
        <div>${D.nDice.map((v, i) => dieHtml(v, i, false)).join('')}</div>
        <div style="font:13px Georgia,serif;color:#d8c49a">You rolled <b style="color:#b7e4a8">${pSum}</b>${canReroll ? ' — click one die to reroll it (once this round), or keep both:' : ':'}</div>
        <div>${D.pDice.map((v, i) => dieHtml(v, i, canReroll)).join('')}</div>
        <div style="font:600 15px Georgia,serif;color:#ffe9bd;margin:6px 0">${esc(D.message)}</div>
        ${D.phase === 'rolled' ? btn('dice-confirm', D.rerolled ? 'Confirm round' : 'Keep both dice — confirm round') : ''}
        ${D.phase === 'done' ? btn('dice-start', `New duel (ante ${DICE_ANTE})`, T.tokens < DICE_ANTE) : ''}`;
    }
    return body;
  }
  function shelfHtml() {
    const rows = SHELF.map((item) => {
      const owned = item.clothing ? T.prizesClaimed.includes(item.id)
        : item.id === 'decor' ? T.decor : false;
      const afford = T.tokens >= item.price;
      return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;border-bottom:1px solid #5a4630;padding:7px 2px">
        <div style="font:14px Georgia,serif;color:#f3e5c3"><b>${esc(item.name)}</b> — ${item.price} tokens<br>
        <span style="color:#d8c49a;font-size:13px">${esc(item.desc)}${owned ? ' <b style="color:#b7e4a8">Owned.</b>' : ''}</span></div>
        ${btn('buy', owned ? 'Owned' : `Exchange ${item.price}`, owned || !afford, `data-id="${item.id}"`)}</div>`;
    }).join('');
    return `<p style="font:15px Georgia,serif;color:#f3e5c3">The prize shelf behind the bar. Tokens become clothing, food and goods — never money.</p>${rows}
      <p style="font:13px Georgia,serif;color:#d8c49a">Partner treats in your goods: ${store.goods.treats}. Clothing goes straight to your wardrobe.</p>`;
  }
  function panelHtml() {
    const body = tab === 'poker' ? pokerHtml() : tab === 'dice' ? diceHtml() : shelfHtml();
    return `<div style="background:linear-gradient(180deg,#2e2114,#241a10);border:2px solid #a97c3f;border-radius:14px;padding:14px 16px;max-width:640px;margin:0 auto;box-shadow:0 10px 40px rgba(0,0,0,.55)">
      ${headerHtml()}${body}
      <div style="margin-top:10px;border-top:1px solid #5a4630;padding-top:7px;font:italic 13px Georgia,serif;color:#c9b48a">👂 ${esc(RUMOURS[T.rumourIdx % RUMOURS.length])}</div></div>`;
  }
  function render() {
    if (panelRoot && document.contains(panelRoot)) {
      panelRoot.innerHTML = panelHtml();
      bindEvents(panelRoot);
    } else {
      panelOpen = true;
      ctx.ui.open('Meridian Vale Tavern — Bar Games', panelHtml(), (root, close) => {
        panelRoot = root; closeFn = close; bindEvents(root);
      });
    }
  }
  function openPanel(which) {
    tab = which || tab;
    panelOpen = true;
    render();
  }
  function closePanel() {
    panelOpen = false; panelRoot = null;
    if (closeFn) { const c = closeFn; closeFn = null; c(); } else ctx.ui.close?.();
  }
  function buy(id) {
    const item = SHELF.find((x) => x.id === id);
    if (!item || T.tokens < item.price) return;
    if (item.clothing && T.prizesClaimed.includes(id)) return;
    if (id === 'decor' && T.decor) return;
    T.tokens -= item.price;
    if (item.clothing) claimClothing(id, item.name);
    else if (id === 'stew') { ctx.heal?.(35); ctx.say?.('Trail stew: warm, peppery, restorative. +35 health.', 3200); }
    else if (id === 'treats') { store.goods.treats += 3; ctx.say?.('Partner treats added to your goods (+3).', 3200); }
    else if (id === 'decor') { T.decor = true; decorString.visible = true; ctx.say?.('A second lantern string now glows over the tavern tables.', 3600); }
    save();
  }
  function bindEvents(root) {
    root.querySelectorAll('[data-act]').forEach((el) => {
      el.addEventListener('click', () => {
        const act = el.getAttribute('data-act');
        if (act === 'close') return closePanel();
        if (act.startsWith('tab-')) { tab = act.slice(4); return render(); }
        if (act === 'bartender') {
          if (T.bartenderDay !== dayKey()) {
            const given = award(BARTENDER_TOKENS);
            T.bartenderDay = dayKey();
            ctx.say?.(given > 0 ? `Bartender: "House tokens, courier. ${given} — spend them on prizes, not pride."`
              : 'Bartender: "Daily cap reached. The road pays better anyway."', 3800);
            save();
          }
          return render();
        }
        if (act === 'deal') { P.tourney = null; if (startPokerHand(REGULARS[pokerTurn++ % REGULARS.length])) render(); else render(); return; }
        if (act === 'tourney') { startTourney(); return render(); }
        if (act === 'tourney-next') { nextTourneyRound(); return render(); }
        if (act === 'card') { const i = +el.getAttribute('data-i'); if (P.phase === 'draw') P.hold[i] = !P.hold[i]; return render(); }
        if (act === 'holdall') { P.hold = [true, true, true, true, true]; return render(); }
        if (act === 'draw') { if (P.phase === 'draw') resolvePoker(); return render(); }
        if (act === 'dice-start') { startDiceMatch(); return render(); }
        if (act === 'die') {
          const i = +el.getAttribute('data-i');
          if (D.phase === 'rolled' && !D.rerolled) {
            D.pDice[i] = rollDie(); D.rerolled = true;
            D.message = `Rerolled — your total is now ${D.pDice[0] + D.pDice[1]}. Confirm when ready.`;
          }
          return render();
        }
        if (act === 'dice-confirm') { if (D.phase === 'rolled') confirmDiceRound(); return render(); }
        if (act === 'buy') { buy(el.getAttribute('data-id')); return render(); }
      });
    });
  }

  // ----- 3D scene dressing -----
  const group = new THREE.Group();
  const wood = std(0x6e4a2a, 0.9), woodDark = std(0x4a3018, 0.95);
  const felt = std(0x1f5c3d, 0.98), brass = std(0xc9a227, 0.35, { metalness: 0.8 });
  const cardMat = std(0xfdf8ec, 0.7), redMat = std(0xb3232a, 0.7);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffc46b });
  const animated = []; // {obj, baseY, phase, kind}

  function nameSprite(text) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
    const g = cv.getContext('2d');
    g.fillStyle = 'rgba(24,16,8,0.72)';
    g.beginPath(); g.roundRect(56, 14, 400, 68, 30); g.fill();
    g.strokeStyle = '#c9a227'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#ffe9bd'; g.font = '600 34px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, 50);
    const tex = new THREE.CanvasTexture(cv);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(2.6, 0.49, 1);
    return sp;
  }
  function makePerson(npc, seated) {
    const p = new THREE.Group();
    const coat = std(npc.coat, 0.92), skin = std(npc.skin, 0.75),
      hair = std(npc.hair, 0.95), hatM = std(npc.hat, 0.9), pants = std(0x3a3f4a, 0.95);
    const hipY = seated ? 0.62 : 0.95;
    for (const s of [-1, 1]) {
      if (seated) {
        const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 3, 8), pants);
        thigh.rotation.x = Math.PI / 2; thigh.position.set(s * 0.16, hipY, 0.24); p.add(thigh);
        const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.36, 3, 8), pants);
        shin.position.set(s * 0.16, 0.3, 0.48); p.add(shin);
      } else {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.62, 3, 8), pants);
        leg.position.set(s * 0.16, 0.48, 0); p.add(leg);
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.3), woodDark);
        boot.position.set(s * 0.16, 0.05, 0.05); p.add(boot);
      }
    }
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.72, 10), coat);
    torso.position.y = hipY + 0.38; torso.castShadow = true; p.add(torso);
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.09, 10), brass);
    belt.position.y = hipY + 0.08; p.add(belt);
    const arms = [];
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.3, hipY + 0.66, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.34, 3, 8), coat);
      upper.position.y = -0.22; arm.add(upper);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), skin);
      hand.position.set(0, -0.48, 0.1); arm.add(hand);
      arm.rotation.x = seated ? -0.95 : -0.55; // forearms toward the table
      arm.rotation.z = s * 0.18;
      p.add(arm); arms.push(arm);
    }
    const head = new THREE.Group();
    head.position.y = hipY + 0.95;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), skin);
    skull.castShadow = true; head.add(skull);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10, 0, Math.PI * 2, 0, 1.5), hair);
    hairCap.position.y = 0.03; head.add(hairCap);
    if (npc.id === 'tam') { // beard
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 10), hair);
      beard.position.set(0, -0.24, 0.1); beard.rotation.x = 0.25; head.add(beard);
    }
    if (npc.id === 'june') { // bun
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), hair);
      bun.position.set(0, 0.14, -0.17); head.add(bun);
    }
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.04, 16), hatM);
    brim.position.y = 0.16; brim.rotation.z = npc.id === 'marla' ? 0.1 : 0.02; head.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.2, 14), hatM);
    crown.position.y = 0.27; head.add(crown);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.06, 14), brass);
    band.position.y = 0.2; head.add(band);
    p.add(head);
    const label = nameSprite(npc.name);
    label.position.y = hipY + 1.62;
    p.add(label);
    p.userData = { head, arms, seated };
    return p;
  }
  function makeTable(x, z, radius, topMat) {
    const y = heightAt(x, z);
    const t = new THREE.Group();
    t.position.set(x, y, z);
    const rug = new THREE.Mesh(new THREE.CircleGeometry(radius + 1.5, 24), std(0x7a2e35, 1));
    rug.rotation.x = -Math.PI / 2; rug.position.y = 0.03; rug.receiveShadow = true; t.add(rug);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.12, 24), topMat);
    top.position.y = 0.92; top.castShadow = true; top.receiveShadow = true; t.add(top);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.07, 8, 28), wood);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.96; t.add(rim);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 0.86, 10), woodDark);
    leg.position.y = 0.45; t.add(leg);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.1, 14), woodDark);
    base.position.y = 0.05; t.add(base);
    group.add(t);
    return { group: t, y, topY: y + 0.98 };
  }
  function stool(parent, x, z, faceAngle) {
    const s = new THREE.Group();
    s.position.set(x, 0, z); s.rotation.y = faceAngle;
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.09, 12), wood);
    seat.position.y = 0.58; seat.castShadow = true; s.add(seat);
    for (const [lx, lz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.56, 6), woodDark);
      l.position.set(lx, 0.28, lz); s.add(l);
    }
    parent.add(s);
    return s;
  }
  function lantern(parent, x, z, h = 2.5) {
    const l = new THREE.Group();
    l.position.set(x, 0, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, h, 8), woodDark);
    pole.position.y = h / 2; pole.castShadow = true; l.add(pole);
    const cage = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x2e2226, roughness: 0.6, metalness: 0.5, transparent: true, opacity: 0.35 }));
    cage.position.y = h + 0.1; l.add(cage);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), bulbMat);
    bulb.position.y = h + 0.1; l.add(bulb);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.22, 4), brass);
    cap.position.y = h + 0.42; cap.rotation.y = Math.PI / 4; l.add(cap);
    parent.add(l);
    animated.push({ obj: bulb, baseY: h + 0.1, phase: Math.random() * 6, kind: 'bulb' });
    return l;
  }
  function chipStack(parent, x, z, color, n) {
    for (let i = 0; i < n; i++) {
      const chip = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.035, 14), std(color, 0.5));
      chip.position.set(x + (Math.random() - 0.5) * 0.03, 1.0 + i * 0.037, z + (Math.random() - 0.5) * 0.03);
      parent.add(chip);
    }
  }
  function tableCards(parent, cx, cz, angle) {
    for (let i = 0; i < 5; i++) {
      const card = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.012, 0.34), i % 2 ? redMat : cardMat);
      const a = angle + (i - 2) * 0.16;
      card.position.set(cx + Math.sin(a) * 0.12, 1.0 + i * 0.004, cz + Math.cos(a) * 0.12);
      card.rotation.y = a;
      parent.add(card);
    }
  }
  function mug(parent, x, z) {
    const m = new THREE.Group(); m.position.set(x, 0.98, z);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.18, 12), brass);
    cup.position.y = 0.09; m.add(cup);
    const foam = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 12), std(0xf3e5c3, 1));
    foam.position.y = 0.19; m.add(foam);
    parent.add(m);
  }

  // poker table: Marla + Tam seated, one empty stool for the player
  const poker = makeTable(POKER_POS.x, POKER_POS.z, 1.6, felt);
  const seatAngles = [Math.PI * 0.85, Math.PI * 1.75, Math.PI * 0.1]; // marla, tam, player
  [REGULARS[0], REGULARS[1]].forEach((npc, i) => {
    const a = seatAngles[i];
    const sx = Math.sin(a) * 2.05, sz = Math.cos(a) * 2.05;
    stool(poker.group, sx, sz, a + Math.PI);
    const person = makePerson(npc, true);
    person.position.set(sx, 0.06, sz);
    person.rotation.y = a + Math.PI;
    poker.group.add(person);
    animated.push({ obj: person, baseY: 0.06, phase: i * 2.1, kind: 'seated' });
    tableCards(poker.group, Math.sin(a) * 1.05, Math.cos(a) * 1.05, a + Math.PI);
    mug(poker.group, Math.sin(a + 0.5) * 1.3, Math.cos(a + 0.5) * 1.3);
  });
  stool(poker.group, Math.sin(seatAngles[2]) * 2.05, Math.cos(seatAngles[2]) * 2.05, seatAngles[2] + Math.PI);
  tableCards(poker.group, Math.sin(seatAngles[2]) * 1.05, Math.cos(seatAngles[2]) * 1.05, seatAngles[2] + Math.PI);
  chipStack(poker.group, 0.25, 0.15, 0xb3232a, 6);
  chipStack(poker.group, -0.2, -0.3, 0x2e4a6b, 5);
  chipStack(poker.group, 0.05, 0.45, 0xc9a227, 4);
  lantern(poker.group, 2.6, -1.8);
  lantern(poker.group, -2.6, 1.6);

  // dice table: June standing, dice + cup props
  const dice = makeTable(DICE_POS.x, DICE_POS.z, 1.3, wood);
  const june = makePerson(REGULARS[2], false);
  june.position.set(0.4, 0, -1.95);
  june.rotation.y = Math.PI + 0.2;
  dice.group.add(june);
  animated.push({ obj: june, baseY: 0, phase: 4.2, kind: 'standing' });
  stool(dice.group, -0.3, 1.95, Math.PI);
  for (const [dx, dz, ry] of [[-0.3, 0.2, 0.4], [0.15, -0.25, 1.1], [0.45, 0.35, 2.2]]) {
    const die = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), cardMat);
    die.position.set(dx, 1.07, dz); die.rotation.y = ry; die.castShadow = true;
    dice.group.add(die);
    for (const [px, pz] of [[-0.04, -0.04], [0.04, 0.04], [0, 0]]) {
      const pip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), std(0x22252e, 0.6));
      pip.position.set(dx + px, 1.16, dz + pz);
      dice.group.add(pip);
    }
  }
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.34, 14, 1, true), std(0x7a2e35, 0.85));
  cup.position.set(-0.75, 1.15, -0.5); cup.rotation.z = 0.5; dice.group.add(cup);
  chipStack(dice.group, 0.8, -0.6, 0x1f5c3d, 5);
  chipStack(dice.group, -0.85, 0.55, 0xc9a227, 4);
  mug(dice.group, 0.95, 0.5);
  lantern(dice.group, -2.2, -1.5);
  lantern(dice.group, 2.3, 1.4);

  // lantern string between the tables (always) + decor string (prize shelf)
  function lanternString(yOff, sag) {
    const g = new THREE.Group();
    const a = new THREE.Vector3(POKER_POS.x - 2.6, poker.y + 2.7 + yOff, POKER_POS.z + 1.6);
    const b = new THREE.Vector3(DICE_POS.x + 2.3, dice.y + 2.7 + yOff, DICE_POS.z + 1.4);
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const p = a.clone().lerp(b, t);
      p.y -= Math.sin(t * Math.PI) * sag;
      pts.push(p);
      if (i % 2 === 0 && i > 0 && i < 24) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), bulbMat);
        bulb.position.copy(p); bulb.position.y -= 0.14;
        g.add(bulb);
        animated.push({ obj: bulb, baseY: bulb.position.y, phase: i * 0.7, kind: 'bulb' });
      }
    }
    const wire = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x2e2226 }));
    g.add(wire);
    group.add(g);
    return g;
  }
  lanternString(0, 0.8);
  const decorString = lanternString(0.55, 1.1);
  decorString.visible = T.decor;

  // one warm point light over the poker table (emissive does the rest)
  const lampLight = new THREE.PointLight(0xffb45e, 16, 19, 1.8);
  lampLight.position.set(POKER_POS.x, poker.y + 2.9, POKER_POS.z);
  group.add(lampLight);

  // ----- contract -----
  function playerPos() {
    const p = ctx.player || {}, s = ctx.state || {};
    const cand = [s.pos, p.position, p.mesh?.position, p.group?.position, s.position];
    for (const c of cand) {
      if (c && Number.isFinite(c.x) && Number.isFinite(c.z)) return { x: c.x, z: c.z };
    }
    return { x: 183, z: 37 }; // tavern centre fallback for stubs
  }
  function interact() {
    const pos = playerPos();
    const options = [
      { ...POKER_POS, label: 'Play poker — bar tokens (Marla & Tam\'s table)', act: 'poker' },
      { ...DICE_POS, label: 'Dice duel — bar tokens (June\'s table)', act: 'dice' },
    ].map((o) => ({ ...o, dist: Math.hypot(pos.x - o.x, pos.z - o.z) }))
      .filter((o) => o.dist <= 4.6)
      .sort((a, b) => a.dist - b.dist);
    if (!options.length) return null;
    const o = options[0];
    return { label: o.label, dist: o.dist, action: () => openPanel(o.act) };
  }
  function step(dt, elapsed) {
    const t = elapsed ?? performance.now() / 1000;
    lampLight.intensity = 16 + Math.sin(t * 7.3) * 1.1 + Math.sin(t * 13.7) * 0.7; // lantern flicker
    for (const a of animated) {
      if (a.kind === 'bulb') a.obj.position.y = a.baseY + Math.sin(t * 1.6 + a.phase) * 0.02;
      else if (a.kind === 'seated') {
        a.obj.position.y = a.baseY + Math.sin(t * 1.1 + a.phase) * 0.015;
        a.obj.userData.head.rotation.y = Math.sin(t * 0.45 + a.phase) * 0.35;
        a.obj.userData.arms[1].rotation.x = -0.95 + Math.sin(t * 0.8 + a.phase) * 0.07;
      } else if (a.kind === 'standing') {
        a.obj.position.y = a.baseY + Math.abs(Math.sin(t * 1.4 + a.phase)) * 0.02;
        a.obj.userData.head.rotation.y = Math.sin(t * 0.5 + a.phase) * 0.3;
        // June idly shakes the dice cup hand every few seconds
        const shake = Math.max(0, Math.sin(t * 0.9 + a.phase)) ** 8;
        a.obj.userData.arms[0].rotation.x = -0.55 - shake * (0.5 + Math.sin(t * 22) * 0.18);
      }
    }
    rollDay();
  }
  function key(code) {
    if (panelOpen && code === 'Escape') { closePanel(); return true; }
    if (panelOpen && tab === 'poker' && P.phase === 'draw') {
      const m = /^Digit([1-5])$/.exec(code || '');
      if (m) { P.hold[+m[1] - 1] = !P.hold[+m[1] - 1]; render(); return true; }
      if (code === 'Enter') { resolvePoker(); render(); return true; }
    }
    if (panelOpen && tab === 'dice' && D.phase === 'rolled' && code === 'Enter') {
      confirmDiceRound(); render(); return true;
    }
    if (!panelOpen && code === 'KeyT' && interact()) { interact().action(); return true; }
    return false;
  }
  function stage(name) {
    if (!['tavern', 'poker', 'dice'].includes(name)) return null;
    staged = true; // staged screenshots may show the evening tournament
    const target = name === 'dice' ? DICE_POS : POKER_POS;
    const pos = name === 'dice' ? { x: 172.5, z: 33.5 } : { x: 185.2, z: 35.8 };
    const heading = Math.atan2(target.x - pos.x, target.z - pos.z);
    return {
      pos: { x: pos.x, y: heightAt(pos.x, pos.z), z: pos.z },
      heading,
      camYaw: heading + Math.PI,
      camPitch: 0.27,
      camDist: 6.2,
      objective: name === 'dice'
        ? 'Tavern dice duel — bar tokens, clothing prizes'
        : 'Tavern poker — bar tokens, clothing prizes',
    };
  }
  const debug = {
    get tokens() { return T.tokens; },
    get earnedToday() { return T.earnedToday; },
    evaluate: (cards) => evaluateHand(cards),
    diceRoll: (seed) => {
      const rng = seed === undefined ? Math.random : seededRng(seed);
      return [rollDie(rng), rollDie(rng)];
    },
    snapshot: () => ({
      tokens: T.tokens, earnedToday: T.earnedToday, cap: DAILY_CAP,
      wins: { ...T.wins }, prizesClaimed: [...T.prizesClaimed],
      pokerPhase: P.phase, dicePhase: D.phase, decor: T.decor,
    }),
  };
  return { group, step, interact, key, debug, stage };
}
