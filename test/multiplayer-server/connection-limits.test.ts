import { EventEmitter } from 'node:events'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { createConnectionLimits } from '../../apps/multiplayer-server/connection-limits'

class Socket extends EventEmitter {
  readonly ping = vi.fn()
  readonly terminate = vi.fn(() => { this.emit('close') })
}

afterEach(() => { vi.useRealTimers() })

describe('connection limits', () => {
  it('admits 64 pending sockets and refuses the next until one closes', () => {
    vi.useFakeTimers()
    const limits = createConnectionLimits()
    const sockets = Array.from({ length: 64 }, () => new Socket())
    for (const socket of sockets) {
      expect(limits.canUpgrade()).toBe(true)
      limits.track(socket)
    }
    expect(limits.canUpgrade()).toBe(false)
    sockets[0]?.emit('close')
    expect(limits.canUpgrade()).toBe(true)
    for (const socket of sockets) socket.emit('close')
  })

  it('admits 256 authenticated sockets and refuses the next until one closes', () => {
    vi.useFakeTimers()
    const limits = createConnectionLimits()
    const sockets = Array.from({ length: 256 }, () => new Socket())
    for (const socket of sockets) {
      expect(limits.canUpgrade()).toBe(true)
      limits.track(socket)()
    }
    expect(limits.canUpgrade()).toBe(false)
    sockets[0]?.emit('close')
    expect(limits.canUpgrade()).toBe(true)
    for (const socket of sockets) socket.emit('close')
  })

  it('reserves at most 30 registrations per minute including in-flight registrations', () => {
    vi.useFakeTimers()
    const limits = createConnectionLimits()
    const reservations = Array.from({ length: 30 }, () => limits.reserveRegistration())
    expect(reservations.every((reservation) => reservation !== undefined)).toBe(true)
    expect(limits.reserveRegistration()).toBeUndefined()
    for (const reservation of reservations) reservation?.(true)
    expect(limits.reserveRegistration()).toBeUndefined()
    vi.advanceTimersByTime(60_000)
    expect(limits.reserveRegistration()).toBeDefined()
  })

  it('closes an unauthenticated socket at 10 seconds', () => {
    vi.useFakeTimers()
    const limits = createConnectionLimits()
    const socket = new Socket()
    limits.track(socket)
    vi.advanceTimersByTime(9_999)
    expect(socket.terminate).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(socket.terminate).toHaveBeenCalledOnce()
    expect(limits.canUpgrade()).toBe(true)
  })

  it('terminates a missing pong at the next ping while retaining a responsive socket', () => {
    vi.useFakeTimers()
    const limits = createConnectionLimits()
    const quiet = new Socket()
    const responsive = new Socket()
    limits.track(quiet)()
    limits.track(responsive)()
    vi.advanceTimersByTime(30_000)
    expect(quiet.ping).toHaveBeenCalledOnce()
    expect(responsive.ping).toHaveBeenCalledOnce()
    responsive.emit('pong')
    vi.advanceTimersByTime(30_000)
    expect(quiet.terminate).toHaveBeenCalledOnce()
    expect(responsive.terminate).not.toHaveBeenCalled()
    expect(responsive.ping).toHaveBeenCalledTimes(2)
    responsive.emit('close')
  })
})
