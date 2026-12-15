import type { Disposable, OrcaWorkerApi } from 'orca/worker'
import { resolveLocale } from './i18n.ts'
import { MCP_PATH } from './mcp/router.ts'
import { MCP_HOST, startMcpHttpServer, type McpServerHandle } from './mcp/server.ts'
import { createDecisionTools } from './mcp/tools.ts'
import {
  DEFAULT_GATE_SETTINGS,
  DEFAULT_MCP_PORT,
  type ActiveWorkspaceInfo,
  type CreateDecisionInput,
  type DecisionRecord,
  type GateSettings,
  type GateSnapshot,
  type WorkspaceSummary
} from './protocol.ts'
import {
  appendWorkspaceAdrFile,
  readWorkspaceFilePreview,
  resolveWorkspaceFile
} from './security/workspace-files.ts'
import {
  DecisionStore,
  formatDecisionsAsMarkdown,
  formatSingleAdrEntry
} from './store/decision-store.ts'

const PLUGIN_VERSION = '0.1.0'
const STATUS_BAR_ITEM_ID = 'pending-decisions'

const MCP_INSTRUCTIONS = [
  'Decision Gate lets you push structured decision cards to the Orca right sidebar when you hit an architectural fork, risky operation, scope ambiguity, or budget threshold.',
  'Call `ask_decision` with a clear `title`, `summary`, and structured `options` (marking your preferred choice with `recommended: true` and attaching relevant `contextFiles`).',
  'If `ask_decision` returns `{ "status": "pending", "decisionId": "..." }` after `waitSeconds`, DO NOT fail or abort — call `wait_decision` with that `decisionId` to continue waiting for the human decision, or `get_decision` to check non-blockingly.',
  'Use `list_decisions` to recover prior decisions across workspaces.'
].join(' ')

interface TrackedAgent {
  terminalId: string
  workspaceId: string | null
  title: string | null
  state: string
  updatedAt: number
}

interface WorkerRuntime {
  orca: OrcaWorkerApi
  store: DecisionStore
  disposables: Disposable[]
  mcpHandle: McpServerHandle | null
  settings: GateSettings
  uiLocale: 'zh' | 'en'
  activeWorkspace: ActiveWorkspaceInfo | null
  workspaces: WorkspaceSummary[]
  trackedAgents: Map<string, TrackedAgent>
  stopping: boolean
  broadcastTimer: ReturnType<typeof setTimeout> | null
}

let runtime: WorkerRuntime | null = null

function parseSettings(raw: Record<string, unknown>): GateSettings {
  const num = (v: unknown, fallback: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.floor(v))) : fallback

  return {
    defaultWaitSeconds: num(raw.defaultWaitSeconds, DEFAULT_GATE_SETTINGS.defaultWaitSeconds, 5, 300),
    maxWaitSeconds: num(raw.maxWaitSeconds, DEFAULT_GATE_SETTINGS.maxWaitSeconds, 10, 600),
    notifyOnDecision:
      typeof raw.notifyOnDecision === 'boolean'
        ? raw.notifyOnDecision
        : DEFAULT_GATE_SETTINGS.notifyOnDecision,
    autoExportAdrPath:
      typeof raw.autoExportAdrPath === 'string'
        ? raw.autoExportAdrPath.trim()
        : DEFAULT_GATE_SETTINGS.autoExportAdrPath,
    mcpPort: num(raw.mcpPort, DEFAULT_GATE_SETTINGS.mcpPort, 1024, 65535),
    maxHistoryItems: num(raw.maxHistoryItems, DEFAULT_GATE_SETTINGS.maxHistoryItems, 10, 500)
  }
}

function detectSystemLocale(): 'zh' | 'en' {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale
    return resolveLocale(loc)
  } catch {
    return 'en'
  }
}

function makeHostError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string }
  err.code = code
  return err
}

async function safeHostCall<T>(
  rt: WorkerRuntime,
  fn: () => Promise<T>,
  fallback: T
): Promise<T> {
  if (rt.stopping) return fallback
  try {
    return await fn()
  } catch (error) {
    const code = (error as { code?: string })?.code
    if (code !== 'unavailable' && code !== 'cancelled') {
      rt.orca.log(`Host call warning: ${error instanceof Error ? error.message : String(error)}`)
    }
    return fallback
  }
}

async function refreshWorkspaces(rt: WorkerRuntime): Promise<WorkspaceSummary[]> {
  if (!rt.orca.host.has('workspace.list')) return rt.workspaces
  const res = await safeHostCall(
    rt,
    () => rt.orca.host.call('workspace.list', { includeStatus: false }),
    null
  )
  if (!res) return rt.workspaces
  rt.workspaces = res.workspaces.map((w) => ({
    id: w.id,
    name: w.name,
    project: w.project ?? null,
    path: w.path,
    branch: w.branch ?? null,
    hostId: w.hostId ?? null
  }))
  return rt.workspaces
}

async function refreshActiveWorkspace(rt: WorkerRuntime): Promise<ActiveWorkspaceInfo | null> {
  if (!rt.orca.host.has('workspace.readContext')) return rt.activeWorkspace
  const ctx = await safeHostCall(rt, () => rt.orca.host.call('workspace.readContext', {}), null)
  if (!ctx) {
    rt.activeWorkspace = null
    return null
  }
  rt.activeWorkspace = {
    workspaceId: ctx.workspaceId ?? null,
    displayName: ctx.displayName,
    branch: ctx.branch
  }
  return rt.activeWorkspace
}

function buildSnapshot(rt: WorkerRuntime): GateSnapshot {
  const port = rt.mcpHandle?.getPort() ?? null
  const configuredPort = rt.settings.mcpPort
  const effectivePort = port ?? configuredPort
  return {
    decisions: rt.store.list({ status: 'all' }),
    activeWorkspace: rt.activeWorkspace,
    workspaces: rt.workspaces,
    settings: { ...rt.settings },
    mcp: {
      running: port !== null,
      host: MCP_HOST,
      port,
      configuredPort,
      manifestPort: DEFAULT_MCP_PORT,
      url: `http://${MCP_HOST}:${effectivePort}${MCP_PATH}`,
      error: rt.mcpHandle?.getError() ?? null
    },
    counts: rt.store.counts()
  }
}

async function updateStatusBar(rt: WorkerRuntime): Promise<void> {
  if (rt.stopping || !rt.orca.host.has('statusBar.update')) return
  const { pending, waitingAgents } = rt.store.counts()
  const isZh = rt.uiLocale === 'zh'
  const text = pending > 0 ? (isZh ? `Gate: ${pending} 待批` : `Gate: ${pending} pending`) : 'Gate: 0'
  const tooltip =
    pending > 0
      ? isZh
        ? `Decision Gate：${pending} 项待拍板${waitingAgents > 0 ? `（${waitingAgents} 个 Agent 等待中）` : ''} — 点击打开侧栏`
        : `Decision Gate: ${pending} pending${waitingAgents > 0 ? ` (${waitingAgents} agent waiting)` : ''} — click to toggle panel`
      : isZh
        ? 'Decision Gate：暂无待批决策 — 点击打开侧栏'
        : 'Decision Gate: no pending decisions — click to toggle panel'

  await safeHostCall(
    rt,
    () =>
      rt.orca.host.call('statusBar.update', {
        id: STATUS_BAR_ITEM_ID,
        text,
        icon: pending > 0 ? 'bell' : 'flag',
        tone: pending > 0 ? 'warning' : 'neutral',
        tooltip,
        visible: true
      }),
    null
  )
}

function scheduleBroadcast(rt: WorkerRuntime): void {
  if (rt.stopping) return
  if (rt.broadcastTimer) return
  rt.broadcastTimer = setTimeout(() => {
    rt.broadcastTimer = null
    if (rt.stopping) return
    const snapshot = buildSnapshot(rt)
    try {
      rt.orca.panels.post('gate.state', snapshot)
    } catch {
      // Ignore post errors while shutting down
    }
    void updateStatusBar(rt)
  }, 25)
}

function findMatchingWorkspace(
  workspaces: readonly WorkspaceSummary[],
  hint: string | undefined,
  activeWorkspace: ActiveWorkspaceInfo | null
): WorkspaceSummary | undefined {
  if (hint && hint.trim()) {
    const lower = hint.trim().toLowerCase()
    const exact = workspaces.find(
      (w) =>
        w.id.toLowerCase() === lower ||
        w.path.toLowerCase() === lower ||
        w.name.toLowerCase() === lower ||
        (w.branch && w.branch.toLowerCase() === lower)
    )
    if (exact) return exact
    const partial = workspaces.find(
      (w) =>
        w.name.toLowerCase().includes(lower) ||
        w.path.toLowerCase().includes(lower) ||
        (w.project && w.project.toLowerCase().includes(lower))
    )
    return partial
  }
  if (activeWorkspace?.workspaceId) {
    return workspaces.find((w) => w.id === activeWorkspace.workspaceId)
  }
  return undefined
}

async function enrichDecisionInput(rt: WorkerRuntime, input: CreateDecisionInput): Promise<CreateDecisionInput> {
  await refreshWorkspaces(rt)
  if (!rt.activeWorkspace) {
    await refreshActiveWorkspace(rt)
  }

  const matchedWs = findMatchingWorkspace(rt.workspaces, input.workspace, rt.activeWorkspace)
  const enriched: CreateDecisionInput = { ...input }

  if (matchedWs) {
    enriched.workspaceId = matchedWs.id
    enriched.workspacePath = matchedWs.path
    if (!enriched.workspace) {
      enriched.workspace = matchedWs.branch ? `${matchedWs.name} (${matchedWs.branch})` : matchedWs.name
    }
    if (matchedWs.project) {
      enriched.projectName = matchedWs.project
    }
  } else if (!enriched.workspace && rt.activeWorkspace) {
    enriched.workspaceId = rt.activeWorkspace.workspaceId ?? undefined
    enriched.workspace = rt.activeWorkspace.displayName
  }

  // Try matching an active/waiting agent terminal so "Jump to Source" lands on the right pane.
  if (!enriched.terminalId) {
    const agentHint = enriched.agent?.toLowerCase()
    const candidateAgents = Array.from(rt.trackedAgents.values()).sort((a, b) => b.updatedAt - a.updatedAt)
    const matchedAgent = candidateAgents.find((a) => {
      if (enriched.workspaceId && a.workspaceId && a.workspaceId !== enriched.workspaceId) return false
      if (agentHint && a.title && !a.title.toLowerCase().includes(agentHint)) return false
      return true
    })
    if (matchedAgent) {
      enriched.terminalId = matchedAgent.terminalId
    } else if (enriched.workspaceId && rt.orca.host.has('agents.list')) {
      const listed = await safeHostCall(
        rt,
        () => rt.orca.host.call('agents.list', { workspaceId: enriched.workspaceId }),
        null
      )
      const hit = listed?.agents.find((a) => {
        if (!a.terminalId) return false
        if (agentHint && a.agent && a.agent.toLowerCase() === agentHint) return true
        return a.state === 'waiting' || a.state === 'blocked' || a.state === 'working'
      })
      if (hit?.terminalId) {
        enriched.terminalId = hit.terminalId
        if (!enriched.agent && hit.agent) enriched.agent = hit.agent
      }
    }
  }

  return enriched
}

async function notifyNewDecision(rt: WorkerRuntime, record: DecisionRecord): Promise<void> {
  if (rt.stopping || !rt.settings.notifyOnDecision) return
  if (!rt.orca.host.has('notifications.show')) return
  const source = [record.workspace, record.agent].filter(Boolean).join(' · ')
  const body = source ? `${source} — ${record.summary.slice(0, 140)}` : record.summary.slice(0, 160)
  await safeHostCall(
    rt,
    () =>
      rt.orca.host.call('notifications.show', {
        title: `Decision Gate: ${record.title}`,
        body
      }),
    null
  )
}

async function maybeAutoExportAdr(rt: WorkerRuntime, record: DecisionRecord): Promise<void> {
  const relPath = rt.settings.autoExportAdrPath.trim()
  if (!relPath) return
  let targetWsPath = record.workspacePath
  if (!targetWsPath) {
    await refreshWorkspaces(rt)
    const ws = findMatchingWorkspace(rt.workspaces, record.workspace, rt.activeWorkspace)
    targetWsPath = ws?.path
  }
  if (!targetWsPath) return
  try {
    await appendWorkspaceAdrFile(targetWsPath, relPath, formatSingleAdrEntry(record))
    rt.orca.log(`Auto-exported decision ${record.id} to ${relPath}`)
  } catch (error) {
    rt.orca.log(`Auto-export ADR skipped: ${error instanceof Error ? error.message : String(error)}`)
  }
}

async function startOrRestartMcp(rt: WorkerRuntime): Promise<void> {
  if (rt.mcpHandle) {
    await rt.mcpHandle.stop()
    rt.mcpHandle = null
  }
  if (rt.stopping) return

  const tools = createDecisionTools({
    store: rt.store,
    getSettings: () => rt.settings,
    enrichInput: (input) => enrichDecisionInput(rt, input),
    onDecisionCreated: async (record) => {
      await notifyNewDecision(rt, record)
      scheduleBroadcast(rt)
    }
  })

  const handle = startMcpHttpServer({
    port: rt.settings.mcpPort,
    host: MCP_HOST,
    tools,
    serverInfo: { name: 'decision-gate', version: PLUGIN_VERSION },
    instructions: MCP_INSTRUCTIONS,
    getHealth: () => ({ counts: rt.store.counts() }),
    log: (msg) => rt.orca.log(msg)
  })

  rt.mcpHandle = handle
  await handle.ready
  scheduleBroadcast(rt)
}

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
  const rawSettings = await orca.settings.get().catch(() => ({}))
  const settings = parseSettings(rawSettings as Record<string, unknown>)

  const rt: WorkerRuntime = {
    orca,
    store: null as unknown as DecisionStore,
    disposables: [],
    mcpHandle: null,
    settings,
    uiLocale: detectSystemLocale(),
    activeWorkspace: null,
    workspaces: [],
    trackedAgents: new Map(),
    stopping: false,
    broadcastTimer: null
  }

  rt.store = new DecisionStore({
    storage: orca.storage,
    maxHistoryItems: () => rt.settings.maxHistoryItems,
    onChange: () => scheduleBroadcast(rt),
    log: (msg) => orca.log(msg)
  })

  runtime = rt

  await rt.store.load()
  await Promise.all([refreshWorkspaces(rt), refreshActiveWorkspace(rt)])

  // React to plugin settings updates
  rt.disposables.push(
    orca.settings.onDidChange(async () => {
      const prevPort = rt.settings.mcpPort
      const latest = await orca.settings.get().catch(() => ({}))
      rt.settings = parseSettings(latest as Record<string, unknown>)
      if (rt.settings.mcpPort !== prevPort) {
        orca.log(`MCP port setting changed (${prevPort} -> ${rt.settings.mcpPort}); restarting local MCP server.`)
        await startOrRestartMcp(rt)
      } else {
        scheduleBroadcast(rt)
      }
    })
  )

  // Track workspace & agent lifecycle events
  rt.disposables.push(
    orca.events.on('workspace.changed', async ({ context }) => {
      rt.activeWorkspace = context
        ? {
            workspaceId: context.workspaceId ?? null,
            displayName: context.displayName,
            branch: context.branch
          }
        : null
      await refreshWorkspaces(rt)
      scheduleBroadcast(rt)
    })
  )

  rt.disposables.push(
    orca.events.on('agent.status.changed', (payload) => {
      if (payload.terminalId) {
        rt.trackedAgents.set(payload.terminalId, {
          terminalId: payload.terminalId,
          workspaceId: payload.workspaceListId ?? payload.workspaceId ?? null,
          title: payload.title ?? null,
          state: payload.state,
          updatedAt: payload.receivedAt || Date.now()
        })
      }
    })
  )

  // Register panel RPC handlers
  rt.disposables.push(
    orca.panels.handle('gate.snapshot', async (input) => {
      if (input?.locale) {
        const nextLocale = resolveLocale(input.locale)
        if (nextLocale !== rt.uiLocale) {
          rt.uiLocale = nextLocale
          void updateStatusBar(rt)
        }
      }
      if (input?.refreshWorkspaces) {
        await Promise.all([refreshWorkspaces(rt), refreshActiveWorkspace(rt)])
      }
      return buildSnapshot(rt)
    })
  )

  rt.disposables.push(
    orca.panels.handle('gate.resolve', async (input) => {
      try {
        const decision = rt.store.resolveDecision(input)
        await maybeAutoExportAdr(rt, decision)
        await updateStatusBar(rt)
        return { decision, snapshot: buildSnapshot(rt) }
      } catch (error) {
        throw makeHostError('invalid_params', error instanceof Error ? error.message : String(error))
      }
    })
  )

  rt.disposables.push(
    orca.panels.handle('gate.reopen', async (input) => {
      try {
        const decision = rt.store.reopen(input.decisionId)
        await updateStatusBar(rt)
        return { decision, snapshot: buildSnapshot(rt) }
      } catch (error) {
        throw makeHostError('invalid_params', error instanceof Error ? error.message : String(error))
      }
    })
  )

  rt.disposables.push(
    orca.panels.handle('gate.delete', async (input) => {
      const removed = rt.store.remove(input.decisionId)
      await updateStatusBar(rt)
      return { removed, snapshot: buildSnapshot(rt) }
    })
  )

  rt.disposables.push(
    orca.panels.handle('gate.clearArchived', async () => {
      const removedCount = rt.store.clearArchived()
      await updateStatusBar(rt)
      return { removedCount, snapshot: buildSnapshot(rt) }
    })
  )

  rt.disposables.push(
    orca.panels.handle('gate.previewFile', async (input) => {
      const decision = rt.store.get(input.decisionId)
      if (!decision) {
        throw makeHostError('invalid_params', `Decision not found: ${input.decisionId}`)
      }
      await refreshWorkspaces(rt)
      try {
        return await readWorkspaceFilePreview(decision, input.filePath, rt.workspaces)
      } catch (error) {
        throw makeHostError('action_failed', error instanceof Error ? error.message : String(error))
      }
    })
  )

  rt.disposables.push(
    orca.panels.handle('gate.openInEditor', async (input) => {
      const decision = rt.store.get(input.decisionId)
      if (!decision) {
        return { opened: false, error: `Decision not found: ${input.decisionId}` }
      }
      if (!orca.host.has('editor.open')) {
        return { opened: false, error: 'editor.open is unavailable in this Orca client.' }
      }
      await refreshWorkspaces(rt)
      try {
        const match = await resolveWorkspaceFile(input.filePath, rt.workspaces, decision.workspacePath)
        if (orca.host.has('workspace.open')) {
          await safeHostCall(rt, () => orca.host.call('workspace.open', { workspaceId: match.workspace.id }), null)
        }
        const res = await orca.host.call('editor.open', {
          workspaceId: match.workspace.id,
          path: match.realPath
        })
        return { opened: res.opened }
      } catch (error) {
        return { opened: false, error: error instanceof Error ? error.message : String(error) }
      }
    })
  )

  rt.disposables.push(
    orca.panels.handle('gate.jumpToSource', async (input) => {
      const decision = rt.store.get(input.decisionId)
      if (!decision) {
        return { jumped: false, error: `Decision not found: ${input.decisionId}` }
      }
      if (decision.terminalId && orca.host.has('terminal.focus')) {
        const res = await safeHostCall(
          rt,
          () => orca.host.call('terminal.focus', { terminalId: decision.terminalId! }),
          null
        )
        if (res?.focused) {
          return { jumped: true, target: 'terminal' as const }
        }
      }
      let wsId = decision.workspaceId
      if (!wsId) {
        await refreshWorkspaces(rt)
        wsId = findMatchingWorkspace(rt.workspaces, decision.workspace, rt.activeWorkspace)?.id
      }
      if (wsId && orca.host.has('workspace.open')) {
        const res = await safeHostCall(
          rt,
          () => orca.host.call('workspace.open', { workspaceId: wsId! }),
          null
        )
        if (res?.opened) {
          return { jumped: true, target: 'workspace' as const }
        }
      }
      return { jumped: false, error: 'No matching workspace or terminal available to focus.' }
    })
  )

  rt.disposables.push(
    orca.panels.handle('gate.exportMarkdown', async (input) => {
      let records: DecisionRecord[]
      let heading = 'Decision Gate Log'
      let filename = 'decision-gate-log.md'

      if (input.scope === 'single' && input.decisionId) {
        const rec = rt.store.get(input.decisionId)
        records = rec ? [rec] : []
        heading = rec ? `ADR: ${rec.title}` : heading
        filename = rec ? `decision-${rec.id}.md` : filename
      } else if (input.scope === 'pending') {
        records = rt.store.list({ status: 'pending' })
        heading = 'Decision Gate — Pending Decisions'
        filename = 'decision-gate-pending.md'
      } else if (input.scope === 'history') {
        records = rt.store.list({ status: 'all' }).filter((r) => r.status !== 'pending')
        heading = 'Decision Gate — Archived Decisions'
        filename = 'decision-gate-history.md'
      } else {
        records = rt.store.list({ status: 'all' })
      }

      return {
        filename,
        markdown: formatDecisionsAsMarkdown(records, heading),
        count: records.length
      }
    })
  )

  rt.disposables.push(
    orca.panels.handle('gate.writeWorkspaceAdr', async (input) => {
      await refreshWorkspaces(rt)
      const targetRelPath = input?.relativePath?.trim() || rt.settings.autoExportAdrPath.trim() || '.orca/decisions.md'
      const single = input?.decisionId ? rt.store.get(input.decisionId) : null
      const records = single ? [single] : rt.store.list({ status: 'all' }).filter((r) => r.status !== 'pending')
      if (records.length === 0) {
        return { ok: false, error: 'No archived decisions available to export.' }
      }

      const ws =
        (single?.workspaceId ? rt.workspaces.find((w) => w.id === single.workspaceId) : undefined) ??
        findMatchingWorkspace(rt.workspaces, single?.workspace, rt.activeWorkspace) ??
        rt.workspaces[0]

      if (!ws) {
        return { ok: false, error: 'No local Orca workspace found to write the ADR file.' }
      }

      try {
        const content = single
          ? formatSingleAdrEntry(single)
          : formatDecisionsAsMarkdown(records, `Decision Gate Log (${ws.name})`)
        const writtenPath = await appendWorkspaceAdrFile(ws.path, targetRelPath, content)
        let openedInEditor = false
        if (orca.host.has('editor.open')) {
          const opened = await safeHostCall(
            rt,
            () => orca.host.call('editor.open', { workspaceId: ws.id, path: writtenPath }),
            null
          )
          openedInEditor = Boolean(opened?.opened)
        }
        return { ok: true, path: writtenPath, workspaceId: ws.id, openedInEditor }
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) }
      }
    })
  )

  // Register worker commands
  rt.disposables.push(
    orca.commands.register('decisionGate.showPromptGuide', async () => {
      try {
        orca.panels.post('gate.uiCommand', { action: 'show-guide' })
      } catch {
        // ignore if no panel open
      }
      return `Decision Gate MCP endpoint: http://${MCP_HOST}:${rt.mcpHandle?.getPort() ?? rt.settings.mcpPort}${MCP_PATH}`
    })
  )

  rt.disposables.push(
    orca.commands.register('decisionGate.exportAdr', async () => {
      await refreshWorkspaces(rt)
      const ws = findMatchingWorkspace(rt.workspaces, undefined, rt.activeWorkspace) ?? rt.workspaces[0]
      if (!ws) return 'No local Orca workspace available for ADR export.'
      const archived = rt.store.list({ status: 'all' }).filter((r) => r.status !== 'pending')
      if (archived.length === 0) return 'No archived decisions to export yet.'
      const targetRel = rt.settings.autoExportAdrPath.trim() || '.orca/decisions.md'
      const writtenPath = await appendWorkspaceAdrFile(
        ws.path,
        targetRel,
        formatDecisionsAsMarkdown(archived, `Decision Gate Log (${ws.name})`)
      )
      if (orca.host.has('editor.open')) {
        await safeHostCall(rt, () => orca.host.call('editor.open', { workspaceId: ws.id, path: writtenPath }), null)
      }
      return `Exported ${archived.length} decision(s) to ${writtenPath}`
    })
  )

  rt.disposables.push(
    orca.commands.register('decisionGate.clearArchived', async () => {
      const removed = rt.store.clearArchived()
      await updateStatusBar(rt)
      return removed > 0 ? `Cleared ${removed} archived decision(s).` : 'No archived decisions to clear.'
    })
  )

  await startOrRestartMcp(rt)
  await updateStatusBar(rt)
}

export async function deactivate(): Promise<void> {
  const rt = runtime
  runtime = null
  if (!rt) return
  rt.stopping = true
  if (rt.broadcastTimer) {
    clearTimeout(rt.broadcastTimer)
    rt.broadcastTimer = null
  }
  rt.store.cancelAllWaiters()
  for (const d of rt.disposables) {
    try {
      d.dispose()
    } catch {
      // ignore
    }
  }
  rt.disposables.length = 0
  if (rt.mcpHandle) {
    await rt.mcpHandle.stop().catch(() => {})
    rt.mcpHandle = null
  }
  await rt.store.flush().catch(() => {})
}
