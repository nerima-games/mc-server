import { EnchantmentLevel, type ItemType } from '@nerima-games/mc-kernel'
import { CommandId, decodeFrame, encodeFrame, EntityId, PlayerId, PlayerName, WorldId, type NetworkMessage, type WireText } from '@nerima-games/mx-multiplayer'
import type { EnchantedItem } from '@nerima-games/mx-gameplay'
import { Result } from 'effect'
import { describe, expect, it } from 'vitest'

import { makeMultiplayerServerCore, type MultiplayerServerState } from '../../apps/multiplayer-server/core'
import { mobMeleeDamage } from '../../apps/multiplayer-server/mob-melee'
import { makeMultiplayerServerCoreParts } from '../../apps/multiplayer-server/entrypoints/core-parts'
import { decodeEnchantingWireMessage } from '../../apps/multiplayer-shared/enchanting-network'
import { replicatedOwners } from './codec'
import { floorTerrain } from './terrain'

const alice = PlayerId.make('alice')
const bob = PlayerId.make('bob')
const world = WorldId.make('world-1')
const target = EntityId.make('target')
const TICK_MS = 50
const MOB_HEALTH = 100

type Held = Readonly<{ item: ItemType; durability?: Readonly<{ current: number; max: number }>; enchantments?: EnchantedItem['enchantments'] }>

const fixture = (options: Readonly<{ held?: Held; selectedSlot?: number; kind?: string; restored?: MultiplayerServerState }> = {}) => {
  const { held, selectedSlot = 1, kind = 'cow' } = options
  const initialState: MultiplayerServerState = options.restored ?? {
    revision: 0, blocks: [], timeWeather: { timeOfDay: 6_000, weather: 'clear' }, containers: [], furnaces: [], villagerTrades: [], vitals: [],
    inventories: [{
      player: alice,
      state: {
        slots: [
          { item: 'stone', count: 5 },
          held === undefined ? null : { item: held.item, count: 1, ...(held.durability === undefined ? {} : { durability: held.durability }) },
          null,
        ],
        selectedSlot,
      },
    }],
    ...(held?.enchantments === undefined ? {} : {
      enchantments: [{
        player: alice, seed: 1,
        items: [{ slot: 1, item: { item: held.item, durability: held.durability ?? null, enchantments: held.enchantments } }],
      }],
    }),
    entities: [{ _tag: 'living', entityId: target, entityType: kind, at: { x: 1, y: 64, z: 0 }, health: MOB_HEALTH, maxHealth: MOB_HEALTH }],
  }
  const saves: Array<MultiplayerServerState> = [initialState]
  const server = Result.getOrThrow(makeMultiplayerServerCore({
    worldId: world, dimension: 'overworld', seed: 42, allowedBlocks: new Set(['stone']),
    bounds: { minX: -10, maxX: 10, minY: 0, maxY: 100, minZ: -10, maxZ: 10 },
    spawnAt: { x: 0, y: 64, z: 0 }, chunkSource: floorTerrain(63, 'stone'),
    parts: makeMultiplayerServerCoreParts(), initialState, onStateChanged: (saved) => saves.push(saved),
  }))
  const frames: Array<WireText> = []
  const attackerFrames: Array<WireText> = []
  let commands = 0
  const send = (player: PlayerId, message: (common: Readonly<{ commandId: CommandId; player: PlayerId; world: WorldId; expectedRevision: number }>) => NetworkMessage) => {
    commands += 1
    return server.receive(String(player), Result.getOrThrow(encodeFrame(message({
      commandId: CommandId.make(`command-${String(commands)}`), player, world, expectedRevision: server.snapshot().revision,
    }), replicatedOwners)))
  }
  const join = (player: PlayerId): void => {
    server.connect(String(player), (frame) => { (player === bob ? frames : attackerFrames).push(frame) })
    expect(send(player, () => ({ _tag: 'PlayerJoin', player, name: PlayerName.make(String(player)), at: { x: 0, y: 64, z: 0 } })).accepted).toBe(true)
  }
  join(alice)
  join(bob)
  return {
    rejoin: (player: PlayerId): void => {
      server.disconnect(String(player))
      join(player)
    },
    attack: (heldSlot = 1) => send(alice, (common) => ({ ...common, _tag: 'EntityAttackCommand', entityId: target, heldSlot })),
    throwItem: (source: number, count: number) => {
      expect(send(alice, (common) => ({ ...common, _tag: 'PlayerInventoryCommand', action: { _tag: 'drop-item', source, destination: 'world', count } })).accepted).toBe(true)
      const thrown = saves.at(-1)?.entities?.find((entity) => entity._tag === 'item-drop')
      if (thrown === undefined) throw new Error('nothing was thrown')
      return thrown.entityId
    },
    pickUp: (player: PlayerId, entityId: EntityId) => send(player, (common) => ({ ...common, _tag: 'EntityPickupCommand', entityId })),
    wait: (ticks: number): void => {
      for (let tick = 0; tick < ticks; tick += 1) expect(Result.isSuccess(server.tick(TICK_MS))).toBe(true)
    },
    damage: (): number => {
      const mob = saves.at(-1)?.entities?.find(({ entityId }) => entityId === target)
      return mob?._tag === 'living' ? MOB_HEALTH - mob.health : MOB_HEALTH
    },
    saved: () => saves.at(-1),
    inventory: (player: PlayerId) => saves.at(-1)?.inventories.find((entry) => entry.player === player)?.state,
    slots: (player: PlayerId) => saves.at(-1)?.inventories.find((entry) => entry.player === player)?.state.slots,
    network: () => frames.flatMap((frame) => {
      const decoded = decodeFrame(frame, replicatedOwners)
      return Result.isSuccess(decoded) ? [decoded.success] : []
    }),
    enchantments: () => saves.at(-1)?.enchantments?.find((entry) => entry.player === alice)?.items,
    enchantmentDeltas: () => attackerFrames.map(decodeEnchantingWireMessage).filter((message) => message?._tag === 'PlayerEnchantmentsDelta'),
  }
}

const diamondSword = { item: 'diamond_sword', durability: { current: 1_000, max: 1_561 } } as const satisfies Held

describe('melee damage to a mob', () => {
  it.each([
    [undefined, 1],
    [{ item: 'apple' }, 1],
    [{ item: 'wooden_sword' }, 4],
    [diamondSword, 7],
    [{ item: 'iron_axe' }, 9],
    [{ item: 'stone_shovel' }, 3.5],
  ] as const satisfies ReadonlyArray<readonly [Held | undefined, number]>)('takes the damage of the held item: %o deals %d', (held, damage) => {
    const f = fixture(held === undefined ? {} : { held })

    expect(f.attack().accepted).toBe(true)

    expect(f.damage()).toBe(damage)
  })

  it('strikes with the item in the named slot while the change of selection is still on its way', () => {
    const f = fixture({ held: diamondSword, selectedSlot: 0 })

    expect(f.attack(1).accepted).toBe(true)

    expect(f.damage()).toBe(7)
    expect(f.inventory(alice)).toMatchObject({
      selectedSlot: 0,
      slots: [{ item: 'stone', count: 5 }, { item: 'diamond_sword', durability: { current: 999 } }, null],
    })
  })

  it('strikes with bare hands when the server holds nothing in the named slot', () => {
    const f = fixture({ held: diamondSword })

    expect(f.attack(2).accepted).toBe(true)

    expect(f.damage()).toBe(1)
    expect(f.slots(alice)?.[1]?.durability?.current).toBe(1_000)
  })

  it.each([
    ['sharpness', 'cow', 10],
    ['smite', 'zombie', 19.5],
    ['smite', 'cow', 7],
    ['bane_of_arthropods', 'spider', 19.5],
    ['bane_of_arthropods', 'zombie', 7],
  ] as const)('adds %s V against a %s: %d', (id, kind, damage) => {
    const f = fixture({ held: { ...diamondSword, enchantments: [{ id, level: EnchantmentLevel(5) }] }, kind })

    expect(f.attack().accepted).toBe(true)

    expect(f.damage()).toBe(damage)
  })

  it.each([[6, 13], [-4, 3], [-8, 0]])('adds a status effect bonus of %d, never below nothing', (damageBonus, damage) => {
    expect(mobMeleeDamage({ held: 'diamond_sword', enchantments: [], mobKind: 'cow', ticksSinceLastAttack: 25, damageBonus })).toBe(damage)
  })

  it('weakens a blow struck before the weapon has recharged', () => {
    const f = fixture({ held: diamondSword })
    expect(f.attack().accepted).toBe(true)
    f.wait(10)

    expect(f.attack().accepted).toBe(true)

    // 10.5 of the 12.5 ticks a sword recharges in: 0.2 + 0.8 * 0.84 ** 2 of the full 7.
    expect(f.damage()).toBeCloseTo(7 + 7 * (0.2 + 0.8 * 0.84 ** 2))
  })

  it('does not recharge the weapon when the player reconnects', () => {
    const f = fixture({ held: diamondSword })
    expect(f.attack().accepted).toBe(true)
    f.wait(10)
    f.rejoin(alice)

    expect(f.attack().accepted).toBe(true)

    expect(f.damage()).toBeCloseTo(7 + 7 * (0.2 + 0.8 * 0.84 ** 2))
  })

  it('refuses a blow while the mob is still hurt from the last one, and wears nothing', () => {
    const f = fixture({ held: diamondSword })
    expect(f.attack().accepted).toBe(true)
    f.wait(9)

    expect(f.attack()).toEqual({ accepted: false, reason: 'invalid-command' })

    expect(f.damage()).toBe(7)
    expect(f.slots(alice)?.[1]?.durability?.current).toBe(999)
  })
})

describe('melee wear from a blow to a mob', () => {
  it('wears the weapon by one and tells the players', () => {
    const f = fixture({ held: { ...diamondSword, enchantments: [{ id: 'sharpness', level: EnchantmentLevel(1) }] } })

    expect(f.attack().accepted).toBe(true)

    expect(f.slots(alice)?.[1]).toEqual({ item: 'diamond_sword', count: 1, durability: { current: 999, max: 1_561 } })
    expect(f.enchantments()).toEqual([expect.objectContaining({
      slot: 1, item: expect.objectContaining({ durability: { current: 999, max: 1_561 } }),
    })])
    expect(f.enchantmentDeltas()).toContainEqual(expect.objectContaining({
      player: 'alice', items: [expect.objectContaining({ item: expect.objectContaining({ durability: { current: 999, max: 1_561 } }) })],
    }))
    expect(f.network()).toContainEqual(expect.objectContaining({
      _tag: 'PlayerInventoryDelta', player: alice,
      state: expect.objectContaining({ slots: expect.arrayContaining([{ item: 'diamond_sword', count: 1, durability: { current: 999, max: 1_561 } }]) }),
    }))
  })

  it('breaks a weapon on its last use after it counted for the blow', () => {
    const f = fixture({ held: { item: 'diamond_sword', durability: { current: 1, max: 1_561 } } })

    expect(f.attack().accepted).toBe(true)

    expect(f.damage()).toBe(7)
    expect(f.slots(alice)?.[1]).toBeNull()
  })

  it('does not wear a held item that is no melee tool', () => {
    const f = fixture({ held: { item: 'bow', durability: { current: 100, max: 384 } } })

    expect(f.attack().accepted).toBe(true)

    expect(f.slots(alice)?.[1]?.durability?.current).toBe(100)
  })
})

describe('picking up a thrown item', () => {
  it.each([alice, bob])('keeps it from %s until it is 40 ticks old', (player) => {
    const f = fixture()
    const thrown = f.throwItem(0, 2)

    expect(f.pickUp(player, thrown)).toEqual({ accepted: false, reason: 'invalid-command' })
    f.wait(39)
    expect(f.pickUp(player, thrown)).toEqual({ accepted: false, reason: 'invalid-command' })
    f.wait(1)
    expect(f.pickUp(player, thrown).accepted).toBe(true)

    expect(f.slots(player)?.some((stack) => stack?.item === 'stone' && stack.count === (player === alice ? 5 : 2))).toBe(true)
  })

  it('still keeps it from everyone after the server restarts', () => {
    const before = fixture()
    const thrown = before.throwItem(0, 2)
    before.wait(10)
    const saved = before.saved()
    if (saved === undefined) throw new Error('nothing was saved')
    const f = fixture({ restored: saved })

    f.wait(29)
    expect(f.pickUp(bob, thrown)).toEqual({ accepted: false, reason: 'invalid-command' })
    f.wait(1)
    expect(f.pickUp(bob, thrown).accepted).toBe(true)
    expect(f.saved()?.thrownItems).toBeUndefined()
  })
})
