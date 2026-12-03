// ──────────────────────────────────────────────
// Game: Voyage-style Character panel for a game on a RULESET (fork: voyage-ui)
// The same five tabs as Voyage's character panel, read off the game's ruleset sheet instead of the
// MRPG class: Stats (portrait, realm and breakthrough, resources, attributes, combat, rests),
// Inventory (the bag with each item's tier, grade, stats and bonuses, and Equip / Use / Delete),
// Skills (rank, check bonus, practice, what it does, Use and Train), Traits (what each pick gives)
// and Abilities (learned techniques with their costs, and discovered ones still locked).
// Every change goes through the same functions the full sheet and the inventory use.
// ──────────────────────────────────────────────
import { useMemo, useState, type ReactNode } from "react";
import { useQueries } from "@tanstack/react-query";
import { ChevronDown, Dumbbell, Lock, Pencil, Search, Sparkles, Swords } from "lucide-react";
import { toast } from "sonner";
import {
  applyRulesetSheetOp,
  evaluateRulesetSheet,
  gameInventoryStackLabel,
  readRulesetLive,
  type GameInventoryStack,
  type GameInventoryWear,
  type RulesetCatalogEntry,
  type RulesetCatalogPayload,
  type RulesetDefinition,
  type RulesetItemBook,
  type RulesetSheetEnvelope,
  type RulesetSheetOp,
  type RulesetLiveState,
  type RulesetSheetItem,
} from "@marinara-engine/shared";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import type { CharacterSheetCard, GameCharacterSheetRuleset } from "./GameCharacterSheet";
import { RulesetItemDetails } from "./GameInventory";
import { voyageEquippedWeapon, voyageWeaponDetails, voyageWeaponSoul } from "./voyage-weapons";
import { voyageSectOffers, voyageSectRank, voyageSectShelves, type VoyageSectOffer } from "./voyage-sect";
import {
  VOYAGE_MASTERY_LABELS,
  voyageMasteryIndex,
  voyageMasteryOf,
  voyageTechniqueAtMastery,
  type VoyageMastery,
} from "./voyage-mastery";
import { useRulesetDefinitionText } from "../../hooks/use-ruleset-text";
import { rulesetCatalogQuery } from "../../hooks/use-capability-packages";

type Tab = "stats" | "inventory" | "skills" | "traits" | "abilities" | "sect";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "stats", label: "Stats" },
  { id: "inventory", label: "Inventory" },
  { id: "skills", label: "Skills" },
  { id: "traits", label: "Traits" },
  { id: "abilities", label: "Abilities" },
];

const POOL_COLORS: Record<string, string> = { health: "#22c55e", stamina: "#f59e0b", qi: "#38bdf8" };
const TIER_COLORS: Record<string, string> = {
  mortal: "#a1a1aa",
  spirit: "#4ade80",
  earth: "#60a5fa",
  immortal: "#c084fc",
  heaven: "#fbbf24",
};
const ABILITY_NAMES: Record<string, string> = {
  str: "Strength",
  dex: "Dexterity",
  con: "Constitution",
  int: "Intelligence",
  wis: "Wisdom",
  cha: "Charisma",
};

interface ItemData {
  category?: string;
  rarity?: string;
  stats?: Record<string, unknown>;
  slots?: Record<string, number>;
  use?: unknown;
}

type OkRuleset = Extract<GameCharacterSheetRuleset, { status: "ok" }>;

/** A check the player chose to make with their next action: the skill it rolls and what adds to it. */
export interface VoyageCheckPick {
  skill: string;
  skillLabel: string;
  /** The technique or item it is made with, when not the bare skill. */
  source?: string;
  /** What the technique adds on top of the sheet's own number. */
  bonus?: number;
  /** P3-22: how hard the technique's hit lands, and the turns it rests after use. */
  might?: number;
  restTurns?: number;
  /** P4-5: a weapon art: its damage type, and that it is the weapon's own. */
  damageType?: string;
  weaponArt?: boolean;
  /** A training session: no roll; practice is paid once the message is sent and answered. */
  train?: boolean;
  /** A rest (the ruleset's rest id): it recovers once the message is sent and answered. */
  rest?: string;
}

/** Turns a rest waits before it recovers again: a short meditation every other turn, days of
 *  seclusion far less often (Voyage's rests take story time; Tale of Immortal's recovery is slow). */
export const VOYAGE_REST_TURNS: Record<string, number> = { meditate: 1, seclusion: 5 };

/** What the player writes for a rest, and the rest it is. */
export function voyageTypedRest(text: string): string | null {
  if (/\b(closed-door|seclusion|secluded cultivation for (days|weeks))\b/i.test(text)) return "seclusion";
  if (/\b(meditat(e|es|ed|ing|ion)|cul?ti?vat\w*|culvat\w*|sit(s|ting)? cross-legged|breathing (art|technique|method)|rest(ed|ing)? (a while|for a while|up)|take a rest|recuperat(e|es|ed|ing)|catch my breath|recover my (qi|strength|breath))\b/i.test(text))
    return "meditate";
  return null;
}

const REST_WORDS: Record<string, string> = {
  meditate: "I sit down cross-legged and meditate for a while, letting my breath and qi settle.",
  seclusion: "I go into closed-door seclusion for a few days to recover fully.",
};

export interface VoyageRulesetPanelProps {
  card: CharacterSheetCard;
  ruleset: OkRuleset;
  stacks: GameInventoryStack[];
  itemBook?: RulesetItemBook;
  onWear?: (stackId: string, wear: GameInventoryWear) => Promise<unknown> | void;
  onUseItem?: (stackId: string, label: string) => Promise<unknown> | void;
  onSetQuantity?: (stackId: string, quantity: number) => Promise<unknown> | void;
  /** Puts words in the action box, and the check they make. */
  onAction?: (text: string, check?: VoyageCheckPick) => void;
  onEditSheet?: () => void;
  /** Turns each technique still needs before it can be used again, by lower-case name. */
  cooldowns?: Record<string, number>;
  /** P3-23: each learned technique's mastery (by lower-case name), and its breakthrough. */
  techMastery?: {
    map: Record<string, VoyageMastery>;
    onBreakthrough: (name: string) => Promise<unknown> | void;
  };
  /** P3-22: a full skill bar waits for a breakthrough roll; earlier failures per skill make it easier. */
  skillBreakthrough?: {
    fails: Record<string, number>;
    onAttempt: (skillId: string) => Promise<unknown> | void;
  };
  /** Fork voyage-ui: the sect's Contribution Pavilion, when the game keeps a contribution counter. */
  sect?: {
    points: number;
    label: string;
    rankId: string;
    caveSessions: number;
    onBuy: (offer: VoyageSectOffer) => Promise<unknown> | void;
  };
}

/** Turns a technique rests after use: weak ones (power 2 or less) none, then one turn per three
 *  points of power, so a strong technique cannot be repeated every turn just because Qi allows. */
export function voyageTechniqueCooldown(power: number): number {
  return power <= 2 ? 0 : Math.ceil(power / 3);
}

/** P3-22: rungs a technique's Power takes off the check (one per three). */
export function voyageTechniqueRungs(power: number): number {
  return Math.max(0, Math.floor(power / 3));
}

/** P3-22: a technique row's Might and Rest; rows written before the rebalance fall back to their Power. */
export function voyageTechniqueStats(row: Record<string, unknown>): { power: number; might: number; rest: number } {
  const power = Number(row.power ?? 0) || 0;
  const might = row.might === undefined || row.might === null || row.might === "" ? power : Number(row.might) || 0;
  const rest = row.rest === undefined || row.rest === null || row.rest === "" ? voyageTechniqueCooldown(power) : Number(row.rest) || 0;
  return { power, might, rest };
}

/** P3-22: the skill rank a technique asks for ("swordsmanship:adept"), and whether the sheet has it. */
export function voyageTechniqueNeeds(
  row: Record<string, unknown>,
  skillTiers: Record<string, string | undefined>,
  tiers: ReadonlyArray<{ id: string; label: string }>,
): { ok: boolean; text: string } {
  const needs = typeof row.needs === "string" ? row.needs : "";
  const [skill, rank] = needs.split(":");
  if (!skill || !rank) return { ok: true, text: "" };
  const want = tiers.findIndex((tier) => tier.id === rank);
  const have = tiers.findIndex((tier) => tier.id === (skillTiers[skill] ?? tiers[0]?.id));
  const label = tiers[want]?.label ?? rank;
  return { ok: want < 0 || have >= want, text: label };
}

// ── Small pieces ──

function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mt-6 mb-2 flex items-center justify-between">
      <h3 className="text-[0.8rem] font-semibold tracking-[0.08em] text-white/70 uppercase">{children}</h3>
      {right}
    </div>
  );
}

function Bar({ value, max, color, min = 0 }: { value: number; max: number; color: string; min?: number }) {
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0;
  return (
    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

function Chip({ children, tone = "neutral" }: { children: ReactNode; tone?: "good" | "bad" | "neutral" | "tier" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[0.72rem]",
        tone === "good" && "bg-emerald-500/12 text-emerald-300",
        tone === "bad" && "bg-rose-500/12 text-rose-300",
        tone === "neutral" && "bg-white/[0.07] text-white/70",
      )}
    >
      {children}
    </span>
  );
}

function ActionButton({
  children,
  onClick,
  tone = "primary",
  disabled,
  title,
}: {
  children: ReactNode;
  onClick: () => void;
  tone?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={cn(
        "rounded-xl px-3.5 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        tone === "primary" && "bg-sky-400 text-black hover:bg-sky-300",
        tone === "ghost" && "border border-white/15 text-white/85 hover:bg-white/10",
        tone === "danger" && "border border-rose-400/40 text-rose-300 hover:bg-rose-500/10",
      )}
    >
      {children}
    </button>
  );
}

function Expandable({
  title,
  detail,
  right,
  accent,
  children,
  defaultOpen = false,
}: {
  title: ReactNode;
  detail?: ReactNode;
  right?: ReactNode;
  accent?: string;
  children?: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div
      className={cn("border-b border-white/[0.07]", accent && "border-l-2 pl-3")}
      style={accent ? { borderLeftColor: accent } : undefined}
    >
      <button
        type="button"
        onClick={() => children && setOpen((o) => !o)}
        className="flex w-full items-start gap-3 py-3 pr-1 text-left hover:bg-white/[0.02]"
        aria-expanded={children ? open : undefined}
      >
        <div className="min-w-0 flex-1">
          <div className="text-[0.95rem] font-medium text-white/90">{title}</div>
          {detail && <div className="mt-1 text-[0.78rem] text-white/55">{detail}</div>}
        </div>
        {right}
        {children && (
          <ChevronDown size={15} className={cn("mt-1 shrink-0 text-white/40 transition-transform", open && "rotate-180")} />
        )}
      </button>
      {open && children && <div className="pb-3 text-[0.85rem] leading-relaxed text-white/75">{children}</div>}
    </div>
  );
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="flex items-center gap-2 rounded-full bg-white/[0.06] px-4 py-2.5 text-white/60 focus-within:bg-white/10">
      <Search size={16} />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/40"
      />
    </label>
  );
}

function signed(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

// ── Reading the sheet ──

type Row = Record<string, string | number | boolean>;

function rowsOf(envelope: RulesetSheetEnvelope | undefined, list: string): Row[] {
  const rows = (envelope?.build as { lists?: Record<string, unknown> } | undefined)?.lists?.[list];
  return Array.isArray(rows) ? (rows as Row[]) : [];
}

/** The catalogs the panel reads: loaded from the server, as the sheet editor loads them, with the
 *  definition's own inline entries as a fallback. */
type CatalogMap = Record<string, readonly RulesetCatalogEntry[]>;
let panelCatalogs: CatalogMap = {};

function catalogEntries(definition: RulesetDefinition, catalogId: string): RulesetCatalogEntry[] {
  const loaded = panelCatalogs[catalogId];
  if (loaded?.length) return [...loaded];
  const catalog = (definition.catalogs ?? []).find((c) => c.id === catalogId);
  return ((catalog as { entries?: RulesetCatalogEntry[] } | undefined)?.entries as RulesetCatalogEntry[] | undefined) ?? [];
}

function catalogEntry(definition: RulesetDefinition, ref: unknown): RulesetCatalogEntry | undefined {
  if (typeof ref !== "string" || !ref.includes("/")) return undefined;
  const [catalogId, entryId] = ref.split("/");
  return catalogEntries(definition, catalogId!).find((e) => e.id === entryId);
}

const PANEL_CATALOGS = ["origins", "roots", "paths", "fates", "techniques", "skill_guide"];

/** The +/- a builder pick gives, as chips: "+1 STR", "-1 CHA", "Trained: Qi Control". */
export function rulesetGrantChips(definition: RulesetDefinition, entry: RulesetCatalogEntry | undefined) {
  const chips: Array<{ text: string; tone: "good" | "bad" | "neutral" }> = [];
  const grants = (entry as { grants?: Record<string, unknown> } | undefined)?.grants as
    | { abilities?: { add?: Record<string, number> }; trained?: { skills?: string[] }; sets?: Record<string, unknown> }
    | undefined;
  if (!grants) return chips;
  for (const [ability, amount] of Object.entries(grants.abilities?.add ?? {})) {
    const label = definition.sheet.abilities.find((a) => a.id === ability)?.short ?? ability.toUpperCase();
    chips.push({ text: `${label} ${signed(amount)}`, tone: amount >= 0 ? "good" : "bad" });
  }
  for (const skill of grants.trained?.skills ?? []) {
    const label = definition.sheet.skills?.find((s) => s.id === skill)?.label ?? skill;
    chips.push({ text: `${label} trained`, tone: "good" });
  }
  return chips;
}

const RANK_STEP_LABEL = "Next rank";

/** Words that point at a skill, for actions the player typed without picking one. Checked in order:
 *  the first skill whose words appear wins, and a skill's own name always counts. */
const SKILL_WORDS: Record<string, RegExp> = {
  swordsmanship: /\b(sword|blade|slash|cut|parry|thrust|stab|draw (?:my|the) sword)\w*/i,
  fist_and_palm: /\b(punch|palm|fist|kick|grapple|strike|wrestle|elbow|headbutt)\w*/i,
  hidden_weapons: /\b(throw|needle|dart|shoot|arrow|bow|knife)\w*/i,
  movement_arts: /\b(dodge|leap|jump|evade|flee|run|sprint|roll aside|sidestep|slip (?:past|away)|vault)\w*/i,
  stealth: /\b(sneak|hide|creep|unseen|quietly|steal|pickpocket|shadow)\w*/i,
  athletics: /\b(climb|swim|lift|push|pull|carry|break (?:down|open)|force|strength|physique|conditioning)\w*/i,
  endurance: /\b(endure|withstand|resist|hold (?:on|out)|bear the)\w*/i,
  qi_control: /\b(qi|meditat|cul?ti?vat|culvat|circulat|breakthrough|absorb|refine|breathing (?:art|technique|method))\w*/i,
  perception: /\b(look|search|notice|spot|listen|watch|scan|examine|inspect|observe)\w*/i,
  insight: /\b(read (?:his|her|their)|sense|intent|motive|trust|suspect)\w*/i,
  alchemy: /\b(pill|brew|refine|alchem|herb|cauldron)\w*/i,
  formations: /\b(array|formation|talisman|seal|ward)\w*/i,
  lore: /\b(recall|remember|know about|history|legend|identify)\w*/i,
  medicine: /\b(heal|treat|bandage|cure|poison|tend)\w*/i,
  persuasion: /\b(persuade|convince|negotiate|bargain|plead|ask (?:him|her|them)|talk (?:him|her|them)|charm|flatter|compliment|flirt|sweet[- ]talk|win (?:him|her|them) over|befriend|reassure|coax|sweet words)\w*/i,
  intimidation: /\b(threaten|intimidate|glare|scare|menace|warn)\w*/i,
  deception: /\b(lie|bluff|deceive|pretend|disguise|trick|feint)\w*/i,
};

/** The check an action's words point at, or null for talk and moves that need no roll. */
export function voyageGuessCheck(
  text: string,
  skills: ReadonlyArray<{ id: string; label: string }>,
): VoyageCheckPick | null {
  const plain = text.replace(/\[[^\]]*\]/g, " ");
  // "Use Sword Qi Slash to ..." names the thing outright.
  for (const skill of skills) {
    if (new RegExp(`\\b${skill.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(plain)) {
      return { skill: skill.id, skillLabel: skill.label };
    }
  }
  for (const skill of skills) {
    if (SKILL_WORDS[skill.id]?.test(plain)) return { skill: skill.id, skillLabel: skill.label };
  }
  return null;
}

// ── Panel ──

export function VoyageRulesetPanel(props: VoyageRulesetPanelProps) {
  const { ruleset } = props;
  const { definition, envelope, live, items } = ruleset;
  const [tab, setTab] = useState<Tab>("stats");
  const build = envelope?.build;
  const catalogIds = useMemo(
    () => PANEL_CATALOGS.filter((id) => (definition.catalogs ?? []).some((c) => c.id === id)),
    [definition],
  );
  const loadedCatalogs = useQueries({
    queries: catalogIds.map((catalogId) => rulesetCatalogQuery(definition.id, catalogId, definition.version)),
    combine: (results) => {
      const map: CatalogMap = {};
      results.forEach((result, index) => {
        const data = result.data as RulesetCatalogPayload | undefined;
        if (data) map[catalogIds[index]!] = data.entries as readonly RulesetCatalogEntry[];
      });
      return map;
    },
  });
  panelCatalogs = loadedCatalogs;

  const resolved = useMemo(
    () => (build ? readRulesetLive(definition, build, live, items) : null),
    [definition, build, live, items],
  );
  const evaluated = useMemo(
    () => (build && resolved ? evaluateRulesetSheet(definition, build, items ? { ...resolved, items } : resolved) : null),
    [definition, build, resolved, items],
  );

  const apply = (op: RulesetSheetOp): boolean => {
    if (!build || ruleset.readOnly) return false;
    const result = applyRulesetSheetOp(definition, build, live, op, undefined, items);
    if (!result.ok) return false;
    ruleset.onLiveChange(result.live);
    return true;
  };

  if (!build || !resolved || !evaluated) {
    return (
      <div className="py-10 text-center text-sm text-white/55">
        This character has no ruleset sheet yet.
        {props.onEditSheet && (
          <div className="mt-4">
            <ActionButton onClick={props.onEditSheet}>Build the character</ActionButton>
          </div>
        )}
      </div>
    );
  }

  const ctx: PanelContext = { ...props, build, resolved, evaluated, apply };

  return (
    <div className="flex min-h-0 flex-col">
      <nav className="sticky top-0 z-10 -mx-3 -mt-3 mb-3 flex justify-center gap-5 border-b border-white/10 bg-zinc-950/95 px-3 pt-2 backdrop-blur">
        {[...TABS, ...(props.sect ? [{ id: "sect" as Tab, label: "Sect" }] : [])].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "border-b-2 px-1 pb-2.5 text-[0.95rem] font-medium transition-colors",
              tab === t.id ? "border-white text-white" : "border-transparent text-white/55 hover:text-white/85",
            )}
          >
            {t.label}
          </button>
        ))}
      </nav>
      {tab === "stats" && <StatsTab ctx={ctx} />}
      {tab === "inventory" && <InventoryTab ctx={ctx} />}
      {tab === "skills" && <SkillsTab ctx={ctx} />}
      {tab === "traits" && <TraitsTab ctx={ctx} />}
      {tab === "abilities" && <AbilitiesTab ctx={ctx} />}
      {tab === "sect" && props.sect && <SectTab ctx={ctx} />}
    </div>
  );
}

type PanelContext = VoyageRulesetPanelProps & {
  build: NonNullable<RulesetSheetEnvelope["build"]>;
  resolved: NonNullable<ReturnType<typeof readRulesetLive>>;
  evaluated: ReturnType<typeof evaluateRulesetSheet>;
  apply: (op: RulesetSheetOp) => boolean;
};

function fieldValue(ctx: PanelContext, id: string): unknown {
  return (ctx.build as { fields?: Record<string, unknown> }).fields?.[id];
}

function fieldLabel(ctx: PanelContext, id: string): string | undefined {
  const field = ctx.ruleset.definition.sheet.fields?.find((f) => f.id === id) as
    | { values?: string[]; valueLabels?: Record<string, string>; default?: unknown }
    | undefined;
  const raw = fieldValue(ctx, id) ?? field?.default;
  if (raw === undefined || raw === null || raw === "") return undefined;
  return field?.valueLabels?.[String(raw)] ?? String(raw);
}

// ── Stats ──

function StatsTab({ ctx }: { ctx: PanelContext }) {
  const { card, ruleset, resolved, evaluated } = ctx;
  const definition = ruleset.definition;
  const realm = fieldLabel(ctx, "realm");
  const stage = fieldValue(ctx, "stage");
  const points = Math.max(0, Number(fieldValue(ctx, "attribute_points") ?? 0) || 0);
  const [spending, setSpending] = useState(false);
  const spendPoint = async (abilityId: string) => {
    const envelope = ruleset.envelope;
    if (!envelope || points <= 0 || spending || ruleset.readOnly) return;
    const ability = definition.sheet.abilities.find((a) => a.id === abilityId);
    const build = envelope.build as { abilities?: Record<string, number>; fields?: Record<string, unknown> };
    const current = Number(build.abilities?.[abilityId] ?? ability?.default ?? 10);
    if (ability?.max !== undefined && current >= ability.max) return;
    setSpending(true);
    try {
      await ruleset.onEnvelopeSave({
        ...envelope,
        build: {
          ...envelope.build,
          abilities: { ...(build.abilities ?? {}), [abilityId]: current + 1 },
          fields: { ...(build.fields ?? {}), attribute_points: points - 1 },
        },
      } as typeof envelope);
    } finally {
      setSpending(false);
    }
  };
  const title = fieldValue(ctx, "title") ? String(fieldValue(ctx, "title")) : undefined;
  const subtitle = [
    title,
    realm && `${realm}${stage ? ` · Stage ${stage}` : ""}`,
    fieldLabel(ctx, "origin"),
    fieldValue(ctx, "path") && fieldValue(ctx, "path") !== "none" ? fieldLabel(ctx, "path") : undefined,
    fieldValue(ctx, "sect") ? String(fieldValue(ctx, "sect")) : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
  const breakthrough = resolved.tracks.find((t) => t.id === "breakthrough");
  const otherTracks = resolved.tracks.filter((t) => t.id !== "breakthrough");
  const [resting, setResting] = useState<string | null>(null);

  return (
    <div>
      <div className="relative -mx-3 overflow-hidden rounded-xl">
        {card.avatarUrl ? (
          <div className="relative aspect-[4/5] w-full overflow-hidden">
            <img
              src={card.avatarUrl}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              style={{ objectPosition: "50% 18%", ...getAvatarCropStyle(card.avatarCrop ?? null) }}
            />
          </div>
        ) : (
          <div className="flex aspect-[4/5] w-full items-center justify-center bg-gradient-to-br from-indigo-950 via-zinc-900 to-black text-7xl font-bold text-white/25">
            {card.title.charAt(0).toUpperCase()}
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/75 to-transparent px-5 pt-20 pb-4">
          <div className="font-serif text-3xl font-semibold text-white">{card.title}</div>
          {subtitle && (
            <div className="mt-1 text-[0.72rem] font-semibold tracking-[0.14em] text-white/70 uppercase">{subtitle}</div>
          )}
        </div>
        {ctx.onEditSheet && (
          <button
            type="button"
            onClick={ctx.onEditSheet}
            className="absolute top-3 right-3 flex items-center gap-1 rounded-full bg-black/60 px-3 py-1.5 text-xs text-white/85 backdrop-blur hover:bg-black/80"
          >
            <Pencil size={12} /> Full sheet
          </button>
        )}
      </div>

      {breakthrough && (
        <>
          <div className="mt-4 flex items-center gap-3 text-sm">
            <span className="font-medium tracking-wide text-white/80 uppercase">
              {realm ?? "Realm"}
              {stage ? ` · Stage ${stage}` : ""}
            </span>
            <div className="h-px flex-1 bg-white/15" />
            <span className="tabular-nums text-white/70">
              {breakthrough.value} / {breakthrough.max} to breakthrough
            </span>
          </div>
          <div className="mt-2 flex">
            <Bar value={breakthrough.value} min={breakthrough.min} max={breakthrough.max} color="#a78bfa" />
          </div>
          {(() => {
            const speed = voyageCultivationSpeed(definition, ctx.build, ctx.techMastery?.map);
            const foundation = Number(fieldValue(ctx, "foundation") ?? 0) || 0;
            return (
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[0.75rem] text-white/55">
                <span title="Spirit root times the best cultivation method you know">
                  Cultivation speed ×{speed.total} ({speed.root.label} ×{speed.root.speed}
                  {speed.manual ? `, ${speed.manual.name} ×${speed.manual.speed}` : ", no cultivation method"})
                </span>
                {foundation > 0 && <span>Foundation {foundation}/{VOYAGE_FOUNDATION_MAX}</span>}
                {(() => {
                  const age = Number(fieldValue(ctx, "age") ?? 0) || 0;
                  if (!age) return null;
                  const span = voyageLifespan(definition, voyageRealmIndex(definition, fieldValue(ctx, "realm")));
                  const penalty = voyageAgePenalty(age, span);
                  return (
                    <span className={penalty ? "text-amber-300/80" : undefined} title="Past 70% of the lifespan, breakthroughs get harder">
                      Age {age} / lifespan {span}
                      {penalty ? " · qi and blood declining" : ""}
                    </span>
                  );
                })()}
              </div>
            );
          })()}
          {breakthrough.value >= breakthrough.max && Number(stage ?? 0) >= 9 && ctx.onAction && (
            <div className="mt-3 flex items-center justify-between rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-2.5 text-sm text-violet-100">
              <span>Ready to break through.</span>
              <ActionButton
                onClick={() =>
                  ctx.onAction!("I enter closed-door meditation and attempt a breakthrough.", {
                    skill: "qi_control",
                    skillLabel: "Qi Control",
                    source: "Breakthrough",
                  })
                }
              >
                Attempt
              </ActionButton>
            </div>
          )}
        </>
      )}

      <SectionTitle>Resources</SectionTitle>
      {resolved.pools.map((pool) => (
        <div key={pool.key} className="flex items-center gap-4 border-t border-white/[0.07] py-3.5">
          <span className="w-24 shrink-0 text-[0.75rem] font-medium tracking-wide text-white/70 uppercase">{pool.label}</span>
          <Bar value={pool.value} max={pool.max} color={POOL_COLORS[pool.key] ?? "#38bdf8"} />
          <span className="w-20 shrink-0 text-right text-lg tabular-nums text-white">
            {pool.value} / {pool.max}
          </span>
        </div>
      ))}
      {otherTracks.map((track) => (
        <div key={track.id} className="flex items-center gap-4 border-t border-white/[0.07] py-3.5">
          <span className="w-24 shrink-0 text-[0.75rem] font-medium tracking-wide text-white/70 uppercase">{track.label}</span>
          <Bar value={track.value} min={track.min} max={track.max} color={track.value < 0 ? "#f43f5e" : "#a78bfa"} />
          <span className="w-20 shrink-0 text-right text-lg tabular-nums text-white">{signed(track.value)}</span>
        </div>
      ))}

      <SectionTitle>Attributes</SectionTitle>
      {points > 0 && (
        <div className="mb-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
          {points} attribute point{points === 1 ? "" : "s"} to spend: press + beside an attribute.
        </div>
      )}
      <div className="grid grid-cols-2 border-t border-white/[0.07]">
        {definition.sheet.abilities.map((ability, index) => (
          <div
            key={ability.id}
            className={cn(
              "flex items-center justify-between border-b border-white/[0.07] py-3.5",
              index % 2 === 0 ? "border-r border-r-white/[0.07] pr-4" : "pl-4",
            )}
          >
            <span className="text-[0.75rem] font-medium tracking-wide text-white/70 uppercase">
              {ABILITY_NAMES[ability.id] ?? ability.label}
            </span>
            <span className="flex items-baseline gap-1.5">
              <span className="text-xl tabular-nums text-white">{evaluated.abilityScores[ability.id]}</span>
              <span className="text-xs tabular-nums text-white/45">{signed(evaluated.abilityMods[ability.id] ?? 0)}</span>
              {points > 0 && !ruleset.readOnly && (
                <button
                  type="button"
                  disabled={spending}
                  aria-label={`Raise ${ability.label}`}
                  onClick={() => void spendPoint(ability.id)}
                  className="ml-1 flex h-6 w-6 items-center justify-center rounded-full border border-amber-400/50 text-sm text-amber-200 hover:bg-amber-500/20 disabled:opacity-40"
                >
                  +
                </button>
              )}
            </span>
          </div>
        ))}
      </div>

      {(evaluated.derived.attack_power !== undefined || evaluated.derived.defense !== undefined) && (
        <>
          <SectionTitle>Combat</SectionTitle>
          <div className="grid grid-cols-3 gap-2">
            {[
              ["Attack", evaluated.derived.attack_power],
              ["Defense", evaluated.derived.defense],
              ["Realm bonus", evaluated.derived.realm_bonus],
            ]
              .filter(([, v]) => v !== undefined)
              .map(([label, value]) => (
                <div key={label as string} className="rounded-xl bg-white/[0.05] px-3 py-2.5">
                  <div className="text-[0.68rem] tracking-wide text-white/55 uppercase">{label}</div>
                  <div className="text-xl tabular-nums text-white">{value as number}</div>
                </div>
              ))}
          </div>
        </>
      )}

      {resolved.conditions.some((c) => c.active) && (
        <>
          <SectionTitle>Conditions</SectionTitle>
          <div className="flex flex-wrap gap-1.5">
            {resolved.conditions
              .filter((c) => c.active)
              .map((c) => (
                <Chip key={c.id} tone="bad">
                  {c.label}
                </Chip>
              ))}
          </div>
        </>
      )}

      {ruleset.onRest && (definition.rests ?? []).length > 0 && (
        <>
          <SectionTitle>Rest</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {(definition.rests ?? []).map((rest) => (
              <ActionButton
                key={rest.id}
                tone="ghost"
                disabled={!!resting || ruleset.readOnly}
                onClick={() => {
                  // A rest is taken in the story: the words go to the input, and the recovery comes
                  // once the turn is sent and answered (GameSurface), never from the click alone.
                  const wait = ctx.cooldowns?.[`rest:${rest.id}`] ?? 0;
                  if (wait > 0) {
                    toast.error(`${rest.label} needs ${wait} more turn${wait === 1 ? "" : "s"} before it helps again.`);
                    return;
                  }
                  if (!ctx.onAction) {
                    setResting(rest.id);
                    void ruleset.onRest!(rest.id).finally(() => setResting(null));
                    return;
                  }
                  ctx.onAction(REST_WORDS[rest.id] ?? `I take a rest: ${rest.label.toLowerCase()}.`, {
                    skill: "qi_control",
                    skillLabel: "Qi Control",
                    rest: rest.id,
                  });
                }}
              >
                {rest.label}
              </ActionButton>
            ))}
          </div>
        </>
      )}

      {card.gameCard?.shortDescription && (
        <>
          <SectionTitle>Background</SectionTitle>
          <p className="text-sm leading-relaxed whitespace-pre-line text-white/75">{card.gameCard.shortDescription}</p>
        </>
      )}
    </div>
  );
}

// ── Inventory ──

/** Fork voyage-ui: the Contribution Pavilion: what the sect's points buy (P3-21). */
function SectTab({ ctx }: { ctx: PanelContext }) {
  const sect = ctx.sect!;
  const definition = ctx.ruleset.definition;
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [kind, setKind] = useState<"all" | VoyageSectOffer["kind"]>("all");
  const rank = voyageSectRank(sect.rankId);
  const realmIndex = voyageRealmIndex(definition, fieldValue(ctx, "realm"));
  const known = (((ctx.build as { lists?: Record<string, unknown> }).lists?.techniques ?? []) as Array<Record<string, unknown>>).map(
    (row) => String(row.name ?? ""),
  );
  const offers = voyageSectOffers({
    rankId: sect.rankId,
    realmIndex,
    items: ctx.itemBook?.entries ?? [],
    techniques: catalogEntries(definition, "techniques"),
    known,
    skillTiers: ctx.evaluated.skillTiers,
    tiers: definition.resolution.proficiencyTiers,
  });
  const shown = offers.filter(
    (offer) =>
      (kind === "all" || offer.kind === kind || (kind === "cave" && offer.kind === "rank")) &&
      (!query.trim() || offer.name.toLowerCase().includes(query.trim().toLowerCase())),
  );
  const groups = voyageSectShelves(shown);
  return (
    <div className="flex min-h-full flex-col">
      <div className="rounded-2xl bg-white/[0.05] p-4">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-white/60">{sect.label}</span>
          <span className="text-2xl font-semibold text-amber-300">{sect.points}</span>
        </div>
        <div className="mt-1 text-[0.8rem] text-white/60">
          {rank.label} · {rank.perk}
          {sect.caveSessions > 0 ? ` · Cave: ${sect.caveSessions} sessions left` : ""}
        </div>
        <div className="mt-1 text-[0.75rem] text-white/40">Earned by sect quests and missions; a finished quest pays the most.</div>
      </div>
      <div className="mt-3">
        <SearchBox value={query} onChange={setQuery} placeholder="Search the pavilion" />
      </div>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {(
          [
            ["all", "All"],
            ["cave", "Standing"],
            ["item", "Treasures"],
            ["technique", "Techniques"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setKind(id)}
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-[0.8rem]",
              kind === id ? "bg-white text-black" : "bg-white/[0.07] text-white/70 hover:bg-white/10",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {groups.map(([title, list]) =>
        list.length === 0 ? null : (
          <div key={title}>
            <SectionTitle>{title}</SectionTitle>
            <div className="border-t border-white/[0.07]">
              {list.map((offer) => {
                const short = sect.points < offer.price;
                const buy = (
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className={cn("text-sm tabular-nums", short || offer.locked ? "text-white/40" : "text-amber-300")}>
                      {offer.price}
                    </span>
                  </span>
                );
                return (
                  <Expandable
                    key={offer.key}
                    accent={offer.tier ? TIER_COLORS[offer.tier] : undefined}
                    title={
                      <span className="flex items-center gap-2">
                        {offer.locked && <Lock size={13} className="text-white/45" />}
                        <span className={offer.locked ? "text-white/60" : undefined}>{offer.name}</span>
                      </span>
                    }
                    detail={
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {offer.tier && (
                          <span style={{ color: TIER_COLORS[offer.tier] }} className="capitalize">
                            {offer.tier}
                          </span>
                        )}
                        {/* The grade is already the coloured word in front: say only what kind it is. */}
                        <span>
                          {offer.details?.[0]
                            ? offer.details[0].replace(/^Grade: /, "").split(" · ").slice(1).join(" · ")
                            : offer.note}
                        </span>
                      </span>
                    }
                    right={buy}
                  >
                    {offer.note && <p>{offer.note}</p>}
                    {offer.details && (
                      <ul className="mt-1.5 space-y-0.5 text-[0.78rem] text-white/60">
                        {offer.details.slice(1).map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    )}
                    {offer.locked && <p className="mt-1.5 text-[0.78rem] text-rose-300">{offer.locked}</p>}
                    <div className="mt-3 flex justify-end">
                      <ActionButton
                        disabled={!!offer.locked || short || busy !== null || ctx.ruleset.readOnly}
                        title={short ? `Needs ${offer.price - sect.points} more` : undefined}
                        onClick={() => {
                          setBusy(offer.key);
                          void Promise.resolve(sect.onBuy(offer)).finally(() => setBusy(null));
                        }}
                      >
                        {busy === offer.key ? "…" : offer.locked ? "Locked" : short ? `Needs ${offer.price - sect.points} more` : `Buy for ${offer.price}`}
                      </ActionButton>
                    </div>
                  </Expandable>
                );
              })}
            </div>
          </div>
        ),
      )}
    </div>
  );
}

function InventoryTab({ ctx }: { ctx: PanelContext }) {
  const { stacks, itemBook, ruleset } = ctx;
  const definition = ruleset.definition;
  const rulesetText = useRulesetDefinitionText(definition);
  const [query, setQuery] = useState("");
  const [chip, setChip] = useState("all");
  const [view, setView] = useState<"inventory" | "equipped">("inventory");
  const [busy, setBusy] = useState<string | null>(null);

  const categoryLabels = useMemo(
    () => Object.fromEntries((definition.items?.categories ?? []).map((c) => [c.id, c.label])),
    [definition],
  );
  const slots = definition.items?.slots ?? [];

  const all = useMemo(
    () =>
      stacks.map((stack) => {
        const entry = stack.item && itemBook ? itemBook.itemOf(stack.item) : undefined;
        const data = (entry?.entry as { item?: ItemData } | undefined)?.item;
        const category = entry?.coin ? "currency" : (data?.category ?? "other");
        return { stack, entry, data, category, name: gameInventoryStackLabel(stack) };
      }),
    [stacks, itemBook],
  );
  const categories = [...new Set(all.map((item) => item.category))];
  const shown = all.filter((item) => {
    if ((view === "equipped" || chip === "equipped") && !item.stack.equipped) return false;
    if (chip !== "all" && chip !== "equipped" && item.category !== chip) return false;
    return !query.trim() || item.name.toLowerCase().includes(query.trim().toLowerCase());
  });
  const groups = new Map<string, typeof shown>();
  for (const item of shown) groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  const slotUse = (slot: string) =>
    all
      .filter((item) => item.stack.equipped)
      .reduce((sum, item) => sum + Number((item.entry?.slots ?? item.data?.slots)?.[slot] ?? 0), 0);

  const run = async (key: string, task: () => Promise<unknown> | void) => {
    setBusy(key);
    try {
      await task();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex min-h-full flex-col">
      <SearchBox value={query} onChange={setQuery} placeholder="Search inventory" />
      {slots.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {slots.map((slot) => (
            <Chip key={slot.id}>
              {slot.label} {slotUse(slot.id)}/{slot.count}
            </Chip>
          ))}
        </div>
      )}
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {[["all", "All"], ["equipped", "Equipped"], ...categories.map((c) => [c, categoryLabels[c] ?? (c === "currency" ? "Currency" : "Other")])].map(
          ([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setChip(id!)}
              className={cn(
                "shrink-0 rounded-full border px-4 py-1.5 text-sm transition-colors",
                chip === id ? "border-white/70 text-white" : "border-white/15 text-white/70 hover:border-white/35",
              )}
            >
              {label}
            </button>
          ),
        )}
      </div>

      <div className="flex-1">
        {shown.length === 0 && (
          <p className="py-6 text-center text-sm text-white/40">
            {view === "equipped" || chip === "equipped" ? "Nothing equipped." : all.length ? "Nothing matches." : "The bag is empty."}
          </p>
        )}
        {[...groups.entries()].map(([category, list]) => (
          <div key={category}>
            <SectionTitle>{categoryLabels[category] ?? (category === "currency" ? "Currency" : "Other")}</SectionTitle>
            <div className="border-t border-white/[0.07]">
              {list.map(({ stack, entry, data, name }) => {
                const rarity = data?.rarity;
                const grade = data?.stats?.grade;
                const wearable = !!(entry?.slots ?? data?.slots);
                const usable = !!data?.use;
                const rarityLabel = definition.items?.rarities?.find((r) => r.id === rarity)?.label;
                return (
                  <Expandable
                    key={stack.id}
                    accent={stack.equipped ? "#38bdf8" : rarity ? TIER_COLORS[rarity] : undefined}
                    title={
                      <span className={cn(stack.equipped ? "text-sky-200" : "text-white/90")}>
                        {name}
                        {stack.quantity > 1 && <span className="ml-1 text-white/50">×{stack.quantity}</span>}
                      </span>
                    }
                    detail={
                      <span className="flex flex-wrap items-center gap-1.5">
                        {rarityLabel && (
                          <span style={{ color: TIER_COLORS[rarity!] }}>
                            {grade ? `${String(grade).charAt(0).toUpperCase()}${String(grade).slice(1)} ` : ""}
                            {rarityLabel}
                          </span>
                        )}
                        {stack.equipped && <span className="text-sky-300">· Equipped</span>}
                      </span>
                    }
                  >
                    {entry && (
                      <RulesetItemDetails
                        details={entry}
                        rt={rulesetText}
                        bound={stack.bound === true}
                        loaded={stack.loaded}
                        charges={stack.charges}
                        usesLeft={stack.usesLeft}
                        stackId={stack.id}
                        storedEntries={stack.storedEntries}
                      />
                    )}
                    {(() => {
                      // P4-5: the weapon's soul: what sets it apart from others of its grade.
                      const soul = voyageWeaponSoul(stack.item ?? null);
                      if (!soul) return null;
                      return (
                        <ul className="mt-2 space-y-0.5 rounded-xl bg-white/[0.04] p-2.5 text-[0.78rem] text-white/70">
                          {voyageWeaponDetails(soul).map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      );
                    })()}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {ctx.onSetQuantity && (
                        <ActionButton
                          tone="danger"
                          disabled={busy === stack.id}
                          onClick={() => {
                            if (!window.confirm(`Throw away ${name}${stack.quantity > 1 ? ` ×${stack.quantity}` : ""}?`)) return;
                            void run(stack.id, () => ctx.onSetQuantity!(stack.id, 0));
                          }}
                        >
                          Delete
                        </ActionButton>
                      )}
                      <div className="flex-1" />
                      {wearable && ctx.onWear && (
                        <ActionButton
                          tone={stack.equipped ? "ghost" : "primary"}
                          disabled={busy === stack.id}
                          onClick={() =>
                            void run(stack.id, async () => {
                              // P4-5: swapping a weapon is one click: what fills the slots it needs comes off first.
                              if (!stack.equipped) {
                                const need = (entry?.slots ?? data?.slots ?? {}) as Record<string, number>;
                                for (const [slot, count] of Object.entries(need)) {
                                  const cap = slots.find((one) => one.id === slot)?.count ?? 1;
                                  let free = cap - slotUse(slot);
                                  for (const other of all) {
                                    if (free >= count) break;
                                    if (!other.stack.equipped || other.stack.id === stack.id) continue;
                                    const uses = Number(((other.entry?.slots ?? other.data?.slots) as Record<string, number> | undefined)?.[slot] ?? 0);
                                    if (uses <= 0) continue;
                                    await ctx.onWear!(other.stack.id, "unequip");
                                    free += uses;
                                  }
                                }
                              }
                              return ctx.onWear!(stack.id, stack.equipped ? "unequip" : "equip");
                            })
                          }
                        >
                          {stack.equipped ? "Unequip" : "Equip"}
                        </ActionButton>
                      )}
                      {usable && ctx.onUseItem && (
                        <ActionButton disabled={busy === stack.id} onClick={() => void run(stack.id, () => ctx.onUseItem!(stack.id, name))}>
                          Use
                        </ActionButton>
                      )}
                      {!usable && !wearable && ctx.onAction && (
                        <ActionButton tone="ghost" onClick={() => ctx.onAction!(`I use my ${name} to `)}>
                          Use
                        </ActionButton>
                      )}
                    </div>
                  </Expandable>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="sticky bottom-0 mt-4 grid grid-cols-2 rounded-xl border border-white/10 bg-zinc-950/95 p-1">
        {(["inventory", "equipped"] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setView(v)}
            className={cn(
              "rounded-lg py-2 text-sm capitalize transition-colors",
              view === v ? "bg-white text-black" : "text-white/70 hover:text-white",
            )}
          >
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Skills ──

/** The skills a path, a root or a learned technique leans on, which train faster. */
function alignedSkills(ctx: PanelContext): Set<string> {
  return alignedSkillsOf(ctx.ruleset.definition, ctx.ruleset.envelope);
}

function alignedSkillsOf(definition: RulesetDefinition, envelope: RulesetSheetEnvelope | undefined): Set<string> {
  const out = new Set<string>();
  for (const row of rowsOf(envelope, "traits")) {
    const entry = catalogEntry(definition, row._catalog);
    const skills = (entry as { grants?: { trained?: { skills?: string[] } } } | undefined)?.grants?.trained?.skills ?? [];
    if (typeof row._catalog === "string" && row._catalog.startsWith("paths/")) skills.forEach((s) => out.add(s));
  }
  for (const row of rowsOf(envelope, "techniques")) if (typeof row.skill === "string") out.add(row.skill);
  return out;
}

/** Picks a rung of the ladder from what the player wrote and what the scene last said, the way the
 *  skill is picked from the player's words: a careful, ordinary task is easier, a desperate one against
 *  a far stronger foe harder. Returns a ladder label, or undefined for the ladder's middle rung. */
export function voyageGuessDifficulty(
  ladder: ReadonlyArray<{ label: string }>,
  text: string,
  scene: string | undefined,
): string | undefined {
  if (ladder.length === 0) return undefined;
  const find = (label: string) => ladder.findIndex((step) => step.label.toLowerCase() === label);
  let index = find("normal");
  if (index < 0) index = Math.floor(ladder.length / 2);
  const own = text.toLowerCase();
  const around = (scene ?? "").toLowerCase().slice(-1500);
  let shift = 0;
  if (/\b(carefully|slowly|take my time|patiently|simple|easy|routine)\b/.test(own)) shift -= 1;
  if (/\b(desperate(ly)?|impossible|all my strength|with everything|reckless(ly)?|leap across|at once)\b/.test(own)) shift += 1;
  if (/\b(elder|grand ?elder|sect master|patriarch|beast king|nascent soul|soul transformation|void refinement|immortal)\b/.test(around))
    shift += 2;
  else if (/\b(core formation|foundation establishment|inner disciple|killing intent|ambush|surrounded|overwhelming)\b/.test(around))
    shift += 1;
  else if (/\b(mortal|servant|outer disciple|child|ordinary|harmless|weak)\b/.test(around)) shift -= 1;
  const next = Math.max(0, Math.min(ladder.length - 1, index + Math.max(-2, Math.min(3, shift))));
  return ladder[next]?.label;
}

/** How fast qi gathers at a realm and stage: every realm is far slower than the one before, and
 *  each stage a little slower than the last (the pacing of Tale of Immortal and its kin). */
export function voyageCultivationPace(realmIndex: number, stage: number): number {
  return 1 / (1 + 0.6 * Math.max(0, realmIndex) + 0.08 * Math.max(0, stage - 1));
}

export interface VoyageCultivationStep {
  ops: RulesetSheetOp[];
  /** Field changes to save on the sheet's build (stage, realm), after the ops. */
  fields?: Record<string, unknown>;
  message?: string;
}

function cultivationState(definition: RulesetDefinition, build: RulesetSheetEnvelope["build"], live: RulesetLiveState | undefined, items: ReadonlyArray<RulesetSheetItem> | undefined) {
  const fields = (build as { fields?: Record<string, unknown> }).fields ?? {};
  const realmField = definition.sheet.fields?.find((f) => f.id === "realm") as
    | { values?: string[]; valueLabels?: Record<string, string>; default?: unknown }
    | undefined;
  const realms = realmField?.values ?? [];
  const realm = String(fields.realm ?? realmField?.default ?? realms[0] ?? "");
  const realmIndex = Math.max(0, realms.indexOf(realm));
  const stage = Math.max(1, Number(fields.stage ?? 1) || 1);
  const track = readRulesetLive(definition, build, live, items).tracks.find((t) => t.id === "breakthrough");
  const foundationField = definition.sheet.fields?.find((f) => f.id === "foundation") as { max?: number } | undefined;
  const foundation = Math.max(0, Number(fields.foundation ?? 0) || 0);
  return {
    realms,
    realmLabels: realmField?.valueLabels ?? {},
    realm,
    realmIndex,
    stage,
    track,
    foundation,
    foundationMax: foundationField ? (foundationField.max ?? VOYAGE_FOUNDATION_MAX) : 0,
    hasPoints: !!definition.sheet.fields?.some((f) => f.id === "attribute_points"),
    points: Math.max(0, Number(fields.attribute_points ?? 0) || 0),
    title: String(fields.title ?? ""),
  };
}

/** How a spirit root gathers qi (Tale of Immortal, Immortal Taoists): an unawakened body barely
 *  holds qi, a mixed root leaks it, a single pure root draws it cleanly, a heavenly root drinks it. */
const ROOT_SPEED: Record<string, number> = {
  none: 0.5,
  mixed: 0.75,
  dual: 1,
  fire: 1.15,
  water: 1.15,
  wood: 1.15,
  metal: 1.15,
  earth: 1.15,
  lightning: 1.3,
  heavenly: 1.6,
};
/** A cultivation method's grade sets how much faster it gathers qi than raw breathing. */
const MANUAL_SPEED: Record<string, number> = { mortal: 1.2, spirit: 1.45, earth: 1.7, immortal: 2, heaven: 2.4 };
const MANUAL_WORDS = /\b(breathing art|sutra|scripture|canon|classic|manual|heart method|cultivation method)\b/i;

export interface VoyageCultivationSpeed {
  /** Root times the best manual learned. */
  total: number;
  root: { label: string; speed: number };
  manual?: { name: string; speed: number; meditationMult: number; breakthroughEase: number };
}

/** How fast the player gathers qi before realm and stage slow it: the spirit root and the best
 *  cultivation method among the learned techniques. */
export function voyageCultivationSpeed(
  definition: RulesetDefinition,
  build: RulesetSheetEnvelope["build"],
  mastery?: Record<string, VoyageMastery>,
): VoyageCultivationSpeed {
  const fields = (build as { fields?: Record<string, unknown> }).fields ?? {};
  const rootField = definition.sheet.fields?.find((f) => f.id === "spirit_root") as
    | { valueLabels?: Record<string, string>; default?: unknown }
    | undefined;
  const rootId = String(fields.spirit_root ?? rootField?.default ?? "none");
  const root = { label: rootField?.valueLabels?.[rootId] ?? rootId, speed: ROOT_SPEED[rootId] ?? 1 };
  const rows = ((build as { lists?: Record<string, unknown> }).lists?.techniques ?? []) as Array<Record<string, unknown>>;
  let manual: VoyageCultivationSpeed["manual"];
  for (const row of rows) {
    const name = String(row.name ?? "");
    if (row.style !== "method" && !MANUAL_WORDS.test(`${name} ${String(row.notes ?? "")}`)) continue;
    // P3-23/24: a method's own speed (older rows: by grade), plus what its mastery adds.
    const eff = voyageTechniqueAtMastery(
      { power: 0, might: 0, rest: 0, qi: 0, stamina: 0, style: "method", tier: String(row.tier ?? "mortal") },
      voyageMasteryOf(mastery, name).tier,
    );
    // The ruleset stores a method's speed in percent (115 = x1.15).
    const own = Number(row.speed) > 0 ? Number(row.speed) / 100 : (MANUAL_SPEED[String(row.tier ?? "mortal")] ?? 1.2);
    const speed = Math.round((own + eff.speedBonus) * 100) / 100;
    if (!manual || speed > manual.speed)
      manual = { name, speed, meditationMult: eff.meditationMult, breakthroughEase: eff.breakthroughEase };
  }
  return { total: Math.round(root.speed * (manual?.speed ?? 1) * 100) / 100, root, ...(manual ? { manual } : {}) };
}

/** Titles a realm brings, as sects name their cultivators (by the ruleset's realm order). A title the
 *  player wrote themselves is kept; only an empty one or one of these moves with the realm. */
export const VOYAGE_REALM_TITLES = [
  "Mortal",
  "Initiate",
  "Qi Disciple",
  "Foundation Cultivator",
  "Core Elder",
  "Nascent Soul Ancestor",
  "Soul Sovereign",
  "Void Venerable",
  "Immortal",
];
/** Attribute points: one every third stage, two for a realm breakthrough (Voyage's level-up points,
 *  paced by realms the way Tale of Immortal paces its attribute gains). */
export const VOYAGE_STAGE_POINTS_EVERY = 3;
export const VOYAGE_REALM_POINTS = 2;

/** Lifespan by realm when a ruleset gives none (years); each great realm roughly doubles it. */
export const VOYAGE_LIFESPANS = [80, 100, 150, 250, 500, 1000, 2000, 5000, 10000];
/** How much harder a breakthrough gets as qi and blood decline: a rung past 70% of the lifespan,
 *  two past 85% (Tale of Immortal's ageing; the genre's old masters racing their own deaths). */
export function voyageAgePenalty(age: number, lifespan: number): number {
  if (!(age > 0) || !(lifespan > 0)) return 0;
  const used = age / lifespan;
  return used >= 0.85 ? 2 : used >= 0.7 ? 1 : 0;
}
export function voyageLifespan(definition: RulesetDefinition, realmIndex: number): number {
  const derived = definition.sheet.derived?.find((d) => d.id === "lifespan") as
    | { table?: Record<string, number> }
    | undefined;
  const realms = (definition.sheet.fields?.find((f) => f.id === "realm") as { values?: string[] } | undefined)?.values ?? [];
  const fromTable = derived?.table?.[realms[realmIndex] ?? ""];
  return Number(fromTable) || VOYAGE_LIFESPANS[Math.min(Math.max(0, realmIndex), VOYAGE_LIFESPANS.length - 1)]!;
}

/** The most foundation a realm can hold (the ruleset's field may set its own). */
export const VOYAGE_FOUNDATION_MAX = 20;

/** Foundation points that make a breakthrough a rung easier: one rung per ten. */
export function voyageFoundationEase(foundation: unknown): number {
  return Math.max(0, Math.min(2, Math.floor((Number(foundation) || 0) / 10)));
}

/** Qi gathered toward the next stage. A full bar below stage 9 opens the next stage at once (the
 *  overflow carries over); at stage 9 it waits for a realm breakthrough. */
export function voyageCultivationStep(
  definition: RulesetDefinition,
  build: RulesetSheetEnvelope["build"],
  live: RulesetLiveState | undefined,
  items: ReadonlyArray<RulesetSheetItem> | undefined,
  base: number,
  mastery?: Record<string, VoyageMastery>,
): VoyageCultivationStep {
  const st = cultivationState(definition, build, live, items);
  if (!st.track) return { ops: [] };
  const speed = voyageCultivationSpeed(definition, build, mastery).total;
  const pace = voyageCultivationPace(st.realmIndex, st.stage) * speed;
  const gain = base > 0 ? Math.max(1, Math.round(base * pace)) : 0;
  const total = st.track.value + gain;
  if (total >= st.track.max && st.stage < 9) {
    const carry = Math.min(st.track.max - 1, total - st.track.max);
    const point = st.hasPoints && (st.stage + 1) % VOYAGE_STAGE_POINTS_EVERY === 0;
    return {
      ops: [{ op: "track", track: "breakthrough", by: carry - st.track.value }],
      fields: point ? { stage: st.stage + 1, attribute_points: st.points + 1 } : { stage: st.stage + 1 },
      message: `Stage ${st.stage + 1} of ${st.realmLabels[st.realm] ?? st.realm}! Health and Qi grow${point ? ", and you gain an attribute point" : ""}.`,
    };
  }
  if (gain === 0) return { ops: [] };
  const by = Math.min(gain, st.track.max - st.track.value);
  // At stage 9 with a full bar, the qi that no longer fits tempers the foundation (Tale of Immortal's
  // "perfect foundation"): slowly, a point per four, toward more health and qi and an easier breakthrough.
  const overflow = total - st.track.max;
  if (st.stage >= 9 && overflow > 0 && st.foundationMax > 0) {
    if (st.foundation >= st.foundationMax)
      return {
        ops: by > 0 ? [{ op: "track", track: "breakthrough", by }] : [],
        message: `Qi full and foundation perfect (${st.foundation}/${st.foundationMax}): attempt a realm breakthrough.`,
      };
    const next = Math.min(st.foundationMax, st.foundation + Math.max(1, Math.round(overflow / 4)));
    const ease = voyageFoundationEase(next) > voyageFoundationEase(st.foundation);
    return {
      ops: by > 0 ? [{ op: "track", track: "breakthrough", by }] : [],
      fields: { foundation: next },
      message: `Qi full: the excess tempers your foundation (${next}/${st.foundationMax}). Health and Qi grow${ease ? " and the breakthrough comes a rung easier" : ""}.`,
    };
  }
  return {
    ops: by > 0 ? [{ op: "track", track: "breakthrough", by }] : [],
    message:
      total >= st.track.max ? "Qi full at stage 9: attempt a realm breakthrough." : `Cultivation +${by} (pace ${Math.round(pace * 100)}%)`,
  };
}

/** A realm breakthrough's result: success opens the next realm at stage 1; failure is a qi deviation
 *  that costs a third of the progress and hurts. */
export function voyageBreakthroughStep(
  definition: RulesetDefinition,
  build: RulesetSheetEnvelope["build"],
  live: RulesetLiveState | undefined,
  items: ReadonlyArray<RulesetSheetItem> | undefined,
  success: boolean,
): VoyageCultivationStep {
  const st = cultivationState(definition, build, live, items);
  if (!st.track) return { ops: [] };
  // A breakthrough is tried from a full bar at stage 9; before that the attempt only steadies the qi.
  if (st.stage < 9 || st.track.value < st.track.max)
    return {
      ops: [],
      message: `Not ready for a realm breakthrough yet (stage ${st.stage} of 9, ${st.track.value}/${st.track.max} qi): the attempt only steadies the qi.`,
    };
  if (success && st.realmIndex < st.realms.length - 1) {
    const next = st.realms[st.realmIndex + 1]!;
    const fields: Record<string, unknown> = { realm: next, stage: 1 };
    // The foundation is spent building the new realm.
    if (st.foundationMax > 0) fields.foundation = 0;
    if (st.hasPoints) fields.attribute_points = st.points + VOYAGE_REALM_POINTS;
    const newTitle = VOYAGE_REALM_TITLES[st.realmIndex + 1];
    const autoTitle = !st.title.trim() || VOYAGE_REALM_TITLES.includes(st.title.trim());
    if (newTitle && autoTitle) fields.title = newTitle;
    return {
      ops: [{ op: "track", track: "breakthrough", by: -st.track.value }],
      fields,
      message: `Breakthrough! You enter ${st.realmLabels[next] ?? next}.${st.hasPoints ? ` +${VOYAGE_REALM_POINTS} attribute points.` : ""}${newTitle && autoTitle ? ` Title: ${newTitle}.` : ""}`,
    };
  }
  const health = readRulesetLive(definition, build, live, items).pools.find((p) => p.key === "health");
  // A failure costs a quarter of the bar and a wound, not the foundation: harsh enough to prepare
  // for, mild enough not to send the player back to an older save.
  const ops: RulesetSheetOp[] = [{ op: "track", track: "breakthrough", by: -Math.round(st.track.value / 4) }];
  if (health) ops.push({ op: "damage", pool: "health", amount: Math.max(1, Math.round(health.max * 0.1)) });
  return {
    ops,
    message: "Qi deviation: the breakthrough fails, a quarter of the gathered qi scatters and your meridians are hurt. The next attempt comes easier.",
  };
}

export const VOYAGE_TRAIN_COST = 8;
/** Turns a skill rests between training sessions that pay (Voyage's trainingCooldown). */
export const VOYAGE_TRAIN_REST = 3;

/** Where a realm stands on the ruleset's realm field (0 = the first). */
export function voyageRealmIndex(definition: RulesetDefinition, realm: unknown): number {
  const field = definition.sheet.fields?.find((f) => f.id === "realm") as { values?: string[] } | undefined;
  return Math.max(0, (field?.values ?? []).indexOf(String(realm ?? "")));
}

/** What a session of one skill also works, and how much of it: sword drills tire and toughen the
 *  body, sneaking teaches footwork, brewing pills teaches medicine. */
const TRAINING_SIDE: Record<string, Record<string, number>> = {
  swordsmanship: { endurance: 0.35, athletics: 0.2 },
  fist_and_palm: { endurance: 0.35, athletics: 0.3 },
  hidden_weapons: { perception: 0.3, movement_arts: 0.15 },
  movement_arts: { athletics: 0.35, endurance: 0.25 },
  stealth: { movement_arts: 0.3, perception: 0.2 },
  athletics: { endurance: 0.4, movement_arts: 0.15 },
  endurance: { athletics: 0.3 },
  qi_control: { endurance: 0.15 },
  perception: { insight: 0.2 },
  insight: { perception: 0.2 },
  alchemy: { medicine: 0.3, lore: 0.2 },
  formations: { lore: 0.3, qi_control: 0.2 },
  lore: { insight: 0.15 },
  medicine: { alchemy: 0.25, lore: 0.2 },
  persuasion: { insight: 0.25 },
  intimidation: { persuasion: 0.2 },
  deception: { insight: 0.2, persuasion: 0.2 },
};

/** Words that make a message a training session rather than an action. */
export const VOYAGE_TRAINING_WORDS = /\b(train(s|ed|ing)?|practi[cs](e|es|ed|ing)|drill(s|ed|ing)?|spar(s|red|ring)?|exercis(e|es|ed|ing)|hon(e|es|ed|ing)|rehears(e|es|ed|ing)|stud(y|ies|ied|ying))\b/i;

/** How long and how hard the session was, from its words: "all evening" counts more than "briefly",
 *  "until I collapse" more than an easy round. */
function sessionScale(text: string): { length: number; effort: number } {
  const t = text.toLowerCase();
  const length = /\b(all (night|evening|day|morning|afternoon)|whole (night|day|evening)|for hours|hours|until (dawn|dusk|nightfall|sunrise)|days?)\b/.test(t)
    ? 1.6
    : /\b(briefly|a moment|a few minutes|quick(ly)?|short)\b/.test(t)
      ? 0.5
      : 1;
  const effort = /\b(relentless(ly)?|until (i|my) (collapse|drop)|exhaust\w*|push(ed|ing)? (myself|my body)|grueling|brutal(ly)?|hard|without rest)\b/.test(t)
    ? 1.25
    : /\b(gently|lightly|leisurely|casually)\b/.test(t)
      ? 0.7
      : 1;
  return { length, effort };
}

/** Pays one training session once the message has been sent and answered. The skill trained gains
 *  most; other skills the session named, and those it works on the side, gain less; how long and
 *  hard it was scales the gain and the Stamina it costs. Every op builds on the one before it. */
export async function voyageApplyTraining(
  sheet: Extract<GameCharacterSheetRuleset, { status: "ok" }>,
  skillId: string,
  label: string,
  text = "",
): Promise<{ ok: boolean; message: string }> {
  const { definition, envelope, items } = sheet;
  const build = envelope?.build;
  if (!build || sheet.readOnly) return { ok: false, message: "This sheet cannot change." };
  const tiers = definition.resolution.proficiencyTiers;
  const skills = definition.sheet.skills ?? [];
  const resolved = readRulesetLive(definition, build, sheet.live, items);
  const evaluated = evaluateRulesetSheet(definition, build, items ? { ...resolved, items } : resolved);
  {
    // P3-22: a full bar takes no more practice; the session would be wasted Stamina.
    const mainTier = tiers.findIndex((t) => t.id === (evaluated.skillTiers[skillId] ?? tiers[0]!.id));
    if (mainTier > 0 && mainTier < tiers.length - 1 && (resolved.progress?.[skillId] ?? 0) >= 99)
      return { ok: false, message: `${label} is full: break through to the next rank first (Skills tab).` };
  }
  const { length, effort } = sessionScale(text);
  const stamina = resolved.pools.find((p) => p.key === "stamina");
  const wanted = Math.round(VOYAGE_TRAIN_COST * length * effort);
  if (stamina && stamina.value < Math.min(VOYAGE_TRAIN_COST, wanted))
    return { ok: false, message: `Not enough Stamina to train (${VOYAGE_TRAIN_COST} needed).` };
  // A body that runs out of Stamina stops early: the session counts for what it could pay.
  const paid = stamina ? Math.min(stamina.value, wanted) : wanted;
  const scale = length * effort * (wanted > 0 ? paid / wanted : 1);

  // Weights: the skill trained 1; any other skill the words name 0.6; what the sessions work on the side.
  const plain = text.replace(/\[[^\]]*\]/g, " ");
  const weights = new Map<string, number>([[skillId, 1]]);
  for (const skill of skills) {
    if (skill.id === skillId) continue;
    const named =
      new RegExp(`\\b${skill.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(plain) ||
      (SKILL_WORDS[skill.id]?.test(plain) ?? false);
    if (named) weights.set(skill.id, 0.6);
  }
  for (const [main, weight] of [...weights]) {
    for (const [side, share] of Object.entries(TRAINING_SIDE[main] ?? {})) {
      if (!skills.some((k) => k.id === side)) continue;
      weights.set(side, Math.max(weights.get(side) ?? 0, weight * share));
    }
  }
  const aligned = alignedSkillsOf(definition, envelope);
  const affinity = resolved.tracks.find((t) => t.id === "path_affinity")?.value ?? 0;
  const ops: RulesetSheetOp[] = [];
  if (stamina && paid > 0) ops.push({ op: "spend", pool: "stamina", amount: paid });
  const raised: Record<string, string> = {};
  const parts: string[] = [];
  for (const [id, weight] of weights) {
    const tier = evaluated.skillTiers[id] ?? tiers[0]!.id;
    const tierIndex = tiers.findIndex((t) => t.id === tier);
    const per = Math.max(3, 8 + (aligned.has(id) ? 6 : 0) + Math.max(0, affinity) - tierIndex * 2);
    const gain = Math.round(per * weight * scale);
    if (gain < 1) continue;
    const name0 = skills.find((k) => k.id === id)?.label ?? id;
    // Marinara keeps no practice on an untrained skill: a real session of it (trained or named,
    // not just worked on the side) opens it at the first rank instead.
    if (tierIndex === 0) {
      if (weight >= 0.6 && gain >= 6 && tiers.length > 1) {
        raised[id] = tiers[1]!.id;
        parts.push(`${name0} learned (${tiers[1]!.label})`);
      }
      continue;
    }
    // P3-22: the bar stops at full (99) and waits for a rank breakthrough; nothing ranks up by itself.
    if (tierIndex >= tiers.length - 1) continue;
    const before = resolved.progress?.[id] ?? 0;
    const name = skills.find((k) => k.id === id)?.label ?? id;
    if (before >= 99) {
      if (id === skillId) parts.push(`${name} is ready to break through (no more practice until then)`);
      continue;
    }
    const next = Math.min(99, before + gain);
    ops.push({ op: "practice", skill: id, to: next });
    parts.push(next >= 99 ? `${name} +${next - before}%: full, ready to break through!` : `${name} +${next - before}%`);
  }
  let live = sheet.live;
  for (const op of ops) {
    const applied = applyRulesetSheetOp(definition, build, live, op, undefined, items);
    if (applied.ok) live = applied.live;
  }
  if (live && live !== sheet.live) sheet.onLiveChange(live);
  if (Object.keys(raised).length > 0) {
    const owned = (build as { skills?: Record<string, string> }).skills;
    await sheet.onEnvelopeSave({ ...envelope!, build: { ...build, skills: { ...owned, ...raised } } });
  }
  if (parts.length === 0) return { ok: false, message: `${label}: too little time to learn anything.` };
  return { ok: true, message: `Training: ${parts.join(", ")}${stamina ? ` (Stamina -${paid})` : ""}` };
}

function skillDescription(definition: RulesetDefinition, skillId: string): string | undefined {
  return catalogEntries(definition, "skill_guide").find((e) => e.id === skillId.replace(/_/g, "-"))?.summary;
}

function SkillsTab({ ctx }: { ctx: PanelContext }) {
  const [busySkill, setBusySkill] = useState<string | null>(null);
  const { ruleset, evaluated, resolved } = ctx;
  const definition = ruleset.definition;
  const tiers = definition.resolution.proficiencyTiers;
  const [query, setQuery] = useState("");
  const aligned = useMemo(() => alignedSkills(ctx), [ctx]);
  const stamina = resolved.pools.find((p) => p.key === "stamina");

  // Training is paid once the message is sent and the Game Master answers it (GameSurface), so a
  // click alone gives nothing and cannot be repeated for free.
  const train = (skillId: string, label: string) => {
    const rest = ctx.cooldowns?.[`train:${skillId}`] ?? 0;
    if (rest > 0) {
      toast.error(`${label} needs ${rest} more turn${rest === 1 ? "" : "s"} before it can be trained again.`);
      return;
    }
    if (stamina && stamina.value < VOYAGE_TRAIN_COST) {
      toast.error(`Not enough Stamina to train (${VOYAGE_TRAIN_COST} needed).`);
      return;
    }
    ctx.onAction?.(`I spend a while training my ${label}.`, { skill: skillId, skillLabel: label, train: true });
  };

  const groups = definition.sheet.abilities.map((ability) => ({
    ability,
    skills: (definition.sheet.skills ?? []).filter(
      (skill) => skill.ability === ability.id && (!query.trim() || skill.label.toLowerCase().includes(query.trim().toLowerCase())),
    ),
  }));

  return (
    <div>
      <SearchBox value={query} onChange={setQuery} placeholder="Search skills" />
      <p className="mt-3 text-[0.78rem] leading-relaxed text-white/50">
        Use puts the skill into your next action and rolls it. Train spends Stamina for practice; skills your path leans on and a
        higher path affinity train faster. A full bar opens a rank breakthrough: Adept is rolled at Normal, Expert at Hard, Master
        at Heroic, Grandmaster at Heaven-Defying; each failure makes the next try a rung easier but costs half the bar.
      </p>
      {groups
        .filter((group) => group.skills.length)
        .map(({ ability, skills }) => (
          <div key={ability.id}>
            <SectionTitle>{ABILITY_NAMES[ability.id] ?? ability.label}</SectionTitle>
            <div className="border-t border-white/[0.07]">
              {skills.map((skill) => {
                const tier = evaluated.skillTiers[skill.id] ?? tiers[0]!.id;
                const tierLabel = tiers.find((t) => t.id === tier)?.label ?? tier;
                const trained = tier !== tiers[0]!.id;
                const mod = evaluated.skillMods[skill.id] ?? 0;
                const practice = resolved.progress?.[skill.id] ?? 0;
                const tierIndex = tiers.findIndex((t) => t.id === tier);
                const ready = trained && practice >= 99 && tierIndex < tiers.length - 1;
                const nextTier = tiers[tierIndex + 1];
                const fails = ctx.skillBreakthrough?.fails[skill.id] ?? 0;
                return (
                  <Expandable
                    key={skill.id}
                    title={
                      <span className="flex items-center gap-2">
                        <span className={trained ? "text-white/90" : "text-white/55"}>{skill.label}</span>
                        {aligned.has(skill.id) && <Sparkles size={12} className="text-violet-300" />}
                      </span>
                    }
                    detail={
                      <span className="flex items-center gap-3">
                        <span className="w-32 shrink-0">
                          <Bar value={practice} max={99} color="#38bdf8" />
                        </span>
                        <span className={cn("tabular-nums", ready && "text-amber-300")}>
                          {ready ? "Ready to break through" : `${practice}% · ${RANK_STEP_LABEL}`}
                        </span>
                      </span>
                    }
                    right={
                      <span className="flex flex-col items-end">
                        <span className="text-[0.65rem] tracking-wide text-white/45 uppercase">{tierLabel}</span>
                        <span className="text-lg tabular-nums text-white">{signed(mod)}</span>
                      </span>
                    }
                  >
                    <p>{skillDescription(definition, skill.id) ?? `Checks with ${ABILITY_NAMES[ability.id] ?? ability.label}.`}</p>
                    <p className="mt-1.5 text-[0.78rem] text-white/50">
                      Check bonus {signed(mod)}: {ability.short ?? ability.label} {signed(evaluated.abilityMods[ability.id] ?? 0)}, rank{" "}
                      {tierLabel}
                      {mod - (evaluated.abilityMods[ability.id] ?? 0) !== 0
                        ? ` and the rest ${signed(mod - (evaluated.abilityMods[ability.id] ?? 0))}`
                        : ""}
                      .
                    </p>
                    {ready && (
                      <p className="mt-1.5 text-[0.78rem] text-amber-300/90">
                        The bar is full. Break through to {nextTier?.label}: the roll is harder at each rank
                        {fails > 0 ? `, and ${Math.min(3, fails)} earlier failure${fails === 1 ? "" : "s"} make${fails === 1 ? "s" : ""} it easier` : ""}.
                        A failure costs half the bar.
                      </p>
                    )}
                    <div className="mt-3 flex justify-end gap-2">
                      {ready && ctx.skillBreakthrough && (
                        <ActionButton
                          disabled={ruleset.readOnly || busySkill !== null}
                          onClick={() => {
                            setBusySkill(skill.id);
                            void Promise.resolve(ctx.skillBreakthrough!.onAttempt(skill.id)).finally(() => setBusySkill(null));
                          }}
                        >
                          {busySkill === skill.id ? "Rolling…" : "Break through"}
                        </ActionButton>
                      )}
                      <ActionButton tone="ghost" disabled={ruleset.readOnly || ready} onClick={() => void train(skill.id, skill.label)}>
                        <span className="flex items-center gap-1.5">
                          <Dumbbell size={13} /> Train
                        </span>
                      </ActionButton>
                      {ctx.onAction && (
                        <ActionButton
                          onClick={() => ctx.onAction!(`Use ${skill.label} to `, { skill: skill.id, skillLabel: skill.label })}
                        >
                          Use
                        </ActionButton>
                      )}
                    </div>
                  </Expandable>
                );
              })}
            </div>
          </div>
        ))}
    </div>
  );
}

// ── Traits ──

const TRAIT_GROUPS: Array<{ prefix: string; label: string }> = [
  { prefix: "origins/", label: "Origin" },
  { prefix: "roots/", label: "Spirit root" },
  { prefix: "paths/", label: "Path" },
  { prefix: "fates/", label: "Fate" },
];

function TraitsTab({ ctx }: { ctx: PanelContext }) {
  const definition = ctx.ruleset.definition;
  const rows = rowsOf(ctx.ruleset.envelope, "traits");
  const grouped = TRAIT_GROUPS.map((group) => ({
    ...group,
    rows: rows.filter((row) => typeof row._catalog === "string" && row._catalog.startsWith(group.prefix)),
  }));
  const other = rows.filter((row) => !TRAIT_GROUPS.some((g) => typeof row._catalog === "string" && row._catalog.startsWith(g.prefix)));
  const card = ctx.card.gameCard;

  const renderRow = (row: Row, index: number) => {
    const entry = catalogEntry(definition, row._catalog);
    const chips = rulesetGrantChips(definition, entry);
    return (
      <Expandable
        key={`${String(row.name)}-${index}`}
        defaultOpen
        title={String(row.name ?? "")}
        detail={
          chips.length ? (
            <span className="flex flex-wrap gap-1.5">
              {chips.map((c) => (
                <Chip key={c.text} tone={c.tone}>
                  {c.text}
                </Chip>
              ))}
            </span>
          ) : undefined
        }
      >
        {entry?.summary && <p>{entry.summary}</p>}
        {(() => {
          // The row's notes start with what the chips already say; only the words after them are new.
          const extra =
            typeof row.notes === "string"
              ? row.notes
                  .split(" · ")
                  .filter((part) => !/^([+-]\d|Trained:)/.test(part.trim()))
                  .join(" · ")
              : "";
          return extra && extra !== entry?.summary ? <p className="mt-1 text-[0.8rem] text-white/55">{extra}</p> : null;
        })()}
      </Expandable>
    );
  };

  return (
    <div>
      {grouped
        .filter((g) => g.rows.length)
        .map((group) => (
          <div key={group.prefix}>
            <SectionTitle>{group.label}</SectionTitle>
            <div className="border-t border-white/[0.07]">{group.rows.map(renderRow)}</div>
          </div>
        ))}
      {other.length > 0 && (
        <>
          <SectionTitle>Other traits</SectionTitle>
          <div className="border-t border-white/[0.07]">{other.map(renderRow)}</div>
        </>
      )}
      {!rows.length && <p className="py-6 text-center text-sm text-white/40">No traits yet. Build the character from the full sheet.</p>}
      {card && (card.strengths.length > 0 || card.weaknesses.length > 0) && (
        <>
          <SectionTitle>Story</SectionTitle>
          <div className="space-y-1.5 text-sm">
            {card.strengths.map((s) => (
              <div key={`s-${s}`} className="text-emerald-200/85">
                + {s}
              </div>
            ))}
            {card.weaknesses.map((w) => (
              <div key={`w-${w}`} className="text-rose-200/85">
                − {w}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ── Abilities ──

function techniqueOf(row: Row) {
  return {
    name: String(row.name ?? ""),
    notes: typeof row.notes === "string" ? row.notes : "",
    skill: typeof row.skill === "string" ? row.skill : "qi_control",
    qi: Number(row.qi ?? 0),
    stamina: Number(row.stamina ?? 0),
    realm: Number(row.realm ?? 0),
    tier: typeof row.tier === "string" ? row.tier : "mortal",
    ...voyageTechniqueStats(row),
    style: typeof row.style === "string" ? row.style : "",
    row,
  };
}

function AbilitiesTab({ ctx }: { ctx: PanelContext }) {
  const { ruleset, resolved, evaluated } = ctx;
  const definition = ruleset.definition;
  // P3-23: a learned technique is shown and used at its mastery; a found one at Novice.
  const withMastery = (t: ReturnType<typeof techniqueOf>, learnedOne: boolean) => {
    const mastery = learnedOne ? voyageMasteryOf(ctx.techMastery?.map, t.name) : { tier: "novice", xp: 0 };
    const eff = voyageTechniqueAtMastery(t, mastery.tier);
    return { ...t, power: eff.power, might: eff.might, rest: eff.rest, qi: eff.qi, stamina: eff.stamina, mastery, perks: eff.perks, cap: eff.cap };
  };
  const learned = rowsOf(ruleset.envelope, "techniques").map((row) => withMastery(techniqueOf(row), true));
  const learnedNames = new Set(learned.map((t) => t.name.toLowerCase()));
  const locked = rowsOf(ruleset.envelope, "discovered")
    .map((row) => withMastery(techniqueOf(row), false))
    .filter((t) => !learnedNames.has(t.name.toLowerCase()));
  const [busyTech, setBusyTech] = useState<string | null>(null);
  const realmIndex = evaluated.derived.realm_index ?? 0;
  const realmField = definition.sheet.fields?.find((f) => f.id === "realm") as
    | { values?: string[]; valueLabels?: Record<string, string> }
    | undefined;
  const realmName = (index: number) => {
    const id = realmField?.values?.[index];
    return id ? (realmField?.valueLabels?.[id] ?? id) : `Realm ${index}`;
  };
  const pool = (key: string) => resolved.pools.find((p) => p.key === key);
  const skillLabel = (id: string) => definition.sheet.skills?.find((s) => s.id === id)?.label ?? id;
  const [query, setQuery] = useState("");
  const match = (t: { name: string }) => !query.trim() || t.name.toLowerCase().includes(query.trim().toLowerCase());

  const use = (t: (typeof learned)[number]) => {
    const qi = pool("qi");
    const stamina = pool("stamina");
    if (realmIndex < t.realm) {
      toast.error(`${t.name} needs ${realmName(t.realm)}.`);
      return;
    }
    const needs = voyageTechniqueNeeds(t.row, evaluated.skillTiers, definition.resolution.proficiencyTiers);
    if (!needs.ok) {
      toast.error(`${t.name} needs ${needs.text} ${skillLabel(t.skill)}.`);
      return;
    }
    const resting = ctx.cooldowns?.[t.name.toLowerCase()] ?? 0;
    if (resting > 0) {
      toast.error(`${t.name} is still recovering (${resting} more turn${resting === 1 ? "" : "s"}).`);
      return;
    }
    if ((qi && qi.value < t.qi) || (stamina && stamina.value < t.stamina)) {
      toast.error(`Not enough Qi or Stamina for ${t.name} (${t.qi} Qi, ${t.stamina} Stamina).`);
      return;
    }
    // The cost is paid when the action is sent, with its check.
    ctx.onAction?.(`Use ${t.name} to `, { skill: t.skill, skillLabel: skillLabel(t.skill), source: t.name, bonus: t.power, might: t.might, restTurns: t.rest });
  };

  const learn = async (t: (typeof learned)[number]) => {
    if (realmIndex < t.realm) return;
    const needs = voyageTechniqueNeeds(t.row, evaluated.skillTiers, definition.resolution.proficiencyTiers);
    if (!needs.ok) {
      toast.error(`${t.name} needs ${needs.text} ${skillLabel(t.skill)} before it can be learned.`);
      return;
    }
    const envelope = ruleset.envelope!;
    const lists = ((envelope.build as { lists?: Record<string, Row[]> }).lists ?? {}) as Record<string, Row[]>;
    const discovered = rowsOf(envelope, "discovered");
    const row = discovered.find((r) => String(r.name ?? "").toLowerCase() === t.name.toLowerCase());
    if (!row) return;
    await ruleset.onEnvelopeSave({
      ...envelope,
      build: {
        ...envelope.build,
        lists: { ...lists, techniques: [...rowsOf(envelope, "techniques"), row], discovered: discovered.filter((r) => r !== row) },
      },
    });
    toast.success(`You learned ${t.name}.`);
  };

  const card = (t: (typeof learned)[number], isLocked = false) => {
    const needs = voyageTechniqueNeeds(t.row, evaluated.skillTiers, definition.resolution.proficiencyTiers);
    const realmOk = realmIndex >= t.realm && needs.ok;
    const mod = evaluated.skillMods[t.skill] ?? 0;
    const rungs = voyageTechniqueRungs(t.power);
    return (
      <Expandable
        key={`${isLocked ? "l" : "k"}-${t.name}`}
        accent={TIER_COLORS[t.tier]}
        title={
          <span className="flex items-center gap-2">
            {isLocked && <Lock size={13} className="text-white/45" />}
            <span className={isLocked ? "text-white/60" : undefined}>{t.name}</span>
            {!isLocked && (
              <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[0.65rem] tracking-wide text-white/60 uppercase">
                {VOYAGE_MASTERY_LABELS[t.mastery.tier] ?? t.mastery.tier}
              </span>
            )}
          </span>
        }
        detail={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {skillLabel(t.skill)} (<span className="text-emerald-300">{signed(mod)}</span>
              {rungs > 0 ? <span className="text-emerald-300">, {rungs} easier</span> : null})
            </span>
            {t.might > 0 && <span className="text-rose-300">Might {t.might}</span>}
            <span className="text-sky-300">{t.qi} Qi</span>
            <span className="text-amber-300">{t.stamina} Stamina</span>
            <span style={{ color: TIER_COLORS[t.tier] }} className="capitalize">
              {t.tier}
            </span>
          </span>
        }
      >
        {t.notes && <p>{t.notes}</p>}
        <p className={cn("mt-1.5 text-[0.78rem]", realmOk ? "text-white/50" : "text-rose-300")}>
          Requires {realmName(t.realm)}
          {needs.text ? ` and ${needs.text} ${skillLabel(t.skill)}` : ""}
          {realmIndex < t.realm ? ` (you are ${realmName(realmIndex)})` : ""}
          {!needs.ok ? ` (your ${skillLabel(t.skill)} is ${definition.resolution.proficiencyTiers.find((tier) => tier.id === evaluated.skillTiers[t.skill])?.label ?? "untrained"})` : ""}.
          {t.style === "method" && Number(t.row.speed) > 0
            ? ` Cultivation x${Number(t.row.speed) / 100} before mastery.`
            : ` Power ${t.power}: ${rungs > 0 ? `the check is ${rungs} rung${rungs === 1 ? "" : "s"} easier` : "no easier check"}.`}
          {t.might > 0 ? ` Might ${t.might}: hits ${Math.round(t.might * 10)}% harder.` : ""}
          {t.rest > 0 ? ` Rests ${t.rest} turn${t.rest === 1 ? "" : "s"} after use.` : " No cooldown."}
          {(ctx.cooldowns?.[t.name.toLowerCase()] ?? 0) > 0 && (
            <span className="text-amber-300"> Recovering: {ctx.cooldowns?.[t.name.toLowerCase()]} turn(s).</span>
          )}
        </p>
        {(() => {
          const atCap = voyageMasteryIndex(t.mastery.tier) >= voyageMasteryIndex(t.cap);
          const ready = !isLocked && !atCap && t.mastery.xp >= 99;
          return (
            <div className="mt-2.5 rounded-xl bg-white/[0.04] p-2.5">
              <div className="flex items-center justify-between text-[0.75rem] text-white/60">
                <span>
                  Mastery: {isLocked ? "Novice once learned" : VOYAGE_MASTERY_LABELS[t.mastery.tier]} · this {t.tier} art can reach{" "}
                  {VOYAGE_MASTERY_LABELS[t.cap]}
                </span>
                {!isLocked && (
                  <span className={ready ? "text-amber-300" : undefined}>
                    {atCap ? "Fully mastered" : ready ? "Ready to break through" : `${t.mastery.xp}%`}
                  </span>
                )}
              </div>
              {!isLocked && !atCap && (
                <div className="mt-1.5 flex">
                  <Bar value={t.mastery.xp} max={99} color="#f472b6" />
                </div>
              )}
              <ul className="mt-2 space-y-0.5 text-[0.75rem]">
                {t.perks.map((perk) => (
                  <li key={perk.rank} className={perk.on ? "text-emerald-300" : "text-white/40"}>
                    {perk.on ? "✓" : "○"} {VOYAGE_MASTERY_LABELS[perk.rank]}: {perk.text}
                  </li>
                ))}
              </ul>
              {ready && ctx.techMastery && (
                <div className="mt-2 flex justify-end">
                  <ActionButton
                    disabled={ruleset.readOnly || busyTech !== null}
                    onClick={() => {
                      setBusyTech(t.name);
                      void Promise.resolve(ctx.techMastery!.onBreakthrough(t.name)).finally(() => setBusyTech(null));
                    }}
                  >
                    {busyTech === t.name ? "Rolling…" : `Break through to ${VOYAGE_MASTERY_LABELS[["untrained", "novice", "adept", "expert", "master", "grandmaster"][voyageMasteryIndex(t.mastery.tier) + 1] ?? ""] ?? "next"}`}
                  </ActionButton>
                </div>
              )}
            </div>
          );
        })()}
        <div className="mt-3 flex justify-end">
          {isLocked ? (
            <ActionButton disabled={!realmOk || ruleset.readOnly} onClick={() => void learn(t)}>
              {realmOk ? "Learn" : "Locked"}
            </ActionButton>
          ) : (
            <ActionButton disabled={!realmOk || ruleset.readOnly} onClick={() => use(t)}>
              <span className="flex items-center gap-1.5">
                <Swords size={13} /> Use
              </span>
            </ActionButton>
          )}
        </div>
      </Expandable>
    );
  };

  return (
    <div>
      <SearchBox value={query} onChange={setQuery} placeholder="Search abilities" />
      <SectionTitle>Learned</SectionTitle>
      <div className="border-t border-white/[0.07]">
        {learned.filter(match).map((t) => card(t))}
        {!learned.length && <p className="py-4 text-sm text-white/40">No techniques yet.</p>}
      </div>
      {(() => {
        // P4-5: the equipped weapon's art, used like a technique; it rests long.
        const weapon = voyageEquippedWeapon(ctx.stacks);
        const art = weapon?.soul.art;
        if (!weapon || !art) return null;
        const resting = ctx.cooldowns?.[art.name.toLowerCase()] ?? 0;
        return (
          <>
            <SectionTitle>Weapon art</SectionTitle>
            <div className="border-t border-white/[0.07]">
              <Expandable
                accent="#f472b6"
                title={<span>{art.name}</span>}
                detail={
                  <span className="flex flex-wrap items-center gap-x-2">
                    <span>{weapon.name}</span>
                    <span className="text-rose-300">Might {art.might}</span>
                    <span>{art.damageType}</span>
                    <span>{resting > 0 ? `recovering ${resting}` : `rests ${art.rest} turns`}</span>
                  </span>
                }
              >
                <p>{art.text}</p>
                <p className="mt-1.5 text-[0.78rem] text-white/50">
                  Rolled with {skillLabel(art.skill)}; Power {art.power} ({Math.floor(art.power / 3)} rung easier). Changes with the weapon you
                  hold.
                </p>
                <div className="mt-3 flex justify-end">
                  <ActionButton
                    disabled={resting > 0 || ruleset.readOnly}
                    onClick={() =>
                      ctx.onAction?.(`Use ${art.name} to `, {
                        skill: art.skill,
                        skillLabel: skillLabel(art.skill),
                        source: art.name,
                        bonus: art.power,
                        might: art.might,
                        restTurns: art.rest,
                        damageType: art.damageType,
                        weaponArt: true,
                      })
                    }
                  >
                    <span className="flex items-center gap-1.5">
                      <Swords size={13} /> Use
                    </span>
                  </ActionButton>
                </div>
              </Expandable>
            </div>
          </>
        );
      })()}
      <SectionTitle>Locked</SectionTitle>
      <p className="mb-2 text-[0.78rem] text-white/50">
        Techniques you have found: manuals, masters, inheritances. Learn one once your realm is high enough.
      </p>
      <div className="border-t border-white/[0.07]">
        {locked.filter(match).map((t) => card(t, true))}
        {!locked.length && <p className="py-4 text-sm text-white/40">Nothing discovered yet.</p>}
      </div>
    </div>
  );
}
