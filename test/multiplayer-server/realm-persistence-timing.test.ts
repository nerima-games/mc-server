import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { CommandId, decodeFrame, encodeFrame, PlayerId, PlayerName, type NetworkMessage } from '@nerima-games/mx-multiplayer'
import { Option, Result } from 'effect'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'

import type { MultiplayerServerState } from '../../apps/multiplayer-server/core'
import { startMultiplayerServer, writeServerState, type MultiplayerRuntime } from '../../apps/multiplayer-server/main'
import type { Realm } from '../../apps/multiplayer-server/realm-persistence'
import { replicatedOwners } from './codec'

const disk = vi.hoisted(() => ({
  heldPath: '',
  release: (): void => undefined,
  released: Promise.resolve(),
  commits: new Map<string, number>(),
  hold(path: string) {
    this.heldPath = path
    this.released = new Promise<void>((resolve) => { this.release = resolve })
  },
}))

const trace = vi.hoisted(() => ({
  on: false,
  startedAt: 0,
  events: [] as Array<string>,
  add(kind: string, path: string) {
    if (!this.on) return
    const name = path.replace(/^.*\/state\.json/, 'S').replace(/\.\d+\.[0-9a-f-]+\.tmp$/, '')
    this.events.push(`${String(Math.round(performance.now() - this.startedAt))} ${kind} ${name}`)
  },
}))

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...actual,
    writeFile: async (...args: Parameters<typeof actual.writeFile>) => {
      trace.add('write', String(args[0]))
      await actual.writeFile(...args)
    },
    rename: async (...args: Parameters<typeof actual.rename>) => {
      const path = String(args[1])
      if (path === disk.heldPath) {
        trace.add('held', path)
        await disk.released
      }
      await actual.rename(...args)
      disk.commits.set(path, (disk.commits.get(path) ?? 0) + 1)
      trace.add('commit', path)
    },
  }
})

vi.mock('../../apps/multiplayer-server/realm-persistence', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../apps/multiplayer-server/realm-persistence')>()
  return {
    ...actual,
    createRealmPersistence: (...args: Parameters<typeof actual.createRealmPersistence>) => {
      const made = actual.createRealmPersistence(...args)
      return {
        drain: made.drain,
        request: (realm: Realm, state: MultiplayerServerState) => {
          trace.add('request', realm)
          made.request(realm, state)
        },
      }
    },
  }
})

const player = PlayerId.make('traveller')
const secret = 'traveller-secret'
const directories: Array<string> = []
const runtimes: Array<MultiplayerRuntime> = []

afterEach(async () => {
  disk.release()
  disk.heldPath = ''
  await Promise.all(runtimes.splice(0).map((runtime) => runtime.close()))
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true })))
  vi.restoreAllMocks()
})

const savedRealm = (held?: Readonly<{ item: 'stone' | 'dirt'; sequence?: number; at?: MultiplayerServerState['blocks'][number]['at'] }>): MultiplayerServerState => ({
  revision: 0, blocks: [], timeWeather: { timeOfDay: 6000, weather: 'clear' }, containers: [], furnaces: [], villagerTrades: [],
  inventories: held === undefined ? [] : [{ player, state: { slots: [{ item: held.item, count: 3 }], selectedSlot: 0 } }],
  vitals: held === undefined ? [] : [{ player, state: { health: 7, hunger: 17, experience: 0 } }],
  playerPositions: held?.at === undefined ? [] : [{ player, at: held.at, facing: { yawRadians: 0, pitchRadians: 0 } }],
  ...(held?.sequence === undefined ? {} : { playerSequences: [{ player, sequence: held.sequence }] }),
})

const makeSaves = async (saves: Readonly<Partial<Record<'overworld' | 'nether' | 'end', MultiplayerServerState>>>): Promise<string> => {
  const directory = await mkdtemp(join(tmpdir(), 'mc-server-realms-'))
  directories.push(directory)
  await writeFile(join(directory, 'claims.json'), JSON.stringify({
    format: 1, players: { [player]: createHash('sha256').update(secret).digest('hex') },
  }), 'utf8')
  for (const [world, save] of Object.entries(saves)) {
    const path = join(directory, world === 'overworld' ? 'state.json' : `state.json.${world}`)
    Result.getOrThrow(await writeServerState(path, world, 73, save))
  }
  return directory
}

const start = async (directory: string): Promise<MultiplayerRuntime> => {
  const runtime = Result.getOrThrow(await startMultiplayerServer({
    host: '127.0.0.1', port: 0, worldId: 'overworld', seed: 73, installSignalHandlers: false,
    stateFile: join(directory, 'state.json'), legacyPlayerClaimsFile: join(directory, 'claims.json'),
  }))
  runtimes.push(runtime)
  return runtime
}

const nextMessage = <Tag extends NetworkMessage['_tag']>(socket: WebSocket, tag: Tag): Promise<Extract<NetworkMessage, { readonly _tag: Tag }>> =>
  new Promise((resolve) => {
    const receive = (data: WebSocket.RawData): void => {
      const decoded = decodeFrame(data.toString(), replicatedOwners)
      if (Result.isFailure(decoded) || decoded.success._tag !== tag) return
      socket.off('message', receive)
      resolve(decoded.success as Extract<NetworkMessage, { readonly _tag: Tag }>)
    }
    socket.on('message', receive)
  })

const joinServer = async (runtime: MultiplayerRuntime) => {
  const socket = new WebSocket(`ws://127.0.0.1:${String(runtime.port)}/ws`)
  await once(socket, 'open')
  const authenticated = once(socket, 'message')
  socket.send(JSON.stringify({ _tag: 'PlayerResume', player, registrationToken: secret }))
  await authenticated
  const world = nextMessage(socket, 'WorldSnapshot')
  const authority = nextMessage(socket, 'AuthoritativeSnapshot')
  socket.send(Result.getOrThrow(encodeFrame({
    _tag: 'PlayerJoin', player, name: PlayerName.make('Traveller'), at: { x: 0, y: 64, z: 0 },
  })))
  return { socket, world: await world, authority: await authority }
}

const enterNether = async ({ socket, world }: Awaited<ReturnType<typeof joinServer>>) => {
  const at = Option.getOrThrow(Option.fromUndefinedOr(world.players.find((present) => present.player === player))).at
  const arrived = nextMessage(socket, 'RealmTransferSnapshot')
  socket.send(Result.getOrThrow(encodeFrame({
    _tag: 'NetherPortalUseCommand', commandId: CommandId.make('enter-nether'), player, world: world.world,
    expectedRevision: world.revision, portal: { x: at.x - 1, y: at.y, z: at.z },
  })))
  return arrived
}

const files = { left: 'state.json', arrived: 'state.json.nether' } as const
const ROUNDS = 6
const LIMIT_MS = 20_000

const cases = Array.from({ length: ROUNDS }, (_, round) =>
  (['left', 'arrived'] as const).flatMap((watched) =>
    (round % 2 === 0 ? [true, false] : [false, true]).map((hold) => ({ round, watched, hold })))).flat()

describe('how long two saves of one realm take after a move', () => {
  it.each(cases)('round $round, watching the realm $watched, other realm held: $hold', async ({ round, watched, hold }) => {
    const directory = await makeSaves({ overworld: savedRealm({ item: 'stone' }), nether: savedRealm() })
    const file = join(directory, files[watched])
    const other = join(directory, files[watched === 'left' ? 'arrived' : 'left'])
    const joined = await joinServer(await start(directory))
    trace.events = []
    trace.startedAt = performance.now()
    trace.on = true
    if (hold) disk.hold(other)
    await enterNether(joined)
    trace.add('armed', '')
    const armedAt = performance.now()
    const base = disk.commits.get(file) ?? 0
    const otherBase = disk.commits.get(other) ?? 0
    const commits: number[] = []
    const gaps: number[] = []
    let lastAt = armedAt
    while (commits.length < 2 && lastAt - armedAt < LIMIT_MS) {
      await new Promise<void>((resolve) => { setTimeout(resolve, 1) })
      const now = performance.now()
      gaps.push(now - lastAt)
      lastAt = now
      while (commits.length < 2 && (disk.commits.get(file) ?? 0) > base + commits.length) commits.push(Math.round(now - armedAt))
    }
    trace.on = false
    console.log(`PROBE ${JSON.stringify({
      round, watched, hold, base, commits,
      otherCommits: (disk.commits.get(other) ?? 0) - otherBase,
      longestGap: Math.round(Math.max(...gaps)),
      meanGap: Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length),
      events: round < 2 ? trace.events.slice(0, 60) : [],
    })}`)
    expect(commits).toHaveLength(2)
  }, 60_000)
})
