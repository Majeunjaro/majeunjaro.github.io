// =========================================================================
// 마즌자로 · 체내 농도 시뮬레이터 모듈 (js/simulator.js)
// 플랜 A(직접 설정 / 내 재고 로드맵) · 플랜 B(단일 주기 / 단계별 증량) · 차트 확대/이동 · 회차별 타임라인
// =========================================================================

const AI_SIM_PRESETS = [
  { label: '🌱 2.5mg 적응 (7일)', dose: 2.5, interval: 7 },
  { label: '⚖️ 5mg 유지 (7일)', dose: 5, interval: 7 },
  { label: '🔥 7.5mg 효과 (5mg/5일)', dose: 5, interval: 5 },
  { label: '⚡ 10mg 평탄화 (5mg/3.5일)', dose: 5, interval: 3.5 },
  { label: '🚀 10mg 정석 (7일)', dose: 10, interval: 7 },
  { label: '🛡️ 테이퍼링 (5mg/10일)', dose: 5, interval: 10 }
];

function getAiRecommendedPlan() {
  const sortedInj = getSortedInjections();
  const byDose = state.penStock?.byDose || {};
  const ownedDoses = DOSES.filter(d => Number(byDose[String(d)] || 0) > 0);
  if (sortedInj.length === 0) {
    const startDose = ownedDoses.length > 0 ? ownedDoses[0] : 2.5;
    return {
      dose: startDose,
      interval: 7,
      title: `${startDose}mg · 7일 주기 (표준 시작)`,
      reason: `첫 투약 기준입니다. 최소 4주간 ${startDose}mg 주 1회로 적응한 뒤 다음 단계로 올리는 것이 안전합니다.`
    };
  }
  const lastInj = sortedInj[sortedInj.length - 1];
  const activeDose = Number(lastInj.dose);
  const curIv = Number(state.regimen.interval || 5);
  return {
    dose: activeDose,
    interval: curIv,
    title: `${activeDose}mg · ${curIv}일 주기 유지`,
    reason: `최근 투약(${activeDose}mg)과 현재 설정 주기를 반영한 안정적 유지 플랜입니다. 아래 프리셋으로 다른 주기와 비교해 보세요.`
  };
}

// =========================================================================
// 시뮬레이터 상태 제어 핸들러
// =========================================================================
function applySimPreset(dose, interval) {
  state.sim.doseA = dose;
  state.sim.intervalA = interval;
  renderSimulator();
  showToast(`플랜 A에 ${dose}mg / ${interval}일 주기가 적용되었습니다.`);
}

function applyAiRecommendation() {
  const rec = getAiRecommendedPlan();
  applySimPreset(rec.dose, rec.interval);
}

function zoomSimChart(dir) {
  if (dir > 0) {
    state.simZoomLevel = Math.min(8, Number((state.simZoomLevel * 1.5).toFixed(2)));
  } else {
    const next = state.simZoomLevel / 1.5;
    state.simZoomLevel = next <= 1.05 ? 1 : Number(next.toFixed(2));
    if (state.simZoomLevel === 1) state.simZoomPan = 0;
  }
  renderSimulator(true);
}

function panSimChart(dir) {
  if (state.simZoomLevel <= 1) return;
  state.simZoomPan = Math.max(0, Math.min(1, state.simZoomPan + dir * (0.22 / Math.sqrt(state.simZoomLevel))));
  renderSimulator(true);
}

function resetSimChartZoom() {
  state.simZoomLevel = 1;
  state.simZoomPan = 0;
  renderSimulator(true);
}

function setSimADose(d) { state.sim.doseA = d; renderSimulator(); }
function setSimAInterval(iv) { state.sim.intervalA = iv; renderSimulator(); }
function setSimBDose(d) { state.sim.doseB = d; renderSimulator(); }
function setSimBInterval(iv) { state.sim.intervalB = iv; renderSimulator(); }
function toggleSimCompare(v) { state.sim.compare = v; renderSimulator(); }

function setPlanAMode(mode) {
  state.planAMode = mode;
  state.simZoomLevel = 1;
  state.simZoomPan = 0;
  renderSimulator();
}

function setPlanBMode(mode) {
  state.planBMode = mode;
  state.simZoomLevel = 1;
  state.simZoomPan = 0;
  renderSimulator();
}

function applyPlanBPreset(presetKey) {
  const presets = {
    std_full: [
      { dose: 2.5, interval: 7, count: 4 },
      { dose: 5, interval: 7, count: 4 },
      { dose: 7.5, interval: 7, count: 4 },
      { dose: 10, interval: 7, count: 4 },
      { dose: 12.5, interval: 7, count: 4 },
      { dose: 15, interval: 7, count: 4 }
    ],
    std_mid: [
      { dose: 5, interval: 7, count: 4 },
      { dose: 7.5, interval: 7, count: 4 },
      { dose: 10, interval: 7, count: 8 }
    ],
    std_high: [
      { dose: 7.5, interval: 7, count: 4 },
      { dose: 10, interval: 7, count: 4 },
      { dose: 12.5, interval: 7, count: 4 },
      { dose: 15, interval: 7, count: 4 }
    ],
    split_24: [
      { dose: 5, interval: 5, count: 8 },
      { dose: 5, interval: 3.5, count: 16 }
    ]
  };
  if (presets[presetKey]) {
    state.simBStages = presets[presetKey].map(x => ({ ...x }));
    state.planBMode = 'step';
    renderSimulator();
  }
}

function addPlanBStage() {
  const last = state.simBStages[state.simBStages.length - 1] || { dose: 5, interval: 7, count: 4 };
  const idx = DOSES.indexOf(Number(last.dose));
  const nextDose = idx >= 0 && idx < DOSES.length - 1 ? DOSES[idx + 1] : Number(last.dose);
  state.simBStages.push({ dose: nextDose, interval: last.interval, count: 4 });
  renderSimulator();
}

function updatePlanBStage(index, field, value) {
  const st = state.simBStages[index];
  if (!st) return;
  if (field === 'count') {
    const n = parseInt(value, 10);
    st.count = (!isNaN(n) && n >= 1) ? Math.min(52, n) : 1;
  } else {
    st[field] = Number(value);
  }
  renderSimulator();
}

function removePlanBStage(index) {
  if (state.simBStages.length <= 1) {
    showToast('최소 1개 단계는 남겨두어야 합니다.', 'error');
    return;
  }
  state.simBStages.splice(index, 1);
  renderSimulator();
}

function getPlanBStepSummary() {
  const stages = state.simBStages || [];
  return {
    totalShots: stages.reduce((s, st) => s + Number(st.count || 0), 0),
    totalDays: Math.round(stages.reduce((s, st) => s + Number(st.interval || 7) * Number(st.count || 0), 0))
  };
}

function applySimToRegimen() {
  state.regimen = { dose: state.sim.doseA, interval: state.sim.intervalA };
  const injDoseEl = document.getElementById('inj-dose');
  if (injDoseEl) injDoseEl.value = String(state.sim.doseA);
  saveAll();
  renderHeader();
  showToast(`내 기본 주기가 ${state.sim.doseA}mg / ${state.sim.intervalA}일 주기로 변경되었습니다.`);
}

// =========================================================================
// 회차별 예상 농도 타임라인 테이블 렌더링
// =========================================================================
function renderSimScheduleTable(rows, subText) {
  const tbody = document.getElementById('sim-schedule-tbody');
  if (!tbody) return;
  const subEl = document.getElementById('sim-schedule-sub');
  const badgeEl = document.getElementById('sim-schedule-badge');
  if (subEl && subText) subEl.textContent = subText;
  if (badgeEl) badgeEl.textContent = `총 ${rows.length}회`;

  if (!rows || rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="px-3 py-6 text-center text-slate-400">표시할 투약 스케줄이 없습니다.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(r => `
    <tr class="hover:bg-slate-50">
      <td class="px-3 py-2 font-extrabold text-indigo-700">${r.round}회</td>
      <td class="px-3 py-2 font-semibold text-slate-800 whitespace-nowrap">${escapeHtml(r.when)}</td>
      <td class="px-3 py-2 font-bold text-slate-900">${r.dose} mg</td>
      <td class="px-3 py-2 text-slate-600">${r.pre.toFixed(2)} mg</td>
      <td class="px-3 py-2 font-extrabold text-indigo-700">${r.post.toFixed(2)} mg</td>
      <td class="px-3 py-2 text-[11px] text-slate-500">${escapeHtml(r.note)}</td>
    </tr>`).join('');
}

// =========================================================================
// 시뮬레이터 메인 렌더링
// =========================================================================
function renderSimulator(disableAnim = false) {
  const s = state.sim;
  const isRoadmapA = state.planAMode === 'roadmap';
  const isStepB = state.planBMode === 'step';

  // 플랜 A / B 모드 버튼 상태
  document.querySelectorAll('.plan-a-mode-btn').forEach(btn => {
    const act = btn.dataset.planAMode === state.planAMode;
    btn.className = `plan-a-mode-btn px-2.5 py-1 rounded-md text-xs font-bold transition-all ${
      act ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
    }`;
  });
  document.getElementById('plan-a-custom-body')?.classList.toggle('hidden', isRoadmapA);
  document.getElementById('plan-a-roadmap-body')?.classList.toggle('hidden', !isRoadmapA);

  document.querySelectorAll('.plan-b-mode-btn').forEach(btn => {
    const act = btn.dataset.planBMode === state.planBMode;
    btn.className = `plan-b-mode-btn px-2 py-1 rounded-md text-[11px] font-bold transition-all ${
      act ? 'bg-white text-amber-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
    }`;
  });
  document.getElementById('plan-b-single-body')?.classList.toggle('hidden', isStepB);
  document.getElementById('plan-b-step-body')?.classList.toggle('hidden', !isStepB);

  document.getElementById('sim-b-iv-label').textContent = `${s.intervalB}일마다`;
  document.getElementById('sim-b-slider').value = s.intervalB;
  document.getElementById('sim-compare-toggle').checked = s.compare;
  document.getElementById('sim-b-body').className = s.compare ? 'space-y-4' : 'space-y-4 opacity-40 pointer-events-none';
  document.getElementById('sim-b-roadmap-note')?.classList.toggle('hidden', !isRoadmapA);

  // 플랜 B 패널 렌더링
  if (!isStepB) {
    document.getElementById('sim-b-doses').innerHTML = DOSES.map(d => `
      <button type="button" onclick="setSimBDose(${d})" class="py-1.5 rounded-lg text-xs font-bold border ${
        s.doseB === d ? 'bg-amber-500 text-white border-amber-500' : 'bg-slate-50 text-slate-700 border-slate-200'
      }">${d}mg</button>`).join('');
    document.getElementById('sim-b-ivs').innerHTML = INTERVAL_OPTIONS.map(iv => `
      <button type="button" onclick="setSimBInterval(${iv})" class="px-2 py-1 rounded text-[11px] font-bold ${
        s.intervalB === iv ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-600'
      }">${iv}일</button>`).join('');
    const mB = getSteadyMetrics(s.doseB, s.intervalB);
    document.getElementById('sim-b-metrics').innerHTML = `
      <div class="bg-amber-50/70 rounded-xl p-2"><span class="text-[10px] text-slate-500 block">주간 환산</span><span class="text-sm font-extrabold text-amber-700">${mB.weeklyEq}mg</span></div>
      <div class="bg-amber-50/70 rounded-xl p-2"><span class="text-[10px] text-slate-500 block">안정기 최고</span><span class="text-sm font-extrabold text-amber-700">${mB.peak}mg</span></div>
      <div class="bg-amber-50/70 rounded-xl p-2"><span class="text-[10px] text-slate-500 block">안정기 최저</span><span class="text-sm font-extrabold text-amber-700">${mB.trough}mg</span></div>`;
  } else {
    const bStepSum = getPlanBStepSummary();
    document.getElementById('sim-b-step-summary').textContent = `총 ${bStepSum.totalShots}회 · ${bStepSum.totalDays}일`;
    document.getElementById('sim-b-stages-list').innerHTML = state.simBStages.map((st, idx) => `
      <div class="flex items-center gap-1.5 bg-amber-50/60 border border-amber-200/70 rounded-xl p-2 text-xs">
        <span class="w-5 h-5 rounded-md bg-amber-500 text-white font-extrabold text-[10px] flex items-center justify-center shrink-0">${idx + 1}</span>
        <select onchange="updatePlanBStage(${idx}, 'dose', this.value)" class="px-1.5 py-1 rounded-lg border border-slate-300 bg-white font-bold text-slate-800 text-xs">
          ${DOSES.map(d => `<option value="${d}" ${Number(st.dose) === d ? 'selected' : ''}>${d}mg</option>`).join('')}
        </select>
        <select onchange="updatePlanBStage(${idx}, 'interval', this.value)" class="px-1.5 py-1 rounded-lg border border-slate-300 bg-white font-bold text-slate-700 text-xs">
          ${INTERVAL_OPTIONS.map(iv => `<option value="${iv}" ${Number(st.interval) === iv ? 'selected' : ''}>${iv}일</option>`).join('')}
        </select>
        <div class="flex items-center gap-1 ml-auto">
          <input type="number" min="1" max="52" value="${st.count}" onchange="updatePlanBStage(${idx}, 'count', this.value)" class="w-11 px-1.5 py-1 rounded-lg border border-slate-300 bg-white text-center font-extrabold text-slate-900 text-xs" />
          <span class="text-[11px] font-bold text-slate-500">회</span>
          <button type="button" onclick="removePlanBStage(${idx})" class="ml-0.5 px-1.5 py-1 rounded-lg text-slate-400 hover:text-rose-600 font-bold">✕</button>
        </div>
      </div>`).join('');
  }

  const planBLabel = isStepB
    ? `플랜 B: 단계별 증량 (${state.simBStages.map(x => `${x.dose}mg`).join('→')})`
    : `플랜 B: 비교 (${s.doseB}mg / ${s.intervalB}일)`;

  // =========================================================================
  // [모드 1] 플랜 A = 내 재고 로드맵 시뮬레이션
  // =========================================================================
  if (isRoadmapA) {
    document.querySelectorAll('#tab-simulator .roadmap-preset-btn').forEach(btn => {
      const act = btn.dataset.rm === state.roadmapPreset;
      btn.className = `roadmap-preset-btn px-2 py-1 rounded-lg text-[11px] font-bold border transition-all ${
        act ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
      }`;
    });

    const sortedInj = getSortedInjections();
    const rmSrc = state.roadmapSource || 'prefilled';
    const rm = rmSrc === 'both' && typeof computeCombinedRoadmap === 'function'
      ? computeCombinedRoadmap(sortedInj)
      : rmSrc === 'kwikpen' && typeof computeKwikpenRoadmap === 'function'
        ? computeKwikpenRoadmap(sortedInj)
        : (typeof computePenRoadmap === 'function' ? computePenRoadmap(sortedInj) : null);
    const sumEl = document.getElementById('sim-roadmap-summary');

    if (!rm || rm.schedule.length === 0) {
      const emptyLabel = rmSrc === 'kwikpen' ? '퀵펜' : rmSrc === 'both' ? '보유 펜' : '프리필드 펜';
      sumEl.innerHTML = `<div class="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center text-xs text-slate-500">등록된 ${emptyLabel} 재고가 없습니다. [재고·로드맵] 탭에서 재고를 먼저 입력해 주세요.</div>`;
      renderSimScheduleTable([], '보유 펜 재고를 입력하면 회차별 예상 농도가 표시됩니다.');
      if (charts.sim) { charts.sim.destroy(); charts.sim = null; }
      return;
    }

    const startTs = sortedInj.length > 0
      ? getInjTimestamp(sortedInj[sortedInj.length - 1])
      : new Date(`${getTodayStr()}T18:00:00`).getTime();
    const roadmapEndTs = rm.schedule[rm.schedule.length - 1].ts + 10 * 86400000;
    const basePastEvents = sortedInj.map(inj => ({ ts: getInjTimestamp(inj), dose: Number(inj.dose) }));
    const eventsA = [...basePastEvents, ...rm.schedule.map(ev => ({ ts: ev.ts, dose: Number(ev.dose) }))];

    const rmTableRows = rm.schedule.map(ev => {
      let pre = 0;
      for (const prevEv of eventsA) {
        if (prevEv.ts < ev.ts - 1000) {
          pre += prevEv.dose * Math.pow(0.5, ((ev.ts - prevEv.ts) / 86400000) / HALF_LIFE_DAYS);
        }
      }
      const dtStr = formatDateStr(new Date(ev.ts));
      return {
        round: ev.index,
        when: `${dtStr} (${getDayKor(dtStr)})`,
        dose: ev.dose,
        pre,
        post: pre + Number(ev.dose),
        note: `${ev.stageTitle} · ${ev.interval}일 주기`
      };
    });
    const rmSummaryLabel = rm.summaryLabel || (rm.isKwikpen ? '퀵펜 로드맵' : '내 재고 로드맵');
    const rmTotalMg = rm.totalMg ?? Number(rm.schedule.reduce((acc, ev) => acc + Number(ev.dose || 0), 0).toFixed(1));
    const rmEndDate = rm.endDate || formatDateStr(new Date(rm.schedule[rm.schedule.length - 1].ts));
    const rmTotalDays = rm.totalDays ?? (rm.stages || []).reduce((acc, st) => acc + Number(st.days || 0), 0);
    renderSimScheduleTable(rmTableRows, `내 재고 로드맵 (${rmSummaryLabel}) 기준 전체 ${rmTableRows.length}회 예상 농도입니다.`);

    const eventsB = [...basePastEvents];
    let planBEndTs = roadmapEndTs;
    if (s.compare) {
      if (isStepB) {
        let cursorB = startTs;
        for (const st of state.simBStages) {
          for (let i = 0; i < st.count; i++) {
            cursorB += Number(st.interval) * 86400000;
            eventsB.push({ ts: cursorB, dose: Number(st.dose) });
          }
        }
        planBEndTs = cursorB + 10 * 86400000;
      } else {
        let cursorB = startTs + s.intervalB * 86400000;
        while (cursorB <= rm.schedule[rm.schedule.length - 1].ts + 1000) {
          eventsB.push({ ts: cursorB, dose: Number(s.doseB) });
          cursorB += s.intervalB * 86400000;
        }
      }
    }

    const totalSimDays = Math.max(14, Math.ceil((Math.max(roadmapEndTs, planBEndTs) - startTs) / 86400000));
    const allDates = [], allA = [], allB = [];
    for (let day = 0; day <= totalSimDays; day += 0.5) {
      const curTs = startTs + day * 86400000;
      let cA = 0;
      for (const ev of eventsA) {
        const el = (curTs - ev.ts) / 86400000;
        if (el >= -1e-6) cA += ev.dose * Math.pow(0.5, Math.max(0, el) / HALF_LIFE_DAYS);
      }
      allDates.push(formatDateStr(new Date(curTs)));
      allA.push(Number(cA.toFixed(2)));
      if (s.compare) {
        let cB = 0;
        for (const ev of eventsB) {
          const el = (curTs - ev.ts) / 86400000;
          if (el >= -1e-6) cB += ev.dose * Math.pow(0.5, Math.max(0, el) / HALF_LIFE_DAYS);
        }
        allB.push(Number(cB.toFixed(2)));
      }
    }

    document.getElementById('sim-chart-title').textContent = `내 재고 로드맵 (${totalSimDays}일) 예상 체내 농도 곡선`;
    sumEl.innerHTML = `
      <div class="text-xs font-bold text-indigo-800 bg-indigo-50/80 border border-indigo-100 p-3 rounded-xl space-y-1">
        <div>보유 재고: <strong>${escapeHtml(rmSummaryLabel)}</strong> (총 ${rm.totalPens}회 · ${rmTotalMg}mg)</div>
        <div>완주 예정일: <strong class="text-indigo-700">${rmEndDate}</strong> (총 ${rmTotalDays}일)</div>
      </div>`;

    const totalPts = allDates.length;
    let startIdx = 0, endIdx = totalPts;
    if (state.simZoomLevel > 1) {
      const winSize = Math.max(15, Math.round(totalPts / state.simZoomLevel));
      startIdx = Math.round(Math.max(0, totalPts - winSize) * state.simZoomPan);
      endIdx = Math.min(totalPts, startIdx + winSize);
    }
    document.getElementById('sim-zoom-status').textContent = state.simZoomLevel > 1
      ? `${formatShortDate(allDates[startIdx])}~${formatShortDate(allDates[endIdx - 1])} (${state.simZoomLevel.toFixed(1)}배)`
      : `전체 ${totalSimDays}일`;
    document.getElementById('sim-zoom-reset').classList.toggle('hidden', state.simZoomLevel <= 1);

    if (typeof Chart !== 'undefined') {
      if (charts.sim) charts.sim.destroy();
      const datasets = [{
        label: '플랜 A: 내 재고 로드맵',
        data: allA.slice(startIdx, endIdx),
        borderColor: getThemeAccentHex(),
        backgroundColor: `${getThemeAccentHex()}28`,
        fill: true,
        borderWidth: 2.4,
        pointRadius: 0
      }];
      if (s.compare) {
        datasets.push({
          label: planBLabel,
          data: allB.slice(startIdx, endIdx),
          borderColor: '#f59e0b',
          borderWidth: 2.2,
          borderDash: [5, 3],
          pointRadius: 0
        });
      }
      charts.sim = new Chart(document.getElementById('sim-chart'), {
        type: 'line',
        data: { labels: allDates.slice(startIdx, endIdx).map(d => formatShortDate(d)), datasets },
        options: {
          animation: disableAnim ? false : undefined,
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          scales: { x: { ticks: { font: { size: 10 }, maxTicksLimit: 12 } }, y: { beginAtZero: true } }
        }
      });
    }
    return;
  }

  // =========================================================================
  // [모드 2] 플랜 A = 직접 설정 (단일 용량 · 주기)
  // =========================================================================
  const bStepEvents = [];
  let totalCustomDays = 56;
  if (s.compare && isStepB) {
    let dayCursor = 0;
    for (const st of state.simBStages) {
      for (let i = 0; i < st.count; i++) {
        bStepEvents.push({ day: dayCursor, dose: Number(st.dose) });
        dayCursor += Number(st.interval);
      }
    }
    totalCustomDays = Math.max(56, Math.min(240, Math.ceil(dayCursor)));
  }

  document.getElementById('sim-chart-title').textContent = `${totalCustomDays}일 예상 체내 약물 농도 곡선`;
  document.getElementById('sim-a-iv-label').textContent = `${s.intervalA}일마다`;
  document.getElementById('sim-a-slider').value = s.intervalA;
  document.getElementById('sim-a-doses').innerHTML = DOSES.map(d => `
    <button type="button" onclick="setSimADose(${d})" class="py-1.5 rounded-lg text-xs font-bold border ${
      s.doseA === d ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 text-slate-700 border-slate-200'
    }">${d}mg</button>`).join('');
  document.getElementById('sim-a-ivs').innerHTML = INTERVAL_OPTIONS.map(iv => `
    <button type="button" onclick="setSimAInterval(${iv})" class="px-2 py-1 rounded text-[11px] font-bold ${
      s.intervalA === iv ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
    }">${iv}일</button>`).join('');

  const mA = getSteadyMetrics(s.doseA, s.intervalA);
  document.getElementById('sim-a-metrics').innerHTML = `
    <div class="bg-indigo-50/70 rounded-xl p-2"><span class="text-[10px] text-slate-500 block">주간 환산</span><span class="text-sm font-extrabold text-indigo-700">${mA.weeklyEq}mg</span></div>
    <div class="bg-indigo-50/70 rounded-xl p-2"><span class="text-[10px] text-slate-500 block">안정기 최고</span><span class="text-sm font-extrabold text-indigo-700">${mA.peak}mg</span></div>
    <div class="bg-indigo-50/70 rounded-xl p-2"><span class="text-[10px] text-slate-500 block">안정기 최저</span><span class="text-sm font-extrabold text-indigo-700">${mA.trough}mg</span></div>`;

  const customRows = [];
  const customShots = Math.min(16, Math.max(8, Math.floor(totalCustomDays / s.intervalA) + 1));
  let runningConc = 0;
  for (let idx = 0; idx < customShots; idx++) {
    const dayNum = Number((idx * s.intervalA).toFixed(1));
    const pre = idx === 0 ? 0 : runningConc * Math.pow(0.5, s.intervalA / HALF_LIFE_DAYS);
    const post = pre + s.doseA;
    runningConc = post;
    customRows.push({
      round: idx + 1,
      when: `${dayNum}일차`,
      dose: s.doseA,
      pre,
      post,
      note: idx === 0 ? '첫 투여 시작' : idx >= 4 ? '안정기 근접' : '체내 누적 상승'
    });
  }
  renderSimScheduleTable(customRows, `플랜 A (${s.doseA}mg / ${s.intervalA}일 주기) 기준 ${customRows.length}회차 누적 변화표입니다.`);

  const rec = getAiRecommendedPlan();
  document.getElementById('sim-ai-recommend-box').innerHTML = `<div class="font-extrabold text-indigo-800 mb-0.5">추천: ${escapeHtml(rec.title)}</div><p class="text-[11px] text-slate-600">${escapeHtml(rec.reason)}</p>`;
  document.getElementById('sim-ai-presets').innerHTML = AI_SIM_PRESETS.map(p => `
    <button type="button" onclick="applySimPreset(${p.dose}, ${p.interval})" class="px-2 py-1 rounded-lg text-[11px] font-bold border ${
      s.doseA === p.dose && s.intervalA === p.interval ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'
    }">${p.label}</button>`).join('');

  if (typeof Chart !== 'undefined') {
    if (charts.sim) charts.sim.destroy();
    const allDays = [], allA = [], allB = [];
    for (let day = 0; day <= totalCustomDays; day += 0.5) {
      allDays.push(day);
      let cA = 0;
      for (let t = 0; t <= day + 1e-6; t += s.intervalA) cA += s.doseA * Math.pow(0.5, (day - t) / HALF_LIFE_DAYS);
      allA.push(Number(cA.toFixed(2)));
      if (s.compare) {
        let cB = 0;
        if (isStepB) {
          for (const ev of bStepEvents) if (ev.day <= day + 1e-6) cB += ev.dose * Math.pow(0.5, (day - ev.day) / HALF_LIFE_DAYS);
        } else {
          for (let t = 0; t <= day + 1e-6; t += s.intervalB) cB += s.doseB * Math.pow(0.5, (day - t) / HALF_LIFE_DAYS);
        }
        allB.push(Number(cB.toFixed(2)));
      }
    }

    const totalPts = allDays.length;
    let startIdx = 0, endIdx = totalPts;
    if (state.simZoomLevel > 1) {
      const winSize = Math.max(15, Math.round(totalPts / state.simZoomLevel));
      startIdx = Math.round(Math.max(0, totalPts - winSize) * state.simZoomPan);
      endIdx = Math.min(totalPts, startIdx + winSize);
    }
    document.getElementById('sim-zoom-status').textContent = state.simZoomLevel > 1
      ? `${allDays[startIdx]}~${allDays[endIdx - 1]}일 (${state.simZoomLevel.toFixed(1)}배)`
      : `전체 ${totalCustomDays}일`;
    document.getElementById('sim-zoom-reset').classList.toggle('hidden', state.simZoomLevel <= 1);

    const datasets = [{
      label: `플랜 A (${s.doseA}mg / ${s.intervalA}일)`,
      data: allA.slice(startIdx, endIdx),
      borderColor: getThemeAccentHex(),
      backgroundColor: `${getThemeAccentHex()}28`,
      fill: true,
      borderWidth: 2.5,
      pointRadius: 0
    }];
    if (s.compare) {
      datasets.push({
        label: planBLabel,
        data: allB.slice(startIdx, endIdx),
        borderColor: '#f59e0b',
        borderWidth: 2.5,
        borderDash: isStepB ? [5, 3] : [],
        pointRadius: 0
      });
    }
    charts.sim = new Chart(document.getElementById('sim-chart'), {
      type: 'line',
      data: { labels: allDays.slice(startIdx, endIdx).map(d => `${d}일`), datasets },
      options: {
        animation: disableAnim ? false : undefined,
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: { x: { ticks: { font: { size: 10 }, maxTicksLimit: 12 } }, y: { beginAtZero: true } }
      }
    });
  }
}
