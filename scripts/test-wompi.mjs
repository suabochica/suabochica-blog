/** Run the Wompi transaction and webhook checks without calling Wompi. */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import transactionHandler from '../netlify/functions/wompi-transaction.mjs';
import eventsHandler from '../netlify/functions/wompi-events.mjs';

const transactionTestEnv = Object.fromEntries(
  ['WOMPI_ENV', 'WOMPI_PRV_KEY', 'WOMPI_PUB_KEY', 'WOMPI_INTEGRITY_SECRET', 'WOMPI_EVENTS_SECRET']
    .map((name) => [name, process.env[name]])
);
const transactionTest = spawnSync(process.execPath, ['scripts/test-wompi-transaction.mjs'], { stdio: 'inherit' });
if (transactionTest.status !== 0) process.exit(transactionTest.status ?? 1);
for (const [name, value] of Object.entries(transactionTestEnv)) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

let failures = 0;
function check(name, condition, detail = '') {
  if (condition) console.log(`  ✓ ${name}`);
  else {
    failures += 1;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

const eventSecret = 'test_events_story7_local_fixture';
process.env.WOMPI_ENV = 'sandbox';
process.env.WOMPI_EVENTS_SECRET = eventSecret;
process.env.WOMPI_PRV_KEY = 'prv_test_story7_local_fixture';

const timestamp = 1797619200;
const properties = ['transaction.id', 'transaction.status', 'transaction.amount_in_cents', 'transaction.reference'];
const transaction = {
  id: 'txn_story7_fixture',
  status: 'APPROVED',
  amount_in_cents: 500000,
  reference: 'blog-prueba-sandbox-story-7',
};

function signedEvent(status = 'APPROVED') {
  const data = { transaction: { ...transaction, status } };
  const values = properties.map((path) => path.split('.').reduce((value, part) => value?.[part], data));
  const checksum = createHash('sha256')
    .update(`${values.join('')}${timestamp}${eventSecret}`, 'utf8')
    .digest('hex')
    .toUpperCase();
  return {
    event: 'transaction.updated',
    data,
    environment: 'test',
    signature: { properties, checksum },
    timestamp,
  };
}

function postEvent(event, headers = {}) {
  return new Request('https://blog.suabochica.com/api/wompi/events', {
    method: 'POST', headers, body: JSON.stringify(event),
  });
}

console.log('\n▸ Webhook simulado y verificación de eventos capturados');
const logs = [];
const originalInfo = console.info;
const originalFetch = globalThis.fetch;
console.info = (line) => logs.push(JSON.parse(line));

try {
  for (const [status, verdict] of [['APPROVED', 'approved'], ['DECLINED', 'rejected'], ['ERROR', 'rejected']]) {
    globalThis.fetch = async () => json({ data: { ...transaction, status, currency: 'COP' } });
    const response = await transactionHandler(new Request(`https://blog.suabochica.com/api/wompi/transaction?id=${transaction.id}`));
    const body = await response.json();
    check(`consulta de resultado ${status} → ${verdict}`, response.status === 200 && body.verdict === verdict,
      `${response.status} ${body.verdict}`);
  }

  const approvedEvent = signedEvent('APPROVED');
  const approved = await eventsHandler(postEvent(approvedEvent));
  const altered = signedEvent('APPROVED');
  altered.data.transaction.status = 'DECLINED';
  const tampered = await eventsHandler(postEvent(altered));
  const declined = await eventsHandler(postEvent(signedEvent('DECLINED')));
  const errored = await eventsHandler(postEvent(signedEvent('ERROR')));
  check('checksum genuino aceptado', approved.status === 200, String(approved.status));
  check('evento alterado rechazado', tampered.status === 401, String(tampered.status));
  check('eventos declined y error aceptados', declined.status === 200 && errored.status === 200);
  check('log contiene centavos, referencia, estado, timestamp y ambiente',
    logs.length === 3 && logs[0].amountInCents === 500000 &&
      logs[0].reference === transaction.reference && logs[0].status === 'APPROVED' &&
      logs[0].eventTimestamp === timestamp && logs[0].environment === 'sandbox');
  check('el evento alterado nunca se registra', logs.length === 3 && logs.every((line) => line.status !== 'altered'));

  const otherType = { ...signedEvent(), event: 'nequi_token.updated' };
  const otherTypeResponse = await eventsHandler(postEvent(otherType));
  check('evento válido de otro tipo aceptado sin registro', otherTypeResponse.status === 200 && logs.length === 3);

  const tmp = await mkdtemp(join(tmpdir(), 'wompi-story7-'));
  try {
    const goodPath = join(tmp, 'captured-event.json');
    const badPath = join(tmp, 'altered-event.json');
    await writeFile(goodPath, JSON.stringify(signedEvent('APPROVED')));
    const bad = signedEvent('APPROVED');
    bad.data.transaction.amount_in_cents += 100;
    await writeFile(badPath, JSON.stringify(bad));

    const cliEnv = { ...process.env, WOMPI_ENV: 'sandbox', WOMPI_EVENTS_SECRET: eventSecret };
    const goodCheck = spawnSync(process.execPath, ['scripts/verify-wompi-event.mjs', goodPath], { encoding: 'utf8', env: cliEnv });
    const badCheck = spawnSync(process.execPath, ['scripts/verify-wompi-event.mjs', badPath], { encoding: 'utf8', env: cliEnv });
    const tamperCheck = spawnSync(process.execPath, ['scripts/verify-wompi-event.mjs', goodPath, '--tamper'], { encoding: 'utf8', env: cliEnv });
    check('herramienta valida un evento capturado', goodCheck.status === 0, goodCheck.stderr || goodCheck.stdout.trim());
    check('herramienta rechaza contenido alterado', badCheck.status === 1, badCheck.stderr.trim());
    check('opción --tamper demuestra rechazo de checksum', tamperCheck.status === 1, tamperCheck.stderr.trim());
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }

  process.env.WOMPI_ENV = 'sandbox';
  process.env.WOMPI_PRV_KEY = 'prv_prod_mismatch';
  globalThis.fetch = async () => { throw new Error('mismatched credential must not call Wompi'); };
  const mismatchedCredential = await transactionHandler(new Request(`https://blog.suabochica.com/api/wompi/transaction?id=${transaction.id}`));
  check('private key production en sandbox falla cerrado', mismatchedCredential.status === 503, String(mismatchedCredential.status));
} finally {
  console.info = originalInfo;
  globalThis.fetch = originalFetch;
}

console.log('\n' + (failures === 0 ? '✓ Todas las comprobaciones de Wompi pasaron.' : `✗ ${failures} comprobaciones fallaron.`));
process.exit(failures === 0 ? 0 : 1);
