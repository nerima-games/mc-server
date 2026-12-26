import type { ItemType, SimulationTick } from '@nerima-games/mc-kernel'
import { meleeAttackCooldownForItem, meleeDamageForItem, meleeDamageWithEnchantments, type EnchantedItem } from '@nerima-games/mx-gameplay'
import { Result } from 'effect'

const UNDEAD_KINDS: ReadonlySet<string> = new Set([
  'bogged', 'drowned', 'husk', 'phantom', 'skeleton', 'skeleton_horse', 'stray', 'wither',
  'wither_skeleton', 'zoglin', 'zombie', 'zombie_horse', 'zombie_villager', 'zombified_piglin',
])
const ARTHROPOD_KINDS: ReadonlySet<string> = new Set(['bee', 'cave_spider', 'endermite', 'silverfish', 'spider'])

/** The slowest weapon recharges in this time, so an older blow no longer matters. */
export const RECHARGED_TICKS = 25

export const ticksSinceMeleeAttack = (last: number | undefined, now: SimulationTick): number =>
  last === undefined ? RECHARGED_TICKS : now - last

export const mobMeleeDamage = (blow: Readonly<{
  held: ItemType | null
  enchantments: EnchantedItem['enchantments']
  mobKind: string
  ticksSinceLastAttack: number
  damageBonus: number
}>): number => {
  const target = UNDEAD_KINDS.has(blow.mobKind) ? 'undead' : ARTHROPOD_KINDS.has(blow.mobKind) ? 'arthropod' : 'other'
  // The item is a known type and the tick count a non-negative integer.
  const recharge = Result.getOrThrow(meleeAttackCooldownForItem(blow.held, blow.ticksSinceLastAttack)).damageMultiplier
  return Math.max(0, Result.getOrThrow(meleeDamageForItem(blow.held)) * recharge
    + meleeDamageWithEnchantments(0, blow.enchantments, target) + blow.damageBonus)
}
