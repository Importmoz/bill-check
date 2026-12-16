const https = require('https');
const fetch = require('node-fetch');

const APIFY_BASE_URL = 'https://api.apify.com/v2';
const ipv4HttpsAgent = new https.Agent({ keepAlive: true, family: 4 });

function getApifyToken() {
  return String(process.env.APIFY_TOKEN || '').trim();
}

function isApifyConfigured() {
  return Boolean(getApifyToken());
}

/**
 * Converte 'owner/actor-name' para 'owner~actor-name' exigido pela API REST v2 da Apify.
 */
function encodeActorId(actorId) {
  const clean = String(actorId || '').trim();
  if (!clean) throw new Error('Actor ID da Apify não configurado.');
  return clean.includes('/') ? clean.replace('/', '~') : clean;
}

/**
 * Executa um Actor da Apify de forma síncrona e devolve diretamente os itens do dataset.
 * @param {string} actorId Ex.: 'muhammetakkurtt/pil-cargo-tracking-scraper'
 * @param {object} input Payload JSON enviado ao Actor
 * @param {{ timeoutSecs?: number, memoryMbytes?: number }} options
 * @returns {Promise<Array<object>>}
 */
async function runApifyActorSync(actorId, input, { timeoutSecs = 120, memoryMbytes = null } = {}) {
  const token = getApifyToken();
  if (!token) {
    throw new Error('APIFY_TOKEN não está configurado no ficheiro .env do servidor.');
  }

  const encodedId = encodeActorId(actorId);
  const params = new URLSearchParams({
    token,
    timeout: String(timeoutSecs),
    format: 'json',
    clean: 'true'
  });
  if (memoryMbytes) {
    params.set('memory', String(memoryMbytes));
  }

  const url = `${APIFY_BASE_URL}/acts/${encodedId}/run-sync-get-dataset-items?${params.toString()}`;
  const controller = new AbortController();
  const abortMs = (timeoutSecs + 25) * 1000;
  const timeoutId = setTimeout(() => controller.abort(), abortMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      agent: ipv4HttpsAgent,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(input || {})
    });

    const text = await response.text();
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : [];
    } catch (_) {
      parsed = null;
    }

    if (!response.ok) {
      const errMsg = parsed?.error?.message || parsed?.message || text?.slice(0, 300) || `HTTP ${response.status}`;
      throw new Error(`Apify (${actorId}) falhou [HTTP ${response.status}]: ${errMsg}`);
    }

    return Array.isArray(parsed) ? parsed : (parsed ? [parsed] : []);
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(`Tempo limite excedido ao aguardar resposta da Apify (${actorId}).`);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

module.exports = {
  getApifyToken,
  isApifyConfigured,
  encodeActorId,
  runApifyActorSync
};
