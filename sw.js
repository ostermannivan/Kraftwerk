// Kraftwerk – Offline-Cache. Bei Updates die Versionsnummer erhöhen.
const CACHE = "kraftwerk-12.26.17";
const ASSETS = ["./", "./index.html", "./manifest.webmanifest", "./icon-180.png", "./icon-192.png", "./icon-512.png", "./start-1080x2340.png", "./start-1170x2532.png", "./start-1179x2556.png", "./start-1206x2622.png", "./start-1284x2778.png", "./start-1290x2796.png", "./start-1320x2868.png", "./start-750x1334.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// Seite selbst: erst Netz (max. 2,5 s), sonst Cache → Updates kommen sofort an, offline läuft alles weiter
function networkFirst(req) {
  const net = fetch(req, { cache: "no-store" }).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put("./index.html", copy)); return res; });
  const timeout = new Promise((_, rej) => setTimeout(() => rej("timeout"), 2500));
  return Promise.race([net, timeout]).catch(() => caches.match("./index.html"));
}
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  // Nur eigene Dateien zwischenspeichern – Anfragen an andere Seiten (z. B. GitHub für den Abgleich) immer frisch aus dem Netz
  if (new URL(e.request.url).origin !== self.location.origin) return;
  if (e.request.mode === "navigate") { e.respondWith(networkFirst(e.request)); return; }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request).then(res => {
    const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res;
  }).catch(() => caches.match("./index.html"))));
});
