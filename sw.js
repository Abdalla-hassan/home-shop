/* Service worker — كاش التطبيق عشان يفتح من غير نت */
const CACHE = 'coco-crush-v8';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './assets/whatsapp-qr.png',
  './assets/logo.png',
  './view.html',
  './assets/viewer.js',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './icon-512.png',
  './assets/styles.css',
  './assets/config.js',
  './assets/offline.js',
  './assets/db.js',
  './assets/app.js',
  './assets/orders.js',
  './assets/purchases.js',
  './assets/payments.js',
  './assets/ledger.js',
  './assets/statement.js',
  './assets/backup.js',
  './assets/xlsx.js',
  './assets/export.js',
  './assets/drafts.js',
  './assets/invoice-image.js',
  './assets/customers.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.indexOf('supabase') >= 0) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const cp = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', cp));
          return res;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }

  if (url.origin === location.origin) {
    e.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const cp = res.clone();
            caches.open(CACHE).then((c) => c.put(req, cp));
          }
          return res;
        });
      })
    );
  }
});
