// 마즌자로 (https://majeunjaro.github.io/) PWA Service Worker v7
// - 구버전 캐시 정리 + 네트워크 우선
// - Web Push 알림 수신 및 클릭 시 해당 탭 바로 이동

const CACHE_NAME = 'majeunjaro-pwa-v7';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req).catch(() => caches.match(req))
  );
});

// Web Push 수신
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_) {
    payload = { title: '마즌자로 알림', body: event.data ? event.data.text() : '투약·기록을 확인해 보세요.' };
  }
  const title = payload.title || '마즌자로 알림';
  const options = {
    body: payload.body || '오늘의 투약·기록을 확인해 보세요.',
    icon: payload.icon || './icon-192.png',
    badge: payload.badge || './icons/badge-96.png',
    tag: payload.tag || 'majeunjaro-push',
    renotify: true,
    data: { url: payload.url || './' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

// 알림 클릭 시 앱 포커스 또는 새 창 열기
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const c of clients) {
        if (c.url.includes(self.location.origin) && 'focus' in c) {
          return c.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
