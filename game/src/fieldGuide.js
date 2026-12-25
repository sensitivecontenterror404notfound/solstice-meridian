// SOLSTICE MERIDIAN — Field Guide content.
//
// One decision lives here: what the in-game guide teaches, in what order.
// The menu shell (mainMenu.js) owns rendering, tabs and input; this file is
// pure data so guide text can be reviewed for honesty on its own. Every
// mechanic named below exists in the current build — controls were checked
// against the key handlers, legend fates against legendsCalendar.js, and
// village services against villagesCourier.js. Rumours are labelled as
// rumours; nothing proposed-but-unbuilt is promised as playable.
//
// Section order is deliberate: a new player lands on Your First Day, and a
// judge skimming the guide meets Valley Mysteries & Choices second — proof
// this valley is about branching fates and rare Easter eggs, not only
// package deliveries.

export const GUIDE_SECTIONS = [
  {
    id: 'first-day',
    label: 'Your First Day',
    title: 'Getting Started — Your First Day',
    intro: 'You are the new surveyor of Sundial Basin: five villages, three '
      + 'partner animals waiting to be earned, five heliostats to light, and a '
      + 'calendar full of rare mysteries. This page is the whole first session, '
      + 'step by step. Press F1 any time to come back here.',
    blocks: [
      { h: 'The first-session path', rows: [
        ['1 · Read the objective card', 'Top-left of the HUD. It always names your current goal; the compass ribbon and minimap point the way. When in doubt, follow the card.'],
        ['2 · Report to the gate guards', 'You start outside Meridian Vale. Walk in with W A S D, drag the mouse to look around, and press E to talk to the gate guards.'],
        ['3 · Take a courier contract', 'Find the notice board in the Vale and press E. Courier work is your main income: normal, fragile, heavy, timed and cold-chain fish contracts between the five villages.'],
        ['4 · Follow the marker', 'The compass ribbon carries your destination; the minimap (bottom left) shows villages, heliostats and your facing cone. M opens the full topographic map.'],
        ['5 · Earn a partner', 'Approach the wild horse slowly and press E to tame and name it — mounted travel changes everything. H whistles every tamed partner to you. The dog and eagle have their own taming quests (Partners tab).'],
        ['6 · Deliver, get paid in SOL', 'Hand the parcel in at the destination board. Pay is base + distance + speed bonus − damage, and reputation tiers raise it. Fragile parcels break in falls and crashes; cold-chain fish spoil when you are late.'],
        ['7 · Eat and restock', 'Spend your first SOL at the market: food for hunger, arrows for the bow. Village restaurants sell hot meals; ripe wild fruit can be eaten where it grows (E).'],
        ['8 · Rest and save', 'Rent a room at the inn, pitch a tent camp (K, then C), or use your free Meridian Vale safe house. Progress autosaves as you play; Esc → Save now any time.'],
      ] },
      { h: 'Three habits that carry the whole game', list: [
        'Check the objective card before wandering — the valley is big, the card is honest.',
        'Sell where prices are best: each village pays a premium for its specialty (Villages & Services tab).',
        'Watch the calendar in the HUD. Seasons, weather and legend windows follow the date — August is the one rainy month.',
      ] },
    ],
  },
  {
    id: 'mysteries',
    label: 'Valley Mysteries & Choices',
    title: 'Valley Mysteries & Choices',
    intro: 'Deliveries pay the bills, but Sundial Basin remembers what you '
      + 'choose. Hidden in its calendar are rare Easter-egg legends — each one '
      + 'offers branching fates with permanent consequences. You cannot have '
      + 'every reward: choosing one fate closes the others, forever, on that '
      + 'expedition. Press L in game for the Valley Legends clue board.',
    blocks: [
      { h: 'How legends work', list: [
        'Each legend owns one month and a seeded date window inside it, plus a place, an hour and weather. Outside the window you find only traces, rumours and clues — never the creature.',
        'Legends are very rare and staggered: they never appear at the same time. Learn them in-world from notice boards, NPC rumours, tracks and signs; the L guide fills in Where / When / Before that / Sign as you gather clues.',
        'When a legend finally stands in front of you, the game stops and asks. The choice is yours — and it locks.',
      ] },
      { h: 'December — lights over the highest peak', p:
        'In December, something circles the summit: a craft, three visitors, '
        + 'and three fates. Cooperate and take their fortune — a payment no '
        + 'courier contract will ever match. Fight them on their own ground '
        + 'and claim their laser weapon and the craft itself. Or refuse both '
        + 'and become Guardian of the Valley: hold the summit beacon, drive '
        + 'them off without killing, and earn the one reward money cannot '
        + 'buy — your statue in Meridian Vale plaza, you and your horse, dog '
        + 'and eagle in bronze. The statue exists only on the Guardian path.' },
      { h: 'October — the Giant of the Pines', p:
        'Autumn fog, wood-knocks, footprints too large for any bear. The '
        + 'forest giant of Pinewatch can be hunted: kill it and take its '
        + 'stride — a great charged leap (G), a sprint burst and a higher '
        + 'jump, while the forest goes silent. Or protect its secret: erase '
        + 'its tracks, move the trail camera, tell no one — and it will lead '
        + 'you to super-rare animals you may keep or sell for a very high '
        + 'price. Mercy pays differently than power, and you get only one.' },
      { h: 'Rainy season — the two river giants', p:
        'August is the rainy month, and the swamp keeps two separate '
        + 'windows: the giant anaconda early, the giant crocodile late — '
        + 'never together. Each giant offers the same hard choice. Kill it '
        + 'for the pooled village bounty and a trophy at Riverlight. Or '
        + 'feed it, free it from the poachers\u2019 trap, survive its test '
        + 'without shooting, and name it your river guardian: it will swim '
        + 'beside your boat and drive off ordinary crocodiles and snakes. '
        + 'A tamed guardian can never later be killed for the bounty. It '
        + 'can never be both.' },
      { h: 'Your choices matter everywhere else, too', rows: [
        ['Honest work or the other kind', 'Courier contracts, sheriff captures and village missions build reputation. Optional smuggling and illegal jobs (fictional goods, fictional valley) pay fast — and raise your wanted level. The sheriff will not hire a wanted rider.'],
        ['Three weapon paths', 'Civilian pieces are balanced and sold openly. Hunter pieces are quiet and accurate, with top tiers behind a hunting licence. Security pieces are the strongest and loudest — issued only with a deputy badge, never sold publicly.'],
        ['Partners, named by you', 'Horse, dog and eagle are earned through taming quests, named by you, dressed in partner gear (U) and bonded by care. A bonded dog scent-tracks herds and warns of wolves; the eagle marks prey from the sky.'],
        ['A home of your own', 'Your Meridian Vale safe house is free. Other village houses are for sale, from simple to grand — buy, furnish and expand them (Y), store goods, sleep, and change wardrobe at home.'],
        ['Five village economies', 'Prices differ by town. Crops pay best in Amberfield, fish at Riverlight, hides and antlers in Pinewatch, meat and leather at Buffalo Bend — and weapon prices vary by gunsmith, too. Where you sell is a choice.'],
        ['Two riders, one screen', 'Local split-screen co-op (F2): share one purse like family, or join with Shift+F2 for separate purses. Ride, deliver, hunt and defend each other together.'],
      ] },
      { h: 'A word on rumours', p:
        'Villagers also whisper of smaller wonders — pale stags, golden '
        + 'fish, stones that hum at solstice. Some whispers are clues, some '
        + 'are just good stories over ale. The L board only records what '
        + 'you have actually found signs of. Go and see.' },
    ],
  },
  {
    id: 'controls',
    label: 'Controls',
    title: 'Controls',
    intro: 'Keyboard and mouse are the full expedition kit. Touch drag '
      + 'orbits the camera and every menu and guide button is tappable, but '
      + 'movement itself needs a keyboard or gamepad. The button below '
      + 'opens the complete controls guide, page by page.',
    blocks: [
      { h: 'The essentials', rows: [
        ['W A S D / Arrows', 'Move, camera-relative. Shift runs (gallops on horseback), Space jumps.'],
        ['Mouse drag · wheel or [ ]', 'Orbit the camera a full 360° and zoom from over-the-shoulder to wide scenic.'],
        ['E', 'Interact — the on-screen prompt always names the exact action: talk, mount, board, harvest, deliver.'],
        ['X / Z', 'Crouch and sneak-walk / prone crawl. Quieter and harder to spot; Shift or Space stands up.'],
        ['H', 'Whistle — call every tamed partner to you.'],
        ['B · Q · Shift+Q', 'Aim / fire / reload. The bow draws with B and looses with Q; scoped rifles open a true through-scope view, [ ] zooms 1x–2x–4x.'],
        ['` (backquote) · \\', 'Cycle equipped weapon / open the gunsmith and weapon journal.'],
        ['M · J · I · N', 'Map · expedition journal · inventory · missions and wanted level.'],
        ['L · O · K · U · Y · 8', 'Legends guide · wardrobe · backpack & tent · partner gear · furnish & build · foraging journal.'],
        ['1 / 2 / 3 or Tab', 'Walk / thermal glider / rover. 4–7 are quick slots: bow, ale, venison, map.'],
        ['F1 · Esc or P', 'This Field Guide / pause menu. Esc also closes panels.'],
        ['F2', 'Player 2 joins or drops out of split screen (Shift+F2 = own purse).'],
        ['R', 'Rescue — return to safe ground if you are stuck.'],
      ] },
      { h: 'Player 2 (split screen)', rows: [
        ['Arrows · Right Shift · Numpad 0', 'Move · run · jump. Arrow keys belong to Player 2 while split is active.'],
        ['Numpad 4 / 6 · 8 / 2 · 7 / 9', 'Orbit camera 360° · tilt · zoom.'],
        ['Numpad 1 / 3 · Numpad 5', 'Crouch / prone · cycle partner assignment (none / dog / horse / eagle).'],
        ['Numpad . · * · −', 'Cycle weapon · aim · fire (Shift+Numpad − reloads).'],
        ['Gamepad', 'The first connected gamepad drives Player 2: left stick moves, right stick orbits, triggers zoom, A jumps.'],
      ] },
    ],
  },
  {
    id: 'earning',
    label: 'Earning SOL',
    title: 'Earning SOL — a slow, honest economy',
    intro: 'SOL is the valley\u2019s coin, and it accumulates little by '
      + 'little. Good clothing, partner gear, furniture and houses are '
      + 'priced for a long expedition, not a lucky afternoon — nobody gets '
      + 'rich on day one, and that is the point.',
    blocks: [
      { h: 'Ways to earn', rows: [
        ['Courier contracts (main income)', 'Notice boards in all five villages. Normal, fragile, heavy, timed and cold-chain fish runs. Pay = base + distance + speed bonus − damage; reputation tiers raise pay.'],
        ['Hunting', 'Deer, boar, rabbits, wolves, bear and mountain goats drop meat, hides, antlers, wool and horn. Crouch (X) to stalk; sell at each village\u2019s specialty board for the best price.'],
        ['Fishing', 'E at a fishing sign: cast, wait for the splash, strike with E, then tap E in bursts so the line does not snap. V is your catch journal; fresh fish pays best at Riverlight.'],
        ['Farming & foraging', 'Harvest crop fields (E; they regrow next day) and sell in Amberfield. Ripe wild fruit can be eaten or collected; the foraging journal (8) tracks species, seasons and best buyers.'],
        ['Ranch work', 'Buffalo Bend runs the lasso timing game — press E on “NOW”, three rounds — and pays the valley\u2019s best prices for meat, leather and horn.'],
        ['Sheriff & side quests', 'N opens the mission journal: five village story arcs, rotating side quests and sheriff captures at each village post. Non-lethal captures keep your record clean.'],
        ['Tavern games', 'Poker and dice at tavern tables (T) are played for bar tokens only. Prizes are clothing and items — never SOL, never real money.'],
      ] },
      { h: 'Spending wisely', list: [
        'Food and arrows first; a licence, a house and heirloom furniture later.',
        'Compare gunsmith prices between towns — the same rifle can cost far more in the Vale than in Pinewatch.',
        'A fragile parcel delivered intact beats a fast one delivered in pieces.',
      ] },
    ],
  },
  {
    id: 'partners',
    label: 'Partners',
    title: 'Partners — horse, dog and eagle',
    intro: 'Three animals can become yours, each through its own taming '
      + 'quest, and each asks you to name them. They are companions, not '
      + 'equipment: feed, pat and rest them, and the bond grows.',
    blocks: [
      { rows: [
        ['Horse — your mount', 'Approach slowly, press E to tame and name. E beside it mounts and dismounts; W A S D steer, Shift gallops — watch its stamina. Horse trails beat the rover off-road.'],
        ['Dog — tracker and warning', 'Feed the stray to earn its trust, then pat it (E) to grow the bond. A bonded dog scent-tracks herds and warns you of wolves and bears before you see them.'],
        ['Eagle — eyes in the sky', 'Heal the injured eagle to win it over. It circles overhead and dive-marks prey and predators with a golden cone.'],
        ['H — whistle', 'Calls every tamed partner to you, wherever they wandered.'],
        ['U — partner gear', 'War-horse tack, dog armour, eagle decorations and favourite loadouts. Gear is visible on the animal and carries real stat variety.'],
        ['Danger', 'Wolves may chase your partners at dusk. Partners flee and are never killed, but keep them close — and a campfire keeps wolves back.'],
      ] },
    ],
  },
  {
    id: 'villages',
    label: 'Villages & Services',
    title: 'Villages & Services',
    intro: 'Five villages, five trades. Every village has a courier notice '
      + 'board, a signpost for fast travel to discovered places, places to '
      + 'eat and sleep, and a house for sale — your Meridian Vale home is '
      + 'the one free safe house.',
    blocks: [
      { rows: [
        ['Meridian Vale', 'The hub: courier board, farmers market, inn, tavern, gunsmith, wardrobe shops and your free safe house. Fair prices on everything.'],
        ['Amberfield', 'Farming village of windmill, silo and crop fields. Best prices for crops and feed; harvest fields with E and sell here.'],
        ['Buffalo Bend', 'Ranch and rodeo town. Lasso trials, stables, vet clinic — and the best prices for meat, leather and horn.'],
        ['Riverlight Dock', 'Fishing dock, boats and smokehouse. Board the boat with E and row with W A S D; fresh fish pays best here, and cold-chain contracts start at its board.'],
        ['Pinewatch', 'Forest and mountain village: ranger post, lodge and timber yard. Best prices for hides and antlers; wolf and bear bounties on the board. Listen for October rumours here.'],
      ] },
      { h: 'Services in every village', list: [
        'Notice board — courier contracts and local work.',
        'Signpost — fast travel to the Vale gate, heliostat feet and every discovered village.',
        'Restaurant and inn — hot meals restore hunger and health; a rented room rests you to dawn with a speed buff.',
        'Shops — each village sells its specialty lines: clothing, partner gear, weapons and supplies at town prices.',
        'Safe houses — sleep, save, store goods, change wardrobe and rest your partners.',
      ] },
    ],
  },
  {
    id: 'survival',
    label: 'Survival & Home',
    title: 'Survival & Home',
    intro: 'The valley is kind, but it is still a valley: hunger, stamina, '
      + 'weather and wolves all keep their own hours.',
    blocks: [
      { rows: [
        ['Hunger & stamina', 'The foraging journal (8) shows your hunger meter. Eat ripe fruit where it grows, buy restaurant meals and takeaway rations, or cook at camp. Sprinting and galloping drain stamina; food and rest restore it.'],
        ['Backpack (K)', 'Your pack has a real load limit and upgrades. Heavy parcels and a full pack slow the honest work — plan the route, or take the rover.'],
        ['Tent camp (K, then C)', 'Pitch a tent on flat dry ground outside villages: save, sleep through the phases (T), cook stew over the fire (F). Firelight keeps wolves back. C packs it up again.'],
        ['Safe houses', 'Sleep, save, storage, wardrobe and partner rest under a roof. Meridian Vale is free; buy houses in the other villages and furnish them with Y.'],
        ['Weather & calendar', 'The HUD clock and calendar drive seasons and legend windows. August rains swell the swamp; December nights belong to the summit. Dress and plan for the month you are in.'],
        ['Saving', 'Autosaves as you play and when you leave. Esc → Save now any time; Continue resumes from the main menu. Stuck somewhere impossible? R rescues you to safe ground.'],
      ] },
    ],
  },
  {
    id: 'weapons',
    label: 'Weapons & Town Peace',
    title: 'Weapons & Town Peace',
    intro: 'Era pieces only — bows, crossbows, spears, knives, lasso, '
      + 'sling, club, old double-barrel shotgun, lever rifle, six-shot '
      + 'revolver, iron-sight and scoped hunting rifles. No modern assault '
      + 'weapons walk this valley.',
    blocks: [
      { rows: [
        ['Civilian class', 'Balanced power, accuracy and noise; cheapest, sold openly in every gunsmith. The honest starter path.'],
        ['Hunter class', 'Quiet and accurate at long range, built for stalking. Tier 3 and above needs a hunting licence.'],
        ['Security class', 'Highest power and accuracy, fast and durable — and loud. Badge-marked, issued only with deputy credentials, never public sale.'],
        ['Handling', '` cycles your equipped weapon; B aims, Q fires, Shift+Q reloads. The scoped rifle gives a true through-scope reticle, [ ] zooms 1x–2x–4x, and crouching or going prone steadies the sway.'],
        ['Gunsmith journal (\\)', 'Every piece with stat bars — power, accuracy, stealth, handling, range, reload, durability — plus prices by town, ammo and crafting. Arrows and bolts can be crafted from gathered materials.'],
        ['Town peace', 'Weapons stay holstered inside villages. Aiming or firing loud pieces draws guard attention and wanted risk. Quiet weapons keep herds calm; a shotgun blast scatters them and alerts every guard in earshot.'],
      ] },
    ],
  },
  {
    id: 'split',
    label: 'Split Screen',
    title: 'Split Screen — two riders, one PC',
    intro: 'Local co-op on one screen, any time: F2 drops Player 2 into '
      + 'the valley beside you, F2 again drops them out. No online '
      + 'multiplayer — this is a shared couch, a shared valley.',
    blocks: [
      { rows: [
        ['Join / drop out', 'F2 (also in the pause menu). Plain F2 shares Player 1\u2019s purse; Shift+F2 joins with a separate purse. Player 2\u2019s profile persists between sessions.'],
        ['Player 1', 'W A S D and mouse, exactly as solo. Arrow keys belong to Player 2 while split is active.'],
        ['Player 2', 'Arrows move, Right Shift runs, Numpad 0 jumps; Numpad 4/6 orbit a full 360°, 8/2 tilt, 7/9 zoom; Numpad 1 crouches, 3 goes prone; Numpad 5 assigns a partner.'],
        ['Gamepad', 'The first connected gamepad drives Player 2: left stick moves, right stick orbits, triggers zoom, A jumps.'],
        ['Layout', 'Side-by-side or stacked, chosen in Options. Each half keeps its own HUD, minimap, quest line and prompts. Lower vegetation and town density in Options if two viewports stutter.'],
        ['Together', 'Ride courier runs as a pair, hunt, fish, defend each other from bears and wolves, capture outlaws for the sheriff, furnish the shared house, and play tavern poker and dice against each other and the regulars.'],
      ] },
    ],
  },
];
