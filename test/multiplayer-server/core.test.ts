import { replicatedOwners } from './codec'
import {
  PROTOCOL_VERSION,
  TransferIdSchema,
  decodeFrame,
  encodeFrame,
  CommandId,
  EntityId,
  type NetworkMessage,
  type PlayerId,
  type PlayerName,
  type WireText,
  type WorldId,
} from '@nerima-games/mx-multiplayer'
import { blockIndex, CHUNK_VOLUME, type Dimension } from '@nerima-games/mc-worldgen'
import { brewingState, itemStack, CHEST_CONTAINER_CAPACITY } from '@nerima-games/mc-sim'
import { AIR_BLOCK_ID, blockIdOf, EncodedBlockStateSchema, EnchantmentLevel, itemStackFromUnknown } from '@nerima-games/mc-kernel'
import { Option, Result, Schema } from 'effect'
import { describe, expect, it } from 'vitest'

import { makeMultiplayerServerCore, type MultiplayerServerOptions, type MultiplayerServerState, type ReceiveResult } from '../../apps/multiplayer-server/core'
import { decodeAnvilWireMessage } from '../../apps/multiplayer-shared/anvil-network'
import { airTerrain, terrainFrom } from './terrain'
import { makeMultiplayerServerCoreParts } from '../../apps/multiplayer-server/entrypoints/core-parts'
import { decodeEnderDragonWireMessage, type EnderDragonWireMessage } from '../../apps/multiplayer-shared/ender-dragon-network'
import { decodeEnchantingWireMessage } from '../../apps/multiplayer-shared/enchanting-network'
import { decodeSleepWireMessage, type SleepWireMessage } from '../../apps/multiplayer-shared/sleep-network'
import { decodeWitherWireMessage, type WitherWireMessage } from '../../apps/multiplayer-shared/wither-network'

// Zero is the default block state; the kernel codec validates it.
const DEFAULT_BLOCK_STATE = Result.getOrThrow(Schema.decodeUnknownResult(EncodedBlockStateSchema)(0))
const STONE_BLOCK = Option.getOrThrow(blockIdOf('stone'))

const playerId = (value: string): PlayerId => value as PlayerId
const playerName = (value: string): PlayerName => value as PlayerName
const worldId = (value: string): WorldId => value as WorldId

const frame = (message: NetworkMessage): WireText => {
  const result = encodeFrame(message)
  if (result._tag === 'Failure') throw result.failure
  return result.success
}

const messages = (frames: ReadonlyArray<WireText>): ReadonlyArray<NetworkMessage> =>
  frames.filter((wire) => decodeSleepWireMessage(wire) === undefined && decodeWitherWireMessage(wire) === undefined && decodeEnderDragonWireMessage(wire) === undefined && decodeAnvilWireMessage(wire) === undefined && decodeEnchantingWireMessage(wire) === undefined).map((wire) => {
    const result = decodeFrame(wire, replicatedOwners)
    if (result._tag === 'Failure') throw result.failure
    return result.success
  })

const sleepMessages = (frames: ReadonlyArray<WireText>): ReadonlyArray<SleepWireMessage> =>
  frames.flatMap((wire) => {
    const message = decodeSleepWireMessage(wire)
    return message === undefined ? [] : [message]
  })

const witherMessages = (frames: ReadonlyArray<WireText>): ReadonlyArray<WitherWireMessage> =>
  frames.flatMap((wire) => {
    const message = decodeWitherWireMessage(wire)
    return message === undefined ? [] : [message]
  })

const enderDragonMessages = (frames: ReadonlyArray<WireText>): ReadonlyArray<EnderDragonWireMessage> =>
  frames.flatMap((wire) => {
    const message = decodeEnderDragonWireMessage(wire)
    return message === undefined ? [] : [message]
  })

const anvilMessages = (frames: ReadonlyArray<WireText>) =>
  frames.flatMap((wire) => {
    const message = decodeAnvilWireMessage(wire)
    return message === undefined ? [] : [message]
  })

const enchantingMessages = (frames: ReadonlyArray<WireText>) =>
  frames.flatMap((wire) => {
    const message = decodeEnchantingWireMessage(wire)
    return message === undefined ? [] : [message]
  })

const join = (player: string, name = player): Extract<NetworkMessage, { readonly _tag: 'PlayerJoin' }> => ({
  _tag: 'PlayerJoin',
  player: playerId(player),
  name: playerName(name),
  at: { x: 0, y: 64, z: 0 },
})

const witherStructureAt = ({ x, y, z }: Readonly<{ x: number; y: number; z: number }>): string | null => {
  const blocks = new Map([
    ['0,64,0', 'soul_sand'],
    ['-1,65,0', 'soul_sand'],
    ['0,65,0', 'soul_sand'],
    ['1,65,0', 'soul_sand'],
    ['-1,66,0', 'wither_skeleton_skull'],
    ['0,66,0', 'wither_skeleton_skull'],
    ['1,66,0', 'wither_skeleton_skull'],
  ])
  return blocks.get(`${String(x)},${String(y)},${String(z)}`) ?? null
}

const makeFixture = (
  blockAt: (position: Readonly<{ x: number; y: number; z: number }>) => string | null = () => null,
  timeOfDay = 6_000,
  spawnAt: { x: number; y: number; z: number } = { x: 0, y: 64, z: 0 },
  initialWeather: 'clear' | 'rain' | 'thunder' = 'clear',
  dimension: Dimension = 'overworld',
  options: Pick<MultiplayerServerOptions, 'staticBlocks' | 'onEndPortalUse' | 'onNetherPortalUse' | 'bounds'> & Partial<Pick<MultiplayerServerOptions, 'parts'>> & Readonly<{
    metadata?: Partial<Pick<MultiplayerServerState, 'blocks' | 'inventories' | 'vitals' | 'anvilNames' | 'enchantments' | 'containers' | 'furnaces' | 'brewingStands' | 'witherRevision' | 'statusEffects' | 'enderDragon'>>
  }> = {},
) => {
  const { metadata, ...serverOptions } = options
  const sent = new Map<string, Array<WireText>>()
  const persisted: Array<MultiplayerServerState> = []
  let nowMs = 0
  const server = Result.getOrThrow(makeMultiplayerServerCore({
    worldId: 'world-1',
    dimension,
    seed: 42,
    allowedBlocks: new Set(['stone', 'dirt']),
    bounds: { minX: -10, maxX: 10, minY: 0, maxY: 100, minZ: -10, maxZ: 10 },
    chunkSource: terrainFrom(blockAt),
    parts: makeMultiplayerServerCoreParts(),
    spawnAt,
    ...serverOptions,
    now: () => nowMs,
    onStateChanged: (state) => { persisted.push(state) },
    initialState: {
      revision: 0,
      blocks: [],
      inventories: [
        { player: playerId('alice'), state: { slots: [{ item: 'stone', count: 16 }, { item: 'dirt', count: 16 }], selectedSlot: 0 } },
        { player: playerId('bob'), state: { slots: [{ item: 'stone', count: 16 }, { item: 'dirt', count: 16 }], selectedSlot: 0 } },
      ],
      vitals: [],
      timeWeather: { timeOfDay, weather: initialWeather },
      containers: [],
      furnaces: [],
      villagerTrades: [],
      ...metadata,
    },
  }))
  const connect = (clientId: string): Array<WireText> => {
    const out: Array<WireText> = []
    sent.set(clientId, out)
    expect(server.connect(clientId, (wire) => out.push(wire))).toBe(true)
    return out
  }
  const receive = (clientId: string, message: NetworkMessage): ReceiveResult =>
    server.receive(clientId, frame(message))
  const receiveSleep = (clientId: string, message: SleepWireMessage): ReceiveResult =>
    server.receive(clientId, JSON.stringify(message) as WireText)
  const receiveWither = (clientId: string, message: WitherWireMessage): ReceiveResult =>
    server.receive(clientId, JSON.stringify(message) as WireText)
  const receiveEnderDragon = (clientId: string, message: EnderDragonWireMessage): ReceiveResult =>
    server.receive(clientId, JSON.stringify(message) as WireText)
  const advanceTime = (elapsedMs: number): void => { nowMs += elapsedMs }
  const tick = (elapsedMs: number): void => { expect(Result.isSuccess(server.tick(elapsedMs))).toBe(true) }
  return { server, sent, persisted, connect, receive, receiveSleep, receiveWither, receiveEnderDragon, advanceTime, tick }
}

/**
 * The whole state the core holds in memory. A join persists all of it, so an observer joining reads it without a
 * core getter; compare two fixtures that both had the observer join.
 */
const wholeStateAfterObserverJoins = (fixture: ReturnType<typeof makeFixture>): MultiplayerServerState => {
  fixture.connect('socket-observer')
  fixture.persisted.length = 0
  expect(fixture.receive('socket-observer', join('observer')).accepted).toBe(true)
  const [state, ...rest] = fixture.persisted
  if (state === undefined || rest.length > 0) throw new Error('an observer join persists the state exactly once')
  return state
}

describe('authoritative multiplayer server core', () => {
  it('starts a world without saved state at sunrise', () => {
    const server = Result.getOrThrow(makeMultiplayerServerCore({
      worldId: 'world-1',
      seed: 42,
      allowedBlocks: new Set(['stone']),
      spawnAt: { x: 0, y: 64, z: 0 },
      chunkSource: airTerrain,
      parts: makeMultiplayerServerCoreParts(),
    }))

    const frames: Array<WireText> = []
    expect(server.connect('socket-a', (wire) => frames.push(wire))).toBe(true)
    server.receive('socket-a', frame(join('alice')))

    expect(messages(frames)).toContainEqual(expect.objectContaining({
      _tag: 'AuthoritativeSnapshot', timeWeather: { timeOfDay: 0, weather: 'clear' },
    }))
  })

  it('validates a loaded chunk edit the same way whichever cell of the chunk is read', () => {
    const server = Result.getOrThrow(makeMultiplayerServerCore({
      worldId: 'world-1',
      seed: 42,
      allowedBlocks: new Set(['stone']),
      spawnAt: { x: 0, y: 64, z: 0 },
      chunkSource: airTerrain,
      parts: makeMultiplayerServerCoreParts(),
      initialState: {
        revision: 0,
        blocks: [{ at: { x: 0, y: 64, z: 0 }, block: 'legacy_unknown' }],
        inventories: [],
        vitals: [],
        timeWeather: { timeOfDay: 6_000, weather: 'clear' },
        containers: [],
        furnaces: [],
        villagerTrades: [],
      },
    }))
    const expected = Result.fail({ _tag: 'BlockOverrideNotInRegistry', at: { x: 0, y: 64, z: 0 }, block: 'legacy_unknown' })
    expect(server.readPistonCell({ x: 0, y: 64, z: 0 })).toEqual(expected)
    expect(server.readPistonCell({ x: 1, y: 64, z: 0 })).toEqual(expected)
  })

  it('overrides the client-reported join position with spawn and self-corrects the player', () => {
    const spawnAt = { x: 3, y: 70, z: -4 }
    const fixture = makeFixture(() => null, 6_000, spawnAt)
    const aliceFrames = fixture.connect('socket-a')

    const reportedJoin = join('alice', 'Alice')
    expect(fixture.receive('socket-a', {
      ...reportedJoin,
      at: { x: 9, y: 99, z: 9 },
    }).accepted).toBe(true)

    expect(messages(aliceFrames).slice(0, 3)).toEqual([
      expect.objectContaining({
        _tag: 'WorldSnapshot',
        players: [expect.objectContaining({ player: 'alice', at: spawnAt })],
      }),
      { _tag: 'ReplicatedWorldSnapshot', world: worldId('world-1'), revision: 0, owners: [], blocks: [] },
      expect.objectContaining({
        _tag: 'PlayerMove',
        player: 'alice',
        at: spawnAt,
        facing: { yawRadians: 0, pitchRadians: 0 },
      }),
    ])
  })

  it('binds identity on join and snapshots the mutual roster', () => {
    const fixture = makeFixture()
    const aliceFrames = fixture.connect('socket-a')
    const bobFrames = fixture.connect('socket-b')

    expect(fixture.receive('socket-a', join('alice', 'Alice')).accepted).toBe(true)
    expect(messages(aliceFrames)[0]).toMatchObject({
      _tag: 'WorldSnapshot',
      world: 'world-1',
      seed: 42,
      revision: 0,
      players: [{ player: 'alice', name: 'Alice' }],
    })

    expect(messages(aliceFrames).filter((message) => message._tag === 'WorldInfo')).toEqual([
      { _tag: 'WorldInfo', world: 'world-1', seed: 42 },
    ])
    expect(fixture.receive('socket-b', join('bob', 'Bob')).accepted).toBe(true)
    expect(messages(bobFrames).filter((message) => message._tag === 'WorldInfo')).toEqual([
      { _tag: 'WorldInfo', world: 'world-1', seed: 42 },
    ])
    expect(messages(aliceFrames).filter((message) => message._tag === 'WorldInfo')).toHaveLength(1)
    expect(messages(bobFrames)[0]).toMatchObject({
      _tag: 'WorldSnapshot',
      players: [{ player: 'alice' }, { player: 'bob' }],
    })
    expect(messages(aliceFrames).at(-2)).toMatchObject({ _tag: 'PlayerJoin', player: 'bob' })
  })

  it('sends a rejoining dead player’s health to existing players', () => {
    const fixture = makeFixture(() => null, 6_000, undefined, 'clear', 'overworld', {
      metadata: { vitals: [{ player: playerId('bob'), state: { health: 0, hunger: 17, experience: 0 } }] },
    })
    fixture.connect('socket-b')
    expect(fixture.receive('socket-b', join('bob')).accepted).toBe(true)
    expect(Result.isSuccess(fixture.server.disconnect('socket-b'))).toBe(true)
    const aliceFrames = fixture.connect('socket-a')
    fixture.connect('socket-b2')
    expect(fixture.receive('socket-a', join('alice')).accepted).toBe(true)
    expect(fixture.receive('socket-b2', join('bob')).accepted).toBe(true)
    expect(messages(aliceFrames)).toContainEqual(expect.objectContaining({
      _tag: 'PlayerVitalsDelta', player: 'bob', state: expect.objectContaining({ health: 0 }),
    }))
  })

  it('rejects duplicate ids, pre-join traffic, and identity spoofing', () => {
    const fixture = makeFixture()
    fixture.connect('socket-a')
    fixture.connect('socket-b')
    fixture.receive('socket-a', join('alice'))

    expect(fixture.receive('socket-b', join('alice'))).toEqual({ accepted: false, reason: 'duplicate-player' })
    expect(fixture.receive('socket-b', {
      _tag: 'PlayerMove',
      player: playerId('bob'),
      at: { x: 1, y: 64, z: 1 },
      facing: { yawRadians: 0, pitchRadians: 0 },
    })).toEqual({ accepted: false, reason: 'join-required' })

    fixture.receive('socket-b', join('bob'))
    expect(fixture.receive('socket-b', {
      _tag: 'PlayerMove',
      player: playerId('alice'),
      at: { x: 9, y: 64, z: 9 },
      facing: { yawRadians: 0, pitchRadians: 0 },
    })).toEqual({ accepted: false, reason: 'identity-spoof' })
    expect(fixture.server.snapshot().players.find((player) => player.player === playerId('alice'))?.at).toEqual({ x: 0, y: 64, z: 0 })
  })

  it('rejects server-only replicated world messages from clients', () => {
    const fixture = makeFixture()
    fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    const before = fixture.server.snapshot()

    expect(fixture.server.receive('socket-a', JSON.stringify({
      protocolVersion: PROTOCOL_VERSION,
      message: {
        _tag: 'ReplicatedWorldSnapshot',
        world: 'world-1',
        revision: 0,
        blocks: [],
        owners: [],
      },
    }) as WireText)).toEqual({ accepted: false, reason: 'identity-spoof' })
    expect(fixture.server.snapshot()).toEqual(before)
  })

  it('rejects decodable server-only snapshot transfer frames from clients without changing state', () => {
    const fixture = makeFixture()
    const frames = fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    const before = fixture.server.snapshot()
    frames.length = 0

    // Snapshot transfer frames carry no owner state, so they decode without a registry and reach
    // the server-only message check.
    const transferId = Result.getOrThrow(Schema.decodeUnknownResult(TransferIdSchema)('transfer-1'))
    expect(fixture.receive('socket-a', { _tag: 'ReplicatedWorldSnapshotEnd', transferId }))
      .toEqual({ accepted: false, reason: 'identity-spoof' })
    expect(fixture.server.snapshot()).toEqual(before)
    expect(frames).toEqual([])
  })

  it('sends accepted movement to the other players only, and chat to everyone', () => {
    const fixture = makeFixture()
    const aliceFrames = fixture.connect('socket-a')
    const bobFrames = fixture.connect('socket-b')
    fixture.receive('socket-a', join('alice'))
    fixture.receive('socket-b', join('bob'))
    aliceFrames.length = 0
    bobFrames.length = 0

    const move: NetworkMessage = {
      _tag: 'PlayerMove',
      player: playerId('alice'),
      at: { x: 4, y: 65, z: -2 },
      facing: { yawRadians: 1.25, pitchRadians: -0.5 },
    }
    const chat: NetworkMessage = { _tag: 'Chat', player: playerId('alice'), text: 'hello' }
    expect(fixture.receive('socket-a', move).accepted).toBe(true)
    expect(fixture.receive('socket-a', chat).accepted).toBe(true)

    expect(messages(aliceFrames)).toEqual([chat])
    expect(messages(bobFrames)).toEqual([
      expect.objectContaining({ ...move, world: 'world-1' }),
      chat,
    ])
    expect(fixture.server.snapshot().players.find((player) => player.player === playerId('alice'))).toMatchObject({
      at: move.at,
      facing: move.facing,
    })
  })

  it('rejects movement that exceeds the speed limit or intersects generated terrain', () => {
    const fixture = makeFixture(({ x, y, z }) => x === 1 && y === 64 && z === 0 ? 'stone' : null)
    const aliceFrames = fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    aliceFrames.length = 0

    const move = (at: { x: number; y: number; z: number }): ReceiveResult => fixture.receive('socket-a', {
      _tag: 'PlayerMove',
      player: playerId('alice'),
      at,
      facing: { yawRadians: 1, pitchRadians: 0 },
    })
    expect(move({ x: 9, y: 64, z: 0 })).toEqual({ accepted: false, reason: 'invalid-movement' })
    expect(move({ x: 1, y: 64, z: 0 })).toEqual({ accepted: false, reason: 'invalid-movement' })
    expect(fixture.server.snapshot().players[0]?.at).toEqual({ x: 0, y: 64, z: 0 })
    expect(messages(aliceFrames)).toEqual([
      expect.objectContaining({ _tag: 'PlayerMove', at: { x: 0, y: 64, z: 0 } }),
      expect.objectContaining({ _tag: 'PlayerMove', at: { x: 0, y: 64, z: 0 } }),
    ])
  })

  it('rejects pathing through terrain even when the reported destination is clear', () => {
    const fixture = makeFixture(({ x, y, z }) => x === 1 && y === 64 && z === 0 ? 'stone' : null)
    fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))

    expect(fixture.receive('socket-a', {
      _tag: 'PlayerMove', player: playerId('alice'), at: { x: 3, y: 64, z: 0 }, facing: { yawRadians: 0, pitchRadians: 0 },
    })).toEqual({ accepted: false, reason: 'invalid-movement' })
    expect(fixture.server.snapshot().players[0]?.at).toEqual({ x: 0, y: 64, z: 0 })
  })

  it('rejects a long movement through multiple walls even when its endpoint is clear', () => {
    const fixture = makeFixture(({ x, y, z }) => (x === 1 || x === 3) && y === 64 && z === 0 ? 'stone' : null)
    fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    expect(fixture.receive('socket-a', {
      _tag: 'PlayerMove', player: playerId('alice'), at: { x: 4.5, y: 64, z: 0 }, facing: { yawRadians: 0, pitchRadians: 0 },
    })).toEqual({ accepted: false, reason: 'invalid-movement' })
    expect(fixture.server.snapshot().players[0]?.at).toEqual({ x: 0, y: 64, z: 0 })
  })

  describe('movement against registry collision shapes', () => {
    type At = Readonly<{ x: number; y: number; z: number }>

    it('allows escaping an overlapping block while rejecting deeper penetration and another block', () => {
      const from = { x: 1.75, y: 64, z: 0.5 }
      const move = (at: At, addOtherBlock = false): boolean => {
        const fixture = makeFixture(({ x, y, z }) => y === 64 && z === 0 && (x === 2 || (addOtherBlock && x === 0)) ? 'stone' : null, 6_000, from)
        fixture.connect('socket-a')
        fixture.receive('socket-a', join('alice'))
        const result = fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at, facing: { yawRadians: 0, pitchRadians: 0 } })
        expect(fixture.server.snapshot().players[0]?.at).toEqual(result.accepted ? at : from)
        return result.accepted
      }
      expect(move({ x: 1.55, y: 64, z: 0.5 })).toBe(true)
      expect(move({ x: 1.85, y: 64, z: 0.5 })).toBe(false)
      expect(move({ x: 0.5, y: 64, z: 0.5 }, true)).toBe(false)
    })

    it.each([
      { facing: 'north', high: { x: 2.5, z: 0.15 }, low: { x: 2.5, z: 0.85 } },
      { facing: 'south', high: { x: 2.5, z: 0.85 }, low: { x: 2.5, z: 0.15 } },
      { facing: 'east', high: { x: 2.85, z: 0.5 }, low: { x: 2.15, z: 0.5 } },
      { facing: 'west', high: { x: 2.15, z: 0.5 }, low: { x: 2.85, z: 0.5 } },
    ] satisfies ReadonlyArray<{ facing: 'north' | 'south' | 'east' | 'west'; high: { x: number; z: number }; low: { x: number; z: number } }>)('distinguishes the high and low sides of $facing stairs', ({ facing, high, low }) => {
      const descend = ({ x, z }: { x: number; z: number }): boolean => {
        const fixture = makeFixture(() => null, 6_000, { x, y: 65.5, z }, 'clear', 'overworld', {
          metadata: { blocks: [{ at: { x: 2, y: 64, z: 0 }, block: 'oak_stairs', state: { facing, half: 'bottom', shape: 'straight', waterlogged: false } }] },
        })
        fixture.connect('socket-a')
        fixture.receive('socket-a', join('alice'))
        return fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at: { x, y: 64.6, z }, facing: { yawRadians: 0, pitchRadians: 0 } }).accepted
      }
      expect(descend(high)).toBe(false)
      expect(descend(low)).toBe(true)
    })

    it.each([
      {
        name: 'a closed door between sample points',
        from: { x: 1.63, y: 64.25, z: 0.57 },
        to: { x: 1.78, y: 64.25, z: 0.48 },
        blocks: [{ at: { x: 2, y: 64, z: 0 }, block: 'door', state: { facing: 'north', half: 'lower', hinge: 'left', open: false, powered: false } }],
      },
      {
        name: 'a cauldron wall between sample points',
        from: { x: 2.20, y: 65.26, z: 0.50 },
        to: { x: 2.54, y: 64.85, z: 0.50 },
        blocks: [
          { at: { x: 2, y: 64, z: 0 }, block: 'cauldron' },
          { at: { x: 2, y: 67, z: 0 }, block: 'door', state: { facing: 'west', half: 'lower', hinge: 'left', open: false, powered: false } },
        ],
      },
    ] satisfies ReadonlyArray<{ name: string; from: At; to: At; blocks: MultiplayerServerState['blocks'] }>)('rejects crossing $name', ({ from, to, blocks }) => {
      const fixture = makeFixture(() => null, 6_000, from, 'clear', 'overworld', { metadata: { blocks } })
      fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      expect(fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at: to, facing: { yawRadians: 0, pitchRadians: 0 } }).accepted).toBe(false)
      expect(fixture.server.snapshot().players[0]?.at).toEqual(from)
    })
    /** Alice walks `steps` in order from (0, 64, 0) in a world holding `block` across the x = 2 plane at y = 64. */
    const walk = (block: string, steps: ReadonlyArray<At>): ReadonlyArray<boolean> => {
      const fixture = makeFixture(({ x, y }) => x === 2 && y === 64 ? block : null)
      fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      return steps.map((at) => {
        fixture.advanceTime(1_000)
        return fixture.receive('socket-a', {
          _tag: 'PlayerMove', player: playerId('alice'), at, facing: { yawRadians: 0, pitchRadians: 0 },
        }).accepted
      })
    }

    it('allows the open part of a door while rejecting its panel', () => {
      const fixture = makeFixture(() => null, 6_000, { x: 2.5, y: 64, z: -1 }, 'clear', 'overworld', {
        staticBlocks: [{ at: { x: 2, y: 64, z: 0 }, block: 'door_open' }],
      })
      fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      expect(fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at: { x: 2.5, y: 64, z: 1.5 }, facing: { yawRadians: 0, pitchRadians: 0 } }).accepted).toBe(true)
      fixture.advanceTime(1_000)
      expect(fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at: { x: 2.1, y: 64, z: 0.5 }, facing: { yawRadians: 0, pitchRadians: 0 } }).accepted).toBe(false)
    })

    it('uses the saved state of a door with the same block id', () => {
      const walkThroughDoor = (open: boolean): boolean => {
        const fixture = makeFixture(() => null, 6_000, { x: 2.5, y: 64, z: -1 }, 'clear', 'overworld', {
          metadata: { blocks: [{ at: { x: 2, y: 64, z: 0 }, block: 'door', state: { facing: 'north', half: 'lower', hinge: 'left', open, powered: false } }] },
        })
        fixture.connect('socket-a')
        fixture.receive('socket-a', join('alice'))
        return fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at: { x: 2.5, y: 64, z: 1.5 }, facing: { yawRadians: 0, pitchRadians: 0 } }).accepted
      }
      expect(walkThroughDoor(true)).toBe(true)
      expect(walkThroughDoor(false)).toBe(false)
    })

    it('allows movement inside a cauldron without crossing its walls', () => {
      const fixture = makeFixture(() => null, 6_000, { x: 2.5, y: 64.3, z: 0.5 }, 'clear', 'overworld', {
        staticBlocks: [{ at: { x: 2, y: 64, z: 0 }, block: 'cauldron' }],
      })
      fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      expect(fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at: { x: 2.52, y: 64.3, z: 0.5 }, facing: { yawRadians: 0, pitchRadians: 0 } }).accepted).toBe(true)
      fixture.advanceTime(1_000)
      expect(fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at: { x: 4, y: 64.3, z: 0.5 }, facing: { yawRadians: 0, pitchRadians: 0 } }).accepted).toBe(false)
    })

    it.each([
      { x: 1, y: 64.3, z: 0.5 }, { x: 4, y: 64.3, z: 0.5 },
      { x: 2.5, y: 64.3, z: -1 }, { x: 2.5, y: 64.3, z: 2 },
    ])('rejects fast movement through cauldron wall toward $x,$z', (at) => {
      const from = { x: 2.5, y: 64.3, z: 0.5 }
      const fixture = makeFixture(() => null, 6_000, from, 'clear', 'overworld', {
        staticBlocks: [{ at: { x: 2, y: 64, z: 0 }, block: 'cauldron' }],
      })
      fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      expect(fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at, facing: { yawRadians: 0, pitchRadians: 0 } }).accepted).toBe(false)
      expect(fixture.server.snapshot().players[0]?.at).toEqual(from)
    })

    it('allows entry into a cauldron from above', () => {
      const fixture = makeFixture(() => null, 6_000, { x: 2.5, y: 65.3, z: 0.5 }, 'clear', 'overworld', {
        staticBlocks: [{ at: { x: 2, y: 64, z: 0 }, block: 'cauldron' }],
      })
      fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      expect(fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at: { x: 2.5, y: 64.3, z: 0.5 }, facing: { yawRadians: 0, pitchRadians: 0 } }).accepted).toBe(true)
    })

    it.each([{ layers: 2, accepted: true }, { layers: 4, accepted: false }] satisfies ReadonlyArray<{ layers: 2 | 4; accepted: boolean }>)('uses snow layer count $layers in movement', ({ layers, accepted }) => {
      const fixture = makeFixture(() => null, 6_000, { x: 0, y: 64.25, z: 0.5 }, 'clear', 'overworld', {
        metadata: { blocks: [{ at: { x: 2, y: 64, z: 0 }, block: 'snow', state: { layers } }] },
      })
      fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      expect(fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at: { x: 4, y: 64.25, z: 0.5 }, facing: { yawRadians: 0, pitchRadians: 0 } }).accepted).toBe(accepted)
    })

    it('allows movement alongside a wall when the body only touches its face', () => {
      const fixture = makeFixture(({ x, y, z }) => x === 2 && y === 64 && z === 0 ? 'stone' : null, 6_000, { x: 1.7, y: 64, z: -1 })
      fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      expect(fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at: { x: 1.7, y: 64, z: 2 }, facing: { yawRadians: 0, pitchRadians: 0 } }).accepted).toBe(true)
    })

    it.each(['north', 'south', 'east', 'west'] satisfies ReadonlyArray<'north' | 'south' | 'east' | 'west'>)('checks entry, landing and head contact with %s stairs', (facing) => {
      const stairs = (y: number, half: 'bottom' | 'top') => ({
        metadata: { blocks: [{ at: { x: 2, y, z: 0 }, block: 'oak_stairs', state: { facing, half, shape: 'straight' as const, waterlogged: false } }] },
      })
      const move = (from: At, at: At, y: number, half: 'bottom' | 'top'): boolean => {
        const fixture = makeFixture(() => null, 6_000, from, 'clear', 'overworld', stairs(y, half))
        fixture.connect('socket-a')
        fixture.receive('socket-a', join('alice'))
        return fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at, facing: { yawRadians: 0, pitchRadians: 0 } }).accepted
      }
      expect(move({ x: 0, y: 65, z: 0.5 }, { x: 4, y: 65, z: 0.5 }, 64, 'bottom')).toBe(true)
      expect(move({ x: 2.5, y: 66, z: 0.5 }, { x: 2.5, y: 65, z: 0.5 }, 64, 'bottom')).toBe(true)
      expect(move({ x: 2.5, y: 66, z: 0.5 }, { x: 2.5, y: 64.9, z: 0.5 }, 64, 'bottom')).toBe(false)
      expect(move({ x: 2.5, y: 64.4, z: 0.5 }, { x: 2.5, y: 65.5, z: 0.5 }, 67, 'top')).toBe(false)
    })

    it('rejects movement outside the configured world boundary', () => {
      const from = { x: 9.5, y: 64, z: 0.5 }
      const fixture = makeFixture(() => null, 6_000, from)
      fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      expect(fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at: { x: 11.5, y: 64, z: 0.5 }, facing: { yawRadians: 0, pitchRadians: 0 } }).accepted).toBe(false)
      expect(fixture.server.snapshot().players[0]?.at).toEqual(from)
    })

    it.each(['unavailable', 'invalid-state'] satisfies ReadonlyArray<'unavailable' | 'invalid-state'>)('rejects movement into a chunk with %s', (failure) => {
      const baseParts = makeMultiplayerServerCoreParts()
      const from = { x: 14, y: 64, z: 0.5 }
      const fixture = makeFixture(({ x, y, z }) => x === 16 && y === 64 && z === 0 ? 'door' : null, 6_000, from, 'clear', 'overworld', {
        bounds: { minX: -10, maxX: 30, minY: 0, maxY: 100, minZ: -10, maxZ: 10 },
        parts: {
          ...baseParts,
          generateChunk: (source, coord) => {
            if (coord.cx !== 1) return baseParts.generateChunk(source, coord)
            if (failure === 'unavailable') return Result.fail({ _tag: 'BlockStateCodecFailure', reason: 'invalid-encoded-value' })
            return Result.map(baseParts.generateChunk(source, coord), (chunk) => {
              const states = new Uint32Array(CHUNK_VOLUME)
              states[blockIndex(0, 64, 0)] = 0xffffffff
              return { ...chunk, blockStates: states }
            })
          },
        },
      })
      fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      const result = fixture.receive('socket-a', { _tag: 'PlayerMove', player: playerId('alice'), at: { x: 16.5, y: 64, z: 0.5 }, facing: { yawRadians: 0, pitchRadians: 0 } })
      expect(result.accepted).toBe(false)
      expect(result).toHaveProperty('failure')
      expect(fixture.server.snapshot().players[0]?.at).toEqual(from)
    })

    it.each([
      'water', 'lava', 'torch', 'ladder', 'cobweb', 'sapling', 'dandelion', 'poppy', 'brown_mushroom', 'red_mushroom',
      'tall_grass', 'fern', 'sugar_cane', 'lily_pad', 'kelp', 'seagrass', 'rail', 'powered_rail', 'fire',
      'wither_skeleton_skull', 'nether_portal', 'end_portal',
    ])('lets a player walk into and through %s', (block) => {
      expect(walk(block, [{ x: 2.5, y: 64, z: 0 }, { x: 4, y: 64, z: 0 }])).toEqual([true, true])
    })

    it.each([
      ['stone_slab', 64.5],
      ['purpur_slab', 64.5],
      ['pressure_plate', 64.0625],
      ['stone', 65],
    ])('lets a player step onto %s, stand on its top, and step off', (block, top) => {
      expect(walk(block, [
        { x: 1.5, y: 64, z: 0 }, { x: 2, y: top, z: 0 }, { x: 3, y: top, z: 0 }, { x: 3.5, y: 64, z: 0 },
      ])).toEqual([true, true, true, true])
    })

    it.each([
      ['stone_slab', 64.25],
      ['pressure_plate', 64],
      ['cactus', 64.5],
      ['stone', 64.5],
    ])('rejects a player inside the shape of %s', (block, y) => {
      expect(walk(block, [{ x: 1.5, y, z: 0 }, { x: 2.5, y, z: 0 }])).toEqual([true, false])
    })

    it('lets a player reach the inset face of a cactus and no further', () => {
      expect(walk('cactus', [{ x: 1.75, y: 64, z: 0 }, { x: 1.8, y: 64, z: 0 }])).toEqual([true, false])
    })

    it('rejects walking through a slab or climbing past a wall taller than the reported height', () => {
      expect(walk('stone_slab', [{ x: 1.5, y: 64, z: 0 }, { x: 3.5, y: 64, z: 0 }])).toEqual([true, false])
      expect(walk('stone', [{ x: 1.5, y: 64, z: 0 }, { x: 3.5, y: 64.75, z: 0 }])).toEqual([true, false])
    })

    it('hurts a player who walks into lava', () => {
      const fixture = makeFixture(({ x, y }) => x === 2 && y === 64 ? 'lava' : null)
      const frames = fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      expect(fixture.receive('socket-a', {
        _tag: 'PlayerMove', player: playerId('alice'), at: { x: 2.5, y: 64, z: 0 }, facing: { yawRadians: 0, pitchRadians: 0 },
      }).accepted).toBe(true)
      frames.length = 0

      fixture.tick(1_000)

      const vitals = messages(frames).find((message) => message._tag === 'PlayerVitalsDelta')
      expect(vitals?.state.health).toBeLessThan(20)
    })

    it('applies resistance and then consumes absorption once for server lava contact', () => {
      const terrain = ({ x, y }: { x: number; y: number }): 'lava' | null => x === 2 && y === 64 ? 'lava' : null
      const plain = makeFixture(terrain)
      const protectedPlayer = makeFixture(terrain, 6_000, undefined, undefined, undefined, {
        metadata: { statusEffects: [{ player: playerId('alice'), state: { absorptionHealthPoints: 4, effects: [
          { type: 'absorption', remainingSecs: 30, pulseClockSecs: 0, amplifier: 0 },
          { type: 'resistance', remainingSecs: 30, pulseClockSecs: 0, amplifier: 0 },
        ] } }] },
      })
      const run = (fixture: typeof plain) => {
        const frames = fixture.connect('socket-a')
        fixture.receive('socket-a', join('alice'))
        expect(fixture.receive('socket-a', {
          _tag: 'PlayerMove', player: playerId('alice'), at: { x: 2.5, y: 64, z: 0 }, facing: { yawRadians: 0, pitchRadians: 0 },
        }).accepted).toBe(true)
        frames.length = 0
        fixture.tick(1_000)
        return messages(frames)
      }
      const plainMessages = run(plain)
      const protectedMessages = run(protectedPlayer)
      const plainVitals = plainMessages.find((message) => message._tag === 'PlayerVitalsDelta')
      const protectedVitals = protectedMessages.find((message) => message._tag === 'PlayerVitalsDelta')
      const protectedEffects = protectedMessages.filter((message) => message._tag === 'PlayerStatusEffectsDelta').at(-1)
      expect(plainVitals?._tag).toBe('PlayerVitalsDelta')
      if (plainVitals?._tag !== 'PlayerVitalsDelta' || protectedVitals?._tag !== 'PlayerVitalsDelta' || protectedEffects?._tag !== 'PlayerStatusEffectsDelta') throw new Error('missing contact deltas')
      const reducedDamage = (20 - plainVitals.state.health) * 0.8
      expect(protectedEffects.state.absorptionHealthPoints).toBeCloseTo(Math.max(0, 4 - reducedDamage))
      expect(protectedVitals.state.health).toBeCloseTo(20 - Math.max(0, reducedDamage - 4))
    })

    it('sends earlier poison vitals before a later player absorption update', () => {
      const fixture = makeFixture(({ x, y }) => x === 2 && y === 64 ? 'lava' : null, 6_000, undefined, undefined, undefined, {
        metadata: { statusEffects: [
          { player: playerId('alice'), state: { effects: [{ type: 'poison', remainingSecs: 5, pulseClockSecs: 0, amplifier: 0 }] } },
          { player: playerId('bob'), state: { absorptionHealthPoints: 4, effects: [{ type: 'absorption', remainingSecs: 5, pulseClockSecs: 0, amplifier: 0 }] } },
        ] },
      })
      const frames = fixture.connect('socket-a')
      fixture.connect('socket-b')
      expect(fixture.receive('socket-a', join('alice')).accepted).toBe(true)
      expect(fixture.receive('socket-b', join('bob')).accepted).toBe(true)
      expect(fixture.receive('socket-b', {
        _tag: 'PlayerMove', player: playerId('bob'), at: { x: 2.5, y: 64, z: 0 }, facing: { yawRadians: 0, pitchRadians: 0 },
      }).accepted).toBe(true)
      frames.length = 0
      fixture.tick(1_250)
      const updates = messages(frames)
      const aliceVitals = updates.findIndex((message) => message._tag === 'PlayerVitalsDelta' && message.player === 'alice')
      const bobAbsorption = updates.findIndex((message) => message._tag === 'PlayerStatusEffectsDelta' && message.player === 'bob' && message.state.absorptionHealthPoints === 0)
      expect(aliceVitals).toBeGreaterThanOrEqual(0)
      expect(bobAbsorption).toBeGreaterThan(aliceVitals)
    })

    it('prevents lava damage while fire resistance is active and resumes it after expiry', () => {
      const fixture = makeFixture(({ x, y }) => x === 2 && y === 64 ? 'lava' : null, 6_000, undefined, undefined, undefined, {
        metadata: { statusEffects: [{ player: playerId('alice'), state: { effects: [
          { type: 'fire_resistance', remainingSecs: 5, pulseClockSecs: 0, amplifier: 0 },
        ] } }] },
      })
      const frames = fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      expect(fixture.receive('socket-a', {
        _tag: 'PlayerMove', player: playerId('alice'), at: { x: 2.5, y: 64, z: 0 }, facing: { yawRadians: 0, pitchRadians: 0 },
      }).accepted).toBe(true)
      frames.length = 0
      fixture.tick(1_000)
      expect(messages(frames).filter((message) => message._tag === 'PlayerVitalsDelta')).toEqual([])
      frames.length = 0
      fixture.tick(4_000)
      const vitals = messages(frames).find((message) => message._tag === 'PlayerVitalsDelta')
      expect(vitals?.state.health).toBeLessThan(20)
    })
  })

  it('limits consecutive player movement by server elapsed time', () => {
    const fixture = makeFixture()
    fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    const move = (at: { x: number; y: number; z: number }): ReceiveResult => fixture.receive('socket-a', {
      _tag: 'PlayerMove', player: playerId('alice'), at, facing: { yawRadians: 0, pitchRadians: 0 },
    })

    expect(move({ x: 6, y: 64, z: 0 })).toEqual(expect.objectContaining({ accepted: true }))
    expect(move({ x: 10, y: 64, z: 0 })).toEqual({ accepted: false, reason: 'invalid-movement' })
    fixture.advanceTime(500)
    expect(move({ x: 10, y: 64, z: 0 })).toEqual(expect.objectContaining({ accepted: true }))
  })

  it('rejects a spoofed mutation without changing authoritative state', () => {
    const fixture = makeFixture()
    const bobFrames = fixture.connect('socket-b')
    fixture.receive('socket-b', join('bob'))
    bobFrames.length = 0

    expect(fixture.receive('socket-b', {
      _tag: 'BlockPlace',
      player: playerId('alice'),
      at: { x: 2, y: 65, z: 2 },
      block: 'stone',
      state: DEFAULT_BLOCK_STATE,
    })).toEqual({ accepted: false, reason: 'identity-spoof' })
    expect(messages(bobFrames)).toEqual([
      expect.objectContaining({ _tag: 'BlockMutationRejected', reason: 'unauthorized-player', revision: 0 }),
    ])
    expect(fixture.server.snapshot()).toMatchObject({ revision: 0, blocks: [] })
  })

  it('broadcasts accepted placement and break with monotonic revisions', () => {
    const fixture = makeFixture()
    fixture.connect('socket-a')
    const bobFrames = fixture.connect('socket-b')
    fixture.receive('socket-a', join('alice'))
    fixture.receive('socket-b', join('bob'))
    bobFrames.length = 0

    const at = { x: 2, y: 65, z: 3 }
    expect(fixture.receive('socket-a', {
      _tag: 'BlockPlace', player: playerId('alice'), world: worldId('world-1'), at, block: 'stone', state: DEFAULT_BLOCK_STATE,
    }).accepted).toBe(true)
    expect(messages(bobFrames)).toContainEqual({
      _tag: 'ReplicatedWorldDelta', world: worldId('world-1'), revision: 1, changes: [],
      blockChanges: [{ dimension: 'overworld', position: at, before: AIR_BLOCK_ID, after: STONE_BLOCK, beforeState: DEFAULT_BLOCK_STATE, afterState: DEFAULT_BLOCK_STATE }],
    })
    expect(fixture.server.snapshot()).toMatchObject({ revision: 1, blocks: [{ at, block: 'stone' }] })

    expect(fixture.receive('socket-a', {
      _tag: 'BlockBreak', player: playerId('alice'), world: worldId('world-1'), at,
    }).accepted).toBe(true)
    expect(messages(bobFrames)).toContainEqual({
      _tag: 'ReplicatedWorldDelta', world: worldId('world-1'), revision: 2, changes: [],
      blockChanges: [{ dimension: 'overworld', position: at, before: STONE_BLOCK, after: AIR_BLOCK_ID, beforeState: DEFAULT_BLOCK_STATE, afterState: DEFAULT_BLOCK_STATE }],
    })
    expect(fixture.server.snapshot()).toMatchObject({ revision: 2, blocks: [{ at, block: null }] })
  })

  it('accepts block mutations within reach and rejects remote placement and break', () => {
    const near = { x: 4, y: 64, z: 1 }
    const far = { x: 5, y: 64, z: 0 }
    const fixture = makeFixture(({ x, y, z }) => x === far.x && y === far.y && z === far.z ? 'stone' : null)
    const aliceFrames = fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    aliceFrames.length = 0

    expect(fixture.receive('socket-a', {
      _tag: 'BlockPlace', player: playerId('alice'), at: near, block: 'stone', state: DEFAULT_BLOCK_STATE,
    }).accepted).toBe(true)
    expect(fixture.receive('socket-a', {
      _tag: 'BlockBreak', player: playerId('alice'), at: near,
    }).accepted).toBe(true)
    expect(fixture.receive('socket-a', {
      _tag: 'BlockPlace', player: playerId('alice'), at: far, block: 'dirt', state: DEFAULT_BLOCK_STATE,
    })).toEqual({ accepted: false, reason: 'invalid-mutation' })
    expect(fixture.receive('socket-a', {
      _tag: 'BlockBreak', player: playerId('alice'), at: far,
    })).toEqual({ accepted: false, reason: 'invalid-mutation' })

    expect(messages(aliceFrames).filter(({ _tag }) => _tag === 'BlockMutationRejected')).toEqual([
      expect.objectContaining({ operation: 'place', at: far, reason: 'unauthorized-player', revision: 2 }),
      expect.objectContaining({ operation: 'break', at: far, reason: 'unauthorized-player', revision: 2 }),
    ])
    expect(fixture.server.snapshot()).toMatchObject({ revision: 2, blocks: [{ at: near, block: null }] })
  })

  it.each([
    ['unknown block', { x: 0, y: 60, z: 0 }, 'lava', 'unknown-block'],
    ['air placement', { x: 0, y: 60, z: 0 }, 'air', 'unknown-block'],
    ['out of bounds', { x: 11, y: 60, z: 0 }, 'stone', 'out-of-bounds'],
  ] as const)('rejects %s without changing the revision', (_label, at, block, reason) => {
    const fixture = makeFixture()
    const aliceFrames = fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    aliceFrames.length = 0

    expect(fixture.receive('socket-a', {
      _tag: 'BlockPlace', player: playerId('alice'), world: worldId('world-1'), at, block, state: DEFAULT_BLOCK_STATE,
    })).toEqual({ accepted: false, reason: 'invalid-mutation' })
    expect(messages(aliceFrames)).toEqual([
      expect.objectContaining({ _tag: 'BlockMutationRejected', operation: 'place', reason, revision: 0 }),
    ])
    expect(fixture.server.snapshot().revision).toBe(0)
  })

  it('drops block mutations whose cell is not a safe integer before they reach SurvivalAuthority', () => {
    const fixture = makeFixture()
    const aliceFrames = fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    aliceFrames.length = 0
    // A C2 block address needs a safe integer on every axis; the wire decoder already enforces that.
    const at = { x: 2 ** 60, y: 60, z: 0 }
    const wire = (message: Readonly<Record<string, unknown>>) => JSON.stringify({ protocolVersion: PROTOCOL_VERSION, message }) as WireText

    expect(fixture.server.receive('socket-a', wire({ _tag: 'BlockPlace', player: 'alice', world: 'world-1', at, block: 'stone', state: 0 })))
      .toEqual({ accepted: false, reason: 'malformed-frame' })
    expect(fixture.server.receive('socket-a', wire({ _tag: 'BlockBreak', player: 'alice', world: 'world-1', at })))
      .toEqual({ accepted: false, reason: 'malformed-frame' })
    expect(aliceFrames).toEqual([])
    expect(fixture.server.snapshot().revision).toBe(0)
  })

  it('rejects occupied placement and missing break from authoritative state', () => {
    const fixture = makeFixture(({ x, y, z }) => x === 1 && y === 63 && z === 1 ? 'stone' : null)
    const aliceFrames = fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    aliceFrames.length = 0

    fixture.receive('socket-a', {
      _tag: 'BlockPlace', player: playerId('alice'), at: { x: 1, y: 63, z: 1 }, block: 'dirt', state: DEFAULT_BLOCK_STATE,
    })
    fixture.receive('socket-a', {
      _tag: 'BlockBreak', player: playerId('alice'), at: { x: 3, y: 63, z: 0 },
    })
    expect(messages(aliceFrames).map((message) => message._tag === 'BlockMutationRejected' ? message.reason : null)).toEqual(['occupied', 'missing-block'])
    expect(fixture.server.snapshot().revision).toBe(0)
  })

  it('broadcasts leave on disconnect and gives a reconnecting identity the current snapshot', () => {
    const fixture = makeFixture()
    const aliceFrames = fixture.connect('socket-a')
    fixture.connect('socket-b')
    fixture.receive('socket-a', join('alice'))
    fixture.receive('socket-b', join('bob'))
    fixture.receive('socket-a', {
      _tag: 'BlockPlace', player: playerId('alice'), at: { x: 3, y: 64, z: 0 }, block: 'stone', state: DEFAULT_BLOCK_STATE,
    })
    aliceFrames.length = 0

    fixture.server.disconnect('socket-b')
    expect(messages(aliceFrames)).toContainEqual(expect.objectContaining({ _tag: 'PlayerLeave', player: 'bob' }))

    const reconnectFrames = fixture.connect('socket-b2')
    expect(fixture.receive('socket-b2', join('bob', 'Bob')).accepted).toBe(true)
    expect(messages(reconnectFrames)[0]).toMatchObject({
      _tag: 'WorldSnapshot',
      revision: 1,
      players: [{ player: 'alice' }, { player: 'bob' }],
      blocks: [{ at: { x: 3, y: 64, z: 0 }, block: 'stone' }],
    })
  })

  it('removes a player only once when leave is followed by disconnect', () => {
    const fixture = makeFixture()
    fixture.connect('socket-a')
    const bobFrames = fixture.connect('socket-b')
    fixture.receive('socket-a', join('alice'))
    fixture.receive('socket-b', join('bob'))
    bobFrames.length = 0

    expect(fixture.receive('socket-a', { _tag: 'PlayerLeave', player: playerId('alice') }).accepted).toBe(true)
    expect(fixture.receive('socket-a', { _tag: 'PlayerLeave', player: playerId('alice') })).toEqual({ accepted: false, reason: 'join-required' })
    expect(Result.isSuccess(fixture.server.disconnect('socket-a'))).toBe(true)
    expect(Result.isSuccess(fixture.server.disconnect('socket-a'))).toBe(true)
    expect(messages(bobFrames)).toEqual([expect.objectContaining({ _tag: 'PlayerLeave', player: 'alice' })])
    expect(fixture.server.snapshot().players.map((player) => player.player)).toEqual(['bob'])
  })

  it('keeps same-named players distinct when one leaves during reconnection', () => {
    const fixture = makeFixture()
    const aliceFrames = fixture.connect('socket-a')
    fixture.connect('socket-b')
    expect(fixture.receive('socket-a', join('alice', 'Alex')).accepted).toBe(true)
    expect(fixture.receive('socket-b', join('bob', 'Alex')).accepted).toBe(true)
    fixture.server.disconnect('socket-b')
    const reconnectFrames = fixture.connect('socket-b2')
    aliceFrames.length = 0

    expect(fixture.receive('socket-a', { _tag: 'PlayerLeave', player: playerId('alice') }).accepted).toBe(true)
    expect(fixture.receive('socket-b2', join('bob', 'Alex')).accepted).toBe(true)
    expect(messages(reconnectFrames)[0]).toMatchObject({ _tag: 'WorldSnapshot', players: [{ player: 'bob', name: 'Alex' }] })
    expect(fixture.server.snapshot().players.map((player) => player.player)).toEqual(['bob'])
    expect(fixture.receive('socket-b2', { _tag: 'Chat', player: playerId('alice'), text: 'wrong identity' })).toEqual({ accepted: false, reason: 'identity-spoof' })
    expect(messages(aliceFrames).filter((message) => message._tag === 'PlayerJoin')).toEqual([])
  })

  it('resumes from the current snapshot after disconnecting during synchronization', () => {
    const fixture = makeFixture()
    fixture.connect('socket-a')
    expect(fixture.receive('socket-a', join('alice')).accepted).toBe(true)
    const at = { x: 2, y: 65, z: 3 }
    expect(fixture.receive('socket-a', {
      _tag: 'BlockPlace', player: playerId('alice'), world: worldId('world-1'), at, block: 'stone', state: DEFAULT_BLOCK_STATE,
    }).accepted).toBe(true)
    const firstFrames: Array<WireText> = []
    let sent = 0
    expect(fixture.server.connect('socket-b', (wire) => { sent += 1; if (sent === 1) firstFrames.push(wire) })).toBe(true)
    expect(fixture.receive('socket-b', join('bob')).accepted).toBe(true)
    expect(messages(firstFrames)[0]).toMatchObject({ _tag: 'WorldSnapshot', revision: 1, blocks: [{ at, block: 'stone' }] })
    expect(sent).toBeGreaterThan(1)
    expect(Result.isSuccess(fixture.server.disconnect('socket-b'))).toBe(true)
    const sentBefore = sent
    expect(fixture.receive('socket-a', { _tag: 'BlockBreak', player: playerId('alice'), world: worldId('world-1'), at }).accepted).toBe(true)
    expect(sent).toBe(sentBefore)
    const reconnectFrames = fixture.connect('socket-b2')
    expect(fixture.receive('socket-b2', join('bob')).accepted).toBe(true)
    expect(messages(reconnectFrames)[0]).toMatchObject({ _tag: 'WorldSnapshot', revision: 2, blocks: [{ at, block: null }] })
    reconnectFrames.length = 0
    expect(fixture.receive('socket-a', {
      _tag: 'BlockPlace', player: playerId('alice'), world: worldId('world-1'), at, block: 'stone', state: DEFAULT_BLOCK_STATE,
    }).accepted).toBe(true)
    expect(messages(reconnectFrames)).toContainEqual({
      _tag: 'ReplicatedWorldDelta', world: worldId('world-1'), revision: 3, changes: [],
      blockChanges: [{ dimension: 'overworld', position: at, before: AIR_BLOCK_ID, after: STONE_BLOCK, beforeState: DEFAULT_BLOCK_STATE, afterState: DEFAULT_BLOCK_STATE }],
    })
    expect(fixture.server.snapshot()).toMatchObject({ revision: 3, blocks: [{ at, block: 'stone' }] })
    expect(fixture.persisted.at(-1)).toMatchObject({ revision: 3, blocks: [{ at, block: 'stone' }] })
  })

  it('restores the last authoritative position after disconnect and reconnect', () => {
    const fixture = makeFixture()
    fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice', 'Alice'))
    const restoredAt = { x: 4, y: 65, z: -2 }
    const restoredFacing = { yawRadians: 1.25, pitchRadians: -0.5 }
    expect(fixture.receive('socket-a', {
      _tag: 'PlayerMove', player: playerId('alice'), at: restoredAt, facing: restoredFacing,
    }).accepted).toBe(true)
    fixture.server.disconnect('socket-a')

    const reconnectFrames = fixture.connect('socket-a2')
    const reconnectJoin = join('alice', 'Alice')
    expect(fixture.receive('socket-a2', {
      ...reconnectJoin,
      at: { x: -8, y: 80, z: 8 },
    }).accepted).toBe(true)

    expect(messages(reconnectFrames).slice(0, 3)).toEqual([
      expect.objectContaining({
        _tag: 'WorldSnapshot',
        players: [expect.objectContaining({ player: 'alice', at: restoredAt, facing: restoredFacing })],
      }),
      { _tag: 'ReplicatedWorldSnapshot', world: worldId('world-1'), revision: 0, owners: [], blocks: [] },
      expect.objectContaining({
        _tag: 'PlayerMove', player: 'alice', at: restoredAt, facing: restoredFacing,
      }),
    ])
  })

  it('handles an explicit leave with the same authoritative cleanup', () => {
    const fixture = makeFixture()
    fixture.connect('socket-a')
    const bobFrames = fixture.connect('socket-b')
    fixture.receive('socket-a', join('alice'))
    fixture.receive('socket-b', join('bob'))
    bobFrames.length = 0

    expect(fixture.receive('socket-a', { _tag: 'PlayerLeave', player: playerId('alice') }).accepted).toBe(true)
    expect(messages(bobFrames)).toEqual([expect.objectContaining({ _tag: 'PlayerLeave', player: 'alice' })])
    expect(fixture.server.snapshot().players.map((player) => player.player)).toEqual(['bob'])
    expect(fixture.receive('socket-a', { _tag: 'Chat', player: playerId('alice'), text: 'after leave' })).toEqual({
      accepted: false,
      reason: 'join-required',
    })
  })

  it('answers ping before join without broadcasting it', () => {
    const fixture = makeFixture()
    const frames = fixture.connect('socket-a')
    expect(fixture.receive('socket-a', { _tag: 'Ping', nonce: 17 }).accepted).toBe(true)
    expect(messages(frames)).toEqual([{ _tag: 'Pong', nonce: 17 }])
  })

  it('accepts sleep commands authoritatively and cleans sleepers on disconnect', () => {
    const fixture = makeFixture(({ x, y, z }) => x === 0 && y === 64 && z === 1 ? 'bed' : null, 13_000)
    const aliceFrames = fixture.connect('socket-a')
    const bobFrames = fixture.connect('socket-b')
    fixture.receive('socket-a', join('alice'))
    fixture.receive('socket-b', join('bob'))
    aliceFrames.length = 0
    bobFrames.length = 0

    const receiveResult = fixture.receiveSleep('socket-a', {
      _tag: 'SleepCommand',
      command: {
        _tag: 'EnterSleep', actor: playerId('alice'), session: 'alice', requestId: 'sleep-a',
        expectedRevision: 0, clientTick: 20, bed: { x: 0, y: 64, z: 1 },
      },
    })
    expect(sleepMessages(aliceFrames)).toContainEqual(expect.objectContaining({
      _tag: 'SleepCommandResult', result: expect.objectContaining({ accepted: true, revision: 1 }),
    }))
    expect(receiveResult).toEqual(expect.objectContaining({ accepted: true }))
    expect(sleepMessages(bobFrames)).toContainEqual(expect.objectContaining({
      _tag: 'SleepEvents', revision: 1,
    }))

    aliceFrames.length = 0
    fixture.server.disconnect('socket-a')
    expect(sleepMessages(bobFrames)).toContainEqual(expect.objectContaining({
      _tag: 'SleepEvents',
      events: expect.arrayContaining([expect.objectContaining({ _tag: 'ActorSleepChanged', sleeping: null })]),
    }))
  })

  it.each([
    ['disconnects', (fixture: ReturnType<typeof makeFixture>) => { fixture.server.disconnect('socket-b') }],
    ['sends PlayerLeave', (fixture: ReturnType<typeof makeFixture>) => { fixture.receive('socket-b', { _tag: 'PlayerLeave', player: playerId('bob') }) }],
    ['transfers to another realm', (fixture: ReturnType<typeof makeFixture>) => { expect(Result.getOrThrow(fixture.server.detachPlayer('socket-b'))).toBeDefined() }],
  ] as const)('skips the night when the only awake player %s', (_case, removeBob) => {
    const fixture = makeFixture(({ x, y, z }) => x === 0 && y === 64 && z === 1 ? 'bed' : null, 13_000)
    const aliceFrames = fixture.connect('socket-a')
    fixture.connect('socket-b')
    fixture.receive('socket-a', join('alice'))
    fixture.receive('socket-b', join('bob'))
    expect(fixture.receiveSleep('socket-a', {
      _tag: 'SleepCommand',
      command: {
        _tag: 'EnterSleep', actor: playerId('alice'), session: 'alice', requestId: 'sleep-a',
        expectedRevision: 0, clientTick: 20, bed: { x: 0, y: 64, z: 1 },
      },
    }).accepted).toBe(true)
    expect(messages(aliceFrames).some((message) => message._tag === 'WorldTimeWeatherDelta')).toBe(false)
    aliceFrames.length = 0

    removeBob(fixture)

    expect(sleepMessages(aliceFrames)).toContainEqual(expect.objectContaining({
      _tag: 'SleepEvents',
      events: expect.arrayContaining([{ _tag: 'NightSkipped', sleeping: 1, required: 1 }]),
    }))
    expect(messages(aliceFrames)).toContainEqual({
      _tag: 'WorldTimeWeatherDelta', world: 'world-1', revision: 1, state: { timeOfDay: 0, weather: 'clear' },
    })
    expect(fixture.server.snapshot().revision).toBe(1)
  })

  it('rejects sleep commands outside the overworld', () => {
    const fixture = makeFixture(
      ({ x, y, z }) => x === 0 && y === 64 && z === 1 ? 'bed' : null,
      13_000,
      undefined,
      'clear',
      'nether',
    )
    const frames = fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    frames.length = 0

    expect(fixture.receiveSleep('socket-a', {
      _tag: 'SleepCommand',
      command: {
        _tag: 'EnterSleep', actor: playerId('alice'), session: 'alice', requestId: 'sleep-a',
        expectedRevision: 0, clientTick: 20, bed: { x: 0, y: 64, z: 1 },
      },
    })).toEqual({ accepted: false, reason: 'invalid-command' })
    expect(sleepMessages(frames)).toContainEqual(expect.objectContaining({
      _tag: 'SleepCommandResult', result: expect.objectContaining({ accepted: false }),
    }))
    expect(fixture.server.snapshot().revision).toBe(0)
  })

  it('authoritatively advances morning and clears weather when all players sleep', () => {
    const fixture = makeFixture(
      ({ x, y, z }) => x === 0 && y === 64 && z === 1 ? 'bed' : null,
      13_000,
      undefined,
      'thunder',
    )
    const aliceFrames = fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    aliceFrames.length = 0

    expect(fixture.receiveSleep('socket-a', {
      _tag: 'SleepCommand',
      command: {
        _tag: 'EnterSleep', actor: playerId('alice'), session: 'alice', requestId: 'sleep-a',
        expectedRevision: 0, clientTick: 20, bed: { x: 0, y: 64, z: 1 },
      },
    }).accepted).toBe(true)

    expect(messages(aliceFrames)).toContainEqual({
      _tag: 'WorldTimeWeatherDelta',
      world: 'world-1',
      revision: 1,
      state: { timeOfDay: 0, weather: 'clear' },
    })
    expect(fixture.server.snapshot().revision).toBe(1)

    aliceFrames.length = 0
    fixture.receiveSleep('socket-a', {
      _tag: 'SleepCommand',
      command: {
        _tag: 'EnterSleep', actor: playerId('alice'), session: 'alice', requestId: 'sleep-again',
        expectedRevision: 1, clientTick: 21, bed: { x: 0, y: 64, z: 1 },
      },
    })
    expect(sleepMessages(aliceFrames)).toContainEqual(expect.objectContaining({
      _tag: 'SleepCommandResult', result: expect.objectContaining({ accepted: false, reason: 'not-sleep-time' }),
    }))
  })

  it('rejects a Wither command without throwing once the Wither revision reaches the largest safe integer', () => {
    const makeJoinedFixture = () => {
      const joined = makeFixture(witherStructureAt, undefined, undefined, undefined, undefined, {
        metadata: { witherRevision: Number.MAX_SAFE_INTEGER },
      })
      const frames = joined.connect('socket-a')
      joined.receive('socket-a', join('alice'))
      frames.length = 0
      joined.persisted.length = 0
      return { ...joined, frames }
    }
    const untouched = makeJoinedFixture()
    const fixture = makeJoinedFixture()
    const { frames } = fixture
    const before = fixture.server.snapshot()

    expect(fixture.receiveWither('socket-a', {
      _tag: 'WitherCommand',
      command: {
        _tag: 'SummonWither', actor: 'alice', requestId: 'summon-at-limit', expectedRevision: Number.MAX_SAFE_INTEGER,
        dimension: 'world-1', position: { x: 1, y: 66, z: 0 },
      },
    })).toEqual({
      accepted: false,
      reason: 'invalid-command',
      failure: { _tag: 'RevisionExhausted', counter: 'wither', revision: Number.MAX_SAFE_INTEGER },
    })
    expect(witherMessages(frames)).toEqual([expect.objectContaining({
      _tag: 'WitherCommandResult', requestId: 'summon-at-limit', accepted: false, revision: Number.MAX_SAFE_INTEGER,
    })])
    expect(fixture.server.snapshot().revision).toBe(0)
    expect(fixture.persisted).toEqual([])
    expect(fixture.server.snapshot()).toEqual(before)
    expect(wholeStateAfterObserverJoins(fixture)).toEqual(wholeStateAfterObserverJoins(untouched))
    fixture.receive('socket-a', { _tag: 'PlayerLeave', player: playerId('alice') })
    const rejoined = fixture.connect('socket-b')
    fixture.receive('socket-b', join('alice'))
    expect(witherMessages(rejoined)).toContainEqual(expect.objectContaining({
      _tag: 'WitherSnapshot', revision: Number.MAX_SAFE_INTEGER, snapshot: expect.objectContaining({ withers: [] }),
    }))
  })

  it('synchronizes authoritative Wither state to two clients and a rejoining session', () => {
    const fixture = makeFixture(witherStructureAt)
    const aliceFrames = fixture.connect('socket-a')
    const bobFrames = fixture.connect('socket-b')
    fixture.receive('socket-a', join('alice'))
    fixture.receive('socket-b', join('bob'))
    aliceFrames.length = 0
    bobFrames.length = 0

    expect(fixture.receiveWither('socket-a', {
      _tag: 'WitherCommand',
      command: {
        _tag: 'SummonWither', actor: 'alice', requestId: 'summon-1', expectedRevision: 0,
        dimension: 'world-1', position: { x: 1, y: 66, z: 0 },
      },
    })).toEqual(expect.objectContaining({ accepted: true }))
    expect(witherMessages(aliceFrames)).toContainEqual(expect.objectContaining({
      _tag: 'WitherCommandResult', requestId: 'summon-1', accepted: true, revision: 1,
    }))
    for (const frames of [aliceFrames, bobFrames]) {
      expect(witherMessages(frames)).toContainEqual(expect.objectContaining({
        _tag: 'WitherSnapshot', revision: 1,
        snapshot: expect.objectContaining({ withers: [expect.objectContaining({ id: 'wither-1' })] }),
      }))
    }

    fixture.server.disconnect('socket-b')
    const rejoinedFrames = fixture.connect('socket-b2')
    fixture.receive('socket-b2', join('bob'))
    expect(witherMessages(rejoinedFrames)).toContainEqual(expect.objectContaining({
      _tag: 'WitherSnapshot', revision: 1,
      snapshot: expect.objectContaining({ withers: [expect.objectContaining({ id: 'wither-1' })] }),
    }))
  })

  it('advances Withers and commits a lethal competing hit and nether star drop once', () => {
    const fixture = makeFixture(witherStructureAt)
    const aliceFrames = fixture.connect('socket-a')
    const bobFrames = fixture.connect('socket-b')
    fixture.receive('socket-a', join('alice'))
    fixture.receive('socket-b', join('bob'))
    fixture.receiveWither('socket-a', {
      _tag: 'WitherCommand',
      command: {
        _tag: 'SummonWither', actor: 'alice', requestId: 'summon', expectedRevision: 0,
        dimension: 'world-1', position: { x: 1, y: 66, z: 0 },
      },
    })

    for (const at of [{ x: 0, y: 72, z: 0 }, { x: 5, y: 78, z: 0 }, { x: 8, y: 81, z: 0 }]) {
      for (const [socket, player] of [['socket-a', 'alice'], ['socket-b', 'bob']] as const) {
        fixture.receive(socket, {
          _tag: 'PlayerMove', player: playerId(player), at,
          facing: { yawRadians: 0, pitchRadians: 0 },
        })
      }
      fixture.advanceTime(1_000)
    }
    fixture.server.tick(10_000)
    for (const at of [{ x: 5, y: 78, z: 0 }, { x: 0, y: 72, z: 0 }, { x: 0, y: 64, z: 0 }]) {
      fixture.advanceTime(1_000)
      for (const [socket, player] of [['socket-a', 'alice'], ['socket-b', 'bob']] as const) {
        fixture.receive(socket, {
          _tag: 'PlayerMove', player: playerId(player), at,
          facing: { yawRadians: 0, pitchRadians: 0 },
        })
      }
    }
    expect(witherMessages(aliceFrames).at(-1)).toMatchObject({ _tag: 'WitherSnapshot', revision: 1 })
    aliceFrames.length = 0
    bobFrames.length = 0
    for (let hit = 0; hit < 74; hit += 1) {
      if (hit > 0) fixture.advanceTime(500)
      expect(fixture.receiveWither('socket-a', {
        _tag: 'WitherCommand',
        command: {
          _tag: 'DamageWither', actor: 'alice', requestId: `setup-${String(hit)}`, expectedRevision: hit + 1,
          id: 'wither-1', amount: 300, kind: 'melee',
        },
      })).toEqual(expect.objectContaining({ accepted: true }))
    }
    aliceFrames.length = 0
    bobFrames.length = 0
    fixture.advanceTime(500)
    const lethal = (actor: string, requestId: string): WitherWireMessage => ({
      _tag: 'WitherCommand',
      command: {
        _tag: 'DamageWither', actor, requestId, expectedRevision: 75,
        id: 'wither-1', amount: 300, kind: 'melee',
      },
    })

    expect(fixture.receiveWither('socket-a', lethal('alice', 'hit-a'))).toEqual(expect.objectContaining({ accepted: true }))
    expect(fixture.receiveWither('socket-b', lethal('bob', 'hit-b'))).toEqual(expect.objectContaining({ accepted: false }))
    expect(witherMessages(aliceFrames)).toContainEqual(expect.objectContaining({
      _tag: 'WitherCommandResult', requestId: 'hit-a', accepted: true, revision: 76,
    }))
    expect(witherMessages(bobFrames)).toContainEqual(expect.objectContaining({
      _tag: 'WitherCommandResult', requestId: 'hit-b', accepted: false, revision: 76, reason: 'stale-revision',
    }))
    for (const frames of [aliceFrames, bobFrames]) {
      expect(witherMessages(frames)).toContainEqual(expect.objectContaining({
        _tag: 'WitherSnapshot', revision: 76,
        snapshot: expect.objectContaining({ withers: [] }),
      }))
      expect(messages(frames).filter((message) => message._tag === 'EntitySpawnDelta')).toEqual([
        expect.objectContaining({
          entity: expect.objectContaining({ _tag: 'item-drop', stack: { item: 'nether_star', count: 1 } }),
        }),
      ])
    }

    fixture.server.disconnect('socket-b')
    const rejoinedFrames = fixture.connect('socket-b2')
    fixture.receive('socket-b2', join('bob'))
    expect(witherMessages(rejoinedFrames)).toContainEqual(expect.objectContaining({
      _tag: 'WitherSnapshot', revision: 76,
      snapshot: expect.objectContaining({ withers: [] }),
    }))
    expect(messages(rejoinedFrames)).toContainEqual(expect.objectContaining({
      _tag: 'AuthoritativeSnapshot',
      entities: [expect.objectContaining({ _tag: 'item-drop', stack: { item: 'nether_star', count: 1 } })],
    }))
  })

  it('rejects Wither summons without a valid structure and ignores forged damage amounts', () => {
    const invalid = makeFixture()
    invalid.connect('socket-a')
    invalid.receive('socket-a', join('alice'))
    expect(invalid.receiveWither('socket-a', {
      _tag: 'WitherCommand',
      command: {
        _tag: 'SummonWither', actor: 'alice', requestId: 'invalid', expectedRevision: 0,
        dimension: 'world-1', position: { x: 1, y: 66, z: 0 },
      },
    })).toEqual({ accepted: false, reason: 'invalid-command' })

    const valid = makeFixture(witherStructureAt)
    const frames = valid.connect('socket-a')
    valid.receive('socket-a', join('alice'))
    valid.receiveWither('socket-a', {
      _tag: 'WitherCommand',
      command: {
        _tag: 'SummonWither', actor: 'alice', requestId: 'summon', expectedRevision: 0,
        dimension: 'world-1', position: { x: 1, y: 66, z: 0 },
      },
    })
    for (const at of [{ x: 0, y: 72, z: 0 }, { x: 5, y: 78, z: 0 }, { x: 8, y: 81, z: 0 }]) {
      valid.receive('socket-a', {
        _tag: 'PlayerMove', player: playerId('alice'), at,
        facing: { yawRadians: 0, pitchRadians: 0 },
      })
      valid.advanceTime(1_000)
    }
    valid.server.tick(10_000)
    for (const at of [{ x: 5, y: 78, z: 0 }, { x: 0, y: 72, z: 0 }, { x: 0, y: 64, z: 0 }]) {
      valid.advanceTime(1_000)
      valid.receive('socket-a', {
        _tag: 'PlayerMove', player: playerId('alice'), at,
        facing: { yawRadians: 0, pitchRadians: 0 },
      })
    }
    valid.receiveWither('socket-a', {
      _tag: 'WitherCommand',
      command: {
        _tag: 'DamageWither', actor: 'alice', requestId: 'forged', expectedRevision: 1,
        id: 'wither-1', amount: 300, kind: 'melee',
      },
    })
    expect(witherMessages(frames).at(-1)).toMatchObject({
      _tag: 'WitherSnapshot', snapshot: { withers: [expect.objectContaining({
        snapshot: expect.objectContaining({ state: expect.objectContaining({ healthPoints: 296 }) }),
      })] },
    })

    const revision = (witherMessages(frames).at(-1) as Extract<WitherWireMessage, { _tag: 'WitherSnapshot' }>).revision
    const rapid = {
      _tag: 'WitherCommand',
      command: {
        _tag: 'DamageWither', actor: 'alice', requestId: 'rapid', expectedRevision: revision,
        id: 'wither-1', amount: 4, kind: 'melee',
      },
    } as const satisfies WitherWireMessage
    expect(valid.receiveWither('socket-a', rapid)).toEqual({ accepted: false, reason: 'invalid-command' })
    const rapidResult = witherMessages(frames).at(-1)
    expect(rapidResult).toMatchObject({ _tag: 'WitherCommandResult', requestId: 'rapid', accepted: false, reason: 'invalid-command' })
    valid.advanceTime(500)
    expect(valid.receiveWither('socket-a', rapid)).toEqual({ accepted: false, reason: 'invalid-command' })
    expect(witherMessages(frames).at(-1)).toEqual(rapidResult)

    expect(valid.receiveWither('socket-a', {
      _tag: 'WitherCommand',
      command: {
        _tag: 'DamageWither', actor: 'alice', requestId: 'ranged', expectedRevision: revision,
        id: 'wither-1', amount: 4, kind: 'ranged',
      },
    })).toEqual({ accepted: false, reason: 'invalid-command' })

    expect(valid.receiveWither('socket-a', {
      _tag: 'WitherCommand',
      command: {
        _tag: 'DamageWither', actor: 'alice', requestId: 'after-cooldown', expectedRevision: revision,
        id: 'wither-1', amount: 999, kind: 'melee',
      },
    })).toEqual(expect.objectContaining({ accepted: true }))
  })
  it('authoritatively resolves a Blaze death through mx-gameplay drop and experience rules', () => {
    const fixture = makeFixture()
    const frames = fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    expect(fixture.server.spawnEntity({
      _tag: 'living',
      entityId: 'blaze-1' as EntityId,
      entityType: 'blaze',
      at: { x: 1, y: 64, z: 0 },
      health: 1,
      maxHealth: 20,
    })).toEqual(Result.succeed(true))
    frames.length = 0

    expect(fixture.receive('socket-a', {
      _tag: 'EntityAttackCommand',
      heldSlot: 0,
      commandId: 'blaze-kill' as CommandId,
      player: playerId('alice'),
      world: worldId('world-1'),
      expectedRevision: fixture.server.snapshot().revision,
      entityId: 'blaze-1' as EntityId,
    })).toEqual(expect.objectContaining({ accepted: true }))

    // mx-gameplay 0.11.0 defines BLAZE_DROPS = [], so the kill despawns the Blaze and awards
    // BLAZE_XP_REWARD (10) without an item drop.
    expect(messages(frames)).toEqual([
      expect.objectContaining({ _tag: 'AuthoritativeCommandAccepted', commandId: 'blaze-kill' }),
      expect.objectContaining({ _tag: 'EntityDespawnDelta', entityId: 'blaze-1' }),
      expect.objectContaining({ _tag: 'PlayerVitalsDelta', player: 'alice', state: expect.objectContaining({ experience: 10 }) }),
    ])
  })

  it('accepts End portal travel only for a server-owned portal block', () => {
    const usedPortals: Array<Extract<NetworkMessage, { readonly _tag: 'EndPortalUseCommand' }>> = []
    const fixture = makeFixture(undefined, undefined, undefined, undefined, undefined, {
      staticBlocks: [{ at: { x: 1, y: 64, z: 0 }, block: 'end_portal' }],
      onEndPortalUse: (_clientId, command) => usedPortals.push(command),
    })
    fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))

    const valid = {
      _tag: 'EndPortalUseCommand',
      commandId: 'end-valid' as CommandId,
      player: playerId('alice'),
      world: worldId('world-1'),
      expectedRevision: fixture.server.snapshot().revision,
      portal: { x: 1, y: 64, z: 0 },
    } as const satisfies NetworkMessage
    expect(fixture.receive('socket-a', valid)).toEqual(expect.objectContaining({ accepted: true }))
    expect(usedPortals).toEqual([valid])

    expect(fixture.receive('socket-a', {
      ...valid,
      commandId: 'end-forged' as CommandId,
      portal: { x: 2, y: 64, z: 0 },
    })).toEqual({ accepted: false, reason: 'invalid-command' })
    expect(usedPortals).toEqual([valid])
  })

  it('accepts Nether portal travel only for a server-owned portal block', () => {
    const usedPortals: Array<Extract<NetworkMessage, { readonly _tag: 'NetherPortalUseCommand' }>> = []
    const fixture = makeFixture(undefined, undefined, undefined, undefined, undefined, {
      staticBlocks: [{ at: { x: 1, y: 64, z: 0 }, block: 'nether_portal' }],
      onNetherPortalUse: (_clientId, command) => usedPortals.push(command),
    })
    fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))

    const valid = {
      _tag: 'NetherPortalUseCommand',
      commandId: 'nether-valid' as CommandId,
      player: playerId('alice'),
      world: worldId('world-1'),
      expectedRevision: fixture.server.snapshot().revision,
      portal: { x: 1, y: 64, z: 0 },
    } as const satisfies NetworkMessage
    expect(fixture.receive('socket-a', valid)).toEqual(expect.objectContaining({ accepted: true }))
    expect(usedPortals).toEqual([valid])

    expect(fixture.receive('socket-a', {
      ...valid,
      commandId: 'nether-forged' as CommandId,
      portal: { x: 2, y: 64, z: 0 },
    })).toEqual({ accepted: false, reason: 'invalid-command' })
    expect(usedPortals).toEqual([valid])
  })

  it('refuses spawned entities and realm arrivals outside addressable cells', () => {
    const far = 1.7976931348623157e308
    const source = makeFixture()
    source.connect('socket-a')
    source.receive('socket-a', join('alice'))
    expect(source.server.spawnEntity({
      _tag: 'living', entityId: EntityId.make('creeper-far'), entityType: 'creeper', at: { x: far, y: 64, z: far }, health: 20, maxHealth: 20,
    })).toEqual(Result.fail({
      _tag: 'PositionOutsideAddressableCells', subject: 'entity', id: 'creeper-far', at: { x: far, y: 64, z: far },
    }))
    expect(source.server.snapshot().revision).toBe(0)

    const destination = makeFixture()
    destination.connect('socket-b')
    const transfer = Result.getOrThrow(source.server.detachPlayer('socket-a'))
    expect(transfer).toBeDefined()
    if (transfer === undefined) throw new Error('alice was not detached')
    const prepared = Result.getOrThrow(destination.server.prepareRealmTransfer())
    expect(destination.server.acceptRealmTransfer('socket-b', transfer, {
      commandId: CommandId.make('far-transfer'),
      fromWorld: worldId('world-1'),
      at: { x: far, y: 65, z: 0 },
      facing: { yawRadians: 0, pitchRadians: 0 },
    }, prepared)).toMatchObject(Result.fail({ _tag: 'PositionOutsideAddressableCells' }))
    expect(destination.server.snapshot().players).toEqual([])
  })

  it('moves player authority between realms and sends an arrival snapshot', () => {
    const enchantedStone = { item: 'stone' as const, durability: null, enchantments: [] }
    const source = makeFixture(() => null, 6_000, undefined, 'clear', 'overworld', {
      metadata: {
        anvilNames: [{ player: playerId('alice'), names: [{ slot: 0, name: 'Endbringer' }] }],
        enchantments: [{ player: playerId('alice'), seed: 73, items: [{ slot: 0, item: enchantedStone }] }],
      },
    })
    source.connect('socket-a')
    source.receive('socket-a', join('alice'))

    const destinationFrames: Array<WireText> = []
    const destination = Result.getOrThrow(makeMultiplayerServerCore({
      worldId: 'end',
      dimension: 'end',
      seed: 42,
      allowedBlocks: new Set(['end_stone', 'end_portal']),
      bounds: { minX: -10, maxX: 10, minY: 0, maxY: 100, minZ: -10, maxZ: 10 },
      spawnAt: { x: 0, y: 64, z: 0 },
      chunkSource: airTerrain,
      parts: makeMultiplayerServerCoreParts(),
      staticBlocks: [{ at: { x: 0, y: 64, z: 0 }, block: 'end_portal' }],
    }))
    expect(destination.connect('socket-a', (wire) => destinationFrames.push(wire))).toBe(true)

    const transfer = Result.getOrThrow(source.server.detachPlayer('socket-a'))
    if (transfer === undefined) throw new Error('alice was not detached')
    expect(source.server.snapshot().players).toEqual([])
    const prepared = Result.getOrThrow(destination.prepareRealmTransfer())
    expect(destination.acceptRealmTransfer('socket-a', transfer, {
      commandId: 'end-transfer' as CommandId,
      fromWorld: worldId('world-1'),
      at: { x: 0, y: 65, z: 0 },
      facing: { yawRadians: 1, pitchRadians: 0 },
    }, prepared)).toEqual(Result.succeed(true))

    expect(messages(destinationFrames)).toContainEqual(expect.objectContaining({
      _tag: 'RealmTransferSnapshot',
      commandId: 'end-transfer',
      player: playerId('alice'),
      fromWorld: worldId('world-1'),
      destinationWorld: worldId('end'),
      at: { x: 0, y: 65, z: 0 },
      authoritativeSnapshot: expect.objectContaining({
        inventories: [expect.objectContaining({ player: playerId('alice') })],
        vitals: [expect.objectContaining({ player: playerId('alice') })],
      }),
      worldSnapshot: expect.objectContaining({ world: worldId('end') }),
    }))
    expect(anvilMessages(destinationFrames)).toContainEqual({
      _tag: 'PlayerAnvilNamesDelta',
      world: worldId('end'),
      revision: 0,
      player: playerId('alice'),
      names: [{ slot: 0, name: 'Endbringer' }],
    })
    expect(enchantingMessages(destinationFrames)).toContainEqual({
      _tag: 'PlayerEnchantmentsDelta',
      world: worldId('end'),
      revision: 0,
      player: playerId('alice'),
      seed: 73,
      items: [{ slot: 0, item: enchantedStone }],
    })
  })

  it('drops furnace contents when the Ender Dragon exit portal replaces it', () => {
    const fixture = makeFixture(({ x, y, z }) => x === 0 && y === 64 && z === 0 ? 'furnace' : null,
      6_000, { x: 20, y: 76, z: 0 }, 'clear', 'end', {
        metadata: { furnaces: [{ furnaceId: '["world-1",0,64,0]', input: { item: 'cobblestone', count: 3 }, fuel: null, output: null, burnTicksRemaining: 0, burnTicksTotal: 0, station: 'furnace', cookTicks: 0 }] },
      })
    const frames = fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    frames.length = 0
    for (let hit = 0; hit < 50; hit += 1) {
      if (hit > 0) fixture.advanceTime(500)
      expect(fixture.receiveEnderDragon('socket-a', {
        _tag: 'EnderDragonCommand', command: { _tag: 'DamageEnderDragon', actor: 'alice', requestId: `portal-hit-${String(hit)}`, expectedRevision: hit },
      }).accepted).toBe(true)
    }
    expect(fixture.persisted.at(-1)?.furnaces).toEqual([])
    expect(messages(frames).filter((message) => message._tag === 'EntitySpawnDelta' && message.entity._tag === 'item-drop' && message.entity.stack.item === 'cobblestone'))
      .toEqual([expect.objectContaining({ entity: expect.objectContaining({ stack: { item: 'cobblestone', count: 3 } }) })])
  })

  it('announces an empty brewing stand when the Ender Dragon exit portal replaces it', () => {
    const at = { x: 0, y: 64, z: 0 }
    const state = Result.getOrThrow(brewingState({ ingredient: Result.getOrThrow(itemStack('nether_wart', 2)) }))
    const fixture = makeFixture(({ x, y, z }) => x === at.x && y === at.y && z === at.z ? 'brewing_stand' : null,
      6_000, { x: 20, y: 76, z: 0 }, 'clear', 'end', { metadata: { brewingStands: [{ at, state }] } })
    const frames = fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    frames.length = 0
    for (let hit = 0; hit < 50; hit += 1) {
      if (hit > 0) fixture.advanceTime(500)
      expect(fixture.receiveEnderDragon('socket-a', {
        _tag: 'EnderDragonCommand', command: { _tag: 'DamageEnderDragon', actor: 'alice', requestId: `stand-portal-${String(hit)}`, expectedRevision: hit },
      }).accepted).toBe(true)
    }
    expect(fixture.persisted.at(-1)?.brewingStands).toEqual([])
    expect(messages(frames)).toContainEqual(expect.objectContaining({ _tag: 'BrewingStandDelta', at,
      state: { bottles: [null, null, null], ingredient: null, fuel: null, fuelCharges: 0, brewProgressSecs: 0 } }))
  })

  it('authoritatively resolves Ender Dragon attacks and completion rewards', () => {
    const fixture = makeFixture(() => null, 6_000, { x: 20, y: 76, z: 0 }, 'clear', 'end')
    const frames = fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    frames.length = 0

    for (let hit = 0; hit < 50; hit += 1) {
      if (hit > 0) fixture.advanceTime(500)
      expect(fixture.receiveEnderDragon('socket-a', {
        _tag: 'EnderDragonCommand',
        command: { _tag: 'DamageEnderDragon', actor: 'alice', requestId: `hit-${String(hit)}`, expectedRevision: hit },
      })).toEqual(expect.objectContaining({ accepted: true }))
    }

    expect(enderDragonMessages(frames)).toContainEqual(expect.objectContaining({
      _tag: 'EnderDragonSnapshot', revision: 50,
      snapshot: expect.objectContaining({ phase: 'dead', health: 0, rewardEmitted: true }),
    }))
    expect(messages(frames)).toEqual(expect.arrayContaining([
      expect.objectContaining({
        _tag: 'PlayerVitalsDelta',
        player: playerId('alice'),
        state: expect.objectContaining({ experience: 12_000 }),
      }),
      expect.objectContaining({
        _tag: 'EntitySpawnDelta',
        entity: expect.objectContaining({ _tag: 'item-drop', stack: { item: 'dragon_egg', count: 1 } }),
      }),
    ]))
    expect(fixture.server.snapshot().blocks).toEqual(expect.arrayContaining([
      expect.objectContaining({ at: { x: 0, y: 64, z: 0 }, block: 'end_portal' }),
    ]))
  })

  it('authoritatively applies Ender Dragon charge damage in the End dimension', () => {
    const fixture = makeFixture(() => null, 6_000, { x: 8, y: 72, z: 0 }, 'clear', 'end')
    const frames = fixture.connect('socket-a')
    fixture.receive('socket-a', join('alice'))
    frames.length = 0

    fixture.tick(14_000)

    expect(enderDragonMessages(frames)).toContainEqual(expect.objectContaining({
      _tag: 'EnderDragonSnapshot',
      snapshot: expect.objectContaining({ phase: 'charging' }),
    }))
    expect(messages(frames)).toContainEqual(expect.objectContaining({
      _tag: 'PlayerVitalsDelta',
      player: playerId('alice'),
      state: expect.objectContaining({ health: 10 }),
    }))
  })

  describe('breaking a facility drops what it was storing', () => {
    // Before the fix, `BlockBreak` deleted a chest/furnace/brewing stand's
    // state with no preceding read of its contents, so the stored items were
    // silently destroyed instead of dropped. Each case here seeds a facility
    // with known contents through `initialState` (mirroring how the real
    // server loads a state file) and asserts those contents survive as
    // `item-drop` entities once the block is broken through the real
    // `BlockBreak` command path.

    it('drops a chest\'s stored items instead of destroying them', () => {
      const at = { x: 1, y: 64, z: 1 }
      const containerId = `overworld:${String(at.x)},${String(at.y)},${String(at.z)}`
      const fixture = makeFixture(
        ({ x, y, z }) => x === at.x && y === at.y && z === at.z ? 'chest' : null,
        6_000,
        { x: 0, y: 64, z: 0 },
        'clear',
        'overworld',
        { metadata: { containers: [{ containerId, kind: 'chest', slots: [{ ...Result.getOrThrow(itemStackFromUnknown('stone', 5)), durability: null }, ...Array.from({ length: CHEST_CONTAINER_CAPACITY - 1 }, () => null)] }] } },
      )
      const frames = fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      frames.length = 0

      expect(fixture.receive('socket-a', { _tag: 'BlockBreak', player: playerId('alice'), at }).accepted).toBe(true)

      expect(messages(frames)).toContainEqual(expect.objectContaining({
        _tag: 'EntitySpawnDelta',
        entity: expect.objectContaining({ _tag: 'item-drop', stack: { item: 'stone', count: 5 } }),
      }))
    })

    it('drops a furnace\'s input, fuel, and output instead of destroying them', () => {
      const at = { x: 2, y: 64, z: 1 }
      const furnaceId = JSON.stringify(['world-1', at.x, at.y, at.z])
      const fixture = makeFixture(
        ({ x, y, z }) => x === at.x && y === at.y && z === at.z ? 'furnace' : null,
        6_000,
        { x: 0, y: 64, z: 0 },
        'clear',
        'overworld',
        {
          metadata: {
            furnaces: [{
              furnaceId,
              input: { item: 'raw_iron', count: 3 },
              fuel: { item: 'coal', count: 2 },
              output: { item: 'iron_ingot', count: 1 },
              burnTicksRemaining: 40, burnTicksTotal: 40, station: 'furnace',
              cookTicks: 10,
            }],
          },
        },
      )
      const frames = fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      frames.length = 0

      expect(fixture.receive('socket-a', { _tag: 'BlockBreak', player: playerId('alice'), at }).accepted).toBe(true)

      const drops = messages(frames)
        .filter((message): message is Extract<NetworkMessage, { readonly _tag: 'EntitySpawnDelta' }> => message._tag === 'EntitySpawnDelta')
        .map((message) => message.entity)
      expect(drops).toEqual(expect.arrayContaining([
        expect.objectContaining({ _tag: 'item-drop', stack: { item: 'raw_iron', count: 3 } }),
        expect.objectContaining({ _tag: 'item-drop', stack: { item: 'coal', count: 2 } }),
        expect.objectContaining({ _tag: 'item-drop', stack: { item: 'iron_ingot', count: 1 } }),
      ]))
    })

    it('drops a brewing stand\'s bottle and ingredient, discarding only fuel charge progress', () => {
      const at = { x: 1, y: 64, z: 2 }
      const fixture = makeFixture(
        ({ x, y, z }) => x === at.x && y === at.y && z === at.z ? 'brewing_stand' : null,
        6_000,
        { x: 0, y: 64, z: 0 },
        'clear',
        'overworld',
        {
          metadata: {
            brewingStands: [{
              at,
              state: Result.getOrThrow(brewingState({ bottles: [Result.getOrThrow(itemStack('water_bottle', 1)), Result.getOrThrow(itemStack('awkward_potion', 1)), Result.getOrThrow(itemStack('potion_of_poison', 1))], ingredient: Result.getOrThrow(itemStack('nether_wart', 2)), fuel: Result.getOrThrow(itemStack('blaze_powder', 3)), fuelCharges: 1 })),
            }],
          },
        },
      )
      const frames = fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      frames.length = 0

      expect(fixture.receive('socket-a', { _tag: 'BlockBreak', player: playerId('alice'), at }).accepted).toBe(true)

      const drops = messages(frames)
        .filter((message): message is Extract<NetworkMessage, { readonly _tag: 'EntitySpawnDelta' }> => message._tag === 'EntitySpawnDelta')
        .map((message) => message.entity)
      expect(drops).toEqual(expect.arrayContaining([
        expect.objectContaining({ _tag: 'item-drop', stack: { item: 'water_bottle', count: 1 } }),
        expect.objectContaining({ _tag: 'item-drop', stack: { item: 'nether_wart', count: 2 } }),
      ]))
    })

    it('converts a finished potion into its item form when the brewing stand holding it is broken', () => {
      const at = { x: 1, y: 64, z: 3 }
      const fixture = makeFixture(
        ({ x, y, z }) => x === at.x && y === at.y && z === at.z ? 'brewing_stand' : null,
        6_000,
        { x: 0, y: 64, z: 0 },
        'clear',
        'overworld',
        {
          metadata: {
            brewingStands: [{
              at,
              state: Result.getOrThrow(brewingState({ bottles: [Result.getOrThrow(itemStack('potion_of_swiftness', 1)), undefined, undefined] })),
            }],
          },
        },
      )
      const frames = fixture.connect('socket-a')
      fixture.receive('socket-a', join('alice'))
      frames.length = 0

      expect(fixture.receive('socket-a', { _tag: 'BlockBreak', player: playerId('alice'), at }).accepted).toBe(true)

      expect(messages(frames)).toContainEqual(expect.objectContaining({
        _tag: 'EntitySpawnDelta',
        entity: expect.objectContaining({ _tag: 'item-drop', stack: { item: 'potion_of_swiftness', count: 1 } }),
      }))
    })
  })
})

describe('ender dragon contact protection', () => {
  it('applies resistance and absorption to dragon damage', () => {
    const fixture = makeFixture(undefined, undefined, { x: 8, y: 72, z: 0 }, undefined, 'end', {
      metadata: {
        enderDragon: { phase: 'perching', phaseTimerSecs: 3.9, health: 200, rewardEmitted: false },
        statusEffects: [{ player: playerId('alice'), state: { absorptionHealthPoints: 1, effects: [
          { type: 'absorption', remainingSecs: 30, pulseClockSecs: 0, amplifier: 0 },
          { type: 'resistance', remainingSecs: 30, pulseClockSecs: 0, amplifier: 0 },
        ] } }],
      },
    })
    const frames = fixture.connect('socket-a')
    expect(fixture.receive('socket-a', { ...join('alice'), at: { x: 8, y: 72, z: 0 } }).accepted).toBe(true)
    frames.length = 0
    fixture.tick(100)
    const vitals = messages(frames).find((message) => message._tag === 'PlayerVitalsDelta')
    expect(vitals?._tag === 'PlayerVitalsDelta' ? vitals.state.health : undefined).toBeCloseTo(13)
    expect(messages(frames)).toContainEqual(expect.objectContaining({ _tag: 'PlayerStatusEffectsDelta', state: expect.objectContaining({ absorptionHealthPoints: 0 }) }))
  })
})

describe('player-versus-player attacks', () => {
  const equipment = { head: null, chest: null, legs: null, feet: null, offhand: null }
  const armedFixture = (chest: 'iron_chestplate' | 'leather_chestplate' | 'gold_chestplate' = 'iron_chestplate', protectedTarget = false) => {
    const fixture = makeFixture(undefined, undefined, undefined, undefined, undefined, {
      metadata: {
        statusEffects: protectedTarget ? [{ player: playerId('bob'), state: { absorptionHealthPoints: 4, effects: [
          { type: 'absorption', remainingSecs: 30, pulseClockSecs: 0, amplifier: 0 },
          { type: 'resistance', remainingSecs: 30, pulseClockSecs: 0, amplifier: 0 },
        ] } }] : [],
        inventories: [
          { player: playerId('alice'), state: { slots: [{ item: 'diamond_sword', count: 1 }], selectedSlot: 0 } },
          {
            player: playerId('bob'),
            state: { slots: [], selectedSlot: 0, equipment: { ...equipment, chest: { item: chest, count: 1 } } },
          },
        ],
      },
    })
    const alice = fixture.connect('socket-a')
    const bob = fixture.connect('socket-b')
    fixture.receive('socket-a', join('alice'))
    fixture.receive('socket-b', join('bob'))
    let sequence = 0
    const revision = (): number => fixture.persisted.at(-1)?.revision ?? 0
    const attack = (target: string, heldSlot = 0, attacker: 'alice' | 'bob' = 'alice'): ReceiveResult => {
      sequence += 1
      return fixture.receive(attacker === 'alice' ? 'socket-a' : 'socket-b', {
        _tag: 'PlayerAttackCommand',
        commandId: `attack-${String(sequence)}` as CommandId,
        expectedRevision: revision(),
        player: playerId(attacker),
        world: worldId('world-1'),
        target: playerId(target),
        heldSlot,
      })
    }
    const healthOf = (out: ReadonlyArray<WireText>, player: string): number | undefined =>
      messages(out)
        .flatMap((message) => message._tag === 'PlayerVitalsDelta' && message.player === player ? [message.state.health] : [])
        .at(-1)
    return { ...fixture, alice, bob, attack, revision, healthOf }
  }

  it('applies the held weapon and the target armour and tells both players', () => {
    const fixture = armedFixture()

    expect(fixture.attack('bob')).toEqual(expect.objectContaining({ accepted: true }))

    expect(fixture.healthOf(fixture.alice, 'bob')).toBeCloseTo(20 - 7 * 0.9)
    expect(fixture.healthOf(fixture.bob, 'bob')).toBeCloseTo(20 - 7 * 0.9)
  })

  it('applies resistance and absorption to a player attack after armour', () => {
    const fixture = armedFixture('iron_chestplate', true)
    expect(fixture.attack('bob').accepted).toBe(true)
    expect(fixture.healthOf(fixture.bob, 'bob')).toBeCloseTo(20 - (7 * 0.9 * 0.8 - 4))
    expect(messages(fixture.bob)).toContainEqual(expect.objectContaining({ _tag: 'PlayerStatusEffectsDelta', player: 'bob', state: expect.objectContaining({ absorptionHealthPoints: 0 }) }))
  })

  it.each([
    ['leather_chestplate', 20 - 7 * 0.976],
    ['gold_chestplate', 20 - 7 * 0.94],
  ] as const)('applies %s protection against a player attack', (chest, expectedHealth) => {
    const fixture = armedFixture(chest)

    expect(fixture.attack('bob')).toEqual(expect.objectContaining({ accepted: true }))
    expect(fixture.healthOf(fixture.bob, 'bob')).toBeCloseTo(expectedHealth)
  })

  it('counts the weapon sharpness and the target protection', () => {
    const fixture = makeFixture(undefined, undefined, undefined, undefined, undefined, {
      metadata: {
        inventories: [
          { player: playerId('alice'), state: { slots: [{ item: 'diamond_sword', count: 1 }], selectedSlot: 0 } },
          { player: playerId('bob'), state: { slots: [{ item: 'iron_chestplate', count: 1 }], selectedSlot: 0 } },
        ],
        enchantments: [
          { player: playerId('alice'), seed: 1, items: [{ slot: 0, item: { item: 'diamond_sword', durability: { current: 1561, max: 1561 }, enchantments: [{ id: 'sharpness', level: EnchantmentLevel(2) }] } }] },
          { player: playerId('bob'), seed: 1, items: [{ slot: 0, item: { item: 'iron_chestplate', durability: { current: 240, max: 240 }, enchantments: [{ id: 'protection', level: EnchantmentLevel(4) }] } }] },
        ],
      },
    })
    const alice = fixture.connect('socket-a')
    fixture.connect('socket-b')
    fixture.receive('socket-a', join('alice'))
    fixture.receive('socket-b', join('bob'))
    expect(fixture.receive('socket-b', {
      _tag: 'PlayerInventoryCommand',
      commandId: 'equip' as CommandId,
      expectedRevision: fixture.persisted.at(-1)?.revision ?? 0,
      player: playerId('bob'),
      world: worldId('world-1'),
      action: { _tag: 'equip-item', source: 0, equipmentSlot: 'chest' },
    })).toEqual(expect.objectContaining({ accepted: true }))

    expect(fixture.receive('socket-a', {
      _tag: 'PlayerAttackCommand',
      commandId: 'attack' as CommandId,
      expectedRevision: fixture.persisted.at(-1)?.revision ?? 0,
      player: playerId('alice'),
      world: worldId('world-1'),
      target: playerId('bob'),
      heldSlot: 0,
    })).toEqual(expect.objectContaining({ accepted: true }))

    // Sharpness II adds 1.5 to 7; the chestplate leaves 1 - 1.75/25 of it and Protection IV 0.84 of that.
    const delta = messages(alice).filter((message) => message._tag === 'PlayerVitalsDelta' && message.player === 'bob').at(-1)
    expect(delta?._tag === 'PlayerVitalsDelta' ? delta.state.health : undefined).toBeCloseTo(20 - 8.5 * 0.93 * 0.84)
  })

  const inventoryOf = (fixture: ReturnType<typeof makeFixture>, player: string) =>
    fixture.persisted.at(-1)?.inventories.find((entry) => entry.player === player)?.state

  const wearFixture = (weapon: Readonly<{ item: string; current: number; max: number }>, chestLeft: number) => {
    const fixture = makeFixture(undefined, undefined, undefined, undefined, undefined, {
      metadata: {
        inventories: [
          {
            player: playerId('alice'),
            state: { slots: [null, { item: weapon.item, count: 1, durability: { current: weapon.current, max: weapon.max } }], selectedSlot: 0 },
          },
          {
            player: playerId('bob'),
            state: {
              slots: [null], selectedSlot: 0,
              equipment: {
                ...equipment,
                head: { item: 'iron_helmet', count: 1, durability: { current: 100, max: 165 } },
                chest: { item: 'iron_chestplate', count: 1, durability: { current: chestLeft, max: 240 } },
              },
            },
          },
        ],
      },
    })
    const alice = fixture.connect('socket-a')
    const bob = fixture.connect('socket-b')
    fixture.receive('socket-a', join('alice'))
    fixture.receive('socket-b', join('bob'))
    let blows = 0
    const attack = (): ReceiveResult => {
      blows += 1
      return fixture.receive('socket-a', {
        _tag: 'PlayerAttackCommand', commandId: `wear-${String(blows)}` as CommandId,
        expectedRevision: fixture.persisted.at(-1)?.revision ?? 0,
        player: playerId('alice'), world: worldId('world-1'), target: playerId('bob'), heldSlot: 1,
      })
    }
    return { ...fixture, alice, bob, attack }
  }

  it('wears the weapon that struck and every armour piece the target wears, and tells both players', () => {
    const fixture = wearFixture({ item: 'diamond_sword', current: 1_000, max: 1_561 }, 200)

    expect(fixture.attack()).toEqual(expect.objectContaining({ accepted: true }))

    expect(inventoryOf(fixture, 'alice')?.slots[1]).toEqual({ item: 'diamond_sword', count: 1, durability: { current: 999, max: 1_561 } })
    expect(inventoryOf(fixture, 'bob')?.equipment).toEqual({
      ...equipment,
      head: { item: 'iron_helmet', count: 1, durability: { current: 99, max: 165 } },
      chest: { item: 'iron_chestplate', count: 1, durability: { current: 199, max: 240 } },
    })
    for (const out of [fixture.alice, fixture.bob]) {
      const told = messages(out).flatMap((message) => message._tag === 'PlayerInventoryDelta' ? [message] : [])
      expect(told.find(({ player }) => player === 'alice')?.state).toEqual(inventoryOf(fixture, 'alice'))
      expect(told.find(({ player }) => player === 'bob')?.state).toEqual(inventoryOf(fixture, 'bob'))
    }
  })

  it('wears nothing when the blow is refused', () => {
    const fixture = wearFixture({ item: 'diamond_sword', current: 1_000, max: 1_561 }, 200)
    fixture.attack()

    expect(fixture.attack()).toEqual({ accepted: false, reason: 'invalid-command' })

    expect(inventoryOf(fixture, 'alice')?.slots[1]?.durability?.current).toBe(999)
    expect(inventoryOf(fixture, 'bob')?.equipment?.chest?.durability?.current).toBe(199)
  })

  it('removes a weapon and an armour piece that break, after they counted for that blow', () => {
    const fixture = wearFixture({ item: 'diamond_sword', current: 1, max: 1_561 }, 1)

    expect(fixture.attack()).toEqual(expect.objectContaining({ accepted: true }))

    expect(inventoryOf(fixture, 'alice')?.slots[1]).toBeNull()
    expect(inventoryOf(fixture, 'bob')?.equipment?.chest).toBeNull()
    expect(inventoryOf(fixture, 'bob')?.equipment?.head?.durability?.current).toBe(99)
    const health = fixture.persisted.at(-1)?.vitals.find(({ player }) => player === 'bob')?.state.health
    // Helmet 2 and chestplate 6 points against 7 damage: 1 - (8 - 7 / 2) / 25 of it gets through.
    expect(health).toBeCloseTo(20 - 7 * (1 - 4.5 / 25))
  })

  it('drops a worn weapon at its worn durability on death, and wears it again once picked up', () => {
    const fixture = wearFixture({ item: 'diamond_sword', current: 1_000, max: 1_561 }, 200)
    fixture.attack()
    const revision = (): number => fixture.persisted.at(-1)?.revision ?? 0
    for (let blow = 0; blow < 20; blow += 1) {
      expect(fixture.receive('socket-b', {
        _tag: 'PlayerAttackCommand', commandId: `return-${String(blow)}` as CommandId, expectedRevision: revision(),
        player: playerId('bob'), world: worldId('world-1'), target: playerId('alice'), heldSlot: 0,
      })).toEqual(expect.objectContaining({ accepted: true }))
      fixture.advanceTime(500)
    }
    const sword = fixture.persisted.at(-1)?.entities?.find((entity) => entity._tag === 'item-drop' && entity.stack.item === 'diamond_sword')
    if (sword?._tag !== 'item-drop') throw new Error('alice dropped no sword')
    expect(sword.stack).toEqual({ item: 'diamond_sword', count: 1, durability: { current: 999, max: 1_561 } })

    expect(fixture.receive('socket-b', {
      _tag: 'EntityPickupCommand', commandId: 'take-sword' as CommandId, expectedRevision: revision(),
      player: playerId('bob'), world: worldId('world-1'), entityId: sword.entityId,
    })).toEqual(expect.objectContaining({ accepted: true }))
    expect(fixture.receive('socket-a', {
      _tag: 'PlayerVitalsCommand', commandId: 'alice-returns' as CommandId, expectedRevision: revision(),
      player: playerId('alice'), world: worldId('world-1'), action: 'respawn',
    })).toEqual(expect.objectContaining({ accepted: true }))
    const heldSlot = inventoryOf(fixture, 'bob')?.slots.findIndex((stack) => stack?.item === 'diamond_sword') ?? -1
    expect(fixture.receive('socket-b', {
      _tag: 'PlayerAttackCommand', commandId: 'with-the-sword' as CommandId, expectedRevision: revision(),
      player: playerId('bob'), world: worldId('world-1'), target: playerId('alice'), heldSlot,
    })).toEqual(expect.objectContaining({ accepted: true }))
    expect(inventoryOf(fixture, 'bob')?.slots[heldSlot]).toEqual({ item: 'diamond_sword', count: 1, durability: { current: 998, max: 1_561 } })
  })

  it('does not wear a held item that is no melee tool', () => {
    const fixture = wearFixture({ item: 'bow', current: 100, max: 384 }, 200)

    expect(fixture.attack()).toEqual(expect.objectContaining({ accepted: true }))

    expect(inventoryOf(fixture, 'alice')?.slots[1]?.durability?.current).toBe(100)
    expect(inventoryOf(fixture, 'bob')?.equipment?.chest?.durability?.current).toBe(199)
  })

  it('keeps the enchantments of a worn weapon in step, spares some wear for Unbreaking and drops them when it breaks', () => {
    const enchanted = { item: 'diamond_sword', durability: { current: 20, max: 1_561 }, enchantments: [{ id: 'unbreaking', level: EnchantmentLevel(3) }] } as const
    const fixture = makeFixture(undefined, undefined, undefined, undefined, undefined, {
      metadata: {
        inventories: [
          { player: playerId('alice'), state: { slots: [{ item: 'diamond_sword', count: 1, durability: enchanted.durability }], selectedSlot: 0 } },
          { player: playerId('bob'), state: { slots: [], selectedSlot: 0 } },
        ],
        enchantments: [{ player: playerId('alice'), seed: 1, items: [{ slot: 0, item: enchanted }] }],
        anvilNames: [{ player: playerId('alice'), names: [{ slot: 0, name: 'Dusk' }] }],
      },
    })
    fixture.connect('socket-a')
    fixture.connect('socket-b')
    fixture.receive('socket-a', join('alice'))
    fixture.receive('socket-b', join('bob'))
    const saved = () => fixture.persisted.at(-1)
    const weapon = () => inventoryOf(fixture, 'alice')?.slots[0]
    const enchantment = () => saved()?.enchantments?.find(({ player }) => player === 'alice')?.items[0]?.item
    const blow = (index: number): void => {
      if (saved()?.vitals.find(({ player }) => player === 'bob')?.state.health === 0) {
        fixture.receive('socket-b', {
          _tag: 'PlayerVitalsCommand', commandId: `respawn-${String(index)}` as CommandId, expectedRevision: saved()?.revision ?? 0,
          player: playerId('bob'), world: worldId('world-1'), action: 'respawn',
        })
      }
      expect(fixture.receive('socket-a', {
        _tag: 'PlayerAttackCommand', commandId: `blow-${String(index)}` as CommandId, expectedRevision: saved()?.revision ?? 0,
        player: playerId('alice'), world: worldId('world-1'), target: playerId('bob'), heldSlot: 0,
      })).toEqual(expect.objectContaining({ accepted: true }))
      fixture.advanceTime(500)
    }

    for (let index = 0; index < 20; index += 1) blow(index)
    const left = weapon()?.durability?.current ?? 0
    expect(left).toBeGreaterThan(0)
    expect(left).toBeLessThan(20)
    expect(enchantment()).toEqual({ ...enchanted, durability: { current: left, max: 1_561 } })

    for (let index = 20; index < 400 && weapon() !== null; index += 1) blow(index)
    expect(weapon()).toBeNull()
    expect(enchantment()).toBeUndefined()
    expect(saved()?.anvilNames?.find(({ player }) => player === 'alice')?.names ?? []).toEqual([])
  })

  it('ignores a second blow until the hurt immunity has passed', () => {
    const fixture = armedFixture()
    fixture.attack('bob')

    fixture.advanceTime(499)
    expect(fixture.attack('bob')).toEqual({ accepted: false, reason: 'invalid-command' })
    fixture.advanceTime(1)
    expect(fixture.attack('bob')).toEqual(expect.objectContaining({ accepted: true }))

    expect(fixture.healthOf(fixture.alice, 'bob')).toBeCloseTo(20 - 2 * 7 * 0.9)
  })

  it('refuses a target out of reach, itself and an unknown player', () => {
    const fixture = armedFixture()
    fixture.advanceTime(60_000)
    expect(fixture.receive('socket-b', {
      _tag: 'PlayerMove',
      player: playerId('bob'),
      at: { x: 8, y: 64, z: 0 },
      facing: { yawRadians: 0, pitchRadians: 0 },
    })).toEqual(expect.objectContaining({ accepted: true }))

    expect(fixture.attack('bob')).toEqual({ accepted: false, reason: 'invalid-command' })
    expect(messages(fixture.alice).at(-1)).toEqual(expect.objectContaining({ _tag: 'AuthoritativeCommandRejected', reason: 'out-of-range' }))
    expect(fixture.attack('alice')).toEqual({ accepted: false, reason: 'invalid-command' })
    fixture.attack('carol')
    expect(messages(fixture.alice).at(-1)).toEqual(expect.objectContaining({ _tag: 'AuthoritativeCommandRejected', reason: 'resource-not-found' }))
    expect(fixture.healthOf(fixture.bob, 'bob')).toBeUndefined()
  })

  it('kills the target, refuses blows on and from the dead, and allows one after respawn', () => {
    const fixture = armedFixture()
    for (let blow = 0; blow < 4; blow += 1) {
      expect(fixture.attack('bob')).toEqual(expect.objectContaining({ accepted: true }))
      fixture.advanceTime(500)
    }
    expect(fixture.healthOf(fixture.alice, 'bob')).toBe(0)
    expect(fixture.healthOf(fixture.bob, 'bob')).toBe(0)

    fixture.attack('bob')
    expect(messages(fixture.alice).at(-1)).toEqual(expect.objectContaining({ _tag: 'AuthoritativeCommandRejected', reason: 'entity-dead' }))
    expect(fixture.attack('alice', 0, 'bob')).toEqual({ accepted: false, reason: 'invalid-command' })

    expect(fixture.receive('socket-b', {
      _tag: 'PlayerVitalsCommand',
      commandId: 'respawn-bob' as CommandId,
      expectedRevision: fixture.revision(),
      player: playerId('bob'),
      world: worldId('world-1'),
      action: 'respawn',
    })).toEqual(expect.objectContaining({ accepted: true }))
    expect(fixture.healthOf(fixture.alice, 'bob')).toBe(20)

    expect(fixture.attack('bob')).toEqual(expect.objectContaining({ accepted: true }))
    expect(fixture.healthOf(fixture.alice, 'bob')).toBeLessThan(20)
  })
})
