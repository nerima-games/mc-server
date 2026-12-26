import { performance } from 'node:perf_hooks'

interface LimitedSocket {
  readonly terminate: () => void
  readonly ping: () => void
  readonly on: (event: 'pong', listener: () => void) => unknown
  readonly once: (event: 'close', listener: () => void) => unknown
}

interface ConnectionLimits {
  readonly canUpgrade: () => boolean
  readonly track: (socket: LimitedSocket) => () => void
  readonly reserveRegistration: () => ((registered: boolean) => void) | undefined
}

export const MAX_CONNECTIONS = 256
export const MAX_PENDING_CONNECTIONS = 64
const MAX_PLAYER_LENGTH = 64
export const MAX_REGISTRATIONS = 30
const REGISTRATION_WINDOW_MS = 60_000
const AUTHENTICATION_TIMEOUT_MS = 10_000
const PING_INTERVAL_MS = 30_000

export const exceedsPlayerLength = (value: string): boolean => {
  const characters = value[Symbol.iterator]()
  let count = 0
  while (characters.next().done !== true) {
    count += 1
    if (count > MAX_PLAYER_LENGTH) return true
  }
  return false
}

export const parseUpgradePath = (target: string | undefined): string | undefined => {
  if (target === undefined) return undefined
  try {
    return new URL(target, 'http://localhost').pathname
  } catch {
    return undefined
  }
}

export const createConnectionLimits = (readTime: () => number = () => performance.now()): ConnectionLimits => {
  const connections = new Set<LimitedSocket>()
  const pending = new Set<LimitedSocket>()
  const registrations: Array<number> = []
  let registrationsInFlight = 0

  const canUpgrade = (): boolean => connections.size < MAX_CONNECTIONS && pending.size < MAX_PENDING_CONNECTIONS

  const track = (socket: LimitedSocket): (() => void) => {
    connections.add(socket)
    pending.add(socket)
    let alive = true
    const deadline = setTimeout(() => socket.terminate(), AUTHENTICATION_TIMEOUT_MS)
    const heartbeat = setInterval(() => {
      if (!alive) {
        socket.terminate()
        return
      }
      alive = false
      socket.ping()
    }, PING_INTERVAL_MS)
    socket.on('pong', () => { alive = true })
    socket.once('close', () => {
      clearTimeout(deadline)
      clearInterval(heartbeat)
      connections.delete(socket)
      pending.delete(socket)
    })
    return () => {
      clearTimeout(deadline)
      pending.delete(socket)
    }
  }

  const reserveRegistration = (): ((registered: boolean) => void) | undefined => {
    const now = readTime()
    while (registrations.length > 0 && (registrations[0] ?? now) <= now - REGISTRATION_WINDOW_MS) registrations.shift()
    if (registrations.length + registrationsInFlight >= MAX_REGISTRATIONS) return undefined
    registrationsInFlight += 1
    return (registered) => {
      registrationsInFlight -= 1
      if (registered) registrations.push(readTime())
    }
  }

  return { canUpgrade, track, reserveRegistration }
}
