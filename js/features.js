// =========================================================================
// 마즌자로 확장 기능 모듈 (js/features.js)
// - 💰 개인 약값 · 비용 트래커 (#tab-cost, KRW/JPY/CNY 환율 + 건별 구매 이력 + 재고 입고 연동)
// - 📉 혈중 농도 × 부작용/식욕 겹쳐보기 (#feat-overlay-card)
// - 🏅 감량 마일스톤 & 정체기 체크 (#feat-milestone-card)
// - ⏳ 마지막 투약 후 체내 배출 타임라인 (#feat-washout-card)
// - 🏥 병원 진료용 1장 요약 모달 (#clinic-summary-modal)
// =========================================================================

const COST_DOSES = [2.5, 5, 7.5, 10, 12.5, 15];
const COST_STORAGE_KEY = 'mj_cost_config_v1';

function defaultCostConfig() {
  return {
    unit: 'pen', // 'pen' | 'box' | 'kwikpen'
    consultFee: 0,
    prices: { '2.5': 0, '5': 0, '7.5': 0, '10': 0, '12.5': 0, '15': 0 },
    kwikpenPrices: { '2.5': 0, '5': 0, '7.5': 0, '10': 0, '12.5': 0, '15': 0 },
    fx: { jpy100: 950, cny1: 195, updatedAt: 0 },
    purchases: [] // [{ id, date, penType, dose, qty, unit, currency, amount, consultFee, fxRate, krwTotal, memo, stockHistoryId }]
  };
}

function getCostConfig() {
  const def = defaultCostConfig();
  let src = null;
  if (typeof state !== 'undefined' && state.costConfig && typeof state.costConfig === 'object') {
    src = state.costConfig;
  } else {
    try { src = JSON.parse(localStorage.getItem(COST_STORAGE_KEY) || 'null'); } catch (_) {}
  }
  if (!src || typeof src !== 'object') return def;
  return {
    unit: (src.unit === 'box' || src.unit === 'kwikpen') ? src.unit : 'pen',
    consultFee: Math.max(0, Number(src.consultFee || 0)),
    prices: { ...def.prices, ...(src.prices || {}) },
    kwikpenPrices: { ...def.kwikpenPrices, ...(src.kwikpenPrices || {}) },
    fx: {
      jpy100: Math.max(1, Number(src.fx?.jpy100 || def.fx.jpy100)),
      cny1: Math.max(1, Number(src.fx?.cny1 || def.fx.cny1)),
      updatedAt: Number(src.fx?.updatedAt || 0)
    },
    purchases: Array.isArray(src.purchases) ? src.purchases : []
  };
}

function saveCostConfig(cfg) {
  if (typeof state !== 'undefined') state.costConfig = cfg;
  try { localStorage.setItem(COST_STORAGE_KEY, JSON.stringify(cfg)); } catch (_) {}
  if (typeof saveAll === 'function') saveAll(false);
}

function getPerPenPrice(cfg, dose) {
  const key = String(Number(dose));
  const raw = Math.max(0, Number(cfg.prices?.[key] || 0));
  return cfg.unit === 'box' ? raw / 4 : raw;
}

function formatKrw(num) {
  return `${Math.round(Number(num) || 0).toLocaleString('ko-KR')}원`;
}

function convertToKrw(amount, currency, fx) {
  const amt = Math.max(0, Number(amount) || 0);
  if (currency === 'JPY') return Math.round(amt * (Number(fx?.jpy100 || 950) / 100));
  if (currency === 'CNY') return Math.round(amt * Number(fx?.cny1 || 195));
  return Math.round(amt);
}

function getFxRateLabel(currency, fx) {
  if (currency === 'JPY') return `100엔 = ${Number(fx?.jpy100 || 950).toLocaleString('ko-KR')}원`;
  if (currency === 'CNY') return `1위안 = ${Number(fx?.cny1 || 195).toLocaleString('ko-KR')}원`;
  return '원화(KRW)';
}

async function fetchCostFxRates() {
  const btn = document.getElementById('cost-fx-refresh-btn');
  if (btn) { btn.disabled = true; btn.textContent = '조회 중...'; }
  try {
    let jpy100 = 0, cny1 = 0;
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/KRW');
      if (res.ok) {
        const data = await res.json();
        const rJpy = Number(data?.rates?.JPY || 0);
        const rCny = Number(data?.rates?.CNY || 0);
        if (rJpy > 0) jpy100 = Math.round((100 / rJpy) * 10) / 10;
        if (rCny > 0) cny1 = Math.round((1 / rCny) * 10) / 10;
      }
    } catch (_) {}
    if (!jpy100 || !cny1) {
      const res2 = await fetch('https://api.frankfurter.dev/v1/latest?base=KRW&symbols=JPY,CNY');
      if (res2.ok) {
        const data2 = await res2.json();
        const rJpy = Number(data2?.rates?.JPY || 0);
        const rCny = Number(data2?.rates?.CNY || 0);
        if (rJpy > 0) jpy100 = Math.round((100 / rJpy) * 10) / 10;
        if (rCny > 0) cny1 = Math.round((1 / rCny) * 10) / 10;
      }
    }
    if (!jpy100 && !cny1) throw new Error('환율 응답 없음');
    const cfg = getCostConfig();
    if (jpy100 > 0) cfg.fx.jpy100 = jpy100;
    if (cny1 > 0) cfg.fx.cny1 = cny1;
    cfg.fx.updatedAt = Date.now();
    saveCostConfig(cfg);
    renderCostTracker(false);
    if (typeof showToast === 'function') showToast(`환율 업데이트 완료! (100엔 ${cfg.fx.jpy100}원 · 1위안 ${cfg.fx.cny1}원)`);
  } catch (_) {
    if (typeof showToast === 'function') showToast('환율을 불러오지 못했습니다. 아래 칸에서 직접 수정할 수 있어요.', 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🔄 환율 불러오기'; }
  }
}

function onCostFxManualInput(type, val) {
  const num = Number(val);
  if (isNaN(num) || num <= 0) return;
  const cfg = getCostConfig();
  if (type === 'jpy100') cfg.fx.jpy100 = num;
  if (type === 'cny1') cfg.fx.cny1 = num;
  cfg.fx.updatedAt = Date.now();
  saveCostConfig(cfg);
  renderCostTracker(true);
}

function toggleCostDefaultPanel(forceOpen) {
  const panel = document.getElementById('cost-default-panel');
  const label = document.getElementById('cost-default-toggle-label');
  if (!panel) return;
  const open = typeof forceOpen === 'boolean' ? forceOpen : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !open);
  if (label) label.textContent = open ? '접기 ▴' : '펼쳐서 보기 ▾';
}

function onCostUnitChange(unit) {
  const cfg = getCostConfig();
  cfg.unit = (unit === 'box' || unit === 'kwikpen') ? unit : 'pen';
  saveCostConfig(cfg);
  renderCostTracker();
}

function onCostPriceInput(dose, val) {
  const cfg = getCostConfig();
  const num = Math.max(0, Number(String(val).replace(/[^0-9]/g, '')) || 0);
  if (cfg.unit === 'kwikpen') {
    if (!cfg.kwikpenPrices || typeof cfg.kwikpenPrices !== 'object') cfg.kwikpenPrices = {};
    cfg.kwikpenPrices[String(dose)] = num;
  } else {
    cfg.prices[String(dose)] = num;
  }
  saveCostConfig(cfg);
  renderCostTracker(true);
}

function onCostConsultInput(val) {
  const cfg = getCostConfig();
  cfg.consultFee = Math.max(0, Number(String(val).replace(/[^0-9]/g, '')) || 0);
  saveCostConfig(cfg);
  renderCostTracker(true);
}

function addCostPurchase(entry) {
  const cfg = getCostConfig();
  const currency = ['KRW', 'JPY', 'CNY'].includes(entry.currency) ? entry.currency : 'KRW';
  const amount = Math.max(0, Number(entry.amount || 0));
  const consultFee = Math.max(0, Number(entry.consultFee || 0));
  const krwDrug = convertToKrw(amount, currency, cfg.fx);
  const krwTotal = krwDrug + consultFee;
  const rec = {
    id: `pur-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date: entry.date || (typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10)),
    penType: entry.penType === 'kwikpen' ? 'kwikpen' : 'prefilled',
    dose: Number(entry.dose || 5),
    qty: Math.max(1, Number(entry.qty || 1)),
    currency,
    amount,
    consultFee,
    fxRate: currency === 'JPY' ? cfg.fx.jpy100 : (currency === 'CNY' ? cfg.fx.cny1 : 1),
    krwTotal,
    memo: String(entry.memo || '').trim().slice(0, 40),
    stockHistoryId: entry.stockHistoryId || null
  };
  cfg.purchases.unshift(rec);
  cfg.purchases.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.id || '').localeCompare(String(a.id || '')));
  saveCostConfig(cfg);
  renderCostTracker(false);
  return rec;
}

function recordPurchaseFromStockAdd({ penType, dose, qty, stockHistoryId, date }) {
  const amtEl = document.getElementById('stock-add-price');
  const rawAmt = Number(String(amtEl?.value || '').replace(/[^0-9.]/g, '')) || 0;
  if (rawAmt <= 0) return null;
  const currency = document.getElementById('stock-add-currency')?.value || 'KRW';
  const memo = document.getElementById('stock-add-memo')?.value || '';
  const consultFee = Number(String(document.getElementById('stock-add-consult')?.value || '').replace(/[^0-9]/g, '')) || 0;
  const useDate = date || document.getElementById('stock-add-date')?.value || (typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10));
  const rec = addCostPurchase({ date: useDate, penType, dose, qty, currency, amount: rawAmt, consultFee, memo, stockHistoryId });
  if (currency !== 'KRW') {
    applyHistoricalFxToPurchase(rec.id).catch(() => {});
  }
  if (amtEl) amtEl.value = '';
  const memoEl = document.getElementById('stock-add-memo'); if (memoEl) memoEl.value = '';
  const conEl = document.getElementById('stock-add-consult'); if (conEl) conEl.value = '';
  const pEl = document.getElementById('stock-fx-preview'); if (pEl) { pEl.textContent = ''; pEl.classList.add('hidden'); }
  return rec;
}

async function submitStandalonePurchase() {
  const date = document.getElementById('pur-date')?.value || '';
  const penType = document.getElementById('pur-pentype')?.value || 'prefilled';
  const dose = Number(document.getElementById('pur-dose')?.value || 5);
  const qty = Math.max(1, Number(document.getElementById('pur-qty')?.value || 1));
  const currency = document.getElementById('pur-currency')?.value || 'KRW';
  const amount = Number(String(document.getElementById('pur-amount')?.value || '').replace(/[^0-9.]/g, '')) || 0;
  const consultFee = Number(String(document.getElementById('pur-consult')?.value || '').replace(/[^0-9]/g, '')) || 0;
  const memo = document.getElementById('pur-memo')?.value || '';
  if (amount <= 0) {
    if (typeof showToast === 'function') showToast('결제 금액을 입력해 주세요.', 'error');
    return;
  }
  const syncStock = Boolean(document.getElementById('pur-sync-stock')?.checked);
  let shId = null;
  if (syncStock && typeof state !== 'undefined') {
    const useDate = date || (typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10));
    shId = `sh-${Date.now()}`;
    const k = String(dose);
    if (penType === 'kwikpen') {
      if (typeof normalizeKwikpen === 'function') state.kwikpen = normalizeKwikpen(state.kwikpen);
      if (state.kwikpen?.stock) {
        state.kwikpen.stock[k] = Math.min(999, Number(state.kwikpen.stock[k] || 0) + qty);
      }
    } else if (state.penStock?.byDose) {
      state.penStock.byDose[k] = Math.min(999, Number(state.penStock.byDose[k] || 0) + qty);
    }
    if (!Array.isArray(state.stockHistory)) state.stockHistory = [];
    state.stockHistory.unshift({ id: shId, date: useDate, dose, qty, penType });
    state.stockHistory.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.id || '').localeCompare(String(a.id || '')));
    if (state.stockHistory.length > 20) state.stockHistory = state.stockHistory.slice(0, 20);
  }
  const rec = addCostPurchase({ date, penType, dose, qty, currency, amount, consultFee, memo, stockHistoryId: shId });
  if (syncStock && typeof renderStock === 'function') renderStock();
  ['pur-amount', 'pur-consult', 'pur-memo'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  if (currency !== 'KRW') {
    await applyHistoricalFxToPurchase(rec.id);
    const pEl = document.getElementById('pur-fx-preview'); if (pEl) { pEl.textContent = ''; pEl.classList.add('hidden'); }
  } else if (typeof showToast === 'function') {
    showToast(`💰 구매 기록 저장됨 (${formatKrw(rec.krwTotal)})`);
  }
}

function deleteCostPurchase(id) {
  const cfg = getCostConfig();
  const target = cfg.purchases.find(p => p.id === id);
  if (!target) return;
  const doRemove = (deductStock) => {
    cfg.purchases = cfg.purchases.filter(p => p.id !== id);
    if (target.stockHistoryId && typeof state !== 'undefined' && Array.isArray(state.stockHistory)) {
      const shItem = state.stockHistory.find(h => h.id === target.stockHistoryId);
      if (shItem) {
        if (deductStock) {
          const k = String(shItem.dose);
          if (shItem.penType === 'kwikpen') {
            if (typeof normalizeKwikpen === 'function') state.kwikpen = normalizeKwikpen(state.kwikpen);
            if (state.kwikpen?.stock) {
              state.kwikpen.stock[k] = Math.max(0, Number(state.kwikpen.stock[k] || 0) - Number(shItem.qty || 0));
            }
          } else if (state.penStock?.byDose) {
            state.penStock.byDose[k] = Math.max(0, Number(state.penStock.byDose[k] || 0) - Number(shItem.qty || 0));
          }
        }
        state.stockHistory = state.stockHistory.filter(h => h.id !== target.stockHistoryId);
      }
    }
    saveCostConfig(cfg);
    if (typeof renderStock === 'function') renderStock();
    renderCostTracker(false);
    if (typeof showToast === 'function') showToast(deductStock ? '구매 기록과 연결된 재고를 함께 삭제했습니다.' : '구매 기록을 삭제했습니다.');
  };
  if (target.stockHistoryId && typeof state !== 'undefined' && state.stockHistory?.some(h => h.id === target.stockHistoryId)) {
    if (typeof openConfirm === 'function') {
      openConfirm(
        '연결된 재고도 함께 차감할까요?',
        `이 기록은 [재고 · 퀵펜] 입고 내역(${target.dose}mg +${target.qty}개)과 연결되어 있습니다.\n[확인]을 누르면 최근 입고 내역과 보유 재고도 함께 차감·삭제합니다.`,
        () => doRemove(true)
      );
      return;
    }
    const deduct = confirm(`연결된 최근 입고 내역(${target.dose}mg +${target.qty}개)도 재고에서 함께 차감·삭제할까요?`);
    doRemove(deduct);
    return;
  }
  doRemove(false);
}

function removePurchaseByStockId(stockHistoryId) {
  if (!stockHistoryId) return;
  const cfg = getCostConfig();
  const next = cfg.purchases.filter(p => p.stockHistoryId !== stockHistoryId);
  if (next.length !== cfg.purchases.length) {
    cfg.purchases = next;
    saveCostConfig(cfg);
    renderCostTracker(false);
  }
}

function getLatestUnitPriceForDose(cfg, dose, penType = 'prefilled') {
  const sameType = (cfg.purchases || []).find(p => Number(p.dose) === Number(dose) && (p.penType || 'prefilled') === penType && p.qty > 0 && p.krwTotal > 0);
  if (sameType) return sameType.krwTotal / sameType.qty;
  const anyMatch = (cfg.purchases || []).find(p => Number(p.dose) === Number(dose) && p.qty > 0 && p.krwTotal > 0);
  if (anyMatch) {
    const rawUnit = anyMatch.krwTotal / anyMatch.qty;
    if (penType === 'prefilled' && anyMatch.penType === 'kwikpen') return rawUnit / 4;
    return rawUnit;
  }
  if (penType === 'kwikpen') {
    const kpRaw = Math.max(0, Number(cfg.kwikpenPrices?.[String(Number(dose))] || 0));
    if (kpRaw > 0) return kpRaw;
  }
  return getPerPenPrice(cfg, dose);
}

function renderCostTracker(skipInputRebuild = false) {
  const wrap = document.getElementById('tab-cost');
  if (!wrap) return;
  const cfg = getCostConfig();

  // FX rate inputs
  const jpyEl = document.getElementById('cost-fx-jpy');
  const cnyEl = document.getElementById('cost-fx-cny');
  const fxTimeEl = document.getElementById('cost-fx-time');
  if (jpyEl && !skipInputRebuild) jpyEl.value = cfg.fx.jpy100;
  if (cnyEl && !skipInputRebuild) cnyEl.value = cfg.fx.cny1;
  if (fxTimeEl) {
    fxTimeEl.textContent = cfg.fx.updatedAt
      ? `갱신: ${new Date(cfg.fx.updatedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
      : '기본 참고 환율 (버튼 눌러 최신화)';
  }

  // Default date for standalone purchase form
  const purDateEl = document.getElementById('pur-date');
  if (purDateEl && !purDateEl.value) {
    purDateEl.value = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10);
  }

  // Unit toggle buttons
  const penBtn = document.getElementById('cost-unit-pen-btn');
  const boxBtn = document.getElementById('cost-unit-box-btn');
  const kpBtn = document.getElementById('cost-unit-kwikpen-btn');
  const actCls = 'px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-extrabold shadow-xs';
  const idleCls = 'px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold hover:bg-slate-200';
  if (penBtn) penBtn.className = cfg.unit === 'pen' ? actCls : idleCls;
  if (boxBtn) boxBtn.className = cfg.unit === 'box' ? actCls : idleCls;
  if (kpBtn) kpBtn.className = cfg.unit === 'kwikpen' ? actCls : idleCls;

  // Default price inputs grid
  const inputsEl = document.getElementById('cost-price-inputs');
  if (inputsEl && !skipInputRebuild) {
    const unitLabel = cfg.unit === 'box' ? '1박스(4펜)' : cfg.unit === 'kwikpen' ? '퀵펜 1펜' : '1펜';
    const priceSrc = cfg.unit === 'kwikpen' ? (cfg.kwikpenPrices || {}) : (cfg.prices || {});
    inputsEl.innerHTML = COST_DOSES.map(d => {
      const v = Number(priceSrc[String(d)] || 0);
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
  if (consultEl && !skipInputRebuild) consultEl.value = cfg.consultFee > 0 ? cfg.consultFee : '';

  // Cumulative spent: prefer real purchase records if any exist
  const purchases = Array.isArray(cfg.purchases) ? [...cfg.purchases].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.id || '').localeCompare(String(a.id || ''))) : [];
  const injs = (typeof state !== 'undefined' && Array.isArray(state.injections)) ? state.injections : [];
  let totalSpent = 0;
  let totalSub = '';
  if (purchases.length > 0) {
    totalSpent = purchases.reduce((s, p) => s + Number(p.krwTotal || 0), 0);
    totalSub = `구매 이력 ${purchases.length}건 합산`;
  } else {
    let totalDoseCost = 0;
    let countedCount = 0;
    injs.forEach(inj => {
      const d = Number(inj.dose || 0);
      if (!d) return;
      let unitCost = 0;
      const kpDose = Number(inj.kwikpenDose || inj.kpPenDose || 0);
      if (inj.penType === 'kwikpen' && kpDose > 0) {
        const kpPenPrice = Math.max(0, Number(cfg.kwikpenPrices?.[String(kpDose)] || 0)) || (getPerPenPrice(cfg, kpDose) * 4);
        const totalPenMg = kpDose * 4;
        unitCost = (kpPenPrice > 0 && totalPenMg > 0) ? (kpPenPrice / totalPenMg) * d : 0;
      } else {
        unitCost = getPerPenPrice(cfg, d);
      }
      if (unitCost > 0) { totalDoseCost += unitCost; countedCount += 1; }
    });
    totalSpent = totalDoseCost + (countedCount * cfg.consultFee);
    totalSub = countedCount > 0 ? `투약 ${countedCount}회 기준` : '단가 또는 구매 기록을 입력해 주세요';
  }

  // Monthly average (30 days)
  const regDose = Number(state?.regimen?.dose || 5);
  const regInt = Math.max(1, Number(state?.regimen?.interval || 7));
  const curPenPrice = getLatestUnitPriceForDose(cfg, regDose);
  const monthlyAvg = curPenPrice > 0 ? (curPenPrice + (purchases.length > 0 ? 0 : cfg.consultFee)) * (30 / regInt) : 0;

  // Weight loss cost per 1kg (첫 투약 후 기준 고정)
  const bLogs = (typeof state !== 'undefined' && Array.isArray(state.bodyLogs))
    ? [...state.bodyLogs].filter(b => Number(b.weight) > 0).sort((a, b) => new Date(a.date) - new Date(b.date))
    : [];
  const sInj = typeof getSortedInjections === 'function' ? getSortedInjections() : [];
  let scopedBLogs = bLogs;
  let lossPrefix = '누적';
  if (sInj.length > 0 && bLogs.length > 0) {
    const firstInjDate = sInj[0].date;
    const candidate = bLogs.filter(b => b.date >= firstInjDate);
    if (candidate.length >= 2) {
      scopedBLogs = candidate;
      lossPrefix = '첫 투약 후';
    }
  }
  const lossKg = scopedBLogs.length >= 2 ? (Number(scopedBLogs[0].weight) - Number(scopedBLogs[scopedBLogs.length - 1].weight)) : 0;
  const costPerKg = (lossKg > 0.1 && totalSpent > 0) ? (totalSpent / lossKg) : 0;

  // FIX: Stock value reads state.penStock.byDose properly!
  let stockValue = 0;
  let stockPens = 0;
  const byDose = (typeof state !== 'undefined' && state.penStock && state.penStock.byDose)
    ? state.penStock.byDose
    : {};
  Object.keys(byDose).forEach(k => {
    const cnt = Math.max(0, Number(byDose[k] || 0));
    if (cnt > 0) {
      stockPens += cnt;
      stockValue += cnt * getLatestUnitPriceForDose(cfg, k);
    }
  });

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('cost-kpi-total', totalSpent > 0 ? formatKrw(totalSpent) : '단가 입력 필요');
  setTxt('cost-kpi-total-sub', totalSub);
  setTxt('cost-kpi-monthly', monthlyAvg > 0 ? formatKrw(monthlyAvg) : '-');
  setTxt('cost-kpi-monthly-sub', `${regDose}mg · ${regInt}일 주기 환산`);
  setTxt('cost-kpi-perkg', costPerKg > 0 ? formatKrw(costPerKg) : '-');
  setTxt('cost-kpi-perkg-sub', lossKg > 0.1 ? `${lossPrefix} -${lossKg.toFixed(1)}kg 기준` : (sInj.length > 0 ? '첫 투약 후 감량 기록 2건+ 필요' : '체중 감량 기록 2건+ 필요'));
  // 펜 1개당 가격 (원화) — 현재 용량 최근 구매 단가 또는 기본 단가
  let latestPerPen = 0;
  let latestPerPenSub = `${regDose}mg 기본 단가 기준`;
  const matchingPurchase = purchases.find(p => String(p.dose) === String(regDose) && Number(p.qty) > 0 && Number(p.krwTotal) > 0)
    || purchases.find(p => Number(p.qty) > 0 && Number(p.krwTotal) > 0);
  if (matchingPurchase) {
    latestPerPen = Math.round(Number(matchingPurchase.krwTotal) / Number(matchingPurchase.qty));
    latestPerPenSub = `${matchingPurchase.dose}mg · 최근 구매 기준`;
  } else {
    latestPerPen = Math.round(Number(getLatestUnitPriceForDose(cfg, regDose) || curPenPrice || 0));
  }
  setTxt('cost-kpi-perpen', latestPerPen > 0 ? formatKrw(latestPerPen) : '-');
  setTxt('cost-kpi-perpen-sub', latestPerPen > 0 ? latestPerPenSub : '단가 또는 구매 기록 필요');

  // 목표 체중까지 예상 기간 & 필요한 펜 수 (첫 투약 후 감량 페이스 기준)
  const goalW = Number(state?.goalWeight || 0);
  const curW = bLogs.length > 0 ? Number(bLogs[bLogs.length - 1].weight || 0) : 0;
  let etaVal = '-';
  let etaSub = '현재 감량 페이스 기준';
  let pensVal = '-';
  let pensSub = `${regInt}일 주기 기준`;

  if (!(goalW > 0)) {
    etaVal = '목표 미설정';
    etaSub = '프로필에서 목표 체중 입력';
    pensVal = '-';
    pensSub = '목표 체중 설정 후 계산';
  } else if (!(curW > 0)) {
    etaVal = '-';
    etaSub = '현재 체중 기록 필요';
    pensVal = '-';
    pensSub = '체중 기록 후 계산';
  } else {
    const remainKg = curW - goalW;
    if (remainKg <= 0.1) {
      etaVal = '목표 달성!';
      etaSub = `목표 ${goalW.toFixed(1)}kg 도달`;
      pensVal = '0펜';
      pensSub = '추가 감량 불필요';
    } else {
      const spanDays = scopedBLogs.length >= 2
        ? Math.max(1, Math.round(typeof diffDays === 'function'
          ? diffDays(scopedBLogs[scopedBLogs.length - 1].date, scopedBLogs[0].date)
          : (new Date(scopedBLogs[scopedBLogs.length - 1].date) - new Date(scopedBLogs[0].date)) / 86400000))
        : 0;
      const lossPerDay = (spanDays > 0 && lossKg > 0.1) ? (lossKg / spanDays) : 0;
      if (lossPerDay <= 0) {
        etaVal = '-';
        etaSub = `${lossPrefix} 감량 기록 부족`;
        pensVal = '-';
        pensSub = '감량 추이 확인 후 계산';
      } else {
        const estDays = Math.ceil(remainKg / lossPerDay);
        const lossPerWeek = lossPerDay * 7;
        const estWeeks = Math.max(1, Math.round(estDays / 7));
        const estMonths = (estDays / 30.44).toFixed(1);
        etaVal = estDays < 14 ? `약 ${estDays}일` : `약 ${estWeeks}주 (${estMonths}개월)`;
        etaSub = `${lossPrefix} 주당 -${lossPerWeek.toFixed(1)}kg 기준`;

        const estPens = Math.max(1, Math.ceil(estDays / regInt));
        pensVal = `약 ${estPens}펜`;
        if (stockPens >= estPens) {
          pensSub = `보유 ${stockPens}펜으로 충분`;
        } else if (stockPens > 0) {
          pensSub = `보유 ${stockPens}펜 · ${estPens - stockPens}펜 추가 필요`;
        } else {
          pensSub = `${regInt}일 주기 · 잔여 ${remainKg.toFixed(1)}kg 기준`;
        }
      }
    }
  }
  setTxt('cost-kpi-goal-eta', etaVal);
  setTxt('cost-kpi-goal-eta-sub', etaSub);
  setTxt('cost-kpi-goal-pens', pensVal);
  setTxt('cost-kpi-goal-pens-sub', pensSub);

  // Render purchase history list
  const listEl = document.getElementById('cost-purchase-list');
  if (listEl) {
    if (purchases.length === 0) {
      listEl.innerHTML = `<div class="text-xs text-slate-400 text-center py-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/60">아직 저장된 구매 기록이 없습니다. <strong>[재고 · 퀵펜]</strong>에서 입고할 때 금액을 함께 넣거나 아래에서 직접 추가해 보세요.</div>`;
    } else {
      const sym = { KRW: '원', JPY: '엔', CNY: '위안' };
      listEl.innerHTML = purchases.map(p => {
        const isKp = p.penType === 'kwikpen';
        const badge = isKp
          ? '<span class="px-1.5 py-0.5 rounded bg-violet-100 text-violet-700 text-[10px] font-extrabold shrink-0">퀵펜</span>'
          : '<span class="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[10px] font-extrabold shrink-0">프리필드</span>';
        const origStr = p.currency === 'KRW'
          ? formatKrw(p.amount)
          : `${Number(p.amount).toLocaleString('ko-KR')}${sym[p.currency] || p.currency} → ${formatKrw(p.krwTotal - (p.consultFee || 0))}`;
        const perPen = p.qty > 0 ? formatKrw(p.krwTotal / p.qty) : '-';
        return `
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-xs">
            <div class="min-w-0 flex-1 space-y-0.5">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="font-bold text-slate-500">${p.date}</span>
                ${badge}
                <strong class="text-slate-900">${p.dose}mg × ${p.qty}펜</strong>
                ${p.memo ? `<span class="text-[11px] text-slate-500 truncate">(${escapeHtml(p.memo)})</span>` : ''}
              </div>
              <div class="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                <span>${origStr}${p.consultFee > 0 ? ` + 진료비 ${formatKrw(p.consultFee)}` : ''} · <strong>펜당 ${perPen}</strong></span>
                ${p.currency !== 'KRW' && p.fxRate ? `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">${p.currency === 'JPY' ? `100엔 ${p.fxRate}원` : `1위안 ${p.fxRate}원`}${p.fxDate ? ` (${p.fxDate})` : ''}</span>` : ''}
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="font-black text-slate-900">${formatKrw(p.krwTotal)}</span>
              ${p.currency !== 'KRW' ? `<button type="button" onclick="applyHistoricalFxToPurchase('${p.id}')" class="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-extrabold whitespace-nowrap">💱 그날 환율</button>` : ''}
              <button type="button" onclick="deleteCostPurchase('${p.id}')" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-rose-600 text-[10px] font-bold">삭제</button>
            </div>
          </div>`;
      }).join('');
    }
  }

  // KwikPen equivalence breakdown
  const kpBox = document.getElementById('cost-kwikpen-preview');
  if (kpBox && typeof state !== 'undefined' && state.kwikpen && typeof calcKwikpenMetrics === 'function') {
    const kp = state.kwikpen;
    const kpPenPrice = getLatestUnitPriceForDose(cfg, kp.penDose);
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


// --- 날짜별 과거 환율 조회 (Frankfurter API · 캐시) ---
const fxHistoryCache = {}; // key: "YYYY-MM-DD|JPY" -> { rate, effectiveDate }

async function fetchHistoricalFxRate(dateStr, currency) {
  if (!currency || currency === 'KRW') return { rate: 1, effectiveDate: dateStr || '' };
  const d = (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) ? dateStr : (typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10));
  const cKey = `${d}|${currency}`;
  if (fxHistoryCache[cKey]) return fxHistoryCache[cKey];
  const cfg = getCostConfig();

  // 1) Frankfurter v1 API (api.frankfurter.dev)
  try {
    const res = await fetch(`https://api.frankfurter.dev/v1/${encodeURIComponent(d)}?base=KRW&symbols=${encodeURIComponent(currency)}`);
    if (res.ok) {
      const data = await res.json();
      const raw = Number(data?.rates?.[currency] || 0);
      if (raw > 0) {
        const rate = currency === 'JPY' ? Math.round((100 / raw) * 10) / 10 : Math.round((1 / raw) * 10) / 10;
        const out = { rate, effectiveDate: data.date || d, isHistorical: true };
        fxHistoryCache[cKey] = out;
        return out;
      }
    }
  } catch (_) {}

  // 2) Fallback: jsDelivr @fawazahmed0/currency-api (2024-03-06 이후 날짜별 지원)
  try {
    const res2 = await fetch(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${encodeURIComponent(d)}/v1/currencies/krw.json`);
    if (res2.ok) {
      const data2 = await res2.json();
      const raw2 = Number(data2?.krw?.[currency.toLowerCase()] || 0);
      if (raw2 > 0) {
        const rate = currency === 'JPY' ? Math.round((100 / raw2) * 10) / 10 : Math.round((1 / raw2) * 10) / 10;
        const out = { rate, effectiveDate: data2.date || d, isHistorical: true };
        fxHistoryCache[cKey] = out;
        return out;
      }
    }
  } catch (_) {}

  const fallbackRate = currency === 'JPY' ? cfg.fx.jpy100 : cfg.fx.cny1;
  return { rate: fallbackRate, effectiveDate: d, isHistorical: false };
}

async function updateFxPreview(prefix) {
  // prefix: 'stock' | 'pur'
  const dateEl = document.getElementById(prefix === 'stock' ? 'stock-add-date' : 'pur-date');
  const curEl = document.getElementById(prefix === 'stock' ? 'stock-add-currency' : 'pur-currency');
  const amtEl = document.getElementById(prefix === 'stock' ? 'stock-add-price' : 'pur-amount');
  const outEl = document.getElementById(prefix === 'stock' ? 'stock-fx-preview' : 'pur-fx-preview');
  if (!outEl || !curEl) return;
  const currency = curEl.value || 'KRW';
  const dateStr = dateEl?.value || (typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10));
  const amount = Number(String(amtEl?.value || '').replace(/[^0-9.]/g, '')) || 0;
  if (currency === 'KRW') {
    outEl.textContent = amount > 0 ? `원화 결제: ${formatKrw(amount)}` : '';
    outEl.classList.toggle('hidden', amount <= 0);
    return;
  }
  outEl.classList.remove('hidden');
  outEl.textContent = `⏳ ${dateStr} 기준 ${currency} 환율 조회 중...`;
  const fxInfo = await fetchHistoricalFxRate(dateStr, currency);
  const unitTxt = currency === 'JPY' ? `100엔 = ${fxInfo.rate}원` : `1위안 = ${fxInfo.rate}원`;
  const estKrw = amount > 0 ? (currency === 'JPY' ? Math.round(amount * (fxInfo.rate / 100)) : Math.round(amount * fxInfo.rate)) : 0;
  const srcTag = fxInfo.isHistorical ? (fxInfo.effectiveDate !== dateStr ? `${fxInfo.effectiveDate} 영업일 기준` : `${dateStr} 기준`) : '현재 적용 환율(조회 실패)';
  outEl.textContent = amount > 0
    ? `💱 ${srcTag} ${unitTxt} → 약 ${formatKrw(estKrw)}`
    : `💱 ${srcTag} ${unitTxt}`;
}

async function applyHistoricalFxToPurchase(id) {
  const cfg = getCostConfig();
  const item = cfg.purchases.find(p => p.id === id);
  if (!item || item.currency === 'KRW') return;
  const fxInfo = await fetchHistoricalFxRate(item.date, item.currency);
  const krwDrug = item.currency === 'JPY'
    ? Math.round(Number(item.amount || 0) * (fxInfo.rate / 100))
    : Math.round(Number(item.amount || 0) * fxInfo.rate);
  item.fxRate = fxInfo.rate;
  item.fxDate = fxInfo.effectiveDate || item.date;
  item.krwTotal = krwDrug + Number(item.consultFee || 0);
  saveCostConfig(cfg);
  renderCostTracker(false);
  if (typeof showToast === 'function') {
    const u = item.currency === 'JPY' ? `100엔 ${fxInfo.rate}원` : `1위안 ${fxInfo.rate}원`;
    showToast(`${item.date} 기준(${u})으로 재계산 완료: ${formatKrw(item.krwTotal)}`);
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
  if (typeof openClinicReportModal === 'function') {
    openClinicReportModal();
    return;
  }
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
  renderWashoutTimeline();
}

window.renderCostTracker = renderCostTracker;
window.fetchCostFxRates = fetchCostFxRates;
window.onCostFxManualInput = onCostFxManualInput;
window.onCostUnitChange = onCostUnitChange;
window.onCostPriceInput = onCostPriceInput;
window.onCostConsultInput = onCostConsultInput;
window.addCostPurchase = addCostPurchase;
window.recordPurchaseFromStockAdd = recordPurchaseFromStockAdd;
window.submitStandalonePurchase = submitStandalonePurchase;
window.deleteCostPurchase = deleteCostPurchase;
window.removePurchaseByStockId = removePurchaseByStockId;
window.renderMilestonesAndPlateau = renderMilestonesAndPlateau;
window.renderConcentrationOverlay = renderConcentrationOverlay;
window.renderWashoutTimeline = renderWashoutTimeline;
window.openClinicSummaryModal = openClinicSummaryModal;
window.closeClinicSummaryModal = closeClinicSummaryModal;
window.fetchHistoricalFxRate = fetchHistoricalFxRate;
window.updateFxPreview = updateFxPreview;
window.applyHistoricalFxToPurchase = applyHistoricalFxToPurchase;
window.refreshAllExtensionFeatures = refreshAllExtensionFeatures;

document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => { const sd = document.getElementById('stock-add-date'); if (sd && !sd.value) sd.value = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10); refreshAllExtensionFeatures(); }, 400);
});
