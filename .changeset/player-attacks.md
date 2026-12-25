---
'@nerima-games/mc-server': patch
---

Players can attack each other: the server handles `PlayerAttackCommand`, checking reach and a 500 ms hurt immunity, and applies the held weapon, the target's armour and both players' enchantments.
