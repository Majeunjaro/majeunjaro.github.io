// =========================================================================
// 마즌자로 · 스마트 인사이트 & 편의 기능 모듈 (js/insights.js)
// 1. 주사 당일/전날 "투약 준비 카드"
// 2. 어제 식단 복사 & "자주 먹는 내 메뉴" 원탭 추가
// 3. 내 부작용 · 식욕 패턴 한 줄 요약 (자동 분석)
// 4. 목표 달성 마일스톤 배지
// 5. 체중 정체기 자동 감지 & 가이드 연결
// =========================================================================

const MJ_PREP_CHECK_KEY = 'mj_prep_checked_v1';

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
  if (dday > 1 || dday < -1) {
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
        <button type="button" onclick="switchTab('injections')" class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold whitespace-nowrap shrink-0 transition-colors">투약 기록하기 →</button>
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

// -------------------------------------------------------------------------
// 3. 부작용·식욕 패턴 / 4. 마일스톤 배지 / 5. 정체기 감지
// -------------------------------------------------------------------------
function renderDashSmartInsights() {
  const wrap = document.getElementById('mj-dash-smart-insights');
  if (!wrap) return;
  const blocks = [];
  const sortedInj = typeof getSortedInjections === 'function' ? getSortedInjections() : [];
  const sortedBody = typeof getSortedBodyLogs === 'function'
    ? getSortedBodyLogs().filter(b => Number(b.weight) > 0)
    : [];

  // (4) 목표 달성 마일스톤 배지
  const badges = [];
  if (sortedInj.length >= 4) badges.push({ icon: '🏅', label: '첫 4회 완주' });
  if (sortedInj.length >= 12) badges.push({ icon: '🎖️', label: '12회 돌파' });
  if (sortedBody.length >= 2) {
    const startW = Number(sortedBody[0].weight);
    const curW = Number(sortedBody[sortedBody.length - 1].weight);
    const loss = Number((startW - curW).toFixed(1));
    const lossPct = startW > 0 ? (loss / startW) * 100 : 0;
    if (loss >= 15) badges.push({ icon: '👑', label: '-15kg 돌파' });
    else if (loss >= 10) badges.push({ icon: '🏆', label: '-10kg 돌파' });
    else if (loss >= 5) badges.push({ icon: '🔥', label: '-5kg 달성' });
    else if (loss >= 3) badges.push({ icon: '✨', label: '-3kg 달성' });
    if (lossPct >= 10) badges.push({ icon: '🎯', label: `체중 -${Math.floor(lossPct)}%` });
    const goalW = Number(state.goalWeight || 0);
    if (goalW > 0 && startW > goalW) {
      if (curW <= goalW + 0.1) badges.push({ icon: '🎉', label: '목표 체중 달성!' });
      else if ((startW - curW) / (startW - goalW) >= 0.5) badges.push({ icon: '🚀', label: '목표 절반 돌파' });
    }
  }
  if (badges.length > 0) {
    blocks.push(`
      <div class="rounded-2xl bg-white border border-slate-200/80 px-3.5 py-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
        <span class="font-extrabold text-slate-500 mr-1 whitespace-nowrap">내 기록 배지</span>
        ${badges.map(b => `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-extrabold whitespace-nowrap">${b.icon} ${escapeHtml(b.label)}</span>`).join('')}
      </div>`);
  }

  // (3) 부작용 · 식욕 패턴 한 줄 요약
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
    const labelMap = { nausea: '울렁거림', heartburn: '속쓰림', constipation: '변비', fatigue: '피로감', diarrhea: '설사', headache: '두통' };
    const avgConc = (seConcs.reduce((s, v) => s + v, 0) / seConcs.length).toFixed(1);
    const seName = labelMap[topSe[0]] || topSe[0];
    blocks.push(`
      <div class="rounded-2xl bg-violet-50/75 border border-violet-200/80 px-3.5 py-2.5 text-xs text-violet-950 flex flex-wrap items-center justify-between gap-2">
        <span>🧠 <strong>내 부작용 패턴:</strong> 가장 잦은 증상은 <strong>${escapeHtml(seName)}(${topSe[1]}회)</strong>이며, 주로 추정 농도 <strong>약 ${avgConc}mg</strong> 전후에 나타났어요.</span>
        <a href="./side-effects.html" class="text-[11px] font-extrabold text-violet-700 underline whitespace-nowrap shrink-0">대처법 →</a>
      </div>`);
  }

  // (5) 체중 정체기 자동 감지 (최근 14~28일 변동 ≤ 0.5kg)
  if (sortedBody.length >= 3) {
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
          <div class="rounded-2xl bg-amber-50/85 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <span>📉 <strong>정체기 감지:</strong> 최근 ${Math.round(spanDays)}일간 체중 변동이 <strong>${range.toFixed(1)}kg</strong> 이내예요. 수분·단백질·수면·근력 운동을 점검해 보세요.</span>
            <a href="./plateau-guide.html" class="text-[11px] font-extrabold text-amber-800 underline whitespace-nowrap shrink-0">정체기 가이드 →</a>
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
}

window.renderAllInsights = renderAllInsights;
window.renderDashPrepCard = renderDashPrepCard;
window.renderDashSmartInsights = renderDashSmartInsights;
window.renderMealQuickCopyBar = renderMealQuickCopyBar;
window.copyYesterdayMeals = copyYesterdayMeals;
window.quickAddFrequentMeal = quickAddFrequentMeal;
window.togglePrepCheck = togglePrepCheck;
