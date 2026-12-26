import { fileURLToPath } from 'node:url'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

import { parseGraph } from './graph.mjs'

const SUCCESS = 0
const MAX_MILLISECONDS = 300000
const MILLISECONDS_PER_SECOND = 1000
const OUTPUT_LIMIT = 33554432
const JSON_SPACES = 2
const directory = fileURLToPath(new URL('../../formal/', import.meta.url))
const outputDirectory = new URL('../../.reinloom/', import.meta.url)
const deadline = Date.now() + MAX_MILLISECONDS
mkdirSync(outputDirectory, { recursive: true })

const run = (config, extra = []) => {
  const remaining = Math.floor((deadline - Date.now()) / MILLISECONDS_PER_SECOND)
  if (remaining <= SUCCESS) {
    throw new Error('Correct models exceeded 300 seconds')
  }
  const result = spawnSync('timeout', [String(remaining), 'tlc', '-fp', '0', '-workers', '2', ...extra, '-config', config, 'Realm.tla'], {
    cwd: directory, encoding: 'utf8', maxBuffer: OUTPUT_LIMIT,
  })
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

const started = Date.now()
const result = run('Realm.cfg')
const mainMs = Date.now() - started
const count = /(?<count>[\d,]+) distinct states found/.exec(result)?.groups?.count
if (typeof count !== 'string') {
  throw new Error('Missing state count')
}
writeFileSync(new URL('expected.json', outputDirectory), `${JSON.stringify({ distinctStates: Number(count.replaceAll(',', '')) }, null, JSON_SPACES)}\n`)
run('Graph.cfg', ['-dump', 'dot,actionlabels', '../.reinloom/realm.dot'])
const graphMs = Date.now() - started - mainMs
writeFileSync(new URL('realm.graph.json', outputDirectory), parseGraph(readFileSync(new URL('realm.dot', outputDirectory), 'utf8')))
writeFileSync(new URL('timing.json', outputDirectory), `${JSON.stringify({ graphMs, mainMs }, null, JSON_SPACES)}\n`)
