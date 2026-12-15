import type { LocaleCode } from '../i18n.ts'

export interface RuleSnippetTemplate {
  id: 'standard' | 'coordinator'
  labelZh: string
  labelEn: string
  contentZh: string
  contentEn: string
}

export const RULE_SNIPPETS: readonly RuleSnippetTemplate[] = [
  {
    id: 'standard',
    labelZh: '通用规则 (CLAUDE.md / AGENTS.md)',
    labelEn: 'Standard (CLAUDE.md / AGENTS.md)',
    contentZh: `## 人工决策门禁（Decision Gate MCP）

当遇到架构方案分歧、不可逆操作、需求范围不明确或成本/预算需要确认时，**不要只在聊天中列出长段 A/B/C 文本等待回复**，请直接调用 MCP 工具 \`decision-gate\` 的 \`ask_decision\`：

1. 提供清晰的 \`title\`、简洁 \`summary\`、2~4 个结构化 \`options\`（推荐项标记 \`recommended: true\`，写明 \`pros\`/\`cons\`/\`risk\`），并通过 \`contextFiles\` 附上调研或设计文档路径。
2. 若 \`ask_decision\` 返回 \`status: "pending"\` 与 \`decisionId\`（等待窗口到期但人类尚未拍板），**不要报错或放弃**，继续调用 \`wait_decision({ decisionId })\` 续接等待，直到拿到 \`status: "decided"\` 或 \`"dismissed"\`。
3. 严格按返回的 \`selectedOptionId\` 与 \`comment\` 补充指令继续执行。`,
    contentEn: `## Human Decision Gate (MCP)

Whenever you hit an architectural fork, risky/irreversible action, scope ambiguity, or budget checkpoint, **do not dump long A/B/C text walls in chat** — call the \`decision-gate\` MCP tool \`ask_decision\`:

1. Provide a concise \`title\`, clear \`summary\`, 2–4 structured \`options\` (set \`recommended: true\` on your preferred option with \`pros\`, \`cons\`, and \`risk\`), and attach relevant docs via \`contextFiles\`.
2. If \`ask_decision\` returns \`status: "pending"\` with a \`decisionId\`, **do not fail or exit** — call \`wait_decision({ decisionId })\` to keep waiting until the human resolves it (\`"decided"\` or \`"dismissed"\`).
3. Follow the returned \`selectedOptionId\` and any \`comment\` instructions strictly.`
  },
  {
    id: 'coordinator',
    labelZh: '多 Agent 编排 / Coordinator 规则',
    labelEn: 'Multi-Agent Coordinator Rule',
    contentZh: `## 多 Worktree 协同决策规范（Decision Gate）

- 并发子任务需要人工拍板时，调用 \`ask_decision\` 时务必传入当前 \`workspace\`、\`agent\` 与 \`taskRef\`，便于用户在 Orca 侧栏按项目分组快速审批。
- Coordinator 重启或恢复上下文时，先调用 \`list_decisions({ status: "all" })\` 核对已批准的历史决策与尚未批复的阻塞节点，避免重复打扰用户。`,
    contentEn: `## Multi-Worktree Orchestration Rule (Decision Gate)

- When parallel sub-agents escalate a fork via \`ask_decision\`, always include \`workspace\`, \`agent\`, and \`taskRef\` so cards group cleanly in the Orca sidebar.
- On coordinator startup or context recovery, call \`list_decisions({ status: "all" })\` first to inspect prior approved decisions and any pending gates before dispatching duplicate work.`
  }
]

export function getRuleSnippet(id: 'standard' | 'coordinator', locale: LocaleCode): string {
  const tpl = RULE_SNIPPETS.find((s) => s.id === id) ?? RULE_SNIPPETS[0]
  return locale === 'zh' ? tpl.contentZh : tpl.contentEn
}
