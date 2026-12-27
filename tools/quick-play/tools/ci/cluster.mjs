// Only local disposable PostgreSQL. No connection string or live identity accepted.
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm, readFile, writeFile, chmod } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { createServer } from 'node:net'
import { randomBytes, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { productionDB, Store } from '../../server/db.ts'
import assert from 'node:assert/strict'
const base = fileURLToPath(new URL('.', import.meta.url))
const binary = resolve(base, 'node_modules/@embedded-postgres/linux-x64/native/bin')
async function unusedPort() {
  const s = createServer()
  await new Promise((ok, fail) => s.on('error', fail).listen(0, '127.0.0.1', ok))
  const port = s.address().port
  await new Promise((ok) => s.close(ok))
  return port
}
export async function withPostgres(work, { edge = false } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'gm-quick-ci-'))
  const ctl = join(binary, 'pg_ctl'),
    data = join(dir, 'data'),
    crt = join(dir, 'pg.crt'),
    key = join(dir, 'pg.key')
  const originalCA = process.env.PG_CA_FILE
  const password = randomBytes(32).toString('hex'),
    login = randomBytes(32).toString('hex')
  const pwd = join(dir, 'init.pw')
  const options = { stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 }
  let started = false,
    admin,
    db
  try {
    const port = await unusedPort()
    await writeFile(pwd, password + '\n', { mode: 0o600 })
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-subj',
        '/CN=localhost',
        '-addext',
        'subjectAltName=DNS:localhost,IP:127.0.0.1',
        '-days',
        '1',
        '-keyout',
        key,
        '-out',
        crt,
      ],
      options
    )
    await chmod(key, 0o600)
    execFileSync(
      join(binary, 'initdb'),
      [
        '--pgdata',
        data,
        '--username=fixture',
        '--auth=scram-sha-256',
        '--pwfile=' + pwd,
        '--encoding=UTF8',
        '--locale=C',
      ],
      options
    )
    await rm(pwd)
    await writeFile(
      join(data, 'postgresql.auto.conf'),
      [
        "listen_addresses='127.0.0.1'",
        'port=' + port,
        "unix_socket_directories=''",
        'ssl=on',
        "ssl_cert_file='" + crt + "'",
        "ssl_key_file='" + key + "'",
        'synchronous_commit=on',
        'fsync=on',
      ].join('\n') + '\n'
    )
    execFileSync(ctl, ['-D', data, '-l', join(dir, 'log'), '-w', 'start'], options)
    started = true
    process.env.PG_CA_FILE = crt
    admin = new pg.Client({
      user: 'fixture',
      password,
      host: '127.0.0.1',
      port,
      database: 'postgres',
      ssl: { ca: await readFile(crt, 'utf8'), rejectUnauthorized: true },
    })
    await admin.connect()
    await admin.query(
      'create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);'
    )
    if (edge) return await work({ admin })
    await admin.query(await readFile(new URL('../../db/setup.sql', import.meta.url), 'utf8'))
    await admin.query(await readFile(new URL('../../db/finish.sql', import.meta.url), 'utf8'))
    await admin.query(
      "create role quick_ci login inherit password '" + login + "';grant gma_quick_service to quick_ci"
    )
    const accounts = [randomUUID(), randomUUID()]
    await admin.query('insert into auth.users values($1),($2)', accounts)
    const url = 'postgresql://quick_ci:' + login + '@127.0.0.1:' + port + '/postgres'
    db = await productionDB(url)
    const [info] = await db.query(
      "select current_setting('server_version') as version, current_user as role, ssl from pg_stat_ssl where pid=pg_backend_pid()"
    )
    assert.equal(info.role, 'quick_ci')
    assert.equal(info.ssl, true)
    const store = new Store(db)
    const reopen = async () => {
      await db.close()
      db = await productionDB(url)
      store.db = db
    }
    await work({ store, accounts, info, reopen, url })
  } catch (e) {
    if (!started) console.error((await readFile(join(dir, 'log'), 'utf8').catch(() => '')).slice(0, 900))
    throw e
  } finally {
    if (originalCA === undefined) delete process.env.PG_CA_FILE
    else process.env.PG_CA_FILE = originalCA
    try {
      await db?.close()
      await admin?.end()
    } finally {
      if (started) execFileSync(ctl, ['-D', data, '-m', 'fast', '-w', 'stop'], options)
      await rm(dir, { force: true, recursive: true })
    }
  }
}
