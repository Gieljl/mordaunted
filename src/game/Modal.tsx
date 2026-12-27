// Every popup of the game, and Escape, which closes what lies on top.

import * as React from "react";
import { Sign } from "./Sign";
import { useDialogFocus } from "./dialogFocus";

/**
 * Escape closes what lies on top: the newest dialog first (the menu too), then a panel or a choice on the map.
 * Each layer that Escape can close registers here while it is on screen; the last one registered answers.
 */
const escapeStack: React.MutableRefObject<(() => boolean) | undefined>[] = [];
if (typeof window !== "undefined")
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    for (let i = escapeStack.length - 1; i >= 0; i--) {
      if (escapeStack[i].current?.()) {
        e.preventDefault();
        return;
      }
    }
  });
/** Let Escape call close (which says whether it closed anything) while this component is on screen. */
export function useEscape(close: (() => boolean) | undefined) {
  const ref = React.useRef(close);
  ref.current = close;
  React.useEffect(() => {
    escapeStack.push(ref);
    return () => {
      const i = escapeStack.indexOf(ref);
      if (i >= 0) escapeStack.splice(i, 1);
    };
  }, []);
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose?: () => void; children: React.ReactNode; wide?: boolean }) {
  useEscape(onClose && (() => (onClose(), true)));
  const box = React.useRef<HTMLDivElement>(null);
  useDialogFocus(box);
  return (
    <div className="md-backdrop" onClick={onClose}>
      <div ref={box} className={wide ? "md-modal md-modal-wide" : "md-modal"} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          {onClose && (
            <button className="md-icon" onClick={onClose} aria-label="Close" title="Close">
              <Sign of="close" />
            </button>
          )}
        </header>
        <div className="md-modal-body">{children}</div>
      </div>
    </div>
  );
}
