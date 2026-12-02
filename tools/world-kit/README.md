# World prep kit

1. Give `PROMPT.md`, `content.example.json` and `world.example.json` to a strong model, with your story idea. Save its two answers as `content.json` and `world.json`.
2. Build the ruleset: `RS_VERSION=1 node build.mjs content.json` (writes `cultivation.json`; raise RS_VERSION when re-importing the same id). Check it: `node validate.mjs cultivation.json` (run from a Marinara checkout that has `packages/shared/dist`).
3. Import `cultivation.json` in Marinara: Agents panel, Import agents, Game Mode ruleset.
4. Make a persona and give it a sheet for the ruleset (Stats tab, Ruleset sheets, Guided builder).
5. New Game: pick the ruleset under Rules, then apply `world.json` as the game's setup (Claude does this with `POST /api/game/setup/apply-json`).
