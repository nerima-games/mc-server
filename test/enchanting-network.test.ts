import type { WireText } from '@nerima-games/mx-multiplayer'
import { describe, expect, it } from 'vitest'

import { decodeEnchantingWireMessage } from '../apps/multiplayer-shared/enchanting-network'

const wire = (value: unknown): WireText => JSON.stringify(value) as WireText

const command = {
  _tag: 'EnchantingCommand',
  commandId: 'enchant-1',
  player: 'alice',
  world: 'world-1',
  expectedRevision: 4,
  slot: 5,
  offer: 1,
  at: { x: 0, y: 64, z: 1 },
  bookshelfCount: 8,
} as const

describe('enchanting wire codec', () => {
  it('decodes a valid command', () => {
    expect(decodeEnchantingWireMessage(wire(command))).toEqual(command)
  })

  it.each([
    ['invalid slot', { ...command, slot: 36 }],
    ['invalid offer', { ...command, offer: 3 }],
    ['extra command field', { ...command, extra: true }],
    ['missing position', { ...command, at: undefined }],
    ['extra position field', { ...command, at: { ...command.at, extra: 1 } }],
    ['invalid x type', { ...command, at: { ...command.at, x: '0' } }],
    ['invalid x', { ...command, at: { ...command.at, x: 0.5 } }],
    ['invalid y', { ...command, at: { ...command.at, y: '64' } }],
    ['fractional y', { ...command, at: { ...command.at, y: 64.5 } }],
    ['invalid z type', { ...command, at: { ...command.at, z: '1' } }],
    ['invalid z', { ...command, at: { ...command.at, z: 0.5 } }],
    ['invalid count type', { ...command, bookshelfCount: '8' }],
    ['fractional count', { ...command, bookshelfCount: 0.5 }],
    ['negative count', { ...command, bookshelfCount: -1 }],
    ['excessive count', { ...command, bookshelfCount: 16 }],
  ])('rejects %s', (_case, message) => {
    expect(decodeEnchantingWireMessage(wire(message))).toBeUndefined()
  })

  it.each([0, 15])('accepts bookshelf count boundary %i', (bookshelfCount) => {
    expect(decodeEnchantingWireMessage(wire({ ...command, bookshelfCount }))).toEqual({ ...command, bookshelfCount })
  })

  it('decodes rejected results for every protocol reason and rejects unknown reasons', () => {
    expect(decodeEnchantingWireMessage(wire({
      _tag: 'EnchantingCommandResult', commandId: 'enchant-1', accepted: true, revision: 5,
    }))).toEqual({ _tag: 'EnchantingCommandResult', commandId: 'enchant-1', accepted: true, revision: 5 })

    const reasons = [
      'stale-revision',
      'unauthorized-player',
      'wrong-world',
      'invalid-command',
      'no-item',
      'invalid-item',
      'incompatible-item',
      'conflicting-enchantment',
      'insufficient-level',
      'insufficient-lapis',
      'bookshelf-count-mismatch',
      'inventory-full',
    ] as const

    for (const reason of reasons) {
      expect(decodeEnchantingWireMessage(wire({
        _tag: 'EnchantingCommandResult', commandId: 'enchant-1', accepted: false, revision: 4, reason,
      }))).toEqual({
        _tag: 'EnchantingCommandResult', commandId: 'enchant-1', accepted: false, revision: 4, reason,
      })
    }
    expect(decodeEnchantingWireMessage(wire({
      _tag: 'EnchantingCommandResult', commandId: 'enchant-1', accepted: false, revision: 4, reason: 'server-error',
    }))).toBeUndefined()
    expect(decodeEnchantingWireMessage(wire({
      _tag: 'EnchantingCommandResult', commandId: 'enchant-1', accepted: false, revision: 4, reason: 'no-item', extra: true,
    }))).toBeUndefined()
    expect(decodeEnchantingWireMessage(wire({
      _tag: 'EnchantingCommandResult', commandId: '', accepted: true, revision: 5,
    }))).toBeUndefined()
    expect(decodeEnchantingWireMessage(wire({
      _tag: 'EnchantingCommandResult', commandId: 'enchant-1', accepted: true, revision: -1,
    }))).toBeUndefined()
  })

  it('decodes private enchantment deltas and rejects duplicate slots', () => {
    const delta = {
      _tag: 'PlayerEnchantmentsDelta', world: 'world-1', revision: 5, player: 'alice', seed: 43,
      items: [{
        slot: 5,
        item: {
          item: 'iron_boots', durability: { current: 195, max: 195 },
          enchantments: [{ id: 'protection', level: 2 }],
        },
      }],
    } as const
    expect(decodeEnchantingWireMessage(wire(delta))).toEqual(delta)
    expect(decodeEnchantingWireMessage(wire({ ...delta, items: [...delta.items, delta.items[0]] }))).toBeUndefined()
    expect(decodeEnchantingWireMessage(wire({ ...delta, items: null }))).toBeUndefined()
    expect(decodeEnchantingWireMessage(wire({ ...delta, items: Array.from({ length: 37 }, () => delta.items[0]) }))).toBeUndefined()
    expect(decodeEnchantingWireMessage(wire({
      ...delta,
      items: [{ slot: 5, item: { item: 'iron_boots', durability: null, enchantments: [{ id: 'unknown', level: 1 }] } }],
    }))).toBeUndefined()
    expect(decodeEnchantingWireMessage(wire({ ...delta, seed: 0xffff_ffff }))).toEqual({ ...delta, seed: 0xffff_ffff })
    expect(decodeEnchantingWireMessage(wire({ ...delta, seed: 0x1_0000_0000 }))).toBeUndefined()
  })

  it('rejects malformed and oversized frames', () => {
    expect(decodeEnchantingWireMessage('not-json' as WireText)).toBeUndefined()
    expect(decodeEnchantingWireMessage(wire(null))).toBeUndefined()
    expect(decodeEnchantingWireMessage('x'.repeat(32_769) as WireText)).toBeUndefined()
  })
})
