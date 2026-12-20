// =========================================================================
// 마즌자로 확장 기능 모듈 (js/features.js)
// - 💰 개인 약값 · 비용 트래커 (#tab-cost, 어드민 미전송)
// - 📉 혈중 농도 × 부작용/식욕 겹쳐보기 (#feat-overlay-card)
// - 🏅 감량 마일스톤 & 정체기 체크 (#feat-milestone-card)
// - ⏳ 마지막 투약 후 체내 배출 타임라인 (#feat-washout-card)
// - 🏥 병원 진료용 1장 요약 모달 (#clinic-summary-modal)
// =========================================================================

const COST_DOSES = [2.5, 5, 7.5, 10, 12.5, 15];
const COST_STORAGE_KEY = 'mj_cost_config_v1';

function defaultCostConfig() {
  return {
    unit: 'pen', // 'pen' (1펜) | 'box' (1박스=4펜)
    consultFee: 0,
    prices: { '2.5': 0, '5': 0, '7.5': 0, '10': 0, '12.5': 0, '15': 0 }
  };
}

function getCostConfig() {
  if (typeof state !== 'undefined' && state.costConfig && typeof state.costConfig === 'object') {
    const def = defaultCostConfig();
    return {
      unit: state.costConfig.unit === 'box' ? 'box' : 'pen',
      consultFee: Math.max(0, Number(state.costConfig.consultFee || 0)),
      prices: { ...def.prices, ...(state.costConfig.prices || {}) }
    };
  }
  try {
    const raw = JSON.parse(localStorage.getItem(COST_STORAGE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      const def = defaultCostConfig();
      return {
        unit: raw.unit === 'box' ? 'box' : 'pen',
        consultFee: Math.max(0, Number(raw.consultFee || 0)),
        prices: { ...def.prices, ...(raw.prices || {}) }
      };
    }
  } catch (_) {}
  return defaultCostConfig();
}

function saveCostConfig(cfg) {
  if (typeof state !== 'undefined') {
    state.costConfig = cfg;
  }
  try {
    localStorage.setItem(COST_STORAGE_KEY, JSON.stringify(cfg));
  } catch (_) {}
  if (typeof saveState === 'function') saveState(false);
}

function getPerPenPrice(cfg, dose) {
  const key = String(Number(dose));
  const raw = Math.max(0, Number(cfg.prices?.[key] || 0));
  return cfg.unit === 'box' ? raw / 4 : raw;
}

function formatKrw(num) {
  const n = Math.round(Number(num) || 0);
  return `${n.toLocaleString('ko-KR')}원`;
}

function onCostUnitChange(unit) {
  const cfg = getCostConfig();
  cfg.unit = unit === 'box' ? 'box' : 'pen';
  saveCostConfig(cfg);
  renderCostTracker();
}

function onCostPriceInput(dose, val) {
  const cfg = getCostConfig();
  cfg.prices[String(dose)] = Math.max(0, Number(String(val).replace(/[^0-9]/g, '')) || 0);
  saveCostConfig(cfg);
  renderCostTracker(true);
}

function onCostConsultInput(val) {
  const cfg = getCostConfig();
  cfg.consultFee = Math.max(0, Number(String(val).replace(/[^0-9]/g, '')) || 0);
  saveCostConfig(cfg);
  renderCostTracker(true);
}

function renderCostTracker(skipInputRebuild = false) {
  const wrap = document.getElementById('tab-cost');
  if (!wrap) return;
  const cfg = getCostConfig();

  // Unit toggle buttons
  const penBtn = document.getElementById('cost-unit-pen-btn');
  const boxBtn = document.getElementById('cost-unit-box-btn');
  if (penBtn && boxBtn) {
    penBtn.className = cfg.unit === 'pen'
      ? 'px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-extrabold shadow-xs'
      : 'px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold hover:bg-slate-200';
    boxBtn.className = cfg.unit === 'box'
      ? 'px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-extrabold shadow-xs'
      : 'px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold hover:bg-slate-200';
  }

  // Inputs grid
  const inputsEl = document.getElementById('cost-price-inputs');
  if (inputsEl && !skipInputRebuild) {
    const unitLabel = cfg.unit === 'box' ? '1박스(4펜)' : '1펜';
    inputsEl.innerHTML = COST_DOSES.map(d => {
      const v = Number(cfg.prices[String(d)] || 0);
      return `
        <div class="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
          <label for="cost-in-${d}" class="block text-[11px] font-extrabold text-slate-600 mb-1">${d}mg · ${unitLabel}</label>
          <div class="flex items-center gap-1">
            <input id="cost-in-${d}" type="number" inputmode="numeric" min="0" step="1000" value="${v > 0 ? v : ''}" placeholder="0" oninput="onCostPriceInput('${d}', this.value)" class="w-full min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            <span class="text-[11px] font-bold text-slate-500 shrink-0">원</span>
          </div>
        </div>`;
    }).join('');
  }

  const consultEl = document.getElementById('cost-consult-input');
  if (consultEl && !skipInputRebuild) {
    consultEl.value = cfg.consultFee > 0 ? cfg.consultFee : '';
  }

  // Compute cumulative cost from injections
  const injs = (typeof state !== 'undefined' && Array.isArray(state.injections)) ? state.injections : [];
  let totalDoseCost = 0;
  let countedCount = 0;
  injs.forEach(inj => {
    const d = Number(inj.dose || 0);
    if (!d) return;
    let unitCost = 0;
    if (inj.penType === 'kwikpen' && Number(inj.kpPenDose || 0) > 0) {
      const kpPrice = getPerPenPrice(cfg, inj.kpPenDose);
      unitCost = kpPrice > 0 ? (kpPrice / Number(inj.kpPenDose)) * d : 0;
    } else {
      unitCost = getPerPenPrice(cfg, d);
    }
    if (unitCost > 0) {
      totalDoseCost += unitCost;
      countedCount += 1;
    }
  });
  const totalSpent = totalDoseCost + (countedCount * cfg.consultFee);

  // Monthly average (30 days) based on current regimen
  const regDose = Number(state?.regimen?.dose || 5);
  const regInt = Math.max(1, Number(state?.regimen?.interval || 7));
  const curPenPrice = getPerPenPrice(cfg, regDose);
  const monthlyAvg = (curPenPrice + cfg.consultFee) * (30 / regInt);

  // Weight loss cost per 1kg
  const bLogs = (typeof state !== 'undefined' && Array.isArray(state.bodyLogs))
    ? [...state.bodyLogs].filter(b => Number(b.weight) > 0).sort((a, b) => new Date(a.date) - new Date(b.date))
    : [];
  let lossKg = 0;
  if (bLogs.length >= 2) {
    lossKg = Number(bLogs[0].weight) - Number(bLogs[bLogs.length - 1].weight);
  }
  const costPerKg = (lossKg > 0.1 && totalSpent > 0) ? (totalSpent / lossKg) : 0;

  // Stock value
  let stockValue = 0;
  let stockPens = 0;
  const penStock = (typeof state !== 'undefined' && state.penStock) ? state.penStock : {};
  Object.keys(penStock).forEach(k => {
    const cnt = Math.max(0, Number(penStock[k] || 0));
    if (cnt > 0) {
      stockPens += cnt;
      stockValue += cnt * getPerPenPrice(cfg, k);
    }
  });

  // Update KPI cards
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('cost-kpi-total', totalSpent > 0 ? formatKrw(totalSpent) : '단가 입력 필요');
  setTxt('cost-kpi-total-sub', countedCount > 0 ? `투약 ${countedCount}회 기준` : '단가를 입력하면 자동 합산됩니다');
  setTxt('cost-kpi-monthly', monthlyAvg > 0 ? formatKrw(monthlyAvg) : '-');
  setTxt('cost-kpi-monthly-sub', `${regDose}mg · ${regInt}일 주기 환산`);
  setTxt('cost-kpi-perkg', costPerKg > 0 ? formatKrw(costPerKg) : '-');
  setTxt('cost-kpi-perkg-sub', lossKg > 0.1 ? `누적 -${lossKg.toFixed(1)}kg 기준` : '체중 감량 기록 2건+ 필요');
  setTxt('cost-kpi-stock', stockValue > 0 ? formatKrw(stockValue) : '-');
  setTxt('cost-kpi-stock-sub', stockPens > 0 ? `보유 프리필드 ${stockPens}펜 기준` : '등록된 재고 없음');

  // KwikPen equivalence breakdown
  const kpBox = document.getElementById('cost-kwikpen-preview');
  if (kpBox && typeof state !== 'undefined' && state.kwikpen && typeof calcKwikpenMetrics === 'function') {
    const kp = state.kwikpen;
    const kpPenPrice = getPerPenPrice(cfg, kp.penDose);
    if (kpPenPrice > 0) {
      const m = calcKwikpenMetrics(kp.penDose, kp.targetDose, kp.interval, kp.includeGoldenDose);
      const totalDoses = Number(m?.totalDoses || m?.dosesPerPen || 0);
      const perShot = totalDoses > 0 ? kpPenPrice / totalDoses : 0;
      const perMg = kp.penDose > 0 ? kpPenPrice / kp.penDose : 0;
      kpBox.innerHTML = `
        <div class="font-extrabold text-indigo-900">🖊️ 현재 퀵펜 설정(${kp.penDose}mg 펜 → ${kp.targetDose}mg 투약) 환산</div>
        <div class="text-xs text-indigo-800 mt-1 flex flex-wrap gap-3">
          <span>1회당 단가: <strong>${perShot > 0 ? formatKrw(perShot) : '-'}</strong></span>
          <span>1mg당 단가: <strong>${perMg > 0 ? formatKrw(perMg) : '-'}</strong></span>
          <span>총 투약 가능: <strong>${totalDoses > 0 ? `${totalDoses}회` : '-'}</strong></span>
        </div>`;
      kpBox.classList.remove('hidden');
    } else {
      kpBox.classList.add('hidden');
    }
  }
}

// =========================================================================
// 2. 감량 마일스톤 & 정체기 체크 (#feat-milestone-card)
// =========================================================================
function renderMilestonesAndPlateau() {
  const el = document.getElementById('feat-milestone-card');
  if (!el || typeof state === 'undefined') return;
  const logs = Array.isArray(state.bodyLogs)
    ? [...state.bodyLogs].filter(b => Number(b.weight) > 0).sort((a, b) => new Date(a.date) - new Date(b.date))
    : [];
  if (logs.length < 1) {
    el.innerHTML = `<div class="text-xs text-slate-500">체중 기록이 2건 이상 쌓이면 감량 마일스톤(-5%/-10%/-15%)과 정체기 체크가 자동으로 표시됩니다.</div>`;
    return;
  }
  const startW = Number(logs[0].weight);
  const curW = Number(logs[logs.length - 1].weight);
  const lossKg = startW - curW;
  const lossPct = startW > 0 ? (lossKg / startW) * 100 : 0;

  const milestones = [5, 10, 15, 20];
  const badgesHtml = milestones.map(pct => {
    const done = lossPct >= pct;
    const targetKg = (startW * (1 - pct / 100)).toFixed(1);
    return `
      <div class="rounded-xl border px-3 py-2 text-center ${done ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-slate-50 border-slate-200 text-slate-400'}">
        <div class="text-xs font-black">${done ? '🏅' : '○'} -${pct}%</div>
        <div class="text-[10px] font-bold mt-0.5">${targetKg}kg</div>
      </div>`;
  }).join('');

  // Plateau detection (last 14 days delta < 0.3kg)
  let plateauHtml = '';
  const latestTs = new Date(logs[logs.length - 1].date).getTime();
  const prev14 = logs.filter(l => (latestTs - new Date(l.date).getTime()) >= 14 * 86400000);
  if (prev14.length > 0) {
    const refW = Number(prev14[prev14.length - 1].weight);
    if (curW >= refW - 0.3) {
      plateauHtml = `
        <div class="mt-3 rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900 space-y-1">
          <div class="font-extrabold">⏸️ 최근 2주간 체중 변화가 완만해요 (정체기 체크)</div>
          <div class="text-amber-800 leading-relaxed">용량을 급하게 올리기 전에 <strong>① 수분 섭취(1.5~2L) ② 단백질 비중 ③ 수면 시간 ④ 배변 상태 ⑤ 같은 시간대 공복 측정</strong>을 먼저 점검해 보세요.</div>
        </div>`;
    }
  }

  el.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">
      <div class="text-sm font-extrabold text-slate-900">🏅 감량 마일스톤 & 정체기 체크</div>
      <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${lossKg > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}">
        시작 대비 ${lossKg >= 0 ? '-' : '+'}${Math.abs(lossKg).toFixed(1)}kg (${lossPct >= 0 ? '-' : '+'}${Math.abs(lossPct).toFixed(1)}%)
      </span>
    </div>
    <div class="grid grid-cols-4 gap-2">${badgesHtml}</div>
    ${plateauHtml}`;
}

// =========================================================================
// 3. 혈중 농도 × 부작용/식욕 겹쳐보기 (#feat-overlay-card)
// =========================================================================
function renderConcentrationOverlay() {
  const el = document.getElementById('feat-overlay-card');
  if (!el || typeof state === 'undefined' || typeof calcRemainingAt !== 'function') return;
  const injs = Array.isArray(state.injections) ? state.injections : [];
  if (injs.length === 0) {
    el.innerHTML = `<div class="text-xs text-slate-500">투약 기록과 부작용·식욕 기록이 쌓이면 혈중 농도 곡선 위에 겹쳐서 보여줍니다.</div>`;
    return;
  }

  const now = new Date();
  const days = [];
  for (let i = 20; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 12, 0, 0);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const level = Number(calcRemainingAt(d.getTime()) || 0);
    const se = state.sideEffectLogs?.[key];
    const hasSe = se && (Array.isArray(se) ? se.length > 0 : (se.items?.length > 0 || se.note || se.severity > 0));
    const ap = state.appetiteLogs?.[key];
    const apScore = (ap && typeof ap === 'object') ? Number(ap.score || 0) : (Number(ap) || 0);
    days.push({ key, label: `${d.getMonth() + 1}/${d.getDate()}`, level, hasSe, apScore });
  }

  const maxLvl = Math.max(2, ...days.map(x => x.level));
  const w = 360, h = 110, padX = 16, padY = 14;
  const pts = days.map((d, i) => {
    const x = padX + (i / (days.length - 1)) * (w - padX * 2);
    const y = h - padY - (d.level / maxLvl) * (h - padY * 2);
    return { ...d, x, y };
  });
  const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const dots = pts.map(p => {
    if (p.hasSe) return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="#e11d48" stroke="#fff" stroke-width="1.5"><title>${p.label}: ${p.level.toFixed(1)}mg · 부작용 기록</title></circle>`;
    if (p.apScore >= 4) return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="#f59e0b" stroke="#fff" stroke-width="1"><title>${p.label}: ${p.level.toFixed(1)}mg · 식욕 ${p.apScore}/5</title></circle>`;
    return '';
  }).join('');
  const seCount = pts.filter(p => p.hasSe).length;

  el.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
      <div class="text-sm font-extrabold text-slate-900">📉 최근 21일 혈중 농도 × 컨디션</div>
      <div class="flex items-center gap-2 text-[10px] font-bold text-slate-500">
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-indigo-500 inline-block"></span>농도</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block"></span>부작용(${seCount}일)</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span>식욕 높음</span>
      </div>
    </div>
    <svg viewBox="0 0 ${w} ${h}" class="w-full h-28 bg-slate-50 rounded-xl border border-slate-200">
      <path d="${pathD}" fill="none" stroke="#4f46e5" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      ${dots}
      <text x="${padX}" y="${h - 2}" font-size="9" fill="#64748b">${days[0].label}</text>
      <text x="${w - padX}" y="${h - 2}" font-size="9" fill="#64748b" text-anchor="end">${days[days.length - 1].label}</text>
    </svg>`;
}

// =========================================================================
// 4. 마지막 투약 후 체내 배출 타임라인 (#feat-washout-card)
// =========================================================================
function renderWashoutTimeline() {
  const el = document.getElementById('feat-washout-card');
  if (!el || typeof state === 'undefined') return;
  const injs = Array.isArray(state.injections) ? [...state.injections].sort((a, b) => new Date(b.date) - new Date(a.date)) : [];
  if (injs.length === 0) {
    el.innerHTML = `<div class="text-xs text-slate-500">투약 기록이 추가되면 반감기(5일) 기준 체내 배출 예상 날짜를 자동으로 계산해 드립니다.</div>`;
    return;
  }
  const last = injs[0];
  const lastTs = new Date(`${last.date}T${last.time || '18:00'}:00`).getTime();
  const fmtDate = (days) => {
    const d = new Date(lastTs + days * 86400000);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  };
  const stages = [
    { label: '50% 남음 (1 반감기)', days: 5, cls: 'bg-indigo-50 border-indigo-200 text-indigo-800' },
    { label: '25% 남음 (2 반감기)', days: 10, cls: 'bg-sky-50 border-sky-200 text-sky-800' },
    { label: '약 10% 이하', days: 17, cls: 'bg-amber-50 border-amber-200 text-amber-800' },
    { label: '거의 배출 (< 3%)', days: 26, cls: 'bg-emerald-50 border-emerald-200 text-emerald-800' }
  ];
  el.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">
      <div class="text-sm font-extrabold text-slate-900">⏳ 마지막 투약 후 체내 배출 타임라인</div>
      <span class="text-[11px] font-bold text-slate-500">최근 투약: ${last.date} · ${last.dose}mg</span>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
      ${stages.map(s => `
        <div class="rounded-xl border p-2.5 ${s.cls}">
          <div class="text-[10px] font-extrabold opacity-80">${s.label}</div>
          <div class="text-sm font-black mt-0.5">+${s.days}일 (${fmtDate(s.days)})</div>
        </div>`).join('')}
    </div>
    <p class="text-[10px] text-slate-500 mt-2">* 반감기 5일(120시간) 기준 단순 모델링입니다. 수면내시경·수술 전 중단 기간은 반드시 담당 의료진 지침을 따르세요.</p>`;
}

// =========================================================================
// 5. 병원 진료용 1장 요약 모달 (#clinic-summary-modal)
// =========================================================================
function openClinicSummaryModal() {
  const modal = document.getElementById('clinic-summary-modal');
  const body = document.getElementById('clinic-summary-body');
  if (!modal || !body || typeof state === 'undefined') return;

  const injs = Array.isArray(state.injections) ? [...state.injections].sort((a, b) => new Date(b.date) - new Date(a.date)) : [];
  const logs = Array.isArray(state.bodyLogs) ? [...state.bodyLogs].filter(b => Number(b.weight) > 0).sort((a, b) => new Date(a.date) - new Date(b.date)) : [];
  const startW = logs.length ? Number(logs[0].weight) : null;
  const curW = logs.length ? Number(logs[logs.length - 1].weight) : null;
  const diffW = (startW !== null && curW !== null) ? (curW - startW) : null;
  const height = Number(state.profile?.height || 0);
  const bmi = (curW && height >= 100) ? (curW / Math.pow(height / 100, 2)).toFixed(1) : null;

  const seEntries = Object.entries(state.sideEffectLogs || {}).filter(([, v]) => v && (Array.isArray(v) ? v.length > 0 : (v.items?.length > 0 || v.note)));
  const recentInjs = injs.slice(0, 8);
  const todayStr = new Date().toLocaleDateString('ko-KR');

  body.innerHTML = `
    <div class="space-y-4 text-xs text-slate-800">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <div>
          <div class="text-base font-black text-slate-900">마운자로(티르제파타이드) 투약 경과 요약</div>
          <div class="text-[11px] text-slate-500 mt-0.5">작성일: ${todayStr} · 진료 참고용 자가 기록</div>
        </div>
        <div class="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-extrabold">현재 설정: ${state.regimen?.dose || '-'}mg / ${state.regimen?.interval || '-'}일</div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div class="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
          <div class="text-[10px] font-bold text-slate-500">총 투약 횟수</div>
          <div class="text-lg font-black text-slate-900 mt-0.5">${injs.length}회</div>
        </div>
        <div class="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
          <div class="text-[10px] font-bold text-slate-500">시작 → 현재 체중</div>
          <div class="text-sm font-black text-slate-900 mt-1">${startW !== null ? `${startW} → ${curW}kg` : '-'}</div>
        </div>
        <div class="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
          <div class="text-[10px] font-bold text-slate-500">누적 변화 / BMI</div>
          <div class="text-sm font-black text-emerald-700 mt-1">${diffW !== null ? `${diffW > 0 ? '+' : ''}${diffW.toFixed(1)}kg` : '-'}${bmi ? ` · BMI ${bmi}` : ''}</div>
        </div>
        <div class="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
          <div class="text-[10px] font-bold text-slate-500">부작용 기록일</div>
          <div class="text-lg font-black text-rose-600 mt-0.5">${seEntries.length}일</div>
        </div>
      </div>

      <div>
        <div class="font-extrabold text-slate-900 mb-1.5">최근 투약 이력 (최대 8회)</div>
        ${recentInjs.length === 0 ? '<div class="text-slate-400">기록 없음</div>' : `
          <div class="rounded-xl border border-slate-200 overflow-hidden">
            <table class="w-full text-[11px]">
              <thead class="bg-slate-50 text-slate-500 font-bold">
                <tr><th class="py-1.5 px-2.5 text-left">날짜</th><th class="py-1.5 px-2 text-left">용량</th><th class="py-1.5 px-2 text-left">방식</th><th class="py-1.5 px-2 text-left">부위</th></tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${recentInjs.map(r => `<tr><td class="py-1.5 px-2.5 font-bold">${r.date}</td><td class="py-1.5 px-2">${r.dose}mg</td><td class="py-1.5 px-2">${r.penType === 'kwikpen' ? '퀵펜' : '프리필드'}</td><td class="py-1.5 px-2">${r.site || '-'}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>`}
      </div>
    </div>`;
  modal.classList.remove('hidden');
}

function closeClinicSummaryModal() {
  const modal = document.getElementById('clinic-summary-modal');
  if (modal) modal.classList.add('hidden');
}

function refreshAllExtensionFeatures() {
  renderCostTracker(false);
  renderMilestonesAndPlateau();
  renderConcentrationOverlay();
  renderWashoutTimeline();
}

window.renderCostTracker = renderCostTracker;
window.onCostUnitChange = onCostUnitChange;
window.onCostPriceInput = onCostPriceInput;
window.onCostConsultInput = onCostConsultInput;
window.renderMilestonesAndPlateau = renderMilestonesAndPlateau;
window.renderConcentrationOverlay = renderConcentrationOverlay;
window.renderWashoutTimeline = renderWashoutTimeline;
window.openClinicSummaryModal = openClinicSummaryModal;
window.closeClinicSummaryModal = closeClinicSummaryModal;
window.refreshAllExtensionFeatures = refreshAllExtensionFeatures;

document.addEventListener('DOMContentLoaded', () => {
  setTimeout(refreshAllExtensionFeatures, 400);
});
