// Fork voyage-ui: the sect's Contribution Pavilion (P3-21). Contribution is what a sect pays its
// disciples in, the way murim and xianxia sects run (Cloudpine's lore: missions pay points; points buy
// pills, scripture floors, cave time and promotion). Before this it was only a number on the HUD.
// Prices are tuned to the quest pay (4 a step, 20 a finished quest, more by realm) so a pill is a
// couple of steps, a spirit treasure a few quests and a promotion a long stretch of service.

import type { RulesetCatalogEntry } from "@marinara-engine/shared";

export interface VoyageSectRank {
  id: string;
  label: string;
  /** The realm index the rank needs (the ruleset's realm order: 0 Mortal, 2 Qi Condensation...). */
  minRealm: number;
  /** Contribution the promotion costs. */
  cost: number;
  /** Off every pavilion price. */
  discount: number;
  /** Item and technique grades the pavilion opens to this rank. */
  tiers: string[];
  perk: string;
}

export const VOYAGE_SECT_RANKS: VoyageSectRank[] = [
  { id: "outer", label: "Outer Disciple", minRealm: 0, cost: 0, discount: 0, tiers: ["mortal"], perk: "Mortal-grade stock." },
  { id: "inner", label: "Inner Disciple", minRealm: 2, cost: 300, discount: 0.1, tiers: ["mortal", "spirit"], perk: "Spirit-grade stock, 10% off." },
  { id: "core", label: "Core Disciple", minRealm: 3, cost: 2000, discount: 0.25, tiers: ["mortal", "spirit", "earth"], perk: "Earth-grade stock, 25% off." },
  { id: "elder", label: "Elder", minRealm: 4, cost: 8000, discount: 0.4, tiers: ["mortal", "spirit", "earth", "immortal"], perk: "Immortal-grade stock, 40% off." },
];

export function voyageSectRank(id: unknown): VoyageSectRank {
  return VOYAGE_SECT_RANKS.find((rank) => rank.id === id) ?? VOYAGE_SECT_RANKS[0]!;
}

export interface VoyageSectOffer {
  key: string;
  kind: "item" | "technique" | "cave" | "rank";
  name: string;
  price: number;
  note: string;
  tier?: string;
  /** "<catalog>/<entry>" for an item. */
  item?: string;
  /** The technique's sheet row, for a technique. */
  row?: Record<string, unknown>;
  rank?: string;
  /** Why it cannot be bought yet. */
  locked?: string;
}

/** Cultivation sessions one rental of a Spirit Peak cave lasts. */
export const VOYAGE_CAVE_SESSIONS = 10;

const ITEM_RATE: Record<string, number> = { mortal: 0.5, spirit: 0.35, earth: 0.2, immortal: 0.1, heaven: 0.05 };
const TECHNIQUE_PRICE: Record<string, number> = { mortal: 30, spirit: 120, earth: 500, immortal: 2000, heaven: 8000 };

interface BookEntry {
  item: string;
  name: string;
  entry: RulesetCatalogEntry;
}

/** What the pavilion offers this disciple: the next promotion, cave time, pills and gear of the
 *  grades their rank opens, and techniques of those grades they could learn at their realm. */
export function voyageSectOffers(input: {
  rankId: unknown;
  realmIndex: number;
  items: readonly BookEntry[];
  techniques: readonly RulesetCatalogEntry[];
  known: readonly string[];
  /** The sheet's skill ranks and the ruleset's rank order, for techniques that ask for a rank. */
  skillTiers?: Record<string, string | undefined>;
  tiers?: ReadonlyArray<{ id: string; label: string }>;
}): VoyageSectOffer[] {
  const rank = voyageSectRank(input.rankId);
  const price = (base: number) => Math.max(5, Math.round(base * (1 - rank.discount)));
  const offers: VoyageSectOffer[] = [];
  const nextRank = VOYAGE_SECT_RANKS[VOYAGE_SECT_RANKS.indexOf(rank) + 1];
  if (nextRank)
    offers.push({
      key: `rank:${nextRank.id}`,
      kind: "rank",
      name: `Promotion: ${nextRank.label}`,
      price: nextRank.cost,
      note: nextRank.perk,
      rank: nextRank.id,
      ...(input.realmIndex < nextRank.minRealm ? { locked: `Needs a higher realm (${["Mortal", "Body Tempering", "Qi Condensation", "Foundation Establishment", "Core Formation"][nextRank.minRealm] ?? "higher"}).` } : {}),
    });
  offers.push({
    key: "cave",
    kind: "cave",
    name: "Spirit Peak meditation cave",
    price: price(20 * (1 + input.realmIndex / 2)),
    note: `${VOYAGE_CAVE_SESSIONS} cultivation sessions in a qi-rich cave: qi gathers 1.5x faster, and a breakthrough there counts as a qi-rich place.`,
  });
  for (const book of input.items) {
    const data = (book.entry as { item?: { category?: string; rarity?: string; cost?: { amount?: number } } }).item;
    const tier = data?.rarity ?? "mortal";
    const cost = Number(data?.cost?.amount ?? 0);
    if (!cost || !rank.tiers.includes(tier) || book.entry.id === "disciple-token") continue;
    const rate = data?.category === "pill" ? 0.5 : (ITEM_RATE[tier] ?? 0.5);
    offers.push({
      key: `item:${book.item}`,
      kind: "item",
      name: book.name,
      price: price(cost * rate),
      note: book.entry.summary ?? "",
      tier,
      item: book.item,
    });
  }
  const known = new Set(input.known.map((name) => name.toLowerCase()));
  const rankLock = (row: Record<string, unknown>): string | null => {
    const [skill, rank] = String(row.needs ?? "").split(":");
    if (!skill || !rank || !input.tiers) return null;
    const want = input.tiers.findIndex((tier) => tier.id === rank);
    const have = input.tiers.findIndex((tier) => tier.id === (input.skillTiers?.[skill] ?? input.tiers![0]?.id));
    return want >= 0 && have < want ? `Needs ${input.tiers[want]!.label} ${skill.replace(/_/g, " ")}.` : null;
  };
  for (const entry of input.techniques) {
    const row = entry.rows?.[0]?.values as Record<string, unknown> | undefined;
    if (!row) continue;
    const tier = String(row.tier ?? "mortal");
    const needs = Number(row.realm ?? 0) || 0;
    if (!rank.tiers.includes(tier) || known.has(String(row.name ?? entry.label).toLowerCase())) continue;
    offers.push({
      key: `technique:${entry.id}`,
      kind: "technique",
      name: entry.label,
      price: price((TECHNIQUE_PRICE[tier] ?? 30) + (Number(row.power) || 0) * 5),
      note: String(row.notes ?? entry.summary ?? ""),
      tier,
      row,
      ...(needs > input.realmIndex
        ? { locked: "Your realm is too low to grasp it yet." }
        : rankLock(row)
          ? { locked: rankLock(row)! }
          : {}),
    });
  }
  return offers;
}
