#!/usr/bin/env node
/**
 * Verificación de la configuración de Wompi.
 *
 * Lista las variables de entorno que necesita la integración, agrupadas por
 * ambiente (sandbox y producción), marca cuáles están presentes y cuáles
 * faltan, y valida que el prefijo de cada credencial corresponda al ambiente
 * seleccionado en WOMPI_ENV.
 *
 * Este script NUNCA imprime el valor de una variable: solo su estado y el
 * veredicto del prefijo. Los valores son secretos salvo la public key.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Credenciales que la integración necesita, con el prefijo que Wompi asigna a
// cada una en cada ambiente. La diferencia entre prefijos es la única señal
// local de que el sitio no está mezclando ambientes: Wompi responde con
// errores opacos cuando se mezclan.
const CREDENTIALS = [
  {
    name: 'WOMPI_PUB_KEY',
    label: 'Public key del comercio',
    prefixes: { sandbox: 'pub_test_', production: 'pub_prod_' },
  },
  {
    name: 'WOMPI_PRV_KEY',
    label: 'Private key',
    prefixes: { sandbox: 'prv_test_', production: 'prv_prod_' },
  },
  {
    name: 'WOMPI_INTEGRITY_SECRET',
    label: 'Integrity secret',
    prefixes: { sandbox: 'test_integrity_', production: 'prod_integrity_' },
  },
  {
    name: 'WOMPI_EVENTS_SECRET',
    label: 'Events secret',
    prefixes: { sandbox: 'test_events_', production: 'prod_events_' },
  },
];

const ENVIRONMENTS = ['sandbox', 'production'];

// La variable que decide contra qué ambiente se validan los prefijos.
const ENV_VARIABLE = 'WOMPI_ENV';

// config.toml ([params.wompi]) solo se usa para comparar: la variable de
// entorno manda.
const CONFIG_PATH = join(process.cwd(), 'config.toml');

function readEnv(name) {
  const value = process.env[name];
  if (typeof value !== 'string') return '';
  return value.trim();
}

// Lee el ambiente declarado en config.toml sin depender de un parser de TOML:
// solo necesitamos el valor puntual de params.wompi.environment.
function readConfiguredEnvironment() {
  if (!existsSync(CONFIG_PATH)) return '';
  const content = readFileSync(CONFIG_PATH, 'utf8');
  const block = content.match(/\[params\.wompi\]([\s\S]*?)(?=\n\[|$)/);
  if (!block) return '';
  const match = block[1].match(/^\s*environment\s*=\s*"([^"]*)"/m);
  return match ? match[1].trim() : '';
}

function statusLabel(present) {
  return present ? 'presente' : 'ausente';
}

function main() {
  const envValue = readEnv(ENV_VARIABLE);
  const configuredEnv = readConfiguredEnvironment();
  const selected = ENVIRONMENTS.includes(envValue) ? envValue : '';

  console.log('Wompi — verificación de configuración\n');

  if (!envValue) {
    console.log(`Ambiente: sin definir (${ENV_VARIABLE} no está definida)`);
    console.log(`  Sugerencia: define ${ENV_VARIABLE}=sandbox o ${ENV_VARIABLE}=production.\n`);
  } else if (!selected) {
    console.log(`Ambiente: ${envValue} (no válido)`);
    console.log(`  Valores válidos: ${ENVIRONMENTS.join(', ')}.\n`);
  } else {
    console.log(`Ambiente: ${selected} (${ENV_VARIABLE})`);
    if (configuredEnv && configuredEnv !== selected) {
      console.log(`  Aviso: config.toml declara [params.wompi].environment = "${configuredEnv}".`);
      console.log('  La variable de entorno manda; revisa que no se mezclen ambientes.');
    }
    console.log('');
  }

  const problems = [];

  for (const environment of ENVIRONMENTS) {
    console.log(`▸ ${environment}`);
    for (const credential of CREDENTIALS) {
      const value = readEnv(credential.name);
      const present = value !== '';
      const expectedPrefix = credential.prefixes[environment];
      const matches = present && value.startsWith(expectedPrefix);

      console.log(`  ${credential.name.padEnd(24)} ${statusLabel(present)}  ${credential.label}`);

      if (present && !matches) {
        const other = ENVIRONMENTS.find((env) => env !== environment);
        const belongsToOther = value.startsWith(credential.prefixes[other]);
        const detail = belongsToOther
          ? `pertenece al ambiente "${other}", no a "${environment}"`
          : `no corresponde al ambiente "${environment}"`;
        console.log(`    └─ prefijo incorrecto: ${detail}`);
      }

      if (selected === environment) {
        if (!present) {
          problems.push(`${credential.name} (${credential.label}) — falta`);
        } else if (!matches) {
          problems.push(
            `${credential.name} (${credential.label}) — el prefijo no corresponde al ambiente "${environment}"`
          );
        }
      }
    }
    console.log('');
  }

  if (!selected) {
    console.error(`✗ ${ENV_VARIABLE} no está definida o no es válida.`);
    console.error('  Define WOMPI_ENV=sandbox o WOMPI_ENV=production.');
    process.exit(1);
  }

  if (problems.length > 0) {
    console.error(`✗ La configuración de Wompi no está completa para el ambiente "${selected}":`);
    for (const problem of problems) {
      console.error(`  - ${problem}`);
    }
    console.error('');
    console.error('  Configura las variables en el entorno (Netlify) o en tu shell local.');
    process.exit(1);
  }

  console.log(`✓ Configuración completa para el ambiente "${selected}".`);
}

main();
