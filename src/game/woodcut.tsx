import * as React from "react";

/**
 * How a woodcut is made: filled shapes in a 48x48 box, in the three tones of the emblems (emblems.tsx): the lit side,
 * the shaded side and the cuts, through which the ground shows. The actions on the cards (ActIcon.tsx) and the signs for
 * the parts of the game (Sign.tsx) are drawn so.
 */
export type Op = [kind: "l" | "m" | "h" | "x" | "k" | "xk", d: string, w?: number, tf?: string];
export const L = (d: string, tf?: string): Op => ["l", d, 0, tf]; // the lit side
export const M = (d: string, tf?: string): Op => ["m", d, 0, tf]; // the shaded side
export const H = (d: string, tf?: string, w = 4): Op => ["h", d, w, tf]; // the lit side, cut loose from what lies under it
export const X = (d: string, tf?: string): Op => ["x", d, 0, tf]; // a cut
export const K = (d: string, w = 3, tf?: string): Op => ["k", d, w, tf]; // a line
export const XK = (d: string, w = 2, tf?: string): Op => ["xk", d, w, tf]; // a cut line
export const o = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
export const at = (ops: Op[], tf: string): Op[] => ops.map(([k, d, w, t]) => [k, d, w, t ? `${tf} ${t}` : tf]);

/** Draws the layers in order. A cut takes away what lies under it, so that it shows any ground. */
export function Layers({ ops }: { ops: Op[] }) {
  const id = React.useId().replace(/:/g, "");
  let node: React.ReactNode = null;
  ops.forEach(([kind, d, width, transform], i) => {
    const line = kind === "xk";
    if (kind === "x" || kind === "xk" || kind === "h" || kind === "m") {
      node = (
        <>
          <mask id={`${id}-${i}`} maskUnits="userSpaceOnUse" x="-6" y="-6" width="60" height="60">
            <path d="M-6-6h60v60H-6z" fill="white" stroke="none" />
            <path d={d} transform={transform} fill={line ? "none" : "black"} stroke={width ? "black" : "none"} strokeWidth={width || undefined} strokeLinejoin="round" strokeLinecap={line ? "butt" : "round"} />
          </mask>
          <g mask={`url(#${id}-${i})`}>{node}</g>
        </>
      );
      if (kind !== "h" && kind !== "m") return;
    }
    node = (
      <>
        {node}
        {kind === "k" ? (
          <path d={d} transform={transform} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d={d} transform={transform} fill="currentColor" opacity={kind === "m" ? 0.6 : 1} />
        )}
      </>
    );
  });
  return <>{node}</>;
}
