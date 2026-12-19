// =========================================================================
// 마즌자로 · 식사 사진 AI 칼로리 예측 & 식단 기록 모듈 (js/meals.js)
// js/body.js의 공용 Gemini API 키/호출 엔진(getStoredGeminiApiKey, callGeminiAPI)을
// 그대로 재사용하여 식사 사진의 음식명 · 칼로리 · 탄단지를 예측하고 일별 식단에 추가합니다.
// =========================================================================

const MEAL_TYPES = [
  { id: 'breakfast', label: '아침', emoji: '🌅' },
  { id: 'lunch', label: '점심', emoji: '☀️' },
  { id: 'dinner', label: '저녁', emoji: '🌙' },
  { id: 'snack', label: '간식', emoji: '🍎' }
];

let mealImageDraft = null; // { mimeType, base64, dataUrl }
let isAnalyzingMeal = false;
let lastMealAiOpinion = "";
let mealHistoryOpenDates = new Set();

function hasSharedGeminiKey() {
  return typeof getStoredGeminiApiKey === 'function' && Boolean(getStoredGeminiApiKey());
}

function openMealApiSettings() {
  if (typeof openAuthModalWithApiKey === 'function') {
    openAuthModalWithApiKey();
  } else if (typeof openAuthModal === 'function') {
    openAuthModal();
  }
}

function updateMealApiBadge() {
  const badge = document.getElementById('meal-api-status-badge');
  if (!badge) return;
  const hasKey = hasSharedGeminiKey();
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

    if (hasSharedGeminiKey()) {
      await analyzeMealPhotoWithAI();
    } else {
      showToast('사진이 첨부되었습니다. AI 자동 분석을 쓰려면 [API 키 설정]에서 공용 Gemini 키를 등록해 주세요.');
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
  window.CloudSync?.trackEvent?.('meal_ai');
  if (isAnalyzingMeal) return;
  if (!hasSharedGeminiKey()) {
    openMealApiSettings();
    showToast('먼저 계정/설정 팝업에서 공용 Gemini API 키를 등록해 주세요.', 'error');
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

  const promptText = [
    '이 식사 사진에 보이는 음식의 1인분 기준 추정 영양 성분을 한국어로 분석해 주세요.',
    '반드시 아래 JSON 형식으로만 응답하고 다른 설명은 넣지 마세요:',
    '{"name":"음식명 요약 (예: 닭가슴살 샐러드, 현미밥)","calories":450,"protein":32,"carbs":38,"fat":14,"note":"인식한 음식 구성과 영양 균형을 바탕으로 마운자로(터제파타이드) 투약자 관점의 구체적인 AI 의견 2~3문장 (단백질 보충 필요 여부, 기름기/위장 부담 주의, 포만감·혈당 팁 포함)"}'
  ].join('\n');

  try {
    if (typeof callGeminiAPI !== 'function') {
      throw new Error('공용 Gemini AI 모듈을 불러오지 못했습니다.');
    }
    const { text: rawText, modelName } = await callGeminiAPI({
      contents: [{
        parts: [
          { text: promptText },
          { inlineData: { mimeType: mealImageDraft.mimeType, data: mealImageDraft.base64 } }
        ]
      }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json'
      }
    });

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
      lastMealAiOpinion = tip;
      noteEl.innerHTML = `<div class="font-extrabold mb-0.5">✨ AI 칼로리 예측 · 음식 코칭 (${escapeHtml(modelName)})</div><div class="leading-relaxed">${escapeHtml(tip)}</div>`;
      noteEl.className = 'text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2';
    }
    showToast('AI 칼로리 예측이 완료되었습니다! 수치를 확인 후 추가해 주세요.');
  } catch (err) {
    if (err?.code === 'NO_KEY') {
      openMealApiSettings();
    }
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
  window.CloudSync?.trackEvent?.('meal_add');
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
    aiOpinion: lastMealAiOpinion || '',
    createdAt: Date.now()
  };
  lastMealAiOpinion = '';

  state.mealLogs[d].push(entry);

  if (syncProtein && protein > 0) {
    const h = getHabitForDate(d);
    state.dailyHabits[d] = { ...h, protein: Math.max(0, Math.min(400, h.protein + protein)) };
  }

  saveAll();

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

function renderDashboardMealSummary(d, today, meals, totals) {
  const sumEl = document.getElementById('dash-meal-summary-metrics');
  const listEl = document.getElementById('dash-meal-recent-list');
  const dateEl = document.getElementById('dash-meal-date-label');
  if (!sumEl || !listEl) return;

  if (dateEl) dateEl.textContent = d === today ? '오늘' : formatShortDate(d);
  const goals = typeof getRecommendedHabitGoals === 'function' ? getRecommendedHabitGoals(d) : { proteinGoal: 80 };
  const proPct = Math.min(100, Math.round((totals.protein / (goals.proteinGoal || 80)) * 100));

  sumEl.innerHTML = `
    <div class="flex items-baseline justify-between gap-2">
      <div>
        <span class="text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">${totals.calories.toLocaleString()}</span>
        <span class="text-xs font-medium text-slate-400 ml-1">kcal</span>
      </div>
      <div class="flex items-center gap-3 text-[11px] font-semibold tabular-nums text-slate-500">
        <span>단 <strong class="text-slate-900">${totals.protein}g</strong></span>
        <span>탄 <strong class="text-slate-700">${totals.carbs}g</strong></span>
        <span>지 <strong class="text-slate-700">${totals.fat}g</strong></span>
      </div>
    </div>
    <div class="mt-2.5 space-y-1">
      <div class="flex items-center justify-between text-[11px]">
        <span class="text-slate-500 font-medium">단백질 목표 달성</span>
        <span class="font-bold text-slate-800 tabular-nums">${totals.protein} / ${goals.proteinGoal}g (${proPct}%)</span>
      </div>
      <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div class="h-full bg-slate-900 rounded-full transition-all duration-300" style="width:${proPct}%"></div>
      </div>
    </div>`;

  if (meals.length === 0) {
    listEl.innerHTML = `<div class="text-xs text-slate-400 py-3 text-center">오늘 기록된 식단이 없습니다. 사진으로 칼로리를 예측하거나 직접 추가해 보세요.</div>`;
    return;
  }

  listEl.innerHTML = meals.slice(-3).reverse().map(m => {
    const meta = MEAL_TYPES.find(t => t.id === m.type) || MEAL_TYPES[1];
    return `
      <div class="flex items-center justify-between gap-2 py-2 border-t border-slate-100 text-xs">
        <div class="min-w-0 flex items-center gap-2">
          <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold shrink-0">${meta.label}</span>
          <span class="font-semibold text-slate-800 truncate">${escapeHtml(m.name)}</span>
        </div>
        <span class="text-[11px] font-bold text-slate-600 tabular-nums shrink-0">${(Number(m.calories) || 0).toLocaleString()} kcal</span>
      </div>`;
  }).join('');
}

function renderMealsSection() {
  updateMealApiBadge();
  const listEl = document.getElementById('meal-log-list');
  const sumEl = document.getElementById('meal-summary-bar');
  const dateBadge = document.getElementById('meal-date-badge');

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

  // 메인(홈) 요약 카드 & 날짜별 식단 히스토리 동기화
  renderDashboardMealSummary(d, today, meals, totals);
  renderMealHistoryByDate();

  if (!listEl || !sumEl) return;

  sumEl.innerHTML = `
    <div class="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
      <div class="text-[11px] font-medium text-slate-500">총 칼로리</div>
      <div class="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">${totals.calories.toLocaleString()} <span class="text-[11px] font-medium text-slate-400">kcal</span></div>
    </div>
    <div class="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
      <div class="text-[11px] font-medium text-slate-500">단백질</div>
      <div class="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">${totals.protein} <span class="text-[11px] font-medium text-slate-400">g</span></div>
    </div>
    <div class="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
      <div class="text-[11px] font-medium text-slate-500">탄수화물</div>
      <div class="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">${totals.carbs} <span class="text-[11px] font-medium text-slate-400">g</span></div>
    </div>
    <div class="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
      <div class="text-[11px] font-medium text-slate-500">지방</div>
      <div class="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">${totals.fat} <span class="text-[11px] font-medium text-slate-400">g</span></div>
    </div>`;

  if (meals.length === 0) {
    listEl.innerHTML = `<div class="text-xs text-slate-400 text-center py-8 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">등록된 식단이 없습니다. 사진을 올려 AI로 칼로리를 예측하거나 직접 입력해 보세요.</div>`;
    return;
  }

  listEl.innerHTML = meals.map(m => {
    const meta = MEAL_TYPES.find(t => t.id === m.type) || MEAL_TYPES[1];
    return `
      <div class="flex items-center justify-between gap-3 rounded-xl bg-white border border-slate-200/80 px-4 py-3 text-xs hover:border-slate-300 transition-colors">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold shrink-0">${meta.label}</span>
            <span class="font-bold text-slate-900 truncate">${escapeHtml(m.name)}</span>
          </div>
          <div class="text-[11px] text-slate-500 mt-1 tabular-nums">
            <strong class="text-slate-900">${(Number(m.calories) || 0).toLocaleString()} kcal</strong> · 단백질 ${m.protein || 0}g · 탄수화물 ${m.carbs || 0}g · 지방 ${m.fat || 0}g
          </div>
          ${m.aiOpinion ? `<div class="mt-2 rounded-lg bg-indigo-50/70 border border-indigo-100 px-2.5 py-1.5 text-[11px] text-indigo-900 leading-relaxed">🤖 ${escapeHtml(m.aiOpinion)}</div>` : ''}
        </div>
        <button type="button" onclick="deleteMealEntry('${escapeHtml(m.id)}')" class="px-2 py-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-rose-600 transition-colors shrink-0 text-[11px] font-semibold" title="삭제">삭제</button>
      </div>`;
  }).join('');
}

function toggleMealHistoryDate(dateStr) {
  if (mealHistoryOpenDates.has(dateStr)) mealHistoryOpenDates.delete(dateStr);
  else mealHistoryOpenDates.add(dateStr);
  renderMealHistoryByDate();
}

function jumpToMealDate(dateStr) {
  state.inspectDate = dateStr;
  const di = document.getElementById('dash-date-input');
  if (di) di.value = dateStr;
  renderMealsSection();
  if (typeof renderAll === 'function') renderAll();
}

function deleteMealEntryOnDate(dateStr, mealId) {
  if (!Array.isArray(state.mealLogs?.[dateStr])) return;
  const target = state.mealLogs[dateStr].find(m => m.id === mealId);
  state.mealLogs[dateStr] = state.mealLogs[dateStr].filter(m => m.id !== mealId);
  if (state.mealLogs[dateStr].length === 0) delete state.mealLogs[dateStr];
  saveAll();
  renderMealsSection();
  showToast(`'${target?.name || '식사'}' 기록을 삭제했습니다.`);
}

function renderMealHistoryByDate() {
  const wrap = document.getElementById('meal-history-by-date');
  if (!wrap) return;
  const logs = state.mealLogs || {};
  const dates = Object.keys(logs).filter(k => Array.isArray(logs[k]) && logs[k].length > 0).sort((a, b) => b.localeCompare(a));
  if (dates.length === 0) {
    wrap.innerHTML = `<div class="text-xs text-slate-400 text-center py-6 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">아직 저장된 날짜별 식단 기록이 없습니다.</div>`;
    return;
  }
  if (mealHistoryOpenDates.size === 0) mealHistoryOpenDates.add(dates[0]);
  const today = getTodayStr();
  wrap.innerHTML = dates.map(ds => {
    const items = logs[ds] || [];
    const t = items.reduce((acc, m) => ({
      cal: acc.cal + (Number(m.calories) || 0),
      pro: acc.pro + (Number(m.protein) || 0),
      carb: acc.carb + (Number(m.carbs) || 0),
      fat: acc.fat + (Number(m.fat) || 0)
    }), { cal: 0, pro: 0, carb: 0, fat: 0 });
    const isOpen = mealHistoryOpenDates.has(ds);
    const label = ds === today ? `${ds} (오늘)` : ds;
    return `<div class="rounded-xl border border-slate-200/80 bg-white overflow-hidden">
      <button type="button" onclick="toggleMealHistoryDate('${escapeHtml(ds)}')" class="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors">
        <div class="flex items-center gap-2">
          <span class="text-xs font-extrabold text-slate-900">${escapeHtml(label)}</span>
          <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">${items.length}끼</span>
        </div>
        <div class="flex items-center gap-2.5 text-[11px] font-semibold tabular-nums text-slate-600">
          <strong class="text-slate-900">${t.cal.toLocaleString()} kcal</strong>
          <span>단 ${t.pro}g</span>
          <span class="hidden sm:inline">탄 ${t.carb}g · 지 ${t.fat}g</span>
          <span class="text-slate-400 text-[10px]">${isOpen ? '▲' : '▼'}</span>
        </div>
      </button>
      ${isOpen ? `<div class="border-t border-slate-100 px-3 py-2.5 space-y-2 bg-slate-50/50">
        ${items.map(m => {
          const meta = MEAL_TYPES.find(x => x.id === m.type) || MEAL_TYPES[1];
          return `<div class="rounded-lg bg-white border border-slate-200/70 px-3 py-2 text-xs space-y-1">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0 flex items-center gap-1.5">
                <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold shrink-0">${meta.label}</span>
                <span class="font-bold text-slate-900 truncate">${escapeHtml(m.name)}</span>
              </div>
              <button type="button" onclick="deleteMealEntryOnDate('${escapeHtml(ds)}','${escapeHtml(m.id)}')" class="text-[10px] font-bold text-slate-400 hover:text-rose-600 shrink-0">삭제</button>
            </div>
            <div class="text-[11px] text-slate-500 tabular-nums"><strong class="text-slate-800">${(Number(m.calories) || 0).toLocaleString()} kcal</strong> · 단 ${m.protein || 0}g · 탄 ${m.carbs || 0}g · 지 ${m.fat || 0}g</div>
            ${m.aiOpinion ? `<div class="rounded bg-indigo-50/70 border border-indigo-100 px-2 py-1 text-[11px] text-indigo-900 leading-relaxed">🤖 ${escapeHtml(m.aiOpinion)}</div>` : ''}
          </div>`;
        }).join('')}
        <div class="flex justify-end pt-0.5">
          <button type="button" onclick="jumpToMealDate('${escapeHtml(ds)}')" class="text-[11px] font-bold text-indigo-600 hover:underline">이 날짜로 편집 이동 →</button>
        </div>
      </div>` : ''}
    </div>`;
  }).join('');
}

const dailyMealAiCache = {};
async function runDailyMealAiOpinion() {
  window.CloudSync?.trackEvent?.('meal_daily_ai');
  const box = document.getElementById('dash-meal-ai-opinion-box');
  const btn = document.getElementById('btn-dash-meal-ai');
  const d = state.inspectDate || getTodayStr();
  const meals = Array.isArray(state.mealLogs?.[d]) ? state.mealLogs[d] : [];
  if (meals.length === 0) {
    if (box) {
      box.classList.remove('hidden');
      box.textContent = '오늘 기록된 식단이 없습니다. 먼저 식단을 1개 이상 추가한 뒤 AI 의견을 받아보세요.';
    }
    showToast('먼저 식단을 기록해 주세요.', 'error');
    return;
  }
  if (!hasSharedGeminiKey()) {
    openMealApiSettings();
    showToast('계정/설정 팝업에서 공용 Gemini API 키를 먼저 등록해 주세요.', 'error');
    return;
  }
  if (typeof callGeminiAPI !== 'function') {
    showToast('공용 AI 모듈을 불러오지 못했습니다.', 'error');
    return;
  }

  const totals = meals.reduce((acc, m) => ({
    calories: acc.calories + (Number(m.calories) || 0),
    protein: acc.protein + (Number(m.protein) || 0),
    carbs: acc.carbs + (Number(m.carbs) || 0),
    fat: acc.fat + (Number(m.fat) || 0)
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 });

  const conc = (typeof calcConcentrationAt === 'function')
    ? Number(calcConcentrationAt(new Date(d + 'T12:00:00').getTime()) || 0).toFixed(2)
    : null;
  const menuLines = meals.map(m => {
    const meta = MEAL_TYPES.find(t => t.id === m.type) || MEAL_TYPES[1];
    return `- [${meta.label}] ${m.name}: ${m.calories || 0}kcal (단 ${m.protein || 0}g / 탄 ${m.carbs || 0}g / 지 ${m.fat || 0}g)`;
  }).join('\n');

  const prompt = [
    '당신은 마운자로(터제파타이드) 투약자를 돕는 친근한 영양 코치입니다.',
    `날짜: ${d}${conc !== null ? ` (예상 체내 농도 약 ${conc}mg)` : ''}`,
    `합계: 총 ${totals.calories}kcal · 단백질 ${totals.protein}g · 탄수화물 ${totals.carbs}g · 지방 ${totals.fat}g`,
    '오늘 먹은 식단:',
    menuLines,
    '위 식단을 바탕으로 2~3문장으로 간결하고 실용적인 AI 의견을 한국어로 작성해 주세요. (단백질 보충 필요성, 위장 부담·기름기 조절, 다음 끼니나 수분 팁 포함. 의학적 진단/처방 표현은 피하세요.)'
  ].join('\n');

  if (btn) { btn.disabled = true; btn.textContent = '분석 중...'; }
  if (box) {
    box.classList.remove('hidden');
    box.innerHTML = '🤖 오늘 먹은 식단 전체를 분석하고 있습니다...';
  }
  try {
    const { text, modelName } = await callGeminiAPI({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4 }
    });
    const clean = String(text || '').trim();
    dailyMealAiCache[d] = { text: clean, modelName };
    if (box) {
      box.innerHTML = `<div class="font-extrabold text-indigo-800 mb-1">✨ 오늘의 식단 AI 의견 (${escapeHtml(modelName)})</div><div class="whitespace-pre-line">${escapeHtml(clean)}</div>`;
    }
  } catch (err) {
    if (box) box.textContent = `⚠️ AI 분석 실패: ${err?.message || 'API 키 또는 네트워크를 확인해 주세요.'}`;
    showToast('오늘 식단 AI 분석에 실패했습니다.', 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '✨ AI 의견'; }
  }
}
window.runDailyMealAiOpinion = runDailyMealAiOpinion;
