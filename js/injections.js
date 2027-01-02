// =========================================================================
// 마즌자로 · 투약 기록 모듈 (js/injections.js)
// 기본 주기 설정 · 프리필드/퀵펜 선택 및 클릭 미리보기 · 주사 부위 · 누적 기록 · 월간 캘린더
// =========================================================================

// 기본 투약 용량 · 주기 변경
function setRegimenDose(d) {
  state.regimen.dose = d;
  const sel = document.getElementById('inj-dose');
  if (sel) sel.value = String(d);
  saveAll();
  renderHeader();
  renderInjections();
  if (typeof renderUnifiedCalendars === 'function') renderUnifiedCalendars();
}

function setRegimenInterval(iv) {
  state.regimen.interval = iv;
  saveAll();
  renderHeader();
  renderInjections();
  if (typeof renderUnifiedCalendars === 'function') renderUnifiedCalendars();
}

// 주사 부위 선택 및 직전 부위 표시
function selectInjSite(site) {
  const siteInput = document.getElementById('inj-site');
  if (siteInput) siteInput.value = site;
  renderInjSiteButtons(getLastInjectionSiteInfo(getSortedInjections()));
}

function renderInjSiteButtons(lastSiteInfo = null) {
  const wrap = document.getElementById('inj-site-buttons');
  if (!wrap) return;
  const cur = normalizeSiteLabel(document.getElementById('inj-site')?.value) || INJECTION_SITES[0];
  const prevSite = lastSiteInfo?.site || '';
  wrap.innerHTML = INJECTION_SITE_GROUPS.map(grp => `
    <div class="rounded-xl bg-slate-50 border border-slate-200/80 p-2 space-y-1.5">
      <div class="text-[10px] font-extrabold text-slate-400 px-0.5">${grp.group}</div>
      <div class="grid grid-cols-2 gap-1.5">
        ${grp.items.map(site => {
          const isSelected = cur === site;
          const isPrev = prevSite === site;
          const shortLabel = site.replace(/^[^\s]+\s+/, '');
          return `
            <button type="button" onclick="selectInjSite('${site}')" class="py-2 px-2 rounded-lg text-xs font-bold border transition-all flex items-center justify-center gap-1 ${
              isSelected
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                : isPrev
                  ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }">
              <span>${shortLabel}</span>
              ${isPrev ? `<span class="text-[9px] px-1 py-0.5 rounded ${isSelected ? 'bg-white/20 text-white' : 'bg-amber-200/80 text-amber-900'}">직전</span>` : ''}
            </button>`;
        }).join('')}
      </div>
    </div>`).join('');
}

// =========================================================================
// 투약 폼: 프리필드(1회용) ↔ 퀵펜(나눠맞기) 전환 및 클릭·잔여량 미리보기
// =========================================================================
function setInjPenType(type) {
  const mode = type === 'kwikpen' ? 'kwikpen' : 'prefilled';
  const inputEl = document.getElementById('inj-pen-type');
  if (inputEl) inputEl.value = mode;

  document.querySelectorAll('.inj-pen-type-btn').forEach(btn => {
    const active = btn.dataset.injPen === mode;
    btn.className = `inj-pen-type-btn py-2 rounded-lg text-xs font-bold transition-all ${
      active ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
    }`;
  });
  document.getElementById('inj-prefilled-wrap')?.classList.toggle('hidden', mode === 'kwikpen');
  document.getElementById('inj-kwikpen-wrap')?.classList.toggle('hidden', mode !== 'kwikpen');
  if (mode === 'kwikpen') renderInjKwikpenPreview();
}

function syncInjKwikpenControls() {
  const penSel = document.getElementById('inj-kp-pen-dose');
  const targetSel = document.getElementById('inj-kp-target-dose');
  if (!penSel || !targetSel) return;
  const kp = state.kwikpen;
  const defPen = kp.activePen ? kp.activePen.penDose : kp.penDose;
  penSel.innerHTML = DOSES.map(d => `<option value="${d}" ${Number(defPen) === d ? 'selected' : ''}>${d} mg 퀵펜</option>`).join('');
  targetSel.innerHTML = KWIKPEN_TARGET_DOSES.map(d => `<option value="${d}" ${Number(kp.targetDose) === d ? 'selected' : ''}>${d} mg</option>`).join('');
  renderInjKwikpenPreview();
}

function renderInjKwikpenPreview() {
  const penSel = document.getElementById('inj-kp-pen-dose');
  const targetSel = document.getElementById('inj-kp-target-dose');
  const box = document.getElementById('inj-kp-preview');
  if (!penSel || !targetSel || !box || typeof calcKwikpenMetrics !== 'function') return;

  const penDose = Number(penSel.value || state.kwikpen.penDose);
  const targetDose = Number(targetSel.value || state.kwikpen.targetDose);
  const m = calcKwikpenMetrics(penDose, targetDose, state.kwikpen.interval, state.kwikpen.includeGoldenDose);
  const ap = state.kwikpen.activePen;
  const remAfter = ap && Number(ap.penDose) === penDose
    ? Math.max(0, Number((ap.totalMg - ap.usedMg - m.actualDeliveredMg).toFixed(2)))
    : Math.max(0, Number((penDose * (state.kwikpen.includeGoldenDose ? 5 : 4) - m.actualDeliveredMg).toFixed(2)));
  const clickTxt = m.clicksRounded > 60 ? `60 + ${m.clicksRounded - 60}클릭 (2회 분할)` : `${m.clicksRounded}클릭`;

  box.innerHTML = `
    <div class="flex items-center justify-between font-extrabold text-amber-900">
      <span>필요 다이얼: ${clickTxt}</span>
      <span>실제 ${m.actualDeliveredMg}mg</span>
    </div>
    <div class="text-[10px] text-slate-500">
      ${ap && Number(ap.penDose) === penDose
        ? `현재 개봉 펜에서 차감 → 투여 후 잔여 ${remAfter}mg`
        : `보유 ${penDose}mg 퀵펜 새 개봉 후 차감 → 잔여 ${remAfter}mg`}
    </div>`;
}

// =========================================================================
// 월간 투약 예정 달력 & 다가오는 5회 일정
// =========================================================================
function shiftInjCalMonth(delta) {
  let y = state.injCalYear;
  let m = state.injCalMonth + delta;
  if (m < 0) { m = 11; y--; }
  if (m > 11) { m = 0; y++; }
  state.injCalYear = y;
  state.injCalMonth = m;
  renderInjectionCalendar(getSortedInjections());
}

function renderInjectionCalendar(sortedInj) {
  const today = getTodayStr();
  const dose = Number(state.regimen.dose || 5);
  const interval = Number(state.regimen.interval || 5);

  const subEl = document.getElementById('inj-cal-sub');
  if (subEl) {
    subEl.textContent = sortedInj.length > 0
      ? `마지막 투약(${formatShortDate(sortedInj[sortedInj.length - 1].date)}) + ${dose}mg / ${interval}일 주기 기준`
      : `오늘 기준 ${dose}mg / ${interval}일 주기로 예상 일정을 보여줍니다.`;
  }

  const baseTs = sortedInj.length > 0
    ? getInjTimestamp(sortedInj[sortedInj.length - 1])
    : new Date(`${today}T18:00:00`).getTime();
  const upcomingAll = [];
  const projDateSet = new Set();
  for (let i = 1; i <= 24; i++) {
    const dt = new Date(baseTs + i * interval * 86400000);
    const dateStr = formatDateStr(dt);
    const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    projDateSet.add(dateStr);
    upcomingAll.push({ index: i, date: dateStr, time: timeStr, dose });
  }
  const actualDateSet = new Set(sortedInj.map(i => i.date));

  const y = state.injCalYear;
  const m = state.injCalMonth;
  const monthTitleEl = document.getElementById('inj-cal-month-title');
  if (monthTitleEl) monthTitleEl.textContent = `${y}년 ${m + 1}월`;

  const firstDay = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(`<div class="h-8"></div>`);
  for (let d = 1; d <= daysInMonth; d++) {
    const dStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const isToday = dStr === today;
    const isActual = actualDateSet.has(dStr);
    const isProj = projDateSet.has(dStr);
    let cellCls = 'text-slate-700 hover:bg-slate-100';
    let dotHtml = '';
    if (isActual) cellCls = 'bg-emerald-500 text-white font-extrabold shadow-xs';
    else if (isProj) cellCls = 'bg-indigo-600 text-white font-extrabold shadow-xs';
    else if (isToday) cellCls = 'bg-amber-100 border border-amber-400 text-amber-900 font-extrabold';
    if (isToday && (isActual || isProj)) dotHtml = `<span class="w-1 h-1 rounded-full bg-amber-300 mt-0.5"></span>`;
    cells.push(`<div class="h-8 rounded-lg flex flex-col items-center justify-center leading-none ${cellCls}"><span>${d}</span>${dotHtml}</div>`);
  }
  const gridEl = document.getElementById('inj-cal-grid');
  if (gridEl) gridEl.innerHTML = cells.join('');

  const projInj = getProjectedInjections(sortedInj);
  const upEl = document.getElementById('inj-upcoming-list');
  if (upEl) {
    upEl.innerHTML = upcomingAll.slice(0, 5).map((item, idx) => {
      const dday = Math.round(diffDays(item.date, today));
      const ddayTxt = dday === 0 ? '오늘' : dday > 0 ? `D-${dday}` : `${Math.abs(dday)}일 지남`;
      const pre = calcConcOnDate(projInj.filter(p => p.date < item.date), item.date, false, item.time);
      const post = Number((pre + item.dose).toFixed(1));
      return `
        <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${idx === 0 ? 'bg-indigo-50/70 border-indigo-200' : 'bg-slate-50 border-slate-200/70'} text-xs">
          <div class="flex items-center gap-2 min-w-0">
            <span class="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold shrink-0 ${dday <= 0 ? 'bg-rose-100 text-rose-700' : idx === 0 ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-700'}">${ddayTxt}</span>
            <span class="font-bold text-slate-900 truncate">${formatShortDate(item.date)} (${getDayKor(item.date)}) ${item.time}</span>
          </div>
          <div class="text-right shrink-0">
            <span class="font-extrabold text-indigo-700">${item.dose}mg</span>
            <span class="text-[10px] text-slate-400 block">${pre.toFixed(1)}→${post}mg</span>
          </div>
        </div>`;
    }).join('');
  }
}

// =========================================================================
// 누적 투약 기록 삭제 · 렌더링 · 저장 폼 바인딩
// =========================================================================
function deleteInjection(id) {
  const target = state.injections.find(i => i.id === id);
  const hasDeducted = Boolean(target?.deductedStock);
  const msg = hasDeducted
    ? '선택한 투약 기록을 삭제할까요? 체내 농도 계산에서 제외되며, 자동 차감됐던 펜 재고도 함께 복구됩니다.'
    : '선택한 투약 기록을 삭제할까요? 체내 농도 계산에서 즉시 제외됩니다.';
  openConfirm('투약 기록 삭제', msg, () => {
    let restoreNote = '';
    if (target?.deductedStock) {
      const ds = target.deductedStock;
      if (ds.type === 'prefilled' && Array.isArray(ds.items) && state.penStock?.byDose) {
        ds.items.forEach(({ dose, qty }) => {
          const k = String(dose);
          state.penStock.byDose[k] = Math.min(999, Number(state.penStock.byDose[k] || 0) + Number(qty || 0));
        });
        restoreNote = ' (차감된 재고 복구됨)';
      } else if (ds.type === 'kwikpen' && state.kwikpen?.activePen && Number(state.kwikpen.activePen.penDose) === Number(ds.penDose)) {
        const ap = state.kwikpen.activePen;
        ap.usedMg = Math.max(0, Number((Number(ap.usedMg || 0) - Number(ds.usedDoseMg || 0)).toFixed(2)));
        ap.shotsCount = Math.max(0, Number(ap.shotsCount || 0) - 1);
        restoreNote = ' (퀵펜 잔여량 복구됨)';
      }
    }
    state.injections = state.injections.filter(i => i.id !== id);
    saveAll();
    renderInjections();
    if (typeof renderStock === 'function') renderStock();
    if (typeof renderDashboard === 'function') renderDashboard();
    showToast(`투약 기록이 삭제되었습니다.${restoreNote}`);
  });
}

function renderInjections() {
  const sorted = getSortedInjections();
  const weeklyBadge = document.getElementById('regimen-weekly-badge');
  if (weeklyBadge) weeklyBadge.textContent = `주간 환산 ${(Number(state.regimen.dose) * (7 / Number(state.regimen.interval))).toFixed(2)}mg / 주`;
  const sumPill = document.getElementById('regimen-summary-pill');
  if (sumPill) sumPill.textContent = `${state.regimen.dose}mg · ${state.regimen.interval}일마다`;

  const dosesEl = document.getElementById('regimen-doses');
  if (dosesEl) {
    dosesEl.innerHTML = DOSES.map(d => `
      <button type="button" onclick="setRegimenDose(${d})" class="py-2 rounded-xl text-xs font-bold border transition-all ${
        Number(state.regimen.dose) === d
          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
      }">${d}mg</button>`).join('');
  }

  const ivsEl = document.getElementById('regimen-ivs');
  if (ivsEl) {
    ivsEl.innerHTML = INTERVAL_OPTIONS.map(iv => `
      <button type="button" onclick="setRegimenInterval(${iv})" class="px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
        Number(state.regimen.interval) === iv
          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
      }">${iv}일</button>`).join('');
  }

  const lastSiteInfo = getLastInjectionSiteInfo(sorted);
  const prevSiteEl = document.getElementById('inj-site-prev');
  if (prevSiteEl) {
    prevSiteEl.textContent = lastSiteInfo
      ? `이전 투약 부위: ${lastSiteInfo.site} (${formatShortDate(lastSiteInfo.date)})`
      : '이전 투약 부위: 기록 없음';
  }
  const siteInput = document.getElementById('inj-site');
  if (siteInput && !siteInput.value) siteInput.value = getRecommendedSite(sorted);
  renderInjSiteButtons(lastSiteInfo);

  const countEl = document.getElementById('inj-count');
  if (countEl) countEl.textContent = sorted.length;

  const listEl = document.getElementById('inj-list');
  if (listEl) {
    if (sorted.length === 0) {
      listEl.innerHTML = `<div class="text-center py-10 text-slate-400 text-xs">기록된 투약 내역이 없습니다. 왼쪽에서 첫 투약을 기록해 보세요!</div>`;
    } else {
      listEl.innerHTML = [...sorted].reverse().map((inj, idx) => {
        const roundNum = sorted.length - idx;
        const pre = calcConcOnDate(sorted, inj.date, false, inj.time);
        const post = calcConcOnDate(sorted, inj.date, true, inj.time);
        const siteDisp = normalizeSiteLabel(inj.site);
        return `
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-xl border border-slate-100 bg-slate-50/70">
            <div class="flex items-start gap-3">
              <div class="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 font-extrabold text-xs flex items-center justify-center shrink-0">${roundNum}차</div>
              <div>
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-bold text-slate-900 text-sm">${inj.date} (${getDayKor(inj.date)}) ${inj.time || ''}</span>
                  <span class="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-xs font-bold">${inj.dose} mg</span>
                  ${inj.penType === 'kwikpen' ? `<span class="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-bold">🔄 ${inj.kwikpenDose}mg 퀵펜 · ${inj.clicks}클릭</span>` : ''}
                  ${siteDisp ? `<span class="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 text-[11px] font-semibold">${escapeHtml(siteDisp)}</span>` : ''}
                </div>
                ${inj.memo ? `<p class="text-xs text-slate-500 mt-1">${escapeHtml(inj.memo)}</p>` : ''}
              </div>
            </div>
            <div class="flex items-center justify-between sm:justify-end gap-3 pl-12 sm:pl-0">
              <div class="text-right text-xs">
                <span class="text-slate-400 block">직전 → 직후 농도</span>
                <span class="font-bold text-slate-700">${pre.toFixed(1)} → <span class="text-indigo-600">${post.toFixed(1)} mg</span></span>
              </div>
              <button type="button" onclick="deleteInjection('${inj.id}')" class="mj-btn-delete">삭제</button>
            </div>
          </div>`;
      }).join('');
    }
  }

  syncInjKwikpenControls();
  renderInjectionCalendar(sorted);
}

// 투약 폼 제출 이벤트 연결
function bindInjectionForm() {
  const form = document.getElementById('injection-form');
  if (!form || form.dataset.bound) return;
  form.dataset.bound = '1';

  form.addEventListener('submit', e => {
    e.preventDefault();
    const date = document.getElementById('inj-date').value;
    const time = document.getElementById('inj-time').value || '18:00';
    const penType = document.getElementById('inj-pen-type')?.value === 'kwikpen' ? 'kwikpen' : 'prefilled';
    const site = document.getElementById('inj-site').value;
    const memo = document.getElementById('inj-memo').value.trim();
    if (!date) return;

    let dose = Number(document.getElementById('inj-dose').value);
    let extraFields = { penType: 'prefilled' };
    let stockMsg = '';

    if (penType === 'kwikpen' && typeof calcKwikpenMetrics === 'function' && typeof deductFromKwikpen === 'function') {
      const kpPenDose = Number(document.getElementById('inj-kp-pen-dose').value || state.kwikpen.penDose);
      const kpTargetDose = Number(document.getElementById('inj-kp-target-dose').value || state.kwikpen.targetDose);
      const m = calcKwikpenMetrics(kpPenDose, kpTargetDose, state.kwikpen.interval, state.kwikpen.includeGoldenDose);
      dose = m.actualDeliveredMg;
      extraFields = { penType: 'kwikpen', kwikpenDose: kpPenDose, clicks: m.clicksRounded, deductedStock: { type: 'kwikpen', penDose: kpPenDose, usedDoseMg: dose } };
      state.kwikpen.penDose = kpPenDose;
      state.kwikpen.targetDose = kpTargetDose;
      stockMsg = deductFromKwikpen(kpPenDose, dose, date);
    } else if (state.penStock.autoDeduct !== false) {
      const key = String(dose);
      const byDose = state.penStock.byDose;
      if (Number(byDose[key] || 0) > 0) {
        byDose[key] = Number(byDose[key]) - 1;
        extraFields.deductedStock = { type: 'prefilled', items: [{ dose: key, qty: 1 }] };
        stockMsg = ` (${dose}mg 펜 ${byDose[key]}개 남음)`;
      } else if (dose === 10 && Number(byDose['5'] || 0) >= 2) {
        byDose['5'] = Number(byDose['5']) - 2;
        extraFields.deductedStock = { type: 'prefilled', items: [{ dose: '5', qty: 2 }] };
        stockMsg = ` (5mg 펜 2개 차감 · ${byDose['5']}개 남음)`;
      } else if (dose === 7.5 && Number(byDose['5'] || 0) >= 1 && Number(byDose['2.5'] || 0) >= 1) {
        byDose['5'] = Number(byDose['5']) - 1;
        byDose['2.5'] = Number(byDose['2.5']) - 1;
        extraFields.deductedStock = { type: 'prefilled', items: [{ dose: '5', qty: 1 }, { dose: '2.5', qty: 1 }] };
        stockMsg = ` (5mg+2.5mg 각 1개 차감)`;
      }
    }

    state.injections.push({ id: `inj-${Date.now()}`, date, time, dose, site, memo, ...extraFields });
    window.CloudSync?.trackEvent?.('injection_add');
    document.getElementById('inj-memo').value = '';
    saveAll();
    renderInjections();
    showToast(`${formatShortDate(date)} ${time} 마운자로 ${dose}mg 기록 완료!${stockMsg}`);
    if (window.__mjFromQuickStart && typeof promptNextQuickStartStep === 'function') {
      setTimeout(() => promptNextQuickStartStep('inj'), 250);
    }
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindInjectionForm);
else bindInjectionForm();

function toggleRegimenCard() {
  const body = document.getElementById('regimen-card-body');
  const btn = document.getElementById('regimen-toggle-btn');
  if (!body) return;
  const willOpen = body.classList.contains('hidden');
  body.classList.toggle('hidden', !willOpen);
  if (btn) btn.textContent = willOpen ? '접기 ▴' : '변경 ▾';
}
