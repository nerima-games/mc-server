---
'@nerima-games/mc-server': patch
---

A player who reconnects with their current reconnect token now gets in while the server still holds their old connection. The server closes the old connection with code 1008 and reason `player id reconnected`. A missing, wrong or superseded token is refused as before.
