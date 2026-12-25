import React from "react";
import { SIDES, Side } from "./engine/data";
import type { GameState } from "./engine/engine";
import { FactionMark, Glyph } from "./Glyph";
import { sideInk } from "./theme";
import { Bit, Row, battleLog } from "./logRows";

const Text = ({ of }: { of: Bit[] }) => (
  <>
    {of.map((bit, i) =>
      bit.side === undefined ? (
        bit.text
      ) : (
        <span key={i} style={{ color: sideInk(bit.side) }}>
          {bit.text}
        </span>
      ),
    )}
  </>
);

const Score = ({ values, bold }: { values: [number, number]; bold?: Side }) => (
  <span className="bl-score">
    {([0, 1] as Side[]).map((side) => (
      <span key={side} style={{ color: sideInk(side), fontWeight: bold === side ? 700 : undefined }} aria-label={`${SIDES[side].name} ${values[side]}`}>
        <FactionMark side={side} size={14} /> {values[side]}
      </span>
    ))}
  </span>
);

function LogRow({ row }: { row: Row }) {
  if (row.bids) {
    const { values, first, tie } = row.bids;
    return (
      <li className="bl-row bl-plain">
        <span className="bl-text">
          Initiative: <b style={{ color: sideInk(first) }}>{SIDES[first].name}</b> goes first{tie && ", a tie"}
        </span>
        <Score values={values} bold={first} />
      </li>
    );
  }
  if (!row.who)
    return (
      <li className="bl-row bl-plain">
        <span className="bl-text">
          <Text of={row.what} />
        </span>
      </li>
    );
  const { roll } = row;
  return (
    <li className="bl-row">
      <span className="bl-icon" style={{ background: SIDES[row.side!].color }}>
        <Glyph type={row.type!} side={row.side!} size={24} />
      </span>
      <span className="bl-text">
        {/* A move is one line, so that attacks and captures stand out. */}
        <span>
          <b style={{ color: sideInk(row.side!) }}>{row.who}</b>
          {row.what[0]?.text === "Moves" && " moves"}
        </span>
        {row.what[0]?.text !== "Moves" && (
          <span>
            <Text of={row.what} />
          </span>
        )}
        {row.notes.map((note, i) => (
          <small key={i}>
            <Text of={note} />
          </small>
        ))}
      </span>
      {row.vp && (
        <span className="bl-roll">
          <Score values={row.vp} />
          <small>victory points</small>
        </span>
      )}
      {roll && (
        <span className={roll.result === "Miss" ? "bl-roll" : "bl-roll bl-hit"}>
          <b>{roll.result}</b>
          <small>
            {roll.dice.join(", ")} for {roll.need}+
          </small>
        </span>
      )}
    </li>
  );
}

export const BattleLog = React.memo(function BattleLog({ game }: { game: GameState }) {
  return (
    <div className="bl">
      {battleLog(game.log).map(({ round, vp, rows }) => (
        <section key={round}>
          <h3>
            Round {round}
            {vp && (
              <span className="bl-vp">
                <Score values={vp} /> VP
              </span>
            )}
          </h3>
          <ol>
            {rows.map((row, i) => (
              <LogRow key={rows.length - i} row={row} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
});
