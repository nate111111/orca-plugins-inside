import type {
  CreateDecisionInput,
  DecisionBudget,
  DecisionOption,
  DecisionRecord,
  DecisionStatus,
  GateSettings
} from '../protocol.ts'
import type { DecisionStore } from '../store/decision-store.ts'

export interface McpToolDefinition {
  name: string
  description: string
  inputSchema: Record<string, unknown>
}

export interface McpToolCallResult {
  payload: Record<string, unknown>
  isError?: boolean
}

export interface McpTool {
  definition: McpToolDefinition
  handler: (args: Record<string, unknown>, context: { signal: AbortSignal }) => Promise<McpToolCallResult>
}

export interface ToolDeps {
  store: DecisionStore
  getSettings: () => GateSettings
  enrichInput: (input: CreateDecisionInput) => Promise<CreateDecisionInput>
  onDecisionCreated: (record: DecisionRecord) => Promise<void> | void
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function clampWaitSeconds(raw: unknown, settings: GateSettings): number {
  const max = Math.max(5, Math.min(600, Math.floor(settings.maxWaitSeconds || 180)))
  const fallback = Math.max(5, Math.min(max, Math.floor(settings.defaultWaitSeconds || 55)))
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback
  return Math.max(0, Math.min(max, Math.floor(raw)))
}

function parseOptions(raw: unknown): DecisionOption[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('`options` must be a non-empty array of option objects.')
  }
  const result: DecisionOption[] = []
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i]
    if (!isObject(item)) {
      throw new Error(`options[${i}] must be an object.`)
    }
    const label = typeof item.label === 'string' ? item.label.trim() : ''
    if (!label) {
      throw new Error(`options[${i}].label must be a non-empty string.`)
    }
    const id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim()
        : String.fromCharCode(65 + (i % 26)) + (i >= 26 ? String(i + 1) : '')

    const opt: DecisionOption = { id, label }
    if (typeof item.description === 'string' && item.description.trim()) {
      opt.description = item.description.trim()
    }
    if (item.recommended === true) opt.recommended = true
    if (Array.isArray(item.pros)) {
      const pros = item.pros.filter((p): p is string => typeof p === 'string' && p.trim().length > 0).map((p) => p.trim())
      if (pros.length > 0) opt.pros = pros
    }
    if (Array.isArray(item.cons)) {
      const cons = item.cons.filter((c): c is string => typeof c === 'string' && c.trim().length > 0).map((c) => c.trim())
      if (cons.length > 0) opt.cons = cons
    }
    if (item.risk === 'low' || item.risk === 'medium' || item.risk === 'high') {
      opt.risk = item.risk
    }
    result.push(opt)
  }
  return result
}

function parseBudget(raw: unknown): DecisionBudget | undefined {
  if (!isObject(raw)) return undefined
  const budget: DecisionBudget = {}
  if (typeof raw.spent === 'string' && raw.spent.trim()) budget.spent = raw.spent.trim()
  if (typeof raw.limit === 'string' && raw.limit.trim()) budget.limit = raw.limit.trim()
  if (typeof raw.warning === 'string' && raw.warning.trim()) budget.warning = raw.warning.trim()
  return budget.spent || budget.limit || budget.warning ? budget : undefined
}

function formatDecisionOutcome(record: DecisionRecord, waitedSeconds?: number): Record<string, unknown> {
  if (record.status === 'decided' && record.resolution) {
    return {
      status: 'decided',
      decisionId: record.id,
      mode: record.resolution.mode,
      selectedOptionId: record.resolution.selectedOptionId,
      selectedLabel: record.resolution.selectedLabel,
      comment: record.resolution.comment,
      decidedAt: record.resolution.decidedAt
    }
  }
  if (record.status === 'dismissed' && record.resolution) {
    return {
      status: 'dismissed',
      decisionId: record.id,
      comment: record.resolution.comment,
      decidedAt: record.resolution.decidedAt
    }
  }
  return {
    status: 'pending',
    decisionId: record.id,
    ...(waitedSeconds !== undefined ? { waitedSeconds } : {}),
    createdAt: record.createdAt,
    nextAction:
      'Call wait_decision with this decisionId to keep waiting for the human decision, or get_decision to check status without blocking.'
  }
}

export function createDecisionTools(deps: ToolDeps): McpTool[] {
  const askDecision: McpTool = {
    definition: {
      name: 'ask_decision',
      description:
        'Push a structured decision card to the Orca Decision Gate sidebar for human approval. Waits up to waitSeconds (default 55s) and returns structured JSON once the human approves, sends a custom reply, or defers. If still pending when waitSeconds elapses, returns status="pending" with decisionId so you can call wait_decision without hitting MCP client timeouts.',
      inputSchema: {
        type: 'object',
        required: ['title', 'summary', 'options'],
        properties: {
          title: {
            type: 'string',
            description: 'Short, action-oriented headline for the decision card.'
          },
          summary: {
            type: 'string',
            description: 'Concise Markdown/plain-text background explaining why human approval is needed.'
          },
          options: {
            type: 'array',
            minItems: 1,
            description: 'Candidate options for the human to choose from.',
            items: {
              type: 'object',
              required: ['id', 'label'],
              properties: {
                id: { type: 'string', description: 'Short identifier such as "A", "B", or "sqlite".' },
                label: { type: 'string', description: 'Human-readable option title.' },
                description: { type: 'string', description: 'Brief explanation of what happens if selected.' },
                recommended: { type: 'boolean', description: 'Mark true for the agent-recommended option.' },
                pros: { type: 'array', items: { type: 'string' }, description: 'Key advantages.' },
                cons: { type: 'array', items: { type: 'string' }, description: 'Tradeoffs or drawbacks.' },
                risk: { type: 'string', enum: ['low', 'medium', 'high'], description: 'Estimated risk level.' }
              }
            }
          },
          contextFiles: {
            type: 'array',
            items: { type: 'string' },
            description: 'Workspace-relative or absolute paths to relevant documents (e.g. docs/scope-survey.md).'
          },
          budget: {
            type: 'object',
            description: 'Optional token/cost budget snapshot shown as a badge on the card.',
            properties: {
              spent: { type: 'string', description: 'Spent so far, e.g. "$0.42".' },
              limit: { type: 'string', description: 'Budget limit, e.g. "$1.00".' },
              warning: { type: 'string', description: 'Optional warning note.' }
            }
          },
          allowCustomReply: {
            type: 'boolean',
            default: true,
            description: 'Whether the human can respond with custom instructions or reject/rewrite.'
          },
          workspace: { type: 'string', description: 'Workspace name or path submitting this decision.' },
          agent: { type: 'string', description: 'Agent name (e.g. claude, codex, opencode, antigravity).' },
          taskRef: { type: 'string', description: 'Optional task/branch/issue reference.' },
          waitSeconds: {
            type: 'number',
            description: 'Seconds to wait in this call before returning pending status (default 55, capped by user settings).'
          }
        }
      }
    },
    handler: async (args, { signal }) => {
      const title = typeof args.title === 'string' ? args.title.trim() : ''
      const summary = typeof args.summary === 'string' ? args.summary.trim() : ''
      if (!title) {
        return { isError: true, payload: { error: '`title` must be a non-empty string.' } }
      }
      if (!summary) {
        return { isError: true, payload: { error: '`summary` must be a non-empty string.' } }
      }

      let options: DecisionOption[]
      try {
        options = parseOptions(args.options)
      } catch (error) {
        return {
          isError: true,
          payload: { error: error instanceof Error ? error.message : String(error) }
        }
      }

      const contextFiles = Array.isArray(args.contextFiles)
        ? args.contextFiles.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
        : undefined

      const baseInput: CreateDecisionInput = {
        title,
        summary,
        options,
        contextFiles,
        budget: parseBudget(args.budget),
        allowCustomReply: args.allowCustomReply !== false,
        workspace: typeof args.workspace === 'string' ? args.workspace.trim() || undefined : undefined,
        agent: typeof args.agent === 'string' ? args.agent.trim() || undefined : undefined,
        taskRef: typeof args.taskRef === 'string' ? args.taskRef.trim() || undefined : undefined
      }

      const enriched = await deps.enrichInput(baseInput)
      const created = deps.store.create(enriched)
      await deps.onDecisionCreated(created)

      const waitSeconds = clampWaitSeconds(args.waitSeconds, deps.getSettings())
      const outcome = await deps.store.waitForDecision(created.id, waitSeconds * 1000, signal)
      return {
        payload: formatDecisionOutcome(outcome.record, outcome.timedOut ? waitSeconds : undefined)
      }
    }
  }

  const waitDecision: McpTool = {
    definition: {
      name: 'wait_decision',
      description:
        'Continue waiting for an existing pending decision created by ask_decision. Returns immediately if already decided or dismissed; otherwise waits up to waitSeconds and returns either the decision or a pending continuation object.',
      inputSchema: {
        type: 'object',
        required: ['decisionId'],
        properties: {
          decisionId: { type: 'string', description: 'The decisionId returned by ask_decision.' },
          waitSeconds: {
            type: 'number',
            description: 'Seconds to wait before returning pending again (default from plugin settings).'
          }
        }
      }
    },
    handler: async (args, { signal }) => {
      const decisionId = typeof args.decisionId === 'string' ? args.decisionId.trim() : ''
      if (!decisionId) {
        return { isError: true, payload: { error: '`decisionId` must be a non-empty string.' } }
      }
      const existing = deps.store.get(decisionId)
      if (!existing) {
        return { isError: true, payload: { error: `Decision not found: ${decisionId}` } }
      }
      if (existing.status !== 'pending') {
        return { payload: formatDecisionOutcome(existing) }
      }

      const waitSeconds = clampWaitSeconds(args.waitSeconds, deps.getSettings())
      const outcome = await deps.store.waitForDecision(decisionId, waitSeconds * 1000, signal)
      return {
        payload: formatDecisionOutcome(outcome.record, outcome.timedOut ? waitSeconds : undefined)
      }
    }
  }

  const getDecision: McpTool = {
    definition: {
      name: 'get_decision',
      description: 'Immediately fetch the current status and resolution (if decided) of a Decision Gate card without blocking.',
      inputSchema: {
        type: 'object',
        required: ['decisionId'],
        properties: {
          decisionId: { type: 'string', description: 'The decisionId to inspect.' }
        }
      }
    },
    handler: async (args) => {
      const decisionId = typeof args.decisionId === 'string' ? args.decisionId.trim() : ''
      if (!decisionId) {
        return { isError: true, payload: { error: '`decisionId` must be a non-empty string.' } }
      }
      const record = deps.store.get(decisionId)
      if (!record) {
        return { isError: true, payload: { error: `Decision not found: ${decisionId}` } }
      }
      return {
        payload: {
          ...formatDecisionOutcome(record),
          title: record.title,
          workspace: record.workspace ?? null,
          agent: record.agent ?? null,
          taskRef: record.taskRef ?? null,
          options: record.options.map((o) => ({ id: o.id, label: o.label, recommended: !!o.recommended }))
        }
      }
    }
  }

  const listDecisions: McpTool = {
    definition: {
      name: 'list_decisions',
      description: 'List pending and/or historical decisions across Orca workspaces, useful for coordinators recovering state.',
      inputSchema: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            enum: ['all', 'pending', 'decided', 'dismissed'],
            default: 'all',
            description: 'Filter by decision status.'
          },
          workspace: {
            type: 'string',
            description: 'Optional workspace name/id substring filter.'
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            default: 25,
            description: 'Maximum number of decisions to return.'
          }
        }
      }
    },
    handler: async (args) => {
      const statusRaw = args.status
      const status: 'all' | DecisionStatus =
        statusRaw === 'pending' || statusRaw === 'decided' || statusRaw === 'dismissed' ? statusRaw : 'all'
      const workspace = typeof args.workspace === 'string' ? args.workspace.trim() || undefined : undefined
      const limit =
        typeof args.limit === 'number' && Number.isFinite(args.limit)
          ? Math.max(1, Math.min(100, Math.floor(args.limit)))
          : 25

      const items = deps.store.list({ status, workspace, limit })
      const counts = deps.store.counts()
      return {
        payload: {
          totalReturned: items.length,
          pendingCount: counts.pending,
          historyCount: counts.history,
          decisions: items.map((r) => ({
            decisionId: r.id,
            status: r.status,
            title: r.title,
            workspace: r.workspace ?? null,
            agent: r.agent ?? null,
            taskRef: r.taskRef ?? null,
            createdAt: r.createdAt,
            updatedAt: r.updatedAt,
            selectedOptionId: r.resolution?.selectedOptionId ?? null,
            selectedLabel: r.resolution?.selectedLabel ?? null,
            comment: r.resolution?.comment ?? null,
            decidedAt: r.resolution?.decidedAt ?? null
          }))
        }
      }
    }
  }

  return [askDecision, waitDecision, getDecision, listDecisions]
}
