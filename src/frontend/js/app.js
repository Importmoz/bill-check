/**
 * Ponto de Entrada - Bill Check (Modularizado)
 */
import { initializeApp } from './init.js';
import * as api from './api.js';
import * as ui from './ui.js?v=20261210_03';
import * as etaUi from './etaUi.js?v=20261214_02';
import * as queueUi from './queueUi.js?v=20261207_01';
import * as projectAssignmentUi from './projectAssignmentUi.js?v=20261207_24';
import * as utils from './utils.js';
import { printService } from './printService.js';

const { state, pb } = api;

// --- EXPOSIÇÃO GLOBAL (Compatibilidade com onclick no HTML) ---
window.ui = ui;
window.api = api;
window.state = state;
window.pb = pb;
window.printService = printService;
window.printDeliveryNote = ui.printDeliveryNote;
window.directPrintDeliveryNote = ui.directPrintDeliveryNote;
window.openQuickPrinterModal = ui.openQuickPrinterModal;
window.closeQuickPrinterModal = ui.closeQuickPrinterModal;
window.setVerifyProjectSort = ui.setVerifyProjectSort;
window.toggleVerifyProjectSort = ui.toggleVerifyProjectSort;
window.setConfirmProjectsSort = ui.setConfirmProjectsSort;
window.toggleConfirmProjectsSort = ui.toggleConfirmProjectsSort;
window.showConfirmDetail = ui.showConfirmDetail;
window.renderVerifyStatusSummary = ui.renderVerifyStatusSummary;
window.selectVerifyStatusFilter = ui.selectVerifyStatusFilter;
window.handleLogin = handleLogin;

// Inicialização da aplicação (Sendo um módulo, o código corre apenas uma vez e após o parse do DOM)
(async () => {
    if (window.__APP_LOADED__) return;
    window.__APP_LOADED__ = true;

    ui.setLoader(true);
    try {
        await initializeApp();
        printService.initConfig();
        
        // Iniciar verificador de actualizações da versão do sistema
        startSystemVersionChecker();
        
        if (pb.authStore.isValid) {
            const userEl = document.getElementById('display-username');
            if (userEl) userEl.innerText = pb.authStore.model?.name || "Utilizador";
            await showHub();
        } else {
            ui.showView('view-login');
        }
    } catch (err) {
        console.error("Erro na inicialização:", err);
    } finally {
        ui.setLoader(false);
    }
})();

window.handleLogout = handleLogout;
window.showHub = showHub;
window.showDashboard = showDashboard;
window.showFinance = showFinance;
window.openFinanceSheetModal = openFinanceSheetModal;
window.addFinanceSheet = addFinanceSheet;
window.openFinanceGroupModal = openFinanceGroupModal;
window.saveFinanceGroup = saveFinanceGroup;
window.deleteFinanceGroup = deleteFinanceGroup;
window.moveFinanceGroup = moveFinanceGroup;
window.removeFinanceSheet = removeFinanceSheet;
window.moveFinanceSheet = moveFinanceSheet;
window.renameFinanceGroup = renameFinanceGroup;
window.handleManualFinanceRefresh = handleManualFinanceRefresh;
window.toggleFinanceGroupCollapse = toggleFinanceGroupCollapse;
window.toggleAllFinanceGroups = toggleAllFinanceGroups;
window.toggleFinanceSheetSelect = toggleFinanceSheetSelect;
window.toggleSelectAllFinanceGroup = toggleSelectAllFinanceGroup;
window.applyBulkFinanceGroupMove = applyBulkFinanceGroupMove;
window.clearFinanceSelection = clearFinanceSelection;
window.setFinanceViewMode = setFinanceViewMode;
window.toggleSelectAllFinanceSheets = toggleSelectAllFinanceSheets;
window.toggleSelectAllUnifiedSheets = toggleSelectAllUnifiedSheets;
window.printFinanceGroup = ui.printFinanceGroup;
window.printUnifiedFinanceTable = ui.printUnifiedFinanceTable;
window.setFinanceSort = setFinanceSort;
window.setFinanceSortPreset = setFinanceSortPreset;
window.toggleFinanceSortDirection = toggleFinanceSortDirection;
window.resetFinanceSort = resetFinanceSort;
window.openTable = openTable;
window.setBillTableMode = setBillTableMode;
window.onBillSourceChanged = onBillSourceChanged;
window.refreshBillRealtimeData = refreshBillRealtimeData;
window.setNewTableVariation = setNewTableVariation;
window.getBillTableModePolicy = getBillTableModePolicy;
window.getNextBillTableName = getNextBillTableName;
window.setNewTableModalType = setNewTableModalType;
window.onNewTableSourceSelected = onNewTableSourceSelected;
window.createNewTable = createNewTable;
window.toggleShowZeroTables = toggleShowZeroTables;
window.saveContainer = saveContainer;
window.deleteContainer = deleteContainer;
window.confirmPayment = confirmPayment;
window.confirmPaymentFull = confirmPaymentFull;
window.openNewTableModal = openNewTableModal;
window.openContainerModal = openContainerModal;
window.openPaymentModal = openPaymentModal;
window.closeModal = ui.closeModal;
window.downloadTableAsImage = downloadTableAsImage;

window.showTeam = showTeam;
window.openNewTeamTableModal = openNewTableModal;
window.createTeamTable = createTeamTable;
window.openTeamTable = openTeamTable;
window.openTeamRecordModal = openTeamRecordModal;
window.editTeamRecord = editTeamRecord;
window.saveTeamRecord = saveTeamRecord;
window.deleteTeamRecord = deleteTeamRecord;
window.openTeamGroupModal = openTeamGroupModal;
window.createTeamGroup = createTeamGroup;
window.downloadTeamTableAsImage = downloadTeamTableAsImage;

// --- TERM MODULE ---
window.showTerm = showTerm;
window.openNewTermTableModal = openNewTermTableModal;
window.createTermTable = createTermTable;
window.openTermTable = openTermTable;
window.openTermRecordModal = openTermRecordModal;
window.saveTermRecord = saveTermRecord;
window.deleteTermRecord = deleteTermRecord;
window.downloadTermTableAsImage = downloadTermTableAsImage;
window.handleTermDateChange = handleTermDateChange;

// --- CONFIRM MODULE ---
window.showConfirm = showConfirm;
window.openConfirmProjectModal = openConfirmProjectModal;
window.saveConfirmProject = saveConfirmProject;
window.deleteConfirmProject = deleteConfirmProject;
window.selectConfirmProject = selectConfirmProject;
window.openDriveExplorer = openDriveExplorer;
window.saveConfirmToSheet = saveConfirmToSheet;
window.handleConfirmSearch = handleConfirmSearch;
window.handleConfirmProjectSearch = handleConfirmProjectSearch;
window.setConfirmProjectInterval = setConfirmProjectInterval;
window.prevConfirmProjectPage = prevConfirmProjectPage;
window.nextConfirmProjectPage = nextConfirmProjectPage;
window.setConfirmProjectPageSize = setConfirmProjectPageSize;
window.navigateToFolder = navigateToFolder;

window.driveGoBack = driveGoBack;
window.onConfirmRow = onConfirmRow;
window.closeConfirmActionModal = closeConfirmActionModal;
window.showFilePreview = ui.showFilePreview;
window.autoOpenClientFolder = autoOpenClientFolder;
window.handleCreateFolder = handleCreateFolder;
window.handleFileUpload = handleFileUpload;
window.triggerFileUpload = triggerFileUpload;
window.prepareConfirmSupportUpload = prepareConfirmSupportUpload;
window.triggerConfirmSupportUpload = triggerConfirmSupportUpload;
window.openAddConfirmArticleModal = openAddConfirmArticleModal;
window.submitAddConfirmArticle = submitAddConfirmArticle;
window.openAddConfirmClientModal = openAddConfirmClientModal;
window.submitAddConfirmClient = submitAddConfirmClient;
window.showBank = showBank;

// --- LÓGICA DE APLICAÇÃO ---

async function showBank() {
    if (!checkModulePermission('EXTRACTOS')) return ui.toast('Acesso negado ao módulo EXTRACTOS.', 'error');
    await ui.showBankDashboard();
}

async function showSettings() {
    // Apenas ADMIN pode aceder às definições
    const role = api.pb.authStore.model?.role;
    if (role !== 'ADMIN') {
        ui.toast('Acesso negado. Apenas administradores podem aceder às definições.', 'error');
        return;
    }
    ui.showView('view-settings');
    await ui.loadSettingsUsers();
    await ui.loadSettingsPrinter();
}
window.showSettings = showSettings;

// --- MÓDULO DEFINIÇÕES (USERS) LÓGICA ---

window.editUser = function(id) {
    ui.openUserModal(id);
};

window.deleteUser = async function(id, name) {
    if (!confirm(`Tem a certeza que deseja APAGAR o utilizador "${name}"?\nEsta ação não pode ser desfeita.`)) return;
    
    ui.setLoader(true, "A apagar utilizador...");
    try {
        await api.deleteSettingsUser(id);
        ui.toast("Utilizador apagado com sucesso!", "success");
        await ui.loadSettingsUsers();
    } catch (err) {
        console.error(err);
        ui.toast("Erro ao apagar utilizador: " + err.message, "error");
    } finally {
        ui.setLoader(false);
    }
};

window.saveUser = async function(e) {
    e.preventDefault();
    
    const id = document.getElementById('user-id').value;
    const name = document.getElementById('user-name').value.trim();
    const email = document.getElementById('user-email').value.trim();
    const password = document.getElementById('user-password').value;
    const role = document.getElementById('user-role').value;
    
    const checkboxes = document.querySelectorAll('#user-permissions input[type="checkbox"]:checked');
    const permissions = Array.from(checkboxes).map(cb => cb.value);
    
    const data = { name, role, permissions };
    if (!id) {
        data.email = email;
    }
    if (password) data.password = password;
    
    const btn = document.getElementById('btn-save-user');
    ui.setBtnLoading(btn, true, "A gravar...");
    
    try {
        if (id) {
            await api.updateSettingsUser(id, data);
            ui.toast("Utilizador atualizado com sucesso!", "success");
        } else {
            if (!password) throw new Error("A senha é obrigatória para novos utilizadores.");
            await api.createSettingsUser(data);
            ui.toast("Utilizador criado com sucesso!", "success");
        }
        ui.closeUserModal();
        await ui.loadSettingsUsers();
    } catch (err) {
        console.error(err);
        ui.toast("Erro ao gravar utilizador: " + err.message, "error");
    } finally {
        ui.setBtnLoading(btn, false);
    }
};

async function handleLogin() {
    const email = document.getElementById('login-user').value.trim();
    const pass = document.getElementById('login-pass').value.trim();
    const errorEl = document.getElementById('login-error');
    const errorMsgEl = document.getElementById('error-message');

    if (!email || !pass) return ui.toast("Preencha todos os campos.", "error");
    
    const btn = document.getElementById('btn-login');
    ui.setBtnLoading(btn, true, "A entrar...");
    errorEl.classList.add('hidden');

    try {
        await api.login(email, pass);
        const userEl = document.getElementById('display-username');
        if (userEl) userEl.innerText = pb.authStore.model?.name || "Utilizador";
        await showHub();
    } catch (err) {
        errorEl.classList.remove('hidden');
        errorMsgEl.innerText = err.message;
        ui.toast(err.message, 'error');
    } finally {
        ui.setBtnLoading(btn, false);
    }
}

function handleLogout() {
    api.logout();
    ui.showView('view-login');
}

function checkModulePermission(moduleName) {
    const user = api.pb.authStore.model;
    if (!user) return false;
    if (user.role === 'ADMIN') return true;
    const perms = user.permissions || [];
    return perms.includes(moduleName);
}

/**
 * Mostra o Dashboard Principal (Menu de Módulos)
 */
async function showHub() {
    ui.setLoader(true);
    try {
        ui.showView('view-hub');
        
        // RBAC: Mostrar/Ocultar Módulos
        const user = api.pb.authStore.model;
        if (user) {
            const role = user.role || 'USER';
            const permissions = user.permissions || [];
            
            const modules = ['BILL', 'FINANCE', 'TEAM', 'TERM', 'CONFIRM', 'EXTRACTOS', 'QUOTE', 'ETA'];
            modules.forEach(mod => {
                const card = document.getElementById(`card-module-${mod}`);
                if (card) {
                    if (role === 'ADMIN' || permissions.includes(mod)) {
                        card.classList.remove('hidden');
                    } else {
                        card.classList.add('hidden');
                    }
                }
            });
            
            const settingsCard = document.getElementById('card-module-SETTINGS');
            if (settingsCard) {
                if (role === 'ADMIN') {
                    settingsCard.classList.remove('hidden');
                } else {
                    settingsCard.classList.add('hidden');
                }
            }
        }
    } catch (err) {
        console.error(err);
        ui.toast("Erro ao carregar menu principal.", "error");
    } finally {
        ui.setLoader(false);
    }
}

/**
 * Módulo FINANCE (Em desenvolvimento)
 */
/**
 * Módulo FINANCE (CONSOLIDATOR)
 */
let financeRefreshInterval = null;

async function showFinance() {
    if (!checkModulePermission('FINANCE')) return ui.toast('Acesso negado ao módulo FINANCE.', 'error');
    ui.setLoader(true);
    try {
        await api.fetchFinanceData();
        ui.showView('view-finance');
        ui.renderFinanceDashboard(deleteFinanceGroup, removeFinanceSheet, null, renameFinanceGroup);
        
        // Iniciar auto-refresh
        if (!financeRefreshInterval) {
            financeRefreshInterval = setInterval(refreshAllFinanceSheets, 30000); // 30s
        }
    } catch (err) {
        console.error("Erro no módulo financeiro:", err);
        ui.toast("Erro ao carregar módulo financeiro", "error");
    } finally {
        ui.setLoader(false);
    }
}

async function refreshAllFinanceSheets() {
    if (document.getElementById('view-finance').classList.contains('hidden')) return;

    const icon = document.getElementById('finance-refresh-icon');
    if (icon) icon.classList.add('animate-spin');

    try {
        await api.fetchFinanceData();
        ui.renderFinanceDashboard(deleteFinanceGroup, removeFinanceSheet, null, renameFinanceGroup);
    } catch (err) {
        console.warn("Falha ao atualizar dados financeiros do Confirm:", err);
    } finally {
        if (icon) icon.classList.remove('animate-spin');
    }
}

async function handleManualFinanceRefresh() {
    const btn = document.getElementById('btn-finance-refresh');
    ui.setBtnLoading(btn, true, "A actualizar...");
    ui.setLoader(true, "A sincronizar dados com Confirm...");
    try {
        await refreshAllFinanceSheets();
        ui.toast("Painel Financeiro atualizado!", "success");
    } finally {
        ui.setLoader(false);
        ui.setBtnLoading(btn, false);
    }
}

// Modais e Acções Financeiras (Integradas ao Confirm)
function openFinanceSheetModal() {
    openConfirmProjectModal();
}

async function addFinanceSheet() {
    openConfirmProjectModal();
    ui.closeModal('modal-finance-sheet');
}

async function removeFinanceSheet(id) {
    if (!confirm("Deseja ocultar este projeto da visualização do Finance? (O projeto no Confirm não será apagado)")) return;
    ui.setLoader(true);
    try {
        state.finance.selectedSheets.delete(id);
        await api.deleteFinanceSheet(id);
        ui.toast("Projeto ocultado do Finance.", "success");
        await showFinance();
    } catch (err) { ui.toast(err.message, "error"); }
    finally { ui.setLoader(false); }
}

async function moveFinanceGroup(id, direction) {
    ui.setLoader(true);
    try {
        await api.updateFinanceGroupOrder(id, direction);
        await showFinance();
    } catch (err) { ui.toast(err.message, "error"); }
    finally { ui.setLoader(false); }
}

async function moveFinanceSheet(sheetId, groupId) {
    ui.setLoader(true);
    try {
        await api.saveFinanceSheet({ groupId: groupId || null }, sheetId);
        await showFinance();
    } catch (err) { ui.toast(err.message, "error"); }
    finally { ui.setLoader(false); }
}

function openFinanceGroupModal() {
    document.getElementById('input-finance-group-name').value = '';
    document.getElementById('modal-finance-group').classList.remove('hidden');
}

async function saveFinanceGroup() {
    const name = document.getElementById('input-finance-group-name').value.trim();
    if (!name) return;
    const btn = document.getElementById('btn-finance-group-save');
    ui.setBtnLoading(btn, true);
    try {
        await api.createFinanceGroup(name);
        ui.closeModal('modal-finance-group');
        await showFinance();
    } catch (err) { ui.toast(err.message, "error"); }
    finally { ui.setBtnLoading(btn, false); }
}

async function deleteFinanceGroup(id) {
    if (!confirm("Eliminar este grupo? As folhas ficarão sem grupo.")) return;
    ui.setLoader(true);
    try {
        await api.deleteFinanceGroup(id);
        await showFinance();
    } catch (err) { ui.toast(err.message, "error"); }
    finally { ui.setLoader(false); }
}

async function renameFinanceGroup(id) {
    const newName = prompt("Novo nome para o grupo:");
    if (!newName) return;
    ui.setLoader(true);
    try {
        await api.pb.collection('groups').update(id, { name: newName });
        await showFinance();
    } catch (err) { ui.toast(err.message, "error"); }
    finally { ui.setLoader(false); }
}

function toggleFinanceGroupCollapse(groupId) {
    if (state.finance.expandedGroups.has(groupId)) {
        state.finance.expandedGroups.delete(groupId);
    } else {
        state.finance.expandedGroups.clear(); // Fechar todos os outros
        state.finance.expandedGroups.add(groupId); // Abrir apenas o selecionado
    }
    localStorage.setItem('finance_expanded_groups', JSON.stringify(Array.from(state.finance.expandedGroups)));
    ui.renderFinanceDashboard(deleteFinanceGroup, removeFinanceSheet, null, renameFinanceGroup);
}

function toggleAllFinanceGroups() {
    state.finance.expandedGroups.clear(); // Apenas fecha todos para manter a regra de um por vez
    localStorage.setItem('finance_expanded_groups', JSON.stringify([]));
    ui.renderFinanceDashboard(deleteFinanceGroup, removeFinanceSheet, null, renameFinanceGroup);
}


function setFinanceSort(field) {
    if (state.finance.sortField === field) {
        state.finance.sortDirection = state.finance.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
        state.finance.sortField = field;
        if (['amountDuty', 'balance', 'paid', 'dutyPrepaid'].includes(field)) {
            state.finance.sortDirection = 'desc';
        } else {
            state.finance.sortDirection = 'asc';
        }
    }
    localStorage.setItem('finance_sort_field', state.finance.sortField);
    localStorage.setItem('finance_sort_direction', state.finance.sortDirection);
    ui.renderFinanceDashboard(deleteFinanceGroup, removeFinanceSheet, null, renameFinanceGroup);
}

function setFinanceSortPreset(presetKey) {
    if (!presetKey || presetKey === 'default') {
        state.finance.sortField = 'default';
        state.finance.sortDirection = 'asc';
    } else if (presetKey === 'pending_first' || presetKey === 'settled_first') {
        state.finance.sortField = presetKey;
        state.finance.sortDirection = 'asc';
    } else {
        const lastUnderscore = presetKey.lastIndexOf('_');
        if (lastUnderscore !== -1) {
            state.finance.sortField = presetKey.substring(0, lastUnderscore);
            state.finance.sortDirection = presetKey.substring(lastUnderscore + 1);
        } else {
            state.finance.sortField = presetKey;
            state.finance.sortDirection = 'asc';
        }
    }
    localStorage.setItem('finance_sort_field', state.finance.sortField);
    localStorage.setItem('finance_sort_direction', state.finance.sortDirection);
    ui.renderFinanceDashboard(deleteFinanceGroup, removeFinanceSheet, null, renameFinanceGroup);
}

function toggleFinanceSortDirection() {
    state.finance.sortDirection = state.finance.sortDirection === 'asc' ? 'desc' : 'asc';
    localStorage.setItem('finance_sort_direction', state.finance.sortDirection);
    ui.renderFinanceDashboard(deleteFinanceGroup, removeFinanceSheet, null, renameFinanceGroup);
}

function resetFinanceSort() {
    state.finance.sortField = 'default';
    state.finance.sortDirection = 'asc';
    localStorage.setItem('finance_sort_field', 'default');
    localStorage.setItem('finance_sort_direction', 'asc');
    ui.renderFinanceDashboard(deleteFinanceGroup, removeFinanceSheet, null, renameFinanceGroup);
}

function setFinanceViewMode(mode) {
    state.finance.viewMode = mode;
    localStorage.setItem('finance_view_mode', mode);
    ui.renderFinanceDashboard(deleteFinanceGroup, removeFinanceSheet, null, renameFinanceGroup);
}

function toggleSelectAllFinanceSheets(checked) {
    const sheets = state.finance.sheets || [];
    if (checked) {
        sheets.forEach(s => state.finance.selectedSheets.add(s.id));
    } else {
        state.finance.selectedSheets.clear();
    }
    ui.renderFinanceDashboard(deleteFinanceGroup, removeFinanceSheet, null, renameFinanceGroup);
}

function toggleSelectAllUnifiedSheets(checked) {
    const sheets = state.finance.sheets || [];
    if (state.finance.viewMode === 'selected' && !checked) {
        state.finance.selectedSheets.clear();
    } else {
        if (checked) {
            sheets.forEach(s => state.finance.selectedSheets.add(s.id));
        } else {
            state.finance.selectedSheets.clear();
        }
    }
    ui.renderFinanceDashboard(deleteFinanceGroup, removeFinanceSheet, null, renameFinanceGroup);
}

function toggleFinanceSheetSelect(sheetId, isChecked) {
    if (isChecked) {
        state.finance.selectedSheets.add(sheetId);
    } else {
        state.finance.selectedSheets.delete(sheetId);
    }
    const row = document.getElementById(`finance-row-${sheetId}`);
    if (row) {
        if (isChecked) row.classList.add('bg-blue-50/70');
        else row.classList.remove('bg-blue-50/70');
        const chk = row.querySelector('.finance-sheet-checkbox');
        if (chk) chk.checked = isChecked;
    }
    const uRow = document.getElementById(`finance-unified-row-${sheetId}`);
    if (uRow) {
        if (isChecked) uRow.classList.add('bg-blue-50/70');
        else uRow.classList.remove('bg-blue-50/70');
        const chk = uRow.querySelector('.finance-sheet-checkbox');
        if (chk) chk.checked = isChecked;
    }
    ui.updateFinanceBulkBar();

    // Se estiver no modo 'selected', atualizar o dashboard e sumário para refletir a nova seleção
    if (state.finance.viewMode === 'selected') {
        ui.renderFinanceDashboard(deleteFinanceGroup, removeFinanceSheet, null, renameFinanceGroup);
    }
}

function toggleSelectAllFinanceGroup(groupId, isChecked) {
    const validGroupIds = new Set(state.finance.groups.map(g => g.id));
    const sheets = state.finance.sheets || [];
    const groupSheets = groupId === 'ungrouped'
        ? sheets.filter(s => !s.groupId || !validGroupIds.has(s.groupId))
        : sheets.filter(s => s.groupId === groupId);

    groupSheets.forEach(s => {
        if (isChecked) {
            state.finance.selectedSheets.add(s.id);
        } else {
            state.finance.selectedSheets.delete(s.id);
        }
        const row = document.getElementById(`finance-row-${s.id}`);
        if (row) {
            if (isChecked) row.classList.add('bg-blue-50/70');
            else row.classList.remove('bg-blue-50/70');
            const chk = row.querySelector('.finance-sheet-checkbox');
            if (chk) chk.checked = isChecked;
        }
    });

    ui.updateFinanceBulkBar();
}

async function applyBulkFinanceGroupMove() {
    const select = document.getElementById('finance-bulk-target-group');
    const targetGroupId = select ? (select.value || null) : null;
    const selectedIds = Array.from(state.finance.selectedSheets || []);

    if (selectedIds.length === 0) {
        return ui.toast("Nenhuma folha selecionada.", "warning");
    }

    const targetGroupName = targetGroupId 
        ? (state.finance.groups.find(g => g.id === targetGroupId)?.name || 'Grupo Selecionado')
        : 'Sem Grupo';

    const btn = document.getElementById('btn-finance-bulk-apply');
    ui.setBtnLoading(btn, true);
    ui.setLoader(true, `A alocar ${selectedIds.length} folha(s) para "${targetGroupName}"...`);

    try {
        await api.saveBulkFinanceSheets(selectedIds, targetGroupId);
        state.finance.selectedSheets.clear();
        ui.toast(`${selectedIds.length} folha(s) alocada(s) com sucesso para "${targetGroupName}"!`, "success");
        await showFinance();
    } catch (err) {
        console.error("Erro ao alocar em lote:", err);
        ui.toast("Erro ao alocar folhas ao grupo: " + err.message, "error");
    } finally {
        ui.setLoader(false);
        ui.setBtnLoading(btn, false);
    }
}

function clearFinanceSelection() {
    state.finance.selectedSheets.clear();
    ui.renderFinanceDashboard(deleteFinanceGroup, removeFinanceSheet, null, renameFinanceGroup);
}

async function showDashboard() {
    if (!checkModulePermission('BILL')) return ui.toast('Acesso negado ao módulo BILL.', 'error');
    ui.setLoader(true);
    try {
        await api.fetchDashboardData();
        ui.showView('view-dashboard');
        ui.renderDashboard(openTable, openTableActions);
        ui.renderDashboardSummary();
    } catch (err) {
        console.error(err);
        ui.toast("Erro ao carregar dashboard.", "error");
    } finally {
        ui.setLoader(false);
    }
}

function toggleShowZeroTables(forceState = null) {
    if (typeof forceState === 'boolean') {
        state.showZeroBalanceTables = forceState;
    } else {
        state.showZeroBalanceTables = !state.showZeroBalanceTables;
    }
    ui.renderDashboard(openTable, openTableActions);
}

let currentNewTableModalMode = 'OLD';

async function populateBillSourcesDropdowns(selectedSource = null) {
    let sources = state.billSources;
    if (!sources) {
        sources = await api.fetchBillSources();
    }
    const projects = sources.projects || [];
    const groups = sources.groups || [];

    // Preencher select da barra de controle em tempo real (#bill-select-source)
    const selectBar = document.getElementById('bill-select-source');
    if (selectBar) {
        let html = `<option value="auto">Detecção Automática (Por Contentores/Nome)</option>`;
        if (groups.length > 0) {
            html += `<optgroup label="Lotes / Grupos Finance">`;
            groups.forEach(g => {
                html += `<option value="group:${g.id}">Lote: ${g.name}</option>`;
            });
            html += `</optgroup>`;
        }
        if (projects.length > 0) {
            html += `<optgroup label="Folhas Google Sheets (Confirm)">`;
            projects.forEach(p => {
                html += `<option value="sheet:${p.id}">Folha: ${p.name}</option>`;
            });
            html += `</optgroup>`;
        }
        selectBar.innerHTML = html;

        if (selectedSource && selectedSource.type && selectedSource.id) {
            selectBar.value = `${selectedSource.type}:${selectedSource.id}`;
        } else {
            selectBar.value = "auto";
        }
    }

    // Preencher select do modal de criação de nova tabela (#input-table-source-select)
    const selectModal = document.getElementById('input-table-source-select');
    if (selectModal) {
        let mHtml = `<option value="">-- Selecione uma folha ou lote --</option>`;
        if (groups.length > 0) {
            mHtml += `<optgroup label="Lotes / Grupos Finance">`;
            groups.forEach(g => {
                mHtml += `<option value="group:${g.id}">Lote: ${g.name}</option>`;
            });
            mHtml += `</optgroup>`;
        }
        if (projects.length > 0) {
            mHtml += `<optgroup label="Folhas Confirm">`;
            projects.forEach(p => {
                mHtml += `<option value="sheet:${p.id}">Folha: ${p.name}</option>`;
            });
            mHtml += `</optgroup>`;
        }
        selectModal.innerHTML = mHtml;
    }

    // Preencher datalist de contentores/folhas disponíveis para o modal de adicionar contentor
    const datalist = document.getElementById('list-available-containers');
    if (datalist && projects.length > 0) {
        datalist.innerHTML = projects.map(p => `<option value="${p.name}">Folha Confirm: ${p.name}</option>`).join('');
    }
}

async function loadAndRenderBillRealtime(tableId, sourceType = null, sourceId = null, refresh = false) {
    const loaderEl = document.getElementById('bill-sync-loader');
    if (loaderEl) loaderEl.classList.remove('hidden');
    try {
        const data = await api.fetchBillRealtimeData(tableId, sourceType, sourceId, refresh);
        ui.renderRealtimeBillDetails(data); // Sem permitir edição direta da tabela pois os dados vêm do Sheets
    } catch (err) {
        console.error("[BILL-REALTIME] Erro ao carregar dados:", err);
        ui.toast("Não foi possível sincronizar com o Google Sheets.", "error");
    } finally {
        if (loaderEl) loaderEl.classList.add('hidden');
    }
}

export function getBillTableModePolicy(tableName) {
    const name = String(tableName || '').trim();
    const isNacala = /nacala/i.test(name);
    const numMatch = name.match(/(\d+)/);
    const num = numMatch ? parseInt(numMatch[1], 10) : 0;

    if (isNacala) {
        // A partir do Bill - 2 Nacala: só actualização automática
        return num >= 2 ? 'NEW' : 'OLD';
    } else {
        // A partir do Bill - 68: só actualização automática
        return num >= 68 ? 'NEW' : 'OLD';
    }
}

export function getNextBillTableName(type = 'STANDARD', tables = (state.tables || [])) {
    if (type === 'NACALA') {
        let maxNum = 0;
        tables.forEach(t => {
            const name = String(t.name || '').trim();
            if (/nacala/i.test(name)) {
                const m = name.match(/(\d+)/);
                if (m) {
                    const n = parseInt(m[1], 10);
                    if (n > maxNum) maxNum = n;
                }
            }
        });
        const nextNum = maxNum > 0 ? maxNum + 1 : 1;
        return `BILL - ${nextNum} Nacala`;
    } else {
        let maxNum = 0;
        tables.forEach(t => {
            const name = String(t.name || '').trim();
            if (!/nacala/i.test(name)) {
                const m = name.match(/(\d+)/);
                if (m) {
                    const n = parseInt(m[1], 10);
                    if (n > maxNum) maxNum = n;
                }
            }
        });
        const nextNum = maxNum > 0 ? maxNum + 1 : 1;
        return `BILL - ${nextNum}`;
    }
}

async function openTable(id) {
    ui.setLoader(true);
    try {
        const table = state.tables.find(t => t.id === id);
        if (!table) throw new Error("Tabela não encontrada.");
        
        document.getElementById('current-table-title').innerText = table.name;
        document.getElementById('table-display-name').innerText = table.name;

        // 1. Carrega dados legados (PocketBase containers e balance)
        await api.fetchTableData(id);

        // 2. Determina a política estrita da tabela:
        // - BILL >= 68 ou Nacala >= 2: estritamente Actualização Automática (NEW), OLD oculto
        // - BILL < 68 ou Nacala < 2: estritamente Modo Manual (OLD), NEW oculto
        const policy = getBillTableModePolicy(table.name);
        const config = await api.fetchBillTableConfig(id);
        
        const mode = policy; // Força a política correta
        state.billMode = mode;

        ui.showView('view-table');

        // 3. Atualizar botões e fontes
        await populateBillSourcesDropdowns(config.source);
        ui.updateBillModeUI(mode, policy);

        if (mode === 'NEW') {
            await loadAndRenderBillRealtime(id, config.source?.type, config.source?.id, true);
        } else {
            ui.renderTableDetails(editContainer);
        }
    } catch (err) {
        console.error(err);
        ui.toast("Erro ao carregar tabela.", "error");
    } finally {
        ui.setLoader(false);
    }
}

async function setBillTableMode(mode) {
    if (!state.currentTableId) return;
    const table = state.tables.find(t => t.id === state.currentTableId);
    const policy = table ? getBillTableModePolicy(table.name) : null;
    if (policy && policy !== mode) {
        ui.toast(policy === 'NEW' 
            ? "A partir desta tabela a visualização é exclusivamente em Actualização Automática." 
            : "Esta tabela antiga utiliza exclusivamente o Modo Manual.", "info");
        return;
    }
    state.billMode = mode;
    ui.updateBillModeUI(mode, policy);

    // Salvar configuração da tabela
    const source = state.billConfig?.source || null;
    await api.saveBillTableConfig(state.currentTableId, { mode, source });

    if (mode === 'NEW') {
        ui.toast("Modo de actualização automática ativado.", "info");
        await loadAndRenderBillRealtime(state.currentTableId, source?.type, source?.id, true);
    } else {
        ui.toast("Modo manual ativado.", "info");
        ui.renderTableDetails(editContainer);
    }
}

async function onBillSourceChanged(val) {
    if (!state.currentTableId) return;
    let source = null;
    if (val && val !== 'auto') {
        const [type, id] = val.split(':');
        source = { type, id };
    }
    await api.saveBillTableConfig(state.currentTableId, { mode: 'NEW', source });
    await loadAndRenderBillRealtime(state.currentTableId, source?.type, source?.id, true);
    ui.toast("Fonte da folha atualizada!", "success");
}

async function refreshBillRealtimeData() {
    if (!state.currentTableId) return;
    const btnRefresh = document.getElementById('btn-bill-refresh');
    const icon = document.getElementById('bill-realtime-refresh-icon');

    // Ao clicar, o botão fica oculto durante a actualização
    if (btnRefresh) btnRefresh.classList.add('hidden');
    if (icon) icon.classList.add('animate-spin');

    try {
        const source = state.billConfig?.source || null;
        await loadAndRenderBillRealtime(state.currentTableId, source?.type, source?.id, true);
        ui.toast("Dados atualizados da folha Google Sheets!", "success");
    } finally {
        if (icon) icon.classList.remove('animate-spin');
        // E volta a aparecer depois de actualizado
        if (btnRefresh) btnRefresh.classList.remove('hidden');
    }
}

let currentNewTableVariation = 'STANDARD';

function setNewTableVariation(variation) {
    currentNewTableVariation = variation;
    const btnStandard = document.getElementById('btn-modal-var-standard');
    const btnNacala = document.getElementById('btn-modal-var-nacala');
    const inputName = document.getElementById('input-table-name');

    if (variation === 'NACALA') {
        if (btnNacala) btnNacala.className = "py-2 text-[10px] font-black uppercase rounded-lg transition-all bg-black text-white shadow-sm";
        if (btnStandard) btnStandard.className = "py-2 text-[10px] font-black uppercase rounded-lg transition-all text-gray-500 hover:text-black";
        if (inputName) inputName.value = getNextBillTableName('NACALA');
    } else {
        if (btnStandard) btnStandard.className = "py-2 text-[10px] font-black uppercase rounded-lg transition-all bg-black text-white shadow-sm";
        if (btnNacala) btnNacala.className = "py-2 text-[10px] font-black uppercase rounded-lg transition-all text-gray-500 hover:text-black";
        if (inputName) inputName.value = getNextBillTableName('STANDARD');
    }
}

function setNewTableModalType(mode) {
    currentNewTableModalMode = 'NEW';
}

function onNewTableSourceSelected(val) {
    if (!val || val === 'auto') return;
    const [type, id] = val.split(':');
    const sources = state.billSources;
    if (!sources) return;

    const inputName = document.getElementById('input-table-name');
    if (!inputName) return;

    if (type === 'sheet') {
        const p = sources.projects.find(x => x.id === id);
        if (p) inputName.value = p.name;
    } else if (type === 'group') {
        const g = sources.groups.find(x => x.id === id);
        if (g) inputName.value = g.name;
    }
}

async function createNewTable() {
    const name = document.getElementById('input-table-name').value.trim();
    if (!name) return ui.toast("Nome da referência é obrigatório.", "error");

    const btn = document.getElementById('modal-table-submit');
    ui.setBtnLoading(btn, true);

    try {
        let options = { mode: 'NEW' };
        const selectVal = document.getElementById('input-table-source-select')?.value;
        if (selectVal && selectVal !== 'auto') {
            const [type, id] = selectVal.split(':');
            options.source = { type, id };
        }

        const table = await api.createTable(name, options);
        ui.closeModal('modal-new-table');
        await showDashboard();
        if (table && table.id) {
            await openTable(table.id);
        }
    } catch (err) {
        ui.toast(err.message, "error");
    } finally {
        ui.setBtnLoading(btn, false);
    }
}

async function saveContainer() {
    const id_str = document.getElementById('input-id').value.trim();
    const duty = parseFloat(document.getElementById('input-duty').value) || 0;
    const freight = parseFloat(document.getElementById('input-freight').value) || 0;
    const editId = document.getElementById('edit-id').value;

    if (!id_str) return ui.toast("Identificação necessária.", "error");
    if (duty < 0 || freight < 0) return ui.toast("Valores não podem ser negativos.", "error");

    const btn = document.getElementById('btn-container-save');
    ui.setBtnLoading(btn, true);
    try {
        await api.saveContainerData({ table_id: state.currentTableId, container_id_str: id_str, duty, freight }, editId);
        ui.closeModal('modal-container');
        ui.toast(editId ? "Registo atualizado com sucesso!" : "Contentor registado com sucesso!", "success");
        await openTable(state.currentTableId);
    } catch (err) { 
        console.error("Erro ao guardar contentor:", err);
        ui.toast(err.message || "Erro ao guardar contentor.", "error"); 
    }
    finally { ui.setBtnLoading(btn, false); }
}

async function deleteContainer() {
    const editId = document.getElementById('edit-id').value;
    const btn = document.getElementById('btn-delete');
    if (editId && confirm("Eliminar registo permanentemente?")) {
        ui.setBtnLoading(btn, true);
        try {
            await api.deleteContainerData(editId);
            ui.closeModal('modal-container');
            ui.toast("Registo eliminado com sucesso.", "success");
            await openTable(state.currentTableId);
        } catch (err) { 
            console.error("Erro ao eliminar contentor:", err);
            ui.toast(err.message || "Erro ao eliminar contentor.", "error"); 
        }
        finally { ui.setBtnLoading(btn, false); }
    }
}

async function confirmPayment() {
    const date = document.getElementById('input-pay-date').value;
    const amount = parseFloat(document.getElementById('input-pay-amount').value) || 0;
    const type = document.getElementById('select-pay-type')?.value || 'ENTRADA';
    const note = document.getElementById('input-pay-note')?.value?.trim() || '';
    
    if (!date || amount < 0.01) return ui.toast("Verifique a data e o valor.", "error");

    const isSaida = type === 'SAIDA' || type === 'REFUND';
    const activeBalance = state.activeBalance || 0;

    // Se for ENTRADA (amortização de dívida) e o saldo for devedor (positivo), não deve exceder com margem de 0.01
    if (!isSaida && activeBalance > 0 && amount > (activeBalance + 0.01)) {
        return ui.toast("O valor de entrada excede o saldo devedor disponível.", "warning");
    }

    // Se for SAÍDA (reembolso de crédito excedente ao cliente) e o saldo for credor (negativo)
    if (isSaida && activeBalance < 0 && amount > (Math.abs(activeBalance) + 0.01)) {
        return ui.toast("O valor de saída excede o crédito disponível.", "warning");
    }

    const btn = document.getElementById('btn-payment-confirm');
    ui.setBtnLoading(btn, true);
    try {
        await api.registerPayment(state.currentTableId, amount, date, type, note);
        ui.closeModal('modal-payment');
        ui.toast(isSaida ? "Saída / Devolução registada com sucesso!" : "Pagamento registado com sucesso!", "success");
        await openTable(state.currentTableId);
    } catch (err) { 
        console.error("Erro ao registrar pagamento:", err);
        ui.toast("Erro ao registrar movimento: " + err.message, "error"); 
    }
    finally { ui.setBtnLoading(btn, false); }
}

async function confirmPaymentFull() {
    document.getElementById('input-pay-amount').value = Math.abs(state.activeBalance).toFixed(2);
    await confirmPayment();
}

// --- UTILITÁRIOS DE UI (COORDENAÇÃO) ---

function openTableActions(table, button) {
    const menu = document.createElement('div');
    menu.className = 'absolute bg-white border border-gray-200 rounded-lg shadow-lg z-50 py-1 min-w-[120px]';
    menu.style.top = (button.offsetTop + button.offsetHeight + 5) + 'px';
    menu.style.left = (button.offsetLeft - 100) + 'px';
    
    const editOption = document.createElement('button');
    editOption.className = 'w-full text-left px-4 py-2 text-xs hover:bg-gray-100';
    editOption.textContent = 'Editar';
    editOption.onclick = (e) => {
        e.stopPropagation();
        openEditTableModal(table);
        document.body.removeChild(menu);
    };
    
    const deleteOption = document.createElement('button');
    deleteOption.className = 'w-full text-left px-4 py-2 text-xs hover:bg-gray-100 text-red-600';
    deleteOption.textContent = 'Eliminar';
    deleteOption.onclick = async (e) => {
        e.stopPropagation();
        if (menu.parentElement) document.body.removeChild(menu);
        document.removeEventListener('click', closeMenu);
        if (confirm(`Eliminar tabela "${table.name}" e todos os dados associados?`)) {
            ui.setLoader(true);
            try {
                await api.deleteTable(table.id);
                ui.toast(`Tabela "${table.name}" eliminada com sucesso.`, "success");
                await showDashboard();
            } catch (err) {
                console.error("Erro ao eliminar tabela:", err);
                ui.toast("Erro ao eliminar tabela: " + err.message, "error");
            } finally {
                ui.setLoader(false);
            }
        }
    };
    
    menu.append(editOption, deleteOption);
    document.body.appendChild(menu);
    
    const closeMenu = (e) => {
        if (!menu.contains(e.target) && e.target !== button) {
            if (menu.parentElement) document.body.removeChild(menu);
            document.removeEventListener('click', closeMenu);
        }
    };
    setTimeout(() => document.addEventListener('click', closeMenu), 0);
}

function openEditTableModal(table) {
    document.getElementById('modal-new-table').classList.remove('hidden');
    document.getElementById('modal-table-title').innerText = 'Editar Tabela';
    document.getElementById('modal-table-submit').innerText = 'Atualizar Tabela';
    document.getElementById('input-table-name').value = table.name;
    
    // Ocultar seletores específicos de criação durante edição
    const varContainer = document.getElementById('modal-table-variation-container');
    const autoBadge = document.getElementById('modal-table-auto-badge');
    const groupSheet = document.getElementById('group-new-table-sheet');
    if (varContainer) varContainer.classList.add('hidden');
    if (autoBadge) autoBadge.classList.add('hidden');
    if (groupSheet) groupSheet.classList.add('hidden');

    const createBtn = document.getElementById('modal-table-submit');
    createBtn.className = 'w-full bg-blue-700 text-white py-3 rounded-lg font-bold uppercase text-xs hover:bg-blue-800 transition-all';
    
    createBtn.onclick = async () => {
        const newName = document.getElementById('input-table-name').value.trim();
        if (!newName) return ui.toast("Nome da tabela não pode estar vazio.", "warning");
        ui.setLoader(true);
        try {
            await api.updateTable(table.id, newName);
            ui.closeModal('modal-new-table');
            ui.toast("Tabela renomeada com sucesso!", "success");
            await showDashboard();
        } catch (err) { 
            console.error("Erro ao atualizar tabela:", err);
            ui.toast("Erro ao atualizar tabela: " + err.message, "error"); 
        }
        finally { ui.setLoader(false); resetTableModal(); }
    };
}

function resetTableModal() {
    document.getElementById('modal-table-title').innerText = 'Nova Tabela de Registo';
    document.getElementById('modal-table-submit').innerText = 'Criar Tabela';
    const createBtn = document.getElementById('modal-table-submit');
    createBtn.onclick = createNewTable;
    createBtn.className = 'w-full bg-black text-white py-3 rounded-lg font-bold uppercase text-xs hover:bg-gray-800 transition-all';
    
    // Mostrar seletores de criação
    const varContainer = document.getElementById('modal-table-variation-container');
    const autoBadge = document.getElementById('modal-table-auto-badge');
    const groupSheet = document.getElementById('group-new-table-sheet');
    if (varContainer) varContainer.classList.remove('hidden');
    if (autoBadge) autoBadge.classList.remove('hidden');
    if (groupSheet) groupSheet.classList.remove('hidden');

    currentNewTableModalMode = 'NEW';
    setNewTableVariation('STANDARD');
    populateBillSourcesDropdowns();
}

function openNewTableModal() {
    resetTableModal();
    document.getElementById('modal-new-table').classList.remove('hidden');
    const input = document.getElementById('input-table-name');
    if (input) {
        input.focus();
        input.select();
    }
}

function openContainerModal() {
    document.getElementById('modal-container').classList.remove('hidden');
    const isNewMode = state.billMode === 'NEW';
    document.getElementById('modal-container-title').innerText = isNewMode ? "Adicionar Folha / Contentor" : "Registo de Contentor";
    document.getElementById('btn-delete').classList.add('hidden');
    document.getElementById('edit-id').value = '';
    document.getElementById('input-id').value = '';
    document.getElementById('input-duty').value = '';
    document.getElementById('input-freight').value = '';

    const grid = document.getElementById('container-modal-values-grid');
    const badge = document.getElementById('container-modal-auto-badge');
    if (isNewMode) {
        if (grid) grid.classList.add('hidden');
        if (badge) badge.classList.remove('hidden');
    } else {
        if (grid) grid.classList.remove('hidden');
        if (badge) badge.classList.add('hidden');
    }
}

function editContainer(c) {
    if (state.billMode === 'NEW') {
        ui.toast("No modo NEW os dados são obtidos diretamente do Google Sheets e não podem ser editados.", "info");
        return;
    }
    document.getElementById('modal-container').classList.remove('hidden');
    document.getElementById('modal-container-title').innerText = "Editar Registo";
    document.getElementById('btn-delete').classList.remove('hidden');
    document.getElementById('edit-id').value = c.id;
    document.getElementById('input-id').value = c.container_id_str;
    document.getElementById('input-duty').value = c.duty;
    document.getElementById('input-freight').value = c.freight;
    const grid = document.getElementById('container-modal-values-grid');
    const badge = document.getElementById('container-modal-auto-badge');
    if (grid) grid.classList.remove('hidden');
    if (badge) badge.classList.add('hidden');
}

function handlePaymentTypeChange() {
    const typeSelect = document.getElementById('select-pay-type');
    const type = typeSelect ? typeSelect.value : 'ENTRADA';
    const isSaida = type === 'SAIDA' || type === 'REFUND';
    const headerEl = document.getElementById('modal-payment-header');
    const titleEl = document.getElementById('modal-payment-title');
    const confirmBtn = document.getElementById('btn-payment-confirm');
    const amountLabel = document.getElementById('payment-amount-label');

    if (isSaida) {
        if (headerEl) { headerEl.classList.remove('bg-green-50'); headerEl.classList.add('bg-amber-50'); }
        if (titleEl) { titleEl.innerText = 'Saída / Devolução a Credor'; titleEl.className = 'font-bold uppercase text-xs text-amber-800'; }
        if (confirmBtn) { confirmBtn.className = 'flex-1 bg-amber-600 text-white py-3.5 rounded-lg font-bold uppercase text-xs shadow-lg active:scale-95'; confirmBtn.innerText = 'Registrar Saída'; }
        if (amountLabel) amountLabel.innerText = 'Valor a Devolver / Pagar ao Credor';
    } else {
        if (headerEl) { headerEl.classList.remove('bg-amber-50'); headerEl.classList.add('bg-green-50'); }
        if (titleEl) { titleEl.innerText = 'Registo de Pagamento (Entrada)'; titleEl.className = 'font-bold uppercase text-xs text-green-800'; }
        if (confirmBtn) { confirmBtn.className = 'flex-1 bg-green-700 text-white py-3.5 rounded-lg font-bold uppercase text-xs shadow-lg active:scale-95'; confirmBtn.innerText = 'Registrar Pagamento'; }
        if (amountLabel) amountLabel.innerText = 'Valor a Receber (Amortização)';
    }
}
window.handlePaymentTypeChange = handlePaymentTypeChange;

function openPaymentModal() {
    if (Math.abs(state.activeBalance) < 0.01) return ui.toast("O balanço já está liquidado.", "info");
    document.getElementById('modal-payment').classList.remove('hidden');
    
    const balance = state.activeBalance;
    const isCredit = balance < 0;
    
    // Auto-selecionar o tipo sugerido: se há crédito (negativo), sugerir SAÍDA; se dívida (positivo), sugerir ENTRADA
    const typeSelect = document.getElementById('select-pay-type');
    if (typeSelect) {
        typeSelect.value = isCredit ? 'SAIDA' : 'ENTRADA';
    }

    const noteInput = document.getElementById('input-pay-note');
    if (noteInput) noteInput.value = '';

    document.getElementById('balance-label').textContent = isCredit ? 'CRÉDITO DISPONÍVEL (EXCEDENTE)' : 'SALDO A PAGAR (DEVEDOR)';
    document.getElementById('current-balance-display').innerText = utils.formatMZN(balance);
    document.getElementById('current-balance-display').className = `text-xl font-bold ${isCredit ? 'text-blue-700' : 'text-red-700'}`;
    document.getElementById('input-pay-amount').value = Math.abs(balance).toFixed(2);
    document.getElementById('input-pay-date').value = new Date().toISOString().split('T')[0];

    handlePaymentTypeChange();
}

function downloadTableAsImage() {
    utils.downloadElementAsImage('capture-area', `extrato-${state.currentTableId}`);
}

// --- EVENTOS INICIAIS ---



document.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        if (!document.getElementById('view-login').classList.contains('hidden')) handleLogin();
        else if (!document.getElementById('modal-new-table').classList.contains('hidden')) {
            const submitBtn = document.getElementById('modal-table-submit');
            if (submitBtn) submitBtn.click();
        }
        else if (!document.getElementById('modal-container').classList.contains('hidden')) saveContainer();
    }
});
// --- LÓGICA MÓDULO TEAM ---

async function showTeam() {
    if (!checkModulePermission('TEAM')) return ui.toast('Acesso negado ao módulo TEAM.', 'error');
    ui.setLoader(true);
    try {
        const tables = await api.fetchTeamDashboardData();
        
        if (tables.length > 0) {
            // Se já existe um relatório, abre o primeiro automaticamente
            await openTeamTable(tables[0].id);
        } else {
            // Se não existe, cria o relatório único padrão
            const newTable = await api.createTeamTable("RELATÓRIO GERAL");
            await openTeamTable(newTable.id);
        }
    } catch (err) {
        console.error(err);
        ui.toast("Erro ao aceder ao módulo de equipes.", "error");
    } finally {
        ui.setLoader(false);
    }
}

async function openTeamTable(id) {
    ui.setLoader(true);
    try {
        const table = api.state.team.tables.find(t => t.id === id);
        // O H1 agora é fixo como "TEAM", não alteramos mais o innerText do H1
        
        await api.fetchTeamTableData(id);
        ui.showView('view-team-table');
        ui.renderTeamTable(editTeamRecord);
    } catch (err) {
        console.error("Erro no OpenTeamTable:", err);
        ui.toast(`Erro ao carregar relatório: ${err.message}`, "error");
    } finally {
        ui.setLoader(false);
    }
}

function openNewTeamTableModal() {
    document.getElementById('input-team-table-name').value = '';
    document.getElementById('modal-team-table').classList.remove('hidden');
}

async function createTeamTable() {
    const name = document.getElementById('input-team-table-name').value.trim();
    if (!name) return;
    const btn = document.getElementById('btn-team-table-create');
    ui.setBtnLoading(btn, true);
    try {
        await api.createTeamTable(name);
        ui.closeModal('modal-team-table');
        await showTeam();
    } catch (err) { alert(err.message); }
    finally { ui.setBtnLoading(btn, false); }
}

function openTeamTableActions(table, button) {
    const menu = document.createElement('div');
    menu.className = 'absolute bg-white border border-gray-200 rounded-lg shadow-lg z-50 py-1 min-w-[120px]';
    menu.style.top = (button.offsetTop + button.offsetHeight + 5) + 'px';
    menu.style.left = (button.offsetLeft - 100) + 'px';
    
    const deleteOption = document.createElement('button');
    deleteOption.className = 'w-full text-left px-4 py-2 text-xs hover:bg-gray-100 text-red-600';
    deleteOption.textContent = 'Eliminar';
    deleteOption.onclick = async (e) => {
        e.stopPropagation();
        if (confirm(`Eliminar relatório "${table.name}"?`)) {
            ui.setLoader(true);
            try {
                await api.deleteTeamTable(table.id);
                document.body.removeChild(menu);
                await showTeam();
            } catch (err) { alert(err.message); }
            finally { ui.setLoader(false); }
        }
    };
    
    menu.append(deleteOption);
    document.body.appendChild(menu);
    const closeMenu = (e) => {
        if (!menu.contains(e.target) && e.target !== button) {
            document.body.removeChild(menu);
            document.removeEventListener('click', closeMenu);
        }
    };
    setTimeout(() => document.addEventListener('click', closeMenu), 0);
}

function openTeamGroupModal() {
    const name = prompt("Nome do Lote/Grupo (ex: Lote A):");
    if (name) createTeamGroup(name);
}

async function createTeamGroup(name) {
    ui.setLoader(true);
    try {
        await api.createTeamGroup(name, api.state.team.currentTableId);
        await openTeamTable(api.state.team.currentTableId);
    } catch (err) { alert(err.message); }
    finally { ui.setLoader(false); }
}

function openTeamRecordModal() {
    document.getElementById('modal-team-record').classList.remove('hidden');
    document.getElementById('team-record-modal-title').innerText = "Novo Registo (Equipes)";
    document.getElementById('btn-team-record-delete').classList.add('hidden');
    document.getElementById('team-record-id').value = '';
    
    // Reset inputs e valores padrão
    document.getElementById('input-team-container-id').value = '';
    
    // Valores Padrão
    const currentDate = new Date().toISOString().split('T')[0]; // Formato YYYY-MM-DD para input type="date"
    
    document.getElementById('team-val-interna').value = '115000';
    document.getElementById('team-val-maputo').value = '15000';
    document.getElementById('team-val-matola').value = '15000';
    const valInvestigacaoEl = document.getElementById('team-val-investigacao');
    if (valInvestigacaoEl) valInvestigacaoEl.value = '10000';
    const valConsignacaoEl = document.getElementById('team-val-consignacao') || document.getElementById('team-val-termos');
    if (valConsignacaoEl) valConsignacaoEl.value = '8000';
    
    ['interna', 'maputo', 'matola', 'investigacao', 'consignacao'].forEach(team => {
        const mEl = document.getElementById(`team-month-${team}`) || (team === 'consignacao' ? document.getElementById('team-month-termos') : null);
        const pEl = document.getElementById(`team-paid-${team}`) || (team === 'consignacao' ? document.getElementById('team-paid-termos') : null);
        if (mEl) mEl.value = '';
        if (pEl) pEl.checked = false;
    });

    // Populate Groups (Apenas lotes abertos / não fechados)
    populateTeamGroupsSelect();
}

function populateTeamGroupsSelect(currentGroupId = null) {
    const select = document.getElementById('select-team-group');
    if (!select) return;
    select.innerHTML = '';
    const defOpt = document.createElement('option');
    defOpt.value = "";
    defOpt.textContent = "Sem Lote / Grupo";
    select.appendChild(defOpt);

    const groups = api.state.team?.groups || [];
    const records = api.state.team?.records || [];

    const isRecordFullyPaid = (r) => {
        const isInterna = r.interna_paid || parseFloat(r.interna_val) === 0;
        const isMaputo = r.maputo_paid || parseFloat(r.maputo_val) === 0;
        const isMatola = r.matola_paid || parseFloat(r.matola_val) === 0;
        const isInvestigacao = r.investigacao_paid || parseFloat(r.investigacao_val) === 0 || r.investigacao_val === undefined || r.investigacao_val === '';
        const consignacaoVal = r.consignacao_val !== undefined ? r.consignacao_val : r.termos_val;
        const consignacaoPaid = r.consignacao_paid !== undefined ? r.consignacao_paid : r.termos_paid;
        const isConsignacao = consignacaoPaid || parseFloat(consignacaoVal) === 0;
        return isInterna && isMaputo && isMatola && isInvestigacao && isConsignacao;
    };

    groups.forEach(g => {
        const groupRecords = records.filter(r => r.group_id === g.id);
        // Um lote está fechado se tiver contentores e todos estiverem pagos
        const isClosed = groupRecords.length > 0 && groupRecords.every(r => isRecordFullyPaid(r));

        // Incluir se não estiver fechado, ou se for o grupo que o registo atual já possui
        if (!isClosed || (currentGroupId && g.id === currentGroupId)) {
            const opt = document.createElement('option');
            opt.value = g.id;
            opt.textContent = g.name + (isClosed ? ' (Fechado)' : '');
            select.appendChild(opt);
        }
    });

    if (currentGroupId) {
        select.value = currentGroupId;
    }
}

function editTeamRecord(r) {
    openTeamRecordModal();
    document.getElementById('team-record-modal-title').innerText = "Editar Registo";
    document.getElementById('btn-team-record-delete').classList.remove('hidden');
    document.getElementById('team-record-id').value = r.id;
    document.getElementById('input-team-container-id').value = r.container_id_str;
    
    // Repopular dropdown garantindo que o grupo atual do registo seja incluído
    populateTeamGroupsSelect(r.group_id || '');

    ['interna', 'maputo', 'matola', 'investigacao', 'consignacao'].forEach(team => {
        let val = r[`${team}_val`];
        let month = r[`${team}_month`];
        let paid = r[`${team}_paid`];
        
        if (team === 'consignacao') {
            if (val === undefined && r.termos_val !== undefined) val = r.termos_val;
            if (month === undefined && r.termos_month !== undefined) month = r.termos_month;
            if (paid === undefined && r.termos_paid !== undefined) paid = r.termos_paid;
        }

        const vEl = document.getElementById(`team-val-${team}`) || (team === 'consignacao' ? document.getElementById('team-val-termos') : null);
        const mEl = document.getElementById(`team-month-${team}`) || (team === 'consignacao' ? document.getElementById('team-month-termos') : null);
        const pEl = document.getElementById(`team-paid-${team}`) || (team === 'consignacao' ? document.getElementById('team-paid-termos') : null);

        if (vEl) vEl.value = val !== undefined && val !== null ? val : '';
        if (mEl) mEl.value = month || '';
        if (pEl) pEl.checked = !!paid;
    });
}

async function saveTeamRecord() {
    const containerId = document.getElementById('input-team-container-id').value.trim();
    if (!containerId) return ui.toast("ID do contentor é obrigatório.", "error");

    const getVal = (id, fallbackId) => {
        const el = document.getElementById(id) || (fallbackId ? document.getElementById(fallbackId) : null);
        return el ? parseFloat(el.value) || 0 : 0;
    };
    const getMonth = (id, fallbackId) => {
        const el = document.getElementById(id) || (fallbackId ? document.getElementById(fallbackId) : null);
        return el ? el.value : '';
    };
    const getPaid = (id, fallbackId) => {
        const el = document.getElementById(id) || (fallbackId ? document.getElementById(fallbackId) : null);
        return el ? el.checked : false;
    };

    const consignacaoVal = getVal('team-val-consignacao', 'team-val-termos');
    const consignacaoMonth = getMonth('team-month-consignacao', 'team-month-termos');
    const consignacaoPaid = getPaid('team-paid-consignacao', 'team-paid-termos');

    const data = {
        table_id: api.state.team.currentTableId,
        group_id: document.getElementById('select-team-group').value || null,
        container_id_str: containerId,
        interna_val: getVal('team-val-interna'),
        interna_month: getMonth('team-month-interna'),
        interna_paid: getPaid('team-paid-interna'),
        maputo_val: getVal('team-val-maputo'),
        maputo_month: getMonth('team-month-maputo'),
        maputo_paid: getPaid('team-paid-maputo'),
        matola_val: getVal('team-val-matola'),
        matola_month: getMonth('team-month-matola'),
        matola_paid: getPaid('team-paid-matola'),
        investigacao_val: getVal('team-val-investigacao'),
        investigacao_month: getMonth('team-month-investigacao'),
        investigacao_paid: getPaid('team-paid-investigacao'),
        consignacao_val: consignacaoVal,
        consignacao_month: consignacaoMonth,
        consignacao_paid: consignacaoPaid,
        termos_val: consignacaoVal,
        termos_month: consignacaoMonth,
        termos_paid: consignacaoPaid,
    };

    const btn = document.getElementById('btn-team-record-save');
    const editId = document.getElementById('team-record-id').value;
    ui.setBtnLoading(btn, true);
    try {
        await api.saveTeamRecord(data, editId);
        ui.closeModal('modal-team-record');
        await openTeamTable(api.state.team.currentTableId);
    } catch (err) { alert(err.message); }
    finally { ui.setBtnLoading(btn, false); }
}

async function deleteTeamRecord() {
    const id = document.getElementById('team-record-id').value;
    const btn = document.getElementById('btn-team-record-delete');
    if (id && confirm("Eliminar este registo permanentemente?")) {
        ui.setBtnLoading(btn, true);
        try {
            await api.deleteTeamRecord(id);
            ui.closeModal('modal-team-record');
            await openTeamTable(api.state.team.currentTableId);
        } catch (err) { alert(err.message); }
        finally { ui.setBtnLoading(btn, false); }
    }
}

function downloadTeamTableAsImage() {
    utils.downloadElementAsImage('team-capture-area', `relatorio-equipes-${api.state.team.currentTableId}`);
}

// --- LÓGICA MÓDULO TERM ---

async function showTerm() {
    if (!checkModulePermission('TERM')) return ui.toast('Acesso negado ao módulo TERM.', 'error');
    ui.setLoader(true);
    try {
        const tables = await api.fetchTermDashboardData();
        
        if (tables && tables.length > 0) {
            await openTermTable(tables[0].id);
        } else {
            // Se chegamos aqui e o estado de tabelas é vazio, mostramos o dashboard
            // para permitir que o utilizador tente criar a primeira tabela
            ui.showView('view-term-dashboard');
            ui.renderTermDashboard(openTermTable, null);
        }
    } catch (err) {
        console.error("Erro ao carregar TERM:", err);
        if (err.status === 404) {
            ui.toast("ERRO DE CONFIGURAÇÃO: As coleções 'term_tables' e 'term_records' não existem no seu PocketBase. O módulo não funcionará até que sejam criadas.", "error");
            ui.showView('view-term-dashboard');
        } else {
            ui.toast("Erro ao aceder ao módulo TERM: " + err.message, "error");
        }
    } finally {
        ui.setLoader(false);
    }
}

async function openTermTable(id) {
    ui.setLoader(true);
    try {
        await api.fetchTermTableData(id);
        ui.showView('view-term-table');
        ui.renderTermTable(editTermRecord);
    } catch (err) {
        console.error(err);
        ui.toast(`Erro ao carregar relatório TERM: ${err.message}`, "error");
    } finally {
        ui.setLoader(false);
    }
}

function openNewTermTableModal() {
    document.getElementById('input-term-table-name').value = '';
    document.getElementById('modal-term-table').classList.remove('hidden');
}

async function createTermTable() {
    const name = document.getElementById('input-term-table-name').value.trim();
    if (!name) return;
    const btn = document.getElementById('btn-term-table-create');
    ui.setBtnLoading(btn, true);
    try {
        await api.createTermTable(name);
        ui.closeModal('modal-term-table');
        await showTerm();
    } catch (err) { ui.toast(err.message, "error"); }
    finally { ui.setBtnLoading(btn, false); }
}

function openTermRecordModal() {
    document.getElementById('modal-term-record').classList.remove('hidden');
    document.getElementById('term-record-modal-title').innerText = "Novo Registo (TERM)";
    document.getElementById('btn-term-record-delete').classList.add('hidden');
    document.getElementById('term-record-id').value = '';
    
    document.getElementById('input-term-container-id').value = '';
    document.getElementById('input-term-eta').value = '';
    document.getElementById('input-term-tcs').value = '3';
    document.getElementById('input-term-unit').value = '16000';
    
    const statusSelect = document.getElementById('select-term-status');
    statusSelect.value = 'PENDING';
    statusSelect.disabled = false;
}

function editTermRecord(r) {
    openTermRecordModal();
    document.getElementById('term-record-modal-title').innerText = "Editar Registo TERM";
    document.getElementById('btn-term-record-delete').classList.remove('hidden');
    document.getElementById('term-record-id').value = r.id;
    
    document.getElementById('input-term-container-id').value = r.container_id_str;
    
    // Garantir que carregamos apenas a data (YYYY-MM-DD) para o input
    const pureDate = r.eta ? r.eta.split(' ')[0] : '';
    document.getElementById('input-term-eta').value = pureDate;
    
    document.getElementById('input-term-tcs').value = r.tcs;
    document.getElementById('input-term-unit').value = r.unit;
    document.getElementById('select-term-status').value = r.status;
    
    // Atualizar estado bloqueado/valor do status baseado na data carregada
    handleTermDateChange();
}

async function saveTermRecord() {
    const containerId = document.getElementById('input-term-container-id').value.trim();
    if (!containerId) return ui.toast("ID do contentor é obrigatório.", "error");

    const data = {
        table_id: api.state.term.currentTableId,
        container_id_str: containerId,
        eta: document.getElementById('input-term-eta').value,
        tcs: parseFloat(document.getElementById('input-term-tcs').value) || 0,
        unit: parseFloat(document.getElementById('input-term-unit').value) || 0,
        status: document.getElementById('select-term-status').value
    };

    const editId = document.getElementById('term-record-id').value;
    const btn = document.getElementById('btn-term-record-save');
    ui.setBtnLoading(btn, true);
    try {
        await api.saveTermRecord(data, editId);
        ui.closeModal('modal-term-record');
        await openTermTable(api.state.term.currentTableId);
    } catch (err) { ui.toast(err.message, "error"); }
    finally { ui.setBtnLoading(btn, false); }
}

async function deleteTermRecord() {
    const id = document.getElementById('term-record-id').value;
    const btn = document.getElementById('btn-term-record-delete');
    if (id && confirm("Eliminar este registo permanently?")) {
        ui.setBtnLoading(btn, true);
        try {
            await api.deleteTermRecord(id);
            ui.closeModal('modal-term-record');
            await openTermTable(api.state.term.currentTableId);
        } catch (err) { ui.toast(err.message, "error"); }
        finally { ui.setBtnLoading(btn, false); }
    }
}

function downloadTermTableAsImage() {
    utils.downloadElementAsImage('term-capture-area', `relatorio-term-${api.state.term.currentTableId}`);
}

function handleTermDateChange() {
    const etaInput = document.getElementById('input-term-eta');
    const statusSelect = document.getElementById('select-term-status');
    
    // Se já estiver como PAID, permitimos manter
    if (statusSelect.value === 'PAID') {
        statusSelect.disabled = false;
        return;
    }

    if (!etaInput.value) {
        statusSelect.disabled = false;
        return;
    }

    const selectedDate = new Date(etaInput.value + 'T00:00:00');
    const now = new Date();
    
    // Comparar apenas mês e ano
    const selectedMonth = selectedDate.getUTCMonth();
    const selectedYear = selectedDate.getUTCFullYear();
    
    const currentMonth = now.getUTCMonth();
    const currentYear = now.getUTCFullYear();

    if (selectedYear > currentYear || (selectedYear === currentYear && selectedMonth > currentMonth)) {
        statusSelect.value = 'NEXT';
    } else {
        statusSelect.value = 'PENDING';
    }
    
    // Deixamos habilitado para que o usuário possa trocar para PAID se necessário
    // Mas o valor automático PENDING/NEXT é sugerido pela data
    statusSelect.disabled = false; 
}

// --- MÓDULO CONFIRM ---
let currentConfirmRow = null;
let driveHistory = [];
let currentProjectSheetId = null; 
let currentProjectRootFolderId = null; 
let projectFoldersCache = null; // Cache de pastas para abertura instantânea




async function showConfirm() {
    if (!checkModulePermission('CONFIRM')) return ui.toast('Acesso negado ao módulo CONFIRM.', 'error');
    ui.showView('view-confirm-dashboard');
    if (!api.state.confirm) api.state.confirm = {};
    api.state.confirm.projectPage = 1;
    if (typeof window.setConfirmDashboardTab === 'function') {
        window.setConfirmDashboardTab('normal');
    }
    if (typeof window.refreshConfirmQueueCountBadge === 'function') {
        window.refreshConfirmQueueCountBadge();
    }
    loadConfirmProjects();
}

async function loadConfirmProjects() {
    try {
        const role = (api.pb.authStore.model?.role || 'USER').toUpperCase();
        const btnNewProject = document.getElementById('btn-confirm-new-project');
        if (btnNewProject) {
            btnNewProject.classList.toggle('hidden', role !== 'ADMIN');
        }
        const projects = await api.getConfirmProjects();
        if (!state.confirm) state.confirm = {};
        state.confirm.projects = projects;
        if (typeof window.loadProjectAssignmentsAndTeams === 'function') {
            await window.loadProjectAssignmentsAndTeams();
        }
        ui.renderConfirmProjects(projects);
    } catch (err) {
        console.error("Erro ao carregar projetos:", err);
    }
}

async function openConfirmProjectModal(projectId = null) {
    const role = api.pb.authStore.model?.role || 'USER';
    if (role !== 'ADMIN') {
        ui.toast("Acesso Negado: A criação/edição de projetos exige permissões de Administrador.", "error");
        return;
    }

    const title = document.getElementById('confirm-project-modal-title');
    const idInput = document.getElementById('input-project-id');
    const nameInput = document.getElementById('input-project-name');
    const sheetInput = document.getElementById('input-project-sheet-id');
    const driveInput = document.getElementById('input-project-drive-id');
    const dischargeInput = document.getElementById('input-project-discharge-date');
    const delContainer = document.getElementById('confirm-project-delete-container');

    if (projectId) {
        title.innerText = "EDITAR PROJETO";
        idInput.value = projectId;
        if (delContainer) delContainer.classList.remove('hidden');
        
        let p = state.confirm?.projects?.find(x => x.id === projectId);
        if (!p) {
            try {
                p = await api.pb.collection('confirm_projects').getOne(projectId);
            } catch (err) {
                console.error("Erro ao carregar dados do projeto no PocketBase:", err);
            }
        }

        if (p) {
            nameInput.value = p.name || p.title || '';
            sheetInput.value = p.sheetId || p.sheet_id || '';
            driveInput.value = p.folderId || p.folder_id || '';
            
            // Prefill discharge date
            let dDate = p.dischargeDate || p.discharge_date || '';
            const currentSheetId = p.sheetId || p.sheet_id;
            if (!dDate && state.confirm && state.confirm.sheetId === currentSheetId && state.confirm.dischargeDate) {
                dDate = state.confirm.dischargeDate;
            }
            if (dDate) {
                if (dDate.includes('T')) dDate = dDate.split('T')[0];
                dischargeInput.value = dDate;
            } else {
                dischargeInput.value = '';
            }
        }
        if (typeof window.populateProjectModalAssignmentFields === 'function') {
            await window.populateProjectModalAssignmentFields(p || { id: projectId });
        }
    } else {
        title.innerText = "NOVO PROJETO";
        idInput.value = "";
        nameInput.value = "";
        sheetInput.value = "";
        driveInput.value = "";
        dischargeInput.value = "";
        if (delContainer) delContainer.classList.add('hidden');
        if (typeof window.populateProjectModalAssignmentFields === 'function') {
            await window.populateProjectModalAssignmentFields(null);
        }
    }
    ui.openModal('modal-confirm-project');
}

async function saveConfirmProject() {
    const extractId = (str) => {
        if (!str) return "";
        // Extrair ID de URL do Sheets ou Drive
        const match = str.match(/[-\w]{25,}/);
        return match ? match[0] : str.trim();
    };

    const dischargeDate = document.getElementById('input-project-discharge-date').value;
    const projId = document.getElementById('input-project-id').value;
    const data = {
        name: document.getElementById('input-project-name').value.trim(),
        sheetId: extractId(document.getElementById('input-project-sheet-id').value),
        folderId: extractId(document.getElementById('input-project-drive-id').value),
        dischargeDate: dischargeDate || '' // Gravar no PocketBase
    };
    if (projId) data.id = projId;

    if (!data.name || !data.sheetId) return ui.toast("Nome e ID da Folha são obrigatórios.", "error");

    const btn = document.getElementById('btn-confirm-project-save');
    ui.setBtnLoading(btn, true);
    try {
        const savedProj = await api.saveConfirmProject(data);

        // Guardar atribuição de Responsável, Grupo e Cobertura selecionados no popup
        const ownerSel = document.getElementById('input-project-owner');
        const groupSel = document.getElementById('input-project-group');
        const covChk = document.getElementById('input-project-coverage-approved');
        const covReasonInput = document.getElementById('input-project-coverage-reason');
        if (ownerSel || groupSel) {
            const ownerId = ownerSel?.value || '';
            const ownerName = ownerId ? (ownerSel?.selectedOptions?.[0]?.dataset?.name || '') : '';
            const groupId = groupSel?.value || '';
            const groupName = groupId ? (groupSel?.selectedOptions?.[0]?.dataset?.name || '') : '';
            const groupCoverageApproved = Boolean(covChk?.checked && groupId);
            const coverageReason = groupCoverageApproved ? (covReasonInput?.value || '').trim() : '';
            await api.saveProjectAssignment({
                projectId: savedProj?.id || projId || '',
                sheetId: data.sheetId,
                projectName: data.name,
                ownerId,
                ownerName,
                groupId,
                groupName,
                groupCoverageApproved,
                coverageReason
            });
        }
        
        // Gravar a data de descarga na planilha (fallback / redundância)
        if (data.sheetId) {
            const noteText = dischargeDate ? `DISCHARGE_DATE:${dischargeDate}` : '';
            await api.updateGSheetNote(data.sheetId, "", 0, 0, noteText);
            api.syncAuditWarehouseDischargeDate(data.sheetId, dischargeDate || '').catch(() => {});
            
            if (state.confirm && state.confirm.sheetId === data.sheetId) {
                state.confirm.dischargeDate = dischargeDate;
                
                // Forçar atualização do estado em memória e ecrã de detalhes se estiver aberto
                if (window.currentActiveClient) {
                    await ui.showConfirmDetail(window.currentActiveClient, window.currentActiveClientIndex);
                }
            }
        }

        ui.closeModal('modal-confirm-project');
        loadConfirmProjects();
    } catch (err) {
        ui.toast("Erro ao gravar projeto: " + err.message, "error");
    } finally {
        ui.setBtnLoading(btn, false);
    }
}

async function deleteConfirmProject() {
    const id = document.getElementById('input-project-id').value;
    const btn = document.getElementById('btn-confirm-project-delete');
    if (!confirm("Tem a certeza que deseja eliminar este projeto?")) return;

    ui.setBtnLoading(btn, true);
    try {
        await api.deleteConfirmProject(id);
        ui.closeModal('modal-confirm-project');
        loadConfirmProjects();
    } catch (err) {
        ui.toast("Erro ao eliminar: " + err.message, "error");
    } finally {
        ui.setBtnLoading(btn, false);
    }
}

async function selectConfirmProject(sheetId, folderId, projectName = "CONFIRM") {
    // Registar o acesso do projeto para o ranking
    if (sheetId && typeof ui.registerProjectAccess === 'function') {
        ui.registerProjectAccess(sheetId, projectName);
    }
    ui.setLoader(true);
    currentProjectSheetId = sheetId; // Guardar para recarregar depois
    
    if (!state.confirm) state.confirm = {};
    state.confirm.sheetId = sheetId;
    state.confirm.projectName = projectName;

    // Se folderId não foi fornecido ou veio vazio, tentar resolver pelo projeto
    if (!folderId) {
        const found = state.confirm.projects?.find(x => x.sheetId === sheetId || x.id === sheetId || x.name === projectName);
        if (found && found.folderId) {
            folderId = found.folderId;
        } else {
            try {
                const list = await pb.collection('confirm_projects').getFullList({ filter: `sheetId = "${sheetId}" || name = "${projectName}"` });
                if (list && list.length > 0 && list[0].folderId) {
                    folderId = list[0].folderId;
                }
            } catch (e) {
                console.warn("[SELECT-PROJECT] Erro ao buscar folderId:", e);
            }
        }
    }

    state.confirm.folderId = folderId || '';
    currentProjectRootFolderId = folderId || '';
    driveHistory = folderId ? [folderId] : [];

    // Atualizar título da página
    const nameEl = document.getElementById('confirm-project-active-name');
    if (nameEl) nameEl.innerText = projectName;

    try {
        const projectRecord = state.confirm?.projects?.find(x => x.sheetId === sheetId);
        const data = await api.readGSheet(projectRecord || sheetId);
        
        // Extrair Data de Descarga do PocketBase, nota da célula A1 ou coluna da planilha
        state.confirm.dischargeDate = '';
        const pbDischarge = projectRecord ? (projectRecord.dischargeDate || projectRecord.discharge_date || '') : '';
        if (pbDischarge) {
            state.confirm.dischargeDate = pbDischarge;
            console.log(`[WAREHOUSE] Data de Descarga carregada do PocketBase: ${state.confirm.dischargeDate}`);
        } else if (state.confirm && state.confirm.notes && state.confirm.notes[0] && state.confirm.notes[0][0]) {
            const note = state.confirm.notes[0][0];
            if (note.startsWith("DISCHARGE_DATE:")) {
                state.confirm.dischargeDate = note.replace("DISCHARGE_DATE:", "").trim();
                console.log(`[WAREHOUSE] Data de Descarga carregada da planilha (nota A1 fallback): ${state.confirm.dischargeDate}`);
            }
        }
        
        // Fallback adicional: procurar coluna de data de descarga na própria planilha se ainda não tiver
        if (!state.confirm.dischargeDate && data && data.length > 1) {
            const header = (data[0] || []).map(c => String(c || '').toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim());
            const dColIdx = header.findIndex(c => c === 'DISCHARGE DATE' || c === 'DATA DESCARGA' || c === 'DATA DE DESCARGA');
            if (dColIdx !== -1) {
                for (let r = 1; r < data.length; r++) {
                    const val = String(data[r]?.[dColIdx] || '').trim();
                    if (val && val !== '—' && val !== '-') {
                        state.confirm.dischargeDate = val;
                        console.log(`[WAREHOUSE] Data de Descarga carregada de coluna da planilha: ${state.confirm.dischargeDate}`);
                        break;
                    }
                }
            }
        }
        
        const filterEl = document.getElementById('confirm-status-filter');
        if (filterEl) filterEl.value = 'PENDENTE';
        ui.renderConfirmList(data, "", 'PENDENTE');
        
        // Reconstruir locks ativos a partir dos eventos recentes (últimos 5 minutos)
        try {
            const recentEvents = await api.getRecentConfirmEvents(sheetId);
            window.activeConfirmLocks = {};
            const now = Date.now();
            recentEvents.forEach(record => {
                const row = Number(record.row_index);
                const type = record.type;
                const userId = record.user;
                const recordTime = new Date(record.created).getTime();
                
                // Ignorar se já passou de 5 minutos
                if (now - recordTime > 5 * 60 * 1000) return;
                
                if (type === 'LOCK') {
                    window.activeConfirmLocks[row] = {
                        user: record.payload?.name || 'Outro utilizador',
                        userId: userId,
                        timestamp: recordTime
                    };
                } else if (type === 'UNLOCK') {
                    if (window.activeConfirmLocks[row] && window.activeConfirmLocks[row].userId === userId) {
                        delete window.activeConfirmLocks[row];
                    }
                } else if (type === 'UPDATE') {
                    delete window.activeConfirmLocks[row];
                }
            });
        } catch (err) {
            console.warn("Erro ao reconstruir locks recentes:", err);
        }
        
        // Subscrever eventos realtime para este GSheet
        if (typeof api.subscribeConfirmEvents === 'function' && typeof ui.handleConfirmRealtimeEvent === 'function') {
            api.subscribeConfirmEvents(sheetId, ui.handleConfirmRealtimeEvent);
        }

        // Subscrever eventos de banco em tempo real
        if (typeof api.subscribeBankEvents === 'function' && typeof ui.handleBankRealtimeEvent === 'function') {
            api.subscribeBankEvents(ui.handleBankRealtimeEvent);
        }

        // Iniciar polling de atualizações externas da planilha
        startGSheetPolling(sheetId);
        
        // Configura o explorador de Drive
        currentProjectRootFolderId = folderId || state.confirm?.folderId || currentProjectRootFolderId;
        state.confirm.folderId = currentProjectRootFolderId;
        driveHistory = currentProjectRootFolderId ? [currentProjectRootFolderId] : []; 
        ui.showView('view-confirm-table');
        
        // Carregar cache de pastas em background para abertura instantânea depois
        projectFoldersCache = null;
        state.confirm.activeClientFolderId = null;
        state.confirm.activeClientFolderPattern = null;
        if (currentProjectRootFolderId) {
            api.listGDriveFiles(currentProjectRootFolderId, { updateState: false }).then(files => {
                projectFoldersCache = files.filter(f => f.mimeType === 'application/vnd.google-apps.folder');
                console.log(`[CACHE] ${projectFoldersCache.length} pastas mapeadas para este projeto.`);
            }).catch(err => console.error("Erro ao carregar cache de pastas:", err));
        }

        // Carrega o drive explorer somente ao abrir um cliente (autoOpenClientFolder cuidará disso)
        // if (folderId && folderId.trim() !== "") {
        //     openDriveExplorer(folderId, true); 
        // } else {
        //
        // }




    } catch (err) {
        ui.toast("Erro ao carregar projeto: " + err.message, "error");
    } finally {
        ui.setLoader(false);
    }
}

function handleConfirmSearch() {
    const filterText = document.getElementById('input-confirm-search')?.value || '';
    const statusFilter = document.getElementById('confirm-status-filter')?.value || 'TODOS';
    ui.renderConfirmList(api.state.confirm.data, filterText, statusFilter, true);
}

function handleConfirmProjectSearch() {
    const searchInput = document.getElementById('input-confirm-project-search');
    const filterText = searchInput ? searchInput.value.toLowerCase().trim() : '';
    const projects = api.state.confirm?.projects || [];
    if (api.state.confirm) {
        api.state.confirm.projectPage = 1;
    }
    if (filterText) {
        const filtered = projects.filter(p => p.name.toLowerCase().includes(filterText));
        ui.renderConfirmProjects(filtered, true); 
    } else {
        ui.renderConfirmProjects(projects, false);
    }
}

function refreshConfirmProjectsView() {
    const searchInput = document.getElementById('input-confirm-project-search');
    const filterText = searchInput ? searchInput.value.toLowerCase().trim() : '';
    const allProjects = api.state.confirm?.projects || [];
    if (filterText) {
        const filtered = allProjects.filter(p => p.name.toLowerCase().includes(filterText));
        ui.renderConfirmProjects(filtered, true);
    } else {
        ui.renderConfirmProjects(allProjects, false);
    }
}

function setConfirmProjectInterval(pageVal) {
    if (!api.state.confirm) api.state.confirm = {};
    if (pageVal === 'all') {
        api.state.confirm.projectPageSize = 'all';
        api.state.confirm.projectPage = 1;
    } else {
        const p = parseInt(pageVal, 10) || 1;
        api.state.confirm.projectPage = p;
        if (api.state.confirm.projectPageSize === 'all') {
            api.state.confirm.projectPageSize = 30;
        }
    }
    refreshConfirmProjectsView();
}

function prevConfirmProjectPage() {
    if (!api.state.confirm) api.state.confirm = {};
    const cur = api.state.confirm.projectPage || 1;
    if (cur > 1) {
        api.state.confirm.projectPage = cur - 1;
        refreshConfirmProjectsView();
    }
}

function nextConfirmProjectPage() {
    if (!api.state.confirm) api.state.confirm = {};
    const cur = api.state.confirm.projectPage || 1;
    api.state.confirm.projectPage = cur + 1;
    refreshConfirmProjectsView();
}

function setConfirmProjectPageSize(sizeVal) {
    if (!api.state.confirm) api.state.confirm = {};
    if (sizeVal === 'all') {
        api.state.confirm.projectPageSize = 'all';
    } else {
        api.state.confirm.projectPageSize = parseInt(sizeVal, 10) || 30;
    }
    api.state.confirm.projectPage = 1;
    refreshConfirmProjectsView();
}

function openAddConfirmArticleModal() {
    const role = api.pb.authStore.model?.role || 'USER';
    if (role !== 'ADMIN') {
        ui.toast("Apenas administradores podem adicionar artigos.", "warning");
        return;
    }
    const client = window.currentActiveClient;
    const clientIndex = window.currentActiveClientIndex;
    if (!client) {
        ui.toast("Selecione um cliente primeiro.", "warning");
        return;
    }

    const infoEl = document.getElementById('modal-add-art-client-info');
    if (infoEl) {
        infoEl.innerText = `Cliente: ${client.displayName || 'SEM NOME'} (${clientIndex || '---'})`;
    }

    // Limpar campos
    document.getElementById('input-add-art-order').value = '';
    document.getElementById('input-add-art-cbm').value = '';
    document.getElementById('input-add-art-desc').value = '';
    document.getElementById('input-add-art-paid').value = '';
    document.getElementById('input-add-art-duty-prepaid').value = '0';
    document.getElementById('select-add-art-bank').value = 'BIM JUPITER';
    document.getElementById('select-add-art-status').value = 'PENDENTE';
    const fileInput = document.getElementById('input-add-art-files');
    if (fileInput) fileInput.value = '';

    ui.openModal('modal-confirm-add-article');
    const orderInput = document.getElementById('input-add-art-order');
    if (orderInput) orderInput.focus();
}

async function submitAddConfirmArticle(e) {
    e.preventDefault();
    const role = api.pb.authStore.model?.role || 'USER';
    if (role !== 'ADMIN') {
        ui.toast("Apenas administradores podem adicionar artigos.", "error");
        return;
    }
    const client = window.currentActiveClient;
    const clientIndex = window.currentActiveClientIndex;
    if (!client) return;

    const orderNumber = document.getElementById('input-add-art-order').value.trim();
    const cbm = parseFloat(document.getElementById('input-add-art-cbm').value) || 0;
    const desc = document.getElementById('input-add-art-desc').value.trim();
    const paid = parseFloat(document.getElementById('input-add-art-paid').value) || 0;
    const dutyPrepaid = parseFloat(document.getElementById('input-add-art-duty-prepaid').value) || 0;
    const bank = document.getElementById('select-add-art-bank').value;
    const status = document.getElementById('select-add-art-status').value;
    const fileInput = document.getElementById('input-add-art-files');
    const files = fileInput && fileInput.files ? Array.from(fileInput.files) : [];

    if (!orderNumber) {
        ui.toast("Número da ordem é obrigatório.", "error");
        return;
    }

    const btn = document.getElementById('btn-save-confirm-add-art');
    ui.setBtnLoading(btn, true, "A gravar...");
    ui.setLoader(true, "A gravar artigo e a carregar suportes...");

    try {
        const projectName = document.getElementById('confirm-project-active-name')?.textContent?.trim() || '';
        const formData = new FormData();

        let clientPhone = client.phone || '';
        if (!clientPhone && client.rows && client.rows.length > 0) {
            const cols = api.state.confirm?.columns || [];
            const pIdx = cols.findIndex(c => {
                const clean = String(c || '').toUpperCase();
                return clean.includes('PHONE') || clean.includes('TELEFONE') || clean.includes('CONTACTO');
            });
            if (pIdx !== -1) {
                clientPhone = client.rows[0]?.originalRow?.[pIdx] || '';
            }
        }

        const currentAuthUser = api.pb.authStore.model;
        const uploaderName = currentAuthUser?.name || currentAuthUser?.email || 'Utilizador';
        const uploaderId = currentAuthUser?.id || '';

        const payload = {
            container: projectName,
            projectId: api.state.confirm?.projectId,
            uploaderName,
            uploaderId,
            client: {
                no: clientIndex,
                name: client.displayName,
                phone: clientPhone,
                idCode: client.displayIdCode || ''
            },
            articles: [
                {
                    orderNumber,
                    cbm,
                    description: desc,
                    dutyPrepaid,
                    paid,
                    bank,
                    status
                }
            ]
        };

        formData.append('data', JSON.stringify(payload));
        files.forEach(f => formData.append('files', f));

        const result = await api.fillConfirmClient(formData);
        ui.closeModal('modal-confirm-add-article');
        ui.toast(result.message || "Artigo adicionado com sucesso!", "success");

        if (files.length > 0 && api.state.confirm?.sheetId) {
            api.logConfirmAudit(api.state.confirm.sheetId, clientIndex, client.displayName, 'DOC_UPLOAD', {
                filesCount: files.length,
                fileNames: files.map(f => f.name).join(', ')
            });
        }

        // Recarregar dados do projeto
        if (api.state.confirm?.sheetId) {
            await selectConfirmProject(api.state.confirm.sheetId, api.state.confirm.folderId, projectName);
            // Reabrir o mesmo cliente
            if (clientIndex) {
                setTimeout(async () => {
                    const freshClient = api.state.confirm?.groupedClients?.find(c => String(c.no) === String(clientIndex) || c.displayName === client.displayName);
                    if (freshClient) {
                        await ui.showConfirmDetail(freshClient, clientIndex);
                    }
                    if (result.clientFolderId) {
                        openDriveExplorer(result.clientFolderId);
                    }
                }, 600);
            }
        }
    } catch (err) {
        console.error("Erro ao adicionar artigo:", err);
        ui.toast("Erro ao adicionar artigo: " + err.message, "error");
    } finally {
        ui.setBtnLoading(btn, false);
        ui.setLoader(false);
    }
}

function openAddConfirmClientModal() {
    const role = (api.pb.authStore.model?.role || 'USER').toUpperCase();
    if (role !== 'ADMIN') {
        ui.toast('Acesso Negado: Adicionar novo cliente na folha exige permissões de Administrador.', 'error');
        return;
    }
    const projectName = document.getElementById('confirm-project-active-name')?.textContent?.trim() || '';
    const infoEl = document.getElementById('modal-add-client-project-info');
    if (infoEl) {
        infoEl.innerText = `Contentor: ${projectName || 'CONFIRM'}`;
    }

    document.getElementById('input-new-client-no').value = '';
    document.getElementById('input-new-client-name').value = '';
    document.getElementById('input-new-client-phone').value = '';
    document.getElementById('input-new-client-idcode').value = '';
    document.getElementById('input-new-client-order').value = '';
    document.getElementById('input-new-client-desc').value = '';
    document.getElementById('input-new-client-cbm').value = '';
    document.getElementById('input-new-client-paid').value = '';
    document.getElementById('select-new-client-bank').value = 'BIM JUPITER';
    const fileInput = document.getElementById('input-new-client-files');
    if (fileInput) fileInput.value = '';

    ui.openModal('modal-confirm-add-client');
    const nameInput = document.getElementById('input-new-client-name');
    if (nameInput) nameInput.focus();
}

async function submitAddConfirmClient(e) {
    e.preventDefault();
    const role = (api.pb.authStore.model?.role || 'USER').toUpperCase();
    if (role !== 'ADMIN') {
        ui.toast('Acesso Negado: Adicionar novo cliente na folha exige permissões de Administrador.', 'error');
        return;
    }
    const projectName = document.getElementById('confirm-project-active-name')?.textContent?.trim() || '';
    const name = document.getElementById('input-new-client-name').value.trim();
    const phone = document.getElementById('input-new-client-phone').value.trim();
    const idCode = document.getElementById('input-new-client-idcode').value.trim();
    const no = document.getElementById('input-new-client-no').value.trim();

    const orderNumber = document.getElementById('input-new-client-order').value.trim();
    const cbm = parseFloat(document.getElementById('input-new-client-cbm').value) || 0;
    const desc = document.getElementById('input-new-client-desc').value.trim();
    const paid = parseFloat(document.getElementById('input-new-client-paid').value) || 0;
    const bank = document.getElementById('select-new-client-bank').value;
    const fileInput = document.getElementById('input-new-client-files');
    const files = fileInput && fileInput.files ? Array.from(fileInput.files) : [];

    if (!name || !orderNumber) {
        ui.toast("Nome do cliente e número da ordem são obrigatórios.", "error");
        return;
    }

    const btn = document.getElementById('btn-save-confirm-add-client');
    ui.setBtnLoading(btn, true, "A cadastrar...");
    ui.setLoader(true, "A registar cliente e a carregar suportes...");

    try {
        const currentAuthUser = api.pb.authStore.model;
        const uploaderName = currentAuthUser?.name || currentAuthUser?.email || 'Utilizador';
        const uploaderId = currentAuthUser?.id || '';

        const formData = new FormData();
        const payload = {
            container: projectName,
            projectId: api.state.confirm?.projectId,
            uploaderName,
            uploaderId,
            client: {
                no: no || undefined,
                name,
                phone,
                idCode
            },
            articles: [
                {
                    orderNumber,
                    cbm,
                    description: desc,
                    paid,
                    bank,
                    status: 'PENDENTE'
                }
            ]
        };

        formData.append('data', JSON.stringify(payload));
        files.forEach(f => formData.append('files', f));

        const result = await api.fillConfirmClient(formData);
        ui.closeModal('modal-confirm-add-client');
        ui.toast(result.message || "Cliente cadastrado com sucesso!", "success");

        // Recarregar dados do projeto
        if (api.state.confirm?.sheetId) {
            await selectConfirmProject(api.state.confirm.sheetId, api.state.confirm.folderId, projectName);
        }
    } catch (err) {
        console.error("Erro ao cadastrar cliente:", err);
        ui.toast("Erro ao cadastrar cliente: " + err.message, "error");
    } finally {
        ui.setBtnLoading(btn, false);
        ui.setLoader(false);
    }
}


// --- SINCRONIZAÇÃO EM TEMPO REAL & OTIMISTA DE SUPORTES (GOOGLE DRIVE) ---
const recentDriveUploads = new Map(); // folderId -> Array<{ file, expiresAt }>
const recentDriveDeletes = new Map(); // fileId -> expiresAt
let lastRenderedDriveSignature = '';
let drivePollingInterval = null;
let drivePollingActive = false;
let driveUploadInFlight = false;

function registerOptimisticDriveUpload(folderId, fileObj) {
    if (!folderId || !fileObj || !fileObj.id) return;
    recentDriveDeletes.delete(fileObj.id);
    const now = Date.now();
    const list = (recentDriveUploads.get(folderId) || []).filter(item => item.expiresAt > now && item.file?.id !== fileObj.id);
    list.push({ file: fileObj, expiresAt: now + 45000 }); // 45s TTL contra atraso de indexação do Google Drive
    recentDriveUploads.set(folderId, list);
}

function registerOptimisticDriveDelete(folderId, fileId) {
    if (!fileId) return;
    const now = Date.now();
    recentDriveDeletes.set(fileId, now + 20000);
    if (folderId && recentDriveUploads.has(folderId)) {
        const filtered = recentDriveUploads.get(folderId).filter(item => item.file?.id !== fileId);
        recentDriveUploads.set(folderId, filtered);
    }
}

function mergeDriveFilesWithOptimistic(folderId, serverFiles) {
    const now = Date.now();
    for (const [fId, exp] of recentDriveDeletes.entries()) {
        if (exp <= now) recentDriveDeletes.delete(fId);
    }

    const base = (Array.isArray(serverFiles) ? serverFiles : []).filter(f => f && f.id && !recentDriveDeletes.has(f.id));
    const byId = new Map();
    base.forEach(f => byId.set(f.id, f));

    if (folderId && recentDriveUploads.has(folderId)) {
        const validUploads = recentDriveUploads.get(folderId).filter(item => item.expiresAt > now && item.file?.id && !recentDriveDeletes.has(item.file.id));
        recentDriveUploads.set(folderId, validUploads);
        validUploads.forEach(({ file }) => {
            if (!byId.has(file.id)) {
                byId.set(file.id, file);
            }
        });
    }

    const merged = Array.from(byId.values());
    merged.sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' }));
    return merged;
}

function getDriveFilesSignature(folderId, files) {
    return `${folderId || ''}::` + (files || []).map(f => `${f.id}:${f.name}:${f.modifiedTime || f.createdTime || ''}`).join('|');
}

function applyDriveFilesToUI(folderId, files, { forceRender = false } = {}) {
    if (!api.state.confirm) api.state.confirm = {};
    api.state.confirm.driveFiles = files || [];

    const sig = getDriveFilesSignature(folderId, files);
    if (!forceRender && sig === lastRenderedDriveSignature) {
        return false;
    }
    lastRenderedDriveSignature = sig;

    ui.renderDriveFiles(files, folderId);

    const miniSide = document.getElementById('mini-filter-drive-side');
    if (miniSide && miniSide.classList.contains('w-80')) {
        ui.renderDriveFiles(files, folderId, 'mini-filter-drive-content');
    }
    return true;
}

async function refreshDriveExplorerSilent(folderId = null, { forceRender = false } = {}) {
    const input = document.getElementById('input-confirm-drive-id');
    const id = folderId || (input ? input.value.trim() : null) || api.state.confirm?.activeClientFolderId;
    if (!id) return;

    try {
        const serverFiles = await api.listGDriveFiles(id, { updateState: false });
        // Verificar se a pasta ativa ainda é a mesma após o await
        const currentActiveId = api.state.confirm?.activeClientFolderId || (input ? input.value.trim() : null);
        if (currentActiveId && currentActiveId !== id) return;

        const merged = mergeDriveFilesWithOptimistic(id, serverFiles);
        applyDriveFilesToUI(id, merged, { forceRender });
    } catch (err) {
        console.warn("[DRIVE-SYNC] Erro na atualização silenciosa:", err.message);
    }
}

function applyRealtimeDriveEvent(payload) {
    if (!payload) return;

    if (payload.folderCreated || payload.action === 'FOLDER_CREATED') {
        projectFoldersCache = null;
    }

    const detailView = document.getElementById('view-confirm-client-detail');
    const isClientDetailOpen = detailView && !detailView.classList.contains('hidden') && window.currentActiveClient;
    if (!isClientDetailOpen) return;

    const activeFolderId = api.state.confirm?.activeClientFolderId || document.getElementById('input-confirm-drive-id')?.value?.trim() || '';
    const activeNo = String(window.currentActiveClient?.no || '').split('.')[0].split(',')[0].trim();
    const activeName = String(window.currentActiveClient?.displayName || window.currentActiveClient?.name || '').trim().toUpperCase();
    const eventNo = String(payload.clientNo || '').split('.')[0].split(',')[0].trim();
    const eventName = String(payload.clientName || '').trim().toUpperCase();

    const matchesFolder = Boolean(activeFolderId && payload.folderId && activeFolderId === payload.folderId);
    const matchesClient = Boolean(
        (activeNo && eventNo && activeNo === eventNo && (!activeName || !eventName || activeName === eventName)) ||
        (!activeNo && activeName && eventName && activeName === eventName)
    );

    if (!matchesFolder && !matchesClient) return;

    const targetFolderId = payload.folderId || activeFolderId;
    if (!targetFolderId) return;

    // Se o utilizador ainda não tinha pasta vinculada (ex: estava a ver "Pasta não encontrada"), vincular agora!
    if (!activeFolderId && targetFolderId) {
        if (!api.state.confirm) api.state.confirm = {};
        api.state.confirm.activeClientFolderId = targetFolderId;
        const inputHidden = document.getElementById('input-confirm-drive-id');
        if (inputHidden) inputHidden.value = targetFolderId;
        lastRenderedDriveSignature = '';
    }

    if (payload.action === 'UPLOAD' && payload.file && payload.file.id) {
        registerOptimisticDriveUpload(targetFolderId, payload.file);
        const currentFiles = matchesFolder ? (api.state.confirm?.driveFiles || []) : [];
        const merged = mergeDriveFilesWithOptimistic(targetFolderId, currentFiles);
        applyDriveFilesToUI(targetFolderId, merged, { forceRender: true });
        setTimeout(() => refreshDriveExplorerSilent(targetFolderId), 1500);
    } else if (payload.action === 'DELETE' && payload.fileId) {
        registerOptimisticDriveDelete(targetFolderId, payload.fileId);
        const currentFiles = api.state.confirm?.driveFiles || [];
        const merged = mergeDriveFilesWithOptimistic(targetFolderId, currentFiles);
        applyDriveFilesToUI(targetFolderId, merged, { forceRender: true });
        setTimeout(() => refreshDriveExplorerSilent(targetFolderId), 1500);
    } else {
        refreshDriveExplorerSilent(targetFolderId, { forceRender: true });
    }
}

function startDrivePolling() {
    if (drivePollingInterval) return;
    drivePollingInterval = setInterval(async () => {
        if (drivePollingActive || driveUploadInFlight) return;
        if (document.visibilityState !== 'visible') return;

        const detailView = document.getElementById('view-confirm-client-detail');
        if (!detailView || detailView.classList.contains('hidden') || !window.currentActiveClient) return;

        drivePollingActive = true;
        try {
            const activeFolderId = api.state.confirm?.activeClientFolderId || document.getElementById('input-confirm-drive-id')?.value?.trim();
            if (activeFolderId) {
                await refreshDriveExplorerSilent(activeFolderId);
            } else {
                // Caso a pasta ainda não exista, verificar se foi criada externamente no Google Drive
                const rootId = currentProjectRootFolderId || api.state.confirm?.folderId;
                if (rootId && window.currentActiveClient) {
                    const files = await api.listGDriveFiles(rootId, { updateState: false });
                    const folders = (files || []).filter(f => f.mimeType === 'application/vnd.google-apps.folder');
                    projectFoldersCache = folders;

                    const canonicalize = (str) => String(str || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/[^A-Z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
                    const cleanCode = String(window.currentActiveClient.no || '').split('.')[0].split(',')[0].trim();
                    const clientName = window.currentActiveClient.displayName || window.currentActiveClient.name || '';
                    const comNoNorm = canonicalize(`${cleanCode} ${clientName}`);
                    const nomeNorm = canonicalize(clientName);
                    const idCodeNorm = canonicalize(window.currentActiveClient.idCode || window.currentActiveClient.displayIdCode || '');

                    let targetFolder = (idCodeNorm && folders.find(f => canonicalize(f.name) === idCodeNorm)) ||
                                       (comNoNorm && folders.find(f => canonicalize(f.name) === comNoNorm)) ||
                                       (nomeNorm && folders.find(f => canonicalize(f.name) === nomeNorm)) ||
                                       folders.find(f => {
                                           const norm = canonicalize(f.name);
                                           return (comNoNorm && norm.includes(comNoNorm)) || (idCodeNorm && norm.includes(idCodeNorm));
                                       }) || null;

                    if (targetFolder) {
                        if (!api.state.confirm) api.state.confirm = {};
                        api.state.confirm.activeClientFolderId = targetFolder.id;
                        api.state.confirm.activeClientFolderPattern = `${rootId}::${comNoNorm}`;
                        const inputHidden = document.getElementById('input-confirm-drive-id');
                        if (inputHidden) inputHidden.value = targetFolder.id;
                        lastRenderedDriveSignature = '';
                        await refreshDriveExplorerSilent(targetFolder.id, { forceRender: true });
                    }
                }
            }
        } catch (err) {
            console.warn("[DRIVE-POLL] Erro ao verificar suportes:", err.message);
        } finally {
            drivePollingActive = false;
        }
    }, 8000);
}

function stopDrivePolling() {
    if (drivePollingInterval) {
        clearInterval(drivePollingInterval);
        drivePollingInterval = null;
    }
    drivePollingActive = false;
}

window.applyRealtimeDriveEvent = applyRealtimeDriveEvent;
window.refreshDriveExplorerSilent = refreshDriveExplorerSilent;
window.startDrivePolling = startDrivePolling;
window.stopDrivePolling = stopDrivePolling;

async function autoOpenClientFolder(clientCode, clientName, force = false) {
    let rootId = currentProjectRootFolderId || api.state.confirm?.folderId;
    if (!rootId && api.state.confirm?.sheetId) {
        const found = api.state.confirm?.projects?.find(p => p.sheetId === api.state.confirm.sheetId || p.name === api.state.confirm.projectName);
        if (found && found.folderId) rootId = found.folderId;
    }
    if (!rootId) {
        ui.renderDriveError("Pasta raiz do projeto não configurada no Google Drive.");
        return;
    }
    currentProjectRootFolderId = rootId;
    if (api.state.confirm) api.state.confirm.folderId = rootId;

    // Garantir que o polling silencioso do Drive está ativo enquanto o detalhe do cliente está aberto
    startDrivePolling();

    // Função de normalização/canonicalização para correspondência ultra-robusta de nomes
    const canonicalize = (str) => {
        return String(str || '')
            .normalize('NFD')                     // Separar acentos dos caracteres base
            .replace(/\p{Diacritic}/gu, '')      // Remover todos os acentos
            .toUpperCase()                       // Converter para maiúsculas
            .replace(/[^A-Z0-9]/g, ' ')          // Substituir tudo o que não for alfanumérico por espaço
            .replace(/\s+/g, ' ')                // Colapsar múltiplos espaços
            .trim();
    };

    // Limpar o código de eventuais decimais (.0) que vêm do Excel
    const cleanCode = String(clientCode || '').split('.')[0].split(',')[0].trim();
    const comNoNorm = canonicalize(`${cleanCode} ${clientName}`);
    const folderPatternKey = `${rootId}::${comNoNorm}`;
    const nomeNorm = canonicalize(clientName);
    const clientObj = window.currentActiveClient || {};
    const idCodeNorm = canonicalize(clientObj.idCode || clientObj.displayIdCode || '');

    // Se a pasta deste cliente já estiver ativa no card Suportes e não for forçado, manter vista estável e atualizar silenciosamente em background
    if (!force && api.state.confirm?.activeClientFolderPattern === folderPatternKey && api.state.confirm?.activeClientFolderId) {
        console.log(`[AUTO-DRIVE] Pasta já carregada para "${comNoNorm}". Sincronizando silenciosamente...`);
        refreshDriveExplorerSilent(api.state.confirm.activeClientFolderId);
        return;
    }

    // Limpar estado de pasta anterior ao entrar num novo cliente
    if (api.state.confirm) {
        api.state.confirm.activeClientFolderId = null;
        api.state.confirm.activeClientFolderPattern = null;
        api.state.confirm.driveFiles = [];
    }
    lastRenderedDriveSignature = '';
    const inputHiddenReset = document.getElementById('input-confirm-drive-id');
    if (inputHiddenReset) inputHiddenReset.value = '';

    // Limpar o histórico de navegação ao entrar num novo cliente
    if (typeof driveHistory !== 'undefined') {
        driveHistory = [];
    }

    console.log(`[AUTO-DRIVE] Tentando abertura instantânea (padrão canónico): "${comNoNorm}"`);

    // Mostrar loader imediatamente
    const explorerContainer = document.getElementById('confirm-drive-files');
    if (explorerContainer) explorerContainer.innerHTML = '<div class="p-4 text-center text-xs animate-pulse font-bold text-gray-400">A LOCALIZAR PASTA...</div>';

    const matchFolder = (folders) => {
        if (!folders || !folders.length) return null;
        if (idCodeNorm) {
            const porId = folders.find(f => canonicalize(f.name) === idCodeNorm);
            if (porId) return porId;
        }
        if (comNoNorm) {
            const porComNo = folders.find(f => canonicalize(f.name) === comNoNorm);
            if (porComNo) return porComNo;
        }
        if (nomeNorm) {
            const porNome = folders.find(f => canonicalize(f.name) === nomeNorm);
            if (porNome) return porNome;
        }
        return folders.find(f => {
            const norm = canonicalize(f.name);
            return (comNoNorm && norm.includes(comNoNorm)) || (idCodeNorm && norm.includes(idCodeNorm));
        }) || null;
    };

    // Tentar usar o cache primeiro para ser instantâneo
    let targetFolder = null;
    if (projectFoldersCache) {
        targetFolder = matchFolder(projectFoldersCache);
    }

    if (targetFolder) {
        console.log(`[AUTO-DRIVE] Encontrado no cache!`);
        if (!api.state.confirm) api.state.confirm = {};
        api.state.confirm.activeClientFolderId = targetFolder.id;
        api.state.confirm.activeClientFolderPattern = folderPatternKey;
        openDriveExplorer(targetFolder.id);
        return;
    }

    // Se não estiver no cache (ou cache ainda carregando), tenta a API
    try {
        const files = await api.listGDriveFiles(rootId, { updateState: false });
        const folders = (files || []).filter(f => f.mimeType === 'application/vnd.google-apps.folder');
        projectFoldersCache = folders;
        targetFolder = matchFolder(folders);

        if (targetFolder) {
            if (!api.state.confirm) api.state.confirm = {};
            api.state.confirm.activeClientFolderId = targetFolder.id;
            api.state.confirm.activeClientFolderPattern = folderPatternKey;
            openDriveExplorer(targetFolder.id);
        } else {
            console.warn(`[AUTO-DRIVE] Pasta não localizada.`);
            ui.renderDriveError("Pasta do cliente não encontrada no Drive.", `${cleanCode} ${clientName}`.trim(), rootId);
        }
    } catch (err) {
        console.error("[AUTO-DRIVE] Erro ao procurar pasta do cliente:", err);
        const errMsg = err.message || '';
        if (err.isAuth || errMsg.includes('AUTH_REQUIRED') || errMsg.includes('invalid_grant')) {
            ui.renderDriveError("Sessão Google expirada ou inválida.", `${cleanCode} ${clientName}`.trim(), rootId);
        } else {
            ui.renderDriveError("Erro ao procurar pasta do cliente.", `${cleanCode} ${clientName}`.trim(), rootId);
        }
    }
}

async function handleCreateFolder(name, parentId) {
    ui.setLoader(true, "A criar pasta no Google Drive...");
    try {
        const folder = await api.createGDriveFolder(name, parentId);
        // Limpar cache para forçar recarregamento na próxima vez
        projectFoldersCache = null;
        // Abrir a nova pasta
        await openDriveExplorer(folder.id);

        const client = window.currentActiveClient;
        if (api.state.confirm?.sheetId) {
            const rowIdx = client?.rows?.[0]?.originalIndex || parseInt(client?.no, 10) || 0;
            api.emitConfirmEvent(api.state.confirm.sheetId, rowIdx, 'DRIVE_UPDATE', {
                action: 'FOLDER_CREATED',
                folderId: folder.id,
                folderCreated: true,
                folderName: name,
                clientNo: String(client?.no || '').trim(),
                clientName: client?.displayName || client?.name || '',
                name: api.pb.authStore.model?.name || api.pb.authStore.model?.email || 'Utilizador'
            });
        }
    } catch (err) {
        console.error("Erro ao criar pasta:", err);
        if (err.isAuth || String(err.message).includes('AUTH_REQUIRED') || String(err.message).includes('invalid_grant')) {
            ui.toast("Sessão Google expirada. Por favor reconecte ao Google.", "error");
            window.location.href = '/api/google/auth';
        } else {
            ui.toast("Erro ao criar pasta: " + err.message, "error");
        }
    } finally {
        ui.setLoader(false);
    }
}

function prepareConfirmSupportUpload(folderId = null) {
    const input = document.getElementById('input-confirm-drive-upload');
    if (!input) return;
    const driveIdInput = document.getElementById('input-confirm-drive-id');
    const targetFolderId = folderId || (driveIdInput ? driveIdInput.value.trim() : '') || (api.state.confirm?.activeClientFolderId || '');
    input.dataset.parentId = targetFolderId || '';
    input.value = ''; // Reset para disparar onchange mesmo se selecionar o mesmo ficheiro
    input.click();
}

function triggerConfirmSupportUpload(folderId = null) {
    if (typeof window.requireProjectEditPermission === 'function' && !window.requireProjectEditPermission('carregar documentos de suporte')) {
        return;
    }
    prepareConfirmSupportUpload(folderId);
}

function triggerFileUpload(folderId = null) {
    triggerConfirmSupportUpload(folderId);
}

async function handleFileUpload(input) {
    const files = Array.from(input.files || []);
    if (!files || files.length === 0) return;

    let parentId = input.dataset.parentId || document.getElementById('input-confirm-drive-id')?.value?.trim() || api.state.confirm?.activeClientFolderId;
    const client = window.currentActiveClient;
    let rootId = currentProjectRootFolderId || api.state.confirm?.folderId;
    if (!rootId && api.state.confirm?.sheetId) {
        const found = api.state.confirm?.projects?.find(p => p.sheetId === api.state.confirm.sheetId || p.name === api.state.confirm.projectName);
        if (found && found.folderId) rootId = found.folderId;
    }
    if (!rootId && api.state.confirm?.sheetId) {
        try {
            const pbProj = await api.pb.collection('confirm_projects').getFirstListItem(`sheetId = "${api.state.confirm.sheetId}" || name = "${api.state.confirm?.projectName || ''}"`);
            if (pbProj && pbProj.folderId) rootId = pbProj.folderId;
        } catch (_) {}
    }

    if (rootId) {
        currentProjectRootFolderId = rootId;
        if (api.state.confirm) api.state.confirm.folderId = rootId;
    }

    ui.setLoader(true, "A preparar envio de ficheiros...");
    driveUploadInFlight = true;
    let folderCreated = false;

    try {
        // Se a pasta do cliente ainda não existir ou não estiver vinculada, criá-la deterministicamente no Drive
        if (!parentId) {
            if (!rootId) {
                throw new Error("Pasta do projeto não configurada no Google Drive.");
            }
            if (!client) {
                throw new Error("Nenhum cliente selecionado para envio de suportes.");
            }

            const canonicalize = (str) => String(str || '')
                .normalize('NFD')
                .replace(/\p{Diacritic}/gu, '')
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();

            const cleanCode = String(client.no || '').split('.')[0].split(',')[0].trim();
            const clientName = client.displayName || client.name || '';
            const newFolderName = `${cleanCode} ${clientName}`.trim();
            const comNoNorm = canonicalize(newFolderName);
            const nomeNorm = canonicalize(clientName);
            const idCodeNorm = canonicalize(client.idCode || client.displayIdCode || '');

            ui.setLoader(true, `A verificar/criar pasta do cliente no Google Drive...`);
            
            // Verificar se a pasta já existe no Drive antes de criar duplicado
            let targetFolder = null;
            try {
                const existingFiles = await api.listGDriveFiles(rootId, { updateState: false });
                const folders = (existingFiles || []).filter(f => f.mimeType === 'application/vnd.google-apps.folder');
                if (idCodeNorm) targetFolder = folders.find(f => canonicalize(f.name) === idCodeNorm);
                if (!targetFolder && comNoNorm) targetFolder = folders.find(f => canonicalize(f.name) === comNoNorm);
                if (!targetFolder && nomeNorm) targetFolder = folders.find(f => canonicalize(f.name) === nomeNorm);
                if (!targetFolder) targetFolder = folders.find(f => {
                    const norm = canonicalize(f.name);
                    return (comNoNorm && norm.includes(comNoNorm)) || (idCodeNorm && norm.includes(idCodeNorm));
                });
            } catch (listErr) {
                console.warn("[UPLOAD] Não foi possível verificar lista prévia de pastas:", listErr);
                if (listErr.isAuth || String(listErr.message).includes('AUTH_REQUIRED') || String(listErr.message).includes('invalid_grant')) {
                    throw listErr;
                }
            }

            if (!targetFolder) {
                ui.setLoader(true, `A criar pasta "${newFolderName}" no Google Drive...`);
                targetFolder = await api.createGDriveFolder(newFolderName, rootId);
                projectFoldersCache = null; // invalidar cache
                folderCreated = true;
            }

            parentId = targetFolder.id;
            if (!api.state.confirm) api.state.confirm = {};
            api.state.confirm.activeClientFolderId = parentId;
            api.state.confirm.activeClientFolderPattern = `${rootId}::${comNoNorm}`;

            const inputHidden = document.getElementById('input-confirm-drive-id');
            if (inputHidden) inputHidden.value = parentId;
        }

        // Fazer upload de todos os ficheiros selecionados
        const total = files.length;
        const uploaderName = api.pb.authStore.model?.name || api.pb.authStore.model?.email || 'Utilizador';
        const rowIdx = client?.rows?.[0]?.originalIndex || parseInt(client?.no, 10) || 0;

        for (let i = 0; i < total; i++) {
            const file = files[i];
            const msg = total > 1 ? `A carregar documento (${i + 1}/${total}): ${file.name}...` : `A carregar documento: ${file.name}...`;
            ui.setLoader(true, msg);
            const uploadedFile = await api.uploadGDriveFile(file, parentId);

            // Registar imediatamente no cache otimista e renderizar na UI (evita atraso de indexação do Google Drive)
            if (uploadedFile && uploadedFile.id) {
                registerOptimisticDriveUpload(parentId, uploadedFile);
                const mergedNow = mergeDriveFilesWithOptimistic(parentId, api.state.confirm?.driveFiles || []);
                applyDriveFilesToUI(parentId, mergedNow, { forceRender: true });
            }

            // Notificar outros utilizadores em tempo real via PocketBase SSE
            if (api.state.confirm?.sheetId) {
                api.emitConfirmEvent(api.state.confirm.sheetId, rowIdx, 'DRIVE_UPDATE', {
                    action: 'UPLOAD',
                    folderId: parentId,
                    folderCreated: folderCreated && i === 0,
                    file: uploadedFile || null,
                    fileName: uploadedFile?.name || file.name,
                    clientNo: String(client?.no || '').trim(),
                    clientName: client?.displayName || client?.name || '',
                    name: uploaderName
                });
            }

            if (client && api.state.confirm?.sheetId) {
                api.logConfirmAudit(api.state.confirm.sheetId, client.no, client.displayName, 'DOC_UPLOAD', {
                    fileName: file.name,
                    folderId: parentId
                });
            }
        }

        ui.toast(total > 1 ? `${total} ficheiros carregados com sucesso!` : `Ficheiro carregado com sucesso!`, 'success');
        // Reconciliar silenciosamente com o Google Drive (sem piscar e preservando os ficheiros recém-carregados)
        await refreshDriveExplorerSilent(parentId, { forceRender: true });
        setTimeout(() => refreshDriveExplorerSilent(parentId), 2000);
    } catch (err) {
        console.error("Erro no upload de suportes:", err);
        const errMsg = err.message || '';
        if (err.isAuth || errMsg.includes('AUTH_REQUIRED') || errMsg.includes('invalid_grant')) {
            ui.toast("Sessão Google expirada. Por favor reconecte ao Google.", "error");
            window.location.href = '/api/google/auth';
        } else {
            ui.toast("Erro no upload: " + errMsg, "error");
            if (parentId) await refreshDriveExplorerSilent(parentId, { forceRender: true });
        }
    } finally {
        driveUploadInFlight = false;
        ui.setLoader(false);
        input.value = '';
    }
}

async function confirmAndDeleteFile(fileId, fileName, parentId) {
    const role = (api.pb.authStore.model?.role || 'USER').toUpperCase();
    if (role !== 'ADMIN') {
        ui.toast('Acesso Negado: Eliminar documentos de suporte exige permissões de Administrador.', 'error');
        return;
    }
    if (typeof window.requireProjectEditPermission === 'function' && !window.requireProjectEditPermission('apagar documentos de suporte')) {
        return;
    }
    if (!confirm(`Tem a certeza que deseja apagar o ficheiro "${fileName}"?`)) return;

    ui.setLoader(true);
    try {
        await api.deleteGDriveFile(fileId);

        // Remover imediatamente da UI (otimista)
        registerOptimisticDriveDelete(parentId, fileId);
        const mergedAfterDelete = mergeDriveFilesWithOptimistic(parentId, api.state.confirm?.driveFiles || []);
        applyDriveFilesToUI(parentId, mergedAfterDelete, { forceRender: true });

        const client = window.currentActiveClient;
        const uploaderName = api.pb.authStore.model?.name || api.pb.authStore.model?.email || 'Utilizador';
        const rowIdx = client?.rows?.[0]?.originalIndex || parseInt(client?.no, 10) || 0;

        if (api.state.confirm?.sheetId) {
            api.emitConfirmEvent(api.state.confirm.sheetId, rowIdx, 'DRIVE_UPDATE', {
                action: 'DELETE',
                folderId: parentId,
                fileId: fileId,
                fileName: fileName,
                clientNo: String(client?.no || '').trim(),
                clientName: client?.displayName || client?.name || '',
                name: uploaderName
            });
        }

        if (client && api.state.confirm?.sheetId) {
            api.logConfirmAudit(api.state.confirm.sheetId, client.no, client.displayName, 'DOC_DELETE', {
                fileName: fileName,
                fileId: fileId
            });
        }

        ui.toast("Ficheiro apagado com sucesso!", "success");

        // Reconciliar silenciosamente com o Drive
        await refreshDriveExplorerSilent(parentId, { forceRender: true });
    } catch (err) {
        ui.toast("Erro ao apagar ficheiro: " + err.message, "error");
        await refreshDriveExplorerSilent(parentId, { forceRender: true });
    } finally {
        ui.setLoader(false);
    }
}

window.confirmAndDeleteFile = confirmAndDeleteFile;
window.triggerFileUpload = triggerFileUpload;
window.handleFileUpload = handleFileUpload;
window.navigateToFolder = navigateToFolder;
window.driveGoBack = driveGoBack;
window.driveGoHome = driveGoHome;
window.showFilePreview = ui.showFilePreview;
window.onConfirmRow = onConfirmRow;
window.saveConfirmToSheet = saveConfirmToSheet;

async function openDriveExplorer(folderId = null, isBack = false) {
    const input = document.getElementById('input-confirm-drive-id');
    const id = folderId || (input ? input.value.trim() : null);

    // Guardar ID globalmente para o mini-filtro
    state.confirm.activeClientFolderId = id; 
    lastRenderedDriveSignature = '';

    
    const explorerContainer = document.getElementById('confirm-drive-files');
    if (!id) {
        if (explorerContainer) explorerContainer.innerHTML = '<div class="p-4 text-center text-xs font-bold text-gray-400 italic">PASTA NÃO CONFIGURADA</div>';
        return;
    }

    if (!isBack && folderId && input && input.value && input.value !== folderId) {
        driveHistory.push(input.value);
    }

    if (folderId && input) input.value = id; 

    if (explorerContainer) explorerContainer.innerHTML = '<div class="p-4 text-center text-xs animate-pulse font-bold text-gray-400">A CARREGAR DRIVE...</div>';

    try {
        const serverFiles = await api.listGDriveFiles(id, { updateState: false });
        const merged = mergeDriveFilesWithOptimistic(id, serverFiles);
        applyDriveFilesToUI(id, merged, { forceRender: true });
        startDrivePolling();
    } catch (err) { 
        console.error("Erro ao carregar Drive:", err);
        const errMsg = err.message || '';
        const isAuth = err.isAuth || errMsg.includes('AUTH_REQUIRED') || errMsg.includes('invalid_grant');
        ui.renderDriveError(isAuth ? "Sessão Google expirada ou inválida." : (errMsg || "Erro ao aceder à pasta do Drive."), null, currentProjectRootFolderId || api.state.confirm?.folderId);
        if (isAuth) {
            ui.toast("Sessão Google expirada. Por favor, reconecte a conta Google.", "error");
        } else {
            ui.toast("Não foi possível aceder à pasta. Verifique se autorizou o acesso à sua conta Google.", "error");
        }
    }
}

function navigateToFolder(folderId) {
    openDriveExplorer(folderId);
}

function driveGoBack() {
    if (driveHistory.length > 0) {
        const prevId = driveHistory.pop();
        openDriveExplorer(prevId, true);
    }
}

function driveGoHome() {
    if (typeof driveHistory !== 'undefined') driveHistory = [];
    if (state.confirm && state.confirm.activeClientFolderId) {
        openDriveExplorer(state.confirm.activeClientFolderId);
    } else if (typeof currentProjectRootFolderId !== 'undefined' && currentProjectRootFolderId) {
        openDriveExplorer(currentProjectRootFolderId);
    }
}

function onConfirmRow(rowIndex, rowData) {
    if (typeof window.requireProjectEditPermission === 'function' && !window.requireProjectEditPermission('editar ordens')) {
        return;
    }
    if (!rowData) {
        rowData = (api.state.confirm?.data && api.state.confirm.data[rowIndex]) ||
                  window.currentClientRows?.find(r => r.originalIndex === rowIndex)?.originalRow || [];
    }
    const role = api.pb.authStore.model?.role || 'USER';
    if (role === 'USER' || role === 'USER_L1') {
        ui.toast("Acesso Negado: A alteração manual de estado exige nível de permissão Nível 2 ou superior.", "error");
        return;
    }

    console.log("[DEBUG-ONCONFIRM] Called onConfirmRow for rowIndex=" + rowIndex);
    // Limpar locks expirados (mais de 5 minutos)
    const now = Date.now();
    if (!window.activeConfirmLocks) window.activeConfirmLocks = {};
    if (window.activeConfirmLocks) {
        Object.keys(window.activeConfirmLocks).forEach(r => {
            if (now - window.activeConfirmLocks[r].timestamp > 5 * 60 * 1000) {
                delete window.activeConfirmLocks[r];
            }
        });
    }

    if (window.activeConfirmLocks && window.activeConfirmLocks[rowIndex]) {
        const lockInfo = window.activeConfirmLocks[rowIndex];
        if (lockInfo.userId !== api.pb.authStore.model?.id) {
            ui.toast(`Este registo está a ser editado por ${lockInfo.user}`, 'warning');
            return;
        }
    }
    
    // Emit Lock Event
    if (api.state.confirm && api.state.confirm.sheetId) {
        api.emitConfirmEvent(api.state.confirm.sheetId, rowIndex, 'LOCK', { name: api.pb.authStore.model?.name || 'Utilizador' });
    }

    currentConfirmRow = { index: rowIndex, data: rowData };
    const columns = api.state.confirm.columns;

    const cleanString = (str) => String(str || '')
        .toUpperCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^A-Z0-9]/g, "")
        .trim();

    const findCol = (targets) => {
        const cleanedTargets = targets.map(cleanString);
        for (const target of cleanedTargets) {
            const idx = columns.findIndex(c => cleanString(c) === target);
            if (idx !== -1) return idx;
        }
        for (const target of cleanedTargets) {
            const idx = columns.findIndex(c => cleanString(c).includes(target));
            if (idx !== -1) return idx;
        }
        return -1;
    };

    const idCodeIdx = findCol(['ID CODE', 'CODE ID', 'ID']);
    const statusIdx = findCol(['CONFIRMATION', 'STATUS', 'CONFIRMACAO', 'CONFIRM']);
    
    document.getElementById('confirm-action-title').textContent = `CONFIRMAR: ${rowData[idCodeIdx] || 'Registo'}`;
    
    let currentStatus = rowData[statusIdx] || 'PENDENTE';
    if (String(currentStatus).trim() === '?') {
        currentStatus = 'PENDENTE';
    }
    const selectStatus = document.getElementById('select-confirm-status');
    if (selectStatus) {
        selectStatus.value = currentStatus;
        document.getElementById('input-confirm-comment-container')?.classList.toggle('hidden', currentStatus === 'CONFIRMADO');
    }
    
    const datesContainer = document.getElementById('payment-dates-inputs');
    if (datesContainer) {
        datesContainer.innerHTML = '';
        ['PAG 1', 'PAG 2', 'PAG 3'].forEach(label => {
            const idx = findCol([label]);
            if (idx !== -1) {
                const div = document.createElement('div');
                const labelEl = document.createElement('label');
                labelEl.className = "block text-[9px] font-bold uppercase mb-1 text-gray-500";
                labelEl.textContent = label;

                const input = document.createElement('input');
                input.type = "text";
                input.id = `input-pay-date-${label.replace(' ', '')}`;
                input.className = "w-full p-2 border-2 border-gray-100 rounded-lg font-bold";
                input.value = rowData[idx] || '';
                input.placeholder = "DD/MM/YYYY";

                div.appendChild(labelEl);
                div.appendChild(input);
                datesContainer.appendChild(div);
            }
        });
    }
    
    
    const commentInput = document.getElementById('input-confirm-comment');
    if (commentInput) {
        let confirmNote = '';
        // Procurar por qualquer nota de confirmação não vazia nas ordens do cliente ativo
        if (window.currentActiveClient && window.currentActiveClient.rows) {
            const rowWithNote = window.currentActiveClient.rows.find(r => r.confirmNote && r.confirmNote.trim() !== '');
            if (rowWithNote) {
                confirmNote = rowWithNote.confirmNote.trim();
            }
        }
        // Fallback para a nota da própria linha caso não tenha no cliente ativo
        if (!confirmNote) {
            const rowNotes = (api.state.confirm.notes && api.state.confirm.notes[rowIndex]) ? api.state.confirm.notes[rowIndex] : [];
            confirmNote = statusIdx !== -1 ? String(rowNotes[statusIdx] || '').trim() : '';
        }
        commentInput.value = confirmNote;
    }

    ui.openModal('modal-confirm-action');
}

function closeConfirmActionModal() {
    ui.closeModal('modal-confirm-action');
    const sheetId = currentProjectSheetId || (api.state.confirm && api.state.confirm.sheetId);
    if (currentConfirmRow && currentConfirmRow.index !== undefined && sheetId) {
        api.emitConfirmEvent(sheetId, currentConfirmRow.index, 'UNLOCK');
    }
}

async function saveConfirmToSheet() {
    if (!currentConfirmRow) return;
    
    const columns = api.state.confirm.columns;
    const spreadsheetId = currentProjectSheetId;

    const cleanString = (str) => String(str || '')
        .toUpperCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^A-Z0-9]/g, "")
        .trim();

    const findCol = (targets) => {
        const cleanedTargets = targets.map(cleanString);
        for (const target of cleanedTargets) {
            const idx = columns.findIndex(c => cleanString(c) === target);
            if (idx !== -1) return idx;
        }
        for (const target of cleanedTargets) {
            const idx = columns.findIndex(c => cleanString(c).includes(target));
            if (idx !== -1) return idx;
        }
        return -1;
    };

    const statusIdx = findCol(['CONFIRMATION', 'STATUS', 'CONFIRMACAO', 'CONFIRM']);
    if (statusIdx === -1) {
        ui.toast("Erro: Coluna de Confirmação não encontrada no GSheet.", "error");
        ui.setLoader(false);
        return;
    }

    let selectedStatus = document.getElementById('select-confirm-status').value;
    const currentStatus = String(currentConfirmRow.data[statusIdx] || '').trim().toUpperCase();

    if (selectedStatus === 'CONFIRMADO' && currentStatus !== 'CONFIRMADO') {
        const verifyFn = (window.ui && window.ui.verifyConfirmSecretKey) || window.verifyConfirmSecretKey;
        const authorized = verifyFn ? await verifyFn() : false;
        if (!authorized) {
            return;
        }
    }

    const updatedRow = [...currentConfirmRow.data];

    let paidIdx = findCol(['PAID', 'PAID DUTY', 'DUTY PAID', 'VALOR PAGO', 'PAGO']);
    if (paidIdx !== -1 && cleanString(columns[paidIdx]).includes('FREIGHT')) {
        paidIdx = columns.findIndex(c => {
            const h = cleanString(c);
            return (h === 'PAID' || h === 'PAIDDUTY' || h === 'DUTYPAID' || h === 'PAGO') && !h.includes('FREIGHT');
        });
    }
    const amtDutyIdx = findCol(['AMOUNT DUTY', 'AMT DUTY', 'TOTAL DUTY', 'VALOR DUTY', 'ADUANEIROS']);
    let balanceIdx = findCol(['BALANCE', 'SALDO', 'BALANCO']);
    if (balanceIdx !== -1 && cleanString(columns[balanceIdx]).includes('FREIGHT')) {
        balanceIdx = columns.findIndex(c => {
            const h = cleanString(c);
            return (h === 'BALANCE' || h === 'SALDO' || h === 'BALANCO') && !h.includes('FREIGHT');
        });
    }

    const amountDutyVal = amtDutyIdx !== -1 ? (parseFloat(String(currentConfirmRow.data[amtDutyIdx] || '0').replace(/[^0-9.-]+/g, '')) || 0) : 0;
    const currentPaidVal = paidIdx !== -1 ? (parseFloat(String(currentConfirmRow.data[paidIdx] || '0').replace(/[^0-9.-]+/g, '')) || 0) : 0;

    if (selectedStatus === 'CONFIRMADO') {
        if (paidIdx !== -1) {
            // Se já tem um valor pago e for menor que o total, mantém o valor pago e força PARCIAL
            if (currentPaidVal > 0 && currentPaidVal < (amountDutyVal - 1.0)) {
                selectedStatus = 'PARCIAL';
                updatedRow[paidIdx] = currentPaidVal;
                if (balanceIdx !== -1) updatedRow[balanceIdx] = Math.max(0, amountDutyVal - currentPaidVal);
            } else {
                updatedRow[paidIdx] = amountDutyVal;
                if (balanceIdx !== -1) updatedRow[balanceIdx] = 0;
            }
        }
    } else if (selectedStatus === 'PENDENTE') {
        if (paidIdx !== -1) updatedRow[paidIdx] = '';
        if (balanceIdx !== -1) updatedRow[balanceIdx] = amountDutyVal;
        selectedStatus = '?';
    } else if (selectedStatus === 'PARCIAL') {
        const paidVal = currentPaidVal > 0 ? currentPaidVal : 0;
        if (paidIdx !== -1) updatedRow[paidIdx] = paidVal;
        if (balanceIdx !== -1) updatedRow[balanceIdx] = Math.max(0, amountDutyVal - paidVal);
    }

    updatedRow[statusIdx] = selectedStatus;
    
    // 2. Mapear datas de pagamento (PAG 1, PAG 2, PAG 3)
    // Agora salvamos as datas independentemente do status
    ['PAG 1', 'PAG 2', 'PAG 3'].forEach(label => {
        const idx = findCol([label]);
        if (idx !== -1) {
            const inputId = `input-pay-date-${label.replace(' ', '')}`;
            const input = document.getElementById(inputId);
            if (input) {
                // Se o input existir, gravamos o valor (mesmo que vazio para limpar)
                updatedRow[idx] = input.value.trim();
            }
        }
    });

    const btn = document.getElementById('btn-confirm-to-sheet');
    ui.setBtnLoading(btn, true);
    try {
        if (window.activeConfirmLocks && window.activeConfirmLocks[currentConfirmRow.index]) {
            const lockInfo = window.activeConfirmLocks[currentConfirmRow.index];
            if (lockInfo.userId !== api.pb.authStore.model?.id) {
                ui.toast(`Este registo está a ser editado por ${lockInfo.user}`, 'warning');
                ui.closeModal('modal-confirm-action');
                ui.setBtnLoading(btn, false);
                return;
            }
        }

        let rawSheetName = api.state.confirm?.sheetTitle || 'Sheet1';
        if (api.state.confirm?.range && api.state.confirm.range.includes('!')) {
            rawSheetName = api.state.confirm.range.split('!')[0];
        }
        let cleanSheetName = rawSheetName.replace(/^'+|'+$/g, '').trim();
        if (!cleanSheetName || cleanSheetName.toUpperCase() === 'FOLHA1') {
            if (api.state.confirm?.sheetTitle && api.state.confirm.sheetTitle.toUpperCase() !== 'FOLHA1') {
                cleanSheetName = api.state.confirm.sheetTitle;
            } else {
                cleanSheetName = 'Sheet1';
            }
        }
        const prefixClean = cleanSheetName ? `'${cleanSheetName.replace(/'/g, "''")}'!` : '';
        const targetRowIndex = currentConfirmRow.index;
        const rowNum = targetRowIndex + 1;

        // Criar lote para atualizar apenas as células modificadas
        const getColLetter = (idx) => {
            let colLetter = '';
            while (idx >= 0) {
                colLetter = String.fromCharCode(65 + (idx % 26)) + colLetter;
                idx = Math.floor(idx / 26) - 1;
            }
            return colLetter;
        };

        const batchUpdates = [];
        if (paidIdx !== -1) {
            batchUpdates.push({
                range: `${prefixClean}${getColLetter(paidIdx)}${rowNum}`,
                values: [[updatedRow[paidIdx]]]
            });
        }
        // if (balanceIdx !== -1) {
        //     batchUpdates.push({
        //         range: `${prefixClean}${getColLetter(balanceIdx)}${rowNum}`,
        //         values: [[updatedRow[balanceIdx]]]
        //     });
        // }
        if (statusIdx !== -1) {
            batchUpdates.push({
                range: `${prefixClean}${getColLetter(statusIdx)}${rowNum}`,
                values: [[updatedRow[statusIdx]]]
            });
        }

        // PAG 1, PAG 2, PAG 3
        ['PAG 1', 'PAG 2', 'PAG 3'].forEach(label => {
            const idx = findCol([label]);
            if (idx !== -1) {
                batchUpdates.push({
                    range: `${prefixClean}${getColLetter(idx)}${rowNum}`,
                    values: [[updatedRow[idx]]]
                });
            }
        });

        await api.updateGSheetBatch(spreadsheetId, batchUpdates);

        // 3. Gerir Comentário e Cor nativamente
        const comment = document.getElementById('input-confirm-comment')?.value || '';
        if (statusIdx !== -1) {
            try {
                
                // Encontrar o índice da primeira linha (ordem) do cliente ativo
                let targetRowIndex = currentConfirmRow.index;
                if (window.currentActiveClient && window.currentActiveClient.rows && window.currentActiveClient.rows.length > 0) {
                    const sortedRows = [...window.currentActiveClient.rows].sort((a, b) => a.originalIndex - b.originalIndex);
                    targetRowIndex = sortedRows[0].originalIndex;
                }
                
                // Define a cor: Amarelo se tiver comentário, Branco se estiver vazio
                const cellColor = comment.trim() !== '' ? 'yellow' : 'clear';
                
                // Gravar a nota apenas no targetRowIndex (primeira linha do cliente)
                await api.updateGSheetNote(currentProjectSheetId, cleanSheetName, targetRowIndex, statusIdx, comment.trim(), cellColor);
                
                // Atualizar estado local
                if (!api.state.confirm.notes) api.state.confirm.notes = [];
                if (!api.state.confirm.notes[targetRowIndex]) api.state.confirm.notes[targetRowIndex] = [];
                api.state.confirm.notes[targetRowIndex][statusIdx] = comment.trim();
                
                // Se a linha editada for diferente da primeira, limpamos a nota dela para evitar duplicação no GSheet
                if (targetRowIndex !== currentConfirmRow.index) {
                    await api.updateGSheetNote(currentProjectSheetId, cleanSheetName, currentConfirmRow.index, statusIdx, '', 'clear');
                    if (api.state.confirm.notes[currentConfirmRow.index]) {
                        api.state.confirm.notes[currentConfirmRow.index][statusIdx] = '';
                    }
                }
            } catch (noteErr) {
                console.error("Erro ao gravar nota/cor nativa:", noteErr);
                ui.toast("Aviso: O status foi gravado, mas falhou ao atualizar a NOTA/cor na célula.", "warning");
            }
        }

        ui.closeModal('modal-confirm-action');

        // Emissão do evento de update e unlock no real-time
        if (spreadsheetId && currentConfirmRow) {
            await api.emitConfirmEvent(spreadsheetId, currentConfirmRow.index, 'UPDATE', {
                status: selectedStatus,
                rowData: updatedRow,
                name: api.pb.authStore.model?.name || 'Utilizador'
            });
            await api.emitConfirmEvent(spreadsheetId, currentConfirmRow.index, 'UNLOCK');

            // Auditoria de alteração de estado manual
            try {
                const clientNo = window.currentActiveClient?.no || (currentConfirmRow.data && currentConfirmRow.data[0]) || '';
                const clientName = window.currentActiveClient?.displayName || (window.currentActiveClient?.name) || '';
                api.logConfirmAudit(spreadsheetId, clientNo, clientName, 'ESTADO_ALTERADO', {
                    status: selectedStatus,
                    comentario: comment.trim(),
                    linhaIndex: currentConfirmRow.index
                }).catch(e => console.warn('[Audit] Erro ao registar auditoria de estado manual:', e));
            } catch (auditErr) {
                console.warn('[Audit] Erro ao disparar auditoria de estado:', auditErr);
            }
        }
        
        // Atualizar estado local com os novos dados da linha de forma síncrona
        if (api.state.confirm && api.state.confirm.data) {
            api.state.confirm.data[currentConfirmRow.index] = updatedRow;
        }

        // Atualizar a lista localmente de forma instantânea
        const filterEl = document.getElementById('confirm-status-filter');
        if (filterEl) filterEl.value = 'PENDENTE';
        ui.renderConfirmList(api.state.confirm.data, "", "PENDENTE");
        ui.showView('view-confirm-table');
    } catch (err) { ui.toast("Erro ao gravar: " + err.message, "error"); }
    finally { ui.setBtnLoading(btn, false); }
}

// --- POLLING GOOGLE SHEETS METADATA ---
let gsheetPollingInterval = null;
let gsheetPollingActive = false;

function startGSheetPolling(spreadsheetId) {
    stopGSheetPolling();
    gsheetPollingActive = false;

    const setLiveBadgeState = (active) => {
        ['confirm-live-badge', 'confirm-client-live-badge'].forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            if (active) el.classList.remove('hidden');
            else el.classList.add('hidden');
        });
    };
    setLiveBadgeState(true);

    console.log(`[POLLING] Iniciando sincronização em tempo real por Hash para o GSheet: ${spreadsheetId}`);
    gsheetPollingInterval = setInterval(async () => {
        if (gsheetPollingActive) return;
        if (document.visibilityState !== 'visible') return;

        const isConfirmTableVisible = !document.getElementById('view-confirm-table')?.classList.contains('hidden');
        const isClientDetailVisible = !document.getElementById('view-confirm-client-detail')?.classList.contains('hidden');

        if (!isConfirmTableVisible && !isClientDetailVisible) {
            return;
        }

        const editModal = document.getElementById('confirm-edit-modal');
        if (editModal && !editModal.classList.contains('hidden')) {
            return;
        }

        try {
            gsheetPollingActive = true;

            // Se estávamos offline com alterações pendentes, tentar sincronizar primeiro
            if (api.state.confirm.hasPendingSync) {
                try {
                    await api.syncPendingChangesToGSheet();
                    ui.toast("Google Sheets reconectado! Alterações sincronizadas com sucesso. ✅", "success");
                } catch (syncErr) {
                    console.warn("[POLLING] Erro ao sincronizar automaticamente com Google Sheets:", syncErr.message);
                }
            }

            const res = await fetch('/api/google/sheet/poll', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                cache: 'no-store',
                body: JSON.stringify({
                    spreadsheetId,
                    range: 'A1:AZ1000',
                    lastHash: api.state.confirm.lastSheetHash || null
                })
            });

            if (res.ok) {
                const pollData = await res.json();
                if (!api.state.confirm.lastSheetHash && pollData.hash) {
                    api.state.confirm.lastSheetHash = pollData.hash;
                }

                if (pollData.changed && Array.isArray(pollData.values)) {
                    console.log(`[POLLING] Alteração detetada em tempo real no GSheet (hash: ${pollData.hash.slice(0, 8)}). Atualizando UI...`);

                    const prevScrollY = window.scrollY;
                    api.state.confirm.lastSheetHash = pollData.hash;
                    api.state.confirm.data = pollData.values;
                    api.state.confirm.notes = pollData.notes || [];
                    if (pollData.range) api.state.confirm.range = pollData.range;
                    if (pollData.values.length > 0) api.state.confirm.columns = pollData.values[0];

                    const statusFilter = document.getElementById('confirm-status-filter')?.value || 'PENDENTE';
                    const searchText = document.getElementById('input-confirm-search')?.value || '';

                    // Atualiza a lista do projeto (view-confirm-table) e reconstrói groupedClients
                    ui.renderConfirmList(pollData.values, searchText, statusFilter);

                    if (isConfirmTableVisible) {
                        window.scrollTo(0, prevScrollY);
                    }

                    // Se estiver dentro de um cliente, atualiza linhas modificadas, novas, removidas, notas e card de totais
                    if (isClientDetailVisible && window.currentActiveClient) {
                        const freshClient = api.state.confirm.groupedClients?.find(c =>
                            (c.groupId && window.currentActiveClient.groupId && c.groupId === window.currentActiveClient.groupId) ||
                            (c.displayIdCode && c.displayIdCode === window.currentActiveClient.displayIdCode)
                        );

                        if (freshClient) {
                            const oldRows = window.currentActiveClient.rows || [];
                            const newRows = freshClient.rows || [];
                            const oldIndexSig = oldRows.map(r => r.originalIndex).join(',');
                            const newIndexSig = newRows.map(r => r.originalIndex).join(',');

                            if (oldIndexSig !== newIndexSig) {
                                // Foram adicionadas ou removidas cargas/linhas para este cliente: re-renderizar mantendo Suportes/Armazém intactos
                                console.log(`[POLLING] Linhas do cliente alteradas (${oldRows.length} -> ${newRows.length}). Re-renderizando detalhe suavemente.`);
                                await ui.showConfirmDetail(freshClient, window.currentActiveClientIndex);
                            } else {
                                let anyRowChanged = false;
                                newRows.forEach(newRow => {
                                    const oldRow = oldRows.find(r => r.originalIndex === newRow.originalIndex);
                                    if (!oldRow) return;
                                    const dataChanged = JSON.stringify(oldRow.originalRow) !== JSON.stringify(newRow.originalRow);
                                    const noteChanged = (oldRow.confirmNote || '') !== (newRow.confirmNote || '');
                                    if (dataChanged || noteChanged) {
                                        anyRowChanged = true;
                                        ui.updateConfirmDetailRow(newRow.originalIndex, newRow.originalRow);
                                    }
                                });

                                window.currentActiveClient = freshClient;
                                if (anyRowChanged) {
                                    if (typeof ui.updatePaymentCardUI === 'function') ui.updatePaymentCardUI();
                                    if (typeof ui.updateLocksUI === 'function') ui.updateLocksUI();
                                }
                            }
                        }
                    }

                    // Se o popup de relatório estiver aberto, atualizar automaticamente também
                    const reportModal = document.getElementById('modal-project-report');
                    if (reportModal && !reportModal.classList.contains('hidden') && typeof ui.openProjectReportModal === 'function') {
                        ui.openProjectReportModal();
                    }

                    // Atualizar snapshot no PocketBase em background (sem bloquear a UI)
                    if (api.state.confirm.projectId) {
                        api.pb.collection('confirm_projects').update(api.state.confirm.projectId, {
                            sheet_data: {
                                values: pollData.values,
                                notes: pollData.notes || [],
                                range: api.state.confirm.range || 'Sheet1!A1:AZ1000'
                            },
                            last_sync: new Date().toISOString(),
                            has_pending_sync: false
                        }).catch(() => {});
                    }
                }
            } else if (res.status === 401) {
                window.dispatchEvent(new CustomEvent('confirmModeChanged', { detail: { offline: true } }));
            }
        } catch (pollErr) {
            console.warn("[POLLING] Erro ao verificar atualizações do GSheet:", pollErr.message);
        } finally {
            gsheetPollingActive = false;
        }
    }, 4000);
}

function stopGSheetPolling() {
    if (gsheetPollingInterval) {
        console.log("[POLLING] Parando polling de atualizações.");
        clearInterval(gsheetPollingInterval);
        gsheetPollingInterval = null;
    }
    ['confirm-live-badge', 'confirm-client-live-badge'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
    });
    stopDrivePolling();
}

window.stopGSheetPolling = stopGSheetPolling;

// --- MÓDULO DE COTAÇÕES (QUOTE) CONTROLLER ---

async function showQuoteDashboard() {
    if (!checkModulePermission('QUOTE')) return ui.toast('Acesso negado ao módulo QUOTE.', 'error');
    ui.setLoader(true, "A carregar cotações e câmbio...");
    try {
        await api.listQuotes();
        
        // Carrega as moedas e taxas
        api.state.cambios = await api.listCambios();
        ui.renderCambioSelect();
        
        // Carrega a pauta se ainda não estiver carregada
        if (!api.state.pauta) {
            const loader = document.getElementById('pauta-loader');
            if (loader) loader.classList.remove('hidden');
            await api.loadPautaData();
            if (loader) loader.classList.add('hidden');
        }

        ui.showView('view-quote-dashboard');
        ui.renderQuoteDashboard();
    } catch (err) {
        console.error(err);
        ui.toast("Erro ao abrir módulo de cotações.", "error");
    } finally {
        ui.setLoader(false);
    }
}

function showQuoteForm(id) {
    if (!checkModulePermission('QUOTE')) return ui.toast('Acesso negado ao módulo QUOTE.', 'error');
    // For single-item compatibility, just load the saved quote which now opens the overlay
    if (id) {
        ui.loadSavedQuote(id);
    } else {
        ui.startNewQuote();
    }
}

function changeQuoteType() {
    const type = document.getElementById('input-quote-type')?.value || 'TRANSPORTE';
    
    const transportSection = document.getElementById('section-form-transport');
    const importSection = document.getElementById('section-form-import');
    
    if (type === 'TRANSPORTE') {
        transportSection?.classList.remove('hidden');
        importSection?.classList.add('hidden');
    } else if (type === 'IMPORTACAO') {
        transportSection?.classList.add('hidden');
        importSection?.classList.remove('hidden');
    } else if (type === 'GLOBAL') {
        transportSection?.classList.remove('hidden');
        importSection?.classList.remove('hidden');
    }
    
    handleQuoteFieldChange();
}

function handleQuoteFieldChange() {
    ui.updateQuotePreview();
}

function handleQuoteSearch() {
    ui.renderQuoteDashboard();
}

async function handleSaveQuote() {
    const id = document.getElementById('input-quote-id').value;
    const client = document.getElementById('input-quote-client').value.trim();
    const cargo = document.getElementById('input-quote-cargo').value.trim();
    const type = document.getElementById('input-quote-type').value;
    const status = document.getElementById('input-quote-status').value;
    const number = document.getElementById('input-quote-number').value.trim();
    const rate = parseFloat(document.getElementById('input-quote-rate').value) || 63.90;
    const terms = document.getElementById('input-quote-terms').value;

    if (!client || !cargo) {
        return ui.toast("Por favor preencha o Nome do Cliente e a Descrição da Carga.", "error");
    }

    const payload = {
        exchange_rate: rate,
        terms: terms
    };

    if (type === 'TRANSPORTE' || type === 'GLOBAL') {
        payload.origin = document.getElementById('input-trans-origin').value.trim();
        payload.destination = document.getElementById('input-trans-dest').value.trim();
        payload.cbm = parseFloat(document.getElementById('input-trans-cbm').value) || 0;
        payload.weight = parseFloat(document.getElementById('input-trans-weight').value) || 0;
        payload.container_type = document.getElementById('input-trans-container').value.trim();
        payload.freight_cost = parseFloat(document.getElementById('input-trans-freight-cost').value) || 0;
        payload.origin_fees = parseFloat(document.getElementById('input-trans-origin-fees').value) || 0;
        payload.local_fees = parseFloat(document.getElementById('input-trans-local-fees').value) || 0;
        payload.agent_fees = parseFloat(document.getElementById('input-trans-agent-fees').value) || 0;
        payload.margin_pct = parseFloat(document.getElementById('input-trans-margin').value) || 0;
    }

    if (type === 'IMPORTACAO' || type === 'GLOBAL') {
        payload.cif_cost = parseFloat(document.getElementById('input-imp-cif').value) || 0;
        payload.duties_pct = parseFloat(document.getElementById('input-imp-duties-pct').value) || 0;
        payload.iva_pct = parseFloat(document.getElementById('input-imp-iva-pct').value) || 0;
        payload.tsp_fees = parseFloat(document.getElementById('input-imp-tsp-fees').value) || 0;
        payload.clearing_fees = parseFloat(document.getElementById('input-imp-clearing-fees').value) || 0;
        payload.port_fees = parseFloat(document.getElementById('input-imp-port-fees').value) || 0;
        payload.import_margin_pct = parseFloat(document.getElementById('input-imp-margin').value) || 0;
    }

    const computedTotal = parseFloat(document.getElementById('view-quote-form').dataset.computedTotal) || 0;

    const quoteData = {
        client_name: client,
        cargo_description: cargo,
        type: type,
        status: status,
        quote_number: number,
        total_amount: computedTotal,
        payload: payload
    };

    if (id) {
        quoteData.id = id;
    }

    const btn = document.getElementById('btn-save-quote');
    ui.setBtnLoading(btn, true, "A gravar...");
    ui.setLoader(true, "A gravar cotação...");

    try {
        await api.saveQuote(quoteData);
        ui.toast("Cotação gravada com sucesso!", "success");
        await showQuoteDashboard();
    } catch (err) {
        console.error(err);
        ui.toast("Erro ao gravar cotação: " + err.message, "error");
    } finally {
        ui.setLoader(false);
        ui.setBtnLoading(btn, false);
    }
}

async function handleDeleteQuote(id) {
    if (!confirm("Tem a certeza que deseja eliminar esta cotação permanentemente?")) return;
    ui.setLoader(true, "A eliminar cotação...");
    try {
        await api.deleteQuote(id);
        ui.toast("Cotação eliminada.", "success");
        ui.renderQuoteDashboard();
    } catch (err) {
        console.error(err);
        ui.toast("Erro ao eliminar cotação.", "error");
    } finally {
        ui.setLoader(false);
    }
}

function handlePrintQuote() {
    const number = document.getElementById('input-quote-number')?.value || 'cotacao';
    utils.downloadElementAsImage('quote-print-area', `cotacao-${number}`);
}

// --- CONTROLO DE VERSÃO E ATUALIZAÇÕES DO SISTEMA ---
let loadedSystemVersion = null;

async function checkSystemVersion() {
    try {
        const res = await fetch('/api/version');
        if (res.ok) {
            const data = await res.json();
            const currentVersion = data.version;
            const updates = data.updates || [];
            
            // Definir globalmente para uso posterior
            window.__SYSTEM_VERSION__ = currentVersion;
            
            if (!loadedSystemVersion) {
                // Primeira verificação na carga da página
                loadedSystemVersion = currentVersion;
                console.log(`[VERSÃO] Versão inicial do sistema carregada: ${loadedSystemVersion}`);
            } else if (loadedSystemVersion !== currentVersion) {
                // Versão mudou! Mostrar alerta de atualização
                showSystemUpdateNotification(currentVersion, updates);
            }
        }
    } catch (err) {
        console.warn("[VERSÃO] Falha ao verificar a versão do sistema:", err);
    }
}

function startSystemVersionChecker() {
    // Primeira verificação imediata
    checkSystemVersion();
    // Verificar a cada 2 minutos (120.000 ms)
    setInterval(checkSystemVersion, 120000);
}

function showSystemUpdateNotification(newVersion, updates) {
    if (document.getElementById('system-update-banner')) return;

    const banner = document.createElement('div');
    banner.id = 'system-update-banner';
    // Estilo premium com gradiente de laranja a amber, z-index extremo e efeito glassmorphic blur (com flex-col para acomodar a lista de alterações)
    banner.className = 'fixed top-4 left-1/2 -translate-x-1/2 z-[9999] w-[90%] max-w-xl bg-gradient-to-r from-amber-500/95 to-orange-500/95 backdrop-blur-md text-white px-5 py-4 rounded-2xl shadow-2xl flex flex-col gap-3 border border-amber-400/50 transform transition-all duration-500 translate-y-[-100px] opacity-0';
    
    let updatesHtml = '';
    if (updates && updates.length > 0) {
        updatesHtml = `
            <div class="mt-1.5 border-t border-white/20 pt-2">
                <p class="text-[9px] font-black uppercase tracking-wider opacity-85 mb-1">Novidades desta versão:</p>
                <ul class="space-y-0.5 text-[10px] opacity-90 font-bold list-disc pl-4 leading-normal">
        `;
        updates.forEach(upd => {
            updatesHtml += `<li>${upd}</li>`;
        });
        updatesHtml += `
                </ul>
            </div>
        `;
    }

    banner.innerHTML = `
        <div class="flex items-center justify-between w-full gap-4">
            <div class="flex items-center gap-3">
                <div class="bg-white/20 p-2 rounded-xl animate-pulse shrink-0">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 7.89M9 11l3 3L22 4" />
                    </svg>
                </div>
                <div>
                    <h4 class="font-extrabold text-xs md:text-sm tracking-wide uppercase leading-none">Atualização do Sistema!</h4>
                    <p class="text-[9px] md:text-[10px] opacity-95 mt-1 font-medium leading-tight">Uma nova versão foi publicada. Recarregue a página para ativar.</p>
                </div>
            </div>
            <button onclick="window.location.reload(true)" class="bg-white text-amber-600 hover:bg-amber-50 text-[10px] font-black uppercase px-4 py-2 rounded-xl transition-all cursor-pointer shadow-md shrink-0 active:scale-95 hover:shadow-lg">
                Recarregar
            </button>
        </div>
        ${updatesHtml}
    `;

    document.body.appendChild(banner);
    
    // Slide down smoothly
    setTimeout(() => {
        banner.classList.remove('translate-y-[-100px]', 'opacity-0');
        banner.classList.add('translate-y-0', 'opacity-100');
    }, 100);
}

// --- MÓDULO ETA (RASTREAMENTO DE CARGAS EM TRÂNSITO) ---
async function showEta() {
    if (!checkModulePermission('ETA')) return ui.toast('Acesso negado ao módulo ETA.', 'error');
    ui.showView('view-eta-dashboard');
    await etaUi.refreshEtaRecords({ showLoading: true }, ui);
    etaUi.startEtaRealtime(ui);
}

window.showEta = showEta;
window.refreshEta = () => etaUi.refreshEtaRecords({ showLoading: true }, ui);
window.handleEtaRealtimeEvent = (e) => etaUi.handleEtaRealtimeEvent(e);
window.startEtaRealtime = () => etaUi.startEtaRealtime(ui);
window.stopEtaRealtime = () => etaUi.stopEtaRealtime();
window.toggleEtaFilters = () => etaUi.toggleEtaFilters();
window.toggleEtaKpis = () => etaUi.toggleEtaKpis();
window.exportEtaScreenshot = () => etaUi.exportEtaTableScreenshot(ui);
window.handleEtaFilterChange = () => etaUi.handleEtaFilterChange();
window.applyEtaQuickFilter = (kind) => etaUi.applyEtaQuickFilter(kind);
window.clearEtaFilters = () => etaUi.clearEtaFilters();
window.openNewEtaModal = () => etaUi.openNewEtaModal();
window.editEtaRecord = (id) => etaUi.editEtaRecord(id);
window.closeEtaFormModal = () => etaUi.closeEtaFormModal();
window.submitEtaForm = (e) => etaUi.submitEtaForm(e, ui);
window.deleteEtaRecord = (id) => etaUi.deleteEtaRecordById(id, ui);
window.handleEtaFormStatusChange = () => etaUi.handleEtaFormStatusChange();
window.openEtaDetailModal = (id) => etaUi.openEtaDetailModal(id);
window.closeEtaDetailModal = () => etaUi.closeEtaDetailModal();
window.quickUpdateEtaStatus = () => etaUi.quickUpdateEtaStatus(ui);
window.openEtaDiagnosticsModal = () => etaUi.openEtaDiagnosticsModal();
window.closeEtaDiagnosticsModal = () => etaUi.closeEtaDiagnosticsModal();
window.runEtaDiagnostics = () => etaUi.runEtaDiagnostics();
window.syncAllEtaNow = () => etaUi.syncAllEtaNow(ui);
window.syncSingleEtaNow = (id) => etaUi.syncSingleEtaNow(id, ui);

window.showQuoteDashboard = showQuoteDashboard;
window.showQuoteForm = showQuoteForm;
window.changeQuoteType = changeQuoteType;
window.handleQuoteFieldChange = handleQuoteFieldChange;
window.handleQuoteSearch = handleQuoteSearch;
window.handleSaveQuote = handleSaveQuote;
window.handleDeleteQuote = handleDeleteQuote;
window.handlePrintQuote = handlePrintQuote;

// --- GSheet Sync Event Listeners ---
window.addEventListener('confirmModeChanged', (e) => {
    if (typeof ui.showSyncStatus === 'function') {
        ui.showSyncStatus(e.detail.offline);
    }
});

window.addEventListener('confirmSyncConflict', (e) => {
    if (typeof ui.showSyncConflict === 'function') {
        ui.showSyncConflict(e.detail);
    }
});

