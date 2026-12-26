// Chat between the two players of an online battle: a sheet over the map with
// the conversation, a few quick phrases for phones, and a mute switch.

import { Sign } from "../voorstel/Sign";
import { useFresh } from "../voorstel/look";
import { BellIcon } from "./Glyph";
import * as React from "react";
import { sideInk } from "./theme";
import { SIDES, Side, other } from "./engine/data";
import type { ChatMessage, MatchView } from "./online";

const QUICK = ["Good luck!", "Well played", "Nice move!", "Oops…", "Thinking…", "Good game!"];
export const CHAT_MAX = 300;

/** "14:05", or "Mon 14:05" for a line from another day. */
function stamp(at: number, now: number) {
  const d = new Date(at);
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return new Date(now).toDateString() === d.toDateString() ? time : `${d.toLocaleDateString([], { weekday: "short" })} ${time}`;
}

/** What a player is called in the chat. */
export const chatName = (view: MatchView, side: Side) => (side === view.side ? "You" : view.names?.[side] ?? SIDES[side].name);

export function ChatPanel({
  view,
  now,
  onSend,
  onMute,
  notify,
  onClose,
}: {
  view: MatchView;
  now: number;
  onSend: (text: string) => Promise<void>;
  onMute: (muted: boolean) => Promise<void>;
  /** Notifications for this battle on this device, where the device has them on. */
  notify?: { on: boolean; set: (on: boolean) => Promise<void> };
  onClose: () => void;
}) {
  const fresh = useFresh();
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const listRef = React.useRef<HTMLOListElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const foe = other(view.side);
  const muted = !!view.muted;
  const lines: ChatMessage[] = (view.chat ?? []).filter((c) => !muted || c.side === view.side);
  const hidden = (view.chat ?? []).length - lines.length;

  // Keep the newest line in sight.
  const last = lines[lines.length - 1]?.id;
  React.useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [last]);
  // Also when the keyboard makes the list shorter.
  React.useEffect(() => {
    const el = listRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const send = async (line: string) => {
    const clean = line.replace(/\s+/g, " ").trim();
    if (!clean || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSend(clean);
      if (line === text) setText("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Your message could not be sent.");
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div className="md-panel md-chat">
      <header>
        <b className="md-sheet-title">Chat with {view.names?.[foe] ?? `the ${SIDES[foe].name}`}</b>
        {notify && (
          <button
            className="md-link-btn"
            aria-pressed={notify.on}
            title={notify.on ? "Notifications for this battle are on: tap to turn them off" : "Notifications for this battle are off: tap to turn them on"}
            onClick={() => void notify.set(!notify.on).catch((e) => setError(e instanceof Error ? e.message : String(e)))}
          >
            {fresh ? <><BellIcon off={!notify.on} />{notify.on ? "On" : "Off"}</> : notify.on ? "🔔 On" : "🔕 Off"}
          </button>
        )}
        <button className="md-link-btn" onClick={() => void onMute(!muted).catch((e) => setError(e instanceof Error ? e.message : String(e)))}>
          {muted ? "Unmute" : "Mute"}
        </button>
        <button className="md-icon" onClick={onClose} aria-label="Close chat" title="Close the chat">
          <Sign of="close" />
        </button>
      </header>
      <ol className="md-chat-list" ref={listRef} aria-live="polite" aria-label="Messages">
        {lines.length === 0 && <li className="md-chat-empty">{muted ? "" : "No messages yet. Say hello!"}</li>}
        {lines.map((c, i) => {
          const mine = c.side === view.side;
          const first = i === 0 || lines[i - 1].side !== c.side;
          return (
            <li key={c.id} className={mine ? "md-chat-line md-chat-mine" : "md-chat-line"}>
              {first && (
                <span className="md-chat-who" style={{ color: sideInk(c.side) }}>
                  {chatName(view, c.side)}
                </span>
              )}
              <span className="md-chat-bubble" style={{ "--side": SIDES[c.side].color } as React.CSSProperties}>
                {c.text}
              </span>
              <time className="md-chat-time" dateTime={new Date(c.at).toISOString()}>
                {stamp(c.at, now)}
              </time>
            </li>
          );
        })}
        {muted && (
          <li className="md-chat-empty">
            You muted {view.names?.[foe] ?? "your opponent"}
            {hidden > 0 ? `: ${hidden} message${hidden === 1 ? "" : "s"} hidden` : ""}.
          </li>
        )}
      </ol>
      <div className="md-chat-quick" role="group" aria-label="Quick messages">
        {QUICK.map((q) => (
          <button key={q} disabled={busy} onClick={() => void send(q)}>
            {q}
          </button>
        ))}
      </div>
      {error && <p className="md-error">{error}</p>}
      <form
        className="md-chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
      >
        <input
          ref={inputRef}
          className="md-input"
          value={text}
          maxLength={CHAT_MAX}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write a message…"
          aria-label="Message"
          enterKeyHint="send"
          autoComplete="off"
        />
        <button className="md-btn md-primary" type="submit" disabled={busy || !text.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
