// ──────────────────────────────────────────────
// Fork voyage-ui: fights told in the story, with the numbers kept by the game (Voyage resolves
// before it narrates). One foe at a time is held in the chat: its tier, health and the rest its
// strong technique needs. The player's rolled band decides who lands a blow and how hard; the Game
// Master only narrates the lines this writes.
// ──────────────────────────────────────────────

export type VoyageFoeTier = "trivial" | "weak" | "average" | "strong" | "elite" | "boss" | "mythic";

export interface VoyageFoe {
  /** Known by this once its loot drops, so a win reported twice drops once. */
  id: string;
  name: string;
  tier: VoyageFoeTier;
  hp: number;
  maxHp: number;
  /** Turns before the foe's strong technique can land a heavy blow again. */
  strongRest: number;
  /** Turns in a row with no fight in the player's words or the scene; at 3 the foe is let go. */
  idle: number;
}

/** Per tier: health as a share of the player's maximum, the power of its strong technique (rest =
 *  ceil(power / 3) turns, the player's own rule), and the cultivation a win is worth (Voyage pays
 *  10 to 1000 XP from trivial to mythic; this scales the same ladder to the qi bar). */
const TIERS: Record<VoyageFoeTier, { health: number; power: number; qi: number }> = {
  trivial: { health: 0.3, power: 1, qi: 2 },
  weak: { health: 0.6, power: 2, qi: 5 },
  average: { health: 1, power: 3, qi: 10 },
  strong: { health: 1.4, power: 5, qi: 15 },
  elite: { health: 2, power: 7, qi: 22 },
  boss: { health: 3, power: 9, qi: 35 },
  mythic: { health: 5, power: 12, qi: 60 },
};

/** The difficulty rung a fight is rolled at says how strong the foe is. */
const TIER_BY_RUNG: Record<string, VoyageFoeTier> = {
  trivial: "trivial",
  easy: "weak",
  normal: "average",
  hard: "strong",
  "very hard": "elite",
  heroic: "boss",
  "heaven-defying": "mythic",
};

/** Voyage's difficulty scales a foe's health as well as its damage. */
const HEALTH_BY_DIFFICULTY: Record<string, number> = { casual: 0.75, normal: 1, hard: 1.25, brutal: 1.5 };

export const VOYAGE_FIGHT_WORDS =
  /\b(attack(s|ed|ing)?|strik(e|es|ing)|struck|slash(es|ed|ing)?|stab(s|bed|bing)?|punch(es|ed|ing)?|kick(s|ed|ing)?|parr(y|ies|ied|ying)|dodg(e|es|ed|ing)|fight(s|ing)?|fought|duel(s|led|ling)?|lunge(s|d)? at|charge(s|d)? at|swing(s)? (my|at)|cut (it|him|her|them|down|at))\b/i;

/** The scene turning on the player: a foe that attacks them starts a fight their words did not. */
export const VOYAGE_SCENE_ATTACK =
  /\b(attacks? you|lunges? at you|charges? at you|strikes? at you|leaps? at you|swings? at you|ambush(es|ed)? you|comes? at you|hurls? itself at you)\b/i;

const FOE_NOUNS =
  "beast|wolf|wolves|tiger|bear|boar|serpent|snake|python|ape|bandit|bandits|thug|rogue|assassin|cultivator|disciple|elder|guard|demon|ghost|spirit|corpse|zombie|monster|eagle|hawk|scorpion|spider";

/** A name for the foe from the scene: "the Fang Wolf", "a demonic cultivator", else "Foe". */
export function voyageFoeName(text: string): string {
  const match = new RegExp(`\\b(?:the|a|an)\\s+((?:[A-Za-z-]+\\s){0,2}(?:${FOE_NOUNS}))\\b`, "i").exec(text);
  if (!match) return "Foe";
  return match[1]!.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function voyageNewFoe(
  rung: string,
  /** The player's words first (the foe they name), then the scene. */
  scene: string,
  playerMaxHealth: number,
  gameDifficulty: string,
  /** Named people of the game: one the player's words name is the foe, before any guess. */
  knownNames: string[] = [],
): VoyageFoe {
  const firstLine = scene.split("\n")[0] ?? "";
  const named = knownNames
    .filter((name) => name.trim().length > 1)
    .map((name) => ({ name, at: firstLine.toLowerCase().indexOf(name.toLowerCase()) }))
    .filter((hit) => hit.at >= 0)
    .sort((a, b) => a.at - b.at)[0]?.name;
  const tier = TIER_BY_RUNG[rung.toLowerCase()] ?? "average";
  const maxHp = Math.max(
    3,
    Math.round(playerMaxHealth * TIERS[tier].health * (HEALTH_BY_DIFFICULTY[gameDifficulty] ?? 1)),
  );
  return {
    id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
    name: named ?? scene.split("\n").map(voyageFoeName).find((name) => name !== "Foe") ?? "Foe",
    tier,
    hp: maxHp,
    maxHp,
    strongRest: 0,
    idle: 0,
  };
}

export interface VoyageFightTurn {
  foe: VoyageFoe | null;
  /** Health the player loses this turn. */
  playerDamage: number;
  /** Cultivation the win is worth (the qi bar's base, before the realm's pace). */
  qiReward: number;
  defeated: boolean;
  lines: string[];
}

/**
 * One exchange. A good band lands the player's blow (more for a better band and a stronger
 * technique); a poor one lets the foe answer. The foe's heavy blows (Failure, Critical Failure) need
 * its strong technique, which then rests like the player's; while it rests the foe can only graze.
 */
export function voyageFightTurn(input: {
  foe: VoyageFoe;
  band: string;
  techniquePower: number;
  playerMax: number;
  harmMult: number;
}): VoyageFightTurn {
  const { band, techniquePower, playerMax, harmMult } = input;
  const foe = { ...input.foe, idle: 0, strongRest: Math.max(0, input.foe.strongRest - 1) };
  const lines: string[] = [];
  const hitShare = /critical success/i.test(band)
    ? 0.45
    : /great/i.test(band)
      ? 0.3
      : /basic success|^success$/i.test(band)
        ? 0.2
        : /mixed/i.test(band)
          ? 0.1
          : 0;
  let foeDamage = 0;
  if (hitShare > 0) {
    foeDamage = Math.max(1, Math.round(playerMax * hitShare * (1 + 0.1 * Math.max(0, techniquePower))));
    foe.hp = Math.max(0, foe.hp - foeDamage);
    lines.push(`${foe.name} (${foe.tier}) takes ${foeDamage} damage: ${foe.hp}/${foe.maxHp} health left.`);
  }
  let harm = /critical failure/i.test(band) ? 0.25 : /^failure$/i.test(band) ? 0.15 : /mixed/i.test(band) ? 0.08 : 0;
  const heavy = harm > 0.08;
  if (heavy && foe.strongRest > 0) {
    harm = 0.08;
    lines.push(`${foe.name}'s strong technique is still recovering (${foe.strongRest} turn${foe.strongRest === 1 ? "" : "s"}); it can only graze.`);
  } else if (heavy) {
    const rest = TIERS[foe.tier].power <= 2 ? 0 : Math.ceil(TIERS[foe.tier].power / 3);
    foe.strongRest = rest;
    if (rest > 0) lines.push(`${foe.name} spends its strong technique; it needs ${rest} turn${rest === 1 ? "" : "s"} to use it again.`);
  }
  const playerDamage = foe.hp > 0 && harm > 0 ? Math.max(1, Math.round(playerMax * harm * harmMult)) : 0;
  if (foe.hp <= 0) {
    lines.push(`${foe.name} is defeated. Narrate the victory; the fight is over.`);
    return { foe: null, playerDamage: 0, qiReward: TIERS[foe.tier].qi, defeated: true, lines };
  }
  return { foe, playerDamage, qiReward: 0, defeated: false, lines };
}

/** The ruleset loot table a beaten foe drops from: the player's realm band (Mortal and Body Tempering,
 *  Qi Condensation and Foundation, Core and Nascent Soul, Soul Transformation and Void Refinement,
 *  Immortal Ascension), one band lower for trivial or weak foes and higher for a boss or mythic one. */
const LOOT_BANDS = ["mortal_loot", "foundation_loot", "core_loot", "soul_loot", "immortal_loot"];
export function voyageFoeLootTable(realmIndex: number, tier: VoyageFoeTier): string {
  const shift = tier === "trivial" || tier === "weak" ? -1 : tier === "boss" ? 1 : tier === "mythic" ? 2 : 0;
  const band = Math.max(0, Math.min(LOOT_BANDS.length - 1, Math.floor(Math.max(0, realmIndex) / 2) + shift));
  return LOOT_BANDS[band]!;
}
