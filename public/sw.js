// 산에서 전파가 끊기거나 약해도 한 번 연 화면은 다시 열리게 한다.
const CACHE = 'haegeoreum-2';
/** 새 화면을 이만큼 기다려도 오지 않으면 담아 둔 화면을 먼저 보인다. */
const PATIENCE = 2500;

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
  const kept = () => caches.match(key);
  const weak = async () => {
    const hit = await kept();
    const res = fresh();
    if (!hit) return res;
    const late = new Promise((done) => setTimeout(done, PATIENCE, hit));
    return Promise.race([res, late]);
  };
  e.respondWith(hashed
    ? kept().then((hit) => hit ?? fresh())
    : weak().catch(async () => (await kept()) ?? (e.request.mode === 'navigate' ? await caches.match(`${url.origin}/offline/`) : null) ?? Response.error()));
});
