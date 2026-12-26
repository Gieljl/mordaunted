import * as React from "react";
import { FILLED, NAMED, Op } from "./filled";
import { LINE } from "./line";
import { BOARD } from "./board";

export type SetId = "nu" | "naam" | "houtsnede" | "lijn" | "bord";
let chosen: SetId = "naam";
const subs = new Set<() => void>();
export const chooseSet = (s: SetId) => ((chosen = s), subs.forEach((f) => f()));
export const useSet = () => React.useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => chosen);
export const SetScope = React.createContext<SetId | null>(null);

/** Tekent de lagen op volgorde; een snede haalt weg wat eronder ligt, zodat elke ondergrond erdoor komt. */
function Cut({ ops }: { ops: Op[] }) {
  const id = React.useId().replace(/:/g, "");
  let node: React.ReactNode = null;
  ops.forEach(([k, d, w, tf], i) => {
    if (k !== "l" && k !== "k") {
      const fill = k === "xk" ? "none" : "#000";
      node = (
        <>
          <mask id={`${id}-${i}`} maskUnits="userSpaceOnUse" x="-6" y="-6" width="60" height="60">
            <path d="M-6-6h60v60H-6z" fill="#fff" stroke="none" />
            <path d={d} transform={tf} fill={fill} stroke={w ? "#000" : "none"} strokeWidth={w || undefined} strokeLinejoin="round" strokeLinecap={k === "xk" ? "butt" : "round"} />
          </mask>
          <g mask={`url(#${id}-${i})`}>{node}</g>
        </>
      );
    }
    if (k === "x" || k === "xk") return;
    node = (
      <>
        {node}
        {k === "k" ? (
          <path d={d} transform={tf} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d={d} transform={tf} fill="currentColor" stroke="none" opacity={k === "m" ? 0.6 : 1} />
        )}
      </>
    );
  });
  return <>{node}</>;
}
const boardOps = (l: string[]): Op[] =>
  l.map((s) => {
    const d = s.slice(2);
    return s[0] === "f" ? ["l", d] : s[0] === "t" ? ["m", d] : s[0] === "x" ? ["xk", d, 3.6] : s[0] === "c" ? ["x", d] : ["k", d, 1.7];
  });

export function SetIcon({ act, name, size, set }: { act: string; name?: string; size: number; set: SetId }) {
  const p = { width: size, height: size, "aria-hidden": true, style: { flex: "none" } as const };
  if (set === "lijn")
    return (
      <svg viewBox="0 0 24 24" {...p} fill="none" stroke="currentColor" strokeWidth={size < 24 ? 2 : 1.8} strokeLinecap="round" strokeLinejoin="round">
        {LINE[act].map((d, i) => <path key={i} d={d} />)}
      </svg>
    );
  if (set === "bord")
    return (
      <svg viewBox="0 0 24 24" {...p}>
        {act === "recover" ? (
          <>
            <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3.2 2.5" />
            <Cut ops={boardOps(BOARD.recover.slice(1))} />
          </>
        ) : (
          <Cut ops={boardOps(BOARD[act])} />
        )}
      </svg>
    );
  return (
    <svg viewBox="-1 -1 50 50" {...p}>
      <Cut ops={(set === "naam" && name && NAMED[name]) || FILLED[act]} />
    </svg>
  );
}
