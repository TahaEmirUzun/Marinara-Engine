// ──────────────────────────────────────────────
// Fork voyage-ui: the state keeper.
// Voyage's World Engine keeps the game's state and the model only tells the story. A small local Game
// Master rarely writes the command tags that keep Marinara's state, so after each turn one short,
// separate request reads the player's action and the reply and reports, as a little JSON, what plainly
// happened: items gained or lost, the quest taken up or moved on, the place arrived at, the time passed.
// The Engine checks every line against what is really there and applies only what fits.
// ──────────────────────────────────────────────

export interface KeeperContext {
  playerName: string;
  playerAction: string;
  narration: string;
  /** The player's own bag, by name. */
  inventory: Array<{ name: string; quantity: number }>;
  /** Active quests with their open objectives. */
  quests: Array<{ name: string; objectives: string[] }>;
  /** Where the party is, and the places of the world map by name. */
  location: string | null;
  places: string[];
  /** Fork voyage-ui: skills of the player's sheet they have not learned yet, by name. */
  unlearnedSkills?: string[];
}

export interface KeeperReport {
  gained: Array<{ name: string; count: number }>;
  lost: Array<{ name: string; count: number }>;
  quest: {
    name: string;
    objective: string | null;
    status: "new" | "progress" | "completed";
    /** Who gave it, where it is done, and what it pays, when the turn says so. */
    giver?: string | null;
    location?: string | null;
    reward?: string | null;
  } | null;
  objectiveDone: boolean;
  arrivedAt: string | null;
  minutesPassed: number;
  /** A technique, martial art or manual the player clearly obtained or was taught this turn. */
  techniqueFound: string | null;
  /** One of the unlearned skills the player was clearly taught or picked up this turn. */
  skillLearned: string | null;
  /** A real fight broke out in this turn and is not over yet. */
  fightStarted: boolean;
}

const MAX_ITEMS = 6;

// A small model copies an empty answer template back as it is (laptop test 2026-12-02: every turn came
// back empty), so the keeper is shown worked turns instead, one of them with nothing to report.
const KEEPER_EXAMPLES = [
  "EXAMPLE",
  "PLAYER ACTION: I give the gate guard the Iron Key, buy a healing pill from the merchant for 20 coins, then walk to the inn.",
  "NARRATOR REPLY: The guard pockets the Iron Key with a nod. The merchant hands you a Healing Pill. Soon you push open the door of the Drunken Crane Inn, where a bandit leaps at you with a knife!",
  'ANSWER: {"items_gained":[{"name":"Healing Pill","count":1}],"items_lost":[{"name":"Iron Key","count":1},{"name":"Coins","count":20}],"quest":null,"objective_done":false,"arrived_at":"Drunken Crane Inn","fight_started":true,"minutes_passed":30,"technique_found":null,"skill_learned":null}',
  "",
  "EXAMPLE",
  "PLAYER ACTION: I search the shrine for the lost scroll the elder asked for.",
  "NARRATOR REPLY: Behind the altar you find the Lost Scroll, sealed with wax. You tuck it away and start back toward the village.",
  "(Quest listed: Find the Lost Scroll: Search the old shrine)",
  'ANSWER: {"items_gained":[{"name":"Lost Scroll","count":1}],"items_lost":[],"quest":{"name":"Find the Lost Scroll","objective":"Bring the scroll back to the elder","status":"progress","giver":"Elder Mo","location":"Scripture Hall","reward":"50 contribution points"},"objective_done":true,"arrived_at":null,"fight_started":false,"minutes_passed":20,"technique_found":null,"skill_learned":null}',
  "",
  "EXAMPLE",
  "PLAYER ACTION: I look around the courtyard and ask the guard about the weather.",
  'NARRATOR REPLY: The guard shrugs. "Rain by nightfall," he says, glancing at the grey sky over the courtyard.',
  'ANSWER: {"items_gained":[],"items_lost":[],"quest":null,"objective_done":false,"arrived_at":null,"fight_started":false,"minutes_passed":5,"technique_found":null,"skill_learned":null}',
].join("\n");

export function buildKeeperMessages(ctx: KeeperContext): Array<{ role: "system" | "user"; content: string }> {
  const bag = ctx.inventory.length
    ? ctx.inventory.map((item) => `${item.name} x${item.quantity}`).join(", ")
    : "(empty)";
  const quests = ctx.quests.length
    ? ctx.quests
        .map((quest) => `- ${quest.name}${quest.objectives.length ? `: ${quest.objectives.join("; ")}` : ""}`)
        .join("\n")
    : "(none)";
  const places = ctx.places.length ? ctx.places.slice(0, 80).join(" | ") : "(no map)";
  const system = [
    "You are the state keeper of a text RPG. You never write story. You read one turn and report, as JSON, only what plainly happened in it.",
    "Rules:",
    "- items_gained: things the player character clearly received, found, bought, looted, picked up or was given in this turn. This includes something the PLAYER ACTION takes or picks up, unless the reply says it failed. Short names (Jade Token, not the jade token my opponent dropped). Never items only mentioned, offered or imagined.",
    "- items_lost: things from the player's bag that were clearly used up, eaten, drunk, given away, handed over, sold, broken or lost in this turn. Use the bag's exact names.",
    "- Money counts as an item named exactly like the money item in the bag (for example Coins).",
    '- quest: when an NPC gives the player a task or the player accepts one, status "new" with a short name (2-5 words), the next concrete objective (an imperative under 12 words, such as "Find the hidden blade in Mistveil Forest"), "giver" (who asked, a name), "location" (where it is done, a place name) and "reward" (what was promised, short); use null for any of these three the turn does not say. When the player clearly advances a listed quest, status "progress" with the next objective. Only when the quest\'s whole goal is done (the item handed over, the foe beaten, the person found) status "completed"; finding the item is only "progress". Otherwise null.',
    "- objective_done: true only if the current objective of a listed quest was clearly finished in this turn.",
    "- arrived_at: the exact name of a place from the PLACES list that the player character clearly arrived at in this turn, otherwise null. Never a place only mentioned or planned.",
    "- fight_started: true only if a real fight broke out in this turn (someone attacked, or the player attacked) and it is not over by the end of the reply. A threat, a challenge or a spar only talked about is false.",
    "- minutes_passed: how much in-world time this turn took, in minutes (a short talk 5, a lesson 60, a journey 120, a night's sleep 480, a week of travel 10080, a month of closed-door seclusion 43200, a year 525600).",
    "- technique_found: the name of a martial art, technique or cultivation method the player character clearly obtained (a manual picked up, a scroll found) or was taught in this turn, otherwise null.",
    "- skill_learned: only if UNLEARNED SKILLS lists one, the exact name of one of those skills the player character was clearly taught (an elder shows them herb lore), studied from a book, or plainly learned by doing in this turn, otherwise null. Never a skill only mentioned or wished for.",
    "When unsure, leave it out. Reply with the JSON object only.",
    "",
    KEEPER_EXAMPLES,
  ].join("\n");
  const user = [
    `PLAYER: ${ctx.playerName}`,
    `BAG: ${bag}`,
    `ACTIVE QUESTS:\n${quests}`,
    `CURRENT PLACE: ${ctx.location ?? "unknown"}`,
    `PLACES: ${places}`,
    ...(ctx.unlearnedSkills?.length ? [`UNLEARNED SKILLS: ${ctx.unlearnedSkills.join(" | ")}`] : []),
    "",
    `PLAYER ACTION:\n${clip(ctx.playerAction, 1500)}`,
    "",
    `NARRATOR REPLY:\n${clip(ctx.narration, 5000)}`,
    "",
    "Now give the ANSWER for this turn, as one JSON object with the same keys.",
  ].join("\n");
  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+\n/g, "\n").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

const norm = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function itemList(value: unknown): Array<{ name: string; count: number }> {
  if (!Array.isArray(value)) return [];
  const out: Array<{ name: string; count: number }> = [];
  for (const entry of value) {
    const raw = typeof entry === "string" ? { name: entry, count: 1 } : (entry as Record<string, unknown>);
    const name = typeof raw?.name === "string" ? raw.name.trim().replace(/\s+/g, " ") : "";
    if (!name || name.length > 80) continue;
    const countRaw = Number(raw.count ?? raw.quantity ?? 1);
    const count = Number.isFinite(countRaw) ? Math.max(1, Math.min(9999, Math.round(countRaw))) : 1;
    out.push({ name, count });
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

const HAND_OVER =
  /\b(give|gives|gave|hand|hands|handed|deliver|delivers|delivered|present|presents|presented|sell|sells|sold|surrender|surrenders)\b/i;
const REFUSED =
  /\b(refuses?|refused|declines?|declined|keep it|hands? it back|gives? it back|returns? it to you|won't take|will not take)\b/i;

/** Bag items the player's action plainly hands over, when the reply names the item and refuses nothing.
 *  Money is left to the model: an amount is rarely in the action. */
function handedOver(ctx: KeeperContext): Array<{ name: string; count: number }> {
  if (!HAND_OVER.test(ctx.playerAction) || REFUSED.test(ctx.narration)) return [];
  const action = ` ${norm(ctx.playerAction)} `;
  const story = ` ${norm(ctx.narration)} `;
  const out: Array<{ name: string; count: number }> = [];
  for (const item of ctx.inventory) {
    const key = norm(item.name);
    if (key.length < 3 || /^(coins?|gold|silver|money|spirit stones?)$/.test(key)) continue;
    // The full name in the action; the reply may name it loosely (its last word: "blade").
    const tail = key.split(" ").pop() ?? key;
    if (action.includes(` ${key} `) && (story.includes(` ${key} `) || story.includes(` ${tail} `)))
      out.push({ name: item.name, count: 1 });
  }
  return out.slice(0, 2);
}

/** Reads the model's answer and keeps only what is true of the game: a lost item must be in the bag,
 *  a place must be on the map. */
export function readKeeperReport(raw: unknown, ctx: KeeperContext): KeeperReport {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const bagByKey = new Map(ctx.inventory.map((item) => [norm(item.name), item]));
  const findInBag = (name: string) => {
    const key = norm(name);
    if (bagByKey.has(key)) return bagByKey.get(key)!;
    // A loose match either way ("pill" for "Toxin-Expelling Pill"), only when it names one item.
    const loose = ctx.inventory.filter((item) => {
      const other = norm(item.name);
      return key.length >= 3 && (other.includes(key) || key.includes(other));
    });
    return loose.length === 1 ? loose[0] : undefined;
  };

  const lost = itemList(data.items_lost ?? data.itemsLost).flatMap((item) => {
    const held = findInBag(item.name);
    return held ? [{ name: held.name, count: Math.min(item.count, held.quantity) }] : [];
  });
  // The Engine's own reading, as a backstop: the player plainly hands a bag item over and the reply
  // does not refuse it (laptop test 2026-12-02: the blade was handed to the steward and stayed in the bag).
  for (const item of handedOver(ctx)) {
    if (!lost.some((one) => norm(one.name) === norm(item.name))) lost.push(item);
  }
  const lostKeys = new Set(lost.map((item) => norm(item.name)));
  const gained = itemList(data.items_gained ?? data.itemsGained).filter((item) => !lostKeys.has(norm(item.name)));

  let quest: KeeperReport["quest"] = null;
  const q = data.quest as Record<string, unknown> | null | undefined;
  if (q && typeof q === "object" && typeof q.name === "string" && q.name.trim()) {
    const status = q.status === "completed" ? "completed" : q.status === "progress" ? "progress" : "new";
    const objective = typeof q.objective === "string" && q.objective.trim() ? q.objective.trim().slice(0, 240) : null;
    const text = (value: unknown, max: number) =>
      typeof value === "string" && value.trim() && !/^(none|null|unknown|n\/a)$/i.test(value.trim())
        ? value.trim().slice(0, max)
        : null;
    quest = {
      name: q.name.trim().slice(0, 120),
      objective,
      status,
      giver: text(q.giver, 80),
      location: text(q.location, 80),
      reward: text(q.reward, 160),
    };
  }

  let arrivedAt: string | null = null;
  const arrivedRaw =
    typeof data.arrived_at === "string" ? data.arrived_at : typeof data.arrivedAt === "string" ? data.arrivedAt : "";
  if (arrivedRaw.trim()) {
    const key = norm(arrivedRaw);
    const exact = ctx.places.find((place) => norm(place) === key);
    const loose = exact ? [] : ctx.places.filter((place) => norm(place).includes(key) || key.includes(norm(place)));
    const place = exact ?? (loose.length === 1 ? loose[0] : undefined);
    if (place && norm(place) !== norm(ctx.location ?? "")) arrivedAt = place;
  }

  const minutesRaw = Number(data.minutes_passed ?? data.minutesPassed ?? 0);
  const minutesPassed = Number.isFinite(minutesRaw) ? Math.max(0, Math.min(365 * 24 * 60, Math.round(minutesRaw))) : 0;

  return {
    gained,
    lost,
    quest,
    objectiveDone: data.objective_done === true || data.objectiveDone === true,
    arrivedAt,
    minutesPassed,
    techniqueFound:
      typeof data.technique_found === "string" && data.technique_found.trim() && !/^null$/i.test(data.technique_found.trim())
        ? data.technique_found.trim().replace(/\s*(manual|scroll)$/i, "").slice(0, 60)
        : null,
    skillLearned: (() => {
      const raw = typeof data.skill_learned === "string" ? data.skill_learned.trim().toLowerCase() : "";
      if (!raw || raw === "null") return null;
      // Only a skill the keeper was given: anything else is ignored.
      return ctx.unlearnedSkills?.find((name) => name.toLowerCase() === raw) ?? null;
    })(),
    fightStarted: data.fight_started === true || data.fightStarted === true,
  };
}

/** The game clock moved on by some minutes. */
export function advanceGameTime(
  time: { day?: number; hour?: number; minute?: number } | null | undefined,
  minutes: number,
): { day: number; hour: number; minute: number } {
  const day = Math.max(1, Math.round(time?.day ?? 1));
  const hour = Math.max(0, Math.min(23, Math.round(time?.hour ?? 8)));
  const minute = Math.max(0, Math.min(59, Math.round(time?.minute ?? 0)));
  const total = (day - 1) * 1440 + hour * 60 + minute + Math.max(0, minutes);
  return { day: Math.floor(total / 1440) + 1, hour: Math.floor((total % 1440) / 60), minute: total % 60 };
}

/** A quest id from its name, stable across turns. */
export function keeperQuestId(name: string): string {
  return `quest-${norm(name).replace(/ /g, "-").slice(0, 60) || "untitled"}`;
}
