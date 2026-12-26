import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { distinctStates } from './stats.mjs'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { parseGraph } from './graph.mjs'
import { requireInvariants } from './config.mjs'
import { spawnSync } from 'node:child_process'

const SUCCESS = 0
const INVARIANT_FAILURE = 12
const MAX_SECONDS = 300
const MILLISECONDS_PER_SECOND = 1000
const OUTPUT_LIMIT = 33554432
const JSON_SPACES = 2
const formal = fileURLToPath(new URL('../../formal/', import.meta.url))
const expected = JSON.parse(readFileSync(new URL('../../formal/expected.json', import.meta.url), 'utf8'))
for (const config of ['Realm.cfg', 'Graph.cfg', 'GraphReturn.cfg']) {
  requireInvariants(readFileSync(new URL(`../../formal/${config}`, import.meta.url), 'utf8'))
}
const started = Date.now()

const run = (config, seconds, extra = []) => {
  const result = spawnSync('timeout', [String(seconds), 'tlc', '-fp', '0', '-workers', '2', ...extra, '-config', config, 'Realm.tla'], {
    cwd: formal,
    encoding: 'utf8',
    maxBuffer: OUTPUT_LIMIT,
  })
  if (result.error) {
    throw result.error
  }
  return { output: `${result.stdout ?? ''}${result.stderr ?? ''}`, status: result.status }
}

const correct = run('Realm.cfg', MAX_SECONDS)
if (correct.status !== SUCCESS || !correct.output.includes('Model checking completed. No error has been found.') ||
    distinctStates(correct.output) !== expected.distinctStates) {
  throw new Error(`Realm.cfg failed (exit ${correct.status}):\n${correct.output}`)
}
process.stdout.write(`Realm.cfg: ${expected.distinctStates} distinct states in ${Date.now() - started} ms\n`)

const remaining = Math.floor((MAX_SECONDS * MILLISECONDS_PER_SECOND - (Date.now() - started)) / MILLISECONDS_PER_SECOND)
if (remaining <= SUCCESS) {
  throw new Error('Correct models exceeded 300 seconds')
}
mkdirSync(new URL('../../.reinloom/', import.meta.url), { recursive: true })
const graph = run('Graph.cfg', remaining, ['-dump', 'dot,actionlabels', '../.reinloom/realm.dot'])
if (graph.status !== SUCCESS || !graph.output.includes('Model checking completed. No error has been found.')) {
  throw new Error(`Graph.cfg failed (exit ${graph.status}):\n${graph.output}`)
}
const actualGraph = parseGraph(readFileSync(new URL('../../.reinloom/realm.dot', import.meta.url), 'utf8'))
const graphFile = new URL('../../formal/realm.graph.json', import.meta.url)
if (actualGraph !== readFileSync(graphFile, 'utf8')) {
  throw new Error('Committed realm graph is stale')
}
process.stdout.write(`Graph.cfg: graph checked in ${Date.now() - started} ms\n`)

const returnRemaining = Math.floor((MAX_SECONDS * MILLISECONDS_PER_SECOND - (Date.now() - started)) / MILLISECONDS_PER_SECOND)
if (returnRemaining <= SUCCESS) {
  throw new Error('Correct models exceeded 300 seconds')
}
const returnGraph = run('GraphReturn.cfg', returnRemaining, ['-dump', 'dot,actionlabels', '../.reinloom/realm-return.dot'])
if (returnGraph.status !== SUCCESS || !returnGraph.output.includes('Model checking completed. No error has been found.')) {
  throw new Error(`GraphReturn.cfg failed (exit ${returnGraph.status}):\n${returnGraph.output}`)
}
const actualReturnGraph = parseGraph(readFileSync(new URL('../../.reinloom/realm-return.dot', import.meta.url), 'utf8'))
const returnGraphFile = gunzipSync(readFileSync(new URL('../../formal/realm-return.graph.json.gz', import.meta.url))).toString('utf8')
if (actualReturnGraph !== returnGraphFile) {
  throw new Error('Committed return graph is stale')
}
process.stdout.write(`GraphReturn.cfg: graph checked in ${Date.now() - started} ms\n`)

for (const property of ['NeverLost', 'OneRealm', 'LatestWins', 'NoRollback']) {
  const result = run(`Break${property}.cfg`, MAX_SECONDS)
  if (result.status !== INVARIANT_FAILURE || !result.output.includes(`Invariant ${property} is violated`)) {
    throw new Error(`Break${property}.cfg failed (exit ${result.status}):\n${result.output}`)
  }
  process.stdout.write(`Break${property}.cfg: detected ${property}\n`)
}
writeFileSync(new URL('../../.reinloom/check-timing.json', import.meta.url), `${JSON.stringify({ elapsedMs: Date.now() - started }, null, JSON_SPACES)}\n`)
