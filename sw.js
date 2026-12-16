// Offline cache for تكوين. Bump VERSION on every release so phones pick up the update.
const VERSION = 'takween-v20';
const FILES = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;

  // Fonts and other third-party files: cache first (never block the app on them).
  if (!sameOrigin) {
    if (!/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return; // APIs etc. go straight to network
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)).catch(() => {});
        return res;
      }))
    );
    return;
  }

  // Pose model files (big, never change): cache first.
  if (url.pathname.includes('/mp/')) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)).catch(() => {}); }
      return res;
    })));
    return;
  }

  // App files: try network for up to 3 s (to get updates), otherwise use the saved copy.
  const net = fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)).catch(() => {}); }
    return res;
  });
  e.respondWith(
    Promise.race([net, timeout(3000)])
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || net))
      .catch(() => caches.match('./index.html'))
  );
});
