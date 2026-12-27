// Disposable continuous integration. Only a local release 335 checkout is required as input.
import { mkdtempSync, rmSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const source = process.argv[2]
if (!source) throw Error('Usage: npm run ci:staging -- /path/to/academy-335')
if (process.platform !== 'linux' || process.arch !== 'x64' || process.getuid?.() === 0)
  throw Error('Use a non-root Linux x64 CI runner')
const scratch = mkdtempSync(join(tmpdir(), 'gm-staging-'))
const env = {
  ...process.env,
  NODE_ENV: 'test',
  ACADEMY_SOURCE: resolve(source),
  ACADEMY_OVERLAY: join(scratch, 'overlay'),
}
for (const k of Object.keys(env))
  if (/^(SUPABASE_|DATABASE_URL|PG[A-Z]|QUICK_LOCAL_DB|HOST$|PORT$|PUBLIC_ORIGIN)/.test(k)) delete env[k]
const cwd = fileURLToPath(new URL('../../', import.meta.url))
function run(executable, ...args) {
  execFileSync(executable, args, { cwd, env, stdio: 'inherit' })
}
try {
  run('npm', 'run', 'check')
  run('npm', 'run', 'build')
  run(process.execPath, 'tools/stage.mjs', env.ACADEMY_SOURCE, env.ACADEMY_OVERLAY)
  run('npm', 'test')
  run(process.execPath, 'tools/ci/database.mjs')
  run(process.execPath, 'tools/ci/edge.mjs')
  run('npm', 'run', 'test:ui')
  run(process.execPath, 'tools/ci/load.mjs')
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
