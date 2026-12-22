/* Learnb: uygulama dosyalarını telefonda saklar; internet varken her zaman en yeni sürümü alır,
   yokken saklanan sürümle açılır. Google'a giden istekler saklanmaz. */
const CACHE = 'learnb-v12';
const SHELL = ['./', './index.html', './app.css', './lines.js', './app.js', './sfx.js', './speech.js', './curriculum.js', './curriculum-de.js', './guide.js', './guide.css', './icons/qr.svg', './manifest.webmanifest', './icons/icon-192.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== 'learnb-ses').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
  );
});
