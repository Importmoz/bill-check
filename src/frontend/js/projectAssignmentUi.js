/**
 * Módulo de Atribuição de Utilizadores & Grupos de Equipa por Contentor (CONFIRM)
 * Regras:
 * - Contentores sem atribuição: visíveis e editáveis para todos
 * - Antes da descarga confirmada: todos veem, mas apenas ADMIN, Responsável ou Membro do Grupo atribuído pode editar (Modo B)
 * - Após descarga confirmada: todos veem e podem editar normalmente (Modo C)
 */
import {
    state,
    pb,
    getSettingsUsers,
    listConfirmTeamGroups,
    saveConfirmTeamGroups,
    listProjectAssignments,
    saveProjectAssignment,
    listCoverageRequests,
    saveCoverageRequest,
    subscribeGovernanceEvents
} from './api.js';
import { hasValidDischargeDate } from './warehouseStorage.js?v=20261112_01';

let cachedUsersList = [];
let governanceRealtimeStarted = false;

function playAdminAlertChime() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        [880, 1174.66].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + i * 0.12);
            gain.gain.setValueAtTime(0.08, now + i * 0.12);
            gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.22);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + i * 0.12);
            osc.stop(now + i * 0.12 + 0.24);
        });
    } catch (_) {}
}

function handleGovernanceRealtimeEvent(rec) {
    if (!rec || !rec.type) return;
    if (!state.confirm) state.confirm = {};
    const payload = rec.payload || {};
    const myUserId = pb.authStore.model?.id || '';
    const isFromOtherUser = rec.user && rec.user !== myUserId;

    if (rec.type === 'TEAM_GROUPS_SAVE' && Array.isArray(payload.groups)) {
        state.confirm.teamGroups = payload.groups;
        populateAssignmentFilterSelect();
        applyProjectAccessBannerUI();
        if (document.getElementById('modal-confirm-team-groups')) {
            renderTeamGroupsModal(null);
        }
        const dash = document.getElementById('view-confirm-dashboard');
        if (dash && !dash.classList.contains('hidden') && typeof window.ui?.renderConfirmProjects === 'function') {
            window.ui.renderConfirmProjects(state.confirm.projects || [], false);
        }
        return;
    }

    if (rec.type === 'PROJECT_ASSIGNMENT_SAVE' && (payload.projectId || payload.sheetId)) {
        if (!state.confirm.projectAssignments) state.confirm.projectAssignments = {};
        const prevAssign = (payload.projectId && state.confirm.projectAssignments[payload.projectId]) ||
            (payload.sheetId && state.confirm.projectAssignments[`sheet:${payload.sheetId}`]) || null;

        if (payload.projectId) state.confirm.projectAssignments[payload.projectId] = payload;
        if (payload.sheetId) state.confirm.projectAssignments[`sheet:${payload.sheetId}`] = payload;

        const isViewingThisProject = (state.confirm.projectId && payload.projectId === state.confirm.projectId) ||
            (state.confirm.sheetId && payload.sheetId === state.confirm.sheetId);

        if (isViewingThisProject) {
            applyProjectAccessBannerUI();
            if (isFromOtherUser) {
                if (payload.groupCoverageApproved && !prevAssign?.groupCoverageApproved) {
                    notifyToast(`🔓 Cobertura do grupo ${payload.groupName || ''} autorizada por ${payload.coverageApprovedBy || 'Admin'}!`, 'success');
                } else if (!payload.groupCoverageApproved && prevAssign?.groupCoverageApproved) {
                    notifyToast(`🔒 Cobertura do grupo revogada pelo Administrador.`, 'warning');
                }
            }
        }

        if (document.getElementById('modal-confirm-coverage-requests')) {
            renderCoverageRequestsModal();
        }
        const dash = document.getElementById('view-confirm-dashboard');
        if (dash && !dash.classList.contains('hidden') && typeof window.ui?.renderConfirmProjects === 'function') {
            window.ui.renderConfirmProjects(state.confirm.projects || [], false);
        }
        return;
    }

    if (rec.type === 'COVERAGE_REQUEST_SAVE' && payload.id) {
        const list = Array.isArray(state.confirm.coverageRequests) ? [...state.confirm.coverageRequests] : [];
        const idx = list.findIndex(r => r.id === payload.id);
        if (idx !== -1) list[idx] = payload;
        else list.unshift(payload);
        state.confirm.coverageRequests = list;

        updateCoverageRequestsBadgeUI();
        applyProjectAccessBannerUI();

        if (isFromOtherUser && payload.status === 'PENDING' && isAdminUser()) {
            playAdminAlertChime();
            notifyToast(`🔔 Novo pedido de cobertura: ${payload.projectName || 'Contentor'} (${payload.requestedByName})`, 'warning');
        } else if (isFromOtherUser && payload.requestedById === myUserId && payload.status === 'REJECTED') {
            notifyToast(`❌ O seu pedido de cobertura para ${payload.projectName || 'o contentor'} foi rejeitado pelo Admin.`, 'warning');
        }

        if (document.getElementById('modal-confirm-coverage-requests')) {
            renderCoverageRequestsModal();
        }
    }
}

export async function initGovernanceRealtime() {
    if (governanceRealtimeStarted) return;
    governanceRealtimeStarted = true;
    await subscribeGovernanceEvents(handleGovernanceRealtimeEvent);
}

function notifyToast(msg, type = 'info') {
    if (typeof window.ui?.toast === 'function') window.ui.toast(msg, type);
    else if (typeof window.toast === 'function') window.toast(msg, type);
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function isAdminUser() {
    return (pb.authStore.model?.role || 'USER').toUpperCase() === 'ADMIN';
}

export async function loadProjectAssignmentsAndTeams() {
    if (!state.confirm) state.confirm = {};
    if (!state.confirm.assignmentFilter) {
        state.confirm.assignmentFilter = isAdminUser() ? 'ALL' : 'MINE';
    }
    const [groups, assignments, coverageRequests] = await Promise.all([
        listConfirmTeamGroups(),
        listProjectAssignments(),
        listCoverageRequests()
    ]);

    try {
        cachedUsersList = await getSettingsUsers();
    } catch (_) {
        cachedUsersList = cachedUsersList || [];
    }

    // Mostrar/ocultar botões de gestão de grupos e pedidos de cobertura (apenas ADMIN)
    const btnTeams = document.getElementById('btn-confirm-team-groups');
    if (btnTeams) {
        btnTeams.classList.toggle('hidden', !isAdminUser());
    }
    updateCoverageRequestsBadgeUI();

    populateAssignmentFilterSelect();
    initGovernanceRealtime();
    return { groups, assignments, coverageRequests, users: cachedUsersList };
}

export function updateCoverageRequestsBadgeUI() {
    const btn = document.getElementById('btn-confirm-coverage-requests');
    const badge = document.getElementById('badge-confirm-coverage-count');
    if (!btn) return;
    if (!isAdminUser()) {
        btn.classList.add('hidden');
        return;
    }
    const pendingCount = (state.confirm?.coverageRequests || []).filter(r => r.status === 'PENDING').length;
    if (pendingCount > 0) {
        btn.classList.remove('hidden');
        if (badge) {
            badge.textContent = String(pendingCount);
            badge.classList.remove('hidden');
        }
    } else {
        btn.classList.add('hidden');
        if (badge) {
            badge.textContent = '0';
            badge.classList.add('hidden');
        }
    }
}

export function getProjectAssignment(projectOrId) {
    const map = state.confirm?.projectAssignments || {};
    if (!projectOrId) return null;
    if (typeof projectOrId === 'string') {
        return map[projectOrId] || map[`sheet:${projectOrId}`] || null;
    }
    const byId = projectOrId.id ? map[projectOrId.id] : null;
    if (byId) return byId;
    const sId = projectOrId.sheetId || projectOrId.sheet_id;
    return sId ? (map[`sheet:${sId}`] || null) : null;
}

export function getTeamGroupById(groupId) {
    if (!groupId) return null;
    const groups = state.confirm?.teamGroups || [];
    return groups.find(g => g.id === groupId) || null;
}

export function isProjectAssignedToCurrentUser(projectOrId) {
    const userId = pb.authStore.model?.id || '';
    if (!userId) return false;
    const assign = getProjectAssignment(projectOrId);
    if (!assign || (!assign.ownerId && !assign.groupId)) return false;
    if (assign.ownerId && assign.ownerId === userId) return true;
    if (assign.groupId && assign.groupCoverageApproved === true) {
        const grp = getTeamGroupById(assign.groupId);
        if (grp && Array.isArray(grp.memberIds) && grp.memberIds.includes(userId)) {
            return true;
        }
    }
    return false;
}

/**
 * Avalia se o utilizador atual pode editar o projeto/contentor.
 * - ADMIN: sempre permitido
 * - Sem responsável nem grupo: permitido (contentores livres/antigos)
 * - Com data de descarga confirmada: permitido para todos (Modo C)
 * - Antes da descarga confirmada: apenas Responsável ou Membro do Grupo (Modo B)
 */
export function canCurrentUserEditProject(projectOrNull = null, dischargeDateOverride = null) {
    if (isAdminUser()) {
        return { allowed: true, reason: 'ADMIN', assignment: getProjectAssignment(projectOrNull || state.confirm?.projectId || state.confirm?.sheetId) };
    }

    const target = projectOrNull || state.confirm?.projects?.find(p => p.id === state.confirm?.projectId || p.sheetId === state.confirm?.sheetId) || state.confirm?.sheetId;
    const assignment = getProjectAssignment(target);

    if (!assignment || (!assignment.ownerId && !assignment.groupId)) {
        return { allowed: true, reason: 'UNASSIGNED', assignment: null };
    }

    const dDate = dischargeDateOverride !== null
        ? dischargeDateOverride
        : (typeof target === 'object' && target ? (target.dischargeDate || target.discharge_date || state.confirm?.dischargeDate) : state.confirm?.dischargeDate);

    if (hasValidDischargeDate(dDate)) {
        return { allowed: true, reason: 'DISCHARGED', assignment };
    }

    const userId = pb.authStore.model?.id || '';
    if (assignment.ownerId && assignment.ownerId === userId) {
        return { allowed: true, reason: 'OWNER', assignment };
    }

    if (assignment.groupId) {
        const grp = getTeamGroupById(assignment.groupId);
        if (grp && Array.isArray(grp.memberIds) && grp.memberIds.includes(userId)) {
            if (assignment.groupCoverageApproved === true) {
                return { allowed: true, reason: 'GROUP_COVERAGE_APPROVED', assignment, isGroupMember: true };
            }
            return { allowed: false, reason: 'GROUP_NEEDS_ADMIN_APPROVAL', assignment, isGroupMember: true };
        }
    }

    return { allowed: false, reason: 'READ_ONLY_BEFORE_DISCHARGE', assignment, isGroupMember: false };
}

export function requireProjectEditPermission(actionLabel = 'editar este contentor') {
    const check = canCurrentUserEditProject();
    if (check.allowed) return true;
    const ownerTxt = check.assignment?.ownerName || 'outro utilizador';
    const grpTxt = check.assignment?.groupName ? ` (Grupo: ${check.assignment.groupName})` : '';
    if (check.reason === 'GROUP_NEEDS_ADMIN_APPROVAL') {
        notifyToast(`🔒 Cobertura Não Autorizada: Este contentor pertence a ${ownerTxt}${grpTxt}. Solicite autorização ao Administrador para preencher em cobertura.`, 'warning');
        return false;
    }
    notifyToast(`🔒 Modo Consulta: Este contentor ainda não foi descarregado e está atribuído a ${ownerTxt}${grpTxt}. Não tem permissão para ${actionLabel}.`, 'warning');
    return false;
}

export function getProjectAssignmentBadgeHtml(project, compact = false) {
    const assign = getProjectAssignment(project);
    if (!assign || (!assign.ownerName && !assign.groupName)) return '';

    const isMine = isProjectAssignedToCurrentUser(project);
    const hasDischarge = hasValidDischargeDate(project?.dischargeDate || project?.discharge_date || '');
    const cls = isMine
        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
        : (hasDischarge ? 'bg-slate-100 text-slate-600 border-slate-200' : 'bg-amber-50 text-amber-800 border-amber-200');

    const lockIcon = (!isAdminUser() && !isMine && !hasDischarge) ? '🔒 ' : '';
    const shortOwner = assign.ownerName ? assign.ownerName.split(' ')[0] : '';
    const grpLabel = assign.groupName ? (shortOwner ? ` • ${assign.groupName}` : assign.groupName) : '';

    if (compact) {
        return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[8px] font-black uppercase truncate max-w-full ${cls}" title="Responsável: ${escapeHtml(assign.ownerName || '—')}${assign.groupName ? ' | Grupo: ' + escapeHtml(assign.groupName) : ''}">${lockIcon}👤 ${escapeHtml(shortOwner || assign.groupName)}${assign.groupName && shortOwner ? ` (${escapeHtml(assign.groupName)})` : ''}</span>`;
    }

    return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[9px] font-black uppercase ${cls}" title="Responsável: ${escapeHtml(assign.ownerName || '—')}${assign.groupName ? ' | Grupo: ' + escapeHtml(assign.groupName) : ''}">${lockIcon}👤 ${escapeHtml(shortOwner || 'Grupo')}${escapeHtml(grpLabel)}</span>`;
}

export function toggleAssignmentFilterDropdown(event) {
    if (event) {
        event.stopPropagation();
        event.preventDefault();
    }
    const list = document.getElementById('list-assignment-filter-dropdown');
    const arrow = document.getElementById('arrow-assignment-filter');
    if (!list) return;
    const isClosed = list.classList.contains('hidden');
    if (isClosed) {
        list.classList.remove('hidden');
        if (arrow) arrow.classList.add('rotate-180');
    } else {
        list.classList.add('hidden');
        if (arrow) arrow.classList.remove('rotate-180');
    }
}

export function closeAssignmentFilterDropdown() {
    const list = document.getElementById('list-assignment-filter-dropdown');
    const arrow = document.getElementById('arrow-assignment-filter');
    if (list) list.classList.add('hidden');
    if (arrow) arrow.classList.remove('rotate-180');
}

export function selectAssignmentFilterOption(val) {
    const sel = document.getElementById('select-confirm-assignment-filter');
    if (sel) sel.value = val;
    setConfirmAssignmentFilter(val);
    populateAssignmentFilterSelect();
    closeAssignmentFilterDropdown();
}

export function populateAssignmentFilterSelect() {
    const sel = document.getElementById('select-confirm-assignment-filter');
    const listEl = document.getElementById('list-assignment-filter-dropdown');
    const labelEl = document.getElementById('label-assignment-filter');
    if (!sel && !listEl) return;

    const admin = isAdminUser();
    const myUserId = pb.authStore.model?.id || '';
    const defaultFilter = admin ? 'ALL' : 'MINE';
    const prev = state.confirm?.assignmentFilter || defaultFilter;
    const groups = state.confirm?.teamGroups || [];
    const users = cachedUsersList || [];

    const mainItems = admin
        ? [
            { value: 'ALL', label: '👥 TODOS' },
            { value: 'MINE', label: '⭐ MEUS' },
            { value: 'UNASSIGNED', label: '🔓 LIVRES' }
        ]
        : [
            { value: 'MINE', label: '⭐ MEUS' },
            { value: 'UNASSIGNED', label: '🔓 LIVRES' }
        ];

    const visibleGroups = admin
        ? groups
        : groups.filter(g => Array.isArray(g.memberIds) && g.memberIds.includes(myUserId));

    const groupItems = visibleGroups.map(g => ({
        value: `GROUP:${g.id}`,
        label: `👥 ${String(g.name || '').toUpperCase()}`
    }));

    const userItems = admin
        ? users.map(u => {
            const fullName = String(u.name || u.email || u.id).trim();
            const firstName = fullName.includes('@') ? fullName.split('@')[0] : fullName.split(/\s+/)[0];
            return {
                value: `USER:${u.id}`,
                label: `👤 ${firstName.toUpperCase()}`
            };
        })
        : [];

    const allItems = [...mainItems, ...groupItems, ...userItems];
    const activeVal = allItems.some(i => i.value === prev) ? prev : defaultFilter;
    if (state.confirm) state.confirm.assignmentFilter = activeVal;

    // Sincronizar <select> oculto
    if (sel) {
        sel.innerHTML = allItems.map(i => `<option value="${escapeHtml(i.value)}">${escapeHtml(i.label)}</option>`).join('');
        sel.value = activeVal;
    }

    // Atualizar texto do botão principal
    const activeItem = allItems.find(i => i.value === activeVal) || mainItems[0];
    if (labelEl && activeItem) {
        labelEl.textContent = activeItem.label;
    }

    // Renderizar menu flutuante curvo
    if (listEl) {
        const renderItemBtn = (item) => {
            const isActive = item.value === activeVal;
            const cls = isActive
                ? 'bg-indigo-50 text-indigo-700 font-black'
                : 'text-slate-700 font-bold hover:bg-slate-100';
            return `
                <button type="button" onclick="window.selectAssignmentFilterOption('${escapeHtml(item.value)}')"
                    class="w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-3 whitespace-nowrap transition-colors cursor-pointer ${cls}">
                    <span>${escapeHtml(item.label)}</span>
                    ${isActive ? '<span class="w-1.5 h-1.5 rounded-full bg-indigo-600 shrink-0"></span>' : ''}
                </button>
            `;
        };

        let menuHtml = `<div class="max-h-72 overflow-y-auto custom-scrollbar space-y-0.5 px-0.5">`;
        menuHtml += mainItems.map(renderItemBtn).join('');

        if (groupItems.length > 0) {
            menuHtml += `
                <div class="px-2.5 pt-2.5 pb-1 text-[8px] font-black text-slate-400 uppercase tracking-widest flex items-center justify-between border-t border-slate-100 mt-1">
                    <span>${admin ? 'Grupos' : 'Grupo'}</span>
                    <span class="w-1.5 h-1.5 rounded-full bg-indigo-400"></span>
                </div>
            `;
            menuHtml += groupItems.map(renderItemBtn).join('');
        }

        if (userItems.length > 0) {
            menuHtml += `
                <div class="px-2.5 pt-2.5 pb-1 text-[8px] font-black text-slate-400 uppercase tracking-widest flex items-center justify-between border-t border-slate-100 mt-1">
                    <span>Utilizadores</span>
                    <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                </div>
            `;
            menuHtml += userItems.map(renderItemBtn).join('');
        }

        menuHtml += `</div>`;
        listEl.innerHTML = menuHtml;
    }
}

if (typeof document !== 'undefined' && !window._assignmentFilterOutsideClickBound) {
    window._assignmentFilterOutsideClickBound = true;
    document.addEventListener('click', (e) => {
        if (!e.target?.closest?.('#dropdown-assignment-filter-wrapper')) {
            closeAssignmentFilterDropdown();
        }
    });
}

export function setConfirmAssignmentFilter(val) {
    if (!state.confirm) state.confirm = {};
    state.confirm.assignmentFilter = val || (isAdminUser() ? 'ALL' : 'MINE');
    state.confirm.projectPage = 1;
    const searchVal = (document.getElementById('input-confirm-project-search')?.value || '').trim();
    if (searchVal && typeof window.handleConfirmProjectSearch === 'function') {
        window.handleConfirmProjectSearch();
    } else if (typeof window.ui?.renderConfirmProjects === 'function') {
        window.ui.renderConfirmProjects(state.confirm.projects || [], true);
    }
}

export function filterProjectsByAssignment(projects) {
    const defaultFilter = isAdminUser() ? 'ALL' : 'MINE';
    const filter = state.confirm?.assignmentFilter || defaultFilter;
    if (!filter || filter === 'ALL') return projects;

    return (projects || []).filter(p => {
        const assign = getProjectAssignment(p);
        if (filter === 'MINE') {
            return isProjectAssignedToCurrentUser(p);
        }
        if (filter === 'UNASSIGNED') {
            return !assign || (!assign.ownerId && !assign.groupId);
        }
        if (filter.startsWith('GROUP:')) {
            const gid = filter.slice(6);
            return assign && assign.groupId === gid;
        }
        if (filter.startsWith('USER:')) {
            const uid = filter.slice(5);
            return Boolean(assign && assign.ownerId === uid);
        }
        return true;
    });
}

/**
 * Atualiza banners de Modo Consulta e badge do responsável dentro do Projeto e do Detalhe do Cliente
 */
export function applyProjectAccessBannerUI() {
    const check = canCurrentUserEditProject();
    const assign = check.assignment;

    // 1. Badge no topo do projeto (view-confirm-table) — 1 linha compacta com primeiro nome
    const tableBadge = document.getElementById('confirm-project-owner-badge');
    if (tableBadge) {
        if (assign && (assign.ownerName || assign.groupName)) {
            const firstOwner = assign.ownerName ? String(assign.ownerName).trim().split(/\s+/)[0] : '';
            const txt = [firstOwner ? `👤 ${firstOwner}` : '', assign.groupName ? assign.groupName : ''].filter(Boolean).join(' • ');
            tableBadge.innerText = txt;
            tableBadge.title = `Responsável: ${assign.ownerName || '—'}${assign.groupName ? ' | Grupo: ' + assign.groupName : ''}`;
            tableBadge.classList.remove('hidden');
        } else {
            tableBadge.classList.add('hidden');
        }
    }

    // 2. Banners de Modo Consulta / Cobertura (view-confirm-table e view-confirm-client-detail)
    const activeProjId = state.confirm?.projectId || assign?.projectId || '';
    const activeSheetId = state.confirm?.sheetId || assign?.sheetId || '';
    const hasDischarge = hasValidDischargeDate(state.confirm?.dischargeDate || '');
    const pendingReq = (state.confirm?.coverageRequests || []).find(r =>
        r.status === 'PENDING' &&
        ((activeProjId && r.projectId === activeProjId) || (activeSheetId && r.sheetId === activeSheetId))
    );

    // Botão compacto "📩 Cobertura" no topo (apenas para o Responsável Principal antes da descarga)
    const btnOwnerCov = document.getElementById('btn-owner-request-coverage');
    if (btnOwnerCov) {
        if (check.reason === 'OWNER' && assign?.groupId && !hasDischarge && !assign.groupCoverageApproved) {
            btnOwnerCov.classList.remove('hidden');
            if (pendingReq) {
                btnOwnerCov.disabled = true;
                btnOwnerCov.innerHTML = '<span>⏳</span><span>Pendente</span>';
                btnOwnerCov.className = 'h-9 inline-flex items-center gap-1 px-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-black uppercase tracking-wider cursor-default whitespace-nowrap shrink-0';
                btnOwnerCov.title = 'Pedido de cobertura pendente de aprovação do Administrador';
            } else {
                btnOwnerCov.disabled = false;
                btnOwnerCov.innerHTML = '<span>📩</span><span>Cobertura</span>';
                btnOwnerCov.className = 'h-9 inline-flex items-center gap-1 px-3 rounded-xl bg-white hover:bg-indigo-50 border border-indigo-200 hover:border-indigo-400 text-indigo-700 text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0';
                btnOwnerCov.title = 'Solicitar autorização ao Admin para o seu grupo preencher este contentor';
            }
        } else {
            btnOwnerCov.classList.add('hidden');
        }
    }

    ['confirm-table-readonly-banner', 'confirm-detail-readonly-banner'].forEach(id => {
        const banner = document.getElementById(id);
        if (!banner) return;

        if (!check.allowed) {
            const ownerTxt = assign?.ownerName || 'outro operador';
            const grpTxt = assign?.groupName ? ` • Grupo: <strong>${escapeHtml(assign.groupName)}</strong>` : '';
            if (check.reason === 'GROUP_NEEDS_ADMIN_APPROVAL') {
                const pendingBadgeHtml = pendingReq
                    ? `<span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 border border-amber-300 text-amber-900 font-black text-[10px] uppercase shrink-0">⏳ Pedido de Cobertura Pendente (Aguardando Admin)</span>`
                    : '';
                banner.innerHTML = `
                    <div class="bg-amber-50 border border-amber-300 text-amber-900 px-4 py-2.5 rounded-2xl flex items-center justify-between gap-3 flex-wrap text-[11px] shadow-xs">
                        <div class="flex items-center gap-2">
                            <span class="text-base">🔒</span>
                            <span><strong>Modo Consulta (Aguardando Autorização do Admin):</strong> Este contentor pertence a <strong>${escapeHtml(ownerTxt)}</strong>${grpTxt}. Apenas o <strong>Responsável Principal</strong> pode solicitar cobertura ao Administrador antes da descarga.</span>
                        </div>
                        ${pendingBadgeHtml}
                    </div>
                `;
            } else {
                banner.innerHTML = `
                    <div class="bg-amber-50 border border-amber-300 text-amber-900 px-4 py-2.5 rounded-2xl flex items-center justify-between gap-3 flex-wrap text-[11px] shadow-xs">
                        <div class="flex items-center gap-2">
                            <span class="text-base">🔒</span>
                            <span><strong>Modo Consulta (Aguardando Descarga):</strong> Este contentor está atribuído a <strong>${escapeHtml(ownerTxt)}</strong>${grpTxt}. A edição será liberada para todos após confirmação da descarga.</span>
                        </div>
                    </div>
                `;
            }
            banner.classList.remove('hidden');
        } else if (assign && assign.groupId && !hasDischarge && assign.groupCoverageApproved) {
            const reasonTxt = assign.coverageReason ? ` — Motivo: <strong>${escapeHtml(assign.coverageReason)}</strong>` : '';
            const revokeBtn = isAdminUser()
                ? `<button type="button" onclick="window.revokeProjectCoverage('${escapeHtml(assign.projectId || activeProjId)}')" class="px-3 py-1 bg-white border border-emerald-300 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 text-emerald-800 rounded-xl font-black text-[9.5px] uppercase cursor-pointer transition-all shrink-0">🔒 Revogar Cobertura</button>`
                : '';
            banner.innerHTML = `
                <div class="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2 rounded-2xl flex items-center justify-between gap-3 flex-wrap text-[11px] shadow-xs">
                    <div class="flex items-center gap-2">
                        <span class="text-sm">🔓</span>
                        <span><strong>Cobertura do Grupo (${escapeHtml(assign.groupName || 'Grupo')}) Autorizada</strong> por <strong>${escapeHtml(assign.coverageApprovedBy || 'Admin')}</strong>${reasonTxt}.</span>
                    </div>
                    ${revokeBtn}
                </div>
            `;
            banner.classList.remove('hidden');
        } else {
            banner.classList.add('hidden');
            banner.innerHTML = '';
        }
    });

    // 3. Desativar botão Adicionar Suportes e Ações em Massa quando em Modo Consulta
    const btnUpload = document.getElementById('btn-trigger-confirm-drive-upload');
    if (btnUpload) {
        if (!check.allowed) {
            btnUpload.disabled = true;
            btnUpload.classList.add('opacity-40', 'cursor-not-allowed');
            btnUpload.title = 'Modo Consulta: apenas o responsável ou membros do grupo podem carregar suportes antes da descarga';
        } else {
            btnUpload.disabled = false;
            btnUpload.classList.remove('opacity-40', 'cursor-not-allowed');
            btnUpload.title = 'Adicionar Documentos de Suporte';
        }
    }

    const btnBulk = document.getElementById('btn-toggle-bulk-actions');
    if (btnBulk) {
        if (!check.allowed) {
            btnBulk.disabled = true;
            btnBulk.classList.add('opacity-40', 'cursor-not-allowed');
        } else {
            btnBulk.disabled = false;
            btnBulk.classList.remove('opacity-40', 'cursor-not-allowed');
        }
    }
}

/**
 * Popup Rápido de Atribuição de Responsável & Grupo para um Contentor (Apenas ADMIN)
 */
export async function openQuickAssignProjectModal(projectId) {
    if (!isAdminUser()) {
        notifyToast('Apenas Administradores podem atribuir utilizadores a contentores.', 'error');
        return;
    }

    if (!cachedUsersList || cachedUsersList.length === 0) {
        await loadProjectAssignmentsAndTeams();
    }

    const proj = (state.confirm?.projects || []).find(p => p.id === projectId);
    if (!proj) {
        notifyToast('Contentor não encontrado.', 'error');
        return;
    }

    const current = getProjectAssignment(proj) || {};
    const groups = state.confirm?.teamGroups || [];
    const users = cachedUsersList || [];

    const existing = document.getElementById('modal-quick-assign-project');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'modal-quick-assign-project';
    modal.className = 'modal-bg fixed inset-0 z-[155] flex items-center justify-center p-4 backdrop-blur-md';
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

    const userOptions = '<option value="">🔓 NENHUM (LIVRE PARA TODOS)</option>' +
        users.map(u => {
            const label = u.name || u.email || u.id;
            const roleTag = u.role ? ` [${u.role}]` : '';
            return `<option value="${escapeHtml(u.id)}" data-name="${escapeHtml(label)}" ${current.ownerId === u.id ? 'selected' : ''}>${escapeHtml(label)}${escapeHtml(roleTag)}</option>`;
        }).join('');

    const groupOptions = '<option value="">SEM GRUPO DE COBERTURA</option>' +
        groups.map(g => `<option value="${escapeHtml(g.id)}" data-name="${escapeHtml(g.name)}" ${current.groupId === g.id ? 'selected' : ''}>👥 ${escapeHtml(g.name)} (${(g.memberIds || []).length} membros)</option>`).join('');

    modal.innerHTML = `
        <div class="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 text-slate-900 overflow-hidden scale-in">
            <div class="px-5 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                <div>
                    <h3 class="text-sm font-black uppercase tracking-tight text-slate-900">👤 Atribuir Contentor ${escapeHtml(proj.name)}</h3>
                    <p class="text-[10px] font-bold text-slate-400 uppercase">Antes da descarga: só Responsável/Grupo edita • Após descarga: todos</p>
                </div>
                <button type="button" onclick="document.getElementById('modal-quick-assign-project')?.remove()" class="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-rose-600 font-bold text-xs cursor-pointer">✕</button>
            </div>
            <div class="p-5 space-y-4">
                <div>
                    <label class="block text-[9.5px] font-black uppercase text-slate-500 mb-1.5">Responsável Principal</label>
                    <select id="quick-assign-owner" class="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-black">
                        ${userOptions}
                    </select>
                </div>
                <div>
                    <div class="flex items-center justify-between mb-1.5">
                        <label class="block text-[9.5px] font-black uppercase text-slate-500">Grupo de Cobertura (Se o responsável faltar)</label>
                        <button type="button" onclick="document.getElementById('modal-quick-assign-project')?.remove(); window.openTeamGroupsModal();" class="text-[9px] font-black uppercase text-indigo-600 hover:underline cursor-pointer">+ Gerir Grupos</button>
                    </div>
                    <select id="quick-assign-group" class="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-black">
                        ${groupOptions}
                    </select>
                </div>
                <div class="p-3 rounded-xl bg-indigo-50/70 border border-indigo-100 text-[10px] font-semibold text-indigo-900 leading-relaxed">
                    <strong>Regra ativa:</strong> Enquanto este contentor não tiver data de descarga confirmada, outros utilizadores podem apenas <strong>consultar</strong>. Qualquer membro do grupo selecionado pode gerir na ausência do responsável. Após a descarga, fica livre para toda a equipa.
                </div>
            </div>
            <div class="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <button type="button" onclick="document.getElementById('modal-quick-assign-project')?.remove()" class="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 rounded-xl text-[10px] font-black uppercase cursor-pointer">Cancelar</button>
                <button type="button" onclick="window.submitQuickAssignProject('${escapeHtml(proj.id)}')" class="px-4 py-2 bg-slate-900 hover:bg-black text-white rounded-xl text-[10px] font-black uppercase shadow-sm cursor-pointer">Guardar Atribuição</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

export async function submitQuickAssignProject(projectId) {
    const proj = (state.confirm?.projects || []).find(p => p.id === projectId);
    if (!proj) return;

    const ownerSel = document.getElementById('quick-assign-owner');
    const groupSel = document.getElementById('quick-assign-group');
    const ownerId = ownerSel?.value || '';
    const ownerName = ownerId ? (ownerSel?.selectedOptions?.[0]?.dataset?.name || '') : '';
    const groupId = groupSel?.value || '';
    const groupName = groupId ? (groupSel?.selectedOptions?.[0]?.dataset?.name || '') : '';

    try {
        await saveProjectAssignment({
            projectId: proj.id,
            sheetId: proj.sheetId || proj.sheet_id || '',
            projectName: proj.name || '',
            ownerId,
            ownerName,
            groupId,
            groupName
        });
        document.getElementById('modal-quick-assign-project')?.remove();
        notifyToast(
            ownerName || groupName
                ? `✅ Contentor ${proj.name} atribuído a ${[ownerName, groupName].filter(Boolean).join(' / ')}.`
                : `🔓 Atribuição removida do contentor ${proj.name}.`,
            'success'
        );
        if (typeof window.handleConfirmProjectSearch === 'function') {
            window.handleConfirmProjectSearch();
        } else if (typeof window.ui?.renderConfirmProjects === 'function') {
            window.ui.renderConfirmProjects(state.confirm.projects || [], false);
        }
    } catch (err) {
        notifyToast('Erro ao guardar atribuição: ' + err.message, 'error');
    }
}

/**
 * Modal de Gestão de Grupos de Equipa (Apenas ADMIN)
 */
export async function openTeamGroupsModal() {
    if (!isAdminUser()) {
        notifyToast('Apenas Administradores podem gerir grupos de equipa.', 'error');
        return;
    }

    await loadProjectAssignmentsAndTeams();
    renderTeamGroupsModal();
}

function renderTeamGroupsModal(editingGroupId = null) {
    const existing = document.getElementById('modal-confirm-team-groups');
    if (existing) existing.remove();

    const groups = state.confirm?.teamGroups || [];
    const users = cachedUsersList || [];
    const editingGroup = editingGroupId ? groups.find(g => g.id === editingGroupId) : null;
    const selectedMemberIds = new Set(editingGroup?.memberIds || []);

    const usersCheckboxesHtml = users.length > 0
        ? users.map(u => {
            const label = u.name || u.email || u.id;
            const checked = selectedMemberIds.has(u.id);
            return `
                <label class="flex items-center gap-2 p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer text-[10.5px] font-bold">
                    <input type="checkbox" name="team-group-member" value="${escapeHtml(u.id)}" ${checked ? 'checked' : ''} class="w-4 h-4 rounded text-indigo-600 cursor-pointer">
                    <span class="truncate flex-1">${escapeHtml(label)}</span>
                    <span class="text-[8.5px] font-black uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">${escapeHtml(u.role || 'USER')}</span>
                </label>
            `;
        }).join('')
        : '<p class="text-xs text-slate-400 font-bold text-center py-3">Nenhum utilizador encontrado.</p>';

    const groupsListHtml = groups.length > 0
        ? groups.map(g => {
            const memberNames = (g.memberIds || [])
                .map(id => {
                    const u = users.find(x => x.id === id);
                    return u ? (u.name || u.email) : id;
                })
                .join(', ');
            return `
                <div class="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
                    <div class="min-w-0">
                        <p class="text-xs font-black uppercase text-slate-900">👥 ${escapeHtml(g.name)}</p>
                        <p class="text-[10px] font-semibold text-slate-500 truncate mt-0.5">${escapeHtml(memberNames || 'Sem membros')}</p>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                        <button type="button" onclick="window.editTeamGroupItem('${escapeHtml(g.id)}')" class="px-2.5 py-1 bg-white border border-slate-200 hover:border-black rounded-lg text-[9.5px] font-black uppercase cursor-pointer">Editar</button>
                        <button type="button" onclick="window.deleteTeamGroupItem('${escapeHtml(g.id)}')" class="px-2.5 py-1 bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-lg text-[9.5px] font-black uppercase cursor-pointer">✕</button>
                    </div>
                </div>
            `;
        }).join('')
        : '<p class="text-[11px] font-bold text-slate-400 text-center py-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">Nenhum grupo criado ainda. Crie o primeiro grupo abaixo.</p>';

    const modal = document.createElement('div');
    modal.id = 'modal-confirm-team-groups';
    modal.className = 'modal-bg fixed inset-0 z-[155] flex items-center justify-center p-4 backdrop-blur-md';
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

    modal.innerHTML = `
        <div class="bg-white w-full max-w-2xl max-h-[90vh] rounded-3xl shadow-2xl border border-slate-200 text-slate-900 flex flex-col overflow-hidden scale-in">
            <div class="px-5 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between shrink-0">
                <div>
                    <h3 class="text-sm font-black uppercase tracking-tight text-slate-900">👥 Grupos de Equipa (Cobertura de Contentores)</h3>
                    <p class="text-[10px] font-bold text-slate-400 uppercase">Membros do mesmo grupo podem gerir contentores uns dos outros na ausência do responsável</p>
                </div>
                <button type="button" onclick="document.getElementById('modal-confirm-team-groups')?.remove()" class="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-rose-600 font-bold text-xs cursor-pointer">✕</button>
            </div>
            <div class="p-5 overflow-y-auto custom-scrollbar space-y-5 flex-1">
                <div>
                    <h4 class="text-[9.5px] font-black uppercase tracking-widest text-slate-400 mb-2">Grupos Existentes (${groups.length})</h4>
                    <div class="space-y-2">${groupsListHtml}</div>
                </div>

                <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <h4 class="text-[10px] font-black uppercase tracking-wider text-slate-800">${editingGroup ? `✏️ Editar Grupo: ${escapeHtml(editingGroup.name)}` : '➕ Criar Novo Grupo'}</h4>
                    <input type="hidden" id="input-team-group-id" value="${escapeHtml(editingGroup?.id || '')}">
                    <div>
                        <label class="block text-[9px] font-black uppercase text-slate-500 mb-1">Nome do Grupo</label>
                        <input type="text" id="input-team-group-name" value="${escapeHtml(editingGroup?.name || '')}" placeholder="Ex: EQUIPA A, EQUIPA MAPUTO..." class="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold uppercase outline-none focus:border-black">
                    </div>
                    <div>
                        <label class="block text-[9px] font-black uppercase text-slate-500 mb-1.5">Membros do Grupo</label>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                            ${usersCheckboxesHtml}
                        </div>
                    </div>
                    <div class="flex justify-end gap-2 pt-1">
                        ${editingGroup ? `<button type="button" onclick="window.editTeamGroupItem(null)" class="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-[10px] font-black uppercase text-slate-600 cursor-pointer">Cancelar Edição</button>` : ''}
                        <button type="button" onclick="window.submitTeamGroupForm()" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[10px] font-black uppercase shadow-sm cursor-pointer">${editingGroup ? 'Atualizar Grupo' : '+ Guardar Grupo'}</button>
                    </div>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

export function editTeamGroupItem(groupId) {
    renderTeamGroupsModal(groupId || null);
}

export async function submitTeamGroupForm() {
    const idInput = document.getElementById('input-team-group-id')?.value?.trim() || '';
    const name = (document.getElementById('input-team-group-name')?.value || '').trim();
    if (!name) {
        notifyToast('Digite o nome do grupo.', 'warning');
        return;
    }

    const memberIds = Array.from(document.querySelectorAll('input[name="team-group-member"]:checked')).map(el => el.value);
    if (memberIds.length === 0) {
        notifyToast('Selecione pelo menos 1 membro para o grupo.', 'warning');
        return;
    }

    const groups = [...(state.confirm?.teamGroups || [])];
    if (idInput) {
        const idx = groups.findIndex(g => g.id === idInput);
        if (idx !== -1) {
            groups[idx] = { ...groups[idx], name, memberIds };
        }
    } else {
        groups.push({
            id: 'grp_' + Date.now().toString(36),
            name,
            memberIds
        });
    }

    try {
        await saveConfirmTeamGroups(groups);
        populateAssignmentFilterSelect();
        renderTeamGroupsModal(null);
        notifyToast(`Grupo "${name}" guardado com sucesso!`, 'success');
    } catch (err) {
        notifyToast('Erro ao guardar grupo: ' + err.message, 'error');
    }
}

export async function deleteTeamGroupItem(groupId) {
    if (!confirm('Tem a certeza que deseja apagar este grupo de equipa?')) return;
    const groups = (state.confirm?.teamGroups || []).filter(g => g.id !== groupId);
    try {
        await saveConfirmTeamGroups(groups);
        populateAssignmentFilterSelect();
        renderTeamGroupsModal(null);
        notifyToast('Grupo removido.', 'info');
    } catch (err) {
        notifyToast('Erro ao remover grupo: ' + err.message, 'error');
    }
}

export async function populateProjectModalAssignmentFields(projectOrNull = null) {
    const ownerSel = document.getElementById('input-project-owner');
    const groupSel = document.getElementById('input-project-group');
    if (!ownerSel && !groupSel) return;

    if (!cachedUsersList || cachedUsersList.length === 0 || !state.confirm?.teamGroups) {
        await loadProjectAssignmentsAndTeams();
    }

    const current = projectOrNull ? (getProjectAssignment(projectOrNull) || {}) : {};
    const users = cachedUsersList || [];
    const groups = state.confirm?.teamGroups || [];

    if (ownerSel) {
        ownerSel.innerHTML = '<option value="">🔓 NENHUM (LIVRE)</option>' +
            users.map(u => {
                const label = u.name || u.email || u.id;
                const roleTag = u.role ? ` [${u.role}]` : '';
                return `<option value="${escapeHtml(u.id)}" data-name="${escapeHtml(label)}" ${current.ownerId === u.id ? 'selected' : ''}>${escapeHtml(label)}${escapeHtml(roleTag)}</option>`;
            }).join('');
    }

    if (groupSel) {
        groupSel.innerHTML = '<option value="">SEM GRUPO</option>' +
            groups.map(g => `<option value="${escapeHtml(g.id)}" data-name="${escapeHtml(g.name)}" ${current.groupId === g.id ? 'selected' : ''}>👥 ${escapeHtml(g.name)} (${(g.memberIds || []).length})</option>`).join('');
    }

    const covChk = document.getElementById('input-project-coverage-approved');
    const covReason = document.getElementById('input-project-coverage-reason');
    const covWrap = document.getElementById('project-coverage-reason-wrap');
    if (covChk) {
        covChk.checked = Boolean(current.groupCoverageApproved);
    }
    if (covReason) {
        covReason.value = current.coverageReason || '';
    }
    if (covWrap) {
        covWrap.classList.toggle('hidden', !Boolean(current.groupCoverageApproved));
    }
}

export function toggleProjectCoverageReasonInput(checked) {
    const covWrap = document.getElementById('project-coverage-reason-wrap');
    if (covWrap) covWrap.classList.toggle('hidden', !checked);
}

/**
 * Modal para o Responsável Principal solicitar cobertura ao Administrador
 */
export function openRequestCoverageModal() {
    const target = state.confirm?.projects?.find(p => p.id === state.confirm?.projectId || p.sheetId === state.confirm?.sheetId) || null;
    const assign = getProjectAssignment(target || state.confirm?.projectId || state.confirm?.sheetId);
    if (!assign || !assign.groupId) {
        notifyToast('Este contentor não possui grupo de cobertura associado.', 'warning');
        return;
    }
    const currentUserId = pb.authStore.model?.id || '';
    if (!assign.ownerId || assign.ownerId !== currentUserId) {
        notifyToast('Acesso Negado: Apenas o Responsável Principal deste contentor pode solicitar cobertura ao Administrador.', 'error');
        return;
    }

    const existing = document.getElementById('modal-request-coverage');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'modal-request-coverage';
    modal.className = 'modal-bg fixed inset-0 z-[160] flex items-center justify-center p-4 backdrop-blur-md';
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

    modal.innerHTML = `
        <div class="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 text-slate-900 overflow-hidden scale-in">
            <div class="px-5 py-4 border-b border-slate-100 bg-amber-50 flex items-center justify-between">
                <div>
                    <h3 class="text-sm font-black uppercase tracking-tight text-amber-950">📩 Solicitar Cobertura ao Admin</h3>
                    <p class="text-[10px] font-bold text-amber-700 uppercase mt-0.5">Contentor ${escapeHtml(target?.name || assign.projectName || '')} • Grupo ${escapeHtml(assign.groupName || '')}</p>
                </div>
                <button type="button" onclick="document.getElementById('modal-request-coverage')?.remove()" class="w-8 h-8 rounded-xl bg-white border border-amber-200 text-amber-700 hover:text-rose-600 font-bold text-xs cursor-pointer">✕</button>
            </div>
            <div class="p-5 space-y-4">
                <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700">
                    <strong>Responsável Principal:</strong> ${escapeHtml(assign.ownerName || '—')}<br>
                    <strong>Grupo que fará cobertura:</strong> ${escapeHtml(assign.groupName || '—')}
                </div>
                <div>
                    <label class="block text-[10px] font-black uppercase text-slate-500 mb-1.5">Motivo da Substituição / Cobertura *</label>
                    <textarea id="input-coverage-request-reason" rows="3" placeholder="Ex: Responsável ausente por motivo de saúde / atendimento externo / férias..." class="w-full p-3 bg-slate-50 border-2 border-slate-200 focus:border-black rounded-xl text-xs font-semibold outline-none resize-none"></textarea>
                    <p class="text-[9.5px] text-slate-400 font-semibold mt-1">Este pedido ficará registado para aprovação do Administrador.</p>
                </div>
            </div>
            <div class="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <button type="button" onclick="document.getElementById('modal-request-coverage')?.remove()" class="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 rounded-xl text-[10px] font-black uppercase cursor-pointer">Cancelar</button>
                <button type="button" onclick="window.submitCoverageRequestForm()" class="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-[10px] font-black uppercase shadow-sm cursor-pointer">Enviar Pedido ao Admin</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('input-coverage-request-reason')?.focus(), 50);
}

export async function submitCoverageRequestForm() {
    const reason = (document.getElementById('input-coverage-request-reason')?.value || '').trim();
    if (reason.length < 4) {
        notifyToast('Por favor, informe o motivo do pedido de cobertura.', 'warning');
        return;
    }

    const target = state.confirm?.projects?.find(p => p.id === state.confirm?.projectId || p.sheetId === state.confirm?.sheetId) || null;
    const assign = getProjectAssignment(target || state.confirm?.projectId || state.confirm?.sheetId);
    if (!assign) return;
    const currentUserId = pb.authStore.model?.id || '';
    if (!assign.ownerId || assign.ownerId !== currentUserId) {
        notifyToast('Acesso Negado: Apenas o Responsável Principal pode solicitar cobertura ao Administrador.', 'error');
        return;
    }

    try {
        await saveCoverageRequest({
            projectId: assign.projectId || target?.id || '',
            sheetId: assign.sheetId || target?.sheetId || state.confirm?.sheetId || '',
            projectName: assign.projectName || target?.name || '',
            ownerId: assign.ownerId || '',
            ownerName: assign.ownerName || '',
            groupId: assign.groupId || '',
            groupName: assign.groupName || '',
            reason,
            status: 'PENDING'
        });
        document.getElementById('modal-request-coverage')?.remove();
        notifyToast('✅ Pedido de cobertura enviado ao Administrador!', 'success');
        updateCoverageRequestsBadgeUI();
        applyProjectAccessBannerUI();
    } catch (err) {
        notifyToast('Erro ao enviar pedido: ' + err.message, 'error');
    }
}

/**
 * Modal de Aprovação e Histórico de Pedidos de Cobertura (Apenas ADMIN)
 */
export async function openCoverageRequestsModal() {
    if (!isAdminUser()) {
        notifyToast('Apenas Administradores podem gerir pedidos de cobertura.', 'error');
        return;
    }
    await loadProjectAssignmentsAndTeams();
    renderCoverageRequestsModal();
}

function renderCoverageRequestsModal() {
    const existing = document.getElementById('modal-confirm-coverage-requests');
    if (existing) existing.remove();

    const requests = state.confirm?.coverageRequests || [];
    const pending = requests.filter(r => r.status === 'PENDING');
    const history = requests.filter(r => r.status !== 'PENDING').slice(0, 20);

    // Coberturas atualmente ativas
    const seen = new Set();
    const activeCoverages = Object.values(state.confirm?.projectAssignments || {}).filter(a => {
        if (!a || !a.groupCoverageApproved || !a.projectId) return false;
        if (seen.has(a.projectId)) return false;
        seen.add(a.projectId);
        return true;
    });

    const fmtDate = (iso) => {
        if (!iso) return '—';
        try { return new Date(iso).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (_) { return iso; }
    };

    const pendingHtml = pending.length > 0
        ? pending.map(r => `
            <div class="p-3.5 rounded-2xl border-2 border-amber-200 bg-amber-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="min-w-0 space-y-0.5">
                    <div class="flex items-center gap-2 flex-wrap">
                        <span class="px-2 py-0.5 rounded-md bg-amber-200 text-amber-950 font-black text-[9.5px] uppercase">${escapeHtml(r.projectName || r.projectId)}</span>
                        <span class="text-[10px] font-bold text-slate-600">Responsável: <strong>${escapeHtml(r.ownerName || '—')}</strong> • Grupo: <strong>${escapeHtml(r.groupName || '—')}</strong></span>
                    </div>
                    <p class="text-xs font-bold text-slate-900 mt-1">Motivo: "${escapeHtml(r.reason)}"</p>
                    <p class="text-[10px] font-semibold text-slate-500">Solicitado por <strong>${escapeHtml(r.requestedByName)}</strong> em ${fmtDate(r.createdAt)}</p>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" onclick="window.approveCoverageRequest('${escapeHtml(r.id)}')" class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black uppercase shadow-xs cursor-pointer">✅ Aprovar</button>
                    <button type="button" onclick="window.rejectCoverageRequest('${escapeHtml(r.id)}')" class="px-3 py-1.5 bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl text-[10px] font-black uppercase cursor-pointer">✕ Rejeitar</button>
                </div>
            </div>
        `).join('')
        : '<p class="text-[11px] font-bold text-slate-400 text-center py-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">Nenhum pedido de cobertura pendente.</p>';

    const activeHtml = activeCoverages.length > 0
        ? activeCoverages.map(a => `
            <div class="p-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 flex items-center justify-between gap-3">
                <div class="min-w-0">
                    <p class="text-xs font-black uppercase text-emerald-950">🔓 ${escapeHtml(a.projectName || a.projectId)} <span class="text-emerald-700 font-bold">(${escapeHtml(a.ownerName)} → Grupo ${escapeHtml(a.groupName)})</span></p>
                    <p class="text-[10px] font-semibold text-emerald-800 mt-0.5">Autorizado por ${escapeHtml(a.coverageApprovedBy || 'Admin')} em ${fmtDate(a.coverageApprovedAt)}${a.coverageReason ? ` • Motivo: ${escapeHtml(a.coverageReason)}` : ''}</p>
                </div>
                <button type="button" onclick="window.revokeProjectCoverage('${escapeHtml(a.projectId)}')" class="px-3 py-1.5 bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-xl text-[9.5px] font-black uppercase cursor-pointer shrink-0">🔒 Revogar</button>
            </div>
        `).join('')
        : '<p class="text-[11px] font-bold text-slate-400 text-center py-3 bg-slate-50 rounded-xl border border-dashed border-slate-200">Nenhuma cobertura de grupo ativa no momento.</p>';

    const historyHtml = history.length > 0
        ? history.map(r => `
            <div class="p-2.5 rounded-xl border border-slate-100 bg-white flex items-center justify-between gap-2 text-[10.5px]">
                <div class="min-w-0">
                    <span class="font-black uppercase text-slate-800">${escapeHtml(r.projectName || r.projectId)}</span>
                    <span class="text-slate-500"> — Pedido por <strong>${escapeHtml(r.requestedByName)}</strong>: "${escapeHtml(r.reason)}"</span>
                    <span class="text-slate-400 text-[9.5px] block">${r.status === 'APPROVED' ? 'Aprovado' : 'Rejeitado'} por ${escapeHtml(r.resolvedBy || 'Admin')} em ${fmtDate(r.resolvedAt)}</span>
                </div>
                <span class="px-2 py-0.5 rounded-md font-black text-[9px] uppercase shrink-0 ${r.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}">${r.status === 'APPROVED' ? 'Aprovado' : 'Rejeitado'}</span>
            </div>
        `).join('')
        : '<p class="text-[10.5px] text-slate-400 text-center py-2">Sem histórico recente.</p>';

    const modal = document.createElement('div');
    modal.id = 'modal-confirm-coverage-requests';
    modal.className = 'modal-bg fixed inset-0 z-[160] flex items-center justify-center p-4 backdrop-blur-md';
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

    modal.innerHTML = `
        <div class="bg-white w-full max-w-2xl max-h-[90vh] rounded-3xl shadow-2xl border border-slate-200 text-slate-900 flex flex-col overflow-hidden scale-in">
            <div class="px-5 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between shrink-0">
                <div>
                    <h3 class="text-sm font-black uppercase tracking-tight text-slate-900">🔔 Pedidos de Cobertura & Autorizações</h3>
                    <p class="text-[10px] font-bold text-slate-400 uppercase">Controlo de substituições dentro dos grupos antes da descarga</p>
                </div>
                <button type="button" onclick="document.getElementById('modal-confirm-coverage-requests')?.remove()" class="w-8 h-8 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-rose-600 font-bold text-xs cursor-pointer">✕</button>
            </div>
            <div class="p-5 overflow-y-auto custom-scrollbar space-y-5 flex-1">
                <div>
                    <h4 class="text-[9.5px] font-black uppercase tracking-widest text-amber-600 mb-2">Pedidos Pendentes (${pending.length})</h4>
                    <div class="space-y-2">${pendingHtml}</div>
                </div>
                <div>
                    <h4 class="text-[9.5px] font-black uppercase tracking-widest text-emerald-600 mb-2">Coberturas Ativas (${activeCoverages.length})</h4>
                    <div class="space-y-2">${activeHtml}</div>
                </div>
                <div>
                    <h4 class="text-[9.5px] font-black uppercase tracking-widest text-slate-400 mb-2">Histórico Recente</h4>
                    <div class="space-y-1.5">${historyHtml}</div>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

export async function approveCoverageRequest(reqId) {
    if (!isAdminUser()) return;
    const req = (state.confirm?.coverageRequests || []).find(r => r.id === reqId);
    if (!req) return;

    const adminName = pb.authStore.model?.name || pb.authStore.model?.email || 'Admin';
    const nowIso = new Date().toISOString();
    try {
        await saveCoverageRequest({
            ...req,
            status: 'APPROVED',
            resolvedBy: adminName,
            resolvedAt: nowIso
        });

        const existingAssign = getProjectAssignment(req.projectId || req.sheetId) || {};
        await saveProjectAssignment({
            projectId: existingAssign.projectId || req.projectId,
            sheetId: existingAssign.sheetId || req.sheetId,
            projectName: existingAssign.projectName || req.projectName,
            ownerId: existingAssign.ownerId || req.ownerId,
            ownerName: existingAssign.ownerName || req.ownerName,
            groupId: existingAssign.groupId || req.groupId,
            groupName: existingAssign.groupName || req.groupName,
            groupCoverageApproved: true,
            coverageReason: req.reason,
            coverageApprovedBy: adminName,
            coverageApprovedAt: nowIso
        });

        notifyToast(`✅ Cobertura autorizada para o grupo ${req.groupName} no contentor ${req.projectName}!`, 'success');
        updateCoverageRequestsBadgeUI();
        applyProjectAccessBannerUI();
        renderCoverageRequestsModal();
    } catch (err) {
        notifyToast('Erro ao aprovar cobertura: ' + err.message, 'error');
    }
}

export async function rejectCoverageRequest(reqId) {
    if (!isAdminUser()) return;
    const req = (state.confirm?.coverageRequests || []).find(r => r.id === reqId);
    if (!req) return;

    const adminName = pb.authStore.model?.name || pb.authStore.model?.email || 'Admin';
    try {
        await saveCoverageRequest({
            ...req,
            status: 'REJECTED',
            resolvedBy: adminName,
            resolvedAt: new Date().toISOString()
        });
        notifyToast(`Pedido de cobertura para ${req.projectName} rejeitado.`, 'info');
        updateCoverageRequestsBadgeUI();
        applyProjectAccessBannerUI();
        renderCoverageRequestsModal();
    } catch (err) {
        notifyToast('Erro ao rejeitar pedido: ' + err.message, 'error');
    }
}

export async function revokeProjectCoverage(projectId) {
    if (!isAdminUser()) return;
    if (!confirm('Deseja revogar a cobertura do grupo? Apenas o Responsável Principal poderá editar este contentor antes da descarga.')) return;
    const existingAssign = getProjectAssignment(projectId);
    if (!existingAssign) return;

    try {
        await saveProjectAssignment({
            ...existingAssign,
            groupCoverageApproved: false,
            coverageReason: '',
            coverageApprovedBy: '',
            coverageApprovedAt: ''
        });
        notifyToast(`🔒 Cobertura revogada para ${existingAssign.projectName || 'o contentor'}.`, 'info');
        applyProjectAccessBannerUI();
        if (document.getElementById('modal-confirm-coverage-requests')) {
            renderCoverageRequestsModal();
        }
    } catch (err) {
        notifyToast('Erro ao revogar cobertura: ' + err.message, 'error');
    }
}

export function onProjectOwnerSelectChange(ownerId, groupSelectId = 'input-project-group') {
    const groupSel = document.getElementById(groupSelectId);
    if (!groupSel) return;

    if (!ownerId) {
        groupSel.value = '';
        return;
    }

    const groups = state.confirm?.teamGroups || [];
    const matchedGroup = groups.find(g => Array.isArray(g.memberIds) && g.memberIds.includes(ownerId));
    groupSel.value = matchedGroup ? matchedGroup.id : '';
}

// Exposição global
window.onProjectOwnerSelectChange = onProjectOwnerSelectChange;
window.toggleProjectCoverageReasonInput = toggleProjectCoverageReasonInput;
window.openRequestCoverageModal = openRequestCoverageModal;
window.submitCoverageRequestForm = submitCoverageRequestForm;
window.openCoverageRequestsModal = openCoverageRequestsModal;
window.approveCoverageRequest = approveCoverageRequest;
window.rejectCoverageRequest = rejectCoverageRequest;
window.revokeProjectCoverage = revokeProjectCoverage;
window.updateCoverageRequestsBadgeUI = updateCoverageRequestsBadgeUI;
window.populateProjectModalAssignmentFields = populateProjectModalAssignmentFields;
window.loadProjectAssignmentsAndTeams = loadProjectAssignmentsAndTeams;
window.getProjectAssignment = getProjectAssignment;
window.getProjectAssignmentBadgeHtml = getProjectAssignmentBadgeHtml;
window.canCurrentUserEditProject = canCurrentUserEditProject;
window.requireProjectEditPermission = requireProjectEditPermission;
window.applyProjectAccessBannerUI = applyProjectAccessBannerUI;
window.filterProjectsByAssignment = filterProjectsByAssignment;
window.toggleAssignmentFilterDropdown = toggleAssignmentFilterDropdown;
window.closeAssignmentFilterDropdown = closeAssignmentFilterDropdown;
window.selectAssignmentFilterOption = selectAssignmentFilterOption;
window.setConfirmAssignmentFilter = setConfirmAssignmentFilter;
window.openQuickAssignProjectModal = openQuickAssignProjectModal;
window.submitQuickAssignProject = submitQuickAssignProject;
window.openTeamGroupsModal = openTeamGroupsModal;
window.editTeamGroupItem = editTeamGroupItem;
window.submitTeamGroupForm = submitTeamGroupForm;
window.deleteTeamGroupItem = deleteTeamGroupItem;
