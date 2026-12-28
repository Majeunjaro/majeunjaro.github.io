// ===== 마즌자로 운동 트래커 (내장 운동 DB + 체중/신장/BMR 기반 칼로리 + 삼성/애플 헬스 AI 캡처 인식 + AI 코칭) =====

const WORKOUT_AI_CACHE_KEY = 'mj_workout_ai_cache_v1';
let workoutImageDraft = null;
let isAnalyzingWorkoutImg = false;
let isRunningWorkoutAi = false;
let selectedWorkoutDbItem = null;
let activeMealsSubtab = 'meals';

// 기본 내장 한국어 운동 DB (~46종, 표준 MET 값 기반)
const BUILTIN_WORKOUT_DB = [
  // 유산소
  { name: '가볍게 걷기 (산책)', category: '유산소', met: 3.0, isStrength: false },
  { name: '빠르게 걷기 (파워워킹)', category: '유산소', met: 4.3, isStrength: false },
  { name: '러닝머신 걷기 (경사 인클라인)', category: '유산소', met: 6.0, isStrength: false },
  { name: '조깅 (천천히 달리기)', category: '유산소', met: 7.0, isStrength: false },
  { name: '러닝 (보통 속도, 8~9km/h)', category: '유산소', met: 9.0, isStrength: false },
  { name: '러닝 (빠른 속도, 10km/h+)', category: '유산소', met: 10.5, isStrength: false },
  { name: '인터벌 러닝 (HIIT)', category: '유산소', met: 11.0, isStrength: false },
  { name: '실내 자전거 (가볍게)', category: '유산소', met: 4.8, isStrength: false },
  { name: '실내 자전거 (보통~강하게)', category: '유산소', met: 7.5, isStrength: false },
  { name: '스피닝', category: '유산소', met: 8.5, isStrength: false },
  { name: '야외 자전거 타기', category: '유산소', met: 6.8, isStrength: false },
  { name: '계단 오르기 (천국의 계단)', category: '유산소', met: 8.8, isStrength: false },
  { name: '등산 (가벼운 둘레길)', category: '유산소', met: 5.3, isStrength: false },
  { name: '등산 (일반 산행)', category: '유산소', met: 6.5, isStrength: false },
  { name: '수영 (자유형·평영 보통)', category: '유산소', met: 7.0, isStrength: false },
  { name: '아쿠아로빅 (수중걷기)', category: '유산소', met: 4.0, isStrength: false },
  { name: '줄넘기 (보통 속도)', category: '유산소', met: 10.0, isStrength: false },
  { name: '일립티컬 (크로스트레이너)', category: '유산소', met: 5.0, isStrength: false },
  { name: '로잉머신', category: '유산소', met: 7.0, isStrength: false },
  { name: '에어로빅·댄스 피트니스', category: '유산소', met: 6.5, isStrength: false },
  { name: '줌바 댄스', category: '유산소', met: 7.2, isStrength: false },
  { name: '복싱·킥복싱 (샌드백)', category: '유산소', met: 8.0, isStrength: false },

  // 근력
  { name: '웨이트 트레이닝 (일반)', category: '근력', met: 5.0, isStrength: true },
  { name: '웨이트 트레이닝 (고강도)', category: '근력', met: 6.0, isStrength: true },
  { name: '하체 근력 운동 (스쿼트·런지)', category: '근력', met: 5.8, isStrength: true },
  { name: '상체 근력 운동 (가슴·등·어깨)', category: '근력', met: 4.8, isStrength: true },
  { name: '팔·어깨 집중 근력', category: '근력', met: 4.0, isStrength: true },
  { name: '코어·복근 운동 (플랭크·크런치)', category: '근력', met: 3.8, isStrength: true },
  { name: '맨몸 운동 (푸시업·풀업)', category: '근력', met: 5.0, isStrength: true },
  { name: '서킷 트레이닝 (전신 근력)', category: '근력', met: 7.5, isStrength: true },
  { name: '크로스핏', category: '근력', met: 9.0, isStrength: true },
  { name: '케틀벨 운동', category: '근력', met: 6.8, isStrength: true },
  { name: '밴드 근력 운동 (홈트)', category: '근력', met: 3.5, isStrength: true },
  { name: 'PT (퍼스널 트레이닝)', category: '근력', met: 5.5, isStrength: true },

  // 유연성 · 회복
  { name: '필라테스 (기구/매트)', category: '유연성', met: 3.5, isStrength: true },
  { name: '요가 (하타·릴렉스)', category: '유연성', met: 2.5, isStrength: false },
  { name: '요가 (빈야사·파워)', category: '유연성', met: 4.0, isStrength: false },
  { name: '스트레칭·폼롤러', category: '유연성', met: 2.3, isStrength: false },

  // 구기 · 스포츠
  { name: '배드민턴', category: '구기/스포츠', met: 5.5, isStrength: false },
  { name: '테니스 (단식)', category: '구기/스포츠', met: 7.3, isStrength: false },
  { name: '탁구', category: '구기/스포츠', met: 4.0, isStrength: false },
  { name: '골프 (필드 라운딩)', category: '구기/스포츠', met: 4.3, isStrength: false },
  { name: '클라이밍 (볼더링)', category: '구기/스포츠', met: 6.5, isStrength: true },
  { name: '축구·풋살', category: '구기/스포츠', met: 8.0, isStrength: false },
  { name: '농구', category: '구기/스포츠', met: 6.5, isStrength: false },

  // 일상 활동
  { name: '청소·집안일 (활동적)', category: '일상', met: 3.3, isStrength: false },
];

function getWorkoutLogsMap() {
  if (!state.workoutLogs || typeof state.workoutLogs !== 'object') state.workoutLogs = {};
  return state.workoutLogs;
}

function getWorkoutsForDate(dateStr) {
  const map = getWorkoutLogsMap();
  return Array.isArray(map[dateStr]) ? map[dateStr] : [];
}

function getLatestBodyMetricsForWorkout() {
  const sorted = (typeof getSortedBodyLogs === 'function' ? getSortedBodyLogs() : (state.bodyLogs || []).slice().sort((a, b) => a.date.localeCompare(b.date)));
  const latest = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  const weight = latest && Number(latest.weight) > 0 ? Number(latest.weight) : 70;
  const height = Number(state.profile?.height) > 0 ? Number(state.profile.height) : null;
  const bmrRaw = latest && Number(latest.bmr) > 0 ? Number(latest.bmr) : null;
  const muscle = latest && Number(latest.muscle) > 0 ? Number(latest.muscle) : null;
  const hasRealWeight = Boolean(latest && Number(latest.weight) > 0);
  return { weight, height, bmr: bmrRaw, muscle, hasRealWeight };
}

// 기록된 체중·신장·기초대사량(BMR) 기반 소모 칼로리 추정 (kcal)
// BMR이 있으면 (BMR / 24)를 1MET 안정 시 대사량으로 활용해 더 개인화!
function calcWorkoutCalories(met, minutes) {
  const m = Math.max(0, Number(met) || 4.0);
  const mins = Math.max(0, Number(minutes) || 0);
  if (mins === 0) return 0;
  const info = getLatestBodyMetricsForWorkout();
  let kcalPerHour;
  if (info.bmr && info.bmr >= 800 && info.bmr <= 3500) {
    kcalPerHour = (info.bmr / 24) * m;
  } else {
    kcalPerHour = m * info.weight * 1.05; // 표준 MET 근사 (1 MET ≈ 1.05 kcal/kg/hr)
  }
  return Math.max(1, Math.round(kcalPerHour * (mins / 60)));
}

function getWorkoutAiCache() {
  try {
    return JSON.parse(localStorage.getItem(WORKOUT_AI_CACHE_KEY) || '{}') || {};
  } catch (_) {
    return {};
  }
}

function saveWorkoutAiCache(cache) {
  try {
    localStorage.setItem(WORKOUT_AI_CACHE_KEY, JSON.stringify(cache));
  } catch (_) {}
}

// ===== 식단 · 운동 내부 서브탭 전환 =====
function switchMealsSubtab(subtab) {
  activeMealsSubtab = subtab === 'workouts' ? 'workouts' : 'meals';
  const mealsPane = document.getElementById('meals-subtab-meals');
  const workoutsPane = document.getElementById('meals-subtab-workouts');
  const mealsBtn = document.getElementById('meals-subtab-btn-meals');
  const workoutsBtn = document.getElementById('meals-subtab-btn-workouts');

  if (mealsPane) mealsPane.classList.toggle('hidden', activeMealsSubtab !== 'meals');
  if (workoutsPane) workoutsPane.classList.toggle('hidden', activeMealsSubtab !== 'workouts');

  const activeCls = 'py-2.5 sm:py-3 px-4 rounded-xl text-[13px] sm:text-sm font-extrabold whitespace-nowrap transition-all bg-white text-slate-900 shadow-sm text-center';
  const idleCls = 'py-2.5 sm:py-3 px-4 rounded-xl text-[13px] sm:text-sm font-bold whitespace-nowrap transition-all text-slate-500 hover:text-slate-800 text-center';
  if (mealsBtn) mealsBtn.className = activeMealsSubtab === 'meals' ? activeCls : idleCls;
  if (workoutsBtn) workoutsBtn.className = activeMealsSubtab === 'workouts' ? activeCls : idleCls;

  if (activeMealsSubtab === 'workouts') renderWorkoutsSection();
  else if (typeof renderMealsSection === 'function') renderMealsSection();
}

function openWorkoutsTabDirect() {
  if (typeof switchTab === 'function') switchTab('meals');
  switchMealsSubtab('workouts');
}

// ===== 운동 DB 검색 + AI 자동 추정 =====

let workoutDbExpanded = false;

function toggleWorkoutDbList(forceOpen) {
  const listEl = document.getElementById('workout-db-results');
  const btn = document.getElementById('workout-db-toggle-btn');
  if (!listEl) return;
  workoutDbExpanded = typeof forceOpen === 'boolean' ? forceOpen : !workoutDbExpanded;
  listEl.classList.toggle('hidden', !workoutDbExpanded);
  if (btn) btn.textContent = workoutDbExpanded ? '목록 접기 ▴' : '목록 펼치기 ▾';
}

function onWorkoutSearchInput(val) {
  const q = String(val || '').trim().toLowerCase();
  const listEl = document.getElementById('workout-db-results');
  if (!listEl) return;
  if (q && !workoutDbExpanded) toggleWorkoutDbList(true);

  const cache = getWorkoutAiCache();
  const cachedItems = Object.values(cache);
  const pool = [...BUILTIN_WORKOUT_DB, ...cachedItems];
  const matches = q
    ? pool.filter(it => it.name.toLowerCase().includes(q) || (it.category || '').toLowerCase().includes(q))
    : BUILTIN_WORKOUT_DB.slice(0, 12);

  if (matches.length === 0) {
    listEl.innerHTML = `
      <div class="col-span-full flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs">
        <span class="text-amber-900 font-semibold">내장 DB에 "<strong>${escapeHtml(val)}</strong>" 운동이 없습니다.</span>
        <button type="button" onclick="searchWorkoutWithAI('${escapeHtml(val).replace(/'/g, "\\'")}')" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold whitespace-nowrap">✨ AI로 칼로리 찾기</button>
      </div>`;
    return;
  }

  listEl.innerHTML = matches.slice(0, 12).map((it, idx) => {
    const k30 = calcWorkoutCalories(it.met, 30);
    const k60 = calcWorkoutCalories(it.met, 60);
    const safeName = escapeHtml(it.name).replace(/'/g, "\\'");
    const safeCat = escapeHtml(it.category || '기타').replace(/'/g, "\\'");
    return `
      <button type="button" onclick="selectWorkoutFromDb('${safeName}', ${Number(it.met)}, '${safeCat}', ${it.isStrength ? 'true' : 'false'})"
        class="text-left p-2.5 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/50 transition-colors">
        <div class="flex items-center justify-between gap-1">
          <span class="text-xs font-extrabold text-slate-900 truncate">${escapeHtml(it.name)}</span>
          <span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md ${it.isStrength ? 'bg-violet-100 text-violet-700' : 'bg-sky-100 text-sky-700'} shrink-0">${escapeHtml(it.category || '기타')}</span>
        </div>
        <div class="text-[10px] text-slate-500 mt-1 font-semibold">30분 약 <strong class="text-slate-800">${k30}</strong>kcal · 1시간 약 <strong class="text-slate-800">${k60}</strong>kcal</div>
      </button>`;
  }).join('');
}

function selectWorkoutFromDb(name, met, category, isStrength) {
  selectedWorkoutDbItem = { name, met: Number(met) || 4.0, category: category || '기타', isStrength: Boolean(isStrength) };
  const nameEl = document.getElementById('workout-name-input');
  const catEl = document.getElementById('workout-type-select');
  const minEl = document.getElementById('workout-min-input');
  const kcalEl = document.getElementById('workout-kcal-input');
  const estBox = document.getElementById('workout-db-estimate-box');
  toggleWorkoutDbList(false);

  if (nameEl) nameEl.value = name;
  if (catEl) catEl.value = isStrength ? 'strength' : 'cardio';
  const mins = Number(minEl?.value) || 30;
  if (minEl && !minEl.value) minEl.value = 30;
  if (kcalEl) kcalEl.value = calcWorkoutCalories(selectedWorkoutDbItem.met, mins);

  const info = getLatestBodyMetricsForWorkout();
  const k30 = calcWorkoutCalories(selectedWorkoutDbItem.met, 30);
  const k60 = calcWorkoutCalories(selectedWorkoutDbItem.met, 60);
  const basisParts = [`체중 ${info.weight}kg`];
  if (info.height) basisParts.push(`신장 ${info.height}cm`);
  if (info.bmr) basisParts.push(`기초대사량 ${info.bmr}kcal`);
  else basisParts.push('표준 MET 공식');

  if (estBox) {
    estBox.classList.remove('hidden');
    estBox.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span class="font-extrabold text-indigo-900">${escapeHtml(name)}</span>
          <span class="text-[10px] font-bold text-indigo-700 ml-1">(MET ${selectedWorkoutDbItem.met})</span>
        </div>
        <span class="text-[10px] text-slate-500 font-semibold">${basisParts.join(' · ')} 기준</span>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 mt-2">
        <button type="button" onclick="addWorkoutMinutes(-10)" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-600 hover:bg-slate-100">-10분</button>
        <button type="button" onclick="addWorkoutMinutes(10)" class="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100">+10분</button>
        <button type="button" onclick="addWorkoutMinutes(30)" class="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100">+30분</button>
        <button type="button" onclick="addWorkoutMinutes(60)" class="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100">+1시간</button>
        <button type="button" onclick="resetWorkoutMinutes()" class="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-[11px] font-bold text-rose-600 hover:bg-rose-50">초기화</button>
        <span class="text-[10px] font-semibold text-slate-500 ml-1">(참고: 30분 약 ${k30} · 1시간 약 ${k60} kcal)</span>
      </div>`;
  }
}

function addWorkoutMinutes(delta) {
  const minEl = document.getElementById('workout-min-input');
  const kcalEl = document.getElementById('workout-kcal-input');
  const cur = Math.max(0, Number(minEl?.value) || 0);
  const next = Math.max(0, cur + Number(delta || 0));
  if (minEl) minEl.value = next;
  if (selectedWorkoutDbItem && kcalEl) {
    kcalEl.value = next > 0 ? calcWorkoutCalories(selectedWorkoutDbItem.met, next) : 0;
  }
}

function resetWorkoutMinutes() {
  const minEl = document.getElementById('workout-min-input');
  const kcalEl = document.getElementById('workout-kcal-input');
  if (minEl) minEl.value = 0;
  if (kcalEl) kcalEl.value = 0;
}

function applyWorkoutQuickMin(mins) {
  addWorkoutMinutes(mins);
}

function onWorkoutMinutesChange() {
  const minEl = document.getElementById('workout-min-input');
  const kcalEl = document.getElementById('workout-kcal-input');
  if (selectedWorkoutDbItem && kcalEl && minEl) {
    const mins = Math.max(0, Number(minEl.value) || 0);
    if (mins > 0) kcalEl.value = calcWorkoutCalories(selectedWorkoutDbItem.met, mins);
  }
}

async function searchWorkoutWithAI(query) {
  window.CloudSync?.trackEvent?.('workout_search_ai');
  const q = String(query || document.getElementById('workout-db-search')?.value || '').trim();
  if (!q) return;
  if (!hasSharedGeminiKey()) {
    if (typeof openMealApiSettings === 'function') openMealApiSettings();
    showToast('구글·카카오 로그인(하루 무료) 또는 개인 Gemini API 키 등록 후 AI 운동 검색을 쓸 수 있어요.', 'error');
    return;
  }
  const cache = getWorkoutAiCache();
  if (cache[q.toLowerCase()]) {
    const it = cache[q.toLowerCase()];
    selectWorkoutFromDb(it.name, it.met, it.category, it.isStrength);
    return;
  }

  try {
    showToast(`AI가 "${q}" 운동 강도를 찾는 중...`);
    const prompt = [
      `운동 종목 "${q}"의 표준 MET 값과 분류를 알려주세요.`,
      '반드시 아래 JSON으로만 응답하세요:',
      '{"name":"정규 한국어 운동명","category":"유산소|근력|유연성|구기/스포츠|일상 중 하나","met":5.0,"isStrength":false}'
    ].join('\n');
    const { text } = await callGeminiAPI({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
    });
    const parsed = typeof parseJsonFromGeminiText === 'function' ? parseJsonFromGeminiText(text) : JSON.parse(text);
    if (!parsed || !parsed.name) throw new Error('파싱 실패');
    const item = {
      name: String(parsed.name).trim(),
      category: String(parsed.category || '유산소').trim(),
      met: Math.max(1.5, Math.min(18, Number(parsed.met) || 4.5)),
      isStrength: Boolean(parsed.isStrength) || parsed.category === '근력'
    };
    cache[q.toLowerCase()] = item;
    saveWorkoutAiCache(cache);
    selectWorkoutFromDb(item.name, item.met, item.category, item.isStrength);
    onWorkoutSearchInput(q);
    showToast(`AI 검색 완료: ${item.name} (MET ${item.met})`);
  } catch (err) {
    console.error(err);
    showToast('AI 운동 검색에 실패했습니다. 직접 입력해 주세요.', 'error');
  }
}

// ===== 삼성 헬스 / 애플 건강 · 피트니스 스크린샷 AI 자동 인식 =====
async function handleWorkoutPhotoSelected(input) {
  const file = input?.files?.[0];
  if (!file) return;
  try {
    const reader = new FileReader();
    const dataUrl = await new Promise((resolve, reject) => {
      reader.onload = e => resolve(e.target.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const [meta, base64] = String(dataUrl).split(',');
    const mimeMatch = meta.match(/data:([^;]+);base64/);
    workoutImageDraft = { dataUrl, base64, mimeType: mimeMatch ? mimeMatch[1] : 'image/jpeg' };

    const wrap = document.getElementById('workout-photo-preview-wrap');
    const imgEl = document.getElementById('workout-photo-preview-img');
    if (imgEl) imgEl.src = dataUrl;
    if (wrap) wrap.classList.remove('hidden');

    if (hasSharedGeminiKey()) {
      await analyzeWorkoutScreenshotWithAI();
    } else {
      showToast('캡처가 첨부되었습니다. 구글·카카오 로그인(하루 무료) 또는 API 키 등록 후 AI 인식을 쓸 수 있어요.');
    }
  } catch (err) {
    showToast('이미지 처리 중 오류가 발생했습니다.', 'error');
  }
}

function clearWorkoutPhotoDraft() {
  workoutImageDraft = null;
  const wrap = document.getElementById('workout-photo-preview-wrap');
  const imgEl = document.getElementById('workout-photo-preview-img');
  const input = document.getElementById('workout-photo-input');
  const noteEl = document.getElementById('workout-ai-note');
  if (imgEl) imgEl.src = '';
  if (wrap) wrap.classList.add('hidden');
  if (input) input.value = '';
  if (noteEl) { noteEl.textContent = ''; noteEl.classList.add('hidden'); }
}

async function analyzeWorkoutScreenshotWithAI() {
  window.CloudSync?.trackEvent?.('workout_ai');
  if (isAnalyzingWorkoutImg) return;
  if (!hasSharedGeminiKey()) {
    if (typeof openMealApiSettings === 'function') openMealApiSettings();
    showToast('구글·카카오 로그인(하루 무료) 또는 개인 Gemini API 키 등록 후 이용해 주세요.', 'error');
    return;
  }
  if (!workoutImageDraft?.base64) {
    showToast('먼저 삼성 헬스 · 애플 건강 등 운동 캡처를 선택해 주세요.', 'error');
    return;
  }

  const btn = document.getElementById('workout-analyze-btn');
  const noteEl = document.getElementById('workout-ai-note');
  isAnalyzingWorkoutImg = true;
  if (btn) { btn.disabled = true; btn.textContent = '🔍 AI 인식 중...'; }
  if (noteEl) {
    noteEl.classList.remove('hidden');
    noteEl.textContent = '캡처 속 걸음 수, 운동 시간, 소모 칼로리, 거리를 읽고 있습니다...';
    noteEl.className = 'text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2';
  }

  const todayRef = getTodayStr();
  const curYear = todayRef.slice(0, 4);
  const prompt = [
    '이 이미지는 삼성 헬스, 애플 건강/피트니스, 갤럭시워치, 애플워치 등의 운동 요약 스크린샷입니다.',
    `기준 오늘 날짜는 ${todayRef} (연도: ${curYear})입니다.`,
    `화면 상단·헤더·그래프 축·기록 제목 등에 날짜(예: "12월 14일", "12. 14.", "12/14", "2026.12.14", "어제", "Mon Dec 14")가 보이면 반드시 YYYY-MM-DD 형식으로 변환해 date 필드에 넣으세요. 연도가 생략되어 있으면 기준 연도(${curYear})를 사용하세요. 날짜가 전혀 안 보일 때만 빈 문자열("")을 넣으세요.`,
    '반드시 아래 JSON 형식으로만 응답하세요:',
    '{"date":"YYYY-MM-DD","name":"운동 요약명 (예: 일일 활동 요약 또는 걷기)","type":"cardio 또는 strength 중 하나","minutes":30,"calories":370,"steps":2210,"distanceKm":4.46,"note":"인식한 날짜와 핵심 수치 1문장 요약"}'
  ].join('\n');

  try {
    const { text, modelName } = await callGeminiAPI({
      contents: [{
        parts: [
          { text: prompt },
          { inlineData: { mimeType: workoutImageDraft.mimeType, data: workoutImageDraft.base64 } }
        ]
      }],
      generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
    });
    const parsed = typeof parseJsonFromGeminiText === 'function' ? parseJsonFromGeminiText(text) : JSON.parse(text);
    if (!parsed) throw new Error('응답 해석 실패');

    const dateEl = document.getElementById('workout-date-input');
    let normalizedDate = '';
    if (parsed.date) {
      const rawD = String(parsed.date).trim();
      let m = rawD.match(/(\d{4})[-./년\s]+(\d{1,2})[-./월\s]+(\d{1,2})/);
      if (m) {
        normalizedDate = `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
      } else {
        m = rawD.match(/(\d{1,2})[-./월\s]+(\d{1,2})/);
        if (m) {
          normalizedDate = `${curYear}-${String(m[1]).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`;
        }
      }
    }
    if (dateEl && normalizedDate) {
      dateEl.value = normalizedDate;
      dateEl.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const nameEl = document.getElementById('workout-name-input');
    const typeEl = document.getElementById('workout-type-select');
    const minEl = document.getElementById('workout-min-input');
    const kcalEl = document.getElementById('workout-kcal-input');
    const stepsEl = document.getElementById('workout-steps-input');
    const distEl = document.getElementById('workout-dist-input');

    if (nameEl && parsed.name) nameEl.value = String(parsed.name).trim();
    if (typeEl) typeEl.value = parsed.type === 'strength' ? 'strength' : 'cardio';
    if (minEl && Number(parsed.minutes) > 0) minEl.value = Math.round(Number(parsed.minutes));
    if (kcalEl && Number(parsed.calories) > 0) kcalEl.value = Math.round(Number(parsed.calories));
    if (stepsEl && Number(parsed.steps) > 0) stepsEl.value = Math.round(Number(parsed.steps));
    if (distEl && Number(parsed.distanceKm) > 0) distEl.value = Number(Number(parsed.distanceKm).toFixed(2));

    if (noteEl) {
      noteEl.textContent = `✨ 인식 완료 (${modelName})${normalizedDate ? ` · 날짜 ${normalizedDate}` : ' · 날짜 미인식(직접 확인)'}: ${parsed.note || '수치를 확인 후 [운동 추가]를 눌러 주세요.'}`;
      noteEl.className = 'text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2';
    }
    toggleWorkoutDbList(false);
    document.getElementById('workout-form-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    showToast('헬스 캡처 인식이 완료되었습니다! 확인 후 저장해 주세요.');
  } catch (err) {
    if (noteEl) {
      noteEl.textContent = `⚠️ 인식 실패: ${err?.message || '다시 시도해 주세요.'}`;
      noteEl.className = 'text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2';
    }
    showToast('운동 캡처 AI 인식에 실패했습니다.', 'error');
  } finally {
    isAnalyzingWorkoutImg = false;
    if (btn && typeof ensureAiButtonPill === 'function') ensureAiButtonPill(btn, '✨ 캡처 AI 인식', true); else if (btn) { btn.disabled = false; btn.textContent = '✨ 캡처 AI 인식'; }
  }
}

// ===== 운동 저장 / 삭제 =====
function saveWorkoutEntry() {
  const dateEl = document.getElementById('workout-date-input');
  const nameEl = document.getElementById('workout-name-input');
  const typeEl = document.getElementById('workout-type-select');
  const minEl = document.getElementById('workout-min-input');
  const kcalEl = document.getElementById('workout-kcal-input');
  const stepsEl = document.getElementById('workout-steps-input');
  const distEl = document.getElementById('workout-dist-input');
  const memoEl = document.getElementById('workout-memo-input');

  const date = dateEl?.value || getTodayStr();
  const name = String(nameEl?.value || '').trim() || '운동 기록';
  const type = typeEl?.value === 'strength' ? 'strength' : 'cardio';
  const minutes = Math.max(0, Math.round(Number(minEl?.value) || 0));
  const calories = Math.max(0, Math.round(Number(kcalEl?.value) || 0));
  const steps = Math.max(0, Math.round(Number(stepsEl?.value) || 0));
  const distanceKm = Math.max(0, Number(Number(distEl?.value || 0).toFixed(2)));
  const memo = String(memoEl?.value || '').trim();

  if (minutes === 0 && calories === 0 && steps === 0) {
    showToast('운동 시간, 칼로리, 걸음 수 중 하나 이상 입력해 주세요.', 'error');
    return;
  }

  const map = getWorkoutLogsMap();
  if (!Array.isArray(map[date])) map[date] = [];
  map[date].push({
    id: 'w_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    date, name, type, minutes, calories, steps, distanceKm, memo
  });
  window.CloudSync?.trackEvent?.('workout_add');
  saveAll();

  if (nameEl) nameEl.value = '';
  if (minEl) minEl.value = '';
  if (kcalEl) kcalEl.value = '';
  if (stepsEl) stepsEl.value = '';
  if (distEl) distEl.value = '';
  if (memoEl) memoEl.value = '';
  selectedWorkoutDbItem = null;
  document.getElementById('workout-db-estimate-box')?.classList.add('hidden');
  clearWorkoutPhotoDraft();

  renderWorkoutsSection();
  if (typeof renderDashboard === 'function') renderDashboard();
  if (typeof renderUnifiedCalendars === 'function') renderUnifiedCalendars();
  showToast('운동 기록을 저장했습니다!');
}

function deleteWorkoutEntry(dateStr, id) {
  const map = getWorkoutLogsMap();
  if (!Array.isArray(map[dateStr])) return;
  map[dateStr] = map[dateStr].filter(w => w.id !== id);
  if (map[dateStr].length === 0) delete map[dateStr];
  saveAll();
  renderWorkoutsSection();
  if (typeof renderDashboard === 'function') renderDashboard();
  if (typeof renderUnifiedCalendars === 'function') renderUnifiedCalendars();
  showToast('운동 기록을 삭제했습니다.');
}

function deleteWorkoutGroup(dateStr, encodedIds) {
  const ids = new Set(String(encodedIds || '').split(',').filter(Boolean));
  if (ids.size === 0) return;
  const map = getWorkoutLogsMap();
  if (!Array.isArray(map[dateStr])) return;
  map[dateStr] = map[dateStr].filter(w => !ids.has(w.id));
  if (map[dateStr].length === 0) delete map[dateStr];
  saveAll();
  renderWorkoutsSection();
  if (typeof renderDashboard === 'function') renderDashboard();
  if (typeof renderUnifiedCalendars === 'function') renderUnifiedCalendars();
  showToast(`묶음 기록 ${ids.size}건을 삭제했습니다.`);
}

// ===== 통계 헬퍼 (대시보드 / 주간카드 / 진료용 요약 공용) =====
function getWorkoutStatsForDate(dateStr) {
  const list = getWorkoutsForDate(dateStr);
  return {
    count: list.length,
    minutes: list.reduce((s, w) => s + (Number(w.minutes) || 0), 0),
    calories: list.reduce((s, w) => s + (Number(w.calories) || 0), 0),
    steps: list.reduce((s, w) => s + (Number(w.steps) || 0), 0),
    distanceKm: Number(list.reduce((s, w) => s + (Number(w.distanceKm) || 0), 0).toFixed(2)),
    strengthCount: list.filter(w => w.type === 'strength').length,
    list
  };
}

function getWorkoutStatsForRange(startDate, endDate) {
  const map = getWorkoutLogsMap();
  let days = 0, count = 0, minutes = 0, calories = 0, steps = 0, strengthSessions = 0;
  Object.entries(map).forEach(([d, arr]) => {
    if ((!startDate || d >= startDate) && (!endDate || d <= endDate) && Array.isArray(arr) && arr.length > 0) {
      days++;
      arr.forEach(w => {
        count++;
        minutes += Number(w.minutes) || 0;
        calories += Number(w.calories) || 0;
        steps += Number(w.steps) || 0;
        if (w.type === 'strength') strengthSessions++;
      });
    }
  });
  const avgSteps = days > 0 ? Math.round(steps / days) : 0;
  return { days, count, minutes, calories, steps, avgSteps, strengthSessions };
}

function getTodayMealCaloriesSafe(dateStr) {
  const logs = state.mealLogs?.[dateStr];
  if (!Array.isArray(logs)) return 0;
  return logs.reduce((s, m) => s + (Number(m.calories) || 0), 0);
}

// ===== 운동 데이터 기반 AI 코칭 =====
async function runWorkoutAiOpinion() {
  if (isRunningWorkoutAi) return;
  const box = document.getElementById('workout-ai-opinion-box');
  const btn = document.getElementById('btn-workout-ai');
  const today = getTodayStr();
  const start = addDays(today, -6);
  const wStats = getWorkoutStatsForRange(start, today);
  const body = getLatestBodyMetricsForWorkout();

  const isDemoOrNoKey = (typeof isDemoModeActive === 'function' && isDemoModeActive()) || !hasSharedGeminiKey();
  if (isDemoOrNoKey) {
    const mins = wStats.minutes || 0;
    const kcal = wStats.calories || 0;
    const strCnt = wStats.strengthSessions || 0;
    const days = wStats.days || 0;
    let coaching = '';
    if (mins >= 150 && strCnt >= 2) {
      coaching = `최근 7일간 ${days}일 운동(${mins}분 · 약 ${kcal.toLocaleString()}kcal 소모, 근력 ${strCnt}회)으로 감량기 근손실 방어 균형이 아주 좋아요. 다음 주에는 현재 빈도를 유지하되 투약 다음 날처럼 컨디션이 낮은 날은 가벼운 걷기 20분으로 강도를 조절해 보세요.`;
    } else if (mins > 0 && strCnt === 0) {
      coaching = `최근 7일간 ${days}일 운동(${mins}분 · 약 ${kcal.toLocaleString()}kcal 소모)으로 유산소 루틴이 꾸준히 쌓이고 있어요. 다만 근력 운동이 아직 0회이므로, 주 2회 스쿼트·푸시업 같은 짧은 근력 세션 20분을 추가하면 근육 보존에 훨씬 유리합니다.`;
    } else if (mins > 0) {
      coaching = `최근 7일간 ${days}일 운동(${mins}분 · 약 ${kcal.toLocaleString()}kcal 소모, 근력 ${strCnt}회)으로 좋은 출발을 하고 있어요. 다음 주에는 총 운동 시간을 30분만 더 늘리거나 근력 1회를 추가해 에너지 소비와 근육 방어를 함께 챙겨 보세요.`;
    } else {
      coaching = `최근 7일 운동 기록이 아직 비어 있어요. 거창한 운동보다 하루 15~20분 가벼운 산책부터 시작하고, 일주일에 2번은 10분 맨몸 근력으로 리듬을 열어 두면 감량 중 근손실을 줄이는 데 큰 도움이 됩니다.`;
    }
    if (box) {
      box.classList.remove('hidden');
      box.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <div class="flex items-center gap-1.5">
            <span class="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-extrabold">예시 결과</span>
            <span class="text-[10px] font-bold text-indigo-600">최근 7일 AI 운동 코칭</span>
          </div>
          <span class="text-[10px] font-bold text-indigo-500">예시 결과 · 로그인 시 무료 AI</span>
        </div>
        <p class="text-xs text-slate-700 leading-relaxed">${escapeHtml(coaching)}</p>
        <div class="mt-2.5 pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
          <span class="text-[10px] text-slate-500">구글·카카오 로그인 시 하루 무료 AI 분석 제공</span>
          <button type="button" onclick="if(typeof openMealApiSettings==='function')openMealApiSettings();" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold whitespace-nowrap">무료 API 키 등록 →</button>
        </div>`;
    }
    showToast('예시 AI 운동 의견을 표시했습니다. (API 키 등록 시 실시간 코칭)');
    return;
  }

  isRunningWorkoutAi = true;
  if (btn) { btn.disabled = true; btn.textContent = '✨ 분석 중...'; }
  if (box) {
    box.classList.remove('hidden');
    box.textContent = '최근 7일 운동 데이터와 체성분 정보를 바탕으로 맞춤 의견을 생성 중입니다...';
  }

  const prompt = [
    '당신은 마운자로(터제파타이드) 투약 사용자의 근손실 방어와 안전한 감량을 돕는 친근한 운동 코치입니다.',
    `최근 7일 운동 통계: 기록일 ${wStats.days}일, 총 운동 ${wStats.count}건, 총 ${wStats.minutes}분, 총 소모 ${wStats.calories}kcal, 근력 운동 ${wStats.strengthSessions}회, 평균 걸음 ${wStats.avgSteps}보.`,
    `현재 신체 정보: 체중 ${body.weight}kg${body.height ? `, 신장 ${body.height}cm` : ''}${body.bmr ? `, 기초대사량 ${body.bmr}kcal` : ''}${body.muscle ? `, 골격근량 ${body.muscle}kg` : ''}.`,
    '위 데이터를 바탕으로 3~4문장으로 간결하게 코칭해 주세요: (1) 잘하고 있는 점, (2) 근손실 방어 관점에서 보완할 점(유산소/근력 균형), (3) 다음 주 현실적인 실천 목표 1가지.'
  ].join('\n');

  try {
    const { text } = await callGeminiAPI({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.5 }
    });
    if (box) box.textContent = String(text || '').trim();
  } catch (err) {
    if (box) box.textContent = 'AI 운동 의견을 불러오지 못했습니다. API 키를 확인해 주세요.';
    showToast('AI 운동 코칭 실패', 'error');
  } finally {
    isRunningWorkoutAi = false;
    if (btn && typeof ensureAiButtonPill === 'function') ensureAiButtonPill(btn, '✨ AI 운동 의견', false); else if (btn) { btn.disabled = false; btn.textContent = '✨ AI 운동 의견'; }
  }
}

// ===== 운동 탭 렌더링 =====
function renderWorkoutRingsSvg(kcalPct, minPct, stepPct) {
  const mk = (r, pct, color) => {
    const c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(1, pct));
    const offset = c * (1 - clamped);
    return `
      <circle cx="56" cy="56" r="${r}" fill="none" stroke="${color}" stroke-opacity="0.18" stroke-width="10" />
      <circle cx="56" cy="56" r="${r}" fill="none" stroke="${color}" stroke-width="10" stroke-linecap="round"
        stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
        transform="rotate(-90 56 56)" />`;
  };
  return `<svg viewBox="0 0 112 112" class="w-24 h-24 sm:w-28 sm:h-28 shrink-0">
    ${mk(44, kcalPct, '#f43f5e')}
    ${mk(31, minPct, '#22c55e')}
    ${mk(18, stepPct, '#0ea5e9')}
  </svg>`;
}

function renderWorkoutsSection() {
  const today = getTodayStr();
  const dateEl = document.getElementById('workout-date-input');
  if (dateEl && !dateEl.value) dateEl.value = today;

  const targetDate = dateEl?.value || today;
  const st = getWorkoutStatsForDate(targetDate);
  const wk = getWorkoutStatsForRange(addDays(today, -6), today);
  const intakeKcal = getTodayMealCaloriesSafe(targetDate);
  const netKcal = intakeKcal - st.calories;
  const body = getLatestBodyMetricsForWorkout();

  // Body basis label
  const basisEl = document.getElementById('workout-body-basis-badge');
  if (basisEl) {
    basisEl.textContent = body.hasRealWeight
      ? `내 정보: ${body.weight}kg${body.height ? ` · ${body.height}cm` : ''}${body.bmr ? ` · BMR ${body.bmr}` : ''}`
      : '체성분 미입력 (70kg 기준)';
  }

  // Activity Rings Summary
  const sumEl = document.getElementById('workout-rings-card');
  if (sumEl) {
    const kcalGoal = 400, minGoal = 30, stepGoal = 8000;
    sumEl.innerHTML = `
      <div class="flex flex-wrap sm:flex-nowrap items-center gap-4">
        ${renderWorkoutRingsSvg(st.calories / kcalGoal, st.minutes / minGoal, st.steps / stepGoal)}
        <div class="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div class="rounded-xl bg-rose-50/70 border border-rose-200/70 p-2.5">
            <div class="text-[10px] font-bold text-rose-700">활동 칼로리</div>
            <div class="text-sm font-black text-slate-900 mt-0.5">${st.calories} <span class="text-[10px] font-semibold text-slate-500">/ ${kcalGoal}</span></div>
          </div>
          <div class="rounded-xl bg-emerald-50/70 border border-emerald-200/70 p-2.5">
            <div class="text-[10px] font-bold text-emerald-700">운동 시간</div>
            <div class="text-sm font-black text-slate-900 mt-0.5">${st.minutes}분 <span class="text-[10px] font-semibold text-slate-500">/ ${minGoal}분</span></div>
          </div>
          <div class="rounded-xl bg-sky-50/70 border border-sky-200/70 p-2.5">
            <div class="text-[10px] font-bold text-sky-700">걸음 수</div>
            <div class="text-sm font-black text-slate-900 mt-0.5">${st.steps.toLocaleString()} <span class="text-[10px] font-semibold text-slate-500">/ ${stepGoal.toLocaleString()}</span></div>
          </div>
          <div class="rounded-xl bg-violet-50/70 border border-violet-200/70 p-2.5">
            <div class="text-[10px] font-bold text-violet-700">이번 주 근력</div>
            <div class="text-sm font-black text-slate-900 mt-0.5">${wk.strengthSessions} <span class="text-[10px] font-semibold text-slate-500">/ 3회</span></div>
          </div>
        </div>
      </div>
      <div class="mt-3 pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span class="text-slate-600 font-semibold">오늘 순 칼로리: <strong class="text-slate-900">섭취 ${intakeKcal.toLocaleString()} − 운동 ${st.calories.toLocaleString()} = ${netKcal.toLocaleString()} kcal</strong></span>
        <span class="text-[11px] font-bold text-indigo-700">최근 7일: ${wk.minutes}분 · ${wk.calories.toLocaleString()}kcal</span>
      </div>`;
  }

  // Initial DB chips
  const searchEl = document.getElementById('workout-db-search');
  onWorkoutSearchInput(searchEl?.value || '');

  // History list (default 14 days, expandable)
  const listEl = document.getElementById('workout-history-list');
  if (listEl) {
    const map = getWorkoutLogsMap();
    const allDates = Object.keys(map).filter(d => Array.isArray(map[d]) && map[d].length > 0).sort((a, b) => b.localeCompare(a));
    const visibleLimit = Math.max(14, Number(window.visibleWorkoutDays) || 14);
    const dates = allDates.slice(0, visibleLimit);
    const moreBtn = document.getElementById('workout-history-more-btn');
    const colBtn = document.getElementById('workout-history-collapse-btn');
    const remainingDays = Math.max(0, allDates.length - visibleLimit);
    if (moreBtn) {
      moreBtn.classList.toggle('hidden', remainingDays === 0);
      if (remainingDays > 0) moreBtn.textContent = `이전 기록 더 보기 (${remainingDays}일 남음)`;
    }
    if (colBtn) colBtn.classList.toggle('hidden', visibleLimit <= 14 || allDates.length <= 14);
    if (dates.length === 0) {
      listEl.innerHTML = '<div class="text-center py-6 text-xs text-slate-500">아직 등록된 운동 기록이 없습니다. 위에서 캡처를 올리거나 종목을 골라 첫 운동을 추가해 보세요!</div>';
      return;
    }
    const buildMeta = (w) => {
      const parts = [];
      if (w.minutes) parts.push(`${w.minutes}분`);
      if (w.calories) parts.push(`${Number(w.calories).toLocaleString()}kcal`);
      if (w.steps) parts.push(`${Number(w.steps).toLocaleString()}보`);
      if (w.distanceKm) parts.push(`${w.distanceKm}km`);
      if (w.memo) parts.push(escapeHtml(w.memo));
      return parts.join(' · ');
    };
    // Auto-fix previously imported Health Connect workouts misclassified as strength
    let fixedType = false;
    dates.forEach(d => {
      (map[d] || []).forEach(w => {
        if (w && w.source === 'health_connect') {
          const correctType = classifyHealthConnectWorkoutType(w.name);
          if (w.type !== correctType) { w.type = correctType; fixedType = true; }
        }
      });
    });
    if (fixedType) saveAll();

    listEl.innerHTML = dates.map(d => {
      const items = map[d];
      const dayKcal = items.reduce((s, w) => s + (Number(w.calories) || 0), 0);
      const dayMin = items.reduce((s, w) => s + (Number(w.minutes) || 0), 0);

      // Group repeated health_connect sessions by name on the same day
      const groups = [];
      const hcGroupMap = new Map();
      items.forEach(w => {
        if (w && w.source === 'health_connect' && !w.steps) {
          const key = `${w.type}|${w.name}`;
          if (!hcGroupMap.has(key)) {
            const g = { isGroup: true, name: w.name, type: w.type, items: [] };
            hcGroupMap.set(key, g);
            groups.push(g);
          }
          hcGroupMap.get(key).items.push(w);
        } else {
          groups.push({ isGroup: false, item: w });
        }
      });

      const rowsHtml = groups.map(g => {
        if (g.isGroup && g.items.length >= 2) {
          const totalMin = g.items.reduce((s, x) => s + (Number(x.minutes) || 0), 0);
          const totalKcal = g.items.reduce((s, x) => s + (Number(x.calories) || 0), 0);
          const idsStr = g.items.map(x => x.id).join(',');
          const badgeCls = g.type === 'strength' ? 'bg-violet-100 text-violet-700' : 'bg-sky-100 text-sky-700';
          const badgeTxt = g.type === 'strength' ? '근력' : '유산소';
          return `
            <details class="rounded-lg bg-white border border-slate-200 px-3 py-2 text-xs">
              <summary class="flex items-center justify-between gap-2 cursor-pointer list-none">
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${badgeCls}">${badgeTxt}</span>
                    <span class="font-bold text-slate-900 truncate">${escapeHtml(g.name)}</span>
                    <span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[10px] font-bold">${g.items.length}회 합산</span>
                  </div>
                  <div class="text-[11px] text-slate-500 mt-0.5">${totalMin}분 · ${totalKcal.toLocaleString()}kcal · 삼성 헬스 연동 (누르면 상세 보기)</div>
                </div>
                <button type="button" onclick="event.preventDefault();deleteWorkoutGroup('${d}', '${idsStr}')" class="mj-btn-delete shrink-0">전체 삭제</button>
              </summary>
              <div class="mt-2 pt-2 border-t border-slate-100 space-y-1">
                ${g.items.map(sub => `
                  <div class="flex items-center justify-between gap-2 text-[11px] text-slate-600 py-0.5">
                    <span>${sub.minutes}분 · ${(Number(sub.calories) || 0).toLocaleString()}kcal</span>
                    <button type="button" onclick="deleteWorkoutEntry('${d}', '${sub.id}')" class="text-[10px] font-bold text-rose-500 hover:underline">개별 삭제</button>
                  </div>`).join('')}
              </div>
            </details>`;
        }
        const w = g.isGroup ? g.items[0] : g.item;
        const badgeCls = w.type === 'strength' ? 'bg-violet-100 text-violet-700' : 'bg-sky-100 text-sky-700';
        const badgeTxt = w.type === 'strength' ? '근력' : '유산소';
        return `
          <div class="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2 text-xs">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${badgeCls}">${badgeTxt}</span>
                <span class="font-bold text-slate-900 truncate">${escapeHtml(w.name)}</span>
              </div>
              <div class="text-[11px] text-slate-500 mt-0.5">${buildMeta(w)}</div>
            </div>
            <button type="button" onclick="deleteWorkoutEntry('${d}', '${w.id}')" class="mj-btn-delete">삭제</button>
          </div>`;
      }).join('');

      return `
        <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="font-extrabold text-slate-900">${d}</span>
            <span class="font-bold text-indigo-700">${dayMin}분 · ${dayKcal.toLocaleString()} kcal</span>
          </div>
          <div class="space-y-1.5">${rowsHtml}</div>
        </div>`;
    }).join('');
  }
}

// ===== 대시보드 자동 연동 카드 =====
function renderDashboardWorkoutCard() {
  const card = document.getElementById('dash-workout-card');
  if (!card) return;
  const targetDate = (typeof state.inspectDate === 'string' && state.inspectDate) ? state.inspectDate : getTodayStr();
  const st = getWorkoutStatsForDate(targetDate);
  const wk = getWorkoutStatsForRange(addDays(getTodayStr(), -6), getTodayStr());
  const intakeKcal = getTodayMealCaloriesSafe(targetDate);
  const netKcal = intakeKcal - st.calories;

  card.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <h3 class="text-sm font-extrabold text-slate-900">🏃 운동 요약</h3>
        <span class="px-2 py-0.5 rounded-md bg-white/80 text-slate-700 text-[10px] font-bold border border-sky-200/70">${targetDate === getTodayStr() ? '오늘' : targetDate}</span>
      </div>
      <div class="flex items-center gap-1.5">
        <button type="button" onclick="openWorkoutsTabDirect()" class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold transition-colors">+ 운동 추가</button>
      </div>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
      <div class="rounded-xl bg-white/80 border border-slate-200/70 p-2.5">
        <div class="text-[10px] font-bold text-slate-500">활동 칼로리</div>
        <div class="text-sm font-black text-rose-600 mt-0.5">${st.calories.toLocaleString()} kcal</div>
      </div>
      <div class="rounded-xl bg-white/80 border border-slate-200/70 p-2.5">
        <div class="text-[10px] font-bold text-slate-500">운동 시간</div>
        <div class="text-sm font-black text-emerald-600 mt-0.5">${st.minutes}분</div>
      </div>
      <div class="rounded-xl bg-white/80 border border-slate-200/70 p-2.5">
        <div class="text-[10px] font-bold text-slate-500">걸음 수</div>
        <div class="text-sm font-black text-sky-600 mt-0.5">${st.steps.toLocaleString()}보</div>
      </div>
      <div class="rounded-xl bg-white/80 border border-slate-200/70 p-2.5">
        <div class="text-[10px] font-bold text-slate-500">순 칼로리 (섭취-운동)</div>
        <div class="text-sm font-black text-indigo-700 mt-0.5">${netKcal.toLocaleString()} kcal</div>
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 font-semibold">
      <span>이번 주 근력 운동: <strong class="text-violet-700">${wk.strengthSessions} / 3회</strong></span>
      <span>최근 7일 합계: <strong class="text-slate-900">${wk.minutes}분 · ${wk.calories.toLocaleString()} kcal</strong></span>
    </div>`;
}


window.visibleWorkoutDays = 14;
function showMoreWorkouts() {
  window.visibleWorkoutDays = (Number(window.visibleWorkoutDays) || 14) + 14;
  renderWorkoutsSection();
}
function collapseWorkouts() {
  window.visibleWorkoutDays = 14;
  renderWorkoutsSection();
}

function detectHealthSyncPlatform() {
  const ua = String(navigator.userAgent || '');
  const isIos = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  if (isIos) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

function applyHealthPlatformUI() {
  const platform = detectHealthSyncPlatform();
  const titleEl = document.getElementById('hc-card-title');
  const descEl = document.getElementById('hc-setup-desc');
  const apkLink = document.getElementById('hc-apk-link');
  const mTitle = document.getElementById('hc-modal-title');
  const mApk = document.getElementById('hc-modal-apk-link');

  if (platform === 'ios') {
    if (titleEl) titleEl.textContent = '🍎 Apple 건강 (단축어)';
    if (descEl) descEl.textContent = 'iPhone 기본 단축어 앱으로 걸음·체중·인바디(BMR/체지방)를 전송합니다.';
    if (apkLink) apkLink.classList.add('hidden');
    if (mTitle) mTitle.textContent = '🍎 Apple 건강 (단축어 · 베타)';
    if (mApk) mApk.classList.add('hidden');
  } else if (platform === 'android') {
    if (titleEl) titleEl.textContent = '⌚ 삼성 헬스 · 헬스 커넥트';
    if (descEl) descEl.textContent = 'Android 브릿지 앱에 연동 코드를 1회 입력하면 운동·걸음·체중·인바디를 가져옵니다.';
    if (apkLink) apkLink.classList.remove('hidden');
    if (mTitle) mTitle.textContent = '⌚ 삼성 헬스 · 헬스 커넥트';
    if (mApk) mApk.classList.remove('hidden');
  } else {
    if (titleEl) titleEl.textContent = '⌚ 건강 데이터 연동 (Android · iPhone)';
    if (descEl) descEl.textContent = 'Android 브릿지 앱 또는 iPhone 단축어로 걸음·체중·운동·인바디를 동기화합니다.';
    if (apkLink) apkLink.classList.remove('hidden');
    if (mTitle) mTitle.textContent = '⌚ 건강 데이터 연동 (Android · iPhone)';
    if (mApk) mApk.classList.remove('hidden');
  }

  const tabsWrap = document.getElementById('hc-guide-tabs');
  const tabAnd = document.getElementById('hc-guide-tab-android');
  const tabIos = document.getElementById('hc-guide-tab-ios');
  if (tabsWrap && tabAnd && tabIos) {
    if (platform === 'ios') {
      tabAnd.classList.add('hidden');
      tabIos.classList.remove('hidden');
      tabsWrap.classList.remove('grid-cols-2');
      tabsWrap.classList.add('grid-cols-1');
    } else if (platform === 'android') {
      tabAnd.classList.remove('hidden');
      tabIos.classList.add('hidden');
      tabsWrap.classList.remove('grid-cols-2');
      tabsWrap.classList.add('grid-cols-1');
    } else {
      tabAnd.classList.remove('hidden');
      tabIos.classList.remove('hidden');
      tabsWrap.classList.remove('grid-cols-1');
      tabsWrap.classList.add('grid-cols-2');
    }
  }
}

function switchHealthGuideTab(tab) {
  const isIos = tab === 'ios';
  const pAnd = document.getElementById('hc-guide-panel-android');
  const pIos = document.getElementById('hc-guide-panel-ios');
  const tAnd = document.getElementById('hc-guide-tab-android');
  const tIos = document.getElementById('hc-guide-tab-ios');
  if (pAnd) pAnd.classList.toggle('hidden', isIos);
  if (pIos) pIos.classList.toggle('hidden', !isIos);
  if (tAnd) {
    tAnd.className = `py-2 rounded-lg text-xs font-extrabold transition-colors ${!isIos ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`;
  }
  if (tIos) {
    tIos.className = `py-2 rounded-lg text-xs font-extrabold transition-colors ${isIos ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`;
  }
}

function showHealthGuideStep(step) {
  const target = Math.min(4, Math.max(1, Number(step) || 1));
  for (let i = 1; i <= 4; i++) {
    const el = document.getElementById(`hc-guide-android-step${i}`);
    if (el) el.classList.toggle('hidden', i !== target);
  }
}

function openHealthGuideModal(tab, step = 1) {
  applyHealthPlatformUI();
  const platform = detectHealthSyncPlatform();
  const target = (tab === 'ios' || tab === 'android') ? tab : (platform === 'ios' ? 'ios' : 'android');
  switchHealthGuideTab(target);
  if (target === 'android') showHealthGuideStep(step);
  if (typeof updateHealthConnectCardUI === 'function') updateHealthConnectCardUI();
  const modal = document.getElementById('hc-guide-modal');
  if (modal) modal.classList.remove('hidden');
}

function closeHealthGuideModal() {
  const modal = document.getElementById('hc-guide-modal');
  if (modal) modal.classList.add('hidden');
}

async function copyHealthSyncUrl() {
  const url = `${getHealthSyncBaseUrl()}/health-sync`;
  try {
    await navigator.clipboard.writeText(url);
    showToast('서버 URL 복사 완료!');
  } catch (_) {
    showToast(`URL: ${url}`);
  }
}

async function copyQuickText(text, label = '텍스트') {
  try {
    await navigator.clipboard.writeText(String(text || ''));
    showToast(`${label} 복사 완료! (${text})`);
  } catch (_) {
    showToast(`${label}: ${text}`);
  }
}

async function copyHealthIosJsonSample() {
  const code = localStorage.getItem(HC_CODE_CACHE_KEY) || 'MJ-XXXXXX';
  const sample = JSON.stringify({
    syncToken: code,
    device: 'ios_shortcuts',
    todaySteps: 0,
    latestWeightKg: 0,
    latestWeightDate: getTodayStr(),
    latestBodyFatPct: null,
    latestLeanMassKg: null,
    latestBmrKcal: null,
    workouts: [
      {
        date: getTodayStr(),
        name: '걷기',
        durationMin: 30,
        calories: 150
      }
    ]
  }, null, 2);
  try {
    await navigator.clipboard.writeText(sample);
    showToast(code === 'MJ-XXXXXX'
      ? 'JSON 복사 완료! (연동 코드 발급 후 syncToken을 바꿔 넣어주세요)'
      : `내 연동 코드(${code})가 반영된 JSON 복사 완료!`);
  } catch (_) {
    showToast('복사에 실패했습니다. 수동으로 입력해 주세요.', 'error');
  }
}

// ===== Apple 건강 export.xml / 내보내기.zip 브라우저 스트리밍 파서 =====
const APPLE_WORKOUT_LABELS = {
  HKWorkoutActivityTypeWalking: '걷기',
  HKWorkoutActivityTypeRunning: '달리기',
  HKWorkoutActivityTypeCycling: '자전거',
  HKWorkoutActivityTypeSwimming: '수영',
  HKWorkoutActivityTypeHiking: '등산',
  HKWorkoutActivityTypeTraditionalStrengthTraining: '근력 운동',
  HKWorkoutActivityTypeFunctionalStrengthTraining: '근력 운동',
  HKWorkoutActivityTypeCoreTraining: '코어 운동',
  HKWorkoutActivityTypePilates: '필라테스',
  HKWorkoutActivityTypeYoga: '요가',
  HKWorkoutActivityTypeHighIntensityIntervalTraining: 'HIIT 인터벌',
  HKWorkoutActivityTypeElliptical: '일립티컬',
  HKWorkoutActivityTypeStairClimbing: '천국의 계단',
  HKWorkoutActivityTypeRowing: '로잉',
  HKWorkoutActivityTypeTennis: '테니스',
  HKWorkoutActivityTypeBadminton: '배드민턴',
  HKWorkoutActivityTypeGolf: '골프',
  HKWorkoutActivityTypeDance: '댄스'
};

function parseXmlAttr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? m[1] : '';
}

async function extractXmlStreamFromZip(file) {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('이 브라우저는 ZIP 자동 해제를 지원하지 않습니다. 파일 앱에서 내보내기.zip 압축을 푼 뒤 export.xml을 선택해 주세요.');
  }
  const buf = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let offset = 0;
  while (offset + 30 <= buf.length) {
    if (view.getUint32(offset, true) !== 0x04034b50) break;
    const flags = view.getUint16(offset + 6, true);
    const method = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameBytes = buf.subarray(offset + 30, offset + 30 + nameLen);
    const entryName = new TextDecoder().decode(nameBytes);
    const dataStart = offset + 30 + nameLen + extraLen;
    if ((flags & 0x08) !== 0 || compSize === 0xffffffff) {
      throw new Error('대용량 ZIP 파일입니다. 아이폰 파일 앱에서 내보내기.zip을 한 번 탭해 압축을 푼 뒤, 안의 export.xml 파일을 선택해 주세요.');
    }
    const dataEnd = dataStart + compSize;
    if (entryName.toLowerCase().endsWith('export.xml')) {
      const slice = buf.subarray(dataStart, dataEnd);
      if (method === 0) {
        return new Blob([slice]).stream();
      }
      if (method === 8) {
        return new Blob([slice]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      }
      throw new Error('지원하지 않는 ZIP 압축 방식입니다. 압축 해제 후 export.xml을 선택해 주세요.');
    }
    offset = dataEnd;
  }
  throw new Error('ZIP 안에서 export.xml을 찾지 못했습니다. 압축을 푼 뒤 export.xml을 직접 선택해 주세요.');
}

async function parseAppleHealthExportStream(readableStream) {
  const today = getTodayStr();
  const cutoffBody = typeof addDays === 'function' ? addDays(today, -365) : '2020-01-01';
  const cutoffWorkout = typeof addDays === 'function' ? addDays(today, -90) : '2020-01-01';

  const weightByDate = new Map();
  const fatPctByDate = new Map();
  const leanByDate = new Map();
  const bmrByDate = new Map();
  let todayStepsSum = 0;
  const workouts = [];

  const reader = readableStream.getReader();
  const decoder = new TextDecoder('utf-8');
  let leftover = '';

  const processLine = (line) => {
    if (line.includes('<Record ')) {
      const type = parseXmlAttr(line, 'type');
      if (
        type !== 'HKQuantityTypeIdentifierBodyMass' &&
        type !== 'HKQuantityTypeIdentifierBodyFatPercentage' &&
        type !== 'HKQuantityTypeIdentifierLeanBodyMass' &&
        type !== 'HKQuantityTypeIdentifierBasalEnergyBurned' &&
        type !== 'HKQuantityTypeIdentifierStepCount'
      ) return;
      const startDate = parseXmlAttr(line, 'startDate');
      const dStr = startDate.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr)) return;
      const val = parseFloat(parseXmlAttr(line, 'value'));
      if (!Number.isFinite(val) || val <= 0) return;
      const unit = parseXmlAttr(line, 'unit').toLowerCase();

      if (type === 'HKQuantityTypeIdentifierStepCount') {
        if (dStr === today) todayStepsSum += val;
        return;
      }
      if (dStr < cutoffBody) return;
      if (type === 'HKQuantityTypeIdentifierBodyMass') {
        const kg = unit.includes('lb') ? val * 0.45359237 : val;
        if (kg >= 20 && kg <= 300) weightByDate.set(dStr, Number(kg.toFixed(1)));
      } else if (type === 'HKQuantityTypeIdentifierBodyFatPercentage') {
        const pct = val <= 1 ? val * 100 : val;
        if (pct > 1 && pct < 80) fatPctByDate.set(dStr, Number(pct.toFixed(1)));
      } else if (type === 'HKQuantityTypeIdentifierLeanBodyMass') {
        const kg = unit.includes('lb') ? val * 0.45359237 : val;
        if (kg >= 20 && kg <= 120) leanByDate.set(dStr, Number(kg.toFixed(1)));
      } else if (type === 'HKQuantityTypeIdentifierBasalEnergyBurned') {
        const kcal = unit.includes('kj') ? val / 4.184 : val;
        bmrByDate.set(dStr, (bmrByDate.get(dStr) || 0) + kcal);
      }
    } else if (line.includes('<Workout ')) {
      const startDate = parseXmlAttr(line, 'startDate');
      const dStr = startDate.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dStr) || dStr < cutoffWorkout) return;
      const actType = parseXmlAttr(line, 'workoutActivityType');
      const durRaw = parseFloat(parseXmlAttr(line, 'duration'));
      const durUnit = parseXmlAttr(line, 'durationUnit').toLowerCase();
      const durMin = Number.isFinite(durRaw) ? (durUnit.startsWith('s') ? durRaw / 60 : durUnit.startsWith('h') ? durRaw * 60 : durRaw) : 0;
      const kcalRaw = parseFloat(parseXmlAttr(line, 'totalEnergyBurned'));
      const kcalUnit = parseXmlAttr(line, 'totalEnergyBurnedUnit').toLowerCase();
      const kcal = Number.isFinite(kcalRaw) ? (kcalUnit.includes('kj') ? kcalRaw / 4.184 : kcalRaw) : 0;
      if (durMin < 1 && kcal < 1) return;
      const label = APPLE_WORKOUT_LABELS[actType] || actType.replace(/^HKWorkoutActivityType/, '') || 'Apple 건강 운동';
      workouts.push({
        externalId: `ah_w_${startDate.replace(/[^0-9]/g, '').slice(0, 14)}_${actType.slice(-8)}`,
        date: dStr,
        name: label,
        durationMin: Math.round(durMin),
        calories: Math.round(kcal)
      });
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = leftover + decoder.decode(value, { stream: true });
    const lines = chunk.split(/\r?\n/);
    leftover = lines.pop() || '';
    for (let i = 0; i < lines.length; i++) processLine(lines[i]);
  }
  if (leftover) processLine(leftover);

  const weights = [];
  weightByDate.forEach((weightKg, date) => {
    const bmrSum = bmrByDate.get(date);
    weights.push({
      date,
      weightKg,
      bodyFatPct: fatPctByDate.get(date),
      leanMassKg: leanByDate.get(date),
      bmrKcal: (bmrSum && bmrSum >= 600 && bmrSum <= 4500) ? Math.round(bmrSum) : undefined
    });
  });

  return {
    device: 'apple_health_export',
    todaySteps: Math.round(todayStepsSum),
    todayStepsDate: today,
    weights,
    workouts
  };
}

async function handleAppleHealthFileUpload(input) {
  const file = input?.files?.[0];
  if (!file) return;
  const statusEl = document.getElementById('apple-health-import-status');
  const setStatus = (msg, isErr = false) => {
    if (!statusEl) return;
    statusEl.classList.remove('hidden');
    statusEl.className = `rounded-lg border px-3 py-2 text-[11px] font-bold ${isErr ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-white/90 border-indigo-200 text-indigo-900'}`;
    statusEl.textContent = msg;
  };
  try {
    setStatus(`⏳ "${file.name}" 분석 중... (용량이 크면 5~15초 걸릴 수 있어요)`);
    const isZip = file.name.toLowerCase().endsWith('.zip') || file.type.includes('zip');
    const stream = isZip ? await extractXmlStreamFromZip(file) : file.stream();
    const payload = await parseAppleHealthExportStream(stream);
    const { addedWorkouts, updatedSteps, weightMsg } = applyHealthConnectPayload(payload);
    const parts = [];
    if (weightMsg) parts.push(weightMsg);
    if (addedWorkouts > 0) parts.push(`운동 ${addedWorkouts}건 추가`);
    if (updatedSteps) parts.push(`오늘 걸음 ${payload.todaySteps.toLocaleString()}보 반영`);
    const summary = parts.length > 0 ? parts.join(' · ') : '새로 반영할 최근 데이터가 없거나 이미 모두 최신 상태입니다.';
    setStatus(`✅ Apple 건강 가져오기 완료 — ${summary}`);
    showToast(`🍎 Apple 건강: ${summary}`);
    try { window.CloudSync?.trackEvent?.('apple_health_import'); } catch (_) {}
  } catch (err) {
    setStatus(`⚠️ ${err?.message || '파일 분석 중 오류가 발생했습니다.'}`, true);
    showToast('Apple 건강 파일 분석 실패', 'error');
  } finally {
    input.value = '';
  }
}

// ===== 갤럭시 워치 · 삼성 헬스 (Health Connect) 클라우드 브릿지 연동 =====
const HC_CODE_CACHE_KEY = 'mj_hc_sync_code_v1';
const HC_LAST_PULL_KEY = 'mj_hc_last_pull_v1';
const HC_STRENGTH_NAME_RE = /웨이트|근력|필라테스|크로스핏|클라이밍|맨몸|스쿼트|푸시업|케틀벨|복근|코어|상체|하체|pt|weight|strength|pilates|resistance|calisthenics/i;
function classifyHealthConnectWorkoutType(name) {
  return HC_STRENGTH_NAME_RE.test(String(name || '')) ? 'strength' : 'cardio';
}

function getHealthSyncBaseUrl() {
  return (typeof MJ_AI_PROXY_URL === 'string' && MJ_AI_PROXY_URL)
    ? MJ_AI_PROXY_URL.replace(/\/+$/, '')
    : 'https://majeunjaro-ai-proxy.myongkkoyariong.workers.dev';
}

const HC_CARD_HIDE_KEY = 'mj_hide_hc_card_v1';
let hcSetupForceOpen = false;
let hcModalForceOpen = null;

function getHealthSyncBtnLabel() {
  const platform = typeof detectHealthSyncPlatform === 'function' ? detectHealthSyncPlatform() : 'desktop';
  if (platform === 'ios') return '🔄 애플건강 동기화';
  if (platform === 'android') return '🔄 삼성헬스 동기화';
  return '🔄 건강앱 동기화';
}

function dismissHealthConnectCard() {
  try { localStorage.setItem(HC_CARD_HIDE_KEY, '1'); } catch (_) {}
  const card = document.getElementById('health-connect-sync-card');
  if (card) card.classList.add('hidden');
  if (typeof showToast === 'function') showToast('건강 연동 카드를 닫았습니다. 프로필 메뉴에서 언제든 다시 연동할 수 있어요.');
}

function toggleAuthModalHealthBox() {
  const body = document.getElementById('hc-modal-body');
  const btn = document.getElementById('hc-modal-toggle-btn');
  if (!body) return;
  const open = body.classList.contains('hidden');
  if (typeof animateMjFold === 'function') animateMjFold(body, open);
  else body.classList.toggle('hidden', !open);
  hcModalForceOpen = open;
  if (btn) btn.textContent = open ? '접기 ▴' : '관리 ▾';
}

function toggleHealthConnectSetup() {
  const panel = document.getElementById('hc-setup-panel');
  const btn = document.getElementById('hc-setup-toggle-btn');
  if (!panel) return;
  const open = panel.classList.contains('hidden');
  if (typeof animateMjFold === 'function') animateMjFold(panel, open);
  else panel.classList.toggle('hidden', !open);
  hcSetupForceOpen = open;
  if (btn) btn.textContent = open ? '설정 ▴' : '설정 ▾';
}

function updateHealthConnectCardUI(code, statusText) {
  applyHealthPlatformUI();
  const card = document.getElementById('health-connect-sync-card');
  const inlineSyncBtn = document.getElementById('hc-inline-sync-btn');
  const pullBtn = document.getElementById('hc-pull-btn');
  const badge = document.getElementById('hc-sync-code-badge');
  const copyBtn = document.getElementById('hc-copy-btn');
  const linkedBadge = document.getElementById('hc-linked-badge');
  const setupPanel = document.getElementById('hc-setup-panel');
  const toggleBtn = document.getElementById('hc-setup-toggle-btn');
  const statusEl = document.getElementById('hc-sync-status');

  // Auth modal mirrored elements
  const mBadge = document.getElementById('hc-modal-linked-badge');
  const mCode = document.getElementById('hc-modal-code-badge');
  const mCopy = document.getElementById('hc-modal-copy-btn');
  const mPull = document.getElementById('hc-modal-pull-btn');
  const mBody = document.getElementById('hc-modal-body');
  const mToggle = document.getElementById('hc-modal-toggle-btn');
  const mStatus = document.getElementById('hc-modal-status');

  const savedCode = code !== undefined ? code : (localStorage.getItem(HC_CODE_CACHE_KEY) || '');
  const last = localStorage.getItem(HC_LAST_PULL_KEY) || '';
  const isLinked = Boolean(savedCode && last);
  const isCardDismissed = localStorage.getItem(HC_CARD_HIDE_KEY) === '1';
  const syncLabel = getHealthSyncBtnLabel();

  if (pullBtn && !pullBtn.disabled) pullBtn.textContent = syncLabel;
  if (inlineSyncBtn && !inlineSyncBtn.disabled) {
    inlineSyncBtn.textContent = syncLabel;
    inlineSyncBtn.classList.toggle('hidden', !isLinked);
  }
  if (mPull && !mPull.disabled) mPull.textContent = syncLabel;

  if (card) {
    // 연동된 사용자는 상단 긴 가로 바를 숨기고 '운동 기록 추가' 옆 동기화 버튼만 노출
    card.classList.toggle('hidden', isLinked || isCardDismissed);
  }

  if (badge) {
    badge.textContent = savedCode;
    badge.classList.toggle('hidden', !savedCode);
  }
  if (copyBtn) copyBtn.classList.toggle('hidden', !savedCode);
  if (linkedBadge) linkedBadge.classList.toggle('hidden', !isLinked);

  if (setupPanel && !hcSetupForceOpen) {
    setupPanel.classList.toggle('hidden', isLinked);
    if (toggleBtn) toggleBtn.textContent = isLinked ? '설정 ▾' : '닫기 ▴';
  }

  const resolvedStatus = statusText !== undefined
    ? statusText
    : (last ? `최근 ${last}` : '미연동');
  if (statusEl) statusEl.textContent = resolvedStatus;

  if (mBadge) {
    mBadge.textContent = isLinked ? '연동됨' : (savedCode ? '코드 발급됨' : '미연동');
    mBadge.className = isLinked
      ? 'px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-extrabold shrink-0'
      : 'px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold shrink-0';
  }
  if (mCode) {
    mCode.textContent = savedCode;
    mCode.classList.toggle('hidden', !savedCode);
  }
  if (mCopy) mCopy.classList.toggle('hidden', !savedCode);
  const iosGuideCodeBtn = document.getElementById('hc-ios-copy-code-btn');
  if (iosGuideCodeBtn) {
    if (savedCode) {
      iosGuideCodeBtn.textContent = `🔑 2. 내 연동 코드 복사 (${savedCode})`;
      iosGuideCodeBtn.className = 'w-full px-2.5 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-[11px] font-bold text-center';
    } else {
      iosGuideCodeBtn.textContent = '🔑 2. 내 연동 코드 발급하기';
      iosGuideCodeBtn.className = 'w-full px-2.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold text-center';
    }
  }
  if (mBody) {
    const shouldOpen = hcModalForceOpen !== null ? hcModalForceOpen : !isLinked;
    mBody.classList.toggle('hidden', !shouldOpen);
    if (mToggle) mToggle.textContent = shouldOpen ? '접기 ▴' : '관리 ▾';
  }
  const isIosClient = (typeof isIosDevice === 'function')
    ? isIosDevice()
    : (/iPad|iPhone|iPod/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  const apkLink = document.getElementById('hc-apk-link');
  const setupDesc = document.getElementById('hc-setup-desc');
  const guideBtn = document.getElementById('hc-guide-open-btn');
  if (isIosClient) {
    if (apkLink) apkLink.classList.add('hidden');
    if (setupDesc) setupDesc.textContent = 'Apple 건강 파일(export.xml)을 올리거나 iPhone 단축어 자동화로 체중·체지방·걸음 수·운동을 연동할 수 있습니다.';
    if (guideBtn) guideBtn.textContent = '🍎 Apple 건강 연동하기';
  }
  if (mStatus) {
    mStatus.textContent = statusText !== undefined
      ? statusText
      : (last ? `최근 동기화: ${last}` : (isIosClient ? 'Apple 건강 파일 가져오기 또는 단축어 자동화로 운동·걸음·체중·인바디를 연동합니다.' : '안드로이드 브릿지 앱과 1회 연동하면 운동·걸음·체중·인바디(제공 시)를 가져옵니다.'));
  }
}

async function getHealthSyncAuthHeader() {
  const idToken = typeof window.CloudSync?.getAiIdToken === 'function'
    ? await window.CloudSync.getAiIdToken()
    : null;
  if (!idToken) return null;
  return { 'Authorization': `Bearer ${idToken}` };
}

async function issueHealthSyncCode() {
  const auth = await getHealthSyncAuthHeader();
  if (!auth) {
    showToast('먼저 구글 또는 카카오 로그인을 해주세요.', 'error');
    return;
  }
  const btn = document.getElementById('hc-pair-btn');
  if (btn) { btn.disabled = true; btn.textContent = '발급 중...'; }
  try {
    const res = await fetch(`${getHealthSyncBaseUrl()}/health-sync/pair`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.code) {
      throw new Error(data?.message || `HTTP ${res.status}`);
    }
    localStorage.setItem(HC_CODE_CACHE_KEY, data.code);
    updateHealthConnectCardUI(data.code, `연동 코드(${data.code})가 준비되었습니다. 브릿지 앱에 붙여넣으세요.`);
    showToast(`연동 코드 발급 완료: ${data.code}`);
  } catch (err) {
    updateHealthConnectCardUI(undefined, `코드 발급 실패: ${err.message || '서버 /health-sync 설정을 확인하세요.'}`);
    showToast('연동 코드 발급 실패', 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🔑 연동 코드 발급/보기'; }
  }
}

async function handleIosGuideCodeButton() {
  const code = localStorage.getItem(HC_CODE_CACHE_KEY) || '';
  if (!code) {
    await issueHealthSyncCode();
    return;
  }
  await copyHealthSyncCode();
}

async function copyHealthSyncCode() {
  const code = localStorage.getItem(HC_CODE_CACHE_KEY) || '';
  if (!code) {
    showToast('먼저 연동 코드를 발급해 주세요.', 'error');
    return;
  }
  try {
    await navigator.clipboard.writeText(code);
    showToast(`연동 코드 ${code} 복사 완료!`);
  } catch (_) {
    showToast(`코드: ${code} (직접 복사해 주세요)`);
  }
}

function applyHealthConnectPayload(data) {
  const today = getTodayStr();
  let addedWorkouts = 0;
  let updatedSteps = false;
  let weightMsg = '';

  const map = getWorkoutLogsMap();
  const seenExternalIds = new Set();
  Object.values(map).forEach(arr => {
    if (!Array.isArray(arr)) return;
    arr.forEach(w => { if (w && w.externalId) seenExternalIds.add(w.externalId); });
  });

  // 1) 운동 세션 추가 (externalId 중복 제거)
  const isAppleSource = data?.device === 'apple_health_export' || data?.device === 'ios_shortcuts';
  const sourceMemoWorkout = isAppleSource ? 'Apple 건강 자동 연동' : '삼성 헬스(헬스 커넥트) 자동 연동';
  const sourceMemoStepDup = isAppleSource ? 'Apple 건강 걸음 수 자동 반영 (별도 걷기·러닝 기록과 중복 방지)' : '삼성 헬스 걸음 수 자동 반영 (별도 걷기·러닝 기록과 중복 방지)';
  const sourceMemoStepEst = isAppleSource ? 'Apple 건강 걸음 수 자동 반영 · [추정] 활동 칼로리' : '삼성 헬스 걸음 수 자동 반영 · [추정] 활동 칼로리';
  const sourceMemoBody = isAppleSource ? 'Apple 건강 연동' : '삼성 헬스(헬스 커넥트) 연동';
  const workouts = Array.isArray(data?.workouts) ? data.workouts : [];
  workouts.forEach(w => {
    const extId = String(w?.externalId || '').trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(w?.date || '')) ? w.date : today;
    if (extId && seenExternalIds.has(extId)) return;

    const minutes = Math.max(0, Math.round(Number(w?.durationMin) || 0));
    const calories = Math.max(0, Math.round(Number(w?.calories) || 0));
    if (minutes === 0 && calories === 0) return;

    if (!Array.isArray(map[date])) map[date] = [];
    const workoutName = String(w?.name || (isAppleSource ? 'Apple 건강 운동' : '헬스 커넥트 운동')).trim();
    const isStrength = classifyHealthConnectWorkoutType(workoutName) === 'strength';
    map[date].push({
      id: 'w_hc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      externalId: extId || undefined,
      source: isAppleSource ? 'apple_health' : 'health_connect',
      date,
      name: workoutName,
      type: isStrength ? 'strength' : 'cardio',
      minutes,
      calories,
      steps: 0,
      distanceKm: 0,
      memo: sourceMemoWorkout
    });
    if (extId) seenExternalIds.add(extId);
    addedWorkouts++;
  });

  // 2) 오늘 걸음 수 (하루 1개 요약 레코드로 갱신 + 체중 기반 보수적 [추정] 활동 칼로리)
  //    같은 날 별도 걷기/러닝 운동 세션이 있으면 중복 합산 방지(0 kcal 유지)
  const estimateStepsActiveKcal = (steps) => {
    const s = Math.max(0, Number(steps) || 0);
    if (s <= 0) return 0;
    const info = (typeof getLatestBodyMetricsForWorkout === 'function')
      ? getLatestBodyMetricsForWorkout()
      : { weight: 70 };
    const w = Math.max(30, Math.min(250, Number(info?.weight) || 70));
    return Math.max(1, Math.round(s * w * 0.0004));
  };
  const hasSeparateStepSession = (items, stepsExtId) => {
    if (!Array.isArray(items)) return false;
    return items.some(x => {
      if (!x || x.externalId === stepsExtId) return false;
      const nm = String(x.name || '').toLowerCase();
      return /걷기|산책|러닝|달리기|조깅|트레드밀|러닝머신|등산|하이킹|walk|run|jog|hike/.test(nm)
        && Number(x.calories || 0) > 0;
    });
  };
  const todaySteps = Math.max(0, Math.round(Number(data?.todaySteps) || 0));
  if (todaySteps > 0) {
    const stepsDate = /^\d{4}-\d{2}-\d{2}$/.test(String(data?.todayStepsDate || '')) ? data.todayStepsDate : today;
    const stepsExtId = `hc_steps_${stepsDate}`;
    if (!Array.isArray(map[stepsDate])) map[stepsDate] = [];
    const hasDupSession = hasSeparateStepSession(map[stepsDate], stepsExtId);
    const estKcal = hasDupSession ? 0 : estimateStepsActiveKcal(todaySteps);
    const stepMemo = hasDupSession ? sourceMemoStepDup : sourceMemoStepEst;
    const existingStep = map[stepsDate].find(x => x && x.externalId === stepsExtId);
    if (existingStep) {
      if (existingStep.steps !== todaySteps || existingStep.calories !== estKcal || existingStep.memo !== stepMemo) {
        existingStep.steps = todaySteps;
        existingStep.calories = estKcal;
        existingStep.caloriesEstimated = !hasDupSession && estKcal > 0;
        existingStep.memo = stepMemo;
        updatedSteps = true;
      }
    } else {
      map[stepsDate].push({
        id: 'w_hc_steps_' + stepsDate,
        externalId: stepsExtId,
        source: 'health_connect',
        date: stepsDate,
        name: '일일 걸음 수 (헬스 커넥트)',
        type: 'cardio',
        minutes: 0,
        calories: estKcal,
        caloriesEstimated: !hasDupSession && estKcal > 0,
        steps: todaySteps,
        distanceKm: 0,
        memo: stepMemo
      });
      updatedSteps = true;
    }
  }

  // 3) 체중 기록(전체 기간 weightHistory + 단일 latestWeightKg 호환) 동기화
  //    상세 인바디 수치가 있는 날짜는 절대 덮어쓰지 않고 hcSynced 배지 플래그만 표시
  const weightEntries = [];
  if (Array.isArray(data?.weightHistory) && data.weightHistory.length > 0) {
    data.weightHistory.forEach(item => {
      if (!item || typeof item !== 'object') return;
      weightEntries.push(item);
    });
  } else {
    weightEntries.push({
      date: data?.latestWeightDate,
      weightKg: data?.latestWeightKg,
      bodyFatPct: data?.latestBodyFatPct,
      leanMassKg: data?.latestLeanMassKg,
      bmrKcal: data?.latestBmrKcal
    });
  }

  let weightAdded = 0;
  let weightUpdated = 0;
  let weightBadged = 0;
  if (!Array.isArray(state.bodyLogs)) state.bodyLogs = [];
  const bodyByDate = new Map();
  state.bodyLogs.forEach(b => { if (b && b.date) bodyByDate.set(b.date, b); });

  weightEntries.forEach(item => {
    const rawW = item?.weightKg;
    const weightVal = rawW !== null && rawW !== undefined && rawW !== '' ? Number(rawW) : NaN;
    if (!Number.isFinite(weightVal) || weightVal < 20 || weightVal > 300) return;
    const roundedW = Number(weightVal.toFixed(1));
    const wDate = /^\d{4}-\d{2}-\d{2}$/.test(String(item?.date || '')) ? item.date : today;

    const rawBfPct = item?.bodyFatPct;
    const bfPctVal = rawBfPct !== null && rawBfPct !== undefined && rawBfPct !== '' ? Number(rawBfPct) : NaN;
    const fatKg = (Number.isFinite(bfPctVal) && bfPctVal > 0 && bfPctVal < 80)
      ? Number((roundedW * (bfPctVal / 100)).toFixed(1)) : undefined;

    const rawBmr = item?.bmrKcal;
    const bmrVal = rawBmr !== null && rawBmr !== undefined && rawBmr !== '' ? Number(rawBmr) : NaN;
    const bmrInt = (Number.isFinite(bmrVal) && bmrVal >= 600 && bmrVal <= 4500)
      ? Math.round(bmrVal) : undefined;

    const rawLean = item?.leanMassKg;
    const leanFromItem = rawLean !== null && rawLean !== undefined && rawLean !== '' ? Number(rawLean) : NaN;
    const leanKg = Number.isFinite(leanFromItem) && leanFromItem >= 20 && leanFromItem <= 120
      ? leanFromItem
      : (fatKg !== undefined && (roundedW - fatKg) >= 20 ? (roundedW - fatKg) : NaN);
    const estRatio = typeof getEstimatedMuscleRatio === 'function'
      ? getEstimatedMuscleRatio()
      : (state?.profile?.gender === 'female' ? 0.52 : 0.57);
    const estMuscle = (Number.isFinite(leanKg) && leanKg >= 20 && leanKg <= 120)
      ? Number((leanKg * estRatio).toFixed(1)) : undefined;

    const existingBody = bodyByDate.get(wDate);
    if (!existingBody) {
      const entry = {
        id: 'body-hc-' + wDate,
        date: wDate,
        weight: roundedW,
        source: isAppleSource ? 'apple_health' : 'health_connect',
        hcSynced: true,
        memo: sourceMemoBody
      };
      if (fatKg !== undefined) entry.bodyFat = fatKg;
      if (estMuscle !== undefined) { entry.muscle = estMuscle; entry.muscleEstimated = true; }
      if (bmrInt !== undefined) entry.bmr = bmrInt;
      state.bodyLogs.push(entry);
      bodyByDate.set(wDate, entry);
      weightAdded++;
    } else if (!existingBody.muscle || existingBody.muscleEstimated) {
      let changed = false;
      if (!existingBody.fat && !existingBody.bodyFat) {
        if (Math.abs(Number(existingBody.weight) - roundedW) >= 0.05) { existingBody.weight = roundedW; changed = true; }
        if (fatKg !== undefined && !existingBody.bodyFat) { existingBody.bodyFat = fatKg; changed = true; }
        if (bmrInt !== undefined && !existingBody.bmr) { existingBody.bmr = bmrInt; changed = true; }
      }
      if (estMuscle !== undefined && !existingBody.muscle) {
        existingBody.muscle = estMuscle;
        existingBody.muscleEstimated = true;
        changed = true;
      }
      if (!existingBody.hcSynced) { existingBody.hcSynced = true; changed = true; }
      if (changed) {
        existingBody.source = existingBody.source || 'health_connect';
        weightUpdated++;
      }
    } else if (!existingBody.hcSynced) {
      // 상세 인바디 기록 보호: 수치는 건드리지 않고 연동 확인 배지만 표시
      existingBody.hcSynced = true;
      weightBadged++;
    }
  });

  if (weightAdded > 0 || weightUpdated > 0 || weightBadged > 0) {
    const wParts = [];
    if (weightAdded > 0) wParts.push(`체중 ${weightAdded}일 추가`);
    if (weightUpdated > 0) wParts.push(`체중 ${weightUpdated}일 갱신`);
    if (weightBadged > 0) wParts.push(`연동 배지 ${weightBadged}건 표시`);
    weightMsg = wParts.join(' · ');
  }

  if (addedWorkouts > 0 || updatedSteps || weightMsg) {
    saveAll();
    renderWorkoutsSection();
    if (typeof renderDashboard === 'function') renderDashboard();
    if (typeof renderUnifiedCalendars === 'function') renderUnifiedCalendars();
    if (typeof renderBody === 'function') renderBody();
  }
  return { addedWorkouts, updatedSteps, weightMsg };
}

async function pullHealthConnectData(silent = false) {
  if (!silent) {
    const savedCode = localStorage.getItem(HC_CODE_CACHE_KEY) || '';
    const lastPull = localStorage.getItem(HC_LAST_PULL_KEY) || '';
    const setupPanel = document.getElementById('hc-setup-panel');
    const toggleBtn = document.getElementById('hc-setup-toggle-btn');

    // 처음 연동하는 경우: 설정 패널 펼치고 가이드 모달(1단계) 먼저 표시
    if (!savedCode || !lastPull) {
      if (setupPanel && setupPanel.classList.contains('hidden')) {
        setupPanel.classList.remove('hidden');
        hcSetupForceOpen = true;
        if (toggleBtn) toggleBtn.textContent = '설정 ▴';
      }
      openHealthGuideModal(undefined, 1);
      return;
    }
    // 이미 연동된 경우: 접힌 상태를 유지하고 곧바로 동기화 실행
  }
  const auth = await getHealthSyncAuthHeader();
  if (!auth) {
    if (!silent) showToast('먼저 구글 또는 카카오 로그인을 해주세요.', 'error');
    return;
  }
  const pullBtns = [
    document.getElementById('hc-pull-btn'),
    document.getElementById('hc-inline-sync-btn'),
    document.getElementById('hc-modal-pull-btn')
  ].filter(Boolean);
  if (!silent) pullBtns.forEach(b => { b.disabled = true; b.textContent = '동기화 중...'; });
  try {
    const res = await fetch(`${getHealthSyncBaseUrl()}/health-sync`, {
      method: 'GET',
      headers: auth
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.message || `HTTP ${res.status}`);

    if (json?.code) {
      localStorage.setItem(HC_CODE_CACHE_KEY, json.code);
    }
    if (!json?.data) {
      updateHealthConnectCardUI(json?.code || undefined, '아직 브릿지 앱에서 전송된 기록이 없습니다. 앱에서 3번(전송)을 눌러주세요.');
      if (!silent) showToast('전송된 헬스 커넥트 데이터가 없습니다.');
      return;
    }
    const { addedWorkouts, updatedSteps, weightMsg } = applyHealthConnectPayload(json.data);
    const stamp = new Date().toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    localStorage.setItem(HC_LAST_PULL_KEY, stamp);

    const parts = [];
    if (addedWorkouts > 0) parts.push(`운동 ${addedWorkouts}건 추가`);
    if (updatedSteps) parts.push('걸음 수 반영');
    if (weightMsg) parts.push(weightMsg);
    const summary = parts.length > 0 ? parts.join(' · ') : '이미 모두 최신 상태입니다';
    updateHealthConnectCardUI(json?.code || undefined, `동기화 완료 (${stamp}) — ${summary}`);
    try { window.CloudSync?.trackEvent?.('health_sync_ok'); } catch (_) {}
    if (!silent) showToast(`헬스 커넥트: ${summary}`);
  } catch (err) {
    if (!silent) {
      updateHealthConnectCardUI(undefined, `동기화 실패: ${err.message || '서버 확인 필요'}`);
      showToast('헬스 커넥트 가져오기 실패', 'error');
    }
  } finally {
    if (!silent) {
      const lbl = getHealthSyncBtnLabel();
      pullBtns.forEach(b => { b.disabled = false; b.textContent = lbl; });
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  updateHealthConnectCardUI();
});
