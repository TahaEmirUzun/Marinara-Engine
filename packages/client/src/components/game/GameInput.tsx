// ──────────────────────────────────────────────
// Game: Input Bar (send message, roll dice, attach files, emoji)
// ──────────────────────────────────────────────
import { useState, useRef, useEffect, useCallback, useMemo, type KeyboardEvent } from "react";
import { Send, Dices, Paperclip, Smile, Users, MessageCircle, MessageSquare, Languages, Play, WandSparkles, Square } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../lib/api-client";
import { cn } from "../../lib/utils";
import { EmojiPicker } from "../ui/EmojiPicker";
import { SpeechToTextButton } from "../ui/SpeechToTextButton";
import { useUIStore } from "../../stores/ui.store";
import { useChatStore } from "../../stores/chat.store";
import { translateDraftText } from "../../lib/draft-translation";
import {
  formatTextQuotes,
  skillCheckSymbolText,
  type DiceRollResult,
  type PendingSpatialTransition,
} from "@marinara-engine/shared";
import { getChatInputShellClass } from "../chat/chat-input-styles";
import { CapabilityElement } from "../capabilities/CapabilityElement";
import type { PendingSpatialTransitionDraft } from "../../stores/chat.store";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";

interface Attachment {
  type: string;
  data: string;
  name: string;
}

type AddressMode = "scene" | "party" | "gm";

interface GameInputProps {
  onSend: (
    message: string,
    attachments?: Array<{ type: string; data: string }>,
    options?: { commitPendingMove?: boolean; pendingSpatialTransition?: PendingSpatialTransition },
  ) => Promise<boolean | void> | boolean | void;
  onRollDice: (notation: string) => Promise<DiceRollResult | null>;
  /** When true, allow "Talk to Party" in the address selector. */
  hasPartyMembers?: boolean;
  /** Pending staged destination from the map UI. */
  pendingMoveLabel?: string | null;
  /** Clear the staged destination without sending it. */
  onClearPendingMove?: () => void;
  /** Blocks turn submission and turn-mutating controls while generation is active. */
  disabled: boolean;
  /** Blocks drafting only when the current game view itself is not interactive. */
  draftDisabled: boolean;
  isStreaming: boolean;
  /** When true, renders without the bottom-bar chrome (for embedding inside narration box) */
  inline?: boolean;
  /** Key for persisting the input draft to localStorage (e.g. chatId) */
  draftKey?: string;
  /** Fork voyage-ui: text an Abilities/Skills/Items shortcut adds to the draft, once per token. */
  insertRequest?: { token: number; text: string } | null;
  /** Increment to request focus on the textarea (used by the Interrupt button to jump the player into typing). */
  focusToken?: number;
  /** Increment to send what the input holds, as Send would (Retry after a turn that failed before it was saved). */
  sendToken?: number;
  /** Called when a `sendToken` finds nothing the input can send (it was cleared, or the input is disabled). */
  onSendTokenUnsent?: () => void;
  /** Trigger the same scene illustration action exposed in the Game Gallery. */
  onIllustrate?: () => void | Promise<void>;
  spatialCapabilityEnabled?: boolean;
  /**
   * When set, the input renders in interrupt-commit mode. `risky` paints the bar red,
   * highlights the dice button with a glow, and shows a "using dice recommended" hint.
   * `force` keeps the normal styling — the GM won't be told this is an interrupt.
   */
  interruptMode?: "risky" | "force" | null;
  /**
   * The chat's session has been concluded, so drafting is locked until a new session
   * starts. Swaps the placeholder for an explanation and, with `onStartNewSession`,
   * renders the New Session action right in the composer (#6045).
   */
  sessionConcluded?: boolean;
  onStartNewSession?: () => void;
  startNewSessionPending?: boolean;
}

const QUICK_DICE = ["d20", "d6", "2d6", "d10", "d100", "d4", "d8", "d12"];

/** Fork voyage-ui: how the Generate button asks for the player's next move (tested on a 12B model). */
const VOYAGE_MOVE_PROMPT = [
  "<instruction>",
  "STOP narrating. You are no longer the Game Master. Now write the PLAYER's next message: what {{user}} decides to do next.",
  'Write it as the player types it: first person, starting with the word "I", 1 to 3 short sentences that show the action and, if {{user}} speaks, the exact words in quotes. Example: I step closer and ask the guard, "Who sent you here?"',
  "Pick a concrete, sensible step for the current scene: answer the last question, follow up on what was just learned, pursue an open goal, or take one of the offered options in your own words. Use names, places, techniques and items already in the story.",
  "Stay true to {{user}}: {{persona_description}}",
  'Write ONLY {{user}}\'s move. Never describe what other people do or say, never say what happens next or whether it works, no "you", no lists, no options, no headings.',
  "</instruction>",
].join("\n");

/** With words in the box the model is told to start from them, which a small model follows far better than a hint. */
const VOYAGE_MOVE_FROM_HINT_PROMPT = [
  "<instruction>",
  "STOP narrating. You are no longer the Game Master. Write the PLAYER's next message for {{user}}.",
  "Begin your reply with exactly these words: {{impersonate_direction}}",
  'Then finish it in 1 to 3 short sentences: how {{user}} does it, and what {{user}} says in quotes. First person. Example of the form: I climb the wall -> I climb the wall, fingers digging into the cold stones. "Nobody follows me," I whisper.',
  "Stay true to {{user}}: {{persona_description}}",
  "Write ONLY {{user}}'s move. Never describe what other people do or say, never say what happens next or whether it works, no lists, no options, no headings.",
  "</instruction>",
].join("\n");

/** The player's words as the start of a first-person move. */
function voyageHintStart(hint: string): string {
  const text = hint.trim().replace(/[.!?]+$/, "");
  if (/^(I|I'm|I've|I'll|My)\b/.test(text) || /^["\u201c]/.test(text)) return text;
  if (/^i\b/.test(text)) return `I${text.slice(1)}`;
  return `I ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}

/** Keeps the move a move: drops tags, a speaker label, options, and the narration a small model may add. */
function voyageTrimMove(raw: string): string {
  let text = raw
    .replace(/<[^>]+>/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\*/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
  text = text.replace(/^\s*(?:\{\{user\}\}|[A-Z][\w ]{0,30}):\s*/, "");
  const cut = text.search(/\n\s*(?:[-\u2022]\s|\d+[.)]\s|what do you do|#)/i);
  if (cut > 0) text = text.slice(0, cut);
  // A paragraph ending in "saying:" or an open quote goes on into the next one, which holds the words.
  const paragraphs = text.split(/\n{2,}/);
  text = paragraphs[0] ?? text;
  for (const next of paragraphs.slice(1)) {
    const open = ((text.match(/["\u201c\u201d]/g) ?? []).length % 2 === 1) || /[:,]\s*$/.test(text);
    const short = text.split(/[.!?]+/).filter((part) => part.trim()).length < 2;
    if ((open && /^\s*["\u201c]/.test(next)) || (short && /^\s*(I\b|["\u201c])/.test(next)))
      text = `${text} ${next.trim()}`;
    else break;
  }
  const lines = text.split("\n");
  const kept = [lines[0] ?? ""];
  for (const line of lines.slice(1)) {
    if (/^\s*(I\b|"|\u201c|my\b)/i.test(line)) kept.push(line);
    else break;
  }
  text = kept.join(" ");
  const sentences = text.match(/[^.!?]+[.!?]+["\u201d']?|[^.!?]+$/g) ?? [text];
  // After the first, a sentence stays only while it is still the player's: their "I", or their words in quotes.
  const own = [sentences[0] ?? ""];
  for (const sentence of sentences.slice(1, 5)) {
    const insideQuote = (own.join("").match(/["\u201c\u201d]/g) ?? []).length % 2 === 1;
    if (insideQuote || /\b(I|my|me|mine)\b|["\u201c\u201d]/.test(sentence)) own.push(sentence);
    else break;
  }
  // A quote the model never closed is closed here.
  let move = own.join("").trim();
  if ((move.match(/["\u201c\u201d]/g) ?? []).length % 2 === 1) move = `${move.replace(/[\s.,:;]+$/, "")}."`;
  if (/[:,]$/.test(move)) move = `${move.slice(0, -1)}.`;
  return move.replace(/^"([^"]*)"$/, "$1").trim();
}

/** A move reads like the player wrote it: first person, not the GM's narration. */
function voyageLooksLikeMove(text: string, start: string | null): boolean {
  const t = text.trim();
  if (t.length < 8 || /what do you do/i.test(t)) return false;
  if (start) {
    const head = (value: string) => value.toLowerCase().replace(/[^a-z0-9 ]/g, "").split(/\s+/).slice(0, 3).join(" ");
    return head(t) === head(start);
  }
  return /^(I|I'm|I've|I'll|My)\b/.test(t) || /^["\u201c]/.test(t);
}

function readGameInputDraft(storageKey: string | null): string {
  if (!storageKey) return "";
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored !== null) return stored;
    const legacy = sessionStorage.getItem(storageKey);
    if (legacy !== null) {
      localStorage.setItem(storageKey, legacy);
      sessionStorage.removeItem(storageKey);
      return legacy;
    }
  } catch {
    /* ignore */
  }
  return "";
}

function writeGameInputDraft(storageKey: string | null, value: string): void {
  if (!storageKey) return;
  try {
    localStorage.setItem(storageKey, value);
    sessionStorage.removeItem(storageKey);
  } catch {
    /* ignore */
  }
}

function clearGameInputDraft(storageKey: string | null): void {
  if (!storageKey) return;
  try {
    localStorage.removeItem(storageKey);
    sessionStorage.removeItem(storageKey);
  } catch {
    /* ignore */
  }
}

function formatDiceResultTag(result: DiceRollResult): string {
  // A ruleset's symbol dice tell the GM their net symbols and the verdict, not a sum of face numbers.
  if (result.symbols) {
    const symbolText = skillCheckSymbolText(result) || "no net symbols";
    return `[dice: ${result.notation} = ${symbolText}; ${result.success ? "success" : "failure"}]`;
  }
  const rollDetail =
    result.rolls.length > 1 || result.modifier !== 0
      ? ` (${result.rolls.join(", ")}${result.modifier ? ` ${result.modifier > 0 ? "+" : ""}${result.modifier}` : ""})`
      : "";
  return `[dice: ${result.notation} = ${result.total}${rollDetail}]`;
}

function isIllustrateSlashCommand(value: string): boolean {
  return /^\/(?:illustrate|ill)\s*$/i.test(value);
}

export function GameInput({
  onSend,
  onRollDice,
  hasPartyMembers,
  pendingMoveLabel,
  onClearPendingMove,
  disabled,
  draftDisabled,
  isStreaming,
  inline,
  draftKey,
  insertRequest,
  focusToken,
  sendToken,
  onSendTokenUnsent,
  onIllustrate,
  spatialCapabilityEnabled = false,
  interruptMode,
  sessionConcluded = false,
  onStartNewSession,
  startNewSessionPending = false,
}: GameInputProps) {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const enterToSend = useUIStore((s) => s.enterToSendGame);
  const speechToTextEnabled = useUIStore((s) => s.speechToTextEnabled);
  const quoteFormat = useUIStore((s) => s.quoteFormat);
  const storageKey = draftKey ? `game-input-draft:${draftKey}` : null;
  const [text, setText] = useState(() => readGameInputDraft(storageKey));
  const [showDice, setShowDice] = useState(false);
  const [customDice, setCustomDice] = useState("");
  const [queuedDice, setQueuedDice] = useState<string | null>(null);
  const [rollingQueuedDice, setRollingQueuedDice] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isTranslatingDraft, setIsTranslatingDraft] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [addressMode, setAddressMode] = useState<AddressMode>("scene");
  const [addressMenuOpen, setAddressMenuOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const emojiButtonRef = useRef<HTMLButtonElement>(null);
  const inputBarRef = useRef<HTMLDivElement>(null);
  const addressButtonRef = useRef<HTMLButtonElement>(null);
  const addressMenuRef = useRef<HTMLDivElement>(null);
  const activeChat = useChatStore((s) => s.activeChat);
  const pendingSpatialTransition = useChatStore((s) =>
    draftKey ? (s.pendingSpatialTransitions.get(draftKey) ?? null) : null,
  );
  const canSubmitSpatialMove = pendingSpatialTransition?.status === "ready" && addressMode === "scene";
  const chatMetadata = useMemo(() => {
    if (!activeChat?.metadata) return {};
    if (typeof activeChat.metadata !== "string") return activeChat.metadata as Record<string, unknown>;
    try {
      return JSON.parse(activeChat.metadata) as Record<string, unknown>;
    } catch {
      return {};
    }
  }, [activeChat?.metadata]);
  const showDraftTranslateButton = chatMetadata.showInputTranslateButton === true;

  useEffect(() => {
    const draft = readGameInputDraft(storageKey);
    setText(draft);
    requestAnimationFrame(() => {
      if (!inputRef.current) return;
      inputRef.current.style.height = "auto";
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 120)}px`;
    });
  }, [storageKey]);

  useEffect(() => {
    if (addressMode !== "party" || hasPartyMembers) return;
    setAddressMode("scene");
  }, [addressMode, hasPartyMembers]);

  // Fork voyage-ui: a shortcut's words join the draft where the player can finish the sentence.
  const lastInsertTokenRef = useRef(0);
  useEffect(() => {
    if (!insertRequest || insertRequest.token === lastInsertTokenRef.current || draftDisabled) return;
    lastInsertTokenRef.current = insertRequest.token;
    // A shortcut clicked a while ago (before a reply, before this input was mounted again) is not
    // typed in later on its own.
    if (Date.now() - insertRequest.token > 4000) return;
    setText((current) => {
      if (current.includes(insertRequest.text)) return current;
      const joined = current.trim() ? `${current.replace(/\s+$/, "")} ${insertRequest.text}` : insertRequest.text;
      if (storageKey) {
        try {
          localStorage.setItem(storageKey, joined);
        } catch {
          /* storage blocked: the draft still holds it */
        }
      }
      return joined;
    });
    requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    });
  }, [insertRequest, draftDisabled, storageKey]);

  // A reviewed/history game state can still disable drafting entirely.
  const lastFocusedTokenRef = useRef(0);
  useEffect(() => {
    if (!focusToken) return;
    if (lastFocusedTokenRef.current === focusToken) return;
    if (draftDisabled) return;
    inputRef.current?.focus();
    lastFocusedTokenRef.current = focusToken;
  }, [focusToken, draftDisabled]);

  useEffect(() => {
    if (!addressMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (addressButtonRef.current?.contains(target) || addressMenuRef.current?.contains(target)) return;
      setAddressMenuOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [addressMenuOpen]);

  /** Update text state and persist draft */
  const updateText = useCallback(
    (value: string) => {
      const formatted = formatTextQuotes(value, quoteFormat);
      setText(formatted);
      writeGameInputDraft(storageKey, formatted);
    },
    [quoteFormat, storageKey],
  );

  /** Clear the persisted draft */
  const clearDraft = useCallback(() => {
    clearGameInputDraft(storageKey);
  }, [storageKey]);

  const handleAddressModeSelect = useCallback((nextMode: Exclude<AddressMode, "scene">) => {
    setAddressMode((current) => (current === nextMode ? "scene" : nextMode));
    setAddressMenuOpen(false);
    inputRef.current?.focus();
  }, []);

  const handleSend = async () => {
    const trimmed = formatTextQuotes(text.trim(), quoteFormat);
    const commitPendingMove = !!pendingMoveLabel && addressMode === "scene";
    const hasTurnContent =
      trimmed.length > 0 || attachments.length > 0 || commitPendingMove || canSubmitSpatialMove || !!queuedDice;
    if (!hasTurnContent || disabled || rollingQueuedDice) return false;

    if (isIllustrateSlashCommand(trimmed) && onIllustrate) {
      setText("");
      clearDraft();
      setAttachments([]);
      if (inputRef.current) inputRef.current.style.height = "auto";
      inputRef.current?.focus();
      await onIllustrate();
      return;
    }

    let body = trimmed;
    if (commitPendingMove && pendingMoveLabel) {
      body = body ? `*moves to ${pendingMoveLabel}*\n${body}` : `*moves to ${pendingMoveLabel}*`;
    }

    const pendingAttachments =
      attachments.length > 0 ? attachments.map((a) => ({ type: a.type, data: a.data })) : undefined;

    if (queuedDice) {
      setRollingQueuedDice(true);
      let diceResult: DiceRollResult | null;
      try {
        diceResult = await onRollDice(queuedDice);
      } finally {
        setRollingQueuedDice(false);
      }
      if (!diceResult) return;
      const diceTag = formatDiceResultTag(diceResult);
      body = body ? `${body}\n${diceTag}` : diceTag;
      setQueuedDice(null);
    }

    if (addressMode === "party") {
      body = body ? `[To the party] ${body}` : "[To the party]";
    } else if (addressMode === "gm") {
      body = body ? `[To the GM] ${body}` : "[To the GM]";
    }

    const submittedText = text;
    const submittedAttachments = attachments;
    setText("");
    clearDraft();
    setAttachments([]);
    if (inputRef.current) inputRef.current.style.height = "auto";
    inputRef.current?.focus();
    const succeeded = await onSend(body, pendingAttachments, {
      commitPendingMove,
      ...(canSubmitSpatialMove && pendingSpatialTransition
        ? { pendingSpatialTransition: pendingSpatialTransition.transition }
        : {}),
    });
    if (succeeded === false) {
      setText(submittedText);
      writeGameInputDraft(storageKey, submittedText);
      setAttachments(submittedAttachments);
      requestAnimationFrame(() => {
        if (!inputRef.current) return;
        inputRef.current.style.height = "auto";
        inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 120)}px`;
      });
    }
  };

  const handleSendRef = useRef(handleSend);
  handleSendRef.current = handleSend;
  const onSendTokenUnsentRef = useRef(onSendTokenUnsent);
  onSendTokenUnsentRef.current = onSendTokenUnsent;
  const lastSendTokenRef = useRef(sendToken ?? 0);
  // A resend already under way has emptied the input, so a second press must not read that as nothing to send.
  const tokenSendInFlightRef = useRef(false);
  useEffect(() => {
    if (!sendToken || lastSendTokenRef.current === sendToken) return;
    lastSendTokenRef.current = sendToken;
    if (tokenSendInFlightRef.current) return;
    tokenSendInFlightRef.current = true;
    void handleSendRef
      .current()
      .then((sent) => {
        if (sent === false) onSendTokenUnsentRef.current?.();
      })
      .finally(() => {
        tokenSendInFlightRef.current = false;
      });
  }, [sendToken]);

  const handleKeyDown = (e: KeyboardEvent) => {
    const shouldSend = enterToSend ? e.key === "Enter" && !e.shiftKey : e.key === "Enter" && (e.metaKey || e.ctrlKey);
    if (shouldSend) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleDiceRoll = (notation: string) => {
    setQueuedDice(notation);
    setShowDice(false);
  };

  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    for (const file of Array.from(files)) {
      if (file.size > 20 * 1024 * 1024) continue;
      const reader = new FileReader();
      reader.onload = () => {
        setAttachments((prev) => [...prev, { type: file.type, data: reader.result as string, name: file.name }]);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = "";
  }, []);

  const handleEmojiSelect = useCallback(
    (emoji: string) => {
      if (!inputRef.current) return;
      const el = inputRef.current;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const value = el.value;
      const newValue = value.slice(0, start) + emoji + value.slice(end);
      updateText(newValue);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + emoji.length;
        el.focus();
      });
    },
    [updateText],
  );

  // Fork voyage-ui: "Generate" writes the player's next move into the box, like SillyTavern's
  // impersonate. Words already in the box steer it; nothing is sent until the player sends it.
  const [isGeneratingMove, setIsGeneratingMove] = useState(false);
  const generateAbortRef = useRef<AbortController | null>(null);
  const handleGenerateMove = useCallback(async () => {
    if (!draftKey) return;
    if (generateAbortRef.current) {
      generateAbortRef.current.abort();
      void api.post("/generate/abort", { chatId: draftKey }).catch(() => undefined);
      return;
    }
    if (disabled) return;
    const direction = text.trim();
    const start = direction ? voyageHintStart(direction) : null;
    const controller = new AbortController();
    generateAbortRef.current = controller;
    setIsGeneratingMove(true);
    let written = "";
    let failure: string | null = null;
    let final = "";
    const show = (value: string) => setText(value.replace(/<[^>]+>/g, "").trimStart());
    try {
     for (let attempt = 0; attempt < 3 && !controller.signal.aborted; attempt++) {
      written = "";
      for await (const event of api.streamEvents(
        "/generate",
        {
          chatId: draftKey,
          connectionId: null,
          impersonate: true,
          impersonateDraft: true,
          impersonateBlockAgents: true,
          ...(start ? { userMessage: start } : {}),
          impersonatePromptTemplate: start ? VOYAGE_MOVE_FROM_HINT_PROMPT : VOYAGE_MOVE_PROMPT,
          userTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? "",
          streaming: true,
        },
        controller.signal,
      )) {
        if (event.type === "token" && typeof event.data === "string") written += event.data;
        else if (event.type === "content_replace" && typeof event.data === "string") written = event.data;
        else if (event.type === "impersonate_draft") {
          const finished = (event.data as { text?: unknown } | null)?.text;
          if (typeof finished === "string") written = finished;
        } else if (event.type === "error") {
          failure = typeof event.data === "string" && event.data ? event.data : "Could not write a move.";
          break;
        } else if (event.type === "done") break;
        else continue;
        show(written);
      }
      if (failure) break;
      final = voyageTrimMove(written);
      if (voyageLooksLikeMove(final, start)) break;
      final = "";
     }
    } catch (error) {
      if (!controller.signal.aborted) failure = error instanceof Error ? error.message : "Could not write a move.";
    } finally {
      generateAbortRef.current = null;
      setIsGeneratingMove(false);
    }
    if (failure) toast.error(failure);
    // The player's own words are never lost: with a hint and no clean move, the hint stays as a move.
    if (!final && start && !controller.signal.aborted) final = `${start}.`;
    if (!final && !failure && !controller.signal.aborted)
      toast.info("Could not write a clean move this time. Try again, or type a few words to steer it.");
    if (final) updateText(final);
    else if (direction) updateText(direction);
    requestAnimationFrame(() => {
      if (!inputRef.current) return;
      inputRef.current.style.height = "auto";
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 120)}px`;
      inputRef.current.focus();
    });
  }, [draftKey, disabled, text, updateText]);

  const handleTranslateDraft = useCallback(async () => {
    if (disabled || isTranslatingDraft || !text.trim()) return;
    setIsTranslatingDraft(true);
    try {
      const translated = await translateDraftText(text);
      if (!translated) return;
      updateText(translated);
      requestAnimationFrame(() => {
        if (!inputRef.current) return;
        inputRef.current.style.height = "auto";
        inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 120)}px`;
        inputRef.current.focus();
      });
    } finally {
      setIsTranslatingDraft(false);
    }
  }, [disabled, isTranslatingDraft, text, updateText]);

  const handleSpeechTranscript = useCallback(
    (transcript: string) => {
      const el = inputRef.current;
      if (!el) return;
      const currentText = el.value;
      const start = el.selectionStart ?? currentText.length;
      const end = el.selectionEnd ?? start;
      const before = currentText.slice(0, start);
      const after = currentText.slice(end);
      const prefix = before && !/\s$/.test(before) ? " " : "";
      const suffix = after && !/^\s/.test(after) ? " " : "";
      const nextValue = `${before}${prefix}${transcript}${suffix}${after}`;
      const nextCursor = before.length + prefix.length + transcript.length;

      updateText(nextValue);
      requestAnimationFrame(() => {
        if (!inputRef.current) return;
        inputRef.current.selectionStart = inputRef.current.selectionEnd = nextCursor;
        inputRef.current.style.height = "auto";
        inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 120)}px`;
        inputRef.current.focus();
      });
    },
    [updateText],
  );

  const riskyInterrupt = interruptMode === "risky";
  const forceInterrupt = interruptMode === "force";
  const forceInterruptStyle = forceInterrupt
    ? {
        boxShadow: "0 0 18px -6px rgba(32, 194, 14, 0.6)",
        backgroundColor: "var(--mari-chat-surface-paint, rgba(32, 194, 14, 0.04))",
        ["--mari-chat-existing-bg" as never]: "rgba(32, 194, 14, 0.04)",
        ["--tw-ring-color" as never]: "rgba(32, 194, 14, 0.45)",
      }
    : undefined;

  return (
    <div
      data-chat-resource-drop-exclude
      data-chat-input-container
      className={cn(inline ? "" : "px-3 pt-2 pb-3")}
      style={inline ? undefined : { minHeight: 61 }}
    >
      {spatialCapabilityEnabled && draftKey ? (
        <CapabilityElement
          packageId="hierarchical-maps"
          view="runtime"
          capabilityProps={{
            chatId: draftKey,
            chatMode: "game",
            disabled,
            pendingTransition: pendingSpatialTransition,
            onPendingTransitionChange: (pending: unknown) => {
              if (pending && typeof pending === "object") {
                useChatStore.getState().setPendingSpatialTransition(draftKey, pending as PendingSpatialTransitionDraft);
                onClearPendingMove?.();
              } else {
                useChatStore.getState().clearPendingSpatialTransition(draftKey);
              }
            },
          }}
        />
      ) : null}

      {/* Dice picker */}
      {showDice && (
        <div
          data-chat-input-popup="dice"
          className={cn(
            "mari-chat-style-surface flex flex-wrap items-center gap-1.5 border-b border-foreground/10 py-2 [--mari-chat-existing-bg:transparent]",
            inline ? "px-0" : "px-4",
          )}
        >
          {QUICK_DICE.map((d) => (
            <button
              type="button"
              key={d}
              onClick={() => handleDiceRoll(d)}
              className="mari-chat-style-control mari-chat-dice-control rounded bg-foreground/10 px-2 py-1 text-xs font-mono text-foreground/70 transition-colors hover:bg-foreground/15"
            >
              🎲 {d}
            </button>
          ))}
          <div className="flex items-center gap-1">
            {/* Native inputs cannot paint the cut-corner control pseudo-element. */}
            <span
              data-chat-dice-input
              className="mari-chat-style-control mari-chat-dice-control inline-flex h-[26px] w-16 rounded bg-foreground/10 text-xs font-mono text-foreground/70 ring-1 ring-foreground/10 focus-within:ring-foreground/20 [--mari-chat-input-bg:transparent]"
            >
              <input
                type="text"
                value={customDice}
                onChange={(e) => setCustomDice(e.target.value)}
                placeholder={localizeUi("ui.game.gameinput.text3d82")}
                className="h-full w-full min-w-0 rounded-[inherit] bg-transparent px-1.5 outline-none placeholder:text-foreground/35"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && customDice.trim()) {
                    handleDiceRoll(customDice.trim());
                    setCustomDice("");
                  }
                }}
              />
            </span>
            <button
              type="button"
              onClick={() => {
                if (customDice.trim()) {
                  handleDiceRoll(customDice.trim());
                  setCustomDice("");
                }
              }}
              className="mari-chat-style-control mari-chat-dice-control flex h-[26px] items-center rounded bg-foreground/10 px-1.5 text-foreground/70 hover:bg-foreground/15"
            >
              <Send size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Attachment previews */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b border-foreground/10 px-4 py-2">
          {attachments.map((att, i) => (
            <div
              key={i}
              className="flex items-center gap-1 rounded-lg bg-foreground/10 px-2 py-1 text-[0.625rem] ring-1 ring-foreground/10"
            >
              {att.type.startsWith("image/") && (
                <img src={att.data} alt={att.name} className="h-5 w-5 rounded object-cover" />
              )}
              <span className="max-w-[80px] truncate">{att.name}</span>
              <button
                onClick={() => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
                className="text-foreground/45 hover:text-[var(--destructive)]"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {pendingMoveLabel && (
        <div className={cn("flex items-center", inline ? "px-0 pb-1" : "border-b border-foreground/10 px-4 py-2")}>
          <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-foreground/10 bg-foreground/10 px-2.5 py-1 text-[0.6875rem] text-foreground/80">
            <span className="shrink-0">📍</span>
            <span className="min-w-0 truncate">
              {localizeUi("ui.game.gameinput.mapPosition")} {pendingMoveLabel}
            </span>
            {onClearPendingMove && (
              <button
                onClick={onClearPendingMove}
                className="shrink-0 text-foreground/45 transition-colors hover:text-foreground/80"
                title={localizeUi("ui.game.gameinput.clearDestination")}
              >
                ✕
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main input */}
      <div
        ref={inputBarRef}
        className={getChatInputShellClass({
          className: cn(
            riskyInterrupt &&
              "[--mari-chat-owner-bg:color-mix(in_oklab,var(--color-red-500)_5%,transparent)] ring-1 ring-red-500/40 bg-red-500/5 shadow-[0_0_18px_-6px_rgba(248,113,113,0.55)]",
            forceInterrupt && "ring-1",
          ),
          hasContent:
            text.trim().length > 0 ||
            attachments.length > 0 ||
            !!queuedDice ||
            !!pendingMoveLabel ||
            canSubmitSpatialMove,
          inline,
          layout: "game",
        })}
        style={forceInterruptStyle}
      >
        {/* Left: Attach files + address selector */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*,audio/*,.pdf,.txt,.md,.json,.csv"
          multiple
          className="hidden"
          onChange={handleFileUpload}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          aria-label={localizeUi("chat.input.attachFiles")}
          className={cn(
            "shrink-0 rounded-lg p-1 transition-all active:scale-90 sm:p-1.5",
            attachments.length
              ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20 hover:bg-foreground/15"
              : "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70",
          )}
          title={localizeUi("chat.input.attachFiles")}
        >
          <Paperclip size={18} />
        </button>

        <div className="relative shrink-0">
          {addressMenuOpen && (
            <div
              ref={addressMenuRef}
              data-chat-input-popup="address"
              className="mari-chat-style-surface mari-chat-input-popup absolute bottom-full left-0 z-20 mb-2 flex min-w-[11rem] flex-col gap-1 rounded-xl border border-foreground/10 bg-[var(--card)]/95 p-1.5 shadow-lg backdrop-blur"
            >
              {hasPartyMembers && (
                <button
                  onClick={() => handleAddressModeSelect("party")}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                    addressMode === "party"
                      ? "bg-foreground/10 text-foreground/85 ring-1 ring-foreground/15"
                      : "text-foreground/65 hover:bg-foreground/10 hover:text-foreground/85",
                  )}
                >
                  <Users size={14} className="shrink-0" />
                  <span className="flex-1">{localizeUi("ui.game.gameinput.talkToParty")}</span>
                  {addressMode === "party" && (
                    <span className="text-[0.625rem] uppercase tracking-wide">
                      {localizeUi("ui.game.gameinput.on")}
                    </span>
                  )}
                </button>
              )}
              <button
                onClick={() => handleAddressModeSelect("gm")}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                  addressMode === "gm"
                    ? "bg-foreground/10 text-foreground/85 ring-1 ring-foreground/15"
                    : "text-foreground/65 hover:bg-foreground/10 hover:text-foreground/85",
                )}
              >
                <MessageCircle size={14} className="shrink-0" />
                <span className="flex-1">{localizeUi("ui.game.gameinput.talkToGm")}</span>
                {addressMode === "gm" && (
                  <span className="text-[0.625rem] uppercase tracking-wide">{localizeUi("ui.game.gameinput.on")}</span>
                )}
              </button>
            </div>
          )}
          <button
            ref={addressButtonRef}
            onClick={() => setAddressMenuOpen((open) => !open)}
            className={cn(
              "shrink-0 rounded-lg p-1 transition-all active:scale-90 sm:p-1.5",
              addressMode === "party"
                ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20 hover:bg-foreground/15"
                : addressMode === "gm"
                  ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20 hover:bg-foreground/15"
                  : "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70",
            )}
            title={
              addressMode === "party"
                ? localizeUi("ui.game.gameinput.chooseWhoToAddressCurrentlyParty")
                : addressMode === "gm"
                  ? localizeUi("ui.game.gameinput.chooseWhoToAddressCurrentlyGm")
                  : localizeUi("ui.game.gameinput.chooseWhoToAddress")
            }
            aria-haspopup="menu"
            aria-expanded={addressMenuOpen}
          >
            <MessageSquare size={18} />
          </button>
        </div>

        <textarea
          data-chat-composer
          ref={inputRef}
          value={text}
          onChange={(e) => {
            const cursor = e.target.selectionStart;
            updateText(e.target.value);
            requestAnimationFrame(() => {
              inputRef.current?.setSelectionRange(cursor, cursor);
            });
            // Auto-grow: reset height then set to scrollHeight
            const el = e.target;
            el.style.height = "auto";
            el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            sessionConcluded
              ? t("game.input.sessionConcluded")
              : isStreaming
                ? t("game.input.prepareNextMove")
                : addressMode === "party"
                  ? t("game.input.sayToParty")
                  : addressMode === "gm"
                    ? t("game.input.sayToGm")
                    : pendingMoveLabel
                      ? t("game.input.onArrival")
                      : t("game.input.default")
          }
          disabled={draftDisabled}
          rows={1}
          className="min-w-0 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm leading-normal text-foreground outline-none placeholder:text-foreground/30 disabled:opacity-50"
          style={{ minHeight: 36, maxHeight: 120 }}
        />

        {sessionConcluded && onStartNewSession && (
          <button
            type="button"
            onClick={onStartNewSession}
            disabled={startNewSessionPending}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-foreground/10 px-2 text-xs font-medium text-foreground/75 ring-1 ring-foreground/20 transition-colors hover:bg-foreground/15 disabled:cursor-not-allowed disabled:opacity-50 sm:px-3"
            title={t("game.input.startNewSession")}
            aria-label={t("game.input.startNewSession")}
          >
            {startNewSessionPending ? <Spinner size="sm" /> : <Play size={14} />}
            <span className="hidden sm:inline">{t("game.input.startNewSession")}</span>
          </button>
        )}

        {queuedDice && (
          <div className="flex items-center self-stretch rounded-lg border border-foreground/10 bg-foreground/10 px-2 text-xs text-foreground/70">
            🎲 {queuedDice}
            <button
              type="button"
              onClick={() => setQueuedDice(null)}
              className="ml-1 text-foreground/45 transition-colors hover:text-foreground/80"
              title={t("game.input.clearQueuedRoll")}
            >
              ✕
            </button>
          </div>
        )}

        {/* Right: Dice, Emoji (desktop), Send */}
        {riskyInterrupt && !queuedDice && (
          <span className="hidden text-[0.625rem] font-medium uppercase tracking-wide text-red-300/80 sm:inline">
            {localizeUi("ui.game.gameinput.usingDiceRecommended")}
          </span>
        )}
        {forceInterrupt && (
          <span
            className="hidden text-[0.625rem] font-medium uppercase tracking-wide sm:inline"
            style={{ color: "#20C20E", opacity: 0.9 }}
          >
            {localizeUi("ui.game.gameinput.forceInterrupting")}
          </span>
        )}
        <button
          type="button"
          onClick={() => setShowDice(!showDice)}
          className={cn(
            "shrink-0 rounded-lg p-1 transition-all active:scale-90 sm:p-1.5",
            showDice
              ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20 hover:bg-foreground/15"
              : "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70",
            riskyInterrupt &&
              !queuedDice &&
              "animate-pulse text-red-300 ring-1 ring-red-400/60 shadow-[0_0_12px_-2px_rgba(248,113,113,0.85)] hover:text-red-200",
          )}
          title={
            riskyInterrupt && !queuedDice
              ? localizeUi("ui.game.gameinput.rollDiceRecommendedForAnInterruptAttempt")
              : localizeUi("ui.game.gameinput.rollDice")
          }
        >
          <Dices size={18} />
        </button>

        <div className="relative hidden sm:block">
          <button
            type="button"
            ref={emojiButtonRef}
            onClick={() => setEmojiOpen((v) => !v)}
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full transition-colors",
              emojiOpen
                ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20"
                : "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70",
            )}
            title={t("chat.input.emoji")}
          >
            <Smile size={18} />
          </button>
          <EmojiPicker
            popupClassName="mari-chat-style-surface mari-chat-input-popup"
            open={emojiOpen}
            onClose={() => setEmojiOpen(false)}
            onSelect={handleEmojiSelect}
            anchorRef={emojiButtonRef}
            containerRef={inputBarRef}
          />
        </div>

        {draftKey && (
          <button
            type="button"
            onClick={() => void handleGenerateMove()}
            disabled={disabled && !isGeneratingMove}
            aria-label={isGeneratingMove ? "Stop writing my move" : "Generate my move"}
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all duration-200 active:scale-90",
              !disabled || isGeneratingMove
                ? "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70"
                : "text-foreground/25",
            )}
            title={
              isGeneratingMove
                ? "Stop"
                : "Generate my move (words in the box steer it; nothing is sent until you send)"
            }
          >
            {isGeneratingMove ? <Square size={16} /> : <WandSparkles size={18} />}
          </button>
        )}

        {showDraftTranslateButton && (
          <button
            type="button"
            onClick={() => void handleTranslateDraft()}
            disabled={disabled || !text.trim() || isTranslatingDraft}
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all duration-200 active:scale-90",
              !disabled && text.trim() && !isTranslatingDraft
                ? "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70"
                : "text-foreground/25",
            )}
            title={t("chat.input.translateDraft")}
          >
            {isTranslatingDraft ? <Spinner size="lg" /> : <Languages size={18} />}
          </button>
        )}

        {speechToTextEnabled && (
          <SpeechToTextButton
            disabled={disabled}
            onTranscript={handleSpeechTranscript}
            className="!h-8 !w-8"
            iconSize={18}
          />
        )}

        <button
          type="button"
          onClick={() => void handleSend()}
          disabled={
            disabled ||
            rollingQueuedDice ||
            (!text.trim() &&
              attachments.length === 0 &&
              !(pendingMoveLabel && addressMode === "scene") &&
              !canSubmitSpatialMove &&
              !queuedDice)
          }
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all duration-200 active:scale-90",
            (text.trim() ||
              attachments.length > 0 ||
              (pendingMoveLabel && addressMode === "scene") ||
              canSubmitSpatialMove ||
              queuedDice) &&
              !disabled &&
              !rollingQueuedDice
              ? "text-foreground/70 hover:bg-foreground/10 hover:text-foreground/90"
              : "text-foreground/25",
          )}
          aria-label={t("game.input.sendTurn")}
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  );
}
