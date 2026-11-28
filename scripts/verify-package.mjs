import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { spawn, spawnSync } from "node:child_process"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { tmpdir } from "node:os"

const SUCCESS_EXIT_STATUS = 0
const START_TIMEOUT_MS = 20_000
const root = process.cwd()
const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8"))
const temporaryDirectory = mkdtempSync(join(tmpdir(), "mc-server-package-"))

const run = (command, args) => {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    timeout: 120_000
  })
  if (result.error || result.status !== SUCCESS_EXIT_STATUS) {
    const reason = result.error?.message ?? (result.stderr?.trim() || `exit status ${String(result.status)}`)
    throw new Error(`${command} ${args.join(" ")} failed: ${reason}`)
  }
  return result.stdout
}

try {
  const runtime = await import(pathToFileURL(join(root, "dist/src/index.js")).href)
  if (runtime.serverPackageName !== packageJson.name) {
    throw new Error("dist/src/index.js does not expose the package identifier")
  }

  const shared = await import("@nerima-games/mc-server/shared")
  if (typeof shared.isValidAnvilName !== "function") {
    throw new Error("the shared package subpath does not expose isValidAnvilName")
  }

  const server = await import(pathToFileURL(join(root, "dist/apps/multiplayer-server/main.js")).href)
  if (typeof server.startMultiplayerServer !== "function") {
    throw new Error("the server entry does not expose startMultiplayerServer")
  }

  const cliPath = join(root, packageJson.bin["mc-server"])
  const cliSource = readFileSync(cliPath, "utf8")
  if (!cliSource.startsWith("#!/usr/bin/env node\n")) {
    throw new Error("the mc-server bin entry is missing its Node shebang")
  }
  const invalidOptions = spawnSync(process.execPath, [cliPath, "--port=invalid"], { encoding: "utf8", timeout: 10_000 })
  if (
    invalidOptions.error ||
    invalidOptions.status === SUCCESS_EXIT_STATUS ||
    !invalidOptions.stderr.includes("port must be an integer")
  ) {
    throw new Error("the mc-server bin entry did not reject an invalid port")
  }

  const invalidStateFile = join(temporaryDirectory, "invalid state.json")
  writeFileSync(invalidStateFile, "{")
  const invalidState = spawnSync("pnpm", ["start", "--port=0"], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, MULTIPLAYER_STATE_FILE: invalidStateFile },
    shell: process.platform === "win32",
    timeout: START_TIMEOUT_MS
  })
  if (invalidState.error || invalidState.status === SUCCESS_EXIT_STATUS || !invalidState.stderr.includes("invalid multiplayer state JSON")) {
    throw new Error("the start script did not use the configured state file")
  }

  const start = spawn("pnpm", ["start", "--port=0"], {
    cwd: root,
    detached: process.platform !== "win32",
    env: { ...process.env, MULTIPLAYER_STATE_FILE: join(temporaryDirectory, "state file.json") },
    shell: process.platform === "win32",
    stdio: ["ignore", "pipe", "pipe"]
  })
  const startClosed = new Promise((resolve) => start.once("close", resolve))
  let startOutput = ""
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`start script did not start: ${startOutput}`)), START_TIMEOUT_MS)
      start.stdout.on("data", (chunk) => {
        startOutput += chunk.toString()
        if (startOutput.includes("multiplayer server listening on")) {
          clearTimeout(timer)
          resolve()
        }
      })
      start.stderr.on("data", (chunk) => { startOutput += chunk.toString() })
      start.once("error", (error) => { clearTimeout(timer); reject(error) })
      start.once("exit", (code) => { clearTimeout(timer); reject(new Error(`start script exited ${String(code)}: ${startOutput}`)) })
    })
  } finally {
    if (typeof start.pid === "number" && start.exitCode === null && start.signalCode === null) {
      if (process.platform === "win32") {
        spawnSync("taskkill", ["/pid", String(start.pid), "/t", "/f"])
      } else {
        process.kill(-start.pid, "SIGTERM")
      }
    }
    await startClosed
  }

  run("pnpm", ["pack", "--pack-destination", temporaryDirectory, "--silent"])
  const archiveName = readdirSync(temporaryDirectory).find((name) => name.endsWith(".tgz"))
  if (!archiveName) {
    throw new Error("pnpm pack produced no archive")
  }

  const archive = join(temporaryDirectory, archiveName)
  const entries = new Set(run("tar", ["-tzf", archive]).split("\n").filter(Boolean))
  for (const entry of [
    "package/dist/src/index.js",
    "package/dist/src/index.d.ts",
    "package/dist/apps/multiplayer-shared/index.js",
    "package/dist/apps/multiplayer-shared/index.d.ts",
    "package/dist/apps/multiplayer-server/main.js",
    "package/README.md",
    "package/LICENSE"
  ]) {
    if (!entries.has(entry)) {
      throw new Error(`package archive is missing ${entry}`)
    }
  }
  if ([...entries].some((entry) => entry.startsWith("package/src/"))) {
    throw new Error("package archive contains source files")
  }
  process.stdout.write(`verified ${packageJson.name} archive ${archiveName}\n`)
} finally {
  rmSync(temporaryDirectory, { force: true, recursive: true })
}
