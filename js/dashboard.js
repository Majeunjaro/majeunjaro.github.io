function setTimelineRange(r) { state.timelineRange = r; renderDashboard(); }

// =========================================================================
// 마즌자로 · 대시보드 모듈 (js/dashboard.js)
// 오늘의 농도 · 일별 스크롤 · 권장 부위 · 퀵펜 진행 카드 · 식욕/부작용 농도 분석 · 수분/단백질/공복 · 타임라인 차트
// =========================================================================

function setInspectDate(dateStr) {
  if (!dateStr) return;
  state.inspectDate = dateStr;
  renderDashboard();
}

function shiftInspectDate(delta) {
  state.inspectDate = addDays(state.inspectDate, delta);
  renderDashboard();
}

// =========================================================================
// 식욕 억제 점수 (1~5점) & 마지노선 농도 분석
// =========================================================================
function setAppetiteScore(score) {
  const d = state.inspectDate;
  if (state.appetiteLogs[d] === score) {
    delete state.appetiteLogs[d];
    saveAll();
    renderDashboard();
    showToast(`${formatShortDate(d)} 식욕 점수를 취소했습니다.`);
    return;
  }
  state.appetiteLogs[d] = score;
  saveAll();
  renderDashboard();
  const meta = APPETITE_SCORES.find(x => x.score === score);
  showToast(`${formatShortDate(d)} 식욕 억제 ${score}점(${meta.label}) 기록 완료!`);
}

function renderAppetiteCard(sortedInj, projInj, today) {
  const d = state.inspectDate;
  const conc = d > today ? calcConcOnDate(projInj, d, true) : calcConcOnDate(sortedInj, d, true);
  const curScore = state.appetiteLogs[d] || null;
  document.getElementById('appetite-date-label').textContent = d === today ? '오늘' : `${formatShortDate(d)} (${getDayKor(d)})`;
  document.getElementById('appetite-conc-label').textContent = `${conc.toFixed(2)}mg`;

  const entries = Object.entries(state.appetiteLogs || {})
    .filter(([, sc]) => sc >= 1 && sc <= 5)
    .map(([dateStr, score]) => ({ date: dateStr, score, conc: calcConcOnDate(sortedInj, dateStr, true) }));
  document.getElementById('appetite-count-badge').textContent = `누적 ${entries.length}일 기록`;

  document.getElementById('appetite-score-buttons').innerHTML = APPETITE_SCORES.map(item => `
    <button type="button" onclick="setAppetiteScore(${item.score})" class="flex flex-col items-center justify-center py-2.5 px-1 rounded-xl border transition-all ${
      curScore === item.score
        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm scale-[1.02]'
        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50/60'
    }">
      <span class="text-base leading-none">${item.emoji}</span>
      <span class="text-xs font-extrabold mt-1">${item.score}점</span>
      <span class="text-[10px] font-semibold mt-0.5 ${curScore === item.score ? 'text-indigo-100' : 'text-slate-500'}">${item.label}</span>
    </button>`).join('');

  const box = document.getElementById('appetite-analysis-box');
  const valid = entries.filter(e => e.conc > 0);
  if (valid.length < 3) {
    box.innerHTML = `<div>식욕 억제 점수를 <strong>${3 - valid.length}일 더</strong> 기록하면(투약 기록 포함), 내 몸의 <strong>입터짐 마지노선 농도(mg)</strong>를 자동으로 분석해 드립니다.</div>`;
    return;
  }
  const low = valid.filter(e => e.score <= 2);
  const high = valid.filter(e => e.score >= 4);
  const avgOf = arr => arr.length ? arr.reduce((s, x) => s + x.conc, 0) / arr.length : null;
  const lowAvg = avgOf(low), highAvg = avgOf(high);

  if (lowAvg !== null && highAvg !== null) {
    const th = ((lowAvg + highAvg) / 2).toFixed(1);
    box.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">
        <span class="font-extrabold text-indigo-800">🎯 내 식욕 억제 마지노선: 약 ${th} mg</span>
        <span class="text-[11px] font-bold text-slate-500">허기 평균 ${lowAvg.toFixed(1)}mg · 잘 잡힘 평균 ${highAvg.toFixed(1)}mg</span>
      </div>
      <p class="text-[11px] text-slate-600">체내 농도가 <strong>${th}mg</strong> 아래로 떨어지면 식욕이 살아나는 패턴입니다.</p>`;
  } else if (highAvg !== null) {
    box.innerHTML = `<div class="font-extrabold text-emerald-700">✅ 현재까지 식욕 억제 매우 양호 (평균 ${highAvg.toFixed(1)}mg)</div>`;
  } else if (lowAvg !== null) {
    box.innerHTML = `<div class="font-extrabold text-rose-700">⚠️ 최근 식욕 억제 부족 신호 (${Math.max(...low.map(e => e.conc)).toFixed(1)}mg 이하에서 허기 발생)</div>`;
  } else {
    box.innerHTML = `<div>보통(3점) 위주로 기록 중입니다.</div>`;
  }
}

// =========================================================================
// [4-2] 위장 부작용 · 컨디션 빠른 체크 & 체내 농도 상한선 상관관계 분석
// =========================================================================
function toggleSideEffect(effectId) {
  const d = state.inspectDate || getTodayStr();
  if (!state.sideEffectLogs || typeof state.sideEffectLogs !== 'object') state.sideEffectLogs = {};
  const cur = Array.isArray(state.sideEffectLogs[d]) ? [...state.sideEffectLogs[d]] : [];
  const idx = cur.indexOf(effectId);
  const meta = SIDE_EFFECT_OPTIONS.find(x => x.id === effectId);

  if (idx >= 0) {
    cur.splice(idx, 1);
    if (cur.length === 0) delete state.sideEffectLogs[d];
    else state.sideEffectLogs[d] = cur;
    saveAll();
    renderDashboard();
    showToast(`${formatShortDate(d)} ${meta ? meta.label : '부작용'} 체크를 해제했습니다.`);
  } else {
    cur.push(effectId);
    state.sideEffectLogs[d] = cur;
    saveAll();
    renderDashboard();
    showToast(`${formatShortDate(d)} ${meta ? `${meta.emoji} ${meta.label}` : '부작용'} 기록 완료!`);
  }
}

function renderSideEffectSection(sortedInj) {
  const btnWrap = document.getElementById('side-effect-buttons');
  const analysisBox = document.getElementById('side-effect-analysis-box');
  const countBadge = document.getElementById('side-effect-count-badge');
  if (!btnWrap || !analysisBox || !countBadge) return;

  const d = state.inspectDate || getTodayStr();
  const curList = Array.isArray(state.sideEffectLogs?.[d]) ? state.sideEffectLogs[d] : [];

  btnWrap.innerHTML = SIDE_EFFECT_OPTIONS.map(opt => {
    const active = curList.includes(opt.id);
    return `
      <button type="button" onclick="toggleSideEffect('${opt.id}')" class="flex items-center justify-center gap-1 py-2 px-2 rounded-xl border text-xs font-bold transition-all ${
        active
          ? 'bg-rose-600 text-white border-rose-600 shadow-xs scale-[1.02]'
          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-rose-50/70'
      }">
        <span>${opt.emoji}</span>
        <span>${opt.label}</span>
      </button>`;
  }).join('');

  const entries = Object.entries(state.sideEffectLogs || {})
    .filter(([, arr]) => Array.isArray(arr) && arr.length > 0)
    .map(([dateStr, effects]) => ({
      date: dateStr,
      effects,
      conc: calcConcOnDate(sortedInj, dateStr, true)
    }));

  countBadge.textContent = `누적 ${entries.length}일 기록`;

  const valid = entries.filter(e => e.conc > 0);
  if (valid.length < 2) {
    analysisBox.innerHTML = `<div>위장 부작용을 <strong>${2 - valid.length}일 더</strong> 체크해 두시면(투약 기록 포함), <strong>내 몸에서 부작용이 주로 나타나는 체내 농도 상한선(mg)</strong>을 자동으로 분석해 드립니다.</div>`;
    return;
  }

  const freqMap = {};
  valid.forEach(e => e.effects.forEach(id => { freqMap[id] = (freqMap[id] || 0) + 1; }));
  const topEffects = Object.entries(freqMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([id, cnt]) => {
      const m = SIDE_EFFECT_OPTIONS.find(x => x.id === id);
      return m ? `${m.emoji}${m.label} ${cnt}회` : `${id} ${cnt}회`;
    })
    .join(' · ');

  const concs = valid.map(e => e.conc);
  const minConc = Math.min(...concs);
  const avgConc = concs.reduce((a, b) => a + b, 0) / concs.length;

  const giEntries = valid.filter(e => e.effects.includes('nausea') || e.effects.includes('heartburn'));
  const giAvg = giEntries.length > 0
    ? giEntries.reduce((s, e) => s + e.conc, 0) / giEntries.length
    : null;

  analysisBox.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">
      <span class="font-extrabold text-rose-800">⚠️ 내 부작용 주의 농도 구간: 약 ${minConc.toFixed(1)} ~ ${avgConc.toFixed(1)} mg 이상</span>
      <span class="text-[11px] font-bold text-slate-500">주요 증상: ${escapeHtml(topEffects)}</span>
    </div>
    <p class="text-[11px] text-slate-600 leading-relaxed">
      체내 농도가 <strong>${avgConc.toFixed(1)}mg</strong> 부근에 도달할 때 부작용 체크 빈도가 높습니다.${giAvg !== null ? ` 특히 울렁거림·속쓰림은 평균 <strong>${giAvg.toFixed(1)}mg</strong>에서 나타났습니다.` : ''} 증량이나 5일 주기 전환 시 참고하시고, 증상이 심할 경우 반드시 의료진과 상의하세요.
    </p>`;
}

// =========================================================================
// 데일리 수분 · 단백질 · 공복 타이머 (체중 비례 권장 목표 + 체성분 연동)
// =========================================================================
function adjustWater(deltaMl) {
  const d = state.inspectDate || getTodayStr();
  const h = getHabitForDate(d);
  const next = Math.max(0, Math.min(8000, h.water + deltaMl));
  state.dailyHabits[d] = { ...h, water: next };
  saveAll();
  renderDailyHabitWidget();
  if (typeof renderMealsSection === 'function') renderMealsSection();
  if (deltaMl > 0) showToast(`💧 수분 +${deltaMl}mL 기록 (누적 ${next.toLocaleString()}mL · 체성분 기록에 연동됨)`);
}

function adjustProtein(deltaG) {
  const d = state.inspectDate || getTodayStr();
  const h = getHabitForDate(d);
  const next = Math.max(0, Math.min(400, h.protein + deltaG));
  state.dailyHabits[d] = { ...h, protein: next };
  saveAll();
  renderDailyHabitWidget();
  if (deltaG > 0) showToast(`🥩 단백질 +${deltaG}g 기록 (누적 ${next}g · 체성분 기록에 연동됨)`);
}

const FASTING_PRESET_HOURS = [16, 18, 23, 24, 36, 48];
const FASTING_STAGES = [
  { id: 'digest', min: 0, max: 4, range: '0~4시간', title: '소화 · 혈당 상승 참고 구간', desc: '식사 후 탄수화물과 영양이 소화·흡수되며 혈당과 인슐린이 올라가는 시기입니다.' },
  { id: 'settle', min: 4, max: 12, range: '4~12시간', title: '혈당 · 인슐린 안정 참고 구간', desc: '소화가 마무리되며 혈당과 인슐린 수치가 서서히 내려와 안정되는 시기입니다.' },
  { id: 'fat', min: 12, max: 16, range: '12~16시간', title: '지방 연소 시작 참고 구간', desc: '저장된 글리코겐 사용이 줄고 지방산을 에너지로 쓰기 시작하는 참고 구간입니다.' },
  { id: 'visceral', min: 16, max: 24, range: '16~24시간', title: '내장지방 · 간 지방 대사 참고 구간', desc: '지방 대사 비중이 커지는 시기이며 수분·전해질 보충이 특히 중요해집니다.' },
  { id: 'autophagy', min: 24, max: Infinity, range: '24시간+', title: '세포 정리(자가포식) 참고 구간', desc: '일반 생리학 문헌에서 오래된 세포 구성 성분의 재활용 활동이 주목되는 참고 구간입니다.' },
];

function getFastingStage(elapsedHours) {
  const h = Math.max(0, Number(elapsedHours) || 0);
  return FASTING_STAGES.find(s => h >= s.min && h < s.max) || FASTING_STAGES[0];
}

function setFastingGoal(hours) {
  const clamped = Math.max(1, Math.min(999, Math.round(Number(hours) || 16)));
  state.fasting = { ...(state.fasting || {}), goalHours: clamped };
  saveAll();
  renderDailyHabitWidget();
  if (typeof savePushPrefsAndSync === 'function') savePushPrefsAndSync(true);
}

let __mjFastingEditingGoal = false;

function toggleFastingGoalPicker() {
  const customRow = document.getElementById('fasting-custom-row');
  const customInp = document.getElementById('fasting-custom-input');
  const curGoal = Math.max(1, Math.min(999, Number(state?.fasting?.goalHours || 16)));
  const isCustom = !FASTING_PRESET_HOURS.includes(curGoal);

  if (!state?.fasting?.active) {
    // 대기 중 배지 탭: 커스텀 입력창 바로 토글 (onchange 안 먹는 버그 방지)
    if (customRow) {
      const opening = customRow.classList.contains('hidden');
      customRow.classList.toggle('hidden', !opening);
      if (opening && customInp) {
        customInp.value = String(curGoal);
        customInp.focus();
      }
    }
    return;
  }
  __mjFastingEditingGoal = !__mjFastingEditingGoal;
  renderDailyHabitWidget();
  if (__mjFastingEditingGoal && isCustom && customRow) {
    customRow.classList.remove('hidden');
    if (customInp) {
      customInp.value = String(curGoal);
      customInp.focus();
    }
  } else if (!__mjFastingEditingGoal && customRow) {
    customRow.classList.add('hidden');
  }
}

function onFastingGoalSelectChange(val) {
  const customRow = document.getElementById('fasting-custom-row');
  const customInp = document.getElementById('fasting-custom-input');
  if (val === 'custom') {
    if (customRow) customRow.classList.remove('hidden');
    if (customInp) {
      customInp.value = String(state.fasting?.goalHours || 20);
      customInp.focus();
    }
    return;
  }
  if (customRow) customRow.classList.add('hidden');
  __mjFastingEditingGoal = false;
  setFastingGoal(Number(val) || 16);
}

function applyCustomFastingGoal() {
  const customInp = document.getElementById('fasting-custom-input');
  const raw = Number(customInp?.value || 0);
  if (!Number.isFinite(raw) || raw < 1 || raw > 999) {
    if (typeof showToast === 'function') showToast('1~999시간 사이로 입력해 주세요.', 'error');
    return;
  }
  __mjFastingEditingGoal = false;
  setFastingGoal(Math.round(raw));
  document.getElementById('fasting-custom-row')?.classList.add('hidden');
  if (typeof showToast === 'function') showToast(`⏱️ 공복 목표를 ${Math.round(raw)}시간으로 설정했습니다.`);
}

const FASTING_SEC_KEY = 'mj_fasting_show_sec_v1';
const FASTING_NO_PROMPT_KEY = 'mj_fasting_skip_start_modal_v1';
let __mjFastingSecTimer = null;

function isFastingShowSeconds() {
  try { return localStorage.getItem(FASTING_SEC_KEY) === '1'; } catch (_) { return false; }
}

function setFastingShowSeconds(on) {
  try { localStorage.setItem(FASTING_SEC_KEY, on ? '1' : '0'); } catch (_) {}
  syncFastingSecondTicker();
}

function toggleFastingSeconds() {
  const next = !isFastingShowSeconds();
  setFastingShowSeconds(next);
  renderDailyHabitWidget();
  if (typeof showToast === 'function') showToast(next ? '⏱️ 초 단위 표시를 켰어요.' : '⏱️ 분 단위 표시로 바꿨어요.');
}

function syncFastingSecondTicker() {
  if (__mjFastingSecTimer) {
    clearInterval(__mjFastingSecTimer);
    __mjFastingSecTimer = null;
  }
  const active = Boolean(state?.fasting?.active && state?.fasting?.startTs);
  if (!active || !isFastingShowSeconds()) return;
  __mjFastingSecTimer = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (state?.activeTab !== 'dashboard') return;
    if (!state?.fasting?.active) { syncFastingSecondTicker(); return; }
    renderDailyHabitWidget();
  }, 1000);
}

function isPushCurrentlyEnabled() {
  try {
    if (typeof loadPushPrefs !== 'function' || !('Notification' in window)) return false;
    return Notification.permission === 'granted' && Boolean(loadPushPrefs().enabled);
  } catch (_) {
    return false;
  }
}

function startFastingNow() {
  const f = state.fasting || { goalHours: 16 };
  state.fasting = { active: true, startTs: Date.now(), goalHours: f.goalHours || 16 };
  saveAll();
  renderDailyHabitWidget();
  syncFastingSecondTicker();
  if (typeof savePushPrefsAndSync === 'function') savePushPrefsAndSync(true);
  showToast(`⏱️ 공복 타이머를 시작했습니다 (목표 ${state.fasting.goalHours}시간).`);
}

function openFastingStartModal() {
  const modal = document.getElementById('fasting-start-modal');
  if (!modal) { startFastingNow(); return; }
  const secChk = document.getElementById('fsm-opt-seconds');
  if (secChk) secChk.checked = isFastingShowSeconds();
  const pushChk = document.getElementById('fsm-opt-push');
  if (pushChk) pushChk.checked = true;
  const skipChk = document.getElementById('fsm-opt-dont-ask');
  if (skipChk) skipChk.checked = false;
  modal.classList.remove('hidden');
}

function closeFastingStartModal() {
  document.getElementById('fasting-start-modal')?.classList.add('hidden');
}

async function confirmFastingStartModal() {
  const wantPush = Boolean(document.getElementById('fsm-opt-push')?.checked);
  const wantSec = Boolean(document.getElementById('fsm-opt-seconds')?.checked);
  const dontAsk = Boolean(document.getElementById('fsm-opt-dont-ask')?.checked);
  if (dontAsk) {
    try { localStorage.setItem(FASTING_NO_PROMPT_KEY, '1'); } catch (_) {}
  }
  setFastingShowSeconds(wantSec);
  closeFastingStartModal();
  startFastingNow();
  if (wantPush && !isPushCurrentlyEnabled() && typeof togglePushSubscription === 'function') {
    await togglePushSubscription();
  }
}

function toggleFastingTimer() {
  const f = state.fasting || { active: false, startTs: null, goalHours: 16 };
  if (f.active) {
    const hrsNum = f.startTs ? Number(((Date.now() - f.startTs) / 3600000).toFixed(1)) : 0;
    const today = getTodayStr();
    const prevH = getHabitForDate(today);
    state.dailyHabits[today] = { ...prevH, fastingHours: Math.max(prevH.fastingHours || 0, hrsNum) };
    state.fasting = { active: false, startTs: null, goalHours: f.goalHours || 16 };
    saveAll();
    syncFastingSecondTicker();
    renderDailyHabitWidget();
    if (typeof savePushPrefsAndSync === 'function') savePushPrefsAndSync(true);
    showToast(`⏱️ 공복 종료! 총 ${hrsNum.toFixed(1)}시간 공복이 체성분 기록에 반영되었습니다.`);
  } else {
    let skip = false;
    try { skip = localStorage.getItem(FASTING_NO_PROMPT_KEY) === '1'; } catch (_) {}
    if (!skip && !isPushCurrentlyEnabled()) {
      openFastingStartModal();
      return;
    }
    startFastingNow();
  }
}

function renderDailyHabitWidget() {
  const today = getTodayStr();
  const d = state.inspectDate || today;
  const h = getHabitForDate(d);
  const goals = getRecommendedHabitGoals(d);

  // Legacy duplicate card elements (safely guarded if removed from DOM)
  const hBadge = document.getElementById('habit-date-badge');
  if (hBadge) hBadge.textContent = d === today ? '오늘 기록' : `${formatShortDate(d)} 기록`;
  const hWaterText = document.getElementById('habit-water-text');
  if (hWaterText) hWaterText.textContent = `${h.water.toLocaleString()} / ${goals.waterGoal.toLocaleString()} mL`;
  const hWaterBar = document.getElementById('habit-water-bar');
  if (hWaterBar) hWaterBar.style.width = `${Math.min(100, Math.round((h.water / goals.waterGoal) * 100))}%`;
  const hWaterSub = document.getElementById('habit-water-sub');
  if (hWaterSub) hWaterSub.textContent = goals.refWeight ? `체중 ${goals.refWeight}kg × 30mL 기준 권장` : '체중 입력 시 30mL/kg 자동 계산';
  const hProtText = document.getElementById('habit-protein-text');
  if (hProtText) hProtText.textContent = `${h.protein} / ${goals.proteinGoal} g`;
  const hProtBar = document.getElementById('habit-protein-bar');
  if (hProtBar) hProtBar.style.width = `${Math.min(100, Math.round((h.protein / goals.proteinGoal) * 100))}%`;
  const hProtSub = document.getElementById('habit-protein-sub');
  if (hProtSub) hProtSub.textContent = goals.refWeight ? `체중 ${goals.refWeight}kg × 1.2g 근손실 방어 권장` : '체중 입력 시 1.2g/kg 자동 계산';

  // Standalone fasting timer card
  const f = state.fasting || { active: false, startTs: null, goalHours: 16 };
  const goalH = Math.max(1, Math.min(999, Number(f.goalHours || 16)));
  const sel = document.getElementById('fasting-goal-select');
  if (sel) {
    sel.value = FASTING_PRESET_HOURS.includes(goalH) ? String(goalH) : 'custom';
  }
  const idleTitle = document.getElementById('fasting-idle-title');
  const elText = document.getElementById('fasting-elapsed-text');
  const goalPill = document.getElementById('fasting-goal-pill');
  const etaText = document.getElementById('fasting-eta-text');
  const bar = document.getElementById('fasting-progress-bar');
  const stageBadge = document.getElementById('fasting-stage-badge');
  const activePanel = document.getElementById('fasting-active-panel');
  const btn = document.getElementById('fasting-toggle-btn');
  if (!btn) return;

  if (f.active && f.startTs) {
    if (idleTitle) idleTitle.classList.add('hidden');
    if (elText) elText.classList.remove('hidden');
    if (sel) sel.classList.toggle('hidden', !__mjFastingEditingGoal);
    if (activePanel) activePanel.classList.remove('hidden');
    const diffMs = Math.max(0, Date.now() - f.startTs);
    const elapsedH = diffMs / 3600000;
    const totalMin = Math.floor(diffMs / 60000);
    const pct = Math.min(100, Math.round((elapsedH / goalH) * 100));
    const stage = getFastingStage(elapsedH);
    const endDt = new Date(Number(f.startTs) + goalH * 3600000);
    const endStr = `${endDt.getMonth() + 1}/${endDt.getDate()} ${String(endDt.getHours()).padStart(2, '0')}:${String(endDt.getMinutes()).padStart(2, '0')}`;
    const showSec = isFastingShowSeconds();
    const totalSec = Math.floor(diffMs / 1000);
    if (elText) {
      elText.textContent = showSec
        ? `${Math.floor(totalSec / 3600)}시간 ${String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0')}분 ${String(totalSec % 60).padStart(2, '0')}초`
        : `${Math.floor(totalMin / 60)}시간 ${String(totalMin % 60).padStart(2, '0')}분`;
    }
    if (goalPill) goalPill.textContent = pct >= 100 ? `${goalH}시간 · 달성` : `${goalH}시간 · ${pct}%`;
    if (etaText) etaText.textContent = pct >= 100 ? '목표 달성' : `~${endStr}`;
    if (bar) {
      bar.style.width = `${pct}%`;
      bar.style.background = pct >= 100
        ? 'linear-gradient(90deg, rgba(16,185,129,0.18), rgba(52,211,153,0.12))'
        : 'linear-gradient(90deg, rgba(245,158,11,0.18), rgba(251,191,36,0.12))';
    }
    if (stageBadge) stageBadge.textContent = `${stage.range} · ${stage.title}`;
    btn.textContent = '종료';
    btn.className = 'min-h-[34px] px-3.5 py-1 rounded-xl bg-amber-50 hover:bg-amber-100 border border-slate-200/90 active:scale-95 text-amber-950 text-[12px] font-extrabold whitespace-nowrap transition-all';
  } else {
    __mjFastingEditingGoal = false;
    if (idleTitle) idleTitle.classList.remove('hidden');
    if (elText) elText.classList.add('hidden');
    if (sel) sel.classList.remove('hidden');
    if (activePanel) activePanel.classList.add('hidden');
    if (goalPill) goalPill.textContent = `${goalH}시간`;
    if (bar) {
      bar.style.width = '0%';
      bar.style.background = 'linear-gradient(90deg, rgba(245,158,11,0.18), rgba(251,191,36,0.12))';
    }
    if (stageBadge) stageBadge.textContent = '0~4시간 · 소화 · 혈당 상승 참고 구간';
    btn.textContent = '시작';
    btn.className = 'min-h-[34px] px-3.5 py-1 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-95 text-white text-[12px] font-extrabold whitespace-nowrap transition-all';
  }
}

function openFastingStageModal() {
  const modal = document.getElementById('fasting-stage-modal');
  const listEl = document.getElementById('fasting-stage-modal-list');
  if (!modal || !listEl) return;
  const f = state.fasting || {};
  const elapsedH = (f.active && f.startTs) ? Math.max(0, (Date.now() - f.startTs) / 3600000) : -1;
  const curStageId = elapsedH >= 0 ? getFastingStage(elapsedH).id : null;
  const goalH = Math.max(1, Math.min(999, Number(f.goalHours || 16)));
  const etaBanner = (f.active && f.startTs) ? (() => {
    const endDt = new Date(Number(f.startTs) + goalH * 3600000);
    const endStr = `${endDt.getMonth() + 1}/${endDt.getDate()} ${String(endDt.getHours()).padStart(2, '0')}:${String(endDt.getMinutes()).padStart(2, '0')}`;
    return `<div class="rounded-xl bg-amber-50/80 border border-amber-200 px-3 py-2 text-[11px] font-bold text-amber-900 flex items-center justify-between"><span>목표 ${goalH}시간 공복 진행 중</span><span class="tabular-nums">종료 예정 ${endStr}</span></div>`;
  })() : '';
  listEl.innerHTML = etaBanner + FASTING_STAGES.map(s => {
    const isCur = s.id === curStageId;
    return `
      <div class="rounded-xl p-3 border transition-colors ${isCur ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-300' : 'bg-slate-50/70 border-slate-200'}">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${isCur ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-700'}">${s.range}</span>
            <span class="text-xs font-extrabold text-slate-900 truncate">${s.title}</span>
          </div>
          ${isCur ? '<span class="text-[10px] font-extrabold text-amber-700 shrink-0">현재 구간</span>' : ''}
        </div>
        <p class="text-[11px] text-slate-600 leading-relaxed mt-1.5">${s.desc}</p>
      </div>`;
  }).join('');
  modal.classList.remove('hidden');
}

function closeFastingStageModal() {
  document.getElementById('fasting-stage-modal')?.classList.add('hidden');
}

// =========================================================================
// 대시보드 권장 부위 & 현재 퀵펜 진행 현황 카드
// =========================================================================
function renderDashboardSiteSummary(sortedInj) {
  const el = document.getElementById('dash-site-summary');
  if (!el) return;
  const recSite = getRecommendedSite(sortedInj);
  const lastSite = getLastInjectionSiteInfo(sortedInj);
  el.innerHTML = `
    <span>🎯 다음 권장 부위: <strong>${escapeHtml(recSite)}</strong></span>
    <span class="text-[10px] font-semibold text-emerald-700">${lastSite ? `직전: ${escapeHtml(lastSite.site)}` : '로테이션 추천'}</span>`;
}

function renderDashboardKwikpenCard() {
  const card = document.getElementById('dash-kwikpen-card');
  if (!card || typeof getKwikpenOverview !== 'function' || typeof calcKwikpenMetrics !== 'function') return;
  const ov = getKwikpenOverview();
  if (!ov.ap && ov.unopenedPens <= 0) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  const kp = state.kwikpen;
  const m = calcKwikpenMetrics(ov.ap ? ov.ap.penDose : kp.penDose, kp.targetDose, kp.interval, kp.includeGoldenDose);
  const pct = ov.ap && ov.ap.totalMg > 0 ? Math.min(100, Math.round((ov.ap.usedMg / ov.ap.totalMg) * 100)) : 0;
  const ddayText = ov.daysLeft30 == null
    ? '개봉 전'
    : ov.daysLeft30 >= 0
      ? `개봉 후 30일 기한 D-${ov.daysLeft30}`
      : `개봉 30일 ${Math.abs(ov.daysLeft30)}일 초과`;

  card.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <span class="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center text-sm font-bold">🔄</span>
        <div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <h3 class="text-sm font-extrabold text-slate-900">현재 퀵펜 진행 현황</h3>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${ov.daysLeft30 != null && ov.daysLeft30 <= 5 ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}">${ddayText}</span>
          </div>
          <p class="text-[11px] text-slate-500 mt-0.5">${
            ov.ap
              ? `${ov.ap.penDose}mg 퀵펜 → 1회 ${kp.targetDose}mg (${m.clicksRounded}클릭) · 잔여 ${ov.activeRemMg}mg (${ov.activeShotsLeft}회분)`
              : `미개봉 퀵펜 ${ov.unopenedPens}개 보유 · 설정 ${kp.targetDose}mg (${m.clicksRounded}클릭)`
          }</p>
        </div>
      </div>
      <button type="button" onclick="openStockKwikpenSection()" class="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold transition-colors">재고/나눠맞기 →</button>
    </div>
    ${ov.ap ? `
      <div class="space-y-1">
        <div class="flex justify-between text-[11px] font-bold">
          <span class="text-slate-600">사용: ${ov.ap.usedMg}mg (${ov.ap.shotsCount || 0}회)</span>
          <span class="text-indigo-700">총량 ${ov.ap.totalMg}mg</span>
        </div>
        <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
          <div class="h-full bg-gradient-to-r from-amber-500 to-indigo-600 rounded-full" style="width:${pct}%"></div>
        </div>
      </div>` : ''}
    <div class="grid grid-cols-2 gap-2.5 pt-1 text-xs">
      <div class="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
        <span class="text-[10px] font-bold text-slate-500 block">총 투약 가능 횟수</span>
        <span class="text-sm font-extrabold text-slate-900">${ov.totalShotsLeft}회분 (총 ${ov.totalRemMg}mg)</span>
      </div>
      <div class="rounded-xl bg-indigo-50/70 border border-indigo-100 p-2.5">
        <span class="text-[10px] font-bold text-indigo-600 block">예상 소진일 (${kp.interval}일 주기)</span>
        <span class="text-sm font-extrabold text-indigo-900">${ov.runoutDate ? `${formatShortDate(ov.runoutDate)} (${ov.totalDaysLeft}일분)` : '재고 추가 필요'}</span>
      </div>
    </div>`;
}

// =========================================================================
// 대시보드 메인 렌더링
// =========================================================================

// =========================================================================
// 초반 대시보드 🚀 빠른 시작 체크리스트 (미등록 항목이 있을 때만 표시)
// =========================================================================

// =========================================================================
// 핵심 가이드 바 접기 / 펼치기 (접으면 앱으로 설치 왼쪽으로 이동)
// =========================================================================
const CORE_GUIDE_COLLAPSE_KEY = 'mj_core_guide_collapsed_v1';

function applyCoreGuideState(animate = false) {
  let collapsed = false;
  try { const _saved = localStorage.getItem(CORE_GUIDE_COLLAPSE_KEY); collapsed = _saved === null ? false : _saved === '1'; } catch (_) { collapsed = true; }
  const card = document.getElementById('core-guide-card');
  const openBtn = document.getElementById('core-guide-open-btn');
  if (card) {
    if (animate && typeof animateMjFold === 'function') animateMjFold(card, !collapsed);
    else card.classList.toggle('hidden', collapsed);
  }
  if (openBtn) openBtn.classList.toggle('hidden', !collapsed);
}

function toggleCoreGuideBar(collapse) {
  try { localStorage.setItem(CORE_GUIDE_COLLAPSE_KEY, collapse ? '1' : '0'); } catch (_) {}
  applyCoreGuideState(true);
}

function getQuickStartStatus() {
  const hasHeight = Number(state.profile?.height || 0) >= 100;
  const hasGoal = Number(state.goalWeight || 0) > 0;
  const hasBody = Array.isArray(state.bodyLogs) && state.bodyLogs.length > 0;
  // 성별(기본값 존재) + 키 입력 + (현재 체중 또는 목표 체중 중 1개)만 해도 완료 처리
  const profileDone = hasHeight && (hasGoal || hasBody);

  const injDone = Array.isArray(state.injections) && state.injections.length > 0;

  const prefilledSum = state.penStock?.byDose && typeof state.penStock.byDose === 'object'
    ? Object.values(state.penStock.byDose).reduce((s, v) => s + (Number(v) || 0), 0) : 0;
  const kpSum = state.kwikpen?.stock && typeof state.kwikpen.stock === 'object'
    ? Object.values(state.kwikpen.stock).reduce((s, v) => s + (Number(v) || 0), 0) : 0;
  const hasActiveKp = Boolean(state.kwikpen?.activePen && state.kwikpen.activePen.dose);
  const stockDone = (prefilledSum > 0) || (kpSum > 0) || hasActiveKp;

  const apiKeyDone = (typeof getStoredGeminiApiKey === 'function')
    ? Boolean(getStoredGeminiApiKey())
    : Boolean((() => { try { return String(localStorage.getItem('mj_custom_gemini_key_v1') || '').trim(); } catch { return ''; } })());

  return { profileDone, injDone, stockDone, apiKeyDone };
}

function promptNextQuickStartStep(justFinishedKey) {
  const isDemo = typeof isDemoModeActive === 'function' && isDemoModeActive();
  if (isDemo || typeof openConfirm !== 'function') return;
  const st = getQuickStartStatus();
  const order = [
    { key: 'profile', done: st.profileDone, title: '내 신체 정보 등록', go: () => openBodyWithProfile() },
    { key: 'inj', done: st.injDone, title: '첫 투약 기록 등록', go: () => switchTab('injections') },
    { key: 'stock', done: st.stockDone, title: '보유 재고 · 퀵펜 등록', go: () => openStockWithAdd() }
  ];
  const next = order.find(it => !it.done && it.key !== justFinishedKey);
  if (!next) { window.__mjFromQuickStart = false; return; }
  openConfirm(
    '다음 단계로 바로 이동할까요? 🚀',
    `방금 단계를 완료했어요!\n홈으로 돌아가지 않고 바로 [${next.title}] 단계로 넘어갈까요?`,
    () => { window.__mjFromQuickStart = true; next.go(); }
  );
}

const QUICKSTART_DISMISS_KEY = 'mj_quickstart_dismissed_v1';

function dismissQuickStartCard() {
  try { localStorage.setItem(QUICKSTART_DISMISS_KEY, '1'); } catch (_) {}
  const wrap = document.getElementById('dash-quickstart-wrap');
  if (wrap) wrap.classList.add('hidden');
}

function renderQuickStartChecklist() {
  const wrap = document.getElementById('dash-quickstart-wrap');
  if (!wrap) return;
  const isDemo = typeof isDemoModeActive === 'function' && isDemoModeActive();
  let dismissed = false;
  try { dismissed = localStorage.getItem(QUICKSTART_DISMISS_KEY) === '1'; } catch (_) {}
  if (isDemo || dismissed) {
    wrap.classList.add('hidden');
    return;
  }

  const { profileDone, injDone, stockDone } = getQuickStartStatus();

  const doneCount = [profileDone, injDone, stockDone].filter(Boolean).length;
  if (doneCount === 3) {
    wrap.classList.add('hidden');
    return;
  }

  const cards = [
    {
      done: profileDone,
      icon: '👤',
      title: '내 신체 정보 등록',
      desc: profileDone ? '성별 · 키 · 체중 입력 완료!' : '성별 · 키 · 현재/목표 체중을 입력하면 BMI와 감량률을 계산해 드려요.',
      cta: '입력하러 가기 →',
      action: "window.__mjFromQuickStart=true; openBodyWithProfile()"
    },
    {
      done: injDone,
      icon: '💉',
      title: '첫 투약 기록 등록',
      desc: injDone ? `${state.injections.length}건 기록 완료!` : '첫 주사일과 용량을 등록하면 오늘의 체내 농도가 바로 계산됩니다.',
      cta: '투약 기록하기 →',
      action: "window.__mjFromQuickStart=true; switchTab('injections')"
    },
    {
      done: stockDone,
      icon: '📦',
      title: '보유 재고 · 퀵펜 등록',
      desc: stockDone ? '보유 재고 등록 완료!' : '프리필드 펜 또는 퀵펜 재고를 넣으면 소진 예정일을 알려드려요.',
      cta: '재고 등록하기 →',
      action: "window.__mjFromQuickStart=true; openStockWithAdd()"
    }
  ];

  wrap.classList.remove('hidden');
  wrap.innerHTML = `
    <div class="rounded-2xl bg-gradient-to-br from-indigo-50 via-white to-violet-50 border border-indigo-200/90 p-3.5 sm:p-4 shadow-xs space-y-3">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-sm font-black text-slate-900">🚀 빠른 시작 체크리스트</span>
          <span class="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-extrabold">${doneCount} / 3 완료</span>
        </div>
        <button type="button" onclick="dismissQuickStartCard()" class="px-2 py-0.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 text-xs font-extrabold" title="체크리스트 숨기기">✕</button>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
        ${cards.map(c => c.done ? `
          <div class="min-h-[96px] sm:min-h-[116px] rounded-xl bg-emerald-50/80 border border-emerald-200 p-3.5 flex flex-col justify-between">
            <div class="flex items-start justify-between gap-2">
              <span class="text-lg leading-none">${c.icon}</span>
              <span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-extrabold">완료 ✓</span>
            </div>
            <div>
              <div class="text-sm font-extrabold text-emerald-900">${c.title}</div>
              <div class="text-[11px] font-semibold text-emerald-700 mt-0.5">${c.desc}</div>
            </div>
          </div>` : `
          <button type="button" onclick="${c.action}" class="text-left min-h-[96px] sm:min-h-[116px] rounded-xl bg-white hover:bg-indigo-50/50 border border-slate-200 hover:border-indigo-300 p-3.5 shadow-xs transition-all flex flex-col justify-between group">
            <div class="flex items-start justify-between gap-2">
              <span class="text-xl leading-none">${c.icon}</span>
              <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold">미등록</span>
            </div>
            <div class="mt-2">
              <div class="text-sm font-extrabold text-slate-900 group-hover:text-indigo-700 transition-colors">${c.title}</div>
              <div class="text-[11px] text-slate-500 leading-snug mt-0.5">${c.desc}</div>
              <div class="text-[11px] font-extrabold text-indigo-600 mt-1.5">${c.cta}</div>
            </div>
          </button>`).join('')}
      </div>
    </div>`;
}

function renderDashboard() {
  applyCoreGuideState();
  renderQuickStartChecklist();
  if (typeof renderDashboardWorkoutCard === 'function') renderDashboardWorkoutCard();
  const today = getTodayStr();
  const sortedInj = getSortedInjections();
  const projInj = getProjectedInjections(sortedInj);
  const sortedBody = getSortedBodyLogs();
  const inspect = state.inspectDate;

  const concActual = calcConcOnDate(sortedInj, inspect, true);
  const concProj = calcConcOnDate(projInj, inspect, true);
  const displayConc = inspect > today ? concProj : concActual;

  document.getElementById('dash-conc-title').textContent =
    inspect === today ? '오늘의 예상 체내 농도' : `${formatShortDate(inspect)} (${getDayKor(inspect)}) 예상 체내 농도`;
  document.getElementById('dash-conc-value').textContent = displayConc.toFixed(2);

  if (sortedInj.length === 0) {
    document.getElementById('dash-conc-sub').textContent = '아직 투약 기록이 없습니다. [투약 기록] 탭에서 첫 주사일을 등록해 주세요.';
  } else if (inspect > today && concProj !== concActual) {
    document.getElementById('dash-conc-sub').textContent = `* 예정 투약 반영 시 수치 (추가 투약 없을 시 ${concActual.toFixed(2)}mg)`;
  } else {
    document.getElementById('dash-conc-sub').textContent = '반감기 5일(120시간) 기준 누적 잔류량 · 투약 후 24~48시간에 혈중 최고점 도달';
  }

  document.getElementById('dash-date-input').value = inspect;
  document.getElementById('dash-today-btn').classList.toggle('hidden', inspect === today);

  const stripEl = document.getElementById('dash-forecast-strip');
  const stripItems = [];
  for (let offset = -30; offset <= 14; offset++) {
    const d = addDays(today, offset);
    const label = offset === -1 ? '어제' : offset === 0 ? '오늘' : offset === 1 ? '내일' : offset === 2 ? '모레' : offset > 0 ? `+${offset}일` : `${offset}일`;
    const val = offset > 0 ? calcConcOnDate(projInj, d, true) : calcConcOnDate(sortedInj, d, true);
    const hasActual = sortedInj.some(i => i.date === d);
    const hasProj = projInj.some(i => i.isProjected && i.date === d);
    const isSel = d === inspect;
    stripItems.push(`
      <button type="button" data-strip-date="${d}" onclick="setInspectDate('${d}')" class="shrink-0 w-14 flex flex-col items-center py-2 px-1 rounded-xl transition-all ${
        isSel ? 'bg-white text-indigo-700 shadow-sm scale-[1.03]' : 'bg-white/10 text-white hover:bg-white/20'
      }">
        <span class="text-[10px] font-bold ${isSel ? 'text-indigo-500' : 'text-indigo-200'}">${label}</span>
        <span class="text-xs font-extrabold mt-0.5">${val.toFixed(1)}</span>
        <span class="text-[9px] mt-0.5 h-3 flex items-center">
          ${hasActual ? '<span class="px-1 rounded bg-emerald-400/90 text-emerald-950 font-bold">투약</span>'
            : hasProj ? '<span class="px-1 rounded bg-amber-300/90 text-amber-950 font-bold">예정</span>'
            : `<span class="opacity-65">${formatShortDate(d)}</span>`}
        </span>
      </button>`);
  }
  stripEl.innerHTML = stripItems.join('');
  requestAnimationFrame(() => {
    const activeBtn = stripEl.querySelector(`[data-strip-date="${inspect}"]`);
    if (activeBtn) stripEl.scrollLeft = Math.max(0, activeBtn.offsetLeft - stripEl.clientWidth / 2 + activeBtn.clientWidth / 2);
  });

  const nextSched = getNextInjectionSchedule(sortedInj);
  const ddayEl = document.getElementById('dash-dday-badge');
  document.getElementById('dash-regimen-text').textContent = `설정 주기: ${state.regimen.dose}mg / ${state.regimen.interval}일마다`;

  const compactBadgeEl = document.getElementById('dash-next-compact-badge');
  const compactDateEl = document.getElementById('dash-next-compact-date');
  if (nextSched) {
    const dday = Math.round(diffDays(nextSched.date, today));
    const ddayText = dday === 0 ? 'D-Day (오늘)' : dday > 0 ? `D-${dday}` : `${Math.abs(dday)}일 지남`;
    const dateText = `${formatShortDate(nextSched.date)} (${getDayKor(nextSched.date)}) ${nextSched.time}`;
    ddayEl.textContent = ddayText;
    ddayEl.className = `text-xs font-bold px-2.5 py-0.5 rounded-full ${dday <= 0 ? 'bg-rose-100 text-rose-700' : 'bg-indigo-100 text-indigo-700'}`;
    document.getElementById('dash-next-date').textContent = dateText;
    if (compactBadgeEl) {
      compactBadgeEl.textContent = ddayText;
      compactBadgeEl.className = `text-[11px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${dday <= 0 ? 'bg-rose-500/90 text-white' : 'bg-white/20 text-white border border-white/25'}`;
    }
    if (compactDateEl) compactDateEl.textContent = `${dateText} · ${state.regimen.dose}mg`;
    const pre = calcConcOnDate(sortedInj, nextSched.date, false, nextSched.time);
    document.getElementById('dash-next-pre').textContent = `${pre.toFixed(2)} mg`;
    document.getElementById('dash-next-post').textContent = `${(pre + Number(state.regimen.dose)).toFixed(2)} mg`;
  } else {
    ddayEl.textContent = '기록 없음';
    ddayEl.className = 'text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600';
    document.getElementById('dash-next-date').textContent = '첫 투약을 등록해 주세요';
    if (compactBadgeEl) {
      compactBadgeEl.textContent = '예정 없음';
      compactBadgeEl.className = 'text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 bg-white/15';
    }
    if (compactDateEl) compactDateEl.textContent = '첫 투약을 등록해 주세요';
    document.getElementById('dash-next-pre').textContent = '0.00 mg';
    document.getElementById('dash-next-post').textContent = `${Number(state.regimen.dose).toFixed(2)} mg`;
  }

  const penInfo = getPenRunoutInfo(sortedInj);
  const penSumEl = document.getElementById('dash-pen-summary');
  if (penInfo) {
    const rmDash = typeof computePenRoadmap === 'function' ? computePenRoadmap(sortedInj) : null;
    const runoutDisplay = (rmDash?.schedule?.length)
      ? formatDateStr(new Date(rmDash.schedule[rmDash.schedule.length - 1].ts))
      : penInfo.runoutDate;
    penSumEl.textContent = `💉 프리필드 펜 ${penInfo.totalCount}개 (${penInfo.totalMg}mg) · 소진 예정 ${runoutDisplay}`;
    penSumEl.classList.remove('hidden');
  } else {
    penSumEl.classList.add('hidden');
  }

  renderDashboardSiteSummary(sortedInj);
  renderDashboardKwikpenCard();
  if (typeof renderTossHomeSummary === 'function') renderTossHomeSummary();

  const analyzedBody = typeof analyzeBodyLogsWithAnomalyFilter === 'function'
    ? analyzeBodyLogsWithAnomalyFilter(sortedBody)
    : sortedBody.map(b => ({ ...b, effBodyFat: b.bodyFat, effMuscle: b.muscle, effBmr: b.bmr }));
  const getLatestPair = (field) => {
    const valid = analyzedBody.filter(b => b[field] != null);
    return { val: valid.length > 0 ? valid[valid.length - 1][field] : null, prev: valid.length > 1 ? valid[valid.length - 2][field] : null };
  };
  const wPair = getLatestPair('weight'), fPair = getLatestPair('effBodyFat'), mPair = getLatestPair('effMuscle'), bPair = getLatestPair('effBmr');
  const getFirstVal = (field) => {
    const valid = analyzedBody.filter(b => b[field] != null);
    return valid.length > 0 ? valid[0][field] : null;
  };
  const kpis = [
    { label: '최신 체중', val: wPair.val, prev: wPair.prev, first: getFirstVal('weight'), unit: 'kg', goodDown: true, isWeight: true, tint: 'mj-tint-indigo', dot: 'bg-indigo-500', labelCls: 'text-indigo-900', valCls: 'text-slate-900' },
    { label: '체지방량', val: fPair.val, prev: fPair.prev, first: getFirstVal('effBodyFat'), unit: 'kg', goodDown: true, tint: 'mj-tint-rose', dot: 'bg-rose-500', labelCls: 'text-rose-900', valCls: 'text-slate-900' },
    { label: '골격근량', val: mPair.val, prev: mPair.prev, first: getFirstVal('effMuscle'), unit: 'kg', goodDown: false, tint: 'mj-tint-emerald', dot: 'bg-emerald-500', labelCls: 'text-emerald-900', valCls: 'text-slate-900' },
    { label: '기초대사량', val: bPair.val, prev: bPair.prev, first: getFirstVal('effBmr'), unit: 'kcal', goodDown: false, tint: 'mj-tint-amber', dot: 'bg-amber-500', labelCls: 'text-amber-900', valCls: 'text-slate-900' }
  ];
  document.getElementById('dash-kpi-grid').innerHTML = kpis.map(k => {
    const diff = (k.val != null && k.prev != null) ? Number((k.val - k.prev).toFixed(1)) : null;
    const totalDiff = (k.val != null && k.first != null && k.first !== k.val) ? Number((k.val - k.first).toFixed(1)) : null;
    const isGood = diff === null ? null : (k.goodDown ? diff <= 0 : diff >= 0);
    const totalGood = totalDiff === null ? null : (k.goodDown ? totalDiff <= 0 : totalDiff >= 0);
    let goalBarHtml = '';
    if (k.isWeight && k.val != null && state.goalWeight != null && k.first != null && k.first !== state.goalWeight) {
      const pct = Math.max(0, Math.min(100, Math.round(((k.first - k.val) / (k.first - state.goalWeight)) * 100)));
      const rem = Number((k.val - state.goalWeight).toFixed(1));
      goalBarHtml = `
        <div class="mt-2.5 pt-2 border-t border-indigo-200/60 space-y-1">
          <div class="flex items-center justify-between text-[10px] font-extrabold">
            <span class="text-slate-600">목표 ${state.goalWeight}kg</span>
            <span class="text-indigo-700 tabular-nums">${rem > 0 ? `${rem}kg 남음` : '목표 달성!'}</span>
          </div>
          <div class="w-full h-2 bg-white/80 rounded-full overflow-hidden border border-indigo-100">
            <div class="h-full bg-indigo-600 rounded-full" style="width:${pct}%"></div>
          </div>
        </div>`;
    }
    return `
      <div class="${k.tint} rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between shadow-sm h-full">
        <div>
          <div class="flex items-center justify-between gap-1">
            <span class="inline-flex items-center gap-1.5 text-[11px] font-extrabold ${k.labelCls} whitespace-nowrap">
              <span class="w-2 h-2 rounded-full ${k.dot} shrink-0"></span>${k.label}
            </span>
            ${totalDiff !== null ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${totalGood ? 'bg-white/90 text-indigo-700 border border-indigo-200/70' : 'bg-white/90 text-rose-600 border border-rose-200/70'} tabular-nums whitespace-nowrap">누적 ${totalDiff > 0 ? '+' + totalDiff : totalDiff}</span>` : ''}
          </div>
          <div class="text-2xl sm:text-[1.95rem] font-black tracking-tight leading-tight mt-1.5 ${k.valCls} tabular-nums">${k.val != null ? k.val : '-'}<span class="text-[11px] font-bold text-slate-500 ml-1">${k.unit}</span></div>
          <div class="mt-1 text-[10px] sm:text-[11px] font-extrabold tabular-nums">${diff !== null ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded-md ${isGood ? 'bg-emerald-600/10 text-emerald-700' : 'bg-rose-600/10 text-rose-600'}">직전 ${diff > 0 ? '+' + diff : diff} ${k.unit}</span>` : '<span class="text-slate-400">기록 대기 중</span>'}</div>
        </div>
        ${goalBarHtml}
      </div>`;
  }).join('');

  renderAppetiteCard(sortedInj, projInj, today);
  renderSideEffectSection(sortedInj);
  renderDailyHabitWidget();

  const hasData = sortedInj.length > 0 || sortedBody.length > 0;
  document.getElementById('timeline-empty').classList.toggle('hidden', hasData);
  if (typeof Chart !== 'undefined') {
    if (charts.timeline) charts.timeline.destroy();
    if (hasData) {
      const isDark = document.documentElement.classList.contains('dark');
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
      const gridColor = isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.045)';
      const tickSubColor = isDark ? '#94a3b8' : '#64748b';
      const trendColor = isDark ? '#f1f5f9' : '#1e293b';
      const concLineColor = isDark ? 'rgba(148,163,184,0.62)' : 'rgba(100,116,139,0.48)';
      const concDashColor = isDark ? 'rgba(148,163,184,0.45)' : 'rgba(100,116,139,0.36)';
      const accentHex = getThemeAccentHex();
      const hexToRgba = (hex, a) => {
        const h = String(hex || '#7f72c7').replace('#', '');
        const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
        const n = parseInt(full, 16);
        if (Number.isNaN(n)) return `rgba(127,114,199,${a})`;
        return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
      };
      const makeAreaGrad = (hex, topAlpha) => (ctx) => {
        const chart = ctx.chart;
        const { ctx: c, chartArea } = chart;
        if (!chartArea) return hexToRgba(hex, topAlpha * 0.5);
        const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
        g.addColorStop(0, hexToRgba(hex, topAlpha));
        g.addColorStop(1, hexToRgba(hex, 0));
        return g;
      };
      const makeConcGrad = (ctx) => {
        const chart = ctx.chart;
        const { ctx: c, chartArea } = chart;
        const base = isDark ? '148,163,184' : '100,116,139';
        if (!chartArea) return `rgba(${base},0.05)`;
        const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
        g.addColorStop(0, `rgba(${base},${isDark ? 0.14 : 0.09})`);
        g.addColorStop(1, `rgba(${base},0)`);
        return g;
      };

      const rawRange = state.timelineRange;
      const rangeMode = ['since_inj', '30', '90', 'all'].includes(rawRange) ? rawRange : 'since_inj';
      document.querySelectorAll('.timeline-range-btn').forEach(btn => {
        const active = btn.dataset.tlRange === rangeMode;
        btn.className = `timeline-range-btn px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
          active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
        }`;
      });
      let pastDays = 30;
      if (rangeMode === 'since_inj') {
        pastDays = sortedInj.length > 0
          ? Math.max(7, Math.min(365, Math.round(diffDays(today, sortedInj[0].date)) + 3))
          : 30;
      } else if (rangeMode === '90') {
        pastDays = 90;
      } else if (rangeMode === 'all') {
        const allDates = [...sortedInj.map(x => x.date), ...sortedBody.map(x => x.date)].sort();
        if (allDates.length > 0) pastDays = Math.max(30, Math.min(365, Math.round(diffDays(today, allDates[0]))));
      }

      // 기간에 따른 자동 단위 묶기: 45일 이하 일별, 46~180일 주별 평균, 180일 초과 월별 평균
      const bucketMode = pastDays > 180 ? 'month' : (pastDays > 45 ? 'week' : 'day');
      const bodyMap = new Map(sortedBody.map(b => [b.date, b]));
      const dateKeys = [], labels = [], actualArr = [], projArr = [], weightArr = [], bucketMeta = [];

      if (bucketMode === 'day') {
        const futureDays = 14;
        for (let offset = -pastDays; offset <= futureDays; offset++) {
          const d = addDays(today, offset);
          dateKeys.push(d);
          labels.push(offset === 0 ? (isMobile ? '오늘' : `${formatShortDate(d)}(오늘)`) : formatShortDate(d));
          actualArr.push(offset <= 0 ? calcConcOnDate(sortedInj, d, true) : null);
          projArr.push(offset >= 0 ? calcConcOnDate(projInj, d, true) : null);
          const b = bodyMap.get(d);
          weightArr.push(b ? b.weight : null);
          bucketMeta.push(null);
        }
      } else {
        const map = new Map();
        const getKey = (d) => bucketMode === 'month'
          ? d.slice(0, 7)
          : (typeof getWeekStartKey === 'function' ? getWeekStartKey(d) : d.slice(0, 7));
        const getLabel = (k) => bucketMode === 'month'
          ? `${k.slice(2, 4)}.${k.slice(5, 7)}`
          : formatShortDate(k);

        for (let offset = -pastDays; offset <= 14; offset++) {
          const d = addDays(today, offset);
          const k = getKey(d);
          if (!map.has(k)) map.set(k, { key: k, weights: [], actualC: [], projC: [], dates: [] });
          const g = map.get(k);
          g.dates.push(d);
          if (offset <= 0) {
            g.actualC.push(calcConcOnDate(sortedInj, d, true));
            const b = bodyMap.get(d);
            if (b && b.weight != null) g.weights.push(Number(b.weight));
          } else {
            g.projC.push(calcConcOnDate(projInj, d, true));
          }
        }
        const sortedBuckets = Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
        for (const g of sortedBuckets) {
          dateKeys.push(g.dates[g.dates.length - 1]);
          labels.push(getLabel(g.key));
          const wAvg = g.weights.length ? Number((g.weights.reduce((s, v) => s + v, 0) / g.weights.length).toFixed(1)) : null;
          weightArr.push(wAvg);
          actualArr.push(g.actualC.length ? Number((g.actualC.reduce((s, v) => s + v, 0) / g.actualC.length).toFixed(2)) : null);
          projArr.push(g.projC.length ? Number((g.projC.reduce((s, v) => s + v, 0) / g.projC.length).toFixed(2)) : null);
          bucketMeta.push(g.weights.length >= 2 ? {
            mode: bucketMode,
            min: Math.min(...g.weights).toFixed(1),
            max: Math.max(...g.weights).toFixed(1),
            count: g.weights.length
          } : null);
        }
      }

      const hasWeight = weightArr.some(v => v != null);
      const validWeightIndices = weightArr.map((v, i) => (v != null ? i : -1)).filter(i => i >= 0);
      const lastWeightIdx = validWeightIndices.length ? validWeightIndices[validWeightIndices.length - 1] : -1;
      const ptBaseR = isMobile ? 0 : (validWeightIndices.length <= 45 ? 3.2 : (validWeightIndices.length <= 90 ? 2.2 : 0));
      const ptBgHollow = isDark ? '#0f172a' : '#ffffff';

      const datasets = [];
      const scales = {
        x: {
          border: { display: false },
          ticks: { font: { size: 10 }, color: tickSubColor, maxRotation: 0, autoSkip: true, maxTicksLimit: isMobile ? 5 : 8 },
          grid: { display: false }
        }
      };
      if (hasWeight) {
        const validW = weightArr.filter(v => v != null);
        const includeGoal = state.goalWeight != null && validW.length > 0 && Math.abs(Math.min(...validW) - state.goalWeight) <= 5.0;
        const wb = typeof computeNiceBounds === 'function' ? computeNiceBounds(weightArr, includeGoal ? [state.goalWeight] : [], 'kg') : { min: undefined, max: undefined };
        scales.yWeight = {
          position: 'left', min: wb.min, max: wb.max,
          border: { display: false },
          grid: { color: gridColor },
          ticks: { font: { size: 10, weight: '600' }, color: tickSubColor, maxTicksLimit: isMobile ? 5 : 6, callback: v => `${Number(v).toFixed(1)}${isMobile ? '' : 'kg'}` }
        };
        datasets.push({
          label: isMobile ? (bucketMode === 'day' ? '체중' : (bucketMode === 'week' ? '주평균' : '월평균')) : (bucketMode === 'day' ? '체중 (kg)' : (bucketMode === 'week' ? '주별 평균 체중 (kg)' : '월별 평균 체중 (kg)')),
          data: weightArr,
          yAxisID: 'yWeight',
          borderColor: accentHex,
          backgroundColor: makeAreaGrad(accentHex, isDark ? 0.22 : 0.16),
          fill: 'origin',
          borderWidth: 2.2,
          spanGaps: true,
          tension: 0.36,
          pointRadius: (ctx) => (ctx.raw == null ? 0 : (ctx.dataIndex === lastWeightIdx ? 4.8 : ptBaseR)),
          pointHoverRadius: 5.5,
          pointBorderWidth: (ctx) => (ctx.dataIndex === lastWeightIdx ? 2 : 1.8),
          pointBorderColor: accentHex,
          pointBackgroundColor: (ctx) => (ctx.dataIndex === lastWeightIdx ? accentHex : ptBgHollow),
          order: 2
        });
        if (bucketMode === 'day' && validWeightIndices.length >= 4 && typeof calcMovingAvg === 'function') {
          const denseTrend = weightArr.map((_, i) => {
            if (i > lastWeightIdx) return null;
            const win = [];
            for (let j = Math.max(0, i - 6); j <= i; j++) {
              if (weightArr[j] != null) win.push(weightArr[j]);
            }
            return win.length ? Number((win.reduce((a, b) => a + b, 0) / win.length).toFixed(2)) : null;
          });
          datasets.push({
            label: isMobile ? '추세' : '7일 추세선',
            data: denseTrend,
            yAxisID: 'yWeight',
            borderColor: trendColor,
            backgroundColor: 'transparent',
            borderWidth: 2.4,
            spanGaps: true,
            tension: 0.45,
            pointRadius: 0,
            pointHoverRadius: 4,
            order: 1
          });
        }
        if (includeGoal) {
          datasets.push({ label: `목표 (${state.goalWeight}kg)`, data: labels.map(() => state.goalWeight), yAxisID: 'yWeight', borderColor: hexToRgba(accentHex, 0.55), borderWidth: 1.4, borderDash: [6, 4], pointRadius: 0, order: 3 });
        }
      }
      datasets.push(
        { label: isMobile ? '농도' : '실제 체내 농도 (mg)', data: actualArr, yAxisID: 'yConc', borderColor: concLineColor, backgroundColor: makeConcGrad, fill: 'origin', borderWidth: 1.5, tension: 0.35, pointRadius: 0, pointHoverRadius: 4, order: 4 },
        { label: isMobile ? '예상' : '예정 예상 농도 (mg)', data: projArr, yAxisID: 'yConc', borderColor: concDashColor, borderWidth: 1.4, borderDash: [4, 4], tension: 0.35, pointRadius: 0, pointHoverRadius: 4, order: 4 }
      );
      scales.yConc = {
        position: 'right',
        display: !isMobile,
        beginAtZero: true,
        border: { display: false },
        grid: { drawOnChartArea: !hasWeight, color: gridColor },
        ticks: { font: { size: 10 }, color: concLineColor, maxTicksLimit: 6, callback: v => `${v}mg` }
      };
      charts.timeline = new Chart(document.getElementById('timeline-chart'), {
        type: 'line',
        data: { labels, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          scales,
          plugins: {
            legend: { labels: { boxWidth: 7, usePointStyle: true, pointStyle: 'circle', font: { size: isMobile ? 10 : 11 }, color: tickSubColor, padding: isMobile ? 8 : 12 } },
            tooltip: {
              backgroundColor: isDark ? 'rgba(15,23,42,0.95)' : 'rgba(15,23,42,0.88)',
              padding: 10,
              cornerRadius: 10,
              callbacks: {
                afterBody: (items) => {
                  const idx = items?.[0]?.dataIndex;
                  if (idx == null) return [];
                  const notes = [];
                  const meta = bucketMeta[idx];
                  if (meta) {
                    const unitLbl = meta.mode === 'week' ? '주' : '월';
                    notes.push(`${unitLbl} 범위: 최저 ${meta.min}kg ~ 최고 ${meta.max}kg (${meta.count}회)`);
                  }
                  if (bucketMode === 'day') {
                    const dKey = dateKeys[idx];
                    const appSc = state.appetiteLogs?.[dKey];
                    if (appSc) notes.push(`식욕 억제: ${appSc}점`);
                    const seArr = state.sideEffectLogs?.[dKey];
                    if (Array.isArray(seArr) && seArr.length > 0 && typeof SIDE_EFFECT_OPTIONS !== 'undefined') {
                      const names = seArr.map(id => SIDE_EFFECT_OPTIONS.find(x => x.id === id)?.label || id).join(', ');
                      notes.push(`부작용: ${names}`);
                    }
                  }
                  return notes;
                }
              }
            }
          }
        }
      });
    }
  }
}

// =========================================================================
// [4-3] 병원 진료용 요약 리포트 (의사 선생님 보여주기 모드)
// =========================================================================
let clinicReportRangeDays = 'since_inj';

function openClinicReportModal() {
  if (typeof closeAiReportModal === 'function') closeAiReportModal();
  renderClinicReportContent();
  document.getElementById('clinic-report-modal')?.classList.remove('hidden');
}

function closeClinicReportModal() {
  document.getElementById('clinic-report-modal')?.classList.add('hidden');
}

let clinicReportCustomStart = '';
let clinicReportCustomEnd = '';

function setClinicReportRange(days) {
  if (days === 'since_inj') {
    clinicReportRangeDays = 'since_inj';
  } else {
    clinicReportRangeDays = Number(days);
    if (Number.isNaN(clinicReportRangeDays)) clinicReportRangeDays = 0;
  }
  if (clinicReportRangeDays === -1) {
    const today = getTodayStr();
    if (!clinicReportCustomEnd) clinicReportCustomEnd = today;
    if (!clinicReportCustomStart) clinicReportCustomStart = addDays(today, -27);
    const sEl = document.getElementById('clinic-range-start');
    const eEl = document.getElementById('clinic-range-end');
    if (sEl) sEl.value = clinicReportCustomStart;
    if (eEl) eEl.value = clinicReportCustomEnd;
  }
  renderClinicReportContent();
}

function applyClinicCustomRange() {
  const sEl = document.getElementById('clinic-range-start');
  const eEl = document.getElementById('clinic-range-end');
  if (sEl?.value) clinicReportCustomStart = sEl.value;
  if (eEl?.value) clinicReportCustomEnd = eEl.value;
  if (clinicReportCustomStart && clinicReportCustomEnd && clinicReportCustomStart > clinicReportCustomEnd) {
    const tmp = clinicReportCustomStart;
    clinicReportCustomStart = clinicReportCustomEnd;
    clinicReportCustomEnd = tmp;
    if (sEl) sEl.value = clinicReportCustomStart;
    if (eEl) eEl.value = clinicReportCustomEnd;
  }
  clinicReportRangeDays = -1;
  renderClinicReportContent();
}

function buildClinicReportData(rangeDays) {
  const today = getTodayStr();
  const allInj = getSortedInjections();
  let cutoffDate = null;
  let endDate = today;
  let isSinceInj = false;
  if (rangeDays === 'since_inj') {
    isSinceInj = true;
    cutoffDate = allInj.length > 0 ? allInj[0].date : null;
  } else if (rangeDays === -1) {
    cutoffDate = clinicReportCustomStart || null;
    endDate = clinicReportCustomEnd || today;
  } else if (rangeDays > 0) {
    cutoffDate = addDays(today, -(rangeDays - 1));
  }

  const filteredInj = allInj.filter(i => (!cutoffDate || i.date >= cutoffDate) && (!endDate || i.date <= endDate));

  const allBody = getSortedBodyLogs();
  const analyzedAllBody = typeof analyzeBodyLogsWithAnomalyFilter === 'function'
    ? analyzeBodyLogsWithAnomalyFilter(allBody)
    : allBody.map(b => ({ ...b, effBodyFat: b.bodyFat, effMuscle: b.muscle, effBmr: b.bmr }));
  let filteredBody;
  if (isSinceInj && cutoffDate) {
    const onOrAfter = analyzedAllBody.filter(b => b.date >= cutoffDate && b.date <= endDate);
    const beforeClose = analyzedAllBody.filter(b => b.date < cutoffDate);
    filteredBody = beforeClose.length > 0 ? [beforeClose[beforeClose.length - 1], ...onOrAfter] : onOrAfter;
  } else {
    filteredBody = analyzedAllBody.filter(b => (!cutoffDate || b.date >= cutoffDate) && (!endDate || b.date <= endDate));
  }

  // 체중·체지방·골격근·BMR 기간 변화 계산
  const calcChange = (list, field) => {
    const valid = list.filter(x => x[field] != null);
    if (valid.length === 0) return { first: null, latest: null, delta: null };
    const first = valid[0][field];
    const latest = valid[valid.length - 1][field];
    const delta = valid.length >= 2 ? Number((latest - first).toFixed(1)) : null;
    return { first, latest, delta };
  };

  const weightCh = calcChange(filteredBody, 'weight');
  const fatCh = calcChange(filteredBody, 'effBodyFat');
  const muscleCh = calcChange(filteredBody, 'effMuscle');
  const bmrCh = calcChange(filteredBody, 'effBmr');

  // 식욕 억제 점수 집계
  const appetiteEntries = Object.entries(state.appetiteLogs || {})
    .filter(([d, sc]) => sc >= 1 && sc <= 5 && (!cutoffDate || d >= cutoffDate))
    .map(([date, score]) => ({ date, score, conc: calcConcOnDate(allInj, date, true) }));
  const avgAppetite = appetiteEntries.length > 0
    ? Number((appetiteEntries.reduce((s, e) => s + e.score, 0) / appetiteEntries.length).toFixed(1))
    : null;

  // 위장 부작용·컨디션 집계
  const seEntries = Object.entries(state.sideEffectLogs || {})
    .filter(([d, arr]) => Array.isArray(arr) && arr.length > 0 && (!cutoffDate || d >= cutoffDate))
    .map(([date, effects]) => ({ date, effects, conc: calcConcOnDate(allInj, date, true) }))
    .sort((a, b) => b.date.localeCompare(a.date));

  const seCounts = {};
  seEntries.forEach(e => e.effects.forEach(id => { seCounts[id] = (seCounts[id] || 0) + 1; }));
  const seSummaryList = Object.entries(seCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => {
      const opt = SIDE_EFFECT_OPTIONS.find(x => x.id === id);
      const matched = seEntries.filter(e => e.effects.includes(id) && e.conc > 0);
      const avgC = matched.length > 0 ? Number((matched.reduce((s, x) => s + x.conc, 0) / matched.length).toFixed(1)) : null;
      return { id, label: opt ? `${opt.emoji} ${opt.label}` : id, plainLabel: opt ? opt.label : id, count, avgConc: avgC };
    });

  // 투여 용량 변화 요약
  const uniqueDoses = [...new Set(filteredInj.map(i => Number(i.dose)))];
  const doseFlow = filteredInj.reduce((acc, inj) => {
    const d = Number(inj.dose);
    if (acc.length === 0 || acc[acc.length - 1] !== d) acc.push(d);
    return acc;
  }, []);

  const latestWeight = allBody.length > 0 ? allBody[allBody.length - 1].weight : null;
  const h = state.profile?.height;
  const currentBmi = (h && latestWeight) ? Number((latestWeight / ((h / 100) ** 2)).toFixed(1)) : null;
  const todayConc = calcConcOnDate(allInj, today, true);

  const rangeLabel = rangeDays === 'since_inj'
    ? (cutoffDate ? `첫 투약 후 (${cutoffDate} ~ ${today})` : '전체 기록 기간 (투약 기록 없음)')
    : rangeDays === -1
      ? `직접 설정 (${cutoffDate || '처음'} ~ ${endDate})`
      : (rangeDays > 0 ? `최근 ${Math.round(rangeDays / 7)}주 (${cutoffDate} ~ ${today})` : '전체 기록 기간');

  const totalRangeDays = (cutoffDate && endDate && endDate >= cutoffDate)
    ? Math.max(1, Math.round(diffDays(endDate, cutoffDate)) + 1)
    : (allBody.length >= 2 ? Math.max(1, Math.round(diffDays(allBody[allBody.length - 1].date, allBody[0].date)) + 1) : 0);

  return {
    today,
    cutoffDate,
    endDate,
    totalRangeDays,
    rangeLabel,
    allInjCount: allInj.length,
    filteredInj,
    uniqueDoses,
    doseFlow,
    filteredBody,
    weightCh,
    fatCh,
    muscleCh,
    bmrCh,
    appetiteEntries,
    avgAppetite,
    seEntries,
    seSummaryList,
    latestWeight,
    currentBmi,
    todayConc
  };
}

function buildClinicDailyMealWorkoutTableHtml(cutoffDate, endDateStr, sectionNum = 5) {
  const dateSet = new Set();
  Object.keys(state.mealLogs || {}).forEach(d => {
    if ((!cutoffDate || d >= cutoffDate) && (!endDateStr || d <= endDateStr) && Array.isArray(state.mealLogs[d]) && state.mealLogs[d].length > 0) dateSet.add(d);
  });
  Object.keys(state.workoutLogs || {}).forEach(d => {
    if ((!cutoffDate || d >= cutoffDate) && (!endDateStr || d <= endDateStr) && Array.isArray(state.workoutLogs[d]) && state.workoutLogs[d].length > 0) dateSet.add(d);
  });
  const dates = Array.from(dateSet).sort((a, b) => b.localeCompare(a));
  if (dates.length === 0) return '';
  const rows = dates.map(d => {
    const meals = Array.isArray(state.mealLogs?.[d]) ? state.mealLogs[d] : [];
    const intake = meals.reduce((s, m) => s + (Number(m.calories) || 0), 0);
    const works = Array.isArray(state.workoutLogs?.[d]) ? state.workoutLogs[d] : [];
    const wMin = works.reduce((s, w) => s + (Number(w.minutes) || 0), 0);
    const wKcal = works.reduce((s, w) => s + (Number(w.calories) || 0), 0);
    const net = intake - wKcal;
    return `
      <tr class="border-t border-slate-100">
        <td class="py-1.5 px-2 font-semibold text-slate-700 whitespace-nowrap">${d.slice(5)}</td>
        <td class="py-1.5 px-2 text-right font-bold text-amber-700">${intake > 0 ? intake.toLocaleString() : '-'}</td>
        <td class="py-1.5 px-2 text-right font-bold text-emerald-700">${wMin > 0 || wKcal > 0 ? `${wMin}분 / ${wKcal}` : '-'}</td>
        <td class="py-1.5 px-2 text-right font-extrabold text-slate-900">${intake > 0 || wKcal > 0 ? net.toLocaleString() : '-'}</td>
      </tr>`;
  }).join('');
  return `
    <div class="rounded-xl border border-slate-200 p-3.5 space-y-2">
      <div class="flex items-center justify-between gap-2">
        <span class="font-extrabold text-slate-900 text-sm">${sectionNum}. 🍽️·🏃 일별 섭취 · 운동 칼로리 요약</span>
        <span class="text-[11px] font-bold text-slate-500">총 ${dates.length}일 기록</span>
      </div>
      <div class="overflow-x-auto max-h-64 overflow-y-auto rounded-lg border border-slate-100">
        <table class="w-full text-[11px] border-collapse">
          <thead class="sticky top-0 bg-slate-50">
            <tr class="text-slate-500">
              <th class="py-1.5 px-2 text-left font-bold">날짜</th>
              <th class="py-1.5 px-2 text-right font-bold">섭취(kcal)</th>
              <th class="py-1.5 px-2 text-right font-bold">운동(분/kcal)</th>
              <th class="py-1.5 px-2 text-right font-bold">순(kcal)</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

function renderClinicReportContent() {
  const bodyEl = document.getElementById('clinic-report-body');
  const metaEl = document.getElementById('clinic-report-meta');
  if (!bodyEl) return;

  document.querySelectorAll('.clinic-range-btn').forEach(btn => {
    const active = String(btn.dataset.clinicRange) === String(clinicReportRangeDays);
    btn.className = `clinic-range-btn px-2.5 sm:px-3 py-1 rounded-md font-bold transition-all ${
      active ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'
    }`;
  });
  const customWrap = document.getElementById('clinic-custom-range-wrap');
  if (customWrap) customWrap.classList.toggle('hidden', clinicReportRangeDays !== -1);

  const d = buildClinicReportData(clinicReportRangeDays);
  if (metaEl) metaEl.textContent = `기준일: ${d.today} · 조회 구간: ${d.rangeLabel}`;

  const fmtCh = (ch, unit, goodDown = true) => {
    if (ch.latest == null) return `<span class="text-slate-400">기록 없음</span>`;
    const deltaHtml = ch.delta != null
      ? `<span class="ml-1 font-extrabold ${(goodDown ? ch.delta <= 0 : ch.delta >= 0) ? 'text-emerald-600' : 'text-rose-600'}">(${ch.delta > 0 ? '+' : ''}${ch.delta}${unit})</span>`
      : '';
    return ch.first != null && ch.delta != null
      ? `<span class="font-extrabold text-slate-900">${ch.first} → ${ch.latest}${unit}</span>${deltaHtml}`
      : `<span class="font-extrabold text-slate-900">${ch.latest}${unit}</span>`;
  };

  const injRowsHtml = d.filteredInj.length > 0
    ? [...d.filteredInj].reverse().map((inj, idx) => {
        const penTxt = inj.penType === 'kwikpen' ? `퀵펜 ${inj.kwikpenDose}mg (${inj.clicks}클릭)` : '프리필드';
        return `
          <tr class="border-b border-slate-100 last:border-b-0">
            <td class="px-3 py-2 font-bold text-slate-800 whitespace-nowrap">${inj.date} (${getDayKor(inj.date)})</td>
            <td class="px-3 py-2 font-extrabold text-indigo-700 whitespace-nowrap">${inj.dose} mg</td>
            <td class="px-3 py-2 text-slate-600 whitespace-nowrap">${escapeHtml(penTxt)}</td>
            <td class="px-3 py-2 text-slate-500">${escapeHtml(inj.memo || normalizeSiteLabel(inj.site) || '-')}</td>
          </tr>`;
      }).join('')
    : `<tr><td colspan="4" class="px-3 py-4 text-center text-slate-400">해당 기간 투약 기록이 없습니다.</td></tr>`;

  const seHtml = d.seSummaryList.length > 0
    ? `
      <div class="flex flex-wrap gap-1.5 mb-2">
        ${d.seSummaryList.map(s => `
          <span class="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-bold text-[11px]">
            ${escapeHtml(s.label)} <strong>${s.count}회</strong>${s.avgConc != null ? ` (평균 ${s.avgConc}mg)` : ''}
          </span>`).join('')}
      </div>
      <div class="space-y-1 max-h-28 overflow-y-auto pr-1">
        ${d.seEntries.slice(0, 6).map(e => {
          const names = e.effects.map(id => SIDE_EFFECT_OPTIONS.find(x => x.id === id)?.label || id).join(', ');
          return `<div class="flex items-center justify-between text-[11px] bg-white rounded-lg border border-slate-200/70 px-2.5 py-1.5"><span class="font-bold text-slate-700">${e.date} (${getDayKor(e.date)})</span><span class="text-rose-700 font-semibold">${escapeHtml(names)}</span><span class="text-slate-400 font-semibold">농도 ${e.conc.toFixed(1)}mg</span></div>`;
        }).join('')}
      </div>`
    : `<div class="text-slate-500">해당 기간에 체크된 위장 부작용 기록이 없습니다.</div>`;

  bodyEl.innerHTML = `
    <!-- 1. 기본 환자 정보 & 현재 투약 요약 -->
    <div class="rounded-xl bg-indigo-50/70 border border-indigo-200/80 p-3.5 space-y-2">
      <div class="font-extrabold text-indigo-900 text-sm">1. 기본 정보 및 현재 투약 프로토콜</div>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div class="bg-white rounded-lg p-2.5 border border-indigo-100">
          <span class="text-[10px] font-bold text-slate-400 block">성별 / 신장 / BMI</span>
          <span class="font-extrabold text-slate-900">${state.profile.gender === 'female' ? '여성' : '남성'} · ${state.profile.height ? `${state.profile.height}cm` : '미입력'}${d.currentBmi ? ` (BMI ${d.currentBmi})` : ''}</span>
        </div>
        <div class="bg-white rounded-lg p-2.5 border border-indigo-100">
          <span class="text-[10px] font-bold text-slate-400 block">현재 설정 주기</span>
          <span class="font-extrabold text-indigo-700">${state.regimen.dose}mg / ${state.regimen.interval}일</span>
        </div>
        <div class="bg-white rounded-lg p-2.5 border border-indigo-100">
          <span class="text-[10px] font-bold text-slate-400 block">오늘 추정 체내 농도</span>
          <span class="font-extrabold text-slate-900">${d.todayConc.toFixed(2)} mg</span>
        </div>
        <div class="bg-white rounded-lg p-2.5 border border-indigo-100">
          <span class="text-[10px] font-bold text-slate-400 block">구간 투약 / 전체 누적</span>
          <span class="font-extrabold text-slate-900">${d.filteredInj.length}회 / 총 ${d.allInjCount}회</span>
        </div>
      </div>
    </div>

    <!-- 2. 체중 및 체성분 변화 -->
    <div class="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2">
      <div class="flex items-center justify-between">
        <span class="font-extrabold text-slate-900 text-sm">2. 체중 · 체성분 변화 (${d.totalRangeDays > 0 && d.totalRangeDays >= d.filteredBody.length ? `${d.totalRangeDays}일 중 ${d.filteredBody.length}일 측정` : `${d.filteredBody.length}일 측정`})</span>
        ${state.goalWeight ? `<span class="text-[11px] font-bold text-indigo-600">목표 체중 ${state.goalWeight}kg</span>` : ''}
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div class="bg-white rounded-lg p-2.5 border border-slate-200/70 flex items-center justify-between">
          <span class="font-bold text-slate-500">체중 변화</span>
          <div>${fmtCh(d.weightCh, 'kg', true)}</div>
        </div>
        <div class="bg-white rounded-lg p-2.5 border border-slate-200/70 flex items-center justify-between">
          <span class="font-bold text-slate-500">체지방량 변화</span>
          <div>${fmtCh(d.fatCh, 'kg', true)}</div>
        </div>
        <div class="bg-white rounded-lg p-2.5 border border-slate-200/70 flex items-center justify-between">
          <span class="font-bold text-slate-500">골격근량 변화</span>
          <div>${fmtCh(d.muscleCh, 'kg', false)}</div>
        </div>
        <div class="bg-white rounded-lg p-2.5 border border-slate-200/70 flex items-center justify-between">
          <span class="font-bold text-slate-500">기초대사량(BMR)</span>
          <div>${fmtCh(d.bmrCh, 'kcal', false)}</div>
        </div>
      </div>
    </div>

    <!-- 3. 기간 내 투약 이력 및 용량 변화 -->
    <div class="rounded-xl bg-white border border-slate-200/80 p-3.5 space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-extrabold text-slate-900 text-sm">3. 투약 이력 및 용량 변화</span>
        <span class="text-[11px] font-bold text-indigo-700">${d.doseFlow.length > 0 ? `용량 흐름: ${d.doseFlow.map(x => `${x}mg`).join(' → ')}` : '투약 기록 없음'}</span>
      </div>
      <div class="overflow-x-auto rounded-lg border border-slate-200 max-h-48 overflow-y-auto">
        <table class="w-full text-[11px] text-left">
          <thead class="bg-slate-50 text-slate-500 font-bold border-b border-slate-200 sticky top-0">
            <tr>
              <th class="px-3 py-2">투약일</th>
              <th class="px-3 py-2">용량</th>
              <th class="px-3 py-2">펜 유형</th>
              <th class="px-3 py-2">부위 / 메모</th>
            </tr>
          </thead>
          <tbody>${injRowsHtml}</tbody>
        </table>
      </div>
    </div>

    ${(d.seSummaryList.length > 0 || d.appetiteEntries.length > 0) ? `
    <!-- 4. 위장 부작용 및 식욕 억제 체감 요약 -->
    <div class="rounded-xl bg-rose-50/50 border border-rose-200/70 p-3.5 space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="font-extrabold text-rose-900 text-sm">4. 위장 부작용 · 식욕 억제 체감 요약</span>
        <span class="text-[11px] font-bold text-slate-600">${d.avgAppetite != null ? `평균 식욕 억제 ${d.avgAppetite} / 5점 (${d.appetiteEntries.length}일)` : '식욕 점수 기록 없음'}</span>
      </div>
      ${seHtml}
    </div>` : ''}`;
  const hasSec4 = d.seSummaryList.length > 0 || d.appetiteEntries.length > 0;
  const dailyMwHtml = buildClinicDailyMealWorkoutTableHtml(d.cutoffDate, d.endDate, hasSec4 ? 5 : 4);
  if (dailyMwHtml) bodyEl.insertAdjacentHTML('beforeend', dailyMwHtml);
}

function drawClinicRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapClinicText(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : ['-'];
}

function renderClinicReportCardCanvas() {
  const d = buildClinicReportData(clinicReportRangeDays);
  const accent = (getComputedStyle(document.documentElement).getPropertyValue('--accent-600') || '').trim() || '#e11d48';
  const hexToRgba = (hex, a) => {
    const h = String(hex).replace('#', '');
    if (h.length !== 6) return `rgba(225,29,72,${a})`;
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
  };
  const accentSoftBg = hexToRgba(accent, 0.06);
  const accentSoftBd = hexToRgba(accent, 0.20);

  const fmtDelta = (ch, unit) => {
    if (!ch || ch.latest == null) return '기록 없음';
    if (ch.delta == null) return `${ch.latest}${unit}`;
    return `${ch.first} → ${ch.latest}${unit} (${ch.delta > 0 ? '+' : ''}${ch.delta}${unit})`;
  };
  const recentInj = d.filteredInj.slice(-10).reverse();
  const seSummary = d.seSummaryList.length > 0
    ? d.seSummaryList.map(s => `${s.plainLabel} ${s.count}회${s.avgConc != null ? `(평균 ${s.avgConc}mg)` : ''}`).join(', ')
    : '특이 부작용 기록 없음';
  const appTxt = d.avgAppetite != null ? `평균 ${d.avgAppetite} / 5점 (${d.appetiteEntries.length}일 기록)` : '기록 없음';

  const W = 1080;
  const pad = 60;
  const contentW = W - pad * 2;
  const fontFam = "'Inter', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";

  const tmpCanvas = document.createElement('canvas');
  const tmpCtx = tmpCanvas.getContext('2d');
  tmpCtx.font = `600 20px ${fontFam}`;
  const seLines = wrapClinicText(tmpCtx, seSummary, contentW - 56);

  const sec1H = 266;
  const sec2H = 286;
  const injRows = Math.max(1, recentInj.length);
  const sec3H = 112 + injRows * 50;
  const sec4H = 148 + seLines.length * 30;
  const headerH = 158;
  const footerH = 112;
  const H = 64 + headerH + 22 + sec1H + 22 + sec2H + 22 + sec3H + 22 + sec4H + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = '#f2f4f6';
  ctx.fillRect(0, 0, W, H);

  // Outer white card
  drawClinicRoundedRect(ctx, 24, 24, W - 48, H - 48, 28);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 2;
  ctx.stroke();

  let y = 64;

  // Header badge + title
  drawClinicRoundedRect(ctx, pad, y, 126, 36, 18);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 17px ${fontFam}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText('진료실 요약', pad + 63, y + 19);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#0f172a';
  ctx.font = `900 34px ${fontFam}`;
  ctx.fillText('마운자로 투약 · 경과 요약 리포트', pad + 142, y + 19);

  y += 58;
  ctx.fillStyle = '#64748b';
  ctx.font = `600 20px ${fontFam}`;
  ctx.fillText(`기준일: ${d.today} · 조회 구간: ${d.rangeLabel}`, pad, y);

  y += 32;
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.stroke();

  // Section 1: 기본 정보 및 현재 투약 프로토콜 (2x2 tinted card)
  y += 26;
  drawClinicRoundedRect(ctx, pad, y, contentW, sec1H, 20);
  ctx.fillStyle = accentSoftBg; ctx.fill();
  ctx.strokeStyle = accentSoftBd; ctx.lineWidth = 1.5; ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = `800 23px ${fontFam}`;
  ctx.fillText('1. 기본 정보 및 현재 투약 프로토콜', pad + 26, y + 38);

  const genderTxt = state.profile.gender === 'female' ? '여성' : '남성';
  const heightTxt = state.profile.height ? `${state.profile.height}cm` : '미입력';
  const bmiTxt = d.currentBmi ? ` (BMI ${d.currentBmi})` : '';
  const protoItems = [
    { label: '성별 / 신장 / BMI', val: `${genderTxt} · ${heightTxt}${bmiTxt}`, color: '#0f172a' },
    { label: '현재 설정 주기', val: `${state.regimen.dose}mg / ${state.regimen.interval}일`, color: accent },
    { label: '오늘 추정 체내 농도', val: `${d.todayConc.toFixed(2)} mg`, color: '#0f172a' },
    { label: '구간 투약 / 전체 누적', val: `${d.filteredInj.length}회 / 총 ${d.allInjCount}회`, color: '#0f172a' }
  ];
  const cellW = (contentW - 52 - 18) / 2;
  const cellH = 82;
  protoItems.forEach((it, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const cx = pad + 26 + col * (cellW + 18);
    const cy = y + 66 + row * (cellH + 16);
    drawClinicRoundedRect(ctx, cx, cy, cellW, cellH, 14);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.strokeStyle = accentSoftBd; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.font = `600 17px ${fontFam}`;
    ctx.fillText(it.label, cx + 20, cy + 28);
    ctx.fillStyle = it.color;
    ctx.font = `800 24px ${fontFam}`;
    ctx.fillText(it.val, cx + 20, cy + 58);
  });

  // Section 2: 체중 · 체성분 변화 (4 horizontal rows + 목표 체중)
  y += sec1H + 22;
  drawClinicRoundedRect(ctx, pad, y, contentW, sec2H, 20);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 1.5; ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = `800 23px ${fontFam}`;
  const measureTxt = d.totalRangeDays > 0 && d.totalRangeDays >= d.filteredBody.length ? `${d.totalRangeDays}일 중 ${d.filteredBody.length}일 측정` : `${d.filteredBody.length}일 측정`;
  ctx.fillText(`2. 체중 · 체성분 변화 (${measureTxt})`, pad + 26, y + 38);

  if (state.goalWeight) {
    ctx.fillStyle = accent;
    ctx.font = `800 20px ${fontFam}`;
    ctx.textAlign = 'right';
    ctx.fillText(`목표 체중 ${state.goalWeight}kg`, W - pad - 26, y + 38);
    ctx.textAlign = 'left';
  }

  const bodyRows = [
    { label: '체중 변화', val: fmtDelta(d.weightCh, 'kg') },
    { label: '체지방량 변화', val: fmtDelta(d.fatCh, 'kg') },
    { label: '골격근량 변화', val: fmtDelta(d.muscleCh, 'kg') },
    { label: '기초대사량(BMR)', val: fmtDelta(d.bmrCh, 'kcal') }
  ];
  bodyRows.forEach((r, idx) => {
    const ry = y + 66 + idx * 50;
    drawClinicRoundedRect(ctx, pad + 26, ry, contentW - 52, 42, 10);
    ctx.fillStyle = '#f8fafc'; ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.font = `600 19px ${fontFam}`;
    ctx.fillText(r.label, pad + 44, ry + 22);
    ctx.fillStyle = '#0f172a';
    ctx.font = `800 20px ${fontFam}`;
    ctx.textAlign = 'right';
    ctx.fillText(r.val, W - pad - 44, ry + 22);
    ctx.textAlign = 'left';
  });

  // Section 3: 투약 이력 및 용량 변화 (table: 투약일 / 용량 / 펜 유형 / 부위 · 메모)
  y += sec2H + 22;
  drawClinicRoundedRect(ctx, pad, y, contentW, sec3H, 20);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 1.5; ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = `800 23px ${fontFam}`;
  ctx.fillText('3. 투약 이력 및 용량 변화', pad + 26, y + 38);
  if (d.doseFlow) {
    ctx.fillStyle = accent;
    ctx.font = `800 19px ${fontFam}`;
    ctx.textAlign = 'right';
    ctx.fillText(`용량 흐름: ${d.doseFlow}`, W - pad - 26, y + 38);
    ctx.textAlign = 'left';
  }

  const thY = y + 64;
  drawClinicRoundedRect(ctx, pad + 26, thY, contentW - 52, 38, 8);
  ctx.fillStyle = '#f8fafc'; ctx.fill();
  const cols = [pad + 44, pad + 270, pad + 430, pad + 610];
  ctx.fillStyle = '#64748b';
  ctx.font = `700 17px ${fontFam}`;
  ctx.fillText('투약일', cols[0], thY + 20);
  ctx.fillText('용량', cols[1], thY + 20);
  ctx.fillText('펜 유형', cols[2], thY + 20);
  ctx.fillText('부위 / 메모', cols[3], thY + 20);

  if (recentInj.length === 0) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 18px ${fontFam}`;
    ctx.fillText('해당 기간 내 투약 기록이 없습니다.', cols[0], thY + 62);
  } else {
    const dayNames = ['일', '월', '화', '수', '목', '금', '토'];
    const siteMap = {
      abdomen_left: '복부 왼쪽', abdomen_right: '복부 오른쪽',
      thigh_left: '허벅지 왼쪽', thigh_right: '허벅지 오른쪽',
      arm_left: '팔뚝 왼쪽', arm_right: '팔뚝 오른쪽'
    };
    recentInj.forEach((inj, idx) => {
      const ry = thY + 42 + idx * 50;
      if (idx > 0) {
        ctx.strokeStyle = '#f1f5f9'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(pad + 26, ry - 4); ctx.lineTo(W - pad - 26, ry - 4); ctx.stroke();
      }
      let dateTxt = inj.date || '-';
      try {
        const dt = new Date(inj.date + 'T00:00:00');
        if (!isNaN(dt.getTime())) dateTxt = `${inj.date} (${dayNames[dt.getDay()]})`;
      } catch (_) {}
      const penTxt = inj.penType === 'kwikpen'
        ? `퀵펜 ${inj.clicks ? `${inj.clicks}클릭` : ''}`.trim()
        : '프리필드';
      const siteTxt = (inj.site && siteMap[inj.site]) ? siteMap[inj.site] : (inj.site || '');
      const memoTxt = [siteTxt, inj.memo].filter(Boolean).join(' · ') || '-';

      ctx.fillStyle = '#0f172a';
      ctx.font = `700 18px ${fontFam}`;
      ctx.fillText(dateTxt, cols[0], ry + 20);
      ctx.fillStyle = accent;
      ctx.font = `800 18px ${fontFam}`;
      ctx.fillText(`${inj.dose} mg`, cols[1], ry + 20);
      ctx.fillStyle = '#334155';
      ctx.font = `600 18px ${fontFam}`;
      ctx.fillText(penTxt, cols[2], ry + 20);
      ctx.fillStyle = '#64748b';
      ctx.font = `500 17px ${fontFam}`;
      ctx.fillText(String(memoTxt).slice(0, 22), cols[3], ry + 20);
    });
  }

  // Section 4: 식욕 억제 체감 · 부작용 요약
  y += sec3H + 22;
  drawClinicRoundedRect(ctx, pad, y, contentW, sec4H, 20);
  ctx.fillStyle = '#f8fafc'; ctx.fill();
  ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 1.5; ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = `800 22px ${fontFam}`;
  ctx.fillText('4. 식욕 억제 체감 · 부작용 기록', pad + 26, y + 36);

  ctx.fillStyle = '#334155';
  ctx.font = `700 19px ${fontFam}`;
  ctx.fillText(`식욕 억제 체감: ${appTxt}`, pad + 26, y + 74);

  ctx.fillStyle = '#334155';
  ctx.font = `700 19px ${fontFam}`;
  ctx.fillText('주요 부작용:', pad + 26, y + 108);
  ctx.fillStyle = '#475569';
  ctx.font = `600 19px ${fontFam}`;
  seLines.forEach((line, idx) => {
    ctx.fillText(line, pad + 26, y + 140 + idx * 30);
  });

  // Footer
  ctx.fillStyle = '#94a3b8';
  ctx.font = `500 16px ${fontFam}`;
  ctx.fillText('* 본 요약은 환자 자가 기록(마즌자로)이며, 체내 농도는 반감기 5일 기준 참고 추정치입니다.', pad, H - 72);
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 18px ${fontFam}`;
  ctx.fillText('마즌자로 · 마운자로 체내농도 & 체성분 트래커', pad, H - 44);
  ctx.fillStyle = '#64748b';
  ctx.font = `600 17px ${fontFam}`;
  ctx.textAlign = 'right';
  ctx.fillText('https://majeunjaro.github.io', W - pad, H - 44);
  ctx.textAlign = 'left';

  return { canvas, today: d.today };
}

function downloadClinicReportPng() {
  try {
    const { canvas, today } = renderClinicReportCardCanvas();
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `마즌자로_진료용요약_${today}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('진료용 요약 PNG 이미지를 저장했습니다.');
  } catch (err) {
    console.error(err);
    showToast('이미지 저장에 실패했습니다. 다시 시도해주세요.');
  }
}

async function shareClinicReport() {
  try {
    const { canvas, today } = renderClinicReportCardCanvas();
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('이미지 생성 실패');
    const filename = `마즌자로_진료용요약_${today}.png`;
    const file = new File([blob], filename, { type: 'image/png' });
    const shareMsg = `마운자로 투약 · 경과 요약 리포트 (${today})\n마즌자로: https://majeunjaro.github.io`;

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: `마운자로 진료용 요약 (${today})`,
        text: shareMsg,
        files: [file]
      });
      return;
    }

    // PC 등 파일 공유 미지원 브라우저: PNG 자동 다운로드
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('이 기기는 이미지 공유 창을 지원하지 않아 PNG로 저장했습니다!');
  } catch (err) {
    if (err?.name !== 'AbortError') {
      showToast('이미지 공유에 실패했습니다. 잠시 후 다시 시도해 주세요.', 'error');
    }
  }
}

function copyClinicReportText() {
  try {
    const d = buildClinicReportData(clinicReportRangeDays);
    const fmt = (ch, unit) => ch.latest == null ? '기록 없음' : (ch.delta != null ? `${ch.first}→${ch.latest}${unit} (${ch.delta > 0 ? '+' : ''}${ch.delta}${unit})` : `${ch.latest}${unit}`);
    const seTxt = d.seSummaryList.length > 0
      ? d.seSummaryList.map(s => `${s.plainLabel} ${s.count}회${s.avgConc != null ? `(평균 ${s.avgConc}mg)` : ''}`).join(', ')
      : '특이 부작용 기록 없음';
    const injTxt = d.filteredInj.length > 0
      ? d.filteredInj.map(i => `  - ${i.date}: ${i.dose}mg${i.penType === 'kwikpen' ? ` (퀵펜 ${i.kwikpenDose}mg/${i.clicks}클릭)` : ''}${i.memo ? ` [${i.memo}]` : ''}`).join('\n')
      : '  - 기록 없음';

    const lines = [
      `[마운자로 진료용 경과 요약 리포트 - ${d.today}]`,
      `• 조회 구간: ${d.rangeLabel}`,
      `• 신체 정보: ${state.profile.gender === 'female' ? '여성' : '남성'} / 키 ${state.profile.height || '미입력'}cm${d.currentBmi ? ` / BMI ${d.currentBmi}` : ''}`,
      `• 현재 주기: ${state.regimen.dose}mg / ${state.regimen.interval}일 (오늘 추정 체내 농도 ${d.todayConc.toFixed(2)}mg)`,
      `• 체중 변화: ${fmt(d.weightCh, 'kg')} | 체지방: ${fmt(d.fatCh, 'kg')} | 골격근: ${fmt(d.muscleCh, 'kg')} | BMR: ${fmt(d.bmrCh, 'kcal')}`,
      `• 식욕 억제: ${d.avgAppetite != null ? `평균 ${d.avgAppetite}/5점 (${d.appetiteEntries.length}일 기록)` : '기록 없음'}`,
      `• 부작용 요약: ${seTxt}`,
      `• 투약 이력 (${d.filteredInj.length}회):`,
      injTxt
    ].join('\n');

    navigator.clipboard?.writeText(lines)
      .then(() => showToast('🩺 병원 진료용 요약 텍스트가 복사되었습니다!'))
      .catch(() => showToast('복사에 실패했습니다.', 'error'));
  } catch (err) {
    console.error('copyClinicReportText error:', err);
    showToast('요약 텍스트 생성 중 오류가 발생했습니다.', 'error');
  }
}

function printClinicReport() {
  try {
    document.body.classList.add('mj-printing-clinic');
    const cleanup = () => {
      document.body.classList.remove('mj-printing-clinic');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      try {
        window.print();
      } catch (e) {
        cleanup();
        showToast('이 브라우저에서는 직접 인쇄가 지원되지 않습니다. PNG 저장을 이용해 주세요.', 'error');
      }
      setTimeout(cleanup, 1800);
    }, 80);
  } catch (err) {
    document.body.classList.remove('mj-printing-clinic');
    showToast('인쇄에 실패했습니다. [💾 PNG 저장]을 이용해 주세요.', 'error');
  }
}

let weeklyCardStyle = 'black';
let weeklyCardHideWeight = false;

function updateWeeklyCardStyleButtons() {
  document.querySelectorAll('.wc-style-btn').forEach(btn => {
    const active = btn.getAttribute('data-wc-style') === weeklyCardStyle;
    btn.className = active
      ? 'wc-style-btn px-2.5 py-1 rounded-md bg-white text-slate-900 shadow-xs font-extrabold transition-colors'
      : 'wc-style-btn px-2.5 py-1 rounded-md text-slate-500 hover:text-slate-800 font-bold transition-colors';
  });
}

function setWeeklyCardStyle(style) {
  weeklyCardStyle = style;
  updateWeeklyCardStyleButtons();
  const res = renderWeeklyCardCanvas();
  const img = document.getElementById('weekly-card-preview');
  if (img && res?.canvas) img.src = res.canvas.toDataURL('image/png');
}

function toggleWeeklyCardPrivacy(checked) {
  weeklyCardHideWeight = Boolean(checked);
  const res = renderWeeklyCardCanvas();
  const img = document.getElementById('weekly-card-preview');
  if (img && res?.canvas) img.src = res.canvas.toDataURL('image/png');
}

function buildWeeklyCardData() {
  const today = getTodayStr();
  const start = addDays(today, -6);
  const injList = getSortedInjections().filter(i => i.date >= start && i.date <= today);
  const injCount = injList.length;
  const totalDose = Number(injList.reduce((s, i) => s + (Number(i.dose) || 0), 0).toFixed(2));

  const bodyAll = (state.bodyLogs || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  const bodyWeek = bodyAll.filter(b => b.date >= start && b.date <= today && Number(b.weight) > 0);
  const latestBody = bodyAll.filter(b => Number(b.weight) > 0).slice(-1)[0] || null;
  let weightDiff = null;
  let weightDiffStr = '기록 대기';
  let latestWeightStr = latestBody ? `${Number(latestBody.weight).toFixed(1)} kg` : '-';
  if (bodyWeek.length >= 2) {
    weightDiff = Number((Number(bodyWeek[bodyWeek.length - 1].weight) - Number(bodyWeek[0].weight)).toFixed(1));
    weightDiffStr = `${weightDiff > 0 ? '+' : ''}${weightDiff} kg`;
  } else if (bodyWeek.length === 1 && bodyAll.length >= 2) {
    const prev = bodyAll.filter(b => b.date < start && Number(b.weight) > 0).slice(-1)[0];
    if (prev) {
      weightDiff = Number((Number(bodyWeek[0].weight) - Number(prev.weight)).toFixed(1));
      weightDiffStr = `${weightDiff > 0 ? '+' : ''}${weightDiff} kg`;
    } else {
      weightDiffStr = '1건 기록';
    }
  }

  const appEntries = Object.entries(state.appetiteLogs || {})
    .filter(([d, sc]) => d >= start && d <= today && sc >= 1 && sc <= 5);
  const avgApp = appEntries.length > 0
    ? `${(appEntries.reduce((s, [, sc]) => s + Number(sc), 0) / appEntries.length).toFixed(1)} / 5`
    : '-';

  const habitMap = state.habitLogs || {};
  let waterGoalDays = 0;
  let proteinGoalDays = 0;
  let habitLoggedDays = 0;
  const wTarget = latestBody ? Math.round(Number(latestBody.weight) * 30) : 2000;
  const pTarget = latestBody ? Math.round(Number(latestBody.weight) * 1.2) : 80;
  for (let i = 0; i < 7; i++) {
    const dStr = addDays(start, i);
    const h = habitMap[dStr];
    if (h && ((Number(h.waterMl) || 0) > 0 || (Number(h.proteinG) || 0) > 0)) {
      habitLoggedDays++;
      if ((Number(h.waterMl) || 0) >= wTarget) waterGoalDays++;
      if ((Number(h.proteinG) || 0) >= pTarget) proteinGoalDays++;
    }
  }

  const currentConc = Number((calcConcOnDate(getSortedInjections(), today, true) || 0).toFixed(2));
  return { today, start, injCount, totalDose, latestWeightStr, weightDiff, weightDiffStr, avgApp, appCount: appEntries.length, habitLoggedDays, waterGoalDays, proteinGoalDays, currentConc };
}

function renderWeeklyCardCanvas() {
  const d = buildWeeklyCardData();
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Exact same palette system as Body Certification Card (js/body.js)
  const themeHex = (typeof getThemeAccentHex === 'function' ? getThemeAccentHex() : '#111827') || '#111827';
  const themeKey = state.theme?.color || 'slate';
  let palette;
  if (weeklyCardStyle === 'white') {
    palette = {
      bg: '#f8fafc', border: '#e2e8f0', divider: '#e2e8f0',
      ink: '#0f172a', sub: '#64748b', muted: '#94a3b8',
      accent: (d.weightDiff != null && d.weightDiff > 0) ? '#dc2626' : '#0f172a',
      boxBg: '#ffffff', boxBorder: '#e2e8f0',
      logoBg: '#111827', logoFg: '#ffffff',
      pillBg: '#0f172a', pillInk: '#ffffff'
    };
  } else if (weeklyCardStyle === 'theme') {
    const darkText = themeKey === 'yellow';
    palette = {
      bg: themeHex, border: darkText ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.2)',
      divider: darkText ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.22)',
      ink: darkText ? '#1c1917' : '#ffffff',
      sub: darkText ? 'rgba(28,25,23,0.72)' : 'rgba(255,255,255,0.78)',
      muted: darkText ? 'rgba(28,25,23,0.52)' : 'rgba(255,255,255,0.55)',
      accent: darkText ? '#1c1917' : '#ffffff',
      boxBg: darkText ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.12)',
      boxBorder: darkText ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.20)',
      logoBg: darkText ? '#1c1917' : 'rgba(255,255,255,0.18)',
      logoFg: '#ffffff',
      pillBg: darkText ? '#1c1917' : '#ffffff',
      pillInk: darkText ? '#fef08a' : themeHex
    };
  } else {
    palette = {
      bg: '#0c111d', border: '#1e293b', divider: '#1e293b',
      ink: '#f8fafc', sub: '#94a3b8', muted: '#64748b',
      accent: '#ffffff',
      boxBg: '#111827', boxBorder: '#1e293b',
      logoBg: '#ffffff', logoFg: '#0c111d',
      pillBg: '#ffffff', pillInk: '#0c111d'
    };
  }

  const rr = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  // Base card fill & subtle border
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 4;
  rr(28, 28, W - 56, H - 56, 44);
  ctx.stroke();

  // Header brand row (matching Body Certification Card)
  ctx.fillStyle = palette.logoBg;
  rr(80, 92, 68, 68, 18);
  ctx.fill();
  ctx.fillStyle = palette.logoFg;
  ctx.font = '900 32px "Inter", "Apple SD Gothic Neo", sans-serif';
  ctx.fillText('M', 99, 138);

  ctx.fillStyle = palette.ink;
  ctx.font = '900 38px "Inter", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillText('마즌자로', 168, 128);
  ctx.fillStyle = palette.sub;
  ctx.font = '600 22px "Inter", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillText('MAJEUNJARO WEEKLY REPORT', 168, 158);

  // Period pill on top right
  ctx.fillStyle = palette.pillBg;
  rr(W - 300, 98, 220, 56, 28);
  ctx.fill();
  ctx.fillStyle = palette.pillInk;
  ctx.font = '800 24px "Inter", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('최근 7일 요약', W - 190, 135);
  ctx.textAlign = 'left';

  // Hero stat: Weekly weight change
  ctx.fillStyle = palette.sub;
  ctx.font = '700 28px "Inter", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillText('주간 체중 변화', 80, 268);

  ctx.fillStyle = palette.accent;
  ctx.font = '900 128px "Inter", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillText(d.weightDiffStr, 80, 412);

  const curWeightLabel = weeklyCardHideWeight ? '현재 체중 비공개' : `현재 체중 ${d.latestWeightStr}`;
  ctx.fillStyle = palette.sub;
  ctx.font = '600 30px "Inter", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillText(`${curWeightLabel}  ·  ${d.start.replace(/-/g, '.')} ~ ${d.today.replace(/-/g, '.')}`, 80, 472);

  // Divider
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(80, 526); ctx.lineTo(W - 80, 526); ctx.stroke();

  // Clean 2x2 stat grid
  const stats = [
    { label: '주간 투약', val: `${d.injCount}회 (${d.totalDose}mg)`, sub: '최근 7일 합산 투여량' },
    { label: '현재 추정 농도', val: `${d.currentConc} mg`, sub: '반감기 5일 모델 기준' },
    { label: '평균 식욕 억제', val: d.avgApp, sub: `식욕 기록 ${d.appCount}일 기준` },
    { label: '루틴 달성', val: `${d.habitLoggedDays} / 7일`, sub: `수분 ${d.waterGoalDays}일 · 단백질 ${d.proteinGoalDays}일` },
  ];

  const cw = 440, ch = 220, gap = 40;
  stats.forEach((st, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 80 + col * (cw + gap);
    const y = 576 + row * (ch + gap);
    ctx.fillStyle = palette.boxBg;
    rr(x, y, cw, ch, 28); ctx.fill();
    ctx.strokeStyle = palette.boxBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = palette.sub;
    ctx.font = '700 24px "Inter", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.fillText(st.label, x + 36, y + 60);

    ctx.fillStyle = palette.ink;
    ctx.font = '900 48px "Inter", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.fillText(st.val, x + 36, y + 132);

    ctx.fillStyle = palette.muted;
    ctx.font = '600 22px "Inter", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    ctx.fillText(st.sub, x + 36, y + 182);
  });

  // Footer divider & branding
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(80, 1140); ctx.lineTo(W - 80, 1140); ctx.stroke();

  ctx.fillStyle = palette.sub;
  ctx.font = '600 26px "Inter", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  const wkStat = (typeof getWorkoutStatsForRange === 'function') ? getWorkoutStatsForRange(d.start, d.today) : null;
  const wkLine = (wkStat && wkStat.count > 0)
    ? `주간 운동 ${wkStat.minutes}분 · 소모 ${wkStat.calories.toLocaleString()}kcal · 근력 ${wkStat.strengthSessions}회`
    : '꾸준한 기록이 가장 확실한 변화의 시작입니다.';
  ctx.fillText(wkLine, 80, 1202);

  ctx.fillStyle = palette.muted;
  ctx.font = '600 24px "Inter", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillText('majeunjaro.github.io', 80, 1252);

  ctx.textAlign = 'right';
  ctx.fillStyle = palette.muted;
  ctx.font = '600 22px "Inter", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  ctx.fillText(`발급일 ${d.today.replace(/-/g, '.')}`, W - 80, 1252);
  ctx.textAlign = 'left';

  return { canvas, today: d.today };
}

function openWeeklyCardModal() {
  try {
    const chk = document.getElementById('wc-hide-weight-chk');
    if (chk) chk.checked = weeklyCardHideWeight;
    document.getElementById('report-card-modal')?.classList.remove('hidden');
    if (typeof switchUnifiedCardModalTab === 'function') switchUnifiedCardModalTab('weekly');
  } catch (err) {
    console.error(err);
    showToast('주간 카드를 생성하지 못했습니다.');
  }
}

function closeWeeklyCardModal() {
  document.getElementById('report-card-modal')?.classList.add('hidden');
}

function downloadWeeklyCardPng() {
  try {
    const { canvas, today } = renderWeeklyCardCanvas();
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `마즌자로_주간요약_${today}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('주간 요약 PNG 이미지를 저장했습니다.');
  } catch (err) {
    console.error(err);
    showToast('이미지 저장에 실패했습니다.');
  }
}

async function shareWeeklyCard() {
  try {
    const { canvas, today } = renderWeeklyCardCanvas();
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('이미지 생성 실패');
    const filename = `마즌자로_주간요약_${today}.png`;
    const file = new File([blob], filename, { type: 'image/png' });
    const text = `최근 7일 마즌자로 주간 요약 (${today})\n마즌자로: https://majeunjaro.github.io`;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: `마즌자로 주간 요약 (${today})`, text, files: [file] });
      showToast('주간 요약 이미지를 공유했습니다.');
    } else {
      downloadWeeklyCardPng();
      showToast('이 환경은 파일 공유를 지원하지 않아 PNG로 저장했습니다.');
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    console.error(err);
    showToast('공유에 실패했습니다. PNG 저장을 이용해 주세요.');
  }
}


// ===== 대시보드 홈 순서 · 3그룹(홈 표시 / 접어두기 / 숨기기) 커스터마이저 =====
const DASH_LAYOUT_KEY = 'mj_dash_layout_v3';
const DASH_LAYOUT_V2_KEY = 'mj_dash_layout_v2';
const DASH_LAYOUT_LEGACY_KEY = 'mj_dash_layout_v1';
const SPLIT_HERO_IDS = ['hero_summary', 'quick_btns', 'water_bar', 'fasting', 'status_card'];
const DEFAULT_DASH_LAYOUT = [
  { id: 'hero_summary', label: '다음 투약 요약', mode: 'home' },
  { id: 'quick_btns', label: '빠른 기록 버튼', mode: 'home' },
  { id: 'water_bar', label: '오늘 물', mode: 'home' },
  { id: 'fasting', label: '공복 타이머', mode: 'home' },
  { id: 'status_card', label: '내 현황', mode: 'home' },
  { id: 'chart', label: '농도 변화 그래프', mode: 'home' },
  { id: 'meds', label: '투약 기록 · 컨디션 (식욕/부작용/퀵펜)', mode: 'fold' },
  { id: 'meals', label: '식단 · 운동 요약', mode: 'fold' },
  { id: 'next_dose', label: '다음 투약 예정일 상세', mode: 'fold' },
  { id: 'calendar', label: '통합 월간 달력', mode: 'fold' },
  { id: 'compare', label: '마운자로 vs 위고비 비교표', mode: 'fold' },
  { id: 'pk_faq', label: '약동학 원리 · 의학적 안내 & FAQ', mode: 'fold' },
  { id: 'column', label: '실전 심층 가이드 칼럼', mode: 'fold' },
];

function loadDashLayout() {
  const defMap = new Map(DEFAULT_DASH_LAYOUT.map(d => [d.id, d]));
  const validModes = new Set(['home', 'fold', 'hide']);
  try {
    let saved = JSON.parse(localStorage.getItem(DASH_LAYOUT_KEY) || 'null');
    if (!Array.isArray(saved) || saved.length === 0) {
      // Migrate v2 layout (expanding bundled 'hero' into 5 individual blocks)
      const v2 = JSON.parse(localStorage.getItem(DASH_LAYOUT_V2_KEY) || 'null');
      if (Array.isArray(v2) && v2.length > 0) {
        saved = [];
        v2.forEach(s => {
          if (s?.id === 'hero') {
            const hm = validModes.has(s.mode) ? s.mode : 'home';
            SPLIT_HERO_IDS.forEach(hid => saved.push({ id: hid, mode: hm }));
          } else if (s?.id) {
            saved.push({ id: s.id, mode: s.mode });
          }
        });
      }
    }
    if (!Array.isArray(saved) || saved.length === 0) {
      // Backwards-compat: migrate legacy v1 { id, visible } layout
      const legacy = JSON.parse(localStorage.getItem(DASH_LAYOUT_LEGACY_KEY) || 'null');
      if (Array.isArray(legacy) && legacy.length > 0) {
        saved = [];
        legacy.forEach(s => {
          if (s?.id === 'hero') {
            const hm = s?.visible === false ? 'hide' : 'home';
            SPLIT_HERO_IDS.forEach(hid => saved.push({ id: hid, mode: hm }));
          } else {
            saved.push({
              id: s?.id,
              mode: s?.visible === false ? 'hide' : (defMap.get(s?.id)?.mode || 'fold')
            });
          }
        });
      }
    }
    if (Array.isArray(saved) && saved.length > 0) {
      const seen = new Set();
      const merged = [];
      saved.forEach(s => {
        if (s && defMap.has(s.id) && !seen.has(s.id)) {
          seen.add(s.id);
          const def = defMap.get(s.id);
          const mode = validModes.has(s.mode) ? s.mode : (s.visible === false ? 'hide' : def.mode);
          merged.push({ id: def.id, label: def.label, mode });
        }
      });
      DEFAULT_DASH_LAYOUT.forEach(d => {
        if (!seen.has(d.id)) merged.push({ ...d });
      });
      return merged;
    }
  } catch (_) {}
  return DEFAULT_DASH_LAYOUT.map(d => ({ ...d }));
}

function saveDashLayout(layout) {
  try {
    localStorage.setItem(DASH_LAYOUT_KEY, JSON.stringify(layout.map(({ id, mode }) => ({ id, mode }))));
  } catch (_) {}
}

function getDashBlockEl(container, id) {
  return container.querySelector(`[data-dash-block="${id}"]`);
}

function applyDashLayout() {
  const container = document.getElementById('tab-dashboard');
  if (!container) return;
  const layout = loadDashLayout();
  const anchor = document.getElementById('dash-toolbar-home-slot') || document.getElementById('dash-top-toolbar');
  const legacyHero = container.querySelector('[data-dash-block="hero"]');
  if (legacyHero) legacyHero.classList.add('hidden');

  const moreBody = document.getElementById('toss-home-more-body');
  const moreToggleWrap = moreBody
    ? container.querySelector('button[onclick*="toss-home-more-body"]')?.closest('div')
    : null;
  const articlesBody = document.getElementById('dash-info-articles-body');
  const articlesToggleWrap = articlesBody
    ? container.querySelector('button[onclick*="dash-info-articles-body"]')?.closest('div')
    : null;
  const articleIds = new Set(['compare', 'pk_faq', 'column']);

  const homeFrag = document.createDocumentFragment();
  const foldFrag = document.createDocumentFragment();
  const articlesFoldFrag = document.createDocumentFragment();
  let foldCount = 0;

  layout.forEach(item => {
    const el = getDashBlockEl(container, item.id);
    if (!el) return;
    if (item.mode === 'hide') {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    if (item.mode === 'home') {
      homeFrag.appendChild(el);
    } else if (articlesBody && articleIds.has(item.id)) {
      articlesFoldFrag.appendChild(el);
      foldCount++;
    } else if (moreBody) {
      foldFrag.appendChild(el);
      foldCount++;
    } else {
      homeFrag.appendChild(el);
    }
  });

  if (anchor && homeFrag.childNodes.length) {
    anchor.after(homeFrag);
  }
  if (moreBody) {
    if (articlesToggleWrap && articlesToggleWrap.parentElement === moreBody) {
      if (foldFrag.childNodes.length) moreBody.insertBefore(foldFrag, articlesToggleWrap);
    } else if (foldFrag.childNodes.length) {
      moreBody.prepend(foldFrag);
    }
  }
  if (articlesBody && articlesFoldFrag.childNodes.length) {
    articlesBody.appendChild(articlesFoldFrag);
  }
  if (articlesToggleWrap) {
    articlesToggleWrap.classList.toggle('hidden', articlesFoldFrag.childNodes.length === 0);
  }
  if (moreToggleWrap) {
    moreToggleWrap.classList.toggle('hidden', foldCount === 0);
    if (foldCount === 0 && moreBody) moreBody.classList.add('hidden');
  }
  if (typeof renderUnifiedCalendars === 'function') renderUnifiedCalendars();
}

function renderDashLayoutModalList() {
  const box = document.getElementById('dash-layout-list');
  if (!box) return;
  const layout = loadDashLayout();
  const groups = [
    { key: 'home', title: '홈 표시', desc: '홈 화면에 바로 보여요' },
    { key: 'fold', title: '접어두기', desc: '하단 더보기 안에 보관돼요' },
    { key: 'hide', title: '숨기기', desc: '화면에서 숨겨져요' },
  ];

  const modeBtn = (id, curMode, targetMode, label) => {
    const active = curMode === targetMode;
    return `<button type="button" onclick="setDashLayoutItemMode('${id}', '${targetMode}')" class="px-2 py-1 rounded-lg text-[10px] font-bold border transition-all" style="${
      active
        ? 'background:var(--mj-accent);border-color:var(--mj-accent);color:#fff;'
        : 'background:#fff;border-color:#e2e8f0;color:#64748b;'
    }">${label}</button>`;
  };

  box.innerHTML = groups.map(g => {
    const items = layout.filter(it => it.mode === g.key);
    return `
      <div class="space-y-1.5">
        <div class="flex items-center justify-between px-1 pt-1">
          <div class="flex items-center gap-1.5">
            <span class="text-xs font-extrabold text-slate-800">${g.title}</span>
            <span class="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold">${items.length}</span>
          </div>
          <span class="text-[10px] text-slate-400 font-semibold">${g.desc}</span>
        </div>
        ${items.length === 0
          ? `<div class="rounded-xl border border-dashed border-slate-200 px-3 py-2.5 text-[11px] text-slate-400 text-center">항목 없음</div>`
          : items.map((item, idx) => `
            <div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <span class="font-bold text-slate-800 truncate min-w-0 flex-1">${item.label}</span>
              <div class="flex items-center gap-1 shrink-0">
                ${modeBtn(item.id, item.mode, 'home', '홈')}
                ${modeBtn(item.id, item.mode, 'fold', '접기')}
                ${modeBtn(item.id, item.mode, 'hide', '숨김')}
                ${g.key !== 'hide' ? `
                  <button type="button" onclick="moveDashLayoutItemInGroup('${item.id}', -1)" ${idx === 0 ? 'disabled' : ''} class="ml-0.5 px-1.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-30 font-bold text-[11px]">↑</button>
                  <button type="button" onclick="moveDashLayoutItemInGroup('${item.id}', 1)" ${idx === items.length - 1 ? 'disabled' : ''} class="px-1.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-30 font-bold text-[11px]">↓</button>
                ` : ''}
              </div>
            </div>
          `).join('')}
      </div>`;
  }).join('<div class="h-2"></div>');
}

function openDashLayoutModal() {
  renderDashLayoutModalList();
  document.getElementById('dash-layout-modal')?.classList.remove('hidden');
}

function closeDashLayoutModal() {
  document.getElementById('dash-layout-modal')?.classList.add('hidden');
}

function setDashLayoutItemMode(id, mode) {
  const layout = loadDashLayout();
  const idx = layout.findIndex(x => x.id === id);
  if (idx < 0) return;
  const [item] = layout.splice(idx, 1);
  item.mode = mode;
  // Append to end of target group so placement feels natural
  let insertAt = layout.length;
  for (let i = layout.length - 1; i >= 0; i--) {
    if (layout[i].mode === mode) { insertAt = i + 1; break; }
  }
  layout.splice(insertAt, 0, item);
  saveDashLayout(layout);
  applyDashLayout();
  renderDashLayoutModalList();
}

function moveDashLayoutItemInGroup(id, dir) {
  const layout = loadDashLayout();
  const curIdx = layout.findIndex(x => x.id === id);
  if (curIdx < 0) return;
  const mode = layout[curIdx].mode;
  const groupIndices = layout.map((x, i) => (x.mode === mode ? i : -1)).filter(i => i >= 0);
  const pos = groupIndices.indexOf(curIdx);
  const nextPos = pos + dir;
  if (nextPos < 0 || nextPos >= groupIndices.length) return;
  const swapIdx = groupIndices[nextPos];
  const tmp = layout[curIdx];
  layout[curIdx] = layout[swapIdx];
  layout[swapIdx] = tmp;
  saveDashLayout(layout);
  applyDashLayout();
  renderDashLayoutModalList();
}

function resetDashLayout() {
  saveDashLayout(DEFAULT_DASH_LAYOUT);
  applyDashLayout();
  renderDashLayoutModalList();
  if (typeof showToast === 'function') showToast('홈 화면 구성을 기본값으로 복원했어요.');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(applyDashLayout, 0));
} else {
  setTimeout(applyDashLayout, 0);
}


// ===== PC 화면 가로 폭 전환 (기본 1152px / 넓게 1536px / 전체 96vw) =====
const PC_WIDTH_KEY = 'mj_pc_width_mode_v1';
const PC_WIDTH_MODES = [
  { id: 'default', label: '기본 (100%)', cls: 'max-w-6xl' },
  { id: 'wide', label: '넓게 (110%)', cls: 'max-w-[1440px]' },
  { id: 'full', label: '전체 (116%)', cls: 'max-w-[96vw]' },
];

function applyPcWidthMode() {
  let saved = 'default';
  try { saved = localStorage.getItem(PC_WIDTH_KEY) || 'default'; } catch (_) {}
  const mode = PC_WIDTH_MODES.find(m => m.id === saved) || PC_WIDTH_MODES[0];
  document.documentElement.setAttribute('data-pc-width', mode.id);
  document.querySelectorAll('[data-pc-width-container]').forEach(el => {
    PC_WIDTH_MODES.forEach(m => el.classList.remove(m.cls));
    el.classList.add(mode.cls);
  });
  const btn = document.getElementById('pc-width-toggle-btn');
  if (btn) btn.innerHTML = `<span>↔ 폭: ${mode.label}</span>`;
  if (typeof renderDashboard === 'function') setTimeout(() => { try { renderDashboard(); } catch (_) {} }, 60);
}

function cyclePcWidthMode() {
  let saved = 'default';
  try { saved = localStorage.getItem(PC_WIDTH_KEY) || 'default'; } catch (_) {}
  const idx = PC_WIDTH_MODES.findIndex(m => m.id === saved);
  const next = PC_WIDTH_MODES[(idx + 1) % PC_WIDTH_MODES.length];
  try { localStorage.setItem(PC_WIDTH_KEY, next.id); } catch (_) {}
  applyPcWidthMode();
  showToast(`PC 화면 폭을 '${next.label}' 모드로 변경했습니다.`);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(applyPcWidthMode, 0));
} else {
  setTimeout(applyPcWidthMode, 0);
}



function getRecommendedWaterGoalMl() {
  let w = NaN;
  try {
    const sorted = typeof getSortedBodyLogs === 'function' ? getSortedBodyLogs() : [];
    if (sorted.length > 0) w = Number(sorted[sorted.length - 1].weight);
  } catch (_) {}
  if (!Number.isFinite(w) || w < 20) {
    w = Number(state.profile?.currentWeight || state.profile?.startWeight || NaN);
  }
  if (!Number.isFinite(w) || w < 20 || w > 250) return 2000;
  const raw = Math.round((w * 30) / 100) * 100;
  return Math.max(1500, Math.min(3500, raw));
}

function renderQuickWaterBar() {
  const fillEl = document.getElementById('toss-water-fill');
  const txtEl = document.getElementById('toss-water-text');
  const pctEl = document.getElementById('toss-water-pct');
  if (!fillEl || !txtEl || !pctEl) return;
  const today = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10);
  const current = Math.max(0, Math.round(Number(state.dailyHabits?.[today]?.water) || 0));
  const goal = getRecommendedWaterGoalMl();
  const pct = Math.max(0, Math.min(100, Math.round((current / goal) * 100)));
  const done = current >= goal;
  fillEl.style.width = `${pct}%`;
  fillEl.setAttribute('data-empty', pct <= 0 ? '1' : '0');
  fillEl.setAttribute('data-done', done ? '1' : '0');
  fillEl.style.background = done
    ? 'linear-gradient(90deg, rgba(16,185,129,0.24), rgba(52,211,153,0.16))'
    : 'linear-gradient(90deg, rgba(56,189,248,0.22), rgba(14,165,233,0.16))';
  txtEl.textContent = `${current.toLocaleString()} / ${goal.toLocaleString()}mL`;
  txtEl.className = `text-[12px] font-extrabold tabular-nums whitespace-nowrap ${done ? 'text-emerald-700' : 'text-sky-700'}`;
  pctEl.textContent = done ? '달성!' : `${pct}%`;
  pctEl.className = `text-[10px] font-bold whitespace-nowrap ${done ? 'text-emerald-600' : 'text-slate-500'}`;
}

let _mjWaterWaveTimer = null;

function triggerQuickWaterWave() {
  const fillEl = document.getElementById('toss-water-fill');
  if (!fillEl) return;
  fillEl.classList.remove('is-waving');
  void fillEl.offsetWidth;
  fillEl.classList.add('is-waving');
  if (_mjWaterWaveTimer) clearTimeout(_mjWaterWaveTimer);
  _mjWaterWaveTimer = setTimeout(() => {
    fillEl.classList.remove('is-waving');
    _mjWaterWaveTimer = null;
  }, 1250);
}

function adjustQuickWater(deltaMl) {
  const today = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10);
  if (!state.dailyHabits || typeof state.dailyHabits !== 'object') state.dailyHabits = {};
  if (!state.dailyHabits[today] || typeof state.dailyHabits[today] !== 'object') state.dailyHabits[today] = {};
  const prev = Math.max(0, Math.round(Number(state.dailyHabits[today].water) || 0));
  const next = Math.max(0, prev + Math.round(Number(deltaMl) || 0));
  state.dailyHabits[today].water = next;
  saveAll();
  renderQuickWaterBar();
  if (prev !== next) triggerQuickWaterWave();
  if (typeof renderBody === 'function') renderBody();
  if (deltaMl > 0) showToast(`물 +${deltaMl}mL 기록 (오늘 ${next.toLocaleString()}mL)`);
  else if (prev !== next) showToast(`물 ${deltaMl}mL 되돌림 (오늘 ${next.toLocaleString()}mL)`);
}

function renderTossHomeSummary() {
  const kickerEl = document.getElementById('toss-hero-kicker');
  const titleEl = document.getElementById('toss-hero-title');
  const subEl = document.getElementById('toss-hero-sub');
  const statusEl = document.getElementById('toss-home-status-rows');
  if (!kickerEl || !titleEl || !subEl || !statusEl) return;
  renderQuickWaterBar();

  const sortedInj = typeof getSortedInjections === 'function' ? getSortedInjections() : [];
  const nextSched = (sortedInj.length > 0 && typeof getNextInjectionSchedule === 'function')
    ? getNextInjectionSchedule(sortedInj)
    : null;
  const regDose = Number(state.regimen?.dose || 5);
  const regIv = Number(state.regimen?.interval || 7);

  let concToday = 0;
  try {
    if (typeof calcConcOnDate === 'function') {
      concToday = Number(calcConcOnDate(sortedInj, getTodayStr(), true) || 0);
    }
  } catch (_) {}

  if (nextSched?.date) {
    const dtParts = String(nextSched.date).split('-');
    const mm = Number(dtParts[1] || 0);
    const dd = Number(dtParts[2] || 0);
    const diffMs = new Date(`${nextSched.date}T00:00:00`).getTime() - new Date(`${getTodayStr()}T00:00:00`).getTime();
    const diffDays = Math.round(diffMs / 86400000);
    kickerEl.textContent = diffDays === 0
      ? '오늘이 투약 예정일이에요'
      : diffDays === 1
        ? '다음 투약까지 하루 남았어요'
        : diffDays > 1
          ? `다음 투약까지 ${diffDays}일 남았어요`
          : `예정일이 ${Math.abs(diffDays)}일 지났어요`;
    titleEl.textContent = `${mm}월 ${dd}일 · ${regDose}mg`;
  } else {
    kickerEl.textContent = '아직 투약 기록이 없어요';
    titleEl.textContent = '첫 투약을 기록해 보세요';
  }
  subEl.textContent = `예상 체내 농도 ${concToday.toFixed(2)}mg · 오늘 기준`;

  const bLogs = (Array.isArray(state.bodyLogs) ? state.bodyLogs : [])
    .filter(b => Number(b.weight) > 0)
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  const latestB = bLogs.length ? bLogs[bLogs.length - 1] : null;
  const hsRange = ['since_inj', 'all', 'custom'].includes(state.homeStatusRange) ? state.homeStatusRange : 'since_inj';

  let scopedLogs = bLogs;
  let rangePrefix = '전체 기준';
  if (hsRange === 'since_inj') {
    if (sortedInj.length > 0 && bLogs.length > 0) {
      const firstInjDate = sortedInj[0].date;
      const onOrAfter = bLogs.filter(b => b.date >= firstInjDate);
      const beforeClose = bLogs.filter(b => b.date < firstInjDate);
      const baseCandidate = beforeClose.length > 0 ? beforeClose[beforeClose.length - 1] : null;
      scopedLogs = baseCandidate ? [baseCandidate, ...onOrAfter] : onOrAfter;
      rangePrefix = '첫 투약 후';
    } else {
      scopedLogs = bLogs;
      rangePrefix = '전체 기준';
    }
  } else if (hsRange === 'custom') {
    const sD = state.homeStatusStart || '';
    const eD = state.homeStatusEnd || '';
    const f = bLogs.filter(b => (!sD || b.date >= sD) && (!eD || b.date <= eD));
    scopedLogs = f;
    rangePrefix = '기간 기준';
  }

  const endB = scopedLogs.length ? scopedLogs[scopedLogs.length - 1] : latestB;
  const baseB = scopedLogs.length ? scopedLogs[0] : null;
  const diffW = (endB && baseB && scopedLogs.length >= 2) ? (Number(endB.weight) - Number(baseB.weight)) : null;

  const weightVal = latestB ? `${Number(latestB.weight).toFixed(1)}kg` : '미입력';
  const weightSub = diffW !== null
    ? `${rangePrefix} ${diffW > 0 ? '+' : ''}${diffW.toFixed(1)}kg`
    : (latestB ? `${rangePrefix} 기록 부족` : '체성분을 등록해 보세요');

  const getFat = (b) => {
    if (!b) return null;
    const raw = b.fatMass ?? b.fat ?? b.bodyFat;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const getMuscle = (b) => {
    if (!b) return null;
    const n = Number(b.muscle);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const compLogs = bLogs.filter(b => getMuscle(b) !== null || getFat(b) !== null);
  const latestComp = compLogs.length ? compLogs[compLogs.length - 1] : null;
  const scopedComp = scopedLogs.filter(b => getMuscle(b) !== null || getFat(b) !== null);

  let compRow = null;
  if (latestComp) {
    const curM = getMuscle(latestComp);
    const curF = getFat(latestComp);
    const valParts = [];
    if (curM !== null) valParts.push(`근육 ${curM.toFixed(1)}kg`);
    if (curF !== null) valParts.push(`체지방 ${curF.toFixed(1)}kg`);

    const subParts = [];
    const mLogs = scopedComp.filter(b => getMuscle(b) !== null);
    if (mLogs.length >= 2) {
      const mD = getMuscle(mLogs[mLogs.length - 1]) - getMuscle(mLogs[0]);
      subParts.push(`근육 ${mD > 0 ? '+' : ''}${mD.toFixed(1)}kg`);
    }
    const fLogs = scopedComp.filter(b => getFat(b) !== null);
    if (fLogs.length >= 2) {
      const fD = getFat(fLogs[fLogs.length - 1]) - getFat(fLogs[0]);
      subParts.push(`체지방 ${fD > 0 ? '+' : ''}${fD.toFixed(1)}kg`);
    }
    const compSub = subParts.length > 0 ? `${rangePrefix} ${subParts.join(' · ')}` : `${latestComp.date} 기준`;
    compRow = { label: '체성분 요약', val: valParts.join(' · '), sub: compSub, go: "openBodyWithProfile()", big: false };
  }

  const pfCnt = (typeof DOSES !== 'undefined' ? DOSES : [2.5,5,7.5,10,12.5,15])
    .reduce((s, d) => s + Number(state.penStock?.byDose?.[String(d)] || 0), 0);
  const kpOv = typeof getKwikpenOverview === 'function' ? getKwikpenOverview() : { totalShotsLeft: 0, unopenedPens: 0 };
  const totalShots = pfCnt + Number(kpOv.totalShotsLeft || 0);
  let runoutTxt = '재고를 등록해 주세요';
  try {
    if (typeof computeCombinedRoadmap === 'function' && totalShots > 0) {
      const rm = state.roadmapSource === 'both'
        ? computeCombinedRoadmap(sortedInj)
        : state.roadmapSource === 'kwikpen' && typeof computeKwikpenRoadmap === 'function'
          ? computeKwikpenRoadmap(sortedInj)
          : (typeof computePenRoadmap === 'function' ? computePenRoadmap(sortedInj) : null);
      if (rm?.schedule?.length) {
        const endStr = formatDateStr(new Date(rm.schedule[rm.schedule.length - 1].ts));
        const ep = endStr.split('-');
        runoutTxt = `${ep[0]}년 ${Number(ep[1])}월 ${Number(ep[2])}일 소진 예정`;
      }
    }
  } catch (_) {}

  const stockVal = totalShots > 0 ? `총 ${totalShots}회분` : '재고 없음';
  const cycleVal = `${regIv}일 간격`;
  const cycleSub = state.activeRoadmapStage
    ? `로드맵 단계 적용 중 · ${regDose}mg`
    : `기본 설정 · ${regDose}mg`;

  const rows = [
    { label: '현재 체중', val: weightVal, sub: weightSub, go: "openBodyWithProfile()", big: true },
  ];
  if (compRow) rows.push(compRow);
  rows.push(
    { label: '보유 재고', val: stockVal, sub: runoutTxt, go: "switchTab('stock')", big: true },
    { label: '현재 주기', val: cycleVal, sub: cycleSub, go: "switchTab('injections')", big: true },
  );

  statusEl.innerHTML = rows.map(r => `
    <button type="button" onclick="${r.go}" class="w-full flex items-center justify-between py-2 text-left border-b border-[var(--mj-line)] last:border-b-0 hover:opacity-80 transition-opacity">
      <span class="text-[14px] font-semibold text-[var(--mj-ink-sub)] shrink-0">${r.label}</span>
      <span class="text-right min-w-0">
        <span class="block ${r.big ? 'text-[19px] sm:text-[20px]' : 'text-[15px] sm:text-[16px] whitespace-nowrap'} font-extrabold leading-tight text-[var(--mj-ink)] tabular-nums">${r.val}</span>
        <span class="block text-[11px] font-medium leading-tight text-[var(--mj-ink-muted)] mt-0.5">${r.sub}</span>
      </span>
    </button>
  `).join('');
  if (typeof renderHomeQuickConditionBar === 'function') renderHomeQuickConditionBar();
}


// ===== 홈 1줄 원터치 식욕·부작용 체크 바 & 기록 직후 팝업 =====
const COND_NONE_KEY = 'mj_cond_none_v1';
const SHORT_APPETITE_LABELS = { 1: '입터짐', 2: '허기', 3: '보통', 4: '잘잡힘', 5: '완벽' };
const SHORT_EFFECT_LABELS = { nausea: '울렁', heartburn: '속쓰림', constipation: '변비', fatigue: '피로', diarrhea: '설사', headache: '두통' };

function loadCondNoneMap() {
  try { return JSON.parse(localStorage.getItem(COND_NONE_KEY) || '{}') || {}; } catch (_) { return {}; }
}
function saveCondNoneMap(map) {
  try { localStorage.setItem(COND_NONE_KEY, JSON.stringify(map)); } catch (_) {}
}
function isTodayEffectNone(dateStr) {
  return Boolean(loadCondNoneMap()[dateStr]);
}
function setTodayEffectNone(on) {
  const today = (typeof getTodayStr === 'function') ? getTodayStr() : new Date().toISOString().slice(0, 10);
  const map = loadCondNoneMap();
  if (on) {
    map[today] = true;
    if (state.sideEffectLogs && typeof state.sideEffectLogs === 'object') {
      delete state.sideEffectLogs[today];
    }
  } else {
    delete map[today];
  }
  saveCondNoneMap(map);
  saveAll();
  renderHomeQuickConditionBar();
  renderQuickConditionModalBody();
  if (typeof renderDashboard === 'function') renderDashboard();
}

function setTodayAppetiteScore(score) {
  const today = (typeof getTodayStr === 'function') ? getTodayStr() : new Date().toISOString().slice(0, 10);
  if (!state.appetiteLogs || typeof state.appetiteLogs !== 'object') state.appetiteLogs = {};
  if (state.appetiteLogs[today] === score) {
    delete state.appetiteLogs[today];
  } else {
    state.appetiteLogs[today] = score;
  }
  saveAll();
  renderHomeQuickConditionBar();
  renderQuickConditionModalBody();
  if (typeof renderDashboard === 'function') renderDashboard();
}

function toggleTodaySideEffect(effectId) {
  const today = (typeof getTodayStr === 'function') ? getTodayStr() : new Date().toISOString().slice(0, 10);
  if (!state.sideEffectLogs || typeof state.sideEffectLogs !== 'object') state.sideEffectLogs = {};
  const map = loadCondNoneMap();
  if (map[today]) { delete map[today]; saveCondNoneMap(map); }
  const cur = Array.isArray(state.sideEffectLogs[today]) ? [...state.sideEffectLogs[today]] : [];
  const i = cur.indexOf(effectId);
  if (i >= 0) cur.splice(i, 1);
  else cur.push(effectId);
  if (cur.length === 0) delete state.sideEffectLogs[today];
  else state.sideEffectLogs[today] = cur;
  saveAll();
  renderHomeQuickConditionBar();
  renderQuickConditionModalBody();
  if (typeof renderDashboard === 'function') renderDashboard();
}

function renderHomeQuickConditionBar() {
  const el = document.getElementById('home-quick-condition-bar');
  if (!el) return;
  const today = (typeof getTodayStr === 'function') ? getTodayStr() : new Date().toISOString().slice(0, 10);
  const curScore = state.appetiteLogs?.[today] || null;
  const curEffects = Array.isArray(state.sideEffectLogs?.[today]) ? state.sideEffectLogs[today] : [];
  const isNone = isTodayEffectNone(today) && curEffects.length === 0;
  const sideDone = isNone || curEffects.length > 0;

  // Hide this bar for the rest of today once BOTH appetite & side-effect(or 없음) are checked
  if (curScore && sideDone) {
    el.classList.add('hidden');
    return;
  }
  el.classList.remove('hidden');

  const scores = (typeof APPETITE_SCORES !== 'undefined' && Array.isArray(APPETITE_SCORES))
    ? APPETITE_SCORES
    : [
        { score: 1, label: '입터짐' }, { score: 2, label: '허기짐' },
        { score: 3, label: '보통' }, { score: 4, label: '잘 잡힘' }, { score: 5, label: '완벽 차단' }
      ];
  const effects = (typeof SIDE_EFFECT_OPTIONS !== 'undefined' && Array.isArray(SIDE_EFFECT_OPTIONS))
    ? SIDE_EFFECT_OPTIONS
    : [
        { id: 'nausea', label: '울렁거림' }, { id: 'heartburn', label: '속쓰림' },
        { id: 'constipation', label: '변비' }, { id: 'fatigue', label: '피로감' },
        { id: 'diarrhea', label: '설사' }, { id: 'headache', label: '두통' }
      ];

  const statusParts = [];
  if (curScore) statusParts.push(SHORT_APPETITE_LABELS[curScore] || `${curScore}점`);
  if (isNone) statusParts.push('부작용 없음');
  else if (curEffects.length) statusParts.push(curEffects.map(id => SHORT_EFFECT_LABELS[id] || id).join('·'));
  const statusText = statusParts.length ? statusParts.join(' / ') : '식욕·부작용 체크 시 오늘 숨김';

  el.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <div class="text-[13px] font-extrabold" style="color:var(--mj-ink);">오늘 컨디션</div>
      <div class="text-[11px] font-bold" style="color:${statusParts.length ? 'var(--mj-accent)' : 'var(--mj-ink-sub)'};">${statusText}</div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-[11px] font-bold mr-0.5" style="color:var(--mj-ink-sub);">식욕 억제</span>
        ${scores.map(it => {
          const active = curScore === it.score;
          return `<button type="button" onclick="setTodayAppetiteScore(${it.score})" class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all" style="${active ? 'background:var(--mj-accent);border-color:var(--mj-accent);color:#fff;' : 'background:var(--mj-surface-sub);border-color:transparent;color:var(--mj-ink);'}">${SHORT_APPETITE_LABELS[it.score] || it.label}</button>`;
        }).join('')}
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-[11px] font-bold mr-0.5" style="color:var(--mj-ink-sub);">부작용</span>
        <button type="button" onclick="setTodayEffectNone(${!isNone})" class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all" style="${isNone ? 'background:var(--mj-accent);border-color:var(--mj-accent);color:#fff;' : 'background:var(--mj-surface-sub);border-color:transparent;color:var(--mj-ink);'}">없음</button>
        ${effects.map(ef => {
          const active = curEffects.includes(ef.id);
          return `<button type="button" onclick="toggleTodaySideEffect('${ef.id}')" class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all" style="${active ? 'background:var(--mj-accent);border-color:var(--mj-accent);color:#fff;' : 'background:var(--mj-surface-sub);border-color:transparent;color:var(--mj-ink-sub);'}">${SHORT_EFFECT_LABELS[ef.id] || ef.label}</button>`;
        }).join('')}
      </div>
    </div>
  `;
}

function renderQuickConditionModalBody() {
  const sBox = document.getElementById('qc-modal-scores');
  const eBox = document.getElementById('qc-modal-effects');
  if (!sBox || !eBox) return;
  const today = (typeof getTodayStr === 'function') ? getTodayStr() : new Date().toISOString().slice(0, 10);
  const curScore = state.appetiteLogs?.[today] || null;
  const curEffects = Array.isArray(state.sideEffectLogs?.[today]) ? state.sideEffectLogs[today] : [];
  const isNone = isTodayEffectNone(today) && curEffects.length === 0;
  const scores = (typeof APPETITE_SCORES !== 'undefined' && Array.isArray(APPETITE_SCORES)) ? APPETITE_SCORES : [];
  const effects = (typeof SIDE_EFFECT_OPTIONS !== 'undefined' && Array.isArray(SIDE_EFFECT_OPTIONS)) ? SIDE_EFFECT_OPTIONS : [];

  sBox.innerHTML = scores.map(it => {
    const active = curScore === it.score;
    return `<button type="button" onclick="setTodayAppetiteScore(${it.score})" class="flex flex-col items-center justify-center py-2.5 px-1 rounded-xl border text-center transition-all" style="${active ? 'background:var(--mj-accent);border-color:var(--mj-accent);color:#fff;' : 'background:var(--mj-surface-sub);border-color:transparent;color:var(--mj-ink);'}">
      <span class="text-xs font-extrabold">${SHORT_APPETITE_LABELS[it.score] || it.label}</span>
    </button>`;
  }).join('');

  eBox.innerHTML = `<button type="button" onclick="setTodayEffectNone(${!isNone})" class="px-3 py-1.5 rounded-full text-xs font-bold border transition-all" style="${isNone ? 'background:var(--mj-accent);border-color:var(--mj-accent);color:#fff;' : 'background:var(--mj-surface-sub);border-color:transparent;color:var(--mj-ink);'}">없음</button>` +
    effects.map(ef => {
      const active = curEffects.includes(ef.id);
      return `<button type="button" onclick="toggleTodaySideEffect('${ef.id}')" class="px-3 py-1.5 rounded-full text-xs font-bold border transition-all" style="${active ? 'background:var(--mj-accent);border-color:var(--mj-accent);color:#fff;' : 'background:var(--mj-surface-sub);border-color:transparent;color:var(--mj-ink);'}">${ef.emoji || ''} ${ef.label}</button>`;
    }).join('');
}

function openQuickConditionModal(reasonLabel) {
  const modal = document.getElementById('quick-condition-modal');
  if (!modal) return;
  const sub = document.getElementById('qc-modal-sub');
  if (sub) sub.textContent = reasonLabel
    ? `${reasonLabel} 저장 완료! 오늘 식욕·부작용도 가볍게 체크해 보세요.`
    : '눌러두면 내 마지노선 농도를 자동으로 분석해요.';
  renderQuickConditionModalBody();
  modal.classList.remove('hidden');
}

function closeQuickConditionModal() {
  document.getElementById('quick-condition-modal')?.classList.add('hidden');
}

function finishQuickConditionModal() {
  closeQuickConditionModal();
  if (typeof showToast === 'function') showToast('오늘 컨디션 체크를 저장했어요!');
}


// ===== 홈 AI 리포트 팝업 (기존 #body-report-card 노드 그대로 이동·복원) =====
let __mjBodyReportPlaceholder = null;

function openAiReportModal() {
  const modal = document.getElementById('ai-report-modal');
  const slot = document.getElementById('ai-report-modal-slot');
  const card = document.getElementById('body-report-card');
  if (!modal || !slot || !card) {
    if (typeof switchTab === 'function') switchTab('body');
    return;
  }
  if (!__mjBodyReportPlaceholder) {
    __mjBodyReportPlaceholder = document.createComment('mj-body-report-home');
    card.parentNode.insertBefore(__mjBodyReportPlaceholder, card);
  }
  slot.appendChild(card);
  card.classList.remove('hidden');
  if (typeof renderBody === 'function') renderBody();
  modal.classList.remove('hidden');
}

function closeAiReportModal() {
  const modal = document.getElementById('ai-report-modal');
  const card = document.getElementById('body-report-card');
  if (modal) modal.classList.add('hidden');
  if (card && __mjBodyReportPlaceholder && __mjBodyReportPlaceholder.parentNode) {
    __mjBodyReportPlaceholder.parentNode.insertBefore(card, __mjBodyReportPlaceholder.nextSibling);
  }
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => setTimeout(syncFastingSecondTicker, 200));
} else {
  setTimeout(syncFastingSecondTicker, 200);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state?.fasting?.active && isFastingShowSeconds()) {
    renderDailyHabitWidget();
  }
});
