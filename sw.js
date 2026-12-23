/* Luôn lấy bản mới khi có mạng; mất mạng thì mở bản đã lưu. Không bao giờ giữ dữ liệu từ Supabase. */
const CACHE = 'flowsup-1', FILES = ['./', 'style.css', 'app.js', 'core.js', 'data.js', 'model.js', 'store.js', 'manifest.webmanifest', 'fonts/inter-latin.woff2', 'fonts/inter-vietnamese.woff2', 'icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('flowsup-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  const key = r.mode === 'navigate' ? new URL('./', self.location).href : u.origin + u.pathname;
  e.respondWith(fetch(key, { cache: 'no-cache' }).then(res => { if (res.ok) { const c = res.clone(); e.waitUntil(caches.open(CACHE).then(x => x.put(key, c))); } return res; }).catch(async () => await caches.match(key) || Response.error()));
});
