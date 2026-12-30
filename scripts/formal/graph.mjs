const EMPTY = -1
const IDLE = -2
const NONE = 0

const groups = (pattern, text) => {
  const match = pattern.exec(text)
  if (!match?.groups) {
    throw new Error(`Invalid graph value: ${text}`)
  }
  return match.groups
}

const tuple = (text, missing) => {
  const parsed = groups(/^<<\s*(?<first>-?\d+)\s*,\s*(?<second>-?\d+)\s*>>$/, text)
  return [Number(parsed.first), Number(parsed.second), missing]
}

const field = (line) => {
  const parsed = groups(/^\/\\ (?<name>\w+) = (?<value>.*)$/, line)
  return [parsed.name, parsed.value]
}

const parseQueue = (text) => {
  const parsed = groups(/^<<\s*(?<value>.*?)\s*>>$/, text)
  if (parsed.value === '') {
    return []
  }
  return parsed.value.split(/\s*,\s*/).map((entry) => {
    if (!/^[1-9]$/.test(entry)) {
      throw new Error(`Invalid queued microtask: ${entry}`)
    }
    return Number(entry)
  })
}

const parseBool = (text) => {
  if (text !== 'TRUE' && text !== 'FALSE') {
    throw new Error(`Invalid boolean: ${text}`)
  }
  return text === 'TRUE'
}

const parseBusy = (text) => {
  const parsed = groups(/^<<\s*(?<first>TRUE|FALSE)\s*,\s*(?<second>TRUE|FALSE)\s*>>$/, text)
  return [parseBool(parsed.first), parseBool(parsed.second), false]
}

const addTuples = (result, fields) => {
  for (const name of ['live', 'latest', 'departed', 'disk']) {
    result[name] = tuple(fields[name], EMPTY)
  }
  for (const name of ['pending', 'writing', 'arrived']) {
    result[name] = tuple(fields[name], IDLE)
  }
}

const addScalars = (result, fields) => {
  for (const name of ['moves', 'crashes', 'high']) {
    if (!/^\d+$/.test(fields[name])) {
      throw new Error(`Invalid integer: ${name}`)
    }
    result[name] = Number(fields[name])
  }
  for (const name of ['running', 'restarted']) {
    result[name] = parseBool(fields[name])
  }
}

const parseState = (label) => {
  const fields = Object.fromEntries(label.split('\n').map(field))
  const result = { busy: parseBusy(fields.busy), persisted: parseBusy(fields.persisted), queue: parseQueue(fields.queue) }
  addTuples(result, fields)
  addScalars(result, fields)
  if (Object.keys(fields).length !== Object.keys(result).length) {
    throw new Error('Unexpected state fields')
  }
  return result
}

const addNode = (node, nodes) => {
  if (nodes.has(node.id)) {
    throw new Error(`Duplicate node ${node.id}`)
  }
  nodes.set(node.id, parseState(JSON.parse(`"${node.label}"`)))
  if (/style\s*=\s*filled/.test(node.options)) {
    return node.id
  }
  return null
}

const parseLine = (line, nodes, edges) => {
  const edge = /^\s*(?<from>-?\d+) -> (?<to>-?\d+) \[label="(?<action>(?:\\.|[^"\\])*)"/.exec(line)?.groups
  if (edge) {
    edges.push({ action: JSON.parse(`"${edge.action}"`), from: edge.from, to: edge.to })
    return null
  }
  const node = /^\s*(?<id>-?\d+) \[label="(?<label>(?:\\.|[^"\\])*)"(?<options>.*)\]/.exec(line)?.groups
  if (node) {
    return addNode(node, nodes)
  }
  if (/^\s*-?\d+\s*->/.test(line) || /^\s*-?\d+\s*\[label=/.test(line)) {
    throw new Error(`Invalid graph line: ${line}`)
  }
  return null
}

const validate = (initial, nodes, edges) => {
  if (initial === null || nodes.size === NONE || edges.length === NONE) {
    throw new Error('Incomplete TLC graph')
  }
  for (const edge of edges) {
    if (!nodes.has(edge.from) || !nodes.has(edge.to)) {
      throw new Error('Graph edge has a missing node')
    }
  }
}

const selectInitial = (initial, candidate) => {
  if (candidate === null) {
    return initial
  }
  if (initial !== null) {
    throw new Error('Multiple initial nodes')
  }
  return candidate
}

const serialize = (initial, nodes, edges) => {
  const orderedNodes = [...nodes].sort(([left], [right]) => left.localeCompare(right, 'en')).map(([id, state]) => [id, [
    state.live, state.latest, state.pending, state.writing, state.arrived, state.departed, state.disk,
    state.busy, state.queue, state.persisted, state.moves, state.crashes, state.high, state.running, state.restarted,
  ]])
  edges.sort((left, right) => left.from.localeCompare(right.from, 'en') || left.to.localeCompare(right.to, 'en') || left.action.localeCompare(right.action, 'en'))
  const orderedEdges = edges.map(({ action, from, to }) => [from, to, action])
  return `${JSON.stringify({ edges: orderedEdges, initial, nodes: orderedNodes })}\n`
}

export const parseGraph = (dot) => {
  const nodes = new Map()
  const edges = []
  let initial = null
  for (const line of dot.split('\n')) {
    initial = selectInitial(initial, parseLine(line, nodes, edges))
  }
  validate(initial, nodes, edges)
  return serialize(initial, nodes, edges)
}
