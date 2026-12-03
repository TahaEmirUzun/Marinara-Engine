// Fork voyage-ui (P4-2): the Great Filter. From Body Tempering on, a realm breakthrough that succeeds
// draws heaven's lightning, and each strike is its own roll: Endurance for the body, Insight for the
// strikes that test the mind. A strike that is not withstood wounds; if the wounds would kill, the
// breakthrough fails (meridians scorched) and the cultivator is left barely alive.

export interface VoyageTribulation {
  name: string;
  strikes: number;
  /** Strikes (by number, from 1) that test the mind rather than the body. */
  mindStrikes: number[];
  /** What the GM is told about how it looks. */
  look: string;
}

/** By the realm index the cultivator is leaving (the ruleset's realm order). */
const TRIBULATIONS: Record<number, VoyageTribulation> = {
  1: { name: "Ash Lightning", strikes: 1, mindStrikes: [], look: "a single grey bolt that scorches the meridians" },
  2: { name: "Twin Lightning", strikes: 2, mindStrikes: [], look: "two bolts at once, aimed at the newly gathered qi" },
  3: { name: "Five Element Lightning", strikes: 5, mindStrikes: [], look: "five bolts of metal, wood, water, fire and earth, testing body and weapon alike" },
  4: { name: "Soul-Quenching Lightning", strikes: 3, mindStrikes: [1], look: "a silent bolt that strikes the mind with fear and illusion, then two that strike the body" },
  5: { name: "Heart-Devil Lightning", strikes: 5, mindStrikes: [1, 3], look: "bolts that carry the cultivator's own regrets" },
  6: { name: "Nine-Layer Calamity Lightning", strikes: 9, mindStrikes: [5], look: "nine great bolts one after another, the sky black from horizon to horizon" },
  7: { name: "Heaven's Judgment", strikes: 9, mindStrikes: [1, 9], look: "heaven itself bearing down to erase what should not exist" },
};

export function voyageTribulationFor(leavingRealm: number): VoyageTribulation | null {
  return TRIBULATIONS[leavingRealm] ?? null;
}

/** Share of maximum health a strike takes, by its band. */
export function voyageStrikeHarm(band: string): number {
  if (/critical failure/i.test(band)) return 0.3;
  if (/^failure$/i.test(band.trim())) return 0.2;
  if (/mixed/i.test(band)) return 0.1;
  return 0;
}
