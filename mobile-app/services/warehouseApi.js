import AsyncStorage from '@react-native-async-storage/async-storage';
import { uploadAsync, FileSystemUploadType } from 'expo-file-system/legacy';
import { getPocketBaseUrl, getApiBaseUrl } from '../config';

export function getColumnLetter(colIndex) {
  let letter = '';
  let temp = colIndex;
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

export function cleanHeader(str) {
  return String(str || '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]/g, '')
    .trim();
}

export function findCol(headers, targets, exclude = []) {
  const cleanedTargets = targets.map(cleanHeader);
  const cleanedExcl = exclude.map(cleanHeader);
  const isExcluded = (col) => cleanedExcl.some(ex => cleanHeader(col).includes(ex));

  for (const target of cleanedTargets) {
    const idx = headers.findIndex(c => !isExcluded(c) && cleanHeader(c) === target);
    if (idx !== -1) return idx;
  }
  for (const target of cleanedTargets) {
    const idx = headers.findIndex(c => !isExcluded(c) && cleanHeader(c).includes(target));
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseNum(val) {
  if (val === null || val === undefined || val === '') return 0;
  const cleaned = String(val).replace(/[^\d,.-]/g, '').replace(',', '.');
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
}

export function formatLocalYMD(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(ymd) {
  if (!ymd) return 'Sem data';
  const m = String(ymd).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return String(ymd);
}

export async function getAuthContext() {
  const [token, userStr, pbUrl, apiBase] = await Promise.all([
    AsyncStorage.getItem('pb_token'),
    AsyncStorage.getItem('pb_user'),
    getPocketBaseUrl(),
    getApiBaseUrl()
  ]);
  let user = null;
  try {
    user = userStr ? JSON.parse(userStr) : null;
  } catch (_) {}
  const role = String(user?.role || 'USER_L1').toUpperCase();
  return {
    token,
    user,
    role,
    isAdmin: role === 'ADMIN',
    isL2OrAdmin: role === 'ADMIN' || role === 'USER_L2',
    userName: user?.name || user?.email || 'Fiel de Armazém',
    pbUrl,
    apiBase
  };
}

/**
 * Carrega todos os projetos ativos do PocketBase (confirm_projects) com paginação completa.
 */
export async function fetchConfirmProjects() {
  const { token, pbUrl } = await getAuthContext();
  if (!token) throw new Error('Sessão expirada. Faça login novamente.');

  let all = [];
  let page = 1;
  let totalPages = 1;

  do {
    const res = await fetch(`${pbUrl}/api/collections/confirm_projects/records?page=${page}&perPage=200&sort=-created`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `Erro ao carregar projetos (HTTP ${res.status})`);
    const items = (data.items || []).map(p => ({
      ...p,
      sheetId: p.sheetId || p.sheet_id || '',
      folderId: p.folderId || p.folder_id || '',
      dischargeDate: p.dischargeDate || p.discharge_date || ''
    }));
    all = all.concat(items);
    totalPages = data.totalPages || 1;
    page += 1;
  } while (page <= totalPages && page <= 5);

  return all;
}

/**
 * Atualiza a Data de Descarga de um contentor no PocketBase.
 */
export async function saveProjectDischargeDate(projectId, ymdDate) {
  const { token, pbUrl } = await getAuthContext();
  if (!token) throw new Error('Não autenticado.');
  const res = await fetch(`${pbUrl}/api/collections/confirm_projects/records/${encodeURIComponent(projectId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ dischargeDate: ymdDate })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Falha ao gravar data de descarga.');
  return data;
}

/**
 * Lê a folha Google do projeto (prioridade ao servidor Node; fallback para sheet_data do PocketBase).
 */
export async function readProjectSheet(project) {
  const { apiBase } = await getAuthContext();
  const spreadsheetId = project.sheetId || project.sheet_id || '';
  let values = [];
  let notes = [];
  let range = project.sheet_data?.range || 'Sheet1!A1:AZ1000';
  let sheetTitle = range.includes('!') ? range.split('!')[0].replace(/'/g, '') : 'Sheet1';
  let fromOfflineFallback = false;

  if (spreadsheetId) {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 18000);
      try {
        const res = await fetch(`${apiBase}/api/google/sheet/read`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ spreadsheetId, range: 'A1:AZ1000' })
        });
        if (res.ok) {
          const data = await res.json();
          values = data.values || [];
          notes = data.notes || [];
          if (data.range) {
            range = data.range;
            sheetTitle = range.includes('!') ? range.split('!')[0].replace(/'/g, '') : 'Sheet1';
          }
        }
      } finally {
        clearTimeout(t);
      }
    } catch (err) {
      console.warn('[MOBILE-API] Fallback para PocketBase sheet_data:', err.message);
    }
  }

  if (values.length === 0 && project.sheet_data) {
    fromOfflineFallback = true;
    values = project.sheet_data.values || (Array.isArray(project.sheet_data) ? project.sheet_data : []);
    notes = project.sheet_data.notes || [];
  }

  return { values, notes, range, sheetTitle, fromOfflineFallback };
}

/**
 * Faz o parse completo das linhas da folha para o Fiel de Armazém:
 * - Agrupa por cliente com todas as REFs/HF2
 * - Calcula totais de VOL, DISCHARGE (recebido), DELIVER (entregue)
 * - Calcula o semáforo financeiro rigoroso (Duty + Frete + Armazenagem) para bloqueio rígido na saída
 */
export function parseWarehouseSheet(rows, project) {
  if (!Array.isArray(rows) || rows.length < 2) {
    return { clients: [], headers: [], cols: {}, stats: { totalClients: 0, dischargedClients: 0, deliveredClients: 0, totalVol: 0, totalDischarged: 0, totalMissing: 0 } };
  }

  const headers = rows[0].map(h => String(h || '').trim());
  let noIdx = headers.findIndex(c => {
    const h = String(c || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    return h === 'NO' || h === 'N' || h === 'NUMERO' || h.startsWith('NO.') || h.startsWith('N.');
  });
  if (noIdx === -1) noIdx = 0;

  const cols = {
    no: noIdx,
    idCode: findCol(headers, ['ID CODE', 'CODE ID', 'ID']),
    name: findCol(headers, ['NAME', 'NOME', 'CLIENTE', 'CLIENT']),
    phone: findCol(headers, ['PHONE', 'TELEFONE', 'CELULAR', 'CONTACT', 'CONTACTO', 'TEL', 'MOBILE']),
    ref: findCol(headers, ['HF2', 'REF', 'REFERENCIA', 'ORDER NUMBER', 'ORDER NUM', 'ORDER', 'CONV', 'GUIA'], ['NO']),
    cargo: findCol(headers, ['CARGO', 'DESCRIPTION', 'DESCRICAO', 'GOODS', 'MERCADORIA', 'ITEMS', 'PRODUCT', 'ARTIGO']),
    pkgs: findCol(headers, ['PACKAGES', 'VOLUMES', 'QTIES', 'QTY', 'PKGS', 'CTNS', 'VOL', 'QUANTIDADE']),
    cbm: findCol(headers, ['CBM', 'M3'], ['UNIT', 'DUTY', 'FREIGHT', 'RATE']),
    discharge: findCol(headers, ['DISCHARGE', 'DESCARGA', 'DESCARREGADO', 'QTD REC', 'RECEBIDO']),
    deliver: findCol(headers, ['DELIVER', 'ENTREGA', 'ENTREGUE QTD', 'SAIDA']),
    deliveredStatus: findCol(headers, ['DELIVERED', 'ENTREGUE', 'STATUS ENTREGA', 'WAREHOUSE STATUS'], ['QTD']),
    confirmStatus: findCol(headers, ['STATUS', 'CONFIRMATION', 'CONFIRMACAO', 'CONFIRM'], ['DELIVER', 'WAREHOUSE', 'STORAGE', 'FREIGHT']),
    duty: findCol(headers, ['DUTY', 'TOTAL DUTY', 'IMPOSTO'], ['UNIT', 'RATE', 'PAID', 'BAL']),
    paid: findCol(headers, ['PAID', 'PAGO', 'VALOR PAGO'], ['FREIGHT', 'FRETE', 'STORAGE', 'ARMAZ']),
    balance: findCol(headers, ['BALANCE', 'SALDO', 'REMAINING', 'FALTA'], ['FREIGHT', 'FRETE', 'STORAGE', 'ARMAZ']),
    freight: findCol(headers, ['FREIGHT', 'FRETE', 'TOTAL FREIGHT'], ['PAID', 'PAGO', 'BAL', 'SALDO', 'RATE', 'UNIT']),
    freightPaid: findCol(headers, ['FREIGHT PAID', 'FRETE PAGO']),
    freightBal: findCol(headers, ['FREIGHT BALANCE', 'SALDO FRETE', 'FRETE SALDO']),
    storage: findCol(headers, ['STORAGE', 'ARMAZENAGEM', 'ARMAZ']),
    photo: findCol(headers, ['FOTO', 'FOTOS', 'PHOTO', 'PHOTOS', 'COMPROVATIVO ENTREGA']),
    obs: findCol(headers, ['OBS', 'OBSERVACOES', 'OBSERVATION', 'NOTES', 'NOTAS', 'REMARK'])
  };

  const grouped = new Map();
  let lastNo = '';
  let lastIdCode = '';
  let lastName = '';
  let lastPhone = '';

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;
    const rowStr = row.slice(0, 10).map(c => String(c || '').toUpperCase()).join(' ');
    if (rowStr.includes('TOTAL')) continue;

    let noVal = cols.no !== -1 ? String(row[cols.no] || '').trim().split('.')[0] : '';
    let idCode = cols.idCode !== -1 ? String(row[cols.idCode] || '').trim() : '';
    let name = cols.name !== -1 ? String(row[cols.name] || '').trim() : '';
    let phone = cols.phone !== -1 ? String(row[cols.phone] || '').trim() : '';

    if (noVal) lastNo = noVal; else noVal = lastNo;
    if (idCode) lastIdCode = idCode; else idCode = lastIdCode;
    if (name) { lastName = name; if (phone) lastPhone = phone; }
    else { name = lastName; if (!phone) phone = lastPhone; }

    const refVal = cols.ref !== -1 ? String(row[cols.ref] || '').trim() : '';
    const cargoVal = cols.cargo !== -1 ? String(row[cols.cargo] || '').trim() : '';
    const rawPkgs = cols.pkgs !== -1 ? String(row[cols.pkgs] || '').trim() : '';

    if (!idCode && !name && !cargoVal && !rawPkgs) continue;

    let volNum = parseNum(rawPkgs);
    if (volNum === 0 && cargoVal) {
      const m = cargoVal.match(/^(\d+)\s*[A-Za-z]/);
      if (m) volNum = parseInt(m[1], 10) || 0;
    }

    const cbmNum = cols.cbm !== -1 ? parseNum(row[cols.cbm]) : 0;
    const rawDisch = cols.discharge !== -1 ? String(row[cols.discharge] || '').trim() : '';
    const dischNum = rawDisch !== '' ? parseNum(rawDisch) : null;
    const rawDeliv = cols.deliver !== -1 ? String(row[cols.deliver] || '').trim() : '';
    const delivNum = rawDeliv !== '' ? parseNum(rawDeliv) : 0;
    const delivStatusTxt = cols.deliveredStatus !== -1 ? String(row[cols.deliveredStatus] || '').trim() : '';
    const confStatusTxt = cols.confirmStatus !== -1 ? String(row[cols.confirmStatus] || '').trim().toUpperCase() : '';
    const obsTxt = cols.obs !== -1 ? String(row[cols.obs] || '').trim() : '';
    const storageTxt = cols.storage !== -1 ? String(row[cols.storage] || '').trim().toUpperCase() : '';

    const dutyAmt = cols.duty !== -1 ? parseNum(row[cols.duty]) : 0;
    const paidAmt = cols.paid !== -1 ? parseNum(row[cols.paid]) : 0;
    const balAmt = cols.balance !== -1 ? parseNum(row[cols.balance]) : 0;
    const freightAmt = cols.freight !== -1 ? parseNum(row[cols.freight]) : 0;
    const freightPaidAmt = cols.freightPaid !== -1 ? parseNum(row[cols.freightPaid]) : 0;
    const freightBalAmt = cols.freightBal !== -1 ? parseNum(row[cols.freightBal]) : 0;

    const isRowDelivered =
      /ENTREGUE|DELIVERED|LEVANTA|SAID/i.test(delivStatusTxt) ||
      (volNum > 0 && delivNum >= volNum);

    const clientKey = `${(noVal || '').toUpperCase()}||${(idCode || '').toUpperCase()}||${(name || '').toUpperCase()}`;
    if (!grouped.has(clientKey)) {
      grouped.set(clientKey, {
        clientKey,
        no: noVal || String(grouped.size + 1),
        idCode: idCode || '-',
        name: name || 'Desconhecido',
        phone: phone || '',
        projectId: project.id,
        projectName: project.name,
        sheetId: project.sheetId || project.sheet_id || '',
        folderId: project.folderId || project.folder_id || '',
        items: [],
        totalVol: 0,
        totalCbm: 0,
        totalDischarged: 0,
        dischargedRowsCount: 0,
        totalDelivered: 0,
        dutyTotal: 0,
        paidTotal: 0,
        balanceTotal: 0,
        freightTotal: 0,
        freightPaidTotal: 0,
        freightBalTotal: 0,
        confirmStatuses: [],
        storageTags: []
      });
    }

    const group = grouped.get(clientKey);
    if (!group.phone && phone) group.phone = phone;

    group.items.push({
      rowIndex: i,       // 0-based na matriz `rows`
      rowNumber: i + 1,  // 1-based no Google Sheets
      ref: refVal || '-',
      cargo: cargoVal || '-',
      vol: volNum,
      cbm: cbmNum,
      dischargedQty: dischNum,
      deliveredQty: delivNum,
      isDelivered: isRowDelivered,
      deliveredStatusText: delivStatusTxt,
      confirmStatus: confStatusTxt,
      obs: obsTxt
    });

    group.totalVol += volNum;
    group.totalCbm += cbmNum;
    if (dischNum !== null) {
      group.totalDischarged += dischNum;
      group.dischargedRowsCount += 1;
    }
    group.totalDelivered += isRowDelivered ? (delivNum > 0 ? delivNum : volNum) : delivNum;
    group.dutyTotal += dutyAmt;
    group.paidTotal += paidAmt;
    group.balanceTotal += balAmt;
    group.freightTotal += freightAmt;
    group.freightPaidTotal += freightPaidAmt;
    group.freightBalTotal += freightBalAmt;
    if (confStatusTxt) group.confirmStatuses.push(confStatusTxt);
    if (storageTxt) group.storageTags.push(storageTxt);
  }

  let dischargedClients = 0;
  let deliveredClients = 0;
  let totalVol = 0;
  let totalDischarged = 0;
  let totalMissing = 0;

  const clients = Array.from(grouped.values()).map(g => {
    const allDischarged = g.items.length > 0 && g.dischargedRowsCount === g.items.length;
    const hasMissing = allDischarged && g.totalDischarged < g.totalVol;
    const allDelivered = g.items.length > 0 && g.items.every(it => it.isDelivered);
    const partialDelivered = !allDelivered && g.items.some(it => it.isDelivered || it.deliveredQty > 0);

    // Semáforo Financeiro (Bloqueio Rígido na Saída)
    const pendingReasons = [];
    const allConfirmed = g.confirmStatuses.length > 0 &&
      g.confirmStatuses.every(s => /CONFIRM|PAGO|PAID|OK|ISENT/i.test(s));

    const dutyPending = g.balanceTotal > 1
      ? g.balanceTotal
      : (allConfirmed ? 0 : Math.max(0, g.dutyTotal - g.paidTotal));
    if (dutyPending > 1) {
      pendingReasons.push(`Duty pendente (${Math.round(dutyPending).toLocaleString('pt-PT')} MZN)`);
    } else if (g.confirmStatuses.some(s => /SEM COMPROVATIVO|ERRADO|PARCIAL|AGUARDA/i.test(s)) && !allConfirmed) {
      pendingReasons.push('Confirmação de pagamento pendente');
    }

    const freightPending = g.freightBalTotal > 1
      ? g.freightBalTotal
      : Math.max(0, g.freightTotal - g.freightPaidTotal);
    if (freightPending > 1) {
      pendingReasons.push(`Frete pendente (${Math.round(freightPending).toLocaleString('pt-PT')} MZN)`);
    }

    // Verificar armazenagem (se houver data de descarga > 7 dias e não estiver marcada PAGA/ISENTA na folha)
    const dDate = project.dischargeDate || project.discharge_date || '';
    if (dDate && !allDelivered) {
      const m = String(dDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (m) {
        const start = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        const today = new Date();
        const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const days = Math.max(0, Math.floor((todayMid - start) / 86400000));
        const storageCleared = g.storageTags.some(t => /PAGO|PAID|ISENT|EXEMPT|OK|0/i.test(t));
        if (days > 7 && !storageCleared) {
          pendingReasons.push(`Armazenagem (${days}d desde descarga — confirmar pagamento/isenção)`);
        }
      }
    }

    const isCleared = pendingReasons.length === 0;

    if (allDischarged) dischargedClients += 1;
    if (allDelivered) deliveredClients += 1;
    totalVol += g.totalVol;
    totalDischarged += g.totalDischarged;
    if (hasMissing) totalMissing += Math.max(0, g.totalVol - g.totalDischarged);

    return {
      ...g,
      allDischarged,
      hasMissing,
      allDelivered,
      partialDelivered,
      paymentCheck: {
        isCleared,
        pendingReasons
      }
    };
  });

  return {
    clients,
    headers,
    cols,
    stats: {
      totalClients: clients.length,
      dischargedClients,
      deliveredClients,
      totalVol,
      totalDischarged,
      totalMissing
    }
  };
}

/**
 * Garante que a pasta do cliente existe no Google Drive do projeto e devolve o folderId.
 */
export async function ensureClientDriveFolder(rootFolderId, noValue, clientName, idCode = '') {
  const { apiBase } = await getAuthContext();
  if (!rootFolderId) throw new Error('Pasta do projeto no Google Drive não configurada.');

  const canonicalize = (str) => String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const cleanCode = String(noValue || '').split('.')[0].split(',')[0].trim();
  const idCodeNorm = canonicalize(idCode);
  const comNoNorm = canonicalize(`${cleanCode} ${clientName}`);
  const nomeNorm = canonicalize(clientName);

  const listRes = await fetch(`${apiBase}/api/google/drive/list`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folderId: rootFolderId })
  });

  if (listRes.ok) {
    const listData = await listRes.json();
    const folders = (listData || []).filter(f => f.mimeType === 'application/vnd.google-apps.folder');
    const existing =
      (idCodeNorm && folders.find(f => canonicalize(f.name) === idCodeNorm)) ||
      (comNoNorm && folders.find(f => canonicalize(f.name) === comNoNorm)) ||
      (nomeNorm && folders.find(f => canonicalize(f.name) === nomeNorm)) ||
      folders.find(f => {
        const fn = canonicalize(f.name);
        return (comNoNorm && fn.includes(comNoNorm)) || (idCodeNorm && fn.includes(idCodeNorm));
      });
    if (existing) return existing.id;
  }

  const newFolderName = cleanCode ? `${cleanCode} ${clientName}` : (clientName || idCode || 'Cliente');
  const createRes = await fetch(`${apiBase}/api/google/drive/create-folder`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newFolderName, parentId: rootFolderId })
  });
  if (!createRes.ok) throw new Error('Falha ao criar pasta do cliente no Google Drive.');
  const createData = await createRes.json();
  return createData.id;
}

/**
 * Faz upload de uma imagem/ficheiro (foto da entrega, foto de avaria ou assinatura SVG) para o Drive.
 * Envia parentId e name TAMBÉM na query string para máxima fiabilidade com multer no Android.
 */
export async function uploadFileToDrive(fileUri, fileName, mimeType, folderId) {
  const { apiBase, userName, user } = await getAuthContext();
  const qs = new URLSearchParams({
    parentId: String(folderId || ''),
    name: String(fileName || 'foto.jpg'),
    uploadedBy: String(userName || 'Armazem'),
    uploadedById: String(user?.id || '')
  }).toString();
  const targetUrl = `${apiBase}/api/google/drive/upload?${qs}`;

  // 1. Tentar upload via FormData nativo (mais fiável no React Native 0.86 / Android)
  try {
    const formData = new FormData();
    formData.append('parentId', String(folderId || ''));
    formData.append('name', String(fileName || 'foto.jpg'));
    formData.append('uploadedBy', String(userName || 'Armazem'));
    formData.append('file', {
      uri: fileUri,
      name: fileName || 'foto.jpg',
      type: mimeType || 'image/jpeg'
    });

    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: formData
    });

    if (res.ok) {
      const driveData = await res.json();
      const fileId = driveData.id || driveData.fileId;
      if (fileId) {
        return { fileId, url: `https://drive.google.com/open?id=${fileId}` };
      }
    }
  } catch (formErr) {
    console.warn('[MOBILE-UPLOAD] Fallback para uploadAsync:', formErr.message);
  }

  // 2. Fallback para expo-file-system uploadAsync (com query string garantida)
  const uploadTypeToUse = (typeof FileSystemUploadType !== 'undefined' && FileSystemUploadType.MULTIPART)
    ? FileSystemUploadType.MULTIPART
    : 1;

  const uploadRes = await uploadAsync(targetUrl, fileUri, {
    httpMethod: 'POST',
    uploadType: uploadTypeToUse,
    fieldName: 'file',
    mimeType: mimeType || 'image/jpeg',
    parameters: {
      parentId: String(folderId || ''),
      name: String(fileName || 'foto.jpg'),
      uploadedBy: String(userName || 'Armazem')
    }
  });

  if (uploadRes.status < 200 || uploadRes.status >= 300) {
    throw new Error(`Upload falhou (HTTP ${uploadRes.status}): ${String(uploadRes.body || '').slice(0, 140)}`);
  }

  const driveData = JSON.parse(uploadRes.body);
  const fileId = driveData.id || driveData.fileId;
  if (!fileId) throw new Error('Servidor não devolveu o ID do ficheiro no Drive.');
  return {
    fileId,
    url: `https://drive.google.com/open?id=${fileId}`
  };
}

/**
 * Lista todas as imagens já guardadas na pasta do cliente no Google Drive (para visualização no APK).
 */
export async function listClientDriveImages(rootFolderId, noValue, clientName, idCode = '') {
  const { apiBase } = await getAuthContext();
  if (!rootFolderId) return [];

  const canonicalize = (str) => String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  try {
    const cleanCode = String(noValue || '').split('.')[0].split(',')[0].trim();
    const idCodeNorm = canonicalize(idCode);
    const comNoNorm = canonicalize(`${cleanCode} ${clientName}`);
    const nomeNorm = canonicalize(clientName);

    const listRes = await fetch(`${apiBase}/api/google/drive/list`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderId: rootFolderId })
    });
    if (!listRes.ok) return [];
    const listData = await listRes.json();
    const folders = (listData || []).filter(f => f.mimeType === 'application/vnd.google-apps.folder');
    const folder =
      (idCodeNorm && folders.find(f => canonicalize(f.name) === idCodeNorm)) ||
      (comNoNorm && folders.find(f => canonicalize(f.name) === comNoNorm)) ||
      (nomeNorm && folders.find(f => canonicalize(f.name) === nomeNorm)) ||
      folders.find(f => {
        const fn = canonicalize(f.name);
        return (comNoNorm && fn.includes(comNoNorm)) || (idCodeNorm && fn.includes(idCodeNorm));
      });
    if (!folder) return [];

    const filesRes = await fetch(`${apiBase}/api/google/drive/list`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderId: folder.id })
    });
    if (!filesRes.ok) return [];
    const files = await filesRes.json();
    return (files || [])
      .filter(f => f.mimeType && f.mimeType.startsWith('image/') && !f.mimeType.includes('svg'))
      .map(f => ({
        id: f.id,
        name: f.name || 'Foto',
        uri: `${apiBase}/api/google/drive/file/${encodeURIComponent(f.id)}`
      }));
  } catch (err) {
    console.warn('[MOBILE-DRIVE-IMAGES] Erro ao listar fotos:', err.message);
    return [];
  }
}

/**
 * Grava alterações em lote no Google Sheets + atualiza confirm_projects.sheet_data no PocketBase
 * + emite evento SSE em confirm_events para atualizar o escritório em tempo real!
 */
export async function syncWarehouseUpdatesToBackend({
  project,
  sheetTitle,
  range,
  batchUpdates,
  updatedValues,
  notes = [],
  eventType = 'WAREHOUSE_UPDATE',
  eventPayload = {}
}) {
  const { token, pbUrl, apiBase, userName } = await getAuthContext();
  const spreadsheetId = project.sheetId || project.sheet_id || '';

  if (spreadsheetId && Array.isArray(batchUpdates) && batchUpdates.length > 0) {
    const res = await fetch(`${apiBase}/api/google/sheet/batch-update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        spreadsheetId,
        data: batchUpdates
      })
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Falha ao gravar no Google Sheets.');
    }
  }

  // Atualizar snapshot no PocketBase (dispara SSE no Web!)
  if (token && project.id && Array.isArray(updatedValues) && updatedValues.length > 0) {
    try {
      await fetch(`${pbUrl}/api/collections/confirm_projects/records/${encodeURIComponent(project.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          sheet_data: {
            values: updatedValues,
            notes,
            range: range || `${sheetTitle || 'Sheet1'}!A1:AZ1000`
          },
          last_sync: new Date().toISOString(),
          has_pending_sync: false
        })
      });
    } catch (e) {
      console.warn('[MOBILE-API] Aviso ao atualizar snapshot PB:', e.message);
    }
  }

  // Emitir evento em tempo real para confirm_events
  if (token && spreadsheetId) {
    try {
      await fetch(`${pbUrl}/api/collections/confirm_events/records`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          sheet_id: spreadsheetId,
          row_index: eventPayload.rowIndex || 0,
          type: eventType,
          user_name: userName,
          payload: eventPayload
        })
      });
    } catch (_) {}
  }
}

/**
 * Sincroniza o estado de saída ou descarga com as tabelas de Auditoria no PocketBase (se existir o registo).
 */
export async function syncAuditCollectionsFromMobile(project, client, patchFields) {
  const { token, pbUrl } = await getAuthContext();
  if (!token || !project?.sheetId) return;
  const collections = ['audit_warehouse_items', 'audit_system_warehouse'];

  for (const col of collections) {
    try {
      const filter = encodeURIComponent(`sheet_id="${project.sheetId}" && id_code="${client.idCode}"`);
      const res = await fetch(`${pbUrl}/api/collections/${col}/records?filter=${filter}&perPage=5`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) continue;
      const data = await res.json();
      for (const rec of (data.items || [])) {
        await fetch(`${pbUrl}/api/collections/${col}/records/${encodeURIComponent(rec.id)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify(patchFields)
        });
      }
    } catch (_) {}
  }
}
