// A notification of a new test version. The test version stands on the site at /test/ and is an app of its own on a
// phone; a device that asks for it here hears from the online server when the site has a newer one
// (server/src/testers.ts), through a service worker of its own (app/sw.js), which has /test/ alone. The game's worker
// has the rest of the site, with the player's own notifications: nothing here looks at it or changes it.
//
// Only a test version has this: scripts/test-version.mjs gives its build the server's address and the worker.
import { isIos, isStandalone } from "../src/game/device";

/** The online server that tells of a new test version, as the build was given it; "" for a trial version without. */
const SERVER = ((import.meta.env.VITE_TRIAL_SERVER as string | undefined) ?? "").replace(/\/+$/, "");

/** What a page may not ask for at all (an artifact, say) is not there. */
const own = <T>(get: () => T): T | null => {
  try {
    return get() ?? null;
  } catch {
    return null;
  }
};
// The device's own, as they are when the page loads. The game in a trial version gets stand-ins for them later, so that
// it finds none of the player's notifications (leaveTheGameAlone in main.tsx, deviceNotifies in server.ts): those are
// not for this.
const workers = own(() => navigator.serviceWorker);
const register = own(() => workers!.register.bind(workers));
const registrations = own(() => workers!.getRegistrations.bind(workers));
const Notifying = own(() => window.Notification);
const pushes = "PushManager" in window;

/**
 * Whether this device hears of a new test version: it cannot (`none`), it can once the page is on the home screen of
 * the iPhone (`home`), its browser was told to block notifications (`blocked`), or it is off or on.
 */
export type Telling = "none" | "home" | "blocked" | "off" | "on";

/** What stood in the way, in words for the popup, with the status of the server's answer when it gave one. */
export class TellError extends Error {
  constructor(
    message: string,
    readonly status = 0,
  ) {
    super(message);
  }
}

/** The folder of this page: what the test version's worker has, and where it lies. */
const scope = () => new URL("./", location.origin + location.pathname).href;

/**
 * The test version's own worker, when it is there. Not the one that has this page now: until the test version has its
 * own, that is the game's, whose subscription is the player's.
 */
async function worker(): Promise<ServiceWorkerRegistration | null> {
  return (await registrations?.())?.find((found) => found.scope === scope()) ?? null;
}

async function subscription(): Promise<PushSubscription | null> {
  return (await (await worker())?.pushManager.getSubscription()) ?? null;
}

export async function telling(): Promise<Telling> {
  if (!SERVER) return "none";
  // An iPhone or iPad gives notifications only to an app on its home screen.
  if (isIos() && !isStandalone()) return "home";
  if (!register || !registrations || !Notifying || !pushes) return "none";
  if (Notifying.permission === "denied") return "blocked";
  if (Notifying.permission !== "granted") return "off";
  return (await subscription().catch(() => null)) ? "on" : "off";
}

async function ask<T>(path: string, body?: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${SERVER}${path}`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
  } catch {
    throw new TellError("The server cannot be reached: try again later.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new TellError(data.error ?? "The server could not do that: try again later.", res.status);
  return data;
}

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Once the worker of `reg` is at work: only then does a push service take a subscription for it. */
const atWork = (reg: ServiceWorkerRegistration) =>
  new Promise<void>((done, failed) => {
    const starting = reg.active ?? reg.waiting ?? reg.installing;
    const stopped = () => failed(new TellError("Notifications could not be set up on this device: try again."));
    if (!starting) return stopped();
    const look = () => (starting.state === "activated" ? done() : starting.state === "redundant" ? stopped() : undefined);
    starting.addEventListener("statechange", look);
    look();
  });

/**
 * Ask for the notification on this device: the browser asks leave (so this must follow a tap), the test version gets
 * its worker, and the server hears of the device. It sends one at once, which says that it is on.
 */
export async function tellMe(): Promise<void> {
  if (!SERVER || !register || !Notifying || !pushes) throw new TellError("This browser has no notifications.");
  if ((await Notifying.requestPermission()) !== "granted") throw new TellError("Notifications are blocked: allow them for this site in the settings of your browser.");
  let reg: ServiceWorkerRegistration;
  try {
    reg = await register(new URL("sw.js", scope()), { scope: scope() });
  } catch {
    throw new TellError("Notifications could not be set up on this device: try again.");
  }
  await atWork(reg);
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { publicKey } = await ask<{ publicKey: string | null }>("/vapid");
    if (!publicKey) throw new TellError("The server has no notification keys set up.");
    try {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
    } catch {
      throw new TellError("This device could not be signed up for notifications: try again later.");
    }
  }
  try {
    await ask("/test/push", { subscription: sub.toJSON() });
  } catch (e) {
    // The server does not know the device: then it is off here too.
    await sub.unsubscribe().catch(() => false);
    throw e;
  }
}

/** No more of them on this device. */
export async function tellMeNoMore(): Promise<void> {
  const sub = await subscription();
  if (!sub) return;
  // The device first: it is off here whatever comes of the rest. A device the server cannot reach, it forgets by itself.
  await sub.unsubscribe().catch(() => false);
  await ask("/test/unpush", { endpoint: sub.endpoint }).catch(() => undefined);
}

/**
 * How it stands on this device, as the notes open. A device that is told says so to the server again, which may have
 * lost it; one that its push service no longer knows is off from then on, and can be turned on again.
 */
export async function stillTold(): Promise<Telling> {
  const sub = await subscription().catch(() => null);
  if (!sub) return telling();
  try {
    await ask("/test/push", { subscription: sub.toJSON() });
  } catch (e) {
    if (!(e instanceof TellError) || e.status !== 410) return "on";
    await sub.unsubscribe().catch(() => false);
    return "off";
  }
  return "on";
}
