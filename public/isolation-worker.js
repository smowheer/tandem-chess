// GitHub Pages cannot send the two headers that a threaded engine needs, so this service worker
// adds them. Everything on the site comes from its own origin, so nothing gets blocked by them.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (new URL(request.url).origin !== location.origin) return;
  event.respondWith(
    fetch(request).then((response) => {
      const headers = new Headers(response.headers);
      headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
      headers.set('Cross-Origin-Opener-Policy', 'same-origin');
      const { status, statusText } = response;
      const empty = status === 204 || status === 304;
      return new Response(empty ? null : response.body, { status, statusText, headers });
    }),
  );
});
