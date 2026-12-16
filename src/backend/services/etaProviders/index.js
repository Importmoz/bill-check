const http = require('http');
const https = require('https');
const fetch = require('node-fetch');
const { runApifyActorSync, isApifyConfigured } = require('../apifyClient');
const { cleanTrackingCode, normalizeApifyTrackingItem } = require('./common');

const ipv4HttpAgent = new http.Agent({ keepAlive: true, family: 4 });
const ipv4HttpsAgent = new https.Agent({ keepAlive: true, family: 4 });

const DEFAULT_PIL_CUSTOM_API_URL = 'http://mlmcleaipxrvpkjrqr1bq66u.144.91.110.199.sslip.io';

function getPilCustomApiUrl() {
  return String(process.env.PIL_CUSTOM_API_URL || DEFAULT_PIL_CUSTOM_API_URL).trim().replace(/\/+$/, '');
}

async function runCustomTrackingApi(baseUrl, trackingNumbers, { apiKey = '', timeoutSecs = 120 } = {}) {
  const url = `${baseUrl}/track`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutSecs * 1000);
  try {
    const headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    };
    if (apiKey) headers['x-api-key'] = apiKey;

    const response = await fetch(url, {
      method: 'POST',
      agent: url.startsWith('https:') ? ipv4HttpsAgent : ipv4HttpAgent,
      signal: controller.signal,
      headers,
      body: JSON.stringify({ trackingNumbers })
    });

    const text = await response.text();
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : [];
    } catch (_) {
      parsed = null;
    }

    if (!response.ok) {
      const errMsg = parsed?.detail || parsed?.error || parsed?.message || text?.slice(0, 250) || `HTTP ${response.status}`;
      throw new Error(`API própria (${baseUrl}) falhou [HTTP ${response.status}]: ${errMsg}`);
    }

    return Array.isArray(parsed) ? parsed : (parsed ? [parsed] : []);
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(`Tempo limite excedido ao consultar API própria (${baseUrl}).`);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Registo modular de Providers de Rastreamento (API própria + Apify).
 * Para adicionar novos agentes no futuro (MSC, Maersk, Messina, etc.),
 * basta acrescentar um bloco neste array ou definir o respetivo Actor ID no .env.
 */
const ETA_PROVIDERS = [
  {
    key: 'PIL',
    label: 'PIL',
    getCustomApiUrl: () => getPilCustomApiUrl(),
    getCustomApiKey: () => String(process.env.PIL_CUSTOM_API_KEY || '').trim(),
    getActorId: () => process.env.APIFY_ACTOR_PIL || 'muhammetakkurtt/pil-cargo-tracking-scraper',
    matchAgent: (agente) => /\bPIL\b/i.test(String(agente || '')),
    buildInput: (trackingNumbers) => ({
      trackingNumbers
    })
  },
  {
    key: 'CMA_CGM',
    label: 'CMA CGM',
    getActorId: () => process.env.APIFY_ACTOR_CMA || 'muhammetakkurtt/cma-cgm-cargo-tracking-scraper',
    matchAgent: (agente) => /\bCMA\b|CMA\s*CGM/i.test(String(agente || '')),
    buildInput: (trackingNumbers) => ({
      trackingNumbers
    })
  },
  {
    key: 'ESL',
    label: 'ESL',
    getActorId: () => process.env.APIFY_ACTOR_ESL || 'muhammetakkurtt/esl-cargo-tracking-scraper',
    matchAgent: (agente) => /\bESL\b|EMIRATES\s*SHIPPING/i.test(String(agente || '')),
    buildInput: (trackingNumbers) => ({
      trackingNumbers
    })
  }
];

// Extensão opcional via variáveis de ambiente para outros armadores da Apify
if (process.env.APIFY_ACTOR_MSC) {
  ETA_PROVIDERS.push({
    key: 'MSC',
    label: 'MSC',
    getActorId: () => process.env.APIFY_ACTOR_MSC,
    matchAgent: (agente) => /\bMSC\b/i.test(String(agente || '')),
    buildInput: (trackingNumbers) => ({ trackingNumbers })
  });
}

if (process.env.APIFY_ACTOR_MAERSK) {
  ETA_PROVIDERS.push({
    key: 'MAERSK',
    label: 'MAERSK',
    getActorId: () => process.env.APIFY_ACTOR_MAERSK,
    matchAgent: (agente) => /MAERSK/i.test(String(agente || '')),
    buildInput: (trackingNumbers) => ({ trackingNumbers })
  });
}

function resolveProviderForAgent(agente) {
  return ETA_PROVIDERS.find(p => p.matchAgent(agente)) || null;
}

function isProviderConfigured(provider) {
  if (!provider) return false;
  const customUrl = typeof provider.getCustomApiUrl === 'function' ? provider.getCustomApiUrl() : '';
  return Boolean(customUrl) || isApifyConfigured();
}

function isAnyProviderConfigured() {
  return ETA_PROVIDERS.some(isProviderConfigured);
}

function getConfiguredProvidersInfo() {
  return ETA_PROVIDERS.map(p => {
    const customUrl = typeof p.getCustomApiUrl === 'function' ? p.getCustomApiUrl() : '';
    return {
      key: p.key,
      label: p.label,
      mode: customUrl ? 'custom-api' : 'apify',
      customApiUrl: customUrl || null,
      actorId: p.getActorId()
    };
  });
}

/**
 * Consulta um lote de trackingNumbers num provider específico (API própria prioritária, com fallback opcional para Apify)
 * e devolve um Map<cleanTrackingCode, NormalizedTrackingResult>.
 */
async function fetchBatchFromProvider(provider, trackingNumbers, { timeoutSecs = 150 } = {}) {
  const uniqueCodes = [...new Set(trackingNumbers.map(cleanTrackingCode).filter(Boolean))];
  const resultsMap = new Map();
  if (uniqueCodes.length === 0) return resultsMap;

  let rawItems = [];
  const customUrl = typeof provider.getCustomApiUrl === 'function' ? provider.getCustomApiUrl() : '';

  if (customUrl) {
    try {
      const apiKey = typeof provider.getCustomApiKey === 'function' ? provider.getCustomApiKey() : '';
      console.log(`[ETA-PROVIDER][${provider.label}] Usando API própria (${customUrl}) para ${uniqueCodes.length} código(s)...`);
      rawItems = await runCustomTrackingApi(customUrl, uniqueCodes, { apiKey, timeoutSecs });
    } catch (customErr) {
      const allowFallback = String(process.env.PIL_FALLBACK_APIFY || 'true').toLowerCase() !== 'false';
      if (allowFallback && isApifyConfigured()) {
        console.warn(`[ETA-PROVIDER][${provider.label}] API própria falhou (${customErr.message}). A usar fallback Apify...`);
        const actorId = provider.getActorId();
        rawItems = await runApifyActorSync(actorId, provider.buildInput(uniqueCodes), { timeoutSecs });
      } else {
        throw customErr;
      }
    }
  } else {
    const actorId = provider.getActorId();
    const input = provider.buildInput(uniqueCodes);
    rawItems = await runApifyActorSync(actorId, input, { timeoutSecs });
  }

  for (const item of rawItems) {
    const normalized = normalizeApifyTrackingItem(item, provider.label);
    if (!normalized) continue;

    // Mapear pelo queryRef retornado; se vier vazio mas só pedimos 1 código, associa a esse código
    let matchKey = normalized.queryRef;
    if (!matchKey && uniqueCodes.length === 1) {
      matchKey = uniqueCodes[0];
      normalized.queryRef = matchKey;
    }

    // Tentar correspondência flexível (ex.: BL com/sem prefixo)
    if (matchKey && !uniqueCodes.includes(matchKey)) {
      const fuzzy = uniqueCodes.find(c => matchKey.includes(c) || c.includes(matchKey));
      if (fuzzy) matchKey = fuzzy;
    }

    if (matchKey) {
      // Se já houver um resultado encontrado para esta chave, não sobrescreve com not-found
      const prev = resultsMap.get(matchKey);
      if (!prev || (!prev.found && normalized.found) || (normalized.eta && !prev.eta)) {
        resultsMap.set(matchKey, normalized);
      }
    }
  }

  return resultsMap;
}

module.exports = {
  ETA_PROVIDERS,
  resolveProviderForAgent,
  isProviderConfigured,
  isAnyProviderConfigured,
  getConfiguredProvidersInfo,
  fetchBatchFromProvider
};
