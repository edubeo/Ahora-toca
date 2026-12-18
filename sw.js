/* Hace que la app abra sin internet. Muestra lo guardado y, por detrás, baja la versión nueva para la próxima vez. */
var CACHE = 'ahora-toca';
var ARCHIVOS = ['./', 'index.html', 'app.js', 'logica.js', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ARCHIVOS); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(req).then(function (guardado) {
      var red = fetch(req).then(function (resp) {
        if (resp && resp.ok) c.put(req, resp.clone());
        return resp;
      }).catch(function () { return guardado; });
      return guardado || red;
    });
  }));
});
