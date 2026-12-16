import * as React from "react";
import type { Side } from "./engine/data";

/**
 * Light or dark: the player's choice on this device, or the device's own
 * setting. The page carries the outcome as data-theme="dark" on <html>, and
 * the stylesheet turns the colours round from there. play/index.html sets it
 * before the first paint, so a dark page never flashes light.
 */
export type ThemeChoice = "light" | "dark" | "device";

const KEY = "mordaunted:theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function load(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === "dark" || v === "device" ? v : "light";
  } catch {
    return "light";
  }
}

let choice: ThemeChoice = typeof localStorage === "undefined" ? "light" : load();
const listeners = new Set<() => void>();
const media = typeof matchMedia === "undefined" ? null : matchMedia(DARK_QUERY);

/** The theme the page shows now. */
export const isDark = () => choice === "dark" || (choice === "device" && !!media?.matches);

/** Puts the theme on the page, and the bar colour of the phone's browser with it. */
function apply() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (isDark()) root.dataset.theme = "dark";
  else delete root.dataset.theme;
  // TEMP: the second dark proposal, chosen per browser.
  try {
    const variant = localStorage.getItem("md-dark");
    if (variant) root.dataset.dark = variant;
    else delete root.dataset.dark;
  } catch {
    /* no storage */
  }
  const el = document.querySelector(".md-root");
  const bar = el && getComputedStyle(el).getPropertyValue("--vellum").trim();
  if (bar) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bar);
}

media?.addEventListener?.("change", () => {
  if (choice !== "device") return;
  apply();
  for (const l of listeners) l();
});

export const themeChoice = () => choice;

export function setThemeChoice(next: ThemeChoice) {
  choice = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* no storage: the choice lasts this visit */
  }
  apply();
  for (const l of listeners) l();
}

/** The player's theme choice, kept up to date in a component; the first use puts the theme on the page. */
export function useThemeChoice(): ThemeChoice {
  React.useEffect(apply, []);
  return React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    themeChoice,
    themeChoice,
  );
}

/** A side's colour for text: its own dark ink, lighter in a dark theme. */
export const sideInk = (side: Side) => `var(--side-ink-${side})`;
