// Builds the Cultivation (Voyage-style) Game Mode ruleset for Marinara Engine.
import { writeFileSync } from "node:fs";

const VERSION = Number(process.env.RS_VERSION || 1);

// ── Character realms (main level) ──
const REALMS = [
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

// ── Item tiers: five main tiers, each with Early / Mid / Late grades ──
const TIERS = [
  ["mortal", "Mortal"],
  ["spirit", "Spirit"],
  ["earth", "Earth"],
  ["immortal", "Immortal"],
  ["heaven", "Heaven"],
];

// ── Skills ──
const SKILLS = [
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

const PATHS = [
  ["none", "No path yet"],
  ["righteous", "Righteous Path"],
  ["demonic", "Demonic Path"],
  ["asura", "Asura Path"],
  ["elemental", "Elemental Path"],
  ["sword", "Sword Path"],
];

const ROOTS = [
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

const row = (list, name, notes) => ({ list, values: { name, notes } });

// ── Builder catalogs (traits) ──
const origins = [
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

const roots = [
  ["fire", "Fire Root", "Fierce and fast to advance. Fire techniques come naturally.", { str: 1, cha: 1 }],
  ["water", "Water Root", "Calm, deep qi. Healing and water arts flow easily.", { wis: 2 }],
  ["wood", "Wood Root", "Vital and enduring. Recovers quickly from wounds.", { con: 2 }],
  ["metal", "Metal Root", "Sharp and unyielding. Blades answer the cultivator's will.", { str: 2 }],
  ["earth", "Earth Root", "Steady and heavy. A body like a mountain.", { con: 1, str: 1 }],
  ["lightning", "Lightning Root", "A rare mutated root. Explosive speed and power.", { dex: 2 }],
  ["dual", "Dual Root", "Two elements in balance. Versatile but slower.", { wis: 1, int: 1 }],
  ["mixed", "Mixed Root", "Called trash by the sects. Every gain is earned twice over.", { con: 1, cha: 1 }],
  ["heavenly", "Heavenly Root", "One in ten thousand. The heavens favour and envy you.", { wis: 2, int: 1 }],
];

const fates = [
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

const paths = [
  ["righteous", "Righteous Path", "Upholds justice and sect law. Righteous sects welcome you, demonic cultivators hunt you.", { wis: 1, cha: 1 }, ["insight"]],
  ["demonic", "Demonic Path", "Power at any price. Blood arts and soul techniques grow faster, but righteous sects attack on sight.", { str: 1, int: 1 }, ["intimidation"]],
  ["asura", "Asura Path", "Battle is the only dao. Grows stronger through every fight to the death.", { str: 1, con: 1 }, ["fist_and_palm"]],
  ["elemental", "Elemental Path", "Communes with the five elements and heaven's thunder. Element techniques cost less qi.", { wis: 1, int: 1 }, ["qi_control"]],
  ["sword", "Sword Path", "Becomes one with the sword. Sword intent cuts through all.", { dex: 1, str: 1 }, ["swordsmanship"]],
];

// ── Techniques (abilities) ──
// realm = lowest realm index that may learn it.
const techniques = [
  ["basic-breathing", "Basic Breathing Art", "Draw in heaven and earth qi while meditating.", 0, "any", null],
  ["iron-palm", "Iron Palm", "A palm strike that hits like a hammer.", 0, "any", { kind: "attack", amount: { dice: "1d8" }, damageType: "blunt", cost: 3 }],
  ["swift-step", "Swift Wind Step", "A burst of movement that blurs your form.", 0, "any", { kind: "buff", temporary: { flat: 4 }, cost: 3 }],
  ["sword-qi-slash", "Sword Qi Slash", "Release a crescent of sword qi.", 1, "sword", { kind: "attack", amount: { dice: "2d6" }, damageType: "sword qi", cost: 5 }],
  ["spring-healing", "Spring Rain Healing", "Gentle qi mends flesh and meridians.", 1, "righteous", { kind: "heal", amount: { dice: "2d6" }, cost: 5, targets: "ally" }],
  ["blood-claw", "Blood Demon Claw", "Claws of condensed blood qi tear the enemy.", 1, "demonic", { kind: "attack", amount: { dice: "2d8" }, damageType: "blood", cost: 6 }],
  ["asura-roar", "Asura War Roar", "A roar that shakes the enemy's spirit.", 1, "asura", { kind: "debuff", cost: 4 }],
  ["fire-palm", "Blazing Sun Palm", "A palm wreathed in spirit fire.", 2, "elemental", { kind: "attack", amount: { dice: "2d8" }, damageType: "fire", cost: 6 }],
  ["frost-lotus", "Frost Lotus Bloom", "Ice petals bloom around the foe.", 2, "elemental", { kind: "attack", amount: { dice: "2d6" }, damageType: "ice", cost: 5 }],
  ["golden-bell", "Golden Bell Shield", "Qi hardens into a bell of golden light.", 2, "any", { kind: "buff", temporary: { dice: "2d6" }, cost: 6 }],
  ["thunder-step", "Nine Thunder Step", "Lightning-quick steps that strike as they land.", 3, "elemental", { kind: "attack", amount: { dice: "3d6" }, damageType: "lightning", cost: 8 }],
  ["heaven-sword", "Heaven-Splitting Sword", "A single strike carrying full sword intent.", 4, "sword", { kind: "attack", amount: { dice: "4d8" }, damageType: "sword qi", cost: 14 }],
  ["soul-devour", "Soul Devouring Art", "Rips at the enemy's soul to feed your own.", 4, "demonic", { kind: "attack", amount: { dice: "3d8" }, damageType: "soul", cost: 12 }],
  ["thousand-buddha", "Thousand Hands Mercy", "Countless palms of light heal allies.", 4, "righteous", { kind: "heal", amount: { dice: "4d6" }, cost: 12, targets: "ally" }],
  ["asura-avatar", "Asura Battle Avatar", "Manifest a three-headed war avatar.", 5, "asura", { kind: "buff", temporary: { dice: "4d6" }, cost: 15 }],
];

const ABIL = ["str", "dex", "con", "int", "wis", "cha"];

function buildMechanics(m) {
  if (!m) return undefined;
  const out = { kind: m.kind, range: m.kind === "attack" || m.kind === "debuff" ? 4 : 0, targets: m.targets || (m.kind === "attack" || m.kind === "debuff" ? "enemy" : "self") };
  if (m.amount) out.amount = m.amount;
  if (m.temporary) out.temporary = m.temporary;
  if (m.damageType) out.damageType = m.damageType;
  out.cost = [{ pool: "qi", amount: m.cost }];
  return out;
}

// ── Items ──
// [id, label, summary, category, rarity, grade, stats, slots, worn, cost(low-grade stones)]
const ITEMS = [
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

const PILLS = [
  ["qi-gathering-pill", "Qi Gathering Pill", "Restores qi and speeds cultivation.", "mortal", "mid", { restore: { pool: "qi", amount: { dice: "2d6" } } }, 15],
  ["minor-healing-pill", "Minor Healing Pill", "Closes wounds and mends bruised meridians.", "mortal", "mid", { kind: "heal", amount: { dice: "2d8" } }, 20],
  ["spirit-healing-pill", "Spirit Healing Pill", "A pill of spirit herbs that heals grave injuries.", "spirit", "mid", { kind: "heal", amount: { dice: "4d8" } }, 200],
  ["foundation-pill", "Foundation Establishment Pill", "Raises the chance of breaking through to Foundation Establishment.", "spirit", "late", null, 800],
];

function itemEntry([id, label, summary, category, rarity, grade, stats, slots, worn, cost]) {
  const item = { category, rarity, stats: { grade, ...stats }, slots };
  if (worn) item.worn = { modifiers: [{ to: "checks", skills: worn.skills, flat: worn.flat }] };
  if (cost > 0) item.cost = { amount: cost, unit: "low_stone" };
  return { id, label, summary, filters: { tier: rarity }, item };
}

function pillEntry([id, label, summary, rarity, grade, use, cost]) {
  const item = { category: "pill", rarity, stats: { grade }, cost: { amount: cost, unit: "low_stone" } };
  if (use) {
    item.use = { kind: use.kind || "buff", targets: "self", consumes: true };
    if (use.amount) item.use.amount = use.amount;
    if (use.restore) item.use.restore = use.restore;
  }
  return { id, label, summary, filters: { tier: rarity }, item };
}

const ruleset = {
  $comment: "Cultivation: a Voyage-style xianxia ruleset for Marinara Engine. Realms are the main level, items have five tiers with Early, Mid and Late grades, traits come from the guided builder, and checks land in Voyage-like bands.",
  schemaVersion: 1,
  id: "cultivation",
  version: VERSION,
  name: "Cultivation (Voyage-style)",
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
      { id: "master", label: "Master", flat: 9 },
      { id: "grandmaster", label: "Grandmaster", flat: 12 },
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
        { id: "mixed", label: "Mixed", atLeast: -4, success: true, text: "It works, but at a cost: an injury, lost time, a new enemy or a weaker effect." },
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
    version: 1,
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
      { id: "spirit_root", label: "Spirit Root", type: "enum", values: ROOTS.map(([id]) => id), valueLabels: Object.fromEntries(ROOTS), default: "none", section: "cultivation" },
      { id: "path", label: "Path", type: "enum", values: PATHS.map(([id]) => id), valueLabels: Object.fromEntries(PATHS), default: "none", section: "cultivation" },
      { id: "origin", label: "Origin", type: "text", maxLength: 60, section: "traits" },
      { id: "sect", label: "Sect", type: "text", maxLength: 80, section: "traits" },
      { id: "title", label: "Title", type: "text", maxLength: 80, section: "traits" },
    ],
    derived: [
      { id: "realm_index", label: "Realm rank", op: "enumTable", from: { field: "realm" }, table: realmTable([0, 1, 2, 3, 4, 5, 6, 7, 8]), section: "cultivation" },
      { id: "realm_bonus", label: "Realm bonus to checks", op: "enumTable", from: { field: "realm" }, table: realmTable([0, 0, 1, 2, 3, 5, 7, 9, 12]), section: "cultivation" },
      { id: "realm_health", label: "Realm health", op: "enumTable", from: { field: "realm" }, table: realmTable([0, 10, 25, 50, 90, 150, 240, 360, 520]), section: "cultivation" },
      { id: "realm_qi", label: "Realm qi", op: "enumTable", from: { field: "realm" }, table: realmTable([0, 10, 30, 60, 100, 160, 250, 380, 550]), section: "cultivation" },
      { id: "stage_growth", label: "Stage growth", op: "scale", of: { field: "stage" }, multiplier: 4, section: "cultivation" },
      { id: "con_health", label: "Constitution health", op: "scale", of: { abilityScore: "con" }, multiplier: 3, section: "cultivation" },
      { id: "wis_qi", label: "Wisdom qi", op: "scale", of: { abilityScore: "wis" }, multiplier: 2, section: "cultivation" },
      { id: "health_max", label: "Health maximum", op: "sum", of: [{ const: 20 }, { derived: "con_health" }, { derived: "realm_health" }, { derived: "stage_growth" }], section: "cultivation" },
      { id: "qi_max", label: "Qi maximum", op: "sum", of: [{ const: 10 }, { derived: "wis_qi" }, { derived: "realm_qi" }, { derived: "stage_growth" }], section: "cultivation" },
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
        maxItems: 30,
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
        { pool: "qi", to: "max" },
        { pool: "stamina", to: "max" },
        { pool: "health", by: { fractionOfMax: 0.25 } },
      ],
      clear: { conditions: ["exhausted"] },
    },
    {
      id: "seclusion",
      label: "Closed-door seclusion",
      restore: [
        { pool: "qi", to: "max" },
        { pool: "stamina", to: "max" },
        { pool: "health", to: "max" },
      ],
      clear: { conditions: ["exhausted", "injured_meridians", "poisoned"] },
    },
  ],
  gm: {
    checkGuidance: "This is a xianxia cultivation game. When an action's outcome is in doubt, call for a check with the most fitting skill and pick a difficulty from the ladder; a foe or obstacle of a higher realm is at least Very Hard. The Engine rolls and names the band. Narrate exactly that band: Critical Success and Great Success add a bonus, Mixed succeeds with a cost, Failure makes things worse, Critical Failure is a disaster. Never write numbers yourself.",
    sheetGuidance: "The sheets below are authoritative. Realm and stage are the main level: a higher realm is far stronger. Spend Qi when techniques are used, Stamina for exertion, Health for injuries. Raise Breakthrough progress after meditation, pills, epiphanies and hard fights; at 100 call an Qi Control check for a breakthrough, and on success advance the stage, or the realm after stage 9. Move Path affinity when actions fit or betray the chosen path. Give practice to a skill each time it is used well.",
    worldGuidance: "A cultivation world of sects, clans, spirit beasts and realms from Body Tempering to Immortal Ascension. Treasures are graded Mortal, Spirit, Earth, Immortal and Heaven, each Early, Mid or Late. Spirit stones are the currency of cultivators; mortals use silver.",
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
      { id: "grade", label: "Grade", type: "enum", values: ["early", "mid", "late"], valueLabels: { early: "Early", mid: "Mid", late: "Late" }, default: "early" },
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
    startingGear: [
      { id: "kit_disciple", label: "Outer disciple's issue", group: "origin", lines: [{ item: "armory/iron-sword", equip: true }, { item: "armory/outer-robe", equip: true }, { item: "armory/disciple-token", equip: true }, { item: "armory/qi-gathering-pill", count: 2 }, { coins: "low_stone", count: 10 }] },
      { id: "kit_fallen", label: "Relics of a fallen sect", group: "origin", lines: [{ item: "armory/iron-sword", equip: true }, { item: "armory/outer-robe", equip: true }, { item: "armory/minor-healing-pill", count: 2 }, { coins: "low_stone", count: 5 }] },
      { id: "kit_hunter", label: "Hunter's pack", group: "origin", lines: [{ item: "armory/hunting-bow", equip: true }, { item: "armory/leather-vest", equip: true }, { item: "armory/minor-healing-pill", count: 1 }, { coins: "tael", count: 3 }] },
      { id: "kit_noble", label: "Clan allowance", group: "origin", lines: [{ item: "armory/iron-sword", equip: true }, { item: "armory/outer-robe", equip: true }, { item: "armory/qi-gathering-pill", count: 3 }, { coins: "low_stone", count: 60 }] },
      { id: "kit_orphan", label: "Street kit", group: "origin", lines: [{ item: "armory/throwing-needles", equip: true }, { item: "armory/cloth-boots", equip: true }, { coins: "copper", count: 80 }] },
      { id: "kit_physician", label: "Physician's satchel", group: "origin", lines: [{ item: "armory/wooden-staff", equip: true }, { item: "armory/outer-robe", equip: true }, { item: "armory/minor-healing-pill", count: 3 }, { coins: "low_stone", count: 15 }] },
    ],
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
        rows: [row("traits", o.label, o.notes)],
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
        rows: [row("traits", label, summary)],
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
        rows: [row("traits", label, summary)],
        grants: { abilities: { add }, trained: { skills }, sets: { path: id } },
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
        rows: [row("traits", label, summary)],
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
      ],
      entries: techniques.map(([id, label, summary, realm, path, mech]) => {
        const e = { id, label, summary, filters: { realm, path }, rows: [row("techniques", label, summary)] };
        const m = buildMechanics(mech);
        if (m) e.mechanics = m;
        return e;
      }),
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
      id: "hard",
      label: "Hard",
      summary: "Harder checks, heavier losses, rewards only from worthy foes.",
      conflicts: ["very_hard"],
      gm: { guidance: "Hard mode: failures cost more (injuries, lost items, lost stones). Rewards from weaker foes are small; rewards from stronger foes are generous." },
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
      gm: { guidance: "Very Hard mode: every failure has a lasting cost and a Critical Failure can cripple cultivation. Foes below the character's realm give almost nothing; foes above it give rare treasures." },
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
