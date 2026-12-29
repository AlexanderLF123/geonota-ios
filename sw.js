const CACHE_NAME = 'geonota-ios-v3';
const CORE_ASSETS = [
  './',
  './index.html',
  './app.js',
  './ios-engine.js',
  './drive-config.js',
  './geovisor.html',
  './geo-earth-pro.js',
  './geo-earth-ui.js',
  './manifest.webmanifest',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  if (
    event.request.method !== 'GET' ||
    url.includes('script.google.com') ||
    url.includes('script.googleusercontent.com') ||
    url.includes('drive.google.com') ||
    url.includes('api.open-meteo.com') ||
    url.includes('api.open-elevation.com') ||
    url.includes('api.bigdatacloud.net') ||
    url.includes('mt1.google.com') ||
    url.includes('arcgisonline.com') ||
    url.includes('openstreetmap.org')
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
