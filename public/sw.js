// Keeps the app itself on the phone. Farm records live in IndexedDB and are not touched here.
const CACHE = 'shamba-v6';
const PAGES = ['/', '/welcome', '/farms', '/animals', '/animals/view', '/produce', '/crops', '/crops/view', '/stock', '/stock/view', '/money', '/tasks', '/reports', '/programme', '/assistant', '/contacts', '/settings'];

async function keepPages() {
  const cache = await caches.open(CACHE);
  await cache.addAll(['/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', ...['animals.json', 'grass.webp', 'soil.webp', 'road.webp', 'mulch.webp', 'tiles/grass.webp', 'tiles/bare.webp', 'tiles/road.webp', 'views/sunset.webp', 'views/herd.webp', 'views/plantation.webp', ...['cattle', 'ankole', 'goat', 'boer', 'sheep', 'chicken', 'turkey', 'rabbit'].map((a) => `animals/${a}.webp`)].map((f) => `/farm/${f}`)]);
  const files = new Set();
  for (const page of PAGES) {
    const res = await fetch(page, { cache: 'reload' });
    if (!res.ok) throw new Error(`${page}: ${res.status}`);
    const html = await res.clone().text();
    await cache.put(page, res);
    for (const m of html.matchAll(/\/_next\/static\/[^"'\\\s)<>]+/g)) files.add(m[0]);
  }
  await Promise.all([...files].map(async (f) => {
    if (await cache.match(f)) return;
    const res = await fetch(f);
    if (!res.ok) return;
    await cache.put(f, res.clone());
    if (!f.includes('.css')) return;
    // Fonts are named only inside the stylesheets.
    for (const m of (await res.text()).matchAll(/url\(([^)]+)\)/g)) {
      const u = new URL(m[1].replace(/["']/g, ''), new URL(f, location.origin));
      if (u.origin === location.origin) await cache.add(u.href).catch(() => {});
    }
  }));
}

self.addEventListener('install', (e) => e.waitUntil(keepPages().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/farm/')) {
    // Built files change name with their content. Farm pictures change only with the cache name above.
    e.respondWith(caches.match(e.request, { ignoreVary: true }).then((hit) => hit ?? fetch(e.request).then(async (res) => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
      return res;
    })));
    return;
  }
  if (e.request.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(e.request, { signal: AbortSignal.timeout(6000) });
        if (res.ok && PAGES.includes(url.pathname)) e.waitUntil(cache.put(url.pathname, res.clone()));
        return res;
      } catch {
        return (await cache.match(url.pathname, { ignoreVary: true })) ?? (await cache.match('/', { ignoreVary: true })) ?? Response.error();
      }
    })());
    return;
  }
  if (!url.searchParams.has('_rsc')) e.respondWith(fetch(e.request).catch(async () => (await caches.match(e.request, { ignoreVary: true })) ?? Response.error()));
});
