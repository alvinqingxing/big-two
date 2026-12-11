const CACHE_NAME = 'big-two-hk-v4';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './styles/tokens.css',
  './styles/layout.css',
  './styles/cards.css',
  './styles/components.css',
  './src/main.js',
  './src/engine/rulesets.js',
  './src/engine/cards.js',
  './src/engine/hands.js',
  './src/engine/legalMoves.js',
  './src/engine/gameState.js',
  './src/i18n/en.js',
  './src/i18n/zh-HK.js',
  './src/i18n/index.js',
  './src/ai/evaluator.js',
  './src/ai/botPlayer.js',
  './src/hints/coach.js',
  './src/ui/cardRenderer.js',
  './src/ui/tableView.js',
  './src/ui/coachView.js',
  './src/ui/dialogs.js',
  './src/ui/sound.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      });
    })
  );
});
