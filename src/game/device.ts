// What this device is and how the game runs on it. Small and without the game, so the homepage can use it too.

export const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isAndroid = () => /Android/.test(navigator.userAgent);
/** Running as the installed app (from the Home Screen or the app list), not in a browser tab. */
export const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** Chrome's own install question, which it hands over for a button on the page (Android and desktop; never on iPhone). */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>;
}

let waiting: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const keep = (e: InstallPromptEvent | null) => {
  waiting = e;
  for (const l of listeners) l();
};

// Chrome fires this once, soon after the page loads: listen from the start, not only when the guide opens.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    keep(e as InstallPromptEvent);
  });
  window.addEventListener("appinstalled", () => keep(null));
}

export const installPrompt = {
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  ready: () => waiting !== null,
  /** Ask the browser to install (must follow a tap). The question can be asked only once. */
  ask: async () => {
    const e = waiting;
    keep(null);
    await e?.prompt();
  },
};
