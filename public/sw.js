// Mordaunted service worker: shows a notification when the opponent of an
// online battle has moved while the app is closed, keeps the badge on the
// app icon (the battles waiting for the player), and opens that battle when
// the notification is tapped.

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
  let msg = { title: "Mordaunted", body: "Your opponent has moved.", url: self.registration.scope + "play/", tag: "mordaunted" };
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
        icon: self.registration.scope + "icons/icon-192.png?v=2",
        // Android's small status bar icon; the number on the app icon is set by countOn.
        badge: self.registration.scope + "icons/icon-192.png?v=2",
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
