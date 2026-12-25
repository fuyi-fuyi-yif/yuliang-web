const CACHE = 'yuliang-web-v1.24';
const FILES = ['./', './index.html', './app.js', './budget.js', './budget.css', './yearly.js', './obligations.js', './types.js', './calendar.js', './dashboard.js', './dashboard.css', './allocation.css', './allocation.js', './vista.svg', './assets.js', './insurance.js', './loan.js', './balances.js', './market.js', './trend.js', './trend.css', './core.js', './broker.js', './cloud.js', './style.css', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'];
self.addEventListener('install', event => event.waitUntil(
  caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting())
));
self.addEventListener('activate', event => event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('yuliang-web-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(event.request, copy)));
    }
    return response;
  }).catch(async () => {
    const cached = await caches.match(event.request);
    return cached || (event.request.mode === 'navigate' ? caches.match('./index.html') : Response.error());
  }));
});
