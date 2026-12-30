import * as React from "react";

/** What the emblems of every world are drawn with: the three tones (emblems.tsx explains them), a star, and a shape with its mirror image. */
type Tone = React.SVGProps<SVGPathElement> & React.SVGProps<SVGCircleElement> & React.SVGProps<SVGPolygonElement> & React.SVGProps<SVGEllipseElement>;
export interface Tones {
  /** The lit side, the shaded side, and the cuts. */
  l: Tone;
  m: Tone;
  d: Tone;
  /** Lines: limbs, a bow's stave, beams, strings; and cut lines. */
  arm: Tone;
  bow: Tone;
  beam: Tone;
  string: Tone;
  cut: Tone;
}
const tones = (lit: string, shaded: string, cut: string): Tones => {
  const line = (stroke: string, strokeWidth: number) => ({ fill: "none", stroke, strokeWidth, strokeLinecap: "round", strokeLinejoin: "round" }) as const;
  return {
    l: { fill: lit },
    m: { fill: shaded },
    d: { fill: cut },
    arm: line(lit, 9),
    bow: line(lit, 9),
    beam: { ...line(lit, 7), strokeLinecap: "butt" },
    string: line(lit, 5),
    cut: line(cut, 4.5),
  };
};
/** In a mask: white shows the color whole, grey thins it, black leaves the ground. */
export const CARVED = tones("#fff", "#b4b4b4", "#000");
/** In one tone, for the smallest marks on the map. */
export const FLAT = tones("currentColor", "currentColor", "none");

export type Drawn = { t: Tones };
export type Drawing = (props: Drawn) => React.ReactElement;

export const star = (cx: number, cy: number, r: number, inner: number, n = 8) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const q = i % 2 ? inner : r;
    return `${(cx + Math.cos(a) * q).toFixed(1)},${(cy + Math.sin(a) * q).toFixed(1)}`;
  }).join(" ");
export const Mirror = ({ children }: { children: React.ReactNode }) => (
  <>
    {children}
    <g transform="matrix(-1 0 0 1 100 0)">{children}</g>
  </>
);
