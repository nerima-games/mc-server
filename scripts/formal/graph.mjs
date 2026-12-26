const tuple = (value) => {
  const match = /^<<\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*>>$/.exec(value)
  if (match === null) throw new Error(`Invalid realm tuple: ${value}`)
  return match.slice(1).map(Number)
}

const parseState = (label) => {
  const fields = Object.fromEntries(label.split('\n').map((line) => {
    const match = /^\/\\ (\w+) = (.*)$/.exec(line)
    if (match === null) throw new Error(`Invalid state field: ${line}`)
    return [match[1], match[2]]
  }))
  const result = {}
  for (const name of ['live', 'latest', 'pending', 'writing', 'arrived', 'departed', 'disk']) result[name] = tuple(fields[name])
  const queue = /^<<\s*(.*?)\s*>>$/.exec(fields.queue)
  if (queue === null) throw new Error(`Invalid microtask queue: ${fields.queue}`)
  result.queue = queue[1] === '' ? [] : queue[1].split(/\s*,\s*/).map((entry) => {
    if (!/^[1-6]$/.test(entry)) throw new Error(`Invalid queued microtask: ${entry}`)
    return Number(entry)
  })
  const busy = /^<<\s*(TRUE|FALSE)\s*,\s*(TRUE|FALSE)\s*,\s*(TRUE|FALSE)\s*>>$/.exec(fields.busy)
  if (busy === null) throw new Error(`Invalid busy tuple: ${fields.busy}`)
  result.busy = busy.slice(1).map((value) => value === 'TRUE')
  for (const name of ['moves', 'crashes', 'high']) {
    if (!/^\d+$/.test(fields[name])) throw new Error(`Invalid integer: ${name}`)
    result[name] = Number(fields[name])
  }
  for (const name of ['running', 'restarted']) {
    if (fields[name] !== 'TRUE' && fields[name] !== 'FALSE') throw new Error(`Invalid boolean: ${name}`)
    result[name] = fields[name] === 'TRUE'
  }
  if (Object.keys(fields).length !== Object.keys(result).length) throw new Error('Unexpected state fields')
  return result
}

export const parseGraph = (dot) => {
  const nodes = new Map()
  const edges = []
  let initial
  for (const line of dot.split('\n')) {
    const edge = /^\s*(-?\d+) -> (-?\d+) \[label="((?:\\.|[^"\\])*)"/.exec(line)
    if (edge !== null) {
      edges.push({ from: edge[1], to: edge[2], action: JSON.parse(`"${edge[3]}"`) })
      continue
    }
    const node = /^\s*(-?\d+) \[label="((?:\\.|[^"\\])*)"(.*)\]/.exec(line)
    if (node !== null) {
      if (nodes.has(node[1])) throw new Error(`Duplicate node ${node[1]}`)
      nodes.set(node[1], parseState(JSON.parse(`"${node[2]}"`)))
      if (/style\s*=\s*filled/.test(node[3])) {
        if (initial !== undefined) throw new Error('Multiple initial nodes')
        initial = node[1]
      }
      continue
    }
    if (/^\s*-?\d+\s*->/.test(line) || /^\s*-?\d+\s*\[label=/.test(line)) throw new Error(`Invalid graph line: ${line}`)
  }
  if (initial === undefined || nodes.size === 0 || edges.length === 0) throw new Error('Incomplete TLC graph')
  for (const edge of edges) {
    if (!nodes.has(edge.from) || !nodes.has(edge.to)) throw new Error('Graph edge has a missing node')
  }
  const orderedNodes = [...nodes].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([id, state]) => ({ id, state }))
  edges.sort((a, b) => a.from.localeCompare(b.from, 'en') || a.to.localeCompare(b.to, 'en') || a.action.localeCompare(b.action, 'en'))
  return `${JSON.stringify({ initial, nodes: orderedNodes, edges })}\n`
}
