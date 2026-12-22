const ENVIRONMENTS = {
  sandbox: {
    api: 'https://sandbox.wompi.co/v1',
    privatePrefix: 'prv_test_',
  },
  production: {
    api: 'https://production.wompi.co/v1',
    privatePrefix: 'prv_prod_',
  },
};

const MAX_ID_LENGTH = 200;
const FETCH_TIMEOUT_MS = 8000;

// Prefijo de la referencia que genera el endpoint de firma
// (`blog-<slug>-<nonce>`). Toda transaccion de este blog la tiene.
const REFERENCE_PREFIX = 'blog-';

// Los estados finales que Wompi define. Los demas se tratan como "todavia no
// se puede confirmar": es preferible decir "no lo sabemos" que mentir.
const APPROVED = 'APPROVED';
const REJECTED = new Set(['DECLINED', 'ERROR', 'VOIDED']);

// La pagina de resultado solo necesita saber tres cosas: si el pago fue
// aprobado, si no lo fue, o si todavia no se puede confirmar. Este endpoint
// responde exactamente eso, mas el monto.
//
// NO devuelve la transaccion cruda: la de Wompi trae el email del lector y
// otros datos personales que no hacen falta en una pantalla compartida y que
// el blog decidio no recoger (ver la decision "Privacidad" en backlog.md).
function response(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

function envConfig() {
  const environment = process.env.WOMPI_ENV;
  const selected = ENVIRONMENTS[environment];
  const privateKey = process.env.WOMPI_PRV_KEY;

  if (!selected || typeof privateKey !== 'string' || !privateKey.startsWith(selected.privatePrefix)) {
    return null;
  }

  return { environment, selected, privateKey };
}

// El patron se construye con la constante, no interpolando dentro de un
// literal de regex, donde `{1,MAX_ID_LENGTH}` seria texto literal.
const TRANSACTION_ID_PATTERN = new RegExp(`^[A-Za-z0-9._-]{1,${MAX_ID_LENGTH}}$`);

function validTransactionId(value) {
  if (typeof value !== 'string') return false;
  // Wompi no documenta un formato unico para el identificador de transaccion
  // (se han visto `txn_abc123`, `12345-txn-id`, identificadores con puntos),
  // asi que se acepta el conjunto de caracteres que usan: letras, digitos,
  // punto, guion y guion bajo. Lo que no se admite es nada que pueda cambiar
  // la ruta de la peticion: ni barras, ni dos puntos, ni signos de
  // interrogacion o de fragmento.
  return TRANSACTION_ID_PATTERN.test(value.trim());
}

// El parametro `env` que Wompi anade al redirect viene derivado de la public
// key (`publicKey.split("_")[1]`): "test" o "prod". Es una pista, no la
// verdad: el backend ya sabe en que ambiente esta configurado, y si la pista
// no cuadra con ese ambiente se ignora en vez de consultar el otro.
function environmentHintMatches(hint, environment) {
  if (typeof hint !== 'string' || hint === '') return true;
  const normalized = hint.trim().toLowerCase();
  if (normalized === 'test' || normalized === 'sandbox') return environment === 'sandbox';
  if (normalized === 'prod' || normalized === 'production') return environment === 'production';
  return true;
}

function verdictFor(status) {
  if (status === APPROVED) return 'approved';
  if (REJECTED.has(status)) return 'rejected';
  return 'pending';
}

async function fetchTransaction(api, privateKey, id) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), FETCH_TIMEOUT_MS);
  try {
    const result = await fetch(`${api}/transactions/${encodeURIComponent(id)}`, {
      headers: {
        // Wompi toma la private key como Bearer. Nunca sale del servidor.
        authorization: `Bearer ${privateKey}`,
        accept: 'application/json',
      },
      signal: abort.signal,
    });

    if (result.status === 404) return { found: false };
    if (!result.ok) return { found: null };

    const payload = await result.json();
    const transaction = payload?.data;
    if (!transaction || typeof transaction !== 'object' || Array.isArray(transaction)) {
      return { found: null };
    }

    return { found: true, transaction };
  } catch {
    return { found: null };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return response(405, { error: 'method_not_allowed' });
  }

  // HEAD es un GET sin cuerpo: se comprueba que la configuracion este bien
  // y se responde sin cuerpo, sin consultar a Wompi.
  const isHead = request.method === 'HEAD';

  const config = envConfig();
  if (!config) return response(503, { error: 'payment_unavailable' });

  const url = new URL(request.url);
  const id = (url.searchParams.get('id') ?? '').trim();
  const hint = url.searchParams.get('env') ?? '';

  if (!validTransactionId(id)) {
    // Sin un id valido no hay nada que consultar. No es un error del lector:
    // la pagina de resultado explica que no hay transaccion que mostrar.
    return response(400, { error: 'missing_transaction' });
  }

  if (isHead) {
    return new Response(null, {
      status: 200,
      headers: {
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  }

  if (!environmentHintMatches(hint, config.environment)) {
    // La pista no cuadra con el ambiente configurado: se ignora y se consulta
    // el ambiente del servidor, que es el unico que puede responder.
    console.info(JSON.stringify({
      event: 'wompi.transaction.hint_mismatch',
      environment: config.environment,
    }));
  }

  const result = await fetchTransaction(config.selected.api, config.privateKey, id);

  if (result.found === false) {
    // Wompi no conoce la transaccion (o no es de este comercio). Se responde
    // 404 y la pagina lo muestra como "no hay nada que ver".
    return response(404, { error: 'transaction_not_found' });
  }

  if (result.found === null) {
    // Wompi respondio con un error, o no respondio. No se puede afirmar nada
    // sobre el pago: la pagina lo mostrara como "no se pudo verificar".
    return response(502, { error: 'transaction_unavailable' });
  }

  const transaction = result.transaction;
  const status = typeof transaction.status === 'string' ? transaction.status : '';

  // Solo se responden transacciones creadas por este blog. La referencia es
  // la que genera el endpoint de firma (`blog-<slug>-<nonce>`), asi que una
  // transaccion cuya referencia no la tiene no es nuestra.
  //
  // Esto no es decorativo: el endpoint no exige autenticacion (la pagina de
  // resultado no tiene sesion), asi que sin esta comprobacion cualquiera que
  // consiga un identificador ajeno podria leer el monto de la transaccion de
  // otro lector.
  const reference = typeof transaction.reference === 'string' ? transaction.reference : '';
  if (!reference.startsWith(REFERENCE_PREFIX)) {
    return response(404, { error: 'transaction_not_found' });
  }

  const amountInCents = Number.isSafeInteger(transaction.amount_in_cents)
    ? transaction.amount_in_cents
    : null;

  return response(200, {
    verdict: verdictFor(status),
    amountInCents,
    currency: 'COP',
    environment: config.environment,
  });
}

export const config = { path: '/api/wompi/transaction' };
