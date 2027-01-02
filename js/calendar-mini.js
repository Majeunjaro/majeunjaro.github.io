// ===== 각 탭 하단 통합 월간 달력 (투약 · 체성분 · 식단 · 운동 요약, 기본 열림 + 접힘/펼침 토글 + 날짜 상세 모달) =====

const CAL_MINI_COLLAPSE_KEY = 'mj_mini_cal_collapsed_v1';
let miniCalYear = new Date().getFullYear();
let miniCalMonth = new Date().getMonth(); // 0..11
let miniCalCollapsed = (() => {
  try { return localStorage.getItem(CAL_MINI_COLLAPSE_KEY) === '1'; } catch (_) { return false; }
})();

function toggleUnifiedCalendar() {
  miniCalCollapsed = !miniCalCollapsed;
  try { localStorage.setItem(CAL_MINI_COLLAPSE_KEY, miniCalCollapsed ? '1' : '0'); } catch (_) {}
  renderUnifiedCalendars();
}

function shiftUnifiedCalendarMonth(delta) {
  miniCalMonth += Number(delta) || 0;
  if (miniCalMonth < 0) { miniCalMonth = 11; miniCalYear--; }
  else if (miniCalMonth > 11) { miniCalMonth = 0; miniCalYear++; }
  renderUnifiedCalendars();
}

function resetUnifiedCalendarToday() {
  const now = new Date();
  miniCalYear = now.getFullYear();
  miniCalMonth = now.getMonth();
  renderUnifiedCalendars();
}

function pad2Cal(n) { return String(n).padStart(2, '0'); }

function buildDayActivitySummary(dateStr) {
  const inj = (typeof getSortedInjections === 'function' ? getSortedInjections() : (state.injections || []))
    .filter(i => i.date === dateStr);
  const meals = Array.isArray(state.mealLogs?.[dateStr]) ? state.mealLogs[dateStr] : [];
  const mealKcal = meals.reduce((s, m) => s + (Number(m.calories) || 0), 0);
  const workouts = Array.isArray(state.workoutLogs?.[dateStr]) ? state.workoutLogs[dateStr] : [];
  const workMin = workouts.reduce((s, w) => s + (Number(w.minutes) || 0), 0);
  const workKcal = workouts.reduce((s, w) => s + (Number(w.calories) || 0), 0);
  const body = (state.bodyLogs || []).find(b => b.date === dateStr) || null;
  return { inj, meals, mealKcal, workouts, workMin, workKcal, body };
}

function buildPlannedInjectionMap(year, month) {
  const map = {};
  const sortedInj = typeof getSortedInjections === 'function' ? getSortedInjections() : (state.injections || []);
  const latestInj = sortedInj.length > 0 ? sortedInj[sortedInj.length - 1] : null;
  const lastDateStr = latestInj ? latestInj.date : null;
  const todayStr = typeof getTodayStr === 'function' ? getTodayStr() : '';
  const monthStartStr = `${year}-${pad2Cal(month + 1)}-01`;
  const monthEndDate = new Date(year, month + 1, 0);
  const monthEndStr = `${year}-${pad2Cal(month + 1)}-${pad2Cal(monthEndDate.getDate())}`;

  const pushPlan = (dStr, info) => {
    if (!dStr || dStr < monthStartStr || dStr > monthEndStr) return;
    if (lastDateStr && dStr <= lastDateStr) return;
    if (!lastDateStr && todayStr && dStr < todayStr) return;
    if (!map[dStr]) map[dStr] = [];
    map[dStr].push(info);
  };

  const rmSrc = state.roadmapSource || 'prefilled';
  const activeRm = rmSrc === 'kwikpen' && typeof computeKwikpenRoadmap === 'function'
    ? computeKwikpenRoadmap(sortedInj)
    : rmSrc === 'both' && typeof computeCombinedRoadmap === 'function'
      ? computeCombinedRoadmap(sortedInj)
      : (typeof computePenRoadmap === 'function' ? computePenRoadmap(sortedInj) : null);
  if (activeRm?.schedule?.length) {
    const source = (rmSrc === 'kwikpen' || rmSrc === 'both')
      ? rmSrc
      : (state.roadmapPreset === 'ai_custom' ? 'ai' : 'roadmap');

    // 사용자가 특정 로드맵 단계(예: 2단계 7일 주기)를 적용했다면 해당 단계부터 예정일 계산
    let scheduleToUse = activeRm.schedule;
    const rawActiveStage = state.activeRoadmapStage;
    const parsedStageNum = typeof rawActiveStage === 'number'
      ? rawActiveStage
      : (typeof rawActiveStage === 'string' && /^kp:\d+$/.test(rawActiveStage)
        ? Number(rawActiveStage.slice(3))
        : Number(rawActiveStage) || 0);
    if (parsedStageNum > 1 && Array.isArray(activeRm.stages) && activeRm.stages.length >= parsedStageNum) {
      const startStages = activeRm.stages.slice(parsedStageNum - 1);
      const firstRef = activeRm.schedule[0];
      let cursorTs = firstRef?.ts || (lastDateStr
        ? new Date(`${lastDateStr}T12:00:00`).getTime() + Number(state.regimen?.interval || startStages[0].interval || 7) * 86400000
        : new Date(`${todayStr}T12:00:00`).getTime());
      const rebuilt = [];
      let shotIdx = 0;
      startStages.forEach((st, idx) => {
        const cnt = Math.max(1, Number(st.count || st.shots || 1));
        const iv = Math.max(1, Number(st.interval || state.regimen?.interval || 7));
        for (let i = 0; i < cnt; i++) {
          if (shotIdx > 0) cursorTs += iv * 86400000;
          shotIdx++;
          rebuilt.push({
            stage: parsedStageNum + idx,
            stageTitle: st.title || '',
            index: shotIdx,
            ts: cursorTs,
            interval: iv,
            dose: st.dose,
            penDose: st.penDose || null,
            clicks: st.clicks || null
          });
        }
      });
      if (rebuilt.length > 0) scheduleToUse = rebuilt;
    }

    scheduleToUse.forEach(item => {
      const dt = new Date(item.ts);
      const dStr = typeof formatDateStr === 'function'
        ? formatDateStr(dt)
        : `${dt.getFullYear()}-${pad2Cal(dt.getMonth() + 1)}-${pad2Cal(dt.getDate())}`;
      pushPlan(dStr, {
        dose: item.dose,
        interval: item.interval,
        index: item.index,
        total: scheduleToUse.length,
        stageTitle: item.stageTitle || '',
        clicks: item.clicks || null,
        penDose: item.penDose || null,
        source,
      });
    });
    return map;
  }

  const interval = Math.max(1, Number(state.regimen?.interval || 5));
  const dose = state.regimen?.dose ?? 2.5;
  const baseStr = lastDateStr || todayStr;
  if (!baseStr) return map;
  const [by, bm, bd] = baseStr.split('-').map(Number);
  let cursorTs = new Date(by, bm - 1, bd, 12, 0, 0).getTime();
  if (lastDateStr) cursorTs += interval * 86400000;
  const limitTs = new Date(year, month + 1, 0, 23, 59, 59).getTime();
  let guard = 0;
  while (cursorTs <= limitTs && guard < 120) {
    const dt = new Date(cursorTs);
    const dStr = `${dt.getFullYear()}-${pad2Cal(dt.getMonth() + 1)}-${pad2Cal(dt.getDate())}`;
    pushPlan(dStr, { dose, interval, source: 'regimen' });
    cursorTs += interval * 86400000;
    guard++;
  }
  return map;
}

function buildUnifiedCalendarHtml() {
  const firstDay = new Date(miniCalYear, miniCalMonth, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(miniCalYear, miniCalMonth + 1, 0).getDate();
  const todayStr = typeof getTodayStr === 'function' ? getTodayStr() : '';
  const plannedMap = buildPlannedInjectionMap(miniCalYear, miniCalMonth);
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];

  const headerHtml = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <h3 class="text-sm font-extrabold text-slate-900">📅 통합 달력</h3>
        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">투약 · 체성분 · 식단 · 운동</span>
      </div>
      <div class="flex items-center gap-1.5">
        ${!miniCalCollapsed ? `
          <button type="button" onclick="shiftUnifiedCalendarMonth(-1)" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">◀</button>
          <button type="button" onclick="resetUnifiedCalendarToday()" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-extrabold text-slate-900 whitespace-nowrap">${miniCalYear}.${pad2Cal(miniCalMonth + 1)}</button>
          <button type="button" onclick="shiftUnifiedCalendarMonth(1)" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700">▶</button>
        ` : ''}
        <button type="button" onclick="toggleUnifiedCalendar()" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 whitespace-nowrap">
          ${miniCalCollapsed ? '펼치기 ▾' : '접기 ▴'}
        </button>
      </div>
    </div>`;

  if (miniCalCollapsed) {
    return `<div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">${headerHtml}</div>`;
  }

  let cells = '';
  for (let i = 0; i < firstDay; i++) {
    cells += '<div class="min-h-[86px] sm:min-h-[112px] lg:min-h-[144px] rounded-lg bg-slate-50/40"></div>';
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dStr = `${miniCalYear}-${pad2Cal(miniCalMonth + 1)}-${pad2Cal(d)}`;
    const sum = buildDayActivitySummary(dStr);
    const isToday = dStr === todayStr;
    const dow = (firstDay + d - 1) % 7;
    const numColor = dow === 0 ? 'text-rose-600' : dow === 6 ? 'text-sky-600' : 'text-slate-700';

    const emptySlot = '<div aria-hidden="true" class="invisible select-none text-[8.5px] sm:text-xs lg:text-[13px] leading-tight px-0.5 sm:px-2 py-[1px] sm:py-1">-</div>';
    const plannedList = plannedMap[dStr] || [];
    const plannedTitle = plannedList.map(p => `${p.dose}mg (${p.interval}일 주기${p.index ? ` · ${p.index}/${p.total}회` : ''})`).join(' / ');
    const badges = [
      sum.inj.length > 0
        ? `<div class="text-center text-[8.5px] sm:text-xs lg:text-[13px] leading-tight font-extrabold px-0.5 sm:px-2 py-[1px] sm:py-1 rounded bg-sky-100 text-sky-800 tracking-tighter tabular-nums whitespace-nowrap">${sum.inj.map(x => x.dose).join(',')}mg</div>`
        : plannedList.length > 0
          ? `<div title="투약 예정: ${escapeHtml(plannedTitle)}" class="text-center text-[8px] sm:text-xs lg:text-[13px] leading-tight font-extrabold px-0.5 sm:px-1.5 py-[1px] sm:py-0.5 rounded border border-dashed border-sky-400 bg-sky-50/70 text-sky-700 tracking-tighter whitespace-nowrap">투약예정</div>`
          : emptySlot,
      (sum.body && sum.body.weight != null && sum.body.weight !== '')
        ? `<div class="text-center text-[8px] sm:text-xs lg:text-[13px] leading-tight font-bold px-0.5 sm:px-2 py-[1px] sm:py-1 rounded bg-rose-100 text-rose-800 tracking-tighter tabular-nums whitespace-nowrap">${sum.body.weight}kg</div>`
        : emptySlot,
      sum.meals.length > 0
        ? `<div class="text-center text-[8.5px] sm:text-xs lg:text-[13px] leading-tight font-bold px-0.5 sm:px-2 py-[1px] sm:py-1 rounded bg-amber-100 text-amber-800 tracking-tighter tabular-nums whitespace-nowrap">+${sum.mealKcal}<span class="hidden sm:inline">kcal</span></div>`
        : emptySlot,
      sum.workouts.length > 0
        ? (() => {
            const wKcal = Math.round(sum.workKcal || 0);
            const wLabel = wKcal > 0 ? `-${wKcal}<span class="hidden sm:inline">kcal</span>` : `${sum.workMin}분`;
            return `<div class="text-center text-[8.5px] sm:text-xs lg:text-[13px] leading-tight font-bold px-0.5 sm:px-2 py-[1px] sm:py-1 rounded mj-cal-work-pill bg-emerald-100 text-emerald-800 tracking-tighter tabular-nums whitespace-nowrap">${wLabel}</div>`;
          })()
        : emptySlot,
    ];

    cells += `
      <button type="button" onclick="openUnifiedCalendarDayModal('${dStr}')"
        class="min-h-[86px] sm:min-h-[112px] lg:min-h-[144px] px-0.5 py-1 sm:p-2 rounded-lg border text-left flex flex-col gap-0.5 lg:gap-1.5 transition-colors hover:border-indigo-300 hover:bg-indigo-50/40 ${isToday ? 'border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-400' : 'border-slate-200/80 bg-white'}">
        <span class="text-[10px] sm:text-xs lg:text-sm font-extrabold leading-none ${isToday ? 'text-indigo-700' : numColor}">${d}</span>
        ${badges.join('')}
      </button>`;
  }

  return `
    <div class="bg-white rounded-2xl border border-slate-200 p-2.5 sm:p-5 shadow-sm space-y-2.5 sm:space-y-3">
      ${headerHtml}
      <div class="grid grid-cols-7 gap-0.5 sm:gap-1.5 text-center text-[10px] sm:text-xs lg:text-sm font-bold">
        ${weekdays.map((w, i) => `<div class="${i === 0 ? 'text-rose-500' : i === 6 ? 'text-sky-500' : 'text-slate-500'}">${w}</div>`).join('')}
      </div>
      <div class="grid grid-cols-7 gap-0.5 sm:gap-1.5">
        ${cells}
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-xs text-slate-500 font-semibold pt-1 px-1">
        <div class="flex flex-wrap items-center gap-2">
          <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-sky-500"></span>투약(mg)</span>
          <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm border border-dashed border-sky-500 bg-sky-50"></span>투약예정</span>
          <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-rose-500"></span>체성분(kg)</span>
          <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-amber-500"></span>섭취(+kcal)</span>
          <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>소모(-kcal)</span>
        </div>
        <span>날짜를 눌러 상세 기록을 확인하세요</span>
      </div>
    </div>`;
}

function renderUnifiedCalendars() {
  const html = buildUnifiedCalendarHtml();
  document.querySelectorAll('.mj-unified-calendar-slot').forEach(el => {
    el.innerHTML = html;
  });
}

function openUnifiedCalendarDayModal(dateStr) {
  const modal = document.getElementById('mj-cal-day-modal');
  const titleEl = document.getElementById('mj-cal-day-title');
  const bodyEl = document.getElementById('mj-cal-day-body');
  if (!modal || !bodyEl) return;

  const s = buildDayActivitySummary(dateStr);
  if (titleEl) titleEl.textContent = `📅 ${dateStr} 기록 요약`;

  const [my, mm] = dateStr.split('-').map(Number);
  const plannedForDay = buildPlannedInjectionMap(my, mm - 1)[dateStr] || [];
  const injHtml = s.inj.length > 0
    ? s.inj.map(i => `<div class="text-xs font-bold text-indigo-800">• ${i.dose}mg 투약${i.site ? ` (${escapeHtml(i.site)})` : ''}${i.memo ? ` — ${escapeHtml(i.memo)}` : ''}</div>`).join('')
    : plannedForDay.length > 0
      ? plannedForDay.map(p => {
          const badge = p.source === 'ai' ? 'AI 추천' : p.source === 'kwikpen' ? '퀵펜 로드맵' : p.source === 'both' ? '통합 로드맵' : p.source === 'roadmap' ? '로드맵' : '기본 주기';
          const countStr = p.index ? ` · ${p.index}/${p.total}회` : '';
          const stageStr = p.stageTitle ? `<div class="text-[11px] text-slate-500 pl-3">${escapeHtml(p.stageTitle)}</div>` : '';
          const clickTxt = p.clicks ? ` · ${p.penDose || ''}mg 퀵펜 ${p.clicks}클릭` : '';
          return `<div class="text-xs font-bold text-sky-700">• 투약 예정 · ${p.dose}mg${clickTxt} (${p.interval}일 주기${countStr}) <span class="ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-sky-700">${badge}</span></div>${stageStr}`;
        }).join('')
      : '<div class="text-xs text-slate-400">기록 없음</div>';

  const mealHtml = s.meals.length > 0
    ? `<div class="text-xs font-extrabold text-amber-800 mb-1">총 ${s.mealKcal.toLocaleString()} kcal (${s.meals.length}건)</div>` +
      s.meals.map(m => `<div class="text-xs text-slate-700">• ${escapeHtml(m.name || '식사')} (${m.calories || 0}kcal)</div>`).join('')
    : '<div class="text-xs text-slate-400">기록 없음</div>';

  const workHtml = s.workouts.length > 0
    ? `<div class="text-xs font-extrabold text-emerald-800 mb-1">총 ${s.workMin}분 · ${s.workKcal.toLocaleString()} kcal</div>` +
      s.workouts.map(w => `<div class="text-xs text-slate-700">• ${escapeHtml(w.name || '운동')} (${w.minutes || 0}분 / ${w.calories || 0}kcal)</div>`).join('')
    : '<div class="text-xs text-slate-400">기록 없음</div>';

  const bodyHtml = s.body
    ? `<div class="text-xs font-bold text-slate-800">체중 ${s.body.weight}kg${s.body.muscle ? ` · 골격근 ${s.body.muscle}kg` : ''}${s.body.bodyFat ? ` · 체지방 ${s.body.bodyFat}%` : ''}</div>`
    : '<div class="text-xs text-slate-400">기록 없음</div>';

  bodyEl.innerHTML = `
    <div class="rounded-xl bg-indigo-50/70 border border-indigo-200/70 p-3 space-y-1">
      <div class="flex items-center justify-between"><span class="text-[11px] font-extrabold text-indigo-700">💉 투약</span><button type="button" onclick="closeUnifiedCalendarDayModal(); switchTab('injections');" class="text-[10px] font-bold text-indigo-600 underline">이동 →</button></div>
      ${injHtml}
    </div>
    <div class="rounded-xl bg-amber-50/70 border border-amber-200/70 p-3 space-y-1">
      <div class="flex items-center justify-between"><span class="text-[11px] font-extrabold text-amber-700">🍽️ 식단</span><button type="button" onclick="closeUnifiedCalendarDayModal(); switchTab('meals'); if (typeof switchMealsSubtab === 'function') switchMealsSubtab('meals');" class="text-[10px] font-bold text-amber-700 underline">이동 →</button></div>
      ${mealHtml}
    </div>
    <div class="rounded-xl bg-emerald-50/70 border border-emerald-200/70 p-3 space-y-1">
      <div class="flex items-center justify-between"><span class="text-[11px] font-extrabold text-emerald-700">🏃 운동</span><button type="button" onclick="closeUnifiedCalendarDayModal(); if (typeof openWorkoutsTabDirect === 'function') openWorkoutsTabDirect();" class="text-[10px] font-bold text-emerald-700 underline">이동 →</button></div>
      ${workHtml}
    </div>
    <div class="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
      <div class="flex items-center justify-between"><span class="text-[11px] font-extrabold text-slate-700">📊 체성분</span><button type="button" onclick="closeUnifiedCalendarDayModal(); switchTab('body');" class="text-[10px] font-bold text-slate-600 underline">이동 →</button></div>
      ${bodyHtml}
    </div>`;

  modal.classList.remove('hidden');
}

function closeUnifiedCalendarDayModal() {
  document.getElementById('mj-cal-day-modal')?.classList.add('hidden');
}
