import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const shared = process.env.MARINARA_SHARED ?? resolve(import.meta.dirname, "../../packages/shared/dist/index.js");
const { parseRulesetDefinition } = await import(pathToFileURL(shared).href);
const r = parseRulesetDefinition(JSON.parse(readFileSync(process.argv[2], "utf8")));
console.log(r.ok ? "OK" : JSON.stringify(r.issues, null, 1));
