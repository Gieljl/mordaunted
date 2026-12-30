/** @jsxImportSource ./words */
// The dice of an attack, drawn the same way everywhere: in the rulebook, the
// tutorial, the action panel and the banner over the map. The defence is a sum
// in the map's own shapes (the armour shield of a token, the cover shield of a
// tile, a hex for the distance) that makes the number each die needs; a die is
// red where it hits (Die.tsx). DiceRoll.tsx throws them.

import * as React from "react";
import { Die } from "./Die";
import { DIE } from "./engine/data";
import { isHit } from "./engine/engine";

/**
 * Armour + cover + distance = the number each die needs. With `mini` it is one
 * small line without the names under the shapes (they are in its title).
 */
export function DefenceSum({
  armour,
  cover,
  dist,
  terrain = "cover",
  mini = false,
  ranged = true,
}: {
  armour: number;
  cover: number;
  dist: number;
  terrain?: string;
  mini?: boolean;
  /** Distance counts: not against a siege engine's Blast, where the sum has no distance term. */
  ranged?: boolean;
}) {
  const need = armour + cover + (ranged ? dist : 0);
  const said = `${need} or more needed, or a 0: armour ${armour} + ${terrain} ${cover}` + (ranged ? ` + distance ${dist}` : ", no distance");
  const term = (box: React.ReactNode, name: string) => (
    <span className="md-sum-term">
      {box}
      {!mini && <small>{name}</small>}
    </span>
  );
  return (
    <span className={mini ? "md-sum md-sum-mini" : "md-sum"} role="img" aria-label={said} title={mini ? said : undefined}>
      {term(<span className="md-shieldbox">{armour}</span>, "armour")}
      <span className="md-sum-op">+</span>
      {term(<span className="md-shieldbox md-coverbox">{cover}</span>, terrain)}
      {ranged && (
        <>
          <span className="md-sum-op">+</span>
          {term(<span className="md-hexbox">{dist}</span>, "distance")}
        </>
      )}
      <span className="md-sum-op">=</span>
      {term(<span className="md-needbox">{need}+</span>, "needed")}
    </span>
  );
}

/** The ten faces of a d10, the ones that hit in red. */
export function DieFaces({ need }: { need: number }) {
  const hits = Array.from({ length: DIE }, (_, r) => r).filter((r) => isHit(r, need));
  return (
    <span className="md-faces" role="img" aria-label={`With ${need} needed, these faces hit: ${hits.join(", ")}`}>
      {Array.from({ length: DIE }, (_, r) => (
        <Die key={r} small value={r} state={isHit(r, need) ? "hit" : "miss"} />
      ))}
    </span>
  );
}

/** Rolled dice, red where they hit. */
export function Dice({ rolls, need }: { rolls: number[]; need: number }) {
  return (
    <span className="md-dice" role="img" aria-label={`Rolled ${rolls.join(", ")}`}>
      {rolls.map((r, i) => (
        <Die key={i} value={r} state={isHit(r, need) ? "hit" : "miss"} />
      ))}
    </span>
  );
}
