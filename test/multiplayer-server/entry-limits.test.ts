import { get } from 'node:http'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { decodeFrame, encodeFrame, PlayerId, PlayerName } from '@nerima-games/mx-multiplayer'
import { Result } from 'effect'
import { afterEach, expect, it } from 'vitest'
import { WebSocket } from 'ws'

import { startMultiplayerServer, type MultiplayerRuntime } from '../../apps/multiplayer-server/main'
import { replicatedOwners } from './codec'

const runtimes: Array<MultiplayerRuntime> = []
const clients: Array<WebSocket> = []

afterEach(async () => {
  for (const client of clients.splice(0)) client.terminate()
  await Promise.all(runtimes.splice(0).map((runtime) => runtime.close()))
})

const start = async (): Promise<MultiplayerRuntime> => {
  const result = await startMultiplayerServer({ host: '127.0.0.1', port: 0, worldId: 'overworld', seed: 0 })
  if (Result.isFailure(result)) throw result.failure
  runtimes.push(result.success)
  return result.success
}

const open = async (runtime: MultiplayerRuntime): Promise<WebSocket> => {
  const socket = new WebSocket(`ws://${runtime.host}:${String(runtime.port)}/ws`)
  clients.push(socket)
  await new Promise<void>((resolve, reject) => {
    socket.once('open', resolve)
    socket.once('error', reject)
  })
  return socket
}

const resume = (socket: WebSocket, player: string): Promise<string> => new Promise((resolve, reject) => {
  socket.once('message', (data) => resolve(data.toString()))
  socket.once('error', reject)
  socket.send(JSON.stringify({ _tag: 'PlayerResume', player }))
})

const closed = (socket: WebSocket): Promise<number> => new Promise((resolve) => {
  socket.once('close', resolve)
})

const joinFrame = (player: string, name: string): string => Result.getOrThrow(encodeFrame({
  _tag: 'PlayerJoin', player: PlayerId.make(player), name: PlayerName.make(name), at: { x: 0, y: 64, z: 0 },
}))

const nextSnapshot = (socket: WebSocket): Promise<void> => new Promise((resolve, reject) => {
  socket.on('message', function onMessage(data) {
    const decoded = decodeFrame(data.toString(), replicatedOwners)
    if (Result.isFailure(decoded) || decoded.success._tag !== 'WorldSnapshot') return
    socket.off('message', onMessage)
    resolve()
  })
  socket.once('error', reject)
  socket.once('close', () => reject(new Error('socket closed before snapshot')))
})

it('keeps health available after an invalid upgrade target', async () => {
  const runtime = await start()
  const status = await new Promise<string>((resolve, reject) => {
    const socket = connect(runtime.port, runtime.host, () => {
      socket.write('GET http://[ HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n')
    })
    socket.setTimeout(1_000, () => socket.destroy())
    let response = ''
    socket.on('data', (data) => { response += data.toString() })
    socket.on('close', () => resolve(response))
    socket.on('error', reject)
  })
  expect(status).toContain('HTTP/1.1 400')
  const health = await new Promise<number | undefined>((resolve, reject) => {
    get(`http://${runtime.host}:${String(runtime.port)}/health`, (response) => {
      response.resume()
      response.on('end', () => resolve(response.statusCode))
    }).on('error', reject)
  })
  expect(health).toBe(200)
})

it('does not use the Host header to parse the upgrade path', async () => {
  const runtime = await start()
  const socket = new WebSocket(`ws://${runtime.host}:${String(runtime.port)}/ws`, { headers: { Host: '[' } })
  clients.push(socket)
  await new Promise<void>((resolve, reject) => {
    socket.once('open', resolve)
    socket.once('error', reject)
  })
  expect(JSON.parse(await resume(socket, 'host-independent'))).toMatchObject({ _tag: 'PlayerResumeAccepted' })
})

it('accepts a new player id of 64 characters and rejects 65', async () => {
  const runtime = await start()
  const accepted = await open(runtime)
  expect(JSON.parse(await resume(accepted, 'a'.repeat(64)))).toMatchObject({ _tag: 'PlayerResumeAccepted' })
  const rejected = await open(runtime)
  const close = closed(rejected)
  rejected.send(JSON.stringify({ _tag: 'PlayerResume', player: 'b'.repeat(65) }))
  expect(await close).toBe(1008)
})

it('counts supplementary characters in new player ids as one code point', async () => {
  const runtime = await start()
  const accepted = await open(runtime)
  expect(JSON.parse(await resume(accepted, '😀'.repeat(64)))).toMatchObject({ _tag: 'PlayerResumeAccepted' })
  const rejected = await open(runtime)
  const close = closed(rejected)
  rejected.send(JSON.stringify({ _tag: 'PlayerResume', player: '😀'.repeat(65) }))
  expect(await close).toBe(1008)
})

it('continues to accept previously registered ids longer than 64 characters', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mc-server-entry-'))
  const stateFile = join(directory, 'state.json')
  const player = 'p'.repeat(65)
  await writeFile(`${stateFile}.auth.json`, JSON.stringify({ format: 2, players: { [player]: { current: '0'.repeat(64) } } }))
  const result = await startMultiplayerServer({ host: '127.0.0.1', port: 0, worldId: 'overworld', seed: 0, stateFile })
  if (Result.isFailure(result)) throw result.failure
  runtimes.push(result.success)
  const socket = await open(result.success)
  expect(JSON.parse(await resume(socket, player))).toMatchObject({ _tag: 'PlayerResumeAccepted', player })
})

it('rejects an upgrade beyond 64 pending connections with 503', async () => {
  const runtime = await start()
  await Promise.all(Array.from({ length: 64 }, () => open(runtime)))
  const status = await new Promise<number | undefined>((resolve, reject) => {
    const socket = new WebSocket(`ws://${runtime.host}:${String(runtime.port)}/ws`)
    socket.once('unexpected-response', (_request, response) => {
      response.resume()
      resolve(response.statusCode)
    })
    socket.once('error', reject)
  })
  expect(status).toBe(503)
}, 20_000)

it('rejects an upgrade beyond 256 authenticated connections with 503', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mc-server-entry-'))
  const stateFile = join(directory, 'state.json')
  const players = Object.fromEntries(Array.from({ length: 256 }, (_, index) => [
    `known-${String(index)}`, { current: '0'.repeat(64) },
  ]))
  await writeFile(`${stateFile}.auth.json`, JSON.stringify({ format: 2, players }))
  const result = await startMultiplayerServer({ host: '127.0.0.1', port: 0, worldId: 'overworld', seed: 0, stateFile })
  if (Result.isFailure(result)) throw result.failure
  const runtime = result.success
  runtimes.push(runtime)
  for (let index = 0; index < 256; index += 1) {
    const socket = await open(runtime)
    expect(JSON.parse(await resume(socket, `known-${String(index)}`))).toMatchObject({ _tag: 'PlayerResumeAccepted' })
  }
  const status = await new Promise<number | undefined>((resolve, reject) => {
    const socket = new WebSocket(`ws://${runtime.host}:${String(runtime.port)}/ws`)
    socket.once('unexpected-response', (_request, response) => {
      response.resume()
      resolve(response.statusCode)
    })
    socket.once('error', reject)
  })
  expect(status).toBe(503)
}, 60_000)

it('accepts 30 new registrations and rejects the next within a minute', async () => {
  const runtime = await start()
  for (let index = 0; index < 30; index += 1) {
    const socket = await open(runtime)
    expect(JSON.parse(await resume(socket, `registration-${String(index)}`))).toMatchObject({ _tag: 'PlayerResumeAccepted' })
  }
  const rejected = await open(runtime)
  const close = closed(rejected)
  rejected.send(JSON.stringify({ _tag: 'PlayerResume', player: 'registration-over-limit' }))
  expect(await close).toBe(1008)
}, 20_000)

it('closes an idle unauthenticated connection and allows another client to join', async () => {
  const runtime = await start()
  const idle = await open(runtime)
  expect(await closed(idle)).toBe(1006)
  const client = await open(runtime)
  expect(JSON.parse(await resume(client, 'after-timeout'))).toMatchObject({ _tag: 'PlayerResumeAccepted' })
  const response = nextSnapshot(client)
  client.send(joinFrame('after-timeout', 'After timeout'))
  await response
}, 20_000)

it('closes a client that does not pong and retains one that does', async () => {
  const runtime = await start()
  const silent = new WebSocket(`ws://${runtime.host}:${String(runtime.port)}/ws`, { autoPong: false })
  clients.push(silent)
  await new Promise<void>((resolve, reject) => {
    silent.once('open', resolve)
    silent.once('error', reject)
  })
  const silentClosed = closed(silent)
  await resume(silent, 'silent-client')
  const responsive = await open(runtime)
  let pings = 0
  const secondPing = new Promise<void>((resolve) => {
    responsive.on('ping', () => {
      pings += 1
      if (pings === 2) resolve()
    })
  })
  await resume(responsive, 'responsive-client')
  expect(await silentClosed).toBe(1006)
  await secondPing
  expect(responsive.readyState).toBe(WebSocket.OPEN)
}, 90_000)

it('accepts a player name of 64 characters and rejects 65', async () => {
  const runtime = await start()
  const accepted = await open(runtime)
  await resume(accepted, 'name-accepted')
  const response = nextSnapshot(accepted)
  accepted.send(joinFrame('name-accepted', 'a'.repeat(64)))
  await response
  const rejected = await open(runtime)
  await resume(rejected, 'name-rejected')
  const close = closed(rejected)
  rejected.send(joinFrame('name-rejected', 'b'.repeat(65)))
  expect(await close).toBe(1008)
})

it('counts supplementary characters in player names as one code point', async () => {
  const runtime = await start()
  const accepted = await open(runtime)
  await resume(accepted, 'unicode-name-accepted')
  const response = nextSnapshot(accepted)
  accepted.send(joinFrame('unicode-name-accepted', '😀'.repeat(64)))
  await response
  const rejected = await open(runtime)
  await resume(rejected, 'unicode-name-rejected')
  const close = closed(rejected)
  rejected.send(joinFrame('unicode-name-rejected', '😀'.repeat(65)))
  expect(await close).toBe(1008)
})
