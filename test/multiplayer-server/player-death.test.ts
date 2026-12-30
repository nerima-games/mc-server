import { CommandId, decodeFrame, encodeFrame, EntityId, PlayerId, PlayerName, WorldId, type NetworkMessage, type WireText } from '@nerima-games/mx-multiplayer'
import { Option, Result, Schema } from 'effect'
import { BlockAxis, EncodedBlockStateSchema } from '@nerima-games/mc-kernel'
import { END_PORTAL_FRAME_OFFSETS, endPortalCenterForStronghold, nearestStrongholdSite, NoiseSeed } from '@nerima-games/mc-worldgen'
import { describe, expect, it } from 'vitest'

import { makeMultiplayerServerCore, type MultiplayerServerState } from '../../apps/multiplayer-server/core'
import { makeMultiplayerServerCoreParts } from '../../apps/multiplayer-server/entrypoints/core-parts'
import { encodePlayerDamageCommand } from '../../apps/multiplayer-shared/player-damage-network'
import { decodeSleepWireMessage } from '../../apps/multiplayer-shared/sleep-network'
import { replicatedOwners } from './codec'
import { floorTerrain } from './terrain'

const alice = PlayerId.make('alice')
const bob = PlayerId.make('bob')
const world = WorldId.make('world-1')
const bed = { x: 0, y: 64, z: 1 }
const poison = { type: 'poison', amplifier: 0, remainingSecs: 45, pulseClockSecs: 0 } as const

const fixture = (metadata: Partial<MultiplayerServerState> = {}, spawnAt = { x: 0, y: 64, z: 0 }) => {
  const initialState: MultiplayerServerState = {
    revision: 0, blocks: [], inventories: [], vitals: [], timeWeather: { timeOfDay: 13_000, weather: 'clear' },
    containers: [], furnaces: [], villagerTrades: [], ...metadata,
  }
  const saves: Array<MultiplayerServerState> = [initialState]
  const server = Result.getOrThrow(makeMultiplayerServerCore({
    worldId: world, dimension: 'overworld', seed: 42, allowedBlocks: new Set(['bed']),
    bounds: { minX: spawnAt.x - 10, maxX: spawnAt.x + 10, minY: 0, maxY: 100, minZ: spawnAt.z - 10, maxZ: spawnAt.z + 10 },
    spawnAt, chunkSource: floorTerrain(0, 'air', [{ at: bed, block: 'bed' }]),
    parts: makeMultiplayerServerCoreParts(), initialState, onStateChanged: (saved) => saves.push(saved),
  }))
  const frames: Array<WireText> = []
  const send = (player: PlayerId, message: NetworkMessage) =>
    server.receive(String(player), Result.getOrThrow(encodeFrame(message, replicatedOwners)))
  const join = (player: PlayerId): void => {
    server.connect(String(player), (frame) => { if (player === alice) frames.push(frame) })
    expect(send(player, { _tag: 'PlayerJoin', player, name: PlayerName.make(String(player)), at: spawnAt }).accepted).toBe(true)
  }
  const respawn = (player: PlayerId) => send(player, {
    _tag: 'PlayerVitalsCommand', commandId: CommandId.make(`respawn-${String(player)}`), player, world,
    expectedRevision: server.snapshot().revision, action: 'respawn',
  })
  const kill = (player: PlayerId): void => {
    server.receive(String(player), encodePlayerDamageCommand({
      _tag: 'PlayerDamageCommand', commandId: `kill-${String(player)}`, player, world,
      expectedRevision: server.snapshot().revision, amount: 20,
    }))
    expect(saves.at(-1)?.vitals.find((entry) => entry.player === player)?.state.health).toBe(0)
  }
  const sleepMessages = () => frames.flatMap((frame) => {
    const message = decodeSleepWireMessage(frame)
    return message === undefined ? [] : [message]
  })
  const events = () => sleepMessages().flatMap((message) => message._tag === 'SleepEvents' ? message.events : [])
  let requests = 0
  const enterSleep = (player: PlayerId, expectedRevision: number) => {
    requests += 1
    return server.receive(String(player), JSON.stringify({
      _tag: 'SleepCommand',
      command: { _tag: 'EnterSleep', actor: player, session: String(player), requestId: `sleep-${String(requests)}`, expectedRevision, clientTick: 20, bed },
    }) as WireText)
  }
  const sleepRejection = () => sleepMessages().flatMap((message) =>
    message._tag === 'SleepCommandResult' && !message.result.accepted ? [message.result.reason] : []).at(-1)
  const network = () => frames.flatMap((frame) => {
    const decoded = decodeFrame(frame, replicatedOwners)
    return Result.isSuccess(decoded) ? [decoded.success] : []
  })
  return { server, frames, saves, send, join, respawn, kill, events, enterSleep, sleepRejection, network }
}

const dead = (player: PlayerId): Pick<MultiplayerServerState, 'vitals'> =>
  ({ vitals: [{ player, state: { health: 0, hunger: 20, experience: 0 } }] })

describe('respawning after a death', () => {
  it('ends the status effects the player died with and tells the client', () => {
    const f = fixture({ ...dead(alice), statusEffects: [{ player: alice, state: { effects: [poison] } }] })
    f.join(alice)
    f.frames.length = 0

    expect(f.respawn(alice).accepted).toBe(true)

    expect(f.saves.at(-1)?.statusEffects).toEqual([{ player: alice, state: { effects: [] } }])
    expect(f.network()).toContainEqual(expect.objectContaining({ _tag: 'PlayerStatusEffectsDelta', player: alice, state: { effects: [] } }))
    for (let ticks = 0; ticks < 100; ticks += 1) expect(Result.isSuccess(f.server.tick(50))).toBe(true)
    expect(f.saves.at(-1)?.vitals[0]?.state.health).toBe(20)
  })
})

describe('sleeping while dead', () => {
  it('refuses a bed to a player who died after joining, and allows it again after the respawn', () => {
    const f = fixture()
    f.join(alice)
    f.join(bob)
    f.kill(alice)

    expect(f.enterSleep(alice, 0).accepted).toBe(false)
    expect(f.sleepRejection()).toBe('actor-dead')

    expect(f.respawn(alice).accepted).toBe(true)
    expect(f.enterSleep(alice, 0).accepted).toBe(true)
  })

  it('refuses a bed to a player who joined dead', () => {
    const f = fixture(dead(alice))
    f.join(alice)

    expect(f.enterSleep(alice, 0).accepted).toBe(false)
    expect(f.sleepRejection()).toBe('actor-dead')
  })

  it('refuses a bed to a player who arrived dead from another realm', () => {
    const source = fixture(dead(alice))
    source.join(alice)
    const transfer = Result.getOrThrow(source.server.detachPlayer('alice'))
    if (transfer === undefined) throw new Error('the source did not hold the player')
    const f = fixture()
    f.server.connect('alice', (frame) => { f.frames.push(frame) })
    expect(f.server.acceptRealmTransfer('alice', transfer, {
      commandId: CommandId.make('arrive'), fromWorld: WorldId.make('nether'),
      at: { x: 0, y: 64, z: 0 }, facing: transfer.facing,
    }, Result.getOrThrow(f.server.prepareRealmTransfer()))).toEqual(Result.succeed(true))

    expect(f.enterSleep(alice, 0).accepted).toBe(false)
    expect(f.sleepRejection()).toBe('actor-dead')
  })

  it('wakes a sleeper who dies and does not count them toward the morning', () => {
    const f = fixture()
    f.join(alice)
    f.join(bob)
    expect(f.enterSleep(alice, 0).accepted).toBe(true)
    f.frames.length = 0

    f.kill(alice)

    expect(f.events()).toEqual([
      { _tag: 'ActorSleepChanged', actor: alice, sleeping: null },
      { _tag: 'SleepProgress', sleeping: 0, required: 2, connected: 2, ready: false },
    ])
    expect(f.enterSleep(bob, 2).accepted).toBe(true)
    expect(f.events().filter(({ _tag }) => _tag === 'NightSkipped')).toEqual([])
    expect(f.saves.at(-1)?.timeWeather.timeOfDay).toBe(13_000)
  })
})

describe('attacking a mob while dead', () => {
  it('refuses the blow until the player respawns', () => {
    const cow = EntityId.make('cow-1')
    const f = fixture({
      entities: [{ _tag: 'living', entityId: cow, entityType: 'cow', at: { x: 1, y: 64, z: 0 }, health: 10, maxHealth: 10 }],
    })
    f.join(alice)
    f.kill(alice)
    const attack = (commandId: string) => f.send(alice, {
      _tag: 'EntityAttackCommand', commandId: CommandId.make(commandId), player: alice, world,
      expectedRevision: f.server.snapshot().revision, entityId: cow, heldSlot: 0,
    })
    const cowHealth = () => f.saves.at(-1)?.entities?.flatMap((entity) => entity._tag === 'living' ? [entity.health] : [])

    expect(attack('dead-blow')).toEqual({ accepted: false, reason: 'invalid-command' })
    expect(cowHealth()).toEqual([10])

    expect(f.respawn(alice).accepted).toBe(true)
    expect(attack('living-blow').accepted).toBe(true)
    expect(cowHealth()).toEqual([9])
  })
})

describe('world changes while dead', () => {
  it('refuses breaking a block until respawn', () => {
    const f = fixture(dead(alice))
    f.join(alice)
    const revision = f.server.snapshot().revision
    const command = { _tag: 'BlockBreak', player: alice, world, at: bed } as const
    expect(f.send(alice, command).accepted).toBe(false)
    expect(f.server.snapshot().revision).toBe(revision)
    expect(f.respawn(alice).accepted).toBe(true)
    expect(f.send(alice, command).accepted).toBe(true)
  })

  it('refuses placing a block until respawn', () => {
    const f = fixture({ ...dead(alice), inventories: [{ player: alice, state: {
      selectedSlot: 0, slots: [{ item: 'bed', count: 1 }, ...Array.from({ length: 35 }, () => null)],
    } }] })
    f.join(alice)
    const revision = f.server.snapshot().revision
    const command = { _tag: 'BlockPlace', player: alice, world, at: { x: 1, y: 64, z: 0 }, block: 'bed', state: Schema.decodeUnknownSync(EncodedBlockStateSchema)(0) } as const
    expect(f.send(alice, command).accepted).toBe(false)
    expect(f.server.snapshot().revision).toBe(revision)
    expect(f.respawn(alice).accepted).toBe(true)
    expect(f.send(alice, command).accepted).toBe(true)
  })
})

describe('commands while dead', () => {
  it.each([
    ['bucket', 'water_bucket', { x: 0, y: 65, z: -2 }, 'stone'],
    ['ignite', 'fire_charge', { x: 1, y: 64, z: 0 }, 'tnt'],
    ['lever', 'bed', { x: 1, y: 64, z: 0 }, 'lever'],
  ] as const)('refuses %s until respawn', (kind, item, at, block) => {
    const f = fixture({ ...dead(alice), blocks: [{ at, block }], inventories: [{ player: alice, state: {
      selectedSlot: 0, slots: [{ item, count: 1 }, ...Array.from({ length: 35 }, () => null)],
    } }] })
    f.join(alice)
    const send = (id: string) => {
      const header = { commandId: CommandId.make(id), player: alice, world, expectedRevision: f.server.snapshot().revision }
      return f.send(alice, kind === 'bucket' ? { ...header, _tag: 'BucketUseCommand' }
        : kind === 'ignite' ? { ...header, _tag: 'IgniteTntCommand', at }
          : { ...header, _tag: 'ToggleLeverCommand', lever: at })
    }
    const before = f.server.snapshot()
    expect(send(`dead-${kind}`).accepted).toBe(false)
    expect(f.server.snapshot()).toEqual(before)
    expect(f.respawn(alice).accepted).toBe(true)
    expect(send(`alive-${kind}`).accepted).toBe(true)
  })

  it('refuses inserting an ender eye until respawn', () => {
    const site = Option.getOrThrow(nearestStrongholdSite(NoiseSeed(42), BlockAxis(0), BlockAxis(0)))
    const center = endPortalCenterForStronghold(site)
    const offset = END_PORTAL_FRAME_OFFSETS[0]!
    const frame = { x: center.x + offset.dx, y: center.y, z: center.z + offset.dz }
    const f = fixture({ ...dead(alice), blocks: [{ at: frame, block: 'end_portal_frame' }], inventories: [{ player: alice, state: {
      selectedSlot: 0, slots: [{ item: 'eye_of_ender', count: 1 }, ...Array.from({ length: 35 }, () => null)],
    } }] }, frame)
    f.join(alice)
    const send = (id: string) => f.send(alice, { _tag: 'InsertEyeIntoEndPortalFrameCommand', commandId: CommandId.make(id),
      player: alice, world, expectedRevision: f.server.snapshot().revision, frame })
    const before = f.server.snapshot()
    expect(send('dead-eye').accepted).toBe(false)
    expect(f.server.snapshot()).toEqual(before)
    expect(f.respawn(alice).accepted).toBe(true)
    expect(send('alive-eye').accepted).toBe(true)
  })

  it('refuses summoning a wither until respawn', () => {
    const blocks = [
      { at: { x: 0, y: 64, z: 0 }, block: 'soul_sand' },
      ...[-1, 0, 1].map((x) => ({ at: { x, y: 65, z: 0 }, block: 'soul_sand' })),
      ...[-1, 0, 1].map((x) => ({ at: { x, y: 66, z: 0 }, block: 'wither_skeleton_skull' })),
    ]
    const f = fixture({ ...dead(alice), blocks })
    f.join(alice)
    const send = (requestId: string) => f.server.receive('alice', JSON.stringify({ _tag: 'WitherCommand', command: {
      _tag: 'SummonWither', actor: 'alice', requestId, expectedRevision: 0, dimension: 'world-1', position: { x: 1, y: 66, z: 0 },
    } }) as WireText)
    const before = f.server.snapshot()
    expect(send('dead-wither').accepted).toBe(false)
    expect(f.server.snapshot()).toEqual(before)
    expect(f.respawn(alice).accepted).toBe(true)
    expect(send('alive-wither').accepted).toBe(true)
  })

  it('refuses picking up death drops until respawn', () => {
    const f = fixture({ inventories: [{ player: alice, state: { selectedSlot: 0,
      slots: [{ item: 'water_bucket', count: 1 }, ...Array.from({ length: 35 }, () => null)] } }] })
    f.join(alice)
    f.kill(alice)
    const drop = f.saves.at(-1)?.entities?.find((entity) => entity._tag === 'item-drop')
    if (drop === undefined) throw new Error('missing death drop')
    const send = (id: string) => f.send(alice, { _tag: 'EntityPickupCommand', commandId: CommandId.make(id),
      player: alice, world, expectedRevision: f.server.snapshot().revision, entityId: drop.entityId })
    const before = f.server.snapshot()
    expect(send('dead-pickup').accepted).toBe(false)
    expect(f.server.snapshot()).toEqual(before)
    expect(f.respawn(alice).accepted).toBe(true)
    expect(send('alive-pickup').accepted).toBe(true)
  })
})

