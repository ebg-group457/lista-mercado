const C = 'mercar-v10';
const SHELL = ['./','index.html','styles.css','app.js','data.js','sync.js','config.js','vendor/nostr-lite.js','manifest.json','icons/icon.svg','icons/icon-180.png','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(SHELL.map(u => new Request(u, { cache:'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && k !== 'mercar-fonts').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.host.includes('fonts.googleapis.com') || u.host.includes('fonts.gstatic.com')){
    e.respondWith(caches.open('mercar-fonts').then(async c => { const hit = await c.match(e.request); const net = fetch(e.request).then(r => { c.put(e.request, r.clone()); return r; }).catch(() => hit); return hit || net; }));
    return;
  }
  if (u.origin !== location.origin) return;
  // red primero (para recibir actualizaciones), caché si no hay señal
  e.respondWith(fetch(e.request).then(r => { if (r.ok){ const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); } return r; })
    .catch(() => caches.open(C).then(c => c.match(e.request, { ignoreSearch:true })).then(r => r || caches.match('index.html'))));
});
