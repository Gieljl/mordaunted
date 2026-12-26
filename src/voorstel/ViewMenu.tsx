import React from "react";
import { Sign } from "./Sign";
import { setBackView, useBackView } from "./look";

/** One button on the map, with a switch for the timeline and one for the log. */
export function ViewMenu() {
  const view = useBackView();
  const [open, setOpen] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const away = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const line = (key: "time" | "log", name: string) => (
    <button role="switch" aria-checked={view[key]} onClick={() => setBackView({ [key]: !view[key] })}>
      {name}
      <i />
    </button>
  );
  return (
    <div className="st-menu" ref={box}>
      <button aria-expanded={open} aria-label="View" title="Show or hide the timeline and the log" onClick={() => setOpen((o) => !o)}>
        <Sign of="view" size={24} />
        <span>View</span>
      </button>
      {open && (
        <div>
          {line("time", "Timeline")}
          {line("log", "Log")}
        </div>
      )}
    </div>
  );
}
