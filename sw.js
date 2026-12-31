/* İnternetsiz açılış: önce ağ denenir, olmazsa cihazdaki kopya açılır. Dosyaları değiştirince SURUM'u artır. */
const SURUM = 'ajanda-2', DOSYA = ['./', 'index.html', 'ayar.js', 'esitleme.js', 'manifest.webmanifest', 'ikon-180.png', 'ikon-192.png', 'ikon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(SURUM).then(c => c.addAll(DOSYA)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x != SURUM).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method != 'GET' || u.origin != location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(SURUM), eski = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode == 'navigate' ? await c.match('./') : null);
    const ag = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r });
    if (!eski) return ag;
    return Promise.race([ag.catch(() => eski), new Promise(r => setTimeout(() => r(eski), 2500))]);
  })());
});
