import { get } from 'node:http'
import { connect } from 'node:net'

import { Result } from 'effect'
import { expect, it } from 'vitest'
import { WebSocket } from 'ws'

import { startMultiplayerServer, type MultiplayerRuntime } from '../../apps/multiplayer-server/main'

const start = async (): Promise<MultiplayerRuntime> => {
  const result = await startMultiplayerServer({ host: '127.0.0.1', port: 0, worldId: 'overworld', seed: 0 })
  if (Result.isFailure(result)) throw result.failure
  return result.success
}

const request = (target: string): string =>
  `GET ${target} HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n`

const reset = (runtime: MultiplayerRuntime, target: string): Promise<void> => new Promise((resolve) => {
  const socket = connect(runtime.port, runtime.host, () => {
    socket.write(request(target), () => socket.resetAndDestroy())
  })
  socket.on('error', () => undefined)
  socket.once('close', () => resolve())
})

const health = (runtime: MultiplayerRuntime): Promise<number | undefined> => new Promise((resolve, reject) => {
  get(`http://${runtime.host}:${String(runtime.port)}/health`, (response) => {
    response.resume()
    response.once('end', () => resolve(response.statusCode))
  }).on('error', reject)
})

const open = (runtime: MultiplayerRuntime): Promise<WebSocket> => new Promise((resolve, reject) => {
  const socket = new WebSocket(`ws://${runtime.host}:${String(runtime.port)}/ws`)
  socket.once('open', () => resolve(socket))
  socket.once('error', reject)
})

const closeWithinTimeout = async (runtime: MultiplayerRuntime): Promise<void> => {
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      runtime.close(),
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(() => reject(new Error('server close did not complete')), 3_000)
      }),
    ])
  } finally {
    clearTimeout(timeout)
  }
}

it.each([
  { name: 'invalid upgrade target', target: 'http://[', status: 400, full: false },
  { name: 'pending connection limit', target: '/ws', status: 503, full: true },
])('handles reset and releases rejected sockets for $name', async ({ target, status, full }) => {
  const runtime = await start()
  const clients: Array<WebSocket> = []
  const halfOpen = connect({ host: runtime.host, port: runtime.port, allowHalfOpen: true })
  halfOpen.on('error', () => undefined)
  try {
    if (full) {
      const attempts = await Promise.allSettled(Array.from({ length: 64 }, () => open(runtime)))
      for (const attempt of attempts) {
        if (attempt.status === 'fulfilled') clients.push(attempt.value)
      }
      const failed = attempts.find((attempt) => attempt.status === 'rejected')
      if (failed?.status === 'rejected') throw failed.reason
    }
    for (let batch = 0; batch < 20; batch += 1) {
      await Promise.all(Array.from({ length: 5 }, () => reset(runtime, target)))
    }
    expect(await health(runtime)).toBe(200)
    const response = await new Promise<string>((resolve, reject) => {
      let received = ''
      halfOpen.on('data', (data) => { received += data.toString() })
      halfOpen.once('end', () => resolve(received))
      halfOpen.once('error', reject)
      halfOpen.write(request(target))
    })
    expect(response).toContain(`HTTP/1.1 ${String(status)}`)
    expect(clients.filter((socket) => socket.readyState === WebSocket.OPEN)).toHaveLength(full ? 64 : 0)
    const closed = clients.map((socket) => new Promise<void>((resolve) => {
      socket.once('close', () => resolve())
      socket.terminate()
    }))
    await Promise.all(closed)
    expect(clients.filter((socket) => socket.readyState === WebSocket.OPEN)).toHaveLength(0)
    await closeWithinTimeout(runtime)
  } finally {
    halfOpen.destroy()
    for (const client of clients) client.terminate()
    await closeWithinTimeout(runtime)
  }
}, 30_000)
