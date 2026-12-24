/* Service worker do app instalado.
 * Não guarda o sistema nem dados: tudo continua vindo da internet, sempre na
 * versão publicada. A única coisa em cache é a página de "sem conexão". */
const CACHE = 'zelony-offline-1';
const OFFLINE = '/offline.html';

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.add(new Request(OFFLINE, { cache: 'reload' })))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k.startsWith('zelony-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(
    fetch(e.request).catch(async () => (await caches.match(OFFLINE)) || Response.error())
  );
});
