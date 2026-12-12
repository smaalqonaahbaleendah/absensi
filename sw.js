// Service worker: menyimpan pustaka & model pengenal wajah di HP supaya aplikasi terbuka lebih cepat.
// Halaman dan config selalu diambil terbaru dari internet bila tersedia.
const CACHE = 'absensi-v2';
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const berat = /\/assets\/(models|wasm)\/|face-api\.js|xlsx\.full\.min\.js|ikon-\d+\.png/.test(url.pathname);
  if (berat) {
    // ambil dari simpanan dulu (file besar jarang berubah)
    e.respondWith(caches.open(CACHE).then(async c => {
      const ada = await c.match(req);
      if (ada) return ada;
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    }));
  } else {
    // halaman & skrip aplikasi: internet dulu, simpanan bila offline
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok) caches.open(CACHE).then(c => c.put(req, r.clone())); return r; })
      .catch(() => caches.match(req)));
  }
});
