/**
 * Prueba manual de la Netlify Function de la story #6.
 *
 * Ejecuta el handler contra un Wompi simulado, cubriendo los cuatro
 * veredictos posibles y los casos de error. No toca la red: el fetch se
 * intercepta.
 *
 * Uso: node scripts/test-wompi-transaction.mjs
 */
import handler from '../netlify/functions/wompi-transaction.mjs';

const PRIVATE_KEY = 'prv_test_fixture';
const PUBLIC_KEY = 'pub_test_fixture';

process.env.WOMPI_ENV = 'sandbox';
process.env.WOMPI_PRV_KEY = PRIVATE_KEY;
process.env.WOMPI_PUB_KEY = PUBLIC_KEY;

let nextResponse = null;
const requested = [];

const realFetch = async (url, options) => {
  requested.push({ url, options });
  if (!nextResponse) throw new Error('no hay respuesta simulada para ' + url);
  return nextResponse;
};

globalThis.fetch = realFetch;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function request(url, method = 'GET') {
  return new Request('https://blog.suabochica.com' + url, { method });
}

let failures = 0;

function check(name, condition, detail = '') {
  if (condition) {
    console.log(`  ✓ ${name}`);
  } else {
    failures += 1;
    console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`);
  }
}

async function scenario(title, fn) {
  console.log('\n▸ ' + title);
  nextResponse = null;
  requested.length = 0;
  await fn();
}

// --- Ambiente configurado ---------------------------------------------------

await scenario('Credenciales de otro ambiente: la función no responde', async () => {
  process.env.WOMPI_ENV = 'sandbox';
  process.env.WOMPI_PRV_KEY = 'prv_prod_otro';
  const res = await handler(request('/api/wompi/transaction?id=txn_1'));
  check('responde 503', res.status === 503, `status ${res.status}`);
  check('no llama a Wompi', requested.length === 0);
  process.env.WOMPI_PRV_KEY = PRIVATE_KEY;
});

await scenario('Sin private key: la función no responde', async () => {
  process.env.WOMPI_PRV_KEY = '';
  const res = await handler(request('/api/wompi/transaction?id=txn_1'));
  check('responde 503', res.status === 503, `status ${res.status}`);
  process.env.WOMPI_PRV_KEY = PRIVATE_KEY;
});

await scenario('Sin WOMPI_ENV: la función no responde', async () => {
  delete process.env.WOMPI_ENV;
  const res = await handler(request('/api/wompi/transaction?id=txn_1'));
  check('responde 503', res.status === 503, `status ${res.status}`);
  check('no llama a Wompi', requested.length === 0);
  process.env.WOMPI_ENV = 'sandbox';
});

// --- El backend pide la transicion con la private key -----------------------

await scenario('Transacción aprobada', async () => {
  nextResponse = json({
    data: {
      id: 'txn_123',
      status: 'APPROVED',
      amount_in_cents: 500000,
      currency: 'COP',
      reference: 'blog-post-slug-abc123',
      customer_email: 'lector@example.com',
    },
  });

  const res = await handler(request('/api/wompi/transaction?id=txn_123'));
  const body = await res.json();

  check('responde 200', res.status === 200, `status ${res.status}`);
  check('veredicto approved', body.verdict === 'approved', body.verdict);
  check('monto en centavos', body.amountInCents === 500000, String(body.amountInCents));
  check('no devuelve el email del lector', !JSON.stringify(body).includes('lector@example.com'));
  check('no devuelve la private key', !JSON.stringify(body).includes(PRIVATE_KEY));
  check('no devuelve la transaccion cruda', !('transaction' in body) && !('data' in body));
  check('no devuelve el estado crudo de Wompi', !('status' in body));
  check('la moneda es COP', body.currency === 'COP', body.currency);
  check('no devuelve la referencia', !JSON.stringify(body).includes('reference'));
  check('consulta la API de sandbox', requested[0].url.startsWith('https://sandbox.wompi.co/v1/transactions/'));
  check('manda la private key como Bearer', requested[0].options.headers.authorization === `Bearer ${PRIVATE_KEY}`);
  check('el id va codificado en la URL', requested[0].url.endsWith('/transactions/txn_123'));
  check('no se cachea', res.headers.get('cache-control') === 'no-store');
});

for (const [status, expected] of [
  ['DECLINED', 'rejected'],
  ['ERROR', 'rejected'],
  ['VOIDED', 'rejected'],
  ['PENDING', 'pending'],
]) {
  await scenario(`Transacción ${status}`, async () => {
    nextResponse = json({
      data: {
        id: 'txn_123',
        status,
        amount_in_cents: 500000,
        currency: 'COP',
        reference: 'blog-post-slug-abc123',
      },
    });
    const res = await handler(request('/api/wompi/transaction?id=txn_123'));
    const body = await res.json();
    check(`veredicto ${expected}`, body.verdict === expected, body.verdict);
    check('responde 200', res.status === 200, `status ${res.status}`);
  });
}

await scenario('Transacción de otra referencia (no es de este blog)', async () => {
  nextResponse = json({
    data: {
      id: 'txn_123',
      status: 'APPROVED',
      amount_in_cents: 999999,
      currency: 'COP',
      reference: 'OTRO-COMERCIO-123',
    },
  });
  const res = await handler(request('/api/wompi/transaction?id=txn_123'));
  const body = await res.json();
  check('responde 404', res.status === 404, `status ${res.status}`);
  check('no revela el monto de otra transaccion', !JSON.stringify(body).includes('999999'));
});

await scenario('Transacción sin referencia', async () => {
  nextResponse = json({
    data: { id: 'txn_123', status: 'APPROVED', amount_in_cents: 999999, currency: 'COP' },
  });
  const res = await handler(request('/api/wompi/transaction?id=txn_123'));
  check('responde 404', res.status === 404, `status ${res.status}`);
});

await scenario('Transacción sin monto válido', async () => {
  nextResponse = json({
    data: {
      id: 'txn_123',
      status: 'APPROVED',
      amount_in_cents: 'mucho',
      currency: 'COP',
      reference: 'blog-post-slug-abc123',
    },
  });
  const res = await handler(request('/api/wompi/transaction?id=txn_123'));
  const body = await res.json();
  check('responde 200', res.status === 200, `status ${res.status}`);
  check('el monto es null', body.amountInCents === null, String(body.amountInCents));
  check('el veredicto sigue siendo approved', body.verdict === 'approved', body.verdict);
});

await scenario('Wompi devuelve algo que no es una transacción', async () => {
  nextResponse = json({ data: 'no soy una transaccion' });
  const res = await handler(request('/api/wompi/transaction?id=txn_123'));
  check('responde 502', res.status === 502, `status ${res.status}`);
});

// --- La transacción no existe ----------------------------------------------

await scenario('Transacción inexistente (404 de Wompi)', async () => {
  nextResponse = json({ error: 'NOT_FOUND_ERROR' }, 404);
  const res = await handler(request('/api/wompi/transaction?id=txn_999'));
  const body = await res.json();
  check('responde 404', res.status === 404, `status ${res.status}`);
  check('error transaction_not_found', body.error === 'transaction_not_found', body.error);
});

// --- Wompi no responde ------------------------------------------------------

await scenario('Wompi responde con error', async () => {
  nextResponse = json({ error: 'INTERNAL_ERROR' }, 500);
  const res = await handler(request('/api/wompi/transaction?id=txn_123'));
  const body = await res.json();
  check('responde 502', res.status === 502, `status ${res.status}`);
  check('no afirma que el pago se aprobo', !JSON.stringify(body).includes('approved'));
});

await scenario('La red falla', async () => {
  nextResponse = null;
  globalThis.fetch = async () => { throw new Error('network down'); };
  const res = await handler(request('/api/wompi/transaction?id=txn_123'));
  const body = await res.json();
  check('responde 502', res.status === 502, `status ${res.status}`);
  globalThis.fetch = realFetch;
});

await scenario('Identificador con punto (formato de Wompi)', async () => {
  nextResponse = json({
    data: { id: 'txn.abc-123', status: 'APPROVED', amount_in_cents: 500000, currency: 'COP', reference: 'blog-post-slug-abc123' },
  });
  const res = await handler(request('/api/wompi/transaction?id=' + encodeURIComponent('txn.abc-123')));
  const body = await res.json();
  check('responde 200', res.status === 200, `status ${res.status}`);
  check('veredicto approved', body.verdict === 'approved', body.verdict);
  check('el id llega íntegro a Wompi',
    requested[0].url.endsWith('/transactions/txn.abc-123'), requested[0].url);
});

// --- Validación de la entrada ----------------------------------------------

await scenario('Sin identificador', async () => {
  const res = await handler(request('/api/wompi/transaction'));
  const body = await res.json();
  check('responde 400', res.status === 400, `status ${res.status}`);
  check('error missing_transaction', body.error === 'missing_transaction', body.error);
  check('no llama a Wompi', requested.length === 0);
});

await scenario('Identificador con formato inválido', async () => {
  const res = await handler(request('/api/wompi/transaction?id=' + encodeURIComponent('../otro/endpoint')));
  check('responde 400', res.status === 400, `status ${res.status}`);
  check('no llama a Wompi', requested.length === 0);
});

await scenario('Identificador con espacios alrededor', async () => {
  nextResponse = json({
    data: { id: 'txn_123', status: 'APPROVED', amount_in_cents: 500000, currency: 'COP', reference: 'blog-post-slug-abc123' },
  });
  const res = await handler(request('/api/wompi/transaction?id=' + encodeURIComponent(' txn_123 ')));
  check('responde 200', res.status === 200, `status ${res.status}`);
  check('el id va recortado a Wompi',
    requested[0].url.endsWith('/transactions/txn_123'), requested[0].url);
});

await scenario('Método no permitido', async () => {
  const res = await handler(request('/api/wompi/transaction?id=txn_123', 'POST'));
  check('responde 405', res.status === 405, `status ${res.status}`);
});

await scenario('HEAD no devuelve cuerpo ni consulta a Wompi', async () => {
  nextResponse = json({ data: { id: 'txn_123', status: 'APPROVED', reference: 'blog-post-slug-abc123' } });
  const res = await handler(request('/api/wompi/transaction?id=txn_123', 'HEAD'));
  check('responde 200', res.status === 200, `status ${res.status}`);
  check('no tiene cuerpo', (await res.text()) === '');
  check('no llama a Wompi', requested.length === 0);
});

// --- El `env` de la URL es una pista, no la verdad ----------------------------

await scenario('La pista env no cuadra con el ambiente configurado', async () => {
  nextResponse = json({
    data: { id: 'txn_123', status: 'APPROVED', amount_in_cents: 500000, currency: 'COP', reference: 'blog-post-slug-abc123' },
  });
  const res = await handler(request('/api/wompi/transaction?id=txn_123&env=prod'));
  const body = await res.json();
  check('responde 200', res.status === 200, `status ${res.status}`);
  check('consulta el ambiente del servidor, no el de la URL',
    requested[0].url.startsWith('https://sandbox.wompi.co/'));
  check('el veredicto no se ve afectado', body.verdict === 'approved', body.verdict);
});

// --- La respuesta nunca filtra datos del lector ------------------------------

await scenario('La respuesta no filtra datos personales', async () => {
  nextResponse = json({
    data: {
      id: 'txn_123',
      status: 'APPROVED',
      amount_in_cents: 500000,
      currency: 'COP',
      customer_email: 'lector@example.com',
      customer_data: { full_name: 'Alguien' },
      payment_source_id: 42,
      payment_method_type: 'CARD',
      reference: 'blog-post-abc',
      created_at: '2026-12-17T10:00:00.000Z',
    },
  });
  const res = await handler(request('/api/wompi/transaction?id=txn_123'));
  const raw = await res.text();
  for (const secret of ['lector@example.com', 'Alguien', 'payment_source_id', 'reference', 'created_at']) {
    check(`no expone "${secret}"`, !raw.includes(secret), raw);
  }
});

console.log('\n' + (failures === 0 ? '✓ Todas las comprobaciones pasaron.' : `✗ ${failures} comprobaciones fallaron.`));
process.exit(failures === 0 ? 0 : 1);
