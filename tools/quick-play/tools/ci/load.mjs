// Fixed loopback fixture. The harness creates the only target it can exercise.
import { withPostgres } from './cluster.mjs'
import { service } from '../../server/main.ts'
import { strict as assert } from 'node:assert'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { monitorEventLoopDelay } from 'node:perf_hooks'
import { writeFile } from 'node:fs/promises'
const report = {
  created: new Date().toISOString(),
  node: process.version,
  notes:
    'Two processes on one host. Loopback HTTP/WebSocket, TLS to ephemeral PostgreSQL. Direct local database. No WAN, browser paint or Supabase Auth.',
  runs: [],
}
await withPostgres(async ({ store, info }) => {
  report.postgres = info
  for (const seats of [100, 500, 1000]) {
    const { server, wss, arena } = await service(store, 'https://fixture.invalid', null)
    const loop = monitorEventLoopDelay({ resolution: 10 })
    loop.enable()
    try {
      server.listen(0, '127.0.0.1')
      await once(server, 'listening')
      const worker = fork(new URL('./seats.mjs', import.meta.url), [], {
        stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
      })
      let result
      worker.on('message', (data) => {
        result = data
      })
      const done = once(worker, 'exit')
      worker.send({ port: server.address().port, seats })
      const [status] = await done
      assert.equal(status, 0, 'local fixture failed')
      assert.equal(result?.players, seats)
      assert.equal(arena.seats.size, 0)
      assert.equal((await store.restore()).length, 0)
      result.loopP99 = Number((loop.percentile(99) / 1e6).toFixed(1))
      report.runs.push(result)
      console.log(JSON.stringify(result))
    } finally {
      loop.disable()
      for (const ws of wss.clients) ws.terminate()
      await new Promise((ok) => {
        server.close(ok)
        server.closeAllConnections()
      })
    }
  }
})
await writeFile('evidence/load.json', JSON.stringify(report, null, 2) + '\n')
