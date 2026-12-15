import { randomUUID } from 'node:crypto'
import type { JsonValue } from 'orca/host'
import type {
  CreateDecisionInput,
  DecisionOption,
  DecisionRecord,
  DecisionResolution,
  DecisionStatus,
  ResolutionMode
} from '../protocol.ts'

export const STORAGE_KEY_RECORDS = 'decision-gate:records:v1'

export interface StorageLike {
  get(key: string): Promise<JsonValue | null>
  set(key: string, value: JsonValue): Promise<void>
}

export interface WaitOutcome {
  timedOut: boolean
  aborted: boolean
  record: DecisionRecord
}

interface WaiterEntry {
  resolve: (outcome: WaitOutcome) => void
  timer: ReturnType<typeof setTimeout> | null
  cleanupAbort: (() => void) | null
}

export interface DecisionStoreOptions {
  storage?: StorageLike
  maxHistoryItems?: () => number
  onChange?: () => void
  log?: (message: string) => void
}

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const items = value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0)
  return items.length > 0 ? items : undefined
}

function normalizeOption(raw: unknown, index: number): DecisionOption | null {
  if (!isRecordObject(raw)) return null
  const rawId = typeof raw.id === 'string' ? raw.id.trim() : ''
  const label = typeof raw.label === 'string' ? raw.label.trim() : ''
  if (!label) return null
  const id = rawId || String.fromCharCode(65 + (index % 26)) + (index >= 26 ? String(index + 1) : '')
  const description = typeof raw.description === 'string' && raw.description.trim() ? raw.description.trim() : undefined
  const recommended = raw.recommended === true ? true : undefined
  const pros = normalizeStringArray(raw.pros)
  const cons = normalizeStringArray(raw.cons)
  const risk =
    raw.risk === 'low' || raw.risk === 'medium' || raw.risk === 'high' ? raw.risk : undefined

  const option: DecisionOption = { id, label }
  if (description !== undefined) option.description = description
  if (recommended !== undefined) option.recommended = recommended
  if (pros !== undefined) option.pros = pros
  if (cons !== undefined) option.cons = cons
  if (risk !== undefined) option.risk = risk
  return option
}

function sanitizeStoredRecord(raw: unknown): DecisionRecord | null {
  if (!isRecordObject(raw)) return null
  if (typeof raw.id !== 'string' || !raw.id) return null
  if (typeof raw.title !== 'string' || !raw.title) return null
  if (typeof raw.summary !== 'string') return null
  if (!Array.isArray(raw.options)) return null

  const options = raw.options
    .map((opt, idx) => normalizeOption(opt, idx))
    .filter((opt): opt is DecisionOption => opt !== null)
  if (options.length === 0) return null

  const status: DecisionStatus =
    raw.status === 'pending' || raw.status === 'decided' || raw.status === 'dismissed'
      ? raw.status
      : 'pending'

  const record: DecisionRecord = {
    id: raw.id,
    title: raw.title,
    summary: raw.summary,
    options,
    contextFiles: Array.isArray(raw.contextFiles)
      ? raw.contextFiles.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
      : [],
    allowCustomReply: raw.allowCustomReply !== false,
    status,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString()
  }

  if (isRecordObject(raw.budget)) {
    const budget: DecisionRecord['budget'] = {}
    if (typeof raw.budget.spent === 'string' && raw.budget.spent.trim()) budget.spent = raw.budget.spent.trim()
    if (typeof raw.budget.limit === 'string' && raw.budget.limit.trim()) budget.limit = raw.budget.limit.trim()
    if (typeof raw.budget.warning === 'string' && raw.budget.warning.trim()) budget.warning = raw.budget.warning.trim()
    if (budget.spent || budget.limit || budget.warning) record.budget = budget
  }

  if (typeof raw.workspace === 'string' && raw.workspace) record.workspace = raw.workspace
  if (typeof raw.workspaceId === 'string' && raw.workspaceId) record.workspaceId = raw.workspaceId
  if (typeof raw.workspacePath === 'string' && raw.workspacePath) record.workspacePath = raw.workspacePath
  if (typeof raw.projectName === 'string' && raw.projectName) record.projectName = raw.projectName
  if (typeof raw.agent === 'string' && raw.agent) record.agent = raw.agent
  if (typeof raw.terminalId === 'string' && raw.terminalId) record.terminalId = raw.terminalId
  if (typeof raw.taskRef === 'string' && raw.taskRef) record.taskRef = raw.taskRef

  if (isRecordObject(raw.resolution)) {
    const mode: ResolutionMode =
      raw.resolution.mode === 'option' ||
      raw.resolution.mode === 'custom' ||
      raw.resolution.mode === 'dismissed'
        ? raw.resolution.mode
        : 'option'
    record.resolution = {
      mode,
      selectedOptionId:
        typeof raw.resolution.selectedOptionId === 'string' ? raw.resolution.selectedOptionId : null,
      selectedLabel: typeof raw.resolution.selectedLabel === 'string' ? raw.resolution.selectedLabel : null,
      comment: typeof raw.resolution.comment === 'string' ? raw.resolution.comment : '',
      decidedAt:
        typeof raw.resolution.decidedAt === 'string' ? raw.resolution.decidedAt : record.updatedAt
    }
  }

  return record
}

export class DecisionStore {
  private readonly records = new Map<string, DecisionRecord>()
  private readonly waiters = new Map<string, Set<WaiterEntry>>()
  private readonly storage?: StorageLike
  private readonly maxHistoryItems: () => number
  private readonly onChange?: () => void
  private readonly log: (message: string) => void
  private persistChain: Promise<void> = Promise.resolve()

  constructor(options: DecisionStoreOptions = {}) {
    this.storage = options.storage
    this.maxHistoryItems = options.maxHistoryItems ?? (() => 100)
    this.onChange = options.onChange
    this.log = options.log ?? (() => {})
  }

  async load(): Promise<void> {
    if (!this.storage) return
    try {
      const raw = await this.storage.get(STORAGE_KEY_RECORDS)
      if (!Array.isArray(raw)) return
      this.records.clear()
      for (const item of raw) {
        const sanitized = sanitizeStoredRecord(item)
        if (sanitized) this.records.set(sanitized.id, sanitized)
      }
    } catch (error) {
      this.log(`Failed to load stored decisions: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  private schedulePersist(): Promise<void> {
    if (!this.storage) return Promise.resolve()
    const snapshot = this.serializeForStorage()
    const storage = this.storage
    this.persistChain = this.persistChain
      .then(async () => {
        await storage.set(STORAGE_KEY_RECORDS, snapshot as unknown as JsonValue)
      })
      .catch((error) => {
        this.log(`Failed to persist decisions: ${error instanceof Error ? error.message : String(error)}`)
      })
    return this.persistChain
  }

  async flush(): Promise<void> {
    await this.persistChain
  }

  private serializeForStorage(): DecisionRecord[] {
    return Array.from(this.records.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((rec) => {
        const copy: DecisionRecord = { ...rec }
        delete copy.waitersCount
        return copy
      })
  }

  private withRuntimeMeta(record: DecisionRecord): DecisionRecord {
    return {
      ...record,
      options: record.options.map((opt) => ({
        ...opt,
        ...(opt.pros ? { pros: [...opt.pros] } : {}),
        ...(opt.cons ? { cons: [...opt.cons] } : {})
      })),
      contextFiles: [...record.contextFiles],
      ...(record.budget ? { budget: { ...record.budget } } : {}),
      ...(record.resolution ? { resolution: { ...record.resolution } } : {}),
      waitersCount: this.waiters.get(record.id)?.size ?? 0
    }
  }

  private pruneHistory(): void {
    const limit = Math.max(10, Math.floor(this.maxHistoryItems()))
    const archived = Array.from(this.records.values())
      .filter((r) => r.status !== 'pending')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    if (archived.length <= limit) return
    for (const stale of archived.slice(limit)) {
      this.records.delete(stale.id)
    }
  }

  private notifyChange(): void {
    this.onChange?.()
  }

  create(input: CreateDecisionInput): DecisionRecord {
    const title = input.title.trim()
    if (!title) throw new Error('Decision title must not be empty.')

    const normalizedOptions: DecisionOption[] = []
    const seenIds = new Set<string>()
    for (let i = 0; i < input.options.length; i++) {
      const opt = normalizeOption(input.options[i], i)
      if (!opt) continue
      let uniqueId = opt.id
      let suffix = 2
      while (seenIds.has(uniqueId)) {
        uniqueId = `${opt.id}_${suffix++}`
      }
      seenIds.add(uniqueId)
      normalizedOptions.push({ ...opt, id: uniqueId })
    }
    if (normalizedOptions.length === 0) {
      throw new Error('At least one valid option with a non-empty label is required.')
    }

    const now = new Date().toISOString()
    const id = `dec_${randomUUID().replace(/-/g, '').slice(0, 12)}`
    const record: DecisionRecord = {
      id,
      title,
      summary: input.summary.trim(),
      options: normalizedOptions,
      contextFiles: (input.contextFiles ?? [])
        .map((f) => f.trim())
        .filter((f) => f.length > 0),
      allowCustomReply: input.allowCustomReply !== false,
      status: 'pending',
      createdAt: now,
      updatedAt: now
    }

    if (input.budget && (input.budget.spent || input.budget.limit || input.budget.warning)) {
      record.budget = {
        ...(input.budget.spent ? { spent: input.budget.spent.trim() } : {}),
        ...(input.budget.limit ? { limit: input.budget.limit.trim() } : {}),
        ...(input.budget.warning ? { warning: input.budget.warning.trim() } : {})
      }
    }
    if (input.workspace?.trim()) record.workspace = input.workspace.trim()
    if (input.workspaceId?.trim()) record.workspaceId = input.workspaceId.trim()
    if (input.workspacePath?.trim()) record.workspacePath = input.workspacePath.trim()
    if (input.projectName?.trim()) record.projectName = input.projectName.trim()
    if (input.agent?.trim()) record.agent = input.agent.trim()
    if (input.terminalId?.trim()) record.terminalId = input.terminalId.trim()
    if (input.taskRef?.trim()) record.taskRef = input.taskRef.trim()

    this.records.set(id, record)
    void this.schedulePersist()
    this.notifyChange()
    return this.withRuntimeMeta(record)
  }

  get(id: string): DecisionRecord | null {
    const record = this.records.get(id)
    return record ? this.withRuntimeMeta(record) : null
  }

  list(filter?: { status?: 'all' | DecisionStatus; workspace?: string; limit?: number }): DecisionRecord[] {
    const statusFilter = filter?.status ?? 'all'
    const workspaceFilter = filter?.workspace?.trim().toLowerCase()
    const all = Array.from(this.records.values())
      .filter((r) => {
        if (statusFilter !== 'all' && r.status !== statusFilter) return false
        if (workspaceFilter) {
          const ws = (r.workspace ?? '').toLowerCase()
          const proj = (r.projectName ?? '').toLowerCase()
          const wsId = (r.workspaceId ?? '').toLowerCase()
          if (!ws.includes(workspaceFilter) && !proj.includes(workspaceFilter) && wsId !== workspaceFilter) {
            return false
          }
        }
        return true
      })
      .sort((a, b) => {
        // Pending decisions newest first, then history newest updated first
        if (a.status === 'pending' && b.status !== 'pending') return -1
        if (a.status !== 'pending' && b.status === 'pending') return 1
        return b.createdAt.localeCompare(a.createdAt)
      })
      .map((r) => this.withRuntimeMeta(r))

    if (filter?.limit && filter.limit > 0) {
      return all.slice(0, filter.limit)
    }
    return all
  }

  counts(): { pending: number; history: number; waitingAgents: number } {
    let pending = 0
    let history = 0
    for (const rec of this.records.values()) {
      if (rec.status === 'pending') pending++
      else history++
    }
    let waitingAgents = 0
    for (const set of this.waiters.values()) {
      waitingAgents += set.size
    }
    return { pending, history, waitingAgents }
  }

  resolveDecision(input: {
    decisionId: string
    mode: ResolutionMode
    selectedOptionId?: string
    comment?: string
  }): DecisionRecord {
    const record = this.records.get(input.decisionId)
    if (!record) {
      throw new Error(`Decision not found: ${input.decisionId}`)
    }

    const comment = (input.comment ?? '').trim()
    let selectedOptionId: string | null = null
    let selectedLabel: string | null = null
    let nextStatus: DecisionStatus = 'decided'

    if (input.mode === 'option') {
      const chosen = record.options.find((o) => o.id === input.selectedOptionId)
      if (!chosen) {
        throw new Error(`Unknown option "${input.selectedOptionId ?? ''}" for decision ${record.id}`)
      }
      selectedOptionId = chosen.id
      selectedLabel = chosen.label
      nextStatus = 'decided'
    } else if (input.mode === 'custom') {
      if (!record.allowCustomReply) {
        throw new Error(`Custom replies are disabled for decision ${record.id}`)
      }
      if (!comment) {
        throw new Error('Custom reply requires a non-empty instruction or rejection reason.')
      }
      nextStatus = 'decided'
    } else {
      nextStatus = 'dismissed'
    }

    const now = new Date().toISOString()
    const resolution: DecisionResolution = {
      mode: input.mode,
      selectedOptionId,
      selectedLabel,
      comment,
      decidedAt: now
    }

    record.status = nextStatus
    record.resolution = resolution
    record.updatedAt = now
    this.pruneHistory()

    const updated = this.withRuntimeMeta(record)
    this.wakeWaiters(record.id, { timedOut: false, aborted: false, record: updated })
    void this.schedulePersist()
    this.notifyChange()
    return updated
  }

  reopen(decisionId: string): DecisionRecord {
    const record = this.records.get(decisionId)
    if (!record) throw new Error(`Decision not found: ${decisionId}`)
    record.status = 'pending'
    delete record.resolution
    record.updatedAt = new Date().toISOString()
    void this.schedulePersist()
    this.notifyChange()
    return this.withRuntimeMeta(record)
  }

  remove(decisionId: string): boolean {
    const existing = this.records.get(decisionId)
    if (!existing) return false
    this.records.delete(decisionId)
    const active = this.waiters.get(decisionId)
    if (active) {
      this.waiters.delete(decisionId)
      for (const entry of active) {
        if (entry.timer) clearTimeout(entry.timer)
        entry.cleanupAbort?.()
        entry.resolve({ timedOut: false, aborted: true, record: this.withRuntimeMeta(existing) })
      }
    }
    void this.schedulePersist()
    this.notifyChange()
    return true
  }

  clearArchived(): number {
    let removed = 0
    for (const [id, rec] of this.records.entries()) {
      if (rec.status !== 'pending') {
        this.records.delete(id)
        removed++
      }
    }
    if (removed > 0) {
      void this.schedulePersist()
      this.notifyChange()
    }
    return removed
  }

  waitForDecision(decisionId: string, waitMs: number, signal?: AbortSignal): Promise<WaitOutcome> {
    const existing = this.records.get(decisionId)
    if (!existing) {
      return Promise.reject(new Error(`Decision not found: ${decisionId}`))
    }
    if (existing.status !== 'pending') {
      return Promise.resolve({
        timedOut: false,
        aborted: false,
        record: this.withRuntimeMeta(existing)
      })
    }
    if (waitMs <= 0) {
      return Promise.resolve({
        timedOut: true,
        aborted: false,
        record: this.withRuntimeMeta(existing)
      })
    }
    if (signal?.aborted) {
      return Promise.resolve({
        timedOut: false,
        aborted: true,
        record: this.withRuntimeMeta(existing)
      })
    }

    return new Promise<WaitOutcome>((resolve) => {
      let set = this.waiters.get(decisionId)
      if (!set) {
        set = new Set()
        this.waiters.set(decisionId, set)
      }

      const entry: WaiterEntry = {
        resolve,
        timer: null,
        cleanupAbort: null
      }

      const detach = () => {
        if (entry.timer) {
          clearTimeout(entry.timer)
          entry.timer = null
        }
        entry.cleanupAbort?.()
        entry.cleanupAbort = null
        const bucket = this.waiters.get(decisionId)
        if (bucket) {
          bucket.delete(entry)
          if (bucket.size === 0) this.waiters.delete(decisionId)
        }
      }

      entry.timer = setTimeout(() => {
        detach()
        this.notifyChange()
        const latest = this.records.get(decisionId) ?? existing
        resolve({
          timedOut: true,
          aborted: false,
          record: this.withRuntimeMeta(latest)
        })
      }, waitMs)

      if (signal) {
        const onAbort = () => {
          detach()
          this.notifyChange()
          const latest = this.records.get(decisionId) ?? existing
          resolve({
            timedOut: false,
            aborted: true,
            record: this.withRuntimeMeta(latest)
          })
        }
        signal.addEventListener('abort', onAbort, { once: true })
        entry.cleanupAbort = () => signal.removeEventListener('abort', onAbort)
      }

      set.add(entry)
      this.notifyChange()
    })
  }

  cancelAllWaiters(): void {
    for (const [id, bucket] of this.waiters.entries()) {
      const rec = this.records.get(id)
      for (const entry of bucket) {
        if (entry.timer) clearTimeout(entry.timer)
        entry.cleanupAbort?.()
        if (rec) {
          entry.resolve({ timedOut: false, aborted: true, record: this.withRuntimeMeta(rec) })
        }
      }
    }
    this.waiters.clear()
  }

  private wakeWaiters(decisionId: string, outcome: WaitOutcome): void {
    const bucket = this.waiters.get(decisionId)
    if (!bucket) return
    this.waiters.delete(decisionId)
    for (const entry of bucket) {
      if (entry.timer) clearTimeout(entry.timer)
      entry.cleanupAbort?.()
      entry.resolve(outcome)
    }
  }
}

export function formatSingleAdrEntry(record: DecisionRecord): string {
  const lines: string[] = []
  const statusTag =
    record.status === 'decided'
      ? record.resolution?.mode === 'custom'
        ? 'Decided (Custom Instruction)'
        : 'Decided'
      : record.status === 'dismissed'
        ? 'Dismissed / Deferred'
        : 'Pending'

  lines.push(`## ${record.title}`)
  lines.push('')
  lines.push(`- **Decision ID**: \`${record.id}\``)
  lines.push(`- **Status**: ${statusTag}`)
  lines.push(`- **Created**: ${record.createdAt}`)
  if (record.resolution?.decidedAt) {
    lines.push(`- **Decided**: ${record.resolution.decidedAt}`)
  }
  if (record.workspace) lines.push(`- **Workspace**: ${record.workspace}`)
  if (record.agent) lines.push(`- **Agent**: ${record.agent}`)
  if (record.taskRef) lines.push(`- **Task Ref**: ${record.taskRef}`)
  if (record.budget) {
    const parts = [
      record.budget.spent ? `Spent ${record.budget.spent}` : null,
      record.budget.limit ? `Limit ${record.budget.limit}` : null,
      record.budget.warning ? `Note: ${record.budget.warning}` : null
    ].filter(Boolean)
    if (parts.length > 0) lines.push(`- **Budget**: ${parts.join(' · ')}`)
  }
  if (record.contextFiles.length > 0) {
    lines.push(`- **Context Files**: ${record.contextFiles.map((f) => `\`${f}\``).join(', ')}`)
  }

  lines.push('')
  lines.push('### Context')
  lines.push('')
  lines.push(record.summary || '_No additional summary provided._')
  lines.push('')

  lines.push('### Options Considered')
  lines.push('')
  for (const opt of record.options) {
    const isChosen = record.resolution?.selectedOptionId === opt.id
    const badges = [
      isChosen ? '**[SELECTED]**' : null,
      opt.recommended ? '_(Agent Recommended)_' : null,
      opt.risk ? `Risk: \`${opt.risk}\`` : null
    ].filter(Boolean)
    lines.push(`- **${opt.id} — ${opt.label}**${badges.length ? ' ' + badges.join(' ') : ''}`)
    if (opt.description) lines.push(`  - ${opt.description}`)
    if (opt.pros && opt.pros.length > 0) lines.push(`  - Pros: ${opt.pros.join('; ')}`)
    if (opt.cons && opt.cons.length > 0) lines.push(`  - Cons: ${opt.cons.join('; ')}`)
  }
  lines.push('')

  if (record.resolution) {
    lines.push('### Outcome')
    lines.push('')
    if (record.resolution.mode === 'option' && record.resolution.selectedOptionId) {
      lines.push(
        `- **Chosen Option**: \`${record.resolution.selectedOptionId}\` — ${record.resolution.selectedLabel ?? ''}`
      )
    } else if (record.resolution.mode === 'custom') {
      lines.push('- **Chosen Mode**: Custom instruction / override')
    } else {
      lines.push('- **Chosen Mode**: Deferred / skipped')
    }
    if (record.resolution.comment) {
      lines.push(`- **Instruction / Comment**: ${record.resolution.comment}`)
    }
    lines.push('')
  }

  lines.push('---')
  lines.push('')
  return lines.join('\n')
}

export function formatDecisionsAsMarkdown(records: readonly DecisionRecord[], heading = 'Decision Gate Log'): string {
  const header = [
    `# ${heading}`,
    '',
    `> Exported by Orca **Decision Gate** at ${new Date().toISOString()} (${records.length} record${records.length === 1 ? '' : 's'})`,
    '',
    '---',
    ''
  ].join('\n')

  if (records.length === 0) {
    return `${header}_No decisions recorded._\n`
  }

  return header + records.map((r) => formatSingleAdrEntry(r)).join('')
}
