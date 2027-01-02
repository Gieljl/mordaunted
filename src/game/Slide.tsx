import * as React from "react";

/**
 * A panel that slides in over the map (from the bottom or the left) and slides
 * back out when closed. While it slides out it keeps showing its last content.
 */
export function Slide({ show, from, className, children }: { show: boolean; from: "bottom" | "left" | "right"; className?: string; children?: React.ReactNode }) {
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
    <div className={`md-slide md-slide-${from}${open && show ? " md-slide-open" : ""}${className ? ` ${className}` : ""}`} aria-hidden={!show}>
      {show ? children : last.current}
    </div>
  );
}
