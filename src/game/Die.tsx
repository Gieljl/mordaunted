// One ten-sided die, drawn as it lies or rolls (d10.ts).
import { type Turn, facesOf, lying } from "./d10";
import "./dice.css";

/** `state`: it rolls, it lies and hits, or it lies and does not. Once it lies, only the number that counts is left on it. */
export function Die({ turn, value, state = "rolls" }: { turn?: Turn; value: number; state?: "rolls" | "hit" | "miss" }) {
  const faces = facesOf(turn ?? lying(value)).map((f) => ({ ...f, at: f.points.map((p) => p.map((n) => n.toFixed(3)).join()).join(" ") }));
  return (
    <svg className={`die die-${state}`} viewBox="-1.16 -1.16 2.32 2.32" aria-hidden="true">
      {state === "hit" && faces.map((f) => <polygon key={f.value} className="die-rim" points={f.at} />)}
      {faces.map((f) => (
        <g key={f.value} className={`die-l${f.light}`}>
          <polygon points={f.at} />
          {!f.edge && (
            <text className={f.value === value ? undefined : "die-side"} transform={`matrix(${f.text})`} y=".25" fontSize=".74" textAnchor="middle">
              {f.value}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
