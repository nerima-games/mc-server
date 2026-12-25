---
"@nerima-games/mc-server": patch
---

Stop sending an accepted `PlayerMove` back to the player who sent it. The web client treats every `PlayerMove` for its own player as a correction, so the echo pulled a walking player back to where they had been one round trip earlier. Other players still receive accepted moves, and the mover still receives corrections and the positions set by joining, respawning, and ender pearls.
