/* Cache del browser.
   - assets/ e img_libri/, img_album/, img_disegni/, img_fumetti/ (foto, icone, copertine): si servono
     subito dalla cache e si aggiornano in background
   - pagina, css, js: prima la rete (gli aggiornamenti arrivano subito), cache solo se offline
   - /api/ (dati dal server): non viene toccato
   Per forzare il ricaricamento di tutto, cambia il numero di versione qui sotto. */
const CACHE = "amir-v4";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // dati dal server: mai dalla cache

  // foto, icone e copertine: subito dalla cache, aggiornate in background
  if (url.pathname.includes("/assets/") || /\/img_(libri|album|disegni|fumetti)\//.test(url.pathname)) {
    e.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        const net = fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => hit);
        return hit || net;
      }),
    );
    return;
  }

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req)),
  );
});
