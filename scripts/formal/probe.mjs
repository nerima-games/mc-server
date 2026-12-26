import { distinctStates } from './stats.mjs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { parseGraph } from './graph.mjs'
import { spawnSync } from 'node:child_process'

const SUCCESS = 0
const MAX_MILLISECONDS = 300000
const MILLISECONDS_PER_SECOND = 1000
const OUTPUT_LIMIT = 33554432
const JSON_SPACES = 2
const directory = fileURLToPath(new URL('../../formal/', import.meta.url))
const outputDirectory = new URL('../../.reinloom/', import.meta.url)
const deadline = Date.now() + MAX_MILLISECONDS
mkdirSync(outputDirectory, { recursive: true })

const outputOf = (result, config) => {
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  process.stdout.write(output)
  if (result.error) {
    throw result.error
  }
  if (result.status !== SUCCESS || !output.includes('Model checking completed. No error has been found.')) {
    throw new Error(`${config} failed with exit ${result.status}`)
  }
  return output
}

const run = (config, extra = []) => {
  const remaining = Math.floor((deadline - Date.now()) / MILLISECONDS_PER_SECOND)
  if (remaining <= SUCCESS) {
    throw new Error('Correct models exceeded 300 seconds')
  }
  const result = spawnSync('timeout', [String(remaining), 'tlc', '-fp', '0', '-workers', '2', ...extra, '-config', config, 'Realm.tla'], {
    cwd: directory, encoding: 'utf8', maxBuffer: OUTPUT_LIMIT,
  })
  return outputOf(result, config)
}

const started = Date.now()
const result = run('Realm.cfg')
const mainMs = Date.now() - started
writeFileSync(new URL('expected.json', outputDirectory), `${JSON.stringify({ distinctStates: distinctStates(result) }, null, JSON_SPACES)}\n`)
run('Graph.cfg', ['-dump', 'dot,actionlabels', '../.reinloom/realm.dot'])
const graphMs = Date.now() - started - mainMs
writeFileSync(new URL('realm.graph.json', outputDirectory), parseGraph(readFileSync(new URL('realm.dot', outputDirectory), 'utf8')))
run('GraphReturn.cfg', ['-dump', 'dot,actionlabels', '../.reinloom/realm-return.dot'])
writeFileSync(new URL('realm-return.graph.json.gz', outputDirectory), gzipSync(parseGraph(readFileSync(new URL('realm-return.dot', outputDirectory), 'utf8'))))
writeFileSync(new URL('timing.json', outputDirectory), `${JSON.stringify({ graphMs, mainMs }, null, JSON_SPACES)}\n`)
