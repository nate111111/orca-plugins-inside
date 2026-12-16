// Browser Tools MCP server: gives an agent T3-style browser tools on Orca's own browser pane.
//
// Orca starts one copy per agent, in the agent's workspace folder (plugin `mcpServers` command).
// Each tool runs one `orca <browser command> --json` from that folder, so the command acts on
// this workspace's browser tab, and the person watches it in Orca's pane.
//
// No dependencies: MCP over stdio is newline-delimited JSON-RPC 2.0, written here by hand,
// because Orca ignores node_modules in plugins.

import { execFile } from 'node:child_process'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const SERVER_NAME = 'intel-browser-tools'
const SERVER_VERSION = '0.1.0'
const TEXT_CAP = 20_000 // characters of text per tool result, as T3 caps its snapshot
const IMAGE_CAP = 4 * 1024 * 1024 // larger screenshots are returned as a path only
const DEFAULT_TIMEOUT_MS = 60_000

// ---------------------------------------------------------------------------
// Running the Orca CLI

/** Where the plugin worker said Orca's bundled CLI is. Tests point this elsewhere. */
function runtimeInfo() {
  const file =
    process.env.INTEL_BROWSER_TOOLS_RUNTIME ||
    join(homedir(), '.intel-browser-tools', 'runtime.json')
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

/** [program, leadingArgs, extraEnv] for one CLI call. */
function cliInvocation() {
  const info = runtimeInfo()
  if (info && info.orcaExe && info.cliEntry && existsSync(info.orcaExe) && existsSync(info.cliEntry)) {
    const env = { ELECTRON_RUN_AS_NODE: '1' }
    if (info.userData && !process.env.ORCA_USER_DATA_PATH) env.ORCA_USER_DATA_PATH = info.userData
    return [info.orcaExe, [info.cliEntry], env]
  }
  // Fallback: the `orca` command registered under Settings → General → Orca CLI.
  return [process.platform === 'linux' ? 'orca-ide' : 'orca', [], {}]
}

class CliError extends Error {
  constructor(message, details) {
    super(message)
    this.details = details
  }
}

/** Runs `orca <args> --json` in this process's folder (the agent's workspace) and returns `result`. */
export function runOrca(args, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const [program, lead, extraEnv] = cliInvocation()
  const env = { ...process.env, ...extraEnv }
  for (const key of Object.keys(env)) {
    // Mirror Orca's own launcher: these would change how its Node runs the CLI.
    if (['NODE_OPTIONS', 'NODE_REPL_EXTERNAL_MODULE'].includes(key.toUpperCase())) delete env[key]
  }
  return new Promise((resolve, reject) => {
    execFile(
      program,
      [...lead, ...args, '--json'],
      { cwd: process.cwd(), env, windowsHide: true, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) => {
        let data = null
        try {
          data = stdout ? JSON.parse(stdout) : null
        } catch {
          data = null
        }
        if (data && data.ok === true) return resolve(data.result)
        if (data && data.error) {
          const e = data.error
          const steps = e.data && Array.isArray(e.data.nextSteps) ? e.data.nextSteps : []
          return reject(new CliError(`${e.code || 'error'}: ${e.message || 'Orca refused the command.'}`, steps))
        }
        if (error && error.code === 'ENOENT') {
          return reject(
            new CliError(
              'Cannot find the Orca CLI. Open Orca with the Browser Tools plugin enabled (it records where the CLI is), or register the CLI in Settings → General → Orca CLI.',
              []
            )
          )
        }
        if (error && error.killed) return reject(new CliError(`Orca did not answer within ${timeoutMs / 1000} s.`, []))
        const text = (stderr || stdout || (error && error.message) || 'no output').toString().trim()
        reject(new CliError(`Orca command failed: ${text.slice(0, 2000)}`, []))
      }
    )
  })
}

// ---------------------------------------------------------------------------
// Helpers

const ws = ['--worktree', 'active'] // the workspace that holds this folder: the agent's own

/** Accepts "@e3", "e3" or a CSS selector / xpath. */
function element(ref) {
  if (typeof ref !== 'string' || !ref.trim()) throw new CliError('`ref` is required for this action.', [])
  const r = ref.trim()
  if (/^e\d+$/.test(r)) return `@${r}`
  return r
}

function expect(args) {
  return args.expectUrl ? ['--expect-url', String(args.expectUrl)] : []
}

function capText(text) {
  if (text.length <= TEXT_CAP) return text
  return `${text.slice(0, TEXT_CAP)}\n… [cut at ${TEXT_CAP} characters. Narrow it with selector, interactive=true or delta=true.]`
}

function asText(value) {
  return capText(typeof value === 'string' ? value : JSON.stringify(value, null, 2))
}

function snapshotText(result) {
  const head = [`page: ${result.browserPageId ?? '?'}`]
  const where = [result.title, result.url].filter(Boolean).join(' — ')
  if (where) head.push(where)
  const s = result.snapshot
  let body
  if (typeof s === 'string') body = s
  else if (s && typeof s.tree === 'string') body = `revision ${s.revision ?? '?'}\n${s.tree}`
  else if (s && Array.isArray(s.changes)) body = JSON.stringify(s, null, 2)
  else body = JSON.stringify(s ?? result, null, 2)
  const fallback = result.domFallback ? `\n\n${result.domFallback}` : ''
  return capText(`${head.join('\n')}\n${body}${fallback}`)
}

function imageContent(result) {
  const out = []
  if (result && result.changed === false) return [{ type: 'text', text: 'Page unchanged since the last capture.' }]
  const path = result && result.path
  const legend = (result && result.annotations ? result.annotations : []).map(
    (a) => `[${a.number}] @${a.ref} ${a.role}${a.name && a.name.trim() ? ` "${a.name.trim()}"` : ''}`
  )
  if (path && existsSync(path) && statSync(path).size <= IMAGE_CAP) {
    const mimeType = /\.jpe?g$/i.test(path) ? 'image/jpeg' : 'image/png'
    out.push({ type: 'image', data: readFileSync(path).toString('base64'), mimeType })
  }
  out.push({
    type: 'text',
    text: [path ? `Saved to ${path}` : 'No file returned.', ...legend].join('\n')
  })
  return out
}

const ok = (text) => ({ content: [{ type: 'text', text }] })

// ---------------------------------------------------------------------------
// Tools (names and wording follow T3 Code's preview tools, MIT, adapted to Orca's CLI)

const ACT_ACTIONS = [
  'click', 'dblclick', 'hover', 'focus', 'clear', 'check', 'uncheck',
  'fill', 'select', 'type', 'press', 'scroll', 'scrollintoview'
]

export const TOOLS = [
  {
    name: 'browser_status',
    description:
      "Report this workspace's browser: the current tab (URL, title) and all its tabs. Start here. No tab yet: use browser_navigate with newTab=true.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { title: 'Get browser status', readOnlyHint: true },
    async run() {
      const [current, list] = await Promise.allSettled([
        runOrca(['tab', 'current', ...ws]),
        runOrca(['tab', 'list', ...ws])
      ])
      return ok(
        asText({
          current: current.status === 'fulfilled' ? current.value : `none (${current.reason.message})`,
          tabs: list.status === 'fulfilled' ? list.value : `unavailable (${list.reason.message})`
        })
      )
    }
  },
  {
    name: 'browser_navigate',
    description:
      'Open a URL in the browser pane, or go back, forward or reload. Pass `url`, or `action`. `newTab=true` opens the URL in a new tab instead of the current one. Waits for the page to load.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Address to open, such as http://localhost:3000 or a file:// path.' },
        action: { type: 'string', enum: ['back', 'forward', 'reload'] },
        newTab: { type: 'boolean', description: 'Open url in a new tab. Default false.' }
      },
      additionalProperties: false
    },
    annotations: { title: 'Navigate browser', openWorldHint: true },
    async run(a) {
      if (a.url && a.action) throw new CliError('Give `url` or `action`, not both.', [])
      if (a.action) return ok(asText(await runOrca([a.action, ...ws])))
      if (!a.url) throw new CliError('Give `url` or `action`.', [])
      if (a.newTab) return ok(asText(await runOrca(['tab', 'create', '--url', a.url, ...ws])))
      return ok(asText(await runOrca(['goto', '--url', a.url, ...ws], 90_000)))
    }
  },
  {
    name: 'browser_snapshot',
    description:
      'Read the page: URL, title and the accessibility tree with element refs such as @e3. Use a ref in browser_act. Refs die on navigation and after a new snapshot: snapshot again after any action that changes the page. `interactive=true` lists only controls and links; `delta=true` returns only what changed since the last delta snapshot; `selector` narrows to one part. `includeImage=true` adds a screenshot with numbered labels; use it only when you need to see the page. Text is cut at 20,000 characters.',
    inputSchema: {
      type: 'object',
      properties: {
        interactive: { type: 'boolean' },
        delta: { type: 'boolean' },
        selector: { type: 'string', description: 'CSS selector to narrow the tree.' },
        depth: { type: 'integer', minimum: 1 },
        includeImage: { type: 'boolean', description: 'Default false.' }
      },
      additionalProperties: false
    },
    annotations: { title: 'Inspect browser page', readOnlyHint: true },
    async run(a) {
      const args = ['snapshot', ...ws]
      if (a.interactive) args.push('--interactive')
      if (a.delta) args.push('--delta')
      if (a.selector) args.push('--selector', a.selector)
      if (a.depth) args.push('--depth', String(a.depth))
      const content = [{ type: 'text', text: snapshotText(await runOrca(args)) }]
      if (a.includeImage) content.push(...imageContent(await runOrca(['screenshot', '--annotate', ...ws])))
      return { content }
    }
  },
  {
    name: 'browser_act',
    description:
      "Act on the page. Target an element with `ref` from browser_snapshot (such as @e3), or a CSS selector. click, dblclick, hover, focus, clear, check, uncheck, scrollintoview: need `ref`. fill: `ref` + `value` (replaces the field's text). select: `ref` + `value` (an option of a native <select>; for a custom dropdown, click it open, then click the option). type: `text` typed into the focused element. press: one `key`, such as Enter or Tab, to the focused element. scroll: `direction` up or down, optional `amount` in pixels. `expectUrl` refuses the action if the page is no longer at that URL. Snapshot again afterwards: refs change.",
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ACT_ACTIONS },
        ref: { type: 'string', description: 'Element ref such as @e3, or a CSS selector.' },
        value: { type: 'string' },
        text: { type: 'string' },
        key: { type: 'string' },
        direction: { type: 'string', enum: ['up', 'down'] },
        amount: { type: 'integer', minimum: 1 },
        expectUrl: { type: 'string' }
      },
      required: ['action'],
      additionalProperties: false
    },
    annotations: { title: 'Act in browser page', destructiveHint: true, openWorldHint: true },
    async run(a) {
      const x = expect(a)
      switch (a.action) {
        case 'click': case 'dblclick': case 'hover': case 'focus': case 'clear':
        case 'check': case 'uncheck': case 'scrollintoview':
          return ok(asText(await runOrca([a.action, '--element', element(a.ref), ...x, ...ws])))
        case 'fill':
        case 'select':
          if (typeof a.value !== 'string') throw new CliError(`${a.action} needs \`value\`.`, [])
          return ok(asText(await runOrca([a.action, '--element', element(a.ref), '--value', a.value, ...x, ...ws])))
        case 'type':
          if (typeof a.text !== 'string') throw new CliError('type needs `text`.', [])
          return ok(asText(await runOrca(['type', '--input', a.text, ...x, ...ws])))
        case 'press':
          if (!a.key) throw new CliError('press needs `key`.', [])
          return ok(asText(await runOrca(['keypress', '--key', a.key, ...x, ...ws])))
        case 'scroll': {
          const args = ['scroll', '--direction', a.direction || 'down', ...ws]
          if (a.amount) args.push('--amount', String(a.amount))
          return ok(asText(await runOrca(args)))
        }
        default:
          throw new CliError(`Unknown action ${a.action}. Use one of: ${ACT_ACTIONS.join(', ')}.`, [])
      }
    }
  },
  {
    name: 'browser_screenshot',
    description:
      'See the page as an image. `annotate=true` draws numbered labels on elements and lists their refs. `fullPage=true` captures the whole scrollable page. Use it only when you need to see the page; browser_snapshot is cheaper.',
    inputSchema: {
      type: 'object',
      properties: { annotate: { type: 'boolean' }, fullPage: { type: 'boolean' } },
      additionalProperties: false
    },
    annotations: { title: 'Screenshot browser page', readOnlyHint: true },
    async run(a) {
      const args = a.fullPage ? ['full-screenshot', ...ws] : ['screenshot', ...ws]
      if (a.annotate && !a.fullPage) args.push('--annotate')
      return { content: imageContent(await runOrca(args)) }
    }
  },
  {
    name: 'browser_wait_for',
    description:
      'Wait until the page shows `text`, has an element matching `selector`, reaches a `url`, or a `load` state (load, domcontentloaded, networkidle). `timeoutMs` defaults to Orca\'s own.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        selector: { type: 'string' },
        url: { type: 'string' },
        load: { type: 'string', enum: ['load', 'domcontentloaded', 'networkidle'] },
        timeoutMs: { type: 'integer', minimum: 1 }
      },
      additionalProperties: false
    },
    annotations: { title: 'Wait for page condition', readOnlyHint: true },
    async run(a) {
      const args = ['wait', ...ws]
      for (const k of ['text', 'selector', 'url', 'load']) if (a[k]) args.push(`--${k}`, a[k])
      if (args.length === 3) throw new CliError('Give at least one of text, selector, url or load.', [])
      if (a.timeoutMs) args.push('--timeout', String(a.timeoutMs))
      return ok(asText(await runOrca(args, (a.timeoutMs || 30_000) + 15_000)))
    }
  },
  {
    name: 'browser_evaluate',
    description:
      'Run a JavaScript expression in the page and return its value. It can change the page. Use browser_snapshot to read the page; use this for what the snapshot cannot show.',
    inputSchema: {
      type: 'object',
      properties: { expression: { type: 'string' } },
      required: ['expression'],
      additionalProperties: false
    },
    annotations: { title: 'Evaluate JavaScript in page', destructiveHint: true },
    async run(a) {
      return ok(asText(await runOrca(['eval', '--expression', a.expression, ...ws])))
    }
  },
  {
    name: 'browser_tabs',
    description: "List, switch, open or close this workspace's browser tabs. switch and close take `index` from list.",
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'switch', 'create', 'close'] },
        index: { type: 'integer', minimum: 0 },
        url: { type: 'string' }
      },
      required: ['action'],
      additionalProperties: false
    },
    annotations: { title: 'Manage browser tabs' },
    async run(a) {
      const args = ['tab', a.action, ...ws]
      if (a.index !== undefined) args.push('--index', String(a.index))
      if (a.url) args.push('--url', a.url)
      return ok(asText(await runOrca(args)))
    }
  },
  {
    name: 'browser_logs',
    description: "Read the page's recent console messages or network requests. Useful after an action fails.",
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['console', 'network'] },
        limit: { type: 'integer', minimum: 1, maximum: 500 }
      },
      required: ['kind'],
      additionalProperties: false
    },
    annotations: { title: 'Read browser logs', readOnlyHint: true },
    async run(a) {
      return ok(asText(await runOrca([a.kind, '--limit', String(a.limit || 50), ...ws])))
    }
  },
  {
    name: 'browser_dialog',
    description: 'Answer a JavaScript dialog (alert, confirm, prompt) blocking the page. `text` answers a prompt.',
    inputSchema: {
      type: 'object',
      properties: { action: { type: 'string', enum: ['accept', 'dismiss'] }, text: { type: 'string' } },
      required: ['action'],
      additionalProperties: false
    },
    annotations: { title: 'Resolve browser dialog' },
    async run(a) {
      const args = ['dialog', a.action, ...ws]
      if (a.action === 'accept' && typeof a.text === 'string') args.push('--text', a.text)
      return ok(asText(await runOrca(args)))
    }
  }
]

const INSTRUCTIONS =
  "Browser tools for Orca's built-in browser pane in this workspace. The person sees every action in the pane. " +
  'Loop: browser_status → browser_navigate → browser_snapshot → browser_act → browser_snapshot. ' +
  'Refs like @e3 come from the latest snapshot only. Use screenshots only when you need to see the page. ' +
  'Do not sign in, submit forms or change data unless the person asked for it.'

// ---------------------------------------------------------------------------
// MCP over stdio

const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05']

export async function handle(message) {
  const { id, method, params } = message
  if (method === 'initialize') {
    const asked = params && params.protocolVersion
    return {
      protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      instructions: INSTRUCTIONS
    }
  }
  if (method === 'ping') return {}
  if (method === 'tools/list') {
    return { tools: TOOLS.map(({ run, ...t }) => t) }
  }
  if (method === 'tools/call') {
    const tool = TOOLS.find((t) => t.name === (params && params.name))
    if (!tool) throw Object.assign(new Error(`Unknown tool: ${params && params.name}`), { rpcCode: -32602 })
    try {
      return await tool.run((params && params.arguments) || {})
    } catch (error) {
      const steps = error.details && error.details.length ? `\nNext steps:\n- ${error.details.join('\n- ')}` : ''
      return { content: [{ type: 'text', text: `${error.message}${steps}` }], isError: true }
    }
  }
  if (id === undefined) return undefined // a notification
  throw Object.assign(new Error(`Method not found: ${method}`), { rpcCode: -32601 })
}

function send(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`)
}

export function serve() {
  let buffer = ''
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', (chunk) => {
    buffer += chunk
    let nl
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim()
      buffer = buffer.slice(nl + 1)
      if (!line) continue
      let message
      try {
        message = JSON.parse(line)
      } catch {
        send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })
        continue
      }
      Promise.resolve()
        .then(() => handle(message))
        .then((result) => {
          if (message.id !== undefined && result !== undefined) send({ jsonrpc: '2.0', id: message.id, result })
        })
        .catch((error) => {
          if (message.id !== undefined)
            send({ jsonrpc: '2.0', id: message.id, error: { code: error.rpcCode || -32603, message: error.message } })
        })
    }
  })
  process.stdin.on('end', () => process.exit(0))
}

if (!process.env.INTEL_BROWSER_TOOLS_NO_SERVE) serve()
