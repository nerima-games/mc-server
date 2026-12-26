import { type StatusEffectApplication } from '@nerima-games/mx-gameplay'

export const potionDrinkEffect = (item: string): { readonly effect: StatusEffectApplication | null } | undefined => {
  switch (item) {
    case 'water_bottle':
    case 'awkward_potion':
      return { effect: null }
    case 'potion_of_swiftness':
      return { effect: { type: 'speed', durationSecs: 180, amplifier: 0 } }
    case 'potion_of_swiftness_ii':
      return { effect: { type: 'speed', durationSecs: 90, amplifier: 1 } }
    case 'potion_of_swiftness_long':
      return { effect: { type: 'speed', durationSecs: 480, amplifier: 0 } }
    case 'potion_of_poison':
      return { effect: { type: 'poison', durationSecs: 45, amplifier: 0 } }
    case 'potion_of_regeneration':
      return { effect: { type: 'regeneration', durationSecs: 45, amplifier: 0 } }
    case 'potion_of_healing':
      return { effect: { type: 'instant_health', durationSecs: 0, amplifier: 0 } }
    case 'potion_of_healing_ii':
      return { effect: { type: 'instant_health', durationSecs: 0, amplifier: 1 } }
    default:
      return undefined
  }
}
