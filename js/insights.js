// =========================================================================
// 마즌자로 · 스마트 인사이트 & 편의 기능 모듈 (js/insights.js)
// 1. 주사 당일/전날 "투약 준비 카드"
// 2. 어제 식단 복사 & "자주 먹는 내 메뉴" 원탭 추가
// 3. 내 부작용 · 식욕 패턴 한 줄 요약 (자동 분석)
// 4. 목표 달성 마일스톤 배지
// 5. 체중 정체기 자동 감지 & 가이드 연결
// =========================================================================

const MJ_PREP_CHECK_KEY = 'mj_prep_checked_v1';
const MJ_INSIGHT_DISMISS_KEY = 'mj_insights_dismissed_v1';

function getDismissedInsightsMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(MJ_INSIGHT_DISMISS_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch (_) {
    return {};
  }
}

function dismissInsightCard(key, snoozeDays = 0) {
  const map = getDismissedInsightsMap();
  map[key] = snoozeDays > 0 ? (Date.now() + snoozeDays * 86400000) : true;
  try { localStorage.setItem(MJ_INSIGHT_DISMISS_KEY, JSON.stringify(map)); } catch (_) {}
  renderAllInsights();
}

function isInsightDismissed(key) {
  const map = getDismissedInsightsMap();
  const v = map[key];
  if (v === true) return true;
  if (typeof v === 'number' && Date.now() < v) return true;
  return false;
}

function getPrepCheckMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(MJ_PREP_CHECK_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch (_) {
    return {};
  }
}

function togglePrepCheck(dateStr, field, checked) {
  const map = getPrepCheckMap();
  if (!map[dateStr]) map[dateStr] = {};
  map[dateStr][field] = Boolean(checked);
  try { localStorage.setItem(MJ_PREP_CHECK_KEY, JSON.stringify(map)); } catch (_) {}
}

// -------------------------------------------------------------------------
// 1. 주사 당일/전날 "투약 준비 카드"
// -------------------------------------------------------------------------
function renderDashPrepCard() {
  const el = document.getElementById('mj-dash-prep-card');
  if (!el || typeof getSortedInjections !== 'function') return;

  const sortedInj = getSortedInjections();
  if (sortedInj.length === 0) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }

  const nextSched = typeof getNextInjectionSchedule === 'function' ? getNextInjectionSchedule(sortedInj) : null;
  if (!nextSched?.date) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }

  const today = typeof getTodayStr === 'function' ? getTodayStr() : '';
  const dday = Math.round(diffDays(nextSched.date, today));
  // D-1 ~ D-day (or up to 1 day overdue)
  const prepDismissKey = `prep:${nextSched.date}`;
  if (dday > 1 || dday < -1 || isInsightDismissed(prepDismissKey)) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }

  const recSite = typeof getRecommendedSite === 'function' ? getRecommendedSite(sortedInj) : '복부 왼쪽';
  const lastSiteInfo = typeof getLastInjectionSiteInfo === 'function' ? getLastInjectionSiteInfo(sortedInj) : null;
  const dose = Number(state.regimen?.dose || 5);
  let kpHint = '';
  if (state.roadmapSource === 'kwikpen' || state.kwikpen?.activePen) {
    const pd = Number(state.kwikpen?.activePen?.penDose || state.kwikpen?.penDose || 15);
    if (typeof calcKwikpenMetrics === 'function') {
      const m = calcKwikpenMetrics(pd, dose, state.regimen?.interval || 7, state.kwikpen?.includeGoldenDose);
      kpHint = ` · ${pd}mg 퀵펜 ${m.clicksRounded}클릭`;
    }
  }

  const titleTxt = dday === 0 ? '오늘 투약일이에요!' : dday === 1 ? '내일 투약 예정이에요' : '투약 예정일이 하루 지났어요';
  const badgeTxt = dday === 0 ? 'D-DAY' : dday === 1 ? 'D-1' : 'D+1';
  const badgeCls = dday <= 0 ? 'bg-rose-600 text-white' : 'bg-indigo-600 text-white';
  const checkedMap = getPrepCheckMap()[nextSched.date] || {};

  el.classList.remove('hidden');
  el.innerHTML = `
    <div class="rounded-2xl bg-indigo-50/90 border border-indigo-200 p-3.5 shadow-xs space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${badgeCls}">${badgeTxt}</span>
          <span class="text-xs sm:text-sm font-extrabold text-indigo-950 truncate">💉 ${titleTxt}</span>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="switchTab('injections')" class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold whitespace-nowrap transition-colors">투약 기록하기 →</button>
          <button type="button" onclick="dismissInsightCard('${prepDismissKey}')" aria-label="투약 준비 카드 닫기" title="닫기" class="w-7 h-7 rounded-lg hover:bg-indigo-200/60 text-indigo-700/80 font-bold text-xs flex items-center justify-center">✕</button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-indigo-900 font-semibold">
        <span>용량: <strong>${dose}mg${escapeHtml(kpHint)}</strong></span>
        <span>추천 부위: <strong>${escapeHtml(recSite)}</strong>${lastSiteInfo?.site ? ` <span class="text-indigo-700/80">(직전 ${escapeHtml(lastSiteInfo.site)})</span>` : ''}</span>
        ${nextSched.time ? `<span>예정 시각: <strong>${escapeHtml(nextSched.time)}</strong></span>` : ''}
      </div>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 border-t border-indigo-200/70 text-[11px] font-bold text-slate-700">
        <label class="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" ${checkedMap.fridge ? 'checked' : ''} onchange="togglePrepCheck('${nextSched.date}','fridge',this.checked)" class="rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500" />
          <span>냉장고에서 꺼내두기</span>
        </label>
        <label class="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" ${checkedMap.swab ? 'checked' : ''} onchange="togglePrepCheck('${nextSched.date}','swab',this.checked)" class="rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500" />
          <span>알코올 스왑 · 새 바늘 준비</span>
        </label>
        <label class="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" ${checkedMap.water ? 'checked' : ''} onchange="togglePrepCheck('${nextSched.date}','water',this.checked)" class="rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500" />
          <span>충분한 수분·단백질 섭취</span>
        </label>
      </div>
    </div>`;
}

// -------------------------------------------------------------------------
// 2. 어제 식단 복사 & "자주 먹는 내 메뉴" 원탭 추가
// -------------------------------------------------------------------------
function copyYesterdayMeals() {
  const today = typeof getTodayStr === 'function' ? getTodayStr() : '';
  const targetDate = state.inspectDate || today;
  const prevDate = typeof addDays === 'function' ? addDays(targetDate, -1) : '';
  const prevMeals = Array.isArray(state.mealLogs?.[prevDate]) ? state.mealLogs[prevDate] : [];
  if (prevMeals.length === 0) {
    showToast('이전 날짜에 저장된 식단이 없습니다.', 'error');
    return;
  }
  if (!state.mealLogs || typeof state.mealLogs !== 'object') state.mealLogs = {};
  if (!Array.isArray(state.mealLogs[targetDate])) state.mealLogs[targetDate] = [];
  const nowTs = Date.now();
  prevMeals.forEach((m, i) => {
    state.mealLogs[targetDate].push({
      ...JSON.parse(JSON.stringify(m)),
      id: `meal-${nowTs}-${i}`,
      date: targetDate
    });
  });
  saveAll();
  if (typeof renderMealsSection === 'function') renderMealsSection();
  if (typeof renderDashboard === 'function') renderDashboard();
  showToast(`📋 ${formatShortDate(prevDate)} 식단 ${prevMeals.length}건을 그대로 복사했어요!`);
}

function quickAddFrequentMeal(encodedName) {
  const name = decodeURIComponent(encodedName || '');
  if (!name) return;
  const allLogs = state.mealLogs || {};
  let latestMatch = null;
  const dates = Object.keys(allLogs).sort().reverse();
  for (const d of dates) {
    const arr = Array.isArray(allLogs[d]) ? allLogs[d] : [];
    const found = arr.find(m => String(m?.name || '').trim() === name);
    if (found) { latestMatch = found; break; }
  }
  if (!latestMatch) return;
  const targetDate = state.inspectDate || (typeof getTodayStr === 'function' ? getTodayStr() : '');
  if (!Array.isArray(state.mealLogs[targetDate])) state.mealLogs[targetDate] = [];
  state.mealLogs[targetDate].push({
    ...JSON.parse(JSON.stringify(latestMatch)),
    id: `meal-${Date.now()}`,
    date: targetDate
  });
  saveAll();
  if (typeof renderMealsSection === 'function') renderMealsSection();
  if (typeof renderDashboard === 'function') renderDashboard();
  showToast(`🍽️ "${name}" 메뉴를 추가했어요!`);
}

function renderMealQuickCopyBar() {
  const el = document.getElementById('mj-meal-quick-copy-bar');
  if (!el) return;
  const today = typeof getTodayStr === 'function' ? getTodayStr() : '';
  const targetDate = state.inspectDate || today;
  const prevDate = typeof addDays === 'function' ? addDays(targetDate, -1) : '';
  const prevMeals = Array.isArray(state.mealLogs?.[prevDate]) ? state.mealLogs[prevDate] : [];

  const freqMap = new Map();
  Object.values(state.mealLogs || {}).forEach(arr => {
    if (!Array.isArray(arr)) return;
    arr.forEach(m => {
      const nm = String(m?.name || '').trim();
      if (!nm) return;
      const cur = freqMap.get(nm) || { count: 0, kcal: Math.round(Number(m.calories) || 0) };
      cur.count += 1;
      cur.kcal = Math.round(Number(m.calories) || cur.kcal);
      freqMap.set(nm, cur);
    });
  });
  const topMeals = [...freqMap.entries()]
    .filter(([, v]) => v.count >= 2)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 5);

  if (prevMeals.length === 0 && topMeals.length === 0) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }

  el.classList.remove('hidden');
  el.innerHTML = `
    <div class="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 flex flex-wrap items-center gap-1.5 text-[11px]">
      ${prevMeals.length > 0 ? `<button type="button" onclick="copyYesterdayMeals()" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold whitespace-nowrap shrink-0 transition-colors">📋 ${targetDate === today ? '어제' : '전날'} 식단 복사 (${prevMeals.length})</button>` : ''}
      ${topMeals.map(([nm, info]) => `
        <button type="button" onclick="quickAddFrequentMeal('${encodeURIComponent(nm)}')" class="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 border border-slate-200 hover:border-amber-300 text-slate-700 font-bold whitespace-nowrap shrink-0 transition-colors">
          ＋ ${escapeHtml(nm)} <span class="text-slate-400 font-semibold">${info.kcal}kcal</span>
        </button>`).join('')}
    </div>`;
}

function renderProfileAchievements() {
  const countEl = document.getElementById('profile-ach-count');
  const gridEl = document.getElementById('profile-ach-grid');
  if (!gridEl) return;

  const sortedInj = typeof getSortedInjections === 'function' ? getSortedInjections() : [];
  const sortedBody = typeof getSortedBodyLogs === 'function'
    ? getSortedBodyLogs().filter(b => Number(b.weight) > 0)
    : [];
  const startW = sortedBody.length >= 1 ? Number(sortedBody[0].weight) : 0;
  const curW = sortedBody.length >= 1 ? Number(sortedBody[sortedBody.length - 1].weight) : 0;
  const loss = sortedBody.length >= 2 ? Number((startW - curW).toFixed(1)) : 0;
  const lossPct = (startW > 0 && loss > 0) ? (loss / startW) * 100 : 0;
  const goalW = Number(state.goalWeight || 0);
  const goalPct = (goalW > 0 && startW > goalW && loss > 0) ? ((startW - curW) / (startW - goalW)) * 100 : 0;

  const allAchievements = [
    { icon: '💉', title: '첫 투약 시작', desc: '투약 1회 기록', done: sortedInj.length >= 1 },
    { icon: '🏅', title: '첫 4회 완주', desc: '투약 4회 기록', done: sortedInj.length >= 4 },
    { icon: '🎖️', title: '12회 돌파', desc: '투약 12회 기록', done: sortedInj.length >= 12 },
    { icon: '✨', title: '-3kg 달성', desc: '누적 3kg 감량', done: loss >= 3 },
    { icon: '🔥', title: '-5kg 달성', desc: '누적 5kg 감량', done: loss >= 5 },
    { icon: '🏆', title: '-10kg 돌파', desc: '누적 10kg 감량', done: loss >= 10 },
    { icon: '👑', title: '-15kg 돌파', desc: '누적 15kg 감량', done: loss >= 15 },
    { icon: '🎯', title: '체중 -10%', desc: '시작 체중 대비 10% 감량', done: lossPct >= 10 },
    { icon: '🚀', title: '목표 절반 돌파', desc: '목표 체중의 50% 도달', done: goalPct >= 50 },
    { icon: '🎉', title: '목표 체중 달성', desc: '목표 체중 도달 완료', done: goalW > 0 && sortedBody.length >= 1 && curW <= goalW + 0.1 }
  ];

  const doneCnt = allAchievements.filter(a => a.done).length;
  if (countEl) countEl.textContent = `${doneCnt}/${allAchievements.length}`;

  gridEl.innerHTML = allAchievements.map(a => `
    <div class="rounded-xl border px-2.5 py-2 flex items-center gap-2 ${a.done ? 'bg-amber-50 border-amber-200 text-amber-950' : 'bg-white border-slate-200 text-slate-400 opacity-65'}">
      <span class="text-base leading-none ${a.done ? '' : 'grayscale'}">${a.icon}</span>
      <div class="min-w-0 leading-tight">
        <div class="text-[11px] font-extrabold truncate">${escapeHtml(a.title)}</div>
        <div class="text-[9px] font-semibold truncate">${escapeHtml(a.desc)}</div>
      </div>
    </div>`).join('');
}

function toggleProfileAchievements() {
  const box = document.getElementById('mj-profile-achievements-box');
  const icon = document.getElementById('profile-ach-toggle-icon');
  if (!box) return;
  const open = box.classList.contains('hidden');
  box.classList.toggle('hidden', !open);
  if (icon) icon.textContent = open ? '▲' : '▼';
  if (open) renderProfileAchievements();
}

// -------------------------------------------------------------------------
// 3. 부작용·식욕 패턴 / 5. 정체기 감지 (홈 상단 · ✕ 닫기 가능)
// -------------------------------------------------------------------------
function renderDashSmartInsights() {
  const wrap = document.getElementById('mj-dash-smart-insights');
  if (!wrap) return;
  const blocks = [];
  const sortedInj = typeof getSortedInjections === 'function' ? getSortedInjections() : [];
  const sortedBody = typeof getSortedBodyLogs === 'function'
    ? getSortedBodyLogs().filter(b => Number(b.weight) > 0)
    : [];

  // (3) 부작용 · 식욕 패턴 한 줄 요약 (닫기 가능 · 횟수 늘면 재표시)
  const seMap = state.sideEffectLogs || {};
  const seCounts = {};
  const seConcs = [];
  if (typeof calcConcOnDate === 'function' && sortedInj.length > 0) {
    Object.entries(seMap).forEach(([d, arr]) => {
      if (!Array.isArray(arr) || arr.length === 0) return;
      const c = calcConcOnDate(sortedInj, d, true);
      if (c > 0) seConcs.push(c);
      arr.forEach(code => { seCounts[code] = (seCounts[code] || 0) + 1; });
    });
  }
  const topSe = Object.entries(seCounts).sort((a, b) => b[1] - a[1])[0];
  if (topSe && topSe[1] >= 2 && seConcs.length >= 2) {
    const seDismissKey = `se:${topSe[0]}:${topSe[1]}`;
    if (!isInsightDismissed(seDismissKey)) {
      const labelMap = { nausea: '울렁거림', heartburn: '속쓰림', constipation: '변비', fatigue: '피로감', diarrhea: '설사', headache: '두통' };
      const avgConc = (seConcs.reduce((s, v) => s + v, 0) / seConcs.length).toFixed(1);
      const seName = labelMap[topSe[0]] || topSe[0];
      blocks.push(`
        <div class="rounded-2xl bg-violet-50/75 border border-violet-200/80 px-3.5 py-2.5 text-xs text-violet-950 flex items-start justify-between gap-2">
          <div class="min-w-0 flex-1 space-y-1">
            <div>🧠 <strong>내 부작용 패턴:</strong> 가장 잦은 증상은 <strong>${escapeHtml(seName)}(${topSe[1]}회)</strong>이며, 주로 추정 농도 <strong>약 ${avgConc}mg</strong> 전후에 나타났어요.</div>
            <a href="./side-effects.html" class="inline-block text-[11px] font-extrabold text-violet-700 underline whitespace-nowrap">대처법 →</a>
          </div>
          <button type="button" onclick="dismissInsightCard('${seDismissKey}')" aria-label="부작용 패턴 닫기" title="닫기" class="w-6 h-6 rounded-lg hover:bg-violet-200/60 text-violet-700/80 font-bold text-xs flex items-center justify-center shrink-0">✕</button>
        </div>`);
    }
  }

  // (5) 체중 정체기 자동 감지 (닫기 시 7일 숨김)
  if (sortedBody.length >= 3 && !isInsightDismissed('plateau')) {
    const today = typeof getTodayStr === 'function' ? getTodayStr() : '';
    const cutoff14 = typeof addDays === 'function' ? addDays(today, -21) : '';
    const recent = sortedBody.filter(b => b.date >= cutoff14);
    if (recent.length >= 3) {
      const spanDays = typeof diffDays === 'function' ? diffDays(recent[recent.length - 1].date, recent[0].date) : 0;
      const weights = recent.map(b => Number(b.weight));
      const range = Math.max(...weights) - Math.min(...weights);
      const goalW = Number(state.goalWeight || 0);
      const notAtGoal = !(goalW > 0 && weights[weights.length - 1] <= goalW + 0.5);
      if (spanDays >= 12 && range <= 0.5 && notAtGoal) {
        blocks.push(`
          <div class="rounded-2xl bg-amber-50/85 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-950 flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1 space-y-1">
              <div>📉 <strong>정체기 감지:</strong> 최근 ${Math.round(spanDays)}일간 체중 변동이 <strong>${range.toFixed(1)}kg</strong> 이내예요. 수분·단백질·수면·근력 운동을 점검해 보세요.</div>
              <a href="./plateau-guide.html" class="inline-block text-[11px] font-extrabold text-amber-800 underline whitespace-nowrap">정체기 가이드 →</a>
            </div>
            <button type="button" onclick="dismissInsightCard('plateau', 7)" aria-label="정체기 안내 닫기" title="7일간 숨기기" class="w-6 h-6 rounded-lg hover:bg-amber-200/60 text-amber-800/80 font-bold text-xs flex items-center justify-center shrink-0">✕</button>
          </div>`);
      }
    }
  }

  if (blocks.length === 0) {
    wrap.classList.add('hidden');
    wrap.innerHTML = '';
    return;
  }
  wrap.classList.remove('hidden');
  wrap.innerHTML = blocks.join('');
}

function renderAllInsights() {
  try { renderDashPrepCard(); } catch (_) {}
  try { renderDashSmartInsights(); } catch (_) {}
  try { renderMealQuickCopyBar(); } catch (_) {}
  try { renderProfileAchievements(); } catch (_) {}
}

window.renderAllInsights = renderAllInsights;
window.renderDashPrepCard = renderDashPrepCard;
window.renderDashSmartInsights = renderDashSmartInsights;
window.renderMealQuickCopyBar = renderMealQuickCopyBar;
window.renderProfileAchievements = renderProfileAchievements;
window.toggleProfileAchievements = toggleProfileAchievements;
window.dismissInsightCard = dismissInsightCard;
window.copyYesterdayMeals = copyYesterdayMeals;
window.quickAddFrequentMeal = quickAddFrequentMeal;
window.togglePrepCheck = togglePrepCheck;
