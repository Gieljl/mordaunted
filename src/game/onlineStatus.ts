import * as React from "react";

/**
 * Whether this device takes part in the online status of battles: on (the
 * default), the players see whether the other has the battle open; off,
 * neither sees it of the other. Kept in localStorage.
 */
const KEY = "mordaunted:online-status";

function load(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

let shown = typeof localStorage === "undefined" ? true : load();
const listeners = new Set<() => void>();

export const statusShown = () => shown;

export function setStatusShown(next: boolean) {
  shown = next;
  try {
    localStorage.setItem(KEY, next ? "on" : "off");
  } catch {
    /* no storage: the choice lasts this visit */
  }
  for (const l of listeners) l();
}

/** Call back when the choice changes (an open battle tells the server). */
export function watchStatusShown(changed: () => void): () => void {
  listeners.add(changed);
  return () => void listeners.delete(changed);
}

export const useStatusShown = () => React.useSyncExternalStore(watchStatusShown, statusShown, statusShown);
