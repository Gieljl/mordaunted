// The game without a connection: the service worker (public/sw.js) keeps its files on the device.

import * as React from "react";
import { registerWorker } from "./online";

/** Ask the service worker to put this version of the game on the device, now and when a newer worker takes over. */
export function keepOnDevice() {
  if (!("serviceWorker" in navigator)) return;
  const keep = () => navigator.serviceWorker.controller?.postMessage("keep");
  navigator.serviceWorker.addEventListener("controllerchange", keep);
  // What the game needs to open comes first.
  const start = () => {
    registerWorker()?.catch(() => undefined);
    keep();
  };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}

const watchConnection = (changed: () => void) => {
  window.addEventListener("online", changed);
  window.addEventListener("offline", changed);
  return () => {
    window.removeEventListener("online", changed);
    window.removeEventListener("offline", changed);
  };
};

/** The device says it has no connection. That it has one does not mean the server can be reached. */
export const useOffline = () => React.useSyncExternalStore(watchConnection, () => navigator.onLine === false);
