import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'vite'
import { chrome, environment, flags, isolated } from './chrome.mjs'

const server = await createServer({ server: { host: '127.0.0.1' } })
try {
  await server.listen()
  const url = server.resolvedUrls.local[0]
  console.log(`Fall Line — ${url}  ·  Close the window to quit`)
  await isolated(async profile => {
    const child = spawn(chrome, [...flags, `--user-data-dir=${profile}`, `--app=${url}`, '--start-maximized'],
      { env: environment, stdio: 'inherit' })
    const stop = () => child.kill('SIGTERM')
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
    const [status] = await once(child, 'exit')
    if (status) process.exitCode = status
  })
} finally { await server.close() }
