function isStageActive(kind, stageNum) {
  const cur = state.activeRoadmapStage;
  if (cur === null || cur === undefined || cur === '') return false;
  const s = String(cur);
  if (s.includes(':')) return s === `${kind}:${stageNum}`;
  const defKind = state.roadmapSource === 'kwikpen' ? 'kp' : 'pf';
  return kind === defKind && Number(cur) === Number(stageNum);
}

let customRoadmapDraft = [];

function toggleCustomRoadmapEditor(forceOpen) {
  const ed = document.getElementById('custom-roadmap-editor');
  if (!ed) return;
  const open = typeof forceOpen === 'boolean' ? forceOpen : ed.classList.contains('hidden');
  ed.classList.toggle('hidden', !open);
  if (open) {
    if (Array.isArray(state.aiCustomRoadmapStages) && state.aiCustomRoadmapStages.length > 0) {
      customRoadmapDraft = state.aiCustomRoadmapStages.map(st => ({
        dose: Number(st.dose || state.regimen?.dose || 5),
        interval: Number(st.interval || state.regimen?.interval || 7),
        count: Number(st.count || 4),
        title: String(st.title || '')
      }));
    } else {
      customRoadmapDraft = [{
        dose: Number(state.regimen?.dose || 5),
        interval: Number(state.regimen?.interval || 7),
        count: 4,
        title: ''
      }];
    }
    renderCustomRoadmapRows();
  }
}

function addCustomRoadmapRow() {
  const last = customRoadmapDraft[customRoadmapDraft.length - 1];
  customRoadmapDraft.push({
    dose: last ? Number(last.dose) : Number(state.regimen?.dose || 5),
    interval: last ? Number(last.interval) : 7,
    count: 4,
    title: ''
  });
  renderCustomRoadmapRows();
}

function removeCustomRoadmapRow(idx) {
  if (customRoadmapDraft.length <= 1) {
    showToast('최소 1개 단계는 남겨두어야 합니다.', 'error');
    return;
  }
  customRoadmapDraft.splice(idx, 1);
  renderCustomRoadmapRows();
}

function updateCustomRoadmapRow(idx, field, val) {
  if (!customRoadmapDraft[idx]) return;
  if (field === 'title') customRoadmapDraft[idx].title = String(val || '');
  else customRoadmapDraft[idx][field] = Number(val);
}

function renderCustomRoadmapRows() {
  const box = document.getElementById('custom-roadmap-rows');
  if (!box) return;
  box.innerHTML = customRoadmapDraft.map((r, i) => `
    <div class="grid grid-cols-12 gap-1.5 items-center bg-white rounded-lg border border-slate-200 p-2">
      <span class="col-span-1 text-[11px] font-extrabold text-indigo-700 text-center">${i + 1}</span>
      <select onchange="updateCustomRoadmapRow(${i}, 'dose', this.value)" class="col-span-3 px-1.5 py-1 rounded border border-slate-300 bg-white font-bold text-slate-800">
        ${DOSES.map(d => `<option value="${d}" ${Number(r.dose) === Number(d) ? 'selected' : ''}>${d}mg</option>`).join('')}
      </select>
      <div class="col-span-3 flex items-center gap-0.5">
        <input type="number" step="0.5" min="3.5" max="21" value="${r.interval}" oninput="updateCustomRoadmapRow(${i}, 'interval', this.value)" class="w-full min-w-0 px-1.5 py-1 rounded border border-slate-300 font-bold text-slate-900 text-right" />
        <span class="text-[10px] text-slate-500 shrink-0">일</span>
      </div>
      <div class="col-span-3 flex items-center gap-0.5">
        <input type="number" min="1" max="99" value="${r.count}" oninput="updateCustomRoadmapRow(${i}, 'count', this.value)" class="w-full min-w-0 px-1.5 py-1 rounded border border-slate-300 font-bold text-slate-900 text-right" />
        <span class="text-[10px] text-slate-500 shrink-0">개</span>
      </div>
      <button type="button" onclick="removeCustomRoadmapRow(${i})" class="col-span-2 text-center text-slate-400 hover:text-rose-600 font-bold text-xs">삭제</button>
    </div>
  `).join('');
}

function applyManualCustomRoadmap() {
  const valid = customRoadmapDraft.filter(r => Number(r.dose) > 0 && Number(r.interval) >= 3.5 && Number(r.count) >= 1);
  if (!valid.length) {
    showToast('유효한 단계를 1개 이상 입력해 주세요.', 'error');
    return;
  }
  state.aiCustomRoadmapStages = valid.map((r, i) => ({
    dose: Number(r.dose),
    interval: Number(r.interval),
    count: Math.round(Number(r.count)),
    title: r.title ? r.title.trim() : `${r.dose}mg ${r.interval}일 주기 (직접 ${i + 1}단계)`
  }));
  state.roadmapPreset = 'ai_custom';
  state.regimen.dose = Number(state.aiCustomRoadmapStages[0].dose);
  state.regimen.interval = Number(state.aiCustomRoadmapStages[0].interval);
  state.activeRoadmapStage = 'pf:1';
  state.icsExportedStages = [];
  saveAll();
  toggleCustomRoadmapEditor(false);
  if (typeof renderAll === 'function') renderAll();
  else renderStock();
  showToast('직접 설정한 로드맵과 기본 투약 주기를 적용했습니다.');
}

function toggleKwikpenCalcTools(forceOpen) {
  const panel = document.getElementById('kp-calc-tools-panel');
  const label = document.getElementById('kp-calc-toggle-label');
  if (!panel) return;
  const open = typeof forceOpen === 'boolean' ? forceOpen : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !open);
  if (label) label.textContent = open ? '접기 ▴' : '펼치기 ▾';
}

let pendingKwikpenRoadmapStages = null;

function setRoadmapSource(src) {
  state.roadmapSource = (src === 'kwikpen' || src === 'both') ? src : 'prefilled';
  if (typeof saveAll === 'function') saveAll();
  if (typeof renderKwikpenRoadmap === 'function') renderKwikpenRoadmap();
  syncUnifiedRoadmapSourceUI();
  if (typeof renderUnifiedCalendars === 'function') renderUnifiedCalendars();
}

function syncUnifiedRoadmapSourceUI() {
  const src = state.roadmapSource || 'prefilled';
  document.querySelectorAll('.rm-src-btn').forEach(btn => {
    const active = btn.dataset.rmSrc === src;
    btn.className = `rm-src-btn px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
      active ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-white/70'
    }`;
  });
  document.getElementById('roadmap-prefilled-wrap')?.classList.toggle('hidden', src === 'kwikpen');
  document.getElementById('roadmap-kwikpen-wrap')?.classList.toggle('hidden', src === 'prefilled');
  document.getElementById('roadmap-both-bar')?.classList.toggle('hidden', src !== 'both');
  document.getElementById('kp-roadmap-ics-wrap')?.classList.toggle('hidden', src === 'both');
  document.getElementById('pf-roadmap-actions-wrap')?.classList.toggle('hidden', src === 'both');
  document.getElementById('btn-kp-roadmap-ai')?.classList.toggle('hidden', src === 'both');
  document.getElementById('kp-roadmap-ai-goal-select')?.classList.toggle('hidden', src === 'both');
  if (src === 'both') {
    const sumEl = document.getElementById('roadmap-both-summary');
    const rmBoth = computeCombinedRoadmap(getSortedInjections());
    if (sumEl) {
      if (rmBoth?.schedule?.length) {
        const endDt = formatDateStr(new Date(rmBoth.schedule[rmBoth.schedule.length - 1].ts));
        sumEl.innerHTML = `프리필드 + 퀵펜 총 <strong>${rmBoth.schedule.length}회</strong> · 통합 완주 예정 <strong>${endDt}</strong>`;
      } else {
        sumEl.textContent = '프리필드 펜 또는 퀵펜 재고를 1개 이상 입력해 주세요.';
      }
    }
  }
}

function computeKwikpenRoadmap(sortedInj, startTsOverride = null) {
  const kp = typeof normalizeKwikpen === 'function' ? normalizeKwikpen(state.kwikpen) : (state.kwikpen || {});
  const curTarget = Number(kp.targetDose || state.regimen?.dose || 5);
  const curInterval = Number(state.regimen?.interval || 7);
  const basePenDose = Number(kp.penDose || 15);
  const savedStages = Array.isArray(state.kwikpenRoadmapStages) && state.kwikpenRoadmapStages.length > 0
    ? state.kwikpenRoadmapStages
    : null;

  let rawStages = [];
  if (savedStages) {
    rawStages = savedStages.map(st => ({
      title: String(st.title || `${st.dose}mg 퀵펜`),
      penDose: Number(st.penDose || basePenDose),
      dose: Number(st.dose),
      interval: Math.max(3.5, Math.min(21, Number(st.interval) || 7)),
      count: Math.max(1, Math.round(Number(st.shots || st.count || 1)))
    }));
  } else {
    const ov = typeof getKwikpenOverview === 'function' ? getKwikpenOverview() : { totalShotsLeft: 0 };
    if (!ov.totalShotsLeft || ov.totalShotsLeft <= 0) return null;
    rawStages = [{
      title: `${basePenDose}mg 퀵펜 → ${curTarget}mg (${curInterval}일 주기)`,
      penDose: basePenDose,
      dose: curTarget,
      interval: curInterval,
      count: ov.totalShotsLeft
    }];
  }

  const nextSched = (!startTsOverride && sortedInj.length > 0 && typeof getNextInjectionSchedule === 'function')
    ? getNextInjectionSchedule(sortedInj) : null;
  let cursorTs = startTsOverride || (nextSched?.date
    ? new Date(`${nextSched.date}T${nextSched.time || '18:00'}:00`).getTime()
    : new Date(`${getTodayStr()}T18:00:00`).getTime());

  const schedule = [];
  let shotIndex = 0;
  const builtStages = rawStages.map((st, idx) => {
    const firstIdx = schedule.length;
    const clicks = Math.round((st.dose / st.penDose) * 60);
    for (let i = 0; i < st.count; i++) {
      if (shotIndex > 0) cursorTs += st.interval * 86400000;
      shotIndex++;
      schedule.push({
        stage: idx + 1,
        stageTitle: `${idx + 1}단계 · ${st.title}`,
        index: shotIndex,
        ts: cursorTs,
        interval: st.interval,
        dose: st.dose,
        penDose: st.penDose,
        clicks
      });
    }
    const lastIdx = schedule.length - 1;
    return {
      ...st,
      stageNum: idx + 1,
      clicks,
      startDate: formatDateStr(new Date(schedule[firstIdx].ts)),
      endDate: formatDateStr(new Date(schedule[lastIdx].ts)),
      days: Math.round(st.count * st.interval)
    };
  });

  const totalMg = Number(schedule.reduce((s, ev) => s + Number(ev.dose || 0), 0).toFixed(1));
  const totalDays = builtStages.reduce((s, st) => s + Number(st.days || 0), 0);
  const endDate = builtStages.length > 0 ? builtStages[builtStages.length - 1].endDate : getTodayStr();
  const summaryLabel = builtStages.map(st => `${st.penDose}mg퀵펜→${st.dose}mg×${st.count}`).join(' + ');
  return { stages: builtStages, schedule, totalPens: schedule.length, totalMg, totalDays, endDate, summaryLabel, isKwikpen: true };
}

function computeCombinedRoadmap(sortedInj) {
  const rmPf = computePenRoadmap(sortedInj);
  const pfEndTs = rmPf?.schedule?.length ? rmPf.schedule[rmPf.schedule.length - 1].ts : null;
  const kpStartTs = pfEndTs
    ? pfEndTs + Number(rmPf.schedule[rmPf.schedule.length - 1].interval || 7) * 86400000
    : null;
  const rmKp = computeKwikpenRoadmap(sortedInj, kpStartTs);
  if (!rmPf && !rmKp) return null;
  if (rmPf && !rmKp) return rmPf;
  if (!rmPf && rmKp) return rmKp;

  const pfStageOffset = rmPf.stages.length;
  const pfShotOffset = rmPf.schedule.length;
  const combinedStages = [
    ...rmPf.stages,
    ...rmKp.stages.map(s => ({ ...s, stageNum: s.stageNum + pfStageOffset, title: `[퀵펜] ${s.title}` }))
  ];
  const combinedSchedule = [
    ...rmPf.schedule,
    ...rmKp.schedule.map(ev => ({
      ...ev,
      stage: ev.stage + pfStageOffset,
      index: ev.index + pfShotOffset,
      stageTitle: `[퀵펜] ${ev.stageTitle}`
    }))
  ];
  const totalMg = Number((Number(rmPf.totalMg || 0) + Number(rmKp.totalMg || 0)).toFixed(1));
  const totalDays = Number(rmPf.totalDays || 0) + Number(rmKp.totalDays || 0);
  const endDate = rmKp.endDate || rmPf.endDate || getTodayStr();
  const summaryLabel = [rmPf.summaryLabel, rmKp.summaryLabel].filter(Boolean).join(' + ');
  return { stages: combinedStages, schedule: combinedSchedule, totalPens: combinedSchedule.length, totalMg, totalDays, endDate, summaryLabel, isCombined: true };
}


let kpCustomEditorRows = [];

function toggleKpSplitBar(forceOpen) {
  const bar = document.getElementById('kp-split-bar');
  if (!bar) return;
  const open = typeof forceOpen === 'boolean' ? forceOpen : bar.classList.contains('hidden');
  bar.classList.toggle('hidden', !open);
  if (open) {
    const ed = document.getElementById('kp-custom-roadmap-editor');
    if (ed) ed.classList.add('hidden');
    const kp = state.kwikpen || {};
    const doseSel = document.getElementById('kp-split-dose-select');
    const ivSel = document.getElementById('kp-split-interval-select');
    if (doseSel && kp.targetDose) doseSel.value = String(kp.targetDose);
    if (ivSel && kp.interval) ivSel.value = String(kp.interval);
  }
}

function toggleKpCustomRoadmapEditor(forceOpen) {
  const ed = document.getElementById('kp-custom-roadmap-editor');
  if (!ed) return;
  const open = typeof forceOpen === 'boolean' ? forceOpen : ed.classList.contains('hidden');
  ed.classList.toggle('hidden', !open);
  if (open) {
    const bar = document.getElementById('kp-split-bar');
    if (bar) bar.classList.add('hidden');
    const kp = state.kwikpen || {};
    const saved = Array.isArray(state.kwikpenRoadmapStages) && state.kwikpenRoadmapStages.length > 0
      ? state.kwikpenRoadmapStages
      : [{ penDose: Number(kp.penDose || 15), dose: Number(kp.targetDose || 5), interval: Number(kp.interval || 7), count: 4 }];
    kpCustomEditorRows = saved.map(st => ({
      penDose: Number(st.penDose || kp.penDose || 15),
      dose: Number(st.dose || 5),
      interval: Number(st.interval || 7),
      count: Math.max(1, Math.round(Number(st.shots || st.count || 4)))
    }));
    renderKpCustomStageRows();
  }
}

function renderKpCustomStageRows() {
  const wrap = document.getElementById('kp-custom-roadmap-rows');
  if (!wrap) return;
  wrap.innerHTML = kpCustomEditorRows.map((row, idx) => `
    <div class="grid grid-cols-2 sm:grid-cols-5 gap-1.5 items-center bg-white rounded-lg border border-slate-200 p-2">
      <select onchange="kpCustomEditorRows[${idx}].penDose=Number(this.value)" class="px-2 py-1 rounded border border-slate-300 text-xs font-bold">
        ${DOSES.map(d => `<option value="${d}" ${Number(row.penDose) === d ? 'selected' : ''}>${d}mg 퀵펜</option>`).join('')}
      </select>
      <select onchange="kpCustomEditorRows[${idx}].dose=Number(this.value)" class="px-2 py-1 rounded border border-slate-300 text-xs font-bold">
        ${KWIKPEN_TARGET_DOSES.map(d => `<option value="${d}" ${Number(row.dose) === d ? 'selected' : ''}>투여 ${d}mg</option>`).join('')}
      </select>
      <select onchange="kpCustomEditorRows[${idx}].interval=Number(this.value)" class="px-2 py-1 rounded border border-slate-300 text-xs font-bold">
        ${[3.5, 4, 5, 6, 7, 10, 14].map(iv => `<option value="${iv}" ${Number(row.interval) === iv ? 'selected' : ''}>${iv}일 주기</option>`).join('')}
      </select>
      <input type="number" min="1" max="100" value="${row.count}" onchange="kpCustomEditorRows[${idx}].count=Math.max(1,Number(this.value)||1)" class="px-2 py-1 rounded border border-slate-300 text-xs font-bold text-center" placeholder="횟수" />
      <div class="flex items-center justify-end gap-1">
        <span class="text-[11px] font-bold text-slate-500">회</span>
        ${kpCustomEditorRows.length > 1 ? `<button type="button" onclick="removeKpCustomStageRow(${idx})" class="px-1.5 py-0.5 rounded text-rose-600 hover:bg-rose-50 font-bold">×</button>` : ''}
      </div>
    </div>`).join('');
}

function addKpCustomStageRow() {
  const last = kpCustomEditorRows[kpCustomEditorRows.length - 1] || { penDose: 15, dose: 5, interval: 7, count: 4 };
  kpCustomEditorRows.push({ ...last });
  renderKpCustomStageRows();
}

function removeKpCustomStageRow(idx) {
  if (kpCustomEditorRows.length <= 1) return;
  kpCustomEditorRows.splice(idx, 1);
  renderKpCustomStageRows();
}

function applyKpManualCustomRoadmap() {
  if (!kpCustomEditorRows.length) return;
  state.kwikpenRoadmapStages = kpCustomEditorRows.map(r => ({
    title: `${r.penDose}mg 퀵펜 → ${r.dose}mg (${r.interval}일 주기)`,
    penDose: Number(r.penDose),
    dose: Number(r.dose),
    interval: Number(r.interval),
    count: Math.max(1, Math.round(Number(r.count) || 1))
  }));
  const first = state.kwikpenRoadmapStages[0];
  state.regimen.dose = Number(first.dose);
  state.regimen.interval = Number(first.interval);
  if (state.kwikpen) {
    state.kwikpen.penDose = Number(first.penDose);
    state.kwikpen.targetDose = Number(first.dose);
    state.kwikpen.interval = Number(first.interval);
  }
  state.activeRoadmapStage = 'kp:1';
  state.icsExportedStages = [];
  saveAll();
  toggleKpCustomRoadmapEditor(false);
  if (typeof renderAll === 'function') renderAll();
  else renderStock();
  showToast('직접 설정한 퀵펜 로드맵과 기본 투약 주기를 적용했습니다.');
}

function applyKwikpenPreset(mode) {
  const kp = typeof normalizeKwikpen === 'function' ? normalizeKwikpen(state.kwikpen) : (state.kwikpen || {});
  const ov = typeof getKwikpenOverview === 'function' ? getKwikpenOverview() : { ap: null, activeRemMg: 0 };
  const includeGolden = Boolean(kp.includeGoldenDose);
  const splitDose = mode === 'split'
    ? Number(document.getElementById('kp-split-dose-select')?.value || kp.targetDose || 5)
    : 0;
  const iv = mode === 'split'
    ? Number(document.getElementById('kp-split-interval-select')?.value || kp.interval || 7)
    : Number(state.regimen?.interval || 7);

  const stages = [];
  if (ov.ap && ov.activeRemMg > 0) {
    const tDose = mode === 'standard' ? Number(ov.ap.penDose) : splitDose;
    const shots = Math.max(0, Math.floor(ov.activeRemMg / tDose + 1e-6));
    if (shots > 0) {
      stages.push({
        title: `개봉 중 ${ov.ap.penDose}mg 퀵펜 → ${tDose}mg (${iv}일 주기)`,
        penDose: Number(ov.ap.penDose),
        dose: tDose,
        interval: iv,
        count: shots
      });
    }
  }
  DOSES.forEach(d => {
    const cnt = Number(kp.stock?.[String(d)] || 0);
    if (cnt <= 0) return;
    const tDose = mode === 'standard' ? d : splitDose;
    const m = calcKwikpenMetrics(d, tDose, iv, includeGolden);
    const shots = m.shotsPerPen * cnt;
    if (shots > 0) {
      stages.push({
        title: `${d}mg 퀵펜 × ${cnt}개 → ${tDose}mg (${iv}일 주기)`,
        penDose: d,
        dose: tDose,
        interval: iv,
        count: shots
      });
    }
  });

  if (!stages.length) {
    showToast('보유 중인 퀵펜 재고를 먼저 입력해 주세요.', 'error');
    return;
  }

  state.kwikpenRoadmapStages = stages;
  const first = stages[0];
  state.regimen.dose = Number(first.dose);
  state.regimen.interval = Number(first.interval);
  if (state.kwikpen) {
    state.kwikpen.targetDose = Number(first.dose);
    state.kwikpen.interval = Number(first.interval);
  }
  state.activeRoadmapStage = 'kp:1';
  state.icsExportedStages = [];
  saveAll();
  toggleKpSplitBar(false);
  if (typeof renderAll === 'function') renderAll();
  else renderStock();
  showToast(mode === 'standard'
    ? `정량(4회/펜${includeGolden ? '+잔여' : ''}) 기준으로 퀵펜 로드맵을 생성했습니다.`
    : `나눠맞기(${splitDose}mg · ${iv}일 주기) 기준으로 퀵펜 로드맵을 생성했습니다.`);
}

function applyKwikpenRoadmapStage(stageNum) {
  let kpStartTs = null;
  if (state.roadmapSource === 'both' && typeof computePenRoadmap === 'function') {
    const rmPf = computePenRoadmap(getSortedInjections());
    if (rmPf?.schedule?.length) {
      const lastEv = rmPf.schedule[rmPf.schedule.length - 1];
      kpStartTs = lastEv.ts + Number(lastEv.interval || 7) * 86400000;
    }
  }
  const rm = computeKwikpenRoadmap(getSortedInjections(), kpStartTs);
  const st = rm?.stages?.find(s => Number(s.stageNum) === Number(stageNum));
  if (!st) { showToast('적용할 퀵펜 단계 정보를 찾을 수 없습니다.', 'error'); return; }
  state.regimen.dose = Number(st.dose);
  state.regimen.interval = Number(st.interval);
  if (state.kwikpen) {
    state.kwikpen.penDose = Number(st.penDose);
    state.kwikpen.targetDose = Number(st.dose);
    state.kwikpen.interval = Number(st.interval);
  }
  state.activeRoadmapStage = `kp:${st.stageNum}`;
  saveAll();
  if (typeof renderAll === 'function') renderAll();
  else renderStock();
  showToast(`퀵펜 ${st.stageNum}단계 (${st.dose}mg · ${st.interval}일 주기)를 기본 주기로 적용했습니다.`);
}

function applyKwikpenCustomRoadmap() {
  if (!Array.isArray(pendingKwikpenRoadmapStages) || pendingKwikpenRoadmapStages.length === 0) {
    showToast('적용할 퀵펜 AI 로드맵이 없습니다.', 'error');
    return;
  }
  state.kwikpenRoadmapStages = pendingKwikpenRoadmapStages.map(st => ({ ...st }));
  const firstSt = state.kwikpenRoadmapStages[0];
  if (firstSt && firstSt.dose && firstSt.interval) {
    state.regimen.dose = Number(firstSt.dose);
    state.regimen.interval = Number(firstSt.interval);
    if (state.kwikpen) state.kwikpen.targetDose = Number(firstSt.dose);
  }
  if (state.roadmapSource !== 'both') state.roadmapSource = 'kwikpen';
  state.activeRoadmapStage = 'kp:1';
  state.icsExportedStages = [];
  saveAll();
  if (typeof renderAll === 'function') renderAll();
  else renderStock();
  showToast('퀵펜 맞춤 로드맵과 기본 투약 주기를 적용했습니다.');
}

function toggleStockAddCostPanel(forceOpen) {
  const panel = document.getElementById('stock-add-cost-panel');
  const label = document.getElementById('stock-add-cost-toggle-label');
  if (!panel) return;
  const open = typeof forceOpen === 'boolean' ? forceOpen : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !open);
  if (label) label.textContent = open ? '접기 ▴' : '입력 열기 ▾';
}

function applyRoadmapStage(stageNum) {
  const rm = computePenRoadmap(getSortedInjections());
  const st = rm?.stages?.find(s => Number(s.stageNum) === Number(stageNum));
  if (!st) { showToast('적용할 단계 정보를 찾을 수 없습니다.', 'error'); return; }
  state.regimen.dose = Number(st.dose);
  state.regimen.interval = Number(st.interval);
  state.activeRoadmapStage = Number(stageNum);
  saveAll();
  if (typeof renderAll === 'function') renderAll();
  else renderStock();
  if (typeof renderUnifiedCalendars === 'function') renderUnifiedCalendars();
  showToast(`${stageNum}단계 (${st.dose}mg · ${st.interval}일 주기)를 기본 주기로 적용했습니다.`);
}

// =========================================================================
// 마즌자로 · 재고 · 로드맵 · 퀵펜 통합 모듈 (js/stock.js)
// 프리필드 펜 재고/입고 · 단계별 완주 로드맵 · 퀵펜 클릭 계산기 · 개봉 퀵펜 30일 관리
// =========================================================================

// 서브 탭 & 로드맵 프리셋 전환
function setStockSubTab(sub) {
  state.stockSubTab = sub;
  renderStock();
}

function setRoadmapPreset(preset) {
  state.roadmapPreset = preset;
  saveAll();
  if (state.activeTab === 'simulator' && typeof renderSimulator === 'function') renderSimulator();
  else renderStock();
  if (typeof renderUnifiedCalendars === 'function') renderUnifiedCalendars();
}

function openRoadmapInSimulator() {
  state.planAMode = 'roadmap';
  state.simZoomLevel = 1;
  state.simZoomPan = 0;
  switchTab('simulator');
}

function downloadRoadmapIcs() {
  openIcsModal('roadmap');
}

// =========================================================================
// 프리필드 펜 재고 관리 & 입고 내역
// =========================================================================
function adjustPenDoseStock(dose, delta) {
  const k = String(dose);
  state.penStock.byDose[k] = Math.max(0, Math.min(999, Number(state.penStock.byDose[k] || 0) + delta));
  saveAll();
  renderStock();
}

function setPenDoseStock(dose, val) {
  const k = String(dose);
  const n = parseInt(val, 10);
  state.penStock.byDose[k] = (!isNaN(n) && n >= 0) ? Math.min(999, n) : 0;
  saveAll();
  renderStock();
}

function togglePenAutoDeduct(checked) {
  state.penStock.autoDeduct = checked;
  saveAll();
}

function quickAddPenStock(qty) {
  const dose = Number(document.getElementById('quick-add-dose').value);
  const penType = document.getElementById('stock-add-pentype')?.value === 'kwikpen' ? 'kwikpen' : 'prefilled';
  const k = String(dose);
  const inDate = document.getElementById('stock-add-date')?.value || getTodayStr();
  const shId = `sh-${Date.now()}`;
  let newCount = 0;
  if (penType === 'kwikpen') {
    state.kwikpen = normalizeKwikpen(state.kwikpen);
    state.kwikpen.stock[k] = Math.min(999, Number(state.kwikpen.stock[k] || 0) + qty);
    newCount = state.kwikpen.stock[k];
  } else {
    state.penStock.byDose[k] = Math.min(999, Number(state.penStock.byDose[k] || 0) + qty);
    newCount = state.penStock.byDose[k];
  }
  state.stockHistory.unshift({ id: shId, date: inDate, dose, qty, penType });
  state.stockHistory.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.id || '').localeCompare(String(a.id || '')));
  if (state.stockHistory.length > 20) state.stockHistory = state.stockHistory.slice(0, 20);
  let purRec = null;
  if (typeof window.recordPurchaseFromStockAdd === 'function') {
    purRec = window.recordPurchaseFromStockAdd({ penType, dose, qty, stockHistoryId: shId, date: inDate });
  }
  saveAll();
  renderStock();
  if (typeof window.renderCostTracker === 'function') window.renderCostTracker(false);
  const typeLabel = penType === 'kwikpen' ? '퀵펜' : '프리필드';
  showToast(purRec
    ? `${dose}mg ${typeLabel} +${qty}개 입고 & 구매가(${Number(purRec.krwTotal).toLocaleString()}원) 기록 완료!`
    : `${dose}mg ${typeLabel} +${qty}개 입고 완료! (현재 ${newCount}개 보유)`);
  if (window.__mjFromQuickStart && typeof promptNextQuickStartStep === 'function') {
    setTimeout(() => promptNextQuickStartStep('stock'), 250);
  }
}

function undoStockHistory(id) {
  const item = state.stockHistory.find(h => h.id === id);
  if (!item) return;
  const k = String(item.dose);
  if (item.penType === 'kwikpen') {
    state.kwikpen = normalizeKwikpen(state.kwikpen);
    state.kwikpen.stock[k] = Math.max(0, Number(state.kwikpen.stock[k] || 0) - item.qty);
  } else {
    state.penStock.byDose[k] = Math.max(0, Number(state.penStock.byDose[k] || 0) - item.qty);
  }
  state.stockHistory = state.stockHistory.filter(h => h.id !== id);
  if (typeof window.removePurchaseByStockId === 'function') window.removePurchaseByStockId(id);
  saveAll();
  renderStock();
  showToast(`${item.dose}mg +${item.qty}개 입고 내역을 취소했습니다.`);
}

function clearStockHistory() {
  state.stockHistory = [];
  saveAll();
  renderStock();
}

// =========================================================================
// 보유 프리필드 펜 기반 단계별 로드맵 계산
// =========================================================================
function computePenRoadmap(sortedInj) {
  const byDose = state.penStock?.byDose || {};
  const ownedDoses = DOSES.map(d => ({ dose: d, count: Number(byDose[String(d)] || 0) })).filter(item => item.count > 0);
  if (ownedDoses.length === 0) return null;

  const totalPens = ownedDoses.reduce((s, x) => s + x.count, 0);
  const totalMg = Number(ownedDoses.reduce((s, x) => s + x.dose * x.count, 0).toFixed(1));
  const baseTs = sortedInj.length > 0
    ? getInjTimestamp(sortedInj[sortedInj.length - 1])
    : new Date(`${getTodayStr()}T18:00:00`).getTime();
  const stages = [];

  if (state.roadmapPreset === 'ai_custom' && Array.isArray(state.aiCustomRoadmapStages) && state.aiCustomRoadmapStages.length > 0) {
    const remainingByDose = new Map(ownedDoses.map(x => [Number(x.dose), Number(x.count)]));
    state.aiCustomRoadmapStages.forEach((st, i) => {
      const dose = Number(st.dose);
      const avail = remainingByDose.get(dose) || 0;
      if (avail <= 0) return;
      const interval = Math.max(3.5, Math.min(21, Number(st.interval) || 7));
      const rawCount = Math.max(1, Math.round(Number(st.count) || 1));
      const count = Math.min(rawCount, avail);
      remainingByDose.set(dose, avail - count);
      const title = String(st.title || `${dose}mg AI 맞춤 ${i + 1}단계`).trim();
      stages.push({ title, dose, interval, count, isAiCustom: true });
    });
    remainingByDose.forEach((leftCnt, dose) => {
      if (leftCnt <= 0) return;
      const lastSame = [...stages].reverse().find(s => Number(s.dose) === Number(dose));
      if (lastSame) {
        lastSame.count += leftCnt;
      } else {
        stages.push({ title: `${dose}mg 추가 보유 (7일 주기)`, dose, interval: 7, count: leftCnt, isAiCustom: true });
      }
    });
  } else if (state.roadmapPreset === 'manual') {
    ownedDoses.forEach((item, idx) => {
      const role = idx === 0 ? '초기/시작 단계' : idx === ownedDoses.length - 1 ? '최종 유지 단계' : '단계별 증량';
      stages.push({ title: `${item.dose}mg 매뉴얼 정석 (7일 주기 · ${role})`, dose: item.dose, interval: 7, count: item.count });
    });
  } else if (state.roadmapPreset === 'long') {
    if (ownedDoses.length === 1) {
      const { dose, count } = ownedDoses[0];
      if (count === 1) {
        stages.push({ title: `${dose}mg 마무리 테이퍼링 (10일 주기)`, dose, interval: 10, count: 1 });
      } else if (count === 2) {
        stages.push({ title: `${dose}mg 테이퍼링 1차 (10일 주기 · 간격 늘리기)`, dose, interval: 10, count: 1 });
        stages.push({ title: `${dose}mg 테이퍼링 마무리 (14일 주기 · 격주 유지)`, dose, interval: 14, count: 1 });
      } else {
        const c2 = Math.max(1, Math.round(count * 0.35));
        const c3 = Math.max(1, count - Math.max(1, Math.round(count * 0.3)) - c2);
        const adjC1 = count - c2 - c3;
        if (adjC1 > 0) stages.push({ title: `${dose}mg 테이퍼링 1차 (7일 주기 · 안정화)`, dose, interval: 7, count: adjC1 });
        stages.push({ title: `${dose}mg 테이퍼링 2차 (10일 주기 · 주간 ${(dose * 0.7).toFixed(1)}mg급)`, dose, interval: 10, count: c2 });
        stages.push({ title: `${dose}mg 테이퍼링 마무리 (14일 주기 · 격주 ${(dose * 0.5).toFixed(1)}mg급)`, dose, interval: 14, count: c3 });
      }
    } else {
      const descDoses = [...ownedDoses].reverse();
      descDoses.forEach((item, idx) => {
        const isLast = idx === descDoses.length - 1;
        if (!isLast) {
          const stepIv = idx === 0 ? 7 : 10;
          stages.push({ title: `${item.dose}mg 하향 테이퍼링 (${stepIv}일 주기 · 주간 ${(item.dose * 7 / stepIv).toFixed(1)}mg급)`, dose: item.dose, interval: stepIv, count: item.count });
        } else if (item.count >= 2) {
          const half = Math.ceil(item.count / 2), rest = item.count - half;
          stages.push({ title: `${item.dose}mg 저용량 유지 (10일 주기 · 주간 ${(item.dose * 0.7).toFixed(1)}mg급)`, dose: item.dose, interval: 10, count: half });
          if (rest > 0) stages.push({ title: `${item.dose}mg 최종 마무리 (14일 격주 · 주간 ${(item.dose * 0.5).toFixed(1)}mg급)`, dose: item.dose, interval: 14, count: rest });
        } else {
          stages.push({ title: `${item.dose}mg 최종 마무리 (14일 격주)`, dose: item.dose, interval: 14, count: item.count });
        }
      });
    }
  } else if (ownedDoses.length === 1) {
    const { dose, count } = ownedDoses[0];
    const _latestW = (typeof getSortedBodyLogs === 'function' ? getSortedBodyLogs().slice(-1)[0]?.weight : null) || null;
    const _hCm = Number(state.profile?.height || 0);
    const _bmi = (_latestW && _hCm >= 100) ? (_latestW / Math.pow(_hCm / 100, 2)) : null;
    const _atGoal = Boolean(state.goalWeight > 0 && _latestW && _latestW <= state.goalWeight + 0.5);
    const _shouldMaintainTaper = (_bmi !== null && _bmi < 23) || _atGoal;
    if (count === 1) {
      stages.push({ title: `${dose}mg (${state.regimen.interval}일 주기)`, dose, interval: Number(state.regimen.interval || 7), count: 1 });
    } else if (_shouldMaintainTaper && count >= 3) {
      const c1 = Math.max(1, Math.round(count * 0.45));
      const c2 = Math.max(1, Math.round(count * 0.35));
      const c3 = Math.max(0, count - c1 - c2);
      stages.push({ title: `${dose}mg 유지 · 안정화 (7일 주기 · 저BMI 보호)`, dose, interval: 7, count: c1 });
      stages.push({ title: `${dose}mg 테이퍼링 1차 (10일 주기 · 간격 늘리기)`, dose, interval: 10, count: c2 });
      if (c3 > 0) stages.push({ title: `${dose}mg 테이퍼링 마무리 (14일 주기 · 격주 유지)`, dose, interval: 14, count: c3 });
    } else if (_shouldMaintainTaper && count === 2) {
      stages.push({ title: `${dose}mg 유지 (7일 주기 · 저BMI 보호)`, dose, interval: 7, count: 1 });
      stages.push({ title: `${dose}mg 테이퍼링 (10일 주기)`, dose, interval: 10, count: 1 });
    } else if (dose >= 15) {
      stages.push({ title: `15mg 최대 용량 유지 (7일 주기)`, dose: 15, interval: 7, count });
    } else {
      const intervalConfig = {
        2.5: { s1: 7, s2: 5, label1: '초기 적응', label2: '3.5mg급 증량' },
        5: state.roadmapPreset === 'balanced'
          ? { s1: 7, s2: 5, label1: '5mg 정석 적응', label2: '7.5mg급 집중' }
          : { s1: 5, s2: 3.5, label1: '7.5mg급 적응', label2: '10mg급 본게임' },
        7.5: { s1: 7, s2: 5, label1: '7.5mg 정석', label2: '10.5mg급 증량' },
        10: { s1: 7, s2: 5.5, label1: '10mg 본게임', label2: '12.5mg급 증량' },
        12.5: { s1: 7, s2: 6, label1: '12.5mg 적응', label2: '14.6mg급 증량' }
      }[dose] || { s1: 7, s2: 5, label1: '1단계 유지', label2: '2단계 증량' };
      const ratioMap = { balanced: 0.35, fast: 0.22 };
      let s1 = Math.max(1, Math.round(count * (ratioMap[state.roadmapPreset] || 0.35)));
      if (dose === 5 && count >= 3 && (count - s1) % 2 !== 0) s1 = s1 > 1 ? s1 - 1 : s1 + 1;
      if (s1 >= count) s1 = count - 1;
      const s2 = count - s1;
      stages.push({ title: `${dose}mg ${intervalConfig.s1}일 주기 (${intervalConfig.label1})`, dose, interval: intervalConfig.s1, count: s1 });
      if (s2 > 0) stages.push({ title: `${dose}mg ${intervalConfig.s2}일 주기 (${intervalConfig.label2})`, dose, interval: intervalConfig.s2, count: s2 });
    }
  } else {
    let prevWeeklyEq = 0;
    ownedDoses.forEach((item, idx) => {
      const nextItem = ownedDoses[idx + 1] || null;
      const gapToNext = nextItem ? (nextItem.dose - item.dose) : 0;
      const baseIv = state.roadmapPreset === 'fast' ? (item.dose >= 12.5 ? 6 : 5.5) : 7;
      let remaining = item.count;
      const roleBase = idx === 0 ? '초기 적응' : idx === ownedDoses.length - 1 ? '최종 집중' : '단계 유지';

      if (prevWeeklyEq > 0 && (item.dose - prevWeeklyEq) >= 3.5 && remaining >= 2) {
        const softCount = remaining >= 4 ? 2 : 1;
        stages.push({ title: `${item.dose}mg 완충 적응 (10일 주기 · 급증량 완화)`, dose: item.dose, interval: 10, count: softCount, isBridge: true });
        prevWeeklyEq = item.dose * 0.7;
        remaining -= softCount;
      }
      if (gapToNext >= 4.5 && item.dose < 15 && remaining >= 2) {
        const bridgeCount = state.roadmapPreset === 'fast' ? Math.ceil(remaining / 2) : Math.floor(remaining / 2);
        const normalCount = remaining - bridgeCount;
        if (normalCount > 0) {
          stages.push({ title: `${item.dose}mg (${baseIv}일 주기 · ${roleBase})`, dose: item.dose, interval: baseIv, count: normalCount });
          prevWeeklyEq = item.dose * (7 / baseIv);
        }
        if (bridgeCount > 0) {
          stages.push({ title: `${item.dose}mg 징검다리 (5일 주기 · ${(item.dose * 7 / 5).toFixed(1)}mg급)`, dose: item.dose, interval: 5, count: bridgeCount, isBridge: true });
          prevWeeklyEq = item.dose * (7 / 5);
        }
        remaining = 0;
      }
      if (remaining > 0) {
        stages.push({ title: `${item.dose}mg (${baseIv}일 주기 · ${roleBase})`, dose: item.dose, interval: baseIv, count: remaining });
        prevWeeklyEq = item.dose * (7 / baseIv);
      }
    });
  }

  const schedule = [];
  const warnings = [];
  let cursorTs = baseTs, shotIndex = 0;
  let prevStageWeekly = null, prevStageDose = null;

  const nextSchedRef = (sortedInj.length > 0 && typeof getNextInjectionSchedule === 'function')
    ? getNextInjectionSchedule(sortedInj)
    : null;
  const firstSchedTs = nextSchedRef?.date
    ? new Date(`${nextSchedRef.date}T${nextSchedRef.time || '18:00'}:00`).getTime()
    : null;

  const builtStages = stages.map((st, sIdx) => {
    const firstIdx = schedule.length;
    const numberedTitle = `${sIdx + 1}단계 · ${st.title.replace(/^\d+단계\s*·\s*/, '')}`;
    for (let i = 0; i < st.count; i++) {
      if (shotIndex === 0) {
        cursorTs = (firstSchedTs && !isNaN(firstSchedTs)) ? firstSchedTs : baseTs;
      } else {
        cursorTs += st.interval * 86400000;
      }
      shotIndex++;
      schedule.push({ stage: sIdx + 1, stageTitle: numberedTitle, index: shotIndex, ts: cursorTs, interval: st.interval, dose: st.dose });
    }
    const lastIdx = schedule.length - 1;
    const metrics = getSteadyMetrics(st.dose, st.interval);
    const curWeekly = Number(metrics.weeklyEq);
    if (prevStageDose !== null && (st.dose - prevStageDose) >= 5) {
      warnings.push(`1회 투여량이 ${prevStageDose}mg → ${st.dose}mg으로 5mg 이상 급격히 상승합니다. 중간 용량 보충을 권장합니다.`);
    } else if (prevStageWeekly !== null && (curWeekly - prevStageWeekly) >= 5.0) {
      warnings.push(`${prevStageDose}mg → ${st.dose}mg 구간은 주간 투여량 상승 폭이 큽니다. 컨디션에 따라 주기를 조절해 주세요.`);
    } else if (st.isBridge) {
      warnings.push(`중간 용량 공백을 줄이기 위해 [${numberedTitle}] 완충·징검다리 구간을 자동 배치했습니다.`);
    }
    prevStageWeekly = curWeekly;
    prevStageDose = st.dose;
    return {
      ...st, title: numberedTitle, stageNum: sIdx + 1,
      startDate: formatDateStr(new Date(schedule[firstIdx].ts)),
      endDate: formatDateStr(new Date(schedule[lastIdx].ts)),
      days: Math.round(st.count * st.interval),
      metrics
    };
  });

  return {
    totalPens, totalMg,
    summaryLabel: ownedDoses.map(x => `${x.dose}mg×${x.count}`).join(' + '),
    stages: builtStages,
    warnings: [...new Set(warnings)],
    totalDays: builtStages.reduce((s, st) => s + st.days, 0),
    endDate: builtStages.length > 0 ? builtStages[builtStages.length - 1].endDate : getTodayStr(),
    schedule
  };
}

// =========================================================================
// 퀵펜 (KwikPen) 계산기 · 개봉 펜 관리 · 완주 로드맵
// =========================================================================
function setKwikpenDose(d) { state.kwikpen.penDose = d; saveAll(); renderStock(); }
function setKwikpenTarget(d) { state.kwikpen.targetDose = d; saveAll(); renderStock(); }
function setKwikpenInterval(iv) { state.kwikpen.interval = iv; saveAll(); renderStock(); }
function toggleKwikpenGolden(checked) { state.kwikpen.includeGoldenDose = checked; saveAll(); renderStock(); }

function adjustKwikpenStock(dose, delta) {
  const k = String(dose);
  state.kwikpen.stock[k] = Math.max(0, Math.min(999, Number(state.kwikpen.stock[k] || 0) + delta));
  saveAll();
  renderStock();
}

function setKwikpenStockVal(dose, val) {
  const k = String(dose);
  const n = parseInt(val, 10);
  state.kwikpen.stock[k] = (!isNaN(n) && n >= 0) ? Math.min(999, n) : 0;
  saveAll();
  renderStock();
}

function calcKwikpenMetrics(penDose, targetDose, interval, includeGolden) {
  const totalClicksInPen = (includeGolden ? 5 : 4) * 60;
  const clicksExact = (targetDose / penDose) * 60;
  const clicksRounded = Math.round(clicksExact);
  const actualDeliveredMg = Number(((clicksRounded / 60) * penDose).toFixed(2));
  const shotsPerPen = clicksRounded > 0 ? Math.floor(totalClicksInPen / clicksRounded) : 0;
  const daysPerPen = Math.round(shotsPerPen * interval);
  const activeSpanDays = shotsPerPen > 1 ? Math.round((shotsPerPen - 1) * interval) : 0;
  return {
    clicksExact: Number(clicksExact.toFixed(1)),
    clicksRounded,
    actualDeliveredMg,
    shotsPerPen,
    daysPerPen,
    activeSpanDays,
    weeksPerPen: Number((daysPerPen / 7).toFixed(1)),
    fullTurns: Math.floor(clicksRounded / 60),
    remClicks: clicksRounded % 60,
    mgPerClick: Number((penDose / 60).toFixed(4))
  };
}

function getKwikpenOverview() {
  const kp = state.kwikpen;
  const ap = kp.activePen;
  const dosesPerPen = kp.includeGoldenDose ? 5 : 4;
  let unopenedPens = 0, unopenedMg = 0;
  DOSES.forEach(d => {
    const cnt = Number(kp.stock[String(d)] || 0);
    unopenedPens += cnt;
    unopenedMg += d * dosesPerPen * cnt;
  });
  const activeRemMg = ap ? Math.max(0, Number((ap.totalMg - ap.usedMg).toFixed(2))) : 0;
  const totalRemMg = Number((unopenedMg + activeRemMg).toFixed(2));
  const target = kp.targetDose > 0 ? kp.targetDose : 5;
  const totalShotsLeft = target > 0 ? Math.floor(totalRemMg / target) : 0;
  const activeShotsLeft = ap && target > 0 ? Math.floor(activeRemMg / target) : 0;
  const totalDaysLeft = Math.round(totalShotsLeft * (kp.interval || 7));
  const runoutDate = totalShotsLeft > 0 ? addDays(getTodayStr(), totalDaysLeft) : null;

  let daysLeft30 = null, expiryDate = null;
  if (ap?.openedDate) {
    expiryDate = addDays(ap.openedDate, 30);
    daysLeft30 = Math.round(diffDays(expiryDate, getTodayStr()));
  }
  return {
    ap, unopenedPens, unopenedMg, activeRemMg, totalRemMg,
    totalShotsLeft, activeShotsLeft, totalDaysLeft, runoutDate,
    daysLeft30, expiryDate
  };
}

function openNewKwikpen(penDose = null, openedDate = null, silent = false) {
  const kp = state.kwikpen;
  const pd = Number(penDose || kp.penDose || 10);
  const incG = Boolean(kp.includeGoldenDose);
  const totalMg = Number((pd * (incG ? 5 : 4)).toFixed(2));
  const key = String(pd);
  let deductedText = '';
  if (Number(kp.stock[key] || 0) > 0) {
    kp.stock[key] = Number(kp.stock[key]) - 1;
    deductedText = ` (보유 ${pd}mg 퀵펜 1개 차감 · ${kp.stock[key]}개 남음)`;
  }
  kp.activePen = {
    penDose: pd, totalMg, usedMg: 0,
    openedDate: openedDate || getTodayStr(),
    shotsCount: 0, includeGoldenDose: incG
  };
  kp.penDose = pd;
  saveAll();
  if (!silent) {
    renderCurrentTab();
    showToast(`${pd}mg 퀵펜을 새로 개봉했습니다!${deductedText}`);
  }
  return deductedText;
}

function closeActiveKwikpen() {
  if (!state.kwikpen.activePen) return;
  openConfirm('개봉 퀵펜 사용 종료', '현재 사용 중인 퀵펜을 사용 완료(폐기) 처리할까요?', () => {
    state.kwikpen.activePen = null;
    saveAll();
    renderCurrentTab();
    showToast('현재 퀵펜을 사용 완료 처리했습니다.');
  });
}

function updateActiveKwikpenDate(newDate) {
  if (!state.kwikpen.activePen || !newDate) return;
  state.kwikpen.activePen.openedDate = newDate;
  saveAll();
  renderCurrentTab();
  showToast(`퀵펜 개봉일이 ${newDate}로 수정되었습니다.`);
}

function deductFromKwikpen(penDose, usedDoseMg, shotDate) {
  const kp = state.kwikpen;
  let msg = '';
  const prevRem = kp.activePen ? Math.max(0, Number((kp.activePen.totalMg - kp.activePen.usedMg).toFixed(2))) : 0;
  if (!kp.activePen || Number(kp.activePen.penDose) !== Number(penDose) || prevRem <= 0.1) {
    msg += openNewKwikpen(penDose, shotDate, true);
  }
  const ap = kp.activePen;
  ap.usedMg = Number((ap.usedMg + usedDoseMg).toFixed(2));
  ap.shotsCount = (ap.shotsCount || 0) + 1;
  const rem = Math.max(0, Number((ap.totalMg - ap.usedMg).toFixed(2)));
  return msg + (rem <= 0.1 ? ` · ${penDose}mg 퀵펜 소진 완료!` : ` · 퀵펜 잔여 ${rem}mg`);
}

function applyKwikpenToRegimen() {
  const kp = state.kwikpen;
  const nearest = DOSES.reduce((p, c) => Math.abs(c - kp.targetDose) < Math.abs(p - kp.targetDose) ? c : p);
  state.regimen = { dose: nearest, interval: kp.interval };
  const injDoseEl = document.getElementById('inj-dose');
  if (injDoseEl) injDoseEl.value = String(nearest);
  saveAll();
  renderHeader();
  showToast(`기본 주기가 ${nearest}mg / ${kp.interval}일 주기로 설정되었습니다.`);
}

function applyKwikpenToSim() {
  const kp = state.kwikpen;
  const nearest = DOSES.reduce((p, c) => Math.abs(c - kp.targetDose) < Math.abs(p - kp.targetDose) ? c : p);
  state.planAMode = 'custom';
  state.sim.doseA = nearest;
  state.sim.intervalA = kp.interval;
  switchTab('simulator');
}

function renderKwikpenActiveCard() {
  const box = document.getElementById('kp-active-pen-card');
  if (!box) return;
  const ov = getKwikpenOverview(), kp = state.kwikpen;
  if (!ov.ap) {
    box.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="text-sm sm:text-base font-bold text-slate-900">💉 현재 개봉 중인 퀵펜 없음</h3>
          <p class="text-xs text-slate-500 mt-0.5">새 퀵펜을 개봉하면 <strong>개봉 후 30일 사용기한</strong>과 남은 용량(mg)이 자동으로 추적됩니다.</p>
        </div>
        <button type="button" onclick="openNewKwikpen()" class="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-xs transition-colors">
          ＋ ${kp.penDose}mg 퀵펜 새 개봉
        </button>
      </div>`;
    return;
  }
  const pct = ov.ap.totalMg > 0 ? Math.min(100, Math.round((ov.ap.usedMg / ov.ap.totalMg) * 100)) : 0;
  const ddayText = ov.daysLeft30 >= 0 ? `D-${ov.daysLeft30} 남음 (${ov.expiryDate}까지)` : `${Math.abs(ov.daysLeft30)}일 초과 (${ov.expiryDate} 만료)`;
  box.innerHTML = `
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div>
        <div class="flex items-center gap-2 flex-wrap">
          <h3 class="text-base font-bold text-slate-900">🔄 현재 개봉 중인 ${ov.ap.penDose}mg 퀵펜</h3>
          <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${ov.daysLeft30 <= 5 ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}">개봉 30일 기한 ${ddayText}</span>
        </div>
        <p class="text-xs text-slate-500 mt-1">잔여량 <strong class="text-indigo-700">${ov.activeRemMg}mg</strong> (현재 ${kp.targetDose}mg 기준 약 <strong>${ov.activeShotsLeft}회</strong> 더 투여 가능)</p>
      </div>
      <div class="flex items-center gap-1.5">
        <button type="button" onclick="openNewKwikpen()" class="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold">새 펜 개봉</button>
        <button type="button" onclick="closeActiveKwikpen()" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-600 text-xs font-bold">사용 종료</button>
      </div>
    </div>
    <div class="space-y-1">
      <div class="flex justify-between text-[11px] font-bold">
        <span class="text-slate-600">누적 사용: ${ov.ap.usedMg}mg (${ov.ap.shotsCount || 0}회)</span>
        <span class="text-slate-700">총량 ${ov.ap.totalMg}mg (${pct}% 사용)</span>
      </div>
      <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
        <div class="h-full bg-gradient-to-r from-amber-500 to-indigo-600 rounded-full" style="width:${pct}%"></div>
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
      <label class="inline-flex items-center gap-2 text-slate-600 font-semibold">
        <span>개봉일 수정:</span>
        <input type="date" value="${ov.ap.openedDate}" onchange="updateActiveKwikpenDate(this.value)" class="px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-bold" />
      </label>
      <span class="text-[11px] text-slate-400">개봉일로부터 30일 이내 사용 권장</span>
    </div>`;
}

function renderKwikpenRoadmap() {
  const body = document.getElementById('kp-roadmap-body');
  const badge = document.getElementById('kp-roadmap-total-badge');
  if (!body || !badge) return;
  const sorted = getSortedInjections();
  let kpStartTs = null;
  if (state.roadmapSource === 'both' && typeof computePenRoadmap === 'function') {
    const rmPf = computePenRoadmap(sorted);
    if (rmPf?.schedule?.length) {
      const lastEv = rmPf.schedule[rmPf.schedule.length - 1];
      kpStartTs = lastEv.ts + Number(lastEv.interval || 7) * 86400000;
    }
  }
  const rm = computeKwikpenRoadmap(sorted, kpStartTs);
  if (!rm || !rm.stages || rm.stages.length === 0) {
    badge.textContent = '0회분';
    body.innerHTML = `<div class="rounded-xl bg-slate-50 border border-slate-200/80 p-4 text-xs text-slate-400 text-center">개봉된 퀵펜이나 보유 퀵펜 재고를 입력하면 완주 일정이 자동 계산됩니다.</div>`;
    return;
  }

  badge.textContent = `총 ${rm.totalPens}회분`;
  const stageStyles = [
    { wrap: 'bg-indigo-50/70 border-indigo-100', title: 'text-indigo-900', badge: 'bg-indigo-600' },
    { wrap: 'bg-amber-50/70 border-amber-200/80', title: 'text-amber-900', badge: 'bg-amber-600' },
    { wrap: 'bg-purple-50/70 border-purple-100', title: 'text-purple-900', badge: 'bg-purple-600' },
    { wrap: 'bg-emerald-50/70 border-emerald-100', title: 'text-emerald-900', badge: 'bg-emerald-600' }
  ];

  const cardsHtml = rm.stages.map((st, idx) => {
    const sty = stageStyles[idx % stageStyles.length];
    const isActiveStage = isStageActive('kp', st.stageNum);
    const isIcsDone = Array.isArray(state.icsExportedStages) && state.icsExportedStages.map(Number).includes(Number(st.stageNum));
    const statusBadge = isActiveStage
      ? '<span class="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold shrink-0">● 진행 중</span>'
      : isIcsDone
        ? '<span class="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-200 text-[10px] font-extrabold shrink-0">✅ 캘린더 등록됨</span>'
        : '<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold shrink-0">예정</span>';
    return `
      <div class="rounded-xl border p-3 text-xs ${isActiveStage ? 'bg-emerald-50/60 border-emerald-300 ring-1 ring-emerald-200' : sty.wrap}">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-1">
          <div class="flex flex-wrap items-center gap-1.5 min-w-0">
            <span class="font-extrabold ${sty.title}">${st.stageNum}단계 · ${st.title}</span>
            ${statusBadge}
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <span class="px-2 py-0.5 rounded ${sty.badge} text-white text-[11px] font-bold">${st.count}회</span>
            <button type="button" onclick="applyKwikpenRoadmapStage(${st.stageNum})" class="px-2 py-0.5 rounded-lg border text-[10px] font-extrabold transition-colors ${isActiveStage ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-white border-slate-300 text-slate-700 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-700'}">${isActiveStage ? '적용됨' : '이 단계 적용'}</button>
          </div>
        </div>
        <div class="text-slate-700 font-semibold">${st.startDate} ~ ${st.endDate} (${st.days}일)</div>
        <div class="text-[11px] text-slate-500 mt-0.5">${st.penDose}mg 퀵펜 → ${st.dose}mg (${st.clicks}클릭 · ${st.interval}일 주기)</div>
      </div>`;
  }).join('');

  const lastSt = rm.stages[rm.stages.length - 1];
  const totalDays = rm.stages.reduce((s, x) => s + x.days, 0);
  body.innerHTML = cardsHtml + `
    <div class="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
      <span>총 <strong>${rm.stages.length}단계 · ${rm.totalPens}회</strong></span>
      <span>완주 예정일: <strong class="text-indigo-700">${lastSt.endDate}</strong> (총 ${totalDays}일)</span>
    </div>`;
}

function renderKwikpenPanel() {
  const kp = state.kwikpen;
  document.getElementById('kp-golden-toggle').checked = kp.includeGoldenDose;
  document.getElementById('kp-target-label').textContent = `${kp.targetDose} mg`;
  document.getElementById('kp-interval-label').textContent = `${kp.interval}일마다`;
  const applyRegBtn = document.getElementById('kp-apply-regimen-btn');
  if (applyRegBtn) applyRegBtn.textContent = `계산값(${kp.targetDose}mg · ${kp.interval}일)으로 바로 적용`;

  document.getElementById('kp-pen-dose-btns').innerHTML = DOSES.map(d => `
    <button type="button" onclick="setKwikpenDose(${d})" class="py-2 rounded-xl text-xs font-bold border transition-all ${
      kp.penDose === d ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
    }">${d}mg 펜</button>`).join('');

  document.getElementById('kp-target-dose-btns').innerHTML = KWIKPEN_TARGET_DOSES.map(d => `
    <button type="button" onclick="setKwikpenTarget(${d})" class="px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
      kp.targetDose === d ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
    }">${d}mg</button>`).join('');

  document.getElementById('kp-interval-btns').innerHTML = [3.5, 4, 5, 6, 7, 10, 14].map(iv => `
    <button type="button" onclick="setKwikpenInterval(${iv})" class="px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
      kp.interval === iv ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
    }">${iv}일</button>`).join('');

  const m = calcKwikpenMetrics(kp.penDose, kp.targetDose, kp.interval, kp.includeGoldenDose);
  const clickDisplay = m.clicksRounded > 60 ? `${m.fullTurns}회 정량(60클릭)${m.remClicks > 0 ? ` + ${m.remClicks}클릭` : ''}` : `${m.clicksRounded} 클릭`;

  document.getElementById('kp-result-card').innerHTML = `
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div>
        <span class="text-[11px] font-semibold text-indigo-200 block">${kp.penDose}mg 퀵펜으로 ${kp.targetDose}mg 투여 시</span>
        <div class="text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">${clickDisplay}</div>
        <span class="text-[11px] text-indigo-100/90 mt-1 block">
          실제 투여량 약 <strong>${m.actualDeliveredMg}mg</strong> (1클릭 = ${m.mgPerClick}mg · ${m.clicksRounded > 60 ? '60클릭 주사 후 새 바늘 교체해 추가 주사' : '다이얼 클릭 수를 세어 주사'})
        </span>
      </div>
      <div class="grid grid-cols-2 gap-2 sm:min-w-[200px]">
        <div class="bg-white/15 rounded-xl p-2.5 text-center border border-white/15">
          <span class="text-[10px] text-indigo-100 block">1펜당 투여 횟수</span>
          <span class="text-base font-extrabold">${m.shotsPerPen}회</span>
        </div>
        <div class="bg-white/15 rounded-xl p-2.5 text-center border border-white/15">
          <span class="text-[10px] text-indigo-100 block">1펜 사용 기간</span>
          <span class="text-base font-extrabold">${m.daysPerPen}일</span>
          <span class="text-[10px] text-indigo-200 block">(약 ${m.weeksPerPen}주)</span>
        </div>
      </div>
    </div>`;

  const warnBox = document.getElementById('kp-warning-box');
  if (m.activeSpanDays > 30) {
    warnBox.innerHTML = `⚠️ <strong>개봉 후 30일 초과 안내:</strong> ${kp.penDose}mg 퀵펜을 ${kp.targetDose}mg(${kp.interval}일 주기)으로 나눠 맞으면 첫 주사~마지막 주사 간격이 약 <strong>${m.activeSpanDays}일</strong>로, 공식 개봉 후 사용기한(30일)을 넘깁니다. <strong>냉장 보관(2~8°C)</strong> 및 <strong>매회 새 바늘 교체</strong>를 지켜주세요.`;
    warnBox.classList.remove('hidden');
  } else if (m.clicksRounded > 60) {
    warnBox.innerHTML = `💡 <strong>분할 주사 안내:</strong> 퀵펜 다이얼은 1회 최대 60클릭까지 돌아갑니다. 60클릭을 먼저 주사한 뒤 새 바늘로 갈아 끼워 나머지 <strong>${m.remClicks}클릭</strong>을 서로 다른 부위에 추가 주사하세요.`;
    warnBox.classList.remove('hidden');
  } else {
    warnBox.classList.add('hidden');
  }

  document.getElementById('kp-stock-grid').innerHTML = DOSES.map(d => {
    const cnt = Number(kp.stock[String(d)] || 0);
    const active = cnt > 0;
    return `
      <div class="rounded-xl border p-2.5 flex flex-col items-center gap-1.5 ${active ? 'bg-emerald-50/70 border-emerald-200' : 'bg-slate-50 border-slate-200/80'}">
        <span class="text-xs font-extrabold ${active ? 'text-emerald-800' : 'text-slate-600'}">${d}mg 퀵펜</span>
        <div class="flex items-center gap-1 bg-white rounded-lg border border-slate-200 p-0.5">
          <button type="button" onclick="adjustKwikpenStock(${d}, -1)" class="w-6 h-6 rounded-md hover:bg-slate-100 font-extrabold text-slate-600 text-xs">−</button>
          <input type="number" min="0" max="999" value="${cnt}" onchange="setKwikpenStockVal(${d}, this.value)" class="w-9 text-center text-xs font-extrabold text-slate-900 focus:outline-none" />
          <button type="button" onclick="adjustKwikpenStock(${d}, 1)" class="w-6 h-6 rounded-md hover:bg-slate-100 font-extrabold text-slate-600 text-xs">＋</button>
        </div>
      </div>`;
  }).join('');

  const ov = getKwikpenOverview();
  document.getElementById('kp-stock-summary').textContent = ov.totalShotsLeft > 0
    ? `총 ${ov.totalShotsLeft}회분 (${ov.totalDaysLeft}일 · ~${formatShortDate(ov.runoutDate)})`
    : '보유 퀵펜 개수를 입력해 주세요';

  document.getElementById('kp-table-title').textContent = `${kp.penDose}mg 퀵펜 나눠맞기 클릭 기준표 (${kp.includeGoldenDose ? '잔여 도즈 포함 5회분' : '정량 4회분'} 기준)`;
  document.getElementById('kp-reference-tbody').innerHTML = [2.5, 3.75, 5, 7.5, 10, 12.5, 15].map(td => {
    const rm = calcKwikpenMetrics(kp.penDose, td, 7, kp.includeGoldenDose);
    const isSelected = kp.targetDose === td;
    const clickStr = rm.clicksRounded > 60 ? `60+${rm.clicksRounded - 60}클릭` : `${rm.clicksRounded}클릭`;
    const note = td === kp.penDose ? '정량 1회 (표준)' : rm.clicksRounded > 60 ? '2회 분할 주사' : rm.activeSpanDays > 30 ? '30일 초과 · 냉장 필수' : '30일 이내 사용';
    return `
      <tr onclick="setKwikpenTarget(${td})" class="cursor-pointer transition-colors ${isSelected ? 'bg-indigo-50/90 font-bold' : 'hover:bg-slate-50'}">
        <td class="px-3 py-2 font-extrabold text-slate-900">${td} mg</td>
        <td class="px-3 py-2 font-extrabold text-indigo-700">${clickStr}</td>
        <td class="px-3 py-2 text-slate-700">${rm.shotsPerPen}회</td>
        <td class="px-3 py-2 text-slate-700">${rm.daysPerPen}일 (${rm.weeksPerPen}주)</td>
        <td class="px-3 py-2 text-[11px] ${rm.activeSpanDays > 30 ? 'text-amber-700 font-semibold' : 'text-slate-500'}">${note}</td>
      </tr>`;
  }).join('');

  renderKwikpenActiveCard();
  renderKwikpenRoadmap();
  const compactSumEl = document.getElementById('stock-compact-summary-text');
  if (compactSumEl) {
    const pfCnt = DOSES.reduce((s, d) => s + Number(state.penStock?.byDose?.[String(d)] || 0), 0);
    const kpOvBar = typeof getKwikpenOverview === 'function' ? getKwikpenOverview() : { unopenedPens: 0, totalShotsLeft: 0 };
    const pfTxt = pfCnt > 0 ? `프리필드 ${pfCnt}개` : '프리필드 없음';
    const kpTxt = kpOvBar.totalShotsLeft > 0 ? `퀵펜 ${kpOvBar.unopenedPens}개(${kpOvBar.totalShotsLeft}회분)` : '퀵펜 없음';
    compactSumEl.textContent = `${pfTxt} · ${kpTxt}`;
  }
  syncUnifiedRoadmapSourceUI();
}

// =========================================================================
// 재고 · 로드맵 탭 메인 렌더링
// =========================================================================
function renderStock() {
  const isKwik = state.stockSubTab === 'kwikpen';
  document.querySelectorAll('.stock-sub-btn').forEach(btn => {
    const act = btn.dataset.stockSub === state.stockSubTab;
    btn.className = `stock-sub-btn py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all ${
      act ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
    }`;
  });
  document.getElementById('stock-panel-prefilled')?.classList.remove('hidden');
  document.getElementById('stock-panel-kwikpen')?.classList.remove('hidden');


  const histWrap = document.getElementById('stock-history-wrap');
  const histList = document.getElementById('stock-history-list');
  if (histWrap && histList) {
    if (state.stockHistory?.length > 0) {
      histWrap.classList.remove('hidden');
      const sortedHist = [...state.stockHistory].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.id || '').localeCompare(String(a.id || '')));
      const costList = Array.isArray(state.costConfig?.purchases) ? state.costConfig.purchases : [];
      histList.innerHTML = sortedHist.slice(0, 10).map(h => {
        const linked = costList.find(p => p.stockHistoryId && p.stockHistoryId === h.id);
        const typeBadge = h.penType === 'kwikpen' ? '<span class="text-violet-700 font-extrabold">퀵펜</span> ' : '';
        const priceBadge = linked && Number(linked.krwTotal) > 0
          ? `<span class="text-emerald-700 font-extrabold">· ${Math.round(Number(linked.krwTotal)).toLocaleString()}원</span>`
          : '';
        return `
        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-indigo-100 text-[11px] font-bold text-slate-700 transition-colors">
          <button type="button" onclick="switchTab('cost')" title="약값 · 비용 탭에서 확인" class="inline-flex items-center gap-1.5 text-left">
            <span class="text-slate-400">${formatShortDate(h.date)}</span>
            <span class="text-indigo-700">${typeBadge}${h.dose}mg +${h.qty}개</span>
            ${priceBadge}
          </button>
          <button type="button" onclick="event.stopPropagation(); undoStockHistory('${h.id}')" class="text-slate-400 hover:text-rose-600 ml-0.5">✕</button>
        </span>`;
      }).join('');
    } else {
      histWrap.classList.add('hidden');
    }
  }

  if (typeof renderKwikpenPanel === 'function') renderKwikpenPanel();
  const sorted = getSortedInjections();

  document.getElementById('pen-stock-grid').innerHTML = DOSES.map(d => {
    const cnt = Number(state.penStock.byDose[String(d)] || 0);
    const active = cnt > 0;
    return `
      <div class="rounded-xl border p-2.5 flex flex-col items-center gap-1.5 transition-colors ${active ? 'bg-indigo-50/70 border-indigo-200' : 'bg-slate-50 border-slate-200/80'}">
        <span class="text-xs font-extrabold ${active ? 'text-indigo-700' : 'text-slate-600'}">${d} mg</span>
        <div class="flex items-center gap-1 bg-white rounded-lg border border-slate-200 p-0.5">
          <button type="button" onclick="adjustPenDoseStock(${d}, -1)" class="w-6 h-6 rounded-md hover:bg-slate-100 font-extrabold text-slate-600 text-xs">−</button>
          <input type="number" min="0" max="999" value="${cnt}" onchange="setPenDoseStock(${d}, this.value)" class="w-9 text-center text-xs font-extrabold text-slate-900 focus:outline-none" />
          <button type="button" onclick="adjustPenDoseStock(${d}, 1)" class="w-6 h-6 rounded-md hover:bg-slate-100 font-extrabold text-slate-600 text-xs">＋</button>
        </div>
      </div>`;
  }).join('');

  document.getElementById('pen-auto-deduct').checked = state.penStock.autoDeduct !== false;
  const penInfo = getPenRunoutInfo(sorted);
  const penStats = getTotalPenStats();
  document.getElementById('stock-quick-total-badge').textContent = `총 ${penStats.totalCount}개 보유 (${penStats.totalMg}mg)`;
  document.getElementById('pen-stock-totals').textContent = `총 ${penStats.totalCount}개 보유 (총 ${penStats.totalMg}mg)${penStats.detailText ? ` · ${penStats.detailText}` : ''}`;
  document.getElementById('pen-runout-text').textContent = penInfo
    ? `${penInfo.runoutDate} (약 ${penInfo.equivalentShots}회 · ${penInfo.totalDays}일분)`
    : '재고를 입력해 주세요';

  document.querySelectorAll('#tab-stock .roadmap-preset-btn').forEach(btn => {
    const act = btn.dataset.rm === state.roadmapPreset;
    btn.className = `roadmap-preset-btn px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
      act ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
    }`;
  });

  const rmBody = document.getElementById('pen-roadmap-body');
  const rm = computePenRoadmap(sorted);
  if (!rm) {
    rmBody.innerHTML = `<div class="rounded-xl bg-slate-50 border border-slate-200/80 p-4 text-xs text-slate-400 text-center">위에서 보유 펜 개수를 입력하면 용량별·단계별 완주 로드맵이 자동 계산됩니다.</div>`;
    return;
  }

  const stageStyles = [
    { wrap: 'bg-indigo-50/70 border-indigo-100', title: 'text-indigo-800', badge: 'bg-indigo-600' },
    { wrap: 'bg-violet-50/70 border-violet-100', title: 'text-violet-800', badge: 'bg-violet-600' },
    { wrap: 'bg-emerald-50/70 border-emerald-100', title: 'text-emerald-800', badge: 'bg-emerald-600' },
    { wrap: 'bg-amber-50/70 border-amber-100', title: 'text-amber-800', badge: 'bg-amber-600' }
  ];
  const cardsHtml = rm.stages.map((st, idx) => {
    const sty = stageStyles[idx % stageStyles.length];
      const isActiveStage = isStageActive('pf', st.stageNum);
      const isIcsDone = Array.isArray(state.icsExportedStages) && state.icsExportedStages.map(Number).includes(Number(st.stageNum));
      const statusBadge = isActiveStage
        ? '<span class="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold shrink-0">● 진행 중</span>'
        : isIcsDone
          ? '<span class="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-200 text-[10px] font-extrabold shrink-0">✅ 캘린더 등록됨</span>'
          : '<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-bold shrink-0">예정</span>';
      return `
      <div class="rounded-xl ${sty.wrap} border p-3 ${isActiveStage ? 'ring-2 ring-emerald-400/70' : ''}">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-1">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-extrabold ${sty.title}">${st.title}</span>
            ${statusBadge}
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <span class="px-2 py-0.5 rounded ${sty.badge} text-white text-[11px] font-bold">${st.count}개</span>
            <button type="button" onclick="applyRoadmapStage(${st.stageNum})" class="px-2 py-0.5 rounded-lg border text-[10px] font-extrabold transition-colors ${isActiveStage ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-white border-slate-300 text-slate-700 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-700'}">${isActiveStage ? '적용됨' : '이 단계 적용'}</button>
          </div>
        </div>
        <div class="text-slate-700 font-semibold">${st.startDate} ~ ${st.endDate} (${st.days}일)</div>
        <div class="text-[11px] text-slate-500 mt-0.5">안정기 ${st.metrics.trough} ~ ${st.metrics.peak}mg (주간 환산 ${st.metrics.weeklyEq}mg)</div>
      </div>`;
  }).join('');

  const warnHtml = rm.warnings && rm.warnings.length > 0
    ? `<div class="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-[11px] text-amber-900 space-y-1">${rm.warnings.map(w => `<div>⚠️ ${escapeHtml(w)}</div>`).join('')}</div>`
    : '';

  rmBody.innerHTML = `
    <div class="grid grid-cols-1 gap-2.5 text-xs">${cardsHtml}</div>
    ${warnHtml}
    <div class="flex flex-wrap items-center justify-between gap-2 bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-200/70 text-xs">
      <div class="text-slate-700"><strong>${rm.summaryLabel} (총 ${rm.totalPens}개 · ${rm.totalMg}mg)</strong> · 완주 예정 <strong class="text-indigo-700">${rm.endDate}</strong> (총 ${rm.totalDays}일)</div>
      <div id="pf-roadmap-actions-wrap" class="flex items-center gap-1.5 flex-wrap${state.roadmapSource === 'both' ? ' hidden' : ''}">
        <button type="button" onclick="openRoadmapInSimulator()" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition-colors">📈 플랜 A로 비교 시뮬레이션</button>
        <button type="button" onclick="openPushNotifSettings()" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold transition-colors">🔔 푸시 알림 설정</button>
        <button type="button" onclick="downloadRoadmapIcs()" class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition-colors">📅 로드맵 캘린더 (.ics)</button>
      </div>
    </div>`;
}


// =========================================================================
// ✨ 보유 펜 기반 단계별 로드맵 AI 추천 (직접 단계 설계 + 바로 적용)
// =========================================================================
let pendingAiRoadmapStages = null;
let pendingAiCombinedKpStages = null;

function applyAiCustomRoadmap() {
  if (!Array.isArray(pendingAiRoadmapStages) || pendingAiRoadmapStages.length === 0) {
    showToast('적용할 AI 맞춤 단계가 없습니다. 먼저 추천을 실행해 주세요.', 'error');
    return;
  }
  state.aiCustomRoadmapStages = pendingAiRoadmapStages.map(st => ({ ...st }));
  state.roadmapPreset = 'ai_custom';
  if (state.roadmapSource === 'both' && Array.isArray(pendingAiCombinedKpStages) && pendingAiCombinedKpStages.length > 0) {
    state.kwikpenRoadmapStages = pendingAiCombinedKpStages.map(st => ({ ...st }));
  }
  const firstSt = state.aiCustomRoadmapStages[0];
  if (firstSt && firstSt.dose && firstSt.interval) {
    state.regimen.dose = Number(firstSt.dose);
    state.regimen.interval = Number(firstSt.interval);
    state.activeRoadmapStage = 'pf:1';
  }
  state.icsExportedStages = [];
  if (typeof saveAll === 'function') saveAll();
  if (typeof renderAll === 'function') renderAll();
  else if (state.activeTab === 'simulator' && typeof renderSimulator === 'function') renderSimulator();
  else renderStock();
  showToast(state.roadmapSource === 'both' && Array.isArray(pendingAiCombinedKpStages) && pendingAiCombinedKpStages.length > 0
    ? '프리필드 + 퀵펜 통합 AI 로드맵과 기본 투약 주기를 적용했습니다.'
    : 'AI 맞춤 단계 로드맵과 기본 투약 주기를 적용했습니다.');
}

function normalizeAiRoadmapStages(rawStages, stockEntries) {
  const allowed = new Map(stockEntries.map(x => [Number(x.dose), Number(x.cnt)]));
  const used = new Map();
  const out = [];

  (Array.isArray(rawStages) ? rawStages : []).forEach((st, i) => {
    const d = Number(st?.dose);
    if (!allowed.has(d)) return;
    const left = allowed.get(d) - (used.get(d) || 0);
    if (left <= 0) return;
    let cnt = Math.max(1, Math.round(Number(st?.count) || 1));
    if (cnt > left) cnt = left;
    const ivRaw = Number(st?.interval);
    const iv = Number.isFinite(ivRaw) ? Math.max(3.5, Math.min(21, Math.round(ivRaw * 2) / 2)) : 7;
    const title = String(st?.title || `${d}mg ${iv}일 주기 (${i + 1}단계)`).trim();
    used.set(d, (used.get(d) || 0) + cnt);
    out.push({ title, dose: d, interval: iv, count: cnt });
  });

  // Ensure 100% of owned pens are scheduled if AI missed any remainder
  stockEntries.forEach(({ dose, cnt }) => {
    const left = cnt - (used.get(dose) || 0);
    if (left > 0) {
      out.push({ title: `${dose}mg 잔여 소진 (7일 주기)`, dose, interval: 7, count: left });
    }
  });
  return out;
}

async function runRoadmapAiRecommend() {
  window.CloudSync?.trackEvent?.('roadmap_ai');
  const byDose = state.penStock?.byDose || {};
  const stockEntries = Object.entries(byDose)
    .map(([dose, cnt]) => ({ dose: Number(dose), cnt: Number(cnt) || 0 }))
    .filter(x => x.cnt > 0)
    .sort((a, b) => a.dose - b.dose);

  if (stockEntries.length === 0) {
    showToast('보유 펜 재고를 먼저 1개 이상 입력해 주세요.', 'error');
    return;
  }

  const btn = document.getElementById('btn-roadmap-ai');
  const box = document.getElementById('roadmap-ai-box');
  if (btn) { btn.disabled = true; btn.textContent = '✨ 설계 중...'; }
  if (box) {
    box.classList.remove('hidden');
    box.innerHTML = '<span class="text-indigo-700 font-bold">✨ 보유 펜 재고와 최근 기록에 맞춰 AI가 단계별 로드맵을 직접 설계 중입니다...</span>';
  }

  try {
    const totalPens = stockEntries.reduce((s, x) => s + x.cnt, 0);
    const stockTxt = stockEntries.map(x => `${x.dose}mg × ${x.cnt}개`).join(', ');

    const allBody = typeof getSortedBodyLogs === 'function' ? getSortedBodyLogs() : [];
    const latestW = allBody.length > 0 ? Number(allBody[allBody.length - 1].weight) : null;
    const firstW = allBody.length > 0 ? Number(allBody[0].weight) : null;
    const remainW = (state.goalWeight && latestW != null) ? (latestW - Number(state.goalWeight)).toFixed(1) : null;
    let bodySummary = '체중 기록 없음';
    if (allBody.length >= 2) {
      const delta = (latestW - firstW).toFixed(1);
      bodySummary = `총 ${allBody.length}회 측정, ${firstW}kg → ${latestW}kg (${delta > 0 ? '+' : ''}${delta}kg)`;
    } else if (allBody.length === 1) {
      bodySummary = `현재 체중 ${latestW}kg (1회 측정)`;
    }

    const appVals = Object.values(state.appetiteScores || {}).map(Number).filter(v => Number.isFinite(v) && v > 0);
    const appSummary = appVals.length > 0
      ? `평균 ${(appVals.reduce((a, b) => a + b, 0) / appVals.length).toFixed(1)} / 5점 (${appVals.length}일 기록)`
      : '기록 없음';

    const seCounts = {};
    Object.values(state.sideEffects || {}).forEach(arr => {
      if (!Array.isArray(arr)) return;
      arr.forEach(id => {
        const opt = (typeof SIDE_EFFECT_OPTIONS !== 'undefined' ? SIDE_EFFECT_OPTIONS : []).find(x => x.id === id);
        const label = opt ? opt.label : id;
        seCounts[label] = (seCounts[label] || 0) + 1;
      });
    });
    const seSummary = Object.keys(seCounts).length > 0
      ? Object.entries(seCounts).map(([k, v]) => `${k} ${v}회`).join(', ')
      : '기록된 부작용 없음';

    const allInj = typeof getSortedInjections === 'function' ? getSortedInjections() : [];
    const injSummary = allInj.length > 0
      ? `총 ${allInj.length}회 투약 (최근: ${allInj[allInj.length - 1].date} ${allInj[allInj.length - 1].dose}mg)`
      : '투약 기록 없음';

    const goalSelectEl = document.getElementById('roadmap-ai-goal-select');
    const goalKey = goalSelectEl?.value || 'balanced';
    const goalLabelMap = {
      balanced: '균형 감량 (속도와 내약성의 균형)',
      fast: '빠른 감량 (부작용이 적다는 전제로 적극적 감량 속도)',
      gentle: '부작용 최소화 · 완만한 적응 (표준 7일 이상 안정 위주)',
      save: '재고 장기 절약 (보유 펜을 최대한 오래 나눠 쓰며 감량/유지)',
      maintain: '유지 · 테이퍼링 (서서히 간격을 늘려 마무리)'
    };
    const desiredGoalTxt = goalLabelMap[goalKey] || goalLabelMap.balanced;

    const kpOvForAi = (state.roadmapSource === 'both' && typeof getKwikpenOverview === 'function') ? getKwikpenOverview() : null;
    const includeKpInAi = Boolean(kpOvForAi && kpOvForAi.totalRemMg > 0);
    const kpStockPartsForAi = [];
    let kpDefaultPenDoseForAi = Number(state.kwikpen?.penDose || 5);
    if (includeKpInAi) {
      if (kpOvForAi.ap && kpOvForAi.activeRemMg > 0) {
        kpStockPartsForAi.push(`개봉 중 ${kpOvForAi.ap.penDose}mg 퀵펜 잔여 ${kpOvForAi.activeRemMg}mg`);
        kpDefaultPenDoseForAi = Number(kpOvForAi.ap.penDose);
      }
      DOSES.forEach(d => {
        const c = Number(state.kwikpen?.stock?.[String(d)] || 0);
        if (c > 0) {
          kpStockPartsForAi.push(`미개봉 ${d}mg 퀵펜 × ${c}개`);
          if (!kpOvForAi.ap) kpDefaultPenDoseForAi = d;
        }
      });
    }
    const kpStockDescForAi = kpStockPartsForAi.join(', ');
    const isDemoOrNoKey = (typeof isDemoModeActive === 'function' && isDemoModeActive()) || (typeof hasSharedGeminiKey === 'function' && !hasSharedGeminiKey());
    let parsed = null;
    if (isDemoOrNoKey) {
      const intervalByGoal = {
        balanced: 7,
        fast: 5,
        gentle: 7,
        save: 10,
        maintain: 10
      };
      const baseInt = intervalByGoal[goalKey] || 7;
      const sampleStages = stockEntries.map((entry, idx) => {
        const isLast = idx === stockEntries.length - 1;
        let iv = baseInt;
        if (goalKey === 'balanced' && isLast && stockEntries.length > 1) iv = 7;
        if (goalKey === 'balanced' && !isLast && stockEntries.length > 1) iv = 5;
        if (goalKey === 'maintain' && isLast) iv = 14;
        if (goalKey === 'gentle' && idx === 0 && entry.dose <= 5) iv = 7;
        const stageTag =
          goalKey === 'fast' ? '집중 감량' :
          goalKey === 'gentle' ? '완만 적응' :
          goalKey === 'save' ? '재고 절약' :
          goalKey === 'maintain' ? (isLast ? '유지·연장' : '안정 전환') :
          (isLast ? '유지·안정' : '균형 감량');
        return {
          title: `${entry.dose}mg ${iv}일 주기 · ${stageTag}`,
          dose: entry.dose,
          interval: iv,
          count: entry.cnt
        };
      });
      const goalTitleMap = {
        balanced: '보유 펜 균형 감량 로드맵',
        fast: '보유 펜 집중 감량 로드맵',
        gentle: '보유 펜 완만 적응 로드맵',
        save: '보유 펜 장기 절약 로드맵',
        maintain: '보유 펜 유지 · 테이퍼링 로드맵'
      };
      parsed = {
        __isSample: true,
        summaryTitle: goalTitleMap[goalKey] || goalTitleMap.balanced,
        reason: `보유 재고(${stockTxt}, 총 ${totalPens}개)와 선택하신 목표(${desiredGoalTxt.split(' (')[0]})를 기준으로 각 펜을 빠짐없이 배분한 예시 단계표입니다.`,
        cautions: [
          '예시 결과는 보유 재고와 목표 프리셋을 바탕으로 계산된 참고용 배분표입니다.',
          '실제 투약 기록·부작용·식욕 점수까지 반영한 실시간 분석은 무료 API 키 등록 후 이용할 수 있어요.'
        ],
        stages: sampleStages
      };
    } else {
    const prompt = `당신은 마운자로(터제파타이드) 데이터 분석 도우미입니다. 의학적 진단/처방이 아닌 **참고용 보유 펜 소진 단계표**를 직접 설계하세요.
아래 **사용자의 희망 목표**와 **객관적 데이터**를 함께 반영해 **2~4단계의 현실적인 로드맵**을 직접 구성하세요.

[사용자 희망 목표]
- ${desiredGoalTxt}

[객관적 데이터]
- 현재 투약 설정: ${state.regimen?.dose || '-'}mg / ${state.regimen?.interval || '-'}일 주기
- 최근 투약 이력: ${injSummary}
- 보유 프리필드 펜 재고: 총 ${totalPens}개 (${stockTxt})${includeKpInAi ? `\n- 이어서 사용할 보유 퀵펜 재고: 총 ${kpOvForAi.totalRemMg}mg (${kpStockDescForAi}) — 프리필드 소진 후 이어쓰기 단계로 kwikpenStages 배열에 설계하세요.` : ''}
- 체중 추세: ${bodySummary}
- 목표 체중까지 남은 양: ${remainW != null ? `${remainW}kg (목표 ${state.goalWeight}kg)` : '미설정'}
- 식욕 억제 체감 점수: ${appSummary}
- 기록된 부작용: ${seSummary}

[설계 규칙]
1. 각 용량별 count의 합계는 반드시 위 보유 재고 개수와 정확히 일치해야 합니다. (없는 용량 사용 금지)
2. interval은 5, 6, 7, 10, 14일 위주로 무리 없는 간격을 우선 사용하고, 꼭 필요한 경우에만 4~4.5일을 고려하세요. (3.5일 같은 과도한 주2회 고정은 지양)
3. title은 한국어로 간결하게(예: "5mg 7일 유지 · 10일 테이퍼링"). 단, 현재 BMI가 23 미만이거나 목표 체중 도달/근접 시 절대 5일 주기 이하로 증량을 추천하지 말고 7일→10일→14일 유지·테이퍼링을 추천하세요.

반드시 순수 JSON으로만 응답하세요:
{
  "summaryTitle": "짧은 맞춤 전략명 (예: 5mg 안정 감량 후 유지 전환)",
  "reason": "수치와 재고를 근거로 왜 이렇게 단계를 나눴는지 2문장 (한국어 존댓말)",
  "cautions": ["보유 재고·기록 기준 주의점 1", "주의점 2"],
  "stages": [
    { "title": "단계 이름", "dose": 5, "interval": 7, "count": 4 }
  ]${includeKpInAi ? `,
  "kwikpenStages": [
    { "title": "퀵펜 이어쓰기 단계", "penDose": ${kpDefaultPenDoseForAi}, "dose": 5, "interval": 7, "shots": 4 }
  ]` : ''}
}`;

    const resObj = typeof callGeminiAPI === 'function'
      ? await callGeminiAPI({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      : null;

    const rawText = (typeof resObj === 'string'
      ? resObj
      : (resObj?.text || resObj?.candidates?.[0]?.content?.parts?.[0]?.text || '')).trim();

    if (!rawText) throw new Error('응답이 비어 있습니다.');

    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);
    }

    const stages = normalizeAiRoadmapStages(parsed.stages, stockEntries);
    if (stages.length === 0) throw new Error('유효한 단계를 생성하지 못했습니다.');
    pendingAiRoadmapStages = stages;
    pendingAiCombinedKpStages = null;
    if (includeKpInAi) {
      const rawKp = Array.isArray(parsed.kwikpenStages) ? parsed.kwikpenStages : [];
      const normKp = rawKp
        .map(ks => {
          const pDose = Number(ks?.penDose || kpDefaultPenDoseForAi || 5);
          const dMg = Number(ks?.dose || pDose);
          const iv = Math.max(3.5, Math.min(21, Number(ks?.interval) || 7));
          const shots = Math.max(1, Math.round(Number(ks?.shots || ks?.count || 1)));
          return { title: String(ks?.title || `${pDose}mg 퀵펜 → ${dMg}mg`), penDose: pDose, dose: dMg, interval: iv, count: shots };
        })
        .filter(ks => ks.dose > 0 && ks.count > 0);
      if (normKp.length > 0) {
        pendingAiCombinedKpStages = normKp;
      } else {
        const lastPf = stages[stages.length - 1];
        const fbDose = Math.min(kpDefaultPenDoseForAi, Number(lastPf?.dose || kpDefaultPenDoseForAi));
        const fbIv = Number(lastPf?.interval || 7);
        const fbShots = Math.max(1, Math.floor(kpOvForAi.totalRemMg / fbDose + 1e-6));
        pendingAiCombinedKpStages = [{
          title: `${kpDefaultPenDoseForAi}mg 퀵펜 이어쓰기 (${fbDose}mg · ${fbIv}일 주기)`,
          penDose: kpDefaultPenDoseForAi,
          dose: fbDose,
          interval: fbIv,
          count: fbShots
        }];
      }
    }

    const titleTxt = escapeHtml(parsed.summaryTitle || 'AI 맞춤 보유 펜 로드맵');
    const reasonTxt = escapeHtml(parsed.reason || '');
    const cautions = Array.isArray(parsed.cautions) ? parsed.cautions.slice(0, 3) : [];
    const totalDays = Math.round(stages.reduce((s, st) => s + st.interval * st.count, 0));

    const allInjSorted = typeof getSortedInjections === 'function' ? getSortedInjections() : [];
    const baseTsPreview = allInjSorted.length > 0
      ? getInjTimestamp(allInjSorted[allInjSorted.length - 1])
      : new Date(`${getTodayStr()}T18:00:00`).getTime();
    let cursorTs = baseTsPreview;
    const fmtDatePreview = (ts) => {
      const dt = new Date(ts);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    };
    const nextSchedPf = (allInjSorted.length > 0 && typeof getNextInjectionSchedule === 'function')
      ? getNextInjectionSchedule(allInjSorted)
      : null;
    const firstSchedTsPf = nextSchedPf?.date
      ? new Date(`${nextSchedPf.date}T${nextSchedPf.time || '18:00'}:00`).getTime()
      : null;
    const stagesPreviewHtml = stages.map((st, idx) => {
      const firstTs = (idx === 0 && firstSchedTsPf && !isNaN(firstSchedTsPf))
        ? firstSchedTsPf
        : cursorTs + st.interval * 86400000;
      const lastTs = firstTs + (st.count - 1) * st.interval * 86400000;
      const stageDays = Math.round(st.count * st.interval);
      cursorTs = lastTs;
      const r = Math.pow(0.5, st.interval / 5);
      const steadyPeak = st.dose / (1 - r);
      const steadyTrough = steadyPeak * r;
      const weeklyEq = st.dose * (7 / st.interval);
      return `
      <div class="bg-white rounded-xl border border-indigo-100 px-3.5 py-2.5 text-xs space-y-0.5">
        <div class="flex items-center justify-between gap-2">
          <div class="font-extrabold text-slate-900">
            <span class="text-indigo-700">${idx + 1}단계</span> · ${escapeHtml(st.title)}
            <span class="text-[11px] font-bold text-slate-400 ml-1">(${st.dose}mg · ${st.interval}일 주기)</span>
          </div>
          <span class="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-extrabold shrink-0">${st.count}개</span>
        </div>
        <div class="text-[11px] font-semibold text-slate-700 tabular-nums">${fmtDatePreview(firstTs)} ~ ${fmtDatePreview(lastTs)} (${stageDays}일)</div>
        <div class="text-[10px] text-slate-500 tabular-nums">안정기 ${steadyTrough.toFixed(2)} ~ ${steadyPeak.toFixed(2)}mg (주간 환산 ${weeklyEq.toFixed(2)}mg)</div>
      </div>`;
    }).join('');

    let kpPreviewHtml = '';
    let kpTotalShotsAi = 0;
    let kpTotalDaysAi = 0;
    if (Array.isArray(pendingAiCombinedKpStages) && pendingAiCombinedKpStages.length > 0) {
      kpPreviewHtml = pendingAiCombinedKpStages.map((ks, kIdx) => {
        const firstTs = cursorTs + ks.interval * 86400000;
        const lastTs = firstTs + (ks.count - 1) * ks.interval * 86400000;
        const stageDays = Math.round(ks.count * ks.interval);
        cursorTs = lastTs;
        kpTotalShotsAi += ks.count;
        kpTotalDaysAi += stageDays;
        const clicks = Math.round((ks.dose / ks.penDose) * 60);
        return `
      <div class="bg-white rounded-xl border border-amber-200 px-3.5 py-2.5 text-xs space-y-0.5">
        <div class="flex items-center justify-between gap-2">
          <div class="font-extrabold text-slate-900">
            <span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] mr-1">퀵펜 이어쓰기</span>
            <span class="text-indigo-700">${stages.length + kIdx + 1}단계</span> · ${escapeHtml(ks.title)}
            <span class="text-[11px] font-bold text-slate-400 ml-1">(${ks.penDose}mg 펜 · ${ks.dose}mg · ${clicks}클릭 · ${ks.interval}일)</span>
          </div>
          <span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-extrabold shrink-0">${ks.count}회</span>
        </div>
        <div class="text-[11px] font-semibold text-slate-700 tabular-nums">${fmtDatePreview(firstTs)} ~ ${fmtDatePreview(lastTs)} (${stageDays}일)</div>
      </div>`;
      }).join('');
    }

    const cautionHtml = cautions.length > 0
      ? `<ul class="list-disc list-inside space-y-0.5 text-slate-600 mt-2 text-[11px]">${cautions.map(c => `<li>${escapeHtml(c)}</li>`).join('')}</ul>`
      : '';

    const isApplied = state.roadmapPreset === 'ai_custom';

    if (box) {
      box.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div class="flex items-center gap-2">
            ${parsed.__isSample ? '<span class="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-extrabold">예시 결과</span>' : ''}
            <span class="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-extrabold">🤖 ${titleTxt}</span>
            <span class="text-[10px] font-bold text-slate-500">${kpTotalShotsAi > 0 ? `프리필드 ${totalPens}개 + 퀵펜 ${kpTotalShotsAi}회 · 약 ${totalDays + kpTotalDaysAi}일` : `총 ${totalPens}개 · 약 ${totalDays}일`}</span>
            ${isApplied ? '<span class="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">적용됨</span>' : ''}
          </div>
          <button type="button" onclick="document.getElementById('roadmap-ai-box')?.classList.add('hidden')" class="text-[11px] font-bold text-slate-400 hover:text-slate-600">닫기</button>
        </div>
        <p class="text-slate-800 font-semibold leading-relaxed mb-2">${reasonTxt}</p>
        <div class="space-y-1.5">${stagesPreviewHtml}${kpPreviewHtml}</div>
        ${cautionHtml}
        <div class="mt-3 pt-2.5 border-t border-indigo-200/70 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[10px] text-slate-500">${parsed.__isSample ? 'Google 무료 등급 · 카드 불필요 · 내 브라우저에만 저장' : '※ 실제 용량 증감·투여 간격 변경은 반드시 처방 의료진과 상의하세요.'}</span>
            ${parsed.__isSample ? `<button type="button" onclick="if(typeof openMealApiSettings==='function')openMealApiSettings();" class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold whitespace-nowrap">무료 API 키 등록 →</button>` : ''}
          </div>
          <button type="button" onclick="applyAiCustomRoadmap()" class="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs transition-colors whitespace-nowrap">
            ✅ AI 맞춤 단계 적용하기
          </button>
        </div>`;
    }
  } catch (err) {
    if (box) {
      box.innerHTML = (typeof formatGeminiErrorHtml === 'function') ? formatGeminiErrorHtml(err, 'AI 추천을 불러오지 못했습니다.') : `<span class="text-rose-600 font-bold">AI 추천을 불러오지 못했습니다. (${escapeHtml(err?.message || '오류')})</span>`;
    }
  } finally {
    if (btn && typeof ensureAiButtonPill === 'function') ensureAiButtonPill(btn, '✨ AI 로드맵 추천', true); else if (btn) { btn.disabled = false; btn.textContent = '✨ AI 로드맵 추천'; }
  }
}


// =========================================================================
// 퀵펜 AI 로드맵 추천 (실제 Gemini API + 체험/미등록 예시 결과 지원)
// =========================================================================
function applyAiKwikpenRecommendation(dose, interval) {
  const d = Number(dose);
  const iv = Number(interval);
  if (!state.kwikpen) return;
  if (Number.isFinite(d) && d > 0) state.kwikpen.targetDose = d;
  if (Number.isFinite(iv) && iv > 0) state.kwikpen.interval = iv;
  saveAll();
  renderStock();
  showToast(`퀵펜 설정에 ${state.kwikpen.targetDose}mg · ${state.kwikpen.interval}일 주기를 적용했습니다!`);
}

async function runKwikpenRoadmapAiRecommend() {
  window.CloudSync?.trackEvent?.('kp_roadmap_ai');
  const ov = typeof getKwikpenOverview === 'function' ? getKwikpenOverview() : null;
  if (!ov || ov.totalRemMg <= 0) {
    showToast('개봉 중인 퀵펜 또는 미개봉 퀵펜 재고를 먼저 입력해 주세요.', 'error');
    return;
  }

  const kp = state.kwikpen || {};
  const btn = document.getElementById('btn-kp-roadmap-ai');
  const box = document.getElementById('kp-roadmap-ai-box');
  if (btn) { btn.disabled = true; btn.textContent = '✨ 설계 중...'; }
  if (box) {
    box.classList.remove('hidden');
    box.innerHTML = '<span class="text-indigo-700 font-bold">✨ 퀵펜 잔량·개봉 30일 기한과 목표에 맞춰 AI 로드맵을 설계 중입니다...</span>';
  }

  try {
    const goalKey = document.getElementById('kp-roadmap-ai-goal-select')?.value || 'balanced';
    const goalLabelMap = {
      balanced: '균형 감량 (속도와 내약성의 균형)',
      fast: '빠른 감량 (부작용이 적다는 전제로 적극적 감량 속도)',
      gentle: '부작용 최소화 · 완만한 적응 (표준 7일 이상 안정 위주)',
      save: '재고 장기 절약 (보유 퀵펜을 최대한 오래 나눠 쓰며 감량/유지)',
      maintain: '유지 · 테이퍼링 (서서히 간격을 늘려 마무리)'
    };
    const desiredGoalTxt = goalLabelMap[goalKey] || goalLabelMap.balanced;
    const basePenDose = Number(ov.ap?.penDose || kp.penDose || 5);
    const curTarget = Number(kp.targetDose || basePenDose || 5);
    const curInterval = Number(kp.interval || 7);

    const stockDescParts = [];
    if (ov.ap) {
      stockDescParts.push(`개봉 중 ${ov.ap.penDose}mg 퀵펜(잔여 ${ov.activeRemMg}mg, 개봉일 ${ov.ap.openedDate}, 30일 기한까지 ${ov.daysLeft30 != null ? `${ov.daysLeft30}일 남음` : '미확인'})`);
    }
    const unopenedParts = [];
    DOSES.forEach(d => {
      const cnt = Number(kp.stock?.[String(d)] || 0);
      if (cnt > 0) unopenedParts.push(`${d}mg × ${cnt}개`);
    });
    if (unopenedParts.length > 0) {
      stockDescParts.push(`미개봉 예비 퀵펜(${unopenedParts.join(', ')})`);
    }
    const stockSummary = stockDescParts.join(' + ');

    const isDemoOrNoKey = (typeof isDemoModeActive === 'function' && isDemoModeActive()) || (typeof hasSharedGeminiKey === 'function' && !hasSharedGeminiKey());
    let parsed = null;

    if (isDemoOrNoKey) {
      const ivByGoal = { balanced: 7, fast: 5, gentle: 7, save: 10, maintain: 10 };
      const recIv = ivByGoal[goalKey] || 7;
      const recDose = goalKey === 'save' ? Math.max(2.5, Number((curTarget * 0.75).toFixed(1))) : curTarget;
      const activeShots = ov.ap && ov.activeRemMg > 0 ? Math.max(1, Math.floor(ov.activeRemMg / recDose)) : 0;
      const unopenedShots = ov.unopenedMg > 0 ? Math.floor(ov.unopenedMg / recDose) : 0;

      const sampleStages = [];
      if (activeShots > 0) {
        sampleStages.push({
          title: `개봉 ${ov.ap.penDose}mg 잔여 소진`,
          penDose: Number(ov.ap.penDose),
          dose: recDose,
          interval: recIv,
          shots: activeShots
        });
      }
      if (unopenedShots > 0) {
        const lastIv = goalKey === 'maintain' ? 14 : recIv;
        sampleStages.push({
          title: goalKey === 'maintain' ? '예비 퀵펜 유지·연장' : '예비 퀵펜 이어가기',
          penDose: basePenDose,
          dose: recDose,
          interval: lastIv,
          shots: unopenedShots
        });
      }
      const goalTitleMap = {
        balanced: '퀵펜 균형 감량 로드맵',
        fast: '퀵펜 집중 감량 로드맵',
        gentle: '퀵펜 완만 적응 로드맵',
        save: '퀵펜 장기 절약 로드맵',
        maintain: '퀵펜 유지 · 테이퍼링 로드맵'
      };
      parsed = {
        __isSample: true,
        summaryTitle: goalTitleMap[goalKey] || goalTitleMap.balanced,
        recommendedDose: recDose,
        recommendedInterval: recIv,
        reason: `${stockSummary} 기준으로 선택하신 목표(${desiredGoalTxt.split(' (')[0]})에 맞춘 예시 퀵펜 일정입니다.`,
        cautions: [
          ov.ap && ov.daysLeft30 != null
            ? `개봉 중인 ${ov.ap.penDose}mg 퀵펜은 30일 사용 기한(${ov.expiryDate}, ${ov.daysLeft30}일 남음)을 먼저 확인하세요.`
            : '개봉 후에는 30일 사용 기한과 냉장/보관 온도를 함께 관리해 주세요.',
          '실제 투약 기록·부작용·식욕 점수까지 반영한 실시간 AI 설계는 무료 API 키 등록 후 이용할 수 있어요.'
        ],
        stages: sampleStages
      };
    } else {
      const allBody = typeof getSortedBodyLogs === 'function' ? getSortedBodyLogs() : [];
      const latestW = allBody.length > 0 ? Number(allBody[allBody.length - 1].weight) : null;
      const firstW = allBody.length > 0 ? Number(allBody[0].weight) : null;
      const bodySummary = allBody.length >= 2
        ? `총 ${allBody.length}회 측정, ${firstW}kg → ${latestW}kg (${(latestW - firstW).toFixed(1)}kg)`
        : (latestW != null ? `현재 체중 ${latestW}kg` : '기록 없음');

      const prompt = `당신은 마운자로 퀵펜(KwikPen) 데이터 분석 도우미입니다. 의학적 처방이 아닌 **참고용 퀵펜 소진 단계표**를 설계하세요.
[사용자 희망 목표]
- ${desiredGoalTxt}

[현재 퀵펜 상태]
- 보유 퀵펜: ${stockSummary}
- 총 잔여 약물량: ${ov.totalRemMg}mg (골든도즈 포함: ${kp.includeGoldenDose ? '예' : '아니오'})
- 현재 설정: 1회 ${curTarget}mg / ${curInterval}일 주기
- 체중 추세: ${bodySummary}

[설계 규칙]
1. 개봉 퀵펜이 있다면 첫 단계에서 잔여량을 우선 소진하도록 구성하세요.
2. 각 단계의 dose * shots 합계는 총 잔여 약물량(${ov.totalRemMg}mg)을 넘지 않아야 합니다.
3. interval은 5, 6, 7, 10, 14일 위주로 무리 없는 간격을 사용하세요.

반드시 순수 JSON으로만 응답하세요:
{
  "summaryTitle": "짧은 퀵펜 전략명",
  "recommendedDose": ${curTarget},
  "recommendedInterval": ${curInterval},
  "reason": "잔량·30일 기한·목표를 근거로 2문장 설명 (한국어 존댓말)",
  "cautions": ["주의점 1", "주의점 2"],
  "stages": [
    { "title": "단계 이름", "penDose": ${basePenDose}, "dose": ${curTarget}, "interval": 7, "shots": 2 }
  ]
}`;
      const resObj = typeof callGeminiAPI === 'function'
        ? await callGeminiAPI({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' }
          })
        : null;
      const rawText = (typeof resObj === 'string'
        ? resObj
        : (resObj?.text || resObj?.candidates?.[0]?.content?.parts?.[0]?.text || '')).trim();
      if (!rawText) throw new Error('응답이 비어 있습니다.');
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);
    }

    const stages = Array.isArray(parsed.stages) ? parsed.stages.filter(s => Number(s.dose) > 0 && Number(s.shots) > 0) : [];
    if (stages.length === 0) throw new Error('유효한 퀵펜 단계를 생성하지 못했습니다.');
    pendingKwikpenRoadmapStages = stages.map(s => ({ ...s, penDose: Number(s.penDose || basePenDose) }));

    const titleTxt = escapeHtml(parsed.summaryTitle || 'AI 퀵펜 맞춤 로드맵');
    const reasonTxt = escapeHtml(parsed.reason || '');
    const cautions = Array.isArray(parsed.cautions) ? parsed.cautions.slice(0, 3) : [];
    const totalShots = stages.reduce((s, st) => s + Number(st.shots || 0), 0);
    const totalDays = Math.round(stages.reduce((s, st) => s + Number(st.interval || 7) * Number(st.shots || 0), 0));
    const recDose = Number(parsed.recommendedDose || curTarget);
    const recIv = Number(parsed.recommendedInterval || curInterval);

    const allInjSorted = typeof getSortedInjections === 'function' ? getSortedInjections() : [];
    let cursorTs = allInjSorted.length > 0
      ? getInjTimestamp(allInjSorted[allInjSorted.length - 1])
      : new Date(`${getTodayStr()}T18:00:00`).getTime();
    const nextSchedKw = (allInjSorted.length > 0 && typeof getNextInjectionSchedule === 'function')
      ? getNextInjectionSchedule(allInjSorted)
      : null;
    let firstSchedTsKw = nextSchedKw?.date
      ? new Date(`${nextSchedKw.date}T${nextSchedKw.time || '18:00'}:00`).getTime()
      : null;
    if (state.roadmapSource === 'both' && typeof computePenRoadmap === 'function') {
      const rmPfAi = computePenRoadmap(allInjSorted);
      if (rmPfAi?.schedule?.length) {
        const lastEvAi = rmPfAi.schedule[rmPfAi.schedule.length - 1];
        firstSchedTsKw = lastEvAi.ts + Number(lastEvAi.interval || 7) * 86400000;
        cursorTs = lastEvAi.ts;
      }
    }
    const fmtDatePreview = (ts) => {
      const dt = new Date(ts);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    };

    const stagesPreviewHtml = stages.map((st, idx) => {
      const pDose = Number(st.penDose || basePenDose);
      const dMg = Number(st.dose);
      const iv = Number(st.interval || 7);
      const cnt = Number(st.shots);
      const clicks = Math.round((dMg / pDose) * 60);
      const firstTs = (idx === 0 && firstSchedTsKw && !isNaN(firstSchedTsKw))
        ? firstSchedTsKw
        : cursorTs + iv * 86400000;
      const lastTs = firstTs + (cnt - 1) * iv * 86400000;
      const stageDays = Math.round(cnt * iv);
      cursorTs = lastTs;
      const r = Math.pow(0.5, iv / 5);
      const steadyPeak = dMg / (1 - r);
      const steadyTrough = steadyPeak * r;
      const weeklyEq = dMg * (7 / iv);
      const overExpiry = idx === 0 && ov.ap && ov.expiryDate && fmtDatePreview(lastTs) > ov.expiryDate;
      return `
      <div class="bg-white rounded-xl border ${overExpiry ? 'border-rose-200' : 'border-indigo-100'} px-3.5 py-2.5 text-xs space-y-0.5">
        <div class="flex items-center justify-between gap-2">
          <div class="font-extrabold text-slate-900">
            <span class="text-indigo-700">${idx + 1}단계</span> · ${escapeHtml(st.title || `${dMg}mg 투여`)}
            <span class="text-[11px] font-bold text-slate-400 ml-1">(${pDose}mg 펜 · ${dMg}mg · ${clicks}클릭 · ${iv}일)</span>
          </div>
          <span class="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-extrabold shrink-0">${cnt}회</span>
        </div>
        <div class="text-[11px] font-semibold text-slate-700 tabular-nums">${fmtDatePreview(firstTs)} ~ ${fmtDatePreview(lastTs)} (${stageDays}일)${overExpiry ? ' <span class="text-rose-600 font-extrabold">· 30일 기한 초과 주의</span>' : ''}</div>
        <div class="text-[10px] text-slate-500 tabular-nums">안정기 ${steadyTrough.toFixed(2)} ~ ${steadyPeak.toFixed(2)}mg (주간 환산 ${weeklyEq.toFixed(2)}mg)</div>
      </div>`;
    }).join('');

    const cautionHtml = cautions.length > 0
      ? `<ul class="list-disc list-inside space-y-0.5 text-slate-600 mt-2 text-[11px]">${cautions.map(c => `<li>${escapeHtml(c)}</li>`).join('')}</ul>`
      : '';

    if (box) {
      box.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div class="flex items-center gap-2">
            ${parsed.__isSample ? '<span class="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-extrabold">예시 결과</span>' : ''}
            <span class="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-extrabold">🤖 ${titleTxt}</span>
            <span class="text-[10px] font-bold text-slate-500">총 ${totalShots}회 · 약 ${totalDays}일</span>
          </div>
          <button type="button" onclick="document.getElementById('kp-roadmap-ai-box')?.classList.add('hidden')" class="text-[11px] font-bold text-slate-400 hover:text-slate-600">닫기</button>
        </div>
        <p class="text-slate-800 font-semibold leading-relaxed mb-2">${reasonTxt}</p>
        <div class="space-y-1.5">${stagesPreviewHtml}</div>
        ${cautionHtml}
        <div class="mt-3 pt-2.5 border-t border-indigo-200/70 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[10px] text-slate-500">${parsed.__isSample ? 'Google 무료 등급 · 카드 불필요 · 내 브라우저에만 저장' : '※ 실제 용량 증감·투여 간격 변경은 반드시 처방 의료진과 상의하세요.'}</span>
            ${parsed.__isSample ? `<button type="button" onclick="if(typeof openMealApiSettings==='function')openMealApiSettings();" class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold whitespace-nowrap">무료 API 키 등록 →</button>` : ''}
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" onclick="applyKwikpenCustomRoadmap()" class="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs transition-colors whitespace-nowrap">
              ✅ 퀵펜 맞춤 단계 적용하기
            </button>
            <button type="button" onclick="openIcsModal('kwikpen_roadmap')" class="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold transition-colors whitespace-nowrap">
              📅 캘린더 등록 (.ics)
            </button>
          </div>
        </div>`;
    }
  } catch (err) {
    if (box) {
      box.innerHTML = (typeof formatGeminiErrorHtml === 'function') ? formatGeminiErrorHtml(err, '퀵펜 AI 추천을 불러오지 못했습니다.') : `<span class="text-rose-600 font-bold">퀵펜 AI 추천을 불러오지 못했습니다. (${escapeHtml(err?.message || '오류')})</span>`;
    }
  } finally {
    if (btn && typeof ensureAiButtonPill === 'function') ensureAiButtonPill(btn, '✨ AI 로드맵 추천', true); else if (btn) { btn.disabled = false; btn.textContent = '✨ AI 로드맵 추천'; }
  }
}

function quickAddCustomPenStock() {
  const raw = parseInt(document.getElementById('stock-custom-qty')?.value || '', 10);
  if (isNaN(raw) || raw < 1) {
    if (typeof showToast === 'function') showToast('추가할 개수를 1 이상 입력해 주세요.', 'error');
    return;
  }
  const qty = Math.min(999, raw);
  quickAddPenStock(qty);
  const el = document.getElementById('stock-custom-qty');
  if (el) el.value = '';
}
