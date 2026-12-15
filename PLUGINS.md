# Plugin details

Generated from each plugin's `orca-plugin.json` and the code check of 2026-12-14. The same data is in `plugins.json`.

| Use | Plugin | What it does for us | Folder | Source | Commit | Version | Level | Needs Orca | License | Code check |
|---|---|---|---|---|---|---|---|---|---|---|
| Human review | Decision Gate | Agents raise decision cards for a person, through MCP | `plugins/Tsdsj__orca-decision-gate` | [repo](https://github.com/Tsdsj/orca-decision-gate) | `410255dfb1` (2026-12-06) | 0.1.0 | trusted-worker | >=1.4.276 | MIT | MCP server bound to 127.0.0.1 only (src/mcp/server.ts) |
| Human review | Decision Queue | Queued human decisions, one card at a time | `plugins/pghoya2956__decision-queue` | [repo](https://github.com/pghoya2956/decision-queue) | `4dce55d05f` (2026-12-11) | 0.5.1 | trusted-worker | >=1.4.248 | MIT | No network code |
| Human review | Agent Inbox | What agents wait on you for | `plugins/anthony-fp__orca-agent-inbox` | [repo](https://github.com/anthony-fp/orca-agent-inbox) | `edccc3e927` (2026-11-19) | 0.4.7 | trusted-worker | >=1.4.248 | see LICENSE file | Local Unix socket only (src/socket.ts) |
| Human review | Needs You Inbox | One approval inbox across bots | `plugins/zhucl1006__orca-needs-you-inbox` | [repo](https://github.com/zhucl1006/orca-needs-you-inbox) | `08fd76ae06` (2026-12-14) | 0.4.0 | trusted-worker | >=1.4.248 | MIT | No network code; UI in Chinese |
| Human review | Gate Inbox | Stacks pending confirmations | `plugins/unitea1992__orca-extensions/plugins/gate-inbox` | [repo](https://github.com/unitea1992/orca-extensions) | `fd17d216b1` (2026-12-05) | 0.2.0 | trusted-worker | >=1.4.248 | MIT | No network code; UI in Japanese |
| Human review | Agent Relay | Read-only review step with a human gate | `plugins/CarlosManuelDiaz__agent-relay` | [repo](https://github.com/CarlosManuelDiaz/agent-relay) | `bee54a399c` (2026-11-15) | 0.1.0 | trusted-worker | >=1.4.248 | MIT | No network code |
| Human review | Commit Review | Review agent changes per commit; comments go back to the agent | `plugins/Craig-Franklin__orca-commit-review` | [repo](https://github.com/Craig-Franklin/orca-commit-review) | `454bcfff8f` (2026-10-08) | 0.3.0-preview.3 | v1 manifest | >=1.4.220 | see LICENSE file | Local web server on 127.0.0.1 (server); needs Git for Windows on PATH |
| Human review | Turn Diff Review | Per-turn diffs with review notes sent to the agent | `plugins/kbjcx__turn-diff-review` | [repo](https://github.com/kbjcx/turn-diff-review) | `c851594a27` (2026-12-13) | 0.1.0 | trusted-worker | >=1.4.291 | MIT | No network code |
| Tracing | Claude Trajectory | What a Claude Code session did, request by request | `plugins/chrisluo5311__orca-claude-trajectory` | [repo](https://github.com/chrisluo5311/orca-claude-trajectory) | `cd401b90ed` (2026-11-14) | 1.0.1 | trusted-worker | >=1.4.248 | MIT | No network code; read-only |
| Tracing | Observability | Audit trail of prompts, tool calls and terminal output | `plugins/caocuong2404__orca-observability` | [repo](https://github.com/caocuong2404/orca-observability) | `212160a87c` (2026-11-13) | 0.1.0 | trusted-worker | >=1.4.248 | MIT | No network code |
| Tracing | Threadbrief | Report per session: goal, result, confirmation, next step | `plugins/naqswell__orca-threadbrief` | [repo](https://github.com/naqswell/orca-threadbrief) | `9ee9e9b167` (2026-11-22) | 0.3.6 | trusted-worker | >=1.4.268 | MIT | Opens links in a browser only |
| Tracing | Pitwall | Live context, cost, subagents and tool calls | `plugins/sonthh__orca-pitwall` | [repo](https://github.com/sonthh/orca-pitwall) | `7149f643e0` (2026-11-23) | 0.3.0 | trusted-worker | >=1.4.259 | MIT | Opens links in a browser only |
| Tracing | Obsidian Chat Export | Exports agent chats to Markdown | `plugins/gri-i__orca-obsidian-chat-export` | [repo](https://github.com/gri-i/orca-obsidian-chat-export) | `1b915d6899` (2026-12-06) | 0.3.2 | trusted-worker | >=1.4.259 | MIT | No network code |
| KB review | Markdown Diff | Changed Markdown shown rendered, as a diff | `plugins/Blaylock1988__orca-markdown-diff` | [repo](https://github.com/Blaylock1988/orca-markdown-diff) | `9384d2d164` (2026-12-06) | 0.3.0 | trusted-worker | >=1.4.248 | see LICENSE file | No outbound calls (fetch is an internal method) |
| KB review | Obsidian Notes | Browse a folder of notes: tree, search, links | `plugins/moilolon__orca-obsidian-notes` | [repo](https://github.com/moilolon/orca-obsidian-notes) | `3cb1f893ac` (2026-12-14) | 0.22.3 | trusted-worker | >=1.4.248 | MIT | Opens links in a browser only |
| KB review | Project Files | Search file names and contents | `plugins/youknowcast__orca-project-file-search` | [repo](https://github.com/youknowcast/orca-project-file-search) | `24ffe6a064` (2026-12-08) | 0.2.0 | trusted-worker | >=1.4.291 | NONE FOUND | No network code |
| KB review | Git History | Commits and side-by-side diffs | `plugins/moseoh__orca-git-history` | [repo](https://github.com/moseoh/orca-git-history) | `82aa5412f5` (2026-11-05) | 0.1.2 | trusted-worker | >=1.4.248 | MIT | No network code |
| Sources | PDF Annotator | Mark up PDFs, send quotes to the agent | `plugins/akaganeite__pdf-annotator` | [repo](https://github.com/akaganeite/pdf-annotator) | `3e26e66b39` (2026-12-14) | 0.1.0 | trusted-worker | >=1.4.248 | MIT | pdf.js bundled in editor/vendor; worker loaded from local file |
| Sources | Office Preview | Word, Excel, PowerPoint preview | `plugins/apple-ouyang__orca-office-preview` | [repo](https://github.com/apple-ouyang/orca-office-preview) | `8c3c505986` (2026-12-04) | 1.0.1 | sandboxed-ui | >=1.4.248 | MIT | Sandboxed: Orca blocks network |
| Sources | Office Studio | View and edit Office files | `plugins/crimama__orca-pptx-studio` | [repo](https://github.com/crimama/orca-pptx-studio) | `580ee44dc9` (2026-12-11) | 0.3.0 | sandboxed-ui | >=1.4.248 | MIT | Sandboxed: Orca blocks network |
| Diagrams | Draw.io | Flowcharts and architecture diagrams | `plugins/lindoo67__drawio-plugin` | [repo](https://github.com/lindoo67/drawio-plugin) | `d6e9f535ea` (2026-11-21) | 0.1.9 | sandboxed-ui | >=1.4.248 | Apache-2.0 | draw.io bundled; started with offline=1 (editor/bootstrap) |
| Diagrams | Mermaid Editor | Mermaid diagrams with live preview | `plugins/Pr1p__orca-mermaid-editor` | [repo](https://github.com/Pr1p/orca-mermaid-editor) | `fb8bebb2f5` (2026-11-10) | 0.3.2 | sandboxed-ui | >=1.4.245 | see LICENSE file | Sandboxed: Orca blocks network |
| Safety | Session Check | Uncommitted work and secret-like files | `plugins/brodesigns__orca-session-check` | [repo](https://github.com/brodesigns/orca-session-check) | `336b9e85bb` (2026-12-03) | 1.4.0 | trusted-worker | >=1.4.259 | see LICENSE file | Local only |
| Safety | Purser | Agents use keys without seeing them | `plugins/santigamo__orca-purser` | [repo](https://github.com/santigamo/orca-purser) | `538c80fc7d` (2026-12-08) | 0.2.0 | trusted-worker | >=1.4.248 | MIT | Local socket; installs a purser command in ~/.local/bin and a skill in ~/.claude/skills |
| Usage | Context Meter | How full each agent context is | `plugins/Ellebam__orca-context-meter` | [repo](https://github.com/Ellebam/orca-context-meter) | `c820fdd5e9` (2026-12-08) | 0.2.0 | trusted-worker | >=1.4.248 | MIT | No network code |
| Usage | Token Monitor | Tokens and speed from local transcripts | `plugins/ccyet__orca-token-monitor` | [repo](https://github.com/ccyet/orca-token-monitor) | `b3d70533e8` (2026-12-09) | 0.2.2 | trusted-worker | >=1.4.259 | MIT | No network code; reads local transcripts |
| Usage | Skill Usage | Which skills and MCP servers agents use | `plugins/brodesigns__orca-skill-usage` | [repo](https://github.com/brodesigns/orca-skill-usage) | `1594dd4de8` (2026-11-18) | 1.1.0 | trusted-worker | >=1.4.248 | see LICENSE file | No network code |
| Usage | Session Cockpit | Context, tokens and confirmation alerts | `plugins/Sorasukiawa__orca-session-cockpit` | [repo](https://github.com/Sorasukiawa/orca-session-cockpit) | `3770d95df0` (2026-12-07) | 1.0.2 | trusted-worker | >=1.4.259 | MIT | No network code |
| Sources (official) | Word Document Viewer | Read .docx with tracked changes and comments | `plugins/stablyai__orca-plugins/docx` | [repo](https://github.com/stablyai/orca-plugins/tree/main/plugins/docx) | `f1a43b8ea2` (2026-12-13) | 2.0.1 | sandboxed-ui | >=1.4.248 | MIT | Official, reviewed by Orca; sandboxed |
| Sources (official) | Spreadsheet | Edit Excel and OpenDocument sheets | `plugins/stablyai__orca-plugins/spreadsheet` | [repo](https://github.com/stablyai/orca-plugins/tree/main/plugins/spreadsheet) | `f1a43b8ea2` (2026-12-13) | 2.0.2 | sandboxed-ui | >=1.4.248 | MIT | Official, reviewed by Orca; sandboxed |
| Diagrams (official) | Excalidraw | Diagrams | `plugins/stablyai__orca-plugins/excalidraw` | [repo](https://github.com/stablyai/orca-plugins/tree/main/plugins/excalidraw) | `f1a43b8ea2` (2026-12-13) | 2.6.0 | sandboxed-ui | >=1.4.248 | MIT | Official, reviewed by Orca; sandboxed |

## Capabilities each plugin asks for

Orca shows these when you approve a plugin. `workspace:write`, `terminal:send` and `agent:launch` are the ones to look at closely.

- **Decision Gate** (`decision-gate`): storage:own, settings:own, notifications:show, workspace:read, workspace:write, agent:read. Adds: commands, events, mcpServers, panels, settings, statusBarItems.
- **Decision Queue** (`decision-queue`): workspace:read, settings:own, notifications:show, storage:own. Adds: panels, settings, statusBarItems.
- **Agent Inbox** (`agent-inbox`): agent:read, terminal:send, storage:own, workspace:read, workspace:write. Adds: events, hooks, panels.
- **Needs You Inbox** (`needs-you-inbox`): storage:own, settings:own, notifications:show. Adds: commands, panels, settings, statusBarItems.
- **Gate Inbox** (`gate-inbox`): settings:own, storage:own, notifications:show. Adds: commands, panels, settings, statusBarItems.
- **Agent Relay** (`agent-relay`): storage:own, settings:own, workspace:read, workspace:write, agent:read, agent:launch, terminal:read, notifications:show. Adds: commands, customEditors, events, hooks, newFiles, panels, settings, statusBarItems.
- **Commit Review** (`commit-review`): storage. Adds: commands.
- **Turn Diff Review** (`turn-diff-review`): workspace:read, workspace:write, agent:read, terminal:send, storage:own, settings:own, notifications:show, history:read. Adds: commands, customEditors, events, hooks, panels, settings, statusBarItems.
- **Claude Trajectory** (`claude-trajectory`): workspace:read, agent:read. Adds: panels.
- **Observability** (`observability`): workspace:read, terminal:read, agent:read, storage:own, settings:own. Adds: commands, events, hooks, panels, settings, statusBarItems.
- **Threadbrief** (`session-summary`): workspace:read, agent:read, agent:launch, settings:own, storage:own, workspace:write, terminal:send. Adds: events, panels, settings, statusBarItems.
- **Pitwall** (`pitwall`): agent:read, workspace:read, storage:own, settings:own, workspace:write. Adds: commands, events, hooks, keybindings, panels, settings, statusBarItems.
- **Obsidian Chat Export** (`obsidian-chat-export`): workspace:read, agent:read, history:read, storage:own, settings:own, notifications:show. Adds: commands, events, panels, settings, statusBarItems.
- **Markdown Diff** (`markdown-diff`): workspace:read, storage:own. Adds: panels.
- **Obsidian Notes** (`notes`): storage:own, workspace:read, agent:read, agent:launch, terminal:send. Adds: commands, keybindings, panels.
- **Project Files** (`project-file-search`): workspace:read, workspace:write, storage:own. Adds: panels.
- **Git History** (`git-history`): workspace:read, workspace:write, storage:own. Adds: customEditors, newFiles.
- **PDF Annotator** (`pdf-annotator`): workspace:read, agent:read, terminal:send, storage:own, notifications:show. Adds: customEditors.
- **Office Preview** (`office-preview`): none. Adds: customEditors.
- **Office Studio** (`pptx-studio`): none. Adds: customEditors.
- **Draw.io** (`drawio`): storage:own. Adds: customEditors, newFiles.
- **Mermaid Editor** (`mermaid-editor`): none. Adds: customEditors.
- **Session Check** (`session-check`): workspace:read, workspace:write, agent:read, storage:own, settings:own, notifications:show. Adds: commands, events, panels, settings, statusBarItems.
- **Purser** (`purser`): secrets:own, storage:own, notifications:show, workspace:read. Adds: commands, events, hooks, panels, statusBarItems.
- **Context Meter** (`context-meter`): settings:own. Adds: commands, panels, settings, statusBarItems.
- **Token Monitor** (`token-monitor`): workspace:read, agent:read, history:read, storage:own. Adds: panels.
- **Skill Usage** (`skill-usage`): storage:own, agent:read, workspace:read. Adds: events, hooks, panels.
- **Session Cockpit** (`session-cockpit`): workspace:read, workspace:write, agent:read, history:read, storage:own, settings:own. Adds: commands, events, panels, settings, statusBarItems.
- **Word Document Viewer** (`orca-docx`): none. Adds: customEditors.
- **Spreadsheet** (`orca-spreadsheet`): none. Adds: customEditors.
- **Excalidraw** (`orca-excalidraw`): none. Adds: customEditors, newFiles.

## Descriptions from the authors

- **Decision Gate**: Structured human-in-the-loop decision cards for Orca coding agents via built-in MCP Server: review options, inspect linked docs, approve with keyboard shortcuts, and archive decisions.
- **Decision Queue**: Shows the human decisions an agent hub has queued, one card at a time in the sidebar, and submits your choice straight to the queue tool. The panel of the decision-queue skill for Claude Code and Codex.
- **Agent Inbox**: Adds an Agent Inbox tab to the right sidebar. It gives a high-level view of the workspace plan, the questions waiting on your decision, and the bugs your agent finds as it reads your code. It also lists the follow-up tasks you must do yourself, so you don't lose track of them. Works with Claude Code and Codex.
- **Needs You Inbox**: 跨 Bot 协同指挥塔与统一审批收件箱：同屏掌控「待拍板 · 正在执行 · 已完成」三区态势，带 Bot 头图的完整串行派单接力链、点击节点就地查看交付详情与 Worker 现场，支持分区折叠、顶栏秒级调频与一键安全批复。
- **Gate Inbox**: Orca の決定ゲート（確認待ち）を右サイドバーに積み、番号＋一言の回答行をまとめてコピーできるようにする。件数をステータスバーに出し、新着を通知する。
- **Agent Relay**: Clean sequential handoff loop for coding agents using Git and short .relay.md contracts: Plan with edge cases, Implement in a clean session, Read-Only Review with Scope Drift detection and structured counterexamples, optional Auto-Review on Done, capped 1-click Fix, and Human Gate with Commit Handoff.
- **Commit Review**: Review agent changes one commit at a time, track reviewed files, and send file or line comments to Orca terminal agents.
- **Turn Diff Review**: Inspect per-turn AI conversation diffs, add line/file/turn review annotations with suggested edits, send structured feedback to agents, and archive sessions with instant disk cleanup.
- **Claude Trajectory**: What a Claude Code session did, request by request: prompts, model requests, tool calls and subagents, with tokens and timing, in Orca's light and dark themes. Reads transcripts locally, read-only.
- **Observability**: An audit trail for Orca: terminal output, text sent to terminals, agent prompts and tool calls, and workspace and agent events, streamed into a sidebar feed.
- **Threadbrief**: Keep a running report for each agent session: goal, result, confirmation and next step. Update at a milestone, not on every message.
- **Pitwall**: A live pit wall for your coding agents: context, cost, subagents and every tool call, in Orca's right sidebar. Read-only, local, no network.
- **Obsidian Chat Export**: Exports Orca and coding agent chats (Antigravity, Codex, OpenCode, Claude Code) to Markdown notes in your Obsidian vault, grouped by project.
- **Markdown Diff**: Shows a workspace branch's changed Markdown files rendered, with removed text in red and added text in green.
- **Obsidian Notes**: Read the notes of an Obsidian vault in Orca's sidebar: folder tree, search, callouts and [[links]], with the open note filling the panel.
- **Project Files**: Pick any local project, search its file names or contents, and open the chosen file in Orca's editor from a bot chat.
- **Git History**: Git history in an editor tab: commits, changed files and side-by-side diffs for your workspace or one file.
- **PDF Annotator**: View PDFs, select text to build a batch annotation queue, and send all quotes & comments directly to your active Orca Chat or CLI agent.
- **Office Preview**: Preview Word (.docx, .docm), Excel (.xlsx, .xlsm), and PowerPoint (.pptx, .pptm) files offline inside Orca editor tabs.
- **Office Studio**: View and edit PowerPoint (.pptx), Word (.docx), and Excel (.xlsx) files offline inside Orca tabs with lossless OOXML saving.
- **Draw.io**: Create and edit draw.io flowcharts, architecture diagrams, and multi-page diagrams entirely offline in Orca, with an infinite canvas, collapsible sidebar, popular vector shape libraries, undo and redo, automatic synchronization, and high-resolution PNG and SVG clipboard copying.
- **Mermaid Editor**: Editable Mermaid diagrams with live rendering: chart, split, and source views. Works with the Mermaid view toggle on .mmd files.
- **Session Check**: See at a glance which of your Orca worktrees still have uncommitted files, unpushed commits, stashes or a running agent, and which sessions are safe to close. Status bar count, a notification when an agent leaves open work, and a warning for files named like secrets that are not ignored. Optionally the state of each branch's GitHub pull request or GitLab merge request. One click shows a worktree's page locally. Read-only for your repositories, no network unless you turn the pull request state on.
- **Purser**: Paste API keys into a masked field instead of the chat. Claude Code, Codex and other agents use them by name, per project, and never see the values.
- **Context Meter**: How full each coding agent's context is: every live Claude Code, Codex, Hermes and Antigravity agent in Orca's sidebar, on this machine and your paired Orcas, fullest first, with its compactions. Hermes sizes are estimated from the conversation. No setup.
- **Token Monitor**: Live output tok/s, token and cache breakdown, and per-agent usage for the agents in your workspace. Reads local transcripts only; no network. 实时显示工作区里各智能体的输出速率、Token 与缓存拆解、按智能体归因的用量；只读本地会话记录，不联网。
- **Skill Usage**: See which skills, MCP servers, agents and plugins of Claude Code, Codex and Gemini you really use, per project, and what the unused ones cost in context tokens. English, German and Spanish. Local only, no tracking.
- **Session Cockpit**: Focused Orca sidebar & status-bar cockpit for Claude Code, Codex, and Antigravity: live context window bar, real-time tok/s, session/today/7d token usage, 5h/7d quotas, git +/- summary, todos, and cross-workspace confirmation alerts. Local read-only, zero network requests.
- **Word Document Viewer**: Read Word (.docx) documents in Orca: page layout, find, tracked changes, comments, links and zoom.
- **Spreadsheet**: Open and edit Excel and OpenDocument spreadsheets in Orca's editor: cells, formulas, rows and columns, with undo. Saves .xlsx, .xlsm and .ods in place, keeping their formatting.
- **Excalidraw**: Draw and edit Excalidraw diagrams, Obsidian .excalidraw.md notes, and .excalidraw.svg and .excalidraw.png images in Orca.
