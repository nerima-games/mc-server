import { readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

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
]

const replaceOnce = (source, from, to) => {
  if (source.split(from).length !== 2) throw new Error(`Expected exactly one mutation site: ${from}`)
  return source.replace(from, to)
}

for (const [property, from, to] of cases) {
  let mutantCreated = false
  let testCreated = false
  let graphTestCreated = false
  try {
    const mutant = replaceOnce(replaceOnce(implementation, from, to), "'./latest-state-persistence.js'", "'../../apps/multiplayer-server/latest-state-persistence.js'")
    const mutantTest = replaceOnce(test, "'../../apps/multiplayer-server/realm-persistence'", "'./realm-mutant-generated'")
    const mutantGraphTest = replaceOnce(graphTest, "'../../apps/multiplayer-server/realm-persistence'", "'./realm-mutant-generated'")
    writeFileSync(mutantPath, mutant, { flag: 'wx' })
    mutantCreated = true
    writeFileSync(testPath, mutantTest, { flag: 'wx' })
    testCreated = true
    writeFileSync(graphTestPath, mutantGraphTest, { flag: 'wx' })
    graphTestCreated = true
    for (const [file, name, selection] of [
      ['test/multiplayer-server/realm-mutant-generated.test.ts', `${property}:`, ['-t', `${property}:`]],
      ['test/multiplayer-server/realm-graph-mutant-generated.test.ts', 'replays every TLC graph edge', []],
    ]) {
      const result = spawnSync('pnpm', ['exec', 'vitest', 'run', file, ...selection], {
        cwd: root, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024,
      })
      const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
      if (result.error) throw result.error
      if (result.status !== 1 || !output.includes(name) || !output.includes('AssertionError') || !/1 failed/.test(output)) {
        throw new Error(`${property} mutation was not detected by ${file} (exit ${result.status}):\n${output}`)
      }
    }
    console.log(`${property}: property and graph tests detected the implementation mutation (exit 1)`)
  } finally {
    if (graphTestCreated) unlinkSync(graphTestPath)
    if (testCreated) unlinkSync(testPath)
    if (mutantCreated) unlinkSync(mutantPath)
  }
}
