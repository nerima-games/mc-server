import { replicatedOwners } from './codec'
import { createHash } from 'node:crypto'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { Result } from 'effect'
import { CommandId, decodeFrame, encodeFrame, type NetworkMessage, PlayerId, PlayerName, WorldId } from '@nerima-games/mx-multiplayer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'

import { generatedChunkSource, NoiseSeed } from '@nerima-games/mc-worldgen'
import { AIR_BLOCK_ID } from '@nerima-games/mc-kernel'

import { makeTerrainReader } from '../../apps/multiplayer-server/core'
import { makeMultiplayerServerCoreParts } from '../../apps/multiplayer-server/entrypoints/core-parts'
import * as reconnectAuth from '../../apps/multiplayer-server/reconnect-auth'
import {
  resolveMultiplayerRuntimeOptions,
  startMultiplayerServer,
  type MultiplayerRuntime,
} from '../../apps/multiplayer-server/main'
import { CRAFTING_MAX_WIRE_LENGTH } from '../../apps/multiplayer-shared/crafting-network'
import { encodePlayerDamageCommand } from '../../apps/multiplayer-shared/player-damage-network'
import { WITHER_MAX_WIRE_LENGTH } from '../../apps/multiplayer-shared/wither-network'

const runtimes: Array<MultiplayerRuntime> = []

const valueOf = <A, E>(result: Result.Result<A, E>): A => {
  if (Result.isFailure(result)) throw result.failure
  return result.success
}

const startServer = async (
  options: Parameters<typeof startMultiplayerServer>[0],
): Promise<MultiplayerRuntime> => valueOf(await startMultiplayerServer(options))

afterEach(async () => {
  await Promise.all(runtimes.splice(0).map((runtime) => runtime.close()))
})

const encode = (message: NetworkMessage): string => {
  const result = encodeFrame(message)
  if (result._tag === 'Failure') throw result.failure
  return result.success
}

const nextMessage = (socket: WebSocket): Promise<NetworkMessage> => new Promise((resolve, reject) => {
  const handleError = (error: Error): void => {
    socket.off('message', handleMessage)
    reject(error)
  }
  const handleMessage = (data: WebSocket.RawData): void => {
    const decoded = decodeFrame(data.toString(), replicatedOwners)
    if (decoded._tag === 'Failure') return
    socket.off('message', handleMessage)
    socket.off('error', handleError)
    resolve(decoded.success)
  }
  socket.once('error', handleError)
  socket.on('message', handleMessage)
})

const nextMessageWithTag = <Tag extends NetworkMessage['_tag']>(socket: WebSocket, tag: Tag): Promise<Extract<NetworkMessage, { readonly _tag: Tag }>> => new Promise((resolve, reject) => {
  const handleError = (error: Error): void => {
    socket.off('message', handleMessage)
    reject(error)
  }
  const handleMessage = (data: WebSocket.RawData): void => {
    const decoded = decodeFrame(data.toString(), replicatedOwners)
    if (decoded._tag === 'Failure' || decoded.success._tag !== tag) return
    socket.off('message', handleMessage)
    socket.off('error', handleError)
    resolve(decoded.success as Extract<NetworkMessage, { readonly _tag: Tag }>)
  }
  socket.once('error', handleError)
  socket.on('message', handleMessage)
})

/** The server answers one socket in order, so these are all its replies to what was sent before the ping. */
const messagesBeforePong = (socket: WebSocket, nonce: number): Promise<ReadonlyArray<NetworkMessage>> => new Promise((resolve, reject) => {
  const received: Array<NetworkMessage> = []
  const handleError = (error: Error): void => {
    socket.off('message', handleMessage)
    reject(error)
  }
  const handleMessage = (data: WebSocket.RawData): void => {
    const decoded = decodeFrame(data.toString(), replicatedOwners)
    if (decoded._tag === 'Failure') return
    if (decoded.success._tag !== 'Pong' || decoded.success.nonce !== nonce) {
      received.push(decoded.success)
      return
    }
    socket.off('message', handleMessage)
    socket.off('error', handleError)
    resolve(received)
  }
  socket.once('error', handleError)
  socket.on('message', handleMessage)
})

const nextAuthoritativeSnapshot = (socket: WebSocket): Promise<Extract<NetworkMessage, { readonly _tag: 'AuthoritativeSnapshot' }>> => new Promise((resolve, reject) => {
  const handleError = (error: Error): void => {
    socket.off('message', handleMessage)
    reject(error)
  }
  const handleMessage = (data: WebSocket.RawData): void => {
    const decoded = decodeFrame(data.toString(), replicatedOwners)
    if (decoded._tag === 'Failure' || decoded.success._tag !== 'AuthoritativeSnapshot') return
    socket.off('message', handleMessage)
    socket.off('error', handleError)
    resolve(decoded.success)
  }
  socket.once('error', handleError)
  socket.on('message', handleMessage)
})

const connect = async (runtime: MultiplayerRuntime): Promise<WebSocket> => {
  const socket = new WebSocket(`ws://${runtime.host}:${String(runtime.port)}/ws`)
  await new Promise<void>((resolve, reject) => {
    socket.once('error', reject)
    socket.once('open', resolve)
  })
  return socket
}

type ResumeAccepted = Readonly<{
  _tag: 'PlayerResumeAccepted'
  player: string
  token: string
}>

const authenticate = async (
  socket: WebSocket,
  player: string,
  token?: string,
  registrationToken?: string,
): Promise<ResumeAccepted> => {
  const response = new Promise<ResumeAccepted>((resolve, reject) => {
    socket.once('error', reject)
    socket.once('message', (data) => {
      const value = JSON.parse(data.toString()) as ResumeAccepted
      if (value._tag !== 'PlayerResumeAccepted') reject(new Error('resume was not accepted'))
      else resolve(value)
    })
  })
  socket.send(JSON.stringify({
    _tag: 'PlayerResume',
    player,
    ...(token === undefined ? {} : { token }),
    ...(registrationToken === undefined ? {} : { registrationToken }),
  }))
  return response
}

const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex')

const waitForClose = (socket: WebSocket): Promise<number> => new Promise((resolve) => {
  socket.once('close', (code) => resolve(code))
})

describe('multiplayer WebSocket runtime', () => {
  it('resolves the legacy claims file from CLI before the environment', () => {
    expect(resolveMultiplayerRuntimeOptions(
      ['--legacy-player-claims-file', 'cli-claims.json'],
      { MULTIPLAYER_LEGACY_PLAYER_CLAIMS_FILE: 'env-claims.json' },
    ).legacyPlayerClaimsFile).toBe('cli-claims.json')
    expect(resolveMultiplayerRuntimeOptions(
      [],
      { MULTIPLAYER_LEGACY_PLAYER_CLAIMS_FILE: 'env-claims.json' },
    ).legacyPlayerClaimsFile).toBe('env-claims.json')
  })

  it('fails before binding when a non-loopback host lacks secure transport settings', async () => {
    await expect(startMultiplayerServer({
      host: '0.0.0.0',
      port: 0,
      worldId: 'overworld',
      seed: 0,
    })).rejects.toThrow(/tls-cert/)
  })

  it('propagates an invalid generated noise seed as a typed startup failure', async () => {
    const noiseSeed = NoiseSeed.result(Number.NaN)
    expect(Result.isFailure(noiseSeed)).toBe(true)
    if (!Result.isFailure(noiseSeed)) throw new Error('invalid noise seed unexpectedly produced a seed')

    const startResult = await startMultiplayerServer({
      host: '127.0.0.1',
      port: 0,
      worldId: 'invalid-noise-seed-world',
      seed: Number.NaN,
      installSignalHandlers: false,
    })
    expect(Result.isFailure(startResult)).toBe(true)
    if (Result.isFailure(startResult)) {
      expect(startResult.failure).toEqual({ _tag: 'GeneratedNoiseSeedFailure', failure: noiseSeed.failure })
    } else {
      await startResult.success.close()
      throw new Error('invalid noise seed unexpectedly started the server')
    }
  })

  it('rejects text frames above the protocol limit before command processing', async () => {
    const runtime = await startServer({
      host: '127.0.0.1',
      port: 0,
      worldId: 'runtime-world',
      seed: 73,
      installSignalHandlers: false,
    })
    runtimes.push(runtime)

    const socket = await connect(runtime)
    const closeCode = waitForClose(socket)
    socket.send('x'.repeat(WITHER_MAX_WIRE_LENGTH + 1))

    await expect(closeCode).resolves.toBe(1009)
  })

  it.each([
    { name: 'malformed frames', frame: '{not-json' },
    { name: 'binary frames', frame: Buffer.from('{not-json') },
    { name: 'oversized specialized frames', frame: `${' '.repeat(CRAFTING_MAX_WIRE_LENGTH)}{"_tag":"CraftingCommand"}` },
    {
      name: 'identity-spoofed frames',
      frame: encode({
        _tag: 'PlayerMove',
        player: 'other-player' as PlayerId,
        at: { x: 0, y: 64, z: 0 },
        facing: { yawRadians: 0, pitchRadians: 0 },
      }),
    },
  ])('closes an active socket for $name', async ({ frame }) => {
    const runtime = await startServer({
      host: '127.0.0.1',
      port: 0,
      worldId: 'runtime-world',
      seed: 73,
      installSignalHandlers: false,
    })
    runtimes.push(runtime)

    const socket = await connect(runtime)
    await authenticate(socket, 'runtime-player')
    const snapshotPromise = nextMessage(socket)
    socket.send(encode({
      _tag: 'PlayerJoin',
      player: 'runtime-player' as PlayerId,
      name: 'Runtime Player' as PlayerName,
      at: { x: 2, y: 64, z: 3 },
    }))
    await snapshotPromise

    const pong = nextMessageWithTag(socket, 'Pong')
    socket.send(encode({ _tag: 'Ping', nonce: 17 }))
    await expect(pong).resolves.toEqual({ _tag: 'Pong', nonce: 17 })

    const closeCode = waitForClose(socket)
    socket.send(frame)

    await expect(closeCode).resolves.toBe(1008)
  })

  it('does not join after rejecting a mismatched join on an authenticated socket', async () => {
    const runtime = await startServer({
      host: '127.0.0.1', port: 0, worldId: 'runtime-world', seed: 73, installSignalHandlers: false,
    })
    runtimes.push(runtime)

    const observer = await connect(runtime)
    await authenticate(observer, 'observer')
    const snapshot = nextMessage(observer)
    observer.send(encode({
      _tag: 'PlayerJoin', player: 'observer' as PlayerId, name: 'Observer' as PlayerName, at: { x: 0, y: 64, z: 0 },
    }))
    await snapshot

    const socket = await connect(runtime)
    const closed = waitForClose(socket)
    const observed = messagesBeforePong(observer, 42)
    const join = { _tag: 'PlayerJoin', name: 'Runtime Player' as PlayerName, at: { x: 0, y: 64, z: 0 } } as const
    const authentication = authenticate(socket, 'runtime-player')
    socket.send(encode({ ...join, player: 'other-player' as PlayerId }))
    socket.send(encode({ ...join, player: 'runtime-player' as PlayerId }))
    await authentication
    expect(await closed).toBe(1008)
    observer.send(encode({ _tag: 'Ping', nonce: 42 }))
    expect((await observed).filter((message) => message._tag === 'PlayerJoin' && message.player === 'runtime-player')).toEqual([])

    const replacement = await connect(runtime)
    await authenticate(replacement, 'runtime-player')
    const replacementSnapshot = nextMessage(replacement)
    replacement.send(encode({ ...join, player: 'runtime-player' as PlayerId }))
    expect((await replacementSnapshot)._tag).toBe('WorldSnapshot')
  })

  it('does not join after a binary frame arrives during the handshake', async () => {
    let releaseAuthentication!: () => void
    const authenticationGate = new Promise<void>((resolve) => { releaseAuthentication = resolve })
    let authenticationStarted!: () => void
    const authenticationPending = new Promise<void>((resolve) => { authenticationStarted = resolve })
    let binaryRejected!: () => void
    const binaryRejection = new Promise<void>((resolve) => { binaryRejected = resolve })
    const originalCreate = reconnectAuth.createReconnectAuth
    const createSpy = vi.spyOn(reconnectAuth, 'createReconnectAuth').mockImplementation(async (...args) => {
      const auth = await originalCreate(...args)
      return {
        ...auth,
        issue: async (player) => {
          if (player === 'runtime-player') {
            authenticationStarted()
            await authenticationGate
          }
          return auth.issue(player)
        },
      }
    })
    const close = WebSocket.prototype.close
    let rejectedSocket: WebSocket | undefined
    const closeSpy = vi.spyOn(WebSocket.prototype, 'close').mockImplementation(function (this: WebSocket, code, reason) {
      if (code === 1008) {
        if (reason?.toString() === 'invalid multiplayer frame') {
          rejectedSocket = this
          binaryRejected()
        }
        return
      }
      close.call(this, code, reason)
    })
    try {
      const runtime = await startServer({
        host: '127.0.0.1', port: 0, worldId: 'runtime-world', seed: 73, installSignalHandlers: false,
      })
      runtimes.push(runtime)
      const observer = await connect(runtime)
      await authenticate(observer, 'observer')
      const snapshot = nextMessage(observer)
      observer.send(encode({ _tag: 'PlayerJoin', player: 'observer' as PlayerId, name: 'Observer' as PlayerName, at: { x: 0, y: 64, z: 0 } }))
      await snapshot

      const socket = await connect(runtime)
      const closed = waitForClose(socket)
      const observed = messagesBeforePong(observer, 43)
      socket.send(JSON.stringify({ _tag: 'PlayerResume', player: 'runtime-player' }))
      await authenticationPending
      socket.send(encode({ _tag: 'PlayerJoin', player: 'runtime-player' as PlayerId, name: 'Runtime Player' as PlayerName, at: { x: 0, y: 64, z: 0 } }))
      socket.send(Buffer.from('invalid'))
      await binaryRejection
      releaseAuthentication()
      await new Promise<void>((resolve) => { setImmediate(resolve) })
      closeSpy.mockRestore()
      if (rejectedSocket === undefined) throw new Error('binary frame was not rejected')
      close.call(rejectedSocket, 1008, 'invalid multiplayer frame')
      expect(await closed).toBe(1008)
      observer.send(encode({ _tag: 'Ping', nonce: 43 }))
      expect((await observed).filter((message) =>
        (message._tag === 'PlayerJoin' || message._tag === 'PlayerLeave') && message.player === 'runtime-player',
      )).toEqual([])
    } finally {
      releaseAuthentication()
      closeSpy.mockRestore()
      createSpy.mockRestore()
    }
  })

  it('does not apply a valid move queued after an identity-spoofed move', async () => {
    const runtime = await startServer({
      host: '127.0.0.1', port: 0, worldId: 'runtime-world', seed: 73, installSignalHandlers: false,
    })
    runtimes.push(runtime)
    const observer = await connect(runtime)
    await authenticate(observer, 'observer')
    const observerSnapshot = nextMessage(observer)
    observer.send(encode({ _tag: 'PlayerJoin', player: 'observer' as PlayerId, name: 'Observer' as PlayerName, at: { x: 0, y: 64, z: 0 } }))
    await observerSnapshot
    const socket = await connect(runtime)
    await authenticate(socket, 'runtime-player')
    const snapshot = nextMessage(socket)
    socket.send(encode({ _tag: 'PlayerJoin', player: 'runtime-player' as PlayerId, name: 'Runtime Player' as PlayerName, at: { x: 0, y: 64, z: 0 } }))
    const joined = await snapshot
    if (joined._tag !== 'WorldSnapshot' || joined.players[0] === undefined) throw new Error('missing player snapshot')
    const player = joined.players.find((entry) => entry.player === 'runtime-player')
    if (player === undefined) throw new Error('missing joined player')
    const observed = messagesBeforePong(observer, 44)
    const closed = waitForClose(socket)
    const move = { _tag: 'PlayerMove', at: { ...player.at, x: player.at.x + 0.25 }, facing: { yawRadians: 0, pitchRadians: 0 } } as const
    socket.send(encode({ ...move, player: 'other-player' as PlayerId }))
    socket.send(encode({ ...move, player: 'runtime-player' as PlayerId }))
    expect(await closed).toBe(1008)
    observer.send(encode({ _tag: 'Ping', nonce: 44 }))
    expect((await observed).filter((message) => message._tag === 'PlayerMove' && message.player === 'runtime-player' && message.at.x === move.at.x)).toEqual([])
  })

  it('closes an active socket after PlayerLeave', async () => {
    const runtime = await startServer({
      host: '127.0.0.1',
      port: 0,
      worldId: 'runtime-world',
      seed: 73,
      installSignalHandlers: false,
    })
    runtimes.push(runtime)

    const socket = await connect(runtime)
    await authenticate(socket, 'runtime-player')
    const snapshotPromise = nextMessage(socket)
    socket.send(encode({
      _tag: 'PlayerJoin',
      player: 'runtime-player' as PlayerId,
      name: 'Runtime Player' as PlayerName,
      at: { x: 2, y: 64, z: 3 },
    }))
    await snapshotPromise

    const closeCode = waitForClose(socket)
    socket.send(encode({ _tag: 'PlayerLeave', player: 'runtime-player' as PlayerId }))

    await expect(closeCode).resolves.toBe(1000)
  })

  it('keeps an active socket open after an application-level movement rejection', async () => {
    const runtime = await startServer({
      host: '127.0.0.1',
      port: 0,
      worldId: 'runtime-world',
      seed: 73,
      installSignalHandlers: false,
    })
    runtimes.push(runtime)

    const socket = await connect(runtime)
    await authenticate(socket, 'runtime-player')
    const snapshotPromise = nextMessage(socket)
    socket.send(encode({
      _tag: 'PlayerJoin',
      player: 'runtime-player' as PlayerId,
      name: 'Runtime Player' as PlayerName,
      at: { x: 2, y: 64, z: 3 },
    }))
    const snapshot = await snapshotPromise
    const spawnAt = snapshot._tag === 'WorldSnapshot' ? snapshot.players[0]?.at : undefined
    expect(spawnAt).toBeDefined()
    if (spawnAt === undefined) throw new Error('authoritative spawn was not present in the snapshot')

    const correction = nextMessageWithTag(socket, 'PlayerMove')
    socket.send(encode({
      _tag: 'PlayerMove',
      player: 'runtime-player' as PlayerId,
      at: { x: 100, y: 200, z: 0 },
      facing: { yawRadians: 0, pitchRadians: 0 },
    }))
    await expect(correction).resolves.toMatchObject({ _tag: 'PlayerMove', at: spawnAt })

    const pong = nextMessageWithTag(socket, 'Pong')
    socket.send(encode({ _tag: 'Ping', nonce: 17 }))
    await expect(pong).resolves.toEqual({ _tag: 'Pong', nonce: 17 })
    expect(socket.readyState).toBe(WebSocket.OPEN)

    socket.close()
  })

  it('serves health and returns an authoritative snapshot after join', async () => {
    const runtime = await startServer({
      host: '127.0.0.1',
      port: 0,
      worldId: 'runtime-world',
      seed: 73,
      installSignalHandlers: false,
    })
    runtimes.push(runtime)

    const health = await fetch(`http://${runtime.host}:${String(runtime.port)}/health`)
    expect(health.status).toBe(200)
    expect(await health.json()).toEqual({ status: 'ok', world: 'runtime-world' })

    const socket = await connect(runtime)
    await authenticate(socket, 'runtime-player')
    const snapshotPromise = nextMessage(socket)
    const worldInfoPromise = nextMessageWithTag(socket, 'WorldInfo')
    socket.send(encode({
      _tag: 'PlayerJoin',
      player: 'runtime-player' as PlayerId,
      name: 'Runtime Player' as PlayerName,
      at: { x: 2, y: 64, z: 3 },
    }))
    const snapshot = await snapshotPromise
    await expect(worldInfoPromise).resolves.toEqual({ _tag: 'WorldInfo', world: 'runtime-world', seed: 73 })
    socket.close()

    expect(snapshot).toMatchObject({
      _tag: 'WorldSnapshot',
      world: 'runtime-world',
      seed: 73,
      players: [{
        player: 'runtime-player',
        name: 'Runtime Player',
        at: expect.not.objectContaining({ x: 2, y: 64, z: 3 }),
      }],
    })
  })

  it('reads generated underground gravel through the server terrain reader', () => {
    const terrain = makeTerrainReader(generatedChunkSource(valueOf(NoiseSeed.result(0))), makeMultiplayerServerCoreParts())
    let foundGravel = false
    for (let x = 0; x < 16 && !foundGravel; x += 1) {
      for (let z = 0; z < 16 && !foundGravel; z += 1) {
        for (let y = 0; y <= 40 && !foundGravel; y += 1) {
          foundGravel = valueOf(terrain.blockAt({ x, y, z })) === 'gravel'
        }
      }
    }
    expect(foundGravel).toBe(true)
  })

  it('reads a sealed underground lava pool through the server terrain reader', () => {
    const terrain = makeTerrainReader(generatedChunkSource(valueOf(NoiseSeed.result(0))), makeMultiplayerServerCoreParts())
    let sources = 0
    for (let x = -64; x < 64 && sources < 10; x += 1) {
      for (let z = -64; z < 64 && sources < 10; z += 1) {
        for (let y = 1; y <= 10 && sources < 10; y += 1) {
          if (valueOf(terrain.blockAt({ x, y, z })) !== 'lava') continue
          sources += 1
          for (const [dx, dy, dz] of [[0, -1, 0], [-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1]] as const) {
            const neighbour = valueOf(terrain.blockAt({ x: x + dx, y: y + dy, z: z + dz }))
            expect(neighbour).not.toBeNull()
            expect(neighbour).not.toBe('water')
          }
        }
      }
    }
    expect(sources).toBe(10)
  })

  it('reads the sloped river banks in the host terrain', () => {
    const seed = valueOf(NoiseSeed.result(20260728))
    const terrain = makeTerrainReader(generatedChunkSource(seed, { decorate: false }), makeMultiplayerServerCoreParts())
    const decorated = makeTerrainReader(generatedChunkSource(seed), makeMultiplayerServerCoreParts())
    const rises: Array<number> = []
    const waterY = 62
    for (let x = 32 * 16; x < 35 * 16; x += 1) {
      for (let z = -10 * 16; z < -7 * 16; z += 1) {
        if (valueOf(terrain.blockAt({ x, y: waterY, z })) === 'water') continue
        const besideWater = ([[-1, 0], [1, 0], [0, -1], [0, 1]] as const).some(([dx, dz]) =>
          Math.floor((x + dx) / 16) === Math.floor(x / 16)
          && Math.floor((z + dz) / 16) === Math.floor(z / 16)
          && valueOf(terrain.blockAt({ x: x + dx, y: waterY, z: z + dz })) === 'water')
        if (!besideWater) continue
        let y = 255
        while (y > 0 && valueOf(terrain.blockAt({ x, y, z })) === null) y -= 1
        expect(valueOf(decorated.blockAt({ x, y, z }))).toBe(valueOf(terrain.blockAt({ x, y, z })))
        rises.push(y - waterY)
      }
    }
    expect(rises.length).toBeGreaterThan(10)
    expect(rises.filter((rise) => rise >= 0 && rise <= 3).length / rises.length).toBeGreaterThanOrEqual(0.9)
  })

  it('reads covered oak crowns in generated forest terrain', () => {
    const terrain = makeTerrainReader(generatedChunkSource(valueOf(NoiseSeed.result(20260726))), makeMultiplayerServerCoreParts())
    let crowns = 0
    for (let x = -28 * 16; x < -20 * 16 && crowns < 3; x += 1) {
      for (let z = -52 * 16; z < -44 * 16 && crowns < 3; z += 1) {
        for (let y = 45; y < 210 && crowns < 3; y += 1) {
          if (valueOf(terrain.blockAt({ x, y, z })) !== 'oak_log') continue
          const above = valueOf(terrain.blockAt({ x, y: y + 1, z }))
          if (above === 'oak_log') continue
          expect(above).toBe('oak_leaves')
          crowns += 1
        }
      }
    }
    expect(crowns).toBe(3)
  })

  it('uses generated terrain, rejects invalid movement, and restores overrides after restart', async () => {
    const seed = 73
    const worldId = 'persistent-world'
    const authoritativeWorld = WorldId.make(worldId)
    const stateFile = join(await mkdtemp(join(tmpdir(), 'mc-compose-server-')), 'state.json')
    const terrain = makeTerrainReader(generatedChunkSource(valueOf(NoiseSeed.result(seed))), makeMultiplayerServerCoreParts())
    const playerAt = { x: 0, y: 200, z: 0 }

    const first = await startServer({
      host: '127.0.0.1', port: 0, worldId, seed, stateFile, installSignalHandlers: false,
    })
    runtimes.push(first)
    const socket = await connect(first)
    const firstAuth = await authenticate(socket, 'persistent-player')
    const firstSnapshot = nextMessage(socket)
    socket.send(encode({
      _tag: 'PlayerJoin', player: 'persistent-player' as PlayerId, name: 'Persistent Player' as PlayerName,
      at: playerAt,
    }))
    const joined = await firstSnapshot
    expect(joined).toMatchObject({
      _tag: 'WorldSnapshot',
      players: [expect.objectContaining({
        player: 'persistent-player',
        at: expect.not.objectContaining(playerAt),
      })],
    })
    const spawnAt = joined._tag === 'WorldSnapshot' ? joined.players[0]?.at : undefined
    expect(spawnAt).toBeDefined()
    if (spawnAt === undefined) throw new Error('authoritative spawn was not present in the snapshot')
    const block = { x: spawnAt.x, y: spawnAt.y - 1, z: spawnAt.z }
    const generatedBlockResult = terrain.blockAt(block)
    expect(Result.isFailure(generatedBlockResult)).toBe(false)
    if (Result.isFailure(generatedBlockResult)) throw generatedBlockResult.failure
    expect(generatedBlockResult.success).not.toBeNull()

    const correction = nextMessageWithTag(socket, 'PlayerMove')
    socket.send(encode({
      _tag: 'PlayerMove', player: 'persistent-player' as PlayerId,
      at: { x: 100, y: playerAt.y, z: 0 }, facing: { yawRadians: 0, pitchRadians: 0 },
    }))
    await expect(correction).resolves.toMatchObject({ _tag: 'PlayerMove', at: spawnAt })

    socket.close()
    await new Promise<void>((resolve) => socket.once('close', () => resolve()))
    const sameProcess = await connect(first)
    const secondAuth = await authenticate(sameProcess, 'persistent-player', firstAuth.token)
    const sameProcessSnapshot = nextMessage(sameProcess)
    sameProcess.send(encode({
      _tag: 'PlayerJoin', player: 'persistent-player' as PlayerId, name: 'Persistent Player' as PlayerName,
      at: { x: 50, y: 200, z: 50 },
    }))
    await expect(sameProcessSnapshot).resolves.toMatchObject({
      _tag: 'WorldSnapshot',
      players: [expect.objectContaining({ player: 'persistent-player', at: spawnAt })],
    })

    const fractionalAt = { x: spawnAt.x + 0.25, y: spawnAt.y, z: spawnAt.z + 0.5 }
    // Joining also sends the player its position, after the snapshot awaited above.
    const joinReplies = messagesBeforePong(sameProcess, 16)
    sameProcess.send(encode({ _tag: 'Ping', nonce: 16 }))
    await joinReplies
    const moveReplies = messagesBeforePong(sameProcess, 17)
    sameProcess.send(encode({
      _tag: 'PlayerMove', player: 'persistent-player' as PlayerId,
      at: fractionalAt, facing: { yawRadians: 0.5, pitchRadians: -0.25 },
    }))
    sameProcess.send(encode({ _tag: 'Ping', nonce: 17 }))
    // A rejected move is answered with a correction; the restart below reads the accepted position back.
    expect((await moveReplies).filter(({ _tag }) => _tag === 'PlayerMove')).toEqual([])

    const acceptedBreak = nextMessageWithTag(sameProcess, 'ReplicatedWorldDelta')
    sameProcess.send(encode({ _tag: 'BlockBreak', player: 'persistent-player' as PlayerId, world: authoritativeWorld, at: block }))
    await expect(acceptedBreak).resolves.toMatchObject({
      _tag: 'ReplicatedWorldDelta',
      blockChanges: [expect.objectContaining({ dimension: 'overworld', position: block, after: AIR_BLOCK_ID })],
    })

    const rejectedBreak = nextMessageWithTag(sameProcess, 'BlockMutationRejected')
    sameProcess.send(encode({ _tag: 'BlockBreak', player: 'persistent-player' as PlayerId, world: authoritativeWorld, at: block }))
    await expect(rejectedBreak).resolves.toMatchObject({
      _tag: 'BlockMutationRejected', player: 'persistent-player', world: worldId,
      at: block, operation: 'break', reason: 'missing-block',
    })
    const wrongWorldRejected = nextMessageWithTag(sameProcess, 'BlockMutationRejected')
    sameProcess.send(encode({
      _tag: 'BlockBreak', player: 'persistent-player' as PlayerId, world: WorldId.make('other-world'), at: block,
    }))
    await expect(wrongWorldRejected).resolves.toMatchObject({
      _tag: 'BlockMutationRejected', player: 'persistent-player', operation: 'break', reason: 'unauthorized-player',
    })
    const outOfReachRejected = nextMessageWithTag(sameProcess, 'BlockMutationRejected')
    sameProcess.send(encode({
      _tag: 'BlockBreak', player: 'persistent-player' as PlayerId,
      world: authoritativeWorld, at: { x: spawnAt.x + 100, y: spawnAt.y - 1, z: spawnAt.z },
    }))
    await expect(outOfReachRejected).resolves.toMatchObject({
      _tag: 'BlockMutationRejected', player: 'persistent-player', operation: 'break', reason: 'unauthorized-player',
    })
    const pong = nextMessageWithTag(sameProcess, 'Pong')
    sameProcess.send(encode({ _tag: 'Ping', nonce: 18 }))
    await expect(pong).resolves.toEqual({ _tag: 'Pong', nonce: 18 })
    expect(sameProcess.readyState).toBe(WebSocket.OPEN)
    await first.close()

    const second = await startServer({
      host: '127.0.0.1', port: 0, worldId, seed, stateFile, installSignalHandlers: false,
    })
    runtimes.push(second)
    const reconnect = await connect(second)
    await authenticate(reconnect, 'persistent-player', secondAuth.token)
    const restoredSnapshot = nextMessage(reconnect)
    reconnect.send(encode({
      _tag: 'PlayerJoin', player: 'persistent-player' as PlayerId, name: 'Persistent Player' as PlayerName,
      at: { x: 0, y: 200, z: 0 },
    }))
    const restored = await restoredSnapshot
    if (restored._tag !== 'WorldSnapshot') throw new Error('expected WorldSnapshot')
    expect(restored).toMatchObject({
      revision: expect.any(Number),
      players: [expect.objectContaining({ player: 'persistent-player', at: fractionalAt })],
    })
    expect(restored.blocks.some(({ at, block: restoredBlock }) => (
      restoredBlock === null
      && at.x === block.x
      && at.y === block.y
      && at.z === block.z
    ))).toBe(true)
    reconnect.close()
  })

  it('rejects active takeover, permits one lost-response recovery, and rejects replay and cross-player tokens', async () => {
    const runtime = await startServer({
      host: '127.0.0.1', port: 0, worldId: 'auth-world', seed: 73, installSignalHandlers: false,
    })
    runtimes.push(runtime)

    const incumbent = await connect(runtime)
    const firstAlice = await authenticate(incumbent, 'alice')
    const incumbentSnapshot = nextMessage(incumbent)
    incumbent.send(encode({
      _tag: 'PlayerJoin', player: 'alice' as PlayerId, name: 'Alice' as PlayerName,
      at: { x: 0, y: 200, z: 0 },
    }))
    await incumbentSnapshot

    const contender = await connect(runtime)
    const contenderClosed = waitForClose(contender)
    contender.send(JSON.stringify({ _tag: 'PlayerResume', player: 'alice', token: 'A'.repeat(43) }))
    await expect(contenderClosed).resolves.toBe(1008)

    const incumbentClosed = waitForClose(incumbent)
    incumbent.close()
    await incumbentClosed
    const replacement = await connect(runtime)
    const secondAlice = await authenticate(replacement, 'alice', firstAlice.token)
    const replacementSnapshot = nextMessage(replacement)
    replacement.send(encode({
      _tag: 'PlayerJoin', player: 'alice' as PlayerId, name: 'Alice' as PlayerName,
      at: { x: 0, y: 200, z: 0 },
    }))
    await replacementSnapshot
    const replacementClosed = waitForClose(replacement)
    replacement.close()
    await replacementClosed

    const recovery = await connect(runtime)
    const recoveredAlice = await authenticate(recovery, 'alice', firstAlice.token)
    const recoveryClosed = waitForClose(recovery)
    recovery.close()
    await recoveryClosed

    for (const replayedToken of [firstAlice.token, secondAlice.token]) {
      const replay = await connect(runtime)
      const replayClosed = waitForClose(replay)
      replay.send(JSON.stringify({ _tag: 'PlayerResume', player: 'alice', token: replayedToken }))
      await expect(replayClosed).resolves.toBe(1008)
    }

    const bob = await connect(runtime)
    await authenticate(bob, 'bob')
    const bobClosed = waitForClose(bob)
    bob.close()
    await bobClosed
    const crossPlayer = await connect(runtime)
    const crossPlayerClosed = waitForClose(crossPlayer)
    crossPlayer.send(JSON.stringify({ _tag: 'PlayerResume', player: 'bob', token: recoveredAlice.token }))
    await expect(crossPlayerClosed).resolves.toBe(1008)
  })

  it('accepts a tokenless resume of a known but currently-inactive player id, and retires the old token', async () => {
    const runtime = await startServer({
      host: '127.0.0.1', port: 0, worldId: 'lost-token-world', seed: 73, installSignalHandlers: false,
    })
    runtimes.push(runtime)

    // Establish 'carol' once, as an ordinary first join (no legacy claims involved),
    // then disconnect cleanly -- this is the same shape as closing a tab.
    const first = await connect(runtime)
    const firstCarol = await authenticate(first, 'carol')
    const firstSnapshot = nextMessage(first)
    first.send(encode({
      _tag: 'PlayerJoin', player: 'carol' as PlayerId, name: 'Carol' as PlayerName,
      at: { x: 0, y: 200, z: 0 },
    }))
    await firstSnapshot
    const firstClosed = waitForClose(first)
    first.close()
    await firstClosed

    // A second device, or a cleared browser, or the join form used again: same
    // player id, no resume token at all. Before the fix this always fell through
    // to a rejected handshake, permanently locking the id out of the server.
    const second = await connect(runtime)
    const secondCarol = await authenticate(second, 'carol')
    expect(secondCarol.token).not.toBe(firstCarol.token)
    const secondSnapshot = nextMessage(second)
    second.send(encode({
      _tag: 'PlayerJoin', player: 'carol' as PlayerId, name: 'Carol' as PlayerName,
      at: { x: 5, y: 200, z: 5 },
    }))
    await secondSnapshot
    const secondClosed = waitForClose(second)
    second.close()
    await secondClosed

    // The old token is retired by this recovery, not kept alive alongside the new
    // one -- a tokenless resume takes over the id rather than forking it.
    const staleReplay = await connect(runtime)
    const staleReplayClosed = waitForClose(staleReplay)
    staleReplay.send(JSON.stringify({ _tag: 'PlayerResume', player: 'carol', token: firstCarol.token }))
    await expect(staleReplayClosed).resolves.toBe(1008)
  })

  it('still rejects a tokenless resume while the same player id is actively connected', async () => {
    const runtime = await startServer({
      host: '127.0.0.1', port: 0, worldId: 'active-guard-world', seed: 73, installSignalHandlers: false,
    })
    runtimes.push(runtime)

    const incumbent = await connect(runtime)
    await authenticate(incumbent, 'dave')
    const incumbentSnapshot = nextMessage(incumbent)
    incumbent.send(encode({
      _tag: 'PlayerJoin', player: 'dave' as PlayerId, name: 'Dave' as PlayerName,
      at: { x: 0, y: 200, z: 0 },
    }))
    await incumbentSnapshot

    const contender = await connect(runtime)
    const contenderClosed = waitForClose(contender)
    contender.send(JSON.stringify({ _tag: 'PlayerResume', player: 'dave' }))
    await expect(contenderClosed).resolves.toBe(1008)

    incumbent.close()
  })

  it('refuses to start with a corrupt persisted state file', async () => {
    const stateFile = join(await mkdtemp(join(tmpdir(), 'mc-compose-server-')), 'state.json')
    await writeFile(stateFile, '{"format":1,"worldId":', 'utf8')

    await expect(startMultiplayerServer({
      host: '127.0.0.1',
      port: 0,
      worldId: 'corrupt-world',
      seed: 73,
      stateFile,
      installSignalHandlers: false,
    })).resolves.toEqual(Result.fail({ _tag: 'SavedServerStateFailure', filePath: stateFile, reason: 'invalid multiplayer state JSON' }))
  })

  it('lets legacy players reclaim a lost browser token and then rotates normally', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'mc-compose-server-'))
    const stateFile = join(directory, 'state.json')
    const claimsFile = join(directory, 'claims.json')
    const claims = {
      'inventory-player': 'inventory-secret',
      'vitals-player': 'vitals-secret',
      'position-player': 'position-secret',
    } as const
    await Promise.all([
      writeFile(stateFile, JSON.stringify({
        format: 1,
        worldId: 'legacy-claims-world',
        seed: 73,
        state: {
          revision: 0,
          blocks: [],
          inventories: [{ player: 'inventory-player', state: { slots: [], selectedSlot: 0 } }],
          vitals: [{ player: 'vitals-player', state: { health: 20, hunger: 20, experience: 0 } }],
          playerPositions: [{
            player: 'position-player',
            at: { x: 0, y: 200, z: 0 },
            facing: { yawRadians: 0, pitchRadians: 0 },
          }],
        },
      }), 'utf8'),
      writeFile(claimsFile, JSON.stringify({
        format: 1,
        players: Object.fromEntries(Object.entries(claims).map(([player, secret]) => [player, sha256(secret)])),
      }), 'utf8'),
    ])

    const runtime = await startServer({
      host: '127.0.0.1', port: 0, worldId: 'legacy-claims-world', seed: 73,
      stateFile, legacyPlayerClaimsFile: claimsFile, installSignalHandlers: false,
    })
    runtimes.push(runtime)

    for (const [player, secret] of Object.entries(claims)) {
      const socket = await connect(runtime)
      const registered = await authenticate(socket, player, undefined, secret)
      const closed = waitForClose(socket)
      socket.close()
      await closed

      const reclaimedSocket = await connect(runtime)
      const reclaimed = await authenticate(reclaimedSocket, player, undefined, secret)
      expect(reclaimed.token).not.toBe(registered.token)
      const reclaimedClosed = waitForClose(reclaimedSocket)
      reclaimedSocket.close()
      await reclaimedClosed

      const reconnect = await connect(runtime)
      const rotated = await authenticate(reconnect, player, reclaimed.token)
      expect(rotated.token).not.toBe(reclaimed.token)
      const reconnectClosed = waitForClose(reconnect)
      reconnect.close()
      await reconnectClosed
    }
  })

  it.each([
    { name: 'claims are not configured', claims: undefined, registrationToken: 'legacy-secret' },
    { name: 'the player claim is missing', claims: {}, registrationToken: 'legacy-secret' },
    { name: 'the registration token is wrong', claims: { 'legacy-player': 'correct-secret' }, registrationToken: 'wrong-secret' },
  ])('fails closed for a legacy player when $name', async ({ claims, registrationToken }) => {
    const directory = await mkdtemp(join(tmpdir(), 'mc-compose-server-'))
    const stateFile = join(directory, 'state.json')
    const claimsFile = claims === undefined ? undefined : join(directory, 'claims.json')
    await writeFile(stateFile, JSON.stringify({
      format: 1,
      worldId: 'legacy-fail-closed-world',
      seed: 73,
      state: {
        revision: 0,
        blocks: [],
        inventories: [{ player: 'legacy-player', state: { slots: [], selectedSlot: 0 } }],
      },
    }), 'utf8')
    if (claimsFile !== undefined && claims !== undefined) {
      await writeFile(claimsFile, JSON.stringify({
        format: 1,
        players: Object.fromEntries(Object.entries(claims).map(([player, secret]) => [player, sha256(secret)])),
      }), 'utf8')
    }

    const runtime = await startServer({
      host: '127.0.0.1', port: 0, worldId: 'legacy-fail-closed-world', seed: 73,
      stateFile, ...(claimsFile === undefined ? {} : { legacyPlayerClaimsFile: claimsFile }),
      installSignalHandlers: false,
    })
    runtimes.push(runtime)
    const socket = await connect(runtime)
    const closed = waitForClose(socket)
    socket.send(JSON.stringify({ _tag: 'PlayerResume', player: 'legacy-player', registrationToken }))
    await expect(closed).resolves.toBe(1008)
  })

  it('rejects a non-string registration token during PlayerResume decoding', async () => {
    const runtime = await startServer({
      host: '127.0.0.1', port: 0, worldId: 'strict-resume-world', seed: 73, installSignalHandlers: false,
    })
    runtimes.push(runtime)
    const socket = await connect(runtime)
    const closed = waitForClose(socket)
    socket.send(JSON.stringify({ _tag: 'PlayerResume', player: 'new-player', registrationToken: 123 }))
    await expect(closed).resolves.toBe(1008)
  })

  it('restores legacy block-only persisted state with authority defaults', async () => {
    const stateFile = join(await mkdtemp(join(tmpdir(), 'mc-compose-server-')), 'state.json')
    await writeFile(stateFile, JSON.stringify({
      format: 1,
      worldId: 'legacy-world',
      seed: 73,
      state: { revision: 2, blocks: [{ at: { x: 1, y: 64, z: 1 }, block: null }] },
    }), 'utf8')

    const runtime = await startServer({
      host: '127.0.0.1',
      port: 0,
      worldId: 'legacy-world',
      seed: 73,
      stateFile,
      installSignalHandlers: false,
    })
    runtimes.push(runtime)

    const socket = await connect(runtime)
    await authenticate(socket, 'legacy-player')
    const snapshot = nextMessage(socket)
    socket.send(encode({
      _tag: 'PlayerJoin', player: 'legacy-player' as PlayerId, name: 'Legacy Player' as PlayerName,
      at: { x: 0, y: 200, z: 0 },
    }))
    const restored = await snapshot
    if (restored._tag !== 'WorldSnapshot') throw new Error('expected WorldSnapshot')
    expect(restored.revision).toBe(2)
    expect(restored.blocks.some(({ at, block }) => (
      block === null && at.x === 1 && at.y === 64 && at.z === 1
    ))).toBe(true)
    socket.close()
  })

  it('migrates legacy containers to full chest state', async () => {
    const stateFile = join(await mkdtemp(join(tmpdir(), 'mc-compose-server-')), 'state.json')
    await writeFile(stateFile, JSON.stringify({
      format: 1,
      worldId: 'legacy-container-world',
      seed: 73,
      state: {
        revision: 2,
        blocks: [{ at: { x: 1, y: 64, z: 1 }, block: 'chest' }],
        containers: [{ containerId: 'legacy-container-world:1,64,1', slots: [{ item: 'apple', count: 2 }] }],
      },
    }), 'utf8')

    const runtime = await startServer({
      host: '127.0.0.1',
      port: 0,
      worldId: 'legacy-container-world',
      seed: 73,
      stateFile,
      installSignalHandlers: false,
    })
    runtimes.push(runtime)

    const socket = await connect(runtime)
    await authenticate(socket, 'legacy-container-player')
    const authoritativeSnapshot = nextAuthoritativeSnapshot(socket)
    socket.send(encode({
      _tag: 'PlayerJoin', player: 'legacy-container-player' as PlayerId, name: 'Legacy Container Player' as PlayerName,
      at: { x: 0, y: 200, z: 0 },
    }))
    await expect(authoritativeSnapshot).resolves.toMatchObject({
      containers: [{
        containerId: 'legacy-container-world:1,64,1',
        kind: 'chest',
        slots: [{ item: 'apple', count: 2 }, ...Array.from({ length: 26 }, () => null)],
      }],
    })
    socket.close()
  })

  it.each([1, 2, 3].flatMap((format) => [
    { name: 'revision', state: { revision: Number.MAX_SAFE_INTEGER + 1 }, fieldPath: 'state', reason: 'invalid saved server state' },
    { name: 'wither snapshot', state: { wither: {} }, fieldPath: 'state', reason: 'invalid saved server state' },
    { name: 'wither revision', state: { witherRevision: -1 }, fieldPath: 'state', reason: 'invalid saved server state' },
    { name: 'lever position', state: { levers: [{ at: {}, active: true }] }, fieldPath: 'state', reason: 'invalid saved server state' },
    { name: 'ender dragon encounter', state: { enderDragon: {} }, fieldPath: 'state', reason: 'invalid saved server state' },
    { name: 'ender dragon revision', state: { enderDragonRevision: -1 }, fieldPath: 'state', reason: 'invalid saved server state' },
    { name: 'brewing stand state', state: { brewingStands: [{ at: { x: 0, y: 0, z: 0 }, state: {} }] },
      fieldPath: 'brewingStands', reason: format === 3 ? 'invalid-wire' : 'invalid legacy brewing state' },
    { name: 'status effect state', state: { statusEffects: [{ player: 'alice', state: {} }] }, fieldPath: 'statusEffects', reason: 'invalid status effect state' },
    { name: 'thrown item id', state: { thrownItems: [7] }, fieldPath: 'state', reason: 'invalid saved server state' },
    { name: 'anvil name slot', state: { anvilNames: [{ player: 'alice', names: [{ slot: -1, name: 'x' }] }] }, fieldPath: 'state', reason: 'invalid saved server state' },
    { name: 'enchanted item', state: { enchantments: [{ player: 'alice', seed: 1, items: [{ slot: 0, item: {} }] }] }, fieldPath: 'state', reason: 'invalid saved server state' },
  ].map((entry) => ({ ...entry, format }))))('refuses format $format persisted authority state with invalid $name', async ({ format, state: invalidState, fieldPath, reason }) => {
    const stateFile = join(await mkdtemp(join(tmpdir(), 'mc-compose-server-')), 'state.json')
    await writeFile(stateFile, JSON.stringify({
      format, worldId: 'invalid-authority-boundary-world', seed: 73,
      state: { revision: 0, blocks: [], ...invalidState },
    }), 'utf8')

    await expect(startMultiplayerServer({
      host: '127.0.0.1', port: 0, worldId: 'invalid-authority-boundary-world', seed: 73,
      stateFile, installSignalHandlers: false,
    })).resolves.toEqual(Result.fail({ _tag: 'SavedServerStateFailure', fieldPath, reason, filePath: stateFile }))
  })

  it.each([1, 2, 3])('refuses format %s persisted authority state with invalid nested values', async (format) => {
    const stateFile = join(await mkdtemp(join(tmpdir(), 'mc-compose-server-')), 'state.json')
    await writeFile(stateFile, JSON.stringify({
      format,
      worldId: 'invalid-authority-world',
      seed: 73,
      state: {
        revision: 0,
        blocks: [],
        inventories: [{ player: 'player', state: { slots: [], selectedSlot: -1 } }],
      },
    }), 'utf8')

    await expect(startMultiplayerServer({
      host: '127.0.0.1',
      port: 0,
      worldId: 'invalid-authority-world',
      seed: 73,
      stateFile,
      installSignalHandlers: false,
    })).resolves.toEqual(Result.fail({ _tag: 'SavedServerStateFailure', fieldPath: 'state', reason: 'invalid saved server state', filePath: stateFile }))
  })
})

const messageWithTag = <Tag extends NetworkMessage['_tag']>(
  received: ReadonlyArray<NetworkMessage>,
  tag: Tag,
): Extract<NetworkMessage, { readonly _tag: Tag }> => {
  const found = received.find((message) => message._tag === tag)
  if (found === undefined) throw new Error(`${tag} was not received`)
  return found as Extract<NetworkMessage, { readonly _tag: Tag }>
}

describe('joining the realm that holds the player', () => {
  const player = PlayerId.make('traveller')
  const joinRealm = async (socket: WebSocket): Promise<ReadonlyArray<NetworkMessage>> => {
    const replies = messagesBeforePong(socket, 1)
    socket.send(encode({ _tag: 'PlayerJoin', player, name: PlayerName.make('Traveller'), at: { x: 0, y: 64, z: 0 } }))
    socket.send(encode({ _tag: 'Ping', nonce: 1 }))
    return replies
  }
  const savedRealm = (worldId: string, health: number, x?: number) => JSON.stringify({
    format: 1,
    worldId,
    seed: 73,
    state: {
      revision: 0,
      blocks: [],
      inventories: [{ player, state: { slots: [{ item: 'stone', count: 3 }], selectedSlot: 0 } }],
      vitals: [{ player, state: { health, hunger: 17, experience: 0 } }],
      playerPositions: x === undefined ? [] : [{ player, at: { x, y: 200, z: 0 }, facing: { yawRadians: 0, pitchRadians: 0 } }],
    },
  })
  const startSaved = async (saves: Readonly<Record<string, string>>): Promise<MultiplayerRuntime> => {
    const directory = await mkdtemp(join(tmpdir(), 'mc-compose-server-'))
    const stateFile = join(directory, 'state.json')
    const legacyPlayerClaimsFile = join(directory, 'claims.json')
    await Promise.all([
      writeFile(legacyPlayerClaimsFile, JSON.stringify({ format: 1, players: { [player]: sha256('traveller-secret') } }), 'utf8'),
      ...Object.entries(saves).map(([suffix, save]) => writeFile(`${stateFile}${suffix}`, save, 'utf8')),
    ])
    const runtime = await startServer({
      host: '127.0.0.1', port: 0, worldId: 'overworld', seed: 73,
      stateFile, legacyPlayerClaimsFile, installSignalHandlers: false,
    })
    runtimes.push(runtime)
    return runtime
  }

  const firstSlot = ({ inventories }: Extract<NetworkMessage, { readonly _tag: 'AuthoritativeSnapshot' }>) =>
    inventories.find((inventory) => inventory.player === player)?.state.slots[0]
  const nether = WorldId.make('nether')
  const enterNether = async (runtime: MultiplayerRuntime) => {
    const socket = await connect(runtime)
    const { token } = await authenticate(socket, player, undefined, 'traveller-secret')
    const overworld = messageWithTag(await joinRealm(socket), 'WorldSnapshot')
    const spawnAt = overworld.players.find((present) => present.player === player)?.at
    if (spawnAt === undefined) throw new Error('the player did not join the overworld')
    const transfer = nextMessageWithTag(socket, 'RealmTransferSnapshot')
    socket.send(encode({
      _tag: 'NetherPortalUseCommand', commandId: CommandId.make('enter-nether'), player, world: overworld.world,
      expectedRevision: overworld.revision, portal: { x: spawnAt.x - 1, y: spawnAt.y, z: spawnAt.z },
    }))
    const arrived = await transfer
    expect(arrived.destinationWorld).toBe(nether)
    return { socket, token, arrived }
  }
  const rejoin = async (runtime: MultiplayerRuntime, socket: WebSocket, token: string) => {
    const closed = waitForClose(socket)
    socket.close()
    await closed
    const reconnected = await connect(runtime)
    await authenticate(reconnected, player, token)
    return { reconnected, replies: await joinRealm(reconnected) }
  }

  it('keeps a player who died in the nether dead across a reconnect, until they respawn', async () => {
    const runtime = await startSaved({ '': savedRealm('overworld', 20) })
    const { socket, token, arrived } = await enterNether(runtime)
    const died = nextAuthoritativeSnapshot(socket)
    socket.send(encodePlayerDamageCommand({
      _tag: 'PlayerDamageCommand', commandId: 'fatal-damage', player, world: nether,
      expectedRevision: arrived.worldSnapshot.revision, amount: 20,
    }))
    socket.send(encode({ _tag: 'AuthoritativeResyncRequest', world: nether }))
    expect((await died).vitals).toEqual([{ player, state: expect.objectContaining({ health: 0 }) }])

    const { reconnected, replies } = await rejoin(runtime, socket, token)
    const rejoined = messageWithTag(replies, 'AuthoritativeSnapshot')
    expect(rejoined.vitals).toEqual([{ player, state: expect.objectContaining({ health: 0 }) }])
    expect(rejoined.world).toBe(nether)
    expect(messageWithTag(replies, 'WorldSnapshot').world).toBe(nether)
    expect(messageWithTag(replies, 'PlayerMove')).toMatchObject({ player, world: nether })

    const respawned = nextMessageWithTag(reconnected, 'PlayerVitalsDelta')
    reconnected.send(encode({
      _tag: 'PlayerVitalsCommand', commandId: CommandId.make('respawn'), player, world: nether,
      expectedRevision: rejoined.revision, action: 'respawn',
    }))
    await expect(respawned).resolves.toMatchObject({ player, world: nether, state: { health: 20 } })
  })

  it('keeps the items of a player who reconnects in the nether and returns through the portal', async () => {
    const runtime = await startSaved({ '': savedRealm('overworld', 20) })
    const { socket, token, arrived } = await enterNether(runtime)
    expect(firstSlot(arrived.authoritativeSnapshot)).toEqual({ item: 'stone', count: 3 })

    const { reconnected, replies } = await rejoin(runtime, socket, token)
    const rejoined = messageWithTag(replies, 'AuthoritativeSnapshot')
    expect(firstSlot(rejoined)).toEqual({ item: 'stone', count: 3 })

    const transfer = nextMessageWithTag(reconnected, 'RealmTransferSnapshot')
    reconnected.send(encode({
      _tag: 'NetherPortalUseCommand', commandId: CommandId.make('leave-nether'), player, world: nether,
      expectedRevision: rejoined.revision, portal: { x: arrived.at.x + 1, y: arrived.at.y, z: arrived.at.z },
    }))
    const returned = await transfer
    expect(returned.destinationWorld).toBe('overworld')
    expect(firstSlot(returned.authoritativeSnapshot)).toEqual({ item: 'stone', count: 3 })
  })

  it.each([
    { realm: 'nether', health: 0 },
    { realm: 'nether', health: 7 },
    { realm: 'end', health: 0 },
    { realm: 'end', health: 7 },
  ])('restores a player saved in the $realm with $health health and their items after a restart', async ({ realm, health }) => {
    const runtime = await startSaved({ [`.${realm}`]: savedRealm(realm, health, 4) })
    const socket = await connect(runtime)
    await authenticate(socket, player, undefined, 'traveller-secret')
    const replies = await joinRealm(socket)
    const authority = messageWithTag(replies, 'AuthoritativeSnapshot')
    expect(authority.world).toBe(realm)
    expect(authority.vitals).toEqual([{ player, state: { health, hunger: 17, experience: 0 } }])
    expect(firstSlot(authority)).toEqual({ item: 'stone', count: 3 })
    expect(messageWithTag(replies, 'PlayerMove')).toMatchObject({ player, world: realm, at: { x: 4, y: 200, z: 0 } })
  })

  it('joins the overworld when an older save holds the player there and in the nether', async () => {
    const runtime = await startSaved({ '': savedRealm('overworld', 7, 2), '.nether': savedRealm('nether', 0, 4) })
    const socket = await connect(runtime)
    await authenticate(socket, player, undefined, 'traveller-secret')
    const authority = messageWithTag(await joinRealm(socket), 'AuthoritativeSnapshot')
    expect(authority.world).toBe('overworld')
    expect(authority.vitals).toEqual([{ player, state: { health: 7, hunger: 17, experience: 0 } }])
  })

  describe('resuming while the old connection is still open', () => {
    const playing = async () => {
      const runtime = await startSaved({ '': savedRealm('overworld', 20) })
      const socket = await connect(runtime)
      const { token } = await authenticate(socket, player, undefined, 'traveller-secret')
      const authority = messageWithTag(await joinRealm(socket), 'AuthoritativeSnapshot')
      return { runtime, socket, token, authority }
    }
    const dropOneStone = (socket: WebSocket, commandId: string, expectedRevision: number): void => {
      socket.send(encode({
        _tag: 'PlayerInventoryCommand', commandId: CommandId.make(commandId), player, world: WorldId.make('overworld'),
        expectedRevision, action: { _tag: 'drop-item', source: 0, count: 1, destination: 'world' },
      }))
    }
    const resume = async (runtime: MultiplayerRuntime, token?: string) => {
      const socket = await connect(runtime)
      const reply = new Promise<Readonly<{ accepted: boolean; code?: number; reason?: string }>>((resolve) => {
        socket.once('message', () => resolve({ accepted: true }))
        socket.once('close', (code, reason) => resolve({ accepted: false, code, reason: reason.toString() }))
      })
      socket.send(JSON.stringify({ _tag: 'PlayerResume', player, ...(token === undefined ? {} : { token }) }))
      return { socket, reply: await reply }
    }
    const alreadyConnected = { accepted: false, code: 1008, reason: 'player id already connected' }
    const resync = async (socket: WebSocket, nonce: number) => {
      const replies = messagesBeforePong(socket, nonce)
      socket.send(encode({ _tag: 'AuthoritativeResyncRequest', world: WorldId.make('overworld') }))
      socket.send(encode({ _tag: 'Ping', nonce }))
      return messageWithTag(await replies, 'AuthoritativeSnapshot')
    }

    it('replaces the old connection for the current token and keeps what the player just did', async () => {
      const { runtime, socket, token, authority } = await playing()
      const dropped = messagesBeforePong(socket, 2)
      dropOneStone(socket, 'drop-before-reconnect', authority.revision)
      socket.send(encode({ _tag: 'Ping', nonce: 2 }))
      await dropped

      const evicted = new Promise<readonly [number, string]>((resolve) => {
        socket.once('close', (code, reason) => resolve([code, reason.toString()]))
      })
      const replacement = await resume(runtime, token)
      expect(replacement.reply).toEqual({ accepted: true })
      await expect(evicted).resolves.toEqual([1008, 'player id reconnected'])

      const replies = await joinRealm(replacement.socket)
      expect(firstSlot(messageWithTag(replies, 'AuthoritativeSnapshot'))).toEqual({ item: 'stone', count: 2 })
      expect(messageWithTag(replies, 'WorldSnapshot').players.map((present) => present.player)).toEqual([player])
    })

    it('keeps the old connection for a missing, unknown, or superseded token', async () => {
      const first = await playing()
      const closed = waitForClose(first.socket)
      first.socket.close()
      await closed
      const incumbent = await connect(first.runtime)
      await authenticate(incumbent, player, first.token)
      await joinRealm(incumbent)

      for (const token of [undefined, 'A'.repeat(43), first.token]) {
        expect((await resume(first.runtime, token)).reply).toEqual(alreadyConnected)
      }
      expect(firstSlot(await resync(incumbent, 3))).toEqual({ item: 'stone', count: 3 })
    })

    it('ignores what the replaced connection sends and its late close', async () => {
      const { runtime, socket, token, authority } = await playing()
      // A half-open connection: the server's close frame is not answered until the socket is resumed.
      socket.pause()
      const replacement = await resume(runtime, token)
      expect(replacement.reply).toEqual({ accepted: true })
      expect((await resume(runtime)).reply).toEqual(alreadyConnected)
      await joinRealm(replacement.socket)

      dropOneStone(socket, 'drop-after-eviction', authority.revision)
      const closed = waitForClose(socket)
      socket.resume()
      await closed

      expect((await resume(runtime)).reply).toEqual(alreadyConnected)
      expect(firstSlot(await resync(replacement.socket, 4))).toEqual({ item: 'stone', count: 3 })
    })

    it('admits only one of two simultaneous resumes', async () => {
      const { runtime, token } = await playing()
      const replies = await Promise.all([resume(runtime, token), resume(runtime, token)])
      expect(replies.map(({ reply }) => reply).sort((left, right) => Number(right.accepted) - Number(left.accepted)))
        .toEqual([{ accepted: true }, alreadyConnected])
    })
  })

  it.each(['nether', 'end'])('requires the registration secret to claim a player saved only in the %s', async (realm) => {
    const runtime = await startSaved({ [`.${realm}`]: savedRealm(realm, 7, 4) })
    const socket = await connect(runtime)
    const closed = waitForClose(socket)
    socket.send(JSON.stringify({ _tag: 'PlayerResume', player }))
    await expect(closed).resolves.toBe(1008)
  })
})
