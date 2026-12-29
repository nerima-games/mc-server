import { CommandId, PlayerId, PlayerName, WorldId, encodeFrame, type NetworkMessage, type WireText } from '@nerima-games/mx-multiplayer'
import { Result, Schema } from 'effect'
import { describe, expect, it } from 'vitest'

import { makeMultiplayerServerCore } from '../../apps/multiplayer-server/core'
import { makeMultiplayerServerCoreParts } from '../../apps/multiplayer-server/entrypoints/core-parts'
import { encodeAnvilCommand } from '../../apps/multiplayer-shared/anvil-network'
import { encodeCraftingCommand } from '../../apps/multiplayer-shared/crafting-network'
import { encodeEnchantingCommand } from '../../apps/multiplayer-shared/enchanting-network'
import { encodeEnderDragonCommand } from '../../apps/multiplayer-shared/ender-dragon-network'
import { encodePlayerDamageCommand } from '../../apps/multiplayer-shared/player-damage-network'
import { replicatedOwners } from './codec'
import { airTerrain } from './terrain'

const alice = Schema.decodeUnknownSync(PlayerId)('alice')
const bob = Schema.decodeUnknownSync(PlayerId)('bob')
const world = Schema.decodeUnknownSync(WorldId)('world-1')
const at = { x: 0, y: 64, z: 0 }
const encode = (message: NetworkMessage): WireText => Result.getOrThrow(encodeFrame(message, replicatedOwners))
type Kind = 'command' | 'damage' | 'crafting' | 'brewing' | 'anvil' | 'enchanting' | 'wither' | 'dragon'

const command = (kind: Kind, player: PlayerId, id: string, alternate: boolean): WireText => {
  const expectedRevision = alternate ? 999_998 : 999_999
  const header = { commandId: id, player, world, expectedRevision }
  switch (kind) {
    case 'command': return encode({ _tag: 'PlayerInventoryCommand', ...header, commandId: CommandId.make(id), action: { _tag: 'select-slot', slot: 1 } })
    case 'damage': return encodePlayerDamageCommand({ _tag: 'PlayerDamageCommand', ...header, amount: 1 })
    case 'crafting': return encodeCraftingCommand({ _tag: 'CraftingCommand', ...header, grid: { width: 2, height: 2, cells: [null, null, null, null] } })
    case 'brewing': return encode({ _tag: 'DrinkPotionCommand', ...header, commandId: CommandId.make(id), slot: 0 })
    case 'anvil': return encodeAnvilCommand({ _tag: 'AnvilCommand', ...header, slot: 0, name: 'name' })
    case 'enchanting': return encodeEnchantingCommand({ _tag: 'EnchantingCommand', ...header, slot: 0, offer: 0, at: { x: 0, y: 64, z: 1 }, bookshelfCount: 0 })
    case 'wither': return JSON.stringify({ _tag: 'WitherCommand', command: { _tag: 'DamageWither', actor: player, requestId: id, expectedRevision: alternate ? 0 : expectedRevision, id: 'missing', amount: 1, kind: 'melee' } }) as WireText
    case 'dragon': return encodeEnderDragonCommand({ _tag: 'DamageEnderDragon', actor: player, requestId: id, expectedRevision: alternate ? 0 : expectedRevision })
  }
}

describe('per-player result limits', () => {
  it.each<Kind>(['command', 'damage', 'crafting', 'brewing', 'anvil', 'enchanting', 'wither', 'dragon'])(
    'evicts only the oldest result for the sending player: %s', (kind) => {
      const sent: Array<WireText> = []
      const server = Result.getOrThrow(makeMultiplayerServerCore({
        worldId: world, seed: 42, dimension: kind === 'dragon' ? 'end' : 'overworld', spawnAt: at,
        allowedBlocks: new Set(['stone']), chunkSource: airTerrain, parts: makeMultiplayerServerCoreParts(),
      }))
      for (const player of [alice, bob]) {
        expect(server.connect(player, (wire) => sent.push(wire))).toBe(true)
        expect(server.receive(player, encode({ _tag: 'PlayerJoin', player, name: Schema.decodeUnknownSync(PlayerName)(player), at })).accepted).toBe(true)
      }
      const send = (player: PlayerId, id: string, alternate = false): ReadonlyArray<WireText> => {
        sent.length = 0
        server.receive(player, command(kind, player, id, alternate))
        return sent.slice()
      }
      expect(send(bob, 'bob-old')).toHaveLength(1)
      for (let index = 0; index < 1_025; index += 1) {
        expect(send(alice, `alice-${String(index)}`)).toHaveLength(1)
      }
      const retained = (player: PlayerId, id: string): void => {
        const replies = send(player, id, true)
        if (kind === 'wither' || kind === 'dragon') {
          expect(replies.map((wire) => JSON.parse(wire))).toEqual([expect.objectContaining({ reason: 'stale-revision' })])
        } else if (kind === 'command') {
          expect(replies.map((wire) => JSON.parse(wire))).toEqual([expect.objectContaining({ message: expect.objectContaining({ reason: 'invalid-command' }) })])
        } else {
          expect(replies).toHaveLength(0)
        }
      }
      retained(bob, 'bob-old')
      retained(alice, 'alice-1')
      const evicted = send(alice, 'alice-0', true)
      const reason = kind === 'wither' || kind === 'dragon' ? 'invalid-command' : 'stale-revision'
      const result = expect.objectContaining({ reason })
      expect(evicted.map((wire) => JSON.parse(wire))).toEqual([
        kind === 'command' || kind === 'brewing' ? expect.objectContaining({ message: result }) : result,
      ])
    },
  )
})
