// =========================================================================
// 마즌자로 · Google 로그인 · 클라우드 동기화 · 방문자 통계 · 원격 공지 모듈 (js/cloud.js)
// <script type="module" src="./js/cloud.js"></script> 로 로드됩니다.
// =========================================================================
import { initializeApp, getApps, deleteApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, OAuthProvider, signInWithPopup, signInWithRedirect,
  getRedirectResult, signInWithCustomToken, signInAnonymously, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
  getFirestore, doc, getDoc, getDocs, query, limit, setDoc, collection, addDoc, onSnapshot, increment, serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const GITHUB_FIREBASE_CONFIG = {
  apiKey: "AIzaSyBBguIEDtxR0N6hqJW8UT-2KMeSvWbWe2A",
  authDomain: "majeunjaro-4b4a7.firebaseapp.com",
  projectId: "majeunjaro-4b4a7",
  storageBucket: "majeunjaro-4b4a7.firebasestorage.app",
  messagingSenderId: "351505405593",
  appId: "1:351505405593:web:814cd140727fa87c31ca08"
};
const CUSTOM_CLOUD_CFG_KEY = 'mj_custom_cloud_cfg_v1';
const EXCLUDE_ANALYTICS_KEY = 'mj_exclude_analytics_v1';
const LAST_VISIT_DATE_KEY = 'mj_last_visit_date_v1';
const FIRST_VISIT_FLAG_KEY = 'mj_first_visit_v1';
const TAB_TRACK_DATE_KEY = 'mj_tab_track_day_v1';
const NOTICE_DISMISSED_KEY = 'mj_notice_dismissed_v1';
const KAKAO_JS_KEY_STORAGE = 'mj_kakao_js_key_v1';
const KAKAO_USER_STORAGE = 'mj_kakao_user_v1';
const DEFAULT_KAKAO_JS_KEY = ''; // 카카오 디벨로퍼스 JavaScript 키 입력 시 기본 활성화
const ADMIN_EMAILS = ['myongkkoyariong@gmail.com', 'kyuu16@gmail.com'];
const appId = typeof __app_id !== 'undefined' ? __app_id : 'majeunjaro-web';

let fbApp = null, auth = null, db = null, currentUser = null, unsubDoc = null, unsubAuth = null;
let pushTimer = null, lastSyncAt = null, syncStatusText = '로컬 저장 모드', isRemoteUpdating = false, configSource = 'none';
let initialCloudSyncDone = false;
let visitTrackedOnce = false;

function getActiveFirebaseConfig() {
  if (GITHUB_FIREBASE_CONFIG.apiKey && GITHUB_FIREBASE_CONFIG.projectId) {
    configSource = 'github';
    return GITHUB_FIREBASE_CONFIG;
  }
  try {
    const raw = localStorage.getItem(CUSTOM_CLOUD_CFG_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (p?.apiKey && p?.projectId) {
        configSource = 'custom';
        return p;
      }
    }
  } catch (_) {}
  if (typeof __firebase_config !== 'undefined' && __firebase_config) {
    try {
      const p = JSON.parse(__firebase_config);
      if (p?.apiKey && p?.projectId) {
        configSource = 'env';
        return p;
      }
    } catch (_) {}
  }
  configSource = 'none';
  return null;
}

function getUserDocRef(uid) {
  return doc(db, 'artifacts', appId, 'users', uid, 'trackerData', 'state');
}

function detachDocListener() {
  if (typeof unsubDoc === 'function') {
    unsubDoc();
    unsubDoc = null;
  }
}

function safeEscape(s) {
  return typeof window.escapeHtml === 'function' ? window.escapeHtml(s) : String(s ?? '');
}

function getTodayDateKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function isAnalyticsExcluded() {
  try {
    if (localStorage.getItem(EXCLUDE_ANALYTICS_KEY) === '1') return true;
  } catch (_) {}
  if (currentUser?.email && ADMIN_EMAILS.includes(String(currentUser.email).toLowerCase().trim())) {
    return true;
  }
  return false;
}

// =========================================================================
// 중복 제외 일별 순방문자(UV) · 조회수(PV) · 유입경로 · 기기 · 페이지 · 탭 집계
// =========================================================================
function detectTrafficSource() {
  const ref = String(document.referrer || '').toLowerCase();
  if (!ref || ref.includes(location.hostname)) return 'src_direct';
  if (ref.includes('google.')) return 'src_google';
  if (ref.includes('naver.com') || ref.includes('search.naver')) return 'src_naver';
  if (ref.includes('kakao') || ref.includes('kakaotalk')) return 'src_kakao';
  return 'src_other';
}

function detectPageKey() {
  const path = String(location.pathname || '/').toLowerCase();
  if (path.endsWith('guide.html')) return 'page_guide';
  if (path.endsWith('dosing.html')) return 'page_dosing';
  if (path.endsWith('side-effects.html')) return 'page_side_effects';
  if (path.endsWith('kwikpen.html')) return 'page_kwikpen';
  if (path.endsWith('diet-tips.html')) return 'page_diet_tips';
  if (path.endsWith('injection-guide.html')) return 'page_injection_guide';
  if (path.endsWith('faq.html')) return 'page_faq';
  if (path.endsWith('storage-travel.html')) return 'page_storage_travel';
  if (path.endsWith('about.html')) return 'page_about';
  if (path.endsWith('privacy.html')) return 'page_privacy';
  if (path === '/' || path.endsWith('/') || path.endsWith('index.html')) return 'page_home';
  return 'page_other';
}

async function trackPageVisit() {
  if (!db || visitTrackedOnce || isAnalyticsExcluded() || window.__MJ_DEMO_MODE__) return;
  visitTrackedOnce = true;

  try {
    const now = new Date();
    const today = getTodayDateKey();
    const pageKey = detectPageKey();
    const hrKey = `hr_${String(now.getHours()).padStart(2, '0')}`;
    const dowKey = `dow_${now.getDay()}`;
    const updatePayload = {
      date: today,
      pv: increment(1),
      [pageKey]: increment(1),
      [hrKey]: increment(1),
      [dowKey]: increment(1),
      updatedAt: Date.now()
    };
    try {
      const utmRaw = new URLSearchParams(location.search).get('utm_source') || '';
      const utmClean = utmRaw.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 24);
      if (utmClean) updatePayload[`utm_${utmClean}`] = increment(1);
    } catch (_) {}

    // 같은 날 같은 브라우저는 UV를 1번만 집계
    let lastVisitDate = '';
    let hasVisitedBefore = false;
    try {
      lastVisitDate = localStorage.getItem(LAST_VISIT_DATE_KEY) || '';
      hasVisitedBefore = localStorage.getItem(FIRST_VISIT_FLAG_KEY) === '1';
    } catch (_) {}

    if (lastVisitDate !== today) {
      updatePayload.uv = increment(1);
      if (hasVisitedBefore) updatePayload.retUv = increment(1);
      else updatePayload.newUv = increment(1);

      const srcKey = detectTrafficSource();
      updatePayload[srcKey] = increment(1);

      const ua = navigator.userAgent || '';
      const isIPadOS = navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
      const isIOS = /iPhone|iPad|iPod/i.test(ua) || isIPadOS;
      const isAndroid = /Android/i.test(ua);
      const isMobile = isIOS || isAndroid || /Mobile/i.test(ua) || window.innerWidth < 768;
      updatePayload[isMobile ? 'dev_mobile' : 'dev_pc'] = increment(1);
      if (isIOS) updatePayload.dev_ios = increment(1);
      else if (isAndroid) updatePayload.dev_android = increment(1);

      const isPwa = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
      if (isPwa) updatePayload.dev_pwa = increment(1);

      try {
        localStorage.setItem(LAST_VISIT_DATE_KEY, today);
        localStorage.setItem(FIRST_VISIT_FLAG_KEY, '1');
      } catch (_) {}
    }

    await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'analytics_daily', today), updatePayload, { merge: true });
  } catch (_) {
    // 통계 기록 실패가 메인 앱 UX에 영향을 주지 않도록 무시
  }
}

async function trackTabUsage(tabId) {
  if (!db || !tabId || isAnalyticsExcluded() || window.__MJ_DEMO_MODE__) return;
  const allowedTabs = ['dashboard', 'injections', 'stock', 'simulator', 'body', 'meals'];
  if (!allowedTabs.includes(tabId)) return;

  try {
    const today = getTodayDateKey();
    const key = `${today}:${tabId}`;
    let tracked = [];
    try {
      const raw = localStorage.getItem(TAB_TRACK_DATE_KEY);
      tracked = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(tracked)) tracked = [];
    } catch (_) { tracked = []; }

    // 하루에 같은 기기에서 같은 탭은 1회만 집계
    if (tracked.includes(key)) return;
    tracked = tracked.filter(x => String(x).startsWith(today)).concat(key);
    try { localStorage.setItem(TAB_TRACK_DATE_KEY, JSON.stringify(tracked)); } catch (_) {}

    await setDoc(
      doc(db, 'artifacts', appId, 'public', 'data', 'analytics_daily', today),
      { date: today, [`tab_${tabId}`]: increment(1), updatedAt: Date.now() },
      { merge: true }
    );
  } catch (_) {}
}

async function trackCustomEvent(eventKey) {
  const isDemoEvent = String(eventKey || '').startsWith('demo_');
  if (!db || !eventKey || isAnalyticsExcluded() || (window.__MJ_DEMO_MODE__ && !isDemoEvent)) return;
  const clean = String(eventKey).toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, 32);
  if (!clean) return;
  try {
    const today = getTodayDateKey();
    await setDoc(
      doc(db, 'artifacts', appId, 'public', 'data', 'analytics_daily', today),
      { date: today, [`evt_${clean}`]: increment(1), updatedAt: Date.now() },
      { merge: true }
    );
  } catch (_) {}
}

let externalAnalyticsLoaded = false;
async function loadExternalAnalytics() {
  if (!db || externalAnalyticsLoaded || isAnalyticsExcluded()) return;
  externalAnalyticsLoaded = true;
  try {
    const snap = await getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'site_config', 'analytics'));
    if (!snap.exists()) return;
    const data = snap.data() || {};
    const ga4Id = String(data.ga4Id || '').trim();
    const clarityId = String(data.clarityId || '').trim();

    if (/^G-[A-Z0-9]+$/i.test(ga4Id)) {
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4Id)}`;
      document.head.appendChild(s);
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', ga4Id, { anonymize_ip: true });
    }

    if (/^[a-z0-9]{6,20}$/i.test(clarityId)) {
      (function (c, l, a, r, i, t, y) {
        c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
        t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
        y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
      })(window, document, 'clarity', 'script', clarityId);
    }
  } catch (_) {}
}

async function loadRemoteChangelog() {
  const listEl = document.getElementById('changelog-list');
  if (!db || !listEl) return;
  try {
    const snap = await getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'site_config', 'changelog'));
    if (!snap.exists()) return;
    const items = Array.isArray(snap.data()?.items) ? snap.data().items : [];
    if (items.length === 0) return;
    listEl.innerHTML = items.map((entry, idx) => {
      const bullets = Array.isArray(entry.bullets)
        ? entry.bullets
        : String(entry.notes || '').split('\n').map(x => x.trim()).filter(Boolean);
      const badgeCls = idx === 0 ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-700';
      return `<div class="${idx > 0 ? 'space-y-1 pt-2 border-t border-slate-100' : 'space-y-1'}">
        <div class="flex items-center gap-2"><span class="px-2 py-0.5 rounded-md ${badgeCls} font-bold">${safeEscape(entry.version || '업데이트')}</span><span class="font-bold text-slate-900">${safeEscape(entry.date || '')}</span></div>
        <ul class="list-disc pl-4 text-slate-600 space-y-1 leading-relaxed break-keep">${bullets.map(b => `<li>${safeEscape(b).replace(/\*\*(.+?)\*\*/g, '<strong class="font-bold text-slate-800 dark:text-slate-100">$1</strong>')}</li>`).join('')}</ul>
      </div>`;
    }).join('');
  } catch (_) {}
}

// =========================================================================
// 원격 긴급 공지 배너 불러오기 및 렌더링
// =========================================================================
let siteNoticeItems = [];
let siteNoticeIdx = 0;
let siteNoticeTimer = null;
let siteNoticeVersion = '';

function renderSiteNoticeItem() {
  const banner = document.getElementById('site-notice-banner');
  if (!banner || siteNoticeItems.length === 0) return;
  const item = siteNoticeItems[siteNoticeIdx % siteNoticeItems.length];
  const toneStyles = {
    indigo: 'bg-indigo-600 text-white border-indigo-500',
    emerald: 'bg-emerald-600 text-white border-emerald-500',
    amber: 'bg-amber-500 text-slate-950 border-amber-400',
    rose: 'bg-rose-600 text-white border-rose-500'
  };
  const cls = toneStyles[item.tone] || toneStyles.indigo;
  const rawLink = String(item.linkUrl || '').trim();
  const isChangelogLink = rawLink === '#changelog' || rawLink === 'changelog';
  const isApiKeyLink = rawLink === '#apikey' || rawLink === 'apikey' || rawLink === '#api-key';
  const linkHtml = rawLink
    ? (isChangelogLink
        ? `<button type="button" onclick="window.openChangelogModal?.()" class="underline font-extrabold whitespace-nowrap ml-1.5 cursor-pointer">${safeEscape(item.linkLabel || '업데이트 내역 보기 →')}</button>`
        : isApiKeyLink
          ? `<button type="button" onclick="(window.openAuthModalWithApiKey || window.openAuthModal)?.()" class="underline font-extrabold whitespace-nowrap ml-1.5 cursor-pointer">${safeEscape(item.linkLabel || 'API 키 등록하기 →')}</button>`
          : `<a href="${safeEscape(rawLink)}" class="underline font-extrabold whitespace-nowrap ml-1.5">${safeEscape(item.linkLabel || '자세히 보기 →')}</a>`)
    : '';

  const navHtml = siteNoticeItems.length > 1
    ? `<div class="flex items-center gap-1 shrink-0 text-[10px] font-extrabold">
         <button type="button" onclick="window.stepSiteNotice(-1)" aria-label="이전 공지" class="px-1.5 py-0.5 rounded bg-black/15 hover:bg-black/25">◀</button>
         <span class="opacity-90">${siteNoticeIdx + 1}/${siteNoticeItems.length}</span>
         <button type="button" onclick="window.stepSiteNotice(1)" aria-label="다음 공지" class="px-1.5 py-0.5 rounded bg-black/15 hover:bg-black/25">▶</button>
       </div>`
    : '';

  banner.className = `relative w-full max-w-2xl mx-auto rounded-2xl border px-3.5 py-2 shadow-sm flex items-center justify-between gap-2 text-[11px] sm:text-xs font-bold ${cls}`;
  banner.innerHTML = `
    <div class="leading-none whitespace-nowrap truncate flex-1 min-w-0">${safeEscape(item.text)}${linkHtml}</div>
    ${navHtml}
    <button type="button" onclick="window.dismissSiteNotice('${safeEscape(siteNoticeVersion)}')" aria-label="공지 닫기" class="px-1.5 py-0.5 rounded-lg bg-black/15 hover:bg-black/25 text-xs font-extrabold shrink-0">✕</button>`;
}

window.stepSiteNotice = function (delta) {
  if (siteNoticeItems.length <= 1) return;
  siteNoticeIdx = (siteNoticeIdx + delta + siteNoticeItems.length) % siteNoticeItems.length;
  renderSiteNoticeItem();
};

async function loadAiQuotaConfig() {
  if (!db) return;
  try {
    const snap = await getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'site_config', 'ai_quota'));
    if (snap.exists()) {
      const lim = Number(snap.data()?.dailyLimit);
      if (Number.isFinite(lim) && lim >= 0 && lim <= 100 && typeof window.setFreeAiDailyLimit === 'function') {
        window.setFreeAiDailyLimit(lim);
      }
    }
  } catch (_) {}
}

async function loadSiteNoticeBanner() {
  const banner = document.getElementById('site-notice-banner');
  if (!db || !banner) return;
  try {
    const snap = await getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'site_config', 'notice'));
    if (!snap.exists()) { banner.classList.add('hidden'); return; }
    const data = snap.data();
    if (data?.expiresAt && Date.now() > Number(data.expiresAt)) { banner.classList.add('hidden'); if (siteNoticeTimer) { clearInterval(siteNoticeTimer); siteNoticeTimer = null; } return; }
    siteNoticeVersion = String(data?.updatedAt || '');

    // 다중 공지(items 배열) 우선, 없으면 기존 단일 공지 호환
    let list = [];
    if (Array.isArray(data?.items) && data.items.length > 0) {
      list = data.items.filter(it => it && it.enabled !== false && String(it.text || '').trim());
    } else if (data?.enabled && String(data?.text || '').trim()) {
      list = [{ text: data.text, linkUrl: data.linkUrl || '', linkLabel: data.linkLabel || '', tone: data.tone || 'indigo', enabled: true }];
    }

    if (data?.enabled === false || list.length === 0) {
      banner.classList.add('hidden');
      if (siteNoticeTimer) { clearInterval(siteNoticeTimer); siteNoticeTimer = null; }
      return;
    }

    try {
      const dismissedTs = localStorage.getItem(NOTICE_DISMISSED_KEY);
      if (dismissedTs && String(dismissedTs) === siteNoticeVersion) {
        banner.classList.add('hidden');
        return;
      }
    } catch (_) {}

    siteNoticeItems = list;
    siteNoticeIdx = 0;
    renderSiteNoticeItem();

    if (siteNoticeTimer) { clearInterval(siteNoticeTimer); siteNoticeTimer = null; }
    if (siteNoticeItems.length > 1) {
      siteNoticeTimer = setInterval(() => {
        siteNoticeIdx = (siteNoticeIdx + 1) % siteNoticeItems.length;
        renderSiteNoticeItem();
      }, 5000);
    }
  } catch (_) {}
}

window.dismissSiteNotice = function (ts) {
  try { localStorage.setItem(NOTICE_DISMISSED_KEY, String(ts)); } catch (_) {}
  if (siteNoticeTimer) { clearInterval(siteNoticeTimer); siteNoticeTimer = null; }
  document.getElementById('site-notice-banner')?.classList.add('hidden');
};

// =========================================================================
// Google 로그인 UI & 사용자별 클라우드 동기화
// =========================================================================

function getActiveKakaoJsKey() {
  if (DEFAULT_KAKAO_JS_KEY) return DEFAULT_KAKAO_JS_KEY.trim();
  try { return (localStorage.getItem(KAKAO_JS_KEY_STORAGE) || '').trim(); } catch { return ''; }
}

function getStoredKakaoUser() {
  try {
    const raw = localStorage.getItem(KAKAO_USER_STORAGE);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function loadKakaoSdk() {
  return new Promise((resolve, reject) => {
    if (window.Kakao) return resolve(window.Kakao);
    const script = document.createElement('script');
    script.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.2/kakao.min.js';
    script.crossOrigin = 'anonymous';
    script.onload = () => window.Kakao ? resolve(window.Kakao) : reject(new Error('Kakao SDK 로드 실패'));
    script.onerror = () => reject(new Error('Kakao SDK 스크립트를 불러오지 못했습니다.'));
    document.head.appendChild(script);
  });
}

async function handleKakaoCallbackIfNeeded() {
  const url = new URL(location.href);
  const code = url.searchParams.get('code');
  if (!code) return;
  try {
    // OIDC/커스텀 서버 연동 시 code를 전달할 수 있도록 안내 후 파라미터 정리
    url.searchParams.delete('code');
    history.replaceState({}, '', url.pathname + url.search + url.hash);
  } catch (_) {}
}

function updateAuthUI() {
  const btn = document.getElementById('auth-header-btn');
  const card = document.getElementById('auth-status-card');
  const loggedOutBox = document.getElementById('auth-logged-out-actions');
  const loggedInBox = document.getElementById('auth-logged-in-actions');
  const kakaoUser = getStoredKakaoUser();
  const isFirebaseUser = Boolean(currentUser && !currentUser.isAnonymous);
  const isKakaoOidcUser = isFirebaseUser && (currentUser.providerData || []).some(p => p?.providerId === 'oidc.kakao');
  const isGoogleUser = isFirebaseUser && !isKakaoOidcUser;
  const isLoggedIn = isFirebaseUser || Boolean(kakaoUser);

  const kakaoBubbleSvg = `<svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="#191919"><path d="M12 3C6.48 3 2 6.52 2 10.86c0 2.78 1.84 5.22 4.62 6.62-.15.54-.98 3.47-1.01 3.69 0 0-.02.17.09.24.11.06.24.01.24.01.32-.04 3.7-2.44 4.28-2.85.58.08 1.17.13 1.78.13 5.52 0 10-3.52 10-7.84C22 6.52 17.52 3 12 3z"/></svg>`;
  if (btn) {
    const labelName = isFirebaseUser ? (currentUser.displayName || (isKakaoOidcUser ? '카카오' : '내 계정')) : (kakaoUser?.nickname || '카카오');
    const avatarBadge = isGoogleUser
      ? `<span class="w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] font-extrabold flex items-center justify-center">${safeEscape(labelName.slice(0, 1))}</span>`
      : `<span class="w-5 h-5 rounded-full bg-[#FEE500] text-[#191919] flex items-center justify-center">${kakaoBubbleSvg}</span>`;
    btn.innerHTML = isLoggedIn
      ? `${avatarBadge}<span class="hidden sm:inline max-w-[76px] truncate">${safeEscape(labelName)}</span><span class="w-2 h-2 rounded-full bg-emerald-500"></span>`
      : `<span class="inline-flex items-center -space-x-1 shrink-0"><svg class="w-3.5 h-3.5 relative z-10 rounded-full bg-white ring-1 ring-white" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"/><path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"/><path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg><span class="w-3.5 h-3.5 rounded-full bg-[#FEE500] inline-flex items-center justify-center ring-1 ring-white">${kakaoBubbleSvg}</span></span><span>로그인</span>`;
  }
  if (card) {
    if (isKakaoOidcUser) {
      card.innerHTML = `<div class="font-extrabold text-slate-900 flex items-center gap-1.5"><span class="w-5 h-5 rounded-full bg-[#FEE500] inline-flex items-center justify-center">${kakaoBubbleSvg}</span>${safeEscape(currentUser.displayName || '카카오 사용자')}</div><div class="text-[11px] text-slate-500">${safeEscape(currentUser.email || '')}</div><div class="text-[10px] text-emerald-700 font-bold mt-0.5">● ${safeEscape(syncStatusText)}</div>`;
    } else if (isGoogleUser) {
      card.innerHTML = `<div class="font-extrabold text-slate-900">${safeEscape(currentUser.displayName || 'Google 사용자')}</div><div class="text-[11px] text-slate-500">${safeEscape(currentUser.email || '')}</div><div class="text-[10px] text-emerald-700 font-bold mt-0.5">● ${safeEscape(syncStatusText)}</div>`;
    } else if (kakaoUser) {
      card.innerHTML = `<div class="font-extrabold text-slate-900 flex items-center gap-1.5"><span class="px-1.5 py-0.5 rounded bg-[#FEE500] text-[#191919] text-[10px] font-black">K</span>${safeEscape(kakaoUser.nickname || '카카오 사용자')}</div><div class="text-[11px] text-slate-500">${safeEscape(kakaoUser.email || '카카오 계정 연결됨')}</div><div class="text-[10px] text-amber-700 font-bold mt-0.5">● 카카오 연결됨 (기기 로컬 저장 모드)</div>`;
    } else {
      card.innerHTML = `<div class="font-bold text-slate-800">현재 비로그인 상태입니다</div><p class="text-[11px] text-slate-500 mt-0.5">Google 또는 카카오 계정으로 로그인해 기록을 관리할 수 있습니다.</p>`;
    }
  }
  if (loggedOutBox && loggedInBox) {
    loggedOutBox.classList.toggle('hidden', isLoggedIn);
    loggedInBox.classList.toggle('hidden', !isLoggedIn);
  }
}

function getLocalHasApiKey() {
  try {
    const keyName = (typeof CUSTOM_API_KEY_STORAGE === 'string' && CUSTOM_API_KEY_STORAGE) ? CUSTOM_API_KEY_STORAGE : 'mj_custom_gemini_key_v1';
    return Boolean(String(localStorage.getItem(keyName) || '').trim());
  } catch {
    return false;
  }
}

const ANON_SYNC_ID_KEY = 'mj_anon_sync_id_v1';
let anonSyncTimer = null;

function getOrCreateAnonSyncId() {
  try {
    let id = String(localStorage.getItem(ANON_SYNC_ID_KEY) || '').trim();
    if (!/^anon_[a-zA-Z0-9_-]{8,40}$/.test(id)) {
      const rand = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
        : Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      id = `anon_${rand}`;
      localStorage.setItem(ANON_SYNC_ID_KEY, id);
    }
    return id;
  } catch (_) {
    return '';
  }
}

async function writeAnonActivitySnapshot(incrementAi = false) {
  if (!db || window.__MJ_DEMO_MODE__) return;
  if (currentUser && !currentUser.isAnonymous) return;
  try {
    const anonId = getOrCreateAnonSyncId();
    if (!anonId) return;
    const data = (typeof window.exportStatePayload === 'function' ? window.exportStatePayload(false) : {}) || {};
    const injCount = Array.isArray(data.injections) ? data.injections.length : 0;
    const bodyCount = Array.isArray(data.bodyLogs) ? data.bodyLogs.length : 0;
    const mealCount = data.mealLogs && typeof data.mealLogs === 'object'
      ? Object.values(data.mealLogs).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0) : 0;
    const workoutCount = data.workoutLogs && typeof data.workoutLogs === 'object'
      ? Object.values(data.workoutLogs).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0) : 0;
    const rawBodyLogs = Array.isArray(window.state?.bodyLogs) ? window.state.bodyLogs : (Array.isArray(data.bodyLogs) ? data.bodyLogs : []);
    const photoCount = rawBodyLogs.filter(b => b && (b.photo || b.photoDataUrl || b.photoUrl)).length;
    const pfTotal = data.penStock?.byDose ? Object.values(data.penStock.byDose).reduce((s, v) => s + (Number(v) || 0), 0) : 0;
    const kpTotal = (data.kwikpen?.stock ? Object.values(data.kwikpen.stock).reduce((s, v) => s + (Number(v) || 0), 0) : 0) + (data.kwikpen?.activePen ? 1 : 0);
    const penMode = (pfTotal > 0 && kpTotal > 0) ? 'both' : (kpTotal > 0 ? 'kwikpen' : (pfTotal > 0 ? 'prefilled' : 'none'));
    let hasHealthSync = false;
    try { hasHealthSync = Boolean(localStorage.getItem('mj_hc_last_pull_v1') || localStorage.getItem('mj_hc_sync_code_v1')); } catch (_) {}
    const totalRecords = injCount + bodyCount + mealCount + workoutCount;
    const hasApiKey = getLocalHasApiKey();
    // 필터: 실제 기록 1건 이상 또는 개인 API 키 등록 익명 사용자만 집계
    if (totalRecords < 1 && !hasApiKey && !incrementAi) return;
    const now = new Date();
    const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const docData = {
      uid: anonId,
      provider: '익명',
      maskedName: `익명-${anonId.slice(-4).toUpperCase()}`,
      injCount,
      bodyCount,
      mealCount,
      workoutCount,
      photoCount,
      penMode,
      hasHealthSync,
      totalRecords,
      hasApiKey,
      lastSyncMs: Date.now(),
      todayKey: (typeof getTodayStr === 'function' ? getTodayStr() : localToday),
      updatedAt: serverTimestamp()
    };
    if (incrementAi) docData.aiTotalCount = increment(1);
    await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'sync_activity', anonId), docData, { merge: true });
  } catch (_) {}
}

function scheduleAnonActivitySync() {
  if (window.__MJ_DEMO_MODE__ || !db || (currentUser && !currentUser.isAnonymous)) return;
  clearTimeout(anonSyncTimer);
  anonSyncTimer = setTimeout(() => writeAnonActivitySnapshot(false), 5000);
}

async function writeSyncActivitySnapshot(user, payload = null, incrementSync = false, incrementAi = false) {
  if (!db || !user || user.isAnonymous) return;
  try {
    const data = payload || (typeof window.exportStatePayload === 'function' ? window.exportStatePayload(false) : {}) || {};
    const providerId = user.providerData?.[0]?.providerId || '';
    const isKakao = providerId.includes('kakao') || String(user.uid || '').startsWith('kakao');
    const provider = isKakao ? '카카오' : 'Google';
    const rawName = String(user.displayName || user.email?.split('@')?.[0] || (isKakao ? '카카오회원' : '사용자')).trim();
    const maskedName = rawName.length <= 2 ? (rawName.slice(0, 1) + '*') : (rawName.slice(0, 2) + '*'.repeat(Math.min(4, Math.max(1, rawName.length - 2))));
    const injCount = Array.isArray(data.injections) ? data.injections.length : 0;
    const bodyCount = Array.isArray(data.bodyLogs) ? data.bodyLogs.length : 0;
    const mealCount = data.mealLogs && typeof data.mealLogs === 'object'
      ? Object.values(data.mealLogs).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0) : 0;
    const workoutCount = data.workoutLogs && typeof data.workoutLogs === 'object'
      ? Object.values(data.workoutLogs).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0) : 0;
    const rawBodyLogs = Array.isArray(window.state?.bodyLogs) ? window.state.bodyLogs : (Array.isArray(data.bodyLogs) ? data.bodyLogs : []);
    const photoCount = rawBodyLogs.filter(b => b && (b.photo || b.photoDataUrl || b.photoUrl)).length;
    const pfTotal = data.penStock?.byDose ? Object.values(data.penStock.byDose).reduce((s, v) => s + (Number(v) || 0), 0) : 0;
    const kpTotal = (data.kwikpen?.stock ? Object.values(data.kwikpen.stock).reduce((s, v) => s + (Number(v) || 0), 0) : 0) + (data.kwikpen?.activePen ? 1 : 0);
    const penMode = (pfTotal > 0 && kpTotal > 0) ? 'both' : (kpTotal > 0 ? 'kwikpen' : (pfTotal > 0 ? 'prefilled' : 'none'));
    let hasHealthSync = false;
    try { hasHealthSync = Boolean(localStorage.getItem('mj_hc_last_pull_v1') || localStorage.getItem('mj_hc_sync_code_v1')); } catch (_) {}
    const totalRecords = injCount + bodyCount + mealCount + workoutCount;
    const now = new Date();
    const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const docData = {
      uid: user.uid,
      provider,
      maskedName,
      injCount,
      bodyCount,
      mealCount,
      workoutCount,
      photoCount,
      penMode,
      hasHealthSync,
      totalRecords,
      hasApiKey: getLocalHasApiKey(),
      ...(typeof window.getPushActivitySnapshot === 'function' ? window.getPushActivitySnapshot() : {}),
      lastSyncMs: Date.now(),
      todayKey: (typeof getTodayStr === 'function' ? getTodayStr() : localToday),
      updatedAt: serverTimestamp()
    };
    try {
      const kstToday = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const qState = (typeof window.getFreeAiQuotaState === 'function')
        ? window.getFreeAiQuotaState()
        : (() => {
            const raw = JSON.parse(localStorage.getItem('mj_free_ai_quota_v1') || 'null');
            const lim = Number(localStorage.getItem('mj_free_ai_limit_v1') || 10);
            if (raw && raw.date === kstToday) return { used: Number(raw.used || 0), limit: Number(raw.limit || lim) };
            return { used: 0, limit: lim };
          })();
      docData.aiUsedDate = kstToday;
      docData.aiUsedToday = Number(qState.used || 0);
      docData.aiDailyLimit = Number(qState.limit || 10);
    } catch (_) {}
    if (incrementSync) docData.syncCount = increment(1);
    if (incrementAi) docData.aiTotalCount = increment(1);
    await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'sync_activity', user.uid), docData, { merge: true });
  } catch (_) {}
}

async function pushToCloud(showMessage = false, force = false) {
  if (!db || !currentUser || typeof window.exportStatePayload !== 'function') return;
  if (!force && !showMessage && !initialCloudSyncDone) return;
  try {
    syncStatusText = '동기화 중...';
    updateAuthUI();
    const payload = window.exportStatePayload(false);
    await setDoc(getUserDocRef(currentUser.uid), payload);
    await writeSyncActivitySnapshot(currentUser, payload, true);
    lastSyncAt = Date.now();
    syncStatusText = '클라우드 자동 동기화 완료';
    updateAuthUI();
    if (showMessage && typeof window.showToast === 'function') window.showToast('클라우드에 저장되었습니다!');
  } catch (_) {
    try { trackCustomEvent('sync_error'); } catch (__) {}
    syncStatusText = '동기화 오류';
    updateAuthUI();
    if (showMessage && typeof window.showToast === 'function') window.showToast('클라우드 저장 오류', 'error');
  }
}

async function pullFromCloud(showMessage = false) {
  if (!db || !currentUser || typeof window.applyCloudPayload !== 'function') return;
  try {
    const snap = await getDoc(getUserDocRef(currentUser.uid));
    if (snap.exists()) {
      isRemoteUpdating = true;
      window.applyCloudPayload(snap.data(), false);
      isRemoteUpdating = false;
      lastSyncAt = Date.now();
      syncStatusText = '클라우드 자동 동기화 완료';
      updateAuthUI();
      if (showMessage && typeof window.showToast === 'function') window.showToast('클라우드 데이터를 불러왔습니다!');
    } else if (showMessage && typeof window.showToast === 'function') {
      window.showToast('클라우드에 저장된 기록이 없습니다.');
    }
  } catch (_) {
    if (showMessage && typeof window.showToast === 'function') window.showToast('불러오기 실패', 'error');
  }
}

function attachUserCloudSync(user) {
  detachDocListener();
  initialCloudSyncDone = false;
  if (!db || !user) return;
  // 로그인 직후 기록이 0건인 사용자(카카오/Google 신규 로그인 포함)도 어드민 활동 목록에 1회 기록
  writeSyncActivitySnapshot(user, null, false);
  unsubDoc = onSnapshot(getUserDocRef(user.uid), (snap) => {
    const firstLoad = !initialCloudSyncDone;
    initialCloudSyncDone = true;
    if (snap.exists() && typeof window.applyCloudPayload === 'function') {
      const remoteData = snap.data();
      const remoteUpdatedAt = Number(remoteData?.updatedAt || 0);
      const localSaveAt = Number(window.__mjLastLocalSaveAt || 0);
      if (!firstLoad && pushTimer && localSaveAt > 0 && remoteUpdatedAt > 0 && remoteUpdatedAt < localSaveAt) {
        return;
      }
      isRemoteUpdating = true;
      window.applyCloudPayload(remoteData, false);
      isRemoteUpdating = false;
      lastSyncAt = Date.now();
      syncStatusText = '클라우드 자동 동기화 완료';
      updateAuthUI();
    }
  }, () => {
    initialCloudSyncDone = true;
    syncStatusText = '실시간 동기화 대기';
    updateAuthUI();
  });
}

async function initCloudEngine() {
  detachDocListener();
  if (typeof unsubAuth === 'function') { unsubAuth(); unsubAuth = null; }
  if (fbApp) {
    try { await deleteApp(fbApp); } catch (_) {}
    fbApp = null; auth = null; db = null;
  }
  const cfg = getActiveFirebaseConfig();
  if (!cfg) {
    currentUser = null;
    syncStatusText = '로컬 저장 모드';
    updateAuthUI();
    return;
  }
  try {
    fbApp = getApps().length > 0 ? getApps()[0] : initializeApp(cfg);
    auth = getAuth(fbApp);
    db = getFirestore(fbApp);

    if (configSource === 'env') {
      if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
        await signInWithCustomToken(auth, __initial_auth_token);
      } else {
        await signInAnonymously(auth);
      }
    } else {
      try { await getRedirectResult(auth); } catch (_) {}
    }

    // 원격 공지 배너 · 변경이력 · 외부 분석(GA4/Clarity) 로드
    loadSiteNoticeBanner();
    loadRemoteChangelog();
    loadExternalAnalytics();
    loadAiQuotaConfig();

    unsubAuth = onAuthStateChanged(auth, (user) => {
      currentUser = user;
      if (user && (!user.isAnonymous || configSource === 'env')) {
        syncStatusText = '계정 연결됨';
        updateAuthUI();
        attachUserCloudSync(user);
      } else {
        detachDocListener();
        syncStatusText = '비로그인 (로컬 저장)';
        updateAuthUI();
      }
      if (typeof window.updateMealApiBadge === 'function') window.updateMealApiBadge();
      if (typeof window.updateAllAiQuotaLabels === 'function') window.updateAllAiQuotaLabels();
      // 관리자 계정 여부 확인 후 방문자 1회 집계 실행
      trackPageVisit();
    });
  } catch (_) {
    syncStatusText = '클라우드 설정 오류';
    updateAuthUI();
  }
}

window.CloudSync = {
  isSignedInForAi() {
    return Boolean(currentUser && !currentUser.isAnonymous);
  },
  async getAiIdToken() {
    if (!currentUser || currentUser.isAnonymous) return null;
    try {
      return await currentUser.getIdToken();
    } catch (_) {
      return null;
    }
  },
  async submitFeedbackToCloud(entry) {
    if (db) await addDoc(collection(db, 'artifacts', appId, 'feedback'), { ...entry, status: 'open', createdAt: Date.now() });
  },
  async loadSharedFoods(maxItems = 250) {
    if (!db) return [];
    try {
      const qRef = query(collection(db, 'artifacts', appId, 'public', 'data', 'shared_foods'), limit(maxItems));
      const snap = await getDocs(qRef);
      const list = [];
      snap.forEach((d) => {
        const v = d.data();
        if (v && v.name && Number.isFinite(Number(v.kcal))) {
          list.push({
            name: String(v.name).trim(),
            grams: Math.max(1, Math.round(Number(v.grams) || 100)),
            kcal: Math.max(0, Math.round(Number(v.kcal) || 0)),
            protein: Math.max(0, Number((Number(v.protein) || 0).toFixed(1))),
            carbs: Math.max(0, Number((Number(v.carbs) || 0).toFixed(1))),
            fat: Math.max(0, Number((Number(v.fat) || 0).toFixed(1))),
            keywords: String(v.keywords || '').trim(),
            source: v.source === 'label' ? 'label' : (v.source === 'manual' ? 'manual' : 'shared')
          });
        }
      });
      return list;
    } catch (_) {
      return [];
    }
  },
  async saveSharedFood(item) {
    if (!db || !item?.name) return false;
    try {
      const cleanName = String(item.name).trim().slice(0, 80);
      const docId = cleanName.toLowerCase().replace(/[^a-z0-9가-힣]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80);
      if (!docId) return false;
      let createdByUid = '';
      let createdByLabel = '';
      if (currentUser && !currentUser.isAnonymous) {
        const providerId = currentUser.providerData?.[0]?.providerId || '';
        const isKakao = providerId.includes('kakao') || String(currentUser.uid || '').startsWith('kakao');
        const provider = isKakao ? '카카오' : 'Google';
        const rawName = String(currentUser.displayName || currentUser.email?.split('@')?.[0] || (isKakao ? '카카오회원' : '사용자')).trim();
        const masked = rawName.length <= 2 ? (rawName.slice(0, 1) + '*') : (rawName.slice(0, 2) + '*'.repeat(Math.min(4, Math.max(1, rawName.length - 2))));
        createdByUid = currentUser.uid;
        createdByLabel = `${masked} (${provider})`;
      }
      await setDoc(
        doc(db, 'artifacts', appId, 'public', 'data', 'shared_foods', docId),
        {
          name: cleanName,
          grams: Math.max(1, Math.round(Number(item.grams) || 100)),
          kcal: Math.max(0, Math.round(Number(item.kcal) || 0)),
          protein: Math.max(0, Number((Number(item.protein) || 0).toFixed(1))),
          carbs: Math.max(0, Number((Number(item.carbs) || 0).toFixed(1))),
          fat: Math.max(0, Number((Number(item.fat) || 0).toFixed(1))),
          keywords: String(item.keywords || '').trim().slice(0, 120),
          source: item.source === 'label' ? 'label' : (item.source === 'manual' ? 'manual' : 'ai'),
          createdByUid,
          createdByLabel,
          updatedAt: Date.now()
        },
        { merge: true }
      );
      if (currentUser && !currentUser.isAnonymous) {
        await setDoc(
          doc(db, 'artifacts', appId, 'public', 'data', 'sync_activity', currentUser.uid),
          { sharedFoodCount: increment(1), updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {});
      }
      return true;
    } catch (_) {
      return false;
    }
  },
  trackTab(tabId) {
    trackTabUsage(tabId);
  },
  trackEvent(eventKey) {
    trackCustomEvent(eventKey);
  },
  schedulePush() {
    if (window.__MJ_DEMO_MODE__ || isRemoteUpdating || !db) return;
    if (!currentUser || currentUser.isAnonymous) {
      scheduleAnonActivitySync();
      return;
    }
    if (configSource !== 'env' && currentUser.isAnonymous) return;
    if (!initialCloudSyncDone) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushTimer = null;
      pushToCloud(false);
    }, 3500);
  },
  async signInWithGoogle() {
    if (!auth) return;
    try {
      const p = new GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, p);
      if (typeof window.showToast === 'function') window.showToast('Google 계정으로 로그인되었습니다!');
      if (typeof window.closeAuthModal === 'function') window.closeAuthModal();
    } catch (err) {
      if (err?.code === 'auth/popup-blocked') {
        await signInWithRedirect(auth, new GoogleAuthProvider());
      }
    }
  },
  async signInWithKakao() {
    // 1) Firebase OIDC (oidc.kakao)가 설정되어 있는 경우 우선 시도
    if (auth) {
      try {
        const provider = new OAuthProvider('oidc.kakao');
        provider.addScope('profile_nickname');
        provider.addScope('account_email');
        await signInWithPopup(auth, provider);
        if (typeof window.showToast === 'function') window.showToast('카카오 계정으로 로그인되었습니다!');
        if (typeof window.closeAuthModal === 'function') window.closeAuthModal();
        return;
      } catch (err) {
        const code = err?.code || '';
        if (code === 'auth/popup-blocked') {
          await signInWithRedirect(auth, new OAuthProvider('oidc.kakao'));
          return;
        }
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;

        // OIDC 자체가 미설정인 경우에만 JS 키 방식 폴백 시도
        const oidcNotConfigured = code === 'auth/operation-not-allowed' || code === 'auth/invalid-provider-id' || code === 'auth/configuration-not-found';
        if (!oidcNotConfigured || !getActiveKakaoJsKey()) {
          const msg = code === 'auth/unauthorized-domain'
            ? 'Firebase 승인된 도메인에 현재 주소를 추가해 주세요. (auth/unauthorized-domain)'
            : `카카오 로그인 실패 (${code || err?.message || '알 수 없는 오류'})`;
          if (typeof window.showToast === 'function') window.showToast(msg, 'error');
          return;
        }
      }
    }

    // 2) Kakao JavaScript SDK 방식 (카카오 디벨로퍼스 JS 키 필요)
    const jsKey = getActiveKakaoJsKey();
    if (!jsKey) {
      document.getElementById('cloud-cfg-form')?.classList.remove('hidden');
      const icon = document.getElementById('cloud-cfg-toggle-icon');
      if (icon) icon.textContent = '▲';
      if (typeof window.showToast === 'function') {
        window.showToast('카카오 로그인을 활성화하려면 아래 설정에서 Kakao JavaScript 키를 입력하거나 Firebase OIDC(oidc.kakao)를 연결해 주세요.', 'error');
      }
      return;
    }

    try {
      const Kakao = await loadKakaoSdk();
      if (!Kakao.isInitialized()) Kakao.init(jsKey);
      if (Kakao.Auth?.authorize) {
        Kakao.Auth.authorize({
          redirectUri: location.origin + location.pathname,
          scope: 'profile_nickname'
        });
      }
    } catch (err) {
      if (typeof window.showToast === 'function') window.showToast(err?.message || '카카오 로그인 실행 중 오류가 발생했습니다.', 'error');
    }
  },
  saveKakaoJsKey(k) {
    const clean = String(k || '').trim();
    try {
      if (clean) localStorage.setItem(KAKAO_JS_KEY_STORAGE, clean);
      else localStorage.removeItem(KAKAO_JS_KEY_STORAGE);
    } catch (_) {}
    if (typeof window.showToast === 'function') window.showToast(clean ? '카카오 JavaScript 키가 저장되었습니다.' : '카카오 키가 삭제되었습니다.');
  },
  async signOutUser() {
    if (!auth) return;
    const localPhotoCount = Array.isArray(window.state?.bodyLogs)
      ? window.state.bodyLogs.filter(b => b && b.photo).length
      : 0;
    const doSignOut = async () => {
      clearTimeout(pushTimer);
      pushTimer = null;
      initialCloudSyncDone = false;
      detachDocListener();
      try { localStorage.removeItem(KAKAO_USER_STORAGE); } catch (_) {}
      await signOut(auth);
      currentUser = null;
      if (typeof window.applyCloudPayload === 'function') window.applyCloudPayload(null, true);
      updateAuthUI();
      if (typeof window.closeAuthModal === 'function') window.closeAuthModal();
    };
    if (localPhotoCount > 0 && typeof window.openConfirm === 'function') {
      window.openConfirm(
        '첨부 사진 삭제 안내',
        `기기에만 보관된 체성분 첨부 사진 ${localPhotoCount}장이 있습니다. 로그아웃하면 이 기기의 사진도 함께 지워집니다. 계속 로그아웃할까요? (필요하면 먼저 백업해 주세요)`,
        () => { doSignOut(); }
      );
      return;
    }
    await doSignOut();
  },
  pushNow(m, force = false) { pushToCloud(m, force); },
  pullNow(m) { pullFromCloud(m); },
  refreshSyncActivity() { if (currentUser && !currentUser.isAnonymous) writeSyncActivitySnapshot(currentUser, null, false, false); else writeAnonActivitySnapshot(false); },
  recordUserAiUsage() {
    if (currentUser && !currentUser.isAnonymous) writeSyncActivitySnapshot(currentUser, null, false, true);
    else writeAnonActivitySnapshot(true);
  },
  renderModal() { updateAuthUI(); },
  getSavedConfigText() {
    try { return localStorage.getItem(CUSTOM_CLOUD_CFG_KEY) || ''; } catch { return ''; }
  },
  async saveCustomConfig(t) {
    localStorage.setItem(CUSTOM_CLOUD_CFG_KEY, t.trim());
    await handleKakaoCallbackIfNeeded();
initCloudEngine();
    if (typeof window.showToast === 'function') window.showToast('연결 저장됨');
  },
  async clearCustomConfig() {
    localStorage.removeItem(CUSTOM_CLOUD_CFG_KEY);
    await initCloudEngine();
    if (typeof window.showToast === 'function') window.showToast('초기화됨');
  }
};

initCloudEngine();
