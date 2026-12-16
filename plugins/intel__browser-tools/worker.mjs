// Browser Tools worker. Runs inside Orca (process.execPath is Orca's own program), so it can
// find Orca's bundled CLI. Before each agent starts, it copies server.mjs and a runtime.json
// (where the CLI is) to ~/.intel-browser-tools/, where the manifest's MCP command loads them.
//
// Why copy: a plugin's MCP `command` cannot name a file in the plugin's own folder, and an
// HTTP server would not know which workspace is calling. A command server runs per agent,
// in the agent's workspace, which is what `orca <browser command>` needs.

import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const TARGET_DIR = path.join(homedir(), '.intel-browser-tools')

/** Orca's bundled CLI entry, searched upward from Orca's program (approach from Commit Review, MIT). */
export function findCli(execPath = process.execPath, exists = existsSync) {
  let dir = path.dirname(execPath)
  while (true) {
    for (const resources of ['Resources', 'resources']) {
      const entry = path.join(dir, resources, 'app.asar.unpacked', 'out', 'cli', 'index.js')
      if (exists(entry)) return entry
    }
    const parent = path.dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
}

/** The Orca profile this plugin is installed in: <userData>/plugins/<key>/<hash>/. */
function userDataPath() {
  const hashDir = HERE
  const pluginsDir = path.dirname(path.dirname(hashDir))
  if (/^[a-f0-9]{64}$/.test(path.basename(hashDir)) && path.basename(pluginsDir) === 'plugins') {
    return path.dirname(pluginsDir)
  }
  return process.env.ORCA_USER_DATA_PATH || null
}

function writeIfChanged(file, text) {
  if (existsSync(file) && readFileSync(file, 'utf8') === text) return false
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, text)
  renameSync(tmp, file) // atomic, so an agent starting now never loads half a file
  return true
}

export function install(log = () => {}) {
  mkdirSync(TARGET_DIR, { recursive: true })
  const server = readFileSync(path.join(HERE, 'server.mjs'), 'utf8')
  const changedServer = writeIfChanged(path.join(TARGET_DIR, 'server.mjs'), server)
  const cliEntry = findCli()
  const runtime = {
    orcaExe: process.execPath,
    cliEntry,
    userData: userDataPath(),
    writtenBy: 'intel-browser-tools worker'
  }
  const changedRuntime = writeIfChanged(path.join(TARGET_DIR, 'runtime.json'), `${JSON.stringify(runtime, null, 2)}\n`)
  if (!cliEntry) log('Could not find Orca\'s bundled CLI; the server will fall back to the `orca` command on PATH.')
  if (changedServer || changedRuntime) log(`Installed the MCP server in ${TARGET_DIR}`)
  return { dir: TARGET_DIR, cliEntry }
}

export default async function activate(orca) {
  const log = (m) => {
    try {
      orca.log(m)
    } catch {}
  }
  try {
    install(log)
  } catch (error) {
    log(`Install failed: ${error.message}`)
  }

  // Runs before every agent Orca starts, so the server is in place before the agent's MCP client loads it.
  orca.hooks.on('agent.launch.before', (event, next) => {
    try {
      install(log)
    } catch (error) {
      log(`Install failed: ${error.message}`)
    }
    return next(event)
  })

  orca.commands.register('setup', () => {
    const { dir, cliEntry } = install(log)
    const lines = [
      `MCP server: ${path.join(dir, 'server.mjs')}`,
      `Orca CLI: ${cliEntry || 'not found (falls back to `orca` on PATH)'}`,
      '',
      'Agents get it as the MCP server "orca-browser" (Settings → MCP servers → From plugins).',
      'If an agent PC has no `node` on PATH, add a server by hand in Settings → MCP servers:',
      `  command: ${process.execPath}`,
      `  args: ${path.join(dir, 'server.mjs')}`,
      '  env: ELECTRON_RUN_AS_NODE=1'
    ]
    log(lines.join('\n'))
    return lines.join('\n')
  })
}

export function deactivate() {}
