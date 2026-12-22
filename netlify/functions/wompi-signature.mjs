import { createHash, randomBytes } from 'node:crypto';

const ENVIRONMENTS = {
  sandbox: {
    api: 'https://sandbox.wompi.co/v1',
    publicPrefix: 'pub_test_',
    secretPrefix: 'test_integrity_',
  },
  production: {
    api: 'https://production.wompi.co/v1',
    publicPrefix: 'pub_prod_',
    secretPrefix: 'prod_integrity_',
  },
};

// Mirror [params.wompi].amounts in config.toml; reject client-modified prices.
const ALLOWED_AMOUNTS_COP = new Set([5000, 10000, 15000]);
const MAX_BODY_BYTES = 4096;
const MAX_POST_LENGTH = 180;

function response(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function safePost(value) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_POST_LENGTH);
}

function envConfig() {
  const environment = process.env.WOMPI_ENV;
  const selected = ENVIRONMENTS[environment];
  const publicKey = process.env.WOMPI_PUB_KEY;
  const integritySecret = process.env.WOMPI_INTEGRITY_SECRET;

  if (!selected || !publicKey?.startsWith(selected.publicPrefix) || !integritySecret?.startsWith(selected.secretPrefix)) {
    return null;
  }

  return { environment, selected, publicKey, integritySecret };
}

async function merchantInfo(api, publicKey) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 8000);
  try {
    const result = await fetch(`${api}/merchants/info`, {
      headers: { 'x-merchant-public-key': publicKey, accept: 'application/json' },
      signal: abort.signal,
    });
    if (!result.ok) throw new Error('merchant lookup failed');
    return await result.json();
  } finally {
    clearTimeout(timer);
  }
}

function acceptanceDocuments(info) {
  const data = info?.data;
  const acceptance = data?.presigned_acceptance;
  const personalData = data?.presigned_personal_data_auth;
  if (!acceptance?.acceptance_token || !personalData?.acceptance_token) {
    throw new Error('merchant acceptance data unavailable');
  }

  function officialDocumentUrl(value) {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || !/(^|\.)wompi\.(co|com)$/.test(url.hostname)) return '';
      return url.toString();
    } catch {
      return '';
    }
  }

  const termsUrl = officialDocumentUrl(acceptance.permalink);
  const personalDataUrl = officialDocumentUrl(personalData.permalink);
  if (!termsUrl || !personalDataUrl) throw new Error('merchant document URL unavailable');

  return {
    termsUrl,
    personalDataUrl,
  };
}

function redirectUrl() {
  const configured = process.env.DEPLOY_PRIME_URL || process.env.URL || 'https://blog.suabochica.com';
  const url = new URL(configured);
  const localHttp = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !localHttp) throw new Error('site URL must use HTTPS');
  return `${url.origin}/gracias`;
}

export default async function handler(request) {
  if (request.method !== 'POST') return response(405, { error: 'method_not_allowed' }, { allow: 'POST' });

  const config = envConfig();
  if (!config) return response(503, { error: 'payment_unavailable' });

  const body = await request.text();
  if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) {
    return response(413, { error: 'request_too_large' });
  }

  let input;
  try {
    input = JSON.parse(body || '');
  } catch {
    return response(400, { error: 'invalid_request' });
  }

  const post = safePost(input?.post);
  const amount = input?.amount;
  if (
    !post || typeof input?.post !== 'string' || input.post.length > MAX_POST_LENGTH ||
    !Number.isSafeInteger(amount) || !ALLOWED_AMOUNTS_COP.has(amount) ||
    input?.currency !== 'COP' || input?.environment !== config.environment ||
    input?.consents?.terms !== true || input?.consents?.personalData !== true
  ) return response(400, { error: 'invalid_request' });

  const amountInCents = amount * 100;
  const reference = `blog-${post}-${Date.now().toString(36)}-${randomBytes(8).toString('hex')}`;
  const signature = createHash('sha256')
    .update(`${reference}${amountInCents}COP${config.integritySecret}`, 'utf8')
    .digest('hex');

  try {
    const info = await merchantInfo(config.selected.api, config.publicKey);
    const documents = acceptanceDocuments(info);
    return response(200, {
      publicKey: config.publicKey,
      currency: 'COP',
      amountInCents,
      reference,
      signature,
      redirectUrl: redirectUrl(),
      ...documents,
    });
  } catch {
    return response(502, { error: 'payment_unavailable' });
  }
}

export const config = { path: '/api/wompi/signature' };
