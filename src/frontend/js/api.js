/**
 * Módulo de API e Gestão de Estado para Bill Check
 */

const PB_URL = (window.POCKETBASE_CONFIG && window.POCKETBASE_CONFIG.POCKETBASE_URL) || 'https://pocketbase.mycloudspaces.com';

// @ts-ignore - PocketBase carregado via CDN
export const pb = new PocketBase(PB_URL);
pb.autoCancellation(false);

const ETA_PB_URL = (window.POCKETBASE_CONFIG && window.POCKETBASE_CONFIG.ETA_POCKETBASE_URL) || 'https://cloud.mycloudspaces.com/jupiter/pocketbase';
export const etaPb = new PocketBase(ETA_PB_URL);
etaPb.autoCancellation(false);

export function buildSearchFilter(term) {
    if (!term) return '';
    const keywords = term.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
    const filters = [];
    
    for (let kw of keywords) {
        // Remover aspas externas do bloco principal se existirem
        kw = kw.replace(/^"|"$/g, '').trim();
        if (!kw) continue;
        
        let escapedKw = kw.replace(/"/g, '\\"');
        // Remover acentos para garantir que buscas como 'joão' encontrem 'JOAO'
        let cleanKw = kw.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        let escapedCleanKw = cleanKw.replace(/"/g, '\\"');

        // Advanced Search Prefixes
        let isAdvanced = false;
        const lowerKw = kw.toLowerCase();
        
        const advancedPrefixes = {
            'banco:': 'bank',
            'valor:': 'amount',
            'data:': 'date',
            'ref:': 'reference',
            'desc:': 'description',
            'conta:': 'account_number',
            'titular:': 'account_owner',
            'ordem:': 'order_id'
        };

        for (const [prefix, field] of Object.entries(advancedPrefixes)) {
            if (lowerKw.startsWith(prefix)) {
                let val = kw.substring(prefix.length).trim();
                // Limpar aspas se o utilizador usou desc:"meu texto"
                val = val.replace(/^"|"$/g, '').trim();
                if (!val) continue;

                let cleanVal = val.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

                if (field === 'amount') {
                    let op = '=';
                    let numStr = val;
                    if (val.match(/^(>=|<=|>|<|=)/)) {
                        const match = val.match(/^(>=|<=|>|<|=)(.*)/);
                        op = match[1];
                        numStr = match[2].trim();
                    }
                    
                    let cleanNum = numStr;
                    if (/^-?\d{1,3}(?:\.\d{3})*(?:,\d+)?$/.test(numStr)) {
                        cleanNum = numStr.replace(/\./g, '').replace(',', '.');
                    } else if (/^-?\d+(?:,\d+)?$/.test(numStr)) { 
                        cleanNum = numStr.replace(',', '.');
                    }
                    const numVal = parseFloat(cleanNum);
                    if (!isNaN(numVal)) {
                        filters.push(`(${field} ${op} ${numVal})`);
                    }
                } else if (field === 'date') {
                    let searchDate = val;
                    const dateMatch = val.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
                    if (dateMatch) {
                        if (dateMatch[3]) {
                            searchDate = `${dateMatch[3]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[1].padStart(2, '0')}`;
                        } else {
                            searchDate = `-${dateMatch[2].padStart(2, '0')}-${dateMatch[1].padStart(2, '0')}`;
                        }
                    }
                    filters.push(`(${field} ~ "${searchDate.replace(/"/g, '\\"')}")`);
                } else {
                    filters.push(`(${field} ~ "${cleanVal.replace(/"/g, '\\"')}")`);
                }
                isAdvanced = true;
                break;
            }
        }

        if (isAdvanced) continue;
        
        // 1. Tratar formato de data dd/mm/yyyy para permitir busca flexível
        let searchDate = escapedKw;
        const dateMatch = kw.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
        if (dateMatch) {
            if (dateMatch[3]) {
                searchDate = `${dateMatch[3]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[1].padStart(2, '0')}`;
            } else {
                searchDate = `-${dateMatch[2].padStart(2, '0')}-${dateMatch[1].padStart(2, '0')}`;
            }
        }
        
        // Combina colunas, usando a versão sem acentos para maior tolerância!
        let kwFilter = `description ~ "${escapedCleanKw}" || reference ~ "${escapedCleanKw}" || date ~ "${searchDate}" || order_id ~ "${escapedCleanKw}" || account_owner ~ "${escapedCleanKw}" || account_number ~ "${escapedCleanKw}" || bank ~ "${escapedCleanKw}"`;
        
        // 2. Tratar valores monetários pt-BR/pt-PT
        let cleanNum = kw;
        if (/^-?\d{1,3}(?:\.\d{3})*(?:,\d+)?$/.test(kw)) {
             cleanNum = kw.replace(/\./g, '').replace(',', '.');
        } else if (/^-?\d+(?:,\d+)?$/.test(kw)) { 
             cleanNum = kw.replace(',', '.');
        }

        const numVal = parseFloat(cleanNum);
        if (!isNaN(numVal) && isFinite(numVal) && String(cleanNum).match(/^-?\d+(\.\d+)?$/)) {
            kwFilter += ` || amount = ${numVal}`;
        }
        
        filters.push(`(${kwFilter})`);
    }
    return filters.join(' && ');
}

// Estado da Aplicação
export const state = {
    tables: [],
    currentTableId: null,
    containers: [],
    balanceRecords: [],
    activeBalance: 0,
    billMode: 'OLD',
    billConfig: null,
    billRealtimeData: null,
    billSources: null,
    showZeroBalanceTables: false,
    finance: {
        groups: [],
        sheets: [],
        selectedSheets: new Set(),
        expandedGroups: new Set(JSON.parse(localStorage.getItem('finance_expanded_groups') || '[]')),
        viewMode: localStorage.getItem('finance_view_mode') || 'groups',
        sortField: localStorage.getItem('finance_sort_field') || 'default',
        sortDirection: localStorage.getItem('finance_sort_direction') || 'asc'
    },
    team: {
        tables: [],
        currentTableId: null,
        groups: [],
        records: []
    },
    term: {
        tables: [],
        currentTableId: null,
        records: []
    },
    confirm: {
        projectId: '',
        sheetId: localStorage.getItem('confirm_sheet_id') || '',
        data: [],
        columns: [],
        notes: [],
        driveFiles: [],
        isOfflineMode: false,
        hasPendingSync: false,
        dashboardTab: 'normal',
        projectPageSize: 30,
        projectPage: 1
    },
    bank: {
        incomes: []
    },
    quotes: [],
    quotesSource: 'local',
    pauta: null,
    eta: {
        records: [],
        totalItems: 0,
        includeFinished: false,
        filters: { search: '', status: '', statusGroup: '', agente: '', arrivalBucket: '' },
        lastSyncAt: null,
        latencyMs: null,
        error: null,
        realtimeConnected: false
    }
};

/**
 * Processa um extrato bancário no servidor
 */
export async function uploadBankStatement(file) {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch('/api/bank/upload', {
        method: 'POST',
        body: formData
    });

    if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Erro ao processar extrato");
    }

    return await res.json();
}

/**
 * Gera uma assinatura única determinística para um movimento bancário
 * Suporta contextos HTTP e HTTPS
 */
async function buildSignature(record) {
    // Se o parser já enviou uma assinatura SHA-256, usamos essa para garantir consistência total
    if (record.signature && !record.signature.startsWith('fallback_')) {
        return record.signature;
    }

    const bankVal = Array.isArray(record.bank) ? record.bank[0] : record.bank;
    const bank = (bankVal || '').trim();
    const date = String(record.date || '').split(' ')[0]; // YYYY-MM-DD
    const amount = Number(record.amount).toFixed(2);
    const balance = Number(record.balance).toFixed(2);
    const reference = (record.reference || '').trim();
    const description = (record.description || '')
        .replace(/\s+/g, '')
        .toUpperCase();
    
    const raw = `${bank}|${date}|${amount}|${balance}|${reference}|${description}`;
    
    // Fallback se crypto.subtle não estiver disponível (HTTP)
    if (!crypto.subtle) {
        let hash = 0;
        for (let i = 0; i < raw.length; i++) {
            const char = raw.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32bit integer
        }
        // Converter para unsigned 32-bit inteiro
        return "fallback_" + (hash >>> 0).toString(16);
    }

    const encoder = new TextEncoder();
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoder.encode(raw));
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Grava uma entrada bancária no PocketBase (com verificação manual de duplicados)
 */
export async function saveBankIncome(data) {
    try {
        const signature = await buildSignature(data);
        
        // 1. Verificação manual para evitar duplicação (caso a base de dados não tenha índice Unique configurado)
        const existing = await pb.collection('bank_incomes').getFullList({
            filter: `signature = "${signature}"`,
            requestKey: null
        });
        
        if (existing && existing.length > 0) {
            console.warn('[BANK] Duplicado detetado (pesquisa prévia ignorando):', data.description);
            return { ...existing[0], _isDuplicate: true };
        }

        // 2. Tentar inserir
        const payload = { ...data, signature };
        const created = await pb.collection('bank_incomes').create(payload);
        return { ...created, _isNew: true };
    } catch (e) {
        // Fallback: PocketBase returns 422 for unique index violations
        if (e.status === 422 && e?.data?.signature?.code === 'unique') {
            console.warn('[BANK] Duplicado detetado via índice da BD:', data.description);
            const sig = await buildSignature(data);
            const existing = await pb.collection('bank_incomes').getFullList({
                filter: `signature = "${sig}"`,
                requestKey: null
            });
            return { ...(existing[0] || {}), _isDuplicate: true };
        }
        console.error('[BANK] Unexpected error while saving:', e);
        throw e;
    }
}

/**
 * Lista entradas bancárias do PocketBase
 */
export async function listBankIncomes(filter = '', perPage = 5000) {
    const options = {
        sort: '-date',
        requestKey: null // Allow multiple concurrent requests if needed
    };
    if (filter && filter.trim() !== '') {
        options.filter = filter;
    }
    const result = await pb.collection('bank_incomes').getList(1, perPage, options);
    
    // Normalizar dados (PocketBase pode retornar campos de seleção como arrays)
    const normalized = result.items.map(item => ({
        ...item,
        bank: Array.isArray(item.bank) ? item.bank[0] : (item.bank || 'UNKNOWN')
    }));

    state.bank.incomes = normalized;
    return normalized;
}

/**
 * Procura pagamentos no PocketBase com suporte a múltiplos filtros bancários
 * Suporta tanto a chamada clássica (bank, amount, term, includeReconciled)
 * quanto passagem de objeto rico { bank, accountOwner, amount, amountTolerance, amountMin, amountMax, reference, dateFrom, dateTo, channel, term, includeReconciled, limit }
 */
export async function searchPayments(bankOrOptions, amount, term, includeReconciled = false, extraOpts = {}) {
    let opts = {};
    if (typeof bankOrOptions === 'object' && bankOrOptions !== null) {
        opts = { ...bankOrOptions };
    } else {
        opts = {
            bank: bankOrOptions,
            amount: amount,
            term: term,
            includeReconciled: includeReconciled,
            ...extraOpts
        };
    }

    let conditions = [];

    // Se o operador não quer ver usados, filtra estritamente reconciled != true
    if (!opts.includeReconciled) {
        conditions.push("reconciled != true");
    }

    // 1. Banco (BIM, BCI, STB, NEDBANK, EMOLA)
    if (opts.bank) {
        let cleanBank = String(opts.bank).replace(' BOSS', '').replace(' JUPITER', '').trim();
        if (cleanBank) {
            conditions.push(`bank ~ "${cleanBank}"`);
        }
    }

    // 2. Titular da Conta (JUPITER, FILIPE/BOSS)
    if (opts.accountOwner) {
        let owner = String(opts.accountOwner).trim();
        if (owner) {
            conditions.push(`account_owner ~ "${owner.replace(/"/g, '\\"')}"`);
        }
    }

    // 3. Referência / Nº de Documento / Num. Operação (Standard Bank FT..., Nedbank FT..., BCI Doc#, BIM Ref)
    if (opts.reference) {
        let cleanRef = String(opts.reference).trim().replace(/"/g, '\\"');
        if (cleanRef) {
            conditions.push(`(reference ~ "${cleanRef}" || description ~ "${cleanRef}")`);
        }
    }

    // 4. Valor (Exato, com Tolerância ±MT ou Intervalo Min-Max)
    const parseNum = (v) => {
        if (v === undefined || v === null || v === '') return NaN;
        let s = String(v).trim();
        if (/^-?\d{1,3}(?:\.\d{3})*(?:,\d+)?$/.test(s)) {
            s = s.replace(/\./g, '').replace(',', '.');
        } else if (/^-?\d+(?:,\d+)?$/.test(s)) {
            s = s.replace(',', '.');
        }
        return parseFloat(s);
    };

    const minVal = parseNum(opts.amountMin);
    const maxVal = parseNum(opts.amountMax);
    const baseVal = parseNum(opts.amount);
    const tolVal = parseNum(opts.amountTolerance);

    if (!isNaN(minVal) && !isNaN(maxVal)) {
        conditions.push(`amount >= ${minVal} && amount <= ${maxVal}`);
    } else if (!isNaN(minVal)) {
        conditions.push(`amount >= ${minVal}`);
    } else if (!isNaN(maxVal)) {
        conditions.push(`amount <= ${maxVal}`);
    } else if (!isNaN(baseVal)) {
        if (!isNaN(tolVal) && tolVal > 0) {
            const low = Math.max(0, baseVal - tolVal);
            const high = baseVal + tolVal;
            conditions.push(`amount >= ${low.toFixed(2)} && amount <= ${high.toFixed(2)}`);
        } else {
            conditions.push(`amount = ${baseVal}`);
        }
    }

    // 5. Intervalo de Datas (Data Movimento / Data Valor)
    if (opts.dateFrom) {
        conditions.push(`date >= "${opts.dateFrom} 00:00:00"`);
    }
    if (opts.dateTo) {
        conditions.push(`date <= "${opts.dateTo} 23:59:59"`);
    }

    // 6. Canal / Meio de Pagamento (P24, MPESA, EMOLA, IB, IZI, TRF)
    if (opts.channel) {
        const ch = String(opts.channel).toUpperCase().trim();
        if (ch === 'MPESA') {
            conditions.push('(description ~ "MPESA" || description ~ "M-PESA" || description ~ "CARTEIRAS")');
        } else if (ch === 'EMOLA') {
            conditions.push('(description ~ "EMOLA" || description ~ "E-MOLA" || bank ~ "EMOLA")');
        } else if (ch === 'P24' || ch === 'ATM' || ch === 'SIMO') {
            conditions.push('(description ~ "P24" || description ~ "ATM" || description ~ "SIMO")');
        } else if (ch === 'IB') {
            conditions.push('(description ~ "INTERNET BANKING" || description ~ " IB" || description ~ "IB|" || description ~ "SCI MB")');
        } else if (ch === 'IZI') {
            conditions.push('(description ~ "IZI")');
        } else if (ch === 'TRF') {
            conditions.push('(description ~ "TRF" || description ~ "TRANSF")');
        }
    }

    // 7. Termo Geral de Busca Livre
    if (opts.term) {
        const termFilter = buildSearchFilter(opts.term);
        if (termFilter) conditions.push(`(${termFilter})`);
    }

    const filter = conditions.join(" && ");
    const limit = opts.limit || 150;
    return await listBankIncomes(filter, limit);
}

export async function getPaymentsByAllocatedTo(allocatedTo) {
    try {
        const filter = `allocated_to = "${allocatedTo.replace(/"/g, '\\"')}"`;
        const res = await pb.collection('bank_incomes').getFullList({ filter });
        return res;
    } catch (e) {
        console.error("Erro ao buscar pagamentos alocados:", e);
        return [];
    }
}

export async function getPaymentsByAllocatedPrefix(prefix) {
    try {
        const cleanPrefix = String(prefix || '').replace(/"/g, '\\"');
        const filter = `reconciled = true && allocated_to ~ "${cleanPrefix}"`;
        const res = await pb.collection('bank_incomes').getFullList({ filter });
        return res;
    } catch (e) {
        console.warn("Aviso ao buscar pagamentos por prefixo:", e);
        return [];
    }
}

/**
 * Marca um pagamento como reconciliado ou faz o split se o valor for parcial
 */
export async function markPaymentReconciled(id, combinedInfo, allocatedAmount = null) {
    // 1. Obter o pagamento original
    const original = await pb.collection('bank_incomes').getOne(id);
    const totalAmount = parseFloat(original.amount);
    const amountToUse = allocatedAmount !== null ? parseFloat(allocatedAmount) : totalAmount;

    // Capturar o utilizador que está a vincular o pagamento
    const currentUser = pb.authStore.model;
    const userName = currentUser?.name || currentUser?.email || 'Operador';
    const userId = currentUser?.id || '';
    const nowIso = new Date().toISOString();

    // Gerar ou recuperar a Master Reference
    let masterRef = original.reference || "";
    if (!masterRef.includes("(Ref Mestre:")) {
        masterRef = (masterRef ? masterRef + " " : "") + `(Ref Mestre: ${original.id})`;
    }
    // Incluir tag de operador na referência para rastreabilidade imediata e resiliente
    if (!masterRef.includes("[Vinculado:")) {
        masterRef += ` [Vinculado: ${userName} em ${nowIso.substring(0, 10)}]`;
    }

    if (amountToUse < totalAmount) {
        // --- CENÁRIO DE SPLIT ---
        
        // A. Criar um NOVO registo para a parte reconciliada
        const splitData = {
            date: original.date,
            description: original.description,
            reference: masterRef,
            amount: amountToUse,
            balance: original.balance, // Mantemos o mesmo balance do extrato para a assinatura
            type: original.type || "",
            bank: Array.isArray(original.bank) ? original.bank[0] : (original.bank || ""),
            reconciled: true,
            allocated_to: combinedInfo,
            account_owner: original.account_owner || "",
            account_number: original.account_number || "",
            order_id: original.order_id || ""
        };
        
        // Gerar nova assinatura para o split
        const baseSig = await buildSignature(splitData);
        // Garantir que a assinatura do split é absolutamente única anexando um sufixo aleatório.
        // Isto evita colisões (erro 400 validation_not_unique) se o mesmo movimento for dividido múltiplas vezes.
        splitData.signature = `${baseSig}_split_${Math.random().toString(36).substring(2, 11)}`;
        
        await pb.collection('bank_incomes').create(splitData);

        // B. Atualizar o ORIGINAL com o valor restante e nova assinatura
        const remainingAmount = totalAmount - amountToUse;
        const updatedOriginal = {
            amount: remainingAmount,
            reference: masterRef,
            reconciled: false,
            allocated_to: ""
        };
        
        // NÃO recalculamos a assinatura do original. A assinatura deve ser imutável para evitar 
        // duplicações se o extrato for carregado novamente.

        return await pb.collection('bank_incomes').update(original.id, updatedOriginal);
    } else {
        // --- CENÁRIO NORMAL (TOTAL) ---
        const update = { 
            reconciled: true, 
            allocated_to: combinedInfo,
            reference: masterRef
        };
        
        // NÃO atualizamos a assinatura para manter a impressão digital original do extrato.

        return await pb.collection('bank_incomes').update(id, update);
    }
}

export async function getPaymentsByMasterRef(masterRef) {
    try {
        if (!masterRef) return [];
        const match = masterRef.match(/\(Ref Mestre:\s*([^)]+)\)/);
        if (!match) return [];
        const masterToken = `(Ref Mestre: ${match[1].trim()})`;
        const filter = `reference ~ "${masterToken.replace(/"/g, '\\"')}"`;
        return await pb.collection('bank_incomes').getFullList({ filter });
    } catch (e) {
        console.error("Erro ao buscar pagamentos por Ref Mestre:", e);
        return [];
    }
}

/**
 * Desaloca um pagamento reconciliado no PocketBase (bank_incomes).
 * Trata com precisão todos os cenários de pagamentos divididos (splits):
 * 1. Se for um split filho e o mestre estiver livre, reintegra o valor no mestre e elimina o split.
 * 2. Se for o mestre a ser desalocado e existirem splits filhos livres, absorve-os de volta.
 * 3. Se partes do split estiverem em uso por outros clientes, preserva rigorosamente os seus valores sem adulterações.
 * 4. Se options.mergeSplit === false, liberta apenas a fatia específica para reatribuição imediata.
 */
export async function unallocatePayment(id, options = {}) {
    const payment = await pb.collection('bank_incomes').getOne(id);
    if (!payment) throw new Error("Movimento bancário não encontrado.");

    const prevAllocatedTo = payment.allocated_to || "";
    const amount = payment.amount;

    // Verificar se é um split filho com Ref Mestre
    const masterMatch = payment.reference && payment.reference.match(/\(Ref Mestre:\s*([^)]+)\)/);
    const masterId = masterMatch ? masterMatch[1].trim() : null;
    const isSplitChild = (payment.signature && payment.signature.includes('_split_')) || (masterId && masterId !== payment.id);

    // CASO 1: É um split filho e options.mergeSplit !== false
    if (isSplitChild && masterId && options.mergeSplit !== false) {
        try {
            const master = await pb.collection('bank_incomes').getOne(masterId);
            // Só reintegra se o mestre existir e NÃO estiver já reconciliado/alocado a outro cliente
            if (master && !master.reconciled) {
                const masterNewAmount = (parseFloat(master.amount) || 0) + (parseFloat(payment.amount) || 0);
                
                // Verificar se após esta reintegração ainda sobram outros filhos
                const siblings = await getPaymentsByMasterRef(`(Ref Mestre: ${master.id})`);
                const otherChildren = siblings.filter(s => s.id !== master.id && s.id !== payment.id);
                
                let masterCleanRef = master.reference || "";
                masterCleanRef = masterCleanRef.replace(/\s*\[Vinculado:[^\]]+\]/g, '').trim();
                if (otherChildren.length === 0) {
                    masterCleanRef = masterCleanRef.replace(/\s*\(Ref Mestre:\s*[^)]+\)/g, '').trim();
                }

                await pb.collection('bank_incomes').update(master.id, {
                    amount: masterNewAmount,
                    reconciled: false,
                    allocated_to: "",
                    reference: masterCleanRef
                });
                await pb.collection('bank_incomes').delete(payment.id);
                return {
                    success: true,
                    mergedWithMaster: true,
                    masterId: master.id,
                    prevAllocatedTo,
                    amount,
                    record: master
                };
            }
        } catch (err) {
            console.warn("[unallocatePayment] Não foi possível reintegrar no mestre, desalocando individualmente:", err);
        }
    }

    // Limpar tag [Vinculado: ...] da referência para deixar o registo limpo
    let cleanRef = payment.reference || "";
    cleanRef = cleanRef.replace(/\s*\[Vinculado:[^\]]+\]/g, '').trim();

    // CASO 2: É o registo Mestre que está a ser desalocado e options.mergeSplit !== false
    // Verificar se existem splits filhos que já estavam LIVRES para serem absorvidos de volta
    if (!isSplitChild && masterId && options.mergeSplit !== false) {
        try {
            const siblings = await getPaymentsByMasterRef(`(Ref Mestre: ${payment.id})`);
            const freeChildren = siblings.filter(s => s.id !== payment.id && !s.reconciled);
            const reconciledChildren = siblings.filter(s => s.id !== payment.id && s.reconciled);

            if (freeChildren.length > 0) {
                let additionalAmount = 0;
                for (const child of freeChildren) {
                    additionalAmount += (parseFloat(child.amount) || 0);
                    await pb.collection('bank_incomes').delete(child.id);
                }
                const masterNewAmount = (parseFloat(payment.amount) || 0) + additionalAmount;

                if (reconciledChildren.length === 0) {
                    cleanRef = cleanRef.replace(/\s*\(Ref Mestre:\s*[^)]+\)/g, '').trim();
                }

                const updated = await pb.collection('bank_incomes').update(payment.id, {
                    amount: masterNewAmount,
                    reconciled: false,
                    allocated_to: "",
                    reference: cleanRef
                });

                return {
                    success: true,
                    mergedWithMaster: true,
                    reintegratedChildrenCount: freeChildren.length,
                    paymentId: payment.id,
                    prevAllocatedTo,
                    amount: masterNewAmount,
                    record: updated
                };
            }
        } catch (err) {
            console.warn("[unallocatePayment] Não foi possível absorver filhos livres no mestre:", err);
        }
    }

    // Desalocação padrão: apenas desmarca como reconciliado e limpa allocated_to
    const updated = await pb.collection('bank_incomes').update(payment.id, {
        reconciled: false,
        allocated_to: "",
        reference: cleanRef
    });

    return {
        success: true,
        mergedWithMaster: false,
        paymentId: payment.id,
        prevAllocatedTo,
        amount,
        record: updated
    };
}


/**
 * Realiza o login do utilizador
 */
export async function login(email, pass) {
    return await pb.collection('users').authWithPassword(email, pass);
}

/**
 * Limpa a sessão
 */
export function logout() {
    pb.authStore.clear();
}

/** --- MÓDULO CONFIRM (GOOGLE API) --- **/

export async function readGSheet(projectRecord, range = 'A1:AZ1000', skipModifiedTimeCheck = false) {
    const spreadsheetId = typeof projectRecord === 'string' ? projectRecord : projectRecord?.sheetId;
    const projectId = typeof projectRecord === 'object' ? projectRecord?.id : (state.confirm.projectId || null);
    
    if (projectId) state.confirm.projectId = projectId;
    state.confirm.sheetId = spreadsheetId;
    state.confirm.isOfflineMode = false;
    
    let hasPendingSync = false;
    let pbRecord = null;
    
    if (projectId) {
        try {
            pbRecord = await pb.collection('confirm_projects').getOne(projectId);
            hasPendingSync = pbRecord.has_pending_sync === true;
            state.confirm.hasPendingSync = hasPendingSync;
            console.log(`[SYNC] Projeto carregado do PB. has_pending_sync = ${hasPendingSync}`);
        } catch (e) {
            console.warn("[SYNC] Erro ao carregar projeto do PocketBase:", e);
        }
    }

    // Fluxo de Sincronização Pendente (Prioridade ao PocketBase)
    if (hasPendingSync && pbRecord?.sheet_data) {
        console.log("[SYNC] Alterações offline detetadas. Verificando conflitos com Google Sheets...");
        let conflictDetected = false;
        
        try {
            // Verificar data de modificação no Google
            const updateCheckRes = await fetch('/api/google/sheet/check-update', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ spreadsheetId })
            });
            
            if (updateCheckRes.ok) {
                const checkData = await updateCheckRes.json();
                const gsheetModifiedTime = checkData.modifiedTime ? new Date(checkData.modifiedTime).getTime() : 0;
                const pbLastSync = pbRecord.last_sync ? new Date(pbRecord.last_sync).getTime() : 0;
                
                // Tolerância de 10 segundos
                if (gsheetModifiedTime > (pbLastSync + 10000)) {
                    console.warn(`[SYNC] CONFLITO! GSheet modificado externamente (${new Date(gsheetModifiedTime)}) depois da última sync (${new Date(pbLastSync)}).`);
                    conflictDetected = true;
                }
            }
        } catch (err) {
            console.log("[SYNC] GSheet ainda está inacessível durante tentativa de verificação.");
            // Mantemos em modo offline
        }

        // Carregar dados locais do PB para a app funcionar imediatamente
        const pbData = pbRecord.sheet_data;
        state.confirm.data = pbData.values || pbData;
        state.confirm.notes = pbData.notes || [];
        state.confirm.range = pbData.range || 'Sheet1!A1:AZ1000';
        if (state.confirm.range && state.confirm.range.includes('!')) {
            state.confirm.sheetTitle = state.confirm.range.split('!')[0].replace(/'/g, '');
        } else {
            state.confirm.sheetTitle = 'Sheet1';
        }
        if (state.confirm.data && state.confirm.data.length > 0) state.confirm.columns = state.confirm.data[0];

        if (conflictDetected) {
            // Disparar evento global para UI mostrar modal de conflito
            window.dispatchEvent(new CustomEvent('confirmSyncConflict', { 
                detail: { projectId, spreadsheetId, pbRecord }
            }));
            state.confirm.isOfflineMode = true;
        } else {
            console.log("[SYNC] Sincronizando dados pendentes do PocketBase para o GSheet...");
            syncPendingChangesToGSheet().then(() => {
                console.log("[SYNC] Restauro no GSheet concluído com sucesso.");
            }).catch(syncErr => {
                console.warn("[SYNC] GSheet inacessível no arranque. Mantendo modo PocketBase ativo.", syncErr.message);
                state.confirm.isOfflineMode = true;
                window.dispatchEvent(new CustomEvent('confirmModeChanged', { detail: { offline: true, pendingSync: true } }));
            });
        }
        
        window.dispatchEvent(new CustomEvent('confirmModeChanged', { detail: { offline: state.confirm.isOfflineMode } }));
        return state.confirm.data;
    }

    // Fluxo Normal (Prioridade ao Google Sheets)
    try {
        const res = await fetch('/api/google/sheet/read', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ spreadsheetId, range })
        });
        
        if (!res.ok) {
            const error = await res.json();
            throw new Error(error.error || "Erro ao ler GSheet");
        }
        
        const data = await res.json();
        state.confirm.data = data.values || data;
        state.confirm.notes = data.notes || [];
        state.confirm.lastSheetHash = data.hash || null;
        state.confirm.range = data.range || 'Sheet1!A1:AZ1000';
        if (state.confirm.range && state.confirm.range.includes('!')) {
            state.confirm.sheetTitle = state.confirm.range.split('!')[0].replace(/'/g, '');
        } else {
            state.confirm.sheetTitle = 'Sheet1';
        }
        if (state.confirm.data && state.confirm.data.length > 0) state.confirm.columns = state.confirm.data[0];

        // Atualizar PocketBase com snapshot mais recente
        if (projectId) {
            try {
                await pb.collection('confirm_projects').update(projectId, {
                    sheet_data: {
                        values: state.confirm.data,
                        notes: state.confirm.notes,
                        range: state.confirm.range
                    },
                    last_sync: new Date().toISOString(),
                    has_pending_sync: false
                });
                console.log("[SYNC] Backup do GSheet guardado no PocketBase.");
            } catch (pbErr) {
                console.warn("[SYNC] Erro ao guardar snapshot no PocketBase:", pbErr);
            }
        }

        // Buscar data de modificação inicial da planilha
        if (!skipModifiedTimeCheck) {
            try {
                const updateCheckRes = await fetch('/api/google/sheet/check-update', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ spreadsheetId })
                });
                if (updateCheckRes.ok) {
                    const updateCheckData = await updateCheckRes.json();
                    state.confirm.lastModifiedTime = updateCheckData.modifiedTime;
                    console.log(`[API] Guardado lastModifiedTime inicial: ${state.confirm.lastModifiedTime}`);
                }
            } catch (checkErr) {
                console.warn("[API] Erro ao obter data de modificação inicial:", checkErr);
            }
        }

        window.dispatchEvent(new CustomEvent('confirmModeChanged', { detail: { offline: false } }));
        return state.confirm.data;

    } catch (gsheetErr) {
        console.error("[SYNC] GSheet inacessível:", gsheetErr);
        // Fallback para PocketBase
        if (pbRecord && pbRecord.sheet_data) {
            console.log("[SYNC] Fallback: Carregando dados do PocketBase (Modo Offline ativado).");
            state.confirm.isOfflineMode = true;
            const pbData = pbRecord.sheet_data;
            state.confirm.data = pbData.values || pbData;
            state.confirm.notes = pbData.notes || [];
            state.confirm.range = pbData.range || 'Sheet1!A1:AZ1000';
            if (state.confirm.range && state.confirm.range.includes('!')) {
                state.confirm.sheetTitle = state.confirm.range.split('!')[0].replace(/'/g, '');
            } else {
                state.confirm.sheetTitle = 'Sheet1';
            }
            if (state.confirm.data && state.confirm.data.length > 0) state.confirm.columns = state.confirm.data[0];
            
            window.dispatchEvent(new CustomEvent('confirmModeChanged', { detail: { offline: true } }));
            return state.confirm.data;
        } else {
            throw new Error("GSheet inacessível e nenhum backup encontrado no PocketBase.");
        }
    }
}

let pbSyncTimeout = null;

export async function debouncedSyncToPocketBase(forcePending = false) {
    if (!state.confirm.projectId) return;
    
    if (pbSyncTimeout) {
        clearTimeout(pbSyncTimeout);
    }
    
    pbSyncTimeout = setTimeout(async () => {
        try {
            console.log("[SYNC] Guardando alterações no PocketBase...");
            
            const payload = {
                sheet_data: {
                    values: state.confirm.data,
                    notes: state.confirm.notes,
                    range: state.confirm.range
                }
            };
            
            if (forcePending || state.confirm.isOfflineMode || state.confirm.hasPendingSync) {
                payload.has_pending_sync = true;
                state.confirm.hasPendingSync = true;
            }
            
            await pb.collection('confirm_projects').update(state.confirm.projectId, payload);
            console.log("[SYNC] Gravação no PocketBase concluída com sucesso.");
        } catch (e) {
            console.error("[SYNC] Falha ao gravar no PocketBase:", e);
        }
    }, 400);
}

function getColLetterFromIdx(idx) {
    let colLetter = '';
    while (idx >= 0) {
        colLetter = String.fromCharCode(65 + (idx % 26)) + colLetter;
        idx = Math.floor(idx / 26) - 1;
    }
    return colLetter;
}

function getIdxFromColLetter(letter) {
    let idx = 0;
    for (let i = 0; i < letter.length; i++) {
        idx = idx * 26 + (letter.charCodeAt(i) - 65 + 1);
    }
    return idx - 1;
}

function protectGSheetUpdates(updates, isSingleUpdate = false) {
    if (!updates) return updates;
    const items = isSingleUpdate ? [updates] : (Array.isArray(updates) ? updates : [updates]);
    
    const protectedCols = new Set();
    const protectedRows = new Set();
    
    if (state && state.confirm && state.confirm.data && state.confirm.data.length > 0) {
        const headers = state.confirm.columns || state.confirm.data[0] || [];
        headers.forEach((col, idx) => {
            const h = String(col || '').toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
            // Fórmulas exatas protegidas: AMOUNT DUTY, BALANCE, AMOUNT FREIGHT, BALANCE FREIGHT
            if (
                (h.includes('AMOUNT') && h.includes('DUTY')) || h === 'VALOR DUTY' || h === 'TOTAL DUTY' ||
                h === 'BALANCE' || h === 'SALDO' || h === 'BALANCO' ||
                (h.includes('AMOUNT') && h.includes('FREIGHT')) || (h.includes('VALOR') && h.includes('FRETE')) ||
                (h.includes('BALANCE') && h.includes('FREIGHT')) || (h.includes('SALDO') && h.includes('FRETE'))
            ) {
                protectedCols.add(getColLetterFromIdx(idx).toUpperCase());
                protectedCols.add(idx);
            }
        });

        state.confirm.data.forEach((row, idx) => {
            if (!row || idx === 0) return;
            const c0 = String(row[0] || '').toUpperCase().trim();
            const c1 = String(row[1] || '').toUpperCase().trim();
            if (c0 === 'TOTAL' || c0 === 'TOTAIS' || c0.startsWith('TOTAL ') || c1 === 'TOTAL') {
                protectedRows.add(idx + 1); // GSheet rows are 1-indexed
            }
        });
    }

    const cleanUpdates = [];

    for (const item of items) {
        if (!item || !item.range) continue;
        const lastExclIdx = item.range.lastIndexOf('!');
        const sheetPrefix = lastExclIdx !== -1 ? item.range.substring(0, lastExclIdx + 1) : '';
        const rangeStr = lastExclIdx !== -1 ? item.range.substring(lastExclIdx + 1) : item.range;
        
        const match = rangeStr.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/i);
        if (!match) {
            cleanUpdates.push(item);
            continue;
        }

        const startColStr = match[1].toUpperCase();
        const startRow = parseInt(match[2], 10);
        const endColStr = match[3] ? match[3].toUpperCase() : startColStr;
        const endRow = match[4] ? parseInt(match[4], 10) : startRow;

        // Linha 1 é linha de cabeçalhos (headers) - permitida
        if (startRow === 1 && endRow === 1) {
            cleanUpdates.push(item);
            continue;
        }

        let touchesTotalRow = false;
        for (let r = startRow; r <= endRow; r++) {
            if (protectedRows.has(r)) {
                touchesTotalRow = true;
                break;
            }
        }
        if (touchesTotalRow) {
            console.warn(`[GSHEET-PROTECTED] Bloqueada tentativa de alteração na linha de TOTAL: ${item.range}`);
            continue;
        }

        if (startColStr === endColStr) {
            if (protectedCols.has(startColStr)) {
                console.warn(`[GSHEET-PROTECTED] Bloqueada alteração na coluna com fórmula (${startColStr}): ${item.range}`);
                continue;
            }
            cleanUpdates.push(item);
        } else if (startRow === endRow && Array.isArray(item.values) && item.values[0]) {
            const startColIdx = getIdxFromColLetter(startColStr);
            const valuesRow = item.values[0];
            for (let c = 0; c < valuesRow.length; c++) {
                const currentColIdx = startColIdx + c;
                const currentColLetter = getColLetterFromIdx(currentColIdx).toUpperCase();
                if (protectedCols.has(currentColLetter) || protectedCols.has(currentColIdx)) {
                    console.warn(`[GSHEET-PROTECTED] Pulada coluna com fórmula (${currentColLetter}) ao atualizar linha inteira.`);
                    continue;
                }
                cleanUpdates.push({
                    range: `${sheetPrefix}${currentColLetter}${startRow}`,
                    values: [[valuesRow[c]]]
                });
            }
        } else {
            cleanUpdates.push(item);
        }
    }

    return isSingleUpdate ? (cleanUpdates.length > 0 ? cleanUpdates[0] : null) : cleanUpdates;
}

export async function updateGSheet(spreadsheetId, range, values) {
    const protectedItem = protectGSheetUpdates({ range, values }, true);
    if (!protectedItem) {
        console.warn(`[GSHEET-PROTECTED] Atualização única bloqueada em ${range} para proteger fórmulas/totais.`);
        return { success: true, protected: true };
    }

    try {
        const res = await fetch('/api/google/sheet/update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ spreadsheetId, range: protectedItem.range, values: protectedItem.values })
        });
        if (!res.ok) {
            const error = await res.json();
            throw new Error(error.error || "Erro ao atualizar GSheet");
        }
        const data = await res.json();
        debouncedSyncToPocketBase(false);
        return data;
    } catch (err) {
        console.warn("[SYNC] GSheet update falhou. Guardando no PocketBase como pendência.", err.message);
        state.confirm.hasPendingSync = true;
        debouncedSyncToPocketBase(true);
        window.dispatchEvent(new CustomEvent('confirmModeChanged', { detail: { offline: true, pendingSync: true } }));
        return { success: true, offline: true, pendingSync: true };
    }
}

export async function updateGSheetBatch(spreadsheetId, dataUpdate) {
    const protectedBatch = protectGSheetUpdates(dataUpdate, false);
    if (!protectedBatch || protectedBatch.length === 0) {
        console.warn(`[GSHEET-PROTECTED] Todos os itens em batch foram bloqueados para proteger fórmulas ou linha de TOTAL.`);
        return { success: true, protected: true };
    }

    try {
        const res = await fetch('/api/google/sheet/batch-update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ spreadsheetId, data: protectedBatch })
        });
        if (!res.ok) {
            const error = await res.json();
            throw new Error(error.error || "Erro ao atualizar GSheet em lote");
        }
        const responseData = await res.json();
        debouncedSyncToPocketBase(false);
        return responseData;
    } catch (err) {
        console.warn("[SYNC] GSheet batchUpdate falhou. Guardando no PocketBase como pendência.", err.message);
        state.confirm.hasPendingSync = true;
        debouncedSyncToPocketBase(true);
        window.dispatchEvent(new CustomEvent('confirmModeChanged', { detail: { offline: true, pendingSync: true } }));
        return { success: true, offline: true, pendingSync: true };
    }
}

export async function updateGSheetNote(spreadsheetId, sheetName, row, col, note, color = null) {
    if (!state.confirm.notes) state.confirm.notes = [];
    if (!state.confirm.notes[row]) state.confirm.notes[row] = [];
    state.confirm.notes[row][col] = note;
    debouncedSyncToPocketBase(false);

    try {
        const res = await fetch('/api/google/sheet/update-notes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ spreadsheetId, sheetName, row, col, note, color })
        });
        if (!res.ok) {
            const error = await res.json();
            throw new Error(error.error || "Erro ao atualizar nota no GSheet");
        }
        return await res.json();
    } catch (err) {
        console.warn("[SYNC] GSheet updateNote falhou. Guardando no PocketBase.", err.message);
        debouncedSyncToPocketBase(true);
        return { success: true, offline: true };
    }
}

/**
 * Insere estruturalmente uma nova coluna na Google Sheet numa posição base-0 específica.
 * Idempotente: se já existir na folha, devolve o índice existente.
 */
export async function insertGSheetColumn(spreadsheetId, sheetName, columnIndex, headerName) {
    try {
        const res = await fetch('/api/google/sheet/insert-column', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ spreadsheetId, sheetName, columnIndex, headerName })
        });
        if (!res.ok) {
            const error = await res.json();
            throw new Error(error.error || 'Erro ao inserir coluna no GSheet');
        }
        const responseData = await res.json();
        debouncedSyncToPocketBase(false);
        return responseData;
    } catch (err) {
        console.warn('[SYNC] GSheet insertColumn falhou. Guardando no PocketBase como pendência.', err.message);
        state.confirm.hasPendingSync = true;
        debouncedSyncToPocketBase(true);
        window.dispatchEvent(new CustomEvent('confirmModeChanged', { detail: { offline: true, pendingSync: true } }));
        return { success: true, offline: true, pendingSync: true, columnIndex };
    }
}

export async function syncPendingChangesToGSheet() {
    if (!state.confirm.sheetId) {
        throw new Error("Nenhum projeto Google Sheets ativo.");
    }

    let valuesToSync = state.confirm.data;
    if (state.confirm.projectId) {
        try {
            const pbRec = await pb.collection('confirm_projects').getOne(state.confirm.projectId);
            if (pbRec?.sheet_data?.values) {
                valuesToSync = pbRec.sheet_data.values;
            }
        } catch (e) {
            console.warn("[SYNC-ALL] Usando dados em memória local:", e);
        }
    }

    if (!valuesToSync || valuesToSync.length === 0) {
        throw new Error("Nenhum dado encontrado para sincronizar.");
    }

    let sheetName = 'Folha1';
    if (state.confirm.range && state.confirm.range.includes('!')) {
        sheetName = state.confirm.range.split('!')[0].replace(/'/g, '');
    }

    // 1. Tentar ler dados actuais do GSheet para comparar e enviar APENAS as diferenças reais
    let liveRows = [];
    try {
        const liveRes = await fetch('/api/google/sheet/read', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ spreadsheetId: state.confirm.sheetId, range: state.confirm.range || `${sheetName}!A1:AZ1000` })
        });
        if (liveRes.ok) {
            const liveData = await liveRes.json();
            liveRows = liveData.values || [];
        }
    } catch (e) {
        console.warn("[SYNC-DIFF] Não foi possível ler liveRows do GSheet, enviando lote completo de segurança:", e.message);
    }

    const cleanStr = (val) => String(val !== undefined && val !== null ? val : '').trim().toUpperCase();

    const batch = [];
    const headers = valuesToSync[0] || [];
    const protectedCols = new Set();
    
    headers.forEach((col, idx) => {
        const h = String(col || '').toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        if (
            (h.includes('AMOUNT') && h.includes('DUTY')) || h === 'VALOR DUTY' || h === 'TOTAL DUTY' ||
            h === 'BALANCE' || h === 'SALDO' || h === 'BALANCO' ||
            (h.includes('AMOUNT') && h.includes('FREIGHT')) || (h.includes('VALOR') && h.includes('FRETE')) ||
            (h.includes('BALANCE') && h.includes('FREIGHT')) || (h.includes('SALDO') && h.includes('FRETE'))
        ) {
            protectedCols.add(idx);
        }
    });

    for (let r = 1; r < valuesToSync.length; r++) {
        const row = valuesToSync[r];
        if (!row || row.length === 0) continue;
        const c0 = String(row[0] || '').toUpperCase().trim();
        if (c0 === 'TOTAL' || c0 === 'TOTAIS' || c0.startsWith('TOTAL ')) continue;

        const liveRow = liveRows[r] || [];
        const rowNum = r + 1;
        for (let c = 0; c < row.length; c++) {
            if (protectedCols.has(c)) continue;
            const val = row[c];
            if (val === undefined || val === null) continue;

            // Se temos liveRows, só envia se houver diferença real!
            if (liveRows.length > 0) {
                const liveVal = liveRow[c];
                if (cleanStr(val) === cleanStr(liveVal)) continue;
            } else if (String(val) === '') {
                continue;
            }

            const colLetter = getColLetterFromIdx(c);
            batch.push({
                range: `${sheetName}!${colLetter}${rowNum}`,
                values: [[val]]
            });
        }
    }

    if (batch.length === 0) {
        console.log("[SYNC] GSheet e PocketBase já estão 100% sincronizados. Limpando flag de pendência.");
        state.confirm.hasPendingSync = false;
        state.confirm.isOfflineMode = false;
        if (state.confirm.projectId) {
            await pb.collection('confirm_projects').update(state.confirm.projectId, {
                has_pending_sync: false,
                last_sync: new Date().toISOString()
            }).catch(() => {});
        }
        window.dispatchEvent(new CustomEvent('confirmModeChanged', { detail: { offline: false, pendingSync: false } }));
        return { success: true, count: 0, message: "Já sincronizado." };
    }

    console.log(`[SYNC] Enviando ${batch.length} diferenças cirúrgicas para o Google Sheets em lotes...`);

    // Enviar em blocos de até 100 itens para evitar exceder limites de quota/payload do Google Sheets
    const CHUNK_SIZE = 100;
    for (let i = 0; i < batch.length; i += CHUNK_SIZE) {
        const chunk = batch.slice(i, i + CHUNK_SIZE);
        const res = await fetch('/api/google/sheet/batch-update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ spreadsheetId: state.confirm.sheetId, data: chunk })
        });

        if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            throw new Error(errJson.error || "Falha ao enviar lote de alterações para o Google Sheets");
        }
    }

    state.confirm.hasPendingSync = false;
    state.confirm.isOfflineMode = false;
    if (state.confirm.projectId) {
        await pb.collection('confirm_projects').update(state.confirm.projectId, {
            has_pending_sync: false,
            last_sync: new Date().toISOString()
        });
    }

    window.dispatchEvent(new CustomEvent('confirmModeChanged', { detail: { offline: false, pendingSync: false } }));
    return { success: true, count: batch.length };
}

// --- REALTIME EVENTOS (CONFIRM) ---
let confirmUnsubscribe = null;

export async function emitConfirmEvent(sheetId, rowIndex, type, payload = {}) {
    if (!pb.authStore.model) {
        console.warn("[SSE-FASE-1][EMISSÃO-WARN] Tentativa de emitir evento sem estar autenticado.");
        return;
    }
    try {
        console.log(`[SSE-FASE-1][EMISSÃO] Emitindo evento '${type}' para linha ${rowIndex} no GSheet: ${sheetId}`, payload);
        await pb.collection('confirm_events').create({
            sheet_id: sheetId,
            row_index: rowIndex,
            type: type,
            payload: payload,
            user: pb.authStore.model.id
        });
        console.log(`[SSE-FASE-1][SUCESSO] Evento '${type}' gravado no PocketBase com sucesso para a linha ${rowIndex}.`);
    } catch (err) {
        console.error("[SSE-FASE-1][ERRO] Erro ao criar evento no PocketBase:", err);
    }
}

export async function getRecentConfirmEvents(sheetId) {
    if (!pb.authStore.model) {
        console.warn("[PocketBase Realtime] Tentativa de obter eventos recentes sem estar autenticado.");
        return [];
    }
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString().replace('T', ' ').substring(0, 19);
    const filter = `sheet_id = "${sheetId}" && created >= "${fiveMinutesAgo}"`;
    try {
        console.log("[PocketBase Realtime] Procurando locks/eventos recentes com filtro:", filter);
        const list = await pb.collection('confirm_events').getFullList({
            filter: filter,
            sort: 'created'
        });
        console.log("[PocketBase Realtime] Eventos recentes encontrados:", list.length);
        return list;
    } catch (err) {
        console.error("[PocketBase Realtime] Erro ao obter eventos recentes:", err);
        return [];
    }
}

export async function subscribeConfirmEvents(sheetId, callback) {
    if (confirmUnsubscribe) {
        console.log("[SSE-FASE-2][RE-SUBSCRIÇÃO] Cancelando subscrição anterior antes de subscrever novamente...");
        await unsubscribeConfirmEvents();
    }
    
    const filter = `sheet_id = "${sheetId}"`;
    console.log(`[SSE-FASE-2][CONEXÃO] Iniciando subscrição SSE no PocketBase para o GSheet: ${sheetId}`);
    try {
        confirmUnsubscribe = await pb.collection('confirm_events').subscribe('*', function (e) {
            console.log(`[SSE-FASE-3][RECEÇÃO-SSE] Evento '${e.action}' recebido do PocketBase:`, e.record);
            if (e.record.sheet_id === sheetId) {
                console.log(`[SSE-FASE-3][PROCESSAR] O evento pertence ao GSheet atual (${sheetId}). Enviando para o callback do frontend...`);
                callback(e);
            } else {
                console.log(`[SSE-FASE-3][DESCARTE] Evento descartado (sheet_id do evento [${e.record.sheet_id}] diferente do atual [${sheetId}])`);
            }
        }, { filter });
        console.log("[SSE-FASE-2][SUCESSO] Subscrição em tempo real efetuada com sucesso!");
    } catch (err) {
        console.error("[SSE-FASE-2][ERRO] Falha ao conectar ao SSE do PocketBase:", err);
    }
}

export async function unsubscribeConfirmEvents() {
    if (confirmUnsubscribe) {
        console.log("[SSE-FASE-2][CANCELAR-SUBSCRIÇÃO] Cancelando subscrição ativa...");
        try {
            if (typeof confirmUnsubscribe === 'function') {
                await confirmUnsubscribe();
            }
            confirmUnsubscribe = null;
            console.log("[SSE-FASE-2][SUCESSO] Subscrição cancelada com sucesso.");
        } catch (err) {
            console.error("[SSE-FASE-2][ERRO] Erro ao cancelar subscrição:", err);
        }
    }
}

// --- REALTIME EVENTOS BANCO (bank_incomes) ---
let bankUnsubscribe = null;

export async function subscribeBankEvents(callback) {
    if (bankUnsubscribe) {
        console.log("[SSE-BANCO][RE-SUBSCRIÇÃO] Cancelando subscrição de banco anterior...");
        await unsubscribeBankEvents();
    }
    
    console.log("[SSE-BANCO][CONEXÃO] Iniciando subscrição SSE no PocketBase para extratos (bank_incomes)");
    try {
        bankUnsubscribe = await pb.collection('bank_incomes').subscribe('*', function (e) {
            console.log(`[SSE-BANCO][RECEÇÃO] Evento de banco '${e.action}':`, e.record);
            callback(e);
        });
        console.log("[SSE-BANCO][SUCESSO] Subscrição de banco em tempo real efetuada!");
    } catch (err) {
        console.error("[SSE-BANCO][ERRO] Falha ao conectar ao SSE de banco:", err);
    }
}

export async function unsubscribeBankEvents() {
    if (bankUnsubscribe) {
        console.log("[SSE-BANCO][CANCELAR] Cancelando subscrição de banco ativa...");
        try {
            await pb.collection('bank_incomes').unsubscribe('*');
            bankUnsubscribe = null;
            console.log("[SSE-BANCO][SUCESSO] Subscrição de banco cancelada.");
        } catch (err) {
            console.error("[SSE-BANCO][ERRO] Erro ao cancelar subscrição de banco:", err);
        }
    }
}

export async function listGDriveFiles(folderId, { updateState = true } = {}) {
    const res = await fetch('/api/google/drive/list', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ folderId })
    });
    if (!res.ok) {
        let error = {};
        try { error = await res.json(); } catch (e) {}
        const errorMsg = error.message || error.error || "Erro ao listar GDrive";
        const err = new Error(errorMsg);
        if (res.status === 401 || error.error === 'AUTH_REQUIRED' || errorMsg.includes('invalid_grant')) {
            err.isAuth = true;
            err.code = 'AUTH_REQUIRED';
        }
        throw err;
    }
    const files = await res.json();
    const list = files || [];
    if (updateState && state.confirm) {
        state.confirm.driveFiles = list;
    }
    return list;
}

export async function createGDriveFolder(name, parentId) {
    const res = await fetch('/api/google/drive/create-folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, parentId })
    });
    
    if (!res.ok) {
        const text = await res.text();
        let errorMsg = "Erro ao criar pasta";
        let isAuth = false;
        try {
            const error = JSON.parse(text);
            errorMsg = error.message || error.error || errorMsg;
            if (res.status === 401 || error.error === 'AUTH_REQUIRED' || errorMsg.includes('invalid_grant')) {
                isAuth = true;
            }
        } catch (e) {
            console.error("Servidor retornou HTML/Texto:", text);
        }
        const err = new Error(errorMsg);
        if (isAuth || res.status === 401) {
            err.isAuth = true;
            err.code = 'AUTH_REQUIRED';
        }
        throw err;
    }
    
    return await res.json();
}

export async function uploadGDriveFile(file, parentId) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('parentId', parentId);

    if (pb.authStore.model) {
        formData.append('uploadedBy', pb.authStore.model.name || pb.authStore.model.email || 'Utilizador');
        formData.append('uploadedById', pb.authStore.model.id || '');
    }
    
    const res = await fetch('/api/google/drive/upload', {
        method: 'POST',
        body: formData
    });
    
    if (!res.ok) {
        let error = {};
        try { error = await res.json(); } catch (e) {}
        const errorMsg = error.message || error.error || "Erro ao fazer upload";
        const err = new Error(errorMsg);
        if (res.status === 401 || error.error === 'AUTH_REQUIRED' || errorMsg.includes('invalid_grant')) {
            err.isAuth = true;
            err.code = 'AUTH_REQUIRED';
        }
        throw err;
    }
    
    return await res.json();
}

/**
 * Regista um evento de auditoria no PocketBase (confirm_events)
 */
export async function logConfirmAudit(sheetId, clientNo, clientName, actionType, details = {}) {
    if (!sheetId) return null;
    const user = pb.authStore.model;
    const userName = user?.name || user?.email || 'Sistema';
    const userId = user?.id || '';
    const nowIso = new Date().toISOString();

    try {
        const payload = {
            clientNo: String(clientNo || '').trim(),
            clientName: String(clientName || '').trim(),
            actionType,
            userName,
            userId,
            timestamp: nowIso,
            ...details
        };

        const rec = await pb.collection('confirm_events').create({
            sheet_id: sheetId,
            row_index: parseInt(clientNo, 10) || 0,
            type: `AUDIT_${actionType}`,
            payload: payload,
            user: userId || null
        });
        console.log(`[AUDIT] Evento '${actionType}' registado para Cliente ${clientNo}:`, payload);
        if (typeof window !== 'undefined' && typeof window.setAuditHistoryButtonVisible === 'function' && window.currentActiveClient) {
            const activeNo = String(window.currentActiveClient.no || '').trim();
            if (activeNo && activeNo === String(clientNo || '').trim()) {
                window.setAuditHistoryButtonVisible(true);
            }
        }
        return rec;
    } catch (err) {
        console.warn(`[AUDIT] Falha ao registar auditoria '${actionType}':`, err.message);
        return null;
    }
}

/**
 * Obtém os registos de auditoria de um cliente a partir de confirm_events
 */
export async function getClientAuditLogs(sheetId, clientNo) {
    if (!sheetId) return [];
    try {
        const cleanNo = String(clientNo || '').trim();
        const events = await pb.collection('confirm_events').getFullList({
            filter: `sheet_id = "${sheetId}" && type ~ "AUDIT_"`,
            sort: '-created'
        });

        if (!cleanNo) return events;

        return events.filter(e => {
            const p = e.payload || {};
            return String(p.clientNo || e.row_index).trim() === cleanNo;
        });
    } catch (err) {
        console.warn("[AUDIT] Erro ao obter histórico de auditoria:", err.message);
        return [];
    }
}

export async function deleteGDriveFile(fileId) {
    const res = await fetch(`/api/google/drive/file/${fileId}`, {
        method: 'DELETE'
    });
    
    if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Erro ao apagar ficheiro");
    }
    
    return await res.json();
}

// --- POCKETBASE: CONFIRM PROJECTS ---
export async function getConfirmProjects() {
    return await pb.collection('confirm_projects').getFullList({ sort: '-created' });
}

export async function saveConfirmProject(data) {
    const payload = { ...data };
    if (payload.id) {
        const id = payload.id;
        delete payload.id;
        return await pb.collection('confirm_projects').update(id, payload);
    } else {
        delete payload.id;
        return await pb.collection('confirm_projects').create(payload);
    }
}

export async function deleteConfirmProject(id) {
    return await pb.collection('confirm_projects').delete(id);
}

/**
 * Procura todas as tabelas e calcula balanços
 */
export async function fetchDashboardData() {
    const user = pb.authStore.model;
    if (!user) return [];
    const userId = user.id;
    const isAdmin = user.role === 'ADMIN';

    let tables = [];
    try {
        const filter = isAdmin ? '' : `user_id = "${userId}" || user_id = ""`;
        tables = await pb.collection('tables').getFullList(filter ? { filter, sort: '-created' } : { sort: '-created' });
    } catch (e) {
        tables = await pb.collection('tables').getFullList({ sort: '-created' });
    }

    if (tables.length === 0 && !isAdmin) {
        try {
            tables = await pb.collection('tables').getFullList({ sort: '-created' });
        } catch (e) {}
    }

    const [containers, balance] = await Promise.all([
        pb.collection('containers').getFullList({ sort: 'created' }),
        pb.collection('balance').getFullList({ sort: 'created' })
    ]);
    
    console.log(`[API] Tabelas encontradas: ${tables.length}, Contentores: ${containers.length}, Balanços: ${balance.length}`);

    // Calcular balanço para cada tabela
    tables.forEach(table => {
        const tableContainers = containers.filter(c => c.table_id === table.id);
        const tableBalances = balance.filter(b => b.table_id === table.id);
        
        let totalLiability = 0;
        tableContainers.forEach(c => {
            const duty = parseFloat(c.duty) || 0;
            const freight = parseFloat(c.freight) || 0;
            totalLiability += (duty - freight);
        });
        
        let netPayments = 0;
        tableBalances.forEach(b => {
            const rawAmount = parseFloat(b.amount) || 0;
            // Se tiver o campo type explícito ou valor negativo
            if (b.type === 'SAIDA' || b.type === 'REFUND') {
                netPayments -= Math.abs(rawAmount);
            } else if (b.type === 'ENTRADA' || b.type === 'PAYMENT') {
                netPayments += Math.abs(rawAmount);
            } else {
                // Retrocompatibilidade: respeitar sinal do amount
                netPayments += rawAmount;
            }
        });
        
        table.balance = totalLiability - netPayments;
    });

    state.tables = tables;
    state.containers = containers;
    state.balanceRecords = balance;
    return tables;
}

/**
 * Carrega dados de uma tabela específica
 */
export async function fetchTableData(tableId) {
    state.currentTableId = tableId;
    
    const [containers, balance] = await Promise.all([
        pb.collection('containers').getFullList({ filter: `table_id = "${tableId}"`, sort: 'created' }),
        pb.collection('balance').getFullList({ filter: `table_id = "${tableId}"`, sort: 'created' })
    ]);

    state.containers = containers;
    state.balanceRecords = balance;
    return { containers, balance };
}

export async function fetchBillTableConfig(tableId) {
    try {
        const res = await fetch(`/api/bill/config/${tableId}`);
        if (res.ok) {
            const config = await res.json();
            state.billConfig = config;
            state.billMode = config.mode || 'OLD';
            return config;
        }
    } catch (e) {
        console.warn("[BILL] Falha ao ler config da API:", e);
    }
    const local = localStorage.getItem('bill_cfg_' + tableId);
    const config = local ? JSON.parse(local) : { mode: 'OLD', source: null };
    state.billConfig = config;
    state.billMode = config.mode || 'OLD';
    return config;
}

export async function saveBillTableConfig(tableId, config) {
    try {
        localStorage.setItem('bill_cfg_' + tableId, JSON.stringify(config));
        state.billConfig = config;
        if (config.mode) state.billMode = config.mode;
        await fetch(`/api/bill/config/${tableId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(config)
        });
    } catch (e) {
        console.warn("[BILL] Falha ao salvar config na API:", e);
    }
}

export async function fetchBillSources() {
    try {
        const res = await fetch('/api/bill/sources');
        if (res.ok) {
            const data = await res.json();
            state.billSources = data;
            return data;
        }
    } catch (e) {
        console.warn("[BILL] Falha ao obter fontes:", e);
    }
    return { projects: [], groups: [] };
}

export async function fetchBillRealtimeData(tableId, sourceType = null, sourceId = null, refresh = false) {
    let url = `/api/bill/realtime/${tableId}`;
    const params = new URLSearchParams();
    if (sourceType) params.append('sourceType', sourceType);
    if (sourceId) params.append('sourceId', sourceId);
    if (refresh) params.append('refresh', '1');
    const qs = params.toString();
    if (qs) url += `?${qs}`;

    const res = await fetch(url);
    if (!res.ok) throw new Error('Erro ao carregar dados em tempo real da folha Google');
    const data = await res.json();
    state.billRealtimeData = data;
    return data;
}

// Operações de Mutação

export async function createTable(name, options = null) {
    const record = await pb.collection('tables').create({ name, user_id: pb.authStore.model.id });
    if (options && (options.mode || options.source)) {
        await saveBillTableConfig(record.id, {
            mode: options.mode || 'OLD',
            source: options.source || null
        });
    }
    return record;
}

export async function updateTable(id, name) {
    return await pb.collection('tables').update(id, { name });
}

export async function deleteTable(id) {
    // Primeiro eliminar dependências (o PocketBase não tem cascade delete nativo em todas as configs)
    const containers = await pb.collection('containers').getFullList({ filter: `table_id = "${id}"` });
    for (const c of containers) await pb.collection('containers').delete(c.id);
    
    const balances = await pb.collection('balance').getFullList({ filter: `table_id = "${id}"` });
    for (const b of balances) await pb.collection('balance').delete(b.id);
    
    return await pb.collection('tables').delete(id);
}

export async function saveContainerData(data, editId = null) {
    const payload = { ...data, user_id: pb.authStore.model.id };
    if (editId) {
        return await pb.collection('containers').update(editId, payload);
    } else {
        return await pb.collection('containers').create(payload);
    }
}

export async function deleteContainerData(id) {
    return await pb.collection('containers').delete(id);
}

export async function registerPayment(tableId, amount, date, type = 'ENTRADA', note = '') {
    const isSaida = type === 'SAIDA' || type === 'REFUND';
    const numAmount = Math.abs(parseFloat(amount) || 0);
    const finalAmount = isSaida ? -numAmount : numAmount;

    const payload = { 
        table_id: tableId, 
        amount: finalAmount, 
        payment_date: date,
        user_id: pb.authStore.model?.id || ''
    };

    if (type) payload.type = type;
    if (note) payload.note = note;

    return await pb.collection('balance').create(payload);
}

// --- MÓDULO FINANCE (CONSOLIDATOR VIA CONFIRM PROJECTS) ---

/**
 * Calcula os totais financeiros a partir dos dados do projeto Confirm (sheet_data)
 */
export function calculateConfirmProjectTotals(rowsInput) {
    let rows = [];
    if (typeof rowsInput === 'string') {
        try { rowsInput = JSON.parse(rowsInput); } catch (e) {}
    }
    if (Array.isArray(rowsInput)) {
        rows = rowsInput;
    } else if (rowsInput && Array.isArray(rowsInput.values)) {
        rows = rowsInput.values;
    }
    if (!rows || rows.length === 0) {
        return { dutyPrepaid: 0, amountDuty: 0, paid: 0, balance: 0 };
    }

    const columns = rows[0].map(c => String(c || '').toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim());
    const findCol = (targets) => {
        for (const target of targets) {
            const idx = columns.findIndex(c => c === target || c.includes(target));
            if (idx !== -1) return idx;
        }
        return -1;
    };

    const dutyIdx = findCol(['AMOUNT DUTY', 'DUTY', 'TOTAL DUTY', 'VALOR DUTY']);
    const dutyPrepaidIdx = findCol(['DUTY PREPAID', 'PREPAID']);
    const balanceIdx = findCol(['BALANCE', 'BALANCO', 'SALDO']);
    const paidIdx = columns.findIndex((c, i) => {
        return (c.includes('PAID') || c.includes('PAGO')) && !c.includes('PREPAID') && !c.includes('DUTY') && i !== dutyIdx;
    });

    const parseVal = (val) => {
        if (!val) return 0;
        return parseFloat(String(val).replace(/[^0-9.-]+/g, '')) || 0;
    };

    let totalDuty = 0;
    let totalPrepaid = 0;
    let totalPaid = 0;
    let totalBalance = 0;
    let foundValidRows = false;

    for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length === 0) continue;
        const rowString = row.slice(0, 10).map(c => String(c || '').toUpperCase()).join(' ');
        if (rowString.includes('TOTAL')) continue;
        
        const dutyVal = dutyIdx !== -1 ? parseVal(row[dutyIdx]) : 0;
        const prepaidVal = dutyPrepaidIdx !== -1 ? parseVal(row[dutyPrepaidIdx]) : 0;
        const paidVal = paidIdx !== -1 ? parseVal(row[paidIdx]) : 0;
        const balanceVal = balanceIdx !== -1 ? parseVal(row[balanceIdx]) : 0;

        if (dutyVal || prepaidVal || paidVal || balanceVal) {
            foundValidRows = true;
        }
        totalDuty += dutyVal;
        totalPrepaid += prepaidVal;
        totalPaid += paidVal;
        totalBalance += balanceVal;
    }

    // Fallback caso a tabela não tenha linhas de clientes parseadas mas possua uma linha TOTAL
    if (!foundValidRows) {
        for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            if (!row || row.length === 0) continue;
            const rowString = row.map(c => String(c || '').toUpperCase()).join(' ');
            if (rowString.includes('TOTAL')) {
                totalDuty = dutyIdx !== -1 ? parseVal(row[dutyIdx]) : 0;
                totalPrepaid = dutyPrepaidIdx !== -1 ? parseVal(row[dutyPrepaidIdx]) : 0;
                totalPaid = paidIdx !== -1 ? parseVal(row[paidIdx]) : 0;
                totalBalance = balanceIdx !== -1 ? parseVal(row[balanceIdx]) : 0;
                break;
            }
        }
    }

    return {
        dutyPrepaid: totalPrepaid,
        amountDuty: totalDuty,
        paid: totalPaid,
        balance: totalBalance
    };
}

/**
 * Carrega todos os grupos financeiros e consolida automaticamente a partir do backend ou confirm_projects
 */
export async function fetchFinanceData(forceRefresh = false) {
    const userId = pb.authStore.model?.id;

    // 1. Tentar primeiro o endpoint rápido e otimizado do backend (/api/finance/consolidated)
    try {
        const cRes = await fetch(`/api/finance/consolidated${forceRefresh ? '?refresh=1' : ''}`);
        if (cRes.ok) {
            const consolidated = await cRes.json();
            if (consolidated && Array.isArray(consolidated.sheets) && consolidated.sheets.length > 0) {
                state.finance.groups = consolidated.groups || [];
                state.finance.sheets = consolidated.sheets;
                return { groups: state.finance.groups, sheets: state.finance.sheets };
            }
        }
    } catch (cErr) {
        console.warn("[FINANCE] Falha ao consultar /api/finance/consolidated, usando fallback:", cErr);
    }

    // 2. Fallback direto ao PocketBase e ao Estado Local
    let pbGroups = [];
    try {
        if (userId) {
            pbGroups = await pb.collection('groups').getFullList({ filter: `user_id = "${userId}"`, sort: 'order' });
        }
        if (!pbGroups || pbGroups.length === 0) {
            pbGroups = await pb.collection('groups').getFullList({ sort: 'order' });
        }
    } catch (e) {
        console.warn("[FINANCE] Falha ao carregar grupos do PocketBase:", e);
    }

    let serverConfig = { groups: [], groupMapping: {}, hiddenProjects: [] };
    try {
        const sRes = await fetch('/api/finance/state');
        if (sRes.ok) {
            serverConfig = await sRes.json();
        }
    } catch (sErr) {}

    let groups = [];
    if (pbGroups && pbGroups.length > 0) {
        groups = pbGroups;
    } else if (serverConfig.groups && serverConfig.groups.length > 0) {
        groups = serverConfig.groups;
    }

    let confirmProjects = [];
    try {
        confirmProjects = await pb.collection('confirm_projects').getFullList({
            batch: 15,
            sort: '-created'
        });
    } catch (e) {
        console.warn("[FINANCE] Falha no fallback confirm_projects:", e);
    }

    const hiddenProjects = serverConfig.hiddenProjects || [];
    const groupMapping = serverConfig.groupMapping || {};

    const sheets = confirmProjects
        .filter(p => !hiddenProjects.includes(p.id))
        .map(p => {
            const totals = calculateConfirmProjectTotals(p.sheet_data);
            const groupId = p.groupId || p.group_id || groupMapping[p.id] || (p.sheetId && groupMapping[p.sheetId]) || null;
            return {
                id: p.id,
                title: p.name || "Projeto Sem Nome",
                sourceUrl: p.sheetId ? `https://docs.google.com/spreadsheets/d/${p.sheetId}/edit` : "#",
                sheetId: p.sheetId,
                folderId: p.folderId,
                groupId: groupId,
                dutyPrepaid: totals.dutyPrepaid,
                amountDuty: totals.amountDuty,
                paid: totals.paid,
                balance: totals.balance,
                lastUpdated: p.updated || p.created || new Date().toISOString(),
                isConfirmProject: true
            };
        });

    state.finance.groups = groups;
    state.finance.sheets = sheets;
    return { groups, sheets };
}

export async function createFinanceGroup(name) {
    const maxOrder = state.finance.groups.length > 0 ? Math.max(...state.finance.groups.map(g => g.order || 0)) : 0;
    let newGroup = null;
    try {
        newGroup = await pb.collection('groups').create({ 
            name, 
            order: maxOrder + 100, 
            user_id: pb.authStore.model?.id || '' 
        });
    } catch (e) {
        console.warn("[FINANCE] Falha ao gravar grupo no PocketBase, criando localmente:", e);
        newGroup = {
            id: 'grp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
            name: name,
            order: maxOrder + 100
        };
    }

    state.finance.groups.push(newGroup);
    // Sincronizar com o backend
    try {
        await fetch('/api/finance/groups', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ groups: state.finance.groups })
        });
    } catch (e) {}

    return newGroup;
}

export async function updateFinanceGroupOrder(groupId, direction) {
    const groups = state.finance.groups;
    const index = groups.findIndex(g => g.id === groupId);
    if (index === -1) return;

    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= groups.length) return;

    const groupA = groups[index];
    const groupB = groups[targetIndex];

    const orderA = groupA.order || 0;
    const orderB = groupB.order || 0;

    groupA.order = orderB;
    groupB.order = orderA;

    groups[index] = groupB;
    groups[targetIndex] = groupA;

    try {
        await Promise.all([
            pb.collection('groups').update(groupA.id, { order: orderB }),
            pb.collection('groups').update(groupB.id, { order: orderA })
        ]);
    } catch (e) {
        console.warn("[FINANCE] Falha ao atualizar ordem de grupos no PB:", e);
    }

    try {
        await fetch('/api/finance/groups', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ groups: state.finance.groups })
        });
    } catch (e) {}
}

export async function deleteFinanceGroup(groupId) {
    const affected = state.finance.sheets.filter(s => s.groupId === groupId);
    
    for (const sheet of affected) {
        sheet.groupId = null;
        try {
            await pb.collection('confirm_projects').update(sheet.id, { group_id: null, groupId: null });
        } catch (e) {}
        try {
            await fetch('/api/finance/group-mapping', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ projectId: sheet.id, sheetId: sheet.sheetId, groupId: null })
            });
        } catch (e) {}
    }

    state.finance.groups = state.finance.groups.filter(g => g.id !== groupId);

    try {
        await pb.collection('groups').delete(groupId);
    } catch (e) {
        console.warn("[FINANCE] Falha ao apagar grupo no PB:", e);
    }

    try {
        await fetch('/api/finance/groups', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ groups: state.finance.groups })
        });
    } catch (e) {}

    return { success: true };
}

export async function saveFinanceSheet(data, id = null) {
    if (!id) return null;
    const item = state.finance.sheets.find(s => s.id === id);
    const sheetId = item ? item.sheetId : null;

    const targetGroupId = data.groupId || null;

    // 1. Sincronizar com o backend do servidor (persistência permanente)
    try {
        await fetch('/api/finance/group-mapping', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ projectId: id, sheetId: sheetId, groupId: targetGroupId })
        });
    } catch (sErr) {
        console.warn("[FINANCE] Falha ao salvar mapeamento no backend:", sErr);
    }

    // 2. Tentar atualizar no PocketBase
    try {
        await pb.collection('confirm_projects').update(id, { group_id: targetGroupId, groupId: targetGroupId });
    } catch (e) {
        // Fallback se PocketBase não aceitar ambos os campos
        try {
            await pb.collection('confirm_projects').update(id, { group_id: targetGroupId });
        } catch (e2) {
            try {
                await pb.collection('confirm_projects').update(id, { groupId: targetGroupId });
            } catch (e3) {
                console.warn("[FINANCE] PocketBase não possui coluna de grupo no confirm_projects. Persistido no servidor e local.");
            }
        }
    }

    if (item) item.groupId = targetGroupId;
    return item;
}

export async function saveBulkFinanceSheets(sheetIds, targetGroupId = null) {
    if (!Array.isArray(sheetIds) || sheetIds.length === 0) return [];
    
    const backendMappings = [];
    const updatedItems = [];

    for (const id of sheetIds) {
        const item = state.finance.sheets.find(s => s.id === id);
        const sheetId = item ? item.sheetId : null;

        backendMappings.push({
            projectId: id,
            sheetId: sheetId,
            groupId: targetGroupId
        });

        if (item) {
            item.groupId = targetGroupId;
            updatedItems.push(item);
        }

        // Tentar atualizar no PocketBase em background
        pb.collection('confirm_projects').update(id, { group_id: targetGroupId, groupId: targetGroupId })
            .catch(() => {
                pb.collection('confirm_projects').update(id, { group_id: targetGroupId })
                    .catch(() => {
                        pb.collection('confirm_projects').update(id, { groupId: targetGroupId }).catch(() => {});
                    });
            });
    }

    // Sincronizar com o backend em um único request
    try {
        await fetch('/api/finance/group-mapping', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mappings: backendMappings })
        });
    } catch (sErr) {
        console.warn("[FINANCE] Falha ao salvar lote no backend:", sErr);
    }

    return updatedItems;
}

export async function deleteFinanceSheet(id) {
    const item = state.finance.sheets.find(s => s.id === id);
    
    // Obter lista atual de hidden projects do servidor primeiro
    let hiddenProjects = [];
    try {
        const sRes = await fetch('/api/finance/state');
        if (sRes.ok) {
            const serverConfig = await sRes.json();
            hiddenProjects = serverConfig.hiddenProjects || [];
        }
    } catch (e) {}

    if (!hiddenProjects.includes(id)) {
        hiddenProjects.push(id);
    }

    try {
        await fetch('/api/finance/hidden-projects', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ hiddenProjects })
        });
    } catch (e) {
        console.warn("[FINANCE] Falha ao ocultar folha no backend:", e);
    }

    state.finance.sheets = state.finance.sheets.filter(s => s.id !== id);
    return { success: true, hidden: true };
}

/**
 * Motor de Extração Legado (Mantido como utilitário de reserva)
 */
export async function processFinanceUrl(url) {
    try {
        const normalize = (str) => String(str || '').trim().toLowerCase();
        let rawData;

        if (url.includes('google.com')) {
            rawData = await fetchGoogleSheet(url);
        } else {
            rawData = await fetchExcelSheet(url);
        }

        const { rows, title } = rawData;
        const data = extractDataFromRows(rows, url, normalize);
        data.title = title || "Folha Sem Nome";
        
        return data;
    } catch (err) {
        console.error("Erro na extração:", err);
        throw err;
    }
}

function cleanTitle(title) {
    if (!title) return "Documento Sem Nome";
    return title.trim()
        .replace(/ - Google (Sheets|Folhas|Drive)/gi, '')
        .replace(/ - Excel/gi, '')
        .replace(/ - OneDrive/gi, '')
        .replace(/\.xlsx$/i, '')
        .replace(/\.xls$/i, '')
        .replace(/\.csv$/i, '')
        .trim();
}

async function fetchGoogleSheet(url) {
    let fetchUrl = url;
    let title = "Google Sheet";

    // Tentar extrair título do HTML primeiro
    if (url.includes('/pubhtml') || url.includes('/pub?')) {
        try {
            const htmlUrl = url.replace(/\/pub\?.*$/, '/pubhtml').replace(/\/pub$/, '/pubhtml');
            const htmlRes = await fetch(htmlUrl);
            if (htmlRes.ok) {
                const htmlText = await htmlRes.text();
                const titleMatch = htmlText.match(/<title>(.*?)<\/title>/i);
                if (titleMatch) {
                    title = titleMatch[1];
                }
            }
        } catch (e) { console.warn("Erro ao obter título do GS", e); }
    }

    if (url.includes('docs.google.com/spreadsheets')) {
        if (url.includes('/pubhtml')) {
            fetchUrl = url.replace('/pubhtml', '/pub?output=csv');
        } else if (url.includes('/edit')) {
            fetchUrl = url.replace(/\/edit.*$/, '/export?format=csv');
        }
    }

    const response = await fetch(`${fetchUrl}${fetchUrl.includes('?') ? '&' : '?'}t=${Date.now()}`);
    if (!response.ok) throw new Error("Falha ao aceder ao Google Sheet.");

    const text = await response.text();
    // @ts-ignore - XLSX carregado via CDN
    const workbook = XLSX.read(text, { type: 'string' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    return {
        rows: XLSX.utils.sheet_to_json(sheet, { header: 1 }),
        title: cleanTitle(title)
    };
}

async function fetchExcelSheet(url) {
    let fetchUrl = url;
    let title = "Ficheiro Excel";

    if (url.includes('sharepoint.com') || url.includes('1drv.ms')) {
        if (url.includes('?dru=0')) fetchUrl = url.replace('?dru=0', '?download=1');
    }

    // Tentar extrair do URL
    const urlMatches = url.match(/\/([^/?#]+\.xlsx)/i);
    if (urlMatches) {
        title = decodeURIComponent(urlMatches[1]);
    }

    const response = await fetch(`${fetchUrl}${fetchUrl.includes('?') ? '&' : '?'}t=${Date.now()}`);
    if (!response.ok) throw new Error("Falha ao aceder ao ficheiro Excel.");

    // Tentar extrair de cabeçalhos
    const disposition = response.headers.get('Content-Disposition');
    if (disposition) {
        const filenameMatch = disposition.match(/filename="?([^"]+)"?/);
        if (filenameMatch) title = decodeURIComponent(filenameMatch[1]);
    }

    const arrayBuffer = await response.arrayBuffer();
    // @ts-ignore
    const workbook = XLSX.read(arrayBuffer, { type: 'array' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    return {
        rows: XLSX.utils.sheet_to_json(sheet, { header: 1 }),
        title: cleanTitle(title)
    };
}

function extractDataFromRows(rows, sourceUrl, normalize) {
    let headerRowIndex = -1;
    const targetHeaders = ['duty', 'paid', 'status', 'balance', 'amount'];

    // Detectar cabeçalho
    for (let i = 0; i < Math.min(rows.length, 25); i++) {
        const rowStr = rows[i].map(normalize).join(' ');
        const score = targetHeaders.reduce((acc, key) => rowStr.includes(key) ? acc + 1 : acc, 0);
        if (score >= 2) {
            headerRowIndex = i;
            break;
        }
    }

    if (headerRowIndex === -1) throw new Error("Não foi possível detectar a linha de cabeçalho.");

    const headers = rows[headerRowIndex].map(normalize);
    const colMap = {
        dutyPrepaid: headers.findIndex(h => h.includes('duty') && h.includes('prepaid')),
        amountDuty: headers.findIndex(h => (h.includes('amount') && h.includes('duty')) || h === 'duty' || h === 'total duty'),
        paid: headers.findIndex(h => h === 'paid' || h === 'amount paid' || h === 'total paid'),
        balance: headers.findIndex(h => h.includes('balance'))
    };

    // Procurar linha de Totais
    let totalRow = null;
    for (let i = headerRowIndex + 1; i < rows.length; i++) {
        if (rows[i].map(normalize).join(' ').includes('total')) {
            totalRow = rows[i];
            break;
        }
    }

    if (!totalRow) {
        // Fallback para última linha com números
        for (let i = rows.length - 1; i > headerRowIndex; i--) {
            if (rows[i].some(cell => !isNaN(parseFloat(cell)))) {
                totalRow = rows[i];
                break;
            }
        }
    }

    if (!totalRow) throw new Error("Não foi possível encontrar a linha de totais.");

    const parseVal = (val) => {
        if (!val) return 0;
        return parseFloat(String(val).replace(/[^0-9.-]+/g, '')) || 0;
    };

    return {
        sourceUrl,
        dutyPrepaid: colMap.dutyPrepaid !== -1 ? parseVal(totalRow[colMap.dutyPrepaid]) : 0,
        amountDuty: colMap.amountDuty !== -1 ? parseVal(totalRow[colMap.amountDuty]) : 0,
        paid: colMap.paid !== -1 ? parseVal(totalRow[colMap.paid]) : 0,
        balance: colMap.balance !== -1 ? parseVal(totalRow[colMap.balance]) : 0,
        lastUpdated: new Date().toISOString()
    };
}
// --- MÓDULO TEAM (RELATÓRIOS DE EQUIPES) ---

/**
 * Procura todos os relatórios de equipe
 */
export async function fetchTeamDashboardData() {
    const user = pb.authStore.model;
    if (!user) return [];
    const userId = user.id;
    const isAdmin = user.role === 'ADMIN';

    let tables = [];
    try {
        const filter = isAdmin ? '' : `user_id = "${userId}" || user_id = ""`;
        tables = await pb.collection('team_tables').getFullList(filter ? { filter, sort: '-created' } : { sort: '-created' });
    } catch (e) {
        tables = await pb.collection('team_tables').getFullList({ sort: '-created' });
    }

    if (tables.length === 0 && !isAdmin) {
        try {
            tables = await pb.collection('team_tables').getFullList({ sort: '-created' });
        } catch (e) {}
    }

    state.team.tables = tables;
    return tables;
}

/**
 * Carrega dados de um relatório de equipe específico
 */
export async function fetchTeamTableData(tableId) {
    state.team.currentTableId = tableId;
    
    const [groups, records] = await Promise.all([
        pb.collection('team_groups').getFullList({ 
            filter: `table_id = "${tableId}"`, 
            sort: 'created' 
        }),
        pb.collection('team_records').getFullList({ 
            filter: `table_id = "${tableId}"`, 
            sort: 'created' 
        })
    ]);
    console.log("[TEAM] Groups found:", groups.length, "Records found:", records.length);

    state.team.groups = groups;
    state.team.records = records;
    return { groups, records };
}

export async function createTeamTable(name) {
    const record = await pb.collection('team_tables').create({ 
        name, 
        user_id: pb.authStore.model.id 
    });
    state.team.tables.push(record);
    return record;
}

export async function updateTeamTable(id, name) {
    return await pb.collection('team_tables').update(id, { name });
}

export async function deleteTeamTable(id) {
    // Eliminar dependências
    const groups = await pb.collection('team_groups').getFullList({ filter: `table_id = "${id}"` });
    for (const g of groups) await pb.collection('team_groups').delete(g.id);
    
    const records = await pb.collection('team_records').getFullList({ filter: `table_id = "${id}"` });
    for (const r of records) await pb.collection('team_records').delete(r.id);
    
    return await pb.collection('team_tables').delete(id);
}

export async function createTeamGroup(name, tableId) {
    return await pb.collection('team_groups').create({
        name,
        table_id: tableId,
        user_id: pb.authStore.model.id
    });
}

export async function deleteTeamGroup(id) {
    // Desvincular registos antes de eliminar o grupo
    const affected = state.team.records.filter(r => r.group_id === id);
    for (const rec of affected) {
        await pb.collection('team_records').update(rec.id, { group_id: null });
    }
    return await pb.collection('team_groups').delete(id);
}

export async function saveTeamRecord(data, editId = null) {
    const payload = { ...data, user_id: pb.authStore.model?.id };
    try {
        if (editId) {
            return await pb.collection('team_records').update(editId, payload);
        } else {
            return await pb.collection('team_records').create(payload);
        }
    } catch (err) {
        if (err.data?.data) {
            const invalidFields = Object.keys(err.data.data);
            const safePayload = { ...payload };
            invalidFields.forEach(f => delete safePayload[f]);
            if (editId) {
                return await pb.collection('team_records').update(editId, safePayload);
            } else {
                return await pb.collection('team_records').create(safePayload);
            }
        }
        throw err;
    }
}

export async function deleteTeamRecord(id) {
    return await pb.collection('team_records').delete(id);
}

// --- MÓDULO TERM (RELATÓRIOS DE CONTENTOR) ---

/**
 * Procura todos os relatórios TERM
 */
export async function fetchTermDashboardData() {
    try {
        const user = pb.authStore.model;
        if (!user) return [];
        const userId = user.id;
        const isAdmin = user.role === 'ADMIN';

        let tables = [];
        try {
            const filter = isAdmin ? '' : `user_id = "${userId}" || user_id = ""`;
            tables = await pb.collection('term_v2_tables').getFullList(filter ? { filter, sort: '-created' } : { sort: '-created' });
        } catch (e) {
            tables = await pb.collection('term_v2_tables').getFullList({ sort: '-created' });
        }

        if (tables.length === 0 && !isAdmin) {
            try {
                tables = await pb.collection('term_v2_tables').getFullList({ sort: '-created' });
            } catch (e) {}
        }

        state.term.tables = tables;
        return tables;
    } catch (err) {
        if (err.status === 404) {
            state.term.tables = [];
            return [];
        }
        throw err;
    }
}

/**
 * Carrega dados de um relatório TERM específico
 */
export async function fetchTermTableData(tableId) {
    try {
        state.term.currentTableId = tableId;
        
        const records = await pb.collection('term_v2_records').getFullList({ 
            filter: `table_id = "${tableId}"`, 
            sort: 'created' 
        });

        state.term.records = records;
        return { records };
    } catch (err) {
        if (err.status === 404) {
            state.term.records = [];
            return { records: [] };
        }
        throw err;
    }
}

export async function createTermTable(name) {
    const record = await pb.collection('term_v2_tables').create({ 
        name, 
        user_id: pb.authStore.model.id 
    });
    state.term.tables.push(record);
    return record;
}

export async function deleteTermTable(id) {
    const records = await pb.collection('term_v2_records').getFullList({ filter: `table_id = "${id}"` });
    for (const r of records) await pb.collection('term_v2_records').delete(r.id);
    
    return await pb.collection('term_v2_tables').delete(id);
}

export async function saveTermRecord(data, editId = null) {
    const payload = { ...data, user_id: pb.authStore.model.id };
    if (editId) {
        return await pb.collection('term_v2_records').update(editId, payload);
    } else {
        return await pb.collection('term_v2_records').create(payload);
    }
}

export async function deleteTermRecord(id) {
    return await pb.collection('term_v2_records').delete(id);
}

// --- MÓDULO DEFINIÇÕES (USERS) ---

export async function getSettingsUsers() {
    if (pb.authStore.model?.role !== 'ADMIN') throw new Error("Acesso negado.");
    return await pb.collection('users').getFullList({
        sort: '-created',
    });
}

export async function createSettingsUser(data) {
    if (pb.authStore.model?.role !== 'ADMIN') throw new Error("Acesso negado.");
    data.passwordConfirm = data.password;
    data.emailVisibility = true;
    return await pb.collection('users').create(data);
}

export async function updateSettingsUser(id, data) {
    if (pb.authStore.model?.role !== 'ADMIN') throw new Error("Acesso negado.");
    if (data.password) {
        data.passwordConfirm = data.password;
    }
    return await pb.collection('users').update(id, data);
}

export async function deleteSettingsUser(id) {
    if (pb.authStore.model?.role !== 'ADMIN') throw new Error("Acesso negado.");
    return await pb.collection('users').delete(id);
}

// --- MÓDULO DE CÂMBIO API ---

export async function listCambios() {
    try {
        const records = await pb.collection('cambio').getFullList({
            sort: 'moeda',
        });
        return records;
    } catch (err) {
        console.error("[CAMBIO API] Falha ao aceder ao PocketBase:", err);
        return [];
    }
}

// --- MÓDULO DE COTAÇÕES (QUOTE) API ---

export async function listQuotes() {
    try {
        // Tentar obter do PocketBase
        const records = await pb.collection('quotes').getFullList({
            sort: '-created',
            expand: 'client_ref',
            requestKey: null
        });
        
        // Normalizar
        const normalized = records.map(r => ({
            id: r.id,
            collectionId: r.collectionId || 'quotes',
            collectionName: r.collectionName || 'quotes',
            client_ref: r.client_ref,
            client_data: r.expand?.client_ref || null,
            client_name: r.client_name,
            cargo_description: r.cargo_description,
            type: r.type,
            status: r.status,
            quote_number: r.quote_number,
            date: r.date,
            total_amount: r.total_amount,
            anexo: r.anexo || r.attachment || r.documento || null,
            attachment: r.anexo || r.attachment || r.documento || null,
            payload: typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload,
            created: r.created
        }));
        
        state.quotes = normalized;
        state.quotesSource = 'pocketbase';
        return normalized;
    } catch (err) {
        console.warn("[QUOTE API] Falha ao aceder ao PocketBase, usando localStorage:", err);
        // Fallback para localStorage
        const localData = localStorage.getItem('quotes');
        const parsed = localData ? JSON.parse(localData) : [];
        state.quotes = parsed;
        state.quotesSource = 'local';
        return parsed;
    }
}

export async function saveQuote(quoteData) {
    // Garantir ID e número de cotação se novos
    const isNew = !quoteData.id;
    const now = new Date();
    
    if (isNew) {
        quoteData.id = 'local_' + Math.random().toString(36).substr(2, 9);
        quoteData.created = now.toISOString();
    }
    
    let number = quoteData.quote_number;
    if (!number) {
        const dd = String(now.getDate()).padStart(2, '0');
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const yy = String(now.getFullYear()).slice(-2);
        const prefix = `${dd}`;
        const suffix = `/${mm}/${yy}`;
        
        let highestCode = 64; 
        
        if (state.quotes && state.quotes.length > 0) {
            state.quotes.forEach(q => {
                const qn = q.quote_number || '';
                if (qn.startsWith(prefix) && qn.endsWith(suffix)) {
                    const letterStr = qn.substring(prefix.length, qn.length - suffix.length);
                    if (letterStr.length === 1) {
                        const code = letterStr.charCodeAt(0);
                        if (code > highestCode && code <= 90) { 
                            highestCode = code;
                        }
                    }
                }
            });
        }
        
        let nextLetter = String.fromCharCode(highestCode + 1);
        if (highestCode === 64) nextLetter = 'A';
        else if (highestCode >= 90) nextLetter = 'Z';
        
        number = `${prefix}${nextLetter}${suffix}`;
    }
    
    // Preparar objeto
    const normalizedQuote = {
        id: quoteData.id,
        client_name: quoteData.client_name || '',
        cargo_description: quoteData.cargo_description || '',
        type: quoteData.type || 'TRANSPORTE',
        status: quoteData.status || 'RASCUNHO',
        quote_number: number,
        date: quoteData.date || now.toISOString().split('T')[0],
        total_amount: Number(quoteData.total_amount) || 0,
        issuer: quoteData.issuer || '',
        payload: quoteData.payload || {},
        created: quoteData.created
    };

    try {
        // Tentar gravar no PocketBase usando FormData para suportar upload de ficheiros
        let savedRecord;
        const formData = new FormData();
        
        formData.append('client_name', normalizedQuote.client_name);
        formData.append('cargo_description', normalizedQuote.cargo_description);
        formData.append('type', normalizedQuote.type);
        formData.append('status', normalizedQuote.status);
        formData.append('quote_number', normalizedQuote.quote_number);
        formData.append('date', normalizedQuote.date);
        formData.append('total_amount', normalizedQuote.total_amount);
        formData.append('payload', JSON.stringify(normalizedQuote.payload));

        if (quoteData.pendingAttachment) {
            // Pode ser 'anexo', 'documento', ou 'attachment' dependendo do seu PocketBase
            formData.append('anexo', quoteData.pendingAttachment);
        }

        if (isNew || normalizedQuote.id.startsWith('local_')) {
            savedRecord = await pb.collection('quotes').create(formData);
        } else {
            savedRecord = await pb.collection('quotes').update(normalizedQuote.id, formData);
        }
        
        normalizedQuote.id = savedRecord.id;
        normalizedQuote.created = savedRecord.created;
        normalizedQuote.collectionId = savedRecord.collectionId || 'quotes';
        normalizedQuote.collectionName = savedRecord.collectionName || 'quotes';
        
        // Se a gravação devolver o nome do ficheiro (ex: savedRecord.anexo), 
        // guardamos na normalizedQuote para poder ser usado pelo loadSavedQuote
        if (savedRecord.anexo || savedRecord.attachment || savedRecord.documento) {
            const fName = savedRecord.anexo || savedRecord.attachment || savedRecord.documento;
            normalizedQuote.anexo = fName;
            normalizedQuote.attachment = fName;
        }
        
        updateLocalQuotesCache(normalizedQuote);
        return savedRecord; // Return the actual DB record so ui.js can extract .anexo
    } catch (err) {
        console.warn("[QUOTE API] Falha ao gravar no PocketBase:", err);
        // Se for um erro de validação (ex: campo não existe), devemos avisar o utilizador
        if (err.status >= 400 && err.status < 500) {
            throw err;
        }
        console.warn("Gravando localmente como fallback...");
        updateLocalQuotesCache(normalizedQuote);
        return normalizedQuote;
    }
}

function updateLocalQuotesCache(quote) {
    const localData = localStorage.getItem('quotes');
    let list = localData ? JSON.parse(localData) : [];
    
    const idx = list.findIndex(q => q.id === quote.id);
    if (idx !== -1) {
        list[idx] = quote;
    } else {
        list.unshift(quote);
    }
    localStorage.setItem('quotes', JSON.stringify(list));
}

export async function getAllClients() {
    try {
        const records = await pb.collection('quotes_clients').getFullList({
            sort: '-created',
        });
        
        // Filter out duplicates by name or nuit
        const uniqueClients = [];
        const seen = new Set();
        
        for (const record of records) {
            const key = (record.name || '').trim().toLowerCase() + '|' + (record.nuit || '').trim();
            if (key !== '|' && !seen.has(key)) {
                seen.add(key);
                uniqueClients.push(record);
            }
        }
        
        return uniqueClients;
    } catch (err) {
        console.error("[QUOTE CLIENT API] Erro ao obter lista de clientes:", err);
        return [];
    }
}

export async function getQuoteClient(quoteId) {
    try {
        const quote = await pb.collection('quotes').getOne(quoteId, { expand: 'client_ref' });
        return quote.expand?.client_ref || null;
    } catch (err) {
        console.warn("[QUOTE CLIENT API] Não foi possível obter o cliente ou a cotação não existe:", err);
        return null;
    }
}

export async function saveQuoteClient(quoteId, clientData) {
    try {
        const quote = await pb.collection('quotes').getOne(quoteId);
        
        let clientRecord;
        if (quote.client_ref) {
            // Update existing client record
            clientRecord = await pb.collection('quotes_clients').update(quote.client_ref, clientData);
        } else {
            // Create new client record
            clientRecord = await pb.collection('quotes_clients').create(clientData);
            // Link it to the quote
            await pb.collection('quotes').update(quoteId, { client_ref: clientRecord.id, client_name: clientData.name || quote.client_name });
        }
        
        _confirmClientProfilesCache = null;
        return clientRecord;
    } catch (err) {
        console.error("[QUOTE CLIENT API] Erro ao gravar cliente da cotação:", err);
        throw err;
    }
}

// --- BASE DE DADOS DE CLIENTES (NUIT & LOCAL DE DESCARGA NO POCKETBASE) ---
let _confirmClientProfilesCache = null;
let _confirmClientProfilesCacheTime = 0;

function normalizeClientMatchName(str) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function normalizePhoneTail(str) {
    const digits = String(str || '').replace(/\D/g, '');
    return digits.length >= 9 ? digits.slice(-9) : digits;
}

async function fetchConfirmClientProfiles(force = false) {
    const now = Date.now();
    if (!force && _confirmClientProfilesCache && (now - _confirmClientProfilesCacheTime) < 60000) {
        return _confirmClientProfilesCache;
    }
    try {
        const records = await pb.collection('quotes_clients').getFullList({ sort: '-updated' });
        _confirmClientProfilesCache = records || [];
        _confirmClientProfilesCacheTime = now;
        return _confirmClientProfilesCache;
    } catch (err) {
        console.warn('[CLIENT-DB] Aviso ao carregar perfis de clientes do PocketBase:', err.message);
        return _confirmClientProfilesCache || [];
    }
}

export async function getConfirmClientProfile({ idCode = '', name = '', phone = '' } = {}) {
    const normName = normalizeClientMatchName(name);
    const normId = normalizeClientMatchName(idCode);
    const phoneTail = normalizePhoneTail(phone);
    if (!normName && !normId && !phoneTail) return null;

    const list = await fetchConfirmClientProfiles(false);
    if (!list.length) return null;

    // 1. Correspondência exata por Nome
    if (normName) {
        const byName = list.find(r => normalizeClientMatchName(r.name) === normName);
        if (byName) return byName;
    }

    // 2. Correspondência exata por ID Code (caso tenha sido gravado como nome ou id_code)
    if (normId) {
        const byId = list.find(r =>
            normalizeClientMatchName(r.id_code) === normId ||
            normalizeClientMatchName(r.name) === normId
        );
        if (byId) return byId;
    }

    // 3. Correspondência por Telefone (últimos 9 dígitos)
    if (phoneTail && phoneTail.length >= 9) {
        const byPhone = list.find(r => {
            const rPhone = normalizePhoneTail(r.phone);
            return rPhone && rPhone === phoneTail;
        });
        if (byPhone) return byPhone;
    }

    return null;
}

export async function saveConfirmClientProfile({ idCode = '', name = '', nuit = '', address = '', phone = '' } = {}) {
    const cleanNuit = String(nuit || '').trim();
    const cleanAddress = String(address || '').trim();
    const cleanName = String(name || idCode || '').trim();
    const cleanPhone = String(phone || '').trim();
    if (!cleanName || (!cleanNuit && !cleanAddress)) return null;

    try {
        const existing = await getConfirmClientProfile({ idCode, name: cleanName, phone: cleanPhone });
        let saved = null;

        if (existing && existing.id) {
            const updatePayload = {
                name: existing.name || cleanName,
                nuit: cleanNuit || existing.nuit || '',
                address: cleanAddress || existing.address || '',
                phone: cleanPhone || existing.phone || ''
            };
            // Evitar escrita desnecessária se nada mudou
            if (
                String(existing.nuit || '').trim() === updatePayload.nuit &&
                String(existing.address || '').trim() === updatePayload.address &&
                String(existing.phone || '').trim() === updatePayload.phone
            ) {
                return existing;
            }
            saved = await pb.collection('quotes_clients').update(existing.id, updatePayload);
        } else {
            saved = await pb.collection('quotes_clients').create({
                name: cleanName,
                nuit: cleanNuit,
                address: cleanAddress,
                phone: cleanPhone,
                email: ''
            });
        }

        // Atualizar cache em memória imediatamente
        _confirmClientProfilesCache = null;
        return saved;
    } catch (err) {
        console.warn('[CLIENT-DB] Aviso ao guardar NUIT/Morada no PocketBase:', err.message);
        return null;
    }
}

// --- SISTEMA DE SENHAS / FILA DE ATENDIMENTO EM TEMPO REAL (CONFIRM) ---
let queueUnsubscribe = null;

export function getTodayQueueDateKey() {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

export async function listQueueTickets(dateKey = getTodayQueueDateKey()) {
    const sheetKey = `QUEUE_${dateKey}`;
    try {
        const events = await pb.collection('confirm_events').getFullList({
            filter: `sheet_id = "${sheetKey}"`,
            sort: 'created'
        });

        const map = new Map();
        (events || []).forEach(ev => {
            const p = ev.payload || {};
            if (ev.type === 'QUEUE_TICKET_CREATE') {
                const ticketId = p.ticketId || ev.id;
                map.set(ticketId, {
                    ...p,
                    ticketId,
                    _recordId: ev.id,
                    createdAt: p.createdAt || ev.created
                });
            } else if (ev.type === 'QUEUE_TICKET_UPDATE') {
                const ticketId = p.ticketId;
                if (ticketId && map.has(ticketId)) {
                    const prev = map.get(ticketId);
                    map.set(ticketId, {
                        ...prev,
                        ...p,
                        ticketId,
                        _recordId: prev._recordId
                    });
                }
            }
        });

        return Array.from(map.values());
    } catch (err) {
        console.error('[QUEUE-API] Erro ao listar senhas do dia:', err);
        return [];
    }
}

export async function createQueueTicket(ticketInput) {
    const dateKey = getTodayQueueDateKey();
    const sheetKey = `QUEUE_${dateKey}`;
    const existing = await listQueueTickets(dateKey);

    // Anti-duplicação: impedir 2 senhas ativas para o mesmo cliente no mesmo projeto
    const norm = (s) => String(s || '').trim().toUpperCase();
    const dup = existing.find(t =>
        (t.status === 'WAITING' || t.status === 'CALLING') &&
        norm(t.projectName) === norm(ticketInput.projectName) &&
        (
            (ticketInput.clientCode && norm(t.clientCode) === norm(ticketInput.clientCode)) ||
            (ticketInput.clientName && norm(t.clientName) === norm(ticketInput.clientName))
        )
    );
    if (dup) {
        const err = new Error(`Este cliente já possui a senha ativa ${dup.ticketCode} (${dup.status === 'CALLING' ? 'Em Atendimento' : 'Aguardando'}).`);
        err.code = 'DUPLICATE_TICKET';
        err.existingTicket = dup;
        throw err;
    }

    const prefixMap = {
        URGENTE: 'U',
        PRIORITARIO: 'P',
        LEVANTAMENTO: 'L',
        NORMAL: 'N'
    };
    const priority = prefixMap[ticketInput.priority] ? ticketInput.priority : 'NORMAL';
    const user = pb.authStore.model;
    const userRole = (user?.role || 'USER').toUpperCase();
    if (priority === 'URGENTE' && userRole !== 'ADMIN') {
        throw new Error('Apenas administradores podem emitir senhas Urgente / VIP.');
    }
    const prefix = prefixMap[priority];

    // Calcular próxima sequência diária para este prefixo
    const samePrefixCount = existing.filter(t => t.prefix === prefix).length;
    const seq = samePrefixCount + 1;
    const ticketCode = `${prefix}-${String(seq).padStart(3, '0')}`;
    const ticketId = `${dateKey}_${ticketCode}_${Date.now().toString(36)}`;

    const nowIso = new Date().toISOString();
    const projectsArr = Array.isArray(ticketInput.projects) && ticketInput.projects.length > 0
        ? ticketInput.projects
        : [{
            projectId: ticketInput.projectId || '',
            projectName: String(ticketInput.projectName || '').trim(),
            sheetId: ticketInput.sheetId || '',
            folderId: ticketInput.folderId || '',
            clientNo: String(ticketInput.clientNo || '').trim(),
            clientCode: String(ticketInput.clientCode || '').trim(),
            clientStatus: String(ticketInput.clientStatus || '').trim()
        }];

    const payload = {
        ticketId,
        ticketCode,
        prefix,
        sequence: seq,
        dateKey,
        priority,
        priorityReason: String(ticketInput.priorityReason || '').trim(),
        projectId: projectsArr[0].projectId || ticketInput.projectId || '',
        projectName: projectsArr.map(p => p.projectName).filter(Boolean).join(', ') || String(ticketInput.projectName || '').trim(),
        sheetId: projectsArr[0].sheetId || ticketInput.sheetId || '',
        folderId: projectsArr[0].folderId || ticketInput.folderId || '',
        projects: projectsArr,
        clientNo: String(ticketInput.clientNo || projectsArr[0].clientNo || '').trim(),
        clientCode: String(ticketInput.clientCode || projectsArr[0].clientCode || '').trim(),
        clientName: String(ticketInput.clientName || '').trim(),
        clientPhone: String(ticketInput.clientPhone || '').trim(),
        clientStatus: String(ticketInput.clientStatus || projectsArr[0].clientStatus || '').trim(),
        notes: String(ticketInput.notes || '').trim(),
        status: 'WAITING',
        deskName: '',
        createdAt: nowIso,
        createdBy: user?.name || user?.email || 'Receção',
        createdById: user?.id || '',
        attendantId: '',
        attendantName: '',
        calledAt: '',
        finishedAt: ''
    };

    const rec = await pb.collection('confirm_events').create({
        sheet_id: sheetKey,
        row_index: seq,
        type: 'QUEUE_TICKET_CREATE',
        payload,
        user: user?.id || null
    });

    return {
        ...payload,
        _recordId: rec.id
    };
}

export async function updateQueueTicket(ticket, patch = {}) {
    if (!ticket || !ticket.ticketId) return null;
    const dateKey = ticket.dateKey || getTodayQueueDateKey();
    const sheetKey = `QUEUE_${dateKey}`;
    const user = pb.authStore.model;

    const updatedPayload = {
        ...ticket,
        ...patch,
        updatedAt: new Date().toISOString()
    };
    delete updatedPayload._recordId;

    // Tentar atualizar diretamente o registo original; se regra de update estiver fechada no PB, registar evento de atualização
    if (ticket._recordId) {
        try {
            await pb.collection('confirm_events').update(ticket._recordId, {
                payload: updatedPayload
            });
            return { ...updatedPayload, _recordId: ticket._recordId };
        } catch (_) {
            // Fallback append-only seguro
        }
    }

    await pb.collection('confirm_events').create({
        sheet_id: sheetKey,
        row_index: ticket.sequence || 0,
        type: 'QUEUE_TICKET_UPDATE',
        payload: {
            ticketId: ticket.ticketId,
            ...patch,
            updatedAt: updatedPayload.updatedAt
        },
        user: user?.id || null
    });

    return { ...updatedPayload, _recordId: ticket._recordId };
}

export async function subscribeQueueEvents(dateKey, callback) {
    await unsubscribeQueueEvents();
    const sheetKey = `QUEUE_${dateKey || getTodayQueueDateKey()}`;
    try {
        queueUnsubscribe = await pb.collection('confirm_events').subscribe('*', function (e) {
            if (e?.record?.sheet_id === sheetKey) {
                callback(e);
            }
        });
    } catch (err) {
        console.warn('[QUEUE-SSE] Erro ao subscrever fila em tempo real:', err.message);
    }
}

export async function unsubscribeQueueEvents() {
    if (queueUnsubscribe) {
        try {
            if (typeof queueUnsubscribe === 'function') {
                await queueUnsubscribe();
            }
        } catch (_) {}
        queueUnsubscribe = null;
    }
}

// --- GRUPOS DE EQUIPA & ATRIBUIÇÃO DE UTILIZADORES POR CONTENTOR (CONFIRM) ---
const TEAMS_SHEET_KEY = 'CONFIRM_TEAMS_CONFIG';
const ASSIGNMENTS_SHEET_KEY = 'CONFIRM_PROJECT_ASSIGNMENTS';

export async function listConfirmTeamGroups() {
    try {
        const events = await pb.collection('confirm_events').getFullList({
            filter: `sheet_id = "${TEAMS_SHEET_KEY}" && type = "TEAM_GROUPS_SAVE"`,
            sort: '-created'
        });
        if (events && events.length > 0 && Array.isArray(events[0].payload?.groups)) {
            state.confirm.teamGroups = events[0].payload.groups;
            return state.confirm.teamGroups;
        }
        state.confirm.teamGroups = [];
        return [];
    } catch (err) {
        console.warn('[ASSIGN-API] Erro ao carregar grupos de equipa:', err.message);
        return state.confirm?.teamGroups || [];
    }
}

export async function saveConfirmTeamGroups(groups) {
    const user = pb.authStore.model;
    const cleanGroups = Array.isArray(groups) ? groups : [];
    const payload = {
        groups: cleanGroups,
        updatedAt: new Date().toISOString(),
        updatedBy: user?.name || user?.email || 'Admin'
    };
    await pb.collection('confirm_events').create({
        sheet_id: TEAMS_SHEET_KEY,
        row_index: 0,
        type: 'TEAM_GROUPS_SAVE',
        payload,
        user: user?.id || null
    });
    if (!state.confirm) state.confirm = {};
    state.confirm.teamGroups = cleanGroups;
    return cleanGroups;
}

export async function listProjectAssignments() {
    try {
        const events = await pb.collection('confirm_events').getFullList({
            filter: `sheet_id = "${ASSIGNMENTS_SHEET_KEY}" && type = "PROJECT_ASSIGNMENT_SAVE"`,
            sort: 'created'
        });
        const map = {};
        (events || []).forEach(ev => {
            const p = ev.payload || {};
            if (p.projectId) {
                map[p.projectId] = p;
            }
            if (p.sheetId) {
                map[`sheet:${p.sheetId}`] = p;
            }
        });
        if (!state.confirm) state.confirm = {};
        state.confirm.projectAssignments = map;
        return map;
    } catch (err) {
        console.warn('[ASSIGN-API] Erro ao carregar atribuições de contentores:', err.message);
        return state.confirm?.projectAssignments || {};
    }
}

export async function saveProjectAssignment({
    projectId,
    sheetId = '',
    projectName = '',
    ownerId = '',
    ownerName = '',
    groupId = '',
    groupName = '',
    groupCoverageApproved = false,
    coverageReason = '',
    coverageApprovedBy = '',
    coverageApprovedAt = ''
}) {
    if (!projectId && !sheetId) return null;
    const user = pb.authStore.model;
    const approved = Boolean(groupCoverageApproved);
    const payload = {
        projectId: String(projectId || '').trim(),
        sheetId: String(sheetId || '').trim(),
        projectName: String(projectName || '').trim(),
        ownerId: String(ownerId || '').trim(),
        ownerName: String(ownerName || '').trim(),
        groupId: String(groupId || '').trim(),
        groupName: String(groupName || '').trim(),
        groupCoverageApproved: approved,
        coverageReason: approved ? String(coverageReason || '').trim() : '',
        coverageApprovedBy: approved ? (String(coverageApprovedBy || '').trim() || user?.name || user?.email || 'Admin') : '',
        coverageApprovedAt: approved ? (coverageApprovedAt || new Date().toISOString()) : '',
        updatedAt: new Date().toISOString(),
        updatedBy: user?.name || user?.email || 'Admin'
    };

    await pb.collection('confirm_events').create({
        sheet_id: ASSIGNMENTS_SHEET_KEY,
        row_index: 0,
        type: 'PROJECT_ASSIGNMENT_SAVE',
        payload,
        user: user?.id || null
    });

    if (!state.confirm) state.confirm = {};
    if (!state.confirm.projectAssignments) state.confirm.projectAssignments = {};
    if (payload.projectId) state.confirm.projectAssignments[payload.projectId] = payload;
    if (payload.sheetId) state.confirm.projectAssignments[`sheet:${payload.sheetId}`] = payload;
    return payload;
}

const COVERAGE_REQUESTS_SHEET_KEY = 'CONFIRM_COVERAGE_REQUESTS';

export async function listCoverageRequests() {
    try {
        const events = await pb.collection('confirm_events').getFullList({
            filter: `sheet_id = "${COVERAGE_REQUESTS_SHEET_KEY}" && type = "COVERAGE_REQUEST_SAVE"`,
            sort: 'created'
        });
        const byId = {};
        (events || []).forEach(ev => {
            const p = ev.payload || {};
            if (p.id) {
                byId[p.id] = p;
            }
        });
        const list = Object.values(byId).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        if (!state.confirm) state.confirm = {};
        state.confirm.coverageRequests = list;
        return list;
    } catch (err) {
        console.warn('[COVERAGE-API] Erro ao carregar pedidos de cobertura:', err.message);
        return state.confirm?.coverageRequests || [];
    }
}

export async function saveCoverageRequest(reqData) {
    const user = pb.authStore.model;
    const nowIso = new Date().toISOString();
    const payload = {
        id: reqData.id || ('cov_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6)),
        projectId: String(reqData.projectId || '').trim(),
        sheetId: String(reqData.sheetId || '').trim(),
        projectName: String(reqData.projectName || '').trim(),
        ownerId: String(reqData.ownerId || '').trim(),
        ownerName: String(reqData.ownerName || '').trim(),
        groupId: String(reqData.groupId || '').trim(),
        groupName: String(reqData.groupName || '').trim(),
        requestedById: String(reqData.requestedById || user?.id || '').trim(),
        requestedByName: String(reqData.requestedByName || user?.name || user?.email || 'Utilizador').trim(),
        reason: String(reqData.reason || '').trim(),
        status: reqData.status || 'PENDING',
        createdAt: reqData.createdAt || nowIso,
        resolvedBy: reqData.resolvedBy || '',
        resolvedAt: reqData.resolvedAt || ''
    };

    await pb.collection('confirm_events').create({
        sheet_id: COVERAGE_REQUESTS_SHEET_KEY,
        row_index: 0,
        type: 'COVERAGE_REQUEST_SAVE',
        payload,
        user: user?.id || null
    });

    if (!state.confirm) state.confirm = {};
    const existing = Array.isArray(state.confirm.coverageRequests) ? state.confirm.coverageRequests : [];
    const idx = existing.findIndex(r => r.id === payload.id);
    if (idx !== -1) existing[idx] = payload;
    else existing.unshift(payload);
    state.confirm.coverageRequests = existing;
    return payload;
}

let governanceUnsubscribe = null;

export async function subscribeGovernanceEvents(callback) {
    await unsubscribeGovernanceEvents();
    const watchedSheets = new Set([TEAMS_SHEET_KEY, ASSIGNMENTS_SHEET_KEY, COVERAGE_REQUESTS_SHEET_KEY]);
    try {
        governanceUnsubscribe = await pb.collection('confirm_events').subscribe('*', function (e) {
            const rec = e?.record;
            if (!rec || !watchedSheets.has(rec.sheet_id)) return;
            callback(rec);
        });
    } catch (err) {
        console.warn('[GOVERNANCE-SSE] Erro ao subscrever eventos de grupos/atribuições/coberturas:', err.message);
    }
}

export async function unsubscribeGovernanceEvents() {
    if (governanceUnsubscribe) {
        try {
            if (typeof governanceUnsubscribe === 'function') {
                await governanceUnsubscribe();
            }
        } catch (_) {}
        governanceUnsubscribe = null;
    }
}

// --- AUDITORIA: TABELA EM ARMAZÉM (audit_warehouse_items) ---
let auditWarehouseUnsubscribe = null;

export function buildAuditClientKey(sheetId, idCode, clientName) {
    const clean = (v) => String(v || '').trim().toUpperCase().replace(/\s+/g, '_');
    return `${clean(sheetId)}__${clean(idCode)}__${clean(clientName)}`;
}

export async function listAuditWarehouseItems() {
    try {
        const records = await pb.collection('audit_warehouse_items').getFullList({
            sort: '-created',
            expand: 'project,added_by'
        });
        if (!state.confirm) state.confirm = {};
        state.confirm.auditWarehouseItems = records || [];
        return state.confirm.auditWarehouseItems;
    } catch (err) {
        console.warn('[AUDIT-WH-API] Erro ao carregar audit_warehouse_items:', err.message);
        return state.confirm?.auditWarehouseItems || [];
    }
}

export async function createAuditWarehouseItem(payload) {
    const user = pb.authStore.model;
    const body = {
        ...payload,
        added_by: user?.id || null
    };
    const rec = await pb.collection('audit_warehouse_items').create(body);
    if (!state.confirm) state.confirm = {};
    const list = Array.isArray(state.confirm.auditWarehouseItems) ? [...state.confirm.auditWarehouseItems] : [];
    const idx = list.findIndex(x => x.id === rec.id);
    if (idx !== -1) list[idx] = rec;
    else list.unshift(rec);
    state.confirm.auditWarehouseItems = list;
    return rec;
}

export async function updateAuditWarehouseItem(id, data) {
    if (!id) return null;
    const rec = await pb.collection('audit_warehouse_items').update(id, data);
    if (!state.confirm) state.confirm = {};
    const list = Array.isArray(state.confirm.auditWarehouseItems) ? [...state.confirm.auditWarehouseItems] : [];
    const idx = list.findIndex(x => x.id === rec.id);
    if (idx !== -1) list[idx] = rec;
    state.confirm.auditWarehouseItems = list;
    return rec;
}

export async function deleteAuditWarehouseItem(id) {
    if (!id) return false;
    await pb.collection('audit_warehouse_items').delete(id);
    if (state.confirm?.auditWarehouseItems) {
        state.confirm.auditWarehouseItems = state.confirm.auditWarehouseItems.filter(x => x.id !== id);
    }
    return true;
}

export async function syncAuditWarehouseItemFromClient({ sheetId, idCode = '', clientName = '', updates = {} }) {
    if (!sheetId || !updates || Object.keys(updates).length === 0) return;
    const key = buildAuditClientKey(sheetId, idCode, clientName);
    const safeSheet = String(sheetId).replace(/"/g, '\\"');
    const norm = (v) => String(v || '').trim().toUpperCase();
    const cleanUpdates = {};
    Object.entries(updates).forEach(([k, v]) => {
        if (v !== undefined) cleanUpdates[k] = v;
    });
    if (Object.keys(cleanUpdates).length === 0) return;

    const syncCollection = async (collectionName, updaterFn) => {
        try {
            let match = null;
            try {
                match = await pb.collection(collectionName).getFirstListItem(
                    `client_key = "${key.replace(/"/g, '\\"')}"`
                );
            } catch (_) {
                const list = await pb.collection(collectionName).getFullList({
                    filter: `sheet_id = "${safeSheet}"`
                });
                match = (list || []).find(r =>
                    (idCode && norm(r.id_code) === norm(idCode)) ||
                    (clientName && norm(r.client_name) === norm(clientName))
                ) || null;
            }
            if (match) {
                await updaterFn(match.id, cleanUpdates);
            }
        } catch (err) {
            console.warn(`[AUDIT-SYNC][${collectionName}] Aviso ao sincronizar:`, err.message);
        }
    };

    await Promise.all([
        syncCollection('audit_warehouse_items', updateAuditWarehouseItem),
        syncCollection('audit_system_warehouse', updateAuditSystemWarehouseItem)
    ]);
}

export async function syncAuditWarehouseDischargeDate(sheetId, dischargeDate) {
    if (!sheetId) return;
    const safeSheet = String(sheetId).replace(/"/g, '\\"');
    const syncCol = async (collectionName, updaterFn) => {
        try {
            const list = await pb.collection(collectionName).getFullList({
                filter: `sheet_id = "${safeSheet}"`
            });
            for (const item of (list || [])) {
                await updaterFn(item.id, { discharge_date: dischargeDate || '' });
            }
        } catch (err) {
            console.warn(`[AUDIT-SYNC][${collectionName}] Aviso ao sincronizar data de descarga:`, err.message);
        }
    };
    await Promise.all([
        syncCol('audit_warehouse_items', updateAuditWarehouseItem),
        syncCol('audit_system_warehouse', updateAuditSystemWarehouseItem)
    ]);
}

export async function subscribeAuditWarehouseEvents(callback) {
    await unsubscribeAuditWarehouseEvents();
    try {
        auditWarehouseUnsubscribe = await pb.collection('audit_warehouse_items').subscribe('*', function (e) {
            callback(e);
        });
    } catch (err) {
        console.warn('[AUDIT-WH-SSE] Erro ao subscrever audit_warehouse_items em tempo real:', err.message);
    }
}

export async function unsubscribeAuditWarehouseEvents() {
    if (auditWarehouseUnsubscribe) {
        try {
            if (typeof auditWarehouseUnsubscribe === 'function') {
                await auditWarehouseUnsubscribe();
            }
        } catch (_) {}
        auditWarehouseUnsubscribe = null;
    }
}

// --- AUDITORIA: LISTAS IMPORTADAS DO SISTEMA (audit_system_warehouse — backend separado do físico) ---
let auditSystemWarehouseUnsubscribe = null;

export async function listAuditSystemWarehouseItems() {
    try {
        const records = await pb.collection('audit_system_warehouse').getFullList({
            sort: '-created',
            expand: 'project,added_by'
        });
        if (!state.confirm) state.confirm = {};
        state.confirm.auditSystemWarehouseItems = records || [];
        return state.confirm.auditSystemWarehouseItems;
    } catch (err) {
        console.warn('[AUDIT-SYS-API] Erro ao carregar audit_system_warehouse:', err.message);
        return state.confirm?.auditSystemWarehouseItems || [];
    }
}

export async function createAuditSystemWarehouseItem(payload) {
    const user = pb.authStore.model;
    const body = {
        ...payload,
        added_by: user?.id || null
    };
    const rec = await pb.collection('audit_system_warehouse').create(body);
    if (!state.confirm) state.confirm = {};
    const list = Array.isArray(state.confirm.auditSystemWarehouseItems) ? [...state.confirm.auditSystemWarehouseItems] : [];
    const idx = list.findIndex(x => x.id === rec.id);
    if (idx !== -1) list[idx] = rec;
    else list.unshift(rec);
    state.confirm.auditSystemWarehouseItems = list;
    return rec;
}

export async function updateAuditSystemWarehouseItem(id, data) {
    if (!id) return null;
    const rec = await pb.collection('audit_system_warehouse').update(id, data);
    if (!state.confirm) state.confirm = {};
    const list = Array.isArray(state.confirm.auditSystemWarehouseItems) ? [...state.confirm.auditSystemWarehouseItems] : [];
    const idx = list.findIndex(x => x.id === rec.id);
    if (idx !== -1) list[idx] = rec;
    state.confirm.auditSystemWarehouseItems = list;
    return rec;
}

export async function deleteAuditSystemWarehouseItem(id) {
    if (!id) return false;
    await pb.collection('audit_system_warehouse').delete(id);
    if (state.confirm?.auditSystemWarehouseItems) {
        state.confirm.auditSystemWarehouseItems = state.confirm.auditSystemWarehouseItems.filter(x => x.id !== id);
    }
    return true;
}

export async function subscribeAuditSystemWarehouseEvents(callback) {
    await unsubscribeAuditSystemWarehouseEvents();
    try {
        auditSystemWarehouseUnsubscribe = await pb.collection('audit_system_warehouse').subscribe('*', function (e) {
            callback(e);
        });
    } catch (err) {
        console.warn('[AUDIT-SYS-SSE] Erro ao subscrever audit_system_warehouse em tempo real:', err.message);
    }
}

export async function unsubscribeAuditSystemWarehouseEvents() {
    if (auditSystemWarehouseUnsubscribe) {
        try {
            if (typeof auditSystemWarehouseUnsubscribe === 'function') {
                await auditSystemWarehouseUnsubscribe();
            }
        } catch (_) {}
        auditSystemWarehouseUnsubscribe = null;
    }
}

let confirmProjectsRealtimeUnsubscribe = null;

export async function subscribeConfirmProjectsRealtime(callback) {
    await unsubscribeConfirmProjectsRealtime();
    try {
        confirmProjectsRealtimeUnsubscribe = await pb.collection('confirm_projects').subscribe('*', function (e) {
            callback(e);
        });
    } catch (err) {
        console.warn('[PROJECTS-SSE] Erro ao subscrever confirm_projects em tempo real:', err.message);
    }
}

export async function unsubscribeConfirmProjectsRealtime() {
    if (confirmProjectsRealtimeUnsubscribe) {
        try {
            if (typeof confirmProjectsRealtimeUnsubscribe === 'function') {
                await confirmProjectsRealtimeUnsubscribe();
            }
        } catch (_) {}
        confirmProjectsRealtimeUnsubscribe = null;
    }
}

export async function deleteQuote(id) {
    try {
        await pb.collection('quotes').delete(id);
        state.quotes = state.quotes.filter(q => q.id !== id);
        return true;
    } catch (err) {
        console.warn("[QUOTE API] Falha ao apagar no PocketBase, apagando localmente:", err);
        const localData = localStorage.getItem('quotes');
        if (localData) {
            let list = JSON.parse(localData);
            list = list.filter(q => q.id !== id);
            localStorage.setItem('quotes', JSON.stringify(list));
        }
        state.quotes = state.quotes.filter(q => q.id !== id);
        return true;
    }
}

// --- MÓDULO PAUTA (SIMULADOR) ---

export async function loadPautaData() {
    console.log("[PAUTA API] Pauta.json já não é descarregado para o frontend (migrado para backend).");
    return [];
}

export async function searchPauta(query, limit = 50) {
    if (!query) return [];
    try {
        const res = await fetch(`/api/pauta/search?q=${encodeURIComponent(query)}&limit=${limit}`);
        if (!res.ok) throw new Error('API não retornou sucesso.');
        
        // Para precaver que Live Server não envie HTML de erro
        const contentType = res.headers.get("content-type");
        if (contentType && contentType.indexOf("application/json") !== -1) {
            return await res.json();
        } else {
            throw new Error('A resposta da API não é JSON válido.');
        }
    } catch (err) {
        console.warn('[PAUTA API] Backend falhou ou não existe. A ativar modo Fallback (Offline/Live Server)...');
        
        if (!state.pauta) {
            try {
                const response = await fetch('data/pauta.json');
                if (response.ok) {
                    state.pauta = await response.json();
                } else {
                    return [];
                }
            } catch (e) {
                return [];
            }
        }
        
        const term = query.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const results = state.pauta.filter(item => {
            const desc = (item.description || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const code = (item.code || '').toLowerCase();
            return desc.includes(term) || code.includes(term);
        });
        return results.slice(0, limit);
    }
}

export async function getPautaHierarchy(code) {
    if (!code) return null;
    const clean = String(code).replace(/[^0-9]/g, '');
    try {
        const res = await fetch('/api/pauta/hierarchy/' + clean);
        if (!res.ok) throw new Error('Falha ao obter dados da pauta');
        return await res.json();
    } catch (err) {
        console.error('[PAUTA API] Erro ao obter hierarquia da pauta:', err);
        throw err;
    }
}

export async function fillConfirmClient(formData) {
    const res = await fetch('/api/confirm/fill-client', {
        method: 'POST',
        body: formData
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data.error || 'Erro ao preencher dados do cliente e artigos.');
    }
    return data;
}

// --- MÓDULO ETA (RASTREAMENTO DE CARGAS EM TRÂNSITO) ---

export async function listEtaRecords({ includeFinished = false, sort = 'etachegada' } = {}) {
    const params = new URLSearchParams({
        includeFinished: String(Boolean(includeFinished)),
        sort: String(sort || 'etachegada')
    });
    const res = await fetch(`/api/eta/records?${params.toString()}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data.error || `Erro ao carregar registos ETA (HTTP ${res.status})`);
    }
    state.eta.records = Array.isArray(data.items) ? data.items : [];
    state.eta.totalItems = typeof data.totalItems === 'number' ? data.totalItems : state.eta.records.length;
    state.eta.includeFinished = Boolean(includeFinished);
    state.eta.lastSyncAt = new Date().toISOString();
    state.eta.latencyMs = data.latencyMs ?? null;
    state.eta.error = null;
    return data;
}

export async function createEtaRecord(payload) {
    const res = await fetch('/api/eta/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data.error || 'Erro ao criar previsão ETA.');
    }
    return data;
}

export async function updateEtaRecord(id, payload) {
    const res = await fetch(`/api/eta/records/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data.error || 'Erro ao atualizar registo ETA.');
    }
    return data;
}

export async function deleteEtaRecord(id) {
    const res = await fetch(`/api/eta/records/${encodeURIComponent(id)}`, {
        method: 'DELETE'
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data.error || 'Erro ao apagar registo ETA.');
    }
    return data;
}

export async function checkEtaHealth() {
    const res = await fetch('/api/eta/health');
    const data = await res.json().catch(() => ({}));
    return {
        httpStatus: res.status,
        ...data
    };
}

export async function getEtaSyncStatus() {
    const res = await fetch('/api/eta/sync/status');
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Erro ao verificar estado da sincronização ETA.');
    return data;
}

export async function syncAllEtaRecords(force = true) {
    const res = await fetch('/api/eta/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Erro ao sincronizar cargas ETA via Apify.');
    return data;
}

export async function syncSingleEtaRecordApi(id) {
    const res = await fetch(`/api/eta/sync/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Erro ao consultar tracking na Apify.');
    return data;
}

let etaUnsubscribe = null;

export async function subscribeEtaEvents(callback) {
    if (etaUnsubscribe) {
        console.log("[SSE-ETA][RE-SUBSCRIÇÃO] Cancelando subscrição anterior...");
        await unsubscribeEtaEvents();
    }
    
    console.log("[SSE-ETA][CONEXÃO] Iniciando subscrição SSE no PocketBase para cargas (etaGeral)...");
    try {
        etaUnsubscribe = await etaPb.collection('etaGeral').subscribe('*', function (e) {
            console.log(`[SSE-ETA][RECEÇÃO] Evento '${e.action}' no etaGeral:`, e.record?.referencia || e.record?.id);
            if (typeof callback === 'function') {
                callback(e);
            }
        });
        state.eta.realtimeConnected = true;
        console.log("[SSE-ETA][SUCESSO] Subscrição ETA em tempo real efetuada!");
        return true;
    } catch (err) {
        console.error("[SSE-ETA][ERRO] Falha ao conectar ao SSE do ETA:", err);
        state.eta.realtimeConnected = false;
        return false;
    }
}

export async function unsubscribeEtaEvents() {
    if (etaUnsubscribe) {
        console.log("[SSE-ETA][CANCELAR] Cancelando subscrição ETA ativa...");
        try {
            await etaPb.collection('etaGeral').unsubscribe('*');
            etaUnsubscribe = null;
            state.eta.realtimeConnected = false;
            console.log("[SSE-ETA][SUCESSO] Subscrição ETA cancelada.");
        } catch (err) {
            console.error("[SSE-ETA][ERRO] Erro ao cancelar subscrição ETA:", err);
        }
    }
}

/**
 * Sincroniza uma lista de projetos CONFIRM diretamente do Google Sheets para o PocketBase
 * (usado no botão Atualizar das Listas Importadas em Audite para refletir alterações feitas diretamente no GSheet).
 */
export async function syncConfirmProjectsFromGSheet(projects = [], onProgress = null) {
    const valid = (projects || []).filter(p => p && p.id && p.sheetId && p.has_pending_sync !== true);
    const total = valid.length;
    let done = 0;
    let updatedSheets = 0;
    let failed = 0;
    const BATCH_SIZE = 4;

    for (let i = 0; i < valid.length; i += BATCH_SIZE) {
        const batch = valid.slice(i, i + BATCH_SIZE);
        await Promise.all(batch.map(async (proj) => {
            try {
                const res = await fetch('/api/google/sheet/read', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ spreadsheetId: proj.sheetId, range: 'A1:AZ1000' })
                });
                if (!res.ok) {
                    failed++;
                    return;
                }
                const data = await res.json();
                const nextValues = data.values || [];
                const nextNotes = data.notes || [];
                const nextRange = data.range || proj.sheet_data?.range || 'Sheet1!A1:AZ1000';

                const prevValues = proj.sheet_data?.values || (Array.isArray(proj.sheet_data) ? proj.sheet_data : []);
                const prevNotes = proj.sheet_data?.notes || [];
                const changed =
                    JSON.stringify(prevValues) !== JSON.stringify(nextValues) ||
                    JSON.stringify(prevNotes) !== JSON.stringify(nextNotes);

                const nextSheetData = { values: nextValues, notes: nextNotes, range: nextRange };
                proj.sheet_data = nextSheetData;

                if (changed || !proj.last_sync) {
                    try {
                        await pb.collection('confirm_projects').update(proj.id, {
                            sheet_data: nextSheetData,
                            last_sync: new Date().toISOString(),
                            has_pending_sync: false
                        });
                        updatedSheets++;
                    } catch (pbErr) {
                        console.warn(`[AUDIT-GSHEET-SYNC] Falha ao gravar snapshot PB (${proj.name}):`, pbErr);
                    }
                }
            } catch (err) {
                failed++;
                console.warn(`[AUDIT-GSHEET-SYNC] Erro ao ler GSheet (${proj.name}):`, err);
            } finally {
                done++;
                if (typeof onProgress === 'function') {
                    try { onProgress(done, total, proj.name || proj.sheetId); } catch (_) {}
                }
            }
        }));
    }

    return { total, updatedSheets, failed };
}
