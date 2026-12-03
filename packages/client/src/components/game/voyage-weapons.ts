// Fork voyage-ui (P4-5): weapon souls. Two blades of one grade hit alike on paper; what sets them
// apart is where and how they are used: an element and the places that wake it, the arts it answers,
// a weapon art of its own, and for some a hidden vein that can grow into a higher grade.
import souls from "./voyage-weapon-souls.json";

export interface VoyageWeaponArt {
  name: string;
  skill: string;
  power: number;
  might: number;
  rest: number;
  damageType: string;
  effect?: string;
  text: string;
}

export interface VoyageWeaponSoul {
  id: string;
  element: string;
  env?: { tag: string; words: string; mult: number; effect?: string; text: string };
  synergy?: { types?: string[]; styles?: string[]; mult: number; text: string };
  art?: VoyageWeaponArt;
  growth?: { to: string; text: string };
  foeEdge?: { words: string; text: string };
  wetEdge?: { words: string; text: string };
  wetPenalty?: number;
  tribulation?: number;
}

const TABLE = souls as unknown as Record<string, Omit<VoyageWeaponSoul, "id">>;

/** A weapon's soul by its ruleset item ("armory/frost-edge") or its id. */
export function voyageWeaponSoul(item: string | undefined | null): VoyageWeaponSoul | null {
  if (!item) return null;
  const id = item.includes("/") ? item.split("/").pop()! : item;
  const soul = TABLE[id];
  return soul && typeof soul === "object" && "element" in soul ? { id, ...soul } : null;
}

/** The soul of the first equipped weapon that has one, from the bag's stacks. */
export function voyageEquippedWeapon(
  stacks: ReadonlyArray<{ item?: string | null; equipped?: unknown; name: string; holder?: string | null }>,
): { soul: VoyageWeaponSoul; name: string } | null {
  for (const stack of stacks) {
    if (!stack.equipped || stack.holder) continue;
    const soul = voyageWeaponSoul(stack.item ?? null);
    if (soul) return { soul, name: stack.name };
  }
  return null;
}

const re = (words: string) => new RegExp(`\\b(${words})`, "i");
const PHYSICAL = new Set(["slash", "blunt", "pierce", "sword qi"]);

export interface VoyageWeaponTurn {
  /** The damage type the strike carries. */
  damageType: string;
  mult: number;
  ignoreResist: boolean;
  /** Turns the foe's heavy blow is held back on a hit (frozen, bound, staggered). */
  stagger: number;
  /** Halve the next blow against the player. */
  shield: boolean;
  /** Heal a tenth of the player's health on a hit. */
  drain: boolean;
  lines: string[];
}

/** What the equipped weapon adds to one exchange: the scene, the art used and the band decide. */
export function voyageWeaponTurn(input: {
  weapon: { soul: VoyageWeaponSoul; name: string };
  scene: string;
  /** The type the move already carries (a technique's, a weapon art's, or words in the message). */
  damageType: string | null;
  /** The technique's style, when a technique is used. */
  style?: string;
  band: string;
  /** The weapon art itself is being used. */
  art?: boolean;
}): VoyageWeaponTurn {
  const { soul, name } = input.weapon;
  const lines: string[] = [];
  let mult = 1;
  let ignoreResist = false;
  let stagger = 0;
  const great = /great|critical success/i.test(input.band);
  const hit = !/failure/i.test(input.band) || /mixed/i.test(input.band);
  // A plain or physical strike carries the weapon's element.
  const damageType = !input.damageType || (PHYSICAL.has(input.damageType) && !input.art) ? soul.element : input.damageType;
  if (soul.env && re(soul.env.words).test(input.scene)) {
    mult *= soul.env.mult;
    lines.push(`${name}: ${soul.env.text}`);
    if (soul.env.effect === "pierce") ignoreResist = true;
    if (hit && soul.env.effect === "stagger") stagger = Math.max(stagger, 1);
    if (great && soul.env.effect === "freeze") stagger = Math.max(stagger, 2);
    if (soul.env.effect === "chain") lines.push(`The strike arcs on to the foes nearby.`);
  }
  if (soul.wetEdge && re(soul.wetEdge.words).test(input.scene)) lines.push(`${name}: ${soul.wetEdge.text}`);
  if (soul.wetPenalty && re("rain|river|lake|sea|water|swamp|marsh").test(input.scene)) {
    mult *= soul.wetPenalty;
    lines.push(`${name}: the wet dampens its flame.`);
  }
  if (soul.foeEdge && re(soul.foeEdge.words).test(input.scene)) {
    ignoreResist = true;
    lines.push(`${name}: ${soul.foeEdge.text}`);
  }
  const syn = soul.synergy;
  if (syn && !input.art && ((input.style && syn.styles?.includes(input.style)) || (input.damageType && syn.types?.includes(input.damageType)))) {
    mult *= syn.mult;
    lines.push(`${name}: ${syn.text}`);
  }
  const effect = input.art ? soul.art?.effect : undefined;
  if (input.art && hit && effect === "stagger") stagger = Math.max(stagger, 1);
  return {
    damageType,
    mult: Math.round(mult * 100) / 100,
    ignoreResist,
    stagger,
    shield: input.art === true && effect === "shield",
    drain: input.art === true && hit && effect === "drain",
    lines,
  };
}

/** Lines for an item card or the pavilion. */
export function voyageWeaponDetails(soul: VoyageWeaponSoul): string[] {
  const lines = [`Element: ${soul.element}`];
  if (soul.env) lines.push(`Wakes: ${soul.env.text}`);
  if (soul.foeEdge) lines.push(`Edge: ${soul.foeEdge.text}`);
  if (soul.wetEdge) lines.push(`In water: ${soul.wetEdge.text}`);
  if (soul.synergy) lines.push(`Synergy: ${soul.synergy.text}`);
  if (soul.art)
    lines.push(`Weapon art: ${soul.art.name}: ${soul.art.text} (Might ${soul.art.might}, rests ${soul.art.rest} turns)`);
  if (soul.tribulation) lines.push(`Lightning rod: heavenly tribulation strikes hit ${Math.round((1 - soul.tribulation) * 100)}% softer.`);
  lines.push(soul.growth ? `Growth: ${soul.growth.text}` : "Growth: none; this is all it will ever be.");
  return lines;
}
