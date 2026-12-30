import * as React from "react";
import { CardPicture, cardName, nameFit } from "./CardPicture";
import { Side } from "./engine/data";
import { Card } from "./engine/engine";
import { SIDES, cardDef } from "./world";

/** A card in the hand. */
export function CardFace({ card, side, selected, tag, dim, away, onClick }: { card: Card; side: Side; selected?: boolean; tag?: string; dim?: boolean; /** It is on its way here, and its place is free for it. */ away?: boolean; onClick?: () => void }) {
  const def = cardDef(card.type, side);
  const style = { "--side": SIDES[side].color, ...(away ? { visibility: "hidden" } : {}) } as React.CSSProperties;
  return (
    <button
      className={`md-card md-role-${def.role}${selected ? " md-card-sel" : ""}${dim ? " md-card-dim" : ""}`}
      style={style}
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`${def.name}, initiative ${def.initiative}`}
      title={tag ? `${def.name}: ${tag.toLowerCase()}` : `${def.name} · initiative ${def.initiative}${def.actions.length ? ` · ${def.actions.map((a) => a.name).join(", ")}` : " · no actions"}`}
      data-card={card.type}
      data-id={card.id}
    >
      <span className="md-card-top">
        <CardPicture type={card.type} side={side} />
        <span className="md-init">{def.initiative}</span>
      </span>
      <span className="md-card-name" style={nameFit(def.name)}>{cardName(def.name)}</span>
      {tag && <span className="md-card-tag">{tag}</span>}
    </button>
  );
}
