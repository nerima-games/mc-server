const required = ['NeverLost', 'OneRealm', 'LatestWins', 'NoRollback']

export const requireInvariants = (config) => {
  if (config.includes('(*') || config.includes('*)')) {
    throw new Error('Block comments are not supported in model configs')
  }
  const uncommented = config.replace(/\\\*[^\r\n]*/g, '')
  const match = /^\s*INVARIANTS\s+(?<names>[^\r\n]+)/m.exec(uncommented)
  const declared = new Set((match?.groups?.names ?? '').trim().split(/\s+/))
  for (const name of required) {
    if (!declared.has(name)) {
      throw new Error(`Missing invariant: ${name}`)
    }
  }
}
