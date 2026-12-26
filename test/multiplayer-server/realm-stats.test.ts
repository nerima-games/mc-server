import { spawnSync } from 'node:child_process'

import { expect, it } from 'vitest'

const parse = (output: string) => spawnSync(process.execPath, [
  '--input-type=module', '-e',
  `import { distinctStates } from './scripts/formal/stats.mjs'; process.stdout.write(String(distinctStates(${JSON.stringify(output)})))`,
], { encoding: 'utf8' })

it('uses the completed TLC count instead of the first progress count', () => {
  const result = parse('Progress: 1000 states generated, 345 distinct states found, 0 states left on queue.\n2000 states generated, 1,234 distinct states found, 0 states left on queue.')
  expect(result.status).toBe(0)
  expect(result.stdout).toBe('1234')
})

it('rejects progress without a completed count', () => {
  const result = parse('Progress: 1000 states generated, 345 distinct states found, 200 states left on queue.')
  expect(result.status).not.toBe(0)
  expect(result.stderr).toContain('Missing completed TLC state count')
})
