import { homedir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { resolveMultiplayerRuntimeOptions } from '../../apps/multiplayer-server/main'

describe('state file options', () => {
  it('prefers the CLI option over the environment and the environment over the default', () => {
    expect(resolveMultiplayerRuntimeOptions(
      ['--state-file', 'cli.json'], { MULTIPLAYER_STATE_FILE: 'env.json' },
    ).stateFile).toBe('cli.json')
    expect(resolveMultiplayerRuntimeOptions([], { MULTIPLAYER_STATE_FILE: 'env.json' }).stateFile).toBe('env.json')
  })

  it.each([
    ['darwin', {}, join(homedir(), 'Library', 'Application Support', 'mc-server', 'state.json')],
    ['win32', { LOCALAPPDATA: '/local-app-data' }, join('/local-app-data', 'mc-server', 'state.json')],
    ['win32', {}, join(homedir(), 'AppData', 'Local', 'mc-server', 'state.json')],
    ['win32', { LOCALAPPDATA: '' }, join(homedir(), 'AppData', 'Local', 'mc-server', 'state.json')],
    ['linux', { XDG_STATE_HOME: '/state-home' }, join('/state-home', 'mc-server', 'state.json')],
    ['linux', {}, join(homedir(), '.local', 'state', 'mc-server', 'state.json')],
    ['linux', { XDG_STATE_HOME: '' }, join(homedir(), '.local', 'state', 'mc-server', 'state.json')],
    ['linux', { XDG_STATE_HOME: 'relative' }, join(homedir(), '.local', 'state', 'mc-server', 'state.json')],
  ])('uses the %s default for %o', (platform, environment, expected) => {
    const original = Object.getOwnPropertyDescriptor(process, 'platform')
    Object.defineProperty(process, 'platform', { value: platform, configurable: true })
    try {
      expect(resolveMultiplayerRuntimeOptions([], environment).stateFile).toBe(expected)
    } finally {
      if (original !== undefined) Object.defineProperty(process, 'platform', original)
    }
  })
})
