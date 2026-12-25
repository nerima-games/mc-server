---
"@nerima-games/mc-server": patch
---

Movement now collides with each block's registry `collisionShape` instead of treating every block except water and portals as a full cube. Players can walk through plants, torches, ladders, rails, and lava, and can stand on slabs and pressure plates, as the client already allows. Vehicles pass through blocks without a collision shape, and arrows and endermen follow the registry's `passable` flag, so an arrow no longer stops at tall grass or lava.
