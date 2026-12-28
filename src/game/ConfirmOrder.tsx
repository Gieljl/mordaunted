import * as React from "react";
import type { Side } from "./engine/data";
import { ActIcon, ActStamp } from "./ActIcon";
import "./confirmOrder.css";

type Act = React.ComponentProps<typeof ActIcon>["act"];
/** Proposals for the order that waits for Confirm: as it is; the stamp stays; the order printed on the card; all stamps stay. */
export const LOOKS = { now: "Nu", stamp: "De stempel blijft", print: "Het bevel op de kaart", all: "Alle stempels blijven" };
export type Look = keyof typeof LOOKS;

const asked = new URLSearchParams(location.search.length > 1 ? location.search : ((import.meta.env.VITE_TRIAL as string | undefined) ?? "")).get("confirm");
let look: Look = asked && asked in LOOKS ? (asked as Look) : "now";
const told = new Set<() => void>();
export function setLook(to: Look) {
  look = to;
  told.forEach((f) => f());
}
export const useLook = () => React.useSyncExternalStore((f) => (told.add(f), () => told.delete(f)), () => look);

/** What the order comes down to: one sentence, the sum of an attack under it, and what else it brings with it. */
export type Said = { line: React.ReactNode; sum?: React.ReactNode; note?: React.ReactNode };

export function Words({ said, children }: { said: Said; children?: React.ReactNode }) {
  return (
    <div className="co-words">
      <p>{said.line}</p>
      {said.sum}
      {said.note && <p className="co-note">{said.note}</p>}
      {children}
    </div>
  );
}

/** The order printed where the card has its picture. */
export function OrderStrip({ act, side, name, unit, onBack }: { act: Act; side: Side; name: string; unit: string; onBack: () => void }) {
  return (
    <div className={act === "fallback" || act === "recover" ? "co-strip co-strip-any" : "co-strip"}>
      <ActIcon act={act} size={48} />
      <span className="co-strip-name">
        <b>{name}</b>
        <span>{unit}</span>
      </span>
      <button className="md-btn" onClick={onBack} title="Choose another action">Back</button>
    </div>
  );
}

/** The stamp of the order, as it was on the card. */
export function OrderStamp({ act, side, name, chip }: { act: Act; side: Side; name: string; chip: React.ReactNode }) {
  return (
    <span className="md-opt co-stamp">
      <span className="md-opt-name">
        <ActStamp act={act} side={side} />
        <span>{name}</span>
        {chip}
      </span>
    </span>
  );
}
