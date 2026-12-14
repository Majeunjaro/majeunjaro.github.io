// =========================================================================
// 마즌자로 · 체성분 · AI 인식 · AI 코멘트 · 엑셀 모듈 (js/body.js)
// 공용 Gemini API 호출(x-goog-api-key) · 사진 인식 · 체성분/시뮬레이터 AI 의견 · 그래프 · 엑셀
// =========================================================================

const AI_OPINION_STORAGE = {
  BODY: 'mj_ai_opinion_body_v1',
  SIM: 'mj_ai_opinion_sim_v1'
};
const PREFERRED_GEMINI_MODEL_KEY = 'mj_preferred_gemini_model_v1';

// =========================================================================
// 공용 Gemini API 호출 엔진 (AQ. / AIza 키 헤더 인증 + 3.8-flash 1순위)
// =========================================================================
function getStoredGeminiApiKey() {
  try {
    return String(localStorage.getItem(CUSTOM_API_KEY_STORAGE) || '').trim().replace(/^["']|["']$/g, '');
  } catch {
    return '';
  }
}

function toggleApiKeyBox() {
  const box = document.getElementById('api-key-box');
  if (!box) return;
  box.classList.toggle('hidden');
  if (!box.classList.contains('hidden')) {
    const input = document.getElementById('custom-api-key-input');
    if (input) input.value = getStoredGeminiApiKey();
  }
}

function saveCustomApiKey() {
  const input = document.getElementById('custom-api-key-input');
  const val = String(input?.value || '').trim().replace(/^["']|["']$/g, '');
  if (val) {
    localStorage.setItem(CUSTOM_API_KEY_STORAGE, val);
    try { sessionStorage.removeItem(PREFERRED_GEMINI_MODEL_KEY); } catch (_) {}
    showToast('AI API 키가 저장되었습니다.');
  } else {
    localStorage.removeItem(CUSTOM_API_KEY_STORAGE);
    showToast('저장된 AI 키를 삭제했습니다.');
  }
  document.getElementById('api-key-box')?.classList.add('hidden');
}

async function callGeminiAPI(payload) {
  const apiKey = getStoredGeminiApiKey();
  if (!apiKey) {
    const err = new Error('NO_KEY');
    err.code = 'NO_KEY';
    throw err;
  }

  const baseModels = [
    'gemini-3.8-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash'
  ];

  let savedModel = '';
  try { savedModel = sessionStorage.getItem(PREFERRED_GEMINI_MODEL_KEY) || ''; } catch (_) {}
  const models = savedModel && baseModels.includes(savedModel)
    ? [savedModel, ...baseModels.filter(m => m !== savedModel)]
    : baseModels;

  let lastErr = null;
  for (const modelName of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey
            },
            body: JSON.stringify(payload)
          }
        );

        if (res.status === 503 && attempt === 0) {
          await new Promise(r => setTimeout(r, 1200));
          continue;
        }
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

        try { sessionStorage.setItem(PREFERRED_GEMINI_MODEL_KEY, modelName); } catch (_) {}
        return { text, modelName };
      } catch (err) {
        lastErr = err;
        if (err.status === 400 || err.status === 401 || err.status === 403 || err.status === 429) {
          throw err;
        }
        break;
      }
    }
  }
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
    box.innerHTML = `<span class="text-slate-500">저장된 Gemini API 키로 내 체중·체지방·골격근·BMR 추세와 수분/단백질 루틴을 종합 분석해 드립니다.</span>`;
    return;
  }
  box.innerHTML = `
    <div class="flex items-center justify-between text-[10px] font-bold text-indigo-500 mb-1.5">
      <span>✨ AI 체성분 코멘트 (${escapeHtml(cached.modelName || 'Gemini')})</span>
      <span>${escapeHtml(cached.updatedAt || '')}</span>
    </div>
    <div class="text-xs text-slate-700 leading-relaxed whitespace-pre-line">${escapeHtml(cached.text)}</div>`;
}

async function runBodyAiOpinion() {
  const sortedBody = getSortedBodyLogs();
  if (sortedBody.length < 2) {
    showToast('AI 분석을 위해 체중 기록이 최소 2건 이상 필요합니다.', 'error');
    return;
  }
  const btn = document.getElementById('btn-body-ai-opinion');
  const box = document.getElementById('body-ai-opinion-box');
  if (btn) { btn.disabled = true; btn.textContent = '✨ 분석 중...'; }
  if (box) box.innerHTML = `<span class="text-indigo-600 font-bold">✨ AI가 내 체성분 추세를 분석하고 있습니다...</span>`;

  try {
    const analyzed = analyzeBodyLogsWithAnomalyFilter(sortedBody);
    const first = sortedBody[0];
    const latest = sortedBody[sortedBody.length - 1];
    const recent = analyzed.slice(-10).map(b => {
      const h = getHabitForDate(b.date);
      return `${b.date}: 체중 ${b.weight}kg${b.effBodyFat != null ? `, 체지방 ${b.effBodyFat}kg` : ''}${b.effMuscle != null ? `, 골격근 ${b.effMuscle}kg` : ''}${b.effBmr != null ? `, BMR ${b.effBmr}` : ''}${h.water ? `, 수분 ${h.water}mL` : ''}${h.protein ? `, 단백질 ${h.protein}g` : ''}`;
    }).join('\n');

    const prompt = [
      '당신은 마운자로(터제파타이드) 사용자의 체성분 데이터를 객관적이고 현실적으로 분석하는 코치입니다.',
      '과도한 칭찬보다 숫자 기반의 팩트와 실전 조언을 한국어로 4~5줄 이내로 간결하게 작성하세요. (마크다운 기호 ** 나 # 없이 깔끔한 줄바꿈과 • 불릿만 사용)',
      '',
      `[프로필] 성별: ${state.profile.gender === 'female' ? '여성' : '남성'}, 키: ${state.profile.height || '미입력'}cm, 목표체중: ${state.goalWeight || '미입력'}kg`,
      `[누적 변화] 시작(${first.date}) ${first.weight}kg -> 최신(${latest.date}) ${latest.weight}kg (변화 ${(latest.weight - first.weight).toFixed(1)}kg)`,
      `[최근 기록(최대 10건)]\n${recent}`,
      '',
      '다음 3가지를 짧게 짚어주세요:',
      '1) 현재 감량 흐름 및 지방 vs 근육 보존 평가',
      '2) 최근 정체/반등 또는 수분·단백질 측면의 체크포인트',
      '3) 이번 주 실천할 구체적 행동 1~2가지 (의료 처방 지시 금지)'
    ].join('\n');

    const { text, modelName } = await callGeminiAPI({
      contents: [{ role: 'user', parts: [{ text: prompt }] }]
    });
    saveCachedAiOpinion(AI_OPINION_STORAGE.BODY, text.trim(), modelName);
    renderBodyAiOpinionBox();
    showToast('AI 체성분 의견 분석이 완료되었습니다!');
  } catch (err) {
    if (err.code === 'NO_KEY') {
      showToast('먼저 아래 [AI 인식용 키 설정]에서 Gemini API 키를 저장해 주세요.', 'error');
      document.getElementById('api-key-box')?.classList.remove('hidden');
    } else {
      showToast(`AI 분석 실패: ${err.message}`, 'error');
    }
    renderBodyAiOpinionBox();
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '✨ AI 의견 받기'; }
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
      showToast('체성분 탭의 [AI 인식용 키 설정]에서 Gemini API 키를 먼저 저장해 주세요.', 'error');
    } else {
      showToast(`AI 분석 실패: ${err.message}`, 'error');
    }
    renderSimAiOpinionBox();
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '✨ AI 분석'; }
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
  const apiKey = getStoredGeminiApiKey();
  if (!apiKey) {
    if (autoFallback) await runOfflineOCR();
    else setAiScanStatus('error', '저장된 Gemini API 키가 없습니다. 내장 OCR을 사용하거나 키를 등록해 주세요.');
    return;
  }
  const ocrBtn = document.getElementById('btn-ocr-scan'), btn = document.getElementById('btn-ai-scan');
  if (btn) { btn.disabled = true; btn.textContent = 'AI 분석 중...'; }
  if (ocrBtn) ocrBtn.disabled = true;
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
    if (btn) { btn.disabled = false; btn.textContent = '✨ AI 정밀 인식'; }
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
  document.getElementById('profile-height-input').value = h != null ? h : '';
  document.getElementById('profile-goal-input').value = goal != null ? goal : '';

  const latest = sortedBody.length > 0 ? sortedBody[sortedBody.length - 1] : null;
  const first = sortedBody.length > 0 ? sortedBody[0] : null;
  const stdW = calcStandardWeight(h, state.profile.gender);
  document.getElementById('profile-std-weight').textContent = stdW != null ? `${stdW}kg` : '키 입력 필요';
  document.getElementById('btn-apply-std-goal').classList.toggle('hidden', stdW == null);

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

function renderBodySummaryReport(sortedBody, analyzedBody) {
  const card = document.getElementById('body-report-card');
  const grid = document.getElementById('body-report-grid');
  if (!card || !grid || !sortedBody || sortedBody.length < 2) {
    if (card) card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  const first = sortedBody[0], latest = sortedBody[sortedBody.length - 1];
  const wD = Number((latest.weight - first.weight).toFixed(1));
  const vF = analyzedBody.filter(b => b.effBodyFat != null);
  const fD = vF.length >= 2 ? Number((vF[vF.length - 1].effBodyFat - vF[0].effBodyFat).toFixed(1)) : null;
  const vM = analyzedBody.filter(b => b.effMuscle != null);
  const mD = vM.length >= 2 ? Number((vM[vM.length - 1].effMuscle - vM[0].effMuscle).toFixed(1)) : null;

  grid.innerHTML = `
    <div class="rounded-xl bg-slate-50 border p-3"><span class="text-[10px] font-bold text-slate-500 block">누적 체중 변화</span><span class="text-base font-extrabold ${wD <= 0 ? 'text-emerald-600' : 'text-rose-600'}">${wD > 0 ? '+' : ''}${wD} kg</span></div>
    <div class="rounded-xl bg-rose-50/60 border p-3"><span class="text-[10px] font-bold text-slate-500 block">순수 체지방 변화</span><span class="text-base font-extrabold text-rose-600">${fD != null ? `${fD > 0 ? '+' : ''}${fD} kg` : '-'}</span></div>
    <div class="rounded-xl bg-emerald-50/60 border p-3"><span class="text-[10px] font-bold text-slate-500 block">골격근량 변화</span><span class="text-base font-extrabold text-emerald-700">${mD != null ? `${mD > 0 ? '+' : ''}${mD} kg` : '-'}</span></div>
    <div class="rounded-xl bg-indigo-50/70 border p-3"><span class="text-[10px] font-bold text-slate-500 block">누적 경과일</span><span class="text-base font-extrabold text-indigo-700">${Math.max(1, Math.round(diffDays(latest.date, first.date)))}일차</span></div>`;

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

function downloadBodyReportCardPng() {
  try {
    const sortedBody = getSortedBodyLogs();
    if (sortedBody.length < 2) {
      showToast('인증 카드를 만들려면 체중 기록이 최소 2건 이상 필요합니다.', 'error');
      return;
    }

    const analyzed = analyzeBodyLogsWithAnomalyFilter(sortedBody);
    const sortedInj = getSortedInjections();
    const first = sortedBody[0];
    const latest = sortedBody[sortedBody.length - 1];
    const daysElapsed = Math.max(1, Math.round(diffDays(latest.date, first.date)) + 1);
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

    const W = 1080, H = 1350;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const fontBase = '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

    // 1. 배경 그라데이션 (세련된 다크 인디고 카드)
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#0f172a');
    bgGrad.addColorStop(0.52, '#1e1b4b');
    bgGrad.addColorStop(1, '#312e81');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 배경 장식 원형 글로우
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#6366f1';
    ctx.beginPath(); ctx.arc(920, 180, 290, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#10b981';
    ctx.beginPath(); ctx.arc(140, 1180, 260, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 2. 상단 브랜드 배지 & 기간 표시
    drawCanvasRoundRect(ctx, 72, 72, 230, 56, 28);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.fillStyle = '#e0e7ff';
    ctx.font = `800 26px ${fontBase}`;
    ctx.textAlign = 'left';
    ctx.fillText('💉 마즌자로 리포트', 98, 110);

    ctx.fillStyle = '#a5b4fc';
    ctx.font = `700 24px ${fontBase}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${first.date} ~ ${latest.date}`, W - 72, 108);

    // 3. 메인 타이틀
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 54px ${fontBase}`;
    ctx.fillText(`${daysElapsed}일간의 변화 기록`, 72, 215);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = `600 26px ${fontBase}`;
    const subInfo = sortedInj.length > 0
      ? `누적 ${weeksElapsed}주차 · 총 ${sortedInj.length}회 투약 기록 · 기본 ${state.regimen.dose}mg / ${state.regimen.interval}일 주기`
      : `누적 ${weeksElapsed}주차 · 총 ${sortedBody.length}일 체성분 기록`;
    ctx.fillText(subInfo, 72, 262);

    // 4. 핵심 체중 변화 대형 히어로 카드
    drawCanvasRoundRect(ctx, 72, 310, W - 144, 270, 32);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#c7d2fe';
    ctx.font = `700 26px ${fontBase}`;
    ctx.fillText('누적 체중 변화', 112, 368);

    const wSign = wDelta > 0 ? '+' : '';
    ctx.fillStyle = wDelta <= 0 ? '#34d399' : '#fb7185';
    ctx.font = `900 96px ${fontBase}`;
    ctx.fillText(`${wSign}${wDelta} kg`, 110, 480);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 32px ${fontBase}`;
    ctx.fillText(`시작 ${first.weight.toFixed(1)}kg  →  현재 ${latest.weight.toFixed(1)}kg`, 112, 542);

    // 목표 체중 진행률 배지 (설정된 경우)
    if (state.goalWeight != null && first.weight > state.goalWeight) {
      const pct = Math.max(0, Math.min(100, Math.round(((first.weight - latest.weight) / (first.weight - state.goalWeight)) * 100)));
      drawCanvasRoundRect(ctx, W - 310, 355, 200, 62, 18);
      ctx.fillStyle = 'rgba(52, 211, 153, 0.2)';
      ctx.fill();
      ctx.fillStyle = '#6ee7b7';
      ctx.font = `800 26px ${fontBase}`;
      ctx.textAlign = 'center';
      ctx.fillText(`목표 ${pct}% 달성`, W - 210, 396);
      ctx.textAlign = 'left';
    }

    // 5. 체성분 3대 지표 미니 카드 (체지방 / 골격근 / 투약 횟수)
    const cards = [
      {
        label: '순수 체지방 변화',
        val: fDelta != null ? `${fDelta > 0 ? '+' : ''}${fDelta} kg` : '기록 대기',
        color: fDelta != null && fDelta <= 0 ? '#fb7185' : '#f8fafc'
      },
      {
        label: '골격근량 변화',
        val: mDelta != null ? `${mDelta > 0 ? '+' : ''}${mDelta} kg` : '기록 대기',
        color: mDelta != null && mDelta >= 0 ? '#34d399' : '#fcd34d'
      },
      {
        label: '누적 투약 / 경과',
        val: sortedInj.length > 0 ? `${sortedInj.length}회 · ${daysElapsed}일` : `${daysElapsed}일차`,
        color: '#a5b4fc'
      }
    ];

    const cardW = (W - 144 - 36) / 3;
    cards.forEach((c, idx) => {
      const cx = 72 + idx * (cardW + 18);
      drawCanvasRoundRect(ctx, cx, 610, cardW, 165, 24);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#cbd5e1';
      ctx.font = `700 22px ${fontBase}`;
      ctx.fillText(c.label, cx + 26, 662);

      ctx.fillStyle = c.color;
      ctx.font = `900 38px ${fontBase}`;
      ctx.fillText(c.val, cx + 26, 728);
    });

    // 6. 체중 추세 미니 스파크라인 그래프 카드
    const chartX = 72, chartY = 810, chartW = W - 144, chartH = 350;
    drawCanvasRoundRect(ctx, chartX, chartY, chartW, chartH, 28);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 24px ${fontBase}`;
    ctx.fillText('📉 체중 감량 흐름 그래프', chartX + 34, chartY + 50);

    const pts = sortedBody.slice(-40);
    const weights = pts.map(p => p.weight);
    const minW = Math.min(...weights);
    const maxW = Math.max(...weights);
    const rangeW = Math.max(0.5, maxW - minW);

    const padL = 44, padR = 44, padT = 84, padB = 56;
    const plotW = chartW - padL - padR;
    const plotH = chartH - padT - padB;

    const coords = pts.map((p, i) => ({
      x: chartX + padL + (pts.length === 1 ? plotW / 2 : (i / (pts.length - 1)) * plotW),
      y: chartY + padT + ((maxW - p.weight) / rangeW) * plotH,
      weight: p.weight,
      date: p.date
    }));

    // 영역 채우기
    const areaGrad = ctx.createLinearGradient(0, chartY + padT, 0, chartY + padT + plotH);
    areaGrad.addColorStop(0, 'rgba(52, 211, 153, 0.38)');
    areaGrad.addColorStop(1, 'rgba(52, 211, 153, 0.0)');
    ctx.beginPath();
    coords.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.lineTo(coords[coords.length - 1].x, chartY + padT + plotH);
    ctx.lineTo(coords[0].x, chartY + padT + plotH);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    // 추세선
    ctx.beginPath();
    coords.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // 시작/끝 포인트 강조
    [coords[0], coords[coords.length - 1]].forEach(pt => {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 4;
      ctx.stroke();
    });

    // 시작/끝 날짜 라벨
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 20px ${fontBase}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${formatShortDate(pts[0].date)} (${pts[0].weight}kg)`, chartX + padL, chartY + chartH - 20);
    ctx.textAlign = 'right';
    ctx.fillText(`${formatShortDate(pts[pts.length - 1].date)} (${pts[pts.length - 1].weight}kg)`, chartX + chartW - padR, chartY + chartH - 20);

    // 7. 하단 워터마크 푸터
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e0e7ff';
    ctx.font = `800 28px ${fontBase}`;
    ctx.fillText('마즌자로 · 마운자로 체내농도 & 체성분 트래커', W / 2, 1245);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 22px ${fontBase}`;
    ctx.fillText('https://majeunjaro.github.io', W / 2, 1286);

    // PNG 다운로드
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `마즌자로_감량인증_${latest.date}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('📸 감량 인증 카드 이미지(.png)가 저장되었습니다!');
  } catch (err) {
    console.error('Report card PNG error:', err);
    showToast('인증 카드 생성 중 오류가 발생했습니다.', 'error');
  }
}

function setGoalWeight(v) { const n = parseFloat(v); state.goalWeight = (!isNaN(n) && n > 20 && n < 250) ? Number(n.toFixed(1)) : null; saveAll(); renderBody(); }
function setBodyGroup(g) { state.bodyGroup = g; state.zoomLevel = 1; state.zoomPan = 1; renderBody(); }
function setBodyAgg(a) { state.bodyAgg = a; renderBody(); }
function setBodyRange(r) { state.bodyRange = r; state.zoomLevel = 1; state.zoomPan = 1; renderBody(); }
function setBodyFocus(f) { state.bodyFocus = f; renderBody(); }
function toggleConcOverlay(v) { state.showConcOverlay = v; renderBody(); }
function toggleTrendLine(v) { state.showTrendLine = v; renderBody(); }
function toggleGoalLine(v) { state.showGoalLine = v; renderBody(); }
function loadMoreBodyLogs() { state.visibleBodyCount += 30; renderBody(); }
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
  const pad = unit === 'kcal' ? Math.max(25, Math.ceil((maxV - minV) * 0.15)) : Math.max(0.8, Number(((maxV - minV) * 0.15).toFixed(1)));
  return {
    min: unit === 'kcal' ? Math.floor((minV - pad) / 10) * 10 : Number((minV - pad).toFixed(1)),
    max: unit === 'kcal' ? Math.ceil((maxV + pad) / 10) * 10 : Number((maxV + pad).toFixed(1))
  };
}

function buildBodyChartConfig(sliced, isFs, disableAnim = false) {
  const labels = sliced.map(d => d.label), datasets = [], ptR = sliced.length <= 25 ? (isFs ? 4.5 : 3.5) : 0;
  const scales = { x: { ticks: { font: { size: 10 }, maxTicksLimit: isFs ? 18 : 10 }, grid: { display: false } } };
  const focus = state.bodyFocus;

  if (focus === 'weight') {
    const vals = sliced.map(d => d.weight), b = computeNiceBounds(vals, (state.showGoalLine && state.goalWeight != null) ? [state.goalWeight] : [], 'kg');
    scales.yMain = { position: 'left', min: b.min, max: b.max, ticks: { font: { size: 10 }, callback: v => `${v}kg` } };
    datasets.push({ label: '체중 (kg)', data: vals, yAxisID: 'yMain', borderColor: '#0f172a', borderWidth: 2.5, spanGaps: true, tension: 0.25, pointRadius: ptR });
    if (state.showTrendLine && state.bodyGroup === 'day' && vals.length >= 4) datasets.push({ label: '7일 추세선', data: calcMovingAvg(vals, 7), yAxisID: 'yMain', borderColor: '#10b981', borderWidth: 2, borderDash: [5, 4], pointRadius: 0 });
    if (state.showGoalLine && state.goalWeight != null) datasets.push({ label: `🎯 목표 (${state.goalWeight}kg)`, data: labels.map(() => state.goalWeight), yAxisID: 'yMain', borderColor: '#7c3aed', borderWidth: 2, borderDash: [6, 4], pointRadius: 0 });
  } else if (focus === 'bodyFat') {
    const vals = sliced.map(d => d.bodyFat), b = computeNiceBounds(vals, [], 'kg');
    scales.yMain = { position: 'left', min: b.min, max: b.max, ticks: { font: { size: 10 }, callback: v => `${v}kg` } };
    datasets.push({ label: '체지방량 (kg)', data: vals, yAxisID: 'yMain', borderColor: '#e11d48', backgroundColor: 'rgba(225,29,72,0.12)', fill: true, borderWidth: 2.5, spanGaps: true, pointRadius: ptR });
  } else if (focus === 'muscle') {
    const vals = sliced.map(d => d.muscle), b = computeNiceBounds(vals, [], 'kg');
    scales.yMain = { position: 'left', min: b.min, max: b.max, ticks: { font: { size: 10 }, callback: v => `${v}kg` } };
    datasets.push({ label: '골격근량 (kg)', data: vals, yAxisID: 'yMain', borderColor: '#059669', backgroundColor: 'rgba(5,150,105,0.12)', fill: true, borderWidth: 2.5, spanGaps: true, pointRadius: ptR });
  } else if (focus === 'bmr') {
    const vals = sliced.map(d => d.bmr), b = computeNiceBounds(vals, [], 'kcal');
    scales.yMain = { position: 'left', min: b.min, max: b.max, ticks: { font: { size: 10 } } };
    datasets.push({ label: '기초대사량 (kcal)', data: vals, yAxisID: 'yMain', borderColor: '#d97706', backgroundColor: 'rgba(217,119,6,0.12)', fill: true, borderWidth: 2.5, spanGaps: true, pointRadius: ptR });
  } else {
    const wV = sliced.map(d => d.weight), fV = sliced.map(d => d.bodyFat), bW = computeNiceBounds(wV, [], 'kg'), bF = computeNiceBounds(fV, [], 'kg');
    scales.yMain = { position: 'left', min: bW.min, max: bW.max, ticks: { font: { size: 10 }, callback: v => `${v}kg` } };
    scales.yRight = { position: 'right', min: bF.min, max: bF.max, grid: { drawOnChartArea: false }, ticks: { font: { size: 10 }, color: '#e11d48', callback: v => `${v}kg` } };
    datasets.push({ label: '체중 (kg)', data: wV, yAxisID: 'yMain', borderColor: '#0f172a', borderWidth: 2.5, spanGaps: true, pointRadius: ptR });
    datasets.push({ label: '체지방량 (kg)', data: fV, yAxisID: 'yRight', borderColor: '#e11d48', borderWidth: 2.2, spanGaps: true, pointRadius: ptR });
  }

  if (state.showConcOverlay && focus !== 'dual') {
    const cV = sliced.map(d => d.conc);
    if (cV.some(v => v != null && v > 0)) {
      scales.yConc = { position: 'right', beginAtZero: true, grid: { drawOnChartArea: false }, ticks: { font: { size: 10 }, color: '#6366f1', callback: v => `${v}mg` } };
      datasets.push({ label: '체내 농도 (mg)', data: cV, yAxisID: 'yConc', borderColor: '#6366f1', backgroundColor: 'rgba(99,102,241,0.12)', fill: true, borderWidth: 1.5, pointRadius: 0 });
    }
  }
  return { type: 'line', data: { labels, datasets }, options: { animation: disableAnim ? false : undefined, responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales } };
}

function renderBody(disableAnim = false) {
  renderBodyTagPicker();
  const sortedBody = getSortedBodyLogs();
  const analyzedBody = analyzeBodyLogsWithAnomalyFilter(sortedBody);
  const sortedInj = getSortedInjections();
  renderBodyProfile(sortedBody);
  renderBodySummaryReport(sortedBody, analyzedBody);

  let filtered = analyzedBody;
  if (state.bodyRange !== 'all' && analyzedBody.length > 0) {
    filtered = analyzedBody.filter(b => b.date >= addDays(analyzedBody[analyzedBody.length - 1].date, -Number(state.bodyRange)));
  }
  const grouped = aggregateBodyData(filtered, sortedInj, state.bodyGroup, state.bodyAgg);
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
          <button onclick="deleteHabitLog('${log.date}')" class="px-2 py-1 text-xs font-bold text-slate-400 hover:text-rose-600 self-end sm:self-center">삭제</button>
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
              ${log.inbodyAnomaly ? `<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold">⚠️ 인바디 오류 제외 (체중만 반영)</span>` : ''}
            </div>
            <div class="flex flex-wrap gap-x-2.5 mt-1 text-xs">
              <span class="font-extrabold">체중 ${log.weight}kg</span>
              ${showFat ? `<span class="text-rose-600 font-semibold">지방 ${log.effBodyFat}kg</span>` : ''}
              ${showMuscle ? `<span class="text-emerald-600 font-semibold">근육 ${log.effMuscle}kg</span>` : ''}
              ${showBmr ? `<span class="text-amber-600 font-semibold">BMR ${log.effBmr}</span>` : ''}
            </div>
            ${hBadges ? `<div class="flex flex-wrap gap-1.5 mt-1.5">${hBadges}</div>` : ''}
          </div>
        </div>
        <button onclick="deleteBodyLog('${log.id}')" class="px-2 py-1 text-xs font-bold text-slate-400 hover:text-rose-600 self-end sm:self-center">삭제</button>
      </div>`;
  }).join('');
  moreBtn.classList.toggle('hidden', merged.length <= state.visibleBodyCount);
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
      const dateStr = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      return { dateStr, ts: new Date(y, mo - 1, d, hh, mm, ss).getTime() };
    }
  }
  return null;
}

function detectColumnsFromHeader(headers) {
  const raw = headers.map(h => String(h ?? '').trim());
  const norm = raw.map(h => h.replace(/[\uFEFF\s()\[\]{}\-_]/g, '').toLowerCase());
  const isSkipGeneral = idx =>
    /목표|기준|표준|이상|조절|적정|권장|내장|피하|복부|goal|target|ideal|control|visceral|subcutaneous/.test(raw[idx]) ||
    /목표|기준|표준|이상|조절|적정|권장|내장|피하|복부|goal|target|ideal|control|visceral|subcutaneous/.test(norm[idx]);

  const findIdx = (pats, extraSkipFn = null) =>
    norm.findIndex((h, idx) => h && !isSkipGeneral(idx) && (!extraSkipFn || !extraSkipFn(raw[idx], h)) && pats.some(p => p.test(h)));

  // 체중 열: 제지방체중/체수분 등 제외하고 정확한 체중/몸무게 우선 매칭
  const skipWeight = (r, n) => /제지방|수분|근육|지방|fatfree|lean|water/.test(r) || /제지방|수분|근육|지방|fatfree|lean|water/.test(n);
  let wCol = findIdx([/^(몸무게|체중|weight)(kg)?$/], skipWeight);
  if (wCol === -1) wCol = findIdx([/몸무게|체중|weight/], skipWeight);

  // 체지방량(kg) 열: %, 률, 율 제외
  const skipFatMass = (r, n) => /%|률|율|rate|ratio|pbf/.test(r) || /%|률|율|rate|ratio|pbf/.test(n);
  let fatMassCol = findIdx([/^(체지방량|지방량|bodyfatmass|fatmass)(kg)?$/], skipFatMass);
  if (fatMassCol === -1) fatMassCol = findIdx([/체지방량|지방량|fatmass/], skipFatMass);

  // 체지방률(%) 열
  let fatPctCol = findIdx([/체지방률|체지방율|지방률|bodyfatrate|fatrate|fat%|pbf/]);
  if (fatPctCol === -1 && fatMassCol === -1) fatPctCol = findIdx([/체지방|bodyfat/]);

  // 골격근량(kg) 열: 골격근 우선, 지수(SMI)/%/률 제외
  const skipMuscle = (r, n) => /%|률|율|지수|smi|rate|ratio/.test(r) || /%|률|율|지수|smi|rate|ratio/.test(n);
  let muscleCol = findIdx([/골격근량|골격근|skeletalmuscle|smm/], skipMuscle);
  if (muscleCol === -1) muscleCol = findIdx([/근육량|musclemass/], skipMuscle);

  return {
    dateCol: norm.findIndex(h => h && [/측정시간|측정일시|측정일|기록일|시간|날짜|일자|date|time/].some(p => p.test(h))),
    weightCol: wCol,
    fatMassCol,
    fatPctCol,
    muscleCol,
    bmrCol: findIdx([/기초대사량|기초대사|bmr|basal/])
  };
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

    let fat = colMap.fatMassCol !== -1 ? parseNumCell(row[colMap.fatMassCol]) : null;
    if ((fat === null || fat <= 0) && colMap.fatPctCol !== -1) {
      const pct = parseNumCell(row[colMap.fatPctCol]);
      if (pct !== null && pct > 0 && pct < 80) fat = Number(((w * pct) / 100).toFixed(1));
    }
    const muscle = colMap.muscleCol !== -1 ? parseNumCell(row[colMap.muscleCol]) : null;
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

  // 전체 기간 체지방량 중앙값 기반 2차 이상치 필터링 (±10kg 이상 급락/급등 차단)
  const list = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  const validFats = list.filter(x => x.bodyFat != null).map(x => x.bodyFat);
  const medFat = validFats.length >= 3 ? calcMedian(validFats) : null;

  let anomalyCount = 0;
  const cleaned = list.map(rec => {
    let filtered = rec.inbodyFiltered;
    if (!filtered && medFat != null && rec.bodyFat != null && Math.abs(rec.bodyFat - medFat) >= 10) {
      filtered = true;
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
        const colMap = detectColumnsFromHeader(headers);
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
  return { sheetName: firstSheet, rawRows, rows: rawRows, isTransposed: false, headerRowIdx: 0, headers, colMap: detectColumnsFromHeader(headers), records: [], rawCount: 0, anomalyCount: 0, showMapper: true };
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
  state.excel.headerRowIdx = rowIdx;
  state.excel.headers = (state.excel.rows[rowIdx] || []).map((h, idx) => String(h ?? '').trim() || `열 ${idx + 1}`);
  state.excel.colMap = detectColumnsFromHeader(state.excel.headers, ex.rows.slice(rowIdx + 1, rowIdx + 12)); recalculateExcelRecords(); renderExcelModal();
}

function toggleExcelMapper() { if (!state.excel) return; state.excel.showMapper = !state.excel.showMapper; renderExcelModal(); }

function changeExcelHeaderRow(rowIdx) {
  if (!state.excel) return;
  state.excel.headerRowIdx = rowIdx;
  state.excel.headers = (state.excel.rows[rowIdx] || []).map((h, idx) => String(h ?? '').trim() || `열 ${idx + 1}`);
  state.excel.colMap = detectColumnsFromHeader(state.excel.headers); recalculateExcelRecords(); renderExcelModal();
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
