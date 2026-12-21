#!/usr/bin/env node
/**
 * Verify a captured Wompi event without sending it to the webhook.
 *
 * Usage: WOMPI_ENV=sandbox WOMPI_EVENTS_SECRET=... node scripts/verify-wompi-event.mjs event.json [--tamper]
 * The event file is read locally and is never printed. The secret is never
 * printed. --tamper changes a signed transaction field before verification
 * and is useful for confirming that altered payloads fail.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const prefixes = { sandbox: 'test_events_', production: 'prod_events_' };
const [file, ...flags] = process.argv.slice(2);
const tamper = flags.includes('--tamper');
const unknownFlags = flags.filter((flag) => flag !== '--tamper');

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

if (!file || unknownFlags.length) {
  console.error('Uso: WOMPI_ENV=sandbox WOMPI_EVENTS_SECRET=... node scripts/verify-wompi-event.mjs event.json [--tamper]');
  process.exit(2);
}

const environment = process.env.WOMPI_ENV;
const secret = process.env.WOMPI_EVENTS_SECRET;
if (!prefixes[environment] || typeof secret !== 'string' || !secret.startsWith(prefixes[environment])) {
  fail('WOMPI_ENV o WOMPI_EVENTS_SECRET ausente, inválido o de otro ambiente.');
}

let event;
try {
  event = JSON.parse(await readFile(file, 'utf8'));
} catch {
  fail('No se pudo leer el evento JSON.');
}

if (tamper && event?.data?.transaction && typeof event.data.transaction === 'object') {
  event.data.transaction.status = `${event.data.transaction.status ?? ''} altered`;
}

const properties = event?.signature?.properties;
if (!Array.isArray(properties) || properties.length === 0 || properties.length > 64) {
  fail('El evento no tiene una lista válida de signature.properties.');
}
if (!Number.isSafeInteger(event.timestamp) || event.timestamp < 0) fail('El evento no tiene un timestamp válido.');

function resolveProperty(data, path) {
  if (typeof path !== 'string' || !path || path.length > 256) return undefined;
  const parts = path.split('.');
  if (parts.some((part) => !part || ['__proto__', 'prototype', 'constructor'].includes(part))) return undefined;
  let value = data;
  for (const part of parts) {
    if (value === null || typeof value !== 'object' || !Object.hasOwn(value, part)) return undefined;
    value = value[part];
  }
  return value === null || value === undefined || typeof value === 'object' ? undefined : String(value);
}

const values = properties.map((path) => resolveProperty(event.data, path));
if (values.some((value) => value === undefined)) fail('Una propiedad firmada no existe o no es un valor escalar.');

const expected = createHash('sha256')
  .update(`${values.join('')}${event.timestamp}${secret}`, 'utf8')
  .digest();
const supplied = event?.signature?.checksum;
if (typeof supplied !== 'string' || !/^[a-f\d]{64}$/i.test(supplied)) fail('El checksum del evento no tiene formato hexadecimal válido.');
const actual = Buffer.from(supplied, 'hex');
if (actual.length !== expected.length || !timingSafeEqual(expected, actual)) fail('El checksum no coincide: evento alterado o secreto/ambiente incorrecto.');

console.log(`✓ Evento auténtico (${environment}); tipo: ${typeof event.event === 'string' ? event.event : 'desconocido'}.`);
