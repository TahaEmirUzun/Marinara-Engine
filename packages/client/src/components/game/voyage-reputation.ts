// Fork voyage-ui: the player's own words move how named people feel about them. The Game Master
// model rarely writes [reputation:] tags, so a clear social act aimed at a tracked person counts
// as it is sent, and the Rivals & Allies list follows the stances.

const ACTS: Array<[action: string, words: RegExp]> = [
  ["betrayed", /\bbetray\w*/i],
  ["attacked", /\b(attack|strike|stab|slash|punch|kick|hit)\w*/i],
  ["threatened", /\b(threat\w*|intimidat\w*|warn (?:him|her|them)|or else)\b/i],
  ["insulted", /\b(insult|mock|sneer|scoff|humiliat|belittl|ridicul|taunt|coward|bully|bullies)\w*/i],
  ["lied", /\b(lie to|lying to|deceiv|trick|fool (?:him|her|them))\w*/i],
  ["ignored", /\b(ignore|snub|brush (?:him|her|them) off)\w*/i],
  ["rescued", /\b(rescue|save (?:him|her|them))\w*/i],
  ["defended", /\b(defend|protect|stand up for|shield (?:him|her|them))\w*/i],
  ["healed", /\b(heal|bandage|tend (?:to )?(?:his|her|their) wound)\w*/i],
  ["gifted", /\b(gift|give (?:him|her|them)|hand (?:him|her|them)|present (?:him|her|them) with)\w*/i],
  ["helped", /\b(help|assist|aid)\w*/i],
  ["complimented", /\b(compliment|praise|flatter|flirt|charm|thank|admire|smile warmly|sweet[- ]talk)\w*/i],
];

export interface VoyageReputationNpc {
  id?: string;
  name: string;
}

/** Each tracked person the player names together with a clear social act, and the act. */
export function voyageReputationFromWords(
  text: string,
  npcs: VoyageReputationNpc[],
): Array<{ npcId: string; action: string }> {
  const words = text.replace(/\[[^\]]*\]/g, " ");
  const act = ACTS.find(([, pattern]) => pattern.test(words))?.[0];
  if (!act) return [];
  const out: Array<{ npcId: string; action: string }> = [];
  for (const npc of npcs) {
    const name = npc.name?.trim();
    if (!name) continue;
    const parts = [name, ...name.split(/\s+/).filter((part) => part.length >= 3 && /^[A-Z]/.test(part))];
    const named = parts.some((part) => new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(words));
    if (named) out.push({ npcId: npc.id ?? name, action: act });
  }
  return out;
}
