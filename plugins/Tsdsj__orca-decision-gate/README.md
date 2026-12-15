<p align="center">
  <img src="assets/icon.png" alt="Decision Gate Icon" width="96" height="96" />
</p>

<h1 align="center">Decision Gate for Orca</h1>

<p align="center">
  <strong>Structured human-in-the-loop decision cards for every coding agent in Orca, powered by a built-in local MCP server.</strong><br/>
  面向 Orca 的结构化人工决策门禁插件：内置零依赖本地 MCP Server，告别聊天框刷屏 A/B/C。
</p>

<p align="center">
  <a href="https://github.com/Tsdsj/orca-decision-gate/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Orca-%3E%3D1.4.276-111827.svg" alt="Orca >=1.4.276" />
  <img src="https://img.shields.io/badge/MCP-Streamable%20HTTP-059669.svg" alt="MCP Streamable HTTP" />
  <img src="https://img.shields.io/badge/dependencies-zero-38bdf8.svg" alt="Zero Runtime Dependencies" />
</p>

<p align="center">
  <a href="#english">English</a> · <a href="#中文说明">中文说明</a> · <a href="#quick-start">Quick Start</a> · <a href="#mcp-tool-reference">MCP Reference</a>
</p>

<p align="center">
  <img src="assets/screenshots/01-decision-gate-overview.png" alt="Decision Gate overview showing waiting agent status, options, pros/cons, and multi-worktree queue" width="100%" />
</p>

---

<a id="english"></a>

## Why Decision Gate?

Power users of [Orca](https://onorca.dev) routinely run 4–8 parallel worktrees and coding agents (**Claude Code**, **Codex**, **OpenCode**, **Antigravity**, etc.) at the same time. When an agent hits an architectural fork or risky migration, it normally dumps a long `Option A / B / C` wall into chat and waits for you to notice, switch tabs, locate the referenced doc, and type `B`.

**Decision Gate** replaces that brittle loop with a native, structured workflow:

1. **Built-in Local MCP Server (`http://127.0.0.1:47831/mcp`)** — Runs inside Orca's persistent plugin worker with **zero external runtime dependencies** and automatic registration under **Settings → MCP servers → From plugins**.
2. **Structured Decision Cards** — Agents call `ask_decision` with options, `recommended` tags, `low`/`medium`/`high` risk levels, pros/cons, optional budget badges, and `contextFiles`.
3. **Anti-Timeout Dual-Mode Waiting** — Agent MCP clients often time out after 60–300s while humans might review 10 minutes later. `ask_decision` waits for `waitSeconds` (default `55s`), then returns `{ status: "pending", decisionId, nextAction }` cleanly instead of throwing; agents resume effortlessly via `wait_decision(decisionId)`.
4. **Fast Review & Keyboard Flow** — Cards group automatically by **Project / Workspace**, show a pulsing **Agent waiting** bar when blocked, preview linked Markdown docs safely inline (or jump straight to `editor.open` / `terminal.focus`), and approve with **`1–9` / `A–Z`** + **`⌘/Ctrl+Enter`**.
5. **Persistent & Archivable** — Pending and archived decisions persist in Orca `storage:own` across restarts, and export cleanly to Markdown (`Save as Markdown`) or automatically append to a workspace ADR file (e.g. `.orca/decisions.md`).

<p align="center">
  <img src="assets/screenshots/02-mcp-setup-and-cards.png" alt="Decision Gate onboarding rule snippet and live multi-worktree decision cards" width="100%" />
</p>

---

<a id="quick-start"></a>

## Quick Start

### 1. Install in Orca

```bash
orca plugin install Tsdsj/orca-decision-gate
```

Or load a local clone in development mode:

```bash
git clone https://github.com/Tsdsj/orca-decision-gate.git
cd orca-decision-gate
orca plugin dev load .
```

### 2. Enable the Built-in MCP Server

1. Open **Orca Settings → MCP servers → From plugins**.
2. Enable **`decision-gate`** (`http://127.0.0.1:47831/mcp`) for the agents and workspaces you use.
3. Open **Decision Gate** from the right sidebar (or click **`Gate: 0`** in the bottom status bar).

### 3. Add the Rule Snippet to `CLAUDE.md` / `AGENTS.md`

You can copy this directly from the plugin panel with one click, or paste it into your repository's `CLAUDE.md` / `AGENTS.md`:

```markdown
## Human Decision Gate (MCP)

Whenever you hit an architectural fork, risky/irreversible action, scope ambiguity,
or budget checkpoint, do not dump long A/B/C text walls in chat — call the
`decision-gate` MCP tool `ask_decision`:

1. Provide a concise `title`, clear `summary`, 2–4 structured `options` (set
   `recommended: true` on your preferred choice with `pros`, `cons`, and `risk`),
   and attach relevant docs via `contextFiles`.
2. If `ask_decision` returns `status: "pending"` with a `decisionId`, do not fail
   or exit — call `wait_decision({ decisionId })` to keep waiting until the human
   resolves it (`"decided"` or `"dismissed"`).
3. Follow the returned `selectedOptionId` and any `comment` instructions strictly.
```

> **Multi-Agent Coordinator tip**: Pass `workspace`, `agent`, and `taskRef` on every `ask_decision` call, and call `list_decisions({ status: "all" })` on coordinator startup to recover prior decisions across worktrees.

---

<a id="mcp-tool-reference"></a>

## MCP Tool Reference

| Tool | Description | Key Parameters |
| --- | --- | --- |
| `ask_decision` | Push a structured decision card and wait up to `waitSeconds` (default `55`) | `title`, `summary`, `options[]`, `contextFiles?`, `budget?`, `allowCustomReply?`, `workspace?`, `agent?`, `taskRef?`, `waitSeconds?` |
| `wait_decision` | Continue waiting on a `pending` decision without hitting client timeouts | `decisionId`, `waitSeconds?` |
| `get_decision` | Non-blocking lookup of a single decision's current state and resolution | `decisionId` |
| `list_decisions` | List pending / archived decisions across workspaces | `status?` (`all` / `pending` / `decided` / `dismissed`), `workspace?`, `limit?` |

### Response Shapes

**Decided (Option or Custom Reply):**
```json
{
  "status": "decided",
  "decisionId": "dec_9f3c2a1b4e8d",
  "mode": "option",
  "selectedOptionId": "A",
  "selectedLabel": "Two-phase expand/contract migration",
  "comment": "Keep legacy column until the next release window.",
  "decidedAt": "2026-12-06T14:02:11.420Z"
}
```

**Still Pending (Anti-Timeout Continuation):**
```json
{
  "status": "pending",
  "decisionId": "dec_9f3c2a1b4e8d",
  "waitedSeconds": 55,
  "createdAt": "2026-12-06T14:00:00.000Z",
  "nextAction": "Call wait_decision with this decisionId to keep waiting for the human decision, or get_decision to check status without blocking."
}
```

---

## Settings & Security

### Plugin Settings (`Settings → Plugins → Decision Gate`)

| Key | Default | Description |
| --- | --- | --- |
| `defaultWaitSeconds` | `55` | Default wait window per `ask_decision` / `wait_decision` call (`5–300`s) |
| `maxWaitSeconds` | `180` | Maximum allowed `waitSeconds` (`10–600`s) |
| `notifyOnDecision` | `true` | Desktop notification when a new card arrives |
| `autoExportAdrPath` | `""` | Optional workspace-relative Markdown path (e.g. `.orca/decisions.md`) to auto-append resolved decisions |
| `mcpPort` | `47831` | Loopback port on `127.0.0.1` (keep `47831` to match the built-in manifest URL) |
| `maxHistoryItems` | `100` | Maximum archived decisions kept in plugin storage (`10–500`) |

### Security Model

- **Minimal capabilities**: Only requests `storage:own`, `settings:own`, `notifications:show`, `workspace:read`, `workspace:write`, and `agent:read`. Does **not** request `terminal:send`, `secrets:own`, or `agent:launch`.
- **Loopback-only MCP**: Binds exclusively to `127.0.0.1` and rejects non-loopback `Host` / `Origin` headers with `403`.
- **Strict workspace containment**: Every `contextFiles` preview and ADR write resolves `realpath` and verifies containment inside known local Orca workspaces, blocking `..` traversal, symlink escapes, binary blobs, and reads over 256 KiB.
- **Offline & zero tracking**: Panel UI runs completely offline inside Orca's isolated frame with zero CDN calls and zero telemetry.

---

<a id="中文说明"></a>

## 中文说明

**Decision Gate（结构化决策门）** 是面向 [Orca](https://onorca.dev) 的开源社区插件。重度 Orca 用户经常同时跑多个子 Worktree 和不同 Agent（Claude Code、Codex、OpenCode、Antigravity 等），一旦 Agent 遇到方案分歧，只能在聊天窗口刷一大段 `A / B / C` 等人工切过去手敲回复。

**Decision Gate 把「聊天刷屏确认」重构为原生的结构化审批闭环**：

- **零依赖内置 Streamable HTTP MCP**：插件启用期间 Worker 常驻，自动在 `http://127.0.0.1:47831/mcp` 托管 MCP Server，免疫路径空格与多进程状态分裂。
- **防超时双模式续接**：单次 `ask_decision` 默认等待 `55s`；若人类尚未拍板，平滑返回 `{ status: "pending", decisionId, nextAction }` 不抛错，Agent 自动调 `wait_decision` 续接等待，永不因客户端超时中断。
- **高密度侧栏审批体验**：
  - 按**项目 / Worktree** 自动分组排队，底部状态栏实时显示 **`Gate: N 待批`** + 桌面通知。
  - 绿灯脉冲边条实时标示 **「Agent 等待中」**，附带预算徽章、Agent 推荐、低/中/高风险标签与 Pros/Cons 权衡对比。
  - 关联文档（如 `docs/scope-survey.md`）一键在抽屉内安全预览（严格校验位于已知工作区内 + 防 XSS 转义），也支持一键在 Orca 编辑器打开或跳转至阻塞终端。
  - 键盘流操作：**`1-9` / `A-Z`** 选选项、**`⌘/Ctrl+Enter`** 批准并附带补充指令、**`Esc`** 关闭预览；同时支持自定义回复/驳回与延迟跳过。
- **持久化 & ADR 自动归档**：重启自动从 `storage:own` 恢复历史与待批队列，支持原生另存为 Markdown 或自动追加写入项目 `.orca/decisions.md`。
- **原生外观**：自动适配 Orca 深/浅主题与中英双语（`orca.locale`），全离线零外部依赖。

### 快速上手（中文）

1. **安装插件**：
   ```bash
   orca plugin install Tsdsj/orca-decision-gate
   ```
2. **启用内置 MCP**：前往 **Orca Settings → MCP servers → From plugins**，为需要的 Agent 勾选 **`decision-gate`**。
3. **写入 Agent 规则**：打开侧栏 **Decision Gate**，点击 **「一键复制规则片段」**，粘贴到仓库的 `CLAUDE.md` 或 `AGENTS.md`：

```markdown
## 人工决策门禁（Decision Gate MCP）

当遇到架构方案分歧、不可逆操作、需求范围不明确或成本/预算需要确认时，不要只在聊天中列出长段 A/B/C 文本等待回复，请直接调用 MCP 工具 `decision-gate` 的 `ask_decision`：

1. 提供清晰的 `title`、简洁 `summary`、2~4 个结构化 `options`（推荐项标记 `recommended: true`，写明 `pros`/`cons`/`risk`），并通过 `contextFiles` 附上调研或设计文档路径。
2. 若 `ask_decision` 返回 `status: "pending"` 与 `decisionId`，不要报错或放弃，继续调用 `wait_decision({ decisionId })` 续接等待，直到拿到 `status: "decided"` 或 `"dismissed"`。
3. 严格按返回的 `selectedOptionId` 与 `comment` 补充指令继续执行。
```

---

## Development

```bash
# Refresh Orca plugin TypeScript typings (.orca/types)
orca plugin types .

# Strict typecheck & manifest validation
npm run typecheck
orca plugin validate .
orca plugin check .

# Run full MCP concurrency, restart persistence & security test suite
orca plugin test .
```

## License

[MIT](LICENSE) © 2026 [tt](https://github.com/Tsdsj)
