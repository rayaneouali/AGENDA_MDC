/*
 * Service worker de MDCORP : reçoit les notifications de rappel, même quand
 * l'appli est fermée, et ouvre l'appli quand on touche la notification.
 * (Pas de cache hors ligne : les données doivent toujours être à jour.)
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { corps: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    self.registration.showNotification(d.titre || "MDCORP", {
      body: d.corps || "",
      icon: "/icones/icone-192.png",
      badge: "/icones/icone-192.png",
      tag: d.tag,
      renotify: Boolean(d.tag),
      requireInteraction: true,
      data: { url: d.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const cible = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((fenetres) => {
      for (const f of fenetres) {
        if (f.url.startsWith(self.location.origin) && "focus" in f) {
          f.navigate(cible);
          return f.focus();
        }
      }
      return self.clients.openWindow(cible);
    }),
  );
});
