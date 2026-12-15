// Mordaunted service worker: shows a notification when the opponent of an
// online battle has moved while the app is closed, and opens that battle
// when the notification is tapped.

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
    self.registration.showNotification(msg.title, {
      body: msg.body,
      tag: msg.tag,
      renotify: true,
      icon: self.registration.scope + "icons/icon-192.png?v=2",
      badge: self.registration.scope + "icons/icon-192.png?v=2",
      data: { url: msg.url },
    }),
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
