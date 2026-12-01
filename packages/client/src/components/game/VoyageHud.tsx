// ──────────────────────────────────────────────
// Game: Voyage-style HUD (fork: voyage-ui)
// A centered top bar with the day/time + location breadcrumb, quick panel buttons and party portraits with
// HP/mana bars, plus a right-side drawer for the map. Everything it shows already lives in GameSurface; this
// file only lays it out.
// ponytail: layout-only first pass; the drawer reuses GameMapPanel in docked mode instead of a new map renderer.
// ──────────────────────────────────────────────
import { useEffect, useState, type ReactNode } from "react";
import { BookOpen, Map as MapIcon, User, X } from "lucide-react";
import { artPortraitFor, type AvatarCrop } from "@marinara-engine/shared";
import { ArtIcon } from "./ArtIcon";
import { cn, getAvatarCropStyle } from "../../lib/utils";
import { useGameModeStore } from "../../stores/game-mode.store";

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

interface VoyageStat {
  name: string;
  value: number;
  max?: number;
  color?: string;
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
      pools?: Array<{ name: string; value: number; max: number; color: string }>;
    };
  };
}

const HP_NAMES = /^(hp|health|health points|hit points|can)$/i;
const MANA_NAMES = /^(mp|mana|magic|ki|qi|chi|energy|stamina|spirit)$/i;

function pickBar(card: VoyagePartyCard | undefined, kind: "hp" | "mana"): VoyageStat | null {
  if (!card) return null;
  if (kind === "hp") {
    const hp = card.gameCard?.rpgStats?.hp;
    if (hp && hp.max > 0) return { name: "HP", value: hp.value, max: hp.max };
  } else {
    const pool = card.gameCard?.rpgStats?.pools?.find((p) => MANA_NAMES.test(p.name.trim()));
    if (pool && pool.max > 0) return pool;
  }
  const pattern = kind === "hp" ? HP_NAMES : MANA_NAMES;
  const stat = card.stats?.find((s) => pattern.test(s.name.trim()) && typeof s.max === "number" && s.max > 0);
  return stat ?? null;
}

function Bar({ stat, tone }: { stat: VoyageStat; tone: "hp" | "mana" }) {
  const max = stat.max && stat.max > 0 ? stat.max : 100;
  const pct = Math.max(0, Math.min(100, (stat.value / max) * 100));
  const fill = tone === "hp" ? (pct > 50 ? "#22c55e" : pct > 25 ? "#eab308" : "#ef4444") : "#3b82f6";
  return (
    <div
      className="h-1 w-full overflow-hidden rounded-full bg-black/60"
      title={`${stat.name}: ${stat.value}/${max}`}
      aria-label={`${stat.name} ${stat.value}/${max}`}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{ width: `${pct}%`, background: fill }}
      />
    </div>
  );
}

function Portrait({ member, card }: { member: VoyagePartyMember; card?: VoyagePartyCard }) {
  const src = card?.avatarUrl ?? member.avatarUrl ?? null;
  const crop = card?.avatarCrop ?? member.avatarCrop ?? null;
  const frame =
    "block h-[4.75rem] w-[3.75rem] overflow-hidden rounded-md border border-white/15 bg-black/40 shadow-lg shadow-black/40";
  if (src) {
    return (
      <span className={frame}>
        <img
          src={src}
          alt={member.name}
          className="h-full w-full object-cover object-top"
          style={getAvatarCropStyle(crop)}
        />
      </span>
    );
  }
  return (
    <ArtIcon
      kind="portraits"
      ids={[artPortraitFor(member.name)]}
      label={member.name}
      className={frame}
      fallback={
        <span
          className={cn(frame, "flex items-center justify-center text-lg font-bold text-white/80")}
          style={member.nameColor ? { color: member.nameColor } : undefined}
        >
          {member.name[0]}
        </span>
      }
    />
  );
}

const TOP_BUTTON =
  "flex items-center gap-1.5 rounded-full border border-white/10 bg-black/45 px-3 py-1 text-xs text-white/80 backdrop-blur-md transition-colors hover:border-white/25 hover:bg-black/65 hover:text-white";

interface VoyageTopBarProps {
  day?: number | null;
  timeOfDay?: string | null;
  breadcrumb: string[];
  partyMembers: VoyagePartyMember[];
  partyCards: Record<string, VoyagePartyCard>;
  onOpenCharacter?: () => void;
  onOpenJournal?: () => void;
  mapOpen: boolean;
  onToggleMap: () => void;
}

export function VoyageTopBar({
  day,
  timeOfDay,
  breadcrumb,
  partyMembers,
  partyCards,
  onOpenCharacter,
  onOpenJournal,
  mapOpen,
  onToggleMap,
}: VoyageTopBarProps) {
  const openCharacterSheet = useGameModeStore((s) => s.openCharacterSheet);
  const timeLabel = timeOfDay ? timeOfDay.charAt(0).toUpperCase() + timeOfDay.slice(1) : null;
  const dayParts = [day ? `Day ${day}` : null, timeLabel].filter(Boolean).join(" · ");

  return (
    <div
      data-game-float="voyage-top-bar"
      data-game-skip-bg-nav="true"
      className="pointer-events-none absolute top-3 left-1/2 z-20 hidden w-[min(56rem,calc(100%-24rem))] -translate-x-1/2 flex-col items-center gap-2 md:flex"
    >
      <div className="pointer-events-auto flex w-full items-center gap-2">
        <div className="flex shrink-0 items-center gap-1.5">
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
        </div>
        <div className="min-w-0 flex-1 truncate text-center text-[0.7rem] tracking-wide text-white/70 [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
          {dayParts && <span className="font-semibold text-white/90">{dayParts}</span>}
          {breadcrumb.map((crumb, index) => (
            <span key={`${crumb}-${index}`}>
              <span className="mx-1.5 text-white/40">{index === 0 && dayParts ? "·" : "›"}</span>
              {crumb}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={onToggleMap}
          className={cn(TOP_BUTTON, "shrink-0", mapOpen && "border-white/40 bg-white/15 text-white")}
          aria-pressed={mapOpen}
        >
          <MapIcon size={13} /> Map
        </button>
      </div>

      {partyMembers.length > 0 && (
        <div className="pointer-events-auto flex max-w-full items-start gap-2 overflow-x-auto px-1 pb-1">
          {partyMembers.map((member) => {
            const card = partyCards[member.id];
            const hp = pickBar(card, "hp");
            const mana = pickBar(card, "mana");
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => openCharacterSheet(member.id)}
                className="group flex w-[3.75rem] shrink-0 flex-col items-center gap-0.5 transition-transform hover:-translate-y-0.5"
                title={card?.level ? `${member.name} · Lv ${card.level}` : member.name}
              >
                <Portrait member={member} card={card} />
                {hp && <Bar stat={hp} tone="hp" />}
                {mana && <Bar stat={mana} tone="mana" />}
                <span
                  className="w-full truncate text-center text-[0.6rem] leading-tight text-white/85 [text-shadow:0_1px_2px_rgba(0,0,0,0.9)] group-hover:text-white"
                  style={member.nameColor ? { color: member.nameColor } : undefined}
                >
                  {member.name}
                </span>
              </button>
            );
          })}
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
    <aside
      data-game-skip-bg-nav="true"
      className={cn(
        "pointer-events-auto absolute top-0 bottom-0 z-40 hidden w-[min(26rem,40vw)] flex-col border-white/10 bg-zinc-950/85 text-white shadow-2xl shadow-black/60 backdrop-blur-xl md:flex",
        side === "right" ? "right-0 border-l" : "left-0 border-r",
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
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">{children}</div>
    </aside>
  );
}
