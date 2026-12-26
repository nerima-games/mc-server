import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { parseGraph } from './graph.mjs'

const directory = fileURLToPath(new URL('../../formal/', import.meta.url))
const outputDirectory = new URL('../../.reinloom/', import.meta.url)
const deadline = Date.now() + 300_000
mkdirSync(outputDirectory, { recursive: true })

const run = (config, extra = []) => {
  const remaining = Math.floor((deadline - Date.now()) / 1000)
  if (remaining < 1) throw new Error('Correct models exceeded 300 seconds')
  const result = spawnSync('timeout', [String(remaining), 'tlc', '-fp', '0', '-workers', '2', ...extra, '-config', config, 'Realm.tla'], {
    cwd: directory, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  })
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  process.stdout.write(output)
  if (result.error) throw result.error
  if (result.status !== 0 || !output.includes('Model checking completed. No error has been found.')) {
    throw new Error(`${config} failed with exit ${result.status}`)
  }
  return output
}

const result = run('Realm.cfg')
const count = /([\d,]+) distinct states found/.exec(result)
if (count === null) throw new Error('Missing state count')
writeFileSync(new URL('expected.json', outputDirectory), `${JSON.stringify({ distinctStates: Number(count[1].replaceAll(',', '')) }, null, 2)}\n`)
run('Graph.cfg', ['-dump', 'dot,actionlabels', '../.reinloom/realm.dot'])
writeFileSync(new URL('realm.graph.json', outputDirectory), parseGraph(readFileSync(new URL('realm.dot', outputDirectory), 'utf8')))
