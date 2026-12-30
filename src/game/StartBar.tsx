import * as React from "react";
import { Side } from "./engine/data";
import { SIDES, getScenario } from "./world";
import { sideInk } from "./theme";

/** At the bottom of the camp, always in sight: the battle as it is picked now, on one line, and the button that starts it. */
export function StartBar({
  scenario,
  army,
  rest,
  note,
  error,
  main,
  disabled,
  onStart,
  children,
}: {
  scenario: string;
  /** The army the player leads (null: both, pass and play). */
  army: Side | "random" | null;
  /** The level of the computer, or the time for a turn. */
  rest: string;
  /** What starting it does besides. */
  note?: string | null;
  error?: string | null;
  /** It is the main button on the screen. */
  main: boolean;
  disabled?: boolean;
  onStart: () => void;
  children: React.ReactNode;
}) {
  // "Amon Sûl – Weathertop": the first half says which one.
  const [field] = getScenario(scenario).name.split(" – ");
  return (
    <div className="md-start">
      <div className="md-start-in">
        <div className="md-start-what">
          <p className="md-start-line">
            <span>{field}</span>
            <span>
              {army !== null && <> · {army === "random" ? "Random" : <b style={{ color: sideInk(army) }}>{SIDES[army].name}</b>}</>} · {rest}
            </span>
          </p>
          {error ? (
            <p className="md-error" role="alert">
              {error}
            </p>
          ) : (
            note && <p className="md-muted md-start-note">{note}</p>
          )}
        </div>
        <button className={main ? "md-btn md-primary md-start-btn" : "md-btn md-start-btn"} disabled={disabled} onClick={onStart}>
          {children}
        </button>
      </div>
    </div>
  );
}
