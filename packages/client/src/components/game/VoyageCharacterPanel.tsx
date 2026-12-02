// ──────────────────────────────────────────────
// Game: Voyage-style Character panel (fork: voyage-ui)
// A left-side panel with five tabs like Voyage's: Stats (portrait, level/XP, resources, attributes,
// background), Inventory (search, category chips, grouped items, inventory/equipped toggle), Skills
// (class skills with class-level XP and the ones still to unlock), Traits (class, strengths, flaws,
// the card's extra fields) and Abilities (the active skills you can call by name).
// It only reads what the game already keeps: the party card, its Marinara progression and the bag.
// The full editable sheet stays one click away ("Edit sheet").
// ──────────────────────────────────────────────
import { useMemo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, Pencil, Search, Sparkles } from "lucide-react";
import {
  MARINARA_ARCHETYPES,
  MARINARA_XP_PER_LEVEL,
  gameInventoryStackLabel,
  marinaraClass,
  marinaraItemName,
  marinaraPartyFighter,
  marinaraSkillById,
  marinaraTierForLevel,
  marinaraWornEquipment,
  type GameInventoryStack,
  type MarinaraArchetype,
  type MarinaraCardProgression,
  type MarinaraFighter,
  type MarinaraItemPlace,
  type MarinaraSkillDef,
} from "@marinara-engine/shared";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import type { CharacterSheetCard } from "./GameCharacterSheet";

type Tab = "stats" | "inventory" | "skills" | "traits" | "abilities";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "stats", label: "Stats" },
  { id: "inventory", label: "Inventory" },
  { id: "skills", label: "Skills" },
  { id: "traits", label: "Traits" },
  { id: "abilities", label: "Abilities" },
];

const STAT_LABELS: Record<string, string> = {
  strength: "Strength",
  magic: "Magic",
  skill: "Skill",
  speed: "Speed",
  defense: "Defense",
  resistance: "Resistance",
  luck: "Luck",
};

const HP_NAME = /^(hp|health|health points|hit points|vitality)$/i;

// ── Item categories (read from the item's name; the bag keeps no category of its own) ──

const ITEM_CATEGORIES: Array<{ id: string; label: string; match: RegExp }> = [
  {
    id: "weapons",
    label: "Weapons",
    match:
      /sword|blade|dagger|saber|sabre|spear|bow|staff|axe|mace|knife|katana|whip|glaive|halberd|rifle|pistol|gun|hammer|club|needle|fan\b/i,
  },
  {
    id: "armor",
    label: "Armor",
    match: /armou?r|robe|leather|jerkin|mail|helm|shield|boots|gloves|gauntlet|cloak|vest|bracer|garb|tunic/i,
  },
  {
    id: "consumables",
    label: "Consumables",
    match: /potion|pill|elixir|tonic|herb|food|ration|salve|bandage|draught|brew|tea|bun|meat|fruit|scroll/i,
  },
  { id: "currency", label: "Currency", match: /coin|gold|silver|copper|\bmon\b|yen|spirit stone|money|credit|tael/i },
  {
    id: "relics",
    label: "Relics",
    match: /relic|amulet|ring|talisman|charm|jade|sliver|shard|crystal|artifact|artefact|pendant|seal|core/i,
  },
  {
    id: "tools",
    label: "Tools",
    match: /journal|map|rope|torch|kit|key|book|manual|lantern|tool|compass|token|letter/i,
  },
];

function itemCategory(name: string): { id: string; label: string } {
  return ITEM_CATEGORIES.find((cat) => cat.match.test(name)) ?? { id: "other", label: "Other" };
}

// ── Small pieces ──

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h3 className="mt-6 mb-2 text-[0.8rem] font-semibold tracking-[0.08em] text-white/70 uppercase">{children}</h3>
  );
}

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{ width: `${pct}%`, background: color }}
      />
    </div>
  );
}

function Row({
  title,
  detail,
  accent,
  children,
  right,
}: {
  title: ReactNode;
  detail?: ReactNode;
  accent?: string;
  children?: ReactNode;
  right?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const expandable = !!children;
  return (
    <div className="border-b border-white/[0.07]">
      <button
        type="button"
        onClick={() => expandable && setOpen((o) => !o)}
        className={cn(
          "flex w-full items-center gap-3 py-3 pr-1 text-left",
          accent ? "border-l-2 pl-3" : "pl-0",
          expandable && "hover:bg-white/[0.03]",
        )}
        style={accent ? { borderLeftColor: accent } : undefined}
        aria-expanded={expandable ? open : undefined}
      >
        <div className="min-w-0 flex-1">
          <div className="truncate text-[0.95rem] font-medium text-white/90">{title}</div>
          {detail && <div className="mt-0.5 text-[0.8rem] text-white/55">{detail}</div>}
        </div>
        {right}
        {expandable && (
          <ChevronDown size={15} className={cn("shrink-0 text-white/40 transition-transform", open && "rotate-180")} />
        )}
      </button>
      {open && children && (
        <div className="pb-3 text-[0.85rem] leading-relaxed whitespace-pre-line text-white/75">{children}</div>
      )}
    </div>
  );
}

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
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

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-white/40">{children}</p>;
}

// ── Panel ──

export interface VoyageCharacterSetup {
  description: string;
  role: string;
  primary: MarinaraArchetype;
}

export interface VoyageCharacterPanelProps {
  card: CharacterSheetCard;
  progression?: MarinaraCardProgression;
  /** This character's stacks from the game bag. */
  items: GameInventoryStack[];
  /** The game's item names (wuxia, fantasy, ...), for the gear the class kit gives. */
  itemPlace?: MarinaraItemPlace;
  onEditSheet?: () => void;
  /** Makes the card and its MRPG class for a character who has neither yet. */
  onSetup?: (setup: VoyageCharacterSetup) => Promise<void>;
}

/** What the character fights with: the class body plus gear and passives, as the fight bars show it. */
function useFighter(card: CharacterSheetCard, progression?: MarinaraCardProgression): MarinaraFighter | undefined {
  return useMemo(() => {
    if (!progression) return undefined;
    try {
      return marinaraPartyFighter(card.title, card.title, progression);
    } catch {
      return undefined;
    }
  }, [card.title, progression]);
}

export function VoyageCharacterPanel({
  card,
  progression,
  items,
  itemPlace,
  onEditSheet,
  onSetup,
}: VoyageCharacterPanelProps) {
  const [tab, setTab] = useState<Tab>("stats");
  const needsSetup = !progression && !card.gameCard && !!onSetup;
  return (
    <div className="flex min-h-0 flex-col">
      <nav className="sticky top-0 z-10 -mx-3 -mt-3 mb-3 flex justify-center gap-5 border-b border-white/10 bg-zinc-950/95 px-3 pt-2 backdrop-blur">
        {TABS.map((t) => (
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
      {tab === "stats" && (
        <>
          <StatsTab card={card} progression={progression} onEditSheet={onEditSheet} />
          {needsSetup && <SetupCard card={card} onSetup={onSetup!} />}
        </>
      )}
      {tab !== "stats" && needsSetup && (
        <button
          type="button"
          onClick={() => setTab("stats")}
          className="mb-3 w-full rounded-xl border border-amber-300/30 bg-amber-400/10 px-4 py-3 text-left text-sm text-amber-100 hover:bg-amber-400/15"
        >
          This character has no class yet. Set one up in Stats to fill skills, traits and abilities.
        </button>
      )}
      {tab === "inventory" && (
        <InventoryTab items={items} fallback={card.inventory} progression={progression} itemPlace={itemPlace} />
      )}
      {tab === "skills" && <SkillsTab card={card} progression={progression} />}
      {tab === "traits" && <TraitsTab card={card} progression={progression} />}
      {tab === "abilities" && <AbilitiesTab card={card} progression={progression} />}
    </div>
  );
}

// ── Stats ──

function StatsTab({
  card,
  progression,
  onEditSheet,
}: {
  card: CharacterSheetCard;
  progression?: MarinaraCardProgression;
  onEditSheet?: () => void;
}) {
  const classDef = progression ? marinaraClass(progression.activeClass) : undefined;
  const subtitle = [classDef?.label, card.gameCard?.class, card.subtitle]
    .filter((part, index, parts): part is string => !!part && parts.indexOf(part) === index)
    .join(" · ");
  const level = progression?.level ?? card.level ?? 1;
  const xp = progression ? progression.xp % MARINARA_XP_PER_LEVEL : null;

  const fighter = useFighter(card, progression);
  const resources = useMemo(() => {
    const list: Array<{ name: string; value: number; max: number; color: string }> = [];
    const hp = card.gameCard?.rpgStats?.hp;
    if (hp && hp.max > 0) list.push({ name: "Health", value: hp.value, max: hp.max, color: "#22c55e" });
    else if (fighter) list.push({ name: "Health", value: fighter.maxHp, max: fighter.maxHp, color: "#22c55e" });
    if (fighter && fighter.maxStamina > 0)
      list.push({ name: "Stamina", value: fighter.maxStamina, max: fighter.maxStamina, color: "#f59e0b" });
    if (fighter && fighter.maxMp > 0)
      list.push({ name: "Qi", value: fighter.maxMp, max: fighter.maxMp, color: "#3b82f6" });
    for (const pool of card.gameCard?.rpgStats?.pools ?? []) {
      if (HP_NAME.test(pool.name.trim()) && list.length) continue;
      list.push({ name: pool.name, value: pool.value, max: pool.max, color: pool.color || "#3b82f6" });
    }
    for (const stat of card.stats ?? []) {
      if (typeof stat.max !== "number" || stat.max <= 0) continue;
      if (list.some((r) => r.name.toLowerCase() === stat.name.toLowerCase())) continue;
      if (HP_NAME.test(stat.name.trim()) && list.some((r) => r.name === "Health")) continue;
      const color = stat.color || (HP_NAME.test(stat.name.trim()) ? "#22c55e" : "#3b82f6");
      list.push({ name: stat.name, value: stat.value, max: stat.max, color });
    }
    return list;
  }, [card, fighter]);

  const attributes = useMemo(() => {
    if (progression) {
      return Object.entries(fighter?.stats ?? progression.stats)
        .filter(([key]) => key !== "hp")
        .map(([key, value]) => ({ name: STAT_LABELS[key] ?? key, value: Math.round(value) }));
    }
    const fromCard = card.gameCard?.rpgStats?.attributes ?? [];
    if (fromCard.length) return fromCard;
    return (card.stats ?? []).filter((s) => typeof s.max !== "number").map((s) => ({ name: s.name, value: s.value }));
  }, [card, progression, fighter]);

  const background = [card.gameCard?.shortDescription, card.status].filter(Boolean).join("\n\n");

  return (
    <div>
      <div className="relative -mx-3 overflow-hidden rounded-xl">
        {card.avatarUrl ? (
          <img
            src={card.avatarUrl}
            alt=""
            className="aspect-[4/3] w-full object-cover"
            style={getAvatarCropStyle(card.avatarCrop ?? null)}
          />
        ) : (
          <div className="flex aspect-[4/3] w-full items-center justify-center bg-gradient-to-br from-indigo-950 via-zinc-900 to-black text-7xl font-bold text-white/25">
            {card.title.charAt(0).toUpperCase()}
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/70 to-transparent px-5 pt-16 pb-4">
          <div className="font-serif text-3xl font-semibold text-white">{card.title}</div>
          {subtitle && (
            <div className="mt-1 text-[0.72rem] font-semibold tracking-[0.14em] text-white/70 uppercase">
              {subtitle}
            </div>
          )}
        </div>
        {onEditSheet && (
          <button
            type="button"
            onClick={onEditSheet}
            className="absolute top-3 right-3 flex items-center gap-1 rounded-full bg-black/60 px-3 py-1.5 text-xs text-white/85 backdrop-blur hover:bg-black/80"
          >
            <Pencil size={12} /> Edit sheet
          </button>
        )}
      </div>

      <div className="mt-4 flex items-center gap-3 text-sm">
        <span className="font-medium tracking-wide text-white/80 uppercase">Level {level}</span>
        <div className="h-px flex-1 bg-white/15" />
        {xp !== null && (
          <span className="tabular-nums text-white/70">
            {xp} / {MARINARA_XP_PER_LEVEL} XP
          </span>
        )}
      </div>
      {xp !== null && (
        <div className="mt-2 flex">
          <Bar value={xp} max={MARINARA_XP_PER_LEVEL} color="#38bdf8" />
        </div>
      )}

      {resources.length > 0 && (
        <>
          <SectionTitle>Resources</SectionTitle>
          {resources.map((r) => (
            <div key={r.name} className="flex items-center gap-4 border-t border-white/[0.07] py-3.5">
              <span className="w-24 shrink-0 text-[0.75rem] font-medium tracking-wide text-white/70 uppercase">
                {r.name}
              </span>
              <Bar value={r.value} max={r.max} color={r.color} />
              <span className="w-20 shrink-0 text-right text-lg tabular-nums text-white">
                {r.value} / {r.max}
              </span>
            </div>
          ))}
        </>
      )}

      {attributes.length > 0 && (
        <>
          <SectionTitle>Attributes</SectionTitle>
          <div className="grid grid-cols-2 border-t border-white/[0.07]">
            {attributes.map((a, index) => (
              <div
                key={a.name}
                className={cn(
                  "flex items-center justify-between border-b border-white/[0.07] py-3.5",
                  index % 2 === 0 ? "pr-4 border-r border-r-white/[0.07]" : "pl-4",
                )}
              >
                <span className="text-[0.75rem] font-medium tracking-wide text-white/70 uppercase">{a.name}</span>
                <span className="text-xl tabular-nums text-white">{a.value}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {background && (
        <>
          <SectionTitle>Background</SectionTitle>
          <p className="text-sm leading-relaxed whitespace-pre-line text-white/75">{background}</p>
        </>
      )}
    </div>
  );
}

// ── Inventory ──

function InventoryTab({
  items,
  fallback,
  progression,
  itemPlace,
}: {
  items: GameInventoryStack[];
  fallback?: Array<{ name: string; quantity?: number }>;
  progression?: MarinaraCardProgression;
  itemPlace?: MarinaraItemPlace;
}) {
  // The class kit they fight with: what they put on, or their tier's standard piece for an empty slot.
  const worn = useMemo(() => {
    if (!progression) return [];
    const archetype = marinaraClass(progression.activeClass)?.archetype ?? progression.primary;
    const equipment = marinaraWornEquipment(archetype, marinaraTierForLevel(progression.level), progression.equipment);
    const place = itemPlace ?? { setting: null };
    const name = (id: string) => marinaraItemName(id, place);
    return [
      ...(equipment.weapon ? [{ key: `w:${equipment.weapon}`, name: name(equipment.weapon), slot: "Weapon" }] : []),
      ...(equipment.armor ? [{ key: `a:${equipment.armor}`, name: name(equipment.armor), slot: "Armor" }] : []),
      ...(equipment.accessories ?? []).map((id, i) => ({ key: `x:${id}:${i}`, name: name(id), slot: "Accessory" })),
    ];
  }, [progression, itemPlace]);
  const [query, setQuery] = useState("");
  const [chip, setChip] = useState<string>("all");
  const [view, setView] = useState<"inventory" | "equipped">("inventory");

  const all = useMemo(
    () =>
      items.length
        ? items.map((stack) => ({
            key: stack.id,
            name: gameInventoryStackLabel(stack),
            quantity: stack.quantity,
            equipped: !!stack.equipped,
            bound: !!stack.bound,
            charges: stack.charges,
          }))
        : (fallback ?? []).map((item, index) => ({
            key: `${item.name}-${index}`,
            name: item.name,
            quantity: item.quantity ?? 1,
            equipped: false,
            bound: false,
            charges: undefined as number | undefined,
          })),
    [items, fallback],
  );

  const categories = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of all) {
      const cat = itemCategory(item.name);
      seen.set(cat.id, cat.label);
    }
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [all]);

  const shown = all.filter((item) => {
    if (view === "equipped" && !item.equipped) return false;
    if (chip === "equipped" && !item.equipped) return false;
    if (chip !== "all" && chip !== "equipped" && itemCategory(item.name).id !== chip) return false;
    return !query.trim() || item.name.toLowerCase().includes(query.trim().toLowerCase());
  });

  const groups = new Map<string, typeof shown>();
  for (const item of shown) {
    const label = itemCategory(item.name).label;
    groups.set(label, [...(groups.get(label) ?? []), item]);
  }

  return (
    <div className="flex min-h-full flex-col">
      <SearchBox value={query} onChange={setQuery} placeholder="Search Inventory" />
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {[["all", "All"], ["equipped", "Equipped"], ...categories].map(([id, label]) => (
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
        ))}
      </div>

      <div className="flex-1">
        {worn.length > 0 && (chip === "all" || chip === "equipped") && !query.trim() && (
          <div>
            <SectionTitle>Worn gear</SectionTitle>
            <div className="border-t border-white/[0.07]">
              {worn.map((piece) => (
                <Row
                  key={piece.key}
                  accent="#38bdf8"
                  title={<span className="text-sky-200">{piece.name}</span>}
                  detail={piece.slot}
                />
              ))}
            </div>
          </div>
        )}
        {shown.length === 0 && worn.length === 0 && (
          <Empty>
            {view === "equipped" || chip === "equipped"
              ? "Nothing equipped."
              : all.length
                ? "Nothing matches."
                : "The bag is empty."}
          </Empty>
        )}
        {[...groups.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([label, list]) => (
            <div key={label}>
              <SectionTitle>{label}</SectionTitle>
              <div className="border-t border-white/[0.07]">
                {list.map((item) => (
                  <Row
                    key={item.key}
                    accent={item.equipped ? "#38bdf8" : undefined}
                    title={
                      <span className={cn(item.equipped ? "text-emerald-300" : "text-white/85")}>
                        {item.name}
                        {item.quantity > 1 && <span className="ml-1 text-white/50">×{item.quantity}</span>}
                      </span>
                    }
                    detail={
                      [
                        item.equipped && "Equipped",
                        item.bound && "Bound",
                        item.charges !== undefined && `${item.charges} charges`,
                      ]
                        .filter(Boolean)
                        .join(" · ") || undefined
                    }
                  />
                ))}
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

export interface SkillView {
  skill: MarinaraSkillDef;
  className: string;
  learned: boolean;
}

export function marinaraSkills(progression: MarinaraCardProgression): SkillView[] {
  const list: SkillView[] = [];
  const seen = new Set<string>();
  const trained = Object.keys(progression.classLevels ?? {});
  const classIds = [progression.activeClass, ...trained.filter((id) => id !== progression.activeClass)];
  for (const id of classIds) {
    const def = marinaraClass(id);
    if (!def) continue;
    const classLevel = progression.classLevels?.[id] ?? (id === progression.activeClass ? 1 : 0);
    for (const skill of def.skills) {
      if (seen.has(skill.id)) continue;
      const learned = skill.learnedAt <= classLevel;
      // Other classes' skills count only when carried; the active class shows what is still to come.
      if (id !== progression.activeClass && !(learned && progression.carried?.includes(skill.id))) continue;
      seen.add(skill.id);
      list.push({ skill, className: def.label, learned });
    }
  }
  for (const id of progression.carried ?? []) {
    if (seen.has(id)) continue;
    const skill = marinaraSkillById(id);
    if (skill) list.push({ skill, className: "Carried", learned: true });
  }
  return list;
}

function SkillsTab({ card, progression }: { card: CharacterSheetCard; progression?: MarinaraCardProgression }) {
  const [query, setQuery] = useState("");
  const [showLocked, setShowLocked] = useState(false);
  const match = (text: string) => !query.trim() || text.toLowerCase().includes(query.trim().toLowerCase());

  if (!progression) {
    const abilities = (card.gameCard?.abilities ?? []).filter(match);
    return (
      <div>
        <SearchBox value={query} onChange={setQuery} placeholder="Search skills" />
        <SectionTitle>Trained skills</SectionTitle>
        <div className="border-t border-white/[0.07]">
          {abilities.length ? abilities.map((a) => <Row key={a} title={a} />) : <Empty>No skills yet.</Empty>}
        </div>
      </div>
    );
  }

  const classDef = marinaraClass(progression.activeClass);
  const classLevel = progression.classLevels?.[progression.activeClass] ?? 1;
  const classXp = progression.classXp?.[progression.activeClass] ?? 0;
  const skills = marinaraSkills(progression).filter((s) => match(s.skill.label) || match(s.skill.summary));
  const learned = skills.filter((s) => s.learned);
  const locked = skills.filter((s) => !s.learned).sort((a, b) => a.skill.learnedAt - b.skill.learnedAt);

  return (
    <div>
      <SearchBox value={query} onChange={setQuery} placeholder="Search skills" />
      {classDef && (
        <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="flex items-baseline justify-between">
            <span className="font-medium text-white">{classDef.label}</span>
            <span className="text-xs text-white/50">
              CLASS LEVEL <span className="text-base text-white">{classLevel}</span>
            </span>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <Bar value={classXp} max={MARINARA_XP_PER_LEVEL} color="#a78bfa" />
            <span className="text-xs tabular-nums text-white/60">
              {classXp} / {MARINARA_XP_PER_LEVEL} XP
            </span>
          </div>
          {classDef.role && <p className="mt-2 text-xs text-white/55">{classDef.role}</p>}
        </div>
      )}

      <SectionTitle>Trained skills</SectionTitle>
      <div className="border-t border-white/[0.07]">
        {learned.length === 0 && <Empty>No skills learned yet.</Empty>}
        {learned.map(({ skill, className }) => (
          <Row
            key={skill.id}
            title={skill.label}
            detail={[skill.kind === "active" ? "Active" : "Passive", className].join(" · ")}
            right={
              skill.cost ? (
                <span className="shrink-0 text-xs text-white/50">
                  {skill.cost} {skill.resource ?? ""}
                </span>
              ) : undefined
            }
          >
            {skill.summary}
            {skill.scales && `\n\nPrimary attribute: ${STAT_LABELS[skill.scales] ?? skill.scales}`}
          </Row>
        ))}
      </div>

      {locked.length > 0 && (
        <div className="mt-4 rounded-xl border border-white/10">
          <button
            type="button"
            onClick={() => setShowLocked((o) => !o)}
            className="flex w-full items-center justify-between px-4 py-3 text-left font-medium text-white/90"
          >
            Unlockable Abilities
            <ChevronDown size={15} className={cn("text-white/40 transition-transform", showLocked && "rotate-180")} />
          </button>
          {showLocked && (
            <div className="border-t border-white/[0.07] px-4">
              {locked.map(({ skill }) => (
                <Row
                  key={skill.id}
                  title={<span className="text-white/60">{skill.label}</span>}
                  detail={`Unlocks at class level ${skill.learnedAt}`}
                >
                  {skill.summary}
                </Row>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Traits ──

const EXTRA_LABELS: Record<string, string> = {
  voice: "Voice",
  personalStake: "Personal Stake",
  temptation: "Temptation",
  key: "Key",
};

function TraitsTab({ card, progression }: { card: CharacterSheetCard; progression?: MarinaraCardProgression }) {
  const [query, setQuery] = useState("");
  const match = (text: string) => !query.trim() || text.toLowerCase().includes(query.trim().toLowerCase());
  const gc = card.gameCard;
  const classDef = progression ? marinaraClass(progression.activeClass) : undefined;

  const sections: Array<{ title: string; rows: Array<{ title: string; detail?: string; body?: string }> }> = [];
  const combat: Array<{ title: string; detail?: string; body?: string }> = [];
  if (classDef) {
    combat.push({
      title: classDef.label,
      detail: classDef.leans.map((s) => STAT_LABELS[s] ?? s).join(" · "),
      body: classDef.role,
    });
  }
  if (gc?.class && gc.class !== classDef?.label) combat.push({ title: gc.class });
  if (combat.length) sections.push({ title: "Combat class", rows: combat });
  if (progression?.temperament) {
    sections.push({
      title: "Personality",
      rows: [{ title: progression.temperament.replace(/^\w/, (c) => c.toUpperCase()) }],
    });
  }
  if (gc?.strengths?.length) sections.push({ title: "Strengths", rows: gc.strengths.map((s) => ({ title: s })) });
  if (gc?.weaknesses?.length) sections.push({ title: "Fatal flaw", rows: gc.weaknesses.map((s) => ({ title: s })) });
  const extras = Object.entries(gc?.extra ?? {}).filter(([, value]) => !!value);
  if (extras.length) {
    sections.push({
      title: "Story",
      rows: extras.map(([key, value]) => ({
        title: EXTRA_LABELS[key] ?? key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^\w/, (c) => c.toUpperCase()),
        detail: value.length > 60 ? `${value.slice(0, 60)}…` : value,
        body: value.length > 60 ? value : undefined,
      })),
    });
  }
  if (card.mood) sections.push({ title: "Mood", rows: [{ title: card.mood }] });

  const filtered = sections
    .map((s) => ({ ...s, rows: s.rows.filter((r) => match(r.title) || match(r.detail ?? "") || match(r.body ?? "")) }))
    .filter((s) => s.rows.length);

  return (
    <div>
      <SearchBox value={query} onChange={setQuery} placeholder="Search traits" />
      {filtered.length === 0 && <Empty>No traits recorded yet.</Empty>}
      {filtered.map((section) => (
        <div key={section.title}>
          <SectionTitle>{section.title}</SectionTitle>
          <div className="border-t border-white/[0.07]">
            {section.rows.map((row) => (
              <Row key={row.title} title={row.title} detail={row.detail}>
                {row.body}
              </Row>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Abilities ──

function AbilitiesTab({ card, progression }: { card: CharacterSheetCard; progression?: MarinaraCardProgression }) {
  const [query, setQuery] = useState("");
  const match = (text: string) => !query.trim() || text.toLowerCase().includes(query.trim().toLowerCase());
  const actives = progression
    ? marinaraSkills(progression).filter((s) => s.learned && s.skill.kind === "active" && match(s.skill.label))
    : [];
  const plain = progression ? [] : (card.gameCard?.abilities ?? []).filter(match);

  return (
    <div>
      <SectionTitle>Combat abilities</SectionTitle>
      <p className="mb-3 text-sm text-white/60">
        Use an unlocked ability by name in an action. Each card shows what it costs and what it does.
      </p>
      <SearchBox value={query} onChange={setQuery} placeholder="Search abilities" />
      <SectionTitle>Unlocked abilities</SectionTitle>
      <div className="border-t border-white/[0.07]">
        {actives.length === 0 && plain.length === 0 && <Empty>No abilities unlocked yet.</Empty>}
        {actives.map(({ skill }) => (
          <Row
            key={skill.id}
            title={skill.label}
            detail={[
              skill.cost ? `${skill.cost} ${skill.resource ?? ""}`.trim() : "No cost",
              skill.damage && `${skill.damage} damage`,
            ]
              .filter(Boolean)
              .join(" · ")}
          >
            {skill.summary}
          </Row>
        ))}
        {plain.map((a) => (
          <Row key={a} title={a} right={<ChevronRight size={15} className="text-white/30" />} />
        ))}
      </div>
    </div>
  );
}

// ── Setup (a character with no card and no class) ──

/** How each MRPG tree reads in a cultivation story. */
const TREE_FLAVOR: Record<MarinaraArchetype, string> = {
  blade: "Sword cultivator: fast, hard-hitting blade arts.",
  guard: "Body refiner: iron skin, protects the party.",
  scout: "Shadow step: agile, strikes first, evades.",
  marksman: "Hidden weapons and bows: strikes from afar.",
  channeler: "Qi channeler: elemental spells, fire, frost, lightning.",
  hexer: "Demonic arts: curses, poison, weakening foes.",
  mender: "Alchemist healer: restores and purifies.",
  herald: "Talisman master: buffs allies, rallies the party.",
};

function SetupCard({
  card,
  onSetup,
}: {
  card: CharacterSheetCard;
  onSetup: (setup: VoyageCharacterSetup) => Promise<void>;
}) {
  const [primary, setPrimary] = useState<MarinaraArchetype>("blade");
  const [role, setRole] = useState("Outer Disciple");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-6 rounded-2xl border border-amber-300/25 bg-gradient-to-b from-amber-400/10 to-transparent p-4">
      <div className="flex items-center gap-2 font-semibold text-amber-100">
        <Sparkles size={16} /> Set up {card.title}
      </div>
      <p className="mt-1 text-xs text-white/60">
        Pick a cultivation path. It gives {card.title} a class with stats, skills, gear and levels that grow after every
        fight.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {MARINARA_ARCHETYPES.map((tree) => (
          <button
            key={tree}
            type="button"
            onClick={() => setPrimary(tree)}
            className={cn(
              "rounded-xl border p-2.5 text-left transition-colors",
              primary === tree ? "border-amber-300/70 bg-amber-300/10" : "border-white/10 hover:border-white/30",
            )}
          >
            <div className="text-sm font-medium text-white capitalize">{tree}</div>
            <div className="mt-0.5 text-[0.7rem] leading-snug text-white/55">{TREE_FLAVOR[tree]}</div>
          </button>
        ))}
      </div>
      <label className="mt-3 block text-xs text-white/60">
        Title / rank
        <input
          value={role}
          onChange={(event) => setRole(event.target.value)}
          className="mt-1 w-full rounded-lg bg-white/[0.06] px-3 py-2 text-sm text-white outline-none focus:bg-white/10"
        />
      </label>
      <label className="mt-3 block text-xs text-white/60">
        Background (optional)
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={3}
          placeholder="Who are they, where do they come from, what do they want?"
          className="mt-1 w-full resize-none rounded-lg bg-white/[0.06] px-3 py-2 text-sm text-white outline-none placeholder:text-white/30 focus:bg-white/10"
        />
      </label>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onSetup({ primary, role: role.trim(), description: description.trim() });
          } finally {
            setBusy(false);
          }
        }}
        className="mt-4 w-full rounded-xl bg-amber-300 py-2.5 text-sm font-semibold text-black hover:bg-amber-200 disabled:opacity-50"
      >
        {busy ? "Setting up…" : "Begin cultivation"}
      </button>
    </div>
  );
}
