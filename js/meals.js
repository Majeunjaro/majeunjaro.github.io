// =========================================================================
// 마즌자로 · 식사 사진 AI 칼로리 예측 & 식단 기록 모듈 (js/meals.js)
// 사용자 본인(BYOK) Google Gemini API 키를 localStorage에만 안전하게 저장하여
// 식사 사진의 음식명 · 칼로리 · 탄단지 영양 성분을 예측하고 일별 식단에 추가합니다.
// =========================================================================

const GEMINI_API_KEY_STORAGE = 'mj_gemini_api_key_v1';
const GEMINI_MODEL_STORAGE = 'mj_gemini_model_v1';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

const MEAL_TYPES = [
  { id: 'breakfast', label: '아침', emoji: '🌅' },
  { id: 'lunch', label: '점심', emoji: '☀️' },
  { id: 'dinner', label: '저녁', emoji: '🌙' },
  { id: 'snack', label: '간식', emoji: '🍎' }
];

let mealImageDraft = null; // { mimeType, base64, dataUrl }
let isAnalyzingMeal = false;

function getSavedGeminiApiKey() {
  try { return (localStorage.getItem(GEMINI_API_KEY_STORAGE) || '').trim(); } catch { return ''; }
}

function getSavedGeminiModel() {
  try { return (localStorage.getItem(GEMINI_MODEL_STORAGE) || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL; } catch { return DEFAULT_GEMINI_MODEL; }
}

function toggleMealApiSettings() {
  const panel = document.getElementById('meal-api-settings');
  if (!panel) return;
  const willOpen = panel.classList.contains('hidden');
  panel.classList.toggle('hidden');
  if (willOpen) {
    const keyInput = document.getElementById('meal-gemini-key-input');
    const modelSel = document.getElementById('meal-gemini-model-select');
    if (keyInput) keyInput.value = getSavedGeminiApiKey();
    if (modelSel) modelSel.value = getSavedGeminiModel();
  }
}

function saveMealApiKey() {
  const keyInput = document.getElementById('meal-gemini-key-input');
  const modelSel = document.getElementById('meal-gemini-model-select');
  const key = (keyInput?.value || '').trim();
  const model = (modelSel?.value || DEFAULT_GEMINI_MODEL).trim();
  try {
    if (key) localStorage.setItem(GEMINI_API_KEY_STORAGE, key);
    else localStorage.removeItem(GEMINI_API_KEY_STORAGE);
    localStorage.setItem(GEMINI_MODEL_STORAGE, model);
  } catch (_) {}
  updateMealApiBadge();
  document.getElementById('meal-api-settings')?.classList.add('hidden');
  showToast(key ? '🔑 Gemini API 키가 이 기기에 안전하게 저장되었습니다.' : 'API 키가 삭제되었습니다.');
}

function clearMealApiKey() {
  try { localStorage.removeItem(GEMINI_API_KEY_STORAGE); } catch (_) {}
  const keyInput = document.getElementById('meal-gemini-key-input');
  if (keyInput) keyInput.value = '';
  updateMealApiBadge();
  showToast('저장된 Gemini API 키를 삭제했습니다.');
}

function updateMealApiBadge() {
  const badge = document.getElementById('meal-api-status-badge');
  if (!badge) return;
  const hasKey = Boolean(getSavedGeminiApiKey());
  badge.textContent = hasKey ? '🔑 AI 연결됨' : '⚙️ API 키 설정';
  badge.className = hasKey
    ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors'
    : 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 transition-colors';
}

function resizeImageToBase64(file, maxSize = 1024, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('이미지 형식을 인식하지 못했습니다.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width >= height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ mimeType: 'image/jpeg', base64, dataUrl });
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

async function handleMealPhotoSelected(input) {
  const file = input?.files?.[0];
  if (!file) return;
  try {
    mealImageDraft = await resizeImageToBase64(file, 1024, 0.82);
    const wrap = document.getElementById('meal-photo-preview-wrap');
    const imgEl = document.getElementById('meal-photo-preview-img');
    if (imgEl) imgEl.src = mealImageDraft.dataUrl;
    if (wrap) wrap.classList.remove('hidden');

    if (getSavedGeminiApiKey()) {
      await analyzeMealPhotoWithAI();
    } else {
      showToast('사진이 첨부되었습니다. AI 자동 분석을 쓰려면 우측 상단 [API 키 설정]을 눌러 주세요.');
    }
  } catch (err) {
    showToast(err?.message || '사진 처리 중 오류가 발생했습니다.', 'error');
  }
}

function clearMealPhotoDraft() {
  mealImageDraft = null;
  const wrap = document.getElementById('meal-photo-preview-wrap');
  const imgEl = document.getElementById('meal-photo-preview-img');
  const fileInput = document.getElementById('meal-photo-input');
  const noteEl = document.getElementById('meal-ai-note');
  if (imgEl) imgEl.src = '';
  if (wrap) wrap.classList.add('hidden');
  if (fileInput) fileInput.value = '';
  if (noteEl) { noteEl.textContent = ''; noteEl.classList.add('hidden'); }
}

function parseJsonFromGeminiText(rawText) {
  if (!rawText) return null;
  const cleaned = String(rawText).replace(/```json\s*/gi, '').replace(/```/g, '').trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) return null;
  return JSON.parse(match[0]);
}

async function analyzeMealPhotoWithAI() {
  if (isAnalyzingMeal) return;
  const apiKey = getSavedGeminiApiKey();
  if (!apiKey) {
    document.getElementById('meal-api-settings')?.classList.remove('hidden');
    showToast('먼저 Google Gemini API 키를 입력해 주세요.', 'error');
    return;
  }
  if (!mealImageDraft?.base64) {
    showToast('먼저 식사 사진을 선택하거나 촬영해 주세요.', 'error');
    return;
  }

  const btn = document.getElementById('meal-analyze-btn');
  const noteEl = document.getElementById('meal-ai-note');
  isAnalyzingMeal = true;
  if (btn) { btn.disabled = true; btn.textContent = '🔍 AI 분석 중...'; }
  if (noteEl) {
    noteEl.textContent = '사진 속 음식과 예상 1인분 기준 영양 성분을 계산하고 있습니다...';
    noteEl.className = 'text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2';
  }

  const model = getSavedGeminiModel();
  const promptText = [
    '이 식사 사진에 보이는 음식의 1인분 기준 추정 영양 성분을 한국어로 분석해 주세요.',
    '반드시 아래 JSON 형식으로만 응답하고 다른 설명은 넣지 마세요:',
    '{"name":"음식명 요약 (예: 닭가슴살 샐러드, 현미밥)","calories":450,"protein":32,"carbs":38,"fat":14,"note":"마운자로 투약자 기준 1줄 팁 (예: 단백질 구성이 좋습니다. 드레싱은 반만 드세요.)"}'
  ].join('\n');

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: promptText },
            { inline_data: { mime_type: mealImageDraft.mimeType, data: mealImageDraft.base64 } }
          ]
        }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!res.ok) {
      let errMsg = `API 요청 실패 (${res.status})`;
      try {
        const errData = await res.json();
        if (errData?.error?.message) errMsg = errData.error.message;
      } catch (_) {}
      throw new Error(errMsg);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = parseJsonFromGeminiText(rawText);
    if (!parsed) throw new Error('AI 응답을 JSON으로 해석하지 못했습니다. 다시 시도해 주세요.');

    const nameEl = document.getElementById('meal-name-input');
    const kcalEl = document.getElementById('meal-kcal-input');
    const proEl = document.getElementById('meal-protein-input');
    const carbEl = document.getElementById('meal-carbs-input');
    const fatEl = document.getElementById('meal-fat-input');

    if (nameEl) nameEl.value = String(parsed.name || '').trim();
    if (kcalEl) kcalEl.value = Math.max(0, Math.round(Number(parsed.calories) || 0));
    if (proEl) proEl.value = Math.max(0, Math.round(Number(parsed.protein) || 0));
    if (carbEl) carbEl.value = Math.max(0, Math.round(Number(parsed.carbs) || 0));
    if (fatEl) fatEl.value = Math.max(0, Math.round(Number(parsed.fat) || 0));

    if (noteEl) {
      const tip = String(parsed.note || '추정 수치를 확인하고 필요하면 직접 수정한 뒤 [식단에 추가]를 눌러 주세요.').trim();
      noteEl.textContent = `✨ AI 예측 완료: ${tip}`;
      noteEl.className = 'text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2';
    }
    showToast('AI 칼로리 예측이 완료되었습니다! 수치를 확인 후 추가해 주세요.');
  } catch (err) {
    if (noteEl) {
      noteEl.textContent = `⚠️ 분석 실패: ${err?.message || 'API 키 또는 네트워크를 확인해 주세요.'}`;
      noteEl.className = 'text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2';
    }
    showToast('AI 식사 분석에 실패했습니다. API 키를 확인해 주세요.', 'error');
  } finally {
    isAnalyzingMeal = false;
    if (btn) { btn.disabled = false; btn.textContent = '✨ AI 칼로리 예측'; }
  }
}

function addMealEntry() {
  const d = state.inspectDate || getTodayStr();
  const type = document.getElementById('meal-type-select')?.value || 'lunch';
  const name = (document.getElementById('meal-name-input')?.value || '').trim();
  const calories = Math.max(0, Math.round(Number(document.getElementById('meal-kcal-input')?.value) || 0));
  const protein = Math.max(0, Math.round(Number(document.getElementById('meal-protein-input')?.value) || 0));
  const carbs = Math.max(0, Math.round(Number(document.getElementById('meal-carbs-input')?.value) || 0));
  const fat = Math.max(0, Math.round(Number(document.getElementById('meal-fat-input')?.value) || 0));
  const syncProtein = Boolean(document.getElementById('meal-sync-protein-chk')?.checked);

  if (!name) {
    showToast('음식 이름을 입력하거나 사진 AI 분석을 먼저 실행해 주세요.', 'error');
    return;
  }

  if (!state.mealLogs || typeof state.mealLogs !== 'object') state.mealLogs = {};
  if (!Array.isArray(state.mealLogs[d])) state.mealLogs[d] = [];

  const entry = {
    id: `meal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type,
    name,
    calories,
    protein,
    carbs,
    fat,
    createdAt: Date.now()
  };

  state.mealLogs[d].push(entry);

  if (syncProtein && protein > 0) {
    const h = getHabitForDate(d);
    state.dailyHabits[d] = { ...h, protein: Math.max(0, Math.min(400, h.protein + protein)) };
  }

  saveAll();

  // 입력 폼 초기화
  ['meal-name-input', 'meal-kcal-input', 'meal-protein-input', 'meal-carbs-input', 'meal-fat-input'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  clearMealPhotoDraft();

  if (typeof renderDailyHabitWidget === 'function') renderDailyHabitWidget();
  renderMealsSection();
  showToast(syncProtein && protein > 0
    ? `🍽️ '${name}' (${calories}kcal) 추가 완료! 단백질 +${protein}g도 반영되었습니다.`
    : `🍽️ '${name}' (${calories}kcal) 식단에 추가되었습니다.`);
}

function deleteMealEntry(mealId) {
  const d = state.inspectDate || getTodayStr();
  if (!Array.isArray(state.mealLogs?.[d])) return;
  const target = state.mealLogs[d].find(m => m.id === mealId);
  state.mealLogs[d] = state.mealLogs[d].filter(m => m.id !== mealId);
  if (state.mealLogs[d].length === 0) delete state.mealLogs[d];
  saveAll();
  renderMealsSection();
  showToast(`'${target?.name || '식사'}' 기록을 삭제했습니다.`);
}

function renderMealsSection() {
  updateMealApiBadge();
  const listEl = document.getElementById('meal-log-list');
  const sumEl = document.getElementById('meal-summary-bar');
  const dateBadge = document.getElementById('meal-date-badge');
  if (!listEl || !sumEl) return;

  const today = getTodayStr();
  const d = state.inspectDate || today;
  if (dateBadge) dateBadge.textContent = d === today ? '오늘 식단' : `${formatShortDate(d)} 식단`;

  const meals = Array.isArray(state.mealLogs?.[d]) ? state.mealLogs[d] : [];
  const totals = meals.reduce((acc, m) => ({
    calories: acc.calories + (Number(m.calories) || 0),
    protein: acc.protein + (Number(m.protein) || 0),
    carbs: acc.carbs + (Number(m.carbs) || 0),
    fat: acc.fat + (Number(m.fat) || 0)
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 });

  sumEl.innerHTML = `
    <div class="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 text-center">
      <div class="text-[10px] font-bold text-slate-500">총 칼로리</div>
      <div class="text-sm font-extrabold text-slate-900">${totals.calories.toLocaleString()} <span class="text-[10px] font-semibold text-slate-400">kcal</span></div>
    </div>
    <div class="rounded-xl bg-emerald-50/70 border border-emerald-200/70 p-2.5 text-center">
      <div class="text-[10px] font-bold text-emerald-700">단백질</div>
      <div class="text-sm font-extrabold text-emerald-800">${totals.protein} <span class="text-[10px] font-semibold text-emerald-600">g</span></div>
    </div>
    <div class="rounded-xl bg-amber-50/70 border border-amber-200/70 p-2.5 text-center">
      <div class="text-[10px] font-bold text-amber-700">탄수화물</div>
      <div class="text-sm font-extrabold text-amber-800">${totals.carbs} <span class="text-[10px] font-semibold text-amber-600">g</span></div>
    </div>
    <div class="rounded-xl bg-rose-50/70 border border-rose-200/70 p-2.5 text-center">
      <div class="text-[10px] font-bold text-rose-700">지방</div>
      <div class="text-sm font-extrabold text-rose-800">${totals.fat} <span class="text-[10px] font-semibold text-rose-600">g</span></div>
    </div>`;

  if (meals.length === 0) {
    listEl.innerHTML = `<div class="text-xs text-slate-400 text-center py-4 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">등록된 식단이 없습니다. 사진을 올려 AI로 칼로리를 예측하거나 직접 입력해 보세요.</div>`;
    return;
  }

  listEl.innerHTML = meals.map(m => {
    const meta = MEAL_TYPES.find(t => t.id === m.type) || MEAL_TYPES[1];
    return `
      <div class="flex items-center justify-between gap-3 rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-xs">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold shrink-0">${meta.emoji} ${meta.label}</span>
            <span class="font-extrabold text-slate-900 truncate">${escapeHtml(m.name)}</span>
          </div>
          <div class="text-[11px] text-slate-500 mt-0.5">
            <strong class="text-slate-800">${(Number(m.calories) || 0).toLocaleString()} kcal</strong> · 단 ${m.protein || 0}g · 탄 ${m.carbs || 0}g · 지 ${m.fat || 0}g
          </div>
        </div>
        <button type="button" onclick="deleteMealEntry('${escapeHtml(m.id)}')" class="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors shrink-0" title="삭제">✕</button>
      </div>`;
  }).join('');
}
