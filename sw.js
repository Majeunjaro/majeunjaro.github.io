// 마즌자로 (https://majeunjaro.github.io/) PWA Service Worker
// 최신 코드 반영을 유지하면서 크롬·엣지·안드로이드 원클릭 웹앱 설치 조건을 충족합니다.

const CACHE_NAME = 'majeunjaro-pwa-v1';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg'
];

// 1. 설치 단계: 핵심 셸 파일 캐시 후 즉시 활성화
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

// 2. 활성화 단계: 이전 버전 캐시 정리
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// 3. 네트워크 우선(Network-First) 전략
//    - 동일 출처(majeunjaro.github.io) GET 요청만 처리하여 Firebase/AdSense/외부 API 간섭 방지
//    - 온라인일 때는 항상 최신 index.html을 가져오고, 오프라인일 때만 캐시로 폴백
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (networkRes && networkRes.status === 200) {
          const copy = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return networkRes;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});