# Realm persistence model

`formal/Realm.tla` models one player, three realm files, asynchronous writes, moves,
crashes, and recovery. A completed write is assumed to survive a crash. Power
loss before filesystem synchronization is outside this model.

`NeverLost` requires a durable player record at all times. `OneRealm` requires
one resolved realm after recovery. `LatestWins` requires recovery to select the
largest saved move sequence. `NoRollback` requires that sequence to be at least
the largest sequence written before the recovery.

The model records the pending and active write for each realm, the last requested
state, retained departure records, and the order of promise continuations. A
request starts a write immediately when its writer is idle. A completed write
can release retained records only after its injected promise resolves. The model
combines the filesystem rename and completion notification into one transition.
In production, the promise can resolve after the rename, so notifications for
different realms can arrive in a different order from the renames.

The checked-in graphs use two realms and smaller bounds than the main model.
One covers one move and one crash; the other covers two moves and no crashes.
The graph test
replays every recorded edge using `createRealmPersistence` and
`resolvePlayerRealms`, controlling the completion of each injected write. It
compares the disk, write calls, and recovery result with the model.

Run the model checks with `nix develop .#formal --command node scripts/formal/check.mjs`.
The check regenerates both graphs and compares them with the committed data. To
prepare updates, run `nix develop .#formal --command node scripts/formal/probe.mjs`
and review the generated files in `.reinloom/` before copying them to `formal/`.
Each broken configuration must fail with TLC exit code 12 and the corresponding
invariant name.
