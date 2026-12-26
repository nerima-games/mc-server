import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { copyFile, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { CommandId, decodeFrame, encodeFrame, PlayerId, PlayerName, type NetworkMessage } from '@nerima-games/mx-multiplayer'
import { Option, Result } from 'effect'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'

import type { MultiplayerServerState } from '../../apps/multiplayer-server/core'
import { loadServerState, startMultiplayerServer, writeServerState, type MultiplayerRuntime } from '../../apps/multiplayer-server/main'
import { createRealmPersistence, type Realm } from '../../apps/multiplayer-server/realm-persistence'
import { replicatedOwners } from './codec'

/** Holds the last step of a save to `path`, so a test sees the disk as a crash at that moment would leave it. */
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

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...actual,
    rename: async (...args: Parameters<typeof actual.rename>) => {
      const path = String(args[1])
      if (path === disk.heldPath) await disk.released
      await actual.rename(...args)
      disk.commits.set(path, (disk.commits.get(path) ?? 0) + 1)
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

const stop = async (runtime: MultiplayerRuntime): Promise<void> => {
  runtimes.splice(runtimes.indexOf(runtime), 1)
  await runtime.close()
}

const nextMessage = <Tag extends NetworkMessage['_tag']>(
  socket: WebSocket,
  tag: Tag,
  matches: (message: Extract<NetworkMessage, { readonly _tag: Tag }>) => boolean = () => true,
): Promise<Extract<NetworkMessage, { readonly _tag: Tag }>> =>
  new Promise((resolve) => {
    const receive = (data: WebSocket.RawData): void => {
      const decoded = decodeFrame(data.toString(), replicatedOwners)
      if (Result.isFailure(decoded) || decoded.success._tag !== tag) return
      const message = decoded.success as Extract<NetworkMessage, { readonly _tag: Tag }>
      if (!matches(message)) return
      socket.off('message', receive)
      resolve(message)
    }
    socket.on('message', receive)
  })

const firstItem = ({ inventories }: Extract<NetworkMessage, { readonly _tag: 'AuthoritativeSnapshot' }>) =>
  inventories.find((inventory) => inventory.player === player)?.state.slots[0]?.item

/** `firstTick` resolves once the realm the player joined has finished its first tick with them in it. */
const joinServer = async (runtime: MultiplayerRuntime) => {
  const socket = new WebSocket(`ws://127.0.0.1:${String(runtime.port)}/ws`)
  await once(socket, 'open')
  const authenticated = once(socket, 'message')
  socket.send(JSON.stringify({ _tag: 'PlayerResume', player, registrationToken: secret }))
  await authenticated
  const world = nextMessage(socket, 'WorldSnapshot')
  const authority = nextMessage(socket, 'AuthoritativeSnapshot')
  const ticked = nextMessage(socket, 'WorldTimeWeatherDelta')
  socket.send(Result.getOrThrow(encodeFrame({
    _tag: 'PlayerJoin', player, name: PlayerName.make('Traveller'), at: { x: 0, y: 64, z: 0 },
  })))
  return { socket, world: await world, authority: await authority, firstTick: async () => { await ticked } }
}

/** Resolves once the nether has finished its first tick with the player in it: only then does it send them its time. */
const enterNether = async ({ socket, world }: Awaited<ReturnType<typeof joinServer>>) => {
  const at = Option.getOrThrow(Option.fromUndefinedOr(world.players.find((present) => present.player === player))).at
  const arrived = nextMessage(socket, 'RealmTransferSnapshot')
  const ticked = nextMessage(socket, 'WorldTimeWeatherDelta', (delta) => delta.world !== world.world)
  socket.send(Result.getOrThrow(encodeFrame({
    _tag: 'NetherPortalUseCommand', commandId: CommandId.make('enter-nether'), player, world: world.world,
    expectedRevision: world.revision, portal: { x: at.x - 1, y: at.y, z: at.z },
  })))
  await arrived
  await ticked
}

const nextCommits = async (path: string, count: number): Promise<void> => {
  const target = (disk.commits.get(path) ?? 0) + count
  await expect.poll(() => disk.commits.get(path) ?? 0).toBeGreaterThanOrEqual(target)
}

const stateOf = async (path: string) => JSON.parse(await readFile(path, 'utf8')).state
const supersededFiles = async (directory: string) =>
  (await readdir(directory)).filter((name) => name.includes('.superseded-')).sort()

describe('a player held by the saves of two realms', () => {
  it('joins the realm the player moved to last', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const directory = await makeSaves({
      nether: savedRealm({ item: 'stone', sequence: 1, at: { x: 4, y: 200, z: 0 } }),
      end: savedRealm({ item: 'dirt', sequence: 2, at: { x: 4, y: 200, z: 0 } }),
    })
    const { authority } = await joinServer(await start(directory))
    expect(authority.world).toBe('end')
    expect(firstItem(authority)).toBe('dirt')
  })

  it('keeps the record an older save did not order, whatever later saves and moves write', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const directory = await makeSaves({
      overworld: savedRealm(),
      nether: savedRealm({ item: 'stone', at: { x: 4, y: 200, z: 0 } }),
      end: savedRealm({ item: 'dirt', at: { x: 4, y: 200, z: 0 } }),
    })
    const unselected = await stateOf(join(directory, 'state.json.end'))

    const runtime = await start(directory)
    const files = await supersededFiles(directory)
    expect(files).toEqual([expect.stringMatching(/^state\.json\.end\.superseded-[0-9a-f]{64}\.json$/)])
    const kept = join(directory, String(files[0]))
    expect(warned).toHaveBeenCalledWith('Multiplayer player records superseded', { players: [player], path: kept })
    const written = await readFile(kept, 'utf8')
    const { inventories, vitals, playerPositions } = JSON.parse(written).state
    expect(inventories[0].state.slots[0]).toMatchObject(unselected.inventories[0].state.slots[0])
    expect({ vitals, playerPositions }).toEqual({ vitals: unselected.vitals, playerPositions: unselected.playerPositions })

    const { authority, firstTick } = await joinServer(runtime)
    expect(authority.world).toBe('nether')
    expect(firstItem(authority)).toBe('stone')
    await firstTick()
    await nextCommits(join(directory, 'state.json.end'), 1)
    await stop(runtime)
    expect((await stateOf(join(directory, 'state.json.end'))).inventories).toEqual([])
    expect(await readFile(kept, 'utf8')).toBe(written)

    await stop(await start(directory))
    expect(await supersededFiles(directory)).toEqual(files)
    expect(await readFile(kept, 'utf8')).toBe(written)
  })
})

describe('a crash while a player moves between realms', () => {
  it('finds the player with their items when only the realm they left was saved', async () => {
    const directory = await makeSaves({ overworld: savedRealm({ item: 'stone' }), nether: savedRealm() })
    const overworldFile = join(directory, 'state.json')
    const runtime = await start(directory)
    const joined = await joinServer(runtime)
    disk.hold(`${overworldFile}.nether`)
    await enterNether(joined)
    await nextCommits(overworldFile, 2)

    const crashed = await makeSaves({})
    await copyFile(overworldFile, join(crashed, 'state.json'))
    await copyFile(`${overworldFile}.nether`, join(crashed, 'state.json.nether'))
    const { authority } = await joinServer(await start(crashed))
    expect(authority.world).toBe('overworld')
    expect(firstItem(authority)).toBe('stone')

    disk.release()
    await stop(runtime)
    expect((await stateOf(overworldFile)).inventories).toEqual([])
    const nether = await stateOf(`${overworldFile}.nether`)
    expect(nether.inventories).toHaveLength(1)
    expect(nether.playerSequences).toEqual([{ player, sequence: 1 }])
  })

  it('finds the player where they arrived when only that realm was saved', async () => {
    const directory = await makeSaves({ overworld: savedRealm({ item: 'stone' }), nether: savedRealm() })
    const overworldFile = join(directory, 'state.json')
    const runtime = await start(directory)
    const joined = await joinServer(runtime)
    disk.hold(overworldFile)
    await enterNether(joined)
    await nextCommits(`${overworldFile}.nether`, 2)

    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const crashed = await makeSaves({})
    await copyFile(overworldFile, join(crashed, 'state.json'))
    await copyFile(`${overworldFile}.nether`, join(crashed, 'state.json.nether'))
    const { authority } = await joinServer(await start(crashed))
    expect(authority.world).toBe('nether')
    expect(firstItem(authority)).toBe('stone')
    expect(await supersededFiles(crashed)).toHaveLength(1)
  })
})

describe('saves of a player who leaves a realm', () => {
  const holding = (sequence: number | undefined): MultiplayerServerState => ({
    revision: 0, blocks: [], timeWeather: { timeOfDay: 6000, weather: 'clear' }, containers: [], furnaces: [], villagerTrades: [],
    inventories: [], playerPositions: [],
    vitals: sequence === undefined ? [] : [{ player, state: { health: 20, hunger: 20, experience: sequence } }],
    playerSequences: sequence === undefined ? [] : [{ player, sequence }],
  })
  const makeDisk = () => {
    const held = new Map<Realm, number | undefined>()
    const waiting: Array<() => void> = []
    const blocked = new Set<Realm>()
    const persistence = createRealmPersistence(
      { overworld: holding(4), nether: undefined, end: undefined },
      async (realm, { vitals }) => {
        if (blocked.has(realm)) await new Promise<void>((resolve) => { waiting.push(resolve) })
        expect(vitals.length).toBeLessThanOrEqual(1)
        held.set(realm, vitals[0]?.state.experience)
      },
      (failure) => { throw failure },
    )
    const open = (): void => {
      blocked.clear()
      for (const resolve of waiting.splice(0)) resolve()
    }
    return { held, blocked, persistence, open }
  }
  const settle = () => new Promise<void>((resolve) => { setImmediate(resolve) })

  it('drops the record only once the realm they arrived in is saved', async () => {
    const { held, blocked, persistence, open } = makeDisk()
    blocked.add('nether')
    persistence.request('overworld', holding(undefined))
    persistence.request('nether', holding(5))
    await settle()
    expect([...held]).toEqual([['overworld', 4]])
    persistence.request('overworld', holding(undefined))
    await settle()
    expect([...held]).toEqual([['overworld', 4]])

    open()
    await persistence.drain()
    expect(Object.fromEntries(held)).toEqual({ overworld: undefined, nether: 5 })
  })

  it('keeps one current record when the player returns before the first arrival is saved', async () => {
    const { held, blocked, persistence, open } = makeDisk()
    blocked.add('nether')
    persistence.request('overworld', holding(undefined))
    persistence.request('nether', holding(5))
    persistence.request('nether', holding(undefined))
    persistence.request('overworld', holding(6))
    await settle()
    expect([...held]).toEqual([['overworld', 6]])

    open()
    await persistence.drain()
    expect(Object.fromEntries(held)).toEqual({ overworld: 6, nether: undefined })
  })
})

describe('loading the numbers of realm moves', () => {
  it.each([
    ['is not a list', {}],
    ['holds a negative number', [{ player, sequence: -1 }]],
    ['holds an entry without a player', [{ sequence: 1 }]],
  ])('refuses a save whose player sequences %s', async (_case, playerSequences) => {
    const directory = await makeSaves({ overworld: savedRealm() })
    const path = join(directory, 'state.json')
    const save = JSON.parse(await readFile(path, 'utf8'))
    await writeFile(path, JSON.stringify({ ...save, state: { ...save.state, playerSequences } }), 'utf8')
    expect(Result.isFailure(await loadServerState(path, 'overworld', 73))).toBe(true)
  })
})
