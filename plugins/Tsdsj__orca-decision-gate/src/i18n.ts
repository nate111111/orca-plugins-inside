// Bilingual i18n dictionary driven by `orca.locale` (auto switches between zh and en).

export type LocaleCode = 'zh' | 'en'

export function resolveLocale(raw?: string | null): LocaleCode {
  if (!raw) return 'en'
  const lower = raw.toLowerCase()
  return lower.startsWith('zh') ? 'zh' : 'en'
}

export interface Messages {
  appName: string
  tabPending: string
  tabHistory: string
  searchPlaceholder: string
  workspaceAll: string
  workspaceUnscoped: string
  mcpOnline: string
  mcpOffline: string
  mcpPortMismatch: string
  btnGuide: string
  btnExport: string
  btnClearHistory: string
  btnRefresh: string
  btnApprove: string
  btnCustomReply: string
  btnDismiss: string
  btnJumpSource: string
  btnOpenEditor: string
  btnPreview: string
  btnCopySnippet: string
  btnCopied: string
  btnClose: string
  btnReopen: string
  btnDelete: string
  btnExportAdr: string
  btnSaveMarkdown: string
  btnExpandSummary: string
  btnCollapseSummary: string
  badgeRecommended: string
  badgeAgentWaiting: string
  badgeDecided: string
  badgeDismissed: string
  badgeCustom: string
  riskLow: string
  riskMedium: string
  riskHigh: string
  prosTitle: string
  consTitle: string
  contextFilesTitle: string
  commentPlaceholder: string
  customReplyPlaceholder: string
  shortcutHint: string
  emptyPendingTitle: string
  emptyPendingDesc: string
  emptyHistoryTitle: string
  emptyHistoryDesc: string
  guideTitle: string
  guideSubtitle: string
  guideMcpLabel: string
  guideStep1: string
  guideStep2: string
  guideSnippetLabel: string
  previewTitle: string
  previewLoading: string
  previewTruncated: string
  previewError: string
  toastApproved: string
  toastCustomSent: string
  toastDismissed: string
  toastCopied: string
  toastExported: string
  toastAdrSaved: string
  toastCleared: string
  toastJumpFailed: string
  toastOpenFailed: string
  timeJustNow: string
  timeMinutesAgo: (n: number) => string
  timeHoursAgo: (n: number) => string
  timeDaysAgo: (n: number) => string
  statusBarPending: (n: number) => string
  statusBarEmpty: string
  decisionCountLabel: (n: number) => string
  selectedOptionPrefix: string
  commentLabel: string
  budgetLabel: string
}

const zh: Messages = {
  appName: 'Decision Gate',
  tabPending: '待我拍板',
  tabHistory: '已批复',
  searchPlaceholder: '搜索标题、工作区、Agent 或任务号…',
  workspaceAll: '全部工作区',
  workspaceUnscoped: '未绑定工作区',
  mcpOnline: 'MCP 在线',
  mcpOffline: 'MCP 未启动',
  mcpPortMismatch: '当前使用自定义端口，请确保 Agent MCP 地址与下方一致',
  btnGuide: 'Agent 接入指南',
  btnExport: '导出 Markdown',
  btnClearHistory: '清空归档',
  btnRefresh: '刷新',
  btnApprove: '批准所选',
  btnCustomReply: '自定义回复 / 驳回',
  btnDismiss: '延迟 / 跳过',
  btnJumpSource: '跳转来源',
  btnOpenEditor: '在编辑器打开',
  btnPreview: '预览',
  btnCopySnippet: '一键复制规则片段',
  btnCopied: '已复制',
  btnClose: '关闭',
  btnReopen: '重新打开',
  btnDelete: '删除',
  btnExportAdr: '写入项目 ADR',
  btnSaveMarkdown: '另存为 Markdown',
  btnExpandSummary: '展开背景',
  btnCollapseSummary: '收起背景',
  badgeRecommended: 'Agent 推荐',
  badgeAgentWaiting: 'Agent 等待中',
  badgeDecided: '已批准',
  badgeDismissed: '已跳过',
  badgeCustom: '自定义指令',
  riskLow: '低风险',
  riskMedium: '中风险',
  riskHigh: '高风险',
  prosTitle: '优势',
  consTitle: '权衡',
  contextFilesTitle: '关联文档',
  commentPlaceholder: '补充一句执行指令或备注（可选，⌘/Ctrl+Enter 快速批准）…',
  customReplyPlaceholder: '输入你的自定义方案或驳回重写理由…',
  shortcutHint: '快捷键：1-9 / A-Z 选选项 · ⌘/Ctrl+Enter 批准 · Esc 关闭预览',
  emptyPendingTitle: '当前没有待拍板的决策',
  emptyPendingDesc: '当 Orca 中的 Agent 遇到方案分歧并调用 ask_decision 时，结构化决策卡片会实时推送到这里。',
  emptyHistoryTitle: '暂无已归档决策',
  emptyHistoryDesc: '你批准、自定义回复或跳过的决策卡片会自动归档，支持随时导出为 ADR Markdown。',
  guideTitle: '让所有 Agent 主动使用 Decision Gate',
  guideSubtitle: '将以下规则片段粘贴到项目的 CLAUDE.md / AGENTS.md 中，并在 Orca 设置 → MCP servers 启用 decision-gate。',
  guideMcpLabel: '本地 Streamable HTTP MCP 地址',
  guideStep1: '1. 在 Orca Settings → MCP servers → From plugins 中为需要的 Agent 勾选 decision-gate。',
  guideStep2: '2. 复制下方规则到仓库 CLAUDE.md 或 AGENTS.md，让 Agent 在分歧节点主动弹出结构化卡片。',
  guideSnippetLabel: 'CLAUDE.md / AGENTS.md 规则片段',
  previewTitle: '文档预览',
  previewLoading: '正在安全读取文档…',
  previewTruncated: '文件较大，已截断显示前 256 KiB 内容。',
  previewError: '无法预览该文件',
  toastApproved: '已批准并回传给 Agent',
  toastCustomSent: '已发送自定义指令给 Agent',
  toastDismissed: '已标记为跳过/延迟',
  toastCopied: '规则片段已复制到剪贴板',
  toastExported: '决策记录已导出',
  toastAdrSaved: '已写入项目 ADR 文档',
  toastCleared: '已清空归档记录',
  toastJumpFailed: '未找到可跳转的工作区或终端',
  toastOpenFailed: '无法在编辑器打开该文件',
  timeJustNow: '刚刚',
  timeMinutesAgo: (n) => `${n} 分钟前`,
  timeHoursAgo: (n) => `${n} 小时前`,
  timeDaysAgo: (n) => `${n} 天前`,
  statusBarPending: (n) => `Gate: ${n} 待批`,
  statusBarEmpty: 'Gate: 0',
  decisionCountLabel: (n) => `${n} 项`,
  selectedOptionPrefix: '已选方案',
  commentLabel: '补充指令',
  budgetLabel: '预算'
}

const en: Messages = {
  appName: 'Decision Gate',
  tabPending: 'Pending',
  tabHistory: 'History',
  searchPlaceholder: 'Filter by title, workspace, agent, or task…',
  workspaceAll: 'All Workspaces',
  workspaceUnscoped: 'General / Unscoped',
  mcpOnline: 'MCP Live',
  mcpOffline: 'MCP Offline',
  mcpPortMismatch: 'Custom port active — ensure your agent MCP config matches this URL',
  btnGuide: 'Agent Setup',
  btnExport: 'Export MD',
  btnClearHistory: 'Clear History',
  btnRefresh: 'Refresh',
  btnApprove: 'Approve Selected',
  btnCustomReply: 'Custom Reply / Reject',
  btnDismiss: 'Defer / Skip',
  btnJumpSource: 'Jump to Source',
  btnOpenEditor: 'Open in Editor',
  btnPreview: 'Preview',
  btnCopySnippet: 'Copy Agent Rule Snippet',
  btnCopied: 'Copied',
  btnClose: 'Close',
  btnReopen: 'Reopen',
  btnDelete: 'Delete',
  btnExportAdr: 'Write Workspace ADR',
  btnSaveMarkdown: 'Save as Markdown',
  btnExpandSummary: 'Show context',
  btnCollapseSummary: 'Hide context',
  badgeRecommended: 'Recommended',
  badgeAgentWaiting: 'Agent waiting',
  badgeDecided: 'Approved',
  badgeDismissed: 'Deferred',
  badgeCustom: 'Custom Reply',
  riskLow: 'Low risk',
  riskMedium: 'Medium risk',
  riskHigh: 'High risk',
  prosTitle: 'Pros',
  consTitle: 'Cons',
  contextFilesTitle: 'Linked Context',
  commentPlaceholder: 'Optional instruction or note (⌘/Ctrl+Enter to approve)…',
  customReplyPlaceholder: 'Write a custom direction or rejection reason for the agent…',
  shortcutHint: 'Keys: 1-9 / A-Z select · ⌘/Ctrl+Enter approve · Esc close preview',
  emptyPendingTitle: 'No pending decisions',
  emptyPendingDesc: 'When an agent in Orca hits a fork and calls ask_decision, structured decision cards appear here in real time.',
  emptyHistoryTitle: 'No archived decisions yet',
  emptyHistoryDesc: 'Approved, custom-replied, or deferred decisions are archived here and can be exported as ADR Markdown.',
  guideTitle: 'Enable Decision Gate for Your Agents',
  guideSubtitle: 'Paste this rule snippet into CLAUDE.md / AGENTS.md and enable decision-gate under Orca Settings → MCP servers.',
  guideMcpLabel: 'Local Streamable HTTP MCP Endpoint',
  guideStep1: '1. In Orca Settings → MCP servers → From plugins, enable decision-gate for your agents.',
  guideStep2: '2. Copy the rule snippet below into CLAUDE.md or AGENTS.md so agents push cards on design forks.',
  guideSnippetLabel: 'CLAUDE.md / AGENTS.md Rule Snippet',
  previewTitle: 'Document Preview',
  previewLoading: 'Reading workspace document…',
  previewTruncated: 'File exceeds preview cap; showing the first 256 KiB.',
  previewError: 'Unable to preview file',
  toastApproved: 'Approved and sent back to agent',
  toastCustomSent: 'Custom instruction sent to agent',
  toastDismissed: 'Decision deferred / skipped',
  toastCopied: 'Rule snippet copied to clipboard',
  toastExported: 'Decision log exported',
  toastAdrSaved: 'Saved to workspace ADR file',
  toastCleared: 'Archived decisions cleared',
  toastJumpFailed: 'No matching workspace or terminal found',
  toastOpenFailed: 'Could not open file in editor',
  timeJustNow: 'just now',
  timeMinutesAgo: (n) => `${n}m ago`,
  timeHoursAgo: (n) => `${n}h ago`,
  timeDaysAgo: (n) => `${n}d ago`,
  statusBarPending: (n) => `Gate: ${n} pending`,
  statusBarEmpty: 'Gate: 0',
  decisionCountLabel: (n) => `${n} item${n === 1 ? '' : 's'}`,
  selectedOptionPrefix: 'Selected',
  commentLabel: 'Note',
  budgetLabel: 'Budget'
}

export function getMessages(locale?: string | null): Messages {
  return resolveLocale(locale) === 'zh' ? zh : en
}
