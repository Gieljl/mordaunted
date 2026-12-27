import * as React from "react";
import { useDialogFocus } from "./dialogFocus";
import { useTurnFocus } from "./turnFocus";

/**
 * A panel that slides in over the map (from the bottom or the left) and slides
 * back out when closed. While it slides out it keeps showing its last content.
 * With a name (`dialog`) it is a sheet to read or type in: the keyboard goes into it, and stays there until it closes.
 * Without one it asks for an order.
 */
export function Slide({ show, from, className, dialog, children }: { show: boolean; from: "bottom" | "left"; className?: string; dialog?: string; children?: React.ReactNode }) {
  const box = React.useRef<HTMLDivElement>(null);
  useDialogFocus(box, show && !!dialog);
  useTurnFocus(box, show && !dialog ? 0 : null);
  const last = React.useRef<React.ReactNode>(children);
  if (show) last.current = children;
  const [mounted, setMounted] = React.useState(show);
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (show) {
      setMounted(true);
      let inner = 0;
      const outer = requestAnimationFrame(() => {
        inner = requestAnimationFrame(() => setOpen(true));
      });
      return () => {
        cancelAnimationFrame(outer);
        cancelAnimationFrame(inner);
      };
    }
    setOpen(false);
    const t = window.setTimeout(() => setMounted(false), 280);
    return () => window.clearTimeout(t);
  }, [show]);
  if (!mounted && !show) return null;
  return (
    <div
      ref={box}
      className={`md-slide md-slide-${from}${open && show ? " md-slide-open" : ""}${className ? ` ${className}` : ""}`}
      aria-hidden={!show}
      {...(dialog ? { role: "dialog", "aria-modal": true, "aria-label": dialog, tabIndex: -1 } : {})}
    >
      {show ? children : last.current}
    </div>
  );
}
