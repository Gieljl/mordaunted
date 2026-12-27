import * as React from "react";
import { Sign } from "./Sign";

/**
 * What belongs to the battle and is read beside the map: the chat, the discard pile, a card's details and Forces.
 * It slides up over the foot of the map (Slide.tsx), one at a time, and the rest of the map stays in sight and in use:
 * a tap on it, Escape or the cross puts the sheet away. On a wide screen the chat lies in the column beside the map.
 * What stops the game is a popup (Modal.tsx).
 */
export function Sheet({ title, tools, className, onClose, children }: {
  title: string;
  /** Small buttons in its head, before the cross. */
  tools?: React.ReactNode;
  className?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className={`md-panel md-sheet${className ? ` ${className}` : ""}`} aria-label={title}>
      <header>
        <h2>{title}</h2>
        {tools}
        <button className="md-icon" onClick={onClose} aria-label="Close" title="Close">
          <Sign of="close" />
        </button>
      </header>
      <div className="md-sheet-body">{children}</div>
    </section>
  );
}
