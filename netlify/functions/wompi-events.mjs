import { createHash, timingSafeEqual } from 'node:crypto';

const MAX_BODY_BYTES = 64 * 1024;
const MAX_PROPERTIES = 64;
const EVENT_SECRET_PREFIXES = {
  sandbox: 'test_events_',
  production: 'prod_events_',
};

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

function eventConfig() {
  const environment = process.env.WOMPI_ENV;
  const secret = process.env.WOMPI_EVENTS_SECRET;
  const prefix = EVENT_SECRET_PREFIXES[environment];
  if (!prefix || typeof secret !== 'string' || !secret.startsWith(prefix)) return null;
  return { environment, secret };
}

function propertyValue(data, path) {
  if (typeof path !== 'string' || !path || path.length > 256) return undefined;
  const parts = path.split('.');
  if (parts.some((part) => !part || part === '__proto__' || part === 'prototype' || part === 'constructor')) {
    return undefined;
  }

  let value = data;
  for (const part of parts) {
    if (value === null || typeof value !== 'object' || !Object.hasOwn(value, part)) return undefined;
    value = value[part];
  }
  if (value === null || value === undefined || typeof value === 'object') return undefined;
  return String(value);
}

function expectedChecksum(event, secret) {
  const properties = event?.signature?.properties;
  if (!Array.isArray(properties) || properties.length === 0 || properties.length > MAX_PROPERTIES) return '';
  if (!Number.isSafeInteger(event?.timestamp) || event.timestamp < 0) return '';

  const values = [];
  for (const path of properties) {
    const value = propertyValue(event.data, path);
    if (value === undefined) return '';
    values.push(value);
  }

  return createHash('sha256')
    .update(`${values.join('')}${event.timestamp}${secret}`, 'utf8')
    .digest('hex')
    .toUpperCase();
}

function checksumsMatch(expected, supplied) {
  if (typeof supplied !== 'string' || !/^[a-f\d]{64}$/i.test(supplied)) return false;
  const expectedBytes = Buffer.from(expected, 'hex');
  const suppliedBytes = Buffer.from(supplied, 'hex');
  return expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes);
}

function transactionLog(event, environment) {
  const transaction = event.data?.transaction;
  if (!transaction || typeof transaction !== 'object' || Array.isArray(transaction)) return null;
  const { id, amount_in_cents: amountInCents, reference, status } = transaction;
  if (
    typeof id !== 'string' || !id || id.length > 200 ||
    !Number.isSafeInteger(amountInCents) || amountInCents < 0 ||
    typeof reference !== 'string' || !reference || reference.length > 300 ||
    typeof status !== 'string' || !status || status.length > 64
  ) return null;

  return {
    event: 'wompi.transaction.updated',
    transactionId: id,
    amountInCents,
    reference,
    status,
    eventTimestamp: event.timestamp,
    environment,
  };
}

export default async function handler(request) {
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const config = eventConfig();
  if (!config) return json(503, { error: 'webhook_unavailable' });

  const body = await request.text();
  if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) return json(413, { error: 'request_too_large' });

  let event;
  try {
    event = JSON.parse(body || '');
  } catch {
    return json(400, { error: 'invalid_event' });
  }

  const expected = expectedChecksum(event, config.secret);
  const bodyChecksum = event?.signature?.checksum;
  const headerChecksum = request.headers.get('x-event-checksum');
  if (!expected || !checksumsMatch(expected, bodyChecksum) || (headerChecksum && !checksumsMatch(expected, headerChecksum))) {
    return json(401, { error: 'invalid_signature' });
  }

  if (event.event !== 'transaction.updated') return json(200, { received: true, ignored: true });

  const logEntry = transactionLog(event, config.environment);
  if (!logEntry) return json(400, { error: 'invalid_transaction_event' });
  console.info(JSON.stringify(logEntry));
  return json(200, { received: true });
}

export const config = { path: '/api/wompi/events' };
