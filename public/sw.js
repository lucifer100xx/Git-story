/* GitStory service worker: lets cached public reports open offline.
 * - Build assets (/_next/static) are immutable: cache-first.
 * - Page navigations: network-first, falling back to the last cached copy.
 * - /api/ is never cached here. Report data lives in IndexedDB, which the
 *   page reads itself, and private responses must never land in a shared cache.
 */
const VERSION = "v1";
const STATIC = `gitstory-static-${VERSION}`;
const PAGES = `gitstory-pages-${VERSION}`;
const MAX_PAGES = 60;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(PAGES).then((c) => c.addAll(["/", "/saved", "/settings"]).catch(() => undefined)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith("gitstory-") && name !== STATIC && name !== PAGES) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname === "/icon.svg") {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          // Page HTML is the same for every visitor: the session and all repository
          // data load client-side, so the shell holds nothing private. Next marks
          // dynamic pages no-store for shared caches; this per-browser cache is the
          // offline fallback only and is always revalidated from the network first.
          if (res.ok && res.type === "basic" && (res.headers.get("content-type") || "").includes("text/html")) {
            const copy = res.clone();
            const cache = await caches.open(PAGES);
            await cache.put(req, copy);
            trim(PAGES, MAX_PAGES);
          }
          return res;
        } catch {
          const cache = await caches.open(PAGES);
          const hit = (await cache.match(req, { ignoreSearch: true })) || (await cache.match("/saved")) || (await cache.match("/"));
          return hit || new Response("You're offline and this page hasn't been cached yet.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
        }
      })(),
    );
  }
});
