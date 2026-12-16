const https = require('https');
const http = require('http');
const fetch = require('node-fetch');
const { isApifyConfigured } = require('./apifyClient');
const { resolveProviderForAgent, isProviderConfigured, isAnyProviderConfigured, getConfiguredProvidersInfo, fetchBatchFromProvider } = require('./etaProviders');
const { extractPrimaryTrackingNumber, cleanTrackingCode, parseDateToYMD, diffDaysYMD } = require('./etaProviders/common');

const ETA_PB_BASE = (process.env.ETA_POCKETBASE_URL || 'https://cloud.mycloudspaces.com/jupiter/pocketbase').replace(/\/+$/, '');
const ETA_COLLECTION = 'etaGeral';
const PB_TIMEOUT_MS = 25000;

const ipv4HttpsAgent = new https.Agent({ keepAlive: true, family: 4 });
const ipv4HttpAgent = new http.Agent({ keepAlive: true, family: 4 });

// Apenas cargas em trânsito são consultadas automaticamente (poupa créditos da Apify)
const TRANSIT_STATUS_SET = new Set([
  'sem previsão',
  'aguarda chegada',
  'aguarda navio atracado'
]);

const DEFAULT_SYNC_HOURS = ['07:30'];
// 0=Dom, 1=Seg, 2=Ter, 3=Qua, 4=Qui, 5=Sex, 6=Sáb -> Padrão: Segunda (1), Quarta (3) e Sexta (5)
const DEFAULT_SYNC_DAYS = [1, 3, 5];
const DAY_LABELS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const COOLDOWN_MS = Math.max(5, parseInt(process.env.ETA_SYNC_COOLDOWN_MIN || '30', 10)) * 60 * 1000;

let syncInProgress = false;
let lastSyncSummary = null;
let schedulerTimer = null;
let lastTriggeredSlot = null;

function getScheduledHours() {
  const raw = String(process.env.ETA_AUTO_SYNC_HOURS || '').trim();
  if (!raw) return DEFAULT_SYNC_HOURS;
  const list = raw.split(',').map(s => s.trim()).filter(s => /^\d{2}:\d{2}$/.test(s));
  return list.length > 0 ? list : DEFAULT_SYNC_HOURS;
}

function getScheduledDays() {
  const raw = String(process.env.ETA_AUTO_SYNC_DAYS || '').trim();
  if (!raw) return DEFAULT_SYNC_DAYS;
  const list = raw
    .split(',')
    .map(s => parseInt(s.trim(), 10))
    .filter(n => !isNaN(n) && n >= 0 && n <= 6);
  return list.length > 0 ? [...new Set(list)].sort((a, b) => a - b) : DEFAULT_SYNC_DAYS;
}

function isAutoSyncEnabled() {
  return String(process.env.ETA_AUTO_SYNC_ENABLED || 'true').toLowerCase() !== 'false';
}

function formatHistoryDate(d = new Date()) {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function formatDisplayDate(ymd) {
  if (!ymd) return '—';
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
}

function formatEtaIsoForSave(ymd) {
  if (!ymd) return '';
  return `${ymd} 10:00:00.123Z`;
}

function normalizeStatusObj(rawStatus) {
  if (!rawStatus) {
    return { actualStatus: 'Aguarda Chegada', changesStatus: [], dataStatus: '', own: 'No own' };
  }
  if (typeof rawStatus === 'string') {
    try {
      return normalizeStatusObj(JSON.parse(rawStatus));
    } catch (_) {
      return { actualStatus: rawStatus, changesStatus: [], dataStatus: '', own: 'No own' };
    }
  }
  const out = {
    actualStatus: rawStatus.actualStatus || 'Aguarda Chegada',
    changesStatus: Array.isArray(rawStatus.changesStatus) ? [...rawStatus.changesStatus] : [],
    dataStatus: rawStatus.dataStatus || '',
    own: rawStatus.own || 'No own'
  };
  if (rawStatus.tracking && typeof rawStatus.tracking === 'object') {
    out.tracking = { ...rawStatus.tracking };
  }
  return out;
}

async function pbRequest(pathSuffix, options = {}) {
  const url = `${ETA_PB_BASE}${pathSuffix}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs || PB_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...options,
      agent: url.startsWith('https:') ? ipv4HttpsAgent : ipv4HttpAgent,
      signal: controller.signal,
      headers: {
        'Accept': 'application/json',
        ...(options.headers || {})
      }
    });
    return res;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchAllActiveEtaRecords() {
  const items = [];
  let page = 1;
  let totalPages = 1;
  const filterParam = "&filter=(status.actualStatus!='Finalizado')";
  do {
    const query = `/api/collections/${ETA_COLLECTION}/records?page=${page}&perPage=200&sort=etachegada${filterParam}`;
    const res = await pbRequest(query);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || `Falha ao ler etaGeral (HTTP ${res.status})`);
    }
    if (Array.isArray(data.items)) items.push(...data.items);
    totalPages = typeof data.totalPages === 'number' ? data.totalPages : 1;
    page += 1;
  } while (page <= totalPages && page <= 5);
  return items;
}

async function fetchSingleEtaRecord(id) {
  const res = await pbRequest(`/api/collections/${ETA_COLLECTION}/records/${encodeURIComponent(id)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Registo ETA não encontrado (HTTP ${res.status})`);
  }
  return data;
}

async function patchEtaRecord(id, payload) {
  const res = await pbRequest(`/api/collections/${ETA_COLLECTION}/records/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Falha ao atualizar registo ETA ${id} (HTTP ${res.status})`);
  }
  return data;
}

function isRecordInTransit(record) {
  const st = normalizeStatusObj(record.status);
  return TRANSIT_STATUS_SET.has(String(st.actualStatus || '').trim().toLowerCase());
}

/**
 * Aplica o resultado normalizado da Apify a um registo do etaGeral.
 * Regra acordada com o utilizador:
 * - Atualiza `etachegada` se a API devolveu uma data diferente (registando no histórico).
 * - Se o navio já atracou/descarregou, NÃO altera `actualStatus` automaticamente — apenas sinaliza (`arrivedAlert: true`) para a equipa confirmar.
 */
async function applyTrackingResultToRecord(record, result, providerLabel) {
  const statusObj = normalizeStatusObj(record.status);
  const prevTracking = statusObj.tracking || {};
  const nowIso = new Date().toISOString();
  const prevYmd = parseDateToYMD(record.etachegada);
  const inTransit = isRecordInTransit(record);

  if (!result || !result.found) {
    const nextStatus = {
      ...statusObj,
      tracking: {
        ...prevTracking,
        provider: providerLabel,
        lastSyncAt: nowIso,
        error: result?.error || 'Sem resposta do armador para este código.'
      }
    };
    const updated = await patchEtaRecord(record.id, { status: nextStatus });
    return { updated, etaChanged: false, arrivedAlert: Boolean(prevTracking.arrivedAlert), notFound: true };
  }

  const nextYmd = result.eta || '';
  const etaChanged = Boolean(nextYmd && nextYmd !== prevYmd);
  const deltaDays = (prevYmd && nextYmd) ? diffDaysYMD(prevYmd, nextYmd) : null;

  const arrivedNow = Boolean(result.arrived);
  // Só ativa o alerta de chegada se ainda estiver em estado de trânsito
  const arrivedAlert = arrivedNow && inTransit;

  const nextChanges = Array.isArray(statusObj.changesStatus) ? [...statusObj.changesStatus] : [];
  if (etaChanged) {
    const deltaLabel = deltaDays !== null && deltaDays !== 0
      ? ` (${deltaDays > 0 ? '+' : ''}${deltaDays}d)`
      : '';
    const note = prevYmd
      ? `ETA: ${formatDisplayDate(prevYmd)} → ${formatDisplayDate(nextYmd)}${deltaLabel}`
      : `ETA obtido: ${formatDisplayDate(nextYmd)}`;
    nextChanges.push({
      data: formatHistoryDate(new Date()),
      status: note,
      username: `AUTO (${providerLabel})`
    });
  }

  if (arrivedAlert && !prevTracking.arrivedAlert) {
    nextChanges.push({
      data: formatHistoryDate(new Date()),
      status: `⚓ Chegada detetada (${result.arrivedEvent || 'Confirmar equipa'})`,
      username: `AUTO (${providerLabel})`
    });
  }

  const nextStatus = {
    ...statusObj,
    changesStatus: nextChanges,
    tracking: {
      provider: providerLabel,
      lastSyncAt: nowIso,
      vessel: result.vessel || prevTracking.vessel || '',
      voyage: result.voyage || prevTracking.voyage || '',
      portOfDischarge: result.portOfDischarge || prevTracking.portOfDischarge || '',
      containerNumber: result.containerNumber || prevTracking.containerNumber || '',
      carrierStatus: result.carrierStatus || prevTracking.carrierStatus || '',
      lastEvent: result.lastEvent || prevTracking.lastEvent || '',
      lastLocation: result.lastLocation || prevTracking.lastLocation || '',
      arrived: arrivedNow,
      arrivedAlert,
      arrivedEvent: result.arrivedEvent || prevTracking.arrivedEvent || '',
      etaDeltaDays: etaChanged ? deltaDays : (prevTracking.etaDeltaDays ?? null),
      previousEta: etaChanged ? prevYmd : (prevTracking.previousEta || ''),
      error: null
    }
  };

  const patchPayload = { status: nextStatus };
  if (etaChanged) {
    patchPayload.etachegada = formatEtaIsoForSave(nextYmd);
  }

  const updated = await patchEtaRecord(record.id, patchPayload);
  return { updated, etaChanged, arrivedAlert, notFound: false };
}

/**
 * Sincroniza 1 registo ETA específico na hora (botão individual da linha/detalhe).
 */
async function syncSingleEtaRecord(recordId) {
  const record = await fetchSingleEtaRecord(recordId);
  const provider = resolveProviderForAgent(record.agente);
  if (!provider) {
    throw new Error(`O agente "${record.agente || '—'}" ainda não tem integração configurada.`);
  }
  if (!isProviderConfigured(provider)) {
    throw new Error(`Provider ${provider.label} não está configurado (verifique APIFY_TOKEN no .env).`);
  }

  const code = extractPrimaryTrackingNumber(record.conhecimento);
  if (!code) {
    throw new Error('Este registo não tem número de Conhecimento (BL / Booking / Contentor).');
  }

  const resultsMap = await fetchBatchFromProvider(provider, [code], { timeoutSecs: 120 });
  const result = resultsMap.get(cleanTrackingCode(code)) || null;
  const outcome = await applyTrackingResultToRecord(record, result, provider.label);

  return {
    record: {
      ...outcome.updated,
      status: normalizeStatusObj(outcome.updated.status)
    },
    provider: provider.label,
    trackingNumber: code,
    etaChanged: outcome.etaChanged,
    arrivedAlert: outcome.arrivedAlert,
    notFound: outcome.notFound
  };
}

/**
 * Sincroniza em lote todas as cargas elegíveis em trânsito (1 run da Apify por agente).
 */
async function syncAllTransitEtaRecords({ force = false, trigger = 'manual' } = {}) {
  if (!isAnyProviderConfigured()) {
    throw new Error('Nenhum provider ETA configurado no servidor (.env).');
  }
  if (syncInProgress) {
    return { alreadyRunning: true, summary: lastSyncSummary };
  }

  syncInProgress = true;
  const startedAt = new Date();
  const summary = {
    trigger,
    startedAt: startedAt.toISOString(),
    finishedAt: null,
    durationMs: 0,
    checked: 0,
    updatedEta: 0,
    arrivedAlerts: 0,
    notFound: 0,
    skippedUnsupported: 0,
    skippedArrived: 0,
    skippedToday: 0,
    skippedCooldown: 0,
    errors: [],
    byProvider: {}
  };

  try {
    const allActive = await fetchAllActiveEtaRecords();
    const transitRecords = allActive.filter(isRecordInTransit);
    const nowMs = Date.now();
    const nowDate = new Date();
    const todayYmd = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;

    // Agrupar cargas por provider (ex.: todas da PIL juntas, todas da CMA juntas)
    const groups = new Map();

    for (const rec of transitRecords) {
      const provider = resolveProviderForAgent(rec.agente);
      if (!provider) {
        summary.skippedUnsupported += 1;
        continue;
      }

      const code = extractPrimaryTrackingNumber(rec.conhecimento);
      if (!code) continue;

      const st = normalizeStatusObj(rec.status);

      // 1. Poupança de créditos: saltar cargas que já têm alerta de chegada confirmado pela API
      if (st.tracking?.arrivedAlert === true || st.tracking?.arrived === true) {
        summary.skippedArrived += 1;
        continue;
      }

      // 2. Poupança de créditos: saltar cargas já sincronizadas com sucesso hoje (exceto se force===true explícito)
      if (!force && st.tracking?.lastSyncAt && !st.tracking?.error) {
        const lastDate = new Date(st.tracking.lastSyncAt);
        if (!isNaN(lastDate.getTime())) {
          const lastYmd = `${lastDate.getFullYear()}-${String(lastDate.getMonth() + 1).padStart(2, '0')}-${String(lastDate.getDate()).padStart(2, '0')}`;
          if (lastYmd === todayYmd) {
            summary.skippedToday += 1;
            continue;
          }
          if ((nowMs - lastDate.getTime()) < COOLDOWN_MS) {
            summary.skippedCooldown += 1;
            continue;
          }
        }
      }

      if (!groups.has(provider.key)) {
        groups.set(provider.key, { provider, entries: [] });
      }
      groups.get(provider.key).entries.push({ record: rec, code, cleanCode: cleanTrackingCode(code) });
    }

    for (const { provider, entries } of groups.values()) {
      const codes = entries.map(e => e.code);
      summary.byProvider[provider.label] = { count: entries.length, updatedEta: 0, arrivedAlerts: 0, notFound: 0, error: null };
      console.log(`[ETA-SYNC][${trigger.toUpperCase()}] Consultando ${provider.label}: ${codes.length} carga(s)...`);

      try {
        const resultsMap = await fetchBatchFromProvider(provider, codes, { timeoutSecs: 180 });
        for (const entry of entries) {
          summary.checked += 1;
          const resItem = resultsMap.get(entry.cleanCode) || null;
          try {
            const outcome = await applyTrackingResultToRecord(entry.record, resItem, provider.label);
            if (outcome.etaChanged) {
              summary.updatedEta += 1;
              summary.byProvider[provider.label].updatedEta += 1;
            }
            if (outcome.arrivedAlert) {
              summary.arrivedAlerts += 1;
              summary.byProvider[provider.label].arrivedAlerts += 1;
            }
            if (outcome.notFound) {
              summary.notFound += 1;
              summary.byProvider[provider.label].notFound += 1;
            }
          } catch (patchErr) {
            summary.errors.push(`${entry.record.referencia || entry.code}: ${patchErr.message}`);
          }
        }
      } catch (provErr) {
        console.error(`[ETA-SYNC][ERRO] Provider ${provider.label}:`, provErr.message);
        summary.byProvider[provider.label].error = provErr.message;
        summary.errors.push(`${provider.label}: ${provErr.message}`);
      }
    }

    summary.finishedAt = new Date().toISOString();
    summary.durationMs = Date.now() - startedAt.getTime();
    lastSyncSummary = summary;
    console.log(`[ETA-SYNC][CONCLUÍDO] Verificadas: ${summary.checked} | ETAs atualizados: ${summary.updatedEta} | Alertas chegada: ${summary.arrivedAlerts} | Duração: ${summary.durationMs}ms`);
    return { alreadyRunning: false, summary };
  } finally {
    syncInProgress = false;
  }
}

function getEtaSyncStatus() {
  const days = getScheduledDays();
  return {
    configured: isAnyProviderConfigured(),
    apifyConfigured: isApifyConfigured(),
    autoSyncEnabled: isAutoSyncEnabled(),
    scheduledDays: days,
    scheduledDaysLabels: days.map(d => DAY_LABELS_PT[d]),
    scheduledHours: getScheduledHours(),
    inProgress: syncInProgress,
    providers: getConfiguredProvidersInfo(),
    lastSync: lastSyncSummary
  };
}

/**
 * Inicia o agendador automático leve no servidor Node (verifica a cada 60s os dias e horários configurados).
 */
function startEtaAutoSyncScheduler() {
  if (schedulerTimer) return;
  if (!isAutoSyncEnabled()) {
    console.log('[ETA-SYNC][CRON] Sincronização automática desativada (ETA_AUTO_SYNC_ENABLED=false).');
    return;
  }

  const days = getScheduledDays();
  const daysText = days.map(d => DAY_LABELS_PT[d]).join(', ');
  const hours = getScheduledHours();
  console.log(`[ETA-SYNC][CRON] Agendador ETA ativo: ${daysText} às ${hours.join(', ')} (Providers ativos: ${isAnyProviderConfigured() ? 'SIM' : 'NÃO'} | Apify: ${isApifyConfigured() ? 'SIM' : 'NÃO'})`);

  schedulerTimer = setInterval(async () => {
    if (!isAnyProviderConfigured() || syncInProgress) return;

    const now = new Date();
    const dayOfWeek = now.getDay();
    if (!days.includes(dayOfWeek)) return;

    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const hhmm = `${hh}:${mm}`;
    const slotKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}_${hhmm}`;

    if (hours.includes(hhmm) && lastTriggeredSlot !== slotKey) {
      lastTriggeredSlot = slotKey;
      console.log(`[ETA-SYNC][CRON] Disparando sincronização automática agendada (${DAY_LABELS_PT[dayOfWeek]} ${hhmm})...`);
      try {
        await syncAllTransitEtaRecords({ force: false, trigger: 'cron' });
      } catch (err) {
        console.error('[ETA-SYNC][CRON] Falha na sincronização agendada:', err.message);
      }
    }
  }, 60 * 1000);
}

module.exports = {
  syncSingleEtaRecord,
  syncAllTransitEtaRecords,
  getEtaSyncStatus,
  startEtaAutoSyncScheduler
};
