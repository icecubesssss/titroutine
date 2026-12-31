// Service worker: only shows notifications. It caches nothing, so the app always
// loads fresh from the server.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {}
  const show = async () => {
    await self.registration.showNotification(message.title || "Titroutine", {
      body: message.body || "",
      tag: message.tag,
      // Without this, one that replaces an older one with the same tag stays silent.
      renotify: Boolean(message.tag),
      icon: "/icons/icon-192.png",
      data: { url: message.url || "/" },
    });
    // The settings page waits for this after a test.
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) client.postMessage({ type: "push-shown", tag: message.tag });
  };
  event.waitUntil(show());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url, stay } = event.notification.data || {};
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows[0];
      if (!open) return self.clients.openWindow(url || "/");
      await open.focus();
      // The home page may have a running focus session: going elsewhere would end it.
      const isHome = /^\/(vi|en|zh)?\/?$/.test(new URL(open.url).pathname);
      if (!stay && !isHome && url) await open.navigate(url).catch(() => {});
    })()
  );
});
