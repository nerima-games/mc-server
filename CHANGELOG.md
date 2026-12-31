# @nerima-games/mc-server

## 0.7.1

### Patch Changes

- Validate multiplayer player movement against stateful and compound block collision shapes.

- Update the WebSocket dependency to address security advisories.

- Update the WebSocket dependency to address security advisories.

## 0.7.0

### Minor Changes

- Validate enchanting table bookshelf counts against the server world and use item-specific offers.
  Protocol 15 requires clients and servers to update together.

### Patch Changes

- Reject block and fluid mutations and item pickup while the player is dead.

- Preserve enchanted books and their enchantments through multiplayer and saved state.

- Model delayed realm persistence notifications after durable writes.

## 0.6.1

### Patch Changes

- Preserve stored contents when block writes replace containers and furnaces, and prevent Wither explosions in other worlds from destroying local blocks.

- Notify clients when block writes destroy a brewing stand.

- Correct facility reach and synchronize item metadata after death or drinking.

- Require a nearby anvil or enchanting table for multiplayer commands.

- Prevent pistons from moving server-owned storage blocks.

- Keep levers and powered rails with position-dependent state immovable by pistons.

- Use the entry face for wither skull explosions against blocks.

## 0.6.0

### Minor Changes

- Apply blast resistance to server explosions and expose the block impact center for wither skulls.

## 0.5.1

### Patch Changes

- Broadcast player vitals when a player joins.

- Authenticate and bound sleep request tracking.

## 0.5.0

### Minor Changes

- Apply multiplayer absorption, resistance, and fire resistance using shared gameplay rules.
  Protocol 14 requires updating the client and server together.

### Patch Changes

- Validate server identifiers and preserve command retry behavior.

- Preserve persistence queue behavior while removing unsafe initialization assertions.

- Keep command results isolated by player and validate command identity before consulting stored results.

## 0.4.0

### Minor Changes

- Allow players to drink held potions without a brewing stand and synchronize the results. Upgrade clients and servers together to protocol 13; protocol 12 clients cannot connect.

### Patch Changes

- Align gameplay and terrain dependencies with the host. Generated terrain includes underground gravel and lava pools, updated river banks, and revised tree crowns.
- Resolve multiplayer arrow hits against mob body dimensions.
- Stop processing queued frames immediately when rejecting an invalid multiplayer protocol frame.
- 不正な接続要求の扱いを足す。

## 0.3.6

### Patch Changes

- A blow to a mob now deals and costs what it does in single player, read from the server's own copy of the hotbar slot the player struck with. An item a player threw can be picked up only 40 ticks later, by anyone, also across a server restart.

- Stop processing queued multiplayer frames as soon as the server rejects a handshake.

## 0.3.5

### Patch Changes

- Accept fractional positions where a player, a drop or a respawn stands, so that a rejoining player can sleep and an Eye of Ender can be thrown from between two block corners. Beds and changed blocks still need whole coordinates.

## 0.3.4

### Patch Changes

- Pin `@nerima-games/mc-physics` to `0.6.2`. `0.6.1`, which mc-server 0.3.3 pins, lets a body overlap a block.

## 0.3.3

### Patch Changes

- Respawning ends the status effects the player died with. A dead player can no longer enter a bed, and a sleeper who dies wakes and no longer counts toward the morning. A dead player can no longer attack a mob.
  
  A blow between players wears the weapon that struck and every armour piece the target wears, Unbreaking included.
  
  Items dropped on death keep the durability the player last saw. A tool repaired at an anvil, a fired bow and a used fishing rod dropped with an older value.
  
  A player saved in two realms joins the realm they moved to last. Records the server does not use are kept in `<save file>.superseded-<hash>.json`. A crash while a player moves between realms no longer loses them.

- Pin `@nerima-games/mx-multiplayer` to `0.19.0`, which adds `PlayerAttackCommand`.

- Pin `@nerima-games/mc-physics` to `0.6.1`. `mc-sim` and `mx-gameplay` still depend on `0.6.0`.

- Players can attack each other: the server handles `PlayerAttackCommand`, checking reach and a 500 ms hurt immunity, and applies the held weapon, the target's armour and both players' enchantments.

- A player who reconnects with their current reconnect token now gets in while the server still holds their old connection. The server closes the old connection with code 1008 and reason `player id reconnected`. A missing, wrong or superseded token is refused as before.

## 0.3.2

### Patch Changes

- Commands are no longer rejected as `stale-revision` because a timer moved while they were in flight. A brewing stand, a burning furnace, a status effect, a moving mob, a primed TNT, natural healing, another player's walking, or the ender dragon's flight advanced the revision on every tick, so a command needed a round trip under 50 ms to match it. The server now accepts any revision since the last change that a command can depend on: items, block and slot contents, effects starting or ending, damage, deaths, and entities appearing or disappearing. The wire format, the state file, and the broadcast revisions are unchanged.

- Movement now collides with each block's registry `collisionShape` instead of treating every block except water and portals as a full cube. Players can walk through plants, torches, ladders, rails, and lava, and can stand on slabs and pressure plates, as the client already allows. Vehicles pass through blocks without a collision shape, and arrows and endermen follow the registry's `passable` flag, so an arrow no longer stops at tall grass or lava.

- A dead player now stays dead until they respawn. The status-effect step raised every player's health to at least 1, the floor that keeps poison from killing, so a player at 0 health came back with 1 on the next tick.
  
  A player who disconnects in the Nether or the End now rejoins there, with the health, items and position they left with. Joining always used the overworld, which gave them full health and an empty inventory. Claiming a player saved only in the Nether or the End without a reconnect token now needs the legacy registration secret, as it already did for one saved in the overworld.
  
  Only a dead player can respawn now. A living player who sent the command used to be healed to full and moved to the spawn point.

- Stop sending an accepted `PlayerMove` back to the player who sent it. The web client treats every `PlayerMove` for its own player as a correction, so the echo pulled a walking player back to where they had been one round trip earlier. Other players still receive accepted moves, and the mover still receives corrections and the positions set by joining, respawning, and ender pearls.

## 0.3.1

### Patch Changes

- Update `ws` from 8.22.0 to 8.23.1 for GHSA-37g9-w4hg-h9qr: automatic pong responses were unbounded, so a peer could exhaust the process memory.

- Eating now takes the food from the player's selected slot instead of the first slot holding it. An eat command for a food the selected slot does not hold is rejected with `insufficient-items`.

- Clear an unfinished bow draw when a player leaves.

- Send the world seed to clients when they join.

- Persist CLI state to an OS-specific default path and add a start script.

- A skipped night now wakes players at sunrise (tick 0). It advanced the clock to tick 6000, which is noon.

- A world without a saved time now starts at sunrise (tick 0) instead of noon.

## 0.3.0

### Minor Changes

- Use mc-sim ContainerStorageService as the container authority and HopperService for hopper transfers and cooldowns. Transfer block and container changes in one coordinator commit, then broadcast protocol 11 container projections. Hoppers without saved block state face down and start enabled; explicit states are preserved.
  
  Write format 2 state files with LegacyItemStackSchema and migrate format 1 saves on load. Preserve container item components and durability across transfers and restarts, including durability tracked in player inventory tables. Store container IDs by dimension while retaining world-scoped client IDs. Reject unknown kernel items in format 1 saves at startup. Log persistence failures immediately and stop the runtime.
  
  Protocol 11 inventories and item drops cannot represent nondefault item components. For containers loaded from externally authored format 2 saves containing such items, breaking the block is rejected and reported to the sender. Dispenser and dropper activations stop at the first occupied slot when its components cannot be represented, logging each refusal.
  
  Moving a container with a piston or destroying it in an explosion removes its contents without item drops.
  
  Remove the core applyHopperTransfer method. Core initialization now requires full-capacity canonical containers with dimension-based IDs; legacy migration belongs to the state-file loader. State-file writes return typed failures when items cannot be encoded or container IDs do not match the dimension.

- Use mx-multiplayer 0.18.0 protocol 12 for brewing commands and deltas. Remove the brewing codec exports from `@nerima-games/mc-server/shared`; consumers must import brewing messages from mx-multiplayer. Protocol versions must match exactly.
  
  Simulate three indexed bottles with mc-sim brewing rules. Drink potions from player inventory slots and return glass bottles. Reject brewing inserts from named or enchanted inventory slots. Preserve furnace station and total burn ticks in snapshots and deltas. Legacy saves restore station as furnace and total burn ticks as the saved remaining burn ticks.
  
  Write format 3 saves and migrate formats 1 and 2 on load. Complete in-progress legacy brewing immediately in bottle slot 0. Legacy brewing already consumed its ingredient and one fuel unit when it started; completing the recorded output avoids consuming them again and forgives the remaining brewing time.
  
  Match the single-player fuel migration: retain up to 20 fuel charges and convert excess fuel units to blaze powder with ceil(excess / 20). The legacy model credited one unit per consumed blaze powder. If conversion would produce more than 64 powder, fail the entire save load with a typed error and leave the original file unchanged. Preserve file paths and filesystem error codes when a save cannot be loaded.
  
  Keep hidden status effects in authoritative state and saves; send only visible effect fields to clients, including an effect resumed during the same tick. Validate the entire effect state, including hidden effects, when restoring state or transferring a player. Supported visible types are poison, regeneration, speed, hunger and nausea; reject other visible types.

- Add a WorldWritePort adapter backed by WorldCommitCoordinator and wire a separate coordinator to each server core and its ChunkStore.
  
  Reject server startup with WorldWriteInitializationFailure when the world identifier is empty.
  
  Fail mismatched world or dimension batches with Effect.die before commit, leaving ChunkStores unchanged.

- Route server block writes through WorldCommitCoordinator. Replace echoed BlockPlace and BlockBreak messages with ReplicatedWorldDelta, and send ReplicatedWorldSnapshot on join, resync, and realm transfer.
  
  Reject edits outside 0 <= y < CHUNK_HEIGHT. Explosions now change blocks only in loaded chunks. Explosions within one entity or wither step share one batch, so world revision advances once per batch.
  
  Preserve committed edits and block states across chunk reloads and server saves using an optional block state field in format 1 saves.
  
  Discard and log block-write batches that fail with a typed error, then continue the remaining tick steps. Log tick defects and continue processing subsequent ticks.

### Patch Changes

- Separate saved-state diagnostic fieldPath from filesystem filePath and retain actual errno codes. Report invalid realm-transfer state with RealmTransferStateFailure instead of a saved-file error.
  
  Reuse the validated status-effect wire projection while retaining authoritative hidden effects. Sequence placement and break encoding before mutation without dedicated empty-stand rejection branches. Document the pinned single-player fuel and ingredient acceptance rules.

## 0.2.0

### Minor Changes

- Move the server and shared modules to Effect 4 and update their published dependencies.

- Move passive mobs on the server, and refuse to start on saves that made every server tick fail.
  
  - Passive mobs such as cows now walk, using mx-gameplay 0.12.0's movement planner, and treat blocks players placed as terrain. Their movement is not saved, so after a restart they start at rest.
  - Startup fails, and logs the failure tag, when the save holds a block name the block registry lacks (`BlockOverrideNotInRegistry`), a furnace the smelting rules reject (`SavedFurnaceInvalid`), a Wither skull outside mc-sim's projectile rules (`WitherSkullOutsideProjectileRules`), a position outside addressable cells (`PositionOutsideAddressableCells`), or a mob state mx-gameplay cannot repair (`MobStateRepairFailure`). Such a save used to load and then fail the same step on every tick.

- Rebuild the `./shared` sleep adapter on mx-multiplayer 0.17 intents and mx-gameplay sleep rules.
  
  The sleep wire JSON keeps its shape, except that `cooldown-active` is no longer a sleep rejection reason. The adapter never produces it: none of the public APIs of mx-gameplay 0.11.0, mc-kernel, or mc-sim has a matching rule, and the server does not reproduce the old mx-multiplayer rule (ruling R-U6a3-1 C). `decodeSleepWireMessage` now rejects a result that carries it. TypeScript clients see these type changes:
  
  - `SleepCommand` is now declared by this package and keeps `clientTick`. It is no longer derived from mx-multiplayer's `SurvivalCommand`.
  - `SleepRejectionReason` and `SleepCommandResult` are new. `SleepWireMessage` carries `SleepCommandResult` in `SleepCommandResult` messages, `SleepClientState.rejection` holds it, and `applySleepCommandResult` takes it. Before, all three used mx-multiplayer's `SurvivalCommandResult`, which no longer carries `revision` or `events`.
  - `SleepAuthority` is created with `SleepAuthority.make(snapshot, options)`, which returns a `Result`. `options` is the new `SleepAuthorityOptions`, which takes a `sleepRatio` from the new `sleepRatio(percentage)` parser, an optional `reach` (default: mx-gameplay's `DEFAULT_BLOCK_REACH`), and the `validateSleep` callback. `execute` now also takes a `SleepIntentContext`, and `addActor` accepts only awake actors (`SleepAwakeActor`).

## 0.1.0

### Minor Changes

- Add the multiplayer server runtime and public shared module entry point.
