// A stand-in for Orca's bundled CLI, for tests only. It records each call and answers in the
// shape the real CLI prints with --json: { id, ok: true, result } or { ok: false, error }.
import { appendFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const args = process.argv.slice(2)
if (process.env.FAKE_ORCA_LOG) {
  appendFileSync(process.env.FAKE_ORCA_LOG, `${JSON.stringify({ args, cwd: process.cwd(), electron: process.env.ELECTRON_RUN_AS_NODE ?? null })}\n`)
}
const ok = (result) => {
  console.log(JSON.stringify({ id: 'req-1', ok: true, result }, null, 2))
  process.exit(0)
}
const fail = (code, message, nextSteps) => {
  console.log(JSON.stringify({ id: 'req-1', ok: false, error: { code, message, data: { nextSteps } } }))
  process.exit(1)
}

if (!args.includes('--json')) fail('invalid_argument', 'tests always pass --json', [])
const flag = (name) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}
const cmd = args[0] === 'tab' || args[0] === 'dialog' ? `${args[0]} ${args[1]}` : args[0]

switch (cmd) {
  case 'tab current':
    ok({ browserPageId: 'page-1', url: 'http://localhost:3000/', title: 'Demo' })
  case 'tab list':
    ok({ tabs: [{ index: 0, browserPageId: 'page-1', url: 'http://localhost:3000/', title: 'Demo', active: true }] })
  case 'goto':
    ok({ url: flag('url'), title: 'Demo' })
  case 'snapshot':
    ok({
      browserPageId: 'page-1',
      url: 'http://localhost:3000/',
      title: 'Demo',
      snapshot: `- heading "Demo" [level=1]\n- textbox "Email" [ref=e1]\n- button "Sign in" [ref=e2]${args.includes('--interactive') ? ' (interactive)' : ''}`
    })
  case 'screenshot': {
    const path = join(tmpdir(), `fake-orca-shot-${process.pid}.png`)
    // 1x1 transparent PNG
    writeFileSync(path, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'))
    ok({ path, format: 'png', annotations: args.includes('--annotate') ? [{ number: 1, ref: 'e2', role: 'button', name: 'Sign in' }] : [] })
  }
  case 'click':
    if (flag('element') === '@e9') fail('stale_ref', 'Element @e9 is not on the page anymore.', ['Run snapshot again and use a new ref.'])
    ok({ clicked: flag('element') })
  case 'fill':
    ok({ filled: flag('element') })
  case 'keypress':
    ok({ pressed: flag('key') })
  case 'wait':
    ok({ matched: true })
  case 'eval':
    ok({ result: '42' })
  case 'console':
    ok({ messages: [{ level: 'error', text: 'boom' }] })
  default:
    fail('unknown_command', `fake orca does not know: ${cmd}`, [])
}
