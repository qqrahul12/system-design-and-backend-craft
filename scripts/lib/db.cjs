/**
 * Shared, guarded database connection for the maintenance scripts.
 *
 *  - Connection settings come only from the environment (or the repo's .env).
 *  - TLS certificates are verified. Set PGSSLROOTCERT for a private CA.
 *  - Everything runs in one transaction that is ROLLED BACK by default.
 *    To keep the changes: --apply --confirm-host=<the exact host being changed>
 */
const fs = require('fs');
const path = require('path');

const LOCAL = new Set(['localhost', '127.0.0.1', '::1']);

function loadEnv() {
  const file = path.join(__dirname, '..', '..', '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Add it to .env (see .env.example).`);
  return value;
}

function connectionConfig() {
  const url = new URL(required('SPRING_DATASOURCE_URL').replace(/^jdbc:/, ''));
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const ca = process.env.PGSSLROOTCERT;
  return {
    host,
    port: Number(url.port || 5432),
    database: url.pathname.slice(1),
    user: required('SPRING_DATASOURCE_USERNAME'),
    password: required('SPRING_DATASOURCE_PASSWORD'),
    ssl: LOCAL.has(host) ? false : { rejectUnauthorized: true, ...(ca ? { ca: fs.readFileSync(ca, 'utf8') } : {}) },
  };
}

/** Throws unless the operator asked to apply AND named the host they mean to change. */
function shouldApply(argv, host) {
  if (!argv.includes('--apply')) return false;
  const named = (argv.find((a) => a.startsWith('--confirm-host=')) || '').split('=')[1];
  if (named !== host) throw new Error(`Refusing to change ${host}: pass --confirm-host=${host} to confirm.`);
  return true;
}

function openDatabase({ readOnly = false } = {}) {
  loadEnv();
  const { Client } = require('pg');
  const config = connectionConfig();
  const apply = !readOnly && shouldApply(process.argv.slice(2), config.host);
  const client = new Client(config);
  const connect = client.connect.bind(client);
  const end = client.end.bind(client);
  client.connect = async () => {
    await connect();
    await client.query(readOnly ? 'BEGIN READ ONLY' : 'BEGIN');
    console.log(`Database: ${config.host}/${config.database} (${readOnly ? 'read only' : apply ? 'APPLY' : 'dry run'})`);
  };
  client.end = async () => {
    await client.query(apply ? 'COMMIT' : 'ROLLBACK');
    await end();
    if (!readOnly) console.log(apply ? 'Changes committed.' : 'Dry run: every change was rolled back.');
  };
  return client;
}

module.exports = { openDatabase, loadEnv, required, shouldApply, connectionConfig };
