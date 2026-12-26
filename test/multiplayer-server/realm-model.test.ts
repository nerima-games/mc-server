import { PlayerId } from '@nerima-games/mx-multiplayer'
import { describe, expect, it } from 'vitest'

import type { MultiplayerServerState } from '../../apps/multiplayer-server/core'
import { createRealmPersistence, resolvePlayerRealms, type Realm, type RealmStates } from '../../apps/multiplayer-server/realm-persistence'

const player = PlayerId.make('model-traveller')

const state = (sequence?: number): MultiplayerServerState => ({
  revision: 0,
  blocks: [],
  timeWeather: { timeOfDay: 6000, weather: 'clear' },
  containers: [],
  furnaces: [],
  villagerTrades: [],
  inventories: [],
  vitals: sequence === undefined ? [] : [{ player, state: { health: 20, hunger: 20, experience: 0 } }],
  playerSequences: sequence === undefined ? [] : [{ player, sequence }],
})

const sequence = (value: MultiplayerServerState | undefined): number | undefined =>
  value?.vitals.some((entry) => entry.player === player)
    ? value.playerSequences?.find((entry) => entry.player === player)?.sequence ?? 0
    : undefined

const persisted = (initial: RealmStates) => {
  const disk: Record<Realm, MultiplayerServerState | undefined> = { ...initial }
  const writes: Array<{ realm: Realm; value: MultiplayerServerState; finish: () => void }> = []
  const persistence = createRealmPersistence(initial, (realm, value) => new Promise<void>((resolve) => {
    writes.push({ realm, value, finish: () => { disk[realm] = value; resolve() } })
  }), (error) => { throw error })
  const finish = async (realm: Realm): Promise<void> => {
    const index = writes.findIndex((write) => write.realm === realm)
    expect(index).toBeGreaterThanOrEqual(0)
    const [write] = writes.splice(index, 1)
    if (write === undefined) throw new Error(`No pending write for ${realm}`)
    write.finish()
    await new Promise<void>((resolve) => { setImmediate(resolve) })
  }
  return { disk, writes, persistence, finish }
}

describe('realm persistence model properties', () => {
  it('NeverLost: keeps the source until the destination is durable', async () => {
    const fixture = persisted({ overworld: state(0), nether: state(), end: state() })
    fixture.persistence.request('overworld', state())
    fixture.persistence.request('nether', state(1))
    await fixture.finish('overworld')
    expect(fixture.writes.map((write) => write.realm)).toEqual(['nether'])
    expect(sequence(fixture.disk.overworld)).toBe(0)
    expect(sequence(fixture.disk.nether)).toBeUndefined()
    await fixture.finish('nether')
    await fixture.finish('overworld')
    expect(sequence(fixture.disk.overworld)).toBeUndefined()
    expect(sequence(fixture.disk.nether)).toBe(1)
  })

  it('OneRealm: resolves duplicate records to one realm', () => {
    const { states } = resolvePlayerRealms({ overworld: state(0), nether: state(1), end: state(2) })
    expect(Object.values(states).filter((value) => sequence(value) !== undefined)).toHaveLength(1)
  })

  it('LatestWins: chooses the largest saved sequence', () => {
    const { states } = resolvePlayerRealms({ overworld: state(0), nether: state(2), end: state(1) })
    expect(sequence(states.nether)).toBe(2)
    expect(sequence(states.overworld)).toBeUndefined()
    expect(sequence(states.end)).toBeUndefined()
  })

  it('NoRollback: recovers the highest completed save after a return', async () => {
    const fixture = persisted({ overworld: state(0), nether: state(), end: state() })
    fixture.persistence.request('overworld', state())
    fixture.persistence.request('nether', state(1))
    await fixture.finish('overworld')
    await fixture.finish('nether')
    await fixture.finish('overworld')
    fixture.persistence.request('nether', state())
    fixture.persistence.request('overworld', state(2))
    await fixture.finish('overworld')
    const { states } = resolvePlayerRealms(fixture.disk)
    expect(sequence(states.overworld)).toBe(2)
    expect(Math.max(...Object.values(states).map((value) => sequence(value) ?? -1))).toBe(2)
  })
})
