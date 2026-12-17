const C = "pour-toi-20261217221500";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(CORE.map(u => new Request(u, {cache: "reload"})))).catch(() => {})); });
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== C && k.startsWith("pour-toi")) await caches.delete(k);
  await self.clients.claim();
})()));
/* Réseau d'abord, sans cache HTTP : chaque ouverture récupère la dernière version ; le cache sert seulement hors connexion. */
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || /deblocages\.json|version\.json|\/musiques\//.test(u.pathname)) return;
  const net = e.request.mode === "navigate" ? fetch(u.href, {cache: "no-store"}) : fetch(e.request, {cache: "no-store"});
  e.respondWith(net.then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); }
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match("./index.html"))));
});

/* Notifications du matin */
self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json(); } catch (_) { try { d = {body: e.data.text()}; } catch (__) {} }
  e.waitUntil(self.registration.showNotification(d.title || "Ouvre-moi", {body: d.body || "Un nouvel indice t'attend ♥", icon: "icon-192.png", tag: d.tag || "indice", renotify: true, data: {url: "./"}}));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({type: "window", includeUncontrolled: true}).then(l => { for (const c of l) if ("focus" in c) return c.focus(); return clients.openWindow("./"); }));
});
