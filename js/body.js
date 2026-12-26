// =========================================================================
// 마즌자로 · 체성분 · AI 인식 · AI 코멘트 · 엑셀 모듈 (js/body.js)
// 공용 Gemini API 호출(x-goog-api-key) · 사진 인식 · 체성분/시뮬레이터 AI 의견 · 그래프 · 엑셀
// =========================================================================

const AI_OPINION_STORAGE = {
  BODY: 'mj_ai_opinion_body_v1',
  SIM: 'mj_ai_opinion_sim_v1'
};
const CUSTOM_API_MODEL_STORAGE = 'mj_custom_gemini_model_v1';
const FREE_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash'
];
const MJ_AI_PROXY_URL = 'https://majeunjaro-ai-proxy.myongkkoyariong.workers.dev';
const FREE_AI_QUOTA_STORAGE = 'mj_free_ai_quota_v1';
const FREE_AI_LIMIT_STORAGE = 'mj_free_ai_limit_v1';
const DEFAULT_FREE_AI_LIMIT = 10;

function getFreeAiKstDate() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getFreeAiDailyLimit() {
  try {
    const v = localStorage.getItem(FREE_AI_LIMIT_STORAGE);
    if (v !== null && v !== '') {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0 && n <= 100) return Math.floor(n);
    }
  } catch (_) {}
  return DEFAULT_FREE_AI_LIMIT;
}

function setFreeAiDailyLimit(limit) {
  const n = Math.floor(Number(limit));
  if (!Number.isFinite(n) || n < 0 || n > 100) return;
  try { localStorage.setItem(FREE_AI_LIMIT_STORAGE, String(n)); } catch (_) {}
  try {
    const today = getFreeAiKstDate();
    const raw = JSON.parse(localStorage.getItem(FREE_AI_QUOTA_STORAGE) || 'null');
    if (raw && raw.date === today && typeof raw.used === 'number') {
      localStorage.setItem(FREE_AI_QUOTA_STORAGE, JSON.stringify({
        date: today,
        used: raw.used,
        remaining: Math.max(0, n - raw.used),
        limit: n
      }));
    }
  } catch (_) {}
  updateAllAiQuotaLabels();
  if (typeof updateMealApiBadge === 'function') updateMealApiBadge();
  if (typeof updateAllAiQuotaLabels === 'function') updateAllAiQuotaLabels();
}

function getFreeAiQuotaState() {
  const limit = getFreeAiDailyLimit();
  const today = getFreeAiKstDate();
  try {
    const raw = JSON.parse(localStorage.getItem(FREE_AI_QUOTA_STORAGE) || 'null');
    if (raw && raw.date === today) {
      const used = typeof raw.used === 'number'
        ? Math.max(0, raw.used)
        : (typeof raw.remaining === 'number' ? Math.max(0, Number(raw.limit ?? limit) - raw.remaining) : 0);
      return {
        used,
        remaining: Math.max(0, limit - used),
        limit
      };
    }
  } catch (_) {}
  return { used: 0, remaining: limit, limit };
}

function setFreeAiQuotaState(remaining, limit = getFreeAiDailyLimit()) {
  const lim = Number.isFinite(Number(limit)) && Number(limit) >= 0 ? Math.floor(Number(limit)) : getFreeAiDailyLimit();
  const rem = Math.max(0, Math.min(lim, Math.floor(Number(remaining))));
  const used = Math.max(0, lim - rem);
  try {
    localStorage.setItem(FREE_AI_LIMIT_STORAGE, String(lim));
    localStorage.setItem(FREE_AI_QUOTA_STORAGE, JSON.stringify({
      date: getFreeAiKstDate(),
      used,
      remaining: rem,
      limit: lim
    }));
  } catch (_) {}
  updateAllAiQuotaLabels();
  if (typeof updateMealApiBadge === 'function') updateMealApiBadge();
}

function updateAllAiQuotaLabels() {
  const hasOwnKey = Boolean(getStoredGeminiApiKey());
  const isSignedIn = Boolean(window.CloudSync?.isSignedInForAi?.());
  const q = getFreeAiQuotaState();
  const text = `${q.remaining}/${q.limit}`;

  // 1) 모든 AI 버튼 안의 짧은 알약 배지 (무료: 10/10, 개인 키 등록: 초록 ∞)
  document.querySelectorAll('.ai-quota-pill').forEach((el) => {
    el.classList.remove('hidden');
    if (hasOwnKey) {
      el.textContent = '∞';
      el.classList.add('bg-emerald-500/25', 'text-emerald-100');
      el.classList.remove('opacity-60');
      el.title = '개인 API 키 연결됨 (무제한)';
      return;
    }
    el.textContent = text;
    el.classList.remove('bg-emerald-500/25', 'text-emerald-100');
    el.classList.toggle('opacity-60', q.remaining <= 0);
    el.title = `오늘 무료 AI 남은 횟수: ${q.remaining}/${q.limit}회`;
  });

  // 2) 홈 상단 툴바 왼쪽 AI 알약 버튼
  const dashPill = document.getElementById('dash-ai-quota-btn');
  if (dashPill) {
    if (hasOwnKey) {
      dashPill.innerHTML = '<span>🔑<span class="tb-label"> AI</span> ∞</span>';
      dashPill.className = 'inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-extrabold text-emerald-700 whitespace-nowrap shrink-0 transition-colors';
    } else if (isSignedIn) {
      dashPill.innerHTML = `<span>✨<span class="tb-label"> AI</span> ${q.remaining}/${q.limit}</span>`;
      dashPill.className = 'inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[11px] font-extrabold text-indigo-700 whitespace-nowrap shrink-0 transition-colors';
    } else {
      dashPill.innerHTML = `<span>✨<span class="tb-label"> AI</span> ${q.remaining}/${q.limit}</span>`;
      dashPill.className = 'inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-[11px] font-extrabold text-indigo-700 whitespace-nowrap shrink-0 transition-colors';
    }
  }

  // 3) 체성분 카드 엑셀 아래 상태 링크
  const bodyLink = document.getElementById('body-ai-status-link');
  if (bodyLink) {
    if (hasOwnKey) {
      bodyLink.textContent = '🔑 개인 AI 키 연결됨 (무제한)';
      bodyLink.className = 'text-[10px] font-bold text-emerald-600 hover:text-emerald-700 underline';
    } else if (isSignedIn) {
      bodyLink.textContent = `✨ 오늘 무료 AI ${q.remaining}/${q.limit}회 · 개인 키(무제한)`;
      bodyLink.className = 'text-[10px] font-bold text-indigo-600 hover:text-indigo-700 underline';
    } else {
      bodyLink.textContent = `✨ 로그인 시 하루 무료 AI (${q.remaining}/${q.limit}) · 개인 키(무제한)`;
      bodyLink.className = 'text-[10px] font-semibold text-slate-500 hover:text-indigo-600 underline';
    }
  }

  // 4) 무료 AI 모델 드롭다운: 개인 API 키 등록자만 변경 가능
  const modelWrap = document.getElementById('custom-api-model-wrap');
  const modelSel = document.getElementById('custom-api-model-select');
  const modelLockNote = document.getElementById('custom-api-model-lock-note');
  if (modelSel) {
    modelSel.disabled = !hasOwnKey;
    if (!hasOwnKey) modelSel.value = FREE_GEMINI_MODELS[0];
  }
  if (modelWrap) modelWrap.classList.toggle('opacity-60', !hasOwnKey);
  if (modelLockNote) modelLockNote.classList.toggle('hidden', hasOwnKey);
}

function ensureAiButtonPill(btn, baseText, darkBg = true) {
  if (!btn) return;
  btn.disabled = false;
  const pillCls = darkBg
    ? 'ai-quota-pill ml-1 inline-flex items-center px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold leading-none'
    : 'ai-quota-pill ml-1 inline-flex items-center px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-extrabold leading-none';
  btn.innerHTML = `${baseText} <span class="${pillCls}"></span>`;
  updateAllAiQuotaLabels();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => updateAllAiQuotaLabels());
} else {
  setTimeout(() => updateAllAiQuotaLabels(), 0);
}

// =========================================================================
// 공용 Gemini API 호출 엔진 (선택한 무료 모델 우선 + 나머지 2종 폴백)
// =========================================================================
function getStoredGeminiApiKey() {
  try {
    return String(localStorage.getItem(CUSTOM_API_KEY_STORAGE) || '').trim().replace(/^["']|["']$/g, '');
  } catch {
    return '';
  }
}

function canUseGeminiAi() {
  if (getStoredGeminiApiKey()) return true;
  return Boolean(window.CloudSync?.isSignedInForAi?.());
}

function getStoredGeminiModel() {
  try {
    const saved = String(localStorage.getItem(CUSTOM_API_MODEL_STORAGE) || '').trim();
    return FREE_GEMINI_MODELS.includes(saved) ? saved : FREE_GEMINI_MODELS[0];
  } catch {
    return FREE_GEMINI_MODELS[0];
  }
}

function saveCustomApiModel(modelName, silent = false) {
  const valid = FREE_GEMINI_MODELS.includes(modelName) ? modelName : FREE_GEMINI_MODELS[0];
  try { localStorage.setItem(CUSTOM_API_MODEL_STORAGE, valid); } catch (_) {}
  if (!silent) showToast(`AI 모델이 ${valid}로 설정되었습니다.`);
}

function openAuthModalWithApiKey() {
  if (typeof openAuthModal === 'function') openAuthModal();
  const box = document.getElementById('api-key-box');
  if (box) {
    box.classList.remove('hidden');
    const icon = document.getElementById('api-key-toggle-icon');
    if (icon) icon.textContent = '▲';
    const input = document.getElementById('custom-api-key-input');
    if (input) input.value = getStoredGeminiApiKey();
    const sel = document.getElementById('custom-api-model-select');
    if (sel) sel.value = getStoredGeminiModel();
    updateAllAiQuotaLabels();
    setTimeout(() => box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80);
  }
}

function toggleApiKeyBox() {
  const box = document.getElementById('api-key-box');
  const icon = document.getElementById('api-key-toggle-icon');
  if (!box) return;
  const willOpen = box.classList.contains('hidden');
  box.classList.toggle('hidden');
  if (icon) icon.textContent = willOpen ? '▲' : '▼';
  if (willOpen) {
    const input = document.getElementById('custom-api-key-input');
    if (input) input.value = getStoredGeminiApiKey();
    const sel = document.getElementById('custom-api-model-select');
    if (sel) sel.value = getStoredGeminiModel();
    updateAllAiQuotaLabels();
  }
}

function saveCustomApiKey() {
  const input = document.getElementById('custom-api-key-input');
  const sel = document.getElementById('custom-api-model-select');
  const val = String(input?.value || '').trim().replace(/^["']|["']$/g, '');
  if (sel?.value) saveCustomApiModel(sel.value, true);
  if (val) {
    localStorage.setItem(CUSTOM_API_KEY_STORAGE, val);
    showToast(`AI API 키 및 모델(${getStoredGeminiModel()})이 저장되었습니다.`);
  } else {
    localStorage.removeItem(CUSTOM_API_KEY_STORAGE);
    showToast('저장된 AI 키를 삭제했습니다.');
  }
  if (typeof updateMealApiBadge === 'function') updateMealApiBadge();
  if (typeof window.CloudSync?.refreshSyncActivity === 'function') window.CloudSync.refreshSyncActivity();
  if (val && typeof promptNextQuickStartStep === 'function') {
    setTimeout(() => promptNextQuickStartStep('api'), 250);
  }
  const box = document.getElementById('api-key-box');
  const icon = document.getElementById('api-key-toggle-icon');
  if (box) box.classList.add('hidden');
  if (icon) icon.textContent = '▼';
}

function isFreeTierUnavailableError(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('free tier is not available') || msg.includes('project-unavailable') || msg.includes('set up billing');
}

function formatGeminiErrorHtml(err, prefix = 'AI 요청을 불러오지 못했습니다.') {
  if (isFreeTierUnavailableError(err)) {
    try { window.CloudSync?.trackEvent?.('api_error_free_tier'); } catch (_) {}
    return `<div class="space-y-1.5 text-[11px] leading-relaxed text-rose-700">
      <div class="font-extrabold">이 API 키는 Google에서 무료 등급이 제한된 프로젝트입니다.</div>
      <div class="text-slate-700">카드(결제)를 등록하지 마세요! 무료 할당량이 열리지 않습니다.</div>
      <div class="text-slate-700"><strong>해결 방법:</strong><br>1. AI Studio의 <code>API 키</code> 화면에서 <strong>기기 인증(QR)</strong> 안내가 있는지 확인하거나,<br>2. <strong>평소 오래 쓰던 기존 @gmail.com 계정</strong>으로 새 키를 다시 발급해 주세요. <span class="text-slate-500">(새로 만든 구글 계정은 무료 등급이 막히는 경우가 많아요)</span></div>
      <button type="button" onclick="openAuthModalWithApiKey()" class="mt-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold">🔑 API 키 다시 등록하기</button>
    </div>`;
  }
  const msg = String(err?.message || '오류').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<span class="text-rose-600 font-bold">${prefix} (${msg})</span>`;
}

async function callGeminiAPI(payload, options = {}) {
  const apiKey = getStoredGeminiApiKey();
  const selectedModel = getStoredGeminiModel();

  // 개인 API 키가 없으면 구글·카카오 로그인 사용자용 Cloudflare 무료 프록시(일 10회) 사용
  if (!apiKey) {
    const idToken = typeof window.CloudSync?.getAiIdToken === 'function'
      ? await window.CloudSync.getAiIdToken()
      : null;
    if (!idToken) {
      const err = new Error('구글·카카오 로그인(하루 10회 무료) 또는 무료 Gemini API 키 등록 후 이용할 수 있습니다.');
      err.code = 'NO_KEY';
      throw err;
    }

    const proxyCtrl = typeof AbortController === 'function' ? new AbortController() : null;
    const proxyTimeout = proxyCtrl ? setTimeout(() => proxyCtrl.abort(), 25000) : null;
    let res;
    try {
      res = await fetch(MJ_AI_PROXY_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify({ payload, modelName: FREE_GEMINI_MODELS[0], ...(options?.purpose ? { purpose: options.purpose } : {}) }),
        ...(proxyCtrl ? { signal: proxyCtrl.signal } : {})
      });
    } catch (fetchErr) {
      if (fetchErr?.name === 'AbortError') {
        try { window.CloudSync?.trackEvent?.('ai_err_timeout'); } catch (_) {}
        throw new Error('무료 AI 서버 응답 시간이 초과되었습니다 (25초). 잠시 후 다시 시도해 주세요.');
      }
      try { window.CloudSync?.trackEvent?.('ai_err_other'); } catch (_) {}
      throw fetchErr;
    } finally {
      if (proxyTimeout) clearTimeout(proxyTimeout);
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (data?.error === 'DAILY_LIMIT_EXCEEDED' || (res.status === 429 && typeof data?.remaining === 'number')) {
        setFreeAiQuotaState(0, data?.limit ?? getFreeAiDailyLimit());
        try { window.CloudSync?.trackEvent?.('ai_err_limit'); } catch (_) {}
      } else if (res.status === 503) {
        try { window.CloudSync?.trackEvent?.('ai_err_503'); } catch (_) {}
      } else {
        try { window.CloudSync?.trackEvent?.('ai_err_other'); } catch (_) {}
      }
      const err = new Error(data?.message || `AI 프록시 오류 (HTTP ${res.status})`);
      err.status = res.status;
      if (data?.error) err.code = data.error;
      throw err;
    }

    const text = String(data?.text || '');
    if (!text) throw new Error('빈 응답');

    if (options?.purpose !== 'nutrition_label' && typeof data?.remaining === 'number') {
      const lim = typeof data?.limit === 'number' ? data.limit : getFreeAiDailyLimit();
      window.__mjFreeAiRemaining = data.remaining;
      setFreeAiQuotaState(data.remaining, lim);
      if (typeof showToast === 'function') {
        setTimeout(() => showToast(`오늘 무료 AI 남은 횟수: ${data.remaining}/${lim}회`), 400);
      }
    }

    if (options?.purpose !== 'nutrition_label') { try { window.CloudSync?.trackEvent?.('free_ai_proxy'); window.CloudSync?.recordUserAiUsage?.(); } catch (_) {} }
    return {
      text,
      modelName: `${data?.modelName || selectedModel} · 무료`,
      remaining: data?.remaining,
      limit: data?.limit
    };
  }

  // 사용자가 선택한 무료 모델을 1순위로 두고 나머지 2종을 자동 폴백 (503 대기·재시도 없이 즉시 전환 + 14초 타임아웃)
  const models = [selectedModel, ...FREE_GEMINI_MODELS.filter(m => m !== selectedModel)];
  const shortModelLabel = (m) => String(m || '').replace(/^gemini-/, '').replace(/-flash-lite$/, '-lite').replace(/-flash$/, '');
  const notifyAiStatus = (msg) => {
    try {
      if (typeof window.__mjAiStatusCallback === 'function') window.__mjAiStatusCallback(msg);
      if (typeof showToast === 'function') showToast(msg);
    } catch (_) {}
  };

  let lastErr = null;
  let lastFailReason = '';
  for (let i = 0; i < models.length; i++) {
    const modelName = models[i];
    const nextModel = models[i + 1] || '';
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 14000) : null;
    if (i > 0) {
      notifyAiStatus(`${shortModelLabel(models[i - 1])} ${lastFailReason || '지연'} → ${shortModelLabel(modelName)} 모델로 전환 중...`);
    }
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify(payload),
          ...(controller ? { signal: controller.signal } : {})
        }
      );

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        const detail = errBody?.error?.message || `HTTP ${res.status}`;
        const err = new Error(detail);
        err.status = res.status;
        throw err;
      }

      const result = await res.json();
      const text = result?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!text) throw new Error('빈 응답');

      try { window.CloudSync?.trackEvent?.('own_key_ai'); window.CloudSync?.recordUserAiUsage?.(); } catch (_) {}
      const displayModel = i > 0 ? `${modelName} · ${shortModelLabel(selectedModel)} 지연으로 전환` : modelName;
      if (i > 0) {
        notifyAiStatus(`${shortModelLabel(selectedModel)} 혼잡으로 ${shortModelLabel(modelName)} 모델로 응답했어요.`);
      }
      return { text, modelName: displayModel, actualModel: modelName, fallbackFrom: i > 0 ? selectedModel : null };
    } catch (err) {
      lastErr = err;
      if (err?.name === 'AbortError') {
        lastFailReason = '시간초과';
        lastErr = new Error(`${shortModelLabel(modelName)} 응답 시간 초과 (14초)`);
      } else if (err?.status === 503) {
        lastFailReason = '혼잡(503)';
      } else {
        lastFailReason = err?.status ? `오류(${err.status})` : '오류';
      }
      if (err.status === 401 || err.status === 403 || err.status === 429) {
        throw err;
      }
      if (!nextModel) break;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }
  try {
    if (lastErr?.name === 'AbortError' || String(lastErr?.message || '').includes('시간 초과')) window.CloudSync?.trackEvent?.('ai_err_timeout');
    else if (lastErr?.status === 429) window.CloudSync?.trackEvent?.('ai_err_limit');
    else if (lastErr?.status === 503) window.CloudSync?.trackEvent?.('ai_err_503');
    else window.CloudSync?.trackEvent?.('ai_err_other');
  } catch (_) {}
  throw lastErr || new Error('사용 가능한 AI 모델을 찾지 못했습니다.');
}

// =========================================================================
// 체성분 리포트 AI 의견 분석 & 시뮬레이터 AI 맞춤 농도 의견
// =========================================================================
function loadCachedAiOpinion(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveCachedAiOpinion(key, text, modelName) {
  try {
    localStorage.setItem(key, JSON.stringify({
      text,
      modelName,
      updatedAt: `${getTodayStr()} ${new Date().toTimeString().slice(0, 5)}`
    }));
  } catch (_) {}
}

function renderBodyAiOpinionBox() {
  const box = document.getElementById('body-ai-opinion-box');
  if (!box) return;
  const cached = loadCachedAiOpinion(AI_OPINION_STORAGE.BODY);
  if (!cached) {
    box.innerHTML = `<span class="text-slate-500">구글·카카오 로그인(하루 10회 무료) 또는 개인 Gemini API 키로 내 체중·체지방·골격근·BMR 추세와 수분/단백질 루틴을 종합 분석해 드립니다.</span>`;
    return;
  }
  box.innerHTML = `
    <div class="flex items-center justify-between text-[10px] font-bold text-indigo-500 mb-1.5">
      <span>✨ AI 체성분 코멘트 (${escapeHtml(cached.modelName || 'Gemini')})</span>
      <span>${escapeHtml(cached.updatedAt || '')}</span>
    </div>
    <div class="text-xs text-slate-700 leading-relaxed whitespace-pre-line">${escapeHtml(cached.text)}</div>`;
}

let bodyAiRangeDays = 'since_inj';

function setHomeStatusRange(r) {
  state.homeStatusRange = ['since_inj', 'all', 'custom'].includes(r) ? r : 'since_inj';
  if (state.homeStatusRange === 'custom') {
    const today = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10);
    if (!state.homeStatusEnd) state.homeStatusEnd = today;
    if (!state.homeStatusStart) state.homeStatusStart = addDays(today, -29);
  }
  saveAll();
  renderHomeStatusRangeControls();
  if (typeof renderTossHomeSummary === 'function') renderTossHomeSummary();
}

function applyHomeStatusCustomRange() {
  const sEl = document.getElementById('home-status-start');
  const eEl = document.getElementById('home-status-end');
  if (sEl?.value) state.homeStatusStart = sEl.value;
  if (eEl?.value) state.homeStatusEnd = eEl.value;
  if (state.homeStatusStart && state.homeStatusEnd && state.homeStatusStart > state.homeStatusEnd) {
    const tmp = state.homeStatusStart;
    state.homeStatusStart = state.homeStatusEnd;
    state.homeStatusEnd = tmp;
    if (sEl) sEl.value = state.homeStatusStart;
    if (eEl) eEl.value = state.homeStatusEnd;
  }
  saveAll();
  if (typeof renderTossHomeSummary === 'function') renderTossHomeSummary();
}

function renderHomeStatusRangeControls() {
  const cur = ['since_inj', 'all', 'custom'].includes(state.homeStatusRange) ? state.homeStatusRange : 'since_inj';
  document.querySelectorAll('.home-status-range-btn').forEach(btn => {
    const active = btn.dataset.hsRange === cur;
    btn.className = `home-status-range-btn px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
      active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
    }`;
  });
  const wrap = document.getElementById('home-status-custom-wrap');
  if (wrap) wrap.classList.toggle('hidden', cur !== 'custom');
  const sEl = document.getElementById('home-status-start');
  const eEl = document.getElementById('home-status-end');
  if (sEl && state.homeStatusStart) sEl.value = state.homeStatusStart;
  if (eEl && state.homeStatusEnd) eEl.value = state.homeStatusEnd;
}
let bodyAiCustomStart = '';
let bodyAiCustomEnd = '';
let bodyChartCustomStart = '';
let bodyChartCustomEnd = '';

function setBodyAiRange(days) {
  bodyAiRangeDays = String(days);
  const wrap = document.getElementById('body-ai-custom-range-wrap');
  if (wrap) wrap.classList.toggle('hidden', bodyAiRangeDays !== 'custom');
  if (bodyAiRangeDays === 'custom') {
    const today = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10);
    if (!bodyAiCustomEnd) bodyAiCustomEnd = today;
    if (!bodyAiCustomStart) bodyAiCustomStart = addDays(today, -29);
    const sEl = document.getElementById('body-ai-start');
    const eEl = document.getElementById('body-ai-end');
    if (sEl) sEl.value = bodyAiCustomStart;
    if (eEl) eEl.value = bodyAiCustomEnd;
  }
  document.querySelectorAll('.body-ai-range-btn').forEach(btn => {
    const active = btn.dataset.aiRange === bodyAiRangeDays;
    btn.className = `body-ai-range-btn px-2 py-1 rounded-md text-[11px] font-bold transition-all ${
      active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
    }`;
  });
  if (typeof renderBody === 'function') renderBody();
}

function applyBodyAiCustomRange() {
  const sEl = document.getElementById('body-ai-start');
  const eEl = document.getElementById('body-ai-end');
  if (sEl?.value) bodyAiCustomStart = sEl.value;
  if (eEl?.value) bodyAiCustomEnd = eEl.value;
  if (bodyAiCustomStart && bodyAiCustomEnd && bodyAiCustomStart > bodyAiCustomEnd) {
    [bodyAiCustomStart, bodyAiCustomEnd] = [bodyAiCustomEnd, bodyAiCustomStart];
    if (sEl) sEl.value = bodyAiCustomStart;
    if (eEl) eEl.value = bodyAiCustomEnd;
  }
  if (typeof renderBody === 'function') renderBody();
}

function applyBodyChartCustomRange() {
  const sEl = document.getElementById('body-chart-start');
  const eEl = document.getElementById('body-chart-end');
  if (sEl?.value) bodyChartCustomStart = sEl.value;
  if (eEl?.value) bodyChartCustomEnd = eEl.value;
  if (bodyChartCustomStart && bodyChartCustomEnd && bodyChartCustomStart > bodyChartCustomEnd) {
    [bodyChartCustomStart, bodyChartCustomEnd] = [bodyChartCustomEnd, bodyChartCustomStart];
    if (sEl) sEl.value = bodyChartCustomStart;
    if (eEl) eEl.value = bodyChartCustomEnd;
  }
  state.bodyRange = 'custom';
  state.zoomLevel = 1;
  state.zoomPan = 1;
  renderBody();
}

async function runBodyAiOpinion() {
  window.CloudSync?.trackEvent?.('body_ai');
  const allSortedBody = getSortedBodyLogs();
  const rangeSel = document.getElementById('body-ai-range-select')?.value || bodyAiRangeDays || 'all';
  let sortedBody = allSortedBody;
  let rangeLabel = '전체 기록';
  if (rangeSel === 'custom' && allSortedBody.length > 0) {
    applyBodyAiCustomRange();
    const filtered = allSortedBody.filter(b => (!bodyAiCustomStart || b.date >= bodyAiCustomStart) && (!bodyAiCustomEnd || b.date <= bodyAiCustomEnd));
    if (filtered.length >= 2) {
      sortedBody = filtered;
      rangeLabel = `${bodyAiCustomStart || '처음'} ~ ${bodyAiCustomEnd || '최신'}`;
    } else {
      rangeLabel = '전체 (선택 기간 기록 부족)';
    }
  } else if (rangeSel === 'since_inj' && allSortedBody.length > 0) {
    const sInj = typeof getSortedInjections === 'function' ? getSortedInjections() : [];
    if (sInj.length > 0) {
      const fDate = sInj[0].date;
      const filtered = allSortedBody.filter(b => b.date >= fDate);
      if (filtered.length >= 2) {
        sortedBody = filtered;
        rangeLabel = '첫 투약 후';
      } else {
        rangeLabel = '전체 (첫 투약 후 기록 부족)';
      }
    } else {
      rangeLabel = '전체 (투약 기록 없음)';
    }
  } else if (rangeSel !== 'all' && allSortedBody.length > 0) {
    const days = Number(rangeSel) || 14;
    const cutoff = addDays(allSortedBody[allSortedBody.length - 1].date, -(days - 1));
    const filtered = allSortedBody.filter(b => b.date >= cutoff);
    if (filtered.length >= 2) {
      sortedBody = filtered;
      rangeLabel = `최근 ${days}일`;
    } else {
      rangeLabel = `전체 (최근 ${days}일 기록 부족)`;
    }
  }
  if (sortedBody.length < 2) {
    showToast('AI 분석을 위해 체중 기록이 최소 2건 이상 필요합니다.', 'error');
    return;
  }
  const btn = document.getElementById('btn-body-ai-opinion');
  const box = document.getElementById('body-ai-opinion-box');
  const isDemoOrNoKey = (typeof isDemoModeActive === 'function' && isDemoModeActive()) || !canUseGeminiAi();
  if (isDemoOrNoKey) {
    const analyzed = analyzeBodyLogsWithAnomalyFilter(sortedBody);
    const first = sortedBody[0];
    const latest = sortedBody[sortedBody.length - 1];
    const wDelta = Number((latest.weight - first.weight).toFixed(1));
    const firstFat = analyzed[0]?.effBodyFat;
    const latestFat = analyzed[analyzed.length - 1]?.effBodyFat;
    const fatDelta = (firstFat != null && latestFat != null) ? Number((latestFat - firstFat).toFixed(1)) : null;
    const firstMus = analyzed[0]?.effMuscle;
    const latestMus = analyzed[analyzed.length - 1]?.effMuscle;
    const musDelta = (firstMus != null && latestMus != null) ? Number((latestMus - firstMus).toFixed(1)) : null;

    let sampleLines = [];
    if (wDelta <= -0.8) {
      sampleLines = [
        `• 감량 흐름: ${rangeLabel} 동안 ${first.weight}kg → ${latest.weight}kg (${wDelta}kg)로 안정적인 감량 추세를 보이고 있어요.`,
        fatDelta != null && musDelta != null
          ? `• 지방 vs 근육: 체지방 ${fatDelta > 0 ? '+' : ''}${fatDelta}kg, 골격근 ${musDelta > 0 ? '+' : ''}${musDelta}kg으로 ${Math.abs(musDelta) <= 0.6 ? '근육 보존이 매우 양호합니다.' : '근력 운동과 단백질 섭취 보강이 좋아요.'}`
          : '• 지방 vs 근육: 감량 속도가 무리 없는 구간에 있어 체지방 위주 감량을 기대하기 좋아요.',
        '• 체크포인트: 체중만 보기보다 주간 평균 체중과 체지방·골격근 변화 비율을 함께 비교하면 감량 흐름을 더 정확히 볼 수 있습니다.',
        '• 이번 주 행동: 주 2~3회 30분 이상 근력·경사 걷기를 배치해 체중보다 허리둘레·컨디션 변화를 함께 체크해 보세요.'
      ];
    } else if (Math.abs(wDelta) < 0.8) {
      sampleLines = [
        `• 유지 흐름: ${rangeLabel} 동안 ${first.weight}kg → ${latest.weight}kg (${wDelta > 0 ? '+' : ''}${wDelta}kg)로 안정적인 유지 구간입니다.`,
        musDelta != null
          ? `• 근육 보존: 골격근 변화(${musDelta > 0 ? '+' : ''}${musDelta}kg)가 크지 않아 기초대사량 방어 흐름이 좋아요.`
          : '• 체크포인트: 유지기에는 식욕 마지노선과 수분·나트륨 변동에 따른 일시적 체중 흔들림을 구분해 보세요.',
        '• 이번 주 행동: 투약 간격을 급격히 바꾸기보다 측정 시간과 컨디션 리듬을 일정하게 맞춘 채 주간 평균 체중 추세를 확인해 보세요.'
      ];
    } else {
      sampleLines = [
        `• 초기·변동 구간: ${rangeLabel} 동안 ${first.weight}kg → ${latest.weight}kg (${wDelta > 0 ? '+' : ''}${wDelta}kg) 변동이 감지되었습니다.`,
        '• 체크포인트: 단기간의 체중 상승은 체지방보다 수분·나트륨·변비 등 일시적 요인일 가능성이 높아요.',
        '• 이번 주 행동: 3~4일 간격으로 같은 시간(아침 공복)에 체중을 재며 단기 변동인지 추세인지 함께 확인해 보세요.'
      ];
    }

    if (box) {
      box.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <div class="flex items-center gap-1.5">
            <span class="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-extrabold">예시 결과</span>
            <span class="text-[10px] font-bold text-indigo-600">AI 체성분 코멘트 (${escapeHtml(rangeLabel)})</span>
          </div>
          <span class="text-[10px] font-bold text-indigo-500">예시 결과 · 로그인 시 무료 AI</span>
        </div>
        <div class="text-xs text-slate-700 leading-relaxed whitespace-pre-line">${escapeHtml(sampleLines.join('\n'))}</div>
        <div class="mt-2.5 pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
          <span class="text-[10px] text-slate-500">구글·카카오 로그인 시 하루 무료 AI 분석 제공</span>
          <button type="button" onclick="if(typeof openMealApiSettings==='function'){openMealApiSettings();}else if(typeof openAuthModalWithApiKey==='function'){openAuthModalWithApiKey();}" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold whitespace-nowrap">무료 API 키 등록 →</button>
        </div>`;
    }
    showToast('예시 AI 체성분 의견을 표시했습니다. (API 키 등록 시 실시간 맞춤 분석)');
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = '✨ 분석 중...'; }
  if (box) box.innerHTML = `<span class="text-indigo-600 font-bold">✨ AI가 ${rangeLabel} 체성분 추세를 분석하고 있습니다...</span>`;

  try {
    const analyzed = analyzeBodyLogsWithAnomalyFilter(sortedBody);
    const first = sortedBody[0];
    const latest = sortedBody[sortedBody.length - 1];
    const fmtD = v => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
    const wDelta = Number((latest.weight - first.weight).toFixed(1));
    const vF = analyzed.filter(b => b.effBodyFat != null);
    const fLine = vF.length >= 2
      ? `체지방 ${vF[0].effBodyFat}kg -> ${vF[vF.length - 1].effBodyFat}kg (${fmtD(vF[vF.length - 1].effBodyFat - vF[0].effBodyFat)}kg)`
      : null;
    const vM = analyzed.filter(b => b.effMuscle != null);
    const mLine = vM.length >= 2
      ? `골격근 ${vM[0].effMuscle}kg -> ${vM[vM.length - 1].effMuscle}kg (${fmtD(vM[vM.length - 1].effMuscle - vM[0].effMuscle)}kg)`
      : null;
    const daySpan = Math.max(1, Math.round(diffDays(latest.date, first.date)) + (rangeSel === 'all' ? 0 : 1));
    const sInjInfo = typeof getSortedInjections === 'function' ? getSortedInjections() : [];
    const injSummary = `${state.regimen?.dose || '-'}mg / ${state.regimen?.interval || '-'}일 간격 / 누적 ${sInjInfo.length}회`;
    const recentSlice = analyzed.slice(-15);
    const recent = recentSlice.map(b =>
      `${b.date}: 체중 ${b.weight}kg${b.effBodyFat != null ? `, 체지방 ${b.effBodyFat}kg` : ''}${b.effMuscle != null ? `, 골격근 ${b.effMuscle}kg` : ''}${b.effBmr != null ? `, BMR ${b.effBmr}` : ''}`
    ).join('\n');

    const prompt = [
      '당신은 마운자로(터제파타이드) 사용자의 체성분 데이터를 객관적이고 현실적으로 분석하는 코치입니다.',
      '과도한 칭찬보다 숫자 기반의 팩트와 실전 조언을 한국어로 4~5줄 이내로 간결하게 작성하세요. (마크다운 기호 ** 나 # 없이 깔끔한 줄바꿈과 • 불릿만 사용)',
      '전체 기간 변화 수치는 반드시 [기간 변화 - 전체 기간 확정값]의 숫자를 그대로 사용하세요.',
      '',
      `[분석 기간] ${rangeLabel} (${first.date} ~ ${latest.date}, ${daySpan}일)`,
      `[현재 투약 정보] ${injSummary}`,
      `[프로필] 성별: ${state.profile.gender === 'female' ? '여성' : '남성'}, 키: ${state.profile.height || '미입력'}cm, 목표체중: ${state.goalWeight || '미입력'}kg`,
      `[기간 변화 - 전체 기간 확정값] 체중 ${first.weight}kg -> ${latest.weight}kg (${fmtD(wDelta)}kg)${fLine ? ` / ${fLine}` : ''}${mLine ? ` / ${mLine}` : ''}`,
      `[최근 ${recentSlice.length}건 참고용 (전체 시작일과 다를 수 있음)]\n${recent}`,
      '',
      '다음 3가지를 짧게 짚어주세요:',
      '1) 해당 기간 감량 흐름 및 지방 vs 근육 보존 평가',
      '2) 정체·반등 구간 또는 체지방 대비 근육 보존 흐름에서의 체크포인트 (수분·단백질 섭취 지시 제외)',
      '3) 이번 주 실천할 구체적 행동 1~2가지 (수분·단백질 섭취 지시 및 의료 처방 지시 금지)'
    ].join('\n');

    const { text, modelName } = await callGeminiAPI({
      contents: [{ role: 'user', parts: [{ text: prompt }] }]
    });
    saveCachedAiOpinion(AI_OPINION_STORAGE.BODY, text.trim(), `${modelName} · ${rangeLabel}`);
    renderBodyAiOpinionBox();
    showToast('AI 체성분 의견 분석이 완료되었습니다!');
  } catch (err) {
    if (err.code === 'NO_KEY') {
      showToast('구글·카카오 로그인(하루 무료) 또는 개인 Gemini API 키 등록 후 이용해 주세요.', 'error');
      openAuthModalWithApiKey();
    } else {
      showToast(`AI 분석 실패: ${err.message}`, 'error');
    }
    renderBodyAiOpinionBox();
  } finally {
    if (btn) ensureAiButtonPill(btn, '✨ AI 의견 받기', true);
  }
}

function renderSimAiOpinionBox() {
  const box = document.getElementById('sim-ai-opinion-box');
  if (!box) return;
  const cached = loadCachedAiOpinion(AI_OPINION_STORAGE.SIM);
  if (!cached) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="flex items-center justify-between text-[10px] font-bold text-indigo-500 mb-1">
      <span>🤖 AI 맞춤 농도 분석 (${escapeHtml(cached.modelName || 'Gemini')})</span>
      <span>${escapeHtml(cached.updatedAt || '')}</span>
    </div>
    <div class="text-[11px] text-slate-700 leading-relaxed whitespace-pre-line">${escapeHtml(cached.text)}</div>`;
}

async function runSimAiOpinion() {
  window.CloudSync?.trackEvent?.('sim_ai');
  const btn = document.getElementById('btn-sim-ai-opinion');
  const box = document.getElementById('sim-ai-opinion-box');
  if (btn) { btn.disabled = true; btn.textContent = '분석 중...'; }
  if (box) {
    box.classList.remove('hidden');
    box.innerHTML = `<span class="text-indigo-600 font-bold text-[11px]">✨ AI가 내 투약 기록·식욕 점수·재고를 바탕으로 농도 곡선을 분석 중입니다...</span>`;
  }

  try {
    const sortedInj = getSortedInjections();
    const recentInj = sortedInj.slice(-6).map(i => `${i.date} ${i.dose}mg`).join(', ') || '기록 없음';
    const penStats = getTotalPenStats();
    const mA = getSteadyMetrics(state.sim.doseA, state.sim.intervalA);
    const mB = getSteadyMetrics(state.sim.doseB, state.sim.intervalB);

    const appetiteEntries = Object.entries(state.appetiteLogs || {})
      .filter(([, sc]) => sc >= 1 && sc <= 5)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-10)
      .map(([d, sc]) => `${d}(${sc}점, 농도 ${calcConcOnDate(sortedInj, d, true)}mg)`)
      .join(', ') || '기록 없음';

    const prompt = [
      '당신은 마운자로(터제파타이드, 반감기 5일) 약동학 시뮬레이션 데이터를 해석해 주는 도우미입니다.',
      '의학적 처방을 대신하지 않으며, 참고용 농도 곡선 비교와 주의점을 한국어 4줄 이내로 핵심만 정리하세요. (마크다운 기호 ** 나 # 없이 • 불릿과 줄바꿈만 사용)',
      '',
      `[현재 기본 주기] ${state.regimen.dose}mg / ${state.regimen.interval}일`,
      `[최근 투약 이력] ${recentInj}`,
      `[보유 펜 재고] ${penStats.detailText || '없음'} (총 ${penStats.totalMg}mg)`,
      `[식욕 억제 점수 기록] ${appetiteEntries}`,
      `[시뮬레이션 플랜 A] ${state.sim.doseA}mg / ${state.sim.intervalA}일 (주간 ${mA.weeklyEq}mg, 안정기 ${mA.trough}~${mA.peak}mg)`,
      `[시뮬레이션 플랜 B] ${state.sim.doseB}mg / ${state.sim.intervalB}일 (주간 ${mB.weeklyEq}mg, 안정기 ${mB.trough}~${mB.peak}mg)`,
      '',
      '플랜 A와 B의 최고/최저 농도 안정성 차이, 내 식욕·재고 대비 체크포인트, 의료진 상담 필요 포인트를 짧게 정리해 주세요.'
    ].join('\n');

    const { text, modelName } = await callGeminiAPI({
      contents: [{ role: 'user', parts: [{ text: prompt }] }]
    });
    saveCachedAiOpinion(AI_OPINION_STORAGE.SIM, text.trim(), modelName);
    renderSimAiOpinionBox();
    showToast('AI 농도 시뮬레이션 분석이 완료되었습니다!');
  } catch (err) {
    if (err.code === 'NO_KEY') {
      showToast('구글·카카오 로그인(하루 10회 무료) 또는 Gemini API 키 등록 후 이용해 주세요.', 'error');
      openAuthModalWithApiKey();
    } else {
      showToast(`AI 분석 실패: ${err.message}`, 'error');
    }
    renderSimAiOpinionBox();
  } finally {
    if (btn) ensureAiButtonPill(btn, '✨ AI 분석', false);
  }
}

// =========================================================================
// 사진 압축(경량화) · 내장 OCR · AI 정밀 인식
// =========================================================================
function setAiScanStatus(type, message) {
  const el = document.getElementById('ai-scan-status');
  if (!el) return;
  if (!type) { el.classList.add('hidden'); return; }
  const styles = {
    loading: 'bg-indigo-50 border-indigo-200 text-indigo-700',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    error: 'bg-amber-50 border-amber-200 text-amber-800'
  };
  el.className = `rounded-xl p-2.5 text-xs font-semibold border ${styles[type] || styles.loading}`;
  el.textContent = message;
  el.classList.remove('hidden');
}

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1024 / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function applyRecognizedValues(parsed, sourceLabel) {
  const filled = [];
  if (parsed.date && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)) {
    document.getElementById('body-date').value = parsed.date;
    filled.push(parsed.date);
  }
  if (parsed.weight != null && parsed.weight >= 20 && parsed.weight <= 300) {
    document.getElementById('body-weight').value = Number(parsed.weight).toFixed(1);
    filled.push(`체중 ${Number(parsed.weight).toFixed(1)}kg`);
  }
  if (parsed.bodyFat != null && parsed.bodyFat > 2 && parsed.bodyFat < 200) {
    document.getElementById('body-fat').value = Number(parsed.bodyFat).toFixed(1);
    filled.push(`지방 ${Number(parsed.bodyFat).toFixed(1)}kg`);
  }
  if (parsed.muscle != null && parsed.muscle > 5 && parsed.muscle < 120) {
    document.getElementById('body-muscle').value = Number(parsed.muscle).toFixed(1);
    filled.push(`골격근 ${Number(parsed.muscle).toFixed(1)}kg`);
  }
  if (parsed.bmr != null && parsed.bmr >= 500 && parsed.bmr <= 6000) {
    document.getElementById('body-bmr').value = Math.round(parsed.bmr);
    filled.push(`BMR ${Math.round(parsed.bmr)}`);
  }
  if (filled.length > 0) {
    setAiScanStatus('success', `✅ ${sourceLabel} 완료: ${filled.join(' · ')} (확인 후 저장)`);
    showToast(`${sourceLabel}로 체성분 수치가 입력되었습니다!`);
    return true;
  }
  setAiScanStatus('error', `${sourceLabel}에서 수치를 찾지 못했습니다. 직접 입력해 주세요.`);
  return false;
}

async function runOfflineOCR() {
  if (!state.photoDraft || typeof Tesseract === 'undefined') {
    setAiScanStatus('error', '사진을 먼저 선택하거나 OCR 엔진 로딩을 기다려 주세요.');
    return;
  }
  const ocrBtn = document.getElementById('btn-ocr-scan'), aiBtn = document.getElementById('btn-ai-scan');
  if (ocrBtn) { ocrBtn.disabled = true; ocrBtn.textContent = 'OCR 읽는 중...'; }
  if (aiBtn) aiBtn.disabled = true;
  setAiScanStatus('loading', '🔍 내장 OCR로 체성분 수치를 읽는 중입니다...');
  try {
    const { data } = await Tesseract.recognize(state.photoDraft, 'kor+eng');
    const text = String(data?.text || '').replace(/,/g, '.');
    const w = text.match(/(?:체중|Weight)[^0-9]{0,20}(\d{2,3}\.\d{1,2})/i)?.[1];
    const f = text.match(/(?:체지방량|체지방)[^0-9]{0,20}(\d{1,3}\.\d{1,2})/i)?.[1];
    const m = text.match(/(?:골격근량|골격근)[^0-9]{0,20}(\d{1,2}\.\d{1,2})/i)?.[1];
    const b = text.match(/(?:기초대사량|BMR)[^0-9]{0,20}(\d{3,4})/i)?.[1];
    applyRecognizedValues({
      date: '',
      weight: w ? parseFloat(w) : null,
      bodyFat: f ? parseFloat(f) : null,
      muscle: m ? parseFloat(m) : null,
      bmr: b ? parseInt(b, 10) : null
    }, '무료 내장 OCR');
  } catch {
    setAiScanStatus('error', 'OCR 처리 중 오류가 발생했습니다.');
  } finally {
    if (ocrBtn) { ocrBtn.disabled = false; ocrBtn.textContent = '🔍 내장 OCR 인식'; }
    if (aiBtn) aiBtn.disabled = false;
  }
}

async function analyzeInbodyPhoto(autoFallback = false) {
  if (!state.photoDraft) return;
  if (!canUseGeminiAi()) {
    if (autoFallback) await runOfflineOCR();
    else setAiScanStatus('error', '구글·카카오 로그인(일 10회 무료) 또는 API 키 등록 후 이용할 수 있습니다.');
    return;
  }
  const ocrBtn = document.getElementById('btn-ocr-scan'), btn = document.getElementById('btn-ai-scan');
  if (btn) { btn.disabled = true; btn.textContent = 'AI 분석 중...'; }
  if (ocrBtn) ocrBtn.disabled = true;
  window.CloudSync?.trackEvent?.('inbody_photo_ai');
  setAiScanStatus('loading', '✨ AI가 체성분 사진을 정밀 분석 중입니다...');

  try {
    const base64ImageData = state.photoDraft.split(',')[1];
    const currentYear = new Date().getFullYear();
    const payload = {
      contents: [{
        role: 'user',
        parts: [
          { text: `체성분 결과지나 Fitdays/체중계 화면에서 date(YYYY-MM-DD, 연도 없으면 ${currentYear}년, 없으면 ""), weight(체중 kg), bodyFat(체지방량 kg, %만 있으면 체중*체지방률/100 계산), muscle(골격근량 kg), bmr(기초대사량 kcal)을 JSON으로만 추출하세요.` },
          { inlineData: { mimeType: 'image/jpeg', data: base64ImageData } }
        ]
      }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            date: { type: 'STRING' },
            weight: { type: 'NUMBER', nullable: true },
            bodyFat: { type: 'NUMBER', nullable: true },
            muscle: { type: 'NUMBER', nullable: true },
            bmr: { type: 'NUMBER', nullable: true }
          }
        }
      }
    };

    const { text, modelName } = await callGeminiAPI(payload);
    const parsed = JSON.parse(text.replace(/```json|```/gi, '').trim());
    applyRecognizedValues(parsed, `AI 정밀 인식 (${modelName})`);
  } catch (err) {
    setAiScanStatus('error', `AI 인식 실패 (${err.message}). 내장 OCR이나 직접 입력을 이용해 주세요.`);
  } finally {
    if (btn) ensureAiButtonPill(btn, '✨ AI 정밀 인식', true);
    if (ocrBtn) ocrBtn.disabled = false;
  }
}

async function handlePhotoSelect(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const dataUrl = await compressImage(file);
    state.photoDraft = dataUrl;
    document.getElementById('photo-preview-img').src = dataUrl;
    document.getElementById('photo-preview-box').classList.remove('hidden');
    document.getElementById('photo-upload-btn').classList.add('hidden');
    await analyzeInbodyPhoto(true);
  } catch {
    showToast('사진 처리 중 오류가 발생했습니다.', 'error');
  }
}

function clearPhotoPreview() {
  state.photoDraft = null;
  const fileEl = document.getElementById('photo-file-input');
  if (fileEl) fileEl.value = '';
  document.getElementById('photo-preview-box')?.classList.add('hidden');
  document.getElementById('photo-upload-btn')?.classList.remove('hidden');
  setAiScanStatus(null);
}

// =========================================================================
// 체성분 프로필 · 리포트 · 그래프 · 리스트
// =========================================================================
function toggleBodyTag(tagId) {
  state.selectedBodyTags = state.selectedBodyTags.includes(tagId)
    ? state.selectedBodyTags.filter(t => t !== tagId)
    : [...state.selectedBodyTags, tagId];
  renderBodyTagPicker();
}

function renderBodyTagPicker() {
  const wrap = document.getElementById('body-tag-picker');
  if (!wrap) return;
  wrap.innerHTML = BODY_TAGS.map(t => `
    <button type="button" onclick="toggleBodyTag('${t.id}')" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
      state.selectedBodyTags.includes(t.id)
        ? 'bg-indigo-600 text-white border-indigo-600'
        : 'bg-slate-50 text-slate-600 border-slate-200'
    }">${t.label}</button>`).join('');
}

function deleteBodyLog(id) {
  openConfirm('체성분 기록 삭제', '이 날짜의 체중 및 사진 기록을 삭제할까요?', () => {
    state.bodyLogs = state.bodyLogs.filter(b => b.id !== id);
    saveAll();
    renderBody();
    showToast('체성분 기록이 삭제되었습니다.');
  });
}

function deleteHabitLog(dateStr) {
  openConfirm('루틴 기록 삭제', `${dateStr}의 수분·단백질·공복 기록을 삭제할까요?`, () => {
    delete state.dailyHabits[dateStr];
    saveAll();
    renderBody();
    showToast('루틴 기록이 삭제되었습니다.');
  });
}

function openLightbox(id) {
  const log = state.bodyLogs.find(b => b.id === id);
  if (!log?.photo) return;
  document.getElementById('lightbox-title').textContent = `${log.date} (${getDayKor(log.date)}) 체성분 기록`;
  document.getElementById('lightbox-sub').textContent = `체중 ${log.weight}kg${log.bodyFat != null ? ` · 지방 ${log.bodyFat}kg` : ''}${log.muscle != null ? ` · 골격근 ${log.muscle}kg` : ''}`;
  document.getElementById('lightbox-img').src = log.photo;
  document.getElementById('lightbox-modal').classList.remove('hidden');
}
function closeLightbox() { document.getElementById('lightbox-modal').classList.add('hidden'); }

function setProfileGender(g) { state.profile.gender = g === 'female' ? 'female' : 'male'; saveAll(); renderBody(); }
function setProfileHeight(v) { const n = parseFloat(v); state.profile.height = (!isNaN(n) && n >= 100 && n <= 230) ? Number(n.toFixed(1)) : null; saveAll(); renderBody(); }
function calcStandardWeight(h, g) { if (!h || h < 100 || h > 230) return null; const hm = h / 100; return Number((hm * hm * (g === 'female' ? 21 : 22)).toFixed(1)); }
function applyStandardWeightAsGoal() {
  const std = calcStandardWeight(state.profile.height, state.profile.gender);
  if (std == null) return;
  state.goalWeight = std;
  saveAll();
  renderBody();
  showToast(`표준 체중(${std}kg)이 목표 체중으로 설정되었습니다!`);
}
function getBmiCategory(bmi) {
  if (bmi < 18.5) return { label: '저체중', cls: 'bg-sky-100 text-sky-700' };
  if (bmi < 23) return { label: '정상 체중', cls: 'bg-emerald-100 text-emerald-700' };
  if (bmi < 25) return { label: '과체중', cls: 'bg-amber-100 text-amber-800' };
  if (bmi < 30) return { label: '1단계 비만', cls: 'bg-orange-100 text-orange-800' };
  return { label: '2단계 이상 비만', cls: 'bg-rose-100 text-rose-700' };
}

function renderBodyProfile(sortedBody) {
  const h = state.profile.height, goal = state.goalWeight;
  document.querySelectorAll('.profile-gender-btn').forEach(btn => {
    btn.className = `profile-gender-btn py-1.5 rounded-lg text-xs font-bold border ${
      btn.dataset.gender === state.profile.gender ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'
    }`;
  });
  const latest = sortedBody.length > 0 ? sortedBody[sortedBody.length - 1] : null;
  document.getElementById('profile-height-input').value = h != null ? h : '';
  document.getElementById('profile-goal-input').value = goal != null ? goal : '';
  const curWEl = document.getElementById('profile-current-weight-input');
  if (curWEl) curWEl.value = (latest && Number(latest.weight) > 0) ? latest.weight : '';
  const first = sortedBody.length > 0 ? sortedBody[0] : null;
  const stdW = calcStandardWeight(h, state.profile.gender);
  document.getElementById('profile-std-weight').textContent = stdW != null ? `${stdW}kg` : '키 입력 필요';
  document.getElementById('btn-apply-std-goal').classList.toggle('hidden', stdW == null);
  const pSumEl = document.getElementById('profile-summary-pill');
  if (pSumEl) {
    const parts = [];
    if (h != null) parts.push(`${h}cm`);
    if (state.goalWeight != null) parts.push(`목표 ${state.goalWeight}kg`);
    pSumEl.textContent = parts.length ? parts.join(' · ') : '키·목표 미입력';
  }
  if (!window.__mjProfileUserToggled) {
    const pBody = document.getElementById('profile-card-body');
    const pBtn = document.getElementById('profile-toggle-btn');
    const hasBoth = h != null && state.goalWeight != null;
    if (pBody) pBody.classList.toggle('hidden', hasBoth);
    if (pBtn) pBtn.textContent = hasBoth ? '수정 ▾' : '접기 ▴';
  }

  const bmiValEl = document.getElementById('profile-bmi-val'), bmiBadgeEl = document.getElementById('profile-bmi-badge');
  if (h != null && latest != null) {
    const bmi = Number((latest.weight / ((h / 100) ** 2)).toFixed(1));
    const cat = getBmiCategory(bmi);
    bmiValEl.textContent = bmi.toFixed(1);
    bmiBadgeEl.textContent = `BMI ${bmi.toFixed(1)} · ${cat.label}`;
    bmiBadgeEl.className = `text-xs font-extrabold px-2.5 py-1 rounded-full ${cat.cls}`;
  } else {
    bmiValEl.textContent = '-';
    bmiBadgeEl.textContent = '키·체중 입력 대기';
  }

  const remEl = document.getElementById('profile-remain-kg');
  const etaEl = document.getElementById('profile-eta-text');
  const progWrap = document.getElementById('profile-progress-wrap');
  if (goal != null && latest != null) {
    const rem = Number((latest.weight - goal).toFixed(1));
    remEl.textContent = rem > 0 ? `-${rem}kg 남음` : '🎉 목표 달성!';
    etaEl.textContent = rem <= 0 ? '달성 완료!' : '기록 누적 중';
    progWrap.classList.remove('hidden');
    const total = Number((first.weight - goal).toFixed(1));
    const lost = Number((first.weight - latest.weight).toFixed(1));
    const pct = rem <= 0 ? 100 : total > 0 ? Math.max(0, Math.min(100, Math.round((lost / total) * 100))) : 0;
    document.getElementById('profile-progress-detail').textContent = `시작 ${first.weight}kg → 현재 ${latest.weight}kg → 목표 ${goal}kg`;
    document.getElementById('profile-progress-pct').textContent = `${pct}% 달성`;
    document.getElementById('profile-progress-bar').style.width = `${pct}%`;
  } else {
    remEl.textContent = '-';
    etaEl.textContent = '-';
    progWrap.classList.add('hidden');
  }
}

function filterBodyLogsByReportRange(list) {
  if (!Array.isArray(list) || list.length === 0) return [];
  const rangeSel = document.getElementById('body-ai-range-select')?.value || bodyAiRangeDays || 'since_inj';
  if (rangeSel === 'all') return list;
  if (rangeSel === 'since_inj') {
    const sInj = typeof getSortedInjections === 'function' ? getSortedInjections() : [];
    if (sInj.length > 0) {
      const firstInjDate = sInj[0].date;
      const res = list.filter(b => b.date >= firstInjDate);
      return res.length >= 2 ? res : list.slice(-2);
    }
    return list;
  }
  const latestDate = list[list.length - 1].date;
  if (rangeSel === 'custom') {
    const f = list.filter(b => (!bodyAiCustomStart || b.date >= bodyAiCustomStart) && (!bodyAiCustomEnd || b.date <= bodyAiCustomEnd));
    return f.length >= 2 ? f : list.slice(-2);
  }
  const n = Number(rangeSel);
  if (Number.isFinite(n) && n > 0) {
    const cutoff = addDays(latestDate, -(n - 1));
    const f = list.filter(b => b.date >= cutoff);
    return f.length >= 2 ? f : list.slice(-2);
  }
  return list;
}

function renderBodySummaryReport(sortedBody, analyzedBody) {
  const card = document.getElementById('body-report-card');
  const grid = document.getElementById('body-report-grid');
  if (!card || !grid || !sortedBody || sortedBody.length < 2) {
    if (card) card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  const scopedBody = filterBodyLogsByReportRange(sortedBody);
  const scopedAnalyzed = filterBodyLogsByReportRange(analyzedBody);
  const rangeSel = document.getElementById('body-ai-range-select')?.value || bodyAiRangeDays || 'since_inj';
  const subEl = document.getElementById('body-report-sub');
  const periodLabel = rangeSel === 'since_inj' ? '첫 투약 후' : rangeSel === 'all' ? '전체 기간' : rangeSel === 'custom' ? '선택 기간' : `최근 ${rangeSel}일`;
  const first = scopedBody[0], latest = scopedBody[scopedBody.length - 1];
  if (subEl) subEl.textContent = `${periodLabel} (${first.date} ~ ${latest.date}) 기준 변화와 근육 보존 흐름을 요약합니다.`;

  const wD = Number((latest.weight - first.weight).toFixed(1));
  const vF = scopedAnalyzed.filter(b => b.effBodyFat != null);
  const fD = vF.length >= 2 ? Number((vF[vF.length - 1].effBodyFat - vF[0].effBodyFat).toFixed(1)) : null;
  const vM = scopedAnalyzed.filter(b => b.effMuscle != null);
  const mD = vM.length >= 2 ? Number((vM[vM.length - 1].effMuscle - vM[0].effMuscle).toFixed(1)) : null;
  const daySpan = Math.max(1, Math.round(diffDays(latest.date, first.date)) + (rangeSel === 'all' ? 0 : 1));
  const spanLabel = rangeSel === 'all' ? '누적 경과일' : '기간 경과일';
  const wLabel = rangeSel === 'all' ? '누적 체중 변화' : `${periodLabel} 체중 변화`;

  grid.innerHTML = `
    <div class="rounded-xl bg-slate-50 border p-3"><span class="text-[10px] font-bold text-slate-500 block">${wLabel}</span><span class="text-base font-extrabold ${wD <= 0 ? 'text-emerald-600' : 'text-rose-600'}">${wD > 0 ? '+' : ''}${wD} kg</span></div>
    <div class="rounded-xl bg-rose-50/60 border p-3"><span class="text-[10px] font-bold text-slate-500 block">순수 체지방 변화</span><span class="text-base font-extrabold text-rose-600">${fD != null ? `${fD > 0 ? '+' : ''}${fD} kg` : '-'}</span></div>
    <div class="rounded-xl bg-emerald-50/60 border p-3"><span class="text-[10px] font-bold text-slate-500 block">골격근량 변화</span><span class="text-base font-extrabold text-emerald-700">${mD != null ? `${mD > 0 ? '+' : ''}${mD} kg` : '-'}</span></div>
    <div class="rounded-xl bg-indigo-50/70 border p-3"><span class="text-[10px] font-bold text-slate-500 block">${spanLabel}</span><span class="text-base font-extrabold text-indigo-700">${daySpan}${rangeSel === 'all' ? '일차' : '일'}</span></div>`;

  renderBodyAiOpinionBox();
}

function copyBodyReportText() {
  const sortedBody = getSortedBodyLogs();
  if (sortedBody.length < 2) return;
  const first = sortedBody[0], latest = sortedBody[sortedBody.length - 1];
  const wD = Number((latest.weight - first.weight).toFixed(1));
  navigator.clipboard?.writeText(`[마즌자로 리포트] ${first.date}~${latest.date} 체중 ${first.weight}→${latest.weight}kg (${wD > 0 ? '+' : ''}${wD}kg)`)
    .then(() => showToast('복사되었습니다!'));
}

// =========================================================================
// [4-1] 감량 리포트 인증 카드 PNG 이미지 생성 및 다운로드 (인스타·커뮤니티 공유용)
// =========================================================================
function drawCanvasRoundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

let reportCardStyle = 'black'; // 'black' | 'white' | 'theme'
let reportCardHideWeights = false;

function drawBrandLogoOnCanvas(ctx, x, y, size, bgColor, fgColor) {
  ctx.save();
  drawCanvasRoundRect(ctx, x, y, size, size, size * 0.22);
  ctx.fillStyle = bgColor;
  ctx.fill();

  const s = size / 512;
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate((34 * Math.PI) / 180);
  ctx.scale(s, s);
  ctx.fillStyle = fgColor;
  drawCanvasRoundRect(ctx, -32, -168, 64, 36, 16); ctx.fill();
  drawCanvasRoundRect(ctx, -46, -118, 92, 206, 28); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-34, 74); ctx.lineTo(34, 74); ctx.lineTo(22, 126);
  ctx.quadraticCurveTo(18, 140, 0, 140); ctx.quadraticCurveTo(-18, 140, -22, 126);
  ctx.closePath(); ctx.fill();
  drawCanvasRoundRect(ctx, -9, 132, 18, 44, 9); ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // knockout
  ctx.beginPath();
  ctx.moveTo(84, 282);
  ctx.bezierCurveTo(136, 282, 146, 196, 196, 196);
  ctx.bezierCurveTo(246, 196, 266, 318, 316, 318);
  ctx.bezierCurveTo(366, 318, 378, 232, 428, 232);
  ctx.strokeStyle = bgColor; ctx.lineWidth = 54; ctx.stroke();
  // wave
  ctx.strokeStyle = fgColor; ctx.lineWidth = 26; ctx.stroke();
  ctx.restore();

  ctx.restore();
}

let reportCardScope = 'report';

function renderReportCardCanvas() {
  const canvas = document.getElementById('report-card-canvas');
  if (!canvas) return null;
  const allSortedBody = getSortedBodyLogs();
  if (allSortedBody.length < 2) return null;

  const allAnalyzed = analyzeBodyLogsWithAnomalyFilter(allSortedBody);
  const sortedInj = getSortedInjections();
  const isSinceInj = reportCardScope === 'since_inj' && sortedInj.length > 0;
  const firstInjDate = isSinceInj ? sortedInj[0].date : null;

  let sortedBody = allSortedBody;
  let analyzed = allAnalyzed;
  if (isSinceInj) {
    const onOrAfterBody = allSortedBody.filter(b => b.date >= firstInjDate);
    const beforeBody = allSortedBody.filter(b => b.date < firstInjDate);
    const scopedB = beforeBody.length > 0 ? [beforeBody[beforeBody.length - 1], ...onOrAfterBody] : onOrAfterBody;
    if (scopedB.length >= 2) {
      sortedBody = scopedB;
      const onOrAfterAn = allAnalyzed.filter(b => b.date >= firstInjDate);
      const beforeAn = allAnalyzed.filter(b => b.date < firstInjDate);
      analyzed = beforeAn.length > 0 ? [beforeAn[beforeAn.length - 1], ...onOrAfterAn] : onOrAfterAn;
    }
  }

  const first = sortedBody[0];
  const latest = sortedBody[sortedBody.length - 1];
  const daysBaseDate = isSinceInj ? firstInjDate : first.date;
  const daysElapsed = Math.max(1, Math.round(diffDays(latest.date, daysBaseDate)) + 1);
  const weeksElapsed = Math.max(1, Math.ceil(daysElapsed / 7));

  const wDelta = Number((latest.weight - first.weight).toFixed(1));
  const validFat = analyzed.filter(b => b.effBodyFat != null);
  const fDelta = validFat.length >= 2
    ? Number((validFat[validFat.length - 1].effBodyFat - validFat[0].effBodyFat).toFixed(1))
    : null;
  const validMuscle = analyzed.filter(b => b.effMuscle != null);
  const mDelta = validMuscle.length >= 2
    ? Number((validMuscle[validMuscle.length - 1].effMuscle - validMuscle[0].effMuscle).toFixed(1))
    : null;

  const themeHex = (typeof getThemeAccentHex === 'function' ? getThemeAccentHex() : '#111827') || '#111827';
  const themeKey = state.theme?.color || 'slate';
  const isLightThemeCard = reportCardStyle === 'white' || (reportCardStyle === 'theme' && themeKey === 'yellow');

  let palette;
  if (reportCardStyle === 'white') {
    palette = {
      bg: '#f8fafc', border: '#e2e8f0', divider: '#e2e8f0',
      ink: '#0f172a', sub: '#64748b', muted: '#94a3b8',
      accent: wDelta <= 0 ? '#0f172a' : '#dc2626',
      line: '#0f172a', logoBg: '#111827', logoFg: '#ffffff',
      pillBg: '#0f172a', pillInk: '#ffffff'
    };
  } else if (reportCardStyle === 'theme') {
    const darkText = themeKey === 'yellow';
    palette = {
      bg: themeHex, border: darkText ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.2)',
      divider: darkText ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.22)',
      ink: darkText ? '#1c1917' : '#ffffff',
      sub: darkText ? 'rgba(28,25,23,0.72)' : 'rgba(255,255,255,0.78)',
      muted: darkText ? 'rgba(28,25,23,0.52)' : 'rgba(255,255,255,0.55)',
      accent: darkText ? '#1c1917' : '#ffffff',
      line: darkText ? '#1c1917' : '#ffffff',
      logoBg: darkText ? '#1c1917' : 'rgba(255,255,255,0.18)',
      logoFg: '#ffffff',
      pillBg: darkText ? '#1c1917' : '#ffffff',
      pillInk: darkText ? '#fef08a' : themeHex
    };
  } else {
    // matte black (default)
    palette = {
      bg: '#0c111d', border: '#1e293b', divider: '#1e293b',
      ink: '#f8fafc', sub: '#94a3b8', muted: '#64748b',
      accent: '#ffffff',
      line: '#34d399',
      logoBg: '#ffffff', logoFg: '#0c111d',
      pillBg: '#1e293b', pillInk: '#34d399'
    };
  }

  const W = 1080, H = 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const fontBase = '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

  // Clean flat background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);

  // Outer editorial frame
  drawCanvasRoundRect(ctx, 40, 40, W - 80, H - 80, 40);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  // 1. Header: logo + wordmark | date range
  drawBrandLogoOnCanvas(ctx, 92, 92, 62, palette.logoBg, palette.logoFg);
  ctx.fillStyle = palette.ink;
  ctx.font = `900 32px ${fontBase}`;
  ctx.textAlign = 'left';
  ctx.fillText('마즌자로', 172, 134);

  ctx.fillStyle = palette.sub;
  ctx.font = `600 22px ${fontBase}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${first.date.replace(/-/g, '.')} — ${latest.date.replace(/-/g, '.')}`, W - 92, 132);

  // Thin top rule
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(92, 196); ctx.lineTo(W - 92, 196); ctx.stroke();

  // 2. Hero Typography
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.sub;
  ctx.font = `700 24px ${fontBase}`;
  ctx.fillText(isSinceInj ? `${daysElapsed} DAYS  ·  첫 투약 후 ${weeksElapsed}주차` : `${daysElapsed} DAYS  ·  ${weeksElapsed}주차 기록`, 92, 266);

  // Goal progress pill (subtle, if configured)
  if (state.goalWeight != null && first.weight > state.goalWeight) {
    const pct = Math.max(0, Math.min(100, Math.round(((first.weight - latest.weight) / (first.weight - state.goalWeight)) * 100)));
    const pillText = `목표 ${pct}%`;
    ctx.font = `800 22px ${fontBase}`;
    const tw = ctx.measureText(pillText).width;
    const pw = tw + 40;
    drawCanvasRoundRect(ctx, W - 92 - pw, 232, pw, 48, 24);
    ctx.fillStyle = palette.pillBg;
    ctx.fill();
    ctx.fillStyle = palette.pillInk;
    ctx.textAlign = 'center';
    ctx.fillText(pillText, W - 92 - pw / 2, 264);
    ctx.textAlign = 'left';
  }

  // Huge weight delta number
  const wSign = wDelta > 0 ? '+' : '';
  const numStr = `${wSign}${wDelta.toFixed(1)}`;
  ctx.fillStyle = palette.accent;
  ctx.font = `900 176px ${fontBase}`;
  ctx.fillText(numStr, 86, 466);
  const numW = ctx.measureText(numStr).width;
  ctx.fillStyle = palette.sub;
  ctx.font = `700 58px ${fontBase}`;
  ctx.fillText('kg', 86 + numW + 20, 462);

  // Weight range line (privacy toggle aware)
  ctx.fillStyle = palette.sub;
  ctx.font = `600 28px ${fontBase}`;
  const subLine = reportCardHideWeights
    ? (isSinceInj ? '첫 투약 후 체중 변화량 (현재 체중 비공개)' : '누적 체중 변화량 (현재 체중 비공개)')
    : `${first.weight.toFixed(1)} kg  →  ${latest.weight.toFixed(1)} kg`;
  ctx.fillText(subLine, 92, 534);

  // Horizontal divider
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(92, 594); ctx.lineTo(W - 92, 594); ctx.stroke();

  // 3. Clean 3-column metrics (no boxes, just hairlines & typography)
  const cols = [
    { label: '체지방 변화', val: fDelta != null ? `${fDelta > 0 ? '+' : ''}${fDelta.toFixed(1)} kg` : '—' },
    { label: '골격근 변화', val: mDelta != null ? `${mDelta > 0 ? '+' : ''}${mDelta.toFixed(1)} kg` : '—' },
    { label: '누적 투약', val: sortedInj.length > 0 ? `${sortedInj.length}회` : `${sortedBody.length}일 기록` }
  ];
  const colW = (W - 184) / 3;
  cols.forEach((c, i) => {
    const cx = 92 + i * colW + (i === 0 ? 0 : 28);
    if (i > 0) {
      ctx.strokeStyle = palette.divider;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(92 + i * colW, 634); ctx.lineTo(92 + i * colW, 742); ctx.stroke();
    }
    ctx.fillStyle = palette.muted;
    ctx.font = `700 22px ${fontBase}`;
    ctx.fillText(c.label, cx, 668);
    ctx.fillStyle = palette.ink;
    ctx.font = `900 44px ${fontBase}`;
    ctx.fillText(c.val, cx, 728);
  });

  // Divider before chart
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(92, 782); ctx.lineTo(W - 92, 782); ctx.stroke();

  // 4. Ultra-minimal trend line
  ctx.fillStyle = palette.muted;
  ctx.font = `700 20px ${fontBase}`;
  ctx.fillText('WEIGHT TREND', 92, 836);

  let pts = sortedBody;
  if (isSinceInj) {
    if (sortedBody.length > 60) {
      const step = (sortedBody.length - 1) / 59;
      pts = Array.from({ length: 60 }, (_, idx) => sortedBody[Math.round(idx * step)]);
    }
  } else {
    pts = sortedBody.slice(-45);
  }
  const weights = pts.map(p => p.weight);
  const minW = Math.min(...weights);
  const maxW = Math.max(...weights);
  const rangeW = Math.max(0.5, maxW - minW);

  const chartL = 96, chartR = W - 96, chartT = 884, chartB = 1112;
  const plotW = chartR - chartL;
  const plotH = chartB - chartT;

  // Faint dashed reference rules (3 lines)
  ctx.save();
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 8]);
  [0, 0.5, 1].forEach(r => {
    const yy = chartT + r * plotH;
    ctx.beginPath(); ctx.moveTo(chartL, yy); ctx.lineTo(chartR, yy); ctx.stroke();
  });
  ctx.restore();

  const coords = pts.map((p, i) => ({
    x: chartL + (pts.length === 1 ? plotW / 2 : (i / (pts.length - 1)) * plotW),
    y: chartT + ((maxW - p.weight) / rangeW) * plotH
  }));

  ctx.beginPath();
  coords.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();

  // Start & end dots
  [coords[0], coords[coords.length - 1]].forEach((pt, i) => {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, i === 1 ? 11 : 7, 0, Math.PI * 2);
    ctx.fillStyle = i === 1 ? palette.line : palette.bg;
    ctx.fill();
    ctx.strokeStyle = palette.line;
    ctx.lineWidth = 4;
    ctx.stroke();
  });

  // Minimal axis labels
  ctx.fillStyle = palette.muted;
  ctx.font = `600 20px ${fontBase}`;
  ctx.textAlign = 'left';
  ctx.fillText(reportCardHideWeights ? formatShortDate(pts[0].date) : `${formatShortDate(pts[0].date)} · ${pts[0].weight.toFixed(1)}kg`, chartL, 1160);
  ctx.textAlign = 'right';
  ctx.fillText(reportCardHideWeights ? formatShortDate(pts[pts.length - 1].date) : `${formatShortDate(pts[pts.length - 1].date)} · ${pts[pts.length - 1].weight.toFixed(1)}kg`, chartR, 1160);

  // 5. Minimal footer
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(92, 1212); ctx.lineTo(W - 92, 1212); ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = palette.sub;
  ctx.font = `700 22px ${fontBase}`;
  ctx.fillText('MAJEUNJARO', 92, 1262);
  ctx.textAlign = 'right';
  ctx.fillStyle = palette.muted;
  ctx.font = `600 20px ${fontBase}`;
  ctx.fillText('majeunjaro.github.io', W - 92, 1262);

  return { canvas, latestDate: latest.date, wDelta, scope: isSinceInj ? 'since_inj' : 'report' };
}

function updateReportCardStyleButtons() {
  document.querySelectorAll('.rc-style-btn').forEach(btn => {
    const active = btn.dataset.rcStyle === reportCardStyle;
    btn.className = `rc-style-btn px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`;
  });
}

function openReportCardModal() {
  const sortedBody = getSortedBodyLogs();
  if (sortedBody.length < 2) {
    showToast('인증 카드를 만들려면 체중 기록이 최소 2건 이상 필요합니다.', 'error');
    return;
  }
  const modal = document.getElementById('report-card-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  const chk = document.getElementById('rc-hide-weight-chk');
  if (chk) chk.checked = reportCardHideWeights;
  if (typeof switchUnifiedCardModalTab === 'function') switchUnifiedCardModalTab('report');
  else {
    updateReportCardStyleButtons();
    renderReportCardCanvas();
  }
}

function closeReportCardModal() {
  document.getElementById('report-card-modal')?.classList.add('hidden');
}

function setReportCardStyle(style) {
  reportCardStyle = style;
  updateReportCardStyleButtons();
  renderReportCardCanvas();
}

function toggleReportCardPrivacy(checked) {
  reportCardHideWeights = Boolean(checked);
  renderReportCardCanvas();
}

function saveReportCardPng() {
  const res = renderReportCardCanvas();
  if (!res) return;
  window.CloudSync?.trackEvent?.('report_card_save');
  const a = document.createElement('a');
  a.href = res.canvas.toDataURL('image/png');
  a.download = res.scope === 'since_inj' ? `마즌자로_첫투약후_${res.latestDate}.png` : `마즌자로_감량인증_${res.latestDate}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  showToast('감량 인증 카드 이미지(.png)가 저장되었습니다!');
}

async function shareReportCardImage() {
  const res = renderReportCardCanvas();
  if (!res) return;
  window.CloudSync?.trackEvent?.('report_card_share');
  try {
    const blob = await new Promise(resolve => res.canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('이미지 변환 실패');
    const fname = res.scope === 'since_inj' ? `마즌자로_첫투약후_${res.latestDate}.png` : `마즌자로_감량인증_${res.latestDate}.png`;
    const file = new File([blob], fname, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: '마즌자로 변화 기록',
        text: `마즌자로로 기록한 변화 (${res.wDelta > 0 ? '+' : ''}${res.wDelta}kg) · majeunjaro.github.io`,
        files: [file]
      });
      return;
    }
  } catch (err) {
    if (err?.name === 'AbortError') return;
  }
  saveReportCardPng();
  showToast('이 브라우저에서는 이미지 직접 공유를 지원하지 않아 파일로 저장했습니다.');
}

function downloadBodyReportCardPng() {
  if (typeof closeAiReportModal === 'function') closeAiReportModal();
  openReportCardModal();
}
window.openReportCardModal = openReportCardModal;
window.closeReportCardModal = closeReportCardModal;
window.setReportCardStyle = setReportCardStyle;
window.toggleReportCardPrivacy = toggleReportCardPrivacy;
window.saveReportCardPng = saveReportCardPng;
window.shareReportCardImage = shareReportCardImage;
window.downloadBodyReportCardPng = downloadBodyReportCardPng;

function setGoalWeight(v) { const n = parseFloat(v); state.goalWeight = (!isNaN(n) && n > 20 && n < 250) ? Number(n.toFixed(1)) : null; saveAll(); renderBody(); }
function setBodyGroup(g) { state.bodyGroup = g; state.zoomLevel = 1; state.zoomPan = 1; renderBody(); }
function setBodyAgg(a) { state.bodyAgg = a; renderBody(); }
function setBodyRange(r) {
  state.bodyRange = r;
  state.zoomLevel = 1;
  state.zoomPan = 1;
  // 기간 변경 시 보기 단위를 자동으로 깔끔하게 맞춤 (사용자는 일별/주/월 버튼으로 언제든 직접 변경 가능)
  if (r === '30') state.bodyGroup = 'day';
  else if (r === '90' || r === '180') state.bodyGroup = 'week';
  else if (r === 'all') state.bodyGroup = 'month';
  else if (r === 'since_inj') {
    const sInj = typeof getSortedInjections === 'function' ? getSortedInjections() : [];
    const today = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10);
    const span = sInj.length > 0 ? Math.round(diffDays(today, sInj[0].date)) : 30;
    state.bodyGroup = span > 180 ? 'month' : (span > 45 ? 'week' : 'day');
  }
  if (r === 'custom') {
    const today = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10);
    if (!bodyChartCustomEnd) bodyChartCustomEnd = today;
    if (!bodyChartCustomStart) bodyChartCustomStart = addDays(today, -29);
    const sEl = document.getElementById('body-chart-start');
    const eEl = document.getElementById('body-chart-end');
    if (sEl) sEl.value = bodyChartCustomStart;
    if (eEl) eEl.value = bodyChartCustomEnd;
  }
  renderBody();
}
function setBodyFocus(f) { state.bodyFocus = f; renderBody(); }
function toggleConcOverlay(v) { state.showConcOverlay = v; renderBody(); }
function toggleTrendLine(v) { state.showTrendLine = v; renderBody(); }
function toggleGoalLine(v) { state.showGoalLine = v; renderBody(); }
function loadMoreBodyLogs() { state.visibleBodyCount += 15; renderBody(); }
function collapseBodyLogs() { state.visibleBodyCount = 5; renderBody(); }
function zoomChart(dir) {
  if (dir > 0) state.zoomLevel = Math.min(10, Number((state.zoomLevel * 1.5).toFixed(2)));
  else { const n = state.zoomLevel / 1.5; state.zoomLevel = n <= 1.05 ? 1 : Number(n.toFixed(2)); if (state.zoomLevel === 1) state.zoomPan = 1; }
  renderBody(true);
}
function panChart(dir) { if (state.zoomLevel <= 1) return; state.zoomPan = Math.max(0, Math.min(1, state.zoomPan + dir * (0.2 / Math.sqrt(state.zoomLevel)))); renderBody(true); }
function resetChartZoom() { state.zoomLevel = 1; state.zoomPan = 1; renderBody(true); }
function openChartFullscreen() { state.isFullscreenOpen = true; document.getElementById('chart-fullscreen-modal').classList.remove('hidden'); renderBody(true); }
function closeChartFullscreen() { state.isFullscreenOpen = false; document.getElementById('chart-fullscreen-modal').classList.add('hidden'); }

function getWeekStartKey(d) { const dt = parseDateStr(d), day = dt.getDay(); dt.setDate(dt.getDate() + (day === 0 ? -6 : 1 - day)); return formatDateStr(dt); }
function calcStat(arr, mode, isInt = false) { const v = arr.filter(x => x != null && !isNaN(x)); if (!v.length) return null; const r = mode === 'min' ? Math.min(...v) : v.reduce((a, b) => a + b, 0) / v.length; return isInt ? Math.round(r) : Number(r.toFixed(1)); }
function calcMedian(nums) { if (!nums?.length) return null; const a = [...nums].sort((x, y) => x - y), m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }

// =========================================================================
// 인바디 측정 오류 판별 (단건 물리적 오류 + 체지방 비정상 저하/급등 + 주변 중앙값 이탈)
// =========================================================================
function isInbodyRowAnomaly(weight, fat, muscle, bmr) {
  if (fat == null && muscle == null && bmr == null) return false;
  if (!weight || weight <= 0) return false;
  // 1) 체지방량 3kg 미만 또는 체중 대비 체지방률 11% 미만 / 65% 초과 (예: 96kg에 8.8~10.4kg)
  if (fat != null && (fat < 3 || (fat / weight) < 0.11 || (fat / weight) > 0.65)) return true;
  // 2) 골격근/근육량이 체중의 62% 초과
  if (muscle != null && (muscle / weight) > 0.62) return true;
  // 3) 지방 + 근육 합이 체중의 98% 이상 (물리적으로 불가능한 측정 오류)
  if (fat != null && muscle != null && (fat + muscle) >= weight * 0.98) return true;
  // 4) 기초대사량 비정상 범위
  if (bmr != null && (bmr < 800 || bmr > 3500)) return true;
  return false;
}

function getEstimatedMuscleRatio() {
  const logs = Array.isArray(state?.bodyLogs) ? state.bodyLogs : [];
  const ratios = logs
    .filter(b => b && !b.muscleEstimated && Number(b.muscle) > 0 && Number(b.weight) > 0 && Number(b.bodyFat) > 0 && (Number(b.weight) - Number(b.bodyFat)) > 20)
    .map(b => Number(b.muscle) / (Number(b.weight) - Number(b.bodyFat)))
    .filter(r => r >= 0.45 && r <= 0.65);
  if (ratios.length > 0) {
    ratios.sort((a, b) => a - b);
    const mid = Math.floor(ratios.length / 2);
    return ratios.length % 2 ? ratios[mid] : (ratios[mid - 1] + ratios[mid]) / 2;
  }
  return state?.profile?.gender === 'female' ? 0.52 : 0.57;
}

function backfillEstimatedMuscleLogs() {
  const logs = Array.isArray(state?.bodyLogs) ? state.bodyLogs : [];
  if (logs.length === 0) return false;
  const ratio = getEstimatedMuscleRatio();
  let updated = false;
  logs.forEach(b => {
    if (!b || b.muscle != null) return;
    if (b.source !== 'health_connect' && !b.hcSynced) return;
    const w = Number(b.weight);
    const f = Number(b.bodyFat);
    const lean = w - f;
    if (Number.isFinite(w) && Number.isFinite(f) && f > 0 && lean >= 20 && lean <= 120) {
      b.muscle = Number((lean * ratio).toFixed(1));
      b.muscleEstimated = true;
      updated = true;
    }
  });
  return updated;
}

function analyzeBodyLogsWithAnomalyFilter(sortedLogs) {
  const normalIdx = [];
  sortedLogs.forEach((b, i) => {
    if (b.bodyFat != null && !isInbodyRowAnomaly(b.weight, b.bodyFat, b.muscle, b.bmr)) {
      normalIdx.push(i);
    }
  });
  return sortedLogs.map((b, i) => {
    if (b.bodyFat == null && b.muscle == null && b.bmr == null) {
      return { ...b, effBodyFat: null, effMuscle: null, effBmr: null, weightOnly: true, inbodyAnomaly: Boolean(b.inbodyFiltered) };
    }
    let anom = isInbodyRowAnomaly(b.weight, b.bodyFat, b.muscle, b.bmr);
    if (!anom && b.bodyFat != null && normalIdx.length >= 3) {
      const med = calcMedian(
        normalIdx
          .filter(n => n !== i)
          .sort((a, c) => Math.abs(a - i) - Math.abs(c - i))
          .slice(0, 6)
          .map(n => sortedLogs[n].bodyFat)
      );
      if (med != null && Math.abs(b.bodyFat - med) >= 10) anom = true;
    }
    return {
      ...b,
      effBodyFat: anom ? null : b.bodyFat,
      effMuscle: anom ? null : b.muscle,
      effBmr: anom ? null : b.bmr,
      weightOnly: false,
      inbodyAnomaly: anom
    };
  });
}

function aggregateBodyData(logs, inj, group, agg) {
  const withC = logs.map(b => ({ ...b, conc: calcConcOnDate(inj, b.date, true) }));
  if (group === 'day') return withC.map(b => ({ key: b.date, label: formatShortDate(b.date), weight: b.weight, bodyFat: b.effBodyFat, muscle: b.effMuscle, bmr: b.effBmr, conc: b.conc }));
  const map = new Map();
  for (const it of withC) {
    const k = group === 'week' ? getWeekStartKey(it.date) : it.date.slice(0, 7);
    const l = group === 'week' ? `${formatShortDate(k)}주` : `${k.slice(2, 4)}.${k.slice(5, 7)}월`;
    if (!map.has(k)) map.set(k, { key: k, label: l, items: [] });
    map.get(k).items.push(it);
  }
  return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key)).map(b => ({
    key: b.key, label: b.label,
    weight: calcStat(b.items.map(i => i.weight), agg),
    bodyFat: calcStat(b.items.map(i => i.effBodyFat), agg),
    muscle: calcStat(b.items.map(i => i.effMuscle), agg),
    bmr: calcStat(b.items.map(i => i.effBmr), agg, true),
    conc: calcStat(b.items.map(i => i.conc), 'avg')
  }));
}

function calcMovingAvg(vals, win = 7) {
  return vals.map((_, i) => {
    const s = [];
    for (let j = Math.max(0, i - win + 1); j <= i; j++) if (vals[j] != null) s.push(vals[j]);
    return s.length ? Number((s.reduce((a, b) => a + b, 0) / s.length).toFixed(2)) : null;
  });
}

function computeNiceBounds(vals, extras = [], unit = 'kg') {
  const nums = [...vals, ...extras].filter(v => v != null && !isNaN(v));
  if (!nums.length) return { min: undefined, max: undefined };
  const minV = Math.min(...nums), maxV = Math.max(...nums);
  const span = Math.max(0.4, maxV - minV);
  // 실제 데이터 구간이 위아래로 꽉 차서 감량 낙폭이 또렷하게 보이도록 타이트한 여백 적용
  const pad = unit === 'kcal'
    ? Math.max(12, Math.ceil(span * 0.08))
    : Math.max(0.25, Number((span * 0.07).toFixed(2)));
  return {
    min: unit === 'kcal' ? Math.floor((minV - pad) / 5) * 5 : Number((minV - pad).toFixed(1)),
    max: unit === 'kcal' ? Math.ceil((maxV + pad) / 5) * 5 : Number((maxV + pad).toFixed(1))
  };
}

function buildBodyChartConfig(sliced, isFs, disableAnim = false) {
  const labels = sliced.map(d => d.label), datasets = [];
  const isMobLocal = !isFs && typeof window !== 'undefined' && window.innerWidth < 640;
  const ptBaseR = isMobLocal ? 0 : (sliced.length <= 45 ? (isFs ? 4.4 : 3.2) : (sliced.length <= 90 ? 2.2 : 0));
  const focus = state.bodyFocus;

  const isMobile = !isFs && typeof window !== 'undefined' && window.innerWidth < 640;
  const isDark = document.documentElement.classList.contains('dark');
  const accentHex = typeof getThemeAccentHex === 'function' ? getThemeAccentHex() : '#7f72c7';
  const trendColor = isDark ? '#f1f5f9' : '#1e293b';
  const concLineColor = isDark ? 'rgba(148,163,184,0.6)' : 'rgba(100,116,139,0.46)';
  const gridCol = isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.045)';
  const tickCol = isDark ? '#94a3b8' : '#64748b';
  const ptBgHollow = isDark ? '#0f172a' : '#ffffff';

  const hexToRgba = (hex, a) => {
    const h = String(hex || '#7f72c7').replace('#', '');
    const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) return `rgba(127,114,199,${a})`;
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };
  const makeAreaGrad = (hex, topAlpha) => (ctx) => {
    const chart = ctx.chart;
    const { ctx: c, chartArea } = chart;
    if (!chartArea) return hexToRgba(hex, topAlpha * 0.5);
    const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    g.addColorStop(0, hexToRgba(hex, topAlpha));
    g.addColorStop(1, hexToRgba(hex, 0));
    return g;
  };
  const makeConcGrad = (ctx) => {
    const chart = ctx.chart;
    const { ctx: c, chartArea } = chart;
    const base = isDark ? '148,163,184' : '100,116,139';
    if (!chartArea) return `rgba(${base},0.05)`;
    const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    g.addColorStop(0, `rgba(${base},${isDark ? 0.14 : 0.08})`);
    g.addColorStop(1, `rgba(${base},0)`);
    return g;
  };
  const lastValidIdx = (arr) => {
    for (let i = arr.length - 1; i >= 0; i--) {
      if (arr[i] != null && !Number.isNaN(arr[i])) return i;
    }
    return -1;
  };
  const makeHollowLine = (label, data, yAxisID, color, fillGrad = true, order = 2) => {
    const lastIdx = lastValidIdx(data);
    return {
      label,
      data,
      yAxisID,
      borderColor: color,
      backgroundColor: fillGrad ? makeAreaGrad(color, isDark ? 0.22 : 0.16) : 'transparent',
      fill: fillGrad ? 'origin' : false,
      borderWidth: 2.2,
      spanGaps: true,
      tension: 0.36,
      pointRadius: (ctx) => (ctx.raw == null ? 0 : (ctx.dataIndex === lastIdx ? (isFs ? 5.8 : 4.8) : ptBaseR)),
      pointHoverRadius: isFs ? 6.5 : 5.5,
      pointBorderWidth: (ctx) => (ctx.dataIndex === lastIdx ? 2 : 1.8),
      pointBorderColor: color,
      pointBackgroundColor: (ctx) => (ctx.dataIndex === lastIdx ? color : ptBgHollow),
      order
    };
  };

  const scales = { x: { border: { display: false }, ticks: { font: { size: 10 }, color: tickCol, maxRotation: 0, autoSkip: true, maxTicksLimit: isFs ? 16 : (isMobile ? 5 : 8) }, grid: { display: false } } };

  if (focus === 'weight') {
    const vals = sliced.map(d => d.weight);
    const validW = vals.filter(v => v != null && !isNaN(v));
    const minW = validW.length ? Math.min(...validW) : null;
    const includeGoalInScale = state.showGoalLine && state.goalWeight != null && minW != null && Math.abs(minW - state.goalWeight) <= 5.0;
    const b = computeNiceBounds(vals, includeGoalInScale ? [state.goalWeight] : [], 'kg');
    scales.yMain = { position: 'left', min: b.min, max: b.max, border: { display: false }, grid: { color: gridCol }, ticks: { font: { size: 10, weight: '600' }, color: tickCol, maxTicksLimit: 6, callback: v => `${Number(v).toFixed(1)}kg` } };
    datasets.push(makeHollowLine('체중 (kg)', vals, 'yMain', accentHex, true, 2));
    if (state.showTrendLine && state.bodyGroup === 'day' && vals.length >= 4) {
      datasets.push({ label: '7일 추세선', data: calcMovingAvg(vals, 7), yAxisID: 'yMain', borderColor: trendColor, backgroundColor: 'transparent', borderWidth: 2.4, spanGaps: true, tension: 0.45, pointRadius: 0, pointHoverRadius: 4, order: 1 });
    }
    if (includeGoalInScale) {
      datasets.push({ label: `목표 (${state.goalWeight}kg)`, data: labels.map(() => state.goalWeight), yAxisID: 'yMain', borderColor: hexToRgba(accentHex, 0.55), borderWidth: 1.5, borderDash: [6, 4], pointRadius: 0, order: 3 });
    }
  } else if (focus === 'bodyFat') {
    const vals = sliced.map(d => d.bodyFat), b = computeNiceBounds(vals, [], 'kg');
    scales.yMain = { position: 'left', min: b.min, max: b.max, border: { display: false }, grid: { color: gridCol }, ticks: { font: { size: 10, weight: '600' }, color: tickCol, maxTicksLimit: 6, callback: v => `${Number(v).toFixed(1)}kg` } };
    datasets.push(makeHollowLine('체지방량 (kg)', vals, 'yMain', accentHex, true, 2));
  } else if (focus === 'muscle') {
    const vals = sliced.map(d => d.muscle), b = computeNiceBounds(vals, [], 'kg');
    scales.yMain = { position: 'left', min: b.min, max: b.max, border: { display: false }, grid: { color: gridCol }, ticks: { font: { size: 10, weight: '600' }, color: tickCol, maxTicksLimit: 6, callback: v => `${Number(v).toFixed(1)}kg` } };
    datasets.push(makeHollowLine('골격근량 (kg)', vals, 'yMain', accentHex, true, 2));
  } else if (focus === 'bmr') {
    const vals = sliced.map(d => d.bmr), b = computeNiceBounds(vals, [], 'kcal');
    scales.yMain = { position: 'left', min: b.min, max: b.max, border: { display: false }, grid: { color: gridCol }, ticks: { font: { size: 10, weight: '600' }, color: tickCol, maxTicksLimit: 6 } };
    datasets.push(makeHollowLine('기초대사량 (kcal)', vals, 'yMain', accentHex, true, 2));
  } else {
    const wV = sliced.map(d => d.weight), fV = sliced.map(d => d.bodyFat), bW = computeNiceBounds(wV, [], 'kg'), bF = computeNiceBounds(fV, [], 'kg');
    scales.yMain = { position: 'left', min: bW.min, max: bW.max, border: { display: false }, grid: { color: gridCol }, ticks: { font: { size: 10, weight: '600' }, color: tickCol, maxTicksLimit: 6, callback: v => `${Number(v).toFixed(1)}kg` } };
    scales.yRight = { position: 'right', min: bF.min, max: bF.max, border: { display: false }, grid: { drawOnChartArea: false }, ticks: { font: { size: 10, weight: '600' }, color: accentHex, maxTicksLimit: 6, callback: v => `${Number(v).toFixed(1)}kg` } };
    datasets.push(makeHollowLine('체중 (kg)', wV, 'yMain', trendColor, false, 1));
    datasets.push(makeHollowLine('체지방량 (kg)', fV, 'yRight', accentHex, true, 2));
  }

  if (state.showConcOverlay && focus !== 'dual') {
    const cV = sliced.map(d => d.conc);
    if (cV.some(v => v != null && v > 0)) {
      scales.yConc = { position: 'right', display: !isMobile, beginAtZero: true, border: { display: false }, grid: { drawOnChartArea: false }, ticks: { font: { size: 10 }, color: concLineColor, maxTicksLimit: 6, callback: v => `${v}mg` } };
      datasets.push({ label: '체내 농도 (mg)', data: cV, yAxisID: 'yConc', borderColor: concLineColor, backgroundColor: makeConcGrad, fill: 'origin', borderWidth: 1.5, tension: 0.35, pointRadius: 0, order: 4 });
    }
  }
  return {
    type: 'line',
    data: { labels, datasets },
    options: {
      animation: disableAnim ? false : undefined,
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales,
      plugins: {
        legend: { labels: { boxWidth: 7, usePointStyle: true, pointStyle: 'circle', font: { size: isMobile ? 10 : 11 }, color: tickCol, padding: isMobile ? 8 : 12 } },
        tooltip: {
          backgroundColor: isDark ? 'rgba(15,23,42,0.95)' : 'rgba(15,23,42,0.88)',
          padding: 10,
          cornerRadius: 10
        }
      }
    }
  };
}

function renderBody(disableAnim = false) {
  renderBodyTagPicker();
  if (typeof backfillEstimatedMuscleLogs === 'function') backfillEstimatedMuscleLogs();
  const sortedBody = getSortedBodyLogs();
  const analyzedBody = analyzeBodyLogsWithAnomalyFilter(sortedBody);
  const sortedInj = getSortedInjections();
  renderBodyProfile(sortedBody);
  renderHomeStatusRangeControls();
  renderBodySummaryReport(sortedBody, analyzedBody);

  let filtered = analyzedBody;
  if (state.bodyRange === 'custom' && analyzedBody.length > 0) {
    filtered = analyzedBody.filter(b => (!bodyChartCustomStart || b.date >= bodyChartCustomStart) && (!bodyChartCustomEnd || b.date <= bodyChartCustomEnd));
  } else if (state.bodyRange === 'since_inj' && analyzedBody.length > 0) {
    if (sortedInj.length > 0) {
      const startDate = addDays(sortedInj[0].date, -3);
      filtered = analyzedBody.filter(b => b.date >= startDate);
    } else {
      filtered = analyzedBody.filter(b => b.date >= addDays(analyzedBody[analyzedBody.length - 1].date, -30));
    }
  } else if (state.bodyRange !== 'all' && analyzedBody.length > 0) {
    const days = Number(state.bodyRange);
    if (Number.isFinite(days) && days > 0) {
      filtered = analyzedBody.filter(b => b.date >= addDays(analyzedBody[analyzedBody.length - 1].date, -days));
    }
  }
  const chartCustomWrap = document.getElementById('body-chart-custom-range-wrap');
  if (chartCustomWrap) chartCustomWrap.classList.toggle('hidden', state.bodyRange !== 'custom');
  let grouped = aggregateBodyData(filtered, sortedInj, state.bodyGroup, state.bodyAgg);
  if (state.bodyFocus === 'muscle' || state.bodyFocus === 'bodyFat' || state.bodyFocus === 'bmr') {
    const firstValidIdx = grouped.findIndex(d => d[state.bodyFocus] != null);
    if (firstValidIdx > 0) grouped = grouped.slice(firstValidIdx);
  }
  let sliced = grouped;
  if (grouped.length > 4 && state.zoomLevel > 1) {
    const win = Math.max(4, Math.round(grouped.length / state.zoomLevel));
    const st = Math.round(Math.max(0, grouped.length - win) * state.zoomPan);
    sliced = grouped.slice(st, st + win);
  }

  document.querySelectorAll('.body-group-btn').forEach(b => { b.className = `body-group-btn px-2.5 py-1 rounded-md text-xs font-bold ${b.dataset.group === state.bodyGroup ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500'}`; });
  document.getElementById('body-agg-wrap').classList.toggle('hidden', state.bodyGroup === 'day');
  document.querySelectorAll('.body-agg-btn').forEach(b => { b.className = `body-agg-btn px-2.5 py-1 rounded-md text-xs font-bold ${b.dataset.agg === state.bodyAgg ? 'bg-indigo-600 text-white' : 'text-indigo-700'}`; });
  document.querySelectorAll('.body-range-btn').forEach(b => { b.className = `body-range-btn px-2.5 py-1 rounded-md text-[11px] font-bold ${b.dataset.range === state.bodyRange ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'}`; });
  const fc = { weight: 'bg-slate-900 text-white border-slate-900', bodyFat: 'bg-rose-600 text-white border-rose-600', muscle: 'bg-emerald-600 text-white border-emerald-600', bmr: 'bg-amber-500 text-white border-amber-500', dual: 'bg-violet-600 text-white border-violet-600' };
  document.querySelectorAll('.body-focus-btn').forEach(b => { b.className = `body-focus-btn px-2.5 py-1 rounded-lg text-xs font-bold border ${b.dataset.focus === state.bodyFocus ? fc[b.dataset.focus] : 'bg-white text-slate-500 border-slate-200'}`; });

  document.getElementById('goal-weight-input').value = state.goalWeight != null ? state.goalWeight : '';
  document.getElementById('body-chart-count').textContent = `${sliced.length}${state.bodyGroup === 'day' ? '일' : state.bodyGroup === 'week' ? '주' : '개월'}`;
  document.getElementById('chart-zoom-status').textContent = state.zoomLevel > 1 ? `${state.zoomLevel.toFixed(1)}배 확대` : '전체 보기';
  document.getElementById('chart-zoom-reset').classList.toggle('hidden', state.zoomLevel <= 1);

  const sf = state.bodyFocus === 'bodyFat' ? 'bodyFat' : state.bodyFocus === 'muscle' ? 'muscle' : state.bodyFocus === 'bmr' ? 'bmr' : 'weight';
  const su = sf === 'bmr' ? 'kcal' : 'kg', sv = sliced.map(d => d[sf]).filter(v => v != null);
  if (sv.length > 0) {
    const minV = Math.min(...sv), maxV = Math.max(...sv), avgV = sv.reduce((a, b) => a + b, 0) / sv.length, dl = sv[sv.length - 1] - sv[0];
    document.getElementById('stat-min').textContent = `${sf === 'bmr' ? Math.round(minV) : minV.toFixed(1)}${su}`;
    document.getElementById('stat-avg').textContent = `${sf === 'bmr' ? Math.round(avgV) : avgV.toFixed(1)}${su}`;
    document.getElementById('stat-max').textContent = `${sf === 'bmr' ? Math.round(maxV) : maxV.toFixed(1)}${su}`;
    document.getElementById('stat-delta').textContent = `${dl > 0 ? '+' : ''}${sf === 'bmr' ? Math.round(dl) : dl.toFixed(1)}${su}`;
  } else {
    ['stat-min', 'stat-avg', 'stat-max', 'stat-delta'].forEach(id => document.getElementById(id).textContent = '-');
  }

  document.getElementById('body-chart-empty').classList.toggle('hidden', sliced.length > 0);
  if (typeof Chart !== 'undefined') {
    if (charts.body) charts.body.destroy();
    if (sliced.length > 0) charts.body = new Chart(document.getElementById('body-chart'), buildBodyChartConfig(sliced, false, disableAnim));
    if (state.isFullscreenOpen) {
      if (charts.fullscreenBody) charts.fullscreenBody.destroy();
      if (sliced.length > 0) charts.fullscreenBody = new Chart(document.getElementById('fullscreen-body-chart'), buildBodyChartConfig(sliced, true, disableAnim));
    }
  }

  document.getElementById('body-count').textContent = sortedBody.length;
  const listEl = document.getElementById('body-list'), moreBtn = document.getElementById('body-more-btn');
  const habitOnly = Object.entries(state.dailyHabits || {})
    .filter(([dStr, h]) => (h?.water > 0 || h?.protein > 0 || h?.fastingHours > 0) && !sortedBody.some(b => b.date === dStr))
    .map(([dStr, h]) => ({ id: `habit-${dStr}`, date: dStr, habitOnly: true, water: h.water || 0, protein: h.protein || 0, fastingHours: h.fastingHours || null }));
  const merged = [...analyzedBody, ...habitOnly].sort((a, b) => b.date.localeCompare(a.date));

  if (!merged.length) {
    listEl.innerHTML = `<div class="text-center py-10 text-slate-400 text-xs">기록된 체성분 데이터가 없습니다.</div>`;
    moreBtn.classList.add('hidden');
    return;
  }
  listEl.innerHTML = merged.slice(0, state.visibleBodyCount).map(log => {
    const conc = calcConcOnDate(sortedInj, log.date, true);
    const h = log.habitOnly ? log : getHabitForDate(log.date);
    const g = getRecommendedHabitGoals(log.date);
    const hBadges = [
      h.water > 0 ? `<span class="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200/80 text-sky-700 text-[10px] font-bold">💧 ${h.water.toLocaleString()}mL${h.water >= g.waterGoal ? ' ✓' : ''}</span>` : '',
      h.protein > 0 ? `<span class="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-[10px] font-bold">🥩 ${h.protein}g${h.protein >= g.proteinGoal ? ' ✓' : ''}</span>` : '',
      h.fastingHours > 0 ? `<span class="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200/80 text-amber-800 text-[10px] font-bold">⏱️ 공복 ${h.fastingHours}h</span>` : ''
    ].filter(Boolean).join('');

    if (log.habitOnly) {
      return `
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-xl border border-sky-100 bg-sky-50/30">
          <div class="flex items-center gap-3">
            <div class="w-12 h-12 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0 text-[10px] font-extrabold">루틴기록</div>
            <div>
              <div class="flex items-center gap-1.5 flex-wrap"><span class="font-bold text-sm">${log.date} (${getDayKor(log.date)})</span><span class="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[11px] font-bold">농도 ${conc.toFixed(1)}mg</span></div>
              <div class="flex flex-wrap gap-1.5 mt-1.5">${hBadges}</div>
            </div>
          </div>
          <button type="button" onclick="deleteHabitLog('${log.date}')" class="mj-btn-delete self-end sm:self-center">삭제</button>
        </div>`;
    }
    const showFat = log.effBodyFat != null;
    const showMuscle = log.effMuscle != null;
    const showBmr = log.effBmr != null;
    return `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-xl border ${log.inbodyAnomaly ? 'border-amber-200/80 bg-amber-50/30' : 'border-slate-100 bg-slate-50/70'}">
        <div class="flex items-center gap-3">
          ${log.photo ? `<button onclick="openLightbox('${log.id}')" class="w-12 h-12 rounded-xl overflow-hidden border shrink-0"><img src="${log.photo}" class="w-full h-full object-cover" /></button>` : `<div class="w-12 h-12 rounded-xl bg-slate-200/70 text-slate-400 flex items-center justify-center shrink-0 text-[10px] font-bold">사진없음</div>`}
          <div>
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="font-bold text-sm">${log.date} (${getDayKor(log.date)})</span>
              <span class="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[11px] font-bold">농도 ${conc.toFixed(1)}mg</span>
              ${(log.source === 'health_connect' || log.hcSynced) ? `<span class="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[10px] font-extrabold">⌚ 삼성헬스 연동</span>` : ''}
              ${log.inbodyAnomaly ? `<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold">⚠️ 인바디 오류 제외 (체중만 반영)</span>` : ''}
            </div>
            <div class="flex flex-wrap gap-x-2.5 mt-1 text-xs">
              <span class="font-extrabold">체중 ${log.weight}kg</span>
              ${showFat ? `<span class="text-rose-600 font-semibold">지방 ${log.effBodyFat}kg</span>` : ''}
              ${showMuscle ? (log.muscleEstimated
                ? `<span class="text-emerald-600 font-semibold inline-flex items-center gap-1">추정근육 ${log.effMuscle}kg<span class="px-1 py-px rounded bg-emerald-50 border border-emerald-200 text-[9px] font-bold text-emerald-700 leading-tight">추정</span></span>`
                : `<span class="text-emerald-600 font-semibold">근육 ${log.effMuscle}kg</span>`) : ''}
              ${showBmr ? `<span class="text-amber-600 font-semibold">BMR ${log.effBmr}</span>` : ''}
            </div>
            ${hBadges ? `<div class="flex flex-wrap gap-1.5 mt-1.5">${hBadges}</div>` : ''}
          </div>
        </div>
        <button type="button" onclick="deleteBodyLog('${log.id}')" class="mj-btn-delete self-end sm:self-center">삭제</button>
      </div>`;
  }).join('');
  const remaining = Math.max(0, merged.length - state.visibleBodyCount);
  moreBtn.classList.toggle('hidden', remaining === 0);
  if (remaining > 0) moreBtn.textContent = `이전 기록 더 보기 (${remaining}건 남음)`;
  const collapseBtn = document.getElementById('body-collapse-btn');
  if (collapseBtn) collapseBtn.classList.toggle('hidden', state.visibleBodyCount <= 5 || merged.length <= 5);
}

// =========================================================================
// 엑셀(.xlsx / .xls / .csv) 파서 (Fitdays/인바디 최적화 + 측정 오류 자동 제한)
// =========================================================================
function transposeRows(rows) {
  if (!Array.isArray(rows) || !rows.length) return [];
  const maxC = rows.reduce((m, r) => Math.max(m, Array.isArray(r) ? r.length : 0), 0), out = [];
  for (let c = 0; c < maxC; c++) {
    const nr = [];
    for (let r = 0; r < rows.length; r++) nr.push(Array.isArray(rows[r]) && rows[r][c] !== undefined ? rows[r][c] : '');
    out.push(nr);
  }
  return out;
}

function parseNumCell(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return isNaN(val) ? null : val;
  const m = String(val).replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}

function parseDateCell(val) {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date && !isNaN(val.getTime())) {
    return { dateStr: formatDateStr(val), ts: val.getTime() };
  }
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    const wholeDays = Math.floor(val);
    const fracDay = val - wholeDays;
    const dt = new Date((wholeDays - 25569) * 86400000);
    if (!isNaN(dt.getTime())) {
      const totalSec = Math.round(fracDay * 86400);
      const hh = Math.floor(totalSec / 3600);
      const mm = Math.floor((totalSec % 3600) / 60);
      const ss = totalSec % 60;
      const localDt = new Date(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), hh || 12, mm, ss);
      return { dateStr: formatDateStr(localDt), ts: localDt.getTime() };
    }
  }
  const str = String(val).trim();
  const m8 = str.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m8) {
    const y = Number(m8[1]), mo = Number(m8[2]), d = Number(m8[3]);
    if (y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return { dateStr: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, ts: new Date(y, mo - 1, d, 12, 0, 0).getTime() };
    }
  }
  const m = str.match(/(\d{2,4})[-./년\s]+(\d{1,2})[-./월\s]+(\d{1,2})/);
  if (m) {
    let y = Number(m[1]); if (y < 100) y += 2000;
    const mo = Number(m[2]), d = Number(m[3]);
    if (y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      let hh = 12, mm = 0, ss = 0;
      const tm = str.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
      if (tm) {
        hh = Number(tm[1]); mm = Number(tm[2]); ss = Number(tm[3] || 0);
        if (/오후|pm/i.test(str) && hh < 12) hh += 12;
        if (/오전|am/i.test(str) && hh === 12) hh = 0;
      }
      const dateStr = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      return { dateStr, ts: new Date(y, mo - 1, d, hh, mm, ss).getTime() };
    }
  }
  return null;
}

function detectColumnsFromHeader(headers, sampleRows = []) {
  const raw = headers.map(h => String(h ?? '').trim());
  const norm = raw.map(h => h.replace(/[\uFEFF\s()\[\]{}\-_\/]/g, '').toLowerCase());

  const isSkipGeneral = idx =>
    /목표|기준|표준|이상|조절|적정|권장|내장|피하|복부|등급|레벨|점수|나이|체형|goal|target|ideal|control|visceral|subcutaneous|score|age|type/i.test(raw[idx]) ||
    /목표|기준|표준|이상|조절|적정|권장|내장|피하|복부|등급|레벨|점수|나이|체형|goal|target|ideal|control|visceral|subcutaneous|score|age|type/i.test(norm[idx]);

  // 무지방 체중 / 제지방 체중은 체중·체지방 열에서 무조건 제외
  const isFatFree = idx =>
    /무지방|제지방|지방제외|fatfree|lean|lbm|ffm/i.test(raw[idx]) ||
    /무지방|제지방|지방제외|fatfree|lean|lbm|ffm/i.test(norm[idx]);

  // 헤더 또는 실제 데이터 샘플에 % / kg 단위가 들어있는지 확인
  const colHasPct = idx => {
    if (/%|률|율|rate|ratio|pbf/i.test(raw[idx]) || /%|률|율|rate|ratio|pbf/i.test(norm[idx])) return true;
    for (const r of sampleRows) {
      const v = r?.[idx];
      if (v != null && String(v).trim() !== '') return String(v).includes('%');
    }
    return false;
  };
  const colHasKg = idx => {
    if (/kg|량|mass/i.test(raw[idx]) && !colHasPct(idx)) return true;
    for (const r of sampleRows) {
      const v = r?.[idx];
      if (v != null && String(v).trim() !== '') return /kg/i.test(String(v));
    }
    return false;
  };

  const findIdx = (pats, extraSkipFn = null) =>
    norm.findIndex((h, idx) => h && !isSkipGeneral(idx) && (!extraSkipFn || !extraSkipFn(idx, raw[idx], h)) && pats.some(p => p.test(h)));

  // 1) 날짜 열 (앞쪽 우선)
  const dateCol = norm.findIndex((h, idx) => h && !/나이|age/i.test(raw[idx]) && [/측정시간|측정일시|측정일|기록일|시간|날짜|일자|일시|date|time/i].some(p => p.test(h)));

  // 2) 체중 열: Fitdays '무게(kg)' / '체중(kg)' / '몸무게(kg)' 지원 + 무지방체중/제지방 제외
  const skipWeight = (idx, r, n) =>
    isFatFree(idx) ||
    /수분|근육|지방|골격|단백질|골질량|water|muscle|fat|bone|protein/i.test(r) ||
    /수분|근육|지방|골격|단백질|골질량|water|muscle|fat|bone|protein/i.test(n);
  let weightCol = findIdx([/^(체중|몸무게|무게|weight)(kg|lb)?$/i], skipWeight);
  if (weightCol === -1) weightCol = findIdx([/체중|몸무게|무게|weight/i], skipWeight);

  // 3) 체지방량(kg) & 체지방률(%) 열: 무지방체중/내장/피하 제외
  let fatMassCol = findIdx([/^(체지방량|지방량|bodyfatmass|fatmass)(kg)?$/i], idx => isFatFree(idx) || colHasPct(idx));
  if (fatMassCol === -1) fatMassCol = findIdx([/체지방량|지방량|fatmass/i], idx => isFatFree(idx) || colHasPct(idx));
  if (fatMassCol === -1) fatMassCol = findIdx([/^(체지방|bodyfat)(kg)?$/i], idx => isFatFree(idx) || colHasPct(idx) || !colHasKg(idx));

  let fatPctCol = findIdx([/체지방률|체지방율|지방률|bodyfatrate|fatrate|pbf/i], idx => isFatFree(idx));
  if (fatPctCol === -1) fatPctCol = findIdx([/체지방|bodyfat/i], idx => isFatFree(idx) || idx === fatMassCol || (!colHasPct(idx) && colHasKg(idx)));

  // 4) 골격근량(kg) > 골격근률(%) > 근육량(kg) 우선순위 매칭
  const skipMuscle = (idx, r, n) => /지수|smi/i.test(r) || /지수|smi/i.test(n);
  let muscleCol = findIdx([/골격근량|골격근|skeletalmuscle|smm/i], (idx, r, n) => skipMuscle(idx, r, n) || colHasPct(idx));
  let musclePctCol = -1;
  if (muscleCol === -1) {
    musclePctCol = findIdx([/골격근률|골격근율|골격근|skeletalmuscle/i], (idx, r, n) => skipMuscle(idx, r, n) || !colHasPct(idx));
  }
  if (muscleCol === -1 && musclePctCol === -1) {
    muscleCol = findIdx([/근육량|근육|musclemass|muscle/i], (idx, r, n) => skipMuscle(idx, r, n) || colHasPct(idx));
  }

  // 5) 기초대사량(BMR) 열
  const bmrCol = findIdx([/기초대사량|기초대사|대사량|bmr|basal/i]);

  return { dateCol, weightCol, fatMassCol, fatPctCol, muscleCol, musclePctCol, bmrCol };
}

function extractRecordsWithMapping(rows, headerRowIdx, colMap) {
  if (colMap.dateCol === -1 || colMap.weightCol === -1) return { records: [], rawCount: 0, anomalyCount: 0 };
  const byDate = new Map();
  let rawCount = 0;

  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const dp = parseDateCell(row[colMap.dateCol]);
    const w = parseNumCell(row[colMap.weightCol]);
    if (!dp || w === null || w < 20 || w > 300) continue;

    let fat = null;
    if (colMap.fatMassCol !== -1) {
      const rawFatCell = row[colMap.fatMassCol];
      const fatNum = parseNumCell(rawFatCell);
      if (fatNum !== null && fatNum > 0) {
        fat = String(rawFatCell ?? '').includes('%') ? Number(((w * fatNum) / 100).toFixed(1)) : fatNum;
      }
    }
    if ((fat === null || fat <= 0) && colMap.fatPctCol !== -1) {
      const pct = parseNumCell(row[colMap.fatPctCol]);
      if (pct !== null && pct > 0 && pct < 80) fat = Number(((w * pct) / 100).toFixed(1));
    }

    let muscle = null;
    if (colMap.muscleCol !== -1) {
      const rawMCell = row[colMap.muscleCol];
      const mNum = parseNumCell(rawMCell);
      if (mNum !== null && mNum > 0) {
        muscle = String(rawMCell ?? '').includes('%') ? Number(((w * mNum) / 100).toFixed(1)) : mNum;
      }
    } else if (colMap.musclePctCol != null && colMap.musclePctCol !== -1) {
      const mPct = parseNumCell(row[colMap.musclePctCol]);
      if (mPct !== null && mPct > 10 && mPct < 75) muscle = Number(((w * mPct) / 100).toFixed(1));
    }

    const bmr = colMap.bmrCol !== -1 ? parseNumCell(row[colMap.bmrCol]) : null;

    const cleanFat = fat != null && fat > 0 ? Number(fat.toFixed(1)) : null;
    const cleanMuscle = muscle != null && muscle > 0 ? Number(muscle.toFixed(1)) : null;
    const cleanBmr = bmr != null && bmr >= 500 ? Math.round(bmr) : null;
    const hasInbody = cleanFat != null || cleanMuscle != null || cleanBmr != null;
    const isAnom = hasInbody && isInbodyRowAnomaly(w, cleanFat, cleanMuscle, cleanBmr);

    rawCount++;
    const candidate = {
      id: `excel-${dp.dateStr}-${r}`,
      date: dp.dateStr,
      ts: dp.ts,
      weight: Number(w.toFixed(1)),
      bodyFat: isAnom ? null : cleanFat,
      muscle: isAnom ? null : cleanMuscle,
      bmr: isAnom ? null : cleanBmr,
      hasValidInbody: hasInbody && !isAnom,
      inbodyFiltered: isAnom,
      tags: [],
      memo: isAnom ? '엑셀 등록 (인바디 오류 제외)' : '엑셀 일괄 등록',
      photo: null
    };

    const existing = byDate.get(dp.dateStr);
    if (!existing) {
      byDate.set(dp.dateStr, candidate);
    } else {
      // 같은 날 여러 건이면 정상 인바디가 있는 기록 우선, 동률이면 최신 시각(ts) 우선
      if (candidate.hasValidInbody && !existing.hasValidInbody) {
        byDate.set(dp.dateStr, candidate);
      } else if (candidate.hasValidInbody === existing.hasValidInbody && candidate.ts >= existing.ts) {
        byDate.set(dp.dateStr, candidate);
      }
    }
  }

  // 앞뒤 인접한 6개 날짜의 체지방 중앙값 기반 2차 이상치 필터링 (장기 감량 추세는 보존)
  const list = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  const validFatIdx = [];
  list.forEach((x, idx) => { if (x.bodyFat != null) validFatIdx.push(idx); });

  let anomalyCount = 0;
  const cleaned = list.map((rec, idx) => {
    let filtered = rec.inbodyFiltered;
    if (!filtered && rec.bodyFat != null && validFatIdx.length >= 3) {
      const localMed = calcMedian(
        validFatIdx
          .filter(n => n !== idx)
          .sort((a, c) => Math.abs(a - idx) - Math.abs(c - idx))
          .slice(0, 6)
          .map(n => list[n].bodyFat)
      );
      if (localMed != null && Math.abs(rec.bodyFat - localMed) >= 10) filtered = true;
    }
    if (filtered) anomalyCount++;
    const { ts, hasValidInbody, ...rest } = rec;
    return filtered
      ? { ...rest, bodyFat: null, muscle: null, bmr: null, inbodyFiltered: true, memo: '엑셀 등록 (인바디 오류 제외)' }
      : { ...rest, inbodyFiltered: false };
  });

  return { records: cleaned, rawCount, anomalyCount };
}

function parseExcelWorkbook(wb) {
  let fallback = null;
  for (const sheetName of wb.SheetNames) {
    const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, raw: true, defval: '' });
    for (const [rows, isTransposed] of [[rawRows, false], [transposeRows(rawRows), true]]) {
      for (let i = 0; i < Math.min(rows.length, 30); i++) {
        const headers = (rows[i] || []).map((h, idx) => String(h ?? '').trim() || `열 ${idx + 1}`);
        const colMap = detectColumnsFromHeader(headers, rows.slice(i + 1, i + 12));
        if (colMap.dateCol !== -1 && colMap.weightCol !== -1) {
          const res = extractRecordsWithMapping(rows, i, colMap);
          if (!fallback) fallback = { sheetName, rawRows, rows, isTransposed, headerRowIdx: i, headers, colMap, ...res, showMapper: res.records.length === 0 };
          if (res.records.length > 0) return { sheetName, rawRows, rows, isTransposed, headerRowIdx: i, headers, colMap, ...res, showMapper: false };
        }
      }
    }
  }
  if (fallback) return fallback;
  const firstSheet = wb.SheetNames[0], rawRows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { header: 1, raw: true, defval: '' });
  const headers = (rawRows[0] || []).map((h, idx) => String(h ?? '').trim() || `열 ${idx + 1}`);
  return { sheetName: firstSheet, rawRows, rows: rawRows, isTransposed: false, headerRowIdx: 0, headers, colMap: detectColumnsFromHeader(headers, rawRows.slice(1, 12)), records: [], rawCount: 0, anomalyCount: 0, showMapper: true };
}

async function handleExcelSelect(e) {
  const file = e.target.files?.[0]; if (!file) return;
  if (typeof XLSX === 'undefined') { showToast('엑셀 라이브러리를 불러오지 못했습니다.', 'error'); return; }
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    state.excel = { fileName: file.name, ...parseExcelWorkbook(wb) };
    renderExcelModal();
    document.getElementById('excel-modal').classList.remove('hidden');
  } catch (err) { showToast(err.message || '엑셀 파일 읽기 오류', 'error'); }
  finally { e.target.value = ''; }
}

function recalculateExcelRecords() {
  const ex = state.excel; if (!ex) return;
  ex.headers = (ex.rows[ex.headerRowIdx] || []).map((h, idx) => String(h ?? '').trim() || `열 ${idx + 1}`);
  const res = extractRecordsWithMapping(ex.rows, ex.headerRowIdx, ex.colMap);
  ex.records = res.records; ex.rawCount = res.rawCount; ex.anomalyCount = res.anomalyCount;
}

function toggleExcelTranspose() {
  const ex = state.excel; if (!ex) return;
  ex.isTransposed = !ex.isTransposed; ex.rows = ex.isTransposed ? transposeRows(ex.rawRows) : ex.rawRows;
  ex.headerRowIdx = 0; ex.headers = (ex.rows[0] || []).map((h, idx) => String(h ?? '').trim() || `열 ${idx + 1}`);
  ex.colMap = detectColumnsFromHeader(ex.headers, ex.rows.slice(1, 12)); recalculateExcelRecords(); renderExcelModal();
}

function toggleExcelMapper() { if (!state.excel) return; state.excel.showMapper = !state.excel.showMapper; renderExcelModal(); }

function changeExcelHeaderRow(rowIdx) {
  if (!state.excel) return;
  const ex = state.excel;
  ex.headerRowIdx = rowIdx;
  ex.headers = (ex.rows[rowIdx] || []).map((h, idx) => String(h ?? '').trim() || `열 ${idx + 1}`);
  ex.colMap = detectColumnsFromHeader(ex.headers, ex.rows.slice(rowIdx + 1, rowIdx + 12));
  recalculateExcelRecords();
  renderExcelModal();
}

function changeExcelColMap(field, colIdx) {
  if (!state.excel) return;
  state.excel.colMap[field] = colIdx; recalculateExcelRecords(); renderExcelModal();
}

function renderExcelModal() {
  const ex = state.excel; if (!ex) return;
  document.getElementById('excel-modal-title').textContent = ex.records.length > 0 ? '엑셀 데이터 분석 완료' : '열을 직접 지정해 주세요';
  document.getElementById('excel-modal-file').textContent = `${ex.fileName} (${ex.sheetName})`;
  document.getElementById('excel-rec-count').textContent = `${ex.records.length}일`;
  const anomNote = ex.anomalyCount > 0 ? ` · 인바디 오류 ${ex.anomalyCount}건 체성분 제외` : '';
  document.getElementById('excel-raw-note').textContent = ex.rawCount > 0 ? `원본 유효 ${ex.rawCount}건${anomNote}` : '열 매핑을 확인해 주세요';
  document.getElementById('excel-date-range').textContent = ex.records.length > 0 ? `${ex.records[0].date} ~ ${ex.records[ex.records.length - 1].date}` : '-';
  document.getElementById('excel-transposed-badge').classList.toggle('hidden', !ex.isTransposed);

  const colLabel = idx => idx >= 0 && ex.headers[idx] ? ex.headers[idx] : '미지정';
  document.getElementById('excel-mapper-summary').innerHTML = [
    `날짜: ${colLabel(ex.colMap.dateCol)}`, `체중: ${colLabel(ex.colMap.weightCol)}`,
    ex.colMap.fatMassCol >= 0 ? `지방량: ${colLabel(ex.colMap.fatMassCol)}` : '',
    ex.colMap.fatPctCol >= 0 ? `지방률: ${colLabel(ex.colMap.fatPctCol)}` : '',
    ex.colMap.muscleCol >= 0 ? `골격근: ${colLabel(ex.colMap.muscleCol)}` : '',
    ex.colMap.bmrCol >= 0 ? `BMR: ${colLabel(ex.colMap.bmrCol)}` : ''
  ].filter(Boolean).map(t => `<span class="px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-indigo-800 text-[11px] font-bold">${escapeHtml(t)}</span>`).join('');

  document.getElementById('excel-mapper-controls').classList.toggle('hidden', !ex.showMapper);
  if (ex.showMapper) {
    document.getElementById('excel-header-row-select').innerHTML = ex.rows.slice(0, 30).map((r, idx) => {
      const sample = (r || []).slice(0, 3).map(v => String(v ?? '').trim()).filter(Boolean).join(' | ');
      return `<option value="${idx}" ${ex.headerRowIdx === idx ? 'selected' : ''}>${idx + 1}행${sample ? ` (${escapeHtml(sample.slice(0, 24))})` : ''}</option>`;
    }).join('');
    const colOpts = (sel, allowNone = true) => {
      const opts = allowNone ? [`<option value="-1" ${sel === -1 ? 'selected' : ''}>-- 없음 --</option>`] : [];
      ex.headers.forEach((h, i) => opts.push(`<option value="${i}" ${sel === i ? 'selected' : ''}>${i + 1}열: ${escapeHtml(h)}</option>`));
      return opts.join('');
    };
    document.getElementById('map-dateCol').innerHTML = colOpts(ex.colMap.dateCol, false);
    document.getElementById('map-weightCol').innerHTML = colOpts(ex.colMap.weightCol, false);
    document.getElementById('map-fatMassCol').innerHTML = colOpts(ex.colMap.fatMassCol, true);
    document.getElementById('map-fatPctCol').innerHTML = colOpts(ex.colMap.fatPctCol, true);
    document.getElementById('map-muscleCol').innerHTML = colOpts(ex.colMap.muscleCol, true);
    document.getElementById('map-bmrCol').innerHTML = colOpts(ex.colMap.bmrCol, true);
  }

  const prevWrap = document.getElementById('excel-preview-table-wrap');
  if (ex.records.length > 0) {
    prevWrap.classList.remove('hidden');
    document.getElementById('excel-preview-tbody').innerHTML = ex.records.slice(-5).reverse().map(r => `<tr><td class="px-3 py-1.5 font-semibold">${escapeHtml(r.date)}</td><td class="px-3 py-1.5 font-bold">${r.weight}kg</td><td class="px-3 py-1.5 text-rose-600">${r.bodyFat != null ? `${r.bodyFat}kg` : (r.inbodyFiltered ? '오류제외' : '-')}</td><td class="px-3 py-1.5 text-emerald-600">${r.muscle != null ? `${r.muscle}kg` : '-'}</td><td class="px-3 py-1.5 text-amber-600">${r.bmr ?? '-'}</td></tr>`).join('');
  } else prevWrap.classList.add('hidden');

  document.getElementById('excel-replace-btn').disabled = ex.records.length === 0;
  document.getElementById('excel-merge-btn').disabled = ex.records.length === 0;
}

function closeExcelModal() { document.getElementById('excel-modal').classList.add('hidden'); state.excel = null; }

function applyExcelImport(mode) {
  if (!state.excel || !state.excel.records.length) return;
  const anomCnt = state.excel.anomalyCount || 0;
  const totalCnt = state.excel.records.length;
  if (mode === 'replace') state.bodyLogs = state.excel.records;
  else {
    const map = new Map(state.bodyLogs.map(b => [b.date, b]));
    for (const rec of state.excel.records) map.set(rec.date, { ...rec, photo: map.get(rec.date)?.photo || null });
    state.bodyLogs = Array.from(map.values());
  }
  saveAll(); closeExcelModal(); renderBody();
  showToast(anomCnt > 0 ? `${totalCnt}일 반영 완료! (인바디 오류 ${anomCnt}건은 체중만 반영)` : `${totalCnt}일 치 기록이 반영되었습니다!`);
}

function exportBodyExcel() {
  const sorted = getSortedBodyLogs();
  if (!sorted.length || typeof XLSX === 'undefined') { showToast('내보낼 기록이 없습니다.', 'error'); return; }
  const ws = XLSX.utils.json_to_sheet(sorted.map(b => {
    const h = getHabitForDate(b.date);
    return {
      '측정 날짜': b.date, '체중(kg)': b.weight, '체지방량(kg)': b.bodyFat ?? '',
      '골격근량(kg)': b.muscle ?? '', '기초대사량(kcal)': b.bmr ?? '',
      '수분섭취(mL)': h.water || '', '단백질섭취(g)': h.protein || '',
      '공복시간(h)': h.fastingHours ?? '', '메모': b.memo || ''
    };
  }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '체성분기록');
  XLSX.writeFile(wb, `마즌자로_체성분_백업_${getTodayStr()}.xlsx`);
}

// 체성분 저장 폼 이벤트 바인딩
function bindBodyForm() {
  const form = document.getElementById('body-form');
  if (!form || form.dataset.bound) return;
  form.dataset.bound = '1';

  form.addEventListener('submit', e => {
    e.preventDefault();
    const date = document.getElementById('body-date').value;
    const weightVal = parseFloat(document.getElementById('body-weight').value);
    if (!date || isNaN(weightVal) || weightVal <= 0) {
      showToast('날짜와 올바른 체중(kg)을 입력해 주세요.', 'error');
      return;
    }
    const fatStr = document.getElementById('body-fat').value;
    const muscleStr = document.getElementById('body-muscle').value;
    const bmrStr = document.getElementById('body-bmr').value;
    const entry = {
      id: `body-${Date.now()}`,
      date,
      weight: Number(weightVal.toFixed(1)),
      bodyFat: fatStr !== '' ? Number(parseFloat(fatStr).toFixed(1)) : null,
      muscle: muscleStr !== '' ? Number(parseFloat(muscleStr).toFixed(1)) : null,
      bmr: bmrStr !== '' ? Math.round(parseFloat(bmrStr)) : null,
      tags: [...state.selectedBodyTags],
      memo: document.getElementById('body-memo').value.trim(),
      photo: state.photoDraft
    };
    state.bodyLogs = state.bodyLogs.filter(b => b.date !== date);
    state.bodyLogs.push(entry);
    window.CloudSync?.trackEvent?.('body_add');
    if (!window.__mjFromQuickStart && typeof openQuickConditionModal === 'function') {
      setTimeout(() => openQuickConditionModal('체중 기록'), 300);
    }
    ['body-weight', 'body-fat', 'body-muscle', 'body-bmr', 'body-memo'].forEach(id => document.getElementById(id).value = '');
    state.selectedBodyTags = [];
    renderBodyTagPicker();
    clearPhotoPreview();
    saveAll();
    renderBody();
    showToast(`${formatShortDate(date)} 체중·체성분이 저장되었습니다!`);
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindBodyForm);
else bindBodyForm();

function toggleProfileCard() {
  const bodyEl = document.getElementById('profile-card-body');
  const btn = document.getElementById('profile-toggle-btn');
  if (!bodyEl) return;
  window.__mjProfileUserToggled = true;
  const willOpen = bodyEl.classList.contains('hidden');
  bodyEl.classList.toggle('hidden', !willOpen);
  if (btn) btn.textContent = willOpen ? '접기 ▴' : '수정 ▾';
}

function switchBodySubtab(sub) {
  const isReport = sub === 'report';
  const recPanel = document.getElementById('body-subtab-records');
  const repPanel = document.getElementById('body-subtab-report');
  const recBtn = document.getElementById('body-subtab-btn-records');
  const repBtn = document.getElementById('body-subtab-btn-report');
  if (recPanel) recPanel.classList.toggle('hidden', isReport);
  if (repPanel) repPanel.classList.toggle('hidden', !isReport);
  const activeCls = 'py-2.5 sm:py-3 px-4 rounded-xl text-[13px] sm:text-sm font-extrabold whitespace-nowrap transition-all bg-white text-slate-900 shadow-sm text-center';
  const idleCls = 'py-2.5 sm:py-3 px-4 rounded-xl text-[13px] sm:text-sm font-bold whitespace-nowrap transition-all text-slate-500 hover:text-slate-800 text-center';
  if (recBtn) recBtn.className = isReport ? idleCls : activeCls;
  if (repBtn) repBtn.className = isReport ? activeCls : idleCls;
  if (isReport) {
    renderBody(true);
    setTimeout(() => { try { charts.body?.resize?.(); } catch (_) {} }, 30);
  }
}

// =========================================================================
// 무료 Gemini API 키 13단계 1:1 위저드 컨트롤러
// =========================================================================
const API_WIZARD_TOTAL = 14;
let apiWizardStep = 1;
let apiWizardShowAll = false;

function openApiWizardModal(step) {
  const modal = document.getElementById('api-wiz-modal');
  if (modal) modal.classList.remove('hidden');
  if (typeof step === 'number') setApiWizardStep(step);
  else renderApiWizardState();
}

function closeApiWizardModal() {
  const modal = document.getElementById('api-wiz-modal');
  if (modal) modal.classList.add('hidden');
}

function finishApiWizardToInput() {
  closeApiWizardModal();
  setTimeout(() => {
    const inp = document.getElementById('custom-api-key-input');
    if (inp) {
      inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
      inp.focus();
    }
  }, 80);
}

function setApiWizardStep(step, skipConfirm) {
  const target = Math.max(1, Math.min(API_WIZARD_TOTAL, Number(step) || 1));
  if (!skipConfirm && apiWizardStep === 5 && target === 6) {
    advanceWizardFromCloudToAiStudio();
    return;
  }
  apiWizardShowAll = false;
  apiWizardStep = target;
  renderApiWizardState();
  // 전용 팝업이 닫혀 있을 때만 입력칸으로 스크롤·포커스
  if (apiWizardStep === 14) {
    const modal = document.getElementById('api-wiz-modal');
    if (!modal || modal.classList.contains('hidden')) finishApiWizardToInput();
  }
}

function advanceWizardFromCloudToAiStudio() {
  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isIOS = (typeof isIosDevice === 'function') ? isIosDevice() : /iPhone|iPad|iPod/i.test(ua);
  const isPwa = (typeof isStandaloneMode === 'function') && isStandaloneMode();
  let tipLine = '';
  if (isAndroid) {
    tipLine = '\n\n📱 내부 창이 열리면 오른쪽 위 [⋮ → 삼성 브라우저에서 열기]를 누르세요!\n↩ 외부 창이 열리면 왼쪽 위 ✕를 눌러 다시 마즌자로로 돌아오세요.';
  } else if (isIOS && isPwa) {
    tipLine = '\n\n🧭 아이폰·아이패드 웹앱에서는 창이 열리면 오른쪽 아래 나침반(Safari) 아이콘을 눌러 Safari로 열어주세요.\n↩ 내부 창의 왼쪽 위 [완료]를 눌러 다시 마즌자로로 돌아오세요.';
  }
  if (typeof openConfirm === 'function') {
    openConfirm(
      'AI Studio 열기 안내',
      `Google Cloud 프로젝트 만들기가 끝났어요!\n다음(6단계)에서 [🔗 AI Studio 열기 ↗]를 눌러 새 창으로 이동한 뒤, 꼭 다시 마즌자로로 돌아와 [다음 →]을 눌러주세요.\n\n※ 안내: 새로 만든 구글 계정은 무료 등급이 막히는 경우가 많아 기존에 쓰던 @gmail.com 계정을 권장해요.\n\n🔒 안심하세요: 마즌자로는 비밀번호나 API 키를 서버로 전송·수집하지 않으며, 복사한 키는 내 기기 브라우저에만 저장됩니다.${tipLine}`,
      () => setApiWizardStep(6, true)
    );
  } else {
    setApiWizardStep(6, true);
  }
}

function toggleApiWizardAll() {
  apiWizardShowAll = !apiWizardShowAll;
  renderApiWizardState();
}

function copyGuideUrl(url, labelText) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(url)
      .then(() => { if (typeof showToast === 'function') showToast(`${labelText} 주소를 복사했습니다! Safari·Chrome 주소창에 붙여넣어 열어주세요.`); })
      .catch(() => { if (typeof showToast === 'function') showToast(`${url} 주소를 직접 입력해 주세요.`, 'error'); });
  }
}


function openGuideExternalWithConfirm(url, labelText) {
  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isIOS = (typeof isIosDevice === 'function') ? isIosDevice() : /iPhone|iPad|iPod/i.test(ua);
  const isPwa = (typeof isStandaloneMode === 'function') && isStandaloneMode();
  const openNow = () => {
    if (typeof isKakaoInApp === 'function' && isKakaoInApp()) {
      window.location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url);
      return;
    }
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win && isAndroid) {
      const clean = String(url).replace(/^https?:\/\//i, '');
      const sep = clean.includes('/') ? '' : '/';
      window.location.href = `intent://${clean}${sep}#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(url)};end`;
    }
  };
  let tipLine = '';
  if (isAndroid) {
    tipLine = '\n\n📱 내부 창이 열리면 오른쪽 위 [⋮ → 삼성 브라우저에서 열기]를 누르세요!\n↩ 외부 창이 열리면 왼쪽 위 ✕를 눌러 다시 마즌자로로 돌아오세요.';
  } else if (isIOS && isPwa) {
    tipLine = '\n\n🧭 아이폰·아이패드 웹앱에서는 창이 열리면 오른쪽 아래 나침반(Safari) 아이콘을 눌러 Safari로 열어주세요.\n↩ 내부 창의 왼쪽 위 [완료]를 눌러 다시 마즌자로로 돌아오세요.';
  }
  if (typeof openConfirm === 'function') {
    openConfirm(
      `${labelText} 열기`,
      `새 창으로 이동해요!\n이 단계를 마친 뒤 꼭 다시 마즌자로로 돌아와 [다음 →]을 눌러주세요.\n\n※ 안내: 새로 만든 구글 계정은 무료 등급이 막히는 경우가 많아 기존에 쓰던 @gmail.com 계정을 권장해요.\n\n🔒 안심하세요: 마즌자로는 비밀번호나 API 키를 서버로 전송·수집하지 않으며, 복사한 키는 내 기기 브라우저에만 저장됩니다.${tipLine}`,
      openNow
    );
  } else {
    openNow();
  }
}

function copyCloudConsoleUrl() {
  copyGuideUrl('https://console.cloud.google.com', 'Google Cloud 콘솔');
}

function copyAiStudioUrl() {
  copyGuideUrl('https://aistudio.google.com/apikey', 'AI Studio');
}

function renderApiWizardState() {
  const bar = document.getElementById('api-wiz-progress');
  const label = document.getElementById('api-wiz-step-label');
  const allBtn = document.getElementById('api-wiz-all-btn');
  const pct = apiWizardShowAll ? 100 : Math.round((apiWizardStep / API_WIZARD_TOTAL) * 100);
  if (bar) bar.style.width = `${pct}%`;
  if (label) label.textContent = apiWizardShowAll ? `전체 ${API_WIZARD_TOTAL}단계 보기` : `${apiWizardStep} / ${API_WIZARD_TOTAL} 단계`;
  if (allBtn) allBtn.textContent = apiWizardShowAll ? '단계별로 보기' : '전체 한눈에';
  document.querySelectorAll('[data-api-wiz-pill]').forEach(btn => {
    const s = Number(btn.getAttribute('data-api-wiz-pill'));
    const active = !apiWizardShowAll && s === apiWizardStep;
    const done = !apiWizardShowAll && s < apiWizardStep;
    btn.className = active
      ? 'w-5 h-5 rounded-full bg-indigo-600 text-white text-[9px] font-extrabold shadow-xs transition-colors shrink-0'
      : done
        ? 'w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-300 text-[9px] font-extrabold transition-colors shrink-0'
        : 'w-5 h-5 rounded-full bg-white text-slate-400 border border-slate-200 text-[9px] font-bold transition-colors shrink-0';
  });
  document.querySelectorAll('[data-api-wiz-pane]').forEach(pane => {
    const s = Number(pane.getAttribute('data-api-wiz-pane'));
    pane.classList.toggle('hidden', !apiWizardShowAll && s !== apiWizardStep);
  });
  const isPwa = (typeof isStandaloneMode === 'function') && isStandaloneMode();
  const isAndroid = /Android/i.test(navigator.userAgent || '');
  const isIOS = (typeof isIosDevice === 'function') ? isIosDevice() : /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  document.querySelectorAll('[data-pwa-api-hint]').forEach(el => {
    const os = el.getAttribute('data-pwa-api-hint');
    const show = isPwa && ((os === 'android' && isAndroid) || (os === 'ios' && isIOS));
    el.classList.toggle('hidden', !show);
  });
}


function saveBodyProfileForm() {
  const hVal = parseFloat(document.getElementById('profile-height-input')?.value);
  const gVal = parseFloat(document.getElementById('profile-goal-input')?.value);
  const wVal = parseFloat(document.getElementById('profile-current-weight-input')?.value);

  state.profile = state.profile || {};
  state.profile.height = (!isNaN(hVal) && hVal >= 100 && hVal <= 230) ? Number(hVal.toFixed(1)) : null;
  state.goalWeight = (!isNaN(gVal) && gVal > 20 && gVal < 250) ? Number(gVal.toFixed(1)) : null;

  if (!isNaN(wVal) && wVal > 20 && wVal < 250) {
    const roundedW = Number(wVal.toFixed(1));
    const today = (typeof getTodayStr === 'function') ? getTodayStr() : new Date().toISOString().slice(0, 10);
    if (!Array.isArray(state.bodyLogs)) state.bodyLogs = [];
    const existing = state.bodyLogs.find(b => b.date === today);
    if (existing) {
      existing.weight = roundedW;
    } else {
      state.bodyLogs.push({ id: `body-${Date.now()}`, date: today, weight: roundedW });
      window.CloudSync?.trackEvent?.('body_add');
    }
  }

  saveAll();
  renderBody();
  if (typeof renderDashboard === 'function') renderDashboard();
  if (typeof showToast === 'function') showToast('내 신체 정보를 저장했어요!');

  if (window.__mjFromQuickStart && typeof promptNextQuickStartStep === 'function') {
    setTimeout(() => promptNextQuickStartStep('profile'), 200);
  }
}
