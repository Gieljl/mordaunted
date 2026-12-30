// One ten-sided die, drawn as it lies or rolls (d10.ts). The same die everywhere: thrown over the battlefield, in History,
// the rulebook and the tutorial (style/dice.css).
import { type Turn, facesOf, lying } from "./d10";

/**
 * `state`: it rolls, it lies and hits, or it lies and does not. Once it lies, only the number that counts is left on it.
 * `small`: beside or between words, where its number needs the whole face to be read.
 */
export function Die({ value, turn, state = "miss", small }: { value: number; turn?: Turn; state?: "rolls" | "hit" | "miss"; small?: boolean }) {
  const faces = facesOf(turn ?? lying(value)).map((f) => ({ ...f, at: f.points.map((p) => p.map((n) => n.toFixed(3)).join()).join(" ") }));
  return (
    <svg className={`md-die md-die-${state}`} viewBox="-1.16 -1.16 2.32 2.32" aria-hidden="true">
      {state === "hit" && faces.map((f) => <polygon key={f.value} className="md-die-rim" points={f.at} />)}
      {faces.map((f) => (
        <g key={f.value} className={`md-die-light${f.light}`}>
          <polygon points={f.at} />
          {/* Lying, the numbers on its sides would only be read along with the one that counts. */}
          {!f.edge && (state === "rolls" || f.value === value) && (
            <text transform={`matrix(${f.text})`} y={small ? 0.33 : 0.25} fontSize={small ? 1 : 0.74} textAnchor="middle">
              {f.value}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
