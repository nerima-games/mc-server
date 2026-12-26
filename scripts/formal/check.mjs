import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const formal = fileURLToPath(new URL('../../formal/', import.meta.url))
const expected = JSON.parse(readFileSync(new URL('../../formal/expected.json', import.meta.url), 'utf8'))
const started = Date.now()

const run = (config, seconds) => {
  const result = spawnSync('timeout', [String(seconds), 'tlc', '-workers', '2', '-config', config, 'Realm.tla'], {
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

for (const property of ['NeverLost', 'OneRealm', 'LatestWins', 'NoRollback']) {
  const result = run(`Break${property}.cfg`, 300)
  if (result.status !== 12 || !result.output.includes(`Invariant ${property} is violated`)) {
    throw new Error(`Break${property}.cfg failed (exit ${result.status}):\n${result.output}`)
  }
  console.log(`Break${property}.cfg: detected ${property}`)
}
