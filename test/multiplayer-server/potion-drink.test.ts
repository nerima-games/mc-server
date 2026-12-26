import { describe, expect, it } from 'vitest'
import { type StatusEffectApplication } from '@nerima-games/mx-gameplay'
import { potionDrinkEffect } from '../../apps/multiplayer-server/potion-drink'

describe('held potion effects', () => {
  it.each<[string, StatusEffectApplication | null]>([
    ['water_bottle', null],
    ['awkward_potion', null],
    ['potion_of_swiftness', { type: 'speed', durationSecs: 180, amplifier: 0 }],
    ['potion_of_swiftness_ii', { type: 'speed', durationSecs: 90, amplifier: 1 }],
    ['potion_of_swiftness_long', { type: 'speed', durationSecs: 480, amplifier: 0 }],
    ['potion_of_poison', { type: 'poison', durationSecs: 45, amplifier: 0 }],
    ['potion_of_regeneration', { type: 'regeneration', durationSecs: 45, amplifier: 0 }],
    ['potion_of_healing', { type: 'instant_health', durationSecs: 0, amplifier: 0 }],
    ['potion_of_healing_ii', { type: 'instant_health', durationSecs: 0, amplifier: 1 }],
  ])('matches the single-player effect for %s', (item, effect) => {
    expect(potionDrinkEffect(item)).toEqual({ effect })
  })

  it('rejects non-potion items', () => {
    expect(potionDrinkEffect('stone')).toBeUndefined()
  })
})
