import * as React from "react";
import { CardPicture, cardName } from "./CardPicture";
import { SIDES, Side, cardDef } from "./engine/data";
import { Card } from "./engine/engine";

/** A card in the hand. */
export function CardFace({ card, side, selected, tag, dim, deal, onClick }: { card: Card; side: Side; selected?: boolean; tag?: string; dim?: boolean; deal?: number; onClick?: () => void }) {
  const def = cardDef(card.type, side);
  const style = { "--side": SIDES[side].color, ...(deal !== undefined ? { "--deal": deal } : {}) } as React.CSSProperties;
  return (
    <button
      className={`md-card md-role-${def.role}${selected ? " md-card-sel" : ""}${dim ? " md-card-dim" : ""}${deal !== undefined ? " md-card-dealt" : ""}`}
      style={style}
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`${tag ? `${tag}: ` : ""}${def.name}, initiative ${def.initiative}`}
      aria-disabled={onClick ? undefined : true}
      title={tag ? `${def.name}: ${tag.toLowerCase()}` : `${def.name} · initiative ${def.initiative}${def.actions.length ? ` · ${def.actions.map((a) => a.name).join(", ")}` : " · no actions"}`}
      data-card={card.type}
      data-id={card.id}
    >
      <span className="md-card-top">
        <CardPicture type={card.type} side={side} />
        <span className="md-init">{def.initiative}</span>
      </span>
      <span className="md-card-name">{cardName(def.name)}</span>
      {tag && <span className="md-card-tag">{tag}</span>}
    </button>
  );
}
