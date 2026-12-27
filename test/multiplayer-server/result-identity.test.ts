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

const fixture = (onActivity: () => void = () => {}) => {
  const parts = makeMultiplayerServerCoreParts()
  const server = Result.getOrThrow(makeMultiplayerServerCore({
    worldId: world, seed: 42, dimension: 'overworld', spawnAt: at, allowedBlocks: new Set(['stone']),
    chunkSource: airTerrain, parts: {
      ...parts,
      survivalHunger: {
        ...parts.survivalHunger,
        activity: (state, input) => {
          onActivity()
          return parts.survivalHunger.activity(state, input)
        },
      },
    },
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

const activity = (player: PlayerId, id: string, revision: number): WireText => encode({
  _tag: 'PlayerVitalsCommand', commandId: CommandId.make(id), player, world,
  expectedRevision: revision, action: { _tag: 'activity', activity: 'walk', amount: 0.1 },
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
    const operation = fc.tuple(fc.boolean(), fc.integer({ min: 0, max: 5 }), fc.boolean())
    fc.assert(fc.property(operation, fc.array(operation, { maxLength: 28 }), (first, rest) => {
      let activityCalls = 0
      const server = fixture(() => { activityCalls += 1 })
      const commands = new Map<string, WireText>()
      const operations = [first, ...rest, [!first[0], first[1], first[2]] as const, first]
      for (const [isAlice, id, isActivity] of operations) {
        const player = isAlice ? alice : bob
        const commandId = `${isActivity ? 'activity' : 'select'}-${String(id)}`
        const key = `${player}-${commandId}`
        const previous = commands.get(key)
        const command = previous ?? (isActivity
          ? activity(player, commandId, server.snapshot().revision)
          : select(player, commandId, id + 1, server.snapshot().revision))
        const before = server.snapshot()
        const activityCallsBefore = activityCalls
        const result = server.receive(player, command)
        expect(result.accepted).toBe(true)
        expect(server.snapshot().revision).toBe(previous === undefined ? before.revision + 1 : before.revision)
        expect(activityCalls).toBe(activityCallsBefore + (previous === undefined && isActivity ? 1 : 0))
        if (previous !== undefined) expect(server.snapshot()).toEqual(before)
        commands.set(key, command)
      }
    }), { numRuns: 30 })
  })
})
