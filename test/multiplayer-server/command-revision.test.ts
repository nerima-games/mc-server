import { CHEST_CONTAINER_CAPACITY, brewingState, itemStack } from '@nerima-games/mc-sim'
import {
  CommandId, EntityId, PlayerId, PlayerName, WorldId, decodeFrame, encodeFrame,
  type BrewingAction, type NetworkMessage, type PlayerInventoryAction, type WireText,
} from '@nerima-games/mx-multiplayer'
import { initialEnderDragonEncounter } from '@nerima-games/mx-gameplay'
import { Result, Schema } from 'effect'
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import {
  makeMultiplayerServerCore, type MultiplayerServerOptions, type MultiplayerServerState,
} from '../../apps/multiplayer-server/core'
import { makeMultiplayerServerCoreParts } from '../../apps/multiplayer-server/entrypoints/core-parts'
import { decodeCraftingWireMessage, encodeCraftingCommand } from '../../apps/multiplayer-shared/crafting-network'
import { decodeEnderDragonWireMessage, encodeEnderDragonCommand } from '../../apps/multiplayer-shared/ender-dragon-network'
import { decodePlayerDamageWireMessage, encodePlayerDamageCommand } from '../../apps/multiplayer-shared/player-damage-network'
import { replicatedOwners } from './codec'
import { floorTerrain } from './terrain'

type Cell = Readonly<{ x: number; y: number; z: number }>
type Entity = NonNullable<MultiplayerServerState['entities']>[number]
type Stand = NonNullable<MultiplayerServerState['brewingStands']>[number]
type Slots = MultiplayerServerState['inventories'][number]['state']['slots']

/** The newest revisions a client has read: the world's, and the dragon encounter's own counter. */
type Known = Readonly<{ world: number; dragon: number }>
type Reply = Readonly<{ id: string; outcome: string }>
type Frame = Readonly<{ world?: number; dragon?: number; reply?: Reply }>
type Command = (player: PlayerId, id: string, known: Known) => WireText

const TICK_MS = 50
const alice = Schema.decodeUnknownSync(PlayerId)('alice')
const bob = Schema.decodeUnknownSync(PlayerId)('bob')
const world = Schema.decodeUnknownSync(WorldId)('world-1')
const spawn: Cell = { x: 0, y: 64, z: 0 }
const bobAt: Cell = { x: 0, y: 64, z: -2 }
const busyStand: Cell = { x: 2, y: 64, z: 0 }
const idleStand: Cell = { x: 2, y: 64, z: 1 }
const furnaceAt: Cell = { x: 2, y: 64, z: 2 }
const chestAt: Cell = { x: 1, y: 64, z: 2 }
const slot = { water: 0, spareWater: 1, wart: 2, potion: 3, coal: 4, stone: 5, log: 6, free: 8 } as const

const stack = (item: Parameters<typeof itemStack>[0], count = 1) => Result.getOrThrow(itemStack(item, count))
const water = stack('water_bottle')
const slots: Slots = [
  { item: 'water_bottle', count: 1 }, { item: 'water_bottle', count: 1 }, { item: 'nether_wart', count: 4 },
  { item: 'potion_of_regeneration', count: 1 }, { item: 'coal', count: 8 }, { item: 'stone', count: 16 },
  { item: 'oak_log', count: 4 }, ...Array.from({ length: 29 }, () => null),
]
const baseState: MultiplayerServerState = {
  revision: 10, blocks: [],
  inventories: [alice, bob].map((player) => ({ player, state: { slots, selectedSlot: 0 } })),
  vitals: [], timeWeather: { timeOfDay: 6_000, weather: 'clear' }, weatherClock: { remainingSecs: 100_000, seed: 1 },
  containers: [], furnaces: [], villagerTrades: [],
}

const stands = (brewProgressSecs: number): ReadonlyArray<Stand> => [
  {
    at: busyStand,
    state: Result.getOrThrow(brewingState({
      bottles: [water, water, water], ingredient: stack('nether_wart'), fuelCharges: 19, brewProgressSecs,
    })),
  },
  { at: idleStand, state: Result.getOrThrow(brewingState({})) },
]
const effect = (
  type: 'speed' | 'regeneration', amplifier: number, remainingSecs: number,
): Pick<MultiplayerServerState, 'statusEffects'> => ({
  statusEffects: [{ player: alice, state: { effects: [{ type, amplifier, remainingSecs, pulseClockSecs: 0 }] } }],
})
const furnace = (burning: boolean, cookTicks: number): Pick<MultiplayerServerState, 'furnaces'> => ({
  furnaces: [{
    furnaceId: JSON.stringify(['world-1', furnaceAt.x, furnaceAt.y, furnaceAt.z]), station: 'furnace',
    input: { item: 'raw_iron', count: 3 }, fuel: { item: 'coal', count: 2 }, output: null,
    burnTicksRemaining: burning ? 1_600 : 0, burnTicksTotal: burning ? 1_600 : 0, cookTicks,
  }],
})
const chest: Pick<MultiplayerServerState, 'containers'> = {
  containers: [{
    containerId: `overworld:${String(chestAt.x)},${String(chestAt.y)},${String(chestAt.z)}`, kind: 'chest',
    slots: Array.from({ length: CHEST_CONTAINER_CAPACITY }, () => null),
  }],
}
const mob = (entityType: string, at: Cell, health: number): Entity => ({
  _tag: 'living', entityId: EntityId.make(`${entityType}-1`), entityType, at, health, maxHealth: health,
  mobState: { attackCooldownSecs: 0, motionPhase: 0, provoked: false, persistent: true },
})
const vitals = (health: number, hunger: number): Pick<MultiplayerServerState, 'vitals'> => ({
  vitals: [{ player: alice, state: { health, hunger, experience: 0 } }],
})

const network = (message: NetworkMessage): WireText => Result.getOrThrow(encodeFrame(message, replicatedOwners))
const header = (player: PlayerId, id: string, known: Known) =>
  ({ commandId: CommandId.make(id), player, world, expectedRevision: known.world })
const brew = (at: Cell, action: BrewingAction): Command => (player, id, known) =>
  network({ _tag: 'BrewingCommand', ...header(player, id, known), at, action })
const inventory = (action: PlayerInventoryAction): Command => (player, id, known) =>
  network({ _tag: 'PlayerInventoryCommand', ...header(player, id, known), action })
const selectSlot = inventory({ _tag: 'select-slot', slot: 7 })
const walk: Command = (player, id, known) => network({
  _tag: 'PlayerVitalsCommand', ...header(player, id, known), action: { _tag: 'activity', activity: 'walk', amount: 0.1 },
})
const fuelFurnace: Command = (player, id, known) => network({
  _tag: 'FurnaceCommand', ...header(player, id, known),
  furnaceId: JSON.stringify(['world-1', furnaceAt.x, furnaceAt.y, furnaceAt.z]),
  action: {
    _tag: 'move-item', source: { _tag: 'player-slot', slot: slot.coal },
    destination: { _tag: 'furnace-slot', slot: 'fuel' }, count: 1,
  },
})
const storeInChest: Command = (player, id, known) => network({
  _tag: 'ContainerCommand', ...header(player, id, known),
  containerId: `world-1:${String(chestAt.x)},${String(chestAt.y)},${String(chestAt.z)}`,
  action: {
    _tag: 'move-item', source: { _tag: 'player-slot', slot: slot.stone },
    destination: { _tag: 'container-slot', slot: 0 }, count: 1,
  },
})
const craftPlanks: Command = (player, id, known) => encodeCraftingCommand({
  _tag: 'CraftingCommand', commandId: id, player, world, expectedRevision: known.world,
  grid: { width: 2, height: 2, cells: ['oak_log', null, null, null] },
})
const takeDamage: Command = (player, id, known) => encodePlayerDamageCommand({
  _tag: 'PlayerDamageCommand', commandId: id, player, world, expectedRevision: known.world, amount: 1,
})
const hitDragon: Command = (player, id, known) => encodeEnderDragonCommand({
  _tag: 'DamageEnderDragon', actor: player, requestId: id, expectedRevision: known.dragon,
})

const readFrame = (wire: WireText): Frame => {
  const dragon = decodeEnderDragonWireMessage(wire)
  if (dragon?._tag === 'EnderDragonSnapshot') return { dragon: dragon.revision }
  if (dragon?._tag === 'EnderDragonCommandResult') {
    return { dragon: dragon.revision, reply: { id: dragon.requestId, outcome: dragon.accepted ? 'accepted' : dragon.reason } }
  }
  const result = decodeCraftingWireMessage(wire) ?? decodePlayerDamageWireMessage(wire)
  if (result?._tag === 'CraftingCommandResult' || result?._tag === 'PlayerDamageCommandResult') {
    return { world: result.revision, reply: { id: result.commandId, outcome: result.accepted ? 'accepted' : result.reason } }
  }
  const decoded = decodeFrame(wire, replicatedOwners)
  if (Result.isFailure(decoded)) return {}
  const message = decoded.success
  switch (message._tag) {
    case 'AuthoritativeCommandAccepted':
    case 'BrewingCommandAccepted':
    case 'DrinkPotionCommandAccepted':
      return { world: message.revision, reply: { id: message.commandId, outcome: 'accepted' } }
    case 'AuthoritativeCommandRejected':
    case 'BrewingCommandRejected':
    case 'DrinkPotionCommandRejected':
      return { world: message.revision, reply: { id: message.commandId, outcome: message.reason } }
    case 'ReplicatedWorldDelta':
    case 'ReplicatedWorldSnapshot':
      return {}
    default:
      return 'revision' in message ? { world: Number(message.revision) } : {}
  }
}

type WorldOptions = Readonly<{ state?: Partial<MultiplayerServerState> }>
  & Partial<Pick<MultiplayerServerOptions, 'bounds' | 'difficulty' | 'dimension' | 'spawnAt'>>

const openWorld = ({ state = {}, ...options }: WorldOptions) => {
  const saves: Array<MultiplayerServerState> = []
  const received: Array<Readonly<{ at: number; player: PlayerId; wire: WireText }>> = []
  let now = 0
  const server = Result.getOrThrow(makeMultiplayerServerCore({
    worldId: 'world-1', dimension: 'overworld', seed: 42, spawnAt: spawn,
    allowedBlocks: new Set(['brewing_stand', 'chest', 'furnace']),
    bounds: { minX: -10, maxX: 10, minY: 0, maxY: 100, minZ: -10, maxZ: 10 },
    chunkSource: floorTerrain(63, 'stone', [
      { at: busyStand, block: 'brewing_stand' }, { at: idleStand, block: 'brewing_stand' },
      { at: furnaceAt, block: 'furnace' }, { at: chestAt, block: 'chest' },
    ]),
    parts: makeMultiplayerServerCoreParts(), initialState: { ...baseState, ...state }, now: () => now,
    onStateChanged: (saved) => saves.push(saved), ...options,
  }))
  const join = (player: PlayerId, at: Cell): void => {
    expect(server.connect(player, (wire) => received.push({ at: now, player, wire }))).toBe(true)
    expect(server.receive(player, network({
      _tag: 'PlayerJoin', player, name: Schema.decodeUnknownSync(PlayerName)(player), at,
    })).accepted).toBe(true)
  }
  join(alice, options.spawnAt ?? spawn)
  /** What `player` has read from the frames sent up to `sentBy`. */
  const shownTo = (player: PlayerId, sentBy = Number.POSITIVE_INFINITY): Known => received
    .filter((entry) => entry.player === player && entry.at <= sentBy)
    .reduce<Known>((known, { wire }) => {
      const frame = readFrame(wire)
      return { world: Math.max(known.world, frame.world ?? 0), dragon: Math.max(known.dragon, frame.dragon ?? 0) }
    }, { world: 0, dragon: 0 })
  const revision = (): number => server.snapshot().revision
  const saved = (): MultiplayerServerState => {
    const last = saves.at(-1)
    if (last === undefined) throw new Error('the join persists the state')
    return last
  }
  const deliver = (player: PlayerId, wire: WireText): Reply | undefined => {
    const start = received.length
    server.receive(player, wire)
    return received.slice(start).filter((entry) => entry.player === player)
      .map((entry) => readFrame(entry.wire).reply).find((reply) => reply !== undefined)
  }
  let sent = 0
  const send = (player: PlayerId, command: Command, known: Known): string | undefined => {
    sent += 1
    const id = `command-${String(sent)}`
    const reply = deliver(player, command(player, id, known))
    expect(reply?.id).toBe(id)
    return reply?.outcome
  }
  const tick = (): void => {
    now += TICK_MS
    Result.getOrThrow(server.tick(TICK_MS))
  }
  return { join, shownTo, revision, saved, saveCount: () => saves.length, deliver, send, tick, time: () => now }
}
type World = ReturnType<typeof openWorld>

const itemsHeld = (state: MultiplayerServerState, player: PlayerId, item: string): number =>
  (state.inventories.find((entry) => entry.player === player)?.state.slots ?? [])
    .reduce((total, held) => total + (held?.item === item ? held.count : 0), 0)
const standAt = (state: MultiplayerServerState, at: Cell): Stand['state'] => {
  const found = (state.brewingStands ?? []).find((stand) => stand.at.x === at.x && stand.at.y === at.y && stand.at.z === at.z)
  if (found === undefined) throw new Error('the fixture stand is missing')
  return found.state
}

const endWorld = (phaseTimerSecs: number): WorldOptions => ({
  dimension: 'end', spawnAt: { x: 20, y: 76, z: 0 },
  bounds: { minX: -10, maxX: 30, minY: 0, maxY: 100, minZ: -10, maxZ: 10 },
  state: { enderDragon: { ...initialEnderDragonEncounter(), phaseTimerSecs } },
})

const WARM_UP_MS = 500
const offsets = Array.from({ length: 10 }, (_, index) => index * 5 + 2.5)

/**
 * One command, sent once by Alice from what she has read. Each frame takes half the round trip, and a client that
 * handles frames every `frameMs` has read only the ones that arrived by the last such moment. `behind` counts the
 * revisions it missed.
 */
const sendOnce = (
  options: WorldOptions, command: Command, rttMs: number, frameMs: number, offset: number, eachTick: (opened: World) => void,
) => {
  const opened = openWorld(options)
  const oneWay = rttMs / 2
  const sendAt = WARM_UP_MS + offset
  const readBy = frameMs === 0 ? sendAt : Math.floor(sendAt / frameMs) * frameMs
  while (opened.time() + TICK_MS <= sendAt + oneWay) {
    opened.tick()
    eachTick(opened)
  }
  const known = opened.shownTo(alice, readBy - oneWay)
  const behind = opened.revision() - known.world + (opened.shownTo(alice).dragon - known.dragon)
  return { outcome: opened.send(alice, command, known), behind }
}

type LatencyRow = Readonly<{
  situation: string
  options: WorldOptions
  commands: Readonly<Record<string, Command>>
  rtts: ReadonlyArray<number>
  eachTick?: (opened: World) => void
}>
const everyRtt = [0, 20, 40, 60, 100, 200]
const longRtts = [60, 200]
const drink: Command = (player, id, known) => network({ _tag: 'DrinkPotionCommand', ...header(player, id, known), slot: slot.potion })
const insertWart = brew(idleStand, { _tag: 'insert-ingredient', slot: slot.wart })

const latencyRows: ReadonlyArray<LatencyRow> = [
  {
    situation: 'another stand is brewing', options: { state: { brewingStands: stands(1) } }, rtts: everyRtt,
    commands: { 'open a stand': brew(idleStand, { _tag: 'open' }), 'insert an ingredient': insertWart, 'select a slot': selectSlot },
  },
  {
    situation: 'a speed effect is running', rtts: everyRtt,
    options: { state: { brewingStands: stands(0).slice(1), ...effect('speed', 0, 180) } },
    commands: { drink, 'select a slot': selectSlot },
  },
  {
    situation: 'a regeneration effect is healing', rtts: longRtts,
    options: { state: { brewingStands: stands(0).slice(1), ...effect('regeneration', 3, 180), ...vitals(5, 10) } },
    commands: { drink, 'select a slot': selectSlot },
  },
  {
    situation: 'a furnace is burning', options: { state: { ...furnace(true, 10), ...chest } }, rtts: longRtts,
    commands: { 'add furnace fuel': fuelFurnace, 'store an item in a chest': storeInChest },
  },
  ...[
    mob('cow', { x: 5, y: 64, z: 5 }, 10), mob('enderman', { x: -6, y: 64, z: 6 }, 40), mob('creeper', { x: -8, y: 64, z: 0 }, 20),
  ].map((entity): LatencyRow => ({
    situation: `${String(entity.entityId)} is moving`, options: { state: { entities: [entity] } }, rtts: longRtts,
    commands: { 'select a slot': selectSlot, craft: craftPlanks },
  })),
  {
    situation: 'a primed TNT is burning', rtts: longRtts, commands: { 'select a slot': selectSlot },
    options: { state: { entities: [{ _tag: 'primed-tnt', entityId: EntityId.make('tnt-1'), at: { x: 9, y: 64, z: 9 }, burnedSecs: 0, owner: null }] } },
  },
  {
    situation: 'an eye of ender is about to drop', rtts: longRtts, commands: { 'select a slot': selectSlot },
    options: { state: { eyeOfEnderRecoveries: [{ entityId: EntityId.make('eye-1'), at: { x: 5, y: 64, z: 5 }, remainingSecs: 2.5 }] } },
  },
  {
    situation: 'a full player is healing', options: { state: vitals(5, 20) }, rtts: longRtts,
    commands: { 'select a slot': selectSlot, 'take damage': takeDamage },
  },
  {
    situation: 'another player keeps walking', rtts: longRtts,
    options: { state: { brewingStands: stands(0).slice(1) } },
    commands: { 'insert an ingredient': insertWart, 'select a slot': selectSlot },
    eachTick: (opened) => {
      if (opened.time() === TICK_MS) opened.join(bob, bobAt)
      expect(opened.send(bob, walk, { world: opened.revision(), dragon: 0 })).toBe('accepted')
    },
  },
  { situation: 'the ender dragon is flying', options: endWorld(0), rtts: longRtts, commands: { 'hit the dragon': hitDragon } },
]

describe('commands sent from a slightly old revision', () => {
  for (const { situation, options, commands, rtts, eachTick = () => undefined } of latencyRows) {
    for (const [name, command] of Object.entries(commands)) {
      it.each(rtts.flatMap((rttMs) => [0, TICK_MS].map((frameMs) => ({ rttMs, frameMs }))))(
        `accepts the first attempt while ${situation}: ${name}, round trip $rttMs ms, client frame $frameMs ms`,
        ({ rttMs, frameMs }) => {
          const attempts = offsets.map((offset) => sendOnce(options, command, rttMs, frameMs, offset, eachTick))
          expect(attempts.map(({ outcome }) => outcome)).toEqual(offsets.map(() => 'accepted'))
          if (rttMs === 200) expect(Math.min(...attempts.map(({ behind }) => behind))).toBeGreaterThan(0)
        },
      )
    }
  }
})

const TICK_LIMIT = 200
/** Ticks until `happened`, and returns what was known just before the tick that did it. */
const tickUntil = (opened: World, happened: (state: MultiplayerServerState) => boolean): Known => {
  for (let count = 0; count < TICK_LIMIT; count += 1) {
    const known = { world: opened.revision(), dragon: opened.shownTo(alice).dragon }
    opened.tick()
    if (happened(opened.saved())) return known
  }
  throw new Error('the awaited change never happened')
}
const expectStale = (opened: World, player: PlayerId, command: Command, known: Known): void => {
  const saves = opened.saveCount()
  const revision = opened.revision()
  expect(opened.send(player, command, known)).toBe('stale-revision')
  expect(opened.saveCount()).toBe(saves)
  expect(opened.revision()).toBe(revision)
}

const aliceHealth = (state: MultiplayerServerState): number | undefined =>
  state.vitals.find(({ player }) => player === alice)?.state.health

describe('commands sent before a change they did not see', () => {
  it.each<Readonly<{ change: string; options: WorldOptions; happened: (state: MultiplayerServerState) => boolean }>>([
    {
      change: 'a brew finishes and spends its fuel charge', options: { state: { brewingStands: stands(19.9) } },
      happened: (state) => standAt(state, busyStand).bottles[0]?.item === 'awkward_potion' && standAt(state, busyStand).fuelCharges === 18,
    },
    {
      change: 'a furnace burns a piece of fuel', options: { state: furnace(false, 0) },
      happened: (state) => state.furnaces[0]?.fuel?.count === 1,
    },
    {
      change: 'a furnace spends an ingredient on a product', options: { state: furnace(true, 197) },
      happened: (state) => state.furnaces[0]?.input?.count === 2 && state.furnaces[0]?.output?.count === 1,
    },
    {
      change: 'an effect ends', options: { state: effect('speed', 0, 0.12) },
      happened: (state) => (state.statusEffects ?? []).every((entry) => entry.state.effects.length === 0),
    },
    {
      change: 'a mob hits a player', options: { state: { entities: [mob('zombie', { x: 1, y: 64, z: 0 }, 20)], ...vitals(20, 10) } },
      happened: (state) => (aliceHealth(state) ?? 20) < 20,
    },
    {
      change: 'a player starves', options: { state: vitals(1, 0), difficulty: 'hard' },
      happened: (state) => aliceHealth(state) === 0,
    },
    {
      change: 'a dropped item expires', happened: (state) => state.entities?.length === 0,
      options: { state: { entities: [{ _tag: 'item-drop', entityId: EntityId.make('drop-1'), at: { x: 9, y: 64, z: 9 }, stack: { item: 'dirt', count: 1 }, ageTicks: 5_997 }] } },
    },
    {
      change: 'a primed TNT explodes', happened: (state) => state.entities?.every((entity) => entity._tag !== 'primed-tnt') === true,
      options: { state: { entities: [{ _tag: 'primed-tnt', entityId: EntityId.make('tnt-1'), at: { x: 9, y: 64, z: 9 }, burnedSecs: 3.9, owner: null }] } },
    },
  ])('rejects a command from before $change, then accepts it from the new revision', ({ options, happened }) => {
    const opened = openWorld(options)
    opened.join(bob, bobAt)
    const known = tickUntil(opened, happened)
    expectStale(opened, bob, selectSlot, known)
    expect(opened.send(bob, selectSlot, { world: opened.revision(), dragon: 0 })).toBe('accepted')
  })

  it("rejects a command from before another player's command, then accepts it from the new revision", () => {
    const opened = openWorld({})
    opened.join(bob, bobAt)
    const known = opened.shownTo(alice)
    expect(opened.send(bob, selectSlot, known)).toBe('accepted')
    expectStale(opened, alice, selectSlot, known)
    expect(opened.send(alice, selectSlot, opened.shownTo(alice))).toBe('accepted')
  })

  it('rejects a dragon hit from before a phase change', () => {
    const opened = openWorld(endWorld(9.9))
    const known = tickUntil(opened, (state) => state.enderDragon?.phase !== 'circling')
    expectStale(opened, alice, hitDragon, known)
  })

  it('applies one of two dragon hits sent from the same revision', () => {
    const opened = openWorld(endWorld(0))
    opened.join(bob, { x: 20, y: 76, z: 2 })
    const known = opened.shownTo(alice)
    expect(opened.send(alice, hitDragon, known)).toBe('accepted')
    const health = opened.saved().enderDragon?.health
    expect(health).toBeLessThan(initialEnderDragonEncounter().health)
    expectStale(opened, bob, hitDragon, known)
    expect(opened.saved().enderDragon?.health).toBe(health)
  })
})

describe('the accepted revision range', () => {
  const brewingSinceLastChange = () => {
    const opened = openWorld({ state: { brewingStands: stands(1) } })
    expect(opened.send(alice, selectSlot, opened.shownTo(alice))).toBe('accepted')
    const floor = opened.revision()
    for (let count = 0; count < 5; count += 1) opened.tick()
    return { opened, floor, current: opened.revision() }
  }

  it('advances the wire revision on every brewing tick', () => {
    const { opened, floor, current } = brewingSinceLastChange()
    expect(current).toBe(floor + 5)
    expect(opened.shownTo(alice).world).toBe(current)
  })

  it.each<Readonly<{ sent: string; pick: (floor: number, current: number) => number; outcome: string }>>([
    { sent: 'the last change', pick: (floor) => floor, outcome: 'accepted' },
    { sent: 'one before the last change', pick: (floor) => floor - 1, outcome: 'stale-revision' },
    { sent: 'the current revision', pick: (_, current) => current, outcome: 'accepted' },
    { sent: 'one after the current revision', pick: (_, current) => current + 1, outcome: 'stale-revision' },
  ])('answers $outcome to $sent', ({ pick, outcome }) => {
    const { opened, floor, current } = brewingSinceLastChange()
    expect(opened.send(alice, selectSlot, { world: pick(floor, current), dragon: 0 })).toBe(outcome)
  })

  it.each([{ below: 0, outcome: 'accepted' }, { below: 1, outcome: 'stale-revision' }])(
    'answers $outcome after a restart to the joined revision minus $below', ({ below, outcome }) => {
      const { opened } = brewingSinceLastChange()
      const saved = opened.saved()
      expect(Object.keys(saved).filter((key) => key.toLowerCase().includes('floor'))).toEqual([])
      const restarted = openWorld({ state: saved })
      const joined = restarted.shownTo(alice)
      expect(joined.world).toBe(saved.revision)
      expect(restarted.send(alice, selectSlot, { ...joined, world: joined.world - below })).toBe(outcome)
    },
  )
})

const bottleItems = new Set(['water_bottle', 'awkward_potion', 'potion_of_regeneration', 'glass_bottle'])
const heldStacks = (state: MultiplayerServerState) => [
  ...state.inventories.flatMap((entry) => entry.state.slots),
  ...(state.brewingStands ?? []).flatMap((stand) => [...stand.state.bottles, stand.state.ingredient]),
].filter((held) => held !== null && held !== undefined)
const countHeld = (state: MultiplayerServerState, counts: (item: string) => boolean): number =>
  heldStacks(state).reduce((total, held) => total + (counts(held.item) ? held.count : 0), 0)
const fuelCharges = (state: MultiplayerServerState): number =>
  (state.brewingStands ?? []).reduce((total, stand) => total + stand.state.fuelCharges, 0)

describe('items under delayed and repeated commands', () => {
  it('applies a repeated insert once and repeats its result', () => {
    const opened = openWorld({ state: { brewingStands: stands(1) } })
    const wire = insertWart(alice, 'insert-once', opened.shownTo(alice))
    const first = opened.deliver(alice, wire)
    expect(first).toEqual({ id: 'insert-once', outcome: 'accepted' })
    opened.tick()
    const before = opened.saved()
    expect(opened.deliver(alice, wire)).toEqual(first)
    expect(itemsHeld(before, alice, 'nether_wart')).toBe(3)
    expect(opened.saved()).toEqual(before)
  })

  it('rejects a repeated insert after its result left the 1,024-entry record', () => {
    const opened = openWorld({ state: { brewingStands: stands(1) } })
    const wire = insertWart(alice, 'insert-once', opened.shownTo(alice))
    expect(opened.deliver(alice, wire)?.outcome).toBe('accepted')
    const known = opened.shownTo(alice)
    const open = brew(idleStand, { _tag: 'open' })
    for (let count = 0; count < 1_024; count += 1) expect(opened.send(alice, open, known)).toBe('accepted')
    expect(opened.deliver(alice, wire)).toEqual({ id: 'insert-once', outcome: 'stale-revision' })
    expect(itemsHeld(opened.saved(), alice, 'nether_wart')).toBe(3)
    expect(standAt(opened.saved(), idleStand).ingredient?.count).toBe(1)
  })

  it('gives a bottle to one of two players who collect it from the same revision', () => {
    const opened = openWorld({ state: { brewingStands: stands(1) } })
    opened.join(bob, bobAt)
    opened.tick()
    const known = opened.shownTo(alice)
    opened.tick()
    const collect = brew(busyStand, { _tag: 'collect', bottleIndex: 0 })
    expect(opened.send(alice, collect, known)).toBe('accepted')
    expectStale(opened, bob, collect, known)
    expect(itemsHeld(opened.saved(), alice, 'water_bottle')).toBe(3)
    expect(itemsHeld(opened.saved(), bob, 'water_bottle')).toBe(2)
  })

  it('rejects a command as stale exactly when a change followed what its player read, and keeps every item', () => {
    const changing: ReadonlyArray<Command> = [
      selectSlot, inventory({ _tag: 'select-slot', slot: 0 }), ...[busyStand, idleStand].flatMap((at) => [
        brew(at, { _tag: 'insert-ingredient', slot: slot.wart }),
        brew(at, { _tag: 'insert-bottle', slot: slot.water, bottleIndex: 0 }),
        brew(at, { _tag: 'insert-bottle', slot: slot.spareWater, bottleIndex: 1 }),
        ...[0, 1, 2].map((bottleIndex) => brew(at, { _tag: 'collect', bottleIndex })),
      ]),
    ]
    const harmless: ReadonlyArray<Command> = [walk, brew(busyStand, { _tag: 'open' }), brew(idleStand, { _tag: 'open' })]
    const player = fc.constantFrom(alice, bob)
    const steps = fc.array(fc.oneof(
      { weight: 3, arbitrary: fc.constant({ _tag: 'tick' as const }) },
      { weight: 2, arbitrary: fc.record({ _tag: fc.constant('read' as const), player }) },
      { weight: 2, arbitrary: fc.record({ _tag: fc.constant('send' as const), player, command: fc.constantFrom(...changing) }) },
      { weight: 1, arbitrary: fc.record({ _tag: fc.constant('send' as const), player, command: fc.constantFrom(...harmless) }) },
    ), { maxLength: 40, size: 'max' })
    const contents = (state: MultiplayerServerState): string => JSON.stringify([
      state.inventories, (state.brewingStands ?? []).map((stand) => ({ ...stand.state, brewProgressSecs: 0 })),
    ])

    fc.assert(fc.property(steps, (taken) => {
      const opened = openWorld({ state: { brewingStands: stands(19.5) } })
      opened.join(bob, bobAt)
      const start = opened.saved()
      const read = new Map([alice, bob].map((reader) => [reader, opened.revision()]))
      let changedAt = opened.revision()
      let held = contents(start)
      for (const step of taken) {
        if (step._tag === 'read') {
          read.set(step.player, opened.revision())
          continue
        }
        if (step._tag === 'tick') opened.tick()
        else {
          const known = read.get(step.player) ?? 0
          const saves = opened.saveCount()
          const outcome = opened.send(step.player, step.command, { world: known, dragon: 0 })
          expect(outcome === 'stale-revision').toBe(known < changedAt)
          if (outcome === 'accepted' && changing.includes(step.command)) changedAt = opened.revision()
          if (outcome !== 'accepted') expect(opened.saveCount()).toBe(saves)
        }
        const next = contents(opened.saved())
        if (next !== held) changedAt = opened.revision()
        held = next
      }
      const end = opened.saved()
      expect(countHeld(end, (item) => bottleItems.has(item))).toBe(countHeld(start, (item) => bottleItems.has(item)))
      expect(countHeld(end, (item) => item === 'nether_wart') - fuelCharges(end))
        .toBe(countHeld(start, (item) => item === 'nether_wart') - fuelCharges(start))
    }), { numRuns: 30 })
  })
})
