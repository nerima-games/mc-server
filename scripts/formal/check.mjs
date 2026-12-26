import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { parseGraph } from './graph.mjs'

const formal = fileURLToPath(new URL('../../formal/', import.meta.url))
const expected = JSON.parse(readFileSync(new URL('../../formal/expected.json', import.meta.url), 'utf8'))
const started = Date.now()

const run = (config, seconds, extra = []) => {
  const result = spawnSync('timeout', [String(seconds), 'tlc', '-fp', '0', '-workers', '2', ...extra, '-config', config, 'Realm.tla'], {
    cwd: formal,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  })
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  if (result.error) throw result.error
  return { status: result.status, output }
}

const correct = run('Realm.cfg', 300)
const count = correct.output.match(/([\d,]+) distinct states found/)
if (correct.status !== 0 || !correct.output.includes('Model checking completed. No error has been found.') ||
    count === null || Number(count[1].replaceAll(',', '')) !== expected.distinctStates) {
  throw new Error(`Realm.cfg failed (exit ${correct.status}):\n${correct.output}`)
}
console.log(`Realm.cfg: ${expected.distinctStates} distinct states in ${Date.now() - started} ms`)

const remaining = Math.floor((300_000 - (Date.now() - started)) / 1000)
if (remaining < 1) throw new Error('Correct models exceeded 300 seconds')
mkdirSync(new URL('../../.reinloom/', import.meta.url), { recursive: true })
const graph = run('Graph.cfg', remaining, ['-dump', 'dot,actionlabels', '../.reinloom/realm.dot'])
if (graph.status !== 0 || !graph.output.includes('Model checking completed. No error has been found.')) {
  throw new Error(`Graph.cfg failed (exit ${graph.status}):\n${graph.output}`)
}
const actualGraph = parseGraph(readFileSync(new URL('../../.reinloom/realm.dot', import.meta.url), 'utf8'))
const graphFile = new URL('../../formal/realm.graph.json', import.meta.url)
if (process.argv.includes('--write-graph')) writeFileSync(graphFile, actualGraph)
else if (actualGraph !== readFileSync(graphFile, 'utf8')) throw new Error('Committed realm graph is stale')
console.log(`Graph.cfg: graph checked in ${Date.now() - started} ms`)

for (const property of ['NeverLost', 'OneRealm', 'LatestWins', 'NoRollback']) {
  const result = run(`Break${property}.cfg`, 300)
  if (result.status !== 12 || !result.output.includes(`Invariant ${property} is violated`)) {
    throw new Error(`Break${property}.cfg failed (exit ${result.status}):\n${result.output}`)
  }
  console.log(`Break${property}.cfg: detected ${property}`)
}
