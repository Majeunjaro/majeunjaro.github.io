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
    title: '남성 · 꾸준히 감량 중',
    badge: '175cm · 89 → 83.2kg',
    tag: '입문 추천',
    desc: '프리필드 5mg×4 · 7.5mg×4 재고 포함. 체내 농도 그래프, 체성분 변화, 다음 투약일을 한눈에 보기 좋습니다.'
  },
  {
    id: 'female',
    title: '여성 · 2.5 → 5mg 증량기',
    badge: '162cm · 68 → 63.4kg',
    tag: '식단·부작용',
    desc: '프리필드 2.5mg×4 · 5mg×4. 용량을 올릴 때 농도 변화와 울렁거림·단백질 식단 기록을 함께 볼 수 있어요.'
  },
  {
    id: 'kwikpen_normal',
    title: '일반 · 퀵펜 1개 (1개월치)',
    badge: '170cm · 78 → 74.1kg',
    tag: '퀵펜 입문',
    desc: '5mg 퀵펜 1개로 정석 주 1회(4회) 사용 중(개봉 10일 차 · 2회 완료)인 예시예요. 잔량·30일 기한을 바로 확인해 보세요.'
  },
  {
    id: 'obese_prefilled',
    title: '고도비만 · 프리필드 집중 감량',
    badge: '172cm · 118 → 108.5kg',
    tag: '프리필드·루틴',
    desc: '프리필드 7.5mg×4 · 10mg×4 재고와 수분·단백질·공복 타이머 루틴을 체험하기 좋은 예시예요.'
  },
  {
    id: 'obese_kwikpen',
    title: '고도비만 · 퀵펜 나눠맞기',
    badge: '176cm · 114 → 106.2kg',
    tag: '퀵펜 클릭',
    desc: '10mg 퀵펜 나눠맞기 2주차 사용 중(개봉 14일 차 · 2회 완료) + 미개봉 10mg 예비 1개 재고 예시예요. 잔여 클릭·30일 기한을 바로 볼 수 있어요.'
  },
  {
    id: 'maintain',
    title: '유지기 · 주 7일 간격 연장',
    badge: '168cm · 62.5kg 유지',
    tag: '유지·분석',
    desc: '프리필드 5mg×4. 목표 체중 달성 후 주기를 늘렸을 때 식욕 마지노선과 체중 유지 흐름을 볼 수 있어요.'
  }
];

const DEMO_TOUR_STEPS = [
  { tab: 'dashboard', label: '① 홈·농도', hint: '다음 투약 요약과 내 현황, [AI 리포트]·[진료용 요약] 버튼을 눌러보고, 오늘 컨디션 체크 바와 통합 그래프를 확인해 보세요.' },
  { tab: 'injections', label: '② 투약 기록', hint: '맨 위 [변경 ▾]을 눌러 기본 주기를 바꾸거나, 새 주사 날짜·부위를 자유롭게 눌러보세요.' },
  { tab: 'stock', label: '③ 퀵펜·재고', hint: '보유 펜·퀵펜을 넣으면 소진 예정일과 클릭 수 나눠맞기 표를 자동으로 계산해 줍니다.' },
  { tab: 'simulator', label: '④ 시뮬레이터', hint: '플랜 A와 플랜 B의 용량·주기를 다르게 넣어 앞으로 8주 농도 곡선을 비교해 보세요.' },
  { tab: 'body', label: '⑤ 체성분·인증카드', hint: '[+ 기록하기 ▾]를 열어 인바디 사진 인식·수치 입력을 해보고, 홈이나 리포트에서 [인증 카드]도 눌러보세요!' },
  { tab: 'meals', label: '⑥ 식단·운동', hint: '식단 사진·운동을 기록하면 홈 요약, 단백질 체크, 통합 달력(섭취+/소모-)과 진료 리포트에 자동 연동됩니다.' }
];

let activeDemoTourTab = 'dashboard';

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
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-1.5">
            <span class="text-sm font-extrabold text-slate-900">${s.title}</span>
            ${s.tag ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700">${s.tag}</span>` : ''}
          </div>
          <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 shrink-0">${s.badge}</span>
        </div>
        <p class="text-[11px] text-slate-600 mt-1.5 leading-relaxed">${s.desc}</p>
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
  const workoutLogs = {};

  const cfg = {
    male: {
      gender: 'male', height: 175, goalWeight: 76, startW: 89.2, endW: 83.2,
      startFat: 25.8, endFat: 20.6, startMus: 35.4, endMus: 35.0, bmr: 1760,
      regimen: { dose: 5, interval: 5 },
      dosesByIdx: () => 5,
      penStock: { byDose: { '5': 4, '7.5': 4 } },
      penType: 'prefilled',
      kwikpen: { penDose: 10, targetDose: 5, interval: 5, includeGoldenDose: false, stock: {}, activePen: null }
    },
    female: {
      gender: 'female', height: 162, goalWeight: 56, startW: 68.0, endW: 63.4,
      startFat: 23.4, endFat: 19.3, startMus: 24.1, endMus: 23.8, bmr: 1380,
      regimen: { dose: 5, interval: 7 },
      dosesByIdx: (i) => i < 2 ? 2.5 : 5,
      penStock: { byDose: { '2.5': 4, '5': 4 } },
      penType: 'prefilled',
      kwikpen: { penDose: 5, targetDose: 5, interval: 7, includeGoldenDose: false, stock: {}, activePen: null }
    },
    kwikpen_normal: {
      gender: 'female', height: 170, goalWeight: 66, startW: 78.2, endW: 74.1,
      startFat: 27.6, endFat: 24.1, startMus: 25.2, endMus: 25.0, bmr: 1490,
      regimen: { dose: 5, interval: 7 },
      dosesByIdx: () => 5,
      penStock: { byDose: {} },
      penType: 'kwikpen',
      kwikpenDose: 5,
      kwikpen: {
        penDose: 5,
        targetDose: 5,
        interval: 7,
        includeGoldenDose: false,
        stock: { '5': 0 },
        activePen: {
          penDose: 5,
          totalMg: 20,
          usedMg: 10,
          openedDate: addDays(today, -10),
          shotsCount: 2,
          includeGoldenDose: false
        }
      }
    },
    obese_prefilled: {
      gender: 'male', height: 172, goalWeight: 82, startW: 118.4, endW: 108.5,
      startFat: 47.2, endFat: 38.4, startMus: 38.8, endMus: 38.2, bmr: 1980,
      regimen: { dose: 7.5, interval: 5 },
      dosesByIdx: (i) => i < 3 ? 5 : 7.5,
      penStock: { byDose: { '7.5': 4, '10': 4 } },
      penType: 'prefilled',
      kwikpen: { penDose: 10, targetDose: 7.5, interval: 5, includeGoldenDose: false, stock: {}, activePen: null }
    },
    obese_kwikpen: {
      gender: 'male', height: 176, goalWeight: 84, startW: 114.2, endW: 106.2,
      startFat: 44.5, endFat: 37.1, startMus: 39.2, endMus: 38.9, bmr: 2010,
      regimen: { dose: 7.5, interval: 7 },
      dosesByIdx: (i) => i < 2 ? 5 : 7.5,
      penStock: { byDose: {} },
      penType: 'kwikpen',
      kwikpenDose: 10,
      kwikpen: {
        penDose: 10,
        targetDose: 7.5,
        interval: 7,
        includeGoldenDose: false,
        stock: { '10': 1 },
        activePen: {
          penDose: 10,
          totalMg: 40,
          usedMg: 15,
          openedDate: addDays(today, -14),
          shotsCount: 2,
          includeGoldenDose: false
        }
      }
    },
    maintain: {
      gender: 'female', height: 168, goalWeight: 62, startW: 63.1, endW: 62.4,
      startFat: 17.6, endFat: 17.0, startMus: 24.8, endMus: 24.9, bmr: 1410,
      regimen: { dose: 5, interval: 7 },
      dosesByIdx: () => 5,
      penStock: { byDose: { '5': 4 } },
      penType: 'prefilled',
      kwikpen: { penDose: 5, targetDose: 5, interval: 7, includeGoldenDose: false, stock: {}, activePen: null }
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
      penType: cfg.penType || 'prefilled',
      kwikpenDose: cfg.penType === 'kwikpen' ? (cfg.kwikpenDose || 10) : null,
      clicks: cfg.penType === 'kwikpen' ? Math.round((dose / (cfg.kwikpenDose || 10)) * 60) : null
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

    // 최근 14일 운동 샘플 (유산소 + 근력 혼합)
    if (day <= 13 && (day % 2 === 0 || day === 1)) {
      const wList = [];
      if (day % 4 === 0) {
        wList.push({
          id: `demo_wo_${day}_s`,
          date: d,
          type: 'strength',
          title: day % 8 === 0 ? '하체·코어 근력 루틴' : '상체·등 근력 운동',
          minutes: 35,
          calories: 210,
          steps: 1200,
          distanceKm: 0,
          createdAt: Date.now() - day * 86400000 + 3600000
        });
      }
      wList.push({
        id: `demo_wo_${day}_c`,
        date: d,
        type: 'cardio',
        title: day % 3 === 0 ? '빠르게 걷기 (경사)' : '야외 산책 걷기',
        minutes: day % 3 === 0 ? 40 : 30,
        calories: day % 3 === 0 ? 250 : 160,
        steps: day % 3 === 0 ? 6800 : 5100,
        distanceKm: day % 3 === 0 ? 3.8 : 2.9,
        createdAt: Date.now() - day * 86400000 + 7200000
      });
      workoutLogs[d] = wList;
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
    kwikpen: cfg.kwikpen,
    appetiteLogs,
    sideEffectLogs,
    dailyHabits,
    mealLogs,
    workoutLogs,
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
      topBtn.classList.add('hidden');
      topBtn.style.display = 'none';
    } else {
      topBtn.style.display = '';
      topBtn.textContent = '👀 가상 데이터로 전 기능 체험하기';
      topBtn.onclick = openDemoModal;
      topBtn.className = 'px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-extrabold whitespace-nowrap shadow-xs transition-colors';
    }
  }

  if (!banner) return;
  if (!activeId) {
    banner.classList.add('hidden');
    banner.style.display = 'none';
    return;
  }
  const meta = DEMO_SCENARIOS.find(s => s.id === activeId);
  if (label) label.textContent = meta ? `${meta.title} · 가상 데이터 둘러보기` : '가상 데이터로 둘러보는 중입니다';
  const bar = document.getElementById('demo-tour-bar');
  const hint = document.getElementById('demo-tour-hint');
  if (bar) {
    bar.innerHTML = DEMO_TOUR_STEPS.map(st => {
      const isCur = activeDemoTourTab === st.tab;
      return `<button type="button" onclick="goDemoTourStep('${st.tab}')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all shrink-0 ${
        isCur
          ? 'bg-indigo-600 text-white shadow-xs'
          : 'bg-white/90 text-indigo-800 border border-indigo-200/80 hover:bg-indigo-100'
      }">${st.label}</button>`;
    }).join('');
  }
  if (hint) {
    const curStep = DEMO_TOUR_STEPS.find(st => st.tab === activeDemoTourTab) || DEMO_TOUR_STEPS[0];
    hint.textContent = `💡 해보기: ${curStep.hint}`;
  }
  banner.classList.remove('hidden');
  banner.style.display = 'block';
}

function goDemoTourStep(tab) {
  activeDemoTourTab = tab;
  if (typeof switchTab === 'function') switchTab(tab);
  renderDemoBanner();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function startDemoMode(scenarioId) {
  window.CloudSync?.trackEvent?.('demo_enter');
  if (scenarioId) window.CloudSync?.trackEvent?.('demo_' + String(scenarioId));
  if (typeof showToast === 'function') showToast('⏳ 체험 데이터를 불러오는 중...');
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
  activeDemoTourTab = 'dashboard';
  if (typeof switchTab === 'function') switchTab('dashboard');
  renderDemoBanner();
  const meta = DEMO_SCENARIOS.find(s => s.id === scenarioId);
  showToast(`👀 '${meta?.title || '체험'}' 30일 가상 데이터를 불러왔습니다. (실제 기록 보호 중)`);
  if (typeof showAppAlert === 'function') {
    setTimeout(() => {
      showAppAlert(
        '체험 모드로 둘러보기 👀',
        `'${meta?.title || '체험'}' 가상 30일 데이터입니다. 실제 기록은 안전하게 보호돼요.\n\n로그인하면 복잡한 설정 없이 AI 분석을 하루 ${typeof getFreeAiDailyLimit === 'function' ? getFreeAiDailyLimit() : 10}회 무료로 쓸 수 있어요!\n\n다 둘러보셨으면 상단의 빨간 [■ 체험 종료] 버튼을 눌러 내 기록으로 돌아가세요!`
      );
    }, 180);
  } else if (typeof openConfirm === 'function') {
    setTimeout(() => {
      openConfirm(
        '체험 모드로 둘러보기 👀',
        `'${meta?.title || '체험'}' 가상 30일 데이터입니다. 로그인하면 복잡한 설정 없이 AI 분석을 하루 ${typeof getFreeAiDailyLimit === 'function' ? getFreeAiDailyLimit() : 10}회 무료로 쓸 수 있어요! 다 둘러보셨으면 상단의 빨간 [■ 체험 종료] 버튼을 눌러 내 기록으로 돌아가세요!`,
        null
      );
    }, 180);
  }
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
  activeDemoTourTab = 'dashboard';
  renderDemoBanner();
  const hasRealInj = Array.isArray(state?.injections) && state.injections.length > 0;
  const inKakao = typeof isKakaoInApp === 'function' && isKakaoInApp();
  const isPwa = typeof isStandaloneMode === 'function' && isStandaloneMode();
  if (inKakao && typeof openConfirm === 'function') {
    openConfirm(
      '체험을 마치셨나요?',
      '카카오톡 안에서는 구글 로그인과 홈 화면 앱 추가가 제한돼요. 지금 Safari·Chrome 외부 브라우저로 열어 웹앱으로 추가해 볼까요?',
      () => { if (typeof openInExternalBrowser === 'function') openInExternalBrowser(); }
    );
  } else if (!isPwa && typeof openConfirm === 'function') {
    openConfirm(
      '체험을 마치셨나요?',
      '홈 화면에 웹앱으로 추가해 두면 매일 1초 만에 열 수 있어요. 지금 앱 설치 안내를 볼까요?',
      () => { if (typeof handlePwaInstallClick === 'function') handlePwaInstallClick(); }
    );
  } else if (!hasRealInj && typeof openConfirm === 'function') {
    openConfirm(
      '체험을 마치셨나요?',
      '내 기록은 아직 비어 있어요. 지금 [투약 기록] 탭으로 이동해 첫 주사일을 바로 등록해 볼까요?',
      () => { if (typeof switchTab === 'function') switchTab('injections'); }
    );
  } else {
    showToast('체험 모드를 종료하고 내 기록으로 돌아왔습니다.');
  }
}

// 새로고침 시 체험 모드 배너 복원
if (isDemoModeActive()) {
  window.__MJ_DEMO_MODE__ = true;
  document.addEventListener('DOMContentLoaded', renderDemoBanner);
}
