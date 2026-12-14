// Screens for online play: create a battle, share the invite, accept an
// invite, the list of this device's online battles, and the notification
// switch. The battle itself is played on the normal game screen.

import * as React from "react";
import { SIDES, Side, getScenario, totalVp } from "./engine/data";
import { MordauntedLogo } from "./Glyph";
import {
  CLOCKS,
  Clock,
  MatchView,
  OnlineEntry,
  OnlineError,
  enablePush,
  inviteUrl,
  pushSupport,
} from "./online";

const message = (e: unknown) => (e instanceof OnlineError || e instanceof Error ? e.message : "Something went wrong.");

/** Clock and side choices for a new online battle (part of the setup screen). */
export function OnlineOptions({
  clock,
  setClock,
  side,
  setSide,
}: {
  clock: Clock;
  setClock: (c: Clock) => void;
  side: Side | "random";
  setSide: (s: Side | "random") => void;
}) {
  return (
    <>
      <h3>Time per turn</h3>
      <div className="md-choices">
        {(Object.keys(CLOCKS) as Clock[]).map((c) => (
          <button key={c} className={c === clock ? "md-choice md-choice-on" : "md-choice"} onClick={() => setClock(c)} aria-pressed={c === clock}>
            <b>{CLOCKS[c].name}</b>
            <span>{CLOCKS[c].text}</span>
          </button>
        ))}
      </div>
      <h3>Your army</h3>
      <div className="md-seg" role="group" aria-label="Your army">
        {([0, 1, "random"] as const).map((s) => (
          <button key={s} aria-pressed={s === side} className={s === side ? "md-seg-on" : undefined} onClick={() => setSide(s)}>
            {s === "random" ? "Random" : SIDES[s].name}
          </button>
        ))}
      </div>
      <p className="md-muted md-note">No account needed: you get a link to send to your opponent. Whoever lets their clock run out loses the battle.</p>
    </>
  );
}

/** Ask for notifications, with the reason when they cannot be had. */
export function PushSwitch({ entry, view, onView }: { entry: OnlineEntry; view: MatchView; onView: (v: MatchView) => void }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const support = pushSupport();
  if (view.push && support === "ok" && Notification.permission === "granted") {
    return <p className="md-muted md-note">🔔 Notifications are on for this battle on this device.</p>;
  }
  return (
    <div className="md-push">
      {support === "install" ? (
        <p className="md-note">
          🔔 To be notified when your opponent moves, add Mordaunted to your Home Screen (Share → <i>Add to Home Screen</i>) and open the battle from there.
        </p>
      ) : support === "unsupported" ? (
        <p className="md-muted md-note">This browser cannot show notifications. Keep the game open, or use another browser.</p>
      ) : support === "denied" ? (
        <p className="md-muted md-note">Notifications are blocked for this site. Allow them in your browser settings to be told when it is your turn.</p>
      ) : (
        <button
          className="md-btn md-block"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              onView(await enablePush(entry));
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          🔔 {busy ? "Turning on…" : "Notify me when my opponent moves"}
        </button>
      )}
      {error && <p className="md-error">{error}</p>}
    </div>
  );
}

/** The host waits here until the opponent accepts the invite. */
export function Lobby({ entry, view, onView, onLeave }: { entry: OnlineEntry; view: MatchView; onView: (v: MatchView) => void; onLeave: () => void }) {
  const [copied, setCopied] = React.useState(false);
  const url = entry.invite ? inviteUrl(entry.id, entry.invite) : null;
  const sc = getScenario(view.scenarioId);
  const share = async () => {
    if (!url) return;
    const text = `Join me for a battle of Mordaunted on ${sc.name} (${CLOCKS[view.clock].name}). You lead the ${SIDES[(1 - view.side) as Side].name}.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Mordaunted", text, url });
        return;
      } catch {
        /* cancelled: fall back to copying */
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      /* the link is selectable below */
    }
  };
  return (
    <div className="md-setup">
      <div className="md-setup-card">
        <h1>
          <MordauntedLogo size={44} /> Invite
        </h1>
        <p className="md-tagline">Waiting for your opponent…</p>
        <p>
          {sc.name} · {CLOCKS[view.clock].name} · you lead the <b style={{ color: SIDES[view.side].light }}>{SIDES[view.side].full}</b>.
        </p>
        <p className="md-muted md-note">Send this link to your opponent. The battle starts as soon as they accept it, and the clock starts with it. The link works once.</p>
        {url ? (
          <>
            <input className="md-invite" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
            <button className="md-btn md-primary md-block" onClick={share}>
              {copied ? "Link copied" : "Share invite link"}
            </button>
          </>
        ) : (
          <p className="md-error">The invite link is only stored on the device that created the battle.</p>
        )}
        <PushSwitch entry={entry} view={view} onView={onView} />
        <button className="md-btn md-block" onClick={onLeave}>
          ← Back to the menu
        </button>
      </div>
    </div>
  );
}

/** Someone opened an invite link. */
export function JoinScreen({
  preview,
  error,
  busy,
  onAccept,
  onCancel,
}: {
  preview: { scenarioId: string; clock: Clock; side: Side } | null;
  error: string | null;
  busy: boolean;
  onAccept: () => void;
  onCancel: () => void;
}) {
  const sc = preview ? getScenario(preview.scenarioId) : null;
  return (
    <div className="md-setup">
      <div className="md-setup-card">
        <h1>
          <MordauntedLogo size={44} /> Mordaunted
        </h1>
        <p className="md-tagline">You are called to battle</p>
        {preview && sc ? (
          <>
            <p>
              Your opponent invites you to fight on <b>{sc.name}</b>. You lead the <b style={{ color: SIDES[preview.side].light }}>{SIDES[preview.side].full}</b>.
            </p>
            <p className="md-muted md-note">
              {CLOCKS[preview.clock].name}: {CLOCKS[preview.clock].text} Control {sc.target} of {totalVp(sc)} VP at the end of a round to win.
            </p>
            <button className="md-btn md-primary md-block" disabled={busy} onClick={onAccept}>
              {busy ? "Joining…" : "Accept and play"}
            </button>
          </>
        ) : (
          !error && <p className="md-muted">Looking up the invite…</p>
        )}
        {error && <p className="md-error">{error}</p>}
        <button className="md-btn md-block" onClick={onCancel}>
          {preview ? "Not now" : "← To the menu"}
        </button>
      </div>
    </div>
  );
}

/** This device's online battles, on the setup screen. */
export function OnlineList({ games, onOpen, onForget }: { games: OnlineEntry[]; onOpen: (e: OnlineEntry) => void; onForget: (e: OnlineEntry) => void }) {
  if (!games.length) return null;
  return (
    <>
      <h3>Your online battles</h3>
      <ul className="md-online-list">
        {games.map((g) => {
          const sc = getScenario(g.scenarioId);
          const status =
            g.status === "over" ? (g.won ? "Won" : "Lost") : g.status === "waiting" ? "Waiting for opponent" : g.myMove ? "Your move" : "Their move";
          return (
            <li key={g.id}>
              <button className={g.myMove ? "md-choice md-choice-on" : "md-choice"} onClick={() => onOpen(g)}>
                <b>
                  {sc.name} · {SIDES[g.side].name}
                </b>
                <span>
                  {CLOCKS[g.clock].name} · {status}
                </span>
              </button>
              {(g.status === "over" || g.status === "waiting") && (
                <button className="md-icon" onClick={() => onForget(g)} aria-label={`Remove ${sc.name} from this list`} title="Remove from this list">
                  ✕
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
