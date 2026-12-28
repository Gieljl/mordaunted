import * as React from "react";
import { ClockPicker, NameField, useBoard } from "./OnlineScreens";
import { storedCampChoice } from "./campChoice";
import { getScenario } from "./engine/data";
import { CLOCKS, Clock, OnlineEntry, OpenBattle, api } from "./online";
import { useOffline } from "./offline";

/** What Find players comes to: a battle to take, my own that waits already, or a new one for the board. */
export type Found = { take: OpenBattle } | { mine: OnlineEntry } | { post: Clock };

/** Whoever has waited longest for a battle at this pace, of the players on the board (which has the newest first). */
export function findOn(board: OpenBattle[], own: OnlineEntry[], clock: Clock): Found {
  const mine = new Set(own.map((e) => e.id));
  const take = board.filter((g) => g.clock === clock && !mine.has(g.id)).at(-1);
  if (take) return { take };
  const waits = own.find((e) => e.open && e.status === "waiting" && !e.gone && e.clock === clock);
  return waits ? { mine: waits } : { post: clock };
}

/**
 * Find players, from the homepage and the waiting room: one question, the pace, and then the battle of whoever waits
 * for an opponent, or one of your own on the board until somebody takes it.
 */
export function FindPlayers({ own, busy, error, name, setName, onFound }: { own: OnlineEntry[]; busy: boolean; error: string | null; name: string; setName: (n: string) => void; onFound: (f: Found) => void }) {
  const [clock, setClock] = React.useState<Clock>(() => storedCampChoice().clock);
  const { games, failed } = useBoard();
  const [asking, setAsking] = React.useState(false);
  const [missed, setMissed] = React.useState(false);
  const noConnection = useOffline();
  const found = games && findOn(games, own, clock);
  const pace = `${clock === "async" ? "an" : "a"} ${CLOCKS[clock].name} battle`;
  const find = async () => {
    setAsking(true);
    setMissed(false);
    try {
      // The board as it is now: the one on screen can be some seconds old.
      onFound(findOn((await api.waiting()).games, own, clock));
    } catch {
      setMissed(true);
    } finally {
      setAsking(false);
    }
  };
  const field = (id: string) => getScenario(id).name.split(" – ")[0];
  return (
    <div className="md-find">
      <NameField name={name} setName={setName} />
      <h3>Time per turn</h3>
      <ClockPicker clock={clock} setClock={setClock} />
      <p className="md-find-who" aria-live="polite">
        {noConnection
          ? "You are offline: finding players needs a connection."
          : !found
            ? failed
              ? "The waiting room cannot be reached right now."
              : "Looking who is there…"
            : "take" in found
              ? `${found.take.host ?? "A player"} waits for an opponent on ${field(found.take.scenarioId)}.`
              : "mine" in found
                ? `Nobody else waits for ${pace} now. Your battle on ${field(found.mine.scenarioId)} is on the board.`
                : `Nobody waits for ${pace} now. Your battle on ${field(storedCampChoice().scenario)} goes on the board until somebody takes it.`}
      </p>
      <button className="md-btn md-primary md-block" disabled={busy || asking || noConnection} onClick={() => void find()}>
        {busy || asking ? "Looking…" : found && "take" in found ? "See their battle" : found && "mine" in found ? "To your battle" : "Wait for an opponent"}
      </button>
      {(error || missed) && (
        <p className="md-error" role="alert">
          {error ?? "The waiting room cannot be reached right now: try again in a moment."}
        </p>
      )}
    </div>
  );
}
