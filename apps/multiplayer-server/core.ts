import {
  HungerAuthority,
  EntityId,
  decodeFrame,
  createReplicatedOwnerRegistry,
  type ProtocolError,
  encodeFrame,
  type AuthoritativeCommand,
  type AuthoritativeCommandResult,
  type AuthoritativeDelta,
  type AuthoritativeEntityState,
  type AuthoritativeSnapshot,
  type BlockMutationRejected,
  type BlockPos,
  type CommandId,
  type CommandRejectionReason,
  type EndPortalUseCommand,
  type NetherPortalUseCommand,
  type NetworkMessage,
  type Orientation,
  type PlayerId,
  type PlayerSnapshot,
  type WireText,
  type WorldId,
  type WorldSnapshot,
  type ReplicatedWorldSnapshot,
  type ContainerKind,
  type HungerActivity,
  SurvivalAuthority,
  type SurvivalEvent,
} from '@nerima-games/mx-multiplayer'
import { itemStackFromUnknown, maxStackCountForStack, BlockStateFacingSchema, type BlockStateFacing, itemStackEqualsIgnoringCount, AIR_BLOCK_ID, WorldWriteBatchSchema, BlockPositionSchema, EncodedBlockStateSchema, defaultBlockState, blockStateDefinitionOf, type EncodedBlockState, decodeBlockState, encodeBlockState, type BlockStateCodecFailure, type BlockStateValues, type WorldWriteBatch, type WorldWriteCommit, type WorldWriteConflict, type WorldWriteInvalidBatch, type WorldWriteChunkUnavailable, type WorldRevision, type DimensionRevision, WorldIdSchema, DimensionIdSchema, blockIdOf, blockPosition, blockTypeOfId, BlockAxis, BlockId, chunkCoordOfBlock, CHUNK_SIZE_XZ, resolvedBlockOfId, type ResolvedBlock, localCoordOfBlock, type ChunkCoord, DeltaTimeSecs, EnchantmentLevel, EntityHealthPoints, EntityKind, EntitySerial, isBlockType, isItemType, foodDefinitionOf, itemIdOf, itemTypeOfId, maxStackCountOfItem, PositionAxis, propertyOfBlockId, RandomSeed, SimulationTick, StackCount, type ItemId, type ItemType, type Position } from '@nerima-games/mc-kernel'
import { blockAABB, blockShapesAt, CONTACT_EPSILON, PLAYER_HALF_HEIGHT, PLAYER_HALF_WIDTH } from '@nerima-games/mc-physics'
import { ContainerSlotSchema, applyRedstoneHostEvents, type RedstoneWorldRuntimeService, type RedstoneHostLookup, type RedstoneHostWritePort, PistonBlockOffsetSchema, pistonPositionAt, validatePistonPlan, type PistonCellRead, type PistonMovementPlan } from '@nerima-games/mx-redstone'
import { blockIndex, readBlock, type Chunk, type ChunkWithBlockStates, CHUNK_HEIGHT, CHUNK_VOLUME, END_PORTAL_FRAME_OFFSETS, endPortalCenterForStronghold, getBlockAt, nearestStrongholdSite, NoiseSeed as WorldgenNoiseSeed, type ChunkSource, type ChunkStoreApi, type ChunkStoreError, type ChunkPersistenceError, type Dimension, type ChunkBiomeType, type ReadonlyChunkWithBlockStates } from '@nerima-games/mc-worldgen'
import { countEnchantmentTableBookshelves, advanceFurnace, DEFAULT_TICK_DURATION, durability, durabilityForItem, HungerPoints, type Intent, EYE_LEVEL_OFFSET, containerCapacity, craftFromGrid, craftGrid, equipmentItem, ExperienceLevel, explosionBlockOf, forwardVector, isValidDurabilityForItem, itemStack, levelForTotalExperience, planExplosion, raycastArrowBlock, STARTER_RECIPES, witherSkullProjectile, type WitherSkullProjectileDescriptor, targetBlockFromPlayerPose, TotalExperience, totalExperienceAtLevel, type BlockTarget, type FurnaceFailure as SimFurnaceFailure, type FurnaceState as SimFurnaceState, type WorldCommitCoordinatorError, type ReplicatedWorldDelta, type ReplicatedOwnerChange, type ContainerStoredStack, type Container, type ContainerStorageSnapshot, type ContainerStorageServiceApi, type HopperServiceApi, type ContainerStorageServiceFailure, ContainerStorageSnapshotSchema, containerStorageOwnerRegistration, hopperOwnerRegistration, CONTAINER_STORAGE_REPLICATED_OWNER_ID, type ReplicatedOwnerCandidate } from '@nerima-games/mc-sim'
import {
  BLAZE_KIND,
  BLAZE_XP_REWARD,
  advanceWeather,
  bowCharge,
  bowDamage,
  entityHitboxDimensionsOf,
  castFishing,
  advanceFishing,
  canFireBow,
  CREEPER_KIND,
  CREEPER_XP_REWARD,
  DORMANT_FUSE,
  DEFAULT_ROLL_SEED,
  INITIAL_ENVIRONMENTAL_CONTACT_DAMAGE_STATE,
  INITIAL_WEATHER,
  LOWEST_WEATHER_ROLLS,
  ENDER_PEARL_DAMAGE,
  ENDER_PEARL_MAX_DISTANCE,
  CHICKEN_KIND,
  COW_KIND,
  ENDERMAN_KIND,
  ENDERMAN_XP_REWARD,
  PIG_KIND,
  SKELETON_KIND,
  SPIDER_KIND,
  SHEEP_KIND,
  ZOMBIE_KIND,
  ZOMBIE_XP_REWARD,
  ZOMBIFIED_PIGLIN_KIND,
  applyStatusEffect,
  copyStatusEffectState,
  emptyStatusEffectState,
  POISON_DAMAGE_POINTS,
  POISON_MINIMUM_HEALTH_POINTS,
  REGENERATION_HEAL_POINTS,
  PLAYER_MAXIMUM_HEALTH_POINTS,
  tickStatusEffects,
  statusEffectModifiers,
  ValidatedStatusEffectStateSchema,
  blockLoot,
  isBucketItem,
  isWithinLightningStrikeRadius,
  dropRollsNeeded,
  explosionDamageAmount,
  explosionDamageAt,
  despawnVerdict,
  enderPearlDisplacement,
  reelFishing,
  ENDERMAN_TELEPORT_ATTEMPTS,
  endermanTeleportCandidateCells,
  endermanTeleportUrge,
  FALLING_BLOCK_MOVES_PER_TICK,
  miningLootContextForItem,
  nextRoll,
  normaliseSeed,
  planFallingBlockMoves,
  PRIMED_TNT_FUSE_SECS,
  rollDropsOfKind,
  mobXpReward,
  initialEcosystemMobState,
  repairEcosystemMobState,
  resolveEnvironmentalContactDamage,
  resolveSafeEndermanTeleport,
  stepCreeperFuse,
  stepEcosystemMob,
  chunkCoordsAround,
  mobMovementWorldFromChunkWindow,
  planMobMovementRoster,
  type ChunkWindow,
  type MobMovementRosterFault,
  type MobRoster,
  TNT_EXPLOSION_POWER,
  weatherExpires,
  type CreeperFuse,
  type BucketItemType,
  type EcosystemMobState,
  type EndermanTeleportCell,
  type EnvironmentalContact,
  type EnvironmentalContactDamageState,
  type Explosion,
  type FishingSession,
  type StatusEffectState,
  applyEnchantmentOffer,
  advanceEnderDragonEncounter,
  decodeEnchantedItem,
  EnchantmentBookshelfCountSchema,
  generateEnchantmentTableOffersForItem,
  decodeEnderDragonEncounterSnapshot,
  damageEnderDragonByPlayer,
  initialEnderDragonEncounter,
  type EnderDragonEncounterSnapshot,
  type EnchantedItem,
  DEFAULT_BLOCK_REACH,
  DEFAULT_SURVIVAL_DIFFICULTY,
  resolveFoodUse,
  absorbStatusEffectDamage,
  applyArmorToDamage,
  armorDurabilityWearFromPreMitigationDamage,
  armorPointsForEquipment,
  durabilityWearWithEnchantments,
  meleeDamageForItem,
  meleeDamageWithEnchantments,
  DAMAGE_IMMUNITY_TICKS,
  resolveDamageWithInvulnerability,
  type DamageImmunityState,
  type InvalidFoodItemId,
  type SurvivalActivityInput,
  type SurvivalHungerError,
  type SurvivalDifficulty,
  type SurvivalHungerState,
  type StatusEffectApplication,
} from '@nerima-games/mx-gameplay'
import { Brand, Cause, Effect, Exit, Option, Result, Schema } from 'effect'
import {
  SleepAuthority,
  decodeSleepWireMessage,
  sleepRatio,
  type SleepIntentContext,
  type SleepRatio,
  type SleepWireMessage,
} from '../multiplayer-shared/sleep-network.js'
import {
  advanceWitherRuntime,
  damageRuntimeWither,
  matchRuntimeWitherSummon,
  restoreWitherRuntime,
  snapshotWitherRuntime,
  summonRuntimeWither,
  type WitherRuntimeSnapshot,
  type RuntimeWither,
  type RuntimeWitherSkull,
  type WitherRuntimeAdvance,
  type WitherRuntimeState,
} from '../multiplayer-shared/wither-runtime.js'
import {
  decodeWitherWireMessage,
  WITHER_MAX_WIRE_LENGTH,
  type WitherWireMessage,
} from '../multiplayer-shared/wither-network.js'
import {
  decodeEnderDragonWireMessage,
  type EnderDragonWireMessage,
} from '../multiplayer-shared/ender-dragon-network.js'
import {
  decodePlayerDamageWireMessage,
  type PlayerDamageCommand,
  type PlayerDamageCommandResult,
  type PlayerDamageWireMessage,
} from '../multiplayer-shared/player-damage-network.js'
import { decodeCraftingWireMessage, type CraftingCommand, type CraftingCommandResult } from '../multiplayer-shared/crafting-network.js'
import { advanceBrewing, emptyBrewingState, brewingStateToWire, furnaceStateFromWire, insertBrewingItem, setBrewingBottle, brewingDrops, type BrewingState, type BrewingCommand, type BrewingCommandResult, type BrewingWireMessage, type BrewingRejectionReason, type BrewingWireConversionFailure, type FurnaceWireConversionFailure, type BrewingOperationFailure, type BrewingStandWire, statusEffectsToWire, type StatusEffectsWireFailure, validateServerStatusEffects } from './brewing-stands.js'
import { potionDrinkEffect } from './potion-drink.js'
import { acceptsExpectedRevision, type RevisionChange } from './command-revision.js'
import { savedServerStateFailure, type SavedServerStateFailure } from './legacy-state.js'
import {
  decodeAnvilWireMessage,
  isValidAnvilName,
  type AnvilCommand,
  type AnvilCommandResult,
  type AnvilWireMessage,
  type PlayerAnvilNamesDelta,
} from '../multiplayer-shared/anvil-network.js'
import {
  decodeEnchantingWireMessage,
  type EnchantingCommand,
  type EnchantingCommandResult,
  type EnchantingWireMessage,
  type PlayerEnchantmentsDelta,
} from '../multiplayer-shared/enchanting-network.js'
import {
  enchantedItemFromAnvilOutput,
  planAnvilOperation,
  spendExperienceLevels,
} from '../multiplayer-shared/anvil-repair.js'
import { mobMeleeDamage, RECHARGED_TICKS, ticksSinceMeleeAttack } from './mob-melee.js'
import { frameTag, specializedFrameWireLengths, unknownRecord } from './wire-frame-validation.js'
import { commitCoordinatorRequest, type ServerWorldWrite, type ServerWorldWriteOptions } from './world-write-port.js'
import {
  addStackToInventory,
  cloneInventory,
  cloneStack,
  emptyEquipmentState,
  EQUIPMENT_SLOTS,
  equipInventoryItem,
  inventorySnapshot,
  moveInventoryStack,
  moveStack,
  swapInventoryStacks,
  unequipInventoryItem,
  type EquipmentSlot,
  type InventoryState,
  type ItemStack,
  type MutableInventoryState,
} from './inventory-state.js'

export type ClientId = string
export type SendFrame = (frame: WireText) => void

type ResultFailure<Value> = Value extends Result.Result<unknown, infer Failure> ? Failure : never
type ResultSuccess<Value> = Value extends Result.Result<infer Success, unknown> ? Success : never
type PistonHeadOffsetResult = Result.Result<Schema.Schema.Type<typeof PistonBlockOffsetSchema>, Schema.SchemaError>
const pistonHeadOffsetResult: PistonHeadOffsetResult = Schema.decodeUnknownResult(PistonBlockOffsetSchema)(1)
type PistonHeadOffsetFailure = ResultFailure<PistonHeadOffsetResult>
type WitherOperation = 'match-summon' | 'summon' | 'damage' | 'advance'
type WitherRuntimeFailure = ResultFailure<
  | ReturnType<typeof matchRuntimeWitherSummon>
  | ReturnType<typeof summonRuntimeWither>
  | ReturnType<typeof damageRuntimeWither>
  | ReturnType<typeof advanceWitherRuntime>
>
type FurnaceAdvanceFailure = SimFurnaceFailure | FurnaceWireConversionFailure
type ExplosionPlanFailure = ResultFailure<ReturnType<typeof planExplosion>>
type BlockRegistryFailure = ResultFailure<ReturnType<typeof propertyOfBlockId> | ReturnType<typeof blockTypeOfId>>
type BlockIdFailure = ResultFailure<ReturnType<typeof BlockId.result>>
type StackCountFailure = ResultFailure<ReturnType<typeof StackCount.result>>
type GeneratedBlockAxisFailure = ResultFailure<ReturnType<typeof BlockAxis.result>>
type GeneratedNoiseSeedFailure = ResultFailure<ReturnType<typeof WorldgenNoiseSeed.result>>
type CameraPoseFailure = ResultFailure<ReturnType<typeof targetBlockFromPlayerPose> | ReturnType<typeof forwardVector>>
type PositionFailure = ResultFailure<ReturnType<typeof PositionAxis.result>>
type CameraOperationFailure = CameraPoseFailure | PositionFailure
type NoiseSeedFailure = ResultFailure<ReturnType<typeof WorldgenNoiseSeed.result>>
type BlockAxisFailure = ResultFailure<ReturnType<typeof BlockAxis.result>>
type FishingEquipmentFailure = ResultFailure<ReturnType<typeof itemStack> | ReturnType<typeof equipmentItem>>
type FishingLootFailure = Extract<ReturnType<typeof reelFishing>, { readonly _tag: 'InvalidLoot' }>
type CraftingFailure = ResultFailure<typeof STARTER_RECIPES | ReturnType<typeof itemStack> | ReturnType<typeof craftGrid> | ReturnType<typeof craftFromGrid>>
type CanonicalItemStackFailure = ResultFailure<ReturnType<typeof itemStack>>
type ExperienceFailure = ResultFailure<ReturnType<typeof TotalExperience.result> | ReturnType<typeof ExperienceLevel.result>>
type ProjectileFailure = ResultFailure<ReturnType<typeof raycastArrowBlock>>
type AnvilPlanFailure = ResultFailure<ReturnType<typeof planAnvilOperation>>
type AnvilExperienceSpendFailure = ResultFailure<ReturnType<typeof spendExperienceLevels>>
type MobStateRepairFailure = ResultFailure<ReturnType<typeof repairEcosystemMobState>>
type EnvironmentalContactDamageStep = ResultSuccess<ReturnType<typeof resolveEnvironmentalContactDamage>>

export type GeneratedBlockReadFailure =
  | Readonly<{ _tag: 'GeneratedNoiseSeedFailure'; failure: GeneratedNoiseSeedFailure }>
  | Readonly<{ _tag: 'GeneratedBlockAxisFailure'; axis: 'x' | 'y' | 'z'; failure: GeneratedBlockAxisFailure }>
  | Readonly<{ _tag: 'GeneratedBlockIdFailure'; failure: BlockIdFailure }>
  | Readonly<{ _tag: 'GeneratedBlockRegistryFailure'; failure: BlockRegistryFailure }>

type HopperHostFailure = ReturnType<typeof applyRedstoneHostEvents<never>> extends Effect.Effect<unknown, infer Failure> ? Failure : never

type BlockWriteError = WorldWriteConflict | WorldWriteInvalidBatch | WorldWriteChunkUnavailable
type BlockCommitDelta = ReplicatedWorldDelta<ReplicatedOwnerChange>
type BlockCommit = Readonly<{ frame: WireText; drops: ReadonlyArray<AuthoritativeEntityState>; brewingClears: ReadonlyArray<BlockPos> }>
type PreparedBlockBatch = Readonly<{
  batch: WorldWriteBatch
  prepared: ReadonlyMap<string, Readonly<{ beforeState: EncodedBlockState; afterState: EncodedBlockState }>>
  previewChanges: ReadonlyArray<Extract<NetworkMessage, { _tag: 'ReplicatedWorldDelta' }>['blockChanges'][number]>
}>

// Explicit host limits are required: the pinned protocol codec exports no default limits.
// createReplicatedOwnerRegistry validates them against its internal caps. This path has no owner states.
const replicatedOwners = Result.getOrThrow(createReplicatedOwnerRegistry([], {
  maxCollectionItems: 31_148, maxDeltaBlockChanges: 31_148, maxSnapshotBlockReads: 31_148,
  maxDepth: 13, maxDeltaFrameBytes: 4_194_304, maxSnapshotFrameBytes: 4_194_304,
  maxRegisteredOwners: 0, ownerStates: [],
}))

export type MultiplayerServerCoreFailure =
  | Readonly<{ _tag: 'BrewingEncodingFailure'; failure: ProtocolError }>
  | Readonly<{ _tag: 'StatusEffectApplyFailure'; failure: ResultFailure<ReturnType<typeof applyStatusEffect>> }>
  | StatusEffectsWireFailure
  | SavedServerStateFailure
  | Readonly<{ _tag: 'RealmTransferStateFailure'; fieldPath: string; reason: string }>
  | Readonly<{ _tag: 'BrewingStateFailure'; failure: BrewingOperationFailure | BrewingWireConversionFailure }>
  | Readonly<{ _tag: 'WorldWriteEncodingFailure'; failure: ProtocolError }>
  | Readonly<{ _tag: 'WorldWriteFailure'; failure: BlockWriteError }>
  | Readonly<{ _tag: 'HopperFailure'; failure: HopperHostFailure | MultiplayerServerCoreFailure }>
  | Readonly<{ _tag: 'UnsupportedContainerItemComponents'; containerId: string; slot: number }>
  | Readonly<{ _tag: 'SavedContainerIdInvalid'; containerId: string }>
  | Readonly<{ _tag: 'ContainerStorageFailure'; failure: ContainerStorageServiceFailure }>
  | Readonly<{ _tag: 'SavedItemStackFailure'; path: string; failure: Schema.SchemaError }>
  | Readonly<{ _tag: 'SavedBlockStateFailure'; at: BlockPos; failure: Schema.SchemaError | BlockStateCodecFailure }>
  | Readonly<{ _tag: 'BlockBatchSchemaFailure'; failure: Schema.SchemaError }>
  | Readonly<{ _tag: 'WorldWriteInitializationFailure'; failure: Schema.SchemaError | WorldCommitCoordinatorError }>
  | Readonly<{ _tag: 'WitherRuntimeFailure'; operation: WitherOperation; failure: WitherRuntimeFailure }>
  | Readonly<{ _tag: 'FurnaceAdvanceFailure'; failure: FurnaceAdvanceFailure }>
  | Readonly<{ _tag: 'ExplosionPlanFailure'; failure: ExplosionPlanFailure }>
  | Readonly<{ _tag: 'ExplosionBlockFailure'; failure: ResultFailure<ReturnType<typeof explosionBlockOf>> }>
  | Readonly<{ _tag: 'BlockRegistryFailure'; failure: BlockRegistryFailure }>
  | Readonly<{ _tag: 'BlockRegistryLookupFailure'; operation: 'environmental-contact' | 'falling-block' | 'block-break' | 'collision' | 'explosion'; block: string }>
  | Readonly<{ _tag: 'BlockIdFailure'; failure: BlockIdFailure }>
  | Readonly<{ _tag: 'UnresolvedBlockId'; blockId: number }>
  | Readonly<{ _tag: 'CameraPoseFailure'; operation: 'target' | 'forward'; failure: CameraOperationFailure }>
  | Readonly<{ _tag: 'BlockAxisBrandFailure'; axis: 'x' | 'z'; failure: BlockAxisFailure }>
  | Readonly<{ _tag: 'PositionBrandFailure'; failure: PositionFailure }>
  | Readonly<{ _tag: 'NoiseSeedBrandFailure'; failure: NoiseSeedFailure }>
  | Readonly<{ _tag: 'FishingEquipmentFailure'; failure: FishingEquipmentFailure }>
  | Readonly<{ _tag: 'FishingLootFailure'; failure: FishingLootFailure }>
  | Readonly<{ _tag: 'ItemStackFailure'; failure: CanonicalItemStackFailure }>
  | Readonly<{ _tag: 'StackCountFailure'; failure: StackCountFailure }>
  | Readonly<{ _tag: 'BlockPlaceSchemaFailure'; failure: Schema.SchemaError }>
  | Readonly<{ _tag: 'CraftingFailure'; failure: CraftingFailure }>
  | Readonly<{ _tag: 'ExperienceFailure'; failure: ExperienceFailure }>
  | Readonly<{ _tag: 'ArrowRaycastFailure'; failure: ProjectileFailure }>
  | Readonly<{ _tag: 'AnvilPlanFailure'; failure: AnvilPlanFailure }>
  | Readonly<{ _tag: 'AnvilExperienceSpendFailure'; failure: AnvilExperienceSpendFailure }>
  | Readonly<{ _tag: 'MobStateRepairFailure'; entityId: string; failure: MobStateRepairFailure }>
  | Readonly<{ _tag: 'PositionOutsideAddressableCells'; subject: 'entity' | 'player' | 'wither' | 'wither-skull' | 'eye-of-ender-recovery'; id: string; at: Readonly<{ x: number; y: number; z: number }> }>
  | Readonly<{ _tag: 'PistonHeadOffsetFailure'; failure: PistonHeadOffsetFailure }>
  | Readonly<{ _tag: 'GeneratedBlockReadFailure'; failure: GeneratedBlockReadFailure }>
  | Readonly<{ _tag: 'MovementPhysicsFailure'; failure: ResultFailure<ReturnType<typeof blockShapesAt>> }>
  | Readonly<{ _tag: 'InvalidServerTickDuration'; elapsedMs: number }>
  | Readonly<{ _tag: 'SurvivalHungerFailure'; failure: SurvivalHungerError }>
  | Readonly<{ _tag: 'FoodUseFailure'; failure: InvalidFoodItemId }>
  | Readonly<{ _tag: 'ChunkCoordinateFailure'; failure: Brand.BrandError }>
  | Readonly<{ _tag: 'ChunkStoreLoadFailure'; failure: ChunkStoreError }>
  | Readonly<{ _tag: 'ChunkStoreUnloadFailure'; failure: ChunkPersistenceError }>
  | Readonly<{ _tag: 'BlockOverrideNotInRegistry'; at: BlockPos; block: string }>
  | Readonly<{ _tag: 'SavedFurnaceInvalid'; furnaceId: string; failure: FurnaceAdvanceFailure }>
  | Readonly<{ _tag: 'WitherSkullOutsideProjectileRules'; id: string }>
  | Readonly<{ _tag: 'MobMovementFailure'; fault: MobMovementRosterFault }>
  | Readonly<{ _tag: 'InvalidServerBounds'; bounds: ServerBounds }>
  | Readonly<{ _tag: 'RevisionExhausted'; counter: RevisionCounter; revision: number }>
  | Readonly<{ _tag: 'SimulationTickExhausted'; simulationTick: number; elapsedTicks: number }>

const positionFromNumbers = (x: number, y: number, z: number): Result.Result<Position, PositionFailure> => {
  const brandedX = PositionAxis.result(x)
  if (Result.isFailure(brandedX)) return Result.fail(brandedX.failure)
  const brandedY = PositionAxis.result(y)
  if (Result.isFailure(brandedY)) return Result.fail(brandedY.failure)
  const brandedZ = PositionAxis.result(z)
  if (Result.isFailure(brandedZ)) return Result.fail(brandedZ.failure)
  return Result.succeed({ x: brandedX.success, y: brandedY.success, z: brandedZ.success })
}

const targetBlockFromNumbers = (
  at: Readonly<{ x: number; y: number; z: number }>,
  facing: Orientation,
  maxDistance: number,
  isTargetable: (x: number, y: number, z: number) => boolean,
): Result.Result<Option.Option<BlockTarget>, CameraOperationFailure> => {
  const position = positionFromNumbers(at.x, at.y, at.z)
  if (Result.isFailure(position)) return Result.fail(position.failure)
  return targetBlockFromPlayerPose({
    feetPosition: position.success,
    yawRadians: facing.yawRadians,
    pitchRadians: facing.pitchRadians,
  }, maxDistance, isTargetable)
}

export const playerDamageResultKey = (player: PlayerId, commandId: string): string =>
  JSON.stringify([player, commandId])

const playerDamageFingerprint = (command: PlayerDamageCommand): string => JSON.stringify([
  command._tag,
  command.commandId,
  command.player,
  command.world,
  command.expectedRevision,
  command.amount,
  command.minimumHealthPoints,
])

export const craftingResultKey = (player: PlayerId, commandId: string): string => JSON.stringify([player, commandId])
const craftingFingerprint = (command: CraftingCommand): string => JSON.stringify(command)
export const brewingResultKey = (player: PlayerId, commandId: string): string => JSON.stringify([player, commandId])
type DrinkPotionCommand = Extract<NetworkMessage, { readonly _tag: 'DrinkPotionCommand' }>
type DrinkPotionResult = Extract<NetworkMessage, { readonly _tag: 'DrinkPotionCommandAccepted' | 'DrinkPotionCommandRejected' }>
const brewingFingerprint = (command: BrewingCommand | DrinkPotionCommand): string => JSON.stringify(command)
export const anvilResultKey = (player: PlayerId, commandId: string): string => JSON.stringify([player, commandId])
const anvilFingerprint = (command: AnvilCommand): string => JSON.stringify(command)
export const enchantingResultKey = (player: PlayerId, commandId: string): string => JSON.stringify([player, commandId])
const enchantingFingerprint = (command: EnchantingCommand): string => JSON.stringify(command)

/** mx-gameplay survival-hunger operations, made synchronous by the server entrypoint. */
export interface SurvivalHungerPart {
  readonly create: (
    vitals: Readonly<{ healthPoints: EntityHealthPoints; hungerPoints: HungerPoints }>,
    difficulty: SurvivalDifficulty,
  ) => SurvivalHungerState
  /** Applies one activity through mx-gameplay's submit-then-tick path, which owns the difficulty rule for activity exhaustion. */
  readonly activity: (state: SurvivalHungerState, input: SurvivalActivityInput) => Result.Result<SurvivalHungerState, SurvivalHungerError>
  readonly eat: (state: SurvivalHungerState, foodPoints: number, saturationModifier: number) => Result.Result<SurvivalHungerState, SurvivalHungerError>
  readonly respawn: (state: SurvivalHungerState) => Result.Result<SurvivalHungerState, SurvivalHungerError>
  readonly tick: (
    state: SurvivalHungerState,
    elapsed: DeltaTimeSecs,
    effects: StatusEffectState,
  ) => Result.Result<Readonly<{ state: SurvivalHungerState; effects: StatusEffectState; died: boolean }>, SurvivalHungerError>
}

/** A raw ChunkStore and synchronous access operations built by the server entrypoint. */
export interface ChunkStorePart {
  readonly store: ChunkStoreApi
  readonly peek: (coord: ChunkCoord) => ReadonlyChunkWithBlockStates | undefined
  readonly load: (coord: ChunkCoord) => Result.Result<ReadonlyChunkWithBlockStates, ChunkStoreError>
  /**
   * A ChunkWindow over exactly `chunks`, by value: it reads no store, so a later load that evicts these chunks from
   * the store does not change it.
   */
  readonly openWindow: (chunks: ReadonlyArray<ReadonlyChunkWithBlockStates>) => ChunkWindow
}

/** Effect-backed services the core uses synchronously; `entrypoints/core-parts.ts` builds them. */
export interface MultiplayerServerCoreParts {
  readonly survivalHunger: SurvivalHungerPart
  readonly openChunkStore: (source: ChunkSource) => ChunkStorePart
  readonly makeWorldWrite: (options: ServerWorldWriteOptions) => Result.Result<ServerWorldWrite, WorldCommitCoordinatorError>
  readonly generateChunk: (source: ChunkSource, coord: ChunkCoord) => Result.Result<Chunk, ChunkStoreError>
  readonly worldWriteRevisions: (write: ServerWorldWrite, dimension: Dimension) => Readonly<{ world: WorldRevision; dimension: DimensionRevision }>
  readonly dieUnexpectedRedstoneRequest: () => never
  readonly dieInvalidBlockBatch: (failure: Exclude<WorldWriteInvalidBatch, { reason: 'invalid-block-state' }>) => never
  readonly makeContainerServices: (write: ServerWorldWrite) => Readonly<{ containers: ContainerStorageServiceApi; hoppers: HopperServiceApi }>
  readonly containerStorageSnapshot: (service: ContainerStorageServiceApi) => ContainerStorageSnapshot
  readonly commitContainerStorage: (write: ServerWorldWrite, snapshot: ContainerStorageSnapshot) => Result.Result<BlockCommitDelta, WorldCommitCoordinatorError>
  readonly commitWorldWrite: (write: ServerWorldWrite, dimension: Dimension, batch: WorldWriteBatch, changes?: ReadonlyArray<ReplicatedOwnerCandidate>) => Result.Result<Readonly<{ commit: WorldWriteCommit; delta: BlockCommitDelta }>, BlockWriteError>
}

/** The block box a core simulates; every bound must be finite and each minimum at most its maximum. */
export type ServerBounds = Readonly<{
  minX: number
  maxX: number
  minY: number
  maxY: number
  minZ: number
  maxZ: number
}>

export interface MultiplayerServerOptions {
  readonly worldId: string
  readonly dimension?: Dimension
  readonly seed: number
  readonly allowedBlocks: ReadonlySet<string>
  readonly bounds?: ServerBounds
  /** Terrain under the server's block edits; the core's ChunkStore generates chunks from it. */
  readonly chunkSource: ChunkSource
  readonly parts: MultiplayerServerCoreParts
  readonly staticBlocks?: ReadonlyArray<Readonly<{ at: BlockPos; block: string | null }>>
  readonly spawnAt: BlockPos
  readonly initialState?: MultiplayerServerState
  readonly onStateChanged?: (state: MultiplayerServerState) => void
  readonly maxMoveDistance?: number
  readonly sleepRatio?: SleepRatio
  readonly now?: () => number
  readonly difficulty?: 'peaceful' | 'easy' | 'normal' | 'hard'
  readonly onEndPortalUse?: (clientId: ClientId, command: EndPortalUseCommand) => void
  readonly onNetherPortalUse?: (clientId: ClientId, command: NetherPortalUseCommand) => void
}

export interface EyeOfEnderRecoveryState {
  readonly entityId: AuthoritativeEntityState['entityId']
  readonly at: Readonly<{ x: number; y: number; z: number }>
  readonly remainingSecs: number
}

export interface WeatherClockState {
  readonly remainingSecs: number
  readonly seed: number
}

export type PersistentContainerState = Omit<AuthoritativeSnapshot['containers'][number], 'slots'> & {
  readonly slots: ReadonlyArray<ContainerStoredStack | null>
}

export interface MultiplayerServerState {
  readonly revision: number
  readonly blocks: ReadonlyArray<Readonly<{ at: BlockPos; block: string | null; state?: BlockStateValues }>>
  readonly poweredRails?: ReadonlyArray<Readonly<{ at: BlockPos; powered: boolean }>>
  readonly levers?: ReadonlyArray<Readonly<{ at: BlockPos; active: boolean }>>
  readonly inventories: AuthoritativeSnapshot['inventories']
  readonly vitals: AuthoritativeSnapshot['vitals']
  readonly timeWeather: AuthoritativeSnapshot['timeWeather']
  readonly weatherClock?: WeatherClockState
  readonly containers: ReadonlyArray<PersistentContainerState>
  readonly furnaces: AuthoritativeSnapshot['furnaces']
  readonly villagerTrades: AuthoritativeSnapshot['villagerTrades']
  readonly entities?: ReadonlyArray<AuthoritativeEntityState>
  /** The item drops a player threw too recently for anyone to pick up. */
  readonly thrownItems?: ReadonlyArray<AuthoritativeEntityState['entityId']>
  readonly eyeOfEnderRecoveries?: ReadonlyArray<EyeOfEnderRecoveryState>
  readonly playerPositions?: ReadonlyArray<Readonly<{
    player: PlayerId
    at: BlockPos
    facing: Orientation
  }>>
  /** How many times each player has moved between realms; a player without an entry has not moved since numbering began. */
  readonly playerSequences?: ReadonlyArray<Readonly<{ player: PlayerId; sequence: number }>>
  readonly wither?: WitherRuntimeSnapshot
  readonly witherRevision?: number
  readonly enderDragon?: EnderDragonEncounterSnapshot
  readonly enderDragonRevision?: number
  readonly brewingStands?: ReadonlyArray<Readonly<{ at: BlockPos; state: BrewingState }>>
  readonly statusEffects?: ReadonlyArray<Readonly<{ player: PlayerId; state: StatusEffectState }>>
  readonly anvilNames?: ReadonlyArray<Readonly<{
    player: PlayerId
    names: ReadonlyArray<Readonly<{ slot: number; name: string }>>
  }>>
  readonly enchantments?: ReadonlyArray<Readonly<{
    player: PlayerId
    seed: number
    items: ReadonlyArray<Readonly<{ slot: number; item: EnchantedItem }>>
  }>>
}

export type ReceiveResult =
  | Readonly<{ accepted: true; message: NetworkMessage | SleepWireMessage | WitherWireMessage | EnderDragonWireMessage | PlayerDamageWireMessage | CraftingCommand | BrewingCommand | AnvilCommand | EnchantingCommand }>
  | Readonly<{ accepted: false; reason: 'unknown-client' | 'malformed-frame' | 'join-required' | 'duplicate-player' | 'identity-spoof' | 'wrong-world' | 'invalid-movement' | 'invalid-mutation' | 'invalid-command'; failure?: MultiplayerServerCoreFailure }>

type RejectedReceiveReason = Extract<ReceiveResult, { accepted: false }>['reason']

const receiveReasonForRejection = (reason: string | undefined): RejectedReceiveReason => {
  if (reason === 'unauthorized-player') return 'identity-spoof'
  if (reason === 'wrong-world') return 'wrong-world'
  return 'invalid-command'
}

interface ConnectedClient {
  readonly send: SendFrame
  playerId: PlayerId | null
}

interface MutablePlayer {
  readonly player: PlayerId
  readonly name: PlayerSnapshot['name']
  readonly world: WorldId
  at: PlayerSnapshot['at']
  facing: Orientation
}

type PositionWrite =
  | Readonly<{ _tag: 'player'; presence: MutablePlayer; at: PlayerSnapshot['at']; facing: Orientation }>
  | Readonly<{ _tag: 'entity'; entity: AuthoritativeEntityState }>
  | Readonly<{ _tag: 'wither'; state: WitherRuntimeState }>
  | Readonly<{ _tag: 'eye-of-ender-recovery'; recovery: EyeOfEnderRecoveryState }>

type PositionOutsideAddressableCells = Extract<MultiplayerServerCoreFailure, { readonly _tag: 'PositionOutsideAddressableCells' }>

type SavedPosition = Omit<PositionOutsideAddressableCells, '_tag'>

/** A tick step whose position writePositions refused; the tick applies everything else. */
export type PositionWriteRefused = Readonly<{
  _tag: 'PositionWriteRefused'
  subject: SavedPosition['subject']
  id: string
  kind: string
  at: Readonly<{ x: number; y: number; z: number }>
  /** `kept`: the entity stays as it was. `removed`: an in-flight projectile is despawned. `skipped`: a drop is not spawned. */
  action: 'kept' | 'removed' | 'skipped'
}>

export type TickReport = Readonly<{ refusals: ReadonlyArray<PositionWriteRefused> }>

const witherPositions = (wither: RuntimeWither): ReadonlyArray<SavedPosition> =>
  [{ subject: 'wither', id: wither.id, at: wither.state.feetPosition }]

const witherSkullPositions = (skull: RuntimeWitherSkull): ReadonlyArray<SavedPosition> => [
  { subject: 'wither-skull', id: skull.id, at: skull.position },
  { subject: 'wither-skull', id: skull.id, at: skull.descriptor.origin },
]

const positionsOfWrite = (write: PositionWrite): ReadonlyArray<SavedPosition> => {
  switch (write._tag) {
    case 'player':
      return [{ subject: 'player', id: String(write.presence.player), at: write.at }]
    case 'entity':
      return [{ subject: 'entity', id: String(write.entity.entityId), at: write.entity.at }]
    case 'wither':
      return [...write.state.withers.flatMap(witherPositions), ...write.state.skulls.flatMap(witherSkullPositions)]
    case 'eye-of-ender-recovery':
      return [{ subject: 'eye-of-ender-recovery', id: String(write.recovery.entityId), at: write.recovery.at }]
  }
}

/** The first position outside addressable cells; writePositions refuses a write that has one. */
const firstOutsideAddressableCells = (positions: ReadonlyArray<SavedPosition>): PositionOutsideAddressableCells | undefined => {
  const outside = positions.find(({ at }) => !isInAddressableCell(at))
  return outside === undefined ? undefined : { _tag: 'PositionOutsideAddressableCells', ...outside }
}

interface MovementBudget {
  readonly updatedAtMs: number
  readonly availableDistance: number
}

type VitalsState = AuthoritativeSnapshot['vitals'][number]['state']
type TimeWeatherState = AuthoritativeSnapshot['timeWeather']
type ContainerState = AuthoritativeSnapshot['containers'][number]
type FurnaceState = AuthoritativeSnapshot['furnaces'][number]
type MobWireState = NonNullable<Extract<AuthoritativeEntityState, { readonly _tag: 'living' }>['mobState']>

/**
 * An ecosystem mob between the game ticks of one tick: its stored entity and wire state, its AI state, its planned feet,
 * its nearest living player, and the attacks its AI made so far.
 */
type MovingMob = Readonly<{
  entity: Extract<AuthoritativeEntityState, { readonly _tag: 'living' }>
  kind: NonNullable<ReturnType<typeof supportedPassiveMobKind> | ReturnType<typeof supportedHostileEcosystemMobKind>>
  mobState: MobWireState
  ecosystem: EcosystemMobState
  feet: Position
  target: Readonly<{ player: PlayerId; at: Position }> | undefined
  attackDamages: ReadonlyArray<number>
}>
export const containerKindForBlock = (block: string): ContainerKind | undefined => {
  switch (block) {
    case 'chest':
    case 'shulker_box':
    case 'dispenser':
    case 'dropper':
    case 'hopper':
      return block
    default:
      return undefined
  }
}


export const isWeatherClockState = (value: unknown): value is WeatherClockState => {
  const record = unknownRecord(value)
  if (
    record === undefined
    || typeof record['remainingSecs'] !== 'number'
    || !Number.isFinite(record['remainingSecs'])
    || record['remainingSecs'] <= 0
    || typeof record['seed'] !== 'number'
    || !Number.isSafeInteger(record['seed'])
  ) return false
  const seed = normaliseSeed(record['seed'])
  return Result.isSuccess(seed) && seed.success === record['seed']
}

const supportedMobKind = (entityType: string) => {
  if (entityType === ZOMBIE_KIND) return ZOMBIE_KIND
  if (entityType === CREEPER_KIND) return CREEPER_KIND
  if (entityType === ENDERMAN_KIND) return ENDERMAN_KIND
  if (entityType === BLAZE_KIND) return BLAZE_KIND
  return undefined
}

const supportedPassiveMobKind = (entityType: string) => {
  if (entityType === String(COW_KIND)) return COW_KIND
  if (entityType === String(PIG_KIND)) return PIG_KIND
  if (entityType === String(SHEEP_KIND)) return SHEEP_KIND
  if (entityType === String(CHICKEN_KIND)) return CHICKEN_KIND
  return undefined
}

const supportedHostileEcosystemMobKind = (entityType: string) => {
  if (entityType === String(SKELETON_KIND)) return SKELETON_KIND
  if (entityType === String(SPIDER_KIND)) return SPIDER_KIND
  if (entityType === String(ZOMBIE_KIND)) return ZOMBIE_KIND
  if (entityType === String(ZOMBIFIED_PIGLIN_KIND)) return ZOMBIFIED_PIGLIN_KIND
  if (entityType === String(BLAZE_KIND)) return BLAZE_KIND
  return undefined
}

const isAuthoritativeHostileMob = (entityType: string): boolean =>
  entityType === CREEPER_KIND || entityType === ENDERMAN_KIND || supportedHostileEcosystemMobKind(entityType) !== undefined

const arrowBodyHitProjection = (
  from: Position,
  to: Position,
  at: BlockPos,
  width: number,
  height: number,
): number | undefined => {
  const halfWidth = width / 2
  let entry = 0
  let exit = 1
  for (const [start, end, min, max] of [
    [from.x, to.x, at.x - halfWidth, at.x + halfWidth],
    [from.y, to.y, at.y, at.y + height],
    [from.z, to.z, at.z - halfWidth, at.z + halfWidth],
  ] as const) {
    const direction = end - start
    if (direction === 0) {
      if (start < min || start > max) return undefined
    } else {
      const first = (min - start) / direction
      const second = (max - start) / direction
      entry = Math.max(entry, Math.min(first, second))
      exit = Math.min(exit, Math.max(first, second))
      if (entry > exit) return undefined
    }
  }
  return entry
}

const mobWireState = (value: unknown): MobWireState => {
  const state = unknownRecord(value)
  if (state === undefined) {
    return { attackCooldownSecs: 0, motionPhase: 0, provoked: false }
  }
  return {
    attackCooldownSecs: typeof state['attackCooldownSecs'] === 'number' && Number.isFinite(state['attackCooldownSecs']) && state['attackCooldownSecs'] >= 0
      ? state['attackCooldownSecs']
      : 0,
    motionPhase: typeof state['motionPhase'] === 'number' && Number.isFinite(state['motionPhase']) && state['motionPhase'] >= 0
      ? state['motionPhase']
      : 0,
    provoked: state['provoked'] === true,
    ...(typeof state['ageTicks'] === 'number' && Number.isSafeInteger(state['ageTicks']) && state['ageTicks'] >= 0 ? { ageTicks: state['ageTicks'] } : {}),
    ...(typeof state['persistent'] === 'boolean' ? { persistent: state['persistent'] } : {}),
    ...(typeof state['named'] === 'boolean' ? { named: state['named'] } : {}),
    ...(typeof state['tamed'] === 'boolean' ? { tamed: state['tamed'] } : {}),
    ...(typeof state['charged'] === 'boolean' ? { charged: state['charged'] } : {}),
  }
}

type SupportedMobKind = NonNullable<ReturnType<typeof supportedMobKind>>

/** Rolls a slain mob's drops; supportedMobKind only names kinds that mx-gameplay's drop tables define. */
const mobLoot = (kind: SupportedMobKind, rollKey: (index: number) => string): ReadonlyArray<ItemStack> => {
  const rollCount = Result.getOrThrow(dropRollsNeeded(kind))
  return Result.getOrThrow(rollDropsOfKind(
    kind,
    { _tag: 'Slain', lootingLevel: NO_LOOTING_LEVEL },
    Array.from({ length: rollCount }, (_, index) => deterministicRoll(rollKey(index))),
  ))
}

const ecosystemMobStateForSimulation = (value: unknown): Result.Result<EcosystemMobState | undefined, MobStateRepairFailure> => {
  const state = unknownRecord(value)
  return state === undefined
    ? Result.succeed(undefined)
    : repairEcosystemMobState({ ...state, _tag: 'EcosystemMob' })
}

type RevisionCounter = 'core' | 'wither' | 'ender-dragon'

/** A revision counter after `steps` more advances, or RevisionExhausted when that is not a safe integer. */
const revisionAfterSteps = (
  counter: RevisionCounter,
  current: number,
  steps: number,
): Result.Result<number, MultiplayerServerCoreFailure> => {
  const next = current + steps
  return Number.isSafeInteger(next) ? Result.succeed(next) : Result.fail({ _tag: 'RevisionExhausted', counter, revision: current })
}

/**
 * True when every floored axis is a BlockAxis, so the position lies in a cell C2 can address. Coordinate
 * differences between such positions, and their hypot, stay finite.
 */
const isInAddressableCell = (at: Readonly<{ x: number; y: number; z: number }>): boolean =>
  [at.x, at.y, at.z].every((axis) => Result.isSuccess(BlockAxis.result(Math.floor(axis))))

/**
 * Checks a loaded state before a core uses it: every saved position must lie in an addressable cell, and every
 * mob the tick steps through mx-gameplay's ecosystem rules must have a state mx-gameplay can repair. A corrupt
 * save then fails at load instead of stopping each tick.
 */
export const validateLoadedServerState = (state: MultiplayerServerState): Result.Result<void, MultiplayerServerCoreFailure> => {
  const positioned = [
    ...(state.entities ?? []).map((entity) => ({ subject: 'entity' as const, id: String(entity.entityId), at: entity.at })),
    ...(state.playerPositions ?? []).map(({ player, at }) => ({ subject: 'player' as const, id: String(player), at })),
    ...(state.wither?.withers ?? []).map((wither) => ({ subject: 'wither' as const, id: wither.id, at: wither.snapshot.state.feetPosition })),
    ...(state.wither?.skulls ?? []).flatMap((skull) => [
      { subject: 'wither-skull' as const, id: skull.id, at: skull.position },
      { subject: 'wither-skull' as const, id: skull.id, at: skull.descriptor.origin },
    ]),
    ...(state.eyeOfEnderRecoveries ?? []).map((recovery) => ({ subject: 'eye-of-ender-recovery' as const, id: String(recovery.entityId), at: recovery.at })),
  ]
  for (const { subject, id, at } of positioned) {
    if (!isInAddressableCell(at)) return Result.fail({ _tag: 'PositionOutsideAddressableCells', subject, id, at: { x: at.x, y: at.y, z: at.z } })
  }
  // A block name the registry lacks makes every read of its chunk fail, and the tick reads chunks every step.
  for (const { at, block } of state.blocks) {
    if (Option.isNone(overrideBlockId(block))) return Result.fail({ _tag: 'BlockOverrideNotInRegistry', at: { ...at }, block: String(block) })
  }
  // The tick advances every furnace; a saved state the furnace rules reject would fail that step on every tick.
  for (const furnace of state.furnaces) {
    const current = furnaceSimulationState(furnaceFromSnapshot(furnace))
    if (Result.isFailure(current)) return Result.fail({ _tag: 'SavedFurnaceInvalid', furnaceId: furnace.furnaceId, failure: current.failure })
    // A zero-length advance runs the state checks the tick's advance runs before it moves the furnace.
    const advanced = advanceFurnace(current.success, 0)
    if (Result.isFailure(advanced)) return Result.fail({ _tag: 'SavedFurnaceInvalid', furnaceId: furnace.furnaceId, failure: advanced.failure })
  }
  for (const skull of state.wither?.skulls ?? []) {
    if (!followsSkullProjectileRules(skull.descriptor)) return Result.fail({ _tag: 'WitherSkullOutsideProjectileRules', id: skull.id })
  }
  return validateEcosystemMobStates(state.entities ?? [])
}

/**
 * Whether a saved skull keeps mc-sim's projectile rules, so each tick's step stays finite and the per-skull refusal
 * can act on it. witherSkullProjectile scales the direction to magnitude 1, so no component exceeds 1, and fixes the
 * speed, power, and block resistance by variant.
 */
const followsSkullProjectileRules = (descriptor: WitherSkullProjectileDescriptor): boolean => {
  const rules = witherSkullProjectile(descriptor.origin, descriptor.origin, descriptor.variant)
  const { x, y, z } = descriptor.direction
  return [x, y, z].every((axis) => Number.isFinite(axis) && Math.abs(axis) <= 1)
    && descriptor.speed === rules.speed
    && descriptor.explosivePower === rules.explosivePower
    && descriptor.destroysResistantBlocks === rules.destroysResistantBlocks
}

/** Checks the caller's bounds before a core uses them: every bound finite, and each minimum at most its maximum. */
export const validateServerBounds = (bounds: ServerBounds): Result.Result<ServerBounds, MultiplayerServerCoreFailure> => {
  const axes: ReadonlyArray<readonly [number, number]> = [[bounds.minX, bounds.maxX], [bounds.minY, bounds.maxY], [bounds.minZ, bounds.maxZ]]
  return axes.every(([minimum, maximum]) => Number.isFinite(minimum) && Number.isFinite(maximum) && minimum <= maximum)
    ? Result.succeed(bounds)
    : Result.fail({ _tag: 'InvalidServerBounds', bounds })
}

const validateEcosystemMobStates = (
  entities: ReadonlyArray<AuthoritativeEntityState>,
): Result.Result<void, MultiplayerServerCoreFailure> => {
  for (const entity of entities) {
    if (entity._tag !== 'living') continue
    if (entity.entityType === CREEPER_KIND || entity.entityType === ENDERMAN_KIND) continue
    if (supportedPassiveMobKind(entity.entityType) === undefined && supportedHostileEcosystemMobKind(entity.entityType) === undefined) continue
    const repaired = ecosystemMobStateForSimulation(entity.mobState)
    if (Result.isFailure(repaired)) return Result.fail({ _tag: 'MobStateRepairFailure', entityId: entity.entityId, failure: repaired.failure })
  }
  return Result.succeed(undefined)
}

const creeperFuseForSimulation = (value: unknown): CreeperFuse => {
  const state = unknownRecord(value)
  if (state === undefined) return DORMANT_FUSE
  const motionPhase = state['motionPhase']
  if (state['provoked'] !== true || typeof motionPhase !== 'number') return DORMANT_FUSE
  return Number.isFinite(motionPhase) && motionPhase >= 0
    ? { _tag: 'Lit', burnedSecs: motionPhase }
    : DORMANT_FUSE
}

const creeperWireState = (fuse: CreeperFuse, state: MobWireState): MobWireState => ({
  ...state,
  attackCooldownSecs: 0,
  motionPhase: fuse._tag === 'Lit' ? fuse.burnedSecs : 0,
  provoked: fuse._tag === 'Lit',
})

const creeperDeltaTime = (elapsedSecs: number): Parameters<typeof stepCreeperFuse>[2] =>
  DeltaTimeSecs(elapsedSecs)

const mobExperienceReward = (kind: ReturnType<typeof supportedMobKind>): number => {
  if (kind === ZOMBIE_KIND) return ZOMBIE_XP_REWARD
  if (kind === CREEPER_KIND) return CREEPER_XP_REWARD
  if (kind === ENDERMAN_KIND) return ENDERMAN_XP_REWARD
  if (kind === BLAZE_KIND) return BLAZE_XP_REWARD
  return 0
}

const deterministicRoll = (input: string): number => {
  let hash = 2_166_136_261
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 16_777_619)
  }
  return (hash >>> 0) / 0x1_0000_0000
}

const EYE_OF_ENDER_FLIGHT_SECS = 2.5

const eyeOfEnderDestination = (
  origin: Readonly<{ x: number; y: number; z: number }>,
  target: Readonly<{ x: number; y: number; z: number }>,
): Readonly<{ x: number; y: number; z: number }> => {
  const dx = target.x - origin.x
  const dz = target.z - origin.z
  const horizontalDistance = Math.hypot(dx, dz)
  const scale = horizontalDistance === 0 ? 0 : Math.min(horizontalDistance, 12) / horizontalDistance
  return { x: origin.x + dx * scale, y: origin.y + 8, z: origin.z + dz * scale }
}

interface MutableVitalsState {
  health: number
  hunger: number
  experience: number
}

interface MutableFurnaceState {
  readonly furnaceId: string
  readonly station: FurnaceState['station']
  input: ItemStack | null
  fuel: ItemStack | null
  output: ItemStack | null
  burnTicksRemaining: number
  burnTicksTotal: number
  cookTicks: number
}

type ServerDelta = AuthoritativeDelta | Readonly<{ _tag: 'DeathMetadata'; player: PlayerId; anvil: PlayerAnvilNamesDelta; enchanting: PlayerEnchantmentsDelta }>

type CommandDecision =
  | Readonly<{ accepted: false; reason: CommandRejectionReason; failure?: MultiplayerServerCoreFailure }>
  | Readonly<{
      accepted: true
      deltas: (revision: number) => ReadonlyArray<ServerDelta>
      messages?: (revision: number) => ReadonlyArray<NetworkMessage>
      frames?: ReadonlyArray<WireText>
      blockCommits?: ReadonlyArray<BlockCommit>
      worldSnapshotRequired?: boolean
      snapshotBroadcastRequired?: boolean
    }>

const DEFAULT_BOUNDS = {
  minX: -30_000_000,
  maxX: 30_000_000,
  minY: 0,
  maxY: CHUNK_HEIGHT - 1,
  minZ: -30_000_000,
  maxZ: 30_000_000,
} as const

const DEFAULT_FACING: Orientation = { yawRadians: 0, pitchRadians: 0 }
const DEFAULT_MAX_MOVE_DISTANCE = 8
const DEFAULT_MAX_VEHICLE_MOVE_DISTANCE = 4
const VEHICLE_MOVE_DISTANCE = 1
// mc-kernel 0.17.0 registers both portals as full cubes, but this server lets players walk into them.
const PORTAL_BLOCKS: ReadonlySet<string> = new Set(['end_portal', 'nether_portal'])
const PLAYER_MOVE_SPEED_BLOCKS_PER_SECOND = 8
const MOVEMENT_COLLISION_SAMPLE_DISTANCE = 0.25
const DEFAULT_INVENTORY_SLOTS = 36
// Zero is the fixed no-Looting value; the brand constructor documents and enforces that invariant.
const NO_LOOTING_LEVEL = Result.getOrThrow(EnchantmentLevel.result(0))
const DEFAULT_VITALS: VitalsState = { health: 20, hunger: 20, experience: 0 }

const makeEntityId = (value: string): AuthoritativeEntityState['entityId'] =>
  Result.getOrThrow(Schema.decodeUnknownResult(EntityId)(value))
// mx-gameplay treats a missing players-sleeping percentage as "every player"; parsing null cannot fail.
const DEFAULT_SLEEP_RATIO = Result.getOrThrow(sleepRatio(null))

/** A chunk source that reads each cell from `blockAt`, for terrain the worldgen generators do not produce. */
export const chunkSourceFromBlocks = (
  biome: ChunkBiomeType,
  blockAt: (position: BlockPos) => BlockId,
): ChunkSource => (coord) => Effect.sync(() => {
  const chunkBlocks = new Uint16Array(CHUNK_VOLUME)
  for (let lx = 0; lx < CHUNK_SIZE_XZ; lx += 1) {
    for (let lz = 0; lz < CHUNK_SIZE_XZ; lz += 1) {
      for (let y = 0; y < CHUNK_HEIGHT; y += 1) {
        chunkBlocks[blockIndex(lx, y, lz)] = blockAt({ x: coord.cx * CHUNK_SIZE_XZ + lx, y, z: coord.cz * CHUNK_SIZE_XZ + lz })
      }
    }
  }
  return { coord, blocks: chunkBlocks, biomes: Array.from({ length: CHUNK_SIZE_XZ * CHUNK_SIZE_XZ }, () => biome) }
})

const chunkKeyOf = (cx: number, cz: number): string => `${String(cx)},${String(cz)}`

type BlockOverride = Readonly<{ at: BlockPos; block: string | null; state?: BlockStateValues }>

/** The registry id of a block edit, where null is air; none when the registry lacks the name. */
const overrideBlockId = (block: string | null): Option.Option<BlockId> =>
  block === null ? Option.some(AIR_BLOCK_ID) : isBlockType(block) ? blockIdOf(block) : Option.none()

/** Saved edits are updated only from committed deltas, then replayed when terrain is regenerated. */
class BlockOverrides {
  readonly #records: Map<string, BlockOverride>

  constructor(values: ReadonlyArray<BlockOverride> = []) {
    this.#records = new Map(values.map((value) => [positionKey(value.at), value]))
  }

  record(value: BlockOverride): void {
    this.#records.set(positionKey(value.at), value)
  }

  get(key: string): BlockOverride | undefined {
    return this.#records.get(key)
  }

  values(): IterableIterator<BlockOverride> {
    return this.#records.values()
  }
}
const survivalActivityInput = (activity: HungerActivity, amount: number): SurvivalActivityInput => {
  switch (activity) {
    case 'walk':
      return { _tag: 'walk', distance: amount }
    case 'swim':
      return { _tag: 'swim', distance: amount }
    case 'jump':
      return { _tag: 'jump', count: amount }
    case 'attack':
      return { _tag: 'attack', count: amount }
    case 'mine':
      return { _tag: 'mine', blocks: amount }
  }
}

const placeBlockPayload = (intent: Intent): Result.Result<Extract<Intent['payload'], { readonly _tag: 'PlaceBlock' }>, Intent> =>
  intent.payload._tag === 'PlaceBlock' ? Result.succeed(intent.payload) : Result.fail(intent)

const breakBlockPayload = (intent: Intent): Result.Result<Extract<Intent['payload'], { readonly _tag: 'BreakBlock' }>, Intent> =>
  intent.payload._tag === 'BreakBlock' ? Result.succeed(intent.payload) : Result.fail(intent)

const acceptedIntent = <Reason>(
  result: Readonly<{ accepted: true; intent: Intent }> | Readonly<{ accepted: false; reason: Reason }>,
): Result.Result<Intent, Reason> => result.accepted ? Result.succeed(result.intent) : Result.fail(result.reason)

const usedItem = (intent: Intent): Result.Result<ItemId, Intent> =>
  intent.payload._tag === 'UseItem' ? Result.succeed(intent.payload.item) : Result.fail(intent)

// The fields a hunger change reports to clients; the food timer advances on every tick and is not one of them.
const hungerChanged = (before: SurvivalHungerState, after: SurvivalHungerState): boolean =>
  before.vitals.hungerPoints !== after.vitals.hungerPoints
  || before.vitals.saturation !== after.vitals.saturation
  || before.vitals.exhaustion !== after.vitals.exhaustion
  || before.vitals.healthPoints !== after.vitals.healthPoints

type HungerPlan =
  | Readonly<{ accepted: false; reason: CommandRejectionReason; failure?: MultiplayerServerCoreFailure }>
  | Readonly<{
      accepted: true
      operation: (hunger: SurvivalHungerPart, state: SurvivalHungerState) => Result.Result<SurvivalHungerState, SurvivalHungerError>
      consumedSlot: number | undefined
      effects: ReadonlyArray<StatusEffectApplication>
    }>
const DEFAULT_TIME_WEATHER: TimeWeatherState = { timeOfDay: 0, weather: 'clear' }
const DEFAULT_WEATHER_CLOCK: WeatherClockState = {
  remainingSecs: INITIAL_WEATHER.remainingSecs,
  seed: DEFAULT_ROLL_SEED,
}
const MINECRAFT_DAY_TICKS = 24_000
const MINECRAFT_TICK_MS = Number(DEFAULT_TICK_DURATION) * 1_000
// DEFAULT_TICK_DURATION is a finite positive duration, so it is a valid delta time.
const GAME_TICK_SECS = Result.getOrThrow(DeltaTimeSecs.result(Number(DEFAULT_TICK_DURATION)))
const THUNDER_STRIKE_INTERVAL_TICKS = 160
const ITEM_DROP_LIFESPAN_TICKS = 6_000
const ARROW_LIFESPAN_TICKS = 1_200
const ARROW_GRAVITY = 9.8
const PLAYER_HEIGHT = 1.8
const COLLISION_EPSILON = 1e-9
const BLOCK_INTERACTION_RANGE = 5
const WITHER_INTERACTION_RANGE = 5
const WITHER_ATTACK_DAMAGE = 4
const WITHER_ATTACK_COOLDOWN_MS = 500
/** Feet-to-feet distance within which a player can act on an entity or another player. */
const ENTITY_INTERACTION_RANGE = 5
const PLAYER_HURT_IMMUNITY_MS = 500
/** The armour pieces as mc-sim equipment; armour points read only the item in each slot. */
const wornArmor = (equipment: MutableInventoryState['equipment']): Parameters<typeof armorPointsForEquipment>[0] => {
  const piece = (stack: MutableInventoryState['equipment']['head']) => {
    if (stack === null || !isItemType(stack.item)) return null
    // cloneEquipmentState and equipInventoryItem store every worn piece with a valid durability.
    const worn = stack.durability ?? Option.getOrThrow(Option.fromNullishOr(durabilityForItem(stack.item)))
    return Result.getOrThrow(equipmentItem(Result.getOrThrow(itemStack(stack.item, 1)), Result.getOrThrow(durability(worn.current, worn.max))))
  }
  return { slots: { head: piece(equipment.head), chest: piece(equipment.chest), legs: piece(equipment.legs), feet: piece(equipment.feet), offhand: null } }
}
const MELEE_TOOL_WEAR = 1
/** Java's pickup delay for an item a player threw. */
const THROWN_ITEM_PICKUP_DELAY_TICKS = 40
const isMeleeTool = (item: string): boolean => /_(?:sword|axe|pickaxe|shovel|hoe)$/.test(item)
const WITHER_TARGET_RANGE = 64
const ENDER_DRAGON_INTERACTION_RANGE = 8
const ENDER_DRAGON_ATTACK_DAMAGE = 4
const ENDER_DRAGON_ATTACK_COOLDOWN_MS = 500
const END_EXIT_PORTAL_BLOCK = 'end_portal'
const END_PORTAL_FRAME_EMPTY_BLOCK = 'end_portal_frame'
const END_PORTAL_FRAME_FILLED_BLOCK = 'end_portal_frame_filled'
const positionKey = ({ x, y, z }: BlockPos): string => `${String(x)},${String(y)},${String(z)}`

const vitalsSnapshot = (state: MutableVitalsState): VitalsState => ({ ...state })
const wireContainerStack = (stack: ContainerStoredStack | null): ItemStack | null =>
  stack === null ? null : {
    item: stack.item, count: stack.count,
    ...(stack.durability === null ? {} : { durability: { ...stack.durability } }),
  }

const hasNondefaultContainerComponents = (stack: ContainerStoredStack): boolean =>
  !itemStackEqualsIgnoringCount({ item: stack.item, count: stack.count, components: stack.components }, Result.getOrThrow(itemStack(stack.item, 1)))

const furnaceSnapshot = (state: MutableFurnaceState): FurnaceState => ({
  furnaceId: state.furnaceId,
  station: state.station,
  input: cloneStack(state.input),
  fuel: cloneStack(state.fuel),
  output: cloneStack(state.output),
  burnTicksRemaining: state.burnTicksRemaining,
  burnTicksTotal: state.burnTicksTotal,
  cookTicks: state.cookTicks,
})

type SimItemStack = NonNullable<SimFurnaceState['input']>


const fromSimulationStack = (stack: SimItemStack | undefined): ItemStack | null =>
  stack === undefined ? null : { item: stack.item, count: stack.count }

/** A saved furnace keeps the wire interval and station unchanged across reloads. */
const furnaceFromSnapshot = (state: MultiplayerServerState['furnaces'][number]): MutableFurnaceState => ({
  ...state,
  input: cloneStack(state.input),
  fuel: cloneStack(state.fuel),
  output: cloneStack(state.output),
})

const furnaceSimulationState = (
  state: MutableFurnaceState,
): Result.Result<SimFurnaceState, FurnaceWireConversionFailure> => furnaceStateFromWire(furnaceSnapshot(state))

const applyFurnaceSimulationState = (target: MutableFurnaceState, state: SimFurnaceState): void => {
  target.input = fromSimulationStack(state.input)
  target.fuel = fromSimulationStack(state.fuel)
  target.output = fromSimulationStack(state.output)
  target.burnTicksRemaining = Math.round(state.fuelTimeRemainingSecs * 20)
  target.burnTicksTotal = Math.round(state.fuelTimeTotalSecs * 20)
  target.cookTicks = Math.round(state.cookProgressSecs * 20)
}

const furnaceStacksChanged = (before: SimFurnaceState, after: SimFurnaceState): boolean =>
  before.input?.item !== after.input?.item
  || before.input?.count !== after.input?.count
  || before.fuel?.item !== after.fuel?.item
  || before.fuel?.count !== after.fuel?.count
  || before.output?.item !== after.output?.item
  || before.output?.count !== after.output?.count

const furnaceSimulationStateChanged = (before: SimFurnaceState, after: SimFurnaceState): boolean =>
  furnaceStacksChanged(before, after)
  || before.fuelTimeRemainingSecs !== after.fuelTimeRemainingSecs
  || before.fuelTimeTotalSecs !== after.fuelTimeTotalSecs
  || before.cookProgressSecs !== after.cookProgressSecs

const sameBrewingContents = (before: BrewingState, after: BrewingState): boolean =>
  JSON.stringify({ ...before, brewProgressSecs: 0 }) === JSON.stringify({ ...after, brewProgressSecs: 0 })

/** Same effects at the same strengths, whatever time they have left. */
const sameActiveEffects = (before: StatusEffectState, after: StatusEffectState): boolean => {
  const strengths = ({ effects }: StatusEffectState): string => JSON.stringify(effects.map(({ type, amplifier, hiddenEffects = [] }) =>
    [type, amplifier, hiddenEffects.map((hidden) => hidden.amplifier)]))
  return strengths(before) === strengths(after)
}

const sameDragonApartFromTimer = (before: EnderDragonEncounterSnapshot, after: EnderDragonEncounterSnapshot): boolean =>
  JSON.stringify({ ...before, phaseTimerSecs: 0 }) === JSON.stringify({ ...after, phaseTimerSecs: 0 })

/** Activity adds exhaustion without elapsed time, so it cannot kill the player or change what they hold. */
const isActivityCommand = (message: AuthoritativeCommand): boolean =>
  message._tag === 'PlayerVitalsCommand' && message.action !== 'respawn' && message.action._tag === 'activity'

const isAuthoritativeCommand = (message: NetworkMessage): message is AuthoritativeCommand =>
  message._tag === 'PlayerInventoryCommand' ||
  message._tag === 'PlayerVitalsCommand' ||
  message._tag === 'WorldTimeWeatherCommand' ||
  message._tag === 'ContainerCommand' ||
  message._tag === 'FurnaceCommand' ||
  message._tag === 'VillagerTradeCommand' ||
  message._tag === 'EntityAttackCommand' ||
  message._tag === 'PlayerAttackCommand' ||
  message._tag === 'EntityPickupCommand' ||
    message._tag === 'BowUseCommand' ||
    message._tag === 'ThrowEyeOfEnderCommand' ||
    message._tag === 'InsertEyeIntoEndPortalFrameCommand' ||
    message._tag === 'EndPortalUseCommand' ||
    message._tag === 'NetherPortalUseCommand' ||
    message._tag === 'ToggleLeverCommand' ||
    message._tag === 'IgniteTntCommand' ||
    message._tag === 'EnderPearlCommand' ||
    message._tag === 'BucketUseCommand' ||
    message._tag === 'VehicleUseCommand' ||
    message._tag === 'FishingCommand' ||
  message._tag === 'VehicleCommand'

export type RedstoneStatefulBlock =
  | 'door'
  | 'door_open'
  | 'redstone_lamp'
  | 'redstone_lamp_lit'

const isRedstoneStatefulBlock = (block: string | null): block is RedstoneStatefulBlock =>
  block === 'door' ||
  block === 'door_open' ||
  block === 'redstone_lamp' ||
  block === 'redstone_lamp_lit'

export interface ContainerSlotSnapshot {
  readonly count: number
  readonly maxStack: number
}

export interface MultiplayerServerCore {
  readonly connect: (clientId: ClientId, send: SendFrame) => boolean
  readonly receive: (clientId: ClientId, frame: WireText) => ReceiveResult
  readonly disconnect: (clientId: ClientId) => Result.Result<void, MultiplayerServerCoreFailure>
  readonly holdsPlayer: (player: PlayerId) => boolean
  readonly detachPlayer: (clientId: ClientId) => Result.Result<RealmTransferPlayer | undefined, MultiplayerServerCoreFailure>
  readonly prepareRealmTransfer: () => Result.Result<WireText, MultiplayerServerCoreFailure>
  readonly acceptRealmTransfer: (clientId: ClientId, transfer: RealmTransferPlayer, arrival: RealmTransferArrival, preparedBlockSnapshot: WireText) => Result.Result<boolean, MultiplayerServerCoreFailure>
  readonly snapshot: () => WorldSnapshot
  readonly applyHopperEvents: (runtime: RedstoneWorldRuntimeService) => Effect.Effect<Result.Result<void, MultiplayerServerCoreFailure>>
  readonly readHopperState: (at: BlockPos) => Result.Result<Readonly<{ facing: BlockStateFacing; enabled: boolean }>, MultiplayerServerCoreFailure>
  readonly applyDispenserTrigger: (at: BlockPos) => Result.Result<boolean, MultiplayerServerCoreFailure>
  readonly applyDropperTrigger: (at: BlockPos) => Result.Result<boolean, MultiplayerServerCoreFailure>
  readonly applyRedstoneBlockState: (
    at: BlockPos,
    expectedBlocks: ReadonlySet<RedstoneStatefulBlock>,
    nextBlock: RedstoneStatefulBlock,
  ) => Result.Result<boolean, MultiplayerServerCoreFailure>
  readonly isPoweredRailPowered: (at: BlockPos) => Result.Result<boolean, MultiplayerServerCoreFailure>
  readonly applyPoweredRailState: (at: BlockPos, powered: boolean) => Result.Result<boolean, MultiplayerServerCoreFailure>
  readonly isLeverActive: (at: BlockPos) => Result.Result<boolean, MultiplayerServerCoreFailure>
  readonly readContainerSlots: (at: BlockPos) => Result.Result<ReadonlyArray<ContainerSlotSnapshot> | undefined, MultiplayerServerCoreFailure>
  readonly readPistonCell: (at: BlockPos) => Result.Result<PistonCellRead, MultiplayerServerCoreFailure>
  readonly applyPistonPlan: (plan: PistonMovementPlan) => Result.Result<boolean, MultiplayerServerCoreFailure>
  readonly tick: (elapsedMs: number) => Result.Result<TickReport, MultiplayerServerCoreFailure>
  readonly spawnEntity: (entity: AuthoritativeEntityState) => Result.Result<boolean, MultiplayerServerCoreFailure>
}

export interface RealmTransferPlayer {
  readonly player: PlayerId
  readonly name: PlayerSnapshot['name']
  readonly sequence: number
  readonly facing: Orientation
  readonly inventory: InventoryState
  readonly vitals: VitalsState
  readonly statusEffects: StatusEffectState
  readonly anvilNames: ReadonlyArray<Readonly<{ readonly slot: number; readonly name: string }>>
  readonly enchantments: Readonly<{
    readonly seed: number
    readonly items: ReadonlyArray<Readonly<{ readonly slot: number; readonly item: EnchantedItem }>>
  }>
}

export interface RealmTransferArrival {
  readonly commandId: CommandId
  readonly fromWorld: WorldId
  readonly at: BlockPos
  readonly facing: Orientation
}


type ChunkOverlay = ReadonlyArray<Readonly<{ index: number; block: BlockId; state: number }>>

/** Reads the world through one path: the chunk column is loaded and its edits validated before any cell is answered. */
export interface WorldBlockReader {
  readonly blockAt: (at: BlockPos) => Result.Result<string | null, MultiplayerServerCoreFailure>
  /**
   * A ChunkWindow over the named chunks, each loaded or regenerated with the current edits like blockAt's. The window
   * holds the loaded values, so it does not depend on which chunks the LRU store still keeps resident.
   */
  readonly openWindow: (coords: ReadonlyArray<ChunkCoord>) => Result.Result<ChunkWindow, MultiplayerServerCoreFailure>
}

const generatedReadFailure = (failure: GeneratedBlockReadFailure): MultiplayerServerCoreFailure => ({ _tag: 'GeneratedBlockReadFailure', failure })

const makeWorldReader = (
  source: ChunkSource,
  parts: MultiplayerServerCoreParts,
  blocks: BlockOverrides,
  plannedBlocks: ReadonlyMap<string, BlockOverride>,
): WorldBlockReader & Readonly<{ chunkStore: ChunkStoreApi; isLoaded: (at: BlockPos) => boolean; encodedStateAt: (at: BlockPos) => Result.Result<EncodedBlockState, MultiplayerServerCoreFailure>; readCell: (at: BlockPos) => Result.Result<Readonly<{ block: BlockId; state: EncodedBlockState }>, MultiplayerServerCoreFailure> }> => {
  const pendingChunks = new Map<string, Chunk>()
  const chunkStore = parts.openChunkStore((coord) => Effect.sync(() =>
    Option.getOrThrow(Option.fromNullishOr(pendingChunks.get(chunkKeyOf(coord.cx, coord.cz))))))

  const overlayFor = (coord: ChunkCoord, values: Iterable<BlockOverride>): Result.Result<ChunkOverlay, MultiplayerServerCoreFailure> => {
    const overlay: Array<ChunkOverlay[number]> = []
    for (const { at, block, state } of values) {
      if (Math.floor(at.x / CHUNK_SIZE_XZ) !== coord.cx || Math.floor(at.z / CHUNK_SIZE_XZ) !== coord.cz) continue
      const id = overrideBlockId(block)
      if (Option.isNone(id)) return Result.fail({ _tag: 'BlockOverrideNotInRegistry', at, block: String(block) })
      if (at.y < 0 || at.y >= CHUNK_HEIGHT) continue
      const defaults = state === undefined ? defaultBlockState(id.value) : Result.succeed(state)
      if (Result.isFailure(defaults)) return Result.fail({ _tag: 'SavedBlockStateFailure', at, failure: defaults.failure })
      const encoded = encodeBlockState(id.value, defaults.success)
      if (Result.isFailure(encoded)) return Result.fail({ _tag: 'SavedBlockStateFailure', at, failure: encoded.failure })
      overlay.push({
        index: blockIndex(at.x - coord.cx * CHUNK_SIZE_XZ, at.y, at.z - coord.cz * CHUNK_SIZE_XZ),
        block: id.value,
        state: encoded.success,
      })
    }
    return Result.succeed(overlay)
  }

  const project = (chunk: ReadonlyChunkWithBlockStates, overlay: ChunkOverlay): ReadonlyChunkWithBlockStates => {
    if (overlay.length === 0) return chunk
    const chunkBlocks = Uint16Array.from(chunk.blocks)
    const blockStates = Uint32Array.from(chunk.blockStates)
    for (const edit of overlay) {
      chunkBlocks[edit.index] = edit.block
      blockStates[edit.index] = edit.state
    }
    return { coord: chunk.coord, blocks: chunkBlocks, blockStates, biomes: chunk.biomes }
  }

  // mc-worldgen materializes default states internally but does not export that helper.
  // Overlay generation needs the same kernel defaults before applying saved states.
  const materializeStates = (chunk: Chunk): Result.Result<ChunkWithBlockStates, BlockStateCodecFailure> => {
    if (chunk.blockStates !== undefined) {
      if (!(chunk.blockStates instanceof Uint32Array)) return Result.fail({ _tag: 'BlockStateCodecFailure', reason: 'invalid-encoded-value' })
      return Result.succeed({ ...chunk, blockStates: chunk.blockStates })
    }
    const blockStates = new Uint32Array(chunk.blocks.length)
    const defaults: Array<EncodedBlockState | undefined> = []
    for (let index = 0; index < chunk.blocks.length; index += 1) {
      const value = readBlock(chunk.blocks, index)
      let encoded = defaults[value]
      if (encoded === undefined) {
        // A Uint16Array element is inside BlockId's representable range.
        const id = Result.getOrThrow(BlockId.result(value))
        const state = defaultBlockState(id)
        if (Result.isFailure(state)) return Result.fail(state.failure)
        const result = encodeBlockState(id, state.success)
        if (Result.isFailure(result)) return Result.fail(result.failure)
        encoded = result.success
        defaults[value] = encoded
      }
      blockStates[index] = encoded
    }
    return Result.succeed({ ...chunk, blockStates })
  }

  const loadChunk = (coord: ChunkCoord): Result.Result<ReadonlyChunkWithBlockStates, MultiplayerServerCoreFailure> => {
    const resident = chunkStore.peek(coord)
    if (resident !== undefined) return Result.succeed(resident)
    const overlay = overlayFor(coord, blocks.values())
    if (Result.isFailure(overlay)) return Result.fail(overlay.failure)
    const generated = parts.generateChunk(source, coord)
    if (Result.isFailure(generated)) return Result.fail({ _tag: 'ChunkStoreLoadFailure', failure: generated.failure })
    const materialized = materializeStates(generated.success)
    if (Result.isFailure(materialized)) return Result.fail({ _tag: 'ChunkStoreLoadFailure', failure: materialized.failure })
    const projected = project(materialized.success, overlay.success)
    pendingChunks.set(chunkKeyOf(coord.cx, coord.cz), {
      coord: projected.coord, blocks: Uint16Array.from(projected.blocks),
      blockStates: Uint32Array.from(projected.blockStates), biomes: projected.biomes,
    })
    const loaded = chunkStore.load(coord)
    pendingChunks.delete(chunkKeyOf(coord.cx, coord.cz))
    return Result.isFailure(loaded) ? Result.fail({ _tag: 'ChunkStoreLoadFailure', failure: loaded.failure }) : Result.succeed(loaded.success)
  }

  const blockAt = (at: BlockPos): Result.Result<string | null, MultiplayerServerCoreFailure> => {
    const x = BlockAxis.result(at.x)
    if (Result.isFailure(x)) return Result.fail(generatedReadFailure({ _tag: 'GeneratedBlockAxisFailure', axis: 'x', failure: x.failure }))
    const y = BlockAxis.result(at.y)
    if (Result.isFailure(y)) return Result.fail(generatedReadFailure({ _tag: 'GeneratedBlockAxisFailure', axis: 'y', failure: y.failure }))
    const z = BlockAxis.result(at.z)
    if (Result.isFailure(z)) return Result.fail(generatedReadFailure({ _tag: 'GeneratedBlockAxisFailure', axis: 'z', failure: z.failure }))
    if (y.success < 0 || y.success >= CHUNK_HEIGHT) return Result.succeed(null)
    const planned = plannedBlocks.get(positionKey(at))
    if (planned !== undefined) return Result.succeed(planned.block)
    const position = blockPosition(x.success, y.success, z.success)
    const chunk = loadChunk(chunkCoordOfBlock(position))
    if (Result.isFailure(chunk)) return Result.fail(chunk.failure)
    const local = localCoordOfBlock(position)
    const blockId = BlockId.result(getBlockAt(chunk.success, local.lx, local.ly, local.lz))
    if (Result.isFailure(blockId)) return Result.fail(generatedReadFailure({ _tag: 'GeneratedBlockIdFailure', failure: blockId.failure }))
    const block = blockTypeOfId(blockId.success)
    if (Result.isFailure(block)) return Result.fail(generatedReadFailure({ _tag: 'GeneratedBlockRegistryFailure', failure: block.failure }))
    if (block.success === undefined) return Result.fail({ _tag: 'UnresolvedBlockId', blockId: blockId.success })
    return Result.succeed(block.success === 'air' ? null : block.success)
  }

  const openWindow = (coords: ReadonlyArray<ChunkCoord>): Result.Result<ChunkWindow, MultiplayerServerCoreFailure> => {
    const chunks: ReadonlyChunkWithBlockStates[] = []
    for (const coord of coords) {
      const loaded = loadChunk(coord)
      if (Result.isFailure(loaded)) return Result.fail(loaded.failure)
      const overlay = overlayFor(coord, plannedBlocks.values())
      if (Result.isFailure(overlay)) return Result.fail(overlay.failure)
      chunks.push(project(loaded.success, overlay.success))
    }
    return Result.succeed(chunkStore.openWindow(chunks))
  }
  const isLoaded = (at: BlockPos): boolean =>
    chunkStore.peek(chunkCoordOfBlock(Result.getOrThrow(Schema.decodeUnknownResult(BlockPositionSchema)(at)))) !== undefined
  const readCell = (at: BlockPos): Result.Result<Readonly<{ block: BlockId; state: EncodedBlockState }>, MultiplayerServerCoreFailure> => {
    const position = Schema.decodeUnknownResult(BlockPositionSchema)(at)
    if (Result.isFailure(position)) return Result.fail({ _tag: 'BlockBatchSchemaFailure', failure: position.failure })
    const loaded = loadChunk(chunkCoordOfBlock(position.success))
    if (Result.isFailure(loaded)) return Result.fail(loaded.failure)
    const local = localCoordOfBlock(position.success)
    const block = BlockId.result(getBlockAt(loaded.success, local.lx, local.ly, local.lz))
    if (Result.isFailure(block)) return Result.fail(generatedReadFailure({ _tag: 'GeneratedBlockIdFailure', failure: block.failure }))
    const encoded = Schema.decodeUnknownResult(EncodedBlockStateSchema)(loaded.success.blockStates[blockIndex(local.lx, local.ly, local.lz)])
    if (Result.isFailure(encoded)) return Result.fail({ _tag: 'SavedBlockStateFailure', at, failure: encoded.failure })
    return Result.succeed({ block: block.success, state: encoded.success })
  }
  const encodedStateAt = (at: BlockPos) => Result.map(readCell(at), (cell) => cell.state)
  return { blockAt, openWindow, chunkStore: chunkStore.store, isLoaded, encodedStateAt, readCell }
}
/** The generated terrain alone, read through the same path the core uses; the entrypoint finds spawn with it. */
export const makeTerrainReader = (source: ChunkSource, parts: MultiplayerServerCoreParts): WorldBlockReader =>
  makeWorldReader(source, parts, new BlockOverrides(), new Map())

export const makeMultiplayerServerCore = (options: MultiplayerServerOptions): Result.Result<MultiplayerServerCore, MultiplayerServerCoreFailure> => {
  const decodedWorldId = Schema.decodeUnknownResult(WorldIdSchema)(options.worldId)
  if (Result.isFailure(decodedWorldId)) return Result.fail({ _tag: 'WorldWriteInitializationFailure', failure: decodedWorldId.failure })
  const worldId = decodedWorldId.success
  const dimension = options.dimension ?? 'overworld'
  const decodedDimension = Schema.decodeUnknownResult(DimensionIdSchema)(dimension)
  if (Result.isFailure(decodedDimension)) return Result.fail({ _tag: 'WorldWriteInitializationFailure', failure: decodedDimension.failure })
  const hostDimension = decodedDimension.success
  // Bounds come from the caller's configuration; a non-finite bound would fail every lightning strike and bounds test.
  const validBounds = validateServerBounds(options.bounds ?? DEFAULT_BOUNDS)
  if (Result.isFailure(validBounds)) return Result.fail(validBounds.failure)
  const bounds = validBounds.success
  const clients = new Map<ClientId, ConnectedClient>()
  const players = new Map<PlayerId, MutablePlayer>()
  const playerPositions = new Map<PlayerId, Readonly<{ at: BlockPos; facing: Orientation }>>(
    (options.initialState?.playerPositions ?? []).map(({ player, at, facing }) => [player, {
      at: { ...at },
      facing: { ...facing },
    }]),
  )
  const playerSequences = new Map<PlayerId, number>(
    (options.initialState?.playerSequences ?? []).map(({ player, sequence }) => [player, sequence]),
  )
  const playerClients = new Map<PlayerId, ClientId>()
  const movementBudgets = new Map<PlayerId, MovementBudget>()
  const blocks = new BlockOverrides([...(options.initialState?.blocks ?? []), ...(options.staticBlocks ?? [])])
  const plannedBlocks = new Map<string, BlockOverride>()
  const world = makeWorldReader(options.chunkSource, options.parts, blocks, plannedBlocks)
  const initialContainers: Array<Container> = []
  for (const state of options.initialState?.containers ?? []) {
    const match = /^([\s\S]+):(-?\d+),(-?\d+),(-?\d+)$/.exec(state.containerId)
    if (match === null || match[0] !== state.containerId || match[1] !== dimension) {
      return Result.fail({ _tag: 'SavedContainerIdInvalid', containerId: state.containerId })
    }
    const at = { x: Number(match[2]), y: Number(match[3]), z: Number(match[4]) }
    const address = Schema.decodeUnknownResult(BlockPositionSchema)(at)
    if (Result.isFailure(address) || at.y < bounds.minY || at.y > bounds.maxY
      || state.containerId !== `${dimension}:${String(at.x)},${String(at.y)},${String(at.z)}`) {
      return Result.fail({ _tag: 'SavedContainerIdInvalid', containerId: state.containerId })
    }
    initialContainers.push({ id: state.containerId, kind: state.kind, slots: state.slots })
  }
  const initialStorage = Schema.decodeUnknownResult(ContainerStorageSnapshotSchema)({ version: 3, containers: initialContainers })
  if (Result.isFailure(initialStorage)) return Result.fail({ _tag: 'ContainerStorageFailure', failure: initialStorage.failure })
  const worldWrite = options.parts.makeWorldWrite({
    world: worldId,
    owners: [containerStorageOwnerRegistration(initialStorage.success), hopperOwnerRegistration({ hoppers: [] })],
    dimension,
    chunkStores: { forDimension: () => world.chunkStore },
  })
  if (Result.isFailure(worldWrite)) return Result.fail({ _tag: 'WorldWriteInitializationFailure', failure: worldWrite.failure })
  const storageServices = options.parts.makeContainerServices(worldWrite.success)
  const storageSnapshot = () => options.parts.containerStorageSnapshot(storageServices.containers)
  const storageIdAt = (at: BlockPos): string => `${dimension}:${String(at.x)},${String(at.y)},${String(at.z)}`
  const storedContainerAt = (at: BlockPos): Container | undefined => storageSnapshot().containers.find((container) => container.id === storageIdAt(at))
  const containerSnapshot = (state: Container): ContainerState => ({
    containerId: `${worldId}${state.id.slice(dimension.length)}`, kind: state.kind, slots: state.slots.map(wireContainerStack),
  })
  const persistentContainers = (): ReadonlyArray<PersistentContainerState> =>
    storageSnapshot().containers.map((state) => ({ containerId: state.id, kind: state.kind, slots: state.slots }))
  const containerChangesFor = (edits: ReadonlyArray<BlockOverride>): ReadonlyArray<ReplicatedOwnerCandidate> => {
    const current = storageSnapshot()
    let containers = current.containers
    for (const edit of edits) {
      const id = storageIdAt(edit.at)
      const kind = containerKindForBlock(edit.block ?? '')
      const previous = containers.find((container) => container.id === id)
      if (kind === previous?.kind) continue
      containers = containers.filter((container) => container.id !== id)
      if (kind !== undefined) containers = [...containers, { id, kind, slots: Array.from({ length: containerCapacity(kind) }, () => null) }]
    }
    return containers === current.containers ? [] : [{ ownerId: CONTAINER_STORAGE_REPLICATED_OWNER_ID, state: { version: current.version, containers } }]
  }
  const blockAt = world.blockAt
  const blockRevisions = () => options.parts.worldWriteRevisions(worldWrite.success, dimension)
  const prepareBlockBatch = (edits: ReadonlyArray<BlockOverride>, expected = blockRevisions()): Result.Result<PreparedBlockBatch, MultiplayerServerCoreFailure> => {
    const batchEdits: Array<unknown> = []
    const prepared = new Map<string, Readonly<{ beforeState: EncodedBlockState; afterState: EncodedBlockState }>>()
    const previewChanges: Array<Extract<NetworkMessage, { _tag: 'ReplicatedWorldDelta' }>['blockChanges'][number]> = []
    for (const edit of edits) {
      const block = overrideBlockId(edit.block)
      if (Option.isNone(block)) return Result.fail({ _tag: 'BlockOverrideNotInRegistry', at: edit.at, block: String(edit.block) })
      const before = world.readCell(edit.at)
      if (Result.isFailure(before)) return Result.fail(before.failure)
      const state = edit.state === undefined ? defaultBlockState(block.value) : Result.succeed(edit.state)
      if (Result.isFailure(state)) return Result.fail({ _tag: 'SavedBlockStateFailure', at: edit.at, failure: state.failure })
      const encoded = encodeBlockState(block.value, state.success)
      if (Result.isFailure(encoded)) return Result.fail({ _tag: 'SavedBlockStateFailure', at: edit.at, failure: encoded.failure })
      prepared.set(positionKey(edit.at), { beforeState: before.success.state, afterState: encoded.success })
      const position = Schema.decodeUnknownResult(BlockPositionSchema)(edit.at)
      if (Result.isFailure(position)) return Result.fail({ _tag: 'BlockBatchSchemaFailure', failure: position.failure })
      if (before.success.block !== block.value || before.success.state !== encoded.success) {
        previewChanges.push({ dimension, position: position.success, before: before.success.block, after: block.value, beforeState: before.success.state, afterState: encoded.success })
      }
      const definition = blockStateDefinitionOf(block.value)
      if (Result.isFailure(definition)) return Result.fail({ _tag: 'SavedBlockStateFailure', at: edit.at, failure: definition.failure })
      batchEdits.push(definition.success.slots.length === 0
        ? { position: edit.at, block: block.value }
        : { position: edit.at, block: block.value, state: state.success })
    }
    const batch = Schema.decodeUnknownResult(WorldWriteBatchSchema)({ world: worldId, dimension, expectedWorldRevision: expected.world, expectedDimensionRevision: expected.dimension, edits: batchEdits })
    if (Result.isFailure(batch)) return Result.fail({ _tag: 'BlockBatchSchemaFailure', failure: batch.failure })
    return Result.succeed({ batch: batch.success, prepared, previewChanges })
  }
  const commitBlockEdits = (edits: ReadonlyArray<BlockOverride>): Result.Result<BlockCommit, MultiplayerServerCoreFailure> => {
    const acceptedEdits: BlockOverride[] = []
    const drops: AuthoritativeEntityState[] = []
    const removedFurnaces: string[] = []
    const removedBrewingStands: string[] = []
    const brewingClears: BlockPos[] = []
    for (const edit of edits) {
      const cell = world.readCell(edit.at)
      if (Result.isFailure(cell)) return Result.fail(cell.failure)
      const before = blockTypeOfId(cell.success.block)
      if (Result.isFailure(before)) return Result.fail({ _tag: 'BlockRegistryFailure', failure: before.failure })
      const previous = before.success
      if (previous === undefined || previous === edit.block) {
        acceptedEdits.push(edit)
        continue
      }
      const kind = containerKindForBlock(previous)
      const container = kind === undefined ? undefined : storedContainerAt(edit.at)
      if (container?.slots.some((stack) => stack !== null && hasNondefaultContainerComponents(stack))) {
        const state = decodeBlockState(cell.success.block, cell.success.state)
        if (Result.isFailure(state)) return Result.fail({ _tag: 'SavedBlockStateFailure', at: edit.at, failure: state.failure })
        acceptedEdits.push({ at: edit.at, block: previous, state: state.success })
        continue
      }
      const stacks: ItemStack[] = []
      if (container !== undefined) {
        for (const stack of container.slots) {
          if (stack === null) continue
          const wire = wireContainerStack(stack)
          if (wire !== null) stacks.push(wire)
        }
      } else if (previous === 'furnace') {
        const id = furnaceIdAt(edit.at)
        const furnace = furnaces.get(id)
        if (furnace !== undefined) {
          for (const stack of [furnace.input, furnace.fuel, furnace.output]) if (stack !== null) stacks.push(stack)
          removedFurnaces.push(id)
        }
      } else if (previous === 'brewing_stand') {
        brewingClears.push(edit.at)
        const key = positionKey(edit.at)
        const stand = brewingStands.get(key)
        if (stand !== undefined) {
          for (const stack of brewingDrops(stand.state)) stacks.push({ item: stack.item, count: stack.count })
          removedBrewingStands.push(key)
        }
      }
      for (const [index, stack] of stacks.entries()) drops.push({
        _tag: 'item-drop', entityId: makeEntityId(`contents:${positionKey(edit.at)}:drop:${String(revision + 1)}:${String(index)}`),
        at: { x: edit.at.x + 0.5, y: edit.at.y + 0.5, z: edit.at.z + 0.5 }, stack,
      })
      acceptedEdits.push(edit)
    }
    const outside = firstOutsideAddressableCells(drops.flatMap((entity) => positionsOfWrite({ _tag: 'entity', entity })))
    if (outside !== undefined) return Result.fail(outside)
    const expected = blockRevisions()
    const preparedBatch = prepareBlockBatch(acceptedEdits, expected)
    if (Result.isFailure(preparedBatch)) return Result.fail(preparedBatch.failure)
    const { batch, prepared, previewChanges } = preparedBatch.success
    const preview = encodeFrame({ _tag: 'ReplicatedWorldDelta', world: worldId, revision: expected.world + 1, changes: [], blockChanges: previewChanges }, replicatedOwners)
    if (Result.isFailure(preview)) return Result.fail({ _tag: 'WorldWriteEncodingFailure', failure: preview.failure })
    const brewingPreflight = Result.all(brewingClears.map((at) => encodeFrame({ _tag: 'BrewingStandDelta', world: worldId, revision: Number.MAX_SAFE_INTEGER, at, state: emptyStandForWire }, replicatedOwners)))
    if (Result.isFailure(brewingPreflight)) return Result.fail({ _tag: 'BrewingEncodingFailure', failure: brewingPreflight.failure })
    const committed = options.parts.commitWorldWrite(worldWrite.success, dimension, batch, containerChangesFor(acceptedEdits))
    if (Result.isFailure(committed)) return Result.fail({ _tag: 'WorldWriteFailure', failure: committed.failure })
    Result.getOrThrow(writePositions(drops.map((entity) => ({ _tag: 'entity', entity }))))
    for (const id of removedFurnaces) furnaces.delete(id)
    for (const key of removedBrewingStands) brewingStands.delete(key)
    // The coordinator publishes this validated batch; all wire states were encoded before that publication.
    const changes = committed.success.delta.blockChanges.map((change) => {
      const cell = Option.getOrThrow(Option.fromNullishOr(prepared.get(positionKey(change.position))))
      const block = change.after === AIR_BLOCK_ID ? null
        : Option.getOrThrow(Option.fromNullishOr(Result.getOrThrow(blockTypeOfId(change.after))))
      blocks.record(change.state === undefined
        ? { at: change.position, block }
        : { at: change.position, block, state: change.state })
      return { dimension: change.dimension, position: change.position, before: change.before, after: change.after, beforeState: cell.beforeState, afterState: cell.afterState }
    })
    const message = { _tag: 'ReplicatedWorldDelta', world: committed.success.delta.world, revision: committed.success.delta.revision, changes: [], blockChanges: changes }
    // Successful commits increment the expected world revision once and publish the checked cell changes.
    // The preflight above admitted the same wire fields and bounds; a failure here is a coordinator invariant defect.
    return Result.succeed({ frame: Result.getOrThrow(encodeFrame(message, replicatedOwners)), drops, brewingClears })
  }
  const poweredRails = new Map<string, Readonly<{ at: BlockPos; powered: boolean }>>(
    (options.initialState?.poweredRails ?? []).map(({ at, powered }) => [positionKey(at), {
      at: { ...at },
      powered,
    }]),
  )
  const poweredRailSnapshot = (): ReadonlyArray<Readonly<{ at: BlockPos; powered: boolean }>> =>
    [...poweredRails.values()]
      .filter(({ at }) => blocks.get(positionKey(at))?.block === 'powered_rail')
      .map(({ at, powered }) => ({ at: { ...at }, powered }))
  const levers = new Map<string, Readonly<{ at: BlockPos; active: boolean }>>(
    (options.initialState?.levers ?? []).map(({ at, active }) => [positionKey(at), {
      at: { ...at },
      active,
    }]),
  )
  const leverSnapshot = (): ReadonlyArray<Readonly<{ at: BlockPos; active: boolean }>> =>
    [...levers.values()]
      .filter(({ at }) => blocks.get(positionKey(at))?.block === 'lever')
      .map(({ at, active }) => ({ at: { ...at }, active }))
  const entities = new Map<string, AuthoritativeEntityState>(
    (options.initialState?.entities ?? []).map((entity) => [entity.entityId, entity]),
  )
  // A passive mob's body and path between ticks. The wire mob state has no field for it, so it is not persisted, and
  // a mob loaded from a save starts its movement at rest.
  const mobMovements = new Map<string, NonNullable<EcosystemMobState['movement']>>()
  const eyeOfEnderRecoveries = new Map<string, EyeOfEnderRecoveryState>(
    (options.initialState?.eyeOfEnderRecoveries ?? []).map((recovery) => [
      recovery.entityId,
      { entityId: recovery.entityId, at: { ...recovery.at }, remainingSecs: recovery.remainingSecs },
    ]),
  )
  const fallingPending = new Map<string, BlockPos>()
  const bowDrawStartedAt = new Map<PlayerId, number>()
  const fishingSessions = new Map<PlayerId, { session: FishingSession; slot: number; water: BlockPos }>()
  const inventories = new Map<PlayerId, MutableInventoryState>(
    (options.initialState?.inventories ?? []).map(({ player, state }) => [player, cloneInventory(state)]),
  )
  const vitals = new Map<PlayerId, MutableVitalsState>(
    (options.initialState?.vitals ?? []).map(({ player, state }) => [player, { ...state }]),
  )
  let timeWeather: TimeWeatherState = { ...(options.initialState?.timeWeather ?? DEFAULT_TIME_WEATHER) }
  let weatherClock: WeatherClockState = isWeatherClockState(options.initialState?.weatherClock)
    ? { ...options.initialState.weatherClock }
    : { ...DEFAULT_WEATHER_CLOCK }
  let thunderStrikeSequence = Math.floor(timeWeather.timeOfDay / THUNDER_STRIKE_INTERVAL_TICKS)
  const furnaces = new Map<string, MutableFurnaceState>(
    (options.initialState?.furnaces ?? []).map((state) => [state.furnaceId, furnaceFromSnapshot(state)]),
  )
  const emptyStand = emptyBrewingState()
  if (Result.isFailure(emptyStand)) return Result.fail({ _tag: 'BrewingStateFailure', failure: emptyStand.failure })
  const emptyStandWire = brewingStateToWire(emptyStand.success)
  if (Result.isFailure(emptyStandWire)) return Result.fail({ _tag: 'BrewingStateFailure', failure: emptyStandWire.failure })
  const emptyStandForWire = emptyStandWire.success
  const brewingStands = new Map<string, Readonly<{ at: BlockPos; state: BrewingState }>>()
  for (const { at, state } of options.initialState?.brewingStands ?? []) {
    const wire = brewingStateToWire(state)
    if (Result.isFailure(wire)) return Result.fail({ _tag: 'BrewingStateFailure', failure: wire.failure })
    brewingStands.set(positionKey(at), { at: { ...at }, state })
  }
  const statusEffects = new Map<PlayerId, StatusEffectState>()
  for (const { player, state } of options.initialState?.statusEffects ?? []) {
    const validated = validateServerStatusEffects(state)
    if (Result.isFailure(validated)) return Result.fail(savedServerStateFailure(validated.failure.fieldPath, validated.failure.reason))
    statusEffects.set(player, validated.success.state)
  }
  const anvilNames = new Map<PlayerId, Map<number, string>>(
    (options.initialState?.anvilNames ?? []).map(({ player, names }) => [player, new Map(
      names
        .filter(({ slot, name }) => Number.isSafeInteger(slot) && slot >= 0 && slot < DEFAULT_INVENTORY_SLOTS && name.length > 0 && isValidAnvilName(name))
        .map(({ slot, name }) => [slot, name]),
    )]),
  )
  const enchantments = new Map<PlayerId, { seed: number; items: Map<number, EnchantedItem> }>(
    (options.initialState?.enchantments ?? []).flatMap(({ player, seed, items }) => {
      if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffff_ffff) return []
      const decodedItems = items.flatMap(({ slot, item }) => {
        const decoded = decodeEnchantedItem(item)
        return Number.isSafeInteger(slot) && slot >= 0 && slot < DEFAULT_INVENTORY_SLOTS && decoded.ok
          ? [[slot, decoded.value] as const]
          : []
      })
      return [[player, { seed, items: new Map(decodedItems) }] as const]
    }),
  )
  // Equipment slots have no numeric index, so they can't share anvilNames/enchantments'
  // Map<PlayerId, Map<number, ...>> shape or the wire-level `slot: number` bound the anvil
  // and enchanting protocols enforce (see apps/multiplayer-shared/{anvil,enchanting}-network.ts).
  // This is server-local, unbroadcast state: equip/unequip move metadata into and out of it,
  // and death reads it directly when dropping worn armor — it never rides the wire on its own.
  const equipmentAnvilNames = new Map<PlayerId, Map<EquipmentSlot, string>>()
  const equipmentEnchantments = new Map<PlayerId, Map<EquipmentSlot, EnchantedItem>>()
  const droppedItemMetadata = new Map<AuthoritativeEntityState['entityId'], Readonly<{ name: string | null; enchantment: EnchantedItem | null }>>()
  let villagerTrades: AuthoritativeSnapshot['villagerTrades'] = (options.initialState?.villagerTrades ?? []).map((state) => ({
    ...state,
    offers: state.offers.map((offer) => ({
      ...offer,
      input: offer.input.map((stack) => ({ ...stack })),
      output: { ...offer.output },
    })),
  }))
  const commandResultLimit = 1_024
  const resultCache = <T>() => {
    const players = new Map<PlayerId, Map<string, T>>()
    return {
      get: (player: PlayerId, key: string): T | undefined => players.get(player)?.get(key),
      set: (player: PlayerId, key: string, value: T): void => {
        let entries = players.get(player)
        if (entries === undefined) {
          entries = new Map<string, T>()
          players.set(player, entries)
        }
        entries.set(key, value)
        if (entries.size > commandResultLimit) {
          const oldest = entries.keys().next().value
          if (oldest !== undefined) entries.delete(oldest)
        }
      },
    }
  }
  const commandResults = resultCache<{
    readonly fingerprint: string
    readonly result: AuthoritativeCommandResult
  }>()
  const commandResultKey = (message: AuthoritativeCommand): string =>
    `${String(message.player)}\0${String(message.commandId)}`
  const commandFingerprint = (message: AuthoritativeCommand): string => JSON.stringify(message)
  const cacheCommandResult = (message: AuthoritativeCommand, result: AuthoritativeCommandResult): void => {
    commandResults.set(message.player, commandResultKey(message), { fingerprint: commandFingerprint(message), result })
  }
  let revision = options.initialState?.revision ?? 0
  let timeTickRemainderMs = 0
  // Game ticks this core has simulated since it started; intents target the tick they are applied on.
  let simulationTick = 0
  let simulationElapsedSecs = 0
  const environmentalContactDamageStates = new Map<PlayerId, EnvironmentalContactDamageState>()
  const lastPlayerHurtMs = new Map<PlayerId, number>()
  const lastMobAttackTicks = new Map<PlayerId, number>()
  const mobDamageImmunity = new Map<AuthoritativeEntityState['entityId'], DamageImmunityState>()
  const thrownItems = new Set((options.initialState?.thrownItems ?? []).filter((id) => entities.has(id)))
  let witherRevision = options.initialState?.witherRevision ?? 0
  let witherState: WitherRuntimeState = restoreWitherRuntime(options.initialState?.wither)
  const witherCommandResults = resultCache<Extract<WitherWireMessage, { readonly _tag: 'WitherCommandResult' }>>()
  let enderDragonRevision = options.initialState?.enderDragonRevision ?? 0
  let enderDragonCommandFloor = enderDragonRevision
  let enderDragonState = decodeEnderDragonEncounterSnapshot(options.initialState?.enderDragon) ?? initialEnderDragonEncounter()
  const enderDragonCommandResults = resultCache<Extract<EnderDragonWireMessage, { readonly _tag: 'EnderDragonCommandResult' }>>()
  const playerDamageResults = resultCache<Readonly<{
    fingerprint: string
    result: PlayerDamageCommandResult
  }>>()
  const craftingResults = resultCache<Readonly<{ fingerprint: string; result: CraftingCommandResult }>>()
  const brewingResults = resultCache<Readonly<{ fingerprint: string; result: BrewingCommandResult | DrinkPotionResult }>>()
  const anvilResults = resultCache<Readonly<{ fingerprint: string; result: AnvilCommandResult }>>()
  const enchantingResults = resultCache<Readonly<{ fingerprint: string; result: EnchantingCommandResult }>>()
  const cachePlayerDamageResult = (
    player: PlayerId,
    key: string,
    fingerprint: string,
    result: PlayerDamageCommandResult,
  ): void => {
    playerDamageResults.set(player, key, { fingerprint, result })
  }
  const cacheCraftingResult = (player: PlayerId, key: string, fingerprint: string, result: CraftingCommandResult): void => {
    craftingResults.set(player, key, { fingerprint, result })
  }
  const cacheBrewingResult = (player: PlayerId, key: string, fingerprint: string, result: BrewingCommandResult | DrinkPotionResult): void => {
    brewingResults.set(player, key, { fingerprint, result })
  }
  const cacheAnvilResult = (player: PlayerId, key: string, fingerprint: string, result: AnvilCommandResult): void => {
    anvilResults.set(player, key, { fingerprint, result })
  }
  const cacheEnchantingResult = (player: PlayerId, key: string, fingerprint: string, result: EnchantingCommandResult): void => {
    enchantingResults.set(player, key, { fingerprint, result })
  }
  const lastWitherAttackMs = new Map<PlayerId, number>()
  const lastEnderDragonAttackMs = new Map<PlayerId, number>()
  const hungerAuthority = new HungerAuthority()
  const survivalAuthority = new SurvivalAuthority()
  const hungerPlayers = new Set<PlayerId>()
  const hungerStates = new Map<PlayerId, SurvivalHungerState>()
  let sleepBlockReadFailure: MultiplayerServerCoreFailure | undefined
  /** Whether validateSleep reads this bed cell: only in the overworld, and only within reach of the live position. */
  const sleepValidationReadsBed = (player: PlayerId, bed: Readonly<{ x: number; y: number; z: number }>): boolean => {
    const at = players.get(player)?.at
    return dimension === 'overworld' && at !== undefined
      && (at.x - bed.x) ** 2 + (at.y - bed.y) ** 2 + (at.z - bed.z) ** 2 <= DEFAULT_BLOCK_REACH ** 2
  }
  // An empty roster has no bed position to convert, so construction cannot fail.
  const sleepAuthority = Result.getOrThrow(SleepAuthority.make({
    world: worldId,
    revision: 0,
    actors: [],
    blocks: {},
    drops: [],
  }, {
    sleepRatio: options.sleepRatio ?? DEFAULT_SLEEP_RATIO,
    // Sleep snapshot positions are join positions, so validateSleep checks reach against the live player position instead.
    reach: Number.POSITIVE_INFINITY,
    validateSleep: ({ actor, bed }) => {
      const hostileNearby = [...entities.values()].some((entity) => entity._tag === 'living'
        && entity.health > 0
        && (supportedMobKind(entity.entityType) !== undefined
          || supportedHostileEcosystemMobKind(entity.entityType) !== undefined)
        && Math.abs(entity.at.x - bed.x) <= 8
        && Math.abs(entity.at.y - bed.y) <= 5
        && Math.abs(entity.at.z - bed.z) <= 8)
      return {
        dimension: worldId,
        bedValid: (() => {
          if (!sleepValidationReadsBed(actor.player, bed)) return false
          const block = blockAt(bed)
          if (Result.isFailure(block)) {
            sleepBlockReadFailure ??= block.failure
            return false
          }
          return block.success === 'bed'
        })(),
        nightOrThunder: timeWeather.weather === 'thunder' || timeWeather.timeOfDay >= 12_542,
        safe: !hostileNearby,
      }
    },
  }))

  const sendMessage = (client: ConnectedClient, message: NetworkMessage): void => {
    const encoded = encodeFrame(message, replicatedOwners)
    if (Result.isSuccess(encoded)) client.send(encoded.success)
  }

  const broadcast = (message: NetworkMessage, except?: ClientId): void => {
    for (const [clientId, client] of clients) {
      if (clientId !== except && client.playerId !== null) sendMessage(client, message)
    }
  }

  const broadcastFrame = (frame: WireText): void => {
    for (const client of clients.values()) if (client.playerId !== null) client.send(frame)
  }
  const broadcastBlockCommit = (commit: BlockCommit, atRevision: number): void => {
    broadcastFrame(commit.frame)
    for (const entity of commit.drops) broadcast({ _tag: 'EntitySpawnDelta', world: worldId, revision: atRevision, entity })
    for (const at of commit.brewingClears) broadcastFrame(Result.getOrThrow(encodeFrame({ _tag: 'BrewingStandDelta', world: worldId, revision: atRevision, at, state: emptyStandWire.success }, replicatedOwners)))
  }

  const sendSleep = (client: ConnectedClient, message: SleepWireMessage): void => {
    client.send(JSON.stringify(message))
  }

  const broadcastSleep = (message: SleepWireMessage): void => {
    for (const client of clients.values()) if (client.playerId !== null) sendSleep(client, message)
  }

  /** Every sleep decision publishes here, so a skipped night always advances the world to morning. */
  const publishSleepEvents = (sleepRevision: number, events: ReadonlyArray<SurvivalEvent>): Result.Result<void, MultiplayerServerCoreFailure> => {
    if (events.length === 0) return Result.succeed(undefined)
    broadcastSleep({ _tag: 'SleepEvents', revision: sleepRevision, events })
    if (!events.some((event) => event._tag === 'NightSkipped')) return Result.succeed(undefined)
    const advanced = advanceRevision()
    if (Result.isFailure(advanced)) return Result.fail(advanced.failure)
    timeWeather = { timeOfDay: 0, weather: 'clear' }
    notifyStateChanged()
    broadcast({ _tag: 'WorldTimeWeatherDelta', world: worldId, revision, state: { ...timeWeather } })
    return Result.succeed(undefined)
  }

  const sendWither = (client: ConnectedClient, message: WitherWireMessage): void => {
    client.send(JSON.stringify(message))
  }

  const sendEnderDragon = (client: ConnectedClient, message: EnderDragonWireMessage): void => {
    client.send(JSON.stringify(message))
  }

  const sendPlayerDamage = (client: ConnectedClient, message: PlayerDamageCommandResult): void => {
    client.send(JSON.stringify(message))
  }
  const sendCrafting = (client: ConnectedClient, message: CraftingCommandResult): void => {
    client.send(JSON.stringify(message))
  }
  const receiveFromResult = (result: Result.Result<ReceiveResult, MultiplayerServerCoreFailure>): ReceiveResult =>
    Result.match(result, {
      onFailure: (failure) => ({ accepted: false, reason: 'invalid-command', failure }),
      onSuccess: (received) => received,
    })

  const encodeBrewing = (message: BrewingWireMessage): Result.Result<WireText, MultiplayerServerCoreFailure> =>
    Result.mapError(encodeFrame(message, replicatedOwners), (failure): MultiplayerServerCoreFailure => ({ _tag: 'BrewingEncodingFailure', failure }))
  const sendBrewing = (client: ConnectedClient, message: BrewingWireMessage): Result.Result<void, MultiplayerServerCoreFailure> =>
    Result.map(encodeBrewing(message), (frame) => { client.send(frame) })
  const sendAnvil = (client: ConnectedClient, message: AnvilWireMessage): void => {
    client.send(JSON.stringify(message))
  }
  const sendEnchanting = (client: ConnectedClient, message: EnchantingWireMessage): void => {
    client.send(JSON.stringify(message))
  }

  const broadcastWither = (message: WitherWireMessage): void => {
    for (const client of clients.values()) if (client.playerId !== null) sendWither(client, message)
  }
  const broadcastEnderDragon = (message: EnderDragonWireMessage): void => {
    for (const client of clients.values()) if (client.playerId !== null) sendEnderDragon(client, message)
  }
  const anvilNamesDelta = (player: PlayerId): PlayerAnvilNamesDelta => {
    return {
      _tag: 'PlayerAnvilNamesDelta',
      world: worldId,
      revision,
      player,
      names: transferAnvilNames(player),
    }
  }
  const enchantmentsDelta = (player: PlayerId): PlayerEnchantmentsDelta => {
    const state = transferEnchantments(player)
    return {
      _tag: 'PlayerEnchantmentsDelta',
      world: worldId,
      revision,
      player,
      seed: state.seed,
      items: state.items,
    }
  }
  const publishDelta = (delta: ServerDelta): void => {
    if (delta._tag !== 'DeathMetadata') {
      broadcast(delta)
      return
    }
    for (const client of clients.values()) {
      if (client.playerId !== delta.player) continue
      sendAnvil(client, delta.anvil)
      sendEnchanting(client, delta.enchanting)
    }
  }
  const transferAnvilNames = (player: PlayerId): RealmTransferPlayer['anvilNames'] => {
    const names = anvilNames.get(player)
    return names === undefined
      ? []
      : [...names].sort(([left], [right]) => left - right).map(([slot, name]) => ({ slot, name }))
  }
  const transferEnchantments = (player: PlayerId): RealmTransferPlayer['enchantments'] => {
    const state = enchantments.get(player)
    return {
      seed: state?.seed ?? (options.seed >>> 0),
      items: state === undefined
        ? []
        : [...state.items].sort(([left], [right]) => left - right).map(([slot, item]) => ({ slot, item })),
    }
  }
  const inventorySlotMetadata = (player: PlayerId, slot: number): Readonly<{ name: string | null; enchantment: EnchantedItem | null }> => ({
    name: anvilNames.get(player)?.get(slot) ?? null,
    enchantment: enchantments.get(player)?.items.get(slot) ?? null,
  })
  const hasInventorySlotMetadata = (player: PlayerId, slot: number): boolean => {
    const metadata = inventorySlotMetadata(player, slot)
    return metadata.name !== null || metadata.enchantment !== null
  }
  const sameInventorySlotMetadata = (
    left: Readonly<{ name: string | null; enchantment: EnchantedItem | null }>,
    right: Readonly<{ name: string | null; enchantment: EnchantedItem | null }>,
  ): boolean => JSON.stringify(left) === JSON.stringify(right)
  const setInventorySlotMetadata = (
    player: PlayerId,
    slot: number,
    metadata: Readonly<{ name: string | null; enchantment: EnchantedItem | null }>,
  ): void => {
    let names = anvilNames.get(player)
    if (names === undefined) {
      names = new Map()
      anvilNames.set(player, names)
    }
    let playerEnchantments = enchantments.get(player)
    if (playerEnchantments === undefined) {
      playerEnchantments = { seed: options.seed >>> 0, items: new Map() }
      enchantments.set(player, playerEnchantments)
    }
    if (metadata.name === null) names.delete(slot)
    else names.set(slot, metadata.name)
    if (metadata.enchantment === null) playerEnchantments.items.delete(slot)
    else playerEnchantments.items.set(slot, metadata.enchantment)
  }
  const validateInventorySlotMetadataMove = (
    player: PlayerId,
    source: number,
    destination: number,
    count: number,
    sourceStack: ItemStack,
    destinationStack: ItemStack | null | undefined,
  ): CommandRejectionReason | null => {
    const sourceMetadata = inventorySlotMetadata(player, source)
    const destinationMetadata = inventorySlotMetadata(player, destination)
    if (count < sourceStack.count && hasInventorySlotMetadata(player, source)) return 'invalid-command'
    if (destinationStack !== null && destinationStack !== undefined && !sameInventorySlotMetadata(sourceMetadata, destinationMetadata)) return 'invalid-command'
    return null
  }
  const transferInventorySlotMetadata = (player: PlayerId, source: number, destination: number): void => {
    const sourceMetadata = inventorySlotMetadata(player, source)
    setInventorySlotMetadata(player, source, { name: null, enchantment: null })
    setInventorySlotMetadata(player, destination, sourceMetadata)
  }
  const swapInventorySlotMetadata = (player: PlayerId, source: number, destination: number): void => {
    const sourceMetadata = inventorySlotMetadata(player, source)
    setInventorySlotMetadata(player, source, inventorySlotMetadata(player, destination))
    setInventorySlotMetadata(player, destination, sourceMetadata)
  }
  const equipmentSlotMetadata = (player: PlayerId, slot: EquipmentSlot): Readonly<{ name: string | null; enchantment: EnchantedItem | null }> => ({
    name: equipmentAnvilNames.get(player)?.get(slot) ?? null,
    enchantment: equipmentEnchantments.get(player)?.get(slot) ?? null,
  })
  const setEquipmentSlotMetadata = (
    player: PlayerId,
    slot: EquipmentSlot,
    metadata: Readonly<{ name: string | null; enchantment: EnchantedItem | null }>,
  ): void => {
    let names = equipmentAnvilNames.get(player)
    if (names === undefined) {
      names = new Map()
      equipmentAnvilNames.set(player, names)
    }
    let items = equipmentEnchantments.get(player)
    if (items === undefined) {
      items = new Map()
      equipmentEnchantments.set(player, items)
    }
    if (metadata.name === null) names.delete(slot)
    else names.set(slot, metadata.name)
    if (metadata.enchantment === null) items.delete(slot)
    else items.set(slot, metadata.enchantment)
  }

  /** The slot's durability after `wear`, less what Unbreaking spares; `null` once the item breaks. */
  const durabilityAfterWear = (
    before: Readonly<{ current: number; max: number }>,
    wear: number,
    enchantment: EnchantedItem | null,
    itemKind: 'tool' | 'armor',
    rollKey: string,
  ): Readonly<{ current: number; max: number }> | null => {
    const rolls = Array.from({ length: wear }, (_, index) => deterministicRoll(`${rollKey}:${String(index)}`))
    const current = before.current - durabilityWearWithEnchantments(wear, enchantment ?? [], rolls, itemKind)
    return current <= 0 ? null : { ...before, current }
  }
  const metadataAfterWear = (
    metadata: Readonly<{ name: string | null; enchantment: EnchantedItem | null }>,
    durability: Readonly<{ current: number; max: number }> | null,
  ): Readonly<{ name: string | null; enchantment: EnchantedItem | null }> => durability === null
    ? { name: null, enchantment: null }
    : { ...metadata, enchantment: metadata.enchantment === null ? null : { ...metadata.enchantment, durability: { ...durability } } }

  /** Wears the tool that struck; `false` when the slot holds nothing a blow wears. */
  const wearMeleeTool = (player: PlayerId, inventory: MutableInventoryState, slot: number, rollKey: string): boolean => {
    const stack = inventory.slots[slot]
    if (stack === null || stack === undefined || !isItemType(stack.item) || !isMeleeTool(stack.item)) return false
    // A picked-up stack carries its own durability, and a crafted one has none recorded yet.
    const before = inventory.durability[slot] ?? stack.durability ?? durabilityForItem(stack.item)
    if (before === null) return false
    const metadata = inventorySlotMetadata(player, slot)
    const after = durabilityAfterWear(before, MELEE_TOOL_WEAR, metadata.enchantment, 'tool', rollKey)
    if (after === null) inventory.slots[slot] = null
    inventory.durability[slot] = after
    if (metadata.name !== null || metadata.enchantment !== null) setInventorySlotMetadata(player, slot, metadataAfterWear(metadata, after))
    return true
  }
  /** Wears each armour piece one blow struck; `false` when the player wears none. */
  const wearArmor = (player: PlayerId, inventory: MutableInventoryState, wear: number, rollKey: string): boolean => {
    let worn = false
    for (const slot of EQUIPMENT_SLOTS) {
      const stack = inventory.equipment[slot]
      const before = stack?.durability
      if (slot === 'offhand' || stack === null || before === undefined) continue
      const metadata = equipmentSlotMetadata(player, slot)
      const after = durabilityAfterWear(before, wear, metadata.enchantment, 'armor', `${rollKey}:${slot}`)
      inventory.equipment[slot] = after === null ? null : { ...stack, durability: after }
      if (metadata.name !== null || metadata.enchantment !== null) setEquipmentSlotMetadata(player, slot, metadataAfterWear(metadata, after))
      worn = true
    }
    return worn
  }

  const witherSnapshot = (): WitherWireMessage => ({
    _tag: 'WitherSnapshot',
    revision: witherRevision,
    snapshot: snapshotWitherRuntime(witherState),
  })

  const enderDragonSnapshot = (): EnderDragonWireMessage => ({
    _tag: 'EnderDragonSnapshot',
    revision: enderDragonRevision,
    snapshot: enderDragonState,
  })

  const snapshot = (): WorldSnapshot => ({
    _tag: 'WorldSnapshot',
    world: worldId,
    seed: options.seed,
    revision,
    players: [...players.values()].map((player) => ({ ...player })),
    blocks: [...blocks.values()].map(({ at, block }) => ({ world: worldId, at, block })),
    poweredRails: poweredRailSnapshot(),
    levers: leverSnapshot(),
  })

  const replicatedSnapshotFrame = (): Result.Result<WireText, MultiplayerServerCoreFailure> => {
    const reads: Array<ReplicatedWorldSnapshot['blocks'][number]> = []
    for (const { at } of blocks.values()) {
      const position = Schema.decodeUnknownResult(BlockPositionSchema)(at)
      if (Result.isFailure(position)) return Result.fail({ _tag: 'BlockBatchSchemaFailure', failure: position.failure })
      if (at.y < 0 || at.y >= CHUNK_HEIGHT) {
        reads.push({ dimension, position: position.success, reading: { _tag: 'OutOfWorld' } })
      } else if (!world.isLoaded(at)) {
        reads.push({ dimension, position: position.success, reading: { _tag: 'ChunkNotLoaded' } })
      } else {
        const cell = world.readCell(at)
        if (Result.isFailure(cell)) return Result.fail(cell.failure)
        reads.push({ dimension, position: position.success, reading: { _tag: 'Block', block: cell.success.block }, state: cell.success.state })
      }
    }
    const encoded = encodeFrame({ _tag: 'ReplicatedWorldSnapshot', world: worldId, revision: blockRevisions().world, owners: [], blocks: reads }, replicatedOwners)
    return Result.isFailure(encoded) ? Result.fail({ _tag: 'WorldWriteEncodingFailure', failure: encoded.failure }) : Result.succeed(encoded.success)
  }

  const authoritativeSnapshot = (): AuthoritativeSnapshot => ({
    _tag: 'AuthoritativeSnapshot',
    world: worldId,
    revision,
    inventories: [...inventories].map(([player, state]) => ({ player, state: inventorySnapshot(state) })),
    vitals: [...vitals].map(([player, state]) => ({ player, state: vitalsSnapshot(state) })),
    timeWeather: { ...timeWeather },
    containers: storageSnapshot().containers.map(containerSnapshot),
    furnaces: [...furnaces.values()].map(furnaceSnapshot),
    villagerTrades,
    entities: [...entities.values()],
  })

  const isInBounds = ({ x, y, z }: BlockPos): boolean =>
    x >= bounds.minX && x <= bounds.maxX &&
    y >= 0 && y < CHUNK_HEIGHT && y >= bounds.minY && y <= bounds.maxY &&
    z >= bounds.minZ && z <= bounds.maxZ

  const isBlockWithinReach = (player: MutablePlayer, at: BlockPos): boolean => {
    const distance = Math.hypot(
      player.at.x - (at.x + 0.5),
      player.at.y - (at.y + 0.5),
      player.at.z - (at.z + 0.5),
    )
    return Number.isFinite(distance) && distance <= BLOCK_INTERACTION_RANGE
  }

  const isFacilityWithinReach = (player: MutablePlayer, at: BlockPos): boolean => {
    const eye = { x: player.at.x, y: player.at.y + EYE_LEVEL_OFFSET, z: player.at.z }
    const gap = (point: number, cell: number): number => Math.max(cell - point, 0, point - (cell + 1))
    return Math.hypot(gap(eye.x, at.x), gap(eye.y, at.y), gap(eye.z, at.z)) <= BLOCK_INTERACTION_RANGE
  }

  const hasReachableFacility = (player: MutablePlayer, facility: 'anvil' | 'enchanting_table'): Result.Result<boolean, MultiplayerServerCoreFailure> => {
    const eye = { x: player.at.x, y: player.at.y + EYE_LEVEL_OFFSET, z: player.at.z }
    const minX = Math.ceil(eye.x - BLOCK_INTERACTION_RANGE) - 1
    const minY = Math.ceil(eye.y - BLOCK_INTERACTION_RANGE) - 1
    const minZ = Math.ceil(eye.z - BLOCK_INTERACTION_RANGE) - 1
    for (let dx = 0; dx < 12; dx += 1) {
      for (let dy = 0; dy < 12; dy += 1) {
        for (let dz = 0; dz < 12; dz += 1) {
          const at = { x: minX + dx, y: minY + dy, z: minZ + dz }
          if (!isInBounds(at) || !isFacilityWithinReach(player, at)) continue
          const block = blockAt(at)
          if (Result.isFailure(block)) return Result.fail(block.failure)
          if (block.success === facility) return Result.succeed(true)
        }
      }
    }
    return Result.succeed(false)
  }



  const environmentalContactsAt = (at: PlayerSnapshot['at']): Result.Result<ReadonlyArray<EnvironmentalContact>, MultiplayerServerCoreFailure> => {
    const minX = at.x - PLAYER_HALF_WIDTH
    const maxX = at.x + PLAYER_HALF_WIDTH
    const minY = at.y
    const maxY = at.y + PLAYER_HEIGHT
    const minZ = at.z - PLAYER_HALF_WIDTH
    const maxZ = at.z + PLAYER_HALF_WIDTH
    const contacts = new Map<'lava' | 'cactus', EnvironmentalContact>()
    const overlaps = (minimum: number, maximum: number, cell: number): boolean =>
      minimum < cell + 1 - COLLISION_EPSILON && maximum > cell + COLLISION_EPSILON
    const gap = (minimum: number, maximum: number, cell: number): number => {
      if (maximum < cell) return cell - maximum
      if (minimum > cell + 1) return minimum - (cell + 1)
      return 0
    }

    for (let x = Math.floor(minX); x < Math.ceil(maxX); x += 1) {
      for (let y = Math.floor(minY); y < Math.ceil(maxY); y += 1) {
        for (let z = Math.floor(minZ); z < Math.ceil(maxZ); z += 1) {
          const blockResult = blockAt({ x, y, z })
          if (Result.isFailure(blockResult)) return Result.fail(blockResult.failure)
          const block = blockResult.success
          if (block !== 'lava' && block !== 'cactus') continue
          const blockId = blockIdOf(block)
          if (Option.isNone(blockId)) {
            return Result.fail({ _tag: 'BlockRegistryLookupFailure', operation: 'environmental-contact', block })
          }
          const contactDamageResult = propertyOfBlockId(blockId.value, 'contactDamage')
          if (Result.isFailure(contactDamageResult)) {
            return Result.fail({ _tag: 'BlockRegistryFailure', failure: contactDamageResult.failure })
          }
          const contactDamage = contactDamageResult.success
          const touches = block === 'lava'
            ? overlaps(minX, maxX, x) && overlaps(minY, maxY, y) && overlaps(minZ, maxZ, z)
            : overlaps(minY, maxY, y)
              && ((gap(minX, maxX, x) <= COLLISION_EPSILON && overlaps(minZ, maxZ, z))
                || (gap(minZ, maxZ, z) <= COLLISION_EPSILON && overlaps(minX, maxX, x)))
          if (touches) contacts.set(block, { block, contactDamage })
        }
      }
    }
    return Result.succeed([...contacts.values()])
  }

  const readPistonCell = (at: BlockPos): Result.Result<PistonCellRead, MultiplayerServerCoreFailure> => {
    if (!isInBounds(at)) return Result.succeed({ kind: 'out-of-world' })
    const block = blockAt(at)
    if (Result.isFailure(block)) return Result.fail(block.failure)
    return Result.succeed(block.success === null ? { kind: 'empty' } : { kind: 'block', block: block.success })
  }

  const fishingEnvironmentAt = (water: BlockPos): Result.Result<Readonly<{ hasWater: boolean; hasSkyAccess: boolean; isRaining: boolean; isOpenWater: boolean }>, MultiplayerServerCoreFailure> => {
    let hasSkyAccess = true
    for (let y = water.y + 1; y <= bounds.maxY; y += 1) {
      const block = blockAt({ x: water.x, y, z: water.z })
      if (Result.isFailure(block)) return Result.fail(block.failure)
      if (block.success !== null) {
        hasSkyAccess = false
        break
      }
    }
    const block = blockAt(water)
    if (Result.isFailure(block)) return Result.fail(block.failure)
    return Result.succeed({
      hasWater: block.success === 'water',
      hasSkyAccess,
      isRaining: timeWeather.weather === 'rain' || timeWeather.weather === 'thunder',
      isOpenWater: false,
    })
  }

  const disturbFallingBlocks = (positions: Iterable<BlockPos>): void => {
    for (const at of positions) {
      if (!isInBounds(at)) continue
      const key = positionKey(at)
      if (!fallingPending.has(key)) fallingPending.set(key, { ...at })
    }
  }

  /** The next falling-block moves, planned from current blocks; `commit` applies them and clears their pending cells. */
  const planPendingFallingBlocks = (): Result.Result<Readonly<{ moved: boolean; discard: () => void; commit: () => Result.Result<BlockCommit | undefined, MultiplayerServerCoreFailure> }>, MultiplayerServerCoreFailure> => {
    const targets = Array.from(fallingPending.values()).slice(0, FALLING_BLOCK_MOVES_PER_TICK)
    let registryLookupFailure: string | undefined
    let blockReadFailure: MultiplayerServerCoreFailure | undefined
    const moves = planFallingBlockMoves(targets, (at) => {
      if (!isInBounds(at)) return undefined
      const blockResult = blockAt(at)
      if (Result.isFailure(blockResult)) {
        blockReadFailure ??= blockResult.failure
        return undefined
      }
      const block = blockResult.success
      if (block !== null && !isBlockType(block)) {
        registryLookupFailure ??= block
        return undefined
      }
      const blockId = blockIdOf(block ?? 'air')
      if (Option.isNone(blockId)) {
        registryLookupFailure ??= block ?? 'air'
        return undefined
      }
      return blockId.value
    })
    if (blockReadFailure !== undefined) return Result.fail(blockReadFailure)
    if (registryLookupFailure !== undefined) {
      return Result.fail({
        _tag: 'BlockRegistryLookupFailure',
        operation: 'falling-block',
        block: registryLookupFailure,
      })
    }
    const resolvedMoves: Array<Readonly<{ source: BlockPos; target: BlockPos; block: string }>> = []
    for (const move of moves) {
      const blockId = BlockId.result(move.blockId)
      if (Result.isFailure(blockId)) {
        return Result.fail({ _tag: 'BlockIdFailure', failure: blockId.failure })
      }
      const blockResult = blockTypeOfId(blockId.success)
      if (Result.isFailure(blockResult)) {
        return Result.fail({ _tag: 'BlockRegistryFailure', failure: blockResult.failure })
      }
      if (blockResult.success === undefined) {
        return Result.fail({ _tag: 'UnresolvedBlockId', blockId: move.blockId })
      }
      resolvedMoves.push({ source: move.source, target: move.target, block: blockResult.success })
    }
    const discard = (): void => { for (const target of targets) fallingPending.delete(positionKey(target)) }
    return Result.succeed({
      moved: resolvedMoves.length > 0,
      discard,
      commit: () => {
        const edits = new Map<string, BlockOverride>()
        for (const move of resolvedMoves) edits.set(positionKey(move.source), { at: move.source, block: null })
        for (const move of resolvedMoves) edits.set(positionKey(move.target), { at: move.target, block: move.block })
        const committed = edits.size === 0 ? Result.succeed(undefined) : commitBlockEdits([...edits.values()])
        if (Result.isFailure(committed)) return Result.fail(committed.failure)
        discard()
        for (const move of resolvedMoves) {
          disturbFallingBlocks([{ x: move.target.x, y: move.target.y - 1, z: move.target.z }, move.source])
        }
        return committed
      },
    })
  }

  const containerIdAt = (at: BlockPos): string =>
    `${String(worldId)}:${String(at.x)},${String(at.y)},${String(at.z)}`

  const furnaceIdAt = (at: BlockPos): string =>
    JSON.stringify([worldId, at.x, at.y, at.z])

  const parseContainerId = (containerId: string): BlockPos | null => {
    const match = /^([\s\S]+):(-?\d+),(-?\d+),(-?\d+)$/.exec(containerId)
    if (match === null || match[0] !== containerId || match[1] !== worldId) return null
    const at = { x: Number(match[2]), y: Number(match[3]), z: Number(match[4]) }
    if (!Number.isSafeInteger(at.x) || !Number.isSafeInteger(at.y) || !Number.isSafeInteger(at.z)) return null
    return isInBounds(at) && containerIdAt(at) === containerId ? at : null
  }

  const parseFurnaceId = (furnaceId: string): BlockPos | null => {
    let parsed: unknown
    try {
      parsed = JSON.parse(furnaceId)
    } catch {
      return null
    }
    if (
      !Array.isArray(parsed) ||
      parsed.length !== 4 ||
      parsed[0] !== worldId ||
      typeof parsed[1] !== 'number' ||
      typeof parsed[2] !== 'number' ||
      typeof parsed[3] !== 'number' ||
      !Number.isSafeInteger(parsed[1]) ||
      !Number.isSafeInteger(parsed[2]) ||
      !Number.isSafeInteger(parsed[3])
    ) return null
    const at = { x: parsed[1], y: parsed[2], z: parsed[3] }
    return isInBounds(at) && furnaceIdAt(at) === furnaceId ? at : null
  }

  const facilityIsAccessible = (
    player: PlayerId,
    at: BlockPos,
    expectedBlock: ContainerKind | 'furnace' | 'brewing_stand',
  ): Result.Result<CommandRejectionReason | null, MultiplayerServerCoreFailure> => {
    const actor = players.get(player)
    if (actor === undefined) return Result.succeed('resource-not-found')
    const block = blockAt(at)
    if (Result.isFailure(block)) return Result.fail(block.failure)
    if (actor.world !== worldId || block.success !== expectedBlock) return Result.succeed('invalid-command')
    return Result.succeed(isFacilityWithinReach(actor, at) ? null : 'out-of-range')
  }

  const persistentState = (): MultiplayerServerState => ({
    revision,
    blocks: [...blocks.values()].map((mutation) => ({ ...mutation, at: { ...mutation.at } })),
    poweredRails: poweredRailSnapshot(),
    levers: leverSnapshot(),
    inventories: [...inventories].map(([player, state]) => ({ player, state: inventorySnapshot(state) })),
    vitals: [...vitals].map(([player, state]) => ({ player, state: vitalsSnapshot(state) })),
    timeWeather: { ...timeWeather },
    weatherClock: { ...weatherClock },
    containers: persistentContainers(),
    furnaces: [...furnaces.values()].map(furnaceSnapshot),
    villagerTrades,
    entities: [...entities.values()],
    ...(thrownItems.size === 0 ? {} : { thrownItems: [...thrownItems] }),
    eyeOfEnderRecoveries: [...eyeOfEnderRecoveries.values()].map((recovery) => ({
      entityId: recovery.entityId,
      at: { ...recovery.at },
      remainingSecs: recovery.remainingSecs,
    })),
    playerPositions: [...playerPositions].map(([player, position]) => ({
      player,
      at: { ...position.at },
      facing: { ...position.facing },
    })),
    playerSequences: [...playerSequences].map(([player, sequence]) => ({ player, sequence })),
    wither: snapshotWitherRuntime(witherState),
    witherRevision,
    enderDragon: enderDragonState,
    enderDragonRevision,
    brewingStands: [...brewingStands.values()].map(({ at, state }) => ({ at: { ...at }, state })),
    statusEffects: [...statusEffects].map(([player, state]) => ({ player, state: copyStatusEffectState(state) })),
    anvilNames: [...anvilNames].map(([player, names]) => ({
      player,
      names: [...names].sort(([left], [right]) => left - right).map(([slot, name]) => ({ slot, name })),
    })),
    enchantments: [...enchantments].map(([player, state]) => ({
      player,
      seed: state.seed,
      items: [...state.items].sort(([left], [right]) => left - right).map(([slot, item]) => ({ slot, item })),
    })),
  })

  const notifyStateChanged = (): void => options.onStateChanged?.(persistentState())

  const containerAt = (position: BlockPos): Result.Result<Container | undefined, MultiplayerServerCoreFailure> => {
    if (!isInBounds(position)) return Result.succeed(undefined)
    const block = blockAt(position)
    if (Result.isFailure(block)) return Result.fail(block.failure)
    const expectedKind = containerKindForBlock(block.success ?? '')
    const container = storedContainerAt(position)
    return Result.succeed(expectedKind === undefined || container?.kind !== expectedKind ? undefined : container)
  }

  const readContainerSlots = (at: BlockPos): Result.Result<ReadonlyArray<ContainerSlotSnapshot> | undefined, MultiplayerServerCoreFailure> => {
    const container = containerAt(at)
    if (Result.isFailure(container)) return Result.fail(container.failure)
    return Result.succeed(container.success?.slots.map((stack) => stack === null
      ? { count: 0, maxStack: 64 }
      : { count: stack.count, maxStack: maxStackCountForStack(stack) }))
  }

  const commitStorage = (container: Container): Result.Result<BlockCommitDelta, MultiplayerServerCoreFailure> => {
    const snapshot = storageSnapshot()
    const candidate = Schema.decodeUnknownResult(ContainerStorageSnapshotSchema)({
      version: snapshot.version, containers: snapshot.containers.map((current) => current.id === container.id ? container : current),
    })
    if (Result.isFailure(candidate)) return Result.fail({ _tag: 'ContainerStorageFailure', failure: candidate.failure })
    const committed = options.parts.commitContainerStorage(worldWrite.success, candidate.success)
    return Result.mapError(committed, (failure): MultiplayerServerCoreFailure => ({ _tag: 'ContainerStorageFailure', failure }))
  }

  const broadcastStorageClock = (delta: BlockCommitDelta): void => {
    broadcastFrame(Result.getOrThrow(encodeFrame({
      _tag: 'ReplicatedWorldDelta', world: delta.world, revision: delta.revision, changes: [], blockChanges: [],
    }, replicatedOwners)))
  }

  const applyItemDropperTrigger = (at: BlockPos, kind: 'dispenser' | 'dropper'): Result.Result<boolean, MultiplayerServerCoreFailure> => {
    if (!isInBounds(at)) return Result.succeed(false)
    const block = blockAt(at)
    if (Result.isFailure(block)) return Result.fail(block.failure)
    if (block.success !== kind) return Result.succeed(false)
    const container = storedContainerAt(at)
    if (container?.kind !== kind) return Result.succeed(false)
    const slot = container.slots.findIndex((stack) => stack !== null)
    if (slot < 0) return Result.succeed(false)
    const source = container.slots[slot]
    if (source === null || source === undefined) return Result.succeed(false)
    if (hasNondefaultContainerComponents(source)) return Result.fail({ _tag: 'UnsupportedContainerItemComponents', containerId: containerIdAt(at), slot })
    const reserved = revisionAfter(1)
    if (Result.isFailure(reserved)) return Result.fail(reserved.failure)
    const entity: AuthoritativeEntityState = {
      _tag: 'item-drop',
      entityId: makeEntityId(`${kind}:${positionKey(at)}:drop:${String(reserved.success)}:${String(slot)}`),
      at: { x: at.x + 0.5, y: at.y + 0.5, z: at.z - 0.25 },
      stack: { ...wireContainerStack(source), item: source.item, count: 1 },
    }
    const outside = firstOutsideAddressableCells(positionsOfWrite({ _tag: 'entity', entity }))
    if (outside !== undefined) return Result.fail(outside)
    const slots = [...container.slots]
    if (source.count === 1) slots[slot] = null
    else {
      const remainder = itemStack(source.item, source.count - 1, { components: source.components })
      if (Result.isFailure(remainder)) return Result.fail({ _tag: 'ItemStackFailure', failure: remainder.failure })
      slots[slot] = { ...remainder.success, durability: source.durability }
    }
    const next = { ...container, slots }
    const committed = commitStorage(next)
    if (Result.isFailure(committed)) return Result.fail(committed.failure)
    Result.getOrThrow(writePositions([{ _tag: 'entity', entity }]))
    Result.getOrThrow(advanceRevision())
    notifyStateChanged()
    broadcastStorageClock(committed.success)
    broadcast({ _tag: 'ContainerDelta', world: worldId, revision, state: containerSnapshot(next) })
    broadcast({ _tag: 'EntitySpawnDelta', world: worldId, revision, entity })
    return Result.succeed(true)
  }

  const readHopperState = (at: BlockPos): Result.Result<Readonly<{ facing: BlockStateFacing; enabled: boolean }>, MultiplayerServerCoreFailure> => {
    const cell = world.readCell(at)
    if (Result.isFailure(cell)) return Result.fail(cell.failure)
    const state = decodeBlockState(cell.success.block, cell.success.state)
    if (Result.isFailure(state)) return Result.fail({ _tag: 'SavedBlockStateFailure', at, failure: state.failure })
    const hopper = Schema.decodeUnknownResult(Schema.Struct({ facing: BlockStateFacingSchema, enabled: Schema.Boolean }))(state.success)
    return Result.mapError(hopper, (failure): MultiplayerServerCoreFailure => ({ _tag: 'SavedBlockStateFailure', at, failure }))
  }

  const applyHopperEvents = (runtime: RedstoneWorldRuntimeService): Effect.Effect<Result.Result<void, MultiplayerServerCoreFailure>> => Effect.gen(function* () {
    const events = yield* runtime.drainHopperTransferEvents
    if (events.length === 0) return Result.succeed(undefined)
    const beforeStorage = storageSnapshot()
    const contexts = new Map<string, ReturnType<RedstoneHostLookup['readHopperTransferContext']>>()
    const cells = new Map<string, ResultSuccess<ReturnType<typeof world.readCell>>>()
    const adjacent = (at: BlockPos): Result.Result<ReturnType<RedstoneHostLookup['readHopperTransferContext']>['sourceAbove'], MultiplayerServerCoreFailure> => {
      const container = containerAt(at)
      if (Result.isFailure(container)) return Result.fail(container.failure)
      if (container.success === undefined) return Result.succeed(null)
      const kind = container.success.kind
      const position = Schema.decodeUnknownResult(BlockPositionSchema)(at)
      return Result.mapError(Result.map(position, (position) => ({ address: { dimension: hostDimension, position }, kind })),
        (failure): MultiplayerServerCoreFailure => ({ _tag: 'BlockBatchSchemaFailure', failure }))
    }
    for (const event of events) {
      const cell = world.readCell(event.position)
      if (Result.isFailure(cell)) return Result.fail(cell.failure)
      cells.set(positionKey(event.position), cell.success)
      const hopper = readHopperState(event.position)
      if (Result.isFailure(hopper)) return Result.fail(hopper.failure)
      const offsets: Record<BlockStateFacing, readonly [number, number, number]> = { down: [0, -1, 0], up: [0, 1, 0], north: [0, 0, -1], south: [0, 0, 1], west: [-1, 0, 0], east: [1, 0, 0] }
      const offset = offsets[hopper.success.facing]
      const above = adjacent({ x: event.position.x, y: event.position.y + 1, z: event.position.z })
      if (Result.isFailure(above)) return Result.fail(above.failure)
      const facing = adjacent({ x: event.position.x + offset[0], y: event.position.y + offset[1], z: event.position.z + offset[2] })
      if (Result.isFailure(facing)) return Result.fail(facing.failure)
      contexts.set(positionKey(event.position), { powered: !hopper.success.enabled, sourceAbove: above.success, destinationFacing: facing.success })
    }
    const expected = blockRevisions()
    const stagedEdits = new Map<string, WorldWriteBatch['edits'][number]>()
    const preparedCells = new Map<string, Readonly<{ beforeState: EncodedBlockState; afterState: EncodedBlockState }>>()
    const previewChanges = new Map<string, PreparedBlockBatch['previewChanges'][number]>()
    const prepare = (edits: ReadonlyArray<BlockOverride>, revisions = expected): Result.Result<WorldWriteBatch, MultiplayerServerCoreFailure> => {
      const prepared = prepareBlockBatch(edits, revisions)
      if (Result.isFailure(prepared)) return Result.fail(prepared.failure)
      for (const edit of prepared.success.batch.edits) stagedEdits.set(positionKey(edit.position), edit)
      for (const [key, state] of prepared.success.prepared) preparedCells.set(key, state)
      for (const change of prepared.success.previewChanges) previewChanges.set(positionKey(change.position), change)
      const preview = encodeFrame({ _tag: 'ReplicatedWorldDelta', world: worldId, revision: expected.world + 1, changes: [], blockChanges: [...previewChanges.values()] }, replicatedOwners)
      if (Result.isFailure(preview)) return Result.fail({ _tag: 'WorldWriteEncodingFailure', failure: preview.failure })
      return Result.succeed(prepared.success.batch)
    }
    const lookup: RedstoneHostLookup = {
      isLeverActive: (at) => Result.getOrThrow(isLeverActive(at)),
      isPoweredRailPowered: (at) => Result.getOrThrow(isPoweredRailPowered(at)),
      readContainerSlots: (at) => {
        const slots = Result.getOrThrow(readContainerSlots(at))
        return slots === undefined ? undefined : Result.getOrThrow(Schema.decodeUnknownResult(Schema.Array(ContainerSlotSchema))(slots))
      },
      readHopperBlockId: (at) => Option.getOrThrow(Option.fromUndefinedOr(cells.get(positionKey(at)))).block,
      readHopperTransferContext: (at) => Option.getOrThrow(Option.fromUndefinedOr(contexts.get(positionKey(at)))),
      readPistonCell: (at) => Result.getOrThrow(readPistonCell(at)),
    }
    let ownRevisionFailure: MultiplayerServerCoreFailure | undefined
    let committed: BlockCommitDelta | undefined
    let frame: WireText | undefined
    const port: RedstoneHostWritePort<MultiplayerServerCoreFailure> = {
      coordinator: {
        ...worldWrite.success.coordinator,
        commit: (request) => Effect.gen(function* () {
          const containers = request.changes.find((change) => change.ownerId === CONTAINER_STORAGE_REPLICATED_OWNER_ID)
          if (containers !== undefined && JSON.stringify(containers.state) !== JSON.stringify(beforeStorage)) {
            const reserved = revisionAfter(1)
            if (Result.isFailure(reserved)) {
              ownRevisionFailure = reserved.failure
              // This public port admits only native commit errors; cancellation lets the helper restore its staged events.
              return yield* Effect.interrupt
            }
          }
          let validatedRequest = request
          if (request.blockWrite !== undefined) {
            const edits: Array<WorldWriteBatch['edits'][number]> = []
            for (const edit of request.blockWrite.edits) {
              const staged = stagedEdits.get(positionKey(edit.position))
              if (staged === undefined || staged.block !== edit.block) {
                return yield* Effect.die(new Error('Hopper commit does not match its staged block edit', { cause: { edit, staged } }))
              }
              // The pinned HopperService intent codec omits state; restore the host's validated state at publication.
              edits.push(staged.state === undefined
                ? { position: edit.position, block: edit.block }
                : { position: edit.position, block: edit.block, state: staged.state })
            }
            validatedRequest = { ...request, blockWrite: { ...request.blockWrite, edits } }
          }
          const delta = yield* commitCoordinatorRequest(worldWrite.success.coordinator, validatedRequest)
          const blockChanges = delta.blockChanges.map((change) => {
            const prepared = Option.getOrThrow(Option.fromUndefinedOr(preparedCells.get(positionKey(change.position))))
            const block = change.after === AIR_BLOCK_ID ? null : Option.getOrThrow(Option.fromUndefinedOr(Result.getOrThrow(blockTypeOfId(change.after))))
            blocks.record(change.state === undefined ? { at: change.position, block } : { at: change.position, block, state: change.state })
            return { dimension: change.dimension, position: change.position, before: change.before, after: change.after, beforeState: prepared.beforeState, afterState: prepared.afterState }
          })
          frame = Result.getOrThrow(encodeFrame({ _tag: 'ReplicatedWorldDelta', world: delta.world, revision: delta.revision, changes: [], blockChanges }, replicatedOwners))
          committed = delta
          return delta
        }),
      },
      hopperService: storageServices.hoppers,
      buildHopperBlockWrite: (event, id, revisions) => {
        const cell = Option.getOrThrow(Option.fromUndefinedOr(cells.get(positionKey(event.position))))
        const state = decodeBlockState(id, cell.state)
        if (Result.isFailure(state)) return Result.fail({ _tag: 'SavedBlockStateFailure', at: event.position, failure: state.failure })
        return prepare([{ at: event.position, block: 'hopper', state: state.success }], { world: revisions.expectedRevision, dimension: revisions.expectedDimensionRevision })
      },
      // The host drains every non-hopper queue before this bridge runs.
      buildCommitRequest: () => options.parts.dieUnexpectedRedstoneRequest(),
    }
    yield* runtime.restoreEvents({ hopper: events, trigger: [], lamp: [], powered: [], piston: [] })
    const attempted = yield* Effect.exit(Effect.result(applyRedstoneHostEvents(runtime, [{ dimension: hostDimension, lookup }], port)))
    if (Exit.isFailure(attempted)) {
      if (ownRevisionFailure !== undefined && Cause.hasInterruptsOnly(attempted.cause)) {
        yield* runtime.drainHopperTransferEvents
        return Result.fail(ownRevisionFailure)
      }
      return yield* Effect.failCause(attempted.cause)
    }
    const applied = attempted.value
    if (Result.isFailure(applied)) {
      yield* runtime.drainHopperTransferEvents
      return Result.fail({ _tag: 'HopperFailure', failure: applied.failure })
    }
    if (committed !== undefined) {
      const changed = storageSnapshot().containers.filter((container) =>
        JSON.stringify(beforeStorage.containers.find((before) => before.id === container.id)) !== JSON.stringify(container))
      if (changed.length > 0) Result.getOrThrow(advanceRevision())
      notifyStateChanged()
      if (frame !== undefined) broadcastFrame(frame)
      for (const container of changed) broadcast({ _tag: 'ContainerDelta', world: worldId, revision, state: containerSnapshot(container) })
    }
    return Result.succeed(undefined)
  })

  const applyDispenserTrigger = (at: BlockPos): Result.Result<boolean, MultiplayerServerCoreFailure> => applyItemDropperTrigger(at, 'dispenser')

  const applyDropperTrigger = (at: BlockPos): Result.Result<boolean, MultiplayerServerCoreFailure> => applyItemDropperTrigger(at, 'dropper')

  const applyRedstoneBlockState = (
    at: BlockPos,
    expectedBlocks: ReadonlySet<RedstoneStatefulBlock>,
    nextBlock: RedstoneStatefulBlock,
  ): Result.Result<boolean, MultiplayerServerCoreFailure> => {
    if (!isInBounds(at)) return Result.succeed(false)
    const currentBlock = blockAt(at)
    if (Result.isFailure(currentBlock)) return Result.fail(currentBlock.failure)
    if (!isRedstoneStatefulBlock(currentBlock.success) || !expectedBlocks.has(currentBlock.success) || currentBlock.success === nextBlock) return Result.succeed(false)

    const reserved = revisionAfter(1)
    if (Result.isFailure(reserved)) return Result.fail(reserved.failure)
    const currentId = Option.getOrThrow(overrideBlockId(currentBlock.success))
    const encoded = world.encodedStateAt(at)
    if (Result.isFailure(encoded)) return Result.fail(encoded.failure)
    const state = decodeBlockState(currentId, encoded.success)
    if (Result.isFailure(state)) return Result.fail({ _tag: 'SavedBlockStateFailure', at, failure: state.failure })
    const nextState = { ...state.success }
    // door_open encodes openness in its id and has no open property; the shared facing/half/hinge remain.
    if (nextBlock === 'door_open') delete nextState.open
    const committed = commitBlockEdits([{ at, block: nextBlock, state: nextState }])
    if (Result.isFailure(committed)) return Result.fail(committed.failure)
    Result.getOrThrow(advanceRevision())
    notifyStateChanged()
    broadcastBlockCommit(committed.success, revision)
    return Result.succeed(true)
  }

  const isPoweredRailPowered = (at: BlockPos): Result.Result<boolean, MultiplayerServerCoreFailure> => {
    const block = blockAt(at)
    if (Result.isFailure(block)) return Result.fail(block.failure)
    return Result.succeed(block.success === 'powered_rail' && (poweredRails.get(positionKey(at))?.powered ?? false))
  }

  const isLeverActive = (at: BlockPos): Result.Result<boolean, MultiplayerServerCoreFailure> => {
    const block = blockAt(at)
    if (Result.isFailure(block)) return Result.fail(block.failure)
    return Result.succeed(block.success === 'lever' && (levers.get(positionKey(at))?.active ?? false))
  }

  const applyPoweredRailState = (at: BlockPos, powered: boolean): Result.Result<boolean, MultiplayerServerCoreFailure> => {
    if (!isInBounds(at)) return Result.succeed(false)
    const block = blockAt(at)
    if (Result.isFailure(block)) return Result.fail(block.failure)
    if (block.success !== 'powered_rail') return Result.succeed(false)
    const key = positionKey(at)
    if ((poweredRails.get(key)?.powered ?? false) === powered) return Result.succeed(false)
    const advanced = advanceRevision()
    if (Result.isFailure(advanced)) return Result.fail(advanced.failure)
    poweredRails.set(key, { at: { ...at }, powered })
    notifyStateChanged()
    broadcast(snapshot())
    return Result.succeed(true)
  }

  /** Commits a validated piston plan as one authoritative world revision. */
  const applyPistonPlan = (plan: PistonMovementPlan): Result.Result<boolean, MultiplayerServerCoreFailure> => {
    if (validatePistonPlan(plan) !== undefined || !isInBounds(plan.piston)) return Result.succeed(false)
    const piston = blockAt(plan.piston)
    if (Result.isFailure(piston)) return Result.fail(piston.failure)
    if (piston.success !== 'piston') return Result.succeed(false)

    if (Result.isFailure(pistonHeadOffsetResult)) {
      return Result.fail({ _tag: 'PistonHeadOffsetFailure', failure: pistonHeadOffsetResult.failure })
    }
    const head = pistonPositionAt(plan.piston, plan.facing, pistonHeadOffsetResult.success)
    if (!isInBounds(head)) return Result.succeed(false)
    if (plan.fromState === 'extended') {
      const headBlock = blockAt(head)
      if (Result.isFailure(headBlock)) return Result.fail(headBlock.failure)
      if (headBlock.success !== 'piston_head') return Result.succeed(false)
    }
    for (const move of plan.moves) {
      if (!isInBounds(move.from) || !isInBounds(move.to)) return Result.succeed(false)
      const block = blockAt(move.from)
      if (Result.isFailure(block)) return Result.fail(block.failure)
      if (block.success !== move.block) return Result.succeed(false)
    }

    if (plan.toState === 'extended') {
      const finalTarget = plan.moves[0]?.to ?? head
      const block = blockAt(finalTarget)
      if (Result.isFailure(block)) return Result.fail(block.failure)
      if (block.success !== null) return Result.succeed(false)
    }

    const edits = new Map<string, BlockOverride>()
    for (const move of plan.moves) {
      const block = overrideBlockId(move.block)
      if (Option.isNone(block)) return Result.fail({ _tag: 'BlockOverrideNotInRegistry', at: move.from, block: move.block })
      const encoded = world.encodedStateAt(move.from)
      if (Result.isFailure(encoded)) return Result.fail(encoded.failure)
      const state = decodeBlockState(block.value, encoded.success)
      if (Result.isFailure(state)) return Result.fail({ _tag: 'SavedBlockStateFailure', at: move.from, failure: state.failure })
      edits.set(positionKey(move.to), { at: move.to, block: move.block, state: state.success })
    }
    for (const move of plan.moves) {
      if (!edits.has(positionKey(move.from))) edits.set(positionKey(move.from), { at: move.from, block: null })
    }
    if (plan.toState === 'extended') edits.set(positionKey(head), { at: head, block: 'piston_head' })
    else if (plan.moves.length === 0) edits.set(positionKey(head), { at: head, block: null })
    const reserved = revisionAfter(1)
    if (Result.isFailure(reserved)) return Result.fail(reserved.failure)
    const committed = commitBlockEdits([...edits.values()])
    if (Result.isFailure(committed)) return Result.fail(committed.failure)
    Result.getOrThrow(advanceRevision())
    notifyStateChanged()
    broadcastBlockCommit(committed.success, revision)
    return Result.succeed(true)
  }

  const ensurePlayerState = (player: PlayerId): void => {
    if (!inventories.has(player)) {
      inventories.set(player, { slots: Array.from({ length: DEFAULT_INVENTORY_SLOTS }, () => null), durability: Array.from({ length: DEFAULT_INVENTORY_SLOTS }, () => null), equipment: emptyEquipmentState(), selectedSlot: 0 })
    }
    if (!anvilNames.has(player)) anvilNames.set(player, new Map())
    if (!enchantments.has(player)) enchantments.set(player, { seed: options.seed >>> 0, items: new Map() })
    if (!vitals.has(player)) vitals.set(player, { ...DEFAULT_VITALS })
    if (!statusEffects.has(player)) statusEffects.set(player, emptyStatusEffectState())
    hungerPlayers.add(player)
  }

  const playerVitalsSnapshot = (player: PlayerId): VitalsState => {
    const state = vitals.get(player)
    if (state === undefined) throw new Error('Missing player vitals')
    return vitalsSnapshot(state)
  }

  const hungerFailure = (failure: SurvivalHungerError): MultiplayerServerCoreFailure => ({ _tag: 'SurvivalHungerFailure', failure })

  /** The core revision after `steps` more advances, or RevisionExhausted when that is not a safe integer. */
  const revisionAfter = (steps: number): Result.Result<number, MultiplayerServerCoreFailure> =>
    revisionAfterSteps('core', revision, steps)

  /** The last revision that changed something a command can depend on. A restart begins at the saved revision. */
  let commandFloor = revision

  /**
   * The only writer of `revision` and `commandFloor` after construction; a failed advance leaves both unchanged.
   * An advance raises the floor unless its caller marks it as progress.
   */
  const advanceRevision = (change: RevisionChange = 'state'): Result.Result<number, MultiplayerServerCoreFailure> => {
    const next = revisionAfter(1)
    if (Result.isSuccess(next)) {
      revision = next.success
      if (change === 'state') commandFloor = next.success
    }
    return next
  }

  /**
   * The only writer of player and entity positions after load. Every write must land in an addressable cell; the
   * writes are all checked before any is applied, so a rejected batch leaves state unchanged.
   */
  const writePositions = (writes: ReadonlyArray<PositionWrite>): Result.Result<void, PositionOutsideAddressableCells> => {
    const outside = firstOutsideAddressableCells(writes.flatMap(positionsOfWrite))
    if (outside !== undefined) return Result.fail(outside)
    for (const write of writes) {
      if (write._tag === 'entity') {
        entities.set(write.entity.entityId, write.entity)
        continue
      }
      if (write._tag === 'wither') {
        witherState = write.state
        continue
      }
      if (write._tag === 'eye-of-ender-recovery') {
        eyeOfEnderRecoveries.set(String(write.recovery.entityId), write.recovery)
        continue
      }
      write.presence.at = { ...write.at }
      write.presence.facing = { ...write.facing }
      players.set(write.presence.player, write.presence)
      playerPositions.set(write.presence.player, { at: { ...write.at }, facing: { ...write.facing } })
    }
    return Result.succeed(undefined)
  }

  // Block intents use the coordinator's clock; command revisions advance independently.
  const intentContext = (): SleepIntentContext => ({
    targetTick: Result.getOrThrow(SimulationTick.result(simulationTick)),
    expectedDimensionRevision: blockRevisions().dimension,
  })

  // Every damage source writes health to the wire vitals, so each hunger step starts from that health.
  const readHunger = (player: PlayerId, playerVitals: MutableVitalsState): Result.Result<SurvivalHungerState, MultiplayerServerCoreFailure> => {
    const healthPoints = EntityHealthPoints.result(playerVitals.health)
    if (Result.isFailure(healthPoints)) return Result.fail(hungerFailure(healthPoints.failure))
    const stored = hungerStates.get(player)
    if (stored !== undefined) return Result.succeed({ ...stored, vitals: { ...stored.vitals, healthPoints: healthPoints.success } })
    const hungerPoints = HungerPoints.result(playerVitals.hunger)
    if (Result.isFailure(hungerPoints)) return Result.fail(hungerFailure(hungerPoints.failure))
    return Result.succeed(options.parts.survivalHunger.create(
      { healthPoints: healthPoints.success, hungerPoints: hungerPoints.success },
      options.difficulty ?? DEFAULT_SURVIVAL_DIFFICULTY,
    ))
  }

  const commitHunger = (player: PlayerId, playerVitals: MutableVitalsState, after: SurvivalHungerState): void => {
    hungerStates.set(player, after)
    playerVitals.health = after.vitals.healthPoints
    playerVitals.hunger = after.vitals.hungerPoints
  }

  const applyPlayerDeaths = (
    deaths: ReadonlyArray<PlayerId>,
    nextRevision: number,
  ): ReadonlyArray<ServerDelta> => {
    const deltas: ServerDelta[] = []
    for (const player of deaths) {
      const presence = players.get(player)
      const inventory = inventories.get(player)
      const playerVitals = vitals.get(player)
      if (presence === undefined || inventory === undefined || playerVitals === undefined) continue
      for (const [slot, stack] of inventorySnapshot(inventory).slots.entries()) {
        if (stack === null) continue
        const entity: AuthoritativeEntityState = {
          _tag: 'item-drop',
          entityId: makeEntityId(`player:${String(player)}:death:${String(nextRevision)}:${String(slot)}`),
          at: { ...presence.at },
          stack: { ...stack },
        }
        // A death drop copies the stored player position, which writePositions or load validation admitted.
        Result.getOrThrow(writePositions([{ _tag: 'entity', entity }]))
        if (hasInventorySlotMetadata(player, slot)) {
          droppedItemMetadata.set(entity.entityId, inventorySlotMetadata(player, slot))
          setInventorySlotMetadata(player, slot, { name: null, enchantment: null })
        }
        deltas.push({ _tag: 'EntitySpawnDelta', world: presence.world, revision: nextRevision, entity })
      }
      for (const slot of EQUIPMENT_SLOTS) {
        const stack = inventory.equipment[slot]
        if (stack === null) continue
        const entity: AuthoritativeEntityState = {
          _tag: 'item-drop',
          entityId: makeEntityId(`player:${String(player)}:death:${String(nextRevision)}:equipment:${slot}`),
          at: { ...presence.at },
          stack: { ...stack },
        }
        // A death drop copies the stored player position, which writePositions or load validation admitted.
        Result.getOrThrow(writePositions([{ _tag: 'entity', entity }]))
        const metadata = equipmentSlotMetadata(player, slot)
        if (metadata.name !== null || metadata.enchantment !== null) {
          droppedItemMetadata.set(entity.entityId, metadata)
          setEquipmentSlotMetadata(player, slot, { name: null, enchantment: null })
        }
        inventory.equipment[slot] = null
        deltas.push({ _tag: 'EntitySpawnDelta', world: presence.world, revision: nextRevision, entity })
      }
      inventory.slots.fill(null)
      inventory.durability.fill(null)
      playerVitals.experience = 0
      const sleepEvents = sleepAuthority.setHealth(player, playerVitals.health)
      // A death only lowers the sleeper count, so no night is skipped and the revision does not advance.
      Result.getOrThrow(publishSleepEvents(sleepAuthority.snapshot().revision, sleepEvents))
      deltas.push({
        _tag: 'PlayerInventoryDelta',
        world: presence.world,
        revision: nextRevision,
        player,
        state: inventorySnapshot(inventory),
      })
      deltas.push({ _tag: 'DeathMetadata', player, anvil: { ...anvilNamesDelta(player), revision: nextRevision }, enchanting: { ...enchantmentsDelta(player), revision: nextRevision } })
    }
    return deltas
  }

  const planEat = (
    message: Extract<AuthoritativeCommand, { readonly _tag: 'PlayerVitalsCommand' }>,
    item: string,
    inventory: MutableInventoryState,
    before: SurvivalHungerState,
  ): HungerPlan => {
    if (!isItemType(item)) return { accepted: false, reason: 'insufficient-items' }
    // handleCommand already rejected a stale expectedRevision, and the intent is consumed in this same step.
    const context = intentContext()
    const result = hungerAuthority.execute({
      _tag: 'Eat',
      player: message.player,
      session: String(message.player),
      commandId: message.commandId,
      expectedRevision: message.expectedRevision,
      expectedDimensionRevision: context.expectedDimensionRevision,
      item: itemIdOf(item),
    }, context.targetTick)
    // The header is server-built from current state and itemIdOf named a registered item, so HungerAuthority accepts it.
    const intent = Result.getOrThrow(acceptedIntent(result))
    // HungerAuthority maps an Eat command only to a UseItem intent.
    const held = itemTypeOfId(Result.getOrThrow(usedItem(intent)))
    const food = resolveFoodUse({
      held,
      vitals: before.vitals,
      effectRoll: deterministicRoll(`${String(options.seed)}:${String(message.player)}:${String(message.commandId)}:food-effects`),
    })
    if (Result.isFailure(food)) return { accepted: false, reason: 'invalid-command', failure: { _tag: 'FoodUseFailure', failure: food.failure } }
    switch (food.success._tag) {
      case 'notFood':
        return { accepted: false, reason: 'insufficient-items' }
      case 'full':
      case 'dead':
        return { accepted: false, reason: 'invalid-command' }
      case 'consume': {
        if (foodDefinitionOf(held) === undefined) return { accepted: false, reason: 'invalid-command' }
        const slot = inventory.selectedSlot
        if (inventory.slots[slot]?.item !== held) return { accepted: false, reason: 'insufficient-items' }
        const { foodPoints, saturationModifier } = food.success
        return {
          accepted: true,
          operation: (hunger, state) => hunger.eat(state, foodPoints, saturationModifier),
          consumedSlot: slot,
          effects: food.success.effects,
        }
      }
    }
  }

  const planActivity = (activity: HungerActivity, amount: number, before: SurvivalHungerState): HungerPlan => {
    if (before.vitals.healthPoints <= 0) return { accepted: false, reason: 'invalid-command' }
    const input = survivalActivityInput(activity, amount)
    return { accepted: true, operation: (hunger, state) => hunger.activity(state, input), consumedSlot: undefined, effects: [] }
  }

  const executeHungerCommand = (message: Extract<AuthoritativeCommand, { readonly _tag: 'PlayerVitalsCommand' }>): CommandDecision => {
    ensurePlayerState(message.player)
    // ensurePlayerState created the vitals and inventory entries for this player.
    const playerVitals = Option.getOrThrow(Option.fromNullishOr(vitals.get(message.player)))
    const inventory = Option.getOrThrow(Option.fromNullishOr(inventories.get(message.player)))
    const before = readHunger(message.player, playerVitals)
    if (Result.isFailure(before)) return { accepted: false, reason: 'invalid-command', failure: before.failure }
    if (message.action === 'respawn' && playerVitals.health > 0) return { accepted: false, reason: 'invalid-command' }
    const plan: HungerPlan = message.action === 'respawn'
      ? { accepted: true, operation: (hunger, state) => hunger.respawn(state), consumedSlot: undefined, effects: [] }
      : message.action._tag === 'eat'
        ? planEat(message, message.action.item, inventory, before.success)
        : planActivity(message.action.activity, message.action.amount, before.success)
    if (!plan.accepted) return plan
    const stepped = plan.operation(options.parts.survivalHunger, before.success)
    if (Result.isFailure(stepped)) return { accepted: false, reason: 'invalid-command', failure: hungerFailure(stepped.failure) }
    const respawning = message.action === 'respawn'
    const currentEffects = statusEffects.get(message.player) ?? emptyStatusEffectState()
    const effectsChange = plan.effects.length > 0 || (respawning && currentEffects.effects.length > 0)
    let nextEffects = respawning ? emptyStatusEffectState() : currentEffects
    for (const effect of plan.effects) {
      // Status-effect state is load-validated or an mx-gameplay result, and resolveFoodUse validated the application.
      nextEffects = Result.getOrThrow(applyStatusEffect(nextEffects, effect)).state
    }
    const visibleEffects = statusEffectsToWire(nextEffects)
    if (Result.isFailure(visibleEffects)) return { accepted: false, reason: 'invalid-command', failure: visibleEffects.failure }
    const effectsRevision = revisionAfter(1)
    if (Result.isFailure(effectsRevision)) return { accepted: false, reason: 'invalid-command', failure: effectsRevision.failure }
    const effectsFrames = Result.all(!effectsChange ? [] : [encodeBrewing({ _tag: 'PlayerStatusEffectsDelta', world: worldId, revision: effectsRevision.success, player: message.player, state: visibleEffects.success })])
    if (Result.isFailure(effectsFrames)) return { accepted: false, reason: 'invalid-command', failure: effectsFrames.failure }
    const respawnedPlayer = respawning ? players.get(message.player) : undefined
    if (respawnedPlayer !== undefined) {
      const placed = writePositions([{ _tag: 'player', presence: respawnedPlayer, at: options.spawnAt, facing: respawnedPlayer.facing }])
      if (Result.isFailure(placed)) return { accepted: false, reason: 'invalid-command', failure: placed.failure }
    }
    commitHunger(message.player, playerVitals, stepped.success)
    if (effectsChange) statusEffects.set(message.player, nextEffects)
    if (respawning) {
      playerVitals.experience = 0
      sleepAuthority.setHealth(message.player, playerVitals.health)
    }
    const consumedSlot = plan.consumedSlot
    if (consumedSlot !== undefined) {
      // planEat located a stack in this slot before the step ran.
      const stack = Option.getOrThrow(Option.fromNullishOr(inventory.slots[consumedSlot]))
      inventory.slots[consumedSlot] = stack.count === 1 ? null : { ...stack, count: stack.count - 1 }
    }
    const presence = players.get(message.player)
    return { accepted: true, deltas: (nextRevision) => presence === undefined ? [] : [
      { _tag: 'PlayerVitalsDelta' as const, world: presence.world, revision: nextRevision, player: message.player, state: vitalsSnapshot(playerVitals) },
      ...(consumedSlot === undefined ? [] : [{ _tag: 'PlayerInventoryDelta' as const, world: presence.world, revision: nextRevision, player: message.player, state: inventorySnapshot(inventory) }]),
    ],
    frames: effectsFrames.success,
    ...(respawnedPlayer === undefined ? {} : {
      messages: () => [{
        _tag: 'PlayerMove' as const,
        player: respawnedPlayer.player,
        world: respawnedPlayer.world,
        at: { ...respawnedPlayer.at },
        facing: { ...respawnedPlayer.facing },
      }],
    }),
    }
  }

  const decideCommand = (message: AuthoritativeCommand): CommandDecision => {
    const inventory = inventories.get(message.player)
    if (inventory === undefined) return { accepted: false, reason: 'resource-not-found' }
    if ((message._tag === 'ToggleLeverCommand' || message._tag === 'InsertEyeIntoEndPortalFrameCommand'
      || message._tag === 'IgniteTntCommand' || message._tag === 'BucketUseCommand' || message._tag === 'EntityPickupCommand')
      && (vitals.get(message.player)?.health ?? 0) <= 0) return { accepted: false, reason: 'invalid-command' }
    const rejectBlockRead = (failure: MultiplayerServerCoreFailure): CommandDecision => ({
      accepted: false,
      reason: 'invalid-command',
      failure,
    })

    switch (message._tag) {
      case 'ToggleLeverCommand': {
        const actor = players.get(message.player)
        if (actor === undefined) return { accepted: false, reason: 'resource-not-found' }
        if (!isInBounds(message.lever) || !isBlockWithinReach(actor, message.lever)) {
          return { accepted: false, reason: 'out-of-range' }
        }
        const block = blockAt(message.lever)
        if (Result.isFailure(block)) return rejectBlockRead(block.failure)
        if (block.success !== 'lever') return { accepted: false, reason: 'invalid-command' }
        const key = positionKey(message.lever)
        levers.set(key, { at: { ...message.lever }, active: !(levers.get(key)?.active ?? false) })
        return { accepted: true, deltas: () => [], snapshotBroadcastRequired: true }
      }
      case 'ThrowEyeOfEnderCommand': {
        const actor = players.get(message.player)
        if (actor === undefined || dimension !== 'overworld') {
          return { accepted: false, reason: 'invalid-command' }
        }
        const inventory = inventories.get(message.player)
        if (inventory === undefined) return { accepted: false, reason: 'invalid-command' }
        const selected = inventory.slots[inventory.selectedSlot]
        if (selected?.item !== 'eye_of_ender') {
          return { accepted: false, reason: 'insufficient-items' }
        }

        const seedResult = WorldgenNoiseSeed.result(options.seed)
        if (Result.isFailure(seedResult)) {
          return {
            accepted: false,
            reason: 'invalid-command',
            failure: { _tag: 'NoiseSeedBrandFailure', failure: seedResult.failure },
          }
        }
        const x = BlockAxis.result(Math.floor(actor.at.x))
        if (Result.isFailure(x)) {
          return { accepted: false, reason: 'invalid-command', failure: { _tag: 'BlockAxisBrandFailure', axis: 'x', failure: x.failure } }
        }
        const z = BlockAxis.result(Math.floor(actor.at.z))
        if (Result.isFailure(z)) {
          return { accepted: false, reason: 'invalid-command', failure: { _tag: 'BlockAxisBrandFailure', axis: 'z', failure: z.failure } }
        }
        const site = nearestStrongholdSite(seedResult.success, x.success, z.success)
        if (Option.isNone(site)) return { accepted: false, reason: 'invalid-command' }
        const origin = { x: actor.at.x, y: actor.at.y + EYE_LEVEL_OFFSET, z: actor.at.z }
        const target = endPortalCenterForStronghold(site.value)
        const breaks = deterministicRoll(`${String(options.seed)}:${String(message.player)}:${String(message.commandId)}:eye-break`) < 0.2
        const recoveryEntityId = makeEntityId(`${String(message.player)}:eye:${String(message.commandId)}:recovery`)
        if (!breaks) {
          const thrown = writePositions([{
            _tag: 'eye-of-ender-recovery',
            recovery: { entityId: recoveryEntityId, at: eyeOfEnderDestination(origin, target), remainingSecs: EYE_OF_ENDER_FLIGHT_SECS },
          }])
          if (Result.isFailure(thrown)) return { accepted: false, reason: 'invalid-command', failure: thrown.failure }
        }

        inventory.slots[inventory.selectedSlot] = selected.count === 1
          ? null
          : { ...selected, count: selected.count - 1 }
        if (selected.count === 1) inventory.durability[inventory.selectedSlot] = null
        return {
          accepted: true,
          deltas: (nextRevision) => [{
            _tag: 'PlayerInventoryDelta',
            world: actor.world,
            revision: nextRevision,
            player: message.player,
            state: inventorySnapshot(inventory),
          }],
          messages: (nextRevision) => [{
            _tag: 'EyeOfEnderThrown',
            world: actor.world,
            revision: nextRevision,
            player: message.player,
            origin,
            target,
            breaks,
          }],
        }
      }
      case 'InsertEyeIntoEndPortalFrameCommand': {
        const actor = players.get(message.player)
        if (
          actor === undefined ||
          dimension !== 'overworld' ||
          !isInBounds(message.frame) ||
          !isBlockWithinReach(actor, message.frame)
        ) {
          return { accepted: false, reason: 'out-of-range' }
        }
        const seedResult = WorldgenNoiseSeed.result(options.seed)
        if (Result.isFailure(seedResult)) {
          return {
            accepted: false,
            reason: 'invalid-command',
            failure: { _tag: 'NoiseSeedBrandFailure', failure: seedResult.failure },
          }
        }
        const x = BlockAxis.result(message.frame.x)
        if (Result.isFailure(x)) {
          return { accepted: false, reason: 'invalid-command', failure: { _tag: 'BlockAxisBrandFailure', axis: 'x', failure: x.failure } }
        }
        const z = BlockAxis.result(message.frame.z)
        if (Result.isFailure(z)) {
          return { accepted: false, reason: 'invalid-command', failure: { _tag: 'BlockAxisBrandFailure', axis: 'z', failure: z.failure } }
        }
        const site = nearestStrongholdSite(seedResult.success, x.success, z.success)
        if (Option.isNone(site)) return { accepted: false, reason: 'invalid-command' }
        const center = endPortalCenterForStronghold(site.value)
        const isPortalFrame = END_PORTAL_FRAME_OFFSETS.some(
          ({ dx, dz }) =>
            message.frame.x === center.x + dx &&
            message.frame.y === center.y &&
            message.frame.z === center.z + dz,
        )
        const frameBlock = blockAt(message.frame)
        if (Result.isFailure(frameBlock)) return rejectBlockRead(frameBlock.failure)
        if (!isPortalFrame || frameBlock.success !== END_PORTAL_FRAME_EMPTY_BLOCK) {
          return { accepted: false, reason: 'invalid-command' }
        }

        const inventory = inventories.get(message.player)
        if (inventory === undefined) return { accepted: false, reason: 'invalid-command' }
        const selected = inventory.slots[inventory.selectedSlot]
        if (selected?.item !== 'eye_of_ender') {
          return { accepted: false, reason: 'insufficient-items' }
        }
        const portalFrameBlocks: Array<Readonly<{ at: BlockPos; block: string | null }>> = []
        for (const { dx, dz } of END_PORTAL_FRAME_OFFSETS) {
          const at = { x: center.x + dx, y: center.y, z: center.z + dz }
          const block = blockAt(at)
          if (Result.isFailure(block)) return rejectBlockRead(block.failure)
          portalFrameBlocks.push({ at, block: block.success })
        }
        const framePositionKey = positionKey(message.frame)
        const completed = portalFrameBlocks.every(({ at, block }) =>
          positionKey(at) === framePositionKey || block === END_PORTAL_FRAME_FILLED_BLOCK,
        )
        const edits: BlockOverride[] = [{ at: message.frame, block: END_PORTAL_FRAME_FILLED_BLOCK }]
        if (completed) {
          for (let x = -1; x <= 1; x += 1) {
            for (let z = -1; z <= 1; z += 1) edits.push({ at: { x: center.x + x, y: center.y, z: center.z + z }, block: END_EXIT_PORTAL_BLOCK })
          }
        }
        const committed = commitBlockEdits(edits)
        if (Result.isFailure(committed)) return rejectBlockRead(committed.failure)
        inventory.slots[inventory.selectedSlot] = selected.count === 1
          ? null
          : { ...selected, count: selected.count - 1 }
        if (selected.count === 1) inventory.durability[inventory.selectedSlot] = null
        return {
          accepted: true,
          deltas: (nextRevision) => [{
            _tag: 'PlayerInventoryDelta',
            world: actor.world,
            revision: nextRevision,
            player: message.player,
            state: inventorySnapshot(inventory),
          }],
          blockCommits: [committed.success],
        }
      }
      case 'EndPortalUseCommand': {
        const actor = players.get(message.player)
        if (actor === undefined) return { accepted: false, reason: 'resource-not-found' }
        if (!isInBounds(message.portal) || !isBlockWithinReach(actor, message.portal)) {
          return { accepted: false, reason: 'out-of-range' }
        }
        const block = blockAt(message.portal)
        if (Result.isFailure(block)) return rejectBlockRead(block.failure)
        if (block.success !== 'end_portal' || options.onEndPortalUse === undefined) {
          return { accepted: false, reason: 'invalid-command' }
        }
        return { accepted: true, deltas: () => [] }
      }
      case 'NetherPortalUseCommand': {
        const actor = players.get(message.player)
        if (actor === undefined) return { accepted: false, reason: 'resource-not-found' }
        if (!isInBounds(message.portal) || !isBlockWithinReach(actor, message.portal)) {
          return { accepted: false, reason: 'out-of-range' }
        }
        const block = blockAt(message.portal)
        if (Result.isFailure(block)) return rejectBlockRead(block.failure)
        if (block.success !== 'nether_portal' || options.onNetherPortalUse === undefined) {
          return { accepted: false, reason: 'invalid-command' }
        }
        return { accepted: true, deltas: () => [] }
      }
      case 'BowUseCommand': {
        const actor = players.get(message.player)
        if (actor === undefined) return { accepted: false, reason: 'resource-not-found' }
        const selected = inventory.slots[inventory.selectedSlot]
        if (selected?.item !== 'bow') return { accepted: false, reason: 'invalid-command' }
        if (message.action === 'start') {
          bowDrawStartedAt.set(message.player, options.now?.() ?? Date.now())
          return { accepted: true, deltas: () => [] }
        }
        const startedAt = bowDrawStartedAt.get(message.player)
        bowDrawStartedAt.delete(message.player)
        if (startedAt === undefined) return { accepted: false, reason: 'invalid-command' }
        const heldSecs = Math.max(0, (options.now?.() ?? Date.now()) - startedAt) / 1_000
        const charge = bowCharge(heldSecs)
        if (!canFireBow(heldSecs)) {
          return { accepted: true, deltas: () => [] }
        }
        const arrowSlot = inventory.slots.findIndex((stack) => stack?.item === 'arrow')
        const arrowStack = arrowSlot < 0 ? undefined : inventory.slots[arrowSlot]
        if (arrowStack?.item !== 'arrow') return { accepted: false, reason: 'insufficient-items' }
        const selectedSlot = inventory.selectedSlot
        const selectedMetadata = inventorySlotMetadata(message.player, selectedSlot)
        const bowDurability = inventory.durability[selectedSlot]
        if (!isValidDurabilityForItem('bow', bowDurability)) return { accepted: false, reason: 'invalid-command' }
        const horizontal = Math.cos(actor.facing.pitchRadians)
        const speed = 8 + 24 * charge
        const powerLevel = selectedMetadata.enchantment?.enchantments.find((enchantment) => enchantment.id === 'power')?.level
        const arrow: AuthoritativeEntityState = {
          _tag: 'arrow',
          entityId: makeEntityId(`${message.commandId}:arrow`),
          at: { x: actor.at.x, y: actor.at.y + 1.5, z: actor.at.z },
          velocity: {
            x: -Math.sin(actor.facing.yawRadians) * horizontal * speed,
            y: Math.sin(actor.facing.pitchRadians) * speed,
            z: -Math.cos(actor.facing.yawRadians) * horizontal * speed,
          },
          damage: bowDamage(charge, powerLevel === undefined ? {} : { powerLevel }),
          owner: message.player,
          ageTicks: 0,
        }
        const shot = writePositions([{ _tag: 'entity', entity: arrow }])
        if (Result.isFailure(shot)) return { accepted: false, reason: 'invalid-command', failure: shot.failure }
        inventory.slots[arrowSlot] = arrowStack.count === 1 ? null : { ...arrowStack, count: arrowStack.count - 1 }
        const nextBowDurability = bowDurability.current === 1
          ? null
          : { ...bowDurability, current: bowDurability.current - 1 }
        if (nextBowDurability === null) inventory.slots[selectedSlot] = null
        inventory.durability[selectedSlot] = nextBowDurability
        if (selectedMetadata.enchantment !== null) {
          setInventorySlotMetadata(message.player, selectedSlot, {
            ...selectedMetadata,
            enchantment: nextBowDurability === null
              ? null
              : { ...selectedMetadata.enchantment, durability: { ...nextBowDurability } },
          })
        }
        return { accepted: true, deltas: (nextRevision) => [
          { _tag: 'PlayerInventoryDelta', world: actor.world, revision: nextRevision, player: message.player, state: inventorySnapshot(inventory) },
          { _tag: 'EntitySpawnDelta', world: worldId, revision: nextRevision, entity: arrow },
        ] }
      }
      case 'IgniteTntCommand': {
        const actor = players.get(message.player)
        if (actor === undefined) return { accepted: false, reason: 'resource-not-found' }
        if (!isInBounds(message.at) || !isBlockWithinReach(actor, message.at)) {
          return { accepted: false, reason: 'out-of-range' }
        }
        const selected = inventory.slots[inventory.selectedSlot]
        if (selected?.item !== 'flint_and_steel' && selected?.item !== 'fire_charge') {
          return { accepted: false, reason: 'invalid-command' }
        }
        const block = blockAt(message.at)
        if (Result.isFailure(block)) return rejectBlockRead(block.failure)
        if (block.success !== 'tnt') return { accepted: false, reason: 'invalid-command' }
        const tnt: AuthoritativeEntityState = {
          _tag: 'primed-tnt',
          entityId: makeEntityId(`${message.commandId}:tnt`),
          at: { x: message.at.x + 0.5, y: message.at.y + 0.5, z: message.at.z + 0.5 },
          burnedSecs: 0,
          owner: message.player,
        }
        const outside = firstOutsideAddressableCells(positionsOfWrite({ _tag: 'entity', entity: tnt }))
        if (outside !== undefined) return { accepted: false, reason: 'invalid-command', failure: outside }
        const committed = commitBlockEdits([{ at: message.at, block: null }])
        if (Result.isFailure(committed)) return rejectBlockRead(committed.failure)
        Result.getOrThrow(writePositions([{ _tag: 'entity', entity: tnt }]))
        if (selected.item === 'fire_charge') {
          inventory.slots[inventory.selectedSlot] = selected.count === 1
            ? null
            : { ...selected, count: selected.count - 1 }
        }
        disturbFallingBlocks([message.at])
        return {
          accepted: true,
          worldSnapshotRequired: true,
          blockCommits: [committed.success],
          deltas: (nextRevision) => [
            ...(selected.item === 'fire_charge'
              ? [{ _tag: 'PlayerInventoryDelta' as const, world: actor.world, revision: nextRevision, player: message.player, state: inventorySnapshot(inventory) }]
              : []),
            { _tag: 'EntitySpawnDelta', world: worldId, revision: nextRevision, entity: tnt },
          ],
        }
      }
      case 'EnderPearlCommand': {
        const actor = players.get(message.player)
        const playerVitals = vitals.get(message.player)
        if (actor === undefined || playerVitals === undefined) return { accepted: false, reason: 'resource-not-found' }
        if (playerVitals.health <= 0) return { accepted: false, reason: 'invalid-command' }
        const selected = inventory.slots[inventory.selectedSlot]
        if (selected?.item !== 'ender_pearl') return { accepted: false, reason: 'invalid-command' }

        let blockReadFailure: MultiplayerServerCoreFailure | undefined
        const targetResult = targetBlockFromNumbers(
          actor.at,
          actor.facing,
          ENDER_PEARL_MAX_DISTANCE,
          (x, y, z) => {
            const block = blockAt({ x, y, z })
            if (Result.isFailure(block)) {
              blockReadFailure ??= block.failure
              return false
            }
            return block.success !== null
          },
        )
        if (blockReadFailure !== undefined) return rejectBlockRead(blockReadFailure)
        if (Result.isFailure(targetResult)) {
          return {
            accepted: false,
            reason: 'invalid-command',
            failure: { _tag: 'CameraPoseFailure', operation: 'target', failure: targetResult.failure },
          }
        }
        const target = Option.getOrUndefined(targetResult.success)
        const origin = { x: actor.at.x, y: actor.at.y + EYE_LEVEL_OFFSET, z: actor.at.z }
        const hitDistance = target === undefined
          ? undefined
          : Math.hypot(
              target.position.x + 0.5 - origin.x,
              target.position.y + 0.5 - origin.y,
              target.position.z + 0.5 - origin.z,
            )
        const directionResult = forwardVector(actor.facing)
        if (Result.isFailure(directionResult)) {
          return {
            accepted: false,
            reason: 'invalid-command',
            failure: { _tag: 'CameraPoseFailure', operation: 'forward', failure: directionResult.failure },
          }
        }
        const direction = directionResult.success
        const displacement = enderPearlDisplacement(direction.x, direction.y, direction.z, hitDistance)
        if (displacement === undefined) return { accepted: false, reason: 'invalid-command' }

        const currentEffects = statusEffects.get(message.player) ?? emptyStatusEffectState()
        const validatedEffects = Result.getOrThrow(Schema.decodeUnknownResult(ValidatedStatusEffectStateSchema)(currentEffects))
        const absorbed = absorbStatusEffectDamage(validatedEffects, ENDER_PEARL_DAMAGE * statusEffectModifiers(validatedEffects).damageTakenMultiplier)
        const effectsChanged = currentEffects.absorptionHealthPoints !== absorbed.state.absorptionHealthPoints
        const effectsRevision = revisionAfter(1)
        if (Result.isFailure(effectsRevision)) return { accepted: false, reason: 'invalid-command', failure: effectsRevision.failure }
        const effectFrames = Result.all(!effectsChanged ? [] : [Result.flatMap(statusEffectsToWire(absorbed.state), (state) => encodeBrewing({
          _tag: 'PlayerStatusEffectsDelta', world: worldId, revision: effectsRevision.success, player: message.player, state,
        }))])
        if (Result.isFailure(effectFrames)) return { accepted: false, reason: 'invalid-command', failure: effectFrames.failure }
        const landed = writePositions([{
          _tag: 'player',
          presence: actor,
          at: { x: actor.at.x + displacement.x, y: actor.at.y + displacement.y, z: actor.at.z + displacement.z },
          facing: actor.facing,
        }])
        if (Result.isFailure(landed)) return { accepted: false, reason: 'invalid-command', failure: landed.failure }
        inventory.slots[inventory.selectedSlot] = selected.count === 1
          ? null
          : { ...selected, count: selected.count - 1 }
        const wasAlive = playerVitals.health > 0
        if (effectsChanged) statusEffects.set(message.player, absorbed.state)
        playerVitals.health = Math.max(0, playerVitals.health - absorbed.damage)
        const died = wasAlive && playerVitals.health <= 0

        return {
          accepted: true,
          frames: effectFrames.success,
          deltas: (nextRevision) => [
            ...applyPlayerDeaths(died ? [message.player] : [], nextRevision),
            ...(died ? [] : [{
              _tag: 'PlayerInventoryDelta' as const,
              world: actor.world,
              revision: nextRevision,
              player: message.player,
              state: inventorySnapshot(inventory),
            }]),
            {
              _tag: 'PlayerVitalsDelta' as const,
              world: actor.world,
              revision: nextRevision,
              player: message.player,
              state: vitalsSnapshot(playerVitals),
            },
          ],
          messages: () => [{
            _tag: 'PlayerMove',
            player: message.player,
            world: actor.world,
            at: { ...actor.at },
            facing: { ...actor.facing },
          }],
        }
      }
      case 'BucketUseCommand': {
        const actor = players.get(message.player)
        if (actor === undefined) return { accepted: false, reason: 'resource-not-found' }
        const selected = inventory.slots[inventory.selectedSlot]
        if (selected === null || selected === undefined || !isItemType(selected.item) || !isBucketItem(selected.item)) {
          return { accepted: false, reason: 'invalid-command' }
        }

        let blockReadFailure: MultiplayerServerCoreFailure | undefined
        const targetResult = targetBlockFromNumbers(actor.at, actor.facing, BLOCK_INTERACTION_RANGE, (x, y, z) => {
          const block = blockAt({ x, y, z })
          if (Result.isFailure(block)) {
            blockReadFailure ??= block.failure
            return false
          }
          return selected.item === 'bucket'
            ? block.success === 'water' || block.success === 'lava'
            : block.success !== null
        })
        if (blockReadFailure !== undefined) return rejectBlockRead(blockReadFailure)
        if (Result.isFailure(targetResult)) {
          return {
            accepted: false,
            reason: 'invalid-command',
            failure: { _tag: 'CameraPoseFailure', operation: 'target', failure: targetResult.failure },
          }
        }
        const target = Option.getOrUndefined(targetResult.success)
        if (target === undefined) return { accepted: false, reason: 'invalid-command' }

        let at: BlockPos
        let block: 'water' | 'lava' | null
        let replacement: BucketItemType
        if (selected.item === 'bucket') {
          const source = blockAt(target.position)
          if (Result.isFailure(source)) return rejectBlockRead(source.failure)
          if (source.success !== 'water' && source.success !== 'lava') return { accepted: false, reason: 'invalid-command' }
          at = target.position
          block = null
          replacement = source.success === 'water' ? 'water_bucket' : 'lava_bucket'
        } else {
          if (!isInBounds(target.adjacentPosition)) {
            return { accepted: false, reason: 'invalid-command' }
          }
          const adjacent = blockAt(target.adjacentPosition)
          if (Result.isFailure(adjacent)) return rejectBlockRead(adjacent.failure)
          if (adjacent.success !== null) return { accepted: false, reason: 'invalid-command' }
          at = target.adjacentPosition
          block = selected.item === 'water_bucket' ? 'water' : 'lava'
          replacement = 'bucket'
        }

        const nextSlots = inventory.slots.map((stack) => stack === null ? null : { ...stack })
        const nextDurability = inventory.durability.map((state) => state === null ? null : { ...state })
        if (selected.count === 1) {
          nextSlots[inventory.selectedSlot] = { item: replacement, count: 1 }
          nextDurability[inventory.selectedSlot] = null
        } else {
          nextSlots[inventory.selectedSlot] = { ...selected, count: selected.count - 1 }
          if (addStackToInventory(nextSlots, { item: replacement, count: 1 }) !== null) {
            return { accepted: false, reason: 'invalid-command' }
          }
        }

        const committed = commitBlockEdits([{ at, block }])
        if (Result.isFailure(committed)) return rejectBlockRead(committed.failure)
        inventory.slots.splice(0, inventory.slots.length, ...nextSlots)
        inventory.durability.splice(0, inventory.durability.length, ...nextDurability)
        disturbFallingBlocks([at])
        return {
          accepted: true,
          deltas: (nextRevision) => [{
            _tag: 'PlayerInventoryDelta' as const,
            world: actor.world,
            revision: nextRevision,
            player: message.player,
            state: inventorySnapshot(inventory),
          }],
          blockCommits: [committed.success],
        }
      }
      case 'FishingCommand': {
        const actor = players.get(message.player)
        if (actor === undefined) return { accepted: false, reason: 'resource-not-found' }
        const active = fishingSessions.get(message.player)
        if (message.action === 'cast') {
          if (active !== undefined) return { accepted: false, reason: 'invalid-command' }
          const selected = inventory.slots[inventory.selectedSlot]
          const durability = inventory.durability[inventory.selectedSlot]
          if (selected?.item !== 'fishing_rod' || selected.count !== 1 || durability === null || !isValidDurabilityForItem('fishing_rod', durability)) {
            return { accepted: true, deltas: (nextRevision) => [{ _tag: 'PlayerFishingDelta', world: actor.world, revision: nextRevision, player: message.player, state: { phase: 'idle', result: 'invalid-rod' } }] }
          }
          let blockReadFailure: MultiplayerServerCoreFailure | undefined
          const targetResult = targetBlockFromNumbers(
            actor.at,
            actor.facing,
            BLOCK_INTERACTION_RANGE,
            (x, y, z) => {
              const block = blockAt({ x, y, z })
              if (Result.isFailure(block)) {
                blockReadFailure ??= block.failure
                return false
              }
              return block.success === 'water'
            },
          )
          if (blockReadFailure !== undefined) return rejectBlockRead(blockReadFailure)
          if (Result.isFailure(targetResult)) {
            return {
              accepted: false,
              reason: 'invalid-command',
              failure: { _tag: 'CameraPoseFailure', operation: 'target', failure: targetResult.failure },
            }
          }
          const target = Option.getOrUndefined(targetResult.success)
          if (target === undefined) {
            return { accepted: true, deltas: (nextRevision) => [{ _tag: 'PlayerFishingDelta', world: actor.world, revision: nextRevision, player: message.player, state: { phase: 'idle', result: 'no-water' } }] }
          }
          const rodStack = itemStack('fishing_rod', selected.count)
          if (Result.isFailure(rodStack)) {
            return {
              accepted: false,
              reason: 'invalid-command',
              failure: { _tag: 'FishingEquipmentFailure', failure: rodStack.failure },
            }
          }
          const rodResult = equipmentItem(rodStack.success, durability)
          if (Result.isFailure(rodResult)) {
            return {
              accepted: false,
              reason: 'invalid-command',
              failure: { _tag: 'FishingEquipmentFailure', failure: rodResult.failure },
            }
          }
          const environment = fishingEnvironmentAt(target.position)
          if (Result.isFailure(environment)) return rejectBlockRead(environment.failure)
          const cast = castFishing(rodResult.success, environment.success, {
            wait: deterministicRoll(`${String(message.player)}:${String(message.commandId)}:wait`),
            category: deterministicRoll(`${String(message.player)}:${String(message.commandId)}:category`),
            item: deterministicRoll(`${String(message.player)}:${String(message.commandId)}:item`),
          })
          if (cast._tag !== 'Cast') {
            const result = cast._tag === 'NoWater' ? 'no-water' : 'invalid-rod'
            return { accepted: true, deltas: (nextRevision) => [{ _tag: 'PlayerFishingDelta', world: actor.world, revision: nextRevision, player: message.player, state: { phase: 'idle', result } }] }
          }
          fishingSessions.set(message.player, { session: cast.session, slot: inventory.selectedSlot, water: target.position })
          return { accepted: true, deltas: (nextRevision) => [{ _tag: 'PlayerFishingDelta', world: actor.world, revision: nextRevision, player: message.player, state: { phase: 'waiting', result: 'cast' } }] }
        }
        if (active === undefined) return { accepted: false, reason: 'invalid-command' }
        fishingSessions.delete(message.player)
        const result = reelFishing(active.session)
        const current = inventory.slots[active.slot]
        if (current?.item !== 'fishing_rod') {
          return { accepted: true, deltas: (nextRevision) => [{ _tag: 'PlayerFishingDelta', world: actor.world, revision: nextRevision, player: message.player, state: { phase: 'idle', result: 'cancelled' } }] }
        }
        if (result._tag === 'InvalidLoot') {
          return {
            accepted: false,
            reason: 'invalid-command',
            failure: { _tag: 'FishingLootFailure', failure: result },
          }
        }
        if (result.rod === null) {
          inventory.slots[active.slot] = null
          inventory.durability[active.slot] = null
        } else inventory.durability[active.slot] = { ...result.rod.durability }
        const overflow = result._tag === 'Caught'
          ? addStackToInventory(inventory.slots, { item: result.loot.item, count: result.loot.count })
          : null
        const overflowDrop: AuthoritativeEntityState | null = overflow === null
          ? null
          : {
              _tag: 'item-drop',
              entityId: makeEntityId(`${String(message.player)}:fishing:${String(message.commandId)}`),
              at: { ...actor.at },
              stack: overflow,
            }
        // The drop copies the stored player position, which writePositions or load validation admitted.
        if (overflowDrop !== null) Result.getOrThrow(writePositions([{ _tag: 'entity', entity: overflowDrop }]))
        const fishingResult = result._tag === 'Caught' ? 'caught' : result._tag === 'ReeledTooEarly' ? 'too-early' : 'too-late'
        return { accepted: true, deltas: (nextRevision) => [
          { _tag: 'PlayerInventoryDelta', world: actor.world, revision: nextRevision, player: message.player, state: inventorySnapshot(inventory) },
          { _tag: 'PlayerFishingDelta', world: actor.world, revision: nextRevision, player: message.player, state: { phase: 'idle', result: fishingResult } },
          ...(overflowDrop === null ? [] : [{ _tag: 'EntitySpawnDelta' as const, world: actor.world, revision: nextRevision, entity: overflowDrop }]),
        ] }
      }
      case 'EntityAttackCommand': {
        const entity = entities.get(message.entityId)
        if (entity === undefined) return { accepted: false, reason: 'resource-not-found' }
        if (entity._tag !== 'living') return { accepted: false, reason: 'invalid-command' }
        const actor = players.get(message.player)
        const actorVitals = vitals.get(message.player)
        if (actorVitals !== undefined && actorVitals.health <= 0) return { accepted: false, reason: 'invalid-command' }
        if (actor === undefined || (actor.at.x - entity.at.x) ** 2 + (actor.at.y - entity.at.y) ** 2 + (actor.at.z - entity.at.z) ** 2 > ENTITY_INTERACTION_RANGE ** 2) {
          return { accepted: false, reason: 'out-of-range' }
        }
        const attackTick = Result.getOrThrow(SimulationTick.result(simulationTick))
        const held = inventory.slots[message.heldSlot]?.item
        const amount = mobMeleeDamage({
          held: held !== undefined && isItemType(held) ? held : null,
          enchantments: enchantments.get(message.player)?.items.get(message.heldSlot)?.enchantments ?? [],
          mobKind: entity.entityType,
          ticksSinceLastAttack: ticksSinceMeleeAttack(lastMobAttackTicks.get(message.player), attackTick),
          damageBonus: statusEffectModifiers(Result.getOrThrow(Schema.decodeUnknownResult(ValidatedStatusEffectStateSchema)(statusEffects.get(message.player) ?? emptyStatusEffectState()))).attackDamageBonus,
        })
        for (const [player, tick] of lastMobAttackTicks) {
          if (attackTick - tick >= RECHARGED_TICKS) lastMobAttackTicks.delete(player)
        }
        lastMobAttackTicks.set(message.player, attackTick)
        if (amount <= 0) return { accepted: false, reason: 'invalid-command' }
        for (const [id, { lastDamageTick }] of mobDamageImmunity) {
          if (attackTick - lastDamageTick >= DAMAGE_IMMUNITY_TICKS) mobDamageImmunity.delete(id)
        }
        // The tick only moves forward and the damage is a finite positive amount.
        const blow = Result.getOrThrow(resolveDamageWithInvulnerability({
          tick: attackTick, amount, previousState: mobDamageImmunity.get(entity.entityId) ?? null,
        }))
        if (blow.appliedAmount <= 0) return { accepted: false, reason: 'invalid-command' }
        mobDamageImmunity.set(entity.entityId, blow.state)
        const toolWorn = wearMeleeTool(message.player, inventory, message.heldSlot, `${String(options.seed)}:${String(message.player)}:${String(message.commandId)}:wear:weapon`)
        const wornDeltas = (nextRevision: number): ReadonlyArray<AuthoritativeDelta> => toolWorn
          ? [{ _tag: 'PlayerInventoryDelta', world: worldId, revision: nextRevision, player: message.player, state: inventorySnapshot(inventory) }]
          : []
        const health = entity.health - blow.appliedAmount
        if (health > 0) {
          const updated = {
            ...entity,
            health,
            ...(entity.entityType === ENDERMAN_KIND
              ? { mobState: { ...mobWireState(entity.mobState), provoked: true } }
              : {}),
          }
          // The update keeps the stored entity position, which writePositions or load validation admitted.
          Result.getOrThrow(writePositions([{ _tag: 'entity', entity: updated }]))
          return { accepted: true, deltas: (nextRevision) => [
            ...wornDeltas(nextRevision),
            { _tag: 'EntityUpdateDelta', world: worldId, revision: nextRevision, entity: updated },
          ] }
        }
        const kind = supportedMobKind(entity.entityType)
        const experienceReward = kind === undefined
          ? 0
          : mobXpReward({ _tag: 'Slain', lootingLevel: NO_LOOTING_LEVEL }, mobExperienceReward(kind))
        const drops: ReadonlyArray<AuthoritativeEntityState> = kind === undefined
          ? []
          : mobLoot(kind, (index) => `${String(options.seed)}:${String(message.player)}:${String(message.commandId)}:${String(entity.entityId)}:${String(index)}`)
            .map((stack, index): AuthoritativeEntityState => ({
              _tag: 'item-drop',
              entityId: makeEntityId(`${entity.entityId}:drop:${String(revision + 1)}:${String(index)}`),
              at: entity.at,
              stack,
            }))
        const playerVitals = vitals.get(message.player)
        const player = players.get(message.player)
        entities.delete(entity.entityId)
        if (experienceReward > 0 && playerVitals !== undefined) playerVitals.experience += experienceReward
        // Each drop copies the slain entity's stored position, which writePositions or load validation admitted.
        Result.getOrThrow(writePositions(drops.map((drop) => ({ _tag: 'entity', entity: drop }))))
        return { accepted: true, deltas: (nextRevision) => [
          ...wornDeltas(nextRevision),
          { _tag: 'EntityDespawnDelta', world: worldId, revision: nextRevision, entityId: entity.entityId },
          ...drops.map((entity) => ({ _tag: 'EntitySpawnDelta' as const, world: worldId, revision: nextRevision, entity })),
          ...(experienceReward > 0 && player !== undefined && playerVitals !== undefined ? [{
            _tag: 'PlayerVitalsDelta' as const,
            world: player.world,
            revision: nextRevision,
            player: message.player,
            state: vitalsSnapshot(playerVitals),
          }] : []),
        ] }
      }
      case 'PlayerAttackCommand': {
        if (message.target === message.player) return { accepted: false, reason: 'invalid-command' }
        const actor = players.get(message.player)
        const actorVitals = vitals.get(message.player)
        const target = players.get(message.target)
        const targetVitals = vitals.get(message.target)
        const targetInventory = inventories.get(message.target)
        if (actor === undefined || actorVitals === undefined || target === undefined || targetVitals === undefined || targetInventory === undefined) {
          return { accepted: false, reason: 'resource-not-found' }
        }
        if (actorVitals.health <= 0) return { accepted: false, reason: 'invalid-command' }
        if (targetVitals.health <= 0) return { accepted: false, reason: 'entity-dead' }
        if (actor.world !== target.world
          || Math.hypot(actor.at.x - target.at.x, actor.at.y - target.at.y, actor.at.z - target.at.z) > ENTITY_INTERACTION_RANGE) {
          return { accepted: false, reason: 'out-of-range' }
        }
        const nowMs = options.now?.() ?? Date.now()
        const lastHurtMs = lastPlayerHurtMs.get(message.target)
        if (lastHurtMs !== undefined && nowMs - lastHurtMs < PLAYER_HURT_IMMUNITY_MS) {
          return { accepted: false, reason: 'invalid-command' }
        }
        const held = inventory.slots[message.heldSlot]?.item
        const baseDamage = Result.getOrThrow(meleeDamageForItem(held !== undefined && isItemType(held) ? held : null))
        const enchanted = enchantments.get(message.player)?.items.get(message.heldSlot)
        // DeathCause has no player cause; 'mob' is its armour-mitigated melee blow.
        const blow = { amount: enchanted === undefined ? baseDamage : meleeDamageWithEnchantments(baseDamage, enchanted), cause: 'mob' } as const
        const damage = applyArmorToDamage(
          blow,
          armorPointsForEquipment(wornArmor(targetInventory.equipment)),
          0,
          [...(equipmentEnchantments.get(message.target)?.values() ?? [])],
        ).amount
        const targetEffects = statusEffects.get(message.target) ?? emptyStatusEffectState()
        const validatedEffects = Result.getOrThrow(Schema.decodeUnknownResult(ValidatedStatusEffectStateSchema)(targetEffects))
        const absorbed = absorbStatusEffectDamage(validatedEffects, damage * statusEffectModifiers(validatedEffects).damageTakenMultiplier)
        const effectsChanged = targetEffects.absorptionHealthPoints !== absorbed.state.absorptionHealthPoints
        const effectsRevision = revisionAfter(1)
        if (Result.isFailure(effectsRevision)) return { accepted: false, reason: 'invalid-command', failure: effectsRevision.failure }
        const effectFrames = Result.all(!effectsChanged ? [] : [Result.flatMap(statusEffectsToWire(absorbed.state), (state) => encodeBrewing({
          _tag: 'PlayerStatusEffectsDelta', world: worldId, revision: effectsRevision.success, player: message.target, state,
        }))])
        if (Result.isFailure(effectFrames)) return { accepted: false, reason: 'invalid-command', failure: effectFrames.failure }
        lastPlayerHurtMs.set(message.target, nowMs)
        if (effectsChanged) statusEffects.set(message.target, absorbed.state)
        targetVitals.health = Math.max(0, targetVitals.health - absorbed.damage)
        const died = targetVitals.health <= 0
        const rollKey = `${String(options.seed)}:${String(message.player)}:${String(message.commandId)}:wear`
        const worn = [
          ...(wearMeleeTool(message.player, inventory, message.heldSlot, `${rollKey}:weapon`) ? [{ player: message.player, inventory }] : []),
          ...(wearArmor(message.target, targetInventory, armorDurabilityWearFromPreMitigationDamage(blow), `${rollKey}:armor`)
            ? [{ player: message.target, inventory: targetInventory }]
            : []),
        ]
        return {
          accepted: true,
          frames: effectFrames.success,
          deltas: (nextRevision) => [
            ...worn.map((entry) => ({
              _tag: 'PlayerInventoryDelta' as const,
              world: target.world,
              revision: nextRevision,
              player: entry.player,
              state: inventorySnapshot(entry.inventory),
            })),
            ...applyPlayerDeaths(died ? [message.target] : [], nextRevision),
            {
              _tag: 'PlayerVitalsDelta' as const,
              world: target.world,
              revision: nextRevision,
              player: message.target,
              state: vitalsSnapshot(targetVitals),
            },
          ],
        }
      }
      case 'EntityPickupCommand': {
        const entity = entities.get(message.entityId)
        if (entity === undefined) return { accepted: false, reason: 'resource-not-found' }
        if (entity._tag !== 'item-drop') {
          return { accepted: false, reason: 'invalid-command' }
        }
        const droppedItem = entity.stack.item
        if (!isItemType(droppedItem)) return { accepted: false, reason: 'invalid-command' }
        const actor = players.get(message.player)
        if (actor === undefined || (actor.at.x - entity.at.x) ** 2 + (actor.at.y - entity.at.y) ** 2 + (actor.at.z - entity.at.z) ** 2 > ENTITY_INTERACTION_RANGE ** 2) {
          return { accepted: false, reason: 'out-of-range' }
        }

        if (thrownItems.has(entity.entityId)) return { accepted: false, reason: 'invalid-command' }

        const dropMetadata = droppedItemMetadata.get(entity.entityId)
        if (dropMetadata !== undefined) {
          const matchingSlot = inventory.slots.findIndex((current, slot) => current !== null
            && current !== undefined
            && current.item === droppedItem
            && current.count + entity.stack.count <= maxStackCountOfItem(droppedItem)
            && sameInventorySlotMetadata(inventorySlotMetadata(message.player, slot), dropMetadata))
          const emptySlot = inventory.slots.findIndex((current) => current === null
            && entity.stack.count <= maxStackCountOfItem(droppedItem))
          const slot = matchingSlot >= 0 ? matchingSlot : emptySlot
          if (slot < 0) return { accepted: false, reason: 'invalid-command' }
          const current = inventory.slots[slot]
          inventory.slots[slot] = current === null || current === undefined
            ? { item: droppedItem, count: entity.stack.count, ...(entity.stack.durability === undefined ? {} : { durability: { ...entity.stack.durability } }) }
            : { ...current, count: current.count + entity.stack.count }
          setInventorySlotMetadata(message.player, slot, dropMetadata)
          entities.delete(entity.entityId)
          droppedItemMetadata.delete(entity.entityId)
          return { accepted: true, deltas: (nextRevision) => [
            { _tag: 'EntityDespawnDelta', world: worldId, revision: nextRevision, entityId: entity.entityId },
            { _tag: 'PlayerInventoryDelta', world: worldId, revision: nextRevision, player: message.player, state: inventorySnapshot(inventory) },
          ] }
        }

        const maxStackCount = maxStackCountOfItem(droppedItem)
        let remaining = entity.stack.count
        for (let slot = 0; slot < inventory.slots.length && remaining > 0; slot += 1) {
          const current = inventory.slots[slot]
          if (current === null || current === undefined || current.item !== droppedItem || current.count >= maxStackCount) continue
          const moved = Math.min(maxStackCount - current.count, remaining)
          inventory.slots[slot] = { ...current, count: current.count + moved }
          remaining -= moved
        }
        for (let slot = 0; slot < inventory.slots.length && remaining > 0; slot += 1) {
          if (inventory.slots[slot] !== null && inventory.slots[slot] !== undefined) continue
          const moved = Math.min(maxStackCount, remaining)
          inventory.slots[slot] = { item: droppedItem, count: moved, ...(entity.stack.durability === undefined ? {} : { durability: { ...entity.stack.durability } }) }
          remaining -= moved
        }
        if (remaining === entity.stack.count) return { accepted: false, reason: 'invalid-command' }

        const entityDelta: AuthoritativeDelta = remaining === 0
          ? { _tag: 'EntityDespawnDelta', world: worldId, revision: revision + 1, entityId: entity.entityId }
          : {
              _tag: 'EntityUpdateDelta',
              world: worldId,
              revision: revision + 1,
              entity: { ...entity, stack: { ...entity.stack, count: remaining } },
            }
        if (remaining === 0) {
          entities.delete(entity.entityId)
          droppedItemMetadata.delete(entity.entityId)
        } else if (entityDelta._tag === 'EntityUpdateDelta') {
          // The update keeps the stored entity position, which writePositions or load validation admitted.
          Result.getOrThrow(writePositions([{ _tag: 'entity', entity: entityDelta.entity }]))
        }
        return { accepted: true, deltas: (nextRevision) => [
          { ...entityDelta, revision: nextRevision },
          { _tag: 'PlayerInventoryDelta', world: worldId, revision: nextRevision, player: message.player, state: inventorySnapshot(inventory) },
        ] }
      }
      case 'VehicleUseCommand': {
        const actor = players.get(message.player)
        if (actor === undefined) return { accepted: false, reason: 'resource-not-found' }

        const selected = inventory.slots[inventory.selectedSlot]
        const vehicleType = selected?.item === 'oak_boat'
          ? 'boat'
          : selected?.item === 'minecart'
            ? 'minecart'
            : undefined
        if (selected === null || selected === undefined || vehicleType === undefined) {
          return { accepted: false, reason: 'invalid-command' }
        }

        let blockReadFailure: MultiplayerServerCoreFailure | undefined
        const targetResult = targetBlockFromNumbers(
          actor.at,
          actor.facing,
          BLOCK_INTERACTION_RANGE,
          (x, y, z) => {
            const block = blockAt({ x, y, z })
            if (Result.isFailure(block)) {
              blockReadFailure ??= block.failure
              return false
            }
            return block.success !== null
          },
        )
        if (blockReadFailure !== undefined) return rejectBlockRead(blockReadFailure)
        if (Result.isFailure(targetResult)) {
          return {
            accepted: false,
            reason: 'invalid-command',
            failure: { _tag: 'CameraPoseFailure', operation: 'target', failure: targetResult.failure },
          }
        }
        const target = Option.getOrUndefined(targetResult.success)
        if (target === undefined) return { accepted: false, reason: 'invalid-command' }

        const targetBlock = blockAt(target.position)
        if (Result.isFailure(targetBlock)) return rejectBlockRead(targetBlock.failure)
        const placedOnRail = vehicleType === 'minecart' &&
          (targetBlock.success === 'rail' || targetBlock.success === 'powered_rail')
        // A boat aimed at open water lands AT the water block's own cell,
        // the same reason a minecart lands at the rail's own cell rather
        // than beside it — see apps/web/main.ts's single-player VehicleUseCommand
        // handling for the full reasoning (mx-gameplay's vehicle-frame.ts
        // `waterAt` only ever finds water in the boat's OWN cell or the one
        // above it, and `target.adjacentPosition` for the common straight-down
        // placement aim is one cell above the water, never detected as
        // in-water).
        const placedOnWater = vehicleType === 'boat' && targetBlock.success === 'water'
        const at = placedOnRail || placedOnWater ? target.position : target.adjacentPosition
        if (!isInBounds(at)) {
          return { accepted: false, reason: 'invalid-command' }
        }
        if (!placedOnRail && !placedOnWater) {
          const placement = blockAt(at)
          if (Result.isFailure(placement)) return rejectBlockRead(placement.failure)
          if (placement.success !== null) return { accepted: false, reason: 'invalid-command' }
        }

        const entity: AuthoritativeEntityState = {
          _tag: 'vehicle',
          entityId: makeEntityId(`${String(message.player)}:vehicle:${String(message.commandId)}`),
          vehicleType,
          at: { x: at.x + 0.5, y: at.y, z: at.z + 0.5 },
          occupant: null,
        }
        const placed = writePositions([{ _tag: 'entity', entity }])
        if (Result.isFailure(placed)) return { accepted: false, reason: 'invalid-command', failure: placed.failure }
        inventory.slots[inventory.selectedSlot] = selected.count === 1
          ? null
          : { ...selected, count: selected.count - 1 }
        if (selected.count === 1) inventory.durability[inventory.selectedSlot] = null
        return {
          accepted: true,
          deltas: (nextRevision) => [
            {
              _tag: 'PlayerInventoryDelta',
              world: actor.world,
              revision: nextRevision,
              player: message.player,
              state: inventorySnapshot(inventory),
            },
            {
              _tag: 'EntitySpawnDelta',
              world: actor.world,
              revision: nextRevision,
              entity,
            },
          ],
        }
      }
      case 'VehicleCommand': {
        const entity = entities.get(message.entityId)
        if (entity === undefined) return { accepted: false, reason: 'resource-not-found' }
        if (entity._tag !== 'vehicle') return { accepted: false, reason: 'invalid-command' }
        const actor = players.get(message.player)
        if (actor === undefined) return { accepted: false, reason: 'resource-not-found' }
        let updated: AuthoritativeEntityState
        if (message.action === 'mount') {
          if ((actor.at.x - entity.at.x) ** 2 + (actor.at.y - entity.at.y) ** 2 + (actor.at.z - entity.at.z) ** 2 > 25) return { accepted: false, reason: 'out-of-range' }
          if (entity.occupant !== null) return { accepted: false, reason: 'vehicle-occupied' }
          updated = { ...entity, occupant: message.player }
          // The update keeps the stored entity position, which writePositions or load validation admitted.
          Result.getOrThrow(writePositions([{ _tag: 'entity', entity: updated }]))
        } else if (message.action === 'dismount') {
          if (entity.occupant !== message.player) return { accepted: false, reason: 'not-mounted' }
          updated = { ...entity, occupant: null }
          // The update keeps the stored entity position, which writePositions or load validation admitted.
          Result.getOrThrow(writePositions([{ _tag: 'entity', entity: updated }]))
        } else {
          if (entity.occupant !== message.player) return { accepted: false, reason: 'not-mounted' }
          const forwardResult = forwardVector(actor.facing)
          if (Result.isFailure(forwardResult)) {
            return {
              accepted: false,
              reason: 'invalid-command',
              failure: { _tag: 'CameraPoseFailure', operation: 'forward', failure: forwardResult.failure },
            }
          }
          const forward = forwardResult.success
          const horizontalLength = Math.hypot(forward.x, forward.z)
          if (horizontalLength === 0) return { accepted: false, reason: 'invalid-command' }
          const direction = message.action.direction === 'forward' ? 1 : -1
          const at = {
            x: entity.at.x + direction * VEHICLE_MOVE_DISTANCE * forward.x / horizontalLength,
            y: entity.at.y,
            z: entity.at.z + direction * VEHICLE_MOVE_DISTANCE * forward.z / horizontalLength,
          }
          const validMovement = isValidVehicleMovement(entity.at, at)
          if (Result.isFailure(validMovement)) return rejectBlockRead(validMovement.failure)
          if (!validMovement.success) return { accepted: false, reason: 'out-of-range' }
          if (!tryConsumeMovementBudget(message.player, movementDistance(entity.at, at))) return { accepted: false, reason: 'out-of-range' }
          updated = { ...entity, at }
          const moved = writePositions([
            { _tag: 'entity', entity: updated },
            { _tag: 'player', presence: actor, at, facing: actor.facing },
          ])
          if (Result.isFailure(moved)) return { accepted: false, reason: 'invalid-command', failure: moved.failure }
        }
        return { accepted: true, deltas: (nextRevision) => [{ _tag: 'EntityUpdateDelta', world: worldId, revision: nextRevision, entity: updated }] }
      }
      case 'PlayerInventoryCommand': {
        if (message.action._tag === 'select-slot') {
          if (message.action.slot >= inventory.slots.length) return { accepted: false, reason: 'invalid-command' }
          inventory.selectedSlot = message.action.slot
        } else if (message.action._tag === 'drop-item') {
          const source = inventory.slots[message.action.source]
          const actor = players.get(message.player)
          if (source === undefined || source === null || source.count < message.action.count) {
            return { accepted: false, reason: 'insufficient-items' }
          }
          if (actor === undefined) return { accepted: false, reason: 'resource-not-found' }
          if (message.action.count < source.count && hasInventorySlotMetadata(message.player, message.action.source)) {
            return { accepted: false, reason: 'invalid-command' }
          }
          const durability = inventory.durability[message.action.source] ?? source.durability ?? null
          inventory.slots[message.action.source] = source.count === message.action.count
            ? null
            : { ...source, count: source.count - message.action.count }
          if (inventory.slots[message.action.source] === null) inventory.durability[message.action.source] = null
          const entity: AuthoritativeEntityState = {
            _tag: 'item-drop',
            entityId: makeEntityId(`${String(message.player)}:drop:${String(message.commandId)}`),
            at: { ...actor.at },
            stack: durability === null
              ? { ...source, count: message.action.count }
              : { ...source, count: message.action.count, durability: { ...durability } },
          }
          // The drop copies the stored player position, which writePositions or load validation admitted.
          Result.getOrThrow(writePositions([{ _tag: 'entity', entity }]))
          thrownItems.add(entity.entityId)
          if (source.count === message.action.count && hasInventorySlotMetadata(message.player, message.action.source)) {
            droppedItemMetadata.set(entity.entityId, inventorySlotMetadata(message.player, message.action.source))
            setInventorySlotMetadata(message.player, message.action.source, { name: null, enchantment: null })
          }
          return {
            accepted: true,
            deltas: (nextRevision) => [
              {
                _tag: 'PlayerInventoryDelta',
                world: worldId,
                revision: nextRevision,
                player: message.player,
                state: inventorySnapshot(inventory),
              },
              { _tag: 'EntitySpawnDelta', world: worldId, revision: nextRevision, entity },
            ],
          }
        } else if (message.action._tag === 'swap-items') {
          const reason = swapInventoryStacks(
            inventory,
            message.action.source,
            message.action.destination,
          )
          if (reason !== null) return { accepted: false, reason }
          swapInventorySlotMetadata(message.player, message.action.source, message.action.destination)
        } else if (message.action._tag === 'equip-item') {
          const metadata = inventorySlotMetadata(message.player, message.action.source)
          const reason = equipInventoryItem(inventory, message.action.source, message.action.equipmentSlot)
          if (reason !== null) return { accepted: false, reason }
          if (metadata.name !== null || metadata.enchantment !== null) {
            setInventorySlotMetadata(message.player, message.action.source, { name: null, enchantment: null })
            setEquipmentSlotMetadata(message.player, message.action.equipmentSlot, metadata)
          }
        } else if (message.action._tag === 'unequip-item') {
          const metadata = equipmentSlotMetadata(message.player, message.action.equipmentSlot)
          const outcome = unequipInventoryItem(inventory, message.action.equipmentSlot, message.action.destination)
          if (!outcome.ok) return { accepted: false, reason: outcome.reason }
          if (metadata.name !== null || metadata.enchantment !== null) {
            setEquipmentSlotMetadata(message.player, message.action.equipmentSlot, { name: null, enchantment: null })
            setInventorySlotMetadata(message.player, outcome.destination, metadata)
          }
        } else {
          const source = inventory.slots[message.action.source]
          if (source === null || source === undefined) return { accepted: false, reason: 'insufficient-items' }
          const metadataReason = validateInventorySlotMetadataMove(
            message.player,
            message.action.source,
            message.action.destination,
            message.action.count,
            source,
            inventory.slots[message.action.destination],
          )
          if (metadataReason !== null) return { accepted: false, reason: metadataReason }
          const reason = moveInventoryStack(
            inventory,
            message.action.source,
            message.action.destination,
            message.action.count,
          )
          if (reason !== null) return { accepted: false, reason }
          if (message.action.count === source.count) {
            transferInventorySlotMetadata(message.player, message.action.source, message.action.destination)
          }
        }
        return {
          accepted: true,
          deltas: (nextRevision) => [{
            _tag: 'PlayerInventoryDelta',
            world: worldId,
            revision: nextRevision,
            player: message.player,
            state: inventorySnapshot(inventory),
          }],
        }
      }
      case 'PlayerVitalsCommand': {
        return executeHungerCommand(message)
      }
      case 'WorldTimeWeatherCommand': {
        return { accepted: false, reason: 'invalid-command' }
      }
      case 'ContainerCommand': {
        const at = parseContainerId(message.containerId)
        if (at === null) return { accepted: false, reason: 'invalid-command' }
        const container = storedContainerAt(at)
        if (container === undefined) return { accepted: false, reason: 'resource-not-found' }
        const access = facilityIsAccessible(message.player, at, container.kind)
        if (Result.isFailure(access)) return rejectBlockRead(access.failure)
        if (access.success !== null) return { accepted: false, reason: access.success }
        let next = container
        if (message.action._tag === 'move-item') {
          const playerIsSource = message.action.source._tag === 'player-slot'
          const playerSlot = playerIsSource ? message.action.source.slot : message.action.destination.slot
          const containerSlot = playerIsSource ? message.action.destination.slot : message.action.source.slot
          if (hasInventorySlotMetadata(message.player, playerSlot)) return { accepted: false, reason: 'invalid-command' }
          const stored = container.slots[containerSlot]
          if (stored !== null && stored !== undefined && hasNondefaultContainerComponents(stored)) return { accepted: false, reason: 'invalid-command' }
          const containerSlots = container.slots.map(wireContainerStack)
          const playerSlots = inventory.slots.map((stack, index) => {
            const durability = inventory.durability[index]
            return stack === null || durability === null || durability === undefined
              ? cloneStack(stack)
              : { ...stack, durability: { ...durability } }
          })
          const reason = moveStack(
            playerIsSource ? playerSlots : containerSlots, message.action.source.slot,
            playerIsSource ? containerSlots : playerSlots, message.action.destination.slot,
            message.action.count,
          )
          if (reason !== null) return { accepted: false, reason }
          const slots = [...container.slots]
          const changed = containerSlots[containerSlot]
          if (changed === null || changed === undefined) slots[containerSlot] = null
          else {
            const stack = itemStackFromUnknown(changed.item, changed.count)
            if (Result.isFailure(stack)) return rejectBlockRead({ _tag: 'ItemStackFailure', failure: stack.failure })
            slots[containerSlot] = { ...stack.success, durability: changed.durability === undefined ? null : changed.durability }
          }
          next = { ...container, slots }
          const committed = commitStorage(next)
          if (Result.isFailure(committed)) return rejectBlockRead(committed.failure)
          inventory.slots.splice(0, inventory.slots.length, ...playerSlots)
          const moved = playerSlots[playerSlot]
          inventory.durability[playerSlot] = moved === null || moved === undefined || moved.durability === undefined
            ? null : { ...moved.durability }
          broadcastStorageClock(committed.success)
        }
        return {
          accepted: true,
          deltas: (nextRevision) => message.action._tag === 'move-item'
            ? [
                { _tag: 'ContainerDelta', world: worldId, revision: nextRevision, state: containerSnapshot(next) },
                { _tag: 'PlayerInventoryDelta', world: worldId, revision: nextRevision, player: message.player, state: inventorySnapshot(inventory) },
              ] : [],
        }
      }
      case 'FurnaceCommand': {
        const at = parseFurnaceId(message.furnaceId)
        if (at === null) return { accepted: false, reason: 'invalid-command' }
        const access = facilityIsAccessible(message.player, at, 'furnace')
        if (Result.isFailure(access)) return rejectBlockRead(access.failure)
        if (access.success !== null) return { accepted: false, reason: access.success }
        const furnace = furnaces.get(message.furnaceId)
        if (furnace === undefined) return { accepted: false, reason: 'resource-not-found' }
        const source = message.action.source
        const destination = message.action.destination
        if (source._tag === 'player-slot') {
          if (hasInventorySlotMetadata(message.player, source.slot)) return { accepted: false, reason: 'invalid-command' }
          if (destination._tag !== 'furnace-slot') return { accepted: false, reason: 'invalid-command' }
          const furnaceSlot = destination.slot
          const temporaryFurnaceSlot = [furnace[furnaceSlot]]
          const reason = moveStack(inventory.slots, source.slot, temporaryFurnaceSlot, 0, message.action.count)
          if (reason !== null) return { accepted: false, reason }
          furnace[furnaceSlot] = temporaryFurnaceSlot[0] ?? null
        } else {
          if (destination._tag !== 'player-slot') return { accepted: false, reason: 'invalid-command' }
          if (hasInventorySlotMetadata(message.player, destination.slot)) return { accepted: false, reason: 'invalid-command' }
          const furnaceSlot = source.slot
          const temporaryFurnaceSlot = [furnace[furnaceSlot]]
          const reason = moveStack(temporaryFurnaceSlot, 0, inventory.slots, destination.slot, message.action.count)
          if (reason !== null) return { accepted: false, reason }
          furnace[furnaceSlot] = temporaryFurnaceSlot[0] ?? null
        }
        return {
          accepted: true,
          deltas: (nextRevision) => [
            {
              _tag: 'FurnaceDelta',
              world: worldId,
              revision: nextRevision,
              state: furnaceSnapshot(furnace),
            },
            {
              _tag: 'PlayerInventoryDelta',
              world: worldId,
              revision: nextRevision,
              player: message.player,
              state: inventorySnapshot(inventory),
            },
          ],
        }
      }
      case 'VillagerTradeCommand': {
        const villager = villagerTrades.find((candidate) => candidate.villagerId === message.villagerId)
        if (villager === undefined) return { accepted: false, reason: 'resource-not-found' }
        const offer = villager.offers.find((candidate) => candidate.offerId === message.offerId)
        if (offer === undefined) return { accepted: false, reason: 'resource-not-found' }
        if (offer.uses >= offer.maxUses) return { accepted: false, reason: 'offer-exhausted' }
        const input = offer.input[0]
        if (input === undefined || offer.input.length !== 1 || !isItemType(input.item) || !isItemType(offer.output.item)) {
          return { accepted: false, reason: 'invalid-command' }
        }
        const inputStack = itemStack(input.item, input.count)
        if (Result.isFailure(inputStack)) {
          return { accepted: false, reason: 'invalid-command', failure: { _tag: 'ItemStackFailure', failure: inputStack.failure } }
        }
        const outputStack = itemStack(offer.output.item, offer.output.count)
        if (Result.isFailure(outputStack)) {
          return { accepted: false, reason: 'invalid-command', failure: { _tag: 'ItemStackFailure', failure: outputStack.failure } }
        }
        const nextSlots = inventory.slots.map(cloneStack)
        let remainingInput: number = inputStack.success.count
        for (let slot = 0; slot < nextSlots.length && remainingInput > 0; slot += 1) {
          const current = nextSlots[slot]
          if (current == null || current.item !== inputStack.success.item) continue
          const moved = Math.min(current.count, remainingInput)
          if (current.count === moved) {
            nextSlots[slot] = null
          } else {
            const count = StackCount.result(current.count - moved)
            if (Result.isFailure(count)) {
              return { accepted: false, reason: 'invalid-command', failure: { _tag: 'StackCountFailure', failure: count.failure } }
            }
            nextSlots[slot] = { ...current, count: count.success }
          }
          remainingInput -= moved
        }
        if (remainingInput > 0) return { accepted: false, reason: 'insufficient-items' }
        let remainingOutput: number = outputStack.success.count
        const maxStackCount = maxStackCountOfItem(outputStack.success.item)
        for (let slot = 0; slot < nextSlots.length && remainingOutput > 0; slot += 1) {
          const current = nextSlots[slot]
          if (current == null || current.item !== outputStack.success.item || current.count >= maxStackCount) continue
          const moved = Math.min(maxStackCount - current.count, remainingOutput)
          const count = StackCount.result(current.count + moved)
          if (Result.isFailure(count)) {
            return { accepted: false, reason: 'invalid-command', failure: { _tag: 'StackCountFailure', failure: count.failure } }
          }
          nextSlots[slot] = { ...current, count: count.success }
          remainingOutput -= moved
        }
        for (let slot = 0; slot < nextSlots.length && remainingOutput > 0; slot += 1) {
          if (nextSlots[slot] != null) continue
          const moved = Math.min(maxStackCount, remainingOutput)
          const count = StackCount.result(moved)
          if (Result.isFailure(count)) {
            return { accepted: false, reason: 'invalid-command', failure: { _tag: 'StackCountFailure', failure: count.failure } }
          }
          nextSlots[slot] = { item: outputStack.success.item, count: count.success }
          remainingOutput -= moved
        }
        if (remainingOutput > 0) return { accepted: false, reason: 'invalid-command' }
        inventory.slots.splice(0, inventory.slots.length, ...nextSlots)
        const updatedVillager = {
          ...villager,
          offers: villager.offers.map((candidate) => candidate.offerId === offer.offerId
            ? { ...candidate, uses: candidate.uses + 1 }
            : candidate),
        }
        villagerTrades = villagerTrades.map((candidate) => candidate.villagerId === villager.villagerId ? updatedVillager : candidate)
        return {
          accepted: true,
          deltas: (nextRevision) => [
            {
              _tag: 'PlayerInventoryDelta',
              world: worldId,
              revision: nextRevision,
              player: message.player,
              state: inventorySnapshot(inventory),
            },
            {
              _tag: 'VillagerTradeDelta',
              world: worldId,
              revision: nextRevision,
              state: updatedVillager,
            },
          ],
        }
      }
    }
  }

  const rejectCommand = (
    client: ConnectedClient,
    message: AuthoritativeCommand,
    reason: CommandRejectionReason,
    cache = true,
    receiveReason: RejectedReceiveReason = reason === 'unauthorized-player' ? 'identity-spoof' : 'invalid-command',
    failure?: MultiplayerServerCoreFailure,
  ): ReceiveResult => {
    const result: AuthoritativeCommandResult = {
      _tag: 'AuthoritativeCommandRejected',
      commandId: message.commandId,
      world: worldId,
      revision,
      reason,
      resyncRequired: reason === 'stale-revision' || reason === 'snapshot-required',
    }
    if (cache && failure === undefined) cacheCommandResult(message, result)
    sendMessage(client, result)
    return failure === undefined
      ? { accepted: false, reason: receiveReason }
      : { accepted: false, reason: receiveReason, failure }
  }

  const handleCommand = (clientId: ClientId, client: ConnectedClient, message: AuthoritativeCommand): ReceiveResult => {
    if (message.player !== client.playerId) {
      return rejectCommand(client, message, 'unauthorized-player', false)
    }
    const cached = commandResults.get(message.player, commandResultKey(message))
    if (cached !== undefined) {
      if (cached.fingerprint !== commandFingerprint(message)) {
        return rejectCommand(client, message, 'invalid-command', false)
      }
      sendMessage(client, cached.result)
      return cached.result._tag === 'AuthoritativeCommandAccepted'
        ? { accepted: true, message }
        : { accepted: false, reason: receiveReasonForRejection(cached.result.reason) }
    }
    if (message.world !== worldId) {
      return rejectCommand(client, message, 'unauthorized-player', false, 'wrong-world')
    }
    if (!acceptsExpectedRevision(message.expectedRevision, commandFloor, revision)) return rejectCommand(client, message, 'stale-revision')
    // decideCommand changes state as it accepts, so the advance it may need is checked before it runs.
    const reserved = revisionAfter(1)
    if (Result.isFailure(reserved)) return rejectCommand(client, message, 'invalid-command', false, 'invalid-command', reserved.failure)

    const decision = decideCommand(message)
    if (!decision.accepted) return rejectCommand(client, message, decision.reason, true, undefined, decision.failure)
    const deltas = decision.deltas(reserved.success)
    const outboundMessages = decision.messages?.(reserved.success) ?? []
    // revisionAfter(1) succeeded above, and decideCommand does not advance the revision.
    if (deltas.length > 0 || outboundMessages.length > 0 || decision.snapshotBroadcastRequired === true) {
      Result.getOrThrow(advanceRevision(isActivityCommand(message) ? 'progress' : 'state'))
    }
    const result: AuthoritativeCommandResult = {
      _tag: 'AuthoritativeCommandAccepted',
      commandId: message.commandId,
      world: worldId,
      revision,
    }
    cacheCommandResult(message, result)
    notifyStateChanged()
    sendMessage(client, result)
    if (message._tag === 'EndPortalUseCommand') {
      options.onEndPortalUse?.(clientId, message)
      return { accepted: true, message }
    }
    if (message._tag === 'NetherPortalUseCommand') {
      options.onNetherPortalUse?.(clientId, message)
      return { accepted: true, message }
    }
    for (const delta of deltas) publishDelta(delta)
    if (message._tag === 'PlayerInventoryCommand' || message._tag === 'EntityPickupCommand' || message._tag === 'EntityAttackCommand' || message._tag === 'PlayerAttackCommand') {
      sendAnvil(client, anvilNamesDelta(message.player))
      sendEnchanting(client, enchantmentsDelta(message.player))
    }
    for (const outboundMessage of outboundMessages) broadcast(outboundMessage)
    for (const frame of decision.frames ?? []) broadcastFrame(frame)
    for (const commit of decision.blockCommits ?? []) broadcastBlockCommit(commit, revision)
    if (decision.worldSnapshotRequired === true) broadcast(authoritativeSnapshot())
    if (decision.snapshotBroadcastRequired === true) broadcast(snapshot())
    return { accepted: true, message }
  }

  const movementDistance = (from: PlayerSnapshot['at'], at: PlayerSnapshot['at']): number =>
    Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z)

  /** The registry row of a block that can obstruct something, or `undefined` for air and portals. */
  const obstacleOf = (block: string | null): Result.Result<ResolvedBlock | undefined, MultiplayerServerCoreFailure> => {
    if (block === null || PORTAL_BLOCKS.has(block)) return Result.succeed(undefined)
    const blockId = overrideBlockId(block)
    if (Option.isNone(blockId)) return Result.fail({ _tag: 'BlockRegistryLookupFailure', operation: 'collision', block })
    const resolved = resolvedBlockOfId(blockId.value)
    if (Result.isFailure(resolved)) return Result.fail({ _tag: 'BlockRegistryFailure', failure: resolved.failure })
    if (resolved.success === undefined) return Result.fail({ _tag: 'BlockRegistryLookupFailure', operation: 'collision', block })
    return Result.succeed(resolved.success)
  }

  /** Whether an arrow or an enderman treats a block as solid. */
  const isObstructing = (block: string | null): Result.Result<boolean, MultiplayerServerCoreFailure> =>
    Result.map(obstacleOf(block), (obstacle) => obstacle !== undefined && !obstacle.capabilities.passable)

  const collisionShapeAt = (at: BlockPos): Result.Result<ResolvedBlock['properties']['collisionShape'], MultiplayerServerCoreFailure> => {
    if (!isInBounds(at)) return Result.succeed('full')
    return Result.map(Result.flatMap(blockAt(at), obstacleOf), (obstacle) => obstacle?.properties.collisionShape ?? 'none')
  }

  const isPlayerPathPassable = (from: PlayerSnapshot['at'], at: PlayerSnapshot['at']): Result.Result<boolean, MultiplayerServerCoreFailure> => {
    if (Result.isFailure(positionFromNumbers(from.x, from.y, from.z)) || Result.isFailure(positionFromNumbers(at.x, at.y, at.z))) return Result.succeed(false)
    const width = Number(PLAYER_HALF_WIDTH)
    const height = Number(PLAYER_HALF_HEIGHT) * 2
    const epsilon = Number(CONTACT_EPSILON)
    const intersects = (box: Readonly<{ minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number }>): boolean => {
      if (box.maxX - box.minX <= epsilon || box.maxY - box.minY <= epsilon || box.maxZ - box.minZ <= epsilon) return false
      let enter = 0
      let exit = 1
      for (const [start, end, min, max] of [
        [from.x, at.x, box.minX - width + epsilon, box.maxX + width - epsilon],
        [from.y, at.y, box.minY - height + epsilon, box.maxY - epsilon],
        [from.z, at.z, box.minZ - width + epsilon, box.maxZ + width - epsilon],
      ]) {
        if (start === undefined || end === undefined || min === undefined || max === undefined) return false
        const delta = end - start
        if (delta === 0) {
          if (start <= min || start >= max) return false
          continue
        }
        const a = (min - start) / delta
        const b = (max - start) / delta
        enter = Math.max(enter, Math.min(a, b))
        exit = Math.min(exit, Math.max(a, b))
        if (enter >= exit) return false
      }
      return enter < exit
    }
    const blocksMovement = (box: Readonly<{ minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number }>): boolean => {
      if (!intersects(box)) return false
      const axes = [
        { start: from.x, end: at.x, min: box.minX, max: box.maxX, lower: -width, upper: width },
        { start: from.y, end: at.y, min: box.minY, max: box.maxY, lower: 0, upper: height },
        { start: from.z, end: at.z, min: box.minZ, max: box.maxZ, lower: -width, upper: width },
      ]
      const overlap = (position: number, axis: typeof axes[number]): number =>
        Math.max(0, Math.min(position + axis.upper, axis.max) - Math.max(position + axis.lower, axis.min))
      if (!axes.every((axis) => overlap(axis.start, axis) > epsilon)) return true
      return axes.some((axis) => {
        const middle = (axis.min + axis.max - axis.lower - axis.upper) / 2
        const maximumAt = Math.max(Math.min(axis.start, axis.end), Math.min(Math.max(axis.start, axis.end), middle))
        return overlap(maximumAt, axis) > overlap(axis.start, axis) + COLLISION_EPSILON
      })
    }
    const minX = Math.min(from.x, at.x) - width
    const minY = Math.min(from.y, at.y)
    const minZ = Math.min(from.z, at.z) - width
    const maxX = Math.max(from.x, at.x) + width
    const maxY = Math.max(from.y, at.y) + height
    const maxZ = Math.max(from.z, at.z) + width
    for (let x = Math.floor(minX); x <= Math.floor(maxX); x += 1) {
      for (let y = Math.floor(minY); y <= Math.floor(maxY); y += 1) {
        for (let z = Math.floor(minZ); z <= Math.floor(maxZ); z += 1) {
          const axes = Result.all([BlockAxis.result(x), BlockAxis.result(y), BlockAxis.result(z)])
          if (Result.isFailure(axes)) return Result.succeed(false)
          const cube = blockAABB(...axes.success)
          if (Result.isFailure(cube)) return Result.succeed(false)
          if (!intersects(cube.success)) continue
          const position = { x, y, z }
          if (!isInBounds(position)) return Result.succeed(false)
          const cell = world.readCell(position)
          if (Result.isFailure(cell)) return Result.fail(cell.failure)
          const { block: blockId, state } = cell.success
          if (blockId === AIR_BLOCK_ID) continue
          const resolved = resolvedBlockOfId(blockId)
          if (Result.isFailure(resolved)) return Result.fail({ _tag: 'BlockRegistryFailure', failure: resolved.failure })
          if (resolved.success === undefined) return Result.fail({ _tag: 'UnresolvedBlockId', blockId })
          const block = resolved.success
          const shapes = blockShapesAt({
            blockPropertiesAt: () => Result.succeed(block.properties),
            blockIdAt: () => blockId,
            blockStateAt: () => block.type === 'oak_stairs'
              ? Result.getOrThrow(encodeBlockState(blockId, { ...Result.getOrThrow(decodeBlockState(blockId, state)), facing: 'north' }))
              : state,
          }, x, y, z)
          if (Result.isFailure(shapes)) return Result.fail({ _tag: 'MovementPhysicsFailure', failure: shapes.failure })
          if (block.properties.collisionShape !== 'none' && shapes.success.some(blocksMovement)) return Result.succeed(false)
        }
      }
    }
    return Result.succeed(true)
  }

  const isVehiclePositionPassable = (at: PlayerSnapshot['at']): Result.Result<boolean, MultiplayerServerCoreFailure> =>
    Result.map(
      collisionShapeAt({ x: Math.floor(at.x), y: Math.floor(at.y), z: Math.floor(at.z) }),
      (shape) => shape === 'none',
    )

  const isMovementPathPassable = (
    from: PlayerSnapshot['at'],
    at: PlayerSnapshot['at'],
    isPositionPassable: (position: PlayerSnapshot['at']) => Result.Result<boolean, MultiplayerServerCoreFailure>,
  ): Result.Result<boolean, MultiplayerServerCoreFailure> => {
    const samples = Math.max(1, Math.ceil(movementDistance(from, at) / MOVEMENT_COLLISION_SAMPLE_DISTANCE))
    for (let sample = 1; sample <= samples; sample += 1) {
      const ratio = sample / samples
      const passable = isPositionPassable({
        x: from.x + (at.x - from.x) * ratio,
        y: from.y + (at.y - from.y) * ratio,
        z: from.z + (at.z - from.z) * ratio,
      })
      if (Result.isFailure(passable)) return Result.fail(passable.failure)
      if (!passable.success) return Result.succeed(false)
    }
    return Result.succeed(true)
  }

  const isValidMovement = (player: MutablePlayer, at: PlayerSnapshot['at']): Result.Result<boolean, MultiplayerServerCoreFailure> => {
    if (![at.x, at.y, at.z].every(Number.isFinite)) return Result.succeed(false)
    const maximum = options.maxMoveDistance ?? DEFAULT_MAX_MOVE_DISTANCE
    if (movementDistance(player.at, at) > maximum) return Result.succeed(false)
    // A step up or down turns a corner between two reports, so the straight line can cut through the edge it cleared.
    const from = player.at
    for (const corner of [at, { x: from.x, y: at.y, z: from.z }, { x: at.x, y: from.y, z: at.z }]) {
      const toCorner = isPlayerPathPassable(from, corner)
      if (Result.isFailure(toCorner)) return Result.fail(toCorner.failure)
      if (!toCorner.success) continue
      const fromCorner = isPlayerPathPassable(corner, at)
      if (Result.isFailure(fromCorner) || fromCorner.success) return fromCorner
    }
    return Result.succeed(false)
  }

  const isValidVehicleMovement = (
    from: PlayerSnapshot['at'],
    at: PlayerSnapshot['at'],
  ): Result.Result<boolean, MultiplayerServerCoreFailure> => {
    if (![at.x, at.y, at.z].every(Number.isFinite)) return Result.succeed(false)
    const maximum = Math.min(options.maxMoveDistance ?? DEFAULT_MAX_MOVE_DISTANCE, DEFAULT_MAX_VEHICLE_MOVE_DISTANCE)
    if (movementDistance(from, at) > maximum) return Result.succeed(false)
    return isMovementPathPassable(from, at, isVehiclePositionPassable)
  }

  const tryConsumeMovementBudget = (player: PlayerId, distance: number): boolean => {
    const nowMs = options.now?.() ?? Date.now()
    const maximum = options.maxMoveDistance ?? DEFAULT_MAX_MOVE_DISTANCE
    const previous = movementBudgets.get(player) ?? { updatedAtMs: nowMs, availableDistance: maximum }
    const elapsedSeconds = Math.max(0, nowMs - previous.updatedAtMs) / 1_000
    const effects = statusEffects.get(player) ?? emptyStatusEffectState()
    // Status-effect state is load-validated or an mx-gameplay result, and a zero delta is a valid duration.
    const speedMultiplier = Result.getOrThrow(tickStatusEffects(effects, DeltaTimeSecs(0))).movementSpeedMultiplier
    const availableDistance = Math.min(maximum, previous.availableDistance + elapsedSeconds * PLAYER_MOVE_SPEED_BLOCKS_PER_SECOND * speedMultiplier)
    movementBudgets.set(player, { updatedAtMs: nowMs, availableDistance })
    if (distance > availableDistance + COLLISION_EPSILON) return false
    movementBudgets.set(player, { updatedAtMs: nowMs, availableDistance: availableDistance - distance })
    return true
  }

  /**
   * The header SurvivalAuthority needs for a player's block mutation. The wire carries no command id or revision,
   * so the server names the request and expects the revision it holds when the frame arrives.
   */
  const blockCommandHeader = (message: Extract<NetworkMessage, { _tag: 'BlockPlace' | 'BlockBreak' }>, context: SleepIntentContext) => ({
    actor: message.player,
    session: String(message.player),
    requestId: `${String(message.player)}:${message._tag}:${String(blockRevisions().world)}:${positionKey(message.at)}`,
    expectedRevision: blockRevisions().world,
    expectedDimensionRevision: context.expectedDimensionRevision,
    // The core's dimension is one of the three dimension ids C2 names.
    dimension: Result.getOrThrow(Schema.decodeUnknownResult(DimensionIdSchema)(dimension)),
    at: message.at,
  })

  const intentCell = (address: Readonly<{ position: Readonly<{ x: number; y: number; z: number }> }>): BlockPos =>
    ({ x: address.position.x, y: address.position.y, z: address.position.z })

  // For both commands: the wire decoder admits only safe-integer cells, the header is server-built, and a placed
  // block id comes from blockIdOf, so SurvivalAuthority's header, payload, and C2 checks all pass.
  const placeBlockIntent = (message: Extract<NetworkMessage, { _tag: 'BlockPlace' }>, block: BlockId): Readonly<{ at: BlockPos; block: string }> => {
    const context = intentContext()
    const intent = Result.getOrThrow(acceptedIntent(survivalAuthority.execute({ ...blockCommandHeader(message, context), _tag: 'PlaceBlock', block }, context.targetTick)))
    // SurvivalAuthority maps a PlaceBlock command only to a PlaceBlock intent.
    const payload = Result.getOrThrow(placeBlockPayload(intent))
    // The intent carries the id blockIdOf produced for a registered block type, so the registry names it.
    return { at: intentCell(payload.address), block: Option.getOrThrow(Option.fromNullishOr(Result.getOrThrow(blockTypeOfId(payload.block)))) }
  }

  const breakBlockIntent = (message: Extract<NetworkMessage, { _tag: 'BlockBreak' }>): BlockPos => {
    const context = intentContext()
    const intent = Result.getOrThrow(acceptedIntent(survivalAuthority.execute({ ...blockCommandHeader(message, context), _tag: 'BreakBlock' }, context.targetTick)))
    // SurvivalAuthority maps a BreakBlock command only to a BreakBlock intent.
    return intentCell(Result.getOrThrow(breakBlockPayload(intent)).address)
  }

  const rejectMutation = (
    client: ConnectedClient,
    message: Extract<NetworkMessage, { _tag: 'BlockPlace' | 'BlockBreak' }>,
    reason: BlockMutationRejected['reason'],
    receiveReason: RejectedReceiveReason = reason === 'unauthorized-player' ? 'identity-spoof' : 'invalid-mutation',
    failure?: MultiplayerServerCoreFailure,
  ): ReceiveResult => {
    sendMessage(client, {
      _tag: 'BlockMutationRejected',
      player: message.player,
      world: worldId,
      at: message.at,
      operation: message._tag === 'BlockPlace' ? 'place' : 'break',
      reason,
      revision: blockRevisions().world,
    })
    return failure === undefined
      ? { accepted: false, reason: receiveReason }
      : { accepted: false, reason: receiveReason, failure }
  }

  const rejectBlockWrite = (
    client: ConnectedClient,
    message: Extract<NetworkMessage, { _tag: 'BlockPlace' | 'BlockBreak' }>,
    failure: MultiplayerServerCoreFailure,
  ): ReceiveResult => {
    if (failure._tag === 'WorldWriteFailure' && failure.failure._tag === 'WorldWriteInvalidBatch'
      && failure.failure.reason !== 'invalid-block-state') {
      return options.parts.dieInvalidBlockBatch(failure.failure)
    }
    const reason = failure._tag === 'WorldWriteFailure'
      ? failure.failure._tag === 'WorldWriteConflict' ? 'stale-revision'
        : failure.failure._tag === 'WorldWriteChunkUnavailable' ? 'out-of-bounds' : 'unknown-block'
      : 'unknown-block'
    return rejectMutation(client, message, reason, 'invalid-mutation', failure)
  }

  const removePlayer = (clientId: ClientId, client: ConnectedClient): void => {
    const playerId = client.playerId
    if (playerId === null) return
    client.playerId = null
    bowDrawStartedAt.delete(playerId)
    fishingSessions.delete(playerId)
    movementBudgets.delete(playerId)
    players.delete(playerId)
    playerClients.delete(playerId)
    broadcast({ _tag: 'PlayerLeave', player: playerId }, clientId)
  }

  const connect = (clientId: ClientId, send: SendFrame): boolean => {
    if (clients.has(clientId)) return false
    clients.set(clientId, { send, playerId: null })
    return true
  }

  const receive = (clientId: ClientId, frame: WireText): ReceiveResult => {
    const client = clients.get(clientId)
    if (client === undefined) return { accepted: false, reason: 'unknown-client' }
    const tag = frameTag(frame)
    const maxWireLength = tag === undefined ? undefined : specializedFrameWireLengths.get(tag)
    if (frame.length > WITHER_MAX_WIRE_LENGTH
      || (maxWireLength !== undefined && frame.length > maxWireLength)) {
      return { accepted: false, reason: 'malformed-frame' }
    }
    const craftingMessage = decodeCraftingWireMessage(frame)
    if (craftingMessage?._tag === 'CraftingCommand') {
      if (client.playerId === null) return { accepted: false, reason: 'join-required' }
      const cachePlayer = client.playerId
      const command = craftingMessage
      const resultKey = craftingResultKey(client.playerId, command.commandId)
      const fingerprint = craftingFingerprint(command)
      const cached = craftingResults.get(cachePlayer, resultKey)
      if (cached !== undefined) {
        if (cached.fingerprint !== fingerprint) return { accepted: false, reason: 'invalid-command' }
        sendCrafting(client, cached.result)
        return cached.result.accepted ? { accepted: true, message: craftingMessage } : { accepted: false, reason: receiveReasonForRejection(cached.result.reason) }
      }
      const rejectCrafting = (
        reason: NonNullable<CraftingCommandResult['reason']>,
        receiveReason: Extract<ReceiveResult, { accepted: false }>['reason'] = 'invalid-command',
        failure?: MultiplayerServerCoreFailure,
      ): ReceiveResult => {
        const result: CraftingCommandResult = { _tag: 'CraftingCommandResult', commandId: command.commandId, accepted: false, revision, reason }
        if (failure === undefined) cacheCraftingResult(cachePlayer, resultKey, fingerprint, result)
        sendCrafting(client, result)
        return failure === undefined
          ? { accepted: false, reason: receiveReason }
          : { accepted: false, reason: receiveReason, failure }
      }
      if (command.player !== client.playerId) return rejectCrafting('unauthorized-player', 'identity-spoof')
      if (command.world !== worldId) return rejectCrafting('wrong-world', 'wrong-world')
      if (!acceptsExpectedRevision(command.expectedRevision, commandFloor, revision)) return rejectCrafting('stale-revision')
      const inventory = inventories.get(client.playerId)
      const presence = players.get(client.playerId)
      const playerVitals = vitals.get(client.playerId)
      if (inventory === undefined || presence === undefined || playerVitals === undefined || playerVitals.health <= 0) return rejectCrafting('invalid-command')
      const craftingSlots: Array<Parameters<typeof craftFromGrid>[0]['slots'][number]> = []
      for (const slot of inventory.slots) {
        if (slot === null) {
          craftingSlots.push(undefined)
          continue
        }
        if (!isItemType(slot.item)
          || !Number.isSafeInteger(slot.count)
          || slot.count <= 0
          || slot.count > maxStackCountOfItem(slot.item)) return rejectCrafting('invalid-command')
        const stack = itemStack(slot.item, slot.count)
        if (Result.isFailure(stack)) {
          return rejectCrafting('invalid-command', 'invalid-command', {
            _tag: 'CraftingFailure',
            failure: stack.failure,
          })
        }
        craftingSlots.push(stack.success)
      }
      const recipes = STARTER_RECIPES
      if (Result.isFailure(recipes)) {
        return rejectCrafting('invalid-command', 'invalid-command', {
          _tag: 'CraftingFailure',
          failure: recipes.failure,
        })
      }
      const grid = craftGrid(command.grid.width, command.grid.height, command.grid.cells.map((cell) => cell ?? undefined))
      if (Result.isFailure(grid)) {
        return rejectCrafting('invalid-command', 'invalid-command', {
          _tag: 'CraftingFailure',
          failure: grid.failure,
        })
      }
      const outcomeResult = craftFromGrid({
        slots: craftingSlots,
      }, recipes.success, grid.success)
      if (Result.isFailure(outcomeResult)) {
        return rejectCrafting('invalid-command', 'invalid-command', {
          _tag: 'CraftingFailure',
          failure: outcomeResult.failure,
        })
      }
      const outcome = outcomeResult.success
      if (outcome.result._tag !== 'Crafted') return rejectCrafting(outcome.result._tag === 'NoMatch' ? 'no-match' : outcome.result._tag === 'MissingIngredients' ? 'missing-ingredients' : 'no-room')
      const advanced = advanceRevision()
      if (Result.isFailure(advanced)) return rejectCrafting('invalid-command', 'invalid-command', advanced.failure)
      const oldSlots = [...inventory.slots]
      const oldDurability = [...inventory.durability]
      inventory.slots.splice(0, inventory.slots.length, ...outcome.inventory.slots.map((slot) => slot === undefined ? null : { item: slot.item, count: slot.count }))
      inventory.durability.splice(0, inventory.durability.length, ...outcome.inventory.slots.map((slot, index) => slot !== undefined && oldSlots[index]?.item === slot.item ? oldDurability[index] ?? null : null))
      const result: CraftingCommandResult = { _tag: 'CraftingCommandResult', commandId: command.commandId, accepted: true, revision }
      cacheCraftingResult(cachePlayer, resultKey, fingerprint, result)
      notifyStateChanged()
      broadcast({ _tag: 'PlayerInventoryDelta', world: presence.world, revision, player: client.playerId, state: inventorySnapshot(inventory) })
      sendCrafting(client, result)
      return { accepted: true, message: craftingMessage }
    }
    const anvilMessage = decodeAnvilWireMessage(frame)
    if (anvilMessage?._tag === 'AnvilCommand') {
      if (client.playerId === null) return { accepted: false, reason: 'join-required' }
      const command = anvilMessage
      const playerId = client.playerId
      const resultKey = anvilResultKey(playerId, command.commandId)
      const fingerprint = anvilFingerprint(command)
      const cached = anvilResults.get(playerId, resultKey)
      if (cached !== undefined) {
        if (cached.fingerprint !== fingerprint) return { accepted: false, reason: 'invalid-command' }
        sendAnvil(client, cached.result)
        return cached.result.accepted
          ? { accepted: true, message: anvilMessage }
          : { accepted: false, reason: receiveReasonForRejection(cached.result.reason) }
      }
      const rejectAnvil = (
        reason: Extract<AnvilCommandResult, { accepted: false }>['reason'],
        receiveReason: Extract<ReceiveResult, { accepted: false }>['reason'] = 'invalid-command',
        failure?: MultiplayerServerCoreFailure,
      ): ReceiveResult => {
        const result: AnvilCommandResult = { _tag: 'AnvilCommandResult', commandId: command.commandId, accepted: false, revision, reason }
        if (failure === undefined) cacheAnvilResult(playerId, resultKey, fingerprint, result)
        sendAnvil(client, result)
        return failure === undefined
          ? { accepted: false, reason: receiveReason }
          : { accepted: false, reason: receiveReason, failure }
      }
      if (command.player !== playerId) return rejectAnvil('unauthorized-player', 'identity-spoof')
      if (command.world !== worldId) return rejectAnvil('wrong-world', 'wrong-world')
      if (!acceptsExpectedRevision(command.expectedRevision, commandFloor, revision)) return rejectAnvil('stale-revision')
      const inventory = inventories.get(playerId)
      const presence = players.get(playerId)
      const playerVitals = vitals.get(playerId)
      if (inventory === undefined || presence === undefined || playerVitals === undefined || playerVitals.health <= 0) return rejectAnvil('invalid-command')
      const stack = inventory.slots[command.slot]
      if (stack === null || stack === undefined) return rejectAnvil('no-item')
      if (!isItemType(stack.item)) return rejectAnvil('invalid-command')
      const metadata = inventorySlotMetadata(playerId, command.slot)
      const requestedName = command.name.trim()
      const currentName = metadata.name ?? ''
      const currentDurability = inventory.durability[command.slot] ?? null
      const needsRepair = currentDurability !== null && currentDurability.current < currentDurability.max
      if (requestedName === currentName && !needsRepair) return rejectAnvil('no-change')
      const ironSlot = needsRepair
        ? inventory.slots.findIndex((candidate, slot) =>
            slot !== command.slot && candidate?.item === 'iron_ingot' && candidate.count > 0,
          )
        : -1
      const iron = ironSlot < 0 ? undefined : inventory.slots[ironSlot]
      const material: { readonly item: ItemType; readonly count: number } | undefined =
        iron !== null && iron !== undefined && isItemType(iron.item)
          ? { item: iron.item, count: iron.count }
          : undefined
      const usableIron = material === undefined || iron === null || iron === undefined ? undefined : iron
      const operationInput = {
        item: stack.item,
        durability: currentDurability,
        name: requestedName,
        currentName: metadata.name,
        ...(metadata.enchantment === null ? {} : { enchantedItem: metadata.enchantment }),
        ...(material === undefined
          ? {}
          : { material }),
      }
      const planResult = planAnvilOperation(operationInput)
      if (Result.isFailure(planResult)) {
        return rejectAnvil('invalid-command', 'invalid-command', {
          _tag: 'AnvilPlanFailure',
          failure: planResult.failure,
        })
      }
      const plan = planResult.success
      if (!plan.ok) {
        const reason = plan.reason === 'nothing-to-do'
          ? 'no-change'
          : plan.reason === 'incompatible-input' && needsRepair && usableIron === undefined
            ? 'missing-iron'
            : 'invalid-command'
        return rejectAnvil(reason)
      }
      if (plan.materialCost > 0 && (usableIron === undefined || usableIron.count < plan.materialCost)) {
        return rejectAnvil('missing-iron')
      }
      const remainingExperienceResult = spendExperienceLevels(playerVitals.experience, plan.levelCost)
      if (Result.isFailure(remainingExperienceResult)) {
        return rejectAnvil('invalid-command', 'invalid-command', {
          _tag: 'AnvilExperienceSpendFailure',
          failure: remainingExperienceResult.failure,
        })
      }
      const remainingExperience = remainingExperienceResult.success
      if (remainingExperience === undefined) return rejectAnvil('insufficient-experience')
      const outputEnchantment = enchantedItemFromAnvilOutput(plan.output)
      if (plan.output.enchantments.length > 0 && outputEnchantment === undefined) return rejectAnvil('invalid-command')
      const facility = hasReachableFacility(presence, 'anvil')
      if (Result.isFailure(facility)) return rejectAnvil('invalid-command', 'invalid-command', facility.failure)
      if (!facility.success) return rejectAnvil('invalid-command')
      const advanced = advanceRevision()
      if (Result.isFailure(advanced)) return rejectAnvil('invalid-command', 'invalid-command', advanced.failure)
      if (plan.materialCost > 0 && usableIron !== undefined) {
        inventory.slots[ironSlot] = usableIron.count === plan.materialCost
          ? null
          : { ...usableIron, count: usableIron.count - plan.materialCost }
        if (usableIron.count === plan.materialCost) inventory.durability[ironSlot] = null
      }
      inventory.durability[command.slot] = plan.output.durability
      playerVitals.experience = remainingExperience
      setInventorySlotMetadata(playerId, command.slot, {
        name: plan.output.customName === null ? null : String(plan.output.customName),
        enchantment: outputEnchantment ?? null,
      })
      const result: AnvilCommandResult = { _tag: 'AnvilCommandResult', commandId: command.commandId, accepted: true, revision }
      cacheAnvilResult(playerId, resultKey, fingerprint, result)
      notifyStateChanged()
      broadcast({ _tag: 'PlayerInventoryDelta', world: presence.world, revision, player: playerId, state: inventorySnapshot(inventory) })
      broadcast({ _tag: 'PlayerVitalsDelta', world: presence.world, revision, player: playerId, state: vitalsSnapshot(playerVitals) })
      sendAnvil(client, anvilNamesDelta(playerId))
      sendEnchanting(client, enchantmentsDelta(playerId))
      sendAnvil(client, result)
      return { accepted: true, message: anvilMessage }
    }
    const enchantingMessage = decodeEnchantingWireMessage(frame)
    if (enchantingMessage?._tag === 'EnchantingCommand') {
      if (client.playerId === null) return { accepted: false, reason: 'join-required' }
      const command = enchantingMessage
      const playerId = client.playerId
      const resultKey = enchantingResultKey(playerId, command.commandId)
      const fingerprint = enchantingFingerprint(command)
      const cached = enchantingResults.get(playerId, resultKey)
      if (cached !== undefined) {
        if (cached.fingerprint !== fingerprint) return { accepted: false, reason: 'invalid-command' }
        sendEnchanting(client, cached.result)
        return cached.result.accepted
          ? { accepted: true, message: enchantingMessage }
          : { accepted: false, reason: receiveReasonForRejection(cached.result.reason) }
      }
      const rejectEnchanting = (
        reason: Extract<EnchantingCommandResult, { accepted: false }>['reason'],
        receiveReason: Extract<ReceiveResult, { accepted: false }>['reason'] = 'invalid-command',
        failure?: MultiplayerServerCoreFailure,
      ): ReceiveResult => {
        const result: EnchantingCommandResult = { _tag: 'EnchantingCommandResult', commandId: command.commandId, accepted: false, revision, reason }
        if (failure === undefined) cacheEnchantingResult(playerId, resultKey, fingerprint, result)
        sendEnchanting(client, result)
        return failure === undefined
          ? { accepted: false, reason: receiveReason }
          : { accepted: false, reason: receiveReason, failure }
      }
      if (command.player !== playerId) return rejectEnchanting('unauthorized-player', 'identity-spoof')
      if (command.world !== worldId) return rejectEnchanting('wrong-world', 'wrong-world')
      if (!acceptsExpectedRevision(command.expectedRevision, commandFloor, revision)) return rejectEnchanting('stale-revision')
      const inventory = inventories.get(playerId)
      const presence = players.get(playerId)
      const playerVitals = vitals.get(playerId)
      if (inventory === undefined || presence === undefined || playerVitals === undefined || playerVitals.health <= 0) return rejectEnchanting('invalid-command')
      const { at } = command
      if (!isInBounds(at) || !isFacilityWithinReach(presence, at)) return rejectEnchanting('invalid-command')
      const facility = blockAt(at)
      if (Result.isFailure(facility)) return rejectEnchanting('invalid-command', 'invalid-command', facility.failure)
      if (facility.success !== 'enchanting_table') return rejectEnchanting('invalid-command')
      if (![at.x - 2, at.x + 2, at.y + 1, at.z - 2, at.z + 2].every(Number.isSafeInteger)) return rejectEnchanting('invalid-command')
      const tablePosition = Schema.decodeUnknownResult(BlockPositionSchema)(at)
      if (Result.isFailure(tablePosition)) return rejectEnchanting('invalid-command')
      const shelfCells = new Map<string, BlockId>()
      for (let dx = -2; dx <= 2; dx += 1) {
        for (let dz = -2; dz <= 2; dz += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== 2) continue
          for (let dy = 0; dy <= 1; dy += 1) {
            for (const cell of [
              { x: at.x + Math.trunc(dx / 2), y: at.y + dy, z: at.z + Math.trunc(dz / 2) },
              { x: at.x + dx, y: at.y + dy, z: at.z + dz },
            ]) {
              const key = positionKey(cell)
              if (shelfCells.has(key)) continue
              const block = blockAt(cell)
              if (Result.isFailure(block)) return rejectEnchanting('invalid-command', 'invalid-command', block.failure)
              if (block.success !== null && !isBlockType(block.success)) return rejectEnchanting('invalid-command')
              const id = block.success === null ? Option.some(AIR_BLOCK_ID) : blockIdOf(block.success)
              if (Option.isNone(id)) return rejectEnchanting('invalid-command')
              shelfCells.set(key, id.value)
            }
          }
        }
      }
      const counted = countEnchantmentTableBookshelves({
        tablePosition: tablePosition.success,
        blockIdAt: (position) => Option.getOrThrow(Option.fromNullishOr(shelfCells.get(positionKey(position)))),
      })
      if (Result.isFailure(counted)) return rejectEnchanting('invalid-command')
      if (counted.success !== command.bookshelfCount) return rejectEnchanting('bookshelf-count-mismatch')
      const stack = inventory.slots[command.slot]
      if (stack === null || stack === undefined) return rejectEnchanting('no-item')
      if (!isItemType(stack.item)) return rejectEnchanting('invalid-item')
      const current = enchantments.get(playerId) ?? { seed: options.seed >>> 0, items: new Map<number, EnchantedItem>() }
      const item = decodeEnchantedItem({
        item: stack.item,
        durability: inventory.durability[command.slot] ?? null,
        enchantments: current.items.get(command.slot)?.enchantments ?? [],
      })
      if (!item.ok) return rejectEnchanting('invalid-item')
      const totalExperienceResult = TotalExperience.result(playerVitals.experience)
      if (Result.isFailure(totalExperienceResult)) {
        return rejectEnchanting('invalid-command', 'invalid-command', {
          _tag: 'ExperienceFailure',
          failure: totalExperienceResult.failure,
        })
      }
      const lapis = inventory.slots.reduce(
        (total, candidate) => total + (candidate?.item === 'lapis_lazuli' ? candidate.count : 0),
        0,
      )
      const seed = RandomSeed.result(current.seed)
      const bookshelfCount = Schema.decodeUnknownResult(EnchantmentBookshelfCountSchema)(counted.success)
      if (Result.isFailure(seed) || Result.isFailure(bookshelfCount)) return rejectEnchanting('invalid-command')
      const offers = generateEnchantmentTableOffersForItem(item.value.item, seed.success, bookshelfCount.success)
      if (Result.isFailure(offers)) return rejectEnchanting('invalid-command')
      const outcome = applyEnchantmentOffer({
        seed: current.seed,
        bookshelfCount: counted.success,
        playerLevel: levelForTotalExperience(totalExperienceResult.success),
        lapis,
        item: item.value,
      }, offers.success[command.offer])
      if (!outcome.ok) {
        const reason: Extract<EnchantingCommandResult, { accepted: false }>['reason'] =
          outcome.reason === 'invalid_state' || outcome.reason === 'invalid_offer'
            ? 'invalid-command'
            : outcome.reason === 'no_item'
              ? 'no-item'
              : outcome.reason === 'invalid_item'
                ? 'invalid-item'
                : outcome.reason === 'incompatible_item'
                  ? 'incompatible-item'
                  : outcome.reason === 'conflicting_enchantment'
                    ? 'conflicting-enchantment'
                    : outcome.reason === 'insufficient_level'
                      ? 'insufficient-level'
                      : 'insufficient-lapis'
        return rejectEnchanting(reason)
      }
      if (outcome.state.item === null) return rejectEnchanting('no-item')
      const splitBook = stack.item === 'book' && stack.count > 1
      const outputSlot = splitBook ? inventory.slots.findIndex((candidate) => candidate === null) : command.slot
      if (outputSlot < 0) return rejectEnchanting('inventory-full')
      const experienceLevelResult = ExperienceLevel.result(outcome.state.playerLevel)
      if (Result.isFailure(experienceLevelResult)) {
        return rejectEnchanting('invalid-command', 'invalid-command', {
          _tag: 'ExperienceFailure',
          failure: experienceLevelResult.failure,
        })
      }
      const updatedTotalExperience = totalExperienceAtLevel(experienceLevelResult.success)
      const reserved = revisionAfter(1)
      if (Result.isFailure(reserved)) return rejectEnchanting('invalid-command', 'invalid-command', reserved.failure)
      let remainingLapis = lapis - outcome.state.lapis
      for (let slot = 0; slot < inventory.slots.length && remainingLapis > 0; slot += 1) {
        const candidate = inventory.slots[slot]
        if (candidate?.item !== 'lapis_lazuli') continue
        const consumed = Math.min(candidate.count, remainingLapis)
        inventory.slots[slot] = consumed === candidate.count ? null : { ...candidate, count: candidate.count - consumed }
        if (consumed === candidate.count) inventory.durability[slot] = null
        remainingLapis -= consumed
      }
      if (remainingLapis !== 0) return rejectEnchanting('insufficient-lapis')
      if (stack.item === 'book') {
        inventory.slots[command.slot] = splitBook ? { ...stack, count: stack.count - 1 } : { item: 'enchanted_book', count: 1 }
        if (splitBook) inventory.slots[outputSlot] = { item: 'enchanted_book', count: 1 }
        inventory.durability[outputSlot] = null
      }
      current.seed = outcome.state.seed
      current.items.set(outputSlot, outcome.state.item)
      enchantments.set(playerId, current)
      const bookName = splitBook ? anvilNames.get(playerId)?.get(command.slot) : undefined
      if (bookName !== undefined) anvilNames.get(playerId)?.set(outputSlot, bookName)
      playerVitals.experience = updatedTotalExperience
      // revisionAfter(1) succeeded before the lapis was consumed, and nothing has advanced the revision since.
      Result.getOrThrow(advanceRevision())
      const result: EnchantingCommandResult = { _tag: 'EnchantingCommandResult', commandId: command.commandId, accepted: true, revision }
      cacheEnchantingResult(playerId, resultKey, fingerprint, result)
      notifyStateChanged()
      broadcast({ _tag: 'PlayerInventoryDelta', world: presence.world, revision, player: playerId, state: inventorySnapshot(inventory) })
      broadcast({ _tag: 'PlayerVitalsDelta', world: presence.world, revision, player: playerId, state: vitalsSnapshot(playerVitals) })
      if (bookName !== undefined) sendAnvil(client, anvilNamesDelta(playerId))
      sendEnchanting(client, enchantmentsDelta(playerId))
      sendEnchanting(client, result)
      return { accepted: true, message: enchantingMessage }
    }
    const playerDamageMessage = decodePlayerDamageWireMessage(frame)
    if (playerDamageMessage?._tag === 'PlayerDamageCommand') {
      if (client.playerId === null) return { accepted: false, reason: 'join-required' }
      const cachePlayer = client.playerId
      const command: PlayerDamageCommand = playerDamageMessage
      const resultKey = playerDamageResultKey(client.playerId, command.commandId)
      const fingerprint = playerDamageFingerprint(command)
      const cached = playerDamageResults.get(cachePlayer, resultKey)
      if (cached !== undefined) {
        if (cached.fingerprint !== fingerprint) return { accepted: false, reason: 'invalid-command' }
        sendPlayerDamage(client, cached.result)
        return cached.result.accepted
          ? { accepted: true, message: playerDamageMessage }
          : { accepted: false, reason: receiveReasonForRejection(cached.result.reason) }
      }
      const rejectDamage = (
        reason: NonNullable<PlayerDamageCommandResult['reason']>,
        receiveReason: Extract<ReceiveResult, { accepted: false }>['reason'] = 'invalid-command',
        failure?: MultiplayerServerCoreFailure,
      ): ReceiveResult => {
        const result: PlayerDamageCommandResult = {
          _tag: 'PlayerDamageCommandResult',
          commandId: command.commandId,
          accepted: false,
          revision,
          reason,
        }
        if (failure === undefined) cachePlayerDamageResult(cachePlayer, resultKey, fingerprint, result)
        sendPlayerDamage(client, result)
        return failure === undefined
          ? { accepted: false, reason: receiveReason }
          : { accepted: false, reason: receiveReason, failure }
      }
      if (command.player !== client.playerId) return rejectDamage('unauthorized-player', 'identity-spoof')
      if (command.world !== worldId) return rejectDamage('wrong-world', 'wrong-world')
      if (!acceptsExpectedRevision(command.expectedRevision, commandFloor, revision)) return rejectDamage('stale-revision')
      const playerVitals = vitals.get(client.playerId)
      const presence = players.get(client.playerId)
      if (playerVitals === undefined || presence === undefined || playerVitals.health <= 0) {
        return rejectDamage('invalid-command')
      }

      const currentEffects = statusEffects.get(client.playerId) ?? emptyStatusEffectState()
      const validatedEffects = Result.getOrThrow(Schema.decodeUnknownResult(ValidatedStatusEffectStateSchema)(currentEffects))
      const absorbed = absorbStatusEffectDamage(validatedEffects, command.amount)
      const absorptionChanged = absorbed.state.absorptionHealthPoints !== currentEffects.absorptionHealthPoints
      const nextRevision = revisionAfter(1)
      if (Result.isFailure(nextRevision)) return rejectDamage('invalid-command', 'invalid-command', nextRevision.failure)
      const effectsWire = absorptionChanged ? statusEffectsToWire(absorbed.state) : undefined
      if (effectsWire !== undefined && Result.isFailure(effectsWire)) return rejectDamage('invalid-command', 'invalid-command', effectsWire.failure)
      const effectsFrame = effectsWire !== undefined && Result.isSuccess(effectsWire)
        ? encodeBrewing({ _tag: 'PlayerStatusEffectsDelta', world: worldId, revision: nextRevision.success, player: client.playerId, state: effectsWire.success })
        : undefined
      if (effectsFrame !== undefined && Result.isFailure(effectsFrame)) return rejectDamage('invalid-command', 'invalid-command', effectsFrame.failure)
      const advanced = advanceRevision()
      if (Result.isFailure(advanced)) return rejectDamage('invalid-command', 'invalid-command', advanced.failure)
      if (absorptionChanged) statusEffects.set(client.playerId, absorbed.state)
      const wasAlive = playerVitals.health > 0
      playerVitals.health = Math.max(
        0,
        playerVitals.health - absorbed.damage,
        command.minimumHealthPoints ?? 0,
      )
      const result: PlayerDamageCommandResult = {
        _tag: 'PlayerDamageCommandResult',
        commandId: command.commandId,
        accepted: true,
        revision,
      }
      cachePlayerDamageResult(cachePlayer, resultKey, fingerprint, result)
      const deltas = [
        ...applyPlayerDeaths(wasAlive && playerVitals.health <= 0 ? [client.playerId] : [], revision),
        {
          _tag: 'PlayerVitalsDelta' as const,
          world: presence.world,
          revision,
          player: client.playerId,
          state: vitalsSnapshot(playerVitals),
        },
      ]
      notifyStateChanged()
      sendPlayerDamage(client, result)
      for (const delta of deltas) publishDelta(delta)
      if (effectsFrame !== undefined && Result.isSuccess(effectsFrame)) broadcastFrame(effectsFrame.success)
      return { accepted: true, message: playerDamageMessage }
    }
    const witherMessage = decodeWitherWireMessage(frame)
    if (witherMessage?._tag === 'WitherCommand') {
      if (client.playerId === null) return { accepted: false, reason: 'join-required' }
      const cachePlayer = client.playerId
      const command = witherMessage.command
      if (command.actor !== client.playerId) return { accepted: false, reason: 'identity-spoof' }
      const resultKey = `${String(command.actor)}\u0000${command.requestId}`
      const cachedResult = witherCommandResults.get(cachePlayer, resultKey)
      if (cachedResult !== undefined) {
        sendWither(client, cachedResult)
        return cachedResult.accepted
          ? { accepted: true, message: witherMessage }
          : { accepted: false, reason: 'invalid-command' }
      }
      const rejectWither = (reason: 'stale-revision' | 'invalid-command'): ReceiveResult => {
        const result = { _tag: 'WitherCommandResult', requestId: command.requestId, accepted: false, revision: witherRevision, reason } as const
        witherCommandResults.set(cachePlayer, resultKey, result)
        sendWither(client, result)
        return { accepted: false, reason: 'invalid-command' }
      }
      const rejectWitherFailure = (operation: WitherOperation, failure: WitherRuntimeFailure): ReceiveResult => {
        const result = { _tag: 'WitherCommandResult', requestId: command.requestId, accepted: false, revision: witherRevision, reason: 'invalid-command' } as const
        sendWither(client, result)
        return {
          accepted: false,
          reason: 'invalid-command',
          failure: { _tag: 'WitherRuntimeFailure', operation, failure },
        }
      }
      const rejectWitherCoreFailure = (failure: MultiplayerServerCoreFailure): ReceiveResult => {
        const result = { _tag: 'WitherCommandResult', requestId: command.requestId, accepted: false, revision: witherRevision, reason: 'invalid-command' } as const
        sendWither(client, result)
        return { accepted: false, reason: 'invalid-command', failure }
      }
      if (command.expectedRevision !== witherRevision) {
        return rejectWither('stale-revision')
      }
      // Every accepted wither command advances witherRevision once, so the advance is checked before any change.
      const nextWitherRevision = revisionAfterSteps('wither', witherRevision, 1)
      if (Result.isFailure(nextWitherRevision)) return rejectWitherCoreFailure(nextWitherRevision.failure)
      if (command._tag === 'SummonWither') {
        if (command.dimension !== worldId) return { accepted: false, reason: 'wrong-world' }
        if ((vitals.get(cachePlayer)?.health ?? 0) <= 0) return rejectWither('invalid-command')
        const actor = players.get(cachePlayer)
        const hasIntegerPosition = Number.isInteger(command.position.x)
          && Number.isInteger(command.position.y)
          && Number.isInteger(command.position.z)
        let blockReadFailure: MultiplayerServerCoreFailure | undefined
        const summonResult = matchRuntimeWitherSummon(
          { x: Math.floor(command.position.x), y: Math.floor(command.position.y), z: Math.floor(command.position.z) },
          (position) => {
            const block = blockAt(position)
            if (Result.isFailure(block)) {
              blockReadFailure ??= block.failure
              return undefined
            }
            return block.success ?? undefined
          },
        )
        if (blockReadFailure !== undefined) return rejectWitherCoreFailure(blockReadFailure)
        if (Result.isFailure(summonResult)) return rejectWitherFailure('match-summon', summonResult.failure)
        const summon = summonResult.success
        if (!hasIntegerPosition || actor === undefined || summon === undefined || Math.hypot(
          actor.at.x - command.position.x,
          actor.at.y - command.position.y,
          actor.at.z - command.position.z,
        ) > WITHER_INTERACTION_RANGE) {
          return rejectWither('invalid-command')
        }
        const summonState = summonRuntimeWither(witherState, command.dimension, summon.spawnPosition)
        if (Result.isFailure(summonState)) return rejectWitherFailure('summon', summonState.failure)
        const reserved = revisionAfter(1)
        if (Result.isFailure(reserved)) return rejectWitherCoreFailure(reserved.failure)
        const outside = firstOutsideAddressableCells(positionsOfWrite({ _tag: 'wither', state: summonState.success }))
        if (outside !== undefined) return rejectWitherCoreFailure(outside)
        const committed = commitBlockEdits(summon.consumedBlocks.map((at) => ({ at, block: null })))
        if (Result.isFailure(committed)) return rejectWitherCoreFailure(committed.failure)
        Result.getOrThrow(writePositions([{ _tag: 'wither', state: summonState.success }]))
        // revisionAfter(1) succeeded above, and writing the wither does not advance the revision.
        Result.getOrThrow(advanceRevision())
        disturbFallingBlocks(summon.consumedBlocks)
        broadcastBlockCommit(committed.success, revision)
      } else {
        const actor = players.get(cachePlayer)
        const actorVitals = vitals.get(cachePlayer)
        const target = witherState.withers.find(({ id }) => id === command.id)
        const lastAttackMs = lastWitherAttackMs.get(cachePlayer)
        if (command.kind !== 'melee' || command.amount <= 0 || actor === undefined || actorVitals === undefined
          || actorVitals.health <= 0 || target === undefined || actor.world !== target.dimension
          || target.dimension !== worldId || (lastAttackMs !== undefined && (options.now?.() ?? Date.now()) - lastAttackMs < WITHER_ATTACK_COOLDOWN_MS) || Math.hypot(
          actor.at.x - target.state.feetPosition.x,
          actor.at.y - target.state.feetPosition.y,
          actor.at.z - target.state.feetPosition.z,
        ) > WITHER_INTERACTION_RANGE) {
          return rejectWither('invalid-command')
        }
        const damageResult = damageRuntimeWither(witherState, command.id, WITHER_ATTACK_DAMAGE, 'melee')
        if (Result.isFailure(damageResult)) return rejectWitherFailure('damage', damageResult.failure)
        const death = damageResult.success.death
        const drop: AuthoritativeEntityState | undefined = death === undefined ? undefined : {
          _tag: 'item-drop',
          entityId: makeEntityId(`${command.id}:drop:${String(nextWitherRevision.success)}`),
          at: death.drop.position,
          stack: { item: death.drop.item, count: death.drop.count },
        }
        if (drop !== undefined) {
          const reserved = revisionAfter(1)
          if (Result.isFailure(reserved)) return rejectWitherCoreFailure(reserved.failure)
          // mc-sim drops the nether star at the wither's stored feet, which writePositions or load validation admitted.
          Result.getOrThrow(writePositions([{ _tag: 'entity', entity: drop }]))
          // revisionAfter(1) succeeded above, and writing the drop does not advance the revision.
          Result.getOrThrow(advanceRevision())
          broadcast({ _tag: 'EntitySpawnDelta', world: worldId, revision, entity: drop })
        }
        lastWitherAttackMs.set(cachePlayer, options.now?.() ?? Date.now())
        // Damage changes health only, so every wither and skull keeps its stored, admitted position.
        Result.getOrThrow(writePositions([{ _tag: 'wither', state: damageResult.success.state }]))
      }
      witherRevision = nextWitherRevision.success
      notifyStateChanged()
      const acceptedResult = { _tag: 'WitherCommandResult', requestId: command.requestId, accepted: true, revision: witherRevision } as const
      witherCommandResults.set(cachePlayer, resultKey, acceptedResult)
      sendWither(client, acceptedResult)
      broadcastWither(witherSnapshot())
      return { accepted: true, message: witherMessage }
    }
    const enderDragonMessage = decodeEnderDragonWireMessage(frame)
    if (enderDragonMessage?._tag === 'EnderDragonCommand') {
      if (client.playerId === null) return { accepted: false, reason: 'join-required' }
      const cachePlayer = client.playerId
      const command = enderDragonMessage.command
      if (command.actor !== client.playerId) return { accepted: false, reason: 'identity-spoof' }
      if (dimension !== 'end') return { accepted: false, reason: 'wrong-world' }
      const resultKey = `${String(command.actor)}\u0000${command.requestId}`
      const cachedResult = enderDragonCommandResults.get(cachePlayer, resultKey)
      if (cachedResult !== undefined) {
        sendEnderDragon(client, cachedResult)
        return cachedResult.accepted
          ? { accepted: true, message: enderDragonMessage }
          : { accepted: false, reason: 'invalid-command' }
      }
      const rejectEnderDragon = (reason: 'stale-revision' | 'invalid-command'): ReceiveResult => {
        const result = { _tag: 'EnderDragonCommandResult', requestId: command.requestId, accepted: false, revision: enderDragonRevision, reason } as const
        enderDragonCommandResults.set(cachePlayer, resultKey, result)
        sendEnderDragon(client, result)
        return { accepted: false, reason: 'invalid-command' }
      }
      if (!acceptsExpectedRevision(command.expectedRevision, enderDragonCommandFloor, enderDragonRevision)) return rejectEnderDragon('stale-revision')
      const actor = players.get(cachePlayer)
      const actorVitals = vitals.get(cachePlayer)
      const lastAttackMs = lastEnderDragonAttackMs.get(cachePlayer)
      const angle = enderDragonState.phaseTimerSecs * (enderDragonState.phase === 'charging' ? 1.4 : 0.35)
      const radius = enderDragonState.phase === 'perching' ? 4 : enderDragonState.phase === 'charging' ? 8 : 20
      const dragonAt = { x: Math.cos(angle) * radius, y: 72 + Math.sin(angle * 0.5) * 8, z: Math.sin(angle) * radius }
      if (actor === undefined || actorVitals === undefined || actor.world !== worldId || actorVitals.health <= 0
        || enderDragonState.phase === 'dead' || (lastAttackMs !== undefined && (options.now?.() ?? Date.now()) - lastAttackMs < ENDER_DRAGON_ATTACK_COOLDOWN_MS)
        || Math.hypot(actor.at.x - dragonAt.x, actor.at.y - dragonAt.y, actor.at.z - dragonAt.z) > ENDER_DRAGON_INTERACTION_RANGE) {
        return rejectEnderDragon('invalid-command')
      }
      const damage = damageEnderDragonByPlayer(enderDragonState, ENDER_DRAGON_ATTACK_DAMAGE)
      if (damage._tag === 'Rejected') return rejectEnderDragon('invalid-command')
      const revisionSteps = damage.events.filter((event) => event._tag === 'ExperienceRewarded'
        || event._tag === 'DragonEggRewarded'
        || event._tag === 'ExitPortalMaterializationRequested').length
      const rejectEnderDragonFailure = (failure: MultiplayerServerCoreFailure): ReceiveResult => {
        sendEnderDragon(client, { _tag: 'EnderDragonCommandResult', requestId: command.requestId, accepted: false, revision: enderDragonRevision, reason: 'invalid-command' })
        return { accepted: false, reason: 'invalid-command', failure }
      }
      const reserved = revisionAfter(revisionSteps)
      if (Result.isFailure(reserved)) return rejectEnderDragonFailure(reserved.failure)
      const nextEnderDragonRevision = revisionAfterSteps('ender-dragon', enderDragonRevision, 1)
      if (Result.isFailure(nextEnderDragonRevision)) return rejectEnderDragonFailure(nextEnderDragonRevision.failure)
      let portalDelta: BlockCommit | undefined
      if (damage.events.some((event) => event._tag === 'ExitPortalMaterializationRequested')) {
        const edits: BlockOverride[] = []
        for (let x = -1; x <= 1; x += 1) {
          for (let z = -1; z <= 1; z += 1) edits.push({ at: { x, y: 64, z }, block: END_EXIT_PORTAL_BLOCK })
        }
        const committed = commitBlockEdits(edits)
        if (Result.isFailure(committed)) return rejectEnderDragonFailure(committed.failure)
        portalDelta = committed.success
      }
      lastEnderDragonAttackMs.set(cachePlayer, options.now?.() ?? Date.now())
      enderDragonState = damage.state
      // revisionAfter(revisionSteps) succeeded above, and each advancing event below advances the revision once.
      for (const event of damage.events) {
        if (event._tag === 'ExperienceRewarded') {
          actorVitals.experience += event.amount
          Result.getOrThrow(advanceRevision())
          broadcast({ _tag: 'PlayerVitalsDelta', world: actor.world, revision, player: cachePlayer, state: vitalsSnapshot(actorVitals) })
        }
        if (event._tag === 'DragonEggRewarded') {
          const drop: AuthoritativeEntityState = {
            _tag: 'item-drop',
            entityId: makeEntityId(`ender-dragon:egg:${String(nextEnderDragonRevision.success)}`),
            at: { x: 0, y: 65, z: 0 },
            stack: { item: event.item, count: event.count },
          }
          // The egg lands on a fixed cell near the origin, which is addressable.
          Result.getOrThrow(writePositions([{ _tag: 'entity', entity: drop }]))
          Result.getOrThrow(advanceRevision())
          broadcast({ _tag: 'EntitySpawnDelta', world: worldId, revision, entity: drop })
        }
        if (event._tag === 'ExitPortalMaterializationRequested') {
          Result.getOrThrow(advanceRevision())
          broadcastBlockCommit(Option.getOrThrow(Option.fromNullishOr(portalDelta)), revision)
        }
      }
      enderDragonRevision = nextEnderDragonRevision.success
      enderDragonCommandFloor = enderDragonRevision
      notifyStateChanged()
      const acceptedResult = { _tag: 'EnderDragonCommandResult', requestId: command.requestId, accepted: true, revision: enderDragonRevision } as const
      enderDragonCommandResults.set(cachePlayer, resultKey, acceptedResult)
      sendEnderDragon(client, acceptedResult)
      broadcastEnderDragon(enderDragonSnapshot())
      return { accepted: true, message: enderDragonMessage }
    }
    const sleepMessage = decodeSleepWireMessage(frame)
    if (sleepMessage?._tag === 'SleepCommand') {
      if (client.playerId === null) return { accepted: false, reason: 'join-required' }
      if (sleepMessage.command.actor !== client.playerId) return { accepted: false, reason: 'identity-spoof' }
      // An accepted sleep command can skip the night, which advances the revision after the sleep state changed.
      const reserved = revisionAfter(1)
      if (Result.isFailure(reserved)) return { accepted: false, reason: 'invalid-command', failure: reserved.failure }
      // execute records the request and the client receives its result, so a bed cell that cannot be read fails the
      // command before either happens. A cell read here reads the same way inside execute, since nothing writes between.
      const command = sleepMessage.command
      if (command._tag === 'EnterSleep' && [command.bed.x, command.bed.y, command.bed.z].every(Number.isSafeInteger)
        && sleepValidationReadsBed(client.playerId, command.bed)) {
        const bed = blockAt(command.bed)
        if (Result.isFailure(bed)) return { accepted: false, reason: 'invalid-command', failure: bed.failure }
      }
      sleepBlockReadFailure = undefined
      const result = sleepAuthority.execute(command, intentContext())
      sendSleep(client, { _tag: 'SleepCommandResult', result })
      if (sleepBlockReadFailure !== undefined) {
        const failure = sleepBlockReadFailure
        sleepBlockReadFailure = undefined
        return { accepted: false, reason: 'invalid-command', failure }
      }
      if (!result.accepted) return { accepted: false, reason: 'invalid-command' }
      // revisionAfter(1) succeeded above, and nothing has advanced the revision since.
      Result.getOrThrow(publishSleepEvents(result.revision, result.events))
      return { accepted: true, message: sleepMessage }
    }
    const decoded = decodeFrame(frame, replicatedOwners)
    if (Result.isFailure(decoded)) return { accepted: false, reason: 'malformed-frame' }
    const message = decoded.success

    if (message._tag === 'DrinkPotionCommand') {
      if (client.playerId === null) return { accepted: false, reason: 'join-required' }
      const playerId = client.playerId
      const resultKey = brewingResultKey(playerId, message.commandId)
      const fingerprint = brewingFingerprint(message)
      const cached = brewingResults.get(playerId, resultKey)
      if (cached !== undefined) {
        if (cached.fingerprint !== fingerprint) return { accepted: false, reason: 'invalid-command' }
        if (cached.result._tag !== 'DrinkPotionCommandAccepted' && cached.result._tag !== 'DrinkPotionCommandRejected') return { accepted: false, reason: 'invalid-command' }
        const sent = sendBrewing(client, cached.result)
        if (Result.isFailure(sent)) return { accepted: false, reason: 'invalid-command', failure: sent.failure }
        return cached.result._tag === 'DrinkPotionCommandAccepted'
          ? { accepted: true, message }
          : { accepted: false, reason: receiveReasonForRejection(cached.result.reason) }
      }
      const rejectDrink = (
        reason: BrewingRejectionReason,
        receiveReason: RejectedReceiveReason = 'invalid-command',
        failure?: MultiplayerServerCoreFailure,
      ): ReceiveResult => {
        const result: DrinkPotionResult = { _tag: 'DrinkPotionCommandRejected', commandId: message.commandId, revision, reason }
        const encoded = encodeBrewing(result)
        if (Result.isFailure(encoded)) return { accepted: false, reason: 'invalid-command', failure: encoded.failure }
        if (failure === undefined) cacheBrewingResult(playerId, resultKey, fingerprint, result)
        client.send(encoded.success)
        return failure === undefined ? { accepted: false, reason: receiveReason } : { accepted: false, reason: receiveReason, failure }
      }
      if (message.player !== playerId) return rejectDrink('unauthorized-player', 'identity-spoof')
      if (message.world !== worldId) return rejectDrink('wrong-world', 'wrong-world')
      if (!acceptsExpectedRevision(message.expectedRevision, commandFloor, revision)) return rejectDrink('stale-revision')
      const inventory = inventories.get(playerId)
      const presence = players.get(playerId)
      const playerVitals = vitals.get(playerId)
      if (inventory === undefined || presence === undefined || playerVitals === undefined || playerVitals.health <= 0) return rejectDrink('invalid-command')
      const source = inventory.slots[message.slot]
      if (source === null || source === undefined) return rejectDrink('missing-ingredients')
      const potion = potionDrinkEffect(source.item)
      if (potion === undefined) return rejectDrink('invalid-command')
      const nextSlots = inventory.slots.map(cloneStack)
      nextSlots[message.slot] = source.count === 1 ? null : { ...source, count: source.count - 1 }
      if (addStackToInventory(nextSlots, { item: 'glass_bottle', count: 1 }) !== null) return rejectDrink('no-room')
      const nextDurability = [...inventory.durability]
      if (source.count === 1) nextDurability[message.slot] = null
      const applied = potion.effect === null ? undefined : applyStatusEffect(statusEffects.get(playerId) ?? emptyStatusEffectState(), potion.effect)
      if (applied !== undefined && Result.isFailure(applied)) return rejectDrink('invalid-command', 'invalid-command', { _tag: 'StatusEffectApplyFailure', failure: applied.failure })
      const nextEffects = applied !== undefined && Result.isSuccess(applied) ? applied.success.state : undefined
      const healing = applied !== undefined && Result.isSuccess(applied)
        ? applied.success.instantEffects.reduce((total, effect) => total + (effect.type === 'instant_health' ? 4 * 2 ** effect.amplifier : 0), 0)
        : 0
      const nextHealth = Math.min(PLAYER_MAXIMUM_HEALTH_POINTS, playerVitals.health + healing)
      const plannedRevision = revisionAfter(1)
      if (Result.isFailure(plannedRevision)) return rejectDrink('invalid-command', 'invalid-command', plannedRevision.failure)
      const plannedInventory = inventorySnapshot({ ...inventory, slots: nextSlots, durability: nextDurability })
      const inventoryFrame = Result.mapError(encodeFrame({ _tag: 'PlayerInventoryDelta', world: worldId, revision: plannedRevision.success, player: playerId, state: plannedInventory }, replicatedOwners), (failure): MultiplayerServerCoreFailure => ({ _tag: 'BrewingEncodingFailure', failure }))
      if (Result.isFailure(inventoryFrame)) return rejectDrink('invalid-command', 'invalid-command', inventoryFrame.failure)
      const effectsFrames: Array<WireText> = []
      if (nextEffects !== undefined && healing === 0) {
        const visible = statusEffectsToWire(nextEffects)
        if (Result.isFailure(visible)) return rejectDrink('invalid-command', 'invalid-command', visible.failure)
        const encoded = encodeBrewing({ _tag: 'PlayerStatusEffectsDelta', world: worldId, revision: plannedRevision.success, player: playerId, state: visible.success })
        if (Result.isFailure(encoded)) return rejectDrink('invalid-command', 'invalid-command', encoded.failure)
        effectsFrames.push(encoded.success)
      }
      const vitalsFrames = nextHealth === playerVitals.health ? [] : [Result.mapError(encodeFrame({ _tag: 'PlayerVitalsDelta', world: worldId, revision: plannedRevision.success, player: playerId, state: { ...playerVitals, health: nextHealth } }, replicatedOwners), (failure): MultiplayerServerCoreFailure => ({ _tag: 'BrewingEncodingFailure', failure }))]
      const encodedVitals = Result.all(vitalsFrames)
      if (Result.isFailure(encodedVitals)) return rejectDrink('invalid-command', 'invalid-command', encodedVitals.failure)
      const result: DrinkPotionResult = { _tag: 'DrinkPotionCommandAccepted', commandId: message.commandId, revision: plannedRevision.success }
      const resultFrame = encodeBrewing(result)
      if (Result.isFailure(resultFrame)) return rejectDrink('invalid-command', 'invalid-command', resultFrame.failure)
      const advanced = advanceRevision()
      if (Result.isFailure(advanced)) return rejectDrink('invalid-command', 'invalid-command', advanced.failure)
      if (source.count === 1) setInventorySlotMetadata(playerId, message.slot, { name: null, enchantment: null })
      inventory.slots.splice(0, inventory.slots.length, ...nextSlots)
      inventory.durability.splice(0, inventory.durability.length, ...nextDurability)
      if (nextEffects !== undefined) statusEffects.set(playerId, nextEffects)
      playerVitals.health = nextHealth
      notifyStateChanged()
      broadcastFrame(inventoryFrame.success)
      if (source.count === 1) {
        sendAnvil(client, anvilNamesDelta(playerId))
        sendEnchanting(client, enchantmentsDelta(playerId))
      }
      for (const encoded of effectsFrames) broadcastFrame(encoded)
      for (const encoded of encodedVitals.success) broadcastFrame(encoded)
      cacheBrewingResult(playerId, resultKey, fingerprint, result)
      client.send(resultFrame.success)
      return { accepted: true, message }
    }

    if (message._tag === 'BrewingCommand') {
      if (client.playerId === null) return { accepted: false, reason: 'join-required' }
      const command = message
      const playerId = client.playerId
      const resultKey = brewingResultKey(playerId, command.commandId)
      const fingerprint = brewingFingerprint(command)
      const cached = brewingResults.get(playerId, resultKey)
      if (cached !== undefined) {
        if (cached.fingerprint !== fingerprint) return { accepted: false, reason: 'invalid-command' }
        if (cached.result._tag !== 'BrewingCommandAccepted' && cached.result._tag !== 'BrewingCommandRejected') return { accepted: false, reason: 'invalid-command' }
        const sent = sendBrewing(client, cached.result)
        if (Result.isFailure(sent)) return { accepted: false, reason: 'invalid-command', failure: sent.failure }
        return cached.result._tag === 'BrewingCommandAccepted'
          ? { accepted: true, message }
          : { accepted: false, reason: receiveReasonForRejection(cached.result.reason) }
      }
      const rejectBrewing = (
        reason: BrewingRejectionReason,
        receiveReason: RejectedReceiveReason = 'invalid-command',
        failure?: MultiplayerServerCoreFailure,
      ): ReceiveResult => {
        const result: BrewingCommandResult = { _tag: 'BrewingCommandRejected', commandId: command.commandId, revision, reason }
        const encoded = encodeBrewing(result)
        if (Result.isFailure(encoded)) return { accepted: false, reason: 'invalid-command', failure: encoded.failure }
        if (failure === undefined) cacheBrewingResult(playerId, resultKey, fingerprint, result)
        client.send(encoded.success)
        return failure === undefined ? { accepted: false, reason: receiveReason } : { accepted: false, reason: receiveReason, failure }
      }
      if (command.player !== playerId) return rejectBrewing('unauthorized-player', 'identity-spoof')
      if (command.world !== worldId) return rejectBrewing('wrong-world', 'wrong-world')
      if (!acceptsExpectedRevision(command.expectedRevision, commandFloor, revision)) return rejectBrewing('stale-revision')
      const inventory = inventories.get(playerId)
      const presence = players.get(playerId)
      const playerVitals = vitals.get(playerId)
      if (inventory === undefined || presence === undefined || playerVitals === undefined || playerVitals.health <= 0) return rejectBrewing('invalid-command')
      const at = { ...command.at }
      const access = facilityIsAccessible(playerId, at, 'brewing_stand')
      if (Result.isFailure(access)) return rejectBrewing('invalid-command', 'invalid-command', access.failure)
      if (access.success !== null) return rejectBrewing('invalid-command')
      const current = brewingStands.get(positionKey(at))?.state
      if (current === undefined) return rejectBrewing('invalid-command')
      let next = current
      const nextSlots = inventory.slots.map(cloneStack)
      switch (command.action._tag) {
        case 'open': break
        case 'insert-fuel':
        case 'insert-bottle':
        case 'insert-ingredient': {
          if (hasInventorySlotMetadata(playerId, command.action.slot)) return rejectBrewing('invalid-command')
          const source = nextSlots[command.action.slot]
          if (source === null || source === undefined) return rejectBrewing('missing-ingredients')
          const inserted = insertBrewingItem(current, command.action, source)
          if (Result.isFailure(inserted)) {
            if (inserted.failure._tag === 'BrewingInsertRejected') return rejectBrewing('invalid-command')
            return rejectBrewing('invalid-command', 'invalid-command', { _tag: 'BrewingStateFailure', failure: inserted.failure })
          }
          next = inserted.success
          nextSlots[command.action.slot] = source.count === 1 ? null : { ...source, count: source.count - 1 }
          break
        }
        case 'collect': {
          const bottle = current.bottles[command.action.bottleIndex]
          if (bottle === undefined) return rejectBrewing('invalid-command')
          if (addStackToInventory(nextSlots, { item: bottle.item, count: bottle.count }) !== null) return rejectBrewing('no-room')
          const collected = setBrewingBottle(current, command.action.bottleIndex, undefined)
          if (Result.isFailure(collected)) return rejectBrewing('invalid-command', 'invalid-command', { _tag: 'BrewingStateFailure', failure: collected.failure })
          next = collected.success
          break
        }
      }
      const wire = brewingStateToWire(next)
      if (Result.isFailure(wire)) return rejectBrewing('invalid-command', 'invalid-command', { _tag: 'BrewingStateFailure', failure: wire.failure })
      const plannedRevision = revisionAfter(command.action._tag === 'open' ? 0 : 1)
      if (Result.isFailure(plannedRevision)) return rejectBrewing('invalid-command', 'invalid-command', plannedRevision.failure)
      const deltaFrame = encodeBrewing({ _tag: 'BrewingStandDelta', world: worldId, revision: plannedRevision.success, at, state: wire.success })
      if (Result.isFailure(deltaFrame)) return rejectBrewing('invalid-command', 'invalid-command', deltaFrame.failure)
      const result: BrewingCommandResult = { _tag: 'BrewingCommandAccepted', commandId: command.commandId, revision: plannedRevision.success }
      const resultFrame = encodeBrewing(result)
      if (Result.isFailure(resultFrame)) return rejectBrewing('invalid-command', 'invalid-command', resultFrame.failure)
      if (command.action._tag !== 'open') {
        const advanced = advanceRevision()
        if (Result.isFailure(advanced)) return rejectBrewing('invalid-command', 'invalid-command', advanced.failure)
        inventory.slots.splice(0, inventory.slots.length, ...nextSlots)
        brewingStands.set(positionKey(at), { at, state: next })
        notifyStateChanged()
        broadcastFrame(deltaFrame.success)
        broadcast({ _tag: 'PlayerInventoryDelta', world: worldId, revision, player: playerId, state: inventorySnapshot(inventory) })
      } else {
        client.send(deltaFrame.success)
      }
      cacheBrewingResult(playerId, resultKey, fingerprint, result)
      client.send(resultFrame.success)
      return { accepted: true, message }
    }

    if (message._tag === 'PlayerJoin') {
      if (client.playerId !== null) {
        return { accepted: false, reason: 'identity-spoof' }
      }
      if (playerClients.has(message.player)) return { accepted: false, reason: 'duplicate-player' }
      const visibleEffects = statusEffectsToWire(statusEffects.get(message.player) ?? emptyStatusEffectState())
      if (Result.isFailure(visibleEffects)) return { accepted: false, reason: 'invalid-command', failure: visibleEffects.failure }
      const blockSnapshot = replicatedSnapshotFrame()
      if (Result.isFailure(blockSnapshot)) return { accepted: false, reason: 'invalid-command', failure: blockSnapshot.failure }
      const brewingFrames: Array<WireText> = []
      for (const { at, state } of brewingStands.values()) {
        const wire = brewingStateToWire(state)
        if (Result.isFailure(wire)) return { accepted: false, reason: 'invalid-command', failure: { _tag: 'BrewingStateFailure', failure: wire.failure } }
        const encoded = encodeBrewing({ _tag: 'BrewingStandDelta', world: worldId, revision, at: { ...at }, state: wire.success })
        if (Result.isFailure(encoded)) return { accepted: false, reason: 'invalid-command', failure: encoded.failure }
        brewingFrames.push(encoded.success)
      }
      const effectsFrame = encodeBrewing({ _tag: 'PlayerStatusEffectsDelta', world: worldId, revision, player: message.player, state: visibleEffects.success })
      if (Result.isFailure(effectsFrame)) return { accepted: false, reason: 'invalid-command', failure: effectsFrame.failure }
      const persistedPosition = playerPositions.get(message.player)
      const authoritativeAt = persistedPosition?.at ?? options.spawnAt
      const authoritativeFacing = persistedPosition?.facing ?? DEFAULT_FACING
      const joined = writePositions([{
        _tag: 'player',
        presence: { player: message.player, name: message.name, world: worldId, at: authoritativeAt, facing: authoritativeFacing },
        at: authoritativeAt,
        facing: authoritativeFacing,
      }])
      if (Result.isFailure(joined)) return { accepted: false, reason: 'invalid-command', failure: joined.failure }
      client.playerId = message.player
      playerClients.set(message.player, clientId)
      ensurePlayerState(message.player)
      // ensurePlayerState created the vitals entry for this player.
      const playerVitals = Option.getOrThrow(Option.fromNullishOr(vitals.get(message.player)))
      const sleepSnapshot = sleepAuthority.addActor({
        player: message.player,
        session: String(message.player),
        position: authoritativeAt,
        gameMode: 'survival',
        inventory: [],
        health: playerVitals.health,
        spawn: authoritativeAt,
        lastActionTick: 0,
      })
      notifyStateChanged()
      sendMessage(client, snapshot())
      client.send(blockSnapshot.success)
      sendMessage(client, {
        _tag: 'PlayerMove',
        player: message.player,
        world: worldId,
        at: authoritativeAt,
        facing: authoritativeFacing,
      })
      sendMessage(client, authoritativeSnapshot())
      sendAnvil(client, anvilNamesDelta(message.player))
      sendEnchanting(client, enchantmentsDelta(message.player))
      for (const frame of brewingFrames) client.send(frame)
      client.send(effectsFrame.success)
      sendSleep(client, { _tag: 'SleepSnapshot', snapshot: sleepSnapshot })
      sendMessage(client, { _tag: 'WorldInfo', world: worldId, seed: options.seed })
      const authoritativeJoin = { ...message, at: authoritativeAt }
      broadcast(authoritativeJoin, clientId)
      broadcast({ _tag: 'PlayerVitalsDelta', world: worldId, revision, player: message.player, state: vitalsSnapshot(playerVitals) }, clientId)
      sendWither(client, witherSnapshot())
      sendEnderDragon(client, enderDragonSnapshot())
      return { accepted: true, message: authoritativeJoin }
    }

    if (message._tag === 'Ping') {
      sendMessage(client, { _tag: 'Pong', nonce: message.nonce })
      return { accepted: true, message }
    }

    if (client.playerId === null) return { accepted: false, reason: 'join-required' }

    if (isAuthoritativeCommand(message)) return handleCommand(clientId, client, message)

    if ('player' in message && message.player !== client.playerId) {
      if (message._tag === 'BlockPlace' || message._tag === 'BlockBreak') {
        return rejectMutation(client, message, 'unauthorized-player')
      }
      return { accepted: false, reason: 'identity-spoof' }
    }

    switch (message._tag) {
      case 'PlayerLeave': {
        // Leaving can skip the night, so the player stays unless that advance fits; disconnect still removes them.
        const reserved = revisionAfter(1)
        if (Result.isFailure(reserved)) return { accepted: false, reason: 'invalid-command', failure: reserved.failure }
        const events = sleepAuthority.disconnect(message.player)
        // revisionAfter(1) succeeded above, and nothing has advanced the revision since.
        Result.getOrThrow(publishSleepEvents(sleepAuthority.snapshot().revision, events))
        removePlayer(clientId, client)
        return { accepted: true, message }
      }
      case 'PlayerMove': {
        if (message.world !== undefined && message.world !== worldId) return { accepted: false, reason: 'wrong-world' }
        const player = players.get(message.player)
        if (player === undefined) return { accepted: false, reason: 'join-required' }
        const validMovement = isValidMovement(player, message.at)
        if (Result.isFailure(validMovement)) {
          sendMessage(client, {
            _tag: 'PlayerMove',
            player: player.player,
            world: worldId,
            at: player.at,
            facing: player.facing,
          })
          return { accepted: false, reason: 'invalid-movement', failure: validMovement.failure }
        }
        if (!validMovement.success) {
          sendMessage(client, {
            _tag: 'PlayerMove',
            player: player.player,
            world: worldId,
            at: player.at,
            facing: player.facing,
          })
          return { accepted: false, reason: 'invalid-movement' }
        }
        if (!tryConsumeMovementBudget(message.player, movementDistance(player.at, message.at))) {
          sendMessage(client, {
            _tag: 'PlayerMove',
            player: player.player,
            world: worldId,
            at: player.at,
            facing: player.facing,
          })
          return { accepted: false, reason: 'invalid-movement' }
        }
        const moved = writePositions([{ _tag: 'player', presence: player, at: message.at, facing: message.facing }])
        if (Result.isFailure(moved)) {
          sendMessage(client, {
            _tag: 'PlayerMove',
            player: player.player,
            world: worldId,
            at: player.at,
            facing: player.facing,
          })
          return { accepted: false, reason: 'invalid-movement', failure: moved.failure }
        }
        notifyStateChanged()
        broadcast({ ...message, world: worldId }, clientId)
        return { accepted: true, message }
      }
      case 'Chat':
        broadcast(message)
        return { accepted: true, message }
      case 'BlockPlace': {
        if (message.world !== undefined && message.world !== worldId) return rejectMutation(client, message, 'unauthorized-player', 'wrong-world')
        if ((vitals.get(message.player)?.health ?? 0) <= 0) return rejectMutation(client, message, 'unauthorized-player', 'invalid-mutation')
        const blockId = isBlockType(message.block) ? blockIdOf(message.block) : Option.none()
        if (Option.isNone(blockId)) return rejectMutation(client, message, 'unknown-block')
        const { at, block: placedBlock } = placeBlockIntent(message, blockId.value)
        if (!isInBounds(at)) return rejectMutation(client, message, 'out-of-bounds')
        const player = players.get(message.player)
        if (player === undefined || !isBlockWithinReach(player, at)) return rejectMutation(client, message, 'unauthorized-player', 'invalid-mutation')
        if (placedBlock === 'air' || !options.allowedBlocks.has(placedBlock)) return rejectMutation(client, message, 'unknown-block')
        const existingBlock = blockAt(at)
        if (Result.isFailure(existingBlock)) {
          return rejectMutation(client, message, 'occupied', 'invalid-mutation', existingBlock.failure)
        }
        if (existingBlock.success !== null) return rejectMutation(client, message, 'occupied')
        const inventory = inventories.get(message.player)
        const sourceSlot = inventory?.selectedSlot ?? -1
        const sourceStack = sourceSlot >= 0 ? inventory?.slots[sourceSlot] : undefined
        if (inventory === undefined || sourceStack == null || sourceStack.item !== placedBlock) {
          return rejectMutation(client, message, 'unknown-block')
        }
        const reserved = revisionAfter(1)
        if (Result.isFailure(reserved)) return rejectMutation(client, message, 'stale-revision', 'invalid-mutation', reserved.failure)
        const state = decodeBlockState(blockId.value, message.state)
        if (Result.isFailure(state)) return rejectBlockWrite(client, message, { _tag: 'SavedBlockStateFailure', at, failure: state.failure })
        return receiveFromResult(Result.map(
          Result.all(placedBlock === 'brewing_stand' ? [encodeBrewing({ _tag: 'BrewingStandDelta', world: worldId, revision: reserved.success, at: { ...at }, state: emptyStandWire.success })] : []),
          (brewingFrames): ReceiveResult => {
            const committed = commitBlockEdits([{ at, block: placedBlock, state: state.success }])
            if (Result.isFailure(committed)) return rejectBlockWrite(client, message, committed.failure)
            Result.getOrThrow(advanceRevision())
            inventory.slots[sourceSlot] = sourceStack.count === 1
              ? null
              : { ...sourceStack, count: sourceStack.count - 1 }
            disturbFallingBlocks([at])
            if (placedBlock === 'furnace') {
              const furnaceId = furnaceIdAt(at)
              furnaces.set(furnaceId, {
                furnaceId,
                input: null,
                fuel: null,
                output: null,
                burnTicksRemaining: 0,
                burnTicksTotal: 0,
                station: 'furnace',
                cookTicks: 0,
              })
            } else if (placedBlock === 'brewing_stand') {
              brewingStands.set(positionKey(at), { at: { ...at }, state: emptyStand.success })
            }
            notifyStateChanged()
            broadcastBlockCommit(committed.success, revision)
            broadcast({
              _tag: 'PlayerInventoryDelta',
              world: worldId,
              revision,
              player: message.player,
              state: inventorySnapshot(inventory),
            })
            for (const frame of brewingFrames) broadcastFrame(frame)
            if (containerKindForBlock(placedBlock) !== undefined || placedBlock === 'furnace' || placedBlock === 'brewing_stand') broadcast(authoritativeSnapshot())
            return { accepted: true, message }
          },
        ))
      }
      case 'BlockBreak': {
        if (message.world !== undefined && message.world !== worldId) return rejectMutation(client, message, 'unauthorized-player', 'wrong-world')
        if ((vitals.get(message.player)?.health ?? 0) <= 0) return rejectMutation(client, message, 'unauthorized-player', 'invalid-mutation')
        const at = breakBlockIntent(message)
        if (!isInBounds(at)) return rejectMutation(client, message, 'out-of-bounds')
        const player = players.get(message.player)
        if (player === undefined || !isBlockWithinReach(player, at)) return rejectMutation(client, message, 'unauthorized-player', 'invalid-mutation')
        const brokenBlockResult = blockAt(at)
        if (Result.isFailure(brokenBlockResult)) {
          return rejectMutation(client, message, 'missing-block', 'invalid-mutation', brokenBlockResult.failure)
        }
        const brokenBlock = brokenBlockResult.success
        if (brokenBlock === null) return rejectMutation(client, message, 'missing-block')
        let lootBlockId: BlockId | undefined
        if (isBlockType(brokenBlock)) {
          const blockId = blockIdOf(brokenBlock)
          if (Option.isNone(blockId)) {
            return rejectMutation(client, message, 'missing-block', 'invalid-mutation', {
              _tag: 'BlockRegistryLookupFailure',
              operation: 'block-break',
              block: brokenBlock,
            })
          }
          lootBlockId = blockId.value
        }
        // A bed break can skip the night, so the break reserves that second advance before it changes state.
        const reserved = revisionAfter(2)
        if (Result.isFailure(reserved)) return rejectMutation(client, message, 'stale-revision', 'invalid-mutation', reserved.failure)
        const breakRevision = revision + 1
        const inventory = inventories.get(message.player)
        const heldItem = inventory?.slots[inventory.selectedSlot]?.item
        // lootBlockId comes from blockIdOf on a registered block type.
        const blockLootStacks = lootBlockId === undefined
          ? []
          : Result.getOrThrow(blockLoot(
              lootBlockId,
              miningLootContextForItem(typeof heldItem === 'string' && isItemType(heldItem) ? heldItem : null),
              Array.from({ length: 4 }, (_, index) => deterministicRoll(
                `block:${positionKey(at)}:${String(breakRevision)}:${String(index)}`,
              )),
            ))
        const containerId = containerIdAt(at)
        if (containerKindForBlock(brokenBlock) !== undefined) {
          const container = storedContainerAt(at)
          if (container !== undefined) {
            for (const [slot, stack] of container.slots.entries()) {
              if (stack === null) continue
              if (hasNondefaultContainerComponents(stack)) return rejectMutation(
                client, message, 'unauthorized-player', 'invalid-mutation',
                { _tag: 'UnsupportedContainerItemComponents', containerId, slot },
              )
            }
          }
        }
        const blockDrops = blockLootStacks.map((stack, index): AuthoritativeEntityState => ({
          _tag: 'item-drop',
          entityId: makeEntityId(`block:${positionKey(at)}:drop:${String(breakRevision)}:${String(index)}`),
          at: { x: at.x + 0.5, y: at.y + 0.5, z: at.z + 0.5 },
          stack,
        }))
        const drops = blockDrops
        const outside = firstOutsideAddressableCells(drops.flatMap((entity) => positionsOfWrite({ _tag: 'entity', entity })))
        if (outside !== undefined) return rejectMutation(client, message, 'out-of-bounds', 'invalid-mutation', outside)
        return receiveFromResult(Result.map(
          Result.all(brokenBlock === 'brewing_stand' ? [encodeBrewing({ _tag: 'BrewingStandDelta', world: worldId, revision: breakRevision, at: { ...at }, state: emptyStandWire.success })] : []),
          (brewingFrames): ReceiveResult => {
            const committed = commitBlockEdits([{ at, block: null }])
            if (Result.isFailure(committed)) return rejectBlockWrite(client, message, committed.failure)
            Result.getOrThrow(writePositions(drops.map((drop) => ({ _tag: 'entity', entity: drop }))))
            // revisionAfter(2) succeeded above, and writing the drops does not advance the revision.
            Result.getOrThrow(advanceRevision())
            poweredRails.delete(positionKey(at))
            levers.delete(positionKey(at))
            disturbFallingBlocks([at])
            notifyStateChanged()
            broadcastFrame(committed.success.frame)
            for (const drop of [...drops, ...committed.success.drops]) broadcast({ _tag: 'EntitySpawnDelta', world: worldId, revision, entity: drop })
            for (const frame of brewingFrames) broadcastFrame(frame)
            if (containerKindForBlock(brokenBlock) !== undefined || brokenBlock === 'furnace' || brokenBlock === 'brewing_stand') broadcast(authoritativeSnapshot())
            const sleepEvents = sleepAuthority.reconcile()
            // revisionAfter(2) reserved the advance a skipped night takes.
            Result.getOrThrow(publishSleepEvents(sleepAuthority.snapshot().revision, sleepEvents))
            return { accepted: true, message }
          },
        ))
      }
      case 'Pong':
        return { accepted: true, message }
      case 'AuthoritativeResyncRequest': {
        if (message.world !== worldId) return { accepted: false, reason: 'wrong-world' }
        const blockSnapshot = replicatedSnapshotFrame()
        if (Result.isFailure(blockSnapshot)) return { accepted: false, reason: 'invalid-command', failure: blockSnapshot.failure }
        sendMessage(client, authoritativeSnapshot())
        client.send(blockSnapshot.success)
        return { accepted: true, message }
      }
      // Everything below is a tag a legitimate client never sends here: broadcast-only
      // deltas/snapshots/results, or — for anvil/crafting/enchanting/brewing/damage/wither/
      // dragon — a command whose own wire format is decoded earlier in this function, so
      // reaching this generic decode with one of those tags means the frame didn't match it.
      case 'WorldInfo':
      case 'WorldSnapshot':
      case 'RealmTransferSnapshot':
      case 'BlockMutationRejected':
      case 'AuthoritativeSnapshot':
      case 'PlayerInventoryDelta':
      case 'PlayerVitalsDelta':
      case 'PlayerFishingDelta':
      case 'WorldTimeWeatherDelta':
      case 'LightningStrikeDelta':
      case 'ContainerDelta':
      case 'FurnaceDelta':
      case 'VillagerTradeDelta':
      case 'EntitySpawnDelta':
      case 'EntityUpdateDelta':
      case 'EntityDespawnDelta':
      case 'EyeOfEnderThrown':
      case 'AuthoritativeCommandAccepted':
      case 'AuthoritativeCommandRejected':
      case 'AnvilCommand':
      case 'AnvilCommandAccepted':
      case 'AnvilCommandRejected':
      case 'PlayerAnvilNamesDelta':
      case 'CraftingCommand':
      case 'CraftingCommandAccepted':
      case 'CraftingCommandRejected':
      case 'PlayerDamageCommand':
      case 'PlayerDamageCommandAccepted':
      case 'PlayerDamageCommandRejected':
      case 'BrewingCommandAccepted':
      case 'BrewingCommandRejected':
      case 'DrinkPotionCommandAccepted':
      case 'DrinkPotionCommandRejected':
      case 'BrewingStandDelta':
      case 'PlayerStatusEffectsDelta':
      case 'EnchantingCommand':
      case 'EnchantingCommandAccepted':
      case 'EnchantingCommandRejected':
      case 'PlayerEnchantmentsDelta':
      case 'DamageEnderDragonCommand':
      case 'DamageEnderDragonCommandAccepted':
      case 'DamageEnderDragonCommandRejected':
      case 'EnderDragonSnapshotDelta':
      case 'SummonWitherCommand':
      case 'DamageWitherCommand':
      case 'WitherCommandAccepted':
      case 'WitherCommandRejected':
      case 'WitherSnapshotDelta':
      case 'ReplicatedWorldDelta':
      case 'ReplicatedWorldSnapshot':
      case 'ReplicatedWorldSnapshotStart':
      case 'ReplicatedWorldSnapshotChunk':
      case 'ReplicatedWorldSnapshotEnd':
        return { accepted: false, reason: 'identity-spoof' }
    }
  }

  // A socket close cannot be refused, so the player always leaves and a failed night skip is reported afterwards.
  const disconnect = (clientId: ClientId): Result.Result<void, MultiplayerServerCoreFailure> => {
    const client = clients.get(clientId)
    if (client === undefined) return Result.succeed(undefined)
    const playerId = client.playerId
    removePlayer(clientId, client)
    clients.delete(clientId)
    if (playerId === null) return Result.succeed(undefined)
    const events = sleepAuthority.disconnect(playerId)
    return publishSleepEvents(sleepAuthority.snapshot().revision, events)
  }

  const holdsPlayer = (player: PlayerId): boolean =>
    vitals.has(player) || inventories.has(player) || playerPositions.has(player)

  const detachPlayer = (clientId: ClientId): Result.Result<RealmTransferPlayer | undefined, MultiplayerServerCoreFailure> => {
    const client = clients.get(clientId)
    if (client === undefined || client.playerId === null) return Result.succeed(undefined)
    const playerId = client.playerId
    const player = players.get(playerId)
    const inventory = inventories.get(playerId)
    const playerVitals = vitals.get(playerId)
    if (player === undefined || inventory === undefined || playerVitals === undefined) return Result.succeed(undefined)
    // Leaving can skip the night, so the player stays in this realm unless that advance fits.
    const reserved = revisionAfter(1)
    if (Result.isFailure(reserved)) return Result.fail(reserved.failure)
    const transfer: RealmTransferPlayer = {
      player: player.player,
      name: player.name,
      sequence: playerSequences.get(playerId) ?? 0,
      facing: { ...player.facing },
      inventory: inventorySnapshot(inventory),
      vitals: vitalsSnapshot(playerVitals),
      statusEffects: copyStatusEffectState(statusEffects.get(playerId) ?? emptyStatusEffectState()),
      anvilNames: transferAnvilNames(playerId),
      enchantments: transferEnchantments(playerId),
    }
    removePlayer(clientId, client)
    const sleepEvents = sleepAuthority.disconnect(playerId)
    // revisionAfter(1) succeeded above, and nothing has advanced the revision since.
    Result.getOrThrow(publishSleepEvents(sleepAuthority.snapshot().revision, sleepEvents))
    inventories.delete(playerId)
    vitals.delete(playerId)
    statusEffects.delete(playerId)
    anvilNames.delete(playerId)
    enchantments.delete(playerId)
    hungerPlayers.delete(playerId)
    hungerStates.delete(playerId)
    playerPositions.delete(playerId)
    playerSequences.delete(playerId)
    notifyStateChanged()
    return Result.succeed(transfer)
  }

  const acceptRealmTransfer = (clientId: ClientId, transfer: RealmTransferPlayer, arrival: RealmTransferArrival, preparedBlockSnapshot: WireText): Result.Result<boolean, MultiplayerServerCoreFailure> => {
    const client = clients.get(clientId)
    if (client === undefined || client.playerId !== null || playerClients.has(transfer.player)) return Result.succeed(false)
    const validatedEffects = validateServerStatusEffects(transfer.statusEffects)
    if (Result.isFailure(validatedEffects)) return Result.fail({ _tag: 'RealmTransferStateFailure', fieldPath: validatedEffects.failure.fieldPath, reason: validatedEffects.failure.reason })
    const effectsFrame = encodeBrewing({ _tag: 'PlayerStatusEffectsDelta', world: worldId, revision, player: transfer.player, state: validatedEffects.success.wire })
    if (Result.isFailure(effectsFrame)) return Result.fail(effectsFrame.failure)
    const player: MutablePlayer = {
      player: transfer.player,
      name: transfer.name,
      world: worldId,
      at: arrival.at,
      facing: arrival.facing,
    }
    const placed = writePositions([{ _tag: 'player', presence: player, at: arrival.at, facing: arrival.facing }])
    if (Result.isFailure(placed)) return Result.fail(placed.failure)
    client.playerId = transfer.player
    playerClients.set(transfer.player, clientId)
    inventories.set(transfer.player, cloneInventory(transfer.inventory))
    vitals.set(transfer.player, { ...transfer.vitals })
    playerSequences.set(transfer.player, transfer.sequence + 1)
    statusEffects.set(transfer.player, validatedEffects.success.state)
    anvilNames.set(transfer.player, new Map(transfer.anvilNames.map(({ slot, name }) => [slot, name])))
    enchantments.set(transfer.player, {
      seed: transfer.enchantments.seed,
      items: new Map(transfer.enchantments.items.map(({ slot, item }) => [slot, item])),
    })
    ensurePlayerState(transfer.player)
    sleepAuthority.addActor({
      player: transfer.player,
      session: String(transfer.player),
      position: { ...arrival.at },
      gameMode: 'survival',
      inventory: [],
      health: transfer.vitals.health,
      spawn: { ...arrival.at },
      lastActionTick: 0,
    })
    notifyStateChanged()
    sendMessage(client, {
      _tag: 'RealmTransferSnapshot',
      commandId: arrival.commandId,
      player: transfer.player,
      fromWorld: arrival.fromWorld,
      destinationWorld: worldId,
      at: { ...arrival.at },
      facing: { ...arrival.facing },
      worldSnapshot: snapshot(),
      authoritativeSnapshot: authoritativeSnapshot(),
    })
    client.send(preparedBlockSnapshot)
    sendAnvil(client, anvilNamesDelta(transfer.player))
    sendEnchanting(client, enchantmentsDelta(transfer.player))
    client.send(effectsFrame.success)
    sendSleep(client, { _tag: 'SleepSnapshot', snapshot: sleepAuthority.snapshot() })
    sendWither(client, witherSnapshot())
    sendEnderDragon(client, enderDragonSnapshot())
    return Result.succeed(true)
  }

  /**
   * Steps ecosystem mobs for `elapsedTicks` game ticks as mx-gameplay's entities stage does: each game tick first steps
   * every mob's AI with stepEcosystemMob, which judges attacks from where the mob stands and sets its movement goal
   * toward its target, then moves the whole roster once with planMobMovementRoster. The roster shares one search budget
   * and one rotating start per call, so the plan is one call over every mob. A planner fault fails the step rather than
   * leaving one mob behind silently.
   */
  const planMobs = (
    mobs: ReadonlyArray<MovingMob>,
    elapsedTicks: number,
  ): Result.Result<ReadonlyArray<MovingMob>, MultiplayerServerCoreFailure> => {
    if (mobs.length === 0 || elapsedTicks === 0) return Result.succeed(mobs)
    // mx-gameplay's entities stage opens its movement window one chunk width around each mob. The window holds the
    // loaded chunk values, and nothing writes a block until the plan is done, so every game tick reads the same cells.
    const coords = new Map<string, ChunkCoord>()
    for (const { feet } of mobs) {
      for (const coord of chunkCoordsAround(feet, CHUNK_SIZE_XZ)) coords.set(chunkKeyOf(coord.cx, coord.cz), coord)
    }
    const window = world.openWindow([...coords.values()])
    if (Result.isFailure(window)) return Result.fail(window.failure)
    const movementWorld = mobMovementWorldFromChunkWindow(window.success)
    let current = mobs
    for (let gameTick = 0; gameTick < elapsedTicks; gameTick += 1) {
      // stepEcosystemMob advances exactly one game tick per call and leaves the mob's feet in place.
      const stepped = current.map((mob) => {
        const step = stepEcosystemMob(mob.kind, mob.ecosystem, mob.feet, mob.target?.at, GAME_TICK_SECS)
        return {
          ...mob,
          ecosystem: step.state,
          attackDamages: step.attack === undefined ? mob.attackDamages : [...mob.attackDamages, step.attack.damage],
        }
      })
      // The roster lives for one plan, so it mints no serials. Health is the wire value, finite and positive.
      const roster: MobRoster = {
        nextSerial: EntitySerial(0),
        entities: stepped.map((mob) => ({
          id: mob.entity.entityId,
          kind: EntityKind(mob.kind),
          feetPosition: mob.feet,
          healthPoints: EntityHealthPoints(mob.entity.health),
          behaviour: mob.ecosystem,
          dimension,
        })),
      }
      // simulationTick already counts this tick's game ticks, so this game tick is the matching earlier one.
      const plannedTick = SimulationTick(simulationTick - elapsedTicks + gameTick + 1)
      // The roster's target only stands in for a mob without a movement goal, and stepEcosystemMob has just set each
      // mob's goal from its own nearest player, or from wandering when there is none, so no roster target is needed.
      const planned = Result.getOrThrow(planMobMovementRoster(roster, undefined, movementWorld, plannedTick, dimension, {
        target: undefined, looking: new Set(), visible: new Set(),
      }))
      const [fault] = planned.faults
      if (fault !== undefined) return Result.fail({ _tag: 'MobMovementFailure', fault })
      const plannedById = new Map(planned.roster.entities.map((entity) => [String(entity.id), entity]))
      current = stepped.map((mob) => {
        // planMobMovementRoster maps every roster entity to its planned entity under the same id, writing an ecosystem
        // mob's behaviour back as its ecosystem state with the planned movement.
        const entity = Option.getOrThrow(Option.fromNullishOr(plannedById.get(mob.entity.entityId)))
        const behaviour = entity.behaviour
        const ecosystem = Option.getOrThrow(Option.fromNullishOr(behaviour?._tag === 'EcosystemMob' ? behaviour : undefined))
        return { ...mob, feet: entity.feetPosition, ecosystem }
      })
    }
    return Result.succeed(current)
  }

  const tick = (elapsedMs: number): Result.Result<TickReport, MultiplayerServerCoreFailure> => {
    if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
      return Result.fail({ _tag: 'InvalidServerTickDuration', elapsedMs })
    }
    // A step computed in this tick that leaves addressable cells is refused for that entity alone, so one entity
    // cannot stop the world; each refusal is reported to the caller.
    const refusals: PositionWriteRefused[] = []
    const refuse = (outside: PositionOutsideAddressableCells, kind: string, action: PositionWriteRefused['action']): void => {
      refusals.push({ _tag: 'PositionWriteRefused', subject: outside.subject, id: outside.id, kind, at: outside.at, action })
    }
    let stateChanged = false
    let worldSnapshotRequired = false
    const postPersistenceSends: Array<() => void> = []
    const orderedDeltaSends: Array<() => void> = []
    const queueDelta = (...deltas: ReadonlyArray<ServerDelta>): void => {
      for (const delta of deltas) orderedDeltaSends.push(() => publishDelta(delta))
    }
    const changedFurnaces: MutableFurnaceState[] = []
    // The time delta carries the revision after the furnace step, so the time step leaves it pending until then, or
    // until a later failure publishes the completed time step.
    let timeDeltaPending = false
    const pushTimeDelta = (): void => {
      if (!timeDeltaPending) return
      timeDeltaPending = false
      queueDelta({ _tag: 'WorldTimeWeatherDelta', world: worldId, revision, state: { ...timeWeather } })
    }
    const publish = (): void => {
      pushTimeDelta()
      if (stateChanged) notifyStateChanged()
      for (const send of postPersistenceSends) send()
      for (const send of orderedDeltaSends) send()
      if (worldSnapshotRequired) broadcast(snapshot())
    }
    // A failing step is left wholly unapplied: it checks its revision advance and its fallible reads before it changes
    // any state, or undoes its changes through beginStepUndo. The steps before it are complete, so they are
    // published before the failure returns.
    const failStep = (failure: MultiplayerServerCoreFailure): Result.Result<TickReport, MultiplayerServerCoreFailure> => {
      publish()
      return Result.fail(failure)
    }
    /**
     * Records what the entity and Wither steps can change, for steps whose later reads see earlier changes and so
     * cannot read everything first. `undo` puts every recorded map back as the step found it.
     */
    const beginStepUndo = (): Readonly<{
      destroyBlock: (at: BlockPos) => void
      commit: () => Result.Result<void, MultiplayerServerCoreFailure>
      undo: () => void
    }> => {
      const savedEntities = new Map(entities)
      const savedRecoveries = new Map(eyeOfEnderRecoveries)
      const savedVitals = new Map([...vitals].map(([player, state]) => [player, { ...state }]))
      const savedStatusEffects = new Map(statusEffects)
      const savedFallingPending = new Map(fallingPending)
      const savedMobMovements = new Map(mobMovements)
      const undo = (): void => {
        plannedBlocks.clear()
        entities.clear()
        for (const [id, entity] of savedEntities) entities.set(id, entity)
        eyeOfEnderRecoveries.clear()
        for (const [key, recovery] of savedRecoveries) eyeOfEnderRecoveries.set(key, recovery)
        for (const [player, state] of savedVitals) {
          const current = vitals.get(player)
          if (current !== undefined) Object.assign(current, state)
        }
        statusEffects.clear()
        for (const [player, state] of savedStatusEffects) statusEffects.set(player, state)
        fallingPending.clear()
        for (const [key, at] of savedFallingPending) fallingPending.set(key, at)
        mobMovements.clear()
        for (const [id, movement] of savedMobMovements) mobMovements.set(id, movement)
      }
      return {
        destroyBlock: (at) => {
          plannedBlocks.set(positionKey(at), { at, block: null })
          disturbFallingBlocks([at])
        },
        commit: () => {
          if (plannedBlocks.size === 0) return Result.succeed(undefined)
          const committed = commitBlockEdits([...plannedBlocks.values()])
          if (Result.isFailure(committed)) return Result.fail(committed.failure)
          plannedBlocks.clear()
          const delta = committed.success
          const dropRevision = revision + 1
          postPersistenceSends.push(() => broadcastBlockCommit(delta, dropRevision))
          return Result.succeed(undefined)
        },
        undo,
      }
    }
    const elapsedSecs = elapsedMs / 1_000
    const validElapsedMs = elapsedMs
    const elapsedTicks = Math.floor((timeTickRemainderMs + validElapsedMs) / MINECRAFT_TICK_MS)
    const nextSimulationTick = simulationTick + elapsedTicks
    if (!Number.isSafeInteger(nextSimulationTick)) return Result.fail({ _tag: 'SimulationTickExhausted', simulationTick, elapsedTicks })
    timeTickRemainderMs = timeTickRemainderMs + validElapsedMs - elapsedTicks * MINECRAFT_TICK_MS
    simulationTick = nextSimulationTick
    const timeChanged = elapsedTicks > 0
    if (elapsedSecs > 0) {
      const fishingDeltas: Array<Omit<Extract<AuthoritativeDelta, { readonly _tag: 'PlayerFishingDelta' }>, 'revision'>> = []
      const fishingCommits: Array<() => void> = []
      for (const [player, active] of fishingSessions) {
        const actor = players.get(player)
        const inventory = inventories.get(player)
        if (actor === undefined || inventory?.slots[active.slot]?.item !== 'fishing_rod') {
          fishingCommits.push(() => fishingSessions.delete(player))
          if (actor !== undefined) fishingDeltas.push({ _tag: 'PlayerFishingDelta', world: actor.world, player, state: { phase: 'idle', result: 'cancelled' } })
          continue
        }
        const water = blockAt(active.water)
        if (Result.isFailure(water)) return failStep(water.failure)
        const advanced = advanceFishing(active.session, elapsedSecs, { hasWater: water.success === 'water' })
        if (advanced._tag === 'Cancelled') {
          fishingCommits.push(() => fishingSessions.delete(player))
          fishingDeltas.push({ _tag: 'PlayerFishingDelta', world: actor.world, player, state: { phase: 'idle', result: 'lost-water' } })
          continue
        }
        const session = advanced.session
        fishingCommits.push(() => { active.session = session })
        if (advanced._tag === 'Bite') {
          fishingDeltas.push({ _tag: 'PlayerFishingDelta', world: actor.world, player, state: { phase: 'bite', result: 'bite' } })
        } else if (advanced._tag === 'Escaped') {
          fishingDeltas.push({ _tag: 'PlayerFishingDelta', world: actor.world, player, state: { phase: 'escaped', result: 'escaped' } })
        }
      }
      if (fishingDeltas.length > 0) {
        const advancedRevision = advanceRevision()
        if (Result.isFailure(advancedRevision)) return failStep(advancedRevision.failure)
        stateChanged = true
        queueDelta(...fishingDeltas.map((delta) => ({ ...delta, revision })))
      }
      for (const commit of fishingCommits) commit()
    }
    if (timeChanged) {
      const elapsedGameSecs = (elapsedTicks * MINECRAFT_TICK_MS) / 1_000
      const weatherState = { weather: timeWeather.weather, remainingSecs: weatherClock.remainingSecs }
      // The weather state is load-validated or an advanceWeather result, and the elapsed time is whole game ticks.
      const expires = Result.getOrThrow(weatherExpires(weatherState, elapsedGameSecs))
      let rolls = LOWEST_WEATHER_ROLLS
      let nextWeatherSeed = weatherClock.seed
      if (expires) {
        // The weather seed is a load-validated safe integer, DEFAULT_ROLL_SEED, or a nextRoll result.
        const transitionDraw = Result.getOrThrow(nextRoll(weatherClock.seed))
        const durationDraw = Result.getOrThrow(nextRoll(transitionDraw.seed))
        rolls = { transition: transitionDraw.roll, duration: durationDraw.roll }
        nextWeatherSeed = durationDraw.seed
      }
      // Same inputs as weatherExpires, plus rolls from nextRoll or LOWEST_WEATHER_ROLLS.
      const nextWeather = Result.getOrThrow(advanceWeather(weatherState, elapsedGameSecs, rolls))
      const nextTimeWeather = {
        timeOfDay: (timeWeather.timeOfDay + elapsedTicks) % MINECRAFT_DAY_TICKS,
        weather: nextWeather.weather,
      }
      const nextThunderStrikeSequence = Math.floor(nextTimeWeather.timeOfDay / THUNDER_STRIKE_INTERVAL_TICKS)
      const strikes = nextTimeWeather.weather === 'thunder' && nextThunderStrikeSequence !== thunderStrikeSequence
      const target = [...players.values()][0]
      const strikeAt = target === undefined
        ? { x: 0, y: bounds.maxY, z: 0 }
        : { x: target.at.x, y: target.at.y, z: target.at.z }
      // A player position is stored in an addressable cell, and construction checked that the bounds are finite, so
      // every axis of the strike is finite.
      const strikePosition = strikes ? Result.getOrThrow(positionFromNumbers(strikeAt.x, strikeAt.y, strikeAt.z)) : undefined
      if (strikes) {
        const advancedRevision = advanceRevision()
        if (Result.isFailure(advancedRevision)) return failStep(advancedRevision.failure)
      }
      timeWeather = nextTimeWeather
      weatherClock = {
        remainingSecs: nextWeather.remainingSecs,
        seed: nextWeatherSeed,
      }
      thunderStrikeSequence = nextThunderStrikeSequence
      // Time is replicated state but does not invalidate gameplay commands, so it advances no revision.
      stateChanged = true
      timeDeltaPending = true
      if (strikePosition !== undefined) {
        queueDelta({
          _tag: 'LightningStrikeDelta',
          world: worldId,
          revision,
          at: strikeAt,
        })
        for (const entity of entities.values()) {
          if (
            entity._tag !== 'living'
            || entity.entityType !== CREEPER_KIND
            || entity.mobState?.charged === true
          ) continue
          // A stored entity position passed writePositions or load validation, so it lies in an addressable cell and
          // each axis is finite.
          const entityPosition = Result.getOrThrow(positionFromNumbers(entity.at.x, entity.at.y, entity.at.z))
          if (!isWithinLightningStrikeRadius(entityPosition, strikePosition)) continue
          // The update keeps the stored entity position, which writePositions or load validation admitted.
          Result.getOrThrow(writePositions([{
            _tag: 'entity',
            entity: { ...entity, mobState: { ...mobWireState(entity.mobState), charged: true } },
          }]))
        }
      }
    }
    if (elapsedSecs > 0) {
      const furnaceSteps: Array<Readonly<{ furnace: MutableFurnaceState; before: SimFurnaceState; state: SimFurnaceState }>> = []
      for (const furnace of furnaces.values()) {
        const current = furnaceSimulationState(furnace)
        if (Result.isFailure(current)) {
          return failStep({ _tag: 'FurnaceAdvanceFailure', failure: current.failure })
        }
        const advanced = advanceFurnace(current.success, elapsedSecs)
        if (Result.isFailure(advanced)) {
          return failStep({ _tag: 'FurnaceAdvanceFailure', failure: advanced.failure })
        }
        if (!furnaceSimulationStateChanged(current.success, advanced.success.state)) continue
        furnaceSteps.push({ furnace, before: current.success, state: advanced.success.state })
      }
      if (furnaceSteps.length > 0) {
        const advancedRevision = advanceRevision(furnaceSteps.some(({ before, state }) => furnaceStacksChanged(before, state)) ? 'state' : 'progress')
        if (Result.isFailure(advancedRevision)) return failStep(advancedRevision.failure)
      }
      for (const { furnace, state } of furnaceSteps) {
        applyFurnaceSimulationState(furnace, state)
        changedFurnaces.push(furnace)
      }
      pushTimeDelta()
      if (changedFurnaces.length > 0) {
        stateChanged = true
        for (const furnace of changedFurnaces) {
          const delta: NetworkMessage = { _tag: 'FurnaceDelta', world: worldId, revision, state: furnaceSnapshot(furnace) }
          postPersistenceSends.push(() => broadcast(delta))
        }
      }
    }

    if (elapsedSecs > 0) {
      const changedBrewingStands: Array<Readonly<{ at: BlockPos; state: BrewingState; wire: BrewingStandWire }>> = []
      const changedEffects = new Map<PlayerId, StatusEffectState>()
      const changedVitals = new Set<PlayerId>()
      const brewingCommits: Array<() => void> = []
      let timersOnly = true
      for (const [key, stand] of brewingStands) {
        const advanced = advanceBrewing(stand.state, elapsedSecs)
        if (Result.isFailure(advanced)) return failStep({ _tag: 'BrewingStateFailure', failure: advanced.failure })
        const next = advanced.success.state
        if (JSON.stringify(next) === JSON.stringify(stand.state)) continue
        const wire = brewingStateToWire(next)
        if (Result.isFailure(wire)) return failStep({ _tag: 'BrewingStateFailure', failure: wire.failure })
        if (!sameBrewingContents(stand.state, next)) timersOnly = false
        brewingCommits.push(() => brewingStands.set(key, { at: stand.at, state: next }))
        changedBrewingStands.push({ at: stand.at, state: next, wire: wire.success })
      }

      for (const [player, effects] of statusEffects) {
        const playerVitals = vitals.get(player)
        let health = playerVitals?.health ?? 0
        let current = effects
        const boundaries = [...new Set(effects.effects.flatMap((effect) => [effect.remainingSecs, ...(effect.hiddenEffects ?? []).map((hidden) => hidden.remainingSecs)])
          .filter((remaining) => remaining > 0 && remaining < elapsedSecs)), elapsedSecs].sort((left, right) => left - right)
        let previous = 0
        for (const boundary of boundaries) {
          const validated = Result.getOrThrow(Schema.decodeUnknownResult(ValidatedStatusEffectStateSchema)(current))
          const elapsed = DeltaTimeSecs(boundary - previous)
          const advanced = Result.getOrThrow(tickStatusEffects(current, elapsed))
          previous = boundary
          if (health > 0) {
            const poison = current.effects.find((effect) => effect.type === 'poison')
            const protectionExpires = current.effects.some((effect) =>
              (effect.type === 'absorption' || effect.type === 'resistance') && effect.remainingSecs <= elapsed)
            const poisonClock = poison === undefined || !protectionExpires || advanced.poisonPulses === 0
              ? undefined
              : Result.getOrThrow(tickStatusEffects({ effects: [{
                  type: 'poison', remainingSecs: Number.MAX_VALUE, pulseClockSecs: poison.pulseClockSecs, amplifier: poison.amplifier,
                }] }, elapsed)).state.effects[0]?.pulseClockSecs
            const endPulse = poisonClock === 0 ? 1 : 0
            const multiplier = statusEffectModifiers(validated).damageTakenMultiplier
            const damage = multiplier === 0 ? 0 : (advanced.poisonPulses - endPulse) * POISON_DAMAGE_POINTS * multiplier
            const absorbed = absorbStatusEffectDamage(validated, damage)
            current = advanced.state.effects.some((effect) => effect.type === 'absorption') && absorbed.state.absorptionHealthPoints !== undefined
              ? { ...advanced.state, absorptionHealthPoints: absorbed.state.absorptionHealthPoints }
              : advanced.state
            const afterBoundary = Result.getOrThrow(Schema.decodeUnknownResult(ValidatedStatusEffectStateSchema)(current))
            const endDamage = endPulse * POISON_DAMAGE_POINTS * statusEffectModifiers(afterBoundary).damageTakenMultiplier
            const finalAbsorbed = absorbStatusEffectDamage(afterBoundary, endDamage)
            health = Math.min(PLAYER_MAXIMUM_HEALTH_POINTS, health + advanced.regenerationPulses * REGENERATION_HEAL_POINTS)
            const poisonDamage = Math.min(Math.max(0, health - POISON_MINIMUM_HEALTH_POINTS), absorbed.damage + finalAbsorbed.damage)
            health -= poisonDamage
            current = finalAbsorbed.state
          } else {
            current = advanced.state
          }
        }
        if (JSON.stringify(current) !== JSON.stringify(effects)) {
          if (!sameActiveEffects(effects, current)) timersOnly = false
          brewingCommits.push(() => statusEffects.set(player, current))
          changedEffects.set(player, current)
        }
        if (playerVitals !== undefined && playerVitals.health > 0 && health !== playerVitals.health) {
          brewingCommits.push(() => { playerVitals.health = health })
          changedVitals.add(player)
        }
      }

      const visibleEffectChanges = Result.all([...changedEffects].map(([player, effects]) => Result.map(statusEffectsToWire(effects), (state) => ({ player, state }))))
      if (Result.isFailure(visibleEffectChanges)) return failStep(visibleEffectChanges.failure)
      if (changedBrewingStands.length > 0 || changedEffects.size > 0 || changedVitals.size > 0) {
        const plannedRevision = revisionAfter(1)
        if (Result.isFailure(plannedRevision)) return failStep(plannedRevision.failure)
        const frames = Result.all([
          ...changedBrewingStands.map((stand) => encodeBrewing({ _tag: 'BrewingStandDelta', world: worldId, revision: plannedRevision.success, at: stand.at, state: stand.wire })),
          ...visibleEffectChanges.success.map(({ player, state }) => encodeBrewing({ _tag: 'PlayerStatusEffectsDelta', world: worldId, revision: plannedRevision.success, player, state })),
        ])
        if (Result.isFailure(frames)) return failStep(frames.failure)
        const advancedRevision = advanceRevision(timersOnly ? 'progress' : 'state')
        if (Result.isFailure(advancedRevision)) return failStep(advancedRevision.failure)
        for (const commit of brewingCommits) commit()
        stateChanged = true
        for (const frame of frames.success) orderedDeltaSends.push(() => broadcastFrame(frame))
        for (const player of changedVitals) {
          const presence = players.get(player)
          if (presence !== undefined) queueDelta({
            _tag: 'PlayerVitalsDelta',
            world: presence.world,
            revision,
            player,
            state: playerVitalsSnapshot(player),
          })
        }
      }
    }

    if (elapsedSecs > 0) {
      const nextSimulationElapsedSecs = simulationElapsedSecs + elapsedSecs
      const damagedPlayers = new Set<PlayerId>()
      const deadPlayers = new Set<PlayerId>()
      const inactivePlayers: PlayerId[] = []
      const contactSteps: Array<Readonly<{ player: PlayerId; playerVitals: MutableVitalsState; step: EnvironmentalContactDamageStep }>> = []

      for (const [player, presence] of players) {
        const playerVitals = vitals.get(player)
        if (playerVitals === undefined || playerVitals.health <= 0) {
          inactivePlayers.push(player)
          continue
        }
        const contactsResult = environmentalContactsAt(presence.at)
        if (Result.isFailure(contactsResult)) return failStep(contactsResult.failure)
        // The state is the initial value or a previous result, the contacts come from kernel contactDamage for
        // lava and cactus, and the simulation time is a sum of validated positive elapsed times.
        const step = Result.getOrThrow(resolveEnvironmentalContactDamage(
          environmentalContactDamageStates.get(player) ?? INITIAL_ENVIRONMENTAL_CONTACT_DAMAGE_STATE,
          contactsResult.success,
          nextSimulationElapsedSecs,
        ))
        contactSteps.push({ player, playerVitals, step })
      }

      const contactDamage = (player: PlayerId, step: EnvironmentalContactDamageStep) => {
        const effects = statusEffects.get(player) ?? emptyStatusEffectState()
        const validated = Result.getOrThrow(Schema.decodeUnknownResult(ValidatedStatusEffectStateSchema)(effects))
        const { fireResistance, damageTakenMultiplier } = statusEffectModifiers(validated)
        const amount = step.damages.reduce((total, entry) => total + (fireResistance && entry.cause === 'lava' ? 0 : entry.amount * damageTakenMultiplier), 0)
        return { effects, absorbed: absorbStatusEffectDamage(validated, amount), amount }
      }
      const contactPlans = contactSteps.map(({ player, playerVitals, step }) => ({ player, playerVitals, step, ...contactDamage(player, step) }))
      const revisionForContacts = revisionAfter(1)
      if (contactPlans.some(({ amount }) => amount > 0) && Result.isFailure(revisionForContacts)) return failStep(revisionForContacts.failure)
      const contactFrames = Result.all(contactPlans.flatMap(({ player, effects, absorbed }) => {
        if (effects.absorptionHealthPoints === absorbed.state.absorptionHealthPoints || Result.isFailure(revisionForContacts)) return []
        return [Result.flatMap(statusEffectsToWire(absorbed.state), (state) => encodeBrewing({
          _tag: 'PlayerStatusEffectsDelta', world: worldId, revision: revisionForContacts.success, player, state,
        }))]
      }))
      if (Result.isFailure(contactFrames)) return failStep(contactFrames.failure)
      if (contactPlans.some(({ amount }) => amount > 0)) {
        const advancedRevision = advanceRevision()
        if (Result.isFailure(advancedRevision)) return failStep(advancedRevision.failure)
      }
      for (const player of inactivePlayers) environmentalContactDamageStates.delete(player)
      for (const { player, playerVitals, step, effects, absorbed, amount } of contactPlans) {
        environmentalContactDamageStates.set(player, step.state)
        if (amount <= 0) continue
        if (effects.absorptionHealthPoints !== absorbed.state.absorptionHealthPoints) statusEffects.set(player, absorbed.state)

        const wasAlive = playerVitals.health > 0
        playerVitals.health = Math.max(0, playerVitals.health - absorbed.damage)
        damagedPlayers.add(player)
        if (wasAlive && playerVitals.health <= 0) deadPlayers.add(player)
      }

      simulationElapsedSecs = nextSimulationElapsedSecs
      if (damagedPlayers.size > 0) {
        stateChanged = true
        for (const frame of contactFrames.success) orderedDeltaSends.push(() => broadcastFrame(frame))
        queueDelta(...applyPlayerDeaths([...deadPlayers], revision))
        for (const player of damagedPlayers) {
          const presence = players.get(player)
          if (presence !== undefined) queueDelta({
            _tag: 'PlayerVitalsDelta',
            world: presence.world,
            revision,
            player,
            state: playerVitalsSnapshot(player),
          })
        }
      }
    }

    if (elapsedTicks > 0) {
      const fallingBlocksResult = planPendingFallingBlocks()
      if (Result.isFailure(fallingBlocksResult)) return failStep(fallingBlocksResult.failure)
      if (fallingBlocksResult.success.moved) {
        const reserved = revisionAfter(1)
        if (Result.isFailure(reserved)) return failStep(reserved.failure)
      }
      const fallingCommit = fallingBlocksResult.success.commit()
      if (Result.isFailure(fallingCommit)) {
        if (fallingCommit.failure._tag !== 'WorldWriteFailure') return failStep(fallingCommit.failure)
        fallingBlocksResult.success.discard()
        console.error('Multiplayer falling block batch discarded', { worldId, failure: fallingCommit.failure.failure })
      } else if (fallingCommit.success !== undefined) {
        Result.getOrThrow(advanceRevision())
        stateChanged = true
        const delta = fallingCommit.success
        const dropRevision = revision
        postPersistenceSends.push(() => broadcastBlockCommit(delta, dropRevision))
      }

      const agedEntities: AuthoritativeDelta[] = []
      const agingCommits: Array<() => void> = []
      for (const entity of entities.values()) {
        if (entity._tag !== 'item-drop') continue
        const ageTicks = (entity.ageTicks ?? 0) + elapsedTicks
        if (ageTicks >= ITEM_DROP_LIFESPAN_TICKS) {
          agingCommits.push(() => {
            entities.delete(entity.entityId)
            droppedItemMetadata.delete(entity.entityId)
            thrownItems.delete(entity.entityId)
          })
          agedEntities.push({ _tag: 'EntityDespawnDelta', world: worldId, revision: 0, entityId: entity.entityId })
          continue
        }
        if (ageTicks === entity.ageTicks) continue
        const updated = { ...entity, ageTicks }
        // The update keeps the stored entity position, which writePositions or load validation admitted.
        agingCommits.push(() => {
          Result.getOrThrow(writePositions([{ _tag: 'entity', entity: updated }]))
          if (ageTicks >= THROWN_ITEM_PICKUP_DELAY_TICKS) thrownItems.delete(entity.entityId)
        })
        agedEntities.push({ _tag: 'EntityUpdateDelta', world: worldId, revision: 0, entity: updated })
      }
      // Age updates are replicated visual state; only a despawn invalidates commands.
      if (agedEntities.some((delta) => delta._tag === 'EntityDespawnDelta')) {
        const advancedRevision = advanceRevision()
        if (Result.isFailure(advancedRevision)) return failStep(advancedRevision.failure)
      }
      for (const commit of agingCommits) commit()
      if (agedEntities.length > 0) {
        stateChanged = true
        queueDelta(...agedEntities.map((delta) => ({ ...delta, revision })))
      }
    }

    const explosionBlockAt = (at: BlockPos, blueSkull: boolean) => Result.gen(function* () {
      if (!isInBounds(at) || !world.isLoaded(at)) return undefined
      const block = yield* blockAt(at)
      const id = overrideBlockId(block)
      if (Option.isNone(id)) return yield* Result.fail({ _tag: 'BlockRegistryLookupFailure', operation: 'explosion', block: block ?? 'air' } as const)
      return yield* Result.mapError(explosionBlockOf(id.value, { blueSkull }), (failure) => ({ _tag: 'ExplosionBlockFailure', failure } as const))
    })

    const protectedTickDamage = (player: PlayerId, damage: number, changed: Set<PlayerId>): number => {
      const current = statusEffects.get(player) ?? emptyStatusEffectState()
      const validated = Result.getOrThrow(Schema.decodeUnknownResult(ValidatedStatusEffectStateSchema)(current))
      const absorbed = absorbStatusEffectDamage(validated, damage * statusEffectModifiers(validated).damageTakenMultiplier)
      if (current.absorptionHealthPoints !== absorbed.state.absorptionHealthPoints) {
        statusEffects.set(player, absorbed.state)
        changed.add(player)
      }
      return absorbed.damage
    }

    // Recoveries, arrows, primed TNT, and living mobs change on every step and later ones read earlier ones' effects,
    // so this step checks its single revision advance before it changes anything, and undoes its changes when a
    // block read or explosion plan fails part-way.
    const entityStepRuns = elapsedSecs > 0 && (eyeOfEnderRecoveries.size > 0
      || [...entities.values()].some((entity) => entity._tag === 'arrow' || entity._tag === 'primed-tnt' || entity._tag === 'living'))
    if (entityStepRuns) {
      const reserved = revisionAfter(1)
      if (Result.isFailure(reserved)) return failStep(reserved.failure)
    }
    if (entityStepRuns) {
      const runEntityStep = (discardExplosions: boolean): Result.Result<void, MultiplayerServerCoreFailure> => {
        const refusalCount = refusals.length
        const stepUndo = beginStepUndo()
        const failEntityStep = (failure: MultiplayerServerCoreFailure): Result.Result<void, MultiplayerServerCoreFailure> => {
          stepUndo.undo()
          refusals.length = refusalCount
          return Result.fail(failure)
        }
        const movedEntities: AuthoritativeDelta[] = []
        const damagedPlayers = new Set<PlayerId>()
        const deadPlayers = new Set<PlayerId>()
        const absorptionChanged = new Set<PlayerId>()
        let worldChanged = false
        const movingMobs: MovingMob[] = []
        for (const [key, recovery] of eyeOfEnderRecoveries) {
          const remainingSecs = recovery.remainingSecs - elapsedSecs
          if (remainingSecs > 0) {
            // The update keeps the stored recovery position, which writePositions or load validation admitted.
            Result.getOrThrow(writePositions([{ _tag: 'eye-of-ender-recovery', recovery: { ...recovery, remainingSecs } }]))
            worldChanged = true
            continue
          }
          const drop: AuthoritativeEntityState = {
            _tag: 'item-drop',
            entityId: recovery.entityId,
            at: recovery.at,
            stack: { item: 'eye_of_ender', count: 1 },
          }
          // The drop copies the stored recovery position, which writePositions or load validation admitted.
          Result.getOrThrow(writePositions([{ _tag: 'entity', entity: drop }]))
          eyeOfEnderRecoveries.delete(key)
          movedEntities.push({ _tag: 'EntitySpawnDelta', world: worldId, revision: 0, entity: drop })
          worldChanged = true
        }
        const applyExplosion = (
          center: Readonly<{ x: number; y: number; z: number }>,
          explosion: Explosion,
        ): Result.Result<void, MultiplayerServerCoreFailure> => {
          if (discardExplosions) return Result.succeed(undefined)
          // The centre is a stored entity position, which writePositions or load validation kept in an addressable
          // cell, so each axis is finite.
          const centerPosition = Result.getOrThrow(positionFromNumbers(center.x, center.y, center.z))
          let blockReadFailure: MultiplayerServerCoreFailure | undefined
          const blockReader = (position: BlockPos) => {
            const block = explosionBlockAt(position, false)
            if (Result.isFailure(block)) {
              blockReadFailure ??= block.failure
              return undefined
            }
            return block.success
          }
          const planResult = planExplosion({
            center: centerPosition,
            radius: explosion.power,
            seed: revision,
            blocks: blockReader,
            entities: [],
          })
          if (blockReadFailure !== undefined) return Result.fail(blockReadFailure)
          if (Result.isFailure(planResult)) {
            return Result.fail({ _tag: 'ExplosionPlanFailure', failure: planResult.failure })
          }
          const plan = planResult.success
          const damageSteps: Array<Readonly<{ player: PlayerId; playerVitals: MutableVitalsState; amount: number }>> = []
          for (const [player, presence] of players) {
            if (presence.world !== worldId) continue
            const playerVitals = vitals.get(player)
            if (playerVitals === undefined) continue
            const distance = Math.hypot(
              presence.at.x - center.x,
              presence.at.y + 0.9 - center.y,
              presence.at.z - center.z,
            )
            // The power is a TNT, creeper, or wither constant. The centre and the player are stored positions, which
            // writePositions or load validation kept in addressable cells, so the distance is finite.
            const damage = Result.getOrThrow(explosionDamageAt(explosion, distance))
            if (damage.amount > 0) damageSteps.push({ player, playerVitals, amount: damage.amount })
          }
          // Explosion resolution always needs a snapshot, including an empty crater.
          worldChanged = true
          for (const position of plan.destroyedBlocks) stepUndo.destroyBlock(position)
          for (const { player, playerVitals, amount } of damageSteps) {
            const wasAlive = playerVitals.health > 0
            playerVitals.health = Math.max(0, playerVitals.health - protectedTickDamage(player, amount, absorptionChanged))
            damagedPlayers.add(player)
            if (wasAlive && playerVitals.health <= 0) deadPlayers.add(player)
          }
          return Result.succeed(undefined)
        }
        for (const entity of entities.values()) {
          if (entity._tag === 'arrow') {
            const ageTicks = entity.ageTicks + elapsedTicks
            const at = {
              x: entity.at.x + entity.velocity.x * elapsedSecs,
              y: entity.at.y + entity.velocity.y * elapsedSecs,
              z: entity.at.z + entity.velocity.z * elapsedSecs,
            }
            const velocity = { ...entity.velocity, y: entity.velocity.y - ARROW_GRAVITY * elapsedSecs }
            // The flight is written before the raycast, which then only reads cells between two admitted positions.
            // A hit below despawns the arrow, so the early write never reaches a client.
            const updated = { ...entity, at, velocity, ageTicks }
            const flown = writePositions([{ _tag: 'entity', entity: updated }])
            if (Result.isFailure(flown)) {
              // Keeping the arrow would retry the same flight every tick, so it is despawned.
              refuse(flown.failure, entity._tag, 'removed')
              entities.delete(entity.entityId)
              movedEntities.push({ _tag: 'EntityDespawnDelta', world: worldId, revision: 0, entityId: entity.entityId })
              continue
            }
            const travel = {
              x: at.x - entity.at.x,
              y: at.y - entity.at.y,
              z: at.z - entity.at.z,
            }
            // Both ends passed writePositions or load validation, so they lie in addressable cells and are finite.
            const fromPosition = Result.getOrThrow(positionFromNumbers(entity.at.x, entity.at.y, entity.at.z))
            const toPosition = Result.getOrThrow(positionFromNumbers(at.x, at.y, at.z))
            let blockReadFailure: MultiplayerServerCoreFailure | undefined
            const blockImpactResult = raycastArrowBlock(fromPosition, toPosition, (x, y, z) => {
              const position: BlockPos = { x, y, z }
              if (!isInBounds(position)) return true
              const obstructing = Result.flatMap(blockAt(position), isObstructing)
              if (Result.isFailure(obstructing)) {
                blockReadFailure ??= obstructing.failure
                return true
              }
              return obstructing.success
            })
            if (blockReadFailure !== undefined) return failEntityStep(blockReadFailure)
            if (Result.isFailure(blockImpactResult)) {
              return failEntityStep({ _tag: 'ArrowRaycastFailure', failure: blockImpactResult.failure })
            }
            const blockImpact = blockImpactResult.success
            const travelDistance = Math.hypot(travel.x, travel.y, travel.z)
            const blockProjection = Option.isNone(blockImpact) ? undefined : blockImpact.value.distance / travelDistance
            const blockWasHit = Option.isSome(blockImpact)
            const livingHits: Array<Readonly<{
              candidate: Extract<AuthoritativeEntityState, { readonly _tag: 'living' }>
              projection: number
            }>> = []
            for (const candidate of entities.values()) {
              if (candidate._tag !== 'living') continue
              const { width, height } = entityHitboxDimensionsOf(EntityKind(candidate.entityType))
              const projection = arrowBodyHitProjection(fromPosition, toPosition, candidate.at, width, height)
              if (projection !== undefined) livingHits.push({ candidate, projection })
            }
            livingHits.sort((left, right) => left.projection - right.projection)
            const livingHit = livingHits[0]
            const playerHits: Array<Readonly<{ player: PlayerId; projection: number }>> = []
            for (const [player, presence] of players) {
              if (player === entity.owner || presence.world !== worldId || (vitals.get(player)?.health ?? 0) <= 0) continue
              const projection = arrowBodyHitProjection(fromPosition, toPosition, presence.at, 2 * PLAYER_HALF_WIDTH, 2 * PLAYER_HALF_HEIGHT)
              if (projection !== undefined) playerHits.push({ player, projection })
            }
            playerHits.sort((left, right) => left.projection - right.projection)
            const playerHit = playerHits[0]
            const livingWasHit = livingHit !== undefined
              && (blockProjection === undefined || livingHit.projection < blockProjection)
            const playerWasHit = playerHit !== undefined
              && (blockProjection === undefined || playerHit.projection < blockProjection)
              && (livingHit === undefined || playerHit.projection < livingHit.projection)
            let livingHitExperienceReward = 0
            let livingHitDrops: ReadonlyArray<AuthoritativeEntityState> = []
            if (!playerWasHit && livingWasHit && livingHit !== undefined && livingHit.candidate.health <= entity.damage) {
              const kind = supportedMobKind(livingHit.candidate.entityType)
              if (kind !== undefined) {
                livingHitExperienceReward = mobXpReward(
                  { _tag: 'Slain', lootingLevel: NO_LOOTING_LEVEL },
                  mobExperienceReward(kind),
                )
                livingHitDrops = mobLoot(
                  kind,
                  (index) => `${String(options.seed)}:${String(entity.owner)}:${String(entity.entityId)}:${String(livingHit.candidate.entityId)}:${String(index)}`,
                ).map((stack, index): AuthoritativeEntityState => ({
                  _tag: 'item-drop',
                  entityId: makeEntityId(`${livingHit.candidate.entityId}:drop:${String(revision + 1)}:${String(index)}`),
                  at: livingHit.candidate.at,
                  stack,
                }))
              }
            }
            if (ageTicks >= ARROW_LIFESPAN_TICKS || blockWasHit || livingWasHit || playerWasHit) {
              entities.delete(entity.entityId)
              movedEntities.push({ _tag: 'EntityDespawnDelta', world: worldId, revision: 0, entityId: entity.entityId })
              if (Option.isSome(blockImpact) && !livingWasHit && !playerWasHit) {
                const drop: AuthoritativeEntityState = {
                  _tag: 'item-drop',
                  entityId: makeEntityId(`${entity.entityId}:pickup:${String(revision + 1)}`),
                  at: blockImpact.value.point,
                  stack: { item: 'arrow', count: 1 },
                }
                const dropped = writePositions([{ _tag: 'entity', entity: drop }])
                if (Result.isFailure(dropped)) refuse(dropped.failure, drop._tag, 'skipped')
                else movedEntities.push({ _tag: 'EntitySpawnDelta', world: worldId, revision: 0, entity: drop })
              }
              if (playerWasHit) {
                const playerVitals = vitals.get(playerHit.player)
                if (playerVitals !== undefined) {
                  const wasAlive = playerVitals.health > 0
                  playerVitals.health = Math.max(0, playerVitals.health - protectedTickDamage(playerHit.player, entity.damage, absorptionChanged))
                  damagedPlayers.add(playerHit.player)
                  if (wasAlive && playerVitals.health <= 0) deadPlayers.add(playerHit.player)
                }
              } else if (livingWasHit && livingHit !== undefined) {
                const hit = livingHit.candidate
                const health = hit.health - entity.damage
                if (health > 0) {
                  const updated = { ...hit, health }
                  // The update keeps the stored entity position, which writePositions or load validation admitted.
                  Result.getOrThrow(writePositions([{ _tag: 'entity', entity: updated }]))
                  movedEntities.push({ _tag: 'EntityUpdateDelta', world: worldId, revision: 0, entity: updated })
                } else {
                  entities.delete(hit.entityId)
                  movedEntities.push({ _tag: 'EntityDespawnDelta', world: worldId, revision: 0, entityId: hit.entityId })
                  if (entity.owner !== null) {
                    const ownerVitals = vitals.get(entity.owner)
                    const owner = players.get(entity.owner)
                    if (livingHitExperienceReward > 0 && ownerVitals !== undefined) {
                      ownerVitals.experience += livingHitExperienceReward
                      if (owner !== undefined) movedEntities.push({
                        _tag: 'PlayerVitalsDelta', world: owner.world, revision: 0, player: entity.owner, state: vitalsSnapshot(ownerVitals),
                      })
                    }
                  }
                  // Each drop copies the slain entity's stored position, which writePositions or load validation admitted.
                  Result.getOrThrow(writePositions(livingHitDrops.map((drop) => ({ _tag: 'entity', entity: drop }))))
                  for (const drop of livingHitDrops) {
                    movedEntities.push({ _tag: 'EntitySpawnDelta', world: worldId, revision: 0, entity: drop })
                  }
                }
              }
              continue
            }
            movedEntities.push({ _tag: 'EntityUpdateDelta', world: worldId, revision: 0, entity: updated })
            continue
          }
          if (entity._tag === 'primed-tnt') {
            const burnedSecs = entity.burnedSecs + elapsedSecs
            if (burnedSecs >= PRIMED_TNT_FUSE_SECS) {
              const explosionResult = applyExplosion(entity.at, { source: 'tnt', power: TNT_EXPLOSION_POWER })
              if (Result.isFailure(explosionResult)) return failEntityStep(explosionResult.failure)
              entities.delete(entity.entityId)
              movedEntities.push({ _tag: 'EntityDespawnDelta', world: worldId, revision: 0, entityId: entity.entityId })
              continue
            }
            const updated = { ...entity, burnedSecs }
            // The update keeps the stored entity position, which writePositions or load validation admitted.
            Result.getOrThrow(writePositions([{ _tag: 'entity', entity: updated }]))
            movedEntities.push({ _tag: 'EntityUpdateDelta', world: worldId, revision: 0, entity: updated })
            continue
          }
          if (entity._tag !== 'living') continue
          const targetEntry = [...players.entries()]
            .filter(([player, presence]) => presence.world === worldId && (vitals.get(player)?.health ?? 0) > 0)
            .map(([player, presence]) => [player, presence, Math.hypot(
              presence.at.x - entity.at.x,
              presence.at.y - entity.at.y,
              presence.at.z - entity.at.z,
            )] as const)
            .sort((left, right) => left[2] - right[2])[0]
          const initialMobState = mobWireState(entity.mobState)
          const hostileMobState = isAuthoritativeHostileMob(entity.entityType)
            ? { ...initialMobState, ageTicks: (initialMobState.ageTicks ?? 0) + elapsedTicks }
            : initialMobState
          if (isAuthoritativeHostileMob(entity.entityType)) {
            // mobWireState validated every field and the roll is in [0, 1). The distance is finite because every
            // stored entity and player position passed writePositions or load validation, so each lies in an
            // addressable cell.
            const verdict = Result.getOrThrow(despawnVerdict({
              distanceToPlayerBlocks: targetEntry?.[2],
              persistent: hostileMobState.persistent === true,
              ...(hostileMobState.named === undefined ? {} : { named: hostileMobState.named }),
              ...(hostileMobState.tamed === undefined ? {} : { tamed: hostileMobState.tamed }),
              ...(hostileMobState.ageTicks === undefined ? {} : { ageTicks: hostileMobState.ageTicks }),
              randomRoll: deterministicRoll(`${String(options.seed)}:${String(revision)}:${String(entity.entityId)}:despawn:${String(hostileMobState.ageTicks)}`),
              difficulty: options.difficulty ?? 'normal',
            }))
            if (verdict._tag === 'Despawn') {
              entities.delete(entity.entityId)
              movedEntities.push({ _tag: 'EntityDespawnDelta', world: worldId, revision: 0, entityId: entity.entityId })
              continue
            }
          }
          if (entity.entityType === CREEPER_KIND) {
            const step = stepCreeperFuse(
              creeperFuseForSimulation(hostileMobState),
              {
                distanceToTargetBlocks: targetEntry?.[2],
                charged: hostileMobState.charged === true,
              },
              creeperDeltaTime(elapsedSecs),
            )
            if (step.explosion !== undefined) {
              const explosionResult = applyExplosion(entity.at, step.explosion)
              if (Result.isFailure(explosionResult)) return failEntityStep(explosionResult.failure)
              entities.delete(entity.entityId)
              movedEntities.push({ _tag: 'EntityDespawnDelta', world: worldId, revision: 0, entityId: entity.entityId })
              continue
            }
            const mobState = creeperWireState(step.fuse, hostileMobState)
            const updated = { ...entity, mobState }
            // The update keeps the stored entity position, which writePositions or load validation admitted.
            Result.getOrThrow(writePositions([{ _tag: 'entity', entity: updated }]))
            movedEntities.push({ _tag: 'EntityUpdateDelta', world: worldId, revision: 0, entity: updated })
            continue
          }
          if (entity.entityType === ENDERMAN_KIND) {
            const mobState = hostileMobState
            const urge = endermanTeleportUrge({
              damagedThisStep: mobState.provoked,
              stuckTicks: mobState.motionPhase,
              roll: deterministicRoll(`${String(options.seed)}:${String(revision)}:${String(entity.entityId)}:enderman:urge`),
            })
            let at = entity.at
            if (urge._tag === 'Teleport') {
              const anchor = urge.anchor === 'self' ? entity.at : targetEntry?.[1].at
              if (anchor !== undefined) {
                const rolls = Array.from(
                  { length: ENDERMAN_TELEPORT_ATTEMPTS * 2 },
                  (_, index) => deterministicRoll(`${String(options.seed)}:${String(revision)}:${String(entity.entityId)}:enderman:teleport:${String(index)}`),
                )
                // The candidate positions must come from mx-gameplay's own
                // `endermanTeleportCandidateCells`, not a hand-rolled offset loop here:
                // `resolveSafeEndermanTeleport` derives its own candidates from `anchor`
                // and `rolls` internally, and a cell array built from different positions
                // never matches what it looks up, so every candidate reads as unloaded and
                // the teleport is always refused.
                let blockReadFailure: MultiplayerServerCoreFailure | undefined
                // A candidate outside addressable cells has no block to read, so it is left out like one out of bounds.
                const cells: EndermanTeleportCell[] = endermanTeleportCandidateCells(entity.at, anchor, rolls)
                  .filter((position) => isInAddressableCell(position) && isInBounds({
                    x: Math.floor(position.x),
                    y: Math.floor(position.y),
                    z: Math.floor(position.z),
                  }))
                  .map((position) => {
                    const blockPosition = {
                      x: Math.floor(position.x),
                      y: Math.floor(position.y),
                      z: Math.floor(position.z),
                    }
                    const cell = Result.flatMap(blockAt(blockPosition), (block) =>
                      Result.map(isObstructing(block), (solid) => ({ position, block: block ?? 'air', solid })))
                    if (Result.isFailure(cell)) {
                      blockReadFailure ??= cell.failure
                      return { position, block: 'air', solid: true }
                    }
                    return cell.success
                  })
                if (blockReadFailure !== undefined) return failEntityStep(blockReadFailure)
                at = resolveSafeEndermanTeleport(entity.at, anchor, rolls, cells)
              }
            }
            const updated = { ...entity, at, mobState: { ...mobState, provoked: false } }
            const teleported = writePositions([{ _tag: 'entity', entity: updated }])
            if (Result.isFailure(teleported)) {
              refuse(teleported.failure, entity.entityType, 'kept')
              continue
            }
            movedEntities.push({ _tag: 'EntityUpdateDelta', world: worldId, revision: 0, entity: updated })
            continue
          }
          const passiveKind = supportedPassiveMobKind(entity.entityType)
          const hostileKind = supportedHostileEcosystemMobKind(entity.entityType)
          // Only supported kinds are repaired below; load and spawn validation skip the others, so they are left as they are.
          if (passiveKind === undefined && hostileKind === undefined) continue
          // validateEcosystemMobStates checked loaded and spawned mobs of supported kinds, and the tick only writes
          // mx-gameplay results back.
          const state = Result.getOrThrow(ecosystemMobStateForSimulation(entity.mobState)) ?? initialEcosystemMobState()
          // The mob and its target player are stored positions, which writePositions or load validation kept in
          // addressable cells, so each axis is finite.
          const selfPosition = Result.getOrThrow(positionFromNumbers(entity.at.x, entity.at.y, entity.at.z))
          const movement = mobMovements.get(entity.entityId)
          const ecosystem = movement === undefined ? state : { ...state, movement }
          // Every ecosystem mob, passive ones included, gets its nearest living player, as mx-gameplay's entities stage
          // hands each mob the player; mx-gameplay's rules decide whether that player is close enough to flee or chase.
          const target = targetEntry === undefined
            ? undefined
            : { player: targetEntry[0], at: Result.getOrThrow(positionFromNumbers(targetEntry[1].at.x, targetEntry[1].at.y, targetEntry[1].at.z)) }
          if (passiveKind !== undefined) {
            movingMobs.push({ entity, kind: passiveKind, mobState: initialMobState, ecosystem, feet: selfPosition, target, attackDamages: [] })
            continue
          }
          if (hostileKind === undefined) continue
          movingMobs.push({ entity, kind: hostileKind, mobState: hostileMobState, ecosystem, feet: selfPosition, target, attackDamages: [] })
        }
        // Ecosystem mobs move as one roster after the loop: mx-gameplay plans the whole roster once per game tick.
        const plannedMobs = planMobs(movingMobs, elapsedTicks)
        if (Result.isFailure(plannedMobs)) return failEntityStep(plannedMobs.failure)
        for (const { entity, mobState, ecosystem, feet, target, attackDamages } of plannedMobs.success) {
          const at = {
            ...feet,
            x: Math.min(bounds.maxX, Math.max(bounds.minX, feet.x)),
            z: Math.min(bounds.maxZ, Math.max(bounds.minZ, feet.z)),
          }
          const updated = {
            ...entity,
            at,
            mobState: {
              ...mobState,
              attackCooldownSecs: ecosystem.attackCooldownTicks * MINECRAFT_TICK_MS / 1_000,
              motionPhase: ecosystem.motionPhase,
              provoked: ecosystem.provoked,
            },
          }
          const walked = writePositions([{ _tag: 'entity', entity: updated }])
          if (Result.isFailure(walked)) {
            // A refused mob keeps its position and movement, and none of its attacks from this step apply.
            refuse(walked.failure, entity.entityType, 'kept')
            continue
          }
          if (ecosystem.movement === undefined) mobMovements.delete(entity.entityId)
          else mobMovements.set(entity.entityId, ecosystem.movement)
          movedEntities.push({ _tag: 'EntityUpdateDelta', world: worldId, revision: 0, entity: updated })
          const playerVitals = target === undefined ? undefined : vitals.get(target.player)
          if (target !== undefined && playerVitals !== undefined) {
            for (const damage of attackDamages) {
              const wasAlive = playerVitals.health > 0
              playerVitals.health = Math.max(0, playerVitals.health - protectedTickDamage(target.player, damage, absorptionChanged))
              damagedPlayers.add(target.player)
              if (wasAlive && playerVitals.health <= 0) deadPlayers.add(target.player)
            }
          }
        }
        // A despawned or slain mob leaves no movement behind.
        for (const id of mobMovements.keys()) if (!entities.has(id)) mobMovements.delete(id)
        const effectsRevision = revisionAfter(1)
        if (Result.isFailure(effectsRevision)) return failEntityStep(effectsRevision.failure)
        const effectFrames = Result.all([...absorptionChanged].map((player) => Result.flatMap(
          statusEffectsToWire(statusEffects.get(player) ?? emptyStatusEffectState()),
          (state) => encodeBrewing({ _tag: 'PlayerStatusEffectsDelta', world: worldId, revision: effectsRevision.success, player, state }),
        )))
        if (Result.isFailure(effectFrames)) return failEntityStep(effectFrames.failure)
        const blockCommit = stepUndo.commit()
        if (Result.isFailure(blockCommit)) return failEntityStep(blockCommit.failure)
        if (movedEntities.length > 0 || damagedPlayers.size > 0 || worldChanged) {
          // revisionAfter(1) succeeded before this step changed anything, and nothing in it advances the revision.
          const onlyMoved = damagedPlayers.size === 0 && movedEntities.every((delta) => delta._tag === 'EntityUpdateDelta')
          Result.getOrThrow(advanceRevision(onlyMoved ? 'progress' : 'state'))
          stateChanged = true
          for (const frame of effectFrames.success) orderedDeltaSends.push(() => broadcastFrame(frame))
          queueDelta(...movedEntities.map((delta) => ({ ...delta, revision })))
          queueDelta(...applyPlayerDeaths([...deadPlayers], revision))
          if (worldChanged) worldSnapshotRequired = true
          for (const player of damagedPlayers) {
            const presence = players.get(player)
            if (presence !== undefined) queueDelta({
              _tag: 'PlayerVitalsDelta',
              world: presence.world,
              revision,
              player,
              state: playerVitalsSnapshot(player),
            })
          }
        }
        return Result.succeed(undefined)
      }
      const first = runEntityStep(false)
      if (Result.isFailure(first)) {
        if (first.failure._tag !== 'WorldWriteFailure') return failStep(first.failure)
        console.error('Multiplayer entity block batch discarded', { worldId, failure: first.failure.failure })
        // Consume the blasts, but recompute unrelated motion and combat against the unchanged blocks.
        const remaining = runEntityStep(true)
        if (Result.isFailure(remaining)) return failStep(remaining.failure)
      }
    }

    if (hungerPlayers.size > 0) {
      const elapsed = DeltaTimeSecs(elapsedSecs)
      const steps: Array<Readonly<{ player: PlayerId; playerVitals: MutableVitalsState; before: SurvivalHungerState; after: SurvivalHungerState; effects: StatusEffectState; effectsChanged: boolean; died: boolean }>> = []
      for (const player of hungerPlayers) {
        // hungerPlayers only holds players whose vitals ensurePlayerState created; detachPlayer removes both.
        const playerVitals = Option.getOrThrow(Option.fromNullishOr(vitals.get(player)))
        const before = readHunger(player, playerVitals)
        if (Result.isFailure(before)) return failStep(before.failure)
        const effects = statusEffects.get(player) ?? emptyStatusEffectState()
        const ticked = options.parts.survivalHunger.tick(before.success, elapsed, effects)
        if (Result.isFailure(ticked)) return failStep(hungerFailure(ticked.failure))
        steps.push({ player, playerVitals, before: before.success, after: ticked.success.state, effects: ticked.success.effects, effectsChanged: effects.absorptionHealthPoints !== ticked.success.effects.absorptionHealthPoints, died: ticked.success.died })
      }
      const changed = steps.filter((step) => hungerChanged(step.before, step.after))
      const changedEffects = steps.filter((step) => step.effectsChanged)
      const effectFrames = Result.all(changedEffects.map((step) => Result.flatMap(statusEffectsToWire(step.effects), (state) =>
        Result.flatMap(revisionAfter(1), (nextRevision) => encodeBrewing({ _tag: 'PlayerStatusEffectsDelta', world: worldId, revision: nextRevision, player: step.player, state })))))
      if (Result.isFailure(effectFrames)) return failStep(effectFrames.failure)
      if (changed.length > 0 || changedEffects.length > 0) {
        const advancedRevision = advanceRevision(steps.some(({ died }) => died) ? 'state' : 'progress')
        if (Result.isFailure(advancedRevision)) return failStep(advancedRevision.failure)
      }
      for (const step of steps) commitHunger(step.player, step.playerVitals, step.after)
      for (const step of changedEffects) statusEffects.set(step.player, step.effects)
      if (changed.length > 0 || changedEffects.length > 0) {
        stateChanged = true
        for (const frame of effectFrames.success) orderedDeltaSends.push(() => broadcastFrame(frame))
        queueDelta(...applyPlayerDeaths(steps.filter((step) => step.died).map((step) => step.player), revision))
        for (const step of changed) {
          const presence = players.get(step.player)
          if (presence !== undefined) queueDelta({ _tag: 'PlayerVitalsDelta', world: presence.world, revision, player: step.player, state: vitalsSnapshot(step.playerVitals) })
        }
      }
    }

    if (witherState.withers.length > 0 || witherState.skulls.length > 0) {
      const runWitherStep = (discardExplosions: boolean): Result.Result<void, MultiplayerServerCoreFailure> => {
        const previousSnapshot = snapshotWitherRuntime(witherState)
        const dimensions = new Set([
          ...witherState.withers.map((wither) => wither.dimension),
          ...witherState.skulls.map((skull) => skull.dimension),
        ])
        let advanced = witherState
        const damagedPlayers = new Set<PlayerId>()
        const deadPlayers = new Set<PlayerId>()
        const absorptionChanged = new Set<PlayerId>()
        let worldChanged = false
        // Melee and explosions advance the revision once for this whole step, so that advance is checked before the
        // first of them is applied. A later explosion's block read can still fail after melee or an earlier explosion
        // applied, so a failure undoes the step's changes.
        let revisionReserved = false
        const refusalCount = refusals.length
        const stepUndo = beginStepUndo()
        const failWitherStep = (failure: MultiplayerServerCoreFailure): Result.Result<void, MultiplayerServerCoreFailure> => {
          stepUndo.undo()
          refusals.length = refusalCount
          return Result.fail(failure)
        }
        for (const dimension of dimensions) {
          const dimensionWithers = advanced.withers.filter((wither) => wither.dimension === dimension)
          const targetEntry = [...players.entries()]
            .filter(([player, presence]) => presence.world === dimension && (vitals.get(player)?.health ?? 0) > 0)
            .map(([player, presence]) => [player, presence, Math.min(...dimensionWithers.map((wither) => Math.hypot(
              presence.at.x - wither.state.feetPosition.x,
              presence.at.y - wither.state.feetPosition.y,
              presence.at.z - wither.state.feetPosition.z,
            )))] as const)
            .filter((entry) => entry[2] <= WITHER_TARGET_RANGE)
            .sort((left, right) => left[2] - right[2])[0]
          const target = targetEntry?.[1].at ?? dimensionWithers[0]?.state.feetPosition ?? { x: 0, y: 64, z: 0 }
          // mc-sim returns one dimension's melee, launches, and explosions summed over its withers, so a wither whose
          // step leaves addressable cells is left out and the dimension is stepped again. The refused wither keeps its
          // state, and none of its step's movement, regeneration, charge, launch, or melee applies.
          const refusedWitherIds = new Set<string>()
          const advanceDimension = (): Result.Result<WitherRuntimeAdvance, MultiplayerServerCoreFailure> => {
            let skullBlockReadFailure: MultiplayerServerCoreFailure | undefined
            const stepped = advanceWitherRuntime(
              { ...advanced, withers: advanced.withers.filter((wither) => !refusedWitherIds.has(wither.id)) },
              dimension,
              target,
              elapsedMs / 1_000,
              (_skull, position) => {
                // A cell outside addressable cells holds no block; the skull flies on and is refused below.
                if (!isInAddressableCell(position)) return false
                const block = blockAt({ x: Math.floor(position.x), y: Math.floor(position.y), z: Math.floor(position.z) })
                if (Result.isFailure(block)) {
                  skullBlockReadFailure ??= block.failure
                  return false
                }
                return block.success !== null
              },
            )
            if (skullBlockReadFailure !== undefined) return Result.fail(skullBlockReadFailure)
            if (Result.isFailure(stepped)) return Result.fail({ _tag: 'WitherRuntimeFailure', operation: 'advance', failure: stepped.failure })
            return Result.succeed(stepped.success)
          }
          let advanceResult = advanceDimension()
          // Each pass leaves out at least one more wither, so the passes end within the number of withers.
          while (Result.isSuccess(advanceResult)) {
            const outside = advanceResult.success.state.withers
              .filter((wither) => wither.dimension === dimension)
              .flatMap((wither) => {
                const refused = firstOutsideAddressableCells(witherPositions(wither))
                return refused === undefined ? [] : [refused]
              })
            if (outside.length === 0) break
            for (const refused of outside) {
              refuse(refused, 'wither', 'kept')
              refusedWitherIds.add(refused.id)
            }
            advanceResult = advanceDimension()
          }
          if (Result.isFailure(advanceResult)) return failWitherStep(advanceResult.failure)
          const steppedWithers = new Map(advanceResult.success.state.withers.map((wither) => [wither.id, wither]))
          const hasEffects = advanceResult.success.explosions.length > 0
            || (advanceResult.success.meleeDamage > 0 && targetEntry !== undefined)
          if (hasEffects && !revisionReserved) {
            const reserved = revisionAfter(1)
            if (Result.isFailure(reserved)) return failWitherStep(reserved.failure)
            revisionReserved = true
          }
          advanced = {
            ...advanceResult.success.state,
            // A refused wither was left out of the step, so it is the only one steppedWithers lacks.
            withers: advanced.withers.map((wither) => steppedWithers.get(wither.id) ?? wither),
            skulls: advanceResult.success.state.skulls.filter((skull) => {
              if (skull.dimension !== dimension) return true
              const outside = firstOutsideAddressableCells(witherSkullPositions(skull))
              // Keeping a skull in flight would retry the same step every tick, so it leaves the next WitherSnapshot.
              if (outside !== undefined) refuse(outside, 'wither-skull', 'removed')
              return outside === undefined
            }),
          }
          if (advanceResult.success.meleeDamage > 0 && targetEntry !== undefined) {
            const playerVitals = vitals.get(targetEntry[0])
            if (playerVitals !== undefined) {
              const wasAlive = playerVitals.health > 0
              playerVitals.health = Math.max(0, playerVitals.health - protectedTickDamage(targetEntry[0], advanceResult.success.meleeDamage, absorptionChanged))
              damagedPlayers.add(targetEntry[0])
              if (wasAlive && playerVitals.health <= 0) deadPlayers.add(targetEntry[0])
            }
          }
          for (const explosion of advanceResult.success.explosions) {
            if (discardExplosions) continue
            let explosionBlockReadFailure: MultiplayerServerCoreFailure | undefined
            const blockReader = (position: BlockPos) => {
              const block = explosionBlockAt(position, explosion.destroysResistantBlocks)
              if (Result.isFailure(block)) {
                explosionBlockReadFailure ??= block.failure
                return undefined
              }
              return block.success
            }
            const planResult = planExplosion({ center: explosion.blockCenter ?? explosion.position, radius: explosion.power, seed: revision + witherRevision, blocks: blockReader, entities: [] })
            if (explosionBlockReadFailure !== undefined) return failWitherStep(explosionBlockReadFailure)
            if (Result.isFailure(planResult)) {
              return failWitherStep({ _tag: 'ExplosionPlanFailure', failure: planResult.failure })
            }
            const damageSteps: Array<Readonly<{ player: PlayerId; playerVitals: MutableVitalsState; amount: number }>> = []
            for (const [player, presence] of players) {
              if (presence.world !== dimension) continue
              const playerVitals = vitals.get(player)
              if (playerVitals === undefined) continue
              const distance = Math.hypot(
                presence.at.x - explosion.position.x,
                presence.at.y + 0.9 - explosion.position.y,
                presence.at.z - explosion.position.z,
              )
              // The power is a wither constant. A skull explodes one finite step from a position writePositions or load
              // validation admitted, and the player's stored position passed the same check, so the distance is finite.
              const damageAmount = Result.getOrThrow(explosionDamageAmount(explosion.power, distance))
              if (damageAmount > 0) damageSteps.push({ player, playerVitals, amount: damageAmount })
            }
            for (const position of dimension === worldId ? planResult.success.destroyedBlocks : []) {
              stepUndo.destroyBlock(position)
              worldChanged = true
            }
            for (const { player, playerVitals, amount } of damageSteps) {
              const wasAlive = playerVitals.health > 0
              playerVitals.health = Math.max(0, playerVitals.health - protectedTickDamage(player, amount, absorptionChanged))
              damagedPlayers.add(player)
              if (wasAlive && playerVitals.health <= 0) deadPlayers.add(player)
            }
          }
        }
        const effectsRevision = revisionAfter(1)
        if (Result.isFailure(effectsRevision) && absorptionChanged.size > 0) return failWitherStep(effectsRevision.failure)
        const effectFrames = Result.all([...absorptionChanged].flatMap((player) => Result.isFailure(effectsRevision) ? [] : [Result.flatMap(
          statusEffectsToWire(statusEffects.get(player) ?? emptyStatusEffectState()),
          (state) => encodeBrewing({ _tag: 'PlayerStatusEffectsDelta', world: worldId, revision: effectsRevision.success, player, state }),
        )]))
        if (Result.isFailure(effectFrames)) return failWitherStep(effectFrames.failure)
        const blockCommit = stepUndo.commit()
        if (Result.isFailure(blockCommit)) return failWitherStep(blockCommit.failure)
        if (worldChanged || damagedPlayers.size > 0) {
          // revisionAfter(1) succeeded before the first melee or explosion, and nothing in this step advanced since.
          Result.getOrThrow(advanceRevision())
          stateChanged = true
          for (const frame of effectFrames.success) orderedDeltaSends.push(() => broadcastFrame(frame))
          const deathDeltas = applyPlayerDeaths([...deadPlayers], revision)
          if (worldChanged) worldSnapshotRequired = true
          queueDelta(...deathDeltas)
          for (const player of damagedPlayers) {
            const presence = players.get(player)
            if (presence !== undefined) queueDelta({ _tag: 'PlayerVitalsDelta', world: presence.world, revision, player, state: playerVitalsSnapshot(player) })
          }
        }
        const nextSnapshot = snapshotWitherRuntime(advanced)
        if (JSON.stringify(nextSnapshot) !== JSON.stringify(previousSnapshot)) {
          // Every refused wither kept its stored, admitted state and every refused skull was removed above.
          Result.getOrThrow(writePositions([{ _tag: 'wither', state: advanced }]))
          stateChanged = true
          const witherMessage = witherSnapshot()
          postPersistenceSends.push(() => broadcastWither(witherMessage))
        }
        return Result.succeed(undefined)
      }
      const first = runWitherStep(false)
      if (Result.isFailure(first)) {
        if (first.failure._tag !== 'WorldWriteFailure') return failStep(first.failure)
        console.error('Multiplayer wither block batch discarded', { worldId, failure: first.failure.failure })
        // Advance the one-shot phase and skull events without reapplying the rejected blast effects.
        const remaining = runWitherStep(true)
        if (Result.isFailure(remaining)) return failStep(remaining.failure)
      }
    }

    if (dimension === 'end') {
      const [advancedDragon, dragonEvents] = advanceEnderDragonEncounter(enderDragonState, elapsedMs / 1_000)
      const dragonChanged = JSON.stringify(advancedDragon) !== JSON.stringify(enderDragonState)
      const angle = advancedDragon.phaseTimerSecs * (advancedDragon.phase === 'charging' ? 1.4 : 0.35)
      const radius = advancedDragon.phase === 'perching' ? 4 : advancedDragon.phase === 'charging' ? 8 : 20
      const dragonAt = { x: Math.cos(angle) * radius, y: 72 + Math.sin(angle * 0.5) * 8, z: Math.sin(angle) * radius }
      // The dragon's step and the damage it deals are planned first, then their revision advances are checked, so a
      // step that cannot advance changes neither the dragon nor any player.
      const plannedHealth = new Map<PlayerId, number>()
      const plannedEffects = new Map<PlayerId, StatusEffectState>()
      const damageSteps = dragonEvents.flatMap((event) => {
        if (event._tag !== 'PlayerDamaged') return []
        const damaged = [...players].flatMap(([player, presence]) => {
          if (presence.world !== worldId || Math.hypot(
            presence.at.x - dragonAt.x,
            presence.at.y - dragonAt.y,
            presence.at.z - dragonAt.z,
          ) > 6) return []
          const playerVitals = vitals.get(player)
          if (playerVitals === undefined) return []
          const health = plannedHealth.get(player) ?? playerVitals.health
          if (health <= 0) return []
          const currentEffects = plannedEffects.get(player) ?? statusEffects.get(player) ?? emptyStatusEffectState()
          const validatedEffects = Result.getOrThrow(Schema.decodeUnknownResult(ValidatedStatusEffectStateSchema)(currentEffects))
          const absorbed = absorbStatusEffectDamage(validatedEffects, event.amount * statusEffectModifiers(validatedEffects).damageTakenMultiplier)
          const effectsChanged = currentEffects.absorptionHealthPoints !== absorbed.state.absorptionHealthPoints
          if (effectsChanged) plannedEffects.set(player, absorbed.state)
          const nextHealth = Math.max(0, health - absorbed.damage)
          plannedHealth.set(player, nextHealth)
          return [{ player, playerVitals, health: nextHealth, died: nextHealth <= 0, effects: effectsChanged ? absorbed.state : undefined }]
        })
        return damaged.length === 0 ? [] : [damaged]
      })
      const nextEnderDragonRevision = revisionAfterSteps('ender-dragon', enderDragonRevision, dragonChanged ? 1 : 0)
      if (Result.isFailure(nextEnderDragonRevision)) return failStep(nextEnderDragonRevision.failure)
      const reserved = revisionAfter(damageSteps.length)
      if (Result.isFailure(reserved)) return failStep(reserved.failure)
      const dragonEffectFrames = Result.all(damageSteps.map((damaged, index) => Result.flatMap(revisionAfter(index + 1), (nextRevision) => Result.all(damaged.flatMap(({ player, effects }) => effects === undefined ? [] : [Result.flatMap(
        statusEffectsToWire(effects), (state) => encodeBrewing({ _tag: 'PlayerStatusEffectsDelta', world: worldId, revision: nextRevision, player, state }),
      )])))))
      if (Result.isFailure(dragonEffectFrames)) return failStep(dragonEffectFrames.failure)
      if (dragonChanged) {
        if (!sameDragonApartFromTimer(enderDragonState, advancedDragon)) enderDragonCommandFloor = nextEnderDragonRevision.success
        enderDragonState = advancedDragon
        enderDragonRevision = nextEnderDragonRevision.success
        stateChanged = true
        const dragonMessage = enderDragonSnapshot()
        postPersistenceSends.push(() => broadcastEnderDragon(dragonMessage))
      }
      for (const [index, damaged] of damageSteps.entries()) {
        for (const { player, playerVitals, health, effects } of damaged) {
          playerVitals.health = health
          if (effects !== undefined) statusEffects.set(player, effects)
        }
        // revisionAfter(damageSteps.length) succeeded above, and each damage step advances the revision once.
        Result.getOrThrow(advanceRevision())
        stateChanged = true
        for (const frame of dragonEffectFrames.success[index] ?? []) orderedDeltaSends.push(() => broadcastFrame(frame))
        queueDelta(...applyPlayerDeaths(damaged.filter((entry) => entry.died).map((entry) => entry.player), revision))
        for (const { player } of damaged) {
          const presence = players.get(player)
          if (presence !== undefined) queueDelta({ _tag: 'PlayerVitalsDelta', world: presence.world, revision, player, state: playerVitalsSnapshot(player) })
        }
      }
    }

    publish()
    return Result.succeed({ refusals })
  }

  const spawnEntity = (entity: AuthoritativeEntityState): Result.Result<boolean, MultiplayerServerCoreFailure> => {
    if (entities.has(entity.entityId)) return Result.succeed(false)
    const mobStates = validateEcosystemMobStates([entity])
    if (Result.isFailure(mobStates)) return Result.fail(mobStates.failure)
    const reserved = revisionAfter(1)
    if (Result.isFailure(reserved)) return Result.fail(reserved.failure)
    const spawned = writePositions([{ _tag: 'entity', entity }])
    if (Result.isFailure(spawned)) return Result.fail(spawned.failure)
    // revisionAfter(1) succeeded above, and writing the entity does not advance the revision.
    Result.getOrThrow(advanceRevision())
    notifyStateChanged()
    broadcast({ _tag: 'EntitySpawnDelta', world: worldId, revision, entity })
    return Result.succeed(true)
  }

  return Result.succeed({ connect, receive, disconnect, holdsPlayer, detachPlayer, prepareRealmTransfer: replicatedSnapshotFrame, acceptRealmTransfer, snapshot, applyHopperEvents, readHopperState, applyDispenserTrigger, applyDropperTrigger, applyRedstoneBlockState, isPoweredRailPowered, applyPoweredRailState, isLeverActive, readContainerSlots, readPistonCell, applyPistonPlan, tick, spawnEntity })
}
