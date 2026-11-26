const CACHE_NAME = "eidgah-times-v4";
const APP_SHELL = ["/", "/manifest.webmanifest", "/icon.svg", "/eidtimes.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  // Never cache Next.js build chunks. Their filenames and contents change
  // between deployments and stale copies can prevent a route from loading.
  if (url.origin !== self.location.origin || url.pathname.startsWith("/_next/")) return;

  // Admin pages show private data behind a login; never keep copies of them.
  if (url.pathname.startsWith("/admin") || url.pathname.startsWith("/api/admin")) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === "navigate") return caches.match("/");
          return Response.error();
        })
      )
  );
});
