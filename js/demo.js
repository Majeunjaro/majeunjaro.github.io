// =========================================================================
// 마즌자로 · 첫 방문자 체험 모드 모듈 (js/demo.js)
// 최근 30일 가상 데이터 프리셋(남성 · 여성 · 고도비만 · 유지기)을 안전하게 로드하며,
// 진입 전 실제 기록을 임시 백업하고 클라우드 동기화를 차단해 원본 데이터를 보호합니다.
// =========================================================================

const DEMO_BACKUP_KEY = 'mj_demo_backup_v1';
const DEMO_ACTIVE_KEY = 'mj_demo_active_v1';

const DEMO_SCENARIOS = [
  {
    id: 'male',
    title: '남성 (일반 감량)',
    badge: '175cm · 89 → 83.2kg',
    desc: '5mg 5일 주기 투약 중 · 주 2회 운동 · 안정적인 감량 추세'
  },
  {
    id: 'female',
    title: '여성 (표준 감량)',
    badge: '162cm · 68 → 63.4kg',
    desc: '2.5mg → 5mg 증량 단계 · 단백질 중심 식단 · 가벼운 울렁거림 기록'
  },
  {
    id: 'obese',
    title: '고도비만 (단계별 증량)',
    badge: '172cm · 118 → 108.5kg',
    desc: '5mg → 7.5mg 증량 · 수분/공복 루틴 병행 · 퀵펜 관리 포함'
  },
  {
    id: 'maintain',
    title: '유지기 (7일 연장)',
    badge: '168cm · 62.5kg 유지',
    desc: '5mg 7일 주기 연장 · 식욕 마지노선 분석 · 균형 식단 기록'
  }
];

function isDemoModeActive() {
  try { return sessionStorage.getItem(DEMO_ACTIVE_KEY) !== null; } catch { return false; }
}

function getActiveDemoScenario() {
  try { return sessionStorage.getItem(DEMO_ACTIVE_KEY) || ''; } catch { return ''; }
}

function openDemoModal() {
  const modal = document.getElementById('demo-modal');
  const grid = document.getElementById('demo-scenario-grid');
  if (grid) {
    const cur = getActiveDemoScenario();
    grid.innerHTML = DEMO_SCENARIOS.map(s => `
      <button type="button" onclick="startDemoMode('${s.id}')" class="w-full text-left p-3.5 rounded-xl border transition-all ${
        cur === s.id
          ? 'border-indigo-600 bg-indigo-50'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
      }">
        <div class="flex items-center justify-between gap-2">
          <span class="text-sm font-bold text-slate-900">${s.title}</span>
          <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 shrink-0">${s.badge}</span>
        </div>
        <p class="text-[11px] text-slate-500 mt-1">${s.desc}</p>
      </button>`).join('');
  }
  modal?.classList.remove('hidden');
}

function closeDemoModal() {
  document.getElementById('demo-modal')?.classList.add('hidden');
}

function buildDemoPayload(scenarioId) {
  const today = getTodayStr();
  const sites = ['복부 왼쪽', '복부 오른쪽', '허벅지 왼쪽', '허벅지 오른쪽'];
  const injections = [];
  const bodyLogs = [];
  const appetiteLogs = {};
  const sideEffectLogs = {};
  const dailyHabits = {};
  const mealLogs = {};

  const cfg = {
    male: {
      gender: 'male', height: 175, goalWeight: 76, startW: 89.2, endW: 83.2,
      startFat: 25.8, endFat: 20.6, startMus: 35.4, endMus: 35.0, bmr: 1760,
      regimen: { dose: 5, interval: 5 },
      dosesByIdx: () => 5,
      penStock: { 5: 3, 7.5: 1 }
    },
    female: {
      gender: 'female', height: 162, goalWeight: 56, startW: 68.0, endW: 63.4,
      startFat: 23.4, endFat: 19.3, startMus: 24.1, endMus: 23.8, bmr: 1380,
      regimen: { dose: 5, interval: 7 },
      dosesByIdx: (i) => i < 2 ? 2.5 : 5,
      penStock: { 2.5: 1, 5: 3 }
    },
    obese: {
      gender: 'male', height: 172, goalWeight: 82, startW: 118.4, endW: 108.5,
      startFat: 47.2, endFat: 38.4, startMus: 38.8, endMus: 38.2, bmr: 1980,
      regimen: { dose: 7.5, interval: 5 },
      dosesByIdx: (i) => i < 3 ? 5 : 7.5,
      penStock: { 5: 1, 7.5: 3 }
    },
    maintain: {
      gender: 'female', height: 168, goalWeight: 62, startW: 63.1, endW: 62.4,
      startFat: 17.6, endFat: 17.0, startMus: 24.8, endMus: 24.9, bmr: 1410,
      regimen: { dose: 5, interval: 7 },
      dosesByIdx: () => 5,
      penStock: { 5: 4 }
    }
  }[scenarioId] || null;

  if (!cfg) return null;

  // 투약 기록 (최근 30일)
  const interval = cfg.regimen.interval;
  const injDates = [];
  for (let offset = -28; offset <= -1; offset += interval) {
    injDates.push(addDays(today, offset));
  }
  injDates.forEach((d, idx) => {
    const dose = cfg.dosesByIdx(idx);
    injections.push({
      id: `demo_inj_${idx}`,
      date: d,
      time: idx % 2 === 0 ? '20:00' : '21:00',
      dose,
      site: sites[idx % sites.length],
      memo: idx === injDates.length - 1 ? '체험용 최근 투약' : '',
      penType: scenarioId === 'obese' ? 'kwikpen' : 'prefilled',
      kwikpenDose: scenarioId === 'obese' ? 10 : null,
      clicks: scenarioId === 'obese' ? Math.round((dose / 10) * 60) : null
    });
  });

  // 체성분 · 식욕 · 부작용 · 수분/단백질 · 식단 기록 (최근 30일)
  const sampleMeals = [
    { type: 'breakfast', name: '그릭요거트 & 블루베리, 삶은 달걀 2개', calories: 310, protein: 24, carbs: 26, fat: 12 },
    { type: 'lunch', name: '닭가슴살 샐러드 & 현미밥 반 공기', calories: 440, protein: 35, carbs: 42, fat: 11 },
    { type: 'dinner', name: '두부구이 정식 & 된장국', calories: 390, protein: 25, carbs: 32, fat: 16 },
    { type: 'snack', name: '무가당 단백질 쉐이크 1팩', calories: 160, protein: 25, carbs: 6, fat: 3 }
  ];

  for (let day = 29; day >= 0; day--) {
    const d = addDays(today, -day);
    const t = (29 - day) / 29;
    const wave = Math.sin(day * 1.1) * 0.35;

    // 체성분 기록 (약 2일 간격 + 오늘)
    if (day % 2 === 0 || day === 0) {
      const weight = Number((cfg.startW + (cfg.endW - cfg.startW) * t + wave).toFixed(1));
      const bodyFat = Number((cfg.startFat + (cfg.endFat - cfg.startFat) * t + wave * 0.5).toFixed(1));
      const muscle = Number((cfg.startMus + (cfg.endMus - cfg.startMus) * t).toFixed(1));
      const bmr = Math.round(cfg.bmr - t * 25 + Math.cos(day) * 8);
      bodyLogs.push({
        id: `demo_body_${day}`,
        date: d,
        weight,
        bodyFat,
        muscle,
        bmr,
        memo: '',
        tags: day % 6 === 0 ? ['workout'] : day === 9 ? ['cheat'] : [],
        photo: null
      });
    }

    // 식욕 억제 점수 (1~5)
    appetiteLogs[d] = day % 5 === 1 ? 5 : day % 5 === 0 ? 4 : day % 7 === 0 ? 2 : 4;

    // 부작용 로그 (가끔 울렁거림·변비)
    if (day === 12 || day === 22) sideEffectLogs[d] = ['nausea'];
    if (day === 7) sideEffectLogs[d] = ['constipation'];
    if (day === 17) sideEffectLogs[d] = ['heartburn'];

    // 수분 · 단백질
    dailyHabits[d] = {
      water: 1500 + (day % 4) * 250,
      protein: 65 + (day % 5) * 10,
      fastingHours: day % 2 === 0 ? 16 : null
    };

    // 최근 5일 식단 샘플
    if (day <= 4) {
      mealLogs[d] = sampleMeals.slice(0, day === 0 ? 3 : 4).map((m, idx) => ({
        id: `demo_meal_${day}_${idx}`,
        ...m,
        createdAt: Date.now() - day * 86400000 + idx * 1000
      }));
    }
  }

  return {
    regimen: cfg.regimen,
    injections,
    bodyLogs,
    goalWeight: cfg.goalWeight,
    profile: { gender: cfg.gender, height: cfg.height, age: 34 },
    penStock: cfg.penStock,
    stockHistory: [],
    kwikpen: { penDose: 10, targetDose: cfg.regimen.dose, interval: cfg.regimen.interval, includeGoldenDose: false, pens: [] },
    appetiteLogs,
    sideEffectLogs,
    dailyHabits,
    mealLogs,
    fasting: { active: false, startTs: null, goalHours: 16 }
  };
}

function renderDemoBanner() {
  const banner = document.getElementById('demo-mode-banner');
  const label = document.getElementById('demo-mode-label');
  const topBtn = document.getElementById('top-demo-toggle-btn');
  const activeId = getActiveDemoScenario();

  if (topBtn) {
    if (activeId) {
      topBtn.textContent = '⏹ 체험 종료';
      topBtn.onclick = exitDemoMode;
      topBtn.className = 'px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold whitespace-nowrap transition-colors';
    } else {
      topBtn.textContent = '👀 체험하기';
      topBtn.onclick = openDemoModal;
      topBtn.className = 'px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 text-indigo-700 text-[11px] font-bold whitespace-nowrap transition-colors';
    }
  }

  if (!banner) return;
  if (!activeId) {
    banner.classList.add('hidden');
    banner.style.display = 'none';
    return;
  }
  const meta = DEMO_SCENARIOS.find(s => s.id === activeId);
  if (label) label.textContent = meta ? `체험 모드 · ${meta.title} (${meta.badge})` : '체험 모드 중';
  banner.classList.remove('hidden');
  banner.style.display = 'block';
}

function startDemoMode(scenarioId) {
  window.CloudSync?.trackEvent?.('demo_enter');
  if (scenarioId) window.CloudSync?.trackEvent?.('demo_' + String(scenarioId));
  const payload = buildDemoPayload(scenarioId);
  if (!payload) return;

  // 처음 진입할 때만 기존 실제 데이터 백업
  if (!isDemoModeActive()) {
    try {
      const backup = typeof exportStatePayload === 'function' ? exportStatePayload(true) : null;
      if (backup) sessionStorage.setItem(DEMO_BACKUP_KEY, JSON.stringify(backup));
    } catch (_) {}
  }

  window.__MJ_DEMO_MODE__ = true;
  try { sessionStorage.setItem(DEMO_ACTIVE_KEY, scenarioId); } catch (_) {}

  if (typeof applyCloudPayload === 'function') {
    applyCloudPayload(payload, false);
  }
  renderDemoBanner();
  closeDemoModal();
  if (typeof closeOnboardingModal === 'function') closeOnboardingModal();
  if (typeof switchTab === 'function') switchTab('dashboard');
  const meta = DEMO_SCENARIOS.find(s => s.id === scenarioId);
  showToast(`👀 '${meta?.title || '체험'}' 30일 가상 데이터를 불러왔습니다. (실제 기록 보호 중)`);
}

function exitDemoMode() {
  window.__MJ_DEMO_MODE__ = false;
  let backup = null;
  try {
    const raw = sessionStorage.getItem(DEMO_BACKUP_KEY);
    if (raw) backup = JSON.parse(raw);
    sessionStorage.removeItem(DEMO_BACKUP_KEY);
    sessionStorage.removeItem(DEMO_ACTIVE_KEY);
  } catch (_) {}

  if (typeof applyCloudPayload === 'function') {
    applyCloudPayload(backup || null, !backup);
  }
  renderDemoBanner();
  showToast('체험 모드를 종료하고 내 기록으로 돌아왔습니다.');
}

// 새로고침 시 체험 모드 배너 복원
if (isDemoModeActive()) {
  window.__MJ_DEMO_MODE__ = true;
  document.addEventListener('DOMContentLoaded', renderDemoBanner);
}
