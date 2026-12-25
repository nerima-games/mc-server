---
"@nerima-games/mc-server": patch
---

A dead player now stays dead until they respawn. The status-effect step raised every player's health to at least 1, the floor that keeps poison from killing, so a player at 0 health came back with 1 on the next tick.

A player who disconnects in the Nether or the End now rejoins there, with the health, items and position they left with. Joining always used the overworld, which gave them full health and an empty inventory. Claiming a player saved only in the Nether or the End without a reconnect token now needs the legacy registration secret, as it already did for one saved in the overworld.

Only a dead player can respawn now. A living player who sent the command used to be healed to full and moved to the spawn point.
