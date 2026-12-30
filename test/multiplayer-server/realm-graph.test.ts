import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHook } from 'node:async_hooks'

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
  persisted: boolean[]
}
type Edge = { from: string; to: string; action: string }
type Graph = { initial: string; nodes: Array<{ id: string; state: Model }>; edges: Edge[] }
type PackedState = [number[], number[], number[], number[], number[], number[], number[], boolean[], number[], boolean[], ...unknown[]]
type PackedGraph = { initial: string; nodes: Array<[string, PackedState]>; edges: Array<[string, string, string]> }

const realms = ['overworld', 'nether', 'end'] as const
const player = PlayerId.make('graph-traveller')
const empty = -1
const idle = -2
const snapshot = (sequence: number): MultiplayerServerState => ({
  revision: 0, blocks: [], timeWeather: { timeOfDay: 6000, weather: 'clear' },
  containers: [], furnaces: [], villagerTrades: [],
  inventories: sequence < 0 ? [] : [{ player, state: { slots: [{ item: 'bow', count: 1 }], selectedSlot: 0 } }],
  vitals: sequence < 0 ? [] : [{ player, state: { health: 20, hunger: 20, experience: 0 } }],
  playerSequences: sequence < 0 ? [] : [{ player, sequence }],
})
const comparable = (state: MultiplayerServerState | undefined): MultiplayerServerState | undefined => state === undefined ? undefined : ({
  ...state,
  playerPositions: state.playerPositions ?? [],
  statusEffects: state.statusEffects ?? [],
  anvilNames: state.anvilNames ?? [],
  enchantments: state.enchantments ?? [],
  playerSequences: state.playerSequences ?? [],
})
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

const readGraph = (path: string, compressed: boolean): Graph => {
  const bytes = readFileSync(path)
  const packed: PackedGraph = JSON.parse((compressed ? gunzipSync(bytes) : bytes).toString('utf8'))
  return {
    initial: packed.initial,
    nodes: packed.nodes.map(([id, [live, latest, pending, writing, arrived, departed, disk, busy, queue, persisted]]) => ({
      id, state: { live, latest, pending, writing, arrived, departed, disk, busy, queue, persisted },
    })),
    edges: packed.edges.map(([from, to, action]) => ({ from, to, action })),
  }
}
const graphs = [readGraph('formal/realm.graph.json', false), readGraph('formal/realm-return.graph.json.gz', true)]
const batches = graphs.flatMap((graph) => Array.from(
  { length: Math.ceil(graph.edges.length / 100) },
  (_, index) => [graph, graph.edges.slice(index * 100, (index + 1) * 100)] as const,
))

it.each(batches)('replays TLC graph edges in batch %# against the persistence implementation', async (graph, batch) => {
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
    const finalBefore = states.get(final.from)
    const finalAfter = states.get(final.to)
    if (finalBefore === undefined || finalAfter === undefined) throw new Error('Missing final edge state')
    const choices = final.action === 'Request'
      ? realms.map((_, i) => i).filter((i) => requestMatches(finalBefore, finalAfter, i))
      : [-1]
    if (choices.length === 0) throw new Error('No matching final request')
    for (const choice of choices) {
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
      await new Promise<void>((resolve, reject) => {
        type Step = { kind: 'Release' | 'WriteStart' | 'Close'; realm: Realm; generation: number }
        let generation = 0
        let index = 0
        let active = new Map<Realm, { finish: () => void; value: MultiplayerServerState }>()
        const calls: Array<[Realm, MultiplayerServerState]> = []
        const expected: Array<[Realm, number]> = []
        const resources = new WeakMap<object, number>()
        const recent: number[] = []
        const triggers = new Map<number, Step>()
        const steps = new Map<number, Step>()
        const writers = new Map<Realm, number>()
        const fail = (failure: unknown): void => { hook.disable(); reject(failure) }
        const hook = createHook({
          init(id, type, trigger, resource) {
            if (type !== 'PROMISE') return
            resources.set(resource, id)
            recent.push(id)
            const step = triggers.get(trigger)
            if (step !== undefined) steps.set(id, step)
          },
          before(id) {
            const step = steps.get(id)
            if (step?.kind === 'Close' && step.generation === generation) writers.delete(step.realm)
          },
          after(id) {
            const step = steps.get(id)
            if (step === undefined || step.generation !== generation) return
            steps.delete(id)
            try { advance(step) } catch (failure: unknown) { fail(failure) }
          },
        })
        const makePersistence = (initialStates: RealmStates) => {
          const ownGeneration = generation
          return createRealmPersistence(initialStates, (realm, saved) => {
            if (ownGeneration !== generation) return new Promise<void>(() => {})
            const wrapper = recent.at(-1)
            const writer = writers.get(realm) ?? recent.at(-2)
            if (wrapper === undefined || writer === undefined || wrapper === writer) throw new Error('Missing writer promise')
            writers.set(realm, writer)
            triggers.set(wrapper, { kind: 'WriteStart', realm, generation: ownGeneration })
            triggers.set(writer, { kind: 'Close', realm, generation: ownGeneration })
            const promise = new Promise<void>((finish) => {
              calls.push([realm, saved])
              active.set(realm, { value: saved, finish })
            })
            const write = resources.get(promise)
            if (write === undefined) throw new Error('Missing write promise')
            triggers.set(write, { kind: 'Release', realm, generation: ownGeneration })
            return promise
          }, fail)
        }
        let persistence: ReturnType<typeof makePersistence>
        const check = (edge: Edge, before: Model, after: Model): void => {
          for (const [i, realm] of realms.entries()) {
            if (before.writing[i] === idle && after.writing[i] !== idle) expected.push([realm, after.writing[i] ?? idle])
          }
          const trace = JSON.stringify({ edge, path })
          expect(realms.map((realm) => comparable(disk[realm])), trace).toEqual(after.disk.map((sequence) => comparable(snapshot(sequence))))
          expect(calls.map(([realm, state]) => [realm, comparable(state)]), trace).toEqual(expected.map(([realm, sequence]) => [realm, comparable(snapshot(sequence))]))
        }
        const advance = (observed?: Step): void => {
          let continuation = observed
          while (index < path.length) {
            const edge = path[index]
            if (edge === undefined) throw new Error('Missing path edge')
            const before = states.get(edge.from)
            const after = states.get(edge.to)
            if (before === undefined || after === undefined) throw new Error('Missing edge state')
            const action = edge.action.split(/[ (]/)[0]
            if (action === 'Release' || action === 'WriteStart') {
              if (continuation === undefined) return
              const expectedKind = continuation.kind === 'Close' ? 'WriteStart' : continuation.kind
              const realmIndex = realms.indexOf(continuation.realm)
              const queueHead = before.queue[0]
              const expectedHead = realmIndex + (continuation.kind === 'Release' ? 1 : continuation.kind === 'WriteStart' ? 4 : 7)
              if (action !== expectedKind || queueHead !== expectedHead) throw new Error(`Unexpected promise continuation: ${JSON.stringify({ edge, continuation, queueHead, path })}`)
              continuation = undefined
            } else {
              if (continuation !== undefined) throw new Error('Unexpected promise continuation')
              if (action === 'Request') {
                const i = edge === final && choice >= 0
                  ? choice
                  : realms.findIndex((_, candidate) => requestMatches(before, after, candidate))
                const realm = realms[i]
                if (realm === undefined) throw new Error(`No matching request for ${edge.from} -> ${edge.to}`)
                persistence.request(realm, snapshot(before.live[i] ?? empty))
              } else if (action === 'WriteFinish') {
                const i = realms.findIndex((_, candidate) => !before.persisted[candidate] && after.persisted[candidate])
                const realm = realms[i]
                const write = realm === undefined ? undefined : active.get(realm)
                if (realm === undefined || write === undefined) throw new Error('Missing active write')
                disk[realm] = write.value
              } else if (action === 'Notify') {
                const i = realms.findIndex((_, candidate) => before.persisted[candidate] && !after.persisted[candidate])
                const realm = realms[i]
                const write = realm === undefined ? undefined : active.get(realm)
                if (realm === undefined || write === undefined) throw new Error('Missing persisted write')
                active.delete(realm)
                write.finish()
              } else if (action === 'Crash') {
                generation += 1
                active = new Map()
                writers.clear()
              } else if (action === 'Restart') {
                const resolved = resolvePlayerRealms(disk).states
                expect(realms.map((realm) => comparable(resolved[realm]))).toEqual(after.live.map((sequence) => comparable(snapshot(sequence))))
                persistence = makePersistence(resolved)
              } else if (action !== 'Move') {
                throw new Error(`Unknown TLC action ${edge.action}`)
              }
            }
            check(edge, before, after)
            index += 1
          }
          generation += 1
          hook.disable()
          resolve()
        }
        hook.enable()
        try { persistence = makePersistence(disk); advance() } catch (failure: unknown) { fail(failure) }
      })
    }
  }
})
