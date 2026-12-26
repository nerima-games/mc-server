import { spawnSync } from 'node:child_process'

import { expect, it } from 'vitest'

const check = (config: string) => spawnSync(process.execPath, [
  '--input-type=module', '-e',
  `import { requireInvariants } from './scripts/formal/config.mjs'; requireInvariants(${JSON.stringify(config)})`,
], { encoding: 'utf8' })

const properties = ['NeverLost', 'OneRealm', 'LatestWins', 'NoRollback']

it('requires all model invariants', () => {
  expect(check(`INVARIANTS ${properties.join(' ')}\n`).status).toBe(0)
  for (const missing of properties) {
    const config = `INVARIANTS ${properties.filter((property) => property !== missing).join(' ')}\n`
    const result = check(config)
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain(`Missing invariant: ${missing}`)
  }
  expect(check('CHECK_DEADLOCK FALSE\n').status).not.toBe(0)
  expect(check('(*\nINVARIANTS NeverLost OneRealm LatestWins NoRollback\n*)\n').status).not.toBe(0)
  expect(check('\\* INVARIANTS NeverLost OneRealm LatestWins NoRollback\n').status).not.toBe(0)
})
