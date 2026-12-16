// End-to-end tests without Orca: start the server the way Orca's manifest does (node -e loader),
// talk MCP to it over stdio as an agent would, and check the `orca` calls it makes.
// Run: node tests/run-tests.mjs
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const pluginDir = dirname(here)
const manifest = JSON.parse(readFileSync(join(pluginDir, 'orca-plugin.json'), 'utf8'))
const server = manifest.contributes.mcpServers[0]

// A fake home: the worker would have put server.mjs and runtime.json here.
const home = mkdtempSync(join(tmpdir(), 'ibt-home-'))
const workspace = mkdtempSync(join(tmpdir(), 'ibt-workspace-'))
const log = join(home, 'orca-calls.jsonl')
mkdirSync(join(home, '.intel-browser-tools'))
copyFileSync(join(pluginDir, 'server.mjs'), join(home, '.intel-browser-tools', 'server.mjs'))
writeFileSync(
  join(home, '.intel-browser-tools', 'runtime.json'),
  JSON.stringify({ orcaExe: process.execPath, cliEntry: join(here, 'fake-orca.mjs'), userData: null })
)

const child = spawn(server.command, server.args, {
  cwd: workspace,
  env: { ...process.env, HOME: home, USERPROFILE: home, FAKE_ORCA_LOG: log },
  stdio: ['pipe', 'pipe', 'pipe']
})
let stderr = ''
child.stderr.on('data', (d) => (stderr += d))

let buffer = ''
const waiting = new Map()
child.stdout.on('data', (d) => {
  buffer += d
  let nl
  while ((nl = buffer.indexOf('\n')) >= 0) {
    const msg = JSON.parse(buffer.slice(0, nl))
    buffer = buffer.slice(nl + 1)
    waiting.get(msg.id)?.(msg)
  }
})
let nextId = 1
function rpc(method, params) {
  const id = nextId++
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout on ${method}; stderr: ${stderr}`)), 15000)
    waiting.set(id, (m) => (clearTimeout(t), resolve(m)))
  })
}
const call = async (name, args = {}) => (await rpc('tools/call', { name, arguments: args })).result
const calls = () => readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
const lastCall = () => calls().at(-1)

let passed = 0
async function test(name, fn) {
  try {
    await fn()
    passed++
    console.log(`ok   ${name}`)
  } catch (error) {
    console.log(`FAIL ${name}\n     ${error.message}`)
    process.exitCode = 1
  }
}

await test('initialize answers with tools capability and instructions', async () => {
  const r = (await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })).result
  assert.equal(r.protocolVersion, '2025-06-18')
  assert.ok(r.capabilities.tools)
  assert.match(r.instructions, /browser_snapshot/)
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`)
})

await test('tools/list returns 10 tools with input schemas', async () => {
  const { tools } = (await rpc('tools/list', {})).result
  assert.equal(tools.length, 10)
  for (const t of tools) assert.equal(t.inputSchema.type, 'object')
  assert.deepEqual(tools.map((t) => t.name).slice(0, 4), ['browser_status', 'browser_navigate', 'browser_snapshot', 'browser_act'])
})

await test('navigate runs `orca goto` in the agent workspace, through Orca in Node mode', async () => {
  const r = await call('browser_navigate', { url: 'http://localhost:3000' })
  assert.ok(!r.isError, JSON.stringify(r))
  const c = lastCall()
  assert.deepEqual(c.args, ['goto', '--url', 'http://localhost:3000', '--worktree', 'active', '--json'])
  assert.equal(c.cwd, workspace)
  assert.equal(c.electron, '1')
})

await test('snapshot returns page header and refs', async () => {
  const r = await call('browser_snapshot', { interactive: true })
  assert.match(r.content[0].text, /^page: page-1\nDemo — http:\/\/localhost:3000\//)
  assert.match(r.content[0].text, /\[ref=e2\] \(interactive\)/)
  assert.ok(lastCall().args.includes('--interactive'))
})

await test('snapshot with includeImage adds an annotated screenshot as an image', async () => {
  const r = await call('browser_snapshot', { includeImage: true })
  const img = r.content.find((c) => c.type === 'image')
  assert.ok(img, 'no image content')
  assert.equal(img.mimeType, 'image/png')
  assert.ok(Buffer.from(img.data, 'base64').length > 10)
  assert.match(r.content.at(-1).text, /\[1\] @e2 button "Sign in"/)
})

await test('act click accepts e2 and sends @e2', async () => {
  const r = await call('browser_act', { action: 'click', ref: 'e2' })
  assert.ok(!r.isError)
  assert.deepEqual(lastCall().args.slice(0, 3), ['click', '--element', '@e2'])
})

await test('act fill passes value; press maps to keypress', async () => {
  await call('browser_act', { action: 'fill', ref: '@e1', value: 'nate@example.com' })
  assert.deepEqual(lastCall().args.slice(0, 5), ['fill', '--element', '@e1', '--value', 'nate@example.com'])
  await call('browser_act', { action: 'press', key: 'Enter' })
  assert.deepEqual(lastCall().args.slice(0, 3), ['keypress', '--key', 'Enter'])
})

await test('a CLI refusal comes back as a tool error with next steps', async () => {
  const r = await call('browser_act', { action: 'click', ref: '@e9' })
  assert.equal(r.isError, true)
  assert.match(r.content[0].text, /stale_ref/)
  assert.match(r.content[0].text, /Run snapshot again/)
})

await test('missing arguments are refused before Orca is called', async () => {
  const before = calls().length
  const r = await call('browser_act', { action: 'fill', ref: '@e1' })
  assert.equal(r.isError, true)
  assert.equal(calls().length, before)
})

await test('wait, evaluate, logs and status map to the right commands', async () => {
  await call('browser_wait_for', { text: 'Welcome', timeoutMs: 5000 })
  assert.deepEqual(lastCall().args, ['wait', '--worktree', 'active', '--text', 'Welcome', '--timeout', '5000', '--json'])
  const e = await call('browser_evaluate', { expression: '6*7' })
  assert.match(e.content[0].text, /42/)
  await call('browser_logs', { kind: 'console', limit: 5 })
  assert.deepEqual(lastCall().args.slice(0, 3), ['console', '--limit', '5'])
  const s = await call('browser_status')
  assert.match(s.content[0].text, /page-1/)
})

await test('unknown tool is a JSON-RPC error', async () => {
  const r = await rpc('tools/call', { name: 'nope', arguments: {} })
  assert.equal(r.error.code, -32602)
})

child.stdin.end()

// Worker install, with a fake Orca layout: <dir>/Orca.exe and <dir>/resources/app.asar.unpacked/out/cli/index.js
await test('worker finds the bundled CLI next to Orca and writes runtime.json', async () => {
  const { findCli } = await import('../worker.mjs')
  const root = mkdtempSync(join(tmpdir(), 'ibt-orca-'))
  const entry = join(root, 'resources', 'app.asar.unpacked', 'out', 'cli', 'index.js')
  mkdirSync(dirname(entry), { recursive: true })
  writeFileSync(entry, '')
  assert.equal(findCli(join(root, 'Orca.exe')), entry)
  assert.equal(findCli(join(mkdtempSync(join(tmpdir(), 'ibt-none-')), 'Orca.exe')), null)
})

await test('loader explains a missing server instead of hanging', async () => {
  const empty = mkdtempSync(join(tmpdir(), 'ibt-empty-'))
  const r = await new Promise((resolve) => {
    const c = spawn(server.command, server.args, { env: { ...process.env, HOME: empty, USERPROFILE: empty } })
    let err = ''
    c.stderr.on('data', (d) => (err += d))
    c.on('exit', (code) => resolve({ code, err }))
  })
  assert.equal(r.code, 1)
  assert.match(r.err, /is missing/)
})

console.log(`\n${passed} passed${process.exitCode ? ', some failed' : ''}`)
