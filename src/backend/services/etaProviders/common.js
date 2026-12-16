/**
 * Utilitários de normalização para respostas de diferentes Actors da Apify
 * Suporta:
 *  - PIL (muhammetakkurtt/pil-cargo-tracking-scraper): snake_case + '* YYYY-MM-DD' para datas estimadas + transhipments[]
 *  - CMA CGM (muhammetakkurtt/cma-cgm-cargo-tracking-scraper): formato DCSA (eventDateTime, eventClassifierCode PLN/ACT, transportCall, carrierSpecificData)
 *  - Fallback genérico para futuros armadores (MSC, Maersk, Messina, etc.)
 */

const MONTH_MAP = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
};

function cleanTrackingCode(raw) {
  return String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Extrai o código principal de tracking (BL, Booking ou Contentor) do campo `conhecimento`.
 */
function extractPrimaryTrackingNumber(conhecimento) {
  const raw = String(conhecimento || '').trim();
  if (!raw) return '';
  const parts = raw.split(/[,;/\n]+/).map(s => s.trim()).filter(Boolean);
  const first = parts[0] || raw;
  const stripped = first.replace(/^(B\/?L|BOOKING|BKG|CNTR|CONT\.?|CONTAINER|AWB)\s*[:#-]?\s*/i, '').trim();
  return stripped.toUpperCase();
}

/**
 * Converte múltiplos formatos de data para YYYY-MM-DD.
 * Trata prefixo '*' da PIL (ex.: "* 2026-12-11 00:00:00") e ignora "Information Not Available".
 */
function parseDateToYMD(raw) {
  if (!raw) return '';
  let str = String(raw).trim();
  if (!str || /not\s+available|n\/a|none|null/i.test(str)) return '';

  // Remover prefixo '*' ou '~' (usado pela PIL para datas estimadas)
  str = str.replace(/^[*~]+\s*/, '').trim();

  // ISO: 2026-12-22 ou 2026-12-22T09:00:00+02:00 ou 2026-12-22 00:00:00
  const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  // DD/MM/YYYY ou DD-MM-YYYY
  const dmy = str.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    return `${dmy[3]}-${mm}-${dd}`;
  }

  // DD MMM YYYY ou DD-MMM-YYYY
  const dMonY = str.match(/(\d{1,2})[\s-]+([A-Za-z]{3})[a-z]*[\s,-]+(\d{4})/);
  if (dMonY) {
    const mm = MONTH_MAP[dMonY[2].toLowerCase()];
    if (mm) return `${dMonY[3]}-${mm}-${dMonY[1].padStart(2, '0')}`;
  }

  // MMM DD, YYYY
  const monDY = str.match(/([A-Za-z]{3})[a-z]*[\s]+(\d{1,2})[\s,]+(\d{4})/);
  if (monDY) {
    const mm = MONTH_MAP[monDY[1].toLowerCase()];
    if (mm) return `${monDY[3]}-${mm}-${monDY[2].padStart(2, '0')}`;
  }

  const dt = new Date(str);
  if (!isNaN(dt.getTime()) && dt.getFullYear() >= 2020 && dt.getFullYear() <= 2035) {
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return '';
}

function getTodayYMD() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffDaysYMD(fromYmd, toYmd) {
  if (!fromYmd || !toYmd) return null;
  const a = new Date(`${fromYmd}T00:00:00Z`);
  const b = new Date(`${toYmd}T00:00:00Z`);
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return null;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

function pickFirstString(obj, keys) {
  if (!obj || typeof obj !== 'object') return '';
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && !isNaN(v)) return String(v);
  }
  return '';
}

/**
 * Recolhe e normaliza todos os eventos de um item devolvido por PIL, CMA CGM (DCSA) ou genérico.
 */
function collectEvents(item) {
  const rawList = [];
  if (Array.isArray(item?.events)) rawList.push(...item.events);
  if (Array.isArray(item?.milestones)) rawList.push(...item.milestones);
  if (Array.isArray(item?.timeline)) rawList.push(...item.timeline);
  if (Array.isArray(item?.movements)) rawList.push(...item.movements);
  if (Array.isArray(item?.history)) rawList.push(...item.history);
  if (Array.isArray(item?.containers)) {
    for (const c of item.containers) {
      if (Array.isArray(c?.events)) rawList.push(...c.events);
      if (Array.isArray(c?.milestones)) rawList.push(...c.milestones);
      if (Array.isArray(c?.movements)) rawList.push(...c.movements);
    }
  }

  const today = getTodayYMD();

  return rawList.map(ev => {
    const csd = ev?.carrierSpecificData || {};
    const tc = ev?.transportCall || {};
    const tcLoc = tc?.location || {};
    const tcVessel = tc?.vessel || {};

    // Descrição do evento (PIL: event_name | CMA DCSA: carrierSpecificData.internalEventLabel / transportEventTypeCode)
    const desc = pickFirstString(csd, ['internalEventLabel']) ||
      pickFirstString(ev, [
        'event_name', 'description', 'statusDescription', 'activity', 'move', 'action', 'name', 'title',
        'transportEventTypeCode', 'equipmentEventTypeCode', 'eventType', 'event'
      ]);

    const dateRaw = pickFirstString(ev, [
      'event_date', 'eventDateTime', 'date', 'eventDate', 'timestamp', 'dateTime',
      'actualDate', 'estimatedDate', 'eta', 'time'
    ]);
    const hasAsteriskEstimate = /^\s*[*~]/.test(dateRaw);
    const ymd = parseDateToYMD(dateRaw);

    // Localização (PIL: port_name | CMA DCSA: transportCall.location.locationName)
    const location = pickFirstString(ev, [
      'port_name', 'location', 'port', 'portName', 'place', 'city', 'terminal', 'facility'
    ]) || pickFirstString(tcLoc, ['locationName', 'UNLocationCode']) ||
      pickFirstString(tcLoc?.address, ['city', 'name']);

    const locationCode = pickFirstString(ev, ['port_code']) ||
      pickFirstString(tc, ['UNLocationCode']) ||
      pickFirstString(tcLoc, ['UNLocationCode']) ||
      pickFirstString(csd, ['internalLocationCode']);

    // Navio & Viagem (PIL: vessel/voyage | CMA DCSA: transportCall.vessel.vesselName)
    const vessel = pickFirstString(ev, ['vessel', 'vesselName', 'ship', 'shipName']) ||
      pickFirstString(tcVessel, ['vesselName']);
    const voyage = pickFirstString(ev, ['voyage', 'voyageNumber', 'voyageNo']) ||
      pickFirstString(tc, ['importVoyageNumber', 'exportVoyageNumber']) ||
      pickFirstString(csd, ['bookingExportVoyageReference']);

    // Classificador Actual vs Planned (PIL: '*' = Planned | CMA DCSA: eventClassifierCode 'ACT' vs 'PLN'/'EST')
    const statusRaw = pickFirstString(ev, ['eventClassifierCode', 'status', 'type', 'dateType']);
    const isPlanned = hasAsteriskEstimate ||
      /^(pln|est)$/i.test(statusRaw) ||
      /plan|estim|expect|forecast|sched/i.test(statusRaw) ||
      ev?.isEstimated === true || ev?.estimated === true || ev?.actual === false;

    const isActualExplicit = /^(act)$/i.test(statusRaw) ||
      /actual|comp|confirm|done|past/i.test(statusRaw) ||
      ev?.isActual === true || ev?.actual === true;

    const isActual = !isPlanned && (isActualExplicit || (Boolean(ymd) && ymd <= today));

    // Metadados DCSA úteis para identificar porto de destino (POD) e chegada/descarga
    const shipmentLocationType = String(csd?.shipmentLocationType || '').toUpperCase();
    const dcsaEventCode = String(ev?.transportEventTypeCode || ev?.equipmentEventTypeCode || csd?.internalEventCode || '').toUpperCase();

    return {
      desc,
      dateRaw,
      ymd,
      location,
      locationCode: locationCode.toUpperCase(),
      vessel,
      voyage,
      statusRaw,
      isActual,
      isPlanned,
      isPod: shipmentLocationType === 'POD',
      dcsaEventCode
    };
  }).filter(ev => ev.desc || ev.ymd);
}

/**
 * Normaliza um item bruto da Apify (PIL, CMA CGM, etc.) para o formato único do módulo ETA.
 */
function normalizeApifyTrackingItem(item, providerName) {
  if (!item || typeof item !== 'object') return null;

  const queryRef = cleanTrackingCode(pickFirstString(item, [
    'tracking_number', 'trackingNumber', 'query', 'searchNumber', 'reference',
    'container_refnum', 'ref_number', 'blNumber', 'billOfLading', 'bookingNumber',
    'containerNumber', 'container_number', 'number'
  ]));

  // Detetar erros / NOT_FOUND devolvidos pelo Actor
  const rawStatus = pickFirstString(item, ['status', 'shipmentStatus', 'currentStatus', 'state']);
  const rawError = pickFirstString(item, ['error', 'errorMessage', 'message']);
  const isNotFound = /not[_\s-]?found|no[_\s-]?data|invalid/i.test(rawStatus) ||
    /not[_\s-]?found|no[_\s-]?results|no[_\s-]?tracking/i.test(rawError) ||
    item.found === false;

  if (isNotFound) {
    return {
      queryRef,
      provider: providerName,
      found: false,
      error: rawError || rawStatus || 'Registo não encontrado no armador'
    };
  }

  const events = collectEvents(item);
  const datedEvents = events.filter(e => e.ymd).sort((a, b) => a.ymd.localeCompare(b.ymd));

  // Porto de destino (PIL: place_of_delivery / nextLocation.port_name | CMA DCSA: evento com isPod | Genérico: portOfDischarge/destination)
  const podEvent = datedEvents.find(e => e.isPod) || events.find(e => e.isPod);
  const nextLoc = item?.nextLocation && typeof item.nextLocation === 'object' ? item.nextLocation : null;
  const pod = pickFirstString(item, [
    'place_of_delivery', 'portOfDischarge', 'pod', 'destinationPort', 'destination', 'finalDestination', 'dischargePort', 'deliveryPlace'
  ]) || pickFirstString(nextLoc, ['port_name', 'portName', 'location']) || (podEvent?.location || '');
  const podCode = pickFirstString(item, ['place_of_delivery_code', 'podCode']).toUpperCase() ||
    pickFirstString(nextLoc, ['port_code', 'portCode']).toUpperCase() ||
    (podEvent?.locationCode || '');

  const containerNumber = pickFirstString(item, [
    'container_refnum', 'containerNumber', 'container_number', 'containerNo', 'equipmentNumber'
  ]) || (Array.isArray(item.containers) && item.containers[0] ? pickFirstString(item.containers[0], ['containerNumber', 'number', 'id']) : '');

  // 1. Prioridade máxima: nextLocation.date (ex.: API própria da PIL), seguido de campos diretos de topo
  let eta = parseDateToYMD(pickFirstString(nextLoc, ['date', 'eta', 'arrivalDate'])) ||
    parseDateToYMD(pickFirstString(item, [
      'eta', 'podEta', 'estimatedArrival', 'estimatedArrivalDate', 'arrivalDate',
      'finalEta', 'destinationEta', 'expectedArrival', 'dischargeDate'
    ]));

  const podUpper = pod.toUpperCase();
  const isDestinationEvent = (ev) => {
    if (ev.isPod) return true;
    if (podCode && ev.locationCode && ev.locationCode === podCode) return true;
    const loc = ev.location.toUpperCase();
    if (podUpper && loc && (loc.includes(podUpper.split(',')[0].trim()) || podUpper.includes(loc.split(',')[0].trim()))) {
      return true;
    }
    return /maputo|beira|nacala|mzmpm|mzbei|mzmnc/i.test(`${loc} ${ev.locationCode}`);
  };
  const isArrivalOrDischargeEvent = (ev) =>
    /^(ARRI|DISC|PVA|AVA|DIS)$/i.test(ev.dcsaEventCode) ||
    /arriv|discharg|unload|berth|pod|final\s+dest|deliver|gate\s*out/i.test(ev.desc);

  // 2. Procurar ETA nos eventos (prioridade: evento de chegada/descarga no POD)
  if (!eta && datedEvents.length > 0) {
    // Preferir evento de chegada/descarga no destino (se houver planeado/estimado mais recente, usa esse; senão o último real)
    const destArrivalPlanned = [...datedEvents].reverse().find(ev => isDestinationEvent(ev) && isArrivalOrDischargeEvent(ev) && ev.isPlanned);
    const destArrivalAny = [...datedEvents].reverse().find(ev => isDestinationEvent(ev) && isArrivalOrDischargeEvent(ev));
    const anyArrival = [...datedEvents].reverse().find(ev => isArrivalOrDischargeEvent(ev));
    const lastPlanned = [...datedEvents].reverse().find(ev => ev.isPlanned);

    if (destArrivalPlanned) eta = destArrivalPlanned.ymd;
    else if (destArrivalAny) eta = destArrivalAny.ymd;
    else if (anyArrival) eta = anyArrival.ymd;
    else if (lastPlanned) eta = lastPlanned.ymd;
  }

  // 3. Fallback PIL transhipments[] (último leg -> next_port_arrival)
  const transhipments = Array.isArray(item?.transhipments) ? item.transhipments : [];
  const lastLeg = transhipments.length > 0 ? transhipments[transhipments.length - 1] : null;
  if (!eta && lastLeg) {
    eta = parseDateToYMD(lastLeg.next_port_arrival || lastLeg.estimated_arrival);
  }

  // 4. Detetar se o navio já atracou / contentor já descarregou no destino (APENAS eventos ACTUAL, nunca planeados!)
  const arrivedByStatus = /discharg|arrived|delivered|gate\s*out|empty\s*return|ready\s*for\s*pick/i.test(rawStatus);
  const arrivedEvent = [...datedEvents].reverse().find(ev =>
    ev.isActual && (
      (isDestinationEvent(ev) && isArrivalOrDischargeEvent(ev)) ||
      /discharged\s+at\s+final|empty\s+return|gate\s*out\s*from\s*i\/b|delivered/i.test(ev.desc)
    )
  );
  const arrived = Boolean(arrivedByStatus || arrivedEvent);

  // 5. Navio, Viagem e Último Evento Real
  const lastActualEvent = [...datedEvents].reverse().find(ev => ev.isActual) || datedEvents[datedEvents.length - 1] || null;
  const vessel = pickFirstString(item, ['vessel', 'vesselName', 'currentVessel', 'shipName']) ||
    [...datedEvents].reverse().find(e => e.vessel)?.vessel ||
    pickFirstString(lastLeg, ['vessel']) || '';
  const voyage = pickFirstString(item, ['voyage', 'voyageNumber', 'currentVoyage']) ||
    [...datedEvents].reverse().find(e => e.voyage)?.voyage ||
    pickFirstString(lastLeg, ['voyage']) || '';

  const lastEventText = lastActualEvent
    ? [lastActualEvent.desc, lastActualEvent.location, lastActualEvent.ymd].filter(Boolean).join(' • ')
    : rawStatus || '';

  return {
    queryRef,
    provider: providerName,
    found: true,
    eta,
    vessel,
    voyage,
    portOfDischarge: pod,
    containerNumber,
    carrierStatus: rawStatus || (lastActualEvent?.desc || ''),
    lastEvent: lastEventText,
    lastLocation: lastActualEvent?.location || '',
    arrived,
    arrivedEvent: arrivedEvent ? `${arrivedEvent.desc}${arrivedEvent.location ? ` (${arrivedEvent.location})` : ''} — ${arrivedEvent.ymd}` : '',
    error: null
  };
}

module.exports = {
  cleanTrackingCode,
  extractPrimaryTrackingNumber,
  parseDateToYMD,
  getTodayYMD,
  diffDaysYMD,
  normalizeApifyTrackingItem
};
