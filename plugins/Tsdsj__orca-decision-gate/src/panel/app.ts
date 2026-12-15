import { getMessages, resolveLocale, type LocaleCode, type Messages } from '../i18n.ts'
import type {
  DecisionOption,
  DecisionRecord,
  FilePreviewResult,
  GateSnapshot
} from '../protocol.ts'
import { escapeHtml, renderMarkdown } from './markdown.ts'
import { getRuleSnippet, RULE_SNIPPETS } from './snippets.ts'

const DRAFT_STORAGE_KEY = 'decision-gate:panel-state:v1'

interface PersistedUiState {
  activeTab: 'pending' | 'history'
  workspaceFilter: string
  selectedOptions: Record<string, string>
  comments: Record<string, string>
  customMode: Record<string, boolean>
  expandedSummaries: Record<string, boolean>
}

interface PreviewDrawerState {
  decisionId: string
  filePath: string
  loading: boolean
  result: FilePreviewResult | null
  error: string | null
}

interface PanelState {
  snapshot: GateSnapshot | null
  loading: boolean
  error: string | null
  locale: LocaleCode
  activeTab: 'pending' | 'history'
  workspaceFilter: string
  searchQuery: string
  focusedDecisionId: string | null
  selectedOptions: Record<string, string>
  comments: Record<string, string>
  customMode: Record<string, boolean>
  expandedSummaries: Record<string, boolean>
  submittingIds: Set<string>
  preview: PreviewDrawerState | null
  guideOpen: boolean
  guideSnippetId: 'standard' | 'coordinator'
  toast: { text: string; isError?: boolean } | null
}

const ICONS = {
  gate: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V11M12 11L6 5M12 11L18 5M6 10V5H11M18 10V5H13M4 20H20"/></svg>',
  gateLg: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V11M12 11L6 5M12 11L18 5M6 10V5H11M18 10V5H13M4 20H20"/></svg>',
  book: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>',
  download: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  refresh: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>',
  folder: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>',
  file: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/></svg>',
  jump: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
  copy: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
  check: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  close: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  chevronDown: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
  chevronRight: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
  trash: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>'
}

function loadDrafts(): PersistedUiState {
  const fallback: PersistedUiState = {
    activeTab: 'pending',
    workspaceFilter: '__all__',
    selectedOptions: {},
    comments: {},
    customMode: {},
    expandedSummaries: {}
  }
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<PersistedUiState>
    return {
      activeTab: parsed.activeTab === 'history' ? 'history' : 'pending',
      workspaceFilter: typeof parsed.workspaceFilter === 'string' ? parsed.workspaceFilter : '__all__',
      selectedOptions:
        parsed.selectedOptions && typeof parsed.selectedOptions === 'object' ? parsed.selectedOptions : {},
      comments: parsed.comments && typeof parsed.comments === 'object' ? parsed.comments : {},
      customMode: parsed.customMode && typeof parsed.customMode === 'object' ? parsed.customMode : {},
      expandedSummaries:
        parsed.expandedSummaries && typeof parsed.expandedSummaries === 'object' ? parsed.expandedSummaries : {}
    }
  } catch {
    return fallback
  }
}

function saveDrafts(state: PanelState): void {
  try {
    const payload: PersistedUiState = {
      activeTab: state.activeTab,
      workspaceFilter: state.workspaceFilter,
      selectedOptions: state.selectedOptions,
      comments: state.comments,
      customMode: state.customMode,
      expandedSummaries: state.expandedSummaries
    }
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage quota or sandbox restrictions in browser clients
  }
}

/**
 * Copies text inside a user gesture using `document.execCommand('copy')`,
 * which works inside Orca isolated plugin frames where `navigator.clipboard` is blocked.
 */
function copyTextInGesture(text: string): boolean {
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.top = '-9999px'
  ta.style.left = '-9999px'
  document.body.appendChild(ta)
  ta.select()
  ta.setSelectionRange(0, text.length)
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  document.body.removeChild(ta)
  return ok
}

function formatRelativeTime(iso: string, msg: Messages): string {
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 45) return msg.timeJustNow
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return msg.timeMinutesAgo(mins)
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return msg.timeHoursAgo(hrs)
  return msg.timeDaysAgo(Math.floor(hrs / 24))
}

function defaultOptionId(decision: DecisionRecord): string | null {
  const rec = decision.options.find((o) => o.recommended)
  return rec?.id ?? decision.options[0]?.id ?? null
}

function groupKeyFor(decision: DecisionRecord, msg: Messages): string {
  if (decision.projectName && decision.workspace) {
    if (decision.workspace.toLowerCase().includes(decision.projectName.toLowerCase())) {
      return decision.workspace
    }
    return `${decision.projectName} / ${decision.workspace}`
  }
  return decision.workspace || decision.projectName || msg.workspaceUnscoped
}

function formatExportMarkdownSync(records: readonly DecisionRecord[]): string {
  const lines: string[] = [
    '# Decision Gate Log',
    '',
    `> Exported at ${new Date().toISOString()} (${records.length} record${records.length === 1 ? '' : 's'})`,
    '',
    '---',
    ''
  ]
  for (const r of records) {
    lines.push(`## ${r.title}`)
    lines.push('')
    lines.push(`- **ID**: \`${r.id}\``)
    lines.push(`- **Status**: ${r.status}`)
    if (r.workspace) lines.push(`- **Workspace**: ${r.workspace}`)
    if (r.agent) lines.push(`- **Agent**: ${r.agent}`)
    if (r.taskRef) lines.push(`- **Task Ref**: ${r.taskRef}`)
    lines.push(`- **Created**: ${r.createdAt}`)
    if (r.resolution?.decidedAt) lines.push(`- **Decided**: ${r.resolution.decidedAt}`)
    lines.push('')
    lines.push('### Context')
    lines.push('')
    lines.push(r.summary || '_No summary_')
    lines.push('')
    if (r.resolution) {
      lines.push('### Outcome')
      lines.push('')
      if (r.resolution.mode === 'option') {
        lines.push(`- **Selected**: \`${r.resolution.selectedOptionId ?? ''}\` — ${r.resolution.selectedLabel ?? ''}`)
      } else {
        lines.push(`- **Mode**: ${r.resolution.mode}`)
      }
      if (r.resolution.comment) {
        lines.push(`- **Instruction / Comment**: ${r.resolution.comment}`)
      }
      lines.push('')
    }
    lines.push('---')
    lines.push('')
  }
  return lines.join('\n')
}

const persisted = loadDrafts()
const initialLocale = resolveLocale(typeof orca !== 'undefined' ? orca.locale : navigator.language)

const state: PanelState = {
  snapshot: null,
  loading: true,
  error: null,
  locale: initialLocale,
  activeTab: persisted.activeTab,
  workspaceFilter: persisted.workspaceFilter,
  searchQuery: '',
  focusedDecisionId: null,
  selectedOptions: persisted.selectedOptions,
  comments: persisted.comments,
  customMode: persisted.customMode,
  expandedSummaries: persisted.expandedSummaries,
  submittingIds: new Set(),
  preview: null,
  guideOpen: false,
  guideSnippetId: 'standard',
  toast: null
}

let toastTimer: ReturnType<typeof setTimeout> | null = null

function showToast(text: string, isError = false): void {
  state.toast = { text, isError }
  if (toastTimer) clearTimeout(toastTimer)
  renderToastOnly()
  toastTimer = setTimeout(() => {
    toastTimer = null
    state.toast = null
    renderToastOnly()
  }, 2600)
}

function renderToastOnly(): void {
  const root = document.getElementById('app')
  if (!root) return
  const existing = root.querySelector('.dg-toast')
  if (!state.toast) {
    existing?.remove()
    return
  }
  const el = existing ?? document.createElement('div')
  el.className = `dg-toast${state.toast.isError ? ' is-error' : ''}`
  el.textContent = state.toast.text
  if (!existing) root.appendChild(el)
}

function getVisibleDecisions(msg: Messages): DecisionRecord[] {
  const all = state.snapshot?.decisions ?? []
  const byTab = all.filter((d) => (state.activeTab === 'pending' ? d.status === 'pending' : d.status !== 'pending'))
  const byWs =
    state.workspaceFilter === '__all__'
      ? byTab
      : byTab.filter((d) => groupKeyFor(d, msg) === state.workspaceFilter)
  const q = state.searchQuery.trim().toLowerCase()
  if (!q) return byWs
  return byWs.filter((d) => {
    const hay = [
      d.title,
      d.summary,
      d.workspace ?? '',
      d.projectName ?? '',
      d.agent ?? '',
      d.taskRef ?? '',
      ...d.options.map((o) => `${o.id} ${o.label}`)
    ]
      .join(' ')
      .toLowerCase()
    return hay.includes(q)
  })
}

function ensureSelectionsAndFocus(msg: Messages): void {
  const all = state.snapshot?.decisions ?? []
  const existingIds = new Set(all.map((d) => d.id))

  // Clean up drafts for deleted records
  for (const key of Object.keys(state.selectedOptions)) {
    if (!existingIds.has(key)) delete state.selectedOptions[key]
  }
  for (const key of Object.keys(state.comments)) {
    if (!existingIds.has(key)) delete state.comments[key]
  }

  for (const rec of all) {
    if (rec.status === 'pending' && !state.selectedOptions[rec.id]) {
      const def = defaultOptionId(rec)
      if (def) state.selectedOptions[rec.id] = def
    }
  }

  const visiblePending = getVisibleDecisions(msg).filter((d) => d.status === 'pending')
  if (
    !state.focusedDecisionId ||
    !visiblePending.some((d) => d.id === state.focusedDecisionId)
  ) {
    state.focusedDecisionId = visiblePending[0]?.id ?? null
  }
}

function getRiskPill(opt: DecisionOption, msg: Messages): string {
  if (!opt.risk) return ''
  const cls =
    opt.risk === 'high' ? 'is-risk-high' : opt.risk === 'medium' ? 'is-risk-medium' : 'is-risk-low'
  const label = opt.risk === 'high' ? msg.riskHigh : opt.risk === 'medium' ? msg.riskMedium : msg.riskLow
  return `<span class="dg-pill ${cls}">${escapeHtml(label)}</span>`
}

function renderPendingCard(decision: DecisionRecord, indexInView: number, msg: Messages): string {
  const isFocused = state.focusedDecisionId === decision.id
  const isWaiting = (decision.waitersCount ?? 0) > 0
  const selectedId = state.selectedOptions[decision.id] ?? defaultOptionId(decision) ?? ''
  const comment = state.comments[decision.id] ?? ''
  const isCustom = state.customMode[decision.id] === true && decision.allowCustomReply
  const isSubmitting = state.submittingIds.has(decision.id)
  const summaryExpanded =
    decision.id in state.expandedSummaries
      ? state.expandedSummaries[decision.id]
      : indexInView === 0 || decision.summary.length <= 220

  const metaPills: string[] = []
  if (isWaiting) {
    metaPills.push(
      `<span class="dg-pill is-waiting"><span class="dg-dot is-pulse"></span>${escapeHtml(msg.badgeAgentWaiting)}</span>`
    )
  }
  if (decision.agent) {
    metaPills.push(`<span class="dg-pill is-agent">${escapeHtml(decision.agent)}</span>`)
  }
  if (decision.taskRef) {
    metaPills.push(`<span class="dg-pill">${escapeHtml(decision.taskRef)}</span>`)
  }
  if (decision.budget) {
    const budgetText = [
      decision.budget.spent && decision.budget.limit
        ? `${decision.budget.spent} / ${decision.budget.limit}`
        : decision.budget.spent || decision.budget.limit || '',
      decision.budget.warning || ''
    ]
      .filter(Boolean)
      .join(' · ')
    if (budgetText) {
      metaPills.push(`<span class="dg-pill is-budget" title="${escapeHtml(msg.budgetLabel)}">${escapeHtml(budgetText)}</span>`)
    }
  }

  const filesHtml =
    decision.contextFiles.length > 0
      ? `<div class="dg-files-row">${decision.contextFiles
          .map(
            (file) =>
              `<button type="button" class="dg-file-chip" data-action="preview-file" data-id="${escapeHtml(decision.id)}" data-file="${escapeHtml(file)}" title="${escapeHtml(msg.btnPreview)}: ${escapeHtml(file)}">${ICONS.file}<span>${escapeHtml(file)}</span></button>`
          )
          .join('')}</div>`
      : ''

  const optionsHtml = decision.options
    .map((opt, idx) => {
      const selected = !isCustom && selectedId === opt.id
      const keyBadge = isFocused && idx < 9 ? `<span class="dg-kbd">${idx + 1}</span>` : ''
      const recBadge = opt.recommended
        ? `<span class="dg-pill is-recommended">${escapeHtml(msg.badgeRecommended)}</span>`
        : ''
      const riskBadge = getRiskPill(opt, msg)
      const descHtml = opt.description ? `<p class="dg-option-desc">${escapeHtml(opt.description)}</p>` : ''
      const prosConsItems: string[] = []
      if (opt.pros) {
        for (const pro of opt.pros) {
          prosConsItems.push(
            `<div class="dg-pc-item is-pro"><span class="dg-pc-sign">+</span><span>${escapeHtml(pro)}</span></div>`
          )
        }
      }
      if (opt.cons) {
        for (const con of opt.cons) {
          prosConsItems.push(
            `<div class="dg-pc-item is-con"><span class="dg-pc-sign">−</span><span>${escapeHtml(con)}</span></div>`
          )
        }
      }
      const prosConsHtml =
        prosConsItems.length > 0 ? `<div class="dg-pros-cons">${prosConsItems.join('')}</div>` : ''

      return `
        <button
          type="button"
          class="dg-option${selected ? ' is-selected' : ''}"
          data-action="select-option"
          data-id="${escapeHtml(decision.id)}"
          data-option="${escapeHtml(opt.id)}"
          aria-pressed="${selected ? 'true' : 'false'}"
        >
          <div class="dg-option-top">
            <div class="dg-option-head">
              <span class="dg-radio"></span>
              <span class="dg-option-id">${escapeHtml(opt.id)}</span>
              <span class="dg-option-label">${escapeHtml(opt.label)}</span>
            </div>
            ${keyBadge}
          </div>
          ${recBadge || riskBadge ? `<div class="dg-option-subbadges">${recBadge}${riskBadge}</div>` : ''}
          ${descHtml}
          ${prosConsHtml}
        </button>`
    })
    .join('')

  const canJump = Boolean(decision.terminalId || decision.workspaceId)
  const selectedOpt = decision.options.find((o) => o.id === selectedId)
  const primaryLabel = isCustom
    ? msg.btnCustomReply
    : selectedOpt
      ? `${msg.btnApprove} (${selectedOpt.id})`
      : msg.btnApprove
  const primaryDisabled =
    isSubmitting || (isCustom ? comment.trim().length === 0 : !selectedOpt)

  return `
    <article
      class="dg-card${isFocused ? ' is-focused' : ''}${isWaiting ? ' is-waiting' : ''}"
      data-card-id="${escapeHtml(decision.id)}"
    >
      <div class="dg-card-meta">
        <div class="dg-meta-left">${metaPills.join('')}</div>
        <div class="dg-meta-right">
          <span class="dg-time">${escapeHtml(formatRelativeTime(decision.createdAt, msg))}</span>
          ${
            canJump
              ? `<button type="button" class="dg-icon-btn" data-action="jump-source" data-id="${escapeHtml(decision.id)}" title="${escapeHtml(msg.btnJumpSource)}">${ICONS.jump}</button>`
              : ''
          }
        </div>
      </div>

      <h3 class="dg-card-title">${escapeHtml(decision.title)}</h3>

      ${
        decision.summary
          ? `<div class="dg-summary-box">
              <button type="button" class="dg-summary-toggle" data-action="toggle-summary" data-id="${escapeHtml(decision.id)}">
                ${summaryExpanded ? ICONS.chevronDown : ICONS.chevronRight}
                <span>${escapeHtml(summaryExpanded ? msg.btnCollapseSummary : msg.btnExpandSummary)}</span>
              </button>
              ${summaryExpanded ? `<div class="dg-summary-body">${renderMarkdown(decision.summary)}</div>` : ''}
            </div>`
          : ''
      }

      ${filesHtml}

      <div class="dg-options">${optionsHtml}</div>

      <div class="dg-action-dock">
        <textarea
          class="dg-textarea"
          rows="${isCustom ? 3 : 2}"
          data-comment-for="${escapeHtml(decision.id)}"
          placeholder="${escapeHtml(isCustom ? msg.customReplyPlaceholder : msg.commentPlaceholder)}"
        >${escapeHtml(comment)}</textarea>
        <div class="dg-btn-row">
          <button
            type="button"
            class="dg-btn is-primary"
            data-action="${isCustom ? 'submit-custom' : 'submit-option'}"
            data-id="${escapeHtml(decision.id)}"
            ${primaryDisabled ? 'disabled' : ''}
          >
            ${ICONS.check}
            <span>${escapeHtml(primaryLabel)}</span>
          </button>
          ${
            decision.allowCustomReply
              ? `<button
                  type="button"
                  class="dg-btn"
                  data-action="toggle-custom"
                  data-id="${escapeHtml(decision.id)}"
                  ${isSubmitting ? 'disabled' : ''}
                >${escapeHtml(isCustom ? msg.btnApprove : msg.btnCustomReply)}</button>`
              : ''
          }
          <button
            type="button"
            class="dg-btn is-ghost"
            data-action="dismiss-decision"
            data-id="${escapeHtml(decision.id)}"
            ${isSubmitting ? 'disabled' : ''}
          >${escapeHtml(msg.btnDismiss)}</button>
        </div>
      </div>
    </article>`
}

function renderHistoryCard(decision: DecisionRecord, msg: Messages): string {
  const res = decision.resolution
  const isDismissed = decision.status === 'dismissed' || res?.mode === 'dismissed'
  const isCustom = res?.mode === 'custom'
  const statusPill = isDismissed
    ? `<span class="dg-pill is-dismissed">${escapeHtml(msg.badgeDismissed)}</span>`
    : isCustom
      ? `<span class="dg-pill is-decided">${escapeHtml(msg.badgeCustom)}</span>`
      : `<span class="dg-pill is-decided">${escapeHtml(msg.badgeDecided)}</span>`

  const outcomeTitle = isDismissed
    ? msg.badgeDismissed
    : isCustom
      ? msg.badgeCustom
      : `${msg.selectedOptionPrefix}: ${res?.selectedOptionId ?? ''} — ${res?.selectedLabel ?? ''}`

  const filesHtml =
    decision.contextFiles.length > 0
      ? `<div class="dg-files-row">${decision.contextFiles
          .map(
            (file) =>
              `<button type="button" class="dg-file-chip" data-action="preview-file" data-id="${escapeHtml(decision.id)}" data-file="${escapeHtml(file)}">${ICONS.file}<span>${escapeHtml(file)}</span></button>`
          )
          .join('')}</div>`
      : ''

  return `
    <article class="dg-card" data-card-id="${escapeHtml(decision.id)}">
      <div class="dg-card-meta">
        <div class="dg-meta-left">
          ${statusPill}
          ${decision.agent ? `<span class="dg-pill is-agent">${escapeHtml(decision.agent)}</span>` : ''}
          ${decision.taskRef ? `<span class="dg-pill">${escapeHtml(decision.taskRef)}</span>` : ''}
        </div>
        <div class="dg-meta-right">
          <span class="dg-time">${escapeHtml(formatRelativeTime(res?.decidedAt ?? decision.updatedAt, msg))}</span>
        </div>
      </div>

      <h3 class="dg-card-title">${escapeHtml(decision.title)}</h3>

      <div class="dg-outcome-box${isDismissed ? ' is-dismissed' : ''}">
        <div class="dg-outcome-main">${escapeHtml(outcomeTitle)}</div>
        ${res?.comment ? `<div class="dg-outcome-comment">${escapeHtml(res.comment)}</div>` : ''}
      </div>

      ${filesHtml}

      <div class="dg-history-footer">
        <div class="dg-btn-row">
          <button type="button" class="dg-btn is-sm" data-action="write-single-adr" data-id="${escapeHtml(decision.id)}">${escapeHtml(msg.btnExportAdr)}</button>
          <button type="button" class="dg-btn is-sm is-ghost" data-action="reopen-decision" data-id="${escapeHtml(decision.id)}">${escapeHtml(msg.btnReopen)}</button>
        </div>
        <button type="button" class="dg-icon-btn" data-action="delete-decision" data-id="${escapeHtml(decision.id)}" title="${escapeHtml(msg.btnDelete)}">${ICONS.trash}</button>
      </div>
    </article>`
}

function renderEmptyState(msg: Messages): string {
  if (state.activeTab === 'history') {
    return `
      <div class="dg-empty">
        <div class="dg-empty-emblem">${ICONS.gateLg}</div>
        <h2>${escapeHtml(msg.emptyHistoryTitle)}</h2>
        <p>${escapeHtml(msg.emptyHistoryDesc)}</p>
      </div>`
  }

  const snippet = getRuleSnippet('standard', state.locale)
  return `
    <div class="dg-empty">
      <div class="dg-empty-emblem">${ICONS.gateLg}</div>
      <h2>${escapeHtml(msg.emptyPendingTitle)}</h2>
      <p>${escapeHtml(msg.emptyPendingDesc)}</p>
      <div class="dg-btn-row" style="justify-content:center; margin-top:4px;">
        <button type="button" class="dg-btn is-primary" data-action="copy-snippet" data-snippet="standard">${ICONS.copy}<span>${escapeHtml(msg.btnCopySnippet)}</span></button>
        <button type="button" class="dg-btn" data-action="open-guide">${ICONS.book}<span>${escapeHtml(msg.btnGuide)}</span></button>
      </div>
      <div class="dg-empty-card">
        <div class="dg-header-top">
          <strong style="font-size:11.5px;">${escapeHtml(msg.guideSnippetLabel)}</strong>
        </div>
        <pre class="dg-snippet-pre">${escapeHtml(snippet)}</pre>
      </div>
    </div>`
}

function renderPreviewDrawer(msg: Messages): string {
  const pv = state.preview
  if (!pv) return ''
  const title = pv.result?.displayPath ?? pv.filePath
  const subtitle = pv.result
    ? `${pv.result.language} · ${pv.result.lineCount} lines`
    : pv.filePath

  let bodyHtml = ''
  if (pv.loading) {
    bodyHtml = `<p class="md-p" style="color:var(--dg-muted-fg);">${escapeHtml(msg.previewLoading)}</p>`
  } else if (pv.error) {
    bodyHtml = `<div class="dg-port-warning" style="color:var(--dg-danger);background:var(--dg-danger-bg);border-color:var(--dg-danger-border);">${escapeHtml(msg.previewError)}: ${escapeHtml(pv.error)}</div>`
  } else if (pv.result) {
    const truncBanner = pv.result.truncated
      ? `<div class="dg-port-warning">${escapeHtml(msg.previewTruncated)}</div>`
      : ''
    const rendered =
      pv.result.language === 'markdown'
        ? renderMarkdown(pv.result.content)
        : `<div class="md-code-wrap"><div class="md-code-lang">${escapeHtml(pv.result.language)}</div><pre class="md-code-block"><code>${escapeHtml(pv.result.content)}</code></pre></div>`
    bodyHtml = truncBanner + rendered
  }

  return `
    <div class="dg-drawer-backdrop" data-action="close-drawer-backdrop">
      <section class="dg-drawer" role="dialog" aria-label="${escapeHtml(msg.previewTitle)}">
        <header class="dg-drawer-header">
          <div class="dg-drawer-title">
            <strong>${escapeHtml(title)}</strong>
            <span>${escapeHtml(subtitle)}</span>
          </div>
          <div class="dg-toolbar-actions">
            ${
              pv.result?.canOpenInEditor
                ? `<button type="button" class="dg-btn is-sm" data-action="open-in-editor" data-id="${escapeHtml(pv.decisionId)}" data-file="${escapeHtml(pv.filePath)}">${ICONS.jump}<span>${escapeHtml(msg.btnOpenEditor)}</span></button>`
                : ''
            }
            <button type="button" class="dg-icon-btn" data-action="close-drawer" title="${escapeHtml(msg.btnClose)}">${ICONS.close}</button>
          </div>
        </header>
        <div class="dg-drawer-body">${bodyHtml}</div>
      </section>
    </div>`
}

function renderGuideDrawer(msg: Messages): string {
  if (!state.guideOpen) return ''
  const mcpUrl = state.snapshot?.mcp.url ?? 'http://127.0.0.1:47831/mcp'
  const snippet = getRuleSnippet(state.guideSnippetId, state.locale)
  const tabsHtml = RULE_SNIPPETS.map(
    (s) =>
      `<button type="button" class="dg-chip-tab${state.guideSnippetId === s.id ? ' is-active' : ''}" data-action="select-snippet-tab" data-snippet="${s.id}">${escapeHtml(state.locale === 'zh' ? s.labelZh : s.labelEn)}</button>`
  ).join('')

  return `
    <div class="dg-drawer-backdrop" data-action="close-drawer-backdrop">
      <section class="dg-drawer" role="dialog" aria-label="${escapeHtml(msg.guideTitle)}">
        <header class="dg-drawer-header">
          <div class="dg-drawer-title">
            <strong>${escapeHtml(msg.guideTitle)}</strong>
            <span>${escapeHtml(msg.guideMcpLabel)}</span>
          </div>
          <button type="button" class="dg-icon-btn" data-action="close-drawer" title="${escapeHtml(msg.btnClose)}">${ICONS.close}</button>
        </header>
        <div class="dg-drawer-body">
          <p class="md-p" style="margin-top:0;color:var(--dg-muted-fg);">${escapeHtml(msg.guideSubtitle)}</p>
          <div class="dg-endpoint-row">
            <code>${escapeHtml(mcpUrl)}</code>
            <button type="button" class="dg-btn is-sm" data-action="copy-text" data-text="${escapeHtml(mcpUrl)}">${ICONS.copy}</button>
          </div>
          <div class="dg-summary-box" style="font-size:11.5px;display:flex;flex-direction:column;gap:4px;">
            <div>${escapeHtml(msg.guideStep1)}</div>
            <div>${escapeHtml(msg.guideStep2)}</div>
          </div>
          <div class="dg-snippet-tabs">${tabsHtml}</div>
          <pre class="dg-snippet-pre" style="max-height:240px;">${escapeHtml(snippet)}</pre>
          <div class="dg-btn-row">
            <button type="button" class="dg-btn is-primary" data-action="copy-snippet" data-snippet="${state.guideSnippetId}">${ICONS.copy}<span>${escapeHtml(msg.btnCopySnippet)}</span></button>
          </div>
        </div>
      </section>
    </div>`
}

function render(): void {
  const root = document.getElementById('app')
  if (!root) return

  // Preserve active input focus & cursor if a background push triggers re-render
  const activeEl = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null
  const focusedKey = activeEl?.getAttribute('data-comment-for') ?? (activeEl?.id === 'dg-search' ? '__search__' : null)
  const selStart = activeEl && 'selectionStart' in activeEl ? activeEl.selectionStart : null
  const selEnd = activeEl && 'selectionEnd' in activeEl ? activeEl.selectionEnd : null

  const msg = getMessages(state.locale)
  ensureSelectionsAndFocus(msg)

  const snap = state.snapshot
  const pendingCount = snap?.counts.pending ?? 0
  const historyCount = snap?.counts.history ?? 0
  const mcpOnline = snap?.mcp.running ?? false
  const portMismatch = Boolean(snap && snap.mcp.configuredPort !== snap.mcp.manifestPort)

  // Unique workspace groups for filter dropdown
  const allDecisions = snap?.decisions ?? []
  const groupSet = new Set<string>()
  for (const d of allDecisions) groupSet.add(groupKeyFor(d, msg))
  const groupNames = Array.from(groupSet)
  if (state.workspaceFilter !== '__all__' && !groupSet.has(state.workspaceFilter)) {
    state.workspaceFilter = '__all__'
  }

  const visible = getVisibleDecisions(msg)
  const grouped = new Map<string, DecisionRecord[]>()
  for (const item of visible) {
    const key = groupKeyFor(item, msg)
    const list = grouped.get(key)
    if (list) list.push(item)
    else grouped.set(key, [item])
  }

  let bodyHtml = ''
  if (state.loading && !snap) {
    bodyHtml = `<div class="dg-empty"><p>${escapeHtml(msg.previewLoading)}</p></div>`
  } else if (state.error && !snap) {
    bodyHtml = `<div class="dg-empty"><p style="color:var(--dg-danger);">${escapeHtml(state.error)}</p><button type="button" class="dg-btn" data-action="refresh">${escapeHtml(msg.btnRefresh)}</button></div>`
  } else if (visible.length === 0) {
    bodyHtml = renderEmptyState(msg)
  } else {
    let runningIdx = 0
    const groupsHtml: string[] = []
    for (const [groupLabel, items] of grouped.entries()) {
      const cardsHtml = items
        .map((d) =>
          state.activeTab === 'pending'
            ? renderPendingCard(d, runningIdx++, msg)
            : renderHistoryCard(d, msg)
        )
        .join('')
      groupsHtml.push(`
        <section class="dg-group">
          <div class="dg-group-header">
            <span class="dg-group-title">${ICONS.folder}<span>${escapeHtml(groupLabel)}</span></span>
            <span>${escapeHtml(msg.decisionCountLabel(items.length))}</span>
          </div>
          ${cardsHtml}
        </section>`)
    }
    bodyHtml = groupsHtml.join('')
  }

  const showFilterBar = allDecisions.length > 0
  const showHistoryBar = state.activeTab === 'history' && historyCount > 0

  root.innerHTML = `
    <header class="dg-header">
      <div class="dg-header-top">
        <div class="dg-brand">
          <span class="dg-brand-icon">${ICONS.gate}</span>
          <span class="dg-brand-title">${escapeHtml(msg.appName)}</span>
          <button
            type="button"
            class="dg-mcp-pill ${mcpOnline ? 'is-online' : 'is-offline'}"
            data-action="open-guide"
            title="${escapeHtml(snap?.mcp.url ?? 'http://127.0.0.1:47831/mcp')}"
          >
            <span class="dg-dot${mcpOnline ? ' is-pulse' : ''}"></span>
            <span>${escapeHtml(mcpOnline ? msg.mcpOnline : msg.mcpOffline)}</span>
          </button>
        </div>
        <div class="dg-toolbar-actions">
          <button type="button" class="dg-icon-btn" data-action="open-guide" title="${escapeHtml(msg.btnGuide)}">${ICONS.book}</button>
          <button type="button" class="dg-icon-btn" data-action="save-markdown" title="${escapeHtml(msg.btnSaveMarkdown)}">${ICONS.download}</button>
          <button type="button" class="dg-icon-btn" data-action="refresh" title="${escapeHtml(msg.btnRefresh)}">${ICONS.refresh}</button>
        </div>
      </div>

      ${
        portMismatch && snap
          ? `<div class="dg-port-warning"><span>${escapeHtml(msg.mcpPortMismatch)}</span><code>${escapeHtml(snap.mcp.url)}</code></div>`
          : ''
      }

      <div class="dg-tabs-row">
        <div class="dg-segmented" role="tablist">
          <button type="button" role="tab" class="dg-seg-btn${state.activeTab === 'pending' ? ' is-active' : ''}" data-action="switch-tab" data-tab="pending">
            <span>${escapeHtml(msg.tabPending)}</span>
            <span class="dg-count-badge${pendingCount > 0 ? ' is-pending is-pending-hot' : ''}">${pendingCount}</span>
          </button>
          <button type="button" role="tab" class="dg-seg-btn${state.activeTab === 'history' ? ' is-active' : ''}" data-action="switch-tab" data-tab="history">
            <span>${escapeHtml(msg.tabHistory)}</span>
            <span class="dg-count-badge">${historyCount}</span>
          </button>
        </div>
      </div>

      ${
        showFilterBar
          ? `<div class="dg-filter-row">
              <input id="dg-search" class="dg-input" type="search" value="${escapeHtml(state.searchQuery)}" placeholder="${escapeHtml(msg.searchPlaceholder)}" />
              ${
                groupNames.length > 1
                  ? `<select id="dg-ws-filter" class="dg-select">
                      <option value="__all__"${state.workspaceFilter === '__all__' ? ' selected' : ''}>${escapeHtml(msg.workspaceAll)}</option>
                      ${groupNames
                        .map(
                          (g) =>
                            `<option value="${escapeHtml(g)}"${state.workspaceFilter === g ? ' selected' : ''}>${escapeHtml(g)}</option>`
                        )
                        .join('')}
                    </select>`
                  : ''
              }
            </div>`
          : ''
      }

      ${
        showHistoryBar
          ? `<div class="dg-btn-row" style="justify-content:space-between;">
              <div class="dg-btn-row">
                <button type="button" class="dg-btn is-sm" data-action="save-markdown">${ICONS.download}<span>${escapeHtml(msg.btnSaveMarkdown)}</span></button>
                <button type="button" class="dg-btn is-sm" data-action="write-all-adr">${escapeHtml(msg.btnExportAdr)}</button>
              </div>
              <button type="button" class="dg-btn is-sm is-ghost" data-action="clear-archived">${ICONS.trash}<span>${escapeHtml(msg.btnClearHistory)}</span></button>
            </div>`
          : ''
      }
    </header>

    <main class="dg-main">${bodyHtml}</main>

    <footer class="dg-footer-hint">
      <span>${escapeHtml(msg.shortcutHint)}</span>
    </footer>

    ${renderPreviewDrawer(msg)}
    ${renderGuideDrawer(msg)}
    ${state.toast ? `<div class="dg-toast${state.toast.isError ? ' is-error' : ''}">${escapeHtml(state.toast.text)}</div>` : ''}
  `

  // Restore cursor focus smoothly if user was typing when an event update arrived
  if (focusedKey) {
    const target =
      focusedKey === '__search__'
        ? (document.getElementById('dg-search') as HTMLInputElement | null)
        : (root.querySelector(`textarea[data-comment-for="${CSS.escape(focusedKey)}"]`) as HTMLTextAreaElement | null)
    if (target) {
      target.focus()
      if (selStart !== null && selEnd !== null) {
        try {
          target.setSelectionRange(selStart, selEnd)
        } catch {
          // ignore
        }
      }
    }
  }
}

async function fetchSnapshot(refreshWorkspaces = false): Promise<void> {
  try {
    state.snapshot = await orca.plugin.request('gate.snapshot', {
      refreshWorkspaces,
      locale: typeof orca !== 'undefined' ? orca.locale : undefined
    })
    state.error = null
  } catch (error) {
    state.error = error instanceof Error ? error.message : String(error)
  } finally {
    state.loading = false
    render()
  }
}

async function submitResolution(
  decisionId: string,
  mode: 'option' | 'custom' | 'dismissed'
): Promise<void> {
  const msg = getMessages(state.locale)
  if (state.submittingIds.has(decisionId)) return
  const decision = state.snapshot?.decisions.find((d) => d.id === decisionId)
  if (!decision) return

  const comment = (state.comments[decisionId] ?? '').trim()
  const selectedOptionId =
    mode === 'option' ? state.selectedOptions[decisionId] ?? defaultOptionId(decision) ?? undefined : undefined

  if (mode === 'option' && !selectedOptionId) return
  if (mode === 'custom' && !comment) return

  state.submittingIds.add(decisionId)
  render()

  try {
    const res = await orca.plugin.request('gate.resolve', {
      decisionId,
      mode,
      selectedOptionId,
      comment
    })
    state.snapshot = res.snapshot
    delete state.comments[decisionId]
    delete state.customMode[decisionId]
    saveDrafts(state)
    showToast(
      mode === 'option' ? msg.toastApproved : mode === 'custom' ? msg.toastCustomSent : msg.toastDismissed
    )
  } catch (error) {
    showToast(error instanceof Error ? error.message : String(error), true)
  } finally {
    state.submittingIds.delete(decisionId)
    render()
  }
}

async function openPreview(decisionId: string, filePath: string): Promise<void> {
  state.guideOpen = false
  state.preview = {
    decisionId,
    filePath,
    loading: true,
    result: null,
    error: null
  }
  render()

  try {
    const result = await orca.plugin.request('gate.previewFile', { decisionId, filePath })
    if (state.preview && state.preview.decisionId === decisionId && state.preview.filePath === filePath) {
      state.preview = { decisionId, filePath, loading: false, result, error: null }
      render()
    }
  } catch (error) {
    if (state.preview && state.preview.decisionId === decisionId && state.preview.filePath === filePath) {
      state.preview = {
        decisionId,
        filePath,
        loading: false,
        result: null,
        error: error instanceof Error ? error.message : String(error)
      }
      render()
    }
  }
}

function handleSaveMarkdownGesture(): void {
  const msg = getMessages(state.locale)
  const records = state.snapshot?.decisions ?? []
  const filtered =
    state.activeTab === 'history'
      ? records.filter((r) => r.status !== 'pending')
      : records
  const markdown = formatExportMarkdownSync(filtered)

  if (orca.files && typeof orca.files.saveAs === 'function') {
    void orca.files
      .saveAs({
        suggestedName: 'decision-gate-log.md',
        mimeType: 'text/markdown',
        data: markdown
      })
      .then((res) => {
        if (res.status === 'saved') showToast(msg.toastExported)
      })
      .catch((error) => {
        showToast(error instanceof Error ? error.message : String(error), true)
      })
    return
  }

  // Fallback for browser clients without orca.files
  if (copyTextInGesture(markdown)) {
    showToast(msg.toastExported)
  }
}

function wireEvents(): void {
  const root = document.getElementById('app')
  if (!root) return

  // Delegated click handler
  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null
    if (!target) return

    // External markdown links
    const extLink = target.closest<HTMLAnchorElement>('a[data-external-url]')
    if (extLink) {
      event.preventDefault()
      const url = extLink.getAttribute('data-external-url')
      if (url && orca.shell) {
        void orca.shell.openExternal(url).catch(() => {})
      }
      return
    }

    // Track focused decision card when clicking inside one
    const cardEl = target.closest<HTMLElement>('[data-card-id]')
    if (cardEl) {
      const cardId = cardEl.getAttribute('data-card-id')
      if (cardId && cardId !== state.focusedDecisionId) {
        const rec = state.snapshot?.decisions.find((d) => d.id === cardId)
        if (rec?.status === 'pending') {
          state.focusedDecisionId = cardId
        }
      }
    }

    const actionEl = target.closest<HTMLElement>('[data-action]')
    if (!actionEl) return
    const action = actionEl.getAttribute('data-action')
    const id = actionEl.getAttribute('data-id') ?? ''
    const msg = getMessages(state.locale)

    switch (action) {
      case 'switch-tab': {
        const tab = actionEl.getAttribute('data-tab')
        if (tab === 'pending' || tab === 'history') {
          state.activeTab = tab
          saveDrafts(state)
          render()
        }
        break
      }
      case 'select-option': {
        const optId = actionEl.getAttribute('data-option')
        if (id && optId) {
          state.focusedDecisionId = id
          state.selectedOptions[id] = optId
          state.customMode[id] = false
          saveDrafts(state)
          render()
        }
        break
      }
      case 'toggle-summary': {
        if (id) {
          const current =
            id in state.expandedSummaries ? state.expandedSummaries[id] : true
          state.expandedSummaries[id] = !current
          saveDrafts(state)
          render()
        }
        break
      }
      case 'toggle-custom': {
        if (id) {
          state.customMode[id] = !state.customMode[id]
          saveDrafts(state)
          render()
          const ta = root.querySelector<HTMLTextAreaElement>(`textarea[data-comment-for="${CSS.escape(id)}"]`)
          ta?.focus()
        }
        break
      }
      case 'submit-option':
        if (id) void submitResolution(id, 'option')
        break
      case 'submit-custom':
        if (id) void submitResolution(id, 'custom')
        break
      case 'dismiss-decision':
        if (id) void submitResolution(id, 'dismissed')
        break
      case 'reopen-decision':
        if (id) {
          void orca.plugin
            .request('gate.reopen', { decisionId: id })
            .then((res) => {
              state.snapshot = res.snapshot
              state.activeTab = 'pending'
              state.focusedDecisionId = id
              saveDrafts(state)
              render()
            })
            .catch((err) => showToast(err instanceof Error ? err.message : String(err), true))
        }
        break
      case 'delete-decision':
        if (id) {
          void orca.plugin
            .request('gate.delete', { decisionId: id })
            .then((res) => {
              state.snapshot = res.snapshot
              render()
            })
            .catch((err) => showToast(err instanceof Error ? err.message : String(err), true))
        }
        break
      case 'clear-archived':
        void orca.plugin
          .request('gate.clearArchived')
          .then((res) => {
            state.snapshot = res.snapshot
            showToast(msg.toastCleared)
            render()
          })
          .catch((err) => showToast(err instanceof Error ? err.message : String(err), true))
        break
      case 'preview-file': {
        const filePath = actionEl.getAttribute('data-file')
        if (id && filePath) void openPreview(id, filePath)
        break
      }
      case 'open-in-editor': {
        const filePath = actionEl.getAttribute('data-file')
        if (id && filePath) {
          void orca.plugin
            .request('gate.openInEditor', { decisionId: id, filePath })
            .then((res) => {
              if (!res.opened) showToast(res.error || msg.toastOpenFailed, true)
            })
            .catch((err) => showToast(err instanceof Error ? err.message : String(err), true))
        }
        break
      }
      case 'jump-source':
        if (id) {
          void orca.plugin
            .request('gate.jumpToSource', { decisionId: id })
            .then((res) => {
              if (!res.jumped) showToast(res.error || msg.toastJumpFailed, true)
            })
            .catch((err) => showToast(err instanceof Error ? err.message : String(err), true))
        }
        break
      case 'save-markdown':
        handleSaveMarkdownGesture()
        break
      case 'write-single-adr':
        if (id) {
          void orca.plugin
            .request('gate.writeWorkspaceAdr', { decisionId: id })
            .then((res) => {
              if (res.ok) showToast(msg.toastAdrSaved)
              else showToast(res.error || msg.toastOpenFailed, true)
            })
            .catch((err) => showToast(err instanceof Error ? err.message : String(err), true))
        }
        break
      case 'write-all-adr':
        void orca.plugin
          .request('gate.writeWorkspaceAdr', {})
          .then((res) => {
            if (res.ok) showToast(msg.toastAdrSaved)
            else showToast(res.error || msg.toastOpenFailed, true)
          })
          .catch((err) => showToast(err instanceof Error ? err.message : String(err), true))
        break
      case 'open-guide':
        state.preview = null
        state.guideOpen = true
        render()
        break
      case 'close-drawer':
        state.preview = null
        state.guideOpen = false
        render()
        break
      case 'close-drawer-backdrop':
        if (target === actionEl) {
          state.preview = null
          state.guideOpen = false
          render()
        }
        break
      case 'select-snippet-tab': {
        const snippetId = actionEl.getAttribute('data-snippet')
        if (snippetId === 'standard' || snippetId === 'coordinator') {
          state.guideSnippetId = snippetId
          render()
        }
        break
      }
      case 'copy-snippet': {
        const snippetId = actionEl.getAttribute('data-snippet') === 'coordinator' ? 'coordinator' : 'standard'
        const text = getRuleSnippet(snippetId, state.locale)
        if (copyTextInGesture(text)) showToast(msg.toastCopied)
        break
      }
      case 'copy-text': {
        const text = actionEl.getAttribute('data-text') ?? ''
        if (text && copyTextInGesture(text)) showToast(msg.toastCopied)
        break
      }
      case 'refresh':
        void fetchSnapshot(true)
        break
    }
  })

  // Input handlers without clobbering focus/IME composition
  root.addEventListener('input', (event) => {
    const target = event.target as HTMLElement | null
    if (!target) return

    if (target.id === 'dg-search') {
      state.searchQuery = (target as HTMLInputElement).value
      render()
      return
    }

    const commentId = target.getAttribute('data-comment-for')
    if (commentId) {
      const value = (target as HTMLTextAreaElement).value
      state.comments[commentId] = value
      saveDrafts(state)
      // Update primary button disabled state in-place without re-rendering textarea
      if (state.customMode[commentId]) {
        const btn = root.querySelector<HTMLButtonElement>(
          `button[data-action="submit-custom"][data-id="${CSS.escape(commentId)}"]`
        )
        if (btn) btn.disabled = value.trim().length === 0
      }
    }
  })

  root.addEventListener('change', (event) => {
    const target = event.target as HTMLElement | null
    if (target?.id === 'dg-ws-filter') {
      state.workspaceFilter = (target as HTMLSelectElement).value
      saveDrafts(state)
      render()
    }
  })

  // Keyboard shortcuts: 1-9 / A-Z select option, Cmd/Ctrl+Enter approve, Esc closes drawer
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (state.preview || state.guideOpen) {
        event.preventDefault()
        state.preview = null
        state.guideOpen = false
        render()
      }
      return
    }

    const target = event.target as HTMLElement | null
    const commentFor = target?.getAttribute('data-comment-for') ?? null

    // Cmd/Ctrl + Enter approves active or textarea's card
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      const targetId = commentFor ?? state.focusedDecisionId
      if (!targetId || state.activeTab !== 'pending') return
      event.preventDefault()
      const mode = state.customMode[targetId] ? 'custom' : 'option'
      void submitResolution(targetId, mode)
      return
    }

    // Do not hijack single-key shortcuts when typing in inputs/textareas or when drawer is open
    const tag = target?.tagName
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      target?.isContentEditable ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      state.preview ||
      state.guideOpen ||
      state.activeTab !== 'pending'
    ) {
      return
    }

    const activeId = state.focusedDecisionId
    if (!activeId) return
    const decision = state.snapshot?.decisions.find((d) => d.id === activeId && d.status === 'pending')
    if (!decision) return

    if (/^[1-9]$/.test(event.key)) {
      const idx = Number(event.key) - 1
      const opt = decision.options[idx]
      if (opt) {
        event.preventDefault()
        state.selectedOptions[activeId] = opt.id
        state.customMode[activeId] = false
        saveDrafts(state)
        render()
      }
      return
    }

    if (/^[a-zA-Z]$/.test(event.key)) {
      const upper = event.key.toUpperCase()
      const matched = decision.options.find((o) => o.id.toUpperCase() === upper)
      if (matched) {
        event.preventDefault()
        state.selectedOptions[activeId] = matched.id
        state.customMode[activeId] = false
        saveDrafts(state)
        render()
      }
    }
  })
}

function boot(): void {
  wireEvents()

  // Sync theme changes live
  orca.on('theme', ({ colorScheme }) => {
    document.documentElement.classList.toggle('dark', colorScheme === 'dark')
    document.documentElement.classList.toggle('light', colorScheme === 'light')
  })

  // Receive live worker broadcasts whenever agents push or resolve decisions
  orca.plugin.on('gate.state', (snapshot) => {
    state.snapshot = snapshot
    state.loading = false
    state.error = null
    render()
  })

  orca.plugin.on('gate.uiCommand', (cmd) => {
    if (cmd.action === 'show-guide') {
      state.preview = null
      state.guideOpen = true
      render()
    } else if (cmd.action === 'focus-decision' && cmd.decisionId) {
      state.activeTab = 'pending'
      state.focusedDecisionId = cmd.decisionId
      render()
    }
  })

  render()
  void fetchSnapshot(true)
}

boot()
