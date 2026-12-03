// ──────────────────────────────────────────────
// Game: Voyage-style action bar (fork: voyage-ui)
// Sits right above the action input, as in Voyage: the active quest's next objective on one line, then
// Abilities / Skills / Items shortcuts. Each opens a short list; "+" puts the words in the draft so the
// player only finishes the sentence.
// ──────────────────────────────────────────────
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Backpack, Hammer, Info, Plus, Wand2 } from "lucide-react";
import { cn } from "../../lib/utils";

export interface VoyageShortcutEntry {
  key: string;
  label: string;
  detail?: string;
  /** What "+" puts in the draft. */
  insert: string;
  /** The check picking it makes (a ruleset game's skill), handed back with the words. */
  check?: { skill: string; skillLabel: string; source?: string; bonus?: number };
}

interface VoyageActionBarProps {
  objective: string | null;
  questName?: string | null;
  abilities: VoyageShortcutEntry[];
  skills: VoyageShortcutEntry[];
  items: VoyageShortcutEntry[];
  onInsert: (text: string, check?: VoyageShortcutEntry["check"]) => void;
  onOpenQuest?: () => void;
  /** The state keeper is reading the last turn. */
  busy?: boolean;
}

type Menu = "abilities" | "skills" | "items" | null;

export function VoyageActionBar({
  objective,
  questName,
  abilities,
  skills,
  items,
  onInsert,
  onOpenQuest,
  busy = false,
}: VoyageActionBarProps) {
  const [menu, setMenu] = useState<Menu>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const onDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setMenu(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const lists: Record<Exclude<Menu, null>, { title: string; entries: VoyageShortcutEntry[]; empty: string }> = {
    abilities: { title: "Abilities", entries: abilities, empty: "No abilities unlocked yet." },
    skills: { title: "Skills", entries: skills, empty: "No skills trained yet." },
    items: { title: "Items", entries: items, empty: "The bag is empty." },
  };
  const open = menu ? lists[menu] : null;

  const button = (id: Exclude<Menu, null>, label: string, icon: ReactNode) => (
    <button
      type="button"
      onClick={() => setMenu((current) => (current === id ? null : id))}
      className={cn(
        // The same look as the narration's Logs / Combat buttons.
        "mari-chat-style-control flex min-h-7 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition-colors",
        menu === id
          ? "border-white/40 bg-white text-black"
          : "border-white/10 bg-white/5 text-white/75 hover:bg-white/10 hover:text-white",
      )}
      aria-expanded={menu === id}
    >
      {icon}
      {label}
    </button>
  );

  return (
    <div ref={rootRef} data-game-skip-bg-nav="true" className="relative mb-1.5 flex flex-col gap-1 px-1">
      {objective && (
        <button
          type="button"
          onClick={onOpenQuest}
          className="flex min-w-0 items-center gap-1.5 text-left text-[0.78rem] text-sky-200/90 hover:text-sky-100"
          title={questName ?? undefined}
        >
          <Info size={13} className="shrink-0" />
          <span className="truncate">
            <span className="font-semibold">Objective:</span> {objective}
          </span>
        </button>
      )}
      <div className="flex items-center gap-1">
        {button("abilities", "Abilities", <Wand2 size={13} />)}
        {button("skills", "Skills", <Hammer size={13} />)}
        {button("items", "Items", <Backpack size={13} />)}
        {busy && (
          <span className="ml-auto flex items-center gap-1.5 text-[0.7rem] text-white/45">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-300" />
            Updating the world
          </span>
        )}
      </div>
      {open && (
        <div className="absolute bottom-full left-0 z-50 mb-2 max-h-72 w-[min(26rem,90vw)] overflow-y-auto rounded-xl border border-white/10 bg-zinc-950/95 p-2 shadow-2xl shadow-black/60 backdrop-blur-xl">
          <div className="px-2 pt-1 pb-2 text-[0.7rem] font-semibold tracking-[0.1em] text-white/50 uppercase">
            {open.title}
          </div>
          {open.entries.length === 0 && <p className="px-2 py-3 text-sm text-white/45">{open.empty}</p>}
          {open.entries.map((entry) => (
            <div
              key={entry.key}
              className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-white/85 hover:bg-white/[0.06]"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{entry.label}</div>
                {entry.detail && <div className="truncate text-xs text-white/45">{entry.detail}</div>}
              </div>
              <button
                type="button"
                onClick={() => {
                  onInsert(entry.insert, entry.check);
                  setMenu(null);
                }}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 hover:text-white"
                aria-label={`Add ${entry.label} to the action`}
              >
                <Plus size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
