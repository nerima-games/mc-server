import { readFileSync } from 'node:fs'

import { PlayerId } from '@nerima-games/mx-multiplayer'
import { expect, it } from 'vitest'

import type { MultiplayerServerState } from '../../apps/multiplayer-server/core'
import { createRealmPersistence, resolvePlayerRealms, type Realm, type RealmStates } from '../../apps/multiplayer-server/realm-persistence'

type Model = {
  live: number[]
  latest: number[]
  pending: number[]
  writing: number[]
  arrived: number[]
  departed: number[]
  disk: number[]
  busy: boolean[]
  queue: number[]
}
type Edge = { from: string; to: string; action: string }
type Graph = { initial: string; nodes: Array<{ id: string; state: Model }>; edges: Edge[] }
type PackedState = [number[], number[], number[], number[], number[], number[], number[], boolean[], number[], ...unknown[]]
type PackedGraph = { initial: string; nodes: Array<[string, PackedState]>; edges: Array<[string, string, string]> }

const realms = ['overworld', 'nether', 'end'] as const
const player = PlayerId.make('graph-traveller')
const empty = -1
const idle = -2
const snapshot = (sequence: number): MultiplayerServerState => ({
  revision: 0, blocks: [], timeWeather: { timeOfDay: 6000, weather: 'clear' },
  containers: [], furnaces: [], villagerTrades: [], inventories: [],
  vitals: sequence < 0 ? [] : [{ player, state: { health: 20, hunger: 20, experience: 0 } }],
  playerSequences: sequence < 0 ? [] : [{ player, sequence }],
})
const value = (state: MultiplayerServerState | undefined): number =>
  state?.vitals.some((entry) => entry.player === player)
    ? state.playerSequences?.find((entry) => entry.player === player)?.sequence ?? 0
    : empty
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

const requestMatches = (before: Model, after: Model, i: number): boolean => {
  const latest = [...before.latest]
  const departed = [...before.departed]
  const pending = [...before.pending]
  const writing = [...before.writing]
  const busy = [...before.busy]
  const present = before.live[i] ?? empty
  const previous = latest[i] ?? empty
  const retained = present >= 0 ? empty : previous >= 0 ? previous : departed[i] ?? empty
  const saved = present >= 0 ? present : retained
  latest[i] = present
  departed[i] = retained
  if (busy[i]) pending[i] = saved
  else writing[i] = saved
  busy[i] = true
  return same(latest, after.latest) && same(departed, after.departed) &&
    same(pending, after.pending) && same(writing, after.writing) && same(busy, after.busy)
}

const packed: PackedGraph = JSON.parse(readFileSync('formal/realm.graph.json', 'utf8'))
const graph: Graph = {
  initial: packed.initial,
  nodes: packed.nodes.map(([id, [live, latest, pending, writing, arrived, departed, disk, busy, queue]]) => ({
    id, state: { live, latest, pending, writing, arrived, departed, disk, busy, queue },
  })),
  edges: packed.edges.map(([from, to, action]) => ({ from, to, action })),
}
const batches = Array.from({ length: Math.ceil(graph.edges.length / 100) }, (_, index) => [graph.edges.slice(index * 100, (index + 1) * 100)])

it.each(batches)('replays TLC graph edges in batch %# against the persistence implementation', async (batch) => {
  const states = new Map(graph.nodes.map(({ id, state }) => [id, state]))
  const outgoing = new Map<string, Edge[]>()
  for (const edge of graph.edges) outgoing.set(edge.from, [...outgoing.get(edge.from) ?? [], edge])
  const predecessors = new Map<string, Edge>()
  const queue = [graph.initial]
  for (let index = 0; index < queue.length; index += 1) {
    const node = queue[index]
    if (node === undefined) throw new Error('Missing graph node')
    for (const edge of outgoing.get(node) ?? []) {
      if (edge.to === graph.initial || predecessors.has(edge.to)) continue
      predecessors.set(edge.to, edge)
      queue.push(edge.to)
    }
  }
  expect(queue).toHaveLength(graph.nodes.length)

  for (const final of batch) {
    const path = [final]
    let node = final.from
    while (node !== graph.initial) {
      const previous = predecessors.get(node)
      if (previous === undefined) throw new Error(`Unreachable node ${node}`)
      path.push(previous)
      node = previous.from
    }
    path.reverse()
    const initial = states.get(graph.initial)
    if (initial === undefined) throw new Error('Missing initial state')
    const disk: Record<Realm, MultiplayerServerState | undefined> = {
      overworld: snapshot(initial.disk[0] ?? empty),
      nether: snapshot(initial.disk[1] ?? empty),
      end: snapshot(initial.disk[2] ?? empty),
    }
    let generation = 0
    const calls: Array<[Realm, number]> = []
    const expected: Array<[Realm, number]> = []
    let active = new Map<Realm, { finish: () => void; value: MultiplayerServerState }>()
    let completed = new Map<Realm, () => void>()
    const makePersistence = (initialStates: RealmStates) => {
      const ownGeneration = generation
      return createRealmPersistence(initialStates, (realm, saved) => new Promise<void>((resolve) => {
        if (ownGeneration !== generation) return
        calls.push([realm, value(saved)])
        active.set(realm, { value: saved, finish: resolve })
      }), (failure) => { throw failure })
    }
    let persistence = makePersistence(disk)

    for (const edge of path) {
      const before = states.get(edge.from)
      const after = states.get(edge.to)
      if (before === undefined || after === undefined) throw new Error('Missing edge state')
      const action = edge.action.split(/[ (]/)[0]
      if (action === 'Request') {
        const index = realms.findIndex((_, i) => requestMatches(before, after, i))
        const realm = realms[index]
        if (realm === undefined) throw new Error(`No matching request for ${edge.from} -> ${edge.to}`)
        persistence.request(realm, snapshot(before.live[index] ?? empty))
      } else if (action === 'WriteFinish') {
        const index = realms.findIndex((_, i) => before.writing[i] !== idle && after.writing[i] === idle && after.arrived[i] === before.writing[i])
        const realm = realms[index]
        const write = realm === undefined ? undefined : active.get(realm)
        if (realm === undefined || write === undefined) throw new Error('Missing active write')
        disk[realm] = write.value
        active.delete(realm)
        completed.set(realm, write.finish)
      } else if (action === 'Release') {
        const index = realms.findIndex((_, i) => before.arrived[i] !== idle && after.arrived[i] === idle)
        const realm = realms[index]
        const finish = realm === undefined ? undefined : completed.get(realm)
        if (realm === undefined || finish === undefined) throw new Error('Missing completed write')
        completed.delete(realm)
        finish()
        await Promise.resolve()
      } else if (action === 'WriteStart') {
        await Promise.resolve()
      } else if (action === 'Crash') {
        generation += 1
        active = new Map()
        completed = new Map()
      } else if (action === 'Restart') {
        const resolved = resolvePlayerRealms(disk).states
        expect(realms.map((realm) => value(resolved[realm]))).toEqual(after.live)
        persistence = makePersistence(resolved)
      } else if (action !== 'Move') {
        throw new Error(`Unknown TLC action ${edge.action}`)
      }

      for (const [index, realm] of realms.entries()) {
        if (before.writing[index] === idle && after.writing[index] !== idle) expected.push([realm, after.writing[index] ?? idle])
      }
      expect(realms.map((realm) => value(disk[realm]))).toEqual(after.disk)
      expect(calls).toEqual(expected)
    }
  }
})
