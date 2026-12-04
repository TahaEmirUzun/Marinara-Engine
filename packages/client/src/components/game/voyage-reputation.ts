// Fork voyage-ui: the player's own words move how named people feel about them. The Game Master
// model rarely writes [reputation:] tags, so a clear social act aimed at a tracked person counts
// as it is sent, and the Rivals & Allies list follows the stances.

const ACTS: Array<[action: string, words: RegExp]> = [
  ["betrayed", /\bbetray\w*/i],
  ["attacked", /\b(attack|strike|stab|slash|punch|kick|hit|slap)\w*/i],
  ["robbed", /\b(rob|steal from|pickpocket|extort)\w*/i],
  ["threatened", /\b(threat\w*|intimidat\w*|warn\b|or else)\b/i],
  ["insulted", /\b(insult|mock|sneer|scoff|humiliat|belittl|ridicul|taunt|coward|bully|bullies|curse at|spit at)\w*/i],
  ["lied", /\b(lie to|lying to|lied to|deceiv|trick|fool)\w*/i],
  ["ignored", /\b(ignore|snub|brush\b[^.!?]{0,24}\boff)\w*/i],
  ["rescued", /\b(rescue|save)\w*/i],
  ["defended", /\b(defend|protect|stand up for|shield)\w*/i],
  ["healed", /\b(heal|bandage|tend (?:to )?(?:[\w']+'s|his|her|their) wound)\w*/i],
  ["gifted", /\b(gift|give|hand|present)\w*/i],
  ["helped", /\b(help|assist|aid)\w*/i],
  ["complimented", /\b(compliment|praise|flatter|flirt|charm|thank|admire|smile warmly|sweet[- ]talk|apologize|bow to|greet)\w*/i],
];

const GENERIC_TITLE_PARTS = new Set([
  "elder",
  "steward",
  "old",
  "young",
  "master",
  "grand",
  "senior",
  "junior",
  "brother",
  "sister",
  "lord",
  "lady",
  "patriarch",
  "sect",
  "disciple",
  "guard",
  "merchant",
  "captain",
  "chief",
]);

export interface VoyageReputationNpc {
  id?: string;
  name: string;
}

function npcMentionedIn(text: string, name: string): boolean {
  const parts = [
    name,
    ...name
      .split(/\s+/)
      .filter((part) => part.length >= 3 && /^[A-Z]/.test(part) && !GENERIC_TITLE_PARTS.has(part.toLowerCase())),
  ];
  return parts.some((part) => new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text));
}

/** Each tracked person the player names together with a clear social act, and the act. */
export function voyageReputationFromWords(
  text: string,
  npcs: VoyageReputationNpc[],
): Array<{ npcId: string; action: string }> {
  const words = text.replace(/\[[^\]]*\]/g, " ");
  const fallbackAct = ACTS.find(([, pattern]) => pattern.test(words))?.[0];
  if (!fallbackAct) return [];
  const clauses = words.split(/(?:[.!?;]+|\b(?:and|but|then)\b)/i);
  const out: Array<{ npcId: string; action: string }> = [];
  for (const npc of npcs) {
    const name = npc.name?.trim();
    if (!name || !npcMentionedIn(words, name)) continue;
    const localClause = clauses.find((clause) => npcMentionedIn(clause, name));
    const localAct = localClause ? ACTS.find(([, pattern]) => pattern.test(localClause))?.[0] : undefined;
    out.push({ npcId: npc.id ?? name, action: localAct ?? fallbackAct });
  }
  return out;
}
