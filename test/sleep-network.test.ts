import { DimensionRevisionSchema, SimulationTick } from '@nerima-games/mc-kernel'
import { PlayerId, WorldId, type SurvivalActorState, type SurvivalSnapshot } from '@nerima-games/mx-multiplayer'
import { Result, Schema } from 'effect'
import { describe, expect, it } from 'vitest'

import {
  SleepAuthority,
  applySleepCommandResult,
  applySleepEvents,
  decodeSleepWireMessage,
  initialSleepClientState,
  queueSleepCommand,
  SLEEP_MAX_IDENTIFIER_LENGTH,
  SLEEP_MAX_WIRE_LENGTH,
  actorSleepLocation,
  sleepClientFromSnapshot,
  sleepRatio,
  type SleepAuthorityOptions,
  type SleepCommand,
  type SleepIntentContext,
} from '../apps/multiplayer-shared/sleep-network'

const alice = PlayerId.make('alice')
const bob = PlayerId.make('bob')
const bed = { x: 0, y: 64, z: 1 } as const
const actor = (player: typeof alice, session: string): SurvivalActorState => ({
  player,
  session,
  position: { x: 0, y: 64, z: 0 },
  gameMode: 'survival',
  inventory: [],
  health: 20,
  spawn: { x: 0, y: 64, z: 0 },
  lastActionTick: 0,
})
const snapshot = (...actors: ReadonlyArray<SurvivalActorState>): SurvivalSnapshot => ({
  world: WorldId.make('overworld'),
  revision: 0,
  actors,
  blocks: { '0,64,1': 'bed' },
  drops: [],
})
const command = (player: typeof alice, session: string, requestId: string, expectedRevision: number): SleepCommand => ({
  _tag: 'EnterSleep',
  actor: player,
  session,
  requestId,
  expectedRevision,
  clientTick: 5,
  bed,
})
const options = (sleepPercentage = 100): SleepAuthorityOptions => ({
  sleepRatio: Result.getOrThrow(sleepRatio(String(sleepPercentage))),
  validateSleep: () => ({ dimension: 'overworld', bedValid: true, nightOrThunder: true, safe: true }),
})
const context: SleepIntentContext = {
  targetTick: Result.getOrThrow(SimulationTick.result(0)),
  expectedDimensionRevision: Result.getOrThrow(Schema.decodeUnknownResult(DimensionRevisionSchema)(0)),
}
const makeAuthority = (state: SurvivalSnapshot, authorityOptions: SleepAuthorityOptions) =>
  Result.getOrThrow(SleepAuthority.make(state, authorityOptions))

describe('authoritative sleep network adapter', () => {
  it('decodes complete authoritative sleep messages', () => {
    const message = { _tag: 'SleepSnapshot', snapshot: snapshot(actor(alice, 'a')) } as const
    expect(decodeSleepWireMessage(JSON.stringify(message))).toEqual(message)
  })

  it('decodes commands, results, every survival event, and populated snapshots', () => {
    const enter = command(alice, 'a', 'enter-1', 0)
    const leave = {
      _tag: 'LeaveSleep', actor: alice, session: 'a', requestId: 'leave-1', expectedRevision: 1, clientTick: 6,
    } as const
    for (const value of [enter, leave]) {
      const message = { _tag: 'SleepCommand', command: value } as const
      expect(decodeSleepWireMessage(JSON.stringify(message))).toEqual(message)
    }

    const sleeping = { dimension: 'overworld', bed }
    const events = [
      { _tag: 'InventoryChanged', actor: 'alice', slot: 0, stack: { item: 'bread', count: 1 } },
      { _tag: 'BlockChanged', at: bed, block: null },
      { _tag: 'BlockChanged', at: bed, block: 'stone' },
      { _tag: 'ActorDamaged', actor: 'alice', source: 'fall', health: 19 },
      { _tag: 'ActorDied', actor: 'alice', killer: 'wither' },
      { _tag: 'ItemDropped', item: 'bread', count: 1, at: bed },
      { _tag: 'ActorRespawned', actor: 'alice', at: bed, health: 20 },
      { _tag: 'ActorSleepChanged', actor: 'alice', sleeping },
      { _tag: 'SleepProgress', sleeping: 1, required: 2, connected: 2, ready: false },
      { _tag: 'NightSkipped', sleeping: 2, required: 2 },
    ] as const
    const result = { accepted: true, requestId: 'enter-1', revision: 1, events }
    const resultMessage = { _tag: 'SleepCommandResult', result } as const
    expect(decodeSleepWireMessage(JSON.stringify(resultMessage))).toEqual(resultMessage)
    const eventMessage = { _tag: 'SleepEvents', revision: 1, events } as const
    expect(decodeSleepWireMessage(JSON.stringify(eventMessage))).toEqual(eventMessage)

    const sleepingActor = {
      ...actor(alice, 'a'),
      inventory: [null, { item: 'bread', count: 2 }],
      sleeping,
    }
    const completeSnapshot = {
      ...snapshot(sleepingActor),
      drops: [{ item: 'bread', count: 1, at: bed }],
    }
    const snapshotMessage = { _tag: 'SleepSnapshot', snapshot: completeSnapshot } as const
    expect(decodeSleepWireMessage(JSON.stringify(snapshotMessage))).toEqual(snapshotMessage)
    const otherGameModes = { _tag: 'SleepSnapshot', snapshot: snapshot(
      { ...actor(alice, 'creative'), gameMode: 'creative' },
      { ...actor(bob, 'spectator'), gameMode: 'spectator' },
    ) } as const
    expect(decodeSleepWireMessage(JSON.stringify(otherGameModes))).toEqual(otherGameModes)

    const rejection = { accepted: false, requestId: 'duplicate-1', revision: 1, reason: 'duplicate-request' }
    const rejectionMessage = { _tag: 'SleepCommandResult', result: rejection } as const
    expect(decodeSleepWireMessage(JSON.stringify(rejectionMessage))).toEqual(rejectionMessage)
  })

  it('rejects malformed nested authoritative messages', () => {
    const malformedSnapshot = { _tag: 'SleepSnapshot', snapshot: { ...snapshot(actor(alice, 'a')), actors: [{ ...actor(alice, 'a'), health: 'full' }] } }
    const nonRecordActor = { _tag: 'SleepSnapshot', snapshot: { ...snapshot(actor(alice, 'a')), actors: [null] } }
    const malformedEvents = { _tag: 'SleepEvents', revision: 1, events: [{ _tag: 'ActorSleepChanged', actor: 'alice', sleeping: { dimension: 'overworld', bed: { x: 0, y: 'high', z: 1 } } }] }
    const nonRecordEvent = { _tag: 'SleepEvents', revision: 1, events: [null] }
    const invalidBlockEvent = { _tag: 'SleepEvents', revision: 1, events: [{ _tag: 'BlockChanged', at: bed, block: 7 }] }
    const malformedResult = { _tag: 'SleepCommandResult', result: { accepted: false, requestId: 'sleep-a', revision: 1, reason: 'unexpected' } }

    expect(decodeSleepWireMessage(JSON.stringify(malformedSnapshot))).toBeUndefined()
    expect(decodeSleepWireMessage(JSON.stringify(nonRecordActor))).toBeUndefined()
    expect(decodeSleepWireMessage(JSON.stringify(malformedEvents))).toBeUndefined()
    expect(decodeSleepWireMessage(JSON.stringify(nonRecordEvent))).toBeUndefined()
    expect(decodeSleepWireMessage(JSON.stringify(invalidBlockEvent))).toBeUndefined()
    expect(decodeSleepWireMessage(JSON.stringify(malformedResult))).toBeUndefined()
  })

  it('decodes the fractional positions of actors, drops and respawns', () => {
    const at = { x: -8.5, y: 64.0625, z: 8.25 }
    const snapshotMessage = { _tag: 'SleepSnapshot', snapshot: {
      ...snapshot({ ...actor(alice, 'a'), position: at, spawn: at, sleeping: { dimension: 'overworld', bed } }),
      drops: [{ item: 'bread', count: 1, at }],
    } } as const
    expect(decodeSleepWireMessage(JSON.stringify(snapshotMessage))).toEqual(snapshotMessage)

    const eventMessage = { _tag: 'SleepEvents', revision: 1, events: [
      { _tag: 'ItemDropped', item: 'bread', count: 1, at },
      { _tag: 'ActorRespawned', actor: 'alice', at, health: 20 },
    ] } as const
    expect(decodeSleepWireMessage(JSON.stringify(eventMessage))).toEqual(eventMessage)
  })

  it.each([
    ['an actor position that is not a number', { _tag: 'SleepSnapshot', snapshot: snapshot({ ...actor(alice, 'a'), position: { x: '8.5', y: 64, z: 0 } as never }) }],
    ['an actor position that is not finite', { _tag: 'SleepSnapshot', snapshot: snapshot({ ...actor(alice, 'a'), position: { x: Number.POSITIVE_INFINITY, y: 64, z: 0 } }) }],
    ['a spawn without an axis', { _tag: 'SleepSnapshot', snapshot: snapshot({ ...actor(alice, 'a'), spawn: { x: 8.5, y: 64 } as never }) }],
    ['a sleeper in a fractional bed', { _tag: 'SleepSnapshot', snapshot: snapshot({ ...actor(alice, 'a'), sleeping: { dimension: 'overworld', bed: { ...bed, x: 0.5 } } }) }],
    ['a sleep change in a fractional bed', { _tag: 'SleepEvents', revision: 1, events: [{ _tag: 'ActorSleepChanged', actor: 'alice', sleeping: { dimension: 'overworld', bed: { ...bed, x: 0.5 } } }] }],
    ['a change to a fractional block', { _tag: 'SleepEvents', revision: 1, events: [{ _tag: 'BlockChanged', at: { ...bed, z: 1.5 }, block: null }] }],
  ])('rejects %s', (_case, message) => {
    expect(decodeSleepWireMessage(JSON.stringify(message))).toBeUndefined()
  })

  it.each([
    ['an inventory stack with no items', { _tag: 'SleepSnapshot', snapshot: { ...snapshot({ ...actor(alice, 'a'), inventory: [{ item: 'bread', count: 0 }] }) } }],
    ['a drop with no items', { _tag: 'SleepSnapshot', snapshot: { ...snapshot(actor(alice, 'a')), drops: [{ item: 'bread', count: 0, at: bed }] } }],
    ['an event with an unknown tag', { _tag: 'SleepEvents', revision: 1, events: [{ _tag: 'FutureSleepEvent' }] }],
    ['a command without a command record', { _tag: 'SleepCommand', command: null }],
    ['a command with an unknown tag', { _tag: 'SleepCommand', command: { ...command(alice, 'a', 'unknown', 0), _tag: 'WakeUp' } }],
  ])('rejects %s', (_case, message) => {
    expect(decodeSleepWireMessage(JSON.stringify(message))).toBeUndefined()
  })

  it.each([
    'duplicate-request',
    'stale-revision',
    'unauthorized-actor',
    'session-mismatch',
    'invalid-command',
    'invalid-game-mode',
    'out-of-reach',
    'insufficient-items',
    'occupied',
    'missing-block',
    'target-not-found',
    'target-dead',
    'actor-dead',
    'target-alive',
    'invalid-bed',
    'not-sleep-time',
    'sleep-unsafe',
    'already-sleeping',
    'not-sleeping',
  ])('preserves valid rejection reason %s', (reason) => {
    const message = {
      _tag: 'SleepCommandResult',
      result: { accepted: false, requestId: 'sleep-rejected', revision: 1, reason },
    }
    expect(decodeSleepWireMessage(JSON.stringify(message))).toEqual(message)
  })

  it('rejects the cooldown-active reason, which no mx-gameplay 0.11.0 rule produces', () => {
    const message = {
      _tag: 'SleepCommandResult',
      result: { accepted: false, requestId: 'sleep-rejected', revision: 1, reason: 'cooldown-active' },
    }
    expect(decodeSleepWireMessage(JSON.stringify(message))).toBeUndefined()
  })

  it('rejects non-object and malformed sleep frames', () => {
    expect(decodeSleepWireMessage('null')).toBeUndefined()
    expect(decodeSleepWireMessage('{"_tag":')).toBeUndefined()
    expect(decodeSleepWireMessage(JSON.stringify({ _tag: 'SleepCommand', command: { ...command(alice, 'a', 'bad-bed', 0), bed: { ...bed, y: 64.5 } } }))).toBeUndefined()
  })

  it('rejects oversized sleep wires and command identifiers', () => {
    const base = {
      _tag: 'SleepCommand',
      command: {
        _tag: 'EnterSleep', actor: 'alice', session: 'session-a', requestId: 'sleep-size',
        expectedRevision: 0, clientTick: 5, bed,
      },
    }
    for (const key of ['actor', 'session', 'requestId'] as const) {
      const wire = JSON.stringify({ ...base, command: { ...base.command, [key]: 'x'.repeat(SLEEP_MAX_IDENTIFIER_LENGTH + 1) } })
      expect(decodeSleepWireMessage(wire)).toBeUndefined()
    }
    const oversized = `${JSON.stringify(base)}${' '.repeat(SLEEP_MAX_WIRE_LENGTH)}`
    expect(oversized.length).toBeGreaterThan(SLEEP_MAX_WIRE_LENGTH)
    expect(decodeSleepWireMessage(oversized)).toBeUndefined()
  })

  it('does not apply local sleep until the server accepts it', () => {
    const pending = queueSleepCommand(initialSleepClientState(), command(alice, 'a', 'sleep-a', 0))
    expect(pending.sleepers.size).toBe(0)
    const authority = makeAuthority(snapshot(actor(alice, 'a')), options())
    const result = authority.execute(command(alice, 'a', 'sleep-a', 0), context)
    const applied = applySleepCommandResult(pending, result)
    expect(applied.sleepers.size).toBe(0)
    expect(applied.skippedRevision).toBe(1)
    expect(applied.pending.size).toBe(0)
  })

  it('uses ceil threshold for multiple actors and simultaneous revision ordering', () => {
    const authority = makeAuthority(snapshot(actor(alice, 'a'), actor(bob, 'b')), options(100))
    const first = authority.execute(command(alice, 'a', 'sleep-a', 0), context)
    expect(first).toMatchObject({ accepted: true, revision: 1 })
    if (!first.accepted) throw new Error('first sleep rejected')
    expect(first.events).toContainEqual({ _tag: 'SleepProgress', sleeping: 1, required: 2, connected: 2, ready: false })
    expect(authority.execute(command(bob, 'b', 'stale-b', 0), context)).toMatchObject({ accepted: false, reason: 'stale-revision' })
    const second = authority.execute(command(bob, 'b', 'sleep-b', 1), context)
    expect(second).toMatchObject({ accepted: true, revision: 2 })
    if (!second.accepted) throw new Error('second sleep rejected')
    expect(second.events.filter((event) => event._tag === 'NightSkipped')).toHaveLength(1)
  })

  it('rolls back rejected requests without changing authoritative sleepers', () => {
    const queued = queueSleepCommand(initialSleepClientState(), command(alice, 'wrong', 'rejected', 0))
    const result = makeAuthority(snapshot(actor(alice, 'a')), options()).execute(command(alice, 'wrong', 'rejected', 0), context)
    const applied = applySleepCommandResult(queued, result)
    expect(applied.sleepers.size).toBe(0)
    expect(applied.pending.size).toBe(0)
    expect(applied.rejection).toMatchObject({ accepted: false, reason: 'session-mismatch' })
  })

  it('applies duplicate night skip only once per revision', () => {
    const event = { _tag: 'NightSkipped', sleeping: 1, required: 1 } as const
    const once = applySleepEvents(initialSleepClientState(), 4, [event])
    const twice = applySleepEvents(once, 4, [event])
    expect(twice).toEqual(once)
  })

  it('wakes a sleeper through the LeaveSleep intent and rejects a sleeper that is already awake', () => {
    const authority = makeAuthority(snapshot(actor(alice, 'a'), actor(bob, 'b')), options(100))
    expect(authority.execute(command(alice, 'a', 'sleep-a', 0), context)).toMatchObject({ accepted: true, revision: 1 })
    const leave: SleepCommand = { _tag: 'LeaveSleep', actor: alice, session: 'a', requestId: 'leave-a', expectedRevision: 1, clientTick: 6 }
    expect(authority.execute(leave, context)).toEqual({
      accepted: true,
      requestId: 'leave-a',
      revision: 2,
      events: [
        { _tag: 'ActorSleepChanged', actor: alice, sleeping: null },
        { _tag: 'SleepProgress', sleeping: 0, required: 2, connected: 2, ready: false },
      ],
    })
    expect(authority.snapshot().actors.every((candidate) => candidate.sleeping === undefined)).toBe(true)
    expect(authority.execute({ ...leave, requestId: 'leave-again', expectedRevision: 2 }, context)).toEqual({
      accepted: false, requestId: 'leave-again', revision: 2, reason: 'not-sleeping',
    })
  })

  it('maps a LeaveSleep that SurvivalAuthority rejects to invalid-command', () => {
    // SurvivalAuthority rejects a non-integer expected revision when it validates the command header.
    const sleepingAlice = { ...actor(alice, 'a'), sleeping: { dimension: 'overworld', bed } }
    const authority = makeAuthority({ ...snapshot(sleepingAlice, actor(bob, 'b')), revision: 0.5 }, options(100))
    const leave: SleepCommand = { _tag: 'LeaveSleep', actor: alice, session: 'a', requestId: 'leave-a', expectedRevision: 0.5, clientTick: 6 }
    expect(authority.execute(leave, context)).toEqual({ accepted: false, requestId: 'leave-a', revision: 0.5, reason: 'invalid-command' })
  })

  it('reconciles sleepers whose bed stops validating and leaves valid sleepers alone', () => {
    let bedValid = true
    const authority = makeAuthority(snapshot(actor(alice, 'a'), actor(bob, 'b')), {
      ...options(100),
      validateSleep: () => ({ dimension: 'overworld', bedValid, nightOrThunder: true, safe: true }),
    })
    expect(authority.execute(command(alice, 'a', 'sleep-a', 0), context)).toMatchObject({ accepted: true, revision: 1 })
    expect(authority.reconcile()).toEqual([])
    bedValid = false
    expect(authority.reconcile()).toEqual([
      { _tag: 'ActorSleepChanged', actor: alice, sleeping: null },
      { _tag: 'SleepProgress', sleeping: 0, required: 2, connected: 2, ready: false },
    ])
    expect(authority.snapshot().revision).toBe(2)
  })

  it.each([
    ['an empty request id', actor(alice, 'a'), { requestId: '' }, 'invalid-command'],
    ['an actor outside the roster', actor(bob, 'b'), {}, 'unauthorized-actor'],
    ['a dead actor', { ...actor(alice, 'a'), health: 0 }, {}, 'actor-dead'],
    ['a creative actor', { ...actor(alice, 'a'), gameMode: 'creative' }, {}, 'invalid-game-mode'],
    ['a fractional bed position', actor(alice, 'a'), { bed: { x: 0, y: 64.5, z: 1 } }, 'invalid-command'],
  ] as const)('rejects EnterSleep from %s', (_case, rosterActor, override, reason) => {
    const authority = makeAuthority(snapshot(rosterActor), options())
    const request = { ...command(alice, 'a', 'sleep-check', 0), ...override }
    expect(authority.execute(request, context)).toEqual({ accepted: false, requestId: request.requestId, revision: 0, reason })
  })

  it.each([
    ['invalid-bed', { bedValid: false, nightOrThunder: true, safe: true }],
    ['not-sleep-time', { bedValid: true, nightOrThunder: false, safe: true }],
    ['sleep-unsafe', { bedValid: true, nightOrThunder: true, safe: false }],
  ] as const)('rejects EnterSleep with %s when validateSleep refuses the bed', (reason, validation) => {
    const authority = makeAuthority(snapshot(actor(alice, 'a')), {
      ...options(),
      validateSleep: () => ({ dimension: 'overworld', ...validation }),
    })
    expect(authority.execute(command(alice, 'a', 'sleep-check', 0), context)).toEqual({
      accepted: false, requestId: 'sleep-check', revision: 0, reason,
    })
  })

  it('rejects EnterSleep from an actor who is already asleep', () => {
    const authority = makeAuthority(snapshot(actor(alice, 'a'), actor(bob, 'b')), options(100))
    expect(authority.execute(command(alice, 'a', 'sleep-a', 0), context)).toMatchObject({ accepted: true, revision: 1 })
    expect(authority.execute(command(alice, 'a', 'sleep-again', 1), context)).toEqual({
      accepted: false, requestId: 'sleep-again', revision: 1, reason: 'already-sleeping',
    })
  })

  it('fails to restore a sleeper whose bed is not a block position', () => {
    const sleepingAlice = { ...actor(alice, 'a'), sleeping: { dimension: 'overworld', bed: { x: 0, y: 64.5, z: 1 } } }
    const restored = SleepAuthority.make(snapshot(sleepingAlice), options())
    expect(Result.isFailure(restored)).toBe(true)
  })

  it('rejoins one actor with a new session and leaves the other actors untouched', () => {
    const authority = makeAuthority(snapshot(actor(alice, 'a'), actor(bob, 'b')), options())
    expect(authority.rejoin(alice, 'a', 'a-next')).toBe(true)
    expect(authority.snapshot().actors).toEqual([actor(alice, 'a-next'), actor(bob, 'b')])
  })

  it('ignores disconnects and rejoins for actors it does not hold', () => {
    const authority = makeAuthority(snapshot(actor(alice, 'a')), options())
    expect(authority.disconnect(bob)).toEqual([])
    expect(authority.rejoin(alice, 'a', '')).toBe(false)
    expect(authority.rejoin(alice, 'wrong', 'next')).toBe(false)
    expect(authority.rejoin(bob, 'b', 'next')).toBe(false)
    expect(authority.snapshot()).toEqual(snapshot(actor(alice, 'a')))
  })

  it('refuses a bed to an actor whose health reached zero until it is above zero again', () => {
    const authority = makeAuthority(snapshot(actor(alice, 'a'), actor(bob, 'b')), options())
    expect(authority.setHealth(alice, 0)).toEqual([])
    expect(authority.execute(command(alice, 'a', 'sleep-dead', 0), context)).toEqual({
      accepted: false, requestId: 'sleep-dead', revision: 0, reason: 'actor-dead',
    })
    expect(authority.setHealth(alice, 20)).toEqual([])
    expect(authority.execute(command(alice, 'a', 'sleep-alive', 0), context)).toMatchObject({ accepted: true, revision: 1 })
  })

  it('wakes only the sleeper whose health reached zero', () => {
    const third = PlayerId.make('third')
    const authority = makeAuthority(snapshot(actor(alice, 'a'), actor(bob, 'b'), actor(third, 'c')), options())
    authority.execute(command(alice, 'a', 'sleep-a', 0), context)
    authority.execute(command(bob, 'b', 'sleep-b', 1), context)
    expect(authority.setHealth(alice, 5)).toEqual([])
    expect(authority.snapshot().revision).toBe(2)

    expect(authority.setHealth(alice, 0)).toEqual([
      { _tag: 'ActorSleepChanged', actor: alice, sleeping: null },
      { _tag: 'SleepProgress', sleeping: 1, required: 3, connected: 3, ready: false },
    ])
    expect(authority.snapshot().revision).toBe(3)
    expect(authority.snapshot().actors.map(({ player, health, sleeping }) => ({ player, health, asleep: sleeping !== undefined }))).toEqual([
      { player: alice, health: 0, asleep: false },
      { player: bob, health: 20, asleep: true },
      { player: third, health: 20, asleep: false },
    ])
    expect(authority.setHealth(PlayerId.make('absent'), 0)).toEqual([])
  })

  it('removes sleepers on disconnect and restores snapshot state on rejoin', () => {
    const authority = makeAuthority(snapshot(actor(alice, 'a'), actor(bob, 'b')), options(100))
    authority.execute(command(alice, 'a', 'sleep-a', 0), context)
    expect(authority.disconnect(alice)).toContainEqual(expect.objectContaining({ _tag: 'ActorSleepChanged', actor: alice, sleeping: null }))

    const sleepingBob = { ...actor(bob, 'old'), sleeping: { dimension: 'overworld', bed } }
    const restoredAuthority = makeAuthority({ ...snapshot(sleepingBob), revision: 7 }, options())
    expect(restoredAuthority.rejoin(bob, 'old', 'new')).toBe(true)
    const restored = sleepClientFromSnapshot(restoredAuthority.snapshot())
    expect(restored.revision).toBe(7)
    expect(restored.sleepers.get(bob)).toEqual({ dimension: 'overworld', bed })
    expect(sleepClientFromSnapshot(snapshot(actor(alice, 'awake'))).sleepers.size).toBe(0)
  })

  it('rejects a bed beyond mx-gameplay DEFAULT_BLOCK_REACH from the actor position', () => {
    const authority = makeAuthority(snapshot(actor(alice, 'a')), options())
    const farBed = { x: 0, y: 64, z: 6 }
    const farCommand: SleepCommand = {
      _tag: 'EnterSleep', actor: alice, session: 'a', requestId: 'far-bed', expectedRevision: 0, clientTick: 5, bed: farBed,
    }
    expect(authority.execute(farCommand, context)).toEqual({
      accepted: false, requestId: 'far-bed', revision: 0, reason: 'out-of-reach',
    })
  })

  it('keeps actor membership stable and rejects a repeated session request', () => {
    const authority = makeAuthority(snapshot(actor(alice, 'a')), options())
    expect(authority.addActor(actor(alice, 'replacement')).actors).toHaveLength(1)
    expect(authority.addActor(actor(bob, 'b')).actors.map((candidate) => candidate.player)).toEqual([alice, bob])

    const request = command(alice, 'a', 'sleep-once', 0)
    const accepted = authority.execute(request, context)
    expect(accepted.accepted).toBe(true)
    expect(authority.execute(request, context)).toEqual({
      accepted: false,
      requestId: 'sleep-once',
      revision: accepted.revision,
      reason: 'duplicate-request',
    })
  })

  it('does not reserve a request ID for an unauthenticated actor', () => {
    const authority = makeAuthority(snapshot(actor(alice, 'a'), actor(bob, 'b')), options())
    expect(authority.execute(command(bob, 'a', 'shared', 0), context)).toMatchObject({ reason: 'session-mismatch' })
    expect(authority.execute(command(alice, 'a', 'shared', 0), context)).toMatchObject({ accepted: true })
  })

  it('evicts the oldest authenticated request after 1024 entries', () => {
    const authority = makeAuthority(snapshot({ ...actor(alice, 'a'), health: 0 }), options())
    for (let index = 0; index <= 1024; index += 1) {
      expect(authority.execute(command(alice, 'a', String(index), 0), context)).toMatchObject({ reason: 'actor-dead' })
    }
    expect(authority.execute(command(alice, 'a', '1', 0), context)).toMatchObject({ reason: 'duplicate-request' })
    expect(authority.execute(command(alice, 'a', '0', 0), context)).toMatchObject({ reason: 'actor-dead' })
  })

  it('applies sleeper changes and ignores events older than the client revision', () => {
    const sleeping = { dimension: 'overworld', bed }
    const started = applySleepEvents(initialSleepClientState(), 1, [
      { _tag: 'ActorSleepChanged', actor: alice, sleeping },
      { _tag: 'SleepProgress', sleeping: 1, required: 2, connected: 2, ready: false },
    ])
    expect(started.sleepers.get(alice)).toEqual(sleeping)
    expect(started.progress).toMatchObject({ _tag: 'SleepProgress', sleeping: 1 })

    const stopped = applySleepEvents(started, 2, [
      { _tag: 'ActorSleepChanged', actor: alice, sleeping: null },
    ])
    expect(stopped.sleepers.has(alice)).toBe(false)
    expect(applySleepEvents(stopped, 1, [{ _tag: 'NightSkipped', sleeping: 2, required: 2 }])).toBe(stopped)
  })

  it('exposes an actor sleep location without inventing one for awake actors', () => {
    expect(actorSleepLocation(actor(alice, 'awake'))).toBeUndefined()
    expect(actorSleepLocation({ ...actor(alice, 'sleeping'), sleeping: { dimension: 'overworld', bed } })).toEqual({
      dimension: 'overworld', bed,
    })
  })
})
