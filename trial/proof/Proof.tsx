// The proof of the style, with its bar: which screen, the game as it is or "Uit de doos", and a switch for each choice.
import * as React from "react";
import { ActStamp, type ActIconKind } from "../../src/game/ActIcon";
import { Sign } from "../../src/game/Sign";
import { SIDES, type Side } from "../../src/game/engine/data";
import { isDark, setThemeChoice, useThemeChoice } from "../../src/game/theme";
import type { Moment } from "../main";
import { CHOICES, type Choice, SCREENS, put, read } from "./choices";
import { PRINTS, Print, SIGNS } from "./prints";

const PRINTS_SCREEN = "prints";

export function Proof({ wearing, screen, go, children }: { wearing: string; screen?: string; go: (at: Moment, taps: string[]) => void; children: React.ReactNode }) {
  useThemeChoice();
  const [shown, setShown] = React.useState(screen ?? SCREENS[0].id);
  /** The choices that are on, kept while the bar shows the game as it is now. */
  const [chosen, setChosen] = React.useState<Choice[]>(() => read(wearing === "now" ? "box" : wearing));
  const [now, setNow] = React.useState(wearing === "now");
  const [open, setOpen] = React.useState(false);
  const [about, setAbout] = React.useState<Choice>("bark");
  React.useLayoutEffect(() => put(now ? [] : chosen), [now, chosen]);

  const show = (id: string) => {
    setShown(id);
    const to = SCREENS.find((s) => s.id === id);
    if (to) go(to.at, to.taps);
  };
  const said = CHOICES.find((c) => c.id === about)!;
  return (
    <div className="proof-page">
      <div className="proof-bar">
        <div className="proof-top">
          <select aria-label="Scherm" value={shown} onChange={(e) => show(e.target.value)}>
            {SCREENS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value={PRINTS_SCREEN}>Prenten en tekens</option>
          </select>
          <div className="proof-seg" role="group" aria-label="Stijl">
            <button aria-pressed={now} onClick={() => setNow(true)}>
              Nu
            </button>
            <button aria-pressed={!now} onClick={() => setNow(false)}>
              Uit de doos
            </button>
          </div>
          <button className="proof-more" aria-expanded={open} onClick={() => setOpen(!open)}>
            Keuzes
            <Sign of={open ? "up" : "down"} size={14} />
          </button>
        </div>
        {open && (
          <div className="proof-choices">
            <div className="proof-chips">
              {CHOICES.map((c) => {
                const on = !now && chosen.includes(c.id);
                return (
                  <button
                    key={c.id}
                    aria-pressed={on}
                    onClick={() => {
                      setAbout(c.id);
                      setNow(false);
                      setChosen(CHOICES.map((x) => x.id).filter((id) => (id === c.id ? !on : chosen.includes(id))));
                    }}
                  >
                    <i>{on && <Sign of="check" size={13} />}</i>
                    {c.name}
                  </button>
                );
              })}
              <button aria-pressed={isDark()} onClick={() => setThemeChoice(isDark() ? "light" : "dark")}>
                <i>{isDark() && <Sign of="check" size={13} />}</i>
                Donker thema
              </button>
            </div>
            <p>
              <span>
                <b>{said.name}.</b> {said.says}
              </span>
              <button
                onClick={() => {
                  if ("dark" in said) setThemeChoice("dark");
                  show(said.screen);
                }}
              >
                Bekijk
              </button>
            </p>
          </div>
        )}
      </div>
      <div className="proof-game">
        {children}
        {shown === PRINTS_SCREEN && <Prints />}
      </div>
    </div>
  );
}

const STAMPS: [act: ActIconKind, side?: Side][] = [["move", 0], ["shoot", 1], ["capture", 0], ["suppress", 1], ["camp"]];

/** The five prints at the two sizes they are used in and the signs on the buttons, beside the stamps the game has. */
function Prints() {
  const ground = (side?: number) => ({ "--side": side === undefined ? "#5f4730" : SIDES[side as Side].color }) as React.CSSProperties;
  return (
    <div className="md-root proof-prints">
      <h2>Vijf prenten</h2>
      <div className="proof-row">
        {PRINTS.map((p) => (
          <figure key={p.id}>
            <span className="md-stamp proof-big" style={ground("side" in p ? p.side : undefined)}>
              <Print ops={p.ops} size={79} />
            </span>
            <figcaption>
              <b>{p.name}</b>
              {p.when}
            </figcaption>
          </figure>
        ))}
      </div>
      <h2>Tekens op de knoppen</h2>
      <div className="proof-row">
        {SIGNS.map((s) => (
          <figure key={s.id}>
            <span className="md-stamp proof-big" style={ground()}>
              <Print ops={s.ops} size={79} />
            </span>
            <figcaption>
              <b>{s.name}</b>
            </figcaption>
          </figure>
        ))}
      </div>
      <h2>De stempels van nu</h2>
      <div className="proof-row">
        {STAMPS.map(([act, side]) => (
          <figure key={act}>
            <ActStamp act={act} side={side} size={96} />
          </figure>
        ))}
      </div>
      <h2>Door elkaar, op 30 pixels</h2>
      <div className="proof-row proof-small">
        {PRINTS.map((p, i) => (
          <React.Fragment key={p.id}>
            <span className="md-stamp" style={{ ...ground("side" in p ? p.side : undefined), width: 30, height: 30 }}>
              <Print ops={p.ops} size={25} />
            </span>
            <ActStamp act={STAMPS[i][0]} side={STAMPS[i][1]} size={30} />
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}
