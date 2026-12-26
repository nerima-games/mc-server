import { readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const FAILURE = 1
const UNIQUE_PARTS = 2
const OUTPUT_LIMIT = 4194304
const root = fileURLToPath(new URL('../../', import.meta.url))
const implementation = readFileSync(new URL('../../apps/multiplayer-server/realm-persistence.ts', import.meta.url), 'utf8')
const test = readFileSync(new URL('../../test/multiplayer-server/realm-model.test.ts', import.meta.url), 'utf8')
const graphTest = readFileSync(new URL('../../test/multiplayer-server/realm-graph.test.ts', import.meta.url), 'utf8')
const mutantPath = new URL('../../test/multiplayer-server/realm-mutant-generated.ts', import.meta.url)
const testPath = new URL('../../test/multiplayer-server/realm-mutant-generated.test.ts', import.meta.url)
const graphTestPath = new URL('../../test/multiplayer-server/realm-graph-mutant-generated.test.ts', import.meta.url)
const cases = [
  ['NeverLost', 'if (!present.has(player)) departed.set', 'if (false && !present.has(player)) departed.set'],
  ['OneRealm', 'latest.get(player)?.realm !== realm', 'false'],
  ['LatestWins', 'sequence > known.sequence', 'sequence < known.sequence'],
  ['NoRollback', 'sequence > known.sequence', 'sequence < known.sequence'],
  ['Return', 'for (const player of present.keys()) departed.delete(player)', 'for (const player of present.keys()) void player'],
]

const replaceOnce = (source, from, to) => {
  if (source.split(from).length !== UNIQUE_PARTS) {
    throw new Error(`Expected exactly one mutation site: ${from}`)
  }
  return source.replace(from, to)
}

const runTest = ({ file, name, property, selection }) => {
  const result = spawnSync('pnpm', ['exec', 'vitest', 'run', file, ...selection], {
    cwd: root, encoding: 'utf8', maxBuffer: OUTPUT_LIMIT,
  })
  if (result.error) {
    throw result.error
  }
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  if (result.status !== FAILURE || !output.includes(name) || !output.includes('AssertionError') || !/\d+ failed/.test(output)) {
    throw new Error(`${property} mutation was not detected by ${file} (exit ${result.status}):\n${output}`)
  }
}

const create = (path, content, generated) => {
  writeFileSync(path, content, { flag: 'wx' })
  generated.push(path)
}

for (const [property, from, to] of cases) {
  const generated = []
  try {
    const mutant = replaceOnce(replaceOnce(implementation, from, to), "'./latest-state-persistence.js'", "'../../apps/multiplayer-server/latest-state-persistence.js'")
    const mutantTest = replaceOnce(test, "'../../apps/multiplayer-server/realm-persistence'", "'./realm-mutant-generated'")
    const mutantGraphTest = replaceOnce(graphTest, "'../../apps/multiplayer-server/realm-persistence'", "'./realm-mutant-generated'")
    create(mutantPath, mutant, generated)
    create(testPath, mutantTest, generated)
    create(graphTestPath, mutantGraphTest, generated)
    if (property !== 'Return') {
      runTest({ file: 'test/multiplayer-server/realm-mutant-generated.test.ts', name: `${property}:`, property, selection: ['-t', `${property}:`] })
    }
    runTest({ file: 'test/multiplayer-server/realm-graph-mutant-generated.test.ts', name: 'replays TLC graph edges', property, selection: [] })
    process.stdout.write(`${property}: implementation mutation detected (exit 1)\n`)
  } finally {
    for (const path of generated.reverse()) {
      unlinkSync(path)
    }
  }
}
