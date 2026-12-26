export const distinctStates = (output) => {
  const count = /^[\d,]+ states generated, (?<distinct>[\d,]+) distinct states found, 0 states left on queue\.$/m.exec(output)?.groups?.distinct
  if (typeof count !== 'string') {
    throw new Error('Missing completed TLC state count')
  }
  return Number(count.replaceAll(',', ''))
}
