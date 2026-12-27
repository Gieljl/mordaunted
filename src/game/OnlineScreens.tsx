// Screens for online play: create a battle, share the invite, accept an
// invite (from a link or pasted in the app), carry a battle over to another
// device, the list of this device's online battles, and the notification
// switch. The battle itself is played on the normal game screen.

import * as React from "react";
import { sideInk } from "./theme";
import { REINFORCEMENTS_NOTE } from "./ReinforcementsPicker";
import { CONTROL_RULES, ControlRule, DEFAULT_CONTROL, SIDES, Side, getScenario, missionText } from "./engine/data";
import { ActStamp } from "./ActIcon";
import { BellIcon, ClockIcon, MordauntedLogo } from "./Glyph";
import { OnOff } from "./Settings";
import { setStatusShown, useStatusShown } from "./onlineStatus";
import {
  CLOCKS,
  Clock,
  LinkCode,
  MatchView,
  OnlineEntry,
  OnlineError,
  OpenBattle,
  api,
  enablePush,
  inviteUrl,
  backupUrl,
  restoreSeats,
  devicePushOn,
  disableDevicePush,
  enableDevicePush,
  listGames,
  Seat,
  isIos,
  isStandalone,
  parseLink,
  pushSupport,
  seatUrl,
  timeLeft,
  badgeCount,
  badgeGames,
  unreadChat,
} from "./online";
import { useOffline } from "./offline";
import { Sign } from "./Sign";

/**
 * Copy text to the clipboard. Where the clipboard API is not allowed, select
 * the text in `field` and try the old copy command. False when the player has
 * to copy it by hand.
 */
async function copyText(text: string, field?: HTMLInputElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* no clipboard API here: fall back to selecting the field */
  }
  if (!field) return false;
  field.focus();
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  }
}

/** A "Copy link" button's state: just copied, or copying not allowed (copy by hand). */
function useCopy(text: string | null) {
  const [copied, setCopied] = React.useState<null | "ok" | "manual">(null);
  const fieldRef = React.useRef<HTMLInputElement>(null);
  const timer = React.useRef(0);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    if (!text) return;
    const ok = await copyText(text, fieldRef.current);
    setCopied(ok ? "ok" : "manual");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(null), ok ? 2500 : 6000);
  };
  return { copied, copy, fieldRef };
}

/** Share a link through the system share sheet where there is one, else copy it. */
function useShare(text: string, url: string | null, copy: () => Promise<void>) {
  // The link goes inside the text, not in a separate url field: many apps (WhatsApp,
  // Messages, mail) keep only the text of a share and silently drop the url.
  const shareData = url ? { title: "Mordaunted", text: `${text}\n${url}` } : null;
  // The share sheet only where the browser has one (phones, Safari, Chrome on Windows and macOS).
  const canShare = !!shareData && typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare(shareData));
  const share = async () => {
    if (!shareData) return;
    try {
      await navigator.share(shareData);
    } catch (e) {
      // Closing the share sheet is not an error; anything else: copy instead.
      if ((e as Error)?.name !== "AbortError") await copy();
    }
  };
  return { canShare, share };
}

/**
 * Let the opponent back into their seat, when they lost it with their phone or by reinstalling the app:
 * a one-time link to their side of this battle. Their old link stops working once it is used.
 */
export function ReopenSeat({ entry, view }: { entry: OnlineEntry; view: MatchView }) {
  const [url, setUrl] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const { copied, copy, fieldRef } = useCopy(url);
  const foeSide = (1 - view.side) as Side;
  const foe = view.names?.[foeSide] ?? null;
  const sc = getScenario(view.scenarioId);
  const me = view.names?.[view.side];
  const { canShare, share } = useShare(`${me ?? "Your opponent"} opened your seat again in our battle of Mordaunted on ${sc.name}. This link brings you back:`, url, copy);
  const make = async () => {
    setBusy(true);
    setError(null);
    try {
      const { invite } = await api.reopen(entry);
      setUrl(inviteUrl(entry.id, invite));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <p>
        Did {foe ? <b>{foe}</b> : "your opponent"} lose this battle, for example with a new phone or by reinstalling the app? Make a link that brings them back to their seat, the{" "}
        <b style={{ color: sideInk(foeSide) }}>{SIDES[foeSide].full}</b>, with everything as it is now.
      </p>
      <p className="md-warn">Whoever opens this link plays the {SIDES[foeSide].name}. Send it only to {foe ?? "your opponent"}. It works once, and their old link stops working when it is used.</p>
      {url ? (
        <>
          <input ref={fieldRef} className="md-invite" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Link back to their seat" />
          <div className="md-invite-acts">
            {canShare && (
              <button className="md-btn md-primary" onClick={share}>
                Share the link
              </button>
            )}
            <button className={canShare ? "md-btn" : "md-btn md-primary"} onClick={copy}>
              {copied === "ok" ? <>Link copied <Sign of="check" /></> : "Copy link"}
            </button>
          </div>
          {copied === "manual" && <p className="md-muted md-note">Copying is not allowed here: the link above is selected, copy it with Ctrl+C or ⌘C.</p>}
          <p className="md-muted md-note">A new link replaces this one.</p>
        </>
      ) : (
        <div className="md-row md-row-start">
          <button className="md-btn md-primary" disabled={busy} onClick={() => void make()}>
            {busy ? "Making the link…" : "Make a link for them"}
          </button>
        </div>
      )}
      {error && <p className="md-error">{error}</p>}
    </>
  );
}

/** The name this player goes by online: stored on the device, shown to opponents. */
export function NameField({ name, setName, once }: { name: string; setName: (n: string) => void; once?: boolean }) {
  // Outside Settings the field only asks for a name not given yet; the name itself lives in Settings.
  const [ask] = React.useState(() => !once || !name.trim());
  if (!ask) return <p className="md-muted md-note">You play as <b>{name}</b>. Change your name in Settings.</p>;
  return (
    <label className="md-name">
      <span>Your name</span>
      <input
        value={name}
        maxLength={24}
        autoComplete="nickname"
        placeholder="So your opponents know who you are"
        onChange={(e) => setName(e.target.value)}
      />
    </label>
  );
}

const message = (e: unknown) => (e instanceof OnlineError || e instanceof Error ? e.message : "Something went wrong.");

/** Which army the player leads. */
export function ArmyPicker({ side, setSide }: { side: Side | "random"; setSide: (s: Side | "random") => void }) {
  return (
    <div className="md-seg" role="group" aria-label="Your army">
      {([0, 1, "random"] as const).map((s) => (
        <button key={s} aria-pressed={s === side} className={s === side ? "md-seg-on" : undefined} onClick={() => setSide(s)}>
          {s === "random" ? "Random" : SIDES[s].name}
        </button>
      ))}
    </div>
  );
}

/** "just now", "12 min", "3 h", "2 days". */
export function waitedFor(since: number, now: number): string {
  const min = Math.floor(Math.max(0, now - since) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h} h` : `${Math.floor(h / 24)} day${h < 48 ? "" : "s"}`;
}

/** The board of the waiting room: battles whose host plays any opponent. It keeps itself up to date while on screen. */
export function WaitingRoom({ own, busy, onTake, onOpenLink }: { own: OnlineEntry[]; busy: boolean; onTake: (g: OpenBattle) => void; onOpenLink: () => void }) {
  const [games, setGames] = React.useState<OpenBattle[] | null>(null);
  const [now, setNow] = React.useState(Date.now);
  /** "old": a server from before the waiting room. */
  const [failed, setFailed] = React.useState<null | "old" | "offline">(null);
  const noConnection = useOffline();
  React.useEffect(() => {
    let live = true;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      api.waiting().then(
        ({ games }) => {
          if (!live) return;
          setGames(games);
          setNow(Date.now());
          setFailed(null);
        },
        (e) => live && setFailed(e instanceof OnlineError && e.status === 404 ? "old" : "offline"),
      );
    };
    refresh();
    const t = window.setInterval(refresh, 10_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      live = false;
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const mine = new Set(own.map((e) => e.id));
  return (
    <section className="md-waiting" aria-labelledby="md-waiting">
      <header>
        <h3 id="md-waiting">Waiting room</h3>
        <button className="md-link-btn" onClick={onOpenLink}>
          Open a link
        </button>
      </header>
      {failed === "old" ? null : failed && !games ? (
        <div className="md-picture-row">
          <ActStamp act="seal" size={48} />
          <p className="md-muted md-note">
            {noConnection ? "You are offline. Online battles need a connection, a skirmish does not." : "The waiting room cannot be reached right now. Trying again every 10 seconds."}
          </p>
        </div>
      ) : !games?.length ? (
        <div className="md-picture-row">
          <ActStamp act="horn" size={48} />
          <p className="md-muted md-note">
            {games ? <>Nobody is waiting right now. Start a battle below against <i>Anyone</i>: it stands here until someone takes it.</> : "Looking who is there…"}
          </p>
        </div>
      ) : (
        <ul className="md-online-list" aria-live="polite">
          {games.map((g) => {
            const yours = mine.has(g.id);
            return (
              <li key={g.id}>
                <button className={yours ? "md-choice md-choice-done" : "md-choice"} disabled={busy || yours} onClick={() => onTake(g)}>
                  <b>{yours ? "Your battle" : (g.host ?? "Unnamed player")}</b>
                  <span>
                    {getScenario(g.scenarioId).name} · {CLOCKS[g.clock].name}
                    {g.reinforcements && " · with Reinforcements"}
                  </span>
                  <span className="md-muted">
                    <ClockIcon /> {waitedFor(g.createdAt, now)}
                  </span>
                  {yours ? (
                    <span className="md-muted">Waiting for an opponent</span>
                  ) : (
                    <span className="md-list-move">
                      Play the {SIDES[g.side].name}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** The time each player has for a turn, and what the chosen one means. */
export function ClockPicker({ clock, setClock }: { clock: Clock; setClock: (c: Clock) => void }) {
  return (
    <>
      <div className="md-seg" role="group" aria-label="Time per turn">
        {(Object.keys(CLOCKS) as Clock[]).map((c) => (
          <button key={c} aria-pressed={c === clock} className={c === clock ? "md-seg-on" : undefined} onClick={() => setClock(c)}>
            {CLOCKS[c].name}
          </button>
        ))}
      </div>
      <p className="md-muted md-note">{CLOCKS[clock].text}</p>
    </>
  );
}

/** Ask for notifications, with the reason when they cannot be had. */
export function PushSwitch({
  entry,
  view,
  onView,
  onMove,
}: {
  entry: OnlineEntry;
  view: MatchView;
  onView: (v: MatchView) => void;
  /** Carry the battle over to the installed app (iPhone and iPad keep its storage apart from the browser's). */
  onMove?: () => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const support = pushSupport();
  if (view.push && support === "ok" && Notification.permission === "granted") {
    return (
      <p className="md-muted md-note">
        <BellIcon />
        Notifications are on for this battle on this device.
      </p>
    );
  }
  return (
    <div className="md-push">
      {support === "install" ? (
        <>
          <p className="md-note">
            <BellIcon />
            On iPhone and iPad, notifications only come to the Mordaunted app on your Home Screen. Add it with Share → <i>Add to Home Screen</i>
            {onMove ? ", then carry this battle over to it." : " and play from there."}
          </p>
          {onMove && (
            <button className="md-btn md-block" onClick={onMove}>
              Carry this battle over to the app
            </button>
          )}
        </>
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
          <BellIcon />
          {busy ? "Turning on…" : "Notify me when it is my move"}
        </button>
      )}
      {error && <p className="md-error">{error}</p>}
    </div>
  );
}

/** The host waits here until the opponent accepts the invite. */
export function Lobby({
  entry,
  view,
  onView,
  onLeave,
  onWithdraw,
  busy,
  error,
}: {
  entry: OnlineEntry;
  view: MatchView;
  onView: (v: MatchView) => void;
  onLeave: () => void;
  /** Call the battle off. */
  onWithdraw: () => void;
  busy: boolean;
  error: string | null;
}) {
  const url = entry.invite ? inviteUrl(entry.id, entry.invite) : null;
  const { copied, copy, fieldRef } = useCopy(url);
  /** iPhone and iPad: carry the waiting battle over to the Home Screen app, which alone gets notifications. */
  const [moving, setMoving] = React.useState(false);
  const sc = getScenario(view.scenarioId);
  const me = view.names?.[view.side];
  const text = `${me ? `${me} invites you` : "Join me"} for a battle of Mordaunted on ${sc.name} (${CLOCKS[view.clock].name}). You lead the ${SIDES[(1 - view.side) as Side].name}.`;
  const { canShare, share } = useShare(text, url, copy);
  return (
    <div className="md-setup">
      <div className="md-setup-card">
        <h1>
          <MordauntedLogo size={44} /> {view.open ? "Waiting room" : entry.rematchOf ? "Rematch" : "Invite"}
        </h1>
        <div className="md-picture-row md-lobby-wait">
          <ActStamp act="horn" size={96} />
          <div>
            <p className="md-tagline">Waiting for your opponent…</p>
            <p>
              {sc.name} · {CLOCKS[view.clock].name} · you lead the <b style={{ color: sideInk(view.side) }}>{SIDES[view.side].full}</b>.
            </p>
          </div>
        </div>
        {view.open ? (
          <>
            <p>Your battle is on the board. The first player to take it is your opponent, and the battle starts at once.</p>
            <p className="md-muted md-note">
              {view.clock === "realtime"
                ? "Keep this screen open: a realtime battle is only on the board while you are here."
                : "You need not wait here: the battle stays on the board for a week. Turn on notifications to hear when someone joins."}
            </p>
          </>
        ) : (
          <p className="md-muted md-note">
            {entry.rematchOf
              ? `${entry.opponent ?? "Your opponent"} sees your request in the last battle, and gets a notification if they have those on. You can send this link as well. `
              : "Send this link to your opponent. "}
            The battle starts as soon as they accept it, and the clock starts with it. The link works once. Meanwhile you can go back to your battles and start or play other ones: this one stays in your list.
          </p>
        )}
        {view.open ? null : url ? (
          <>
            <input ref={fieldRef} className="md-invite" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
            <div className="md-invite-acts">
              {canShare && (
                <button className="md-btn md-primary" onClick={share}>
                  Share invite link
                </button>
              )}
              <button className={canShare ? "md-btn" : "md-btn md-primary"} onClick={copy}>
                {copied === "ok" ? <>Link copied <Sign of="check" /></> : "Copy link"}
              </button>
            </div>
            {copied === "manual" && <p className="md-muted md-note">Copying is not allowed here: the link above is selected, copy it with Ctrl+C or ⌘C.</p>}
          </>
        ) : (
          <p className="md-error">The invite link is only stored on the device that created the battle.</p>
        )}
        <PushSwitch entry={entry} view={view} onView={onView} onMove={moving ? undefined : () => setMoving(true)} />
        {moving && (
          <div className="md-hint">
            <SeatLink entry={entry} waiting />
          </div>
        )}
        <button className="md-btn md-block" onClick={onLeave}>
          <Sign of="back" /> Back to your battles
        </button>
        {view.moves !== undefined && (
          <button className="md-btn md-block md-danger" disabled={busy} onClick={onWithdraw}>
            Call it off
          </button>
        )}
        {error && <p className="md-error">{error}</p>}
      </div>
    </div>
  );
}

/** In the browser: how to accept an invite in the installed app instead. Tapped links never open the app. */
function AppHint({ url }: { url: string }) {
  const { copied, copy } = useCopy(url);
  return (
    <div className="md-hint">
      <p>
        <b>Rather play in the Mordaunted app?</b> Links open in the browser, not in the app. Copy this invite, open the app and tap <i>Open a link</i>.
        {isIos() && " On iPhone and iPad, notifications only come to the app on your Home Screen."}
      </p>
      <div className="md-invite-acts">
        <button className="md-btn" onClick={copy}>
          {copied === "ok" ? <>Invite copied <Sign of="check" /></> : "Copy the invite"}
        </button>
      </div>
      {copied === "manual" && (
        <>
          <input className="md-invite" readOnly value={url} autoFocus onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
          <p className="md-muted md-note">Copying is not allowed here: the link above is selected, copy it by hand.</p>
        </>
      )}
    </div>
  );
}

/** Someone opened an invite link, or pasted one in the app. */
export function JoinScreen({
  preview,
  link,
  error,
  busy,
  name,
  setName,
  onAccept,
  onCancel,
}: {
  preview: { scenarioId: string; clock: Clock; side: Side; host: string | null; rejoin?: boolean; control?: ControlRule; reinforcements?: boolean } | null;
  /** The invite link itself, to copy it into the installed app. */
  link: string | null;
  error: string | null;
  busy: boolean;
  name: string;
  setName: (n: string) => void;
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
        <p className="md-tagline">{preview?.rejoin ? "Back to your battle" : "You are called to battle"}</p>
        {preview && sc ? (
          <>
            {preview.rejoin ? (
              <p>
                {preview.host ? <b>{preview.host}</b> : "Your opponent"} opened your seat again in your battle on <b>{sc.name}</b>. You lead the{" "}
                <b style={{ color: sideInk(preview.side) }}>{SIDES[preview.side].full}</b>, and everything is as you left it.
              </p>
            ) : (
              <p>
                {preview.host ? <b>{preview.host}</b> : "Your opponent"} invites you to fight on <b>{sc.name}</b>. You lead the{" "}
                <b style={{ color: sideInk(preview.side) }}>{SIDES[preview.side].full}</b>.
              </p>
            )}
            <NameField name={name} setName={setName} once />
            <p className="md-muted md-note">
              {CLOCKS[preview.clock].name}: {CLOCKS[preview.clock].text} {missionText(sc)}
            </p>
            <p className="md-muted md-note">
              <b>Control rule: {CONTROL_RULES[preview.control ?? DEFAULT_CONTROL].name}.</b> {CONTROL_RULES[preview.control ?? DEFAULT_CONTROL].text}
            </p>
            {preview.reinforcements && (
              <p className="md-muted md-note">
                <b>With Reinforcements.</b> {REINFORCEMENTS_NOTE}
              </p>
            )}
            <button className="md-btn md-primary md-block" disabled={busy} onClick={onAccept}>
              {busy ? "Joining…" : preview.rejoin ? "Take my seat back" : "Accept and play"}
            </button>
            {link && !isStandalone() && <AppHint url={link} />}
          </>
        ) : (
          !error && <p className="md-muted">Looking up the invite…</p>
        )}
        {error && <p className="md-error">{error}</p>}
        <button className="md-btn md-block" onClick={onCancel}>
          {preview ? "Not now" : <><Sign of="back" /> To your battles</>}
        </button>
      </div>
    </div>
  );
}

/**
 * Paste an invite link to accept it on this device. A tapped link opens in
 * the browser, never in the installed app, so this is the way into the app.
 * It takes a seat link too (see SeatLink).
 */
export function JoinBox({ onLink, title = "Open a link" }: { onLink: (code: LinkCode) => void; title?: string | null }) {
  const [text, setText] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const fieldRef = React.useRef<HTMLInputElement>(null);
  const canPaste = typeof navigator.clipboard?.readText === "function";
  const go = (value: string) => {
    const code = parseLink(value);
    if (code) {
      setError(null);
      onLink(code);
    } else {
      setError(value.trim() ? "That is not a Mordaunted link. Copy the whole link from the message and paste it here." : "Paste the link first.");
    }
  };
  const paste = async () => {
    let clip: string;
    try {
      clip = await navigator.clipboard.readText();
    } catch {
      setError("Pasting is not allowed here. Tap and hold the field, then choose Paste.");
      fieldRef.current?.focus();
      return;
    }
    // Whatever else is on the clipboard stays private: only an invite goes in the field.
    if (!parseLink(clip)) {
      setError("There is no Mordaunted link on the clipboard. Copy the link from the message first.");
      return;
    }
    setText(clip.trim());
    go(clip);
  };
  return (
    <div className="md-join">
      {title && <h3>{title}</h3>}
      {isStandalone() && <p className="md-muted md-note">Links you tap open in your browser, not in this app. To play here, copy the link from the message and paste it below.</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(text);
        }}
      >
        <input
          ref={fieldRef}
          className="md-invite"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData("text");
            if (!parseLink(pasted)) return;
            e.preventDefault();
            setText(pasted.trim());
            go(pasted);
          }}
          placeholder="Paste an invite, seat or backup link"
          aria-label="Link to open"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
        />
        <div className="md-invite-acts">
          {canPaste && (
            <button type="button" className="md-btn" onClick={paste}>
              Paste
            </button>
          )}
          <button type="submit" className="md-btn md-primary">
            Open
          </button>
        </div>
      </form>
      {error && <p className="md-error">{error}</p>}
    </div>
  );
}

/**
 * This player's own seat link, to go on with a battle in the installed app or
 * on another device. The server keeps notifications for each device apart.
 */
export function SeatLink({ entry, waiting }: { entry: OnlineEntry; waiting?: boolean }) {
  const url = seatUrl(entry, waiting);
  const { copied, copy, fieldRef } = useCopy(url);
  return (
    <>
      <p>
        {isStandalone() ? "To go on with this battle on another phone, tablet or computer" : "To go on with this battle in the Mordaunted app, or on another phone, tablet or computer"},
        copy this link and open it there with <i>Open a link</i> (on the Online tab, or in Settings). On a computer you can also open it in the browser. The battle stays here too.
      </p>
      <input ref={fieldRef} className="md-invite" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Link to your seat in this battle" />
      <div className="md-row md-row-start">
        <button className="md-btn md-primary" onClick={copy}>
          {copied === "ok" ? <>Link copied <Sign of="check" /></> : "Copy link"}
        </button>
      </div>
      {copied === "manual" && <p className="md-muted md-note">Copying is not allowed here: the link above is selected, copy it with Ctrl+C or ⌘C.</p>}
      <p className="md-warn">This link is your seat in the battle: whoever opens it plays your side. Keep it to yourself and never send it to your opponent.</p>
    </>
  );
}

/** Someone opened their own seat link (or pasted it): go on with that battle on this device. */
export function SeatScreen({
  view,
  error,
  busy,
  onOpen,
  onCancel,
}: {
  view: MatchView | null;
  error: string | null;
  busy: boolean;
  onOpen: () => void;
  onCancel: () => void;
}) {
  const sc = view ? getScenario(view.scenarioId) : null;
  const foe = view ? view.names?.[(1 - view.side) as Side] : null;
  return (
    <div className="md-setup">
      <div className="md-setup-card">
        <h1>
          <MordauntedLogo size={44} /> Mordaunted
        </h1>
        <p className="md-tagline">Your battle, on this device</p>
        {view && sc ? (
          <>
            <p>
              Your battle {foe ? <>against <b>{foe}</b> </> : ""}on <b>{sc.name}</b>, where you lead the <b style={{ color: sideInk(view.side) }}>{SIDES[view.side].full}</b>
              {view.status === "over" ? ". It is over." : view.status === "waiting" ? ". It still waits for your opponent to accept the invite." : "."}
            </p>
            <p className="md-muted md-note">The battle stays on your other device too: play it on whichever you like. Turn on notifications on each device where you want them.</p>
            <button className="md-btn md-primary md-block" disabled={busy} onClick={onOpen}>
              {busy ? "Opening…" : "Play it here"}
            </button>
          </>
        ) : (
          !error && <p className="md-muted">Looking up the battle…</p>
        )}
        {error && <p className="md-error">{error}</p>}
        <button className="md-btn md-block" onClick={onCancel}>
          {view ? "Not now" : <><Sign of="back" /> To your battles</>}
        </button>
      </div>
    </div>
  );
}

/** This device's online battles, your move first. */
export function OnlineList({
  games,
  now,
  current,
  title = "Your online battles",
  onOpen,
  onForget,
}: {
  games: OnlineEntry[];
  now: number;
  /** The battle on screen right now, if any. */
  current?: string;
  title?: string;
  onOpen: (e: OnlineEntry) => void;
  onForget: (e: OnlineEntry) => void;
}) {
  if (!games.length) return null;
  const mine = badgeCount(badgeGames(games));
  return (
    <>
      {title && (
        <h3>
          {title}
          {mine > 0 && <span className="md-badge" aria-label={`${mine} waiting for you`}>{mine}</span>}
        </h3>
      )}
      <ul className="md-online-list">
        {games.map((g) => {
          const sc = getScenario(g.scenarioId);
          const status = g.gone
            ? "No longer on the server"
            : g.status === "over"
              ? `${g.won ? "Won" : "Lost"}${g.rematch ? " · rematch?" : ""}`
              : g.status === "waiting"
                ? g.open
                  ? "In the waiting room"
                  : "Invite sent, waiting for opponent"
                : g.myMove
                  ? <>Your move{g.deadline ? <> · <ClockIcon /> {timeLeft(g.deadline, now)}</> : ""}</>
                  : "Their move";
          const here = g.id === current;
          return (
            <li key={g.id}>
              <button
                className={`md-choice${g.myMove && !g.gone ? " md-choice-on" : ""}${g.gone || g.status === "over" ? " md-choice-done" : ""}`}
                onClick={() => onOpen(g)}
                disabled={here || g.gone}
                aria-current={here ? "page" : undefined}
              >
                <b>
                  {g.opponent ? `vs ${g.opponent}` : g.status === "waiting" ? g.open ? "Open to anyone" : "Open invite" : "vs unnamed opponent"}
                  {here && <span className="md-muted"> · on screen</span>}
                </b>
                <span>
                  {sc.name} · you lead the {SIDES[g.side].name} · {CLOCKS[g.clock].name}
                </span>
                <span className={g.myMove && !g.gone ? "md-list-move" : "md-muted"}>{status}</span>
                {!here && !g.gone && unreadChat(g) && (
                  <span className="md-list-chat">
                    <Sign of="chat" size={16} /> New message
                  </span>
                )}
              </button>
              {(g.status === "over" || g.status === "waiting" || g.gone) && !here && (
                <button className="md-icon" onClick={() => onForget(g)} aria-label={`Remove the battle on ${sc.name} from this list`} title="Remove from this list">
                  <Sign of="close" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** A backup link was opened: bring its battles to this device. */
export function BackupScreen({ seats, onDone, onCancel }: { seats: Seat[]; onDone: () => void; onCancel: () => void }) {
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<{ added: number; failed: number } | null>(null);
  const n = seats.length;
  const restore = async () => {
    setBusy(true);
    setResult(await restoreSeats(seats));
    setBusy(false);
  };
  return (
    <div className="md-setup">
      <div className="md-setup-card">
        <h1>
          <MordauntedLogo size={44} /> Mordaunted
        </h1>
        <p className="md-tagline">Your battles, on this device</p>
        {result ? (
          <>
            <p>
              {result.added ? `${result.added} battle${result.added === 1 ? " is" : "s are"} on this device now.` : "No battle could be added."}
              {result.failed > 0 && ` ${result.failed} could not be found: ${result.failed === 1 ? "it has" : "they have"} ended long ago, or the seat was taken over on another device.`}
            </p>
            <p className="md-muted md-note">Turn on notifications in Settings to hear when it is your move.</p>
            <button className="md-btn md-primary md-block" onClick={onDone}>
              To my battles
            </button>
          </>
        ) : (
          <>
            <p>
              This backup holds {n} online battle{n === 1 ? "" : "s"}. Add {n === 1 ? "it" : "them"} to this device and play on where you left off.
            </p>
            <p className="md-muted md-note">Battles that are already here keep going. They stay on your other devices too.</p>
            <button className="md-btn md-primary md-block" disabled={busy} onClick={() => void restore()}>
              {busy ? "Adding…" : `Add ${n === 1 ? "this battle" : `these ${n} battles`}`}
            </button>
            <button className="md-btn md-block" onClick={onCancel}>
              Not now
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** Settings → Notifications on this device: one switch for every battle. */
function DevicePush() {
  const support = pushSupport();
  const [on, setOn] = React.useState<boolean | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    devicePushOn().then((v) => live && setOn(v), () => live && setOn(false));
    return () => {
      live = false;
    };
  }, []);
  const toggle = async (want: boolean) => {
    if (busy || want === on) return;
    setBusy(true);
    setError(null);
    try {
      if (want) await enableDevicePush();
      else await disableDevicePush();
      setOn(want);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="md-setting-row">
        <span>Notifications on this device</span>
        {support === "ok" && on !== null && <OnOff label="Notifications on this device" on={on} set={(v) => void toggle(v)} />}
      </div>
      <p className="md-muted md-note">
        {support === "install"
          ? "On iPhone and iPad, notifications only come to the Mordaunted app on your Home Screen. Add it with Share → Add to Home Screen and turn them on there."
          : support === "unsupported"
            ? "This browser cannot show notifications."
            : support === "denied"
              ? "Notifications are blocked for this site. Allow them in your browser settings."
              : "A notification tells you when it is your move in any of your battles. Turn them off for one battle in its chat."}
      </p>
      {error && <p className="md-error">{error}</p>}
    </>
  );
}

/** Settings → Back up your battles: one link with every battle on this device. */
function BackupLink() {
  const [url, setUrl] = React.useState<string | null>(null);
  const [count, setCount] = React.useState(0);
  const { copied, copy, fieldRef } = useCopy(url);
  const { canShare, share } = useShare("My Mordaunted battles: keep this link private.", url, copy);
  const games = listGames().filter((e) => !e.gone);
  if (!games.length) return <p className="md-muted md-note">No online battles on this device yet.</p>;
  return (
    <>
      <p className="md-muted">
        One link with all {games.length} of your online battles. Keep it in your notes: if you reinstall the app or get a new phone, open it with <i>Open a link</i> and every battle is back.
      </p>
      {url ? (
        <>
          <input ref={fieldRef} className="md-invite" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Backup link" />
          <div className="md-invite-acts">
            {canShare && (
              <button className="md-btn md-primary" onClick={share}>
                Share
              </button>
            )}
            <button className={canShare ? "md-btn" : "md-btn md-primary"} onClick={copy}>
              {copied === "ok" ? <>Link copied <Sign of="check" /></> : "Copy link"}
            </button>
          </div>
          {copied === "manual" && <p className="md-muted md-note">Copying is not allowed here: the link above is selected, copy it with Ctrl+C or ⌘C.</p>}
          <p className="md-muted md-note">This link holds {count} battle{count === 1 ? "" : "s"}. Make a new one after you start more battles.</p>
        </>
      ) : (
        <button
          className="md-btn"
          onClick={() => {
            setUrl(backupUrl(games));
            setCount(games.length);
          }}
        >
          Make a backup link
        </button>
      )}
      <p className="md-warn">Whoever has this link plays all your battles. Keep it to yourself.</p>
    </>
  );
}

/** Settings → Online: everything about online play on this device. */
export function OnlineSettings({ name, setName, onLink }: { name: string; setName: (n: string) => void; onLink: (code: LinkCode) => void }) {
  const status = useStatusShown();
  return (
    <>
      <section>
        <h3>Online</h3>
        <NameField name={name} setName={setName} />
        <DevicePush />
        <div className="md-setting-row">
          <span>Online status</span>
          <OnOff label="Online status" on={status} set={setStatusShown} />
        </div>
        <p className="md-muted md-note">
          {status
            ? "On: you and your opponent see whether the other has the battle open."
            : "Off: your opponent does not see whether you are online, and you do not see it of them."}
        </p>
      </section>
      <section>
        <h3>Open a link</h3>
        <p className="md-muted">An invite, your seat from another device, a link your opponent made to let you back in, or a backup.</p>
        <JoinBox title={null} onLink={onLink} />
      </section>
      <section>
        <h3>Back up your battles</h3>
        <BackupLink />
      </section>
    </>
  );
}

/** ☰ → Links for this battle: your own seat, and your opponent's. */
export function BattleLinks({ entry, view }: { entry: OnlineEntry; view: MatchView }) {
  return (
    <div className="md-settings">
      <section>
        <h3>Your seat</h3>
        <SeatLink entry={entry} waiting={view.status === "waiting"} />
      </section>
      {view.status === "playing" && (
        <section>
          <h3>Your opponent's seat</h3>
          <ReopenSeat entry={entry} view={view} />
        </section>
      )}
    </div>
  );
}
