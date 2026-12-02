/* Public offline fallback only: never write pages, API responses or media to Cache Storage. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    request.mode !== "navigate" ||
    new URL(request.url).origin !== self.location.origin
  ) {
    return;
  }
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(
          "<!doctype html><html lang='en'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>Offline · Parts AI</title><main><h1>You are offline</h1><p>Reconnect to access your workspace, verified catalogue and procurement records. No private records are stored by this service worker.</p><a href='/'>Try again</a></main></html>",
          {
            status: 503,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
              "Content-Security-Policy": "default-src 'none'",
            },
          },
        ),
    ),
  );
});
