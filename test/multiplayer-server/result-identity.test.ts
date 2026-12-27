import { CommandId, PlayerId, PlayerName, WorldId, encodeFrame, type NetworkMessage, type WireText } from '@nerima-games/mx-multiplayer'
import { Result, Schema } from 'effect'
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { makeMultiplayerServerCore } from '../../apps/multiplayer-server/core'
import { makeMultiplayerServerCoreParts } from '../../apps/multiplayer-server/entrypoints/core-parts'
import { replicatedOwners } from './codec'
import { airTerrain } from './terrain'

const alice = Schema.decodeUnknownSync(PlayerId)('alice')
const bob = Schema.decodeUnknownSync(PlayerId)('bob')
const world = Schema.decodeUnknownSync(WorldId)('world-1')
const at = { x: 0, y: 64, z: 0 }
const encode = (message: NetworkMessage): WireText => Result.getOrThrow(encodeFrame(message, replicatedOwners))

const fixture = () => {
  const server = Result.getOrThrow(makeMultiplayerServerCore({
    worldId: world, seed: 42, dimension: 'overworld', spawnAt: at, allowedBlocks: new Set(['stone']),
    chunkSource: airTerrain, parts: makeMultiplayerServerCoreParts(),
  }))
  for (const player of [alice, bob]) {
    expect(server.connect(player, () => {})).toBe(true)
    expect(server.receive(player, encode({
      _tag: 'PlayerJoin', player, name: Schema.decodeUnknownSync(PlayerName)(player), at,
    })).accepted).toBe(true)
  }
  return server
}

const select = (player: PlayerId, id: string, slot: number, revision: number): WireText => encode({
  _tag: 'PlayerInventoryCommand', commandId: CommandId.make(id), player, world,
  expectedRevision: revision, action: { _tag: 'select-slot', slot },
})

describe('command identity and results', () => {
  it('does not cache a rejected identity under the claimed player', () => {
    const server = fixture()
    const command = select(alice, 'identity', 1, server.snapshot().revision)
    expect(server.receive(bob, command)).toMatchObject({ accepted: false, reason: 'identity-spoof' })
    expect(server.receive(alice, command).accepted).toBe(true)
    const revision = server.snapshot().revision
    expect(server.receive(alice, command).accepted).toBe(true)
    expect(server.snapshot().revision).toBe(revision)
    expect(server.receive(bob, command)).toMatchObject({ accepted: false, reason: 'identity-spoof' })
  })

  it('applies each player and command id at most once across interleavings', () => {
    const operation = fc.tuple(fc.boolean(), fc.integer({ min: 0, max: 5 }))
    fc.assert(fc.property(operation, fc.array(operation, { maxLength: 28 }), (first, rest) => {
      const server = fixture()
      const commands = new Map<string, WireText>()
      const operations = [first, ...rest, [!first[0], first[1]] as const, first]
      for (const [isAlice, id] of operations) {
        const player = isAlice ? alice : bob
        const key = `${player}-${String(id)}`
        const previous = commands.get(key)
        const command = previous ?? select(player, String(id), id + 1, server.snapshot().revision)
        const before = server.snapshot().revision
        const result = server.receive(player, command)
        expect(result.accepted).toBe(true)
        expect(server.snapshot().revision).toBe(previous === undefined ? before + 1 : before)
        commands.set(key, command)
      }
    }), { numRuns: 30 })
  })
})
