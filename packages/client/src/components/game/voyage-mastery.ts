// Fork voyage-ui (P3-23): technique mastery. A learned technique has its own rank, the way skills do:
// Novice when learned, then Adept, Expert, Master, Grandmaster. Using it fills a mastery bar; a full
// bar waits for a breakthrough roll, the same rule skills follow. Each rank opens a side benefit, so
// a well-practised technique is felt, but a technique's grade caps how far it can be understood: a
// Mortal art stops at Adept, while Heaven-grade arts go to Grandmaster. A higher grade starts strong
// and still has room to grow; a low one is soon outgrown.

export const VOYAGE_MASTERY_RANKS = ["untrained", "novice", "adept", "expert", "master", "grandmaster"] as const;
export const VOYAGE_MASTERY_LABELS: Record<string, string> = {
  untrained: "Untrained",
  novice: "Novice",
  adept: "Adept",
  expert: "Expert",
  master: "Master",
  grandmaster: "Grandmaster",
};

/** The highest mastery a technique of each grade allows. */
export const VOYAGE_MASTERY_CAP: Record<string, string> = {
  mortal: "adept",
  spirit: "expert",
  earth: "master",
  immortal: "grandmaster",
  heaven: "grandmaster",
};

export interface VoyageMastery {
  tier: string;
  xp: number;
  fails?: number;
}

export function voyageMasteryOf(map: Record<string, VoyageMastery> | undefined, name: string): VoyageMastery {
  const found = map?.[name.toLowerCase()];
  return found && VOYAGE_MASTERY_RANKS.includes(found.tier as never) ? found : { tier: "novice", xp: 0 };
}

export function voyageMasteryIndex(tier: string): number {
  return Math.max(0, VOYAGE_MASTERY_RANKS.indexOf(tier as never));
}

export interface VoyageMasteryPerk {
  rank: string;
  text: string;
  on: boolean;
}

export interface VoyageTechniqueNumbers {
  power: number;
  might: number;
  rest: number;
  qi: number;
  stamina: number;
}

/** A technique's numbers at a mastery rank, and the side benefits each rank opens. Ranks above
 *  Novice: Adept +25% Might and -15% cost; Expert +2 Power and a turn less rest; Master another
 *  +25% Might, -20% cost and the style's own perk; Grandmaster double Might, +4 Power, two turns
 *  less rest and -30% cost. The grade's cap stops it before the later ones on a low art. */
export function voyageTechniqueAtMastery(
  base: VoyageTechniqueNumbers & { style?: string; tier?: string },
  masteryTier: string,
): VoyageTechniqueNumbers & {
  perks: VoyageMasteryPerk[];
  cap: string;
  speedBonus: number;
  meditationMult: number;
  breakthroughEase: number;
} {
  const cap = VOYAGE_MASTERY_CAP[base.tier ?? "mortal"] ?? "adept";
  const capIndex = voyageMasteryIndex(cap);
  const level = Math.min(voyageMasteryIndex(masteryTier), capIndex);
  const k = Math.max(0, level - 1); // Novice 0 ... Grandmaster 4
  const mightAdd = [0, 0.25, 0.25, 0.5, 1][k]!;
  const costMult = [1, 0.85, 0.85, 0.8, 0.7][k]!;
  let powerAdd = [0, 0, 2, 2, 4][k]!;
  let restAdd = [0, 0, -1, -1, -2][k]!;
  const style = base.style ?? "";
  const masterPerk: Record<string, string> = {
    precise: "+1 Power: one more rung easier sooner",
    heavy: "one turn less rest",
    swift: "a further 25% off the cost",
    sweeping: "+1 Power: harder to dodge",
    guard: "+25% to the guard's effect",
    heal: "+25% to the healing",
    control: "+1 Power: the hold bites deeper",
    balanced: "+15% Might",
  };
  let extraMight = 0;
  let extraCost = 1;
  if (k >= 3) {
    if (style === "precise" || style === "sweeping" || style === "control") powerAdd += 1;
    if (style === "heavy") restAdd -= 1;
    if (style === "swift") extraCost = 0.75;
    if (style === "guard" || style === "heal") extraMight = 0.25;
    if (style === "balanced") extraMight = 0.15;
  }
  // Cultivation methods grow differently: understanding the method gathers more qi, not harder hits.
  if (style === "method") {
    const methodPerks: VoyageMasteryPerk[] = [
      { rank: "adept", text: "cultivation +0.10x" },
      { rank: "expert", text: "cultivation +0.10x more, and each meditation gathers 20% more qi" },
      { rank: "master", text: "cultivation +0.15x more, and realm breakthroughs are a rung easier" },
      { rank: "grandmaster", text: "cultivation +0.25x more, and meditation gathers 40% more in all" },
    ]
      .filter((perk) => voyageMasteryIndex(perk.rank) <= capIndex)
      .map((perk) => ({ ...perk, on: voyageMasteryIndex(perk.rank) <= level }));
    return {
      power: base.power,
      might: 0,
      rest: base.rest,
      qi: base.qi,
      stamina: base.stamina,
      perks: methodPerks,
      cap,
      speedBonus: [0, 0.1, 0.2, 0.35, 0.6][k]!,
      meditationMult: [1, 1, 1.2, 1.2, 1.4][k]!,
      breakthroughEase: k >= 3 ? 1 : 0,
    };
  }
  const might = Math.round(base.might * (1 + mightAdd + extraMight));
  const perks: VoyageMasteryPerk[] = [
    { rank: "adept", text: "+25% Might, -15% Qi and Stamina" },
    { rank: "expert", text: "+2 Power, one turn less rest" },
    { rank: "master", text: `+25% more Might, -20% cost, and ${masterPerk[style] ?? "a style perk"}` },
    { rank: "grandmaster", text: "double Might, +4 Power, two turns less rest, -30% cost" },
  ]
    .filter((perk) => voyageMasteryIndex(perk.rank) <= capIndex)
    .map((perk) => ({ ...perk, on: voyageMasteryIndex(perk.rank) <= level }));
  return {
    power: Math.max(0, base.power + powerAdd),
    might,
    rest: Math.max(0, base.rest + restAdd),
    qi: Math.max(0, Math.round(base.qi * costMult * extraCost)),
    stamina: Math.max(0, Math.round(base.stamina * costMult * extraCost)),
    perks,
    cap,
    speedBonus: 0,
    meditationMult: 1,
    breakthroughEase: 0,
  };
}

/** Mastery gained by one use, by the check's band; a higher grade is slower to master. */
export function voyageMasteryGain(band: string, success: boolean, tier: string | undefined): number {
  const base = /critical success/i.test(band) ? 14 : /great/i.test(band) ? 10 : success && !/mixed/i.test(band) ? 7 : /mixed/i.test(band) ? 4 : 2;
  const grade = ["mortal", "spirit", "earth", "immortal", "heaven"].indexOf(tier ?? "mortal");
  return Math.max(1, Math.round(base / (1 + 0.25 * Math.max(0, grade))));
}

/** The rung a breakthrough to a rank is rolled at (skills and techniques alike): Adept Normal,
 *  Expert Hard, Master Heroic, Grandmaster Heaven-Defying; each earlier failure (up to three) is a
 *  rung easier. */
export function voyageRankBreakthroughRung(
  ladder: ReadonlyArray<{ label: string }>,
  targetTier: string,
  fails: number,
): number {
  const want: Record<string, string> = { novice: "easy", adept: "normal", expert: "hard", master: "heroic", grandmaster: "heaven-defying" };
  const label = want[targetTier] ?? "normal";
  let index = ladder.findIndex((step) => step.label.toLowerCase() === label);
  if (index < 0) index = Math.max(0, ladder.findIndex((step) => step.label.toLowerCase() === "normal"));
  return Math.max(1, Math.min(ladder.length - 1, index - Math.min(3, Math.max(0, fails))));
}
