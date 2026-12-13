// 마즌자로 (https://majeunjaro.github.io/) PWA Service Worker v2
// 모바일(크롬·삼성인터넷) 앱 실행 시 멈춤 현상을 방지하기 위해
// 구버전 캐시를 모두 정리하고 네트워크 요청을 안전하게 통과시킵니다.

const CACHE_NAME = 'majeunjaro-pwa-v2';

// 1. 설치 즉시 활성화
self.addEventListener('install', () => {
  self.skipWaiting();
});

// 2. 활성화 시 이전 버전 캐시 전부 삭제 (먹통/멈춤 원인 제거)
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// 3. 네트워크 우선 패스스루 (오프라인일 때만 간단히 응답)
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req).catch(() => caches.match(req))
  );
});