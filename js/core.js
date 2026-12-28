// =========================================================================
// 마즌자로 · 공통 핵심 모듈 (js/core.js)
// 상수 · 상태 · 저장소 · 테마 · PWA · 모달 · 약동학(PK) · 캘린더(.ics) · 초기화
// =========================================================================
const HALF_LIFE_DAYS = 5.0;
const DOSES = [2.5, 5, 7.5, 10, 12.5, 15];
const INTERVAL_OPTIONS = [1, 2, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const INJECTION_SITE_GROUPS = [
  { group: '복부 (배)', items: ['복부 왼쪽', '복부 오른쪽'] },
  { group: '허벅지', items: ['허벅지 왼쪽', '허벅지 오른쪽'] },
  { group: '팔뚝 (상완)', items: ['팔뚝 왼쪽', '팔뚝 오른쪽'] }
];
const INJECTION_SITES = INJECTION_SITE_GROUPS.flatMap(g => g.items);
const SITE_LEGACY_MAP = {
  '좌복부': '복부 왼쪽', '우복부': '복부 오른쪽',
  '좌허벅지': '허벅지 왼쪽', '우허벅지': '허벅지 오른쪽'
};
const FEEDBACK_EMAIL = 'myongkkoyariong@gmail.com';
const THEME_STORAGE_KEY = 'mj_theme_pref_v1';
const THEME_PRESETS = {
  lavender: {
    label: '라벤더', swatch: '#8b7ec8',
    vars: {
      '--accent-50': '#f4f2fc', '--accent-100': '#ebe7f9', '--accent-200': '#d7cef3',
      '--accent-500': '#9b8fe0', '--accent-600': '#7f72c7', '--accent-700': '#6356ad',
      '--accent-800': '#4c4189', '--accent-900': '#362e63',
      '--accent-hero-bg': '#ece8fb', '--accent-hero-border': '#d7cef3',
      '--accent-hero-ink': '#2e2657', '--accent-hero-sub': '#5a4f96',
      '--accent-hero-dark-bg': '#25213b', '--accent-grad-from': '#7f72c7', '--accent-grad-via': '#7f72c7', '--accent-grad-to': '#7f72c7'
    }
  },
  rose: {
    label: '로즈', swatch: '#d97a8b',
    vars: {
      '--accent-50': '#fdf3f5', '--accent-100': '#fae6ea', '--accent-200': '#f3cfd6',
      '--accent-500': '#df8898', '--accent-600': '#c9687a', '--accent-700': '#a84f60',
      '--accent-800': '#843b49', '--accent-900': '#612a35',
      '--accent-hero-bg': '#fce8ec', '--accent-hero-border': '#f3cfd6',
      '--accent-hero-ink': '#59242f', '--accent-hero-sub': '#8f4755',
      '--accent-hero-dark-bg': '#362027', '--accent-grad-from': '#c9687a', '--accent-grad-via': '#c9687a', '--accent-grad-to': '#c9687a'
    }
  },
  mint: {
    label: '민트', swatch: '#56b3a1',
    vars: {
      '--accent-50': '#effaf7', '--accent-100': '#ddf3ee', '--accent-200': '#bce6dc',
      '--accent-500': '#63bea9', '--accent-600': '#449e8b', '--accent-700': '#347d6d',
      '--accent-800': '#265f53', '--accent-900': '#1b453c',
      '--accent-hero-bg': '#e1f5f0', '--accent-hero-border': '#bce6dc',
      '--accent-hero-ink': '#163f36', '--accent-hero-sub': '#336e61',
      '--accent-hero-dark-bg': '#192e2b', '--accent-grad-from': '#449e8b', '--accent-grad-via': '#449e8b', '--accent-grad-to': '#449e8b'
    }
  },
  sky: {
    label: '블루', swatch: '#659fd1',
    vars: {
      '--accent-50': '#f0f6fc', '--accent-100': '#e0eef9', '--accent-200': '#c2ddf2',
      '--accent-500': '#70a8d8', '--accent-600': '#4e89bd', '--accent-700': '#3a6c99',
      '--accent-800': '#2b5173', '--accent-900': '#1e3952',
      '--accent-hero-bg': '#e4f0fb', '--accent-hero-border': '#c2ddf2',
      '--accent-hero-ink': '#1b354d', '--accent-hero-sub': '#3a6287',
      '--accent-hero-dark-bg': '#1b2836', '--accent-grad-from': '#4e89bd', '--accent-grad-via': '#4e89bd', '--accent-grad-to': '#4e89bd'
    }
  },
  sage: {
    label: '그린', swatch: '#78a377',
    vars: {
      '--accent-50': '#f2f7f2', '--accent-100': '#e3efe3', '--accent-200': '#c7dfc7',
      '--accent-500': '#84af83', '--accent-600': '#618d60', '--accent-700': '#4b704a',
      '--accent-800': '#385537', '--accent-900': '#273c26',
      '--accent-hero-bg': '#e6f1e6', '--accent-hero-border': '#c7dfc7',
      '--accent-hero-ink': '#233822', '--accent-hero-sub': '#476946',
      '--accent-hero-dark-bg': '#1d2b1f', '--accent-grad-from': '#618d60', '--accent-grad-via': '#618d60', '--accent-grad-to': '#618d60'
    }
  },
  peach: {
    label: '피치', swatch: '#df9470',
    vars: {
      '--accent-50': '#fdf4ef', '--accent-100': '#fae8de', '--accent-200': '#f3d0bd',
      '--accent-500': '#e49e7b', '--accent-600': '#cc7c55', '--accent-700': '#a6603e',
      '--accent-800': '#7f472c', '--accent-900': '#5c331f',
      '--accent-hero-bg': '#fcede5', '--accent-hero-border': '#f3d0bd',
      '--accent-hero-ink': '#542c1a', '--accent-hero-sub': '#8d5336',
      '--accent-hero-dark-bg': '#33241d', '--accent-grad-from': '#cc7c55', '--accent-grad-via': '#cc7c55', '--accent-grad-to': '#cc7c55'
    }
  },
  butter: {
    label: '버터', swatch: '#d1b058',
    vars: {
      '--accent-50': '#fcf9ee', '--accent-100': '#f7f1d9', '--accent-200': '#ede1b3',
      '--accent-500': '#d7b863', '--accent-600': '#b5943c', '--accent-700': '#8e732b',
      '--accent-800': '#6b561f', '--accent-900': '#4c3d15',
      '--accent-hero-bg': '#f8f2dc', '--accent-hero-border': '#ede1b3',
      '--accent-hero-ink': '#473913', '--accent-hero-sub': '#786122',
      '--accent-hero-dark-bg': '#2e2a1b', '--accent-grad-from': '#b5943c', '--accent-grad-via': '#b5943c', '--accent-grad-to': '#b5943c'
    }
  },
  red: {
    label: '레드(단색)', swatch: '#dc2626',
    vars: {
      '--accent-50': '#fef2f2', '--accent-100': '#fee2e2', '--accent-200': '#fecaca',
      '--accent-500': '#ef4444', '--accent-600': '#dc2626', '--accent-700': '#b91c1c',
      '--accent-800': '#991b1b', '--accent-900': '#7f1d1d',
      '--accent-hero-bg': '#dc2626', '--accent-hero-border': '#b91c1c',
      '--accent-hero-ink': '#ffffff', '--accent-hero-sub': '#fee2e2',
      '--accent-hero-dark-bg': '#991b1b', '--accent-grad-from': '#dc2626', '--accent-grad-via': '#dc2626', '--accent-grad-to': '#dc2626'
    }
  },
  blue: {
    label: '블루(단색)', swatch: '#2563eb',
    vars: {
      '--accent-50': '#eff6ff', '--accent-100': '#dbeafe', '--accent-200': '#bfdbfe',
      '--accent-500': '#3b82f6', '--accent-600': '#2563eb', '--accent-700': '#1d4ed8',
      '--accent-800': '#1e40af', '--accent-900': '#1e3a8a',
      '--accent-hero-bg': '#2563eb', '--accent-hero-border': '#1d4ed8',
      '--accent-hero-ink': '#ffffff', '--accent-hero-sub': '#dbeafe',
      '--accent-hero-dark-bg': '#1e3a8a', '--accent-grad-from': '#2563eb', '--accent-grad-via': '#2563eb', '--accent-grad-to': '#2563eb'
    }
  },
  yellow: {
    label: '옐로(단색)', swatch: '#eab308',
    vars: {
      '--accent-50': '#fefce8', '--accent-100': '#fef9c3', '--accent-200': '#fef08a',
      '--accent-500': '#eab308', '--accent-600': '#ca8a04', '--accent-700': '#a16207',
      '--accent-800': '#854d0e', '--accent-900': '#713f12',
      '--accent-hero-bg': '#facc15', '--accent-hero-border': '#eab308',
      '--accent-hero-ink': '#1c1917', '--accent-hero-sub': '#44403c',
      '--accent-hero-dark-bg': '#854d0e', '--accent-grad-from': '#ca8a04', '--accent-grad-via': '#ca8a04', '--accent-grad-to': '#ca8a04'
    }
  },
  green: {
    label: '그린(단색)', swatch: '#16a34a',
    vars: {
      '--accent-50': '#f0fdf4', '--accent-100': '#dcfce7', '--accent-200': '#bbf7d0',
      '--accent-500': '#22c55e', '--accent-600': '#16a34a', '--accent-700': '#15803d',
      '--accent-800': '#166534', '--accent-900': '#14532d',
      '--accent-hero-bg': '#16a34a', '--accent-hero-border': '#15803d',
      '--accent-hero-ink': '#ffffff', '--accent-hero-sub': '#dcfce7',
      '--accent-hero-dark-bg': '#166534', '--accent-grad-from': '#16a34a', '--accent-grad-via': '#16a34a', '--accent-grad-to': '#16a34a'
    }
  },
  slate: {
    label: '모노', swatch: '#64748b',
    vars: {
      '--accent-50': '#f4f5f7', '--accent-100': '#e8ebef', '--accent-200': '#d1d6de',
      '--accent-500': '#64748b', '--accent-600': '#475569', '--accent-700': '#334155',
      '--accent-800': '#1e293b', '--accent-900': '#0f172a',
      '--accent-hero-bg': '#eef0f4', '--accent-hero-border': '#d6dce5',
      '--accent-hero-ink': '#1e293b', '--accent-hero-sub': '#475569',
      '--accent-hero-dark-bg': '#1e293b', '--accent-grad-from': '#475569', '--accent-grad-via': '#475569', '--accent-grad-to': '#475569'
    }
  }
};
const BODY_TAGS = [
  { id: 'alcohol', label: '🍺 음주' },
  { id: 'cheat', label: '🍕 치팅' },
  { id: 'fast', label: '🔥 단식' },
  { id: 'nausea', label: '🤢 울렁거림' },
  { id: 'hungry', label: '⚡ 식욕폭발' },
  { id: 'workout', label: '💪 운동' }
];
const SIDE_EFFECT_OPTIONS = [
  { id: 'nausea', emoji: '🤢', label: '울렁거림' },
  { id: 'heartburn', emoji: '🔥', label: '속쓰림' },
  { id: 'constipation', emoji: '🧱', label: '변비' },
  { id: 'fatigue', emoji: '🥱', label: '피로감' },
  { id: 'diarrhea', emoji: '💧', label: '설사' },
  { id: 'headache', emoji: '🤕', label: '두통' }
];
const STORAGE_KEYS = {
  REGIMEN: 'mj_apk_regimen_v1',
  INJECTIONS: 'mj_apk_injections_v1',
  BODY_LOGS: 'mj_apk_body_v1',
  GOAL_WEIGHT: 'mj_apk_goal_v1',
  PROFILE: 'mj_apk_profile_v1',
  PEN_STOCK: 'mj_apk_pen_stock_v1',
  STOCK_HISTORY: 'mj_apk_stock_hist_v1',
  KWIKPEN: 'mj_apk_kwikpen_v1',
  APPETITE: 'mj_apk_appetite_v1',
  SIDE_EFFECTS: 'mj_apk_side_effects_v1',
  FEEDBACK: 'mj_apk_feedback_v1',
  DAILY_HABITS: 'mj_apk_habits_v1',
  FASTING: 'mj_apk_fasting_v1',
  COST_CONFIG: 'mj_cost_config_v1',
  ACTIVE_ROADMAP_STAGE: 'mj_active_roadmap_stage_v1',
  ICS_EXPORTED_STAGES: 'mj_ics_exported_stages_v1',
  ROADMAP_SOURCE: 'mj_roadmap_source_v1',
  KP_ROADMAP_STAGES: 'mj_kp_roadmap_stages_v1',
  ROADMAP_PRESET: 'mj_roadmap_preset_v1',
  AI_CUSTOM_ROADMAP_STAGES: 'mj_ai_custom_roadmap_stages_v1',
  MEAL_LOGS: 'mj_apk_meals_v1',
  WORKOUT_LOGS: 'mj_apk_workouts_v1'
};
const KWIKPEN_TARGET_DOSES = [1.25, 2.5, 3.75, 5, 6.25, 7.5, 10, 12.5, 15];
const APPETITE_SCORES = [
  { score: 1, emoji: '⚡', label: '입터짐' },
  { score: 2, emoji: '😋', label: '허기짐' },
  { score: 3, emoji: '🙂', label: '보통' },
  { score: 4, emoji: '💪', label: '잘 잡힘' },
  { score: 5, emoji: '🔥', label: '완벽 차단' }
];
const CUSTOM_API_KEY_STORAGE = 'mj_custom_gemini_key_v1';
const ONBOARDING_DISMISSED_KEY = 'mj_onboarding_seen_v1';
const ICS_PREF_KEY = 'mj_ics_pref_v1';

const AD_CONFIG = {
  provider: 'adsense',
  adsenseClient: 'ca-pub-2816192577648403',
  slots: { mid: '', bottom: '' },
  adfitUnits: { mid: '', bottom: '' },
  showPreviewPlaceholder: false
};

// =========================================================================
// 날짜 · 문자열 · 정규화 유틸리티
// =========================================================================
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function loadStorage(key, fallback) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
  catch { return fallback; }
}
function formatDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function parseDateStr(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}
function getTodayStr() { return formatDateStr(new Date()); }
function addDays(dateStr, days) {
  const dt = parseDateStr(dateStr);
  dt.setDate(dt.getDate() + Math.round(days));
  return formatDateStr(dt);
}
function diffDays(a, b) { return (parseDateStr(a).getTime() - parseDateStr(b).getTime()) / 86400000; }
function formatShortDate(str) { if (!str) return ''; const [, m, d] = str.split('-'); return `${Number(m)}/${Number(d)}`; }
function getDayKor(str) { return ['일', '월', '화', '수', '목', '금', '토'][parseDateStr(str).getDay()]; }

function normalizePenStock(raw, fallbackDose = 5) {
  const byDose = { '2.5': 0, '5': 0, '7.5': 0, '10': 0, '12.5': 0, '15': 0 };
  if (raw && raw.byDose && typeof raw.byDose === 'object') {
    DOSES.forEach(d => { const v = parseInt(raw.byDose[String(d)], 10); byDose[String(d)] = (!isNaN(v) && v > 0) ? Math.min(999, v) : 0; });
  } else if (raw && typeof raw.count === 'number' && raw.count > 0) {
    const key = String(DOSES.includes(Number(fallbackDose)) ? Number(fallbackDose) : 5);
    byDose[key] = Math.min(999, Math.round(raw.count));
  }
  return { byDose, autoDeduct: raw?.autoDeduct !== false };
}

function normalizeKwikpen(raw) {
  const defStock = { '2.5': 0, '5': 0, '7.5': 0, '10': 0, '12.5': 0, '15': 0 };
  if (raw && raw.stock && typeof raw.stock === 'object') {
    DOSES.forEach(d => { const v = parseInt(raw.stock[String(d)], 10); defStock[String(d)] = (!isNaN(v) && v > 0) ? Math.min(999, v) : 0; });
  }
  let activePen = null;
  if (raw && raw.activePen && Number(raw.activePen.penDose) > 0) {
    const pd = Number(raw.activePen.penDose);
    const incG = Boolean(raw.activePen.includeGoldenDose);
    const tot = Number(raw.activePen.totalMg) > 0 ? Number(raw.activePen.totalMg) : pd * (incG ? 5 : 4);
    activePen = {
      penDose: pd,
      totalMg: Number(tot.toFixed(2)),
      usedMg: Math.max(0, Number(Number(raw.activePen.usedMg || 0).toFixed(2))),
      openedDate: raw.activePen.openedDate || getTodayStr(),
      shotsCount: Math.max(0, parseInt(raw.activePen.shotsCount, 10) || 0),
      includeGoldenDose: incG
    };
  }
  return {
    penDose: DOSES.includes(Number(raw?.penDose)) ? Number(raw.penDose) : 15,
    targetDose: Number(raw?.targetDose) > 0 ? Number(raw.targetDose) : 5,
    interval: Number(raw?.interval) >= 1 ? Number(raw.interval) : 7,
    includeGoldenDose: Boolean(raw?.includeGoldenDose),
    stock: defStock,
    activePen
  };
}

function normalizeProfile(raw) {
  const gender = raw?.gender === 'female' ? 'female' : 'male';
  const h = parseFloat(raw?.height);
  const height = (!isNaN(h) && h >= 100 && h <= 230) ? Number(h.toFixed(1)) : null;
  return { gender, height };
}

// =========================================================================
// 전역 상태 & 차트 인스턴스
// =========================================================================
const initialRegimen = loadStorage(STORAGE_KEYS.REGIMEN, { dose: 5, interval: 5 });
const initialTheme = loadStorage(THEME_STORAGE_KEY, { mode: 'light', color: 'indigo' });
const nowDateObj = new Date();
const state = {
  activeTab: 'dashboard',
  stockSubTab: 'prefilled',
  theme: {
    mode: initialTheme?.mode === 'dark' ? 'dark' : 'light',
    color: THEME_PRESETS[initialTheme?.color] ? initialTheme.color : 'lavender'
  },
  injCalYear: nowDateObj.getFullYear(),
  injCalMonth: nowDateObj.getMonth(),
  regimen: initialRegimen,
  injections: loadStorage(STORAGE_KEYS.INJECTIONS, []),
  bodyLogs: loadStorage(STORAGE_KEYS.BODY_LOGS, []),
  goalWeight: loadStorage(STORAGE_KEYS.GOAL_WEIGHT, null),
  profile: normalizeProfile(loadStorage(STORAGE_KEYS.PROFILE, null)),
  penStock: normalizePenStock(loadStorage(STORAGE_KEYS.PEN_STOCK, null), initialRegimen.dose),
  stockHistory: loadStorage(STORAGE_KEYS.STOCK_HISTORY, []),
  kwikpen: normalizeKwikpen(loadStorage(STORAGE_KEYS.KWIKPEN, null)),
  appetiteLogs: loadStorage(STORAGE_KEYS.APPETITE, {}),
  sideEffectLogs: loadStorage(STORAGE_KEYS.SIDE_EFFECTS, {}),
  feedbackHistory: loadStorage(STORAGE_KEYS.FEEDBACK, []),
  dailyHabits: loadStorage(STORAGE_KEYS.DAILY_HABITS, {}),
  mealLogs: loadStorage(STORAGE_KEYS.MEAL_LOGS, {}),
  workoutLogs: loadStorage(STORAGE_KEYS.WORKOUT_LOGS, {}),
  fasting: loadStorage(STORAGE_KEYS.FASTING, { active: false, startTs: null, goalHours: 16 }),
  costConfig: loadStorage(STORAGE_KEYS.COST_CONFIG, { unit: 'pen', consultFee: 0, prices: { '2.5': 0, '5': 0, '7.5': 0, '10': 0, '12.5': 0, '15': 0 } }),
  activeRoadmapStage: loadStorage(STORAGE_KEYS.ACTIVE_ROADMAP_STAGE, null),
  icsExportedStages: loadStorage(STORAGE_KEYS.ICS_EXPORTED_STAGES, []),
  roadmapSource: loadStorage(STORAGE_KEYS.ROADMAP_SOURCE, 'prefilled'),
  kwikpenRoadmapStages: loadStorage(STORAGE_KEYS.KP_ROADMAP_STAGES, []),
  roadmapPreset: loadStorage(STORAGE_KEYS.ROADMAP_PRESET, 'balanced'),
  aiCustomRoadmapStages: loadStorage(STORAGE_KEYS.AI_CUSTOM_ROADMAP_STAGES, []),
  inspectDate: getTodayStr(),
  sim: { doseA: 5, intervalA: 5, compare: true, doseB: 7.5, intervalB: 7 },
  planAMode: 'custom',
  planBMode: 'step',
  simBStages: [
    { dose: 5, interval: 7, count: 4 },
    { dose: 7.5, interval: 7, count: 4 },
    { dose: 10, interval: 7, count: 8 }
  ],
  simZoomLevel: 1,
  simZoomPan: 0,
  bodyRange: 'since_inj',
  homeStatusRange: 'since_inj',
  homeStatusStart: '',
  homeStatusEnd: '',
  bodyGroup: 'day',
  bodyAgg: 'avg',
  bodyFocus: 'weight',
  showConcOverlay: true,
  showTrendLine: true,
  showGoalLine: true,
  zoomLevel: 1,
  zoomPan: 1,
  isFullscreenOpen: false,
  visibleBodyCount: 5,
  selectedBodyTags: [],
  photoDraft: null,
  excel: null,
  confirmAction: null
};

const charts = { timeline: null, sim: null, body: null, fullscreenBody: null };
window.state = state;

// =========================================================================
// 저장 · 백업 · 클라우드 직렬화
// =========================================================================
function exportStatePayload(includePhotos = false) {
  return JSON.parse(JSON.stringify({
    regimen: state.regimen,
    injections: state.injections,
    bodyLogs: includePhotos ? state.bodyLogs : state.bodyLogs.map(({ photo, ...rest }) => rest),
    goalWeight: state.goalWeight,
    profile: state.profile,
    penStock: state.penStock,
    stockHistory: state.stockHistory,
    kwikpen: state.kwikpen,
    appetiteLogs: state.appetiteLogs,
    sideEffectLogs: state.sideEffectLogs,
    dailyHabits: state.dailyHabits,
    mealLogs: state.mealLogs,
    workoutLogs: state.workoutLogs,
    fasting: state.fasting,
    costConfig: state.costConfig,
    activeRoadmapStage: state.activeRoadmapStage,
    icsExportedStages: Array.isArray(state.icsExportedStages) ? state.icsExportedStages : [],
    roadmapSource: state.roadmapSource || 'prefilled',
    kwikpenRoadmapStages: Array.isArray(state.kwikpenRoadmapStages) ? state.kwikpenRoadmapStages : [],
    roadmapPreset: state.roadmapPreset || 'balanced',
    aiCustomRoadmapStages: Array.isArray(state.aiCustomRoadmapStages) ? state.aiCustomRoadmapStages : [],
    updatedAt: Date.now()
  }));
}

function applyCloudPayload(d, resetIfEmpty = false) {
  const localPhotoById = new Map((state.bodyLogs || []).filter(b => b.id && b.photo).map(b => [b.id, b.photo]));
  const localPhotoByDate = new Map((state.bodyLogs || []).filter(b => b.photo).map(b => [b.date, b.photo]));
  if (!d || typeof d !== 'object') {
    if (resetIfEmpty) {
      state.regimen = { dose: 5, interval: 5 };
      state.injections = [];
      state.bodyLogs = [];
      state.goalWeight = null;
      state.profile = normalizeProfile(null);
      state.penStock = normalizePenStock(null);
      state.stockHistory = [];
      state.kwikpen = normalizeKwikpen(null);
      state.appetiteLogs = {};
      state.sideEffectLogs = {};
      state.dailyHabits = {};
      state.mealLogs = {};
      state.workoutLogs = {};
      state.fasting = { active: false, startTs: null, goalHours: 16 };
      state.activeRoadmapStage = null;
      state.icsExportedStages = [];
      state.roadmapSource = 'prefilled';
      state.kwikpenRoadmapStages = [];
      state.roadmapPreset = 'balanced';
      state.aiCustomRoadmapStages = [];
      saveAll(true);
      renderAll();
    }
    return;
  }
  if (d.regimen) state.regimen = d.regimen;
  if (Array.isArray(d.injections)) state.injections = d.injections;
  if (Array.isArray(d.bodyLogs)) state.bodyLogs = d.bodyLogs.map(b => ({ ...b, photo: b.photo || (b.id ? localPhotoById.get(b.id) : null) || localPhotoByDate.get(b.date) || null }));
  if (d.goalWeight !== undefined) state.goalWeight = d.goalWeight;
  if (d.profile) state.profile = normalizeProfile(d.profile);
  if (d.penStock) state.penStock = normalizePenStock(d.penStock, (d.regimen || state.regimen).dose);
  if (Array.isArray(d.stockHistory)) state.stockHistory = d.stockHistory;
  if (d.kwikpen) state.kwikpen = normalizeKwikpen(d.kwikpen);
  if (d.appetiteLogs && typeof d.appetiteLogs === 'object') state.appetiteLogs = d.appetiteLogs;
  if (d.sideEffectLogs && typeof d.sideEffectLogs === 'object') state.sideEffectLogs = d.sideEffectLogs;
  if (d.dailyHabits && typeof d.dailyHabits === 'object') state.dailyHabits = d.dailyHabits;
  if (d.mealLogs && typeof d.mealLogs === 'object') state.mealLogs = d.mealLogs;
  if (d.workoutLogs && typeof d.workoutLogs === 'object') state.workoutLogs = d.workoutLogs;
  if (d.fasting && typeof d.fasting === 'object') state.fasting = d.fasting;
  if (d.costConfig && typeof d.costConfig === 'object') state.costConfig = d.costConfig;
  if (d.activeRoadmapStage !== undefined) state.activeRoadmapStage = d.activeRoadmapStage;
  if (Array.isArray(d.icsExportedStages)) state.icsExportedStages = d.icsExportedStages;
  if (d.roadmapSource) state.roadmapSource = d.roadmapSource;
  if (Array.isArray(d.kwikpenRoadmapStages)) state.kwikpenRoadmapStages = d.kwikpenRoadmapStages;
  if (typeof d.roadmapPreset === 'string' && d.roadmapPreset) state.roadmapPreset = d.roadmapPreset;
  if (Array.isArray(d.aiCustomRoadmapStages)) state.aiCustomRoadmapStages = d.aiCustomRoadmapStages;
  saveAll(true);
  renderAll();
}

function saveAll(skipCloudSync = false) {
  try {
    localStorage.setItem(STORAGE_KEYS.REGIMEN, JSON.stringify(state.regimen));
    localStorage.setItem(STORAGE_KEYS.INJECTIONS, JSON.stringify(state.injections));
    localStorage.setItem(STORAGE_KEYS.BODY_LOGS, JSON.stringify(state.bodyLogs));
    localStorage.setItem(STORAGE_KEYS.GOAL_WEIGHT, JSON.stringify(state.goalWeight));
    localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(state.profile));
    localStorage.setItem(STORAGE_KEYS.PEN_STOCK, JSON.stringify(state.penStock));
    localStorage.setItem(STORAGE_KEYS.STOCK_HISTORY, JSON.stringify(state.stockHistory));
    localStorage.setItem(STORAGE_KEYS.KWIKPEN, JSON.stringify(state.kwikpen));
    localStorage.setItem(STORAGE_KEYS.APPETITE, JSON.stringify(state.appetiteLogs));
    localStorage.setItem(STORAGE_KEYS.SIDE_EFFECTS, JSON.stringify(state.sideEffectLogs));
    localStorage.setItem(STORAGE_KEYS.FEEDBACK, JSON.stringify(state.feedbackHistory));
    localStorage.setItem(STORAGE_KEYS.DAILY_HABITS, JSON.stringify(state.dailyHabits));
    localStorage.setItem(STORAGE_KEYS.MEAL_LOGS, JSON.stringify(state.mealLogs));
    localStorage.setItem(STORAGE_KEYS.WORKOUT_LOGS, JSON.stringify(state.workoutLogs || {}));
    localStorage.setItem(STORAGE_KEYS.FASTING, JSON.stringify(state.fasting));
    if (state.costConfig) localStorage.setItem(STORAGE_KEYS.COST_CONFIG, JSON.stringify(state.costConfig));
    if (state.activeRoadmapStage !== null && state.activeRoadmapStage !== undefined) localStorage.setItem(STORAGE_KEYS.ACTIVE_ROADMAP_STAGE, JSON.stringify(state.activeRoadmapStage));
    else localStorage.removeItem(STORAGE_KEYS.ACTIVE_ROADMAP_STAGE);
    localStorage.setItem(STORAGE_KEYS.ICS_EXPORTED_STAGES, JSON.stringify(Array.isArray(state.icsExportedStages) ? state.icsExportedStages : []));
    localStorage.setItem(STORAGE_KEYS.ROADMAP_SOURCE, JSON.stringify(state.roadmapSource || 'prefilled'));
    localStorage.setItem(STORAGE_KEYS.KP_ROADMAP_STAGES, JSON.stringify(Array.isArray(state.kwikpenRoadmapStages) ? state.kwikpenRoadmapStages : []));
    localStorage.setItem(STORAGE_KEYS.ROADMAP_PRESET, JSON.stringify(state.roadmapPreset || 'balanced'));
    localStorage.setItem(STORAGE_KEYS.AI_CUSTOM_ROADMAP_STAGES, JSON.stringify(Array.isArray(state.aiCustomRoadmapStages) ? state.aiCustomRoadmapStages : []));
  } catch (e) {
    showToast('저장 공간이 부족합니다. 오래된 사진을 정리해 주세요.', 'error');
  }
  if (!skipCloudSync && !window.__MJ_DEMO_MODE__) {
    window.__mjLastLocalSaveAt = Date.now();
    if (window.CloudSync?.schedulePush) window.CloudSync.schedulePush();
  }
}

// =========================================================================
// 토스트 · 확인 · 백업 · 초기화 · 스크롤 · 광고
// =========================================================================
let toastTimer = null;
function showToast(msg, type = 'success') {
  const box = document.getElementById('toast-box'), inner = document.getElementById('toast-inner');
  if (!box || !inner) return;
  inner.textContent = msg;
  inner.className = `px-4 py-3 rounded-xl shadow-lg text-xs font-bold pointer-events-auto ${type === 'error' ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'}`;
  box.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.add('hidden'), 3200);
}

function openConfirm(title, message, onOk) {
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-message').textContent = message;
  state.confirmAction = onOk;
  document.getElementById('confirm-modal').classList.remove('hidden');
}
function closeConfirmModal() {
  document.getElementById('confirm-modal').classList.add('hidden');
  state.confirmAction = null;
}

function openResetConfirm() {
  openConfirm('전체 기록 초기화', '저장된 모든 투약 기록과 체중·체성분 기록을 삭제하고 깨끗한 첫 상태로 초기화할까요?', () => {
    applyCloudPayload(null, true);
    state.inspectDate = getTodayStr();
    if (!window.__MJ_DEMO_MODE__ && window.CloudSync?.pushNow) {
      window.CloudSync.pushNow(false, true);
    }
    showToast('모든 기록이 초기화되었습니다.');
  });
}

function scrollPageEdge(direction) {
  const targetY = direction === 'top' ? 0 : Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
  window.scrollTo({ top: targetY, behavior: 'smooth' });
}

function renderAdSlots() {
  [{ key: 'mid', elId: 'ad-slot-mid' }, { key: 'bottom', elId: 'ad-slot-bottom' }].forEach(({ key, elId }) => {
    const el = document.getElementById(elId);
    if (!el) return;
    if (AD_CONFIG.provider === 'none') { el.innerHTML = ''; el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    if (AD_CONFIG.provider === 'adsense' && AD_CONFIG.adsenseClient && AD_CONFIG.slots[key]) {
      el.innerHTML = `<div class="rounded-2xl bg-white border border-slate-200/80 p-2 overflow-hidden text-center"><span class="block text-[9px] text-slate-400 font-semibold mb-1">AD</span><ins class="adsbygoogle" style="display:block" data-ad-client="${escapeHtml(AD_CONFIG.adsenseClient)}" data-ad-slot="${escapeHtml(AD_CONFIG.slots[key])}" data-ad-format="auto" data-full-width-responsive="true"></ins></div>`;
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) {}
      return;
    }
    el.innerHTML = '';
  });
}

function openBackupModal() {
  const photoCnt = state.bodyLogs.filter(b => b.photo).length;
  const penStats = getTotalPenStats();
  const kpOverview = typeof getKwikpenOverview === 'function' ? getKwikpenOverview() : { unopenedPens: 0, ap: null, activeRemMg: 0 };
  const appetiteCnt = Object.keys(state.appetiteLogs || {}).length;
  const sideEffCnt = Object.values(state.sideEffectLogs || {}).filter(arr => Array.isArray(arr) && arr.length > 0).length;
  const profTxt = `${state.profile.gender === 'female' ? '여성' : '남성'}${state.profile.height ? ` · ${state.profile.height}cm` : ''}${state.goalWeight ? ` · 목표 ${state.goalWeight}kg` : ''}`;
  document.getElementById('backup-summary-box').innerHTML = `
    <div>• 기본 주기: <strong>${state.regimen.dose}mg / ${state.regimen.interval}일 주기</strong></div>
    <div>• 신체 프로필: <strong>${profTxt}</strong></div>
    <div>• 프리필드 펜 재고: <strong>총 ${penStats.totalCount}개 (${penStats.totalMg}mg)</strong></div>
    <div>• 퀵펜 재고: <strong>미개봉 ${kpOverview.unopenedPens}펜${kpOverview.ap ? ` + 개봉 ${kpOverview.ap.penDose}mg (잔여 ${kpOverview.activeRemMg}mg)` : ''}</strong></div>
    <div>• 투약 기록: <strong>${state.injections.length}건</strong></div>
    <div>• 체중 · 체성분 기록: <strong>${state.bodyLogs.length}건</strong> (첨부 사진 ${photoCnt}장 포함)</div>
    <div>• 식욕 억제 · 부작용 기록: <strong>식욕 ${appetiteCnt}일 · 부작용 ${sideEffCnt}일</strong></div>`;
  document.getElementById('backup-modal').classList.remove('hidden');
}
function closeBackupModal() { document.getElementById('backup-modal').classList.add('hidden'); }
function exportFullBackupJson() {
  const payload = { app: 'mounjaro-tracker', version: 6, exportedAt: new Date().toISOString(), data: exportStatePayload(true) };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `마즌자로_전체백업_${getTodayStr()}.json`;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  showToast('전체 데이터 백업 파일(.json)이 저장되었습니다.');
}
async function importFullBackupJson(e) {
  const file = e.target.files?.[0]; if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const d = parsed?.data || parsed;
    if (!Array.isArray(d.injections) && !Array.isArray(d.bodyLogs)) throw new Error('올바른 백업 파일이 아닙니다.');
    openConfirm('백업 데이터 복원', `투약 ${(d.injections || []).length}건, 체성분 ${(d.bodyLogs || []).length}건으로 현재 데이터를 복원할까요?`, () => {
      applyCloudPayload(d, false); closeBackupModal(); showToast('백업 데이터가 성공적으로 복원되었습니다!');
    });
  } catch (err) { showToast(err.message || '백업 파일 오류', 'error'); }
  finally { e.target.value = ''; }
}

// =========================================================================
// 테마 · 정책 · 가이드 · 문의 · 로그인 모달 · PWA 설치
// =========================================================================
function getThemeAccentHex() { return (THEME_PRESETS[state.theme?.color] || THEME_PRESETS.lavender).swatch; }
function applyTheme(redrawCharts = false) {
  const mode = state.theme?.mode === 'dark' ? 'dark' : 'light';
  const colorKey = THEME_PRESETS[state.theme?.color] ? state.theme.color : 'lavender';
  const preset = THEME_PRESETS[colorKey];
  if (typeof syncHeaderLogoColor === 'function') syncHeaderLogoColor(preset, colorKey);
  if (typeof syncPwaThemeAssets === 'function') syncPwaThemeAssets(colorKey, preset);
  const root = document.documentElement;
  const isDarkHeroSolid = ['red', 'blue', 'green'].includes(colorKey);
  root.style.setProperty('--accent-hero-chip-bg', isDarkHeroSolid ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.72)');
  root.style.setProperty('--accent-hero-chip-hover', isDarkHeroSolid ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.95)');
  root.style.setProperty('--accent-hero-chip-border', isDarkHeroSolid ? 'rgba(255, 255, 255, 0.26)' : (preset.vars['--accent-hero-border'] || '#d7cef3'));
  root.style.setProperty('--accent-hero-chip-ink', isDarkHeroSolid ? '#ffffff' : (preset.vars['--accent-hero-ink'] || '#2e2657'));
  root.style.setProperty('--accent-hero-active-bg', isDarkHeroSolid ? '#ffffff' : (preset.vars['--accent-600'] || '#7f72c7'));
  root.style.setProperty('--accent-hero-active-ink', isDarkHeroSolid ? (preset.vars['--accent-700'] || '#1e293b') : '#ffffff');
  root.style.setProperty('--accent-hero-active-sub', isDarkHeroSolid ? (preset.vars['--accent-600'] || '#475569') : 'rgba(255, 255, 255, 0.90)');
  root.style.setProperty('--accent-hero-scheme', isDarkHeroSolid ? 'dark' : 'light');
  document.documentElement.classList.toggle('dark', mode === 'dark');
  Object.entries(preset.vars).forEach(([k, v]) => document.documentElement.style.setProperty(k, v));
  if (isDarkHeroSolid) {
    root.style.setProperty('--accent-hero-sub', 'rgba(255, 255, 255, 0.94)');
    root.style.setProperty('--accent-hero-ink', '#ffffff');
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', mode === 'dark' ? '#0b1120' : preset.swatch);
  const iconEl = document.getElementById('theme-header-icon');
  if (iconEl) iconEl.textContent = mode === 'dark' ? '🌙' : '☀️';
  if (typeof Chart !== 'undefined') {
    Chart.defaults.color = mode === 'dark' ? '#cbd5e1' : '#64748b';
    Chart.defaults.borderColor = mode === 'dark' ? 'rgba(148, 163, 184, 0.16)' : 'rgba(148, 163, 184, 0.22)';
  }
  try { localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ mode, color: colorKey })); } catch (_) {}
  renderThemeModalUI();
  if (redrawCharts) renderCurrentTab();
}
function renderThemeModalUI() {
  document.querySelectorAll('.theme-mode-btn').forEach(btn => {
    const active = btn.dataset.themeMode === (state.theme?.mode || 'light');
    btn.className = `theme-mode-btn py-2.5 px-3 rounded-xl font-bold border transition-all flex items-center justify-center gap-1.5 ${
      active ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
    }`;
  });
  const grid = document.getElementById('theme-color-grid');
  if (grid) {
    const cur = state.theme?.color || 'lavender';
    grid.innerHTML = Object.entries(THEME_PRESETS).map(([key, p]) => `
      <button type="button" onclick="setThemeColor('${key}')" class="flex flex-col items-center gap-1 p-2 rounded-xl border transition-all ${
        cur === key ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-500' : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
      }">
        <span class="w-6 h-6 rounded-full shadow-xs border border-white/60" style="background-color:${p.swatch}"></span>
        <span class="text-[10px] font-bold text-slate-700">${p.label}</span>
      </button>`).join('');
  }
}
function openThemeModal() { renderThemeModalUI(); document.getElementById('theme-modal').classList.remove('hidden'); }
function closeThemeModal() { document.getElementById('theme-modal').classList.add('hidden'); }
function syncHeaderLogoColor(preset, colorKey) {
  const logoWrap = document.getElementById('header-logo-bg');
  const waveGap = document.getElementById('header-logo-wave-gap');
  const bg = colorKey === 'slate' ? '#111827' : (preset?.swatch || '#111827');
  const fg = colorKey === 'yellow' ? '#1c1917' : '#FFFFFF';
  if (logoWrap) {
    logoWrap.style.background = bg;
    logoWrap.querySelectorAll('rect, path').forEach(el => {
      if (el.id === 'header-logo-wave-gap') el.setAttribute('stroke', bg);
      else if (el.getAttribute('stroke')) el.setAttribute('stroke', fg);
      else el.setAttribute('fill', fg);
    });
  }
  if (waveGap) waveGap.setAttribute('stroke', bg);

  // 브라우저 탭 파비콘도 현재 테마 색상으로 실시간 변경
  try {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="116" fill="${bg}"/><g transform="translate(256,256) rotate(34)"><rect x="-32" y="-168" width="64" height="36" rx="16" fill="${fg}"/><rect x="-46" y="-118" width="92" height="206" rx="28" fill="${fg}"/><path d="M-34 74 L34 74 L22 126 Q18 140 0 140 Q-18 140 -22 126 Z" fill="${fg}"/><rect x="-9" y="132" width="18" height="44" rx="9" fill="${fg}"/></g><path d="M84 282 C136 282 146 196 196 196 C246 196 266 318 316 318 C366 318 378 232 428 232" fill="none" stroke="${bg}" stroke-width="54" stroke-linecap="round" stroke-linejoin="round"/><path d="M84 282 C136 282 146 196 196 196 C246 196 266 318 316 318 C366 318 378 232 428 232" fill="none" stroke="${fg}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const dataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    let fav = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
    if (!fav) {
      fav = document.createElement('link');
      fav.rel = 'icon';
      fav.type = 'image/svg+xml';
      document.head.appendChild(fav);
    }
    fav.href = dataUrl;
  } catch (_) {}
}
function setThemeMode(mode) { state.theme.mode = mode === 'dark' ? 'dark' : 'light'; applyTheme(true); }
function setThemeColor(colorKey) { if (!THEME_PRESETS[colorKey]) return; state.theme.color = colorKey; applyTheme(true); window.CloudSync?.trackEvent?.('theme_' + colorKey); if (typeof savePushPrefsAndSync === 'function') savePushPrefsAndSync(true); }

function openPolicyModal(kind) {
  const titleEl = document.getElementById('policy-modal-title'), bodyEl = document.getElementById('policy-modal-body');
  if (kind === 'about') {
    titleEl.textContent = '서비스 소개 (마즌자로)';
    bodyEl.innerHTML = `<p><strong>마즌자로</strong>는 마운자로(터제파타이드) 사용자가 투약 이력, 보유 펜 재고, 퀵펜 나눠맞기 잔여량, 체중 및 체성분 변화를 한곳에서 직관적으로 정리할 수 있도록 제작된 무료 개인 기록 웹 도구입니다.</p><p><strong>운영 문의:</strong> 개선 제안 및 오류 제보는 푸터의 [문의 · 개선의견 보내기] 또는 <strong>${FEEDBACK_EMAIL}</strong>로 연락해 주세요.</p>`;
  } else if (kind === 'disclaimer') {
    titleEl.textContent = '면책조항 (의료 고지)';
    bodyEl.innerHTML = `<p><strong>1. 참고용 계산 도구:</strong> 마즌자로가 제공하는 체내 약물 농도 곡선, 단계별 증량 로드맵, 퀵펜 클릭 수 계산은 공개된 평균 반감기(약 5일) 수학 모델에 기반한 참고용 정보입니다.</p><p><strong>2. 의학적 대체 불가:</strong> 본 서비스의 모든 정보는 의학적 진단, 처방, 치료 또는 전문 의료진의 투약 지도를 대체하지 않습니다. 실제 투여 용량 및 주기 변경은 반드시 처방 의사·약사와 상의 후 결정하시기 바랍니다.</p>`;
  } else {
    titleEl.textContent = '개인정보처리방침';
    bodyEl.innerHTML = `<p><strong>1. 수집 및 저장 항목:</strong> 비로그인 상태에서는 투약·체성분·식단·운동·재고 상세 데이터가 기기(브라우저 저장소)에만 저장되며, 기록 1건 이상·API 키 등록·AI 호출 시 서비스 이용 현황 집계를 위해 임의 익명 ID와 기록 건수·AI 호출 횟수 등 최소 통계만 전송됩니다. 로그인(Google·카카오) 선택 시에는 계정 식별자(UID), 이메일, 이름 및 입력한 트래킹 수치가 개인 클라우드(Firebase Firestore)에 분리 보관됩니다.</p><p><strong>2. 외부 연동 및 중계:</strong> 일일 무료 AI 분석과 선택적 건강 앱 연동(마즌자로 브릿지/Apple 건강 단축어), 공공데이터 음식 검색은 Cloudflare Workers 중계 서버를 거치며, 직접 등록한 음식은 익명으로 공용 음식 DB에 반영될 수 있습니다.</p><p><strong>3. 제3자 제공 금지:</strong> 사용자의 개인 건강·체중·투약 기록은 본인 계정 외 제3자에게 판매하거나 무단 공유하지 않습니다. 자세한 내용은 푸터의 [개인정보처리방침]을 확인해 주세요.</p>`;
  }
  document.getElementById('policy-modal').classList.remove('hidden');
}
function closePolicyModal() { document.getElementById('policy-modal').classList.add('hidden'); }
function openOnboardingModal() { document.getElementById('onboarding-modal').classList.remove('hidden'); }
function closeOnboardingModal() { document.getElementById('onboarding-modal').classList.add('hidden'); }
function dismissOnboardingForever() { try { localStorage.setItem(ONBOARDING_DISMISSED_KEY, '1'); } catch (_) {} closeOnboardingModal(); }
function maybeShowFirstVisitOnboarding() { try { if (!localStorage.getItem(ONBOARDING_DISMISSED_KEY)) openOnboardingModal(); } catch (_) {} }

function selectFeedbackType(type) {
  document.getElementById('fb-type-input').value = type;
  document.querySelectorAll('.fb-type-btn').forEach(btn => {
    const active = btn.dataset.fbType === type;
    btn.className = `fb-type-btn py-2 rounded-xl font-bold border transition-all ${active ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}`;
  });
}
function renderFeedbackHistory() {
  const list = Array.isArray(state.feedbackHistory) ? state.feedbackHistory : [];
  const wrap = document.getElementById('feedback-history-wrap'), box = document.getElementById('feedback-history-list');
  if (list.length === 0) { wrap.classList.add('hidden'); return; }
  wrap.classList.remove('hidden');
  box.innerHTML = list.slice(0, 5).map(item => `<div class="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5 space-y-0.5"><div class="flex items-center justify-between text-[10px] font-bold text-slate-400"><span class="text-indigo-700">${escapeHtml(item.type)}</span><span>${escapeHtml(item.date)}</span></div><p class="text-xs text-slate-700 whitespace-pre-wrap break-words">${escapeHtml(item.message)}</p></div>`).join('');
}
function openFeedbackModal() { selectFeedbackType(document.getElementById('fb-type-input').value || '개선 제안'); renderFeedbackHistory(); document.getElementById('feedback-modal').classList.remove('hidden'); }
function closeFeedbackModal() { document.getElementById('feedback-modal').classList.add('hidden'); }
function clearFeedbackHistory() { state.feedbackHistory = []; saveAll(); renderFeedbackHistory(); showToast('전송 내역을 지웠습니다.'); }
async function submitFeedback(e) {
  e.preventDefault();
  const type = document.getElementById('fb-type-input').value || '개선 제안';
  const email = document.getElementById('fb-email-input').value.trim();
  const message = document.getElementById('fb-message-input').value.trim();
  if (!message) { showToast('문의 또는 개선의견 내용을 입력해 주세요.', 'error'); return; }
  const submitBtn = document.getElementById('fb-submit-btn');
  if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = '전송 중...'; }
  const entry = { id: `fb-${Date.now()}`, type, email, message, date: `${getTodayStr()} ${new Date().toTimeString().slice(0, 5)}` };
  state.feedbackHistory = [entry, ...(state.feedbackHistory || [])].slice(0, 20);
  saveAll();
  let mailSent = false;
  try {
    const res = await fetch(`https://formsubmit.co/ajax/${FEEDBACK_EMAIL}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ _subject: `[마즌자로] ${type}`, _template: 'table', _captcha: 'false', 유형: type, 회신이메일: email || '미입력', 내용: message, 작성일시: entry.date })
    });
    if (res.ok) mailSent = true;
  } catch (_) {}
  if (window.CloudSync?.submitFeedbackToCloud) { try { await window.CloudSync.submitFeedbackToCloud(entry); } catch (_) {} }
  if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = '메일로 전송하기'; }
  document.getElementById('fb-message-input').value = '';
  renderFeedbackHistory();
  if (mailSent) showToast(`${FEEDBACK_EMAIL}로 의견이 전송되었습니다! 감사합니다.`);
  else showToast('자동 전송에 실패해 기기에 저장했습니다. [메일 앱으로 직접 보내기]를 눌러주세요.', 'error');
}

function openAuthModal() { if (window.CloudSync?.renderModal) window.CloudSync.renderModal(); if (typeof renderProfileAchievements === 'function') renderProfileAchievements(); document.getElementById('auth-modal').classList.remove('hidden'); }
function closeAuthModal() { document.getElementById('auth-modal').classList.add('hidden'); }
function toggleCloudConfigForm() {
  const form = document.getElementById('cloud-cfg-form'), icon = document.getElementById('cloud-cfg-toggle-icon');
  const willOpen = form.classList.contains('hidden');
  form.classList.toggle('hidden'); icon.textContent = willOpen ? '▲' : '▼';
  if (willOpen && window.CloudSync) document.getElementById('cloud-cfg-textarea').value = window.CloudSync.getSavedConfigText() || '';
}
function handleGoogleSignIn() { if (window.CloudSync) window.CloudSync.signInWithGoogle(); }
function handleKakaoSignIn() { if (window.CloudSync) window.CloudSync.signInWithKakao(); }
function saveKakaoJsKey() { const el = document.getElementById('kakao-js-key-input'); if (window.CloudSync && el) window.CloudSync.saveKakaoJsKey(el.value); }
function handleGoogleSignOut() { if (window.CloudSync) window.CloudSync.signOutUser(); }
function handleManualCloudPush() { if (window.CloudSync) window.CloudSync.pushNow(true); }
function handleManualCloudPull() { if (window.CloudSync) window.CloudSync.pullNow(true); }
function saveCustomCloudConfig() { if (window.CloudSync) window.CloudSync.saveCustomConfig(document.getElementById('cloud-cfg-textarea').value); }
function clearCustomCloudConfig() { if (window.CloudSync) window.CloudSync.clearCustomConfig(); }

// PWA 설치
let deferredPwaPrompt = null;
function isIosDevice() { const ua = navigator.userAgent || ''; return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function isStandaloneMode() { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; }
function initPwaSupport() {
  try {
    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).then(reg => reg.update().catch(() => {})).catch(() => {});
    }
  } catch (_) {}
  updatePwaInstallButtonVisibility();
}
function updatePwaInstallButtonVisibility() {
  const standalone = isStandaloneMode();
  const headerBtn = document.getElementById('pwa-install-header-btn');
  const toolbarBtn = document.getElementById('pwa-install-toolbar-btn');
  if (headerBtn) headerBtn.classList.toggle('hidden', standalone);
  if (toolbarBtn) toolbarBtn.classList.toggle('hidden', standalone);
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPwaPrompt = e; updatePwaInstallButtonVisibility(); });
window.addEventListener('appinstalled', () => { deferredPwaPrompt = null; updatePwaInstallButtonVisibility(); closePwaInstallModal(); showToast('마즌자로 앱이 홈 화면에 설치되었습니다!'); });
async function triggerNativePwaInstall() {
  if (!deferredPwaPrompt) return;
  try { deferredPwaPrompt.prompt(); const c = await deferredPwaPrompt.userChoice; if (c?.outcome === 'accepted') { deferredPwaPrompt = null; closePwaInstallModal(); } } catch (_) {}
}
function isKakaoInApp() {
  try { return /KAKAOTALK/i.test(navigator.userAgent || ''); } catch { return false; }
}
function openInExternalBrowser(targetUrl) {
  const url = targetUrl || window.location.href;
  if (isKakaoInApp()) {
    window.location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url);
    return;
  }
  if (/Android/i.test(navigator.userAgent || '')) {
    const clean = url.replace(/^https?:\/\//i, '');
    window.location.href = `intent://${clean}#Intent;scheme=https;action=android.intent.action.VIEW;end`;
    return;
  }
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(url).then(() => {
      if (typeof showToast === 'function') showToast('주소를 복사했습니다! Safari·Chrome 주소창에 붙여넣어 열어주세요.');
    }).catch(() => {});
  }
}
(function tryKakaoAutoEscape() {
  try {
    if (!isKakaoInApp()) return;
    if (sessionStorage.getItem('mj_kakao_escape_v1')) return;
    sessionStorage.setItem('mj_kakao_escape_v1', '1');
    const promptKakao = () => {
      if (typeof openConfirm === 'function') {
        openConfirm(
          '외부 브라우저로 여시겠어요?',
          '카카오톡 안에서는 구글 로그인과 홈 화면 앱 추가가 제한돼요. 지금 Safari·Chrome 외부 브라우저로 열어 웹앱으로 추가해 볼까요?',
          () => openInExternalBrowser()
        );
      } else {
        window.location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(window.location.href);
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => setTimeout(promptKakao, 350));
    } else {
      setTimeout(promptKakao, 350);
    }
  } catch (_) {}
})();

function syncPwaThemeAssets(colorKey, preset) {
  const key = THEME_PRESETS[colorKey] ? colorKey : 'lavender';
  const p = preset || THEME_PRESETS[key];
  const hex = p?.swatch || '#8b7ec8';
  if (!window.__mjInitialManifestTheme) window.__mjInitialManifestTheme = key;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', hex);

  const fav = document.getElementById('app-favicon-link');
  if (fav) {
    const encoded = encodeURIComponent(hex);
    fav.setAttribute('href', `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='${encoded}'/%3E%3Cg transform='rotate(225 32 32)' fill='none' stroke='%23ffffff' stroke-width='3.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='25' y='16' width='14' height='26' rx='3' fill='%23ffffff' fill-opacity='0.2'/%3E%3Cline x1='32' y1='8' x2='32' y2='16'/%3E%3Cline x1='26' y1='8' x2='38' y2='8'/%3E%3Cline x1='22' y1='42' x2='42' y2='42'/%3E%3Cline x1='32' y1='42' x2='32' y2='55'/%3E%3Cline x1='28' y1='24' x2='33' y2='24'/%3E%3Cline x1='28' y1='30' x2='35' y2='30'/%3E%3Cline x1='28' y1='36' x2='33' y2='36'/%3E%3C/g%3E%3C/svg%3E`);
  }

  const appleIcon = document.getElementById('apple-touch-icon-link');
  if (appleIcon) appleIcon.setAttribute('href', `./icons/icon-${key}-192.png`);

  const manifestLink = document.getElementById('pwa-manifest-link');
  if (manifestLink) manifestLink.setAttribute('href', `./manifests/manifest-${key}.json`);
}

function selectPwaInstallTheme(colorKey) {
  if (!THEME_PRESETS[colorKey]) return;
  setThemeColor(colorKey);
  openPwaInstallModal();
}

function reloadForPwaThemeInstall() {
  try { sessionStorage.setItem('mj_reopen_pwa_modal', '1'); } catch (_) {}
  window.location.reload();
}

function openPwaInstallModal() {
  const bodyEl = document.getElementById('pwa-install-modal-body'), nativeBtn = document.getElementById('pwa-modal-native-btn');
  if (!bodyEl) return;
  const currentKey = THEME_PRESETS[state.theme?.color] ? state.theme.color : 'lavender';
  const currentPreset = THEME_PRESETS[currentKey];
  const needsAndroidReload = !isStandaloneMode() && !isIosDevice() && window.__mjInitialManifestTheme && window.__mjInitialManifestTheme !== currentKey;
  if (nativeBtn) nativeBtn.classList.toggle('hidden', !deferredPwaPrompt || isKakaoInApp() || isStandaloneMode() || needsAndroidReload);

  const swatchButtons = Object.entries(THEME_PRESETS).map(([k, v]) => {
    const active = k === currentKey;
    return `<button type="button" onclick="selectPwaInstallTheme('${k}')" title="${v.label}" aria-label="${v.label}" class="w-7 h-7 rounded-full transition-transform ${active ? 'ring-2 ring-offset-2 ring-slate-900 scale-110' : 'opacity-85 hover:opacity-100 hover:scale-105'}" style="background:${v.swatch}"></button>`;
  }).join('');

  const iconPickerHtml = isStandaloneMode() ? '' : `
    <div class="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-3">
      <div class="flex items-center gap-3">
        <img src="./icons/icon-${currentKey}-192.png" alt="마즌자로 앱 아이콘 미리보기" class="w-14 h-14 rounded-2xl shadow-sm shrink-0" />
        <div class="min-w-0">
          <div class="text-xs font-extrabold text-slate-900">설치할 앱 아이콘 색: ${currentPreset.label}</div>
          <p class="text-[11px] text-slate-500 mt-0.5 leading-snug">현재 테마 색이 기본 선택되어 있어요. 다른 색을 원하면 아래에서 골라주세요.</p>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2 pt-0.5">${swatchButtons}</div>
      ${needsAndroidReload ? `<div class="rounded-xl bg-amber-50 border border-amber-200 p-2.5 flex items-center justify-between gap-2"><span class="text-[11px] text-amber-900 font-semibold leading-tight">바뀐 아이콘 색으로 설치하려면<br/>1회 새로고침이 필요해요.</span><button type="button" onclick="reloadForPwaThemeInstall()" class="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold shrink-0">새로고침</button></div>` : ''}
    </div>`;

  const kakaoBox = isKakaoInApp() ? `
    <div class="rounded-xl bg-amber-50 border border-amber-300 p-3.5 space-y-2 text-amber-950">
      <div class="font-extrabold text-xs">💬 카카오톡 브라우저로 열려 있어요</div>
      <p class="text-[11px] leading-relaxed text-amber-900">카카오톡 안에서는 구글 로그인과 홈 화면 앱 설치가 제한됩니다. 아래 버튼으로 Safari·Chrome에서 먼저 연 뒤 설치해 주세요.</p>
      <button type="button" onclick="openInExternalBrowser()" class="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow-xs transition-colors">🚀 외부 브라우저(Safari·Chrome)로 열기</button>
    </div>` : '';

  if (isStandaloneMode()) {
    bodyEl.innerHTML = `<div class="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-emerald-900"><div class="font-extrabold mb-1">✅ 이미 웹앱으로 실행 중입니다</div><p class="text-[11px] leading-relaxed">홈 화면에 추가된 앱 모드로 편리하게 이용하고 계십니다.</p></div>`;
  } else if (isIosDevice()) {
    bodyEl.innerHTML = `${kakaoBox}${iconPickerHtml}<div class="rounded-xl bg-indigo-50/80 border border-indigo-200 p-3.5 space-y-1"><div class="font-extrabold text-indigo-900">🍎 아이폰 · 아이패드 (Safari) 홈 화면 추가</div><p class="text-[11px] font-semibold text-indigo-700">이 창 안의 글자는 버튼이 아니에요. 화면 맨 아래 Safari 메뉴의 <strong>≡ 메뉴</strong> 아이콘을 직접 눌러주세요. <span class="font-normal text-indigo-600">(구버전 iOS는 <strong>공유(□↑)</strong> 바로 탭)</span></p></div><ol class="relative border-l-2 border-indigo-200 ml-3 pl-4 space-y-3 py-1 text-xs text-slate-700 pointer-events-none select-none"><li class="relative"><span class="absolute -left-[25px] top-0.5 w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] font-extrabold flex items-center justify-center">1</span>화면 맨 아래 Safari 바의 <strong>≡ 메뉴</strong> 탭 <span class="text-slate-500">(구버전은 <strong>□↑</strong>)</span></li><li class="relative"><span class="absolute -left-[25px] top-0.5 w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] font-extrabold flex items-center justify-center">2</span><strong>공유</strong> → <strong>더 보기(∨)</strong> 탭</li><li class="relative"><span class="absolute -left-[25px] top-0.5 w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] font-extrabold flex items-center justify-center">3</span><strong>[+] 홈 화면에 추가</strong> → 오른쪽 위 <strong>추가</strong> 탭하면 완료</li></ol><div class="text-center text-[11px] font-bold text-indigo-600 pt-1">↓ Safari 하단 바의 ≡ 메뉴를 눌러주세요 (구버전: □↑)</div>`;
  } else {
    bodyEl.innerHTML = `${kakaoBox}${iconPickerHtml}<div class="rounded-xl bg-indigo-50/80 border border-indigo-200 p-3.5"><div class="font-extrabold text-indigo-900">📱 안드로이드 · PC 설치 방법</div></div><div class="space-y-2"><div class="rounded-xl bg-slate-50 border p-3"><div class="font-extrabold mb-1">• 안드로이드 (크롬·삼성인터넷)</div><p class="text-[11px] text-slate-600">우측 상단 <strong>메뉴(⋮ 또는 ≡) → [앱 설치]</strong> 또는 <strong>[홈 화면에 추가]</strong> 선택</p></div><div class="rounded-xl bg-slate-50 border p-3"><div class="font-extrabold mb-1">• PC (Chrome·Edge)</div><p class="text-[11px] text-slate-600">주소창 오른쪽 끝 <strong>설치 아이콘(🖥️↓)</strong> 클릭</p></div></div>`;
  }
  document.getElementById('pwa-install-modal').classList.remove('hidden');
}
function closePwaInstallModal() { const m = document.getElementById('pwa-install-modal'); if (m) m.classList.add('hidden'); }
async function handlePwaInstallClick() { openPwaInstallModal(); }

try {
  if (sessionStorage.getItem('mj_reopen_pwa_modal') === '1') {
    sessionStorage.removeItem('mj_reopen_pwa_modal');
    window.addEventListener('DOMContentLoaded', () => setTimeout(() => { if (!isStandaloneMode()) openPwaInstallModal(); }, 450));
  }
} catch (_) {}

// =========================================================================
// 약동학(PK) · 공통 습관 목표 · 캘린더(.ics)
// =========================================================================
function getInjTimestamp(inj) {
  const [y, m, d] = inj.date.split('-').map(Number);
  const [hh, mm] = (inj.time || '12:00').split(':').map(Number);
  return new Date(y, m - 1, d, isNaN(hh) ? 12 : hh, isNaN(mm) ? 0 : mm, 0).getTime();
}
function getSortedInjections() { return [...state.injections].sort((a, b) => getInjTimestamp(a) - getInjTimestamp(b)); }
function getSortedBodyLogs() { return [...state.bodyLogs].sort((a, b) => a.date.localeCompare(b.date)); }
function calcConcOnDate(injList, targetDate, includeSameDay = true, refTimeStr = null) {
  let total = 0;
  const [ty, tm, td] = targetDate.split('-').map(Number);
  const [th, tmin] = (refTimeStr || '23:59').split(':').map(Number);
  const targetTs = new Date(ty, tm - 1, td, isNaN(th) ? 23 : th, isNaN(tmin) ? 59 : tmin, 0).getTime();
  for (const inj of injList) {
    const injTs = getInjTimestamp(inj);
    if (inj.date === targetDate) {
      if (!includeSameDay) continue;
      if (refTimeStr && injTs > targetTs) continue;
      const elapsedDays = refTimeStr ? Math.max(0, (targetTs - injTs) / 86400000) : 0;
      total += Number(inj.dose) * Math.pow(0.5, elapsedDays / HALF_LIFE_DAYS);
    } else {
      const elapsedDays = (targetTs - injTs) / 86400000;
      if (elapsedDays < 0) continue;
      total += Number(inj.dose) * Math.pow(0.5, elapsedDays / HALF_LIFE_DAYS);
    }
  }
  return Number(total.toFixed(2));
}
function getProjectedInjections(sortedInj) {
  const list = [...sortedInj];
  if (list.length === 0) return list;
  let cursorTs = getInjTimestamp(list[list.length - 1]);
  const stepMs = Number(state.regimen.interval) * 86400000;
  for (let i = 1; i <= 6; i++) {
    cursorTs += stepMs;
    const dt = new Date(cursorTs);
    list.push({ id: `proj-${i}`, date: formatDateStr(dt), time: `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`, dose: state.regimen.dose, isProjected: true });
  }
  return list;
}
function getNextInjectionSchedule(sortedInj) {
  if (sortedInj.length === 0) return null;
  const dt = new Date(getInjTimestamp(sortedInj[sortedInj.length - 1]) + Number(state.regimen.interval) * 86400000);
  return { date: formatDateStr(dt), time: `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}` };
}
function normalizeSiteLabel(site) { return !site ? '' : (SITE_LEGACY_MAP[site] || site); }
function getLastInjectionSiteInfo(sortedInj) {
  if (sortedInj.length === 0) return null;
  const last = sortedInj[sortedInj.length - 1];
  return last.site ? { site: normalizeSiteLabel(last.site), date: last.date } : null;
}
function getRecommendedSite(sortedInj) {
  if (sortedInj.length === 0) return INJECTION_SITES[0];
  const idx = INJECTION_SITES.indexOf(normalizeSiteLabel(sortedInj[sortedInj.length - 1].site));
  return idx >= 0 ? INJECTION_SITES[(idx + 1) % INJECTION_SITES.length] : INJECTION_SITES[0];
}
function getTotalPenStats() {
  const byDose = state.penStock?.byDose || {};
  let totalCount = 0, totalMg = 0; const parts = [];
  DOSES.forEach(d => { const cnt = Number(byDose[String(d)] || 0); if (cnt > 0) { totalCount += cnt; totalMg += d * cnt; parts.push(`${d}mg×${cnt}`); } });
  return { totalCount, totalMg: Number(totalMg.toFixed(1)), detailText: parts.join(', ') };
}
function getPenRunoutInfo(sortedInj) {
  const stats = getTotalPenStats();
  if (stats.totalCount <= 0 || stats.totalMg <= 0) return null;
  const interval = Number(state.regimen.interval || 5);
  const equivalentShots = stats.totalCount;
  const baseTs = sortedInj.length > 0 ? getInjTimestamp(sortedInj[sortedInj.length - 1]) : parseDateStr(getTodayStr()).getTime();
  return { ...stats, equivalentShots, totalDays: Math.round(equivalentShots * interval), runoutDate: formatDateStr(new Date(baseTs + equivalentShots * interval * 86400000)) };
}
function getSteadyMetrics(dose, interval) {
  const peak = dose / (1 - Math.pow(0.5, interval / HALF_LIFE_DAYS));
  return { weeklyEq: (dose * (7 / interval)).toFixed(2), peak: peak.toFixed(2), trough: (peak - dose).toFixed(2) };
}
function getHabitForDate(dateStr) {
  const cur = state.dailyHabits?.[dateStr];
  return { water: Math.max(0, Number(cur?.water || 0)), protein: Math.max(0, Number(cur?.protein || 0)), fastingHours: cur?.fastingHours != null ? Number(cur.fastingHours) : null };
}
function getRecommendedHabitGoals(dateStr = null) {
  const sortedBody = getSortedBodyLogs();
  let refWeight = null;
  if (sortedBody.length > 0) {
    const onOrBefore = dateStr ? [...sortedBody].reverse().find(b => b.date <= dateStr && b.weight > 0) : null;
    refWeight = onOrBefore ? onOrBefore.weight : sortedBody[sortedBody.length - 1].weight;
  }
  return refWeight > 0
    ? { refWeight, waterGoal: Math.round((refWeight * 30) / 50) * 50, proteinGoal: Math.round(refWeight * 1.2) }
    : { refWeight: null, waterGoal: 2000, proteinGoal: 80 };
}

// 캘린더(.ics) 설정 모달
let icsContext = { mode: 'next', time: '18:00', alarmMin: 60, count: 4, tz: 'local' };
function loadIcsPref() { try { const raw = localStorage.getItem(ICS_PREF_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; } }
function saveIcsPref(pref) { try { localStorage.setItem(ICS_PREF_KEY, JSON.stringify(pref)); } catch (_) {} }
function formatIcsDateTime(d) { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`; }
function downloadIcsFile(filename, events, options = {}) {
  const alarmMin = Number.isFinite(Number(options.alarmMin)) ? Number(options.alarmMin) : 60;
  const tz = options.tz && options.tz !== 'local' ? options.tz : '';
  const dtKey = tz ? `DTSTART;TZID=${tz}` : 'DTSTART', dtEndKey = tz ? `DTEND;TZID=${tz}` : 'DTEND';
  const triggerStr = alarmMin <= 0 ? 'PT0M' : alarmMin >= 1440 ? `-P${Math.round(alarmMin / 1440)}D` : `-PT${alarmMin}M`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Majeunjaro Tracker//KR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  if (tz) lines.push(`X-WR-TIMEZONE:${tz}`);
  events.forEach((ev, idx) => {
    lines.push('BEGIN:VEVENT', `UID:mj-${Date.now()}-${idx}@majeunjaro-tracker`, `DTSTAMP:${formatIcsDateTime(new Date())}`, `${dtKey}:${formatIcsDateTime(ev.start)}`, `${dtEndKey}:${formatIcsDateTime(new Date(ev.start.getTime() + 30 * 60000))}`, `SUMMARY:${ev.summary}`, `DESCRIPTION:${(ev.description || '').replace(/\n/g, '\\n')}`, 'BEGIN:VALARM', `TRIGGER:${triggerStr}`, 'ACTION:DISPLAY', `DESCRIPTION:${ev.summary}`, 'END:VALARM', 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}
function buildIcsEventsFromContext() {
  const sortedInj = getSortedInjections(), recSite = getRecommendedSite(sortedInj);
  const [hh, mm] = (icsContext.time || '18:00').split(':').map(Number);
  const hour = isNaN(hh) ? 18 : hh, minute = isNaN(mm) ? 0 : mm;
  const isRmMode = icsContext.mode === 'roadmap' || icsContext.mode === 'kwikpen_roadmap' || icsContext.mode === 'both_roadmap';
  const getRmForIcs = (sInj) => {
    if (icsContext.mode === 'kwikpen_roadmap' && typeof computeKwikpenRoadmap === 'function') return computeKwikpenRoadmap(sInj);
    if (icsContext.mode === 'both_roadmap' && typeof computeCombinedRoadmap === 'function') return computeCombinedRoadmap(sInj);
    if (typeof computePenRoadmap === 'function') return computePenRoadmap(sInj);
    return null;
  };
  if (isRmMode) {
    const rm = getRmForIcs(sortedInj);
    if (!rm?.schedule?.length) return [];
    const firstDt = new Date(rm.schedule[0].ts);
    const baseDateStr = icsContext.startDate || formatDateStr(firstDt);
    const [sy, sm, sd] = baseDateStr.split('-').map(Number);
    let cursorTs = (!isNaN(sy) && !isNaN(sm) && !isNaN(sd))
      ? new Date(sy, sm - 1, sd, hour, minute, 0).getTime()
      : new Date(firstDt.getFullYear(), firstDt.getMonth(), firstDt.getDate(), hour, minute, 0).getTime();
    const allEvs = rm.schedule.map((item, idx) => {
      if (idx > 0) cursorTs += Number(item.interval) * 86400000;
      const site = INJECTION_SITES[(INJECTION_SITES.indexOf(recSite) + idx) % INJECTION_SITES.length];
      const clickInfo = item.clicks ? ` · ${item.penDose || ''}mg 퀵펜 ${item.clicks}클릭` : '';
      return { start: new Date(cursorTs), stage: item.stage, index: item.index, summary: `💉 마운자로 ${item.dose}mg${clickInfo} [${item.index}/${rm.totalPens || rm.schedule.length}회]`, description: `${item.stageTitle}\n추천 부위: ${site}` };
    });
    const rangeVal = icsContext.range || 'all';
    if (rangeVal === '4w' || rangeVal === '8w' || rangeVal === '12w') {
      const days = rangeVal === '4w' ? 28 : rangeVal === '8w' ? 56 : 84;
      const cutoffTs = allEvs[0].start.getTime() + days * 86400000;
      return allEvs.filter(ev => ev.start.getTime() <= cutoffTs);
    }
    if (rangeVal.startsWith('stage:')) {
      const targetSt = Number(rangeVal.split(':')[1]);
      return allEvs.filter(ev => Number(ev.stage) === targetSt);
    }
    return allEvs;
  }
  const nextSched = getNextInjectionSchedule(sortedInj), dose = state.regimen.dose, interval = Number(state.regimen.interval || 5);
  const [y, m, d] = (icsContext.startDate || (nextSched ? nextSched.date : getTodayStr())).split('-').map(Number);
  const firstTs = new Date(y, m - 1, d, hour, minute, 0).getTime();
  const events = [];
  for (let i = 0; i < Math.max(1, Number(icsContext.count || 4)); i++) {
    const site = INJECTION_SITES[(INJECTION_SITES.indexOf(recSite) + i) % INJECTION_SITES.length];
    events.push({ start: new Date(firstTs + i * interval * 86400000), summary: `💉 마운자로 ${dose}mg 투약 (${interval}일 주기)`, description: `추천 주사 부위: ${site}` });
  }
  return events;
}
function populateIcsRoadmapRangeOptions(rm) {
  const sel = document.getElementById('ics-roadmap-range-select');
  if (!sel || !rm?.schedule?.length) return;
  const exported = Array.isArray(state.icsExportedStages) ? state.icsExportedStages.map(Number) : [];
  const opts = [
    `<option value="all">전체 일정 (${rm.schedule.length}회)</option>`,
    `<option value="4w">앞으로 4주치 (28일)</option>`,
    `<option value="8w">앞으로 8주치 (56일)</option>`,
    `<option value="12w">앞으로 12주치 (84일)</option>`,
  ];
  (rm.stages || []).forEach(st => {
    const stItems = rm.schedule.filter(x => Number(x.stage) === Number(st.stageNum));
    if (!stItems.length) return;
    const firstIdx = stItems[0].index;
    const lastIdx = stItems[stItems.length - 1].index;
    const doneMark = exported.includes(Number(st.stageNum)) ? ' ✅등록됨' : '';
    opts.push(`<option value="stage:${st.stageNum}">${st.stageNum}단계만 (${firstIdx}~${lastIdx}회${doneMark})</option>`);
  });
  sel.innerHTML = opts.join('');
}
let icsPreviewExpanded = false;
function toggleIcsPreviewExpand() {
  icsPreviewExpanded = !icsPreviewExpanded;
  renderIcsModalPreview();
}
function renderIcsModalPreview() {
  const timeEl = document.getElementById('ics-time-input'); if (!timeEl) return;
  const startEl = document.getElementById('ics-start-date-input');
  if (startEl && icsContext.startDate) startEl.value = icsContext.startDate;
  timeEl.value = icsContext.time;
  document.getElementById('ics-alarm-select').value = String(icsContext.alarmMin);
  document.getElementById('ics-count-select').value = String(icsContext.count);
  const rangeSel = document.getElementById('ics-roadmap-range-select');
  if (rangeSel && (icsContext.mode === 'roadmap' || icsContext.mode === 'kwikpen_roadmap' || icsContext.mode === 'both_roadmap') && icsContext.range) rangeSel.value = icsContext.range;
  document.getElementById('ics-tz-select').value = icsContext.tz;
  document.querySelectorAll('.ics-quick-time-btn').forEach(btn => {
    const active = btn.textContent.includes(icsContext.time);
    btn.className = `ics-quick-time-btn py-1.5 rounded-lg border font-bold text-[11px] transition-colors ${active ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-200 bg-slate-50 text-slate-700'}`;
  });
  const events = buildIcsEventsFromContext();
  document.getElementById('ics-preview-count').textContent = `총 ${events.length}회`;
  const visibleEvents = icsPreviewExpanded ? events : events.slice(0, 4);
  const items = visibleEvents.map(ev => {
    const dStr = formatDateStr(ev.start), tStr = `${String(ev.start.getHours()).padStart(2, '0')}:${String(ev.start.getMinutes()).padStart(2, '0')}`;
    return `<div class="flex items-center justify-between gap-2 py-0.5"><span class="font-bold text-slate-800 whitespace-nowrap">${formatShortDate(dStr)} (${getDayKor(dStr)}) ${tStr}</span><span class="text-slate-500 truncate">${escapeHtml(ev.summary.replace(/^💉\s*/, ''))}</span></div>`;
  });
  let html = icsPreviewExpanded && events.length > 4
    ? `<div class="max-h-56 overflow-y-auto pr-1 space-y-0.5">${items.join('')}</div>`
    : items.join('');
  if (events.length > 4) {
    html += icsPreviewExpanded
      ? `<button type="button" onclick="toggleIcsPreviewExpand()" class="w-full text-left text-[11px] font-bold text-slate-500 hover:text-slate-700 pt-1.5 flex items-center gap-1">▴ 접기 (처음 4회만 보기)</button>`
      : `<button type="button" onclick="toggleIcsPreviewExpand()" class="w-full text-left text-[11px] font-bold text-indigo-600 hover:text-indigo-800 pt-1 flex items-center gap-1">▾ 외 ${events.length - 4}회 일정 모두 보기</button>`;
  }
  document.getElementById('ics-preview-list').innerHTML = html;
}
function openIcsModal(mode = 'next') {
  icsPreviewExpanded = false;
  const sortedInj = getSortedInjections();
  const isOpenRm = mode === 'roadmap' || mode === 'kwikpen_roadmap' || mode === 'both_roadmap';
  const resolveOpenRm = () => {
    if (mode === 'kwikpen_roadmap' && typeof computeKwikpenRoadmap === 'function') return computeKwikpenRoadmap(sortedInj);
    if (mode === 'both_roadmap' && typeof computeCombinedRoadmap === 'function') return computeCombinedRoadmap(sortedInj);
    if (typeof computePenRoadmap === 'function') return computePenRoadmap(sortedInj);
    return null;
  };
  if (isOpenRm && !resolveOpenRm()?.schedule?.length) {
    showToast(mode === 'kwikpen_roadmap' ? '먼저 퀵펜 재고를 1개 이상 입력해 주세요.' : '먼저 보유 펜 재고를 1개 이상 입력해 주세요.', 'error'); return;
  }
  const saved = loadIcsPref(), nextSched = getNextInjectionSchedule(sortedInj);
  icsContext = { mode, startDate: nextSched?.date || getTodayStr(), time: saved?.time || nextSched?.time || document.getElementById('inj-time')?.value || '18:00', alarmMin: saved?.alarmMin !== undefined ? Number(saved.alarmMin) : 60, count: saved?.count || 4, tz: saved?.tz || 'local' };
  document.getElementById('ics-count-wrap').classList.toggle('hidden', isOpenRm);
  document.getElementById('ics-roadmap-range-wrap')?.classList.toggle('hidden', !isOpenRm);
  if (isOpenRm) {
    const rm = resolveOpenRm();
    populateIcsRoadmapRangeOptions(rm);
    const exported = Array.isArray(state.icsExportedStages) ? state.icsExportedStages.map(Number) : [];
    const nextUnexported = (rm?.stages || []).find(st => !exported.includes(Number(st.stageNum)));
    icsContext.range = (exported.length > 0 && nextUnexported) ? `stage:${nextUnexported.stageNum}` : 'all';
  }
  renderIcsModalPreview();
  document.getElementById('ics-modal').classList.remove('hidden');
}
function closeIcsModal() { document.getElementById('ics-modal').classList.add('hidden'); }
function setIcsQuickTime(tStr) { icsContext.time = tStr; renderIcsModalPreview(); }
function onIcsOptionChange() {
  const sdVal = document.getElementById('ics-start-date-input')?.value;
  if (sdVal) icsContext.startDate = sdVal;
  icsContext.time = document.getElementById('ics-time-input')?.value || '18:00';
  icsContext.alarmMin = Number(document.getElementById('ics-alarm-select')?.value ?? 60);
  icsContext.count = Number(document.getElementById('ics-count-select')?.value || 4);
  const rVal = document.getElementById('ics-roadmap-range-select')?.value;
  if (rVal) icsContext.range = rVal;
  icsContext.tz = document.getElementById('ics-tz-select')?.value || 'local';
  renderIcsModalPreview();
}
function confirmDownloadIcs() {
  onIcsOptionChange(); saveIcsPref({ time: icsContext.time, alarmMin: icsContext.alarmMin, count: icsContext.count, tz: icsContext.tz });
  const events = buildIcsEventsFromContext();
  if (!events.length) { showToast('등록할 일정이 없습니다.', 'error'); return; }
  downloadIcsFile(`마운자로_일정_${formatDateStr(events[0].start)}.ics`, events, { alarmMin: icsContext.alarmMin, tz: icsContext.tz });
  if ((icsContext.mode === 'roadmap' || icsContext.mode === 'kwikpen_roadmap' || icsContext.mode === 'both_roadmap') && icsContext.range) {
    const exported = Array.isArray(state.icsExportedStages) ? state.icsExportedStages.map(Number) : [];
    if (icsContext.range.startsWith('stage:')) {
      const sn = Number(icsContext.range.split(':')[1]);
      if (sn && !exported.includes(sn)) exported.push(sn);
    } else if (icsContext.range === 'all') {
      const rmAll = icsContext.mode === 'kwikpen_roadmap' && typeof computeKwikpenRoadmap === 'function'
        ? computeKwikpenRoadmap(getSortedInjections())
        : icsContext.mode === 'both_roadmap' && typeof computeCombinedRoadmap === 'function'
          ? computeCombinedRoadmap(getSortedInjections())
          : (typeof computePenRoadmap === 'function' ? computePenRoadmap(getSortedInjections()) : null);
      (rmAll?.stages || []).forEach(st => { if (!exported.includes(Number(st.stageNum))) exported.push(Number(st.stageNum)); });
    }
    state.icsExportedStages = exported;
    saveAll();
    if (typeof renderStock === 'function' && state.activeTab === 'stock') renderStock();
  }
  closeIcsModal(); showToast(`총 ${events.length}회 캘린더 일정(.ics)이 저장되었습니다!`);
}
function downloadNextShotIcs() { openIcsModal('next'); }

// =========================================================================
// 탭 전환 · 공통 렌더링 · 앱 초기화
// =========================================================================
function getNavGroupForTab(tabId) {
  if (tabId === 'injections' || tabId === 'stock' || tabId === 'simulator' || tabId === 'cost') return 'meds';
  if (tabId === 'body') return 'body';
  if (tabId === 'meals') return 'meals';
  return 'dashboard';
}

function getRoundedNowTimeStr(stepMin = 5) {
  const now = new Date();
  const totalMin = Math.round((now.getHours() * 60 + now.getMinutes()) / stepMin) * stepMin;
  const wrapped = ((totalMin % 1440) + 1440) % 1440;
  const h = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const m = String(wrapped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function openQuickRecordTarget(type) {
  if (type === 'body') {
    switchTab('body');
    if (typeof switchBodySubtab === 'function') switchBodySubtab('records');
    if (typeof toggleUiFold === 'function') {
      toggleUiFold('body-form-fold-body', 'body-form-toggle-label', '접기 ▴', '＋ 기록하기 ▾', true);
    }
    setTimeout(() => {
      document.getElementById('body-form-fold-body')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const inp = document.getElementById('body-weight');
      if (inp) { try { inp.focus({ preventScroll: true }); } catch (_) {} }
    }, 120);
  } else if (type === 'meals') {
    switchTab('meals');
    if (typeof switchMealsSubtab === 'function') switchMealsSubtab('meals');
    if (typeof toggleUiFold === 'function') {
      toggleUiFold('meal-input-fold-body', 'meal-input-toggle-label', '접기 ▴', '＋ 식단 추가 ▾', true);
    }
    setTimeout(() => {
      document.getElementById('meal-input-fold-body')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  } else if (type === 'workouts') {
    if (typeof openWorkoutsTabDirect === 'function') openWorkoutsTabDirect();
    else switchTab('meals');
    if (typeof toggleUiFold === 'function') {
      toggleUiFold('workout-input-fold-body', 'workout-input-toggle-label', '입력 폼 접기 ▴', '＋ 운동 기록 추가 (캡처 AI · 직접 등록) ▾', true);
    }
    setTimeout(() => {
      document.getElementById('workout-input-fold-body')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  }
}

function switchTab(tabId, opts) {
  if (tabId === 'meds') tabId = state.lastMedsTab || 'injections';
  if (tabId === 'health') tabId = state.lastHealthTab || 'body';
  const prevTab = state.activeTab;
  state.activeTab = tabId;
  if (tabId === 'injections') {
    const injTimeEl = document.getElementById('inj-time');
    if (injTimeEl) injTimeEl.value = getRoundedNowTimeStr(5);
  }
  if (!(opts && opts.fromHistory) && typeof window.mjPushTabHistory === 'function') {
    window.mjPushTabHistory(tabId, prevTab);
  }
  const group = getNavGroupForTab(tabId);
  if (group === 'meds') state.lastMedsTab = tabId;
  if (group === 'health') state.lastHealthTab = tabId;

  document.querySelectorAll('.tab-panel').forEach(el => el.classList.add('hidden'));
  document.getElementById(`tab-${tabId}`)?.classList.remove('hidden');
  if (typeof applyDashToolbarDock === 'function') applyDashToolbarDock();
  if (typeof window.__MJ_DEMO_MODE__ !== 'undefined' && window.__MJ_DEMO_MODE__ && typeof activeDemoTourTab !== 'undefined' && typeof renderDemoBanner === 'function') {
    activeDemoTourTab = tabId;
    renderDemoBanner();
  }
  if (typeof window.refreshAllExtensionFeatures === 'function' && (tabId === 'cost' || tabId === 'body' || tabId === 'simulator')) { try { window.refreshAllExtensionFeatures(); } catch (_) {} }

  // 상단/하단 3개 통합 네비게이션 활성화
  document.querySelectorAll('.desktop-tab').forEach(btn => {
    const active = btn.dataset.nav === group;
    btn.className = `desktop-tab px-4 py-1.5 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-all ${
      active ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
    }`;
  });
  document.querySelectorAll('.mobile-tab').forEach(btn => {
    const active = btn.dataset.nav === group;
    btn.className = `mobile-tab flex flex-col items-center justify-center min-h-[54px] py-1.5 px-2 gap-1 rounded-xl text-[11px] font-semibold leading-tight transition-all active:scale-95 ${
      active ? 'text-slate-900 bg-slate-100' : 'text-slate-400 hover:text-slate-700'
    }`;
  });

  // 그룹별 세그먼트 서브탭 바 표시 및 활성화
  const medsSub = document.getElementById('subnav-meds');
  if (medsSub) medsSub.classList.toggle('hidden', group !== 'meds');
  const regTop = document.getElementById('regimen-top-card');
  if (regTop) regTop.classList.toggle('hidden', group !== 'meds');

  document.querySelectorAll('.subtab-btn').forEach(btn => {
    const active = btn.dataset.tab === tabId;
    btn.className = `subtab-btn py-2.5 sm:py-3 px-3 sm:px-4 rounded-xl text-[13px] sm:text-sm whitespace-nowrap transition-all text-center ${
      active ? 'bg-white text-slate-900 font-extrabold shadow-sm border border-slate-200/80' : 'text-slate-500 font-bold hover:text-slate-800 border border-transparent'
    }`;
  });

  try { window.scrollTo(0, 0); } catch (_) {}
  if (window.CloudSync?.trackTab) window.CloudSync.trackTab(tabId);
  renderCurrentTab();
}
function renderHeader() {
  const badge = document.getElementById('header-regimen-badge');
  if (badge) badge.textContent = `${state.regimen.dose}mg · ${state.regimen.interval}일 주기`;
}
function renderCurrentTab() {
  renderHeader();
  if (state.activeTab === 'dashboard' && typeof renderDashboard === 'function') renderDashboard();
  if (state.activeTab === 'injections' && typeof renderInjections === 'function') renderInjections();
  if (state.activeTab === 'stock' && typeof renderStock === 'function') renderStock();
  if (state.activeTab === 'simulator' && typeof renderSimulator === 'function') renderSimulator();
  if (state.activeTab === 'body' && typeof renderBody === 'function') renderBody();
  if (state.activeTab === 'meals' && typeof renderMealsSection === 'function') renderMealsSection();
  if (state.activeTab === 'meals' && typeof renderWorkoutsSection === 'function') renderWorkoutsSection();
  if (typeof renderUnifiedCalendars === 'function') renderUnifiedCalendars();
  if (typeof renderAllInsights === 'function') renderAllInsights();
}
function renderAll() {
  renderHeader();
  if (typeof renderDashboard === 'function') renderDashboard();
  if (typeof renderInjections === 'function') renderInjections();
  if (typeof renderStock === 'function') renderStock();
  if (typeof renderSimulator === 'function') renderSimulator();
  if (typeof renderBody === 'function') renderBody();
  if (typeof renderMealsSection === 'function') renderMealsSection();
  if (typeof renderWorkoutsSection === 'function') renderWorkoutsSection();
  if (typeof renderUnifiedCalendars === 'function') renderUnifiedCalendars();
  if (typeof renderAllInsights === 'function') renderAllInsights();
}

let appInitialized = false;
function initApp() {
  if (appInitialized) return;
  appInitialized = true;
  try {
    const confirmBtn = document.getElementById('confirm-ok-btn');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', () => {
        const fn = state.confirmAction;
        closeConfirmModal();
        if (typeof fn === 'function') fn();
      });
    }
    initPwaSupport();
    applyTheme(false);
    const today = getTodayStr();
    const injDateEl = document.getElementById('inj-date'), bodyDateEl = document.getElementById('body-date'), injDoseEl = document.getElementById('inj-dose');
    if (injDateEl) injDateEl.value = today;
    const injTimeEl = document.getElementById('inj-time');
    if (injTimeEl) injTimeEl.value = getRoundedNowTimeStr(5);
    if (bodyDateEl) bodyDateEl.value = today;
    if (injDoseEl) injDoseEl.innerHTML = DOSES.map(d => `<option value="${d}" ${d === state.regimen.dose ? 'selected' : ''}>${d} mg</option>`).join('');
    renderAdSlots();
    switchTab('dashboard');
    maybeShowFirstVisitOnboarding();
    setInterval(() => {
      if (state.activeTab === 'dashboard' && state.fasting?.active && typeof renderDailyHabitWidget === 'function') {
        renderDailyHabitWidget();
      }
    }, 60000);
    // PWA 홈 아이콘 롱프레스 바로가기 처리 (?shortcut=water250|inject|weight)
    try {
      const params = new URLSearchParams(location.search);
      const sc = params.get('shortcut');
      if (sc) {
        setTimeout(() => {
          if (sc === 'water250' && typeof adjustQuickWater === 'function') {
            switchTab('dashboard');
            adjustQuickWater(250);
          } else if (sc === 'inject') {
            switchTab('injections');
          } else if (sc === 'weight') {
            switchTab('body');
            if (typeof switchBodySubtab === 'function') switchBodySubtab('records');
          }
        }, 250);
        params.delete('shortcut');
        const nextUrl = location.pathname + (params.toString() ? `?${params.toString()}` : '') + location.hash;
        history.replaceState({}, '', nextUrl);
      }
    } catch (_) {}
  } catch (err) {
    console.error('initApp error:', err);
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();
window.onload = function () { initApp(); try { renderCurrentTab(); } catch (_) {} };

function openChangelogModal() {
  document.getElementById('changelog-modal')?.classList.remove('hidden');
}
function closeChangelogModal() {
  document.getElementById('changelog-modal')?.classList.add('hidden');
}

async function shareMajeunjaro() {
  window.CloudSync?.trackEvent?.('share_click');
  const shareUrl = 'https://majeunjaro.github.io/?utm_source=share';
  const shareData = {
    title: '마즌자로 · 마운자로 체내 농도 & 체성분 트래커',
    text: '반감기 5일 기반 마운자로 체내 농도 · 재고 · 체성분 · 식단 무료 트래커',
    url: shareUrl
  };
  if (navigator.share) {
    try {
      await navigator.share(shareData);
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(shareUrl);
    showToast('공유 링크를 복사했습니다! 카톡이나 카페에 바로 붙여넣으세요.');
  } catch (_) {
    prompt('아래 링크를 복사해서 공유하세요:', shareUrl);
  }
}
window.shareMajeunjaro = shareMajeunjaro;

function toggleQuickProfileBox(forceOpen) {
  const box = document.getElementById('quick-profile-box');
  const icon = document.getElementById('quick-profile-toggle-icon');
  if (!box) return;
  const open = typeof forceOpen === 'boolean' ? forceOpen : box.classList.contains('hidden');
  box.classList.toggle('hidden', !open);
  if (icon) icon.textContent = open ? '▲' : '▼';
  if (open) {
    const gEl = document.getElementById('qp-gender');
    const hEl = document.getElementById('qp-height');
    const cwEl = document.getElementById('qp-current-weight');
    const wEl = document.getElementById('qp-goal-weight');
    if (gEl) gEl.value = state.profile?.gender === 'female' ? 'female' : 'male';
    if (hEl) hEl.value = state.profile?.height || '';
    if (cwEl) {
      const sorted = Array.isArray(state.bodyLogs)
        ? [...state.bodyLogs].filter(b => Number(b.weight) > 0).sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
        : [];
      const latest = sorted.length ? sorted[sorted.length - 1] : null;
      cwEl.value = latest ? latest.weight : '';
    }
    if (wEl) wEl.value = state.goalWeight || '';
  }
}

function saveQuickProfileFromModal() {
  const gVal = document.getElementById('qp-gender')?.value === 'female' ? 'female' : 'male';
  const hRaw = parseFloat(document.getElementById('qp-height')?.value || '');
  const cwRaw = parseFloat(document.getElementById('qp-current-weight')?.value || '');
  const wRaw = parseFloat(document.getElementById('qp-goal-weight')?.value || '');
  if (!isNaN(hRaw) && (hRaw < 100 || hRaw > 230)) {
    showToast('키는 100 ~ 230cm 사이로 입력해 주세요.', 'error');
    return;
  }
  if (!isNaN(cwRaw) && (cwRaw < 20 || cwRaw > 250)) {
    showToast('현재 체중은 20 ~ 250kg 사이로 입력해 주세요.', 'error');
    return;
  }
  state.profile = normalizeProfile({ gender: gVal, height: isNaN(hRaw) ? null : hRaw });
  state.goalWeight = (!isNaN(wRaw) && wRaw >= 30 && wRaw <= 250) ? Number(wRaw.toFixed(1)) : null;
  if (!isNaN(cwRaw) && cwRaw >= 20 && cwRaw <= 250) {
    const roundedW = Number(cwRaw.toFixed(1));
    const today = (typeof getTodayStr === 'function') ? getTodayStr() : new Date().toISOString().slice(0, 10);
    if (!Array.isArray(state.bodyLogs)) state.bodyLogs = [];
    const existing = state.bodyLogs.find(b => b.date === today);
    if (existing) existing.weight = roundedW;
    else state.bodyLogs.push({ id: `body-${Date.now()}`, date: today, weight: roundedW });
  }
  saveAll();
  if (typeof renderAll === 'function') renderAll();
  toggleQuickProfileBox(false);
  showToast('내 신체정보를 저장하고 동기화했어요.');
}

// =========================================================================
// 공용 접기/펼치기 & 빠른 시작 가이드 자동 펼침 헬퍼
// =========================================================================
const _mjFoldTimers = new WeakMap();

function animateMjFold(el, open, openMs = 280, closeMs = 220) {
  if (!el) return;
  const prevTimer = _mjFoldTimers.get(el);
  if (prevTimer) { clearTimeout(prevTimer); _mjFoldTimers.delete(el); }

  const reduceMotion = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clearInline = () => {
    el.style.height = '';
    el.style.overflow = '';
    el.style.opacity = '';
    el.style.transform = '';
    el.style.transition = '';
  };

  if (reduceMotion) {
    clearInline();
    el.classList.toggle('hidden', !open);
    return;
  }

  if (open) {
    if (!el.classList.contains('hidden') && !el.style.height) return;
    el.classList.remove('hidden');
    el.style.transition = 'none';
    el.style.overflow = 'hidden';
    el.style.height = 'auto';
    const targetH = el.scrollHeight;
    el.style.height = '0px';
    el.style.opacity = '0';
    el.style.transform = 'translateY(-6px)';
    void el.offsetHeight;
    el.style.transition = `height ${openMs}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${Math.round(openMs * 0.85)}ms ease, transform ${openMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
    el.style.height = `${targetH}px`;
    el.style.opacity = '1';
    el.style.transform = 'translateY(0)';
    const t = setTimeout(() => {
      clearInline();
      _mjFoldTimers.delete(el);
    }, openMs + 30);
    _mjFoldTimers.set(el, t);
  } else {
    if (el.classList.contains('hidden')) return;
    const startH = el.getBoundingClientRect().height || el.scrollHeight;
    el.style.transition = 'none';
    el.style.overflow = 'hidden';
    el.style.height = `${startH}px`;
    el.style.opacity = '1';
    el.style.transform = 'translateY(0)';
    void el.offsetHeight;
    el.style.transition = `height ${closeMs}ms cubic-bezier(0.4, 0, 0.2, 1), opacity ${Math.round(closeMs * 0.8)}ms ease, transform ${closeMs}ms cubic-bezier(0.4, 0, 0.2, 1)`;
    el.style.height = '0px';
    el.style.opacity = '0';
    el.style.transform = 'translateY(-4px)';
    const t = setTimeout(() => {
      el.classList.add('hidden');
      clearInline();
      _mjFoldTimers.delete(el);
    }, closeMs + 25);
    _mjFoldTimers.set(el, t);
  }
}

function toggleUiFold(panelId, labelId, openTxt = '접기 ▴', closeTxt = '펼치기 ▾', forceOpen) {
  const panel = document.getElementById(panelId);
  if (!panel) return;
  const open = typeof forceOpen === 'boolean' ? forceOpen : panel.classList.contains('hidden');
  animateMjFold(panel, open);
  if (labelId) {
    const lbl = document.getElementById(labelId);
    if (lbl) lbl.textContent = open ? openTxt : closeTxt;
  }
}

function openBodyWithProfile() {
  switchTab('body');
  if (typeof switchBodySubtab === 'function') switchBodySubtab('records');
  const bodyEl = document.getElementById('profile-card-body');
  const btn = document.getElementById('profile-toggle-btn');
  if (bodyEl) bodyEl.classList.remove('hidden');
  if (btn) btn.textContent = '접기 ▴';
  window.__mjProfileUserToggled = true;
  setTimeout(() => {
    const target = bodyEl?.closest('section, div.rounded-2xl') || bodyEl;
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const firstInput = bodyEl?.querySelector('input:not([type="hidden"]), select');
    if (firstInput && typeof firstInput.focus === 'function') firstInput.focus({ preventScroll: true });
  }, 100);
}

function openStockWithAdd() {
  switchTab('stock');
  toggleUiFold('stock-add-body', 'stock-add-toggle-label', '접기 ▴', '＋ 재고 추가 ▾', true);
}

function openStockKwikpenSection() {
  switchTab('stock');
  toggleUiFold('stock-adjust-body', 'stock-adjust-toggle-label', '접기 ▴', '수량 직접 수정 ▾', true);
  setTimeout(() => {
    document.getElementById('stock-panel-kwikpen')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 80);
}

function switchUnifiedCardModalTab(mode) {
  const isWeekly = mode === 'weekly';
  const isSinceInj = mode === 'since_inj';
  const isReport = !isWeekly && !isSinceInj;
  document.getElementById('card-modal-panel-weekly')?.classList.toggle('hidden', !isWeekly);
  document.getElementById('card-modal-panel-report')?.classList.toggle('hidden', isWeekly);
  const wBtn = document.getElementById('card-modal-tab-weekly');
  const sBtn = document.getElementById('card-modal-tab-since-inj');
  const rBtn = document.getElementById('card-modal-tab-report');
  const act = 'flex-1 py-1.5 px-2 rounded-lg text-[11px] sm:text-xs font-extrabold bg-white text-slate-900 shadow-xs transition-all whitespace-nowrap';
  const idle = 'flex-1 py-1.5 px-2 rounded-lg text-[11px] sm:text-xs font-bold text-slate-500 hover:text-slate-700 transition-all whitespace-nowrap';
  if (wBtn) wBtn.className = isWeekly ? act : idle;
  if (sBtn) sBtn.className = isSinceInj ? act : idle;
  if (rBtn) rBtn.className = isReport ? act : idle;
  if (isWeekly) {
    if (typeof updateWeeklyCardStyleButtons === 'function') updateWeeklyCardStyleButtons();
    if (typeof renderWeeklyCardCanvas === 'function') {
      try {
        const { canvas } = renderWeeklyCardCanvas();
        const img = document.getElementById('weekly-card-preview');
        if (img) img.src = canvas.toDataURL('image/png');
      } catch (_) {}
    }
  } else {
    if (typeof reportCardScope !== 'undefined') {
      reportCardScope = isSinceInj ? 'since_inj' : 'report';
    }
    const sortedBody = typeof getSortedBodyLogs === 'function' ? getSortedBodyLogs() : [];
    const emptyEl = document.getElementById('report-card-empty-msg');
    const canvasWrap = document.getElementById('report-card-canvas-wrap');
    if (sortedBody.length < 2) {
      if (emptyEl) emptyEl.classList.remove('hidden');
      if (canvasWrap) canvasWrap.classList.add('hidden');
    } else {
      if (emptyEl) emptyEl.classList.add('hidden');
      if (canvasWrap) canvasWrap.classList.remove('hidden');
      if (typeof updateReportCardStyleButtons === 'function') updateReportCardStyleButtons();
      if (typeof renderReportCardCanvas === 'function') renderReportCardCanvas();
    }
  }
}


// 홈 툴바 상단 헤더(마즌자로 옆) 도킹 토글 (홈 탭에서만 표시)
const DASH_TOOLBAR_DOCK_KEY = 'mj_toolbar_docked_v1';
function isDashToolbarDocked() {
  try { return localStorage.getItem(DASH_TOOLBAR_DOCK_KEY) === '1'; } catch { return false; }
}
function applyDashToolbarDock() {
  const toolbar = document.getElementById('dash-top-toolbar');
  const homeSlot = document.getElementById('dash-toolbar-home-slot');
  const headerDock = document.getElementById('header-toolbar-dock');
  const dockBtn = document.getElementById('dash-toolbar-dock-btn');
  const dockIcon = document.getElementById('dash-toolbar-dock-icon');
  const brandText = document.getElementById('header-brand-text');
  if (!toolbar || !homeSlot || !headerDock) return;

  const docked = isDashToolbarDocked();
  const isHome = (state.activeTab || 'dashboard') === 'dashboard';

  if (docked && isHome) {
    if (toolbar.parentElement !== headerDock) headerDock.appendChild(toolbar);
    if (dockBtn && dockBtn.parentElement !== headerDock) headerDock.appendChild(dockBtn);
    toolbar.className = 'flex flex-nowrap items-center justify-start gap-1 min-w-0 flex-1 overflow-x-auto';
    headerDock.classList.remove('hidden');
    headerDock.classList.add('flex');
    homeSlot.classList.add('hidden');
    if (brandText) {
      brandText.classList.add('hidden', 'sm:flex');
      brandText.classList.remove('flex');
    }
    if (dockIcon) dockIcon.textContent = '▼';
    if (dockBtn) dockBtn.title = '툴바를 아래로 내리기';
  } else {
    if (toolbar.parentElement !== homeSlot) homeSlot.appendChild(toolbar);
    if (dockBtn && dockBtn.parentElement !== toolbar) toolbar.appendChild(dockBtn);
    toolbar.className = 'flex flex-nowrap items-center justify-end gap-1 sm:gap-1.5 -mb-1 overflow-x-auto';
    headerDock.classList.add('hidden');
    headerDock.classList.remove('flex');
    homeSlot.classList.toggle('hidden', docked);
    if (brandText) {
      brandText.classList.remove('hidden', 'sm:flex');
      brandText.classList.add('flex');
    }
    if (dockIcon) dockIcon.textContent = docked ? '▼' : '▲';
    if (dockBtn) dockBtn.title = docked ? '툴바를 아래로 내리기' : '툴바를 상단 마즌자로 옆으로 올리기';
  }
}
function toggleDashToolbarDock() {
  const next = !isDashToolbarDocked();
  try { localStorage.setItem(DASH_TOOLBAR_DOCK_KEY, next ? '1' : '0'); } catch (_) {}
  applyDashToolbarDock();
  if (typeof showToast === 'function') {
    showToast(next ? '툴바를 상단 마즌자로 옆으로 올렸어요 (홈에서만 표시).' : '툴바를 아래로 내렸어요.');
  }
}

window.addEventListener('DOMContentLoaded', () => { if (typeof applyDashToolbarDock === 'function') applyDashToolbarDock(); });

// =========================================================================
// 안드로이드 PWA 뒤로가기 2번 종료 (popstate)
// - 1순: 열린 모달 닫기
// - 2순: 홈('dashboard') 외 탭이면 홈으로 이동
// - 3순: 홈에서 2초 내 2번 누르면 종료
// =========================================================================
(function initMjBackToExit() {
  if (typeof window === 'undefined' || !window.history || !window.history.pushState) return;
  let lastBackTs = 0;
  let lastEventTs = 0;
  let armed = false;
  let allowExit = false;

  const isAnyModalOpen = () => {
    const modals = document.querySelectorAll('[id$="-modal"]:not(.hidden)');
    return modals.length > 0 ? modals[modals.length - 1] : null;
  };

  const pushRealHash = (hashStr, stateObj) => {
    try {
      const target = hashStr.startsWith('#') ? hashStr : `#${hashStr}`;
      if (window.location.hash !== target) {
        window.history.pushState(stateObj || { mjTab: hashStr }, '', target);
      } else if (!armed) {
        window.history.pushState(stateObj || { mjGuard: true }, '', target);
      }
      armed = true;
    } catch (_) {}
  };

  const armGuard = () => {
    if (armed) return;
    const curTab = (typeof state !== 'undefined' && state.activeTab) ? state.activeTab : 'dashboard';
    pushRealHash(curTab === 'dashboard' ? 'home' : curTab, { mjGuard: true, mjTab: curTab });
  };

  window.mjArmBackGuard = armGuard;
  window.mjPushTabHistory = (tabId, prevTab) => {
    try {
      const targetHash = `#${tabId}`;
      if (prevTab && prevTab !== tabId && window.location.hash === targetHash) return;
      if (tabId === 'dashboard') {
        if (window.location.hash !== '#dashboard' && window.location.hash !== '#home') {
          window.history.pushState({ mjTab: 'dashboard' }, '', '#dashboard');
        }
      } else if (window.location.hash !== targetHash) {
        window.history.pushState({ mjTab: tabId }, '', targetHash);
      }
      armed = true;
    } catch (_) {}
  };

  // 사용자 제스처 시점에 실제 해시 기반 가드 활성화
  const onFirstGesture = () => {
    armGuard();
  };
  document.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
  document.addEventListener('touchstart', onFirstGesture, { capture: true, passive: true });
  document.addEventListener('click', onFirstGesture, { capture: true, passive: true });
  document.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });

  // 모달이 열릴 때도 실제 해시(#modal)를 한 번 push해 뒤로가기로 닫히게 처리
  window.addEventListener('DOMContentLoaded', () => {
    if (typeof MutationObserver === 'function') {
      const obs = new MutationObserver((mutations) => {
        for (const m of mutations) {
          const el = m.target;
          if (el && el.id && el.id.endsWith('-modal') && !el.classList.contains('hidden')) {
            pushRealHash('modal', { mjModal: el.id });
            break;
          }
        }
      });
      document.querySelectorAll('[id$="-modal"]').forEach(modal => {
        obs.observe(modal, { attributes: true, attributeFilter: ['class'] });
      });
    }
  });

  const handleBackNavigation = () => {
    if (allowExit) return;
    const now = Date.now();
    if (now - lastEventTs < 120) return;
    lastEventTs = now;
    armed = false;

    const openModal = isAnyModalOpen();
    if (openModal) {
      openModal.classList.add('hidden');
      const curTab = (typeof state !== 'undefined' && state.activeTab) ? state.activeTab : 'dashboard';
      try {
        window.history.replaceState({ mjTab: curTab }, '', `#${curTab === 'dashboard' ? 'home' : curTab}`);
      } catch (_) {}
      armed = true;
      return;
    }

    const activeTab = (typeof state !== 'undefined' && state.activeTab) ? state.activeTab : 'dashboard';
    if (activeTab !== 'dashboard' && typeof switchTab === 'function') {
      switchTab('dashboard', { fromHistory: true });
      try {
        window.history.replaceState({ mjTab: 'dashboard' }, '', '#dashboard');
      } catch (_) {}
      armed = true;
      return;
    }

    if (now - lastBackTs < 2000) {
      allowExit = true;
      window.history.back();
      return;
    }
    lastBackTs = now;
    if (typeof showToast === 'function') {
      showToast('한 번 더 누르면 종료됩니다');
    }
    try {
      window.history.pushState({ mjGuard: true, mjTab: 'dashboard' }, '', '#home');
      armed = true;
    } catch (_) {}
  };

  window.addEventListener('popstate', handleBackNavigation);
  window.addEventListener('hashchange', handleBackNavigation);
})();


// =========================================================================
// 🔔 Web Push 알림 설정 (Cloudflare Worker 연동)
// =========================================================================
const MJ_PUSH_WORKER_URL = 'https://majeunjaro-ai-proxy.myongkkoyariong.workers.dev';
const MJ_PUSH_PREF_KEY = 'mj_push_pref_v1';

function getDefaultPushPrefs() {
  return {
    enabled: false,
    day: true, timeDay: '09:00',
    eve: true, timeEve: '20:00',
    stock: true,
    daily: false, timeDaily: '21:00',
    fastEnd: true,
    fast1h: false,
    fastStage: false
  };
}

function loadPushPrefs() {
  try {
    const raw = localStorage.getItem(MJ_PUSH_PREF_KEY);
    return raw ? { ...getDefaultPushPrefs(), ...JSON.parse(raw) } : getDefaultPushPrefs();
  } catch {
    return getDefaultPushPrefs();
  }
}

function savePushPrefsLocal(prefs) {
  try { localStorage.setItem(MJ_PUSH_PREF_KEY, JSON.stringify(prefs)); } catch (_) {}
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map(c => c.charCodeAt(0)));
}

function setPushStatusText(msg, isErr = false) {
  const el = document.getElementById('push-modal-status');
  if (!el) return;
  el.textContent = msg;
  el.className = `text-[10px] ${isErr ? 'text-rose-600 font-bold' : 'text-slate-500'}`;
}

function refreshPushModalUi() {
  const p = loadPushPrefs();
  const badge = document.getElementById('push-modal-badge');
  const masterBtn = document.getElementById('push-master-btn');
  const supported = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const active = supported && Notification.permission === 'granted' && Boolean(p.enabled);

  if (badge) {
    badge.textContent = active ? '켜짐' : '꺼짐';
    badge.className = `px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`;
  }
  const homeChip = document.getElementById('home-push-chip-btn');
  if (homeChip) {
    homeChip.textContent = active ? '🔔 알림 ON' : '🔕 알림';
    homeChip.className = active
      ? 'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors shrink-0'
      : 'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors shrink-0';
  }
  if (masterBtn) {
    masterBtn.textContent = active ? '알림 끄기' : '알림 켜기';
    masterBtn.className = active
      ? 'px-3 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-extrabold transition-colors'
      : 'px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold transition-colors';
  }
  const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };
  const setVal = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
  setChk('push-opt-day', p.day);
  setVal('push-time-day', p.timeDay);
  setChk('push-opt-eve', p.eve);
  setVal('push-time-eve', p.timeEve);
  setChk('push-opt-stock', p.stock);
  setChk('push-opt-daily', p.daily);
  setVal('push-time-daily', p.timeDaily);
  setChk('push-opt-fast-end', p.fastEnd !== false);
  setChk('push-opt-fast-1h', p.fast1h);
  setChk('push-opt-fast-stage', p.fastStage);

  if (!supported) {
    setPushStatusText('이 브라우저는 웹 푸시를 지원하지 않습니다. (iOS는 홈 화면 추가 앱에서 지원)');
  } else if (Notification.permission === 'denied') {
    setPushStatusText('브라우저 알림 권한이 차단되어 있어요. 사이트 설정에서 허용해 주세요.', true);
  }
}

function toggleAuthModalPushBox(forceOpen = null) {
  const body = document.getElementById('push-modal-body');
  const btn = document.getElementById('push-modal-toggle-btn');
  if (!body) return;
  const isHidden = body.classList.contains('hidden');
  const shouldOpen = forceOpen === null ? isHidden : Boolean(forceOpen);
  if (typeof animateMjFold === 'function') animateMjFold(body, shouldOpen, 260, 200);
  else body.classList.toggle('hidden', !shouldOpen);
  if (btn) btn.textContent = shouldOpen ? '접기 ▴' : '설정 ▾';
  if (shouldOpen) refreshPushModalUi();
}

function openPushNotifSettings() {
  const authModal = document.getElementById('auth-modal');
  if (authModal) authModal.classList.remove('hidden');
  toggleAuthModalPushBox(true);
  setTimeout(() => {
    document.getElementById('auth-modal-push-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 120);
}

function collectPushScheduleSnapshot() {
  const sortedInj = typeof getSortedInjections === 'function' ? getSortedInjections() : [];
  const lastInj = sortedInj.length > 0 ? sortedInj[sortedInj.length - 1] : null;
  const interval = Math.max(1, Number(state?.regimen?.interval || 7));
  const dose = Number(state?.regimen?.dose || 5);
  const nextDate = lastInj ? addDays(lastInj.date, interval) : null;
  const prevSite = lastInj?.site && typeof normalizeSiteLabel === 'function' ? normalizeSiteLabel(lastInj.site) : '';
  const byDose = state?.penStock?.byDose || {};
  const stockPens = Object.values(byDose).reduce((s, v) => s + Math.max(0, Number(v) || 0), 0);
  const themeColor = THEME_PRESETS[state?.theme?.color] ? state.theme.color : 'lavender';
  const f = state?.fasting || {};
  const fastingGoalHours = Math.max(1, Math.min(999, Number(f.goalHours || 16)));
  const fastingActive = Boolean(f.active && f.startTs);
  const fastingStartTs = fastingActive ? Number(f.startTs) : null;
  const fastingEndTs = fastingActive ? (fastingStartTs + fastingGoalHours * 3600000) : null;
  return { nextDate, dose, interval, prevSite, stockPens, tzOffsetMin: 540, themeColor, fastingActive, fastingStartTs, fastingGoalHours, fastingEndTs };
}

function readPushPrefsFromDom() {
  const prev = loadPushPrefs();
  return {
    ...prev,
    day: Boolean(document.getElementById('push-opt-day')?.checked),
    timeDay: document.getElementById('push-time-day')?.value || '09:00',
    eve: Boolean(document.getElementById('push-opt-eve')?.checked),
    timeEve: document.getElementById('push-time-eve')?.value || '20:00',
    stock: Boolean(document.getElementById('push-opt-stock')?.checked),
    daily: Boolean(document.getElementById('push-opt-daily')?.checked),
    timeDaily: document.getElementById('push-time-daily')?.value || '21:00',
    fastEnd: Boolean(document.getElementById('push-opt-fast-end')?.checked),
    fast1h: Boolean(document.getElementById('push-opt-fast-1h')?.checked),
    fastStage: Boolean(document.getElementById('push-opt-fast-stage')?.checked)
  };
}

async function syncPushSubscriptionToWorker(subscription, prefs) {
  const schedule = collectPushScheduleSnapshot();
  const res = await fetch(`${MJ_PUSH_WORKER_URL}/push/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription, prefs, schedule })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json().catch(() => ({ ok: true }));
}

async function togglePushSubscription() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    showToast('이 브라우저에서는 웹 푸시를 지원하지 않습니다.', 'error');
    refreshPushModalUi();
    return;
  }
  const curPrefs = readPushPrefsFromDom();
  const isCurrentlyActive = curPrefs.enabled && Notification.permission === 'granted';

  if (isCurrentlyActive) {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch(`${MJ_PUSH_WORKER_URL}/push/unsubscribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: sub.endpoint })
        }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
      }
    } catch (_) {}
    const nextPrefs = { ...curPrefs, enabled: false };
    savePushPrefsLocal(nextPrefs);
    refreshPushModalUi();
    setPushStatusText('이 기기의 푸시 알림을 껐습니다.');
    showToast('푸시 알림을 껐습니다.');
    return;
  }

  try {
    setPushStatusText('알림 권한 확인 중...');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      setPushStatusText('알림 권한이 허용되지 않았습니다. 브라우저 설정에서 허용해 주세요.', true);
      refreshPushModalUi();
      return;
    }
    setPushStatusText('푸시 서버 연결 중...');
    const keyRes = await fetch(`${MJ_PUSH_WORKER_URL}/push/public-key`);
    if (!keyRes.ok) throw new Error('WORKER_NOT_READY');
    const keyJson = await keyRes.json();
    const publicKey = String(keyJson?.publicKey || '').trim();
    if (!publicKey) throw new Error('NO_VAPID_KEY');

    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey)
      });
    }
    const nextPrefs = { ...curPrefs, enabled: true };
    await syncPushSubscriptionToWorker(sub, nextPrefs);
    savePushPrefsLocal(nextPrefs);
    refreshPushModalUi();
    setPushStatusText('✅ 푸시 알림이 켜졌습니다! (다음 투약일·재고 자동 연동)');
    showToast('푸시 알림이 활성화되었습니다!');
  } catch (err) {
    if (err?.message === 'WORKER_NOT_READY' || err?.message === 'NO_VAPID_KEY') {
      setPushStatusText('Cloudflare Worker 푸시 키(VAPID) 설정이 아직 필요합니다.', true);
      showToast('푸시 서버(VAPID 키) 설정이 먼저 필요해요.', 'error');
    } else {
      setPushStatusText(`푸시 활성화 실패: ${err?.message || '연결 오류'}`, true);
      showToast('푸시 알림 설정 중 오류가 발생했습니다.', 'error');
    }
  }
}

async function savePushPrefsAndSync(silent = false) {
  const prefs = readPushPrefsFromDom();
  savePushPrefsLocal(prefs);
  if (!prefs.enabled || !('serviceWorker' in navigator) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await syncPushSubscriptionToWorker(sub, prefs);
      if (!silent) setPushStatusText('✅ 알림 설정이 서버에 저장되었습니다.');
    }
  } catch (_) {
    if (!silent) setPushStatusText('설정 저장 중 서버 연결에 실패했습니다.', true);
  }
}

async function sendTestPushNotification() {
  if (!('serviceWorker' in navigator) || !('Notification' in window)) {
    showToast('이 기기에서는 알림을 지원하지 않습니다.', 'error');
    return;
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      const res = await fetch(`${MJ_PUSH_WORKER_URL}/push/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription: sub, themeColor: THEME_PRESETS[state?.theme?.color] ? state.theme.color : 'lavender' })
      });
      if (res.ok) {
        setPushStatusText('✅ 테스트 푸시를 발송했습니다! 잠시 후 상단 알림을 확인하세요.');
        showToast('테스트 푸시를 보냈습니다!');
        return;
      }
    }
    if (Notification.permission === 'granted') {
      await reg.showNotification('마즌자로 테스트 알림', {
        body: '알림이 정상적으로 표시되고 있어요!',
        icon: `./icons/push-${THEME_PRESETS[state?.theme?.color] ? state.theme.color : 'lavender'}.png`,
        badge: './icons/badge-96.png'
      });
      setPushStatusText('✅ 기기 로컬 테스트 알림을 표시했습니다.');
    } else {
      setPushStatusText('먼저 [알림 켜기]를 눌러 권한을 허용해 주세요.', true);
    }
  } catch (_) {
    setPushStatusText('테스트 알림 발송에 실패했습니다.', true);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  if (typeof refreshPushModalUi === 'function') refreshPushModalUi();
});

window.getPushActivitySnapshot = function () {
  try {
    const p = loadPushPrefs();
    const supported = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    const enabled = supported && Notification.permission === 'granted' && Boolean(p.enabled);
    const theme = (typeof THEME_PRESETS !== 'undefined' && THEME_PRESETS[state?.theme?.color]) ? state.theme.color : 'lavender';
    return {
      pushEnabled: enabled,
      pushTheme: theme,
      pushOpts: {
        day: Boolean(p.day),
        eve: Boolean(p.eve),
        stock: Boolean(p.stock),
        daily: Boolean(p.daily),
        fastEnd: p.fastEnd !== false,
        fast1h: Boolean(p.fast1h),
        fastStage: Boolean(p.fastStage)
      }
    };
  } catch (_) {
    return { pushEnabled: false, pushTheme: 'lavender', pushOpts: {} };
  }
};
