// @vitest-environment jsdom
// Settings → Online → Test notification: the server sends one to this device, and the row says what came of it.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { pushSubOf } from "../../server/src/match";
import { TEST_GONE } from "../../server/src/webpush";

vi.stubEnv("VITE_ONLINE_SERVER", "https://server.test");
const { OnlineSettings } = await import("./OnlineScreens");

/** What the browser's own subscription gives the server: more than a notification needs. */
const SUBSCRIPTION = { endpoint: "https://push.example/device", expirationTime: null, keys: { p256dh: "its-key", auth: "its-secret" } };

let root: HTMLDivElement;
let app: Root;
/** This device's subscription: none while notifications are off. */
let subscribed: boolean;
/** What the app asked the server, and what the server answers to a test. */
let asked: { url: string; body: { subscription?: unknown } }[];
let answer: () => Promise<Response>;

const settle = (ms = 30) => act(async () => new Promise((r) => setTimeout(r, ms)));
const open = async () => {
  await act(async () => app.render(<OnlineSettings name="" setName={() => {}} />));
  await settle();
};
const rows = () => [...root.querySelectorAll(".md-setting-name")].map((n) => n.textContent);
const row = () => [...root.querySelectorAll<HTMLElement>(".md-setting")].find((r) => r.querySelector(".md-setting-name")!.textContent === "Test notification");
const send = async () => {
  await act(async () => row()!.querySelector("button")!.click());
  await settle();
};
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => vi.unstubAllEnvs());

beforeEach(() => {
  localStorage.clear();
  subscribed = true;
  asked = [];
  answer = async () => Response.json({ sent: true });
  // A browser that may show notifications, with the service worker's subscription to the push service.
  const sub = { ...SUBSCRIPTION, toJSON: () => SUBSCRIPTION, unsubscribe: async () => !(subscribed = false) };
  const registration = { pushManager: { getSubscription: async () => (subscribed ? sub : null) } };
  vi.stubGlobal("Notification", { permission: "granted", requestPermission: async () => "granted" });
  vi.stubGlobal("PushManager", class {});
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { getRegistration: async () => registration } });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    asked.push({ url, body: init?.body ? JSON.parse(String(init.body)) : {} });
    return answer();
  });
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
  vi.unstubAllGlobals();
  delete (navigator as { serviceWorker?: unknown }).serviceWorker;
});

it("stands under Notifications while they are on, and goes with them when they are turned off", async () => {
  await open();
  expect(rows()).toEqual(["Your name", "Notifications", "Test notification", "Online status"]);
  // One button, of the kind every other is, with the bell of the notifications.
  expect(row()!.querySelector("button")!.className).toBe("md-btn");
  expect(row()!.querySelector("button svg")).not.toBeNull();
  expect(row()!.querySelector(".md-note")).toBeNull();

  const off = [...root.querySelectorAll<HTMLElement>('[aria-label="Notifications"] button')].find((b) => b.textContent === "Off")!;
  await act(async () => off.click());
  await settle();
  expect(subscribed).toBe(false);
  expect(rows()).toEqual(["Your name", "Notifications", "Online status"]);
});

it("is not there on a device without notifications", async () => {
  subscribed = false;
  await open();
  expect(rows()).toEqual(["Your name", "Notifications", "Online status"]);
});

it("has the server send one to this device, and says so in one short sentence", async () => {
  await open();
  let taken!: (r: Response) => void;
  answer = () => new Promise((r) => (taken = r));
  await send();
  // While the server is at it the button waits: no second one goes out.
  expect(row()!.querySelector("button")!.disabled).toBe(true);
  expect(row()!.querySelector("button")!.textContent).toBe("Sending…");
  await act(async () => taken(Response.json({ sent: true })));
  await settle();

  expect(asked.map((a) => a.url)).toEqual(["https://server.test/push/test"]);
  // The device's own subscription, which is all the server needs: no battle, no player.
  expect(pushSubOf(asked[0].body.subscription)).toEqual({ endpoint: SUBSCRIPTION.endpoint, keys: SUBSCRIPTION.keys });
  expect(Object.keys(asked[0].body)).toEqual(["subscription"]);

  const note = row()!.querySelector(".md-note")!.textContent!;
  expect(note).toMatch(/^Sent: /);
  expect(words(note)).toBeLessThanOrEqual(25);
  expect(note).not.toMatch(/[.!?]\s+\S/);
  expect(root.querySelector(".md-error")).toBeNull();
  // And again, as often as the player likes.
  expect(row()!.querySelector("button")!.disabled).toBe(false);
  await send();
  expect(asked).toHaveLength(2);
});

it("says what stood in the way, in the server's words or its own", async () => {
  await open();
  // The push service no longer knows this device.
  answer = async () => Response.json({ error: TEST_GONE.error }, { status: TEST_GONE.status });
  await send();
  expect(root.querySelector(".md-error")!.textContent).toBe(TEST_GONE.error);
  expect(row()!.querySelector(".md-note")).toBeNull();

  // No connection: the server is needed for this, and the row says so.
  answer = () => Promise.reject(new TypeError("no connection"));
  await send();
  expect(root.querySelector(".md-error")!.textContent).toMatch(/Could not reach the server/);

  // The next one that goes out clears it.
  answer = async () => Response.json({ sent: true });
  await send();
  expect(root.querySelector(".md-error")).toBeNull();
  expect(row()!.querySelector(".md-note")!.textContent).toMatch(/^Sent: /);
});
