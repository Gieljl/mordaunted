// The test version's own service worker. The test version stands on the site beside the game (/test/), and is an app
// of its own on a phone: this shows it the notification of a new test version (server/src/testers.ts), and opens that
// version when it is tapped. It is there once a device asks for that notification (trial/tellMe.ts).
//
// It has /test/ alone, and keeps nothing on the device: the test version always comes from the site. The game's worker
// (public/sw.js) has the rest of the site, with the player's own notifications and the badge on the game's icon.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let msg = { title: "New test version", body: "Open it to see what is new.", tag: "mordaunted-test-version" };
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
      icon: self.registration.scope + "icon-192.png",
      // Android's small status bar icon.
      badge: self.registration.scope + "icon-192.png",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // The test version itself, whatever the notification said, and past what the device has kept of it: the page it
  // kept is the version before.
  const url = `${self.registration.scope}?fresh=${Date.now()}`;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (client.url.startsWith(self.registration.scope) && "navigate" in client) {
          await client.focus();
          return client.navigate(url);
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});
