const CACHE = "mi-plato-v7";

function scopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

async function precache() {
  const cache = await caches.open(CACHE);
  const indexUrl = scopeUrl("./index.html");
  const indexResponse = await fetch(indexUrl, { cache: "no-cache" });
  if (!indexResponse.ok) throw new Error("No se pudo guardar la página inicial.");
  const html = await indexResponse.clone().text();
  await cache.put(indexUrl, indexResponse.clone());
  await cache.put(scopeUrl("./"), indexResponse);

  const found = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
  const extras = [
    "./manifest.webmanifest",
    "./data/foods.json",
    "./icons/icon-192.png",
    "./art/cobalto-wall.webp",
    "./art/cobalto-header.webp",
    "./art/cobalto-logo.webp",
    "./art/magenta-wall.webp",
    "./art/magenta-header.webp",
    "./art/magenta-logo.webp",
    "./icons/icon-512.png",
    "./icons/apple-touch-icon.png",
    "./sw.js",
  ];
  const urls = [...found, ...extras]
    .filter((item) => item && !item.startsWith("http") && !item.startsWith("data:"))
    .map((item) => new URL(item, indexUrl).href);

  await Promise.all(
    [...new Set(urls)].map(async (href) => {
      try {
        const response = await fetch(href, { cache: "no-cache" });
        if (response.ok) await cache.put(href, response);
      } catch {
        /* Un archivo opcional no debe impedir la instalación. */
      }
    }),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.href.startsWith(self.registration.scope)) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      const fetched = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached || caches.match(scopeUrl("./index.html")));
      return cached || fetched;
    }),
  );
});
