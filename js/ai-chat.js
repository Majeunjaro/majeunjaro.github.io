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
  if (!popup) return;
  const open = typeof forceOpen === 'boolean' ? forceOpen : popup.classList.contains('hidden');
  popup.classList.toggle('hidden', !open);
  if (open) {
    renderAiChatMessages();
    setTimeout(() => document.getElementById('mj-ai-chat-input')?.focus(), 80);
  }
}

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
    const lastInj = sortedInj.slice(-1)[0];
    const conc = (sortedInj.length > 0 && typeof calcConcOnDate === 'function')
      ? Number((calcConcOnDate(sortedInj, today, true) || 0).toFixed(2))
      : null;

    const bodyAll = (typeof getSortedBodyLogs === 'function' ? getSortedBodyLogs() : (state.bodyLogs || []));
    const lastBody = bodyAll.slice(-1)[0];

    const mealArr = Array.isArray(state.mealLogs?.[today]) ? state.mealLogs[today] : [];
    const todayKcal = mealArr.reduce((s, m) => s + (Number(m.calories) || 0), 0);
    const todayPro = mealArr.reduce((s, m) => s + (Number(m.protein) || 0), 0);

    const wStats = typeof getWorkoutStatsForDate === 'function' ? getWorkoutStatsForDate(today) : { minutes: 0, calories: 0, steps: 0 };

    const lines = [];
    lines.push(`오늘 날짜: ${today}`);
    if (lastInj) lines.push(`최근 투약: ${lastInj.date} ${lastInj.dose}mg (현재 추정 농도 약 ${conc}mg)`);
    if (lastBody) lines.push(`최근 체성분: 체중 ${lastBody.weight}kg${lastBody.bmr ? `, 기초대사량 ${lastBody.bmr}kcal` : ''}`);
    if (mealArr.length > 0) lines.push(`오늘 식단 기록: ${mealArr.length}건 (섭취 약 ${todayKcal}kcal, 단백질 ${todayPro}g)`);
    if (wStats.minutes > 0 || wStats.calories > 0 || wStats.steps > 0) {
      lines.push(`오늘 운동 기록: ${wStats.minutes}분, 소모 ${wStats.calories}kcal, ${wStats.steps}보`);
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
    const textHtml = escapeHtml(String(msg.text || '')).replace(/\n/g, '<br>');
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
    showToast('AI 질문을 쓰려면 먼저 Gemini API 키를 등록해 주세요.', 'error');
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