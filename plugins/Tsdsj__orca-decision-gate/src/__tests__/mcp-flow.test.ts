import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import * as os from 'node:os'
import * as path from 'node:path'
import type { JsonValue } from 'orca/host'
import { assert, describe, mockHost, mountWorker, test } from 'orca/testing'
import * as workerMain from '../worker.ts'

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer(() => {})
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      const port = addr && typeof addr === 'object' ? addr.port : 0
      srv.close((err) => {
        if (err) reject(err)
        else resolve(port)
      })
    })
    srv.on('error', reject)
  })
}

async function mcpPost(
  port: number,
  body: unknown,
  extraHeaders: Record<string, string> = {}
): Promise<{ status: number; headers: Headers; json: Record<string, unknown> | null }> {
  const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...extraHeaders
    },
    body: JSON.stringify(body)
  })
  const text = await res.text()
  return {
    status: res.status,
    headers: res.headers,
    json: text ? (JSON.parse(text) as Record<string, unknown>) : null
  }
}

async function callMcpTool(
  port: number,
  name: string,
  args: Record<string, unknown>,
  id = 1
): Promise<Record<string, unknown>> {
  const { status, json } = await mcpPost(port, {
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: { name, arguments: args }
  })
  assert.equal(status, 200)
  assert.ok(json && !json.error, `Unexpected JSON-RPC error: ${JSON.stringify(json)}`)
  const result = json.result as {
    content: { type: string; text: string }[]
    structuredContent?: Record<string, unknown>
    isError?: boolean
  }
  const parsed = JSON.parse(result.content[0].text) as Record<string, unknown>
  assert.deepEqual(result.structuredContent, parsed)
  return parsed
}

describe('Decision Gate MCP + Worker integration', () => {
  test('performs MCP initialize, tools/list, health check, and rejects non-loopback Origin', async () => {
    const port = await getFreePort()
    const host = mockHost({
      settings: { mcpPort: port, notifyOnDecision: false },
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'workspace.readContext': null
      }
    })
    const worker = await mountWorker(workerMain, { host })

    try {
      // Health check
      const healthRes = await fetch(`http://127.0.0.1:${port}/health`)
      assert.equal(healthRes.status, 200)
      const healthJson = (await healthRes.json()) as { ok: boolean; server: string }
      assert.equal(healthJson.ok, true)
      assert.equal(healthJson.server, 'decision-gate')

      // Initialize handshake
      const init = await mcpPost(port, {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-agent', version: '1.0.0' }
        }
      })
      assert.equal(init.status, 200)
      const sessionId = init.headers.get('mcp-session-id')
      assert.ok(sessionId && sessionId.length > 8, 'Should issue Mcp-Session-Id header')

      // Notification returns 202
      const notif = await mcpPost(
        port,
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        { 'mcp-session-id': sessionId }
      )
      assert.equal(notif.status, 202)

      // List tools
      const list = await mcpPost(
        port,
        { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
        { 'mcp-session-id': sessionId }
      )
      assert.equal(list.status, 200)
      const tools = ((list.json?.result as { tools: { name: string }[] })?.tools ?? []).map((t) => t.name)
      assert.deepEqual(tools, ['ask_decision', 'wait_decision', 'get_decision', 'list_decisions'])

      // Cross-origin request is blocked
      const evil = await mcpPost(
        port,
        { jsonrpc: '2.0', id: 3, method: 'tools/list', params: {} },
        { origin: 'https://evil.example.com' }
      )
      assert.equal(evil.status, 403)
      assert.deepEqual(worker.refusals, [])
    } finally {
      await worker.deactivate()
    }
  })

  test('handles 3 concurrent multi-agent ask_decision calls -> panel approval -> structured JSON return', async () => {
    const port = await getFreePort()
    const tempDir = await mkdtemp(path.join(os.tmpdir(), 'dg-ws-'))

    const host = mockHost({
      settings: {
        mcpPort: port,
        defaultWaitSeconds: 15,
        maxWaitSeconds: 60,
        notifyOnDecision: true,
        autoExportAdrPath: '.orca/decisions.md'
      },
      results: {
        'workspace.list': {
          workspaces: [
            {
              id: 'ws-sync',
              kind: 'worktree',
              name: 'sync-engine',
              project: 'orca-core',
              path: tempDir,
              branch: 'feat/sync',
              hostId: 'local'
            }
          ],
          truncated: false
        },
        'workspace.readContext': {
          workspaceId: 'ws-sync',
          branch: 'feat/sync',
          displayName: 'sync-engine',
          terminals: [{ id: 'term-claude', title: 'Claude Code' }]
        },
        'agents.list': {
          agents: [
            {
              terminalId: 'term-claude',
              title: 'Claude Code',
              agent: 'claude',
              state: 'working',
              stateStartedAt: Date.now()
            }
          ]
        }
      }
    })

    const worker = await mountWorker(workerMain, { host })

    try {
      // Fire 3 concurrent blocking ask_decision calls from 3 different agents
      const p1 = callMcpTool(
        port,
        'ask_decision',
        {
          title: 'Pick caching backend',
          summary: 'Need cache strategy for worktree metadata.',
          options: [
            { id: 'A', label: 'In-memory Map', risk: 'low' },
            { id: 'B', label: 'SQLite WAL', recommended: true, risk: 'medium' }
          ],
          workspace: 'sync-engine',
          agent: 'claude',
          taskRef: 'TASK-1',
          budget: { spent: '$0.21', limit: '$1.00' },
          waitSeconds: 10
        },
        101
      )

      const p2 = callMcpTool(
        port,
        'ask_decision',
        {
          title: 'Confirm DB migration approach',
          summary: 'Schema change requires destructive column drop.',
          options: [
            { id: 'A', label: 'Drop immediately', risk: 'high' },
            { id: 'B', label: 'Two-phase expand/contract', recommended: true, risk: 'low' }
          ],
          workspace: 'billing-service',
          agent: 'codex',
          taskRef: 'TASK-2',
          allowCustomReply: true,
          waitSeconds: 10
        },
        102
      )

      const p3 = callMcpTool(
        port,
        'ask_decision',
        {
          title: 'Upgrade React Router v7 now?',
          summary: 'Optional dependency upgrade found during cleanup.',
          options: [
            { id: 'A', label: 'Upgrade now', risk: 'medium' },
            { id: 'B', label: 'Keep current version', risk: 'low' }
          ],
          workspace: 'web-dashboard',
          agent: 'opencode',
          taskRef: 'TASK-3',
          waitSeconds: 10
        },
        103
      )

      // Poll snapshot until all 3 cards & waiters are registered
      let snap = await worker.request('gate.snapshot')
      for (let i = 0; i < 40 && snap.counts.waitingAgents < 3; i++) {
        await new Promise((r) => setTimeout(r, 25))
        snap = await worker.request('gate.snapshot')
      }

      assert.equal(snap.counts.pending, 3)
      assert.equal(snap.counts.waitingAgents, 3)
      assert.equal(host.callsOf('notifications.show').length, 3)

      const d1 = snap.decisions.find((d) => d.taskRef === 'TASK-1')!
      const d2 = snap.decisions.find((d) => d.taskRef === 'TASK-2')!
      const d3 = snap.decisions.find((d) => d.taskRef === 'TASK-3')!
      assert.ok(d1 && d2 && d3)
      assert.equal(d1.workspaceId, 'ws-sync')
      assert.equal(d1.terminalId, 'term-claude')

      // Resolve all 3 with different resolution modes via panel RPC
      await worker.request('gate.resolve', {
        decisionId: d1.id,
        mode: 'option',
        selectedOptionId: 'B',
        comment: 'Use WAL mode and keep writes batched.'
      })
      await worker.request('gate.resolve', {
        decisionId: d2.id,
        mode: 'custom',
        comment: 'Pause migration until Friday release window.'
      })
      await worker.request('gate.resolve', {
        decisionId: d3.id,
        mode: 'dismissed',
        comment: 'Out of scope for this sprint.'
      })

      const [r1, r2, r3] = await Promise.all([p1, p2, p3])

      assert.equal(r1.status, 'decided')
      assert.equal(r1.decisionId, d1.id)
      assert.equal(r1.mode, 'option')
      assert.equal(r1.selectedOptionId, 'B')
      assert.equal(r1.selectedLabel, 'SQLite WAL')
      assert.equal(r1.comment, 'Use WAL mode and keep writes batched.')
      assert.ok(typeof r1.decidedAt === 'string')

      assert.equal(r2.status, 'decided')
      assert.equal(r2.decisionId, d2.id)
      assert.equal(r2.mode, 'custom')
      assert.equal(r2.selectedOptionId, null)
      assert.equal(r2.comment, 'Pause migration until Friday release window.')

      assert.equal(r3.status, 'dismissed')
      assert.equal(r3.decisionId, d3.id)
      assert.equal(r3.comment, 'Out of scope for this sprint.')

      // Verify auto-exported ADR file inside temp workspace
      const adrText = await readFile(path.join(tempDir, '.orca/decisions.md'), 'utf8')
      assert.ok(adrText.includes('Pick caching backend'))
      assert.ok(adrText.includes('SQLite WAL'))
      assert.ok(adrText.includes('Use WAL mode and keep writes batched.'))

      // Verify status bar returned to 0 pending
      const statusCalls = host.callsOf('statusBar.update') as { text?: string; tone?: string }[]
      const lastStatus = statusCalls[statusCalls.length - 1]
      assert.equal(lastStatus.text, 'Gate: 0')
      assert.equal(lastStatus.tone, 'neutral')
      assert.deepEqual(worker.refusals, [])
    } finally {
      await worker.deactivate()
      await rm(tempDir, { recursive: true, force: true })
    }
  })

  test('supports anti-timeout pending return -> wait_decision continuation -> worker restart history recovery', async () => {
    const port1 = await getFreePort()
    const host1 = mockHost({
      settings: { mcpPort: port1, defaultWaitSeconds: 5, notifyOnDecision: false },
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'workspace.readContext': null
      }
    })
    const worker1 = await mountWorker(workerMain, { host: host1 })

    let savedStorage: Record<string, JsonValue> = {}
    let decidedId = ''
    let pendingId = ''

    try {
      // 1. ask_decision with waitSeconds: 0 returns pending cleanly without throwing
      const pendingRes = await callMcpTool(
        port1,
        'ask_decision',
        {
          title: 'Choose API pagination cursor format',
          summary: 'Opaque base64 cursor vs keyset timestamp.',
          options: [
            { id: 'A', label: 'Opaque Base64 cursor', recommended: true },
            { id: 'B', label: 'Raw ISO timestamp' }
          ],
          agent: 'antigravity',
          waitSeconds: 0
        },
        201
      )
      assert.equal(pendingRes.status, 'pending')
      decidedId = String(pendingRes.decisionId)
      assert.ok(decidedId.startsWith('dec_'))
      assert.ok(typeof pendingRes.nextAction === 'string')

      // 2. get_decision reports pending non-blockingly
      const polled = await callMcpTool(port1, 'get_decision', { decisionId: decidedId }, 202)
      assert.equal(polled.status, 'pending')

      // 3. wait_decision blocks and wakes immediately when human approves
      const waitPromise = callMcpTool(
        port1,
        'wait_decision',
        { decisionId: decidedId, waitSeconds: 10 },
        203
      )
      await new Promise((r) => setTimeout(r, 60))
      await worker1.request('gate.resolve', {
        decisionId: decidedId,
        mode: 'option',
        selectedOptionId: 'A',
        comment: 'Ship opaque cursor'
      })
      const waited = await waitPromise
      assert.equal(waited.status, 'decided')
      assert.equal(waited.selectedOptionId, 'A')
      assert.equal(waited.comment, 'Ship opaque cursor')

      // 4. Create a second decision left pending before simulated restart
      const second = await callMcpTool(
        port1,
        'ask_decision',
        {
          title: 'Keep legacy v1 webhook endpoint?',
          summary: 'Two customers still call v1.',
          options: [
            { id: 'A', label: 'Keep for 30 days', recommended: true },
            { id: 'B', label: 'Deprecate immediately' }
          ],
          waitSeconds: 0
        },
        204
      )
      pendingId = String(second.decisionId)
      assert.equal(second.status, 'pending')
    } finally {
      await worker1.deactivate()
      savedStorage = host1.data().storage as Record<string, JsonValue>
    }

    // 5. Simulate fresh worker restart with persisted storage:own
    const port2 = await getFreePort()
    const host2 = mockHost({
      storage: savedStorage,
      settings: { mcpPort: port2, notifyOnDecision: false },
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'workspace.readContext': null
      }
    })
    const worker2 = await mountWorker(workerMain, { host: host2 })

    try {
      const recoveredSnap = await worker2.request('gate.snapshot')
      assert.equal(recoveredSnap.counts.pending, 1)
      assert.equal(recoveredSnap.counts.history, 1)

      const listAll = await callMcpTool(port2, 'list_decisions', { status: 'all' }, 301)
      assert.equal(listAll.pendingCount, 1)
      assert.equal(listAll.historyCount, 1)

      const recoveredDecided = await callMcpTool(port2, 'get_decision', { decisionId: decidedId }, 302)
      assert.equal(recoveredDecided.status, 'decided')
      assert.equal(recoveredDecided.selectedOptionId, 'A')

      const recoveredPending = await callMcpTool(port2, 'get_decision', { decisionId: pendingId }, 303)
      assert.equal(recoveredPending.status, 'pending')
      assert.deepEqual(worker2.refusals, [])
    } finally {
      await worker2.deactivate()
    }
  })

  test('keeps decision card pending and cleans up waiter when MCP HTTP client aborts mid-wait', async () => {
    const port = await getFreePort()
    const host = mockHost({
      settings: { mcpPort: port, notifyOnDecision: false },
      results: {
        'workspace.list': { workspaces: [], truncated: false },
        'workspace.readContext': null
      }
    })
    const worker = await mountWorker(workerMain, { host })

    try {
      const abortCtrl = new AbortController()
      const abortedFetch = fetch(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 401,
          method: 'tools/call',
          params: {
            name: 'ask_decision',
            arguments: {
              title: 'Client disconnect resilience test',
              summary: 'Card should stay pending if agent HTTP call drops.',
              options: [{ id: 'A', label: 'Continue' }],
              waitSeconds: 30
            }
          }
        }),
        signal: abortCtrl.signal
      }).catch(() => 'aborted')

      // Wait until waiter is registered
      let snap = await worker.request('gate.snapshot')
      for (let i = 0; i < 40 && snap.counts.waitingAgents < 1; i++) {
        await new Promise((r) => setTimeout(r, 20))
        snap = await worker.request('gate.snapshot')
      }
      assert.equal(snap.counts.pending, 1)
      assert.equal(snap.counts.waitingAgents, 1)

      // Abort the client mid-wait
      abortCtrl.abort()
      const fetchResult = await abortedFetch
      assert.equal(fetchResult, 'aborted')

      // Waiter count drops back to 0 while card remains pending
      for (let i = 0; i < 40 && snap.counts.waitingAgents > 0; i++) {
        await new Promise((r) => setTimeout(r, 20))
        snap = await worker.request('gate.snapshot')
      }
      assert.equal(snap.counts.pending, 1)
      assert.equal(snap.counts.waitingAgents, 0)
      assert.deepEqual(worker.refusals, [])
    } finally {
      await worker.deactivate()
    }
  })
})
