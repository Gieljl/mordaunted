/** @jsxImportSource ./words */
import * as React from "react";
import { ActIcon, type ActIconKind } from "./ActIcon";
import { type Side } from "./engine/data";
import { SIDES } from "./world";

/**
 * An order that waits for Confirm, on a playing card: where the open card has its picture, this one has the sign and
 * the name of the order, with who carries it out. Under it stand its words: what it comes down to (`OrderLine`), and
 * what it brings with it (`OrderNote`). As low as it can be: the map is what you are looking at now.
 */
export function OrderCard({ act, side, role, name, who, back, confirm, above, children }: {
  act: ActIconKind;
  side: Side;
  /** The kind of card it is on (cards.css): a command is on darker card. */
  role?: string;
  name: string;
  /** The unit or the command on the card that gives the order. */
  who: string;
  /** The way out of it. */
  back: { label: string; title: string; onClick: () => void };
  /** The order is given; with a `label` of its own while something else is to be done first. */
  confirm: { label?: string; title: string; disabled: boolean; onClick: () => void };
  /** What there is to choose from on the card itself, between the order and its words. */
  above?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className={`md-panel md-open md-order${role ? ` md-role-${role}` : ""}`} style={{ "--side": SIDES[side].color } as React.CSSProperties}>
      <div className="md-order-top">
        <ActIcon act={act} size={48} />
        <span className="md-order-name">
          <b style={{ "--chars": name.length } as React.CSSProperties}>{name}</b>
          <span>{who}</span>
        </span>
        <button className="md-btn" onClick={back.onClick} title={back.title}>
          {back.label}
        </button>
      </div>
      {above}
      <div className="md-order-body">
        <div className="md-order-words">{children}</div>
        <div className="md-order-go">
          <button className="md-btn md-primary" disabled={confirm.disabled} onClick={confirm.onClick} data-tut="confirm" title={confirm.title}>
            {confirm.label ?? "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** What the order comes down to, or what to tap for it: one sentence. */
export const OrderLine = ({ children }: { children: React.ReactNode }) => <p>{children}</p>;
/** What it brings with it, in a sentence of its own under it. */
export const OrderNote = ({ children }: { children: React.ReactNode }) => <p className="md-order-note">{children}</p>;
