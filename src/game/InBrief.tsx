/** @jsxImportSource ./words */
// The game in one strip: a bid, an order, a hit and a banner, by one unit that
// marches along a row of hexes. Drawn with the cards, tiles and tokens of the
// battle itself. The homepage and the rulebook ("The rules in brief") show it.

import * as React from "react";
import { PrintedCard } from "./CardPicture";
import { PennantIcon } from "./Glyph";
import { HexTile, TokenArt } from "./MapView";
import type { CardType, Side, Terrain, UnitId } from "./engine/data";

/** Each picture is exactly two hexes wide: beside each other they are one row of hexes, on which the unit marches on. */
const SCALE = 0.96;
const STEP = (Math.sqrt(3) * 40 + 4) * SCALE;
const [W, H] = [2 * STEP, 112];
const HEXES = [STEP / 2, STEP * 1.5];
/** The middle of the row; above it there is room for what stands out over the hexes. */
const ROW = H - 41 * SCALE;

const Card = ({ x, y, turn = 0, size, side, type }: { x: number; y: number; turn?: number; size: number; side: Side; type?: CardType }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>
    <PrintedCard type={type} side={side} />
  </g>
);

const Tiles = ({ ground }: { ground: [Terrain, Terrain] }) => (
  <>
    {ground.map((terrain, i) => (
      <HexTile key={i} terrain={terrain} x={HEXES[i]} y={ROW} scale={SCALE} />
    ))}
  </>
);

const Token = ({ at, side, id, cards }: { at: 0 | 1; side: Side; id: UnitId; cards: number }) => (
  <g transform={`translate(${HEXES[at]} ${ROW - 1})`}>
    <TokenArt side={side} id={id} cards={cards} />
  </g>
);

/** A banner of the Alliance over a hex. */
const Banner = ({ at, value }: { at: 0 | 1; value: number }) => (
  <g transform={`translate(${HEXES[at] - 13} ${ROW - 58})`}>
    <PennantIcon value={value} owner={0} size={32} />
  </g>
);

/** Onto the second hex, or at the unit there. */
const Arrow = ({ way, from }: { way: "move" | "attack"; from: number }) => (
  <g className={`md-strip-${way}`}>
    <path d={`M${from} ${ROW - 1}H${HEXES[1] - 30}`} fill="none" strokeWidth="3" />
    <path d={`M${HEXES[1] - 22} ${ROW - 1}l-10 -6v12z`} stroke="none" />
  </g>
);

/** Half of a card that is torn in two, from top to bottom. */
function HalfCard({ half, ...card }: { half: "left" | "right" } & React.ComponentProps<typeof Card>) {
  const clip = `md-half-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const { x, y, turn = 0, size, side, type } = card;
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>
      <clipPath id={clip}>
        <path d={`M2 -18L-1.5 -12L1.6 -6L-1.8 0L1.4 6L-2 12L0.6 18H${half === "left" ? -14 : 14}V-18Z`} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <PrintedCard type={type} side={side} />
      </g>
    </g>
  );
}

const STEPS: { name: string; text: string; art: React.ReactNode }[] = [
  {
    name: "Bid",
    text: "Draw 4 cards, secretly bid 1. The higher number goes first.",
    art: (
      <>
        {[-22, -11, 0].map((turn, i) => (
          <React.Fragment key={turn}>
            <Card x={18 + i * 8} y={78 - i * 4} turn={turn} size={1.3} side={0} />
            <Card x={W - 18 - i * 8} y={80 - i * 4} turn={-turn} size={1.3} side={1} />
          </React.Fragment>
        ))}
        <Card x={W / 2 - 23} y={62} turn={-4} size={2} side={0} type="captain" />
        <Card x={W / 2 + 25} y={67} turn={4} size={2} side={1} type="riflesA" />
      </>
    ),
  },
  {
    name: "Give orders",
    text: "Play the other 3, one by one: a card moves its unit or attacks with it.",
    art: (
      <>
        <Tiles ground={["plains", "orchard"]} />
        <Arrow way="move" from={HEXES[0] + 14} />
        <Token at={1} side={0} id="riflesA" cards={3} />
        <Card x={HEXES[0] - 8} y={ROW - 8} turn={-5} size={1.9} side={0} type="riflesA" />
      </>
    ),
  },
  {
    name: "Lose cards",
    text: "A unit that is hit loses one of its cards for good.",
    art: (
      <>
        <Tiles ground={["farm", "village"]} />
        <Arrow way="attack" from={HEXES[0] + 24} />
        <Token at={0} side={0} id="riflesA" cards={3} />
        <Token at={1} side={1} id="riflesB" cards={1} />
        <HalfCard half="left" x={HEXES[1] + 9} y={30} turn={-12} size={1.45} side={1} type="riflesB" />
        <HalfCard half="right" x={HEXES[1] + 18} y={29} turn={14} size={1.45} side={1} type="riflesB" />
      </>
    ),
  },
  {
    name: "Raise banners",
    text: "Infantry captures objectives. Reach the goal in points and you win.",
    art: (
      <>
        <Tiles ground={["plains", "hall"]} />
        <Token at={1} side={0} id="riflesA" cards={3} />
        <Banner at={0} value={1} />
        <Banner at={1} value={2} />
      </>
    ),
  },
];

export function InBrief() {
  return (
    <div className="md-strip">
      <ol>
        {STEPS.map((step) => (
          <li key={step.name}>
            <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
              {step.art}
            </svg>
            <p>
              <b>{step.name}</b> {step.text}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
