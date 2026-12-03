# World prep kit: prompt for the strong model

Give this whole file to a strong model (Claude, GPT, Gemini) together with your story idea, `content.example.json` and `world.example.json`. It writes two JSON files. A script turns them into a Marinara ruleset and a world, and the local model only plays.

---

You are preparing a cultivation (xianxia / wuxia / murim) RPG world for a game engine. A small local model will narrate the game later, so **you** must write every rule, number, item and technique now. Be generous and varied: the player should keep finding new things for dozens of hours.

Story idea from the player:

> (paste the idea here: setting, tone, starting situation, the player character)

## Output

Return exactly two fenced JSON blocks, nothing else:

1. `content.json`: the rules content. Same shape as `content.example.json`.
2. `world.json`: the world. Same shape as `world.example.json`.

## content.json rules

Keep every `id` lowercase with letters, digits and `-` (items, techniques, origins, roots, paths, fates) or `_` (realms, skills, tiers). Never reuse an id. Text has no square brackets and no line breaks.

- `meta`: `{ "id": "<short-ruleset-id>", "name": "<display name>" }`. The id is lowercase letters, digits and single hyphens.
- `realms`: **9 to 12** cultivation realms, lowest first. Each has `label`, `checkBonus` (added to every check: 0 for the first two realms, then rising to 12 or more), `health` and `qi` (extra maximums: start at 0, grow steeply, the last realm 500+). Each realm has 9 stages in play.
- `techniqueTierByRealm`: one item-tier id per realm, the tier of techniques learned at that realm.
- `itemTiers`: exactly **5** main tiers, from common to divine. Default: Mortal, Spirit, Earth, Immortal, Heaven. Rename them to fit the world if the story asks, but keep 5. Every item also has a `grade` of `early`, `mid` or `late` inside its tier.
- `skills`: **14 to 20** skills. Each has `ability` (`str`, `dex`, `con`, `int`, `wis`, `cha`), `section` (`martial`, `body`, `dao`, `craft`, `social`) and `text` (one or two sentences: what it covers and what a great success does).
- `origins`: **6 to 10** backgrounds. `add` is attribute changes (total +2, a −1 allowed if balanced by +3), `skills` is 2 trained skills, `notes` is one sentence on what this origin means in play.
- `spiritRoots`: **6 to 10** roots (single elements, mutated, dual, mixed or trash, heavenly). `add` totals +2 (heavenly +3).
- `paths`: **4 to 7** paths (for example Righteous, Demonic, Asura, Elemental, Sword, Buddhist, Poison). `add` totals +2, `skills` lists 1 skill the path trains. `summary` says how sects and NPCs react to it.
- `fates`: **8 to 14** personality or destiny traits. `add` totals +1 or +2 (some have a −1), `skills` is 0 or 1 skill.
- `techniques`: **at least 40**, spread over all realms and all paths:
  - each path gets at least 5, at different realms;
  - at least 8 have path `any`.
  - Fields: `realm` (index of the lowest realm that can learn it), `path` (a path id or `any`), `skill` (the skill it rolls), `power` (2 at the first realms, up to 15 at the last), `kind` (`martial` costs mostly Stamina, `inner` costs mostly Qi).
  - `mechanics` is optional: `{ "kind": "attack", "amount": { "dice": "2d8" }, "damageType": "fire" }`, `{ "kind": "heal", "amount": { "dice": "2d6" }, "targets": "ally" }`, `{ "kind": "buff", "temporary": { "dice": "1d8" } }` or `{ "kind": "debuff" }`. Leave it out for utility techniques.
- `items`: **at least 60** equippable items:
  - at least 10 of each tier, and every grade used;
  - `category` is `weapon`, `armor` or `accessory`;
  - `slots` is one of `{ "main_hand": 1 }`, `{ "off_hand": 1 }`, `{ "head": 1 }`, `{ "body": 1 }`, `{ "feet": 1 }`, `{ "accessory": 1 }`.
  - `stats.attack` (weapons) and `stats.guard` (armor) stay inside the tier caps: Mortal 5 / 4, Spirit 10 / 8, Earth 18 / 16, Immortal 32 / 28, Heaven 60 / 50. Within a tier, late grade is stronger than early.
  - `worn` is `{ "skills": ["<skill id>"], "flat": N }`, where N is at most 2 (Mortal), 3 (Spirit), 4 (Earth), 6 (Immortal) or 9 (Heaven).
  - `cost` is in low-grade spirit stones and grows about tenfold per tier.
- `pills`: **at least 15** consumables across tiers. `use` is `{ "kind": "heal", "amount": { "dice": "2d8" } }`, `{ "restore": { "pool": "qi", "amount": { "dice": "2d6" } } }` or `null` for breakthrough aids. Include one breakthrough aid per major realm, and put **"Breakthrough"** or the realm's own name plus "Pill" in its label (for example "Core Formation Pill", "Nascent Soul Breakthrough Elixir"): the game finds and uses such a pill on a realm breakthrough attempt, making it a rung easier.
- `startingKits`: one per origin, same shape as the example. Lines name items as `"armory/<item id>"`. `equip: true` puts the item on. Coins use the unit `low_stone`, `mid_stone`, `copper` or `tael`.

Variety matters more than balance. Give items and techniques names, looks and quirks that belong to this world's sects, regions and history.

## world.json rules

Same shape as `world.example.json`:

- `worldOverview` and `storyArc`: 2 paragraphs each.
- `plotTwists`: 3 to 5, each with clue, false explanation, reveal and fallout.
- `startingMap`: **12 to 20 locations** grouped in regions. Every location has `id`, `name`, `description` and `connections` to other location ids, so the World and Local map views work. Mark one as the start.
- `startingNpcs`: **8 to 12**, each with a role, a location id and a reputation from −100 to 100. Each `description` is one dense paragraph in this order: realm and stage, and age measured against that realm's lifespan (Mortal 80, Body Tempering 100, Qi Condensation 150, Foundation 250, Core 500, Nascent Soul 1000 years: an elder near the end of theirs is desperate, a young talent is prized); a two-sentence backstory; what they want now; one secret; their signature techniques (1 to 3 names, taken from the techniques list or the built-in database: Falling Leaf Sword, Crescent Moon Slash, Cloud Ladder Step, Collapsing Mountain Palm, Iron Skin Art, Green Wood Rejuvenation and so on); their treasures (1 to 3 items from the armory or database, matching their grade). Example: "Qi Condensation Stage 7. Once an orphan like the player, he clawed into the inner court by betraying a friend ... Wants the Inner Sect Selection seat. Secretly reports to the Crimson Lotus Pavilion. Techniques: Crescent Moon Slash, Phantom Flash. Treasures: Frost Edge Sword, Wolf Leather Vest."
- Balance the NPCs' power against the player's starting realm so the story has a ladder: 2 to 3 peers in the same realm (rivals, friends), 2 to 3 one realm above (the first real antagonist sits here), 1 to 2 mentors or elders two or more realms above, and 1 distant power four or more realms above who is only felt, not fought. Grade their treasures by realm: Mortal for Body Tempering, Spirit for Qi Condensation and Foundation, Earth for Core and Nascent Soul, Immortal and Heaven only for the distant powers.
- Give every major NPC a stake in a plot twist or a pressure clock, so they act on their own.
- `characterCards`: the player character, using the player's name.
- `blueprint`: the opening situation and 2 to 4 pressure clocks.
- `artStylePrompt`: one line.

The `extra.key` of the player card is a visual description used for portraits.
