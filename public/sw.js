/* Hors ligne : là-haut, il n'y a souvent pas de réseau. La page (avec toutes les fiches), ses photos et le relief de l'écran
   d'accueil restent lisibles depuis la dernière visite. Jamais l'API (comptes, sorties), jamais les fonds de carte. */
const CACHE = "cabanes-hors-ligne-v1";
self.addEventListener("install", e => { self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const garder = (r, rep) => { if (rep && rep.ok && rep.type === "basic"){ const c = rep.clone(); caches.open(CACHE).then(k => k.put(r, c)); } return rep; };
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin || u.pathname.startsWith("/api/")) return;
  if (r.mode === "navigate") {   // réseau d'abord (toujours la dernière version), la copie gardée sinon
    const cle = u.origin + u.pathname;
    e.respondWith(fetch(r).then(rep => garder(cle, rep)).catch(() => caches.match(cle).then(x => x || caches.match(u.origin + "/"))));
    return;
  }
  if (/^\/(photos|relief)\//.test(u.pathname)) {   // photos et relief : la copie gardée d'abord, elles changent peu
    e.respondWith(caches.match(r).then(x => x || fetch(r).then(rep => garder(r, rep))));
  }
});
