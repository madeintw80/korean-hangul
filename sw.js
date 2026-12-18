/* =====================================================================
   Service Worker — 離線快取與 App 內一鍵更新（v4.1.0）
   ===================================================================== */
importScripts('./js/version.js?v=4.1.0', './audio/manifest.js?v=4.1.0');

const CACHE = self.HANGUL_CACHE_NAME || 'hangul-v4.1.0';
const V = self.HANGUL_VERSION || '4.1.0';
const CORE_AUDIO = (self.HANGUL_AUDIO && self.HANGUL_AUDIO.coreFiles || []).map(path => './' + path);

const ASSETS = [
  './',
  './index.html',
  `./style.css?v=${V}`,
  `./js/version.js?v=${V}`,
  `./js/hangul-engine.js?v=${V}`,
  `./js/audio-player.js?v=${V}`,
  `./js/course-data.js?v=${V}`,
  `./js/songs-data.js?v=${V}`,
  `./js/course-ui.js?v=${V}`,
  `./js/kpop-ui.js?v=${V}`,
  `./js/sw-register.js?v=${V}`,
  `./audio/manifest.js?v=${V}`,
  './manifest.json',
  './icons/favicon-32.png',
  './icons/apple-touch-icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  ...CORE_AUDIO,
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c =>
      c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))
    )
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin === self.location.origin && url.pathname.includes('/audio/')) {
    e.respondWith(
      caches.match(e.request).then(hit => hit || fetch(e.request).then(response => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(e.request, copy));
        }
        return response;
      }))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request))
  );
});
