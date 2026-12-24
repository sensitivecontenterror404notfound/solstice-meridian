// SOLSTICE MERIDIAN — wardrobe: 120 collectible clothing pieces
// (30 tops, 30 pants, 30 shoes, 30 hats). Every equipped piece is a real
// modular overlay attached to the character rig (chest/shoulders, pelvis/
// hips/knees, ankles, headPivot) on all three player rigs (walk/glide/
// rover), so the outfit visibly changes silhouette and colour in every
// mode and in screenshots. Sources: five village specialty shops, quest
// rewards, festival outfits, tavern prize shelf, valley legends.
// English UI. Local build only; nothing here talks to a server.
//
// Contract: createWardrobe(ctx) -> {group, step, interact, key, debug,
// stage, openShop, grant}. Key O opens the wardrobe panel (side-docked,
// live preview = the character in the world wearing the piece instantly).
// Village shops open via openShop(villageId) (coordinator/villages module
// calls ctx.openWardrobe). Legend/tavern/quest/festival pieces are never
// sold; they arrive through grant(id) from their owning systems.
import * as THREE from '../vendor/three.module.min.js';

const SLOTS = ['top', 'pants', 'shoes', 'hat'];
const SLOT_LABEL = { top: 'Tops', pants: 'Pants', shoes: 'Shoes', hat: 'Hats' };
const VILLAGES = {
  meridian: 'Meridian Vale', amberfield: 'Amberfield', buffalo: 'Buffalo Bend',
  riverlight: 'Riverlight Dock', pinewatch: 'Pinewatch',
};
const SOURCE_LABEL = {
  ...VILLAGES, quest: 'Quest reward', festival: 'Festival outfit',
  legend: 'Valley legend', tavern: 'Tavern prize shelf',
};
const SET_LABEL = {
  starter: 'Starter Cowboy', vale: 'Vale Courier', amber: 'Amber Harvest',
  ranch: 'Buffalo Ranch', river: 'River Fisher', pine: 'Pine Ranger',
  festival: 'Solstice Festival', tavern: 'Tavern Royal', legend: 'Valley Legend',
  none: 'No set',
};
const RARITY = [
  { name: 'Common', color: '#c9c2b4', price: 30 },
  { name: 'Uncommon', color: '#7ed492', price: 65 },
  { name: 'Rare', color: '#6ec3ff', price: 150 },
  { name: 'Epic', color: '#c792ff', price: 420 },
  { name: 'Legendary', color: '#ffb84e', price: 1400 },
];
const STAT_KEYS = ['weather', 'ride', 'stealth', 'fish', 'courier'];
const STAT_LABEL = {
  weather: 'Weather', ride: 'Ride', stealth: 'Stealth', fish: 'Fish', courier: 'Courier',
};
// Style variant indices per slot — each style builds different geometry.
// top:   0 shirt, 1 vest, 2 coat+cape, 3 poncho, 4 jacket, 5 cloak
// pants: 0 jeans, 1 chaps, 2 cargo, 3 waders, 4 shorts, 5 breeches
// shoes: 0 cowboy boot, 1 hiking boot, 2 sandal, 3 spurred boot,
//        4 tall cuff boot (snow/mud/wading), 5 festival shoe
// hat:   0 cowboy hat, 1 cap, 2 straw hat, 3 bucket hat,
//        4 tall festival hat, 5 knit cap / hood
const STYLE_STATS = {
  top: [{ courier: 1 }, { ride: 1, courier: 1 }, { weather: 2 }, { weather: 2, fish: 1 },
    { weather: 1, ride: 1 }, { stealth: 2, weather: 1 }],
  pants: [{ ride: 1 }, { ride: 2 }, { courier: 2 }, { fish: 2, weather: 1 },
    { fish: 1, courier: 1 }, { ride: 1, courier: 1 }],
  shoes: [{ ride: 2 }, { weather: 1, stealth: 1 }, { fish: 2 }, { ride: 2, courier: 1 },
    { weather: 2, fish: 1 }, { courier: 1 }],
  hat: [{ weather: 1, ride: 1 }, { courier: 1 }, { weather: 1, fish: 1 },
    { fish: 1, weather: 1 }, { courier: 2 }, { weather: 2, stealth: 1 }],
};

// Catalog rows: [name, style, primary, accent, source, set, rarity, id?]
// Exactly 30 per slot. Prices/stats/variant derive deterministically.
const ROWS = {
  top: [
    ['Trail Plaid Work Shirt', 0, 0xa63a2e, 0xf2d492, 'meridian', 'starter', 0, 'starter-plaid-shirt'],
    ['Vale Courier Jacket', 4, 0x2c4a7c, 0xf4c44e, 'meridian', 'vale', 1],
    ['Innkeeper Wool Vest', 1, 0x6e2434, 0xf4c44e, 'meridian', 'vale', 1],
    ['Heliostat Technician Jacket', 4, 0x46586e, 0xffb84e, 'meridian', 'vale', 2],
    ['Amberfield Harvest Shirt', 0, 0xd9a441, 0x5c7a3a, 'amberfield', 'amber', 0],
    ['Grainfield Sun Poncho', 3, 0xe3c878, 0xb4562e, 'amberfield', 'amber', 1],
    ['Irrigation Canvas Vest', 1, 0x2e7a7a, 0xe8d8b0, 'amberfield', 'amber', 0],
    ['Windmill Keeper Coat', 2, 0x6b7245, 0xf0e6cc, 'amberfield', 'amber', 2],
    ['Buffalo Ranch Denim Jacket', 4, 0x3a5a8c, 0xd8b078, 'buffalo', 'ranch', 1],
    ['Rodeo Fringe Vest', 1, 0x9a6a3e, 0x3ec6b8, 'buffalo', 'ranch', 2],
    ['Cattlehand Flannel Shirt', 0, 0x8c2e2e, 0x2e2a26, 'buffalo', 'ranch', 0],
    ['Vet Clinic Field Jacket', 4, 0xe8e2d4, 0x2e8c8c, 'buffalo', 'ranch', 2],
    ['Riverlight Fisher Poncho', 3, 0x2e7a5c, 0xf2d24e, 'riverlight', 'river', 1],
    ['Dockhand Oilskin Coat', 2, 0xc9962e, 0x2c3e5c, 'riverlight', 'river', 2],
    ['Smokehouse Apron Vest', 1, 0x3a3632, 0xe07a2e, 'riverlight', 'river', 1],
    ['Pinewatch Ranger Coat', 2, 0x2e5238, 0x7a5230, 'pinewatch', 'pine', 2],
    ['Timberfall Wool Shirt', 0, 0x3e6e4a, 0xf0e6cc, 'pinewatch', 'pine', 0],
    ['Eagle Roost Cloak', 5, 0x4a5a6e, 0xf4f0e6, 'pinewatch', 'pine', 3],
    ['Lookout Wind Jacket', 4, 0x6e7680, 0xc23a2e, 'pinewatch', 'pine', 1],
    ['Solstice Festival Embroidered Shirt', 0, 0xb01e3c, 0xffd24e, 'festival', 'festival', 3],
    ['Harvest Fair Ribbon Vest', 1, 0x6e2e8c, 0xffd24e, 'festival', 'festival', 2],
    ['Long Night Lantern Coat', 2, 0x2e2e6e, 0xffb84e, 'festival', 'festival', 3],
    ['Courier Guild Master Jacket', 4, 0x14555c, 0xffd24e, 'quest', 'vale', 3],
    ['Lost Traveler Thank-You Poncho', 3, 0xb4562e, 0xf0e0bc, 'quest', 'none', 2],
    ['Herd Guardian Leather Vest', 1, 0x5c3a22, 0xc9963e, 'quest', 'ranch', 2],
    ['Tavern Royal Jacket', 4, 0x4a1e6e, 0xffd24e, 'tavern', 'tavern', 3, 'tavern-royal-jacket'],
    ['Guardian Ceremony Coat', 2, 0xf4eedd, 0xffc23e, 'legend', 'legend', 4, 'guardian-ceremony-coat'],
    ['Bigfoot Forest Cloak', 5, 0x2e4630, 0x6e4a2a, 'legend', 'legend', 4, 'bigfoot-forest-cloak'],
    ['Alien-Thread Jacket', 4, 0x1e5c5c, 0x9a6eff, 'legend', 'legend', 4, 'alien-thread-jacket'],
    ['Laser-Trim Jacket', 4, 0x1c1c22, 0xff3a3a, 'legend', 'legend', 4, 'laser-trim-jacket'],
  ],
  pants: [
    ['Starter Trail Jeans', 0, 0x35507c, 0xd8b078, 'meridian', 'starter', 0, 'starter-trail-jeans'],
    ['Vale Courier Cargo Trousers', 2, 0x9a8a62, 0x5c4630, 'meridian', 'vale', 1],
    ['Market Day Breeches', 5, 0xc2a878, 0x6e2434, 'meridian', 'none', 0],
    ['Heliostat Climbing Trousers', 2, 0x46586e, 0xffb84e, 'meridian', 'vale', 2],
    ['Amberfield Harvest Work Trousers', 2, 0xc9a45c, 0x5c7a3a, 'amberfield', 'amber', 0],
    ['Irrigation Shorts', 4, 0x2e7a7a, 0xe8d8b0, 'amberfield', 'amber', 0],
    ['Grainfield Canvas Breeches', 5, 0xe3c878, 0xb4562e, 'amberfield', 'amber', 1],
    ['Windmill Keeper Cargo Pants', 2, 0x6b7245, 0xf0e6cc, 'amberfield', 'amber', 1],
    ['Buffalo Ranch Riding Chaps', 1, 0x9a6a3e, 0x3ec6b8, 'buffalo', 'ranch', 2],
    ['Rodeo Arena Jeans', 0, 0x2e4a7c, 0xc23a2e, 'buffalo', 'ranch', 1],
    ['Cattlehand Work Trousers', 2, 0x7a5c3e, 0xd8b078, 'buffalo', 'ranch', 0],
    ['Vet Field Breeches', 5, 0xe0d6bc, 0x2e8c8c, 'buffalo', 'ranch', 1],
    ['Riverlight Fishing Waders', 3, 0x2e7a5c, 0xf2d24e, 'riverlight', 'river', 2],
    ['Dockhand Canvas Shorts', 4, 0x2c3e5c, 0xe8d8b0, 'riverlight', 'river', 0],
    ['Netmender Rolled Trousers', 0, 0xcbb894, 0x3a6ea8, 'riverlight', 'river', 0],
    ['Smokehouse Work Pants', 2, 0x3a3632, 0xe07a2e, 'riverlight', 'river', 1],
    ['Pinewatch Ranger Trousers', 2, 0x2e5238, 0x7a5230, 'pinewatch', 'pine', 1],
    ['Timberfall Wool Breeches', 5, 0x3e6e4a, 0xf0e6cc, 'pinewatch', 'pine', 1],
    ['Mountain Goat Climbing Pants', 2, 0x6e7680, 0xc23a2e, 'pinewatch', 'pine', 2],
    ['Snowline Insulated Cargo Pants', 2, 0xe8ecf0, 0xc23a2e, 'pinewatch', 'pine', 2],
    ['Festival Ribbon Trousers', 5, 0xb01e3c, 0xffd24e, 'festival', 'festival', 3],
    ['Harvest Fair Dancing Breeches', 5, 0x6e2e8c, 0xffd24e, 'festival', 'festival', 2],
    ['Long Night Lantern Trousers', 0, 0x2e2e6e, 0xffb84e, 'festival', 'festival', 3],
    ['Courier Guild Route Pants', 2, 0x14555c, 0xffd24e, 'quest', 'vale', 3],
    ['Herd Guardian Riding Chaps', 1, 0x5c3a22, 0xc9963e, 'quest', 'ranch', 3],
    ['White Stag Blessing Breeches', 5, 0xf0ede2, 0xb8c4cc, 'quest', 'none', 3],
    ['Tavern High Roller Trousers', 5, 0x1c1c22, 0xffd24e, 'tavern', 'tavern', 3],
    ['Swamp Guardian Waders', 3, 0x3e5c3a, 0xb08a3e, 'legend', 'legend', 4, 'swamp-guardian-waders'],
    ['Reedmother Scale Trousers', 0, 0x24403a, 0x9ac2b0, 'legend', 'legend', 4],
    ['Old King Hide Chaps', 1, 0x4a5c34, 0xe8e0c4, 'legend', 'legend', 4],
  ],
  shoes: [
    ['Starter Cowboy Boots', 0, 0x7a4a28, 0xd8b078, 'meridian', 'starter', 0, 'starter-cowboy-boots'],
    ['Vale Courier Road Boots', 1, 0x6e4630, 0xf4c44e, 'meridian', 'vale', 1],
    ['Market Day Sandals', 2, 0xa87a4e, 0x6e2434, 'meridian', 'none', 0],
    ['Heliostat Climbing Boots', 1, 0x46586e, 0xffb84e, 'meridian', 'vale', 2],
    ['Amberfield Field Boots', 1, 0x9a743e, 0x5c7a3a, 'amberfield', 'amber', 0],
    ['Irrigation Channel Sandals', 2, 0x8a6a42, 0x2e7a7a, 'amberfield', 'amber', 0],
    ['Harvest Dance Shoes', 5, 0xb4562e, 0xffd24e, 'amberfield', 'amber', 1],
    ['Grainfield Mud Boots', 4, 0x6b7245, 0xf0e6cc, 'amberfield', 'amber', 1],
    ['Buffalo Ranch Spurred Boots', 3, 0x9a6a3e, 0x3ec6b8, 'buffalo', 'ranch', 2],
    ['Rodeo Champion Boots', 0, 0xa82e2e, 0xd8b078, 'buffalo', 'ranch', 2],
    ['Cattlehand Work Boots', 1, 0x5c3e28, 0x2e2a26, 'buffalo', 'ranch', 0],
    ['Vet Clinic Stable Boots', 4, 0xe0d6bc, 0x2e8c8c, 'buffalo', 'ranch', 1],
    ['Riverlight Wading Boots', 4, 0x2e7a5c, 0xf2d24e, 'riverlight', 'river', 2],
    ['Dockhand Deck Sandals', 2, 0x7a5c3e, 0x2c3e5c, 'riverlight', 'river', 0],
    ['Fishmarket Rubber Boots', 4, 0xe8c22e, 0x2c3e5c, 'riverlight', 'river', 1],
    ['Smokehouse Ash Boots', 1, 0x3a3632, 0xe07a2e, 'riverlight', 'river', 1],
    ['Pinewatch Ranger Hiking Boots', 1, 0x3e5238, 0x7a5230, 'pinewatch', 'pine', 2],
    ['Timberfall Caulk Boots', 1, 0x4a3422, 0x9aa4ae, 'pinewatch', 'pine', 1],
    ['Snowline Peak Boots', 4, 0xe8ecf0, 0xc23a2e, 'pinewatch', 'pine', 3],
    ['Eagle Roost Climbing Boots', 1, 0x6e7680, 0xf4f0e6, 'pinewatch', 'pine', 2],
    ['Festival Dancing Shoes', 5, 0xb01e3c, 0xffd24e, 'festival', 'festival', 3],
    ['Harvest Fair Ribbon Shoes', 5, 0x6e2e8c, 0xffd24e, 'festival', 'festival', 2],
    ['Long Night Lantern Boots', 0, 0x2e2e6e, 0xffb84e, 'festival', 'festival', 3],
    ['Courier Guild Swift Boots', 3, 0x14555c, 0xffd24e, 'quest', 'vale', 3],
    ['Herd Guardian Trail Boots', 1, 0x5c3a22, 0xc9963e, 'quest', 'ranch', 2],
    ['Golden Fish Fisher Sandals', 2, 0xc9962e, 0x2e7a7a, 'quest', 'river', 3],
    ['Tavern Dice Boots', 3, 0x1c1c22, 0xffd24e, 'tavern', 'tavern', 3, 'tavern-dice-boots'],
    ['Guardian Ceremony Boots', 0, 0xf4eedd, 0xffc23e, 'legend', 'legend', 4],
    ['Summit Star Boots', 4, 0x22223e, 0xc8d4ff, 'legend', 'legend', 4],
    ['Swamp Strider Boots', 4, 0x3e5c3a, 0xb08a3e, 'legend', 'legend', 4],
  ],
  hat: [
    ['Starter Cowboy Hat', 0, 0xc2a068, 0x6e4630, 'meridian', 'starter', 0, 'starter-cowboy-hat'],
    ['Vale Courier Wide-Brim Hat', 0, 0x2c4a7c, 0xf4c44e, 'meridian', 'vale', 1],
    ['Innkeeper Knit Cap', 5, 0x6e2434, 0xf4c44e, 'meridian', 'none', 0],
    ['Heliostat Sun Cap', 1, 0x46586e, 0xffb84e, 'meridian', 'vale', 2],
    ['Amberfield Straw Hat', 2, 0xe8d492, 0x5c7a3a, 'amberfield', 'amber', 0],
    ['Grainfield Sun Hat', 2, 0xdcbc72, 0xb4562e, 'amberfield', 'amber', 1],
    ['Irrigation Shade Bucket Hat', 3, 0x2e7a7a, 0xe8d8b0, 'amberfield', 'amber', 0],
    ['Windmill Keeper Cap', 1, 0x6b7245, 0xf0e6cc, 'amberfield', 'amber', 1],
    ['Buffalo Ranch Cowboy Hat', 0, 0x9a6a3e, 0x3ec6b8, 'buffalo', 'ranch', 1],
    ['Rodeo Champion Hat', 0, 0xf0e2c4, 0xc23a2e, 'buffalo', 'ranch', 2],
    ['Cattlehand Work Hat', 0, 0x7a5c3e, 0x2e2a26, 'buffalo', 'ranch', 0],
    ['Vet Clinic Sun Cap', 1, 0xe8e2d4, 0x2e8c8c, 'buffalo', 'ranch', 1],
    ['Riverlight Fishing Hat', 3, 0x2e7a5c, 0xf2d24e, 'riverlight', 'river', 1],
    ['Dockhand Canvas Cap', 1, 0x2c3e5c, 0xe8d8b0, 'riverlight', 'river', 0],
    ['Fishmarket Shade Hat', 2, 0xdcc898, 0x3a6ea8, 'riverlight', 'river', 0],
    ['Smokehouse Knit Cap', 5, 0x3a3632, 0xe07a2e, 'riverlight', 'river', 1],
    ['Pinewatch Ranger Hat', 0, 0x2e5238, 0x7a5230, 'pinewatch', 'pine', 2],
    ['Timberfall Wool Beanie', 5, 0x3e6e4a, 0xf0e6cc, 'pinewatch', 'pine', 1],
    ['Lookout Wind Cap', 1, 0x6e7680, 0xc23a2e, 'pinewatch', 'pine', 1],
    ['Snowline Fur-Trim Hat', 3, 0xe8ecf0, 0xc23a2e, 'pinewatch', 'pine', 2],
    ['Solstice Festival Hat', 4, 0xb01e3c, 0xffd24e, 'festival', 'festival', 3],
    ['Harvest Fair Flower Hat', 2, 0x8c5aa8, 0xffd24e, 'festival', 'festival', 2],
    ['Long Night Lantern Hat', 4, 0x2e2e6e, 0xffb84e, 'festival', 'festival', 3],
    ['Courier Guild Route Cap', 1, 0x14555c, 0xffd24e, 'quest', 'vale', 3],
    ['Herd Guardian Trail Hat', 0, 0x5c3a22, 0xc9963e, 'quest', 'ranch', 2],
    ['White Stag Antler Hat', 4, 0xf0ede2, 0xb8c4cc, 'quest', 'none', 3],
    ['Tavern Ace Hat', 0, 0x1c1c22, 0xffd24e, 'tavern', 'tavern', 3, 'tavern-ace-hat'],
    ['Star-Thread Cap', 1, 0x22223e, 0x9a6eff, 'legend', 'legend', 4],
    ['Guardian Ceremony Hat', 4, 0xf4eedd, 0xffc23e, 'legend', 'legend', 4],
    ['Forest Giant Hood', 5, 0x2e4630, 0x6e4a2a, 'legend', 'legend', 4],
  ],
};

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const GLOW_IDS = new Set(['alien-thread-jacket', 'laser-trim-jacket',
  'guardian-ceremony-coat', 'star-thread-cap', 'summit-star-boots']);

function buildCatalog() {
  const catalog = [];
  for (const slot of SLOTS) {
    ROWS[slot].forEach((row, i) => {
      const [name, style, primary, accent, source, set, rarity, explicitId] = row;
      const id = explicitId || slug(name);
      const stats = { weather: 0, ride: 0, stealth: 0, fish: 0, courier: 0 };
      Object.assign(stats, STYLE_STATS[slot][style]);
      // Rarity bonus: +1 to the style's lead stat at Rare, +1 to a second
      // stat at Epic, +1 more at Legendary (each stat capped at 3).
      const lead = Object.keys(STYLE_STATS[slot][style]);
      const bonusOrder = [...lead, 'courier', 'weather', 'stealth', 'ride', 'fish'];
      const bonuses = rarity >= 4 ? 3 : rarity === 3 ? 2 : rarity === 2 ? 1 : 0;
      let placed = 0;
      for (const k of bonusOrder) {
        if (placed >= bonuses) break;
        if (stats[k] < 3) { stats[k] += 1; placed += 1; }
      }
      catalog.push({
        id, slot, name, style, rarity, source, set,
        price: RARITY[rarity].price + ((i * 29 + slot.length * 7) % 23),
        colors: [primary, accent],
        variant: (i * 37 + style * 11) % 5,
        stats, glow: GLOW_IDS.has(id),
        buyable: Object.prototype.hasOwnProperty.call(VILLAGES, source),
      });
    });
  }
  return catalog;
}
export const WARDROBE_CATALOG = buildCatalog();
const BY_ID = new Map(WARDROBE_CATALOG.map((it) => [it.id, it]));
const STARTERS = {
  top: 'starter-plaid-shirt', pants: 'starter-trail-jeans',
  shoes: 'starter-cowboy-boots', hat: 'starter-cowboy-hat',
};

// ---- shared geometry/material caches (equip rebuilds stay leak-free) ----
const geoCache = new Map();
const matCache = new Map();
function geo(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
}
const sphereGeo = () => geo('sphere', () => new THREE.SphereGeometry(1, 18, 13));
const boxGeo = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
function cylGeo(rt, rb, h, seg = 14, open = false, thetaStart = 0, thetaLength = Math.PI * 2) {
  const key = `c${rt},${rb},${h},${seg},${open},${thetaStart.toFixed(2)},${thetaLength.toFixed(2)}`;
  return geo(key, () => new THREE.CylinderGeometry(rt, rb, h, seg + 4, 1, open, thetaStart, thetaLength));
}
function coneGeo(r, h, seg = 14, open = false) {
  return geo(`k${r},${h},${seg},${open}`, () => new THREE.ConeGeometry(r, h, seg + 4, 1, open));
}
function torusGeo(r, tube) {
  return geo(`t${r},${tube}`, () => new THREE.TorusGeometry(r, tube, 10, 24));
}
function mat(color, opts = {}) {
  const key = `${color}|${opts.rough ?? 0.85}|${opts.metal ?? 0}|${opts.glow ? 1 : 0}|${opts.double ? 1 : 0}`;
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({
      color, roughness: opts.rough ?? 0.85, metalness: opts.metal ?? 0,
      flatShading: false,
      side: opts.double ? THREE.DoubleSide : THREE.FrontSide,
      emissive: opts.glow ? color : 0x000000,
      emissiveIntensity: opts.glow ? 0.65 : 0,
    }));
  }
  return matCache.get(key);
}
const shade = (hex, f) => {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
  const b = Math.min(255, Math.round((hex & 255) * f));
  return (r << 16) | (g << 8) | b;
};
function mesh(parent, geometry, material, x, y, z, o = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  if (o.s) m.scale.set(o.s[0], o.s[1], o.s[2]);
  if (o.r) m.rotation.set(o.r[0] || 0, o.r[1] || 0, o.r[2] || 0);
  m.castShadow = Boolean(o.shadow);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
const ball = (p, material, x, y, z, sx, sy, sz, shadow = true) =>
  mesh(p, sphereGeo(), material, x, y, z, { s: [sx, sy, sz], shadow });
const box = (p, material, x, y, z, w, h, d, o = {}) =>
  mesh(p, boxGeo(), material, x, y, z, { ...o, s: [w, h, d] });

// ---- per-slot overlay builders (attach to rig joints, return nodes) ----
// Rig proportions (characterAnatomy): chest ribcage half-extents about
// (0.179, 0.173, 0.125) at chest+0.10; shoulders at (±0.195, chest+0.21);
// pelvis hips ball half-extents (0.16, 0.116, 0.125); hip pivots
// (±0.098, pelvis-0.06), thigh 0.43, shank 0.40; head centre about
// headPivot+0.07, hair top near headPivot+0.21, eyes near headPivot+0.06.
// Shells sit a little proud of the built-in outfit so every piece reads
// at screenshot range.
function buildTop(h, item, sway) {
  const [primary, accent] = item.colors;
  const P = mat(primary), A = mat(accent, { glow: item.glow });
  const D = mat(shade(primary, 0.55)), AD = mat(shade(accent, 0.7));
  const nodes = [];
  const g = new THREE.Group(); h.chest.add(g); nodes.push(g);
  const vest = item.style === 1, cloak = item.style === 5;
  ball(g, vest || cloak ? D : P, 0, 0.095, 0, 0.198, 0.195, 0.14);       // torso shell
  ball(g, vest ? AD : P, 0, -0.115, 0, 0.155, 0.165, 0.12);              // abdomen shell
  if (item.style === 0) { // shirt: collar, yoke, buttons, pockets
    mesh(g, torusGeo(0.088, 0.024), A, 0, 0.262, 0.012, { r: [1.35, 0, 0], shadow: true });
    box(g, A, 0, 0.228, 0.108, 0.34, 0.05, 0.02, { r: [-0.32, 0, 0] });
    for (let i = 0; i < 4; i++) ball(g, A, 0, 0.17 - i * 0.115, 0.142 - Math.abs(i - 1.5) * 0.01, 0.015, 0.015, 0.015, false);
    for (const s of [-1, 1]) box(g, D, s * 0.092, 0.10, 0.126, 0.075, 0.085, 0.02, { r: [0, -s * 0.28, 0] });
  } else if (vest) { // vest: open front panels, conchos, fringe, shoulder pads
    for (const s of [-1, 1]) {
      box(g, P, s * 0.086, 0.0, 0.122, 0.132, 0.38, 0.028, { r: [0, -s * 0.30, 0], shadow: true });
      box(g, A, s * 0.028, 0.0, 0.144, 0.016, 0.36, 0.012, { r: [0, -s * 0.30, 0] });
      for (let i = 0; i < 3; i++) ball(g, A, s * 0.073, 0.12 - i * 0.12, 0.146, 0.017, 0.017, 0.017, false);
      ball(g, P, s * 0.2, 0.234, 0, 0.078, 0.046, 0.082);
    }
    const fringe = new THREE.Group(); fringe.position.set(0, -0.19, 0.13); g.add(fringe);
    for (let i = 0; i < 7; i++) box(fringe, i % 2 ? A : D, -0.12 + i * 0.04, -0.045, 0, 0.014, 0.09, 0.01);
    sway.push({ node: fringe, base: 0, amp: 0.10, phase: 1.3 });
  } else if (item.style === 2) { // coat: long skirt, belt, back cape, epaulettes
    mesh(g, cylGeo(0.182, 0.262, 0.5, 16, true), mat(primary, { double: true }),
      0, -0.36, 0, { s: [1, 1, 0.82], shadow: true });
    mesh(g, cylGeo(0.176, 0.176, 0.065, 16), A, 0, -0.155, 0, { s: [1, 1, 0.82], shadow: true });
    box(g, mat(0xd8d8e0, { metal: 0.8, rough: 0.35 }), 0, -0.155, 0.148, 0.07, 0.05, 0.02);
    mesh(g, torusGeo(0.10, 0.03), D, 0, 0.268, 0.005, { r: [1.3, 0, 0], shadow: true });
    for (let i = 0; i < 3; i++) ball(g, A, 0, 0.16 - i * 0.12, 0.144, 0.016, 0.016, 0.016, false);
    for (const s of [-1, 1]) box(g, A, s * 0.202, 0.256, 0, 0.1, 0.024, 0.095, { r: [0, 0, -s * 0.18] });
    const cape = new THREE.Group(); cape.position.set(0, 0.24, -0.10); g.add(cape);
    mesh(cape, cylGeo(0.20, 0.31, 0.64, 14, true, Math.PI - 0.95, 1.9),
      mat(shade(primary, 0.7), { double: true }), 0, -0.32, 0.02, { shadow: true });
    sway.push({ node: cape, base: 0, amp: 0.05, phase: 0 });
    if (item.id === 'guardian-ceremony-coat') { // sun disc on the chest
      mesh(g, cylGeo(0.052, 0.052, 0.018, 16), A, 0, 0.13, 0.144, { r: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        box(g, A, Math.cos(a) * 0.075, 0.13 + Math.sin(a) * 0.075, 0.142, 0.014, 0.04, 0.01, { r: [0, 0, a - Math.PI / 2] });
      }
    }
  } else if (item.style === 3) { // poncho: wide cone, hem band, fringe, diamonds
    mesh(g, cylGeo(0.13, 0.37, 0.5, 18, true), mat(primary, { double: true }),
      0, 0.02, 0, { s: [1, 1, 0.86], shadow: true });
    mesh(g, torusGeo(0.368, 0.02), A, 0, -0.225, 0, { r: [Math.PI / 2, 0, 0], s: [1, 0.86, 1], shadow: true });
    mesh(g, torusGeo(0.092, 0.026), A, 0, 0.252, 0.01, { r: [1.35, 0, 0], shadow: true });
    for (const sx of [-0.13, 0.13]) for (const [sy, sz] of [[0.02, 0.192], [-0.11, 0.248]]) {
      box(g, A, sx, sy, sz, 0.055, 0.055, 0.012, { r: [-0.45, sx > 0 ? 0.3 : -0.3, Math.PI / 4] });
    }
    const fringe = new THREE.Group(); fringe.position.set(0, -0.235, 0); g.add(fringe);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      box(fringe, i % 2 ? A : D, Math.sin(a) * 0.36, -0.04, Math.cos(a) * 0.31, 0.016, 0.085, 0.01, { r: [Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25] });
    }
    sway.push({ node: fringe, base: 0, amp: 0.06, phase: 2.1 });
  } else if (item.style === 4) { // jacket: zipper, shoulder pads, hem band
    box(g, A, 0, 0.02, 0.142, 0.028, 0.38, 0.016);
    mesh(g, torusGeo(0.095, 0.028), D, 0, 0.262, 0.008, { r: [1.32, 0, 0], shadow: true });
    mesh(g, cylGeo(0.16, 0.164, 0.055, 16), D, 0, -0.185, 0, { s: [1, 1, 0.82], shadow: true });
    for (const s of [-1, 1]) {
      ball(g, P, s * 0.202, 0.238, 0, 0.082, 0.05, 0.084);
      box(g, A, s * 0.202, 0.278, 0, 0.09, 0.018, 0.066, { r: [0, 0, -s * 0.15] });
      box(g, D, s * 0.098, -0.06, 0.13, 0.08, 0.06, 0.02, { r: [0, -s * 0.3, 0] });
    }
  } else if (cloak) { // cloak: mantle, hood, long back cape, clasp
    mesh(g, cylGeo(0.14, 0.29, 0.22, 16, true), mat(primary, { double: true }),
      0, 0.16, 0, { s: [1, 1, 0.86], shadow: true });
    mesh(g, coneGeo(0.165, 0.32, 14, true), mat(primary, { double: true }),
      0, 0.34, -0.15, { r: [-0.5, 0, 0], shadow: true });
    ball(g, A, 0, 0.215, 0.142, 0.026, 0.026, 0.026, false);
    const cape = new THREE.Group(); cape.position.set(0, 0.26, -0.09); g.add(cape);
    mesh(cape, cylGeo(0.21, 0.345, 0.80, 14, true, Math.PI - 1.05, 2.1),
      mat(primary, { double: true }), 0, -0.40, 0.02, { shadow: true });
    mesh(cape, cylGeo(0.345, 0.345, 0.035, 14, true, Math.PI - 1.05, 2.1),
      mat(accent, { double: true }), 0, -0.79, 0.02);
    sway.push({ node: cape, base: 0, amp: 0.055, phase: 0.6 });
    if (item.id === 'bigfoot-forest-cloak') { // shaggy fur collar
      mesh(g, torusGeo(0.125, 0.05), mat(0x4a3422), 0, 0.255, -0.01, { r: [1.35, 0, 0], shadow: true });
    }
  }
  // Sleeves on the shoulder pivots (vests get a short shirt sleeve in the
  // underlayer colour; ponchos get stubs).
  if (vest) {
    for (const side of ['L', 'R']) {
      const sg = new THREE.Group(); h.shoulders[side].add(sg); nodes.push(sg);
      ball(sg, D, 0, -0.015, 0, 0.074, 0.064, 0.074);
      mesh(sg, cylGeo(0.07, 0.066, 0.21, 12), D, 0, -0.1, 0, { s: [1, 1, 1.06], shadow: true });
      mesh(sg, torusGeo(0.064, 0.013), A, 0, -0.2, 0, { r: [Math.PI / 2, 0, 0], s: [1, 1.06, 1] });
    }
  } else {
    for (const side of ['L', 'R']) {
      const sg = new THREE.Group(); h.shoulders[side].add(sg); nodes.push(sg);
      if (item.style === 3) {
        mesh(sg, coneGeo(0.115, 0.19, 12, true), mat(primary, { double: true }), 0, -0.1, 0, { shadow: true });
        mesh(sg, torusGeo(0.112, 0.014), A, 0, -0.19, 0, { r: [Math.PI / 2, 0, 0] });
      } else {
        ball(sg, P, 0, -0.015, 0, 0.074, 0.064, 0.074); // shoulder cap into torso shell
        mesh(sg, cylGeo(0.072, 0.056, 0.3, 12), P, 0, -0.14, 0, { s: [1, 1, 1.06], shadow: true });
        mesh(sg, torusGeo(0.058, 0.014), A, 0, -0.285, 0, { r: [Math.PI / 2, 0, 0], s: [1, 1.06, 1] });
        if (item.style === 2 || item.style === 4) ball(sg, D, 0, -0.17, -0.052, 0.046, 0.066, 0.028, false);
      }
    }
  }
  return nodes;
}

function buildPants(h, item, sway) {
  const [primary, accent] = item.colors;
  const P = mat(primary), A = mat(accent, { glow: item.glow });
  const D = mat(shade(primary, 0.55)), AD = mat(shade(accent, 0.62));
  const nodes = [];
  const g = new THREE.Group(); h.pelvis.add(g); nodes.push(g);
  ball(g, P, 0, -0.02, 0, 0.178, 0.128, 0.142);                            // hip shell
  mesh(g, cylGeo(0.168, 0.172, 0.065, 16), D, 0, 0.075, 0, { s: [1, 1, 0.84], shadow: true }); // belt
  box(g, A, 0, 0.075, 0.144, 0.065, 0.045, 0.018);                          // buckle
  if (item.style === 3) { // waders: chest bib + straps over the top
    box(g, P, 0, 0.20, 0.15, 0.25, 0.33, 0.03, { r: [-0.05, 0, 0], shadow: true });
    box(g, A, 0, 0.22, 0.17, 0.13, 0.1, 0.015);
    for (const s of [-1, 1]) box(g, A, s * 0.085, 0.43, 0.14, 0.045, 0.17, 0.015, { r: [-0.12, 0, 0] });
  }
  const shorts = item.style === 4;
  for (const [side, s] of [['L', -1], ['R', 1]]) {
    const hip = new THREE.Group(); h.hips[side].add(hip); nodes.push(hip);
    const thighLen = shorts ? 0.25 : 0.43;
    const baggy = item.style === 5 ? 0.012 : 0;
    mesh(hip, cylGeo(0.094 + baggy, (shorts ? 0.082 : 0.072) + baggy * 0.4, thighLen, 12),
      item.style === 1 ? AD : P, 0, -thighLen / 2, 0, { s: [1, 1, 1.08], shadow: true });
    if (shorts) {
      mesh(hip, torusGeo(0.082, 0.017), A, 0, -0.25, 0, { r: [Math.PI / 2, 0, 0], s: [1, 1.08, 1] });
      box(hip, D, s * 0.068, -0.10, 0.052, 0.07, 0.09, 0.02, { r: [0, -s * 0.5, 0] });
      const skinM = mat(0xf2be9b, { rough: 0.6 }); // bare leg below the hem
      mesh(hip, cylGeo(0.072, 0.058, 0.2, 12), skinM, 0, -0.33, 0, { s: [1, 1, 1.08], shadow: true });
      const shin = new THREE.Group(); h.knees[side].add(shin); nodes.push(shin);
      mesh(shin, cylGeo(0.064, 0.044, 0.38, 12), skinM, 0, -0.19, 0, { s: [1, 1, 1.08], shadow: true });
    } else if (item.style === 1) { // chaps: leather outer panel + fringe over denim
      box(hip, P, s * 0.082, -0.21, 0, 0.035, 0.42, 0.165, { shadow: true });
      for (const z of [-0.065, 0, 0.065]) box(hip, A, s * 0.104, -0.22, z, 0.012, 0.36, 0.02);
      for (let i = 0; i < 3; i++) ball(hip, A, s * 0.102, -0.08 - i * 0.14, 0.05, 0.016, 0.016, 0.016, false);
    } else if (item.style === 2) { // cargo: bellows pocket + flap
      box(hip, D, s * 0.094, -0.21, 0.01, 0.04, 0.14, 0.115, { shadow: true });
      box(hip, A, s * 0.098, -0.135, 0.01, 0.045, 0.035, 0.12);
    } else if (item.style === 0) { // jeans: stitch lines
      for (const x of [-0.032, 0.032]) box(hip, A, x, -0.21, 0.084, 0.009, 0.37, 0.006);
    } else if (item.style === 3) { // waders: reinforced knee band
      mesh(hip, torusGeo(0.084, 0.018), A, 0, -0.40, 0, { r: [Math.PI / 2, 0, 0], s: [1, 1.08, 1] });
    }
    if (shorts) continue;
    const knee = new THREE.Group(); h.knees[side].add(knee); nodes.push(knee);
    const shinR = item.style === 3 ? [0.082, 0.066] : item.style === 5 ? [0.058, 0.049] : [0.068, 0.052];
    mesh(knee, cylGeo(shinR[0], shinR[1], 0.40, 12),
      item.style === 1 ? AD : P, 0, -0.195, 0, { s: [1, 1, 1.06], shadow: true });
    if (item.style === 1) {
      box(knee, P, s * 0.068, -0.19, 0, 0.032, 0.38, 0.14, { shadow: true });
      for (const z of [-0.055, 0.055]) box(knee, A, s * 0.086, -0.20, z, 0.012, 0.32, 0.02);
    } else if (item.style === 2) {
      box(knee, D, s * 0.068, -0.16, 0.01, 0.035, 0.11, 0.095);
      box(knee, A, s * 0.071, -0.10, 0.01, 0.04, 0.03, 0.1);
    } else if (item.style === 5) { // breeches: knee band where they tuck in
      mesh(knee, torusGeo(0.064, 0.018), A, 0, -0.03, 0, { r: [Math.PI / 2, 0, 0], s: [1, 1.06, 1] });
    } else { // jeans / waders cuff
      mesh(knee, torusGeo(shinR[1] + 0.006, 0.016), A, 0, -0.365, 0, { r: [Math.PI / 2, 0, 0], s: [1, 1.06, 1] });
    }
  }
  return nodes;
}

function buildShoes(h, item) {
  const [primary, accent] = item.colors;
  const P = mat(primary), A = mat(accent, { glow: item.glow });
  const D = mat(shade(primary, 0.5));
  const sole = mat(0x2c1c10, { rough: 0.95 });
  const metal = mat(0xd8d8e0, { metal: 0.85, rough: 0.3 });
  const nodes = [];
  const shaftH = [0.27, 0.17, 0, 0.29, 0.25, 0.11][item.style];
  const shaftR = [0.064, 0.066, 0, 0.064, 0.08, 0.058][item.style];
  for (const side of ['L', 'R']) {
    const g = new THREE.Group(); g.position.y = 0.018; h.ankles[side].add(g); nodes.push(g);
    const wide = item.style === 4 ? 0.122 : 0.11;
    box(g, sole, 0, -0.092, 0.035, wide, 0.032, 0.32);
    if (item.style === 2) { // sandal: skin ankle over the base boot shaft
      mesh(g, cylGeo(0.05, 0.057, 0.17, 12), mat(0xf2be9b, { rough: 0.6 }), 0, 0.055, -0.005,
        { s: [1, 1, 1.08], shadow: true });
      box(g, P, 0, -0.068, 0.035, 0.104, 0.045, 0.3, { shadow: true });
      box(g, A, 0, -0.028, 0.115, 0.11, 0.022, 0.055, { r: [0.25, 0, 0] });
      box(g, A, 0, -0.012, 0.01, 0.11, 0.022, 0.055, { r: [-0.15, 0, 0] });
      mesh(g, torusGeo(0.056, 0.013), A, 0, 0.045, -0.005, { r: [Math.PI / 2, 0, 0] });
      ball(g, A, 0, -0.02, 0.145, 0.02, 0.014, 0.02, false);
      continue;
    }
    box(g, P, 0, -0.045, 0.02, wide - 0.002, 0.098, 0.28, { shadow: true }); // foot
    ball(g, item.style === 1 ? D : P, 0, -0.055, 0.125, 0.054, 0.046, 0.06); // toe cap
    box(g, D, 0, -0.072, -0.085, 0.1, 0.072, 0.07);                            // heel
    mesh(g, cylGeo(shaftR, shaftR + 0.008, shaftH, 12), P, 0, shaftH / 2 - 0.01, -0.005,
      { s: [1, 1, 1.08], shadow: true });                                     // shaft
    if (item.style === 4) { // fur / cuff roll on tall boots
      mesh(g, torusGeo(shaftR + 0.006, 0.03), A, 0, shaftH - 0.015, -0.005,
        { r: [Math.PI / 2, 0, 0], s: [1, 1.08, 1], shadow: true });
    } else {
      mesh(g, torusGeo(shaftR + 0.005, 0.014), A, 0, shaftH - 0.012, -0.005,
        { r: [Math.PI / 2, 0, 0], s: [1, 1.08, 1] });
    }
    if (item.style === 0 || item.style === 3) { // cowboy pull straps + spur
      for (const s of [-1, 1]) box(g, A, s * (shaftR + 0.004), shaftH - 0.045, -0.005, 0.012, 0.07, 0.035);
      const big = item.style === 3;
      mesh(g, cylGeo(0.008, 0.008, 0.07, 8), metal, 0, -0.018, -0.135, { r: [Math.PI / 2, 0, 0] });
      const star = big ? 0.072 : 0.052;
      box(g, big ? A : metal, 0, -0.018, -0.175, star, star, 0.009, { r: [0, 0, Math.PI / 4] });
      box(g, big ? A : metal, 0, -0.018, -0.175, star, star, 0.009);
    }
    if (item.style === 1) { // hiking laces
      for (let i = 0; i < 3; i++) box(g, A, 0, 0.03 + i * 0.045, shaftR + 0.002, 0.07, 0.014, 0.012, { r: [-0.2, 0, 0] });
    }
    if (item.style === 5) { // festival: pointed toe, jewel, ribbon
      mesh(g, coneGeo(0.042, 0.11, 10), P, 0, -0.06, 0.2, { r: [Math.PI / 2, 0, 0], s: [1, 1, 0.72], shadow: true });
      ball(g, A, 0, 0.055, shaftR + 0.008, 0.02, 0.02, 0.014, false);
      box(g, A, 0, -0.005, 0.1, 0.115, 0.02, 0.04, { r: [0.3, 0, 0] });
    }
    if (item.id === 'tavern-dice-boots') { // dice pips up the shaft front
      const pips = [[0, 0.20], [-0.032, 0.145], [0.032, 0.145], [-0.032, 0.09], [0.032, 0.09], [0, 0.035]];
      for (const [x, y] of pips) ball(g, mat(0xf8f4e8), x, y, shaftR + 0.006, 0.0115, 0.0115, 0.0115, false);
    }
  }
  return nodes;
}

function buildHat(h, item, sway) {
  const [primary, accent] = item.colors;
  const P = mat(primary), A = mat(accent, { glow: item.glow });
  const D = mat(shade(primary, 0.6));
  const g = new THREE.Group();
  g.position.set(0, [0.112, 0.13, 0.112, 0.122, 0.112, 0.125][item.style], 0.005);
  g.rotation.x = 0.04;
  h.headPivot.add(g);
  const bs = 0.92 + item.variant * 0.045;                    // brim width varies
  const cs = 0.9 + ((item.variant * 2) % 5) * 0.055;        // crown height varies
  if (item.style === 0) { // cowboy: wide brim, curled sides, dented crown
    mesh(g, cylGeo(0.248 * bs, 0.248 * bs, 0.016, 20), P, 0, 0, 0, { s: [1, 1, 0.94], shadow: true });
    for (const s of [-1, 1]) {
      box(g, P, s * 0.232 * bs, 0.036, 0, 0.09, 0.014, 0.19, { r: [0, 0, -s * 0.55], shadow: true });
    }
    mesh(g, cylGeo(0.108, 0.132, 0.15 * cs, 16), P, 0, 0.075 * cs, 0, { s: [1, 1, 1.05], shadow: true });
    ball(g, D, 0, 0.142 * cs, 0, 0.095, 0.02, 0.095);
    mesh(g, cylGeo(0.135, 0.137, 0.042, 16), A, 0, 0.026, 0, { s: [1, 1, 1.05] });
    if (item.id === 'tavern-ace-hat') { // playing card tucked in the band
      box(g, mat(0xf8f4e8), 0.105, 0.075, 0.092, 0.056, 0.082, 0.006, { r: [0, 0.55, -0.16] });
      ball(g, mat(0xc22e2e), 0.118, 0.085, 0.108, 0.011, 0.014, 0.006, false);
    }
  } else if (item.style === 1) { // cap: dome + front peak
    ball(g, P, 0, 0.012, -0.005, 0.138, 0.102, 0.144);
    mesh(g, cylGeo(0.14, 0.143, 0.045, 16), D, 0, -0.04, -0.005, { s: [1, 1, 1.04], shadow: true }); // cap band
    mesh(g, cylGeo(0.175 * bs, 0.175 * bs, 0.015, 18, false, -1.15, 2.3), A, 0, -0.008, 0.05,
      { r: [0.1, 0, 0], shadow: true });
    ball(g, A, 0, 0.118, -0.005, 0.022, 0.016, 0.022, false);
    box(g, D, 0, 0.0, -0.148, 0.09, 0.035, 0.015);
  } else if (item.style === 2) { // straw: widest flat brim, low crown
    mesh(g, cylGeo(0.278 * bs, 0.278 * bs, 0.012, 22), P, 0, 0, 0, { s: [1, 1, 0.95], shadow: true });
    mesh(g, torusGeo(0.278 * bs, 0.009), A, 0, 0, 0, { r: [Math.PI / 2, 0, 0], s: [1, 0.95, 1] });
    mesh(g, cylGeo(0.116, 0.132, 0.098 * cs, 16), P, 0, 0.049 * cs, 0, { s: [1, 1, 1.05], shadow: true });
    mesh(g, cylGeo(0.135, 0.137, 0.038, 16), A, 0, 0.024, 0, { s: [1, 1, 1.05] });
    if (item.set === 'festival') { // flower cluster on the band
      for (let i = 0; i < 3; i++) {
        ball(g, i === 1 ? mat(0xf8f4e8) : A, 0.125, 0.035 + (i - 1) * 0.03, 0.055 - Math.abs(i - 1) * 0.035,
          0.026, 0.026, 0.02, false);
      }
    }
  } else if (item.style === 3) { // bucket / fishing: sloping down brim
    mesh(g, cylGeo(0.136, 0.208 * bs, 0.078, 18, true), mat(primary, { double: true }),
      0, -0.018, 0, { s: [1, 1, 0.95], shadow: true });
    mesh(g, cylGeo(0.12, 0.137, 0.132 * cs, 16), P, 0, 0.066 * cs, 0, { s: [1, 1, 1.05], shadow: true });
    mesh(g, cylGeo(0.14, 0.142, 0.04, 16), A, 0, 0.026, 0, { s: [1, 1, 1.05] });
    if (item.id === 'snowline-fur-trim-hat') {
      mesh(g, torusGeo(0.142, 0.032), A, 0, 0.005, 0, { r: [Math.PI / 2, 0, 0], shadow: true });
    }
  } else if (item.style === 4) { // festival: tall crown, feather, jewel
    mesh(g, cylGeo(0.226 * bs, 0.226 * bs, 0.016, 20), P, 0, 0, 0, { s: [1, 1, 0.94], shadow: true });
    mesh(g, cylGeo(0.10, 0.13, 0.21 * cs, 16), P, 0, 0.105 * cs, 0, { s: [1, 1, 1.05], shadow: true });
    mesh(g, cylGeo(0.133, 0.135, 0.052, 16), A, 0, 0.032, 0, { s: [1, 1, 1.05] });
    ball(g, A, 0, 0.035, 0.138, 0.024, 0.03, 0.016, false);
    const feather = new THREE.Group(); feather.position.set(0.105, 0.06, -0.02); g.add(feather);
    mesh(feather, coneGeo(0.03, 0.26, 8), A, 0.035, 0.11, 0, { r: [0, 0, -0.42], s: [1, 1, 0.35], shadow: true });
    sway.push({ node: feather, base: 0, amp: 0.09, phase: 3.4 });
    if (item.id === 'white-stag-antler-hat') { // antlers instead of a plain feather look
      const bone = mat(0xe8e0c4);
      for (const s of [-1, 1]) {
        mesh(g, coneGeo(0.02, 0.27, 8), bone, s * 0.13, 0.24, -0.02, { r: [0, 0, -s * 0.55], shadow: true });
        mesh(g, coneGeo(0.013, 0.13, 8), bone, s * 0.185, 0.30, 0.01, { r: [0.3, 0, -s * 1.0] });
      }
    }
  } else { // knit cap / hood: dome, cuff band, pom (or hood ears)
    const hood = item.id === 'forest-giant-hood';
    ball(g, P, 0, 0.018, -0.008, hood ? 0.162 : 0.142, hood ? 0.135 : 0.11, hood ? 0.168 : 0.148);
    mesh(g, cylGeo(hood ? 0.153 : 0.144, hood ? 0.156 : 0.147, 0.056, 16), hood ? D : A, 0, -0.012, -0.004,
      { s: [1, 1, 1.03], shadow: true });
    if (hood) {
      for (const s of [-1, 1]) {
        mesh(g, coneGeo(0.038, 0.11, 8), P, s * 0.105, 0.135, -0.01, { r: [0, 0, -s * 0.45], shadow: true });
      }
    } else {
      ball(g, A, 0, 0.14, -0.008, 0.046, 0.046, 0.046, false);
    }
  }
  return [g];
}

const BUILDERS = { top: buildTop, pants: buildPants, shoes: buildShoes, hat: buildHat };
const hexCss = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createWardrobe(ctx) {
  const group = new THREE.Group();
  const store = ctx.store || (ctx.store = {});

  // ---- sanitise persisted wardrobe state ----
  const raw = (store.wardrobe && typeof store.wardrobe === 'object') ? store.wardrobe : {};
  const owned = new Set(Array.isArray(raw.owned)
    ? raw.owned.filter((id) => BY_ID.has(id)) : []);
  for (const slot of SLOTS) owned.add(STARTERS[slot]);
  const equipped = {};
  for (const slot of SLOTS) {
    const id = raw.equipped && raw.equipped[slot];
    equipped[slot] = (BY_ID.has(id) && BY_ID.get(id).slot === slot && owned.has(id))
      ? id : STARTERS[slot];
  }
  const presets = [0, 1, 2].map((i) => {
    const p = Array.isArray(raw.presets) ? raw.presets[i] : null;
    if (!p || typeof p !== 'object') return null;
    const clean = {};
    for (const slot of SLOTS) {
      clean[slot] = (BY_ID.has(p[slot]) && BY_ID.get(p[slot]).slot === slot)
        ? p[slot] : equipped[slot];
    }
    return clean;
  });
  function persist() {
    store.wardrobe = {
      owned: [...owned], equipped: { ...equipped },
      presets: presets.map((p) => (p ? { ...p } : null)),
    };
    if (!ctx.shot && typeof ctx.save === 'function') {
      try { ctx.save(); } catch (e) { /* save is best-effort */ }
    }
  }

  // ---- outfit overlays on every rig ----
  let overlayNodes = [];
  let swayNodes = [];
  function humanoids() {
    const rigs = (ctx.player && ctx.player.rigs) || {};
    return ['walk', 'glide', 'rover']
      .map((k) => rigs[k] && rigs[k].userData && rigs[k].userData.humanoid)
      .filter((h) => h && h.chest && h.pelvis && h.headPivot && h.shoulders && h.hips && h.knees && h.ankles);
  }
  function applyOutfit() {
    for (const n of overlayNodes) if (n.parent) n.parent.remove(n);
    overlayNodes = [];
    swayNodes = [];
    for (const h of humanoids()) {
      for (const slot of SLOTS) {
        const item = BY_ID.get(equipped[slot]);
        if (item) overlayNodes.push(...BUILDERS[slot](h, item, swayNodes));
      }
    }
    publishTotals();
  }

  function totals() {
    const t = { weather: 0, ride: 0, stealth: 0, fish: 0, courier: 0 };
    const sets = {};
    for (const slot of SLOTS) {
      const item = BY_ID.get(equipped[slot]);
      if (!item) continue;
      for (const k of STAT_KEYS) t[k] += item.stats[k];
      if (item.set !== 'none') sets[item.set] = (sets[item.set] || 0) + 1;
    }
    let setBonus = null;
    for (const [set, count] of Object.entries(sets)) {
      if (count >= 3) setBonus = { set, count };
    }
    return { ...t, sets, setBonus };
  }
  function publishTotals() {
    // Honest integration points: predator/fishing/courier systems may read
    // these totals; the effects applied inside this module are documented
    // in the panel (stamina / rain / slow HP regen).
    const t = totals();
    if (ctx.state) {
      ctx.state.wardrobeStealth = t.stealth;
      ctx.state.wardrobeFish = t.fish;
      ctx.state.wardrobeCourier = t.courier;
      ctx.state.wardrobeWeather = t.weather;
      ctx.state.wardrobeRide = t.ride;
    }
    return t;
  }

  function equip(id, opts = {}) {
    const item = BY_ID.get(id);
    if (!item || !owned.has(id)) return false;
    equipped[item.slot] = id;
    applyOutfit();
    persist();
    if (!opts.quiet && typeof ctx.say === 'function') ctx.say(`Equipped ${item.name}`, 2600);
    return true;
  }
  function grant(id, opts = {}) {
    const item = BY_ID.get(id);
    if (!item) return false;
    if (owned.has(id)) {
      if (!opts.quiet && typeof ctx.say === 'function') {
        ctx.say(`Already in your wardrobe: ${item.name}`, 3000);
      }
      return true;
    }
    owned.add(id);
    persist();
    if (!opts.quiet && typeof ctx.say === 'function') {
      ctx.say(`New clothing: ${item.name} (${SLOT_LABEL[item.slot].slice(0, -1)}) — press O to wear it`, 5200);
    }
    rerender();
    return true;
  }

  // ---- panel UI (side-docked by host; root keeps the 520px contract) ----
  const view = { mode: 'wardrobe', tab: 'top', villageId: null };
  let panelRoot = null;
  const statsLine = (item) => STAT_KEYS
    .filter((k) => item.stats[k] > 0)
    .map((k) => `${STAT_LABEL[k]} +${item.stats[k]}`).join(' · ') || 'No stat bonus';
  const swatches = (item) => item.colors.map((c) =>
    `<span style="display:inline-block;width:18px;height:18px;border-radius:50%;` +
    `background:${hexCss(c)};border:2px solid rgba(255,243,214,.7);vertical-align:-4px;margin-right:3px"></span>`).join('');

  function itemCard(item, actionHtml) {
    const r = RARITY[item.rarity];
    const isEquipped = equipped[item.slot] === item.id;
    return `<div class="card" style="margin:0;border-left:5px solid ${r.color}">` +
      `<div>${swatches(item)}<b>${esc(item.name)}</b></div>` +
      `<div class="muted"><span style="color:${r.color};font-weight:800">${r.name}</span>` +
      ` · ${esc(SET_LABEL[item.set])} set · ${esc(SOURCE_LABEL[item.source])}</div>` +
      `<div class="muted">${statsLine(item)}</div>` +
      `<div style="margin-top:6px">${isEquipped
        ? '<span class="gold">Wearing now</span>' : actionHtml}</div></div>`;
  }

  function headerHtml() {
    const t = totals();
    const chips = STAT_KEYS.map((k) =>
      `<span style="display:inline-block;background:rgba(255,255,255,.09);border:1px solid rgba(244,196,78,.5);` +
      `border-radius:999px;padding:2px 10px;margin:2px 4px 2px 0">${STAT_LABEL[k]} <b>${t[k]}</b></span>`).join('');
    const setText = t.setBonus
      ? `<span class="gold">${esc(SET_LABEL[t.setBonus.set])} set bonus active (${t.setBonus.count} pieces): +1.5 stamina/s.</span>`
      : 'Wear 3+ pieces of one set for its set bonus (+1.5 stamina/s).';
    const wearing = SLOTS.map((slot) => {
      const item = BY_ID.get(equipped[slot]);
      return `<div>${swatches(item)}<b>${SLOT_LABEL[slot].slice(0, -1)}:</b> ${esc(item.name)}</div>`;
    }).join('');
    return `<div class="card"><div>${chips}</div><p>${setText}</p>${wearing}` +
      `<p class="muted">Real effects: Ride+Courier add +0.25 stamina/s per point. ` +
      `Weather 3+ restores stamina in rain/storm (+0.8/s per Weather point, max +6/s), ` +
      `so wet-weather drain bites less. Weather 6+ slowly mends you (+1 HP per 20s). ` +
      `Stealth, Fish and Courier totals are published for the predator, fishing and ` +
      `courier systems to read. Collection: <b>${owned.size} / 120</b> pieces.</p></div>`;
  }

  function wardrobeHtml() {
    const tabs = SLOTS.map((slot) => {
      const count = WARDROBE_CATALOG.filter((it) => it.slot === slot && owned.has(it.id)).length;
      return `<button data-act="tab" data-id="${slot}"${view.tab === slot ? '' : ' class="ghost"'}>` +
        `${SLOT_LABEL[slot]} ${count}/30</button>`;
    }).join('');
    const mine = WARDROBE_CATALOG.filter((it) => it.slot === view.tab && owned.has(it.id));
    const missing = WARDROBE_CATALOG.filter((it) => it.slot === view.tab && !owned.has(it.id));
    const grid = mine.map((item) => itemCard(item,
      `<button data-act="equip" data-id="${item.id}">Wear it</button>`)).join('');
    const locked = missing.map((item) =>
      `<div class="muted" style="padding:3px 0">${swatches(item)}${esc(item.name)} — ` +
      `<span style="color:${RARITY[item.rarity].color}">${RARITY[item.rarity].name}</span> · ` +
      `${item.buyable ? `sold in ${esc(SOURCE_LABEL[item.source])}` : esc(SOURCE_LABEL[item.source])}</div>`).join('');
    const presetCards = presets.map((p, i) => {
      const label = p
        ? SLOTS.map((slot) => esc(BY_ID.get(p[slot]).name)).join('<br>')
        : '<span class="muted">Empty — save the outfit you are wearing.</span>';
      return `<div class="card" style="margin:0"><b>Preset ${i + 1}</b>` +
        `<div class="muted" style="margin:4px 0">${label}</div>` +
        `<button data-act="preset-save" data-id="${i}">Save current</button>` +
        (p ? `<button data-act="preset-load" data-id="${i}" class="ghost">Wear preset</button>` : '') +
        `</div>`;
    }).join('');
    return `<p class="muted">Every piece is worn live on your character — equip and look. ` +
      `Village shops sell their own specialty lines; quest, festival, tavern and legend ` +
      `pieces must be earned.</p>${headerHtml()}` +
      `<h3>Your ${SLOT_LABEL[view.tab].toLowerCase()}</h3><div>${tabs}</div>` +
      `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:8px;margin-top:8px">${grid}</div>` +
      `<h3>Still to collect (${missing.length})</h3>${locked || '<p class="muted">Complete set — every piece found.</p>'}` +
      `<h3>Outfit presets</h3>` +
      `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:8px">${presetCards}</div>`;
  }

  function shopHtml(villageId) {
    const daySeed = ctx.calendar
      ? (ctx.calendar.year * 372 + ctx.calendar.month * 31 + ctx.calendar.day) : 0;
    const local = WARDROBE_CATALOG.filter((it) => it.source === villageId);
    const pool = WARDROBE_CATALOG.filter((it) => it.buyable && it.source !== villageId);
    const rotating = [];
    for (let i = 0; i < 4 && pool.length; i++) {
      rotating.push(pool[(daySeed * 7 + i * 13 + villageId.length) % pool.length]);
    }
    const card = (item, tag) => itemCard(item, owned.has(item.id)
      ? `<button data-act="equip" data-id="${item.id}">Wear it</button> <span class="muted">already owned</span>`
      : `<button data-act="buy" data-id="${item.id}">Buy &amp; wear — ${item.price} SOL</button>` +
        (tag ? ` <span class="muted">${tag}</span>` : ''));
    const sol = ctx.state && Number.isFinite(ctx.state.sol) ? Math.floor(ctx.state.sol) : '?';
    const sort = (a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || a.rarity - b.rarity;
    return `<p class="muted">${esc(VILLAGES[villageId] || villageId)} specialty clothing. ` +
      `You carry <b>${sol} SOL</b>. Buying equips the piece at once so you can see it worn. ` +
      `Press O any time for your full wardrobe.</p>${headerHtml()}` +
      `<h3>${esc(VILLAGES[villageId] || villageId)} line (${local.length})</h3>` +
      `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:8px">` +
      `${[...local].sort(sort).map((it) => card(it)).join('')}</div>` +
      `<h3>Travelling stock — rotates daily</h3>` +
      `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:8px">` +
      `${rotating.map((it) => card(it, `from ${SOURCE_LABEL[it.source]}`)).join('')}</div>`;
  }

  function panelHtml() {
    const inner = view.mode === 'shop' && view.villageId
      ? shopHtml(view.villageId) : wardrobeHtml();
    return `<div style="width:min(520px,92vw);max-height:calc(100vh - 130px);overflow:auto;padding-right:4px">${inner}</div>`;
  }
  function rerender() {
    if (panelRoot && ctx.ui && ctx.ui.isOpen()) panelRoot.innerHTML = panelHtml();
  }
  function openPanel() {
    if (!ctx.ui) return;
    const title = view.mode === 'shop' && view.villageId
      ? `${VILLAGES[view.villageId] || view.villageId} Clothing Shop`
      : 'Wardrobe — 120 pieces';
    ctx.ui.open(title, panelHtml(), (root, close) => {
      panelRoot = root;
      root.addEventListener('click', (ev) => {
        const btn = ev.target.closest ? ev.target.closest('button[data-act]') : null;
        if (!btn) return;
        const { act, id } = btn.dataset;
        if (act === 'tab') { view.tab = id; rerender(); }
        else if (act === 'equip') { equip(id); rerender(); }
        else if (act === 'buy') {
          const item = BY_ID.get(id);
          if (!item || owned.has(id) || !item.buyable) { rerender(); return; }
          if (typeof ctx.spendSol === 'function' && ctx.spendSol(item.price, item.name)) {
            owned.add(id);
            equip(id, { quiet: true });
            if (typeof ctx.say === 'function') {
              ctx.say(`Bought & wearing ${item.name} (−${item.price} SOL)`, 4200);
            }
          }
          rerender();
        } else if (act === 'preset-save') {
          presets[Number(id)] = { ...equipped };
          persist();
          if (typeof ctx.say === 'function') ctx.say(`Outfit saved to preset ${Number(id) + 1}`, 3000);
          rerender();
        } else if (act === 'preset-load') {
          const p = presets[Number(id)];
          if (p) {
            let worn = 0;
            for (const slot of SLOTS) if (owned.has(p[slot])) { equipped[slot] = p[slot]; worn += 1; }
            applyOutfit();
            persist();
            if (typeof ctx.say === 'function') {
              ctx.say(worn === 4 ? `Wearing preset ${Number(id) + 1}`
                : `Preset ${Number(id) + 1}: ${worn}/4 pieces owned and worn`, 3600);
            }
          }
          rerender();
        } else if (act === 'close') close();
      });
    });
  }

  function openShop(villageId) {
    if (!VILLAGES[villageId]) { // unknown id: fall back to the wardrobe
      view.mode = 'wardrobe'; view.villageId = null;
    } else {
      view.mode = 'shop'; view.villageId = villageId;
    }
    openPanel();
  }

  // ---- per-frame: sway cloth, apply documented stat effects ----
  let hpRegenAcc = 0;
  function step(dt, elapsed) {
    if (!overlayNodes.length || overlayNodes.some((n) => !n.parent)) applyOutfit();
    const t = elapsed || 0;
    for (const s of swayNodes) s.node.rotation.x = s.base + Math.sin(t * 2.1 + s.phase) * s.amp;
    if (!(dt > 0) || !ctx.state) return;
    const st = ctx.state;
    const tot = totals();
    if (Number.isFinite(st.stamina) && st.stamina < 100) {
      let regen = (tot.ride + tot.courier) * 0.25;
      if (tot.setBonus) regen += 1.5;
      const weather = ctx.calendar && ctx.calendar.weather;
      if (tot.weather >= 3 && (weather === 'Rain' || weather === 'Storm')) {
        regen += Math.min(6, tot.weather * 0.8);
      }
      if (regen > 0) st.stamina = Math.min(100, st.stamina + regen * dt);
    }
    if (tot.weather >= 6 && Number.isFinite(st.hp) && st.hp < 100) {
      hpRegenAcc += dt;
      if (hpRegenAcc >= 20) {
        hpRegenAcc = 0;
        if (typeof ctx.heal === 'function') ctx.heal(1);
        else st.hp = Math.min(100, st.hp + 1);
      }
    } else {
      hpRegenAcc = 0;
    }
  }

  function stage(name) {
    if (name !== 'wardrobe') return null;
    // Striking festival set, granted for staging only (persist() is a
    // no-save in shot mode, so a screenshot never writes the real save).
    for (const slot of SLOTS) {
      const piece = WARDROBE_CATALOG.find((it) => it.slot === slot && it.set === 'festival'
        && it.source === 'festival' && it.rarity === 3);
      if (piece) { owned.add(piece.id); equipped[slot] = piece.id; }
    }
    applyOutfit();
    view.mode = 'wardrobe'; view.tab = 'top'; view.villageId = null;
    // No panel in staging: festival outfit shown in the living market instead.
    const pos = { x: 146, z: 80 };
    const heading = ctx.state && Number.isFinite(ctx.state.heading) ? ctx.state.heading : 0;
    return {
      pos: [pos.x, pos.z], heading, mode: 'walk', pose: 'stand', expression: 'warm',
      camYaw: heading + Math.PI - 0.5, camPitch: 0.1, camDist: 6.5, camLook: 1.4,
      camHeight: 0.3, camSide: 0.85, fov: 46, phase: 1,
      objective: 'Wardrobe — 120 pieces, every piece visible',
    };
  }

  applyOutfit();
  persist();

  return {
    group,
    step,
    // No world prop of its own: shops open via openShop (villages module),
    // the wardrobe via Key O. Returning null keeps host interact honest.
    interact: () => null,
    key(code) {
      if (code !== 'KeyO') return false;
      if (ctx.ui && ctx.ui.isOpen()) ctx.ui.close();
      else { view.mode = 'wardrobe'; view.villageId = null; openPanel(); }
      return true;
    },
    openShop,
    grant,
    stage,
    debug: {
      counts: {
        top: WARDROBE_CATALOG.filter((it) => it.slot === 'top').length,
        pants: WARDROBE_CATALOG.filter((it) => it.slot === 'pants').length,
        shoes: WARDROBE_CATALOG.filter((it) => it.slot === 'shoes').length,
        hat: WARDROBE_CATALOG.filter((it) => it.slot === 'hat').length,
        total: WARDROBE_CATALOG.length,
      },
      owned: () => [...owned],
      equipped: () => ({ ...equipped }),
      totals,
      catalog: () => WARDROBE_CATALOG.map((it) => ({ ...it, stats: { ...it.stats } })),
      // Debug convenience: grants first so any piece can be previewed.
      equip(id) { return grant(id, { quiet: true }) && equip(id, { quiet: true }); },
      grantAll() {
        for (const it of WARDROBE_CATALOG) owned.add(it.id);
        persist();
        rerender();
        return owned.size;
      },
      overlayCount: () => overlayNodes.length,
    },
  };
}
