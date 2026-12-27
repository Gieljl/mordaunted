import * as React from "react";

/**
 * Keys on a keyboard: 1 to 9 pick a card of the hand, Enter carries out the order (or the bid), F Forces,
 * L History (on a wide screen the log beside the map), U takes back the last order, ? the rulebook.
 * They go through the same buttons as a tap, so they follow the same rules.
 */
export function useBattleKeys() {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("input, textarea, select, [contenteditable]")) return;
      if (document.querySelector(".md-backdrop")) return;
      const click = (selector: string) => {
        const el = document.querySelector<HTMLButtonElement>(selector);
        if (!el || el.disabled) return false;
        el.click();
        return true;
      };
      let done = false;
      if (/^[1-9]$/.test(e.key)) {
        const cards = [...document.querySelectorAll<HTMLButtonElement>(".md-game .md-hand .md-card[aria-pressed]")];
        const card = cards[Number(e.key) - 1];
        if (card) (card.click(), (done = true));
      } else if (e.key === "Enter") {
        // A focused button answers Enter itself.
        if (t?.closest?.("button")) return;
        done = click('.md-game [data-tut="confirm"]') || click('.md-game [data-tut="bid"]');
      } else if (e.key === "f" || e.key === "F") {
        done = click('.md-game .md-forces-btn') || click('.md-game .md-dock-tabs [role="tab"]:first-child');
      } else if (e.key === "l" || e.key === "L") {
        done = click('.md-game .md-dock-tabs [role="tab"]:nth-child(2)') || click('.md-game .md-log-btn');
      } else if (e.key === "?") {
        done = click('.md-game [data-tut="rulebook"]');
      } else if (e.key === "u" || e.key === "U") {
        done = click(".md-game .md-undo-btn");
      }
      if (done) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
