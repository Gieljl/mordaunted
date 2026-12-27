// Mordaunted service worker: keeps the game on the device, so that it opens
// without a connection, shows a notification when it is the player's move in
// an online battle while the app is closed, keeps the badge on the app icon
// (the battles waiting for the player), and opens that battle when the
// notification is tapped.

// ------------------------------------------------------------------ without a connection

// Filled in by the build (vite.config.ts): the files of this version of the
// game and a name for them. Empty on the development server, which keeps nothing.
const FILES = [];
const VERSION = "";

const APP = "mordaunted-app-";
const PAGES = { "": "", "index.html": "", play: "play/", "play/": "play/", "play/index.html": "play/" };
/** With a connection too slow for this, the game opens as it is on the device (NewVersion.tsx says when there is a newer one). */
const PATIENCE = 4000;

const address = (file) => new URL(file, self.registration.scope).href;
/** In a cache once all files of its version are. */
const done = () => address("__complete");
const find = (cache, url) => cache.match(url, { ignoreSearch: true, ignoreVary: true });

/** The versions on this device with all their files, this one first and then the newest. */
async function versions() {
  const names = (await caches.keys()).filter((name) => name.startsWith(APP)).reverse();
  names.sort((a, b) => Number(b === APP + VERSION) - Number(a === APP + VERSION));
  const all = await Promise.all(names.map(async (name) => ({ name, cache: await caches.open(name) })));
  const complete = await Promise.all(all.map(({ cache }) => cache.match(done())));
  return all.filter((_, i) => complete[i]);
}

/** A file as it is on the device, from the newest version that has it; undefined when it is not there, or the browser keeps nothing. */
async function kept(file) {
  try {
    for (const { cache } of await versions()) {
      const found = await find(cache, address(file));
      if (found) return found;
    }
  } catch {
    /* no storage: everything comes from the site */
  }
}

let keeping = null;
/** Put this version on the device. The game asks for it each time it opens (offline.ts), so what fails now is tried again then. */
const keepApp = () => (keeping ??= fill().finally(() => (keeping = null)));

async function fill() {
  if (!FILES.length) return;
  const cache = await caches.open(APP + VERSION);
  if (!(await cache.match(done()))) {
    await Promise.all(
      FILES.map(async (file) => {
        const asset = file.startsWith("assets/");
        // The name of an asset tells what is in it: one that is here already is not fetched again.
        if (asset && (await find(cache, address(file)))) return;
        const res = (asset && (await kept(file))) || (await fetch(address(file), { cache: asset ? "default" : "no-cache" }));
        if (!res.ok) throw new Error(`${file}: ${res.status}`);
        // Just after an update the site can still give the page of the version before, which asks for other files.
        if (file in PAGES) {
          const asks = (await res.clone().text()).match(/assets\/[\w.-]+\.(js|css)/g) ?? [];
          if (asks.some((f) => !FILES.includes(f))) throw new Error(`${file} is of another version`);
        }
        await cache.put(address(file), res);
      }),
    );
    await cache.put(done(), new Response(""));
  }
  // The version before stays too: the game may still be open in it, and ask for a file the site no longer has.
  const old = (await caches.keys()).filter((name) => name.startsWith(APP) && name !== APP + VERSION);
  const before = (await versions()).find(({ name }) => name !== APP + VERSION)?.name;
  await Promise.all(old.filter((name) => name !== before).map((name) => caches.delete(name)));
}

/** A page comes from the site, so that an update is there at once; without a connection, or with a very slow one, from the device. */
async function openPage(request, page) {
  const site = fetch(request);
  site.catch(() => undefined);
  // A restart into a new version, or past files that are gone, is not to end in the old one because it takes long.
  const wait = !new URL(request.url).searchParams.has("fresh");
  const late = new Promise((_, stop) => wait && setTimeout(stop, PATIENCE));
  try {
    const res = await Promise.race([site, late]);
    if (res.status < 500) return res;
  } catch {
    /* no connection, or no answer in time */
  }
  return (await kept(page)) ?? site;
}

/** The game's code, styles and pictures come from the device when they are there. */
async function openAsset(request, file) {
  return (await kept(file)) ?? fetch(request);
}

/** Any other file (an icon, a picture of the homepage) can change under its own name: from the site first. */
async function openFile(request, file) {
  try {
    return await fetch(request);
  } catch (e) {
    const res = await kept(file);
    if (res) return res;
    throw e;
  }
}

self.addEventListener("message", (event) => {
  if (event.data === "keep") event.waitUntil(keepApp().catch(() => undefined));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (!FILES.length || request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  const file = new URL(request.url).pathname.slice(new URL(self.registration.scope).pathname.length);
  if (request.mode === "navigate") {
    if (file in PAGES) event.respondWith(openPage(request, PAGES[file]));
  } else if (file.startsWith("assets/")) event.respondWith(openAsset(request, file));
  // Not a page: versionCheck.ts asks the site for those, to see whether there is a newer version.
  else if (FILES.includes(file) && !(file in PAGES)) event.respondWith(openFile(request, file));
});

// ------------------------------------------------------------------ notifications

// The battles the badge counts: waiting for the player's move, or with an
// unread chat line. The app stores the list while it is open (syncBadge in
// src/game/online.ts); a notification counts on from it while it is closed.
const BADGE_CACHE = "mordaunted-badge";
const badgeKey = () => self.registration.scope + "__badge";

async function countOn(msg) {
  if (!msg.game) return;
  const cache = await caches.open(BADGE_CACHE);
  let games = { turn: [], chat: [] };
  try {
    const stored = await cache.match(badgeKey());
    if (stored) games = { ...games, ...(await stored.json()) };
  } catch {
    /* nothing stored yet */
  }
  const without = (list) => list.filter((id) => id !== msg.game);
  if (msg.chat) games.chat = [...without(games.chat), msg.game];
  else if (typeof msg.turn === "boolean") games.turn = msg.turn ? [...without(games.turn), msg.game] : without(games.turn);
  await cache.put(badgeKey(), new Response(JSON.stringify(games)));
  const n = new Set([...games.turn, ...games.chat]).size;
  if (n && self.navigator.setAppBadge) await self.navigator.setAppBadge(n);
  else if (!n && self.navigator.clearAppBadge) await self.navigator.clearAppBadge();
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let msg = { title: "Mordaunted", body: "It is your move.", url: self.registration.scope + "play/", tag: "mordaunted" };
  try {
    msg = { ...msg, ...event.data.json() };
  } catch {
    /* plain or empty message: show the default */
  }
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(msg.title, {
        body: msg.body,
        tag: msg.tag,
        renotify: true,
        icon: self.registration.scope + "icons/icon-192.png?v=3",
        // Android's small status bar icon; the number on the app icon is set by countOn.
        badge: self.registration.scope + "icons/icon-192.png?v=3",
        data: { url: msg.url },
      }),
      countOn(msg).catch(() => undefined),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || self.registration.scope + "play/";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // Reuse an open game window: it picks the battle up from the address.
      for (const client of windows) {
        if (client.url.includes("/play/") && "navigate" in client) {
          await client.focus();
          return client.navigate(url);
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
