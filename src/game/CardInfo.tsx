/** @jsxImportSource ./words */
import * as React from "react";
import { ActStamp } from "./ActIcon";
import { SmallCard } from "./CardPicture";
import { ActChip, GiantMark } from "./Glyph";
import { CardType, FALL_BACK, HOLD, Side, UnitId, armorOf, isGiant } from "./engine/data";
import { cardDef, giantRule } from "./world";

/** A card explained: its numbers and what each of its actions does. */
export function CardInfo({ type, side }: { type: CardType; side: Side }) {
  const def = cardDef(type, side);
  return (
    <div className="md-info">
      <div className="md-info-card">
        <SmallCard type={type} side={side} width={92} />
        <div>
          <p className="md-info-stats">
            <span>
              <i className="md-initbox">{def.initiative}</i> initiative
            </span>
            {def.role === "unit" && (
              <span>
                <i className="md-shieldbox">{armorOf(type as UnitId, side)}</i> armour
              </span>
            )}
          </p>
          <p className="md-muted">{def.blurb}</p>
        </div>
      </div>
      {isGiant(type) && (
        <p className="md-giant-rule">
          <GiantMark size={20} /> {giantRule(side)}
        </p>
      )}
      <dl className="md-info-acts">
        {def.actions.map((a) => (
          <React.Fragment key={a.id}>
            <dt>
              <ActStamp act={a.id} side={side} size={34} />
              {a.name} <ActChip spec={a} />
            </dt>
            <dd>{a.text}</dd>
          </React.Fragment>
        ))}
        {/* what any card can do instead; Dread can only be discarded */}
        {[HOLD, ...(def.role === "dead" ? [] : [FALL_BACK])].map((a) => (
          <React.Fragment key={a.id}>
            <dt>
              <ActStamp act={a.id} side={side} size={34} />
              {a.name}
            </dt>
            <dd>{a.id === "hold" ? `${a.text} It comes back when your discard pile becomes your new deck.` : a.text}</dd>
          </React.Fragment>
        ))}
      </dl>
      <p className="md-muted md-info-foot">As a bid, only the initiative number counts.</p>
    </div>
  );
}
