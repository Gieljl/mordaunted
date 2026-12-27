// The feedback form: a few words from the player become an issue in the
// game's GitHub repository. The server creates it (no GitHub account needed);
// without the server, GitHub's own form opens with the text filled in.

import * as React from "react";
import { OnlineError, SERVER, api } from "./online";

export const FEEDBACK_REPO = "Gieljl/mordaunted";

type Kind = "bug" | "idea" | "other";
const KINDS: Array<{ id: Kind; name: string; hint: string }> = [
  { id: "bug", name: "Bug", hint: "What happened, and what did you expect?" },
  { id: "idea", name: "Idea", hint: "What would make the game better?" },
  { id: "other", name: "Other", hint: "Anything you would like to tell us." },
];
const TITLES: Record<Kind, string> = { bug: "Bug", idea: "Idea", other: "Feedback" };
const LABELS: Record<Kind, string> = { bug: "bug", idea: "enhancement", other: "question" };

/** GitHub's own new-issue form, filled in (needs a GitHub account). */
function githubUrl(kind: Kind, message: string, details: Record<string, string | number>) {
  const first = message.split("\n")[0].slice(0, 60);
  const table = Object.entries(details)
    .map(([k, v]) => `| ${k} | ${String(v).replace(/\|/g, "\\|")} |`)
    .join("\n");
  const body = `${message}${table ? `\n\n| | |\n| --- | --- |\n${table}` : ""}`;
  const q = new URLSearchParams({ title: `${TITLES[kind]}: ${first}`, body: body.slice(0, 6000), labels: LABELS[kind] });
  return `https://github.com/${FEEDBACK_REPO}/issues/new?${q}`;
}

/** A speech bubble with a pen stroke. */
export function FeedbackIcon({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none", verticalAlign: "-0.2em" }}>
      <path d="M4 5.5h16v10H10l-4.5 4v-4H4z" />
      <path d="M8 9.5h8M8 12.5h5" strokeWidth="1.5" />
    </svg>
  );
}

/** The server's names for the details shown to the player. */
const CONTEXT_KEYS: Record<string, string> = {
  Screen: "screen",
  Mode: "mode",
  Battlefield: "battlefield",
  Round: "round",
  Phase: "phase",
  View: "view",
  Viewport: "viewport",
  Browser: "userAgent",
};
const toContext = (details: Record<string, string | number>) =>
  Object.fromEntries(Object.entries(details).flatMap(([k, v]) => (CONTEXT_KEYS[k] ? [[CONTEXT_KEYS[k], v]] : [])));

export function FeedbackForm({ details, onClose }: { details: Record<string, string | number>; onClose: () => void }) {
  const [kind, setKind] = React.useState<Kind>("bug");
  const [message, setMessage] = React.useState("");
  const [withDetails, setWithDetails] = React.useState(true);
  const [website, setWebsite] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fallback, setFallback] = React.useState(!SERVER);
  const [sent, setSent] = React.useState<{ number: number; url: string } | null>(null);
  const context = withDetails ? details : {};
  const ok = message.trim().length >= 3;

  if (sent) {
    return (
      <div className="md-feedback">
        <p>
          Thank you! Your feedback is now issue{" "}
          <a href={sent.url} target="_blank" rel="noreferrer">
            #{sent.number}
          </a>{" "}
          on GitHub.
        </p>
        <div className="md-row">
          <button className="md-btn md-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    );
  }

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      setSent(await api.feedback({ kind, message: message.trim(), context: toContext(context), website }));
    } catch (e) {
      const status = e instanceof OnlineError ? e.status : 0;
      setError(e instanceof Error ? e.message : "Your feedback could not be sent.");
      // Not set up, or the server is out of reach: offer GitHub's own form.
      if (status === 0 || status === 503 || status >= 500) setFallback(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="md-feedback">
      <div className="md-seg" role="group" aria-label="Kind of feedback">
        {KINDS.map((k) => (
          <button key={k.id} aria-pressed={kind === k.id} className={kind === k.id ? "md-seg-on" : undefined} onClick={() => setKind(k.id)}>
            {k.name}
          </button>
        ))}
      </div>
      <label className="md-name">
        <span>Your feedback</span>
        <textarea
          className="md-textarea"
          value={message}
          maxLength={2000}
          rows={5}
          placeholder={KINDS.find((k) => k.id === kind)!.hint}
          onChange={(e) => setMessage(e.target.value)}
          autoFocus
        />
      </label>
      {/* Left empty by people: a field only bots fill in. */}
      <input className="md-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
      {Object.keys(details).length > 0 && (
        <label className="md-check">
          <input type="checkbox" checked={withDetails} onChange={(e) => setWithDetails(e.target.checked)} />
          <span>
            Add game details <span className="md-muted">({Object.keys(details).join(", ").toLowerCase()})</span>
          </span>
        </label>
      )}
      <p className="md-muted md-note">Feedback becomes a public issue in the game's GitHub repository. Please leave out names, e-mail addresses and other personal details.</p>
      {error && <p className="md-error">{error}</p>}
      <div className="md-row">
        <button className="md-btn" onClick={onClose}>
          Cancel
        </button>
        {fallback && (
          <a className="md-btn" href={githubUrl(kind, message.trim(), context)} target="_blank" rel="noreferrer" aria-disabled={!ok} onClick={(e) => !ok && e.preventDefault()}>
            Open on GitHub
          </a>
        )}
        {SERVER && (
          <button className="md-btn md-primary" disabled={!ok || busy} onClick={send}>
            {busy ? "Sending…" : "Send"}
          </button>
        )}
      </div>
    </div>
  );
}

/** What every feedback report says about the device, besides the game. */
export function deviceDetails(): Record<string, string> {
  return {
    Viewport: `${window.innerWidth}×${window.innerHeight}`,
    Browser: navigator.userAgent,
  };
}
