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

Import shared helpers from the `shared` subpath:

```ts
import { isValidAnvilName } from "@nerima-games/mc-server/shared"
```

Run `nix develop --command pnpm verify` for typecheck, lint, and tests. Run `nix develop --command pnpm package:verify` to build and inspect the package archive.

See [responsibility](docs/responsibility.md) and [public API](docs/public-api.md).
