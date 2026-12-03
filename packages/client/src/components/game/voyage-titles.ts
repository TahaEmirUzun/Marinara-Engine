// Fork voyage-ui: titles earned by deeds (P3-16). The rarer the deed, the higher the title and the
// stronger its lasting buff, the way Voyage's milestone titles and wuxia epithets work: anyone can be
// a Beast Slayer, few are called Heaven-Defier. Buffs are the sheet's own skill bonuses and ability
// scores, so every check reads them.

/** What the player has done, counted by the game. */
export interface VoyageDeeds {
  foes?: number;
  elites?: number;
  bosses?: number;
  quests?: number;
  defiedHeaven?: number;
  bonds?: number;
}

export interface VoyageTitle {
  id: string;
  name: string;
  rarity: "common" | "rare" | "epic" | "legendary";
  needs: (deeds: VoyageDeeds) => boolean;
  skills?: Record<string, number>;
  abilities?: Record<string, number>;
  says: string;
}

export const VOYAGE_TITLES: VoyageTitle[] = [
  { id: "beast-slayer", name: "Beast Slayer", rarity: "common", needs: (d) => (d.foes ?? 0) >= 3, skills: { athletics: 1 }, says: "3 foes beaten: Athletics +1" },
  { id: "reliable", name: "Reliable Disciple", rarity: "common", needs: (d) => (d.quests ?? 0) >= 2, skills: { persuasion: 1 }, says: "2 quests done: Persuasion +1" },
  { id: "hundred-battles", name: "Veteran of a Hundred Battles", rarity: "rare", needs: (d) => (d.foes ?? 0) >= 15, skills: { endurance: 2, intimidation: 1 }, says: "15 foes beaten: Endurance +2, Intimidation +1" },
  { id: "elite-slayer", name: "Slayer of Elites", rarity: "rare", needs: (d) => (d.elites ?? 0) >= 2, skills: { swordsmanship: 1, fist_and_palm: 1, intimidation: 2 }, says: "2 elite foes beaten: Swordsmanship and Fist +1, Intimidation +2" },
  { id: "sect-pillar", name: "Pillar of the Sect", rarity: "epic", needs: (d) => (d.quests ?? 0) >= 10, skills: { persuasion: 3, lore: 2 }, abilities: { cha: 1 }, says: "10 quests done: Persuasion +3, Lore +2, CHA +1" },
  { id: "giant-killer", name: "Giant Killer", rarity: "epic", needs: (d) => (d.bosses ?? 0) >= 1, skills: { qi_control: 2, endurance: 2 }, abilities: { str: 1 }, says: "a boss beaten: Qi Control +2, Endurance +2, STR +1" },
  { id: "beloved", name: "Beloved of the Jianghu", rarity: "epic", needs: (d) => (d.bonds ?? 0) >= 3, skills: { persuasion: 2, insight: 2 }, abilities: { cha: 1 }, says: "3 people Allied or Devoted: Persuasion +2, Insight +2, CHA +1" },
  { id: "rising-star", name: "Rising Star", rarity: "common", needs: (d) => (d.foes ?? 0) >= 1 && (d.quests ?? 0) >= 1, skills: { insight: 1 }, says: "1 foe beaten and 1 quest done: Insight +1" },
  { id: "iron-wall", name: "Iron Wall", rarity: "rare", needs: (d) => (d.foes ?? 0) >= 30, skills: { endurance: 3 }, abilities: { con: 1 }, says: "30 foes beaten: Endurance +3, CON +1" },
  { id: "friend-of-many", name: "Friend of Many", rarity: "rare", needs: (d) => (d.bonds ?? 0) >= 6, skills: { persuasion: 2, insight: 1 }, says: "6 people Allied or Devoted: Persuasion +2, Insight +1" },
  { id: "scourge-of-elites", name: "Scourge of Elites", rarity: "epic", needs: (d) => (d.elites ?? 0) >= 5, skills: { intimidation: 3 }, abilities: { str: 1, dex: 1 }, says: "5 elite foes beaten: Intimidation +3, STR +1, DEX +1" },
  { id: "hero-nine-rivers", name: "Hero of the Nine Rivers", rarity: "legendary", needs: (d) => (d.quests ?? 0) >= 25, skills: { persuasion: 4, lore: 3 }, abilities: { cha: 2 }, says: "25 quests done: Persuasion +4, Lore +3, CHA +2" },
  { id: "calamity-slayer", name: "Calamity Slayer", rarity: "legendary", needs: (d) => (d.bosses ?? 0) >= 3, skills: { qi_control: 3, endurance: 3 }, abilities: { str: 2 }, says: "3 bosses beaten: Qi Control +3, Endurance +3, STR +2" },
  { id: "heaven-defier", name: "Heaven-Defier", rarity: "legendary", needs: (d) => (d.defiedHeaven ?? 0) >= 1, skills: { qi_control: 3, insight: 2 }, abilities: { wis: 2 }, says: "a breakthrough against Heroic odds or old age: Qi Control +3, Insight +2, WIS +2" },
];

const RARITY_ORDER = ["common", "rare", "epic", "legendary"];

type Build = {
  abilities?: Record<string, number>;
  bonuses?: Record<string, number>;
  fields?: Record<string, unknown>;
  lists?: Record<string, unknown[]>;
};

/** Titles the deeds have earned that the sheet does not carry yet, applied: a trait row each, their
 *  bonuses added once, and the shown title moved to the highest earned unless the player wrote one. */
export function voyageAwardTitles(
  build: Build,
  deeds: VoyageDeeds,
  skillIds: string[],
  autoTitles: string[],
): { build: Build; earned: VoyageTitle[] } | null {
  const traits = (build.lists?.traits ?? []) as Array<Record<string, unknown>>;
  const has = (title: VoyageTitle) => traits.some((row) => String(row.name ?? "") === `Title: ${title.name}`);
  const earned = VOYAGE_TITLES.filter((title) => !has(title) && title.needs(deeds));
  if (earned.length === 0) return null;
  const bonuses = { ...(build.bonuses ?? {}) };
  const abilities = { ...(build.abilities ?? {}) };
  for (const title of earned) {
    for (const [id, add] of Object.entries(title.skills ?? {}))
      if (skillIds.includes(id)) bonuses[id] = Math.min(40, (bonuses[id] ?? 0) + add);
    for (const [id, add] of Object.entries(title.abilities ?? {})) abilities[id] = (abilities[id] ?? 10) + add;
  }
  const rows = earned.map((title) => ({ name: `Title: ${title.name}`, notes: `${title.rarity} · ${title.says}` }));
  const all = [...VOYAGE_TITLES.filter(has), ...earned].sort(
    (a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity),
  );
  const current = String(build.fields?.title ?? "").trim();
  const replaceable = !current || autoTitles.includes(current) || VOYAGE_TITLES.some((t) => t.name === current);
  const best = all[0];
  return {
    build: {
      ...build,
      bonuses,
      abilities,
      fields: replaceable && best ? { ...(build.fields ?? {}), title: best.name } : build.fields,
      lists: { ...(build.lists ?? {}), traits: [...traits, ...rows] },
    },
    earned,
  };
}
