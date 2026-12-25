import type { PlayerId } from '@nerima-games/mx-multiplayer'

import type { MultiplayerServerState } from './core.js'
import { createLatestStatePersistence } from './latest-state-persistence.js'

/** Listed in the order that decides between records no save has numbered. */
export const REALMS = ['overworld', 'nether', 'end'] as const
export type Realm = (typeof REALMS)[number]
export type RealmStates = Readonly<Record<Realm, MultiplayerServerState | undefined>>

type PlayerRecords = Readonly<Required<Pick<
  MultiplayerServerState,
  'inventories' | 'vitals' | 'playerPositions' | 'statusEffects' | 'anvilNames' | 'enchantments' | 'playerSequences'
>>>

const selectPlayers = (state: MultiplayerServerState, selected: (player: PlayerId) => boolean): PlayerRecords => {
  const select = <Entry extends Readonly<{ player: PlayerId }>>(entries: ReadonlyArray<Entry> | undefined): ReadonlyArray<Entry> =>
    (entries ?? []).filter(({ player }) => selected(player))
  return {
    inventories: select(state.inventories),
    vitals: select(state.vitals),
    playerPositions: select(state.playerPositions),
    statusEffects: select(state.statusEffects),
    anvilNames: select(state.anvilNames),
    enchantments: select(state.enchantments),
    playerSequences: select(state.playerSequences),
  }
}

const withPlayers = (state: MultiplayerServerState, records: ReadonlyArray<PlayerRecords>): MultiplayerServerState => {
  if (records.length === 0) return state
  const own = selectPlayers(state, () => true)
  const all = [own, ...records]
  return {
    ...state,
    inventories: all.flatMap(({ inventories }) => inventories),
    vitals: all.flatMap(({ vitals }) => vitals),
    playerPositions: all.flatMap(({ playerPositions }) => playerPositions),
    statusEffects: all.flatMap(({ statusEffects }) => statusEffects),
    anvilNames: all.flatMap(({ anvilNames }) => anvilNames),
    enchantments: all.flatMap(({ enchantments }) => enchantments),
    playerSequences: all.flatMap(({ playerSequences }) => playerSequences),
  }
}

/** Every player the state holds, by the same records `holdsPlayer` reads, with how many realm moves preceded it. */
const sequencesOf = (state: MultiplayerServerState): ReadonlyMap<PlayerId, number> => {
  const numbered = new Map((state.playerSequences ?? []).map(({ player, sequence }) => [player, sequence]))
  return new Map([...state.inventories, ...state.vitals, ...(state.playerPositions ?? [])]
    .map(({ player }) => [player, numbered.get(player) ?? 0]))
}

export type SupersededRecords = Readonly<{
  realm: Realm
  players: ReadonlyArray<PlayerId>
  state: MultiplayerServerState
}>

/**
 * Leaves each player in one realm: the one they moved to last, or the first of `REALMS` when the saves do not number
 * their moves. The records left out are returned so the caller can keep them.
 */
export const resolvePlayerRealms = (saved: RealmStates): Readonly<{
  states: RealmStates
  superseded: ReadonlyArray<SupersededRecords>
}> => {
  const latest = new Map<PlayerId, Readonly<{ realm: Realm; sequence: number }>>()
  for (const realm of REALMS) {
    const state = saved[realm]
    if (state === undefined) continue
    for (const [player, sequence] of sequencesOf(state)) {
      const known = latest.get(player)
      if (known === undefined || sequence > known.sequence) latest.set(player, { realm, sequence })
    }
  }
  const superseded: SupersededRecords[] = []
  const resolve = (realm: Realm): MultiplayerServerState | undefined => {
    const state = saved[realm]
    if (state === undefined) return undefined
    const elsewhere = (player: PlayerId): boolean => latest.get(player)?.realm !== realm
    const players = [...sequencesOf(state).keys()].filter(elsewhere)
    if (players.length === 0) return state
    superseded.push({
      realm,
      players,
      state: {
        revision: state.revision, blocks: [], timeWeather: state.timeWeather,
        containers: [], furnaces: [], villagerTrades: [],
        ...selectPlayers(state, (player) => players.includes(player)),
      },
    })
    return { ...state, ...selectPlayers(state, (player) => !players.includes(player)) }
  }
  return { states: { overworld: resolve('overworld'), nether: resolve('nether'), end: resolve('end') }, superseded }
}

export type RealmPersistence = Readonly<{
  request: (realm: Realm, state: MultiplayerServerState) => void
  drain: () => Promise<void>
}>

type RealmWriter = Readonly<{
  request: (state: MultiplayerServerState) => void
  release: (arrived: ReadonlyMap<PlayerId, number>) => void
  drain: () => Promise<void>
}>

/**
 * Saves each realm to its own file. A player who left a realm stays in that realm's file until a finished save of
 * another realm holds them with a later sequence, so a crash between the two saves never loses them.
 */
export const createRealmPersistence = (
  initial: RealmStates,
  write: (realm: Realm, state: MultiplayerServerState) => Promise<void>,
  onFailure: (failure: unknown) => void,
): RealmPersistence => {
  let releases = 0
  const makeRealm = (realm: Realm): RealmWriter => {
    let latest = initial[realm]
    const departed = new Map<PlayerId, Readonly<{ sequence: number; records: PlayerRecords }>>()
    const files = createLatestStatePersistence(async (state: MultiplayerServerState) => {
      await write(realm, state)
      const arrived = sequencesOf(state)
      for (const other of REALMS) if (other !== realm) realms[other].release(arrived)
    }, onFailure)
    const save = (state: MultiplayerServerState): void => {
      files.request(withPlayers(state, [...departed.values()].map(({ records }) => records)))
    }
    return {
      drain: files.drain,
      request: (state) => {
        const present = sequencesOf(state)
        if (latest !== undefined) {
          const previous = latest
          for (const [player, sequence] of sequencesOf(previous)) {
            if (!present.has(player)) departed.set(player, { sequence, records: selectPlayers(previous, (id) => id === player) })
          }
        }
        for (const player of present.keys()) departed.delete(player)
        latest = state
        save(state)
      },
      release: (arrived) => {
        const settled = [...departed].filter(([player, { sequence }]) => (arrived.get(player) ?? -1) > sequence)
        if (settled.length === 0 || latest === undefined) return
        for (const [player] of settled) departed.delete(player)
        releases += 1
        save(latest)
      },
    }
  }
  const realms: Readonly<Record<Realm, RealmWriter>> = { overworld: makeRealm('overworld'), nether: makeRealm('nether'), end: makeRealm('end') }
  return {
    request: (realm, state) => realms[realm].request(state),
    drain: async () => {
      let seen: number
      do {
        seen = releases
        await Promise.all(REALMS.map((realm) => realms[realm].drain()))
      } while (releases !== seen)
    },
  }
}
