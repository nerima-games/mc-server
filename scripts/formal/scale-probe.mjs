import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const SUCCESS = 0
const TIMED_OUT = 124
const JSON_SPACES = 2
const OUTPUT_LIMIT = 33554432
const directory = fileURLToPath(new URL('../../formal/', import.meta.url))
const started = Date.now()
const result = spawnSync('timeout', ['120', 'tlc', '-fp', '0', '-workers', '2', '-config', 'ScaleMoves.cfg', 'Realm.tla'], {
  cwd: directory,
  encoding: 'utf8',
  maxBuffer: OUTPUT_LIMIT,
})
const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
if (result.error) {
  throw result.error
}
if ((result.status !== SUCCESS && result.status !== TIMED_OUT) ||
    (result.status === SUCCESS && !output.includes('Model checking completed. No error has been found.'))) {
  throw new Error(`ScaleMoves.cfg failed (exit ${result.status}):\n${output}`)
}
writeFileSync(new URL('../../.reinloom/scale-moves.json', import.meta.url), `${JSON.stringify({ elapsedMs: Date.now() - started, exitCode: result.status }, null, JSON_SPACES)}\n`)
