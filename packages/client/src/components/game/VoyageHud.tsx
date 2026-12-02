// ──────────────────────────────────────────────
// Game: Voyage-style HUD (fork: voyage-ui)
// A top bar with Character/Journal/Map buttons, a "Day N · Phase · place" line and a row of portraits for the
// party, the NPCs in the scene and, during a fight, the enemies. Each portrait shows HP (and mana when known);
// when HP drops the card shakes, flashes red, floats the damage number and plays a short hit sound.
// Everything it shows already lives in GameSurface; this file only lays it out.
// ponytail: the hit/heal sounds are synthesized with Web Audio, so no sound files ship; swap in samples later.
// ──────────────────────────────────────────────
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, Map as MapIcon, Swords, User, X } from "lucide-react";
import { artPortraitFor, type AvatarCrop } from "@marinara-engine/shared";
import { ArtIcon } from "./ArtIcon";
import { cn, getAvatarCropStyle } from "../../lib/utils";

const VOYAGE_LAYOUT_STORAGE_KEY = "marinara.voyageLayout";

/** On by default in this fork; the Game Controls menu can turn it off again. */
export function useVoyageLayout(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(VOYAGE_LAYOUT_STORAGE_KEY) !== "off";
    } catch {
      return true;
    }
  });
  const update = (next: boolean) => {
    setEnabled(next);
    try {
      localStorage.setItem(VOYAGE_LAYOUT_STORAGE_KEY, next ? "on" : "off");
    } catch {
      /* storage blocked: keep the in-memory choice */
    }
  };
  return [enabled, update];
}

// ── Data ──

interface VoyageStat {
  name: string;
  value: number;
  max?: number;
}

export interface VoyagePartyMember {
  id: string;
  name: string;
  avatarUrl?: string | null;
  avatarCrop?: AvatarCrop | null;
  nameColor?: string;
}

export interface VoyagePartyCard {
  title: string;
  level?: number;
  avatarUrl?: string | null;
  avatarCrop?: AvatarCrop | null;
  stats?: VoyageStat[];
  gameCard?: {
    rpgStats?: {
      hp: { value: number; max: number };
      pools?: Array<{ name: string; value: number; max: number }>;
    };
  };
}

export interface VoyagePresentCharacter {
  name: string;
  avatarPath?: string | null;
  scenePortraitPath?: string | null;
  stats?: VoyageStat[];
}

export interface VoyageCombatant {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  mp?: number;
  maxMp?: number;
  level?: number;
}

type EntryKind = "party" | "npc" | "enemy";

export interface VoyageHudEntry {
  key: string;
  name: string;
  kind: EntryKind;
  avatarUrl?: string | null;
  avatarCrop?: AvatarCrop | null;
  nameColor?: string;
  level?: number;
  isPlayer?: boolean;
  hp: VoyageStat | null;
  mana: VoyageStat | null;
  /** Party member id, for opening their sheet. */
  memberId?: string;
}

const HP_NAMES = /^(hp|health|health points|hit points|vitality|can|sağlık)$/i;
const MANA_NAMES = /^(mp|mana|magic|ki|qi|chi|energy|stamina|spirit|essence|cultivation)$/i;

function findStat(stats: VoyageStat[] | null | undefined, pattern: RegExp): VoyageStat | null {
  return stats?.find((s) => pattern.test(s.name.trim()) && typeof s.max === "number" && s.max > 0) ?? null;
}

function cardBar(card: VoyagePartyCard | undefined, kind: "hp" | "mana"): VoyageStat | null {
  if (!card) return null;
  if (kind === "hp") {
    const hp = card.gameCard?.rpgStats?.hp;
    if (hp && hp.max > 0) return { name: "HP", value: hp.value, max: hp.max };
  } else {
    const pool = card.gameCard?.rpgStats?.pools?.find((p) => MANA_NAMES.test(p.name.trim()));
    if (pool && pool.max > 0) return pool;
  }
  return findStat(card.stats, kind === "hp" ? HP_NAMES : MANA_NAMES);
}

const nameKey = (name: string) => name.trim().toLowerCase();

/**
 * Party first (player leading), then everyone else the scene tracker says is present, then enemies while a fight
 * is on. A fight's live HP wins over the sheet's, since that is what the fight is changing.
 */
export function buildVoyageHudEntries(input: {
  partyMembers: VoyagePartyMember[];
  partyCards: Record<string, VoyagePartyCard>;
  presentCharacters?: VoyagePresentCharacter[] | null;
  playerStats?: VoyageStat[] | null;
  personaStats?: VoyageStat[] | null;
  combatParty?: VoyageCombatant[] | null;
  combatEnemies?: VoyageCombatant[] | null;
}): VoyageHudEntry[] {
  const fightParty = new Map((input.combatParty ?? []).map((c) => [nameKey(c.name), c]));
  const fromFight = (c: VoyageCombatant | undefined) =>
    c
      ? {
          hp: c.maxHp > 0 ? { name: "HP", value: c.hp, max: c.maxHp } : null,
          mana: c.maxMp && c.maxMp > 0 ? { name: "MP", value: c.mp ?? 0, max: c.maxMp } : null,
        }
      : null;

  const seen = new Set<string>();
  const entries: VoyageHudEntry[] = [];
  const members = [...input.partyMembers].sort(
    (a, b) => Number(b.id.startsWith("persona:")) - Number(a.id.startsWith("persona:")),
  );
  for (const member of members) {
    const card = input.partyCards[member.id];
    const isPlayer = member.id.startsWith("persona:");
    const fight = fromFight(fightParty.get(nameKey(member.name)));
    const hp =
      fight?.hp ??
      cardBar(card, "hp") ??
      (isPlayer ? (findStat(input.playerStats, HP_NAMES) ?? findStat(input.personaStats, HP_NAMES)) : null);
    const mana =
      fight?.mana ??
      cardBar(card, "mana") ??
      (isPlayer ? (findStat(input.playerStats, MANA_NAMES) ?? findStat(input.personaStats, MANA_NAMES)) : null);
    seen.add(nameKey(member.name));
    entries.push({
      key: `party:${member.id}`,
      memberId: member.id,
      name: member.name,
      kind: "party",
      isPlayer,
      avatarUrl: card?.avatarUrl ?? member.avatarUrl ?? null,
      avatarCrop: card?.avatarCrop ?? member.avatarCrop ?? null,
      nameColor: member.nameColor,
      level: card?.level,
      hp,
      mana,
    });
  }

  const enemies = input.combatEnemies ?? [];
  const enemyNames = new Set(enemies.map((e) => nameKey(e.name)));
  for (const npc of input.presentCharacters ?? []) {
    const key = nameKey(npc.name);
    if (!key || seen.has(key) || enemyNames.has(key)) continue;
    seen.add(key);
    entries.push({
      key: `npc:${key}`,
      name: npc.name,
      kind: "npc",
      avatarUrl: npc.scenePortraitPath || npc.avatarPath || null,
      hp: findStat(npc.stats, HP_NAMES),
      mana: findStat(npc.stats, MANA_NAMES),
    });
  }
  for (const enemy of enemies) {
    const fight = fromFight(enemy);
    entries.push({
      key: `enemy:${enemy.id}`,
      name: enemy.name,
      kind: "enemy",
      level: enemy.level,
      hp: fight?.hp ?? null,
      mana: fight?.mana ?? null,
    });
  }
  return entries;
}

/** "Day 1, 08:00 (morning)" → "Morning"; a bare phase word is title-cased. */
export function voyageTimeLabel(timeOfDay: string | null | undefined): string | null {
  if (!timeOfDay) return null;
  const phase = /\(([^)]+)\)/.exec(timeOfDay)?.[1] ?? timeOfDay.replace(/^day\s*\d+\s*,?\s*/i, "");
  const clean = phase.trim();
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : null;
}

// ── Hit / heal sound ──

let audioContext: AudioContext | null = null;

function playHpChangeSound(kind: "hit" | "heal", volume: number) {
  if (volume <= 0 || typeof window === "undefined") return;
  try {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    audioContext ??= new Ctor();
    const ctx = audioContext;
    if (ctx.state === "suspended") void ctx.resume();
    const now = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = Math.min(1, volume) * 0.6;
    out.connect(ctx.destination);

    if (kind === "hit") {
      // A low thump plus a short burst of filtered noise.
      const thump = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thump.type = "sine";
      thump.frequency.setValueAtTime(140, now);
      thump.frequency.exponentialRampToValueAtTime(45, now + 0.18);
      thumpGain.gain.setValueAtTime(1, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      thump.connect(thumpGain).connect(out);
      thump.start(now);
      thump.stop(now + 0.25);

      const length = Math.floor(ctx.sampleRate * 0.12);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const noise = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const noiseGain = ctx.createGain();
      noise.buffer = buffer;
      filter.type = "lowpass";
      filter.frequency.value = 1800;
      noiseGain.gain.value = 0.5;
      noise.connect(filter).connect(noiseGain).connect(out);
      noise.start(now);
    } else {
      // Two rising soft tones.
      [660, 990].forEach((freq, index) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + index * 0.09;
        osc.type = "triangle";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.35, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
        osc.connect(gain).connect(out);
        osc.start(start);
        osc.stop(start + 0.4);
      });
    }
  } catch {
    /* audio unavailable: the visual cue still plays */
  }
}

// ── Pieces ──

const VOYAGE_HUD_STYLES = `
@keyframes voyage-shake { 0%,100%{transform:translateX(0)} 15%{transform:translateX(-5px) rotate(-1deg)} 30%{transform:translateX(5px) rotate(1deg)} 45%{transform:translateX(-4px)} 60%{transform:translateX(3px)} 75%{transform:translateX(-2px)} }
@keyframes voyage-flash { 0%{opacity:.75} 100%{opacity:0} }
@keyframes voyage-float { 0%{transform:translate(-50%,0) scale(.8);opacity:0} 15%{transform:translate(-50%,-6px) scale(1.15);opacity:1} 100%{transform:translate(-50%,-42px) scale(1);opacity:0} }
@keyframes voyage-ghost { 0%{opacity:1} 60%{opacity:1} 100%{opacity:0} }
`;

function Bar({ stat, tone, ghostPct }: { stat: VoyageStat; tone: "hp" | "mana"; ghostPct?: number | null }) {
  const max = stat.max && stat.max > 0 ? stat.max : 100;
  const pct = Math.max(0, Math.min(100, (stat.value / max) * 100));
  const fill = tone === "hp" ? (pct > 50 ? "#22c55e" : pct > 25 ? "#eab308" : "#ef4444") : "#3b82f6";
  return (
    <div
      className="relative h-1.5 w-full overflow-hidden rounded-full bg-black/70 ring-1 ring-black/40"
      title={`${stat.name}: ${stat.value}/${max}`}
      aria-label={`${stat.name} ${stat.value}/${max}`}
    >
      {ghostPct != null && ghostPct > pct && (
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-red-300/80"
          style={{ width: `${ghostPct}%`, animation: "voyage-ghost 0.9s ease-out forwards" }}
        />
      )}
      <div
        className="relative h-full rounded-full transition-[width] duration-500 ease-out"
        style={{ width: `${pct}%`, background: fill }}
      />
    </div>
  );
}

function Portrait({ entry }: { entry: VoyageHudEntry }) {
  const frame = cn(
    "block h-[6.5rem] w-[5rem] overflow-hidden rounded-md border bg-black/40 shadow-lg shadow-black/40",
    entry.kind === "enemy" ? "border-red-500/70" : entry.kind === "npc" ? "border-white/10" : "border-white/20",
  );
  if (entry.avatarUrl) {
    return (
      <span className={frame}>
        <img
          src={entry.avatarUrl}
          alt={entry.name}
          className="h-full w-full object-cover object-top"
          style={getAvatarCropStyle(entry.avatarCrop ?? null)}
        />
      </span>
    );
  }
  const initial = (
    <span
      className={cn(frame, "flex items-center justify-center text-2xl font-bold text-white/80")}
      style={entry.nameColor ? { color: entry.nameColor } : undefined}
    >
      {entry.kind === "enemy" ? <Swords size={26} className="text-red-400/80" /> : entry.name[0]}
    </span>
  );
  if (entry.kind === "enemy") return initial;
  return (
    <ArtIcon
      kind="portraits"
      ids={[artPortraitFor(entry.name)]}
      label={entry.name}
      className={frame}
      fallback={initial}
    />
  );
}

interface HpPop {
  id: number;
  delta: number;
}

function HudCard({ entry, sfxVolume, onClick }: { entry: VoyageHudEntry; sfxVolume: number; onClick?: () => void }) {
  const previousHp = useRef<number | null>(entry.hp?.value ?? null);
  const [pops, setPops] = useState<HpPop[]>([]);
  const [hitAt, setHitAt] = useState<number | null>(null);
  const [ghostPct, setGhostPct] = useState<number | null>(null);
  const hpValue = entry.hp?.value ?? null;
  const hpMax = entry.hp?.max ?? null;

  useEffect(() => {
    const before = previousHp.current;
    previousHp.current = hpValue;
    if (before == null || hpValue == null || before === hpValue) return;
    const delta = hpValue - before;
    const id = Date.now() + Math.random();
    setPops((current) => [...current.slice(-2), { id, delta }]);
    if (delta < 0) {
      setHitAt(id);
      setGhostPct(hpMax ? Math.min(100, (before / hpMax) * 100) : null);
      playHpChangeSound("hit", sfxVolume);
    } else {
      playHpChangeSound("heal", sfxVolume);
    }
    const timer = window.setTimeout(() => {
      setPops((current) => current.filter((pop) => pop.id !== id));
      setHitAt((current) => (current === id ? null : current));
      setGhostPct(null);
    }, 1100);
    return () => window.clearTimeout(timer);
    // sfxVolume is read at hit time on purpose; a volume change alone must not replay the sound.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hpValue, hpMax]);

  const title = [
    entry.name,
    entry.level ? `Lv ${entry.level}` : null,
    entry.hp ? `HP ${entry.hp.value}/${entry.hp.max}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="group relative flex w-[5rem] shrink-0 flex-col items-center gap-1 transition-transform enabled:hover:-translate-y-0.5 disabled:cursor-default"
      title={title}
    >
      <span
        key={hitAt ?? "idle"}
        className="relative block"
        style={hitAt ? { animation: "voyage-shake 0.45s ease-in-out" } : undefined}
      >
        <Portrait entry={entry} />
        {hitAt && (
          <span
            className="pointer-events-none absolute inset-0 rounded-md bg-red-600 mix-blend-screen"
            style={{ animation: "voyage-flash 0.6s ease-out forwards" }}
          />
        )}
        {entry.isPlayer && (
          <span className="absolute bottom-1 left-1 flex h-4 w-4 items-center justify-center rounded-full bg-black/60 text-white/90">
            <User size={10} />
          </span>
        )}
      </span>
      {pops.map((pop) => (
        <span
          key={pop.id}
          className={cn(
            "pointer-events-none absolute top-8 left-1/2 z-10 text-lg font-black [text-shadow:0_2px_4px_rgba(0,0,0,0.95)]",
            pop.delta < 0 ? "text-red-400" : "text-green-300",
          )}
          style={{ animation: "voyage-float 1.1s ease-out forwards" }}
        >
          {pop.delta > 0 ? `+${pop.delta}` : pop.delta}
        </span>
      ))}
      <div className="flex w-full flex-col gap-0.5 px-1">
        {entry.hp && <Bar stat={entry.hp} tone="hp" ghostPct={ghostPct} />}
        {entry.mana && <Bar stat={entry.mana} tone="mana" />}
      </div>
      <span
        className={cn(
          "line-clamp-2 w-full text-center text-[0.68rem] leading-tight font-semibold [text-shadow:0_1px_3px_rgba(0,0,0,0.95)]",
          entry.kind === "enemy" ? "text-red-300" : "text-white/90 group-hover:text-white",
        )}
        style={entry.nameColor && entry.kind !== "enemy" ? { color: entry.nameColor } : undefined}
      >
        {entry.name}
      </span>
    </button>
  );
}

const TOP_BUTTON =
  "flex items-center gap-1.5 rounded-full border border-white/10 bg-black/45 px-3.5 py-1.5 text-xs text-white/85 backdrop-blur-md transition-colors hover:border-white/25 hover:bg-black/65 hover:text-white";

interface VoyageTopBarProps {
  day?: number | null;
  timeOfDay?: string | null;
  breadcrumb: string[];
  entries: VoyageHudEntry[];
  sfxVolume: number;
  onOpenMember: (memberId: string) => void;
  onOpenCharacter?: () => void;
  onOpenJournal?: () => void;
  mapOpen: boolean;
  onToggleMap: () => void;
}

export function VoyageTopBar({
  day,
  timeOfDay,
  breadcrumb,
  entries,
  sfxVolume,
  onOpenMember,
  onOpenCharacter,
  onOpenJournal,
  mapOpen,
  onToggleMap,
}: VoyageTopBarProps) {
  const timeLabel = voyageTimeLabel(timeOfDay);
  const dayParts = [day ? `Day ${day}` : null, timeLabel].filter(Boolean).join(" · ");
  const places = breadcrumb.filter(Boolean);

  return (
    <div
      data-game-float="voyage-top-bar"
      data-game-skip-bg-nav="true"
      className="pointer-events-none absolute top-3 left-1/2 z-20 hidden w-[min(64rem,calc(100%-22rem))] -translate-x-1/2 flex-col gap-2 md:flex"
    >
      <style>{VOYAGE_HUD_STYLES}</style>
      <div className="pointer-events-auto flex w-full items-center gap-2">
        {onOpenCharacter && (
          <button type="button" onClick={onOpenCharacter} className={TOP_BUTTON}>
            <User size={13} /> Character
          </button>
        )}
        {onOpenJournal && (
          <button type="button" onClick={onOpenJournal} className={TOP_BUTTON}>
            <BookOpen size={13} /> Journal
          </button>
        )}
        <div className="flex-1" />
        <button
          type="button"
          onClick={onToggleMap}
          className={cn(TOP_BUTTON, mapOpen && "border-white/40 bg-white/15 text-white")}
          aria-pressed={mapOpen}
        >
          <MapIcon size={13} /> Map
        </button>
      </div>

      {(dayParts || places.length > 0) && (
        <div className="truncate px-1 text-[0.75rem] font-medium text-white/80 [text-shadow:0_1px_3px_rgba(0,0,0,0.95)]">
          {dayParts && <span className="text-white/95">{dayParts}</span>}
          {places.length > 0 && <span className="mx-2 text-white/40">·</span>}
          {places.join(" — ")}
        </div>
      )}

      {entries.length > 0 && (
        <div className="pointer-events-auto flex max-w-full items-start gap-2.5 overflow-x-auto overflow-y-hidden px-1 pt-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {entries.map((entry) => (
            <HudCard
              key={entry.key}
              entry={entry}
              sfxVolume={sfxVolume}
              onClick={entry.memberId ? () => onOpenMember(entry.memberId!) : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface VoyageDrawerProps {
  open: boolean;
  title: string;
  side?: "left" | "right";
  onClose: () => void;
  children: ReactNode;
}

/** A full-height side panel like Voyage's Map / Character / Journal drawers. */
export function VoyageDrawer({ open, title, side = "right", onClose, children }: VoyageDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <>
      {/* Click anywhere outside the panel to close it. */}
      <div
        data-game-skip-bg-nav="true"
        className="pointer-events-auto absolute inset-0 z-[60] hidden bg-black/25 md:block"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        data-game-skip-bg-nav="true"
        className={cn(
          // Starts below the top-right game controls so its header and close button are never covered.
          "pointer-events-auto absolute top-14 bottom-3 z-[61] hidden w-[min(28rem,42vw)] flex-col overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/90 text-white shadow-2xl shadow-black/60 backdrop-blur-xl md:flex",
          side === "right" ? "right-3" : "left-3",
        )}
      >
        <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 className="text-base font-semibold tracking-wide">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white"
            aria-label="Close"
          >
            <X size={14} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 [scrollbar-color:rgba(255,255,255,0.18)_transparent] [scrollbar-width:thin]">
          {children}
        </div>
      </aside>
    </>
  );
}
