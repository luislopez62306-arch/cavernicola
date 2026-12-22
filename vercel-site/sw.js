// Forja service worker: estáticos en caché, páginas primero por red, API nunca.
const V = 'forja-v18';
const STATIC = ['./', 'fonts/archivo-latin.woff2', 'icons/icon-192.png', 'offline.html', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => Promise.allSettled(STATIC.map(u => c.add(u)))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('forja-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  if (r.mode === 'navigate') { e.respondWith(fetch(r).then(n => { if (n.ok && u.pathname === new URL('./', self.registration.scope).pathname) { const c = n.clone(); caches.open(V).then(x => x.put('./', c)); } return n; }).catch(() => caches.match('./').then(h => h || caches.match('offline.html')))); return; }
  if (/\.(css|js|png|svg|webmanifest|woff2?)$/.test(u.pathname)) {
    e.respondWith(caches.match(r).then(h => h || fetch(r).then(n => { if (n.ok) { const c = n.clone(); caches.open(V).then(x => x.put(r, c)); } return n; })));
  }
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.matchAll({type:'window'}).then(l => l[0] ? l[0].focus() : clients.openWindow('./'))); });
