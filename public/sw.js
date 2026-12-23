// 산에서 전파가 끊겨도 한 번 연 화면은 다시 열리게 한다.
const CACHE = 'haegeoreum-2';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const hashed = url.pathname.startsWith('/_astro/');
  const key = url.origin + url.pathname;
  const fresh = () =>
    fetch(e.request).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy)));
      }
      return res;
    });
  e.respondWith(hashed ? caches.match(key).then((hit) => hit ?? fresh()) : fresh().catch(() => caches.match(key).then((hit) => hit ?? (e.request.mode === 'navigate' ? caches.match(`${url.origin}/offline/`) : null) ?? Response.error())));
});
