---
"@nerima-games/mc-server": patch
---

Commands are no longer rejected as `stale-revision` because a timer moved while they were in flight. A brewing stand, a burning furnace, a status effect, a moving mob, a primed TNT, natural healing, another player's walking, or the ender dragon's flight advanced the revision on every tick, so a command needed a round trip under 50 ms to match it. The server now accepts any revision since the last change that a command can depend on: items, block and slot contents, effects starting or ending, damage, deaths, and entities appearing or disappearing. The wire format, the state file, and the broadcast revisions are unchanged.
