// Fork voyage-ui: the sect's Contribution Pavilion (P3-21). Contribution is what a sect pays its
// disciples in, the way murim and xianxia sects run (Cloudpine's lore: missions pay points; points buy
// pills, scripture floors, cave time and promotion). Before this it was only a number on the HUD.
// Prices are tuned to the quest pay (4 a step, 20 a finished quest, more by realm) so a pill is a
// couple of steps, a spirit treasure a few quests and a promotion a long stretch of service.

import type { RulesetCatalogEntry } from "@marinara-engine/shared";
import { voyageWeaponDetails, voyageWeaponSoul } from "./voyage-weapons";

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
  /** P3-23: what it is, line by line, for the pavilion's detail view. */
  details?: string[];
  /** P3-25: the shelf it goes on (weapon, armor, accessory, pill; a method, or the art's skill). */
  group?: string;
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
  // What the next promotion would open is shown too, locked, so the player sees what rank is worth.
  const previewTiers = nextRank ? nextRank.tiers.filter((tier) => !rank.tiers.includes(tier)) : [];
  const rankLockText = nextRank ? `Needs the ${nextRank.label} rank.` : "";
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
    const data = (book.entry as {
      item?: {
        category?: string;
        rarity?: string;
        cost?: { amount?: number };
        stats?: Record<string, unknown>;
        slots?: Record<string, number>;
        worn?: { modifiers?: Array<{ skills?: string[]; flat?: number }> };
        use?: { restore?: { pool?: string; amount?: { dice?: string } }; kind?: string };
      };
    }).item;
    const tier = data?.rarity ?? "mortal";
    const cost = Number(data?.cost?.amount ?? 0);
    const preview = previewTiers.includes(tier);
    if (!cost || (!rank.tiers.includes(tier) && !preview) || book.entry.id === "disciple-token") continue;
    const rate = data?.category === "pill" ? 0.5 : (ITEM_RATE[tier] ?? 0.5);
    offers.push({
      key: `item:${book.item}`,
      kind: "item",
      name: book.name,
      price: price(cost * rate),
      note: book.entry.summary ?? "",
      tier,
      item: book.item,
      details: [...itemDetails(data, tier), ...(voyageWeaponSoul(book.item) ? voyageWeaponDetails(voyageWeaponSoul(book.item)!) : [])],
      group: data?.category ?? "item",
      ...(preview ? { locked: rankLockText } : {}),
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
    const preview = previewTiers.includes(tier);
    if ((!rank.tiers.includes(tier) && !preview) || known.has(String(row.name ?? entry.label).toLowerCase())) continue;
    offers.push({
      key: `technique:${entry.id}`,
      kind: "technique",
      name: entry.label,
      price: price((TECHNIQUE_PRICE[tier] ?? 30) + (Number(row.power) || 0) * 5),
      note: String(row.notes ?? entry.summary ?? ""),
      tier,
      row,
      details: techniqueDetails(row, tier),
      group: row.style === "method" ? "method" : String(row.skill ?? "other"),
      ...(preview
        ? { locked: rankLockText }
        : needs > input.realmIndex
        ? { locked: "Your realm is too low to grasp it yet." }
        : rankLock(row)
          ? { locked: rankLock(row)! }
          : {}),
    });
  }
  return offers;
}

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const words = (id: string) => id.replace(/_/g, " ");

function itemDetails(
  data:
    | {
        category?: string;
        stats?: Record<string, unknown>;
        slots?: Record<string, number>;
        worn?: { modifiers?: Array<{ skills?: string[]; flat?: number }> };
        use?: { restore?: { pool?: string; amount?: { dice?: string } }; kind?: string };
      }
    | undefined,
  tier: string,
): string[] {
  const lines: string[] = [];
  const grade = typeof data?.stats?.grade === "string" ? `${cap(data.stats.grade)} ` : "";
  lines.push(`Grade: ${grade}${cap(tier)} · ${cap(data?.category ?? "item")}`);
  const stats = Object.entries(data?.stats ?? {}).filter(([key]) => key !== "grade");
  if (stats.length) lines.push(stats.map(([key, value]) => `${cap(words(key))} ${String(value)}`).join(", "));
  const slots = Object.keys(data?.slots ?? {});
  if (slots.length) lines.push(`Worn on: ${slots.map(words).join(", ")}`);
  for (const mod of data?.worn?.modifiers ?? [])
    if (mod.skills?.length && mod.flat) lines.push(`While worn: +${mod.flat} to ${mod.skills.map(words).join(", ")} checks`);
  const restore = data?.use?.restore;
  if (restore?.pool) lines.push(`Use: restores ${restore.amount?.dice ?? "some"} ${restore.pool}`);
  return lines;
}

const MASTERY_CAP_LABEL: Record<string, string> = { mortal: "Adept", spirit: "Expert", earth: "Master", immortal: "Grandmaster", heaven: "Grandmaster" };

function techniqueDetails(row: Record<string, unknown>, tier: string): string[] {
  const lines = [`Grade: ${cap(tier)} · ${cap(String(row.style ?? "technique"))} · ${cap(words(String(row.skill ?? "")))}`];
  const power = Number(row.power) || 0;
  lines.push(
    `Power ${power} (${Math.floor(power / 3)} rung${Math.floor(power / 3) === 1 ? "" : "s"} easier) · Might ${Number(row.might) || 0} · rests ${Number(row.rest) || 0} turn(s)`,
  );
  lines.push(`Costs ${Number(row.qi) || 0} Qi, ${Number(row.stamina) || 0} Stamina`);
  const [skill, rank] = String(row.needs ?? "").split(":");
  if (skill && rank) lines.push(`Needs ${cap(rank)} ${words(skill)}`);
  lines.push(`Mastery can reach ${MASTERY_CAP_LABEL[tier] ?? "Adept"}`);
  return lines;
}

const TIER_ORDER = ["mortal", "spirit", "earth", "immortal", "heaven"];

/** P3-25: the pavilion's shelves: standing first, then items by kind and arts by kind, each shelf
 *  from the lowest grade (and price) to the highest. */
export function voyageSectShelves(offers: readonly VoyageSectOffer[]): Array<[string, VoyageSectOffer[]]> {
  const ITEM_SHELVES: Array<[string, string]> = [["weapon", "Weapons"], ["armor", "Armor"], ["accessory", "Accessories"], ["pill", "Pills"]];
  const sorted = (list: VoyageSectOffer[]) =>
    [...list].sort(
      (a, b) => TIER_ORDER.indexOf(a.tier ?? "mortal") - TIER_ORDER.indexOf(b.tier ?? "mortal") || a.price - b.price,
    );
  const shelves: Array<[string, VoyageSectOffer[]]> = [["Sect standing", offers.filter((o) => o.kind === "rank" || o.kind === "cave")]];
  for (const [id, label] of ITEM_SHELVES) shelves.push([label, sorted(offers.filter((o) => o.kind === "item" && o.group === id))]);
  shelves.push(["Other treasures", sorted(offers.filter((o) => o.kind === "item" && !ITEM_SHELVES.some(([id]) => id === o.group)))]);
  shelves.push(["Cultivation methods", sorted(offers.filter((o) => o.kind === "technique" && o.group === "method"))]);
  const skills = [...new Set(offers.filter((o) => o.kind === "technique" && o.group !== "method").map((o) => o.group ?? "other"))];
  for (const skill of skills)
    shelves.push([/arts?$/i.test(words(skill)) ? cap(words(skill)) : `${cap(words(skill))} arts`, sorted(offers.filter((o) => o.kind === "technique" && o.group === skill))]);
  return shelves.filter(([, list]) => list.length > 0);
}
