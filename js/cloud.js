// =========================================================================
// 마즌자로 · Google 로그인 & 사용자별 클라우드 동기화 모듈 (js/cloud.js)
// <script type="module" src="./js/cloud.js"></script> 로 로드됩니다.
// =========================================================================
import { initializeApp, getApps, deleteApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect,
  getRedirectResult, signInWithCustomToken, signInAnonymously, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, collection, addDoc, onSnapshot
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
const appId = typeof __app_id !== 'undefined' ? __app_id : 'majeunjaro-web';

let fbApp = null, auth = null, db = null, currentUser = null, unsubDoc = null, unsubAuth = null;
let pushTimer = null, lastSyncAt = null, syncStatusText = '로컬 저장 모드', isRemoteUpdating = false, configSource = 'none';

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

function updateAuthUI() {
  const btn = document.getElementById('auth-header-btn');
  const card = document.getElementById('auth-status-card');
  const loggedOutBox = document.getElementById('auth-logged-out-actions');
  const loggedInBox = document.getElementById('auth-logged-in-actions');
  const isGoogleUser = Boolean(currentUser && !currentUser.isAnonymous);

  if (btn) {
    btn.innerHTML = isGoogleUser
      ? `<span class="w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] font-extrabold flex items-center justify-center">${safeEscape((currentUser.displayName || 'U').slice(0, 1))}</span><span class="hidden sm:inline max-w-[76px] truncate">${safeEscape(currentUser.displayName || '내 계정')}</span><span class="w-2 h-2 rounded-full bg-emerald-500"></span>`
      : `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"/><path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"/><path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg><span>로그인</span>`;
  }
  if (card) {
    card.innerHTML = isGoogleUser
      ? `<div class="font-extrabold text-slate-900">${safeEscape(currentUser.displayName || 'Google 사용자')}</div><div class="text-[11px] text-slate-500">${safeEscape(currentUser.email || '')}</div><div class="text-[10px] text-emerald-700 font-bold mt-0.5">● ${safeEscape(syncStatusText)}</div>`
      : `<div class="font-bold text-slate-800">현재 비로그인 상태입니다</div><p class="text-[11px] text-slate-500 mt-0.5">Google 계정으로 로그인하면 기록이 클라우드에 동기화됩니다.</p>`;
  }
  if (loggedOutBox && loggedInBox) {
    loggedOutBox.classList.toggle('hidden', isGoogleUser);
    loggedInBox.classList.toggle('hidden', !isGoogleUser);
  }
}

async function pushToCloud(showMessage = false) {
  if (!db || !currentUser || typeof window.exportStatePayload !== 'function') return;
  try {
    syncStatusText = '동기화 중...';
    updateAuthUI();
    await setDoc(getUserDocRef(currentUser.uid), window.exportStatePayload(false), { merge: true });
    lastSyncAt = Date.now();
    syncStatusText = '클라우드 자동 동기화 완료';
    updateAuthUI();
    if (showMessage && typeof window.showToast === 'function') window.showToast('클라우드에 저장되었습니다!');
  } catch (_) {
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
  if (!db || !user) return;
  unsubDoc = onSnapshot(getUserDocRef(user.uid), (snap) => {
    if (snap.exists() && typeof window.applyCloudPayload === 'function') {
      isRemoteUpdating = true;
      window.applyCloudPayload(snap.data(), false);
      isRemoteUpdating = false;
      lastSyncAt = Date.now();
      syncStatusText = '클라우드 자동 동기화 완료';
      updateAuthUI();
    }
  }, () => {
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
    });
  } catch (_) {
    syncStatusText = '클라우드 설정 오류';
    updateAuthUI();
  }
}

window.CloudSync = {
  async submitFeedbackToCloud(entry) {
    if (db) await addDoc(collection(db, 'artifacts', appId, 'feedback'), { ...entry, createdAt: Date.now() });
  },
  schedulePush() {
    if (isRemoteUpdating || !db || !currentUser || (configSource !== 'env' && currentUser.isAnonymous)) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => pushToCloud(false), 700);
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
  async signOutUser() {
    if (!auth) return;
    detachDocListener();
    await signOut(auth);
    currentUser = null;
    if (typeof window.applyCloudPayload === 'function') window.applyCloudPayload(null, true);
    updateAuthUI();
    if (typeof window.closeAuthModal === 'function') window.closeAuthModal();
  },
  pushNow(m) { pushToCloud(m); },
  pullNow(m) { pullFromCloud(m); },
  renderModal() { updateAuthUI(); },
  getSavedConfigText() {
    try { return localStorage.getItem(CUSTOM_CLOUD_CFG_KEY) || ''; } catch { return ''; }
  },
  async saveCustomConfig(t) {
    localStorage.setItem(CUSTOM_CLOUD_CFG_KEY, t.trim());
    await initCloudEngine();
    if (typeof window.showToast === 'function') window.showToast('연결 저장됨');
  },
  async clearCustomConfig() {
    localStorage.removeItem(CUSTOM_CLOUD_CFG_KEY);
    await initCloudEngine();
    if (typeof window.showToast === 'function') window.showToast('초기화됨');
  }
};

initCloudEngine();
