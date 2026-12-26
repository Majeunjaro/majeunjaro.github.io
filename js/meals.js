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
let lastMealAiItems = [];
let mealHistoryOpenDates = new Set();
let mealHistoryInitialized = false;

function hasSharedGeminiKey() {
  if (typeof canUseGeminiAi === 'function') return canUseGeminiAi();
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
  const hasOwnKey = typeof getStoredGeminiApiKey === 'function' && Boolean(getStoredGeminiApiKey());
  const hasFreeLogin = !hasOwnKey && Boolean(window.CloudSync?.isSignedInForAi?.());
  if (hasOwnKey) {
    badge.textContent = '🔑 AI 연결됨';
    badge.className = 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors';
  } else if (hasFreeLogin) {
    const q = typeof getFreeAiQuotaState === 'function' ? getFreeAiQuotaState() : { remaining: 10, limit: 10 };
    badge.textContent = `✨ 무료 AI (${q.remaining}/${q.limit}회)`;
    badge.className = 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition-colors';
  } else {
    badge.textContent = '⚙️ 로그인·API 설정';
    badge.className = 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 transition-colors';
  }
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

async function handleNutritionLabelPhotoSelected(input) {
  const file = input?.files?.[0];
  if (input) input.value = '';
  if (!file) return;

  if (!hasSharedGeminiKey()) {
    openCustomFoodModal('');
    showToast('로그인(무료 AI) 또는 API 키 등록 전에는 직접 입력으로 등록할 수 있어요.');
    return;
  }

  const labelEl = document.getElementById('nutrition-label-btn-text');
  const origText = labelEl ? labelEl.textContent : '';
  if (labelEl) labelEl.textContent = '🔍 영양표 읽는 중...';
  showToast('영양성분표 숫자를 읽고 있어요... (무료 AI 횟수 미차감)');

  try {
    const imgDraft = await resizeImageToBase64(file, 1024, 0.86);
    const prompt = [
      '이 사진은 제품 뒷면의 "영양정보 / 영양성분표" 라벨입니다. 추정하지 말고 표에 인쇄된 숫자를 정확히 읽어 JSON으로만 응답하세요.',
      '- "총 내용량당" 수치가 있으면 반드시 총 내용량당 기준을 우선 사용하세요.',
      '- "100g당" 또는 "100ml당" 수치만 있으면 표에 적힌 총 내용량(g/ml)에 맞춰 비례 환산하세요.',
      '- 제품명이 사진에 실제로 보이면 name에 그대로 적고, 안 보이면 빈 문자열 ""로 두세요.',
      '반드시 아래 JSON 형식만 반환하고 다른 설명이나 마크다운은 넣지 마세요:',
      '{"name":"","grams":240,"kcal":145,"carbs":13,"protein":21,"fat":4.6}'
    ].join('\n');

    const { text: rawText } = await callGeminiAPI(
      {
        contents: [{
          parts: [
            { text: prompt },
            { inlineData: { mimeType: imgDraft.mimeType, data: imgDraft.base64 } }
          ]
        }],
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
      },
      { purpose: 'nutrition_label' }
    );

    const parsed = parseJsonFromGeminiText(rawText);
    if (!parsed) throw new Error('영양성분표 JSON을 해석하지 못했습니다.');

    const rawName = String(parsed.name || '').trim();
    const isGeneric = !rawName || /^(영양정보|영양성분표|영양정보\s*제품|영양성분표\s*제품|제품|식품)$/i.test(rawName);
    const cleanName = isGeneric ? '' : rawName;

    openCustomFoodModal(cleanName);
    const gramsEl = document.getElementById('cf-grams-input');
    const kcalEl = document.getElementById('cf-kcal-input');
    const proEl = document.getElementById('cf-protein-input');
    const carbEl = document.getElementById('cf-carbs-input');
    const fatEl = document.getElementById('cf-fat-input');
    if (gramsEl) gramsEl.value = Math.max(1, Math.round(Number(parsed.grams) || 100));
    if (kcalEl) kcalEl.value = Math.max(0, Math.round(Number(parsed.kcal) || 0));
    if (proEl) proEl.value = Math.max(0, Number((Number(parsed.protein) || 0).toFixed(1)));
    if (carbEl) carbEl.value = Math.max(0, Number((Number(parsed.carbs) || 0).toFixed(1)));
    if (fatEl) fatEl.value = Math.max(0, Number((Number(parsed.fat) || 0).toFixed(1)));

    showToast(
      cleanName
        ? '영양표 인식 완료! 제품명과 수치를 확인하고 저장하세요. (AI 횟수 미차감)'
        : '영양표 인식 완료! 제품명을 입력하고 수치를 확인해 저장하세요. (AI 횟수 미차감)'
    );
  } catch (err) {
    openCustomFoodModal('');
    showToast(`영양표 자동 인식 실패: ${err?.message || '직접 입력해 주세요.'}`, 'error');
  } finally {
    if (labelEl) labelEl.textContent = origText || '🏷️ 식품 영양성분 촬영/등록';
  }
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

    const bdCard = document.getElementById('meal-ai-breakdown-card');
    const actionRow = document.getElementById('meal-ai-action-row');
    const calcBtn = document.getElementById('meal-photo-calc-btn');
    if (bdCard) bdCard.classList.add('hidden');
    if (actionRow) actionRow.classList.add('hidden');
    if (calcBtn) calcBtn.textContent = '✨ 계산하기';
    if (hasSharedGeminiKey()) {
      showToast('사진이 첨부되었습니다. 추가 메모를 적거나 [계산하기]를 눌러 주세요.');
    } else {
      showToast('사진이 첨부되었습니다. 구글·카카오 로그인(하루 무료) 또는 개인 API 키 등록 후 AI 분석을 쓸 수 있어요.');
    }
  } catch (err) {
    showToast(err?.message || '사진 처리 중 오류가 발생했습니다.', 'error');
  }
}

function clearMealPhotoDraft() {
  lastMealAiItems = [];
  lastMealAiOpinion = '';
  mealImageDraft = null;
  const wrap = document.getElementById('meal-photo-preview-wrap');
  const imgEl = document.getElementById('meal-photo-preview-img');
  const fileInput = document.getElementById('meal-photo-input');
  const noteEl = document.getElementById('meal-ai-note');
  const descEl = document.getElementById('meal-photo-desc-input');
  const bdCard = document.getElementById('meal-ai-breakdown-card');
  const bdList = document.getElementById('meal-ai-breakdown-list');
  if (imgEl) imgEl.src = '';
  if (wrap) wrap.classList.add('hidden');
  if (fileInput) fileInput.value = '';
  if (descEl) descEl.value = '';
  if (bdList) bdList.innerHTML = '';
  if (bdCard) bdCard.classList.add('hidden');
  if (noteEl) { noteEl.textContent = ''; noteEl.classList.add('hidden'); }
}

function parseJsonFromGeminiText(rawText) {
  if (!rawText) return null;
  const cleaned = String(rawText).replace(/```json\s*/gi, '').replace(/```/g, '').trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) return null;
  return JSON.parse(match[0]);
}

function saveScannedAiLabelToDb() {
  const s = window.__lastScannedAiMeal;
  if (!s) {
    showToast('먼저 사진을 AI로 인식해 주세요.', 'error');
    return;
  }
  const inputName = String(document.getElementById('meal-ai-label-name-input')?.value || '').trim();
  const name = inputName || s.name || '';
  if (!name) {
    showToast('제품명을 입력한 뒤 저장해 주세요.', 'error');
    document.getElementById('meal-ai-label-name-input')?.focus();
    return;
  }
  const item = {
    name,
    grams: s.grams || 100,
    kcal: Math.max(0, Math.round(Number(s.kcal) || 0)),
    protein: Math.max(0, Number((Number(s.protein) || 0).toFixed(1))),
    carbs: Math.max(0, Number((Number(s.carbs) || 0).toFixed(1))),
    fat: Math.max(0, Number((Number(s.fat) || 0).toFixed(1))),
    keywords: `${name} 영양표`,
    source: 'label'
  };
  const nameEl = document.getElementById('meal-name-input');
  if (nameEl) nameEl.value = name;
  if (typeof getFavoriteFoods === 'function') {
    const favs = getFavoriteFoods();
    const key = normalizeFoodKey(name);
    const idx = favs.findIndex(x => normalizeFoodKey(x?.name) === key);
    if (idx >= 0) favs[idx] = item;
    else favs.unshift(item);
    if (favs.length > 50) favs.length = 50;
    if (typeof saveState === 'function') saveState();
    if (typeof renderFavoriteFoodsBar === 'function') renderFavoriteFoodsBar();
  }
  if (typeof saveFoodAiCacheItem === 'function') saveFoodAiCacheItem(item);
  if (typeof saveSharedFoodSafe === 'function') saveSharedFoodSafe(item);
  showToast(`⭐ '${name}'을(를) 즐겨찾기와 공유 DB에 저장했어요!`);
}

function addScannedAiResultToMeal() {
  if (typeof foodBasketItems === 'undefined' || !Array.isArray(foodBasketItems)) return;
  const s = window.__lastScannedAiMeal;
  if (s?.isNutritionLabel) {
    const lblName = String(document.getElementById('meal-ai-label-name-input')?.value || '').trim();
    const name = lblName || s.name || String(document.getElementById('meal-name-input')?.value || '').trim();
    if (!name) {
      showToast('제품명을 입력해 주세요.', 'error');
      document.getElementById('meal-ai-label-name-input')?.focus();
      return;
    }
    foodBasketItems.push({
      name: `${name} (${s.grams || 100}g)`,
      kcal: Math.max(0, Math.round(Number(s.kcal) || 0)),
      protein: Math.max(0, Number((Number(s.protein) || 0).toFixed(1))),
      carbs: Math.max(0, Number((Number(s.carbs) || 0).toFixed(1))),
      fat: Math.max(0, Number((Number(s.fat) || 0).toFixed(1)))
    });
  } else if (Array.isArray(lastMealAiItems) && lastMealAiItems.length > 0) {
    lastMealAiItems.forEach(it => {
      const label = it.portion ? `${it.name} (${it.portion})` : it.name;
      foodBasketItems.push({
        name: label,
        kcal: Math.max(0, Math.round(Number(it.calories) || 0)),
        protein: Math.max(0, Number((Number(it.protein) || 0).toFixed(1))),
        carbs: Math.max(0, Number((Number(it.carbs) || 0).toFixed(1))),
        fat: Math.max(0, Number((Number(it.fat) || 0).toFixed(1)))
      });
    });
  } else if (s) {
    foodBasketItems.push({
      name: s.name || '식사 사진 분석',
      kcal: Math.max(0, Math.round(Number(s.kcal) || 0)),
      protein: Math.max(0, Number((Number(s.protein) || 0).toFixed(1))),
      carbs: Math.max(0, Number((Number(s.carbs) || 0).toFixed(1))),
      fat: Math.max(0, Number((Number(s.fat) || 0).toFixed(1)))
    });
  } else {
    showToast('먼저 사진을 AI로 분석해 주세요.', 'error');
    return;
  }
  if (typeof renderFoodBasket === 'function') renderFoodBasket();
  document.getElementById('food-basket-box')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  showToast('아래 담은 메뉴에 넣었어요! 품목·날짜·끼니 확인 후 [+ 식단에 추가]를 눌러 주세요.');
}

async function analyzeMealPhotoWithAI() {
  window.CloudSync?.trackEvent?.('meal_ai');
  if (isAnalyzingMeal) return;
  if (!hasSharedGeminiKey()) {
    openMealApiSettings();
    showToast('구글·카카오 로그인(하루 무료) 또는 개인 Gemini API 키 등록 후 이용해 주세요.', 'error');
    return;
  }
  if (!mealImageDraft?.base64) {
    showToast('먼저 식사 사진을 선택하거나 촬영해 주세요.', 'error');
    return;
  }

  const btn = document.getElementById('meal-analyze-btn');
  const noteEl = document.getElementById('meal-ai-note');
  const descEl = document.getElementById('meal-photo-desc-input');
  const bdCard = document.getElementById('meal-ai-breakdown-card');
  const bdTitle = document.getElementById('meal-ai-breakdown-title');
  const bdModel = document.getElementById('meal-ai-breakdown-model');
  const bdList = document.getElementById('meal-ai-breakdown-list');
  const userDesc = String(descEl?.value || '').trim();
  isAnalyzingMeal = true;
  if (btn) { btn.disabled = true; btn.textContent = '🔍 AI 분석 중...'; }
  if (bdCard) bdCard.classList.remove('hidden');
  if (bdTitle) bdTitle.textContent = '분석 내역 (계산 중...)';
  if (bdList) bdList.innerHTML = '<div class="text-[11px] font-semibold text-indigo-700">사진 속 음식과 품목별 칼로리·탄단지를 계산하고 있습니다...</div>';
  if (noteEl) { noteEl.textContent = ''; noteEl.classList.add('hidden'); }

  const promptLines = [
    '이 사진을 분석해 한국어 JSON으로 응답해 주세요.',
    '1) 만약 제품 뒷면 "영양정보 / 영양성분표" 라벨 사진이면 추정하지 말고 표에 인쇄된 숫자를 그대로 읽어오세요.',
    '   - "총 내용량당" 수치가 있으면 반드시 총 내용량당 기준을 우선 사용하세요.',
    '   - "100g당" 또는 "100ml당" 수치만 있으면 표에 적힌 총 내용량(g/ml)에 맞춰 비례 환산하세요.',
    '   - 제품명이 사진에 보이면 name에 그대로 적고, 안 보이면 "영양정보 제품" 같은 임의 이름 대신 빈 문자열 ""로 두세요. isNutritionLabel은 true, servingGrams에 총 내용량 숫자(예: 240)를 넣으세요.',
    '2) 일반 식사 사진이면 보이는 음식을 품목별로 나누어 추정 영양 성분을 계산하고 isNutritionLabel을 false로 설정하세요.',
  ];
  if (userDesc) {
    promptLines.push(`사용자가 직접 작성한 설명(최우선 반영): "${userDesc}"`);
    promptLines.push('위 설명에 "면 빼고", "밥 반 공기", "소스 제외", "절반만 먹음" 등 조건이 있으면 반드시 사진보다 설명을 우선 반영해 계산하세요.');
  }
  promptLines.push('반드시 아래 JSON 형식으로만 응답하고 다른 설명은 넣지 마세요:');
  promptLines.push('{"isNutritionLabel":false,"servingGrams":250,"name":"음식명 또는 제품명","portionLevel":"적음|보통|많음 중 하나","calories":647,"carbs":101,"protein":27,"fat":15,"items":[{"name":"쌀밥","portion":"1공기(210g)","calories":301,"carbs":68,"protein":5,"fat":1}],"note":"마운자로(터제파타이드) 투약자 관점의 간결하고 현실적인 영양 코멘트 1~2문장"}');
  const promptText = promptLines.join('\n');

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

    const pLevel = ['적음', '보통', '많음'].includes(parsed.portionLevel) ? parsed.portionLevel : '보통';
    const items = Array.isArray(parsed.items) ? parsed.items : [];
    lastMealAiItems = items.map(it => ({
      name: String(it.name || '음식').trim(),
      portion: it.portion ? String(it.portion).trim() : '',
      calories: Math.max(0, Math.round(Number(it.calories) || 0)),
      carbs: Math.max(0, Math.round(Number(it.carbs) || 0)),
      protein: Math.max(0, Math.round(Number(it.protein) || 0)),
      fat: Math.max(0, Math.round(Number(it.fat) || 0))
    }));
    if (bdCard) bdCard.classList.remove('hidden');
    const isLabel = parsed.isNutritionLabel === true;
    const rawLabelName = String(parsed.name || '').trim();
    const isGenericLabel = !rawLabelName || /^(영양정보|영양성분표|영양정보\s*제품|영양성분표\s*제품|제품|식품)$/i.test(rawLabelName);
    window.__lastScannedAiMeal = {
      isNutritionLabel: isLabel,
      name: isLabel && isGenericLabel ? '' : rawLabelName,
      grams: Math.max(1, Math.round(Number(parsed.servingGrams) || 100)),
      kcal: Math.max(0, Math.round(Number(parsed.calories) || 0)),
      protein: Math.max(0, Number((Number(parsed.protein) || 0).toFixed(1))),
      carbs: Math.max(0, Number((Number(parsed.carbs) || 0).toFixed(1))),
      fat: Math.max(0, Number((Number(parsed.fat) || 0).toFixed(1)))
    };
    const actionRow = document.getElementById('meal-ai-action-row');
    const lblNameWrap = document.getElementById('meal-ai-label-name-wrap');
    const lblNameInput = document.getElementById('meal-ai-label-name-input');
    const saveDbBtn = document.getElementById('meal-ai-save-db-btn');
    if (actionRow) actionRow.classList.remove('hidden');
    if (lblNameWrap) lblNameWrap.classList.toggle('hidden', !isLabel);
    if (saveDbBtn) saveDbBtn.classList.toggle('hidden', !isLabel);
    if (lblNameInput) lblNameInput.value = isLabel && !isGenericLabel ? rawLabelName : '';
    if (bdTitle) bdTitle.textContent = isLabel ? '영양성분표 인식 결과 (제품명 확인 후 저장·추가)' : `분석 내역 (${pLevel})`;
    if (bdModel) bdModel.textContent = modelName ? `AI · ${modelName}` : '';
    if (bdList) {
      if (items.length > 0) {
        bdList.innerHTML = items.map(it => {
          const iName = escapeHtml(String(it.name || '음식'));
          const iPortion = it.portion ? ` <span class="text-slate-500 font-normal">(${escapeHtml(String(it.portion))})</span>` : '';
          const iKcal = Math.max(0, Math.round(Number(it.calories) || 0));
          const iC = Math.max(0, Math.round(Number(it.carbs) || 0));
          const iP = Math.max(0, Math.round(Number(it.protein) || 0));
          const iF = Math.max(0, Math.round(Number(it.fat) || 0));
          return `<div class="flex items-baseline justify-between gap-2 leading-snug"><span class="text-slate-800 font-semibold min-w-0 truncate">${iName}${iPortion}</span><span class="font-extrabold text-slate-900 whitespace-nowrap shrink-0">${iKcal}kcal · <span class="font-semibold text-slate-600">탄${iC} 단${iP} 지${iF}</span></span></div>`;
        }).join('');
      } else {
        bdList.innerHTML = `<div class="flex items-baseline justify-between gap-2"><span class="text-slate-800 font-semibold">${escapeHtml(String(parsed.name || '식사'))}</span><span class="font-extrabold text-slate-900 whitespace-nowrap">${Math.max(0, Math.round(Number(parsed.calories) || 0))}kcal · 탄${Math.max(0, Math.round(Number(parsed.carbs) || 0))} 단${Math.max(0, Math.round(Number(parsed.protein) || 0))} 지${Math.max(0, Math.round(Number(parsed.fat) || 0))}</span></div>`;
      }
    }
    if (noteEl) {
      const tip = String(parsed.note || '추정 수치를 확인하고 필요하면 직접 수정한 뒤 [식단에 추가]를 눌러 주세요.').trim();
      lastMealAiOpinion = tip;
      noteEl.textContent = tip;
      noteEl.className = 'pt-2 border-t border-slate-200 text-xs text-slate-600 leading-relaxed';
    }
    const calcBtn = document.getElementById('meal-photo-calc-btn');
    if (calcBtn) calcBtn.textContent = '✨ 다시 계산';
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
    if (btn && typeof ensureAiButtonPill === 'function') ensureAiButtonPill(btn, '✨ AI 칼로리 예측', true); else if (btn) { btn.disabled = false; btn.textContent = '✨ AI 칼로리 예측'; }
  }
}

function onMealEntryDateChange(val) {
  if (!val) return;
  state.inspectDate = val;
  const di = document.getElementById('dash-date-input');
  if (di) di.value = val;
  renderMealsSection();
}

function addMealEntry() {
  if (typeof foodBasketItems !== 'undefined' && Array.isArray(foodBasketItems) && foodBasketItems.length > 0) {
    commitFoodBasketToMeals();
    return;
  }
  window.CloudSync?.trackEvent?.('meal_add');
  const dateInputVal = document.getElementById('meal-entry-date')?.value;
  const d = dateInputVal || state.inspectDate || getTodayStr();
  if (dateInputVal && state.inspectDate !== dateInputVal) state.inspectDate = dateInputVal;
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
  if (lastMealAiItems.length > 0) entry.items = lastMealAiItems.slice();
  lastMealAiOpinion = '';
  lastMealAiItems = [];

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
  if (typeof renderFavoriteFoodsBar === 'function') renderFavoriteFoodsBar();
  updateMealApiBadge();
  const listEl = document.getElementById('meal-log-list');
  const sumEl = document.getElementById('meal-summary-bar');
  const dateBadge = document.getElementById('meal-date-badge');

  const today = getTodayStr();
  const d = state.inspectDate || today;
  if (dateBadge) dateBadge.textContent = d === today ? '오늘 식단' : `${formatShortDate(d)} 식단`;
  const entryDateEl = document.getElementById('meal-entry-date');
  if (entryDateEl && entryDateEl.value !== d) entryDateEl.value = d;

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

  // 키·몸무게·성별·BMR 기반 일일 권장량 자동 계산
  const nutGoals = (() => {
    const hGoals = typeof getRecommendedHabitGoals === 'function' ? getRecommendedHabitGoals(d) : { refWeight: null, proteinGoal: 80 };
    const sortedB = typeof getSortedBodyLogs === 'function' ? getSortedBodyLogs() : [];
    const latestB = sortedB.length > 0 ? sortedB[sortedB.length - 1] : null;
    const w = Number(hGoals.refWeight || latestB?.weight || 70);
    const h = Number(state?.profile?.height || 170);
    const isFemale = state?.profile?.gender === 'female';
    const bmrLog = Number(latestB?.bmr || 0);
    const bmrEst = (bmrLog >= 800 && bmrLog <= 3500)
      ? bmrLog
      : Math.round(10 * w + 6.25 * h - 5 * 35 + (isFemale ? -161 : 5));
    const minCal = isFemale ? 1200 : 1500;
    const kcalGoal = Math.max(minCal, Math.round((bmrEst * 1.3 - 500) / 10) * 10);
    const proteinGoal = Math.max(50, Math.round(Number(hGoals.proteinGoal || w * 1.2)));
    const fatGoal = Math.max(30, Math.round((kcalGoal * 0.25) / 9));
    const carbGoal = Math.max(50, Math.round((kcalGoal - proteinGoal * 4 - fatGoal * 9) / 4));
    return { kcal: kcalGoal, protein: proteinGoal, carbs: carbGoal, fat: fatGoal };
  })();

  const makeGaugeCard = (label, val, goal, unit, fillCls, overFillCls, pctCls, allowOverGood = false) => {
    const pctRaw = goal > 0 ? Math.round((val / goal) * 100) : 0;
    const fillH = Math.max(0, Math.min(100, pctRaw));
    const isOver = pctRaw > 100 && !allowOverGood;
    const bgCls = isOver ? overFillCls : fillCls;
    const displayVal = unit === 'kcal' ? Math.round(val).toLocaleString() : Number(val.toFixed(1));
    const displayGoal = unit === 'kcal' ? Math.round(goal).toLocaleString() : goal;
    return `
      <div class="relative overflow-hidden rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 sm:p-3">
        <div class="absolute inset-x-0 bottom-0 transition-all duration-500 ease-out pointer-events-none ${bgCls}" style="height:${fillH}%;"></div>
        <div class="relative z-10">
          <div class="flex items-center justify-between gap-1">
            <span class="text-[11px] font-bold text-slate-600 whitespace-nowrap">${label}</span>
            <span class="text-[10px] font-extrabold tabular-nums whitespace-nowrap ${isOver ? 'text-rose-600' : pctCls}">${pctRaw}%</span>
          </div>
          <div class="text-base sm:text-lg font-extrabold text-slate-900 tabular-nums mt-0.5 leading-tight whitespace-nowrap">${displayVal} <span class="text-[10px] font-medium text-slate-500 whitespace-nowrap">${unit}</span></div>
          <div class="text-[10px] font-semibold text-slate-500 tabular-nums mt-0.5 whitespace-nowrap">/ ${displayGoal}${unit}</div>
        </div>
      </div>`;
  };

  sumEl.innerHTML = [
    makeGaugeCard('총 칼로리', totals.calories, nutGoals.kcal, 'kcal', 'bg-sky-200/55', 'bg-rose-200/60', 'text-sky-700', false),
    makeGaugeCard('단백질', totals.protein, nutGoals.protein, 'g', 'bg-emerald-200/60', 'bg-emerald-200/60', 'text-emerald-700', true),
    makeGaugeCard('탄수화물', totals.carbs, nutGoals.carbs, 'g', 'bg-amber-200/55', 'bg-rose-200/60', 'text-amber-700', false),
    makeGaugeCard('지방', totals.fat, nutGoals.fat, 'g', 'bg-violet-200/55', 'bg-rose-200/60', 'text-violet-700', false)
  ].join('');

  if (meals.length === 0) {
    listEl.innerHTML = `<div class="text-xs text-slate-400 text-center py-8 px-4 bg-slate-50/70 rounded-xl border border-dashed border-slate-200 leading-relaxed">등록된 식단이 없습니다. 사진을 올려 AI로 칼로리를 예측하거나 직접 입력해 보세요.</div>`;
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
          ${Array.isArray(m.items) && m.items.length > 0 ? `
            <details class="mt-2 rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1.5">
              <summary class="cursor-pointer text-[11px] font-bold text-slate-600 select-none">분석 내역 (${m.items.length}개 품목) 보기</summary>
              <div class="mt-1.5 pt-1.5 border-t border-slate-200/70 space-y-1 text-[11px]">
                ${m.items.map(it => {
                  const pTxt = it.portion ? ` <span class="text-slate-400 font-normal">(${escapeHtml(it.portion)})</span>` : '';
                  return `<div class="flex items-baseline justify-between gap-2 leading-snug"><span class="text-slate-800 font-semibold min-w-0 truncate">${escapeHtml(it.name || '음식')}${pTxt}</span><span class="font-bold text-slate-900 whitespace-nowrap shrink-0 tabular-nums">${Number(it.calories) || 0}kcal · <span class="font-normal text-slate-500">탄${Number(it.carbs) || 0} 단${Number(it.protein) || 0} 지${Number(it.fat) || 0}</span></span></div>`;
                }).join('')}
              </div>
            </details>` : ''}
          ${m.aiOpinion ? `<div class="mt-2 rounded-lg bg-indigo-50/70 border border-indigo-100 px-2.5 py-1.5 text-[11px] text-indigo-900 leading-relaxed">🤖 ${escapeHtml(m.aiOpinion)}</div>` : ''}
        </div>
        <button type="button" onclick="deleteMealEntry('${escapeHtml(m.id)}')" class="mj-btn-delete" title="삭제">삭제</button>
      </div>`;
  }).join('');
}

function toggleMealHistoryDate(dateStr) {
  mealHistoryInitialized = true;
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
  if (!mealHistoryInitialized && mealHistoryOpenDates.size === 0) {
    mealHistoryOpenDates.add(dates[0]);
    mealHistoryInitialized = true;
  }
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
          <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">${(() => {
            const distinctTypes = new Set(items.map(m => m.type || 'lunch'));
            const mealCnt = distinctTypes.size || 1;
            return items.length > mealCnt ? `${mealCnt}끼 · ${items.length}건` : `${mealCnt}끼`;
          })()}</span>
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
              <button type="button" onclick="deleteMealEntryOnDate('${escapeHtml(ds)}','${escapeHtml(m.id)}')" class="mj-btn-delete">삭제</button>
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
    showToast('구글·카카오 로그인(하루 무료) 또는 개인 Gemini API 키 등록 후 이용해 주세요.', 'error');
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
    if (btn && typeof ensureAiButtonPill === 'function') ensureAiButtonPill(btn, '✨ AI 의견', false); else if (btn) { btn.disabled = false; btn.textContent = '✨ AI 의견'; }
  }
}
window.runDailyMealAiOpinion = runDailyMealAiOpinion;

// =========================================================================
// 삼성 헬스 스타일 음식 검색 (내장 DB ~100종 + AI 자동 검색 + 기기 캐시)
// =========================================================================
const FOOD_AI_CACHE_KEY = 'mj_food_ai_cache_v1';

// [음식명, 기준중량(g), kcal, 단백질(g), 탄수화물(g), 지방(g), 키워드]
const BUILTIN_FOOD_DB = [
  // 밥 · 면 · 곡류
  ['공기밥 (백미)', 210, 310, 5.5, 68.5, 0.7, '쌀밥 흰밥 밥'],
  ['현미밥', 210, 300, 6.2, 65.0, 1.5, '잡곡밥'],
  ['흑미밥 / 잡곡밥', 210, 305, 6.5, 66.0, 1.3, '혼합곡'],
  ['닭가슴살 볶음밥', 250, 360, 22.0, 52.0, 6.5, '다이어트'],
  ['김치볶음밥', 300, 510, 14.0, 72.0, 18.0, '김볶'],
  ['비빔밥 (돌솥 제외)', 350, 530, 18.0, 82.0, 14.0, '야채비빔밥'],
  ['참치김밥', 250, 460, 18.0, 62.0, 15.0, '김밥'],
  ['야채김밥', 220, 350, 9.0, 60.0, 8.0, '김밥'],
  ['소고기김밥', 250, 440, 16.0, 60.0, 14.0, '김밥'],
  ['삼각김밥 (참치마요)', 110, 210, 5.5, 31.0, 7.0, '편의점'],
  ['오트밀 (건조 기준)', 40, 150, 5.2, 27.0, 2.8, '귀리 오트'],
  ['군고구마 / 찐고구마', 150, 195, 2.5, 45.0, 0.4, '고구마'],
  ['찐감자', 150, 115, 3.0, 25.0, 0.2, '감자'],
  ['옥수수 (삶은 것)', 150, 160, 4.5, 33.0, 1.5, '찰옥수수'],
  ['식빵 (통밀)', 35, 90, 4.0, 16.0, 1.2, '빵'],
  ['식빵 (일반)', 35, 100, 3.2, 18.5, 1.5, '빵'],
  ['베이글 (플레인)', 100, 260, 9.5, 51.0, 1.5, '빵'],
  ['크루아상', 60, 240, 5.0, 26.0, 13.0, '빵'],
  ['신라면 / 봉지라면', 120, 500, 10.0, 79.0, 16.0, '라면'],
  ['컵라면 (소컵)', 65, 290, 6.0, 43.0, 11.0, '라면'],
  ['물냉면', 500, 520, 16.0, 98.0, 6.0, '냉면'],
  ['비빔냉면', 450, 560, 15.0, 106.0, 7.5, '냉면'],
  ['잔치국수', 450, 430, 14.0, 82.0, 4.5, '국수'],
  ['칼국수', 500, 470, 14.0, 89.0, 5.5, '국수'],
  ['짜장면', 500, 780, 22.0, 128.0, 20.0, '자장면 중식'],
  ['짬뽕', 550, 680, 26.0, 95.0, 20.0, '중식'],
  ['토마토 파스타', 350, 490, 18.0, 78.0, 12.0, '스파게티'],
  ['크림 파스타', 350, 720, 22.0, 76.0, 36.0, '까르보나라'],
  ['쌀국수 (소고기)', 500, 410, 22.0, 68.0, 5.5, '포'],
  ['우동', 450, 390, 11.0, 78.0, 3.0, '일식'],
  ['초밥 (모듬 10피스)', 280, 490, 24.0, 76.0, 9.0, '스시'],
  ['떡볶이 (1인분)', 250, 420, 8.0, 86.0, 5.0, '분식'],
  ['순대 (1인분)', 200, 360, 14.0, 46.0, 13.0, '분식'],

  // 단백질 · 육류 · 해산물
  ['닭가슴살 (훈제/삶은)', 100, 110, 23.0, 1.0, 1.5, '닭'],
  ['닭가슴살 소시지', 100, 135, 20.0, 4.0, 4.0, '닭가슴살'],
  ['닭가슴살 스테이크', 100, 145, 21.0, 6.0, 4.0, '닭가슴살'],
  ['닭다리살 (구운 것)', 100, 210, 24.0, 0.0, 12.0, '닭'],
  ['삶은 계란 (1개)', 50, 75, 6.5, 0.5, 5.0, '달걀 계란'],
  ['계란 프라이 (1개)', 55, 105, 6.5, 0.5, 8.5, '달걀 계란'],
  ['감동란 / 반숙란 (1개)', 50, 70, 6.3, 0.6, 4.8, '편의점 계란'],
  ['구운 소고기 (등심)', 150, 360, 32.0, 0.0, 25.0, '스테이크 소고기'],
  ['소고기 우둔/홍두깨 (구운)', 150, 210, 38.0, 0.0, 6.0, '다이어트 소고기'],
  ['삼겹살 (구운 것)', 150, 495, 27.0, 0.0, 42.0, '돼지고기'],
  ['돼지고기 목살 (구운 것)', 150, 355, 33.0, 0.0, 24.0, '돼지고기'],
  ['돼지고기 앞다리/안심', 150, 230, 35.0, 0.0, 9.0, '다이어트 돼지고기'],
  ['제육볶음', 200, 440, 25.0, 28.0, 25.0, '돼지'],
  ['소불고기', 200, 360, 27.0, 24.0, 17.0, '불고기'],
  ['오리고기 (훈제)', 150, 390, 26.0, 3.0, 30.0, '오리훈제'],
  ['연어 (구이/회)', 100, 200, 21.0, 0.0, 12.5, '생선'],
  ['고등어구이', 120, 250, 23.0, 0.0, 17.5, '생선'],
  ['참치캔 (살코기)', 100, 105, 22.0, 0.5, 1.5, '동원 사조'],
  ['참치캔 (라이트/기름 뺌)', 100, 125, 21.0, 0.5, 4.0, '참치'],
  ['새우 (삶은/구운)', 100, 95, 20.0, 0.5, 1.0, '해산물'],
  ['오징어 (삶은 것)', 100, 90, 17.0, 2.0, 1.3, '해산물'],
  ['두부 (부침/생두부)', 150, 125, 12.5, 4.5, 6.5, '두부'],
  ['순두부 (생)', 200, 95, 9.0, 4.0, 4.5, '두부'],
  ['후라이드 치킨 (1조각)', 100, 290, 19.0, 12.0, 18.0, '치킨'],
  ['양념 치킨 (1조각)', 110, 310, 17.0, 24.0, 16.0, '치킨'],
  ['구운 치킨 / 굽네', 100, 185, 22.0, 4.0, 8.5, '치킨'],
  ['돈가스 (등심)', 200, 560, 26.0, 42.0, 32.0, '돈까스 일식'],

  // 국 · 찌개 · 탕 · 한식
  ['김치찌개 (돼지고기)', 350, 270, 17.0, 14.0, 16.0, '찌개'],
  ['된장찌개', 300, 150, 11.0, 13.0, 6.0, '찌개'],
  ['순두부찌개', 350, 230, 15.0, 12.0, 13.0, '찌개'],
  ['부대찌개', 400, 460, 22.0, 34.0, 26.0, '찌개'],
  ['미역국 (소고기)', 300, 110, 9.0, 6.0, 5.5, '국'],
  ['설렁탕 / 곰탕', 450, 390, 28.0, 12.0, 24.0, '탕 국밥'],
  ['돼지국밥 / 순대국밥 (국만)', 450, 420, 26.0, 15.0, 28.0, '국밥'],
  ['삼계탕 (1마리)', 700, 790, 62.0, 42.0, 40.0, '보양식'],
  ['육개장', 400, 240, 18.0, 14.0, 12.0, '탕'],
  ['갈비탕', 450, 370, 27.0, 14.0, 22.0, '탕'],
  ['콩나물국밥', 450, 330, 16.0, 52.0, 6.5, '국밥'],
  ['계란찜', 180, 155, 13.0, 4.0, 9.5, '반찬'],

  // 샐러드 · 샌드위치 · 간편식
  ['닭가슴살 샐러드 (드레싱 제외)', 250, 210, 26.0, 15.0, 4.5, '다이어트'],
  ['리코타 치즈 샐러드', 250, 280, 11.0, 18.0, 18.0, '샐러드'],
  ['포케 (연어/현미밥)', 350, 470, 25.0, 52.0, 17.0, '다이어트'],
  ['닭가슴살 샌드위치', 200, 320, 21.0, 36.0, 9.0, '샌드위치'],
  ['에그마요 샌드위치', 190, 380, 12.0, 35.0, 21.0, '서브웨이'],
  ['서브웨이 로스트치킨 (15cm)', 230, 300, 25.0, 40.0, 4.5, '샌드위치'],
  ['피자 (페퍼로니 1조각)', 110, 290, 12.0, 34.0, 12.0, '피자'],
  ['햄버거 (불고기/기본)', 180, 420, 16.0, 42.0, 20.0, '버거'],
  ['치킨버거', 200, 470, 21.0, 45.0, 23.0, '버거'],
  ['아몬드 (한 줌)', 28, 165, 6.0, 6.0, 14.0, '견과류'],
  ['호두 (한 줌)', 28, 185, 4.3, 3.9, 18.5, '견과류'],

  // 유제품 · 단백질 보충 · 과일 · 음료
  ['그릭요거트 (플레인 무가당)', 100, 95, 9.0, 4.0, 4.5, '요거트'],
  ['일반 요거트 (플레인 무가당)', 100, 62, 3.5, 4.7, 3.3, '요거트'],
  ['흰우유 (일반)', 200, 130, 6.5, 10.0, 7.0, '우유'],
  ['저지방 우유', 200, 90, 6.5, 10.0, 2.5, '우유'],
  ['두유 (무가당)', 190, 75, 7.0, 4.0, 3.5, '두유'],
  ['프로틴 쉐이크 (1스쿱/팩)', 250, 140, 25.0, 5.0, 2.0, '단백질보충제 쉐이크'],
  ['프로틴바', 50, 200, 18.0, 16.0, 7.5, '단백질바'],
  ['스트링치즈 (1개)', 28, 80, 6.5, 0.5, 6.0, '치즈'],
  ['체다 슬라이스 치즈 (1장)', 18, 60, 3.5, 0.5, 4.8, '치즈'],
  ['사과 (중 1개)', 180, 95, 0.5, 25.0, 0.3, '과일'],
  ['바나나 (중 1개)', 110, 100, 1.2, 26.0, 0.3, '과일'],
  ['방울토마토 (10알)', 150, 27, 1.3, 5.8, 0.3, '채소 과일'],
  ['블루베리', 100, 57, 0.7, 14.5, 0.3, '과일'],
  ['아보카도 (반 개)', 75, 120, 1.5, 6.4, 11.0, '과일'],
  ['아메리카노 (ICE/HOT)', 355, 10, 0.5, 1.5, 0.0, '커피 카페'],
  ['카페라떼 (우유)', 355, 180, 9.0, 14.0, 9.5, '커피 카페'],
  ['바닐라라떼', 355, 250, 8.5, 34.0, 9.0, '커피 카페'],
  ['제로콜라 / 제로사이다', 355, 0, 0.0, 0.0, 0.0, '음료'],
  ['일반 콜라 (1캔)', 355, 150, 0.0, 39.0, 0.0, '음료'],
  ['다크초콜릿 (2조각)', 20, 110, 1.5, 9.5, 7.5, '간식 초콜릿'],
  ['배추김치', 50, 16, 1.0, 3.0, 0.2, '반찬 김치'],

  // 인기 단백질 음료 · 바 · 유제품 (GLP-1 / 다이어트 자주 찾는 품목)
  ['서울우유 프로틴 에너지 초코 (250ml)', 250, 170, 26.0, 9.2, 3.2, '서울우유 프로틴에너지 초코 단백질음료'],
  ['서울우유 프로틴 에너지 초코 (240ml)', 240, 145, 21.0, 12.0, 3.0, '서울우유 프로틴에너지 초코 단백질음료'],
  ['셀렉스 프로핏 초콜릿 (250ml)', 250, 110, 20.0, 5.0, 1.0, '셀렉스 단백질음료'],
  ['셀렉스 프로핏 아메리카노 (250ml)', 250, 110, 20.0, 5.0, 1.0, '셀렉스 단백질음료 커피'],
  ['더단백 드링크 초코 (250ml)', 250, 120, 20.0, 8.0, 1.5, '빙그레 더단백 단백질음료'],
  ['더단백 드링크 커피 (250ml)', 250, 120, 20.0, 8.0, 1.5, '빙그레 더단백 단백질음료'],
  ['더단백 드링크 카라멜 (250ml)', 250, 120, 20.0, 8.0, 1.5, '빙그레 더단백 단백질음료'],
  ['하이뮨 프로틴 밸런스 액티브 (250ml)', 250, 145, 20.0, 10.0, 2.5, '일동후디스 하이뮨 단백질음료'],
  ['테이크핏 맥스 초코 (250ml)', 250, 130, 21.0, 9.0, 1.5, '남양 테이크핏 단백질음료'],
  ['랩노쉬 프로틴 드링크 초코 (350ml)', 350, 225, 27.0, 17.0, 5.0, '랩노쉬 단백질음료'],
  ['닥터유 단백질 드링크 초코 (250ml)', 250, 140, 24.0, 7.0, 1.8, '오리온 닥터유 단백질음료'],
  ['닥터유 단백질바 (1개)', 50, 250, 12.0, 21.0, 13.0, '프로틴바 간식'],
  ['하루단백바 (1개)', 50, 215, 16.0, 20.0, 8.0, '프로틴바 간식'],
  ['커클랜드 프로틴바 (1개)', 60, 190, 21.0, 22.0, 7.0, '코스트코 프로틴바'],
  ['그릭데이 플레인 요거트', 100, 115, 10.0, 4.0, 6.5, '그릭요거트'],
  ['코다노 그릭요거트 (플레인)', 100, 130, 9.5, 4.5, 8.0, '그릭요거트'],
  ['비요뜨 초코링', 143, 210, 5.0, 31.0, 7.5, '편의점 요거트'],
  ['검은콩 두유 (일반)', 190, 125, 6.0, 14.0, 5.0, '두유 베지밀'],
  ['매일두유 99.9 (무가당)', 190, 95, 9.0, 3.0, 5.0, '매일두유 무가당 두유'],

  // 닭가슴살 · 간편 다이어트식
  ['닭가슴살 큐브 (100g)', 100, 120, 23.0, 2.0, 2.0, '닭가슴살'],
  ['닭가슴살 볼 (100g)', 100, 140, 20.0, 7.0, 3.5, '닭가슴살'],
  ['닭가슴살 만두 (1봉)', 168, 250, 22.0, 30.0, 4.5, '다이어트 만두'],
  ['햇반 백미 (1개)', 210, 315, 5.0, 71.0, 1.0, '즉석밥 밥'],
  ['햇반 작은공기 (1개)', 130, 195, 3.0, 44.0, 0.7, '즉석밥 밥'],
  ['햇반 현미밥 (1개)', 210, 300, 6.0, 66.0, 1.2, '즉석밥 현미'],
  ['햇반 곤약밥 (현미귀리)', 150, 165, 3.5, 36.0, 0.8, '곤약밥 다이어트'],
  ['두부면 (100g)', 100, 160, 15.0, 4.0, 9.0, '두부 다이어트 면'],
  ['곤약젤리 (1팩)', 150, 5, 0.0, 2.0, 0.0, '다이어트 간식 젤리'],
  ['컵누들 매콤한맛', 37.8, 120, 3.0, 24.0, 1.0, '오뚜기 컵누들 다이어트 라면'],
  ['컵누들 우동맛', 38.1, 120, 2.5, 25.0, 1.0, '오뚜기 컵누들 다이어트 라면'],
  ['비비고 왕교자 (5개)', 175, 300, 13.0, 33.0, 13.0, '만두'],
  ['계란흰자 (3개)', 100, 52, 11.0, 0.7, 0.2, '달걀 단백질'],
  ['크래미 / 맛살 (1봉)', 90, 90, 9.0, 12.0, 0.5, '간식 단백질'],

  // 편의점 · 외식 · 카페 · 음료 자주 찾는 메뉴
  ['삼각김밥 (전주비빔)', 110, 185, 4.0, 36.0, 2.5, '편의점'],
  ['삼각김밥 (스팸김치)', 110, 215, 5.0, 32.0, 7.5, '편의점'],
  ['편의점 도시락 (일반 평균)', 420, 650, 22.0, 88.0, 23.0, '도시락'],
  ['서브웨이 터키 (15cm)', 215, 265, 19.0, 41.0, 3.5, '샌드위치 다이어트'],
  ['서브웨이 이탈리안 BMT (15cm)', 225, 385, 20.0, 41.0, 16.0, '샌드위치'],
  ['서브웨이 치킨 데리야끼 (15cm)', 255, 345, 26.0, 51.0, 4.5, '샌드위치'],
  ['맥도날드 빅맥', 223, 583, 27.0, 46.0, 32.0, '버거 햄버거'],
  ['맥도날드 상하이 버거', 238, 494, 23.0, 49.0, 23.0, '버거 치킨버거'],
  ['맥도날드 감자튀김 M', 114, 332, 4.0, 44.0, 16.0, '감튀 사이드'],
  ['롯데리아 데리버거', 135, 348, 12.0, 38.0, 16.0, '버거 햄버거'],
  ['버거킹 와퍼', 278, 619, 29.0, 49.0, 34.0, '버거 햄버거'],
  ['제육덮밥', 450, 680, 26.0, 86.0, 24.0, '덮밥 한식'],
  ['오징어덮밥', 450, 570, 22.0, 88.0, 13.0, '덮밥 한식'],
  ['카레라이스', 420, 560, 14.0, 86.0, 17.0, '덮밥'],
  ['연어초밥 (10피스)', 280, 510, 28.0, 68.0, 14.0, '초밥 스시 일식'],
  ['소고기 미역국밥', 480, 390, 16.0, 68.0, 6.0, '국밥 한식'],
  ['마라탕 (1인분 평균)', 550, 620, 28.0, 48.0, 35.0, '중식'],
  ['스타벅스 아이스 아메리카노 (톨)', 355, 10, 0.5, 1.5, 0.0, '스벅 커피'],
  ['스타벅스 자몽 허니 블랙 티 (톨)', 355, 125, 0.0, 30.0, 0.0, '스벅 음료 자허블'],
  ['스타벅스 돌체 라떼 (톨)', 355, 255, 10.0, 34.0, 9.0, '스벅 커피'],
  ['메가커피 아이스 아메리카노', 710, 15, 0.5, 2.5, 0.0, '메가 커피'],
  ['펩시 제로 라임 (1캔)', 355, 0, 0.0, 0.0, 0.0, '제로 음료 탄산'],
  ['코카콜라 제로 (1캔)', 355, 0, 0.0, 0.0, 0.0, '제로 음료 탄산'],
  ['탄산수 (플레인)', 355, 0, 0.0, 0.0, 0.0, '음료'],
  ['포카리스웨트 (1캔)', 240, 60, 0.0, 15.0, 0.0, '이온음료'],
  ['소주 (1병 360ml)', 360, 408, 0.0, 0.0, 0.0, '술 알코올'],
  ['맥주 (1캔 500ml)', 500, 225, 2.0, 18.0, 0.0, '술 알코올']
].map(([name, grams, kcal, protein, carbs, fat, keywords]) => ({
  name, grams, kcal, protein, carbs, fat, keywords: keywords || '', source: 'db'
}));

let foodSearchSelected = null;
let foodSearchMode = 'serving'; // 'serving' | 'grams'

function getFoodAiCache() {
  try {
    const raw = localStorage.getItem(FOOD_AI_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

let sharedFoodsCache = [];
let sharedFoodsLoaded = false;
let sharedFoodsLoading = null;

async function ensureSharedFoodsLoaded() {
  if (sharedFoodsLoaded) return sharedFoodsCache;
  if (sharedFoodsLoading) return sharedFoodsLoading;
  if (typeof window.CloudSync?.loadSharedFoods !== 'function') return sharedFoodsCache;
  sharedFoodsLoading = window.CloudSync.loadSharedFoods(250)
    .then(list => {
      if (Array.isArray(list)) sharedFoodsCache = list;
      sharedFoodsLoaded = true;
      return sharedFoodsCache;
    })
    .catch(() => sharedFoodsCache)
    .finally(() => { sharedFoodsLoading = null; });
  return sharedFoodsLoading;
}

function saveSharedFoodSafe(item) {
  if (!item?.name) return;
  const normName = String(item.name).toLowerCase().replace(/\s+/g, '');
  sharedFoodsCache = [
    { ...item, source: item.source === 'label' ? 'label' : 'shared' },
    ...sharedFoodsCache.filter(x => String(x.name || '').toLowerCase().replace(/\s+/g, '') !== normName)
  ].slice(0, 300);
  if (typeof window.CloudSync?.saveSharedFood === 'function') {
    window.CloudSync.saveSharedFood(item).catch(() => {});
  }
}

function saveFoodAiCacheItem(item) {
  try {
    const cache = getFoodAiCache().filter(x => x.name !== item.name);
    cache.unshift({ ...item, source: item.source === 'label' ? 'label' : 'ai' });
    localStorage.setItem(FOOD_AI_CACHE_KEY, JSON.stringify(cache.slice(0, 80)));
  } catch (_) {}
}

function normalizeFoodKey(name) {
  return String(name || '').toLowerCase().replace(/\s+/g, '');
}

function getFavoriteFoods() {
  if (typeof state !== 'object' || !state) return [];
  if (!Array.isArray(state.favoriteFoods)) state.favoriteFoods = [];
  return state.favoriteFoods;
}

function isFavoriteFood(name) {
  const key = normalizeFoodKey(name);
  if (!key) return false;
  return getFavoriteFoods().some(x => normalizeFoodKey(x?.name) === key);
}

function toggleFavoriteFood(item) {
  if (!item?.name) return;
  const favs = getFavoriteFoods();
  const key = normalizeFoodKey(item.name);
  const idx = favs.findIndex(x => normalizeFoodKey(x?.name) === key);
  if (idx >= 0) {
    favs.splice(idx, 1);
    showToast(`'${item.name}'을(를) 즐겨찾기에서 뺐어요.`);
  } else {
    favs.unshift({
      name: String(item.name).trim(),
      grams: Math.max(1, Math.round(Number(item.grams) || 100)),
      kcal: Math.max(0, Math.round(Number(item.kcal) || 0)),
      protein: Math.max(0, Number((Number(item.protein) || 0).toFixed(1))),
      carbs: Math.max(0, Number((Number(item.carbs) || 0).toFixed(1))),
      fat: Math.max(0, Number((Number(item.fat) || 0).toFixed(1))),
      keywords: String(item.keywords || '').trim(),
      source: item.source || 'manual'
    });
    if (favs.length > 50) favs.length = 50;
    showToast(`⭐ '${item.name}'을(를) 즐겨찾기에 저장했어요!`);
  }
  if (typeof saveState === 'function') saveState();
  renderFavoriteFoodsBar();
  if (Array.isArray(window.__lastFoodSearchItems) && window.__lastFoodSearchItems.length > 0) {
    renderFoodSearchResults(window.__lastFoodSearchItems);
  }
}

function selectFavoriteFoodByIdx(idx) {
  const item = getFavoriteFoods()[idx];
  if (item) selectFoodSearchItem(item);
}

function removeFavoriteFoodByIdx(idx) {
  const favs = getFavoriteFoods();
  const removed = favs.splice(idx, 1)[0];
  if (removed) {
    if (typeof saveState === 'function') saveState();
    renderFavoriteFoodsBar();
    showToast(`'${removed.name}'을(를) 즐겨찾기에서 뺐어요.`);
  }
}

function renderFavoriteFoodsBar() {
  const bar = document.getElementById('favorite-foods-bar');
  if (!bar) return;
  const favs = getFavoriteFoods();
  if (favs.length === 0) {
    bar.classList.add('hidden');
    bar.innerHTML = '';
    return;
  }
  bar.classList.remove('hidden');
  bar.innerHTML = `
    <span class="text-[10px] font-extrabold text-amber-700 shrink-0">⭐ 즐겨찾기</span>
    ${favs.slice(0, 15).map((item, idx) => `
      <div class="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 pl-2.5 pr-1.5 py-1 shrink-0">
        <button type="button" onclick="selectFavoriteFoodByIdx(${idx})" class="text-[11px] font-bold text-amber-950 hover:text-indigo-700 whitespace-nowrap">${escapeFoodHtml(item.name)} <span class="text-[10px] text-amber-700 font-semibold">${Math.round(item.kcal)}</span></button>
        <button type="button" onclick="removeFavoriteFoodByIdx(${idx})" title="즐겨찾기 삭제" class="text-[10px] text-amber-500 hover:text-rose-600 font-bold px-0.5 leading-none">×</button>
      </div>
    `).join('')}
  `;
}

function saveManualFoodToFavorites() {
  const name = String(document.getElementById('meal-name-input')?.value || '').trim();
  const kcal = Number(document.getElementById('meal-kcal-input')?.value || 0);
  const protein = Number(document.getElementById('meal-protein-input')?.value || 0);
  const carbs = Number(document.getElementById('meal-carbs-input')?.value || 0);
  const fat = Number(document.getElementById('meal-fat-input')?.value || 0);
  const shareChecked = true;

  if (!name) {
    showToast('먼저 음식 이름을 입력해 주세요.', 'error');
    return;
  }
  if ([kcal, protein, carbs, fat].some(n => !Number.isFinite(n) || n < 0) || kcal > 5000) {
    showToast('칼로리(0~5000)·탄단지는 올바른 숫자로 입력해 주세요.', 'error');
    return;
  }

  const item = {
    name,
    grams: 100,
    kcal: Math.round(kcal),
    protein: Number(protein.toFixed(1)),
    carbs: Number(carbs.toFixed(1)),
    fat: Number(fat.toFixed(1)),
    keywords: `${name} 직접등록`,
    source: 'manual'
  };

  const favs = getFavoriteFoods();
  const key = normalizeFoodKey(name);
  const existingIdx = favs.findIndex(x => normalizeFoodKey(x?.name) === key);
  if (existingIdx >= 0) favs[existingIdx] = item;
  else favs.unshift(item);
  if (favs.length > 50) favs.length = 50;
  if (typeof saveState === 'function') saveState();

  saveFoodAiCacheItem(item);
  if (shareChecked) saveSharedFoodSafe(item);
  renderFavoriteFoodsBar();

  showToast(
    shareChecked
      ? `⭐ '${name}'을(를) 내 즐겨찾기와 공유 DB에 저장했어요!`
      : `⭐ '${name}'을(를) 내 즐겨찾기에 저장했어요!`
  );
}

function clearMealFormInputs() {
  if (typeof foodBasketItems !== 'undefined' && Array.isArray(foodBasketItems) && foodBasketItems.length > 0) {
    foodBasketItems = [];
    const box = document.getElementById('food-basket-box');
    if (box) box.classList.add('hidden');
  }
  const ids = ['meal-name-input', 'meal-kcal-input', 'meal-protein-input', 'meal-carbs-input', 'meal-fat-input'];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const nameEl = document.getElementById('meal-name-input');
  if (nameEl) nameEl.focus();
}

function openCustomFoodModal(prefillName = '') {
  const modal = document.getElementById('custom-food-modal');
  if (!modal) return;
  const q = String(prefillName || document.getElementById('food-search-input')?.value || '').trim();
  const nameEl = document.getElementById('cf-name-input');
  const gramsEl = document.getElementById('cf-grams-input');
  const kcalEl = document.getElementById('cf-kcal-input');
  const proEl = document.getElementById('cf-protein-input');
  const carbEl = document.getElementById('cf-carbs-input');
  const fatEl = document.getElementById('cf-fat-input');
  if (nameEl) nameEl.value = q;
  if (gramsEl) gramsEl.value = '100';
  if (kcalEl) kcalEl.value = '';
  if (proEl) proEl.value = '';
  if (carbEl) carbEl.value = '';
  if (fatEl) fatEl.value = '';
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  setTimeout(() => (q ? kcalEl : nameEl)?.focus(), 50);
}

function closeCustomFoodModal() {
  const modal = document.getElementById('custom-food-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function submitCustomFoodModal(addToBasket = false) {
  const name = String(document.getElementById('cf-name-input')?.value || '').trim();
  const grams = Number(document.getElementById('cf-grams-input')?.value || 100);
  const kcal = Number(document.getElementById('cf-kcal-input')?.value || 0);
  const protein = Number(document.getElementById('cf-protein-input')?.value || 0);
  const carbs = Number(document.getElementById('cf-carbs-input')?.value || 0);
  const fat = Number(document.getElementById('cf-fat-input')?.value || 0);
  const saveFav = Boolean(document.getElementById('cf-fav-chk')?.checked);
  const saveShare = true;

  if (!name) {
    showToast('음식 이름을 입력해 주세요.', 'error');
    return;
  }
  if (!Number.isFinite(grams) || grams <= 0 || grams > 10000) {
    showToast('기준 용량(g/ml)을 올바르게 입력해 주세요.', 'error');
    return;
  }
  if ([kcal, protein, carbs, fat].some(n => !Number.isFinite(n) || n < 0) || kcal > 5000) {
    showToast('칼로리(0~5000)·탄단지는 올바른 숫자로 입력해 주세요.', 'error');
    return;
  }

  const item = {
    name,
    grams: Math.round(grams),
    kcal: Math.round(kcal),
    protein: Number(protein.toFixed(1)),
    carbs: Number(carbs.toFixed(1)),
    fat: Number(fat.toFixed(1)),
    keywords: `${name} 직접등록`,
    source: 'manual'
  };

  if (saveFav) {
    const favs = getFavoriteFoods();
    const key = normalizeFoodKey(name);
    const existingIdx = favs.findIndex(x => normalizeFoodKey(x?.name) === key);
    if (existingIdx >= 0) favs[existingIdx] = item;
    else favs.unshift(item);
    if (favs.length > 50) favs.length = 50;
    if (typeof saveState === 'function') saveState();
    renderFavoriteFoodsBar();
  }
  saveFoodAiCacheItem(item);
  if (saveShare) saveSharedFoodSafe(item);

  closeCustomFoodModal();
  const statusEl = document.getElementById('food-search-status');
  if (statusEl) { statusEl.classList.add('hidden'); statusEl.innerHTML = ''; }

  if (addToBasket && typeof foodBasketItems !== 'undefined') {
    foodBasketItems.push({
      name: `${item.name} (${item.grams}g)`,
      kcal: item.kcal,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat
    });
    if (typeof renderFoodBasket === 'function') renderFoodBasket();
    showToast(`'${item.name}'을(를) 등록하고 담은 목록에 추가했어요!`);
  } else {
    selectFoodSearchItem(item);
    showToast(`'${item.name}'을(를) 등록했어요!${saveShare ? ' (공유 DB 반영)' : ''}`);
  }
}

function getAllSearchableFoods() {
  const seen = new Set();
  const out = [];
  for (const item of [...sharedFoodsCache, ...getFoodAiCache(), ...BUILTIN_FOOD_DB]) {
    const key = String(item?.name || '').toLowerCase().replace(/\s+/g, '');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function matchFoodQuery(item, q) {
  const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '');
  const hay = norm(`${item?.name || ''} ${item?.keywords || ''}`);
  const nq = norm(q);
  if (!nq) return false;
  if (hay.includes(nq)) return true;
  const tokens = String(q || '').toLowerCase().split(/\s+/).map(norm).filter(Boolean);
  return tokens.length >= 2 && tokens.every(t => hay.includes(t));
}

function escapeFoodHtml(str) {
  return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function handleFoodSearchInput() {
  const input = document.getElementById('food-search-input');
  const resultsEl = document.getElementById('food-search-results');
  const statusEl = document.getElementById('food-search-status');
  const q = input?.value?.trim() || '';

  if (statusEl) { statusEl.classList.add('hidden'); statusEl.innerHTML = ''; }
  if (!resultsEl) return;

  if (!q) {
    resultsEl.classList.add('hidden');
    resultsEl.innerHTML = '';
    return;
  }

  const hits = getAllSearchableFoods().filter(item => matchFoodQuery(item, q)).slice(0, 10);
  if (hits.length === 0) {
    resultsEl.classList.remove('hidden');
    resultsEl.innerHTML = `
      <div class="px-3 py-2.5 text-xs text-slate-500 flex items-center justify-between gap-2">
        <span>엔터/검색 버튼을 누르면 <strong>식약처 공식 DB</strong>에서 찾아드려요.</span>
        <button type="button" onclick="searchFoodNutrition(true)" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold shrink-0">✨ AI로 찾기 (1회 사용)</button>
      </div>`;
    return;
  }
  renderFoodSearchResults(hits);
}

function renderFoodSearchResults(items) {
  const resultsEl = document.getElementById('food-search-results');
  if (!resultsEl) return;
  window.__lastFoodSearchItems = items;
  resultsEl.classList.remove('hidden');
  resultsEl.innerHTML = items.map((item) => {
    const safeJson = JSON.stringify(item).replace(/'/g, "&#39;");
    const isFav = isFavoriteFood(item.name);
    const badge = item.source === 'mfds'
      ? '<span class="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 shrink-0">식약처</span>'
      : item.source === 'label'
        ? '<span class="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-sky-100 text-sky-700 shrink-0">영양표</span>'
        : item.source === 'manual'
          ? '<span class="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 shrink-0">직접등록</span>'
          : item.source === 'shared'
            ? '<span class="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-teal-100 text-teal-700 shrink-0">공유DB</span>'
            : item.source === 'ai'
              ? '<span class="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-violet-100 text-violet-700 shrink-0">AI</span>'
              : '';
    return `
    <div class="w-full px-3 py-2 hover:bg-indigo-50/70 transition-colors flex items-center justify-between gap-2 border-b last:border-b-0 border-slate-100">
      <button type="button" onclick='selectFoodSearchItem(${safeJson})' class="flex-1 min-w-0 text-left flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-extrabold text-slate-900 truncate">${escapeFoodHtml(item.name)}</span>
            ${badge}
          </div>
          <div class="text-[10px] text-slate-500 mt-0.5 tabular-nums">
            기준 ${item.grams}g · 단 ${item.protein}g · 탄 ${item.carbs}g · 지 ${item.fat}g
          </div>
        </div>
        <span class="text-xs font-black text-indigo-700 tabular-nums shrink-0">${Math.round(item.kcal)} kcal</span>
      </button>
      <button type="button" onclick='toggleFavoriteFood(${safeJson})' title="${isFav ? '즐겨찾기 해제' : '즐겨찾기 추가'}" class="text-sm leading-none px-1 py-1 shrink-0 ${isFav ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'}">${isFav ? '★' : '☆'}</button>
    </div>`;
  }).join('') + `
    <div class="px-3 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
      <span>원하는 브랜드·옵션이 없나요?</span>
      <div class="flex items-center gap-1.5 shrink-0">
        <button type="button" onclick="openCustomFoodModal()" class="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold">+ 직접 추가</button>
        <button type="button" onclick="searchFoodNutrition(true)" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold">✨ AI로 찾기 (1회 사용)</button>
      </div>
    </div>`;
}

async function searchFoodNutrition(forceAi = false) {
  const input = document.getElementById('food-search-input');
  const resultsEl = document.getElementById('food-search-results');
  const statusEl = document.getElementById('food-search-status');
  const btn = document.getElementById('food-search-btn');
  const q = input?.value?.trim() || '';
  if (!q) {
    showToast('검색할 음식 이름을 입력해 주세요.', 'error');
    return;
  }

  if (!forceAi) {
    // 1) 식약처 식품영양성분 DB 실시간 검색 (Cloudflare 워커 경유 · AI 횟수 차감 0회 · 로그인 불필요)
    if (btn) { btn.disabled = true; btn.textContent = '검색 중...'; }
    if (statusEl) {
      statusEl.className = 'rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-2 text-[11px] text-indigo-800 font-bold';
      statusEl.textContent = `🔎 식약처 DB에서 '${q}' 검색 중...`;
    }
    try {
      const proxyBase = typeof MJ_AI_PROXY_URL === 'string' && MJ_AI_PROXY_URL
        ? MJ_AI_PROXY_URL.replace(/\/$/, '')
        : 'https://majeunjaro-ai-proxy.myongkkoyariong.workers.dev';
      const mfdsRes = await fetch(`${proxyBase}/food?q=${encodeURIComponent(q)}`);
      if (mfdsRes.ok) {
        const mfdsData = await mfdsRes.json().catch(() => ({}));
        const mfdsItems = Array.isArray(mfdsData?.items) ? mfdsData.items : [];
        if (mfdsItems.length > 0) {
          if (statusEl) { statusEl.classList.add('hidden'); statusEl.innerHTML = ''; }
          renderFoodSearchResults(mfdsItems);
          return;
        }
      }
    } catch (_) {
      // 식약처 API 오류 시 내장 DB로 폴백
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '검색'; }
    }

    // 2) 공용 Firestore DB + 내장 DB 검색 (AI 자동 호출 없음)
    await ensureSharedFoodsLoaded();
    const hits = getAllSearchableFoods().filter(item => matchFoodQuery(item, q)).slice(0, 12);
    if (hits.length > 0) {
      if (statusEl) { statusEl.classList.add('hidden'); statusEl.innerHTML = ''; }
      renderFoodSearchResults(hits);
      return;
    }

    // 무료 DB 0건 -> AI를 자동 호출하지 않고 사용자가 직접 누를 때만 실행
    if (resultsEl) { resultsEl.classList.add('hidden'); resultsEl.innerHTML = ''; }
    if (statusEl) {
      statusEl.className = 'rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-[11px] text-amber-900 flex flex-wrap items-center justify-between gap-2';
      statusEl.innerHTML = `<span>'${escapeFoodHtml(q)}'을(를) 식약처·공유·내장 DB에서 못 찾았어요. AI 횟수는 차감되지 않았습니다.</span>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="openCustomFoodModal()" class="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold">+ 직접 추가하기</button>
          <button type="button" onclick="searchFoodNutrition(true)" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold">✨ AI로 찾기 (1회 사용)</button>
        </div>`;
    }
    return;
  }

  // 3) 식약처 DB·내장 DB에 없거나 AI 강제 검색 시 -> Gemini AI 자동 검색
  if (hasSharedGeminiKey()) { window.CloudSync?.trackEvent?.('meal_search_ai'); }
  if (!hasSharedGeminiKey()) {
    if (resultsEl) resultsEl.classList.add('hidden');
    if (statusEl) {
      statusEl.className = 'rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 flex items-center justify-between gap-2';
      statusEl.innerHTML = `<span>'${escapeFoodHtml(q)}'은(는) 내장 DB에 없어요. 로그인(무료 AI) 또는 API 키 등록 시 AI가 바로 찾아줍니다.</span>
        <button type="button" onclick="openMealApiSettings()" class="px-2 py-1 rounded-lg bg-amber-500 text-white font-bold shrink-0">키 설정</button>`;
    }
    return;
  }

  if (typeof callGeminiAPI !== 'function') {
    showToast('공용 AI 모듈을 불러오지 못했습니다.', 'error');
    return;
  }

  if (btn) { btn.disabled = true; btn.textContent = '찾는 중...'; }
  if (resultsEl) resultsEl.classList.add('hidden');
  if (statusEl) {
    statusEl.className = 'rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-2 text-[11px] text-indigo-800 font-bold';
    statusEl.textContent = `🤖 AI가 '${q}'의 영양성분을 찾고 있어요...`;
  }

  try {
    const prompt = [
      `사용자 입력: "${q}"`,
      '한국 기준 실제 제품/메뉴 영양성분을 최대한 정확히 계산해 주세요. 브랜드명, 용량(ml/g), 사이즈(S/M/L/톨/그란데 등), 옵션(제로/저지방/소스빼고 등), 수량이 적혀 있으면 반드시 그대로 반영하세요.',
      '음식이 여러 개(쉼표·공백·"랑"·"하고" 등으로 나열)면 각각 별도 항목으로 나누고, 1개면 1개짜리 배열로 반환하세요.',
      '반드시 아래 JSON 객체 형식만 반환하고 다른 설명이나 마크다운은 붙이지 마세요.',
      '{"items":[{"name":"브랜드/옵션 포함 정확한 메뉴명","grams":190,"kcal":350,"protein":20,"carbs":35,"fat":12}]}'
    ].join('\n');
    const { text } = await callGeminiAPI({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.15, maxOutputTokens: 512 }
    });
    const parsed = parseJsonFromGeminiText(text);
    const rawList = Array.isArray(parsed?.items)
      ? parsed.items
      : (Array.isArray(parsed) ? parsed : (parsed && typeof parsed === 'object' ? [parsed] : []));
    const cleanItems = rawList
      .map(p => ({
        name: String(p?.name || q).trim(),
        grams: Math.max(1, Math.round(Number(p?.grams) || 100)),
        kcal: Math.max(0, Math.round(Number(p?.kcal) || 0)),
        protein: Math.max(0, Number((Number(p?.protein) || 0).toFixed(1))),
        carbs: Math.max(0, Number((Number(p?.carbs) || 0).toFixed(1))),
        fat: Math.max(0, Number((Number(p?.fat) || 0).toFixed(1))),
        keywords: q,
        source: 'ai'
      }))
      .filter(it => it.name);

    if (cleanItems.length === 0) throw new Error('분석 결과가 비어 있어요.');
    if (statusEl) { statusEl.classList.add('hidden'); statusEl.innerHTML = ''; }

    if (cleanItems.length >= 2 && typeof foodBasketItems !== 'undefined') {
      cleanItems.forEach(it => {
        saveFoodAiCacheItem(it);
        saveSharedFoodSafe(it);
        foodBasketItems.push({
          name: `${it.name} (${it.grams}g)`,
          kcal: it.kcal,
          protein: it.protein,
          carbs: it.carbs,
          fat: it.fat
        });
      });
      if (input) input.value = '';
      renderFoodBasket();
      showToast(`✨ AI가 ${cleanItems.length}개 메뉴를 분리해 담은 목록에 넣었어요!`);
    } else {
      const item = cleanItems[0];
      saveFoodAiCacheItem(item);
      saveSharedFoodSafe(item);
      selectFoodSearchItem(item);
      showToast(`'${item.name}' 영양성분을 찾아왔어요! (참고용 평균치)`);
    }
  } catch (err) {
    if (statusEl) {
      statusEl.className = 'rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-700 font-bold';
      statusEl.textContent = `AI 검색 실패: ${err.message || '잠시 후 다시 시도해 주세요.'}`;
    }
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '검색'; }
  }
}

function selectFoodSearchItem(item) {
  foodSearchSelected = item;
  foodSearchMode = 'serving';
  const resultsEl = document.getElementById('food-search-results');
  const box = document.getElementById('food-selected-box');
  if (resultsEl) resultsEl.classList.add('hidden');
  if (!box) return;
  box.classList.remove('hidden');
  const srvInput = document.getElementById('food-serving-input');
  const gInput = document.getElementById('food-grams-input');
  if (srvInput) srvInput.value = '1';
  if (gInput) gInput.value = String(item.grams || 100);
  setFoodPortionMode('serving');
}

function closeFoodSelectedBox() {
  foodSearchSelected = null;
  const box = document.getElementById('food-selected-box');
  if (box) box.classList.add('hidden');
}

function setFoodPortionMode(mode) {
  foodSearchMode = mode === 'grams' ? 'grams' : 'serving';
  const sBtn = document.getElementById('food-mode-serving-btn');
  const gBtn = document.getElementById('food-mode-grams-btn');
  const sWrap = document.getElementById('food-serving-controls');
  const gWrap = document.getElementById('food-grams-controls');
  if (sBtn) sBtn.className = `px-2.5 py-1 rounded-lg text-[11px] font-bold ${foodSearchMode === 'serving' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}`;
  if (gBtn) gBtn.className = `px-2.5 py-1 rounded-lg text-[11px] font-bold ${foodSearchMode === 'grams' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}`;
  if (sWrap) sWrap.classList.toggle('hidden', foodSearchMode !== 'serving');
  if (gWrap) gWrap.classList.toggle('hidden', foodSearchMode !== 'grams');
  updateFoodSelectedPreview();
}

function setFoodQuickServing(mult) {
  const srvInput = document.getElementById('food-serving-input');
  if (srvInput) srvInput.value = String(mult);
  foodSearchMode = 'serving';
  updateFoodSelectedPreview();
}

function setFoodQuickGrams(g) {
  const gInput = document.getElementById('food-grams-input');
  if (gInput) gInput.value = String(g);
  foodSearchMode = 'grams';
  updateFoodSelectedPreview();
}

function getScaledFoodNutrition() {
  if (!foodSearchSelected) return null;
  const base = foodSearchSelected;
  const baseG = Math.max(1, Number(base.grams) || 100);
  let ratio = 1;
  let portionLabel = '1인분';
  if (foodSearchMode === 'grams') {
    const g = Math.max(1, Number(document.getElementById('food-grams-input')?.value) || baseG);
    ratio = g / baseG;
    portionLabel = `${Math.round(g)}g`;
  } else {
    const srv = Math.max(0.1, Number(document.getElementById('food-serving-input')?.value) || 1);
    ratio = srv;
    portionLabel = `${srv}인분 (${Math.round(baseG * srv)}g)`;
  }
  return {
    name: `${base.name} (${portionLabel})`,
    kcal: Math.round(base.kcal * ratio),
    protein: Math.round(base.protein * ratio * 10) / 10,
    carbs: Math.round(base.carbs * ratio * 10) / 10,
    fat: Math.round(base.fat * ratio * 10) / 10,
    portionLabel
  };
}

function updateFoodSelectedPreview() {
  const scaled = getScaledFoodNutrition();
  if (!scaled || !foodSearchSelected) return;
  const titleEl = document.getElementById('food-selected-title');
  const metaEl = document.getElementById('food-selected-meta');
  const kcalEl = document.getElementById('food-selected-kcal');
  if (titleEl) {
    titleEl.innerHTML = `${escapeFoodHtml(foodSearchSelected.name)} ${foodSearchSelected.source === 'ai' ? '<span class="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-violet-100 text-violet-700 ml-1">AI 추정</span>' : ''}`;
  }
  if (metaEl) metaEl.textContent = `${scaled.portionLabel} · 단백질 ${scaled.protein}g · 탄수화물 ${scaled.carbs}g · 지방 ${scaled.fat}g`;
  if (kcalEl) kcalEl.textContent = `${scaled.kcal} kcal`;
}

function applySelectedFoodToForm() {
  const scaled = getScaledFoodNutrition();
  if (!scaled) return;
  const nameEl = document.getElementById('meal-name-input');
  const kcalEl = document.getElementById('meal-kcal-input');
  const pEl = document.getElementById('meal-protein-input');
  const cEl = document.getElementById('meal-carbs-input');
  const fEl = document.getElementById('meal-fat-input');
  if (nameEl) nameEl.value = scaled.name;
  if (kcalEl) kcalEl.value = String(scaled.kcal);
  if (pEl) pEl.value = String(scaled.protein);
  if (cEl) cEl.value = String(scaled.carbs);
  if (fEl) fEl.value = String(scaled.fat);
  closeFoodSelectedBox();
  const sInput = document.getElementById('food-search-input');
  if (sInput) sInput.value = '';
  showToast('식단 입력 칸에 영양성분을 채웠습니다!');
}


// ===== 여러 음식 검색 후 목록에 담기 (영수증형) → 한 번에 식단 추가 =====
let foodBasketItems = [];

function addSelectedFoodToBasket() {
  const scaled = getScaledFoodNutrition();
  if (!scaled) return;
  foodBasketItems.push({
    name: scaled.name,
    kcal: Math.max(0, Math.round(Number(scaled.kcal) || 0)),
    protein: Math.round((Number(scaled.protein) || 0) * 10) / 10,
    carbs: Math.round((Number(scaled.carbs) || 0) * 10) / 10,
    fat: Math.round((Number(scaled.fat) || 0) * 10) / 10
  });
  closeFoodSelectedBox();
  const sInput = document.getElementById('food-search-input');
  if (sInput) { sInput.value = ''; sInput.focus(); }
  renderFoodBasket();
  showToast(`'${scaled.name}' 담았어요! (${foodBasketItems.length}개)`);
}

function removeFoodBasketItem(idx) {
  foodBasketItems.splice(idx, 1);
  renderFoodBasket();
}

function clearFoodBasket() {
  foodBasketItems = [];
  renderFoodBasket();
  ['meal-name-input', 'meal-kcal-input', 'meal-protein-input', 'meal-carbs-input', 'meal-fat-input'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
}

function renderFoodBasket() {
  const box = document.getElementById('food-basket-box');
  const titleEl = document.getElementById('food-basket-title');
  const listEl = document.getElementById('food-basket-list');
  const totalEl = document.getElementById('food-basket-total');
  if (!box || !listEl || !totalEl) return;

  if (foodBasketItems.length === 0) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  if (titleEl) titleEl.textContent = `담은 메뉴 (${foodBasketItems.length}개)`;

  listEl.innerHTML = foodBasketItems.map((it, i) => `
    <div class="py-2 flex items-center justify-between gap-2">
      <span class="min-w-0 truncate text-[12px] font-semibold text-slate-700">${escapeFoodHtml(it.name)}</span>
      <span class="flex items-center gap-2 shrink-0 tabular-nums">
        <span class="text-[11px] font-bold text-slate-900">${it.kcal}kcal <span class="font-semibold text-slate-500">· 탄${Math.round(it.carbs)} 단${Math.round(it.protein)} 지${Math.round(it.fat)}</span></span>
        <button type="button" onclick="removeFoodBasketItem(${i})" aria-label="항목 삭제" class="w-5 h-5 rounded-md bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-rose-600 text-[10px] font-bold flex items-center justify-center">✕</button>
      </span>
    </div>
  `).join('');

  const sumKcal = foodBasketItems.reduce((s, x) => s + x.kcal, 0);
  const sumC = Math.round(foodBasketItems.reduce((s, x) => s + x.carbs, 0));
  const sumP = Math.round(foodBasketItems.reduce((s, x) => s + x.protein, 0));
  const sumF = Math.round(foodBasketItems.reduce((s, x) => s + x.fat, 0));
  totalEl.innerHTML = `
    <span>합계 (${foodBasketItems.length}개)</span>
    <span class="text-indigo-700">${sumKcal}kcal · 탄${sumC} 단${sumP} 지${sumF}</span>
  `;

  const nameEl = document.getElementById('meal-name-input');
  const kcalEl = document.getElementById('meal-kcal-input');
  const proEl = document.getElementById('meal-protein-input');
  const carbEl = document.getElementById('meal-carbs-input');
  const fatEl = document.getElementById('meal-fat-input');
  if (nameEl) {
    nameEl.value = foodBasketItems.length === 1
      ? foodBasketItems[0].name
      : `${foodBasketItems[0].name} 외 ${foodBasketItems.length - 1}개`;
  }
  if (kcalEl) kcalEl.value = sumKcal;
  if (proEl) proEl.value = sumP;
  if (carbEl) carbEl.value = sumC;
  if (fatEl) fatEl.value = sumF;
}

function commitFoodBasketToMeals() {
  if (foodBasketItems.length === 0) return;
  window.CloudSync?.trackEvent?.('meal_add');
  const dateInputVal = document.getElementById('meal-entry-date')?.value;
  const d = dateInputVal || state.inspectDate || getTodayStr();
  if (dateInputVal && state.inspectDate !== dateInputVal) state.inspectDate = dateInputVal;
  const type = document.getElementById('meal-type-select')?.value || 'lunch';
  const syncProtein = Boolean(document.getElementById('meal-sync-protein-chk')?.checked);

  if (!state.mealLogs || typeof state.mealLogs !== 'object') state.mealLogs = {};
  if (!Array.isArray(state.mealLogs[d])) state.mealLogs[d] = [];

  let totalKcal = 0;
  let totalProtein = 0;
  const now = Date.now();
  foodBasketItems.forEach((it, idx) => {
    const calories = Math.max(0, Math.round(Number(it.kcal) || 0));
    const protein = Math.max(0, Math.round(Number(it.protein) || 0));
    const carbs = Math.max(0, Math.round(Number(it.carbs) || 0));
    const fat = Math.max(0, Math.round(Number(it.fat) || 0));
    totalKcal += calories;
    totalProtein += protein;
    state.mealLogs[d].push({
      id: `meal_${now}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      type,
      name: it.name,
      calories,
      protein,
      carbs,
      fat,
      aiOpinion: '',
      createdAt: now + idx
    });
  });

  if (syncProtein && totalProtein > 0) {
    const h = getHabitForDate(d);
    state.dailyHabits[d] = { ...h, protein: Math.max(0, Math.min(400, h.protein + totalProtein)) };
  }

  const count = foodBasketItems.length;
  foodBasketItems = [];
  saveAll();
  renderFoodBasket();
  if (typeof renderDailyHabitWidget === 'function') renderDailyHabitWidget();
  renderMealsSection();
  showToast(syncProtein && totalProtein > 0
    ? `🍽️ 메뉴 ${count}개 (${totalKcal}kcal) 한 번에 추가 완료! 단백질 +${totalProtein}g 반영`
    : `🍽️ 메뉴 ${count}개 (${totalKcal}kcal) 한 번에 추가되었습니다.`);
}
