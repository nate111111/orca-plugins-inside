// Shared data models and Worker <-> Panel typed RPC contract.

export type RiskLevel = 'low' | 'medium' | 'high'

export interface DecisionOption {
  id: string
  label: string
  description?: string
  recommended?: boolean
  pros?: string[]
  cons?: string[]
  risk?: RiskLevel
}

export interface DecisionBudget {
  spent?: string
  limit?: string
  warning?: string
}

export type DecisionStatus = 'pending' | 'decided' | 'dismissed'
export type ResolutionMode = 'option' | 'custom' | 'dismissed'

export interface DecisionResolution {
  mode: ResolutionMode
  selectedOptionId: string | null
  selectedLabel: string | null
  comment: string
  decidedAt: string
}

export interface DecisionRecord {
  id: string
  title: string
  summary: string
  options: DecisionOption[]
  contextFiles: string[]
  budget?: DecisionBudget
  allowCustomReply: boolean
  workspace?: string
  workspaceId?: string
  workspacePath?: string
  projectName?: string
  agent?: string
  terminalId?: string
  taskRef?: string
  status: DecisionStatus
  resolution?: DecisionResolution
  createdAt: string
  updatedAt: string
  /** Populated dynamically when serializing to panel: number of active MCP waiters. */
  waitersCount?: number
}

export interface CreateDecisionInput {
  title: string
  summary: string
  options: DecisionOption[]
  contextFiles?: string[]
  budget?: DecisionBudget
  allowCustomReply?: boolean
  workspace?: string
  workspaceId?: string
  workspacePath?: string
  projectName?: string
  agent?: string
  terminalId?: string
  taskRef?: string
}

export interface GateSettings {
  defaultWaitSeconds: number
  maxWaitSeconds: number
  notifyOnDecision: boolean
  autoExportAdrPath: string
  mcpPort: number
  maxHistoryItems: number
}

export const DEFAULT_MCP_PORT = 47831

export const DEFAULT_GATE_SETTINGS: GateSettings = {
  defaultWaitSeconds: 55,
  maxWaitSeconds: 180,
  notifyOnDecision: true,
  autoExportAdrPath: '',
  mcpPort: DEFAULT_MCP_PORT,
  maxHistoryItems: 100
}

export interface WorkspaceSummary {
  id: string
  name: string
  project: string | null
  path: string
  branch: string | null
  hostId: string | null
}

export interface ActiveWorkspaceInfo {
  workspaceId: string | null
  displayName: string
  branch: string
}

export interface McpServerStatus {
  running: boolean
  host: string
  port: number | null
  configuredPort: number
  manifestPort: number
  url: string
  error: string | null
}

export interface GateSnapshot {
  decisions: DecisionRecord[]
  activeWorkspace: ActiveWorkspaceInfo | null
  workspaces: WorkspaceSummary[]
  settings: GateSettings
  mcp: McpServerStatus
  counts: {
    pending: number
    history: number
    waitingAgents: number
  }
}

export interface FilePreviewResult {
  path: string
  displayPath: string
  content: string
  truncated: boolean
  lineCount: number
  language: string
  canOpenInEditor: boolean
  workspaceId?: string
}

export interface ResolveDecisionInput {
  decisionId: string
  mode: ResolutionMode
  selectedOptionId?: string
  comment?: string
}

export interface ExportMarkdownInput {
  scope: 'all' | 'history' | 'pending' | 'single'
  decisionId?: string
}

export interface WriteWorkspaceAdrInput {
  decisionId?: string
  relativePath?: string
}

export interface WriteWorkspaceAdrResult {
  ok: boolean
  path?: string
  workspaceId?: string
  openedInEditor?: boolean
  error?: string
}

declare module 'orca' {
  interface PluginRequests {
    'gate.snapshot': {
      input: { refreshWorkspaces?: boolean; locale?: string } | undefined
      output: GateSnapshot
    }
    'gate.resolve': {
      input: ResolveDecisionInput
      output: { decision: DecisionRecord; snapshot: GateSnapshot }
    }
    'gate.reopen': {
      input: { decisionId: string }
      output: { decision: DecisionRecord; snapshot: GateSnapshot }
    }
    'gate.delete': {
      input: { decisionId: string }
      output: { removed: boolean; snapshot: GateSnapshot }
    }
    'gate.clearArchived': {
      input: undefined
      output: { removedCount: number; snapshot: GateSnapshot }
    }
    'gate.previewFile': {
      input: { decisionId: string; filePath: string }
      output: FilePreviewResult
    }
    'gate.openInEditor': {
      input: { decisionId: string; filePath: string }
      output: { opened: boolean; error?: string }
    }
    'gate.jumpToSource': {
      input: { decisionId: string }
      output: { jumped: boolean; target?: 'terminal' | 'workspace'; error?: string }
    }
    'gate.exportMarkdown': {
      input: ExportMarkdownInput
      output: { filename: string; markdown: string; count: number }
    }
    'gate.writeWorkspaceAdr': {
      input: WriteWorkspaceAdrInput | undefined
      output: WriteWorkspaceAdrResult
    }
  }

  interface PluginPanelEvents {
    'gate.state': GateSnapshot
    'gate.uiCommand': {
      action: 'show-guide' | 'focus-decision'
      decisionId?: string
    }
  }
}
