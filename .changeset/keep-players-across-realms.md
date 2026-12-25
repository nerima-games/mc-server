---
'@nerima-games/mc-server': patch
---

Respawning ends the status effects the player died with. A dead player can no longer enter a bed, and a sleeper who dies wakes and no longer counts toward the morning. A dead player can no longer attack a mob.

A blow between players wears the weapon that struck and every armour piece the target wears, Unbreaking included.

A player saved in two realms joins the realm they moved to last. Records the server does not use are kept in `<save file>.superseded-<hash>.json`. A crash while a player moves between realms no longer loses them.
