// Builds the Cultivation (Voyage-style) Game Mode ruleset for Marinara Engine.
import { readFileSync, writeFileSync } from "node:fs";

const VERSION = Number(process.env.RS_VERSION || 2);

// ── Character realms (main level) ──
let REALMS = [
  ["mortal", "Mortal"],
  ["body_tempering", "Body Tempering"],
  ["qi_condensation", "Qi Condensation"],
  ["foundation", "Foundation Establishment"],
  ["core_formation", "Core Formation"],
  ["nascent_soul", "Nascent Soul"],
  ["soul_transformation", "Soul Transformation"],
  ["void_refinement", "Void Refinement"],
  ["immortal_ascension", "Immortal Ascension"],
];
const realmTable = (values) => Object.fromEntries(REALMS.map(([id], i) => [id, values[i]]));

// ── Item tiers: five tiers (P4-4: no Early/Mid/Late; weapons differ by their soul instead) ──
let TIERS = [
  ["mortal", "Mortal"],
  ["spirit", "Spirit"],
  ["earth", "Earth"],
  ["immortal", "Immortal"],
  ["heaven", "Heaven"],
];

// ── Skills ──
let SKILLS = [
  ["swordsmanship", "Swordsmanship", "str", "martial"],
  ["fist_and_palm", "Fist and Palm", "str", "martial"],
  ["movement_arts", "Movement Arts", "dex", "martial"],
  ["hidden_weapons", "Hidden Weapons", "dex", "martial"],
  ["athletics", "Athletics", "str", "body"],
  ["endurance", "Endurance", "con", "body"],
  ["stealth", "Stealth", "dex", "body"],
  ["qi_control", "Qi Control", "wis", "dao"],
  ["perception", "Perception", "wis", "dao"],
  ["insight", "Insight", "wis", "dao"],
  ["alchemy", "Alchemy", "int", "craft"],
  ["formations", "Formations and Talismans", "int", "craft"],
  ["lore", "Sect Lore", "int", "craft"],
  ["medicine", "Medicine", "wis", "craft"],
  ["persuasion", "Persuasion", "cha", "social"],
  ["intimidation", "Intimidation", "cha", "social"],
  ["deception", "Deception", "cha", "social"],
];

let PATHS = [
  ["none", "No path yet"],
  ["righteous", "Righteous Path"],
  ["demonic", "Demonic Path"],
  ["asura", "Asura Path"],
  ["elemental", "Elemental Path"],
  ["sword", "Sword Path"],
];

let ROOTS = [
  ["none", "Unawakened"],
  ["fire", "Fire Root"],
  ["water", "Water Root"],
  ["wood", "Wood Root"],
  ["metal", "Metal Root"],
  ["earth", "Earth Root"],
  ["lightning", "Lightning Root"],
  ["dual", "Dual Root"],
  ["mixed", "Mixed Root"],
  ["heavenly", "Heavenly Root"],
];

let KITS = [
  { id: "kit_disciple", label: "Outer disciple's issue", group: "origin", lines: [{ item: "armory/iron-sword", equip: true }, { item: "armory/outer-robe", equip: true }, { item: "armory/disciple-token", equip: true }, { item: "armory/qi-gathering-pill", count: 2 }, { coins: "low_stone", count: 10 }] },
  { id: "kit_fallen", label: "Relics of a fallen sect", group: "origin", lines: [{ item: "armory/iron-sword", equip: true }, { item: "armory/outer-robe", equip: true }, { item: "armory/minor-healing-pill", count: 2 }, { coins: "low_stone", count: 5 }] },
  { id: "kit_hunter", label: "Hunter's pack", group: "origin", lines: [{ item: "armory/hunting-bow", equip: true }, { item: "armory/leather-vest", equip: true }, { item: "armory/minor-healing-pill", count: 1 }, { coins: "tael", count: 3 }] },
  { id: "kit_noble", label: "Clan allowance", group: "origin", lines: [{ item: "armory/iron-sword", equip: true }, { item: "armory/outer-robe", equip: true }, { item: "armory/qi-gathering-pill", count: 3 }, { coins: "low_stone", count: 60 }] },
  { id: "kit_orphan", label: "Street kit", group: "origin", lines: [{ item: "armory/throwing-needles", equip: true }, { item: "armory/cloth-boots", equip: true }, { coins: "copper", count: 80 }] },
  { id: "kit_physician", label: "Physician's satchel", group: "origin", lines: [{ item: "armory/wooden-staff", equip: true }, { item: "armory/outer-robe", equip: true }, { item: "armory/minor-healing-pill", count: 3 }, { coins: "low_stone", count: 15 }] },
];
// Lifespan by realm in years, as the genre has it (A Record of a Mortal's Journey: Qi Condensation
// about 150, Foundation 200-250, Core Formation 500-600; each great realm roughly doubles it).
let LIFESPANS = [80, 100, 150, 250, 500, 1000, 2000, 5000, 10000];
let REALM_STATS = {
  bonus: [0, 0, 1, 2, 3, 5, 7, 9, 12],
  health: [0, 10, 25, 50, 90, 150, 240, 360, 520],
  qi: [0, 10, 30, 60, 100, 160, 250, 380, 550],
};
let META = { id: "cultivation", name: "Cultivation (Voyage-style)", worldGuidance: null };

const row = (list, name, notes) => ({ list, values: { name, notes } });
const ABBR = { str: "STR", dex: "DEX", con: "CON", int: "INT", wis: "WIS", cha: "CHA" };
const SKILL_LABEL = (id) => (SKILLS.find(([s]) => s === id) || [id, id])[1];
/** What a pick does, in words the sheet and the Traits tab show: "+1 CON, +1 WIS; trained: Qi Control". */
function fx(add = {}, skills = []) {
  const parts = Object.entries(add).map(([k, v]) => `${v > 0 ? "+" : ""}${v} ${ABBR[k] || k}`);
  const out = [];
  if (parts.length) out.push(parts.join(", "));
  if (skills.length) out.push(`Trained: ${skills.map(SKILL_LABEL).join(", ")}`);
  return out.join(" · ");
}

// ── Builder catalogs (traits) ──
let origins = [
  {
    id: "outer-disciple",
    label: "Outer Disciple",
    summary: "A lowly disciple of a sect. Chores by day, stolen cultivation by night.",
    add: { con: 1, wis: 1 },
    skills: ["qi_control", "lore"],
    notes: "Knows sect customs and the outer court. Contribution points can be earned through sect tasks.",
  },
  {
    id: "fallen-sect-heir",
    label: "Fallen Sect's Last Disciple",
    summary: "The final ember of a destroyed sect, carrying its grudge and a forgotten art.",
    add: { dex: 1, wis: 1 },
    skills: ["swordsmanship", "insight"],
    notes: "Enemies of the old sect still hunt its survivors. Holds one secret of the fallen sect.",
  },
  {
    id: "village-hunter",
    label: "Mountain Village Hunter",
    summary: "Grew up tracking spirit beasts on the edge of the wilds.",
    add: { str: 1, dex: 1 },
    skills: ["hidden_weapons", "perception"],
    notes: "Reads tracks and beast signs. Mortals of the frontier trust them.",
  },
  {
    id: "noble-scion",
    label: "Noble Clan Scion",
    summary: "Born to a cultivation clan, raised on pills and politics.",
    add: { int: 1, cha: 1 },
    skills: ["persuasion", "lore"],
    notes: "Clan name opens doors and attracts jealousy. Starts with more spirit stones.",
  },
  {
    id: "wandering-orphan",
    label: "Wandering Orphan",
    summary: "Survived the streets of mortal cities on wit alone.",
    add: { dex: 1, cha: 1 },
    skills: ["deception", "stealth"],
    notes: "Knows the underworld and black markets. Nobody notices a beggar.",
  },
  {
    id: "physician-apprentice",
    label: "Physician's Apprentice",
    summary: "Learned herbs and meridians before learning to fight.",
    add: { int: 1, wis: 1 },
    skills: ["medicine", "alchemy"],
    notes: "Identifies herbs and poisons. Can tend wounds between fights.",
  },
];

let roots = [
  ["fire", "Fire Root", "Fierce and fast to advance. Fire techniques come naturally.", { str: 1, cha: 1 }],
  ["water", "Water Root", "Calm, deep qi. Healing and water arts flow easily.", { wis: 2 }],
  ["wood", "Wood Root", "Vital and enduring. Recovers quickly from wounds.", { con: 2 }],
  ["metal", "Metal Root", "Sharp and unyielding. Blades answer the cultivator's will.", { str: 2 }],
  ["earth", "Earth Root", "Steady and heavy. A body like a mountain.", { con: 1, str: 1 }],
  ["lightning", "Lightning Root", "A rare mutated root. Explosive speed and power.", { dex: 2 }],
  ["dual", "Dual Root", "Two elements in balance. Versatile but slower.", { wis: 1, int: 1 , str: 1 , con: 1}],
  ["mixed", "Mixed Root", "Called trash by the sects. Every gain is earned twice over.", { con: 1, cha: 1 }],
  ["heavenly", "Heavenly Root", "One in ten thousand. The heavens favour and envy you.", { wis: 2, int: 1 , cha: 1, str: 1 , con: 1, dex: 1}],
];


// ── Voyage-style creation layers (from the Voyage murim setup: meridians, qi foundation, story start) ──
// [id, label, summary, abilityAdds, trainedSkills]
const MERIDIANS = [
  ["healthy", "Healthy Meridians", "Normal, healthy meridians: nothing holds you back.", {}, []],
  ["wide", "Wide Meridians", "Unusually wide meridians: qi floods through.", { wis: 1 }, ["qi_control"]],
  ["bridge", "Life-and-Death Bridge Opened", "A rare gate opened at birth; qi circulates the whole body.", { con: 1, wis: 1 }, []],
  ["marrow", "Marrow Washed in Infancy", "A master washed your marrow as a baby; your foundation is flawless.", { con: 2 }, []],
  ["reversed", "Reversed Meridians", "Your qi flows backwards: strange arts come easy, orthodox ones hard.", { int: 1 , wis: 1 }, ["formations"]],
  ["poison", "Poison-Steeped Meridians", "Soaked in poison since childhood; venom barely touches you.", { con: 2 }, ["medicine"]],
  ["sealed", "Sealed by a Master", "A seal holds your power back. One day it breaks.", { wis: 2 }, ["insight"]],
  ["blocked", "Blocked Meridians", "Blocked meridians: everyone thinks you are a cripple. A weak start with a story to tell.", { str: 1 }, ["endurance"]],
  ["crippled", "Crippled Dantian", "Your dantian was shattered. You trained the body instead.", { str: 2 }, ["athletics"]],
];
const QI_FOUNDATIONS = [
  ["balanced", "Balanced Foundation", "A steady, ordinary foundation.", {}, []],
  ["vast", "Vast Reserves", "A deep well of qi.", { con: 1 }, []],
  ["sea", "Sea of Qi", "Qi like an ocean, hard to steer.", { wis: 1 }, []],
  ["pure", "Pure but Shallow", "Clean, precise qi; not much of it.", { int: 1 }, ["qi_control"]],
  ["stolen", "Stolen Energy", "You learned to absorb others' qi. Dangerous, if found out.", { cha: 1 }, ["deception"]],
  ["blood", "Demonic Shortcut", "Blood reversal: fast power at a price.", { str: 1 }, ["intimidation"]],
];
// Story starts: each is the opening situation the Game Master begins with.
const STORY_STARTS = [
  ["fallen-sect-debt", "The Fallen Sect's Debt", "A ruined sword sect, nine starving disciples and a creditor at the gate."],
  ["return-day-before", "Return to the Day Before", "You died at the peak. You wake in your weak young body, years earlier."],
  ["heavenly-demon-wakes", "The Heavenly Demon Wakes", "A feared demon lord opens his eyes in a weak young body: yours."],
  ["dragon-phoenix", "The Dragon-Phoenix Gathering", "The tournament of young talents is about to begin."],
  ["servant-clan", "Servant of the Great Clan", "You sweep the training yard while the clan's children learn martial arts."],
  ["crippled-genius", "Crippled Genius", "Once the pride of your sect, now a cripple everyone pities or despises."],
  ["transmigrated", "Transmigrated into the Novel", "You read this novel last night. Now you are in it, a minor character who dies in chapter three."],
  ["modern-soul", "Modern Soul, Cultivator Body", "A modern office worker dies and wakes up as an outer disciple."],
  ["last-disciple", "Last Disciple of the Hundred Rivers", "Your sect was wiped out in one night ten years ago. You are the last."],
  ["beggar-bridge", "Beggar on the Bridge", "No sect, no name, a bowl and a hidden talent."],
  ["demonic-cult-child", "Demonic Cult Child", "Raised in the Blood Training Grounds; today you take your final trial."],
  ["monk-leaves", "The Monk Leaves the Mountain", "A temple novice steps into the world for the first time."],
  ["escort-black-pine", "Escort through Black Pine Ridge", "A silver shipment, a bandit road and a secret in the cargo."],
  ["drunken-crane", "Inn Brawl at the Drunken Crane", "Every story starts in an inn. This one starts with a broken table."],
  ["fall-cave", "Fall into the Cave", "You fall off a cliff. Of course there is a hidden master's cave at the bottom."],
  ["snow-lotus", "Heavenly Snow Lotus", "A thousand-year lotus is about to bloom, and everyone wants it."],
  ["assassination", "The Assassination Contract", "A name on a slip of paper and a fee too large to refuse."],
  ["pirates", "Pirates of the Sea of Blood", "A ship, a storm and a crew that sells cultivators by the pound."],
  ["princes-war", "The Princes' War", "The Emperor is dying; every prince is recruiting cultivators."],
  ["demon-last-order", "The Demon Lord's Last Order", "A dying demon lord summons you and gives you one task."],
  ["alliance-election", "The Alliance Election", "Votes, bribes and murder for the leadership of the righteous alliance."],
  ["bamboo-monster", "Monster in the Bamboo Sea", "A spirit beast hunts travelers in the bamboo forest."],
  ["river-bandits", "River Bandits", "The river fort has stopped every boat for a month."],
  ["ferry-return", "Ferry of No Return", "Passengers board the night ferry; fewer arrive."],
  ["first-emperor-tomb", "Tomb of the First Emperor", "The tomb has opened for the first time in a thousand years."],
  ["peach-island", "Peach Blossom Island", "An island of formations where a hermit master takes one disciple a generation."],
  ["capital-scholars", "Scholars of the Capital", "Scholars and martial artists gather in the capital for the exams."],
  ["gambling-den", "The Gambling Den", "A dice game where the stakes are lives."],
  ["ghost-wail", "Ghost Wail Valley", "Captured by the evil path; the cage door is not locked well."],
  ["glacier-blood", "Blood under the Glacier", "Something stirs beneath the snow plateau."],
  ["hidden-valley", "The Hidden Valley", "Lost in fog, you find an old man and his chickens. He is not an old man."],
  ["lake-romance", "Lantern Lake Romance", "Lanterns, barges and a stranger who knows your name."],
  ["merchant-gambit", "Merchant's Gambit", "Trade, debts and a caravan of spirit herbs."],
  ["restore-sect", "Restore the Sect", "Rebuild a fallen sect from debts and ruins to the great sects."],
  ["wandering-sword", "Wandering Swordsman", "Free roaming: inns, roads, duels and wine."],
  ["calamity", "Blood and Calamity", "Brutal and deadly: the Calamity has begun."],
];


const QI_NATURES = [
  ["neutral", "Neutral Qi", "Qi without a strong leaning.", {}, []],
  ["sharp", "Sharp Qi", "Qi that cuts like a blade.", { str: 1 }, ["swordsmanship"]],
  ["gentle", "Gentle Qi", "Soft qi that heals and soothes.", { wis: 1 }, ["medicine"]],
  ["blazing", "Blazing Qi", "Hot, fierce qi.", { con: 1 }, ["intimidation"]],
  ["frozen", "Frozen Qi", "Cold, still qi that slows a foe.", { int: 1 }, ["qi_control"]],
  ["shadow", "Shadow Qi", "Qi that hides itself.", { dex: 1 }, ["stealth"]],
];
const PHYSIQUES = [
  ["ordinary", "Ordinary Body", "Nothing special, nothing missing.", {}, []],
  ["sword_bone", "Sword Bone", "Born for the sword.", { dex: 1 }, ["swordsmanship"]],
  ["iron_body", "Innate Iron Body", "Tough as forged iron.", { con: 2 }, []],
  ["spirit_eyes", "Spirit Eyes", "You see qi flow.", { wis: 1 }, ["perception"]],
  ["beast_blood", "Beast Bloodline", "A spirit beast in your ancestry.", { str: 1 }, ["athletics"]],
  ["frail_genius", "Frail Genius", "A weak body and a brilliant mind.", { int: 2, con: -1 }, ["lore"]],
];
const MENTORS = [
  ["none", "No Mentor", "You learn alone.", {}, []],
  ["hidden_master", "Hidden Master", "An old drunk who is more than he seems.", { wis: 1 }, []],
  ["sect_elder", "Sect Elder", "A strict elder who expects much.", {}, ["lore"]],
  ["future_self", "Your Future Self", "Memories from a life you have not lived yet.", { int: 1 }, []],
  ["ring_spirit", "Spirit in a Ring", "An ancient soul lives in your ring.", {}, ["insight"]],
];
const COMPANIONS = [
  ["none", "No Companion", "You walk alone.", {}, []],
  ["junior", "Loyal Junior", "A younger disciple who worships you.", { cha: 1 }, []],
  ["beast", "Spirit Beast Cub", "A cub that grows with you.", {}, ["perception"]],
  ["rival_friend", "Rival Friend", "Your rival is also your closest friend.", { str: 1 }, []],
  ["merchant", "Merchant Friend", "A sharp-eyed merchant who owes you.", {}, ["persuasion"]],
];

let fates = [
  ["stubborn", "Stubborn Heart", "Never yields. Refuses to break under pressure.", { con: 1 }, ["endurance"]],
  ["cunning", "Cunning Mind", "Sees the angle in every deal.", { int: 1 }, ["deception"]],
  ["heaven-envied", "Heaven-Envied", "Fortune and calamity both seek you out.", { wis: 1, cha: -1 }, ["insight"]],
  ["silver-tongue", "Silver Tongue", "Words open doors that swords cannot.", { cha: 1 }, ["persuasion"]],
  ["iron-body", "Iron Body", "Born with sturdy bones and thick skin.", { str: 1, con: 1 }, []],
  ["keen-eyes", "Keen Eyes", "Nothing escapes your notice.", { wis: 1 }, ["perception"]],
  ["bookworm", "Scroll Devourer", "Remembers every manual ever read.", { int: 1 }, ["lore"]],
  ["fearsome", "Fearsome Aura", "People step aside when you pass.", { cha: 1 }, ["intimidation"]],
  ["light-footed", "Light-Footed", "Moves like a falling leaf.", { dex: 1 }, ["movement_arts"]],
];

let paths = [
  ["righteous", "Righteous Path", "Upholds justice and sect law. Righteous sects welcome you, demonic cultivators hunt you.", { wis: 1, cha: 1 }, ["insight"]],
  ["demonic", "Demonic Path", "Power at any price. Blood arts and soul techniques grow faster, but righteous sects attack on sight.", { str: 1, int: 1 }, ["intimidation"]],
  ["asura", "Asura Path", "Battle is the only dao. Grows stronger through every fight to the death.", { str: 1, con: 1 }, ["fist_and_palm"]],
  ["elemental", "Elemental Path", "Communes with the five elements and heaven's thunder. Element techniques cost less qi.", { wis: 1, int: 1 }, ["qi_control"]],
  ["sword", "Sword Path", "Becomes one with the sword. Sword intent cuts through all.", { dex: 1, str: 1 }, ["swordsmanship"]],
];

// ── Techniques (abilities) ──
// [id, label, summary, minRealm, path, skill, power, kind, mechanics]
// power = bonus a technique adds to its skill's check; Qi and Stamina costs scale with realm and power.
let TECHNIQUES = [
  ["basic-breathing", "Basic Breathing Art", "A cultivation method: draws heaven and earth qi in while meditating (cultivation x1.2).", 0, "any", "qi_control", 2, "inner", null],
  ["azure-cloud-sutra", "Azure Cloud Heart Sutra", "A cultivation method of upright sects: calm, steady qi gathering (cultivation x1.45).", 2, "righteous", "qi_control", 2, "inner", null],
  ["blood-sea-canon", "Blood Sea Devouring Canon", "A demonic cultivation method: qi gathers greedily, tainted by blood (cultivation x1.45).", 2, "demonic", "qi_control", 2, "inner", null],
  ["sword-heart-scripture", "Nine Revolutions Sword Heart Scripture", "A cultivation method that tempers qi into sword intent (cultivation x1.45).", 3, "sword", "qi_control", 2, "inner", null],
  ["five-element-classic", "Five Elements Creation Classic", "A cultivation method that cycles the five elements (cultivation x1.7).", 4, "elemental", "qi_control", 3, "inner", null],
  ["war-god-body-art", "War God Body Tempering Canon", "A cultivation method forged in battle: body and qi together (cultivation x1.7).", 4, "asura", "qi_control", 3, "inner", null],
  ["primordial-chaos-scripture", "Primordial Chaos Scripture", "A lost cultivation method from before the sects (cultivation x2).", 6, "any", "qi_control", 3, "inner", null],
  ["iron-palm", "Iron Palm", "A palm strike that hits like a hammer.", 0, "any", "fist_and_palm", 2, "martial", { kind: "attack", amount: { dice: "1d8" }, damageType: "blunt" }],
  ["swift-step", "Swift Wind Step", "A burst of movement that blurs your form.", 0, "any", "movement_arts", 2, "martial", { kind: "buff", temporary: { flat: 4 } }],
  ["cloud-sword-form", "Cloudpine Basic Sword Form", "Plain, reliable cuts every outer disciple learns.", 0, "any", "swordsmanship", 2, "martial", { kind: "attack", amount: { dice: "1d8" }, damageType: "slash" }],
  ["sword-qi-slash", "Sword Qi Slash", "Release a crescent of sword qi.", 1, "sword", "swordsmanship", 3, "martial", { kind: "attack", amount: { dice: "2d6" }, damageType: "sword qi" }],
  ["listening-blade", "Listening Blade Stance", "Sense an attack through the hum of your sword and parry before it lands.", 1, "sword", "swordsmanship", 3, "martial", { kind: "buff", temporary: { dice: "1d8" } }],
  ["spring-healing", "Spring Rain Healing", "Gentle qi mends flesh and meridians.", 1, "righteous", "medicine", 3, "inner", { kind: "heal", amount: { dice: "2d6" }, targets: "ally" }],
  ["upright-palm", "Upright Heart Palm", "A righteous strike that shakes evil qi loose.", 1, "righteous", "fist_and_palm", 3, "martial", { kind: "attack", amount: { dice: "2d6" }, damageType: "holy" }],
  ["blood-claw", "Blood Demon Claw", "Claws of condensed blood qi tear the enemy.", 1, "demonic", "fist_and_palm", 4, "martial", { kind: "attack", amount: { dice: "2d8" }, damageType: "blood" }],
  ["shadow-step", "Ghost Shadow Step", "Vanish into a shadow and step out behind the foe.", 1, "demonic", "stealth", 3, "martial", { kind: "buff", temporary: { flat: 5 } }],
  ["asura-roar", "Asura War Roar", "A roar that shakes the enemy's spirit.", 1, "asura", "intimidation", 3, "inner", { kind: "debuff" }],
  ["battle-frenzy", "Battle Frenzy", "Pain only makes you stronger for a few breaths.", 1, "asura", "endurance", 3, "martial", { kind: "buff", temporary: { dice: "1d10" } }],
  ["ember-finger", "Ember Finger", "Flick a spark of spirit fire.", 1, "elemental", "qi_control", 3, "inner", { kind: "attack", amount: { dice: "2d6" }, damageType: "fire" }],
  ["fire-palm", "Blazing Sun Palm", "A palm wreathed in spirit fire.", 2, "elemental", "fist_and_palm", 4, "martial", { kind: "attack", amount: { dice: "2d8" }, damageType: "fire" }],
  ["frost-lotus", "Frost Lotus Bloom", "Ice petals bloom around the foe and slow them.", 2, "elemental", "qi_control", 4, "inner", { kind: "attack", amount: { dice: "2d8" }, damageType: "ice" }],
  ["golden-bell", "Golden Bell Shield", "Qi hardens into a bell of golden light.", 2, "any", "endurance", 4, "inner", { kind: "buff", temporary: { dice: "2d6" } }],
  ["flying-swords", "Seven Flying Swords", "Guide seven sword lights with your will.", 2, "sword", "swordsmanship", 5, "inner", { kind: "attack", amount: { dice: "3d6" }, damageType: "sword qi" }],
  ["thunder-step", "Nine Thunder Step", "Lightning-quick steps that strike as they land.", 3, "elemental", "movement_arts", 5, "martial", { kind: "attack", amount: { dice: "3d6" }, damageType: "lightning" }],
  ["buddha-palm", "Great Mercy Palm", "A golden palm that crushes evil and spares the innocent.", 3, "righteous", "fist_and_palm", 5, "martial", { kind: "attack", amount: { dice: "3d8" }, damageType: "holy" }],
  ["blood-river", "Blood River Art", "Drain an enemy's blood qi to refill your own.", 3, "demonic", "qi_control", 5, "inner", { kind: "attack", amount: { dice: "3d6" }, damageType: "blood" }],
  ["asura-fist", "Hundred Battles Fist", "Every fight survived lives in this fist.", 3, "asura", "fist_and_palm", 6, "martial", { kind: "attack", amount: { dice: "3d8" }, damageType: "blunt" }],
  ["heaven-sword", "Heaven-Splitting Sword", "A single strike carrying full sword intent.", 4, "sword", "swordsmanship", 7, "martial", { kind: "attack", amount: { dice: "4d8" }, damageType: "sword qi" }],
  ["soul-devour", "Soul Devouring Art", "Rips at the enemy's soul to feed your own.", 4, "demonic", "qi_control", 7, "inner", { kind: "attack", amount: { dice: "3d10" }, damageType: "soul" }],
  ["thousand-buddha", "Thousand Hands Mercy", "Countless palms of light heal allies.", 4, "righteous", "medicine", 7, "inner", { kind: "heal", amount: { dice: "4d6" }, targets: "ally" }],
  ["five-element-wheel", "Five Elements Wheel", "Spin all five elements into one crushing wheel.", 4, "elemental", "formations", 7, "inner", { kind: "attack", amount: { dice: "4d8" }, damageType: "elemental" }],
  ["asura-avatar", "Asura Battle Avatar", "Manifest a three-headed war avatar.", 5, "asura", "endurance", 9, "inner", { kind: "buff", temporary: { dice: "4d6" } }],
  ["sword-domain", "Sword Domain", "Everything inside your domain is cut by invisible swords.", 6, "sword", "swordsmanship", 11, "inner", { kind: "attack", amount: { dice: "6d8" }, damageType: "sword qi" }],
];
let TECH_TIERS = ["mortal", "mortal", "spirit", "spirit", "earth", "earth", "immortal", "immortal", "heaven"];
function techniqueCosts(realm, power, kind) {
  const base = 3 + realm * 3 + power * 2;
  return kind === "inner"
    ? { qi: base, stamina: Math.max(1, Math.round(base * 0.3)) }
    : { qi: Math.max(1, Math.round(base * 0.4)), stamina: base };
}
// ── P3-22: technique balance ──
// Four axes tell techniques apart: Power (how much easier the check gets: one rung per 3), Might (how
// hard a hit lands), cost (Qi and Stamina) and Rest (turns before it can be used again). The grade
// sets the scale, so a higher grade is felt at once; the style trades the axes against each other, so
// two techniques of one grade are never the same. A grade above Mortal also asks for a rank in the
// technique's skill (Spirit: Adept, Earth: Expert, Immortal: Master, Heaven: Grandmaster).
const TIER_INDEX = { mortal: 0, spirit: 1, earth: 2, immortal: 3, heaven: 4 };
const TIER_POWER = [1, 3, 6, 9, 12];
const TIER_MIGHT = [2, 5, 9, 14, 20];
const TIER_COST = [8, 16, 30, 52, 84];
const TIER_REST = [0, 1, 1, 2, 2];
const TIER_NEEDS = ["novice", "adept", "expert", "master", "grandmaster"];
const METHOD_NEEDS = TIER_NEEDS; // P3-24: methods ask for Qi Control ranks the way arts ask for their skill
// A method's own speed by its realm: within a grade the later one is faster.
const METHOD_SPEED = [1.15, 1.25, 1.4, 1.5, 1.65, 1.8, 2.0, 2.2, 2.5];
const STYLE_TEXT = {
  balanced: "Balanced: steady accuracy and damage.",
  precise: "Precise: makes the check easier and rarely misses, but hits lighter.",
  heavy: "Heavy: hits far harder, but costs more, is harder to land and rests longer.",
  swift: "Swift: cheap and never rests, but hits light.",
  sweeping: "Sweeping: wide and hard to dodge, but costly and slow to recover.",
  guard: "Guard: protects or strengthens you for a few breaths.",
  heal: "Healing: mends wounds with qi.",
  control: "Control: shakes or binds the foe rather than wounding it.",
  method: "Cultivation method: speeds qi gathering; mastering it gathers still more.",
};
const STYLE_OF = {
  "swift-step": "swift", "shadow-step": "swift", "ember-finger": "swift", "cloud-ladder-step": "swift", "phantom-flash": "swift",
  "tiger-claw-fist": "swift", "blood-claw": "swift", "thunder-step": "swift", "shrinking-earth-step": "swift", "void-step": "swift",
  "blood-shadow-escape": "swift",
  "listening-blade": "precise", "falling-leaf-sword": "precise", "flying-needle": "precise", "crescent-moon-slash": "precise",
  "three-thousand-threads": "precise", "upright-sword-heart": "precise", "spirit-sense": "precise", "flying-swords": "precise",
  "iron-palm": "heavy", "collapsing-mountain-palm": "heavy", "dragon-elephant-fist": "heavy", "asura-fist": "heavy",
  "heaven-shaking-fist": "heavy", "star-falling-sword": "heavy", "heaven-sword": "heavy", "one-sword-heaven": "heavy",
  "war-god-stomp": "heavy", "fire-palm": "heavy", "soul-devour": "heavy",
  "sword-domain": "sweeping", "five-element-wheel": "sweeping", "killing-array": "sweeping", "myriad-ghost-banner": "sweeping",
  "frost-domain": "sweeping", "nine-heavens-thunder": "sweeping", "buddha-palm": "sweeping", "frost-lotus": "sweeping",
  "asura-roar": "control",
};
const STYLE_MOD = {
  balanced: { power: 0, might: 1, cost: 1, rest: 0 },
  precise: { power: 2, might: 0.75, cost: 0.85, rest: 0 },
  heavy: { power: -1, might: 1.7, cost: 1.4, rest: 1 },
  swift: { power: 0, might: 0.7, cost: 0.5, rest: -9 },
  sweeping: { power: 1, might: 0.85, cost: 1.35, rest: 1 },
  guard: { power: 1, might: 0, cost: 0.8, rest: 0 },
  heal: { power: 0, might: 1, cost: 1.1, rest: 0 },
  control: { power: 1, might: 0.3, cost: 0.9, rest: 0 },
  method: { power: 0, might: 0, cost: 0.4, rest: -9 },
};
function techniqueStyle(id, skill, mech) {
  if (!mech) return "method";
  if (STYLE_OF[id]) return STYLE_OF[id];
  if (mech.kind === "heal") return "heal";
  if (mech.kind === "buff") return "guard";
  if (mech.kind === "debuff") return "control";
  return "balanced";
}
function scaleDice(dice, by) {
  const m = /^(\d+)d(\d+)$/.exec(dice || "");
  if (!m) return dice;
  return `${Math.max(1, Number(m[1]) + by)}d${m[2]}`;
}
function balanceTechnique(id, realm, skill, kind, mech) {
  const tier = TECH_TIERS[realm];
  const t = TIER_INDEX[tier] ?? 0;
  const late = realm % 2 === 1 && tier !== "heaven" ? 1 : 0; // the later realm of a grade is a little stronger
  const style = techniqueStyle(id, skill, mech);
  const mod = STYLE_MOD[style];
  const power = style === "method" ? t + 1 : Math.max(0, TIER_POWER[t] + mod.power + (style === "precise" && t >= 2 ? 1 : 0));
  const might = Math.round((TIER_MIGHT[t] + late * Math.max(1, Math.round(TIER_MIGHT[t] * 0.25))) * mod.might);
  const cost = Math.max(2, Math.round((TIER_COST[t] + late * 4) * mod.cost));
  const qiShare = kind === "inner" || style === "method" ? 0.75 : 0.3;
  const qi = Math.max(1, Math.round(cost * qiShare));
  const stamina = Math.max(style === "method" ? 0 : 1, cost - qi);
  const rest = Math.max(0, TIER_REST[t] + mod.rest);
  const needsRank = style === "method" ? METHOD_NEEDS[t] : TIER_NEEDS[t];
  const needs = needsRank ? `${skill}:${needsRank}` : "";
  let newMech = mech;
  if (mech?.amount?.dice) newMech = { ...mech, amount: { dice: scaleDice(mech.amount.dice, style === "heavy" ? 1 : style === "precise" || style === "swift" ? -1 : 0) } };
  const speed = style === "method" ? METHOD_SPEED[Math.min(realm, METHOD_SPEED.length - 1)] : 0;
  return { style, power, might, qi, stamina, rest, needs, mech: newMech, speed };
}
const buildTechniques = () => TECHNIQUES.map(([id, label, summary, realm, path, skill, _power, kind, mech]) => {
  const b = balanceTechnique(id, realm, skill, kind, mech);
  const text = b.style === "method" ? summary.replace(/\(cultivation x[\d.]+\)/, `(cultivation x${b.speed})`) : summary;
  return { id, label, summary: `${text} ${STYLE_TEXT[b.style]}`, realm, path, skill, kind, tier: TECH_TIERS[realm], ...b };
});
const TECH_COLUMNS = [
  { id: "name", label: "Name", type: "text", maxLength: 60, required: true },
  { id: "notes", label: "What it does", type: "text", maxLength: 240 },
  { id: "skill", label: "Skill", type: "enum", values: SKILLS.map(([id]) => id), default: "qi_control" },
  { id: "power", label: "Power", type: "number", min: 0, max: 30, default: 1 },
  { id: "qi", label: "Qi cost", type: "number", min: 0, max: 500, default: 0 },
  { id: "stamina", label: "Stamina cost", type: "number", min: 0, max: 500, default: 0 },
  { id: "realm", label: "Minimum realm rank", type: "number", min: 0, max: 8, default: 0 },
  { id: "tier", label: "Tier", type: "enum", values: ["mortal", "spirit", "earth", "immortal", "heaven"], default: "mortal" },
  { id: "path", label: "Path", type: "text", maxLength: 20 },
  { id: "might", label: "Might", type: "number", min: 0, max: 60, default: 0 },
  { id: "rest", label: "Rest (turns)", type: "number", min: 0, max: 10, default: 0 },
  { id: "needs", label: "Needs skill rank", type: "text", maxLength: 40 },
  { id: "style", label: "Style", type: "text", maxLength: 20 },
  { id: "speed", label: "Cultivation speed (%)", type: "number", min: 0, max: 1000, default: 0 },
];
const techniqueRow = (list, t) => ({
  list,
  values: { name: t.label, notes: t.summary, skill: t.skill, power: t.power, qi: t.qi, stamina: t.stamina, realm: t.realm, tier: t.tier, path: t.path, might: t.might, rest: t.rest, needs: t.needs, style: t.style, ...(t.speed ? { speed: Math.round(t.speed * 100) } : {}) },
});

// ── What each skill does, shown on the Skills tab ──
let SKILL_TEXT = {
  swordsmanship: "Blade work of every kind: stances, footwork, sword forms and sword qi. Great successes disarm or slip past a guard.",
  fist_and_palm: "Fists, palms and grapples, with or without qi. Breaks guards and bones.",
  movement_arts: "Lightness skill: dodging, leaping, running across rooftops and water.",
  hidden_weapons: "Needles, darts, bows and anything thrown. Rewards precision over strength.",
  athletics: "Climbing, swimming, lifting and raw physical effort.",
  endurance: "Holding on through pain, poison, cold and exhaustion.",
  stealth: "Moving unseen, hiding and slipping away.",
  qi_control: "How finely you gather, guide and release qi. Governs breakthroughs, technique power and the risk of qi deviation.",
  perception: "Noticing details, traps, hidden enemies and lies in a room.",
  insight: "Reading intentions, moods and the dao behind things.",
  alchemy: "Refining pills, identifying herbs and spirit materials.",
  formations: "Arrays and talismans: building, breaking and reading them.",
  lore: "Knowledge of sects, realms, history and martial secrets.",
  medicine: "Treating wounds, poisons and damaged meridians.",
  persuasion: "Convincing, bargaining and winning people over honestly.",
  intimidation: "Pressure, killing intent and threats.",
  deception: "Lies, disguises and misdirection.",
};

const ABIL = ["str", "dex", "con", "int", "wis", "cha"];

function buildMechanics(m) {
  if (!m) return undefined;
  const out = { kind: m.kind, range: m.kind === "attack" || m.kind === "debuff" ? 4 : 0, targets: m.targets || (m.kind === "attack" || m.kind === "debuff" ? "enemy" : "self") };
  if (m.amount) out.amount = m.amount;
  if (m.temporary) out.temporary = m.temporary;
  if (m.damageType) out.damageType = m.damageType;
  out.cost = [{ pool: "qi", amount: m.qi }];
  return out;
}

// ── Items ──
// [id, label, summary, category, rarity, grade, stats, slots, worn, cost(low-grade stones)]
let ITEMS = [
  ["iron-sword", "Iron Sword", "A plain disciple's blade of folded iron.", "weapon", "mortal", "mid", { attack: 3 }, { main_hand: 1 }, { skills: ["swordsmanship"], flat: 1 }, 20],
  ["wooden-staff", "Hardwood Staff", "A staff of mountain ironwood.", "weapon", "mortal", "early", { attack: 2 }, { main_hand: 1 }, null, 8],
  ["hunting-bow", "Hunter's Bow", "Yew bow and a quiver of bone-tipped arrows.", "weapon", "mortal", "mid", { attack: 3 }, { main_hand: 1 }, { skills: ["hidden_weapons"], flat: 1 }, 25],
  ["throwing-needles", "Steel Throwing Needles", "A roll of slender needles for the hidden-weapon arts.", "weapon", "mortal", "late", { attack: 2 }, { off_hand: 1 }, { skills: ["hidden_weapons"], flat: 2 }, 30],
  ["outer-robe", "Outer Disciple Robe", "Grey robe of an outer disciple, lightly reinforced.", "armor", "mortal", "early", { guard: 1 }, { body: 1 }, null, 10],
  ["leather-vest", "Beast Leather Vest", "Tanned hide of a low-grade spirit beast.", "armor", "mortal", "late", { guard: 3 }, { body: 1 }, null, 40],
  ["cloth-boots", "Traveler's Cloth Boots", "Soft boots that make little sound.", "armor", "mortal", "early", { guard: 0 }, { feet: 1 }, { skills: ["stealth"], flat: 1 }, 6],
  ["disciple-token", "Outer Disciple Token", "Jade token proving sect membership.", "accessory", "mortal", "early", {}, { accessory: 1 }, { skills: ["persuasion"], flat: 1 }, 0],
  ["spirit-iron-sword", "Spirit Iron Sword", "A blade forged with spirit iron that hums with qi.", "weapon", "spirit", "early", { attack: 7 }, { main_hand: 1 }, { skills: ["swordsmanship"], flat: 2 }, 300],
  ["azure-cloud-robe", "Azure Cloud Robe", "Inner-disciple robe woven with cloud silk.", "armor", "spirit", "mid", { guard: 6 }, { body: 1 }, { skills: ["qi_control"], flat: 1 }, 450],
  ["swift-wind-boots", "Swift Wind Boots", "Boots engraved with a wind array.", "armor", "spirit", "early", { guard: 2 }, { feet: 1 }, { skills: ["movement_arts"], flat: 2 }, 280],
  ["jade-pendant", "Calming Jade Pendant", "Cool jade that steadies the heart.", "accessory", "spirit", "mid", {}, { accessory: 1 }, { skills: ["qi_control", "insight"], flat: 2 }, 400],
  ["blood-saber", "Blood Demon Saber", "A saber that drinks the blood it spills.", "weapon", "earth", "early", { attack: 14 }, { main_hand: 1 }, { skills: ["intimidation"], flat: 3 }, 3000],
  ["mountain-armor", "Mountain Guardian Armor", "Plates of earth-grade ore, heavy as a hill.", "armor", "earth", "mid", { guard: 14 }, { body: 1 }, { skills: ["endurance"], flat: 3 }, 3500],
  ["heaven-thunder-talisman", "Heaven Thunder Talisman", "A talisman sealing a fragment of tribulation lightning.", "accessory", "earth", "late", {}, { accessory: 1 }, { skills: ["formations"], flat: 4 }, 5000],
];

let PILLS = [
  ["qi-gathering-pill", "Qi Gathering Pill", "Restores qi and speeds cultivation.", "mortal", "mid", { restore: { pool: "qi", amount: { dice: "2d6" } } }, 15],
  ["minor-healing-pill", "Minor Healing Pill", "Closes wounds and mends bruised meridians.", "mortal", "mid", { kind: "heal", amount: { dice: "2d8" } }, 20],
  ["spirit-healing-pill", "Spirit Healing Pill", "A pill of spirit herbs that heals grave injuries.", "spirit", "mid", { kind: "heal", amount: { dice: "4d8" } }, 200],
  ["foundation-pill", "Foundation Establishment Pill", "Raises the chance of breaking through to Foundation Establishment.", "spirit", "late", null, 800],
];

function itemEntry([id, label, summary, category, rarity, grade, stats, slots, worn, cost]) {
  const item = { category, rarity, stats: { ...stats }, slots }; // P4-4: one tier per item, no Early/Mid/Late
  if (worn) item.worn = { modifiers: [{ to: "checks", skills: worn.skills, flat: worn.flat }] };
  if (cost > 0) item.cost = { amount: cost, unit: "low_stone" };
  return { id, label, summary, filters: { tier: rarity }, item };
}

function pillEntry([id, label, summary, rarity, grade, use, cost]) {
  const item = { category: "pill", rarity, stats: {}, cost: { amount: cost, unit: "low_stone" } };
  if (use) {
    item.use = { kind: use.kind || "buff", targets: "self", consumes: true };
    if (use.amount) item.use.amount = use.amount;
    if (use.restore) item.use.restore = use.restore;
  }
  return { id, label, summary, filters: { tier: rarity }, item };
}

// ── Loot tables: columns are Normal, Hard and Very Hard; layers replace these ids ──
const LOOT_BANDS = [
  {
    id: "mortal_loot",
    label: "Mortal and Body Tempering foes",
    rolls: [1, 1, 1],
    entries: [
      { coins: "low_stone", weight: [8, 8, 9], count: ["2d6", "1d6", "1d4"] },
      { item: "armory/qi-gathering-pill", weight: [4, 3, 2], count: 1 },
      { item: "armory/minor-healing-pill", weight: [2, 1, 1], count: 1 },
      { item: "armory/iron-sword", weight: [1, 1, 1], count: 1 },
    ],
  },
  {
    id: "foundation_loot",
    label: "Qi Condensation and Foundation Establishment foes",
    rolls: [1, 1, 1],
    entries: [
      { coins: "low_stone", weight: [7, 8, 9], count: ["4d8", "2d6", "1d6"] },
      { item: "armory/qi-gathering-pill", weight: [4, 3, 2], count: [2, 1, 1] },
      { item: "armory/minor-healing-pill", weight: [3, 2, 1], count: [2, 1, 1] },
      { item: "armory/spirit-healing-pill", weight: [1, 1, 1], count: 1 },
      { item: "armory/foundation-pill", weight: [1, 1, 1], count: 1 },
      { item: "armory/spirit-iron-sword", weight: [1, 1, 1], count: 1 },
    ],
  },
  {
    id: "core_loot",
    label: "Core Formation and Nascent Soul foes",
    rolls: [2, 1, 1],
    entries: [
      { coins: "mid_stone", weight: [6, 7, 7], count: ["1d4", 1, "1d4"] },
      { item: "armory/spirit-healing-pill", weight: [4, 3, 2], count: [2, 1, 1] },
      { item: "armory/foundation-pill", weight: [3, 2, 1], count: 1 },
      { item: "armory/spirit-iron-sword", weight: [2, 1, 1], count: 1 },
      { item: "armory/azure-cloud-robe", weight: [2, 1, 1], count: 1 },
      { item: "armory/swift-wind-boots", weight: [2, 1, 1], count: 1 },
      { item: "armory/jade-pendant", weight: [2, 1, 1], count: 1 },
      { item: "armory/blood-saber", weight: [1, 1, 1], count: 1 },
      { item: "armory/mountain-armor", weight: [1, 1, 1], count: 1 },
    ],
  },
  {
    id: "soul_loot",
    label: "Soul Transformation and Void Refinement foes",
    rolls: [2, 1, 3],
    entries: [
      { coins: "mid_stone", weight: [6, 7, 5], count: ["2d6", "1d6", "3d6"] },
      { item: "armory/spirit-healing-pill", weight: [4, 3, 5], count: [2, 1, 3] },
      { item: "armory/blood-saber", weight: [2, 1, 3], count: 1 },
      { item: "armory/mountain-armor", weight: [2, 1, 3], count: 1 },
      { item: "armory/heaven-thunder-talisman", weight: [1, 1, 2], count: 1 },
      { coins: "high_stone", weight: [1, 1, 2], count: 1 },
    ],
  },
  {
    id: "immortal_loot",
    label: "Immortal Ascension foes",
    rolls: [2, 1, 3],
    entries: [
      { coins: "high_stone", weight: [4, 5, 3], count: [1, 1, "1d4"] },
      { coins: "mid_stone", weight: [5, 5, 4], count: ["4d6", "2d6", "6d6"] },
      { item: "armory/spirit-healing-pill", weight: [3, 2, 4], count: [2, 1, 3] },
      { item: "armory/blood-saber", weight: [2, 1, 3], count: 1 },
      { item: "armory/mountain-armor", weight: [2, 1, 3], count: 1 },
      { item: "armory/heaven-thunder-talisman", weight: [2, 1, 4], count: [1, 1, 2] },
    ],
  },
];
const lootTablesFor = (mode) =>
  LOOT_BANDS.map(({ id, label, rolls, entries }) => ({
    id,
    label,
    rolls: rolls[mode],
    entries: entries.map(({ weight, count, ...entry }) => ({
      ...entry,
      weight: Array.isArray(weight) ? weight[mode] : weight,
      count: Array.isArray(count) ? count[mode] : count,
    })),
  }));
// ── P3-12.5: treasure and technique database ──
// Hidden in the catalogs: the game finds them through loot rolls, story finds (the keeper) and the
// Game Master. Numbers follow the grade scale of the items above. A world's own content keeps them.
const DB_TECHNIQUES = [
  // [id, label, summary, minRealm, path, skill, power, kind, mechanics]
  ["mist-veil-breathing", "Mist Veil Breathing Art", "A cultivation method of hermits: qi seeps in like mountain mist (cultivation x1.2).", 1, "any", "qi_control", 1, "inner", null],
  ["moonlit-lotus-sutra", "Moonlit Lotus Sutra", "A cultivation method practised under moonlight: pure, cold qi (cultivation x1.45).", 2, "righteous", "qi_control", 2, "inner", null],
  ["hundred-beasts-canon", "Hundred Beasts Devouring Canon", "A cultivation method that refines beast cores into qi (cultivation x1.45).", 3, "demonic", "qi_control", 2, "inner", null],
  ["thunder-heart-scripture", "Thunder Heart Scripture", "A cultivation method that tempers meridians with lightning (cultivation x1.7).", 4, "elemental", "qi_control", 3, "inner", null],
  ["sword-sea-classic", "Boundless Sword Sea Classic", "A cultivation method where every breath sharpens sword intent (cultivation x2).", 6, "sword", "qi_control", 3, "inner", null],
  ["iron-marrow-breathing", "Iron Marrow Breathing", "A cultivation method of soldiers and porters: qi is pressed into bone with every breath (cultivation x1).", 0, "asura", "qi_control", 1, "inner", null],
  ["clear-spring-method", "Clear Spring Heart Method", "A cultivation method of temple novices: still the heart and qi flows like a spring (cultivation x1).", 1, "righteous", "qi_control", 1, "inner", null],
  ["nine-yang-sun-art", "Nine Yang Sun Art", "A cultivation method that drinks the morning sun; blazing, dangerous without yin (cultivation x1).", 2, "elemental", "qi_control", 2, "inner", null],
  ["frost-moon-sutra", "Frost Moon Sutra", "A cultivation method of the Northern Sea: cold, patient, flawless qi (cultivation x1).", 3, "any", "qi_control", 2, "inner", null],
  ["azure-dragon-breath", "Azure Dragon Breathing Classic", "A cultivation method said to copy a dragon's breath: long, deep, endless (cultivation x1).", 4, "any", "qi_control", 3, "inner", null],
  ["ghost-marrow-scripture", "Ghost Marrow Scripture", "A demonic cultivation method that draws yin qi from graves (cultivation x1).", 5, "demonic", "qi_control", 3, "inner", null],
  ["golden-lotus-throne", "Golden Lotus Throne Sutra", "A Buddhist cultivation method of the lotus throne: qi rises like incense (cultivation x1).", 6, "righteous", "qi_control", 3, "inner", null],
  ["star-swallowing-art", "Star Swallowing Art", "A forbidden cultivation method that swallows starlight itself (cultivation x1).", 7, "any", "qi_control", 4, "inner", null],
  ["heaven-dao-canon", "Heavenly Dao Origin Canon", "A legendary cultivation method said to mirror heaven itself (cultivation x2.4).", 8, "any", "qi_control", 4, "inner", null],
  ["falling-leaf-sword", "Falling Leaf Sword", "Light cuts that drift and land where the foe least expects.", 0, "any", "swordsmanship", 2, "martial", { kind: "attack", amount: { dice: "1d8" }, damageType: "slash" }],
  ["crescent-moon-slash", "Crescent Moon Slash", "A wide arc of sword light.", 1, "sword", "swordsmanship", 3, "martial", { kind: "attack", amount: { dice: "2d6" }, damageType: "sword qi" }],
  ["three-thousand-threads", "Three Thousand Threads Sword", "A storm of fine sword threads that bind and cut.", 3, "sword", "swordsmanship", 5, "inner", { kind: "attack", amount: { dice: "3d6" }, damageType: "sword qi" }],
  ["star-falling-sword", "Star-Falling Sword", "One cut that drops like a falling star.", 5, "sword", "swordsmanship", 8, "martial", { kind: "attack", amount: { dice: "5d8" }, damageType: "sword qi" }],
  ["cloud-ladder-step", "Cloud Ladder Step", "Step on air itself for a breath.", 1, "any", "movement_arts", 3, "martial", { kind: "buff", temporary: { flat: 4 } }],
  ["phantom-flash", "Phantom Flash", "Leave an afterimage and strike from its side.", 2, "any", "movement_arts", 4, "martial", { kind: "buff", temporary: { flat: 6 } }],
  ["shrinking-earth-step", "Shrinking Earth Step", "A hundred paces become one.", 4, "any", "movement_arts", 6, "inner", { kind: "buff", temporary: { dice: "2d6" } }],
  ["void-step", "Void Walking Step", "Walk through the gaps in space.", 6, "any", "movement_arts", 9, "inner", { kind: "buff", temporary: { dice: "3d8" } }],
  ["tiger-claw-fist", "Black Tiger Claw", "A raking claw strike that tears flesh.", 0, "any", "fist_and_palm", 2, "martial", { kind: "attack", amount: { dice: "1d8" }, damageType: "slash" }],
  ["collapsing-mountain-palm", "Collapsing Mountain Palm", "A palm that brings the weight of a mountain.", 2, "any", "fist_and_palm", 4, "martial", { kind: "attack", amount: { dice: "2d8" }, damageType: "blunt" }],
  ["dragon-elephant-fist", "Dragon Elephant Fist", "The strength of a dragon and an elephant in one blow.", 4, "asura", "fist_and_palm", 7, "martial", { kind: "attack", amount: { dice: "4d8" }, damageType: "blunt" }],
  ["flying-needle", "Flying Needle Rain", "A spray of qi-guided needles.", 1, "any", "hidden_weapons", 3, "martial", { kind: "attack", amount: { dice: "2d6" }, damageType: "pierce" }],
  ["shadow-concealment", "Shadow Concealment Art", "Fold your aura into the shadows.", 1, "demonic", "stealth", 3, "inner", { kind: "buff", temporary: { flat: 5 } }],
  ["iron-skin", "Iron Skin Art", "Temper skin until blades skid off it.", 0, "any", "endurance", 2, "inner", { kind: "buff", temporary: { flat: 3 } }],
  ["vajra-body", "Indestructible Vajra Body", "A golden body that shrugs off blows.", 4, "righteous", "endurance", 6, "inner", { kind: "buff", temporary: { dice: "2d8" } }],
  ["spirit-sense", "Divine Sense Sweep", "Spread your sense across a valley.", 3, "any", "perception", 4, "inner", { kind: "buff", temporary: { flat: 5 } }],
  ["green-wood-healing", "Green Wood Rejuvenation", "Wood qi knits wounds.", 2, "any", "medicine", 4, "inner", { kind: "heal", amount: { dice: "2d8" }, targets: "ally" }],
  ["nine-turn-alchemy", "Nine Turns Pill Refinement", "An alchemy art that refines a pill nine times.", 3, "any", "alchemy", 5, "inner", { kind: "buff", temporary: { flat: 5 } }],
  ["killing-array", "Ten Directions Killing Array", "A formation of hidden blades on every side.", 4, "any", "formations", 7, "inner", { kind: "attack", amount: { dice: "4d8" }, damageType: "formation" }],
  // Path sets: each path gets an art for every stage of the climb.
  ["upright-sword-heart", "Upright Heart Sword", "A righteous sword that strikes only the guilty, and strikes true.", 2, "righteous", "swordsmanship", 4, "martial", { kind: "attack", amount: { dice: "2d8" }, damageType: "sword qi" }],
  ["buddha-palm", "Thousand Hands Buddha Palm", "A storm of golden palms.", 5, "righteous", "fist_and_palm", 8, "inner", { kind: "attack", amount: { dice: "5d8" }, damageType: "holy" }],
  ["purifying-light", "Purifying Lotus Light", "Light that burns away poison and demonic qi.", 3, "righteous", "medicine", 5, "inner", { kind: "heal", amount: { dice: "3d8" }, targets: "ally" }],
  ["soul-devouring-claw", "Soul Devouring Claw", "Tears at the soul as well as the flesh.", 2, "demonic", "fist_and_palm", 4, "martial", { kind: "attack", amount: { dice: "2d8" }, damageType: "soul" }],
  ["blood-shadow-escape", "Blood Shadow Escape", "Burn blood essence to vanish in a red mist.", 3, "demonic", "movement_arts", 5, "inner", { kind: "buff", temporary: { dice: "2d6" } }],
  ["myriad-ghost-banner", "Myriad Ghost Banner Art", "Unleash the ghosts sealed in a banner.", 5, "demonic", "formations", 8, "inner", { kind: "attack", amount: { dice: "5d8" }, damageType: "soul" }],
  ["war-god-stomp", "War God Stomp", "A stomp that cracks the ground and staggers all around.", 2, "asura", "athletics", 4, "martial", { kind: "attack", amount: { dice: "2d8" }, damageType: "blunt" }],
  ["asura-blood-rage", "Asura Blood Rage", "Pain becomes power.", 3, "asura", "endurance", 5, "inner", { kind: "buff", temporary: { dice: "2d8" } }],
  ["heaven-shaking-fist", "Heaven Shaking Fist", "A fist that answers heaven's thunder with its own.", 6, "asura", "fist_and_palm", 9, "martial", { kind: "attack", amount: { dice: "6d8" }, damageType: "blunt" }],
  ["five-element-wheel", "Five Elements Wheel", "A wheel of five elements that grinds a foe down.", 2, "elemental", "qi_control", 4, "inner", { kind: "attack", amount: { dice: "2d8" }, damageType: "elemental" }],
  ["frost-domain", "Frozen Thousand Li", "A field of frost that slows all within.", 4, "elemental", "qi_control", 6, "inner", { kind: "attack", amount: { dice: "3d8" }, damageType: "ice" }],
  ["nine-heavens-thunder", "Nine Heavens Thunder Calling", "Call lightning down from a clear sky.", 6, "elemental", "qi_control", 9, "inner", { kind: "attack", amount: { dice: "6d8" }, damageType: "lightning" }],
  ["sword-intent-domain", "Sword Intent Domain", "Within it, every breath carries a blade.", 5, "sword", "swordsmanship", 8, "inner", { kind: "buff", temporary: { dice: "3d6" } }],
  ["one-sword-heaven", "One Sword Severs Heaven", "The last sword: everything in one cut.", 7, "sword", "swordsmanship", 11, "inner", { kind: "attack", amount: { dice: "7d8" }, damageType: "sword qi" }],
];
const DB_ITEMS = [
  // [id, label, summary, kind, tier, grade, stats, slots, bonus, price]
  ["bamboo-sword", "Purple Bamboo Sword", "Light and swift; a beginner's favourite.", "weapon", "mortal", "mid", { attack: 3 }, { main_hand: 1 }, { skills: ["swordsmanship"], flat: 1 }, 40],
  ["bronze-saber", "Bronze Ring Saber", "Rings jingle along the back of the blade.", "weapon", "mortal", "late", { attack: 4 }, { main_hand: 1 }, { skills: ["intimidation"], flat: 1 }, 60],
  ["leather-vest", "Wolf Leather Vest", "Tough hide from a spirit wolf.", "armor", "mortal", "mid", { guard: 3 }, { body: 1 }, { skills: ["endurance"], flat: 1 }, 45],
  ["copper-bracers", "Copper Bracers", "Turn a blade aside at the wrist.", "armor", "mortal", "early", { guard: 1 }, { accessory: 1 }, { skills: ["fist_and_palm"], flat: 1 }, 25],
  ["luck-charm", "Red String Luck Charm", "A grandmother's knot for safe travels.", "accessory", "mortal", "early", {}, { accessory: 1 }, { skills: ["perception"], flat: 1 }, 20],
  ["thunder-vein-sword", "Thunder Vein Sword", "Lightning veins run through the blade; it crackles when drawn.", "weapon", "spirit", "mid", { attack: 8 }, { main_hand: 1 }, { skills: ["swordsmanship"], flat: 2 }, 420],
  ["ember-fang-saber", "Ember Fang Saber", "A saber whose edge glows like coals.", "weapon", "spirit", "mid", { attack: 8 }, { main_hand: 1 }, { skills: ["intimidation"], flat: 2 }, 420],
  ["frost-edge", "Frost Edge Sword", "Cold qi frosts the blade at a touch.", "weapon", "spirit", "mid", { attack: 8 }, { main_hand: 1 }, { skills: ["swordsmanship"], flat: 2 }, 420],
  ["serpent-whip", "Green Serpent Whip", "Coils like a living snake.", "weapon", "spirit", "early", { attack: 6 }, { main_hand: 1 }, { skills: ["hidden_weapons"], flat: 2 }, 300],
  ["iron-scale-armor", "Black Iron Scale Armor", "Scales of spirit iron sewn on silk.", "armor", "spirit", "late", { guard: 8 }, { body: 1 }, { skills: ["endurance"], flat: 2 }, 520],
  ["cloud-step-boots", "Cloud Step Boots", "Light enough to run on reeds.", "armor", "spirit", "mid", { guard: 3 }, { feet: 1 }, { skills: ["movement_arts"], flat: 3 }, 450],
  ["spirit-ring", "Spirit Gathering Ring", "Draws a little qi to the wearer.", "accessory", "spirit", "mid", {}, { accessory: 1 }, { skills: ["qi_control"], flat: 2 }, 480],
  ["storage-pouch", "Qiankun Storage Pouch", "Holds a room's worth of things in a palm.", "accessory", "spirit", "late", {}, { accessory: 1 }, { skills: ["lore"], flat: 1 }, 600],
  ["thunder-spear", "Thunder Roar Spear", "Every thrust cracks like thunder.", "weapon", "earth", "mid", { attack: 15 }, { main_hand: 1 }, { skills: ["athletics"], flat: 3 }, 3800],
  ["moon-sword", "Cold Moon Sword", "Forged under a lunar eclipse.", "weapon", "earth", "late", { attack: 16 }, { main_hand: 1 }, { skills: ["swordsmanship"], flat: 4 }, 4500],
  ["phoenix-robe", "Vermilion Phoenix Robe", "Feathers of a fire bird woven into silk.", "armor", "earth", "late", { guard: 15 }, { body: 1 }, { skills: ["qi_control"], flat: 3 }, 4800],
  ["soul-bell", "Soul Calming Bell", "Its toll clears the mind of illusions.", "accessory", "earth", "mid", {}, { accessory: 1 }, { skills: ["insight", "perception"], flat: 3 }, 4000],
  ["dragon-bone-sword", "Dragon Bone Sword", "Carved from the spine of a true dragon.", "weapon", "immortal", "mid", { attack: 24 }, { main_hand: 1 }, { skills: ["swordsmanship"], flat: 5 }, 40000],
  ["star-armor", "Star River Armor", "Starlight held in woven plates.", "armor", "immortal", "late", { guard: 24 }, { body: 1 }, { skills: ["endurance"], flat: 5 }, 45000],
  ["void-ring", "Void Mustard Ring", "A world inside a mustard seed.", "accessory", "immortal", "early", {}, { accessory: 1 }, { skills: ["formations", "lore"], flat: 4 }, 35000],
  ["heaven-sword", "Heaven Severing Sword", "Said to have cut a tribulation cloud in two.", "weapon", "heaven", "late", { attack: 38 }, { main_hand: 1 }, { skills: ["swordsmanship"], flat: 7 }, 300000],
  ["chaos-pearl", "Primordial Chaos Pearl", "A pearl from before heaven and earth parted.", "accessory", "heaven", "mid", {}, { accessory: 1 }, { skills: ["qi_control", "insight"], flat: 6 }, 250000],
  ["straw-hat", "Wanderer's Straw Hat", "Keeps off rain and curious eyes.", "armor", "mortal", "early", { guard: 1 }, { head: 1 }, { skills: ["stealth"], flat: 1 }, 15],
  ["wooden-shield", "Ironwood Buckler", "A small shield of ironwood.", "armor", "mortal", "mid", { guard: 2 }, { off_hand: 1 }, { skills: ["endurance"], flat: 1 }, 35],
  ["throwing-knives", "Willow Leaf Knives", "A belt of thin throwing knives.", "weapon", "mortal", "mid", { attack: 3 }, { off_hand: 1 }, { skills: ["hidden_weapons"], flat: 1 }, 40],
  ["jade-hairpin", "Jade Hairpin", "A plain hairpin that hides a needle.", "accessory", "mortal", "late", {}, { accessory: 1 }, { skills: ["hidden_weapons"], flat: 2 }, 55],
  ["white-jade-crown", "White Jade Crown", "Clears the mind while cultivating.", "armor", "spirit", "mid", { guard: 2 }, { head: 1 }, { skills: ["qi_control"], flat: 2 }, 380],
  ["turtle-shell-shield", "Black Tortoise Shield", "Shell of a spirit tortoise.", "armor", "spirit", "late", { guard: 7 }, { off_hand: 1 }, { skills: ["endurance"], flat: 2 }, 500],
  ["alchemy-cauldron", "Small Purple Cauldron", "A portable alchemy cauldron.", "accessory", "spirit", "early", {}, { accessory: 1 }, { skills: ["alchemy"], flat: 3 }, 350],
  ["array-flags", "Five Direction Array Flags", "Plant them to raise a formation.", "accessory", "spirit", "mid", {}, { accessory: 1 }, { skills: ["formations"], flat: 3 }, 420],
  ["beast-bag", "Spirit Beast Bag", "A pouch that houses a tamed spirit beast.", "accessory", "spirit", "late", {}, { accessory: 1 }, { skills: ["perception"], flat: 3 }, 550],
  ["righteous-sword", "Haoran Righteous Sword", "Glows brighter near demonic qi. Righteous path.", "weapon", "earth", "mid", { attack: 14 }, { main_hand: 1 }, { skills: ["swordsmanship", "persuasion"], flat: 3 }, 4000],
  ["demon-mask", "Thousand Faces Demon Mask", "A face no one remembers. Demonic path.", "armor", "earth", "mid", { guard: 6 }, { head: 1 }, { skills: ["deception", "stealth"], flat: 4 }, 4200],
  ["asura-gauntlets", "Asura War Gauntlets", "Spiked gauntlets that drink the wearer's rage. Asura path.", "weapon", "earth", "late", { attack: 16 }, { main_hand: 1 }, { skills: ["fist_and_palm"], flat: 4 }, 4600],
  ["elemental-fan", "Five Elements Feather Fan", "Each wave calls a different element. Elemental path.", "weapon", "earth", "mid", { attack: 13 }, { main_hand: 1 }, { skills: ["qi_control"], flat: 4 }, 4300],
  ["sword-box", "Nine Swords Box", "A box of nine flying swords. Sword path.", "accessory", "earth", "late", {}, { accessory: 1 }, { skills: ["swordsmanship"], flat: 4 }, 5000],
  ["heaven-eye-crown", "Heaven Eye Crown", "Sees through illusions and formations.", "armor", "immortal", "mid", { guard: 10 }, { head: 1 }, { skills: ["perception", "insight"], flat: 5 }, 38000],
  ["golden-crow-shield", "Golden Crow Sun Shield", "Burns any hand that strikes it.", "armor", "immortal", "late", { guard: 22 }, { off_hand: 1 }, { skills: ["endurance"], flat: 5 }, 42000],
  ["phoenix-boots", "Phoenix Wing Boots", "Leave trails of fire in the sky.", "armor", "immortal", "mid", { guard: 8 }, { feet: 1 }, { skills: ["movement_arts"], flat: 6 }, 40000],
  ["dao-mirror", "Dao Reflecting Mirror", "Shows the truth of any technique it sees.", "accessory", "heaven", "late", {}, { accessory: 1 }, { skills: ["insight", "lore"], flat: 8 }, 280000],
  ["immortal-robe", "Robe of Nine Heavens", "Woven from clouds above the ninth heaven.", "armor", "heaven", "mid", { guard: 45 }, { body: 1 }, { skills: ["qi_control"], flat: 7 }, 260000],
];
// Rare drops: each table gets the treasures of its grade.
const DB_BAND_TIER = { mortal_loot: "mortal", foundation_loot: "spirit", core_loot: "earth", soul_loot: "immortal", immortal_loot: "heaven" };
for (const band of LOOT_BANDS) {
  const tier = DB_BAND_TIER[band.id];
  for (const item of DB_ITEMS.filter((one) => one[4] === tier))
    band.entries.push({ item: `armory/${item[0]}`, weight: [1, 1, 1], count: 1 });
}
const addDatabase = () => {
  for (const t of DB_TECHNIQUES) if (!TECHNIQUES.some((one) => one[0] === t[0])) TECHNIQUES.push(t);
  for (const i of DB_ITEMS) if (!ITEMS.some((one) => one[0] === i[0])) ITEMS.push(i);
};
addDatabase();

const LOOT_TABLES = lootTablesFor(0);
const HARD_LOOT_TABLES = lootTablesFor(1);
const VERY_HARD_LOOT_TABLES = lootTablesFor(2);

// ── A strong model's content file replaces any of the lists above (see world-kit/PROMPT.md) ──
const contentPath = process.argv[2];
if (contentPath) {
  const C = JSON.parse(readFileSync(contentPath, "utf8"));
  if (C.meta) META = { ...META, ...C.meta };
  if (C.realms) REALMS = C.realms.map((r) => [r.id, r.label]);
  if (C.realms) LIFESPANS = C.realms.map((r, i) => r.lifespan ?? LIFESPANS[Math.min(i, LIFESPANS.length - 1)]);
  if (C.realms) REALM_STATS = { bonus: C.realms.map((r) => r.checkBonus), health: C.realms.map((r) => r.health), qi: C.realms.map((r) => r.qi) };
  if (C.itemTiers) TIERS = C.itemTiers.map((t) => [t.id, t.label]);
  if (C.techniqueTierByRealm) TECH_TIERS = C.techniqueTierByRealm;
  if (C.skills) {
    SKILLS = C.skills.map((k) => [k.id, k.label, k.ability, k.section]);
    SKILL_TEXT = Object.fromEntries(C.skills.map((k) => [k.id, k.text]));
  }
  if (C.paths) {
    PATHS = [["none", "No path yet"], ...C.paths.map((x) => [x.id, x.label])];
    paths = C.paths.map((x) => [x.id, x.label, x.summary, x.add ?? {}, x.skills ?? []]);
  }
  if (C.spiritRoots) {
    ROOTS = [["none", "Unawakened"], ...C.spiritRoots.map((x) => [x.id, x.label])];
    roots = C.spiritRoots.map((x) => [x.id, x.label, x.summary, x.add ?? {}]);
  }
  if (C.origins) origins = C.origins.map((x) => ({ id: x.id, label: x.label, summary: x.summary, add: x.add ?? {}, skills: x.skills ?? [], notes: x.notes ?? "" }));
  if (C.fates) fates = C.fates.map((x) => [x.id, x.label, x.summary, x.add ?? {}, x.skills ?? []]);
  if (C.techniques) TECHNIQUES = C.techniques.map((t) => [t.id, t.label, t.summary, t.realm, t.path, t.skill, t.power, t.kind, t.mechanics ?? null]);
  if (C.items) ITEMS = C.items.map((i) => [i.id, i.label, i.summary, i.category, i.tier, i.grade, i.stats ?? {}, i.slots ?? {}, i.worn ?? null, i.cost ?? 0]);
  if (C.pills) PILLS = C.pills.map((i) => [i.id, i.label, i.summary, i.tier, i.grade, i.use ?? null, i.cost ?? 0]);
  if (C.startingKits) KITS = C.startingKits;
}
if (process.env.DUMP_CONTENT) {
  writeFileSync(process.env.DUMP_CONTENT, JSON.stringify({
    meta: META,
    realms: REALMS.map(([id, label], i) => ({ id, label, checkBonus: REALM_STATS.bonus[i], health: REALM_STATS.health[i], qi: REALM_STATS.qi[i] })),
    itemTiers: TIERS.map(([id, label]) => ({ id, label })),
    techniqueTierByRealm: TECH_TIERS,
    skills: SKILLS.map(([id, label, ability, section]) => ({ id, label, ability, section, text: SKILL_TEXT[id] })),
    origins,
    spiritRoots: roots.map(([id, label, summary, add]) => ({ id, label, summary, add })),
    paths: paths.map(([id, label, summary, add, skills]) => ({ id, label, summary, add, skills })),
    fates: fates.map(([id, label, summary, add, skills]) => ({ id, label, summary, add, skills })),
    techniques: TECHNIQUES.map(([id, label, summary, realm, path, skill, power, kind, mechanics]) => ({ id, label, summary, realm, path, skill, power, kind, mechanics })),
    items: ITEMS.map(([id, label, summary, category, tier, grade, stats, slots, worn, cost]) => ({ id, label, summary, category, tier, grade, stats, slots, worn, cost })),
    pills: PILLS.map(([id, label, summary, tier, grade, use, cost]) => ({ id, label, summary, tier, grade, use, cost })),
    startingKits: KITS,
  }, null, 2));
}

const techniques = buildTechniques();

// A world's own lists keep the database too.
addDatabase();

const ruleset = {
  $comment: "Cultivation: a Voyage-style xianxia ruleset for Marinara Engine. Realms are the main level, items have five tiers and weapons a soul of their own (element, synergy, art, growth), traits come from the guided builder, and checks land in Voyage-like bands.",
  schemaVersion: 1,
  id: META.id,
  version: VERSION,
  name: META.name,
  edition: "Xianxia realms, tiered gear, traits and outcome bands",
  license: { spdx: "CC0-1.0", attribution: "Written for Taha's Marinara fork." },
  coverage: {
    checks: true,
    saves: false,
    sheet: true,
    resources: true,
    rests: true,
    combat: false,
    summary: "d20 plus attribute and skill rank, landing in Voyage-style bands. Cultivation realms raise every number, gear has Mortal to Heaven tiers, traits come from a guided builder.",
  },
  resolution: {
    kind: "dice-sum",
    dice: { count: 1, sides: 20 },
    abilityModifier: { op: "floorHalfMinusTen" },
    proficiencyTiers: [
      { id: "untrained", label: "Untrained" },
      { id: "novice", label: "Novice", flat: 2 },
      { id: "adept", label: "Adept", flat: 4 },
      { id: "expert", label: "Expert", flat: 6 },
      { id: "master", label: "Master", flat: 8 },
      { id: "grandmaster", label: "Grandmaster", flat: 10 },
    ],
    advantage: true,
    adjust: [{ value: { derived: "realm_bonus" } }],
    outcomes: {
      by: "margin",
      naturals: "shift",
      tiers: [
        { id: "critical_success", label: "Critical Success", atLeast: 10, success: true, critical: true, text: "Everything goes right and more. Add an extra benefit or a decisive blow." },
        { id: "great_success", label: "Great Success", atLeast: 5, success: true, text: "Clean, impressive success with a small bonus." },
        { id: "success", label: "Success", atLeast: 0, success: true, text: "The character does what they set out to do." },
        { id: "mixed", label: "Mixed", atLeast: -2, success: true, text: "It works, but at a cost: an injury, lost time, a new enemy or a weaker effect." },
        { id: "failure", label: "Failure", atLeast: -9, text: "It does not work and the situation gets worse." },
        { id: "critical_failure", label: "Critical Failure", critical: true, text: "A disaster: qi backlash, a broken item, or a dangerous turn." },
      ],
    },
    difficultyLadder: [
      { label: "Trivial", dc: 5 },
      { label: "Easy", dc: 8 },
      { label: "Normal", dc: 12 },
      { label: "Hard", dc: 15 },
      { label: "Very Hard", dc: 18 },
      { label: "Heroic", dc: 22 },
      { label: "Heaven-Defying", dc: 27 },
    ],
  },
  sheet: {
    version: 2,
    progress: {},
    rankDisplay: "label",
    sections: [
      { id: "cultivation", label: "Cultivation" },
      { id: "martial", label: "Martial Arts" },
      { id: "body", label: "Body" },
      { id: "dao", label: "Dao" },
      { id: "craft", label: "Crafts and Knowledge" },
      { id: "social", label: "Social" },
      { id: "combat", label: "Combat" },
      { id: "traits", label: "Traits" },
      { id: "techniques", label: "Techniques" },
    ],
    abilities: [
      ["str", "Strength", "STR"],
      ["dex", "Dexterity", "DEX"],
      ["con", "Constitution", "CON"],
      ["int", "Intelligence", "INT"],
      ["wis", "Wisdom", "WIS"],
      ["cha", "Charisma", "CHA"],
    ].map(([id, label, short]) => ({ id, label, short, min: 1, max: 40, default: 10 })),
    skills: SKILLS.map(([id, label, ability, section]) => ({ id, label, ability, section })),
    fields: [
      { id: "realm", label: "Realm", type: "enum", values: REALMS.map(([id]) => id), valueLabels: Object.fromEntries(REALMS), default: "body_tempering", section: "cultivation" },
      { id: "stage", label: "Stage", type: "number", min: 1, max: 9, default: 1, section: "cultivation" },
      { id: "foundation", label: "Foundation", type: "number", min: 0, max: 20, default: 0, section: "cultivation" },
      { id: "age", label: "Age (years)", type: "number", min: 1, max: 100000, default: 18, section: "cultivation" },
      { id: "attribute_points", label: "Attribute points", type: "number", min: 0, max: 60, default: 0, section: "cultivation" },
      { id: "spirit_root", label: "Spirit Root", type: "enum", values: ROOTS.map(([id]) => id), valueLabels: Object.fromEntries(ROOTS), default: "none", section: "cultivation" },
      { id: "path", label: "Path", type: "enum", values: PATHS.map(([id]) => id), valueLabels: Object.fromEntries(PATHS), default: "none", section: "cultivation" },
      { id: "origin", label: "Origin", type: "text", maxLength: 60, section: "traits" },
      { id: "sect", label: "Sect", type: "text", maxLength: 80, section: "traits" },
      { id: "title", label: "Title", type: "text", maxLength: 80, section: "traits" },
      { id: "show_guide", label: "Show skill guide rows", type: "boolean", default: false, section: "techniques" },
    ],
    derived: [
      { id: "realm_index", label: "Realm rank", op: "enumTable", from: { field: "realm" }, table: realmTable(REALMS.map((_, i) => i)), section: "cultivation" },
      { id: "lifespan", label: "Lifespan (years)", op: "enumTable", from: { field: "realm" }, table: realmTable(LIFESPANS), section: "cultivation" },
      { id: "realm_bonus", label: "Realm bonus to checks", op: "enumTable", from: { field: "realm" }, table: realmTable(REALM_STATS.bonus), section: "cultivation" },
      { id: "realm_health", label: "Realm health", op: "enumTable", from: { field: "realm" }, table: realmTable(REALM_STATS.health), section: "cultivation" },
      { id: "realm_qi", label: "Realm qi", op: "enumTable", from: { field: "realm" }, table: realmTable(REALM_STATS.qi), section: "cultivation" },
      { id: "stage_growth", label: "Stage growth", op: "scale", of: { field: "stage" }, multiplier: 4, section: "cultivation" },
      { id: "realm_step", label: "Realm step", op: "sum", of: [{ const: 1 }, { derived: "realm_index" }], section: "cultivation" },
      { id: "foundation_depth", label: "Foundation depth", op: "multiply", of: [{ field: "foundation" }, { derived: "realm_step" }], section: "cultivation" },
      { id: "foundation_growth", label: "Foundation growth", op: "scale", of: { derived: "foundation_depth" }, multiplier: 0.5, round: "down", section: "cultivation" },
      { id: "con_health", label: "Constitution health", op: "scale", of: { abilityScore: "con" }, multiplier: 3, section: "cultivation" },
      { id: "wis_qi", label: "Wisdom qi", op: "scale", of: { abilityScore: "wis" }, multiplier: 2, section: "cultivation" },
      { id: "health_max", label: "Health maximum", op: "sum", of: [{ const: 20 }, { derived: "con_health" }, { derived: "realm_health" }, { derived: "stage_growth" }, { derived: "foundation_growth" }], section: "cultivation" },
      { id: "qi_max", label: "Qi maximum", op: "sum", of: [{ const: 10 }, { derived: "wis_qi" }, { derived: "realm_qi" }, { derived: "stage_growth" }, { derived: "foundation_growth" }], section: "cultivation" },
      { id: "stamina_max", label: "Stamina maximum", op: "sum", of: [{ const: 20 }, { abilityScore: "str" }, { abilityScore: "con" }, { derived: "realm_health" }], section: "cultivation" },
      { id: "attack_power", label: "Attack", op: "sum", of: [{ abilityMod: "str" }, { derived: "realm_bonus" }, { itemStat: { stat: "attack", from: "worn", pick: "sum" } }], section: "combat" },
      { id: "defense", label: "Defense", op: "sum", of: [{ const: 10 }, { abilityMod: "dex" }, { derived: "realm_bonus" }, { itemStat: { stat: "guard", from: "worn", pick: "sum" } }], section: "combat" },
    ],
    lists: [
      {
        id: "traits",
        label: "Traits",
        section: "traits",
        maxItems: 20,
        columns: [
          { id: "name", label: "Name", type: "text", maxLength: 60, required: true },
          { id: "notes", label: "Effect", type: "text", maxLength: 240 },
        ],
      },
      {
        id: "techniques",
        label: "Techniques",
        section: "techniques",
        maxItems: 40,
        columns: TECH_COLUMNS,
      },
      {
        id: "discovered",
        label: "Discovered techniques (locked)",
        section: "techniques",
        maxItems: 40,
        columns: TECH_COLUMNS,
      },
      {
        id: "skill_notes",
        label: "Skill guide",
        section: "techniques",
        maxItems: 40,
        hideWhen: { field: "show_guide", equals: false },
        columns: [
          { id: "name", label: "Name", type: "text", maxLength: 60, required: true },
          { id: "notes", label: "What it does", type: "text", maxLength: 240 },
        ],
      },
    ],
    live: {
      pools: [
        { id: "health", label: "Health", max: { derived: "health_max" }, display: "bar" },
        { id: "stamina", label: "Stamina", max: { derived: "stamina_max" }, display: "bar" },
        { id: "qi", label: "Qi", max: { derived: "qi_max" }, display: "bar" },
      ],
      tracks: [
        { id: "breakthrough", label: "Breakthrough progress", min: 0, max: 100, default: 0, alwaysShow: true, display: "bar" },
        { id: "path_affinity", label: "Path affinity", min: -10, max: 10, default: 0, alwaysShow: true, display: "bar", hideWhen: { field: "path", equals: "none" } },
      ],
      conditions: [
        { id: "injured_meridians", label: "Injured Meridians" },
        { id: "qi_deviation", label: "Qi Deviation" },
        { id: "poisoned", label: "Poisoned" },
        { id: "exhausted", label: "Exhausted" },
        { id: "enlightened", label: "Enlightened" },
      ],
    },
    builder: {
      tier: "novice",
      steps: [
        { id: "origin", label: "Origin", kind: "catalog", catalog: "origins", field: "origin" },
        { id: "root", label: "Spirit Root", kind: "catalog", catalog: "roots", field: "spirit_root" },
        { id: "path", label: "Path", kind: "catalog", catalog: "paths", field: "path", min: 0 },
        { id: "start", label: "Story Start", kind: "catalog", catalog: "story_starts", min: 0, max: 1 },
        { id: "meridians", label: "Meridians, Physique & Bloodline", kind: "catalog", catalog: "meridians", min: 0, max: 2 },
        { id: "qi_foundation", label: "Qi Foundation", kind: "catalog", catalog: "qi_foundations", min: 0, max: 1 },
        { id: "qi_nature", label: "Qi Nature", kind: "catalog", catalog: "qi_natures", min: 0, max: 1 },
        { id: "mentor", label: "Mentor & Companion", kind: "catalog", catalog: "mentors", min: 0, max: 2 },
        { id: "fate", label: "Fate", kind: "catalog", catalog: "fates", min: 1, max: 2 },
        { id: "scores", label: "Attributes", kind: "abilities", methods: { pointBuy: { budget: 12, costs: [[8, 0], [9, 1], [10, 2], [11, 3], [12, 4], [13, 5], [14, 7], [15, 9]] }, manual: true } },
        { id: "skills", label: "Skills", kind: "trained", choose: [{ what: "skills", count: 2 }] },
        { id: "technique", label: "Technique", kind: "catalog", catalog: "techniques", min: 1, max: 2, upTo: { filter: "realm", value: { derived: "realm_index" } } },
        { id: "gear", label: "Starting gear", kind: "startingGear" },
      ],
    },
  },
  rests: [
    {
      id: "meditate",
      label: "Meditate",
      restore: [
        { pool: "qi", by: { fractionOfMax: 0.4 } },
        { pool: "stamina", by: { fractionOfMax: 0.5 } },
        { pool: "health", by: { fractionOfMax: 0.1 } },
      ],
      clear: { conditions: ["exhausted"] },
    },
    {
      id: "seclusion",
      label: "Closed-door seclusion",
      restore: [
        { pool: "qi", to: "max" },
        { pool: "stamina", to: "max" },
        { pool: "health", by: { fractionOfMax: 0.5 } },
      ],
      clear: { conditions: ["exhausted", "injured_meridians"] },
    },
  ],
  gm: {
    checkGuidance: "This is a xianxia cultivation game. When an action's outcome is in doubt, call for a check with the most fitting skill and pick a difficulty from the ladder; a foe or obstacle of a higher realm is at least Very Hard. The Engine rolls and names the band. Narrate exactly that band: Critical Success and Great Success add a bonus, Mixed succeeds with a cost, Failure makes things worse, Critical Failure is a disaster. Never write numbers yourself.",
    sheetGuidance: "The sheets below are authoritative. Realm and stage are the main level: a higher realm is far stronger. Spend Qi when techniques are used, Stamina for exertion, Health for injuries. The game itself tracks Breakthrough progress, stages, foundation and realms from the player's rolls: never change them yourself, only narrate what the bracketed lines report. Every realm has a lifespan (Mortal 80, Body Tempering 100, Qi Condensation 150, Foundation 250, Core 500, Nascent Soul 1000 years and beyond); the game tracks the player's age. For everyone else, keep ages in mind: old cultivators near the end of their lifespan grow desperate for a breakthrough or a longevity treasure, their qi and blood decline, and some die of old age; a young genius is prized because time is on their side. Every third stage gives an attribute point and every realm breakthrough two, with a realm title; the player spends them, so never grant attribute gains yourself. The spirit root and the best cultivation method the player knows (a breathing art, sutra, scripture or canon) set how fast qi gathers; the game applies it, so a better method is a real treasure worth seeking. Pills and epiphanies may still raise Breakthrough progress. Move Path affinity when actions fit or betray the chosen path. Give practice to a skill each time it is used well.",
    worldGuidance: "A cultivation world of sects, clans, spirit beasts and realms from Body Tempering to Immortal Ascension. Treasures are graded Mortal, Spirit, Earth, Immortal and Heaven. Spirit stones are the currency of cultivators; mortals use silver. When a foe falls in a fight told in the story, the game rolls its loot itself and lists it in a bracketed line: narrate exactly that and add nothing. For other finds (a chest, a reward, a battle-screen win), use the loot tag to roll the realm-band table: mortal_loot (Mortal, Body Tempering), foundation_loot (Qi Condensation, Foundation Establishment), core_loot (Core Formation, Nascent Soul), soul_loot (Soul Transformation, Void Refinement), or immortal_loot (Immortal Ascension); add nothing beyond the roll. On Hard and Very Hard, foes hit harder and drain more qi and stamina, and stronger foes press both advantages, so narrate that pressure without inventing extra numbers. Fights are told in the story: the player's move is already rolled and damage taken is given in a bracketed line; narrate it, no battle screen. A foe's strong technique cannot be used again for a turn or more, as the player's techniques rest after use. Sheet commands: only health, qi, stamina and the sheet's tracks (no exhaustion track); never a rest command. A check marked already rolled gets no skill_check tag.",
    sheetSummary: {
      fields: ["realm", "stage", "spirit_root", "path"],
      derived: ["attack_power", "defense"],
      lists: [
        { list: "traits", nameColumn: "name" },
        { list: "techniques", nameColumn: "name" },
      ],
    },
  },
  items: {
    categories: [
      { id: "weapon", label: "Weapon" },
      { id: "armor", label: "Armor" },
      { id: "accessory", label: "Accessory" },
      { id: "pill", label: "Pill" },
      { id: "material", label: "Material" },
      { id: "manual", label: "Manual" },
      { id: "treasure", label: "Treasure" },
    ],
    rarities: TIERS.map(([id, label]) => ({ id, label })),
    stats: [
      { id: "attack", label: "Attack", type: "number", min: 0, max: 80, default: 0 },
      { id: "guard", label: "Guard", type: "number", min: 0, max: 80, default: 0 },
    ],
    slots: [
      { id: "main_hand", label: "Main hand", count: 1 },
      { id: "off_hand", label: "Off hand", count: 1 },
      { id: "head", label: "Head", count: 1 },
      { id: "body", label: "Body", count: 1 },
      { id: "feet", label: "Feet", count: 1 },
      { id: "accessory", label: "Accessory", count: 2 },
    ],
    rarityCaps: [
      { rarity: "mortal", stats: { attack: 5, guard: 4 }, bonus: 2 },
      { rarity: "spirit", stats: { attack: 10, guard: 8 }, bonus: 3 },
      { rarity: "earth", stats: { attack: 18, guard: 16 }, bonus: 4 },
      { rarity: "immortal", stats: { attack: 32, guard: 28 }, bonus: 6 },
      { rarity: "heaven", stats: { attack: 60, guard: 50 }, bonus: 9 },
    ],
    currencies: [
      {
        id: "spirit_stones",
        label: "Spirit stones",
        units: [
          { id: "low_stone", label: "low-grade spirit stones", one: "low-grade spirit stone", value: 1 },
          { id: "mid_stone", label: "mid-grade spirit stones", one: "mid-grade spirit stone", value: 100 },
          { id: "high_stone", label: "high-grade spirit stones", one: "high-grade spirit stone", value: 10000 },
        ],
      },
      {
        id: "silver",
        label: "Silver",
        units: [
          { id: "copper", label: "copper coins", one: "copper coin", value: 1 },
          { id: "tael", label: "silver taels", one: "silver tael", value: 100 },
        ],
      },
    ],
    lootTables: LOOT_TABLES,
    startingGear: KITS,
  },
  catalogs: [
    {
      id: "origins",
      label: "Origins",
      feeds: ["traits"],
      entries: origins.map((o) => ({
        id: o.id,
        label: o.label,
        summary: o.summary,
        rows: [row("traits", o.label, `${fx(o.add, o.skills)} · ${o.notes}`)],
        grants: { abilities: { add: o.add }, trained: { skills: o.skills } },
      })),
    },
    {
      id: "roots",
      label: "Spirit roots",
      feeds: ["traits"],
      entries: roots.map(([id, label, summary, add]) => ({
        id,
        label,
        summary,
        rows: [row("traits", label, fx(add))],
        grants: { abilities: { add }, sets: { spirit_root: id } },
      })),
    },
    {
      id: "paths",
      label: "Wuxia paths",
      feeds: ["traits"],
      filters: [{ id: "kind", label: "Kind", type: "text" }],
      entries: paths.map(([id, label, summary, add, skills]) => ({
        id,
        label,
        summary,
        filters: { kind: "path" },
        rows: [row("traits", label, fx(add, skills))],
        grants: { abilities: { add }, trained: { skills }, sets: { path: id } },
      })),
    },
    {
      id: "meridians",
      label: "Body: Meridians, Physique & Bloodline",
      feeds: ["traits"],
      entries: [...MERIDIANS, ...PHYSIQUES].map(([id, label, summary, add, skills]) => ({
        id: id.replaceAll("_", "-"), label, summary,
        rows: [row("traits", label, fx(add, skills))],
        grants: skills.length ? { abilities: { add }, trained: { skills } } : { abilities: { add } },
      })),
    },
    {
      id: "qi_foundations",
      label: "Qi Foundation",
      feeds: ["traits"],
      entries: QI_FOUNDATIONS.map(([id, label, summary, add, skills]) => ({
        id: id.replaceAll("_", "-"), label, summary,
        rows: [row("traits", label, fx(add, skills))],
        grants: skills.length ? { abilities: { add }, trained: { skills } } : { abilities: { add } },
      })),
    },
    {
      id: "qi_natures",
      label: "Qi Nature",
      feeds: ["traits"],
      entries: QI_NATURES.map(([id, label, summary, add, skills]) => ({
        id: id.replaceAll("_", "-"), label, summary,
        rows: [row("traits", label, fx(add, skills))],
        grants: skills.length ? { abilities: { add }, trained: { skills } } : { abilities: { add } },
      })),
    },
    {
      id: "mentors",
      label: "Mentor & Companion",
      feeds: ["traits"],
      entries: [...MENTORS.map(([id, ...r]) => [`mentor_${id}`, ...r]), ...COMPANIONS.map(([id, ...r]) => [`companion_${id}`, ...r])].map(([id, label, summary, add, skills]) => ({
        id: id.replaceAll("_", "-"), label, summary,
        rows: [row("traits", label, fx(add, skills))],
        grants: skills.length ? { abilities: { add }, trained: { skills } } : { abilities: { add } },
      })),
    },
    {
      id: "story_starts",
      label: "Story Start",
      feeds: ["traits"],
      entries: STORY_STARTS.map(([id, label, summary]) => ({
        id: id.replaceAll("_", "-"), label, summary,
        rows: [row("traits", `Story start: ${label}`, `${summary} Open the story here.`)],
      })),
    },
    {
      id: "fates",
      label: "Fates",
      feeds: ["traits"],
      entries: fates.map(([id, label, summary, add, skills]) => ({
        id,
        label,
        summary,
        rows: [row("traits", label, fx(add, skills))],
        grants: skills.length ? { abilities: { add }, trained: { skills } } : { abilities: { add } },
      })),
    },
    {
      id: "techniques",
      label: "Techniques",
      feeds: ["techniques"],
      filters: [
        { id: "realm", label: "Minimum realm rank", type: "number" },
        { id: "path", label: "Path", type: "text" },
        { id: "tier", label: "Tier", type: "text" },
      ],
      entries: techniques.map((t) => {
        const e = {
          id: t.id,
          label: t.label,
          summary: `${t.summary} Requires ${REALMS[t.realm][1]}${t.needs ? ` and ${t.needs.split(":")[1].replace(/^./, (c) => c.toUpperCase())} ${SKILL_LABEL(t.skill)}` : ""}. Costs ${t.qi} Qi, ${t.stamina} Stamina. Power ${t.power}, Might ${t.might}, rests ${t.rest} turn${t.rest === 1 ? "" : "s"}.`,
          filters: { realm: t.realm, path: t.path, tier: t.tier },
          rows: [techniqueRow("techniques", t)],
        };
        const m = buildMechanics(t.mech ? { ...t.mech, qi: t.qi } : null);
        if (m) e.mechanics = m;
        return e;
      }),
    },
    {
      id: "skill_guide",
      label: "Skill guide",
      feeds: ["skill_notes"],
      entries: SKILLS.map(([id, label]) => ({ id: id.replace(/_/g, "-"), label, summary: SKILL_TEXT[id] || label, rows: [row("skill_notes", label, SKILL_TEXT[id] || label)] })),
    },
    {
      id: "armory",
      label: "Treasures and pills",
      holds: "items",
      filters: [{ id: "tier", label: "Tier", type: "text" }],
      entries: [...ITEMS.map(itemEntry), ...PILLS.map(pillEntry)],
    },
  ],
  battle: {
    health: { pool: "health" },
    energy: { pool: "qi" },
    skills: [{ list: "techniques" }],
  },
  layers: [
    {
      id: "mode_peaceful",
      label: "Mode: Peaceful Cultivation",
      summary: "Difficulty ●○○○. Sect life, alchemy, farming spirit herbs and friendships; danger is rare.",
      conflicts: ["mode_saga", "mode_restore", "mode_regressor", "mode_demon", "mode_wander", "mode_calamity"],
      gm: { worldGuidance: "Peaceful Cultivation mode: a cozy story of sect life. Favour alchemy, tending spirit fields, teaching juniors, markets, festivals and friendships; fights are rare, small and avoidable, and nobody dies without the player choosing danger. Growth comes from patience and craft." },
    },
    {
      id: "mode_saga",
      label: "Mode: Cultivation Saga",
      summary: "Difficulty ●●○○. The classic: sects, rivals, revenge, tournaments and a rising calamity.",
      conflicts: ["mode_peaceful", "mode_restore", "mode_regressor", "mode_demon", "mode_wander", "mode_calamity"],
      gm: { worldGuidance: "Cultivation Saga mode: the classic arc. Sect politics, a rival who keeps rising beside the player, a tournament to aim at and a calamity building far away. Balance fights, intrigue and cultivation." },
    },
    {
      id: "mode_restore",
      label: "Mode: Restore the Sect",
      summary: "Difficulty ●●○○. Rebuild a fallen sect from debts and ruins to the great sects.",
      conflicts: ["mode_peaceful", "mode_saga", "mode_regressor", "mode_demon", "mode_wander", "mode_calamity"],
      gm: { worldGuidance: "Restore the Sect mode: the player leads a poor, fallen sect. Keep its money, buildings, disciples and reputation in play: debts come due, recruits arrive and leave, rival sects test it. Every few sessions, show how the sect has grown or shrunk." },
    },
    {
      id: "mode_regressor",
      label: "Mode: Regressor's Second Chance",
      summary: "Difficulty ●●●○. You remember the future. Change it before the Great Calamity.",
      conflicts: ["mode_peaceful", "mode_saga", "mode_restore", "mode_demon", "mode_wander", "mode_calamity"],
      gm: { worldGuidance: "Regressor mode: the player lived this life once and died when the Great Calamity struck. They remember people, treasures and disasters before they happen; reward using that knowledge, and let changed events drift away from what they remember." },
    },
    {
      id: "mode_demon",
      label: "Mode: Path of the Heavenly Demon",
      summary: "Difficulty ●●●○. Rise in, or against, the Heavenly Demon Cult.",
      conflicts: ["mode_peaceful", "mode_saga", "mode_restore", "mode_regressor", "mode_wander", "mode_calamity"],
      gm: { worldGuidance: "Heavenly Demon mode: the story turns on the demonic cult: its trials, its factions and its war with the righteous sects. Strength is respected, mercy is suspected, and betrayal is a tool everyone uses." },
    },
    {
      id: "mode_wander",
      label: "Mode: Wandering Swordsman",
      summary: "Difficulty ●●○○. Free roaming: inns, roads, duels and wine.",
      conflicts: ["mode_peaceful", "mode_saga", "mode_restore", "mode_regressor", "mode_demon", "mode_calamity"],
      gm: { worldGuidance: "Wandering mode: no fixed main plot. Fill the roads with inns, escorts, duels, local troubles and strange encounters; let the player go where they like and let a bigger story grow only from what they choose." },
    },
    {
      id: "mode_calamity",
      label: "Mode: Blood and Calamity",
      summary: "Difficulty ●●●●. Brutal and deadly: the Calamity has begun.",
      conflicts: ["mode_peaceful", "mode_saga", "mode_restore", "mode_regressor", "mode_demon", "mode_wander"],
      gm: { worldGuidance: "Calamity mode: the disaster has already started. Cities fall, sects scatter, supplies run short and death is real. Make danger constant and victories costly; allies can die." },
    },
    {
      id: "hard",
      label: "Hard",
      summary: "Harder checks, heavier losses, rewards only from worthy foes.",
      conflicts: ["very_hard"],
      gm: { guidance: "Hard mode: failures cost more (injuries, lost items, lost stones). Rewards from weaker foes are small; rewards from stronger foes are generous. Hard foes hit harder and drain more qi and stamina, and stronger foes press both advantages. After a victory, use the the loot tag tag with the table matching the defeated foe's realm band; the Hard tables are slightly stingier, so add nothing beyond the roll." },
      items: { lootTables: HARD_LOOT_TABLES },
      difficultyLadder: [
        { label: "Trivial", dc: 7 },
        { label: "Easy", dc: 10 },
        { label: "Normal", dc: 14 },
        { label: "Hard", dc: 17 },
        { label: "Very Hard", dc: 20 },
        { label: "Heroic", dc: 24 },
        { label: "Heaven-Defying", dc: 29 },
      ],
    },
    {
      id: "very_hard",
      label: "Very Hard",
      summary: "Brutal checks, harsh losses, rewards scale sharply with the foe's realm.",
      conflicts: ["hard"],
      gm: { guidance: "Very Hard mode: every failure has a lasting cost and a Critical Failure can cripple cultivation. Foes below the character's realm give almost nothing; foes above it give rare treasures. Very Hard foes hit harder and drain more qi and stamina than Hard foes, and stronger foes press both advantages. Use the the loot tag tag with the defeated foe's realm-band table: weak foes yield little, while strong foes use richer tables and are worth the risk; add nothing beyond the roll." },
      items: { lootTables: VERY_HARD_LOOT_TABLES },
      difficultyLadder: [
        { label: "Trivial", dc: 9 },
        { label: "Easy", dc: 12 },
        { label: "Normal", dc: 16 },
        { label: "Hard", dc: 19 },
        { label: "Very Hard", dc: 22 },
        { label: "Heroic", dc: 26 },
        { label: "Heaven-Defying", dc: 31 },
      ],
    },
    {
      id: "pathless",
      label: "No Wuxia paths",
      summary: "Turns the Wuxia path system off: no path choice and no path techniques.",
      gm: { guidance: "Wuxia paths are off. Do not track path affinity." },
      fields: [{ id: "path", removeValues: ["righteous", "demonic", "asura", "elemental", "sword"] }],
      catalogs: [
        { id: "paths", hide: { filter: "kind", equals: "path" } },
        { id: "techniques", hide: { filter: "path", notIn: ["any"] } },
      ],
    },
  ],
};

writeFileSync(new URL("./cultivation.json", import.meta.url), JSON.stringify(ruleset, null, 2));
console.log("written", JSON.stringify(ruleset).length, "bytes");
