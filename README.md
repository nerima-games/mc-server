# @nerima-games/mc-server

`@nerima-games/mc-server` provides the Node multiplayer server and the shared multiplayer API used by its hosts.

## Development from a checkout

Run these commands from the repository root to install dependencies and build the server:

```sh
nix develop --command pnpm install --frozen-lockfile
nix develop --command pnpm build
```

Start the built server with `nix develop --command node dist/apps/multiplayer-server/main.js`. It listens on `127.0.0.1:5182` by default. Set `--host` and `--port`, or the `MULTIPLAYER_HOST` and `MULTIPLAYER_PORT` environment variables, to change the address.

Run `nix develop --command pnpm start` after building, or use the package's `mc-server` executable, to start the same entry point.

The CLI saves state to the following default path:

- macOS: `~/Library/Application Support/mc-server/state.json`
- Windows: `%LOCALAPPDATA%/mc-server/state.json`, or `~/AppData/Local/mc-server/state.json` when `LOCALAPPDATA` is unset or empty
- Other platforms: `$XDG_STATE_HOME/mc-server/state.json` when `XDG_STATE_HOME` is an absolute path; otherwise `~/.local/state/mc-server/state.json`

`--state-file` overrides `MULTIPLAYER_STATE_FILE`, which overrides the default. Direct API callers can omit `stateFile` to keep state in memory.

The Nether and the End are saved next to this file, with `.nether` and `.end` appended to its name.

A player belongs to one realm. If more than one realm's save holds the same player at startup, the server uses the record from the realm they moved to last. Saves from 0.3.2 and earlier do not record the order of moves; for those, the server uses the overworld, then the Nether, then the End. Each record it does not use is first written to `<save file>.superseded-<hash>.json`, and its path is logged. The server never reads, changes, or deletes these files. To restore a record, stop the server and copy the player's entries from that file into the realm's save, and remove the player's entries from the other realms' saves.

Import shared helpers from the `shared` subpath:

```ts
import { isValidAnvilName } from "@nerima-games/mc-server/shared"
```

Run `nix develop --command pnpm verify` for typecheck, lint, and tests. Run `nix develop --command pnpm package:verify` to build and inspect the package archive.

See [responsibility](docs/responsibility.md) and [public API](docs/public-api.md).
