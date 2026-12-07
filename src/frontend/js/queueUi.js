/**
 * Módulo de Gestão de Senhas e Fila de Atendimento em Tempo Real (CONFIRM)
 * 1 Fila Única • 4 Categorias de Prioridade • Alternância Justa 2:1
 * Busca Direta Multi-Projeto • Balcão por Operador • Barra na Ficha do Cliente • Talão • Painel TV • Relatório do Dia
 */
import {
    state,
    pb,
    getTodayQueueDateKey,
    listQueueTickets,
    createQueueTicket,
    updateQueueTicket,
    subscribeQueueEvents,
    unsubscribeQueueEvents
} from './api.js';

export const QUEUE_PRIORITIES = {
    URGENTE: {
        key: 'URGENTE',
        prefix: 'U',
        label: 'Urgente / VIP',
        shortLabel: 'URGENTE',
        weight: 1,
        badgeClass: 'bg-rose-600 text-white border-rose-700',
        softClass: 'bg-rose-50 text-rose-700 border-rose-200',
        ringClass: 'border-rose-300 bg-rose-50/40',
        hint: 'Apenas Administradores — Urgência ou autorização da direção'
    },
    PRIORITARIO: {
        key: 'PRIORITARIO',
        prefix: 'P',
        label: 'Prioritário Legal',
        shortLabel: 'PRIORITÁRIO',
        weight: 2,
        badgeClass: 'bg-amber-500 text-white border-amber-600',
        softClass: 'bg-amber-50 text-amber-800 border-amber-200',
        ringClass: 'border-amber-300 bg-amber-50/40',
        hint: 'Idoso (60+), gestante, PCD ou criança de colo'
    },
    LEVANTAMENTO: {
        key: 'LEVANTAMENTO',
        prefix: 'L',
        label: 'Levantamento Rápido',
        shortLabel: 'LEVANTAMENTO',
        weight: 3,
        badgeClass: 'bg-emerald-600 text-white border-emerald-700',
        softClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        ringClass: 'border-emerald-300 bg-emerald-50/40',
        hint: 'Cliente 100% confirmado — pronto para levantar/guia'
    },
    NORMAL: {
        key: 'NORMAL',
        prefix: 'N',
        label: 'Normal (Chegada)',
        shortLabel: 'NORMAL',
        weight: 4,
        badgeClass: 'bg-slate-800 text-white border-slate-900',
        softClass: 'bg-slate-100 text-slate-700 border-slate-200',
        ringClass: 'border-slate-200 bg-white',
        hint: 'Atendimento padrão por ordem de chegada (FIFO)'
    }
};

const SLA_ALERT_MINUTES = 30;
const DESK_STORAGE_KEY = 'confirm_queue_desk';
const VOICE_STORAGE_KEY = 'confirm_queue_voice_enabled';

let queueTickets = [];
let queueFilter = 'ACTIVE'; // ACTIVE | DONE | OTHER | ALL
let queueSearch = '';
let queueTimerInterval = null;
let queueCurrentDateKey = '';
let queueSelectedClientGroup = null; // { name, idCode, phone, entries: [...] }
let queueSelectedProjectIds = new Set();
let activeDetailTicketId = null;
let cachedPtVoice = null;

function loadBestPortugueseVoice() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;
    const ptVoices = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith('pt'));
    if (!ptVoices.length) return null;
    // Preferir vozes naturais (Microsoft/Google pt-PT ou pt-BR)
    cachedPtVoice =
        ptVoices.find(v => /pt-pt/i.test(v.lang) && /natural|online|google|raquel|duarte/i.test(v.name)) ||
        ptVoices.find(v => /pt-pt/i.test(v.lang)) ||
        ptVoices.find(v => /pt-br/i.test(v.lang) && /natural|online|google|francisca|maria/i.test(v.name)) ||
        ptVoices[0];
    return cachedPtVoice;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    loadBestPortugueseVoice();
    window.speechSynthesis.onvoiceschanged = () => loadBestPortugueseVoice();
}

export function isQueueVoiceEnabled() {
    try {
        const raw = localStorage.getItem(VOICE_STORAGE_KEY);
        return raw === null ? true : raw === 'true';
    } catch (_) {
        return true;
    }
}

export function toggleQueueVoice() {
    const next = !isQueueVoiceEnabled();
    try {
        localStorage.setItem(VOICE_STORAGE_KEY, String(next));
    } catch (_) {}
    syncVoiceButtonUI();
    if (next) {
        speakQueueAnnouncement({ ticketCode: 'N-001', clientName: 'Teste de voz', deskName: getOperatorDeskName(), priority: 'NORMAL' }, true);
        notifyToast('🔊 Voz de chamada ativada!', 'success');
    } else {
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
        notifyToast('🔇 Voz de chamada desativada.', 'info');
    }
}

function syncVoiceButtonUI() {
    const btn = document.getElementById('btn-queue-voice-toggle');
    if (!btn) return;
    const enabled = isQueueVoiceEnabled();
    if (enabled) {
        btn.innerHTML = '🔊 Voz Ativa';
        btn.className = 'px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-[10px] font-black uppercase tracking-wider shadow-xs active:scale-95 transition-all cursor-pointer';
    } else {
        btn.innerHTML = '🔇 Voz Off';
        btn.className = 'px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-500 border border-slate-200 rounded-xl text-[10px] font-black uppercase tracking-wider shadow-xs active:scale-95 transition-all cursor-pointer';
    }
}

function formatTicketCodeForSpeech(ticketCode) {
    const parts = String(ticketCode || '').split('-');
    if (parts.length === 2) {
        const letter = parts[0];
        const num = parseInt(parts[1], 10);
        if (!isNaN(num)) return `${letter}, ${num}`;
    }
    return String(ticketCode || '').replace(/-/g, ' ');
}

export function speakQueueAnnouncement(ticket, isTest = false) {
    if (!ticket) return;
    playQueueChime();
    if (!isTest && !isQueueVoiceEnabled()) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    try {
        window.speechSynthesis.cancel();
        const codeSpoken = formatTicketCodeForSpeech(ticket.ticketCode);
        const desk = ticket.deskName || getOperatorDeskName() || 'balcão de atendimento';
        const prioPrefix = ticket.priority === 'URGENTE'
            ? 'Atendimento urgente. '
            : (ticket.priority === 'PRIORITARIO' ? 'Atendimento prioritário. ' : '');

        const text = isTest
            ? `Sistema de voz ativo. Chamada de teste para ${desk}.`
            : `${prioPrefix}Senha ${codeSpoken}. ${ticket.clientName || ''}. Por favor, dirija-se ao ${desk}.`;

        const utter = new SpeechSynthesisUtterance(text);
        const voice = cachedPtVoice || loadBestPortugueseVoice();
        if (voice) {
            utter.voice = voice;
            utter.lang = voice.lang;
        } else {
            utter.lang = 'pt-PT';
        }
        utter.rate = 0.94;
        utter.pitch = 1.0;
        utter.volume = 1.0;

        setTimeout(() => {
            try { window.speechSynthesis.speak(utter); } catch (_) {}
        }, 420);
    } catch (err) {
        console.warn('[QUEUE-VOICE] Erro ao reproduzir voz:', err.message);
    }
}

function isAdminUser() {
    return (pb.authStore.model?.role || 'USER').toUpperCase() === 'ADMIN';
}

export function getOperatorDeskName() {
    try {
        return localStorage.getItem(DESK_STORAGE_KEY) || 'Balcão 1';
    } catch (_) {
        return 'Balcão 1';
    }
}

export function setOperatorDeskName(val) {
    const clean = String(val || 'Balcão 1').trim() || 'Balcão 1';
    try {
        localStorage.setItem(DESK_STORAGE_KEY, clean);
    } catch (_) {}
    notifyToast(`Guiché definido para: ${clean}`, 'info');
}

function notifyToast(msg, type = 'info') {
    if (typeof window.ui?.toast === 'function') {
        window.ui.toast(msg, type);
    } else if (typeof window.toast === 'function') {
        window.toast(msg, type);
    } else {
        console.log(`[QUEUE][${type}] ${msg}`);
    }
}

function playQueueChime() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;

        const playTone = (freq, start, duration) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, start);
            gain.gain.setValueAtTime(0.001, start);
            gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + duration);
        };

        playTone(659.25, now, 0.22);
        playTone(880.0, now + 0.18, 0.35);
    } catch (_) {}
}

function getWaitMinutes(isoDate, endIsoDate = null) {
    if (!isoDate) return 0;
    const start = new Date(isoDate).getTime();
    const end = endIsoDate ? new Date(endIsoDate).getTime() : Date.now();
    if (isNaN(start) || isNaN(end)) return 0;
    return Math.max(0, Math.floor((end - start) / 60000));
}

function formatWaitDuration(mins) {
    if (mins < 1) return '< 1 min';
    if (mins < 60) return `${mins} min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${String(m).padStart(2, '0')}m`;
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function normStr(str) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .trim();
}

export function getOrderedWaitingTickets(allTickets) {
    const waiting = (allTickets || []).filter(t => t.status === 'WAITING');
    if (waiting.length <= 1) return waiting;

    const calledHistory = (allTickets || [])
        .filter(t => t.calledAt)
        .sort((a, b) => new Date(b.calledAt).getTime() - new Date(a.calledAt).getTime());

    const lastTwoWereNonNormal = calledHistory.length >= 2 &&
        calledHistory[0].priority !== 'NORMAL' &&
        calledHistory[1].priority !== 'NORMAL';

    const baseSorted = [...waiting].sort((a, b) => {
        const wa = (QUEUE_PRIORITIES[a.priority] || QUEUE_PRIORITIES.NORMAL).weight;
        const wb = (QUEUE_PRIORITIES[b.priority] || QUEUE_PRIORITIES.NORMAL).weight;

        const waitA = getWaitMinutes(a.createdAt);
        const waitB = getWaitMinutes(b.createdAt);
        const effWa = (a.priority === 'NORMAL' && waitA >= SLA_ALERT_MINUTES) ? 2.5 : wa;
        const effWb = (b.priority === 'NORMAL' && waitB >= SLA_ALERT_MINUTES) ? 2.5 : wb;

        if (effWa !== effWb) return effWa - effWb;
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    if (lastTwoWereNonNormal && baseSorted[0].priority !== 'URGENTE' && baseSorted[0].priority !== 'NORMAL') {
        const oldestNormalIdx = baseSorted.findIndex(t => t.priority === 'NORMAL');
        if (oldestNormalIdx > 0) {
            const [promoted] = baseSorted.splice(oldestNormalIdx, 1);
            promoted._promotedByFairness = true;
            baseSorted.unshift(promoted);
        }
    }

    return baseSorted;
}

export function updateQueueTabBadge() {
    const badge = document.getElementById('badge-confirm-queue-count');
    if (!badge) return;
    const waitingCount = queueTickets.filter(t => t.status === 'WAITING').length;
    if (waitingCount > 0) {
        badge.innerText = String(waitingCount);
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }
}

export async function refreshConfirmQueueCountBadge() {
    try {
        const dateKey = getTodayQueueDateKey();
        queueCurrentDateKey = dateKey;
        queueTickets = await listQueueTickets(dateKey);
        updateQueueTabBadge();
        syncActiveQueueBannerInClientDetail();
    } catch (_) {}
}

function applyPriorityPermissions() {
    const prioSel = document.getElementById('queue-issue-priority');
    if (!prioSel) return;
    const optUrgente = prioSel.querySelector('option[value="URGENTE"]');
    if (optUrgente) {
        if (isAdminUser()) {
            optUrgente.hidden = false;
            optUrgente.disabled = false;
        } else {
            optUrgente.hidden = true;
            optUrgente.disabled = true;
            if (prioSel.value === 'URGENTE') prioSel.value = 'NORMAL';
        }
    }
}

function syncDeskSelectUI() {
    const deskSel = document.getElementById('queue-operator-desk');
    if (!deskSel) return;
    const saved = getOperatorDeskName();
    if (Array.from(deskSel.options).some(o => o.value === saved)) {
        deskSel.value = saved;
    }
}

export async function initConfirmQueue() {
    const dateKey = getTodayQueueDateKey();
    queueCurrentDateKey = dateKey;

    syncDeskSelectUI();
    syncVoiceButtonUI();
    applyPriorityPermissions();
    populateQueueProjectsSelect();

    queueTickets = await listQueueTickets(dateKey);
    updateQueueTabBadge();
    renderConfirmQueueUI();
    syncActiveQueueBannerInClientDetail();

    await subscribeQueueEvents(dateKey, async () => {
        queueTickets = await listQueueTickets(queueCurrentDateKey);
        updateQueueTabBadge();
        renderConfirmQueueUI();
        syncActiveQueueBannerInClientDetail();
    });

    if (queueTimerInterval) clearInterval(queueTimerInterval);
    queueTimerInterval = setInterval(() => {
        const todayKey = getTodayQueueDateKey();
        if (todayKey !== queueCurrentDateKey) {
            initConfirmQueue();
            return;
        }
        const queueContainer = document.getElementById('confirm-queue-container');
        if (queueContainer && !queueContainer.classList.contains('hidden')) {
            renderConfirmQueueUI();
        }
        syncActiveQueueBannerInClientDetail();
    }, 15000);
}

export function stopConfirmQueue() {
    if (queueTimerInterval) {
        clearInterval(queueTimerInterval);
        queueTimerInterval = null;
    }
    unsubscribeQueueEvents();
}

function populateQueueProjectsSelect() {
    const sel = document.getElementById('queue-issue-project');
    if (!sel) return;
    const prevVal = sel.value;
    const projects = state.confirm?.projects || [];
    const sorted = [...projects].sort((a, b) =>
        String(b.name || '').localeCompare(String(a.name || ''), undefined, { numeric: true, sensitivity: 'base' })
    );

    sel.innerHTML = '<option value="">TODOS OS PROJETOS (BUSCA DIRETA)</option>' +
        sorted.map(p => `<option value="${escapeHtml(p.id)}" data-sheet="${escapeHtml(p.sheetId || '')}" data-folder="${escapeHtml(p.folderId || '')}" data-name="${escapeHtml(p.name || '')}">${escapeHtml((p.name || '').toUpperCase())}</option>`).join('');

    if (prevVal && sorted.some(p => p.id === prevVal)) {
        sel.value = prevVal;
    }
}

function getAllConfirmClientsFlat() {
    return (typeof window.getAllProjectsClients === 'function')
        ? window.getAllProjectsClients()
        : (state.confirm?.allClients || []);
}

export function onQueueProjectChange() {
    queueSelectedClientGroup = null;
    queueSelectedProjectIds.clear();
    const previewEl = document.getElementById('queue-selected-client-preview');
    if (previewEl) previewEl.classList.add('hidden');
    onQueueClientSearchInput();
}

export function onQueueClientSearchInput() {
    const projectFilterId = document.getElementById('queue-issue-project')?.value || '';
    const term = (document.getElementById('queue-issue-client-search')?.value || '').toLowerCase().trim();
    const resultsEl = document.getElementById('queue-client-search-results');
    if (!resultsEl) return;

    if (!projectFilterId && term.length < 2) {
        resultsEl.classList.add('hidden');
        resultsEl.innerHTML = '';
        return;
    }

    let allClients = getAllConfirmClientsFlat();
    if (projectFilterId) {
        allClients = allClients.filter(c => c.projectId === projectFilterId);
    }

    const filtered = term
        ? allClients.filter(c =>
            String(c.name || '').toLowerCase().includes(term) ||
            String(c.idCode || '').toLowerCase().includes(term) ||
            String(c.phone || '').toLowerCase().includes(term) ||
            String(c.no || '').toLowerCase().includes(term) ||
            String(c.projectName || '').toLowerCase().includes(term)
        )
        : allClients;

    // Agrupar ocorrências do mesmo cliente entre vários projetos
    const groupedMap = new Map();
    filtered.forEach(c => {
        const key = normStr(c.idCode) || normStr(c.name);
        if (!key) return;
        if (!groupedMap.has(key)) {
            groupedMap.set(key, {
                groupKey: key,
                name: c.name || c.idCode || 'Sem Nome',
                idCode: c.idCode || '',
                phone: c.phone || '',
                entries: []
            });
        }
        const g = groupedMap.get(key);
        if (!g.phone && c.phone) g.phone = c.phone;
        if (!g.entries.some(e => e.projectId === c.projectId)) {
            g.entries.push(c);
        }
    });

    const groups = Array.from(groupedMap.values()).slice(0, 12);
    window._lastQueueSearchGroups = groups;

    if (groups.length === 0) {
        resultsEl.innerHTML = `<div class="p-3 text-center text-[10px] font-bold text-slate-400 uppercase">Nenhum cliente encontrado.</div>`;
        resultsEl.classList.remove('hidden');
        return;
    }

    resultsEl.innerHTML = groups.map((g, idx) => {
        const projBadges = g.entries.slice(0, 5).map(e => {
            const isConf = (e.uniqueStatuses || []).length > 0 && (e.uniqueStatuses || []).every(s => String(s).toUpperCase().includes('CONFIRM'));
            const cls = isConf ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : 'bg-amber-100 text-amber-800 border-amber-200';
            return `<span class="text-[8.5px] font-black uppercase px-1.5 py-0.5 rounded border ${cls}">P.${escapeHtml(e.projectName)}</span>`;
        }).join('');
        const extraCount = g.entries.length > 5 ? `<span class="text-[8.5px] font-bold text-slate-400">+${g.entries.length - 5}</span>` : '';

        return `
            <button type="button" onclick="window.selectQueueClientGroup(${idx})"
                class="w-full text-left px-3 py-2.5 hover:bg-slate-50 border-b border-slate-100 last:border-b-0 flex items-center justify-between gap-2 transition-colors cursor-pointer">
                <div class="min-w-0">
                    <p class="text-[11px] font-black text-slate-800 uppercase truncate">${escapeHtml(g.name)}</p>
                    <p class="text-[9.5px] font-bold text-slate-400 truncate">${escapeHtml(g.idCode || '—')}${g.phone ? ` • ${escapeHtml(g.phone)}` : ''}</p>
                </div>
                <div class="flex items-center gap-1 flex-wrap justify-end shrink-0">
                    ${projBadges}${extraCount}
                </div>
            </button>
        `;
    }).join('');
    resultsEl.classList.remove('hidden');
}

export function selectQueueClientGroup(groupIdx) {
    const groups = window._lastQueueSearchGroups || [];
    const g = groups[groupIdx];
    if (!g) return;

    queueSelectedClientGroup = g;
    // Por padrão selecionar os projetos mais recentes (ou todos até 4; se filtro de projeto ativo, apenas esse)
    queueSelectedProjectIds = new Set(g.entries.map(e => e.projectId));

    const searchInput = document.getElementById('queue-issue-client-search');
    if (searchInput) searchInput.value = `${g.name}${g.idCode ? ' (' + g.idCode + ')' : ''}`;

    const resultsEl = document.getElementById('queue-client-search-results');
    if (resultsEl) resultsEl.classList.add('hidden');

    renderSelectedClientMultiProjectPreview();
}

export function toggleQueueSelectedProject(projectId) {
    if (!queueSelectedClientGroup) return;
    if (queueSelectedProjectIds.has(projectId)) {
        if (queueSelectedProjectIds.size === 1) {
            notifyToast('Mantenha pelo menos 1 projeto selecionado.', 'warning');
            return;
        }
        queueSelectedProjectIds.delete(projectId);
    } else {
        queueSelectedProjectIds.add(projectId);
    }
    renderSelectedClientMultiProjectPreview();
}

function renderSelectedClientMultiProjectPreview() {
    const previewEl = document.getElementById('queue-selected-client-preview');
    if (!previewEl || !queueSelectedClientGroup) return;

    const g = queueSelectedClientGroup;
    const selectedEntries = g.entries.filter(e => queueSelectedProjectIds.has(e.projectId));
    const allSelectedConfirmed = selectedEntries.length > 0 && selectedEntries.every(e =>
        (e.uniqueStatuses || []).length > 0 && (e.uniqueStatuses || []).every(s => String(s).toUpperCase().includes('CONFIRM'))
    );

    const pillsHtml = g.entries.map(e => {
        const checked = queueSelectedProjectIds.has(e.projectId);
        const statuses = (e.uniqueStatuses || []).join(', ') || 'PENDENTE';
        const isConf = (e.uniqueStatuses || []).length > 0 && (e.uniqueStatuses || []).every(s => String(s).toUpperCase().includes('CONFIRM'));
        return `
            <label onclick="event.preventDefault(); window.toggleQueueSelectedProject('${escapeHtml(e.projectId)}')"
                class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[9.5px] font-black uppercase cursor-pointer transition-all select-none ${checked ? 'bg-slate-900 text-white border-slate-900 shadow-xs' : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'}">
                <span>${checked ? '☑' : '☐'}</span>
                <span>Proj ${escapeHtml(e.projectName)}</span>
                <span class="text-[8px] px-1.5 py-0.2 rounded ${checked ? (isConf ? 'bg-emerald-500 text-white' : 'bg-amber-400 text-black') : (isConf ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800')}">${escapeHtml(statuses)}</span>
            </label>
        `;
    }).join('');

    previewEl.innerHTML = `
        <div class="space-y-2">
            <div class="flex items-center justify-between gap-2 flex-wrap">
                <div>
                    <span class="text-[11px] font-black uppercase text-slate-900">${escapeHtml(g.name)}</span>
                    ${g.idCode ? `<span class="text-[10px] font-bold text-slate-500 ml-1.5">${escapeHtml(g.idCode)}</span>` : ''}
                    ${g.phone ? `<span class="text-[10px] font-bold text-slate-400 ml-1.5">• ${escapeHtml(g.phone)}</span>` : ''}
                </div>
                <span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-md ${allSelectedConfirmed ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}">
                    ${allSelectedConfirmed ? '✅ 100% CONFIRMADO (Sugestão: Levantamento Rápido)' : `${selectedEntries.length} ${selectedEntries.length === 1 ? 'projeto selecionado' : 'projetos selecionados na mesma senha'}`}
                </span>
            </div>
            <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-[9px] font-black uppercase text-slate-400 mr-1">Projetos nesta senha:</span>
                ${pillsHtml}
            </div>
        </div>
    `;
    previewEl.classList.remove('hidden');

    const prioSel = document.getElementById('queue-issue-priority');
    if (prioSel && allSelectedConfirmed && prioSel.value === 'NORMAL') {
        prioSel.value = 'LEVANTAMENTO';
    }
}

export async function submitIssueQueueTicket(andPrint = false) {
    const projSel = document.getElementById('queue-issue-project');
    const selectedOpt = projSel?.selectedOptions?.[0];
    const manualSearch = (document.getElementById('queue-issue-client-search')?.value || '').trim();
    const priority = document.getElementById('queue-issue-priority')?.value || 'NORMAL';
    const priorityReason = (document.getElementById('queue-issue-reason')?.value || '').trim();

    if (priority === 'URGENTE' && !isAdminUser()) {
        notifyToast('Apenas Administradores podem emitir senhas Urgente / VIP.', 'error');
        return;
    }

    let projectsPayload = [];
    let clientName = '';
    let clientCode = '';
    let clientPhone = '';
    let clientNo = '';
    let clientStatus = '';

    if (queueSelectedClientGroup) {
        const entries = queueSelectedClientGroup.entries.filter(e => queueSelectedProjectIds.has(e.projectId));
        if (entries.length === 0) {
            notifyToast('Selecione pelo menos 1 projeto para o cliente.', 'warning');
            return;
        }
        clientName = queueSelectedClientGroup.name;
        clientCode = queueSelectedClientGroup.idCode || entries[0].idCode || '';
        clientPhone = queueSelectedClientGroup.phone || entries[0].phone || '';
        clientNo = entries[0].no || '';
        clientStatus = Array.from(new Set(entries.flatMap(e => e.uniqueStatuses || []))).join(', ');
        projectsPayload = entries.map(e => ({
            projectId: e.projectId || '',
            projectName: e.projectName || '',
            sheetId: e.sheetId || '',
            folderId: e.folderId || '',
            clientNo: e.no || '',
            clientCode: e.idCode || clientCode,
            clientStatus: (e.uniqueStatuses || []).join(', ')
        }));
    } else {
        // Fallback manual caso digite nome livre escolhendo um projeto
        const projectId = projSel?.value || '';
        if (!projectId) {
            notifyToast('Pesquise e selecione um Cliente da lista (ou escolha um Projeto).', 'warning');
            return;
        }
        if (!manualSearch) {
            notifyToast('Digite ou selecione o Cliente.', 'warning');
            return;
        }
        clientName = manualSearch;
        projectsPayload = [{
            projectId,
            projectName: selectedOpt?.dataset?.name || selectedOpt?.textContent || '',
            sheetId: selectedOpt?.dataset?.sheet || '',
            folderId: selectedOpt?.dataset?.folder || '',
            clientNo: '',
            clientCode: '',
            clientStatus: ''
        }];
    }

    try {
        const created = await createQueueTicket({
            priority,
            priorityReason,
            projects: projectsPayload,
            projectId: projectsPayload[0].projectId,
            projectName: projectsPayload.map(p => p.projectName).join(', '),
            sheetId: projectsPayload[0].sheetId,
            folderId: projectsPayload[0].folderId,
            clientNo,
            clientCode,
            clientName,
            clientPhone,
            clientStatus
        });

        queueTickets.push(created);
        updateQueueTabBadge();
        renderConfirmQueueUI();

        queueSelectedClientGroup = null;
        queueSelectedProjectIds.clear();
        const searchIn = document.getElementById('queue-issue-client-search');
        if (searchIn) searchIn.value = '';
        const reasonIn = document.getElementById('queue-issue-reason');
        if (reasonIn) reasonIn.value = '';
        const prioSel = document.getElementById('queue-issue-priority');
        if (prioSel) prioSel.value = 'NORMAL';
        const previewEl = document.getElementById('queue-selected-client-preview');
        if (previewEl) previewEl.classList.add('hidden');
        const resultsEl = document.getElementById('queue-client-search-results');
        if (resultsEl) resultsEl.classList.add('hidden');

        notifyToast(`🎫 Senha ${created.ticketCode} emitida para ${created.clientName} (Proj: ${created.projectName})!`, 'success');

        if (andPrint) {
            printQueueTicket(created.ticketId);
        }
    } catch (err) {
        notifyToast(err.message || 'Erro ao emitir senha.', 'warning');
    }
}

export async function callNextQueueTicket(autoOpenClient = false) {
    const ordered = getOrderedWaitingTickets(queueTickets);
    if (ordered.length === 0) {
        notifyToast('Não há senhas em espera na fila.', 'info');
        return null;
    }
    const nextTicket = await callSpecificQueueTicket(ordered[0].ticketId);
    if (autoOpenClient && nextTicket) {
        openClientFromQueueTicket(nextTicket.ticketId);
    }
    return nextTicket;
}

export async function callSpecificQueueTicket(ticketId) {
    const ticket = queueTickets.find(t => t.ticketId === ticketId);
    if (!ticket) return null;

    const user = pb.authStore.model;
    const attendantName = user?.name || user?.email || 'Operador';
    const attendantId = user?.id || '';
    const deskName = getOperatorDeskName();

    try {
        const updated = await updateQueueTicket(ticket, {
            status: 'CALLING',
            deskName,
            attendantId,
            attendantName,
            calledAt: new Date().toISOString()
        });
        if (updated) {
            const idx = queueTickets.findIndex(t => t.ticketId === ticketId);
            if (idx !== -1) queueTickets[idx] = updated;
        }
        speakQueueAnnouncement(updated || { ...ticket, deskName });
        updateQueueTabBadge();
        renderConfirmQueueUI();
        syncActiveQueueBannerInClientDetail();
        notifyToast(`📢 ${ticket.ticketCode} — ${ticket.clientName} chamado para ${deskName}`, 'success');
        return updated || ticket;
    } catch (err) {
        notifyToast('Erro ao chamar senha: ' + err.message, 'error');
        return null;
    }
}

export async function recallQueueTicket(ticketId) {
    const ticket = queueTickets.find(t => t.ticketId === ticketId);
    if (!ticket) return;
    const deskName = ticket.deskName || getOperatorDeskName();
    await updateQueueTicket(ticket, { calledAt: new Date().toISOString(), deskName });
    speakQueueAnnouncement({ ...ticket, deskName });
    notifyToast(`🔁 Senha ${ticket.ticketCode} rechamada para ${deskName}`, 'info');
}

export async function finishQueueTicket(ticketId, finalStatus = 'DONE') {
    const ticket = queueTickets.find(t => t.ticketId === ticketId);
    if (!ticket) return;

    try {
        const updated = await updateQueueTicket(ticket, {
            status: finalStatus,
            finishedAt: new Date().toISOString()
        });
        if (updated) {
            const idx = queueTickets.findIndex(t => t.ticketId === ticketId);
            if (idx !== -1) queueTickets[idx] = updated;
        }
        if (activeDetailTicketId === ticketId) activeDetailTicketId = null;
        updateQueueTabBadge();
        renderConfirmQueueUI();
        syncActiveQueueBannerInClientDetail();
        const label = finalStatus === 'DONE' ? 'concluída ✅' : (finalStatus === 'ABSENT' ? 'marcada como ausente' : 'cancelada');
        notifyToast(`Senha ${ticket.ticketCode} ${label}.`, finalStatus === 'DONE' ? 'success' : 'info');
    } catch (err) {
        notifyToast('Erro ao atualizar senha: ' + err.message, 'error');
    }
}

export async function finishAndCallNextFromClient(ticketId) {
    await finishQueueTicket(ticketId, 'DONE');
    const ordered = getOrderedWaitingTickets(queueTickets);
    if (ordered.length === 0) {
        notifyToast('Atendimento concluído! Não há mais clientes em espera.', 'success');
        return;
    }
    const next = await callSpecificQueueTicket(ordered[0].ticketId);
    if (next) {
        openClientFromQueueTicket(next.ticketId);
    }
}

export async function requeueTicket(ticketId) {
    const ticket = queueTickets.find(t => t.ticketId === ticketId);
    if (!ticket) return;
    try {
        const updated = await updateQueueTicket(ticket, {
            status: 'WAITING',
            attendantId: '',
            attendantName: '',
            deskName: '',
            finishedAt: ''
        });
        if (updated) {
            const idx = queueTickets.findIndex(t => t.ticketId === ticketId);
            if (idx !== -1) queueTickets[idx] = updated;
        }
        updateQueueTabBadge();
        renderConfirmQueueUI();
        notifyToast(`Senha ${ticket.ticketCode} recolocada na fila de espera.`, 'info');
    } catch (err) {
        notifyToast('Erro ao recolocar senha: ' + err.message, 'error');
    }
}

export function openClientFromQueueTicket(ticketId, projectIdx = 0) {
    const ticket = queueTickets.find(t => t.ticketId === ticketId);
    if (!ticket) return;
    activeDetailTicketId = ticket.ticketId;

    const projs = Array.isArray(ticket.projects) && ticket.projects.length > 0 ? ticket.projects : [{
        sheetId: ticket.sheetId,
        folderId: ticket.folderId,
        projectName: ticket.projectName,
        clientCode: ticket.clientCode
    }];
    const target = projs[projectIdx] || projs[0];

    if (!target?.sheetId) {
        notifyToast('Este projeto não tem folha vinculada para abertura direta.', 'warning');
        return;
    }
    if (typeof window.openVerifyClientProject === 'function') {
        window.openVerifyClientProject(
            target.sheetId,
            target.folderId || '',
            target.projectName || ticket.projectName || '',
            target.clientCode || ticket.clientCode || ticket.clientName || ''
        );
    }
    setTimeout(() => syncActiveQueueBannerInClientDetail(), 600);
}

/**
 * Sincroniza a barra de Senha Ativa no topo da ficha do cliente (view-confirm-client-detail)
 */
export function syncActiveQueueBannerInClientDetail() {
    const banner = document.getElementById('active-queue-ticket-banner');
    if (!banner) return;

    const detailView = document.getElementById('view-confirm-client-detail');
    const client = window.currentActiveClient;
    if (!detailView || detailView.classList.contains('hidden') || !client) {
        banner.classList.add('hidden');
        return;
    }

    const activeClientCode = normStr(client.displayIdCode || client.idCode);
    const activeClientName = normStr(client.displayName || client.name);

    let activeTicket = activeDetailTicketId
        ? queueTickets.find(t => t.ticketId === activeDetailTicketId && t.status === 'CALLING')
        : null;

    if (!activeTicket) {
        activeTicket = queueTickets.find(t =>
            t.status === 'CALLING' && (
                (activeClientCode && normStr(t.clientCode) === activeClientCode) ||
                (activeClientName && normStr(t.clientName) === activeClientName)
            )
        ) || null;
    }

    if (!activeTicket) {
        banner.classList.add('hidden');
        return;
    }

    const prio = QUEUE_PRIORITIES[activeTicket.priority] || QUEUE_PRIORITIES.NORMAL;
    const mins = getWaitMinutes(activeTicket.calledAt || activeTicket.createdAt);
    const projs = Array.isArray(activeTicket.projects) && activeTicket.projects.length > 1
        ? activeTicket.projects.map((p, idx) => {
            const isCurrent = state.confirm?.sheetId && p.sheetId === state.confirm.sheetId;
            return `<button type="button" onclick="window.openClientFromQueueTicket('${escapeHtml(activeTicket.ticketId)}', ${idx})" class="px-2 py-0.5 rounded-md text-[9px] font-black uppercase cursor-pointer transition-all ${isCurrent ? 'bg-white text-indigo-900 shadow-xs' : 'bg-indigo-800/70 text-indigo-100 hover:bg-indigo-700'}">Proj ${escapeHtml(p.projectName)}</button>`;
        }).join('')
        : '';

    const waitingCount = queueTickets.filter(t => t.status === 'WAITING').length;

    banner.innerHTML = `
        <div class="bg-indigo-950 text-white px-4 py-3 rounded-2xl shadow-lg border border-indigo-700/70 flex items-center justify-between gap-3 flex-wrap">
            <div class="flex items-center gap-3 flex-wrap min-w-0">
                <span class="px-2.5 py-1 rounded-xl text-xs font-black tracking-wider border ${prio.badgeClass}">${escapeHtml(activeTicket.ticketCode)}</span>
                <div class="min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="text-[11px] font-black uppercase text-white">Em Atendimento • ${escapeHtml(activeTicket.deskName || getOperatorDeskName())}</span>
                        <span class="text-[9.5px] font-bold text-indigo-300">⏱️ ${formatWaitDuration(mins)}</span>
                        ${projs ? `<div class="flex items-center gap-1 ml-1">${projs}</div>` : ''}
                    </div>
                    <p class="text-[9.5px] font-semibold text-indigo-200 truncate">${escapeHtml(activeTicket.clientName)}${activeTicket.priorityReason ? ` • ${escapeHtml(activeTicket.priorityReason)}` : ''}</p>
                </div>
            </div>
            <div class="flex items-center gap-1.5 flex-wrap">
                <button type="button" onclick="window.finishQueueTicket('${escapeHtml(activeTicket.ticketId)}', 'DONE')" class="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-[9.5px] font-black uppercase cursor-pointer transition-all">✅ Concluir</button>
                <button type="button" onclick="window.finishAndCallNextFromClient('${escapeHtml(activeTicket.ticketId)}')" class="px-3 py-1.5 bg-indigo-500 hover:bg-indigo-400 text-white rounded-xl text-[9.5px] font-black uppercase cursor-pointer transition-all">📢 Concluir &amp; Próximo (${waitingCount})</button>
                <button type="button" onclick="window.recallQueueTicket('${escapeHtml(activeTicket.ticketId)}')" class="px-2.5 py-1.5 bg-indigo-900 hover:bg-indigo-800 text-indigo-100 border border-indigo-700 rounded-xl text-[9.5px] font-black cursor-pointer" title="Rechamar">🔁</button>
                <button type="button" onclick="window.printQueueTicket('${escapeHtml(activeTicket.ticketId)}')" class="px-2.5 py-1.5 bg-indigo-900 hover:bg-indigo-800 text-indigo-100 border border-indigo-700 rounded-xl text-[9.5px] font-black cursor-pointer" title="Imprimir Talão">🖨️</button>
            </div>
        </div>
    `;
    banner.classList.remove('hidden');
}

export function setQueueFilter(filterKey) {
    queueFilter = filterKey;
    renderConfirmQueueUI();
}

export function setQueueSearch(val) {
    queueSearch = String(val || '').toLowerCase().trim();
    renderConfirmQueueUI();
}

export function openQueueTVPanel() {
    window.open('/painel-senhas', '_blank');
}

export function openQueueDailyReportModal() {
    const existing = document.getElementById('modal-queue-daily-report');
    if (existing) existing.remove();

    const total = queueTickets.length;
    const done = queueTickets.filter(t => t.status === 'DONE');
    const waiting = queueTickets.filter(t => t.status === 'WAITING');
    const calling = queueTickets.filter(t => t.status === 'CALLING');
    const absent = queueTickets.filter(t => t.status === 'ABSENT');
    const cancelled = queueTickets.filter(t => t.status === 'CANCELLED');

    const withCall = queueTickets.filter(t => t.calledAt && t.createdAt);
    const avgWait = withCall.length > 0
        ? Math.round(withCall.reduce((s, t) => s + getWaitMinutes(t.createdAt, t.calledAt), 0) / withCall.length)
        : 0;

    const withFinish = done.filter(t => t.calledAt && t.finishedAt);
    const avgService = withFinish.length > 0
        ? Math.round(withFinish.reduce((s, t) => s + getWaitMinutes(t.calledAt, t.finishedAt), 0) / withFinish.length)
        : 0;

    // Produtividade por operador
    const byOp = new Map();
    done.forEach(t => {
        const op = t.attendantName || 'Não atribuído';
        if (!byOp.has(op)) byOp.set(op, { name: op, count: 0, totalMins: 0, desk: t.deskName || '—' });
        const row = byOp.get(op);
        row.count += 1;
        if (t.calledAt && t.finishedAt) row.totalMins += getWaitMinutes(t.calledAt, t.finishedAt);
    });
    const opList = Array.from(byOp.values()).sort((a, b) => b.count - a.count);

    // Distribuição por prioridade
    const prioCounts = Object.keys(QUEUE_PRIORITIES).map(k => ({
        ...QUEUE_PRIORITIES[k],
        count: queueTickets.filter(t => t.priority === k).length
    }));

    window._lastQueueDailyReport = {
        dateKey: queueCurrentDateKey || getTodayQueueDateKey(),
        total,
        doneCount: done.length,
        waitingCount: waiting.length,
        callingCount: calling.length,
        absentCount: absent.length,
        cancelledCount: cancelled.length,
        avgWait,
        avgService,
        opList,
        prioCounts
    };

    const modal = document.createElement('div');
    modal.id = 'modal-queue-daily-report';
    modal.className = 'modal-bg fixed inset-0 z-[150] flex items-center justify-center p-4 backdrop-blur-md';
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
    modal.innerHTML = `
        <div class="bg-white w-full max-w-xl max-h-[88vh] rounded-3xl shadow-2xl border border-slate-200 text-slate-900 flex flex-col overflow-hidden scale-in">
            <div class="px-5 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                <div>
                    <h3 class="text-sm font-black uppercase tracking-tight text-slate-900">📊 Relatório de Atendimento do Dia</h3>
                    <p class="text-[10px] font-bold uppercase text-slate-400">Data: ${escapeHtml(window._lastQueueDailyReport.dateKey)}</p>
                </div>
                <button type="button" onclick="document.getElementById('modal-queue-daily-report')?.remove()" class="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-rose-600 font-bold text-xs cursor-pointer">✕</button>
            </div>
            <div class="p-5 overflow-y-auto custom-scrollbar space-y-4">
                <div class="grid grid-cols-3 gap-2.5 text-center">
                    <div class="p-3 rounded-2xl bg-slate-900 text-white">
                        <p class="text-[8.5px] font-black uppercase text-slate-400">Emitidas</p>
                        <p class="text-xl font-black mt-0.5">${total}</p>
                    </div>
                    <div class="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                        <p class="text-[8.5px] font-black uppercase text-emerald-700">Concluídas</p>
                        <p class="text-xl font-black text-emerald-900 mt-0.5">${done.length}</p>
                    </div>
                    <div class="p-3 rounded-2xl bg-amber-50 border border-amber-200">
                        <p class="text-[8.5px] font-black uppercase text-amber-700">Espera / Atend.</p>
                        <p class="text-sm font-black text-amber-900 mt-1">${formatWaitDuration(avgWait)} / ${formatWaitDuration(avgService)}</p>
                    </div>
                </div>

                <div>
                    <h4 class="text-[9.5px] font-black uppercase tracking-widest text-slate-400 mb-2">Produtividade por Operador</h4>
                    <div class="space-y-1.5">
                        ${opList.length > 0 ? opList.map(op => `
                            <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                                <div>
                                    <span class="font-black text-slate-800">${escapeHtml(op.name)}</span>
                                    <span class="text-[9.5px] font-bold text-slate-400 ml-1.5">(${escapeHtml(op.desk)})</span>
                                </div>
                                <div class="flex items-center gap-3">
                                    <span class="text-[10px] font-bold text-slate-500">Média: ${formatWaitDuration(Math.round(op.totalMins / op.count))}</span>
                                    <span class="px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 font-black text-[10px]">${op.count} atendidos</span>
                                </div>
                            </div>
                        `).join('') : '<p class="text-[11px] font-bold text-slate-400 text-center py-3">Nenhum atendimento concluído hoje.</p>'}
                    </div>
                </div>

                <div>
                    <h4 class="text-[9.5px] font-black uppercase tracking-widest text-slate-400 mb-2">Distribuição por Prioridade</h4>
                    <div class="grid grid-cols-2 gap-2">
                        ${prioCounts.map(p => `
                            <div class="flex items-center justify-between p-2.5 rounded-xl border ${p.softClass} text-[10px] font-black uppercase">
                                <span>${escapeHtml(p.label)}</span>
                                <span class="text-xs">${p.count}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>

                <div class="text-[10px] font-bold text-slate-500 flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
                    <span>Em Espera: <strong>${waiting.length}</strong> • Em Atendimento: <strong>${calling.length}</strong></span>
                    <span>Ausentes: <strong>${absent.length}</strong> • Canceladas: <strong>${cancelled.length}</strong></span>
                </div>
            </div>
            <div class="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <button type="button" onclick="window.copyQueueDailyReportWhatsApp()" class="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black uppercase cursor-pointer">📋 Copiar Resumo</button>
                <button type="button" onclick="document.getElementById('modal-queue-daily-report')?.remove()" class="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-[10px] font-black uppercase cursor-pointer">Fechar</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

export async function copyQueueDailyReportWhatsApp() {
    const r = window._lastQueueDailyReport;
    if (!r) return;
    const opLines = r.opList.length > 0
        ? r.opList.map(op => `• *${op.name}*: ${op.count} atendidos (média ${formatWaitDuration(Math.round(op.totalMins / op.count))})`).join('\n')
        : '• Nenhum atendimento concluído';
    const prioLines = r.prioCounts.map(p => `• ${p.label}: *${p.count}*`).join('\n');

    const text = [
        `📊 *RELATÓRIO DE ATENDIMENTO — ${r.dateKey}*`,
        ``,
        `🎫 *Total Senhas:* ${r.total} (Concluídas: ${r.doneCount} | Espera: ${r.waitingCount} | Ausentes: ${r.absentCount})`,
        `⏱️ *Tempo Médio:* Espera ${formatWaitDuration(r.avgWait)} | Atendimento ${formatWaitDuration(r.avgService)}`,
        ``,
        `👤 *PRODUTIVIDADE POR OPERADOR:*`,
        opLines,
        ``,
        `🏷️ *POR PRIORIDADE:*`,
        prioLines
    ].join('\n');

    if (typeof window.copyToClipboard === 'function') {
        await window.copyToClipboard(text, 'Relatório de atendimento copiado!');
    } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        notifyToast('Relatório de atendimento copiado!', 'success');
    }
}

export function printQueueTicket(ticketId) {
    const ticket = queueTickets.find(t => t.ticketId === ticketId);
    if (!ticket) return;

    const prio = QUEUE_PRIORITIES[ticket.priority] || QUEUE_PRIORITIES.NORMAL;
    const orderedWaiting = getOrderedWaitingTickets(queueTickets);
    const posIdx = orderedWaiting.findIndex(t => t.ticketId === ticket.ticketId);
    const posText = posIdx >= 0 ? `${posIdx + 1}º na fila` : (ticket.status === 'CALLING' ? (ticket.deskName || 'EM ATENDIMENTO') : '—');
    const dt = ticket.createdAt ? new Date(ticket.createdAt) : new Date();
    const dateStr = dt.toLocaleDateString('pt-PT');
    const timeStr = dt.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });

    const win = window.open('', '_blank', 'width=360,height=520');
    if (!win) {
        notifyToast('Permita pop-ups no navegador para imprimir o talão.', 'warning');
        return;
    }

    win.document.write(`
        <!DOCTYPE html>
        <html lang="pt">
        <head>
            <meta charset="UTF-8">
            <title>Talão ${escapeHtml(ticket.ticketCode)}</title>
            <style>
                @page { size: 80mm auto; margin: 4mm; }
                body {
                    font-family: 'Segoe UI', Arial, sans-serif;
                    width: 72mm;
                    margin: 0 auto;
                    padding: 6px;
                    color: #000;
                    text-align: center;
                }
                .brand { font-size: 13px; font-weight: 900; letter-spacing: 1px; text-transform: uppercase; }
                .sub { font-size: 9px; text-transform: uppercase; color: #444; margin-top: 2px; }
                .divider { border-top: 1px dashed #000; margin: 10px 0; }
                .prio {
                    display: inline-block;
                    padding: 3px 10px;
                    border: 1.5px solid #000;
                    border-radius: 6px;
                    font-size: 10px;
                    font-weight: 900;
                    text-transform: uppercase;
                    letter-spacing: 0.8px;
                    margin-bottom: 6px;
                }
                .code {
                    font-size: 46px;
                    font-weight: 900;
                    letter-spacing: 2px;
                    line-height: 1.05;
                    margin: 4px 0 8px 0;
                }
                .info { text-align: left; font-size: 11px; line-height: 1.45; }
                .info strong { text-transform: uppercase; }
                .meta { font-size: 10px; color: #333; margin-top: 6px; }
                .footer { font-size: 9.5px; margin-top: 10px; font-weight: 600; }
            </style>
        </head>
        <body>
            <div class="brand">JÚPITER LOGISTICS</div>
            <div class="sub">Atendimento ao Cliente • Confirm</div>
            <div class="divider"></div>
            <div class="prio">${escapeHtml(prio.label)}</div>
            <div class="code">${escapeHtml(ticket.ticketCode)}</div>
            <div class="divider"></div>
            <div class="info">
                <div><strong>Projeto(s):</strong> ${escapeHtml(ticket.projectName || '—')}</div>
                <div><strong>Cliente:</strong> ${escapeHtml(ticket.clientName || '—')}</div>
                ${ticket.clientCode ? `<div><strong>ID Code:</strong> ${escapeHtml(ticket.clientCode)}</div>` : ''}
                ${ticket.deskName ? `<div><strong>Balcão:</strong> ${escapeHtml(ticket.deskName)}</div>` : ''}
                ${ticket.priorityReason ? `<div><strong>Obs:</strong> ${escapeHtml(ticket.priorityReason)}</div>` : ''}
                <div><strong>Situação:</strong> ${escapeHtml(posText)}</div>
            </div>
            <div class="divider"></div>
            <div class="meta">Emitido em ${dateStr} às ${timeStr}</div>
            <div class="footer">Aguarde ser chamado no painel.<br>Obrigado pela preferência!</div>
            <script>
                window.onload = function() {
                    window.print();
                    setTimeout(function() { window.close(); }, 600);
                };
            </script>
        </body>
        </html>
    `);
    win.document.close();
}

export function renderConfirmQueueUI() {
    const waitingOrdered = getOrderedWaitingTickets(queueTickets);
    const calling = queueTickets
        .filter(t => t.status === 'CALLING')
        .sort((a, b) => new Date(b.calledAt || b.createdAt).getTime() - new Date(a.calledAt || a.createdAt).getTime());
    const done = queueTickets
        .filter(t => t.status === 'DONE')
        .sort((a, b) => new Date(b.finishedAt || b.createdAt).getTime() - new Date(a.finishedAt || a.createdAt).getTime());
    const others = queueTickets
        .filter(t => t.status === 'ABSENT' || t.status === 'CANCELLED')
        .sort((a, b) => new Date(b.finishedAt || b.createdAt).getTime() - new Date(a.finishedAt || a.createdAt).getTime());

    const calledTickets = queueTickets.filter(t => t.calledAt && t.createdAt);
    const avgWait = calledTickets.length > 0
        ? Math.round(calledTickets.reduce((s, t) => s + getWaitMinutes(t.createdAt, t.calledAt), 0) / calledTickets.length)
        : (waitingOrdered.length > 0
            ? Math.round(waitingOrdered.reduce((s, t) => s + getWaitMinutes(t.createdAt), 0) / waitingOrdered.length)
            : 0);

    const elWait = document.getElementById('queue-kpi-waiting');
    const elCall = document.getElementById('queue-kpi-calling');
    const elDone = document.getElementById('queue-kpi-done');
    const elAvg = document.getElementById('queue-kpi-avg');
    if (elWait) elWait.innerText = String(waitingOrdered.length);
    if (elCall) elCall.innerText = String(calling.length);
    if (elDone) elDone.innerText = String(done.length);
    if (elAvg) elAvg.innerText = formatWaitDuration(avgWait);

    ['ACTIVE', 'DONE', 'OTHER', 'ALL'].forEach(key => {
        const btn = document.getElementById(`queue-filter-${key}`);
        if (!btn) return;
        if (queueFilter === key) {
            btn.classList.add('bg-black', 'text-white', 'border-black');
            btn.classList.remove('bg-white', 'text-slate-600', 'border-slate-200');
        } else {
            btn.classList.remove('bg-black', 'text-white', 'border-black');
            btn.classList.add('bg-white', 'text-slate-600', 'border-slate-200');
        }
    });

    const nextBtnLabel = document.getElementById('queue-btn-call-next-label');
    if (nextBtnLabel) {
        nextBtnLabel.innerText = waitingOrdered.length > 0
            ? `Chamar Próximo (${waitingOrdered[0].ticketCode})`
            : 'Sem Senhas em Espera';
    }

    const callingWrap = document.getElementById('queue-calling-section');
    const callingList = document.getElementById('queue-calling-list');
    if (callingWrap && callingList) {
        if (calling.length > 0 && (queueFilter === 'ACTIVE' || queueFilter === 'ALL')) {
            callingWrap.classList.remove('hidden');
            callingList.innerHTML = calling.map(t => {
                const prio = QUEUE_PRIORITIES[t.priority] || QUEUE_PRIORITIES.NORMAL;
                const mins = getWaitMinutes(t.calledAt || t.createdAt);
                const projs = Array.isArray(t.projects) && t.projects.length > 1
                    ? t.projects.map((p, i) => `<button type="button" onclick="window.openClientFromQueueTicket('${escapeHtml(t.ticketId)}', ${i})" class="px-2 py-0.5 rounded-md bg-indigo-100 hover:bg-indigo-200 text-indigo-800 text-[9px] font-black uppercase cursor-pointer">P.${escapeHtml(p.projectName)}</button>`).join('')
                    : `<span class="text-[9.5px] font-black text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-md">PROJ ${escapeHtml(t.projectName)}</span>`;

                return `
                    <div class="p-3.5 rounded-2xl border-2 border-indigo-300 bg-indigo-50/60 flex items-center justify-between gap-3 flex-wrap shadow-xs">
                        <div class="flex items-center gap-3 min-w-0">
                            <span class="px-3 py-1.5 rounded-xl text-sm font-black tracking-wider border shadow-xs ${prio.badgeClass}">${escapeHtml(t.ticketCode)}</span>
                            <div class="min-w-0">
                                <div class="flex items-center gap-2 flex-wrap">
                                    <span class="text-xs font-black uppercase text-slate-900">${escapeHtml(t.clientName)}</span>
                                    ${t.clientCode ? `<span class="text-[9.5px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded-md border border-slate-200">${escapeHtml(t.clientCode)}</span>` : ''}
                                    ${projs}
                                    ${t.deskName ? `<span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-md bg-slate-900 text-white">${escapeHtml(t.deskName)}</span>` : ''}
                                </div>
                                <p class="text-[10px] font-bold text-slate-500 mt-0.5">
                                    👤 <strong class="text-slate-800">${escapeHtml(t.attendantName || 'Operador')}</strong> • ${formatWaitDuration(mins)} em atendimento
                                    ${t.priorityReason ? ` • Obs: ${escapeHtml(t.priorityReason)}` : ''}
                                </p>
                            </div>
                        </div>
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <button type="button" onclick="window.openClientFromQueueTicket('${escapeHtml(t.ticketId)}', 0)" class="px-3 py-1.5 bg-slate-900 hover:bg-black text-white rounded-xl text-[9.5px] font-black uppercase cursor-pointer transition-all">📂 Abrir Cliente</button>
                            <button type="button" onclick="window.finishQueueTicket('${escapeHtml(t.ticketId)}', 'DONE')" class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[9.5px] font-black uppercase cursor-pointer transition-all">✅ Concluir</button>
                            <button type="button" onclick="window.recallQueueTicket('${escapeHtml(t.ticketId)}')" class="px-2.5 py-1.5 bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-[9.5px] font-black uppercase cursor-pointer transition-all" title="Rechamar cliente">🔁</button>
                            <button type="button" onclick="window.finishQueueTicket('${escapeHtml(t.ticketId)}', 'ABSENT')" class="px-2.5 py-1.5 bg-white hover:bg-amber-50 text-amber-700 border border-amber-200 rounded-xl text-[9.5px] font-black uppercase cursor-pointer transition-all" title="Marcar Ausente">Ausente</button>
                            <button type="button" onclick="window.printQueueTicket('${escapeHtml(t.ticketId)}')" class="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl text-[9.5px] font-black uppercase cursor-pointer transition-all" title="Imprimir Talão">🖨️</button>
                        </div>
                    </div>
                `;
            }).join('');
        } else {
            callingWrap.classList.add('hidden');
        }
    }

    const listContainer = document.getElementById('queue-main-list');
    if (!listContainer) return;

    let displayItems = [];
    if (queueFilter === 'ACTIVE') displayItems = waitingOrdered;
    else if (queueFilter === 'DONE') displayItems = done;
    else if (queueFilter === 'OTHER') displayItems = others;
    else displayItems = [...waitingOrdered, ...calling, ...done, ...others];

    if (queueSearch) {
        displayItems = displayItems.filter(t =>
            String(t.ticketCode || '').toLowerCase().includes(queueSearch) ||
            String(t.clientName || '').toLowerCase().includes(queueSearch) ||
            String(t.clientCode || '').toLowerCase().includes(queueSearch) ||
            String(t.projectName || '').toLowerCase().includes(queueSearch)
        );
    }

    if (displayItems.length === 0) {
        listContainer.innerHTML = `
            <div class="py-12 text-center bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
                <p class="text-xs font-black uppercase text-slate-400">Nenhuma senha encontrada nesta vista.</p>
                <p class="text-[10px] font-semibold text-slate-400 mt-1">Pesquise o cliente acima para emitir uma nova senha.</p>
            </div>
        `;
        return;
    }

    listContainer.innerHTML = displayItems.map((t, idx) => {
        const prio = QUEUE_PRIORITIES[t.priority] || QUEUE_PRIORITIES.NORMAL;
        const isWaiting = t.status === 'WAITING';
        const waitMins = isWaiting
            ? getWaitMinutes(t.createdAt)
            : getWaitMinutes(t.createdAt, t.calledAt || t.finishedAt || null);
        const isOverSla = isWaiting && waitMins >= SLA_ALERT_MINUTES;
        const posBadge = isWaiting
            ? (idx === 0
                ? `<span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-600 text-white">PRÓXIMO #1</span>`
                : `<span class="text-[9px] font-black text-slate-400">#${idx + 1}</span>`)
            : `<span class="text-[9px] font-black uppercase px-2 py-0.5 rounded-md ${t.status === 'DONE' ? 'bg-emerald-100 text-emerald-800' : (t.status === 'CALLING' ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-200 text-slate-600')}">${t.status === 'DONE' ? 'CONCLUÍDO' : (t.status === 'CALLING' ? 'EM ATENDIMENTO' : (t.status === 'ABSENT' ? 'AUSENTE' : 'CANCELADO'))}</span>`;

        const fairnessTag = t._promotedByFairness
            ? `<span class="text-[8.5px] font-black uppercase px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 border border-blue-200" title="Promovido pela alternância justa 2:1">⚖️ 2:1</span>`
            : '';

        const assignInfo = typeof window.getProjectAssignment === 'function'
            ? window.getProjectAssignment(t.projectId || t.sheetId)
            : null;
        const ownerPill = assignInfo && (assignInfo.ownerName || assignInfo.groupName)
            ? `<span class="text-[8.5px] font-black uppercase px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200" title="Responsável do Contentor">👤 ${escapeHtml((assignInfo.ownerName || assignInfo.groupName).split(' ')[0])}</span>`
            : '';

        return `
            <div class="p-3 rounded-2xl border ${isOverSla ? 'border-rose-300 bg-rose-50/40' : prio.ringClass} flex items-center justify-between gap-3 flex-wrap transition-all hover:shadow-xs">
                <div class="flex items-center gap-3 min-w-0 flex-1">
                    <div class="flex flex-col items-center justify-center min-w-[68px]">
                        <span class="px-2.5 py-1 rounded-xl text-xs font-black tracking-wider border ${prio.badgeClass}">${escapeHtml(t.ticketCode)}</span>
                        <span class="text-[8px] font-black uppercase mt-1 text-slate-500">${escapeHtml(prio.shortLabel)}</span>
                    </div>
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2 flex-wrap">
                            ${posBadge}
                            ${fairnessTag}
                            <span class="text-xs font-black uppercase text-slate-900 truncate">${escapeHtml(t.clientName)}</span>
                            ${t.clientCode ? `<span class="text-[9.5px] font-bold text-slate-500">${escapeHtml(t.clientCode)}</span>` : ''}
                            <span class="text-[9px] font-black text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-md">PROJ ${escapeHtml(t.projectName)}</span>
                            ${ownerPill}
                            ${t.deskName ? `<span class="text-[8.5px] font-black uppercase px-1.5 py-0.5 rounded bg-slate-800 text-white">${escapeHtml(t.deskName)}</span>` : ''}
                            ${t.clientStatus ? `<span class="text-[8.5px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">${escapeHtml(t.clientStatus)}</span>` : ''}
                        </div>
                        <div class="flex items-center gap-3 mt-1 text-[9.5px] font-bold text-slate-400 flex-wrap">
                            <span class="${isOverSla ? 'text-rose-600 font-black animate-pulse' : ''}">⏱️ Espera: ${formatWaitDuration(waitMins)}${isOverSla ? ' ⚠️' : ''}</span>
                            ${t.priorityReason ? `<span class="text-slate-600">📝 ${escapeHtml(t.priorityReason)}</span>` : ''}
                            ${t.attendantName ? `<span>👤 ${escapeHtml(t.attendantName)}</span>` : ''}
                        </div>
                    </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0 flex-wrap">
                    ${isWaiting ? `
                        <button type="button" onclick="window.callSpecificQueueTicket('${escapeHtml(t.ticketId)}')" class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[9.5px] font-black uppercase cursor-pointer transition-all shadow-xs">📢 Chamar</button>
                    ` : ''}
                    ${(t.status === 'ABSENT' || t.status === 'CANCELLED') ? `
                        <button type="button" onclick="window.requeueTicket('${escapeHtml(t.ticketId)}')" class="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-[9.5px] font-black uppercase cursor-pointer transition-all">↩️ Voltar à Fila</button>
                    ` : ''}
                    <button type="button" onclick="window.openClientFromQueueTicket('${escapeHtml(t.ticketId)}', 0)" class="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-[9.5px] font-black uppercase cursor-pointer transition-all" title="Abrir ficha do cliente">📂</button>
                    <button type="button" onclick="window.printQueueTicket('${escapeHtml(t.ticketId)}')" class="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-[9.5px] font-black uppercase cursor-pointer transition-all" title="Imprimir Talão">🖨️</button>
                    ${isWaiting ? `
                        <button type="button" onclick="window.finishQueueTicket('${escapeHtml(t.ticketId)}', 'CANCELLED')" class="px-2 py-1.5 bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 rounded-xl text-[9.5px] font-black cursor-pointer transition-all" title="Cancelar senha">✕</button>
                    ` : ''}
                </div>
            </div>
        `;
    }).join('');
}

// Exposição global
window.initConfirmQueue = initConfirmQueue;
window.stopConfirmQueue = stopConfirmQueue;
window.refreshConfirmQueueCountBadge = refreshConfirmQueueCountBadge;
window.syncActiveQueueBannerInClientDetail = syncActiveQueueBannerInClientDetail;
window.setOperatorDeskName = setOperatorDeskName;
window.onQueueProjectChange = onQueueProjectChange;
window.onQueueClientSearchInput = onQueueClientSearchInput;
window.selectQueueClientGroup = selectQueueClientGroup;
window.toggleQueueSelectedProject = toggleQueueSelectedProject;
window.submitIssueQueueTicket = submitIssueQueueTicket;
window.callNextQueueTicket = callNextQueueTicket;
window.callSpecificQueueTicket = callSpecificQueueTicket;
window.recallQueueTicket = recallQueueTicket;
window.finishQueueTicket = finishQueueTicket;
window.finishAndCallNextFromClient = finishAndCallNextFromClient;
window.requeueTicket = requeueTicket;
window.openClientFromQueueTicket = openClientFromQueueTicket;
window.setQueueFilter = setQueueFilter;
window.setQueueSearch = setQueueSearch;
window.openQueueTVPanel = openQueueTVPanel;
window.toggleQueueVoice = toggleQueueVoice;
window.speakQueueAnnouncement = speakQueueAnnouncement;
window.openQueueDailyReportModal = openQueueDailyReportModal;
window.copyQueueDailyReportWhatsApp = copyQueueDailyReportWhatsApp;
window.printQueueTicket = printQueueTicket;

if (typeof document !== 'undefined') {
    document.addEventListener('click', (e) => {
        const target = e.target && typeof e.target.closest === 'function' ? e.target : null;
        if (target && !target.closest('#queue-issue-client-search') && !target.closest('#queue-client-search-results')) {
            const qRes = document.getElementById('queue-client-search-results');
            if (qRes) qRes.classList.add('hidden');
        }
    });
}
