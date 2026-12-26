// ===== 좌측 하단 플로팅 AI 질문 팝업 (마운자로 + 일상 자유 질문, 대화 기록 로컬 저장) =====

const AI_CHAT_STORAGE_KEY = 'mj_ai_chat_history_v1';
let isAiChatSending = false;

function loadAiChatHistory() {
  try {
    const raw = JSON.parse(localStorage.getItem(AI_CHAT_STORAGE_KEY) || '[]');
    return Array.isArray(raw) ? raw.slice(-30) : [];
  } catch (_) {
    return [];
  }
}

function saveAiChatHistory(arr) {
  try {
    localStorage.setItem(AI_CHAT_STORAGE_KEY, JSON.stringify((arr || []).slice(-30)));
  } catch (_) {}
}

function toggleAiChatPopup(forceOpen) {
  const popup = document.getElementById('mj-ai-chat-popup');
  const fab = document.getElementById('mj-ai-chat-fab');
  if (!popup) return;
  const open = typeof forceOpen === 'boolean' ? forceOpen : popup.classList.contains('hidden');
  popup.classList.toggle('hidden', !open);
  if (fab) fab.classList.toggle('hidden', open);
  if (open) {
    renderAiChatMessages();
    setTimeout(() => document.getElementById('mj-ai-chat-input')?.focus(), 80);
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const themeModal = document.getElementById('theme-modal');
  if (themeModal && !themeModal.classList.contains('hidden') && typeof closeThemeModal === 'function') {
    closeThemeModal();
    return;
  }
  const clinicModal = document.getElementById('clinic-report-modal');
  if (clinicModal && !clinicModal.classList.contains('hidden') && typeof closeClinicReportModal === 'function') {
    closeClinicReportModal();
    return;
  }
  const aiPopup = document.getElementById('mj-ai-chat-popup');
  if (aiPopup && !aiPopup.classList.contains('hidden')) {
    toggleAiChatPopup(false);
  }
});

function clearAiChatHistory() {
  saveAiChatHistory([]);
  renderAiChatMessages();
  showToast('AI 대화 기록을 지웠습니다.');
}

function sendAiQuickPrompt(text) {
  const input = document.getElementById('mj-ai-chat-input');
  if (input) input.value = text;
  sendAiChatMessage();
}

function buildCompactUserContext() {
  try {
    const today = typeof getTodayStr === 'function' ? getTodayStr() : '';
    const sortedInj = typeof getSortedInjections === 'function' ? getSortedInjections() : [];
    const conc = (sortedInj.length > 0 && typeof calcConcOnDate === 'function')
      ? Number((calcConcOnDate(sortedInj, today, true) || 0).toFixed(2))
      : null;
    const nextSched = (sortedInj.length > 0 && typeof getNextInjectionSchedule === 'function')
      ? getNextInjectionSchedule(sortedInj)
      : null;

    const lines = [];
    lines.push(`오늘 날짜: ${today}`);
    if (state.profile) {
      const p = state.profile;
      const pParts = [];
      if (p.gender) pParts.push(`성별 ${p.gender === 'male' ? '남성' : p.gender === 'female' ? '여성' : p.gender}`);
      if (p.height) pParts.push(`키 ${p.height}cm`);
      if (state.goalWeight) pParts.push(`목표 체중 ${state.goalWeight}kg`);
      if (pParts.length) lines.push(`프로필: ${pParts.join(', ')}`);
    }
    if (state.regimen) {
      lines.push(`기본 투약 주기: ${state.regimen.dose}mg / ${state.regimen.interval}일 주기${nextSched ? ` (다음 예정: ${nextSched.date} ${nextSched.time || ''})` : ''}`);
    }
    if (conc !== null) lines.push(`오늘 추정 체내 농도: 약 ${conc}mg`);

    // 투약 기록 (최근 30건)
    if (sortedInj.length > 0) {
      const injSlice = sortedInj.slice(-30);
      lines.push(`\n[투약 기록 총 ${sortedInj.length}건 중 최근 ${injSlice.length}건]`);
      injSlice.forEach(i => {
        const extra = [i.time, i.site, i.memo].filter(Boolean).join(' · ');
        lines.push(`- ${i.date}: ${i.dose}mg${extra ? ` (${extra})` : ''}`);
      });
    }

    // 체성분 기록 (시작 + 최근 30건)
    const bodyAll = typeof getSortedBodyLogs === 'function' ? getSortedBodyLogs() : (state.bodyLogs || []);
    if (bodyAll.length > 0) {
      const bFirst = bodyAll[0];
      const bSlice = bodyAll.slice(-30);
      const bList = bSlice[0]?.date === bFirst.date ? bSlice : [bFirst, ...bSlice];
      lines.push(`\n[체성분 기록 총 ${bodyAll.length}건]`);
      bList.forEach(b => {
        const parts = [`체중 ${b.weight}kg`];
        if (b.muscle) parts.push(`골격근 ${b.muscle}kg`);
        if (b.bodyFat) {
          const bfPct = Number(b.weight) > 0 ? ` (체지방률 약 ${((Number(b.bodyFat) / Number(b.weight)) * 100).toFixed(1)}%)` : '';
          parts.push(`체지방량 ${b.bodyFat}kg${bfPct}`);
        }
        if (b.bmr) parts.push(`기초대사량 ${b.bmr}kcal`);
        lines.push(`- ${b.date}: ${parts.join(', ')}`);
      });
    }

    // 식단 기록 (최근 14일)
    const mealDates = Object.keys(state.mealLogs || {}).filter(d => Array.isArray(state.mealLogs[d]) && state.mealLogs[d].length > 0).sort().slice(-14);
    if (mealDates.length > 0) {
      lines.push(`\n[식단 기록 최근 ${mealDates.length}일]`);
      mealDates.forEach(d => {
        const arr = state.mealLogs[d];
        const kcal = Math.round(arr.reduce((s, m) => s + (Number(m.calories) || 0), 0));
        const pro = Math.round(arr.reduce((s, m) => s + (Number(m.protein) || 0), 0));
        const names = arr.map(m => `${m.name || '식사'}(${Number(m.calories) || 0}kcal)`).join(', ');
        lines.push(`- ${d}: 총 ${kcal}kcal · 단백질 ${pro}g | ${names}`);
      });
    }

    // 운동 기록 (최근 14일)
    const workDates = Object.keys(state.workoutLogs || {}).filter(d => Array.isArray(state.workoutLogs[d]) && state.workoutLogs[d].length > 0).sort().slice(-14);
    if (workDates.length > 0) {
      lines.push(`\n[운동 기록 최근 ${workDates.length}일]`);
      workDates.forEach(d => {
        const arr = state.workoutLogs[d];
        const min = Math.round(arr.reduce((s, w) => s + (Number(w.minutes) || 0), 0));
        const kcal = Math.round(arr.reduce((s, w) => s + (Number(w.calories) || 0), 0));
        const names = arr.map(w => `${w.name || '운동'}(${Number(w.minutes) || 0}분)`).join(', ');
        lines.push(`- ${d}: 총 ${min}분 · ${kcal}kcal | ${names}`);
      });
    }

    // 재고 및 활성 로드맵
    if (typeof getTotalPenStats === 'function') {
      const st = getTotalPenStats();
      if (st.totalCount > 0) {
        lines.push(`\n[보유 프리필드 펜 재고] 총 ${st.totalCount}개 (${st.totalMg}mg)`);
      }
    }
    if (typeof computePenRoadmap === 'function') {
      const rm = computePenRoadmap(sortedInj);
      if (rm?.stages?.length) {
        lines.push(`[활성 로드맵 (${state.roadmapPreset || 'balanced'})]`);
        rm.stages.forEach(s => {
          lines.push(`- ${s.title}: ${s.startDate}~${s.endDate} (${s.count}개, ${s.dose}mg/${s.interval}일)`);
        });
      }
    }

    // 구매 · 비용 요약
    const purchases = Array.isArray(state.costConfig?.purchases) ? state.costConfig.purchases : [];
    if (purchases.length > 0) {
      const sumKrw = Math.round(purchases.reduce((s, p) => s + (Number(p.krwTotal) || 0) + (Number(p.consultFee) || 0), 0));
      lines.push(`\n[약값 · 구매 기록] 총 ${purchases.length}건 · 누적 약 ${sumKrw.toLocaleString()}원`);
      purchases.slice(0, 10).forEach(p => {
        lines.push(`- ${p.date}: ${p.penType === 'kwikpen' ? '퀵펜' : '프리필드'} ${p.dose}mg × ${p.qty}개 · ${Math.round(Number(p.krwTotal) || 0).toLocaleString()}원${p.memo ? ` (${p.memo})` : ''}`);
      });
    }

    return lines.join('\n');
  } catch (_) {
    return '';
  }
}

function renderAiChatMessages() {
  const box = document.getElementById('mj-ai-chat-messages');
  if (!box) return;
  const history = loadAiChatHistory();
  if (history.length === 0) {
    box.innerHTML = `
      <div class="rounded-xl bg-slate-100 text-slate-700 text-xs p-3 leading-relaxed">
        안녕하세요! 마운자로·식단·운동·내 기록 궁금증은 물론, <strong>일상적인 질문</strong>도 편하게 물어보세요.
      </div>`;
    return;
  }
  box.innerHTML = history.map(msg => {
    const isUser = msg.role === 'user';
    const textHtml = escapeHtml(String(msg.text || '')).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
    if (isUser) {
      return `<div class="flex justify-end"><div class="max-w-[85%] rounded-2xl rounded-tr-sm bg-indigo-600 text-white text-xs px-3 py-2 leading-relaxed">${textHtml}</div></div>`;
    }
    return `<div class="flex justify-start"><div class="max-w-[90%] rounded-2xl rounded-tl-sm bg-slate-100 text-slate-800 text-xs px-3 py-2 leading-relaxed">${textHtml}</div></div>`;
  }).join('');
  box.scrollTop = box.scrollHeight;
}

async function sendAiChatMessage() {
  if (isAiChatSending) return;
  const input = document.getElementById('mj-ai-chat-input');
  const btn = document.getElementById('mj-ai-chat-send');
  const q = String(input?.value || '').trim();
  if (!q) return;

  if (typeof hasSharedGeminiKey === 'function' && !hasSharedGeminiKey()) {
    if (typeof openMealApiSettings === 'function') openMealApiSettings();
    showToast('구글·카카오 로그인(하루 무료) 또는 개인 Gemini API 키 등록 후 AI 질문을 쓸 수 있어요.', 'error');
    return;
  }

  const history = loadAiChatHistory();
  history.push({ role: 'user', text: q });
  saveAiChatHistory(history);
  if (input) input.value = '';
  renderAiChatMessages();

  isAiChatSending = true;
  if (btn) { btn.disabled = true; btn.textContent = '...'; }

  const box = document.getElementById('mj-ai-chat-messages');
  if (box) {
    const loading = document.createElement('div');
    loading.id = 'mj-ai-chat-loading';
    loading.className = 'flex justify-start';
    loading.innerHTML = '<div class="rounded-2xl rounded-tl-sm bg-slate-100 text-slate-500 text-xs px-3 py-2">답변을 작성 중입니다...</div>';
    box.appendChild(loading);
    box.scrollTop = box.scrollHeight;
  }

  const userCtx = buildCompactUserContext();
  const sysPrompt = [
    '당신은 "마즌자로" 앱 내의 친절하고 똑똑한 AI 도우미입니다.',
    '마운자로/건강/식단/운동뿐 아니라 일상적인 어떤 질문에도 자연스럽고 정확하게 한국어로 답변해 주세요.',
    '사용자가 본인 투약·체중·식단·운동과 관련된 질문을 할 때만 아래 현재 기록을 자연스럽게 참고해 답하고, 일반 일상 질문에는 억지로 기록을 끌어오지 마세요.',
    '의학적 처방·용량 변경·심각한 증상 판단이 필요한 경우 반드시 전문의 상담을 권고하세요.',
    '답변은 모바일에서 읽기 좋게 간결하고 명확하게(보통 3~6문장 이내) 작성하세요.',
    userCtx ? `\n[사용자 현재 기록 참고]\n${userCtx}` : ''
  ].join('\n');

  const recentTurns = history.slice(-10).map(m => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: String(m.text || '') }]
  }));

  try {
    if (typeof callGeminiAPI !== 'function') throw new Error('Gemini API 모듈이 준비되지 않았습니다.');
    window.CloudSync?.trackEvent?.('chat_ai');
    const { text } = await callGeminiAPI({
      contents: [
        { role: 'user', parts: [{ text: sysPrompt }] },
        { role: 'model', parts: [{ text: '네, 이해했습니다. 편하게 질문해 주세요!' }] },
        ...recentTurns
      ],
      generationConfig: { temperature: 0.6 }
    });
    const reply = String(text || '답변을 생성하지 못했습니다.').trim();
    const updated = loadAiChatHistory();
    updated.push({ role: 'model', text: reply });
    saveAiChatHistory(updated);
    renderAiChatMessages();
  } catch (err) {
    const updated = loadAiChatHistory();
    updated.push({ role: 'model', text: `⚠️ 오류가 발생했어요: ${err?.message || 'API 키 또는 네트워크를 확인해 주세요.'}` });
    saveAiChatHistory(updated);
    renderAiChatMessages();
  } finally {
    isAiChatSending = false;
    if (btn) { btn.disabled = false; btn.textContent = '전송'; }
  }
}